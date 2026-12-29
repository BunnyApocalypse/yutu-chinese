// Grammar patterns (grammarPage.js, choiceCard.js, review.js): the pages, the
// practice on them, and a pattern's cards in Review.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, tap, type, textOf, isShown, waitUntil, openDeckPage, reloadApp, ANSWER_YES } from './harness.js';

const stored = (page, storeName) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const request = indexedDB.open('hanzi-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const all = request.result.transaction(['${storeName}']).objectStore('${storeName}').getAll();
      all.onsuccess = () => {
        request.result.close();
        resolve(all.result);
      };
    };
  })`);

const SHOWN = `document.getElementById('grammar-dialog').dataset.shown`;
const face = `document.getElementById('card-face').textContent`;
// Which word goes in the gap of the card up in Review, by its English.
const ANSWERS = { 'He was already up at eight.': '就', 'He didn’t get up until eight.': '才', 'Call me as soon as you get home.': '就', 'You only learn a language well if you practice a lot.': '才' };

describe('grammar patterns', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  const click = (selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const choose = (within, word) =>
    page.evaluate(`[...document.querySelectorAll('${within} .pattern-choice')].find((button) => button.textContent === '${word}').click()`);

  // The reviews saved, once there are `count` (saving takes a moment).
  async function waitForReview(count) {
    for (let tries = 0; tries < 50; tries += 1) {
      const reviews = await stored(page, 'reviews');
      if (reviews.length === count) {
        return reviews;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('the review was not saved');
  }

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

  it('lists the patterns from the menu, and Back goes from a page to the list', async () => {
    await tap(page, 'grammar-button');
    await waitUntil(page, `${SHOWN} === 'list'`, 'the list');
    assert.equal(await page.evaluate(`document.querySelectorAll('#grammar-body .pattern-row').length`), 55);
    // Learning traditional, so by Taiwan's levels, the first unfolded.
    const levels = `[...document.querySelectorAll('#grammar-body .grammar-level')].map((fold) => [fold.querySelector('.grammar-level-name').textContent, fold.open])`;
    assert.deepEqual(await page.evaluate(levels), [['TBCL 1', true], ['TBCL 2', false], ['TBCL 3', false], ['Not in Taiwan’s list', false]]);
    await click('#grammar-body .section-switch button');
    await waitUntil(page, `document.querySelector('#grammar-body .grammar-level-name').textContent === 'HSK 1'`, 'the HSK levels');
    assert.deepEqual(await page.evaluate(levels), [['HSK 1', true], ['HSK 2', false], ['HSK 3', false]]);
    assert.equal((await stored(page, 'settings')).find((setting) => setting.key === 'grammarLevels').value, 'hsk');
    await click('#grammar-body .grammar-level:last-child summary');
    await click('#grammar-body .grammar-level:last-child .pattern-row');
    await waitUntil(page, `${SHOWN} === 'ba'`, "把's page");
    assert.equal(await isShown(page, 'grammar-practice'), false);
    assert.equal(await page.evaluate(`document.querySelectorAll('#grammar-body .pattern-example .pattern-key').length`), 4);
    await tap(page, 'grammar-back');
    assert.equal(await page.evaluate(SHOWN), 'list');
    assert.equal((await page.evaluate(levels)).at(-1)[1], true, 'its level is still unfolded');
    assert.equal(await isShown(page, 'grammar-back'), false);
    // From a page to another it names, and back again.
    await click('#grammar-body .grammar-level:last-child .pattern-row');
    await click('#grammar-body .page-note .note-word');
    await waitUntil(page, `${SHOWN} === 'bei'`, 'the page it points to');
    await tap(page, 'grammar-back');
    assert.equal(await page.evaluate(SHOWN), 'ba');
    await tap(page, 'grammar-close');
  });

  it("is linked from a word's page, and practices without saving", async () => {
    await openDeckPage(page);
    await type(page, 'add-traditional', '才');
    await type(page, 'add-simplified', '才');
    await type(page, 'add-pinyin', 'cai2');
    await type(page, 'add-definition', 'only then');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    await click('#word-list li button');
    await waitUntil(page, `document.querySelector('#word-page .pattern-row')`, 'the link to the pattern');
    await click('#word-page .pattern-row');
    await waitUntil(page, `${SHOWN} === 'jiu-cai'`, "the pattern's page");
    await tap(page, 'grammar-practice');
    // Always 才: two right, two wrong, which then come back.
    for (let card = 0; card < 4; card += 1) {
      assert.equal(await page.evaluate(SHOWN), 'card');
      await choose('#grammar-body', '才');
      assert.equal(await page.evaluate(`document.querySelectorAll('#grammar-body .pattern-rule').length`), 1);
      await click('#grammar-body .grade-row .primary');
    }
    for (let card = 0; card < 2; card += 1) {
      await choose('#grammar-body', '就');
      await click('#grammar-body .grade-row .primary');
    }
    assert.equal(await page.evaluate(SHOWN), 'end');
    assert.match(await textOf(page, 'grammar-body'), /2 of 4 right the first time/);
    assert.deepEqual(await stored(page, 'reviews'), []);
    await tap(page, 'grammar-back');
  });

  it('adds its cards to a deck, once', async () => {
    assert.equal(await page.evaluate(SHOWN), 'jiu-cai');
    await click('#grammar-body .page-add-sentence > button:last-child');
    await waitUntil(page, `/4 cards of this pattern are in Review/.test(document.getElementById('grammar-body').textContent)`, 'the cards added');
    const cards = (await stored(page, 'words')).filter((word) => word.pattern === 'jiu-cai');
    assert.equal(cards.length, 4);
    assert.ok(cards.every((card) => card.id.endsWith('|pattern') && card.decks.length === 1 && card.changedAt));
    await tap(page, 'grammar-close');
    await tap(page, 'word-page-close');
  });

  it('asks them in Review: right is Good, wrong is Again', async () => {
    await tap(page, 'review-tab');
    for (const right of [true, false]) {
      await waitUntil(page, `document.getElementById('card-type').textContent.startsWith('Grammar') && document.querySelectorAll('#grade-row .pattern-choice:not(.verdict)').length === 2`, 'a grammar card');
      assert.match(await page.evaluate(face), /＿＿/);
      const answer = ANSWERS[await textOf(page, '#card-face .pattern-card-english')];
      const other = answer === '就' ? '才' : '就';
      const count = (await stored(page, 'reviews')).length;
      await choose('#grade-row', right ? answer : other);
      assert.doesNotMatch(await page.evaluate(face), /＿/);
      assert.equal(await page.evaluate(`document.querySelectorAll('#grade-row > button').length`), 3);
      assert.equal(await isShown(page, 'edit-word-button'), false);
      assert.equal((await stored(page, 'reviews')).length, count, 'saved only at Next card');
      await click('#grade-row .primary');
      const reviews = await waitForReview(count + 1);
      const review = reviews.sort((a, b) => a.time - b.time).at(-1);
      assert.equal(review.grade, right ? 3 : 1);
      assert.equal(review.chosen, right ? answer : other);
      assert.match(review.cardId, /\|pattern#meaning$/);
    }
  });

  it('goes back to a grammar card answered, and forward to the one left', async () => {
    await waitUntil(page, `document.getElementById('recall-back-button')`, 'the arrow back');
    const before = await textOf(page, '#card-face .pattern-card-english');
    await tap(page, 'recall-back-button');
    await waitUntil(page, `document.querySelectorAll('#grade-row .grade').length === 4`, 'its grades');
    assert.equal(await page.evaluate(`document.getElementById('grade-row').classList.contains('choice')`), false);
    await page.evaluate(`document.querySelector('#card-face .side-arrow.forward').click()`);
    await waitUntil(page, `document.querySelectorAll('#grade-row .pattern-choice').length === 2`, 'the card left');
    assert.equal(await textOf(page, '#card-face .pattern-card-english'), before);
  });

  it('is asked again after a restart, and its page opens without Edit', async () => {
    await reloadApp(page);
    await tap(page, 'words-tab');
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 5`, 'the words');
    await type(page, 'word-search', '電話');
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the card');
    await click('#word-list li button');
    await waitUntil(page, `document.querySelector('#word-page .pattern-row')`, 'its page, linking to the pattern');
    assert.equal(await isShown(page, 'word-page-edit'), false);
  });

  it('removes them all together, keeping the reviews', async () => {
    await page.evaluate(ANSWER_YES);
    await click('#word-page .pattern-row');
    await waitUntil(page, `${SHOWN} === 'jiu-cai'`, "the pattern's page");
    await page.evaluate(`[...document.querySelectorAll('#grammar-body button')].find((button) => button.textContent === 'Remove them').click()`);
    await waitUntil(page, `/Add 4 cards/.test(document.getElementById('grammar-body').textContent)`, 'the cards removed');
    assert.equal((await stored(page, 'words')).filter((word) => word.pattern).length, 0);
    assert.equal((await stored(page, 'cards')).filter((card) => card.id.includes('|pattern')).length, 0);
    assert.equal((await stored(page, 'removed')).filter((mark) => mark.id.endsWith('|pattern')).length, 4);
    assert.equal((await stored(page, 'reviews')).length, 2);
  });
});
