// The characters missed in several words, above the Words tab's leeches
// (the owner, 2026-12-10; weakChars.js, wordsPanel.js): listed as tiles,
// and a tap practices one as a writing card in Review's practice round,
// with its words as the cue and nothing saved.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
  startApp,
  startBrowsers,
  reloadApp,
  addTestWords,
  tap,
  choose,
  textOf,
  waitUntil,
  isShown,
  writingArea,
  drawStroke,
  loadStrokeData,
} from './harness.js';

// Writing reviews put straight into the database: each [wordId, verdicts],
// the simplified writing card (the test app learns both scripts, so a
// word can have one).
const putWritingReviews = (page, reviews) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const request = indexedDB.open('hanzi-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction(['reviews'], 'readwrite');
      ${JSON.stringify(reviews)}.forEach(([wordId, passedPerChar], index) => {
        tx.objectStore('reviews').put({
          id: 'weak-' + index,
          cardId: wordId + '#writing#simplified',
          wordId,
          type: 'writing',
          time: Date.now() - (index + 1) * 24 * 60 * 60 * 1000,
          grade: 1,
          passedPerChar,
        });
      });
      tx.oncomplete = () => {
        request.result.close();
        resolve(true);
      };
      tx.onabort = () => reject(tx.error);
    };
  })`);

const reviewCount = (page) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const request = indexedDB.open('hanzi-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const count = request.result.transaction(['reviews']).objectStore('reviews').count();
      count.onsuccess = () => {
        request.result.close();
        resolve(count.result);
      };
    };
  })`);

describe('characters missed in several words', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  before(async () => {
    app = await startApp();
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

  it('lists them above the leeches and practices one, saving nothing', async () => {
    await addTestWords(page);
    // 学 missed twice in 学生 and twice in 同学; 生 once only.
    await putWritingReviews(page, [
      ['學生|xue2sheng5', [false, true]],
      ['學生|xue2sheng5', [false, true]],
      ['同學|tong2xue2', [true, false]],
      ['同學|tong2xue2', [true, false]],
    ]);
    await reloadApp(page);
    await tap(page, 'words-tab');
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, `!document.getElementById('weak-chars').hidden`, 'the characters missed in several words');
    assert.equal(
      await textOf(page, 'weak-chars-note'),
      '1 character slips in two words or more. Practicing it alone helps every word it is in.',
    );
    assert.equal(await textOf(page, '#weak-chars-tiles .weak-char'), '学4/4 · 2 words');
    assert.equal(await page.evaluate(`document.querySelector('.weak-char-big').lang`), 'zh-Hans-CN');
    assert.equal(await textOf(page, 'weak-chars-practice'), 'Practice it');
    assert.equal(await isShown(page, 'weak-chars-all'), false);
    // Not while searching.
    await page.evaluate(`(() => {
      const box = document.getElementById('word-search');
      box.value = '学';
      box.dispatchEvent(new Event('input'));
    })()`);
    await waitUntil(page, `document.getElementById('weak-chars').hidden`, 'the box put away while searching');
    await page.evaluate(`(() => {
      const box = document.getElementById('word-search');
      box.value = '';
      box.dispatchEvent(new Event('input'));
    })()`);
    await waitUntil(page, `!document.getElementById('weak-chars').hidden`, 'the box back');

    const before = await reviewCount(page);
    await page.evaluate(`document.querySelector('#weak-chars-tiles .weak-char').click()`);
    await waitUntil(page, `document.getElementById('card-type').textContent.includes('practice 1/1')`, 'the practice card');
    // Its words as the cue, the character left out, and its meaning.
    await waitUntil(page, `document.querySelector('#prompt-meaning .cloze-sentence')?.textContent === '～生 · 同～'`, 'the cue');
    assert.match(await textOf(page, 'prompt-meaning'), /learn/);
    // The way back to Words.
    assert.equal(await isShown(page, 'study-back-button'), true);
    await tap(page, 'study-back-button');
    await waitUntil(page, `!document.getElementById('weak-chars').hidden`, 'back on the leeches');
    assert.equal(await reviewCount(page), before);
  });

  // The grader can mark a character missed for messy writing though it is
  // known (the owner, 2026-12-10): "I know 学" beside "Next card" leaves it
  // out, as "I know 大" while tracing does (the setting knownChars).
  it('leaves out a character said to be known', async () => {
    const before = await reviewCount(page);
    await page.evaluate(`document.querySelector('#weak-chars-tiles .weak-char').click()`);
    await waitUntil(
      page,
      `document.getElementById('stroke-count').textContent.startsWith('1/') && !document.getElementById('writing-area').hasAttribute('data-busy')`,
      'the character to be writable',
    );
    const area = await writingArea(page);
    for (const median of loadStrokeData('学').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'Next card');
    // One row: Next card and the link side by side.
    assert.equal(await page.evaluate(`document.getElementById('grade-row').className`), 'grade-row two');
    assert.equal(await textOf(page, '#grade-row .known-weak-char'), 'I know 学');
    await page.evaluate(`document.querySelector('#grade-row .known-weak-char').click()`);
    await waitUntil(page, `document.getElementById('done-panel').textContent.includes('Practice done')`, 'the end of practice');
    await tap(page, 'study-back-button');
    await waitUntil(page, `document.getElementById('word-list-note').textContent.startsWith('No leeches')`, 'back on the leeches');
    assert.equal(await isShown(page, 'weak-chars'), false);
    assert.equal(await reviewCount(page), before);
  });
});
