# Grammar patterns

`patterns.json`: the app's pages on grammar patterns (`docs/grammar.md`), 126 of them, and the sentences that practice them. **Drafted by an AI model (Claude) on 2026-12-28 and 29 and 2027-01-01; no speaker of Chinese has read them yet.** The app says so on each page.

Each pattern has:

- `id`, `title`, `meaning`; `hsk`, its level in the HSK 3.0 syllabus (7 is its level 7–9; the patterns not in it are placed by their words); `tbcl`, its level in the TBCL list, left out if it isn't there. Each use of a word is a pattern of its own; they are in the order they are met.
- `words`: the IDs of the words whose page links to the pattern (`把|ba3`).
- `formulas`: the pattern in boxes; `key` marks its own words.
- `parts`: what the page says, in order, each with an optional `heading` and `items`: a `text`; an `example`; a `word` with `when` it is used and an example; or a `wrong` sentence with the `right` one.
- `short`: the page in a sentence; `later`: what it leaves for another page.
- `seeAlso`: another `pattern` (its ID), or a word, and what it is.
- `cards`: the practice sentences, at least six. `kind` `build`: `pieces`, `also` (other right orders, as places in `pieces`), `extra` (a piece not needed), `firstGiven`. `kind` `choose`: `gapped`, `answer`, `others`. Each has its `rule`.

A sentence has the pattern's own words between asterisks, pinyin, English, `glosses` (its words above the page's level) and its `source`: `TBCL 197` is an example of that point of the TBCL list, `Tatoeba 123 name` a sentence by that author, a self-declared native speaker, on https://tatoeba.org, `AI` one written for the app by Claude. Of the 767 practice sentences 206 are from Tatoeba, 5 from TBCL and 556 are AI. Some of Tatoeba's were changed from simplified to traditional characters.

Chinese is given in both scripts; `tests/grammar.test.js` checks the file.

## Source and license

The choice of patterns, their levels and the sentences marked `TBCL` are from the grammar list (語法點表) of the Taiwan Benchmarks for the Chinese Language, National Academy for Educational Research (國家教育研究院), https://coct.naer.edu.tw, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The HSK levels are from the test's syllabus of November 2025 (source: www.chinesetest.cn); none of its sentences are here. The sentences marked `Tatoeba` are by the authors named, licensed under [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/); each page names them. The other script's versions, pinyin, English where the source had none, and everything else are ours. This file as a whole is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), not the GPL of the app's code.
