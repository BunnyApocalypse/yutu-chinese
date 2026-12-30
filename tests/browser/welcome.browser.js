// The introduction shown the first time the app is opened, in a real browser,
// and the one-time removal of the words the app used to start with.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, tap, textOf, isShown, waitUntil, openSettings } from './harness.js';

// Notes which settings are saved together (in one transaction) from now on,
// as lists of their keys in window.savedTogether. The two halves of the
// script choice have to be: a screen drawn between them, or the app closed
// there, would have one without the other.
const watchSettingsSaved = `(() => {
  window.savedTogether = [];
  const lists = new Map();
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (record, ...rest) {
    if (this.name === 'settings') {
      if (!lists.has(this.transaction)) {
        lists.set(this.transaction, []);
        window.savedTogether.push(lists.get(this.transaction));
      }
      lists.get(this.transaction).push(record.key);
    }
    return put.call(this, record, ...rest);
  };
})()`;
const scriptSavedWhole = `(() => {
  const withScript = window.savedTogether.filter((keys) => keys.includes('script') || keys.includes('bothScripts'));
  return withScript.length > 0 && withScript.every((keys) => keys.includes('script') && keys.includes('bothScripts'));
})()`;

const welcomeOpen = `document.getElementById('welcome').open`;

// One browser, and the steps in order: each builds on the one before.
describe('the introduction', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  // The heading of the screen that is showing.
  // (The first heading shown: the last screen has one above it while joined.)
  const heading = () =>
    page.evaluate(`[...document.querySelectorAll('#welcome [data-step]:not([hidden]) h2')].find((h2) => h2.offsetParent).textContent`);
  const click = (selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  // Sync is chosen at first on the last screen, and finishing waits for the
  // code to be ticked as saved (the owner, 2026-11-09); the tests not about
  // sync choose this device only (syncSettings.browser.js has sync).
  const justThisDevice = () => click('input[name="welcome-sync"][value=""]');

  before(async () => {
    app = await startApp();
    // Everywhere else the tests skip the introduction; here it stays.
    browsers = await startBrowsers(app.url, 1, { keepWelcome: true });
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

  it('opens by itself the first time', async () => {
    assert.equal(await page.evaluate(welcomeOpen), true);
    assert.equal(await heading(), 'Welcome to 玉兔中文');
    assert.equal(await textOf(page, 'welcome-progress'), '1 of 4');
    assert.equal(await isShown(page, 'welcome-back'), false);
  });

  it('sets the script, with the pronunciation following it, and a first level', async () => {
    await tap(page, 'welcome-next');
    assert.equal(await heading(), 'Which characters are you learning?');
    // The two scripts and the pronunciations are explained, folded away, with
    // a link to read more about each.
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll('#welcome [data-step]:not([hidden]) a')].map((link) => link.getAttribute('href').split('/wiki/')[1])`),
      ['Simplified_Chinese_characters', 'Traditional_Chinese_characters', 'Taiwanese_Mandarin'],
    );
    assert.equal(await page.evaluate(`[...document.querySelectorAll('#welcome [data-step]:not([hidden]) details')].some((fold) => fold.open)`), false);
    // It starts from the settings as they are: a new device learns simplified
    // and mainland pronunciation only.
    const pronunciation = `document.querySelector('input[name="welcome-pronunciation"]:checked').value`;
    assert.equal(await page.evaluate(`document.querySelector('input[name="welcome-script"]:checked').value`), 'simplified');
    assert.equal(await page.evaluate(pronunciation), 'mainlandOnly');
    assert.equal(await textOf(page, 'welcome-pronunciation-summary'), 'Pronunciation: Mainland China');
    // The pronunciation follows the script...
    await click('input[name="welcome-script"][value="traditional"]');
    assert.equal(await page.evaluate(pronunciation), 'taiwan');
    assert.equal(await textOf(page, 'welcome-pronunciation-summary'), 'Pronunciation: Taiwan');
    await click('input[name="welcome-script"][value="both-traditional"]');
    assert.equal(await page.evaluate(pronunciation), 'mainland');
    // ...until it is chosen by hand.
    await click('input[name="welcome-pronunciation"][value="taiwan"]');
    await click('input[name="welcome-script"][value="traditional"]');
    await click('input[name="welcome-script"][value="simplified"]');
    assert.equal(await page.evaluate(pronunciation), 'taiwan');
    await click('input[name="welcome-script"][value="traditional"]');

    await tap(page, 'welcome-next');
    assert.equal(await heading(), 'Select your starting level');
    // A first level is suggested to suit the script and pronunciation chosen.
    const start = `document.querySelector('input[name="welcome-start"]:checked').value`;
    assert.equal(await page.evaluate(start), 'tocfl|Novice 1');
    // Going back to change the script changes the suggestion...
    await tap(page, 'welcome-back');
    await click('input[name="welcome-script"][value="simplified"]');
    await click('input[name="welcome-pronunciation"][value="mainlandOnly"]');
    await tap(page, 'welcome-next');
    assert.equal(await page.evaluate(start), 'hsk-2025|1');
    await tap(page, 'welcome-back');
    await click('input[name="welcome-script"][value="traditional"]');
    await click('input[name="welcome-pronunciation"][value="taiwan"]');
    await tap(page, 'welcome-next');
    // ...until one is chosen by hand. This run starts with nothing.
    await click('input[name="welcome-start"][value=""]');
    assert.equal(await page.evaluate(start), '');
  });

  it('keeps Back and Next in view on a phone held sideways', async () => {
    await tap(page, 'welcome-back');
    assert.equal(await heading(), 'Which characters are you learning?');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    const nextInView = `document.getElementById('welcome-next').getBoundingClientRect().bottom <= innerHeight`;
    const covering = `document.getElementById('welcome-bar').classList.contains('covering')`;
    await waitUntil(page, covering, 'the line above Back and Next');
    assert.equal(await page.evaluate(nextInView), true);
    // At the bottom nothing is hidden under the bar, so the line goes.
    await page.evaluate(`document.getElementById('welcome').scrollTop = 9999`);
    await waitUntil(page, `!(${covering})`, 'no line at the bottom');
    // Upright, the screen fits: no line.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 800, deviceScaleFactor: 1, mobile: true });
    await waitUntil(page, `!(${covering})`, 'no line upright');
    assert.equal(await page.evaluate(nextInView), true);
    await tap(page, 'welcome-next');
  });

  it('ends with one button that keeps the words, and "Not now"', async () => {
    await tap(page, 'welcome-next');
    assert.equal(await textOf(page, 'welcome-progress'), '4 of 4');
    // Sync chosen at first, its code shown, and finishing waits for it to be
    // ticked as saved; the heading says the words are kept on this device.
    await waitUntil(page, `document.getElementById('welcome-code').textContent !== ''`, 'the sync code');
    assert.equal(await page.evaluate(`document.querySelector('input[name="welcome-sync"]:checked').value`), 'on');
    assert.equal(await heading(), 'Keep your words on this device');
    // Finishing without it brings the box into view, focused, and says so
    // (the owner, 2026-12-29: the button was gray, the box out of sight).
    assert.equal(await isShown(page, 'welcome-code-first'), false);
    await tap(page, 'welcome-next');
    assert.equal(await page.evaluate(welcomeOpen), true);
    assert.equal(await isShown(page, 'welcome-code-first'), true);
    assert.equal(await page.evaluate(`document.activeElement.id`), 'welcome-code-saved');
    assert.equal(
      await page.evaluate(`(() => {
        const box = document.getElementById('welcome-code-box').getBoundingClientRect();
        const dialog = document.getElementById('welcome').getBoundingClientRect();
        return box.top >= dialog.top && box.bottom <= dialog.bottom;
      })()`),
      true,
      'the box in view',
    );
    await click('#welcome-code-saved');
    assert.equal(await isShown(page, 'welcome-code-first'), false);
    await click('#welcome-code-saved');
    await justThisDevice();
    await waitUntil(page, `document.getElementById('welcome-keep-heading').textContent === 'Keep your words safe'`, 'the heading without sync');
    // The test's browser is a Chromium, which keeps only an installed app's
    // data: the button installs where the browser offers it, with "Not now"
    // beside it; otherwise the screen is the steps to install from the
    // browser's menu, and the button just starts, as in Safari.
    await waitUntil(
      page,
      `document.getElementById('welcome-keep-note').textContent !== '' || !document.getElementById('welcome-keep-install-phone').hidden`,
      'the text for this browser',
    );
    const next = await textOf(page, 'welcome-next');
    if (next === 'Install the app and start') {
      assert.match(await textOf(page, 'welcome-keep-note'), /Install the app/);
      assert.equal(await textOf(page, 'welcome-skip'), 'Not now');
    } else {
      assert.equal(next, 'Start in the browser anyway');
      assert.equal(await isShown(page, 'welcome-keep-general'), false);
      assert.match(await textOf(page, 'welcome-keep-install-phone'), /^Install 玉兔中文 as an app/);
      assert.equal(await isShown(page, 'welcome-skip'), false);
    }
    // Three buttons at most.
    assert.ok(await page.evaluate(`[...document.querySelectorAll('#welcome button')].filter((button) => button.offsetParent).length`) <= 3);
  });

  it('ends in the Decks tab with the choices saved', async () => {
    // "Not now" saves the choices; long-term storage and sync are not asked
    // for. It works with "Turn on sync" chosen and the code not ticked as
    // saved, choosing "Just this device for now" (the owner, 2026-11-22).
    await click('input[name="welcome-sync"][value="on"]');
    await page.evaluate(watchSettingsSaved);
    await tap(page, 'welcome-skip');
    assert.equal(await page.evaluate(`document.querySelector('input[name="welcome-sync"]:checked').value`), '');
    await waitUntil(page, `!${welcomeOpen} && document.getElementById('decks-tab').classList.contains('selected')`, 'the Decks tab');
    assert.equal(await page.evaluate(scriptSavedWhole), true, 'the script choice saved in two steps');
    // One box for the word, in traditional, and one for the Taiwan reading.
    assert.equal(await isShown(page, 'add-simplified'), false);
    assert.equal(await isShown(page, 'add-traditional'), true);
    assert.equal(await isShown(page, 'add-pinyin-taiwan'), true);
    await openSettings(page, 'settings-learning');
    assert.equal(await page.evaluate(`document.getElementById('script-select').value`), 'traditional');
    assert.equal(await page.evaluate(`document.getElementById('pronunciation-select').value`), 'taiwan');
    // Settings explains the two settings too, behind their "?" buttons.
    assert.equal(await textOf(page, 'script-hint'), '');
    await page.evaluate(`document.querySelector('[aria-controls="script-hint"]').click()`);
    assert.match(await textOf(page, 'script-hint'), /Simplified characters are used in mainland China/);
    await page.evaluate(`document.querySelector('[aria-controls="pronunciation-hint"]').click()`);
    assert.match(await textOf(page, 'pronunciation-hint'), /read differently in Taiwan/);
    assert.deepEqual(
      await page.evaluate(`[...document.querySelectorAll('#settings-panel [data-card-type]')].filter((box) => box.checked).map((box) => box.dataset.cardType)`),
      // The kinds of card are no longer chosen in the introduction.
      ['meaning', 'pinyin', 'tone', 'writing'],
    );
    assert.equal(await page.evaluate(`navigator.storage.persisted()`), false);
    await tap(page, 'settings-close');
  });

  it('does not come back by itself, but can be asked for', async () => {
    await reloadApp(page);
    assert.equal(await page.evaluate(welcomeOpen), false);
    await tap(page, 'settings-button');
    await tap(page, 'welcome-again-button');
    assert.equal(await page.evaluate(welcomeOpen), true);
    assert.equal(await heading(), 'Welcome to 玉兔中文');
    await tap(page, 'welcome-next');
    assert.equal(await page.evaluate(`document.querySelector('input[name="welcome-script"]:checked').value`), 'traditional');
    // Skipping goes to the last screen, so sync is still offered (the owner,
    // 2026-11-22); Back returns to the screen skipped from.
    await click('input[name="welcome-script"][value="simplified"]');
    await tap(page, 'welcome-skip');
    assert.equal(await page.evaluate(welcomeOpen), true);
    assert.equal(await isShown(page, 'welcome-sync'), true);
    assert.equal(await isShown(page, 'welcome-back'), true);
    await tap(page, 'welcome-back');
    assert.equal(await textOf(page, 'welcome-progress'), '2 of 4');
    await tap(page, 'welcome-skip');
    await justThisDevice();
    // Finishing there changes nothing that was skipped, and adds no level.
    await tap(page, 'welcome-next');
    await waitUntil(page, `!${welcomeOpen}`, 'the introduction closed');
    await tap(page, 'settings-button');
    assert.equal(await page.evaluate(`document.getElementById('script-select').value`), 'traditional');
    await tap(page, 'settings-close');
  });

  it('removes the words the app used to start with, once, and no others', async () => {
    // A device from before: it was given the list, one of whose words has been
    // studied, and has a word of its own.
    const inDatabase = (body) =>
      page.evaluate(`new Promise((resolve, reject) => {
        const opening = indexedDB.open('hanzi-trainer');
        opening.onsuccess = () => {
          const tx = opening.result.transaction(['words', 'cards', 'settings'], 'readwrite');
          const stores = { words: tx.objectStore('words'), cards: tx.objectStore('cards'), settings: tx.objectStore('settings') };
          const result = {};
          ${body}
          tx.oncomplete = () => resolve(JSON.stringify(result));
          tx.onerror = () => reject(tx.error);
        };
      })`).then(JSON.parse);
    await inDatabase(`
      const word = (traditional, pinyin) => ({ id: traditional + '|' + pinyin, traditional, simplified: traditional, pinyin, definition: 'x', order: 0, addedAt: 1 });
      stores.words.put(word('今天', 'jin1tian1'));
      stores.words.put(word('明天', 'ming2tian1'));
      stores.words.put(word('貓頭鷹', 'mao1tou2ying1'));
      stores.cards.put({ id: '今天|jin1tian1#meaning', wordId: '今天|jin1tian1', type: 'meaning', due: 1, firstReviewedAt: 1, fsrsState: {} });
      stores.settings.put({ key: 'builtInListVersion', value: 2 });
    `);
    await reloadApp(page);
    const left = await inDatabase(`
      stores.words.getAllKeys().onsuccess = (event) => { result.words = event.target.result; };
      stores.cards.getAllKeys().onsuccess = (event) => { result.cards = event.target.result; };
    `);
    assert.deepEqual(left, { words: ['貓頭鷹|mao1tou2ying1'], cards: [] });

    // Added again by the owner, such a word stays.
    await inDatabase(`stores.words.put({ id: '今天|jin1tian1', traditional: '今天', simplified: '今天', pinyin: 'jin1tian1', definition: 'today', order: 1, addedAt: 2 });`);
    await reloadApp(page);
    const later = await inDatabase(`stores.words.getAllKeys().onsuccess = (event) => { result.words = event.target.result; };`);
    assert.deepEqual(later.words.sort(), ['今天|jin1tian1', '貓頭鷹|mao1tou2ying1']);
  });

  it('leaves a device from before on both scripts and both pronunciations', async () => {
    // Such a device has settings stored, but may never have had the Script
    // setting touched: what it had then was not written down anywhere.
    await page.evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        const tx = opening.result.transaction(['settings'], 'readwrite');
        tx.objectStore('settings').delete('script');
        tx.objectStore('settings').delete('bothScripts');
        tx.objectStore('settings').delete('pronunciation');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    })`);
    await reloadApp(page);
    await tap(page, 'settings-button');
    assert.equal(await page.evaluate(`document.getElementById('script-select').value`), 'both-traditional');
    assert.equal(await page.evaluate(`document.getElementById('pronunciation-select').value`), 'mainland');
    await tap(page, 'settings-close');
  });

  it('can add a first level, and then ends in Learn', { timeout: 60000 }, async () => {
    await tap(page, 'settings-button');
    await tap(page, 'welcome-again-button');
    // To the screen about words. With words on the device already (from the
    // steps before), nothing is suggested; a level chosen is added when the
    // introduction is finished.
    for (let screen = 0; screen < 2; screen++) {
      await tap(page, 'welcome-next');
    }
    assert.equal(await heading(), 'Select your starting level');
    assert.equal(await page.evaluate(`document.querySelector('input[name="welcome-start"]:checked').value`), '');
    await click('input[name="welcome-start"][value="tocfl|Novice 1"]');
    await tap(page, 'welcome-next');
    await justThisDevice();
    // The main button does what keeps the words: here it installs, or (no
    // install question) starts and quietly notes that they are to be kept,
    // so that the app asks again by itself once installed.
    assert.match(await textOf(page, 'welcome-next'), /^(Install the app and start|Start in the browser anyway)$/);
    await tap(page, 'welcome-next');
    await waitUntil(page, `!${welcomeOpen} && document.getElementById('place-title').textContent === 'Learn'`, 'Learn');
    assert.equal(await page.evaluate(`new Promise((resolve) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        opening.result.transaction('settings').objectStore('settings').get('keepDataWanted').onsuccess = (event) => resolve(event.target.result?.value);
      };
    })`), true);
    const words = await page.evaluate(`new Promise((resolve) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        opening.result.transaction('words').objectStore('words').getAll().onsuccess = (event) => resolve(event.target.result);
      };
    })`);
    assert.ok(words.filter((word) => word.decks.some((deck) => deck.startsWith('tocfl/Novice 1'))).length > 150);
  });

  it('can start with a deck from Anki, ending with its import open', async () => {
    await tap(page, 'settings-button');
    await tap(page, 'welcome-again-button');
    for (let screen = 0; screen < 2; screen++) {
      await tap(page, 'welcome-next');
    }
    await click('input[name="welcome-start"][value="anki"]');
    await tap(page, 'welcome-next');
    await justThisDevice();
    await tap(page, 'welcome-next');
    await waitUntil(page, `!${welcomeOpen} && document.getElementById('anki-dialog').open`, 'the Anki import');
    assert.equal(await page.evaluate(`document.getElementById('place-title').textContent`), 'Decks');
    assert.equal(await isShown(page, 'anki-choose-step'), true);
    await tap(page, 'anki-cancel-button');
  });

  it('can start with words from Skritter, ending with its import open', async () => {
    await tap(page, 'settings-button');
    await tap(page, 'welcome-again-button');
    for (let screen = 0; screen < 2; screen++) {
      await tap(page, 'welcome-next');
    }
    await click('input[name="welcome-start"][value="skritter"]');
    await tap(page, 'welcome-next');
    await justThisDevice();
    await tap(page, 'welcome-next');
    await waitUntil(page, `!${welcomeOpen} && document.getElementById('skritter-dialog').open`, 'the Skritter import');
    assert.equal(await page.evaluate(`document.getElementById('place-title').textContent`), 'Decks');
    assert.equal(await isShown(page, 'skritter-choose-step'), true);
    await tap(page, 'skritter-cancel-button');
  });
});
