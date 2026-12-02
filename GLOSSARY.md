# Glossary

Names for the ideas in the code, so that the code, the docs and conversations use the same words. Each entry says what the word means here and where it lives; the decisions behind it are in the area's file in `docs/`.

- **Card catalog** (`src/cardCatalog.js`, `createCardCatalog`): the one place that says which cards a word can have: the kinds Review asks (`hasCardType`), the steps its lesson teaches (`lessonStepsFor`), its cards in the other script (`otherCardsOf`), the script it is studied in, its reading and tone answers, and the words found to have no stroke data, per script. Review, Learn, practice and the Progress tab all ask it. It knows nothing of what is on screen. `docs/cards.md`, "The card catalog".
- **Study log** (`src/studyLog.js`, `createStudyLog`): the one place that decides what is saved when the learner answers: a grade (`record`), a correction when looking back (`correct`), a word known or learned, other-script forms learned, a leech suspended, a card started over. It saves through a small store and hands back what was saved; Review shows it. `docs/cards.md`, "The card catalog".
