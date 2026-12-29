# Grammar patterns

A supplement (the owner, 2026-12-28): patterns are met through the words and sentences studied, not as a course with a queue of its own. Research behind it: `docs/learning-research.md`, "Grammar". **55 patterns** (17 of HSK 1, 28 of HSK 2, 10 of HSK 3, which has 18 to come), **shown only in the test copy** and while developing (`GRAMMAR_SHOWN` in `src/grammarPage.js`): the texts were drafted by Claude and no speaker of Chinese has read them. The owner tries it first, then Chinese teachers are asked.

## What there is

- **The texts:** `data/grammar/patterns.json` (its README: fields, sources, license), in English like the learning notes, both scripts. Fetched once by `src/grammarLoader.js`; plain calculation in `src/grammar.js`.
- **"Grammar" in the ☰ menu** (`grammar-button`) opens a pop-up (`grammar-dialog`, `src/grammarPage.js`): the list, then a pattern's page: formula in boxes, how it works (with the dashed AI box), examples, common mistakes, see also. Back and the phone's Back go up one screen first.
- **The list** is by HSK level or by Taiwan's (TBCL, with about where that is in TOCFL), switched at the top (`section-switch`; the owner, 2026-12-28) and remembered (`grammarLevels`); until chosen, Taiwan's for someone learning traditional, HSK's for others (`levelsFor`). Levels fold (`grammar-level`), the first open; plain rows, "4 cards" on those that have some.
- **Each use of a word is a pattern of its own, at its own level** (the owner, 2026-12-29): 了 "done" and 了 "changed", 會 "know how" and 會 "will", 還 "also", "still" and "even more". The levels are those of the two lists; `hui-will` alone was placed in HSK 2 by us. The order in the file is the order the uses are met in.
- **On a word's page**, a word belonging to a pattern (`words` in the file, by ID, so 把 bǎ and not 把 bà) links to it (`sectionFor`); beyond three, the rest are folded under "More uses".
- **"Practice this pattern"** (those with `practice`: 就 / 才, 的 / 得 / 地, 會 / 能 / 可以, 再 / 又, 不 / 沒): the pattern's cards once through, one missed coming back until right. Nothing is saved.
- **"Add 4 cards"** (the same) puts the same cards in Review, in a deck the learner picks; **"Remove them"** takes them all out (not offered from Review or Learn). Their reviews stay, as every review does.

## The cards in Review

The owner wanted them in the daily review from the start, not only in the practice (2026-12-28).

- The card shows the English and the sentence with a gap; 就 or 才 is tapped in the grades' place (keys 1 and 2; 3 for "Next card"). Then the answer, pinyin, the rule and the opposite sentence. **Right is Good, wrong is Again**, saved at "Next card" with the word chosen (`chosen` in the review). Looking back at it gives the ordinary grades. `showChoiceCard` in `src/review.js`; drawn by `src/choiceCard.js`, shared with the practice.
- The choices and "Next card" are in one row (`docs/pitfalls.md`), not two as in the first pictures.
- **Kept as a sentence** (`kind: 'sentence'`) with one field more, `pattern` (the pattern's ID), and an ID ending in `|pattern`, so it never touches the same sentence studied as a plain one. Its only card is the `meaning` one (`cardCatalog.js`), whatever the settings for sentences. No database, backup or sync format changed.
- **An app that does not know the field** (`stable`, if both copies share a sync code) asks it as a plain sentence, reading and writing cards, on the same schedule: `BATCH_FORMAT` was not raised for that reason.
- **Texts corrected later:** the question is looked up in the file by the sentence (`questionFor`). If the sentence is gone, the card is asked as a plain sentence; remove and add the cards to get the new ones.
- Not edited (no Edit on its page or card).

## Open

- What the readers say about the texts (the questions are in the git-ignored `local/drafts/grammar-patterns/`).
- The other 18 patterns of HSK 3; cards for more patterns, only where one answer can be right.
- Grammar offered with the level decks and coming up in Learn, on by default with a pop-up leading to its setting (the owner, 2026-12-28): to be drawn first.
- Before a release to `stable`: `GRAMMAR_SHOWN`, the note at the top of the list (`grammar.trial`), "What's new".

Tested in `tests/grammar.test.js`, `tests/browser/grammar.browser.js`, and `accessibility.browser.js`.
