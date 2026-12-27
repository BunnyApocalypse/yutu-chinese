// Plants small bugs in a file, one at a time, and runs the unit tests against
// each ("mutation testing"): a bug no test notices shows what the tests don't
// check. It changes copies in local/plant-bugs/, never the files themselves.
//
//   node scripts/plant-bugs.js                       the files in CHECKED
//   node scripts/plant-bugs.js src/merge.js          one of them
//   node scripts/plant-bugs.js src/words.js tests/words.test.js
//                                                    any file, with its tests
//
// Prints the bugs that got past the tests. Not each is a hole: some change
// nothing that matters (a time compared with < or <=).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const CHECKED = {
  'src/merge.js': ['merge', 'syncBatch', 'sync', 'randomSync'],
  'src/sync.js': ['sync', 'randomSync'],
  'src/syncBatch.js': ['syncBatch', 'sync', 'randomSync'],
  'src/scheduler.js': ['logic', 'merge', 'studyLog', 'ankiImport', 'skritterImport'],
  'src/studyLog.js': ['studyLog', 'randomSync'],
  'src/wordRecord.js': ['wordRecord', 'merge', 'randomSync'],
  'src/nextScreen.js': ['nextScreen'],
  'src/reviewHistory.js': ['reviewHistory'],
  'src/cardManager.js': ['cardManager', 'studyLog'],
  'src/session.js': ['logic', 'studyLog', 'cardCatalog', 'cardManager', 'otherScript', 'sentences'],
};

// What is changed: a pattern, and what is put in its place.
const CHANGES = [
  [/ === /g, ' !== '],
  [/ !== /g, ' === '],
  [/ < /g, ' <= '],
  [/ <= /g, ' < '],
  [/ > /g, ' >= '],
  [/ >= /g, ' > '],
  [/ && /g, ' || '],
  [/ \|\| /g, ' && '],
  [/ \+ 1\b/g, ' + 0'],
  [/ - 1\b/g, ' - 0'],
  [/\bMath\.max\(/g, 'Math.min('],
  [/\bMath\.min\(/g, 'Math.max('],
  [/\btrue\b/g, 'false'],
  [/\bfalse\b/g, 'true'],
  [/\.some\(/g, '.every('],
  [/\.every\(/g, '.some('],
  [/\bif \((?!!)/g, 'if (!'],
  [/\bcontinue;/g, ';'],
];

// Every changed version of a file: [{ line, was, now, text }].
function planted(text) {
  const lines = text.split('\n');
  const found = [];
  const add = (index, now) => {
    const changed = [...lines];
    changed[index] = now;
    found.push({ line: index + 1, was: lines[index].trim(), now: now.trim(), text: changed.join('\n') });
  };
  lines.forEach((line, index) => {
    if (/^\s*(\/\/|import |export const \w+ = \[?$)/.test(line)) {
      return;
    }
    const code = line.replace(/\s\/\/ .*$/, '');
    for (const [pattern, instead] of CHANGES) {
      for (const match of code.matchAll(pattern)) {
        add(index, line.slice(0, match.index) + instead + line.slice(match.index + match[0].length));
      }
    }
    // A whole step left out.
    if (/^\s+(await )?[\w.?]+\(.*\);$/.test(code) || /^\s+[\w.[\]]+ (\|\|=|&&=|\+=|=) [^{([]*;$/.test(code)) {
      add(index, '');
    }
  });
  return found;
}

// ---- Trying one ----

const FOLDER = 'local/plant-bugs';
const LINKED = ['node_modules', 'data', 'public', 'server', 'scripts', 'package.json', 'index.html'];

function makeCopy(number) {
  const folder = path.join(FOLDER, String(number));
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  for (const name of LINKED) {
    fs.symlinkSync(path.resolve(name), path.join(folder, name));
  }
  fs.cpSync('src', path.join(folder, 'src'), { recursive: true });
  fs.cpSync('tests', path.join(folder, 'tests'), { recursive: true, filter: (from) => !from.startsWith('tests/browser') });
  return folder;
}

// Whether the tests pass in a copy. One that takes a minute counts as
// noticed: it hangs. The test runner starts a process of its own for each
// test file, which goes on when only the runner is stopped (two did, for
// eleven hours and 9 GB, 2026-12-27): `detached` puts them in one group, and
// the minus sign stops the whole group.
const TIME_LIMIT_MS = Number(process.env.TIME_LIMIT_MS) || 60_000;
function passes(folder, tests) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', ...tests], {
      cwd: folder,
      env: { ...process.env, COUNT: process.env.COUNT ?? '40' },
      stdio: 'ignore',
      detached: true,
    });
    running.add(child.pid);
    const timer = setTimeout(() => process.kill(-child.pid, 'SIGKILL'), TIME_LIMIT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      running.delete(child.pid);
      resolve(code === 0);
    });
  });
}

// A group of its own is not stopped with this script (Ctrl+C), so it is here.
const running = new Set();
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    for (const pid of running) {
      process.kill(-pid, 'SIGKILL');
    }
    process.exit(1);
  });
}

const [file, ...tests] = process.argv.slice(2);
if (file && tests.length === 0 && !CHECKED[file]) {
  console.error(`Say which tests check ${file}.`);
  process.exit(2);
}
const jobs = file
  ? { [file]: tests.length > 0 ? tests : CHECKED[file].map((name) => `tests/${name}.test.js`) }
  : Object.fromEntries(Object.entries(CHECKED).map(([name, list]) => [name, list.map((test) => `tests/${test}.test.js`)]));

const copies = Array.from({ length: Number(process.env.LANES) || Math.max(1, Math.floor(os.availableParallelism() / 2)) }, (_, index) => makeCopy(index));
for (const [name, list] of Object.entries(jobs)) {
  if (!(await passes(copies[0], list))) {
    console.error(`${name}: its tests fail as it is.`);
    process.exitCode = 1;
    continue;
  }
  const original = fs.readFileSync(name, 'utf8');
  const all = planted(original);
  const waiting = [...all];
  const missed = [];
  await Promise.all(
    copies.map(async (folder) => {
      for (let bug = waiting.shift(); bug; bug = waiting.shift()) {
        fs.writeFileSync(path.join(folder, name), bug.text);
        if (await passes(folder, list)) {
          missed.push(bug);
        }
      }
      fs.writeFileSync(path.join(folder, name), original);
    }),
  );
  console.log(`\n${name}: ${all.length - missed.length} of ${all.length} noticed`);
  for (const bug of missed.sort((a, b) => a.line - b.line)) {
    console.log(`  ${bug.line}: ${bug.was}\n    → ${bug.now || '(left out)'}`);
  }
}
fs.rmSync(FOLDER, { recursive: true, force: true });
