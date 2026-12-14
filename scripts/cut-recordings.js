// Cuts the native speaker's batch recordings into one file per syllable, word
// and example sentence (docs/word-page.md, "To do: new recordings").
//
//   node scripts/cut-recordings.js [batch.wav …]
//
// With no arguments it cuts every WAV in local/recording/wav/. It reads the
// recording guide's list (local/recording/list.json, saved from the guide's
// artifact page) to know what each batch holds, and writes:
//
//   local/recording/cut/syllables/tuo4.wav
//   local/recording/cut/words/好_hao3.wav          (the word's ID, | as _)
//   local/recording/cut/sentences/好_hao3.wav      (that word's example sentence)
//
// How a batch is read. The speaker leaves a pause after every word and
// sentence (2 to 3 seconds), so the recording is split wherever it is quiet
// for longer than MERGE_GAP. Faint sounds on their own (a breath, a rustle
// after a syllable) are left out. After a mistake she leaves a longer pause, claps
// once, and reads it again: a clap is a very short, sharp sound with quiet on
// both sides, and the piece just before it is dropped. A sentence she found
// unnatural and skipped is listed in local/recording/skips.tsv (batch, tab,
// item number), so the script expects nothing there.
//
// The pieces are then matched to the list in order. If their number differs
// from what the list expects, the batch is not written: the script prints
// every piece with its time and length beside what it expected, so the place
// where they part can be found by listening. A piece far longer or shorter
// than its text suggests is reported too (a sign that pieces have shifted).
//
// Each piece is cleaned the same way: a high-pass filter at 80 Hz removes the
// low hum heard in the first batches (a sound below the lowest note of a
// voice), the volume is evened out so the speech is as loud as in the
// existing recordings (data/audio-cmn), and the ends fade in and out over
// 10 ms so they don't click. The files are 16-bit WAV; turning them into the
// app's MP3 files is a later step.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FOLDER = 'local/recording';
const WINDOW_S = 0.02; // loudness is measured in steps of 20 ms
const ABOVE_FLOOR_DB = 18; // speech is this much louder than the room's quiet
const FAINT_DB = 24; // a stretch of sound never this far above the quiet is breath or a rustle
const MERGE_GAP_S = 1.0; // a quiet stretch shorter than this is inside a piece
const MIN_PIECE_S = 0.1; // anything shorter (and not a clap) is a stray noise
const CLAP_MAX_S = 0.16; // a clap is over this quickly…
const CLAP_QUIET_S = 0.25; // …with at least this much quiet on both sides
const CLAP_ABOVE_FLOOR_DB = 30; // …and is loud
const PAD_BEFORE_S = 0.12; // kept before a piece, for soft beginnings
const PAD_AFTER_S = 0.25; // kept after, for fading endings
const TARGET_SPEECH_DB = -16; // loudness of the speech in the existing recordings
const PEAK_LIMIT_DB = -1;

// ---- WAV files -------------------------------------------------------------

// Reads a WAV file's samples as numbers from -1 to 1 (first channel only:
// the Yeti's two channels are the same).
export function readWav(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('not a WAV file');
  }
  let format = null;
  let data = null;
  for (let at = 12; at + 8 <= buffer.length;) {
    const id = buffer.toString('ascii', at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    if (id === 'fmt ') {
      let code = buffer.readUInt16LE(at + 8);
      if (code === 0xfffe) code = buffer.readUInt16LE(at + 32); // "extensible": the real code is inside
      format = {
        code,
        channels: buffer.readUInt16LE(at + 10),
        sampleRate: buffer.readUInt32LE(at + 12),
        bits: buffer.readUInt16LE(at + 22),
      };
    } else if (id === 'data') {
      data = buffer.subarray(at + 8, Math.min(at + 8 + size, buffer.length));
    }
    at += 8 + size + (size % 2); // chunks are padded to an even length
  }
  if (!format || !data) throw new Error('WAV file without format or data');
  const bytes = format.bits / 8;
  const frame = bytes * format.channels;
  const count = Math.floor(data.length / frame);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const at = i * frame;
    if (format.code === 3 && format.bits === 32) samples[i] = data.readFloatLE(at);
    else if (format.bits === 16) samples[i] = data.readInt16LE(at) / 32768;
    else if (format.bits === 24) samples[i] = data.readIntLE(at, 3) / 8388608;
    else if (format.bits === 32) samples[i] = data.readInt32LE(at) / 2147483648;
    else throw new Error(`unsupported WAV: ${format.bits}-bit`);
  }
  return { sampleRate: format.sampleRate, samples };
}

export function writeWav(samples, sampleRate) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write('WAVEfmt ', 8, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // plain PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buffer;
}

// ---- Finding the pieces ----------------------------------------------------

const toDb = (rms) => 20 * Math.log10(rms + 1e-12);

// Loudness (dB) of each 20 ms window.
export function windowLoudness(samples, sampleRate) {
  const size = Math.round(sampleRate * WINDOW_S);
  const count = Math.floor(samples.length / size);
  const db = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    let sum = 0;
    for (let i = w * size; i < (w + 1) * size; i++) sum += samples[i] * samples[i];
    db[w] = toDb(Math.sqrt(sum / size));
  }
  return db;
}

// The room's quiet: the loudness most windows of a pause have (the 10th
// percentile, since pauses take up most of a batch).
function floorOf(db) {
  const sorted = [...db].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * 0.1)];
}

// Splits a recording into pieces of speech, in seconds: [{ start, end }].
// Claps come back apart: { pieces, claps, noises }.
export function findPieces(samples, sampleRate) {
  const db = windowLoudness(samples, sampleRate);
  const floor = floorOf(db);
  const loud = db.map((v) => v > floor + ABOVE_FLOOR_DB);
  // Runs of loud windows, before any merging.
  const runs = [];
  for (let w = 0; w < loud.length; w++) {
    if (!loud[w]) continue;
    let end = w;
    while (end < loud.length && loud[end]) end++;
    let peak = -Infinity;
    for (let k = w; k < end; k++) peak = Math.max(peak, db[k]);
    runs.push({ start: w * WINDOW_S, end: end * WINDOW_S, peak });
    w = end;
  }
  // A clap: short, loud, with quiet on both sides.
  const claps = [];
  const rest = [];
  runs.forEach((run, i) => {
    const before = i === 0 ? Infinity : run.start - runs[i - 1].end;
    const after = i === runs.length - 1 ? Infinity : runs[i + 1].start - run.end;
    const isClap = run.end - run.start <= CLAP_MAX_S && run.peak > floor + CLAP_ABOVE_FLOOR_DB
      && before >= CLAP_QUIET_S && after >= CLAP_QUIET_S && i < runs.length - 1;
    if (isClap) claps.push({ ...run, pauseBefore: before });
    else if (run.peak >= floor + FAINT_DB) rest.push(run); // faint runs are left out
  });
  // Runs close together are one piece (the syllables of a sentence).
  const merged = [];
  for (const run of rest) {
    const last = merged[merged.length - 1];
    if (last && run.start - last.end < MERGE_GAP_S) last.end = run.end;
    else merged.push({ start: run.start, end: run.end });
  }
  const pieces = merged.filter((p) => p.end - p.start >= MIN_PIECE_S);
  const noises = merged.filter((p) => p.end - p.start < MIN_PIECE_S);
  return { pieces, claps, noises, floor };
}

// Drops the piece just before each clap (the reading she then did again).
export function dropRetakes(pieces, claps) {
  const dropped = new Set();
  for (const clap of claps) {
    let before = -1;
    pieces.forEach((p, i) => { if (p.end <= clap.start) before = i; });
    if (before >= 0) dropped.add(before);
  }
  return { kept: pieces.filter((_, i) => !dropped.has(i)), dropped: [...dropped].map((i) => pieces[i]) };
}

// ---- What the list expects -------------------------------------------------

// "S001", "S01" and "s1" all name the same batch.
export const batchKey = (name) => {
  const m = /^([A-Za-z])0*(\d+)$/.exec(name);
  return m ? `${m[1].toUpperCase()}${Number(m[2])}` : name;
};

// The recordings a batch should hold, in order: { kind, id, text }.
export function expectedRecordings(batch, skipped = new Set()) {
  const out = [];
  batch.items.forEach((item, i) => {
    const number = i + 1;
    if (item.syllable) out.push({ kind: 'syllable', id: item.id, text: item.py, number });
    else if (item.sentenceOnly) {
      if (!skipped.has(number)) out.push({ kind: 'sentence', id: item.id, text: item.ex.zh, number });
    } else {
      out.push({ kind: 'word', id: item.id, text: item.zh, number });
      if (item.ex && item.ex.zh && !skipped.has(number)) out.push({ kind: 'sentence', id: item.id, text: item.ex.zh, number });
    }
  });
  return out;
}

// A rough length, to notice pieces that have shifted: about a quarter of a
// second per character, plus a little.
export function roughLength(expected) {
  const characters = [...expected.text].filter((c) => /\p{Script=Han}/u.test(c)).length || 1;
  return 0.15 + 0.24 * characters;
}

// ---- Cleaning a piece --------------------------------------------------------

// A high-pass filter (a standard "biquad": two samples of memory) that lets
// through what is above `cutoff` Hz and fades out what is below.
export function highPass(samples, sampleRate, cutoff = 80) {
  const w = (2 * Math.PI * cutoff) / sampleRate;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0, b1 = -(1 + cos) / a0, b2 = (1 + cos) / 2 / a0;
  const a1 = (-2 * cos) / a0, a2 = (1 - alpha) / a0;
  const out = new Float32Array(samples.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

// Cuts one piece out with some room on each side, filters it, evens out its
// volume and fades its ends.
export function cleanPiece(samples, sampleRate, piece) {
  const from = Math.max(0, Math.round((piece.start - PAD_BEFORE_S) * sampleRate));
  const to = Math.min(samples.length, Math.round((piece.end + PAD_AFTER_S) * sampleRate));
  // Filter with half a second more before it, so the filter has settled.
  const lead = Math.min(from, Math.round(0.5 * sampleRate));
  const filtered = highPass(samples.subarray(from - lead, to), sampleRate).subarray(lead);
  // The speech's loudness: the loud windows only, not the pauses around it.
  const db = windowLoudness(filtered, sampleRate);
  const top = Math.max(...db);
  const size = Math.round(sampleRate * WINDOW_S);
  let sum = 0, n = 0;
  db.forEach((v, w) => {
    if (v < top - 20) return;
    for (let i = w * size; i < (w + 1) * size; i++) { sum += filtered[i] * filtered[i]; n++; }
  });
  let gain = 10 ** ((TARGET_SPEECH_DB - toDb(Math.sqrt(sum / Math.max(n, 1)))) / 20);
  let peak = 0;
  for (const v of filtered) peak = Math.max(peak, Math.abs(v));
  gain = Math.min(gain, 10 ** (PEAK_LIMIT_DB / 20) / Math.max(peak, 1e-9));
  const out = new Float32Array(filtered.length);
  const fade = Math.round(0.01 * sampleRate);
  for (let i = 0; i < out.length; i++) {
    const edge = Math.min(1, i / fade, (out.length - 1 - i) / fade);
    out[i] = filtered[i] * gain * edge;
  }
  return out;
}

// ---- Running it --------------------------------------------------------------

const fileName = (id) => id.replace(/\|/g, '_');
const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

function readSkips() {
  const file = path.join(FOLDER, 'skips.tsv');
  const skips = new Map();
  if (!fs.existsSync(file)) return skips;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const [batch, number] = line.split('\t');
    if (!batch || line.startsWith('#') || !Number(number)) continue;
    const key = batchKey(batch.trim());
    if (!skips.has(key)) skips.set(key, new Set());
    skips.get(key).add(Number(number));
  }
  return skips;
}

function cutBatch(wavPath, batches, skips) {
  const name = path.basename(wavPath, path.extname(wavPath));
  const batch = batches.get(batchKey(name));
  if (!batch) return console.log(`${name}: no batch of that name in the list`);
  const { sampleRate, samples } = readWav(fs.readFileSync(wavPath));
  const { pieces, claps, noises } = findPieces(samples, sampleRate);
  const { kept, dropped } = dropRetakes(pieces, claps);
  const expected = expectedRecordings(batch, skips.get(batchKey(name)));
  const header = `${name}: ${kept.length} pieces, ${expected.length} expected`;
  const notes = [];
  for (const c of claps) {
    notes.push(`clap at ${clock(c.start)}${c.pauseBefore < 3.5 ? ` (only ${c.pauseBefore.toFixed(1)} s of pause before it)` : ''}`);
  }
  for (const d of dropped) notes.push(`dropped ${clock(d.start)} (read again after a clap)`);
  for (const n of noises) notes.push(`ignored a short noise at ${clock(n.start)}`);

  if (kept.length !== expected.length) {
    console.log(`${header}: NOT CUT, the counts differ.`);
    notes.forEach((n) => console.log(`  ${n}`));
    const rows = Math.max(kept.length, expected.length);
    for (let i = 0; i < rows; i++) {
      const p = kept[i];
      const e = expected[i];
      console.log(`  ${String(i + 1).padStart(3)}  ${p ? `${clock(p.start)}  ${(p.end - p.start).toFixed(2)} s` : '—'.padEnd(17)}`
        + `   ${e ? `#${e.number} ${e.kind} ${e.text} (about ${roughLength(e).toFixed(1)} s)` : '—'}`);
    }
    return { name, ok: false };
  }
  const folders = { syllable: 'syllables', word: 'words', sentence: 'sentences' };
  kept.forEach((p, i) => {
    const e = expected[i];
    const length = p.end - p.start;
    const ratio = length / roughLength(e);
    if (e.kind !== 'syllable' && (ratio > 2.5 || ratio < 0.4)) {
      notes.push(`check ${clock(p.start)}: ${length.toFixed(2)} s for #${e.number} ${e.kind} ${e.text}, about ${roughLength(e).toFixed(1)} s expected`);
    }
    const folder = path.join(FOLDER, 'cut', folders[e.kind]);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `${fileName(e.id)}.wav`), writeWav(cleanPiece(samples, sampleRate, p), sampleRate));
  });
  console.log(`${header}: cut.`);
  notes.forEach((n) => console.log(`  ${n}`));
  return { name, ok: true };
}

function main() {
  const list = JSON.parse(fs.readFileSync(path.join(FOLDER, 'list.json'), 'utf8'));
  const batches = new Map();
  for (const group of Object.values(list)) for (const b of group) batches.set(batchKey(b.file), b);
  const skips = readSkips();
  const files = process.argv.length > 2 ? process.argv.slice(2)
    : fs.readdirSync(path.join(FOLDER, 'wav')).filter((f) => /\.wav$/i.test(f)).sort().map((f) => path.join(FOLDER, 'wav', f));
  const results = files.map((f) => cutBatch(f, batches, skips)).filter(Boolean);
  const failed = results.filter((r) => !r.ok).map((r) => r.name);
  console.log(`\n${results.length - failed.length} of ${results.length} batches cut${failed.length ? `; not cut: ${failed.join(', ')}` : ''}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
