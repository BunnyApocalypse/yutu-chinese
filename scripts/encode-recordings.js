// Turns the cut recordings (local/recording/cut/, made by cut-recordings.js)
// into the MP3 files the app plays, in data/audio-yutu/.
//
//   node scripts/encode-recordings.js [syllables|words|sentences]
//
// With no argument it does the syllables, the only kind the app uses so far.
// It needs ffmpeg, a free program for converting sound files, installed on
// the computer (the owner agreed, 2026-12-14); it is used only here, by hand,
// never by the app. The files are like the existing recordings
// (data/audio-cmn): MP3 at 64 kbit/s, 48 kHz, one channel, nothing written
// in them but the sound.
//
// It reads local/recording/ from the folder it is run in and writes into the
// repository this script belongs to, so it can be run from the main checkout
// for a worktree's script.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const kind = process.argv[2] || 'syllables';
if (!['syllables', 'words', 'sentences'].includes(kind)) {
  console.error(`Unknown kind "${kind}": syllables, words or sentences.`);
  process.exit(1);
}
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join('local/recording/cut', kind);
const to = path.join(repository, 'data/audio-yutu', kind);
fs.mkdirSync(to, { recursive: true });

const files = fs.readdirSync(from).filter((f) => f.endsWith('.wav')).sort();
for (const file of files) {
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', path.join(from, file),
    '-ac', '1', '-ar', '48000',
    '-codec:a', 'libmp3lame', '-b:a', '64k',
    '-map_metadata', '-1', // no tags (title, software) in the file
    path.join(to, file.replace(/\.wav$/, '.mp3')),
  ]);
}
console.log(`${files.length} ${kind} written to ${path.relative(process.cwd(), to)}.`);
