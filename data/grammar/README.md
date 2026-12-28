# Grammar patterns

`patterns.json`: the app's pages on grammar patterns (`docs/grammar.md`), three so far, and the cards that practice telling 就 from 才. **Drafted by an AI model (Claude) on 2026-12-28; no speaker of Chinese has read them yet.** The app says so on each page.

Each pattern has:

- `id`, `title`, `meaning`, and `level` (its level in the TBCL list).
- `words`: the IDs of the words whose page links to the pattern (`把|ba3`).
- `formulas`: the pattern in boxes; `key` marks its own words.
- `explanation`: short paragraphs.
- `examples`: sentences, the pattern's own words between asterisks, with pinyin and English. `source`: `TBCL 197` is the example of that point of the TBCL list; `note 就` is an example sentence of the learning note for 就 (`data/notes/`); `new` was written for the page.
- `mistakes`: a wrong sentence, the right one, and why.
- `seeAlso`: another word or pattern, and what it is.
- `practice` (optional): `choices`, the words to choose from, and `cards`, each naming an example (its place in `examples`, from 0) that is shown with a gap, the `answer`, the `rule` shown after it, and `compare`, the example that says the opposite.

Chinese is given in both scripts; `tests/grammar.test.js` checks the file.

## Source and license

The choice of patterns, their levels and the sentences marked `TBCL` are from the grammar list (語法點表) of the Taiwan Benchmarks for the Chinese Language, National Academy for Educational Research (國家教育研究院), https://coct.naer.edu.tw, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The simplified versions, pinyin, English and everything else are ours. The sentences marked `note` come from `data/notes/`, whose license is CC BY-SA 4.0, so this file as a whole is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), not the GPL of the app's code.
