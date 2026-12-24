# Local development data

Large files that are fetched once for development and never shipped with the app. Everything here except this file is git-ignored.

## `wiktionary/`

Wiktionary's Chinese entries as machine-readable data, from [kaikki.org](https://kaikki.org/dictionary/Chinese/) (made with Wiktextract; CC BY-SA and GFDL, as Wiktionary is). Kept here so that scripts look things up locally instead of asking kaikki.org's server character by character (the owner's request, 2026-10-13).

- `kaikki.org-dictionary-Chinese.jsonl.gz`: every Chinese entry, one JSON object per line, about 155 MB compressed (1.2 GB unpacked; it is read compressed). Fetch it with:

      curl -o local/wiktionary/kaikki.org-dictionary-Chinese.jsonl.gz https://kaikki.org/dictionary/Chinese/kaikki.org-dictionary-Chinese.jsonl.gz

- `glyph-origins.tsv`: made from it by `node scripts/wiktionary-glyph-origins.js`: one line per character with what Wiktionary says about how the character came to be written as it is (`character<TAB>text`). This is what the scripts that prepare material for learning notes read.

## `word-list-sources/`

The files `scripts/build-word-lists.js` builds the HSK and TOCFL lists from (and Unicode's `CJKRadicals.txt`, which `scripts/build-radicals.js` builds the deck of radicals from), kept so that a rebuild does not download them again (the owner's wish, 2026-10-14; the TOCFL committee's server can take minutes for its 10 MB zip). The script fetches whatever is missing by itself, from the addresses at its top, so there is nothing to do by hand. Delete a file to have it fetched again.

The app itself uses none of this. What is written with its help (the learning notes) has to carry Wiktionary's license, CC BY-SA.

## `anki-decks/`

Real shared Anki decks, for trying the Anki import (`docs/anki.md`) on something bigger and messier than `tests/fixtures/anki/` (2026-10-21). AnkiWeb hands out its download links only to someone signed in, so these come from GitHub, where their makers publish them as files. Their licenses are unclear or non-commercial: they stay here, never in the app or the repository.

- `downloads/`: the decks as published, with no study history. Fetch them with:

      cd local/anki-decks/downloads
      gh release download v2.4 -R krmanik/Anki-xiehanzi -p 'Anki-xiehanzi-Old-HSK-2012.apkg' -p 'Anki-xiehanzi-Kangxi-Radicals-Free.apkg'
      curl -sSLO https://github.com/mrinalmanu/hanzi_3000_anki/raw/HEAD/hanzi_3000.apkg
      curl -sSLO https://github.com/missermann/anki-chinese/raw/HEAD/Ch_book1.apkg

  - `Anki-xiehanzi-Old-HSK-2012.apkg`: simplified, HSK 1–6 of 2012 in six nested decks, 4,995 notes with audio ([Anki-xiehanzi](https://github.com/krmanik/Anki-xiehanzi); word lists by Alan Davies, non-commercial).
  - `Anki-xiehanzi-Kangxi-Radicals-Free.apkg`: the 214 radicals, two note types in a Recognize and a Write deck.
  - `hanzi_3000.apkg`: 3,184 traditional characters with zhuyin ([hanzi_3000_anki](https://github.com/mrinalmanu/hanzi_3000_anki), no license given).
  - `Ch_book1.apkg`: the words and grammar points of a Taiwan textbook's first book, traditional, ten kinds of card a word ([anki-chinese](https://github.com/missermann/anki-chinese), no license given).
- `study-data/`: the same decks with made-up study histories of three learners, exported by Anki itself in its different formats. Made by `scripts/anki-study-data.py` (what each learner does is written there); it needs `local/anki-venv` (`tests/fixtures/anki/README.md`):

      local/anki-venv/bin/python -I scripts/anki-study-data.py local/anki-decks/downloads local/anki-decks/study-data

## `strictness/`

Tools for tuning the writing grading (the owner's feedback, task 9, 2026-10-24; findings in `strictness/README.md`). `hw.cjs` is a copy of `node_modules/hanzi-writer/dist/index.cjs.js` with `strokeMatches` and `parseCharData` exported at its end (MIT); make it again after updating Hanzi Writer:

    { cat node_modules/hanzi-writer/dist/index.cjs.js; echo; echo "module.exports.__strokeMatches = strokeMatches; module.exports.__parseCharData = parseCharData;"; } > local/strictness/hw.cjs

`recordings/` holds the owner's files from "Record my raw input" (Settings › For testing): their own writing, kept here, never committed.

## `source-check/`

The trial of the "From the sources" check on learning notes (`docs/history.md`, roadmap, "How sure a note is"; 2026-10-25). `sources.mjs` gives the three sources as keyed entries (`wikt:`, `mmah:`, `cedict:`); `gather.mjs` picks notes spread over a file and writes their sources for the claim-splitting pass; `verify.mjs` checks every quote word for word in its entry and writes the judge's input (claim and passage only); `tally.mjs` puts the passes together into `results.json` and `report.md`. `trial/` holds the first 50 notes of HSK 3.0 level 1 with every pass's output.

## wikipedia-dynasties/

English Wikipedia's articles on the Chinese dynasties and periods of the 朝代歌 (Xia to Qing, the Three Kingdoms' states, Yinxu, the Grand Canal, "Dynasties of China"), as plain text, fetched once on 2026-11-05 so the Opus judge of `study-aids/batch-20` could check the dynasty notes' history claims (the owner: Wikipedia, for these dynasty facts only). Source: `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&formatversion=2&titles=<title>`, one request per article, paced for the API's rate limit. CC BY-SA 4.0; used for checking, nothing copied into notes.

## logo/ (icon drafts, 2026-11-10)

- `logo-original.png`: the commissioned 兔 (three versions), copied from the owner's Downloads; `tu-1..3.png` cut from it.
- `paper.jpg`: cropped from "Old paper2.jpg", Wikimedia Commons, public domain (https://commons.wikimedia.org/wiki/File:Old_paper2.jpg; originally The Digital Yard Sale's free textures). Fetched through the Commons API at 1280px.
- `styles.html`: draft icon styles A/B/C (`?style=a&size=512`), drawn with headless Chromium.
- `washi.jpg`: a 250px square of the cream sheet in "Washi(Sugihara paper).JPG", Wikimedia Commons, by Tomomarusan, CC BY 2.5 (https://commons.wikimedia.org/wiki/File:Washi(Sugihara_paper).JPG), enlarged to 512 and brightened 12%. Full photo in `paper-candidates/washi-full.jpg`.
- `moon.html`: the moon icon with real paper, no glow (`?paper=old|washi&turn=180&size=512`); `moon-compare.png` compares them with the current icon.
- `sky-ink.jpg`: the inside of "Ink-stain-texture-15.jpg", Wikimedia Commons, by designshard, CC BY 2.0 (https://commons.wikimedia.org/wiki/File:Ink-stain-texture-15.jpg), a white spot patched, lightness mapped onto the night greens. Full photo in `ink-candidates/`.
- `dot-1..3.png`: the dot stroke (丶) cut from each 兔, used small as stars.
- `moon.html` now also takes `tu=1|2|3`, `sky=ink`, `stars=dots`, `rough=1`; `bg-compare.png` shows them.
- `speck-1..4.png`: four tiny real ink specks from the calligrapher's sheet, used as stars (`starstyle=specks`); `moon.html` also takes `layout=c` and `starstyle=mixed|aligned|specks`; `starstyle-compare.png` shows them.
- The commissioned 兔 (`logo-original.png`): by the calligrapher 南蠻大熊, licensed CC BY 4.0 (the owner, 2026-11-10). Credit them by that name.

## moe-dictionary/ (Taiwan forms check, 2026-11-11)

- `dict-revised.json`: Taiwan's Ministry of Education 重編國語辭典修訂本 as JSON, from g0v/moedict-data (`curl -L -o dict-revised.json.xz https://raw.githubusercontent.com/g0v/moedict-data/master/dict-revised.json.xz`, then `xz -dk`). The text is the ministry's, CC BY-ND 3.0 TW; used to check `data/wordlists/form-fixes.tsv` (which form is a word, which "a variant of" it), nothing copied into the repository.

## stroke-sources/ (stroke-order audit, fetched 2026-11-16)

Other projects' stroke orders, fetched once to compare against our stroke data (Hanzi Writer's, from Make Me a Hanzi and AnimCJK) and to seed the list of natural alternate orders for the audit. Development only: nothing here is shipped, copied into the app, or committed (the owner, 2026-11-16, "download everything").

- `unihan/Unihan.zip`: Unicode's Unihan database, stroke counts (`kTotalStrokes`) and radical-stroke data only; it has no stroke order and no per-region counts. Unicode License v3. `curl -fsSL -o local/stroke-sources/unihan/Unihan.zip https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip`
- `kanjivg/kanjivg-20260714-main.zip`: KanjiVG release r20260714, one SVG per kanji with stroke order and stroke types. **Japanese** orders, so a difference from ours may be the Japanese standard, not a variant. Copyright Ulrich Apel, CC BY-SA 3.0. `curl -fsSL -o local/stroke-sources/kanjivg/kanjivg-20260714-main.zip https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714-main.zip`
- `zispace-data-strokes/`: github.com/zispace/data-strokes, the mainland standard GF 0023-2020 as SVG. **No license stated**, so it only ever stays here. `git clone --depth 1 https://github.com/zispace/data-strokes local/stroke-sources/zispace-data-strokes` (3.9 GB on disk: 8,105 SVGs, one per character of the 通用规范汉字表, with `chars.tsv` giving each character's stroke count and a `sequence` column)
- Taiwan's 國字標準字體筆順學習網 downloads (the list of the 4,808 common characters, 6,063 stroke-order PNGs, a CSV of animation links) were fetched and deleted again (the owner, 2026-11-16: not useful; no stroke order as data, and non-commercial terms). Taiwan stroke order has no machine-readable source here.
- `commons/`: the Wikimedia Commons CJK stroke order project's file lists (names only, no images): `tbw.json` (Taiwan black-and-white, 10), `torder.json` (Taiwan animations, 7), `jbw.json` (Japan, 102). Each file is one where that standard's order differs from the mainland one (the page says overlaps are redirects). Fetched with the MediaWiki API, `action=query&list=categorymembers&cmtitle=Category:<Tbw.png|Torder.gif|Jbw.png>_stroke_order_images&cmtype=file&format=json`.
- The MOE dictionary is not here: it is in `moe-dictionary/` above.

## FSRS weights fitted to the owner (step 0, 2026-11-12; `docs/cards.md`)

- `node24/`: Node 24.22.3 for Linux, which the optimizer needs (this computer's Node is 22). From nodejs.org, checked against its `SHASUMS256.txt`: `curl -fsSLO https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt`, then the `node-v24…-linux-x64.tar.xz` it names, `sha256sum -c`, `tar xJf`.
- `fsrs-binding/`: `@open-spaced-repetition/binding` 0.6.1 (BSD-3-Clause), the optimizer, and `ts-fsrs` 6.0.0 for FSRS-7's default weights: `PATH=local/node24/node-v24.22.3-linux-x64/bin:$PATH npm install --ignore-scripts @open-spaced-repetition/binding@0.6.1 ts-fsrs@6.0.0` inside it.
- `fsrs-browser/`: `fsrs-browser` 6.6.0 (`npm pack fsrs-browser@6.6.0`), only read, never run: it fits FSRS-6 only and needs shared memory.
- `fsrs-fit/`: `fit.mjs` (fits and scores default and fitted weights, FSRS-6 and FSRS-7, all kinds and each kind; run with `local/node24/node-v24.22.3-linux-x64/bin/node local/fsrs-fit/fit.mjs local/backups/<backup>.json [all|no-skritter-same-day]`), `table.mjs` (the results as a table: `node local/fsrs-fit/table.mjs local/fsrs-fit/results-*.jsonl`), `inspect.mjs` (a check of the optimizer's items), and the results of 2026-11-12.

## measure-words/ (measure-word sources, fetched 2026-12-06)

The two sources of `data/measure-words/measure-words.tsv` (`scripts/build-measure-words.js`, `data/measure-words/README.md`), and one looked at and not used.

- `cedict_ts.u8`: CC-CEDICT, unpacked (CC BY-SA 4.0). `curl -fsSL https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz | gunzip > local/measure-words/cedict_ts.u8`
- `kaikki.org-dictionary-Chinese.jsonl.gz`: Wiktionary's Chinese entries as extracted by wiktextract (156 MB; CC BY-SA 4.0 and GFDL), with `kaikki-date.txt`, the date of the extract (the server's Last-Modified). `curl -fsSL -o local/measure-words/kaikki.org-dictionary-Chinese.jsonl.gz https://kaikki.org/dictionary/Chinese/kaikki.org-dictionary-Chinese.jsonl.gz`, then `curl -sI` the same address for the date.
- `tatoeba-cmn.tsv`: Tatoeba's Mandarin sentences (CC BY 2.0 FR), tried 2026-12-06 for filling gaps by counting 一本書-like phrases: without splitting sentences into words it is too unreliable (件 for 毛 from 毛衣). `curl -fsSL https://downloads.tatoeba.org/exports/per_language/cmn/cmn_sentences.tsv.bz2 | bunzip2 > local/measure-words/tatoeba-cmn.tsv`
- `peek.mjs`: prints what the Wiktionary extract says about some words (`node local/measure-words/peek.mjs 書 東西`).
- `venv/`: a Python environment with jieba 0.42.1 (MIT), for splitting Chinese sentences into words (the owner allowed it here, 2026-12-07). `python3 -m venv local/measure-words/venv && local/measure-words/venv/bin/pip install jieba`. `corpus.py` uses it (`local/measure-words/venv/bin/python -I local/measure-words/corpus.py`): the measure words seen in Tatoeba's sentences, into `corpus-found.json`. `gap.mjs`: the nouns of the lists without measure words, into `gap-missing.tsv`. `jieba-words.txt` is made by `corpus.py`.
- `zhwiki-20261201-pages-articles.xml.bz2`: Chinese Wikipedia, every article (3.5 GB; CC BY-SA 4.0), dump of 2026-12-01, for counting measure words with nouns in real writing (the owner, 2026-12-07: "do wikipedia"). `curl -fsSL -C - -o local/measure-words/zhwiki-20261201-pages-articles.xml.bz2 https://dumps.wikimedia.org/zhwiki/latest/zhwiki-latest-pages-articles.xml.bz2` (the `latest` name moves on; the date is the Last-Modified of the file). `wiki.py` reads it (`local/measure-words/venv/bin/python -I local/measure-words/wiki.py <dump>`; a second argument in MB stops early, into `wiki-trial.json`) into `wiki-found.json`; `wiki-peek.mjs` prints what it found for some words; `candidates.mjs` picks the candidates for the nouns without measure words into `candidates.json`.
- `pilot.mjs` picks the 100 pairs of the pilot check (beginner-level nouns, seen 10+ times on Wikipedia, the 的 rule on; drawn again 2026-12-08 with the two filters below and one pair a noun: 49 with no measure word known, 51 adding one) into `pilot.json` and `pilot.tsv`, and the filters' counts and examples into `filters.txt`; `pilot-csv.mjs` writes `pilot.csv`. `pilot-old.json` is the first draw (2026-12-07, the one the Claude judges answered). `workload.mjs` counts the pairs a full check would take; `sample.mjs` prints a sample of `candidates.json`.
- **The two filters** (the owner, 2026-12-08): no 個 among the Wikipedia candidates, and no noun that is hardly ever counted on its own. `pool-nouns.mjs` lists the list nouns with any candidate (`pool-nouns.tsv`; `all new` for every level, the ones not yet answered, into `pool-nouns-new.tsv`); they were split into `counted/batch-NN.tsv` (00–03 the beginner levels, 04–13 the rest) and asked of Sonnet subagents with `counted/brief.md` ("is this noun, used on its own, ever counted with a measure word?"), answers in `counted/answers-NN.json`; `counted.mjs` joins them into `counted.json` (4,789 nouns, 1,705 "hardly ever"), which `pilot.mjs` and `filter-all.mjs` read, so the filter runs again without asking again. `filter-all.mjs` applies both filters to all the results: `candidates-filtered.json`, counts in `filter-all.txt`. `candidates.json` was rebuilt with the 的 rule on 2026-12-08; the earlier one is `candidates-before-de-rule.json`.
- `pilot-no-de.json`: the first pilot draw, made before the 的 rule; the Sheet was filled again from the counts with the rule the same day (only 3 pairs in common: the pool changed).
- `pilot-simplified.mjs` writes the pilot in simplified characters with English and Chinese headers (`pilot-simplified.csv`), what the review Sheet holds (the owner, 2026-12-07), in the Sheet's Pairs columns since 2026-12-08 (the sentences joined beside the pair, then Verdict, "Feels regional?", Note); traditional is turned into simplified with the app's dictionary, longest word first (乾隆 stays, 乾淨 becomes 干净).

## cedict-raw/ (simplified forms check, 2026-12-08)

- `cedict.txt`: CC-CEDICT as released, with its "variant of" notes (CC BY-SA 4.0), release of 2026-12-08: `curl -sSfL -o local/cedict-raw/cedict.txt.gz https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz && gunzip local/cedict-raw/cedict.txt.gz`.
- `scan-variants.mjs`: lists words in the simplified columns of `data/notes/` that CC-CEDICT gives only as a variant of another simplified form (`docs/history.md`, "Notes and word lists").

## text-check/ (Italian and German read through, 2026-12-08; `docs/translations.md`)

- `changed-keys.mjs` lists the keys new or changed since a commit; `brief.md` is the reviewers' brief; `it-1.json` to `de-2.json` their chunks and `*-findings.json` their findings; `verify.mjs`, `apply.mjs` and `check-applied.mjs` check, apply and confirm them.

## measure-words-claude/ (the pilot answered by Claude, 2026-12-08; `docs/words.md`, "Measure words")

- `judge-a.json`, `judge-b.json`: two Claude judges' answers to the 100 pilot pairs, made apart and before the reviewer started, to the reviewer's instructions (`brief.md`); `pilot-simplified.csv` is the Sheet's copy as they saw it. Never put into the Sheet. These answer the first draw (`measure-words/pilot-old.json`), not the Sheet's pairs since 2026-12-08. Not redone: the owner dropped Claude judges (2026-12-08; a native speaker checks the pairs).

## learning-research/ (measurements for `docs/learning-research.md`, 2026-12-10 and -11)

Counts only, from the owner's backup; run each with `node <script> local/backups/<backup>.json` (`intervals.mjs` takes `fit-results-2026-12-04.jsonl` instead). For the recount around 2026-12-24, run them on a fresh backup.
- `measure.mjs`: pass rate by card kind, split by imported or app-set interval and by another card of the word earlier that day.
- `primed.mjs`: whether a pass helped by such a card fails more at the card's next review.
- `time.mjs`: review time by card kind, last 30 days.
- `intervals.mjs`: intervals of a writing card answered Good, default against fitted weights. `fit-results-2026-12-04.jsonl` is `local/fsrs-fit/fit.mjs` run on the backup of 2026-12-04 (`no-skritter-same-day FSRS-6`).

## `synced/`

The owner's synced data, brought up to date by `node local/synced/pull.mjs` (read-only) instead of from backups exported by hand (the owner, 2026-12-24). Run it before a task that needs the owner's data, and read `synced/README.md` first.
