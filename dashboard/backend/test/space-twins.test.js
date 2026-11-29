const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findSpaceTwins, spaceTwins, mirrorRoomRows } = require('../src/space-twins');
const { model } = require('./fixtures/duplicate-rooms');

test('finds coincident rooms with the same number for every supported shape', () => {
  for (const kind of ['rect', 'line', 'void', 'faces', 'brep']) {
    const { content, spaces: [a, b] } = model([{ number: '115', kind, at: [5, 2, 3.8] }, { number: '115', kind, at: [5, 2, 3.8] }]);
    const twins = findSpaceTwins(content);
    assert.deepEqual([twins.get(a), twins.get(b)], [[b], [a]], kind);
  }
});

test('keeps rooms apart when number, position, size or storey differ', () => {
  const { content, spaces } = model([
    { number: '016' }, { number: '016' }, { number: '016', at: [12, 0, 0] }, { number: '017' },
    { number: '016', size: [4, 3.2, 2.5] }, { number: '016', at: [0, 0, 3.8] },
  ]);
  assert.deepEqual([...findSpaceTwins(content)], [[spaces[0], [spaces[1]]], [spaces[1], [spaces[0]]]]);
});

test('rooms with unreadable shapes or cyclic placements stay separate', () => {
  assert.equal(findSpaceTwins(model([{ number: '1', kind: 'unknown' }, { number: '1', kind: 'unknown' }]).content).size, 0);
  const cyclic = model([{ number: '1' }, { number: '1' }]).content.toString().replace('#3=IFCLOCALPLACEMENT($,#2)', '#3=IFCLOCALPLACEMENT(#3,#2)');
  assert.equal(findSpaceTwins(Buffer.from(cyclic)).size, 0);
  assert.equal(findSpaceTwins(Buffer.from('kein IFC')).size, 0);
  assert.equal(findSpaceTwins(null).size, 0);
});

test('a replaced model is analysed again', () => {
  const first = model([{ number: '1' }, { number: '1' }]), second = model([{ number: '1' }, { number: '2' }]);
  assert.equal(spaceTwins(7, first.content).size, 2);
  assert.equal(spaceTwins(7, first.content), spaceTwins(7, first.content));
  assert.equal(spaceTwins(7, second.content).size, 0);
});

test('copies come last, respect the limit and always reach a room that already has values', () => {
  const twins = new Map([[1, [2]], [2, [1]], [3, [4]], [4, [3]]]);
  assert.deepEqual(mirrorRoomRows([{ space_id: 1, v: 'a' }, { space_id: 3, v: 'b' }], twins).map(r => [r.space_id, r.v]), [[1, 'a'], [3, 'b'], [2, 'a'], [4, 'b']]);
  assert.deepEqual(mirrorRoomRows([{ space_id: 1 }, { space_id: 3 }], twins, 3).map(r => r.space_id), [1, 3, 2]);
  assert.deepEqual(mirrorRoomRows([{ space_id: 1 }, { space_id: 2 }], twins, 2).map(r => r.space_id), [1, 2, 2, 1]);
});
