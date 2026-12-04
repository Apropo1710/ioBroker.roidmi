const test = require('node:test');
const assert = require('node:assert/strict');
const { formatX20PlusTrace } = require('../build/lib/xiaomi-x20plus-profile.js');

test('trace line lists all values first, then only when something changed', () => {
  assert.equal(formatX20PlusTrace(undefined, { vacuumState: 13, taskStatus: 0 }), 'vacuumState 13, taskStatus 0');
  assert.equal(formatX20PlusTrace({ vacuumState: 13, taskStatus: 0 }, { vacuumState: 13, taskStatus: 0 }), undefined);
  assert.equal(formatX20PlusTrace({ vacuumState: 13, stationStatus: 0 }, { vacuumState: 2, stationStatus: 0 }), 'vacuumState 13→2, stationStatus 0');
});
