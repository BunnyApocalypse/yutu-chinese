// A grammar pattern's page, to read: what it is for, with an example beside
// each thing said, what to watch out for, and it all in short. Shown in the
// list of patterns (grammarPage.js) and as the first step of a pattern's
// lesson in Learn (grammarLesson.js). See docs/grammar.md.

import { glossesFor, inScript } from './grammar.js';
import { englishLine, glossLine, markedSentence, mixedParagraph, paragraph, signedSentence } from './grammarCard.js';
import { langFor, fillMixed } from './lang.js';
import { withSentenceListen } from './sentenceListen.js';
import { t, formatList } from './text.js';

// "HSK 1", or Taiwan's "TBCL 1".
export function levelName(by, level) {
  if (level === null) {
    return t('grammar.noTbcl');
  }
  // (HSK's list has 7 to 9 as one level.)
  return by === 'hsk' ? t('grammar.hskLevel', { level: level === 7 ? '7–9' : level }) : t('grammar.tbclLevel', { level });
}

function formulaRow(formula, script) {
  const row = paragraph('formula');
  row.append(
    ...formula.map((part) => {
      const punctuation = /^\p{P}$/u.test(part[script]);
      const box = document.createElement('span');
      box.className = part.key ? 'key' : punctuation ? 'mark' : '';
      fillMixed(box, part[script], script);
      if (punctuation) {
        box.lang = langFor(script);
      }
      return box;
    }),
  );
  return row;
}

function section(...parts) {
  const made = document.createElement('section');
  made.className = 'page-section';
  made.append(...parts);
  return made;
}

// pattern:    from data/grammar/patterns.json
// settings:   the settings, for the script being learned and the sound
// known:      what the learner knows (knownFrom in grammar.js)
// trustBadge: the box saying how far to trust a text (wordPage.js)
// tappable:   fills an element with text whose Chinese words can be tapped
//             (tappableText in wordPage.js)
// extra:      optional, elements to put before the credits
// inLesson:   true in Learn, where it says that this is new
export function pageOf(pattern, { settings, known, trustBadge, tappable, extra = [], inLesson = false }) {
  const { script } = settings;
  const heading = document.createElement('div');
  heading.className = 'page-heading';
  const title = document.createElement('h2');
  title.className = 'page-word pattern-title';
  title.lang = langFor(script);
  title.textContent = pattern.title[script];
  const levels = [levelName('hsk', pattern.hsk), ...(pattern.tbcl ? [levelName('tbcl', pattern.tbcl)] : [])].join(' · ');
  const label = paragraph(inLesson ? 'pattern-step' : 'pattern-label', `${inLesson ? `${t('grammar.newPattern')} · ${levels}` : t('grammar.label', { level: levels })} `);
  const [badge, badgeText] = trustBadge(t('page.noteBadgeAi'), t('page.noteUncheckedLabel'), t('grammar.unchecked'), 'unchecked');
  label.append(badge);
  heading.append(label, title);

  const example = (sentence, ...before) => {
    const block = document.createElement('div');
    block.className = 'pattern-example bar';
    block.append(
      ...before,
      withSentenceListen(markedSentence('pattern-zh', sentence[script], script, tappable, sentence.pinyin), sentence.simplified.replaceAll('*', ''), settings),
      paragraph('page-pinyin', sentence.pinyin),
      englishLine('pattern-english', sentence),
      ...glossLine(glossesFor(sentence, known), script),
    );
    return block;
  };
  const draw = (item) => {
    if (item.text !== undefined) {
      return mixedParagraph('page-note', item.text, script, tappable);
    }
    if (item.word) {
      const word = mixedParagraph('pattern-when-word', item.word, script, tappable);
      return example(item.example, word, mixedParagraph('pattern-when', item.when, script, tappable));
    }
    if (item.example) {
      return example(item.example);
    }
    const block = document.createElement('div');
    block.className = 'pattern-example';
    block.append(signedSentence(false, item.wrong[script], script, tappable), signedSentence(true, item.right[script], script, tappable), englishLine('pattern-english', item));
    return block;
  };
  const parts = pattern.parts.map((part) => {
    const items = part.items.map(draw);
    if (!part.heading) {
      return section(...items);
    }
    const headingLine = document.createElement('h3');
    tappable(headingLine, inScript(part.heading, script), script);
    return section(headingLine, ...items);
  });

  const short = document.createElement('div');
  short.className = 'pattern-short';
  short.append(paragraph('pattern-short-title', t('grammar.inShort')), mixedParagraph('', pattern.short, script, tappable));

  return [
    heading,
    paragraph('page-meaning own', pattern.meaning),
    ...pattern.formulas.map((formula) => formulaRow(formula, script)),
    badgeText,
    ...parts,
    short,
    ...(pattern.later ? [mixedParagraph('hint', pattern.later, script, tappable)] : []),
    ...extra,
    credits(pattern),
  ];
}

// Whose the sentences are, those of the page and of its practice. The
// authors on Tatoeba are named, as their license (CC BY) asks.
function credits(pattern) {
  const sources = [
    ...pattern.parts.flatMap((part) => part.items).map((item) => item.example?.source ?? item.source),
    ...pattern.cards.map((card) => card.source),
  ].filter(Boolean);
  const authors = [...new Set(sources.filter((source) => source.startsWith('Tatoeba')).map((source) => source.split(' ')[2]))].sort((a, b) => a.localeCompare(b));
  const box = document.createElement('div');
  box.className = 'page-sources';
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'link-button';
  all.textContent = t('page.allCredits');
  all.addEventListener('click', () => document.getElementById('credits-dialog').showModal());
  box.append(
    ...(authors.length > 0 ? [paragraph('hint', t('grammar.byTatoeba', { authors: formatList(authors) }))] : []),
    paragraph('hint', t(pattern.tbcl ? 'grammar.sources' : 'grammar.sourcesHsk')),
    paragraph('hint', t('grammar.byAi')),
    all,
  );
  return box;
}
