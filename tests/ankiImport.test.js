// Tests for bringing a deck over from Anki (src/ankiFile.js, src/ankiImport.js),
// on small files made by Anki itself (tests/fixtures/anki/, see its README):
// the same collection exported in each format a learner may bring.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import initSqlJs from 'sql.js';

import { openAnkiFile, readCollection } from '../src/ankiFile.js';
import { undeclaredFields } from '../src/wordRecord.js';
import {
  cleanField,
  fieldsInTemplate,
  describeCollection,
  defaultChoices,
  guessRoles,
  guessSpareMeaning,
  isSentenceDeck,
  meaningsIn,
  layoutLines,
  fieldText,
  itemFromNote,
  isRadicalDeck,
  wordFromNote,
  planAnkiImport,
  countOtherMeanings,
} from '../src/ankiImport.js';
import { readDictionary } from '../src/dictionary.js';
import { isSyllables } from '../src/pinyinSyllables.js';
import { replay, gradeOptions, GOOD } from '../src/scheduler.js';
import { planSession } from '../src/session.js';

const SQL = await initSqlJs();

async function collectionOf(name) {
  const db = await openAnkiFile(new Uint8Array(fs.readFileSync(`tests/fixtures/anki/${name}`)), SQL);
  const collection = readCollection(db);
  db.close();
  return collection;
}

// The collection's creation time (CRT in make-fixtures.py): a review card's
// due day counts from it.
const CRT = 1767240000;
const dueDay = (day) => (CRT + day * 86400) * 1000;

const DICTIONARY = readDictionary(
  [
    '你好\t\tni3hao3\thello/hi',
    '學校\t学校\txue2xiao4\tschool/CL:所[suo3]',
    '謝謝\t谢谢\txie4xie5\tto thank/thanks',
    '中國\t中国\tZhong1guo2\tChina',
    '老師\t老师\tlao3shi1\tteacher',
    '朋友\t\tpeng2you5\tfriend',
    '行\t\thang2\trow/line',
    '行\t\txing2\tto walk/to go/OK',
  ].join('\n'),
);

const NOW = Date.parse('2026-10-19T12:00:00Z');

function contextWith(changes = {}) {
  let made = 0;
  return {
    dictionary: DICTIONARY,
    likeliestEntry: (entries) => entries[0],
    meaningDetail: 'first',
    words: [],
    decks: [],
    cards: new Map(),
    settings: { script: 'traditional' },
    now: NOW,
    randomId: () => `deck-${++made}`,
    ...changes,
  };
}

test('every format Anki exports reads to the same collection', async () => {
  const fresh = await collectionOf('new.apkg');
  for (const name of ['legacy.apkg', 'whole.colpkg', 'shared.apkg']) {
    const other = await collectionOf(name);
    assert.equal(other.createdAt, CRT, name);
    assert.deepEqual(
      other.notes.map((note) => note.fields).sort(),
      fresh.notes.map((note) => note.fields).sort(),
      name,
    );
    assert.deepEqual(other.decks.map((deck) => deck.name).sort(), fresh.decks.map((deck) => deck.name).sort(), name);
    assert.equal(other.cards.length, fresh.cards.length, name);
    // A shared deck comes without its reviews.
    assert.equal(other.reviews.length, name === 'shared.apkg' ? 0 : fresh.reviews.length, name);
  }
  assert.equal(fresh.reviews.length, 16);
  const chinese = fresh.noteTypes.find((noteType) => noteType.name === 'Chinese (Yutu test)');
  assert.deepEqual(chinese.fields, ['Hanzi', 'Pinyin', 'Meaning', 'Audio']);
  assert.deepEqual(
    chinese.templates.map((template) => [template.name, template.front]),
    [
      ['Recognition', '{{Hanzi}}'],
      ['Recall', '{{Meaning}}'],
      ['Listening', '{{Audio}}'],
    ],
  );
});

test("a field is read without Anki's markup", () => {
  assert.equal(cleanField('<b>谢谢</b>'), '谢谢');
  assert.equal(cleanField('lǎoshī<br>teacher'), 'lǎoshī\nteacher');
  assert.equal(cleanField('<div>to&nbsp;eat</div><div>food &amp; drink</div>'), 'to eat\nfood & drink');
  assert.equal(cleanField('[sound:nihao.mp3]'), '');
  assert.equal(cleanField('&#20320;&#x597D;'), '你好');
});

test('a field with its accents stored apart reads as the usual letters', () => {
  // "ài" as some shared decks store it: a, then a separate grave accent.
  const apart = 'a\u0300i';
  assert.notEqual(apart, 'ài');
  assert.equal(cleanField(apart), 'ài');
  assert.equal(cleanField('l&#x01ce;oshi&#x0304;'), 'lǎoshī');
  const word = wordFromNote({ characters: '学校', pinyin: cleanField('xue\u0301xia\u0300o'), meaning: '' }, contextWith());
  assert.equal(word.word.pinyin, 'xue2xiao4');
  assert.equal(word.word.definition, 'school');
});

test('the fields a template shows are found by name', () => {
  assert.deepEqual(fieldsInTemplate('{{FrontSide}}<hr id=answer>{{Pinyin}}<br>{{type:Meaning}}'), {
    fields: ['Pinyin', 'Meaning'],
    cloze: false,
  });
  assert.deepEqual(fieldsInTemplate('{{#Add Reverse}}{{Back}}{{/Add Reverse}}'), { fields: ['Back'], cloze: false });
  assert.equal(fieldsInTemplate('{{cloze:Text}}').cloze, true);
});

test("each field's role and each template's cards are guessed", async () => {
  const description = describeCollection(await collectionOf('new.apkg'));
  const chinese = description.noteTypes.find((noteType) => noteType.name === 'Chinese (Yutu test)');
  assert.deepEqual(chinese.roles, { characters: 0, pinyin: 1, meaning: 2 });
  const byName = Object.fromEntries(chinese.templates.map((template) => [template.name, template]));
  assert.deepEqual(byName.Recognition.types, ['meaning', 'pinyin', 'tone']);
  // Meaning to characters could be writing, but is left to the learner.
  assert.deepEqual(byName.Recall.types, []);
  assert.equal(byName.Recall.couldBeWriting, true);
  assert.deepEqual(byName.Listening.types, []);
  // Basic: the back has the pinyin, then the meaning.
  const basic = description.noteTypes.find((noteType) => noteType.name === 'Basic');
  assert.deepEqual(basic.roles, { characters: 0, pinyin: null, meaning: 1 });
  assert.deepEqual(basic.templates[0].types, ['meaning', 'pinyin', 'tone']);
  assert.deepEqual(
    description.decks.map((deck) => [deck.name, deck.cardCount]),
    [
      ['Chinese', 1],
      // A template makes a card only where its front's field is filled in:
      // only 你好 in HSK 1 has a sound, so a Listening card.
      ['Chinese::Extra', 4],
      ['Chinese::HSK 1', 11],
    ],
  );
});

test('only syllables of Mandarin make pinyin', () => {
  for (const letters of ['nihao', 'xian', 'yidianr', 'lve', 'nv', 'zhuang', 'er', 'r']) {
    assert.equal(isSyllables(letters), true, letters);
  }
  for (const letters of ['hsk', 'top', 'nhat', 'hello', 'bv', '']) {
    assert.equal(isSyllables(letters), false, letters);
  }
  // A deck's level and frequency fields ("HSK 1", "Top 500") are not taken
  // for pinyin; the reading is the meaning's first line, as in Basic.
  const noteType = { fields: ['Hanzi', 'Level', 'Back'] };
  const notes = [
    ['你好', 'HSK 1', 'nǐhǎo<br>hello'],
    ['老师', 'HSK 1', 'lǎoshī<br>teacher'],
    ['学校', 'Top 500', 'xuéxiào<br>school'],
  ].map((fields) => ({ fields }));
  assert.deepEqual(guessRoles(noteType, notes), { characters: 0, pinyin: null, meaning: 2 });
});

test('a field filled in every note wins over one filled in a few', () => {
  // As in a shared deck of radicals: Simplified is filled only where the
  // radical has a simplified form; Radical always. And as in a deck of
  // characters: Examples Pinyin is often empty, Pinyin never.
  const noteType = { fields: ['Radical', 'Simplified', 'Examples Pinyin', 'Pinyin', 'Meaning'] };
  const notes = [
    ['一', '', '', 'yī', 'one'],
    ['言', '讠', 'yǔyán', 'yán', 'speech'],
    ['水', '', 'shuǐguǒ', 'shuǐ', 'water'],
    ['門', '门', '', 'mén', 'door'],
    ['口', '', 'kǒuyǔ', 'kǒu', 'mouth'],
  ].map((fields) => ({ fields }));
  assert.deepEqual(guessRoles(noteType, notes, 'simplified'), { characters: 0, pinyin: 3, meaning: 4 });
});

test("the headings of a deck's layout are left out of a field", () => {
  // As in a shared deck whose meaning field has a heading above it, and
  // whose part of speech is the same in most notes.
  const notes = [
    ['爱', '<div class="title">Common Meaning</div><div>to love</div>', 'verb'],
    ['八', '<div class="title">Common Meaning</div><div>eight</div>', 'numeral'],
    ['爸爸', '<div class="title">Common Meaning</div><div>father</div>', 'noun'],
    ['杯子', '<div class="title">Common Meaning</div>', 'noun'],
    ['北京', '', 'noun'],
  ].map((fields) => ({ fields }));
  const layout = layoutLines(notes);
  assert.deepEqual([...layout[1]], ['Common Meaning']);
  assert.equal(layout[2].size, 0);
  assert.equal(fieldText(notes[0], 1, layout), 'to love');
  assert.equal(fieldText(notes[3], 1, layout), '');
  assert.equal(fieldText(notes[2], 2, layout), 'noun');
});

test('an example sentence is not cut down to a word at a bracket', () => {
  const context = contextWith();
  const problem = wordFromNote({ characters: '我(不)看書。', pinyin: '', meaning: 'I (do not) read books.' }, context);
  assert.match(problem.problem, /sentence/);
  // Both forms with a bracket are still one word.
  assert.equal(wordFromNote({ characters: '学校 (學校)', pinyin: '', meaning: '' }, context).word.traditional, '學校');
});

test("a note that is one of the app's radicals becomes that radical", () => {
  // A small deck of radicals as readCollection gives it: 丨 (a radical
  // only), 水 (a radical that is a word), and 氵 (the side form of 水).
  const radicals = [
    { level: 'Uncommon', simplified: '丨', traditional: '丨', pinyin: '', meaning: 'line (a stroke)' },
    { level: 'Common', simplified: '水', traditional: '水', pinyin: 'shui3', meaning: '' },
    { level: 'Common', simplified: '氵', traditional: '氵', pinyin: '', meaning: 'water (side form of 水)' },
  ];
  const dictionary = readDictionary(['丨\t\tgun3\tline', '水\t\tshui3\twater'].join('\n'));
  const DAY = 86400;
  const collection = {
    createdAt: CRT,
    noteTypes: [
      {
        id: 1,
        name: 'Radical',
        fields: ['Radical', 'Pinyin', 'Meaning'],
        templates: [{ ord: 0, name: 'Recognize', front: '{{Radical}}', back: '{{Pinyin}} {{Meaning}}' }],
      },
    ],
    decks: [{ id: 10, name: 'Radicals' }],
    notes: [
      { id: 101, noteTypeId: 1, fields: ['丨', 'gǔn', 'line'], tags: '' },
      { id: 102, noteTypeId: 1, fields: ['水', 'shuǐ', 'water'], tags: '' },
      { id: 103, noteTypeId: 1, fields: ['氵', 'shuǐ', 'water (side form)'], tags: '' },
    ],
    cards: [101, 102, 103].map((noteId) => ({
      id: noteId * 10,
      noteId,
      deckId: 10,
      ord: 0,
      type: 2,
      queue: 2,
      due: 300,
      interval: 5,
      factor: 2500,
      reps: 1,
      lapses: 0,
      data: '',
    })),
    reviews: [101, 102, 103].map((noteId) => ({
      id: (CRT + 295 * DAY) * 1000 + noteId,
      cardId: noteId * 10,
      ease: 3,
      interval: 5,
      lastInterval: 0,
      factor: 2500,
      took: 3000,
      type: 0,
    })),
  };
  const context = contextWith({ dictionary, radicals });
  const plan = planAnkiImport(collection, defaultChoices(describeCollection(collection)), context);
  assert.equal(plan.report.newRadicals, 2);
  assert.equal(plan.report.newWords, 1);
  const line = plan.words.find((word) => word.id === '丨|radical');
  assert.equal(line.kind, 'radical');
  assert.equal(line.definition, 'line (a stroke)');
  assert.ok(plan.words.find((word) => word.id === '氵|radical'));
  assert.ok(plan.words.find((word) => word.id === '水|shui3'));
  // Every field the words are given is declared (wordRecord.js).
  assert.deepEqual(plan.words.flatMap(undeclaredFields), []);
  // A radical keeps its Anki schedule on its meaning card only: it has no
  // pinyin or tone card. The word 水 has all three.
  const kinds = (id) => plan.cards.filter((card) => card.wordId === id).map((card) => card.type).sort();
  assert.deepEqual(kinds('丨|radical'), ['meaning']);
  assert.deepEqual(kinds('水|shui3'), ['meaning', 'pinyin', 'tone']);
  // In a deck of words or characters, a note that is a radical's other form
  // stays a word: 言 yán, which the list pairs with the side form 讠.
  const withSpeech = [...radicals, { level: 'Common', simplified: '讠', traditional: '言', pinyin: '', meaning: 'speech' }];
  const wordNotes = ['言', '学校', '老师'].map((characters) => ({ fields: [characters] }));
  assert.equal(isRadicalDeck(wordNotes, 0, withSpeech), false);
  assert.equal(isRadicalDeck(collection.notes, 0, withSpeech), true);
  // Without the list, 丨 is a word where the dictionary has it.
  assert.equal(itemFromNote({ characters: '丨', pinyin: 'gǔn', meaning: 'line' }, contextWith({ dictionary })).word.id, undefined);
});

test('a note becomes a word with the help of the dictionary', () => {
  const context = contextWith();
  const word = (characters, pinyin, meaning) => wordFromNote({ characters, pinyin, meaning }, context).word;
  // Tone marks without a space between syllables: the dictionary splits them.
  assert.deepEqual(word('你好', 'nǐhǎo', 'hello'), {
    traditional: '你好',
    simplified: '你好',
    pinyin: 'ni3hao3',
    definition: 'hello',
  });
  // Simplified characters: the traditional form comes from the dictionary.
  assert.equal(word('学校', 'xué xiào', 'school').traditional, '學校');
  // No pinyin: the dictionary's (likeliest) reading. No meaning: its meaning.
  assert.equal(word('老師', '', 'teacher').pinyin, 'lao3shi1');
  assert.equal(word('朋友', 'péngyou', '').definition, 'friend');
  // The reading the note gives decides between two words written alike.
  assert.equal(word('行', 'háng', 'row').pinyin, 'hang2');
  // Pinyin, then the meaning, in one field.
  assert.deepEqual(
    [word('老师', '', 'lǎoshī\nteacher').pinyin, word('老师', '', 'lǎoshī\nteacher').definition],
    ['lao3shi1', 'teacher'],
  );
  // A word the dictionary lacks keeps the note's pinyin if it can be read.
  assert.equal(word('玉兔', 'yù tù', 'jade rabbit').pinyin, 'yu4tu4');
  // Both forms in one field: the first is taken.
  assert.equal(word('學校/学校', 'xué xiào', 'school').simplified, '学校');
  assert.match(wordFromNote({ characters: '', pinyin: '', meaning: 'measure words' }, context).problem, /characters/);
  assert.match(wordFromNote({ characters: '你好吗？', pinyin: '', meaning: 'how are you?' }, context).problem, /sentence/);
  // Why a note is left out is said about the note, not as advice for typing.
  assert.equal(
    wordFromNote({ characters: '着名', pinyin: 'zhù míng', meaning: '' }, context).problem,
    'No meaning: the note has none, and the app’s dictionary doesn’t have this word.',
  );
  assert.equal(
    wordFromNote({ characters: '着名', pinyin: '', meaning: 'famous' }, context).problem,
    'No pinyin: the note has none, and the app’s dictionary doesn’t have this word.',
  );
});

test("a textbook's way of writing pinyin is read", () => {
  // As in Ch_book1, a Taiwan textbook.
  const context = contextWith({
    dictionary: readDictionary(
      [
        '對不起\t对不起\tdui4bu5qi3\tsorry',
        '夜裡\t夜里\tye4li5\tat night',
        '一點兒\t一点儿\tyi1dian3r5\ta bit',
        '法國\t法国\tFa3guo2\tFrance',
        '行\t\thang2\trow',
        '還\t还\thai2\tstill',
        '還\t还\thuan2\tto return',
        '會\t会\thui4\tcan',
        '得\t\tde5\t(particle)',
        '得\t\tdei3\tmust',
        '咖啡\t\tka1fei1\tcoffee',
        '臺灣\t台湾\tTai2wan1\tTaiwan',
        '照相機\t照相机\tzhao4xiang4ji1\tcamera',
        '公車\t公车\tgong1che1\tbus',
      ].join('\n'),
    ),
  });
  const pinyin = (characters, text) => wordFromNote({ characters, pinyin: text, meaning: 'x' }, context).word.pinyin;
  // Full tones where the dictionary has a neutral one: the dictionary's.
  assert.equal(pinyin('對不起', 'Duìbùqǐ'), 'dui4bu5qi3');
  // A note in brackets, an erhua written apart, a breve for the third tone.
  assert.equal(pinyin('夜裡', 'Yèlǐ (li)'), 'ye4li5');
  assert.equal(pinyin('一點兒', 'Yīdiǎn er'), 'yi1dian3r5');
  assert.equal(pinyin('法國', 'Făguó'), 'Fa3guo2');
  // Several readings: one word with all of them, the meaning of each where
  // the note has none; a reading without a mark is the neutral tone.
  const several = wordFromNote({ characters: '還', pinyin: 'Hái, huán', meaning: '' }, context).word;
  assert.deepEqual([several.pinyin, several.definition], ['hai2, huan2', 'still; to return']);
  assert.equal(pinyin('得', 'děi, de'), 'dei3, de5');
  // Only the dictionary's readings, where it has any.
  assert.equal(pinyin('會', 'huèi, huì'), 'hui4');
  // Pinyin that fits no entry of a word with one reading is a slip.
  assert.equal(pinyin('咖啡', 'kāifēi'), 'ka1fei1');
  // Not where the dictionary has several: the note's own text is shown.
  assert.equal(
    wordFromNote({ characters: '還', pinyin: 'qwè (x)', meaning: 'x' }, context).problem,
    'The note’s pinyin “qwè (x)” can’t be read.',
  );
  // The form of the characters the dictionary reads as the pinyin.
  assert.equal(wordFromNote({ characters: '臺 / 台灣', pinyin: 'Táiwān', meaning: 'x' }, context).word.traditional, '臺灣');
  assert.equal(wordFromNote({ characters: '照相（像）機', pinyin: 'Zhàoxiàngjī', meaning: 'x' }, context).word.traditional, '照相機');
  // A word the dictionary lacks: its syllables by the table, its other
  // script word by word.
  const lacking = wordFromNote({ characters: '公車站', pinyin: 'Gōngchē zhàn', meaning: 'bus stop' }, context).word;
  assert.deepEqual([lacking.pinyin, lacking.simplified], ['gong1che1zhan4', '公车站']);
});

test("a note that is a sentence becomes one of the app's sentences", () => {
  const context = contextWith({
    dictionary: readDictionary(['老師\t老师\tlao3shi1\tteacher', '學校\t学校\txue2xiao4\tschool'].join('\n')),
  });
  // A label before it is left out; the other script comes word by word.
  assert.deepEqual(itemFromNote({ characters: 'a: 老師在學校。', pinyin: '', meaning: 'a/b: The teacher is at school.' }, context), {
    sentence: { traditional: '老師在學校。', simplified: '老师在学校。', pinyin: '', definition: 'The teacher is at school.' },
  });
  assert.equal(itemFromNote({ characters: '老师在学校。', pinyin: '', meaning: 'x' }, context).sentence.traditional, '老師在學校。');
  assert.match(itemFromNote({ characters: '老師在學校。', pinyin: '', meaning: '' }, context).problem, /meaning/);
  // A word is still a word.
  assert.ok(itemFromNote({ characters: '老師', pinyin: '', meaning: '' }, context).word);

  // In a note type of sentences, a phrase is a sentence too.
  const notes = ['我姓王。', '書在哪兒？', '這個人'].map((text) => ({ fields: [text, 'x'] }));
  assert.equal(isSentenceDeck(notes, 0), true);
  assert.equal(isSentenceDeck([{ fields: ['老師'] }, { fields: ['學校'] }, { fields: ['我姓王。'] }], 0), false);
  assert.ok(itemFromNote({ characters: '這個人', pinyin: '', meaning: 'this person' }, { ...context, sentences: true }).sentence);

  // Imported: a reading card with Anki's history; the writing card
  // suspended if the learner wants none.
  const collection = {
    createdAt: CRT,
    noteTypes: [{ id: 1, name: 'Grammar', fields: ['Example', 'English'], templates: [{ ord: 0, name: 'Card 1', front: '{{Example}}', back: '{{English}}' }] }],
    decks: [{ id: 10, name: 'Grammar' }],
    notes: [{ id: 100, noteTypeId: 1, fields: ['我姓王。', 'My name is Wang.'], tags: '' }],
    cards: [{ id: 1000, noteId: 100, deckId: 10, ord: 0, type: 2, queue: 2, due: 30, interval: 5, factor: 2500, reps: 1, lapses: 0, data: '' }],
    reviews: [{ id: NOW - 5 * 86400000, cardId: 1000, ease: 3, interval: 5, lastInterval: 0, factor: 2500, took: 4000, type: 0 }],
  };
  const choices = {
    deckIds: new Set([10]),
    noteTypes: { 1: { roles: { characters: 0, pinyin: null, meaning: 1 }, spareMeaning: null, templates: { 0: ['meaning', 'pinyin', 'tone'] } } },
    sentenceWriting: 'none',
  };
  const plan = planAnkiImport(collection, choices, contextWith());
  assert.equal(plan.report.newSentences, 1);
  assert.equal(plan.report.newWords, 0);
  const [sentence] = plan.words;
  assert.deepEqual(undeclaredFields(sentence), []);
  assert.equal(sentence.id, '我姓王。|sentence');
  assert.equal(sentence.kind, 'sentence');
  assert.deepEqual(sentence.suspended, ['writing']);
  assert.deepEqual(plan.cards.map((card) => card.id), ['我姓王。|sentence#meaning']);
  assert.equal(plan.report.waiting, 0);
  // With a writing card, nothing is suspended.
  assert.equal(planAnkiImport(collection, { ...choices, sentenceWriting: 'whole' }, contextWith()).words[0].suspended, undefined);
});

test("the deck's other meaning field comes before the dictionary", () => {
  // As in the HSK 2012 deck: SimpleMeaning is empty in some notes, whose
  // meaning is in Definitions under lines of characters, pinyin and zhuyin.
  const noteType = { fields: ['Simplified', 'Pinyin', 'SimpleMeaning', 'Definitions', 'Examples English', 'StrokeLabel'] };
  const notes = [
    ['爱', 'ài', 'to love', '爱\n愛\nài\nㄞˋ\n1. to love\n2. to be fond of', '我愛你。\nI love you.', '10 strokes'],
    ['八', 'bā', '', '八\n八\nbā\nㄅㄚ\neight', '八點。\nIt is eight.', '2 strokes'],
    ['朋友', 'péng you', '', '朋友\n朋友\npéng you\nㄆㄥˊ ㄧㄡ˙\n1. friend\n2. pal', '朋友。\nA friend.', '8 strokes'],
    ['山脉', 'shān mài', '', '山脉\n山脈\nshān mài\nㄕㄢ ㄇㄞˋ\nmountain rangemeasure word條/条tiao2', '山。\nMountains.', '3 strokes'],
  ].map((fields) => ({ fields }));
  const roles = { characters: 0, pinyin: 1, meaning: 2 };
  // Not the examples' English, nor a field of other English.
  assert.equal(guessSpareMeaning(noteType, notes, roles), 3);
  assert.equal(guessSpareMeaning({ fields: ['Simplified', 'Pinyin', 'SimpleMeaning', 'Notes'] }, notes, roles), null);

  assert.deepEqual(meaningsIn('朋友\n朋友\npéng you\nㄆㄥˊ ㄧㄡ˙\n1. friend\n2. pal'), ['friend', 'pal']);
  assert.deepEqual(meaningsIn('山脉\n山脈\nshān mài\nmountain rangemeasure word條/条tiao2'), ['mountain range']);
  // Several readings: the lines under the note's own.
  assert.deepEqual(meaningsIn('鱼\n魚\nYú\nㄩˊ\nsurname Yu\n鱼\n魚\nyú\nㄩˊ\n1. fish', (line) => line === 'yú'), ['fish']);
  // References to other words as the app's dictionary has them.
  assert.deepEqual(meaningsIn('notebook (abbr. for 筆記本電腦|笔记本电脑[bi3 ji4 ben3 dian4 nao3])\nTaiwan pr. [bi3 ji4 ben3]\nvariant of 筆記'), [
    'notebook (abbr. for 筆記本電腦)',
  ]);

  const context = contextWith({ meaningDetail: 'everyday' });
  const word = (characters, pinyin, spareMeaning) => wordFromNote({ characters, pinyin, meaning: '', spareMeaning }, context).word;
  // The deck's meaning, though the dictionary has the word ("friend").
  assert.equal(word('朋友', 'péng you', '朋友\n朋友\npéng you\n1. friend\n2. pal').definition, 'friend; pal');
  // Nothing there: the dictionary's.
  assert.equal(word('朋友', 'péng you', '朋友\n朋友').definition, 'friend');
  // The block of the word's reading, though the deck writes it with a
  // capital, as a name's.
  const leng = '冷\n冷\nLěng\nsurname Leng\n冷\n冷\nlěng\ncold';
  const withLeng = contextWith({ dictionary: readDictionary('冷\t\tLeng3\tsurname Leng\n冷\t\tleng3\tcold') });
  assert.equal(wordFromNote({ characters: '冷', pinyin: 'Lěng', meaning: '', spareMeaning: leng }, withLeng).word.definition, 'cold');
  // The chosen meaning field still comes first.
  assert.equal(wordFromNote({ characters: '朋友', pinyin: '', meaning: 'buddy', spareMeaning: 'pal' }, context).word.definition, 'buddy');
});

test("an import copies Anki's reviews and keeps its due dates", async () => {
  const collection = await collectionOf('new.apkg');
  const plan = planAnkiImport(collection, defaultChoices(describeCollection(collection)), contextWith());
  assert.deepEqual(plan.report.problems.map((problem) => problem.text), ['Measure words']);
  assert.equal(plan.report.newWords, 6);
  assert.equal(plan.report.sameWord, 1);
  // Anki's decks, one inside the other.
  assert.deepEqual(
    plan.decks.map((deck) => [deck.name, deck.parentId]),
    [
      ['Chinese', null],
      ['HSK 1', 'deck-1'],
      ['Extra', 'deck-1'],
    ],
  );
  const word = (id) => plan.words.find((candidate) => candidate.id === id);
  const card = (id) => plan.cards.find((candidate) => candidate.id === id);
  assert.deepEqual(word('你好|ni3hao3').decks, ['deck-2']);
  assert.equal(word('你好|ni3hao3').definition, 'hello');
  assert.equal(word('你好|ni3hao3').importedAt, NOW);

  // 你好's Recognition card stands for its meaning, pinyin and tone cards
  // (Tone is ticked with Pinyin). Due on Anki's day 300.
  for (const type of ['meaning', 'pinyin', 'tone']) {
    assert.equal(card(`你好|ni3hao3#${type}`).due, dueDay(300), type);
  }
  // With Tone unticked, the tone card starts new: nothing hidden copies the
  // pinyin card to it.
  const untickedChoices = defaultChoices(describeCollection(collection));
  for (const choice of Object.values(untickedChoices.noteTypes)) {
    for (const ord of Object.keys(choice.templates)) {
      choice.templates[ord] = choice.templates[ord].filter((type) => type !== 'tone');
    }
  }
  const unticked = planAnkiImport(collection, untickedChoices, contextWith());
  assert.ok(unticked.cards.find((candidate) => candidate.id === '你好|ni3hao3#pinyin'));
  assert.equal(unticked.cards.find((candidate) => candidate.id === '你好|ni3hao3#tone'), undefined);
  assert.equal(card('你好|ni3hao3#meaning').fsrsState.lapses, 1);
  assert.equal(card('你好|ni3hao3#writing'), undefined);
  const copied = plan.reviews.filter((review) => review.cardId === '你好|ni3hao3#meaning');
  assert.equal(copied.filter((review) => review.grade).length, 6);
  assert.deepEqual(
    copied.filter((review) => review.grade).map((review) => review.duration),
    [6000, 3000, 2500, 90000, 5000, 1500],
  );
  // The most-reviewed of the two 你好 notes counts: the first one.
  assert.ok(copied.every((review) => review.time < Date.UTC(2026, 0, 30)));

  // Anki's FSRS memory is kept.
  assert.equal(card('學校|xue2xiao4#meaning').fsrsState.stability, 9.5);
  assert.equal(card('學校|xue2xiao4#meaning').fsrsState.difficulty, 4.25);
  // A card suspended in Anki stays suspended.
  assert.deepEqual(word('謝謝|xie4xie5').suspended, ['meaning', 'pinyin', 'tone']);
  // A card in its learning steps is due at the moment Anki said.
  assert.equal(card('中國|Zhong1guo2#meaning').due, (CRT + 40 * 86400 + 600) * 1000);
  // A note never studied waits in Learn.
  assert.equal(word('朋友|peng2you5').importedAt, undefined);
  assert.ok(!plan.cards.some((candidate) => candidate.wordId === '朋友|peng2you5'));
});

test('a template ticked for writing brings its history to the writing card', async () => {
  const collection = await collectionOf('new.apkg');
  const choices = defaultChoices(describeCollection(collection));
  const chinese = collection.noteTypes.find((noteType) => noteType.name === 'Chinese (Yutu test)');
  choices.noteTypes[chinese.id].templates[1] = ['writing'];
  const plan = planAnkiImport(collection, choices, contextWith());
  assert.equal(plan.cards.find((card) => card.id === '你好|ni3hao3#writing').due, dueDay(290));
  // 學校's Recall card was reset to new in Anki: no writing card.
  assert.ok(!plan.cards.some((card) => card.id === '學校|xue2xiao4#writing'));
});

test('importing the same file again changes nothing that was studied', async () => {
  const collection = await collectionOf('new.apkg');
  const choices = defaultChoices(describeCollection(collection));
  const first = planAnkiImport(collection, choices, contextWith());
  const again = planAnkiImport(
    collection,
    choices,
    contextWith({
      words: first.words,
      decks: first.decks,
      cards: new Map(first.cards.map((card) => [card.id, card])),
    }),
  );
  assert.equal(again.decks.length, 0);
  assert.equal(again.reviews.length, 0);
  assert.equal(again.report.newWords, 0);
  assert.equal(again.report.alreadyStudied, first.cards.length);
  // Review IDs come from Anki's, so the same import on two devices agrees.
  assert.ok(first.reviews.every((review) => review.id.startsWith('anki-')));
});

test("words already there take the deck's meaning only if the learner chooses", async () => {
  const collection = await collectionOf('new.apkg');
  const choices = defaultChoices(describeCollection(collection));
  const first = planAnkiImport(collection, choices, contextWith());
  // The learner's own meanings for the words, as if typed in.
  const words = first.words.map((word) => ({ ...word, definition: 'my own' }));
  const again = (useDeckMeanings) =>
    planAnkiImport(collection, { ...choices, useDeckMeanings }, contextWith({ words, decks: first.decks }));
  const kept = again(false);
  assert.ok(kept.report.otherMeanings > 0);
  assert.ok(kept.words.every((word) => word.definition === 'my own'));
  const changed = again(true);
  assert.equal(changed.report.otherMeanings, kept.report.otherMeanings);
  assert.equal(changed.words.find((word) => word.id === '你好|ni3hao3').definition, 'hello');
  // Counted quickly, the same.
  assert.equal(countOtherMeanings(collection, choices, contextWith({ words, decks: first.decks })), kept.report.otherMeanings);
  assert.equal(countOtherMeanings(collection, choices, contextWith()), 0);
  // The same meanings as now: nothing to change.
  const same = planAnkiImport(
    collection,
    { ...choices, useDeckMeanings: true },
    contextWith({ words: first.words, decks: first.decks }),
  );
  assert.equal(same.report.otherMeanings, 0);

  // A meaning the dictionary gave is not the deck's.
  const context = contextWith();
  assert.equal(wordFromNote({ characters: '老師', pinyin: 'lǎoshī', meaning: 'tutor' }, context).fromDeck, true);
  assert.equal(wordFromNote({ characters: '老師', pinyin: 'lǎoshī', meaning: '' }, context).fromDeck, false);
});

test("a card goes on from Anki's schedule, not from its rebuilt reviews", async () => {
  const collection = await collectionOf('new.apkg');
  const plan = planAnkiImport(collection, defaultChoices(describeCollection(collection)), contextWith());
  const reviews = plan.reviews.filter((review) => review.cardId === '你好|ni3hao3#meaning');
  assert.equal(replay(reviews).due, dueDay(300));
  // A review made here later goes on from the imported schedule.
  const later = new Date(dueDay(300));
  const schedule = reviews.find((review) => review.importedSchedule).importedSchedule;
  const expected = gradeOptions(schedule.fsrsState, later)[GOOD].due;
  assert.equal(replay([...reviews, { time: later.getTime(), grade: GOOD }]).due, expected);
});

test("an imported word's cards without history come a few a day", () => {
  const day = Date.parse('2026-10-19T12:00:00');
  const studied = (id, type) => ({ id: `${id}#${type}`, due: day - 1, firstReviewedAt: day - 30 * 86400000, lastReviewedAt: day - 86400000 });
  const words = ['一', '二', '三'].map((char, index) => ({
    id: `${char}|x${index}`,
    traditional: char,
    simplified: char,
    pinyin: 'yi1',
    order: index,
    importedAt: day - 86400000,
  }));
  const cards = new Map(words.map((word) => [`${word.id}#meaning`, { ...studied(word.id, 'meaning'), due: day + 86400000 }]));
  const plan = planSession(words, cards, day, { newWordsPerDay: 2, enabledTypes: ['meaning', 'writing'] });
  // Three writing cards without history, two allowed today.
  assert.equal(plan.newCardCount, 0);
  assert.equal(plan.newWordsLeftToday, 2);
  assert.equal(plan.fromAnki, true);
  assert.deepEqual([plan.next.word.id, plan.next.type], ['一|x0', 'writing']);
});
