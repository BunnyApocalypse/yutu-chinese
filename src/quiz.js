// The only file that talks to Hanzi Writer. The rest of the app calls
// createQuiz() and gets plain numbers back through the handlers, so it never
// needs to know how Hanzi Writer works.
//
// There are two ways of showing what you write, chosen by a setting:
//
// "Raw input": the strokes you actually drew are kept on screen, and the
// printed strokes stay invisible during the quiz. When the character is
// finished, the printed character appears underneath in a light color so you
// can compare.
//
// "Snap to print": each correct stroke is replaced by the printed stroke, as
// Hanzi Writer does on its own, so the character builds up neatly.

import HanziWriter from 'hanzi-writer';
import { loadCharData } from './charData.js';
import { isShortcutStroke, joinedLine, grassTopsOf, chuiOf } from './shortcuts.js';
import {
  fitFrame,
  applyFrame,
  framesDiffer,
  sizeIsKnown,
  extentOf,
  zoomToFit,
  strokeLeavesRoom,
  combineFrames,
  NO_FRAME,
  MIN_SCALE,
} from './frame.js';
import { toPoints, resample, averageDistance, filledIn } from './lines.js';
import { themeColor } from './theme.js';
import * as rawInputLog from './rawInputLog.js';
import { describeSwipe, HOLD_MS, HOLD_STILLNESS_PX, isSwipeUp, risesSteeply } from './gestures.js';
import {
  fitsStroke,
  distanceFromStroke,
  shapeDifferenceFromStroke,
  remainingInOtherOrder,
  lastSyncPoint,
  isStandardOrder,
  steepDotsOf,
  areTwins,
  areBentTwins,
  isBentBack,
} from './strokeMatch.js';

// After this many wrong attempts at one stroke, the correct stroke flashes as a hint.
const HINT_AFTER_MISSES = 3;

// How forgiving the grading is. 1 is Hanzi Writer's default; higher accepts
// strokes that are further from the reference in position, shape and length.
// Every check of a stroke in this file uses it, so all of them loosen
// together. Settings › For testing can change it on one device, to find by
// studying what feels right (setLeniency, testerSettings.js; the owner,
// 2026-10-31); it takes effect from the next character. 1.8 since
// 2026-11-04, the owner's choice from that (1.5 before; docs/writing.md).
export const USUAL_LENIENCY = 1.8;
let leniencyNow = USUAL_LENIENCY;

// The Animate button: how fast each stroke is drawn (1 is Hanzi Writer's
// default speed), and how long it waits between strokes, in milliseconds
// (Hanzi Writer's default is 1000).
const STROKE_ANIMATION_SPEED = 1;
const PAUSE_BETWEEN_STROKES_MS = 300;
// How long the finished character stays on screen after the animation,
// before the quiz starts again.
const PAUSE_AFTER_ANIMATION_MS = 1500;

// How fast the next stroke flashes as a hint (after a hold, or three
// misses): Hanzi Writer draws it, then fades it, each part taking longer
// the slower this is. Its default, 2, was over in about 0.4 s, gone too
// fast to take in (the owner, 2026-10-24); 0.8 takes about a second.
const HINT_SPEED = 0.8;

// The colors, from the named colors in style.css. They differ between the
// light and the dark look (theme.js), so they are read each time they are
// used, and set again when the look changes (see 'theme-changed' below).
const ink = () => themeColor('--ink');
const INVISIBLE = 'rgba(0, 0, 0, 0)';
// The printed character shown under your handwriting once you finish: green,
// or red if the character was judged as missed.
const reference = () => themeColor('--reference');
const referenceMissed = () => themeColor('--reference-missed');
const referenceRetried = () => themeColor('--reference-retried');

// Nothing shows where a character will be until its first stroke is written,
// so the first stroke may land anywhere, at any reasonable size: only its
// shape has to be right. When we check a first stroke ourselves, the leniency
// about position is multiplied by this, which in effect switches it off.
const FIRST_STROKE_EXTRA_LENIENCY = 4;

// A stroke written in its other shape (altShapes) is told from a stroke still
// to come by place; one less than this many times as far away is compared by
// shape as well. Measured over the Taiwan set (tests/strokeOrder.test.js):
// no later stroke written too early is taken for the other shape.
const NEAR_IN_PLACE = 2;

// A later stroke of the same shape as the other shape (a twin: the two level
// strokes on top of 王 in 聽, of 雨 in 雲) can't be told from it by shape,
// and they lie close, so not by place either: the order decides, and the
// first written is the first of them. The owner writes 聽's 王 lower under
// 耳 than the data has it, as near the second level stroke as the first
// (their recording, 2026-10-31: refused up to eight times). So a twin written
// too early passes for the other shape (房's second stroke for the dot on
// top); the stroke after it is then refused, which shows what was skipped.
// Below this shape difference (shapeDifferenceFromStroke), a twin; measured
// over the Taiwan set, twins are below 0.035, other strokes above 0.09.
const TWIN_SHAPE_DIFFERENCE = 0.05;

// A bent stroke of 幺 (isBentBack) can't be a later stroke that is this much
// less like it in shape, however near that lies (twinStrokeFor).
const BENT_UNLIKE = 0.2;

// A stroke Hanzi Writer has accepted is still re-read as the other stroke
// order if that fits clearly better: the misfit (average distance, in the
// data's units) must be below this share of the current reading's, and lower
// by at least this much.
const OTHER_ORDER_MISFIT_SHARE = 0.6;
const OTHER_ORDER_MISFIT_MARGIN = 15;

// A first stroke that fits both orders' first strokes is read by its shape,
// but where the two shapes are this close (shapeDifferenceFromStroke), by
// where it lies. Both of 學's first strokes are a ノ: the owner's, at the
// left, were as like the ノ of 爻 as the left one (2026-10-25).
const SAME_SHAPE_MARGIN = 0.08;

// A stroke of the other order that fits only once it is counted into the size
// (otherOrderAtAnotherSize) must be this much more like its textbook stroke
// than like any other still to come, but for those at least this many times
// further off (於: the ノ of its 人 is as good as the ノ of its 方, but far to
// the right). Measured over the 507 characters whose orders part after the
// first stroke (2026-12-31): with the left part small, 86% of right strokes
// were taken before and 90% with this, and no wrong stroke more.
const OTHER_ORDER_SHAPE_MARGIN = 0.08;
const OTHER_ORDER_FAR_OFF = 6;

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// The empty margin around the character, as a share of the writing area's size.
const PADDING_SHARE = 0.06;

// target:   the <svg> element to draw into
// size:     width and height of the writing area in pixels
// handlers: functions called as the quiz progresses
//   onStart({ totalStrokes })
//   onProgress({ strokesDone, totalStrokes, totalMistakes })
//   onComplete({ totalMistakes, hintShown, order })
//       order is 'moe' or 'mainland' for a character with two accepted
//       stroke orders, saying which was written, and null for any other
//       may return false to say the character was missed, which turns the
//       printed character red instead of green, or 'retried' for right only
//       after starting again, which turns it amber
//   onAnimateStart()
//   onWipe()  a swipe up asked to start the character again (gestures.js);
//       the flow does what its Clear button does
//
// Returns an object with functions to control the quiz. Call showCharacter()
// to begin.
export function createQuiz(target, size, handlers) {
  const penWidth = Math.max(4, size / 40);
  rawInputLog.watchContacts(target);

  // One Hanzi Writer is created for the first character and then reused for
  // every later one. Each Hanzi Writer attaches its own touch listeners to the
  // writing area and never removes them, so making a new one per character
  // would pile them up.
  let writer = null;

  // The character being quizzed, and its script.
  let char = null;
  let charScript = null;
  // Its stroke data as loaded, with the strokes in the standard order: the
  // Taiwan form, or once written so, a second form (altForms, switched to by
  // switchToOtherForm). loadedData is always the data as loaded.
  let baseData = null;
  let loadedData = null;
  // The stroke data Hanzi Writer currently holds: baseData with its strokes
  // in the order being written (`sequence`) and moved to where the character
  // is being written (`frame`). Usually that is baseData itself.
  let charData = null;
  // All stroke numbers of baseData, in the order currently expected.
  let sequence = [];
  // Where baseData has a four-stroke 艹 (its left upright; grassTopsOf in
  // shortcuts.js), and which of them was written in three strokes, if any:
  // its level stroke written first moves the uprights after it in `sequence`.
  let grassTops = [];
  let grassJoined = [];
  // Where and how big the character is being written (see frame.js), and
  // baseData moved into that frame.
  let frame = NO_FRAME;
  let framedData = null;
  // The box around the character's printed strokes (see zoomToFit), and the
  // zoom applied so far to what has been written of it, for the browser tests.
  let extent = null;
  let zoomSoFar = NO_FRAME;
  // The strokes accepted so far. For each:
  //   position:    how many strokes had been written before it
  //   strokeCount: how many textbook strokes it covered (2 for a joined stroke)
  //   reference:   the middle line of the textbook stroke(s) it was taken for
  //   drawn:       the points as drawn
  let acceptedStrokes = [];

  // We count mistakes ourselves rather than using Hanzi Writer's count, because
  // Hanzi Writer counts a shortcut stroke as a mistake before we recognize it.
  let mistakes = 0;
  // True once a correct stroke has been flashed as a hint for this character,
  // after repeated misses or asked for with a long hold. The writing area
  // carries a `data-hint-shown` attribute meanwhile, for the browser tests.
  let hintShown = false;
  function noteHint(shown) {
    hintShown = shown;
    target.toggleAttribute('data-hint-shown', shown);
  }

  // True while a stroke can be written: a quiz is running and the character
  // is not finished. How many strokes are done counts textbook strokes, as
  // Hanzi Writer does (a joined stroke counts two).
  let writing = false;
  let strokesDone = 0;

  let outlineVisible = false;

  // True for raw input, false for snapping to the printed strokes. Set with
  // each character (see showCharacter).
  let rawInput = true;

  // The timer for the pause after an animation, so it can be called off if
  // you move on before it runs out.
  let afterAnimationTimer = null;

  // True while Animate plays, and while the finished character stays up
  // after it. A stroke begun then stops it and is written (catchStroke).
  let animating = false;
  // Settles once the quiz start() began is taking strokes.
  let quizReady = Promise.resolve();

  // While Hanzi Writer is being handed stroke data (at the start of a
  // character, and when the order or frame changes partway), a stroke drawn
  // would be lost. That takes a few hundredths of a second, too short for a
  // hand to notice. The writing area carries a `data-busy` attribute for as
  // long as it lasts, so that the browser tests (tests/browser/), which draw
  // much faster than a hand, know when the next stroke can be drawn.
  let busyCount = 0;
  function setBusy(isBusy) {
    busyCount += isBusy ? 1 : -1;
    target.toggleAttribute('data-busy', busyCount > 0);
  }

  // Our own layer for the strokes you drew.
  const drawnLayer = document.createElementNS(SVG_NAMESPACE, 'g');
  drawnLayer.setAttribute('class', 'drawn-strokes');

  // ---- Showing the next stroke ----
  //
  // In the lesson for a new word (see lesson.js) the stroke to write next is
  // shown over and over, in color, until it has been written; then the one
  // after it. Hanzi Writer can animate a stroke, but not while its quiz is
  // running, so this is drawn here, the way Hanzi Writer does it: a thick
  // line along the stroke's middle line, cut to the stroke's printed shape,
  // that grows from the stroke's start to its end. The growing and repeating
  // is done by the style sheet (.stroke-demo-line in style.css).
  let demoStrokes = false;
  const demoLayer = document.createElementNS(SVG_NAMESPACE, 'g');
  demoLayer.setAttribute('class', 'stroke-demo');
  // Where Hanzi Writer draws the character: stroke data is 1024 units across
  // with y running upward from -124, inside the padding given to Hanzi Writer.
  const padding = size * PADDING_SHARE;
  const unit = (size - 2 * padding) / 1024;
  demoLayer.setAttribute(
    'transform',
    `translate(${padding}, ${size - padding - 124 * unit}) scale(${unit}, ${-unit})`,
  );

  // Shows the stroke that comes after `strokesDone` strokes, or nothing if
  // this is switched off or the character is finished.
  function showDemo(strokesDone) {
    demoLayer.replaceChildren();
    if (!demoStrokes || strokesDone >= sequence.length) {
      return;
    }
    const strokeNum = sequence[strokesDone];
    // A clipPath is a shape that cuts whatever refers to it: here the
    // stroke's printed outline.
    const clip = document.createElementNS(SVG_NAMESPACE, 'clipPath');
    clip.id = 'stroke-demo-shape';
    const shape = document.createElementNS(SVG_NAMESPACE, 'path');
    shape.setAttribute('d', framedData.strokes[strokeNum]);
    clip.appendChild(shape);
    const line = document.createElementNS(SVG_NAMESPACE, 'path');
    line.setAttribute('d', `M ${framedData.medians[strokeNum].map(([x, y]) => `${x} ${y}`).join(' L ')}`);
    line.setAttribute('class', 'stroke-demo-line');
    line.setAttribute('clip-path', 'url(#stroke-demo-shape)');
    // Lets the style sheet treat the line as being of length 1, however long it is.
    line.setAttribute('pathLength', '1');
    demoLayer.append(clip, line);
  }

  // Tells the flow how far the character has got, and shows the next stroke.
  function reportProgress(progress) {
    strokesDone = progress.strokesDone;
    handlers.onProgress(progress);
    showDemo(progress.strokesDone);
  }

  // pathString is the stroke exactly as drawn, in the SVG's own pixel coordinates.
  function keepDrawnStroke(pathString) {
    if (!rawInput) {
      return; // the printed stroke is shown instead
    }
    const path = document.createElementNS(SVG_NAMESPACE, 'path');
    path.setAttribute('d', pathString);
    path.setAttribute('fill', 'none');
    // A style rather than a plain value, so that the stroke follows the
    // light or dark look by itself.
    path.style.stroke = 'var(--ink)';
    path.setAttribute('stroke-width', penWidth);
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    // The line keeps its width when the strokes are shrunk (zoomInk).
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    drawnLayer.appendChild(path);
  }

  // Changes the color of the printed strokes immediately (no fade).
  // Hanzi Writer keeps a separate color for the strokes of the character's
  // radical (the 子 in 學), so both have to be set or the radical is left behind.
  //
  // Each change waits for the one before it to finish, so two requests made
  // close together can't end up half applied in the wrong order.
  //
  // `colorOf` is a function giving the color, kept so that the color can be
  // worked out again when the look changes from light to dark or back.
  let lastColorChange = Promise.resolve();
  let printedColorOf = () => INVISIBLE;
  function setPrintedColor(colorOf) {
    printedColorOf = colorOf;
    const color = colorOf();
    lastColorChange = lastColorChange.then(async () => {
      await writer.updateColor('strokeColor', color, { duration: 0 });
      await writer.updateColor('radicalColor', color, { duration: 0 });
    });
    return lastColorChange;
  }

  // The look changed from light to dark or back (theme.js): Hanzi Writer
  // was given its colors as values, so it is given them again.
  document.addEventListener('theme-changed', () => {
    if (!writer) {
      return;
    }
    setPrintedColor(printedColorOf);
    lastColorChange = lastColorChange.then(async () => {
      await writer.updateColor('outlineColor', themeColor('--outline'), { duration: 0 });
      await writer.updateColor('drawingColor', ink(), { duration: 0 });
      await writer.updateColor('highlightColor', themeColor('--success'), { duration: 0 });
    });
  });

  // The color of the printed strokes while the character is being written:
  // invisible under your own strokes, or plain ink when they stand in for them.
  function colorWhileWriting() {
    return rawInput ? INVISIBLE : ink();
  }

  // The color of the printed character once it is finished. With raw input
  // it is the light reference under your handwriting, green or red. Without,
  // it is the character itself, and only turns red if it was missed.
  function referenceColor(passed) {
    if (passed === false) {
      return referenceMissed();
    }
    if (passed === 'retried') {
      return rawInput ? referenceRetried() : ink();
    }
    return rawInput ? reference() : ink();
  }

  function drewShortcut(stroke) {
    // charData is moved into the frame, so drawn at its scale.
    return isShortcutStroke(charData, stroke.strokeNum, stroke.drawnPath.points, leniencyNow, frame.scale);
  }

  // Hands Hanzi Writer a set of stroke data for the current character. It
  // fetches data through charDataLoader (see showCharacter), which returns
  // whatever charData is at that moment.
  async function giveWriter(data) {
    charData = data;
    await writer.setCharacter(char);
    // Setting a character rebuilds Hanzi Writer's layers. Later elements in an
    // SVG are drawn on top, so (re)adding ours puts your strokes above the
    // printed character. It also resets the outline to hidden.
    target.append(demoLayer, drawnLayer);
    if (outlineVisible) {
      writer.showOutline({ duration: 0 });
    }
  }

  // Builds the stroke data for Hanzi Writer from the current order and frame.
  function currentData() {
    if (isStandardOrder(sequence)) {
      return framedData;
    }
    return {
      strokes: sequence.map((strokeNum) => framedData.strokes[strokeNum]),
      medians: sequence.map((strokeNum) => framedData.medians[strokeNum]),
    };
  }

  // Hands Hanzi Writer the stroke data for the current order and frame, and
  // carries on with the quiz after the `written` strokes already on the page.
  // None of this is visible: your own strokes stay on screen and the printed
  // strokes are invisible until the end.
  async function resume(written) {
    const startedOn = char;
    const data = currentData();
    setBusy(true);
    try {
      // We are usually inside one of Hanzi Writer's own callbacks here. Waiting
      // a moment lets it finish what it was doing before its character is replaced.
      await Promise.resolve();
      await giveWriter(data);
      if (char === startedOn) {
        runQuiz(written);
      }
    } finally {
      setBusy(false);
    }
  }

  // Goes back to the centered character in the standard stroke order, if it
  // had been moved or rearranged.
  async function useOriginalData() {
    // Back to the Taiwan form if the second form was being written.
    const otherForm = baseData !== loadedData;
    if (otherForm) {
      baseData = loadedData;
      grassTops = grassTopsOf(baseData);
    }
    const changed = otherForm || !isStandardOrder(sequence) || frame !== NO_FRAME;
    sequence = baseData.strokes.map((stroke, index) => index);
    grassJoined = [];
    frame = NO_FRAME;
    framedData = baseData;
    acceptedStrokes = [];
    noteZoom(NO_FRAME);
    if (changed) {
      await giveWriter(baseData);
    }
  }

  // ---- Following where the character is written ----
  //
  // The reference is invisible, so you choose where to write and how big. Each
  // accepted stroke tells us more about that. We fit a frame to the strokes
  // so far (frame.js) and move the reference into it, so the remaining strokes
  // are expected where you will naturally put them.

  // For Settings › For testing: a stroke and how it was judged, in the
  // recording of raw input (rawInputLog.js), with the frame it was judged in.
  function record(stroke, verdict, judgedIn) {
    rawInputLog.noteStroke({ points: stroke.drawnPath.points, verdict, expected: sequence[stroke.strokeNum], frame: judgedIn, hintShown });
  }

  // Notes an accepted stroke. `position` is how many strokes had been written
  // before it; `baseStrokes` are the stroke numbers of baseData it covers:
  // one, or two for a joined stroke. `shape`, if given, is the stroke's
  // other shape it was written in (altShapes), unmoved.
  function noteAccepted(position, baseStrokes, drawnPoints, shape = null) {
    const reference = shape
      ? toPoints(shape)
      : baseStrokes.length === 1
        ? toPoints(baseData.medians[baseStrokes[0]])
        : joinedLine({ medians: baseStrokes.map((strokeNum) => baseData.medians[strokeNum]) }, 0);
    acceptedStrokes.push({
      position,
      strokeCount: baseStrokes.length,
      reference,
      drawn: drawnPoints,
    });
  }

  // The two textbook strokes at `position` and after it, as they are in
  // baseData (not moved into the frame), in the form joinedLine wants.
  function framelessPair(position) {
    return {
      medians: [baseData.medians[sequence[position]], baseData.medians[sequence[position + 1]]],
    };
  }

  // The reference is only moved while it is invisible. With the outline
  // showing you are tracing a visible reference, which must stay where it is.
  // The same goes for printed strokes that have already snapped into place.
  function canFollow() {
    return rawInput && !outlineVisible;
  }

  // Refits the frame to the accepted strokes. Returns true if it changed
  // enough that Hanzi Writer needs the moved data.
  function refitFrame() {
    if (!canFollow()) {
      return false;
    }
    const fitted = fitFrame(acceptedStrokes);
    if (framesDiffer(fitted, frame)) {
      useFrame(fitted);
      return true;
    }
    // The frame stays, but the next stroke may still need a zoom.
    if (zoomNeeded(frame)) {
      useFrame(frame);
      return true;
    }
    return false;
  }

  // The zoom that the next stroke needs in `aFrame`, or null: only once the
  // size being written is known, and only if that stroke would reach beyond
  // the writing area (strokeLeavesRoom in frame.js).
  function zoomNeeded(aFrame) {
    const last = acceptedStrokes.at(-1);
    const next = last ? sequence[last.position + last.strokeCount] : undefined;
    return sizeIsKnown(acceptedStrokes) && next !== undefined && strokeLeavesRoom(baseData.strokes[next], aFrame)
      ? zoomToFit(extent, aFrame)
      : null;
  }

  // Moves the reference into `newFrame`. If the next stroke would reach
  // beyond the writing area there, first zooms out until the whole
  // character fits: the strokes written so far shrink on screen, and the
  // frame and the strokes' recorded points with them, so that everything
  // stays as it was relative to everything else (see zoomToFit and
  // strokeLeavesRoom in frame.js). Not before the size being written is
  // known: the first stroke says only where.
  function useFrame(newFrame) {
    frame = newFrame;
    const zoom = zoomNeeded(frame);
    if (zoom) {
      frame = combineFrames(zoom, frame);
      acceptedStrokes = acceptedStrokes.map((entry) => ({ ...entry, drawn: moved(entry.drawn, zoom) }));
      zoomInk(zoom);
      noteZoom(combineFrames(zoom, zoomSoFar));
      rawInputLog.noteZoom(zoom);
    }
    framedData = applyFrame(baseData, frame);
  }

  // Shrinks the strokes on screen as `zoom` shrinks the stroke data. The
  // strokes are on screen in pixels, and the data's units run upward from
  // -124 inside the padding (as for demoLayer above), so the zoom is turned
  // into pixels first. They are put into a group of their own, which slides
  // into place (.drawn-strokes > g in style.css); a later zoom puts that
  // group into another, so zooms add up.
  function zoomInk(zoom) {
    const top = size - padding - 124 * unit; // where y = 0 is, in pixels
    const shiftX = (1 - zoom.scale) * padding + unit * zoom.dx;
    const shiftY = (1 - zoom.scale) * top - unit * zoom.dy;
    const group = document.createElementNS(SVG_NAMESPACE, 'g');
    group.append(...drawnLayer.childNodes);
    drawnLayer.appendChild(group);
    // The browser must see the group unmoved before it is moved, or it
    // jumps instead of sliding. Asking for its style makes the browser
    // take note of it as it is.
    getComputedStyle(group).transform;
    group.style.transform = `matrix(${zoom.scale}, 0, 0, ${zoom.scale}, ${shiftX}, ${shiftY})`;
  }

  // Keeps the zoom so far on the writing area as `data-zoom` ("scale dx dy",
  // in the data's units), so that a browser test can write the rest of a
  // character where a hand would, next to the shrunk strokes.
  function noteZoom(zoom) {
    zoomSoFar = zoom;
    if (zoom === NO_FRAME) {
      target.removeAttribute('data-zoom');
    } else {
      target.setAttribute('data-zoom', `${zoom.scale} ${zoom.dx} ${zoom.dy}`);
    }
  }

  // ---- Two accepted stroke orders ----
  //
  // Some characters may be written in either of two orders (baseData.altOrder).
  // Hanzi Writer only knows one order at a time and grades strictly in
  // sequence. So when a stroke it rejects turns out to be the stroke the other
  // order expects at this point, we accept the stroke ourselves, hand Hanzi
  // Writer the same strokes rearranged into the other order, and resume the
  // quiz after the strokes already written.

  // What it would mean to read the stroke just drawn, and those before it, as
  // the other accepted order. Returns null if there is no other order to
  // consider here; otherwise:
  //   sequence:  all strokes in the order that reading implies
  //   accepted:  the accepted strokes, with those written since the two orders
  //              last agreed re-read as the other order's strokes
  //   sinceSync: how many accepted strokes that re-reading covers
  //   strokeNum: the stroke the one just drawn would be
  function otherReadingOf(stroke) {
    const { altOrder } = baseData;
    const position = stroke.strokeNum;
    // Not at the last stroke: by then there is nothing left to tell the
    // orders apart, and the quiz is about to end.
    if (!altOrder || position >= baseData.strokes.length - 1) {
      return null;
    }
    const syncAt = lastSyncPoint(sequence, position, altOrder);
    const other = remainingInOtherOrder(sequence, syncAt, altOrder);
    if (!other) {
      return null;
    }
    const sinceSync = acceptedStrokes.filter((entry) => entry.position >= syncAt);
    // A joined stroke among them is too much to untangle.
    if (sinceSync.some((entry) => entry.strokeCount !== 1)) {
      return null;
    }
    return {
      sequence: [...sequence.slice(0, syncAt), ...other],
      accepted: [
        ...acceptedStrokes.filter((entry) => entry.position < syncAt),
        ...sinceSync.map((entry) => ({
          ...entry,
          reference: toPoints(baseData.medians[other[entry.position - syncAt]]),
        })),
      ],
      sinceSync: sinceSync.length,
      strokeNum: other[position - syncAt],
    };
  }

  // A line of points moved into a frame.
  function moved(points, intoFrame) {
    return points.map((point) => ({
      x: intoFrame.scale * point.x + intoFrame.dx,
      y: intoFrame.scale * point.y + intoFrame.dy,
    }));
  }

  // If the rejected stroke makes sense as the other accepted order, returns
  // how to carry on in that order (see otherReadingOf, plus the `frame` that
  // reading implies). Otherwise returns null.
  //
  // The simple case is a stroke at the point where the two orders part ways.
  // The harder case is one stroke later. Where the two orders start with
  // similar strokes side by side (學 starts with a ノ either way, one in the
  // middle and one at the left), the first stroke is accepted in the standard
  // order wherever it is written, because the reference is invisible and
  // Hanzi Writer is forgiving about where a character starts. Only the next
  // stroke shows which order was meant. So here we ask: if the strokes since
  // the orders last agreed are read as the *other* order's strokes, does
  // everything fit, including the one just drawn?
  function otherOrderFor(stroke) {
    const reading = otherReadingOf(stroke);
    if (!reading) {
      return null;
    }
    const points = stroke.drawnPath.points;
    const reference = toPoints(baseData.medians[reading.strokeNum]);
    // Read differently, the strokes say something different about where the
    // character is being written. If they are too few to say how big (see
    // isExpectedStrokeAtAnotherSize), the stroke just drawn is counted in:
    // also at the parting of the ways, while the size is not known yet (a
    // single stroke no longer gives it, MIN_STROKES_FOR_SCALE in frame.js).
    let otherFrame = frame;
    if ((reading.sinceSync > 0 || !sizeIsKnown(reading.accepted)) && canFollow()) {
      otherFrame = fitFrame(
        sizeIsKnown(reading.accepted)
          ? reading.accepted
          : [...reading.accepted, { reference, drawn: points }],
      );
    }
    const fits = (drawn, reference, leniency, isFirstStroke = false) =>
      // fitsStroke takes a middle line as [x, y] pairs.
      fitsStroke(
        drawn,
        moved(reference, otherFrame).map((point) => [point.x, point.y]),
        leniency,
        isFirstStroke,
      );

    // With nothing written yet, nobody knows where the character will be.
    const nothingWritten = acceptedStrokes.length === 0 && canFollow();
    const leniency = nothingWritten ? leniencyNow * FIRST_STROKE_EXTRA_LENIENCY : leniencyNow;
    if (!fits(points, reference, leniency, nothingWritten)) {
      const withSize = otherOrderAtAnotherSize(reading, points);
      return withSize && { ...reading, frame: withSize };
    }
    if (reading.sinceSync === 0) {
      // At the parting of the ways: it must fit the other order's stroke
      // better than the one that was expected.
      const expectedMedian = framedData.medians[sequence[stroke.strokeNum]];
      if (nothingWritten) {
        // Where the first stroke lands says little about which stroke it is
        // (written small in a corner, it may be nearer the wrong one). So if
        // it could be the expected stroke as well, go by shape, and only
        // where the shapes are as good as the same, by where it lies. A wrong
        // guess is put right a stroke later (otherOrderFor, otherOrderBeats).
        const otherMedian = baseData.medians[reading.strokeNum];
        if (fitsStroke(points, expectedMedian, leniency, true)) {
          const fromOther = shapeDifferenceFromStroke(points, otherMedian);
          const fromExpected = shapeDifferenceFromStroke(points, expectedMedian);
          const nearerExpected =
            Math.abs(fromOther - fromExpected) < SAME_SHAPE_MARGIN
              ? distanceFromStroke(points, expectedMedian) <= distanceFromStroke(points, otherMedian)
              : fromOther >= fromExpected;
          if (nearerExpected) {
            return null;
          }
        }
      } else {
        const fromOther = averageDistance(resample(points), resample(moved(reference, otherFrame)));
        if (fromOther >= distanceFromStroke(points, expectedMedian)) {
          return null;
        }
      }
    } else {
      // Each earlier stroke must make sense in the other order too.
      const earlier = reading.accepted.slice(-reading.sinceSync);
      if (!earlier.every((entry) => fits(entry.drawn, entry.reference, leniencyNow))) {
        return null;
      }
    }
    return { ...reading, frame: otherFrame };
  }

  // Where the two orders part, a stroke of the other order that doesn't fit
  // the frame. The strokes so far may give the wrong size: with the 口 of 吸
  // written small, the ㇌ of its 及 is expected small too, and written at its
  // usual size it was refused far more often than Hanzi Writer refuses the ノ
  // of the usual order (the owner, 2026-12-31). So the stroke is counted into
  // the size, and must fit there. As that allows more, it must also lie nearer
  // to its place than to any other stroke still to come, and be clearly more
  // like it in shape than like any of those that isn't far off
  // (OTHER_ORDER_SHAPE_MARGIN, OTHER_ORDER_FAR_OFF).
  // Returns the frame with the stroke counted in, or null.
  function otherOrderAtAnotherSize(reading, points) {
    if (reading.sinceSync > 0 || acceptedStrokes.length === 0 || !canFollow()) {
      return null;
    }
    const median = baseData.medians[reading.strokeNum];
    const withSize = fitFrame([...reading.accepted, { reference: toPoints(median), drawn: points }]);
    if (withSize.scale <= MIN_SCALE) {
      return null; // as in sizeThatFits
    }
    const inFrame = (line) => moved(toPoints(line), withSize).map((point) => [point.x, point.y]);
    if (!fitsStroke(points, inFrame(median), leniencyNow * Math.min(1, withSize.scale))) {
      return null;
    }
    const toPlace = distanceFromStroke(points, inFrame(median));
    const likeIt = shapeDifferenceFromStroke(points, median);
    const others = reading.sequence
      .slice(reading.sequence.indexOf(reading.strokeNum) + 1)
      .map((strokeNum) => baseData.medians[strokeNum]);
    const isClear = others.every((other) => {
      const toOther = distanceFromStroke(points, inFrame(other));
      return (
        toOther > toPlace &&
        (toOther > OTHER_ORDER_FAR_OFF * toPlace ||
          shapeDifferenceFromStroke(points, other) > likeIt + OTHER_ORDER_SHAPE_MARGIN)
      );
    });
    return isClear ? withSize : null;
  }

  // A rejected stroke can pass both as a shortcut (the next two strokes
  // joined) and as the next stroke of the other order: written to the right,
  // the left-hand 丨 of 學 runs alongside the 丶 and ノ of the 爻 joined up.
  // True if it sits closer to the other order's stroke than to the joined pair.
  function otherOrderIsCloser(stroke, reading) {
    const drawn = resample(stroke.drawnPath.points);
    const asOtherOrder = moved(toPoints(baseData.medians[reading.strokeNum]), reading.frame);
    const asShortcut = joinedLine(charData, stroke.strokeNum);
    return averageDistance(drawn, resample(asOtherOrder)) < averageDistance(drawn, resample(asShortcut));
  }

  // For a stroke Hanzi Writer has accepted: returns how to carry on in the
  // other order if reading the strokes that way fits clearly better, otherwise
  // null. `currentReference` is the middle line the stroke was accepted as.
  //
  // This catches what a rejection can't. Written to the right, the left-hand
  // 丨 of 學 lands on the 爻 and passes for one of its strokes, although as the
  // 丨 of the other order it fits far better.
  function otherOrderBeats(stroke, currentReference) {
    const reading = otherReadingOf(stroke);
    if (!reading) {
      return null;
    }
    const drawn = stroke.drawnPath.points;
    const currentPairs = [...acceptedStrokes, { reference: currentReference, drawn }];
    const otherPairs = [
      ...reading.accepted,
      { reference: toPoints(baseData.medians[reading.strokeNum]), drawn },
    ];
    // Each reading gets the frame that suits it best, then we see how well
    // the strokes in question sit on their references.
    const frameFor = (pairs) => (canFollow() ? fitFrame(pairs) : frame);
    const misfit = (pairs) => {
      const pairFrame = frameFor(pairs);
      const inQuestion = pairs.slice(-(reading.sinceSync + 1));
      const distances = inQuestion.map((pair) =>
        averageDistance(resample(pair.drawn), resample(moved(pair.reference, pairFrame))),
      );
      return distances.reduce((sum, distance) => sum + distance, 0) / distances.length;
    };
    const current = misfit(currentPairs);
    const other = misfit(otherPairs);
    const clearlyBetter =
      other < current * OTHER_ORDER_MISFIT_SHARE && current - other > OTHER_ORDER_MISFIT_MARGIN;
    return clearlyBetter ? { ...reading, frame: frameFor(otherPairs) } : null;
  }

  // If the rejected stroke is the first stroke of the character in every way
  // except where it was written, returns { shape }: null, or the stroke's
  // other shape (altShapes, the dot on top of 房's 戶) if it was written in
  // that. Otherwise returns null.
  function firstStrokeAnywhere(stroke) {
    if (stroke.strokeNum !== 0 || acceptedStrokes.length > 0 || !canFollow()) {
      return null;
    }
    const fits = (median) =>
      fitsStroke(stroke.drawnPath.points, median, leniencyNow * FIRST_STROKE_EXTRA_LENIENCY, true);
    const shape = baseData.altShapes?.[sequence[0]];
    if (fits(baseData.medians[sequence[0]])) {
      // Both may fit, far from where either is printed: the nearer shape.
      const nearer =
        shape && shapeDifferenceFromStroke(stroke.drawnPath.points, shape) <
          shapeDifferenceFromStroke(stroke.drawnPath.points, baseData.medians[sequence[0]]);
      return { shape: nearer ? shape : null };
    }
    return shape && fits(shape) ? { shape } : null;
  }

  // True if the rejected stroke is the expected one after all, written at a
  // size nobody could know yet.
  //
  // One short stroke says where a character is being written but not how big
  // (see MIN_SPAN_FOR_SCALE in frame.js), so the second or third stroke is
  // still expected at full size. Written at half size it lands too close to
  // the first and is rejected. So we ask: taking this stroke as the expected
  // one, is there a size at which it and every stroke before it sit on their
  // references? If so, that is the size being written.
  function isExpectedStrokeAtAnotherSize(stroke) {
    if (!canFollow() || acceptedStrokes.length === 0 || sizeIsKnown(acceptedStrokes)) {
      return false;
    }
    return sizeThatFits(toPoints(baseData.medians[sequence[stroke.strokeNum]]), stroke.drawnPath.points) !== null;
  }

  // The frame in which the stroke drawn along `drawn`, taken for `reference`
  // (a line in baseData's units), and every stroke before it sit on their
  // references, if those strokes say how big the character is; else null.
  // Its `misfit` is how far off they are there, on average, in the data's
  // units: smaller is a better fit.
  function sizeThatFits(reference, drawn) {
    const pairs = [...acceptedStrokes, { reference, drawn }];
    if (!sizeIsKnown(pairs)) {
      return null;
    }
    const withSize = fitFrame(pairs);
    // At the smallest size, the fit wanted smaller still (fitFrame stops
    // there): the stroke is not taken for one in a character that tiny. A
    // wrong stroke was so (the owner, 2026-11-08); judging it at the
    // smallest size instead would let more pass, not fewer, since less is
    // allowed the smaller the character.
    if (withSize.scale <= MIN_SCALE) {
      return null;
    }
    // What fitsStroke allows is measured for a full-size character. In a
    // small one the strokes lie closer together, so less is allowed, or a
    // neighboring stroke of the same shape would pass too.
    const leniency = leniencyNow * Math.min(1, withSize.scale);
    // fitsStroke takes a middle line as [x, y] pairs.
    const inFrame = pairs.map((pair) => moved(pair.reference, withSize).map((point) => [point.x, point.y]));
    const allFit = pairs.every((pair, index) => fitsStroke(pair.drawn, inFrame[index], leniency));
    if (!allFit) {
      return null;
    }
    const misfit = pairs.reduce((sum, pair, index) => sum + distanceFromStroke(pair.drawn, inFrame[index]), 0) / pairs.length;
    return { ...withSize, misfit };
  }

  // ---- Strokes in another shape ----
  //
  // Some strokes are written in another shape in the mainland form, in the
  // same place (baseData.altShapes; the dot under 人 in 食, flat in Taiwan's).
  // Hanzi Writer knows only the Taiwan shape, so a rejected stroke is checked
  // against the other one here.

  // The expected stroke's other shape, unmoved, if the rejected stroke was
  // written in it: it fits that shape, and lies nearer to it than to any
  // stroke after it; one of those that lies nearly as near (NEAR_IN_PLACE)
  // must be less like it in shape, or a stroke written too early could pass
  // for it. A later stroke of the same shape (a twin, TWIN_SHAPE_DIFFERENCE)
  // doesn't count: the order decides. Nearer the Taiwan shape is fine: that
  // is the same stroke. A dot may also be written steeply down (steepDotsOf in
  // strokeMatch.js), which is then the shape returned. Otherwise null.
  function otherShapeFor(stroke) {
    const stored = baseData.altShapes?.[sequence[stroke.strokeNum]];
    // The branch of 匕 may also be written right to left (reversedShapes).
    const reversed = baseData.reversedShapes?.[sequence[stroke.strokeNum]] ?? [];
    if (!stored && reversed.length === 0) {
      return null;
    }
    const points = stroke.drawnPath.points;
    for (const shape of [...(stored ? [stored, ...steepDotsOf(stored)] : []), ...reversed]) {
      const inFrame = moved(toPoints(shape), frame).map((point) => [point.x, point.y]);
      // In a small character the strokes lie closer together, so less is
      // allowed (as in isExpectedStrokeAtAnotherSize).
      if (!fitsStroke(points, inFrame, leniencyNow * Math.min(1, frame.scale))) {
        continue;
      }
      const toShape = distanceFromStroke(points, inFrame);
      const likeShape = shapeDifferenceFromStroke(points, inFrame);
      const toCome = sequence.slice(stroke.strokeNum + 1).map((strokeNum) => framedData.medians[strokeNum]);
      const nearest = toCome.every((median) => {
        const toOther = distanceFromStroke(points, median);
        if (shapeDifferenceFromStroke(toPoints(median), inFrame) < TWIN_SHAPE_DIFFERENCE) {
          return true;
        }
        return toOther > toShape && (toOther > NEAR_IN_PLACE * toShape || shapeDifferenceFromStroke(points, median) > likeShape);
      });
      if (nearest) {
        return shape;
      }
    }
    return null;
  }

  // ---- Strokes of the same shape (twins) ----
  //
  // When a stroke lies nearer a later stroke that it also fits, Hanzi Writer
  // takes it for that one written too early and judges it far more strictly
  // (0.3 to 0.6 of the leniency). Where the later stroke has the same shape
  // (areTwins in strokeMatch.js), that refuses what is only placed a little
  // off: the owner writes 經's 巛 and the right of 發's 癶 further right than
  // the frame, fitted mostly on the left part, puts them, so the first stroke
  // lay on the second (their recordings, 2026-11-06: refused up to fourteen
  // times). As for the other shape of a stroke, the order decides between
  // twins: the first written is the first of them.

  // True if the rejected stroke fits the expected one (moved into the frame,
  // leniency times the size as in otherShapeFor), a later twin of it lies
  // nearly as near or nearer (NEAR_IN_PLACE: else it was no twin that made
  // Hanzi Writer refuse), and every later stroke that is no twin lies further
  // off and, if within NEAR_IN_PLACE, is less like it in shape.
  function twinStrokeFor(stroke) {
    const points = stroke.drawnPath.points;
    const expected = framedData.medians[sequence[stroke.strokeNum]];
    if (!fitsStroke(points, expected, leniencyNow * Math.min(1, frame.scale))) {
      return false;
    }
    const toExpected = distanceFromStroke(points, expected);
    const toCome = sequence.slice(stroke.strokeNum + 1).map((strokeNum) => framedData.medians[strokeNum]);
    const isTwin = (median) => areTwins(median, expected) || areBentTwins(median, expected);
    const [twins, others] = [
      toCome.filter(isTwin),
      toCome.filter((median) => !isTwin(median)),
    ];
    const likeExpected = shapeDifferenceFromStroke(points, expected);
    return (
      twins.some((median) => distanceFromStroke(points, median) < NEAR_IN_PLACE * toExpected) &&
      others.every((median) => {
        const toOther = distanceFromStroke(points, median);
        const likeOther = shapeDifferenceFromStroke(points, median);
        // In a small 幺 the dot after the bent strokes may lie nearer, but is
        // nothing like them.
        if (isBentBack(expected) && likeOther > likeExpected + BENT_UNLIKE) {
          return true;
        }
        return toOther > toExpected && (toOther > NEAR_IN_PLACE * toExpected || likeOther > likeExpected);
      })
    );
  }

  // ---- A second form of the whole character ----
  //
  // 充, 流 and 育 have one stroke fewer in the Taiwan set than in the big
  // set, whose form writes the dot on top on its own (the owner, 2026-10-31,
  // writes it so: "both forms should be okay"). The box at the top of 骨 may
  // be written in either order, or as two strokes where the data has one ㇕
  // (the owner, 2026-11-02; innerBox.js). Each such form is kept in
  // baseData.altForms (charData.js), with `from`, the first stroke where it
  // differs from the data, and maybe shapes of its own (`altShapes`). A
  // stroke Hanzi Writer refuses there that fits the form's stroke switches
  // to that form for the rest of the character. Clear and Animate return to
  // the data as loaded.

  // If the stroke is where a form parts ways, written as that form's stroke
  // there, returns { form, shape }: `shape` the stroke's other shape in the
  // form (its altShapes) if it was written in that, else null. Otherwise
  // null (a dot written steeply down is such a shape). A first stroke may be anywhere (as firstStrokeAnywhere), and is
  // taken for the form only if it is more like that stroke than the data's.
  // So is a stroke Hanzi Writer accepted (`accepted`): leniently, it takes a
  // small dot for the level stroke of the Taiwan form (流 written small).
  // Of several forms that fit, the one whose stroke it is most like.
  function otherFormFor(stroke, accepted = false) {
    const forms = baseData.altForms;
    if (!forms || !isStandardOrder(sequence) || grassJoined.length > 0) {
      return null;
    }
    const points = stroke.drawnPath.points;
    const taiwan = baseData.medians[stroke.strokeNum];
    const firstOfAll = stroke.strokeNum === 0 && acceptedStrokes.length === 0 && canFollow();
    const inFrame = (median) =>
      firstOfAll ? median : moved(toPoints(median), frame).map((point) => [point.x, point.y]);
    const fits = (median) =>
      firstOfAll
        ? fitsStroke(points, median, leniencyNow * FIRST_STROKE_EXTRA_LENIENCY, true)
        : fitsStroke(points, inFrame(median), leniencyNow * Math.min(1, frame.scale));
    const unlike = (median) => shapeDifferenceFromStroke(points, inFrame(median));
    const found = [];
    for (const form of forms.filter((each) => each.from === stroke.strokeNum)) {
      const shape = form.altShapes?.[form.from];
      // The dot on top of 流 may be written steeply down too (steepDotsOf).
      const steep = steepDotsOf(form.medians[form.from]).map((median) => [median, true]);
      for (const [median, isShape] of [[form.medians[form.from], false], ...(shape ? [[shape, true]] : []), ...steep]) {
        const moreLikeIt = unlike(median) < unlike(taiwan);
        if (fits(median) && (firstOfAll ? !fits(taiwan) || moreLikeIt : !accepted || moreLikeIt)) {
          found.push({ form, shape: isShape ? median : null, unlike: unlike(median) });
        }
      }
    }
    found.sort((a, b) => a.unlike - b.unlike);
    return found[0] ?? null;
  }

  // Carries on in a second form (found by otherFormFor), the stroke taken
  // for its stroke where it parts ways. The strokes before it are the same
  // in both.
  function switchToOtherForm(stroke, { form, shape }) {
    const { strokes, medians, altShapes } = form;
    baseData = { strokes, medians, altShapes };
    sequence = strokes.map((each, index) => index);
    grassTops = grassTopsOf(baseData);
    framedData = applyFrame(baseData, frame);
    noteAccepted(stroke.strokeNum, [stroke.strokeNum], stroke.drawnPath.points, shape);
    refitFrame();
    const written = stroke.strokeNum + 1;
    reportProgress({ strokesDone: written, totalStrokes: strokes.length, totalMistakes: mistakes });
    // Hanzi Writer is handed the second form, from the stroke after it.
    resume(written);
  }

  // ---- 艹 in three strokes (see shortcuts.js) ----

  // If the rejected stroke is the level stroke of a three-stroke 艹, written
  // where its left upright or its left half is expected, returns where that
  // 艹 begins (its left upright, in baseData's numbers); otherwise null. It
  // must fit both halves joined, moved into the frame, in place unless it is
  // the first stroke of all, which may be anywhere (as firstStrokeAnywhere).
  function grassLevelFor(stroke) {
    const expected = sequence[stroke.strokeNum];
    const written = new Set(sequence.slice(0, stroke.strokeNum));
    const top = grassTops.find(
      (at) =>
        (expected === at || expected === at + 1 || (expected === at - 1 && isChuiTop(at))) &&
        !written.has(at + 1) &&
        !written.has(at + 2),
    );
    if (top === undefined) {
      return null;
    }
    return levelFits(top, stroke.drawnPath.points, false) ? top : null;
  }

  // True if the 艹 beginning at `top` is the middle of a 垂 (its short strokes
  // and halves), whose 丨 comes just before it in the data.
  function isChuiTop(top) {
    return chuiOf(baseData).some((chui) => !chui.whole && chui.at + 3 === top);
  }

  // True if `points` fit the level stroke of the 艹 beginning at `top`: both
  // halves joined. The first stroke of all may be anywhere (as in
  // firstStrokeAnywhere); while the size is not known yet, at any size that
  // fits the strokes before it too (sizeThatFits), unless it fits better as
  // the left half alone at some size (written small, the left half is the
  // whole level stroke at a quarter of the size). With `endsRight`, it must
  // also end nearer to where the right half ends than to where the left one
  // does.
  function levelFits(top, points, endsRight) {
    const level = joinedLine({ medians: [baseData.medians[top + 1], baseData.medians[top + 2]] }, 0);
    const [leftEnd, rightEnd] = [top + 1, top + 2].map((strokeNum) => toPoints(baseData.medians[strokeNum]).at(-1));
    const endsAt = (inFrame) => {
      const end = points.at(-1);
      const [left, right] = moved([leftEnd, rightEnd], inFrame);
      return !endsRight || Math.hypot(end.x - right.x, end.y - right.y) < Math.hypot(end.x - left.x, end.y - left.y);
    };
    const asMedian = (inFrame) => moved(level, inFrame).map((point) => [point.x, point.y]);
    if (acceptedStrokes.length === 0 && canFollow()) {
      return fitsStroke(points, asMedian(NO_FRAME), leniencyNow * FIRST_STROKE_EXTRA_LENIENCY, true);
    }
    if (canFollow() && !sizeIsKnown(acceptedStrokes)) {
      const withSize = sizeThatFits(level, points);
      if (withSize) {
        const asLeftHalf = sizeThatFits(toPoints(baseData.medians[top + 1]), points);
        return endsAt(withSize) && (!asLeftHalf || withSize.misfit < asLeftHalf.misfit);
      }
    }
    return endsAt(frame) && fitsStroke(points, asMedian(frame), leniencyNow * Math.min(1, frame.scale));
  }

  // True if the stroke Hanzi Writer accepted as the left half of a 艹 is its
  // whole level stroke: it fits both halves joined, and ends nearer to where
  // the right half ends than to where the left one does. (Written after the
  // left upright, the level stroke is taken for the left half, which it
  // begins like.)
  function isGrassLevelAccepted(stroke) {
    const expected = sequence[stroke.strokeNum];
    const top = grassTops.find((at) => expected === at + 1 && sequence[stroke.strokeNum + 1] === at + 2);
    return top !== undefined && levelFits(top, stroke.drawnPath.points, true);
  }

  // Accepts the level stroke of the 艹 beginning at `top` (grassLevelFor):
  // both halves count as written, and what is left of the 艹 comes after.
  function acceptGrassLevel(stroke, top, totalStrokes) {
    const position = stroke.strokeNum;
    // Written where a 垂's 丨 is expected, the 丨 is left till after the next
    // level stroke (the second order of 垂, withChuiUprightLast).
    const upright = sequence[position] === top - 1;
    const after = upright ? [top - 1, top, top + 1, top + 2, top + 3, top + 4] : [top + 1, top + 2];
    sequence = [
      ...sequence.slice(0, position),
      ...(upright ? [top + 1, top + 2, top, top + 3, top + 4, top - 1] : [top + 1, top + 2]),
      ...sequence.slice(position).filter((strokeNum) => !after.includes(strokeNum)),
    ];
    grassJoined.push(top);
    noteAccepted(position, [top + 1, top + 2], stroke.drawnPath.points);
    refitFrame();
    const strokesDone = position + 2;
    reportProgress({ strokesDone, totalStrokes, totalMistakes: mistakes });
    if (strokesDone < totalStrokes) {
      resume(strokesDone);
    }
  }

  // `sequence` as it would be had each 艹 written in three strokes been
  // written in four: its left upright back before its left half. For telling
  // which stroke order the rest was written in.
  function sequenceWithoutGrassJoins() {
    let order = sequence;
    for (const top of grassJoined) {
      order = order.filter((strokeNum) => strokeNum !== top);
      order.splice(order.indexOf(top + 1), 0, top);
    }
    return order;
  }

  // Carries on in the other stroke order, with the strokes so far read that
  // way. `reading` comes from otherOrderFor or otherOrderBeats.
  function switchToOtherOrder(stroke, reading, totalStrokes) {
    const written = stroke.strokeNum + 1;
    sequence = reading.sequence;
    acceptedStrokes = reading.accepted;
    noteAccepted(stroke.strokeNum, [reading.strokeNum], stroke.drawnPath.points);
    if (reading.frame !== frame) {
      useFrame(reading.frame);
    }
    refitFrame();
    reportProgress({ strokesDone: written, totalStrokes, totalMistakes: mistakes });
    // This never happens at the last stroke, so there is always more to come.
    resume(written);
  }

  // ---- Gestures (see gestures.js) ----
  //
  // Hanzi Writer takes every touch on the writing area for a stroke. The
  // browser reports a touch as "pointer" events first, before the touch or
  // mouse events Hanzi Writer listens to, so a hold or a swipe is recognized
  // here, and Hanzi Writer's quiz is called off before it can grade what was
  // drawn. Calling the quiz off also throws away the line it was drawing.

  // The touch in progress: the points it went through, the timer that makes
  // it a hold, and whether it has been taken as one.
  let press = null;
  // A timer this late (in milliseconds) means the page was busy.
  const HOLD_LATE_MS = 100;

  // Where a pointer event happened, in pixels from the writing area's corner.
  function pointOf(event) {
    const box = target.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function endPress() {
    if (press) {
      clearTimeout(press.holdTimer);
    }
    press = null;
  }

  // A gesture is only taken while a stroke could be written, and not while
  // Hanzi Writer is being handed new stroke data.
  function canTakeGesture() {
    return writing && busyCount === 0;
  }

  // Once the character is written, a swipe up still starts it again (to
  // practice it, in Review: wordFlow.js), but nothing else is a gesture.
  let completed = false;
  function canSwipeWhenDone() {
    return completed && !writing && busyCount === 0;
  }

  // The finger or pen was held still for HOLD_MS, as far as the page has
  // heard. If the timer came late, the page was busy (unpacking the offline
  // data, say) and movements may still be waiting to be handed on: wait a
  // little more, until a wait comes on time. The browser also hands on
  // movements once per screen frame, so wait for the next frame, then look
  // again.
  function holdTimeUp(dueAt) {
    const pressNow = press;
    if (performance.now() - dueAt > HOLD_LATE_MS) {
      pressNow.holdTimer = setTimeout(() => holdTimeUp(performance.now() + HOLD_LATE_MS), HOLD_LATE_MS);
      return;
    }
    requestAnimationFrame(() => {
      if (press === pressNow && !pressNow.moved) {
        holdReached();
      }
    });
  }

  // A hold: flash the next stroke, which counts as a hint. The quiz carries
  // on at the same stroke, with nothing lost. Busy until it has restarted, so
  // that a stroke drawn meanwhile is not lost unseen.
  async function holdReached() {
    if (!canTakeGesture()) {
      return;
    }
    press.taken = true;
    writer.cancelQuiz();
    noteHint(true);
    const next = strokesDone;
    setBusy(true);
    try {
      await runQuiz(next);
    } finally {
      setBusy(false);
    }
    writer.highlightStroke(next);
  }

  // ---- A stroke begun during Animate ----
  //
  // Writing stops the animation and is taken as a stroke (tester 2,
  // 2026-10-17, found waiting for it "a bit annoying"; the owner,
  // 2026-10-18). Hanzi Writer only listens once its quiz runs, and starting
  // it takes a moment. The browser's own "mousedown" or "touchstart" for the
  // touch comes after the "pointerdown" heard here, and may reach Hanzi
  // Writer once it listens (the quiz can start that quickly), or not. If not,
  // the points drawn until then, kept here, are handed to it as mouse events,
  // which it reads as it reads a finger or a pen. The rest of the stroke
  // reaches it as usual.

  // The stroke begun during the animation, until the quiz takes it:
  // { points, ended, ready, heard }, or null. `heard`: the browser's own
  // start of the stroke came once the quiz was ready.
  let caught = null;

  for (const type of ['mousedown', 'touchstart']) {
    target.addEventListener(
      type,
      (event) => {
        if (caught?.ready && event.isTrusted) {
          caught.heard = true;
        }
      },
      { capture: true, passive: true },
    );
  }

  async function catchStroke(event) {
    const caughtNow = { points: [pointOf(event)], ended: false, ready: false, heard: false };
    caught = caughtNow;
    await start();
    await quizReady;
    caughtNow.ready = true;
    // One turn of the page's work, for the browser's own start of the stroke.
    await new Promise((resolve) => setTimeout(resolve));
    // Started again meanwhile (another stroke begun, Clear): that one wins.
    if (caught !== caughtNow) {
      return;
    }
    caught = null;
    if (caughtNow.heard) {
      return;
    }
    const box = target.getBoundingClientRect();
    const fire = (type, point) =>
      target.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, clientX: box.left + point.x, clientY: box.top + point.y }),
      );
    fire('mousedown', caughtNow.points[0]);
    for (const point of caughtNow.points.slice(1)) {
      fire('mousemove', point);
    }
    // Lifted already: Hanzi Writer hears the end of a stroke on the page.
    if (caughtNow.ended) {
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    }
  }

  target.addEventListener('pointerdown', (event) => {
    endPress();
    if (animating && event.isPrimary && event.button === 0) {
      catchStroke(event);
      return;
    }
    // Only the first finger, and only the main mouse button.
    if (!event.isPrimary || event.button !== 0 || !(canTakeGesture() || canSwipeWhenDone())) {
      return;
    }
    const dueAt = performance.now() + HOLD_MS;
    press = {
      points: [pointOf(event)],
      // When the finger landed, for telling a quick swipe from a slow line
      // (event.timeStamp is in milliseconds, the same clock for every event).
      startedAt: event.timeStamp,
      moved: false,
      taken: false,
      holdTimer: setTimeout(() => holdTimeUp(dueAt), HOLD_MS),
    };
  });

  target.addEventListener('pointermove', (event) => {
    if (caught && event.isPrimary) {
      caught.points.push(pointOf(event));
    }
    if (!press || press.taken || !event.isPrimary) {
      return;
    }
    const point = pointOf(event);
    press.points.push(point);
    const start = press.points[0];
    if (Math.hypot(point.x - start.x, point.y - start.y) > HOLD_STILLNESS_PX) {
      press.moved = true;
      clearTimeout(press.holdTimer);
    }
  });

  target.addEventListener('pointerup', (event) => {
    if (caught && event.isPrimary) {
      caught.ended = true;
    }
    if (!press || !event.isPrimary) {
      return;
    }
    // A longer swipe is asked for when the stroke expected next itself goes
    // steeply up (the 提 of 氵 in 滿, say).
    const next = charData?.medians[strokesDone];
    const strict = Boolean(next) && risesSteeply(next);
    const duration = event.timeStamp - press.startedAt;
    const swipedUp = !press.taken && canTakeGesture() && isSwipeUp(press.points, size, strict, duration);
    const swipedUpWhenDone = !press.taken && canSwipeWhenDone() && isSwipeUp(press.points, size, false, duration);
    if (!press.taken) {
      showSwipeReadout(describeSwipe(press.points, size, strict && !canSwipeWhenDone(), duration));
    }
    endPress();
    if (swipedUp) {
      writing = false;
      writer.cancelQuiz();
      handlers.onWipe();
    } else if (swipedUpWhenDone) {
      // Not also a tap, which would move on (wordFlow.js listens further up).
      event.stopPropagation();
      handlers.onWipe();
    }
  });

  // The system took the touch away (for a gesture of its own, say).
  target.addEventListener('pointercancel', (event) => {
    if (caught && event.isPrimary) {
      caught.ended = true;
    }
    endPress();
  });

  // Empties the writing area at once: nothing of the character before (your
  // strokes, its printed form, its outline) stays up while the next one's
  // stroke data loads, or it flashed up as the next card came (the owner,
  // 2026-10-24). start() puts back what the new character needs.
  let blanked = false;
  // How many times showCharacter has been called: only the latest is shown.
  let charsAsked = 0;
  function blank() {
    blanked = true;
    clearTimeout(afterAnimationTimer);
    animating = false;
    writing = false;
    completed = false;
    drawnLayer.replaceChildren();
    demoLayer.replaceChildren();
    if (writer) {
      writer.cancelQuiz();
      writer.hideOutline({ duration: 0 });
      setPrintedColor(() => INVISIBLE);
    }
  }

  // Starts (or restarts) the quiz for the current character, from a clean slate.
  async function start() {
    blanked = false;
    clearTimeout(afterAnimationTimer);
    animating = false;
    completed = false;
    drawnLayer.replaceChildren();
    mistakes = 0;
    strokesDone = 0;
    noteHint(false);
    handlers.onStart({ totalStrokes: loadedData.strokes.length });
    rawInputLog.beginCharacter({
      char,
      script: charScript,
      strokeCount: loadedData.strokes.length,
      size,
      rawInput,
      outlineVisible,
      leniency: leniencyNow,
    });
    setBusy(true);
    try {
      await useOriginalData();
      await setPrintedColor(colorWhileWriting);
      target.append(demoLayer, drawnLayer);
      if (outlineVisible) {
        writer.showOutline({ duration: 0 });
      }
      quizReady = runQuiz(0);
      showDemo(0);
    } finally {
      setBusy(false);
    }
  }

  // Runs Hanzi Writer's quiz on charData, beginning at stroke `startAt`.
  // Returns a promise that settles once the quiz has started.
  function runQuiz(startAt) {
    const totalStrokes = charData.strokes.length;
    writing = true;
    // quiz() also cancels any quiz in progress.
    return writer.quiz({
      // Hanzi Writer remembers quiz options from one quiz to the next, so this
      // must be given every time, not only when resuming partway.
      quizStartStrokeNum: startAt,
      showHintAfterMisses: HINT_AFTER_MISSES,
      leniency: leniencyNow,
      // Hanzi Writer would otherwise flash the printed character when you finish.
      highlightOnComplete: false,
      // Hanzi Writer accepted the stroke as the textbook stroke.
      onCorrectStroke: (stroke) => {
        const judgedIn = frame;
        keepDrawnStroke(stroke.drawnPath.pathString);
        const baseStrokes = [sequence[stroke.strokeNum]];
        let strokesDone = stroke.strokeNum + 1; // strokeNum counts from 0
        const isShortcut = drewShortcut(stroke);
        // Accepted, but does it fit the other stroke order clearly better?
        const otherReading = otherOrderBeats(
          stroke,
          isShortcut
            ? joinedLine(framelessPair(stroke.strokeNum), 0)
            : toPoints(baseData.medians[sequence[stroke.strokeNum]]),
        );
        if (otherReading) {
          record(stroke, 'otherOrder', judgedIn);
          switchToOtherOrder(stroke, otherReading, totalStrokes);
          return;
        }
        // Accepted, but more like a second form's stroke (a dot).
        const acceptedForm = otherFormFor(stroke, true);
        if (acceptedForm) {
          record(stroke, 'otherForm', judgedIn);
          switchToOtherForm(stroke, acceptedForm);
          return;
        }
        // The level stroke of 艹 in three strokes, taken for its left half.
        const isGrassLevel = !isShortcut && isGrassLevelAccepted(stroke);
        record(stroke, isShortcut ? 'shortcut' : isGrassLevel ? 'grassLevel' : 'accepted', judgedIn);
        // A shortcut stroke can occasionally also pass as its first half. Then
        // the second half is already on the page, so move past it too.
        if (isShortcut || isGrassLevel) {
          baseStrokes.push(sequence[stroke.strokeNum + 1]);
          strokesDone += 1;
          writer.skipQuizStroke();
        }
        noteAccepted(stroke.strokeNum, baseStrokes, stroke.drawnPath.points);
        reportProgress({ strokesDone, totalStrokes, totalMistakes: mistakes });
        // Unless that was the last stroke, see whether the frame has moved.
        if (strokesDone < totalStrokes && refitFrame()) {
          resume(strokesDone);
        }
      },
      // Hanzi Writer rejected the stroke. It may still be a shortcut, or the
      // next stroke of the character's other accepted order.
      onMistake: (stroke) => {
        const judgedIn = frame;
        const otherReading = otherOrderFor(stroke);
        if (drewShortcut(stroke) && !(otherReading && otherOrderIsCloser(stroke, otherReading))) {
          record(stroke, 'shortcut', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          noteAccepted(
            stroke.strokeNum,
            [sequence[stroke.strokeNum], sequence[stroke.strokeNum + 1]],
            stroke.drawnPath.points,
          );
          const strokesDone = stroke.strokeNum + 2;
          reportProgress({ strokesDone, totalStrokes, totalMistakes: mistakes });
          // One drawn stroke covered two textbook strokes.
          writer.skipQuizStroke();
          writer.skipQuizStroke();
          if (strokesDone < totalStrokes && refitFrame()) {
            resume(strokesDone);
          }
          return;
        }
        if (otherReading) {
          record(stroke, 'otherOrder', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          switchToOtherOrder(stroke, otherReading, totalStrokes);
          return;
        }
        // The level stroke of 艹 written in three strokes.
        const grassTop = grassLevelFor(stroke);
        if (grassTop !== null) {
          record(stroke, 'grassLevel', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          acceptGrassLevel(stroke, grassTop, totalStrokes);
          return;
        }
        // Where the data and a second form part ways, that form's stroke
        // (the dot on top of 充 on its own; the box of 骨 in another order).
        const otherForm = otherFormFor(stroke);
        if (otherForm) {
          record(stroke, 'otherForm', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          switchToOtherForm(stroke, otherForm);
          return;
        }
        // The first stroke of all, in the right shape but further from the
        // centered reference than Hanzi Writer allows: accept it, and let the
        // frame follow it.
        const anywhere = firstStrokeAnywhere(stroke);
        if (anywhere) {
          record(stroke, 'firstAnywhere', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          noteAccepted(0, [sequence[0]], stroke.drawnPath.points, anywhere.shape);
          reportProgress({ strokesDone: 1, totalStrokes, totalMistakes: mistakes });
          writer.skipQuizStroke();
          if (totalStrokes > 1 && refitFrame()) {
            resume(1);
          }
          return;
        }
        // The expected stroke, written at a size that was not known yet:
        // accept it, and let the frame take on that size.
        if (isExpectedStrokeAtAnotherSize(stroke)) {
          record(stroke, 'atAnotherSize', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          noteAccepted(stroke.strokeNum, [sequence[stroke.strokeNum]], stroke.drawnPath.points);
          const strokesDone = stroke.strokeNum + 1;
          reportProgress({ strokesDone, totalStrokes, totalMistakes: mistakes });
          writer.skipQuizStroke();
          if (strokesDone < totalStrokes && refitFrame()) {
            resume(strokesDone);
          }
          return;
        }
        // The expected stroke in its mainland shape (the dot under 人 in 食).
        const shape = otherShapeFor(stroke);
        if (shape) {
          record(stroke, 'otherShape', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          noteAccepted(stroke.strokeNum, [sequence[stroke.strokeNum]], stroke.drawnPath.points, shape);
          const strokesDone = stroke.strokeNum + 1;
          reportProgress({ strokesDone, totalStrokes, totalMistakes: mistakes });
          writer.skipQuizStroke();
          if (strokesDone < totalStrokes && refitFrame()) {
            resume(strokesDone);
          }
          return;
        }
        // The expected stroke, lying nearer a later one of the same shape.
        if (twinStrokeFor(stroke)) {
          record(stroke, 'twin', judgedIn);
          keepDrawnStroke(stroke.drawnPath.pathString);
          noteAccepted(stroke.strokeNum, [sequence[stroke.strokeNum]], stroke.drawnPath.points);
          const strokesDone = stroke.strokeNum + 1;
          reportProgress({ strokesDone, totalStrokes, totalMistakes: mistakes });
          writer.skipQuizStroke();
          if (strokesDone < totalStrokes && refitFrame()) {
            resume(strokesDone);
          }
          return;
        }
        record(stroke, 'mistake', judgedIn);
        mistakes += 1;
        // mistakesOnStroke counts the misses on this one stroke, including this one.
        if (stroke.mistakesOnStroke >= HINT_AFTER_MISSES) {
          noteHint(true);
        }
        reportProgress({
          strokesDone: stroke.strokeNum,
          totalStrokes,
          totalMistakes: mistakes,
        });
      },
      onComplete: () => {
        writing = false;
        completed = true;
        let order = null;
        if (baseData.altOrder) {
          // (The big set's 忄 has the Taiwan order second: inTaiwanOrder.
          // A 方 or 垂 alone has its second order only there: withFangInEitherOrder,
          // withChuiUprightLast.)
          const standard = isStandardOrder(sequenceWithoutGrassJoins());
          if (baseData.altOrderIsFang) {
            order = standard ? 'moe' : 'other';
          } else {
            order = standard !== Boolean(baseData.altOrderIsTaiwan) ? 'moe' : 'mainland';
          }
        }
        showDemo(sequence.length); // nothing left to show
        const passed = handlers.onComplete({ totalMistakes: mistakes, hintShown, order });
        rawInputLog.endCharacter({ mistakes, passed, hintShown });
        setPrintedColor(() => referenceColor(passed));
      },
    });
  }

  // Takes `data` as the stroke data of `newChar` and hands it to Hanzi
  // Writer (made the first time): for showCharacter and showWritten.
  async function useData(newChar, script, useRawInput, data) {
    char = newChar;
    charScript = script;
    rawInput = useRawInput;
    baseData = data;
    loadedData = data;
    charData = data;
    sequence = data.strokes.map((stroke, index) => index);
    grassTops = grassTopsOf(data);
    grassJoined = [];
    frame = NO_FRAME;
    framedData = data;
    acceptedStrokes = [];
    extent = extentOf(data);

    if (!writer) {
      writer = HanziWriter.create(target, char, {
        width: size,
        height: size,
        padding,
        showCharacter: false,
        showOutline: false,
        strokeColor: INVISIBLE,
        outlineColor: themeColor('--outline'),
        // Same color and width as the kept strokes, so a stroke doesn't
        // visibly change at the moment it is accepted.
        drawingColor: ink(),
        drawingWidth: penWidth,
        highlightColor: themeColor('--success'),
        strokeHighlightSpeed: HINT_SPEED,
        strokeAnimationSpeed: STROKE_ANIMATION_SPEED,
        delayBetweenStrokes: PAUSE_BETWEEN_STROKES_MS,
        // Tells Hanzi Writer to use our own data instead of fetching from
        // its CDN. We always load a character before asking Hanzi Writer to
        // show it, so the data it wants is the data we just loaded. Its
        // middle lines get points filled in (filledIn in lines.js: Hanzi
        // Writer measures distance to their points, not to the line); the
        // lines look the same, and the app's own checks keep charData as it is.
        charDataLoader: (requestedChar, onLoad) => onLoad({ ...charData, medians: charData.medians.map((median) => filledIn(median)) }),
      });
    } else {
      await giveWriter(data);
    }
  }

  return {
    // Switches to a character and starts quizzing it. `script` is
    // 'traditional' or 'simplified' and decides which form is drawn.
    // `useRawInput` chooses between keeping your own strokes on screen
    // (true) and snapping to the printed strokes (false). Returns false if
    // there is no stroke data for the character, and null if another
    // character was asked for while its data loaded (that one is shown).
    async showCharacter(newChar, script, useRawInput) {
      blank();
      const asked = ++charsAsked;
      const data = await loadCharData(newChar, script);
      // Two asked for close together (a deck chosen as the next card came
      // up): whichever data arrived last used to win, so the card could ask
      // for one word while the area quizzed another's character.
      if (asked !== charsAsked) {
        return null;
      }
      if (!data) {
        return false;
      }
      await useData(newChar, script, useRawInput, data);
      await start();
      return true;
    },

    // Shows a character as it was when finished, without quizzing it: the
    // printed character in its verdict's color (as showVerdict takes it),
    // with `picture`, a copy of your strokes on it (drawing()), on top. For
    // going back to a character of a word already finished in Review (the
    // owner, 2026-12-01: the arrow back gave an empty box and no grades).
    // Writing it again is restart(). Returns as showCharacter does.
    async showWritten(newChar, script, useRawInput, picture, passed) {
      blank();
      const asked = ++charsAsked;
      const data = await loadCharData(newChar, script);
      if (asked !== charsAsked) {
        return null;
      }
      if (!data) {
        return false;
      }
      await useData(newChar, script, useRawInput, data);
      blanked = false;
      completed = true;
      target.append(demoLayer, drawnLayer);
      // The copy's strokes, made to keep their width again as on the area
      // (drawing() took that away for showing them small).
      const strokes = picture?.querySelector('.drawn-strokes')?.cloneNode(true);
      if (strokes) {
        for (const path of strokes.querySelectorAll('path')) {
          path.setAttribute('vector-effect', 'non-scaling-stroke');
        }
        drawnLayer.replaceChildren(...strokes.childNodes);
      }
      await setPrintedColor(() => referenceColor(passed));
      writer.showCharacter();
      return true;
    },

    restart: start,

    // Empties the writing area, before a new word's stroke data loads.
    blank,

    // Whether a hint has been shown for the character being written, for
    // when it is left before it is finished (wordFlow.js keeps it).
    hintShownNow: () => hintShown,

    // Switches showing the next stroke on or off; see showDemo. It takes
    // effect from the next character or restart.
    setDemoStrokes(on) {
      demoStrokes = on;
    },

    setOutlineVisible(visible) {
      outlineVisible = visible;
      // Applied when the first character starts, or the next one after
      // blank(): shown now, it would be the outline of the one before.
      if (!writer || blanked) {
        return;
      }
      if (visible) {
        writer.showOutline();
      } else {
        writer.hideOutline();
      }
    },

    // Ends the quiz and shows the printed character, as when it has been
    // written. Used when a character is skipped.
    async reveal() {
      clearTimeout(afterAnimationTimer);
      animating = false;
      writing = false;
      completed = true;
      writer.cancelQuiz();
      // The next stroke shown over and over (showDemo) goes with the quiz.
      demoLayer.replaceChildren();
      await setPrintedColor(() => referenceColor(true));
      writer.showCharacter();
    },

    // A copy of your strokes on the writing area, with its guide lines, as a
    // picture of its own (an SVG element): for looking back at a card
    // already graded (pastCard.js). Taken as the character is finished,
    // while the printed one is still invisible, so that only your raw input
    // is in it. Its viewBox lets it be shown at any size. Empty of strokes
    // without raw input, where the printed strokes stood in for them.
    drawing() {
      const picture = document.createElementNS(SVG_NAMESPACE, 'svg');
      picture.setAttribute('viewBox', `0 0 ${size} ${size}`);
      picture.setAttribute('class', 'past-drawing');
      picture.setAttribute('aria-hidden', 'true');
      const gridLines = [...target.children].filter((child) => child.tagName === 'line');
      const strokes = drawnLayer.cloneNode(true);
      // Shown smaller, the strokes are to be thinner too: on the writing
      // area they keep their width when shrunk (zoomInk), which in a small
      // copy made them look swollen (the owner, 2026-10-21).
      for (const path of strokes.querySelectorAll('path')) {
        path.removeAttribute('vector-effect');
      }
      picture.append(...gridLines.map((line) => line.cloneNode(true)), strokes);
      return picture;
    },

    // Recolors the printed character of a finished quiz after its verdict
    // changed: red for missed (false), green otherwise.
    showVerdict(passed) {
      setPrintedColor(() => referenceColor(passed));
    },

    // Plays the stroke order, then starts the quiz again. This always shows
    // the centered character in the standard order.
    async animate() {
      clearTimeout(afterAnimationTimer);
      animating = true;
      writing = false;
      completed = false;
      writer.cancelQuiz();
      drawnLayer.replaceChildren();
      demoLayer.replaceChildren();
      handlers.onAnimateStart();
      await useOriginalData();
      await writer.hideCharacter({ duration: 0 });
      await setPrintedColor(ink);
      writer.animateCharacter({
        // The animation is canceled if you move to another character meanwhile.
        onComplete: (result) => {
          // Not if the quiz started meanwhile (a stroke begun, Clear): the
          // animation is not called off by it, and would start it again.
          if (!result.canceled && animating) {
            // Leave the finished character up for a moment before clearing it.
            afterAnimationTimer = setTimeout(start, PAUSE_AFTER_ANIMATION_MS);
          }
        },
      });
    },

    // Stops this quiz for good. Used when the writing area is rebuilt at a new size.
    destroy() {
      clearTimeout(afterAnimationTimer);
      animating = false;
      writing = false;
      endPress();
      if (writer) {
        writer.cancelQuiz();
      }
      drawnLayer.remove();
      demoLayer.remove();
    },
  };
}

// For testers (the owner, 2026-10-20; switched on under Settings › For
// testing, testerSettings.js): shows how an upward touch measured against
// the swipe's rules (describeSwipe in gestures.js), at the top of the screen
// for a few seconds, to tell whether a swipe failed on its height or its
// speed. Nothing is shown for a touch that hardly rose (`line` is null).
let swipeReadoutOn = false;
let swipeReadoutTimer = null;

export function setLeniency(value) {
  leniencyNow = value;
}

export function setSwipeReadout(on) {
  swipeReadoutOn = on;
  const box = document.getElementById('swipe-readout');
  if (box && !on) {
    box.hidden = true;
  }
}

function showSwipeReadout(line) {
  if (!swipeReadoutOn || !line) {
    return;
  }
  let box = document.getElementById('swipe-readout');
  if (!box) {
    box = document.createElement('div');
    box.id = 'swipe-readout';
    // Over everything, and never in the way of a tap.
    box.style.cssText =
      'position: fixed; top: var(--space-small); left: var(--space-small); right: var(--space-small);' +
      'z-index: 1000; pointer-events: none; padding: var(--space-small); text-align: center;' +
      'background: var(--surface); color: var(--text); border: 1px solid var(--border);' +
      'border-radius: var(--radius); font-size: var(--size-small);';
    document.body.append(box);
  }
  box.textContent = line;
  box.hidden = false;
  clearTimeout(swipeReadoutTimer);
  swipeReadoutTimer = setTimeout(() => {
    box.hidden = true;
  }, 6000);
}
