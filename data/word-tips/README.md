# Word tips

A way to remember **which characters make up a word**: a short picture tying the meanings of its characters to the word's meaning ("Everything you could buy came from 東 east or 西 west: things."). Shown on the word's page ("How to remember it" (the word's), `docs/word-page.md`), and in Review when a word's writing card keeps being forgotten though its characters are written well in other words (a leech of the word, not of a character; `docs/cards.md`), under the line giving each character's meaning. Read by `src/wordTips.js`.

`tips.tsv` has one word a line, with tabs between the columns:

1. the word in traditional characters
2. its reading, numbered as in the app's word IDs (`tiao2jian4`)
3. the tip, in English, naming the word's characters only as `{1}`, `{2}`, …, which the app replaces with the characters in the script studied, so one tip serves both scripts
4. each character's sense as used in this word, in order, with `|` between them (`study|one who` for 學生), shown in the line above the tip in place of the dictionaries' general meanings (from 2026-12-04; a line without it falls back to those)

A word with `-` in place of a tip has none (its senses plainly add up: 上課, `to attend|class`) but is kept for its senses, which Review's line uses when the word keeps being forgotten. Its page shows nothing. A character used only for its sound, as in a loanword, has the sense `sound only` (咖啡, `sound only|sound only`; from 2026-12-05).

A word whose characters' meanings plainly add up to it (學習: study + practice) has no tip: the line of meanings is enough.

## How they were made, and how far to trust them

Written on 2026-12-04 by an AI model (Anthropic's Claude Sonnet) to a short brief, for the 83 words that were leeches of the word in the owner's study then (all in the HSK and TOCFL lists or the learning notes' `extra.tsv`). For each word the model was given its reading and meaning (CC-CEDICT), each character's meaning as the app's link shows it (its sense as read in the word, from Make Me a Hanzi and CC-CEDICT: `charSense` in `src/wordTips.js`) and the start of the word's learning note. A tip is a picture to remember the word by, not its history, and makes no claims about origins or usage. Checked by script (each character named, no other Chinese, no pinyin, 140 characters at most); then a second model (Claude Opus) read each one for a meaning given wrong, a picture calling up the wrong characters, history passed off as fact, and tips that don't help: 5 reworded. Four more were reworded by hand where the judge's wording said a sense twice. 54 tips; 29 words declined. (A first round, written against Make Me a Hanzi's first meanings before the link took the sense as read in the word, was set aside: it gave 條 "clause" where the link said "strip".) **From the same day, the lists' other words** (the owner: in level order up to about B2), 100 a batch by the same process, one Sonnet writer and one Opus judge a batch (`local/word-tips/`, git-ignored); by 2026-12-08, every list word with a learning note: 4,810 words (batches 1 to 48), 652 with a tip. Only for words that already have a learning note (the owner, 2026-12-07): a word without one gets its tip with its note. **From 2026-12-05, also with the learning notes** (HSK 2.0 level 6 onward): the Sonnet writer of a word's learning note writes its word tip too, to the same rules, and the notes' Opus judge reads it once, its wording applied as it is (`local/study-aids/`, git-ignored); 190 words in the first four batches, 69 with a tip. **On 2026-12-24, words whose notes came before that:** all of HSK 3.0 level 6 (625) and the first 575 of HSK 2.0 level 6 (to 局部), by the first process: 1,200 words (batches 49 to 60), 134 with a tip. The same day the last 411 (batches 61 to 64: the rest of HSK 2.0 level 6 and 40 words of TOCFL level 5 and HSK 3.0 levels 7-9), 57 with a tip: every word of two or more characters in the HSK and TOCFL lists has been through this now. **No person has checked them.** They may be wrong, and are meant to be corrected by hand: edit the file.

## License

Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), <https://creativecommons.org/licenses/by-sa/4.0/>. Credit: the 玉兔中文 (Yutu Chinese) contributors. The meanings they draw on are from CC-CEDICT (CC BY-SA 4.0) and Make Me a Hanzi's dictionary (LGPL). They are not covered by the GPL that applies to the app's code, and are kept as separate data files.

On 2026-12-28, 605 more words, those new on the HSK 3.0 list of November 2025 (written with their notes, batches 147 to 158; judged once, then settled): 11,701 in all.
