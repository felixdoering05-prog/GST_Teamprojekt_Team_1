import * as THREE from 'three';

// Messwerte über IFC-Räumen. Die Werte kommen vom Server über die App; der Viewer zeigt sie nur an.
// Bei vielen Räumen gilt: kleine Wert-Pillen, die sich nie überdecken. Auffällige Räume zuerst,
// beim Heranzoomen erscheinen mehr. Antippen öffnet eine Karte mit Raum, Werten und Stand.
const UNITS = { temperature: '°C', humidity: '%', co2: 'ppm' };
const DECIMALS = { temperature: 1, humidity: 0, co2: 0 };
const LABELS = { temperature: 'Temperatur', humidity: 'Luftfeuchte', co2: 'CO₂' };

/** Accepts only well-formed entries from the native side. */
export function sanitizeRoomSensors(list) {
  if (!Array.isArray(list)) return [];
  const result = [];
  for (const item of list.slice(0, 500)) {
    if (!Number.isInteger(item?.space_id) || item.space_id <= 0) continue;
    const raw = Array.isArray(item.values) ? item.values : [];
    const values = raw.filter(v => Object.hasOwn(UNITS, v?.metric) && Number.isFinite(v.value))
      .slice(0, 3)
      .map(v => ({ metric: v.metric, value: v.value }));
    if (!values.length) continue;
    const room = typeof item.room === 'string' ? item.room.slice(0, 60) : '';
    const updated = typeof item.updated_at === 'string' && Number.isFinite(Date.parse(item.updated_at)) ? item.updated_at : null;
    result.push({
      space_id: item.space_id, room, values, stale: item.stale === true, real: item.source === 'real',
      ...(updated ? { updated_at: updated } : {}),
      ...(typeof item.room_id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(item.room_id) ? { room_id: item.room_id } : {}),
    });
  }
  return result;
}

export function formatValue(v) {
  return v.value.toLocaleString('de-DE', { minimumFractionDigits: DECIMALS[v.metric], maximumFractionDigits: DECIMALS[v.metric] }) + ' ' + UNITS[v.metric];
}

/** Short room title: the long name after "HP-03 · " if present. */
export function roomTitle(room) {
  const parts = room.split(' · ').filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join(' · ') : parts[0] || 'Raum';
}

/** 0…1 per room: the further from the building's median of that metric, the more important. Old values last. */
export function labelPriorities(entries, metric = null) {
  const shown = entries.map(e => metric ? e.values.find(v => v.metric === metric) : e.values[0]);
  const result = new Map(), groups = new Map();
  entries.forEach((e, i) => {
    result.set(e.space_id, 0);
    if (!shown[i] || e.stale) return;
    if (!groups.has(shown[i].metric)) groups.set(shown[i].metric, []);
    groups.get(shown[i].metric).push({ id: e.space_id, value: shown[i].value });
  });
  for (const rows of groups.values()) {
    const sorted = rows.map(r => r.value).sort((a, b) => a - b), middle = sorted.length >> 1;
    const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    const ranked = [...rows].sort((a, b) => Math.abs(a.value - median) - Math.abs(b.value - median) || b.id - a.id);
    ranked.forEach((r, i) => result.set(r.id, (i + 1) / ranked.length));
  }
  return result;
}

/**
 * Chooses the labels that fit without overlapping. items: { id, x, y, w, h, priority } with x/y = bottom centre in px.
 * shown: ids of the previous frame; they get a small bonus so labels do not flicker while the model turns.
 */
export function placeLabels(items, { width, height, gap = 6, max = Infinity, shown = new Set(), blocked = [] }) {
  const placed = [...blocked], visible = new Set();
  const score = item => item.priority + (shown.has(item.id) ? .15 : 0);
  for (const item of [...items].sort((a, b) => score(b) - score(a) || a.id - b.id)) {
    if (visible.size >= max) break;
    const rect = { left: item.x - item.w / 2 - gap, right: item.x + item.w / 2 + gap, top: item.y - item.h - gap, bottom: item.y + gap };
    if (rect.left < 0 || rect.right > width || rect.top < 0 || rect.bottom > height) continue;
    if (placed.some(p => rect.left < p.right && rect.right > p.left && rect.top < p.bottom && rect.bottom > p.top)) continue;
    placed.push(rect); visible.add(item.id);
  }
  return visible;
}

/** Room for labels without covering the model: about one per 24 000 px², at least six. */
export const labelLimit = (width, height) => Math.max(6, Math.floor(width * height / 24000));

function el(tag, className, text) {
  const node = document.createElement(tag); node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * host: HTML layer above the canvas. anchors: Map<space_id, THREE.Vector3> in world coordinates (top centre of the room).
 * The layer never takes touches, so the model can still be turned with a finger on a label; hit() handles taps.
 * onOpen(room_id): the open card was tapped.
 */
export function createSensorLabels(host, anchors, camera, { onOpen = () => {}, changed = () => {} } = {}) {
  const layer = el('div', 'sensor-layer'), note = el('div', 'sensor-note');
  note.hidden = true; host.append(layer, note);
  let entries = [], pills = new Map(), shown = new Set(), card = null, selected = null, metric = null, enabled = true, rects = new Map();
  const point = new THREE.Vector3();
  const valueFor = entry => metric ? entry.values.find(v => v.metric === metric) : entry.values[0];

  function build() {
    layer.replaceChildren(); pills = new Map(); card = null; rects = new Map();
    const priorities = labelPriorities(entries, metric);
    for (const entry of entries) {
      const value = valueFor(entry); if (!value) continue;
      const node = el('div', 'sensor-pill' + (entry.stale ? ' stale' : ''), formatValue(value));
      layer.append(node);
      pills.set(entry.space_id, { node, priority: priorities.get(entry.space_id), w: node.offsetWidth, h: node.offsetHeight });
      node.hidden = true;
    }
    const entry = entries.find(e => e.space_id === selected);
    if (!entry) { selected = null; return; }
    card = el('div', 'sensor-card' + (entry.stale ? ' stale' : ''));
    const head = el('div', 'sensor-card-head');
    head.append(el('strong', '', roomTitle(entry.room)), el('span', 'sensor-card-close', '×'));
    const values = el('div', 'sensor-card-values');
    for (const v of entry.values) {
      const cell = el('span', ''); cell.append(el('b', '', formatValue(v)), el('small', '', LABELS[v.metric])); values.append(cell);
    }
    const state = [entry.real ? null : 'Demo', entry.stale ? 'veraltet' : null,
      entry.updated_at ? 'Stand ' + new Date(entry.updated_at).toLocaleString('de-DE', { ...(Date.now() - Date.parse(entry.updated_at) > 43200000 ? { day: '2-digit', month: '2-digit' } : {}), hour: '2-digit', minute: '2-digit' }) : null].filter(Boolean).join(' · ');
    card.append(head, values);
    if (state) card.append(el('small', 'sensor-card-state', state));
    if (entry.room_id) card.append(el('span', 'sensor-card-more', 'Verlauf anzeigen ›'));
    layer.append(card);
    card.size = { w: card.offsetWidth, h: card.offsetHeight };
  }
  const project = id => {
    const anchor = anchors.get(id); if (!anchor) return null;
    point.copy(anchor).project(camera);
    return point.z < -1 || point.z > 1 ? null : { x: (point.x + 1) * innerWidth / 2, y: (1 - point.y) * innerHeight / 2 };
  };
  const move = (node, x, y, w, h) => { node.style.transform = `translate(${Math.round(x - w / 2)}px,${Math.round(y - h)}px)`; };

  const api = {
    set(list) {
      const seen = new Set();
      // Doppelt exportierte Räume haben dieselbe Raum-ID und bekommen nur ein Schild.
      entries = sanitizeRoomSensors(list).filter(e => {
        if (!anchors.has(e.space_id)) return false;
        const key = e.room_id || e.space_id;
        return !seen.has(key) && seen.add(key);
      });
      build();
      return pills.size;
    },
    setMetric(value) { metric = Object.hasOwn(UNITS, value) ? value : null; build(); },
    setEnabled(value) { enabled = value === true; layer.hidden = !enabled; if (!enabled) selected = null; build(); },
    select(id) { selected = id; build(); changed(); },
    /** Tap on a label. True if the tap was used up. */
    hit(x, y) {
      if (!enabled) return false;
      const open = rects.get('card');
      if (open && x >= open.left && x <= open.right && y >= open.top && y <= open.bottom) {
        const entry = entries.find(e => e.space_id === selected);
        if (x > open.right - 44 && y < open.top + 44 || !entry?.room_id) api.select(null);
        else onOpen(entry.room_id);
        return true;
      }
      let best = null, distance = Infinity;
      for (const [id, r] of rects) {
        if (id === 'card' || x < r.left - 8 || x > r.right + 8 || y < r.top - 8 || y > r.bottom + 8) continue;
        const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
        if (d < distance) { best = id; distance = d; }
      }
      if (best === null && selected === null) return false;
      api.select(best);
      return best !== null;
    },
    /** Call after every render. */
    update() {
      layer.hidden = !enabled; rects = new Map();
      if (!enabled) { note.hidden = true; return; }
      const width = innerWidth, height = innerHeight;
      // Schaltflächen der App am rechten Rand frei halten.
      const blocked = [{ left: width - 64, right: width, top: 0, bottom: 190 }];
      // Auch die Hinweiszeile oben links verdeckt sonst ein Schild.
      if (pills.size > 1) blocked.push({ left: 0, right: width, top: 0, bottom: 44 });
      if (card) {
        const at = project(selected);
        card.hidden = !at || at.x < 0 || at.x > width || at.y < 0 || at.y > height;
        if (!card.hidden) {
          const { w, h } = card.size;
          const x = Math.min(Math.max(at.x, w / 2 + 8), Math.max(width - w / 2 - 8, w / 2 + 8)), y = Math.max(at.y - 8, h + 8);
          move(card, x, y, w, h);
          const r = { left: x - w / 2, right: x + w / 2, top: y - h, bottom: y };
          rects.set('card', r); blocked.push(r);
        }
      }
      const items = [];
      for (const [id, pill] of pills) {
        if (id === selected) continue;
        const at = project(id);
        if (at) items.push({ id, x: at.x, y: at.y - 4, w: pill.w, h: pill.h, priority: pill.priority });
      }
      shown = placeLabels(items, { width, height, max: labelLimit(width, height), shown, blocked });
      for (const [id, pill] of pills) if (!shown.has(id)) pill.node.hidden = true;
      for (const item of items) {
        if (!shown.has(item.id)) continue;
        const { node } = pills.get(item.id);
        node.hidden = false; move(node, item.x, item.y, item.w, item.h);
        rects.set(item.id, { left: item.x - item.w / 2, right: item.x + item.w / 2, top: item.y - item.h, bottom: item.y });
      }
      const count = shown.size + (card && !card.hidden ? 1 : 0);
      note.hidden = count >= pills.size;
      const text = `${count} von ${pills.size} Räumen · heranzoomen für mehr`;
      if (note.textContent !== text) note.textContent = text;
    },
    dispose() { layer.remove(); note.remove(); },
  };
  return api;
}
