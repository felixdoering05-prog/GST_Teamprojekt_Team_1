const express=require('express');
const {createHash,randomUUID}=require('node:crypto');
const {accessibleBuilding,findBuildingRoom,validRoomID}=require('./collaboration');
const {can}=require('./team-permissions');
const {service}=require('./twin');
const {mergeThresholds,METRIC_META}=require('./twin/thresholdRules');
const {liveClimate,climateHistory,RANGES}=require('./live-climate');
const {roomHeating}=require('./room-heating');
const {haTelemetry,haRoomTemperatures,haRoomClimate}=require('./ha-import');
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const text=(v,max=100)=>typeof v==='string'?v.slice(0,max):'';
const validSource=v=>v==='real'||v==='demo';
function validTimestamp(value){
 if(typeof value!=='string'||value.length>40)return false;
 const m=/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d{1,3})?(?:Z|([+-])(\d\d):(\d\d))$/.exec(value);if(!m)return false;
 const [year,month,day,hour,minute,second]=m.slice(1,7).map(Number);
 const leap=year%4===0&&(year%100!==0||year%400===0),days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 return year>0&&month>=1&&month<=12&&day>=1&&day<=days[month-1]&&hour<24&&minute<60&&second<60&&(!m[7]||Number(m[8])<24&&Number(m[9])<60)&&Number.isFinite(Date.parse(value));
}
async function initTelemetry(db){
 await db.query(`CREATE TABLE IF NOT EXISTS app_measurement_imports (
 building_id INTEGER NOT NULL REFERENCES app_buildings(id) ON DELETE CASCADE,
 user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 request_key TEXT NOT NULL,payload_hash TEXT NOT NULL,result JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(building_id,user_id,request_key))`);
}
async function telemetrySnapshot(db,building,source,sensorIDs=null){
 if(!validSource(source))fail('Bitte Echt- oder Demodaten auswählen.');
 const scoped=sensorIDs!==null;
 const records=async(entity,limit)=>(await db.query(`SELECT id,data FROM app_twin_records WHERE user_id=$1 AND entity=$2 AND data->>'building_id'=$3 AND data->>'source'=$4 ${scoped?`AND ${entity==='Sensor'?'id':"data->>'sensor_id'"}=ANY($5::text[])`:''} ORDER BY created_at DESC,id LIMIT ${limit+1}`,[building.user_id,entity,String(building.id),source,...(scoped?[sensorIDs]:[])])).rows;
 const [sensors,measurements,energy,thresholdRows,roomRows]=await Promise.all([
  records('Sensor',scoped?60:100),records('Measurement',500),scoped?Promise.resolve([]):records('EnergyReading',100),
  db.query("SELECT data FROM app_twin_records WHERE user_id=$1 AND entity='ThresholdConfig' ORDER BY created_at,id LIMIT 100",[building.user_id]),
  db.query("SELECT id,data->>'name' AS name FROM app_twin_records WHERE user_id=$1 AND entity='Room' AND data->>'building_id'=$2",[building.user_id,String(building.id)])
 ]);
 const roomNames=new Map(roomRows.rows.map(r=>[r.id,r.name]));
 const thresholds=mergeThresholds(thresholdRows.rows.map(r=>r.data));
 // Home-Assistant-Werte sind importierte Echtdaten und erscheinen nur bei source=real.
 const ha=!scoped&&source==='real'?await haTelemetry(db,building):{sensors:[],measurements:[],truncated:false};
 const own=measurements.slice(0,500).filter(r=>METRIC_META[r.data.metric]&&typeof r.data.value==='number'&&Number.isFinite(r.data.value)&&Number.isFinite(Date.parse(r.data.measured_at))).map(({id,data:d})=>({id,sensor_id:text(d.sensor_id),sensor_code:text(d.sensor_code),metric:d.metric,value:d.value,unit:METRIC_META[d.metric].unit,measured_at:new Date(d.measured_at).toISOString(),source,quality:['ok','verdaechtig','fehlend'].includes(d.quality)?d.quality:'ok'}));
 const merged=[...own,...ha.measurements].sort((a,b)=>b.measured_at.localeCompare(a.measured_at)||a.id.localeCompare(b.id));
 const points=merged.slice(0,500).sort((a,b)=>a.measured_at.localeCompare(b.measured_at)||a.id.localeCompare(b.id));
 return {source,generated_at:new Date().toISOString(),truncated:sensors.length>(scoped?60:100)||measurements.length>500||energy.length>100||ha.truncated||merged.length>500,
  scope:'Maximal 100 Sensoren, 500 zuletzt gespeicherte Messungen und 100 zuletzt gespeicherte Energiezeiträume dieses Gebäudes. Echt/Demo getrennt. Quelle real bedeutet importiert, nicht unabhängig verifiziert.',
  sensors:sensors.slice(0,100).filter(r=>METRIC_META[r.data.metric]).map(({id,data:d})=>({id,sensor_code:text(d.sensor_code),name:text(d.name)||text(d.sensor_code),metric:d.metric,unit:METRIC_META[d.metric].unit,status:text(d.status),room_id:text(d.room_id),room_name:text(roomNames.get(d.room_id)),source})).concat(ha.sensors).slice(0,100),
  measurements:points,
  energy:energy.slice(0,100).filter(r=>typeof r.data.value==='number'&&Number.isFinite(r.data.value)).map(({id,data:d})=>({id,medium:text(d.medium),value:d.value,unit:text(d.unit,20),period_start:text(d.period_start),period_end:text(d.period_end),source})),thresholds};
}
async function analysisContext(db,building,source){
 const snapshot=await telemetrySnapshot(db,building,source);
 const metrics=Object.keys(METRIC_META).map(metric=>{
  const points=snapshot.measurements.filter(p=>p.metric===metric&&p.quality==='ok');
  if(!points.length)return {metric,count:0};
  const values=points.map(p=>p.value);return {metric,unit:METRIC_META[metric].unit,count:points.length,min:Math.min(...values),max:Math.max(...values),mean:Number((values.reduce((a,b)=>a+b,0)/values.length).toFixed(3)),first_at:points[0].measured_at,last_at:points.at(-1).measured_at};
 });
 return {mode:'measurement-analysis',building:{name:building.name},source,metrics,thresholds:snapshot.thresholds,truncated:snapshot.truncated,
  limitations:['Begrenzter Ausschnitt zuletzt gespeicherter Werte, keine vollständigen Zeitreihen.','Nur Qualität ok; keine Dateiinhalte, Adresse, Namen von Personen, Chatverläufe oder Zugangsdaten.','Mittelwerte können mehrere Sensoren zusammenfassen. Keine Raumdiagnose, Prognose oder Modelltraining.','real = als Messung importiert, nicht unabhängig verifiziert; demo = Beispieldaten.'],scope:snapshot.scope};
}
async function roomTemperatures(db, building) {
 const params = [building.user_id, String(building.id)];
 const [rooms, floors, readings, thresholds] = await Promise.all([
  db.query(`SELECT id, data->>'name' AS name, data->>'room_code' AS room_code, data->>'floor_id' AS floor_id,
   data->>'ifc_global_id' AS ifc_global_id FROM app_twin_records
   WHERE user_id=$1 AND data->>'building_id'=$2 AND entity='Room' AND data->>'source' IS DISTINCT FROM 'demo'`, params),
  db.query(`SELECT id, data->>'name' AS name, data->'level' AS level FROM app_twin_records
   WHERE user_id=$1 AND data->>'building_id'=$2 AND entity='Floor'`, params),
  db.query(`SELECT s.data->>'room_id' AS room_id, s.data->>'sensor_code' AS sensor_code,
   m.id, m.data->'value' AS value, m.data->>'measured_at' AS measured_at,
   EXISTS (SELECT 1 FROM app_vilisto_devices v WHERE v.sensor_id=s.id) AS vilisto
   FROM app_twin_records s JOIN app_twin_records m ON m.user_id=s.user_id AND m.data->>'sensor_id'=s.id
   WHERE s.user_id=$1 AND s.data->>'building_id'=$2 AND s.entity='Sensor'
    AND s.data->>'metric'='temperature' AND s.data->>'source' IS DISTINCT FROM 'demo'
    AND COALESCE(s.data->>'status','aktiv')='aktiv'
    AND s.data->>'room_id' IS NOT NULL AND m.entity='Measurement' AND m.data->>'building_id'=$2
    AND m.data->>'metric'='temperature' AND m.data->>'source'='real'
    AND lower(replace(COALESCE(m.data->>'unit',s.data->>'unit','°C'),' ','')) IN ('°c','c','celsius')
    AND COALESCE(m.data->>'quality','ok')='ok'`, params),
  db.query("SELECT data FROM app_twin_records WHERE user_id=$1 AND entity='ThresholdConfig' ORDER BY created_at,id LIMIT 100",[building.user_id]),
 ]);
 const latest = new Map();
 for (const reading of readings.rows) {
  const time = Date.parse(reading.measured_at);
  if (!Number.isFinite(time) || !Number.isFinite(reading.value)) continue;
  const previous = latest.get(reading.room_id);
  if (!previous || time > previous.time || (time === previous.time && reading.id > previous.id)) {
   latest.set(reading.room_id, { time, id: reading.id, value: reading.value, sensor_code: reading.sensor_code, provider: reading.vilisto ? 'vilisto' : 'sensor' });
  }
 }
 for (const reading of await haRoomTemperatures(db, building)) {
  const time = Date.parse(reading.measured_at), previous = latest.get(reading.room_id);
  if (Number.isFinite(time) && (!previous || time > previous.time)) latest.set(reading.room_id, {
   time, id: 'ha', value: reading.value, sensor_code: reading.sensor_code, provider: 'home-assistant',
  });
 }
 return { floors: floors.rows, thresholds: mergeThresholds(thresholds.rows.map(row=>row.data)), rooms: rooms.rows.map(room => {
  const reading = latest.get(room.id);
  return { ...room, reading: reading ? { value: reading.value, unit:'°C', source:'real', sensor_code:reading.sensor_code,
   provider:reading.provider, measured_at: new Date(reading.time).toISOString() } : null };
 }) };
}

async function latestRoomReading(db, building, roomID) {
 const [native, homeAssistant] = await Promise.all([
  db.query(`SELECT m.data->>'metric' AS metric, m.data->'value' AS value, m.data->>'measured_at' AS measured_at,
    s.data->>'sensor_code' AS sensor_code, COALESCE(NULLIF(m.data->>'unit',''),s.data->>'unit') AS unit,
    CASE WHEN s.data->>'source'='demo' THEN 'demo' ELSE m.data->>'source' END AS source,
    EXISTS (SELECT 1 FROM app_vilisto_devices v WHERE v.sensor_id=s.id) AS vilisto
   FROM app_twin_records s JOIN app_twin_records m ON m.user_id=s.user_id AND m.data->>'sensor_id'=s.id
   WHERE s.user_id=$1 AND s.data->>'building_id'=$2 AND s.entity='Sensor' AND s.data->>'room_id'=$3
    AND m.entity='Measurement' AND m.data->>'building_id'=$2 AND m.data->>'metric'=s.data->>'metric'
    AND m.data->>'source' IN ('real','demo') AND COALESCE(m.data->>'quality','ok')='ok'
   ORDER BY m.id DESC`, [building.user_id, String(building.id), roomID]),
  haRoomClimate(db, building.id, roomID),
 ]);
 const readings = [
  ...native.rows.map(({ vilisto, ...row }) => vilisto ? { ...row, provider: 'vilisto' } : row),
  ...(homeAssistant[0]?.values ?? []).map(row => ({ ...row, source: 'real', provider: 'home-assistant' })),
 ];
 let latest = null, latestAt = -Infinity;
 for (const reading of readings) {
  const time = Date.parse(reading.measured_at);
  if (!Number.isFinite(reading.value) || !Number.isFinite(time) || !Object.hasOwn(METRIC_META, reading.metric)) continue;
  if (time > latestAt || (time === latestAt && latest?.source === 'demo' && reading.source === 'real')) {
   latest = reading;
   latestAt = time;
  }
 }
 return latest && { ...latest, unit: latest.unit || METRIC_META[latest.metric].unit, measured_at: new Date(latestAt).toISOString() };
}

function telemetryRouter(db,requireAccount){
 const r=express.Router(),base='/buildings/:telemetryBuilding/telemetry';
 r.use(base,requireAccount,(req,res,next)=>{res.set('Cache-Control','private, no-store');if(!/^[1-9]\d*$/.test(req.params.telemetryBuilding)||Number(req.params.telemetryBuilding)>2147483647)return res.status(400).json({error:'Ungültiges Gebäude.'});next();});
 r.get(base,wrap(async(req,res)=>{
  const b=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);if(!b)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  res.json(await telemetrySnapshot(db,b,req.query.source||'real'));
 }));
 r.get(base+'/esp32',wrap(async(req,res)=>{
  const building=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);
  if(!building)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  // Device mapping is server-owned. Never accept sensor IDs or a source from the caller.
  const devices=(await db.query('SELECT sensors,hardware FROM app_sensor_devices WHERE user_id=$1 AND building_id=$2 AND revoked=false ORDER BY created_at,id LIMIT 21',[building.user_id,building.id])).rows;
  const idsFor=real=>[...new Set(devices.slice(0,20).filter(d=>(d.hardware==='bme280')===real).flatMap(d=>['temperature','humidity','co2'].map(metric=>d.sensors?.[metric]).filter(id=>typeof id==='string'&&id.length<=100)))];
  const realIDs=idsFor(true),demoIDs=idsFor(false);
  const demo=await telemetrySnapshot(db,building,'demo',demoIDs);
  let snapshot=demo;
  if(realIDs.length){
   // Echte Geräte (BME280): eigene Messwerte mit source=real; Simulationen bleiben getrennt als demo.
   const real=await telemetrySnapshot(db,building,'real',realIDs);
   const points=[...real.measurements,...(demoIDs.length?demo.measurements:[])].sort((a,b)=>a.measured_at.localeCompare(b.measured_at)||a.id.localeCompare(b.id)).slice(-500);
   snapshot={...real,source:demoIDs.length?'mixed':'real',sensors:[...real.sensors,...(demoIDs.length?demo.sensors:[])],measurements:points,truncated:real.truncated||demo.truncated};
  }
  snapshot.truncated=snapshot.truncated||devices.length>20;
  snapshot.scope=realIDs.length?(demoIDs.length?'ESP32 · echte Messwerte (BME280) und getrennt gekennzeichnete simulierte Testwerte.':'ESP32 · echte Messwerte vom BME280 (Temperatur, Luftfeuchte). Importiert, nicht unabhängig kalibriert.')+' Maximal 20 Geräte, 60 Sensoren und 500 zuletzt gespeicherte Messwerte.':'ESP32 · übertragene simulierte Messwerte. Nur zugeordnete Sensoren aktiver Geräte dieses Gebäudes; keine echten Sensormessungen. Maximal 20 Geräte, 60 Sensoren und 500 zuletzt gespeicherte Messwerte. Kein Energieimport und keine sonstigen Demodaten.';
  res.json(snapshot);
 }));
 // Rooms and assignments use the building owner's records for owners and accepted members alike.
 r.get(base+'/rooms',wrap(async(req,res)=>{
  const b=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);if(!b)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  const rows=(await db.query(`SELECT r.id,r.data->>'name' AS name,r.data->>'room_code' AS room_code FROM app_twin_records r
   WHERE r.user_id=$1 AND r.entity='Room' AND r.data->>'building_id'=$2 AND (r.data->>'source' IS DISTINCT FROM 'demo' OR EXISTS (
    SELECT 1 FROM app_sensor_devices d JOIN app_twin_records s ON s.user_id=d.user_id AND s.entity='Sensor' AND s.id IN (SELECT jsonb_each_text.value FROM jsonb_each_text(d.sensors))
    WHERE d.user_id=r.user_id AND d.building_id=$3 AND d.revoked=false AND s.data->>'room_id'=r.id)) ORDER BY r.data->>'name',r.id LIMIT 501`,[b.user_id,String(b.id),b.id])).rows;
  res.json({rooms:rows.slice(0,500),truncated:rows.length>500});
 }));
 r.put(base+'/sensors/:sensor/room',wrap(async(req,res)=>{
  const body=req.body||{};
  const newRoom=Object.hasOwn(body,'room_name');
  if(Object.keys(body).length!==1||Object.keys(body).some(k=>!['room_id','room_name'].includes(k))||(newRoom?(typeof body.room_name!=='string'||!body.room_name.trim()||body.room_name.length>80):(typeof body.room_id!=='string'||!body.room_id||body.room_id.length>100)))fail('Bitte einen Raum auswählen oder einen Raumnamen eingeben.');
  const c=await db.connect();try{
   await c.query('BEGIN');const b=await accessibleBuilding(c,req.params.telemetryBuilding,req.account.id,true);if(!b)fail('Gebäude nicht gefunden.',404);
   const api=service(c,b.user_id).entities;
   const sensor=(await api.Sensor.filter({id:req.params.sensor,building_id:String(b.id)},{limit:1})).items[0];
   if(!sensor)fail('Sensor gehört nicht zu diesem Gebäude.',404);
   let room;
   if(newRoom){
    room=(await api.Room.filter({name:body.room_name.trim(),building_id:String(b.id),source:'real'},{limit:1})).items[0];
    if(!room)room=await api.Room.create({name:body.room_name.trim(),room_code:'ROOM-'+randomUUID().slice(0,8),building_id:String(b.id),source:'real'});
   }else room=(await api.Room.filter({id:body.room_id,building_id:String(b.id)},{limit:1})).items[0];
   if(!room)fail('Raum gehört nicht zu diesem Gebäude.',404);
   const result=await api.Sensor.update(sensor.id,{room_id:room.id});
   await c.query('COMMIT');res.json({id:result.id,room_id:room.id});
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }));
 r.get(base+'/room-temperatures',wrap(async(req,res)=>{
  const building=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);
  if(!building)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  res.json(await roomTemperatures(db,building));
 }));
 // Live-Raumklima: alle Räume auf einmal und verdichtete Verläufe (Gebäude oder ein Raum).
 r.get(base+'/live',wrap(async(req,res)=>{
  const building=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);
  if(!building)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  const now=Date.now();
  const [climate,heating]=await Promise.all([
   liveClimate(db,building,now),
   can(req.buildingAccess,'structure')?roomHeating(db,building,{now}):[],
  ]);
  const byRoom=new Map(heating.map(room=>[room.id,room.heating]));
  res.json({...climate,rooms:climate.rooms.map(room=>byRoom.has(room.id)?{...room,heating:byRoom.get(room.id)}:room)});
 }));
 r.get(base+'/heating',wrap(async(req,res)=>{
  if(!can(req.buildingAccess,'structure'))fail('Für die Heizungsbewertung fehlen die Leserechte für Räume.',403);
  const building=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);
  if(!building)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  res.json({rooms:await roomHeating(db,building)});
 }));
 r.get(base+'/history',wrap(async(req,res)=>{
  const building=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);
  if(!building)return res.status(404).json({error:'Gebäude nicht gefunden.'});
  const hours=req.query.hours===undefined?'24':req.query.hours,room=req.query.room;
  if(typeof hours!=='string'||!Object.hasOwn(RANGES,hours))fail('Bitte 24 oder 168 Stunden auswählen.');
  if(room!==undefined&&(!validRoomID(room)||!await findBuildingRoom(db,building,room)))fail('Raum nicht gefunden.',404);
  res.json(await climateHistory(db,building,{hours:Number(hours),roomID:room??null}));
 }));
 r.get(base+'/rooms/:roomId/latest',wrap(async(req,res)=>{
  if(!can(req.buildingAccess,'structure')||!can(req.buildingAccess,'buildings'))fail('Für diesen Raum fehlt dir der Zugriff.',403);
  const building=await accessibleBuilding(db,req.params.telemetryBuilding,req.account.id);
  const id=req.params.roomId;
  if(!building||!validRoomID(id)||!await findBuildingRoom(db,building,id))fail('Raum nicht gefunden.',404);
  res.json({reading:await latestRoomReading(db,building,id)});
 }));
 r.post(base+'/sensors',wrap(async(req,res)=>{
  const b=req.body||{};
  if(Object.keys(b).some(k=>!['name','sensor_code','metric','source'].includes(k))||!validSource(b.source)||!Object.hasOwn(METRIC_META,b.metric)||typeof b.name!=='string'||!b.name.trim()||b.name.length>100||typeof b.sensor_code!=='string'||!/^[A-Za-z0-9_-]{1,60}$/.test(b.sensor_code))fail('Bitte Name, eindeutige Sensorkennung, Messgröße und Quelle prüfen.');
  const c=await db.connect();try{
   await c.query('BEGIN');const building=await accessibleBuilding(c,req.params.telemetryBuilding,req.account.id,true);if(!building){await c.query('ROLLBACK');return res.status(404).json({error:'Gebäude nicht gefunden.'});}
   const api=service(c,building.user_id).entities;
   const page=await api.Sensor.filter({building_id:String(building.id),source:b.source},{limit:500});
   const existing=page.items.filter(s=>s.sensor_code?.toLowerCase()===b.sensor_code.toLowerCase());
   if(existing.length){if(existing.length!==1||existing[0].metric!==b.metric||existing[0].name!==b.name.trim())fail('Diese Sensorkennung ist bereits anders vergeben.',409);await c.query('COMMIT');return res.json(existing[0]);}
   if(page.has_more||page.items.length>=100)fail('Maximal 100 Sensoren je Gebäude und Quelle.',409);
   const sensor=await api.Sensor.create({name:b.name.trim(),sensor_code:b.sensor_code,metric:b.metric,unit:METRIC_META[b.metric].unit,building_id:String(building.id),source:b.source,status:'aktiv'});
   await c.query('COMMIT');res.status(201).json(sensor);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }));
 r.post(base+'/import',wrap(async(req,res)=>{
  const body=req.body||{};
  if(Object.keys(body).some(k=>!['source','rows','request_key'].includes(k))||!validSource(body.source)||typeof body.request_key!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.request_key)||!Array.isArray(body.rows)||!body.rows.length||body.rows.length>200)fail('Import benötigt Quelle, UUID und 1–200 Messwerte.');
  const c=await db.connect();try{
   await c.query('BEGIN');const b=await accessibleBuilding(c,req.params.telemetryBuilding,req.account.id,true);if(!b){await c.query('ROLLBACK');return res.status(404).json({error:'Gebäude nicht gefunden.'});}
   const key=body.request_key.toLowerCase(),hash=createHash('sha256').update(JSON.stringify({source:body.source,rows:body.rows})).digest('hex');
   const old=(await c.query('SELECT payload_hash,result FROM app_measurement_imports WHERE building_id=$1 AND user_id=$2 AND request_key=$3',[b.id,req.account.id,key])).rows[0];
   if(old){if(old.payload_hash!==hash)fail('Diese Import-ID wurde bereits mit anderen Daten verwendet.',409);await c.query('COMMIT');return res.json({...old.result,cached:true});}
   const api=service(c,b.user_id).entities;
   const sensors=(await api.Sensor.filter({building_id:String(b.id),source:body.source},{limit:500}));
   if(sensors.has_more)fail('Für den Import bitte maximal 500 Sensoren pro Quelle/Gebäude verwenden.');
   const prepared=body.rows.map((row,index)=>{
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!['sensor_code','value','measured_at'].includes(k))||typeof row.sensor_code!=='string'||row.sensor_code.length>100||typeof row.value!=='number'||!Number.isFinite(row.value)||!validTimestamp(row.measured_at))fail(`Zeile ${index+2}: Sensor, Wert oder ISO-Zeitpunkt mit Zeitzone ungültig.`);
    const found=sensors.items.filter(s=>s.sensor_code?.toLowerCase()===row.sensor_code.trim().toLowerCase());
    if(found.length!==1)fail(`Zeile ${index+2}: Sensor im Gebäude und in dieser Datenquelle nicht eindeutig vorhanden.`);
    const sensor=found[0];return {building_id:String(b.id),sensor_id:sensor.id,sensor_code:sensor.sensor_code,...(sensor.room_id?{room_id:sensor.room_id}:{}),metric:sensor.metric,unit:METRIC_META[sensor.metric]?.unit||sensor.unit,value:row.value,measured_at:new Date(row.measured_at).toISOString(),source:body.source,quality:'ok'};
   });
   await api.Measurement.bulkCreate(prepared);
   const result={imported:prepared.length,source:body.source};
   await c.query('INSERT INTO app_measurement_imports(building_id,user_id,request_key,payload_hash,result) VALUES($1,$2,$3,$4,$5)',[b.id,req.account.id,key,hash,JSON.stringify(result)]);
   await c.query('COMMIT');res.status(201).json(result);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }));
 r.use((e,req,res,next)=>e.status?res.status(e.status).json({error:e.message}):next(e));return r;
}
module.exports={initTelemetry,telemetryRouter,telemetrySnapshot,analysisContext,roomTemperatures};
