// Grammar patterns: the pages and the practice on them (grammarPage.js), a
// pattern's lesson in Learn (grammarLesson.js), its card in Review
// (review.js), the setting (grammarSetting.js) and the line on a level's deck
// (grammarDeckLine.js).
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { startApp, startBrowsers, tap, type, textOf, isShown, waitUntil, openDeckPage, openSettings, reloadApp } from './harness.js';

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
const patterns = JSON.parse(fs.readFileSync('data/grammar/patterns.json', 'utf8'));
const DAY = 24 * 60 * 60 * 1000;

describe('grammar patterns', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  const click = (selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  // Taps a button by its text, in one place.
  const press = (within, text) =>
    page.evaluate(`(() => {
      const button = [...document.querySelectorAll('${within} button')].find((each) => each.textContent === ${JSON.stringify(text)});
      if (!button) throw new Error('no button "${text}" among: ' + document.querySelector('${within}').textContent);
      button.click();
    })()`);
  // Answers the sentence that is up, rightly or wrongly. Returns it.
  async function answer(right, face = '#card-face', row = '#grade-row') {
    const english = await page.evaluate(`document.querySelector('${face} .pattern-card-english').firstChild.textContent`);
    const card = patterns.flatMap((pattern) => pattern.cards).find((each) => each.english === english);
    if (card.kind === 'choose') {
      await press(row, (right ? card.answer : card.others[0]).traditional);
      return card;
    }
    const pieces = card.pieces.traditional.slice(card.firstGiven ? 1 : 0);
    for (const piece of right ? pieces : [...pieces].reverse()) {
      await press(`${face} .sentence-pool`, piece);
    }
    await press(row, 'Check');
    return card;
  }
  const signs = (face = '#card-face') => page.evaluate(`[...document.querySelectorAll('${face} .pattern-sign')].map((sign) => sign.textContent).join('')`);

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

  // (Of the seven folds of the HSK levels; 把 is the first page there.)
  const HSK_3 = '#grammar-body .grammar-level:nth-last-child(5)';

  it('lists the patterns from the menu, and Back goes from a page to the list', async () => {
    await tap(page, 'grammar-button');
    await waitUntil(page, `${SHOWN} === 'list'`, 'the list');
    assert.equal(await page.evaluate(`document.querySelectorAll('#grammar-body .pattern-row').length`), patterns.length);
    // Learning traditional, so by Taiwan's levels, the first unfolded.
    const levels = `[...document.querySelectorAll('#grammar-body .grammar-level')].map((fold) => [fold.querySelector('.grammar-level-name').textContent, fold.open])`;
    assert.deepEqual(await page.evaluate(levels), [['TBCL 1', true], ['TBCL 2', false], ['TBCL 3', false], ['TBCL 4', false], ['TBCL 5', false], ['TBCL 6', false], ['Not in Taiwan’s list', false]]);
    await click('#grammar-body .section-switch button');
    await waitUntil(page, `document.querySelector('#grammar-body .grammar-level-name').textContent === 'HSK 1'`, 'the HSK levels');
    assert.deepEqual(await page.evaluate(levels), [['HSK 1', true], ['HSK 2', false], ['HSK 3', false], ['HSK 4', false], ['HSK 5', false], ['HSK 6', false], ['HSK 7–9', false]]);
    assert.equal((await stored(page, 'settings')).find((setting) => setting.key === 'grammarLevels').value, 'hsk');
    await click(`${HSK_3} summary`);
    await click(`${HSK_3} .pattern-row`);
    await waitUntil(page, `${SHOWN} === 'ba'`, "把's page");
    assert.ok(await page.evaluate(`document.querySelectorAll('#grammar-body .pattern-example .pattern-key').length > 2`));
    assert.match(await textOf(page, '#grammar-body .pattern-short'), /In short/);
    assert.match(await textOf(page, '#grammar-body .page-sources'), /on Tatoeba \(CC BY\)/);
    await tap(page, 'grammar-back');
    assert.equal(await page.evaluate(SHOWN), 'list');
    assert.equal((await page.evaluate(levels)).find(([name]) => name === 'HSK 3')[1], true, 'its level is still unfolded');
    assert.equal(await isShown(page, 'grammar-back'), false);
    // From a page to another it names, and back again.
    await click(`${HSK_3} .pattern-row`);
    await press('#grammar-body', patterns.find((pattern) => pattern.id === 'bei').title.traditional);
    await waitUntil(page, `${SHOWN} === 'bei'`, 'the page it points to');
    await tap(page, 'grammar-back');
    assert.equal(await page.evaluate(SHOWN), 'ba');
    await tap(page, 'grammar-close');
  });

  // Taps a word in the grammar page for its popup, and returns what it says.
  const PEEK = `document.getElementById('word-peek')`;
  async function peekAt(selector, text) {
    await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((button) => button.textContent === ${JSON.stringify(text)}).click()`);
    await waitUntil(page, `${PEEK}.matches(':popover-open') && document.getElementById('word-peek-word').textContent === ${JSON.stringify(text)}`, `the popup of ${text}`);
    return page.evaluate(`document.getElementById('word-peek-pinyin').textContent`);
  }

  it('has Chinese that can be tapped, its own words still in color', async () => {
    await tap(page, 'grammar-button');
    await waitUntil(page, `${SHOWN} === 'list'`, 'the list');
    const pattern = patterns.find((each) => each.id === 'youdian-yidian');
    await page.evaluate(`document.querySelectorAll('#grammar-body .grammar-level').forEach((fold) => (fold.open = true))`);
    await page.evaluate(`[...document.querySelectorAll('#grammar-body .pattern-row')].find((row) => row.querySelector('.pattern-row-title').textContent === ${JSON.stringify(pattern.title.traditional)}).click()`);
    await waitUntil(page, `${SHOWN} === 'youdian-yidian'`, 'the page');
    await waitUntil(page, `document.querySelector('#grammar-body .pattern-short .note-word') && document.querySelector('#grammar-body .pattern-zh.no .note-word')`, 'the words of the texts');
    // Filled with buttons, the sentences say the same and are colored the same.
    const sentences = pattern.parts.flatMap((part) => part.items).flatMap((item) => [item.example, item.wrong, item.right]).filter(Boolean).map((sentence) => sentence.traditional);
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll('#grammar-body .pattern-zh')].map((line) => line.textContent.replace(/^[✕✓] /, ''))`),
      sentences.map((sentence) => sentence.replaceAll('*', '')),
    );
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll('#grammar-body .pattern-zh .pattern-key')].map((key) => key.textContent)`),
      sentences.flatMap((sentence) => sentence.split('*').filter((_, index) => index % 2 === 1)),
    );
    // In a sentence, read as its pinyin says; in a text, as usual.
    assert.equal(await peekAt('#grammar-body .pattern-zh .sentence-word', '累'), 'lèi');
    assert.equal(await peekAt('#grammar-body .pattern-short .note-word', '一點'), 'yīdiǎn');
    // Its page opens over this one, which is there again afterwards.
    await tap(page, 'word-peek-open');
    await waitUntil(page, `document.getElementById('word-page').open && document.getElementById('word-page').dataset.shown`, "the word's page");
    await tap(page, 'word-page-close');
    assert.equal(await page.evaluate(`document.getElementById('grammar-dialog').open && ${SHOWN}`), 'youdian-yidian');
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
    // A word tapped there opens its page on top, over the word's page this
    // one came from; the phone's Back closes them from the top.
    const onTop = (id) => `(() => { const box = document.getElementById('${id}').getBoundingClientRect(); return document.elementFromPoint(box.left + box.width / 2, box.top + 20)?.closest('dialog')?.id === '${id}'; })()`;
    await page.evaluate(`document.querySelector('#grammar-body .pattern-zh .sentence-word').click()`);
    await waitUntil(page, `${PEEK}.matches(':popover-open')`, 'the popup');
    await tap(page, 'word-peek-open');
    await waitUntil(page, `document.getElementById('word-page').dataset.shown && ${onTop('word-page')}`, 'the page of the word, on top');
    await page.evaluate('history.back()');
    await waitUntil(page, `!document.getElementById('word-page').open && ${onTop('grammar-dialog')}`, 'the grammar page again');
    assert.equal(await page.evaluate(SHOWN), 'jiu-cai');
    await tap(page, 'grammar-practice');
    // Six sentences, the first missed, which then comes back.
    assert.equal(await page.evaluate(SHOWN), 'card');
    for (let card = 0; card < 7; card += 1) {
      await answer(card > 0, '#grammar-body', '#grammar-body .grade-row');
      assert.equal(await signs('#grammar-body'), card > 0 ? '✓' : '✕✓');
      await click('#grammar-body .grade-row .primary');
    }
    assert.equal(await page.evaluate(SHOWN), 'end');
    assert.match(await textOf(page, 'grammar-body'), /5 of 6 right the first time/);
    assert.deepEqual(await stored(page, 'reviews'), []);
    await tap(page, 'grammar-close');
  });

  // The words of HSK 1 learned but the last three, in its deck, and a goal
  // of one a day. Review is on the other deck, which has nothing learned.
  // waiting: how many are left; today: one of those learned was learned today,
  // the goal reached, and the pop-up about grammar not seen yet.
  async function learnHsk1({ waiting = 3, today = false } = {}) {
    const rows = fs.readFileSync('data/wordlists/hsk/hsk-2025.tsv', 'utf8').split('\n').map((line) => line.split('\t')).filter((row) => row[0] === '1');
    const words = rows.map(([, simplified, traditional, pinyin], index) => ({
      id: `${traditional}|${pinyin}`, traditional, simplified, pinyin, definition: 'meaning', order: index, addedAt: 1, decks: ['hsk-2025/1'],
      ...(index < rows.length - waiting && { learnedAt: Date.now() - (today && index === 0 ? 0 : 5 * DAY) }),
    }));
    await page.evaluate(`new Promise((resolve, reject) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onsuccess = () => {
        const saving = request.result.transaction(['words', 'decks', 'settings'], 'readwrite');
        for (const word of ${JSON.stringify(words)}) saving.objectStore('words').put(word);
        saving.objectStore('decks').put({ id: 'hsk-2025/1', name: 'HSK 1', order: 5 });
        saving.objectStore('settings').put({ key: 'studyDeck', value: 'hsk-2025/1' });
        saving.objectStore('settings').put({ key: 'reviewDecks', value: ['chinese'] });
        saving.objectStore('settings').put({ key: 'newWordsPerDay', value: 1 });
        if (${today}) saving.objectStore('settings').delete('grammarIntroduced');
        saving.oncomplete = () => { request.result.close(); resolve(); };
        saving.onabort = saving.onerror = () => reject(saving.error);
      };
    })`);
    await reloadApp(page);
  }

  it('is taught in Learn: explained once, read, tried, and counted as a word', async () => {
    await learnHsk1();
    // From the end of Review, by the button that is "Learn 5 more" in Learn:
    // the tap must not count as that too, which left the pattern out.
    await tap(page, 'review-tab');
    await waitUntil(page, `/waiting in Learn/.test(document.getElementById('done-message').textContent)`, 'the end of Review');
    await tap(page, 'learn-next-button');
    await waitUntil(page, `document.getElementById('grammar-intro-dialog').open`, 'the pop-up');
    await tap(page, 'grammar-intro-start');
    assert.match(await textOf(page, 'card-face'), /New grammar · HSK 1/);
    assert.equal((await stored(page, 'words')).filter((word) => word.pattern).length, 0, 'nothing is saved yet');
    await press('#grade-row', 'Try it');
    // Missed: the same sentence again, with the page a tap away.
    await answer(false);
    assert.equal(await signs(), '✕✓');
    await press('#grade-row', 'Look at the page');
    await waitUntil(page, `document.getElementById('grammar-dialog').open`, 'the page');
    assert.equal(await isShown(page, 'grammar-practice'), false, 'no practice over a lesson');
    await tap(page, 'grammar-close');
    await press('#grade-row', 'Try again');
    for (const next of ['Next', 'Next', 'Done']) {
      await answer(true);
      await press('#grade-row', next);
    }
    await waitUntil(page, `/1 of 1 learned today/.test(document.getElementById('review-counts').textContent)`, 'the end, the pattern counted');
    const [word] = (await stored(page, 'words')).filter((each) => each.pattern);
    assert.ok(word.id.endsWith('|pattern') && word.learnedAt > word.addedAt && word.changedAt);
    assert.deepEqual(word.decks, ['hsk-2025/1']);
    assert.equal((await stored(page, 'reviews')).length, 0, 'trying it is not graded');
    // No second one the same day, and the pop-up not again.
    await tap(page, 'learn-next-button');
    await waitUntil(page, `document.querySelector('#learn-strip .current')`, 'the next word');
    assert.equal(await page.evaluate(`document.getElementById('card-face').classList.contains('grammar')`), false);
  });

  // Only the pattern is left to review.
  async function onlyThePattern() {
    await page.evaluate(`new Promise((resolve) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onsuccess = () => {
        const saving = request.result.transaction(['words', 'settings'], 'readwrite');
        const store = saving.objectStore('words');
        saving.objectStore('settings').put({ key: 'reviewDecks', value: [] });
        store.getAll().onsuccess = (event) => event.target.result.filter((word) => !word.pattern).forEach((word) => store.delete(word.id));
        saving.oncomplete = () => { request.result.close(); resolve(); };
      };
    })`);
    await reloadApp(page);
  }
  // Its card due again, all its reviews long ago.
  async function makeDue() {
    await page.evaluate(`new Promise((resolve) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onsuccess = () => {
        const saving = request.result.transaction(['cards'], 'readwrite');
        const store = saving.objectStore('cards');
        store.getAll().onsuccess = (event) => event.target.result.forEach((card) => store.put({ ...card, due: 1 }));
        saving.oncomplete = () => { request.result.close(); resolve(); };
      };
    })`);
    await reloadApp(page);
    await tap(page, 'review-tab');
  }
  const asking = `document.querySelector('#card-face .pattern-card-english') && !document.querySelector('#card-face .pattern-sign')`;

  it('is asked in Review, another sentence each time, its page offered after three misses', async () => {
    await onlyThePattern();
    await tap(page, 'review-tab');
    const asked = [];
    for (const right of [true, false, false, false]) {
      await waitUntil(page, asking, 'a grammar card');
      assert.match(await textOf(page, 'card-type'), /^Grammar/);
      const count = asked.length;
      const card = await answer(right);
      const plain = card.traditional.replaceAll('*', '');
      assert.equal(await signs(), right ? '✓' : '✕✓');
      assert.equal(await isShown(page, 'edit-word-button'), false);
      const lost = count === 3;
      assert.equal(await page.evaluate(`Boolean(document.querySelector('#card-face .pattern-another-look'))`), lost);
      if (lost) {
        await press('#grade-row', 'Read the page');
        await waitUntil(page, `document.getElementById('grammar-dialog').open`, 'the page');
        await tap(page, 'grammar-close');
      }
      assert.equal((await stored(page, 'reviews')).length, count, 'saved only at Next card');
      await press('#grade-row', 'Next card');
      const review = (await waitForReview(count + 1)).sort((a, b) => a.time - b.time).at(-1);
      assert.equal(review.grade, right ? 3 : 1);
      assert.equal(review.asked, plain);
      assert.ok(review.chosen);
      assert.match(review.cardId, /\|pattern#meaning$/);
      asked.push(plain);
      await makeDue();
    }
    assert.equal(new Set(asked).size, 4);
  });

  it('can be turned off, taken out of Review, and turned on again', async () => {
    await waitUntil(page, asking, 'a grammar card');
    await openSettings(page, 'settings-studying');
    assert.equal(await isShown(page, 'grammar-off'), false);
    await tap(page, 'grammar-checkbox');
    assert.match(await textOf(page, 'grammar-off'), /The 1 you have learned still comes up/);
    await tap(page, 'grammar-remove');
    assert.match(await textOf(page, 'confirm-question'), /Remove 1 grammar card/);
    await tap(page, 'confirm-yes');
    await waitUntil(page, `/no grammar cards in Review/.test(document.getElementById('grammar-off').textContent)`, 'the cards out of Review');
    await tap(page, 'settings-close');
    await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'nothing to review');
    assert.equal((await stored(page, 'words')).filter((word) => word.pattern).length, 1, 'nothing was deleted');
    await openSettings(page, 'settings-studying');
    await tap(page, 'grammar-checkbox');
    await tap(page, 'settings-close');
    await waitUntil(page, asking, 'the card again');
    const kept = Object.fromEntries((await stored(page, 'settings')).map(({ key, value }) => [key, value]));
    assert.equal(kept.grammarInLearn, true);
    assert.equal(kept.grammarCards, true);
  });

  it("is listed from its level's deck", async () => {
    await tap(page, 'decks-tab');
    const row = `[...document.querySelectorAll('#deck-list li')].find((each) => each.querySelector('.entry-characters').textContent === 'HSK 1')`;
    await waitUntil(page, row, 'the deck');
    await page.evaluate(`${row}.querySelector('.deck-open').click()`);
    await waitUntil(page, `!document.getElementById('deck-grammar').hidden`, 'the line');
    assert.match(await textOf(page, 'deck-grammar'), /17 patterns, such as /);
    await tap(page, 'deck-grammar');
    await waitUntil(page, `document.getElementById('grammar-dialog').open`, 'the list');
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#grammar-body .grammar-level')].map((fold) => fold.open)`), [true, false, false, false, false, false, false]);
    await tap(page, 'grammar-close');
  });

  const patternWords = async () => (await stored(page, 'words')).filter((word) => word.pattern);
  const pageUp = `document.querySelector('#card-face.grammar .pattern-skip')`;
  // Opens Learn's deck chooser and takes "Grammar". Returns its note.
  async function chooseGrammar() {
    await tap(page, 'deck-choice-button');
    const note = await page.evaluate(`document.querySelector('#deck-choice-list input[value="#grammar"]').closest('label').querySelector('.deck-choice-note').textContent`);
    await click('#deck-choice-list input[value="#grammar"]');
    return note;
  }

  it('can be learned from its page, whatever the level and the one a day', async () => {
    await tap(page, 'review-tab');
    await tap(page, 'grammar-button');
    await waitUntil(page, `${SHOWN} === 'list'`, 'the list');
    await click(`${HSK_3} summary`);
    await click(`${HSK_3} .pattern-row`);
    await waitUntil(page, `${SHOWN} === 'ba'`, "把's page");
    await tap(page, 'grammar-learn');
    await waitUntil(page, pageUp, 'its lesson');
    assert.equal(await page.evaluate(`document.getElementById('grammar-dialog').open`), false);
    await press('#grade-row', 'Try it');
    for (const next of ['Next', 'Next', 'Done']) {
      await answer(true);
      await press('#grade-row', next);
    }
    await waitUntil(page, `/learned/.test(document.querySelector('#done-message .done-heading')?.textContent)`, 'the end');
    assert.ok((await patternWords()).some((word) => word.pattern === 'ba' && word.learnedAt));
    assert.ok(await isShown(page, 'review-now-button'));
    // Nothing else fits: said, and learned patterns are not offered again.
    assert.equal(await isShown(page, 'learn-next-button'), false);
    assert.match(await textOf(page, 'done-message'), /No new pattern fits/);
    await tap(page, 'grammar-button');
    await waitUntil(page, `${SHOWN} === 'list'`, 'the list');
    await click(`${HSK_3} .pattern-row`);
    await waitUntil(page, `${SHOWN} === 'ba'`, "把's page");
    assert.equal(await isShown(page, 'grammar-learn'), false);
    await tap(page, 'grammar-close');
  });

  it('is in the deck chooser of Learn also when no pattern fits', async () => {
    await page.evaluate(`document.getElementById('learn-tab').click()`);
    await waitUntil(page, `document.querySelector('main').classList.contains('learn-summary')`, "today's patterns");
    assert.equal(await chooseGrammar(), 'none ready yet');
    await waitUntil(page, `!document.getElementById('grammar-list-button').hidden`, 'nothing fits');
    await tap(page, 'grammar-list-button');
    await waitUntil(page, `${SHOWN} === 'list' && document.getElementById('grammar-dialog').open`, 'the list');
    await tap(page, 'grammar-close');
  });

  it("explains itself as Learn opens, also with the day's goal reached", async () => {
    await learnHsk1({ today: true });
    await page.evaluate(`document.getElementById('learn-tab').click()`);
    await waitUntil(page, `document.getElementById('grammar-intro-dialog').open`, 'the pop-up');
    assert.match(await textOf(page, 'done-message'), /goal reached/);
    await tap(page, 'grammar-intro-start');
    await waitUntil(page, pageUp, 'the first page');
    // One tap is enough: the pop-up came up again over the page, as that it
    // was seen is saved a moment after it closes (2026-12-30).
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await page.evaluate(`document.getElementById('grammar-intro-dialog').open`), false, 'the pop-up is gone');
    await click('#card-face .pattern-skip');
    await waitUntil(page, `document.querySelector('main').classList.contains('learn-summary')`, 'the summary again');
    assert.equal((await patternWords()).length, 3);
  });

  it('is learned one pattern after another when chosen, and a deck brings the words back', async () => {
    assert.equal(await chooseGrammar(), 'new page ready');
    for (const count of [4, 5]) {
      await waitUntil(page, pageUp, 'a page');
      await click('#card-face .pattern-skip');
      await waitUntil(page, `!document.getElementById('done-panel').hidden`, 'the end');
      assert.equal((await patternWords()).length, count);
      assert.equal(await textOf(page, 'learn-next-button'), 'Learn another pattern');
      await tap(page, 'learn-next-button');
    }
    await waitUntil(page, pageUp, 'a third page');
    await tap(page, 'deck-tag');
    await click('#deck-choice-list input[value="hsk-2025/1"]');
    await waitUntil(page, `document.querySelector('main').classList.contains('learn-summary')`, "the day's words");
    assert.equal((await patternWords()).length, 5, 'the page left was not saved');
  });

  it('brings Learn into the menu with no word waiting', async () => {
    await learnHsk1({ waiting: 0, today: true });
    await tap(page, 'review-tab');
    // (The texts are fetched just after the start.)
    for (let tries = 0; tries < 50; tries += 1) {
      await tap(page, 'menu-button');
      if (await isShown(page, 'learn-tab')) {
        break;
      }
      await page.evaluate(`document.getElementById('side-menu').close()`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(await textOf(page, 'learn-waiting'), 'new grammar');
    await tap(page, 'learn-tab');
    await waitUntil(page, pageUp, 'a page');
    await waitUntil(page, `document.getElementById('grammar-intro-dialog').open`, 'the pop-up over it');
    await tap(page, 'grammar-intro-start');
  });

  // The words of TOCFL up to level 2 learned, the day's goal reached.
  async function learnTocfl() {
    const rows = fs.readFileSync('data/wordlists/tocfl/tocfl.tsv', 'utf8').split('\n').map((line) => line.split('\t')).filter((row) => ['Novice 1', 'Novice 2', '1', '2'].includes(row[0]));
    const words = rows.map(([level, simplified, traditional, pinyin], index) => ({
      id: `${traditional}|${pinyin}`, traditional, simplified, pinyin, definition: 'meaning', order: index, addedAt: 1, decks: [`tocfl/${level}`],
      ...(index < rows.length - 3 && { learnedAt: Date.now() - (index === 0 ? 0 : 5 * DAY) }),
    }));
    await page.evaluate(`new Promise((resolve, reject) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onsuccess = () => {
        const saving = request.result.transaction(['words', 'decks', 'settings'], 'readwrite');
        saving.objectStore('words').clear();
        for (const word of ${JSON.stringify(words)}) saving.objectStore('words').put(word);
        saving.objectStore('decks').put({ id: 'tocfl/2', name: 'TOCFL 2', order: 5 });
        for (const [key, value] of [['studyDeck', 'tocfl/2'], ['newWordsPerDay', 1], ['grammarLevels', '']]) saving.objectStore('settings').put({ key, value });
        saving.objectStore('settings').delete('grammarIntroduced');
        saving.oncomplete = () => { request.result.close(); resolve(); };
        saving.onabort = saving.onerror = () => reject(saving.error);
      };
    })`);
    await reloadApp(page);
  }
  const level = (name) => `/New grammar · .*${name}/.test(document.getElementById('card-face').textContent)`;
  const savedStart = async () => (await stored(page, 'settings')).find((setting) => setting.key === 'grammarFrom')?.value;

  it('begins at the level suggested in the pop-up, and at another chosen later', async () => {
    await learnTocfl();
    await page.evaluate(`document.getElementById('learn-tab').click()`);
    await waitUntil(page, `document.getElementById('grammar-intro-dialog').open`, 'the pop-up');
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#grammar-intro-levels input')].map((radio) => [radio.value, radio.checked])`), [['start', false], ['tbcl 2', false], ['tbcl 3', true], ['tbcl 4', false], ['tbcl 5', false]]);
    await tap(page, 'grammar-intro-start');
    await waitUntil(page, level('TBCL 3'), 'a page of TBCL 3');
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await page.evaluate(`document.getElementById('grammar-intro-dialog').open`), false, 'the pop-up is gone');
    assert.equal(await savedStart(), 'tbcl 3');
    // From the beginning after all: the page up gives way to the first there
    // is, which has the way back.
    await openSettings(page, 'settings-studying');
    assert.deepEqual(await page.evaluate(`[...document.getElementById('grammar-from-select').options].map((option) => option.textContent)`), ['From the beginning', 'TBCL 2', 'TBCL 3', 'TBCL 4', 'TBCL 5']);
    // By HSK's levels instead, and back: the level begun at stays.
    const options = `[...document.getElementById('grammar-from-select').options].map((option) => option.value)`;
    const chosen = `document.querySelector('#grammar-levels [aria-pressed="true"].selected').value`;
    assert.equal(await page.evaluate(chosen), 'tbcl');
    await click('#grammar-levels [value="hsk"]');
    await waitUntil(page, `${chosen} === 'hsk'`, "HSK's levels");
    assert.deepEqual(await page.evaluate(options), ['start', 'hsk 2', 'hsk 3', 'hsk 4', 'hsk 5', 'tbcl 3']);
    assert.equal(await page.evaluate(`document.getElementById('grammar-from-select').value`), 'tbcl 3');
    assert.equal(await savedStart(), 'tbcl 3');
    assert.equal((await stored(page, 'settings')).find((setting) => setting.key === 'grammarLevels').value, 'hsk');
    await click('#grammar-levels [value="tbcl"]');
    await waitUntil(page, `${chosen} === 'tbcl'`, "Taiwan's levels");
    const pick = (value) => page.evaluate(`(() => { const select = document.getElementById('grammar-from-select'); select.value = '${value}'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await pick('start');
    await waitUntil(page, level('TBCL 1'), 'a page of TBCL 1');
    await page.evaluate(`document.getElementById('settings-panel').close()`);
    await click('#card-face .pattern-start');
    await waitUntil(page, `document.activeElement.id === 'grammar-from-select'`, 'the setting');
    await pick('tbcl 2');
    await waitUntil(page, level('TBCL 2'), 'a page of TBCL 2');
    await page.evaluate(`document.getElementById('settings-panel').close()`);
    assert.equal(await savedStart(), 'tbcl 2');
    assert.equal((await patternWords()).length, 0, 'the pages left were not saved');
    // Grammar off: nothing to begin.
    await openSettings(page, 'settings-studying');
    await tap(page, 'grammar-checkbox');
    await waitUntil(page, `document.getElementById('grammar-from').hidden`, 'the level put away');
    await tap(page, 'grammar-checkbox');
    await page.evaluate(`document.getElementById('settings-panel').close()`);
  });

  it('begins at the level chosen however the pop-up is closed, also when grammar is asked for', async () => {
    await learnTocfl();
    await page.evaluate(`new Promise((resolve) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onsuccess = () => {
        const saving = request.result.transaction(['settings'], 'readwrite');
        saving.objectStore('settings').put({ key: 'grammarFrom', value: 'start' });
        saving.objectStore('settings').put({ key: 'newWordsPerDay', value: 3 });
        saving.oncomplete = () => { request.result.close(); resolve(); };
      };
    })`);
    await reloadApp(page);
    await page.evaluate(`document.getElementById('learn-tab').click()`);
    await waitUntil(page, `document.getElementById('grammar-intro-dialog').open`, 'the pop-up');
    await page.evaluate(`document.querySelector('#grammar-intro-levels input[value="start"]').click()`);
    await page.evaluate(`document.getElementById('grammar-intro-dialog').close()`);
    assert.equal(await savedStart(), 'start');
    // Closed without its button, the level chosen counts too.
    await page.evaluate(`new Promise((resolve) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onsuccess = () => {
        const saving = request.result.transaction(['settings'], 'readwrite');
        saving.objectStore('settings').delete('grammarIntroduced');
        saving.oncomplete = () => { request.result.close(); resolve(); };
      };
    })`);
    await reloadApp(page);
    await page.evaluate(`document.getElementById('learn-tab').click()`);
    await waitUntil(page, `document.getElementById('grammar-intro-dialog').open`, 'the pop-up again');
    await page.evaluate(`document.getElementById('grammar-intro-dialog').close()`);
    for (let tries = 0; tries < 50 && (await savedStart()) !== 'tbcl 3'; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(await savedStart(), 'tbcl 3');
    // Chosen in the deck chooser, grammar goes by it as well.
    await tap(page, 'deck-tag');
    await click('#deck-choice-list input[value="#grammar"]');
    await waitUntil(page, level('TBCL 3'), 'a page of TBCL 3');
  });
});
