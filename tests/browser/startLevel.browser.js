// With no words at all (the introduction skipped), Review and Learn offer a
// ready-made level to start with, one tap from the first lesson (roadmap
// item 2; the owner, 2026-10-19).
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, tap, type, textOf, isShown, waitUntil } from './harness.js';

describe('starting with no words', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  before(async () => {
    app = await startApp();
    // The tests skip the introduction, as someone who skips it does.
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  it('offers the suggested level first, with adding words of ones own', async () => {
    await tap(page, 'review-tab');
    await waitUntil(page, `document.getElementById('done-message').textContent === 'You have no words yet.'`, 'the empty Review');
    // The tests' browsers learn both scripts, cards in traditional
    // (startBrowsers): Taiwan's list. (A new device, simplified, gets HSK;
    // startingLevel is tested in tests/decks.test.js.)
    assert.equal(await textOf(page, 'start-level-button'), 'Start with TOCFL Novice 1');
    assert.equal(await textOf(page, 'add-words-button'), 'Add my own words');
    assert.equal(await isShown(page, 'other-level-button'), true);
    // One main button.
    assert.equal(await page.evaluate(`[...document.querySelectorAll('#done-panel .primary')].filter((button) => button.offsetParent).length`), 1);
  });

  it('"Choose another level" opens the ready-made decks', async () => {
    await tap(page, 'other-level-button');
    await waitUntil(page, `document.getElementById('ready-decks-button').classList.contains('selected')`, 'the ready-made decks');
    await tap(page, 'review-tab');
    await waitUntil(page, `!document.getElementById('start-level-button').hidden`, 'the offer again');
  });

  // The owner, 2026-12-30: the filters had nothing to filter.
  it('offers the same on the Words tab, with the dictionary to search', async () => {
    await tap(page, 'words-tab');
    await waitUntil(page, `document.getElementById('words-empty').offsetParent !== null`, 'the empty Words tab');
    assert.equal(await textOf(page, 'words-start-level-button'), 'Start with TOCFL Novice 1');
    assert.equal(await textOf(page, 'word-list-note'), '');
    // Hidden by the style sheet, not by their own `hidden`, which is all
    // isShown looks at.
    const onScreen = (id) => page.evaluate(`document.getElementById('${id}').offsetParent !== null`);
    for (const id of ['words-deck-select', 'word-filter', 'word-sort', 'select-words-button', 'word-count']) {
      assert.equal(await onScreen(id), false, id);
    }
    assert.equal(await page.evaluate(`document.getElementById('word-search').placeholder`), 'Search the dictionary');
    // Found in the dictionary, in the buttons' place.
    await type(page, 'word-search', 'zzqq');
    await waitUntil(page, `document.getElementById('dictionary-note').textContent === 'No words match.'`, 'nothing found', 15000);
    await type(page, 'word-search', 'rabbit');
    await waitUntil(page, `document.querySelector('#dictionary-list li button') !== null`, 'the dictionary', 15000);
    assert.equal(await isShown(page, 'words-empty'), false);
    // Added from its page, it is the first word, and the tab is as usual.
    await page.evaluate(`document.querySelector('#dictionary-list li button').click()`);
    await waitUntil(page, `document.querySelector('#word-page .page-add-word-row button.primary') !== null`, 'its page');
    await page.evaluate(`document.querySelector('#word-page .page-add-word-row button.primary').click()`);
    await waitUntil(page, `document.getElementById('word-count').textContent === '1'`, 'the word added');
    assert.match(await page.evaluate(`document.getElementById('word-page').textContent`), /Learn it now/);
    await tap(page, 'word-page-close');
    await type(page, 'word-search', '');
    assert.equal(await isShown(page, 'words-empty'), false);
    assert.equal(await onScreen('word-filter'), true);
    assert.equal(await page.evaluate(`document.getElementById('word-search').placeholder`), 'Search characters, pinyin or meaning');
    // Removed while selecting: empty again, nothing left of the selecting.
    await tap(page, 'select-words-button');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await tap(page, 'bulk-remove-button');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `document.getElementById('words-empty').offsetParent !== null`, 'empty again');
    assert.equal(await isShown(page, 'bulk-bar'), false);
    await tap(page, 'words-other-level-button');
    await waitUntil(page, `document.getElementById('ready-decks-button').classList.contains('selected')`, 'the ready-made decks');
    await tap(page, 'words-tab');
  });

  it('adds the level and opens its first lesson in Learn', { timeout: 60000 }, async () => {
    await tap(page, 'words-start-level-button');
    await waitUntil(page, `document.getElementById('card-type').textContent.startsWith('New word · step 1')`, 'the first lesson');
    assert.equal(await page.evaluate(`document.getElementById('learn-tab').classList.contains('selected')`), true);
    const levelWords = await page.evaluate(`new Promise((resolve) => {
      indexedDB.open('hanzi-trainer').onsuccess = (event) => {
        event.target.result.transaction('words').objectStore('words').getAll().onsuccess = (got) =>
          resolve(got.target.result.filter((word) => word.decks.some((deck) => deck.startsWith('tocfl/Novice 1'))).length);
      };
    })`);
    assert.ok(levelWords > 150, `${levelWords} words of TOCFL Novice 1`);
    // With words, Review no longer offers it.
    await tap(page, 'review-tab');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'Review');
    assert.equal(await isShown(page, 'start-level-button'), false);
  });
});
