// Compare readings from the same thermostat, room and setpoint over time.
const MINUTE = 60000;
const MIN_DURATION = 120 * MINUTE;
const MAX_GAP = 75 * MINUTE; // Vilisto can poll once an hour, with some timing variation.
const MIN_DEFICIT_C = 1;
const MAX_RISE_C = 0.3;
const difference = (a, b) => Math.round((a - b) * 100) / 100;

function assessThermostat(samples, now) {
  const [latest] = samples;
  if (!latest || now - latest.time > MAX_GAP || !Number.isFinite(latest.target_c) || !Number.isFinite(latest.value)) return null;

  const current = {
    target_c: latest.target_c,
    actual_c: latest.value,
    difference_c: difference(latest.target_c, latest.value),
    measured_at: new Date(latest.time).toISOString(),
    observed_minutes: null,
    check_balancing: false,
  };
  let laterTime = latest.time;
  let hottestLater = latest.value;
  let count = 0;
  for (const sample of samples) {
    if (sample.target_c !== latest.target_c || !Number.isFinite(sample.value) || laterTime - sample.time > MAX_GAP
      || difference(latest.target_c, sample.value) < MIN_DEFICIT_C
      || difference(hottestLater, sample.value) > MAX_RISE_C) break;
    count++;
    const duration = latest.time - sample.time;
    if (duration >= MIN_DURATION && count >= 3) {
      return { ...current, observed_minutes: Math.floor(duration / MINUTE), check_balancing: true };
    }
    laterTime = sample.time;
    hottestLater = Math.max(hottestLater, sample.value);
  }
  return current;
}

async function roomHeating(db, building, { roomID = null, now = Date.now() } = {}) {
  const from = new Date(now - MIN_DURATION - 2 * MAX_GAP).toISOString();
  const until = new Date(now).toISOString();
  const { rows } = await db.query(`SELECT r.id, r.data->>'name' AS name, r.data->>'room_code' AS room_code,
      f.data->>'name' AS floor, s.id AS sensor_id, v.value, v.measured_at,
      CASE WHEN v.room_id_at_reading=r.id THEN v.target_c END AS target_c
    FROM app_vilisto_samples v
    JOIN app_vilisto_devices d USING (building_id, customer_id, thermostat_id)
    JOIN app_twin_records s ON s.id=d.sensor_id AND s.user_id=$2 AND s.entity='Sensor'
      AND s.data->>'building_id'=$1::int::text AND s.data->>'metric'='temperature'
      AND s.data->>'source'='real' AND COALESCE(s.data->>'status','aktiv')='aktiv'
    JOIN app_twin_records r ON r.id=s.data->>'room_id' AND r.user_id=s.user_id AND r.entity='Room'
      AND r.data->>'building_id'=$1::int::text AND r.data->>'source' IS DISTINCT FROM 'demo'
    LEFT JOIN app_twin_records f ON f.id=r.data->>'floor_id' AND f.user_id=r.user_id AND f.entity='Floor'
      AND f.data->>'building_id'=$1::int::text
    WHERE v.building_id=$1 AND v.measured_at BETWEEN $3 AND $4
      AND ($5::text IS NULL OR r.id=$5)
    ORDER BY r.id, s.id, v.measured_at DESC`, [building.id, building.user_id, from, until, roomID]);

  const rooms = new Map();
  for (const { id, name, room_code, floor, sensor_id, value, target_c, measured_at } of rows) {
    if (!rooms.has(id)) rooms.set(id, { id, name, room_code, floor, sensors: new Map() });
    const { sensors } = rooms.get(id);
    if (!sensors.has(sensor_id)) sensors.set(sensor_id, []);
    sensors.get(sensor_id).push({ value, target_c, time: new Date(measured_at).getTime() });
  }
  return [...rooms.values()].flatMap(({ sensors, ...room }) => {
    const readings = [...sensors.values()].map(samples => assessThermostat(samples, now)).filter(Boolean);
    const latest = readings.sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
    if (!latest || readings.some(reading => reading.target_c !== latest.target_c)) return [];
    // Other thermostats in the room can contradict the latest thermostat's assessment.
    const heating = readings.every(reading => reading.check_balancing)
      ? latest : { ...latest, check_balancing: false, observed_minutes: null };
    return [{ ...room, heating }];
  });
}

module.exports = { roomHeating };
