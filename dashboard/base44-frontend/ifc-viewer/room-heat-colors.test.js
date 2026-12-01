import test from 'node:test';
import assert from 'node:assert/strict';
import { roomLabelInk } from './room-heat-colors.js';

test('room values use dark text on light heat colors and white text on dark ones', () => {
  assert.equal(roomLabelInk(16), 'light');
  assert.equal(roomLabelInk(30), 'light');
  for (const value of [20, 21.5, 23, 24.5]) assert.equal(roomLabelInk(value), 'dark', String(value));
});
