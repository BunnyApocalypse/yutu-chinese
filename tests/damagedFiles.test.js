// Damaged files ("fuzzing"): Anki and Skritter files cut off, with bytes
// changed, emptied or missing, as a broken download leaves them. Each must be
// read as it was or refused with a reason the learner can read, never come in
// with something changed. And backups the app could not start with.
//
// More of them: COUNT=2000 node --test tests/damagedFiles.test.js

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import initSqlJs from 'sql.js';

import { openAnkiFile, readCollection } from '../src/ankiFile.js';
import { readSkritterExport } from '../src/skritterImport.js';
import { checkBackup } from '../src/backup.js';
import { t } from '../src/text.js';
import { makeRandom } from './fixtures/randomDevices.js';
import { twoDevices } from './fixtures/devices.js';

const SQL = await initSqlJs();
const COUNT = Number(process.env.COUNT ?? 60);

function damaged(bytes, seed) {
  const random = makeRandom(seed);
  const below = (count) => Math.floor(random() * count);
  const at = below(bytes.length);
  const copy = new Uint8Array(bytes);
  switch (below(4)) {
    case 0: // cut off
      return copy.slice(0, at);
    case 1: // a few bytes changed
      for (let count = 1 + below(4); count > 0; count--) {
        copy[below(copy.length)] = below(256);
      }
      return copy;
    case 2: // a stretch emptied
      return copy.fill(0, at, at + below(2000));
    default: // a piece missing
      return new Uint8Array([...copy.slice(0, at), ...copy.slice(at + 1 + below(300))]);
  }
}

async function readAnki(bytes) {
  const db = await openAnkiFile(bytes, SQL);
  try {
    return readCollection(db);
  } finally {
    db.close();
  }
}

const REASONS = ['ankiFile.notZip', 'ankiFile.damaged', 'ankiFile.packing', 'ankiFile.noCollection', 'skritter.notAnExport'].map((key) => t(key));

const FILES = {
  'anki/legacy.apkg': readAnki,
  'anki/new.apkg': readAnki,
  'anki/shared.apkg': readAnki,
  'anki/whole.colpkg': readAnki,
  // The study itself; the word lists beside it may be missing, and are taken
  // to be when it is their name in the zip that was damaged.
  'skritter/export.zip': async (bytes) => {
    const { items, activities } = await readSkritterExport(bytes);
    return { items, activities };
  },
};

for (const [name, read] of Object.entries(FILES)) {
  test(`a damaged ${name} is read as it was, or refused with a reason`, async () => {
    const bytes = new Uint8Array(fs.readFileSync(`tests/fixtures/${name}`));
    const whole = await read(bytes);
    let refused = 0;
    for (let seed = 1; seed <= COUNT; seed++) {
      let contents;
      try {
        contents = await read(damaged(bytes, seed));
      } catch (error) {
        assert.ok(REASONS.includes(error.message), `seed ${seed}: "${error.message}"`);
        refused++;
        continue;
      }
      // (An older layout in the same file may be read when the newer one's
      // name is what was damaged; Anki leaves only a note in it.)
      if (contents.notes?.length !== 1) {
        assert.deepEqual(contents, whole, `seed ${seed} came in changed`);
      }
    }
    assert.ok(refused > 0);
  });
}

test('a backup with a word that would stop Review is refused; one only odd is not', () => {
  const backup = () => structuredClone({ format: 'hanzi-trainer-backup', version: 2, ...twoDevices().mine });
  checkBackup(backup());
  const withWord = (changes) => {
    const data = backup();
    Object.assign(data.words[0], changes);
    return () => checkBackup(data);
  };
  assert.throws(withWord({ traditional: undefined }), { textKey: 'backup.recordWithoutKey' });
  assert.throws(withWord({ pinyin: 7 }), { textKey: 'backup.recordWithoutKey' });
  assert.doesNotThrow(withWord({ pinyin: undefined }));
  assert.doesNotThrow(withWord({ definition: undefined, somethingElse: 1 }));
});
