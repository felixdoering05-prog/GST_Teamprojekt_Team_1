const MODULES = [
  'overview', 'buildings', 'structure', 'sensors', 'energy', 'analysis', 'assistant',
  'issues', 'documents', 'settings', 'bim', 'schedule', 'coordination', 'maintenance',
];
const LEGACY_FULL = Object.fromEntries(MODULES.map(name => [name, 'edit']));
const LEGACY_MAINTENANCE = Object.fromEntries(MODULES.map(name => [name, name==='maintenance'?'none':['schedule', 'coordination'].includes(name) ? 'edit' : 'read']));
function permissions({edit,read}) {
  return Object.fromEntries(MODULES.map(name=>[name,edit.includes(name)?'edit':read.includes(name)?'read':'none']));
}
const DEFAULT_ROLES = [
  { key:'management', name:'Management', sort:0, canManageMembers:true,
    permissions:permissions({edit:MODULES.filter(name=>name!=='settings'),read:['settings']}) },
  { key:'employee', name:'Employee', sort:1, canManageMembers:false,
    permissions:permissions({edit:['issues','schedule','coordination'],
      read:['overview','buildings','structure','sensors','energy','analysis','assistant','documents','bim','maintenance']}) },
  { key:'maintenance', name:'Maintenance', sort:2, canManageMembers:false,
    permissions:permissions({edit:['sensors','issues','schedule','coordination','maintenance'],
      read:['overview','buildings','structure','energy','documents','bim']}) },
];
const isOwner = access => access?.is_owner === true;
const can = (access, module, action = 'read') => isOwner(access)
  || (access?.role?.permissions?.[module] === 'edit'
    || (action === 'read' && access?.role?.permissions?.[module] === 'read'));

async function initTeamPermissions(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS app_building_roles (
    id SERIAL PRIMARY KEY,
    building_id INTEGER NOT NULL REFERENCES app_buildings(id) ON DELETE CASCADE,
    role_key TEXT NOT NULL,
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
    sort_order INTEGER NOT NULL,
    permissions JSONB NOT NULL,
    can_manage_members BOOLEAN NOT NULL DEFAULT false,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(building_id,role_key),
    UNIQUE(building_id,sort_order)
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS app_owner_role_definitions (
    owner_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE, role_key TEXT NOT NULL,
    name TEXT NOT NULL, permissions JSONB NOT NULL, can_manage_members BOOLEAN NOT NULL,
    PRIMARY KEY(owner_id,role_key))`);
  await db.query('ALTER TABLE app_building_members ADD COLUMN IF NOT EXISTS role_id INTEGER REFERENCES app_building_roles(id) ON DELETE SET NULL');
  await db.query('CREATE INDEX IF NOT EXISTS app_building_roles_order_idx ON app_building_roles(building_id,sort_order,id)');
  // Upgrade stock presets only. Owner-wide definitions are explicitly managed.
  for (const role of DEFAULT_ROLES) {
    const previous = role.key==='maintenance'?LEGACY_MAINTENANCE:LEGACY_FULL;
    const beforeMaintenance={...previous}; delete beforeMaintenance.maintenance;
    await db.query(`UPDATE app_building_roles r SET permissions=$5::jsonb
      FROM app_buildings b WHERE b.id=r.building_id AND r.is_system
      AND r.role_key=$1 AND r.name=$2 AND r.can_manage_members=$3
      AND (r.permissions=$4::jsonb OR r.permissions=$6::jsonb)
      AND NOT EXISTS(SELECT 1 FROM app_owner_role_definitions d WHERE d.owner_id=b.user_id AND d.role_key=r.role_key)`,
      [role.key,role.name,role.canManageMembers,JSON.stringify(previous),JSON.stringify(role.permissions),JSON.stringify(beforeMaintenance)]);
  }
}

async function ensureBuildingRoles(db, buildingID) {
  const exists = await db.query(`SELECT EXISTS(SELECT 1 FROM app_buildings WHERE id=$1) AS present,
    (SELECT COUNT(*) FROM app_building_roles WHERE building_id=$1 AND role_key IN ('management','employee','maintenance')) AS system_count,
    EXISTS(SELECT 1 FROM app_building_members WHERE building_id=$1 AND role_id IS NULL) AS unassigned`, [buildingID]);
  if (!exists.rows[0]?.present) return [];
  if (Number(exists.rows[0].system_count)<DEFAULT_ROLES.length) {
   for (const role of DEFAULT_ROLES) {
    await db.query(`INSERT INTO app_building_roles(building_id,role_key,name,sort_order,permissions,can_manage_members,is_system)
      VALUES($1,$2,$3,$4,$5,$6,true) ON CONFLICT(building_id,role_key) DO NOTHING`,
    [buildingID, role.key, role.name, role.sort, JSON.stringify(role.permissions), role.canManageMembers]);
   }
  }
  if (exists.rows[0].unassigned) {
   const employee = (await db.query("SELECT id FROM app_building_roles WHERE building_id=$1 AND role_key='employee'", [buildingID])).rows[0];
   if (employee) await db.query('UPDATE app_building_members SET role_id=$2 WHERE building_id=$1 AND role_id IS NULL', [buildingID, employee.id]);
  }
  await db.query("UPDATE app_building_roles SET permissions=permissions||'{\"maintenance\":\"none\"}'::jsonb WHERE building_id=$1 AND role_key='maintenance' AND NOT (permissions ? 'maintenance')",[buildingID]);
  await db.query("UPDATE app_building_roles SET permissions=permissions||'{\"maintenance\":\"edit\"}'::jsonb WHERE building_id=$1 AND role_key IN ('management','employee') AND NOT (permissions ? 'maintenance')",[buildingID]);
  await db.query(`INSERT INTO app_building_roles(building_id,role_key,name,permissions,can_manage_members,sort_order,is_system)
   SELECT b.id,d.role_key,d.name,d.permissions,d.can_manage_members,
     GREATEST(2,COALESCE((SELECT max(sort_order) FROM app_building_roles WHERE building_id=b.id),2))+
       row_number() OVER (ORDER BY d.role_key),false
   FROM app_buildings b JOIN app_owner_role_definitions d ON d.owner_id=b.user_id
   WHERE b.id=$1 AND NOT EXISTS(SELECT 1 FROM app_building_roles r WHERE r.building_id=b.id AND r.role_key=d.role_key)
   ON CONFLICT DO NOTHING`,[buildingID]);
  await db.query(`UPDATE app_building_roles r SET name=d.name,permissions=d.permissions,can_manage_members=d.can_manage_members
    FROM app_owner_role_definitions d,app_buildings b WHERE b.id=$1 AND r.building_id=b.id AND b.user_id=d.owner_id AND r.role_key=d.role_key
    AND (r.name,r.permissions,r.can_manage_members) IS DISTINCT FROM (d.name,d.permissions,d.can_manage_members)`,[buildingID]);
  return (await db.query('SELECT id,role_key,name,sort_order,permissions,can_manage_members,is_system FROM app_building_roles WHERE building_id=$1 ORDER BY sort_order,id', [buildingID])).rows;
}

async function buildingAccess(db, buildingID, userID) {
  const building = (await db.query('SELECT id,user_id FROM app_buildings WHERE id=$1', [buildingID])).rows[0];
  if (!building) return null;
  if (Number(building.user_id) === Number(userID)) return { building_id: Number(building.id), owner_id: Number(building.user_id), is_owner: true, role: null };
  let member = (await db.query(`SELECT m.role_id,r.id,r.role_key,r.name,r.sort_order,r.permissions,r.can_manage_members
    FROM app_building_members m LEFT JOIN app_building_roles r ON r.id=m.role_id
    WHERE m.building_id=$1 AND m.user_id=$2 AND m.status='accepted'`, [buildingID, userID])).rows[0];
  if(member&&!member.role_id){await ensureBuildingRoles(db,buildingID);member=(await db.query(`SELECT m.role_id,r.id,r.role_key,r.name,r.sort_order,r.permissions,r.can_manage_members
    FROM app_building_members m LEFT JOIN app_building_roles r ON r.id=m.role_id
    WHERE m.building_id=$1 AND m.user_id=$2 AND m.status='accepted'`,[buildingID,userID])).rows[0];}
  if (!member) return null;
  return { building_id: Number(building.id), owner_id: Number(building.user_id), is_owner: false, role: member };
}

function moduleForBuildingPath(parts) {
  const area = parts[2] || '';
  // The invitation endpoint validates the signed-in account and a pending invitation itself.
  if (['members','roles','team','team-access','invitation'].includes(area)) return null;
  if (area === 'documents') return 'documents';
  if (area === 'maintenance' || area === 'assets') return 'maintenance';
  if (area === 'plan-conversion') return 'settings';
  if (area === 'structure') return 'structure';
  if (['telemetry','sensor-devices','devices','sensors','ruview','ruview-bridges'].includes(area)) return 'sensors';
  if (area === 'schedules') return 'schedule';
  if (area === 'energy') return 'energy';
  if (area === 'analysis') return 'analysis';
  if (area === 'assistant') return 'assistant';
  if (area === 'issues') return 'issues';
  if (area === 'messages') return 'coordination';
  if (area === 'weather') return 'settings';
  if (!area) return 'buildings';
  return 'settings';
}

async function resolveDocumentBuilding(db, documentID) {
  const row = (await db.query('SELECT building_id FROM app_documents WHERE id=$1', [documentID])).rows[0];
  return row?.building_id ?? null;
}

function scopedAccessMiddleware(db) {
  return async (req, res, next) => {
    try {
      const parts = req.path.split('/').filter(Boolean);
      let buildingID = null, module = null;
      const taskCompletion = req.method === 'POST' && parts.length === 5 && parts[0] === 'buildings' && parts[2] === 'schedules' && parts[4] === 'complete';
      const action = taskCompletion || ['GET','HEAD','OPTIONS'].includes(req.method) ? 'read' : 'edit';
      if (parts[0] === 'buildings' && /^\d+$/.test(parts[1] || '')) {
        buildingID = Number(parts[1]);
        if(req.teamScope&&!req.teamScope.buildingIDs.includes(buildingID))return res.status(404).json({error:'Gebäude nicht in diesem Team gefunden.'});
        module = moduleForBuildingPath(parts);
        if (!module) return next();
      } else if (parts[0] === 'documents' && /^\d+$/.test(parts[1] || '')) {
        buildingID = await resolveDocumentBuilding(db, Number(parts[1]));
        const suffix = parts[2] || '';
        module = suffix === 'rooms' && parts[4] === 'name' ? 'structure'
          : suffix === 'georeference' ? 'buildings'
          : ['sensor-overlay','sensor-placement'].includes(suffix) ? 'sensors'
          : ['model-state','model-command','model-index','map-view','placement-check'].includes(suffix) ? 'bim'
            : suffix === 'analysis' ? 'analysis' : 'documents';
      } else if (parts[0] === 'sensor-devices' && parts[1]) {
        buildingID = (await db.query('SELECT building_id FROM app_sensor_devices WHERE id=$1 AND revoked=false', [parts[1]])).rows[0]?.building_id ?? null;
        module = 'sensors';
      } else if (parts[0] === 'twin' || parts[0] === 'twin-functions') {
        return next(); // Entity operations apply their own record-level scope checks.
      } else if (parts[0] === 'issues' && req.query.building_id) {
        if (/^\d+$/.test(String(req.query.building_id))) { buildingID = Number(req.query.building_id); module = 'issues'; }
      } else if (parts[0] === 'issues' && action === 'read' && !req.query.building_id) {
        return next(); // The overview endpoint filters rows to buildings with issue-read access.
      }
      if(req.teamScope&&buildingID!==null&&!req.teamScope.buildingIDs.includes(Number(buildingID)))return res.status(404).json({error:'Gebäude nicht in diesem Team gefunden.'});
      if (buildingID && module) {
        const access = await buildingAccess(db, buildingID, req.account.id);
        if (!access) return res.status(404).json({ error: 'Gebäude nicht gefunden.' });
        if (!can(access, module, action)) return res.status(403).json({ error: 'Dafür hast du in diesem Gebäude keine Berechtigung.' });
        req.buildingAccess = access;
        req.requiredModule = module;
      }
      next();
    } catch (error) { next(error); }
  };
}

module.exports = { MODULES, DEFAULT_ROLES, can, initTeamPermissions, ensureBuildingRoles, buildingAccess, scopedAccessMiddleware };

