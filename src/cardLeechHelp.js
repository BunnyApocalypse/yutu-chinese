// Leech help on the card (leeches.js), in Review: what happens when a writing
// card that is a leech is missed, from the answer until the grades come back.
// What is shown is found and filled in by leechHelp.js; this file says when,
// and puts it on the screen.
//
// Before the grades, each missed character is traced once over its outline,
// its next stroke shown (wordFlow's trace), then written once from memory,
// with a way to remember it over the reading and the meaning (showTraceAid).
// For a leech that is not one character's alone, the word's link is there
// instead (showWordLink). Nothing is saved and the grade is the one
// suggested before; "Skip tracing", in the grades' place, goes straight to
// them. The setting `traceLeeches` (on by default) switches it off; the first
// time, a pop-up says why it happens (explainTracingOnce).
// The owner, 2026-12-01, from pictures (local/leech-mockups/).
//
// Out of review.js since 2026-12-26 (#2 of that day's architecture review,
// docs/cards.md). It never touches the grades: Review is told when tracing
// starts and ends, and puts them away and brings them back.

import { getSetting, setSetting, getReviewsOfWord } from './db.js';
import { traceAidFor, fillTraceAid, wordLinkFor, wordTipFor, fillWordLink, traceHowSpan, wordHowSpan, wordMeaningLine, ideaOf } from './leechHelp.js';
import { saveOwnCharTip, saveOwnWordTip } from './ownTips.js';
import { askOwnTip } from './ownTipDialog.js';
import { syllableAt } from './pinyinSyllables.js';
import { pastMissedChars, helpForLeech, lapsesOf, charsOf } from './leeches.js';
import { fillMixed } from './lang.js';
import { showReading } from './readingStyle.js';
import { t } from './text.js';

// elements: the page elements it controls or measures (the names in main.js):
//   its own: traceRow, skipTraceButton, tracedRightButton,
//   memoryOutlineButton, knownCharButton (the row under the writing area),
//   traceLabel, traceTip, traceDialog, traceExplainText, traceDialogTrace,
//   traceDialogOff (the first-time pop-up); Review's: studyArea (framed),
//   typeElement, pinyinElement, meaningElement (covered by traceTip);
//   showText(title, text), a pop-up with a text in full; lookUp(text), a
//   promise for its dictionary entries
// writing:  the writing card's code (wordFlow.js)
// settings: the current settings
// history:  the past reviews and what they say (reviewHistory.js)
// readingOf(word), scriptOf(word): how the word reads and is shown on the card
// tappableText(element, text, script): fills an element with Chinese that can
//   be tapped (wordPage.js)
// keepWord(word): told of a word saved with the learner's own tip
// isUp(shown): whether that card (below) is still the one on screen
// onStart(), onDone(): tracing has begun; it is over, and the grades may show
//
// A card is `shown`: Review's own { word, card } of the card on screen.
//
// Returns { cardCameUp, answered, putAway }.
export function createCardLeechHelp(elements, { writing, settings, history, readingOf, scriptOf, tappableText, keepWord, isUp, onStart, onDone }) {
  const {
    traceRow,
    skipTraceButton,
    tracedRightButton,
    memoryOutlineButton,
    knownCharButton,
    traceLabel,
    traceTip,
    traceDialog,
    traceExplainText,
    traceDialogTrace,
    traceDialogOff,
    studyArea,
    typeElement,
    pinyinElement,
    meaningElement,
    showText,
    lookUp = async () => [],
  } = elements;

  // The characters missed in the card's earlier reviews (pastMissedChars in
  // leeches.js), read as the card comes up; null until then, or if the
  // reviews don't say.
  let pastMissed = null;

  // A writing card has come up; length: how many characters are written.
  function cardCameUp(shown, length) {
    pastMissed = null;
    const { word, card } = shown;
    if (!card || lapsesOf(card) < settings.leechLapses) {
      return;
    }
    getReviewsOfWord(word.id).then((reviews) => {
      if (isUp(shown)) {
        pastMissed = pastMissedChars(card, reviews, length);
      }
    });
  }

  // The word's card has been written; result: as wordFlow's onWordDone gives
  // it; at: when, in milliseconds. Starts tracing, and shows the word's link,
  // if the card is a leech that needs them.
  function answered(shown, result, at) {
    if (!settings.traceLeeches || !history.isLeechOnceAnswered(shown.card, false, at)) {
      return;
    }
    // A leech beyond today's budget is answered like any card: tracing and
    // its way to remember it pay off when the card comes back in the same
    // sitting, which one beyond the budget doesn't (the owner, 2026-12-10).
    // The answer just given isn't saved yet, so it isn't among those missed.
    if (!history.leechFitsToday(shown.card)) {
      return;
    }
    const cause = history.causeOf(shown.card, shown.word, result.passedPerChar, pastMissed);
    const help = helpForLeech(cause, result.passedPerChar, pastMissed);
    if (help.link) {
      showWordLink(shown);
    }
    // A character the learner said they know is not traced in a word of
    // several characters (the owner, 2026-12-08); in a word of one, the
    // character is the word, and is traced.
    const severalChars = result.passedPerChar.length > 1;
    const started = writing.trace(help.trace, {
      leaveOut: severalChars ? new Set(settings.knownChars || []) : null,
      onChar: (char, index) => {
        showTraceAid(char, shown, index);
        if (writing.tracingPhase() === 'memory') {
          showMemoryOutline(false);
          return;
        }
        showTracedRight(char, shown);
        showKnownChar(char, shown, severalChars);
      },
      onCount: (number, total) => {
        const key = writing.tracingPhase() === 'memory' ? 'review.memoryCount' : 'review.traceCount';
        traceLabel.textContent = t(key, { number, total });
      },
      onPhase: () => showTraceRow('memory'),
      onDone: () => {
        if (isUp(shown)) {
          endTracing();
        }
      },
    });
    if (!started) {
      return;
    }
    onStart();
    showTraceRow('trace');
    traceRow.hidden = false;
    showTracingFrame(true);
    explainTracingOnce(shown);
  }

  // The writing area framed in the leech's red, "Leech · trace 1 of 2" set
  // into its top edge (style.css, .tracing), fading in quickly so the switch
  // from the word as written isn't sudden (the owner, 2026-12-01, from
  // pictures: local/leech-mockups/retrace-*).
  function showTracingFrame(shown) {
    studyArea.classList.toggle('tracing', shown);
    traceLabel.hidden = !shown;
  }

  // "✓ I wrote 大 right": the character traced was written right after all,
  // only judged missed (messy strokes); it is marked right, as by a tap on
  // its box, and traced no more. Also the way out for a word of one
  // character, which has no box.
  function showTracedRight(char, shown) {
    const mark = document.createElement('span');
    mark.className = 'verdict-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓ ';
    const text = document.createElement('span');
    fillMixed(text, t('review.tracedRight', { char }), scriptOf(shown.word));
    tracedRightButton.replaceChildren(mark, text);
  }

  tracedRightButton.addEventListener('click', () => writing.markTracedRight());

  // The row under the area while tracing ('trace': "I wrote 大 right",
  // "Skip tracing") or writing the traced characters from memory after it
  // ('memory': "Show outline", "Skip"; the owner, 2026-12-10). The line
  // above them says why; while tracing a word of several characters, "I
  // know 大" takes its place (showKnownChar).
  function showTraceRow(phase) {
    const memory = phase === 'memory';
    tracedRightButton.hidden = memory;
    memoryOutlineButton.hidden = !memory;
    const why = traceRow.querySelector('.trace-why');
    why.textContent = t(memory ? 'review.memoryWhy' : 'review.traceWhy');
    if (memory) {
      knownCharButton.hidden = true;
      why.hidden = false;
    }
    skipTraceButton.textContent = t(memory ? 'review.skipMemory' : 'review.skipTracing');
  }

  // "Show outline" while writing from memory: a look, after which the
  // character is written again until it is written without one (the owner,
  // 2026-12-10; wordFlow.js). shown: whether the outline is on now.
  function showMemoryOutline(shown) {
    memoryOutlineButton.textContent = t(shown ? 'write.hideOutline' : 'study.outlineButton');
  }

  memoryOutlineButton.addEventListener('click', () => showMemoryOutline(writing.toggleOutline()));

  // "I know 大: don't trace it again" (the owner, 2026-12-08, draft A of
  // local/drafts-2026-12-08/): in the trace row, for a word of several
  // characters. The character joins the setting knownChars: never traced
  // again in a word of several characters, and counted as written well in
  // finding what makes a leech (howCharDoes in leeches.js). Undone on the
  // character's own page. The verdict and the grade stay as they were.
  // It takes the place of "Tracing what you missed helps a leech stick."
  // (said by the first tracing's pop-up too), so the row stays as tall and
  // fits under the writing area on a small phone.
  function showKnownChar(char, shown, severalChars) {
    knownCharButton.hidden = !severalChars;
    traceRow.querySelector('.trace-why').hidden = severalChars;
    if (severalChars) {
      fillMixed(knownCharButton, t('review.knowChar', { char }), scriptOf(shown.word));
    }
  }

  knownCharButton.addEventListener('click', async () => {
    const char = writing.tracedChar();
    if (!char) {
      return;
    }
    const known = settings.knownChars || [];
    if (!known.includes(char)) {
      await settings.change('knownChars', [...known, char], { quiet: true });
    }
    writing.skipChar(char);
  });

  // Tracing is over: the grades as they were offered (onDone, in Review).
  function endTracing() {
    traceRow.hidden = true;
    showTracingFrame(false);
    if (wordLink && isUp(wordLink.shown)) {
      wordLink.tracing = null;
      placeWordLink();
    } else {
      hideTraceAid();
    }
    onDone();
  }

  skipTraceButton.addEventListener('click', () => writing.stopTracing());

  // Tracing left behind without being finished (the card graded by a key,
  // or another card shown): only what is on screen is put away.
  function putAway() {
    traceRow.hidden = true;
    showTracingFrame(false);
    wordLink = null;
    hideTraceAid();
    writing.dropTracing();
  }

  // The way to remember the character traced, laid over the room of the
  // reading and the meaning, from under the card's top line, so that
  // nothing moves (style.css, .trace-tip). First the character's own reading
  // and meaning ("尊 zūn to honor, to respect, to venerate"; fillTraceAid);
  // where there is no meaning, the word's reading stays as the first line
  // if the tip fits beside it (the owner, 2026-12-01). Too long, it is cut,
  // and a tap shows it all, with the character's whole definition.
  let traceAidShown = null; // { char, aid, script, reading } while shown
  async function showTraceAid(char, shown, index) {
    const aid = await traceAidFor(char);
    if (!isUp(shown) || !writing.isTracing()) {
      return;
    }
    const script = scriptOf(shown.word);
    // Written from memory after tracing: the character out of sight, and no
    // way to remember it (the owner, 2026-12-10).
    const memory = writing.tracingPhase() === 'memory';
    // ✎, to write one's own way to remember it; not while it is written
    // from memory, when no way to remember it is shown.
    const onEdit = memory ? null : () => editCharTip(char, shown, index, aid);
    // A word with its link: the link, this character marked in it.
    if (wordLink?.shown === shown) {
      wordLink.tracing = { index, memory, how: memory ? null : traceHowSpan(aid, char, script, tappableText, onEdit) };
      placeWordLink();
      return;
    }
    if (memory && !aid.meaning) {
      hideTraceAid();
      return;
    }
    // The character's syllable in the word's reading, where they match.
    const chars = Array.from(shown.word[script]).filter((each) => each.trim() !== '');
    const syllable = chars[index] === char ? syllableAt(readingOf(shown.word).primary, chars, index) : null;
    traceAidShown = { char, aid, script, reading: syllable ? showReading(syllable) : null, memory, onEdit };
    placeTraceAid();
  }

  // ✎ beside the way to remember a traced character: the learner writes
  // their own (ownTipDialog.js, the owner, 2026-12-10), shown from then on
  // in place of the tip. Saved only if it is theirs (ownTips.js): not an
  // empty box, nor the tip copied in unchanged.
  async function editCharTip(char, shown, index, aid) {
    const script = scriptOf(shown.word);
    const idea = ideaOf(aid, char, script);
    const text = await askOwnTip({ name: char, script, idea, current: aid.own });
    if (text === null || !(await saveOwnCharTip(char, text, idea))) {
      return;
    }
    // Shown with it at once, if still tracing that character.
    if (isUp(shown) && writing.isTracing() && writing.tracedChar() === char) {
      showTraceAid(char, shown, index);
    }
  }

  // ✎ beside the word's tip under its link: the learner's own for the word,
  // kept on the word record (ownTip). The card's copy of the word is
  // replaced by the one saved, or a later save of it (a leech suspended
  // when graded) would lose the tip.
  async function editWordTip(shown, tip) {
    const script = scriptOf(shown.word);
    const text = await askOwnTip({ name: shown.word[script], script, idea: tip || '', current: shown.word.ownTip || '' });
    if (text === null) {
      return;
    }
    const saved = await saveOwnWordTip(shown.word, text, tip || '');
    if (!saved) {
      return;
    }
    shown.word = saved;
    keepWord(saved);
    if (wordLink?.shown === shown) {
      placeWordLink();
    }
  }

  function placeTraceAid() {
    if (!traceAidShown) {
      return;
    }
    const { char, aid, script, reading: charReading, link, memory, onEdit } = traceAidShown;
    const text = document.createElement('p');
    text.className = 'trace-tip-text';
    if (link) {
      fillWordLink(text, link.parts, script, { current: link.current, hidden: link.hidden, how: link.how, meaning: link.meaning, showSyllable: showReading, tappable: tappableText });
    } else {
      // Its Chinese can be tapped for the popup, as in a learning note (the
      // owner, 2026-12-08).
      fillTraceAid(text, aid, char, script, charReading, tappableText, { memory, onEdit });
    }
    // The room: from under the card's top line to the bottom of the meaning
    // and the reading, whichever is lower.
    traceTip.hidden = false;
    traceTip.replaceChildren(text);
    const header = traceTip.parentElement.getBoundingClientRect();
    const typeRow = typeElement.parentElement.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-tiny')) || 4;
    const top = typeRow.bottom + gap;
    const bottom = Math.max(
      ...[pinyinElement, meaningElement].filter((element) => !element.hidden).map((element) => element.getBoundingClientRect().bottom),
    );
    const room = bottom - top;
    traceTip.style.top = `${top - header.top}px`;
    traceTip.style.height = `${room}px`;
    // How many lines the text takes in full, and how many fit.
    text.style.setProperty('--trace-lines', 'none');
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    const needed = Math.round(text.getBoundingClientRect().height / lineHeight);
    // The word's reading above, where the character's own isn't given.
    let reading = null;
    if (!link && !aid.meaning && !pinyinElement.hidden && pinyinElement.textContent !== '') {
      reading = pinyinElement.cloneNode(true);
      reading.removeAttribute('id');
      // From the second character traced on, the reading line is already
      // made invisible below (ghost): the copy must not be.
      reading.classList.remove('ghost');
      traceTip.prepend(reading);
    }
    const besideReading = reading ? Math.floor((room - reading.getBoundingClientRect().height - gap) / lineHeight) : 0;
    let lines;
    if (reading && needed <= besideReading) {
      lines = needed;
    } else {
      reading?.remove();
      lines = Math.max(1, Math.floor(room / lineHeight));
    }
    text.style.setProperty('--trace-lines', String(lines));
    // Cut: a tap shows it all, as on a long meaning (clamp.js).
    const cut = needed > lines;
    text.classList.toggle('has-more', cut);
    if (cut) {
      text.tabIndex = 0;
      text.setAttribute('role', 'button');
      text.setAttribute('aria-description', t('common.showsAll'));
      // In full: the character's reading and whole definition on a line,
      // the way to remember it on the next. Without ✎, which is no text.
      const withoutEdit = (element) => {
        if (!element) {
          return '';
        }
        const copy = element.cloneNode(true);
        copy.querySelectorAll('.own-tip-edit').forEach((button) => button.remove());
        return copy.textContent.trim();
      };
      const how = withoutEdit(text.querySelector('.trace-how'));
      const full = link
        ? [[...text.querySelectorAll('.link-part')].map((part) => part.textContent).join(' · '), how]
            .filter(Boolean)
            .join('\n')
        : aid.meaning
          ? [[charReading, aid.definition].filter(Boolean).join(' '), how].filter(Boolean).join('\n')
          : withoutEdit(text);
      // Not titled with the character while it is written from memory.
      const title = memory || (link && link.hidden !== null) ? t('write.fromMemory') : char;
      // (A tap on one of its words opens that word's popup instead.)
      text.addEventListener('click', (event) => {
        if (!event.target.closest('button')) {
          showText(title, full);
        }
      });
      text.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) {
          event.preventDefault();
          showText(title, full);
        }
      });
    }
    pinyinElement.classList.add('ghost');
    meaningElement.classList.add('ghost');
  }

  // Placed again when the screen turns or the window changes size.
  window.addEventListener('resize', () => requestAnimationFrame(placeTraceAid));

  // The word's link (leechHelp.js), for a writing leech that is not one
  // character's alone: its characters' readings and meanings side by side,
  // in the same place as a traced character's aid. While a character is
  // traced, that character is marked and its way to remember it is under
  // the link; otherwise, before and after tracing, or for a leech of the
  // word, the word's tip, where it has one. It stays with the grades until
  // the next card (putAway). The meanings come from the dictionary,
  // fetched the first time (a moment, once).
  let wordLink = null; // { shown, parts, tip, tracing: { index, how } or null }
  async function showWordLink(shown) {
    wordLink = { shown, parts: null, tip: null, tracing: null };
    const script = scriptOf(shown.word);
    const chars = charsOf(shown.word, script);
    const [parts, tip] = await Promise.all([
      wordLinkFor(chars, readingOf(shown.word).primary, lookUp, shown.word.id),
      wordTipFor(shown.word.id, chars),
    ]);
    if (wordLink?.shown !== shown || !isUp(shown)) {
      return;
    }
    wordLink.parts = parts;
    wordLink.tip = tip;
    placeWordLink();
  }

  function placeWordLink() {
    if (!wordLink?.parts) {
      return;
    }
    const { shown, parts, tip, tracing } = wordLink;
    const script = scriptOf(shown.word);
    // Not tracing: the word's own way to remember it, the learner's or its
    // tip, with ✎ to write one's own.
    const wordHow = tracing
      ? null
      : wordHowSpan({
          tip,
          own: shown.word.ownTip || '',
          name: shown.word[script],
          script,
          tappable: tappableText,
          onEdit: () => editWordTip(shown, tip),
        });
    traceAidShown = {
      char: shown.word[script],
      script,
      aid: null,
      reading: null,
      link: {
        parts,
        current: tracing?.index ?? null,
        hidden: tracing?.memory ? tracing.index : null,
        how: tracing ? tracing.how : wordHow,
        meaning: wordMeaningLine(shown.word.definition),
      },
    };
    placeTraceAid();
  }

  function hideTraceAid() {
    if (!traceAidShown && traceTip.hidden) {
      return;
    }
    traceAidShown = null;
    traceTip.hidden = true;
    traceTip.replaceChildren();
    pinyinElement.classList.remove('ghost');
    meaningElement.classList.remove('ghost');
  }

  // The first time a leech is traced, a pop-up says why, with a way to
  // switch it off (the owner, 2026-12-01: "Turn tracing off", over a way to
  // Settings). Once seen it is not shown again, on any device: a setting
  // like any other, combined with the others (merge.js).
  async function explainTracingOnce({ word, card }) {
    if (await getSetting('leechTraceExplained', false)) {
      return;
    }
    await setSetting('leechTraceExplained', true);
    traceExplainText.replaceChildren();
    fillMixed(
      traceExplainText,
      t('trace.explain', { word: word[scriptOf(word)], count: lapsesOf(card) }),
      scriptOf(word),
    );
    traceDialog.showModal();
  }

  traceDialogTrace.addEventListener('click', () => traceDialog.close());
  traceDialogOff.addEventListener('click', async () => {
    traceDialog.close();
    writing.stopTracing();
    // Quietly: a refresh would start the word just written over (it did,
    // found 2026-12-01). Settings shows it off when next opened.
    await settings.change('traceLeeches', false, { quiet: true });
  });

  return { cardCameUp, answered, putAway };
}
