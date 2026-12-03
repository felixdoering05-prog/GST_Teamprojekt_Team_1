// Kapazitiver Bodenfeuchtesensor (Minze in der Küche): nur im Web-Dashboard sichtbar.
// Die iPhone-App dekodiert Messgrößen als festes Enum; App-Endpunkte dürfen soil_moisture daher nicht liefern.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {PGlite}=require('@electric-sql/pglite'),{randomBytes,randomUUID,createHash}=require('crypto');
const {initAccounts,accountRouter}=require('../src/accounts'),{service}=require('../src/twin');
const {evaluateValue,formatValue,mergeThresholds,METRIC_META}=require('../src/twin/thresholdRules');
const bytes=Buffer.from("ISO-10303-21;HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;DATA;#1500=IFCSPACE('0xJTxmotLAXekNhP8q7Df8',$,'EG-04',$,$,$,$,'Küche',$,.INTERNAL.,$);ENDSEC;END-ISO-10303-21;");
let db,server,url,owner,building,doc,device;
before(async()=>{
 const pg=new PGlite();await pg.waitReady;db={query:(s,p)=>pg.query(s,p),connect:async()=>({query:(s,p)=>pg.query(s,p),release(){}}),end:()=>pg.close()};await initAccounts(db);
 owner=(await db.query("INSERT INTO app_users(name,email,password_hash) VALUES('Owner','owner@example.test','unused') RETURNING id")).rows[0];owner.token=randomBytes(32).toString('hex');
 await db.query("INSERT INTO app_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(owner.token).digest('hex'),owner.id]);
 building=(await db.query("INSERT INTO app_buildings(user_id,name) VALUES($1,'Zuhause') RETURNING id",[owner.id])).rows[0].id;
 doc=(await db.query("INSERT INTO app_documents(building_id,name,mime_type,size,content) VALUES($1,'Wohnung.ifc','application/x-step',$2,$3) RETURNING id",[building,bytes.length,bytes])).rows[0].id;
 const app=express();app.use(express.json());app.use('/api/v1',accountRouter(db));server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));url=`http://127.0.0.1:${server.address().port}/api/v1`;
 device=(await req(owner,`/buildings/${building}/sensor-devices`,'POST',{room:'Küche Minze'})).data;
});
after(async()=>{if(server)await new Promise(r=>server.close(r));await db.end()});
async function req(user,path,method='GET',body,headers={}){const r=await fetch(url+path,{method,headers:{'Content-Type':'application/json','Connection':'close',...(user?{'X-D21-Session':user.token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
const send=values=>req(null,'/sensor-input','POST',{request_key:randomUUID(),...values},{'X-D21-Device':device.token});

test('soil moisture thresholds: red (critical) below 30 %, warning below 40 %',()=>{
 assert.equal(evaluateValue('soil_moisture',25).level,'critical');
 assert.equal(evaluateValue('soil_moisture',35).level,'warning');
 assert.equal(evaluateValue('soil_moisture',80).level,'ok');
 assert.equal(formatValue('soil_moisture',42),'42 %');
 assert.deepEqual(mergeThresholds([{metric:'soil_moisture',warning_min:null,critical_min:20}]).soil_moisture,{warning_min:null,warning_max:null,critical_min:20,critical_max:null});
 assert.equal(Object.hasOwn(METRIC_META,'soil_moisture'),false,'App-Messgrößen bleiben unverändert');
});

test('device can be switched to the soil moisture sensor and placed in the kitchen',async()=>{
 const r=await req(owner,`/sensor-devices/${device.id}`,'PUT',{hardware:'soil_moisture',document_id:doc,space_id:1500,revision:0});
 assert.equal(r.status,200,JSON.stringify(r.data));assert.deepEqual({hardware:r.data.hardware,source:r.data.source,room:r.data.room},{hardware:'soil_moisture',source:'real',room:'EG-04 · Küche'});
 assert.equal((await req(owner,`/sensor-devices/${device.id}`,'PUT',{hardware:'bme280',revision:1})).status,400,'echte Hardware nicht umstellbar');
 const sensors=(await service(db,owner.id).entities.Sensor.filter({building_id:String(building),source:'real'})).items;
 assert.deepEqual(sensors.map(s=>[s.metric,s.unit,s.name]),[['soil_moisture','%','Küche Bodenfeuchte']]);
});

test('soil sensor accepts exactly soil_moisture in 0–100 % and stores it as real measurement',async()=>{
 assert.equal((await send({temperature:21})).status,400);
 assert.equal((await send({soil_moisture:120})).status,400);
 assert.equal((await send({soil_moisture:-1})).status,400);
 const ok=await send({soil_moisture:27});assert.equal(ok.status,201);assert.deepEqual(ok.data,{imported:1,source:'real'});
 const m=(await service(db,owner.id).entities.Measurement.filter({building_id:String(building),source:'real'})).items;
 assert.deepEqual(m.map(x=>[x.metric,x.value,x.unit]),[['soil_moisture',27,'%']]);
});

test('app endpoints with metric enum never return soil_moisture (installed iPhone app would reject the response)',async()=>{
 for(const path of [`/buildings/${building}/telemetry?source=real`,`/buildings/${building}/telemetry/esp32`,`/buildings/${building}/telemetry/live`,`/buildings/${building}/telemetry/room-temperatures`]){
  const r=await req(owner,path);assert.equal(r.status,200,path);
  const json=JSON.stringify({...r.data,thresholds:undefined});
  assert.equal(json.includes('soil_moisture'),false,path);
 }
});

test('BIM viewer overlay shows soil moisture in the kitchen, rated critical below 30 %',async()=>{
 // iOS dekodiert metric im Overlay als Text (RoomSensorOverlay.Value), daher ist Bodenfeuchte hier erlaubt.
 const r=await req(owner,`/documents/${doc}/sensor-overlay`);assert.equal(r.status,200);
 const kitchen=r.data.rooms.find(x=>x.space_id===1500);assert.ok(kitchen);
 assert.deepEqual(kitchen.values.map(v=>[v.metric,v.value,v.unit,v.label,v.level]),[['soil_moisture',27,'%','Bodenfeuchte','critical']]);
 const api=service(db,owner.id).entities;
 await api.ThresholdConfig.create({metric:'soil_moisture',unit:'%',warning_min:null,warning_max:null,critical_min:20,critical_max:null});
 assert.equal((await req(owner,`/documents/${doc}/sensor-overlay`)).data.rooms.find(x=>x.space_id===1500).values[0].level,'ok','eigene Grenzwerte gelten');
});
