# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase. This repo is **single-context**: one app, one set of docs.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, if it exists.
- **The area's file in `docs/`** (index: `docs/README.md`; the list "Read before working on an area" in `CLAUDE.md`). Each holds the names in the code, the owner's decisions with dates, and what is not built. Before the study area, `src/quiz.js`, `src/wordFlow.js` or Hanzi Writer, also `docs/pitfalls.md`.

If `GLOSSARY.md` doesn't exist, **proceed silently**. Don't flag its absence; don't suggest creating it upfront. The `/domain-modeling` skill creates it when terms actually get resolved.

## Where decisions go

**This repo has no `docs/adr/`, and none should be created.** A decision is written into its area's file in `docs/` (what it does, names in the code, the owner's choice and the date), keeping to what is true now (`CLAUDE.md`, "When something is built or changed"). Where a skill says "record an ADR", do that instead. A decision that cuts across the whole code goes in `CLAUDE.md`.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md` and the `docs/` area files. Don't drift to synonyms they avoid. Some terms are fixed by the owner: for example "raw input" (never Skritter's term), "removal marks", "leeches".

If the concept you need isn't named anywhere yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag conflicts with recorded decisions

If your output contradicts a decision recorded in a `docs/` area file or `CLAUDE.md`, surface it explicitly rather than silently overriding:

> _Contradicts the owner's decision in `docs/cards.md` (2026-10-26), but worth reopening because…_
