const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {PGlite}=require('@electric-sql/pglite');
const {initAccounts,accountRouter}=require('../src/accounts');
let db,server,url,alice,bob,building,floor;
before(async()=>{
 const pg=new PGlite();await pg.waitReady;
 db={query:(s,a)=>pg.query(s,a),connect:async()=>({query:(s,a)=>pg.query(s,a),release(){}}),end:()=>pg.close()};
 await initAccounts(db);const app=express();app.use((req,res,next)=>req.path.startsWith('/api/v1/twin/')?next():express.json({limit:'16kb'})(req,res,next));app.use('/api/v1',accountRouter(db));server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));url=`http://127.0.0.1:${server.address().port}/api/v1`;
 alice=(await call('/auth/register',{name:'Alice',email:'twin-a@example.test',password:'Test-password-123'})).body;
 bob=(await call('/auth/register',{name:'Bob',email:'twin-b@example.test',password:'Test-password-456'})).body;
});
after(async()=>{await new Promise(r=>server.close(r));await db.end()});
async function call(path,body,token){const r=await fetch(url+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{'X-D21-Session':token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};}
const action=(entity,op,body={},token=alice.token)=>call(`/twin/${entity}/${op}`,body,token);
test('existing iPhone buildings and login are shared; foreign accounts remain isolated',async()=>{
 assert.equal((await call('/twin/Building/list',{})).status,401);
 building=(await call('/buildings',{name:'iPhone Haus',address:'Darmstadt'},alice.token)).body;
 assert.equal((await action('Building','list')).body[0].id,String(building.id));
 assert.deepEqual((await action('Building','list',{},bob.token)).body,[]);
 const r=await action('Building','update',{id:String(building.id),data:{code:'D21',name:'Gemeinsam'}});assert.equal(r.status,200);assert.equal(r.body.code,'D21');
 assert.equal((await call('/buildings',undefined,alice.token)).body[0].name,'Gemeinsam');
 assert.equal((await action('Building','update',{id:String(building.id),data:{name:'fremd'}},bob.token)).status,404);
});
test('schema, foreign references and hierarchy are checked on the server',async()=>{
 assert.equal((await action('Floor','create',{data:{name:'EG',level:'bad'}})).status,400);
 assert.equal((await action('Room','create',{data:{name:'Raum',room_code:'R1',building_id:String(building.id)}},bob.token)).status,404);
 floor=(await action('Floor','create',{data:{name:'EG',level:0,building_id:String(building.id),source:'real'}})).body;
 const other=(await action('Building','create',{data:{name:'Anderes'}})).body;
 const crossBuildingRoom=await action('Room','create',{data:{name:'Raum',room_code:'R1',building_id:other.id,floor_id:floor.id}});assert.equal(crossBuildingRoom.status,400,JSON.stringify(crossBuildingRoom.body));
 assert.equal((await action('Floor','create',{data:{name:'EG',user_id:1}})).status,400);
 assert.equal((await action('Unknown','list')).status,404);
});
test('imports persist with sorting/pagination; bulk failures roll back',async()=>{
 const room=(await action('Room','create',{data:{name:'Seminar',room_code:'R1',building_id:String(building.id),floor_id:floor.id,source:'real'}})).body;
 const sensor=(await action('Sensor','create',{data:{sensor_code:'S1',metric:'temperature',building_id:String(building.id),room_id:room.id,source:'real'}})).body;
 const rows=[21,22,29].map((value,i)=>({value,metric:'temperature',measured_at:new Date(Date.now()-i*1000).toISOString(),source:'real',sensor_id:sensor.id,building_id:String(building.id),room_id:room.id}));
 assert.equal((await action('Measurement','bulkCreate',{data:rows})).status,200);
 let page=(await action('Measurement','filter',{filter:{value:{$gte:22}},options:{sort:'-value',limit:1}})).body;assert.equal(page.items[0].value,29);assert.equal(page.has_more,true);
 page=(await action('Measurement','filter',{filter:{value:{$gte:22}},options:{sort:'-value',limit:1,cursor:page.next_cursor}})).body;assert.equal(page.items[0].value,22);assert.equal(page.has_more,false);
 assert.equal((await action('Measurement','count',{},bob.token)).body,0);
 const invalid=await action('Measurement','bulkCreate',{data:[rows[0],{value:'bad'}]});assert.equal(invalid.status,400);assert.equal((await action('Measurement','count')).body,3);
 assert.equal((await action('Measurement','filter',{filter:{source:{$wat:'real'}}})).status,400);
 assert.equal((await action('Measurement','bulkCreate',{data:Array(201).fill({})})).status,400);
 assert.equal((await action('Floor','delete',{id:floor.id})).status,409);
 await initAccounts(db);assert.equal((await action('Measurement','count')).body,3);
});
test('uploads use the existing iPhone document table and enforce ownership',async()=>{
 const r=await fetch(`${url}/buildings/${building.id}/documents`,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-D21-Session':alice.token,'X-File-Name':'plan.pdf'},body:Buffer.from('%PDF-1.7\nshared test')});assert.equal(r.status,201);
 const doc=await r.json();assert.equal((await call(`/buildings/${building.id}/documents`,undefined,alice.token)).body[0].id,doc.id);assert.equal((await call(`/documents/${doc.id}`,undefined,bob.token)).status,404);
});
test('demo and rule functions are account-scoped and idempotent',async()=>{
 const seeded=await call('/twin-functions/seedDemoData',{},bob.token);assert.equal(seeded.status,200,JSON.stringify(seeded.body));assert.equal(seeded.body.created,true);assert.equal(seeded.body.counts.rooms,12);
 assert.equal((await call('/twin-functions/seedDemoData',{},bob.token)).body.created,false);
 assert.equal((await action('Room','count')).body,1);
 const check=await call('/twin-functions/runThresholdCheck',{sinceHours:4},bob.token);assert.equal(check.status,200);assert.equal(check.body.created,0);
 assert.equal((await call('/twin-functions/notAllowed',{},bob.token)).status,404);
});

test('calendar keeps task locations, priority and binary attachments within the building',async()=>{
 const room=(await action('Room','create',{data:{name:'Kalenderraum',room_code:'K1',building_id:String(building.id),floor_id:floor.id,source:'real'}})).body;
 const path='/buildings/'+building.id+'/schedules';
 const entry={title:'Prüfung',starts_at:'2027-01-12T10:00:00Z',kind:'task',priority:'high',room_ids:[room.id],floor_ids:[floor.id],interval_days:7,reminder_days:2};
 const saved=await call(path,entry,alice.token);
 assert.equal(saved.status,201,JSON.stringify(saved.body));
 const list=await call(path,undefined,alice.token);
 const row=list.body.items.find(item=>item.id===saved.body.id);
 assert.deepEqual([row.kind,row.priority,row.room_ids,row.floor_ids,row.interval_days,row.reminder_days],['task','high',[room.id],[floor.id],7,2]);
 assert.equal((await call(path,{...entry,floor_ids:['missing']},alice.token)).status,400);
 const files=url+path+'/'+row.id+'/files';
 const headers={'X-D21-Session':alice.token,'Content-Type':'application/octet-stream'};
 const upload=await fetch(files+'?name=plan.png',{method:'POST',headers,body:Buffer.from([0,1,2,255])});
 assert.equal(upload.status,201);
 const {id}=await upload.json();
 const download=await fetch(files+'/'+id,{headers});
 assert.deepEqual([...new Uint8Array(await download.arrayBuffer())],[0,1,2,255]);
 const denied=await fetch(files+'/'+id,{headers:{'X-D21-Session':bob.token}});
 assert.ok([403,404].includes(denied.status));
});

test('due tasks persist until completed and a retry cannot complete the next occurrence',async()=>{
 const path='/buildings/'+building.id+'/schedules';
 const starts_at=new Date(Date.now()-2*86400000).toISOString();
 const task={title:'Offene Prüfung',kind:'task',starts_at,interval_days:1};
 assert.equal((await call(path,{...task,ends_at:new Date().toISOString()},alice.token)).status,400);
 const saved=await call(path,task,alice.token);
 assert.equal(saved.status,201);
 const list=async()=>(await call(path+'/due-tasks',undefined,alice.token)).body.find(item=>item.id===saved.body.id);
 const due=await list();
 assert.equal(Date.parse(due.due_at),Date.parse(starts_at));
 const complete=path+'/'+saved.body.id+'/complete';
 assert.ok([403,404].includes((await call(complete,{due_at:due.due_at},bob.token)).status));
 for(let n=0;n<2;n++) assert.equal((await call(complete,{due_at:due.due_at},alice.token)).status,200);
 assert.equal(Date.parse((await list()).due_at),Date.parse(starts_at)+86400000);
});

test('role definitions are shared across owned buildings while membership stays local',async()=>{
 const other=(await call('/buildings',{name:'Rollenprüfung'},alice.token)).body;
 const base=id=>'/buildings/'+id+'/team-access';
 const spec={name:'Prüfdienst',permissions:{schedule:'read'},can_manage_members:false};
 const created=await call(base(building.id)+'/roles',spec,alice.token);
 assert.equal(created.status,201,JSON.stringify(created.body));
 const roles=(await call(base(other.id),undefined,alice.token)).body.roles;
 const copy=roles.find(role=>role.role_key===created.body.role_key);
 assert.equal(copy.permissions.schedule,'read');
 const updated=await fetch(url+base(other.id)+'/roles/'+copy.id,{method:'PATCH',headers:{'Content-Type':'application/json','X-D21-Session':alice.token},body:JSON.stringify({...spec,permissions:{schedule:'edit'}})});
 assert.equal(updated.status,200);
 assert.equal((await call(base(building.id),undefined,alice.token)).body.roles.find(role=>role.id===created.body.id).permissions.schedule,'edit');
 assert.equal((await call(base(other.id),undefined,bob.token)).status,404);
});

test('group workspace retains its files when removing and re-adding its last building',async()=>{
 const teams=await call('/teams',undefined,alice.token);
 const team=teams.body.find(row=>row.buildings.some(b=>String(b.id)===String(building.id)));
 const path='/teams/'+team.id+'/groups';
 const created=await call(path,{name:'Campus',building_ids:[building.id]},alice.token);
 assert.equal(created.status,201,JSON.stringify(created.body));
 const group=path+'/'+created.body.id, membership=url+group+'/buildings/'+building.id;
 const headers={'X-D21-Session':alice.token};
 const upload=await fetch(url+group+'/files?name=grundriss.png&category=models',{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream'},body:Buffer.from([1,2,3])});
 assert.equal(upload.status,201);
 assert.equal((await fetch(membership,{method:'DELETE',headers})).status,200);
 assert.equal((await call(group+'/files',undefined,alice.token)).body[0].category,'models');
 assert.ok([403,404].includes((await call(group+'/files',undefined,bob.token)).status));
 for(let i=0;i<2;i++)assert.equal((await fetch(membership,{method:'PUT',headers})).status,200);
 const row=(await call(path,undefined,alice.token)).body.find(g=>g.id===created.body.id);
 assert.deepEqual(row.buildings.map(b=>b.id),[building.id]);
});

test('schedule references are scoped to the selected building and its team',async()=>{
 const teams=(await call('/teams',undefined,alice.token)).body;
 const team=teams.find(row=>row.buildings.some(b=>String(b.id)===String(building.id)));
 const label=(await call('/teams/'+team.id+'/titles',{name:'Bereitschaft'},alice.token)).body;
 const upload=await fetch(url+'/buildings/'+building.id+'/documents',{method:'POST',
  headers:{'Content-Type':'application/octet-stream','X-D21-Session':alice.token,'X-File-Name':'checkliste.pdf'},body:Buffer.from('%PDF-1.7\n test')});
 assert.equal(upload.status,201);
 const file=await upload.json(), path='/buildings/'+building.id+'/schedules';
 const entry={title:'Dienst',kind:'task',starts_at:new Date(Date.now()-10000).toISOString(),title_ids:[label.id],document_ids:[file.id]};
 const saved=await call(path,entry,alice.token);
 assert.equal(saved.status,201,JSON.stringify(saved.body));
 const found=(await call(path+'/due-tasks',undefined,alice.token)).body.find(row=>row.id===saved.body.id);
 assert.deepEqual(found.assigned_titles.map(row=>row.name),['Bereitschaft']);
 assert.deepEqual(found.linked_documents.map(row=>row.name),['checkliste.pdf']);
 assert.equal((await call(path,{...entry,document_ids:[2147483647]},alice.token)).status,400);
});

test('moving a building updates both groups in one request',async()=>{
 const team=(await call('/teams',undefined,alice.token)).body.find(row=>row.buildings.some(b=>String(b.id)===String(building.id)));
 const root='/teams/'+team.id;
 const group=async name=>(await call(root+'/groups',{name,building_ids:[building.id]},alice.token)).body;
 const from=await group('Quelle'), to=await group('Ziel');
 const moved=await call(root+'/building-groups/move',{building_id:building.id,from_group:from.id,to_group:to.id},alice.token);
 assert.equal(moved.status,200,JSON.stringify(moved.body));
 const groups=(await call(root+'/groups',undefined,alice.token)).body;
 assert.equal(groups.find(row=>row.id===from.id).buildings.length,0);
 assert.deepEqual(groups.find(row=>row.id===to.id).buildings.map(b=>b.id),[building.id]);
});

test('dashboard summarizes older readings and does not expose another account’s data',async()=>{
 const building_id=String(building.id);
 const sensor=(await action('Sensor','create',{data:{sensor_code:'TREND',metric:'temperature',building_id,source:'real'}})).body;
 const now=Date.now(), stamp=hours=>new Date(now-hours*3600000).toISOString();
 const reading={sensor_id:sensor.id,building_id,metric:'temperature',source:'real'};
 for(const [hours,value,quality] of [[13,19,'ok'],[2,21,'ok'],[1,99,'fehlend'],[18,10,'ok']]){
   const response=await action('Measurement','create',{data:{...reading,value,quality,measured_at:stamp(hours)}});
   assert.equal(response.status,200,JSON.stringify(response.body));
 }
 const summary=await action('Measurement','dashboard',{building_ids:[building_id]});
 assert.equal(summary.status,200,JSON.stringify(summary.body));
 assert.equal(Date.parse(summary.body.end)-Date.parse(summary.body.start),14*3600000);
 assert.ok(summary.body.trend.some(row=>row.temperature===19));
 assert.ok(!summary.body.trend.some(row=>row.temperature===99||row.temperature===10));
 assert.equal(summary.body.latest[sensor.id].value,21);
 // Wählbare Zeiträume: 12 Stunden schließt den 13 Stunden alten Wert aus, 24 Stunden und Max enthalten auch den 18 Stunden alten.
 const ranged=async range=>(await action('Measurement','dashboard',{building_ids:[building_id],range})).body;
 const twelve=await ranged('12h');assert.equal(Date.parse(twelve.end)-Date.parse(twelve.start),12*3600000);
 assert.ok(!twelve.trend.some(row=>row.temperature===19));assert.equal(twelve.step_hours,1);
 assert.ok((await ranged('24h')).trend.some(row=>row.temperature===10));
 const week=await ranged('7d');assert.equal(week.step_hours,2);assert.equal(Date.parse(week.end)-Date.parse(week.start),168*3600000);
 assert.ok(week.trend.every(row=>Date.parse(row.t)%(2*3600000)===0));
 const all=await ranged('max');assert.equal(all.step_hours,24);assert.equal(all.range,'max');
 assert.ok(Date.parse(all.start)<=now-18*3600000&&Date.parse(all.start)%86400000===0);
 assert.equal(all.trend.length>=1&&all.trend.every(row=>Date.parse(row.t)%86400000===0),true);
 assert.equal((await ranged('30d')).step_hours,6);
 // Vilisto (D21): Ältere Werte liegen nur im Archiv; der Verlauf liest sie mit, Werte in der Anzeige zählen nicht doppelt.
 const vil=(hours,value,twin=null)=>db.query('INSERT INTO app_vilisto_samples(building_id,customer_id,thermostat_id,value,measured_at,twin_id) VALUES($1,1,7,$2,$3,$4)',[building.id,value,stamp(hours),twin]);
 await vil(5*24,17.5);await vil(3,30,'shown-in-display');
 const weekV=await ranged('7d');assert.ok(weekV.trend.some(row=>row.temperature===17.5));
 assert.ok(!weekV.trend.some(row=>row.temperature===30));
 assert.ok(!(await ranged('24h')).trend.some(row=>row.temperature===17.5));
 assert.ok(Date.parse((await ranged('max')).start)<=now-5*24*3600000);
 // Gerätearchiv (ESP32): ebenso nur Werte ohne Anzeigedatensatz.
 const owner=(await db.query('SELECT user_id FROM app_buildings WHERE id=$1',[building.id])).rows[0].user_id;
 await db.query("INSERT INTO app_sensor_samples(user_id,building_id,sensor_id,metric,value,source,measured_at) VALUES($1,$2,$3,'temperature',16.25,'real',$4)",[owner,building.id,sensor.id,stamp(10*24)]);
 assert.ok((await ranged('30d')).trend.some(row=>row.temperature===16.25));
 for(const range of ['1y',7,null,'']) assert.equal((await action('Measurement','dashboard',{building_ids:[building_id],range})).status,400);
 const denied=await action('Measurement','dashboard',{building_ids:[building_id]},bob.token);
 assert.deepEqual(denied.body.trend,[]);
 assert.deepEqual(denied.body.latest,{});
});

test('stock role templates upgrade without overwriting an owner definition',async()=>{
 const {initTeamPermissions,ensureBuildingRoles}=require('../src/team-permissions');
 const presets=await ensureBuildingRoles(db,building.id);
 const employee=presets.find(role=>role.role_key==='employee');
 const maintenance=presets.find(role=>role.role_key==='maintenance');
 const management=presets.find(role=>role.role_key==='management');
 assert.equal(employee.permissions.maintenance,'read');
 assert.equal(employee.permissions.schedule,'edit');
 assert.equal(maintenance.permissions.maintenance,'edit');
 assert.equal(maintenance.permissions.settings,'none');
 assert.equal(management.can_manage_members,true);
 const {MODULES}=require('../src/team-permissions');
 const legacy=JSON.stringify(Object.fromEntries(MODULES.map(name=>[name,'edit'])));
 await db.query('UPDATE app_building_roles SET permissions=$2 WHERE id=$1',[employee.id,legacy]);
 await db.query("INSERT INTO app_owner_role_definitions(owner_id,role_key,name,permissions,can_manage_members) SELECT user_id,'management','Meine Leitung',$2,true FROM app_buildings WHERE id=$1 ON CONFLICT(owner_id,role_key) DO UPDATE SET name=excluded.name,permissions=excluded.permissions",[building.id,legacy]);
 await initTeamPermissions(db);
 const updated=await ensureBuildingRoles(db,building.id);
 assert.equal(updated.find(role=>role.id===employee.id).permissions.maintenance,'read');
 assert.equal(updated.find(role=>role.id===management.id).name,'Meine Leitung');
 assert.equal(updated.find(role=>role.id===management.id).permissions.settings,'edit');
});

test('a room can move between floors and the unassigned section',async()=>{
 const building_id=String(building.id);
 const room=(await action('Room','create',{data:{name:'Beweglicher Raum',room_code:'DND',building_id,source:'real'}})).body;
 const moved=await action('Room','update',{id:room.id,data:{floor_id:floor.id}});
 assert.equal(moved.status,200,JSON.stringify(moved.body));
 assert.equal(moved.body.floor_id,floor.id);
 const unassigned=await action('Room','update',{id:room.id,data:{floor_id:null}});
 assert.equal(unassigned.status,200);
 assert.equal(unassigned.body.floor_id,null);
 assert.equal((await action('Room','update',{id:room.id,data:{floor_id:floor.id}},bob.token)).status,404);
});
