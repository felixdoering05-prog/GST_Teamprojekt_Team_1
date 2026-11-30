const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { PGlite } = require('@electric-sql/pglite');
const { randomBytes, createHash } = require('node:crypto');
const { initAccounts, accountRouter } = require('../src/accounts');
const { service } = require('../src/twin');
const { runTool } = require('../src/assistant-tools');
const { bucketSeries, climateOverview, liveClimate, climateHistory } = require('../src/live-climate');

const NOW = Date.now(), MINUTE = 60000, HOUR = 60 * MINUTE, ROOMS = 80;
const iso = time => new Date(time).toISOString();
let db, server, url, owner, outsider, building, foreign, rooms, empty, api;

before(async () => {
  const pg = new PGlite(); await pg.waitReady;
  db = { query: (s, p) => pg.query(s, p), connect: async () => ({ query: (s, p) => pg.query(s, p), release() {} }), end: () => pg.close() };
  await initAccounts(db);
  const user = async name => {
    const row = (await db.query("INSERT INTO app_users(name,email,password_hash) VALUES($1,$2,'unused') RETURNING id", [name, name + '@example.test'])).rows[0];
    row.token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO app_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 day')", [createHash('sha256').update(row.token).digest('hex'), row.id]);
    return row;
  };
  owner = await user('Owner'); outsider = await user('Outsider');
  building = (await db.query("INSERT INTO app_buildings(user_id,name) VALUES($1,'D21') RETURNING *", [owner.id])).rows[0];
  foreign = (await db.query("INSERT INTO app_buildings(user_id,name) VALUES($1,'Fremd') RETURNING *", [outsider.id])).rows[0];
  api = service(db, owner.id).entities;
  const base = { building_id: String(building.id), source: 'real' };
  const floor = await api.Floor.create({ name: 'EG', level: 0, building_id: String(building.id) });
  rooms = [];
  // 80 Räume mit je zwei Thermostaten: mehr als die alten Grenzen von 100 Sensoren und 500 Messwerten.
  for (let i = 0; i < ROOMS; i++) {
    const room = await api.Room.create({ ...base, name: `Raum ${i}`, room_code: String(i), floor_id: floor.id });
    rooms.push(room);
    for (let k = 0; k < 2; k++) {
      const id = 1000 + i * 2 + k;
      const sensor = await api.Sensor.create({ ...base, sensor_code: `VILISTO-${id}`, name: `Thermostat ${id}`, metric: 'temperature', unit: '°C', status: 'aktiv', room_id: room.id });
      await db.query('INSERT INTO app_vilisto_devices(building_id,customer_id,thermostat_id,sensor_id) VALUES($1,42,$2,$3)', [building.id, id, sensor.id]);
      // Archiv: 20 Stunden alt (nicht mehr in den Anzeigewerten) und aktuell.
      for (const [age, value] of [[20 * HOUR, 18 + k], [100 * HOUR, 15], [10 * MINUTE, 21 + k]])
        await db.query('INSERT INTO app_vilisto_samples(building_id,customer_id,thermostat_id,value,measured_at) VALUES($1,42,$2,$3,$4)', [building.id, id, value, iso(NOW - age)]);
      await api.Measurement.create({ ...base, sensor_id: sensor.id, sensor_code: sensor.sensor_code, room_id: room.id, metric: 'temperature', value: 21 + k, unit: '°C', measured_at: iso(NOW - (20 - k * 10) * MINUTE), quality: 'ok' });
    }
  }
  empty = await api.Room.create({ ...base, name: 'Lager', room_code: 'L' });
  const app = express(); app.use(express.json()); app.use('/api/v1', accountRouter(db));
  server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(async () => { await new Promise(r => server.close(r)); await db.end(); });
const get = async (path, user = owner) => {
  const response = await fetch(url + path, { headers: user ? { 'X-D21-Session': user.token } : {} });
  return { status: response.status, data: await response.json() };
};
const path = () => `/buildings/${building.id}/telemetry`;

test('live and history need access to the building and valid parameters', async () => {
  for (const route of ['/live', '/history', '/heating']) {
    assert.equal((await get(path() + route, null)).status, 401);
    assert.equal((await get(path() + route, outsider)).status, 404);
  }
  assert.equal((await get(path() + '/history?hours=5000')).status, 400);
  assert.equal((await get(path() + '/history?hours=24&hours=168')).status, 400);
  assert.equal((await get(path() + '/history?room=unbekannt')).status, 404);
  assert.equal((await get(path() + "/history?room=' OR 1")).status, 404);
  const other = await service(db, outsider.id).entities.Room.create({ name: 'Fremd', room_code: 'F', building_id: String(foreign.id), source: 'real' });
  assert.equal((await get(path() + '/history?room=' + other.id)).status, 404);
});

test('live returns every room and sensor and uses the newest value per room', async () => {
  const { data } = await get(path() + '/live');
  assert.equal(data.sensors, ROOMS * 2);
  assert.equal(data.unassigned, 0);
  assert.equal(data.rooms.filter(r => r.values.length).length, ROOMS);
  assert.equal(data.thresholds.temperature.warning_max, 26);
  assert.deepEqual(data.floors.map(f => [f.name, f.level]), [['EG', 0]]);
  const room = data.rooms.find(r => r.id === rooms[7].id);
  assert.deepEqual([room.values[0].value, room.values[0].provider, room.values[0].stale], [22, 'vilisto', false]);
  assert.equal(room.heating, undefined); // Existing archive rows have no setpoint.
  assert.equal(room.sensors.length, 2);
  assert.deepEqual(data.rooms.find(r => r.id === empty.id).values, []);
});

test('history reads the Vilisto archive beyond the display window and groups by room or sensor', async () => {
  const day = (await get(path() + '/history')).data;
  assert.deepEqual([day.hours, day.step_seconds, day.room_id], [24, 3600, null]);
  assert.deepEqual(Object.keys(day.series), ['temperature']);
  const points = day.series.temperature;
  assert.equal(points.length, 2);
  // Gebäude: erst je Raum mitteln (18 und 19 → 18,5), dann über 80 Räume.
  assert.deepEqual([points[0].avg, points[0].min, points[0].max, points[0].count], [18.5, 18.5, 18.5, ROOMS]);
  const room = (await get(path() + '/history?room=' + rooms[0].id)).data.series.temperature;
  assert.deepEqual([room[0].avg, room[0].min, room[0].max, room[0].count], [18.5, 18, 19, 2]);
  const week = (await get(path() + '/history?hours=168')).data.series.temperature;
  assert.equal(week[0].avg, 15);
  assert.deepEqual((await get(path() + '/history?room=' + empty.id)).data.series, {});
});

test('demo, inactive, unassigned, future and unusable values never appear', async () => {
  const base = { building_id: String(building.id), source: 'real', status: 'aktiv', metric: 'humidity', unit: '%' };
  const add = async (code, extra, ...points) => {
    const { room = true, ...fields } = extra;
    const sensor = await api.Sensor.create({ ...base, sensor_code: code, name: code, ...(room ? { room_id: empty.id } : {}), ...fields });
    for (const [value, at, more] of points) await api.Measurement.create({ building_id: base.building_id, sensor_id: sensor.id, sensor_code: code, metric: 'humidity', unit: '%', value, measured_at: iso(at), source: extra.source || 'real', quality: 'ok', ...more });
    return sensor;
  };
  const good = await add('GUT', {}, [40, NOW - 2 * MINUTE], [99, NOW + HOUR], [98, NOW - MINUTE, { quality: 'verdaechtig' }], [97, NOW - 30, { source: 'demo' }]);
  await add('DEMO', { source: 'demo' }, [10, NOW]);
  await add('AUS', { status: 'inaktiv' }, [11, NOW]);
  await add('OHNE', { room: false }, [12, NOW]);
  const widerrufen = await add('WEG', {}, [13, NOW]);
  await db.query('INSERT INTO app_sensor_devices(id,user_id,building_id,token_hash,sensors,revoked) VALUES($1,$2,$3,$1,$4,true)', ['weg', owner.id, building.id, JSON.stringify({ humidity: widerrufen.id })]);
  const live = await liveClimate(db, { id: building.id, user_id: owner.id }, NOW);
  const room = live.rooms.find(r => r.id === empty.id);
  assert.deepEqual(room.sensors.map(s => [s.id, s.value, s.stale]), [[good.id, 40, false]]);
  assert.equal(live.unassigned, 1);
  const history = await climateHistory(db, { id: building.id, user_id: owner.id }, { roomID: empty.id }, NOW);
  assert.deepEqual(history.series.humidity.map(p => p.avg), [40]);
  // Eigene Sensoren gelten nach 15 Minuten als veraltet, Vilisto erst nach zwei Stunden.
  const later = await liveClimate(db, { id: building.id, user_id: owner.id }, NOW + 30 * MINUTE);
  assert.equal(later.rooms.find(r => r.id === empty.id).values[0].stale, true);
  assert.equal(later.rooms.find(r => r.id === rooms[0].id).values[0].stale, false);
});

test('Home Assistant sensors use their effective room in live and history', async () => {
  await db.query("INSERT INTO app_ha_links(id,building_id,user_id,status,mode) VALUES('link',$1,$2,'active','app')", [building.id, owner.id]);
  await db.query("INSERT INTO app_ha_entities(link_id,entity_id,name,metric,source_unit,selected,room_id) VALUES('link','sensor.co2','CO2','co2','ppm',true,$1),('link','sensor.frei','Frei','co2','ppm',true,NULL)", [empty.id]);
  for (const [value, age] of [[900, 5 * MINUTE], [700, 3 * HOUR]])
    await db.query("INSERT INTO app_ha_samples(link_id,entity_id,metric,value,measured_at) VALUES('link','sensor.co2','co2',$1,$2)", [value, iso(NOW - age)]);
  const live = await liveClimate(db, { id: building.id, user_id: owner.id }, NOW);
  const value = live.rooms.find(r => r.id === empty.id).values.find(v => v.metric === 'co2');
  assert.deepEqual([value.value, value.unit, value.provider, value.stale], [900, 'ppm', 'home-assistant', false]);
  assert.equal(live.unassigned, 2);
  const history = (await get(path() + '/history?room=' + empty.id)).data;
  assert.deepEqual(history.series.co2.map(p => p.avg), [700, 900]);
});

test('buckets average each group first so many samples do not outweigh one room', () => {
  const series = bucketSeries([
    { group: 'a', metric: 'temperature', bucket: 0, sum: 200, count: 10 },
    { group: 'b', metric: 'temperature', bucket: 0, sum: 30, count: 1 },
  ]);
  assert.deepEqual(series.temperature, [{ time: '1970-01-01T00:00:00.000Z', avg: 25, min: 20, max: 30, count: 2 }]);
});

test('overview ranks rooms for Nala, ignores outdated values and hides internal codes', () => {
  const value = (v, stale = false) => [{ metric: 'temperature', value: v, measured_at: '2026-11-30T10:00:00.000Z', stale }];
  const live = { generated_at: 'x', floors: [{ id: 'f', name: 'EG' }], thresholds: { temperature: { warning_min: 19, warning_max: 26 } }, rooms: [
    { name: 'Labor', room_code: '0.02', floor_id: 'f', values: value(27) }, { name: 'Lager', room_code: 'ROOM-ab12', floor_id: null, values: value(17.4) },
    { name: 'Alt', room_code: '9', floor_id: 'f', values: value(2, true) }, { name: 'Leer', room_code: '8', floor_id: 'f', values: [] }, { name: 'Büro', room_code: '0.03', floor_id: 'f', values: value(21) }] };
  const t = climateOverview(live).metrics[0];
  assert.deepEqual([t.lowest[0].room, t.lowest[0].value, t.highest[0].room, t.highest[0].floor], ['Lager', 17.4, '0.02 Labor', 'EG']);
  assert.deepEqual([t.rooms_current, t.rooms_outdated, t.below_target, t.above_target, t.average], [3, 1, 1, 1, 21.8]);
  assert.equal(JSON.stringify(t).includes('Alt'), false);
  assert.deepEqual(climateOverview(live, { room: 'büro', floor: 'eg' }).metrics[0].rooms, [['0.03 Büro', 'EG', 21]]);
  assert.deepEqual(climateOverview(live, { metric: 'co2' }).metrics, []);
});

test('chat tool finds all 80 rooms within the size limit and needs read access', async () => {
  const run = (user, args = {}) => runTool(db, { user: user.id, building: building.id }, 'room_climate', args);
  const result = await run(owner, { metric: 'temperature' });
  assert.equal(result.truncated, undefined);
  assert.equal(result.metrics[0].rooms_current, ROOMS);
  assert.equal(result.metrics[0].rooms.length, ROOMS);
  assert.ok((await run(outsider)).error);
  const guest = (await db.query("INSERT INTO app_users(name,email,password_hash) VALUES('Gast','gast@example.test','unused') RETURNING id")).rows[0];
  const role = (await db.query("INSERT INTO app_building_roles(building_id,role_key,name,sort_order,permissions) VALUES($1,'gast','Gast',90,$2) RETURNING id", [building.id, JSON.stringify({ assistant: 'edit', buildings: 'read', structure: 'read', sensors: 'none' })])).rows[0];
  await db.query("INSERT INTO app_building_members(building_id,user_id,status,role_id) VALUES($1,$2,'accepted',$3)", [building.id, guest.id, role.id]);
  assert.match((await run(guest)).error, /Leserechte/);
  assert.match((await runTool(db, { user: guest.id, building: building.id }, 'room_heating', {})).error, /Leserechte/);
});
