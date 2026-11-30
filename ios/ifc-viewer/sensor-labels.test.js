import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRoomSensors, formatValue, roomTitle, labelPriorities, placeLabels, labelLimit } from './sensor-labels.js';

test('room sensor entries are validated before rendering', () => {
  const list = sanitizeRoomSensors([
    { space_id: 1500, room: 'HP-03 · Zimmer III', source: 'real', stale: false, values: [{ metric: 'temperature', value: 21.46 }, { metric: 'humidity', value: 48.6 }, { metric: 'pressure', value: 992 }] },
    { space_id: -1, values: [{ metric: 'temperature', value: 20 }] },
    { space_id: 7, values: [{ metric: 'temperature', value: Infinity }] },
    { space_id: 8, room: 42, values: [{ metric: 'co2', value: 400 }] },
    'nonsense',
  ]);
  assert.deepEqual(list, [
    { space_id: 1500, room: 'HP-03 · Zimmer III', values: [{ metric: 'temperature', value: 21.46 }, { metric: 'humidity', value: 48.6 }], stale: false, real: true },
    { space_id: 8, room: '', values: [{ metric: 'co2', value: 400 }], stale: false, real: false },
  ]);
  assert.deepEqual(sanitizeRoomSensors(null), []);
});

test('values and titles are formatted for the popup', () => {
  assert.equal(formatValue({ metric: 'temperature', value: 21.46 }), '21,5 °C');
  assert.equal(formatValue({ metric: 'humidity', value: 48.6 }), '49 %');
  assert.equal(roomTitle('HP-03 · Zimmer III'), 'Zimmer III');
  assert.equal(roomTitle('Schlafzimmer'), 'Schlafzimmer');
  assert.equal(roomTitle(''), 'Raum');
});

test('building with more than 50 rooms keeps all rooms and passes on only safe room IDs', () => {
  const list = sanitizeRoomSensors(Array.from({ length: 80 }, (_, i) => ({ space_id: i + 1, room_id: i ? `r-${i}` : '../x', updated_at: i ? '2026-11-30T10:00:00Z' : 'gestern', values: [{ metric: 'temperature', value: 20 }] })));
  assert.equal(list.length, 80);
  assert.equal('room_id' in list[0] || 'updated_at' in list[0], false);
  assert.deepEqual([list[1].room_id, list[1].updated_at], ['r-1', '2026-11-30T10:00:00Z']);
});

const overlap = (a, b, gap) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && a.y - a.h < b.y + gap && b.y - b.h < a.y + gap;
test('80 crowded labels never overlap, stay inside and avoid blocked areas', () => {
  const items = Array.from({ length: 80 }, (_, i) => ({ id: i + 1, x: 60 + (i % 10) * 30, y: 250 + Math.floor(i / 10) * 14, w: 62, h: 28, priority: i / 80 }));
  const blocked = [{ left: 330, right: 402, top: 0, bottom: 300 }];
  const visible = placeLabels(items, { width: 402, height: 620, max: labelLimit(402, 620), blocked });
  const shown = items.filter(i => visible.has(i.id));
  assert.ok(shown.length >= 4 && shown.length <= labelLimit(402, 620));
  for (const a of shown) for (const b of shown) if (a !== b) assert.equal(overlap(a, b, 6), false);
  for (const a of shown) assert.ok(a.x + a.w / 2 <= 402 && !(a.x + a.w / 2 > 330 && a.y - a.h < 300));
  // Wer weiter auseinanderliegt (herangezoomt), zeigt mehr.
  const spread = items.slice(0, 10).map((item, i) => ({ ...item, x: 60 + (i % 3) * 100, y: 100 + Math.floor(i / 3) * 80 }));
  assert.equal(placeLabels(spread, { width: 402, height: 620 }).size, 10);
});

test('outliers win, visible labels stay put unless something clearly more important appears', () => {
  const entry = (space_id, value, stale = false) => ({ space_id, stale, values: [{ metric: 'temperature', value }] });
  const priorities = labelPriorities([entry(1, 21), entry(2, 21.2), entry(3, 27), entry(4, 35, true), entry(5, 20.8)]);
  assert.equal(priorities.get(3), 1);
  assert.equal(priorities.get(4), 0);
  const pair = (a, b) => [{ id: 1, x: 100, y: 100, w: 60, h: 28, priority: a }, { id: 2, x: 110, y: 100, w: 60, h: 28, priority: b }];
  const area = { width: 400, height: 400, shown: new Set([1]) };
  assert.deepEqual([...placeLabels(pair(.5, .6), area)], [1]);
  assert.deepEqual([...placeLabels(pair(.5, .9), area)], [2]);
});

test('a selected metric decides the order; rooms without it come last', () => {
  const rooms = [{ space_id: 1, values: [{ metric: 'temperature', value: 21 }] },
    { space_id: 2, values: [{ metric: 'temperature', value: 21 }, { metric: 'co2', value: 900 }] },
    { space_id: 3, values: [{ metric: 'co2', value: 1800 }] }, { space_id: 4, values: [{ metric: 'co2', value: 800 }] }];
  const p = labelPriorities(rooms, 'co2');
  assert.deepEqual([p.get(1), p.get(3)], [0, 1]);
});
