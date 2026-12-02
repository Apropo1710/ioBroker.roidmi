const test = require('node:test');
const assert = require('node:assert/strict');
const { FollowUpPoll, FOLLOW_UP_POLL_DELAYS_MS } = require('../build/lib/follow-up-poll.js');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('reads the status once per planned delay', async () => {
  let reads = 0;
  const poll = new FollowUpPoll(() => { reads++; }, [10, 30]);
  poll.schedule();
  await wait(60);
  assert.equal(reads, 2);
});

test('a new command restarts the reads instead of adding more', async () => {
  let reads = 0;
  const poll = new FollowUpPoll(() => { reads++; }, [20, 40]);
  poll.schedule();
  poll.schedule();
  assert.equal(poll.pending, 2);
  await wait(70);
  assert.equal(reads, 2);
});

test('cancel stops planned reads and errors in a read are ignored', async () => {
  let reads = 0;
  const poll = new FollowUpPoll(() => { reads++; throw new Error('busy'); }, [10]);
  poll.schedule();
  poll.cancel();
  await wait(30);
  assert.equal(reads, 0);
  poll.schedule();
  await wait(30);
  assert.equal(reads, 1);
});

test('default plan is two reads at 5 s and 15 s', () => {
  assert.deepEqual([...FOLLOW_UP_POLL_DELAYS_MS], [5000, 15000]);
});
