const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {PGlite}=require('@electric-sql/pglite'),{randomUUID}=require('crypto');
const {initAccounts,accountRouter}=require('../src/accounts');
let db,server,url,a,b,building,device;
before(async()=>{const pg=new PGlite();await pg.waitReady;db={query:(s,p)=>pg.query(s,p),connect:async()=>({query:(s,p)=>pg.query(s,p),release(){}})};await initAccounts(db);const app=express();app.use(express.json());app.use('/api/v1',accountRouter(db));server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));url='http://127.0.0.1:'+server.address().port+'/api/v1';a=(await request('/auth/register','POST',{name:'Owner',email:'owner@example.test',password:'SafeTestPassword123'})).data;b=(await request('/auth/register','POST',{name:'Other',email:'other@example.test',password:'SafeTestPassword456'})).data;building=(await request('/buildings','POST',{name:'Test'},a.token)).data;db.close=()=>pg.close();});
after(async()=>{await new Promise(r=>server.close(r));await db.close()});
async function request(path,method='GET',body,token,dev){const r=await fetch(url+path,{method,headers:{'Content-Type':'application/json',...(token?{'X-D21-Session':token}:{}),...(dev?{'X-D21-Device':dev}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
const values=()=>({request_key:randomUUID(),temperature:22.5,humidity:48,co2:750});
test('only building owner can provision a simulation device',async()=>{assert.equal((await request('/buildings/'+building.id+'/sensor-devices','POST',{room:'Office'})).status,401);assert.equal((await request('/buildings/'+building.id+'/sensor-devices','POST',{room:'Office'},b.token)).status,404);const r=await request('/buildings/'+building.id+'/sensor-devices','POST',{room:'Office'},a.token);assert.equal(r.status,201);device=r.data;assert.match(device.token,/^[a-f0-9]{64}$/);assert.equal(device.source,'demo');});
test('device submits exactly three demo readings; retries are idempotent',async()=>{assert.equal((await request('/sensor-input','POST',values())).status,401);const payload=values();const r=await request('/sensor-input','POST',payload,null,device.token);assert.equal(r.status,201,JSON.stringify(r.data));assert.equal(r.data.source,'demo');assert.equal((await request('/sensor-input','POST',payload,null,device.token)).status,200);assert.equal((await request('/sensor-input','POST',{...payload,co2:900},null,device.token)).status,409);assert.equal((await request('/sensor-input','POST',values(),null,device.token)).status,429);const rows=(await db.query("SELECT data FROM app_twin_records WHERE entity='Measurement'")).rows;assert.equal(rows.length,3);assert.ok(rows.every(r=>r.data.source==='demo'&&r.data.room_id===device.room_id&&r.data.building_id===String(building.id)));});
test('device cannot choose real source or another building, and can be revoked',async()=>{assert.equal((await request('/sensor-input','POST',{...values(),source:'real'},null,device.token)).status,400);assert.equal((await request('/sensor-input','POST',{...values(),co2:-1},null,device.token)).status,400);await request('/sensor-devices/'+device.id,'DELETE',null,b.token);assert.equal((await db.query('SELECT revoked FROM app_sensor_devices WHERE id=$1',[device.id])).rows[0].revoked,false);await request('/sensor-devices/'+device.id,'DELETE',null,a.token);assert.equal((await request('/sensor-input','POST',values(),null,device.token)).status,401);});

test('known problems are named for the device, logged without values and leave nothing half saved',async()=>{
 const made=await request('/buildings/'+building.id+'/sensor-devices','POST',{room:'Grund'},a.token);assert.equal(made.status,201);
 const token=made.data.token,row=(await db.query('SELECT user_id,sensors FROM app_sensor_devices WHERE id=$1',[made.data.id])).rows[0];
 const logs=[],original=console.error;console.error=(...parts)=>logs.push(parts.join(' '));
 const count=async()=>Number((await db.query("SELECT count(*) n FROM app_twin_records WHERE entity='Measurement' AND user_id=$1",[row.user_id])).rows[0].n);
 const total=async()=>Number((await db.query('SELECT (SELECT count(*) FROM app_twin_records WHERE user_id=$1)+(SELECT count(*) FROM app_buildings WHERE user_id=$1) AS n',[row.user_id])).rows[0].n);
 try{
  // Ein Platz frei, drei Werte im Paket: Auch der erste darf nicht gespeichert bleiben.
  await db.query("INSERT INTO app_twin_records(id,user_id,entity,data) SELECT 'fill-'||n,$1,'Note','{}'::jsonb FROM generate_series(1,$2::int) n",[row.user_id,19999-await total()]);
  const before=await count(),full=await request('/sensor-input','POST',values(),null,token);
  assert.equal(full.status,413);assert.match(full.data.error,/20\.000/);assert.equal(await count(),before);
  await db.query("DELETE FROM app_twin_records WHERE id LIKE 'fill-%'");
  // Der abgelehnte Versuch zählt nicht: Das Gerät kann sofort erneut senden.
  await db.query("UPDATE app_twin_records SET data=data||'{\"metric\":\"humidity\"}' WHERE id=$1",[row.sensors.co2]);
  assert.equal((await request('/sensor-input','POST',values(),null,token)).status,409);
  await db.query('DELETE FROM app_twin_records WHERE id=$1',[row.sensors.co2]);
  assert.equal((await request('/sensor-input','POST',values(),null,token)).status,409);
  assert.equal(await count(),before);
 }finally{console.error=original;await db.query("DELETE FROM app_twin_records WHERE id LIKE 'fill-%'");}
 assert.deepEqual(logs,['Sensor input rejected: account_limit 413','Sensor input rejected: sensor_mapping 409','Sensor input rejected: sensor_missing 409']);
});
