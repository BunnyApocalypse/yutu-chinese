// A recording replaced in a new version of the recordings
// (index.json's `replaced`, scripts/copy-audio.js) is fetched again on a
// device that kept the old one; other kept recordings are left alone
// (refreshReplaced in src/speech.js).
//
// Run with: npm run test:browser -- tests/browser/recordingsRefresh.browser.js

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, waitUntil } from './harness.js';

describe('recordings replaced in a new version', () => {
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

  it('fetches replaced recordings kept on the device again, and only those', async () => {
    // An old copy of tuo4 (re-recorded), of the word 读 (read again) and of ma1
    // (not replaced), kept as if
    // played under version 5.
    await page.evaluate(`(async () => {
      const cache = await caches.open('offline-audio');
      await cache.put(new URL('audio/s/tuo4.mp3', location.href).href, new Response('old tuo4'));
      await cache.put(new URL('audio/r/8bfb_du2.mp3', location.href).href, new Response('old 读'));
      await cache.put(new URL('audio/s/ma1.mp3', location.href).href, new Response('old ma1'));
      for (const key of Object.keys(localStorage)) if (key.startsWith('audio-version')) localStorage.removeItem(key);
      localStorage.setItem('audio-version', '5');
    })()`);
    await reloadApp(page);
    // Speaking reads the list of recordings, which starts the refresh.
    await page.evaluate(`import('/src/speech.js').then((m) => m.speak({ simplified: '我', traditional: '我', pinyin: 'wo3' }, 'wo3', 'mainland', 0))`);
    const index = JSON.parse(await page.evaluate(`fetch('audio/index.json').then((r) => r.text())`));
    await waitUntil(page, `localStorage.getItem('audio-version') === '${index.version}'`, 'the new version noted');
    const kept = (name) => page.evaluate(`caches.open('offline-audio')
      .then((cache) => cache.match(new URL('audio/${name}.mp3', location.href).href))
      .then((response) => response ? response.text() : 'missing')`);
    const tuo4 = await kept('s/tuo4');
    assert.notEqual(tuo4, 'old tuo4');
    assert.ok(tuo4.length > 1000, 'the new recording is kept');
    assert.ok((await kept('r/8bfb_du2')).length > 1000, 'the word read again is kept');
    assert.equal(await kept('s/ma1'), 'old ma1');
  });
});
