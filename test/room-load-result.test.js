const test = require('node:test');
const assert = require('node:assert/strict');
const { toRoomLoadAnswer } = require('../build/lib/room-load-result.js');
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
    for (const key of [failed.error, 'notReady', 'notSignedIn', 'disabled']) assert.ok(button.error[key], key);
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
