// Leeches: a card that keeps being forgotten is listed in the Decks tab,
// pointed out in Review, and suspended if the settings say so.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
  startApp,
  startBrowsers,
  reloadApp,
  writingArea,
  drawStroke,
  loadStrokeData,
  tap,
  type,
  choose,
  textOf,
  waitUntil,
  openDeckPage,
  isShown,
} from './harness.js';

// Everything in one store of the app's database, read through a connection
// of the test's own.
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

// Puts a card straight into the database, learned long ago, forgotten
// `lapses` times and due now: by default the meaning card of 愛, forgotten
// seven times.
const putForgottenCard = (page, { id = '愛|ai4#meaning', wordId = '愛|ai4', type = 'meaning', lapses = 7 } = {}) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const request = indexedDB.open('hanzi-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction(['cards'], 'readwrite');
      tx.objectStore('cards').put({
        id: '${id}',
        wordId: '${wordId}',
        type: '${type}',
        due: now - DAY,
        firstReviewedAt: now - 100 * DAY,
        lastReviewedAt: now - 4 * DAY,
        fsrsState: {
          due: new Date(now - DAY).toISOString(),
          stability: 3,
          difficulty: 8,
          elapsed_days: 3,
          scheduled_days: 3,
          learning_steps: 0,
          reps: 20,
          lapses: ${lapses},
          state: 2,
          last_review: new Date(now - 4 * DAY).toISOString(),
        },
      });
      tx.oncomplete = () => {
        request.result.close();
        resolve(true);
      };
    };
  })`);

// Puts a review graded Again straight into the database, `daysAgo` days ago:
// by default of 貓's tone card.
const putMiss = (page, { id, cardId = '貓|mao1#tone', wordId = '貓|mao1', type = 'tone', daysAgo }) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const request = indexedDB.open('hanzi-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction(['reviews'], 'readwrite');
      tx.objectStore('reviews').put({
        id: '${id}',
        cardId: '${cardId}',
        wordId: '${wordId}',
        type: '${type}',
        time: Date.now() - ${daysAgo} * 24 * 60 * 60 * 1000,
        grade: 1,
      });
      tx.oncomplete = () => {
        request.result.close();
        resolve(true);
      };
      tx.onabort = () => reject(tx.error);
    };
  })`);

const rows = (count) => `document.querySelectorAll('#word-list li').length === ${count}`;

// One browser, and the steps in order: each builds on the one before.
describe('leeches', { concurrency: false }, () => {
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

  it('lists the cards that keep being forgotten', async () => {
    await openDeckPage(page);
    for (const [traditional, simplified, pinyin, meaning] of [['愛', '爱', 'ai4', 'to love'], ['貓', '猫', 'mao1', 'cat']]) {
      await type(page, 'add-traditional', traditional);
      await type(page, 'add-simplified', simplified);
      await type(page, 'add-pinyin', pinyin);
      await type(page, 'add-definition', meaning);
      await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
      await waitUntil(page, `document.getElementById('add-word-note').textContent.includes('${traditional}')`, 'the word added');
    }
    await waitUntil(page, rows(2));
    // No leeches yet.
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, rows(0));
    assert.match(await textOf(page, 'word-list-note'), /^No leeches here\. A card becomes one when it has been forgotten 6 times, until you tame it\./);
    // Above the list, what taming is (and, once some are, how many lately).
    assert.equal(await textOf(page, 'leech-tamed-line'), 'A leech is tamed when you get it right a week or more after you last forgot it.');
    assert.equal(await isShown(page, 'leech-export'), false);

    await putForgottenCard(page);
    await reloadApp(page);
    await tap(page, 'decks-tab');
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, rows(1), 'the leech');
    assert.match(await textOf(page, '#word-list li'), /meaning · forgotten 7 times$/);
    assert.equal(await isShown(page, 'leech-export'), true);
    // The prompt is copied or, where the browser will not allow that, saved as a file.
    await tap(page, 'leech-prompt-button');
    await waitUntil(page, `/Copied|saved as a file/.test(document.getElementById('word-list-note').textContent)`, 'the prompt handed over');
  });

  it('points a leech out in Review, and suspends it once the setting says so', async () => {
    await tap(page, 'settings-button');
    assert.equal(await page.evaluate(`document.getElementById('leech-input').value`), '6');
    // The daily leech budget: on, 10, kept within 3 to 30, the number
    // greyed out while it is off.
    assert.equal(await page.evaluate(`document.getElementById('leech-budget-checkbox').checked`), true);
    assert.equal(await page.evaluate(`document.getElementById('leeches-per-day-input').value`), '10');
    await page.evaluate(`(() => {
      const input = document.getElementById('leeches-per-day-input');
      input.value = '50';
      input.dispatchEvent(new Event('change'));
    })()`);
    assert.equal(await page.evaluate(`document.getElementById('leeches-per-day-input').value`), '30');
    await page.evaluate(`document.getElementById('leech-budget-checkbox').click()`);
    assert.equal(await page.evaluate(`document.getElementById('leeches-per-day-input').disabled`), true);
    await page.evaluate(`document.getElementById('leech-budget-checkbox').click()`);
    assert.equal(await page.evaluate(`document.getElementById('leeches-per-day-input').disabled`), false);
    await choose(page, 'leech-action-select', 'suspend');
    await tap(page, 'settings-close');
    await tap(page, 'review-tab');
    await waitUntil(page, `document.getElementById('card-type').textContent.toLowerCase().includes('meaning')`, 'the meaning card');
    // No "Leech" before the answer: it would be a hint (the owner, 2026-10-26).
    assert.equal(await page.evaluate(`document.getElementById('leech-tag').hidden`), true);
    // Tap to see the answer: the grades come up, and with them "Leech"
    // beside the kind of card, which opens the word's page with this
    // card's strip, saying what a leech is.
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    // Nothing under the grades any more (the owner, 2026-10-26: the page scrolled).
    assert.equal(await page.evaluate(`document.getElementById('leech-note')`), null);
    assert.equal(await textOf(page, 'leech-tag'), 'Leech');
    await tap(page, 'leech-tag');
    await waitUntil(page, `document.querySelector('.page-this-card') !== null`, 'the card\'s strip');
    assert.match(await textOf(page, '.page-this-card'), /Leech: you have forgotten this card 7 times/);
    await page.evaluate(`document.getElementById('word-page').close()`);

    // Forgotten again: that is the eighth time, and the card is suspended.
    await page.evaluate(`document.querySelector('#grade-row button').click()`);
    await waitUntil(page, `document.getElementById('grade-row').hidden`, 'the next card');
    let love;
    for (let attempt = 0; attempt < 50 && !love?.suspended; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      love = (await stored(page, 'words')).find((word) => word.id === '愛|ai4');
    }
    assert.deepEqual(love.suspended, ['meaning']);
    // The app says so, above the next card.
    assert.match(await textOf(page, 'review-notice'), /^Suspended: the meaning card of 愛, forgotten 8 times\./);
    assert.equal((await stored(page, 'cards')).find((card) => card.id === '愛|ai4#meaning').fsrsState.lapses, 8);
    // It does not come up again, though it is due within minutes.
    assert.doesNotMatch(await textOf(page, 'card-type'), /meaning/i);
  });

  it('lists suspended cards, and switches one back on from the word\'s page', async () => {
    await tap(page, 'words-tab');
    await choose(page, 'word-filter', 'suspended');
    await waitUntil(page, rows(1), 'the word with a suspended card');
    assert.match(await textOf(page, '#word-list li'), /suspended: meaning$/);
    // The word's page has its cards; unticking takes effect at once.
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `document.getElementById('word-page').dataset.shown === '愛|ai4'`, 'the word\'s page');
    // Waited for: the page reads the word and its cards afresh (loadWord),
    // so the heading may come a moment after the page.
    await waitUntil(page, `document.getElementById('edit-cards-summary').textContent === 'Cards (1 suspended)'`, 'the heading with "1 suspended"');
    await page.evaluate(`[...document.querySelectorAll('#edit-cards li')].find((row) => row.textContent.startsWith('Meaning')).querySelector('button:last-child').click()`);
    await waitUntil(page, rows(0), 'no suspended cards');
    // The list and the page's heading of its cards are updated one after the
    // other, so the heading is waited for too (it failed now and then in a
    // full run).
    await waitUntil(page, `document.getElementById('edit-cards-summary').textContent === 'Cards'`, 'the heading without "suspended"');
    await tap(page, 'word-page-close');
    const love = (await stored(page, 'words')).find((word) => word.id === '愛|ai4');
    assert.equal(love.suspended, undefined);
    // Among the leeches it is still listed, no longer as suspended.
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, rows(1), 'the leech');
    assert.match(await textOf(page, '#word-list li'), /meaning · forgotten 8 times$/);
  });

  // A card switched back on gets a chance until it is next forgotten, and is
  // then suspended again at once (becameLeech).
  it('suspends a card switched back on again the next time it is forgotten', async () => {
    await putForgottenCard(page, { lapses: 8 });
    await reloadApp(page);
    await tap(page, 'review-tab');
    await waitUntil(page, `document.getElementById('card-type').textContent.toLowerCase().includes('meaning')`, 'the meaning card');
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await page.evaluate(`document.querySelector('#grade-row button').click()`);
    let love;
    for (let attempt = 0; attempt < 50 && !love?.suspended; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      love = (await stored(page, 'words')).find((word) => word.id === '愛|ai4');
    }
    assert.deepEqual(love.suspended, ['meaning']);
    await waitUntil(page, `document.getElementById('review-notice').textContent.startsWith('Suspended: the meaning card of 愛, forgotten 9 times.')`, 'the notice');
  });

  // A writing card is suspended in both scripts: the word's `suspended` says
  // "writing", whichever script's card became a leech.
  it('suspends a writing card in both scripts', { timeout: 60000 }, async () => {
    // Forgotten five times; once more makes six, the setting's number.
    await putForgottenCard(page, { id: '貓|mao1#writing', wordId: '貓|mao1', type: 'writing', lapses: 5 });
    await reloadApp(page);
    await tap(page, 'review-tab');
    await waitUntil(
      page,
      `document.getElementById('card-type').textContent.toLowerCase().includes('writing') && document.getElementById('stroke-count').textContent.startsWith('1/') && !document.getElementById('writing-area').hasAttribute('data-busy')`,
      'the writing card',
    );
    const area = await writingArea(page);
    for (const median of loadStrokeData('貓').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === 'Again').click()`);
    let cat;
    for (let attempt = 0; attempt < 50 && !cat?.suspended; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      cat = (await stored(page, 'words')).find((word) => word.id === '貓|mao1');
    }
    assert.deepEqual(cat.suspended, ['writing']);
    await waitUntil(page, `document.getElementById('review-notice').textContent.startsWith('Suspended: the writing card of 貓, forgotten 6 times.')`, 'the notice');

    // Neither writing card comes up though both are due now, in either
    // script. (Both put back as reviewed days ago: a card just graded would
    // hold back its word's other cards for a few minutes, SIBLING_GAP_MS.)
    await putForgottenCard(page, { id: '貓|mao1#writing', wordId: '貓|mao1', type: 'writing', lapses: 6 });
    await putForgottenCard(page, { id: '貓|mao1#writing#simplified', wordId: '貓|mao1', type: 'writing', lapses: 0 });
    await reloadApp(page);
    await tap(page, 'review-tab');
    await waitUntil(
      page,
      `document.getElementById('card-type').textContent !== '' || !document.getElementById('done-panel').hidden || !document.getElementById('review-start').hidden`,
      'Review',
    );
    assert.doesNotMatch(await textOf(page, 'card-type'), /writing/i);
  });

  // A leech answered right a week or more after it was last forgotten is
  // tamed, and no longer listed, until it is forgotten again (the owner,
  // 2026-12-01; leeches.js).
  it('leaves tamed leeches out of the list', async () => {
    // 貓's tone card, forgotten 7 times, last 20 days ago, and reviewed 4
    // days ago (putForgottenCard), right since every later review is.
    await putForgottenCard(page, { id: '貓|mao1#tone', wordId: '貓|mao1', type: 'tone', lapses: 7 });
    await putMiss(page, { id: 'tamed-miss', daysAgo: 20 });
    await reloadApp(page);
    await tap(page, 'words-tab');
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, `document.querySelectorAll('#word-list li').length > 0`, 'the leeches');
    assert.doesNotMatch(await textOf(page, 'word-list'), /tones/);
    // Forgotten 6 days ago, reviewed right 2 days later: not tamed yet.
    await putMiss(page, { id: 'recent-miss', daysAgo: 6 });
    await reloadApp(page);
    await tap(page, 'words-tab');
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, `document.getElementById('word-list').textContent.includes('tones · forgotten 7 times')`, 'the tone leech');
  });
});
