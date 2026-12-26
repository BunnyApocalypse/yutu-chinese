// Random walks through the app as it is here, checked against rules after
// every action (`npm run walk`; the owner, 2026-12-26). The comparison with
// stable (run.js) can't see a bug both versions have; this can.
// docs: tests/browser/CLAUDE.md, "Walks by the rules".
//
//   npm run walk                     24 walks
//   npm run walk -- --walks 200      more
//   npm run walk -- --from 24        other walks: numbers 24 to 47
//   npm run walk -- --walk 7         walk 7 alone, saying each action
//   npm run walk -- --rough yes      impatient: buttons tapped twice at once,
//                                    the app closed right after a tap
//
// The rules are those of the comparison (broken in drive.js) and:
//   - no text that shows something went wrong making it (BAD_TEXT)
//   - always something to tap
//   - the screens are up to date: at the end of a walk each tab is read, the
//     app is started again, and it must say the same. One that kept an old
//     copy of the data doesn't
//   - an answer is saved once, with its card, however fast it was tapped and
//     even if the app was closed at that moment.
//
// The report and its pictures: local/compare/walks/.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PROJECT, FOLDER, servers, serve, open, restart, turn, act, broken } from './drive.js';
import { fill } from './page.js';
import { randomFrom, startingRecords, nextAction, kindOfWalk, lengthOfWalk, CHARACTERS } from './walk.js';
import { kindOf } from './differences.js';

const REPORT = path.join(FOLDER, 'walks');
const given = (name, otherwise) => {
  const place = process.argv.indexOf(`--${name}`);
  return place < 0 ? otherwise : process.argv[place + 1];
};
const one = given('walk', null);
const from = Number(one ?? given('from', 0));
const rough = given('rough', null) !== null;
const count = one === null ? Number(given('walks', 24)) : 1;
if (![from, count].every((number) => Number.isInteger(number) && number >= 0)) {
  console.error('--walk, --walks and --from take a whole number.');
  process.exit(2);
}

const look = async (page) => JSON.parse(await page.evaluate('compare.look().then(JSON.stringify)'));

// A value missing, a number that isn't one, a text with its place for a
// value left open, a key without a text.
const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object |Invalid Date|\bInfinity\b|\{\w+\}|^[a-z]+[A-Za-z]*\.[a-z]+[A-Z]\w*$/;

function brokenHere(page, action, before, now) {
  const found = broken(page, action, before, now);
  found.push(...now.lines.filter((line) => BAD_TEXT.test(line)).map((line) => `odd text: ${line.slice(0, 120)}`));
  // An answer: its review and its card are saved together, once.
  const had = before.saved.reviews;
  const answered = new Map();
  for (const [id, text] of Object.entries(now.saved.reviews)) {
    if (id in had) {
      continue;
    }
    const review = JSON.parse(text);
    if (answered.has(review.cardId)) {
      found.push(`one tap saved two reviews of ${review.cardId}`);
    }
    answered.set(review.cardId, review);
    const card = now.saved.cards[review.cardId] && JSON.parse(now.saved.cards[review.cardId]);
    if (!card || card.lastReviewedAt < review.time) {
      found.push(`the review of ${review.cardId} was saved without its card`);
    }
  }
  // (The menu is always there, so the screen itself must offer something.)
  if (now.studying.length > 0 && !now.screen.includes('pop-up') && !now.card && !now.writing) {
    const offered = now.tappable.filter(({ name }) => !/-tab$|^menu|^practice-button|^settings-button/.test(name));
    if (offered.length === 0) {
      found.push(`nothing to tap on ${now.screen}`);
    }
  }
  return found;
}

// What each tab says, line by line.
const TABS = ['progress-tab', 'decks-tab', 'words-tab'];
async function closePopUps(page) {
  while (await page.evaluate(`Boolean(document.querySelector('dialog[open]'))`)) {
    await act(page, { do: 'close' });
    await look(page);
  }
}

async function readTabs(page) {
  const read = {};
  await closePopUps(page);
  for (const id of TABS) {
    await act(page, { do: 'open', id });
    await look(page);
    // (A streak told on starting; and the time shown is not remembered.)
    await closePopUps(page);
    await page.evaluate(`document.querySelector('#progress-range [data-range]')?.click()`);
    // Until it says the same twice (Progress draws its charts one by one).
    let lines = null;
    for (let tries = 0; tries < 20; tries++) {
      const next = (await look(page)).lines;
      const working = await page.evaluate(`[...document.querySelectorAll('.working')].some((element) => element.getClientRects().length > 0)`);
      if (!working && JSON.stringify(next) === JSON.stringify(lines)) {
        break;
      }
      lines = next;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    read[id] = lines;
  }
  return read;
}

async function outOfDate(page) {
  const before = await readTabs(page);
  await restart(page);
  const after = await readTabs(page);
  const found = [];
  for (const id of TABS) {
    const only = (lines, others) => lines.filter((line) => !others.includes(line));
    const old = only(before[id], after[id]);
    const fresh = only(after[id], before[id]);
    if (old.length > 0 || fresh.length > 0) {
      found.push(`${id} was out of date: "${old.slice(0, 6).join(' | ')}" is "${fresh.slice(0, 6).join(' | ')}" once the app starts again`);
    }
  }
  return found;
}

// ---- A walk ----

const met = new Map();
let actions = 0;

async function note(page, found, where) {
  let picture = null;
  for (const rule of found) {
    const known = met.get(kindOf(rule));
    if (known) {
      known.times += 1;
      continue;
    }
    if (picture === null) {
      picture = `${String(met.size + 1).padStart(3, '0')}.png`;
      const { data } = await page.send('Page.captureScreenshot');
      fs.writeFileSync(path.join(REPORT, picture), Buffer.from(data, 'base64'));
    }
    met.set(kindOf(rule), { ...where, rule, picture, times: 1 });
  }
}

async function walk(page, number) {
  const random = randomFrom(number);
  await turn(page, false);
  await page.evaluate(fill(startingRecords(number, random)));
  await restart(page);
  page.errors.length = 0;
  let now = await look(page);
  let wide = false;
  const said = [];
  for (let step = 1; step <= lengthOfWalk(number); step++) {
    const names = new Set(now.tappable.map(({ name }) => name));
    let action = nextAction(number, random, now, names);
    if (action.do === 'turn') {
      wide = !wide;
      action.wide = wide;
    }
    if (action.do === 'draw') {
      const found = await page.evaluate(`compare.character(${JSON.stringify(CHARACTERS)})`);
      if (found) {
        action.medians = found.medians.slice(0, Math.ceil(found.medians.length * action.part));
        action.say = `write ${found.char}`;
      } else {
        action = names.has('skip-button') ? { do: 'tap', name: 'skip-button', say: 'skip the character' } : { do: 'open', id: 'review-tab', say: 'open Review' };
      }
    }
    const before = now;
    const hurry = rough && action.do === 'tap' ? random() : 1;
    if (hurry < 0.35) {
      action = { ...action, twice: true, say: `${action.say}, twice` };
    }
    await act(page, action);
    if (hurry > 0.9 && hurry < 1) {
      action = { ...action, say: `${action.say}, and close the app at once` };
      await restart(page);
    }
    now = await look(page);
    actions += 1;
    said.push(action.say);
    if (one !== null) {
      console.log(`${step}. ${action.say}  →  ${now.screen}`);
    }
    await note(page, brokenHere(page, action, before, now), { walk: number, step, said: said.slice(-6) });
  }
  await note(page, await outOfDate(page), { walk: number, step: 'end', said: said.slice(-6) });
}

// ---- All of them ----

const pages = [];
const stop = () => {
  pages.forEach((page) => page.close());
  servers.forEach((server) => server.kill());
};
process.on('SIGINT', () => {
  stop();
  process.exit(130);
});
let failed = false;
try {
  const started = Date.now();
  fs.rmSync(REPORT, { recursive: true, force: true });
  fs.mkdirSync(REPORT, { recursive: true });
  // 400 MB a browser, half of what is free, as tests/browser/run.js counts.
  const fits = Math.floor((os.freemem() / 2 ** 20) * 0.5 / 400);
  const lanes = Math.min(count, Number(process.env.LANES) || Math.max(1, Math.min(os.availableParallelism() - 2, fits)));
  const url = await serve(PROJECT, 'walk', 9400 + (process.pid % 500));
  console.log(`${count} walks, ${lanes} at a time.`);
  let next = from;
  await Promise.all(Array.from({ length: lanes }, async () => {
    const page = await open(url);
    pages.push(page);
    while (next < from + count) {
      const number = next++;
      try {
        await walk(page, number);
      } catch (error) {
        failed = true;
        console.log(`walk ${number} (${kindOfWalk(number)}) could not go on: ${error.message.slice(0, 600)}`);
      }
    }
  }));
  const lines = [`# ${count} walks (${from} to ${from + count - 1}), ${actions} actions, ${Math.round((Date.now() - started) / 1000)} s: ${met.size} rules broken`, ''];
  for (const { walk: number, step, said, rule, picture, times } of met.values()) {
    lines.push(`- **Walk ${number}, action ${step}** (${picture}${times > 1 ? `, ${times} times in all` : ''}): ${rule}`, `  - after: ${said.join('; ')}`);
  }
  fs.writeFileSync(path.join(REPORT, 'report.md'), lines.join('\n') + '\n');
  console.log(`\n${lines.join('\n')}\n\nIn ${path.join(REPORT, 'report.md')}. A walk again: npm run walk -- --walk <number>`);
} catch (error) {
  console.error(error);
  failed = true;
} finally {
  stop();
}
process.exit(failed || met.size > 0 ? 1 : 0);
