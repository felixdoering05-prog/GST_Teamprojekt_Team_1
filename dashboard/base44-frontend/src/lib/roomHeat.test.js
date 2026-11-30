import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchHeatRooms, roomNumber } from './roomHeat.js';
import { roomHeatField } from './roomHeatField.js';

test('D21 room numbers preserve floor prefixes and room suffixes', () => {
  assert.equal(roomNumber('001', 'EG', true), '00.01');
  assert.equal(roomNumber('211.1', '2. OG', true), '02.11.1');
  assert.equal(roomNumber('013a', 'EG', true), '00.13A');
  assert.equal(roomNumber('01', 'KG', true), 'UG.01');
  assert.equal(roomNumber('Besprechungsraum', 'EG', false), '');
});

test('room readings require a unique IFC identity or room number on the matching floor', () => {
  const floor = { name: '1.OG', rooms: [
    { id: 1, number: '101', globalIds: ['space-a'] },
    { id: 2, number: '102', globalIds: ['space-b'] },
    { id: 3, number: '102', globalIds: ['space-c', 'space-c-duplicate'] },
    { id: 4, number: '103', globalIds: ['space-d'] },
    { id: 5, number: '104', globalIds: ['space-e'] },
  ] };
  const measurements = {
    floors: [{ id: 'first', name: '1. OG', level: 1 }, { id: 'ground', name: 'EG', level: 0 }],
    rooms: [
      { id: 'room-1', floor_id: 'first', room_code: '1.01', reading: { value: 21 } },
      { floor_id: 'ground', room_code: '01.01', reading: { value: 99 } },
      { floor_id: 'first', room_code: '01.02', reading: { value: 99 } },
      { id: 'room-3', ifc_global_id: 'space-c-duplicate', reading: { value: 23 } },
      { floor_id: 'first', room_code: '01.03', ifc_global_id: 'unknown', reading: { value: 99 } },
      { id: 'room-5', ifc_global_id: 'space-e', reading: null },
    ],
  };
  const matches = matchHeatRooms(floor, measurements, true);
  assert.deepEqual(Object.entries(matches).map(([id, room]) => [Number(id), room.id, room.reading?.value]), [
    [1, 'room-1', 21], [3, 'room-3', 23], [5, 'room-5', undefined],
  ]);
});

test('the heat field has cool and warm peaks, smooth overlap and a mask for measured rooms only', () => {
  const plan = { viewBox: [0, 0, 28, 12], rooms: [
    { id: 1, path: 'M1 2H9V10H1Z', bounds: [1, 2, 9, 10], label: [5, 6] },
    { id: 2, path: 'M9 2H17V10H9Z', bounds: [9, 2, 17, 10], label: [13, 6] },
    { id: 3, path: 'M17 2H25V10H17Z', bounds: [17, 2, 25, 10], label: [21, 6] },
  ] };
  assert.equal(roomHeatField(plan, {}), null);
  const field = roomHeatField(plan, { 1: { value: 16 }, 2: { value: 30 } });
  const at = (x, y) => {
    const index = (Math.floor(y * field.scaleY) * field.width + Math.floor(x * field.scaleX)) * 4;
    return field.pixels.slice(index, index + 4);
  };
  const cool = at(5, 6), transition = at(9, 6), warm = at(13, 6);
  assert.ok(cool[2] > cool[0]);
  assert.ok(warm[0] > warm[2]);
  assert.ok(transition[0] > cool[0] && transition[2] < cool[2] && transition[3] > 0);
  assert.ok(transition[3] < cool[3]);
  assert.equal(at(26, 6)[3], 0);
  assert.equal(field.mask, plan.rooms.slice(0, 2).map(room => room.path).join(' '));
});
