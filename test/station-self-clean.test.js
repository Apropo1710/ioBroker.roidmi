const test = require('node:test');
const assert = require('node:assert/strict');
const { canStartStationSelfClean, XIAOMI_X20_PLUS_STATION_SELF_CLEAN, isXiaomiX20PlusLocalOnlyAction, decideStationSelfCleanRetry } = require('../build/lib/xiaomi-x20plus-profile.js');

test('station self-cleaning uses action 4/4 with parameter 10 = "5,1"', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(XIAOMI_X20_PLUS_STATION_SELF_CLEAN)), { siid: 4, aiid: 4, in: [{ piid: 10, value: '5,1' }] });
});

test('station self-cleaning only starts while the robot is in the station', () => {
  for (const docked of [6, 8, 13]) assert.equal(canStartStationSelfClean(docked), true, String(docked));
  for (const away of [1, 2, 3, 5, 7, 9, 12, 22, undefined]) assert.equal(canStartStationSelfClean(away), false, String(away));
});

test('station self-cleaning is sent locally only, other buttons keep their transport', () => {
  assert.equal(isXiaomiX20PlusLocalOnlyAction('stationSelfClean'), true);
  for (const other of ['start', 'pause', 'returnToDock', 'resetMop']) assert.equal(isXiaomiX20PlusLocalOnlyAction(other), false, other);
});

test('unanswered self-cleaning is resent only while the robot is still docked', () => {
  for (const docked of [6, 8, 13]) assert.equal(decideStationSelfCleanRetry(docked), 'resend', String(docked));
  for (const away of [1, 2, 3, 5, 7, 22]) assert.equal(decideStationSelfCleanRetry(away), 'started', String(away));
  assert.equal(decideStationSelfCleanRetry(undefined), 'unknown');
});

test('a consumable reset reads back exactly that consumable', () => {
  const { getX20PlusResetReadback } = require('../build/lib/xiaomi-x20plus-profile.js');
  assert.deepEqual(getX20PlusResetReadback('resetFilter').map(([key]) => key).sort(), ['filterLeft', 'filterLife']);
  assert.deepEqual(getX20PlusResetReadback('resetMainBrush').map(([key]) => key).sort(), ['mainBrushLeft', 'mainBrushLife']);
  assert.deepEqual(getX20PlusResetReadback('resetMop').map(([key]) => key).sort(), ['mopLeft', 'mopLife']);
  assert.deepEqual(getX20PlusResetReadback('start'), []);
});
