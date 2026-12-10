// The pop-up for writing one's own way to remember a character or a word
// (ownTips.js), from Review's leech box (✎) and the word's page. It only
// asks; the caller saves what comes back, through ownTips.js, which keeps
// nothing for the default (an empty box, or the offered tip unchanged).
//
// The box starts empty: a way to remember one makes oneself seems to work
// better than one handed over (the owner, 2026-12-10, took Claude's
// recommendation). The AI tip, or Make Me a Hanzi's line, is shown above it
// as an idea, with "Start from this one" to copy it in and change it.
//
// Not closed by a tap beside it (dialogs.js): a stray tap would lose what was
// typed. Esc and the ✕ are Cancel.

import { fillMixed } from './lang.js';
import { OWN_TIP_MAX } from './ownTips.js';
import { t } from './text.js';

const dialog = document.getElementById('own-tip-dialog');
const title = document.getElementById('own-tip-title');
const ideaBox = document.getElementById('own-tip-idea');
const ideaText = document.getElementById('own-tip-idea-text');
const startButton = document.getElementById('own-tip-start');
const textBox = document.getElementById('own-tip-text');
const saveButton = document.getElementById('own-tip-save');
const cancelButton = document.getElementById('own-tip-cancel');
const removeButton = document.getElementById('own-tip-remove');

textBox.maxLength = OWN_TIP_MAX;

// What the open pop-up answers with, once (finish).
let answer = null;

function finish(value) {
  const resolve = answer;
  answer = null;
  if (dialog.open) {
    dialog.close();
  }
  resolve?.(value);
}

// "Start from this one" only while the box doesn't hold the idea already.
function showStart() {
  startButton.hidden = textBox.value.trim() === ideaText.textContent.trim();
}

startButton.addEventListener('click', () => {
  textBox.value = ideaText.textContent;
  showStart();
  textBox.focus();
});
textBox.addEventListener('input', showStart);
saveButton.addEventListener('click', () => finish(textBox.value));
cancelButton.addEventListener('click', () => finish(null));
removeButton.addEventListener('click', () => finish(''));
// Esc, or the dialog closed any other way: nothing changes. A `close` can
// come late (docs/pitfalls.md), after the pop-up was opened again: that one
// is left alone.
dialog.addEventListener('close', () => {
  if (!dialog.open) {
    finish(null);
  }
});

// Opens the pop-up. Returns a promise for the text written ('' after
// "Remove yours"), or null if it was cancelled.
//
// name:    the character or word, in the heading ("Your way to remember 學")
// script:  the script it is written in, to mark its Chinese (lang.js)
// idea:    the AI tip or Make Me a Hanzi's line as shown, or ''
// current: the learner's tip kept now, or ''
export function askOwnTip({ name, script, idea = '', current = '' }) {
  if (answer) {
    finish(null);
  }
  fillMixed(title, t('ownTip.title', { name }), script);
  ideaBox.hidden = !idea;
  fillMixed(ideaText, idea, script);
  textBox.value = current;
  removeButton.hidden = !current;
  showStart();
  return new Promise((resolve) => {
    answer = resolve;
    dialog.showModal();
    textBox.focus();
  });
}
