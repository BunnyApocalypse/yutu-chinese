// Hearing an example sentence (the owner, 2026-12-14): a loudspeaker at the
// end of the sentence on a card's tip and on the word's page, and a sentence
// card's own loudspeaker, play the native speaker's recording of it, and are
// hidden for a sentence she has not read. 說話's sentence (孩子們都在說話。)
// has a recording; 胃口's (我今天沒有胃口。) has none
// (HSK 7–9: take another word once she has read it).
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, tap, type, waitUntil, openDeckPage, openLearn, isShown } from './harness.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// The recording of 孩子们都在说话 (sentenceFileName in src/speechPlan.js).
const RECORDING = 'p/5b69-5b50-4eec-90fd-5728-8bf4-8bdd.mp3';
const fetched = `[...new Set(performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => name.includes('/audio/p/')).map((name) => name.split('/audio/')[1]))]`;
// The sentence's loudspeaker inside `where`: 'shown', 'hidden' or 'none'.
const sentenceSpeaker = (where) => `(() => {
  const button = document.querySelector('${where} .sentence-listen');
  return button ? (button.hidden ? 'hidden' : 'shown') : 'none';
})()`;

describe('hearing an example sentence', { concurrency: false }, () => {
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

  it('plays a recorded sentence from the card\'s tip, and offers nothing for one not recorded', async () => {
    await openDeckPage(page);
    for (const [traditional, simplified, pinyin, meaning] of [
      ['說話', '说话', 'shuo1hua4', 'to speak'],
      ['胃口', '胃口', 'wei4kou3', 'appetite'],
    ]) {
      await type(page, 'add-traditional', traditional);
      await type(page, 'add-simplified', simplified);
      await type(page, 'add-pinyin', pinyin);
      await type(page, 'add-definition', meaning);
      await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
      await waitUntil(page, `document.getElementById('add-word-note').textContent.includes('${traditional}')`, 'the word added');
    }
    await openLearn(page);
    await waitUntil(page, `document.querySelector('#card-face .face-tip-sentence')?.textContent.includes('孩子們都在說話')`, '說話\'s tip');
    await waitUntil(page, `${sentenceSpeaker('#card-face')} === 'shown'`, 'the sentence\'s loudspeaker');
    // At the end of the sentence's line, not under it.
    const [sentenceTop, speakerTop] = await page.evaluate(`[document.querySelector('#card-face .face-tip-sentence'), document.querySelector('#card-face .sentence-listen')].map((e) => Math.round(e.getBoundingClientRect().top))`);
    assert.ok(Math.abs(sentenceTop - speakerTop) < 12, `beside the sentence (${sentenceTop}, ${speakerTop})`);
    // A tap plays it, and does not move the lesson on.
    const step = await page.evaluate(`document.getElementById('card-type').textContent`);
    await page.evaluate(`document.querySelector('#card-face .sentence-listen').click()`);
    await waitUntil(page, `document.querySelector('#card-face .sentence-listen').dataset.spoken !== undefined`, 'the sentence played');
    assert.equal(await page.evaluate(`document.querySelector('#card-face .sentence-listen').dataset.spoken`), 'true');
    assert.deepEqual(await page.evaluate(fetched), [RECORDING]);
    assert.equal(await page.evaluate(`document.getElementById('card-type').textContent`), step);

    // 胃口: known, so on to the next word's first look.
    await tap(page, 'skip-lesson-button');
    await waitUntil(page, `document.querySelector('#card-face .face-tip-sentence')?.textContent.includes('我今天沒有胃口')`, '胃口\'s tip');
    await sleep(500);
    assert.equal(await page.evaluate(sentenceSpeaker('#card-face')), 'hidden');
    await tap(page, 'skip-lesson-button');
  });

  it('does the same on the word\'s page', async () => {
    await openDeckPage(page);
    for (const [id, expected] of [['說話|shuo1hua4', 'shown'], ['胃口|wei4kou3', 'hidden']]) {
      await page.evaluate(`[...document.querySelectorAll('#word-list li')].find((li) => li.textContent.includes('${id.split('|')[0]}')).querySelector('button').click()`);
      await waitUntil(page, `document.getElementById('word-page').dataset.shown === '${id}' && document.querySelector('#word-page-body .page-sentence')`, `${id}'s page`);
      await sleep(500);
      assert.equal(await page.evaluate(sentenceSpeaker('#word-page-body')), expected, id);
      // Only once, though the sentence is shown in both scripts.
      assert.equal(await page.evaluate(`document.querySelectorAll('#word-page-body .sentence-listen').length`), 1);
      // Its sentence becomes a card of its own, for the next step.
      await page.evaluate(`document.querySelector('#word-page-body .page-add-sentence button:not(.deck-choice-button)').click()`);
      await waitUntil(page, `[...document.querySelectorAll('#word-page-body .page-section .note')].some((line) => line.textContent.startsWith('Added'))`, 'the sentence added');
      await tap(page, 'word-page-close');
    }
  });

  it('gives a sentence card its loudspeaker only where the sentence is recorded', async () => {
    // Its own page: the loudspeaker beside its reading.
    for (const [search, id, expected] of [['都在說話', '孩子們都在說話。|sentence', false], ['今天沒有', '我今天沒有胃口。|sentence', true]]) {
      await type(page, 'word-search', search);
      await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the sentence in the list');
      await page.evaluate(`document.querySelector('#word-list li button').click()`);
      await waitUntil(page, `document.getElementById('word-page').dataset.shown === '${id}'`, `${id}'s page`);
      await sleep(500);
      assert.equal(await page.evaluate(`document.querySelector('#word-page-body .page-reading .icon-button').hidden`), expected, id);
      await tap(page, 'word-page-close');
    }
    await type(page, 'word-search', '');
    // In Review, where sentences added from a page go: the card's own
    // loudspeaker, on a meaning card from the start. The two sentences'
    // meaning cards are made due, everything else far off.
    await page.evaluate(`new Promise((resolve, reject) => {
      const DAY = 86400000;
      const now = Date.now();
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        const tx = opening.result.transaction(['cards'], 'readwrite');
        const cards = tx.objectStore('cards');
        cards.getAll().onsuccess = (event) => {
          for (const card of event.target.result) {
            const dueIn = card.wordId.endsWith('|sentence') && card.type === 'meaning' ? -DAY : 100 * DAY;
            cards.put({ ...card, due: now + dueIn, firstReviewedAt: now - 100 * DAY, lastReviewedAt: now - 10 * DAY,
              fsrsState: { due: new Date(now + dueIn).toISOString(), stability: 10, difficulty: 5, elapsed_days: 10, scheduled_days: 10,
                learning_steps: 0, reps: 5, lapses: 0, state: 2, last_review: new Date(now - 10 * DAY).toISOString() } });
          }
        };
        tx.oncomplete = () => { opening.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    })`);
    await reloadApp(page);
    const seen = [];
    for (let card = 0; card < 2; card++) {
      // The sentence asked, on the card's face (reading) or in the prompt
      // above it (writing, with a gap for the word to write).
      const shown = `(() => { const asked = document.getElementById('review-header').textContent + document.getElementById('card-face').textContent;
        return [['孩子們都在說話', '在說話'], ['我今天沒有胃口', '今天沒有']].find(([, part]) => asked.includes(part) && !${JSON.stringify(seen)}.includes(part))?.[0] || null; })()`;
      await waitUntil(page, `${shown} !== null`, 'a sentence card');
      const sentence = await page.evaluate(shown);
      seen.push(sentence === '孩子們都在說話' ? '在說話' : '今天沒有');
      if (sentence === '孩子們都在說話') {
        await waitUntil(page, `!document.getElementById('listen-button').hidden`, 'the loudspeaker');
        await page.evaluate(`delete document.getElementById('listen-button').dataset.spoken`);
        await tap(page, 'listen-button');
        await waitUntil(page, `document.getElementById('listen-button').dataset.spoken !== undefined`, 'the sentence spoken');
        assert.equal(await page.evaluate(`document.getElementById('listen-button').dataset.spoken`), '孩子們都在說話。|sentence word');
      } else {
        await sleep(500);
        assert.equal(await isShown(page, 'listen-button'), false);
      }
      if (card === 0) {
        // Answered and graded Good, on to the other (as streak.browser.js).
        await page.evaluate(`['pointerdown', 'pointerup'].forEach((type) => document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true })))`);
        await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
        await page.evaluate(`[...document.querySelectorAll('#grade-row .grade')].find((button) => button.firstChild.textContent === 'Good').click()`);
      }
    }
    assert.equal(seen.length, 2, 'both sentence cards');
  });
});
