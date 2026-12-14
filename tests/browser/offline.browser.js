// Working offline, in a real browser: the built app is opened once, saves
// itself and its data on the device, and then works with the server gone.
//
// Run with: npm run test:browser
// This file builds the app first (`npm run build`), which takes a few seconds.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  startBuiltApp,
  startBrowsers,
  startWriting,
  writingArea,
  drawStroke,
  loadStrokeData,
  reloadApp,
  tap,
  type,
  textOf,
  waitUntil,
  addTestWords,
  openDeckPage,
  openSettings,
  waitForReload,
  openLearn,
} from './harness.js';

// One browser, and the steps in order: each builds on the one before.
describe('offline use', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  // Writes the first stroke of a character in Free practice and returns the status line.
  async function writeFirstStroke(char) {
    await tap(page, 'practice-button');
    await startWriting(page, char);
    const area = await writingArea(page);
    return drawStroke(page, area, loadStrokeData(char).medians[0]);
  }

  before(async () => {
    app = await startBuiltApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    await addTestWords(page);
  });

  after(async () => {
    // One of the tests changes the built service worker; put it back.
    fs.writeFileSync('dist/sw.js', fs.readFileSync('dist/sw.js', 'utf8').replace('-next"', '"'));
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  // Waits until the stroke data and dictionary are unpacked into the cache
  // (saveOfflineData). That keeps the page busy for seconds after it starts,
  // so a tap is answered late: with the computer busy in a full run, five
  // taps on the version line took longer than waitUntil waits.
  async function waitForOfflineData() {
    // Unpacking about 10,600 files takes a while, so this waits longer than waitUntil does.
    let status = '';
    for (let attempt = 0; attempt < 600 && !/saved too/.test(status); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      status = await page.evaluate(`document.getElementById('offline-status').textContent`);
    }
    return status;
  }

  it('runs from a folder below the top of the site', async () => {
    assert.match(await writeFirstStroke('學'), /^2\/16 /);
  });

  // Here, since this is the one place the app is built without a channel, as
  // the stable copy is (the dev server always shows the group).
  it('shows "For testing" after five taps on the version line, and hides it again', { timeout: 300000 }, async () => {
    await waitForOfflineData();
    const navHidden = `document.querySelector('#settings-nav [data-group="settings-testing"]').hidden`;
    await openSettings(page, 'settings-help');
    assert.equal(await page.evaluate(navHidden), true);
    const tapVersion = (times) => page.evaluate(`for (let i = 0; i < ${times}; i++) document.getElementById('app-version').click()`);
    await tapVersion(4);
    assert.equal(await page.evaluate(navHidden), true);
    await tapVersion(1);
    await waitUntil(page, `!${navHidden}`, 'the group For testing');
    assert.match(await textOf(page, 'app-version'), /now shown on this device/);
    // Remembered for the device.
    await reloadApp(page);
    assert.equal(await page.evaluate(navHidden), false);
    await openSettings(page, 'settings-testing');
    await tap(page, 'record-raw-input-checkbox');
    await waitUntil(page, `document.getElementById('record-raw-input-checkbox').checked`);
    // "Hide these settings" switches it all off and starts the app again.
    await page.evaluate('window.loadedBefore = true');
    await page.evaluate(`setTimeout(() => document.getElementById('tester-settings-hide').click())`);
    // Started once startUp() is done (main loses "starting"): the version
    // line is filled long before the taps on it are listened for.
    await waitForReload(page, `document.readyState === 'complete' && !document.querySelector('main').classList.contains('starting')`);
    assert.equal(await page.evaluate(navHidden), true);
    await waitForOfflineData();
    await openSettings(page, 'settings-help');
    await tapVersion(5);
    await waitUntil(page, `!${navHidden}`, 'the group For testing again');
    assert.equal(await page.evaluate(`document.getElementById('record-raw-input-checkbox').checked`), false);
    // Hidden once more for the tests after this one.
    await page.evaluate(`setTimeout(() => document.getElementById('tester-settings-hide').click())`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await reloadApp(page);
  });

  it('saves the app, the stroke data and the dictionary on the device', { timeout: 180000 }, async () => {
    const status = await waitForOfflineData();
    assert.match(status, /The app is saved on this device\./);
    assert.match(status, /Stroke data and dictionary are saved too\./);
    // The update button is for a later version, not for the first one.
    assert.equal(await page.evaluate(`document.getElementById('update-button').hidden`), true);
  });

  it('keeps the recordings out of that, and saves them all when asked', { timeout: 180000 }, async () => {
    const saved = (file) =>
      page.evaluate(`caches.open('offline-audio').then((cache) => cache.match(new URL('${file}', location.href).href)).then((found) => Boolean(found))`);
    await waitUntil(page, `document.getElementById('offline-status').textContent.includes('Recordings of words are kept once played.')`, 'the line about recordings');
    assert.equal(await saved('audio/w/5b66-4e60.mp3'), false);
    // Except those of "Basics of Chinese", which are among the app's own files.
    const inAppFiles = (file) =>
      page.evaluate(`caches.keys().then(async (names) => {
        const app = await caches.open(names.find((name) => name.startsWith('app-')));
        return Boolean(await app.match(new URL('${file}', location.href).href));
      })`);
    assert.equal(await inAppFiles('audio/s/ma2.mp3'), true);
    assert.equal(await inAppFiles('audio/w/5b66-4e60.mp3'), false);
    // The button is shown only once the app listens for its tap, a moment
    // after the line above. A tap before that did nothing, which made this
    // test (and the last one, which expects the recordings asked for) fail
    // now and then in a full run, with the computer busy.
    await waitUntil(page, `!document.getElementById('save-audio-button').hidden`, 'the button for the recordings');
    await tap(page, 'save-audio-button');
    let status = '';
    for (let attempt = 0; attempt < 600 && !/All recordings are saved too/.test(status); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      status = await page.evaluate(`document.getElementById('offline-status').textContent`);
    }
    assert.match(status, /All recordings are saved too\./);
    // A word's recording and a syllable's are there, as sound.
    assert.equal(await saved('audio/w/5b66-4e60.mp3'), true);
    assert.equal(await saved('audio/s/ma1.mp3'), true);
    assert.equal(
      await page.evaluate(`caches.match(new URL('audio/s/ma1.mp3', location.href).href).then((found) => found.headers.get('Content-Type'))`),
      'audio/mpeg',
    );
  });

  it('deletes what was saved under the old folder, /hanzi-trainer/, and keeps its own', async () => {
    const old = JSON.stringify(`${new URL(app.url).origin}/hanzi-trainer/char-data/5b78.json`);
    const dataCache = `caches.open('offline-data')`;
    await page.evaluate(`${dataCache}.then((cache) => cache.put(${old}, new Response('{}')))`);
    await page.evaluate(`localStorage.removeItem('old-folder-forgotten')`);
    await reloadApp(page);
    // It looks through every one of the 1,000 and more files saved: 1.5 to
    // 4 seconds alone, longer in a full run (2026-10-19), so it gets 20.
    await waitUntil(page, `localStorage.getItem('old-folder-forgotten') === 'yes'`, 'the clean-up', 20000);
    assert.equal(await page.evaluate(`${dataCache}.then((cache) => cache.match(${old})).then((found) => found === undefined)`), true);
    assert.ok(await page.evaluate(`${dataCache}.then((cache) => cache.keys()).then((keys) => keys.length)`) > 1000);
  });

  it('clears out what an earlier version saved only when the list of files changes', { timeout: 120000 }, async () => {
    // "saved too" shows once the last pack is in, before the clearing out;
    // the recordings (asked for above) are saved only after it, so the end
    // of their saving is the end of it.
    const waitForAllSaved = () =>
      waitUntil(page, `document.getElementById('offline-status').textContent.includes('All recordings are saved too')`, 'the recordings saved', 60000);
    const here = (file) => JSON.stringify(new URL(file, app.url).href);
    const dataCache = `caches.open('offline-data')`;
    const has = (file) => page.evaluate(`${dataCache}.then((cache) => cache.match(${here(file)})).then((found) => Boolean(found))`);
    // As an earlier version would have left them: a replaced pack's mark and
    // an older dictionary.
    const stale = ['offline/done/offline/pack-00.000000000000.json', 'assets/dictionary-older.tsv'];
    for (const file of stale) {
      await page.evaluate(`${dataCache}.then((cache) => cache.put(${here(file)}, new Response('old')))`);
    }
    // The same list as when the store was last cleared out: nothing is
    // looked through (speed fix 4, 2026-12-03).
    await reloadApp(page);
    await waitForAllSaved();
    for (const file of stale) {
      assert.equal(await has(file), true, file);
    }
    // After an update the list is another one.
    await page.evaluate(`${dataCache}.then((cache) => cache.put(${here('offline/tidied.json')}, new Response('{}')))`);
    await reloadApp(page);
    await waitForAllSaved();
    for (const file of stale) {
      assert.equal(await has(file), false, file);
    }
    const tidiedFor = await page.evaluate(`${dataCache}.then((cache) => cache.match(${here('offline/tidied.json')})).then((found) => found.json())`);
    assert.ok(tidiedFor.packs.length > 0 && tidiedFor.files.length > 0);
    // What is still listed stays.
    assert.equal(await has(`offline/done/${tidiedFor.packs[0]}`), true);
    assert.equal(await has(tidiedFor.files[0]), true);
  });

  it('offers a new version of the app and switches to it when asked', { timeout: 60000 }, async () => {
    const appCaches = () =>
      page.evaluate(`caches.keys().then((names) => names.filter((name) => name.startsWith('app-')).join(','))`);
    const before = await appCaches();
    // A new version, as far as the browser can tell: the service worker's file has changed.
    const worker = fs.readFileSync('dist/sw.js', 'utf8');
    fs.writeFileSync('dist/sw.js', worker.replace(/const VERSION = "(\w+)"/, 'const VERSION = "$1-next"'));
    // The browser looks for a new version when the app is opened; update() makes it look now.
    await page.evaluate(`navigator.serviceWorker.getRegistration().then((registration) => registration.update())`);
    await waitUntil(page, `!document.getElementById('update-button').hidden`, 'the update button');
    // Until it is tapped, the old version stays in charge.
    assert.equal(await appCaches().then((names) => names.includes(before)), true);

    await page.evaluate('window.loadedBefore = true');
    await tap(page, 'update-button');
    await waitForReload(page);
    assert.equal(await appCaches(), `${before}-next`);
    assert.equal(await page.evaluate(`document.getElementById('update-button').hidden`), true);
  });

  it('starts and works with the server gone', { timeout: 60000 }, async () => {
    await app.close();
    await reloadApp(page);
    // A character of the Taiwan set, and one that is only in the big set.
    assert.match(await writeFirstStroke('學'), /^2\/16 /);
    assert.match(await writeFirstStroke('学'), /^2\/8 /);
    // The dictionary is there too.
    await openDeckPage(page);
    await type(page, 'add-traditional', '圖書館');
    await waitUntil(page, `document.querySelector('#add-suggestions button') !== null`, 'a dictionary entry');
    assert.match(await textOf(page, '#add-suggestions button'), /library/);
    // Tone cards need the tone table, which is part of the app's own files.
    await tap(page, 'practice-button');
    await type(page, 'word-input', '星期');
    await page.evaluate(`(() => {
      const kind = document.getElementById('practice-type');
      kind.value = 'tone';
      kind.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await waitUntil(page, `document.getElementById('status').textContent.includes('1 of 2')`, 'a tone card');
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="1"]').click()`);
    // Right: waiting for a tap, or the next tone (src/toneFlow.js).
    await waitUntil(page, `document.getElementById('status').textContent === 'Right. Tap to continue.'`);
    await page.evaluate(`document.querySelector('#tone-buttons [data-tone="2"]').click()`);
    await waitUntil(page, `document.getElementById('status').textContent === 'All tones right'`, 'the Taiwan tone accepted');
    // And it says how things stand.
    // (Read whether or not Settings is open, where the line is.)
    const offlineStatus = () => page.evaluate(`document.getElementById('offline-status').textContent`);
    assert.match(await offlineStatus(), /saved too/);
    // The recordings were asked for on this device, so they still are.
    // (Looking through everything that is saved takes the app a while first,
    // with "Saving recordings: 92%" on the way.)
    let status = '';
    for (let attempt = 0; attempt < 240 && !/All recordings are saved too/.test(status); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      status = await offlineStatus();
    }
    assert.match(status, /All recordings are saved too\./);
  });
});

// Recordings over a slow connection, with the service worker (the owner,
// 2026-12-14: 鳥 played nothing on its first tap after a new release, on
// mobile data in Firefox on Android, which has no Chinese voice to speak
// instead: its kept copy was taken out to be fetched again, and the new one
// came after the 1.5 s a recording is waited for). Every recording is held
// back 3 s by the test server.
describe('recordings over a slow connection', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  before(async () => {
    app = await startBuiltApp();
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

  // The size of niao3 as kept on the device, or null if it isn't.
  const kept = `caches.open('offline-audio').then((c) => c.match(new URL('audio/s/niao3.mp3', location.href).href))
    .then((r) => r ? r.arrayBuffer().then((b) => b.byteLength) : null)`;
  // Taps the loudspeaker of the card in Learn; how the word was spoken.
  const tapListen = async () => {
    await openLearn(page);
    await waitUntil(page, `!document.getElementById('listen-button').hidden`, 'the loudspeaker', 15000);
    await page.evaluate(`delete document.getElementById('listen-button').dataset.spoken`);
    await tap(page, 'listen-button');
    await waitUntil(page, `document.getElementById('listen-button').dataset.spoken !== undefined`, 'the word spoken', 15000);
    return page.evaluate(`document.getElementById('listen-button').dataset.spoken`);
  };

  it('keeps the old copy of a replaced recording until the new one has come', async () => {
    await openDeckPage(page);
    await type(page, 'add-traditional', '鳥');
    await type(page, 'add-simplified', '鸟');
    await type(page, 'add-pinyin', 'niao3');
    await type(page, 'add-definition', 'bird');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    const newSize = await page.evaluate(`fetch('audio/s/niao3.mp3').then((r) => r.arrayBuffer()).then((b) => b.byteLength)`);
    // An "old" niao3 that plays (ma1's sound), kept under version 5.
    await page.evaluate(`(async () => {
      const old = await (await fetch('audio/s/ma1.mp3')).arrayBuffer();
      const cache = await caches.open('offline-audio');
      await cache.put(new URL('audio/s/niao3.mp3', location.href).href, new Response(old, { headers: { 'Content-Type': 'audio/mpeg' } }));
      for (const key of Object.keys(localStorage)) if (key.startsWith('audio-version')) localStorage.removeItem(key);
      localStorage.setItem('audio-version', '5');
    })()`);
    assert.notEqual(await page.evaluate(kept), newSize);
    app.audioDelayMs = 3000;
    await reloadApp(page);
    // The first word spoken reads the list of recordings, which starts the
    // new one's fetching: the tap plays the old copy, still there.
    assert.equal(await tapListen(), '鳥|niao3 syllables');
    // Watched while the new one is fetched: never missing.
    const seen = new Set();
    const end = Date.now() + 20000;
    while (Date.now() < end && (await page.evaluate(`localStorage.getItem('audio-version')`)) === '5') {
      seen.add(await page.evaluate(kept));
    }
    assert.ok(!seen.has(null), 'niao3 was missing from the device for a while');
    assert.equal(await page.evaluate(kept), newSize);
    app.audioDelayMs = 0;
  });

});
