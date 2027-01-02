const test = require('node:test');
const assert = require('node:assert/strict');
const { toRoomLoadAnswer, describeRoomLoad, isRoomLoadDue } = require('../build/lib/room-loading.js');
const { getX20PlusButtonTransport } = require('../build/lib/xiaomi-x20plus-profile.js');
const jsonConfig = require('../admin/jsonConfig.json');
const ioPackage = require('../io-package.json');

test('room buttons answer with text keys that exist in the settings page', () => {
  const loaded = toRoomLoadAnswer({ rooms: ['Kitchen', 'Bath'] });
  const failed = toRoomLoadAnswer({ error: 'timeout' });
  assert.deepEqual(loaded, { result: 'loaded', args: ['2', 'Kitchen, Bath'] });
  assert.deepEqual(failed, { error: 'failed', args: ['timeout'] });
  const robots = jsonConfig.items.robots.items;
  for (const [button, robot] of [[robots.loadRooms, 'evePlus'], [robots.xiaomiLoadRooms, 'x20Plus']]) {
    assert.equal(button.command, 'cloudLoadRooms');
    assert.deepEqual(JSON.parse(button.jsonData), { robot });
    assert.ok(button.result[loaded.result]);
    for (const key of [failed.error, 'notReady', 'notSignedIn']) assert.ok(button.error[key], key);
  }
});

test('X20+ buttons use the cloud by default and the local way when switched off or not signed in', () => {
  assert.equal(getX20PlusButtonTransport(undefined, true), 'cloud');
  assert.equal(getX20PlusButtonTransport(true, true), 'cloud');
  assert.equal(getX20PlusButtonTransport(false, true), 'local');
  assert.equal(getX20PlusButtonTransport(true, false), 'local');
  assert.equal(ioPackage.native.xiaomiCloudControlEnabled, true);
  assert.equal(jsonConfig.items.options.items.xiaomiCloudControlEnabled.default, true);
});

test('rooms are due once a day; a failed attempt is not repeated before the next day', () => {
  const now = Date.parse('2027-01-02T12:00:00Z'), hour = 3_600_000;
  const iso = (ms) => new Date(ms).toISOString();
  assert.equal(isRoomLoadDue(undefined, undefined, now), true);
  assert.equal(isRoomLoadDue('invalid', undefined, now), true);
  assert.equal(isRoomLoadDue(iso(now - 23 * hour), undefined, now), false);
  assert.equal(isRoomLoadDue(iso(now - 24 * hour), undefined, now), true);
  assert.equal(isRoomLoadDue(iso(now - 48 * hour), now - hour, now), false);
  assert.equal(isRoomLoadDue(iso(now - 48 * hour), now - 24 * hour, now), true);
  assert.equal(isRoomLoadDue(iso(now + 48 * hour), undefined, now), true);
});

test('sign-in status names the result for each robot', () => {
  assert.equal(describeRoomLoad('X20+', { rooms: ['a', 'b'] }), 'X20+: 2 Räume geladen.');
  assert.equal(describeRoomLoad('EVE Plus', { error: 'HTTP 500.' }), 'EVE Plus: Räume konnten nicht geladen werden (HTTP 500).');
});
