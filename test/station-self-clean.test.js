const test = require('node:test');
const assert = require('node:assert/strict');
const { canStartStationSelfClean } = require('../build/lib/xiaomi-x20plus-profile.js');

test('station self-cleaning only starts while the robot is in the station', () => {
  for (const docked of [6, 8, 13]) assert.equal(canStartStationSelfClean(docked), true, String(docked));
  for (const away of [1, 2, 3, 5, 7, 9, 12, 22, undefined]) assert.equal(canStartStationSelfClean(away), false, String(away));
});
