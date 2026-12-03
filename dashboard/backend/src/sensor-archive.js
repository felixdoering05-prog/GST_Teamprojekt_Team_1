// Messwert-Archiv der ESP32-Geräte. app_twin_records ist je Konto auf 20.000 Einträge begrenzt; ein ESP32 mit
// BME280 schreibt 2.880 Werte am Tag und füllte das Limit in wenigen Tagen. Deshalb landet jeder Gerätewert hier
// dauerhaft, in app_twin_records bleibt nur ein Anzeigefenster (WINDOW_HOURS, je Sensor mindestens der neueste Wert).
// Der Raumklima-Verlauf liest ältere Werte aus dem Archiv (twin_id IS NULL), damit nichts doppelt zählt.
const WINDOW_HOURS = 24;

async function initSensorArchive(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS app_sensor_samples(
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    building_id INTEGER NOT NULL REFERENCES app_buildings(id) ON DELETE CASCADE,
    sensor_id TEXT NOT NULL,
    metric TEXT NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    source TEXT NOT NULL,
    measured_at TIMESTAMPTZ NOT NULL,
    twin_id TEXT UNIQUE)`);
  await db.query('CREATE INDEX IF NOT EXISTS app_sensor_samples_building ON app_sensor_samples(building_id, measured_at)');
  await db.query('CREATE INDEX IF NOT EXISTS app_sensor_samples_sensor ON app_sensor_samples(sensor_id, measured_at) WHERE twin_id IS NOT NULL');
  // Einmalig und wiederholbar: vorhandene Gerätewerte übernehmen, dann das Anzeigefenster kürzen.
  await db.query(`INSERT INTO app_sensor_samples(user_id,building_id,sensor_id,metric,value,source,measured_at,twin_id)
    SELECT r.user_id,(r.data->>'building_id')::integer,r.data->>'sensor_id',r.data->>'metric',(r.data->>'value')::double precision,
      coalesce(r.data->>'source','real'),(r.data->>'measured_at')::timestamptz,r.id
    FROM app_twin_records r
    WHERE r.entity='Measurement' AND coalesce(r.data->>'quality','ok')='ok'
      AND r.data->>'building_id' ~ '^[0-9]{1,9}$' AND r.data->>'measured_at' IS NOT NULL AND jsonb_typeof(r.data->'value')='number'
      AND EXISTS(SELECT 1 FROM app_buildings b WHERE b.id=(r.data->>'building_id')::integer)
      AND r.data->>'sensor_id' IN (SELECT jsonb_each_text.value FROM app_sensor_devices d, jsonb_each_text(d.sensors) WHERE d.user_id=r.user_id)
    ON CONFLICT (twin_id) DO NOTHING`);
  const sensors = (await db.query('SELECT DISTINCT sensor_id FROM app_sensor_samples WHERE twin_id IS NOT NULL')).rows.map(row => row.sensor_id);
  if (sensors.length) await trimDisplay(db, sensors);
}

/** Speichert einen Gerätewert im Archiv; twinID verknüpft ihn mit dem Anzeigedatensatz (null, wenn keiner angelegt wurde). */
async function archiveSample(c, { userID, buildingID, sensorID, metric, value, source, measuredAt, twinID = null }) {
  await c.query(`INSERT INTO app_sensor_samples(user_id,building_id,sensor_id,metric,value,source,measured_at,twin_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (twin_id) DO NOTHING`,
  [userID, buildingID, sensorID, metric, value, source, measuredAt, twinID]);
}

/**
 * Entfernt archivierte Anzeigewerte dieser Sensoren, die älter als das Fenster sind. Je Sensor bleibt der neueste
 * Anzeigewert stehen, das Archiv bleibt vollständig.
 */
async function trimDisplay(c, sensorIDs, now = Date.now()) {
  const old = (await c.query(`SELECT twin_id FROM (
      SELECT twin_id, measured_at, ROW_NUMBER() OVER (PARTITION BY sensor_id ORDER BY measured_at DESC, id DESC) AS newest
      FROM app_sensor_samples WHERE sensor_id = ANY($1::text[]) AND twin_id IS NOT NULL) s
    WHERE newest > 1 AND measured_at < $2`,
  [sensorIDs, new Date(now - WINDOW_HOURS * 3600000).toISOString()])).rows.map(row => row.twin_id);
  if (!old.length) return 0;
  await c.query("DELETE FROM app_twin_records WHERE id = ANY($1::text[]) AND entity='Measurement'", [old]);
  await c.query('UPDATE app_sensor_samples SET twin_id=NULL WHERE twin_id = ANY($1::text[])', [old]);
  return old.length;
}

module.exports = { initSensorArchive, archiveSample, trimDisplay, WINDOW_HOURS };
