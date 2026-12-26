// Tests for src/studyScreen.js: one screen at a time, each with only its own
// buttons, whatever was up before. The page's elements are plain objects.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { createStudyScreen } from '../src/studyScreen.js';

function element(more = {}) {
  const classes = new Set();
  const listeners = {};
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    scrollWidth: 0,
    clientWidth: 0,
    classList: {
      contains: (name) => classes.has(name),
      remove: (name) => classes.delete(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    },
    setAttribute() {},
    replaceChildren(...children) {
      this.children = children;
    },
    focus() {},
    addEventListener: (type, listener) => (listeners[type] = listener),
    fire: (type) => listeners[type]({ preventDefault() {} }),
    ...more,
  };
}

const NAMES = ['reviewNow', 'learnNext', 'learnForms', 'practiceRound', 'addWords', 'more'];

function setUp() {
  const parts = {
    buttons: Object.fromEntries(NAMES.map((name) => [name, element()])),
    limitButtons: [20, 50, 100].map((limit) => element({ dataset: { limit: String(limit) } })),
  };
  for (const name of ['page', 'studyArea', 'typeElement', 'learnStrip', 'donePanel', 'doneMessage', 'startPanel', 'startCount', 'allButton', 'otherButton', 'otherForm', 'otherInput']) {
    parts[name] = element();
  }
  return { parts, screen: createStudyScreen(parts) };
}

// Everything that shows, for comparing whole screens.
const showing = ({ buttons, page, ...parts }) => ({
  panels: ['studyArea', 'donePanel', 'startPanel', 'learnStrip'].filter((name) => !parts[name].hidden),
  buttons: NAMES.filter((name) => !buttons[name].hidden),
  focused: page.classList.contains('focused'),
  summary: page.classList.contains('learn-summary'),
});

const SCREENS = {
  card: (screen) => screen.card(),
  ask: (screen) => screen.ask({ total: 60, heading: '60 cards', all: 'All', choose() {} }),
  endOfReview: (screen) => screen.end({ message: 'All done', buttons: { learnNext: 'Learn', learnForms: true, practiceRound: 'Practice' } }),
  summary: (screen) => screen.end({ message: 'Learned', summary: true, buttons: { reviewNow: true, learnNext: { text: 'More', main: false } } }),
  away: (screen) => screen.away(),
};

test('each screen looks the same whatever was up before', () => {
  for (const [name, show] of Object.entries(SCREENS)) {
    const alone = setUp();
    show(alone.screen);
    for (const [before, showBefore] of Object.entries(SCREENS)) {
      const { parts, screen } = setUp();
      showBefore(screen);
      screen.strip({ label: '', boxes: [] });
      show(screen);
      assert.deepEqual(showing(parts), showing(alone.parts), `${name} after ${before}`);
    }
  }
});

test('one panel shows, and only a card puts the name and counts away', () => {
  const expected = { card: 'studyArea', ask: 'startPanel', endOfReview: 'donePanel', summary: 'donePanel', away: 'studyArea' };
  for (const [name, show] of Object.entries(SCREENS)) {
    const { parts, screen } = setUp();
    show(screen);
    assert.deepEqual(showing(parts).panels, [expected[name]], name);
    assert.equal(showing(parts).focused, name === 'card', name);
    assert.equal(screen.isSummary(), name === 'summary', name);
  }
});

test('an end shows the buttons named, with their texts, and the main one', () => {
  const { parts, screen } = setUp();
  SCREENS.summary(screen);
  assert.deepEqual(showing(parts).buttons, ['reviewNow', 'learnNext']);
  assert.equal(parts.buttons.learnNext.textContent, 'More');
  assert.equal(parts.buttons.learnNext.classList.contains('primary'), false);
  screen.end({ message: '', buttons: { learnNext: 'Learn', more: false, learnForms: { fill: (button) => (button.textContent = 'Forms') } } });
  assert.deepEqual(showing(parts).buttons, ['learnNext', 'learnForms']);
  assert.equal(parts.buttons.learnNext.classList.contains('primary'), true);
  assert.equal(parts.buttons.learnForms.textContent, 'Forms');
  assert.throws(() => screen.end({ message: '', buttons: { learnNxt: true } }), /learnNxt/);
});

test('an end says whether it has just come up, also after between()', () => {
  const { screen } = setUp();
  screen.card();
  assert.equal(SCREENS.endOfReview(screen), true);
  screen.between();
  assert.equal(SCREENS.endOfReview(screen), false);
});

test('between two screens nothing can be tapped, and the panel stays', () => {
  const { parts, screen } = setUp();
  SCREENS.endOfReview(screen);
  screen.between();
  assert.deepEqual(showing(parts), { panels: ['donePanel'], buttons: [], focused: false, summary: false });
});

test('asking how many offers only smaller numbers, and tells the one chosen', () => {
  const { parts, screen } = setUp();
  assert.equal(screen.smallestLimit, 20);
  const chosen = [];
  screen.ask({ total: 50, heading: '50 cards', all: 'All', choose: (limit) => chosen.push(limit) });
  assert.deepEqual(parts.limitButtons.map((button) => button.hidden), [false, true, true]);
  parts.limitButtons[0].fire('click');
  parts.allButton.fire('click');
  parts.otherButton.fire('click');
  assert.equal(parts.otherForm.hidden, false);
  // The same screen again, while a number is typed.
  screen.between();
  screen.ask({ total: 51, heading: '51 cards', all: 'All', choose: (limit) => chosen.push(limit) });
  assert.equal(parts.otherForm.hidden, false);
  parts.otherInput.value = '0';
  parts.otherForm.fire('submit');
  parts.otherInput.value = '35';
  parts.otherForm.fire('submit');
  assert.deepEqual(chosen, [20, null, 35]);
  assert.equal(parts.otherForm.hidden, true);
});

test('the strip takes the first look that fits', () => {
  const { parts, screen } = setUp();
  Object.defineProperty(parts.learnStrip, 'scrollWidth', { get: () => ({ words: 300, squares: 200, count: 90 })[parts.learnStrip.dataset.look] });
  parts.learnStrip.clientWidth = 199;
  assert.equal(screen.strip({ label: '', boxes: [] }), 'squares');
  assert.equal(parts.typeElement.classList.contains('for-screen-readers'), true);
  assert.equal(screen.strip(null), null);
  assert.equal(parts.learnStrip.hidden, true);
});
