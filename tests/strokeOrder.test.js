// Tests for characters that may be written in two stroke orders: finding the
// second order (scripts/strokeOrder.js), and telling during a quiz which
// order a drawn stroke belongs to (src/strokeMatch.js).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { findAlternativeOrder, findAlternativeShapes, findSecondForm } from '../scripts/strokeOrder.js';
import {
  fitsStroke,
  distanceFromStroke,
  shapeDifferenceFromStroke,
  remainingInOtherOrder,
  lastSyncPoint,
  isStandardOrder,
  withoutEntry,
  steepDotsOf,
  areTwins,
  areBentTwins,
  isBentBack,
} from '../src/strokeMatch.js';
import { toPoints } from '../src/lines.js';

// The same leniency the app uses (LENIENCY in src/quiz.js).
const LENIENCY = 1.8;

const taiwanData = new Map();
for (const line of fs.readFileSync('data/animcjk/graphicsZhHant.txt', 'utf8').split('\n')) {
  if (line.trim() !== '') {
    const entry = JSON.parse(line);
    taiwanData.set(entry.character, entry);
  }
}

function bigSetData(char) {
  const file = `node_modules/hanzi-writer-data/${char}.json`;
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

// Every Taiwan-set character that has a second order, with that order.
const charsWithSecondOrder = [];
for (const [char, entry] of taiwanData) {
  const bigSet = bigSetData(char);
  const altOrder = bigSet ? findAlternativeOrder(entry, bigSet) : null;
  if (altOrder) {
    charsWithSecondOrder.push({ char, entry, altOrder });
  }
}

// A stand-in for Math.random() that gives the same numbers on every run.
function makeRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const VARIATIONS = [
  { scale: 1, dx: 0, dy: 0, jitter: 0 },
  { scale: 0.85, dx: 30, dy: -20, jitter: 10 },
  { scale: 1.15, dx: -30, dy: 25, jitter: 10 },
  { scale: 1, dx: 40, dy: 40, jitter: 15 },
  { scale: 0.9, dx: -40, dy: -30, jitter: 15 },
  { scale: 0.75, dx: 0, dy: 0, jitter: 10 },
  { scale: 1.3, dx: 0, dy: 0, jitter: 10 },
];

function vary(points, { scale, dx, dy, jitter }, random) {
  const start = points[0];
  return points.map((point) => ({
    x: start.x + (point.x - start.x) * scale + dx + (random() * 2 - 1) * jitter,
    y: start.y + (point.y - start.y) * scale + dy + (random() * 2 - 1) * jitter,
  }));
}

// The app's rule for "this stroke belongs to the other order".
function takenForOtherOrder(drawn, entry, expected, other) {
  return (
    fitsStroke(drawn, entry.medians[other], LENIENCY) &&
    distanceFromStroke(drawn, entry.medians[other]) < distanceFromStroke(drawn, entry.medians[expected])
  );
}

test('the second order of 學 is the left part first, then 爻', () => {
  const order = findAlternativeOrder(taiwanData.get('學'), bigSetData('學'));
  assert.deepEqual(order, [4, 5, 6, 7, 0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15]);
});

test('no second order where the order is the same or the shapes differ', () => {
  assert.equal(findAlternativeOrder(taiwanData.get('子'), bigSetData('子')), null);
  // 為 has 9 strokes in the Taiwan set and 12 in the big set.
  assert.equal(findAlternativeOrder(taiwanData.get('為'), bigSetData('為')), null);
  // 說 has the same number of strokes in both, but two of them differ in shape.
  assert.equal(findAlternativeOrder(taiwanData.get('說'), bigSetData('說')), null);
});

test('every second order uses each stroke exactly once', () => {
  assert.ok(charsWithSecondOrder.length >= 50, 'expected dozens of characters with a second order');
  for (const { char, entry, altOrder } of charsWithSecondOrder) {
    const sorted = [...altOrder].sort((a, b) => a - b);
    assert.deepEqual(sorted, entry.medians.map((median, index) => index), char);
    assert.equal(isStandardOrder(altOrder), false, char);
  }
});

test('the other order is offered only where the two orders part ways', () => {
  const standard = [0, 1, 2, 3, 4];
  const altOrder = [0, 2, 1, 3, 4];
  assert.equal(remainingInOtherOrder(standard, 0, altOrder), null); // both start with 0
  assert.deepEqual(remainingInOtherOrder(standard, 1, altOrder), [2, 1, 3, 4]);
  assert.equal(remainingInOtherOrder(standard, 2, altOrder), null); // committed to the standard order
  // After switching at the second stroke, the way back is offered...
  assert.deepEqual(remainingInOtherOrder([0, 2, 1, 3, 4], 1, altOrder), [1, 2, 3, 4]);
  // ...but once 2 is written, both orders want 1 next.
  assert.equal(remainingInOtherOrder([0, 2, 1, 3, 4], 2, altOrder), null);
  // Partway through a differing stretch there is no changing over: with
  // orders 0 1 2 3 4 and 2 0 1 3 4, having written 2 commits you to 0 next.
  assert.equal(remainingInOtherOrder([2, 0, 1, 3, 4], 1, [2, 0, 1, 3, 4]), null);
  assert.equal(remainingInOtherOrder(standard, 1, [2, 0, 1, 3, 4]), null);
  assert.equal(remainingInOtherOrder(standard, 1, null), null);
  assert.equal(remainingInOtherOrder(standard, 5, altOrder), null); // finished
});

test('the last point where both orders had the same strokes written', () => {
  // Orders 0 1 2 3 4 5 and 1 0 2 3 5 4: they agree again after two strokes,
  // and after four.
  const standard = [0, 1, 2, 3, 4, 5];
  const altOrder = [1, 0, 2, 3, 5, 4];
  assert.equal(lastSyncPoint(standard, 0, altOrder), 0);
  assert.equal(lastSyncPoint(standard, 1, altOrder), 0); // one stroke into the first stretch
  assert.equal(lastSyncPoint(standard, 2, altOrder), 2);
  assert.equal(lastSyncPoint(standard, 3, altOrder), 3);
  assert.equal(lastSyncPoint(standard, 5, altOrder), 4); // one stroke into the second stretch
  assert.equal(lastSyncPoint(altOrder, 5, altOrder), 4);
  // 學: the first eight strokes are one long stretch.
  const xueAlt = [4, 5, 6, 7, 0, 1, 2, 3, 8, 9];
  assert.equal(lastSyncPoint([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 5, xueAlt), 0);
  assert.equal(lastSyncPoint([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 8, xueAlt), 8);
});

test('two separate differing stretches can be written in different orders', () => {
  const standard = [0, 1, 2, 3, 4, 5];
  const altOrder = [1, 0, 2, 3, 5, 4];
  // Standard order through the first stretch, then the other order is still
  // on offer at the second.
  assert.deepEqual(remainingInOtherOrder(standard, 4, altOrder), [5, 4]);
  // The other order at the first stretch, and the standard one at the second.
  const switched = [1, 0, 2, 3, 5, 4];
  assert.deepEqual(remainingInOtherOrder(switched, 4, altOrder), [4, 5]);
});

test('strokes are attributed to the right order', () => {
  // For every character with two orders, walk through each order. Wherever
  // the two expect different strokes next, draw each of the two candidates in
  // several imperfect ways and check which order it is taken for.
  const random = makeRandom(3);
  let trials = 0;
  const wronglySwitched = [];
  const notRecognized = [];
  for (const { char, entry, altOrder } of charsWithSecondOrder) {
    const standard = entry.medians.map((median, index) => index);
    for (const sequence of [standard, altOrder]) {
      for (let written = 0; written < sequence.length; written++) {
        const other = remainingInOtherOrder(sequence, written, altOrder);
        if (!other) continue;
        const expected = sequence[written];
        for (const variation of VARIATIONS) {
          trials += 1;
          // The expected stroke must never be taken for the other order's.
          const drawnExpected = vary(toPoints(entry.medians[expected]), variation, random);
          if (takenForOtherOrder(drawnExpected, entry, expected, other[0])) {
            wronglySwitched.push(`${char} stroke ${expected}`);
          }
          // The other order's stroke should be recognized as such.
          const drawnOther = vary(toPoints(entry.medians[other[0]]), variation, random);
          if (!takenForOtherOrder(drawnOther, entry, expected, other[0])) {
            notRecognized.push(`${char} stroke ${other[0]}`);
          }
        }
      }
    }
  }
  assert.ok(trials > 500, 'expected plenty of trials');
  assert.deepEqual(wronglySwitched, [], 'a stroke of the expected order was taken for the other order');
  assert.ok(
    notRecognized.length <= trials * 0.05,
    `${notRecognized.length} of ${trials} strokes of the other order were not recognized: ${[...new Set(notRecognized)].join(', ')}`,
  );
});

test('a first stroke may be shorter than a later stroke, but not tiny', () => {
  // The first stroke of 學, written at 0.6 times the size in the top left
  // corner (the smallest the owner writes), and at 0.4.
  const median = taiwanData.get('學').medians[0];
  const at = (size) => median.map(([x, y]) => ({ x: size * x + 30, y: size * y + 420 }));
  // Leniency 6 is what the app uses for a first stroke (LENIENCY times
  // FIRST_STROKE_EXTRA_LENIENCY in src/quiz.js), so position does not count.
  assert.equal(fitsStroke(at(0.6), median, 6, true), true);
  assert.equal(fitsStroke(at(0.4), median, 6, true), false);
  assert.equal(fitsStroke(at(0.45), median, 6), false);
});

test('shape tells a level stroke from an upright one, wherever they are', () => {
  const level = [[100, 500], [400, 500]];
  const upright = [[250, 700], [250, 300]];
  const drawn = toPoints([[600, 100], [760, 104]]); // level, small, elsewhere
  assert.ok(shapeDifferenceFromStroke(drawn, level) < shapeDifferenceFromStroke(drawn, upright));
});

test('the brush entry at the start of a printed stroke is not asked for', () => {
  // The ノ at the left of 學's 臼 begins with a dab downward in the Taiwan set
  // and so runs at 62°; written plainly it runs at about 40° (the owner's,
  // 2026-10-25), and must still fit as the mainland order's first stroke.
  const median = taiwanData.get('學').medians[4];
  assert.ok(withoutEntry(toPoints(median)));
  const drawn = toPoints([[340, 760], [270, 700], [200, 640]]);
  assert.equal(fitsStroke(drawn, median, 6, true), true);
  // A real turn is no brush entry: the across-then-down of 口.
  const turn = taiwanData.get('口').medians[1];
  assert.equal(withoutEntry(toPoints(turn)), null);
  // Nor is its upright alone taken for it.
  assert.equal(fitsStroke(toPoints([[700, 700], [700, 200]]), turn, LENIENCY), false);
});

// ---- Strokes in another shape (findAlternativeShapes, otherShapeFor in quiz.js) ----

const fitsAtLeniency = (points, median) => fitsStroke(points, median, LENIENCY);

// Every Taiwan-set character with strokes in a second shape.
const charsWithOtherShapes = [];
for (const [char, entry] of taiwanData) {
  const bigSet = bigSetData(char);
  const altShapes = bigSet ? findAlternativeShapes(entry, bigSet, fitsAtLeniency) : null;
  if (altShapes) {
    charsWithOtherShapes.push({ char, entry, altShapes });
  }
}

// The app's rule for "this stroke is the expected one in its other shape":
// it fits that shape and lies nearer to it than to any stroke after it; one
// less than twice as far must also be less like it in shape (NEAR_IN_PLACE
// in quiz.js).
// A later stroke of the same shape as the other shape: between the two, the
// order decides (TWIN_SHAPE_DIFFERENCE in src/quiz.js).
const isTwin = (median, shape) => shapeDifferenceFromStroke(toPoints(median), shape) < 0.05;

function takenForOtherShape(drawn, entry, strokeNum, shape) {
  const toShape = distanceFromStroke(drawn, shape);
  const likeShape = shapeDifferenceFromStroke(drawn, shape);
  return (
    fitsStroke(drawn, shape, LENIENCY) &&
    entry.medians.slice(strokeNum + 1).every((median) => {
      const toOther = distanceFromStroke(drawn, median);
      // A twin of the same shape doesn't count (TWIN_SHAPE_DIFFERENCE).
      if (isTwin(median, shape)) {
        return true;
      }
      return toOther > toShape && (toOther > 2 * toShape || shapeDifferenceFromStroke(drawn, median) > likeShape);
    })
  );
}

test('the dot under 人 in 食, the top of 房 and the 𠂉 of 藍 have a second shape', () => {
  const shapesOf = (char) => findAlternativeShapes(taiwanData.get(char), bigSetData(char), fitsAtLeniency);
  assert.deepEqual(Object.keys(shapesOf('食')), ['2']);
  assert.ok(Object.keys(shapesOf('房')).includes('0'));
  assert.ok(Object.keys(shapesOf('藍')).includes('12'));
  // Written alike in both sets, or with a different number of strokes.
  assert.equal(shapesOf('子'), null);
  assert.equal(shapesOf('為'), null);
  // 80 when measured (2026-10-30).
  assert.ok(charsWithOtherShapes.length >= 60, 'expected dozens of characters');
});

test('a stroke in its second shape is accepted, and no later stroke is taken for it', () => {
  let tried = 0;
  let accepted = 0;
  const misfires = [];
  for (const { char, entry, altShapes } of charsWithOtherShapes) {
    const random = makeRandom(char.codePointAt(0));
    for (const [key, shape] of Object.entries(altShapes)) {
      const strokeNum = Number(key);
      for (const variation of VARIATIONS) {
        tried += 1;
        if (takenForOtherShape(vary(toPoints(shape), variation, random), entry, strokeNum, shape)) {
          accepted += 1;
        }
        // A later stroke of the character written too early. One of the
        // same shape may pass for it: the order decides between them.
        for (let later = strokeNum + 1; later < entry.medians.length; later++) {
          if (isTwin(entry.medians[later], shape)) {
            continue;
          }
          const drawn = vary(toPoints(entry.medians[later]), variation, random);
          if (takenForOtherShape(drawn, entry, strokeNum, shape)) {
            misfires.push(`${char} ${later + 1} for ${strokeNum + 1}`);
          }
        }
      }
    }
  }
  console.log(`second shapes accepted: ${accepted} of ${tried}; misfires: ${misfires.length}`);
  // 670 of 686 when measured (2026-10-31); every one drawn exactly passes.
  assert.ok(accepted / tried > 0.95, `${accepted} of ${tried} accepted`);
  assert.deepEqual(misfires, []);
});

test('a dot of the second shape may be written steeply down', () => {
  // The dot under 人 in 食 and 飠 (the owner, 2026-11-04: 飽's refused), the
  // dots of 雨; not 房's ノ.
  const shapesOf = (char) => findAlternativeShapes(taiwanData.get(char), bigSetData(char), fitsAtLeniency);
  assert.equal(steepDotsOf(shapesOf('房')[0]).length, 0);
  // From level to straight down, written in the dot's place, it is taken
  // for the second shape or one of its steep ones.
  for (const char of ['食', '飽', '飯', '飲', '餓', '館', '餵']) {
    const stored = shapesOf(char)[2];
    const [start, end] = [stored[0], stored.at(-1)];
    const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
    for (let degrees = -10; degrees >= -90; degrees -= 5) {
      const angle = (degrees * Math.PI) / 180;
      const half = [35 * Math.cos(angle), 35 * Math.sin(angle)];
      const dot = toPoints([
        [middle[0] - half[0], middle[1] - half[1]],
        [middle[0] + half[0], middle[1] + half[1]],
      ]);
      const shapes = [stored, ...steepDotsOf(stored)];
      assert.ok(
        shapes.some((shape) => takenForOtherShape(dot, taiwanData.get(char), 2, shape)),
        `${char} ${degrees}°`,
      );
    }
  }
});

test('a steep dot is accepted, and no later stroke is taken for it', () => {
  let tried = 0;
  let accepted = 0;
  const misfires = [];
  for (const { char, entry, altShapes } of charsWithOtherShapes) {
    const random = makeRandom(char.codePointAt(0));
    for (const [key, shape] of Object.entries(altShapes)) {
      const strokeNum = Number(key);
      for (const steep of steepDotsOf(shape)) {
        for (const variation of VARIATIONS) {
          tried += 1;
          if (takenForOtherShape(vary(toPoints(steep), variation, random), entry, strokeNum, steep)) {
            accepted += 1;
          }
          for (let later = strokeNum + 1; later < entry.medians.length; later++) {
            if (isTwin(entry.medians[later], steep)) {
              continue;
            }
            const drawn = vary(toPoints(entry.medians[later]), variation, random);
            if (takenForOtherShape(drawn, entry, strokeNum, steep)) {
              misfires.push(`${char} ${later + 1} for ${strokeNum + 1}`);
            }
          }
        }
      }
    }
  }
  console.log(`steep dots accepted: ${accepted} of ${tried}; misfires: ${misfires.length}`);
  assert.ok(accepted / tried > 0.95, `${accepted} of ${tried} accepted`);
  assert.deepEqual(misfires, []);
});

// ---- Strokes of the same shape (areTwins, twinStrokeFor in quiz.js) ----

test('the strokes of 巛 and the two ノ of 癶 are twins, a short and a long level stroke not', () => {
  const taiwan = (char) => taiwanData.get(char).medians;
  // 經 in the big set: 巛 is strokes 8 to 10.
  const jing = bigSetData('經').medians;
  assert.ok(areTwins(jing[7], jing[8]) && areTwins(jing[8], jing[9]) && areTwins(jing[7], jing[9]));
  // 發 in the Taiwan set: strokes 3 and 4, each beginning with a dab.
  assert.ok(areTwins(taiwan('發')[2], taiwan('發')[3]));
  // 上: the short level stroke and the long one under it.
  assert.ok(!areTwins(taiwan('上')[1], taiwan('上')[2]));
  // 經: the level stroke over 巛 and its first stroke.
  assert.ok(!areTwins(jing[6], jing[7]));
});

test('the two bent strokes of a small 幺 count as twins, and nothing else does so', () => {
  // The owner's recordings, 2026-12-27 and 31: the two lower 幺 of 斷.
  const duan = taiwanData.get('斷').medians;
  for (const [first, second] of [[7, 8], [10, 11]]) {
    assert.ok(!areTwins(duan[first], duan[second]) && areBentTwins(duan[first], duan[second]));
  }
  // The dot after them is no such stroke, nor are 乚, ㇆ and ノ.
  assert.ok(!isBentBack(duan[9]) && !isBentBack(duan[13]));
  assert.ok(!taiwanData.get('方').medians.some(isBentBack));
});

// The app's rule (twinStrokeFor in quiz.js): it fits the expected stroke, a
// later twin lies less than twice as far, and every later stroke that is no
// twin lies further, and if less than twice as far, is less like it.
function takenForTwin(drawn, entry, strokeNum) {
  const expected = entry.medians[strokeNum];
  if (!fitsStroke(drawn, expected, LENIENCY)) {
    return false;
  }
  const toExpected = distanceFromStroke(drawn, expected);
  const likeExpected = shapeDifferenceFromStroke(drawn, expected);
  const toCome = entry.medians.slice(strokeNum + 1);
  const isTwin = (median) => areTwins(median, expected) || areBentTwins(median, expected);
  return (
    toCome.some((median) => isTwin(median) && distanceFromStroke(drawn, median) < 2 * toExpected) &&
    toCome.every((median) => {
      if (isTwin(median)) {
        return true;
      }
      // The dot of a small 幺 may lie nearer (BENT_UNLIKE in quiz.js).
      if (isBentBack(expected) && shapeDifferenceFromStroke(drawn, median) > likeExpected + 0.2) {
        return true;
      }
      const toOther = distanceFromStroke(drawn, median);
      return toOther > toExpected && (toOther > 2 * toExpected || shapeDifferenceFromStroke(drawn, median) > likeExpected);
    })
  );
}

test('a stroke placed toward its twin is accepted, and no later stroke of another shape is', () => {
  let tried = 0;
  let accepted = 0;
  const misfires = [];
  for (const [char, entry] of taiwanData) {
    const random = makeRandom(char.codePointAt(0));
    entry.medians.forEach((median, strokeNum) => {
      const twins = entry.medians.slice(strokeNum + 1).filter((later) => areTwins(later, median) || areBentTwins(later, median));
      if (twins.length === 0) {
        return;
      }
      // The expected stroke moved past halfway to a twin close by (their
      // middles under 250 apart, as in 巛), so it lies nearer the twin: the
      // owner's 巛 in 經 and 癶 in 發 (2026-11-06).
      const points = toPoints(median);
      const middle = (line) => line[Math.floor(line.length / 2)];
      for (const twin of twins.map(toPoints)) {
        const [from, to] = [middle(points), middle(twin)];
        if (Math.hypot(to.x - from.x, to.y - from.y) >= 250) {
          continue;
        }
        const towards = { scale: 1, dx: (to.x - from.x) * 0.6, dy: (to.y - from.y) * 0.6, jitter: 10 };
        tried += 1;
        if (takenForTwin(vary(points, towards, random), entry, strokeNum)) {
          accepted += 1;
        }
      }
      // A later stroke that is no twin, written here too early.
      for (const variation of VARIATIONS) {
        for (let later = strokeNum + 1; later < entry.medians.length; later++) {
          if (areTwins(entry.medians[later], median) || areBentTwins(entry.medians[later], median)) {
            continue;
          }
          const drawn = vary(toPoints(entry.medians[later]), variation, random);
          if (takenForTwin(drawn, entry, strokeNum)) {
            misfires.push(`${char} ${later + 1} for ${strokeNum + 1}`);
          }
        }
      }
    });
  }
  console.log(`placed toward a twin, accepted: ${accepted} of ${tried}; misfires: ${misfires.length}`);
  // 1,730 of 2,204 when measured (2026-11-06). The rest lie as near a later
  // stroke of another shape (交's dot moved toward its level stroke passes the
  // ノ between): then the stroke is refused, as it may be that one.
  assert.ok(accepted / tried > 0.75, `${accepted} of ${tried} accepted`);
  assert.deepEqual(misfires, []);
});

// ---- A second form of the whole character (findSecondForm) ----

test('充, 流 and 育 have the big set\'s form as a second form, from where the two part', () => {
  const formOf = (char) => findSecondForm(taiwanData.get(char), bigSetData(char));
  // The dot on top on its own: a stroke more.
  assert.deepEqual([formOf('充').medians.length, formOf('充').from], [6, 0]);
  // 氵 first, the same in both.
  assert.deepEqual([formOf('流').medians.length, formOf('流').from], [10, 3]);
  assert.deepEqual([formOf('育').medians.length, formOf('育').from], [8, 0]);
  // Not for other characters with another count (為, 這), nor one alike.
  assert.equal(formOf('為'), null);
  assert.equal(formOf('這'), null);
  assert.equal(formOf('學'), null);
});
