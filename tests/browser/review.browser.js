// Grading in Review, in a real browser: the grade suggested for a written
// word (Good, Hard after a hint or a missed character counted as passed, Again
// for a missed character),
// what is saved once a grade is chosen (how long it took too), a meaning
// card graded from its tap, the Card types setting leaving a kind of card
// out, "missed" and "right" between the characters of a word, a tone's
// verdict changed by a tap on its box, and going back to a card graded to
// change its grade.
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
  openSettings,
  tap,
  textOf,
  isShown,
  waitUntil,
  tickDecks,
  ANSWER_YES,
} from './harness.js';

const DAY = 24 * 60 * 60 * 1000;

// The suggested grade's button, whose label comes first ("Good" + "3d").
const SUGGESTED = `document.querySelector('#grade-row .grade.primary')?.firstChild.textContent`;

// One browser, and the steps in order: each builds on the one before.
describe('grading in Review', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  // Runs JavaScript in the page with `stores`: the database's stores, by name, open for writing.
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
        ${body}
        tx.oncomplete = () => {
          opening.result.close();
          resolve(JSON.stringify(result));
        };
        tx.onerror = () => reject(tx.error);
      };
    })`).then(JSON.parse);

  // Everything in one store, as a list.
  const all = (storeName) => inDatabase(`stores.${storeName}.getAll().onsuccess = (event) => { result.all = event.target.result; };`).then((result) => result.all);

  // A card learned long ago, due in `dueIn` milliseconds (negative: overdue).
  // Reviewed long ago too, or the other cards of its word would hold it back.
  const card = (id, wordId, type, dueIn) => {
    const now = Date.now();
    return {
      id,
      wordId,
      type,
      due: now + dueIn,
      firstReviewedAt: now - 100 * DAY,
      lastReviewedAt: now - 10 * DAY,
      fsrsState: {
        due: new Date(now + dueIn).toISOString(),
        stability: 10,
        difficulty: 5,
        elapsed_days: 10,
        scheduled_days: 10,
        learning_steps: 0,
        reps: 5,
        lapses: 0,
        state: 2,
        last_review: new Date(now - 10 * DAY).toISOString(),
      },
    };
  };

  // Makes these cards (by ID, with word ID and type) due now and the app
  // start again in Review, with the first of them showing. Every card's last
  // review is put long ago, or a card graded in the test before would hold
  // back the other cards of its word for a few minutes (SIBLING_GAP_MS in
  // src/session.js).
  async function makeDue(...cards) {
    await inDatabase(`
      stores.cards.getAll().onsuccess = (event) => {
        for (const card of event.target.result) {
          stores.cards.put({ ...card, lastReviewedAt: ${Date.now() - 10 * DAY} });
        }
        for (const card of ${JSON.stringify(cards.map(([id, wordId, type]) => card(id, wordId, type, -DAY)))}) {
          stores.cards.put(card);
        }
      };
    `);
    await reloadApp(page);
  }

  // Waits until the writing card's character can be written.
  async function waitForFirstStroke() {
    await waitUntil(
      page,
      `document.getElementById('stroke-count').textContent.startsWith('1/') && !document.getElementById('writing-area').hasAttribute('data-busy')`,
      'the character to be writable',
    );
  }

  // Writes a character's strokes, after `wrong` strokes that are not its
  // first (a line down the middle, where it begins with a line across).
  async function write(char, { wrong = 0 } = {}) {
    await waitForFirstStroke();
    const area = await writingArea(page);
    for (let count = 0; count < wrong; count++) {
      await drawStroke(page, area, [[512, 850], [512, 400], [512, -50]]);
    }
    for (const median of loadStrokeData(char).medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
  }

  // Holds the pen still on the writing area until the next stroke flashes
  // as a hint (src/gestures.js), as gestures.browser.js does.
  async function holdForHint() {
    await waitForFirstStroke();
    const area = await writingArea(page);
    const middle = { x: area.x + area.size / 2, y: area.y + area.size / 2 };
    const mouse = (type, point, extra) =>
      page.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', ...extra });
    await mouse('mousePressed', middle, { clickCount: 1 });
    await waitUntil(page, `document.getElementById('writing-area').hasAttribute('data-hint-shown')`, 'the hint');
    await mouse('mouseReleased', middle, { clickCount: 1 });
    await waitUntil(page, `!document.getElementById('writing-area').hasAttribute('data-busy')`, 'the quiz restarted');
  }

  // Taps the grade button with this label.
  const chooseGrade = (label) =>
    page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === '${label}').click()`);

  // The review saved last.
  const lastReview = async () => (await all('reviews')).sort((a, b) => a.time - b.time).at(-1);

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    // Three words learned long ago, with their meaning and writing cards,
    // none of them due yet. The stroke count is shown in Review, so that
    // each stroke changes the status line (drawStroke waits for that).
    await inDatabase(`
      for (const [char, pinyin, definition] of [['大', 'da4', 'big'], ['小', 'xiao3', 'small']]) {
        stores.words.put({ id: char + '|' + pinyin, traditional: char, simplified: char, pinyin, definition, order: 0, addedAt: 1, learnedAt: 1 });
      }
      for (const card of ${JSON.stringify([
        card('大|da4#meaning', '大|da4', 'meaning', 30 * DAY),
        card('大|da4#writing', '大|da4', 'writing', 30 * DAY),
        card('小|xiao3#meaning', '小|xiao3', 'meaning', 30 * DAY),
        card('小|xiao3#writing', '小|xiao3', 'writing', 30 * DAY),
        card('大小|da4xiao3#meaning', '大小|da4xiao3', 'meaning', 30 * DAY),
        card('大小|da4xiao3#writing', '大小|da4xiao3', 'writing', 30 * DAY),
      ])}) {
        stores.cards.put(card);
      }
      stores.words.put({ id: '大小|da4xiao3', traditional: '大小', simplified: '大小', pinyin: 'da4xiao3', definition: 'size', order: 0, addedAt: 1, learnedAt: 1 });
      stores.settings.put({ key: 'enabledTypes', value: ['meaning', 'writing'] });
      stores.settings.put({ key: 'strokeCountInReview', value: true });
    `);
    await reloadApp(page);
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  it('has nothing to review while no card is due', async () => {
    assert.equal(await isShown(page, 'done-panel'), true);
    assert.equal(await isShown(page, 'study-area'), false);
  });

  it('suggests Good for a word written without mistakes, and saves the grade chosen', async () => {
    // (Before the card comes up, which counts toward how long it took.)
    const before = Date.now();
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    await write('大');
    assert.equal(await page.evaluate(SUGGESTED), 'Good');
    // Each grade says when the card would come back: Again soon, Easy last.
    const waits = await page.evaluate(`[...document.querySelectorAll('#grade-row .wait')].map((wait) => wait.textContent)`);
    assert.equal(waits.length, 4);
    assert.match(waits[0], /m$/);
    assert.match(waits[3], /d$|mo$|y$/);

    await chooseGrade('Good');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    const review = await lastReview();
    assert.equal(review.cardId, '大|da4#writing');
    assert.equal(review.grade, 3);
    assert.equal(review.suggestedGrade, 3);
    assert.deepEqual(review.passedPerChar, [true]);
    assert.deepEqual(review.mistakesPerChar, [0]);
    // How long it took (timing.js): some time, no more than since the card came up.
    assert.ok(review.duration > 0 && review.duration <= Date.now() - before, `duration ${review.duration}`);
    // The card comes back days from now, not today.
    const saved = (await all('cards')).find((each) => each.id === '大|da4#writing');
    assert.ok(saved.lastReviewedAt >= before);
    assert.ok(saved.due > Date.now() + DAY, 'the card is due again too soon');
  });

  it('suggests Good after a mistake within the allowance, and saves a different grade if one is chosen', async () => {
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    // 大 has three strokes: one mistake is forgiven, and the word is Good.
    await write('大', { wrong: 1 });
    assert.equal(await page.evaluate(SUGGESTED), 'Good');
    await chooseGrade('Hard');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    const review = await lastReview();
    assert.equal(review.grade, 2);
    assert.equal(review.suggestedGrade, 3);
    assert.deepEqual(review.mistakesPerChar, [1]);
  });

  it('suggests Again for a character missed, and brings the card back soon', async () => {
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    // Two mistakes are too many for three strokes.
    await write('大', { wrong: 2 });
    assert.equal(await page.evaluate(SUGGESTED), 'Again');
    await chooseGrade('Again');
    const review = await lastReview();
    assert.equal(review.grade, 1);
    assert.equal(review.suggestedGrade, 1);
    assert.deepEqual(review.passedPerChar, [false]);
    const saved = (await all('cards')).find((each) => each.id === '大|da4#writing');
    assert.ok(saved.due < Date.now() + 60 * 60 * 1000, 'a forgotten card should come back within the hour');
    assert.equal(saved.fsrsState.lapses, 1);
  });

  it('counts a character written with a hint as missed, unless the setting says Hard', async () => {
    await makeDue(['小|xiao3#writing', '小|xiao3', 'writing']);
    await holdForHint();
    await write('小');
    assert.equal(await page.evaluate(SUGGESTED), 'Again');
    await chooseGrade('Again');
    assert.equal((await lastReview()).hintPerChar?.[0], true);

    await openSettings(page, 'settings-writing');
    await page.evaluate(`(() => {
      const list = document.getElementById('hint-select');
      list.value = 'hard';
      list.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    // The setting is saved before it takes effect; reloading reads it back.
    await waitUntil(page, `document.getElementById('hint-select').value === 'hard'`);
    await inDatabase(`stores.settings.get('hintCountsAs').onsuccess = (event) => { result.value = event.target.result?.value; };`).then(
      (result) => assert.equal(result.value, 'hard'),
    );
    await tap(page, 'settings-close');
    await makeDue(['小|xiao3#writing', '小|xiao3', 'writing']);
    await holdForHint();
    await write('小');
    assert.equal(await page.evaluate(SUGGESTED), 'Hard');
    await chooseGrade('Hard');
    const review = await lastReview();
    assert.equal(review.suggestedGrade, 2);
    assert.deepEqual(review.passedPerChar, [true]);
  });

  it('grades a meaning card once it is tapped, Good suggested', async () => {
    await makeDue(['小|xiao3#meaning', '小|xiao3', 'meaning']);
    await waitUntil(page, `!document.getElementById('card-face').hidden && document.getElementById('card-face').textContent.includes('小')`, 'the card');
    assert.equal(await isShown(page, 'grade-row'), false);
    // While a card is up, pulling down doesn't reload the page (style.css).
    assert.equal(await page.evaluate(`getComputedStyle(document.documentElement).overscrollBehaviorY`), 'contain');
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.match(await textOf(page, 'card-face'), /small/);
    assert.equal(await page.evaluate(SUGGESTED), 'Good');
    await chooseGrade('Easy');
    const review = await lastReview();
    assert.equal(review.cardId, '小|xiao3#meaning');
    assert.equal(typeof review.duration, 'number');
    assert.equal(review.grade, 4);
    assert.equal(review.suggestedGrade, 3);
  });

  // Run-through pass 7 (2026-12-20): a meaning card showed its answer only
  // on a tap, so Review stopped there for a keyboard. Enter or Space shows
  // it, as on the other cards; then a digit grades.
  it('shows a meaning card\'s answer with Enter, and grades it with a key', async () => {
    await makeDue(['小|xiao3#meaning', '小|xiao3', 'meaning']);
    await waitUntil(page, `!document.getElementById('card-face').hidden && document.getElementById('card-face').textContent.includes('小')`, 'the card');
    await page.evaluate(`document.activeElement?.blur()`);
    const key = async (name, code, keyCode, text) => {
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: keyCode });
      if (text) {
        await page.send('Input.dispatchKeyEvent', { type: 'char', key: name, code, windowsVirtualKeyCode: keyCode, text });
      }
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: keyCode });
    };
    await key('Enter', 'Enter', 13, '\r');
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.match(await textOf(page, 'card-face'), /small/);
    await key('2', 'Digit2', 50, '2');
    await waitUntil(page, `document.getElementById('grade-row').hidden`, 'the card graded');
    const review = await lastReview();
    assert.equal(review.cardId, '小|xiao3#meaning');
    assert.equal(review.grade, 2);
  });

  it("labels a word's part of speech beside its meaning, on a meaning card only with the answer", async () => {
    const labels = (where) => page.evaluate(`[...document.querySelectorAll('${where} .pos')].map((part) => part.getAttribute('aria-label')).join(' ')`);
    await inDatabase(`
      stores.words.put({ id: '影響|ying3xiang3', traditional: '影響', simplified: '影响', pinyin: 'ying3xiang3', definition: 'influence; to affect', order: 0, addedAt: 1, learnedAt: 1 });
    `);
    await makeDue(['影響|ying3xiang3#meaning', '影響|ying3xiang3', 'meaning']);
    await waitUntil(page, `!document.getElementById('card-face').hidden && document.getElementById('card-face').textContent.includes('影響')`, 'the card');
    assert.equal(await page.evaluate(`document.querySelectorAll('#review-header .pos, #card-face .pos').length`), 0);
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `document.querySelector('#card-face .pos')`, 'the label');
    assert.equal(await labels('#card-face'), 'verb noun');
    assert.equal(await page.evaluate(`document.querySelector('#card-face .pos-label').nextElementSibling.matches('.face-meaning')`), true);

    await inDatabase(`
      stores.cards.delete('影響|ying3xiang3#meaning');
      stores.cards.delete('影響|ying3xiang3#writing');
    `);
    // A writing card shows it from the start, in front of the meaning, and
    // the meaning's own text stays as it is.
    await makeDue(['影響|ying3xiang3#writing', '影響|ying3xiang3', 'writing']);
    await waitUntil(page, `document.querySelector('#prompt-meaning .pos')`, 'the label above the writing card');
    assert.equal(await labels('#prompt-meaning'), 'verb noun');
    assert.equal(await textOf(page, 'prompt-meaning'), 'influence; to affect');

    // Switched off in Settings: none.
    await page.evaluate(`document.getElementById('parts-of-speech-checkbox').click()`);
    await waitUntil(page, `!document.getElementById('parts-of-speech-checkbox').checked`, 'the switch off');
    await makeDue(['影響|ying3xiang3#writing', '影響|ying3xiang3', 'writing']);
    await waitUntil(page, `document.getElementById('prompt-meaning').textContent === 'influence; to affect'`, 'the card again');
    assert.equal(await page.evaluate(`document.querySelectorAll('.pos').length`), 0);
    await page.evaluate(`document.getElementById('parts-of-speech-checkbox').click()`);
    await inDatabase(`
      stores.cards.delete('影響|ying3xiang3#meaning');
      stores.cards.delete('影響|ying3xiang3#writing');
      stores.words.delete('影響|ying3xiang3');
    `);
  });

  it("shows two of the word's measure words under a meaning card's answer, and a tap on one leaves the card", async () => {
    await inDatabase(`
      stores.words.put({ id: '老師|lao3shi1', traditional: '老師', simplified: '老师', pinyin: 'lao3shi1', definition: 'teacher', order: 0, addedAt: 1, learnedAt: 1 });
    `);
    await makeDue(['老師|lao3shi1#meaning', '老師|lao3shi1', 'meaning']);
    await waitUntil(page, `!document.getElementById('card-face').hidden && document.getElementById('card-face').textContent.includes('老師')`, 'the card');
    // Not while the card asks.
    assert.equal(await page.evaluate(`!!document.querySelector('#card-face .measure-words')`), false);
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `document.querySelector('#card-face .face-measure-words')`, 'the measure words');
    // Two at most on a card (老師 has three: 個, 位, 名), right under the meaning.
    assert.equal(await textOf(page, '#card-face .face-measure-words'), 'Measure words: 個 gè · 位 wèi');
    assert.equal(await page.evaluate(`document.querySelector('#card-face .face-meaning').nextElementSibling.matches('.face-measure-words')`), true);
    // A tap on 個 opens its popup; the card stays, its grades still offered.
    await page.evaluate(`(() => {
      const button = document.querySelector('#card-face .measure-word');
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
      button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true }));
      button.click();
    })()`);
    await waitUntil(page, `document.getElementById('word-peek').matches(':popover-open') && document.getElementById('word-peek-pinyin').textContent === 'gè'`, 'the popup');
    assert.equal(await isShown(page, 'grade-row'), true);
    assert.match(await textOf(page, 'card-face'), /老師/);
    // Graded with a key, which closes no popup by itself as a tap beside it
    // does: the popup goes with the card its word was on.
    const pressGood = `document.dispatchEvent(new KeyboardEvent('keydown', { key: '3', bubbles: true }))`;
    const peekOpen = `document.getElementById('word-peek').matches(':popover-open')`;
    await page.evaluate(pressGood);
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    await waitUntil(page, `!${peekOpen}`, 'the popup gone with its card');
    // Graded while the tapped word is still being looked up: no popup after.
    await makeDue(['老師|lao3shi1#meaning', '老師|lao3shi1', 'meaning']);
    await waitUntil(page, `!document.getElementById('card-face').hidden && document.getElementById('card-face').textContent.includes('老師')`, 'the card again');
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `document.querySelector('#card-face .face-measure-words') && !document.getElementById('grade-row').hidden`, 'the answer again');
    await page.evaluate(`document.querySelector('#card-face .measure-word').click(); ${pressGood}`);
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review again');
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(await page.evaluate(peekOpen), false);
    // Gone again, so that the tests after this one have their three words only.
    await inDatabase(`
      stores.words.delete('老師|lao3shi1');
      stores.cards.delete('老師|lao3shi1#meaning');
    `);
    await reloadApp(page);
  });

  // The owner, 2026-10-24: an old character flashed up on the writing area.
  // The next word's stroke data is held back here, so the area is seen
  // while it loads: nothing of the word before may be on it.
  it('empties the writing area before the next word has loaded', async () => {
    await makeDue(['大|da4#writing', '大|da4', 'writing'], ['小|xiao3#writing', '小|xiao3', 'writing']);
    await waitForFirstStroke();
    const first = (await textOf(page, 'prompt-meaning')) === 'big' ? '大' : '小';
    await write(first);
    const drawnPaths = `document.querySelectorAll('#writing-area .drawn-strokes path').length`;
    assert.ok((await page.evaluate(drawnPaths)) > 0);
    await page.evaluate(`(() => {
      const fetchNow = window.fetch;
      window.fetch = (url, ...rest) =>
        String(url).includes('char-data')
          ? new Promise((resolve) => setTimeout(() => resolve(fetchNow(url, ...rest)), 600))
          : fetchNow(url, ...rest);
    })()`);
    const meaning = first === '大' ? 'big' : 'small';
    await chooseGrade(await page.evaluate(SUGGESTED));
    await waitUntil(page, `document.getElementById('prompt-meaning').textContent !== '${meaning}'`, 'the next card');
    assert.equal(await page.evaluate(drawnPaths), 0);
    // The other card graded too, for the tests after this one.
    await write(first === '大' ? '小' : '大');
    await chooseGrade(await page.evaluate(SUGGESTED));
  });

  // The owner, 2026-11-10: at every start, the meaning of 幇 (a rare form
  // of 幫 brought over from Skritter, with no stroke data) flashed by before
  // the first card. Its writing card, the most overdue, was shown and only
  // then found unwritable. It must be passed over without being shown.
  it('passes over a writing card without stroke data before it is shown', async () => {
    await inDatabase(`stores.words.get('大|da4').onsuccess = (event) => {
      stores.words.put({
        id: '幇|bang1',
        traditional: '幇',
        simplified: '帮',
        pinyin: 'bang1',
        definition: 'to help',
        order: 0,
        addedAt: Date.now(),
        decks: event.target.result.decks,
      });
    };
    stores.cards.put(${JSON.stringify(card('幇|bang1#writing', '幇|bang1', 'writing', -30 * DAY))});`);
    // Every meaning put on the page from the start, before the app's code runs.
    await page.send('Page.enable');
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__meanings = [];
        new MutationObserver(() => {
          const text = document.getElementById('prompt-meaning')?.textContent;
          if (text && window.__meanings.at(-1) !== text) {
            window.__meanings.push(text);
          }
        }).observe(document, { subtree: true, childList: true, characterData: true });`,
    });
    try {
      await makeDue(['大|da4#writing', '大|da4', 'writing']);
      await waitForFirstStroke();
      assert.equal(await textOf(page, 'prompt-meaning'), 'big');
      assert.deepEqual(await page.evaluate(`window.__meanings.filter((text) => text.includes('help'))`), []);
    } finally {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
    // Put back as it was, for the tests after this one.
    await write('大');
    await chooseGrade(await page.evaluate(SUGGESTED));
    await inDatabase(`stores.words.delete('幇|bang1'); stores.cards.delete('幇|bang1#writing');`);
  });

  // A word saved in its panel is all Review takes from the Decks tab
  // (afterWordChange in wordsPanel.js): what the tab holds of other words
  // may be older than Review's. Here both cards are graded after the tab
  // read them, and a word's page opened from Review reads only its word.
  it('keeps the cards graded since the Words tab read them, when a word is saved from About', async () => {
    await makeDue(['大|da4#meaning', '大|da4', 'meaning'], ['小|xiao3#meaning', '小|xiao3', 'meaning']);
    await tap(page, 'words-tab');
    await waitUntil(page, `document.querySelectorAll('#word-list li').length > 0`, 'the words read');
    await tap(page, 'review-tab');
    for (let count = 0; count < 2; count++) {
      await waitUntil(page, `document.getElementById('grade-row').hidden && /[大小]/.test(document.getElementById('card-face').textContent)`, 'a meaning card');
      await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
      await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
      await chooseGrade('Good');
    }
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    // The last card's word, from About on the card looked back at, edited.
    await waitUntil(page, `!document.getElementById('look-back-button').hidden`, 'the way back');
    await tap(page, 'look-back-button');
    await tap(page, 'card-about-button');
    await waitUntil(page, `/[大小]/.test(document.getElementById('word-page').dataset.shown || '')`, "the word's page");
    await tap(page, 'word-page-edit');
    await waitUntil(page, `document.getElementById('word-dialog').open`, 'the edit panel');
    const definition = await page.evaluate(`document.getElementById('edit-definition').value`);
    await page.evaluate(`(() => {
      document.getElementById('edit-definition').value = '${definition} (edited)';
      document.getElementById('word-dialog-form').requestSubmit();
    })()`);
    await waitUntil(page, `!document.getElementById('word-dialog').open`, 'the panel closed');
    // Review again: still done, the other card not back from the tab's copy.
    await tap(page, 'review-tab');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review', 2000);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(await isShown(page, 'done-panel'), true);
    // The meaning as it was, for the tests after this one.
    await inDatabase(`stores.words.getAll().onsuccess = (event) => {
      for (const word of event.target.result.filter((each) => each.definition.endsWith(' (edited)'))) {
        stores.words.put({ ...word, definition: word.definition.replace(' (edited)', '') });
      }
    };`);
  });

  // No pause after the answer is shown (the owner, 2026-10-24): a new touch
  // moves on at once, while the end of the touch that showed it does not.
  it('takes a new tap at once after the answer, but not the end of the touch before', async () => {
    await makeDue(['小|xiao3#meaning', '小|xiao3', 'meaning']);
    await waitUntil(page, `document.getElementById('card-face').textContent.includes('小')`, 'the card');
    const face = `document.getElementById('card-face')`;
    const fire = (type) => `${face}.dispatchEvent(new PointerEvent('${type}', { bubbles: true, isPrimary: true }))`;
    // Down and up in one go: the answer shows, and a second lift without a
    // new touch is still that tap.
    await page.evaluate(`${fire('pointerdown')}; ${fire('pointerup')}; ${fire('pointerup')}`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.equal(await isShown(page, 'grade-row'), true);
    const before = (await lastReview())?.id;
    // A new touch right away takes the suggestion, Good.
    await page.evaluate(`${fire('pointerdown')}; ${fire('pointerup')}`);
    await waitUntil(page, `document.getElementById('grade-row').hidden`, 'the grade taken');
    const review = await lastReview();
    assert.notEqual(review.id, before);
    assert.equal(review.cardId, '小|xiao3#meaning');
    assert.equal(review.grade, 3);
  });

  it('leaves out the kinds of card switched off in Card types', async () => {
    await makeDue(['大|da4#writing', '大|da4', 'writing'], ['小|xiao3#meaning', '小|xiao3', 'meaning']);
    const writingBox = `document.querySelector('#settings-panel [data-card-type="writing"]')`;
    const setWriting = (on) =>
      page.evaluate(`(() => {
        const box = ${writingBox};
        box.checked = ${on};
        box.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);

    await openSettings(page, 'settings-learning');
    await setWriting(false);
    await tap(page, 'settings-close');
    // Only the meaning card is left: once it is graded, Review is done.
    await waitUntil(page, `document.getElementById('card-face').textContent.includes('小')`, 'the meaning card');
    assert.equal(await isShown(page, 'writing-row'), false);
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await chooseGrade('Good');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');

    // Switched on again, the writing card comes back.
    await openSettings(page, 'settings-learning');
    await setWriting(true);
    await tap(page, 'settings-close');
    await waitUntil(page, `document.getElementById('done-panel').hidden`, 'a card again');
    await waitForFirstStroke();
    assert.equal(await textOf(page, 'prompt-meaning'), 'big');
  });

  // The test browser hasn't promised to keep the data (no installed app), so
  // the words are at risk (wordsAtRisk in storageAdvice.js).
  it('says at the end of every Review that the words may be lost, until put away or switched off', async () => {
    const gradeMeaning = async () => {
      await makeDue(['小|xiao3#meaning', '小|xiao3', 'meaning']);
      await waitUntil(page, `document.getElementById('card-face').textContent.includes('小')`, 'the meaning card');
      await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
      await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
      await chooseGrade('Good');
      await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    };
    const messageShown = `!document.getElementById('storage-message').hidden`;
    // The test before leaves 大's writing card due: not today.
    await inDatabase(`stores.cards.get('大|da4#writing').onsuccess = (event) => {
      stores.cards.put({ ...event.target.result, due: Date.now() + 30 * ${DAY} });
    };`);

    await gradeMeaning();
    await waitUntil(page, messageShown, 'the message');
    assert.match(await textOf(page, 'storage-message'), /^Keep your words safe\. Install 玉兔中文 as an app/);
    // "Not now" puts it away until the app is opened again.
    await tap(page, 'storage-message-close');
    assert.equal(await isShown(page, 'storage-message'), false);
    await page.evaluate(`document.getElementById('learn-next-button').click()`);
    await page.evaluate(`document.getElementById('review-tab').click()`);
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'Review again');
    assert.equal(await isShown(page, 'storage-message'), false);
    // Opened again (makeDue reloads the app): it is back.
    await gradeMeaning();
    await waitUntil(page, messageShown, 'the message again');

    // Settings can switch it off, after a warning.
    await openSettings(page, 'settings-data');
    await waitUntil(page, `!document.getElementById('keep-reminder-button').hidden`, 'the switch');
    assert.equal(await textOf(page, 'keep-reminder-button'), 'Stop the reminder in Review and Learn');
    await page.evaluate(ANSWER_YES);
    await tap(page, 'keep-reminder-button');
    await waitUntil(page, `document.getElementById('keep-reminder-button').textContent === 'Show the reminder in Review and Learn again'`, 'switched off');
    await tap(page, 'settings-close');
    await gradeMeaning();
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(await isShown(page, 'storage-message'), false);

    // Switched on again for the tests after this one.
    await openSettings(page, 'settings-data');
    await waitUntil(page, `document.getElementById('keep-reminder-button').textContent === 'Show the reminder in Review and Learn again'`, 'the switch');
    await tap(page, 'keep-reminder-button');
    await waitUntil(page, `document.getElementById('keep-reminder-button').textContent === 'Stop the reminder in Review and Learn'`, 'switched on');
    await tap(page, 'settings-close');
  });

  it('offers Wrong and Right with the setting Grade buttons, Right saved as Good', async () => {
    const buttonsSetting = (value) =>
      page.evaluate(`(() => {
        const list = document.getElementById('grade-buttons-select');
        list.value = '${value}';
        list.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
    await openSettings(page, 'settings-studying');
    await buttonsSetting('two');
    await waitUntil(page, `document.getElementById('grade-buttons-select').value === 'two'`);
    await inDatabase(`stores.settings.get('gradeButtons').onsuccess = (event) => { result.value = event.target.result?.value; };`).then(
      (result) => assert.equal(result.value, 'two'),
    );
    await tap(page, 'settings-close');

    // A mistake within the allowance: Good is suggested, so Right is highlighted.
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    await write('大', { wrong: 1 });
    const labels = await page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].map((button) => button.firstChild.textContent)`);
    assert.deepEqual(labels, ['Wrong', 'Right']);
    assert.equal(await page.evaluate(SUGGESTED), 'Right');
    // The key 2 presses Right.
    await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true }))`);
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    const review = await lastReview();
    assert.equal(review.grade, 3);
    assert.equal(review.suggestedGrade, 3);

    await openSettings(page, 'settings-studying');
    await buttonsSetting('four');
    await waitUntil(page, `document.getElementById('grade-buttons-select').value === 'four'`);
    await tap(page, 'settings-close');
  });

  it('saves How much to remember as a number, 90% unless chosen', async () => {
    const retentionSetting = (value) =>
      page.evaluate(`(() => {
        const list = document.getElementById('retention-select');
        list.value = '${value}';
        list.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
    await openSettings(page, 'settings-studying');
    const choices = await page.evaluate(`[...document.getElementById('retention-select').options].map((option) => [option.value, option.textContent])`);
    assert.deepEqual(choices, [['0.8', '80%'], ['0.85', '85%'], ['0.9', '90%'], ['0.95', '95%']]);
    assert.equal(await page.evaluate(`document.getElementById('retention-select').value`), '0.9');
    await retentionSetting('0.95');
    await waitUntil(page, `document.getElementById('retention-select').value === '0.95'`);
    // The setting is saved a moment after the change (settings.js awaits
    // the database), so the test asks again until it is there.
    const savedAs = async (expected) => {
      for (let tries = 0; tries < 50; tries++) {
        const { value } = await inDatabase(
          `stores.settings.get('targetRetention').onsuccess = (event) => { result.value = event.target.result?.value; };`,
        );
        if (value === expected) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.fail(`targetRetention never saved as ${expected}`);
    };
    await savedAs(0.95);
    await retentionSetting('0.9');
    await savedAs(0.9);
    await tap(page, 'settings-close');
  });

  it('offers missed and right between the characters of a word, the verdict changed by a tap', async () => {
    await makeDue(['大小|da4xiao3#writing', '大小|da4xiao3', 'writing']);
    await waitForFirstStroke();
    const area = await writingArea(page);
    // 大 with two mistakes: judged missed.
    for (let count = 0; count < 2; count++) {
      await drawStroke(page, area, [[512, 850], [512, 400], [512, -50]]);
    }
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('verdict-row').hidden`, 'the verdict buttons');
    const buttons = `[...document.querySelectorAll('#verdict-row .verdict')]`;
    const state = () =>
      page.evaluate(`${buttons}.map((button) => [button.textContent, button.getAttribute('aria-pressed')])`);
    assert.deepEqual(await state(), [['✕ 大 missed', 'true'], ['✓ 大 right', 'false']]);
    assert.ok(await page.evaluate(`document.querySelector('#word-row .slot').classList.contains('missed')`));

    // Right: the box turns green and the button is pressed.
    await page.evaluate(`${buttons}[1].click()`);
    assert.deepEqual(await state(), [['✕ 大 missed', 'false'], ['✓ 大 right', 'true']]);
    assert.ok(await page.evaluate(`document.querySelector('#word-row .slot').classList.contains('passed')`));

    // No Next button between characters (the owner, 2026-10-26); the ›
    // arrow says it goes on. Enter on a keyboard, as a tap on the area: on
    // to 小. The buttons go, and after it the grades take their place.
    assert.equal(await isShown(page, 'next-button'), false);
    assert.equal(await page.evaluate(`document.getElementById('skip-button').getAttribute('aria-label')`), 'Next character');
    for (const type of ['keyDown', 'keyUp']) {
      await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    }
    await waitUntil(page, `document.getElementById('verdict-row').hidden`, 'the verdict buttons to go');
    await waitForFirstStroke();
    for (const median of loadStrokeData('小').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.ok(await page.evaluate(`document.getElementById('verdict-row').hidden`));
    // 大 judged missed, counted as passed: Hard.
    assert.equal(await page.evaluate(SUGGESTED), 'Hard');
    await chooseGrade('Hard');
    const review = await lastReview();
    assert.deepEqual(review.passedPerChar, [true, true]);
    assert.deepEqual(review.suggestedPerChar, [false, true]);
  });

  it('goes back to the card graded before, with the raw input, and corrects its grade', async () => {
    await makeDue(['大|da4#writing', '大|da4', 'writing'], ['小|xiao3#writing', '小|xiao3', 'writing']);
    const reviewsBefore = (await all('reviews')).length;
    // The first card: no card before it, so ‹ is not offered.
    await waitForFirstStroke();
    assert.ok(await page.evaluate(`document.getElementById('back-button').classList.contains('unavailable')`));
    const first = await page.evaluate(`document.getElementById('prompt-meaning').textContent`);
    const char = first === 'big' ? '大' : '小';
    const other = char === '大' ? '小' : '大';
    await write(char);
    await chooseGrade('Good');

    // The next card, untouched: ‹ goes back to the one graded.
    await waitForFirstStroke();
    await waitUntil(page, `!document.getElementById('back-button').classList.contains('unavailable')`, 'the way back');
    await tap(page, 'back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing · 1 back'`, 'the card before');
    // The raw input is there, and the grade given is pressed.
    assert.ok(await page.evaluate(`document.querySelectorAll('#card-face .past-square .drawn-strokes path').length > 0`));
    const pressed = `document.querySelector('#grade-row .grade[aria-pressed="true"]')?.firstChild.textContent`;
    assert.equal(await page.evaluate(pressed), 'Good');
    assert.ok(await page.evaluate(`document.getElementById('past-back-button').classList.contains('unavailable')`));
    // "About this word" on it, with the strip for this card (the owner,
    // 2026-10-31), its label without "1 back".
    assert.ok(await page.evaluate(`document.querySelector('#card-face #card-about-button:not([hidden])')`));
    await tap(page, 'card-about-button');
    await waitUntil(page, `document.querySelector('#word-page .page-this-card')`, 'the strip for this card');
    assert.match(await page.evaluate(`document.querySelector('#word-page .page-this-card').textContent`), /Writing/);
    assert.doesNotMatch(await page.evaluate(`document.querySelector('#word-page .page-this-card').textContent`), /back/);
    await tap(page, 'word-page-close');
    await waitUntil(page, `!document.getElementById('word-page').open`, 'the page to close');

    // Again instead: the same review corrected, no new one, the card due soon.
    await chooseGrade('Again');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing'`, 'back to the card on screen');
    const reviews = await all('reviews');
    assert.equal(reviews.length, reviewsBefore + 1);
    const cardId = char === '大' ? '大|da4#writing' : '小|xiao3#writing';
    const corrected = reviews.filter((review) => review.cardId === cardId).sort((a, b) => a.time - b.time).at(-1);
    assert.equal(corrected.grade, 1);
    assert.deepEqual(corrected.passedPerChar, [false]);
    const saved = (await all('cards')).find((each) => each.id === cardId);
    assert.ok(saved.due < Date.now() + 60 * 60 * 1000, 'a forgotten card should come back within the hour');
    assert.equal(saved.fsrsState.lapses, 1);

    // The card on screen is the other word. Begun, ‹ still goes back, and
    // coming forward finds it as it was left (the owner, 2026-10-31): the
    // stroke drawn is still there, and the rest finishes it.
    await waitForFirstStroke();
    assert.equal(await page.evaluate(`document.getElementById('prompt-meaning').textContent`), other === '大' ? 'big' : 'small');
    const area = await writingArea(page);
    const { medians } = loadStrokeData(other);
    await drawStroke(page, area, medians[0]);
    const drawnStrokes = `document.querySelectorAll('#writing-area .drawn-strokes path').length`;
    assert.equal(await page.evaluate(drawnStrokes), 1);
    assert.ok(!(await page.evaluate(`document.getElementById('back-button').classList.contains('unavailable')`)));
    await tap(page, 'back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing · 1 back'`, 'the card before');
    await tap(page, 'past-forward-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing'`, 'the card left');
    assert.equal(await page.evaluate(drawnStrokes), 1);
    assert.equal(await page.evaluate(`document.getElementById('prompt-meaning').textContent`), other === '大' ? 'big' : 'small');
    for (const median of medians.slice(1)) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.equal(await page.evaluate(SUGGESTED), 'Good');
  });

  it('changes a character\'s verdict on a card looked back at from the end of Review', async () => {
    // Only 大小 due: the test before left the other word's card due.
    await inDatabase(`
      for (const card of ${JSON.stringify([card('大|da4#writing', '大|da4', 'writing', 30 * DAY), card('小|xiao3#writing', '小|xiao3', 'writing', 30 * DAY)])}) {
        stores.cards.put(card);
      }
    `);
    await makeDue(['大小|da4xiao3#writing', '大小|da4xiao3', 'writing']);
    await waitForFirstStroke();
    const area = await writingArea(page);
    // 大 with two mistakes (missed), then 小: Again.
    for (let count = 0; count < 2; count++) {
      await drawStroke(page, area, [[512, 850], [512, 400], [512, -50]]);
    }
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('verdict-row').hidden`, 'the verdict buttons');
    await tap(page, 'skip-button');
    await write('小');
    assert.equal(await page.evaluate(SUGGESTED), 'Again');
    await chooseGrade('Again');

    // The end of Review: back to the last card from there.
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    await waitUntil(page, `!document.getElementById('look-back-button').hidden`, 'the way back');
    await tap(page, 'look-back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing · 1 back'`, 'the card before');
    const squares = `[...document.querySelectorAll('#card-face .past-square')]`;
    assert.deepEqual(await page.evaluate(`${squares}.map((square) => square.className)`), ['past-square missed', 'past-square passed']);
    // 大 right after all: Hard (it was judged missed), saved at once.
    await page.evaluate(`${squares}[0].click()`);
    await waitUntil(page, `document.querySelector('#card-face .past-square').classList.contains('passed')`, 'the verdict changed');
    const review = (await all('reviews')).filter((each) => each.cardId === '大小|da4xiao3#writing').sort((a, b) => a.time - b.time).at(-1);
    assert.deepEqual(review.passedPerChar, [true, true]);
    assert.equal(review.grade, 2);
    assert.equal(await page.evaluate(`document.querySelector('#grade-row .grade[aria-pressed="true"]')?.firstChild.textContent`), 'Hard');
    // › goes on: nothing is due, so back to the end of Review.
    await tap(page, 'past-forward-button');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review again');
  });

  it('changes a tone\'s verdict by a tap on its box, as on a writing card, also on a card looked back at', async () => {
    // Only 大小's tone card due, with tone cards switched on for this test.
    await inDatabase(`
      for (const card of ${JSON.stringify(['大|da4', '小|xiao3', '大小|da4xiao3'].flatMap((id) => ['meaning', 'writing'].map((type) => card(id + '#' + type, id, type, 30 * DAY))))}) {
        stores.cards.put(card);
      }
      stores.settings.put({ key: 'enabledTypes', value: ['meaning', 'writing', 'tone'] });
    `);
    try {
      await answerToneCard();
    } finally {
      await inDatabase(`stores.settings.put({ key: 'enabledTypes', value: ['meaning', 'writing'] });`);
      await reloadApp(page);
    }
  });

  it('waits after a right tone for a tap, which is not a dot, or takes the next answer at once', async () => {
    await inDatabase(`
      for (const card of ${JSON.stringify(['大|da4', '小|xiao3', '大小|da4xiao3'].flatMap((id) => ['meaning', 'writing'].map((type) => card(id + '#' + type, id, type, 30 * DAY))))}) {
        stores.cards.put(card);
      }
      stores.settings.put({ key: 'enabledTypes', value: ['meaning', 'writing', 'tone'] });
    `);
    try {
      const toneButton = (tone) => page.evaluate(`document.querySelector('#tone-buttons [data-tone="${tone}"]').click()`);
      // A real tap in the middle of the card's face (a dot, were it asking).
      const tapFace = async () => {
        const middle = await page.evaluate(`(() => {
          const box = document.getElementById('card-face').getBoundingClientRect();
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        })()`);
        for (const type of ['mousePressed', 'mouseReleased']) {
          await page.send('Input.dispatchMouseEvent', { type, ...middle, button: 'left', clickCount: 1 });
        }
      };
      const slotClasses = () => page.evaluate(`[...document.querySelectorAll('#word-row .slot')].map((slot) => slot.classList.contains('passed') ? 'passed' : slot.classList.contains('missed') ? 'missed' : '')`);

      // Both tones at once: the second is 小's, not lost in 大's pause.
      await makeDue(['大小|da4xiao3#tone', '大小|da4xiao3', 'tone']);
      await waitUntil(page, `document.getElementById('status').textContent.includes('1 of 2')`, 'the tone of 大');
      await toneButton(4);
      await toneButton(3);
      await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
      assert.deepEqual(await slotClasses(), ['passed', 'passed']);
      await chooseGrade('Good');

      // After a right tone the card waits for a tap (tester 4, 2026-10-27:
      // it went on by itself, and the tap meant to go on became a neutral
      // tone); the tap goes on and isn't taken for the neutral tone. After
      // the last one the result comes at once.
      await makeDue(['大小|da4xiao3#tone', '大小|da4xiao3', 'tone']);
      await waitUntil(page, `document.getElementById('status').textContent.includes('1 of 2')`, 'the tone of 大');
      await toneButton(4);
      await new Promise((resolve) => setTimeout(resolve, 700));
      assert.equal(await textOf(page, 'status'), 'Right. Tap to continue.');
      await tapFace();
      assert.match(await textOf(page, 'status'), /2 of 2/);
      assert.deepEqual(await slotClasses(), ['passed', '']);
      await toneButton(3);
      await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
      assert.equal(await textOf(page, 'status'), 'All tones right');
      assert.equal(await page.evaluate(SUGGESTED), 'Good');
      await chooseGrade('Good');
    } finally {
      await inDatabase(`stores.settings.put({ key: 'enabledTypes', value: ['meaning', 'writing'] });`);
      await reloadApp(page);
    }
  });

  async function answerToneCard() {
    await makeDue(['大小|da4xiao3#tone', '大小|da4xiao3', 'tone']);
    // After a right tone the card waits for a tap, but a tone button answers
    // the next character directly (src/toneFlow.js).
    const giveTone = async (tone, which) => {
      await waitUntil(
        page,
        `document.getElementById('status').textContent.includes('${which} of 2') || (${which} > 1 && document.getElementById('status').textContent.startsWith('Right.'))`,
        `the tone of character ${which}`,
      );
      await page.evaluate(`document.querySelector('#tone-buttons [data-tone="${tone}"]').click()`);
    };
    const slots = `[...document.querySelectorAll('#word-row .slot')]`;
    const slotClasses = () => page.evaluate(`${slots}.map((slot) => [slot.tagName, slot.classList.contains('passed') ? 'passed' : slot.classList.contains('missed') ? 'missed' : ''])`);

    // 大 right (dà), 小 wrong (xiāo): Again suggested.
    await giveTone(4, 1);
    await giveTone(1, 2);
    assert.deepEqual(await slotClasses(), [['BUTTON', 'passed'], ['BUTTON', 'missed']]);
    // No Next button: › goes on, here named so (the owner, 2026-10-26).
    assert.equal(await page.evaluate(`document.getElementById('tone-next-button')`), null);
    assert.equal(await page.evaluate(`document.getElementById('tone-skip-button').getAttribute('aria-label')`), 'Go on');
    await tap(page, 'tone-skip-button');
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.equal(await page.evaluate(SUGGESTED), 'Again');

    // 小's box tapped: right after all, Good suggested, what was answered still said.
    await page.evaluate(`${slots}[1].click()`);
    assert.deepEqual(await slotClasses(), [['BUTTON', 'passed'], ['BUTTON', 'passed']]);
    assert.equal(await page.evaluate(SUGGESTED), 'Good');
    assert.equal(await textOf(page, 'status'), 'All tones right');
    assert.match(await textOf(page, 'card-face'), /You answered dàxiāo\./);
    await chooseGrade('Good');
    let review = await lastReview();
    assert.equal(review.cardId, '大小|da4xiao3#tone');
    assert.deepEqual(review.passedPerChar, [true, true]);
    assert.deepEqual(review.givenTones, [4, 1]);
    assert.equal(review.grade, 3);

    // Looked back at with ‹ from the next card (a tone card new for 大 or
    // 小): a square for each character, and a tap on one changes its
    // verdict and the grade, saved at once.
    await waitUntil(page, `document.getElementById('status').textContent === 'Which tone?'`, 'the next tone card');
    await waitUntil(page, `!document.getElementById('tone-back-button').classList.contains('unavailable')`, 'the way back');
    await tap(page, 'tone-back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Tone · 1 back'`, 'the card before');
    const squares = `[...document.querySelectorAll('#card-face .past-square')]`;
    assert.deepEqual(await page.evaluate(`${squares}.map((square) => square.className + ' ' + square.textContent)`), ['past-square passed 大', 'past-square passed 小']);
    assert.equal(await textOf(page, 'prompt-meaning'), 'size');
    await page.evaluate(`${squares}[1].click()`);
    await waitUntil(page, `document.querySelectorAll('#card-face .past-square')[1]?.classList.contains('missed')`, 'the verdict changed');
    review = (await all('reviews')).filter((each) => each.cardId === '大小|da4xiao3#tone').sort((a, b) => a.time - b.time).at(-1);
    assert.deepEqual(review.passedPerChar, [true, false]);
    assert.equal(review.grade, 1);
    assert.equal(await page.evaluate(`document.querySelector('#grade-row .grade[aria-pressed="true"]')?.firstChild.textContent`), 'Again');

    // › brings back the tone card left, as it was, still answered by the
    // tone buttons (toneFlow's pause and resume).
    await tap(page, 'past-forward-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Tone'`, 'the card left');
    assert.equal(await textOf(page, 'status'), 'Which tone?');
    assert.ok(await page.evaluate(`document.querySelector('#card-face #tone-back-button')`));
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="4"]').click()`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the tone answered');
  }

  it('goes on with a tap after practicing a character gone back to, the word unfinished', async () => {
    await makeDue(['大小|da4xiao3#writing', '大小|da4xiao3', 'writing']);
    await waitForFirstStroke();
    const area = await writingArea(page);
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    await tap(page, 'skip-button');
    await waitForFirstStroke();
    // Back to 大, written again as practice.
    await tap(page, 'back-button');
    await waitForFirstStroke();
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `document.getElementById('status').textContent.startsWith('Practice ·')`, 'the practice done');
    // The box of 大, on screen, is green with the blue ring of the current one.
    assert.equal(
      await page.evaluate(`getComputedStyle(document.querySelector('#word-row .slot.current.passed')).outlineStyle`),
      'solid',
    );
    // A real tap on the writing area: on to 小.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const middle = { x: area.x + area.size / 2, y: area.y + area.size / 2 };
    for (const type of ['mousePressed', 'mouseReleased']) {
      await page.send('Input.dispatchMouseEvent', { type, x: middle.x, y: middle.y, button: 'left', clickCount: 1 });
    }
    await waitUntil(page, `document.querySelectorAll('#word-row .slot')[1].classList.contains('current')`, 'on to 小');
  });

  it('shows the outline for one character only, and leaves Chinese out of the meaning', async () => {
    // A meaning with Chinese in it, as CC-CEDICT's for 你 (tester 4).
    await inDatabase(`
      stores.words.put({ id: '大小|da4xiao3', traditional: '大小', simplified: '大小', pinyin: 'da4xiao3', definition: 'size (opposite of 尺寸)', order: 0, addedAt: 1, learnedAt: 1 });
    `);
    await makeDue(['大小|da4xiao3#writing', '大小|da4xiao3', 'writing']);
    await waitForFirstStroke();
    assert.equal(await textOf(page, 'prompt-meaning'), 'size (opposite of …)');
    // The Chinese left out is a small box, named for a screen reader.
    assert.equal(await page.evaluate(`document.querySelector('#prompt-meaning .chinese-gap')?.getAttribute('aria-label')`), 'Chinese left out');
    const area = await writingArea(page);
    await tap(page, 'outline-button');
    assert.equal(await textOf(page, 'outline-button'), 'Hide outline');
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    // → on a keyboard, as the › arrow.
    for (const type of ['keyDown', 'keyUp']) {
      await page.send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    }
    await waitForFirstStroke();
    // 小 starts without the outline, and so isn't counted as peeked.
    assert.equal(await textOf(page, 'outline-button'), 'Show outline');
    for (const median of loadStrokeData('小').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await chooseGrade('Again');
    assert.deepEqual((await lastReview()).suggestedPerChar, [false, true]);
    await inDatabase(`
      stores.words.put({ id: '大小|da4xiao3', traditional: '大小', simplified: '大小', pinyin: 'da4xiao3', definition: 'size', order: 0, addedAt: 1, learnedAt: 1 });
    `);
  });

  it('keeps the count of mistakes out of sight with the setting off', async () => {
    await inDatabase(`stores.settings.put({ key: 'mistakeCount', value: false });`);
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    await write('大', { wrong: 2 });
    assert.doesNotMatch(await textOf(page, 'status'), /mistake/i);
    // Still judged on them: two are too many for 大's three strokes.
    assert.equal(await page.evaluate(SUGGESTED), 'Again');
    await chooseGrade('Again');
    assert.deepEqual((await lastReview()).mistakesPerChar, [2]);
    await inDatabase(`stores.settings.put({ key: 'mistakeCount', value: true });`);
  });

  it('asks how many cards to review, and stops after the number chosen', async () => {
    // 25 words with a meaning card each, all due: more than the smallest number offered (20).
    const chars = [...'一二三四五六七八九十上下人口手日月山水火木土田目耳'];
    await inDatabase(`
      ${JSON.stringify(chars)}.forEach((char, index) => {
        stores.words.put({ id: char + '|x' + (index + 1) + '1', traditional: char, simplified: char, pinyin: 'x' + (index + 1) + '1', definition: 'number ' + index, order: 0, addedAt: 1, learnedAt: 1 });
      });
      stores.settings.put({ key: 'reviewStart', value: true });
    `);
    await makeDue(...chars.map((char, index) => [`${char}|x${index + 1}1#meaning`, `${char}|x${index + 1}1`, 'meaning']));
    await waitUntil(page, `!document.getElementById('review-start').hidden`, 'the start of Review');
    assert.equal(await textOf(page, 'review-start-count'), '50 cards to review');
    // 25 due, and the 25 new writing cards of their words. Only the numbers below 50.
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll('#review-limit-buttons button')].filter((button) => !button.hidden).map((button) => button.textContent)`),
      ['20', 'Other…'],
    );
    await tap(page, 'review-other-button');
    await page.evaluate(`document.getElementById('review-other-input').value = '2'`);
    await page.evaluate(`document.getElementById('review-other-form').requestSubmit()`);

    const gradeOne = async (count) => {
      await waitUntil(page, `document.getElementById('card-type').textContent === 'Meaning · ${count + 1}/2' && !document.getElementById('card-face').hidden`, `card ${count + 1}`);
      await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
      await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
      await chooseGrade('Good');
    };
    await gradeOne(0);
    await gradeOne(1);
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of the two');
    assert.match(await textOf(page, 'done-message'), /^2 cards done48 cards still to review\.$/);
    assert.equal(await isShown(page, 'cards-left'), false);
    assert.equal(await textOf(page, 'review-more-button'), 'Keep going: 2 more');
    await tap(page, 'review-more-button');
    await gradeOne(0);

    // Opening Review again asks again; with the setting off it doesn't.
    await inDatabase(`stores.settings.put({ key: 'reviewStart', value: false });`);
    await reloadApp(page);
    await waitUntil(page, `!document.getElementById('card-face').hidden && document.getElementById('review-start').hidden`, 'a card at once');
    // With no number chosen, how many are left (the owner, 2026-12-29), all
    // of it in sight; one fewer after a card; gone with the setting off.
    const left = `document.getElementById('cards-left').textContent.replace(/[^0-9a-z]+/g, ' ').trim()`;
    const before = Number.parseInt(await page.evaluate(left), 10);
    assert.equal(await page.evaluate(left), `${before} left`);
    assert.ok(before > 40, `${before} left`);
    assert.equal(await textOf(page, 'card-type'), 'Meaning');
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await chooseGrade('Good');
    await waitUntil(page, `${left} === '${before - 1} left'`, 'one fewer');
    // Not on the card looked back at; there again after it.
    await tap(page, 'recall-back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent.endsWith('1 back')`, 'the card before');
    assert.equal(await isShown(page, 'cards-left'), false);
    await tap(page, 'past-forward-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Meaning'`, 'the card left');
    assert.equal(await page.evaluate(left), `${before - 1} left`);
    assert.equal(await isShown(page, 'cards-left'), true);
    await inDatabase(`stores.settings.put({ key: 'cardsLeft', value: false });`);
    await reloadApp(page);
    await waitUntil(page, `!document.getElementById('card-face').hidden`, 'a card');
    assert.equal(await isShown(page, 'cards-left'), false);
    await inDatabase(`stores.settings.put({ key: 'cardsLeft', value: true });`);
    await inDatabase(`
      ${JSON.stringify(chars)}.forEach((char, index) => {
        stores.words.delete(char + '|x' + (index + 1) + '1');
        stores.cards.delete(char + '|x' + (index + 1) + '1#meaning');
      });
    `);
  });

  it('names the decks reviewed on the card, and ticks several from there', async () => {
    // A second deck with one inside it, so there is a choice; the word is
    // in neither.
    await inDatabase(`
      stores.decks.put({ id: 'other', name: 'Other', parentId: null, order: 1 });
      stores.decks.put({ id: 'inner', name: 'Inner', parentId: 'other', order: 0 });
    `);
    const [ownDeck] = (await all('words')).find((word) => word.id === '大|da4').decks;
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    await waitForFirstStroke();
    // While a card is up, the chooser above is put away, and the card's top
    // line names the deck instead.
    const displayed = (id) => page.evaluate(`document.getElementById('${id}').offsetParent !== null`);
    assert.equal(await displayed('deck-choice-button'), false);
    assert.equal(await displayed('deck-tag'), true);
    assert.equal(await textOf(page, 'deck-tag'), 'All words');
    await tap(page, 'deck-tag');
    await waitUntil(page, `document.getElementById('deck-choice-dialog').open`, 'the deck chooser');
    assert.equal(await textOf(page, 'deck-choice-title'), 'Review which decks?');
    // Ticking the other deck: the panel stays open, "All words" is
    // unticked, and the deck inside it is ticked too, greyed.
    const box = (id) => `document.querySelector('#deck-choice-list input[value="${id}"]')`;
    await page.evaluate(`${box('other')}.click()`);
    await page.evaluate(`document.querySelector('#deck-choice-list .deck-fold').click()`);
    assert.equal(await page.evaluate(`document.getElementById('deck-choice-dialog').open`), true);
    const ticks = await page.evaluate(`['', 'other', 'inner'].map((id) => {
      const input = document.querySelector('#deck-choice-list input[value="' + id + '"]');
      return [input.checked, input.disabled];
    })`);
    assert.deepEqual(ticks, [[false, false], [true, false], [true, true]]);
    // Done: none of its words is due.
    await tap(page, 'deck-choice-done');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'nothing due in the deck');
    assert.equal(await textOf(page, 'deck-choice-button'), 'Other');
    // The word's own deck ticked as well: its card is back, the button says
    // how many, and the choice is kept.
    await tap(page, 'deck-choice-button');
    await tickDecks(page, ['other', ownDeck]);
    await waitUntil(page, `document.querySelector('#deck-tag .deck-select-name').textContent === '2 decks'`, 'two decks named');
    await waitForFirstStroke();
    assert.deepEqual((await all('settings')).find((setting) => setting.key === 'reviewDecks').value, ['other', ownDeck]);
    await reloadApp(page);
    await waitForFirstStroke();
    assert.equal(await textOf(page, 'deck-tag'), '2 decks');
    // Back to all words, and the decks removed again.
    await tap(page, 'deck-tag');
    await tickDecks(page, []);
    await waitUntil(page, `document.querySelector('#deck-tag .deck-select-name').textContent === 'All words'`, 'all words');
    await inDatabase(`stores.decks.delete('other'); stores.decks.delete('inner');`);
    await reloadApp(page);
  });

  // The owner, 2026-11-08: choosing another deck in Review put a card of it
  // straight up, and now and then another card showed for a moment first.
  // Two cards coming up close together (two decks chosen quickly, here)
  // could leave the card asking for one word while the writing area quizzed
  // the other's character, whichever's stroke data came last.
  it('asks again how many cards on choosing another deck, and writes the word asked after two quick choices', async () => {
    const chars = [...'一二三四五六七八九十上下人口手日月山水火木土田目耳'];
    const chooseDeck = async (deckId) => {
      await tap(page, 'deck-tag');
      await waitUntil(page, `document.getElementById('deck-choice-dialog').open`, 'the deck chooser');
      await tickDecks(page, [deckId]);
    };
    // Deck "many": 25 words with a meaning card each, so Review asks how
    // many. Decks "me" and "sky": one written word each, 我 and 天, whose
    // stroke data no test before has loaded. Review starts in "sky", so 我's
    // data is first loaded during the two quick choices.
    await inDatabase(`
      stores.decks.put({ id: 'many', name: 'Many', parentId: null, order: 1 });
      stores.decks.put({ id: 'me', name: 'Me', parentId: null, order: 2 });
      stores.decks.put({ id: 'sky', name: 'Sky', parentId: null, order: 3 });
      ${JSON.stringify(chars)}.forEach((char, index) => {
        stores.words.put({ id: char + '|x' + (index + 1) + '1', traditional: char, simplified: char, pinyin: 'x' + (index + 1) + '1', definition: 'number ' + index, order: 0, addedAt: 1, learnedAt: 1, decks: ['many'] });
      });
      stores.words.put({ id: '我|wo3', traditional: '我', simplified: '我', pinyin: 'wo3', definition: 'I; me', order: 0, addedAt: 1, learnedAt: 1, decks: ['me'] });
      stores.words.put({ id: '天|tian1', traditional: '天', simplified: '天', pinyin: 'tian1', definition: 'sky', order: 0, addedAt: 1, learnedAt: 1, decks: ['sky'] });
      stores.settings.put({ key: 'reviewStart', value: true });
      stores.settings.put({ key: 'reviewDecks', value: ['sky'] });
    `);
    await makeDue(
      ['我|wo3#writing', '我|wo3', 'writing'],
      ['天|tian1#writing', '天|tian1', 'writing'],
      ...chars.map((char, index) => [`${char}|x${index + 1}1#meaning`, `${char}|x${index + 1}1`, 'meaning']),
    );
    await waitForFirstStroke();
    assert.equal(await textOf(page, 'prompt-meaning'), 'sky');

    // Another deck, with many cards: Review asks first, as on opening it.
    await chooseDeck('many');
    await waitUntil(page, `!document.getElementById('review-start').hidden`, 'the start of Review');
    assert.equal(await textOf(page, 'review-start-count'), '50 cards to review');
    await tap(page, 'review-all-button');
    await waitUntil(page, `!document.getElementById('card-face').hidden`, 'a card of the deck');

    // Two decks chosen quickly, 我's stroke data slower than 天's: the
    // card asks for 天, and 天 is what is written.
    await page.evaluate(`(() => {
      const fetchNow = window.fetch;
      window.fetch = (url, ...rest) => {
        // Stroke data files are named by the character's number: 我 is 25105.
        const wait = String(url).includes('/25105.json') ? 900 : String(url).includes('char-data') ? 100 : 0;
        return new Promise((resolve) => setTimeout(() => resolve(fetchNow(url, ...rest)), wait));
      };
    })()`);
    await chooseDeck('me');
    await chooseDeck('sky');
    await waitUntil(page, `document.getElementById('prompt-meaning').textContent === 'sky'`, 'the card of the deck chosen last');
    // Past the time 我's data comes in.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    assert.equal(await textOf(page, 'prompt-meaning'), 'sky');
    await write('天');
    await chooseGrade(await page.evaluate(SUGGESTED));

    await inDatabase(`
      ['many', 'me', 'sky'].forEach((id) => stores.decks.delete(id));
      ${JSON.stringify(chars)}.forEach((char, index) => {
        stores.words.delete(char + '|x' + (index + 1) + '1');
        stores.cards.delete(char + '|x' + (index + 1) + '1#meaning');
      });
      ['我|wo3', '天|tian1'].forEach((id) => {
        stores.words.delete(id);
        stores.cards.delete(id + '#writing');
      });
      stores.settings.put({ key: 'reviewDecks', value: [] });
      stores.settings.put({ key: 'reviewStart', value: false });
    `);
    await reloadApp(page);
  });

  // About in Review reads only the word and its cards afresh, not
  // everything (wordsPanel.js, loadWord; 2026-11-06): the page still has the
  // card as just graded, though the Decks tab read the cards before.
  it('shows the card as just graded on its word\'s page, from About in Review', async () => {
    await inDatabase(`
      stores.cards.getAll().onsuccess = (event) => {
        for (const each of event.target.result) {
          stores.cards.put({ ...each, due: ${Date.now() + 30 * DAY} });
        }
      };
    `);
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    // The Decks tab reads the cards, 大's due now.
    await tap(page, 'words-tab');
    await waitUntil(page, `document.querySelectorAll('#word-list li').length > 0`, 'the word list');
    await tap(page, 'review-tab');
    await write('大');
    await chooseGrade('Good');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    await waitUntil(page, `!document.getElementById('look-back-button').hidden`, 'the way back');
    await tap(page, 'look-back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing · 1 back'`, 'the card before');
    await tap(page, 'card-about-button');
    await waitUntil(page, `document.getElementById('word-page').dataset.shown === '大|da4'`, "the word's page");
    const writingRow = `[...document.querySelectorAll('#edit-cards li')].find((li) => li.textContent.startsWith('Writing'))?.textContent || ''`;
    await waitUntil(page, `/due in/.test(${writingRow})`, 'the writing card due later', 5000).catch(async (error) => {
      throw new Error(`${error.message}: ${await page.evaluate(writingRow)}`);
    });
    // From Review, the facts only: Start over, Suspend and "I know this
    // word" would change the card on screen behind Review's back.
    assert.equal(await page.evaluate(`document.querySelectorAll('#edit-cards button').length`), 0);
    assert.equal(await isShown(page, 'know-word-button'), false);
    assert.equal(await isShown(page, 'edit-cards-start-over-hint'), false);
    await tap(page, 'word-page-close');
  });

  // The storage full, say: the answer must not be lost with the buttons
  // left there doing nothing (2026-12-26).
  it('can be graded again when saving the answer failed', async () => {
    await makeDue(['大|da4#writing', '大|da4', 'writing']);
    await write('大');
    const before = (await all('reviews')).length;
    await page.evaluate(`(() => {
      // Told as "Something went wrong"; not to be counted as this test's own.
      window.addEventListener('unhandledrejection', (event) => event.preventDefault());
      const transaction = IDBDatabase.prototype.transaction;
      window.savingFails = true;
      IDBDatabase.prototype.transaction = function (stores, mode) {
        if (window.savingFails && mode === 'readwrite') {
          throw new DOMException('The storage is full.', 'QuotaExceededError');
        }
        return transaction.call(this, stores, mode);
      };
    })()`);
    await chooseGrade('Good');
    await waitUntil(page, `!document.getElementById('error-banner').hidden`, 'the line saying that something went wrong');
    // (Before reading: the test's own look opens the database for writing.)
    await page.evaluate(`window.savingFails = false`);
    assert.equal((await all('reviews')).length, before);
    await chooseGrade('Good');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end of Review');
    const reviews = await all('reviews');
    assert.equal(reviews.length, before + 1);
    // How long the answer took is still known.
    assert.equal(typeof reviews.sort((a, b) => a.time - b.time).at(-1).duration, 'number');
    await reloadApp(page);
  });
});
