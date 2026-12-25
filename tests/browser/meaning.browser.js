// The meaning above a writing card, fitted into its room (src/meaningFit.js;
// the owner, 2026-10-25: too many meanings were cut off): on a phone with
// height to spare a long meaning takes more than one line, the writing area
// stays in the same place whatever the meaning, a meaning still too long
// loses whole meanings from its end, and a tap shows it all.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, waitUntil } from './harness.js';

const DAY = 24 * 60 * 60 * 1000;

const SHORT = ['大', 'da4', 'big'];
const LONG = ['没关系', 'mei2guan1xi5', "it doesn't matter; it's nothing; never mind; think nothing of it; it's my pleasure; you're welcome"];
const LONGEST = [
  '好',
  'hao3',
  'good; appropriate; proper; all right!; (before a verb) easy to; (before a verb) good to; (before an adjective for exclamatory effect) so; (verb complement indicating completion); (of two people) close; on intimate terms; (after a form of address) hello',
];
const WORDS = [SHORT, LONG, LONGEST];
// A sentence whose English took more than its one line on a writing card
// (the owner, 2026-11-12), and whose Chinese, on a phone, wraps.
const SENTENCE = ['我昨天在圖書館看了一本很有意思的書。', '', 'Yesterday I read a very interesting book at the library.'];
const sentenceRecord = ([char, pinyin, definition]) => ({
  id: `${char}|sentence`,
  kind: 'sentence',
  traditional: char,
  simplified: char,
  pinyin,
  definition,
  cloze: { traditional: '圖書館', simplified: '圖書館' },
  order: 0,
  addedAt: 1,
  learnedAt: 1,
});
const idOf = ([char, pinyin]) => (pinyin === '' ? `${char}|sentence` : `${char}|${pinyin}`);

// One browser, and the steps in order.
describe('the meaning above a writing card', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  // Runs JavaScript in the page with `stores`: the database's stores, by name, open for writing.
  const inDatabase = (body) =>
    page.evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        const tx = opening.result.transaction(['words', 'cards', 'settings'], 'readwrite');
        const stores = { words: tx.objectStore('words'), cards: tx.objectStore('cards'), settings: tx.objectStore('settings') };
        ${body}
        tx.oncomplete = () => {
          opening.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    })`);

  // A writing card learned long ago, due in `dueIn` milliseconds.
  const card = (wordId, dueIn, type = 'writing') => {
    const now = Date.now();
    return {
      id: `${wordId}#${type}`,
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

  // Only this word's writing card due, and Review started again with it
  // showing. Returns where the writing area's top is and how many lines the
  // meaning takes.
  async function showCard(word) {
    const id = idOf(word);
    const cards = [...WORDS, SENTENCE].map((other) => card(idOf(other), idOf(other) === id ? -DAY : 30 * DAY));
    await inDatabase(`for (const card of ${JSON.stringify(cards)}) stores.cards.put(card);`);
    await reloadApp(page);
    await waitUntil(
      page,
      `document.getElementById('prompt-meaning').textContent.length > 0 && !document.getElementById('writing-area').hasAttribute('data-busy')`,
      'the card',
    );
    return page.evaluate(`(() => {
      const meaning = document.getElementById('prompt-meaning');
      const text = meaning.querySelector('.prompt-text');
      return {
        sentenceLines: text ? Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight)) : 0,
        top: Math.round(document.getElementById('writing-area').getBoundingClientRect().top),
        lines: Math.round(meaning.clientHeight / parseFloat(getComputedStyle(meaning).lineHeight)),
        shown: [...meaning.querySelectorAll('.sense')].filter((sense) => !sense.hidden).map((sense) => sense.textContent).join(''),
        cut: meaning.querySelector('.cut-after') !== null,
        hasMore: meaning.classList.contains('has-more'),
      };
    })()`);
  }

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    // A phone with height to spare (390 by 844).
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await inDatabase(`
      for (const [char, pinyin, definition] of ${JSON.stringify(WORDS)}) {
        stores.words.put({ id: char + '|' + pinyin, traditional: char, simplified: char, pinyin, definition, order: 0, addedAt: 1, learnedAt: 1 });
      }
      stores.words.put(${JSON.stringify(sentenceRecord(SENTENCE))});
      stores.settings.put({ key: 'enabledTypes', value: ['writing'] });
    `);
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  // A meaning card of SHORT due, everything else later, and Review started
  // again with it showing.
  async function showMeaningCard() {
    const id = idOf(SHORT);
    const writing = [...WORDS, SENTENCE].map((other) => card(idOf(other), 30 * DAY));
    await inDatabase(`
      for (const card of ${JSON.stringify(writing)}) stores.cards.put(card);
      stores.cards.put(${JSON.stringify(card(id, -DAY, 'meaning'))});
    `);
    await reloadApp(page);
    await waitUntil(
      page,
      `!document.getElementById('card-face').hidden && document.getElementById('card-face').textContent.length > 0 && document.getElementById('prompt-meaning').textContent === ''`,
      'a meaning card',
    );
  }

  // docs/pitfalls.md: the card sits at the same height whatever its kind. A
  // meaning card has no meaning above it, so nothing set the room for that
  // line when it was the first card (the number was left at its start-up 0),
  // and its card sat 75px higher on a 390×844 phone.
  it('puts a meaning card where a writing card is, even as the first card', async () => {
    const writingTop = (await showCard(SHORT)).top;
    await showMeaningCard();
    const faceTop = await page.evaluate(`Math.round(document.getElementById('card-face').getBoundingClientRect().top)`);
    assert.equal(faceTop, writingTop);
  });

  it('gives a long meaning more lines, the writing area staying in place', async () => {
    const short = await showCard(SHORT);
    const long = await showCard(LONG);
    assert.equal(short.lines, 1);
    assert.ok(long.lines > 1, `the long meaning should take more than one line, took ${long.lines}`);
    assert.equal(long.cut, false);
    assert.equal(long.hasMore, false);
    assert.equal(long.top, short.top);
  });

  // The part-of-speech label (the owner, 2026-12-25): above the meaning,
  // which stays centered, where there is room; else in front of it.
  const labelPlace = () =>
    page.evaluate(`(() => {
      const meaning = document.getElementById('prompt-meaning');
      const range = document.createRange();
      const parts = [...meaning.querySelectorAll('.pos')].map((part) => part.getBoundingClientRect());
      const box = meaning.getBoundingClientRect();
      const text = document.createTreeWalker(meaning, NodeFilter.SHOW_TEXT).nextNode();
      range.selectNodeContents(text);
      const words = range.getBoundingClientRect();
      const reading = document.getElementById('prompt-pinyin').getBoundingClientRect();
      return {
        above: parts.length > 0 && parts.every((part) => part.bottom <= box.top + 0.5),
        clearOfReading: parts.every((part) => part.top >= reading.bottom - 0.5),
        labelMiddle: (parts[0].left + parts.at(-1).right) / 2,
        textMiddle: (words.left + words.right) / 2,
      };
    })()`);

  it('puts the part of speech above the meaning where there is room, the writing area staying in place', async () => {
    const plain = await showCard(LONG); // no part of speech under this ID
    assert.equal(await page.evaluate(`document.querySelectorAll('#prompt-meaning .pos').length`), 0);
    const sizes = [[390, 844], [820, 1180], [1180, 820]];
    for (const [width, height] of sizes) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      const without = await showCard(LONG);
      const short = await showCard(SHORT);
      const place = await labelPlace();
      const size = `${width}×${height}`;
      assert.ok(place.above, `the label is above the meaning at ${size}`);
      assert.ok(place.clearOfReading, `the label is under the reading's line at ${size}`);
      assert.ok(Math.abs(place.labelMiddle - width / 2) < 1.5 || width > height, `the label is centered at ${size}`);
      assert.ok(Math.abs(place.labelMiddle - place.textMiddle) < 1.5, `label and meaning share a middle at ${size}`);
      assert.equal(short.top, without.top, `the area stays in place at ${size}`);
    }
    // No height to spare: in front of the meaning, as before.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
    const without = await showCard(LONG);
    const short = await showCard(SHORT);
    assert.equal((await labelPlace()).above, false);
    assert.equal(short.top, without.top);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.equal((await showCard(LONG)).top, plain.top);
  });

  it('leaves whole meanings out of one still too long, and shows it all on a tap', async () => {
    const short = await showCard(SHORT);
    const longest = await showCard(LONGEST);
    assert.equal(longest.top, short.top);
    assert.ok(longest.cut);
    assert.ok(longest.hasMore);
    // Cut after a whole meaning: what is shown is the start of the meaning, up to a "; ".
    assert.ok(LONGEST[2].startsWith(longest.shown));
    assert.ok(longest.shown.endsWith('; '));
    await page.evaluate(`document.getElementById('prompt-meaning').click()`);
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the whole meaning');
    assert.equal(await page.evaluate(`document.getElementById('confirm-detail').textContent`), LONGEST[2]);
  });

  it("gives a sentence's English more lines, the writing area staying in place", async () => {
    const short = await showCard(SHORT);
    const sentence = await showCard(SENTENCE);
    assert.equal(sentence.sentenceLines, 2);
    assert.equal(sentence.hasMore, false);
    assert.equal(sentence.top, short.top);
  });

  // The room it now keeps above the card must not push the grades off a short
  // phone (docs/pitfalls.md: 360×640 has no room to spare).
  it('keeps a meaning card and its grades on screen on a 360×640 phone', async () => {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
    try {
      await showMeaningCard();
      await page.evaluate(`document.getElementById('card-face').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))`);
      await waitUntil(page, `!document.getElementById('grade-row').hidden`, 'the grades');
      const { gradesBottom, faceBottom, scrolls } = await page.evaluate(`({
        gradesBottom: Math.round(document.getElementById('grade-row').getBoundingClientRect().bottom),
        faceBottom: Math.round(document.getElementById('card-face').getBoundingClientRect().bottom),
        scrolls: document.documentElement.scrollHeight > innerHeight + 1,
      })`);
      assert.ok(gradesBottom <= 640, `the grades end at ${gradesBottom}, below the 640px screen`);
      assert.ok(faceBottom < gradesBottom, 'the card is above its grades');
      assert.equal(scrolls, false, 'the page scrolls');
    } finally {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 800, deviceScaleFactor: 1, mobile: true });
    }
  });
});
