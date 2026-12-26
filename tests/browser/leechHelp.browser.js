// Help with a leech at the moment it is missed (src/leechHelp.js; the owner,
// 2026-12-01): a writing leech's missed characters traced once before the
// grades, with a way to remember each above the area, and a pop-up the first
// time; a tone leech saying the same wrong tone was given last time; "Tamed
// ✓" on the answer that tames a leech, and the line above the Words tab's
// leeches.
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
  choose,
  textOf,
  isShown,
  waitUntil,
} from './harness.js';

const DAY = 24 * 60 * 60 * 1000;

// One browser, and the steps in order: each builds on the one before.
describe('help with a leech', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  // Runs JavaScript in the page with `stores`: the database's stores, by name, open for writing.
  const inDatabase = (body) =>
    page.evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        const tx = opening.result.transaction(['words', 'cards', 'reviews', 'settings'], 'readwrite');
        const stores = {
          words: tx.objectStore('words'),
          cards: tx.objectStore('cards'),
          reviews: tx.objectStore('reviews'),
          settings: tx.objectStore('settings'),
        };
        const result = {};
        ${body}
        tx.oncomplete = () => {
          opening.result.close();
          resolve(JSON.stringify(result));
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      };
    })`).then(JSON.parse);

  const all = (storeName) => inDatabase(`stores.${storeName}.getAll().onsuccess = (event) => { result.all = event.target.result; };`).then((result) => result.all);

  // A card learned long ago, forgotten `lapses` times, last reviewed
  // `reviewedDaysAgo` days ago, due in `dueIn` milliseconds.
  const card = (type, { lapses = 7, dueIn = -DAY, reviewedDaysAgo = 3 } = {}) => {
    const now = Date.now();
    return {
      id: `大小|da4xiao3#${type}`,
      wordId: '大小|da4xiao3',
      type,
      due: now + dueIn,
      firstReviewedAt: now - 300 * DAY,
      lastReviewedAt: now - reviewedDaysAgo * DAY,
      fsrsState: {
        due: new Date(now + dueIn).toISOString(),
        stability: 3,
        difficulty: 8,
        elapsed_days: reviewedDaysAgo,
        scheduled_days: reviewedDaysAgo,
        learning_steps: 0,
        reps: 30,
        lapses,
        state: 2,
        last_review: new Date(now - reviewedDaysAgo * DAY).toISOString(),
      },
    };
  };

  // Puts these cards in (the others of the word not due) and starts again in Review.
  async function makeDue(...cards) {
    const types = cards.map((each) => each.type);
    const rest = ['writing', 'tone'].filter((type) => !types.includes(type)).map((type) => card(type, { dueIn: 30 * DAY }));
    await inDatabase(`for (const card of ${JSON.stringify([...cards, ...rest])}) { stores.cards.put(card); }`);
    await reloadApp(page);
    await tap(page, 'review-tab');
  }

  // A review graded Again, `daysAgo` days ago, with what a tone card saves.
  const putMiss = (type, daysAgo, extra = {}) =>
    inDatabase(`stores.reviews.put(${JSON.stringify({
      id: `miss-${type}-${daysAgo}`,
      cardId: `大小|da4xiao3#${type}`,
      wordId: '大小|da4xiao3',
      type,
      time: Date.now() - daysAgo * DAY,
      grade: 1,
      ...extra,
    })});`);

  const writable = `document.getElementById('stroke-count').textContent.startsWith('1/') && !document.getElementById('writing-area').hasAttribute('data-busy')`;

  // Writes 大小 with both characters missed (too many wrong strokes first).
  async function missBoth() {
    await waitUntil(page, writable, 'the writing card', 10000);
    const area = await writingArea(page);
    for (const [index, char] of ['大', '小'].entries()) {
      if (index === 1) {
        await waitUntil(page, `!document.getElementById('verdict-row').hidden`, 'the verdicts');
        await tap(page, 'skip-button');
        await waitUntil(page, writable, char);
      }
      for (let count = 0; count < 3; count++) {
        await drawStroke(page, area, [[512, 850], [512, 400], [512, -50]]);
      }
      for (const median of loadStrokeData(char).medians) {
        await drawStroke(page, area, median);
      }
    }
  }

  // Traces the character asked for: its strokes, once.
  async function trace(char) {
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace ${char} once'`, `tracing ${char}`);
    await waitUntil(page, `!document.getElementById('writing-area').hasAttribute('data-busy')`, 'the quiz ready');
    const area = await writingArea(page);
    for (const median of loadStrokeData(char).medians) {
      await drawStroke(page, area, median);
    }
  }

  // Writes the character asked for from memory, after tracing (the
  // character on screen is `char`; the page doesn't name it).
  const recalling = (again = false) =>
    `document.getElementById('status').textContent === '${again ? 'Again, without the outline' : 'Write it from memory'}' && !document.getElementById('writing-area').hasAttribute('data-busy')`;
  async function fromMemory(char, again = false) {
    await waitUntil(page, recalling(again), `writing ${char} from memory`);
    const area = await writingArea(page);
    for (const median of loadStrokeData(char).medians) {
      await drawStroke(page, area, median);
    }
  }

  const grades = `!document.getElementById('grade-row').hidden && document.getElementById('trace-row').hidden`;
  const suggested = () => page.evaluate(`document.querySelector('#grade-row .grade.primary')?.firstChild.textContent`);

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    await inDatabase(`
      stores.words.put({ id: '大小|da4xiao3', traditional: '大小', simplified: '大小', pinyin: 'da4xiao3', definition: 'size', order: 0, addedAt: 1, learnedAt: 1 });
      stores.settings.put({ key: 'enabledTypes', value: ['writing', 'tone'] });
      stores.settings.put({ key: 'strokeCountInReview', value: true });
    `);
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  it('traces a missed leech character by character before the grades, saying why the first time', async () => {
    await makeDue(card('writing'));
    await missBoth();
    // Tracing instead of the grades, and the first time a pop-up says why.
    await waitUntil(page, `document.getElementById('trace-dialog').open`, 'the pop-up');
    assert.match(await textOf(page, 'trace-explain-text'), /^You have forgotten 大小 7 times, so it's a leech/);
    await tap(page, 'trace-dialog-trace');
    assert.equal(await isShown(page, 'trace-row'), true);
    assert.equal(await isShown(page, 'grade-row'), false);
    // 大 and 小 are in no other word, so whether a character or the word
    // slips is not known: both characters' meanings at once, the word's link
    // (the owner, 2026-12-04), over the reading and meaning, the sense of
    // each as read in the word (CC-CEDICT), 大 marked as traced. Under it,
    // 大 has no tip: Make Me a Hanzi's line. (A no-break space before
    // Chinese in English text, lang.js: hence ".".)
    await waitUntil(page, `/One way to see it: A man.人 with outstretched arms/.test(document.getElementById('trace-tip').textContent)`, "大's line");
    assert.match(await page.evaluate(`document.getElementById('trace-tip').textContent`), /^size\s*大\s*dà\s*big\s*·\s*小\s*xiǎo\s*small\s*✎\s*One way to see it/);
    assert.match(await textOf(page, '#trace-tip .link-part.current'), /^大/);
    assert.equal(await page.evaluate(`document.querySelector('#trace-tip .pinyin')`), null);
    // The area framed, "Leech · trace 1 of 2" on its edge.
    assert.equal(await page.evaluate(`document.getElementById('study-area').classList.contains('tracing')`), true);
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 1 of 2');
    assert.equal(await textOf(page, 'traced-right-button'), '✓ I wrote 大 right');
    await trace('大');
    // 小 has a tip, marked as written by an AI model.
    await waitUntil(page, `/A hook.亅/.test(document.getElementById('trace-tip').textContent)`, "小's tip");
    assert.match(await textOf(page, '#trace-tip .note-badge'), /AI/);
    // Now 小 is marked in the link.
    assert.match(await textOf(page, '#trace-tip .link-part.current'), /^小\s*xiǎo/);
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 2 of 2');
    await trace('小');
    // Then each from memory (the owner, 2026-12-10): no outline, the
    // character out of sight (its box empty, "～" in the link), no way to
    // remember it; "Show outline" and "Skip" under the area.
    await waitUntil(page, recalling(), 'writing 大 from memory');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · from memory 1 of 2');
    assert.equal(await page.evaluate(`document.getElementById('study-area').classList.contains('tracing')`), true);
    await waitUntil(page, `/^size\\s*～\\s*dà\\s*big\\s*·\\s*小\\s*xiǎo\\s*small$/.test(document.getElementById('trace-tip').textContent.trim())`, 'the link, 大 hidden');
    assert.equal(await textOf(page, '#word-row .slot.current'), '·');
    assert.equal(await isShown(page, 'memory-outline-button'), true);
    assert.equal(await isShown(page, 'traced-right-button'), false);
    assert.equal(await isShown(page, 'known-char-button'), false);
    assert.equal(await textOf(page, 'skip-trace-button'), 'Skip');
    assert.equal(await textOf(page, '#trace-row .trace-why'), 'Once from memory, so it sticks.');
    // With a look at the outline, 大 is written again, until without it.
    await tap(page, 'memory-outline-button');
    assert.equal(await textOf(page, 'memory-outline-button'), 'Hide outline');
    await fromMemory('大');
    await fromMemory('大', true);
    assert.equal(await textOf(page, 'memory-outline-button'), 'Show outline');
    await waitUntil(page, `document.getElementById('trace-label').textContent === 'Leech · from memory 2 of 2'`, '小 from memory');
    await fromMemory('小');
    // Done: the grades as they were, the link staying with them, nothing
    // marked (大小 has no word tip: the link, and a way to write your own).
    await waitUntil(page, grades, 'the grades after tracing');
    assert.equal(await page.evaluate(`document.getElementById('study-area').classList.contains('tracing')`), false);
    assert.equal(await isShown(page, 'trace-label'), false);
    assert.equal(await suggested(), 'Again');
    await waitUntil(page, `!document.getElementById('trace-tip').hidden && !document.querySelector('#trace-tip .link-part.current')`, 'the link after tracing');
    assert.equal(await textOf(page, '#trace-tip .trace-how'), '✎ Write your own');
    // Tracing saved nothing: only the grade is saved.
    assert.equal((await all('reviews')).length, 0);
    // A tap on the area goes on with the suggestion, as before tracing (it
    // was refused once, the trace being taken for "Practice again").
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('writing-area').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    let reviews = [];
    for (let attempt = 0; attempt < 50 && reviews.length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      reviews = await all('reviews');
    }
    assert.equal(reviews.length, 1);
    assert.deepEqual(reviews[0].passedPerChar, [false, false]);
  });

  it('skips tracing, and no pop-up a second time', async () => {
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `!document.getElementById('trace-row').hidden`, 'tracing');
    assert.equal(await page.evaluate(`document.getElementById('trace-dialog').open`), false);
    await tap(page, 'skip-trace-button');
    await waitUntil(page, grades, 'the grades');
    assert.equal(await suggested(), 'Again');
  });


  it('puts the arrows away while tracing, and they do nothing then', async () => {
    // The owner, 2026-12-01: "If I use the back or forward arrows while
    // rewriting leeches, it breaks things." Tracing went back to 大 with the
    // arrows left as they were on 小, so ‹ was there, and went back a card.
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 大 once'`, 'tracing 大');
    const unavailable = (id) => page.evaluate(`document.getElementById('${id}').classList.contains('unavailable')`);
    assert.equal(await unavailable('back-button'), true, '‹ while tracing 大');
    assert.equal(await unavailable('skip-button'), true, '› while tracing 大');
    // Even pressed (a hidden button can still be clicked from a script) or
    // by the keys: still tracing 大.
    await tap(page, 'back-button');
    await tap(page, 'skip-button');
    await page.evaluate(`['ArrowLeft', 'ArrowRight'].forEach((key) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))`);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(await textOf(page, 'status'), 'Trace 大 once');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 1 of 2');
    await trace('大');
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 小 once'`, 'tracing 小');
    assert.equal(await unavailable('back-button'), true, '‹ while tracing 小');
    assert.equal(await unavailable('skip-button'), true, '› while tracing 小');
    await trace('小');
    await waitUntil(page, recalling(), 'from memory');
    assert.equal(await unavailable('back-button'), true, '‹ while writing from memory');
    assert.equal(await unavailable('skip-button'), true, '› while writing from memory');
    await fromMemory('大');
    await fromMemory('小');
    // After tracing, ‹ shows 大 as it was written, the grades staying (the
    // owner: back gave an empty "Practice" box with no grades), and › 小.
    await waitUntil(page, grades, 'the grades after tracing');
    assert.equal(await unavailable('back-button'), false, '‹ after tracing');
    await tap(page, 'back-button');
    await waitUntil(page, `document.querySelector('#word-row .slot.current')?.textContent === '大'`, 'back on 大');
    await waitUntil(page, `document.querySelectorAll('#writing-area .drawn-strokes path').length > 0`, "大's strokes as written");
    assert.equal(await page.evaluate(grades), true, 'the grades on 大');
    assert.equal(await textOf(page, 'status'), 'Word done · 6 mistakes');
    assert.equal(await textOf(page, 'practice-again-button'), 'Practice again');
    assert.equal(await unavailable('skip-button'), false, '› on 大');
    await tap(page, 'skip-button');
    await waitUntil(page, `document.querySelector('#word-row .slot.current')?.textContent === '小'`, 'on to 小');
    assert.equal(await page.evaluate(grades), true, 'the grades on 小');
    // "Practice again" on 大 puts the grades away; ‹ then brings them back.
    await tap(page, 'back-button');
    await waitUntil(page, `document.querySelector('#word-row .slot.current')?.textContent === '大'`, 'back on 大 again');
    await tap(page, 'practice-again-button');
    await waitUntil(page, `document.getElementById('status').textContent === 'Practice'`, 'practicing 大');
    assert.equal(await isShown(page, 'grade-row'), false);
    await tap(page, 'skip-button');
    await waitUntil(page, grades, 'the grades back on 小');
    assert.equal(await page.evaluate(`document.getElementById('study-area').classList.contains('tracing')`), false);
    // A tap on the area goes on with the suggested grade, as before.
    await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('writing-area').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
    await waitUntil(page, `document.getElementById('grade-row').hidden`, 'graded');
  });

  it('takes a character written right after all out of tracing', async () => {
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 大 once'`, 'tracing 大');
    // 大 was right, only judged missed: on to 小, now the only one.
    await tap(page, 'traced-right-button');
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 小 once'`, 'tracing 小');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 1 of 1');
    // The grades still wait for tracing to end; "About this word" is there
    // meanwhile (the owner, 2026-12-04).
    assert.equal(await isShown(page, 'grade-row'), false);
    assert.equal(await isShown(page, 'card-about-button'), true);
    assert.equal(await textOf(page, 'traced-right-button'), '✓ I wrote 小 right');
    assert.equal(await page.evaluate(`document.querySelector('#word-row .slot').classList.contains('passed')`), true);
    // 小 too: tracing ends, and with both right the card isn't failed.
    await tap(page, 'traced-right-button');
    await waitUntil(page, grades, 'the grades');
    assert.notEqual(await suggested(), 'Again');
  });

  it('leaves out a character the learner says they know, now and next time (knownChars)', async () => {
    // The owner, 2026-12-08: "I know the character, I struggle with the word".
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 大 once'`, 'tracing 大');
    // In a word of several characters, in the place of the line saying why.
    assert.equal(await isShown(page, 'known-char-button'), true);
    assert.match(await textOf(page, 'known-char-button'), /^I know.大: don’t trace it again$/);
    assert.equal(await page.evaluate(`document.querySelector('#trace-row .trace-why').hidden`), true);
    // The box's Chinese can be tapped, as in a learning note.
    await waitUntil(page, `[...document.querySelectorAll('#trace-tip button.note-word')].some((button) => button.textContent === '人')`, 'tappable words');
    await page.evaluate(`[...document.querySelectorAll('#trace-tip button.note-word')].find((button) => button.textContent === '人').click()`);
    await waitUntil(page, `document.getElementById('word-peek').matches(':popover-open')`, 'the popup');
    await page.evaluate(`document.getElementById('word-peek').hidePopover()`);
    // On to 小, the verdict on 大 as it was.
    await tap(page, 'known-char-button');
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 小 once'`, 'tracing 小');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 1 of 1');
    assert.equal(await page.evaluate(`document.querySelector('#word-row .slot').classList.contains('passed')`), false);
    const known = (await all('settings')).find((setting) => setting.key === 'knownChars');
    assert.deepEqual(known.value, ['大']);
    await trace('小');
    // Only 小 from memory: 大 wasn't traced.
    await waitUntil(page, recalling(), 'from memory');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · from memory 1 of 1');
    await fromMemory('小');
    await waitUntil(page, grades, 'the grades');
    assert.equal(await suggested(), 'Again');
    // Next time 大 is not traced, and counts as written well: the word's
    // link, since 小 is in no other word.
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 小 once'`, 'only 小 traced');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 1 of 1');
    await waitUntil(page, `document.querySelector('#trace-tip .link-part')`, 'the link');
    await trace('小');
    // "Skip" while writing from memory: on to the grades.
    await waitUntil(page, recalling(), 'from memory');
    await tap(page, 'skip-trace-button');
    await waitUntil(page, grades, 'the grades again');
    // 大's own page says so, and undoes it.
    await page.evaluate(`[...document.querySelectorAll('#trace-tip button.note-word')].find((button) => button.textContent === '大').click()`);
    await waitUntil(page, `document.getElementById('word-peek').matches(':popover-open')`, "大's popup");
    await tap(page, 'word-peek-open');
    await waitUntil(page, `document.querySelector('#word-page-content .page-known-char')`, 'the line on 大\'s page', 8000);
    assert.match(await textOf(page, '#word-page-content .page-known-char'), /^You marked.大 as known, so it isn’t traced in leeches\. Trace it again$/);
    await page.evaluate(`document.querySelector('#word-page-content .page-known-char button').click()`);
    await waitUntil(page, `/will be traced again/.test(document.querySelector('#word-page-content .page-known-char').textContent)`, 'undone');
    assert.deepEqual((await all('settings')).find((setting) => setting.key === 'knownChars').value, []);
    await page.evaluate(`document.getElementById('word-page').close()`);
    await inDatabase(`stores.settings.delete('knownChars');`);
  });

  it('traces only the characters missed before, where the reviews say', async () => {
    // Only 小 was missed when last forgotten: 大 missed now is a slip.
    await inDatabase(`
      stores.reviews.getAll().onsuccess = (event) => {
        for (const review of event.target.result.filter((each) => each.cardId.endsWith('#writing'))) {
          stores.reviews.delete(review.id);
        }
      };
    `);
    await putMiss('writing', 20, { passedPerChar: [true, false] });
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 小 once'`, 'tracing 小 alone');
    assert.equal(await textOf(page, 'trace-label'), 'Leech · trace 1 of 1');
    // 大 keeps its verdict: the card is still failed.
    await tap(page, 'skip-trace-button');
    await waitUntil(page, grades, 'the grades');
    assert.equal(await suggested(), 'Again');
  });

  it('turns tracing off from the pop-up, and then does not trace', async () => {
    await inDatabase(`stores.settings.put({ key: 'leechTraceExplained', value: false });`);
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `document.getElementById('trace-dialog').open`, 'the pop-up');
    await tap(page, 'trace-dialog-off');
    await waitUntil(page, grades, 'the grades');
    // And they stay: saving the setting once started the word over.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    assert.equal(await page.evaluate(grades), true);
    const setting = (await all('settings')).find((each) => each.key === 'traceLeeches');
    assert.equal(setting?.value, false);
    // The next time: straight to the grades.
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.equal(await isShown(page, 'trace-row'), false);
    // Back on, in Settings › Daily study.
    await tap(page, 'settings-button');
    await page.evaluate(`document.getElementById('trace-leeches-checkbox').click()`);
    await tap(page, 'settings-close');
    // A setting is saved before it takes effect (tests/browser/CLAUDE.md).
    let on = false;
    for (let attempt = 0; attempt < 50 && !on; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      on = (await all('settings')).find((each) => each.key === 'traceLeeches')?.value === true;
    }
    assert.equal(on, true);
  });

  it('does not trace a card that is no leech', async () => {
    await makeDue(card('writing', { lapses: 2 }));
    await missBoth();
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.equal(await isShown(page, 'trace-row'), false);
    assert.equal(await page.evaluate(`document.getElementById('leech-tag').hidden`), true);
  });

  it('says when a tone leech is given the same wrong tone as last time', async () => {
    // Forgotten 10 days ago with 小 answered xiáo.
    await putMiss('tone', 10, { givenTones: [4, 2], passedPerChar: [true, false] });
    await makeDue(card('tone'));
    await waitUntil(page, `!document.getElementById('tone-buttons').hidden`, 'the tone card', 10000);
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="4"]').click()`);
    // The next tone button goes on to 小 and answers it (settings.browser.js).
    await waitUntil(page, `/Right/.test(document.getElementById('status').textContent)`, '大 right');
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="2"]').click()`);
    await waitUntil(page, `document.getElementById('status').textContent.startsWith('Not xiáo.')`, 'the wrong tone on its syllable');
    assert.equal(await textOf(page, '#card-face .tone-repeat'), 'You said xiáo last time too.');
  });

  it('shows "Tamed ✓" on the answer that tames a leech, and counts it above the leeches', async () => {
    // Last forgotten 10 days ago, right since: this right answer tames it.
    await putMiss('tone', 10, { givenTones: [4, 2], passedPerChar: [true, false] });
    await inDatabase(`
      stores.reviews.getAll().onsuccess = (event) => {
        for (const review of event.target.result.filter((each) => each.cardId.endsWith('#tone') && !each.id.startsWith('miss-'))) {
          stores.reviews.delete(review.id);
        }
      };
    `);
    await makeDue(card('tone', { reviewedDaysAgo: 5 }));
    await waitUntil(page, `!document.getElementById('tone-buttons').hidden`, 'the tone card', 10000);
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="4"]').click()`);
    // The next tone button goes on to 小 and answers it (settings.browser.js).
    await waitUntil(page, `/Right/.test(document.getElementById('status').textContent)`, '大 right');
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="3"]').click()`);
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await waitUntil(page, `document.getElementById('leech-tag').textContent === 'Tamed ✓' && !document.getElementById('leech-tag').hidden`, '"Tamed ✓"');
    assert.ok(await page.evaluate(`document.getElementById('leech-tag').classList.contains('tamed')`));
    await page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === 'Good').click()`);
    // Words: the tone card is no longer listed, and counts as tamed lately.
    await waitUntil(page, `document.getElementById('grade-row').hidden`, 'graded');
    await reloadApp(page);
    await tap(page, 'words-tab');
    await choose(page, 'word-filter', 'leeches');
    await waitUntil(page, `/Tamed in the last 30 days: 1\\./.test(document.getElementById('leech-tamed-line').textContent)`, 'the tamed line');
    assert.match(await textOf(page, 'leech-tamed-line'), /A leech is tamed when you get it right a week or more after you last forgot it\.$/);
    assert.doesNotMatch(await textOf(page, 'word-list'), /tones/);
  });

  // 大 and 小 as words of their own, each with a writing card reviewed
  // `reps` times and forgotten `lapses` times, not due.
  async function putSingles({ big = {}, small = {} } = {}) {
    const now = Date.now();
    const single = (char, pinyin, { reps = 6, lapses = 0 }) => ({
      id: `${char}|${pinyin}#writing`,
      wordId: `${char}|${pinyin}`,
      type: 'writing',
      due: now + 30 * DAY,
      firstReviewedAt: now - 300 * DAY,
      lastReviewedAt: now - 20 * DAY,
      fsrsState: {
        due: new Date(now + 30 * DAY).toISOString(),
        stability: 50,
        difficulty: 5,
        elapsed_days: 20,
        scheduled_days: 50,
        learning_steps: 0,
        reps,
        lapses,
        state: 2,
        last_review: new Date(now - 20 * DAY).toISOString(),
      },
    });
    await inDatabase(`
      stores.words.put({ id: '大|da4', traditional: '大', simplified: '大', pinyin: 'da4', definition: 'big', order: 1, addedAt: 1, learnedAt: 1 });
      stores.words.put({ id: '小|xiao3', traditional: '小', simplified: '小', pinyin: 'xiao3', definition: 'small', order: 2, addedAt: 1, learnedAt: 1 });
      stores.cards.put(${JSON.stringify(single('大', 'da4', big))});
      stores.cards.put(${JSON.stringify(single('小', 'xiao3', small))});
      stores.settings.put({ key: 'traceLeeches', value: true });
    `);
  }

  it('shows the link with the grades, and traces nothing, for a leech of the word', async () => {
    // 大 and 小 are written well as words of their own: 大小 slipping is the
    // word's doing, not theirs.
    await putSingles();
    await makeDue(card('writing'));
    await missBoth();
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    assert.equal(await isShown(page, 'trace-row'), false);
    assert.equal(await page.evaluate(`document.getElementById('study-area').classList.contains('tracing')`), false);
    await waitUntil(page, `/^size\\s*大\\s*dà\\s*big\\s*·\\s*小\\s*xiǎo\\s*small\\s*✎ Write your own$/.test(document.getElementById('trace-tip').textContent.trim())`, 'the link');
    assert.equal(await suggested(), 'Again');

    // Your own way to remember the word (ownTips.js): nothing saved for an
    // empty box; then one written, kept on the word and shown with "Yours".
    const word = async () => (await all('words')).find((each) => each.id === '大小|da4xiao3');
    const before = await word();
    await page.evaluate(`document.querySelector('#trace-tip .own-tip-edit').click()`);
    await waitUntil(page, `document.getElementById('own-tip-dialog').open`, 'the pop-up for your own');
    assert.equal(await textOf(page, 'own-tip-title'), 'Your way to remember 大小');
    assert.equal(await isShown(page, 'own-tip-idea'), false, 'no word tip to start from');
    await tap(page, 'own-tip-save');
    await waitUntil(page, `!document.getElementById('own-tip-dialog').open`, 'the pop-up closed');
    assert.deepEqual(await word(), before, 'nothing saved for an empty box');
    await page.evaluate(`document.querySelector('#trace-tip .own-tip-edit').click()`);
    await waitUntil(page, `document.getElementById('own-tip-dialog').open`, 'the pop-up again');
    await page.evaluate(`document.getElementById('own-tip-text').value = '  Big or small:\\n the size  '`);
    await tap(page, 'own-tip-save');
    await waitUntil(page, `/Yours\\s*Big or small: the size$/.test(document.getElementById('trace-tip').textContent.trim())`, 'your own under the link');
    assert.equal((await word()).ownTip, 'Big or small: the size');
    // Graded (the next card has no link), the word keeps it: the card's copy
    // of the word was replaced.
    await page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === 'Again').click()`);
    await waitUntil(page, `document.getElementById('trace-tip').hidden`, 'the link gone');
    assert.equal((await word()).ownTip, 'Big or small: the size');
    // Taken away again, for the tests after.
    await inDatabase(`stores.words.get('大小|da4xiao3').onsuccess = (event) => { const { ownTip, ...rest } = event.target.result; stores.words.put(rest); };`);
  });

  it("traces one character's leech as before, with no link", async () => {
    // 小 is a leech of its own, 大 written well: 小 alone slips. (The tests
    // before left reviews of 大小 with 大 missed too, which would make it one
    // of each: gone.)
    await inDatabase(`
      stores.reviews.getAll().onsuccess = (event) => {
        for (const review of event.target.result.filter((each) => each.cardId === '大小|da4xiao3#writing')) {
          stores.reviews.delete(review.id);
        }
      };
    `);
    await putSingles({ small: { lapses: 9 } });
    await makeDue(card('writing'));
    // 大 written right, 小 missed.
    await waitUntil(page, writable, 'the writing card', 10000);
    const area = await writingArea(page);
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    // On to 小 (› on a written character goes on, as a tap would).
    await waitUntil(page, `!document.getElementById('verdict-row').hidden`, 'the verdicts');
    await tap(page, 'skip-button');
    await waitUntil(page, writable, '小');
    for (let count = 0; count < 3; count++) {
      await drawStroke(page, area, [[512, 850], [512, 400], [512, -50]]);
    }
    for (const median of loadStrokeData('小').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `document.getElementById('status').textContent === 'Trace 小 once'`, 'tracing 小');
    // 小's own reading and meaning, as before the link (Make Me a Hanzi).
    await waitUntil(page, `/A hook.亅/.test(document.getElementById('trace-tip').textContent)`, "小's tip");
    assert.equal(await textOf(page, '#trace-tip .trace-reading'), 'xiǎo');
    assert.match(await page.evaluate(`document.getElementById('trace-tip').textContent`), /small, tiny, insignificant/);
    assert.equal(await page.evaluate(`document.querySelector('#trace-tip .link-part')`), null);

    // Your own way to remember 小 (ownTips.js), from ✎ before its tip: the
    // tip offered as an idea; started from and saved unchanged, nothing is
    // kept (the owner, 2026-12-10: nothing saved for the default).
    const ownSetting = async () => (await all('settings')).find((setting) => setting.key === 'ownTip:小');
    const openOwn = async () => {
      await page.evaluate(`document.querySelector('#trace-tip .own-tip-edit').click()`);
      await waitUntil(page, `document.getElementById('own-tip-dialog').open`, 'the pop-up for your own');
    };
    await openOwn();
    assert.equal(await textOf(page, 'own-tip-title'), 'Your way to remember 小');
    assert.match(await textOf(page, 'own-tip-idea-text'), /A hook.亅/);
    assert.equal(await page.evaluate(`document.getElementById('own-tip-text').value`), '');
    assert.equal(await isShown(page, 'own-tip-remove'), false);
    await tap(page, 'own-tip-start');
    assert.equal(await page.evaluate(`document.getElementById('own-tip-text').value`), await textOf(page, 'own-tip-idea-text'));
    await tap(page, 'own-tip-save');
    await waitUntil(page, `!document.getElementById('own-tip-dialog').open`, 'the pop-up closed');
    assert.equal(await ownSetting(), undefined, 'nothing saved for the tip unchanged');
    // Written: saved as its own setting, and shown with "Yours" in the
    // tip's place, still tracing.
    await openOwn();
    await page.evaluate(`document.getElementById('own-tip-text').value = 'Three small drops'`);
    await tap(page, 'own-tip-save');
    await waitUntil(page, `/Yours\\s*Three small drops$/.test(document.getElementById('trace-tip').textContent.trim())`, 'your own in place of the tip');
    assert.equal((await ownSetting()).value, 'Three small drops');
    assert.equal(await page.evaluate(`document.querySelector('#trace-tip .note-badge.unchecked')`), null);
    assert.equal(await textOf(page, 'status'), 'Trace 小 once');
    // Cancelled: nothing changes. Removed: an empty value, which tells other
    // devices it is gone, and the tip is back.
    await openOwn();
    assert.equal(await page.evaluate(`document.getElementById('own-tip-text').value`), 'Three small drops');
    await page.evaluate(`document.getElementById('own-tip-text').value = 'Changed my mind'`);
    await tap(page, 'own-tip-cancel');
    await waitUntil(page, `!document.getElementById('own-tip-dialog').open`, 'the pop-up cancelled');
    assert.equal((await ownSetting()).value, 'Three small drops');
    await openOwn();
    await tap(page, 'own-tip-remove');
    await waitUntil(page, `/A hook.亅/.test(document.getElementById('trace-tip').textContent)`, "小's tip back");
    assert.equal((await ownSetting()).value, '');

    await trace('小');
    // From memory: its reading and meaning, "～" for it, no tip.
    await waitUntil(page, `${recalling()} && /^～/.test(document.getElementById('trace-tip').textContent.trim())`, '小 from memory');
    assert.equal(await page.evaluate(`document.querySelector('#trace-tip .trace-how')`), null);
    assert.equal(await textOf(page, '#trace-tip .trace-reading'), 'xiǎo');
    await fromMemory('小');
    await waitUntil(page, grades, 'the grades after tracing');
    assert.equal(await page.evaluate(`document.getElementById('trace-tip').hidden`), true);
    assert.equal(await page.evaluate(`document.getElementById('prompt-meaning').classList.contains('ghost')`), false);
  });

  // ---- Missed cards come back in the sitting; the daily leech budget
  // (the owner, 2026-12-10; planSession in session.js, leeches.js) ----

  // 大's writing card forgotten 15 minutes ago (a leech, 7 lapses), its
  // relearning step of 10 minutes up, with a review saying so; 小's due
  // since yesterday, no leech.
  async function putMissedToday() {
    const now = Date.now();
    const minute = 60 * 1000;
    await inDatabase(`
      stores.cards.put(${JSON.stringify({
        id: '大|da4#writing',
        wordId: '大|da4',
        type: 'writing',
        due: now - 5 * minute,
        firstReviewedAt: now - 300 * DAY,
        lastReviewedAt: now - 15 * minute,
        fsrsState: {
          due: new Date(now - 5 * minute).toISOString(),
          stability: 1,
          difficulty: 8,
          elapsed_days: 0,
          scheduled_days: 0,
          learning_steps: 0,
          reps: 30,
          lapses: 7,
          state: 3,
          last_review: new Date(now - 15 * minute).toISOString(),
        },
      })});
      stores.reviews.put(${JSON.stringify({ id: 'budget-miss-big', cardId: '大|da4#writing', wordId: '大|da4', type: 'writing', time: now - 15 * minute, grade: 1 })});
      stores.cards.get('小|xiao3#writing').onsuccess = (event) => {
        // No leech (the step before made it one).
        const small = event.target.result;
        stores.cards.put({ ...small, due: ${now - DAY}, fsrsState: { ...small.fsrsState, lapses: 0 } });
      };
    `);
  }

  const meaningIs = async (meaning) => {
    try {
      await waitUntil(page, `${writable} && document.getElementById('prompt-meaning').textContent.trim() === '${meaning}'`, `the card for "${meaning}"`, 10000);
    } catch (error) {
      const shown = await page.evaluate(`document.getElementById('prompt-meaning').textContent.trim() + ' | ' + document.getElementById('status').textContent + ' | ' + document.getElementById('review-counts').textContent`);
      throw new Error(`${error.message}; showing: ${shown}`);
    }
  };

  // Writes the character on screen right and grades it Good.
  async function writeRight(char) {
    const area = await writingArea(page);
    for (const median of loadStrokeData(char).medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
    await page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === 'Good').click()`);
  }

  it('brings a card forgotten today back before cards due earlier', async () => {
    await inDatabase(`stores.settings.put({ key: 'leechBudget', value: false });`);
    await putMissedToday();
    // 大小 is overdue by ten days, 大 by five minutes: 大 first all the same.
    await makeDue(card('writing', { dueIn: -10 * DAY }));
    await meaningIs('big');
  });

  it("puts leeches beyond the day's budget after the other cards, and doesn't trace them", async () => {
    // One leech a day (below what Settings allows, for the test), and 大 is
    // that one: 大小, a leech too, waits until 小 is done.
    await inDatabase(`
      stores.settings.put({ key: 'leechBudget', value: true });
      stores.settings.put({ key: 'leechesPerDay', value: 1 });
    `);
    await putMissedToday();
    await makeDue(card('writing', { dueIn: -10 * DAY }));
    await meaningIs('big');
    await writeRight('大');
    await meaningIs('small');
    await writeRight('小');
    await meaningIs('size');
    // Missed, but beyond the budget: no tracing, the grades at once.
    await missBoth();
    await waitUntil(page, grades, 'the grades without tracing');
    assert.equal(await page.evaluate(`document.getElementById('trace-dialog').open`), false);
    assert.equal(await suggested(), 'Again');
  });

  it("gives a leech's place in the day's budget back when its grade is corrected", async () => {
    // One leech a day still, none missed yet: 大 is missed and takes the
    // place, then is corrected to Good. 大小 is then within the budget.
    const now = Date.now();
    const leech = card('writing', { dueIn: -20 * DAY });
    await inDatabase(`
      stores.reviews.clear();
      stores.cards.put(${JSON.stringify({ ...leech, id: '大|da4#writing', wordId: '大|da4' })});
      stores.cards.get('小|xiao3#writing').onsuccess = (event) => stores.cards.put({ ...event.target.result, due: ${now + 30 * DAY} });
    `);
    await makeDue(card('writing', { dueIn: -10 * DAY }));
    await meaningIs('big');
    const area = await writingArea(page);
    for (let count = 0; count < 3; count++) {
      await drawStroke(page, area, [[512, 850], [512, 400], [512, -50]]);
    }
    for (const median of loadStrokeData('大').medians) {
      await drawStroke(page, area, median);
    }
    await waitUntil(page, `!document.getElementById('trace-row').hidden`, 'the tracing');
    await tap(page, 'skip-trace-button');
    await waitUntil(page, grades, 'the grades');
    const choose = (grade) => page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === '${grade}').click()`);
    await choose('Again');
    await meaningIs('size');
    await tap(page, 'back-button');
    await waitUntil(page, `document.getElementById('card-type').textContent === 'Writing · 1 back'`, 'the card before');
    await choose('Good');
    await meaningIs('size');
    await missBoth();
    await waitUntil(page, `!document.getElementById('trace-row').hidden`, 'the tracing of 大小');
  });
});
