// Tests for src/settingsList.js: every setting declared once, the Settings
// panel in index.html agreeing with it, and the code reading no other.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { SETTINGS, SCRIPT_CHOICES, settingsFrom, optionsOf, optionFor, settingsForOption, wholeNumber } from '../src/settingsList.js';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = file('index.html');
const panel = html.slice(html.indexOf('id="settings-panel"'), html.indexOf('</dialog>', html.indexOf('id="settings-panel"')));

// The tag with this ID in the panel, e.g. '<input id="leech-input" … />'.
const tagOf = (id) => panel.match(new RegExp(`<[a-z]+\\b[^>]*\\bid="${id}"[^>]*>`))?.[0];
const attribute = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

test('every setting has a default, and its control offers it', () => {
  const settings = settingsFrom([]);
  for (const [key, { control }] of Object.entries(SETTINGS)) {
    assert.notEqual(settings[key], undefined, key);
    if (control?.select || control?.radios) {
      assert.notEqual(optionFor(key, control, settings), '', key);
    } else if (control?.number) {
      assert.ok(settings[key] >= control.min && settings[key] <= control.max, key);
    } else if (control?.checkboxes) {
      assert.ok(settings[key].length > 0 && settings[key].every((each) => control.choices.includes(each)), key);
    } else if (control?.checkbox) {
      assert.equal(typeof settings[key], 'boolean', key);
    }
  }
});

test('the controls in index.html are those declared, with the same choices and ranges', () => {
  for (const [key, { control, shows, enables }] of Object.entries(SETTINGS)) {
    for (const id of [shows, enables, control?.note].filter(Boolean)) {
      assert.ok(tagOf(id), `${key}: #${id}`);
    }
    if (!control) {
      continue;
    }
    const sorted = (list) => [...list].sort();
    if (control.checkbox) {
      assert.match(tagOf(control.checkbox) ?? '', /type="checkbox"/, key);
    } else if (control.number) {
      const tag = tagOf(control.number) ?? '';
      assert.match(tag, /type="number"/, key);
      assert.deepEqual([attribute(tag, 'min'), attribute(tag, 'max')], [String(control.min), String(control.max)], key);
    } else if (control.percent) {
      assert.match(tagOf(control.percent) ?? '', /type="range"/, key);
    } else if (control.select) {
      assert.ok(tagOf(control.select), key);
      const from = panel.indexOf(tagOf(control.select));
      const options = [...panel.slice(from, panel.indexOf('</select>', from)).matchAll(/<option value="([^"]*)"/g)].map((match) => match[1]);
      // "How much to remember" gets its options from settings.js, written as
      // the language writes a percentage.
      if (key === 'targetRetention') {
        assert.deepEqual(options, [], key);
      } else {
        assert.deepEqual(sorted(options), sorted(optionsOf(control)), key);
      }
    } else if (control.radios) {
      const radios = [...panel.matchAll(new RegExp(`name="${control.radios}" value="([^"]*)"`, 'g'))].map((match) => match[1]);
      assert.deepEqual(sorted(radios), sorted(optionsOf(control)), key);
    } else {
      const boxes = [...panel.matchAll(new RegExp(`${control.checkboxes}="([^"]*)"`, 'g'))].map((match) => match[1]);
      assert.deepEqual(sorted(boxes), sorted(control.choices), key);
    }
  }
});

test('the code reads and changes no setting that is not declared', () => {
  const functions = ['change', 'changeAll', 'reload'];
  const unknown = [];
  let read = 0;
  for (const name of readdirSync(new URL('../src', import.meta.url)).filter((each) => each.endsWith('.js'))) {
    // Without comments and quoted text ('settings.script' is also a text's
    // key, and "settings.js" a file).
    const code = file(`src/${name}`)
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/'(?!change)[^'\n]*'/g, "''");
    // merge.js and syncBatch.js have lists of setting records called `settings`.
    const uses = [...code.matchAll(/\b(?:settings|getSettings\(\))\.([a-zA-Z]+)/g)].map((match) => match[1]);
    const lists = ['length', 'push', 'map', 'filter', 'find', 'some'];
    for (const key of uses.filter((each) => !functions.includes(each) && !lists.includes(each))) {
      read += 1;
      if (!(key in SETTINGS)) {
        unknown.push(`${name}: ${key}`);
      }
    }
    for (const [, key] of file(`src/${name}`).matchAll(/\bsettings\.change\('([a-zA-Z]+)'/g)) {
      read += 1;
      if (!(key in SETTINGS)) {
        unknown.push(`${name}: change('${key}')`);
      }
    }
  }
  assert.deepEqual(unknown, []);
  assert.ok(read > 100, `only ${read} uses found: is the test still looking in the right place?`);
});

test('stored settings are read, the rest by default or as they were', () => {
  const stored = [
    { key: 'script', value: 'traditional' },
    { key: 'lessons', value: false },
    { key: 'welcomeDone', value: true },
  ];
  const settings = settingsFrom(stored);
  assert.equal(settings.script, 'traditional');
  assert.equal(settings.lessons, false);
  assert.equal(settings.theme, 'auto');
  assert.equal('welcomeDone' in settings, false);
  // After a sync: what isn't stored stays as it is, not back to its default.
  const later = settingsFrom([{ key: 'lessons', value: true }], { ...settings, theme: 'dark' });
  assert.deepEqual([later.lessons, later.theme, later.script], [true, 'dark', 'traditional']);
});

test('settings that start from another one', () => {
  assert.deepEqual(settingsFrom([]).reviewDecks, []);
  assert.deepEqual(settingsFrom([{ key: 'studyDeck', value: 'hsk1' }]).reviewDecks, ['hsk1']);
  assert.deepEqual(settingsFrom([{ key: 'studyDeck', value: 'hsk1' }, { key: 'reviewDecks', value: [] }]).reviewDecks, []);
  // Raw input under its old name.
  assert.equal(settingsFrom([]).rawInput, true);
  assert.equal(settingsFrom([{ key: 'rawSquigs', value: false }]).rawInput, false);
  assert.equal(settingsFrom([{ key: 'rawSquigs', value: false }, { key: 'rawInput', value: true }]).rawInput, true);
});

test('an option and what it sets, both ways', () => {
  const both = (key, option, values) => {
    const { control } = SETTINGS[key];
    assert.deepEqual(settingsForOption(key, control, option), values);
    assert.equal(optionFor(key, control, { ...settingsFrom([]), ...values }), option);
  };
  for (const [option, values] of Object.entries(SCRIPT_CHOICES)) {
    both('script', option, values);
  }
  both('rawInput', 'snap', { rawInput: false });
  both('gradeButtons', 'two', { gradeButtons: 'two' });
  // A number, though an option's value is text.
  both('targetRetention', '0.95', { targetRetention: 0.95 });
  // One a newer version saved on another device: no option shows it.
  assert.equal(optionFor('font', SETTINGS.font.control, { font: 'other' }), '');
});

test('a number typed ends up whole and in range', () => {
  const range = { min: 2, max: 30 };
  assert.equal(wholeNumber('7', range, 6), 7);
  assert.equal(wholeNumber('7.6', range, 6), 8);
  assert.equal(wholeNumber('99', range, 6), 30);
  assert.equal(wholeNumber('-1', range, 6), 2);
  assert.equal(wholeNumber('abc', range, 6), 6);
});
