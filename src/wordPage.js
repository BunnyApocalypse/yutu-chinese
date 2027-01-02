// The word page: everything about one word or character, to read, not to
// change. Its characters and reading, with a loudspeaker; its meaning; a
// learning note and an example sentence, where there are any; and how each
// of its characters is built. The parts of the characters can be tapped,
// which opens their page in turn; so can the words of the example sentence,
// through a small popup with the word's reading and meaning first (a tester
// tapped one by accident, 2026-10-14; the popup since 2026-10-15).
//
// A page can be about a word in your words or about anything else that was
// tapped: then it shows what the dictionary has.
//
// The notes (data/notes/) and the dictionary of how characters are built
// (data/makemeahanzi/) are separate files, fetched the first time a page is
// opened and saved for offline use with the other big files.

import { formatPinyin, wordId } from './wordList.js';
import { showReading } from './readingStyle.js';
import { scriptFor } from './words.js';
import { langFor, fillMixed, fillReading } from './lang.js';
import { t } from './text.js';
import { closeOnTapBeside } from './dialogs.js';
import { readingsFor, describeReading } from './tones.js';
import { parseNotes, noteFor, sentenceWords } from './notes.js';
import { structureOf, soundClue, storedReading } from './characters.js';
import { loadTips, loadCharacters } from './characterAids.js';
import { wordLinkFor, wordTipFor, fillWordLink } from './leechHelp.js';
import { loadOwnTips, saveOwnCharTip, saveOwnWordTip, cleanTip } from './ownTips.js';
import { askOwnTip } from './ownTipDialog.js';
import { deckTree, readyMadeDeck, isReadyMadeGroup } from './decks.js';
import { fillDeckSelect } from './decksPanel.js';
import { deckButtonFor } from './deckChooser.js';
import { speak, hasSentenceRecording } from './speech.js';
import { withSentenceListen } from './sentenceListen.js';
import { isRadical } from './radicals.js';
import { isSentence, sentenceId } from './sentences.js';
import { isDictionaryMeaning, proposeMeaning } from './dictionary.js';
import { wordsWithCharacter } from './wordsWithCharacter.js';
import { measureWordsOf } from './measureWords.js';
import { loadMeasureWords } from './measureWordsLoader.js';
import { loadPartsOfSpeech, partOfSpeechLabel } from './partOfSpeechLabel.js';
import { createGrammarPage } from './grammarPage.js';
import { isPatternCard } from './grammar.js';

// Every notes file there is: { path: address }. ("?url" makes Vite hand us
// each file's address instead of its contents.)
const NOTE_URLS = import.meta.glob('../data/notes/*.tsv', { query: '?url', import: 'default', eager: true });

const byId = (id) => document.getElementById(id);
const isHan = (char) => /\p{Script=Han}/u.test(char);

function element(tag, className, text) {
  const made = document.createElement(tag);
  if (className) {
    made.className = className;
  }
  if (text !== undefined) {
    made.textContent = text;
  }
  return made;
}

// Sets the page up.
//
// getWords, getDecks, getSettings: what the Decks tab has read
// lookUp(characters): a promise for the dictionary's entries for some
//                     characters (see lookUp in dictionary.js); [] if none
// edit(word):         opens the word's pop-up panel, to change it
// addSentence(sentence, deckId): adds an example sentence to a deck as a
//                     thing to study (see sentences.js); returns a promise,
//                     resolved once it is saved (the rest of the app reads
//                     it afresh after), for { result, word }: 'added', 'put
//                     in deck' or 'already there', and the sentence's record
// addEntry(entry, deckId): adds a dictionary entry to a deck as one of your
//                     words (the Words tab's dictionary, 2026-10-15); returns a
//                     promise for 'added', 'put in deck' or 'already there'
// learnNow(wordId, deckId): "Learn it now" for a word just added from the
//                     dictionary: the word first in line, and Learn opened
//                     on that deck
// isLearned(word):    true once the word has been through Learn (or has a card)
// defaultDeckId():    the deck first offered for that and for a sentence
// remove(word):       asks, then removes the word; true if it was removed
// practice(word):     opens Free practice with the word
// repeatLesson(word): goes through the lesson of a word already learned
//                     again, as practice (main.js)
// learnWordNow(word): "Learn it now" for a word still waiting: first in
//                     line, and Learn opened on a deck it is in
// canPractice():      false where leaving for it would lose something
//                     (Review and Learn): "Practice" is not offered, and
//                     the deck boxes do not open their deck
// showDeck(deckId, word): opens the Decks tab on that deck's page, the way
//                     back going to this word's page
// showCards(word):    fills in the part of the page that has the word's
//                     cards and which of them are suspended
// readyLists():       a promise for the HSK 3.0 and TOCFL lists, read
//                     ({ 'hsk-2025': entries, tocfl: entries }, each [] if it
//                     could not be had), for the words a character is used in
//
// Returns { open(word), openText(characters), openEntry(entry) }.
// Numbers the explanations of the boxes beside "Learning tips", so that each
// has an id of its own for its box's aria-controls (noteHeading).
let noteBadgeCount = 0;

export function createWordPage({
  getWords,
  getDecks,
  getSettings,
  lookUp,
  splitWords,
  likeliestEntry,
  edit,
  remove,
  ownTipSaved,
  addSentence,
  getCards,
  setGrammarLevels,
  learnPattern,
  addEntry,
  learnNow,
  isLearned,
  defaultDeckId,
  practice,
  repeatLesson,
  learnWordNow,
  canPractice,
  showDeck,
  showCards,
  readyLists,
}) {
  const dialog = byId('word-page');
  // The part that scrolls, and inside it what this file fills in. (Under
  // that, for one of the learner's words, are its cards: showCards.)
  const scroller = byId('word-page-body');
  const body = byId('word-page-content');
  const cardsPart = byId('word-page-cards');
  const backButton = byId('word-page-back');
  const editButton = byId('word-page-edit');
  const practiceButton = byId('word-page-practice');
  const removeButton = byId('word-page-remove');
  // The bar at the page's bottom edge for adding a dictionary word (showAdding).
  const addBar = byId('word-page-add');
  const lessonButton = byId('word-page-lesson');

  // Beside Practice (tester 2's R6; the owner, 2026-10-18): a word or
  // radical learned can go through its lesson again, and one still waiting
  // is offered its lesson in Learn. Not for a sentence (its lesson is only
  // met in Learn's queue, 2026-11-22; not built from its page), nor in
  // Review or Learn (canPractice). `learnNowAbove`: the page already
  // has "Learn it now" at its top (a word just added).
  function showLessonButton(word, learnNowAbove = false) {
    const learned = word && isLearned(word);
    lessonButton.textContent = t(learned ? 'page.repeatLesson' : 'page.learnItNow');
    lessonButton.hidden = !word || isSentence(word) || !canPractice() || (!learned && learnNowAbove);
  }

  // The big files, fetched once. A file that cannot be fetched is left out:
  // the page then simply has less on it.
  let notesPromise = null;
  function loadNotes() {
    notesPromise =
      notesPromise ||
      Promise.all(
        Object.values(NOTE_URLS).map((url) =>
          fetch(url)
            .then((response) => response.text())
            .catch(() => ''),
        ),
      ).then((texts) => parseNotes(texts.join('\n')));
    return notesPromise;
  }
  // The tips and Make Me a Hanzi's characters: loadTips and loadCharacters,
  // shared with tracing a leech (characterAids.js).

  // The pages gone through to get to this one, for the Back button. Each is
  // what open() or openText() was given.
  let trail = [];
  // What the page on screen is about: { word } for one of your words,
  // otherwise { text, entries } with what the dictionary has for it.
  let shown = null;

  const region = () => (getSettings().pronunciation === 'taiwan' ? 'taiwan' : 'mainland');

  // A round button with a loudspeaker on it that speaks `word` when tapped.
  function loudspeaker(word, reading) {
    const button = element('button', 'icon-button');
    button.type = 'button';
    button.title = t('page.hearIt');
    button.setAttribute('aria-label', t('page.hearIt'));
    // The same picture as the loudspeaker in Review (index.html).
    button.innerHTML = byId('listen-button').innerHTML;
    // A sentence is spoken only from its recording: no loudspeaker without
    // one (the owner, 2026-12-14).
    if (isSentence(word)) {
      button.hidden = true;
      hasSentenceRecording(word.simplified).then((has) => {
        button.hidden = !has;
      });
    }
    button.addEventListener('click', async () => {
      const spoken = await speak(word, reading, region(), getSettings().volume);
      // Another word was asked to be spoken meanwhile: that one is heard.
      if (spoken === 'overtaken') {
        return;
      }
      button.dataset.spoken = String(spoken);
      button.classList.toggle('no-sound', !spoken);
    });
    return button;
  }

  // The text between two words of a sentence, in three: punctuation that
  // must not begin a line (closing marks, at the start), the rest, and
  // opening quotes and brackets that must not end one (at the end).
  const NO_BREAK_AROUND = /^([，。、；：？！…）」』”’》〉】,.;:?!)\]]*)([\s\S]*?)([（「『“‘《〈【(\[]*)$/;

  // A meaning longer than this, in letters, is cut on a word's page until
  // "Show all" is tapped: about five lines on a phone.
  const LONG_MEANING = 160;

  // A word of yours written like this, in either script, if there is one.
  const wordWritten = (text) =>
    getWords().find((word) => word.simplified === text || word.traditional === text) || null;

  // ---- The parts of the page ----

  // Puts a sentence into `line` with each of its words a button that shows
  // the word's popup (peek); punctuation is plain text. `pinyin` is the
  // sentence's, which says where its words begin and end and how each is
  // read there (sentenceWords).
  //
  // Punctuation never begins a line, nor does an opening quote end one, as
  // in any Chinese text: "，" or "。" is kept on one line with the word
  // before it, and "「" with the word after it (a span that doesn't wrap).
  // Without this the browser may break between a word's button and the
  // punctuation after it.
  function fillSentence(line, sentence, pinyin) {
    // An opening quote or bracket, waiting for the word after it.
    let opening = '';
    for (const piece of sentenceWords(sentence, pinyin)) {
      if (Array.from(piece.text).some(isHan)) {
        const button = element('button', 'sentence-word', piece.text);
        button.type = 'button';
        // Not a tap on the card's face too, as in noteWordButton.
        button.addEventListener('pointerup', (event) => event.stopPropagation());
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          peek(button, piece);
        });
        if (opening) {
          const together = element('span', 'nowrap', opening);
          together.append(button);
          line.append(together);
          opening = '';
        } else {
          line.append(button);
        }
        continue;
      }
      const [, closing, rest, opens] = piece.text.match(NO_BREAK_AROUND);
      if (closing && line.lastChild?.nodeType === Node.ELEMENT_NODE) {
        // The word before and the punctuation after it, in one span.
        const previous = line.lastChild;
        const together = previous.classList.contains('nowrap') ? previous : element('span', 'nowrap');
        if (together !== previous) {
          previous.replaceWith(together);
          together.append(previous);
        }
        together.append(closing);
      } else if (closing) {
        line.append(closing);
      }
      if (rest) {
        line.append(rest);
      }
      opening += opens;
    }
    if (opening) {
      line.append(opening);
    }
  }

  // The characters, big, in the script or scripts being learned. For a
  // sentence, `sentencePinyin` is its pinyin, and its words can be tapped
  // as those of an example sentence can (the owner, 2026-10-18).
  function showHeading(forms, reading, other, speakable, sentencePinyin = null) {
    const settings = getSettings();
    const heading = element('div', 'page-heading');
    const shownForms = settings.bothScripts
      ? [...new Set([forms[settings.script], forms[settings.script === 'traditional' ? 'simplified' : 'traditional']])]
      : [forms.own];
    shownForms.forEach((form, index) => {
      const characters = element('p', index === 0 ? 'page-word' : 'page-word second');
      // The first form names the pop-up for a screen reader (its
      // aria-labelledby in index.html); only one heading is up at a time.
      // It is also the page's heading, so that a screen reader moving by
      // headings finds the word before "Learning tips" (run-through pass 7).
      if (index === 0) {
        characters.id = 'word-page-title';
        characters.setAttribute('role', 'heading');
        characters.setAttribute('aria-level', '2');
      }
      if (sentencePinyin === null) {
        characters.textContent = form;
      } else {
        fillSentence(characters, form, sentencePinyin);
      }
      // A sentence is shown smaller than a word, so that it fits.
      characters.classList.toggle('long', Array.from(form).length > 6);
      // Tells the browser which regional font to use.
      characters.lang = form === forms.traditional ? 'zh-Hant-TW' : 'zh-Hans-CN';
      heading.append(characters);
    });
    const line = element('div', 'page-reading');
    const readingElement = element('span', 'entry-pinyin');
    fillReading(readingElement, reading);
    line.append(readingElement);
    // (A radical with no reading has nothing to speak: see radicals.js.)
    if (settings.sound !== 'off' && speakable) {
      line.append(loudspeaker(speakable.word, speakable.reading));
    }
    heading.append(line);
    if (other) {
      const otherElement = element('p', 'hint');
      fillReading(otherElement, other);
      heading.append(otherElement);
    }
    return heading;
  }

  // A small box saying how far to trust a text (✓ or AI), and the
  // explanation it shows: while a mouse is over the box, and on a tap until
  // the next one, like the "?" in Settings. `kind`: 'checked' (✓, a person
  // read it), 'ai-checked' (an AI model checked it: a solid border) or
  // 'unchecked' (a dashed border). Returns [box, explanation]; the
  // explanation starts hidden and goes wherever the caller puts it.
  function trustBadge(label, ariaLabel, meaning, kind) {
    const explanation = element('p', 'hint note-badge-text', meaning);
    noteBadgeCount += 1;
    explanation.id = `note-badge-text-${noteBadgeCount}`;
    explanation.hidden = true;

    const badge = element('button', `note-badge ${kind}`, label);
    badge.type = 'button';
    badge.setAttribute('aria-label', ariaLabel);
    badge.setAttribute('aria-controls', explanation.id);
    badge.setAttribute('aria-expanded', 'false');
    let pinned = false;
    const show = (shown) => {
      explanation.hidden = !shown;
      badge.setAttribute('aria-expanded', String(shown));
    };
    badge.addEventListener('click', () => {
      pinned = !pinned;
      show(pinned);
    });
    // Pointer events cover mouse, finger and pen; pointerType says which.
    badge.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') {
        show(true);
      }
    });
    badge.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') {
        show(pinned);
      }
    });
    return [badge, explanation];
  }

  // "Learning tips" with a small box beside it saying how far to trust the
  // note (the owner, 2026-10-25; data/notes/README.md): ✓ only when a
  // native speaker has read it; AI in a solid box when an AI model checked
  // it (`judged`: every fact on how characters were built, came about or
  // are read found in Wiktionary, CC-CEDICT or Taiwan's Ministry of
  // Education dictionary and checked against it by a second AI model,
  // which also read the rest for mistakes; with `wikipedia` too, its
  // history also checked against Wikipedia: the dynasty names, the owner,
  // 2026-11-05; or the older `sources` check); AI in a dashed box when
  // nothing checked it (the owner, 2026-10-29). What it means shows while a mouse is over the box, and on
  // a tap until the next one, like the "?" in Settings.
  // Returns the heading and the explanation under it.
  function noteHeading(note) {
    const native = note.checks.includes('native');
    const sources = note.checks.includes('sources');
    const aiChecked = sources || note.checks.includes('judged');
    const kind = native ? 'checked' : aiChecked ? 'ai-checked' : 'unchecked';
    let meaning = 'page.noteUnchecked';
    if (native && sources) meaning = 'page.noteNativeAndSources';
    else if (native) meaning = 'page.noteNative';
    else if (sources) meaning = 'page.noteSources';
    else if (note.checks.includes('judged')) meaning = note.checks.includes('wikipedia') ? 'page.noteJudgedWikipedia' : 'page.noteJudged';
    else if (!note.example) meaning = 'page.noteUncheckedNoSentence';

    const LABELS = { checked: 'page.noteCheckedLabel', 'ai-checked': 'page.noteAiCheckedLabel', unchecked: 'page.noteUncheckedLabel' };
    const [badge, explanation] = trustBadge(
      native ? '✓' : t('page.noteBadgeAi'),
      t(LABELS[kind]),
      t(meaning),
      kind,
    );
    const heading = element('h3', 'note-heading', t('page.learningTips'));
    heading.append(badge);
    return [heading, explanation];
  }

  // The learning note and the example sentence. `forms`: the page's word in
  // both scripts, which is the word to fill in if the sentence is studied.
  // `script`: the script the page's word is in, which the note's Chinese is
  // shown in too (the owner, 2026-10-29).
  function showNote(note, forms, script) {
    const settings = getSettings();
    const section = element('section', 'page-section');
    section.append(...noteHeading(note));
    // A plain word may have only an example sentence, its note empty (the
    // owner, 2026-10-29: no filler).
    if (note.note[script]) {
      const noteText = element('p', 'page-note');
      tappableText(noteText, note.note[script], script);
      section.append(noteText);
    }

    // A note about a part of a character has no example sentence.
    if (!note.example) {
      return section;
    }

    const scripts = settings.bothScripts
      ? [settings.script, settings.script === 'traditional' ? 'simplified' : 'traditional']
      : [settings.script];
    const sentences = [...new Set(scripts.map((script) => note.example[script]))];
    sentences.forEach((sentence, index) => {
      const line = element('p', 'page-sentence');
      const traditional = sentence === note.example.traditional;
      line.lang = traditional ? 'zh-Hant-TW' : 'zh-Hans-CN';
      // With the sentence in both scripts, each says which it is (the owner,
      // 2026-10-15: in English only, as English and Chinese were too busy).
      // The label is English inside a line marked as Chinese (lang.js).
      if (sentences.length > 1) {
        const label = element('span', 'sentence-script', traditional ? 'trad.' : 'simp.');
        label.lang = 'en';
        line.append(label);
      }
      // Each word of the sentence can be tapped.
      fillSentence(line, sentence, note.example.pinyin);
      // Its recording's loudspeaker at the end of the first line only.
      section.append(index === 0 ? withSentenceListen(line, note.example.simplified, settings) : line);
    });
    section.append(element('p', 'page-pinyin', note.example.pinyin), element('p', 'page-english', note.example.english));

    // The sentence can be studied too: it goes into a deck, in both scripts.
    // Once it is one of yours, a line saying so in place of the way to add
    // it (tester 2, 2026-10-17: a live Add for a sentence already added was
    // puzzling; the owner chose this on 2026-10-18). Putting it in another
    // deck too is then done from the deck's page.
    const studied = () => getWords().find((word) => word.id === sentenceId(note.example.traditional));
    if (studied()) {
      section.append(sentenceStudiedLine(studied()));
      return section;
    }
    const adding = element('div', 'page-add-sentence');
    const { deckSelect, deckButton } = deckChooser('page.deckForSentence', shown.word);
    // Worded so that it is plain a card is made (the owner, 2026-10-14:
    // "Study this sentence in" did not say so), and that it is the sentence
    // being added, not the word (tester 4, 2026-10-21).
    const addButton = element('button', 'small', t('page.addSentence'));
    addButton.type = 'button';
    const said = element('p', 'note');
    addButton.addEventListener('click', async () => {
      const { result, word } = await addSentence(
        {
          traditional: note.example.traditional,
          simplified: note.example.simplified,
          pinyin: note.example.pinyin,
          definition: note.example.english,
          cloze: { traditional: forms.traditional, simplified: forms.simplified },
        },
        deckSelect.value,
      );
      adding.replaceWith(sentenceStudiedLine(word));
      said.textContent = result === 'added' ? t('page.sentenceAdded') : '';
    });
    adding.append(element('span', '', t('page.makeCardsIn')), deckButton, addButton);
    section.append(adding, said);
    return section;
  }

  // The decks a word is in, each in a box, as "HSK 3.0 › Level 1 › Family";
  // null if it is in none. Under a word's heading, and under an example
  // sentence that is one of your words.
  //
  // "Deck:" before them, since a box alone did not say what it was (the
  // owner, 2026-10-18: a deck named "Chinese 中文" under a sentence could
  // read as a label of its language). A tap on a box opens that deck's
  // page, except where leaving would lose a card or lesson (Review and
  // Learn, as for "Practice"): there they are plain boxes.
  function deckChips(word) {
    const rows = deckTree(getDecks()).filter(({ deck }) => (word.decks || []).includes(deck.id));
    if (rows.length === 0) {
      return null;
    }
    const chips = element('div', 'page-chips');
    chips.append(element('span', 'chips-label', t(rows.length > 1 ? 'page.decks' : 'page.deck')));
    const canLeave = canPractice();
    // (A deck's name has no script of its own: the learner's is taken.)
    for (const { deck, label } of rows) {
      const chip = element(canLeave ? 'button' : 'span', canLeave ? 'chip chip-button' : 'chip');
      fillMixed(chip, label, getSettings().script);
      if (canLeave) {
        chip.type = 'button';
        chip.title = t('page.openDeck');
        chip.addEventListener('click', () => {
          dialog.close();
          showDeck(deck.id, word);
        });
      }
      chips.append(chip);
    }
    return chips;
  }

  // For an example sentence that is one of your words: its decks, in boxes
  // as under a word's heading (the owner, 2026-10-18, in place of a line of
  // text). `word` is the sentence. A sentence in no deck shows nothing.
  function sentenceStudiedLine(word) {
    const chips = deckChips(word) || element('div');
    chips.classList.add('page-sentence-studied');
    return chips;
  }

  // A chooser of the deck to add something to, with the deck first offered
  // (defaultDeckId) chosen: a button opening the panel of decks
  // (deckButtonFor in deckChooser.js), and the drop-down list, not on the
  // page, that holds the choice. Returns { deckSelect, deckButton }. Only the learner's own decks are offered:
  // the decks of the ready-made lists are those lists' words. (If there are
  // no others, the ready-made lists and their levels, without the groups
  // inside the levels: see fillDeckSelect.)
  //
  // For a word's example sentence (`word`, the learner's word), the decks
  // the word is in are offered too, and chosen to begin with: the
  // ready-made group it is in, else its level, else a deck of the learner's
  // own (the owner, 2026-10-18: the sentence of a level's word belongs in
  // its group, the one way into a ready-made deck besides its own page).
  function deckChooser(titleKey, word = null) {
    const deckSelect = element('select');
    const withButton = () => ({
      deckSelect,
      deckButton: deckButtonFor(deckSelect, { titleKey, script: () => getSettings().script }),
    });
    const own = getDecks().filter((deck) => !readyMadeDeck(deck.id));
    const stored = new Set(getDecks().map((deck) => deck.id));
    const wordDecks = (word?.decks || []).filter((id) => stored.has(id));
    const readyMade = wordDecks.filter((id) => readyMadeDeck(id));
    if (readyMade.length > 0) {
      // Each with its whole path ("TOCFL Novice 1 › Family"), in tree order.
      const offered = new Set([...own.map((deck) => deck.id), ...readyMade]);
      deckSelect.replaceChildren(
        ...deckTree(getDecks())
          .filter(({ deck }) => offered.has(deck.id))
          .map(({ deck, label: name }) => {
            const option = element('option', '', name);
            option.value = deck.id;
            // As fillDeckSelect gives them, for the panel.
            option.dataset.name = deck.name;
            if (deck.parentId) {
              option.dataset.parent = deck.parentId;
            }
            return option;
          }),
      );
      deckSelect.value = readyMade.find(isReadyMadeGroup) || readyMade[0];
      return withButton();
    }
    fillDeckSelect(deckSelect, own.length > 0 ? own : getDecks(), []);
    const preferred = wordDecks[0] || defaultDeckId();
    if ([...deckSelect.options].some((option) => option.value === preferred)) {
      deckSelect.value = preferred;
    }
    return withButton();
  }

  // For a word that is not one of yours: a way to add it to a deck (the
  // owner, 2026-10-15), in place of being told to type it on a deck's page.
  // In the bar at the page's bottom edge, always in view, "Add to my words"
  // with the deck beside it (tester 4, 2026-10-21, added the example
  // sentence under the tip, its Add the one in view, and took it for the
  // word; the owner chose this, B of two, 2026-10-22). Returns what goes in
  // the bar.
  // The word gets the dictionary's meaning as a word typed on a deck's page
  // does (addEntry). With several readings, the one to add is chosen; the
  // first is the one tapped in the Words tab, or else the likeliest.
  function showAdding(entries) {
    const adding = element('div', 'page-add-word-row');
    let readingSelect = null;
    if (entries.length > 1) {
      readingSelect = element('select', 'deck-select');
      readingSelect.setAttribute('aria-label', t('page.whichReading'));
      entries.forEach((entry, index) => {
        // An option can't hold a marked part, so zhuyin marks the whole of it.
        const option = element('option', '', showReading(entry.pinyin));
        if (/[\u3105-\u312f]/u.test(option.textContent)) {
          option.lang = langFor('traditional');
        }
        option.value = String(index);
        readingSelect.append(option);
      });
    }
    const { deckSelect, deckButton } = deckChooser('page.deckForWord');
    // "Add 生 to my words", naming what is added (the owner, 2026-12-06: on a
    // character's page, under its list of words, "Add to my words" could be
    // taken for adding those), when that fits; "Add to my words" otherwise
    // (shortenAddLabel).
    const script = getSettings().script;
    const addButton = element('button', 'small primary');
    fillMixed(addButton, t('page.addWordToMyWords', { word: entries[0][script] || entries[0].traditional }), script);
    addButton.type = 'button';
    shortenAddLabel(adding, addButton, deckButton);
    const said = element('p', 'note');
    said.setAttribute('role', 'status');
    addButton.addEventListener('click', async () => {
      const entry = entries[readingSelect ? Number(readingSelect.value) : 0];
      addButton.disabled = true;
      const result = await addEntry(entry, deckSelect.value);
      const word = getWords().find((own) => own.id === wordId(entry));
      if (result === 'already there' || !word) {
        said.textContent = t('page.alreadyInDeck');
        addButton.disabled = false;
        return;
      }
      // Now one of your words: its own page, with its cards, and "Learn it
      // now" at its top (show).
      if (dialog.open) {
        trail[trail.length - 1] = { word, addedTo: deckSelect.value };
        show({ word, addedTo: deckSelect.value });
      }
    });
    adding.append(addButton, ...(readingSelect ? [readingSelect] : []), deckButton);
    return [adding, said];
  }

  // Back to the short "Add to my words" once the bar is drawn, if the label
  // naming the word did not fit: it put part of the bar on a line of its own,
  // or cut the deck's name short (the owner chose a label that leaves the
  // deck's name room on a phone, 2026-10-22). Looked at again on the next
  // frame until the bar is on the screen.
  function shortenAddLabel(row, button, deckButton, tries = 0) {
    requestAnimationFrame(() => {
      if (tries > 30) {
        return;
      }
      const box = button.getBoundingClientRect();
      if (!row.isConnected || box.height === 0) {
        shortenAddLabel(row, button, deckButton, tries + 1);
        return;
      }
      // On one line, every part starts above the button's bottom edge (they
      // are centered, so not all at the same height).
      const wrapped = [...row.children].some((part) => part.getBoundingClientRect().top >= box.bottom);
      const cut = [button, deckButton, ...deckButton.querySelectorAll('*')].some((part) => part.scrollWidth > part.clientWidth + 1);
      if (wrapped || cut) {
        button.textContent = t('page.addToMyWords');
      }
    });
  }

  // How each character is built, and a way to remember it. `chars`: the
  // characters to show, written in `script` (for marking them as Chinese,
  // lang.js); `tips`: from parseTips.
  // `wordTip`: for a word of several characters with a word tip
  // (data/word-tips/), { link, tip } from wordLinkFor and wordTipFor; else null.
  // Each character's card is marked with its character (data-char), for the
  // line of the words it is used in, put there later (fillWordsWith).
  // Your own way to remember a character or a word (ownTips.js; the owner,
  // 2026-12-10): a box like a tip's, with "Yours" for the AI box and
  // "Change" under it; where there is none, a quiet "✎ Write your own way to
  // remember 學". Either opens the pop-up (ownTipDialog.js), and the part is
  // drawn again with what was saved.
  //   name:  the character or word, as shown
  //   own:   the learner's tip kept now, or ''
  //   idea:  the AI tip or Make Me a Hanzi's line shown on the page, or ''
  //   save:  (text) → a promise for the tip as kept now, or null if nothing
  //          was saved (the same as before, or the default)
  function ownTipPart({ name, script, own, idea, save }) {
    const holder = element('div', 'own-tip-holder');
    const edit = async () => {
      const text = await askOwnTip({ name, script, idea, current: own });
      if (text === null) {
        return;
      }
      const kept = await save(text);
      if (kept !== null) {
        own = kept;
        draw();
      }
    };
    const draw = () => {
      if (own) {
        const box = element('div', 'character-tip own-tip');
        const heading = element('p', 'character-tip-heading');
        const badge = element('span', 'note-badge own-badge', t('ownTip.badge'));
        badge.title = t('ownTip.badgeLabel');
        heading.append(element('strong', '', t('page.rememberIt')), badge);
        const text = element('p', 'character-tip-text');
        tappableText(text, own, script);
        const change = element('button', 'link-button', t('ownTip.change'));
        change.type = 'button';
        change.setAttribute('aria-label', t('ownTip.edit', { name }));
        change.addEventListener('click', edit);
        box.append(heading, text, change);
        holder.replaceChildren(box);
      } else {
        const add = element('button', 'link-button own-tip-add');
        add.type = 'button';
        fillMixed(add, `✎ ${t('ownTip.edit', { name })}`, script);
        add.addEventListener('click', edit);
        holder.replaceChildren(add);
      }
    };
    draw();
    return holder;
  }

  // own: optional, the learner's own ways to remember (ownTipPart):
  //   { tips }: Map character → their tip (loadOwnTips)
  //   { word, name }: one of their words of several characters, and how it
  //   is written here, for the word's own
  function showCharacters(characters, tips, chars, single, script, wordTip = null, own = null) {
    // Text with Chinese in it, its Chinese words to be tapped for the popup,
    // as in a learning note (the owner, 2026-12-06: the characters a tip or
    // a meaning names, 巾 or 刂, can be looked up where they are).
    const mixed = (tag, className, text) => {
      const made = element(tag, className);
      tappableText(made, text, script);
      return made;
    };
    const section = element('section', 'page-section');
    section.append(element('h3', '', t(single ? 'page.howBuilt' : 'page.characters')));
    // Your own for the word, before its tip: one of your words only, since
    // it is kept on the word (ownTip).
    if (own?.word) {
      let word = own.word;
      section.append(
        ownTipPart({
          name: own.name,
          script,
          own: word.ownTip || '',
          idea: wordTip?.tip || '',
          save: async (text) => {
            const saved = await saveOwnWordTip(word, text, wordTip?.tip || '');
            if (!saved) {
              return null;
            }
            word = saved;
            ownTipSaved(saved);
            return saved.ownTip || '';
          },
        }),
      );
    }
    // A way to remember which characters make up the word, before each
    // character's own (the owner, 2026-12-04): the characters' meanings in
    // one line, as Review shows them for a leech of the word, and the tip
    // under it. Only on a word that has a tip.
    if (wordTip) {
      const box = element('div', 'character-tip word-tip');
      const [badge, explanation] = trustBadge(t('page.noteBadgeAi'), t('page.noteUncheckedLabel'), t('page.wordTipUnchecked'), 'unchecked');
      const heading = element('p', 'character-tip-heading');
      heading.append(element('strong', '', t('page.rememberIt')), badge);
      const link = element('p', 'word-tip-link');
      fillWordLink(link, wordTip.link, script, { showSyllable: (syllable) => showReading(syllable) });
      const text = mixed('p', 'character-tip-text', wordTip.tip);
      box.append(heading, explanation, link, text);
      section.append(box);
    }
    let any = Boolean(wordTip || own?.word);
    for (const char of chars) {
      const structure = structureOf(characters, char);
      if (!structure) {
        continue;
      }
      any = true;
      const card = element('div', 'character-card');
      if (!single) {
        const big = element('button', 'character-big', char);
        big.type = 'button';
        big.lang = langFor(script);
        big.addEventListener('click', () => go({ text: char }));
        // Make Me a Hanzi's readings ("zhōng"), in zhuyin too if so chosen.
        const readings = structure.pinyin.map((reading) => {
          const stored = storedReading(reading);
          return stored ? showReading(stored) : reading;
        });
        const about = mixed('p', '', `${readings.join(', ')}  ${structure.definition}`);
        const top = element('div', 'character-top');
        top.append(big, about);
        card.append(top);
      }
      if (structure.parts.length > 0) {
        const parts = element('div', 'character-parts');
        for (const { part, role } of structure.parts) {
          const button = element('button', `part ${role || ''}`.trim());
          button.type = 'button';
          const partCharacter = element('span', 'part-character', part);
          partCharacter.lang = langFor(script);
          button.append(partCharacter);
          if (role) {
            // "meaning" or "sound": what this part does in the character.
            button.append(element('span', 'part-role', t(role === 'meaning' ? 'page.roleMeaning' : 'page.roleSound')));
          }
          button.addEventListener('click', () => go({ text: part }));
          parts.append(button);
        }
        card.append(parts);
      }
      const KINDS = {
        'sound-meaning': structure.hint
          ? t('page.soundMeaningHint', { hint: structure.hint })
          : t('page.soundMeaning'),
        // The dictionary's gloss for these two kinds is often a way of
        // seeing the character more than its history, and is worded so.
        meaning: structure.hint ? t('page.oneWayToSee', { hint: structure.hint.replace(/\.$/, '') }) : '',
        picture: structure.hint ? t('page.pictureHint', { hint: structure.hint.replace(/\.$/, '') }) : t('page.picture'),
      };
      const tip = tips.get(char);
      if (KINDS[structure.kind]) {
        card.append(mixed('p', 'hint', KINDS[structure.kind]));
      }
      // How far the sound part still helps with the reading: many have
      // drifted since the characters were made (soundClue).
      const clue = soundClue(characters, char);
      if (clue) {
        const said = {
          part: clue.part,
          partReading: showReading(clue.partReading),
          character: char,
          reading: showReading(clue.reading),
        };
        const SOUND_TEXTS = {
          same: 'page.sound.same',
          tone: 'page.sound.tone',
          rhyme: 'page.sound.rhyme',
          close: 'page.sound.close',
          changed: 'page.sound.changed',
        };
        card.append(mixed('p', 'hint', t(SOUND_TEXTS[clue.how], said)));
      }
      // A way to remember it, with where it really came from first, if told
      // (the owner, 2026-10-27: under Make Me a Hanzi's line, which is human
      // work, never in its place). Marked as written by an AI model, with
      // the same box as a learning note.
      if (tip) {
        const box = element('div', 'character-tip');
        const [badge, explanation] = trustBadge(t('page.noteBadgeAi'), t('page.noteUncheckedLabel'), t('page.tipUnchecked'), 'unchecked');
        const heading = element('p', 'character-tip-heading');
        heading.append(element('strong', '', t('page.rememberIt')), badge);
        const text = mixed('p', 'character-tip-text', [tip.origin, tip.tip].filter(Boolean).join(' '));
        box.append(heading, explanation, text);
        card.append(box);
      }
      // Your own, under the tip (or Make Me a Hanzi's line, the idea where
      // there is no tip).
      if (own?.tips) {
        const idea = tip ? [tip.origin, tip.tip].filter(Boolean).join(' ') : KINDS[structure.kind] || '';
        card.append(
          ownTipPart({
            name: char,
            script,
            own: own.tips.get(char) || '',
            idea,
            save: async (text) => ((await saveOwnCharTip(char, text, idea)) ? cleanTip(text, idea) : null),
          }),
        );
      }
      card.dataset.char = char;
      section.append(card);
    }
    return any ? section : null;
  }

  // ---- Words a character is used in (wordsWithCharacter.js) ----
  //
  // The owner chose this from pictures, 2026-12-05 (C of three,
  // local/drafts/word-page-sources-and-words/): a line under each character
  // of a word, and the whole list on the character's own page.

  // A word of the list, to tap: one of yours opens its page, a list word
  // the dictionary's page with that reading first.
  function wordWithButton(found, script, className) {
    const own = Boolean(found.id);
    const button = element('button', className, found[script] || found.traditional);
    button.type = 'button';
    button.lang = langFor(script);
    button.addEventListener('click', () =>
      go(own ? { word: found } : { text: found[script] || found.traditional, entry: found }),
    );
    return button;
  }

  // Under a character of a word of several: "Also in 學生、生日、醫生…" and
  // "All words with 生 (74)", which opens the character's page at its list.
  // `found`: from wordsWithCharacter, with the page's word, so the count is
  // what the character's page lists; `forms`: the page's word, left out of
  // the few shown. Null if the character is in no other word.
  function wordsWithLine(char, found, script, forms) {
    const all = [...found.own, ...found.listed];
    const words = all.filter((each) => each.traditional !== forms.traditional && each.simplified !== forms.simplified);
    if (words.length === 0) {
      return null;
    }
    const line = element('p', 'hint words-with-line');
    line.append(`${t('page.alsoIn')} `);
    const few = words.slice(0, 4);
    few.forEach((each, index) => {
      if (index > 0) {
        line.append('、');
      }
      line.append(wordWithButton(each, script, 'note-word'));
    });
    if (words.length > few.length) {
      line.append('…');
    }
    const allButton = element('button', 'link-button words-with-all');
    allButton.type = 'button';
    fillMixed(allButton, t('page.allWordsWith', { character: char, count: all.length }), script);
    allButton.addEventListener('click', () => go({ text: char, showWords: true }));
    const part = element('div', 'words-with');
    part.append(line, allButton);
    return part;
  }

  // One row: the word, its reading, a short meaning (your own for your
  // words; the dictionary's first for a list word, looked up here).
  async function wordWithRow(found, script) {
    const row = element('li');
    const own = Boolean(found.id);
    let meaning = own ? found.definition : '';
    if (!own) {
      const entries = await lookUp(found.traditional);
      const entry = entries.find((each) => each.pinyin === found.pinyin) || entries.find((each) => each.traditional === found.traditional);
      meaning = entry ? proposeMeaning(entry.meanings, 'first') : found.meaning || '';
    }
    const reading = element('span', 'entry-pinyin', showReading(found.pinyin, Array.from(found.traditional)));
    const said = element('span', 'words-with-meaning');
    fillMixed(said, meaning, script);
    row.append(wordWithButton(found, script, 'words-with-word'), reading, said);
    return row;
  }

  async function wordWithRows(words, script) {
    const list = element('ul', 'words-with-rows');
    list.append(...(await Promise.all(words.map((each) => wordWithRow(each, script)))));
    return list;
  }

  // How many list words show before "Show more".
  const LISTED_AT_FIRST = 8;

  // On a character's own page: "Words with 生", your words, then the lists'
  // words, the first few and "Show more". Null if there are none.
  async function wordsWithSection(char, found, script) {
    if (found.own.length + found.listed.length === 0) {
      return null;
    }
    const section = element('section', 'page-section words-with-section');
    const heading = element('h3');
    fillMixed(heading, t('page.wordsWith', { character: char }), script);
    section.append(heading);
    if (found.own.length > 0) {
      section.append(element('p', 'hint words-with-heading', t('page.yourWords')), await wordWithRows(found.own, script));
    }
    if (found.listed.length > 0) {
      section.append(
        element('p', 'hint words-with-heading', t('page.fromLists')),
        await wordWithRows(found.listed.slice(0, LISTED_AT_FIRST), script),
      );
      const rest = found.listed.slice(LISTED_AT_FIRST);
      if (rest.length > 0) {
        const more = element('button', 'link-button words-with-more', t('page.showMoreWords', { count: rest.length }));
        more.type = 'button';
        more.addEventListener('click', async () => {
          more.disabled = true;
          more.replaceWith(await wordWithRows(rest, script));
        });
        section.append(more);
      }
    }
    return section;
  }

  // Puts in the words each character is used in, once the lists are there
  // (read with the dictionary, so usually at once after the first page).
  // Only on the page it was worked out for (`showing`, from show). Not on a
  // sentence's page: a line under each of its characters was too much, and
  // slow (300 ms at tablet speed for 12 characters, 2026-12-06).
  // data-words-with on the dialog says it is done, for the browser tests.
  async function fillWordsWith(showing, { word, chars, single, forms, script, section, slot, scrollTo }) {
    const done = () => {
      if (showing === pagesShown) {
        dialog.dataset.wordsWith = 'done';
      }
    };
    if ((word && isSentence(word)) || chars.length === 0) {
      done();
      return;
    }
    const lists = await readyLists();
    if (showing !== pagesShown) {
      return;
    }
    const foundFor = (char) => wordsWithCharacter(char, { own: getWords(), lists, script });
    if (single && slot) {
      const list = await wordsWithSection(chars[0], foundFor(chars[0]), script);
      if (showing !== pagesShown) {
        return;
      }
      if (list) {
        slot.replaceWith(list);
        // Come from "All words with 生": to the list straight away.
        if (scrollTo) {
          list.scrollIntoView({ block: 'start' });
        }
      }
    } else if (section) {
      for (const card of section.querySelectorAll('.character-card[data-char]')) {
        const line = wordsWithLine(card.dataset.char, foundFor(card.dataset.char), script, forms);
        if (line) {
          card.append(line);
        }
      }
    }
    done();
  }

  // Where the page's content comes from, a few quiet lines at its end (tester
  // 5 asked; the owner chose this from pictures, 2026-12-05): a line only for
  // what the page shows, so that none says more than is true.
  //
  // fromDictionary: the meanings shown are CC-CEDICT's (isDictionaryMeaning
  //                 for one of your words)
  // shownParts:     the page's parts so far, looked through for character
  //                 cards and the boxes beside AI-written tips
  //
  // Returns the element, or null when there is nothing to say.
  function showSources(fromDictionary, shownParts) {
    const found = (selector) => shownParts.some((part) => part.querySelector?.(selector));
    const lines = [];
    if (fromDictionary) {
      lines.push(t('page.sourcesMeanings'));
    }
    if (found('.measure-words') || shownParts.some((part) => part.matches?.('.measure-words'))) {
      lines.push(t('page.sourcesMeasureWords'));
    }
    if (shownParts.some((part) => part.matches?.('.page-pos'))) {
      lines.push(t('page.sourcesPartsOfSpeech'));
    }
    if (found('.character-card')) {
      lines.push(t('page.sourcesCharacters'));
    }
    if (found('.note-badge')) {
      // A note read by a native speaker has ✓ in its box, not "AI".
      lines.push(t(found('.note-badge.checked') ? 'page.sourcesTipsAnyBox' : 'page.sourcesTips'));
    }
    if (lines.length === 0) {
      return null;
    }
    const sources = element('div', 'page-sources');
    sources.append(...lines.map((line) => element('p', 'hint', line)));
    // The credits dialog opens on top of this page; closing it (or Back)
    // comes back here.
    const credits = element('button', 'link-button', t('page.allCredits'));
    credits.type = 'button';
    credits.addEventListener('click', () => byId('credits-dialog').showModal());
    sources.append(credits);
    return sources;
  }

  // Counts the pages shown: what is filled in later (fillWordsWith) is only
  // put on the page it was worked out for.
  let pagesShown = 0;

  // Shows a page. target: { word } or { text }.
  // "You marked 大 as known, so it isn't traced in leeches. Trace it again"
  // (show). The link takes the character out of knownChars; the line then
  // says it will be traced again.
  function knownCharLine(char, script) {
    const line = element('p', 'page-known-char');
    const said = element('span');
    fillMixed(said, t('page.knownChar', { char }), script);
    const undo = element('button', 'link-button', t('page.traceAgain'));
    undo.type = 'button';
    undo.addEventListener('click', async () => {
      const settings = getSettings();
      await settings.change('knownChars', (settings.knownChars || []).filter((each) => each !== char), { quiet: true });
      fillMixed(said, t('page.tracedAgain', { char }), script);
      undo.remove();
    });
    line.append(said, ' ', undo);
    return line;
  }

  async function show(target) {
    pagesShown += 1;
    const showing = pagesShown;
    delete dialog.dataset.wordsWith;
    closePeek();
    const settings = getSettings();
    // Fetched meanwhile (the first time): the line under the meaning.
    const measuring = loadMeasureWords();
    const labeling = getSettings().partsOfSpeech ? loadPartsOfSpeech() : null;
    // The word's part of speech on a line of its own above its meaning, or null.
    const labelLine = async (id) => {
      await labeling;
      const label = labeling && partOfSpeechLabel(id);
      if (!label) {
        return null;
      }
      const line = element('p', 'page-pos');
      line.append(label);
      return line;
    };
    // What goes in the bar for adding a dictionary word, if it is one.
    let adding = null;
    // The word as it is stored now: what this was called with may be a copy
    // from before something on the page changed it.
    // A dictionary entry tapped (target.entry) is one of your words only if
    // it has the same reading: you may have 行 xíng, and this be 行 háng.
    const given =
      target.word ||
      (target.entry
        ? getWords().find((entry) => entry.id === wordId(target.entry)) || null
        : wordWritten(target.text));
    const word = given ? getWords().find((entry) => entry.id === given.id) || given : null;
    const parts = [];
    // The word's cards are shown at once, before the files below are waited
    // for: by then the word may have been changed from this very page, and
    // the copy held here must not be handed on as if it were current.
    cardsPart.hidden = !word;
    if (word) {
      showCards(word);
    }
    let forms;
    let chars;
    // The script the page's characters are in.
    let script = settings.script;

    if (word) {
      script = scriptFor(word, settings);
      shown = { word };
      forms = { simplified: word.simplified, traditional: word.traditional, own: word[script] };
      const described = describeReading(readingsFor(word, settings.pronunciation, null));
      parts.push(
        showHeading(
          forms,
          described.main,
          described.other,
          isRadical(word) ? null : { word, reading: readingsFor(word, settings.pronunciation, null).primary },
          isSentence(word) ? word.pinyin : null,
        ),
      );
      // The characters, pinyin and meaning together at the top, bigger than
      // what follows; the decks after them (tester 4, 2026-10-21).
      const meaning = element('p', 'page-meaning own');
      // Its Chinese ("as in 忘不了") can be tapped, as in a note.
      tappableText(meaning, word.definition, script);
      const label = await labelLine(word.id);
      if (label) {
        label.classList.add('own');
        parts.push(label);
      }
      parts.push(meaning);
      // A very long meaning (some of CC-CEDICT's run to 500 letters, two
      // screens on a phone) is cut after a few lines, as on a card, with a
      // button to show it all.
      if ((word.definition || '').length > LONG_MEANING) {
        meaning.classList.add('cut');
        const more = element('button', 'link-button page-meaning-more', t('page.meaningShowAll'));
        more.type = 'button';
        more.addEventListener('click', () => {
          meaning.classList.remove('cut');
          more.remove();
        });
        parts.push(more);
      }
      const measures = measureLine(await measuring, word, script);
      if (measures) {
        parts.push(measures);
      }
      const chips = deckChips(word);
      if (chips) {
        parts.push(chips);
      }
    } else {
      // Not one of your words: what the dictionary says, the entry tapped
      // in the Words tab first.
      const found = await lookUp(target.text);
      const tapped = target.entry && found.find((entry) => wordId(entry) === wordId(target.entry));
      const entries = tapped ? [tapped, ...found.filter((entry) => entry !== tapped)] : found;
      shown = { text: target.text, entries };
      const [first] = entries;
      forms = first
        ? { simplified: first.simplified, traditional: first.traditional, own: first[settings.script] }
        : { simplified: target.text, traditional: target.text, own: target.text };
      const speakable = first
        ? { word: first, reading: first.pinyin }
        : { word: { simplified: target.text, traditional: target.text, pinyin: '' }, reading: '' };
      parts.push(showHeading(forms, first ? showReading(first.pinyin, Array.from(first.traditional || '')) : '', null, speakable));
      // Every reading the dictionary has, each with its meanings and its
      // measure words.
      const table = await measuring;
      for (const entry of entries) {
        const meaning = element('p', 'page-meaning');
        // Its Chinese ("variant of 爲") can be tapped, as in a note.
        tappableText(meaning, `${showReading(entry.pinyin, Array.from(entry.traditional || ''))}: ${entry.meanings.join('; ')}`, script);
        const label = await labelLine(wordId(entry));
        if (label) {
          parts.push(label);
        }
        parts.push(meaning);
        const measures = measureLine(table, { id: wordId(entry) }, script);
        if (measures) {
          parts.push(measures);
        }
      }
      if (entries.length > 0) {
        adding = showAdding(entries);
      } else {
        parts.push(element('p', 'hint', t('page.notAnywhere')));
      }
    }
    chars = [...new Set(Array.from(forms.own).filter(isHan))];
    // A character the learner said they know while tracing a leech ("I know
    // 大", knownChars in settings.js): said on its own page, under its
    // meanings, with the way to undo it (the owner, 2026-12-08, A of two
    // pictures in local/drafts-2026-12-08/built/).
    if (chars.length === 1 && Array.from(forms.own).length === 1 && (settings.knownChars || []).includes(forms.own)) {
      parts.push(knownCharLine(forms.own, script));
    }

    const notes = await loadNotes();
    const note = noteFor(notes, word || { simplified: forms.simplified, traditional: forms.traditional, pinyin: shown.entries?.[0]?.pinyin || '' });
    if (note) {
      parts.push(showNote(note, forms, script));
    }
    // The grammar patterns it belongs to (就: "sooner or later than expected").
    const grammarLinks = await grammar.sectionFor(word ? [word.id] : shown.entries.map(wordId), word);
    if (grammarLinks) {
      parts.push(grammarLinks);
    }
    const [characters, tips] = await Promise.all([loadCharacters(), loadTips()]);
    // The word's tip, for a word of several characters (wordTips.js): looked
    // up by the word's ID, whether one of yours or the dictionary's.
    const ownChars = Array.from(forms.own);
    const idForTip = word ? word.id : shown.entries?.[0] ? wordId(shown.entries[0]) : null;
    let wordTip = null;
    if (idForTip && ownChars.length > 1 && ownChars.every(isHan)) {
      const tip = await wordTipFor(idForTip, ownChars);
      if (tip) {
        const numbered = word ? readingsFor(word, settings.pronunciation, null).primary : shown.entries[0].pinyin;
        wordTip = { link: await wordLinkFor(ownChars, numbered, lookUp, idForTip), tip };
      }
    }
    const single = chars.length === 1 && Array.from(forms.own).length === 1;
    // Your own ways to remember: for each character, and for one of your
    // words of several characters (not a sentence: too long to remember
    // whole).
    const ownWord = word && !isSentence(word) && ownChars.length > 1 && ownChars.every(isHan) ? word : null;
    const built = showCharacters(characters, tips, chars, single, script, wordTip, {
      tips: await loadOwnTips(),
      word: ownWord,
      name: forms.own,
    });
    // A character's own page lists the words it is used in before how it is
    // built: their place, filled once the lists are there (fillWordsWith).
    const wordsSlot = single ? element('div', 'words-with-slot') : null;
    if (wordsSlot) {
      parts.push(wordsSlot);
    }
    if (built) {
      parts.push(built);
    }
    // A dictionary word's meanings are CC-CEDICT's; one of yours only if its
    // meaning is still what the dictionary gave (not a sentence's or a
    // radical's, which come from you or a list).
    const fromDictionary = word
      ? !isSentence(word) && !isRadical(word) && isDictionaryMeaning(word.definition, await lookUp(word.traditional))
      : shown.entries.length > 0;
    const sources = showSources(fromDictionary, parts);
    if (sources) {
      parts.push(sources);
    }

    // Opened from a card in Review: a strip under the word for that card,
    // with Suspend and Start over (UX review, item 16; the owner,
    // 2026-10-17). The rest of the word's cards are at the bottom, as ever.
    if (word && target.thisCard && target.thisCard.wordId === word.id) {
      parts.splice(1, 0, showThisCard(target.thisCard));
    }

    // Just added from the dictionary, and still to be learned: "Learn it now"
    // (the owner, 2026-10-16). At the top, not among the buttons at the
    // bottom, which are four already.
    if (word && target.addedTo && !isLearned(word)) {
      const added = element('div', 'page-learn-now');
      const deck = getDecks().find((entry) => entry.id === target.addedTo);
      const deckName = element('span');
      fillMixed(deckName, deck ? deck.name : '', settings.script);
      const learnButton = element('button', 'small', t('page.learnItNow'));
      learnButton.type = 'button';
      learnButton.addEventListener('click', () => {
        dialog.close();
        learnNow(word.id, target.addedTo);
      });
      const said = element('span');
      // The deck's name is an element of its own, its Chinese marked: put
      // where the gap {deck} is in the text.
      const [before, after] = t('page.addedTo').split('{deck}');
      said.append(before, deckName, after);
      added.append(said, learnButton);
      parts.unshift(added);
    }
    body.replaceChildren(...parts);
    addBar.replaceChildren(...(adding || []));
    addBar.hidden = !adding;
    scroller.scrollTop = 0;
    backButton.hidden = trail.length < 2;
    // A grammar pattern's card is not edited: its text is the pattern's.
    editButton.hidden = !shown.word || isPatternCard(shown.word);
    practiceButton.hidden = !shown.word || !canPractice();
    removeButton.hidden = !shown.word || !canPractice();
    showLessonButton(shown.word, Boolean(word && target.addedTo));
    // For the browser tests, which wait for a page to be filled in.
    dialog.dataset.shown = word ? word.id : target.text;
    // Not waited for: the page is there first (measured 2026-12-06 with the
    // owner's backup at tablet speed: waiting for the lists made the first
    // page 2 s slower).
    fillWordsWith(showing, { word, chars, single, forms, script, section: built, slot: wordsSlot, scrollTo: target.showWords });
  }

  // The strip for the card the page was opened from (see show).
  function showThisCard(thisCard) {
    const strip = element('div', 'page-this-card');
    const said = element('span');
    said.append(element('b', '', t('page.thisCard', { label: thisCard.label })));
    if (thisCard.facts) {
      said.append(` · ${thisCard.facts}`);
    }
    const buttons = element('div', 'page-this-card-buttons');
    for (const [label, act] of [
      [t('cards.suspend'), thisCard.suspend],
      [t('cards.startOver'), thisCard.startOver],
    ]) {
      const button = element('button', 'small', label);
      button.type = 'button';
      button.addEventListener('click', async () => {
        if (await act()) {
          dialog.close();
        }
      });
      buttons.append(button);
    }
    strip.append(said, buttons);
    return strip;
  }

  // ---- A word of the example sentence, tapped ----

  const peekCard = byId('word-peek');
  // The piece of the sentence the popup is about: { text, pinyin }.
  let peeked = null;

  // The gap between the word and the popup, and the room kept at the
  // screen's edges.
  const PEEK_GAP = 6;
  const PEEK_MARGIN = 12;

  // The popup goes with the word it was opened from. A tap beside it closes
  // it, but a card can go in other ways: graded with a key, or before the
  // tapped word was looked up. An IntersectionObserver is told by the browser
  // when an element comes into view or leaves it, also by being removed or
  // hidden. A word only scrolled out of view keeps its popup.
  const isGone = (button) => button.getClientRects().length === 0;
  const peekWatcher = new IntersectionObserver((changes) => {
    if (isGone(changes.at(-1).target)) {
      closePeek();
    }
  });

  // Shows the popup for a word that was tapped, under the word (or above
  // it, if there is no room under it). `piece`: { text, pinyin }, the word
  // and, for a word of an example sentence, its reading there with tone
  // marks (from sentenceWords; null if the sentence's pinyin did not fit
  // it), which is the one shown, since a word with two readings is read one
  // way there. A word of a learning note has no such reading (null): one of
  // the learner's words shows theirs, any other the usual one (likeliestEntry).
  // `piece.words`: optional, the IDs of the words the text is about: 得 on the
  // grammar page about 得 "de" is that one, not dé, its usual reading.
  async function peek(button, piece) {
    peeked = piece;
    const settings = getSettings();
    const meant = piece.words?.length > 0 ? (await lookUp(piece.text)).find((found) => piece.words.includes(`${found.traditional}|${found.pinyin}`)) : null;
    const own = meant ? getWords().find((word) => word.id === `${meant.traditional}|${meant.pinyin}`) : wordWritten(piece.text);
    let entry = meant ?? null;
    if (own || meant) {
      // Found.
    } else if (piece.pinyin) {
      // The dictionary's entry for the reading in the sentence, if it has one.
      const entries = await lookUp(piece.text);
      const plain = (pinyin) => (pinyin || '').toLowerCase().replace(/\s+/g, '');
      entry = entries.find((candidate) => plain(formatPinyin(candidate.pinyin)) === plain(piece.pinyin)) || entries[0];
    } else {
      entry = await likeliestEntry(piece.text);
    }
    if (peeked !== piece || isGone(button)) {
      return; // another word was tapped meanwhile, or this one's card has gone
    }

    byId('word-peek-word').textContent = piece.text;
    // The same regional font as the sentence it is from.
    byId('word-peek-word').lang = button.closest('[lang]')?.lang || '';
    byId('word-peek-pinyin').textContent =
      piece.pinyin || (own ? formatPinyin(own.pinyin) : entry ? formatPinyin(entry.pinyin) : '');
    byId('word-peek-meaning').textContent = own
      ? own.definition
      : entry
        ? entry.meanings.join('; ')
        : t('page.notInDictionary');
    // The loudspeaker, made afresh for this word, on the word's line.
    peekCard.querySelector('.icon-button')?.remove();
    const speakable = own
      ? { word: own, reading: readingsFor(own, settings.pronunciation, null).primary }
      : entry
        ? { word: entry, reading: entry.pinyin }
        : null;
    if (settings.sound !== 'off' && speakable) {
      peekCard.querySelector('.word-peek-line').append(loudspeaker(speakable.word, speakable.reading));
    }

    // Inside the pop-up panel the word is in, if any (outside it nothing can
    // be tapped), else in the page: a word on a card in Review.
    const host = button.closest('dialog') || document.body;
    if (peekCard.parentElement !== host) {
      host.append(peekCard);
    }
    peekCard.showPopover();
    peekWatcher.disconnect(); // from the word before
    peekWatcher.observe(button);
    const box = button.getBoundingClientRect();
    const width = peekCard.offsetWidth;
    const height = peekCard.offsetHeight;
    const below = box.bottom + PEEK_GAP + height <= window.innerHeight - PEEK_MARGIN;
    const left = Math.min(Math.max(box.left, PEEK_MARGIN), window.innerWidth - PEEK_MARGIN - width);
    peekCard.style.left = `${left}px`;
    peekCard.style.top = `${below ? box.bottom + PEEK_GAP : box.top - PEEK_GAP - height}px`;
  }

  function closePeek() {
    peeked = null;
    peekWatcher.disconnect();
    if (peekCard.matches(':popover-open')) {
      peekCard.hidePopover();
    }
  }

  byId('word-peek-open').addEventListener('click', () => {
    const { text } = peeked;
    closePeek();
    // From a word's page, on to the next with Back to return; from a card or
    // a grammar pattern's page, the page opens over it.
    if (dialog.contains(peekCard)) {
      go({ text });
    } else {
      start({ text });
    }
  });
  // The popup goes with the page it was opened on, and only then: the page's
  // "close" event can come late, after a word on a card under it was
  // tapped, and it closed that word's popup, so the next tap went to the card
  // (a lesson moved on; found 2026-10-17 by a browser test failing one run in
  // five).
  // The same for a grammar pattern's page (grammarPage.js).
  for (const page of [dialog, byId('grammar-dialog')]) {
    page.addEventListener('close', () => {
      if (!page.open && page.contains(peekCard)) {
        closePeek();
      }
    });
  }
  // A tap beside the page closes it too (dialogs.js).
  closeOnTapBeside(dialog);

  // The tap that closes the popup does nothing else: the browser closes it
  // on a tap anywhere outside it, and that tap must not also reveal a card's
  // answer, move on, or open something on the page. Listening in the
  // "capture" phase (the `true`) hears the tap on its way down, before what
  // it was aimed at does, so it can be stopped there.
  let tapClosesPeek = false;
  document.addEventListener(
    'pointerdown',
    (event) => {
      tapClosesPeek = peekCard.matches(':popover-open') && !peekCard.contains(event.target);
    },
    true,
  );
  // A finger that scrolled instead of tapping brings no click.
  document.addEventListener('pointercancel', () => (tapClosesPeek = false), true);
  for (const type of ['pointerup', 'click']) {
    document.addEventListener(
      type,
      (event) => {
        if (tapClosesPeek) {
          event.stopPropagation();
          event.preventDefault();
          // The click is the tap's last event: the next one is a tap of its own.
          if (type === 'click') {
            tapClosesPeek = false;
          }
        }
      },
      true,
    );
  }

  // A button for a word of a learning note, which shows the popup. On a
  // card, a tap on the card's face reveals or moves on; a tap on this must
  // not.
  function noteWordButton(piece, script, words) {
    const button = element('button', 'note-word', piece.text);
    button.type = 'button';
    // Marked as Chinese in the note's script, for screen readers and the
    // font (lang.js).
    button.lang = langFor(script);
    button.addEventListener('pointerup', (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      peek(button, { text: piece.text, pinyin: null, words });
    });
    return button;
  }

  // The line of a word's measure words (measureWords.js; the owner chose it
  // from pictures, 2026-12-07, style A of local/measure-words/shots/):
  // "Measure words: 個 gè · 位 wèi", each measure word in `script`, tappable
  // for the popup as a note's words are, with its reading as the learner
  // reads (readingStyle.js). `max` of them at most: all on the word page, two
  // on a card (measureLineFor). null for a word with none known.
  function measureLine(table, word, script, max = Infinity) {
    const measures = measureWordsOf(table, word).slice(0, max);
    if (measures.length === 0) {
      return null;
    }
    const line = element('p', 'measure-words');
    line.append(element('span', 'measure-words-label', t(measures.length === 1 ? 'page.measureWord' : 'page.measureWords')), ' ');
    measures.forEach((measure, index) => {
      if (index > 0) {
        line.append(' ', element('span', 'measure-words-dot', '·'), ' ');
      }
      // The measure word and its reading stay on one line together.
      const item = element('span', 'nowrap');
      const characters = measure[script] || measure.traditional;
      const button = element('button', 'note-word measure-word', characters);
      button.type = 'button';
      button.lang = langFor(script);
      button.addEventListener('pointerup', (event) => event.stopPropagation());
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        peek(button, { text: characters, pinyin: measure.pinyin ? formatPinyin(measure.pinyin) : null });
      });
      item.append(button);
      if (measure.pinyin) {
        item.append(' ', element('span', 'measure-word-reading', showReading(measure.pinyin, [measure.traditional])));
      }
      line.append(item);
    });
    return line;
  }

  // Fills `target` with `text`, a learning note in `script` (the learner's,
  // if not given), whose Chinese words can be tapped for the popup. The text is there at once; its words become
  // buttons once the dictionary is there to split it into words (the first
  // time, it is fetched). The owner asked for this on 2026-10-15, in place of
  // pinyin written into the notes of the beginner levels.
  //
  // pinyin: for a sentence, its own, which says where its words begin and how
  // each is read there. Its words are then buttons at once.
  // words: the IDs of the words the text is about, for their readings (peek).
  //
  // Returns a promise, done once the words are buttons: true if `target` was
  // filled anew for it, after this function returned.
  function tappableText(target, text, script = getSettings().script, { pinyin = null, words = [] } = {}) {
    if (pinyin && sentenceWords(text, pinyin).some((piece) => piece.pinyin)) {
      target.replaceChildren();
      fillSentence(target, text, pinyin);
      return Promise.resolve(false);
    }
    // Its Chinese marked as Chinese from the start (lang.js), as the buttons
    // below are.
    fillMixed(target, text, script);
    return splitWords(text).then((pieces) => {
      // (Unless the element was given other text meanwhile, or the text has
      // no Chinese in it.)
      if (target.textContent !== text || !pieces.some((piece) => piece.word)) {
        return false;
      }
      // Only words with characters in them are tapped: a reading in zhuyin
      // ("門 ㄇㄣˊ gives the sound: 們 ˙ㄇㄣ") stays text.
      const isWord = (piece) => piece?.word && /\p{Script=Han}/u.test(piece.text);
      const parts = [];
      // The text between words, gathered and then marked as fillMixed marks
      // it: zhuyin in it is Chinese too, and its "˙" stays with its syllable.
      let between = '';
      const putBetween = () => {
        if (between !== '') {
          const holder = document.createElement('span');
          fillMixed(holder, between, script);
          parts.push(...holder.childNodes);
          between = '';
        }
      };
      pieces.forEach((piece, index) => {
        if (!isWord(piece)) {
          // Punctuation right after a word went with it (below).
          between += isWord(pieces[index - 1]) ? piece.text.replace(/^[^\s\p{L}\p{N}]+/u, '') : piece.text;
          return;
        }
        putBetween();
        // A word and the punctuation right after it ("们,") are kept on one
        // line, or the comma could start the next.
        const next = pieces[index + 1];
        const punctuation = next && !isWord(next) ? next.text.match(/^[^\s\p{L}\p{N}]+/u)?.[0] : null;
        if (punctuation) {
          const together = element('span', 'nowrap');
          together.append(noteWordButton(piece, script, words), punctuation);
          parts.push(together);
        } else {
          parts.push(noteWordButton(piece, script, words));
        }
      });
      putBetween();
      target.replaceChildren(...parts);
      return true;
    });
  }

  // Goes on to another page from the one on screen.
  function go(target) {
    trail.push(target);
    return show(target);
  }

  function stepBack() {
    trail.pop();
    show(trail.at(-1));
  }
  backButton.addEventListener('click', stepBack);
  // The phone's Back (and Esc) goes back through the trail as "‹ Back" does,
  // and closes the page only from the first (the owner, 2026-12-07; before,
  // it closed the whole trail). Back closes a pop-up through its "cancel"
  // event (requestClose, backButton.js), which can be refused, and the
  // Back button's handling then keeps the page's place in the history.
  dialog.addEventListener('cancel', (event) => {
    if (trail.length > 1) {
      event.preventDefault();
      stepBack();
    }
  });
  byId('word-page-close').addEventListener('click', () => dialog.close());
  editButton.addEventListener('click', () => {
    if (!dialog.open || !shown.word) {
      return;
    }
    const { word } = shown;
    dialog.close();
    edit(word);
  });

  // Remove, beside Edit (tester 2, 2026-10-17: removing a word should not
  // need Edit first; the owner, 2026-10-18). Asked first, as in the word's
  // panel; the page closes once it is gone. Not in Review or Learn, as
  // Practice is not (canPractice): there the card shown is the word's.
  removeButton.addEventListener('click', async () => {
    if (!dialog.open || !shown.word) {
      return;
    }
    if (await remove(shown.word)) {
      dialog.close();
    }
  });

  lessonButton.addEventListener('click', () => {
    if (!dialog.open || !shown.word) {
      return;
    }
    const { word } = shown;
    dialog.close();
    if (isLearned(word)) {
      repeatLesson(word);
    } else {
      learnWordNow(word);
    }
  });

  practiceButton.addEventListener('click', () => {
    if (!dialog.open || !shown.word) {
      return;
    }
    const { word } = shown;
    dialog.close();
    practice(word);
  });

  function start(target) {
    trail = [target];
    // The buttons work at once; the rest is filled in as the files arrive.
    shown = target.word ? { word: target.word } : { text: target.text, entries: [] };
    editButton.hidden = !target.word || isPatternCard(target.word);
    practiceButton.hidden = !target.word || !canPractice();
    removeButton.hidden = !target.word || !canPractice();
    showLessonButton(target.word);
    backButton.hidden = true;
    body.replaceChildren();
    delete dialog.dataset.shown;
    // Open already, with a grammar pattern's page over it: closed and opened
    // again, it comes to the top.
    if (dialog.open && byId('grammar-dialog').open) {
      dialog.close();
    }
    if (!dialog.open) {
      dialog.showModal();
      // A tip the first time (tips.js); after the page is open, so it lies above it.
      document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'wordPage' }));
    }
    return show(target);
  }

  // The pages on grammar patterns (grammarPage.js), linked from a word's page.
  const grammar = createGrammarPage({
    getSettings,
    openText: (text) => start({ text }),
    trustBadge,
    tappableText,
    getWords,
    getCards,
    isStudying: () => !canPractice(),
    setLevels: setGrammarLevels,
    // (Opened from a word's page, that one is under it.)
    learnPattern: (pattern) => {
      dialog.close();
      learnPattern(pattern);
    },
  });

  return {
    // The list of grammar patterns, from the menu.
    openGrammar: () => grammar.open(),
    grammar,
    // The learning note of one of your words, or null (for the tip on a
    // card: cardTip.js). The notes are fetched the first time.
    noteOf: async (word) => noteFor(await loadNotes(), word),
    // Opens the page of one of your words. thisCard, when opened from a card
    // in Review: { wordId, label, facts, suspend(), startOver() }, for the
    // strip at the top; suspend and startOver return true once done.
    open: (word, thisCard = null) => start({ word, thisCard }),
    // Opens the page for some characters, whatever they are.
    openText: (text) => start({ text }),
    // Opens the page of a dictionary entry (the Words tab's dictionary), in
    // the script being learned, with that entry's reading first.
    openEntry: (entry) => start({ text: entry[getSettings().script], entry }),
    // Fills an element with a learning note whose words can be tapped (for
    // the tip on a card: cardTip.js).
    tappableText,
    // A promise for the line of the word's measure words, two at most, for
    // the answer of a meaning card and a new word's first look in Learn
    // (review.js); null for a word with none known.
    measureLineFor: async (word, script) => measureLine(await loadMeasureWords(), word, script, 2),
  };
}
