// Help with a leech (leeches.js) at the moment it is missed, in Review.
//
// Writing: the missed character is traced once over its outline (wordFlow's
// trace), with a way to remember it above the writing area (the owner,
// 2026-12-01, from pictures in local/leech-mockups/). That is its "How to
// remember it" tip where it has one (characterTips.js, written by an AI
// model and marked so, as on the word's page), and otherwise Make Me a
// Hanzi's line on how it is built (characters.js), the work of people:
//   - a sound-meaning character, shortly: "[木] meaning (wood) · [交] jiāo
//     sound: 校 xiào rhymes with it", each part in a box;
//   - any other, as the word's page says it: "One way to see it: Treasure
//     或 within a country's borders 囗."
// Only 4 in 10 characters have a tip: the writers declined the rest, where
// Make Me a Hanzi's line already says what helps (docs/cards.md).
//
// Tones: a leech's tone card answered with the same wrong tone as when it
// was last forgotten says so (sameWrongTones in leeches.js, toneFlow.js).

import { structureOf, soundClue } from './characters.js';
import { loadTips, loadCharacters } from './characterAids.js';
import { showReading } from './readingStyle.js';
import { fillMixed, langFor } from './lang.js';
import { t } from './text.js';

// What helps remember `char`, written in `script`: what the character
// means on its own, first (meaning, definition), then a way to remember it
// (kind and the rest):
//   { kind: 'tip', text }: its tip (with where it really came from first,
//                          if told, as on the word's page)
//   { kind: 'parts', structure, clue }: Make Me a Hanzi's line
//   { kind: null }: no way to remember it, the meaning alone
//   meaning: the character's first sense in Make Me a Hanzi's dictionary
//            ("to honor, to respect, to venerate" for 尊), or ''
//   definition: all its senses ("to respect, to honor; respectfully"), for
//            the pop-up of a line cut short
// null if there is nothing at all to say (a character Make Me a Hanzi
// doesn't know).
//
// The meaning: the owner, 2026-12-01, with 尊敬 ("One way to see it: A hand
// making an offering of wine" makes sense once you know 尊 means "to honor,
// respect, venerate"). Only the first sense, up to the first ";": typically
// 16 letters, 42 at most for 99 in 100 characters, 71 for the longest;
// the whole definition is in the pop-up.
export async function traceAidFor(char) {
  const [tips, characters] = await Promise.all([loadTips(), loadCharacters()]);
  const definition = (characters.get(char)?.definition || '').trim();
  const meaning = definition.split(';')[0].trim();
  const tip = tips.get(char);
  if (tip) {
    return { kind: 'tip', text: [tip.origin, tip.tip].filter(Boolean).join(' '), meaning, definition };
  }
  const structure = structureOf(characters, char);
  const clue = structure ? soundClue(characters, char) : null;
  const meaningPart = structure?.parts.find(({ role }) => role === 'meaning')?.part;
  const soundPart = structure?.parts.find(({ role }) => role === 'sound')?.part;
  if (structure?.kind === 'sound-meaning' && (meaningPart || soundPart)) {
    return { kind: 'parts', structure, clue, meaningPart, soundPart, meaning, definition };
  }
  if ((structure?.kind === 'meaning' && structure.hint) || structure?.kind === 'picture') {
    return { kind: 'parts', structure, clue: null, meaning, definition };
  }
  return meaning ? { kind: null, meaning, definition } : null;
}

// The reading of the character at `index` of a word, from the word's own
// reading as shown (numbered, "zun1jing4"): its syllable there, or null
// where the syllables don't match the characters one for one (a sentence,
// a radical). From the word rather than the dictionary, so that a Taiwan
// reading stays one.
export function syllableAt(numbered, chars, index) {
  // The first of several listed readings ("bu4shi4, bu2shi4").
  const syllables = (numbered || '').split(',')[0].match(/[a-zA-ZüÜ:]+[1-5]/g) || [];
  return syllables.length === chars.length ? syllables[index] : null;
}

// A part of a character in its box ("[木]").
function partBox(part, script) {
  const box = document.createElement('span');
  box.className = 'trace-part';
  box.lang = langFor(script);
  box.textContent = part;
  return box;
}

// Text with Chinese marked (lang.js), as a span.
function mixedSpan(text, script) {
  const span = document.createElement('span');
  fillMixed(span, text, script);
  return span;
}

const SOUND_TEXTS = {
  same: 'trace.sound.same',
  tone: 'trace.sound.tone',
  rhyme: 'trace.sound.rhyme',
  close: 'trace.sound.close',
  changed: 'trace.sound.changed',
};

// Fills `element` with what traceAidFor found for `char`: the character in
// bold, its reading (shown as the learner reads, or null) and meaning on a
// line of their own, "尊 zūn to honor, to respect, to venerate"; then, from
// the next line, the tip (with the AI box) or Make Me a Hanzi's line, in a
// span of its own (.trace-how). Option A of three drafts (the owner,
// 2026-12-01; local/leech-mockups/meaning-*). Without a meaning, the
// character in bold begins the tip's line, as before.
export function fillTraceAid(element, aid, char, script, reading = null) {
  const bold = document.createElement('span');
  bold.className = 'trace-char';
  bold.lang = langFor(script);
  bold.textContent = char;
  const head = [bold, ' '];
  if (aid.meaning) {
    head.length = 1;
    if (reading) {
      const sound = document.createElement('span');
      sound.className = 'trace-reading';
      sound.textContent = reading;
      head.push('  ', sound);
    }
    // Marked, as a definition may name a character ("variant of 尊").
    head.push('  ', mixedSpan(aid.meaning, script));
    if (aid.kind) {
      head.push(document.createElement('br'));
    }
  }
  const how = document.createElement('span');
  how.className = 'trace-how';
  fillHow(how, aid, char, script);
  element.replaceChildren(...head, ...(aid.kind ? [how] : []));
}

// The way to remember `char` (fillTraceAid), into `element`.
function fillHow(element, aid, char, script) {
  const pieces = [];
  if (aid.kind === null) {
    return;
  }
  if (aid.kind === 'tip') {
    // Written by an AI model and checked by no one: the dashed box, as on
    // the word's page (trustBadge in wordPage.js). Before the text, so that
    // it shows even where a long tip is cut short.
    const badge = document.createElement('span');
    badge.className = 'note-badge unchecked';
    badge.textContent = t('page.noteBadgeAi');
    badge.title = t('page.tipUnchecked');
    pieces.push(badge, ' ', mixedSpan(aid.text, script));
  } else if (aid.structure.kind === 'sound-meaning') {
    const { structure, clue, meaningPart, soundPart } = aid;
    if (meaningPart) {
      pieces.push(
        partBox(meaningPart, script),
        ' ',
        structure.hint ? t('trace.meaningPartHint', { hint: structure.hint }) : t('trace.meaningPart'),
      );
    }
    if (meaningPart && soundPart) {
      pieces.push(' · ');
    }
    if (soundPart) {
      pieces.push(
        partBox(soundPart, script),
        ' ',
        clue
          ? mixedSpan(
              t(SOUND_TEXTS[clue.how], {
                partReading: showReading(clue.partReading),
                character: char,
                reading: showReading(clue.reading),
              }),
              script,
            )
          : t('trace.soundPart'),
      );
    }
  } else {
    // As the word's page says it (wordPage.js).
    const { kind, hint } = aid.structure;
    const text =
      kind === 'meaning'
        ? t('page.oneWayToSee', { hint: hint.replace(/\.$/, '') })
        : hint
          ? t('page.pictureHint', { hint: hint.replace(/\.$/, '') })
          : t('page.picture');
    pieces.push(mixedSpan(text, script));
  }
  element.replaceChildren(...pieces);
}
