# Grammar patterns

A supplement (the owner, 2026-12-28): patterns are met through the words and sentences studied, not as a course with a queue of its own. Research behind it: `docs/learning-research.md`, "Grammar". **A trial with three patterns** (把, 就 / 才, 雖然…但是), **shown only in the test copy** and while developing (`GRAMMAR_SHOWN` in `src/grammarPage.js`): the texts were drafted by Claude and no speaker of Chinese has read them. The owner tries it first, then Chinese teachers are asked.

## What there is

- **The texts:** `data/grammar/patterns.json` (its README: fields, sources, license), in English like the learning notes, both scripts. Fetched once by `src/grammarLoader.js`; plain calculation in `src/grammar.js`.
- **"Grammar" in the ☰ menu** (`grammar-button`) opens a pop-up (`grammar-dialog`, `src/grammarPage.js`): the list, then a pattern's page: formula in boxes, how it works (with the dashed AI box), examples, common mistakes, see also. Back and the phone's Back go up one screen first.
- **On a word's page**, a word belonging to a pattern (`words` in the file, by ID, so 把 bǎ and not 把 bà) links to it (`sectionFor`).
- **"Practice this pattern"** (就 / 才 only): the pattern's cards once through, one missed coming back until right. Nothing is saved.
- **"Add 4 cards"** (就 / 才 only) puts the same cards in Review, in a deck the learner picks; **"Remove them"** takes them all out (not offered from Review or Learn). Their reviews stay, as every review does.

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
- Cards for 把 (nothing to choose between) and two-part patterns (two gaps); more patterns (a pilot of about 12).
- Before a release to `stable`: `GRAMMAR_SHOWN`, the words "a trial" (`grammar.trial`), "What's new".

Tested in `tests/grammar.test.js`, `tests/browser/grammar.browser.js`, and `accessibility.browser.js`.
