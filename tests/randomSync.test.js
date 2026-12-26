// Random histories on two or three devices that sync (fixtures/
// randomDevices.js), checked against rules that must hold whatever was done:
// the devices end up the same, no review is lost, and the cards are those the
// reviews give. What the devices may disagree on is left out (`tangled` and
// `comparable`, there). The other sync tests check cases someone thought of; this one
// finds those nobody did.
//
// A failure names its seed and the few steps that cause it. To run one
// alone, or more:
//
//   SEED=17 node --test tests/randomSync.test.js
//   FROM=1000 COUNT=5000 node --test tests/randomSync.test.js
//
// (SKEW=1 with SEED for a history whose devices' clocks disagree.)

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

import { makeCode, keysFor } from '../src/syncCode.js';
import { runHistory, settle, shortest, comparable, cardsFromReviews } from './fixtures/randomDevices.js';

const key = (await keysFor(await makeCode())).encryption;
const one = process.env.SEED;
const from = Number(one ?? process.env.FROM ?? 1);
const count = one ? 1 : Number(process.env.COUNT ?? 150);

const clock = { now: 0 };
mock.method(Date, 'now', () => clock.now);

// Runs one history and checks it. Returns { error, steps, done }, without
// `error` when all is well.
async function check(seed, skew, leaveOut) {
  const { devices, saved, steps, done, makeDevice } = await runHistory({ seed, key, clock, skew, leaveOut });
  try {
    await settle(devices, clock);
    // A new device joining at the end gets the same as the rest.
    const joining = await makeDevice('N');
    devices.push(joining);
    await settle(devices, clock);

    const [first, ...others] = devices;
    const expected = comparable(first);
    for (const other of others) {
      assert.deepEqual(comparable(other), expected, `${other.name} differs from ${first.name}`);
    }
    for (const review of saved.reviews.values()) {
      const kept = expected.reviews.find((entry) => entry.id === review.id);
      assert.ok(kept, `review ${review.id} is lost`);
      assert.equal(kept.grade, review.grade, `review ${review.id} lost its correction`);
    }
    assert.equal(expected.reviews.length, saved.reviews.size);
    const cards = Object.fromEntries(expected.cards.map(({ id, due, fsrsState }) => [id, { due, fsrsState }]));
    assert.deepEqual(cards, cardsFromReviews(first.local.data()), 'the cards are not those the reviews give');
    return { steps, done };
  } catch (error) {
    return { error, steps, done };
  }
}

async function checkAll(skew) {
  const failed = [];
  for (let seed = from; seed < from + count; seed++) {
    const { error, done } = await check(seed, skew);
    if (error) {
      failed.push({ seed, done });
    }
  }
  if (failed.length > 0) {
    // One of them, cut down to the steps that matter.
    const { seed, done } = failed.sort((a, b) => a.done.length - b.done.length)[0];
    const leaveOut = await shortest(async (without) => Boolean((await check(seed, skew, without)).error), done);
    const { error, steps } = await check(seed, skew, leaveOut);
    assert.fail(
      `${failed.length} of ${count} histories fail (seeds ${failed.map((entry) => entry.seed).slice(0, 30).join(', ')}).\n` +
        `Seed ${seed}, with only the steps that matter:\n  ${steps.join('\n  ')}\n${error.message}`,
    );
  }
}

test('random histories on devices that sync: all end the same, nothing lost', { skip: one && process.env.SKEW }, () => checkAll(false));
test('the same with clocks up to an hour off', { skip: one && !process.env.SKEW }, () => checkAll(true));
