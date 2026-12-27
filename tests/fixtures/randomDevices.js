// Random histories on several devices that sync, for randomSync.test.js:
// each device adds, corrects, removes and studies words, changes decks and
// settings, and syncs now and then, sometimes losing the connection halfway.
// Everything is worked out from a seed, so the same seed gives the same
// history again.
//
// What an answer saves is the app's own (studyLog.js), and so is the syncing
// (sync.js). Only the database is a stand-in (devices.js), and the few lines
// of db.js it needs are repeated in `actions` below.

import fs from 'node:fs';
import { createStudyLog } from '../../src/studyLog.js';
import { createCardCatalog } from '../../src/cardCatalog.js';
import { CARD_TYPES, allCardIds, cardIdFor } from '../../src/session.js';
import { countedFrom } from '../../src/cardManager.js';
import { withFormerId } from '../../src/words.js';
import { withoutBookkeeping } from '../../src/wordRecord.js';
import { gradeOptions, replay } from '../../src/scheduler.js';
import { createSync } from '../../src/sync.js';
import { START, DAY, learnersData, memoryDevice, memoryStorage } from './devices.js';

const toneTable = JSON.parse(fs.readFileSync('data/cedict/tones.json', 'utf8'));

// Few words, each with several readings, so that the devices often meet over
// the same one, and a word is often corrected into another's ID.
// (Some readings are made up.)
const READINGS = { 行: ['xing2', 'hang2', 'xing4', 'hang4', 'heng2'], 長: ['chang2', 'zhang3', 'zhang4'], 愛: ['ai4'] };
const DECKS = ['deck-a', 'deck-b'];
const TYPES = ['meaning', 'writing'];

// A stand-in for Math.random() that gives the same numbers on every run
// (the "mulberry32" recipe).
export function makeRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// Runs one history.
//
// seed:    which one
// key:     the encryption key (keysFor in syncCode.js)
// clock:   { now }, the time the history has reached; the test makes
//          Date.now() give it
// skew:    true for devices whose clocks are up to two hours apart
// tangled: true to let one word be corrected on two devices, or to a reading
//          that another device has as a word of its own, be removed on one
//          and corrected on another, or be added again after either. The devices don't always agree on
//          those (docs/merging.md, "Limits").
// leaveOut: the numbers of steps to leave out (shortest, below)
//
// Returns { devices, saved, steps, done }: the devices ({ name, local,
// syncNow }), what they saved (below), what was done, as lines of text, and
// the numbers of the steps that did something.
export async function runHistory({ seed, key, clock, skew = false, actionCount = 40, leaveOut = new Set(), tangled = false }) {
  let random = makeRandom(seed);
  const below = (count) => Math.floor(random() * count);
  const pick = (list) => list[below(list.length)];
  const steps = [];
  const storage = memoryStorage();
  // Every review ever saved, by ID, with its latest correction; every ID
  // a word was saved under.
  const saved = { reviews: new Map(), wordIds: new Set() };
  // Which device corrected a word from or to an ID; the IDs ever removed.
  const corrected = new Map();
  const removed = new Set();

  // A connection that can be lost after a number of calls. One lost while
  // saving may or may not have got the file there.
  let callsLeft = Infinity;
  const connection = Object.fromEntries(
    ['list', 'read', 'save', 'remove'].map((name) => [
      name,
      async (...given) => {
        const lost = () => Object.assign(new Error('no connection'), { reason: 'offline' });
        if (callsLeft <= 0) {
          throw lost();
        }
        callsLeft--;
        const result = await storage[name](...given);
        if (process.env.TRACE) steps.push(`      ${name} ${given[0] ?? ''}`);
        if (callsLeft === 0 && name === 'save') {
          throw lost();
        }
        return result;
      },
    ]),
  );

  const started = START + 100 * DAY;
  clock.now = started;

  async function makeDevice(name) {
    const local = memoryDevice();
    const offset = skew ? Math.round((random() - 0.5) * 2 * 60 * 60 * 1000) : 0;
    const now = () => clock.now + offset;
    const settings = { script: 'traditional', enabledTypes: [...CARD_TYPES], leechAction: 'suspend', leechLapses: 2, pronunciation: 'mainlandOnly', otherScript: 'off', otherScriptTypes: [], sentenceReading: true, sentenceWriting: 'word' };
    const catalog = createCardCatalog({ getSettings: () => settings, loadToneTable: async () => toneTable });
    await catalog.load();
    const stamped = (record) => ({ ...record, changedAt: now() });
    const noteReview = (review) => {
      const known = saved.reviews.get(review.id);
      if (!known || (review.correctedAt ?? 0) > (known.correctedAt ?? 0)) {
        saved.reviews.set(review.id, review);
      }
    };
    const saveWord = (word) => {
      const record = stamped(word);
      saved.wordIds.add(record.id);
      local.save('words', [record]);
      return record;
    };
    // As db.js does each of these.
    const store = {
      async saveReview(card, review, onStored = () => null) {
        const saved = onStored(local.data().cards.find((each) => each.id === card.id)) ?? { card, review };
        noteReview(saved.review);
        local.change({ put: { cards: [saved.card], reviews: [saved.review] } }, [['reviews', review.id]]);
        return saved;
      },
      async saveKnown(entries) {
        return entries.map(({ word, cards, reviews }) => {
          reviews.forEach(noteReview);
          local.change({ put: { cards, reviews } }, reviews.map((review) => ['reviews', review.id]));
          return saveWord(word);
        });
      },
      async saveWord(word) {
        return saveWord(word);
      },
      async startCardsOver(word, ids) {
        local.change({ remove: { cards: ids } }, []);
        return saveWord(word);
      },
    };
    let reviewCount = 0;
    const log = createStudyLog({ store, catalog, getSettings: () => settings, newId: () => `${name}${++reviewCount}`, now });
    const sync = createSync({ local, storage: connection, key, snapshotAfterBatches: 4 });
    return { name, local, now, log, store, saveWord, stamped, syncNow: sync.syncNow, lastAnswer: null };
  }

  const devices = [];
  for (const name of random() < 0.6 ? ['A', 'B'] : ['A', 'B', 'C']) {
    devices.push(await makeDevice(name));
  }

  // Each returns what it did as text, or null where it could do nothing.
  const actions = {
    add({ local, saveWord }) {
      const traditional = pick(Object.keys(READINGS));
      const pinyin = pick(READINGS[traditional]);
      const id = `${traditional}|${pinyin}`;
      const usedBefore = corrected.has(id) || removed.has(id);
      if (local.data().words.some((word) => word.id === id) || (usedBefore && !tangled)) {
        return null;
      }
      saveWord({ id, traditional, simplified: traditional, pinyin, definition: `m${below(100)}`, order: below(10), decks: [pick(DECKS)] });
      return `add ${id}`;
    },
    edit({ local, saveWord }) {
      const word = pick(local.data().words);
      if (!word) {
        return null;
      }
      saveWord({ ...withoutBookkeeping(word), definition: `m${below(100)}` });
      return `edit ${word.id}`;
    },
    rename(device) {
      const { local, stamped } = device;
      const word = pick(local.data().words);
      const pinyin = word && pick(READINGS[word.traditional]);
      const id = word && `${word.traditional}|${pinyin}`;
      if (!word || local.data().words.some((other) => other.id === id)) {
        return null;
      }
      // To a reading nobody has had, or back to one of its own; not a word
      // another device has corrected, nor one that was ever removed.
      const correctedElsewhere = corrected.has(word.id) && corrected.get(word.id) !== device.name;
      const taken = saved.wordIds.has(id) && !word.formerIds?.includes(id);
      if (!tangled && (taken || correctedElsewhere || removed.has(word.id))) {
        return null;
      }
      corrected.set(word.id, device.name).set(id, device.name);
      const record = stamped(withFormerId({ ...withoutBookkeeping(word), id, pinyin }, word));
      const { cards, reviews } = local.data();
      const mine = cards.filter((card) => card.wordId === word.id);
      const moved = (cardId) => id + cardId.slice(word.id.length);
      saved.wordIds.add(id);
      local.change(
        {
          remove: { words: [word.id], cards: mine.map((card) => card.id) },
          put: {
            words: [record],
            cards: mine.map((card) => ({ ...card, id: moved(card.id), wordId: id })),
            reviews: reviews
              .filter((review) => review.wordId === word.id)
              .map((review) => ({ ...review, cardId: moved(review.cardId), wordId: id })),
          },
        },
        [['words', id]],
      );
      device.lastAnswer = null;
      return `rename ${word.id} to ${id}`;
    },
    remove(device) {
      const { local, now } = device;
      const word = pick(local.data().words);
      const correctedElsewhere = word && corrected.has(word.id) && corrected.get(word.id) !== device.name;
      if (!word || (correctedElsewhere && !tangled)) {
        return null;
      }
      const others = new Set(local.data().words.map((other) => other.id));
      const ids = [word.id, ...(word.formerIds ?? []).filter((id) => !others.has(id))];
      local.change(
        { remove: { words: [word.id], cards: allCardIds(word) }, put: { removed: ids.map((id) => ({ id, removedAt: now() })) } },
        ids.map((id) => ['removed', id]),
      );
      ids.forEach((id) => removed.add(id));
      device.lastAnswer = null;
      return `remove ${word.id}`;
    },
    async grade(device) {
      const { local, now, log } = device;
      const word = pick(local.data().words);
      if (!word) {
        return null;
      }
      const type = pick(TYPES);
      const cardBefore = local.data().cards.find((card) => card.id === cardIdFor(word, type, 'traditional')) ?? null;
      const grade = 1 + below(4);
      const time = now();
      const outcome = gradeOptions(cardBefore && cardBefore.fsrsState, new Date(time))[grade];
      const { card, review } = await log.record({ word, type, card: cardBefore, grade, outcome, suggestedGrade: null, time, duration: null });
      device.lastAnswer = { type, cardBefore, card, review };
      return `grade ${card.id} ${grade} (${review.id})`;
    },
    async correct(device) {
      const entry = device.lastAnswer;
      if (!entry) {
        return null;
      }
      const grade = 1 + below(4);
      const { card, review } = await device.log.correct(entry, grade);
      device.lastAnswer = { ...entry, card, review };
      return `correct ${review.id} to ${grade}`;
    },
    async known(device) {
      const word = pick(device.local.data().words);
      if (!word) {
        return null;
      }
      await device.log.saveKnown(device.log.known(word, device.local.data().cards));
      return `known ${word.id}`;
    },
    async learned(device) {
      const word = pick(device.local.data().words.filter((entry) => entry.learnedAt === undefined));
      if (!word) {
        return null;
      }
      await device.log.learned(withoutBookkeeping(word), 1000 + below(1000));
      return `learned ${word.id}`;
    },
    async startOver(device) {
      const word = pick(device.local.data().words);
      if (!word) {
        return null;
      }
      const type = pick(TYPES);
      await device.log.startOver(word, type);
      device.lastAnswer = null;
      return `start over ${word.id} ${type}`;
    },
    deck({ local, stamped }) {
      const id = pick(DECKS);
      local.save('decks', [stamped({ id, name: `d${below(100)}`, parentId: null, order: 0 })]);
      return `save ${id}`;
    },
    removeDeck({ local, now }) {
      const deck = pick(local.data().decks);
      if (!deck) {
        return null;
      }
      local.change({ remove: { decks: [deck.id] }, put: { removed: [{ id: deck.id, kind: 'deck', removedAt: now() }] } }, [['removed', deck.id]]);
      return `remove ${deck.id}`;
    },
    setting({ local, stamped }) {
      const key = pick(['theme', 'newWordsPerDay']);
      local.save('settings', [stamped({ key, value: below(100) })]);
      return `setting ${key}`;
    },
    async sync(device) {
      const sendOnly = random() < 0.2;
      callsLeft = random() < 0.25 ? below(6) : Infinity;
      try {
        await device.syncNow({ sendOnly });
        return sendOnly ? 'send' : 'sync';
      } catch (error) {
        if (error.reason !== 'offline') {
          throw error;
        }
        return 'sync, connection lost';
      } finally {
        callsLeft = Infinity;
        // Looking back is for the sitting; cards may have changed since.
        device.lastAnswer = null;
      }
    },
  };
  const often = ['add', 'add', 'grade', 'grade', 'grade', 'grade', 'correct', 'rename', 'rename', 'sync', 'sync', 'sync', 'sync'];
  const names = [...Object.keys(actions), ...often];

  const done = [];
  for (let count = 0; count < actionCount; count++) {
    // Each step has random numbers of its own, so that leaving one out
    // changes nothing in the others.
    random = makeRandom(seed * 1000 + count);
    // Mostly minutes apart, sometimes days.
    clock.now += random() < 0.7 ? 1000 + below(20 * 60 * 1000) : below(6 * DAY);
    const device = pick(devices);
    const action = pick(names);
    const said = leaveOut.has(count) ? null : await actions[action](device);
    if (said) {
      done.push(count);
      steps.push(`${device.name} day ${((clock.now - started) / DAY).toFixed(2)}: ${said}`);
    }
  }
  return { devices, saved, steps, done, makeDevice };
}

// Of a history that fails, the steps that matter: each is left out in turn,
// and stays out if the history still fails without it.
//
// fails: (leaveOut) → a promise for whether it does
// done:  the numbers of its steps
export async function shortest(fails, done) {
  let leaveOut = new Set();
  for (let shorter = true; shorter; ) {
    shorter = false;
    for (const step of done) {
      const without = new Set([...leaveOut, step]);
      if (!leaveOut.has(step) && (await fails(without))) {
        leaveOut = without;
        shorter = true;
      }
    }
  }
  return leaveOut;
}

// A device's data, to compare with another's. Left out, as the devices may
// differ in it (docs/merging.md, "Limits"): the order of `formerIds`, which
// means nothing; when a corrected word was last saved; and of a word once
// removed, the ID its reviews are filed under and, if it was then saved again
// elsewhere, its study state.
export function comparable(device) {
  const data = learnersData(device.local.data());
  const here = new Set(data.words.map((word) => word.id));
  const removed = new Set(data.removed.map((mark) => mark.id));
  const words = data.words.map((stored) => {
    const word = { ...stored, ...(stored.formerIds && { formerIds: [...stored.formerIds].sort() }) };
    if (word.formerIds) {
      delete word.changedAt;
    }
    if (removed.has(word.id)) {
      for (const name of ['learnedAt', 'learnDuration', 'formsLearnedAt', 'startedOverAt']) {
        delete word[name];
      }
    }
    return word;
  });
  const reviews = data.reviews.map((review) => (here.has(review.wordId) && !removed.has(review.wordId) ? review : { ...review, wordId: null, cardId: null }));
  return { ...data, words, reviews };
}

// Syncs every device in turn until a whole round changes and sends nothing.
// Returns how many rounds it took.
export async function settle(devices, clock, most = 8) {
  for (let round = 1; round <= most; round++) {
    let quiet = true;
    for (const device of devices) {
      clock.now += 60 * 1000;
      const { sent, changed, problems } = await device.syncNow();
      if (problems.length > 0) {
        throw new Error(`${device.name} has a problem syncing: ${JSON.stringify(problems)}`);
      }
      quiet &&= sent === null && !changed;
    }
    if (quiet) {
      return round;
    }
  }
  throw new Error(`the devices still had something to send or take in after ${most} rounds`);
}

// The cards a device should have, worked out from its reviews from the
// beginning, by the rules in docs/merging.md: those made after the word was
// last removed and the kind of card last started over. Written apart from
// merge.js on purpose. Returns { cardId: { due, fsrsState } }.
export function cardsFromReviews({ words, reviews, removed }) {
  const expected = {};
  for (const word of words) {
    const removedAt = removed.find((mark) => mark.id === word.id)?.removedAt ?? -1;
    for (const type of CARD_TYPES) {
      const counted = reviews.filter(
        (review) => review.wordId === word.id && review.type === type && review.time > Math.max(removedAt, countedFrom(word, type)),
      );
      if (counted.length > 0) {
        expected[cardIdFor(word, type, 'traditional')] = replay(counted);
      }
    }
  }
  return expected;
}
