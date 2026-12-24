// Import backup: combining a backup from another device with what is on this
// one, and replacing what is on this one.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, tap, type, textOf, waitUntil, waitForReload, openDeckPage, ANSWER_YES } from './harness.js';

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

// Hands the app a file with this text as if chosen with "Import backup".
const chooseFile = (page, text) =>
  page.evaluate(`(() => {
    const files = new DataTransfer();
    files.items.add(new File([${JSON.stringify(text)}], 'backup.json', { type: 'application/json' }));
    const input = document.getElementById('import-file');
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
  })()`);
const chooseBackup = (page, backup) => chooseFile(page, JSON.stringify(backup));

// Waits until the app has loaded again by itself and started.
const waitForRestart = (page) => waitForReload(page);

const DAY = 24 * 60 * 60 * 1000;

// A backup from another device: one word, learned and reviewed there once,
// and a deck of its own.
function otherDevice(now) {
  const cat = {
    id: '貓|mao1',
    traditional: '貓',
    simplified: '猫',
    pinyin: 'mao1',
    definition: 'cat',
    order: 0,
    addedAt: now - 3 * DAY,
    learnedAt: now - 2 * DAY,
    decks: ['animals'],
    changedAt: now - 2 * DAY,
  };
  const fsrsState = {
    due: new Date(now + 5 * DAY).toISOString(),
    stability: 3,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: 5,
    learning_steps: 0,
    reps: 1,
    lapses: 0,
    state: 2,
    last_review: new Date(now - 2 * DAY).toISOString(),
  };
  return {
    format: 'hanzi-trainer-backup',
    version: 2,
    exportedAt: new Date(now).toISOString(),
    words: [cat],
    cards: [
      {
        id: '貓|mao1#meaning',
        wordId: cat.id,
        type: 'meaning',
        due: now + 5 * DAY,
        firstReviewedAt: now - 2 * DAY,
        lastReviewedAt: now - 2 * DAY,
        fsrsState,
      },
    ],
    reviews: [
      { id: 'review-from-the-other-device', cardId: '貓|mao1#meaning', wordId: cat.id, type: 'meaning', time: now - 2 * DAY, grade: 3, script: 'traditional' },
    ],
    settings: [
      { key: 'newWordsPerDay', value: 12, changedAt: now + DAY },
      { key: 'welcomeDone', value: false, changedAt: now + DAY },
    ],
    removed: [],
    decks: [{ id: 'animals', name: 'Animals', parentId: null, order: 1, changedAt: now - 3 * DAY }],
  };
}

// One browser, and the steps in order: each builds on the one before.
describe('importing a backup', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;
  let backup;

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    backup = otherDevice(Date.now());
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  it('says what is in the backup and what combining would bring', async () => {
    // A word of this device's own.
    await openDeckPage(page);
    await type(page, 'add-traditional', '愛');
    await type(page, 'add-simplified', '爱');
    await type(page, 'add-pinyin', 'ai4');
    await type(page, 'add-definition', 'to love');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.getElementById('word-count').textContent === '1'`, 'the word');

    await chooseBackup(page, backup);
    // Said at once, under the buttons and on any screen (a pill over the top bar).
    assert.equal(await textOf(page, 'import-pill'), 'Reading the backup…');
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
    assert.equal(await page.evaluate(`document.getElementById('import-pill').hidden`), true);
    assert.match(await textOf(page, 'import-backup-text'), /^In the backup: 1 word, 1 card studied, 1 review/);
    assert.match(await textOf(page, 'import-device-text'), /^On this device now: 1 word, 0 cards studied, 0 reviews, no reviews/);
    assert.equal(
      await textOf(page, 'import-combine-text'),
      'Combining would bring this device: 1 new word, 1 new deck, 1 new review, 1 card with a new schedule, 1 setting changed on the other device.',
    );
    // Cancel changes nothing.
    await tap(page, 'import-cancel-button');
    assert.equal(await page.evaluate(`document.getElementById('import-dialog').open`), false);
    assert.equal((await stored(page, 'words')).length, 1);
  });

  it('says why a file cannot be used, and changes nothing', async () => {
    // Read and checked on a second thread (importWorker.js); said by the page.
    for (const [text, why] of [
      ['{ not json', 'This file is not a backup from this app.'],
      [JSON.stringify({ ...backup, version: 99 }), 'format version 99'],
    ]) {
      await chooseFile(page, text);
      // Chosen just after Cancel closed the panel above: the panel's late
      // "close" event once stopped this file's worker, and nothing came.
      await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the message');
      assert.equal(await textOf(page, 'confirm-question'), 'That file could not be used');
      assert.match(await textOf(page, 'confirm-detail'), new RegExp(`${why}.* Nothing was changed\\.$`));
      await tap(page, 'confirm-yes');
      await waitUntil(page, `!document.getElementById('confirm-dialog').open`, 'the message to close');
    }
    assert.equal(await page.evaluate(`document.getElementById('import-dialog').open`), false);
    assert.equal(await page.evaluate(`document.getElementById('import-button').disabled`), false);
    assert.equal((await stored(page, 'words')).length, 1);
  });

  it('combines the backup with what is on the device', async () => {
    await chooseBackup(page, backup);
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
    // The copy of the device saved first: its name and contents, kept where
    // the reload doesn't wipe them.
    await page.evaluate(`(() => {
      HTMLAnchorElement.prototype.click = function () {
        const link = this;
        fetch(link.href).then((answer) => answer.json()).then((saved) => {
          sessionStorage.setItem('savedFile', JSON.stringify({ name: link.download, words: saved.words.map((word) => word.id) }));
        });
      };
      URL.revokeObjectURL = () => {};
      window.loadedBefore = true;
    })()`);
    await tap(page, 'import-combine-button');
    // While saving, nothing in the panel can be tapped: the ✕ is put away.
    assert.equal(await page.evaluate(`document.querySelector('#import-dialog .dialog-close').hidden`), true);
    await waitForRestart(page);
    const savedFile = JSON.parse(await page.evaluate(`sessionStorage.getItem('savedFile')`));
    assert.match(savedFile.name, /^yutu-chinese-backup-.*-before-combining\.json$/);
    assert.deepEqual(savedFile.words, ['愛|ai4']);

    assert.deepEqual((await stored(page, 'words')).map((word) => word.id).sort(), ['愛|ai4', '貓|mao1']);
    assert.deepEqual((await stored(page, 'cards')).map((card) => card.id), ['貓|mao1#meaning']);
    assert.equal((await stored(page, 'reviews')).length, 1);
    assert.deepEqual((await stored(page, 'decks')).map((deck) => deck.id).sort(), ['animals', 'chinese']);
    const settings = Object.fromEntries((await stored(page, 'settings')).map((setting) => [setting.key, setting.value]));
    assert.equal(settings.newWordsPerDay, 12);
    // The introduction, done on this device, does not come up again.
    assert.equal(settings.welcomeDone, true);
    assert.equal(await page.evaluate(`document.getElementById('welcome').open`), false);

    // The app shows both words, and the other device's deck.
    await tap(page, 'decks-tab');
    await tap(page, 'my-decks-button');
    await waitUntil(page, `document.getElementById('word-count').textContent === '2'`, 'both words');
    assert.match(await textOf(page, 'deck-list'), /Animals/);
  });

  it('has nothing to combine the second time', async () => {
    await chooseBackup(page, backup);
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
    assert.match(await textOf(page, 'import-combine-text'), /^Combining would change nothing/);
    assert.equal(await page.evaluate(`document.getElementById('import-combine-button').disabled`), true);
  });

  // The worker's answer to Combine or Replace is made up: a full disk can't be
  // had on demand. withProgress: failing after part of it was saved.
  const failSaving = (withProgress) =>
    page.evaluate(`(() => {
      window.realPostMessage ??= Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message) {
        if (message.type !== 'combine' && message.type !== 'replace') {
          window.realPostMessage.call(this, message);
          return;
        }
        const say = (data) => this.dispatchEvent(new MessageEvent('message', { data }));
        setTimeout(() => {
          if (${withProgress}) {
            say({ type: 'progress', saved: 1, total: 2 });
          }
          say({ type: 'failed', id: message.id, message: 'The disk is full.' });
        }, 0);
      };
    })()`);

  it('says so when saving fails, and can be tried again', async () => {
    // The panel is open from the step before.
    await failSaving(false);
    await tap(page, 'import-replace-button');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `document.getElementById('confirm-question').textContent === 'The import failed'`, 'the message');
    assert.equal(
      await textOf(page, 'confirm-detail'),
      'Nothing on this device was changed. The reason given: The disk is full.',
    );
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('confirm-dialog').open`, 'the message to close');
    assert.equal(await page.evaluate(`document.getElementById('import-dialog').open`), false);
    assert.equal((await stored(page, 'words')).length, 2);

    // Chosen again, the panel can be used. This time part of it is saved
    // before it fails, and the app starts again.
    await failSaving(true);
    await chooseBackup(page, backup);
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
    assert.equal(await page.evaluate(`document.getElementById('import-replace-button').disabled`), false);
    assert.equal(await page.evaluate(`document.getElementById('import-cancel-button').disabled`), false);
    assert.equal(await page.evaluate(`document.querySelector('#import-dialog .dialog-close').hidden`), false);
    await page.evaluate('window.loadedBefore = true');
    await tap(page, 'import-replace-button');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `document.getElementById('confirm-question').textContent === 'The import failed'`, 'the message');
    assert.match(await textOf(page, 'confirm-detail'), /^Not everything was saved\./);
    await tap(page, 'confirm-yes');
    await waitForRestart(page);

    // Combine fails the same way: told, not left waiting.
    await failSaving(false);
    await chooseBackup(page, { ...backup, words: [...backup.words, { ...backup.words[0], id: '狗|gou3', traditional: '狗', simplified: '狗', pinyin: 'gou3' }] });
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
    await tap(page, 'import-combine-button');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the message');
    assert.equal(await textOf(page, 'confirm-question'), 'The import failed');
    await tap(page, 'confirm-yes');
    await page.evaluate('Worker.prototype.postMessage = window.realPostMessage');

    // For the next step: the panel open, and saving working again.
    await chooseBackup(page, backup);
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
  });

  it('replaces everything when asked to', async () => {
    // The pop-up that asks before everything is replaced: answer OK.
    await page.evaluate(`${ANSWER_YES}; window.loadedBefore = true`);
    await tap(page, 'import-replace-button');
    await waitForRestart(page);
    assert.deepEqual((await stored(page, 'words')).map((word) => word.id), ['貓|mao1']);
    assert.equal((await stored(page, 'settings')).some((setting) => setting.key === 'importUnfinished'), false);
  });

  it('saves a big backup in parts', async () => {
    // More reviews than replaceEverything (db.js) saves in one transaction.
    const reviews = Array.from({ length: 4500 }, (_, i) => ({ ...backup.reviews[0], id: `review-${i}`, time: backup.reviews[0].time - i }));
    await chooseBackup(page, { ...backup, reviews });
    await waitUntil(page, `document.getElementById('import-dialog').open`, 'the import panel');
    await page.evaluate(`${ANSWER_YES}; window.loadedBefore = true`);
    await tap(page, 'import-replace-button');
    await waitForRestart(page);
    assert.equal((await stored(page, 'reviews')).length, 4500);
    assert.equal((await stored(page, 'settings')).some((setting) => setting.key === 'importUnfinished'), false);
  });

  it('says so when the last import did not finish', async () => {
    // As replaceEverything leaves it when the app is closed halfway.
    await page.evaluate(`new Promise((resolve, reject) => {
      const request = indexedDB.open('hanzi-trainer');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction(['settings'], 'readwrite');
        tx.objectStore('settings').put({ key: 'importUnfinished', value: Date.now() });
        tx.oncomplete = () => {
          request.result.close();
          resolve();
        };
      };
    })`);
    await page.evaluate('window.loadedBefore = true');
    await page.send('Page.reload');
    // The message comes up in the page loaded again.
    await waitForReload(page, `document.getElementById('confirm-dialog').open`);
    assert.equal(await textOf(page, 'confirm-question'), 'The last import did not finish');
    await tap(page, 'confirm-yes');
    await waitForRestart(page);
  });
});
