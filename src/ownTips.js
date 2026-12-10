// The learner's own way to remember a character or a word (the owner,
// 2026-12-10, idea 3 of the roadmap's "More help with leeches"): written or
// edited by them, shown in place of the AI tip (leechHelp.js, wordPage.js).
// Ways to remember that one makes oneself seem to work better than ones
// handed over (docs/cards.md, "Your own way to remember it").
//
// Where they are kept:
//   - a character's: a setting record of its own, key "ownTip:學" (the
//     character as written, so 學 and 学 each have their own, as the AI tips
//     do), value the text. One record per character, so that combining two
//     devices (merge.js) and syncing keep the later of each character's
//     tips, never one device's whole list over the other's.
//   - a word's: the field `ownTip` of the word record (wordRecord.js), for a
//     leech of the word rather than of one of its characters.
//
// Nothing is saved for the default (the owner, 2026-12-10): no record while
// the learner keeps what is offered, an empty box or the AI tip copied in
// unchanged. A character's tip cleared after it was saved keeps its record
// with an empty value, the one way to tell the other devices it is gone
// (settings are never deleted when syncing); a word's loses its field.

import { getAll, putAll, setSetting } from './db.js';

export const OWN_TIP_PREFIX = 'ownTip:';

// The longest tip, in letters: a few sentences, as the AI tips are.
export const OWN_TIP_MAX = 300;

export const ownTipKey = (char) => OWN_TIP_PREFIX + char;

// The text as it would be kept: spaces and line breaks as single spaces, none
// at either end, at most OWN_TIP_MAX letters. '' when it is nothing of the
// learner's own: empty, or the same as `idea`, what the box offered to
// start from (the AI tip or Make Me a Hanzi's line, as shown).
export function cleanTip(text, idea = '') {
  const tidy = (value) => Array.from((value || '').replace(/\s+/g, ' ').trim()).slice(0, OWN_TIP_MAX).join('').trim();
  const cleaned = tidy(text);
  return cleaned === tidy(idea) ? '' : cleaned;
}

// The characters' tips among the setting records: Map character → text, the
// empty ones (cleared) left out.
export function ownTipsFrom(records) {
  const tips = new Map();
  for (const record of records) {
    if (typeof record.key === 'string' && record.key.startsWith(OWN_TIP_PREFIX) && record.value) {
      tips.set(record.key.slice(OWN_TIP_PREFIX.length), record.value);
    }
  }
  return tips;
}

// A word with its own tip set to what cleanTip gives for `text`, or null if
// that changes nothing (nothing to save). '' takes the field away.
export function withOwnTip(word, text, idea = '') {
  const cleaned = cleanTip(text, idea);
  if (cleaned === (word.ownTip || '')) {
    return null;
  }
  const { ownTip: unused, ...rest } = word;
  return cleaned ? { ...rest, ownTip: cleaned } : rest;
}

// ---- The characters' tips on this device ----

let tipsPromise = null;

// Map character → the learner's tip, read once and kept.
export function loadOwnTips() {
  tipsPromise = tipsPromise || getAll('settings').then(ownTipsFrom);
  return tipsPromise;
}

// Read again: after a sync or an import brought settings from another
// device (main.js).
export function reloadOwnTips() {
  tipsPromise = null;
  return loadOwnTips();
}

// Saves the learner's tip for `char`: `text` as typed, `idea` what the box
// offered. Returns whether anything was saved: nothing when the text, as
// cleanTip gives it, is what is kept already ('' when there is none).
export async function saveOwnCharTip(char, text, idea = '') {
  const tips = await loadOwnTips();
  const cleaned = cleanTip(text, idea);
  if (cleaned === (tips.get(char) || '')) {
    return false;
  }
  // Cleared: an empty value where a tip was, so that other devices drop it too.
  await setSetting(ownTipKey(char), cleaned);
  if (cleaned) {
    tips.set(char, cleaned);
  } else {
    tips.delete(char);
  }
  return true;
}

// Saves a word with its own tip (withOwnTip). Returns the word as saved, or
// null when nothing changed.
export async function saveOwnWordTip(word, text, idea = '') {
  const changed = withOwnTip(word, text, idea);
  if (!changed) {
    return null;
  }
  const [saved] = await putAll('words', [changed]);
  return saved;
}
