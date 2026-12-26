// What the database keeps so that two devices' data can later be combined:
// a database from before is brought up to date, a removed word leaves a
// mark, a changed word carries the time, and a word whose ID was corrected
// remembers the old one.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, tap, type, waitUntil, openDeckPage, ANSWER_YES } from './harness.js';

const rows = (count) => `document.querySelectorAll('#word-list li').length === ${count}`;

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

// Replaces the app's database with one as it was before 2026-10-13: version
// 1, four stores. The settings are carried over, so the introduction stays
// away. The app's own connection lets go when the database is deleted.
const putBackOldDatabase = (page, words, settings) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const removal = indexedDB.deleteDatabase('hanzi-trainer');
    removal.onerror = () => reject(removal.error);
    removal.onsuccess = () => {
      const request = indexedDB.open('hanzi-trainer', 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        database.createObjectStore('words', { keyPath: 'id' });
        database.createObjectStore('cards', { keyPath: 'id' });
        database.createObjectStore('reviews', { keyPath: 'id' });
        database.createObjectStore('settings', { keyPath: 'key' });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction(['words', 'settings'], 'readwrite');
        for (const word of ${JSON.stringify(words)}) {
          tx.objectStore('words').put(word);
        }
        for (const setting of ${JSON.stringify(settings)}) {
          tx.objectStore('settings').put(setting);
        }
        tx.oncomplete = () => {
          request.result.close();
          resolve(true);
        };
      };
    };
  })`);

// Puts records into stores of the app's database, through a connection of
// the test's own. records: { storeName: [record, ...] }
const putRecords = (page, records) =>
  page.evaluate(`new Promise((resolve, reject) => {
    const records = ${JSON.stringify(records)};
    const request = indexedDB.open('hanzi-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction(Object.keys(records), 'readwrite');
      for (const [storeName, list] of Object.entries(records)) {
        for (const record of list) {
          tx.objectStore(storeName).put(record);
        }
      }
      tx.oncomplete = () => {
        request.result.close();
        resolve(true);
      };
      tx.onerror = () => reject(tx.error);
    };
  })`);

// One browser, and the steps in order: each builds on the one before.
describe('the database', { concurrency: false }, () => {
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

  it('brings a database from before up to date, keeping what was in it', async () => {
    const oldWord = {
      id: '愛|ai4',
      traditional: '愛',
      simplified: '爱',
      pinyin: 'ai4',
      definition: 'to love',
      order: 0,
      addedAt: 1,
      lists: ['hsk-3.0/1', 'hsk-2.0/1'],
    };
    await putBackOldDatabase(page, [oldWord], await stored(page, 'settings'));
    await reloadApp(page);
    await tap(page, 'decks-tab');
    await waitUntil(page, `document.getElementById('word-count').textContent === '1'`, 'the word from before');

    // The word is in its lists' decks, and is otherwise as it was: not even
    // marked as changed.
    const { lists, ...rest } = oldWord;
    assert.deepEqual(await stored(page, 'words'), [{ ...rest, decks: lists }]);
    const decks = await stored(page, 'decks');
    assert.deepEqual(decks.map((deck) => deck.id).sort(), ['hsk-2.0/1', 'hsk-3.0/1']);
    assert.deepEqual(decks.find((deck) => deck.id === 'hsk-3.0/1').parentId, null);
    assert.deepEqual(await stored(page, 'removed'), []);
  });

  it('marks a changed word and a changed setting with the time', async () => {
    const before = Date.now();
    await page.evaluate(`document.querySelector('#word-list li button').click(); document.getElementById('word-page-edit').click()`);
    await type(page, 'edit-definition', 'to love; love');
    await page.evaluate(`document.getElementById('word-dialog-form').requestSubmit()`);
    await waitUntil(page, `document.querySelector('#word-list li').textContent.includes('love; love')`);
    const [word] = await stored(page, 'words');
    assert.ok(word.changedAt >= before);
    // Its decks came through the change.
    assert.deepEqual(word.decks, ['hsk-3.0/1', 'hsk-2.0/1']);
    // The introduction's "done" was saved again when the page was reloaded.
    const settings = await stored(page, 'settings');
    assert.ok(settings.some((setting) => setting.changedAt >= before - 60000));
  });

  it('remembers the ID a word had before its pinyin was corrected', async () => {
    await page.evaluate(`document.querySelector('#word-list li button').click(); document.getElementById('word-page-edit').click()`);
    await type(page, 'edit-pinyin', 'ai3');
    await page.evaluate(`document.getElementById('word-dialog-form').requestSubmit()`);
    await waitUntil(page, `document.querySelector('#word-list li').textContent.includes('ǎi')`, 'the new reading');
    let [word] = await stored(page, 'words');
    assert.equal(word.id, '愛|ai3');
    assert.deepEqual(word.formerIds, ['愛|ai4']);

    // A change that keeps the ID keeps the former ones too.
    await page.evaluate(`document.querySelector('#word-list li button').click(); document.getElementById('word-page-edit').click()`);
    await type(page, 'edit-definition', 'to love');
    await page.evaluate(`document.getElementById('word-dialog-form').requestSubmit()`);
    await waitUntil(page, `!document.querySelector('#word-list li').textContent.includes('love; love')`);
    [word] = await stored(page, 'words');
    assert.deepEqual(word.formerIds, ['愛|ai4']);
  });

  it('leaves a mark when a word is removed, which stays when the word is added again', async () => {
    const before = Date.now();
    // The pop-up that asks before a word is removed: answer OK.
    await page.evaluate(ANSWER_YES);
    await page.evaluate(`document.querySelector('#word-list li button').click(); document.getElementById('word-page-edit').click()`);
    await tap(page, 'remove-word-button');
    await waitUntil(page, rows(0));
    const removed = await stored(page, 'removed');
    // Also under the ID it had before, which another device may still know
    // it by.
    assert.deepEqual(removed.map((mark) => mark.id).sort(), ['愛|ai3', '愛|ai4']);
    assert.ok(removed[0].removedAt >= before);

    // Words are added on a deck's page.
    await openDeckPage(page);
    await type(page, 'add-traditional', '愛');
    await type(page, 'add-simplified', '爱');
    await type(page, 'add-pinyin', 'ai3');
    await type(page, 'add-definition', 'to love');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, rows(1));
    // The mark stays, so that reviews from before the removal do not count
    // for the new word; the word is there because it was saved later.
    assert.deepEqual(await stored(page, 'removed'), removed);
    const [word] = await stored(page, 'words');
    assert.ok(word.changedAt >= removed[0].removedAt);
  });

  it("gives a list's word the reading the list has since put right, with its cards and reviews", async () => {
    // As added from HSK 3.0 level 5 before 2026-10-14, with the meaning the
    // app proposed from the wrong entry, and studied once.
    const oldId = '說法|shuo1fa3';
    await putRecords(page, {
      words: [{ id: oldId, traditional: '說法', simplified: '说法', pinyin: 'shuo1fa3', definition: 'to expound Buddhist teachings', decks: ['hsk-3.0/5'], order: 5, addedAt: 1, learnedAt: 2 }],
      cards: [{ id: `${oldId}#meaning`, wordId: oldId, type: 'meaning', due: 3, firstReviewedAt: 2, lastReviewedAt: 2, fsrsState: null }],
      reviews: [{ id: 'review-of-shuofa', cardId: `${oldId}#meaning`, wordId: oldId, type: 'meaning', time: 2, grade: 3 }],
    });
    await reloadApp(page);
    const word = (await stored(page, 'words')).find((entry) => entry.simplified === '说法');
    assert.equal(word.id, '說法|shuo1fa5');
    assert.deepEqual(word.formerIds, [oldId]);
    assert.match(word.definition, /^way of speaking/);
    assert.deepEqual(word.decks, ['hsk-3.0/5']);
    assert.equal(word.learnedAt, 2);
    const cards = (await stored(page, 'cards')).filter((card) => card.id.startsWith('說法'));
    assert.deepEqual(cards.map((card) => [card.id, card.wordId]), [['說法|shuo1fa5#meaning', '說法|shuo1fa5']]);
    const review = (await stored(page, 'reviews')).find((entry) => entry.id === 'review-of-shuofa');
    assert.equal(review.wordId, '說法|shuo1fa5');
    assert.equal(review.cardId, '說法|shuo1fa5#meaning');
  });

  it("gives a list's word the traditional form the list has since put right, with its cards and reviews", async () => {
    // As added from HSK 2.0 level 5 before 2026-11-11, and studied once.
    const oldId = '咨詢|zi1xun2';
    await putRecords(page, {
      words: [{ id: oldId, traditional: '咨詢', simplified: '咨询', pinyin: 'zi1xun2', definition: 'consultation; to consult; to inquire', decks: ['hsk-2.0/5'], order: 7, addedAt: 1, learnedAt: 2 }],
      cards: [{ id: `${oldId}#meaning`, wordId: oldId, type: 'meaning', due: 3, firstReviewedAt: 2, lastReviewedAt: 2, fsrsState: null }],
      reviews: [{ id: 'review-of-zixun', cardId: `${oldId}#meaning`, wordId: oldId, type: 'meaning', time: 2, grade: 3 }],
    });
    await reloadApp(page);
    const word = (await stored(page, 'words')).find((entry) => entry.simplified === '咨询');
    assert.equal(word.id, '諮詢|zi1xun2');
    assert.equal(word.traditional, '諮詢');
    assert.deepEqual(word.formerIds, [oldId]);
    assert.equal(word.learnedAt, 2);
    const review = (await stored(page, 'reviews')).find((entry) => entry.id === 'review-of-zixun');
    assert.equal(review.wordId, '諮詢|zi1xun2');
    assert.equal(review.cardId, '諮詢|zi1xun2#meaning');
  });

  it('removes the second spelling of a word the list had twice if it was never studied, and keeps one studied', async () => {
    // As added from HSK 3.0 level 1 before 2026-11-11: 那裡 and 那裏, 哪裡
    // and 哪裏. 哪裏 was studied once.
    const level = ['hsk-3.0/1/04'];
    const listWord = (traditional, simplified, pinyin, more = {}) => ({
      id: `${traditional}|${pinyin}`, traditional, simplified, pinyin, definition: 'there', decks: level, order: 9, addedAt: 1, ...more,
    });
    await putRecords(page, {
      words: [
        listWord('那裡', '那里', 'na4li5'),
        listWord('那裏', '那里', 'na4li5'),
        listWord('哪裡', '哪里', 'na3li3'),
        listWord('哪裏', '哪里', 'na3li3', { learnedAt: 2 }),
      ],
      cards: [{ id: '哪裏|na3li3#meaning', wordId: '哪裏|na3li3', type: 'meaning', due: 3, firstReviewedAt: 2, lastReviewedAt: 2, fsrsState: null }],
      reviews: [{ id: 'review-of-nali', cardId: '哪裏|na3li3#meaning', wordId: '哪裏|na3li3', type: 'meaning', time: 2, grade: 3 }],
    });
    await reloadApp(page);
    const ids = (await stored(page, 'words')).map((word) => word.id);
    assert.ok(ids.includes('那裡|na4li5'));
    assert.ok(!ids.includes('那裏|na4li5'));
    assert.ok((await stored(page, 'removed')).some((mark) => mark.id === '那裏|na4li5'));
    assert.ok(ids.includes('哪裡|na3li3'));
    assert.ok(ids.includes('哪裏|na3li3'));
  });

  it("takes a level out of its list's deck, which goes", async () => {
    // As made before 2026-10-14: TOCFL's deck with its level inside.
    await putRecords(page, {
      decks: [
        { id: 'tocfl', name: 'TOCFL', parentId: null, order: 2 },
        { id: 'tocfl/1', name: 'Level 1', parentId: 'tocfl', order: 2 },
      ],
      words: [{ id: '早|zao3', traditional: '早', simplified: '早', pinyin: 'zao3', definition: 'early', decks: ['tocfl/1'], order: 6, addedAt: 1 }],
    });
    await reloadApp(page);
    const decks = await stored(page, 'decks');
    assert.equal(decks.some((deck) => deck.id === 'tocfl'), false);
    const level = decks.find((deck) => deck.id === 'tocfl/1');
    assert.equal(level.parentId, null);
    assert.equal(level.name, 'TOCFL 1');
    assert.ok((await stored(page, 'removed')).some((mark) => mark.id === 'tocfl' && mark.kind === 'deck'));
  });
});
