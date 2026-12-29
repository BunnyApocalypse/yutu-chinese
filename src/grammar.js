// Grammar patterns: plain calculation, no page (docs/grammar.md). The pages'
// content is data/grammar/patterns.json; grammarPage.js shows it.

// The patterns that a word's page links to.
// ids:  the IDs of the word shown, or of the dictionary's entries for it
// word: its record if it is one of the learner's; a pattern's card links to
//       its pattern
export function patternsForWords(patterns, ids, word = null) {
  return patterns.filter((pattern) => pattern.id === word?.pattern || pattern.words.some((id) => ids.includes(id)));
}

// Which levels the list is sorted by: as chosen there, else Taiwan's for
// someone learning traditional characters, and HSK's for others.
export function levelsFor(settings) {
  return settings.grammarLevels || (settings.script === 'traditional' ? 'tbcl' : 'hsk');
}

// The patterns by level: [{ level, patterns }], the lowest first, those that
// the TBCL list doesn't have (level null) last. by: 'hsk' or 'tbcl'
export function patternsByLevel(patterns, by) {
  const levels = [...new Set(patterns.map((pattern) => pattern[by] ?? null))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  return levels.map((level) => ({ level, patterns: patterns.filter((pattern) => (pattern[by] ?? null) === level) }));
}

// An example sentence cut at its asterisks, which stand around the pattern's
// own words: "他八點*才*起床。" → a list of { text, key }, key true for those.
export function markedPieces(sentence) {
  return sentence
    .split('*')
    .map((text, index) => ({ text, key: index % 2 === 1 }))
    .filter((piece) => piece.text !== '');
}

// The same sentence with a gap for each of the pattern's words.
export function withGap(sentence) {
  return markedPieces(sentence)
    .map((piece) => (piece.key ? '＿'.repeat(Array.from(piece.text).length + 1) : piece.text))
    .join('');
}

// ---- Cards in Review ----
//
// A pattern's card is kept as a sentence (sentences.js) with one field more,
// `pattern` (the pattern's ID), so that decks, scheduling, removing, syncing
// and combining treat it as any sentence. What differs:
//   - Its ID ends in "|pattern", so it is never the same record as the plain
//     sentence, which the learner may study too, on a schedule of its own.
//   - Its only card is the one of kind 'meaning', and it asks which of two
//     words goes in the gap (questionFor, choiceCard.js): right is Good,
//     wrong is Again.
// A version of the app that does not know the field asks it as a plain
// sentence, on the same card and schedule.

export const isPatternCard = (word) => word.pattern !== undefined;

export const patternCardId = (traditional) => `${traditional}|pattern`;

const plain = (sentence) => sentence.replaceAll('*', '');

// What one of a pattern's practice.cards asks:
// { example, answer, rule, compare (an example or undefined), choices }
export function questionOf(pattern, card) {
  return {
    example: pattern.examples[card.example],
    answer: card.answer,
    rule: card.rule,
    compare: pattern.examples[card.compare],
    choices: pattern.practice.choices,
  };
}

// The same for a card in Review, found by its sentence; null if the pattern
// no longer has it (its texts were corrected since). It is then asked as a
// plain sentence.
export function questionFor(patterns, word) {
  const pattern = patterns.find((each) => each.id === word.pattern);
  const card = pattern?.practice?.cards.find((each) => plain(pattern.examples[each.example].traditional) === word.traditional);
  return card ? questionOf(pattern, card) : null;
}

// The records for a pattern's cards that are not among `words` yet, ready
// for Review at once, queued after every word there is.
export function newPatternCards(pattern, words, deckId, now) {
  const known = new Set(words.map((word) => word.id));
  let order = words.reduce((highest, word) => Math.max(highest, word.order), -1);
  return pattern.practice.cards
    .map((card) => {
      const example = pattern.examples[card.example];
      const traditional = plain(example.traditional);
      return {
        id: patternCardId(traditional),
        kind: 'sentence',
        pattern: pattern.id,
        traditional,
        simplified: plain(example.simplified),
        pinyin: example.pinyin,
        definition: example.english,
        cloze: { traditional: card.answer, simplified: card.answer },
        addedAt: now,
        learnedAt: now,
        decks: [deckId],
      };
    })
    .filter((record) => !known.has(record.id))
    .map((record) => {
      order += 1;
      return { ...record, order };
    });
}

// ---- Practice on the pattern's page ----

// One round of a pattern's practice: each card once, in the order given, and
// a card answered wrong again at the end until it is right. Nothing is
// saved: these cards are not scheduled, and are not reviews.
//
// cards: the pattern's practice.cards, already shuffled
//
// Returns { card(), answer(choice), next(), total, rightFirst() }:
//   card():         the card up now, or null when the round is over
//   answer(choice): records the answer; true if it is right. Only the first
//                   answer to a card counts.
//   next():         goes on to the next card, once this one is answered
//   rightFirst():   how many cards were right the first time they came up
export function createPatternRound(cards) {
  const queue = [...cards];
  const missed = new Set();
  let answered = null;
  return {
    total: cards.length,
    card: () => queue[0] ?? null,
    answer(choice) {
      if (answered === null) {
        answered = choice === queue[0].answer;
        if (!answered) {
          missed.add(queue[0]);
        }
      }
      return answered;
    },
    next() {
      if (answered === null) {
        return;
      }
      const card = queue.shift();
      if (!answered) {
        queue.push(card);
      }
      answered = null;
    },
    rightFirst: () => cards.length - missed.size,
  };
}
