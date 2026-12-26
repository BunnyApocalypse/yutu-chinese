// Compares the app as it is here with the stable version (`npm run compare`;
// the owner, 2026-12-26, after the same was done by hand that day): the same
// random actions in both, side by side, and what is on the screen and in the
// database compared after each. Whatever differs is either meant or a bug.
// docs: tests/browser/CLAUDE.md, "Comparing with stable".
//
//   npm run compare                      24 walks against origin/stable
//   npm run compare -- --walks 100       more
//   npm run compare -- --from 24         other walks: numbers 24 to 47
//   npm run compare -- --walk 7          walk 7 alone, saying each action
//   npm run compare -- --against 1a2b3c  against another version
//
// The report and its pictures: local/compare/report/. Ends with an error if
// a rule is broken in the version here (RULES below), not for differences.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, APP_STARTED, waitForReload } from '../harness.js';
import { FIXED, START, fill } from './page.js';
import { randomFrom, startingRecords, nextAction, kindOfWalk, lengthOfWalk, CHARACTERS } from './walk.js';
import { differences, kindOf } from './differences.js';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const FOLDER = path.join(PROJECT, 'local', 'compare');
const REPORT = path.join(FOLDER, 'report');

const given = (name, otherwise) => {
  const place = process.argv.indexOf(`--${name}`);
  return place < 0 ? otherwise : process.argv[place + 1];
};
const one = given('walk', null);
const from = Number(one ?? given('from', 0));
const count = one === null ? Number(given('walks', 24)) : 1;
const against = given('against', 'origin/stable');
if (![from, count].every((number) => Number.isInteger(number) && number >= 0)) {
  console.error('--walk, --walks and --from take a whole number.');
  process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const git = (...words) => execFileSync('git', words, { cwd: PROJECT, encoding: 'utf8', maxBuffer: 1e9 }).trim();

// ---- The stable version, unpacked beside this one ----

// Kept from one run to the next, by its commit. Returns its folder.
function unpack(commit) {
  const folder = path.join(FOLDER, 'versions', commit.slice(0, 12));
  if (fs.existsSync(path.join(folder, 'ready'))) {
    return folder;
  }
  console.log(`Unpacking ${against} (${commit.slice(0, 8)})…`);
  // Only the last one is kept (each has 40 MB of stroke data).
  fs.rmSync(path.join(FOLDER, 'versions'), { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const archive = path.join(FOLDER, 'version.tar');
  git('archive', '-o', archive, commit);
  execFileSync('tar', ['-xf', archive, '-C', folder]);
  fs.rmSync(archive);
  // The packages installed here, and the recordings, which aren't compared.
  fs.symlinkSync(fs.realpathSync(path.join(PROJECT, 'node_modules')), path.join(folder, 'node_modules'));
  fs.symlinkSync(path.join(PROJECT, 'public', 'audio'), path.join(folder, 'public', 'audio'));
  execFileSync(process.execPath, ['scripts/copy-char-data.js'], { cwd: folder });
  fs.writeFileSync(path.join(folder, 'ready'), '');
  return folder;
}

// ---- Serving and opening the two ----

const servers = [];
async function serve(folder, name, port) {
  const server = spawn(process.execPath, [path.join(PROJECT, 'tests/browser/compare/serve.js'), String(port), path.join(FOLDER, `vite-${name}`)], {
    cwd: folder,
    // Never a real sync server.
    env: { ...process.env, VITE_SYNC_SERVER: 'http://127.0.0.1:9' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  servers.push(server);
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('exit', () => reject(new Error(`The server for ${name} did not start.`)));
  });
  return `http://127.0.0.1:${port}/`;
}

async function open(url) {
  const page = await launchBrowser();
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FIXED });
  await page.send('Page.navigate', { url });
  await waitForReload(page, APP_STARTED, 60000);
  return page;
}

const restart = async (page) => {
  await page.evaluate('window.loadedBefore = true');
  await page.send('Page.reload');
  await waitForReload(page);
};
const turn = (page, wide) =>
  page.send('Emulation.setDeviceMetricsOverride', { width: wide ? 1000 : 393, height: 800, deviceScaleFactor: 1, mobile: true });

// ---- Doing one action in one page ----

// Returns false if what was to be tapped had gone meanwhile.
// medians: the strokes to write, the same in both versions.
async function draw(page, medians, wrong) {
  const area = await page.evaluate(`(() => { const box = document.getElementById('writing-area').getBoundingClientRect(); return { x: box.x, y: box.y, size: box.width }; })()`);
  // Where Hanzi Writer puts the character (drawStroke in harness.js).
  const padding = area.size * 0.06;
  const scale = (area.size - 2 * padding) / 1024;
  const strokes = wrong ? [[[512, 850], [512, 400], [512, -50]], ...medians] : medians;
  for (const stroke of strokes) {
    const points = stroke.map(([x, y]) => ({ x: area.x + padding + x * scale, y: area.y + padding + (900 - y) * scale }));
    const mouse = (type, point, more) => page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', ...more });
    await mouse('mousePressed', points[0], { clickCount: 1 });
    for (let index = 1; index < points.length; index++) {
      const [a, b] = [points[index - 1], points[index]];
      await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { buttons: 1 });
      await mouse('mouseMoved', b, { buttons: 1 });
    }
    await mouse('mouseReleased', points.at(-1), { clickCount: 1 });
    await page.evaluate('compare.quiet(30, 1500)');
  }
}

async function act(page, action) {
  const name = JSON.stringify(action.name);
  const told = `for (const type of ['input', 'change']) element.dispatchEvent(new Event(type, { bubbles: true }));`;
  switch (action.do) {
    case 'restart':
      await restart(page);
      return true;
    case 'turn':
      await turn(page, action.wide);
      return true;
    case 'draw':
      if (action.medians) {
        await draw(page, action.medians, action.wrong);
      }
      return true;
  }
  const inPage = {
    tap: `element.click();`,
    choose: `element.selectedIndex = ${action.option}; ${told}`,
    type: `element.value = ${JSON.stringify(action.value)}; ${told}`,
    open: `const tab = document.getElementById('${action.id}'); if (!tab.hidden) tab.click();`,
    card: `for (const type of ['pointerdown', 'pointerup']) document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true }));`,
    close: `[...document.querySelectorAll('dialog[open]')].at(-1).close();`,
    later: `compare.tick(${action.ms}); document.dispatchEvent(new Event('visibilitychange'));`,
  }[action.do];
  // Two seconds go by with every action.
  return page.evaluate(`(() => {
    compare.tick(2000);
    const element = ${action.name === undefined ? 'null' : `compare.find(${name})`};
    if (${action.name !== undefined} && !element) return false;
    ${inPage}
    return true;
  })()`);
}

// ---- Rules that must hold in any version ----

// Returns what is broken, as sentences.
function broken(page, action, before, now) {
  const found = [];
  found.push(...page.errors.splice(0).map((error) => `the page threw an error: ${error.slice(0, 500)}`));
  const old = action.do === 'restart' ? 0 : before.failures.length;
  found.push(...now.failures.slice(old).map((error) => `something failed unseen: ${error.slice(0, 500)}`));
  if (now.screen.includes('error-dialog')) {
    found.push('the error message came up');
  }
  if (now.studying.length > 1) {
    found.push(`${now.studying.length} study screens at once: ${now.studying.join(', ')}`);
  }
  if (Object.keys(before.saved.reviews).some((id) => !(id in now.saved.reviews))) {
    found.push('a review was deleted');
  }
  if (before.practice && now.practice && Object.keys(now.saved.reviews).length > Object.keys(before.saved.reviews).length) {
    found.push('practice saved a review');
  }
  if (action.do === 'restart') {
    const kept = differences({ ...now, screen: '', lines: [], controls: [], saved: before.saved }, { ...now, screen: '', lines: [], controls: [] })
      .filter((line) => /saved.*: (words|cards|reviews|decks) /.test(line));
    found.push(...kept.map((line) => `starting again changed what is saved: ${line.replace('in stable', 'before').replace('in test', 'after')}`));
  }
  return found;
}

// ---- A walk in both ----

// Kind of difference (or broken rule) → { example, walk, action, say, times, picture }
const met = new Map();
const rules = new Map();
let compared = 0;
let pictures = 0;
const partings = [];

const look = async (page) => JSON.parse(await page.evaluate('compare.look().then(JSON.stringify)'));
const lookAtBoth = (pair) => Promise.all(pair.map(look));

async function picture(pair) {
  pictures += 1;
  const name = String(pictures).padStart(3, '0');
  for (const [index, side] of ['stable', 'test'].entries()) {
    const { data } = await pair[index].send('Page.captureScreenshot');
    fs.writeFileSync(path.join(REPORT, `${name}-${side}.png`), Buffer.from(data, 'base64'));
  }
  return name;
}

function note(map, kind, entry) {
  const known = map.get(kind);
  if (known) {
    known.times += 1;
    return false;
  }
  map.set(kind, { ...entry, times: 1 });
  return true;
}

async function walk(pair, number) {
  const random = randomFrom(number);
  const records = startingRecords(number, random);
  await Promise.all(pair.map(async (page) => {
    await turn(page, false);
    await page.evaluate(fill(records));
    await restart(page);
    page.errors.length = 0;
  }));
  let [stable, test] = await lookAtBoth(pair);
  let action = { do: 'start', say: 'start' };
  let before = [stable, test];
  let wide = false;
  let done = [true, true];
  // Differences up since before are not told again.
  let standing = new Set();

  for (let step = 0; step <= lengthOfWalk(number); step++) {
    if (step > 0) {
      const inStable = new Set(stable.tappable.map(({ name }) => name));
      action = nextAction(number, random, test, inStable);
      if (action.do === 'turn') {
        wide = !wide;
        action.wide = wide;
      }
      if (action.do === 'draw') {
        const found = await pair[1].evaluate(`compare.character(${JSON.stringify(CHARACTERS)})`);
        if (found) {
          action.medians = found.medians.slice(0, Math.ceil(found.medians.length * action.part));
          action.say = `write ${found.char}${action.wrong ? ' after a wrong stroke' : ''}${action.part < 1 ? ', half' : ''}`;
        } else {
          // Nothing to write, or a word added on the way: past it.
          action = test.tappable.some(({ name }) => name === 'skip-button') && inStable.has('skip-button')
            ? { do: 'tap', name: 'skip-button', say: 'skip the character' }
            : { do: 'open', id: 'review-tab', say: 'open Review' };
        }
      }
      before = [stable, test];
      done = await Promise.all(pair.map((page) => act(page, action)));
      [stable, test] = await lookAtBoth(pair);
    }
    if (one !== null) {
      console.log(`${step}. ${action.say}  →  ${test.screen}`);
    }
    const where = { walk: number, step, say: action.say };

    // Something one page was only slower to show is there a moment later.
    let found = differences(stable, test);
    // (One up since before is known to stay.)
    const isNew = (difference) => !standing.has(kindOf(difference));
    for (let again = 0; again < 3 && found.some(isNew); again++) {
      await sleep(400);
      [stable, test] = await lookAtBoth(pair);
      found = differences(stable, test);
    }
    if (done[0] !== done[1]) {
      found.push(`${action.name} had gone in ${done[0] ? 'test' : 'stable'} only`);
    }
    compared += 1;
    let taken = null;
    for (const difference of found) {
      if (isNew(difference) && note(met, kindOf(difference), { ...where, example: difference })) {
        taken ??= await picture(pair);
        met.get(kindOf(difference)).picture = taken;
      }
    }
    standing = new Set(found.map(kindOf));

    const inStable = new Set(broken(pair[0], action, before[0], stable).map(kindOf));
    for (const rule of broken(pair[1], action, before[1], test)) {
      if (note(rules, kindOf(rule), { ...where, example: rule, old: inStable.has(kindOf(rule)) })) {
        rules.get(kindOf(rule)).picture = taken ?? await picture(pair);
      }
    }
    // Past this point the two would only be at different things.
    if (stable.screen !== test.screen) {
      partings.push(number);
      return;
    }
  }
}

// ---- The report ----

function report(commit, seconds) {
  const lines = [`# Stable (${commit.slice(0, 8)}) against the version here`, ''];
  const line = `${count} walks (${from} to ${from + count - 1}), ${compared} actions compared, ${Math.round(seconds)} s.`;
  lines.push(line, '');
  // Those first met at the same moment together, under one heading.
  const tell = (map) => {
    const moments = Map.groupBy(map.values(), (entry) => entry.picture);
    for (const [name, entries] of moments) {
      const { walk: number, step, say } = entries[0];
      lines.push(`**Walk ${number}, action ${step}: ${say}** (${name}-stable.png, ${name}-test.png)`, '');
      lines.push(...entries.map(({ example, old, times }) => `- ${example}${old ? ' (in stable too)' : ''}${times > 1 ? ` (${times} times in all)` : ''}`), '');
    }
  };
  lines.push(`## Rules broken: ${rules.size}`, '');
  tell(rules);
  lines.push(`## Differences: ${met.size}`, '');
  tell(met);
  if (partings.length > 0) {
    lines.push(`Walks stopped early, the two being on different screens: ${partings.sort((a, b) => a - b).join(', ')}.`, '');
  }
  fs.writeFileSync(path.join(REPORT, 'report.md'), lines.join('\n'));
  console.log(`\n${lines.slice(2).join('\n')}`);
  console.log(`In ${path.join(REPORT, 'report.md')}. A walk again, saying each action: npm run compare -- --walk <number>`);
}

// ---- All of it ----

const pages = [];
let failed = false;
const stop = () => {
  pages.forEach((page) => page.close());
  servers.forEach((server) => server.kill());
};
process.on('SIGINT', () => {
  stop();
  process.exit(130);
});
try {
  const started = Date.now();
  if (against.startsWith('origin/')) {
    try {
      git('fetch', '--quiet', 'origin');
    } catch {
      console.log(`Could not fetch; comparing with ${against} as last fetched.`);
    }
  }
  const commit = git('rev-parse', `${against}^{commit}`);
  const stableFolder = unpack(commit);
  fs.rmSync(REPORT, { recursive: true, force: true });
  fs.mkdirSync(REPORT, { recursive: true });
  // Two browsers side by side in each lane; as run.js counts memory: 400 MB
  // each, half of what is free.
  const lanes = Math.min(count, Number(process.env.LANES) || Math.max(1, Math.min(Math.floor(os.availableParallelism() / 2), Math.floor((os.freemem() / 2 ** 20) * 0.5 / 800))));
  const port = 7300 + (process.pid % 1000) * 2;
  const urls = await Promise.all([serve(stableFolder, 'stable', port), serve(PROJECT, 'test', port + 1)]);
  console.log(`${count} walks, ${lanes} at a time.`);
  let next = from;
  await Promise.all(Array.from({ length: lanes }, async () => {
    const pair = await Promise.all(urls.map(open));
    pages.push(...pair);
    while (next < from + count) {
      const number = next++;
      const time = Date.now();
      try {
        await walk(pair, number);
        console.log(`walk ${number} (${kindOfWalk(number)}): ${((Date.now() - time) / 1000).toFixed(0)} s`);
      } catch (error) {
        failed = true;
        console.log(`walk ${number} (${kindOfWalk(number)}) could not go on: ${error.message.slice(0, 600)}`);
      }
    }
  }));
  report(commit, (Date.now() - started) / 1000);
} catch (error) {
  console.error(error);
  failed = true;
} finally {
  stop();
}
process.exit(failed || rules.size > 0 ? 1 : 0);
