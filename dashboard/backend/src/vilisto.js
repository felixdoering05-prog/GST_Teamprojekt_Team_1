// Vilisto-Anbindung (nur lesend): Der Server ruft die Thermostatwerte direkt bei Vilisto ab.
// Grundlage: https://docs.vilisto.net (OpenAPI „Vilisto Customer API" 1.0.0). Genutzt werden nur
//   POST /v1/auth/login                           → JWT
//   GET  /v1/customers/{customer_id}/thermostats  → Thermostate mit letzter Temperatur
// Die Endpunkte zum Ändern von Thermostaten sind hier absichtlich nicht vorhanden.
//
// Messzeitpunkt ist das undokumentierte Feld lastUpdates.time, sofern eindeutig lesbar:
// - Eine neue Zeit ergibt einen Messwert, auch bei gleicher Temperatur. Dieselbe Zeit ergibt keinen.
//   So gibt es keine Duplikate, und ein ausgefallenes Thermostat wirkt nicht aktuell.
// - Ohne brauchbare Zeit: erster Wert und danach nur Änderungen, mit dem Abrufzeitpunkt.
//   Das steht am Messwert, auch wenn er älter sein kann.
// Den Raum liefert die API nicht:
// - Räume werden nie geraten: Neue Sensoren bleiben ohne Raum, bis sie jemand zuordnet.
const { readFile } = require('node:fs/promises');
const { campusBuildingID } = require('./campus');
const { service } = require('./twin');

const TIMEOUT_MS = 15000;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_THERMOSTATS = 500;
const RANGE = [-30, 80];               // °C; alles andere gilt als unplausibel.
const AUTH_PAUSE_MS = 30 * 60000;      // Nach abgelehnter Anmeldung nicht weiter anklopfen.
const MAX_PAUSE_MS = 60 * 60000;
// app_twin_records ist je Konto auf 20.000 Einträge begrenzt. Dort liegt nur der jüngste
// Ausschnitt für die Anzeigen; alle Werte bleiben in app_vilisto_samples erhalten.
const WINDOW_HOURS = 48;
const WINDOW_ROWS = 6000;
const FUTURE_MS = 60000;               // Erlaubte Abweichung der Uhren.
const NOTE_SOURCE = 'Vilisto: Zeitpunkt aus lastUpdates.time (von Vilisto nicht dokumentiert).';
const NOTE = 'Vilisto: Zeitpunkt des Abrufs. Die API lieferte keinen brauchbaren Messzeitpunkt.';
const NOTE_UNCERTAIN = 'Vilisto: Zeitpunkt des Abrufs. Erster Wert oder Wert nach einer Abruflücke; er kann älter sein. Die API lieferte keinen brauchbaren Messzeitpunkt.';
const KNOWN = {
  '': ['id', 'customer_id', 'customerId', 'lastUpdates', 'configuration'],
  lastUpdates: ['temperature', 'setTemp'],
  configuration: ['trajectoryMinTemp', 'trajectoryMaxTemp', 'userSetTemp'],
};

class VilistoError extends Error {
  constructor(code, { status = null, retryAfterMs = 0 } = {}) {
    super(code);
    Object.assign(this, { code, status, retryAfterMs });
  }
}

async function initVilisto(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS app_vilisto_devices(
    building_id INTEGER NOT NULL REFERENCES app_buildings(id) ON DELETE CASCADE,
    customer_id BIGINT NOT NULL,
    thermostat_id BIGINT NOT NULL,
    sensor_id TEXT NOT NULL,
    last_value DOUBLE PRECISION,
    last_seen_at TIMESTAMPTZ,
    PRIMARY KEY(building_id, customer_id, thermostat_id))`);
  await db.query('CREATE INDEX IF NOT EXISTS app_vilisto_devices_sensor ON app_vilisto_devices(sensor_id)');
  // Zuletzt verarbeitete Zeit aus lastUpdates.time; nur eine neuere ergibt einen Messwert.
  await db.query('ALTER TABLE app_vilisto_devices ADD COLUMN IF NOT EXISTS probe_time_ms BIGINT');
  // Neuesten Messwert je Sensor schnell finden (3D-Modell mit vielen Räumen, Automationen).
  await db.query("CREATE INDEX IF NOT EXISTS app_twin_measurement_sensor ON app_twin_records((data->>'sensor_id'),created_at DESC) WHERE entity='Measurement'");
  await db.query(`CREATE TABLE IF NOT EXISTS app_vilisto_samples(
    building_id INTEGER NOT NULL REFERENCES app_buildings(id) ON DELETE CASCADE,
    customer_id BIGINT NOT NULL,
    thermostat_id BIGINT NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    measured_at TIMESTAMPTZ NOT NULL,
    twin_id TEXT,
    PRIMARY KEY(building_id, customer_id, thermostat_id, measured_at))`);
  await db.query(`ALTER TABLE app_vilisto_samples ADD COLUMN IF NOT EXISTS target_c DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS room_id_at_reading TEXT`);
  await db.query('CREATE INDEX IF NOT EXISTS app_vilisto_samples_twin ON app_vilisto_samples(building_id, measured_at) WHERE twin_id IS NOT NULL');
  // Verläufe im Live-Raumklima: alle Thermostate eines Gebäudes in einem Zeitraum.
  await db.query('CREATE INDEX IF NOT EXISTS app_vilisto_samples_time ON app_vilisto_samples(building_id, measured_at)');
  await db.query(`CREATE TABLE IF NOT EXISTS app_vilisto_state(
    building_id INTEGER PRIMARY KEY REFERENCES app_buildings(id) ON DELETE CASCADE,
    last_attempt_at TIMESTAMPTZ,
    last_success_at TIMESTAMPTZ,
    next_attempt_at TIMESTAMPTZ,
    failures INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    summary JSONB NOT NULL DEFAULT '{}'::jsonb)`);
}

const positiveID = value => {
  const id = typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** Basis-URL mit oder ohne /v1; nur HTTPS, damit Zugangsdaten nie unverschlüsselt gesendet werden. */
function apiRoot(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
  const path = url.pathname.replace(/\/+$/, '').replace(/\/v1$/, '');
  return path ? null : url.origin + '/v1';
}

/** Liest die Einstellungen bei jedem Lauf neu: Eine abgelegte Datei wirkt ohne Neustart. */
async function loadConfig(options = {}) {
  const env = options.env || process.env;
  if (env.VILISTO_ENABLED !== 'true') return { ready: false, reason: 'ausgeschaltet' };
  const base = apiRoot(env.VILISTO_BASE_URL || '');
  const customerID = positiveID(env.VILISTO_CUSTOMER_ID);
  const buildingID = campusBuildingID(env.D21_CAMPUS_BUILDING_ID === undefined ? {} : { buildingID: env.D21_CAMPUS_BUILDING_ID });
  if (!base) return { ready: false, reason: 'VILISTO_BASE_URL fehlt oder ist keine HTTPS-Adresse' };
  if (!customerID) return { ready: false, reason: 'VILISTO_CUSTOMER_ID fehlt' };
  if (!buildingID) return { ready: false, reason: 'D21_CAMPUS_BUILDING_ID fehlt' };
  const minutes = Number(env.VILISTO_INTERVAL_MINUTES || 15);
  const config = {
    ready: true, base, customerID, buildingID: Number(buildingID),
    nameLookupIDs: (env.VILISTO_NAME_LOOKUP_IDS || '').split(',').map(id => positiveID(id.trim())).filter(Boolean).slice(0, 20),
    intervalMs: (Number.isInteger(minutes) && minutes >= 5 && minutes <= 60 ? minutes : 15) * 60000,
  };
  try {
    const raw = await readFile(env.VILISTO_CREDENTIALS_FILE || '/run/d21-vilisto/credentials.json', 'utf8');
    const { email, password } = JSON.parse(raw);
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) throw Error();
    return { ...config, email: email.trim(), password };
  } catch {
    // Keine Details: Die Fehlermeldung von JSON.parse kann Teile des Passworts enthalten.
    return { ...config, ready: false, reason: 'Zugangsdatei fehlt oder ist ungültig' };
  }
}

async function readJSON(response) {
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body || []) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new VilistoError('response_too_large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new VilistoError('invalid_response'); }
}

function retryAfter(response) {
  const value = response.headers.get('retry-after');
  if (!value) return 0;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

function createClient(fetchImpl = fetch) {
  let token = null;
  let tokenFor = '';

  async function call(url, init) {
    let response;
    try {
      // Keine Weiterleitungen: Zugangsdaten gehen nur an die eingestellte Adresse.
      response = await fetchImpl(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch { throw new VilistoError('unreachable'); }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new VilistoError(response.status === 429 ? 'rate_limited' : 'http_error',
        { status: response.status, retryAfterMs: retryAfter(response) });
    }
    try { return await readJSON(response); }
    catch (error) { throw error instanceof VilistoError ? error : new VilistoError('unreachable'); }
  }

  async function login(config) {
    let body;
    try {
      body = await call(`${config.base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: config.email, password: config.password }),
      });
    } catch (error) {
      if ([400, 401, 403].includes(error.status)) throw new VilistoError('login_rejected', { status: error.status });
      throw error;
    }
    // Laut Doku kommt der Token je nach Beispiel mit oder ohne „Bearer ".
    const value = typeof body?.token === 'string' ? body.token.replace(/^Bearer\s+/i, '') : '';
    if (!/^[\x21-\x7e]{1,8192}$/.test(value)) throw new VilistoError('invalid_response');
    token = value;
    tokenFor = JSON.stringify([config.base, config.email, config.password]);
  }

  return async function thermostats(config) {
    const read = () => call(`${config.base}/customers/${config.customerID}/thermostats`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    const cached = token && tokenFor === JSON.stringify([config.base, config.email, config.password]);
    if (!cached) await login(config);
    let body;
    try { body = await read(); } catch (error) {
      if (error.status !== 401) throw error;
      token = null;
      if (!cached) throw new VilistoError('access_rejected', { status: 401 });
      // Abgelaufener Token: genau einmal neu anmelden.
      await login(config);
      try { body = await read(); } catch (again) {
        if (again.status !== 401) throw again;
        token = null;
        throw new VilistoError('access_rejected', { status: 401 });
      }
    }
    if (!Array.isArray(body?.thermostats) || body.thermostats.length > MAX_THERMOSTATS) throw new VilistoError('invalid_response');
    return body.thermostats;
  };
}

/** Prüft die Antwort. Unbekannte Felder werden nur mit Namen vermerkt, nie mit Inhalt. */
function parseThermostats(list, customerID) {
  const devices = new Map();
  const updates = new Map();
  const extra = new Set();
  let skipped = 0;
  for (const item of list) {
    const id = positiveID(item?.id);
    const customer = item?.customer_id ?? item?.customerId;
    if (!id || devices.has(id) || (customer !== undefined && customer !== null && positiveID(customer) !== customerID)) { skipped++; continue; }
    for (const [group, known] of Object.entries(KNOWN)) {
      const object = group ? item[group] : item;
      if (!object || typeof object !== 'object') continue;
      for (const key of Object.keys(object)) {
        if (known.includes(key)) continue;
        const name = group ? `${group}.${key}` : key;
        // Bei unbekannten Objekten auch die Namen der Unterfelder, z. B. um Luftfeuchte zu erkennen.
        const nested = Array.isArray(object[key]) ? object[key][0] : object[key];
        const names = nested && typeof nested === 'object' ? Object.keys(nested).map(child => `${name}.${child}`) : [];
        for (const field of [name, ...names]) {
          if (/^[A-Za-z][A-Za-z0-9_]{0,39}(\.[A-Za-z][A-Za-z0-9_]{0,39}){0,2}$/.test(field) && extra.size < 40) extra.add(field);
        }
      }
    }
    const value = item.lastUpdates?.temperature;
    const valid = typeof value === 'number' && value >= RANGE[0] && value <= RANGE[1];
    devices.set(id, valid ? value : null);
    const target = item.lastUpdates?.setTemp;
    updates.set(id, {
      time: item.lastUpdates?.time,
      target: typeof target === 'number' && target >= 5 && target <= 35 ? target : null,
    });
  }
  return { devices, updates, skipped, extraFields: [...extra].sort() };
}

/** operation.name nur für ausdrücklich freigegebene Thermostate ohne Raum, damit sie sich zuordnen lassen. */
function lookupNames(list, devices, wanted, assigned) {
  const names = {};
  for (const item of list) {
    const id = positiveID(item?.id);
    if (!id || !devices.has(id) || !wanted.includes(id) || assigned.has(id) || Object.hasOwn(names, id)) continue;
    const name = item.operation?.name;
    names[id] = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200) : '';
  }
  return names;
}

/**
 * Prüft das undokumentierte Feld lastUpdates.time, ohne Inhalte auszugeben: Muster statt Wert.
 * Zeiten ohne Zeitzone werden nur hier versuchsweise als UTC gelesen; das Alter zeigt eine Abweichung.
 */
function readProbeTime(value) {
  if (typeof value === 'number') {
    const ms = value >= 1e11 ? value : value * 1000;
    const shape = value >= 1e12 && value < 1e13 ? 'number:ms' : value >= 1e9 && value < 1e10 ? 'number:s' : 'number:other';
    return { shape, ms: shape === 'number:other' ? null : Math.round(ms) };
  }
  if (typeof value !== 'string') return { shape: value === null ? 'null' : typeof value, ms: null };
  const shape = value.slice(0, 40).replace(/[0-9]/g, '9').replace(/[A-SU-Ya-z]/g, 'A').replace(/[^9ATZ:.+\-/ ]/g, '?');
  const iso = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.exec(value);
  const ms = iso ? Date.parse(iso[3] ? value : value.replace(' ', 'T') + 'Z') : NaN;
  return { shape, ms: Number.isFinite(ms) ? ms : null };
}

function probeTimes(updates, devices, known, previous, now) {
  const shapes = {}, ages = [];
  const pairs = { value_and_time: 0, value_only: 0, time_only: 0, neither: 0, ...(previous?.pairs || {}) };
  for (const [id, { time }] of updates) {
    const { shape, ms } = time === undefined ? { shape: 'missing', ms: null } : readProbeTime(time);
    if (Object.hasOwn(shapes, shape) || Object.keys(shapes).length < 8) shapes[shape] = (shapes[shape] || 0) + 1;
    if (ms === null) continue;
    ages.push(Math.round((now - ms) / 1000));
    const old = known.get(id), value = devices.get(id);
    if (old?.probe_time_ms == null || old.last_value === null || value === null) continue;
    const valueChanged = Number(old.last_value) !== value, timeChanged = Number(old.probe_time_ms) !== ms;
    pairs[valueChanged ? (timeChanged ? 'value_and_time' : 'value_only') : (timeChanged ? 'time_only' : 'neither')]++;
  }
  ages.sort((a, b) => a - b);
  const age = ages.length ? { min: ages[0], median: ages[Math.floor(ages.length / 2)], max: ages.at(-1), future: ages.filter(s => s < -60).length } : null;
  return { shapes, age_seconds: age, pairs };
}

/** Messzeitpunkt in ms, nur mit ausdrücklicher Zeitzone und nicht in der Zukunft, sonst null. */
function sourceTime(value, now) {
  if (typeof value !== 'string' || !/(Z|[+-]\d\d:?\d\d)$/.test(value)) return null;
  const { ms } = readProbeTime(value);
  return ms !== null && ms > 0 && ms <= now + FUTURE_MS ? ms : null;
}

async function ensureSensor(c, api, config, id, known) {
  if (known) {
    const sensor = (await c.query("SELECT id,data FROM app_twin_records WHERE id=$1 AND entity='Sensor'", [known.sensor_id])).rows[0];
    if (sensor) return { id: sensor.id, ...sensor.data };
  }
  return api.Sensor.create({
    sensor_code: `VILISTO-${id}`, name: `Vilisto Thermostat ${id}`, metric: 'temperature', unit: '°C',
    building_id: String(config.buildingID), source: 'real', status: 'aktiv',
    hardware_type: 'Vilisto Thermostat', interfaces: ['api'],
  });
}

/** Speichert einen Abruf in einer Transaktion: ganz oder gar nicht. */
async function storeReadings(db, config, list, now) {
  const { devices, updates, skipped, extraFields } = parseThermostats(list, config.customerID);
  const summary = { thermostats: devices.size, stored: 0, source_time: 0, uncertain: 0, unchanged: 0, without_value: 0, skipped, display_blocked: 0, extra_fields: extraFields };
  const at = new Date(now).toISOString();
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    // Gleiche Sperrreihenfolge wie bei den übrigen Sensoren: Konto, dann Gebäude.
    const owner = (await c.query('SELECT user_id FROM app_buildings WHERE id=$1', [config.buildingID])).rows[0];
    if (!owner) throw new VilistoError('building_missing');
    await c.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [owner.user_id]);
    const building = (await c.query('SELECT id,user_id FROM app_buildings WHERE id=$1 FOR UPDATE', [config.buildingID])).rows[0];
    if (!building || building.user_id !== owner.user_id) throw new VilistoError('building_missing');
    const api = service(c, building.user_id).entities;
    const known = new Map((await c.query('SELECT * FROM app_vilisto_devices WHERE building_id=$1 AND customer_id=$2',
      [config.buildingID, config.customerID])).rows.map(row => [Number(row.thermostat_id), row]));

    const archived = new Set((await c.query('SELECT DISTINCT thermostat_id FROM app_vilisto_samples WHERE building_id=$1 AND customer_id=$2',
      [config.buildingID, config.customerID])).rows.map(row => Number(row.thermostat_id)));
    const before = (await c.query('SELECT summary FROM app_vilisto_state WHERE building_id=$1', [config.buildingID])).rows[0];
    const probe = probeTimes(updates, devices, known, before?.summary?.time_probe, now);
    summary.time_probe = probe;

    const assigned = new Set();
    for (const [id, value] of devices) {
      const old = known.get(id);
      const sensor = await ensureSensor(c, api, config, id, old);
      if (sensor.room_id) assigned.add(id);
      if (value === null) {
        // Kein gültiger Wert: nichts speichern und den Vergleichswert nicht auffrischen.
        summary.without_value++;
        await c.query(`INSERT INTO app_vilisto_devices(building_id,customer_id,thermostat_id,sensor_id) VALUES($1,$2,$3,$4)
          ON CONFLICT(building_id,customer_id,thermostat_id) DO UPDATE SET sensor_id=EXCLUDED.sensor_id`,
        [config.buildingID, config.customerID, id, sensor.id]);
        continue;
      }
      const seen = old?.last_seen_at ? Date.parse(old.last_seen_at) : NaN;
      const continuous = old && old.last_value !== null && now > seen && now - seen <= config.intervalMs * 2.5;
      const { time, target } = updates.get(id);
      const source = sourceTime(time, now);
      // Eine unplausible, früher gemerkte Zukunftszeit darf neue Messwerte nicht dauerhaft blockieren.
      const lastSource = old?.probe_time_ms != null && Number(old.probe_time_ms) <= now + FUTURE_MS ? Number(old.probe_time_ms) : null;
      const useSource = source !== null && (!archived.has(id) || lastSource === null || source > lastSource);
      const measuredAt = useSource ? new Date(source).toISOString() : at;
      // Auch ein früher nur gemerkter Vergleichswert wird nachgeholt, solange noch nichts gespeichert ist.
      const unchanged = !useSource && archived.has(id) && old && old.last_value !== null && Number(old.last_value) === value;
      // Der Schlüssel (Thermostat, Zeitpunkt) verhindert Duplikate zusätzlich in der Datenbank.
      const added = !unchanged && (await c.query(`INSERT INTO app_vilisto_samples(building_id,customer_id,thermostat_id,value,measured_at,target_c,room_id_at_reading)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING thermostat_id`,
      [config.buildingID, config.customerID, id, value, measuredAt, useSource ? target : null, sensor.room_id ?? null])).rows.length > 0;
      if (!added) summary.unchanged++;
      else {
        // Geänderter Wert ohne neuere Zeit: Der Abruf ist nur ein ungefährer Zeitpunkt.
        const uncertain = !useSource && (!archived.has(id) || !continuous || source !== null);
        if (useSource) summary.source_time++;
        if (uncertain) summary.uncertain++;
        let twinID = null;
        try {
          twinID = (await api.Measurement.create({
            building_id: String(config.buildingID), sensor_id: sensor.id, sensor_code: sensor.sensor_code,
            ...(sensor.room_id ? { room_id: sensor.room_id } : {}),
            metric: 'temperature', value, unit: '°C', measured_at: measuredAt, source: 'real', quality: 'ok',
            note: useSource ? NOTE_SOURCE : uncertain ? NOTE_UNCERTAIN : NOTE,
          })).id;
        } catch (error) {
          // Kontolimit erreicht oder Sensor von Hand umgestellt (z. B. andere Messgröße):
          // Der Wert bleibt im Archiv, die übrigen Thermostate laufen weiter.
          if (!error.status) throw error;
          summary.display_blocked++;
        }
        if (twinID) await c.query('UPDATE app_vilisto_samples SET twin_id=$5 WHERE building_id=$1 AND customer_id=$2 AND thermostat_id=$3 AND measured_at=$4',
          [config.buildingID, config.customerID, id, measuredAt, twinID]);
        summary.stored++;
      }
      await c.query(`INSERT INTO app_vilisto_devices(building_id,customer_id,thermostat_id,sensor_id,last_value,last_seen_at) VALUES($1,$2,$3,$4,$5,$6)
        ON CONFLICT(building_id,customer_id,thermostat_id) DO UPDATE SET sensor_id=EXCLUDED.sensor_id,last_value=EXCLUDED.last_value,last_seen_at=EXCLUDED.last_seen_at`,
      [config.buildingID, config.customerID, id, sensor.id, value, at]);
      // Nur nach einem gültigen Wert und nie rückwärts, sonst gingen Werte verloren oder kämen doppelt.
      if (source !== null && (lastSource === null || source > lastSource)) {
        await c.query('UPDATE app_vilisto_devices SET probe_time_ms=$4 WHERE building_id=$1 AND customer_id=$2 AND thermostat_id=$3',
          [config.buildingID, config.customerID, id, source]);
      }
    }
    if (config.nameLookupIDs.length) summary.lookup_names = lookupNames(list, devices, config.nameLookupIDs, assigned);
    await trimDisplay(c, config.buildingID, building.user_id, now);
    await c.query(`INSERT INTO app_vilisto_state(building_id,last_attempt_at,last_success_at,next_attempt_at,failures,last_error,summary)
      VALUES($1,$2,$2,$3,0,NULL,$4) ON CONFLICT(building_id) DO UPDATE SET last_attempt_at=EXCLUDED.last_attempt_at,
      last_success_at=EXCLUDED.last_success_at,next_attempt_at=EXCLUDED.next_attempt_at,failures=0,last_error=NULL,summary=EXCLUDED.summary`,
    [config.buildingID, at, new Date(now + config.intervalMs).toISOString(), JSON.stringify(summary)]);
    await c.query('COMMIT');
    return summary;
  } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
}

/** Entfernt nur selbst importierte, alte Anzeigewerte. Je Thermostat bleibt der neueste, das Archiv vollständig. */
async function trimDisplay(c, buildingID, userID, now, rows = WINDOW_ROWS) {
  const old = (await c.query(`SELECT twin_id FROM (
      SELECT twin_id, measured_at,
        ROW_NUMBER() OVER (PARTITION BY customer_id, thermostat_id ORDER BY measured_at DESC) AS per_device,
        ROW_NUMBER() OVER (ORDER BY measured_at DESC, thermostat_id) AS overall
      FROM app_vilisto_samples WHERE building_id=$1 AND twin_id IS NOT NULL) s
    WHERE per_device > 1 AND (measured_at < $2 OR overall > $3)`,
  [buildingID, new Date(now - WINDOW_HOURS * 3600000).toISOString(), rows])).rows.map(row => row.twin_id);
  if (!old.length) return 0;
  await c.query("DELETE FROM app_twin_records WHERE id=ANY($1::text[]) AND user_id=$2 AND entity='Measurement'", [old, userID]);
  await c.query('UPDATE app_vilisto_samples SET twin_id=NULL WHERE building_id=$1 AND twin_id=ANY($2::text[])', [buildingID, old]);
  return old.length;
}

/** Ein fälliger Abruf. Ohne Einrichtung passiert nichts; Pausen überstehen auch einen Neustart. */
async function syncVilisto(db, client, options = {}) {
  const now = options.now ?? Date.now();
  const config = await loadConfig(options);
  if (!config.ready) return { status: 'off', reason: config.reason };
  if (!(await db.query('SELECT 1 FROM app_buildings WHERE id=$1', [config.buildingID])).rows.length) return { status: 'off', reason: 'D21-Gebäude nicht gefunden' };
  const state = (await db.query('SELECT next_attempt_at,failures FROM app_vilisto_state WHERE building_id=$1', [config.buildingID])).rows[0];
  if (state?.next_attempt_at && now < Date.parse(state.next_attempt_at)) return { status: 'waiting' };
  try {
    const list = await client(config);
    // Zeitpunkt nach der Antwort, nicht davor: Der Wert kann nicht jünger sein.
    const summary = await storeReadings(db, config, list, options.now ?? Date.now());
    const timer = setTimeout(() => require('./automations').evaluateAutomations(db, config.buildingID).catch(() => {}), 200);
    timer.unref?.();
    return { status: 'ok', summary };
  } catch (error) {
    const code = error instanceof VilistoError ? error.code : error.status === 413 ? 'account_limit' : 'storage_error';
    const label = error instanceof VilistoError && error.status ? `${code}:${error.status}` : code;
    const failures = Math.min(Number(state?.failures || 0) + 1, 20);
    let pause = Math.min(config.intervalMs * 2 ** (failures - 1), MAX_PAUSE_MS);
    if (['login_rejected', 'access_rejected'].includes(code)) pause = Math.max(pause, AUTH_PAUSE_MS);
    pause = Math.max(pause, Math.min(error.retryAfterMs || 0, 24 * 3600000));
    await db.query(`INSERT INTO app_vilisto_state(building_id,last_attempt_at,next_attempt_at,failures,last_error)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(building_id) DO UPDATE SET last_attempt_at=EXCLUDED.last_attempt_at,
      next_attempt_at=EXCLUDED.next_attempt_at,failures=EXCLUDED.failures,last_error=EXCLUDED.last_error`,
    [config.buildingID, new Date(now).toISOString(), new Date(now + pause).toISOString(), failures, label]);
    return { status: 'error', error: label };
  }
}

function startVilistoWorker(db, options = {}) {
  const client = createClient(options.fetch);
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const result = await syncVilisto(db, client, options);
      if (result.status === 'error') console.error('Vilisto sync failed:', result.error);
    } catch (error) { console.error('Vilisto worker failed:', error.code || error.name); } finally { running = false; }
  };
  const timer = setInterval(run, 60000);
  timer.unref();
  run();
  return timer;
}

/** Zustand für die Projektadministration, ohne Zugangsdaten. */
async function vilistoStatus(db, options = {}) {
  const config = await loadConfig(options);
  const result = { ready: config.ready, reason: config.reason || null, state: null, devices: [] };
  if (!config.buildingID || !config.customerID) return result;
  const [state, devices] = await Promise.all([
    db.query('SELECT last_attempt_at,last_success_at,next_attempt_at,failures,last_error,summary FROM app_vilisto_state WHERE building_id=$1', [config.buildingID]),
    db.query(`SELECT d.thermostat_id,d.sensor_id,d.last_value,d.last_seen_at,r.id AS room_id,r.data->>'name' AS room_name
      FROM app_vilisto_devices d LEFT JOIN app_twin_records s ON s.id=d.sensor_id AND s.entity='Sensor'
      LEFT JOIN app_twin_records r ON r.id=s.data->>'room_id' AND r.entity='Room'
      WHERE d.building_id=$1 AND d.customer_id=$2 ORDER BY d.thermostat_id LIMIT 500`, [config.buildingID, config.customerID]),
  ]);
  return {
    ...result, building_id: config.buildingID, state: state.rows[0] || null,
    devices: devices.rows.map(row => ({ ...row, thermostat_id: Number(row.thermostat_id) })),
    unassigned: devices.rows.filter(row => !row.room_id).length,
  };
}

module.exports = { initVilisto, readProbeTime, createClient, loadConfig, apiRoot, parseThermostats, storeReadings, trimDisplay, syncVilisto, startVilistoWorker, vilistoStatus };
