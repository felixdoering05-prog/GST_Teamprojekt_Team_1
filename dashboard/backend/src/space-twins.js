// Manche IFC-Exporte enthalten denselben Raum zweimal (z. B. D21: gleiche Nummer, gleiche Lage).
// Als doppelt gelten nur Räume mit derselben Raumnummer UND deckungsgleichen Außenmaßen.
// Lässt sich die Form nicht sicher lesen, bleiben die Räume getrennt. Das IFC wird nie geändert.
const { createHash } = require('node:crypto');

const TOLERANCE = 0.005;   // Anteil der größten Raumabmessung; unabhängig von der Längeneinheit.
const MAX_DEPTH = 50;
const MAX_REFS = 50000;
const MAX_CACHE = 20;
const cache = new Map();

function splitArgs(text) {
  const out = [];
  let depth = 0, quoted = false, current = '';
  for (const ch of text) {
    if (ch === "'") quoted = !quoted;
    if (!quoted) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && !depth) { out.push(current.trim()); current = ''; continue; }
    }
    current += ch;
  }
  out.push(current.trim());
  return out;
}
const ref = value => /^#\d+$/.test(value || '') ? Number(value.slice(1)) : null;
const refs = value => (String(value || '').match(/#\d+/g) || []).map(v => Number(v.slice(1)));
const unsupported = () => { throw new Error('unsupported'); };

function reader(text) {
  // Nur Startpositionen merken, nicht den Inhalt aller Einträge (D21 ist 18 MB groß).
  const offsets = new Map();
  for (const match of text.matchAll(/^#(\d+)\s*=/gm)) offsets.set(Number(match[1]), match.index);
  const entity = id => {
    const start = offsets.get(id);
    if (start === undefined) unsupported();
    const end = text.indexOf(';', start);
    const match = /^#\d+\s*=\s*([A-Z0-9]+)\s*\(([\s\S]*)\)\s*$/i.exec(text.slice(start, end));
    if (!match) unsupported();
    return { type: match[1].toUpperCase(), args: splitArgs(match[2]) };
  };
  const numbers = id => {
    const values = (entity(id).args[0].match(/-?\d+\.?\d*(?:E[-+]?\d+)?/gi) || []).map(Number);
    if (values.length < 2 || values.some(v => !Number.isFinite(v))) unsupported();
    return values;
  };
  return { entity, numbers };
}

const unit = v => { const length = Math.hypot(...v); return length > 0 ? v.map(x => x / length) : unsupported(); };

function boundsReader(text) {
  const { entity, numbers } = reader(text);

  function axis(id) {
    const { type, args } = entity(id);
    if (type !== 'IFCAXIS2PLACEMENT3D') unsupported();
    const origin = numbers(ref(args[0]));
    const z = ref(args[1]) ? unit(numbers(ref(args[1]))) : [0, 0, 1];
    const direction = ref(args[2]) ? numbers(ref(args[2])) : [1, 0, 0];
    const dot = direction[0] * z[0] + direction[1] * z[1] + direction[2] * z[2];
    const x = unit(direction.map((v, i) => v - dot * z[i]));
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return p => [0, 1, 2].map(i => (origin[i] || 0) + x[i] * p[0] + y[i] * p[1] + z[i] * (p[2] || 0));
  }
  function placement(id, depth = 0) {
    const { type, args } = entity(id);
    if (type !== 'IFCLOCALPLACEMENT' || depth > MAX_DEPTH) unsupported();
    const own = axis(ref(args[1]));
    if (!ref(args[0])) return own;
    const parent = placement(ref(args[0]), depth + 1);
    return p => parent(own(p));
  }
  function facePoints(id) {
    const points = [], seen = new Set(), stack = [id];
    while (stack.length) {
      const next = stack.pop();
      if (seen.has(next)) continue;
      seen.add(next);
      if (seen.size > MAX_REFS) unsupported();
      const { type, args } = entity(next);
      if (type === 'IFCCARTESIANPOINT') points.push(numbers(next));
      else if (['IFCFACETEDBREP', 'IFCFACEBASEDSURFACEMODEL', 'IFCCLOSEDSHELL', 'IFCCONNECTEDFACESET', 'IFCFACE', 'IFCFACEOUTERBOUND', 'IFCFACEBOUND', 'IFCPOLYLOOP'].includes(type)) stack.push(...refs(args[0]));
      else unsupported();
    }
    return points;
  }
  function profilePoints(id) {
    const { type, args } = entity(id);
    if (type === 'IFCRECTANGLEPROFILEDEF') {
      const width = Number(args[3]) / 2, height = Number(args[4]) / 2;
      const position = ref(args[2]) ? entity(ref(args[2])).args : null;
      const center = position ? numbers(ref(position[0])) : [0, 0];
      const x = position && ref(position[1]) ? unit(numbers(ref(position[1]))) : [1, 0];
      return [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) =>
        [center[0] + x[0] * a * width - x[1] * b * height, center[1] + x[1] * a * width + x[0] * b * height]);
    }
    // Aussparungen liegen innerhalb der Außenkontur und ändern die Außenmaße nicht.
    if (!['IFCARBITRARYCLOSEDPROFILEDEF', 'IFCARBITRARYPROFILEDEFWITHVOIDS'].includes(type)) unsupported();
    const curve = entity(ref(args[2]));
    if (curve.type !== 'IFCPOLYLINE') unsupported();
    return refs(curve.args[0]).map(numbers);
  }
  function itemPoints(id) {
    const { type, args } = entity(id);
    if (type === 'IFCFACETEDBREP' || type === 'IFCFACEBASEDSURFACEMODEL') return facePoints(id);
    if (type !== 'IFCEXTRUDEDAREASOLID') unsupported();
    const position = ref(args[1]) ? axis(ref(args[1])) : p => [p[0], p[1], p[2] || 0];
    const direction = unit(numbers(ref(args[2]))), depth = Number(args[3]);
    return profilePoints(ref(args[0])).flatMap(p => [0, depth].map(d =>
      position([p[0] + direction[0] * d, p[1] + direction[1] * d, (direction[2] || 0) * d])));
  }

  return args => {
    try {
      const toWorld = placement(ref(args[5]));
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (const id of refs(entity(ref(args[6])).args[2])) {
        const representation = entity(id);
        if (representation.args[1] !== "'Body'") continue;
        for (const item of refs(representation.args[3])) {
          for (const point of itemPoints(item)) {
            toWorld(point).forEach((v, i) => { min[i] = Math.min(min[i], v); max[i] = Math.max(max[i], v); });
          }
        }
      }
      const size = max.map((v, i) => v - min[i]);
      return size.every(v => Number.isFinite(v) && v > 0) ? { min, max, size: Math.max(...size) } : null;
    } catch { return null; }
  };
}

const sameBounds = (a, b) => {
  const limit = Math.min(a.size, b.size) * TOLERANCE;
  return [0, 1, 2].every(i => Math.abs(a.min[i] - b.min[i]) <= limit && Math.abs(a.max[i] - b.max[i]) <= limit);
};

/** Map: IfcSpace-ID → IDs der deckungsgleichen Räume mit derselben Raumnummer. */
function findSpaceTwins(content) {
  const text = Buffer.from(content || []).toString('latin1');
  const numbers = new Map();
  for (const match of text.matchAll(/^#(\d+)\s*=\s*IFCSPACE\s*\(([^;]*)\)\s*;/gim)) {
    const args = splitArgs(match[2]);
    const number = /^'(.+)'$/.exec(args[2] || '')?.[1].trim();
    if (!number) continue;
    if (!numbers.has(number)) numbers.set(number, []);
    numbers.get(number).push({ id: Number(match[1]), args });
  }
  const groups = [...numbers.values()].filter(group => group.length > 1);
  const twins = new Map();
  if (!groups.length) return twins;
  const bounds = boundsReader(text);
  for (const group of groups) {
    const rooms = group.map(room => ({ id: room.id, box: bounds(room.args) })).filter(room => room.box);
    for (const room of rooms) {
      const same = rooms.filter(other => other.id !== room.id && sameBounds(room.box, other.box)).map(other => other.id);
      if (same.length) twins.set(room.id, same);
    }
  }
  return twins;
}

/** Wie findSpaceTwins, aber je Modellinhalt nur einmal berechnet. */
function spaceTwins(documentID, content) {
  const hash = createHash('sha256').update(content).digest('hex');
  const known = cache.get(documentID);
  if (known?.hash === hash) return known.twins;
  const twins = findSpaceTwins(content);
  cache.delete(documentID);
  cache.set(documentID, { hash, twins });
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return twins;
}

/** Ergänzt die Werte auf den doppelten Räumen. Kopien stehen hinten, damit Originale Vorrang haben. */
function mirrorRoomRows(rows, twins, max = 500) {
  const spaces = new Set(rows.map(row => row.space_id));
  const copies = [];
  for (const row of rows) {
    for (const id of twins.get(row.space_id) || []) {
      if (!spaces.has(id) && spaces.size >= max) continue;
      spaces.add(id);
      copies.push({ ...row, space_id: id });
    }
  }
  return [...rows, ...copies];
}

module.exports = { findSpaceTwins, spaceTwins, mirrorRoomRows };
