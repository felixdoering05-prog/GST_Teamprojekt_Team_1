const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { mkdtemp, writeFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { initAccounts, accountRouter } = require('../src/accounts');
const { service } = require('../src/twin');
const { roomHeating } = require('../src/room-heating');
const { runTool } = require('../src/assistant-tools');
const { readProbeTime, apiRoot, createClient, loadConfig, parseThermostats, syncVilisto, trimDisplay } = require('../src/vilisto');

// Nachgebildete Antworten nach dem Beispiel auf docs.vilisto.net/documentation/developers.
const CUSTOMER = 42, MINUTE = 60000, STEP = 15 * MINUTE, PASSWORD = 'geheimes-test-passwort';
const T0 = Date.now() - 6 * 3600000;
const thermostat = (id, temperature, more = {}) => ({
  id, customerId: CUSTOMER, lastUpdates: { temperature, setTemp: 13.37 },
  configuration: { userSetTemp: 21, trajectoryMinTemp: 13, trajectoryMaxTemp: 22 }, ...more,
});
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });

let db, server, url, dir, env, owner, outsider, building, room, calls, values, reply;
const fetchMock = async (target, init) => {
  calls.push({ target, init });
  const custom = reply && await reply(target, init);
  if (custom) return custom;
  return target.endsWith('/auth/login') ? json({ token: 'Bearer test.jwt.token', userInfo: { userId: 1 } })
    : json({ thermostats: values.map(v => Array.isArray(v) ? thermostat(...v) : v) });
};
const request = async (route, method = 'GET', body, token = owner.token) => {
  const response = await fetch(url + route, { method, headers: { 'Content-Type': 'application/json', 'X-D21-Session': token }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, data: await response.json() };
};
const sync = (client, minutes) => syncVilisto(db, client, { env, now: T0 + minutes * MINUTE });
const measurements = async () => (await db.query("SELECT data FROM app_twin_records WHERE entity='Measurement' ORDER BY data->>'measured_at'")).rows.map(r => r.data);
const sensors = async () => (await db.query("SELECT id,data FROM app_twin_records WHERE entity='Sensor' ORDER BY data->>'sensor_code'")).rows;
const samples = async () => (await db.query('SELECT * FROM app_vilisto_samples ORDER BY measured_at,thermostat_id')).rows;
const state = async () => (await db.query('SELECT * FROM app_vilisto_state')).rows[0];

before(async () => {
  const pg = new PGlite(); await pg.waitReady;
  db = { query: (s, p) => pg.query(s, p), connect: async () => ({ query: (s, p) => pg.query(s, p), release() {} }), close: () => pg.close() };
  await initAccounts(db);
  dir = await mkdtemp(path.join(os.tmpdir(), 'vilisto-test-'));
  const allow = new Set();
  env = { VILISTO_ENABLED: 'true', VILISTO_BASE_URL: 'https://vilisto.example.test/v1/', VILISTO_CUSTOMER_ID: String(CUSTOMER), VILISTO_CREDENTIALS_FILE: path.join(dir, 'credentials.json') };
  const app = express(); app.use(express.json());
  app.use('/api/v1', accountRouter(db, { admin: { adminIDs: allow, vilisto: { env } } }));
  server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}/api/v1`;
  const register = async name => (await request('/auth/register', 'POST', { name, email: `${name}@example.test`, password: `SafeTestPassword${name}1` }, '')).data;
  owner = await register('owner'); outsider = await register('outsider'); allow.add(owner.user.id);
  building = (await request('/buildings', 'POST', { name: 'D21' })).data;
  env.D21_CAMPUS_BUILDING_ID = String(building.id);
  room = await service(db, owner.user.id).entities.Room.create({ name: 'Seminarraum', room_code: '1.01', building_id: String(building.id), source: 'real' });
});
beforeEach(async () => {
  calls = []; values = [[1001, 21.04]]; reply = null;
  await writeFile(env.VILISTO_CREDENTIALS_FILE, JSON.stringify({ email: 'api@example.test', password: PASSWORD }));
  for (const table of ['app_vilisto_devices', 'app_vilisto_samples', 'app_vilisto_state']) await db.query(`DELETE FROM ${table}`);
  await db.query("DELETE FROM app_twin_records WHERE entity IN ('Sensor','Measurement')");
});
after(async () => { await new Promise(r => server.close(r)); await db.close(); await rm(dir, { recursive: true }); });

test('stays off without switch, customer, building or credentials and makes no request', async () => {
  const client = createClient(fetchMock);
  for (const change of [{ VILISTO_ENABLED: 'false' }, { VILISTO_CUSTOMER_ID: '' }, { D21_CAMPUS_BUILDING_ID: '' },
    { D21_CAMPUS_BUILDING_ID: '999999' }, { VILISTO_BASE_URL: 'http://vilisto.example.test/v1' }, { VILISTO_CREDENTIALS_FILE: path.join(dir, 'missing.json') }]) {
    assert.equal((await syncVilisto(db, client, { env: { ...env, ...change }, now: T0 })).status, 'off');
  }
  await writeFile(env.VILISTO_CREDENTIALS_FILE, `{"password":"${PASSWORD}" kaputt`);
  const config = await loadConfig({ env });
  assert.equal(config.ready, false);
  assert.equal(JSON.stringify(config).includes(PASSWORD), false);
  assert.equal(calls.length, 0);
});

test('accepts the base URL with or without v1, only over HTTPS', () => {
  for (const value of ['https://a.test', 'https://a.test/', 'https://a.test/v1', 'https://a.test/v1/']) assert.equal(apiRoot(value), 'https://a.test/v1');
  for (const value of ['http://a.test/v1', 'https://u:p@a.test/v1', 'https://a.test/other', 'https://a.test/v1?x=1', '']) assert.equal(apiRoot(value), null);
});

test('uses only the documented login and read request, without redirects', async () => {
  await sync(createClient(fetchMock), 0);
  assert.deepEqual(calls.map(c => [c.init.method || 'GET', c.target]), [
    ['POST', 'https://vilisto.example.test/v1/auth/login'],
    ['GET', `https://vilisto.example.test/v1/customers/${CUSTOMER}/thermostats`],
  ]);
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: 'api@example.test', password: PASSWORD });
  assert.equal(calls[1].init.headers.Authorization, 'Bearer test.jwt.token');
  assert.ok(calls.every(c => c.init.redirect === 'error' && c.init.signal));
});

test('first temperature is stored at once and changes without source time have no paired setpoint', async () => {
  const client = createClient(fetchMock);
  const first = (await sync(client, 0)).summary;
  assert.deepEqual([first.stored, first.uncertain], [1, 1]);
  assert.equal((await sensors()).length, 1);
  assert.match((await measurements())[0].note, /kann älter sein/);
  assert.equal((await sync(client, 5)).status, 'waiting');
  assert.equal((await sync(client, 15)).summary.unchanged, 1);
  values = [[1001, 21.5]];
  assert.equal((await sync(client, 30)).summary.stored, 1);
  assert.equal((await sync(client, 45)).summary.unchanged, 1);
  values = [[1001, 21.04]];
  assert.equal((await sync(client, 60)).summary.stored, 1);
  const stored = await measurements();
  assert.deepEqual(stored.map(m => [m.value, m.measured_at]), [[21.04, new Date(T0).toISOString()], [21.5, new Date(T0 + 30 * MINUTE).toISOString()], [21.04, new Date(T0 + 60 * MINUTE).toISOString()]]);
  assert.ok(stored.every(m => m.source === 'real' && m.unit === '°C' && /keinen brauchbaren Messzeitpunkt/.test(m.note)));
  assert.deepEqual(stored.map(m => /kann älter sein/.test(m.note)), [true, false, false]);
  assert.equal((await samples()).length, 3);
  assert.equal(calls.filter(c => c.target.endsWith('/auth/login')).length, 1);
});

test('after an outage nothing is deleted and a changed value is marked as possibly older', async () => {
  const client = createClient(fetchMock);
  await sync(client, 0); values = [[1001, 22]]; await sync(client, 15);
  reply = () => { throw new Error('network down ' + PASSWORD); };
  const failed = await sync(client, 30);
  assert.deepEqual(failed, { status: 'error', error: 'unreachable' });
  assert.equal((await measurements()).length, 2);
  reply = null; values = [[1001, 25]];
  assert.deepEqual((({ stored, uncertain }) => [stored, uncertain])((await sync(client, 180)).summary), [1, 1]);
  assert.match((await measurements()).at(-1).note, /kann älter sein/);
  assert.equal((await sync(client, 400)).summary.unchanged, 1);
  assert.equal((await state()).last_error, null);
  values = [[1001, 25.2]];
  assert.equal((await sync(client, 415)).summary.stored, 1);
});

test('invalid, foreign and duplicate thermostats are skipped; missing values are never stored', async () => {
  const parsed = parseThermostats([thermostat(1, 20), thermostat(1, 30), thermostat(2, 99), thermostat(3, null), thermostat(4, '21'),
    { ...thermostat(5, 20), customerId: 7 }, { ...thermostat(6, 20), customerId: undefined, customer_id: CUSTOMER }, { id: 'x' }, null,
    thermostat(7, 20, { roomName: 'privat', operation: { humidity: 'geheim', 'nicht erlaubt': 1 }, lastUpdates: { temperature: 20, measuredAt: 1 } })], CUSTOMER);
  assert.deepEqual([...parsed.devices], [[1, 20], [2, null], [3, null], [4, null], [6, 20], [7, 20]]);
  assert.equal(parsed.skipped, 4);
  assert.deepEqual(parsed.extraFields, ['lastUpdates.measuredAt', 'operation', 'operation.humidity', 'roomName']);
  assert.equal(/privat|geheim|erlaubt/.test(JSON.stringify(parsed.extraFields)), false);
  const client = createClient(fetchMock);
  await sync(client, 0);
  for (const minutes of [15, 30, 45]) { values = [[1001, null]]; assert.equal((await sync(client, minutes)).summary.without_value, 1); }
  values = [[1001, 23]];
  assert.equal((await sync(client, 60)).summary.uncertain, 1);
  assert.deepEqual((await measurements()).map(m => m.value), [21.04, 23]);
});

test('expired token: one new login; rejected login pauses even after a restart', async () => {
  const client = createClient(fetchMock);
  await sync(client, 0); calls = [];
  let expired = true;
  reply = target => { if (target.endsWith('/thermostats') && expired) { expired = false; return json({}, 401); } };
  assert.equal((await sync(client, 15)).status, 'ok');
  assert.deepEqual(calls.map(c => c.target.split('/').pop()), ['thermostats', 'login', 'thermostats']);
  reply = () => json({ message: PASSWORD }, 401);
  assert.deepEqual(await sync(createClient(fetchMock), 30), { status: 'error', error: 'login_rejected:401' });
  calls = [];
  assert.equal((await sync(createClient(fetchMock), 59)).status, 'waiting');
  assert.equal(calls.length, 0);
  assert.equal(JSON.stringify(await state()).includes(PASSWORD), false);
});

test('rate limits and server errors respect Retry-After and never store values', async () => {
  const client = createClient(fetchMock);
  reply = target => target.endsWith('/thermostats') ? json({}, 429, { 'Retry-After': '7200' }) : null;
  assert.equal((await sync(client, 0)).error, 'rate_limited:429');
  assert.equal((await sync(client, 119)).status, 'waiting');
  reply = target => target.endsWith('/thermostats') ? new Response('<html>') : null;
  assert.equal((await sync(client, 120)).error, 'invalid_response');
  reply = target => target.endsWith('/thermostats') ? json({ error: 'x' }) : null;
  assert.equal((await sync(client, 300)).error, 'invalid_response');
  reply = target => target.endsWith('/thermostats') ? new Response('x'.repeat(2 * 1024 * 1024 + 1)) : null;
  assert.equal((await sync(client, 500)).error, 'response_too_large');
  assert.equal((await sensors()).length, 0);
});

test('rooms are assigned by hand and then reach room card, heat map and telemetry as Vilisto', async () => {
  const client = createClient(fetchMock);
  await sync(client, 0);
  const sensor = (await sensors())[0];
  assert.equal(sensor.data.sensor_code, 'VILISTO-1001');
  assert.equal(sensor.data.room_id, undefined);
  const base = `/buildings/${building.id}/telemetry`;
  assert.equal((await request(`${base}/sensors/${sensor.id}/room`, 'PUT', { room_id: room.id })).status, 200);
  values = [[1001, 22.5]];
  await sync(client, 15);
  assert.equal((await measurements()).at(-1).room_id, room.id);
  const latest = (await request(`${base}/rooms/${room.id}/latest`)).data.reading;
  assert.deepEqual([latest.value, latest.source, latest.provider, latest.sensor_code], [22.5, 'real', 'vilisto', 'VILISTO-1001']);
  assert.equal('vilisto' in latest, false);
  const heat = (await request(`${base}/room-temperatures`)).data.rooms.find(r => r.id === room.id).reading;
  assert.deepEqual([heat.value, heat.provider], [22.5, 'vilisto']);
  const telemetry = (await request(`${base}?source=real`)).data;
  assert.deepEqual([telemetry.sensors.length, telemetry.measurements.at(-1).value], [1, 22.5]);
  assert.equal((await request(`${base}?source=demo`)).data.measurements.length, 0);
});

test('a manually changed sensor does not stop the others; its value stays in the archive', async () => {
  const client = createClient(fetchMock);
  values = [[1001, 20], [1002, 20]];
  await sync(client, 0);
  const changed = (await sensors())[0];
  await db.query("UPDATE app_twin_records SET data=data||'{\"metric\":\"humidity\"}' WHERE id=$1", [changed.id]);
  values = [[1001, 21], [1002, 21]];
  const { summary } = await sync(client, 15);
  assert.deepEqual([summary.stored, summary.display_blocked], [2, 1]);
  assert.deepEqual((await measurements()).filter(m => m.value === 21).map(m => m.sensor_code), ['VILISTO-1002']);
  assert.equal((await samples()).length, 4);
});

test('trimming removes only old imported display rows and keeps archive, newest value and other readings', async () => {
  const client = createClient(fetchMock);
  for (const [minutes, value] of [[0, 20], [15, 21], [30, 22], [45, 23]]) { values = [[1001, value]]; await sync(client, minutes); }
  const sensor = (await sensors())[0];
  await service(db, owner.user.id).entities.Measurement.create({ building_id: String(building.id), sensor_id: sensor.id, sensor_code: 'VILISTO-1001', metric: 'temperature', value: 19, measured_at: new Date(T0 - 99 * 3600000).toISOString(), source: 'real' });
  assert.equal(await trimDisplay(db, building.id, owner.user.id, T0, 2), 2);
  assert.deepEqual((await measurements()).map(m => m.value), [19, 22, 23]);
  assert.equal(await trimDisplay(db, building.id, owner.user.id, T0 + 99 * 3600000), 1);
  assert.deepEqual((await measurements()).map(m => m.value), [19, 23]);
  assert.equal((await samples()).length, 4);
});

test('status is only for administrators and never contains credentials or tokens', async () => {
  await sync(createClient(fetchMock), 0);
  assert.equal((await request('/admin/vilisto', 'GET', undefined, outsider.token)).status, 403);
  const { status, data } = await request('/admin/vilisto');
  assert.equal(status, 200);
  assert.deepEqual([data.ready, data.unassigned, data.devices[0].thermostat_id, data.devices[0].last_value], [true, 1, 1001, 21.04]);
  for (const secret of [PASSWORD, 'api@example.test', 'test.jwt.token']) assert.equal(JSON.stringify(data).includes(secret), false);
});

test('3D model asks for the room, then always shows the last value in popup and Smart Home data', async () => {
  const spaces = Array.from({ length: 60 }, (_, i) => `#${100 + i}=IFCSPACE('${String(i).padStart(22, 'a')}',$,'${200 + i}',$,$,$,$,'Labor ${i}',$,.INTERNAL.,$);`).join('');
  const ifc = Buffer.from(`ISO-10303-21;HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;DATA;${spaces}ENDSEC;END-ISO-10303-21;`);
  const doc = (await db.query("INSERT INTO app_documents(building_id,name,mime_type,size,content) VALUES($1,'H_DA_D21_Final.ifc','application/x-step',$2,$3) RETURNING id", [building.id, ifc.length, ifc])).rows[0].id;
  const ids = Array.from({ length: 60 }, (_, i) => 2001 + i), client = createClient(fetchMock);
  const start = Date.now() - 80 * MINUTE, run = minutes => syncVilisto(db, client, { env, now: start + minutes * MINUTE });
  values = ids.map(id => [id, 20]); await run(0);
  const placement = `/documents/${doc}/sensor-placement`;
  const open = (await request(`${placement}/sync`, 'POST', {})).data.open;
  assert.deepEqual([open.length, open[0].reason, open[0].suggested_space_id], [50, 'no-room', null]);
  for (const [i, sensor] of (await sensors()).entries()) assert.equal((await request(`${placement}/${sensor.id}`, 'PUT', { space_id: 100 + i })).status, 200);
  values = ids.map(id => [id, 21.5]); assert.equal((await run(15)).summary.stored, 60);
  const overlay = (await request(`/documents/${doc}/sensor-overlay`)).data.rooms;
  assert.equal(overlay.length, 60);
  // Pflichtfelder der iPhone-App (RoomSensorOverlay.Room).
  assert.ok(overlay.every(r => typeof r.device_id === 'string' && typeof r.hardware === 'string'));
  const shown = overlay.find(r => r.space_id === 105);
  // Der Wert ist 65 Minuten alt: weiterhin sichtbar und noch nicht veraltet.
  assert.deepEqual([shown.values[0].value, shown.values[0].provider, shown.stale, shown.source], [21.5, 'vilisto', false, 'real']);
  await db.query("UPDATE app_twin_records SET data=jsonb_set(data,'{measured_at}',to_jsonb($1::text)) WHERE entity='Measurement'", [new Date(Date.now() - 3 * 3600000).toISOString()]);
  const old = (await request(`/documents/${doc}/sensor-overlay`)).data.rooms.find(r => r.space_id === 105);
  assert.deepEqual([old.values[0].value, old.stale], [21.5, true]);
});

test('time probe reports masked formats, ages and whether time and value change together', async () => {
  assert.deepEqual(readProbeTime('2026-11-29T14:20:00.000Z'), { shape: '9999-99-99T99:99:99.999Z', ms: Date.parse('2026-11-29T14:20:00Z') });
  assert.deepEqual(readProbeTime('2026-11-29 14:20:00'), { shape: '9999-99-99 99:99:99', ms: Date.parse('2026-11-29T14:20:00Z') });
  assert.deepEqual(readProbeTime(1796000000), { shape: 'number:s', ms: 1796000000000 });
  assert.deepEqual(readProbeTime(1796000000000), { shape: 'number:ms', ms: 1796000000000 });
  assert.deepEqual(readProbeTime(5), { shape: 'number:other', ms: null });
  assert.deepEqual(readProbeTime('Geheim <x>'), { shape: 'AAAAAA ?A?', ms: null });
  assert.deepEqual(readProbeTime(null), { shape: 'null', ms: null });
  const client = createClient(fetchMock);
  const at = (id, temperature, minutes) => thermostat(id, temperature, { lastUpdates: { temperature, time: new Date(T0 + minutes * MINUTE).toISOString() } });
  values = [at(1, 20, -5), at(2, 20, -5), at(3, 20, -5), at(4, 20, -5)];
  let probe = (await sync(client, 0)).summary.time_probe;
  assert.deepEqual([probe.shapes, probe.age_seconds], [{ '9999-99-99T99:99:99.999Z': 4 }, { min: 300, median: 300, max: 300, future: 0 }]);
  values = [at(1, 21, 10), at(2, 21, -5), at(3, 20, 10), at(4, 20, -5)];
  const second = (await sync(client, 15)).summary;
  probe = second.time_probe;
  assert.deepEqual(probe.pairs, { value_and_time: 1, value_only: 1, time_only: 1, neither: 1 });
  // Neue Zeit → Messwert mit dieser Zeit; nur geänderter Wert → Abrufzeit; nichts neu → kein Messwert.
  assert.deepEqual([second.stored, second.source_time, second.uncertain, second.unchanged], [3, 2, 1, 1]);
  assert.deepEqual((await measurements()).map(m => (Date.parse(m.measured_at) - T0) / MINUTE).sort((a, b) => a - b), [-5, -5, -5, -5, 10, 10, 15]);
  assert.equal((await sync(client, 30)).summary.time_probe.pairs.neither, 5);
});

test('values fetched before this fix are stored at the next fetch even when unchanged, exactly once', async () => {
  const client = createClient(fetchMock);
  values = [[1001, 21.04], [1002, 19.5]];
  await sync(client, 0);
  await db.query('DELETE FROM app_vilisto_samples');
  await db.query("DELETE FROM app_twin_records WHERE entity='Measurement'");
  const { summary } = await sync(client, 15);
  assert.deepEqual([summary.stored, summary.uncertain, summary.unchanged], [2, 2, 0]);
  assert.ok((await measurements()).every(m => /kann älter sein/.test(m.note)));
  assert.equal((await sync(client, 30)).summary.unchanged, 2);
  assert.equal((await measurements()).length, 2);
});

test('both coincident copies of a room show the same value, a different room with the same number does not', async () => {
  const { model } = require('./fixtures/duplicate-rooms');
  const { content, spaces: [first, copy, store] } = model([
    { number: '205', guid: 'b'.repeat(22) }, { number: '205', guid: 'c'.repeat(22) }, { number: '205', guid: 'd'.repeat(22), at: [20, 0, 0] },
  ]);
  const doc = (await db.query("INSERT INTO app_documents(building_id,name,mime_type,size,content) VALUES($1,'Doppelt.ifc','application/x-step',$2,$3) RETURNING id", [building.id, content.length, content])).rows[0].id;
  const client = createClient(fetchMock), start = Date.now() - 20 * MINUTE;
  values = [[1001, 21.5]];
  await syncVilisto(db, client, { env, now: start });
  const sensor = (await sensors())[0];
  assert.equal((await request(`/documents/${doc}/sensor-placement/${sensor.id}`, 'PUT', { space_id: first })).status, 200);
  const rooms = (await request(`/documents/${doc}/sensor-overlay`)).data.rooms;
  assert.deepEqual(rooms.map(r => [r.space_id, r.values[0].value, r.readings.length]), [[first, 21.5, 1], [copy, 21.5, 1]]);
  assert.equal(rooms.some(r => r.space_id === store), false);
});

test('operation.name is stored only for explicitly listed thermostats without a room', async () => {
  const client = createClient(fetchMock);
  const named = (id, name) => thermostat(id, 20, { operation: { name, floorplan_x: 1 } });
  values = [named(1001, 'D21 - 1.OG\n - Raum 101'), named(1002, 'Nicht freigegeben'), named(1003, 5), named(1004, 'Schon zugeordnet')];
  assert.equal('lookup_names' in (await sync(client, 0)).summary, false);
  await db.query("UPDATE app_twin_records SET data=data||jsonb_build_object('room_id',$1::text) WHERE data->>'sensor_code'='VILISTO-1004'", [room.id]);
  const lookup = { ...env, VILISTO_NAME_LOOKUP_IDS: '1001, 1003,1004,abc' };
  const { summary } = await syncVilisto(db, client, { env: lookup, now: T0 + 15 * MINUTE });
  assert.deepEqual(summary.lookup_names, { 1001: 'D21 - 1.OG  - Raum 101', 1003: '' });
  assert.equal(/Nicht freigegeben|Schon zugeordnet/.test(JSON.stringify([await state(), await sensors(), await measurements()])), false);
  assert.equal((await sensors()).filter(s => s.data.room_id).length, 1);
  await db.query("UPDATE app_twin_records SET data=data||jsonb_build_object('room_id',$1::text) WHERE data->>'sensor_code'='VILISTO-1001'", [room.id]);
  assert.deepEqual((await syncVilisto(db, client, { env: lookup, now: T0 + 30 * MINUTE })).summary.lookup_names, { 1003: '' });
  assert.equal((await request('/admin/vilisto', 'GET', undefined, outsider.token)).status, 403);
});

test('measurement time: original time, no repeats, offline devices stay old, invalid times fall back', async () => {
  const client = createClient(fetchMock);
  const at = (id, temperature, time) => thermostat(id, temperature, { lastUpdates: { temperature, time } });
  const iso = minutes => new Date(T0 + minutes * MINUTE).toISOString();
  const offline = iso(-18 * 60);
  // Gleiche Zeitangabe mit Zeitzone +01:00 statt Z und sechs Nachkommastellen wie bei Vilisto.
  const local = new Date(T0 - 2 * MINUTE + 3600000).toISOString().replace('Z', '456+01:00');
  values = [at(1, 20, local), at(2, 20, offline), at(3, 20, iso(5)), at(4, 20, iso(-1).replace('Z', '')), at(5, 20, 1796000000)];
  let { summary } = await sync(client, 0);
  assert.deepEqual([summary.stored, summary.source_time, summary.uncertain], [5, 2, 3]);
  const first = Object.fromEntries((await measurements()).map(m => [m.sensor_code, m]));
  assert.deepEqual([first['VILISTO-1'].measured_at, first['VILISTO-2'].measured_at], [iso(-2), offline]);
  assert.match(first['VILISTO-1'].note, /lastUpdates\.time/);
  for (const id of [3, 4, 5]) assert.deepEqual([first[`VILISTO-${id}`].measured_at, /kann älter sein/.test(first[`VILISTO-${id}`].note)], [iso(0), true]);
  // Gleiche Temperatur mit neuer Zeit zählt, das ausgefallene Gerät bekommt keinen neuen Wert.
  values = [at(1, 20, iso(14)), at(2, 20, offline)];
  ({ summary } = await sync(client, 15));
  assert.deepEqual([summary.stored, summary.source_time, summary.unchanged], [1, 1, 1]);
  assert.equal((await measurements()).filter(m => m.sensor_code === 'VILISTO-2').length, 1);
  // Zeit läuft rückwärts und kehrt zurück: kein doppelter Wert.
  values = [at(1, 20, iso(3))]; assert.equal((await sync(client, 30)).summary.unchanged, 1);
  values = [at(1, 20, iso(14))]; assert.equal((await sync(client, 45)).summary.unchanged, 1);
  // Ein ungültiger Wert verbraucht seine Zeit nicht.
  values = [at(1, null, iso(59))]; await sync(client, 60);
  values = [at(1, 21, iso(59))];
  assert.equal((await sync(client, 75)).summary.source_time, 1);
  assert.equal((await measurements()).at(-1).measured_at, iso(59));
});

test('switching to the original time does not repeat readings stored with the fetch time', async () => {
  const client = createClient(fetchMock);
  const at = (temperature, minutes) => thermostat(1, temperature, { lastUpdates: { temperature, time: new Date(T0 + minutes * MINUTE).toISOString() } });
  values = [at(20, -1)]; await sync(client, 0);
  // Stand der vorherigen Version: Messwert mit Abrufzeit, Zeit aus lastUpdates.time nur gemerkt.
  await db.query('UPDATE app_vilisto_samples SET measured_at=$1', [new Date(T0).toISOString()]);
  assert.equal((await sync(client, 15)).summary.unchanged, 1);
  assert.equal((await samples()).length, 1);
  values = [at(20, 29)]; assert.equal((await sync(client, 30)).summary.source_time, 1);
  // Eine früher gemerkte Zukunftszeit blockiert nichts.
  await db.query('UPDATE app_vilisto_devices SET probe_time_ms=$1', [T0 + 999 * MINUTE]);
  values = [at(20, 44)]; assert.equal((await sync(client, 45)).summary.source_time, 1);
});

test('paired room readings lead to a balancing check only with sustained shortfall', async () => {
  const now = Date.now() - MINUTE;
  const client = createClient(fetchMock);
  const api = service(db, owner.user.id).entities;
  const base = { building_id: String(building.id), source: 'real' };
  const cases = [
    { name: room.name, actual: [18.5, 18.6, 18.5] },
    { name: 'Wird wärmer', actual: [18.5, 19.2, 19.8] },
    { name: 'Erreicht den Sollwert', actual: [21.1, 21, 21] },
    { name: 'Sollwertwechsel', actual: [18.5, 18.5, 18.5], target: [20, 21, 21] },
    { name: 'Messlücke', actual: [18.5, null, 18.5] },
    { name: 'Abrufzeit als Ersatz', actual: [18.5, 18.7, 18.5], untimed: true },
    { name: 'Fehlender Sollwert', actual: [18.5, 18.6, 18.5], target: [null, '21', 99] },
    { name: 'Verschiedene Sollwerte', actual: [18.5, 18.6, 18.5], target: [22, 22, 22] },
    { name: 'Verschiedene Sollwerte', actual: [18.5, 18.6, 18.5] },
    { name: 'Uneinheitlicher Heizverlauf', actual: [18.5, 18.6, 18.5] },
    { name: 'Uneinheitlicher Heizverlauf', actual: [21, 21, 21] },
  ];
  const byName = new Map([[room.name, room]]);
  for (const { name } of cases) {
    if (!byName.has(name)) byName.set(name, await api.Room.create({ ...base, name, room_code: String(byName.size + 10) }));
  }
  const poll = async (age, index) => {
    const time = new Date(now - age * MINUTE).toISOString();
    values = cases.map(({ actual, target, untimed }, i) => thermostat(i + 1, actual[index], {
      lastUpdates: { temperature: actual[index], setTemp: target ? target[index] : 21, time: untimed && index === 1 ? undefined : time },
    }));
    return syncVilisto(db, client, { env, now: Date.parse(time) });
  };
  await poll(155, 0);
  for (const sensor of await sensors()) {
    const testCase = cases[Number(sensor.data.sensor_code.split('-').at(-1)) - 1];
    await api.Sensor.update(sensor.id, { room_id: byName.get(testCase.name).id });
  }
  await poll(125, 0);
  await poll(65, 1);
  await poll(5, 2);

  const route = `/buildings/${building.id}/telemetry`;
  const { status, data } = await request(route + '/heating');
  assert.equal(status, 200);
  assert.deepEqual(data.rooms.filter(r => r.heating.check_balancing).map(r => r.name), [room.name]);
  const confirmed = data.rooms.find(r => r.id === room.id).heating;
  assert.deepEqual(confirmed, {
    target_c: 21, actual_c: 18.5, difference_c: 2.5, check_balancing: true,
    measured_at: new Date(now - 5 * MINUTE).toISOString(), observed_minutes: 120,
  });
  for (const name of ['Wird wärmer', 'Erreicht den Sollwert', 'Sollwertwechsel', 'Messlücke', 'Abrufzeit als Ersatz', 'Uneinheitlicher Heizverlauf']) {
    assert.equal(data.rooms.find(r => r.name === name).heating.check_balancing, false, name);
  }
  assert.ok(data.rooms.every(r => !['Fehlender Sollwert', 'Verschiedene Sollwerte'].includes(r.name)));
  const live = (await request(route + '/live')).data;
  assert.deepEqual(live.rooms.find(r => r.id === room.id).heating, confirmed);
  assert.equal((await roomHeating(db, building, { now: now + 71 * MINUTE })).length, 0);
  const tool = await runTool(db, { user: owner.user.id, building: building.id, roomID: room.id }, 'room_heating', { room: 'Wird wärmer' });
  assert.deepEqual(tool.rooms.map(r => [r.room, r.check_balancing]), [['1.01 Seminarraum', true]]);

  const { id: role } = (await db.query(`INSERT INTO app_building_roles(building_id,role_key,name,sort_order,permissions)
    VALUES($1,'sensor-only','Sensorik',90,$2) RETURNING id`,
  [building.id, JSON.stringify({ buildings: 'read', structure: 'none', sensors: 'read' })])).rows[0];
  await db.query("INSERT INTO app_building_members(building_id,user_id,status,role_id) VALUES($1,$2,'accepted',$3)",
    [building.id, outsider.user.id, role]);
  assert.equal((await request(route + '/heating', 'GET', undefined, outsider.token)).status, 403);
  const sensorOnlyLive = await request(route + '/live', 'GET', undefined, outsider.token);
  assert.equal(sensorOnlyLive.status, 200);
  assert.equal(sensorOnlyLive.data.rooms.some(r => r.heating), false);

  const moved = await api.Room.create({ ...base, name: 'Anderer Raum', room_code: '1.02' });
  const sensor = (await sensors()).find(s => s.data.sensor_code === 'VILISTO-1');
  await api.Sensor.update(sensor.id, { room_id: moved.id });
  assert.deepEqual(await roomHeating(db, building, { roomID: moved.id, now }), []);
});
