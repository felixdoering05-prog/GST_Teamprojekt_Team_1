// Nachbearbeitung der Raumgrundrisse für „Wo bin ich?“. Ohne web-ifc, damit es einzeln testbar ist.

/** Geschoss eines Raums: folgt der Aufteilung nach oben (Raum → Bereich → Geschoss). 0 = keins gefunden. */
export function storeyFor(id, parents, storeys) {
  const seen = new Set();
  for (let current = id; current && !seen.has(current); current = parents.get(current)) {
    if (storeys.has(current)) return current;
    seen.add(current);
  }
  return 0;
}

const median = values => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];

/** Räume ohne Geschoss kommen zu dem Geschoss, dessen übliche Bodenhöhe höchstens einen Meter entfernt ist. */
export function assignMissingStoreys(rooms, storeys) {
  const heights = new Map();
  for (const room of rooms) if (room.storey_id) heights.set(room.storey_id, [...(heights.get(room.storey_id) || []), room.min_y]);
  const bases = [...heights].map(([id, values]) => [id, median(values)]);
  for (const room of rooms) {
    if (room.storey_id) continue;
    const [best] = bases.map(([id, base]) => ({ id, gap: Math.abs(base - room.min_y) })).sort((a, b) => a.gap - b.gap);
    if (best && best.gap <= 1) { room.storey_id = best.id; room.storey = storeys.get(best.id) || ''; }
  }
}

const TOLERANCE = 0.005, ROUNDING = 0.021; // wie im Server (space-twins.js); Koordinaten sind auf Zentimeter gerundet.
function bounds(room) {
  const min = [Infinity, room.min_y, Infinity], max = [-Infinity, room.max_y, -Infinity];
  for (let i = 0; i + 1 < room.tris.length; i += 2) {
    min[0] = Math.min(min[0], room.tris[i]); max[0] = Math.max(max[0], room.tris[i]);
    min[2] = Math.min(min[2], room.tris[i + 1]); max[2] = Math.max(max[2], room.tris[i + 1]);
  }
  return { min, max, size: Math.max(...max.map((value, i) => value - min[i])) };
}

/**
 * Markiert doppelt exportierte Räume (D21) mit twin_of = ID des ersten Raums.
 * Doppelt heißt: gleiche Raumnummer und deckungsgleiche Außenmaße. Entfernt wird nichts,
 * denn Sensoren und Geräte können am einen oder am anderen Raum hängen.
 */
export function markTwins(rooms) {
  const byNumber = new Map();
  for (const room of rooms) {
    if (!room.number) continue;
    const box = bounds(room), originals = byNumber.get(room.number) || [];
    const twin = originals.find(other => {
      const limit = Math.max(Math.min(box.size, other.box.size) * TOLERANCE, ROUNDING);
      return [0, 1, 2].every(i => Math.abs(box.min[i] - other.box.min[i]) <= limit && Math.abs(box.max[i] - other.box.max[i]) <= limit);
    });
    if (twin) room.twin_of = twin.id;
    else byNumber.set(room.number, [...originals, { id: room.id, box }]);
  }
}
