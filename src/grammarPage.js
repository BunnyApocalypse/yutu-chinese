// "Grammar": a pop-up with grammar patterns (把, 就 / 才, 雖然…但是), listed by
// HSK level or by Taiwan's (TBCL), each with a page (how it works, examples, common mistakes) and, where two
// words are easily mixed up, cards that ask to choose between them: added to
// Review, or gone through once here without being saved. See docs/grammar.md.
// Opened from the menu, and from the page of a word that belongs to a pattern
// (wordPage.js).
//
// **Only in the test copy** and while developing (GRAMMAR_SHOWN) until
// speakers of Chinese have read the texts (the owner, 2026-12-28).
//
// The texts are content, in English like the learning notes, from
// data/grammar/patterns.json, a file of its own fetched the first time.

import { patternsForWords, levelsFor, patternsByLevel, questionOf, newPatternCards, createPatternRound } from './grammar.js';
import { loadPatterns } from './grammarLoader.js';
import { markedSentence, questionParts, answerParts, choiceButtons } from './choiceCard.js';
import { closeOnTapBeside } from './dialogs.js';
import { langFor, fillMixed } from './lang.js';
import { TESTER_SETTINGS_SHOWN } from './testerSettings.js';
import { t, formatNumber } from './text.js';

export const GRAMMAR_SHOWN = TESTER_SETTINGS_SHOWN;

// A word with many uses (了) links to this many patterns at once; the rest,
// of higher levels, are folded under "More uses".
const LINKED_AT_ONCE = 3;

// About where Taiwan's levels are on its test, TOCFL, from the chart of its
// committee (https://tocfl.edu.tw/assets/files/announcement/TOCFLandTBCL01.pdf,
// read 2026-12-29).
const TOCFL_NEAR = { 1: 'grammar.tocfl1', 2: 'grammar.tocfl2', 3: 'grammar.tocfl3' };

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

function shuffled(list) {
  const left = [...list];
  const order = [];
  while (left.length > 0) {
    order.push(...left.splice(Math.floor(Math.random() * left.length), 1));
  }
  return order;
}

// getSettings: () → the settings, for the script being learned
// openText:    (characters) → opens the page of a word
// trustBadge:  the box saying how far to trust a text (wordPage.js)
// deckChooser: (titleKey) → { deckSelect, deckButton }, to choose a deck
// getWords, isStudying: the learner's words; whether Review or Learn is open
// saveCards:   (records) → saves them as words; removeCards: (words) → asks,
//              removes them, and resolves to whether it did
// setLevels:   ('hsk' or 'tbcl') → saves which levels the list is sorted by
//
// Returns { open(), sectionFor(ids) }.
export function createGrammarPage({ getSettings, openText, trustBadge, deckChooser, getWords, isStudying, saveCards, removeCards, setLevels }) {
  const dialog = byId('grammar-dialog');
  const body = byId('grammar-body');
  const backButton = byId('grammar-back');
  const practiceButton = byId('grammar-practice');
  // The screens gone through, the one showing last: { screen: 'list' },
  // { screen: 'pattern', pattern } or { screen: 'practice', pattern }.
  let trail = [];
  let patterns = [];
  // The levels unfolded in the list, as "hsk 1"; the lowest of each to begin
  // with. Kept until the app is closed, as is how far down the list was.
  const unfolded = new Set(['hsk 1', 'tbcl 1']);
  let listScroll = 0;

  // English with Chinese in it, or a whole Chinese sentence whose pattern
  // words are marked with asterisks.
  function mixed(tag, className, text) {
    const made = element(tag, className);
    fillMixed(made, text, getSettings().script);
    return made;
  }
  const sentence = (className, text) => markedSentence(className, text, getSettings().script);

  function section(heading, ...parts) {
    const made = element('section', 'page-section');
    made.append(element('h3', '', heading), ...parts);
    return made;
  }

  function formulaRow(formula) {
    const { script } = getSettings();
    const row = element('p', 'formula');
    row.append(
      ...formula.map((part) => {
        const punctuation = /^\p{P}$/u.test(part[script]);
        const box = mixed('span', part.key ? 'key' : punctuation ? 'mark' : '', part[script]);
        if (punctuation) {
          box.lang = langFor(script);
        }
        return box;
      }),
    );
    return row;
  }

  // "把: what you do to something", a button to its page.
  function patternButton(pattern, onClick) {
    const { script } = getSettings();
    const made = button('pattern-row', undefined, onClick);
    const title = element('span', 'pattern-row-title', pattern.title[script]);
    title.lang = langFor(script);
    made.append(title, element('span', 'pattern-row-meaning', pattern.meaning));
    if (pattern.practice) {
      made.append(element('span', 'pattern-row-cards', t('grammar.cardCount', { count: pattern.practice.cards.length })));
    }
    return made;
  }

  const openPattern = (pattern) => go({ screen: 'pattern', pattern });

  // "HSK 1", or "TBCL 1" with about where that is in TOCFL.
  function levelName(by, level) {
    if (level === null) {
      return t('grammar.noTbcl');
    }
    return t(by === 'hsk' ? 'grammar.hskLevel' : 'grammar.tbclLevel', { level });
  }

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

  function patternParts(pattern) {
    const { script } = getSettings();
    const heading = element('div', 'page-heading');
    const title = element('h2', 'page-word pattern-title', pattern.title[script]);
    title.lang = langFor(script);
    heading.append(element('p', 'pattern-label', t('grammar.label', { level: [levelName('hsk', pattern.hsk), ...(pattern.tbcl ? [levelName('tbcl', pattern.tbcl)] : [])].join(' · ') })), title);

    const [badge, badgeText] = trustBadge(t('page.noteBadgeAi'), t('page.noteUncheckedLabel'), t('grammar.unchecked'), 'unchecked');
    const how = section(
      t('grammar.howItWorks'),
      badgeText,
      ...pattern.explanation.map((text) => mixed('p', 'page-note', text[script])),
    );
    how.querySelector('h3').append(badge);

    const examples = section(
      t('grammar.examples'),
      ...pattern.examples.map((example) => {
        const block = element('div', 'pattern-example');
        block.append(
          sentence('pattern-zh', example[script]),
          element('p', 'page-pinyin', example.pinyin),
          element('p', 'pattern-english', example.english),
        );
        return block;
      }),
    );

    const mistakes = pattern.mistakes.length === 0 ? null : section(
      t('grammar.mistakes'),
      ...pattern.mistakes.map((mistake) => {
        const block = element('div', 'pattern-example');
        // The ✕ and ✓ are pictures; a screen reader is told in words.
        const line = (kind, sign, label, text) => {
          const made = element('p', `pattern-zh ${kind}`);
          const mark = element('span', 'pattern-sign', sign);
          mark.setAttribute('role', 'img');
          mark.setAttribute('aria-label', label);
          const chinese = element('span', '', text);
          chinese.lang = langFor(script);
          made.append(mark, ' ', chinese);
          return made;
        };
        block.append(
          line('no', '✕', t('grammar.wrong'), mistake.wrong[script]),
          line('yes', '✓', t('grammar.right'), mistake.right[script]),
          mixed('p', 'hint', mistake.why[script]),
        );
        return block;
      }),
    );

    const seeAlso = section(
      t('grammar.seeAlso'),
      ...pattern.seeAlso.map((other) => {
        const line = element('p', 'page-note');
        // Another pattern, or a word with a page of its own.
        const pattern = other.pattern && patterns.find((each) => each.id === other.pattern);
        const name = pattern
          ? button('note-word', pattern.title[script], () => openPattern(pattern))
          : button('note-word', other[script], () => {
              dialog.close();
              openText(other[script]);
            });
        name.lang = langFor(script);
        line.append(name, ': ', mixed('span', '', other.why[script]));
        return line;
      }),
    );

    const inReview = pattern.practice ? [reviewSection(pattern)] : [];

    const sources = element('div', 'page-sources');
    sources.append(
      element('p', 'hint', t(pattern.tbcl ? 'grammar.sources' : 'grammar.sourcesHsk')),
      button('link-button', t('page.allCredits'), () => byId('credits-dialog').showModal()),
    );
    const meaning = element('p', 'page-meaning own', pattern.meaning);
    return [heading, meaning, ...pattern.formulas.map(formulaRow), how, examples, ...inReview, ...(mistakes ? [mistakes] : []), seeAlso, sources];
  }

  // The pattern's cards in Review: a way to add them, or how many there are,
  // with a way to take them all out again.
  function reviewSection(pattern) {
    const made = section(t('grammar.inReview'));
    const heading = made.firstElementChild;
    const words = pattern.title[getSettings().script];
    const fill = () => {
      const mine = getWords().filter((word) => word.pattern === pattern.id);
      const missing = newPatternCards(pattern, getWords(), '', 0).length;
      if (missing === 0) {
        const parts = [element('p', 'page-note', t('grammar.cardsThere', { count: mine.length }))];
        // Not over a card or lesson, which may be one of them.
        if (!isStudying()) {
          parts.push(
            button('small', t('grammar.removeCards'), async () => {
              if (await removeCards(mine)) {
                fill();
              }
            }),
          );
        }
        made.replaceChildren(heading, ...parts);
        return;
      }
      const row = element('div', 'page-add-sentence');
      const { deckSelect, deckButton } = deckChooser('grammar.deckForCards');
      const add = button('small', t('grammar.addCards', { count: missing }), async () => {
        add.disabled = true; // a double tap
        await saveCards(newPatternCards(pattern, getWords(), deckSelect.value, Date.now()));
        fill();
      });
      row.append(element('span', '', t('grammar.putThemIn')), deckButton, add);
      made.replaceChildren(heading, mixed('p', 'page-note', t('grammar.cardsExplained', { words })), row);
    };
    fill();
    return made;
  }

  // ---- Practice: choosing between the pattern's words ----

  function startRound(pattern) {
    const round = createPatternRound(shuffled(pattern.practice.cards));
    showCard(pattern, round);
  }

  function showCard(pattern, round) {
    const { script } = getSettings();
    const card = round.card();
    if (card === null) {
      showRoundEnd(pattern, round);
      return;
    }
    const question = questionOf(pattern, card);
    // Read out when the answer replaces the gap.
    const face = element('div', 'pattern-card');
    face.setAttribute('role', 'status');
    face.append(...questionParts(question, script));

    const next = button('primary', t('review.practiceNextCard'), () => {
      round.next();
      showCard(pattern, round);
    });
    // Its room is kept from the start, so the buttons beside it don't move.
    next.style.visibility = 'hidden';
    const row = element('div', 'grade-row choice');
    row.append(
      ...choiceButtons(question, script, (chosen) => {
        round.answer(chosen);
        face.replaceChildren(...answerParts(question, script));
        next.style.visibility = '';
        next.focus();
      }),
      next,
    );
    body.replaceChildren(mixed('h2', '', t('grammar.choose', { words: pattern.title[script] })), face, row);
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
    practiceButton.hidden = screen !== 'pattern' || !pattern.practice;
    body.scrollTop = screen === 'list' ? listScroll : 0;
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
  // The phone's Back and Esc go back a screen first, as on a word's page.
  dialog.addEventListener('cancel', (event) => {
    if (trail.length > 1) {
      event.preventDefault();
      stepBack();
    }
  });
  byId('grammar-close').addEventListener('click', () => dialog.close());
  closeOnTapBeside(dialog);

  function start(place) {
    trail = [place];
    show();
    dialog.showModal();
    body.scrollTop = place.screen === 'list' ? listScroll : 0;
  }

  return {
    // The list of patterns, from the menu.
    async open() {
      patterns = await loadPatterns();
      start({ screen: 'list' });
    },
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
