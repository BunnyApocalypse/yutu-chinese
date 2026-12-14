// A word's example sentence added by itself when the word is learned (the
// setting addExampleSentences, on by default since 2026-12-14; the owner,
// 2026-11-04), and the pop-up explaining the first one (main.js,
// explainExampleSentence; the owner, 2026-12-14). The harness switches the
// setting off at start, as for every browser test.
//
// Run with: npm run test:browser -- tests/browser/exampleSentences.browser.js

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, reloadApp, tap, waitUntil, openLearn } from './harness.js';

// Words of HSK 3.0 level 1 with an example sentence in their notes.
const WORDS = [
  ['我們', '我们', 'wo3men5', 'we', '我們是同學。|sentence'],
  ['朋友', '朋友', 'peng2you5', 'friend', '她是我的好朋友。|sentence'],
  ['老師', '老师', 'lao3shi1', 'teacher', '老師好！|sentence'],
  ['學生', '学生', 'xue2sheng5', 'student', '我們班有二十個學生。|sentence'],
  ['學校', '学校', 'xue2xiao4', 'school', '我的學校很大。|sentence'],
];

describe('example sentences added by themselves', { concurrency: false }, () => {
  let app;
  let browsers;
  let page;

  // Runs JavaScript in the page with `stores`: the database's stores, by
  // name, open for writing; resolves with `result`.
  const inDatabase = (body) =>
    page.evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open('hanzi-trainer');
      opening.onsuccess = () => {
        const tx = opening.result.transaction(['words', 'settings'], 'readwrite');
        const stores = { words: tx.objectStore('words'), settings: tx.objectStore('settings') };
        const result = {};
        ${body}
        tx.oncomplete = () => {
          opening.result.close();
          resolve(result);
        };
        tx.onerror = () => reject(tx.error);
      };
      opening.onerror = () => reject(opening.error);
    })`);

  const sentenceIds = async () =>
    (
      await inDatabase(`stores.words.getAll().onsuccess = (event) => {
        result.ids = event.target.result.filter((word) => word.kind === 'sentence').map((word) => word.id);
      };`)
    ).ids.sort();

  // Learns the next word in Learn: only meaning cards are on, so its lesson
  // is a look at it, and "Next step" (or "Done") ends it.
  async function learnOne(traditional) {
    await waitUntil(page, `document.getElementById('card-face').textContent.startsWith('${traditional}')`, traditional);
    await waitUntil(page, `!document.getElementById('lesson-next-button').hidden`, 'Next step');
    await tap(page, 'lesson-next-button');
    await waitUntil(
      page,
      `!document.getElementById('card-face').textContent.startsWith('${traditional}') || !document.getElementById('done-panel')?.hidden`,
      `${traditional} learned`,
    );
  }

  before(async () => {
    app = await startApp();
    browsers = await startBrowsers(app.url, 1);
    await browsers.use(async (thePage) => {
      page = thePage;
    });
    await inDatabase(`
      ${JSON.stringify(WORDS)}.forEach(([traditional, simplified, pinyin, definition], order) => {
        stores.words.put({ id: traditional + '|' + pinyin, traditional, simplified, pinyin, definition, order, addedAt: 1, decks: ['chinese'] });
      });
      stores.settings.put({ key: 'enabledTypes', value: ['meaning'] });
    `);
    await reloadApp(page);
  });

  after(async () => {
    const errors = browsers?.errors() ?? [];
    browsers?.close();
    await app?.close();
    assert.deepEqual(errors, [], 'the page threw errors');
  });

  // The pop-up explaining a sentence added (confirm.js's panel).
  const explained = `document.getElementById('confirm-dialog').open`;

  // Waits until the sentence with this ID is saved.
  async function waitForSentence(id) {
    let ids = [];
    for (let tries = 0; tries < 50 && !ids.includes(id); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      ids = await sentenceIds();
    }
    assert.ok(ids.includes(id), `${id} added`);
  }

  // The setting as saved (undefined: never changed, so the default).
  const savedSetting = async () =>
    (
      await inDatabase(`stores.settings.get('addExampleSentences').onsuccess = (event) => {
        result.setting = event.target.result?.value;
      };`)
    ).setting;

  it('adds nothing while the setting is off', async () => {
    await openLearn(page);
    await learnOne('我們');
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.deepEqual(await sentenceIds(), []);
  });

  it('is on by default, for a device that never changed it', async () => {
    await inDatabase(`stores.settings.delete('addExampleSentences');`);
    await reloadApp(page);
    assert.equal(await page.evaluate(`document.getElementById('example-sentences-checkbox').checked`), true);
  });

  it('adds the example sentence of a word learned, in its deck, the word as the gap, and explains the first, even with tips off', async () => {
    assert.equal(await page.evaluate(`document.getElementById('tips-checkbox').checked`), false);
    await openLearn(page);
    await learnOne('朋友');
    await waitForSentence('她是我的好朋友。|sentence');
    const { sentence } = await inDatabase(`stores.words.get('她是我的好朋友。|sentence').onsuccess = (event) => {
      result.sentence = event.target.result;
    };`);
    assert.deepEqual(sentence.cloze, { traditional: '朋友', simplified: '朋友' });
    assert.deepEqual(sentence.decks, ['chinese']);
    assert.equal(sentence.definition, 'She is my good friend.');

    await waitUntil(page, explained, 'the pop-up');
    assert.equal(await page.evaluate(`document.getElementById('confirm-question').textContent`), 'An example sentence came with 朋友');
    const detail = await page.evaluate(`document.getElementById('confirm-detail').textContent`);
    assert.match(detail, /“她是我的好朋友。” \(She is my good friend\.\) is now in your deck\./);
    assert.match(detail, /In Review you will read it, and write 朋友 in its gap\./);
    assert.match(detail, /Settings › Chinese, under Sentences/);
    // Its Chinese is marked as Chinese, in the script of the word's cards.
    assert.equal(await page.evaluate(`document.querySelector('#confirm-detail span[lang]')?.lang`), 'zh-Hant-TW');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!${explained}`, 'the pop-up closed');
    assert.notEqual(await savedSetting(), false);
  });

  it('explains only the first', async () => {
    await openLearn(page);
    await learnOne('老師');
    await waitForSentence('老師好！|sentence');
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await page.evaluate(explained), false);
  });

  it('explains nothing to someone who turned the setting on themselves', async () => {
    // Saved as on: ticked by the learner, not given by the default.
    await inDatabase(`
      stores.settings.put({ key: 'tipsSeen', value: [] });
      stores.settings.put({ key: 'addExampleSentences', value: true });
    `);
    await reloadApp(page);
    await openLearn(page);
    await learnOne('學生');
    await waitForSentence('我們班有二十個學生。|sentence');
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await page.evaluate(explained), false);
  });

  it('"Turn off" switches the setting off', async () => {
    // Back to the default, the pop-up not yet seen.
    await inDatabase(`
      stores.settings.put({ key: 'tipsSeen', value: [] });
      stores.settings.delete('addExampleSentences');
    `);
    await reloadApp(page);
    await openLearn(page);
    await learnOne('學校');
    await waitForSentence('我的學校很大。|sentence');
    await waitUntil(page, explained, 'the pop-up');
    await tap(page, 'confirm-no');
    await waitUntil(page, `!${explained}`, 'the pop-up closed');
    let setting;
    for (let tries = 0; tries < 50 && setting !== false; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      setting = await savedSetting();
    }
    assert.equal(setting, false);
  });
});
