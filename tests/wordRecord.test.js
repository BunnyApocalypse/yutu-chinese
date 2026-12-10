// Tests for src/wordRecord.js: every field a word record can have, declared
// once, and what editing, comparing and combining devices do with each.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WORD_FIELDS,
  undeclaredFields,
  keptOnEdit,
  withoutBookkeeping,
  changedFields,
  combineVersions,
} from '../src/wordRecord.js';
import { checkWord, newWordRecords, withFormerId } from '../src/words.js';
import { sentenceRecord } from '../src/sentences.js';
import { radicalRecord } from '../src/radicals.js';
import { withStartedOver, markedKnown } from '../src/cardManager.js';
import { withSuspended } from '../src/leeches.js';
import { createStudyLog } from '../src/studyLog.js';
import { withOwnTip } from '../src/ownTips.js';

const NOW = Date.UTC(2026, 11, 2, 12);

// A word with every field a word can have.
const FULL_WORD = {
  id: '學習|xue2xi2',
  traditional: '學習',
  simplified: '学习',
  pinyin: 'xue2xi2',
  pinyinTaiwan: 'xue2xi2',
  pinyinAlso: 'xue2xi5',
  cardScript: 'traditional',
  definition: 'to study',
  decks: ['hsk1'],
  order: 4,
  addedAt: 100,
  learnedAt: 200,
  learnDuration: 3000,
  formsLearnedAt: 300,
  startedOverAt: { writing: 400 },
  suspended: ['tone'],
  importedAt: 150,
  ownTip: 'Practice what you study.',
  formerIds: ['學習|xue2xi1'],
  changedAt: 500,
};

test('every field has a role, and every kept field a rule for combining devices', () => {
  const rules = ['withRecord', 'earliest', 'latestPerKind', 'allFormerIds'];
  for (const [name, field] of Object.entries(WORD_FIELDS)) {
    assert.ok(['form', 'kept', 'bookkeeping'].includes(field.role), name);
    if (field.role === 'kept') {
      const { combine } = field;
      assert.ok(rules.includes(combine) || (combine && WORD_FIELDS[combine.follows]), name);
    } else {
      assert.equal(field.combine, undefined, name);
    }
  }
});

test('the words the app makes and changes carry only declared fields', () => {
  const checked = checkWord({
    traditional: '學習',
    simplified: '学习',
    pinyin: 'xue2xi2',
    definition: 'to study',
    pinyinTaiwan: 'xue2xi2',
    pinyinAlso: 'xue2xi5',
    cardScript: 'traditional',
  });
  assert.equal(checked.problem, undefined);
  const radical = radicalRecord({ traditional: '氵', simplified: '氵', meaning: 'water' });
  const {
    toAdd: [word, addedRadical],
  } = newWordRecords([checked.word, radical], [], NOW);
  const sentence = sentenceRecord(
    {
      traditional: '我在學習。',
      simplified: '我在学习。',
      pinyin: '',
      definition: 'I am studying.',
      cloze: { traditional: '學習', simplified: '学习' },
    },
    5,
    'hsk1',
    NOW,
  );
  const known = markedKnown(word, [], ['meaning', 'pinyin', 'tone', 'writing'], 'traditional', NOW, () => 'x');
  const formsKnown = markedKnown(word, [], ['writing'], 'traditional', NOW, () => 'y', { mark: 'formsLearnedAt' });
  const made = [
    word,
    addedRadical,
    sentence,
    known.word,
    formsKnown.word,
    withStartedOver(word, 'writing', NOW),
    withSuspended(word, 'tone'),
    withFormerId({ ...word, id: '學習|xue2xi5' }, word),
    { ...word, importedAt: NOW },
    withOwnTip(word, 'My own way'),
  ];
  for (const record of made) {
    assert.deepEqual(undeclaredFields(record), [], record.id);
  }
});

test('a lesson finished in Learn gives the word declared fields only', async () => {
  const log = createStudyLog({
    store: { saveWord: async (record) => ({ ...record, changedAt: NOW }) },
    catalog: null,
    getSettings: () => ({}),
    newId: () => 'x',
    now: () => NOW,
  });
  const learned = await log.learned({ id: '你|ni3', traditional: '你', simplified: '你', pinyin: 'ni3' }, 2500);
  assert.equal(learned.learnDuration, 2500);
  assert.deepEqual(undeclaredFields(learned), []);
});

test('a field nobody declared is noticed', () => {
  assert.deepEqual(undeclaredFields({ ...FULL_WORD, tamedAt: 1 }), ['tamedAt']);
});

test('editing carries over the study state and history, and nothing of the form', () => {
  assert.deepEqual(keptOnEdit(FULL_WORD), {
    order: 4,
    addedAt: 100,
    learnedAt: 200,
    learnDuration: 3000,
    formsLearnedAt: 300,
    startedOverAt: { writing: 400 },
    suspended: ['tone'],
    importedAt: 150,
    ownTip: 'Practice what you study.',
    formerIds: ['學習|xue2xi1'],
  });
  // A sentence keeps its kind; fields a word does not have stay away.
  assert.deepEqual(keptOnEdit({ id: 'a|sentence', kind: 'sentence', order: 1, addedAt: 2, changedAt: 3 }), {
    kind: 'sentence',
    order: 1,
    addedAt: 2,
  });
});

test('withoutBookkeeping leaves out only when the record was saved', () => {
  const { changedAt, ...rest } = FULL_WORD;
  assert.deepEqual(withoutBookkeeping(FULL_WORD), rest);
  assert.equal(FULL_WORD.changedAt, 500, 'the record itself is not changed');
});

test('changedFields names what differs, apart from when it was saved', () => {
  assert.deepEqual(changedFields(FULL_WORD, { ...FULL_WORD, changedAt: 900 }), []);
  assert.deepEqual(changedFields(FULL_WORD, { ...FULL_WORD, definition: 'to learn', changedAt: 900 }), ['definition']);
  // Lists and objects are compared by what they hold.
  assert.deepEqual(changedFields(FULL_WORD, { ...FULL_WORD, decks: ['hsk1'], startedOverAt: { writing: 400 } }), []);
  assert.deepEqual(changedFields(FULL_WORD, { ...FULL_WORD, decks: ['hsk1', 'mine'] }), ['decks']);
  // A field taken away counts, and so does a word removed.
  const { suspended, ...resumed } = FULL_WORD;
  assert.deepEqual(changedFields(FULL_WORD, resumed), ['suspended']);
  assert.ok(changedFields(FULL_WORD, null).includes('definition'));
});

test('combining versions follows each field rule, whichever record is kept', () => {
  const kept = { id: 'w|a', definition: 'kept one', learnedAt: 50, learnDuration: 9, suspended: ['tone'] };
  const other = {
    id: 'w|a',
    definition: 'other one',
    learnedAt: 20,
    formsLearnedAt: 70,
    startedOverAt: { writing: 5, tone: 9 },
    suspended: ['writing'],
    formerIds: ['w|b', 'w|a'],
    importedAt: 1,
  };
  const older = { id: 'w|b', learnedAt: 30, learnDuration: 4, formsLearnedAt: 60, startedOverAt: { writing: 8 } };
  assert.deepEqual(combineVersions(kept, [kept, other, older]), {
    id: 'w|a',
    // Form fields and withRecord fields: as in the record kept.
    definition: 'kept one',
    suspended: ['tone'],
    // The earliest learnedAt (20) has no duration, so none is kept.
    learnedAt: 20,
    formsLearnedAt: 60,
    startedOverAt: { writing: 8, tone: 9 },
    // Without the word's own ID.
    formerIds: ['w|b'],
  });
});

test('the duration comes with the earliest learnedAt, the first version winning a tie', () => {
  const mine = { id: 'w|a', learnedAt: 10, learnDuration: 1 };
  const theirs = { id: 'w|a', learnedAt: 10, learnDuration: 2 };
  assert.equal(combineVersions(theirs, [mine, theirs]).learnDuration, 1);
  // A version that was never learned changes nothing.
  assert.deepEqual(combineVersions({ id: 'w|a', learnDuration: 5 }, [{ id: 'w|a', learnDuration: 5 }]), {
    id: 'w|a',
    learnDuration: 5,
  });
});
