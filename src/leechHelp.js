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
import { loadTips, loadCharacters, loadWordTips } from './characterAids.js';
import { fillWordTip } from './wordTips.js';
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

// ---- The word's link: its characters' meanings side by side ----
//
// For a writing leech that is not one character's alone (leechCause in
// leeches.js: the word, its characters, one of each, or not known), the
// meanings of all its characters at once, "條 tiáo clause · 件 jiàn item",
// so that the word's meaning calls them up together (the owner,
// 2026-12-04), with the word's tip under it where it has one
// (wordTips.js).

// What CC-CEDICT says first that is no meaning to remember a character by.
const NOT_A_SENSE = /^(surname|variant of|old variant|used in|abbr\.|see |classifier)/i;

// The sense of a character as it is read in a word, from its dictionary
// entries (lookUp in dictionary.js): the first sense of the entry with the
// same reading (離 lí "to leave", where Make Me a Hanzi's first is "rare
// beast"; 假 jià "vacation", not jiǎ "fake"), else of one read the same
// but for the tone, else of the first entry; with labels such as "(bound
// form)" taken off. Null if there is none.
//
// syllable: the character's numbered syllable in the word ("li2"), or null
export function charSense(entries, syllable) {
  const plain = (pinyin) => pinyin.toLowerCase().replace(/[1-5]$/, '');
  // Names (a capital: a surname, a place) last.
  const own = entries.filter((entry) => entry.pinyin === entry.pinyin.toLowerCase());
  const wanted = syllable?.toLowerCase().replace('ü', 'u:');
  const entry =
    own.find((each) => each.pinyin === wanted) ||
    own.find((each) => wanted && plain(each.pinyin) === plain(wanted)) ||
    own[0] ||
    entries[0];
  for (const meaning of entry?.meanings || []) {
    const first = meaning.split('; ')[0].trim();
    if (NOT_A_SENSE.test(first)) {
      continue;
    }
    const bare = first.replace(/^(\([^)]*\) )+/, '');
    return bare || first;
  }
  return null;
}

// The link for a word's characters: [{ char, reading, meaning }] (reading
// numbered as in the word, or null; meaning from charSense, else Make Me a
// Hanzi's first sense, else '').
//
// chars:    the characters as shown
// numbered: the word's reading as shown, numbered ("tiao2jian4")
// lookUp:   gives a promise for a text's dictionary entries
export async function wordLinkFor(chars, numbered, lookUp) {
  const characters = await loadCharacters();
  return Promise.all(
    chars.map(async (char, index) => {
      const syllable = syllableAt(numbered, chars, index);
      const entries = await lookUp(char).catch(() => []);
      const meaning = charSense(entries, syllable) || (characters.get(char)?.definition || '').split(';')[0].trim();
      return { char, reading: syllable, meaning };
    }),
  );
}

// The word's tip (wordTips.js) with its characters put in, or null.
//
// id: the word's ID; chars: its characters as shown
export async function wordTipFor(id, chars) {
  const tips = await loadWordTips();
  const tip = tips.get(id);
  return tip ? fillWordTip(tip, chars) : null;
}

// Fills `element` with the link: each character in bold with its reading
// (showSyllable turns "li2" into the reading as the learner reads it) and
// meaning, "·" between them, the one at `current` (being traced) marked.
// Then, from the next line, `how`: a span (the traced character's way to
// remember it, traceHowSpan), or the word's tip as text, with the AI box;
// or nothing.
export function fillWordLink(element, link, script, { current = null, how = null, showSyllable = (syllable) => syllable } = {}) {
  const pieces = [];
  link.forEach(({ char, reading, meaning }, index) => {
    if (index > 0) {
      pieces.push(' · ');
    }
    const part = document.createElement('span');
    part.className = 'link-part';
    part.classList.toggle('current', index === current);
    const bold = document.createElement('span');
    bold.className = 'trace-char';
    bold.lang = langFor(script);
    bold.textContent = char;
    part.append(bold);
    if (reading) {
      const sound = document.createElement('span');
      sound.className = 'trace-reading';
      sound.textContent = showSyllable(reading);
      part.append(' ', sound);
    }
    if (meaning) {
      part.append(' ', mixedSpan(meaning, script));
    }
    pieces.push(part);
  });
  if (how) {
    pieces.push(document.createElement('br'));
    if (typeof how === 'string') {
      // Written by an AI model: the dashed box first, as for a character's tip.
      const tip = document.createElement('span');
      tip.className = 'trace-how';
      const badge = document.createElement('span');
      badge.className = 'note-badge unchecked';
      badge.textContent = t('page.noteBadgeAi');
      badge.title = t('page.tipUnchecked');
      tip.append(badge, ' ', mixedSpan(how, script));
      pieces.push(tip);
    } else {
      pieces.push(how);
    }
  }
  element.replaceChildren(...pieces);
}

// The way to remember a traced character alone (as fillTraceAid gives it
// from its second line), as a span for fillWordLink; null where there is
// none.
export function traceHowSpan(aid, char, script) {
  if (!aid?.kind) {
    return null;
  }
  const how = document.createElement('span');
  how.className = 'trace-how';
  fillHow(how, aid, char, script);
  return how;
}
