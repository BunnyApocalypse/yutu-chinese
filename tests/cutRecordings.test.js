// Tests for scripts/cut-recordings.js on made-up sound: tones stand in for
// speech, a short burst of noise for a clap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readWav, writeWav, findPieces, dropRetakes, expectedRecordings, batchKey, highPass,
} from '../scripts/cut-recordings.js';

const RATE = 16000;

// Builds a recording from parts: { quiet: seconds } or { tone: seconds, level }
// or { clap: true }. A little hiss runs throughout, as in a real room.
function recording(parts) {
  const out = [];
  let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (const part of parts) {
    if (part.quiet) for (let i = 0; i < part.quiet * RATE; i++) out.push(0);
    if (part.tone) for (let i = 0; i < part.tone * RATE; i++) out.push((part.level ?? 0.3) * Math.sin(2 * Math.PI * 200 * i / RATE));
    if (part.clap) for (let i = 0; i < 0.04 * RATE; i++) out.push(0.9 * noise() * Math.exp(-i / (0.008 * RATE)));
  }
  return Float32Array.from(out, (v) => v + 0.002 * noise());
}

test('pieces are found at the pauses, and close sounds stay one piece', () => {
  const s = recording([{ quiet: 2 }, { tone: 0.5 }, { quiet: 2.5 }, { tone: 0.4 }, { quiet: 0.5 }, { tone: 0.6 }, { quiet: 2 }]);
  const { pieces, claps } = findPieces(s, RATE);
  assert.equal(pieces.length, 2);
  assert.equal(claps.length, 0);
  assert.ok(Math.abs(pieces[0].start - 2) < 0.05);
  assert.ok(Math.abs(pieces[1].end - 6.5) < 0.05); // the 0.4 s and 0.6 s tones joined
});

test('a clap is found, and the piece before it is dropped', () => {
  const s = recording([
    { quiet: 2 }, { tone: 0.5 }, { quiet: 2.5 }, { tone: 0.5 }, { quiet: 5 }, { clap: true },
    { quiet: 1 }, { tone: 0.5 }, { quiet: 2 },
  ]);
  const { pieces, claps } = findPieces(s, RATE);
  assert.equal(claps.length, 1);
  assert.equal(pieces.length, 3);
  const { kept, dropped } = dropRetakes(pieces, claps);
  assert.equal(kept.length, 2);
  assert.ok(Math.abs(dropped[0].start - 5) < 0.05); // the reading before the clap
});

test('a faint sound on its own is not a piece', () => {
  const s = recording([{ quiet: 2 }, { tone: 0.5 }, { quiet: 0.6 }, { tone: 0.3, level: 0.01 }, { quiet: 2 }, { tone: 0.5 }, { quiet: 2 }]);
  const { pieces } = findPieces(s, RATE);
  assert.equal(pieces.length, 2);
  assert.ok(pieces[0].end < 2.6); // the faint tone is not added to the first piece
});

test('WAV files are read in 16 and 24 bits', () => {
  const s = Float32Array.from([0, 0.5, -0.5, 0.25]);
  const back = readWav(writeWav(s, RATE));
  assert.equal(back.sampleRate, RATE);
  back.samples.forEach((v, i) => assert.ok(Math.abs(v - s[i]) < 1e-4));
  // A 24-bit file, built by hand: the header of writeWav with 3 bytes a sample.
  const b = Buffer.alloc(44 + 6);
  b.write('RIFF', 0); b.writeUInt32LE(42, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 3, 28);
  b.writeUInt16LE(3, 32); b.writeUInt16LE(24, 34); b.write('data', 36); b.writeUInt32LE(6, 40);
  b.writeIntLE(4194304, 44, 3); b.writeIntLE(-4194304, 47, 3);
  assert.deepEqual([...readWav(b).samples], [0.5, -0.5]);
});

test('a batch expects a word and its sentence, minus skipped sentences', () => {
  const batch = { items: [
    { id: '好|hao3', zh: '好', ex: { zh: '很好。' } },
    { id: '六|liu4', zh: '六', ex: { zh: '六点。' } },
    { id: '的|de5', zh: '的', ex: null },
  ] };
  assert.deepEqual(expectedRecordings(batch).map((e) => `${e.kind} ${e.text}`),
    ['word 好', 'sentence 很好。', 'word 六', 'sentence 六点。', 'word 的']);
  assert.equal(expectedRecordings(batch, new Set([2])).length, 4);
  const syllables = { items: [{ id: 'tuo4', py: 'tuò', syllable: true }] };
  assert.deepEqual(expectedRecordings(syllables).map((e) => e.kind), ['syllable']);
  const sentences = { items: [{ id: '我|wo3', zh: '我', ex: { zh: '我是学生。' }, sentenceOnly: true }] };
  assert.deepEqual(expectedRecordings(sentences).map((e) => e.kind), ['sentence']);
});

test('batch names match however many zeros they have', () => {
  assert.equal(batchKey('S001'), batchKey('S01'));
  assert.equal(batchKey('h012'), 'H12');
});

test('the high-pass filter removes hum and keeps the voice', () => {
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  const tone = (hz) => Float32Array.from({ length: RATE }, (_, i) => Math.sin(2 * Math.PI * hz * i / RATE));
  assert.ok(rms(highPass(tone(30), RATE).subarray(RATE / 2)) < 0.2);
  assert.ok(rms(highPass(tone(300), RATE).subarray(RATE / 2)) > 0.65);
});
