import test from 'node:test';
import assert from 'node:assert/strict';
import { assignMissingStoreys, markTwins, storeyFor } from './room-plan.js';

const room = (id, number, x = 0, extra = {}) => ({ id, number, storey: '', storey_id: 0, min_y: 0, max_y: 3,
  tris: [x, 0, x + 5, 0, x + 5, 4, x, 0, x + 5, 4, x, 4], ...extra });

test('storeyFor follows nested spaces and survives cycles', () => {
  const storeys = new Map([[10, 'EG']]);
  assert.equal(storeyFor(1, new Map([[1, 10]]), storeys), 10);
  assert.equal(storeyFor(1, new Map([[1, 2], [2, 10]]), storeys), 10);
  assert.equal(storeyFor(1, new Map([[1, 2], [2, 1]]), storeys), 0);
  assert.equal(storeyFor(1, new Map(), storeys), 0);
});

test('rooms without a storey join the closest usual floor height, otherwise stay separate', () => {
  const storeys = new Map([[10, 'EG'], [20, 'OG']]);
  const rooms = [
    room(1, '1', 0, { storey_id: 10, min_y: 0 }), room(2, '2', 0, { storey_id: 10, min_y: 0.1 }),
    room(3, 'Schacht', 0, { storey_id: 10, min_y: -4 }), room(4, '4', 0, { storey_id: 20, min_y: 3.5 }),
    room(5, '5', 0, { min_y: 3.4 }), room(6, '6', 0, { min_y: 8 }),
  ];
  assignMissingStoreys(rooms, storeys);
  assert.deepEqual([rooms[4].storey_id, rooms[4].storey], [20, 'OG']);
  assert.equal(rooms[5].storey_id, 0);
  const none = [room(1, '1')];
  assignMissingStoreys(none, storeys);
  assert.equal(none[0].storey_id, 0);
});

test('markTwins needs the same number and the same bounds, and removes nothing', () => {
  const rooms = [
    room(1, '016'), room(2, '016', 0.01), room(3, '016'),       // deckungsgleich
    room(4, '016', 8), room(5, '017'),                          // andere Lage, andere Nummer
    room(6, '016', 0, { min_y: 3.5, max_y: 6.5 }),              // anderes Geschoss
    room(7, ''), room(8, ''),                                   // ohne Nummer nie doppelt
  ];
  markTwins(rooms);
  assert.equal(rooms.length, 8);
  assert.deepEqual(rooms.map(r => r.twin_of), [undefined, 1, 1, undefined, undefined, undefined, undefined, undefined]);
});
