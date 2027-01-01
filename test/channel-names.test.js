const test = require("node:test");
const assert = require("node:assert/strict");
const { RENAMED_CHANNELS, shouldRenameChannel } = require("../build/lib/channel-names.js");

test("the status channels get distinct names", () => {
  assert.deepEqual(RENAMED_CHANNELS.map((channel) => channel.id), ["evePlus.status", "x20Plus.status"]);
  assert.equal(new Set(RENAMED_CHANNELS.map((channel) => channel.newName)).size, RENAMED_CHANNELS.length);
});

test("a channel is renamed only while it has the adapter's own name", () => {
  assert.equal(shouldRenameChannel("Status", "Status", "X20+ Status"), true);
  assert.equal(shouldRenameChannel("Sauger unten", "Status", "X20+ Status"), false);
  assert.equal(shouldRenameChannel({ de: "Status" }, "Status", "X20+ Status"), false);
  assert.equal(shouldRenameChannel("X20+ Status", "Status", "X20+ Status"), false);
});

test("a room channel follows a renamed room, without a known old name it stays", () => {
  assert.equal(shouldRenameChannel("Bad", "Bad", "Badezimmer"), true);
  assert.equal(shouldRenameChannel("Bad", "Bad", "Bad"), false);
  assert.equal(shouldRenameChannel("Bad", undefined, "Badezimmer"), false);
});
