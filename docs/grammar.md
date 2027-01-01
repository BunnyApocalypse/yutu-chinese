# Grammar patterns

A supplement (the owner, 2026-12-28): patterns are met among the words studied, not as a course with a queue of its own. Research behind it: `docs/learning-research.md`, "Grammar". **126 patterns** (HSK 1 to 6: 17, 29, 28, 25, 12, 3; HSK 7–9: 12), **shown only in the test copy** and while developing (`GRAMMAR_SHOWN` in `src/grammarPage.js`): the texts were written by Claude and no speaker of Chinese has read them. Chinese teachers are to read them before `stable`.

The texts, 767 practice sentences and what both are made of: `data/grammar/README.md`. Plain calculation: `src/grammar.js`. Fetched once by `src/grammarLoader.js`.

## The pages and the list

- **A pattern's page** (`src/grammarText.js`, `pageOf`) teaches: what it is for first, an example beside each thing said, what goes wrong (✕ and ✓), "In short" at the end, then whose sentences they are. The same page is the first step of the lesson. A dashed AI box beside the level; "AI" after each sentence no speaker of Chinese wrote.
- **Its Chinese can be tapped** (the owner, 2027-01-01) for the popup with reading and meaning, as a learning note's (`tappableText` in `src/wordPage.js`, `docs/word-page.md`): the sentences, the texts and headings, "In short", what a page says under "See also", and the answer and its rule on a card (`answerParts`), never the question. A sentence's words come from its own pinyin and are read as there (得 is "děi" where it means "must"); in a text, the page's own words as its `words` say (得 "de", 過 "guo"; `tappableFor`), others as usual. The pattern's own words are colored after the words became buttons (`colorKeys`), as the two need not end at the same place (看*到*). Not the title and the formula.
- **"About this word" opens the word's page on top**, and closing it returns to the grammar page. The two pop-ups can lie over each other in either order: the one asked for is closed and opened again to come to the top, and `src/backButton.js` follows, so the phone's Back closes the top one.
- **"Grammar" in the ☰ menu** (`grammar-button`) opens a pop-up (`grammar-dialog`, `src/grammarPage.js`) with the list, by HSK level or by Taiwan's (TBCL, with about where that is in TOCFL), switched at the top (the owner, 2026-12-28) and remembered (`grammarLevels`); until chosen, Taiwan's for someone learning traditional, HSK's for others (`levelsFor`). Back and the phone's Back go up one screen first.
- **Each use of a word is a pattern of its own, at its own level** (the owner, 2026-12-29): 了 "done" and 了 "changed", 會 "know how" and 會 "will". `hui-will` was placed in HSK 2 by us, and so were the HSK levels of the 26 pages written for Taiwan's list (below). The order in the file is the order the uses are met in.
- **All levels, and Taiwan's list too** (the owner, 2027-01-01): the 71 pages after the first 55 are 18 of HSK 3, 27 of HSK 4 to 7–9, and 26 for points of the TBCL list that the HSK plan left out (有的…有的, 按照, 難怪, 幸虧, 將 …), placed in HSK by their words. Of the 496 TBCL points about 384 have a page; most of the other 112 are single words (其實, 甚至, 所謂). HSK's 7 to 9 is one level, 7 in the file, shown "HSK 7–9" (`levelName`).
- **On a word's page**, a word belonging to a pattern (`words` in the file, by ID, so 把 bǎ and not 把 bà) links to it (`sectionFor`); beyond three, the rest are folded under "More uses".
- **On an HSK or TOCFL level's deck**: "Grammar for this level", which opens the list there (`src/grammarDeckLine.js`).
- **"Practice this pattern"**: six of its sentences once through, one missed coming back until right. Nothing is saved. Not offered over a card or lesson.

## In Learn

The owner chose this from pictures, 2026-12-29; what a learner can ask for (next section) the same day, after trying it: with the day's words done, nothing showed that grammar was there.

- **When** (`nextPattern` in `src/grammar.js`): at most one new pattern a day, after two of the day's words (`patternAmong` in `src/learn.js`). It counts as one toward "New words per day". A pattern comes up when its own words are learned (two of them where it has more), at least four of its sentences can be read, and the uses of the same word met before it are remembered (their card has left the first, short steps).
- **Which level:** in HSK or TOCFL decks, up to the level reached there (`levelReached`; a sentence may have two new characters). With other decks, any pattern that fits what the learner knows, the easiest first, a sentence having at most one new character (the owner's idea). Tried on the lists' own order, five words a day (2026-12-29): the first page on about day 12 (HSK) or 21 (TOCFL), 20 pages by day 80 or 56.
- **The lesson** (`src/grammarLesson.js`): the page, read at one's own pace; then "Try it", three sentences, the page a tap away, a miss tried again. Nothing in it is graded. "I know this: skip it" at the end of the page is as "I know this word". Nothing is saved until the lesson ends.
- **A pop-up, once** (`grammar-intro-dialog`; `grammarIntroduced` in the settings store): what this is, and the way to turn it off. As Learn opens on words while a pattern fits, also with the day's goal reached (`introduceIfReady`), or over the first page. "Show me the first page" brings the page up at once, before the words left (`patternNow` in `src/learn.js`).
- **"Grammar in Learn"** (Settings › Daily study; `grammarInLearn`, on by default, also for those who have decks). Off: no new pages; those learned stay in Review unless "Remove them from Review" is tapped (`grammarCards` false, `src/grammarSetting.js`). Nothing is deleted: the cards stop coming up (`kindFits` in `cardCatalog.js`) and go on where they were when grammar is turned on again.

## Where grammar begins

For a learner past the basics, whom Learn would take through every easy page first (the owner, from pictures, 2026-12-30). A level below which Learn brings up no page: the setting `grammarFrom`, `start` or a level such as `tbcl 3` (`startFrom`, `isBelowStart` in `src/grammar.js`). The pages below it stay in the list, can be learned from there, and have no card in Review until then.

- **"Where should grammar begin?"** in the pop-up, by the learner's list of levels (`levelsFor`), one level suggested (`suggestedStart`): the highest whose words, by their number, are about all learned (`WORDS_THROUGH`; Claude's numbers, from the lists' sizes), and that has a page that fits. The level marked there counts however the pop-up is closed.
- **"Too easy? Choose where grammar begins"** at the end of a page in Learn while there is a higher level to choose, not on a page the learner asked for. It opens the setting.
- **"Grammar levels"**, HSK or Taiwan (TBCL), in Settings above "Grammar begins at" (`grammar-levels`; the owner, 2027-01-01, two buttons chosen from pictures): the same choice as at the top of the Grammar list (`grammarLevels`). The level begun at stays when it is changed, though of the other list, until another is picked.
- **"Grammar begins at"** under "Grammar in Learn" (`grammar-from-select`). A page on screen gives way to the first of the new level (`goalChanged` in `src/learn.js`).
- **The level chosen comes up even in a deck of a lower level**; harder ones still wait for the deck.
- **A new level of patterns** can be begun at with a line in `START_LEVELS`, `START_EXAMPLES` and `WORDS_THROUGH`, and its choice in `src/settingsList.js` and `index.html`. They go up to 5: above it there are few pages.

## Asked for by the learner

The one a day is only for what Learn brings up by itself; mixing patterns in between words stays the way in, and this is beside it (the owner, 2026-12-29). One learned this way counts as the day's one, and toward "New words per day".

- **"Grammar" in Learn's deck chooser** (`src/grammarChoice.js`, `GRAMMAR_CHOICE`; after the other script's forms, if there are some), with "new page ready" or "none ready yet" after it. Always there while grammar in Learn is on (with a single deck, the chooser itself shows only once a pattern fits). Chosen, Learn has one pattern after another, by the same rules but for the one a day (`nextPattern` with `oneADay: false`), following the level of the deck chosen before; after each, "Review it now" and "Learn another pattern". 文 is in the corner in the place of the deck's picture. With none that fits, it says so and has "See all patterns". Until a deck is chosen or Learn is left.
- **"Learn this pattern"** on a pattern's page (`grammar-learn`, `canLearn` in `src/grammarPage.js`): its lesson, whatever the level and whether it fits. Not once it is learned, not over a pattern's own lesson or card, and not with the cards taken out of Review. It is there from the menu also while Review or Learn is open (the card up is left unanswered), where "Practice this pattern" is not.
- **Learn is in the menu** with no word waiting when a pattern fits, with "new grammar" beside it, and opens on grammar (`grammarReady`, `grammarIfNoWords`).

## The card in Review

- **One card for each pattern, another sentence each time** (`sentenceToAsk`): one not asked yet, the easiest to read first, else the one asked longest ago. The review keeps the sentence (`asked`) and the answer given (`chosen`).
- **Two kinds** (`src/grammarCard.js`): build the sentence from its pieces, or choose the word for a gap. Any order the judges found right counts as right (`also`); sometimes one piece is not needed, and says so; where the order is the lesson and another would be right too, the first piece is in place (`firstGiven`).
- **Right is Good, wrong is Again**, saved at "Next card". After the answer: the sentence, its pinyin, why, and a link to the page; missed three times in a row, the page is the main button (`missedLately`).
- **Words harder than the page's level are explained** under the sentence until the learner has learned them (`glossesFor`; the owner: words the learner doesn't know are fine if they are glossed).
- **Kept as a sentence** (`kind: 'sentence'`) with one field more, `pattern`, its ID ending in `|pattern`. Its only card is the `meaning` one, whatever the settings for sentences. No database, backup or sync format changed. Looking back at it gives the ordinary grades. Not edited.
- **An app that does not know the field** (`stable`, if both copies share a sync code) asks it as a plain sentence, title and meaning, on the same schedule.
- **Cards of the first trial** (2026-12-28, "Add 4 cards", one record for each sentence): they are asked as the pattern's card now, and can be removed like any sentence.
- The buttons under a card stay in one row (`docs/pitfalls.md`). The card's place is as tall as what is in it (`.card-face.grammar`), and on a wide screen the page is one column.

## Open

- What the teachers say about the texts (the questions are in the git-ignored `local/drafts/grammar-patterns/`).
- The 71 pages of 2027-01-01 had no blind test: the first 55 had their cards answered by other AI judges who did not see the answers (the other right orders, `also`, came from that). In the new ones `also` has the orders Claude thought of, so an answer that is right may be marked wrong.
- Before a release to `stable`: `GRAMMAR_SHOWN`, the note at the top of the list (`grammar.trial`), "What's new".

Tested in `tests/grammar.test.js`, `tests/browser/grammar.browser.js`, and `accessibility.browser.js`.
