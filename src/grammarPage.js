// "Grammar": a pop-up with grammar patterns (把, 就 / 才, 雖然…但是), listed by
// HSK level or by Taiwan's (TBCL), each with its page (grammarText.js) and
// its sentences to practice, once and without being saved. They are learned
// in Learn (grammarLesson.js). See docs/grammar.md. Opened from the menu,
// from a level's deck, from the page of a word that belongs to a pattern
// (wordPage.js), and from a pattern's card and lesson.
//
// **Only in the test copy** and while developing (GRAMMAR_SHOWN) until
// speakers of Chinese have read the texts (the owner, 2026-12-28).
//
// The texts are content, in English like the learning notes, from
// data/grammar/patterns.json, a file of its own fetched the first time.

import { patternsForWords, levelsFor, patternsByLevel, createPatternRound, glossesFor, knownFrom, sentencesToTry } from './grammar.js';
import { loadPatterns } from './grammarLoader.js';
import { answerParts, askSentence, tappableFor } from './grammarCard.js';
import { levelName, pageOf } from './grammarText.js';
import { closeOnTapBeside } from './dialogs.js';
import { langFor } from './lang.js';
import { TESTER_SETTINGS_SHOWN } from './testerSettings.js';
import { t, formatNumber } from './text.js';

export const GRAMMAR_SHOWN = TESTER_SETTINGS_SHOWN;

// A word with many uses (了) links to this many patterns at once; the rest,
// of higher levels, are folded under "More uses".
const LINKED_AT_ONCE = 3;

// About where Taiwan's levels are on its test, TOCFL, from the chart of its
// committee (https://tocfl.edu.tw/assets/files/announcement/TOCFLandTBCL01.pdf,
// read 2026-12-29 and 2027-01-01).
export const TOCFL_NEAR = { 1: 'grammar.tocfl1', 2: 'grammar.tocfl2', 3: 'grammar.tocfl3', 4: 'grammar.tocfl4', 5: 'grammar.tocfl5', 6: 'grammar.tocfl6' };

// How many sentences "Practice this pattern" goes through.
const SENTENCES_IN_PRACTICE = 6;

const byId = (id) => document.getElementById(id);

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

function button(className, text, onClick) {
  const made = element('button', className, text);
  made.type = 'button';
  made.addEventListener('click', onClick);
  return made;
}

// getSettings: () → the settings, for the script being learned
// openText:    (characters) → opens the page of a word
// trustBadge:  the box saying how far to trust a text (wordPage.js)
// tappableText: fills an element with text whose Chinese words can be tapped
//              (wordPage.js)
// getWords, getCards: the learner's words, and a Map of their cards
// isStudying:  whether Review or Learn is open
// learnPattern(pattern): opens Learn on that pattern (main.js)
// setLevels:   ('hsk' or 'tbcl') → saves which levels the list is sorted by
//
// Returns { open(), openLevel(by, level), openPattern(pattern),
// pageOf(pattern), sectionFor(ids, word) }.
export function createGrammarPage({ getSettings, openText, trustBadge, tappableText, getWords, getCards, isStudying, setLevels, learnPattern }) {
  const dialog = byId('grammar-dialog');
  const body = byId('grammar-body');
  const backButton = byId('grammar-back');
  const practiceButton = byId('grammar-practice');
  const learnButton = byId('grammar-learn');
  // The screens gone through, the one showing last: { screen: 'list' },
  // { screen: 'pattern', pattern } or { screen: 'practice', pattern }.
  let trail = [];
  // Whether it was opened from a pattern's own lesson or card.
  let overLesson = false;
  let patterns = [];
  // The levels unfolded in the list, as "hsk 1"; the lowest of each to begin
  // with. Kept until the app is closed, as is how far down the list was.
  const unfolded = new Set(['hsk 1', 'tbcl 1']);
  let listScroll = 0;

  function section(heading, ...parts) {
    const made = element('section', 'page-section');
    made.append(element('h3', '', heading), ...parts);
    return made;
  }

  // "把: what you do to something", a button to its page.
  function patternButton(pattern, onClick) {
    const { script } = getSettings();
    const made = button('pattern-row', undefined, onClick);
    const title = element('span', 'pattern-row-title', pattern.title[script]);
    title.lang = langFor(script);
    made.append(title, element('span', 'pattern-row-meaning', pattern.meaning));
    return made;
  }

  const openPattern = (pattern) => go({ screen: 'pattern', pattern });

  function levelFold(by, { level, patterns: inLevel }) {
    const key = `${by} ${level}`;
    const fold = element('details', 'grammar-level');
    fold.open = unfolded.has(key);
    fold.addEventListener('toggle', () => (fold.open ? unfolded.add(key) : unfolded.delete(key)));
    const summary = element('summary');
    summary.append(element('span', 'grammar-level-name', levelName(by, level)));
    if (by === 'tbcl' && level in TOCFL_NEAR) {
      summary.append(element('span', 'grammar-level-near', t(TOCFL_NEAR[level])));
    }
    summary.append(element('span', 'grammar-level-count', formatNumber(inLevel.length)));
    fold.append(summary, ...inLevel.map((pattern) => patternButton(pattern, () => openPattern(pattern))));
    return fold;
  }

  function listParts() {
    const by = levelsFor(getSettings());
    const choice = element('div', 'section-switch');
    choice.setAttribute('role', 'group');
    choice.setAttribute('aria-label', t('grammar.sortedBy'));
    choice.append(
      ...['hsk', 'tbcl'].map((levels) => {
        const made = button(levels === by ? 'selected' : '', t(levels === 'hsk' ? 'grammar.byHsk' : 'grammar.byTbcl'), async () => {
          await setLevels(levels);
          show();
          body.querySelector('.section-switch .selected').focus();
        });
        made.setAttribute('aria-pressed', String(levels === by));
        return made;
      }),
    );
    return [
      element('h2', '', t('grammar.title')),
      element('p', 'hint', t('grammar.trial')),
      choice,
      ...patternsByLevel(patterns, by).map((group) => levelFold(by, group)),
    ];
  }

  const known = () => knownFrom(getWords(), getCards());

  function patternParts(pattern) {
    const { script } = getSettings();
    const seeAlso = section(
      t('grammar.seeAlso'),
      ...pattern.seeAlso.map((other) => {
        const line = element('p', 'page-note');
        // Another pattern, or a word with a page of its own.
        const linked = other.pattern && patterns.find((each) => each.id === other.pattern);
        const name = linked
          ? button('note-word', linked.title[script], () => openPattern(linked))
          : button('note-word', other[script], () => {
              dialog.close();
              openText(other[script]);
            });
        name.lang = langFor(script);
        const why = element('span');
        tappableText(why, other.why[script], script);
        line.append(name, ': ', why);
        return line;
      }),
    );
    return pageOf(pattern, { settings: getSettings(), known: known(), trustBadge, tappable: tappableFor(pattern, tappableText), extra: pattern.seeAlso.length > 0 ? [seeAlso] : [] });
  }

  // ---- Practice: the pattern's sentences, once ----

  function startRound(pattern) {
    showCard(pattern, createPatternRound(sentencesToTry(pattern, known(), SENTENCES_IN_PRACTICE)));
  }

  function showCard(pattern, round) {
    const settings = getSettings();
    const { script } = settings;
    const card = round.card();
    if (card === null) {
      showRoundEnd(pattern, round);
      return;
    }
    // Read out when the answer replaces the question.
    const face = element('div', 'pattern-card');
    face.setAttribute('role', 'status');
    const row = element('div', 'grade-row');
    const showButtons = (buttons) => {
      row.className = `grade-row ${buttons.length > 1 ? 'choice' : 'one'}`;
      row.replaceChildren(...buttons);
    };
    const glosses = glossesFor(card, known());
    const asked = askSentence(card, script, glosses, (answer) => {
      round.answered(answer.right);
      face.replaceChildren(...answerParts(card, script, glosses, answer, settings, tappableFor(pattern, tappableText)));
      const next = button('primary', t('grammar.nextSentence'), () => {
        round.next();
        showCard(pattern, round);
      });
      showButtons([next]);
      next.focus();
    });
    face.append(...asked.face);
    showButtons(asked.buttons);
    const title = element('h2', '', pattern.title[script]);
    title.lang = langFor(script);
    body.replaceChildren(title, face, row);
    dialog.dataset.shown = 'card';
  }

  function showRoundEnd(pattern, round) {
    const again = button('primary', t('grammar.again'), () => startRound(pattern));
    const buttons = element('div', 'buttons');
    buttons.append(again);
    body.replaceChildren(
      element('h2', '', t('grammar.roundDone')),
      element('p', '', t('grammar.score', { count: round.rightFirst(), total: round.total })),
      element('p', 'hint', t('grammar.notSaved')),
      buttons,
    );
    dialog.dataset.shown = 'end';
    again.focus();
  }

  // ---- Going between the screens ----

  function show() {
    const { screen, pattern } = trail.at(-1);
    if (screen === 'list') {
      body.replaceChildren(...listParts());
    } else if (screen === 'pattern') {
      body.replaceChildren(...patternParts(pattern));
    }
    // For the browser tests, which wait for a screen to be there.
    dialog.dataset.shown = screen === 'pattern' ? pattern.id : screen;
    if (screen === 'practice') {
      startRound(pattern);
    }
    backButton.hidden = trail.length < 2;
    // Not over a card or lesson, which may be of the same pattern.
    practiceButton.hidden = screen !== 'pattern' || isStudying();
    learnButton.hidden = screen !== 'pattern' || !canLearn(pattern);
    // One main button at a time.
    practiceButton.classList.toggle('primary', learnButton.hidden);
    body.scrollTop = screen === 'list' ? listScroll : 0;
  }
  // "Learn this pattern": its lesson, whatever the level and the day's one
  // pattern (the owner, 2026-12-29). Not once it is learned, nor over a
  // pattern's lesson or card, nor with the cards taken out of Review, where
  // its card would not come up (kindFits in cardCatalog.js).
  function canLearn(pattern) {
    const { grammarInLearn, grammarCards } = getSettings();
    return !overLesson && (grammarInLearn || grammarCards) && !getWords().some((word) => word.pattern === pattern.id);
  }
  function go(place) {
    if (trail.at(-1).screen === 'list') {
      listScroll = body.scrollTop;
    }
    trail.push(place);
    show();
  }
  function stepBack() {
    trail.pop();
    show();
  }
  backButton.addEventListener('click', stepBack);
  practiceButton.addEventListener('click', () => go({ screen: 'practice', pattern: trail.at(-1).pattern }));
  learnButton.addEventListener('click', () => {
    const { pattern } = trail.at(-1);
    dialog.close();
    learnPattern(pattern);
  });
  // The phone's Back and Esc go back a screen first, as on a word's page.
  dialog.addEventListener('cancel', (event) => {
    if (trail.length > 1) {
      event.preventDefault();
      stepBack();
    }
  });
  byId('grammar-close').addEventListener('click', () => dialog.close());
  closeOnTapBeside(dialog);

  function start(place, { over = false } = {}) {
    trail = [place];
    overLesson = over;
    show();
    // Open already, with a word's page over it that was opened from it:
    // closed and opened again, it comes to the top.
    if (dialog.open) {
      dialog.close();
    }
    dialog.showModal();
    body.scrollTop = place.screen === 'list' ? listScroll : 0;
  }

  return {
    // The list of patterns, from the menu.
    async open() {
      patterns = await loadPatterns();
      start({ screen: 'list' });
    },
    // The list at one level, from a level's deck: that one alone unfolded.
    // by: 'hsk' or 'tbcl'
    async openLevel(by, level) {
      patterns = await loadPatterns();
      if (levelsFor(getSettings()) !== by) {
        await setLevels(by);
      }
      unfolded.clear();
      unfolded.add(`${by} ${level}`);
      listScroll = 0;
      start({ screen: 'list' });
    },
    // A pattern's page, over its card in Review or its lesson in Learn.
    async openPattern(pattern) {
      patterns = await loadPatterns();
      start({ screen: 'pattern', pattern }, { over: true });
    },
    // The same page as elements, for the lesson.
    pageOf: (pattern) => pageOf(pattern, { settings: getSettings(), known: known(), trustBadge, tappable: tappableFor(pattern, tappableText), inLesson: true }),
    // For a word's page: a section linking to the patterns the word belongs
    // to, or null. ids: the word's ID, or those of its dictionary entries;
    // word: its record, if it is one of the learner's.
    async sectionFor(ids, word = null) {
      if (!GRAMMAR_SHOWN) {
        return null;
      }
      // Without the file (offline before it was ever saved), no link.
      patterns = await loadPatterns().catch(() => []);
      const found = patternsForWords(patterns, ids, word);
      if (found.length === 0) {
        return null;
      }
      const links = found.map((pattern) => patternButton(pattern, () => start({ screen: 'pattern', pattern })));
      const made = section(t('grammar.title'), ...links.slice(0, LINKED_AT_ONCE));
      if (links.length > LINKED_AT_ONCE) {
        const more = element('details', 'grammar-level');
        const summary = element('summary');
        summary.append(
          element('span', 'grammar-level-name', t('grammar.moreUses')),
          element('span', 'grammar-level-count', formatNumber(links.length - LINKED_AT_ONCE)),
        );
        more.append(summary, ...links.slice(LINKED_AT_ONCE));
        made.append(more);
      }
      return made;
    },
  };
}
