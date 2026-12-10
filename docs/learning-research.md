# How the app teaches, checked against learning research

A review of 2026-12-10 (the roadmap's "A review of the app against current learning research"; the page explaining the design comes after it, the owner choosing where). For each part of how the app teaches and schedules: what the research says, whether the app agrees, and where the research is too thin to say. Recommendations are at the end; nothing here is built.

**How sources were checked.** "Checked" means its existence and main finding were confirmed in this session from an abstract, the publisher's page or a summary of the paper; no full text was read. "From memory" means not checked in this session. Numbers from the owner's data are from the backup of 2026-12-04 (counts only; `measure.mjs`, kept outside the repository).

## The owner's data, first

App reviews in the 60 days to 2026-12-04, of cards past their learning steps (FSRS state "review"), the share answered right (not Again):

| Card kind | All | After a Skritter or Anki interval | After an interval the app set | Another card of the word answered earlier that day | None that day |
|---|---|---|---|---|---|
| writing | 72% of 2,299 | **65%** of 1,470 | **84%** of 829 | 84% of 249 | 70% of 2,050 |
| tone | 88% of 1,484 | 86% | 93% | 94% of 262 | 86% |
| meaning | 98% of 1,607 | 98% | 97% | 98% | 98% |
| pinyin | 98% of 1,302 | 98% | 98% | 99% | 98% |

Three things follow, and they matter more than any single paper below:

1. **Much of the writing cards' shortfall (and so of the leeches) is inherited.** Writing cards whose last interval came from Skritter are answered right 65% of the time; those the app scheduled itself, 84%, near the 90% asked for. The cards differ in other ways too (the imported ones are older and were scheduled by another program), so this is not proof, but it says the leech load should shrink as imported cards pass through the app's own schedule once.
2. **Meaning and pinyin cards are over-reviewed.** At 98% against a 90% target, their intervals are too short; time goes into reviews that teach little. Either the default weights fit these cards badly, or self-grading is lenient (see "Self-grading"), or both. Fitting weights per card kind (planned, `docs/cards.md`) addresses the first.
3. **A word's other card earlier the same day props up writing and tone answers** (84% against 70%; 94% against 86%). The scheduler takes such a pass as the memory holding up over the whole interval, when it was partly refreshed minutes before. It concerns about one review in ten.

## Where the app agrees with the research

**Everything is a test, not a re-read.** Every card asks the learner to produce the answer before seeing it. Retrieval practice is among the best-supported findings in learning research (Roediger and Karpicke 2006; Dunlosky and others 2013, rating practice testing and spaced practice as the two most useful of ten techniques; from memory).

**Writing from the meaning, the hardest direction.** The writing card shows the meaning and asks for the characters. Practicing in the direction one will use carries over best: learning to produce a word builds productive knowledge better than learning to recognize it (Mondria and Wiersma 2004; Webb 2009; the summary checked, not the papers). In Chinese, handwriting builds knowledge of a character's form (Guan, Liu, Chan, Ye and Perfetti 2011, *Journal of Educational Psychology* 103:509, adult learners, checked), and writing ability goes with reading ability in children (Tan, Spinks, Eden, Perfetti and Siok 2005, *PNAS* 102:8781, checked; a correlation in one study). Handwritten review keeps the form better than review through pinyin typing (Chen and others, cited in the Perfetti lab's work, checked at summary level).

**Spaced, with a model of each card's memory.** FSRS spaces each card by a model of its memory; spacing is the other top-rated technique. Which retention to aim for is a trade between time and remembering, with no single right value (the FSRS project's "optimal retention", checked); the app offers 80–95%, which is reasonable.

**Missed cards come back the same day.** Bringing a forgotten card back in the sitting until it is right, then again on later days, is "successive relearning", which gives durable memory at little cost (Rawson and Dunlosky's line of work, e.g. 2013, *Journal of Experimental Psychology: General* 142:1113, checked as a citation). A later study found recalling three times in the first sitting beat once, but the difference was gone after three relearning sessions (checked at summary level). The app's 1- and 10-minute steps, with forgotten cards put first, fit this.

**Getting it wrong is fine if the answer follows at once.** A failed attempt followed by the right answer helps learning (Kornell, Hays and Bjork 2009, checked; Metcalfe 2017, *Annual Review of Psychology*, checked), but the benefit was lost when a short delay came between the attempt and the answer, and it appeared only for related pairs (Grimaldi and Karpicke 2012, *Memory & Cognition* 40:505, checked). The app's stroke-by-stroke feedback is as immediate as feedback gets, and the printed character appears under the learner's own strokes when a character is done, which is the correct answer shown in full (corrective feedback has to include the right answer; a 2021 review in *Psychonomic Bulletin & Review*, checked).

**Learn shows first, then tests.** Testing before teaching helps when the learner can make a related guess; for an unknown character there is nothing to guess from (Grimaldi and Karpicke's unrelated pairs). So the lesson's order (look, trace, outline, then from memory) is right, and so is its fading support. Copying beats tracing for young children learning characters (Naka 1998, *Memory & Cognition*, citing Japanese studies; checked at summary level), and the lesson does not stop at tracing.

**Aids come after the attempt.** Learning notes, tips and the word page appear only after a card is answered, so they never stand in for the retrieval itself.

**Leeches: trace, then from memory.** Tracing is close to copying; the from-memory step that now follows it is retrieval with feedback, which is the better-supported half. Tracing alone would be weak.

**Mnemonics only where they pay, and retested.** Mnemonics help at once but can be forgotten faster than rote learning: for Chinese characters, imagery mnemonics lost their lead within a week (Wang and Thomas 1992, *Language Learning* 42:359, checked). The authors suggested self-made mnemonics might last longer. Learners who made their own mnemonics for characters recalled meanings best, but spent more time doing it (Kuo and Hooper 2004, *Educational Technology Research and Development* 52(3), 92 high-school students, checked; meaning, not writing). A pilot of 8 learners (arXiv 2611.01973, 2026, checked) looked at self-made stories and writing; too small to settle anything. The app gives mnemonics to leeches only, brings the card back in the sitting, and lets the learner write their own: as close to the evidence as one can get.

**"I know this word" is checked.** An Easy answer brings the card back in about 8 days, so a wrong claim is caught soon. Learners overrate what they know (below), so this check matters.

**Not too much leech work in one day.** Studying the hardest items past a point gives little ("labor in vain", Nelson and Leonesio 1988, from memory). The budget of 10 is a reasonable answer; its own evidence (37 light days in the owner's data) is thin, and the recount on 2026-12-24 is the right next step.

## Where the app and the research part

**Cards of one word on the same day.** The app keeps a word's cards 3 minutes apart; Anki, by default, moves them to another day. Answering one card of a word reminds the learner of the others: in the owner's data, writing cards are answered right 84% of the time when another card of the word came earlier that day, against 70% otherwise. That success is recorded as if the memory had lasted the whole interval, so the next interval is too long. This is the spacing effect seen from the other side: a retrieval shortly after another one strengthens memory less (from memory; the general lag effect). **The research and the data favor moving a word's other due cards to the next day**, at least for writing and tone cards, and at least for cards past their learning steps. New cards in their first day are a different case: their siblings' closeness is part of learning them.

**Self-grading.** Meaning and pinyin cards are graded by the learner. Students grading their own recall tend to accept answers that are partly wrong, and stop studying too soon as a result (Dunlosky and Rawson 2012, "Overconfidence produces underachievement", *Learning and Instruction*; from memory). With 98% right on these cards, leniency is likely part of it. A cheap counter, with some support: say the answer aloud, or in the mind in full (with the tone), before revealing it; the research on judging one's answer against the correct one favors comparing a definite answer to it (from memory, thin).

**Tones of words, not tones alone.** Advanced learners name tones on single syllables well and still store many words with a wrong or missing tone; tone-word learning is a separate problem from hearing tones (Pelzl and others 2019, *Studies in Second Language Acquisition* 41:59, checked). The tone card asks for each character's tone in the word, which targets this directly, and 88% right against 98% for pinyin says it catches what the self-graded pinyin card lets through. Listening is the gap: Pelzl's learners failed at recognizing words by ear. The owner decided against listening cards (2026-10-30); the research would put a listening card for tones first if that is ever reconsidered.

**Handwriting costs time.** In a randomized trial with learners of Chinese as a foreign language, extra handwriting practice was an inefficient use of study time for recognizing and acquiring words (Lu, Ostrow and Heffernan 2019, "Save Your Strokes", *AERA Open*, checked at summary level; its reported effects need the full text). For a learner whose goal is reading, writing every word is expensive; for this app's purpose, writing is the goal. The app already lets a learner turn writing cards off; the page explaining the design should say plainly what writing does and does not buy.

## Where the research is thin

- **Grading a word by its weakest character.** One missed character fails the word, and the word card carries the schedule. Whether characters or words should be the unit of review in writing practice has, as far as found, no direct study. The weak-characters box and the leech cause analysis work around it.
- **Example sentences.** Learning words with a translation beat learning them from sentence context in one well-known study, especially for weaker learners (Prince 1996, *Modern Language Journal* 80:478, checked); a 2016 review calls the question unsettled. Sentences being optional, after the word is learned, is safe.
- **Radicals and components.** A meta-analysis of 11 studies found radical-based teaching helped recall of meanings, not radical awareness; one study found radical and stroke information got in the way; another found sound awareness, not knowledge of phonetic parts, mattered (all checked at summary level). The app shows components on the word page and in tips without drilling them, which is about where the evidence is.
- **Confusable characters.** No study was found comparing mixed against grouped practice of similar-looking characters for learners. Seeing two similar characters side by side helped learners tell them apart in one preprint (2025, checked at summary level). An idea for later, not a recommendation.
- **Streaks.** The evidence on streaks is almost all Duolingo's own, and correlational (learners with a 7-day streak are more likely to come back; checked). Duolingo also reports that allowing a missed day or two raised daily use slightly. Keeping streaks off-switchable and never mean is the careful position.
- **Learn's from-memory step comes straight after the outline.** Recall right after seeing an answer is easy and does little; recall after a short gap is harder and helps more (the retrieval effort hypothesis, Pyc and Rawson 2009; from memory). The new cards' 1- and 10-minute steps in Review supply that gap, so this matters little.

## Recommendations, most useful first

Each would be planned on its own, with the owner, before building.

1. **Fit FSRS weights per card kind** (already planned), and reconsider once the data allows. Meaning and pinyin at 98% are the clearest waste of review time in the app.
2. **Measure, then decide on, moving a word's other due cards to the next day** for cards past their learning steps. The data above is the first measurement; a second (does the next review after a primed pass fail more often?) would settle it.
3. **Watch the imported writing cards wash out.** Recount the writing pass rate for imported against app-set intervals with the leech budget's recount (around 2026-12-24); if the imported cards stay far below, consider rebuilding their schedule from their whole history with FSRS (`replay`), which is the app's own model rather than Skritter's.
4. **A nudge to commit to the answer before revealing** it on meaning and pinyin cards (a line in the card's first-time help, not a new step). Cheap; thin evidence.
5. **For the page explaining the design:** the agreements above, written for learners, with the one honest cost: handwriting is slow, and the app is for learners who want to write.

## Papers to read in full

The checks above rest on abstracts and summaries. To confirm the points the recommendations lean on, the full texts most worth having (the owner offered university access):

- Dunlosky and Rawson 2012, "Overconfidence produces underachievement", *Learning and Instruction* 22 (self-grading; recommendation 4).
- Rawson and Dunlosky 2013, "Relearning attenuates the benefits and costs of spacing", *Journal of Experimental Psychology: General* 142:1113 (same-day returns).
- Lu, Ostrow and Heffernan 2019, "Save Your Strokes", *AERA Open* (open access; the actual effects).
- Kuo and Hooper 2004, *Educational Technology Research and Development* 52(3) (self-made mnemonics).
- Wang and Thomas 1992, *Language Learning* 42:359 (mnemonics fading, Chinese characters).
- Any study of sibling or same-day priming in spaced-repetition data (none found; worth a librarian's search).
