// The word page: what a tap on a word in the Decks tab opens. Its note and
// example sentence, the parts of its characters, and the taps that lead
// from one page to the next.
//
// Run with: npm run test:browser

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startApp, startBrowsers, tap, type, textOf, waitUntil, openDeckPage, isShown } from './harness.js';

const shown = (what) => `document.getElementById('word-page').dataset.shown === ${JSON.stringify(what)}`;
// Inside the page's own content, not the cards and forms under it (wordsPanel.js).
const texts = (selector) => `[...document.querySelectorAll('#word-page-content ${selector}')].map((found) => found.textContent)`;

// One browser, and the steps in order: each builds on the one before.
describe('the word page', { concurrency: false }, () => {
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

  it('shows a word with its note, its example sentence and how its characters are built', async () => {
    await openDeckPage(page);
    await type(page, 'add-traditional', '我們');
    await type(page, 'add-simplified', '我们');
    await type(page, 'add-pinyin', 'wo3men5');
    await type(page, 'add-definition', 'we; us');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');

    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, shown('我們|wo3men5'), 'the word\'s page');
    // The tests learn both scripts, with cards in traditional: that one first.
    assert.deepEqual(await page.evaluate(texts('.page-word')), ['我們', '我们']);
    assert.match(await textOf(page, '#word-page-body .page-reading'), /^wǒmen/);
    assert.equal(await textOf(page, '#word-page-body .page-meaning'), 'we; us');
    assert.deepEqual(await page.evaluate(texts('.chip')), ['Chinese 中文']);
    // The note, and the sentence in both scripts, word by word.
    assert.match(await textOf(page, '#word-page-body .page-note'), /^It can leave the listener out, while 咱們 always includes them/);
    assert.deepEqual(await page.evaluate(texts('.sentence-word')), ['我們', '是', '同學', '我们', '是', '同学']);
    // Shown in both scripts, each line says which it is.
    assert.deepEqual(await page.evaluate(texts('.sentence-script')), ['trad.', 'simp.']);
    assert.equal(await textOf(page, '#word-page-body .page-english'), 'We are classmates.');
    // 我們 has no word tip (its meanings add up): no box for one.
    assert.equal(await page.evaluate(`!!document.querySelector('#word-page-body .word-tip')`), false);
    // No person has checked this note (a second AI model checked it): the
    // box beside its heading says AI, and a tap on it says what that means.
    assert.equal(await textOf(page, '#word-page-body .note-badge'), 'AI');
    assert.equal(await page.evaluate(`document.querySelector('#word-page-body .note-badge-text').hidden`), true);
    await page.evaluate(`document.querySelector('#word-page-body .note-badge').click()`);
    assert.match(await textOf(page, '#word-page-body .note-badge-text'), /^This tip was written by an AI model and then checked by a second, separate one\. Every fact about the characters .* had to be found in Wiktionary, CC-CEDICT or Taiwan's Ministry of Education dictionary, .* No person has checked it/);
    // Each character with its parts; 們 has one for the meaning and one for the sound.
    assert.deepEqual(await page.evaluate(texts('.character-big')), ['我', '們']);
    assert.deepEqual(await page.evaluate(texts('.part.meaning, .part.sound')), ['亻meaning', '門sound']);
    // How far 門 still gives the sound of 們.
    assert.ok((await page.evaluate(texts('.character-card .hint'))).includes('門 mén gives the sound: 們 men differs only in its tone.'));
    assert.equal(await isShown(page, 'word-page-edit'), true);
    assert.equal(await isShown(page, 'word-page-back'), false);
  });

  it('speaks the word when its loudspeaker is tapped', async () => {
    await page.evaluate(`document.querySelector('#word-page-body .page-reading button').click()`);
    // 我们 has a recording of its own.
    await waitUntil(page, `document.querySelector('#word-page-body .page-reading button').dataset.spoken === 'word'`, 'the word spoken');
  });

  it('goes on to a part of a character and to a word of the sentence, and back', async () => {
    // The sound part of 們.
    await page.evaluate(`document.querySelector('#word-page-body .part.sound').click()`);
    await waitUntil(page, shown('門'), 'the page of 門');
    // Not one of the learner's words: the dictionary's entry.
    assert.match(await textOf(page, '#word-page-body .page-meaning'), /^mén: .*gate/);
    // The Chinese in a meaning, the measure word 扇 here, can be tapped for
    // the popup, as a learning note's words can.
    const meaningWord = `[...document.querySelectorAll('#word-page-body .page-meaning .note-word')].find((button) => button.textContent === '扇')`;
    await waitUntil(page, `${meaningWord} !== undefined`, 'the tappable 扇');
    await page.evaluate(`${meaningWord}.click()`);
    await waitUntil(page, `document.getElementById('word-peek').matches(':popover-open') && document.getElementById('word-peek-word').textContent === '扇'`, 'the popup for 扇');
    await page.evaluate(`document.getElementById('word-peek').hidePopover()`);
    // It can be added to a deck from here, in either of its two readings
    // (the word and the surname), the likeliest first.
    // In the bar at the page's bottom edge, beside the other buttons.
    // It names 門 when that fits on the bar's line (shortenAddLabel, once
    // the bar is drawn), else not; never on two lines.
    await page.evaluate(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
    const label = await textOf(page, '#word-page-add button');
    assert.match(label, /^Add (門 )?to my words$/);
    if (label.includes('門')) {
      assert.equal(await page.evaluate(`(() => {
        const row = document.querySelector('#word-page-add .page-add-word-row');
        const bottom = row.querySelector('button').getBoundingClientRect().bottom;
        return [...row.children].some((part) => part.getBoundingClientRect().top >= bottom);
      })()`), false, 'the bar is on one line');
      assert.equal(await page.evaluate(`document.querySelector('#word-page-add button span[lang]').textContent`), '門');
    }
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#word-page-add select:first-of-type option')].map((option) => option.textContent)`), ['mén', 'Mén']);
    assert.equal(await isShown(page, 'word-page-edit'), false);
    assert.equal(await isShown(page, 'word-page-back'), true);
    // The phone's Back (requestClose, as src/backButton.js closes a pop-up)
    // goes back one page, as "‹ Back" does, and leaves the page open.
    await page.evaluate(`document.getElementById('word-page').requestClose()`);
    await waitUntil(page, shown('我們|wo3men5'), 'the word\'s page again, after Back');
    assert.equal(await page.evaluate(`document.getElementById('word-page').open`), true);
    // And "‹ Back" itself.
    await page.evaluate(`document.querySelector('#word-page-body .part.sound').click()`);
    await waitUntil(page, shown('門'), 'the page of 門 again');
    await tap(page, 'word-page-back');
    await waitUntil(page, shown('我們|wo3men5'), 'the word\'s page again');

    // A word of the example sentence: 同學. A tap shows a small popup first,
    // with its reading in the sentence, its meaning and a loudspeaker; a tap
    // elsewhere closes it, and the page stays.
    const peekOpen = `document.getElementById('word-peek').matches(':popover-open')`;
    await page.evaluate(`document.querySelectorAll('#word-page-body .sentence-word')[2].click()`);
    await waitUntil(page, peekOpen, 'the popup');
    assert.equal(await textOf(page, 'word-peek-word'), '同學');
    assert.equal(await textOf(page, 'word-peek-pinyin'), 'tóngxué');
    assert.match(await textOf(page, 'word-peek-meaning'), /classmate/);
    assert.equal(await page.evaluate(`document.querySelectorAll('#word-peek .icon-button').length`), 1);
    // A press elsewhere, as a finger would, closes it and does nothing else:
    // pressed on Close, the page stays open.
    const pressClose = async () => {
      const box = await page.evaluate(`JSON.stringify(document.getElementById('word-page-close').getBoundingClientRect())`).then(JSON.parse);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await page.send('Input.dispatchMouseEvent', { type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1 });
      }
    };
    await pressClose();
    await waitUntil(page, `!${peekOpen}`, 'the popup closed');
    assert.ok(await page.evaluate(`document.getElementById('word-page').open`));
    assert.ok(await page.evaluate(shown('我們|wo3men5')));
    // The words of the learning note can be tapped too, once the dictionary
    // has split it into words. With no sentence to say which reading is
    // meant, the usual one is shown: 的 is "de", not "dí". The note is in
    // the script of the word's cards, traditional here, and marked so.
    await waitUntil(page, `document.querySelectorAll('#word-page-body .page-note .note-word').length > 0`, 'the note\'s words');
    assert.deepEqual(
      // The note's own (the line of words a character is used in has its own).
      await page.evaluate(texts('.page-note .note-word')),
      ['咱們', '我們', '的', '我們', '的', '老師', '我'],
    );
    assert.equal(await page.evaluate(`document.querySelector('#word-page-body .page-note .note-word').lang`), 'zh-Hant-TW');
    await page.evaluate(`document.querySelectorAll('#word-page-body .page-note .note-word')[2].click()`);
    await waitUntil(page, `${peekOpen} && document.getElementById('word-peek-word').textContent === '的'`, 'the popup for 的');
    assert.equal(await textOf(page, 'word-peek-pinyin'), 'de');
    await pressClose();
    await waitUntil(page, `!${peekOpen}`, 'the popup closed');
    // The page closed (here by Escape) takes its popup with it.
    await page.evaluate(`document.querySelectorAll('#word-page-body .page-note .note-word')[2].click()`);
    await waitUntil(page, peekOpen, 'the popup for 的 again');
    await page.evaluate(`document.getElementById('word-page').close()`);
    await waitUntil(page, `!${peekOpen}`, 'the popup gone with the page');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `document.getElementById('word-page').open && ${shown('我們|wo3men5')} && document.querySelector('#word-page-body .sentence-word')`, 'the word\'s page again');

    // "About this word" goes on to the word's page.
    await page.evaluate(`document.querySelectorAll('#word-page-body .sentence-word')[2].click()`);
    await waitUntil(page, peekOpen, 'the popup again');
    await tap(page, 'word-peek-open');
    await waitUntil(page, shown('同學'), 'the page of 同學');
    assert.equal(await page.evaluate(peekOpen), false);
    assert.match(await textOf(page, '#word-page-body .page-meaning'), /^tóngxué: .*classmate/);
    // It has a note of its own, being a word of the same level.
    assert.equal((await page.evaluate(texts('.page-note'))).length, 1);
    await tap(page, 'word-page-back');
    await waitUntil(page, shown('我們|wo3men5'), 'the word\'s page once more');
  });

  it('leads to the panel for changing the word', async () => {
    await tap(page, 'word-page-edit');
    assert.equal(await page.evaluate(`document.getElementById('word-page').open`), false);
    assert.equal(await page.evaluate(`document.getElementById('word-dialog').open`), true);
    assert.equal(await page.evaluate(`document.getElementById('edit-definition').value`), 'we; us');
    await tap(page, 'word-dialog-close');
    // Nothing changed: closed without a question.
    assert.equal(await page.evaluate(`document.getElementById('word-dialog').open`), false);
    assert.equal(await page.evaluate(`document.getElementById('confirm-dialog').open`), false);
  });

  it('asks before closing the panel with a change not saved', async () => {
    const edit = async () => {
      await page.evaluate(`document.querySelector('#word-list li button').click()`);
      await waitUntil(page, shown('我們|wo3men5'), "the word's page");
      await tap(page, 'word-page-edit');
      await waitUntil(page, `document.getElementById('word-dialog').open`, 'the panel');
    };
    const asked = `document.getElementById('confirm-dialog').open`;
    const meaning = `document.getElementById('edit-definition').value`;
    await edit();
    await type(page, 'edit-definition', 'we; ourselves');
    // The Back button and the Esc key: requestClose (src/backButton.js).
    await page.evaluate(`document.getElementById('word-dialog').requestClose()`);
    await waitUntil(page, asked, 'the question');
    assert.equal(await textOf(page, 'confirm-question'), 'Save your changes to 我們?');
    assert.equal(await textOf(page, 'confirm-no'), 'Discard');
    // Its ✕ and Back go back to the form, as it was.
    await tap(page, 'confirm-close');
    await waitUntil(page, `!${asked}`, 'the question closed');
    assert.equal(await page.evaluate(`document.getElementById('word-dialog').open`), true);
    assert.equal(await page.evaluate(meaning), 'we; ourselves');
    await tap(page, 'word-dialog-close');
    await waitUntil(page, asked, 'the question again');
    await page.evaluate(`document.getElementById('confirm-dialog').requestClose()`);
    await waitUntil(page, `!${asked}`, 'the question closed again');
    assert.equal(await page.evaluate(`document.getElementById('word-dialog').open`), true);
    // Discard: the word as it was.
    await tap(page, 'word-dialog-close');
    await waitUntil(page, asked, 'the question a third time');
    await tap(page, 'confirm-no');
    await waitUntil(page, `!document.getElementById('word-dialog').open`, 'the panel closed');
    await edit();
    assert.equal(await page.evaluate(meaning), 'we; us');
    // Save: the change kept.
    await type(page, 'edit-definition', 'we; ourselves');
    await tap(page, 'word-dialog-close');
    await waitUntil(page, asked, 'the question to save');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('word-dialog').open`, 'the word saved');
    await edit();
    assert.equal(await page.evaluate(meaning), 'we; ourselves');
    await tap(page, 'word-dialog-close');
  });

  it('removes the word with Remove beside Edit, once asked', async () => {
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, shown('我們|wo3men5'), "the word's page");
    // Kept when the question is answered no, or closed with its ✕.
    await tap(page, 'word-page-remove');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    assert.equal(await textOf(page, 'confirm-question'), 'Remove 我們 · 我们 from your words?');
    // Red, and Enter cancels (the owner, 2026-12-29).
    assert.equal(await page.evaluate(`document.getElementById('confirm-yes').className`), 'small danger-fill');
    assert.equal(await page.evaluate(`document.activeElement.id`), 'confirm-no');
    await page.evaluate(`document.querySelector('#confirm-dialog .dialog-close').click()`);
    await waitUntil(page, `!document.getElementById('confirm-dialog').open`, 'the question closed');
    assert.equal(await page.evaluate(`document.getElementById('word-page').open`), true);
    assert.equal(await page.evaluate(`document.querySelectorAll('#word-list li').length`), 1);
    await tap(page, 'word-page-remove');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question again');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('word-page').open && document.querySelectorAll('#word-list li').length === 0`, 'the word removed');
  });

  it('marks a note a native speaker has read', async () => {
    // 後天's note was on the Taiwanese reader's page (data/notes/hsk-3.0-1.tsv).
    await type(page, 'add-traditional', '後天');
    await type(page, 'add-simplified', '后天');
    await type(page, 'add-pinyin', 'hou4tian1');
    await type(page, 'add-definition', 'day after tomorrow');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `${shown('後天|hou4tian1')} && document.querySelector('#word-page-body .page-note')`, "the word's page");
    assert.equal(await textOf(page, '#word-page-body .note-badge'), '✓');
    await page.evaluate(`document.querySelector('#word-page-body .note-badge').click()`);
    assert.equal(await textOf(page, '#word-page-body .note-badge-text'), 'Written by an AI model. A native speaker of Chinese has read this tip and its example sentence.');
  });

  it('marks a note checked both ways', async () => {
    // 從's note was read by the mainland reader and passed the source check
    // (data/notes/hsk-3.0-1.tsv): one box, whose explanation names both.
    // 後天, from the step before, is removed first; its page is still open.
    await tap(page, 'word-page-remove');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('word-page').open && document.querySelectorAll('#word-list li').length === 0`, '後天 removed');
    await type(page, 'add-traditional', '從');
    await type(page, 'add-simplified', '从');
    await type(page, 'add-pinyin', 'cong2');
    await type(page, 'add-definition', 'from');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `${shown('從|cong2')} && document.querySelector('#word-page-body .page-note')`, "the word's page");
    assert.equal(await textOf(page, '#word-page-body .note-badge'), '✓');
    await page.evaluate(`document.querySelector('#word-page-body .note-badge').click()`);
    assert.match(await textOf(page, '#word-page-body .note-badge-text'), /read this tip and its example sentence, and everything it says about its characters/);
  });

  it('shows a way to remember a character, marked as written by AI', async () => {
    // 時 has a tip (data/character-tips/tips.tsv); 從, from the step before,
    // is removed first; its page is still open.
    await tap(page, 'word-page-remove');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('word-page').open && document.querySelectorAll('#word-list li').length === 0`, '從 removed');
    await type(page, 'add-traditional', '時');
    await type(page, 'add-simplified', '时');
    await type(page, 'add-pinyin', 'shi2');
    await type(page, 'add-definition', 'time');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `${shown('時|shi2')} && document.querySelector('#word-page-body .character-tip')`, 'the tip');
    // Under Make Me a Hanzi's line and the sound's, never in their place.
    assert.deepEqual(await page.evaluate(texts('.character-card > .hint')), [
      'One part gives the meaning (day) and one the sound.',
      '寺 sì gives the sound: 時 shí rhymes with it.',
    ]);
    assert.match(await textOf(page, '#word-page-body .character-tip-heading'), /^How to remember it:AI$/);
    assert.match(await textOf(page, '#word-page-body .character-tip-text'), /日/);
    // Its Chinese is marked as Chinese.
    assert.equal(await page.evaluate(`document.querySelector('#word-page-body .character-tip-text [lang]').lang`), 'zh-Hant-TW');
    // The AI box says what it means on a tap.
    assert.equal(await page.evaluate(`document.querySelector('#word-page-body .character-tip .note-badge-text').hidden`), true);
    await page.evaluate(`document.querySelector('#word-page-body .character-tip .note-badge').click()`);
    assert.match(await textOf(page, '#word-page-body .character-tip .note-badge-text'), /^Written by an AI model as a way to remember the character, not as its history/);
    // A character's own page has no word's tip.
    assert.equal(await page.evaluate(`!!document.querySelector('#word-page-body .word-tip')`), false);
  });

  it("shows a way to remember a word's characters, only for a word with a tip", async () => {
    // 印象 has a word tip (data/word-tips/tips.tsv); 時, from the step
    // before, is removed first; its page is still open.
    await tap(page, 'word-page-remove');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('word-page').open && document.querySelectorAll('#word-list li').length === 0`, '時 removed');
    await type(page, 'add-traditional', '印象');
    await type(page, 'add-simplified', '印象');
    await type(page, 'add-pinyin', 'yin4xiang4');
    await type(page, 'add-definition', 'impression');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `${shown('印象|yin4xiang4')} && document.querySelector('#word-page-body .word-tip')`, "the word's tip");
    // At the top of "Characters", before each character's own card.
    assert.equal(
      await page.evaluate(`document.querySelector('#word-page-body .word-tip').nextElementSibling.classList.contains('character-card')`),
      true,
    );
    assert.match(await textOf(page, '#word-page-body .word-tip .character-tip-heading'), /^How to remember it:AI$/);
    // The characters' meanings in one line, each character bold, then the tip.
    assert.deepEqual(await page.evaluate(texts('.word-tip .link-part .trace-char')), ['印', '象']);
    assert.match(await textOf(page, '#word-page-body .word-tip .character-tip-text'), /象.*印|印.*象/);
    assert.equal(await page.evaluate(`document.querySelector('#word-page-body .word-tip .character-tip-text [lang]').lang`), 'zh-Hant-TW');
    await page.evaluate(`document.querySelector('#word-page-body .word-tip .note-badge').click()`);
    assert.match(await textOf(page, '#word-page-body .word-tip .note-badge-text'), /^Written by an AI model as a way to remember which characters make up the word/);
  });

  it('shows a note in the script of the word\'s cards', async () => {
    // 我們 learned in simplified among traditional words: its note's Chinese
    // is in simplified too. 印象, from the step before, is removed first; its
    // page is still open.
    await tap(page, 'word-page-remove');
    await waitUntil(page, `document.getElementById('confirm-dialog').open`, 'the question');
    await tap(page, 'confirm-yes');
    await waitUntil(page, `!document.getElementById('word-page').open && document.querySelectorAll('#word-list li').length === 0`, '印象 removed');
    await type(page, 'add-traditional', '我們');
    await type(page, 'add-simplified', '我们');
    await type(page, 'add-pinyin', 'wo3men5');
    await type(page, 'add-definition', 'we; us');
    await page.evaluate(`(() => {
      const select = document.getElementById('add-card-script');
      select.value = 'simplified';
      select.dispatchEvent(new Event('change'));
    })()`);
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `document.querySelectorAll('#word-list li').length === 1`, 'the word');
    await page.evaluate(`document.querySelector('#word-list li button').click()`);
    await waitUntil(page, `${shown('我們|wo3men5')} && document.querySelectorAll('#word-page-body .page-note .note-word').length > 0`, 'the note\'s words');
    assert.deepEqual(await page.evaluate(texts('.page-note .note-word')), ['咱们', '我们', '的', '我们', '的', '老师', '我']);
    assert.equal(await page.evaluate(`document.querySelector('#word-page-body .page-note .note-word').lang`), 'zh-Hans-CN');
  });

  it('says where the content comes from, a line only for what the page shows', async () => {
    // 我們's meaning, "we; us", was typed: not said to be CC-CEDICT's.
    await waitUntil(page, `document.querySelector('#word-page-content .page-sources')`, 'the sources');
    const lines = await page.evaluate(texts('.page-sources .hint'));
    assert.equal(lines.some((line) => line.includes('CC-CEDICT.') && line.startsWith('Meanings')), false);
    assert.ok(lines.includes('Characters and their parts from Make Me a Hanzi.'));
    assert.ok(lines.some((line) => line.startsWith('Learning tips and “How to remember it” written by an AI model. The AI box')));
    // The link opens the credits on top of the page; closing them comes back.
    await page.evaluate(`document.querySelector('#word-page-content .page-sources .link-button').click()`);
    await waitUntil(page, `document.getElementById('credits-dialog').open`, 'the credits');
    await tap(page, 'credits-close');
    await waitUntil(page, `!document.getElementById('credits-dialog').open && document.getElementById('word-page').open`, 'back on the page');
  });

  it('shows the words a character is used in: yours first, then the lists', async () => {
    await tap(page, 'word-page-close');
    for (const [traditional, simplified, pinyin, meaning] of [['學生', '学生', 'xue2sheng5', 'student'], ['生日', '生日', 'sheng1ri4', 'birthday']]) {
      const count = await page.evaluate(`document.querySelectorAll('#word-list li').length`);
      await type(page, 'add-traditional', traditional);
      await type(page, 'add-simplified', simplified);
      await type(page, 'add-pinyin', pinyin);
      await type(page, 'add-definition', meaning);
      await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
      await waitUntil(page, `document.querySelectorAll('#word-list li').length === ${count + 1}`, traditional);
    }
    await page.evaluate(`[...document.querySelectorAll('#word-list li')].find((li) => li.textContent.includes('學生')).querySelector('button').click()`);
    await waitUntil(page, `${shown('學生|xue2sheng5')} && document.getElementById('word-page').dataset.wordsWith === 'done'`, "學生's page with its words");
    // Under 生: 生日 (yours) first, then the lists' words, and the link to all.
    const line = await page.evaluate(`document.querySelector('#word-page-content .character-card[data-char="生"] .words-with').textContent`);
    assert.match(line, /^Also in 生日、/);
    const total = Number(line.match(/All words with 生 \((\d+)\)$/)[1]);
    assert.ok(total > 50, `生 is in ${total} words`);
    // The words are marked as Chinese.
    assert.equal(await page.evaluate(`document.querySelector('#word-page-content .words-with .note-word').lang`), 'zh-Hant-TW');

    // "All words with 生": 生's own page, at its list.
    await page.evaluate(`document.querySelector('#word-page-content .character-card[data-char="生"] .words-with-all').click()`);
    await waitUntil(page, `${shown('生')} && document.getElementById('word-page').dataset.wordsWith === 'done'`, "生's page with its words");
    assert.equal(await textOf(page, '#word-page-content .words-with-section h3'), 'Words with 生');
    assert.deepEqual(await page.evaluate(texts('.words-with-heading')), ['Your words', 'From the HSK and TOCFL lists, easiest first']);
    const rows = await page.evaluate(texts('.words-with-word'));
    assert.deepEqual(rows.slice(0, 2), ['學生', '生日']);
    assert.equal(rows.length, 2 + 8);
    // A dictionary word's page: its meanings are CC-CEDICT's.
    assert.ok((await page.evaluate(texts('.page-sources .hint'))).includes('Meanings from CC-CEDICT.'));
    // Show more: every one.
    await page.evaluate(`document.querySelector('#word-page-content .words-with-more').click()`);
    await waitUntil(page, `!document.querySelector('#word-page-content .words-with-more')`, 'the rest');
    assert.equal(await page.evaluate(`document.querySelectorAll('#word-page-content .words-with-word').length`), total);
    // A list word opens its page, and Back comes back.
    await page.evaluate(`[...document.querySelectorAll('#word-page-content .words-with-word')].find((b) => b.textContent === '男生').click()`);
    await waitUntil(page, shown('男生'), "男生's page");
    await tap(page, 'word-page-back');
    await waitUntil(page, shown('生'), "back on 生's page");
  });

  it("shows a word's measure words under its meaning, each tappable", async () => {
    await page.evaluate(`document.getElementById('word-page').close()`);
    await openDeckPage(page);
    await type(page, 'add-traditional', '老師');
    await type(page, 'add-simplified', '老师');
    await type(page, 'add-pinyin', 'lao3shi1');
    await type(page, 'add-definition', 'teacher');
    await page.evaluate(`document.getElementById('add-word-form').requestSubmit()`);
    await waitUntil(page, `[...document.querySelectorAll('#word-list li')].some((li) => li.textContent.includes('老師'))`, 'the word');
    await page.evaluate(`[...document.querySelectorAll('#word-list li')].find((li) => li.textContent.includes('老師')).querySelector('button').click()`);
    await waitUntil(page, `${shown('老師|lao3shi1')} && document.querySelector('#word-page-content .measure-words')`, "老師's page with its measure words");
    // All of them on the page (data/measure-words/), each marked as Chinese.
    assert.equal(await textOf(page, '#word-page-content .measure-words'), 'Measure words: 個 gè · 位 wèi · 名 míng');
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#word-page-content .measure-word')].map((button) => button.lang)`), [
      'zh-Hant-TW',
      'zh-Hant-TW',
      'zh-Hant-TW',
    ]);
    await waitUntil(page, `document.querySelector('#word-page-content .page-sources')`, 'the sources');
    assert.ok((await page.evaluate(texts('.page-sources .hint'))).includes('Measure words from CC-CEDICT and Wiktionary.'));
    // A tap shows the measure word in the popup, with its reading.
    await page.evaluate(`document.querySelectorAll('#word-page-content .measure-word')[1].click()`);
    await waitUntil(page, `document.getElementById('word-peek').matches(':popover-open') && document.getElementById('word-peek-meaning').textContent !== ''`, 'the popup');
    assert.equal(await textOf(page, 'word-peek-word'), '位');
    assert.equal(await textOf(page, 'word-peek-pinyin'), 'wèi');
    await page.evaluate(`document.getElementById('word-peek').hidePopover()`);
  });
});
