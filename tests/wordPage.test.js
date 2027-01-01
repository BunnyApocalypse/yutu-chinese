// Tests for what the word page is made from: learning notes (src/notes.js)
// and the parts of characters (src/characters.js).
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { parseNotes, noteFor, sentenceWords } from '../src/notes.js';
import { parseCharacters, structureOf, soundClue } from '../src/characters.js';
import { parseTips } from '../src/characterTips.js';

test('an example sentence is split into its words by its pinyin', () => {
  const texts = (sentence, pinyin) => sentenceWords(sentence, pinyin).map((piece) => piece.text);
  assert.deepEqual(sentenceWords('我们是同学。', 'Wǒmen shì tóngxué.'), [
    { text: '我们', pinyin: 'Wǒmen' },
    { text: '是', pinyin: 'shì' },
    { text: '同学', pinyin: 'tóngxué' },
    { text: '。', pinyin: null },
  ]);
  // Punctuation in the middle, a syllable that is only a vowel, an r with a
  // character of its own, and an apostrophe between syllables.
  assert.deepEqual(texts('我饿了，我们吃饭吧。', 'Wǒ è le, wǒmen chīfàn ba.'), ['我', '饿', '了', '，', '我们', '吃饭', '吧', '。']);
  assert.deepEqual(texts('你坐这儿吧。', 'Nǐ zuò zhèr ba.'), ['你', '坐', '这儿', '吧', '。']);
  assert.deepEqual(texts('我女儿很高。', "Wǒ nǚ'ér hěn gāo."), ['我', '女儿', '很', '高', '。']);
  assert.deepEqual(texts('今天是星期二。', 'Jīntiān shì xīngqī’èr.'), ['今天', '是', '星期二', '。']);
  assert.deepEqual(texts('他有儿子。', 'Tā yǒu érzi.'), ['他', '有', '儿子', '。']);
  // Pinyin that does not fit: one piece per character, without readings.
  assert.deepEqual(sentenceWords('你好吗', 'Nǐ hǎo'), [
    { text: '你', pinyin: null },
    { text: '好', pinyin: null },
    { text: '吗', pinyin: null },
  ]);
});

test('a note is found by the word and its reading, or by the character alone for a part', () => {
  const notes = parseNotes('我们\two3men5\tA note.\t我们是同学。\t我們是同學。\tWǒmen shì tóngxué.\tWe are classmates.\n氵\t\tThe water radical.\n');
  assert.equal(noteFor(notes, { simplified: '我们', pinyin: 'wo3men5' }).example.english, 'We are classmates.');
  assert.equal(noteFor(notes, { simplified: '我们', pinyin: 'wo3men2' }), null);
  // A part of a character: whatever reading the dictionary gives it, and no sentence.
  assert.deepEqual(noteFor(notes, { simplified: '氵', pinyin: 'shui3' }), { note: { simplified: 'The water radical.', traditional: 'The water radical.' }, example: null, checks: [] });
  assert.deepEqual(noteFor(notes, { simplified: '氵', pinyin: '' }), { note: { simplified: 'The water radical.', traditional: 'The water radical.' }, example: null, checks: [] });
});

test('a note is not shown for a different word written the same in simplified', () => {
  const notes = parseNotes('下面\txia4mian4\tBelow.\t\t\t\t\n这里\tzhe4li3\tHere.\t\t\t\t\n');
  assert.equal(noteFor(notes, { simplified: '下面', traditional: '下面', pinyin: 'xia4mian4' }).note.simplified, 'Below.');
  // 下麵 "to boil noodles" is another word, not another way of writing 下面.
  assert.equal(noteFor(notes, { simplified: '下面', traditional: '下麵', pinyin: 'xia4mian4' }), null);
  // Two ways of writing one word still share the note.
  assert.equal(noteFor(notes, { simplified: '这里', traditional: '這裏', pinyin: 'zhe4li3' }).note.simplified, 'Here.');
});

test('a note says how it was checked, from its eighth column', () => {
  const notes = parseNotes('我们\two3men5\tA note.\t我们是同学。\t我們是同學。\tWǒmen shì tóngxué.\tWe are classmates.\tnative\n你\tni3\tAnother.\t你好。\t你好。\tNǐ hǎo.\tHello.\n');
  assert.deepEqual(noteFor(notes, { simplified: '我们', pinyin: 'wo3men5' }).checks, ['native']);
  assert.equal(noteFor(notes, { simplified: '我们', pinyin: 'wo3men5' }).example.english, 'We are classmates.');
  assert.deepEqual(noteFor(notes, { simplified: '你', pinyin: 'ni3' }).checks, []);
});

test('a note has its Chinese in each script, from its third and ninth columns', () => {
  const notes = parseNotes('说\tshuo1\t讠 is speech.\t我说。\t我說。\tWǒ shuō.\tI say.\t\t言 is speech.\n');
  assert.deepEqual(noteFor(notes, { simplified: '说', pinyin: 'shuo1' }).note, { simplified: '讠 is speech.', traditional: '言 is speech.' });
});

test('a word may have only an example sentence, its note empty', () => {
  const notes = parseNotes('山坡\tshan1po1\t\t羊在山坡上。\t羊在山坡上。\tYáng zài shānpō shàng.\tThe sheep are on the hillside.\tjudged\t\n');
  const note = noteFor(notes, { simplified: '山坡', pinyin: 'shan1po1' });
  assert.deepEqual(note.note, { simplified: '', traditional: '' });
  assert.equal(note.example.english, 'The sheep are on the hillside.');
});

test('every note in the notes files is there in both scripts', () => {
  for (const file of fs.readdirSync('data/notes').filter((name) => name.endsWith('.tsv'))) {
    for (const line of fs.readFileSync(`data/notes/${file}`, 'utf8').split('\n')) {
      if (line.trim() !== '' && !line.startsWith('#')) {
        const columns = line.split('\t');
        // A plain word may have only an example sentence, its note empty in
        // both scripts.
        const exampleOnly = !columns[2] && !columns[8] && columns[3];
        assert.ok(exampleOnly || (columns[2] && columns[8]), `${file}: ${columns[0]} needs its note in both scripts (scripts/convert-notes.js)`);
      }
    }
  }
});

test('every check named in the notes files is one the app knows', () => {
  const known = new Set(['native', 'sources', 'judged', 'wikipedia']);
  for (const file of fs.readdirSync('data/notes').filter((name) => name.endsWith('.tsv'))) {
    for (const note of parseNotes(fs.readFileSync(`data/notes/${file}`, 'utf8')).values()) {
      note.checks.forEach((check) => assert.ok(known.has(check), `${file}: ${check}`));
    }
  }
});

test('a character\'s parts are listed, with the one for meaning and the one for sound', () => {
  const characters = parseCharacters(fs.readFileSync('data/makemeahanzi/dictionary.txt', 'utf8'));
  assert.ok(characters.size > 9000);
  const river = structureOf(characters, '河');
  assert.deepEqual(river.parts, [{ part: '氵', role: 'meaning' }, { part: '可', role: 'sound' }]);
  assert.equal(river.kind, 'sound-meaning');
  assert.equal(river.hint, 'water');
  // A compound of meanings, and a picture: parts without roles, or none.
  const good = structureOf(characters, '好');
  assert.deepEqual(good.parts, [{ part: '女', role: null }, { part: '子', role: null }]);
  assert.equal(good.kind, 'meaning');
  assert.equal(structureOf(characters, '山').kind, 'picture');
  assert.equal(structureOf(characters, '𠀀'), null);
});

test('how far a sound part still gives the sound', () => {
  const characters = parseCharacters(fs.readFileSync('data/makemeahanzi/dictionary.txt', 'utf8'));
  const how = (character) => soundClue(characters, character)?.how;
  assert.deepEqual(soundClue(characters, '清'), { part: '青', how: 'same', reading: 'qing1', partReading: 'qing1' });
  assert.equal(how('媽'), 'tone'); // mā and mǎ
  assert.equal(how('河'), 'rhyme'); // hé and kě
  assert.equal(how('讲'), 'close'); // jiǎng and jǐng: the same initial
  assert.equal(how('缓'), 'close'); // huǎn and yuán: ㄨㄢ and ㄩㄢ
  assert.equal(how('绿'), 'close'); // lǜ and lù
  assert.equal(how('江'), 'changed'); // jiāng and gōng
  // Neither two syllables without an initial (yǔ, wú) nor two finals with
  // nothing to take off (hǎi, měi) are close.
  assert.equal(how('語'), 'changed');
  assert.equal(how('海'), 'changed');
  // No sound part: a compound of meanings, a picture.
  assert.equal(soundClue(characters, '好'), null);
  assert.equal(soundClue(characters, '山'), null);
});

test('a character\'s tip is read with its origin, if any', () => {
  const tips = parseTips('# a comment\n好\tA woman 女 with her child 子.\n子\tThe arms 一 across.\tA picture of a baby.\n\n學\t\n');
  assert.deepEqual(tips.get('好'), { tip: 'A woman 女 with her child 子.', origin: '' });
  assert.deepEqual(tips.get('子'), { tip: 'The arms 一 across.', origin: 'A picture of a baby.' });
  // A line without a tip is left out.
  assert.equal(tips.has('學'), false);
  assert.equal(tips.size, 2);
});
