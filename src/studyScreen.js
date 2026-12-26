// The study screen: which of its screens Review and Learn have up. Exactly one
// at a time, each declared whole, so that what belongs to another screen is
// put away here and never by the code that shows the next one:
//
//   card()      a card, or a step of a lesson: the study area, with the name
//               and the counts put away ("focused") for the writing area's sake
//   ask(...)    "How many cards this time?"
//   end(...)    no card: the end of Review, of today's words, of practice, or
//               nothing to study; its message and exactly the buttons named
//   away()      Review and Learn left: the study area, for Free practice
//
// What is on the card (its parts per kind, the grades, a lesson's note) is
// Review's (review.js). Out of review.js since 2026-12-26 (#3 of that day's
// architecture review, docs/cards.md). No page is needed to test it
// (tests/studyScreen.test.js).

// Buttons that are the main one ("primary") on some screens only. The others
// look as index.html has them.
const SOMETIMES_MAIN = ['learnNext', 'addWords'];

// parts: the page elements:
//   page (main), studyArea, typeElement (the kind of card, above it),
//   learnStrip (the sitting's words, in its place in Learn),
//   donePanel, doneMessage, buttons ({ name: element }, those in donePanel),
//   startPanel, startCount, allButton, limitButtons, otherButton, otherForm,
//   otherInput (the screen that asks how many)
export function createStudyScreen(parts) {
  const { page, studyArea, typeElement, learnStrip, donePanel, doneMessage, buttons } = parts;
  const { startPanel, startCount, allButton, limitButtons, otherButton, otherForm, otherInput } = parts;

  // ---- Showing one screen ----

  // `panel`: the one of the three that shows.
  function show(panel, { focused = false, summary = false } = {}) {
    // While a card is up, the name in the top bar and the line with the deck
    // and the counts are put away (the style sheet does it, for
    // main.focused); the menu button stays in the corner.
    page.classList.toggle('focused', focused);
    // At a summary, the card's empty rows above are put away (style.css), or
    // it would start a third of the way down.
    page.classList.toggle('learn-summary', summary);
    for (const each of [studyArea, donePanel, startPanel]) {
      each.hidden = each !== panel;
    }
    strip(null);
  }

  // wanted: { name: true, or its text, or { text, fill, main } }; the buttons
  // not named are hidden. fill(button) fills it in place of a plain text;
  // main: false for a button that isn't the screen's main one here.
  function showButtons(wanted) {
    for (const name of Object.keys(wanted)) {
      if (!buttons[name]) {
        throw new Error(`No such button on the study screen: ${name}`);
      }
    }
    for (const [name, button] of Object.entries(buttons)) {
      const asked = wanted[name];
      button.hidden = !asked;
      if (!asked) {
        continue;
      }
      const { text = null, fill = null, main = true } = typeof asked === 'object' ? asked : { text: asked === true ? null : asked };
      if (fill) {
        fill(button);
      } else if (text !== null) {
        button.textContent = text;
      }
      if (SOMETIMES_MAIN.includes(name)) {
        button.classList.toggle('primary', main);
      }
    }
  }

  // ---- The sitting's words above the card ----
  //
  // Boxes in the place of "New word · step 2 of 5", which is kept for screen
  // readers. { label, boxes }, or null for none. Returns the look that fits
  // the width, the first of three (data-look, style.css): "words", every word
  // written; "squares", only the current one; "count", "12/20" beside it.
  function strip(shown) {
    learnStrip.hidden = !shown;
    typeElement.classList.toggle('for-screen-readers', Boolean(shown));
    if (!shown) {
      return null;
    }
    learnStrip.replaceChildren(...shown.boxes);
    learnStrip.setAttribute('aria-label', shown.label);
    for (const look of ['words', 'squares', 'count']) {
      learnStrip.dataset.look = look;
      // (A pixel allowed for rounding.)
      if (learnStrip.scrollWidth <= learnStrip.clientWidth + 1) {
        break;
      }
    }
    return learnStrip.dataset.look;
  }

  // ---- How many cards ----

  // What a choice starts (ask).
  let choose = () => {};
  function chosen(limit) {
    otherForm.hidden = true;
    choose(limit);
  }
  allButton.addEventListener('click', () => chosen(null));
  for (const button of limitButtons) {
    button.addEventListener('click', () => chosen(Number(button.dataset.limit)));
  }
  otherButton.addEventListener('click', () => {
    otherForm.hidden = false;
    otherInput.focus();
  });
  otherForm.addEventListener('submit', (event) => {
    event.preventDefault(); // or the browser would reload the page
    const limit = Math.floor(Number(otherInput.value));
    if (limit >= 1) {
      chosen(limit);
    }
  });

  return {
    // The smallest number offered.
    smallestLimit: Math.min(...limitButtons.map((button) => Number(button.dataset.limit))),

    card() {
      show(studyArea, { focused: true });
      showButtons({});
    },

    // total: how many cards there are to do; heading and all: the texts of
    // the heading and of the button for all of them; choose(limit): told the
    // number tapped, null for all. (A number being typed stays: this comes
    // again when a sync brings something in.)
    ask({ total, heading, all, choose: whenChosen }) {
      choose = whenChosen;
      typeElement.textContent = '';
      startCount.textContent = heading;
      allButton.textContent = all;
      // Only numbers smaller than what there is to do.
      for (const button of limitButtons) {
        button.hidden = Number(button.dataset.limit) >= total;
      }
      show(startPanel);
      showButtons({});
    },

    // message: a text, or elements; buttons: see showButtons; summary: true
    // for a list of what was learned; keepIfSame: leave the same message
    // alone, or it would be read out again each time Review looks for cards.
    // Returns true if no end was up just before.
    end({ message, buttons: wanted = {}, summary = false, keepIfSame = false }) {
      const arriving = donePanel.hidden;
      typeElement.textContent = '';
      if (typeof message === 'string') {
        doneMessage.textContent = message;
      } else if (!keepIfSame || message.map((element) => element.outerHTML).join('') !== doneMessage.innerHTML) {
        doneMessage.replaceChildren(...message);
      }
      showButtons(wanted);
      show(donePanel, { summary });
      return arriving;
    },

    // While the next screen is worked out, which may take a moment: nothing
    // left to tap, the panel or card that was up still in its place.
    between() {
      startPanel.hidden = true;
      page.classList.remove('learn-summary');
      strip(null);
      showButtons({});
    },

    away() {
      show(studyArea);
      showButtons({});
      otherForm.hidden = true;
    },

    strip,

    // Whether a summary is up.
    isSummary: () => page.classList.contains('learn-summary'),
  };
}

// A line of the message at an end.
export function endLine(text, className) {
  const element = document.createElement('p');
  element.textContent = text;
  if (className) {
    element.className = className;
  }
  return element;
}

// Its heading.
export function endHeading(text) {
  const heading = document.createElement('h2');
  heading.className = 'done-heading';
  heading.textContent = text;
  return heading;
}

// One box of the strip: kind 'learned', 'current' or 'to-come'; tag:
// 'button' for one that can be tapped; text and lang: its word, if any.
export function stripBox(kind, { tag = 'span', text = null, lang = '' } = {}) {
  const box = document.createElement(tag);
  box.className = `learn-chip ${kind}`;
  if (tag === 'button') {
    box.type = 'button';
  }
  if (text !== null) {
    const word = document.createElement('span');
    word.className = 'chip-word';
    word.lang = lang;
    word.textContent = text;
    box.append(word);
  }
  return box;
}

// The strip's boxes in order: how far the sitting is ("3/5"), the words
// learned, the current one with a bar of its lesson's steps, those to come.
// done: how many of the sitting's `size` are learned.
export function stripBoxes({ learned, done, current, size, step, steps }) {
  const bar = document.createElement('span');
  bar.className = 'chip-steps';
  for (let index = 0; index < steps; index++) {
    const part = document.createElement('span');
    part.classList.toggle('done', index <= step);
    bar.append(part);
  }
  current.append(bar);
  const count = document.createElement('span');
  count.className = 'chip-count';
  count.textContent = `${done + 1}/${size}`;
  return [count, ...learned, current, ...Array.from({ length: size - done - 1 }, () => stripBox('to-come'))];
}
