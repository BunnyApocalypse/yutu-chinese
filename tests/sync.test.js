// Tests for src/sync.js: devices sending and taking in batches and
// snapshots through a shared storage, encrypted. Both the storage and each device's database are stand-ins
// held in memory here; the database part is tested in a real browser in
// tests/browser/sync.browser.js.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { createSync, encodeFile, decodeFile, SNAPSHOT_FORMAT } from '../src/sync.js';
import { BATCH_FORMAT } from '../src/syncBatch.js';
import { DEFAULT_DECK } from '../src/decks.js';
import { mergeBackups, DEVICE_SETTINGS } from '../src/merge.js';
import { makeCode, keysFor } from '../src/syncCode.js';
import { START, DAY, word, sorted, twoDevices, memoryDevice, memoryStorage, learnersData } from './fixtures/devices.js';

// The keys of one sync code, made once: working them out takes a moment.
const keys = keysFor(await makeCode());
const key = (await keys).encryption;

// Two devices with their data, syncing through one storage. `options` go to
// createSync (snapshotAfterBytes).
function setUp(options = {}) {
  const { mine, theirs } = twoDevices();
  const storage = memoryStorage();
  const a = memoryDevice(mine);
  const b = memoryDevice(theirs);
  const syncOf = (local) => createSync({ local, storage, key, ...options }).syncNow;
  return { mine, theirs, storage, a, b, syncA: syncOf(a), syncB: syncOf(b), syncOf };
}

// A file in the storage, opened.
const opened = (storage, name) => decodeFile(storage.files.get(name), key, name);
const names = (storage, prefix) => [...storage.files.keys()].filter((name) => name.startsWith(prefix)).sort();

test('a file is the batch compressed and encrypted, and opens again as it was', async () => {
  const batch = { format: 1, device: 'a', number: 1, words: [word('愛', 'ai4')], text: '愛'.repeat(1000) };
  const bytes = await encodeFile(batch, key, 'batch-a-0000000001');
  assert.ok(bytes.length < 500, `${bytes.length} bytes`);
  assert.deepEqual(await decodeFile(bytes, key, 'batch-a-0000000001'), batch);
});

test('two devices that sync end up with the same data, as combining their backups would give', async () => {
  const { mine, theirs, a, b, syncA, syncB } = setUp();
  const first = await syncA();
  assert.equal(first.sent, 1);
  assert.equal(first.takenIn, 0);
  const second = await syncB();
  assert.equal(second.sent, 1);
  assert.equal(second.takenIn, 1);
  assert.ok(second.changed);
  const third = await syncA();
  assert.equal(third.sent, null);
  assert.equal(third.takenIn, 1);

  assert.deepEqual(sorted(a.data()), sorted(mergeBackups(mine, theirs).data));
  assert.deepEqual(sorted(b.data()), sorted(mergeBackups(theirs, mine).data));
  assert.deepEqual(learnersData(a.data()), learnersData(b.data()));
  assert.equal(a.outbox.size, 0);
  // What B took in from A was not put in B's outbox, to be sent back.
  assert.equal(b.outbox.size, 0);
});

test('syncing again with nothing new sends and takes in nothing', async () => {
  const { storage, syncA, syncB } = setUp();
  await syncA();
  await syncB();
  await syncA();
  const files = storage.files.size;
  const nothing = { sent: null, takenIn: 0, snapshotTakenIn: false, snapshotMade: false, startedAfresh: false, changed: false, reviewsChanged: false, problems: [] };
  assert.deepEqual(await syncA(), nothing);
  assert.deepEqual(await syncB(), nothing);
  assert.equal(storage.files.size, files);
});

test('a change made later goes in the next batch, and only it', async () => {
  const { a, b, storage, syncA, syncB } = setUp();
  await syncA();
  await syncB();
  const tea = word('茶', 'cha2', { day: 20 });
  a.save('words', [tea]);
  assert.equal((await syncA()).sent, 2);
  const device = await a.getSyncValue('device');
  const batch = await opened(storage, `batch-${device}-0000000002`);
  assert.deepEqual(batch.words, [tea]);
  assert.equal((await syncB()).takenIn, 1);
  assert.ok(b.data().words.some((entry) => entry.id === tea.id));
});

test('with no connection nothing is lost: the outbox waits for the next sync', async () => {
  const { a, b, storage, syncA, syncB } = setUp();
  storage.failing = true;
  await assert.rejects(syncA(), { reason: 'offline' });
  assert.ok(a.outbox.size > 0);
  storage.failing = false;
  assert.equal((await syncA()).sent, 1);
  await syncB();
  assert.ok(b.data().words.some((entry) => entry.id === '愛|ai4' && entry.definition === 'love (corrected)'));
});

test('a batch number found taken (saved, but not noted before the app closed) moves on to the next', async () => {
  const { a, storage, syncA, syncB } = setUp();
  await syncA();
  // As if the app had closed after saving batch 1 and before noting it:
  // number 1 is still the next.
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  await a.setSyncValue('nextNumber', 1);
  const result = await syncA();
  assert.equal(result.sent, 2);
  assert.equal((await syncB()).takenIn, 2);
  assert.equal(names(storage, 'batch-').length, 3);
});

test('a record changed again while its batch was being sent stays in the outbox', async () => {
  const { a, storage, syncA } = setUp();
  const save = storage.save;
  storage.save = async (name, bytes) => {
    a.save('words', [word('愛', 'ai4', { day: 30, definition: 'love, changed meanwhile' })]);
    return save(name, bytes);
  };
  await syncA();
  assert.deepEqual([...a.outbox.keys()], ['words:愛|ai4']);
});

test('a missing batch stops that device\'s later ones from being taken in', async () => {
  const { a, storage, syncA, syncB } = setUp();
  await syncA();
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  await syncA();
  storage.files.delete(names(storage, 'batch-')[0]);
  const result = await syncB();
  assert.equal(result.takenIn, 0);
  assert.deepEqual(result.problems.map((problem) => problem.reason), ['missing-batch']);
});

test('a file that isn\'t the batch its name says is not taken in', async () => {
  const { storage, syncA, syncB } = setUp();
  await syncA();
  const [name] = storage.files.keys();
  const batch = await opened(storage, name);
  storage.files.set(name, await encodeFile({ ...batch, number: 7 }, key, name));
  const result = await syncB();
  assert.equal(result.takenIn, 0);
  assert.deepEqual(result.problems.map((problem) => problem.reason), ['bad-batch']);
});

test('a batch made by a newer version of the app is not taken in, and this device still sends its own', async () => {
  const { storage, syncA, syncB, b } = setUp();
  await syncA();
  const [name] = storage.files.keys();
  const batch = await opened(storage, name);
  storage.files.set(name, await encodeFile({ ...batch, format: BATCH_FORMAT + 1 }, key, name));
  const before = structuredClone(b.data());
  const result = await syncB();
  assert.equal(result.takenIn, 0);
  assert.equal(result.sent, 1);
  assert.deepEqual(result.problems.map((problem) => problem.reason), ['too-new']);
  assert.deepEqual(b.data(), before);
});

test('a file encrypted in a way only a newer app knows is not taken in', async () => {
  const { storage, syncA, syncB } = setUp();
  await syncA();
  const [name] = storage.files.keys();
  const file = storage.files.get(name).slice();
  file[0] = 2;
  storage.files.set(name, file);
  const result = await syncB();
  assert.equal(result.takenIn, 0);
  assert.deepEqual(result.problems.map((problem) => problem.reason), ['too-new']);
});

test('a snapshot made by a newer version of the app is not taken in, kept, and no snapshot is made meanwhile', async () => {
  const { a, b, storage, syncA, syncB } = setUp({ snapshotAfterBytes: 1 });
  await syncA();
  // A's batch went with its snapshot, so B can only join from the snapshot.
  const deviceA = await a.getSyncValue('device');
  assert.deepEqual(names(storage, `batch-${deviceA}`), []);
  const [name] = names(storage, 'snapshot-');
  const snapshot = await opened(storage, name);
  storage.files.set(name, await encodeFile({ ...snapshot, format: SNAPSHOT_FORMAT + 1 }, key, name));
  const before = structuredClone(b.data());
  for (const result of [await syncB(), await syncB()]) {
    assert.equal(result.snapshotTakenIn, false);
    assert.equal(result.snapshotMade, false);
    assert.deepEqual(result.problems.map((problem) => problem.reason), ['too-new']);
  }
  assert.deepEqual(b.data(), before);
  assert.deepEqual(names(storage, 'snapshot-'), [name]);
});

test('a sync asked for while one runs waits for it, then runs once for all that asked', async () => {
  const { a, storage } = setUp();
  let lists = 0;
  const list = storage.list;
  storage.list = async () => {
    lists++;
    return list();
  };
  const { syncNow } = createSync({ local: a, storage, key });
  const results = await Promise.all([syncNow(), syncNow(), syncNow()]);
  assert.equal(lists, 2);
  assert.equal(results[0].sent, 1);
  assert.equal(results[1], results[2]);
});

test('nothing in the storage can be read without the sync code', async () => {
  const { storage, syncA, syncB } = setUp({ snapshotAfterBytes: 0 });
  await syncA();
  await syncB();
  assert.ok(names(storage, 'snapshot-').length > 0);
  for (const [name, bytes] of storage.files) {
    const seen = Buffer.from(bytes).toString('latin1');
    for (const piece of ['ai4', 'mao1', 'love', 'meaning', 'theme', Buffer.from('愛').toString('latin1')]) {
      assert.ok(!seen.includes(piece), `${piece} in ${name}`);
    }
  }
});

test('a device with another sync code opens nothing and changes nothing', async () => {
  const { storage, syncA, b } = setUp();
  await syncA();
  const before = structuredClone(b.data());
  const otherKey = (await keysFor(await makeCode())).encryption;
  const result = await createSync({ local: b, storage, key: otherKey }).syncNow();
  assert.deepEqual(result.problems.map((problem) => problem.reason), ['cannot-open']);
  assert.equal(result.takenIn, 0);
  assert.deepEqual(b.data(), before);
});

test('data from before sync was turned on is sent whole, cards and all', async () => {
  const { mine, theirs } = twoDevices();
  const storage = memoryStorage();
  const a = memoryDevice(mine, { before: true });
  const b = memoryDevice(theirs, { before: true });
  await createSync({ local: a, storage, key }).syncNow();
  const batch = await opened(storage, names(storage, 'batch-')[0]);
  assert.equal(batch.cards.length, mine.cards.length);
  assert.ok(batch.settings.every((setting) => !DEVICE_SETTINGS.includes(setting.key)));
  assert.equal(a.outbox.size, 0);
  await createSync({ local: b, storage, key }).syncNow();
  await createSync({ local: a, storage, key }).syncNow();
  assert.deepEqual(sorted(a.data()), sorted(mergeBackups(mine, theirs).data));
  assert.deepEqual(learnersData(a.data()), learnersData(b.data()));
});

test('a snapshot is made when enough is sent, and the batches it covers are deleted', async () => {
  const { a, storage, syncA, syncB } = setUp({ snapshotAfterBytes: 1 });
  const first = await syncA();
  assert.equal(first.snapshotMade, true);
  assert.equal(names(storage, 'snapshot-').length, 1);
  assert.equal(names(storage, 'covers-').length, 1);
  // A's batch is covered by A's own snapshot, so it went at once.
  const deviceA = await a.getSyncValue('device');
  assert.deepEqual(names(storage, `batch-${deviceA}`), []);
  // B, on its first sync, takes in the snapshot rather than batches.
  const second = await syncB();
  assert.equal(second.snapshotTakenIn, true);
  assert.equal(second.takenIn, 0);
  // B's own snapshot waits for its next sync: it has just taken a whole
  // history in (a device joining shouldn't wait for one more).
  assert.equal(second.snapshotMade, false);
  // Then it makes one (B's batch was more than 1 byte), which holds all of
  // A's, so B's batch and A's old snapshot go at once: any device deletes
  // what a newer snapshot holds all of.
  assert.equal((await syncB()).snapshotMade, true);
  assert.equal(names(storage, 'batch-').length, 0);
  assert.equal(names(storage, 'snapshot-').length, 1);
  assert.equal(names(storage, 'covers-').length, 1);
  assert.deepEqual((await syncA()).problems, []);
});

test('a new device joins from the snapshot and the batches after it', async () => {
  const { a, b, storage, syncA, syncB, syncOf } = setUp({ snapshotAfterBytes: 1 });
  await syncA();
  await syncB();
  await syncA();
  // A change after the snapshot, in a batch of its own.
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  await createSync({ local: a, storage, key }).syncNow();
  const c = memoryDevice();
  const result = await syncOf(c)();
  assert.equal(result.snapshotTakenIn, true);
  assert.ok(c.data().words.some((entry) => entry.id === '茶|cha2'));
  await syncB();
  assert.deepEqual(learnersData(c.data()), learnersData(a.data()));
  assert.deepEqual(learnersData(c.data()), learnersData(b.data()));
});

test('a device away while batches were deleted catches up through the snapshot', async () => {
  const { a, b, storage, syncA, syncB } = setUp();
  await syncA();
  await syncB();
  await syncA();
  // B goes away. A studies on and, with a low limit, makes a snapshot
  // that covers its batches, which are then deleted.
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  await createSync({ local: a, storage, key, snapshotAfterBytes: 1 }).syncNow();
  const deviceA = await a.getSyncValue('device');
  assert.deepEqual(names(storage, `batch-${deviceA}`), []);
  const result = await syncB();
  assert.equal(result.snapshotTakenIn, true);
  assert.deepEqual(result.problems, []);
  assert.ok(b.data().words.some((entry) => entry.id === '茶|cha2'));
});

test('a snapshot whose covers file never got saved doesn\'t count, and costs nothing', async () => {
  const { a, storage, syncOf } = setUp({ snapshotAfterBytes: 1 });
  // As if the app stopped between saving the snapshot and its covers file.
  const save = storage.save;
  storage.save = async (name, bytes) => {
    if (name.startsWith('covers-')) {
      throw Object.assign(new Error('no connection'), { reason: 'offline' });
    }
    return save(name, bytes);
  };
  await assert.rejects(syncOf(a)(), { reason: 'offline' });
  storage.save = save;
  assert.equal(names(storage, 'snapshot-').length, 1);
  assert.equal(names(storage, 'batch-').length, 1);
  // A new device takes the batch, not the snapshot.
  const c = memoryDevice();
  const result = await syncOf(c)();
  assert.equal(result.snapshotTakenIn, false);
  assert.equal(result.takenIn, 1);
  assert.ok(c.data().words.some((entry) => entry.id === '愛|ai4'));
  // A's next snapshot is saved whole, and the one left halfway goes.
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  assert.equal((await syncOf(a)()).snapshotMade, true);
  assert.equal(names(storage, 'snapshot-').length, 1);
  assert.equal(names(storage, 'covers-').length, 1);
});

test('a sync that only sends sends, and touches nothing else', async () => {
  const { a, storage, syncA, syncB } = setUp();
  await syncB();
  let lists = 0;
  const list = storage.list;
  storage.list = async () => {
    lists++;
    return list();
  };
  const result = await syncA({ sendOnly: true });
  assert.equal(result.sent, 1);
  assert.equal(result.takenIn, 0);
  assert.equal(lists, 0);
  assert.ok(!a.data().words.some((entry) => entry.id === '貓|mao1'));
  // A whole sync then takes B's in.
  assert.equal((await syncA()).takenIn, 1);
});

test('syncs asked for while one runs: one more, a whole one if any asked for that', async () => {
  const { a, storage } = setUp();
  let lists = 0;
  const list = storage.list;
  storage.list = async () => {
    lists++;
    return list();
  };
  const { syncNow } = createSync({ local: a, storage, key });
  await Promise.all([syncNow({ sendOnly: true }), syncNow({ sendOnly: true }), syncNow()]);
  assert.equal(lists, 1);
});

test('a device whose files the server lost sends everything again, as a new device, and others catch up', async () => {
  const { a, b, storage, syncA, syncB, syncOf } = setUp();
  await syncA();
  await syncB();
  await syncA();
  const before = await a.getSyncValue('device');
  // The server loses everything.
  storage.files.clear();
  const result = await syncA();
  assert.equal(result.startedAfresh, true);
  assert.equal(result.sent, 1);
  assert.notEqual(await a.getSyncValue('device'), before);
  assert.equal(names(storage, 'batch-').length, 1);
  // B too, the next time it syncs; and A's new batch, taken in, changes
  // nothing for B, which had it all.
  const second = await syncB();
  assert.equal(second.startedAfresh, true);
  assert.equal(second.takenIn, 1);
  // A device joining now gets everything, from batches numbered from 1.
  const c = memoryDevice();
  const third = await syncOf(c)();
  assert.deepEqual(third.problems, []);
  assert.deepEqual(learnersData(c.data()), learnersData(a.data()));
});

test('a device whose batches a snapshot covers has not lost them', async () => {
  const { a, storage, syncA } = setUp({ snapshotAfterBytes: 1 });
  await syncA();
  // Its batch went, covered by its snapshot.
  assert.equal(names(storage, 'batch-').length, 0);
  const device = await a.getSyncValue('device');
  const result = await syncA();
  assert.equal(result.startedAfresh, false);
  assert.equal(await a.getSyncValue('device'), device);
});

test('a snapshot is made after enough batches, however small they are', async () => {
  const { a, storage, syncOf } = setUp({ snapshotAfterBatches: 3 });
  const syncA = syncOf(a);
  for (let day = 20; day < 24; day++) {
    a.save('words', [word('茶', 'cha2', { day })]);
    const result = await syncA();
    // The fourth batch makes four uncovered, more than three.
    assert.equal(result.snapshotMade, day === 23, `day ${day}`);
  }
  assert.equal(names(storage, 'snapshot-').length, 1);
  assert.equal(names(storage, 'batch-').length, 0);
});

test('two devices making snapshots at once: the earlier one is kept where the later covers less, and a new device gets everything', async () => {
  const { a, b, storage, syncA, syncB, syncOf } = setUp();
  await syncA();
  await syncB();
  await syncA();
  // A's listing comes just before B saves a change and a snapshot that
  // covers it, deleting B's batches.
  const listedByA = await storage.list();
  b.save('words', [word('茶', 'cha2', { day: 20 })]);
  await createSync({ local: b, storage, key, snapshotAfterBytes: 1 }).syncNow();
  const deviceB = await b.getSyncValue('device');
  assert.deepEqual(names(storage, `batch-${deviceB}`), []);
  // A then makes a snapshot, named later, that knows nothing of B's change.
  await new Promise((resolve) => setTimeout(resolve, 5));
  a.save('words', [word('水', 'shui3', { day: 21 })]);
  const late = { ...storage, list: async () => listedByA };
  await createSync({ local: a, storage: late, key, snapshotAfterBytes: 1 }).syncNow();
  assert.equal(names(storage, 'snapshot-').length, 2);
  // A new device gets both changes: the newest snapshot, then B's from the
  // earlier one, kept because the newest doesn't hold all of it.
  const c = memoryDevice();
  const joined = await syncOf(c)();
  assert.deepEqual(joined.problems, []);
  assert.ok(c.data().words.some((entry) => entry.id === '茶|cha2'));
  assert.ok(c.data().words.some((entry) => entry.id === '水|shui3'));
  // Once a snapshot holds all of both, they go.
  await syncB();
  b.save('words', [word('火', 'huo3', { day: 22 })]);
  await createSync({ local: b, storage, key, snapshotAfterBytes: 1 }).syncNow();
  assert.equal(names(storage, 'snapshot-').length, 1);
  assert.deepEqual((await syncA()).problems, []);
  assert.deepEqual(learnersData(a.data()), learnersData(b.data()));
});

test('a device whose files the server lost starts afresh even if it sent a change first', async () => {
  const { a, b, storage, syncA, syncB, syncOf } = setUp();
  await syncA();
  await syncB();
  await syncA();
  const before = await a.getSyncValue('device');
  storage.files.clear();
  // While studying, A sends a change into the account the server made anew.
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  assert.equal((await syncA({ sendOnly: true })).sent, 2);
  const result = await syncA();
  assert.equal(result.startedAfresh, true);
  // The batch sent under the old ID went: the new one holds it all.
  assert.deepEqual(names(storage, `batch-${before}`), []);
  await syncB();
  const c = memoryDevice();
  assert.deepEqual((await syncOf(c)()).problems, []);
  assert.deepEqual(learnersData(c.data()), learnersData(a.data()));
});

test('a device that stopped syncing leaves nothing on the server for ever', async () => {
  const { a, b, storage, syncA, syncOf } = setUp();
  await syncA();
  // B joins, makes a snapshot, and then stops syncing (turned off, or its
  // browser's data cleared): it never syncs again.
  await createSync({ local: b, storage, key, snapshotAfterBytes: 1 }).syncNow();
  const deviceB = await b.getSyncValue('device');
  assert.equal(names(storage, `snapshot-`).filter((name) => name.endsWith(deviceB)).length, 1);
  await syncA();
  // A studies on and makes a snapshot of its own, which holds all of B's.
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  await createSync({ local: a, storage, key, snapshotAfterBytes: 1 }).syncNow();
  assert.deepEqual(
    [...storage.files.keys()].filter((name) => name.includes(deviceB)),
    [],
  );
  const c = memoryDevice();
  assert.deepEqual((await syncOf(c)()).problems, []);
  assert.deepEqual(learnersData(c.data()), learnersData(a.data()));
});

test('a whole history: progress told, packed once, and taken in on an empty device without combining', async () => {
  const { mine } = twoDevices();
  const storage = memoryStorage();
  const a = memoryDevice(mine, { before: true });
  const phases = [];
  const syncA = createSync({ local: a, storage, key, snapshotAfterBytes: 1, onProgress: ({ phase }) => phases.push(phase) }).syncNow;
  // Sync turned on: everything packed and sent, the snapshot left for later.
  const first = await syncA();
  assert.equal(first.snapshotMade, false);
  assert.deepEqual(phases, ['pack', 'upload']);
  phases.length = 0;
  assert.equal((await syncA()).snapshotMade, true);
  // Then the batch the snapshot covers deleted.
  assert.deepEqual(phases, ['pack', 'upload', 'tidy']);
  // A new device joins from the snapshot: opened and saved, never combined.
  const c = memoryDevice();
  const told = [];
  const joined = await createSync({ local: c, storage, key, onProgress: (progress) => told.push(progress) }).syncNow();
  assert.equal(joined.snapshotTakenIn, true);
  assert.deepEqual([...new Set(told.map((progress) => progress.phase))], ['open', 'save']);
  assert.equal(told.at(-1).done, told.at(-1).total);
  assert.deepEqual(learnersData(c.data()), learnersData(a.data()));
});

test('many batches: the words read once, and again only after the learner changed something', async () => {
  const { a, syncA, syncOf } = setUp();
  await syncA();
  const c = memoryDevice();
  const syncC = syncOf(c);
  await syncC();
  // Three changes to one word from A, then C takes them in one sync.
  for (const day of [20, 21, 22]) {
    a.save('words', [word('茶', 'cha2', { day, definition: `tea ${day}` })]);
    await syncA();
  }
  let reads = 0;
  const readShared = c.readShared;
  c.readShared = () => {
    reads++;
    return readShared();
  };
  assert.equal((await syncC()).takenIn, 3);
  assert.equal(reads, 1);
  assert.equal(c.data().words.find((w) => w.id === '茶|cha2').definition, 'tea 22');
  // Again, the learner changing the word on C after the first batch is
  // saved: read afresh, so the newer change stays.
  for (const day of [23, 24, 25]) {
    a.save('words', [word('茶', 'cha2', { day, definition: `tea ${day}` })]);
    await syncA();
  }
  reads = 0;
  const saveTakenIn = c.saveTakenIn;
  let saves = 0;
  c.saveTakenIn = async (...args) => {
    await saveTakenIn(...args);
    if (++saves === 1) {
      c.save('words', [word('茶', 'cha2', { day: 30, definition: 'tea here' })]);
    }
  };
  assert.equal((await syncC()).takenIn, 3);
  assert.equal(reads, 2);
  assert.equal(c.data().words.find((w) => w.id === '茶|cha2').definition, 'tea here');
});

test('after a whole history, the batches newer than its snapshot are told too, and only then', async () => {
  const { mine } = twoDevices();
  const storage = memoryStorage();
  const a = memoryDevice(mine, { before: true });
  await createSync({ local: a, storage, key }).syncNow();
  assert.equal((await createSync({ local: a, storage, key, snapshotAfterBytes: 1 }).syncNow()).snapshotMade, true);
  const syncA = createSync({ local: a, storage, key }).syncNow;
  a.save('words', [word('茶', 'cha2', { day: 20 })]);
  await syncA();
  a.save('words', [word('水', 'shui3', { day: 21 })]);
  await syncA();
  // A new device: the snapshot, then A's two batches since, counted, so
  // that the line doesn't stay on the last record saved.
  const c = memoryDevice();
  const told = [];
  const syncC = createSync({ local: c, storage, key, onProgress: (progress) => told.push(progress) }).syncNow;
  assert.equal((await syncC()).takenIn, 2);
  assert.deepEqual([...new Set(told.map((progress) => progress.phase))], ['open', 'save', 'batches']);
  assert.deepEqual(
    told.filter((progress) => progress.phase === 'batches'),
    [{ phase: 'batches', done: 0, total: 2 }, { phase: 'batches', done: 1, total: 2 }],
  );
  assert.deepEqual(learnersData(c.data()), learnersData(a.data()));
  // An everyday sync after: a batch taken in without a line.
  told.length = 0;
  a.save('words', [word('火', 'huo3', { day: 22 })]);
  await syncA();
  assert.equal((await syncC()).takenIn, 1);
  assert.deepEqual(told, []);
});

// Found by the random histories (randomSync.test.js), 2026-12-26.
test('a batch that arrived though the reply was lost, then packed into a snapshot: its number is not used again', async () => {
  const { mine, theirs } = twoDevices();
  const storage = memoryStorage();
  const a = memoryDevice(mine);
  const b = memoryDevice(theirs);
  let replyLost = true;
  const losing = {
    ...storage,
    async save(name, bytes) {
      await storage.save(name, bytes);
      if (replyLost) {
        throw Object.assign(new Error('no connection'), { reason: 'offline' });
      }
    },
  };
  const syncA = createSync({ local: a, storage: losing, key }).syncNow;
  const syncB = createSync({ local: b, storage, key, snapshotAfterBatches: 1 }).syncNow;
  await assert.rejects(syncA(), { reason: 'offline' });
  replyLost = false;
  // B takes A's batch in and packs it into a snapshot, which deletes it.
  assert.ok((await syncB()).snapshotMade);
  assert.equal(names(storage, 'batch-').length, 0);

  const tea = word('茶', 'cha2', { day: 20 });
  a.save('words', [tea]);
  await syncA();
  await syncB();
  assert.ok(b.data().words.some((entry) => entry.id === tea.id));
});

test('a device with no words left takes in a snapshot without undoing its own changes', async () => {
  const storage = memoryStorage();
  const tea = word('茶', 'cha2', { day: 1 });
  const deck = { id: 'chinese', name: 'Old', parentId: null, order: 0, changedAt: START + DAY };
  const a = memoryDevice({ words: [tea], decks: [deck] });
  const b = memoryDevice({ decks: [{ ...deck, name: 'New', changedAt: START + 5 * DAY }], removed: [{ id: tea.id, removedAt: START + 5 * DAY }] });
  const syncA = createSync({ local: a, storage, key, snapshotAfterBatches: 0 }).syncNow;
  const syncB = createSync({ local: b, storage, key }).syncNow;
  assert.ok((await syncA()).snapshotMade);
  assert.ok((await syncB()).snapshotTakenIn);
  assert.deepEqual(b.data().words, []);
  assert.equal(b.data().decks[0].name, 'New');
  await syncA();
  assert.deepEqual(learnersData(a.data()), learnersData(b.data()));
});

// A new device makes the starter deck by itself, with the time of that
// moment: later than any change to it on the device joined.
test('a new device joining takes the starter deck as renamed on the first device', async () => {
  const storage = memoryStorage();
  const renamed = { ...DEFAULT_DECK, name: 'My words', changedAt: START + DAY };
  const a = memoryDevice({ words: [word('茶', 'cha2', { day: 1 })], decks: [renamed] });
  const b = memoryDevice({ decks: [{ ...DEFAULT_DECK, changedAt: START + 5 * DAY }] });
  const syncB = createSync({ local: b, storage, key }).syncNow;
  await createSync({ local: a, storage, key, snapshotAfterBatches: 0 }).syncNow();
  assert.ok((await syncB()).snapshotTakenIn);
  assert.equal(b.data().decks[0].name, 'My words');
});

test('a new word under the ID another had before it was corrected reaches the other device', async () => {
  const storage = memoryStorage();
  const right = word('行', 'hang2', { day: 3, formerIds: ['行|xing2'] });
  const a = memoryDevice({ words: [right] });
  const b = memoryDevice();
  const syncA = createSync({ local: a, storage, key }).syncNow;
  const syncB = createSync({ local: b, storage, key }).syncNow;
  await syncA();
  await syncB();
  a.save('words', [word('行', 'xing2', { day: 6 })]);
  await syncA();
  await syncB();
  assert.deepEqual(b.data().words.map((entry) => entry.id).sort(), ['行|hang2', '行|xing2']);
});
