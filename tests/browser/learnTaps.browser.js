// Taps in Learn that come at an awkward moment (src/learn.js), in a real
// browser: the last step's button tapped twice, and the forms in the other
// script chosen while "marked as known · Undo" is still up.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, openLearn, textOf, isShown, waitUntil, tap } from './harness.js';

describe('awkward taps in Learn', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  const inDatabase = (body) =>
    page.evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        const tx = opening.result.transaction(['words', 'cards', 'reviews', 'settings', 'decks'], 'readwrite');
        const stores = {
          words: tx.objectStore('words'),
          cards: tx.objectStore('cards'),
          reviews: tx.objectStore('reviews'),
          settings: tx.objectStore('settings'),
          decks: tx.objectStore('decks'),
        };
        const result = {};
        // A mistake in the body fails the test, instead of leaving it
        // waiting for good.
        try {
          ${body}
        } catch (error) {
          reject(error);
          return;
        }
        tx.oncomplete = () => {
          opening.result.close();
          resolve(JSON.stringify(result));
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      };
    })`).then(JSON.parse);

  const all = (storeName) =>
    inDatabase(`stores.${storeName}.getAll().onsuccess = (event) => { result.all = event.target.result; };`).then(
      (result) => result.all,
    );

  const faceStartsWith = (text) => `document.getElementById('card-face').textContent.startsWith('${text}')`;

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    // Four words to learn, and one learned long ago whose form in simplified
    // can be learned. Meaning cards only, so a lesson is one step, the first
    // look, and "Next step" ends it.
    await inDatabase(`
      const words = [
        ['大', '大', 'da4', 'big'],
        ['小', '小', 'xiao3', 'small'],
        ['上', '上', 'shang4', 'up'],
        ['下', '下', 'xia4', 'down'],
        ['我們', '我们', 'wo3men5', 'we; us', 1],
      ];
      words.forEach(([traditional, simplified, pinyin, definition, learnedAt], order) => {
        stores.words.put({ id: traditional + '|' + pinyin, traditional, simplified, pinyin, definition, order, addedAt: 1, ...(learnedAt && { learnedAt }) });
      });
      for (const [key, value] of Object.entries({
        enabledTypes: ['meaning'],
        script: 'traditional',
        bothScripts: false,
        otherScript: 'different',
        otherScriptTypes: ['meaning'],
      })) {
        stores.settings.put({ key, value });
      }
    `);
    await reloadApp(page);
    await openLearn(page);
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  it('counts a word once when its last step is tapped twice', async () => {
    await waitUntil(page, faceStartsWith('大'), 'the first word');
    // Twice, before the first tap is saved.
    await page.evaluate(`document.getElementById('lesson-next-button').click(); document.getElementById('lesson-next-button').click()`);
    await waitUntil(page, faceStartsWith('小'), 'the next word');
    // Time for a second saving to end too.
    await page.evaluate('new Promise((resolve) => setTimeout(resolve, 500))');
    assert.equal(await page.evaluate(`document.querySelectorAll('#learn-strip .learned').length`), 1);
    assert.equal(await textOf(page, 'learned-pill'), '✓ 大 learned · 1 of 4');
  });

  it('makes "I know this word" final when the forms are chosen instead', async () => {
    await tap(page, 'skip-lesson-button');
    await waitUntil(page, faceStartsWith('上'), 'the word after it');
    assert.equal(await textOf(page, 'learned-pill'), '✓ 小 marked as knownUndo');
    await page.evaluate(`document.getElementById('deck-choice-button').click()`);
    await waitUntil(page, `document.querySelector('#deck-choice-list input[value="#forms"]') !== null`, 'the forms in the chooser');
    await page.evaluate(`document.querySelector('#deck-choice-list input[value="#forms"]').click()`);
    await waitUntil(page, `document.getElementById('lesson-note').textContent === 'See what changed.'`, 'the forms');
    // Undo would put 小 up in the middle of the forms.
    assert.equal(await isShown(page, 'learned-pill'), false);
    await waitUntil(page, faceStartsWith('我们'), 'the form');
    for (let tries = 0; tries < 50; tries += 1) {
      const saved = (await all('words')).find((word) => word.traditional === '小').learnedAt;
      if (saved) {
        return;
      }
      await page.evaluate('new Promise((resolve) => setTimeout(resolve, 100))');
    }
    assert.fail('小 was not saved as known');
  });
});
