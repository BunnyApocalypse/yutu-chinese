// Settings: what they are, their defaults, and the panel for changing them.
// They are kept in the database's `settings` store, one record per setting.

import { getSetting, setSetting } from './db.js';
import { DEFAULT_MEANING_DETAIL } from './dictionary.js';
import { CARD_TYPES, DEFAULT_NEW_WORDS_PER_DAY } from './session.js';
import {
  DEFAULT_LEECH_LAPSES,
  MIN_LEECH_LAPSES,
  MAX_LEECH_LAPSES,
  DEFAULT_LEECHES_PER_DAY,
  MIN_LEECHES_PER_DAY,
  MAX_LEECHES_PER_DAY,
} from './leeches.js';
import { speak } from './speech.js';
import { setTheme } from './theme.js';
import { setFont } from './font.js';
import { setReadingStyle } from './readingStyle.js';
import { closeOnTapBeside } from './dialogs.js';
import {
  DEFAULT_STREAK_CARDS,
  DEFAULT_STREAK_WORDS,
  MAX_STREAK_CARDS,
  MAX_STREAK_WORDS,
} from './streak.js';
import { TARGET_RETENTIONS, DEFAULT_TARGET_RETENTION, setTargetRetention } from './scheduler.js';
import { LANGUAGE_NAMES, language, setLanguage, formatPercent, t } from './text.js';

const MAX_NEW_WORDS_PER_DAY = 50;

// elements: the panel's parts:
//   panel, openButton, closeButton, scriptSelect, pronunciationSelect,
//   readingStyleSelect,
//   handwritingSelect, themeRadios (the three choices of look), lessonsCheckbox, traceLeechesCheckbox, strokeCountCheckbox,
//   mistakeCountCheckbox, partsOfSpeechCheckbox, fontSelect, languageSelect, reviewStartCheckbox,
//   exampleSentencesCheckbox,
//   hintSelect, newWordsInput, gradeButtonsSelect, retentionSelect,
//   meaningDetailSelect,
//   typeCheckboxes (a list of the four checkboxes; each has a
//   data-card-type attribute saying which type it is),
//   otherScriptLegend, otherScriptHint, otherScriptSelect, otherScriptTypes
//   (the box holding otherScriptCheckboxes, each with a
//   data-other-script-type attribute)
// onChange: called after any setting changes
//
// Returns an object whose properties are the current settings:
// A new device starts out learning simplified only, with mainland
// pronunciation only: the owner's choice (2026-10-13) of what suits most
// learners, to whom a "Taiwan reading" box would only be confusing. The
// introduction asks about all of it straight away.
//
//   script:         'traditional' or 'simplified': the script cards are
//                   shown and written in
//   bothScripts:    true if both scripts are being learned; false if only
//                   `script` is, and the other one is kept out of sight
//   pronunciation:  which reading is shown and expected where a word is
//                   pronounced differently in Taiwan:
//                   'mainland' or 'taiwan': that one, with the other shown
//                   beside it and its tones accepted too
//                   'mainlandOnly': the mainland one, and Taiwan readings
//                   are kept out of sight
//   readingStyle:   how readings are shown: 'pinyin' (the default),
//                   'zhuyin', 'zhuyinPinyin' or 'pinyinZhuyin', both with
//                   the one named first (readingStyle.js; the owner,
//                   2026-10-26)
//   rawInput:      true to keep your own strokes on screen when writing,
//                   false to replace each correct stroke with the printed one
//   theme:          'auto' (the default: as the device is set, where the
//                   browser can tell; light otherwise), 'light' or 'dark'
//                   (see theme.js); belongs to the device
//   font:           'system' (the default: the device's own) or 'dyslexic'
//                   (OpenDyslexic; see font.js)
//   meaningDetail:  'first', 'everyday' or 'all': how much of a dictionary
//                   entry is filled in as a word's meaning (see
//                   proposeMeaning in dictionary.js)
//   reviewStart:    true (the default) to ask, on opening Review with many
//                   cards to do, whether to review all or a set number
//                   (review.js; the owner, 2026-10-22)
//   addExampleSentences: true to make cards from a word's example sentence
//                   when the word is learned in Learn, in its deck (main.js;
//                   the owner, 2026-11-04). On by default since
//                   2026-12-14 (the owner), for everyone who has not
//                   changed it; the first sentence added explains itself
//                   (main.js).
//   partsOfSpeech:  true (the default) to show whether a word is a noun, a
//                   verb … beside its meaning (partOfSpeechLabel.js; the
//                   owner, 2026-12-24)
//   lessons:        true to teach a word before it is first written from
//                   memory (tones, tracing; see review.js)
//   traceLeeches:   true to trace a writing leech's missed characters once,
//                   with a way to remember them, before grading it
//                   (review.js; the owner, 2026-12-01). On by default.
//   knownChars:     the characters the learner said they know ("I know 大:
//                   don't trace it again" while tracing a leech; the owner,
//                   2026-12-08): never traced in a leech of several
//                   characters, and counted as written well in finding what
//                   makes a leech (howCharDoes in leeches.js). A character
//                   as written, so 學 and 学 are apart. Follows the learner
//                   to their other devices.
//   strokeCountInReview: true to show how many strokes a character has
//                   ("3/7") in Review too; it is always shown in Learn and
//                   Free practice. Off by default, since it is a hint (the
//                   owner, 2026-10-15).
//   mistakeCount:   true (the default) to show the number of mistakes on
//                   the status line while writing; tester 4 (2026-10-21)
//                   didn't like seeing it (the owner, 2026-10-22: a
//                   setting, on by default)
//   gradeButtons:   'four' (the default: Again, Hard, Good, Easy) or 'two'
//                   (Wrong and Right, Right recorded as Good; gradeButtons in
//                   scheduler.js). The owner, 2026-10-20, after tester 3.
//   targetRetention: how likely a card should still be remembered when it
//                   comes back, 0.8, 0.85, 0.9 (the default) or 0.95
//                   (setTargetRetention in scheduler.js; the owner,
//                   2026-10-27). Follows the learner to their other devices.
//   hintCountsAs:   'missed' (the default) or 'hard': how a character
//                   written with a hint is judged (judgeChar in session.js)
//   newWordsPerDay: a number
//   sound:          'auto' (the default) to speak a word by itself when
//                   its answer shows and when the loudspeaker is tapped,
//                   'tap' for the loudspeaker only, 'off' for no sound and
//                   no loudspeaker (see speech.js)
//   volume:         how loud words are spoken, from 0 (silent) to 1 (as loud
//                   as the device is set); belongs to the device
//   sentenceReading, sentenceWriting: which cards sentences have (see
//                   sentences.js): true or false, and 'word', 'sentence'
//                   or 'off'
//   leechLapses:    how many times a card has to be forgotten to be pointed
//                   out as a leech (see leeches.js)
//   leechAction:    'flag' to only point a leech out, 'suspend' to also
//                   suspend the card when it becomes one
//   leechBudget, leechesPerDay: true (the default) to work on at most
//                   leechesPerDay (10) leeches a day, counted by leeches
//                   missed; the rest wait until the other cards are done and
//                   aren't traced (leeches.js, session.js; the owner,
//                   2026-12-10). Follow the learner to their other devices.
//   streaks:        true to count a streak of days studied (streak.js): the
//                   streak screen and its line at the end of Review
//   streakCards, streakWords: how many cards reviewed, or words learned, make
//                   a day count for the streak
//   enabledTypes:   the card types switched on, e.g. ['meaning', 'writing']
//   otherScript:    which words also get cards for reading them in the
//                   script their cards are not in (otherScript.js): 'off',
//                   'different' (those that look really different, not by a
//                   radical or a stroke or two) or 'all'
//   otherScriptTypes: the kinds of those cards: 'meaning' and 'pinyin' (the
//                   default), 'tone', 'writing'; at least one
//   studyDeck:      the ID of the deck studied in Learn, or '' for all
//                   words. Chosen at the top of Learn, not in the panel.
//   reviewDecks:    the IDs of the decks reviewed in Review, as many as
//                   ticked (each with the decks inside it), [] for all
//                   words; '#other-cards' among them for the cards in the
//                   other script of every word (review.js). Chosen at the
//                   top of Review.
// and two functions:
//   change(key, value): saves a setting and tells the rest of the app (the
//                       introduction sets them so)
//   reload():           reads them all again, after syncing brought some
//                       from another device (syncControl.js), and tells the
//                       rest of the app if any changed
export async function createSettings(elements, onChange) {
  const {
    panel,
    openButton,
    closeButton,
    scriptSelect,
    pronunciationSelect,
    readingStyleSelect,
    handwritingSelect,
    themeRadios,
    lessonsCheckbox,
    traceLeechesCheckbox,
    strokeCountCheckbox,
    mistakeCountCheckbox,
    partsOfSpeechCheckbox,
    fontSelect,
    languageSelect,
    reviewStartCheckbox,
    exampleSentencesCheckbox,
    hintSelect,
    gradeButtonsSelect,
    retentionSelect,
    meaningDetailSelect,
    newWordsInput,
    leechInput,
    leechActionSelect,
    leechBudgetCheckbox,
    leechesPerDayInput,
    streaksCheckbox,
    streakCardsInput,
    streakWordsInput,
    streakGoal,
    soundSelect,
    volumeInput,
    sentenceReadingCheckbox,
    sentenceWritingSelect,
    typeCheckboxes,
    otherScriptLegend,
    otherScriptHint,
    otherScriptSelect,
    otherScriptTypes,
    otherScriptCheckboxes,
  } = elements;

  // Review's decks start as the deck studied (both were this one setting
  // until 2026-11-10).
  const studyDeck = await getSetting('studyDeck', '');
  const settings = {
    script: await getSetting('script', 'simplified'),
    bothScripts: await getSetting('bothScripts', false),
    pronunciation: await getSetting('pronunciation', 'mainlandOnly'),
    readingStyle: await getSetting('readingStyle', 'pinyin'),
    // Saved as 'rawSquigs' before the setting was renamed; a device that still
    // has it under the old name keeps its choice.
    rawInput: await getSetting('rawInput', await getSetting('rawSquigs', true)),
    theme: await getSetting('theme', 'auto'),
    font: await getSetting('font', 'system'),
    lessons: await getSetting('lessons', true),
    traceLeeches: await getSetting('traceLeeches', true),
    knownChars: await getSetting('knownChars', []),
    reviewStart: await getSetting('reviewStart', true),
    addExampleSentences: await getSetting('addExampleSentences', true),
    strokeCountInReview: await getSetting('strokeCountInReview', false),
    partsOfSpeech: await getSetting('partsOfSpeech', true),
    mistakeCount: await getSetting('mistakeCount', true),
    hintCountsAs: await getSetting('hintCountsAs', 'missed'),
    gradeButtons: await getSetting('gradeButtons', 'four'),
    targetRetention: await getSetting('targetRetention', DEFAULT_TARGET_RETENTION),
    meaningDetail: await getSetting('meaningDetail', DEFAULT_MEANING_DETAIL),
    newWordsPerDay: await getSetting('newWordsPerDay', DEFAULT_NEW_WORDS_PER_DAY),
    leechLapses: await getSetting('leechLapses', DEFAULT_LEECH_LAPSES),
    leechAction: await getSetting('leechAction', 'flag'),
    leechBudget: await getSetting('leechBudget', true),
    leechesPerDay: await getSetting('leechesPerDay', DEFAULT_LEECHES_PER_DAY),
    streaks: await getSetting('streaks', true),
    streakCards: await getSetting('streakCards', DEFAULT_STREAK_CARDS),
    streakWords: await getSetting('streakWords', DEFAULT_STREAK_WORDS),
    sound: await getSetting('sound', 'auto'),
    volume: await getSetting('volume', 1),
    sentenceReading: await getSetting('sentenceReading', true),
    sentenceWriting: await getSetting('sentenceWriting', 'word'),
    enabledTypes: await getSetting('enabledTypes', CARD_TYPES),
    otherScript: await getSetting('otherScript', 'off'),
    // Meaning and pinyin at first; tone and writing are there to switch on
    // (the owner, 2026-11-09).
    otherScriptTypes: await getSetting('otherScriptTypes', ['meaning', 'pinyin']),
    studyDeck,
    reviewDecks: await getSetting('reviewDecks', studyDeck ? [studyDeck] : []),
  };
  // "Follow device theme" needs nothing: the style sheet does that by itself.
  setTheme(settings.theme);
  setFont(settings.font);
  setReadingStyle(settings.readingStyle);
  setTargetRetention(settings.targetRetention);

  // Shows the current settings in the panel's controls.
  function fillPanel() {
    // The Script list has four choices, for the two settings together.
    scriptSelect.value = settings.bothScripts ? `both-${settings.script}` : settings.script;
    pronunciationSelect.value = settings.pronunciation;
    readingStyleSelect.value = settings.readingStyle;
    handwritingSelect.value = settings.rawInput ? 'raw' : 'snap';
    for (const radio of themeRadios) {
      radio.checked = radio.value === settings.theme;
    }
    lessonsCheckbox.checked = settings.lessons;
    traceLeechesCheckbox.checked = settings.traceLeeches;
    reviewStartCheckbox.checked = settings.reviewStart;
    exampleSentencesCheckbox.checked = settings.addExampleSentences;
    strokeCountCheckbox.checked = settings.strokeCountInReview;
    mistakeCountCheckbox.checked = settings.mistakeCount;
    partsOfSpeechCheckbox.checked = settings.partsOfSpeech;
    fontSelect.value = settings.font;
    hintSelect.value = settings.hintCountsAs;
    gradeButtonsSelect.value = settings.gradeButtons;
    retentionSelect.value = String(settings.targetRetention);
    meaningDetailSelect.value = settings.meaningDetail;
    newWordsInput.value = settings.newWordsPerDay;
    leechInput.value = settings.leechLapses;
    leechActionSelect.value = settings.leechAction;
    leechBudgetCheckbox.checked = settings.leechBudget;
    leechesPerDayInput.value = settings.leechesPerDay;
    // The number matters only with the budget on.
    leechesPerDayInput.disabled = !settings.leechBudget;
    streaksCheckbox.checked = settings.streaks;
    streakCardsInput.value = settings.streakCards;
    streakWordsInput.value = settings.streakWords;
    // How much makes a day count matters only with streaks on.
    streakGoal.hidden = !settings.streaks;
    soundSelect.value = settings.sound;
    volumeInput.value = Math.round(settings.volume * 100);
    // Volume matters only with sound on (letting go of it plays a word).
    volumeInput.closest('.setting').hidden = settings.sound === 'off';
    sentenceReadingCheckbox.checked = settings.sentenceReading;
    sentenceWritingSelect.value = settings.sentenceWriting;
    for (const checkbox of typeCheckboxes) {
      checkbox.checked = settings.enabledTypes.includes(checkbox.dataset.cardType);
    }
    // Named after the script the cards are not in, which the Script
    // setting just above decides.
    const simplifiedIsOther = settings.script === 'traditional';
    otherScriptLegend.innerHTML = simplifiedIsOther
      ? t('settings.otherScriptLegendSimplified')
      : t('settings.otherScriptLegendTraditional');
    otherScriptHint.innerHTML = simplifiedIsOther
      ? t('settings.otherScriptHintSimplified')
      : t('settings.otherScriptHintTraditional');
    otherScriptSelect.value = settings.otherScript;
    otherScriptTypes.hidden = settings.otherScript === 'off';
    for (const checkbox of otherScriptCheckboxes) {
      checkbox.checked = settings.otherScriptTypes.includes(checkbox.dataset.otherScriptType);
    }
  }

  // quiet: true to save it without telling the screen (onChange), which
  // would start the card on screen over (review.refresh): for a setting
  // changed from a card, whose effect begins with the next one.
  async function change(key, value, { quiet = false } = {}) {
    settings[key] = value;
    // The look changes at once, before the setting is saved.
    if (key === 'theme') {
      setTheme(value);
    }
    if (key === 'font') {
      setFont(value);
    }
    if (key === 'readingStyle') {
      setReadingStyle(value);
    }
    if (key === 'targetRetention') {
      setTargetRetention(value);
    }
    await setSetting(key, value);
    if (!quiet) {
      onChange();
    }
  }

  scriptSelect.addEventListener('change', async () => {
    // Both halves of the choice are set before either is saved, so nothing
    // that looks at the settings meanwhile sees one without the other.
    const both = scriptSelect.value.startsWith('both-');
    settings.bothScripts = both;
    settings.script = scriptSelect.value.replace('both-', '');
    await setSetting('bothScripts', both);
    await change('script', settings.script);
    // "Also learn to read …" names the other script.
    fillPanel();
  });
  pronunciationSelect.addEventListener('change', () =>
    change('pronunciation', pronunciationSelect.value),
  );
  readingStyleSelect.addEventListener('change', () => change('readingStyle', readingStyleSelect.value));

  handwritingSelect.addEventListener('change', () =>
    change('rawInput', handwritingSelect.value === 'raw'),
  );

  for (const radio of themeRadios) {
    radio.addEventListener('change', () => change('theme', radio.value));
  }

  lessonsCheckbox.addEventListener('change', () => change('lessons', lessonsCheckbox.checked));

  traceLeechesCheckbox.addEventListener('change', () => change('traceLeeches', traceLeechesCheckbox.checked));

  reviewStartCheckbox.addEventListener('change', () => change('reviewStart', reviewStartCheckbox.checked));

  exampleSentencesCheckbox.addEventListener('change', () =>
    change('addExampleSentences', exampleSentencesCheckbox.checked),
  );

  strokeCountCheckbox.addEventListener('change', () =>
    change('strokeCountInReview', strokeCountCheckbox.checked),
  );

  mistakeCountCheckbox.addEventListener('change', () => change('mistakeCount', mistakeCountCheckbox.checked));

  partsOfSpeechCheckbox.addEventListener('change', () => change('partsOfSpeech', partsOfSpeechCheckbox.checked));

  fontSelect.addEventListener('change', () => change('font', fontSelect.value));

  // The language is not kept in the database but by the browser for this
  // device (src/text.js), and the app starts again in it. Each is named in
  // itself and marked with its own lang, for screen readers.
  for (const [code, name] of Object.entries(LANGUAGE_NAMES)) {
    const option = new Option(name, code);
    option.lang = code;
    languageSelect.append(option);
  }
  languageSelect.value = language === 'pseudo' ? 'en' : language;
  languageSelect.addEventListener('change', () => setLanguage(languageSelect.value));

  hintSelect.addEventListener('change', () => change('hintCountsAs', hintSelect.value));
  gradeButtonsSelect.addEventListener('change', () => change('gradeButtons', gradeButtonsSelect.value));

  // The choices are written as the language writes a percentage.
  for (const target of TARGET_RETENTIONS) {
    retentionSelect.append(new Option(formatPercent(target), String(target)));
  }
  retentionSelect.addEventListener('change', () => change('targetRetention', Number(retentionSelect.value)));

  meaningDetailSelect.addEventListener('change', () =>
    change('meaningDetail', meaningDetailSelect.value),
  );

  // A "?" beside a setting shows its explanation: while a mouse is over it,
  // and on a tap or click until the next one (a finger cannot hover). Which
  // explanation is the button's, its aria-controls attribute says.
  for (const helpButton of panel.querySelectorAll('.help-button')) {
    const hint = document.getElementById(helpButton.getAttribute('aria-controls'));
    let pinned = false;
    const showHint = (shown) => {
      hint.hidden = !shown;
      helpButton.setAttribute('aria-expanded', String(shown));
    };
    helpButton.addEventListener('click', () => {
      pinned = !pinned;
      showHint(pinned);
    });
    // Pointer events cover mouse, finger and pen; pointerType says which.
    helpButton.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') {
        showHint(true);
      }
    });
    helpButton.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') {
        showHint(pinned);
      }
    });
  }

  newWordsInput.addEventListener('change', () => {
    // Whatever was typed, end up with a whole number in the allowed range.
    const typed = Math.round(Number(newWordsInput.value));
    const value = Number.isFinite(typed) ? Math.min(MAX_NEW_WORDS_PER_DAY, Math.max(0, typed)) : settings.newWordsPerDay;
    newWordsInput.value = value;
    change('newWordsPerDay', value);
  });

  leechActionSelect.addEventListener('change', () => change('leechAction', leechActionSelect.value));
  soundSelect.addEventListener('change', () => {
    volumeInput.closest('.setting').hidden = soundSelect.value === 'off';
    change('sound', soundSelect.value);
  });
  sentenceReadingCheckbox.addEventListener('change', () => change('sentenceReading', sentenceReadingCheckbox.checked));
  sentenceWritingSelect.addEventListener('change', () => change('sentenceWriting', sentenceWritingSelect.value));
  // "change" comes when the slider is let go of. A word is spoken then, so
  // the new volume can be heard against whatever else is playing.
  volumeInput.addEventListener('change', async () => {
    await change('volume', Number(volumeInput.value) / 100);
    if (settings.sound === 'off') {
      return;
    }
    speak({ simplified: '中文', traditional: '中文', pinyin: 'Zhong1wen2' }, 'Zhong1wen2', 'mainland', settings.volume);
  });

  leechInput.addEventListener('change', () => {
    const typed = Math.round(Number(leechInput.value));
    const value = Number.isFinite(typed)
      ? Math.min(MAX_LEECH_LAPSES, Math.max(MIN_LEECH_LAPSES, typed))
      : settings.leechLapses;
    leechInput.value = value;
    change('leechLapses', value);
  });

  leechBudgetCheckbox.addEventListener('change', () => {
    leechesPerDayInput.disabled = !leechBudgetCheckbox.checked;
    change('leechBudget', leechBudgetCheckbox.checked);
  });

  leechesPerDayInput.addEventListener('change', () => {
    const typed = Math.round(Number(leechesPerDayInput.value));
    const value = Number.isFinite(typed)
      ? Math.min(MAX_LEECHES_PER_DAY, Math.max(MIN_LEECHES_PER_DAY, typed))
      : settings.leechesPerDay;
    leechesPerDayInput.value = value;
    change('leechesPerDay', value);
  });

  streaksCheckbox.addEventListener('change', () => {
    streakGoal.hidden = !streaksCheckbox.checked;
    change('streaks', streaksCheckbox.checked);
  });
  // Whatever was typed, a whole number from 1 up to the largest allowed.
  const streakNumber = (input, key, max) =>
    input.addEventListener('change', () => {
      const typed = Math.round(Number(input.value));
      const value = Number.isFinite(typed) ? Math.min(max, Math.max(1, typed)) : settings[key];
      input.value = value;
      change(key, value);
    });
  streakNumber(streakCardsInput, 'streakCards', MAX_STREAK_CARDS);
  streakNumber(streakWordsInput, 'streakWords', MAX_STREAK_WORDS);

  for (const checkbox of typeCheckboxes) {
    checkbox.addEventListener('change', () => {
      const enabled = typeCheckboxes.filter((box) => box.checked).map((box) => box.dataset.cardType);
      // With no card type on there would be nothing to review; ticked
      // again, with a line saying so (it looked like a broken tap).
      document.getElementById('card-types-note').hidden = enabled.length > 0;
      if (enabled.length === 0) {
        checkbox.checked = true;
        return;
      }
      change('enabledTypes', enabled);
    });
  }

  otherScriptSelect.addEventListener('change', () => {
    otherScriptTypes.hidden = otherScriptSelect.value === 'off';
    change('otherScript', otherScriptSelect.value);
  });
  for (const checkbox of otherScriptCheckboxes) {
    checkbox.addEventListener('change', () => {
      const chosen = otherScriptCheckboxes
        .filter((box) => box.checked)
        .map((box) => box.dataset.otherScriptType);
      // None at all is what "No words" above is for.
      document.getElementById('other-script-types-note').hidden = chosen.length > 0;
      if (chosen.length === 0) {
        checkbox.checked = true;
        return;
      }
      change('otherScriptTypes', chosen);
    });
  }

  // ---- One group at a time ----
  //
  // The panel shows one group of settings at a time (the owner, 2026-10-16,
  // from a tester's suggestion; until then each group folded away). On a
  // narrow screen it opens on the list of groups, a tap on one shows only
  // that group, and "‹ Settings" goes back to the list. On a wide screen the
  // list stays at the side, and the first group is shown to begin with.
  // `data-view` on the panel ('list' or 'group') tells the style sheet which
  // to show on a narrow screen.
  const wide = window.matchMedia('(min-width: 720px)');
  const navButtons = [...panel.querySelectorAll('#settings-nav button')];
  const groups = [...panel.querySelectorAll('.settings-group')];
  const backButton = panel.querySelector('#settings-back');
  const title = panel.querySelector('#settings-title');

  // Shows the group with this ID, or the list if it is null.
  function showGroup(id) {
    for (const group of groups) {
      group.hidden = group.id !== id;
    }
    for (const button of navButtons) {
      button.setAttribute('aria-current', String(button.dataset.group === id));
    }
    panel.dataset.view = id === null ? 'list' : 'group';
    // "‹ Settings" in place of the title, on a narrow screen inside a group.
    const inGroup = id !== null && !wide.matches;
    backButton.hidden = !inGroup;
    title.hidden = inGroup;
    panel.scrollTop = 0;
  }

  for (const button of navButtons) {
    button.addEventListener('click', () => showGroup(button.dataset.group));
  }
  backButton.addEventListener('click', () => showGroup(null));
  // Turning a tablet can make the screen wide or narrow while it is open.
  wide.addEventListener('change', () => {
    const shown = groups.find((group) => !group.hidden);
    showGroup(shown ? shown.id : wide.matches ? groups[0].id : null);
  });

  // showModal() opens a <dialog> on top of the page and dims the rest.
  openButton.addEventListener('click', () => {
    fillPanel();
    showGroup(wide.matches ? groups[0].id : null);
    panel.showModal();
    // Focus on the first group, not on Done at the top, so that a keyboard
    // user's Enter just after opening doesn't close the panel again
    // (run-through pass 7). A tap doesn't show a focus ring for it.
    navButtons[0].focus();
  });
  closeButton.addEventListener('click', () => panel.close());
  // A tap beside the panel closes it too (dialogs.js).
  closeOnTapBeside(panel);

  // A setting not saved here (none from another device either) keeps what
  // it has: syncing only ever adds or changes settings, never deletes them.
  async function reload() {
    let changed = false;
    for (const key of Object.keys(settings).filter((name) => typeof settings[name] !== 'function')) {
      const value = await getSetting(key, settings[key]);
      if (JSON.stringify(value) !== JSON.stringify(settings[key])) {
        settings[key] = value;
        changed = true;
      }
    }
    if (changed) {
      setTheme(settings.theme);
      setFont(settings.font);
      setReadingStyle(settings.readingStyle);
      setTargetRetention(settings.targetRetention);
      fillPanel();
      onChange();
    }
  }

  fillPanel();
  settings.change = change;
  settings.reload = reload;
  return settings;
}
