// One random walk, worked out from its number: the words it starts with, and
// each next action from what is on the screen. The same number gives the same
// walk every time.

import fs from 'node:fs';
import { START } from './page.js';

const DAY = 24 * 60 * 60 * 1000;

// Random numbers from 0 to 1 from a seed (the "mulberry32" recipe).
export function randomFrom(seed) {
  let state = Math.imul(seed + 1, 0x9e3779b1);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What a walk is mostly about, taking turns.
//   ends:     few cards, straight through to the end of Review and Learn
//   study:    Review and Learn, wandering
//   settings: Settings, looking at the cards in between
//   words:    the Decks and Words tabs, a word's page, adding and editing
export const KINDS = ['ends', 'study', 'settings', 'words'];
export const kindOfWalk = (number) => KINDS[number % KINDS.length];
// How many actions it has: a change in Settings takes little time.
export const lengthOfWalk = (number) => (kindOfWalk(number) === 'settings' ? 80 : 40);

const WORDS = fs
  .readFileSync(new URL('../../words.tsv', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '')
  .map((line) => line.split('\t'));
export const CHARACTERS = [...new Set(WORDS.flatMap(([simplified, traditional]) => [...traditional, ...simplified]))];

// The records a walk starts with.
export function startingRecords(number, random) {
  const kind = kindOfWalk(number);
  const few = kind === 'ends';
  const learnedCount = few ? 2 + Math.floor(random() * 4) : 8 + Math.floor(random() * 50);
  const words = [];
  const cards = [];
  WORDS.forEach(([simplified, traditional, pinyin, definition], index) => {
    const id = `${traditional}|${pinyin}`;
    const word = { id, traditional, simplified, pinyin, definition, decks: ['chinese'], order: index, addedAt: START - 200 * DAY };
    if (index < learnedCount) {
      word.learnedAt = START - 100 * DAY;
      const leech = random() < 0.15;
      ['meaning', 'pinyin', 'tone', 'writing'].forEach((type, place) => {
        const due = START + (random() < (few ? 0.35 : 0.4) ? -1 : 1) * Math.ceil(random() * 20) * DAY;
        const last = START - (10 + place) * DAY;
        cards.push({
          id: `${id}#${type}`, wordId: id, type, due, firstReviewedAt: START - 100 * DAY, lastReviewedAt: last,
          fsrsState: { due: new Date(due).toISOString(), stability: 10 + place, difficulty: 5, elapsed_days: 10, scheduled_days: 10, learning_steps: 0, reps: 9, lapses: leech ? 9 : 1, state: 2, last_review: new Date(last).toISOString() },
        });
      });
    }
    words.push(word);
  });
  const settings = {
    welcomeDone: true,
    tipsOn: false,
    script: random() < 0.5 ? 'traditional' : 'simplified',
    bothScripts: random() < 0.7,
    pronunciation: random() < 0.5 ? 'mainland' : 'mainlandOnly',
    otherScript: random() < 0.5 ? 'all' : 'off',
    reviewStart: random() < 0.5,
    lessons: random() < 0.8,
    streaks: random() < 0.3,
    newWordsPerDay: 1 + Math.floor(random() * 3),
    sound: 'tap',
  };
  return {
    words,
    cards,
    decks: [{ id: 'chinese', name: 'Chinese 中文', parentId: null, order: -1 }],
    settings: Object.entries(settings).map(([key, value]) => ({ key, value })),
  };
}

// Never tapped: what leaves the app, asks the browser or the computer for
// something, syncs, needs a file, or starts the app in another language.
// (The menu's entries are opened by `open` below.)
const LEFT_ALONE = /^(menu-button|settings-close|group=settings-(data|help|testing)|update-button|storage-|install|keep-|save-audio|export|import|anki-|skritter-|list-file|sync-|backup-|feedback|settings-feedback|whats-new-feedback|error-|about-site|language-select|pseudo|swipe-readout|record-raw|raw-input|leniency|tester|leech-prompt|welcome-(join|scan|copy|file|print|sync|code)|pill|start-level|other-level|ready-entry|play|basics-play|listen|animate|"?sync)|data-play|data-list|pill|print|sync/i;
// Gets on with studying.
const ONWARD = /^(grade|next-button|lesson-next|skip-lesson|review-all-button|learn-next|review-now|learn-forms|practice-round|practice-all|round-back|review-more|look-back|traced-right|skip-trace|tone-skip)/;
const TYPED_NUMBERS = ['', '-5', '0', '1', '2', '3', '3.5', '12', '30', '51', '500', '99999'];
const TYPED_TEXT = ['', '学', '學', '你好', 'ni3 hao3', 'xue', '我喜欢喝茶。', 'tea', ' ', '???', '龍', 'a very long text that goes on and on for quite a while'];

// The next action: { say, do: 'tap' | 'choose' | 'type' | 'open' | 'card' | 'draw' | 'close' | 'later' | 'restart' | 'turn', … }
// seen: what the test version shows (page.js); shared: the names of the
// controls that can be tapped in both.
export function nextAction(number, random, seen, shared) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const kind = kindOfWalk(number);
  const inPopUp = seen.screen.includes('pop-up');
  const controls = seen.tappable.filter(({ name }) => shared.has(name) && !LEFT_ALONE.test(name));

  const use = (control) => {
    if (control.kind === 'select') {
      const option = Math.floor(random() * control.options);
      return { do: 'choose', name: control.name, option, say: `choose option ${option + 1} of ${control.name}` };
    }
    if (control.kind === 'number' || control.kind === 'text') {
      const value = pick(control.kind === 'number' ? TYPED_NUMBERS : TYPED_TEXT);
      return { do: 'type', name: control.name, value, say: `type "${value}" in ${control.name}` };
    }
    return { do: 'tap', name: control.name, say: `tap ${control.name}` };
  };
  const open = (id, say) => ({ do: 'open', id, say });

  // Now and then, whatever is up.
  const chance = random();
  if (chance < 0.015) return { do: 'restart', say: 'close the app and open it again' };
  if (chance < 0.025) return { do: 'later', ms: pick([4 * 60e3, 3 * 3600e3, DAY]), say: 'come back later' };
  if (chance < 0.035) return { do: 'turn', say: 'turn the screen' };

  if (inPopUp) {
    const inSettings = seen.screen.includes('settings-panel');
    if (controls.length === 0 || random() < (inSettings ? 0.04 : 0.2)) return { do: 'close', say: 'close the pop-up' };
    // In Settings mostly the settings, not the buttons around them.
    const settings = inSettings ? controls.filter((control) => control.kind !== 'button') : [];
    return use(pick(settings.length > 0 && random() < 0.75 ? settings : controls));
  }
  if (kind === 'settings' && random() < 0.5) return open('settings-button', 'open Settings');
  if (kind === 'words' && random() < (seen.studying.length > 0 ? 0.35 : 0.06)) {
    const id = pick(['decks-tab', 'words-tab']);
    return open(id, `open ${id === 'decks-tab' ? 'Decks' : 'Words'}`);
  }
  if (random() < 0.04) {
    const id = pick(['review-tab', 'learn-tab', 'decks-tab', 'words-tab', 'progress-tab', 'practice-button']);
    return open(id, `open ${id}`);
  }
  if (kind !== 'words' && seen.studying.length === 0 && random() < 0.3) return open('review-tab', 'open Review');

  const onward = controls.filter(({ name }) => ONWARD.test(name));
  if (seen.writing && onward.length === 0 && random() < 0.8) {
    // Some with a wrong stroke first, some left half written.
    return { do: 'draw', wrong: random() < 0.2, part: random() < 0.15 ? 0.5 : 1, say: 'write the character' };
  }
  if (onward.length > 0 && random() < (kind === 'ends' ? 0.93 : 0.75)) return use(pick(onward));
  if (seen.card && random() < (kind === 'ends' ? 0.75 : 0.5)) return { do: 'card', say: 'tap the card' };
  return controls.length > 0 ? use(pick(controls)) : open('review-tab', 'open Review');
}
