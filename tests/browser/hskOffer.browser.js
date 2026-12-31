// The new HSK decks offered to someone with decks of the list of 2021
// (hskOffer.js), and "What's new" after it.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, tap, textOf, waitUntil } from './harness.js';
import { CHANGES } from '../../src/changes.js';

const OPEN = `document.getElementById('hsk-offer-dialog').open`;
const NEWS = `document.getElementById('whats-new-dialog').open`;

// Runs `body` in the page with all(store) and put(store, records).
const inDatabase = (body) => `(async () => {
  const db = await new Promise((resolve) => { const r = indexedDB.open('hanzi-trainer'); r.onsuccess = () => resolve(r.result); });
  const all = (store) => new Promise((resolve) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => resolve(r.result); });
  const put = (store, records) => new Promise((resolve) => {
    const change = db.transaction(store, 'readwrite');
    records.forEach((record) => change.objectStore(store).put(record));
    change.oncomplete = resolve;
  });
  try { ${body} } finally { db.close(); }
})()`;

// Old decks of levels 1 and 2 (the second renamed by hand), 你好 learned, 你
// and 电 (on no new level 1) waiting; Learn on the old level 1, Review on it.
const OLD_DECKS = inDatabase(`
  const word = (traditional, simplified, pinyin, order, more = {}) =>
    ({ id: traditional + '|' + pinyin, traditional, simplified, pinyin, definition: 'x', decks: ['hsk-3.0/1'], order, addedAt: 1, changedAt: 1, ...more });
  await put('decks', [
    { id: 'hsk-3.0/1', name: 'HSK 1 (3.0)', parentId: null, order: 100, changedAt: 1 },
    { id: 'hsk-3.0/2', name: 'Year two', parentId: null, order: 101, changedAt: 1 },
  ]);
  await put('words', [word('你好', '你好', 'ni3hao3', 1, { learnedAt: 1 }), word('電', '电', 'dian4', 2), word('你', '你', 'ni3', 3)]);
  await put('settings', [{ key: 'studyDeck', value: 'hsk-3.0/1' }, { key: 'reviewDecks', value: ['hsk-3.0/1'] }]);
  return true;
`);
const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

describe('the offer of the new HSK decks', { concurrency: true }, () => {
  let app;
  let browsers;

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 3);
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  it('is only for someone with old HSK 3.0 decks', () =>
    browsers.use(async (page) => {
      await reloadApp(page);
      await settle();
      assert.equal(await page.evaluate(OPEN), false);
    }));

  it('stays until answered, adds the decks, puts their words first, and is not asked again', { timeout: 90000 }, () =>
    browsers.use(async (page) => {
      await page.evaluate(OLD_DECKS);
      // Last here before the HSK decks: their lines are news, and any after them.
      await page.evaluate(`localStorage.setItem('changes-seen', ${JSON.stringify(CHANGES[CHANGES.findIndex((entry) => entry.toldBy) + 1].id)})`);
      await reloadApp(page);
      await waitUntil(page, OPEN, 'the offer', 20000);
      const levels = await page.evaluate(`[...document.querySelectorAll('#hsk-offer-levels label')].map((label) => label.textContent)`);
      assert.deepEqual(levels, ['HSK 1 300 words, 298 new', 'HSK 2 198 words, 198 new']);
      assert.equal(await textOf(page, 'hsk-offer-add'), 'Add 2 decks');

      // A tap beside it, Escape (twice: Chromium insists on the second) and
      // the phone's Back leave it open.
      await page.evaluate(`document.getElementById('hsk-offer-dialog').click()`);
      for (let press = 0; press < 3; press++) {
        for (const type of ['keyDown', 'keyUp']) {
          await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        }
        await settle();
        assert.equal(await page.evaluate(OPEN), true, `Escape ${press + 1}`);
      }
      await page.evaluate(`history.back()`);
      await settle();
      assert.equal(await page.evaluate(OPEN), true, 'Back');

      // With no level ticked there is nothing to add.
      const tapLevel = (level) => page.evaluate(`document.querySelector('#hsk-offer-levels input[value="${level}"]').click()`);
      await tapLevel(1);
      await tapLevel(2);
      assert.equal(await page.evaluate(`document.getElementById('hsk-offer-add').disabled`), true);
      await tapLevel(1);
      assert.equal(await textOf(page, 'hsk-offer-add'), 'Add 1 deck');
      await tap(page, 'hsk-offer-add');
      await waitUntil(page, `!${OPEN}`, 'the offer answered', 40000);

      const stored = await page.evaluate(inDatabase(`
        const words = (await all('words')).sort((a, b) => a.order - b.order);
        const settings = Object.fromEntries((await all('settings')).map(({ key, value }) => [key, value]));
        return {
          count: words.length,
          first: words.slice(0, 3).map((word) => word.traditional),
          last: words.slice(-2).map((word) => word.traditional),
          hello: words.find((word) => word.id === '你好|ni3hao3'),
          decks: (await all('decks')).filter((deck) => !deck.parentId).map((deck) => deck.name),
          settings,
        };
      `));
      // 你 was there already, 電 waits after the new deck's words.
      assert.equal(stored.count, 301);
      assert.deepEqual(stored.first, ['你', '好', '我']);
      assert.deepEqual(stored.last, ['你好', '電']);
      assert.deepEqual(stored.hello.decks, ['hsk-3.0/1', 'hsk-2025/1/01']);
      assert.equal(stored.hello.learnedAt, 1);
      for (const name of ['HSK 1 (3.0, 2021)', 'Year two', 'HSK 1 (3.0)']) {
        assert.ok(stored.decks.includes(name), `${name} in ${stored.decks}`);
      }
      assert.equal(stored.settings.studyDeck, 'hsk-2025/1');
      assert.deepEqual(stored.settings.reviewDecks, ['hsk-3.0/1', 'hsk-2025/1']);

      // The offer said what the HSK lines say, so they never come up; only
      // releases after them do, once. With none, no "What's new" at all.
      const told = CHANGES.findIndex((entry) => entry.toldBy);
      if (told > 0) {
        await waitUntil(page, NEWS, "what's new after the HSK decks");
        const text = await textOf(page, 'whats-new-list');
        assert.ok(text.includes(CHANGES[0].items[0]), text);
        assert.ok(!text.includes(CHANGES[told].items[0]), text);
        await tap(page, 'whats-new-close');
      }
      await settle();
      assert.equal(await page.evaluate(NEWS), false);
      await reloadApp(page);
      await settle();
      assert.equal(await page.evaluate(OPEN), false);
      assert.equal(await page.evaluate(NEWS), false);
    }));

  it('"Not now" adds nothing, and what else is new follows without the HSK lines', { timeout: 60000 }, () =>
    browsers.use(async (page) => {
      await page.evaluate(OLD_DECKS);
      await page.evaluate(`localStorage.setItem('changes-seen', ${JSON.stringify(CHANGES[CHANGES.findIndex((entry) => entry.toldBy) + 2].id)})`);
      await reloadApp(page);
      await waitUntil(page, OPEN, 'the offer', 20000);
      assert.equal(await page.evaluate(NEWS), false);
      await tap(page, 'hsk-offer-not-now');
      await waitUntil(page, NEWS, "what's new after it");
      const text = await textOf(page, 'whats-new-list');
      const told = CHANGES.findIndex((entry) => entry.toldBy);
      assert.ok(text.includes(CHANGES[told + 1].items[0]), text);
      assert.ok(!text.includes(CHANGES[told].items[0]), text);
      await tap(page, 'whats-new-close');
      assert.equal(await page.evaluate(inDatabase(`return (await all('words')).length`)), 3);
      await reloadApp(page);
      await settle();
      assert.equal(await page.evaluate(OPEN), false);
      assert.equal(await page.evaluate(NEWS), false);
    }));
});
