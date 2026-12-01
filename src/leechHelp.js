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

// What helps remember `char`, written in `script`:
//   { kind: 'tip', text }: its tip (with where it really came from first,
//                          if told, as on the word's page)
//   { kind: 'parts', structure, clue }: Make Me a Hanzi's line
//   null: nothing to say (a character Make Me a Hanzi doesn't know, or
//         one with no parts and no gloss)
export async function traceAidFor(char) {
  const [tips, characters] = await Promise.all([loadTips(), loadCharacters()]);
  const tip = tips.get(char);
  if (tip) {
    return { kind: 'tip', text: [tip.origin, tip.tip].filter(Boolean).join(' ') };
  }
  const structure = structureOf(characters, char);
  if (!structure) {
    return null;
  }
  const clue = soundClue(characters, char);
  const meaningPart = structure.parts.find(({ role }) => role === 'meaning')?.part;
  const soundPart = structure.parts.find(({ role }) => role === 'sound')?.part;
  if (structure.kind === 'sound-meaning' && (meaningPart || soundPart)) {
    return { kind: 'parts', structure, clue, meaningPart, soundPart };
  }
  if ((structure.kind === 'meaning' && structure.hint) || structure.kind === 'picture') {
    return { kind: 'parts', structure, clue: null };
  }
  return null;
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
// bold, then the tip (with the AI box) or Make Me a Hanzi's line.
export function fillTraceAid(element, aid, char, script) {
  const bold = document.createElement('span');
  bold.className = 'trace-char';
  bold.lang = langFor(script);
  bold.textContent = char;
  const pieces = [bold, ' '];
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
