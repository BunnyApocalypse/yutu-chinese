// "Grammar for this level", on the page of an HSK or TOCFL level's deck:
// opens the list of patterns at that level (grammarPage.js; the owner, from
// pictures, 2026-12-29). See docs/grammar.md.

import { levelOfDeck, patternsByLevel } from './grammar.js';
import { loadPatterns } from './grammarLoader.js';
import { GRAMMAR_SHOWN } from './grammarPage.js';
import { fillMixed } from './lang.js';
import { formatAndList, t } from './text.js';

// getOpenDeck, getSettings: the deck whose page is open, or null; the settings
// openLevel(by, level):     opens the list
//
// Returns show(), to call whenever the deck's page is drawn.
export function createGrammarDeckLine({ getOpenDeck, getSettings, openLevel }) {
  const button = document.getElementById('deck-grammar');
  const examples = document.getElementById('deck-grammar-examples');
  let shown = null;
  button.addEventListener('click', () => openLevel(shown.by, shown.level));

  return async () => {
    const deck = getOpenDeck();
    // The level's own page, not those of the groups inside it.
    const level = GRAMMAR_SHOWN && deck && deck.id.split('/').length === 2 ? levelOfDeck(deck.id) : null;
    if (!level) {
      button.hidden = true;
      return;
    }
    const patterns = await loadPatterns().catch(() => []);
    if (getOpenDeck() !== deck) {
      return; // another page was opened meanwhile
    }
    const here = patternsByLevel(patterns, level.by).find((group) => group.level === level.level)?.patterns ?? [];
    button.hidden = here.length === 0;
    if (here.length === 0) {
      return;
    }
    shown = level;
    const { script } = getSettings();
    // Three from along the level, with short names.
    const third = Math.max(1, Math.floor(here.length / 3));
    const some = [0, 1, 2]
      .map((part) => here.slice(part * third, (part + 1) * third).sort((a, b) => a.title[script].length - b.title[script].length)[0])
      .filter(Boolean)
      .map((pattern) => pattern.title[script]);
    fillMixed(examples, t('grammar.deckExamples', { count: here.length, patterns: formatAndList(some) }), script);
  };
}
