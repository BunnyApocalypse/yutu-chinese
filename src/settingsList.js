// Every setting the learner can choose, declared once: its default, its
// control in the Settings panel, and what in the panel depends on it.
// settings.js loads, shows, changes and syncs them by this list. (What else
// the `settings` store holds, notes the app makes for itself such as
// `welcomeDone`, is read where it is used.)
//
// A new setting gets its entry here and its control in index.html, with its
// texts; tests/settingsList.test.js checks that the two agree, and that the
// code reads no setting that isn't here. One that says something about the
// device, not the learner, goes in DEVICE_SETTINGS in merge.js too: the rest
// follow the learner to their other devices.
//
//   default   what it is until the learner chooses
//   from      optional, in place of `default`: works it out from what else is
//             stored; given a function (key) => the value, or undefined
//   control   its control in the panel, one of:
//               { checkbox: id }              true or false
//               { select: id, choices }       one of `choices`
//               { radios: name, choices }     the same, as radio buttons
//               { number: id, min, max }      a whole number
//               { percent: id }               a slider, 0 to 1
//               { checkboxes: attribute, choices, note: id }
//                                             a list of those ticked, at
//                                             least one; the attribute says
//                                             which a box is, and `note` is
//                                             shown when none is left
//             `choices` is a list of values, or, where the options are named
//             otherwise or set several settings: { option: { key: value } }.
//             None for a setting chosen elsewhere.
//   shows, enables
//             the ID of a part of the panel hidden, or a control turned off,
//             while this setting is false or 'off'

import { MEANING_DETAILS, DEFAULT_MEANING_DETAIL } from './dictionary.js';
import { CARD_TYPES, DEFAULT_NEW_WORDS_PER_DAY } from './session.js';
import {
  DEFAULT_LEECH_LAPSES,
  MIN_LEECH_LAPSES,
  MAX_LEECH_LAPSES,
  DEFAULT_LEECHES_PER_DAY,
  MIN_LEECHES_PER_DAY,
  MAX_LEECHES_PER_DAY,
} from './leeches.js';
import { DEFAULT_STREAK_CARDS, DEFAULT_STREAK_WORDS, MAX_STREAK_CARDS, MAX_STREAK_WORDS } from './streak.js';
import { TARGET_RETENTIONS, DEFAULT_TARGET_RETENTION } from './scheduler.js';
import { READING_STYLES } from './readingStyle.js';

// "What are you learning?" sets two settings at once, here and in the
// introduction (welcome.js).
export const SCRIPT_CHOICES = {
  simplified: { script: 'simplified', bothScripts: false },
  traditional: { script: 'traditional', bothScripts: false },
  'both-simplified': { script: 'simplified', bothScripts: true },
  'both-traditional': { script: 'traditional', bothScripts: true },
};

// A new device starts out learning simplified only, with mainland
// pronunciation only: the owner's choice (2026-10-13) of what suits most
// learners, to whom a "Taiwan reading" box would only be confusing. The
// introduction asks about all of it straight away.
export const SETTINGS = {
  // ---- Chinese ----

  // 'traditional' or 'simplified': the script cards are shown and written in.
  script: { default: 'simplified', control: { select: 'script-select', choices: SCRIPT_CHOICES } },
  // true if both scripts are being learned; false if only `script` is, and
  // the other one is kept out of sight. Chosen with the script.
  bothScripts: { default: false },
  // Which reading is shown and expected where a word is pronounced
  // differently in Taiwan: 'mainland' or 'taiwan': that one, with the other
  // shown beside it and its tones accepted too; 'mainlandOnly': the mainland
  // one, and Taiwan readings are kept out of sight.
  pronunciation: {
    default: 'mainlandOnly',
    control: { select: 'pronunciation-select', choices: ['mainlandOnly', 'taiwan', 'mainland'] },
  },
  // How readings are shown: 'pinyin', 'zhuyin', 'zhuyinPinyin' or
  // 'pinyinZhuyin', both with the one named first (readingStyle.js; the
  // owner, 2026-10-26).
  readingStyle: { default: 'pinyin', control: { select: 'reading-style-select', choices: READING_STYLES } },
  // The card types switched on.
  enabledTypes: {
    default: CARD_TYPES,
    control: { checkboxes: 'data-card-type', choices: CARD_TYPES, note: 'card-types-note' },
  },
  // Which words also get cards for reading them in the script their cards
  // are not in (otherScript.js): 'off', 'different' (those that look really
  // different, not by a radical or a stroke or two) or 'all'.
  otherScript: {
    default: 'off',
    control: { select: 'other-script-select', choices: ['off', 'different', 'all'] },
    shows: 'other-script-types',
  },
  // The kinds of those cards. Meaning and pinyin at first; tone and writing
  // are there to switch on (the owner, 2026-11-09).
  otherScriptTypes: {
    default: ['meaning', 'pinyin'],
    control: { checkboxes: 'data-other-script-type', choices: CARD_TYPES, note: 'other-script-types-note' },
  },
  // Which cards sentences have (sentences.js).
  sentenceReading: { default: true, control: { checkbox: 'sentence-reading-checkbox' } },
  sentenceWriting: { default: 'word', control: { select: 'sentence-writing-select', choices: ['word', 'sentence', 'off'] } },
  // true to make cards from a word's example sentence when the word is
  // learned in Learn, in its deck (main.js; the owner, 2026-11-04). On by
  // default since 2026-12-14 (the owner), for everyone who has not changed
  // it; the first sentence added explains itself (main.js).
  addExampleSentences: { default: true, control: { checkbox: 'example-sentences-checkbox' } },
  // How much of a dictionary entry is filled in as a word's meaning
  // (proposeMeaning in dictionary.js).
  meaningDetail: {
    default: DEFAULT_MEANING_DETAIL,
    control: { select: 'meaning-detail-select', choices: MEANING_DETAILS },
  },
  // true to show whether a word is a noun, a verb … beside its meaning
  // (partOfSpeechLabel.js; the owner, 2026-12-24).
  partsOfSpeech: { default: true, control: { checkbox: 'parts-of-speech-checkbox' } },

  // ---- Daily study ----

  newWordsPerDay: { default: DEFAULT_NEW_WORDS_PER_DAY, control: { number: 'new-words-input', min: 0, max: 50 } },
  // true for a page on a grammar pattern now and then among the new words in
  // Learn (grammarLesson.js; the owner, 2026-12-29: on by default). Only in
  // the test copy so far (GRAMMAR_SHOWN in grammarPage.js).
  grammarInLearn: { default: true, control: { checkbox: 'grammar-checkbox' }, shows: 'grammar-from' },
  // The level grammar begins at in Learn, for a learner past the basics:
  // 'start' for the beginning, or 'hsk 2', 'tbcl 3' (startFrom in grammar.js;
  // the owner, 2026-12-30). The panel offers those of one list of levels
  // (grammarSetting.js).
  grammarFrom: { default: 'start', control: { select: 'grammar-from-select', choices: ['start', 'hsk 2', 'hsk 3', 'hsk 4', 'hsk 5', 'tbcl 2', 'tbcl 3', 'tbcl 4', 'tbcl 5'] } },
  // 'four': Again, Hard, Good, Easy; 'two': Wrong and Right, Right recorded
  // as Good (gradeButtons in scheduler.js). The owner, 2026-10-20, after
  // tester 3.
  gradeButtons: { default: 'four', control: { select: 'grade-buttons-select', choices: ['four', 'two'] } },
  // How likely a card should still be remembered when it comes back
  // (setTargetRetention in scheduler.js; the owner, 2026-10-27).
  targetRetention: { default: DEFAULT_TARGET_RETENTION, control: { select: 'retention-select', choices: TARGET_RETENTIONS } },
  // true to ask, on opening Review with many cards to do, whether to review
  // all or a set number (review.js; the owner, 2026-10-22).
  reviewStart: { default: true, control: { checkbox: 'review-start-checkbox' } },
  // true to show how many cards are left beside the kind of card in Review
  // (review.js; the owner, 2026-12-29).
  cardsLeft: { default: true, control: { checkbox: 'cards-left-checkbox' } },
  // true to teach a word before it is first written from memory (tones,
  // tracing; lesson.js).
  lessons: { default: true, control: { checkbox: 'lessons-checkbox' } },
  // How many times a card has to be forgotten to be pointed out as a leech
  // (leeches.js).
  leechLapses: { default: DEFAULT_LEECH_LAPSES, control: { number: 'leech-input', min: MIN_LEECH_LAPSES, max: MAX_LEECH_LAPSES } },
  // 'flag' to only point a leech out, 'suspend' to also suspend the card when
  // it becomes one.
  leechAction: { default: 'flag', control: { select: 'leech-action-select', choices: ['flag', 'suspend'] } },
  // true to trace a writing leech's missed characters once, with a way to
  // remember them, before grading it (cardLeechHelp.js; the owner, 2026-12-01).
  traceLeeches: { default: true, control: { checkbox: 'trace-leeches-checkbox' } },
  // true to work on at most leechesPerDay leeches a day, counted by leeches
  // missed; the rest wait until the other cards are done and aren't traced
  // (leeches.js, session.js; the owner, 2026-12-10).
  leechBudget: { default: true, control: { checkbox: 'leech-budget-checkbox' }, enables: 'leeches-per-day-input' },
  leechesPerDay: {
    default: DEFAULT_LEECHES_PER_DAY,
    control: { number: 'leeches-per-day-input', min: MIN_LEECHES_PER_DAY, max: MAX_LEECHES_PER_DAY },
  },
  // true to count a streak of days studied (streak.js): the streak screen and
  // its line at the end of Review.
  streaks: { default: true, control: { checkbox: 'streaks-checkbox' }, shows: 'streak-goal' },
  // How many cards reviewed, or words learned, make a day count for it.
  streakCards: { default: DEFAULT_STREAK_CARDS, control: { number: 'streak-cards-input', min: 1, max: MAX_STREAK_CARDS } },
  streakWords: { default: DEFAULT_STREAK_WORDS, control: { number: 'streak-words-input', min: 1, max: MAX_STREAK_WORDS } },

  // ---- Writing ----

  // true to keep your own strokes on screen when writing, false to replace
  // each correct stroke with the printed one. Saved as 'rawSquigs' before the
  // setting was renamed; a device that still has it under the old name keeps
  // its choice.
  rawInput: {
    from: (stored) => stored('rawSquigs') ?? true,
    control: { select: 'handwriting-select', choices: { raw: { rawInput: true }, snap: { rawInput: false } } },
  },
  // true to show how many strokes a character has ("3/7") in Review too; it
  // is always shown in Learn and Free practice. Off by default, since it is a
  // hint (the owner, 2026-10-15).
  strokeCountInReview: { default: false, control: { checkbox: 'stroke-count-checkbox' } },
  // true to show the number of mistakes on the status line while writing;
  // tester 4 (2026-10-21) didn't like seeing it (the owner, 2026-10-22: a
  // setting, on by default).
  mistakeCount: { default: true, control: { checkbox: 'mistake-count-checkbox' } },
  // How a character written with a hint is judged (judgeChar in session.js).
  hintCountsAs: { default: 'missed', control: { select: 'hint-select', choices: ['missed', 'hard'] } },

  // ---- Look and sound ----

  // 'auto' is as the device is set, where the browser can tell; light
  // otherwise (theme.js).
  theme: { default: 'auto', control: { radios: 'settings-theme', choices: ['light', 'dark', 'auto'] } },
  // 'system' is the device's own, 'dyslexic' OpenDyslexic (font.js).
  font: { default: 'system', control: { select: 'font-select', choices: ['system', 'dyslexic'] } },
  // 'auto' to speak a word by itself when its answer shows and when the
  // loudspeaker is tapped, 'tap' for the loudspeaker only, 'off' for no sound
  // and no loudspeaker (speech.js).
  sound: { default: 'auto', control: { select: 'sound-select', choices: ['auto', 'tap', 'off'] }, shows: 'volume-setting' },
  // How loud words are spoken, from 0 (silent) to 1 (as loud as the device is
  // set).
  volume: { default: 1, control: { percent: 'volume-input' } },

  // ---- Chosen elsewhere, not in the panel ----

  // The characters the learner said they know ("I know 大: don't trace it
  // again" while tracing a leech; the owner, 2026-12-08): never traced in a
  // leech of several characters, and counted as written well in finding what
  // makes a leech (howCharDoes in leeches.js). A character as written, so 學
  // and 学 are apart.
  knownChars: { default: [] },
  // false once the grammar cards were taken out of Review, which is offered
  // with grammarInLearn off, and means something only then (grammarSetting.js).
  grammarCards: { default: true },
  // The levels the Grammar list is sorted by: 'hsk' or 'tbcl' (Taiwan's), as
  // chosen on the list or in Settings (grammarSetting.js); '' until then
  // (levelsFor in grammar.js).
  grammarLevels: { default: '' },
  // The ID of the deck studied in Learn, or '' for all words. Chosen at the
  // top of Learn.
  studyDeck: { default: '' },
  // The IDs of the decks reviewed in Review, as many as ticked (each with the
  // decks inside it), [] for all words; '#other-cards' among them for the
  // cards in the other script of every word (review.js). Chosen at the top of
  // Review. They start as the deck studied (both were this one setting until
  // 2026-11-10).
  reviewDecks: { from: (stored) => (stored('studyDeck') ? [stored('studyDeck')] : []) },
};

// The settings as they are, from the records of the `settings` store
// ([{ key, value }]): { key: value }. One not stored is as in `current`, if
// given, else its default.
export function settingsFrom(records, current = null) {
  const values = new Map(records.map(({ key, value }) => [key, value]));
  const settings = {};
  for (const [key, { default: usual, from }] of Object.entries(SETTINGS)) {
    if (values.has(key)) {
      settings[key] = values.get(key);
    } else if (current) {
      settings[key] = current[key];
    } else {
      settings[key] = from ? from((other) => values.get(other)) : usual;
    }
  }
  return settings;
}

// What a control's choices set, as [option, { key: value }] pairs; an option
// is the text its element has as its value.
function choicesOf(key, { choices }) {
  return Array.isArray(choices) ? choices.map((value) => [String(value), { [key]: value }]) : Object.entries(choices);
}

// The options of a select, radio buttons or checkboxes.
export function optionsOf(control) {
  return choicesOf('', control).map(([option]) => option);
}

// The option that shows the settings as they are; '' if none does.
export function optionFor(key, control, settings) {
  const found = choicesOf(key, control).find(([, values]) => Object.entries(values).every(([name, value]) => settings[name] === value));
  return found ? found[0] : '';
}

// What choosing an option changes: { key: value }.
export function settingsForOption(key, control, option) {
  return Object.fromEntries(choicesOf(key, control))[option];
}

// Whatever was typed, a whole number in the allowed range; `current` if it
// is no number.
export function wholeNumber(typed, { min, max }, current) {
  const number = Math.round(Number(typed));
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : current;
}
