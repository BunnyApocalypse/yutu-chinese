# 玉兔中文 (Yutu Chinese; formerly Hanzi Trainer)

A local-first Chinese character writing trainer: a PWA built as an alternative to Skritter. For the owner first, on their own devices, and for any learner who wants it (`docs/goals.md`).

## Hard constraints

- **Vanilla JavaScript.** Vite is the only build tool. No frameworks and no TypeScript.
- **No backend**, with one exception: opt-in syncing through our own small server, which only ever receives files encrypted on the device (`docs/sync.md`, the owner, 2026-11-07). Otherwise static files only. **All user data lives in IndexedDB** on the device.
- **Must work offline.** Nothing is fetched from the internet at runtime; stroke data is served from the app's own address (`public/char-data/`, `public/char-data-tw/`), never from Hanzi Writer's CDN loader.
- **Hanzi Writer** does stroke display and grading; don't replace it with a custom recognizer. The one agreed exception is the joined-stroke check in `src/shortcuts.js` (Hanzi Writer can't grade one drawn stroke against two textbook strokes).
- **Traditional and simplified are both first-class.** Never assume one script. **Traditional means Taiwan-standard forms** (為 with 9 strokes, 辶 and 艹 with 4).

## Must-have writing features

The owner would not use the app without these:

- **Raw input:** the learner's own handwriting stays on screen as drawn. Always call it "raw input" (the owner, 2026-10-12); Skritter's term for it must not appear in the app, docs or code. It matters on a tablet with a stylus too.
- **Common handwriting shortcuts are accepted** (子 in 2 strokes); the textbook stroke count is not forced.
- **Grading is not fussy:** small, awkward strokes (the ㇇ of 子) pass when written reasonably.

## Licensing

- App code: GPL-3.0-only (`LICENSE`).
- Stroke data (`data/animcjk/`, `hanzi-writer-data`): Arphic Public License, GPL-incompatible. Kept as separate data files the app loads; never paste it into source or relicense it.
- `data/cedict/` (dictionary, tone table) and `data/grammar/`: CC BY-SA 4.0.
- `public/fonts/opendyslexic/` (the OpenDyslexic font, a setting): SIL Open Font License 1.1, which the FSF counts as GPL-incompatible; kept as separate font files like the stroke data.
- New dependencies must be GPL-compatible (MIT, BSD, Apache-2.0, LGPL, GPL). New data or code keeps its license in its own folder with a README (source and license), and gets a line in "Credits and licenses" (`credits-dialog` in `index.html`).

## Working with the owner

The owner reads Python and JavaScript comfortably but is not a developer.

- US English spelling everywhere (UI, comments, identifiers, docs).
- Simple, direct code; a few small, plainly named files over abstractions. Comment anything non-obvious, and explain new concepts (browser APIs, tooling, PWA mechanics) in plain language the first time.
- **Ask before adding any dependency**; the bar is high. Approved: `hanzi-writer`, `hanzi-writer-data`, `ts-fsrs` (6, kept on FSRS-6, with its `@open-spaced-repetition/srs-kit`, 2026-12-08), `sql.js` and `fzstd` (reading Anki files, 2026-10-19), `qrcode-generator` and `jsqr` (the sync code's QR code, made and scanned, 2026-11-07), `vite` (development); Ansible, on the owner's computer only, for the sync server (`deploy/`, 2026-11-07); ffmpeg, on the owner's computer only, for making MP3s of the native speaker's recordings (`scripts/encode-recordings.js`, 2026-12-14); for the Android app when it is built, Capacitor (`@capacitor/core`, `android`, `cli`, `app`) and `@capacitor-community/text-to-speech` (2026-10-30, `docs/history.md`).
- **Fetch bulk data once and read it locally** rather than sending many requests to someone's server (2026-10-13). Development downloads go in the git-ignored `local/`, with source and fetch command in `local/README.md`.
- One milestone at a time: propose a plan before building something new, and don't build ahead.

## Commands

- `npm run dev`: dev server at http://localhost:5173; on a phone on the same Wi-Fi, the "Network" address Vite prints.
- `npm run build`: bundle into `dist/`, then (`postbuild`) pack the stroke data and write the service worker. `npm run preview` serves `dist/`.
- Both first run `scripts/copy-char-data.js` (`predev`/`prebuild`), which copies stroke data into `public/` if missing.
- `npm test`: unit tests in `tests/` (Node's test runner) for the plain-calculation code and the sync server; nothing touching the page or IndexedDB.
- `npm run sync-server`: the sync server on this computer, http://127.0.0.1:8787 (`server/README.md`).
- The real sync server, `sync.yutuchinese.com` (also `yutu.bunnyapocalypse.space`, its first name, still served): Ansible playbooks in `deploy/` (`cd deploy`, then `ansible-playbook status.yml`, `deploy.yml`, `update.yml`; `deploy/README.md`).
- `npm run test:browser`: the real app in several headless Chromium browsers at once, about four minutes (`tests/browser/CLAUDE.md`). **Don't change files while it runs**: the dev server reloads the pages and tests fail.
- `npm run compare`: the app as it is here beside `origin/stable`, the same random actions in both, every difference in a report (`tests/browser/CLAUDE.md`, "Comparing with stable"). Run it before a release and after reorganizing code.

## Process safety

- **Never use `pkill -f`, `killall`, or any pattern that can match your own shell or Claude.** Find the process with `pgrep -a` or `lsof -i :<port>` and kill that PID only.
- If a test run prints nothing for 2 minutes, stop it and investigate; don't keep waiting on a hung or stale run (the port may be taken by a parallel session).
- After an Edit, don't assume it applied before re-running tests; a silently failed edit makes the rerun meaningless.

## Worktrees

- `git fetch` first and base a new worktree on `origin/main` unless told otherwise; pull in the latest main before the full test run.
- Run git commands from inside the worktree directory.
- Avoid heredocs and long compound Bash commands (the worktree check blocks them); write a script to a file and run it, or use Edit/Write.

## Environment and verification

- **The owner uses the app as an installed Firefox PWA on Android (phone and tablet), and in the Firefox browser on the computer** (no installed desktop PWA). Not Chrome, and not the Capacitor app (not built yet). Research Firefox behavior first.
- Headless Chromium tests do **not** verify Firefox or PWA behavior (back button, edge-to-edge bars, installed-app quirks). After a fix, say what you verified and how, and list what the owner still has to check on the device.
- Never claim something was checked against a source (the Taiwan MOE dictionary, Hanzi Writer's data) unless you checked it in this session; say "not checked" otherwise.

## Content notes

- In content work, "examples" means example sentences using the word. A sentence that only describes how to write the character is not an example.

## Read before working on an area

Each area's file in `docs/` (index `docs/README.md`) has the names in the code, the owner's decisions with dates, and what is not built. Read it before changing that area.

- Adding words, dictionary, scripts, Taiwan/mainland readings: `docs/words.md`
- Cards, FSRS, Review and Learn, the lesson, leeches, suspending, the card manager, the Progress tab: `docs/cards.md`
- Decks: `docs/decks.md`; HSK, TOCFL and radical lists, reading fixes: `docs/word-lists.md`
- Importing from Anki (.apkg, .colpkg), imported schedules: `docs/anki.md`
- Importing from Skritter (the .zip its support sends): `docs/skritter.md`
- `changedAt`, removal marks, `formerIds`, combining backups: `docs/merging.md`
- Syncing between devices, the sync server: `docs/sync.md`
- Dependencies, updates, Dependabot, the SBOM, the deploy's actions: `docs/supply-chain.md`
- The word page, sentences, sound: `docs/word-page.md`
- Grammar patterns and their cards: `docs/grammar.md`
- Writing a character (raw input, shortcuts, the frame, stroke orders, gestures): `docs/writing.md`
- **Before touching the study area, `src/quiz.js`, `src/wordFlow.js`, Hanzi Writer, or anything that changes heights on the review screen: `docs/pitfalls.md`**
- Service worker, offline packs, the two deployed copies: `docs/offline.md`
- How the app teaches, checked against learning research: `docs/learning-research.md`
- The Italian and German texts: `docs/translations.md`
- Introduction, tips, menu, Settings, looks, shared sizes, accessibility: `docs/interface.md`; the pass over the looks: `docs/ux-review.md` (pictures of every screen: `node scripts/ux-atlas.js`)
- Every file, one line each: `docs/layout.md`
- Long-term goals, testers: `docs/goals.md`
- Handover, roadmap, testing sessions: `docs/history.md`
- Browser tests: `tests/browser/CLAUDE.md`; learning notes: `data/notes/CLAUDE.md` (both load by themselves)

**When something is built or changed**, write the decision into its area's file: what it does, names in the code, the owner's choice and date. Keep it to what is true now, not how it got there; git has the rest. Add to this file only a rule that cuts across the whole code. It is loaded into every session.

## Rules that cut across the code

- **IDs are the same on every device.** A word's ID is `<traditional>|<pinyin>` (a sentence `<traditional>|sentence`, a grammar pattern's card `<traditional>|pattern`, a radical `<traditional>|radical`); review IDs are random (`randomId()` in `src/db.js`; `crypto.randomUUID()` fails on the LAN address), except reviews brought over from Anki or Skritter, named after their own (`anki-…`, `docs/anki.md`; `skritter-…`, `docs/skritter.md`) so a second import adds nothing. Never auto-incrementing keys.
- **Every review is logged and never deleted**, and never changed except when corrected in the same sitting of Review (looking back, `docs/cards.md`); what an answer saves is built in `src/studyLog.js`, nowhere else; cards can be rebuilt from reviews (`replay` in `src/scheduler.js`). Removing a word deletes its cards, never its reviews, and leaves a mark in `removed`.
- **`changedAt` is stamped by `src/db.js`'s saving functions, never by callers**; a change the app makes by itself to old records passes `{ stamp: false }`. Compare records without it (`changedFields`, `withoutBookkeeping` in `src/wordRecord.js`).
- **Every field of a word record is declared in `src/wordRecord.js`**: whether the pop-up panel's form owns it or editing carries it over, and how combining devices treats it. A new field gets its line there; `tests/wordRecord.test.js` fails for a field not declared.
- **Changing the store layout** means raising `DATABASE_VERSION` in `src/db.js`, handling existing databases in `onupgradeneeded` by `oldVersion`, and usually raising the backup version (the database at 4, the backup at 2; old backups must still be read). Testers' data is always carried over.
- **Every setting the learner can choose is declared in `src/settingsList.js`**, with its default and its control; `tests/settingsList.test.js` fails for one that is read but not declared, or whose control in `index.html` differs. Settings that belong together are changed with `settings.changeAll`.
- **A setting that belongs to the device** goes in `DEVICE_SETTINGS` in `src/merge.js`, or combining backups takes it from the other device.
- **A word's script comes from `scriptFor(word, settings)`** (`src/words.js`), never `settings.script`. Card IDs come from `cardIdFor` / `allCardIds` and the helpers beside them (`src/session.js`), never built by hand. Which cards a word can have comes from the card catalog (`src/cardCatalog.js`), never worked out from the settings by hand.
- **`word.pinyin` may be empty or not syllables** (sentences, radicals); code reading it must cope.
- **Interface text is never written into the code or `index.html`**: it goes in `src/text/en.js` under a key and is shown with `t('key')` or a `data-t…` attribute (`src/text.js`, `docs/interface.md`, "Interface text and translations"); dates, numbers and lists through its `format…` functions; code acts on a `reason` code, never on a message's wording. A new or changed English text gets its Italian and German in `src/text/it.js` and `de.js` too (`docs/translations.md`); `node scripts/missing-text.js it` lists what is missing.
- **Chinese on the page is marked with `lang`** (`langFor` / `fillMixed` in `src/lang.js`), and anything tapped is at least 24px tall; `tests/browser/accessibility.browser.js` checks both, with contrast, in both looks.
- **Always pass the script to `loadCharData`** (`src/charData.js`, the only place stroke data is loaded); never cache stroke data by character alone, never hard-code a stroke number. `src/quiz.js` is the only file importing Hanzi Writer, `src/scheduler.js` the only one importing ts-fsrs.
- **The app is reloaded with `reloadPage()`** (`src/backButton.js`), never `location.reload()`: a reload is otherwise canceled by the Back button's changes to the history made just after it (`docs/interface.md`, the Back button).
- **Addresses are built with `import.meta.env.BASE_URL`**, never a leading `/` (the build is relative).
- **Anything kept per site** (a cache, `localStorage`, a database) is named apart for the test copy (`__CHANNEL__`), or the test copy changes what the stable one relies on.
- **Nothing that identifies a tester** goes into the repository (names, contacts, identifying quotes): say "a tester". Testing notes live in the git-ignored `local/testing/`.
- **Content from Skritter stays on the owner's devices**: never commit an export or anything derived from one (`exports/` is git-ignored); print counts, not words.
- **Colors, text sizes, spacing, corners and tap heights are named once at the top of `src/style.css`** (colors with a light and a dark value); use `var(--name)`, never a value written out (`docs/interface.md`, "Dark mode" and "Shared sizes"). Buttons are of four kinds: `primary` (one a screen), plain, quiet `link-button`, `danger`. **The writing area stays the biggest thing on the screen** and the same size in every step; room is found by trimming the rows around it (`docs/pitfalls.md`).

## Deploying

- **The app is at https://yutuchinese.com** (`docs/offline.md`), published by this repository's `.github/workflows/deploy.yml`: **stable** from the `stable` branch at `/app/` (testers, the owner's data), **test** from `main` at `/app/test/`, and **at the top the page about the app** (`site/`, built from `stable` by `npm run build:site`; `docs/offline.md`, "The page about the app"). A push to `main` deploys both, unless it changes only `docs/` or Markdown files; or by hand, `gh workflow run deploy.yml`. The old address (`bunnyapocalypse.github.io/yutu-chinese/`) is forwarded by GitHub.
- **Never push unless the owner has said to** (2026-10-15): no branch, not at the end of a session or a background job. Commit freely; say what is committed and not pushed. **Except** (2026-10-19): right after a push the owner asked for, when they ask to clean up or hand over, commits of handover notes and other docs only (nothing in the app) are pushed without asking; say so.
- **Always hand over before pushing** (the owner, 2026-11-08): the handover at the top of `docs/history.md` is written and committed before the push, so it goes up with the work.
- **To release:** ask the owner, write the entry at the top of `src/changes.js` (the "What's new" pop-up: what a learner will notice, a few lines), then `git push origin main:stable` and `git push origin main`; the push to `main` deploys both copies. If `main` had nothing new to push, `gh workflow run deploy.yml`.
- **Releases:** "test" is the test copy, "stable" the app. A release to stable needs its What's New entry when it changes something in the app; none for changes to the website only (page title, search description, the page about the app; the owner, 2026-11-23), and **none for generated content** (learning notes, character tips, word tips and their senses; the owner, 2026-11-01, again 2026-12-08). After a stable release, check whether the test copy needs redeploying too.
- When you do watch a deploy, get the real run ID from `gh run list` (never guess one), and report it done only after `gh run watch <id>` succeeds. A Pages failure at "syncing_files" or the publish step is usually a Pages stall, not the code: start a fresh run.
- **No need to watch a deploy run** after pushing (the owner, 2026-10-19): push and move on, unless the change could affect the build itself (`package.json`, `vite.config.js`, `scripts/`, the workflow, the service worker or offline packs).
- If a deploy fails with "Fetching artifact metadata failed" or hangs at Pages ("Timeout reached"), don't re-run it; start a fresh run (`gh workflow run deploy.yml`).
- The repository is `BunnyApocalypse/yutu-chinese`, with capitals.

## Standing facts

- **Start with the handover at the top of `docs/history.md`**; the roadmap (agreed 2026-10-18) follows it.
- **The name is 玉兔中文** (Yùtù Zhōngwén, "Jade Rabbit Chinese"; the owner, 2026-10-15); "Yutu Chinese" where Chinese can't be marked with `lang` (plain text, file names); the home-screen label is "玉兔 Yutu", the browser tab "玉兔中文 Yutu Chinese: Chinese vocabulary and writing practice" (`docs/goals.md`). The database (`hanzi-trainer`) and backup format (`hanzi-trainer-backup`) keep the old name for good.
- **The owner studies in the app for good** (2026-10-26), with their Skritter history imported (`exports/`, git-ignored; `docs/skritter.md`).
- **Tried by the owner:** sentences (liked, 2026-11-04), leeches (2026-11-06), syncing between their devices (2026-11-09), combining backups between real devices (works, 2026-11-12).
- `tests/words.tsv` has 109 test words; the app itself starts with none.

## Agent skills

### Issue tracker

GitHub Issues on `BunnyApocalypse/yutu-chinese` (`gh` CLI); public, so nothing about testers or from Skritter. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: decisions live in the `docs/` area files (no `docs/adr/`), with an optional root `GLOSSARY.md`. See `docs/agents/domain.md`.
