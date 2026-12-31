// Handwriting shortcuts: two neighboring strokes written as a single stroke,
// e.g. the ㇇ and 亅 of 子 joined, so 子 takes 2 strokes instead of 3.
//
// Hanzi Writer only grades one drawn stroke against one textbook stroke, so it
// cannot recognize these. This file adds the missing check: "does this drawn
// stroke look like textbook strokes N and N+1 written in one go?". The textbook
// form keeps working as before, because Hanzi Writer still grades that.
//
// Which pairs may be joined is worked out from the stroke data itself, so it
// applies to every character with no lists to maintain: two strokes are
// joinable when the first ends where the second begins, the second is long
// enough to matter, and joining them gives a visibly different shape.
//
// Only pairs are handled, and one shortcut that changes the order: 艹 in 3
// strokes (see "艹 in three strokes" below). At the end, the big set's 艹 and
// 忄 are put in the Taiwan order for traditional writing, and 方 gets its
// ノ before its ㇆ as a second order in both scripts. Three or more
// strokes in one go, and other shortcuts that change the order of strokes
// or drop some, are not.
//
// This file has no connection to the page or to Hanzi Writer, so it can be
// tested on its own (see tests/shortcuts.test.js).
//
// All coordinates here are in the character data's own units, a grid 1024
// wide (see charData.js).

import {
  SAMPLE_COUNT,
  toPoints,
  distance,
  lineLength,
  resample,
  averageDistance,
  shapeOf,
} from './lines.js';

// ---- Which pairs are joinable ----

// The first stroke must end within this distance of the start of the second.
const MAX_GAP = 80;

// A stroke often begins with a small lead-in before the point where the
// previous stroke would run into it. Nobody draws that part when joining, so
// it is left out of the joined shape. If more than this would be left out, the
// second stroke really starts somewhere else and the pair is not joinable.
const MAX_LEAD_IN = 80;

// The first stroke, and what is left of the second after the meeting point,
// must each be at least this long. Joining a stroke to a dot or a tick changes
// its shape so little that "joined" could not be told apart from "just the
// longer of the two", and a forgotten dot would pass unnoticed. 145, not
// 150 (the owner, 2026-11-01): the short ノ of 亟 in the Taiwan 極 is 149,
// and is written joined to the ㇆ after it, as the big set has it. This
// made 4 more pairs of the Taiwan set joinable (受 節 顧 besides), 43 of the
// big set's 1,873, with still no misfires in tests/shortcuts.test.js.
const MIN_PART_LENGTH = 145;
// But two parts of much the same length (the shorter at least
// SIMILAR_PARTS_SHARE of the longer) may each be as short as this: neither is
// a dot beside a long stroke. For a small component, such as the 辶 of 隨,
// whose top is two parts of about 125 (the owner, 2026-10-24). Allowing this
// made 23 more pairs of the Taiwan set joinable (of 166), among them the
// 辶 of 遠 and 還, the two dots of 衤 in 衫 and 裡, and those of 雨.
const SHORT_PART_LENGTH = 115;
const SIMILAR_PARTS_SHARE = 0.5;

// Joining must change the shape noticeably compared with either stroke on its
// own (see shapeOf in lines.js; the number is an average distance between two
// shapes of length 1). Two strokes that continue in a straight line, like the
// two halves of the horizontal in a Taiwan-style 艹, look the same joined as
// one of them does alone, so they cannot be told apart and are left out.
const MIN_SHAPE_DIFFERENCE = 0.08;

// ---- Whether a drawn stroke is the joined pair ----

// How far a drawn stroke may be from the joined reference and still count.
// Both are multiplied by the leniency setting passed in from quiz.js.
const END_TOLERANCE = 200; // how far off the start and end points may be
const AVERAGE_TOLERANCE = 130; // how far off the stroke may be on average

// The drawn stroke's length must be within these fractions of the reference's.
const MIN_LENGTH_RATIO = 0.6;
// (Up to 2 since 2026-12-27: the owner writes the top of 辶 with a long tail,
// 1.8 to 1.96 times the textbook's.)
const MAX_LENGTH_RATIO = 2;

// How much nearer a joined stroke may begin to where the second stroke takes
// over than to where the first one begins (times the frame's scale). In a
// small pair, such as the top of 辶 or the 子 of 熟, the two places are so close
// that a stroke begun a little low or to the side is nearer the second (the
// owner's recording, 2026-12-27: up to 63 units nearer, at full size). The 廴
// of 建 is begun lower still, beside the 聿 (their recording, 2026-12-31: up to
// 212 nearer, refused in 8 of 10 writings). What tells a second stroke alone
// is its shape, above: measured as before, this lets no more of them pass.
const START_SLACK = 220;

// The drawn stroke's shape must be this many times closer to the joined pair
// than to either of the two strokes alone. Above 1 means "clearly closer", so a doubtful
// stroke is not treated as joined.
const SHAPE_MARGIN = 1.3;

// Describes how textbook strokes `strokeNum` and `strokeNum + 1` fit together.
// Returns null if there is no following stroke; otherwise:
//   first:  the middle line of the first stroke, as { x, y } points
//   rest:   the middle line of the second stroke from the point where the two
//           meet. A stroke often begins with a small lead-in that nobody draws
//           when joining; that part is left out.
//   gap:    how far apart the two are at the meeting point
//   leadIn: the length of the part of the second stroke that was left out
function describePair(charData, strokeNum) {
  if (strokeNum + 1 >= charData.medians.length) {
    return null;
  }
  const first = toPoints(charData.medians[strokeNum]);
  const second = toPoints(charData.medians[strokeNum + 1]);
  const endOfFirst = first[first.length - 1];

  // The meeting point is looked for only near the start of the second stroke
  // (its first third). Passing close by later on doesn't make them joinable.
  const searchUpTo = Math.max(1, Math.floor(second.length / 3));
  let nearest = 0;
  for (let i = 1; i < searchUpTo; i++) {
    if (distance(second[i], endOfFirst) < distance(second[nearest], endOfFirst)) {
      nearest = i;
    }
  }
  return {
    first,
    rest: second.slice(nearest),
    gap: distance(second[nearest], endOfFirst),
    leadIn: lineLength(second.slice(0, nearest + 1)),
  };
}

// True if textbook strokes `strokeNum` and `strokeNum + 1` (counting from 0)
// may be written as one stroke.
//
// `scale`: how big `charData` is drawn compared with the stroke data as it
// comes (the frame's scale in quiz.js, frame.js). Whether two strokes may be
// joined belongs to the character, not to how big it is written, so the
// distances above are scaled with it. Until 2026-10-24 they were not, and
// the top of 辶 in 這 written at two thirds of the size could not be joined
// (the owner's recording of their raw input).
export function isJoinable(charData, strokeNum, scale = 1) {
  const pair = describePair(charData, strokeNum);
  if (pair === null || pair.gap > MAX_GAP * scale || pair.leadIn > MAX_LEAD_IN * scale) {
    return false;
  }
  const shorter = Math.min(lineLength(pair.first), lineLength(pair.rest));
  const longer = Math.max(lineLength(pair.first), lineLength(pair.rest));
  const longEnough =
    shorter >= MIN_PART_LENGTH * scale ||
    (shorter >= SHORT_PART_LENGTH * scale && shorter >= SIMILAR_PARTS_SHARE * longer);
  if (!longEnough) {
    return false;
  }
  const joinedShape = shapeOf(resample([...pair.first, ...pair.rest]));
  return (
    averageDistance(joinedShape, shapeOf(resample(pair.first))) >= MIN_SHAPE_DIFFERENCE &&
    averageDistance(joinedShape, shapeOf(resample(pair.rest))) >= MIN_SHAPE_DIFFERENCE
  );
}

// True if `drawnPoints` (a list of { x, y }) looks like textbook strokes
// `strokeNum` and `strokeNum + 1` written as one stroke, and that pair is
// joinable. `charData` is the character's stroke data, drawn at `scale` (see
// isJoinable).
export function isShortcutStroke(charData, strokeNum, drawnPoints, leniency, scale = 1) {
  if (drawnPoints.length < 2 || !isJoinable(charData, strokeNum, scale)) {
    return false;
  }
  const { first, rest } = describePair(charData, strokeNum);
  const reference = [...first, ...rest];

  const drawnLength = lineLength(drawnPoints);
  const lengthRatio = drawnLength / lineLength(reference);
  if (lengthRatio < MIN_LENGTH_RATIO || lengthRatio > MAX_LENGTH_RATIO) {
    return false;
  }

  const drawn = resample(drawnPoints);
  const target = resample(reference);

  // Is the shape more like the joined pair, or like one of the two strokes
  // alone? This is what stops a single stroke from being taken as the joined
  // pair, which would make the app skip a stroke that was never written. It
  // compares shapes only, ignoring size, because a first stroke drawn too big
  // reaches about as far as the joined pair would.
  const drawnShape = shapeOf(drawn);
  const likeJoined = averageDistance(drawnShape, shapeOf(target));
  const likeFirstAlone = averageDistance(drawnShape, shapeOf(resample(first)));
  const likeSecondAlone = averageDistance(drawnShape, shapeOf(resample(rest)));
  if (likeJoined * SHAPE_MARGIN >= Math.min(likeFirstAlone, likeSecondAlone)) {
    return false;
  }

  // A joined stroke begins where the first stroke begins. One that begins
  // clearly nearer to where the second stroke takes over is the second
  // stroke alone.
  if (distance(drawn[0], first[0]) >= distance(drawn[0], rest[0]) + START_SLACK * scale) {
    return false;
  }

  // Is it also in the right place and about the right size?
  const endTolerance = END_TOLERANCE * leniency;
  const last = SAMPLE_COUNT - 1;
  if (distance(drawn[0], target[0]) > endTolerance) return false;
  if (distance(drawn[last], target[last]) > endTolerance) return false;

  return averageDistance(drawn, target) <= AVERAGE_TOLERANCE * leniency;
}

// The middle line of a joined pair, as it would be drawn in one go. Used by
// the tests to produce a joined stroke to try.
export function joinedLine(charData, strokeNum) {
  const { first, rest } = describePair(charData, strokeNum);
  return [...first, ...rest];
}

// ---- 艹 in three strokes ----
//
// The Taiwan standard writes 艹 in four strokes, as two 十: 丨 一 一 丨 (left
// upright, left half of the level stroke, right half, right upright). Most
// fonts, and the mainland, show it in three: one level stroke across, then the
// two uprights (the owner, 2026-10-30, writes it so). That is a join of the
// two halves plus a change of order, so quiz.js handles it apart from the
// pairs above: a level stroke written where the left upright or the left
// half is expected, that fits both halves joined, counts for both, and the
// uprights are expected after it.
//
// 艹 is found in the stroke data by its shape: four strokes in a row, an
// upright crossing a level stroke, then a level stroke going on from it and
// crossed by an upright, with nothing above them, or with a 丨 running down
// between the halves (垂). Found so in 27 of the Taiwan set's characters
// (花 茶 草 藍 萬 懂 貓 觀 郵 睡…), and nowhere else. Strokes above don't
// matter either where the level strokes reach well past both uprights, as in
// the 艹 under the 宀 of 寬 (the owner, 2026-12-25); in 興 and 飆, whose
// middles are no 艹, they begin or end at the uprights.

// Directions, in degrees, with y going up (charData.js): level is within
// this much of straight across; upright between these, going down (the left
// upright of 艹 leans, at about -65°, the right one at about -97°).
const LEVEL_WITHIN = 15;
const UPRIGHT_DIRECTIONS = [-105, -55];
// The right half may begin this far from where the left half ends (85 to
// 115 in the Taiwan set).
const MAX_HALVES_GAP = 150;
// An upright must reach this far above and below its level stroke.
const MIN_CROSSING = 30;
// An upright may stand this far past its level stroke's end rather than
// across it: the right upright of 觀, 警 and 護 is just left of the right
// half (about 40 units).
const UPRIGHT_PAST_END = 60;
// No other stroke reaches above the level strokes between their ends, less
// this much at each side (豸 of 貓 comes close on the left).
const SIDE_MARGIN = 40;

const angleOf = (median) => {
  const [start, end] = [median[0], median[median.length - 1]];
  return (Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI;
};
const isLevel = (median) => Math.abs(angleOf(median)) < LEVEL_WITHIN;
const isUpright = (median) => angleOf(median) > UPRIGHT_DIRECTIONS[0] && angleOf(median) < UPRIGHT_DIRECTIONS[1];
const heightOf = (median) => (median[0][1] + median[median.length - 1][1]) / 2;
const crosses = (upright, level) => {
  const middleX = (upright[0][0] + upright[upright.length - 1][0]) / 2;
  const [left, right] = [level[0][0], level[level.length - 1][0]].sort((a, b) => a - b);
  return (
    middleX > left - UPRIGHT_PAST_END &&
    middleX < right + UPRIGHT_PAST_END &&
    upright[0][1] > heightOf(level) + MIN_CROSSING &&
    upright[upright.length - 1][1] < heightOf(level) - MIN_CROSSING
  );
};

// The 十 十 of 垂 (郵, 睡, the lower part of 華) has a long 丨 running down
// between the two halves, and strokes above it; the owner writes its level
// stroke in one go too (2026-11-02). So strokes above don't matter where a
// 丨 crosses the level stroke between the halves, between the uprights.
const runsDownBetween = (median, leftUpright, rightUpright, level) => {
  const middleX = (median[0][0] + median[median.length - 1][0]) / 2;
  const [left, right] = [leftUpright, rightUpright].map((upright) => (upright[0][0] + upright[upright.length - 1][0]) / 2);
  return (
    isUpright(median) &&
    middleX > left &&
    middleX < right &&
    median[0][1] > level + MIN_CROSSING &&
    median[median.length - 1][1] < level - MIN_CROSSING
  );
};

// The stroke numbers at which a four-stroke 艹 begins in `charData` (its
// left upright), in the data's own order: [] for most characters.
export function grassTopsOf(charData) {
  const { medians } = charData;
  const found = [];
  for (let at = 0; at + 3 < medians.length; at++) {
    const [leftUpright, leftHalf, rightHalf, rightUpright] = medians.slice(at, at + 4);
    if (!isUpright(leftUpright) || !isLevel(leftHalf) || !isLevel(rightHalf) || !isUpright(rightUpright)) {
      continue;
    }
    const endOfLeft = leftHalf[leftHalf.length - 1];
    const gap = Math.hypot(rightHalf[0][0] - endOfLeft[0], rightHalf[0][1] - endOfLeft[1]);
    if (gap > MAX_HALVES_GAP || rightHalf[0][0] <= leftHalf[0][0]) {
      continue;
    }
    if (!crosses(leftUpright, leftHalf) || !crosses(rightUpright, rightHalf)) {
      continue;
    }
    const left = leftHalf[0][0] + SIDE_MARGIN;
    const right = rightHalf[rightHalf.length - 1][0] - SIDE_MARGIN;
    const level = Math.min(heightOf(leftHalf), heightOf(rightHalf));
    const onTop = medians.every(
      (median, strokeNum) =>
        (strokeNum >= at && strokeNum < at + 4) || median.every(([x, y]) => x < left || x > right || y < level),
    );
    const cutDownTheMiddle = medians.some(
      (median, strokeNum) =>
        (strokeNum < at || strokeNum >= at + 4) && runsDownBetween(median, leftUpright, rightUpright, level),
    );
    const middleX = (median) => (median[0][0] + median[median.length - 1][0]) / 2;
    const reachesPastUprights =
      leftHalf[0][0] < middleX(leftUpright) - MIN_CROSSING &&
      rightHalf[rightHalf.length - 1][0] > middleX(rightUpright) + MIN_CROSSING;
    if (onTop || cutDownTheMiddle || reachesPastUprights) {
      found.push(at);
    }
  }
  return found;
}

// ---- 艹 as 十 十, each 十 in turn ----
//
// The big set writes the four-stroke 艹 of its traditional characters (薦,
// 夢, 舊, 蓋, 蘭, and under other strokes 寬, 勵, 髖…; 120 not in the Taiwan set) as one 十 after the
// other: 丨 一 丨 一. Nobody writes it so (the owner, 2026-11-04, could not
// write 薦's 艹 at all), and in that order the three-stroke 艹 isn't found.
// So when writing traditional, charData.js puts it in the Taiwan order,
// 丨 一 一 丨 (inTaiwanOrder), and keeps the data's own order as the
// second accepted one (altOrder).
//
// Found as a 艹 (grassTopsOf) once the last two are swapped, whose left
// level stroke begins well left of its upright: in 叟 (嫂, 艘) and 臿 (插),
// the level strokes of the top begin at their uprights.

// The stroke numbers at which such a 艹 begins in `charData`: [] for most.
export function crossByCrossGrassOf(charData) {
  const { medians } = charData;
  const found = [];
  for (let at = 0; at + 3 < medians.length; at++) {
    const swapped = [...medians];
    [swapped[at + 2], swapped[at + 3]] = [medians[at + 3], medians[at + 2]];
    if (!grassTopsOf({ medians: swapped }).includes(at)) {
      continue;
    }
    const [leftUpright, leftHalf] = [medians[at], medians[at + 1]];
    const uprightX = (leftUpright[0][0] + leftUpright[leftUpright.length - 1][0]) / 2;
    if (leftHalf[0][0] < uprightX - MIN_CROSSING) {
      found.push(at);
    }
  }
  return found;
}

// ---- 忄 as 丶 丨 丶 ----
//
// Taiwan writes 忄 left dot, upright, right dot; the mainland writes both
// dots first. The Taiwan set has both orders for its characters (快, 情),
// but the big set has only the mainland one, so 愉 refused the Taiwan
// order (the owner, 2026-11-06). When writing traditional, charData.js adds
// the Taiwan order as altOrder. Unlike 艹, the data's own order stays the
// first: the strokes are then told apart by the long upright, not by a dot
// (handed to Hanzi Writer the other way round, a right dot written small was
// refused in the mainland order now and then, in 憶 and 懶, as fitsStroke
// judges the shape of a stroke that small more strictly than Hanzi Writer).
//
// Found as the first three strokes only: two short strokes going down, one
// ending left of a tall upright, one starting right of it and going right,
// both beside it: 167 characters of the big set, 157 of them not in the
// Taiwan set (愉 悅 惱 懶 憶…). Further in, the same test finds a few shapes
// that are no 忄 (in 赧 and 椭).

// How short each dot must be, as a share of the upright's height.
const HEART_DOT_SHARE = 0.3;
// How tall the upright must be at least.
const HEART_MIN_UPRIGHT = 400;

// True if `charData` begins with a 忄 written 丶 丶 丨.
export function startsWithMainlandHeart(charData) {
  if (charData.medians.length < 3) {
    return false;
  }
  const [left, right, upright] = charData.medians;
  const first = (median) => ({ x: median[0][0], y: median[0][1] });
  const last = (median) => ({ x: median[median.length - 1][0], y: median[median.length - 1][1] });
  const height = first(upright).y - last(upright).y;
  const uprightX = (first(upright).x + last(upright).x) / 2;
  const isUpright = height >= HEART_MIN_UPRIGHT && height > 3 * Math.abs(first(upright).x - last(upright).x);
  // Short, going down, its middle within the upright's height.
  const isDot = (median) => {
    const middleY = (first(median).y + last(median).y) / 2;
    return (
      distance(first(median), last(median)) < HEART_DOT_SHARE * height &&
      last(median).y < first(median).y &&
      middleY < first(upright).y &&
      middleY > last(upright).y
    );
  };
  return (
    isUpright &&
    isDot(left) &&
    isDot(right) &&
    last(left).x < uprightX &&
    first(right).x > uprightX &&
    last(right).x > first(right).x
  );
}

// ---- Handing the big set's characters over in the Taiwan order ----

// A copy of `charData` with each 艹 written 丨 一 丨 一 in the Taiwan order,
// 丨 一 一 丨, and a second accepted order (`altOrder`): the data's own for
// the 艹, the Taiwan 丶 丨 丶 for a 忄 written 丶 丶 丨. `charData` itself if
// it has neither. A 忄 alone is marked `altOrderIsTaiwan`, so a review says
// which order was used the right way round (in 懞, with both, the second
// order is a mix of the two).
export function inTaiwanOrder(charData) {
  const tops = crossByCrossGrassOf(charData);
  const heart = startsWithMainlandHeart(charData);
  if (tops.length === 0 && !heart) {
    return charData;
  }
  // order[newNumber] = the data's stroke number. Swapping two strokes is
  // undone by the same swap, so `order` is also the data's own order in the
  // new numbers.
  const order = charData.strokes.map((stroke, index) => index);
  for (const top of tops) {
    [order[top + 2], order[top + 3]] = [order[top + 3], order[top + 2]];
  }
  const altOrder = [...order];
  if (heart) {
    [altOrder[1], altOrder[2]] = [altOrder[2], altOrder[1]];
  }
  return {
    ...charData,
    strokes: order.map((strokeNum) => charData.strokes[strokeNum]),
    medians: order.map((strokeNum) => charData.medians[strokeNum]),
    ...(charData.radStrokes && { radStrokes: charData.radStrokes.map((strokeNum) => order.indexOf(strokeNum)) }),
    altOrder,
    ...(heart && tops.length === 0 && { altOrderIsTaiwan: true }),
  };
}

// ---- 方 with its ノ before its ㇆ ----
//
// Both sets write 方 丶 一 ㇆ ノ. Many native writers put the ノ before the ㇆
// (the owner, 2026-11-09, asked one who does), so that order is accepted
// too, wherever 方 stands (放, 房, 旁, 訪, 旅, 族, 遊…), in both scripts:
// charData.js adds it as altOrder (withFangInEitherOrder).
//
// Found by shape, as four strokes in a row: a short dot above a level
// stroke, then a ㇆ and a ノ both hanging from the level stroke, the ㇆ going
// right and turning down, the ノ going down and to the left of the ㇆. In
// the Taiwan set 13 characters, in the big set 88: every one Make Me a
// Hanzi lists with a 方 in it, and 贅, 聱 and 鏊, whose 敖 is written with
// a 方 in that set (tests/shortcuts.test.js).

// The dot is at most this share of the level stroke's length.
const FANG_DOT_SHARE = 0.75;
// The ㇆ goes right at least this share of the level stroke's length, then
// down at least FANG_TURN_DROP of it.
const FANG_TURN_RIGHT = 0.15;
const FANG_TURN_DROP = 0.25;
// The ノ ends at least this share of the level stroke's length left of
// where the ㇆ begins, and that much and more below where it begins itself.
const FANG_SWEEP_LEFT = 0.2;
const FANG_SWEEP_DROP = 0.3;

// The stroke numbers at which a 方 written 丶 一 ㇆ ノ begins: [] for most.
export function fangsOf(charData) {
  const { medians } = charData;
  const first = (median) => ({ x: median[0][0], y: median[0][1] });
  const last = (median) => ({ x: median[median.length - 1][0], y: median[median.length - 1][1] });
  const found = [];
  for (let at = 0; at + 3 < medians.length; at++) {
    const [dot, level, turn, sweep] = medians.slice(at, at + 4);
    const length = last(level).x - first(level).x;
    if (length <= 0 || !isLevel(level)) {
      continue;
    }
    const levelY = heightOf(level);
    const over = (x) => x > first(level).x && x < last(level).x;
    // The dot: short, going down, over the level stroke.
    const isDot =
      distance(first(dot), last(dot)) < FANG_DOT_SHARE * length &&
      last(dot).y < first(dot).y &&
      (first(dot).y + last(dot).y) / 2 > levelY &&
      over((first(dot).x + last(dot).x) / 2);
    // The ㇆: from under the level stroke, right as far as its corner, then down.
    const corner = turn.reduce((best, point) => (point[0] > best[0] ? point : best));
    const lowest = Math.min(...turn.map((point) => point[1]));
    const isTurn =
      first(turn).y < levelY &&
      over(first(turn).x) &&
      corner[0] - first(turn).x > FANG_TURN_RIGHT * length &&
      corner[1] - lowest > FANG_TURN_DROP * length;
    // The ノ: from under the level stroke, down to the left of the ㇆.
    const isSweep =
      first(sweep).y < levelY &&
      over(first(sweep).x) &&
      last(sweep).x < first(turn).x - FANG_SWEEP_LEFT * length &&
      last(sweep).y < first(sweep).y - FANG_SWEEP_DROP * length;
    if (isDot && isTurn && isSweep) {
      found.push(at);
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) also has
// the ノ of each 方 before its ㇆; `charData` itself if it has no 方. With no
// second order before, the 方 is all that differs, which is marked
// `altOrderIsFang`, so a review says 'other' for the order used, not
// 'mainland'. With one (the 忄 of 愣 in traditional), the 方 joins it: the
// two orders part in separate places, and each place may be written either
// way (quiz.js, "Two accepted stroke orders"); the order a review notes is
// then the 忄's or the 艹's.
export function withFangInEitherOrder(charData) {
  const fangs = fangsOf(charData);
  if (fangs.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const at of fangs) {
    const turnAt = altOrder.indexOf(at + 2);
    // Only where the second order has the ㇆ and the ノ next to each other.
    if (altOrder[turnAt + 1] === at + 3) {
      [altOrder[turnAt], altOrder[turnAt + 1]] = [at + 3, at + 2];
    }
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- 垂 with its 丨 after the levels ----
//
// Both sets write 垂 (睡, 郵, 錘, the lower part of 華) with its long 丨
// before the strokes that cross it. Many write it last but one instead: ノ,
// 一, the middle level stroke, the two short strokes, the next level
// stroke, then the 丨, then the bottom level stroke (the owner, 2026-11-10,
// in 睡). charData.js adds that as a second order (withChuiUprightLast).
// The Taiwan set cuts the middle level stroke in two halves (nine strokes
// in all, the 丨 third); written across both, it is the 艹-in-three-strokes
// join of quiz.js. The big set has it whole (eight strokes).
//
// Found by shape, as a run of strokes: a ノ, a level stroke, a long 丨, then
// the strokes described in `chuiOf`.

// The 丨 is at least this long.
const CHUI_MIN_UPRIGHT = 400;

const startOf = (median) => ({ x: median[0][0], y: median[0][1] });
const endOf = (median) => ({ x: median[median.length - 1][0], y: median[median.length - 1][1] });
const isFallingLeft = (median) => endOf(median).x < startOf(median).x - 60 && endOf(median).y < startOf(median).y - 60;
const goesDown = (median) => endOf(median).y < startOf(median).y - 100;

// Where each 垂 begins (its ノ), as { at, whole }: `whole` if the middle
// level stroke is one stroke (the big set) rather than two halves. [] for
// most characters. After the 丨 come the middle level stroke, a short stroke
// down to the left of the 丨 and one down to the right, a level stroke and
// the bottom level stroke, the last two across the 丨 (the Taiwan set has the
// left short stroke before the halves, the right one after them).
export function chuiOf(charData) {
  const { medians } = charData;
  const found = [];
  for (let at = 0; at < medians.length; at++) {
    for (const whole of [true, false]) {
      const count = whole ? 8 : 9;
      if (at + count > medians.length) {
        continue;
      }
      const [slant, top, upright, ...rest] = medians.slice(at, at + count);
      const parts = whole
        ? { leftShort: rest[1], rightShort: rest[2], level: rest[3], bottom: rest[4], middles: [rest[0]] }
        : { leftShort: rest[0], rightShort: rest[3], level: rest[4], bottom: rest[5], middles: [rest[1], rest[2]] };
      if (!isFallingLeft(slant) || !isLevel(top)) {
        continue;
      }
      const x = (startOf(upright).x + endOf(upright).x) / 2;
      const height = startOf(upright).y - endOf(upright).y;
      // The 丨 begins under the top level stroke and runs through the rest.
      if (height < CHUI_MIN_UPRIGHT || !isUpright(upright) || startOf(upright).y < heightOf(top) - 100) {
        continue;
      }
      const across = (median) =>
        isLevel(median) && Math.min(startOf(median).x, endOf(median).x) < x - 100 && Math.max(startOf(median).x, endOf(median).x) > x + 100;
      const ok =
        goesDown(parts.leftShort) &&
        goesDown(parts.rightShort) &&
        endOf(parts.leftShort).x < x &&
        startOf(parts.rightShort).x > x &&
        across(parts.level) &&
        across(parts.bottom) &&
        heightOf(parts.bottom) < heightOf(parts.level) &&
        (whole
          ? across(parts.middles[0])
          : parts.middles.every(isLevel) && startOf(parts.middles[0]).x < x && endOf(parts.middles[1]).x > x);
      if (ok) {
        found.push({ at, whole });
      }
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) has each
// 垂's 丨 after the level stroke that follows the short strokes; `charData`
// itself if it has no 垂. Joins a second order already there as the 方 does,
// and is marked `altOrderIsFang` (a review says 'other') when there was none.
export function withChuiUprightLast(charData) {
  const chuis = chuiOf(charData);
  if (chuis.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const { at, whole } of chuis) {
    // Offsets from `at`: the data's order from the 丨 on, and the order wanted.
    const data = whole ? [2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8];
    const wanted = whole ? [3, 4, 5, 6, 2, 7] : [4, 5, 3, 6, 7, 2, 8];
    const from = altOrder.indexOf(at + 2);
    // Only where the order has these strokes as the data does.
    if (from === -1 || !data.every((offset, index) => altOrder[from + index] === at + offset)) {
      continue;
    }
    altOrder.splice(from, data.length, ...wanted.map((offset) => at + offset));
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- 必 with all its dots before the long ノ ----
//
// The big set writes 必 (密, 秘, 泌, 蜜…) 丶 ㇃ 丶 ノ 丶, the long ノ before
// the dot at the right. The Taiwan set writes the dots first and the ノ last,
// which the owner (2026-11-14, in 密) writes too; but 密 and the rest come
// from the big set, which has only the first. charData.js adds the order with
// the last dot before the ノ (withBiDotsFirst).
//
// Found by shape, as five strokes in a row: a dot falling left, the ㇃ going
// right and down, a dot, a long ノ, and a short dot right of where the ノ
// begins, going down.

const BI_MIN_SWEEP = 450;
const BI_MAX_DOT = 260;

// The stroke numbers at which a 必 written with the ノ before the last dot
// begins: [] for most.
export function bisOf(charData) {
  const { medians } = charData;
  const isDot = (median) => distance(startOf(median), endOf(median)) < BI_MAX_DOT && endOf(median).y < startOf(median).y - 40;
  const found = [];
  for (let at = 0; at + 4 < medians.length; at++) {
    const [left, hook, middle, sweep, right] = medians.slice(at, at + 5);
    if (
      isDot(left) &&
      endOf(left).x < startOf(left).x - 20 &&
      endOf(hook).x > startOf(hook).x + 250 &&
      isDot(middle) &&
      isFallingLeft(sweep) &&
      distance(startOf(sweep), endOf(sweep)) > BI_MIN_SWEEP &&
      startOf(sweep).x > endOf(middle).x &&
      isDot(right) &&
      startOf(right).x > startOf(sweep).x + 50
    ) {
      found.push(at);
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) has the last
// dot of each 必 before the ノ; `charData` itself if it has none. Joins a
// second order already there as the 方 does, and is marked `altOrderIsFang`
// (a review says 'other') when there was none.
export function withBiDotsFirst(charData) {
  const bis = bisOf(charData);
  if (bis.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const at of bis) {
    const sweepAt = altOrder.indexOf(at + 3);
    // Only where the order has the ノ and the dot next to each other.
    if (altOrder[sweepAt + 1] === at + 4) {
      [altOrder[sweepAt], altOrder[sweepAt + 1]] = [at + 4, at + 3];
    }
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- 來 with its 丨 right after the 一 ----
//
// Both sets write 來 (萊, 睞, 淶…) 一, the two 人 (a ノ and a dot each), the
// long 丨, then the ノ and ㇏ of 木. The owner (2026-11-14, in 來) writes the 丨
// right after the 一; charData.js adds that as a second order (withLaiUprightFirst).
// No source found says it is common; the owner asked for it all the same.
//
// Found by shape, as eight strokes in a row: a level stroke, a ノ and a dot
// left of a long 丨, a ノ and a dot right of it, the 丨, a ノ and a ㇏.

const LAI_MIN_UPRIGHT = 500;

// The stroke numbers at which such a 來 begins: [] for most.
export function laisOf(charData) {
  const { medians } = charData;
  const isDot = (median) => endOf(median).x > startOf(median).x && endOf(median).y < startOf(median).y;
  const found = [];
  for (let at = 0; at + 7 < medians.length; at++) {
    const [level, leftSweep, leftDot, rightSweep, rightDot, upright, sweep, press] = medians.slice(at, at + 8);
    const x = (startOf(upright).x + endOf(upright).x) / 2;
    if (
      isLevel(level) &&
      isUpright(upright) &&
      startOf(upright).y - endOf(upright).y > LAI_MIN_UPRIGHT &&
      isFallingLeft(leftSweep) &&
      isDot(leftDot) &&
      endOf(leftDot).x < x &&
      isFallingLeft(rightSweep) &&
      startOf(rightSweep).x > x &&
      isDot(rightDot) &&
      isFallingLeft(sweep) &&
      isDot(press) &&
      endOf(press).x > x
    ) {
      found.push(at);
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) has each
// 來's 丨 right after its 一; `charData` itself if it has none. Joins a second
// order already there as the 方 does, and is marked `altOrderIsFang` (a
// review says 'other') when there was none.
export function withLaiUprightFirst(charData) {
  const lais = laisOf(charData);
  if (lais.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const at of lais) {
    const from = altOrder.indexOf(at + 1);
    // Only where the order has the strokes as the data does.
    if (from !== -1 && [1, 2, 3, 4, 5].every((offset, index) => altOrder[from + index] === at + offset)) {
      altOrder.splice(from, 5, at + 5, at + 1, at + 2, at + 3, at + 4);
    }
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- 冉 with its 丨 before its short 一 ----
//
// Both sets write the 冉 of 冉, 苒, 髯, 聃, 蚺 and the 冓 of 媾, 篝, 耩, 鞲, 觏
// (and in traditional 構, 溝, 講, 購, 遘, 稱) 丨, ㇆, the short 一 inside, the 丨
// through it, the long 一 below. The mainland standard writes the 丨 before the
// short 一, as the table of it by zispace/data-strokes (GF 0023-2020) lists for
// 冉 苒 髯 聃 蚺 媾 篝 耩 鞲 觏 遘 and 再 (not checked in the ministry's own
// document). 構 溝 講 購 稱 爯 冓 are not in that table: they have the same shape,
// and are covered because the owner (2026-11-16, from the audit of the stroke
// orders) said everything with a 冉 is real, not because a source was checked.
// The Taiwan set's 再 has the order as its second one already. charData.js adds
// the order as a second one (withRanUprightFirst).
//
// Found by shape, as five strokes in a row: a 丨; a ㇆ from its top going right
// and down; a short 一 inside it; a 丨 through that, rising above the ㇆; and a
// long 一 under all of it, from the 丨's side on. Every distance is measured
// against the first 丨's length, so a 冓 beside another part (narrower) is found
// as well as a whole 冉.

// The first 丨 is at least this long (the data's units; the box is 1024).
const RAN_MIN_UPRIGHT = 250;

// The stroke numbers at which such a 冉 begins: [] for most.
export function ransOf(charData) {
  const { medians } = charData;
  const rightmost = (median) => Math.max(...median.map(([x]) => x));
  const found = [];
  for (let at = 0; at + 4 < medians.length; at++) {
    const [left, frame, level, upright, bottom] = medians.slice(at, at + 5);
    const unit = distance(startOf(left), endOf(left));
    if (
      isUpright(left) &&
      unit > RAN_MIN_UPRIGHT &&
      // The ㇆: from the top of the 丨, goes right, then down.
      startOf(frame).x >= startOf(left).x - 0.05 * unit &&
      Math.abs(startOf(frame).y - startOf(left).y) < 0.2 * unit &&
      rightmost(frame) > startOf(frame).x + 0.5 * unit &&
      endOf(frame).y < startOf(frame).y - 0.5 * unit &&
      // The short 一, inside the ㇆.
      isLevel(level) &&
      distance(startOf(level), endOf(level)) < 0.9 * unit &&
      startOf(level).x > startOf(left).x + 0.1 * unit &&
      endOf(level).x < rightmost(frame) &&
      // The 丨 through it, rising above the ㇆.
      isUpright(upright) &&
      startOf(upright).y > startOf(frame).y + 0.1 * unit &&
      startOf(upright).x > startOf(level).x &&
      startOf(upright).x < endOf(level).x &&
      endOf(upright).y < startOf(level).y - 0.1 * unit &&
      // The long 一 under it, beginning at the first 丨 and going past the short 一.
      isLevel(bottom) &&
      distance(startOf(bottom), endOf(bottom)) > 0.8 * unit &&
      startOf(bottom).x < startOf(left).x + 0.05 * unit &&
      endOf(bottom).x > endOf(level).x
    ) {
      found.push(at);
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) has the 丨 of
// each 冉 before its short 一; `charData` itself if it has none. Joins a second
// order already there as the 方 does (the Taiwan set's 再 has it already), and
// is marked `altOrderIsFang` (a review says 'other') when there was none.
export function withRanUprightFirst(charData) {
  const rans = ransOf(charData);
  if (rans.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const at of rans) {
    const levelAt = altOrder.indexOf(at + 2);
    // Only where the order has the short 一 and the 丨 next to each other, in that order.
    if (levelAt !== -1 && altOrder[levelAt + 1] === at + 3) {
      [altOrder[levelAt], altOrder[levelAt + 1]] = [at + 3, at + 2];
    }
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- 及 with its ㇌ before its ノ ----
//
// The big set writes 及 (吸, 级, 极, 汲, 笈…) ノ, ㇌, ㇏: the ㇌ is one stroke
// going right, down to the left, right again and down to the left. The owner
// (2026-11-23, in 高級) writes the ㇌ first, then the ノ; charData.js adds that
// as a second order (withJiTurnsFirst). The Taiwan set writes the ㇌ in two
// strokes; its 及 and 級 get the big set's form as a second form, in either
// order (withJiFormsInEitherOrder in charData.js). Not checked against a
// source: the mainland standard and KanjiVG both have the ノ first.
//
// Found by shape, as three strokes in a row: a long ノ; a stroke beginning
// near the ノ's top whose path goes right, left, right, left; and a stroke
// going right and down from the ノ. Every distance is measured against the
// ノ's length.

// The ノ is at least this long (the data's units; the box is 1024).
const JI_MIN_SWEEP = 250;

// The directions a path goes in sideways, in turn ('right', 'left'), leaving
// out moves of less than `ignore` across.
function sidewaysTurnsOf(median, ignore) {
  const turns = [];
  let from = median[0][0];
  for (const [x] of median.slice(1)) {
    if (Math.abs(x - from) < ignore) {
      continue;
    }
    const way = x > from ? 'right' : 'left';
    if (turns[turns.length - 1] !== way) {
      turns.push(way);
    }
    from = x;
  }
  return turns;
}

// The stroke numbers at which such a 及 begins (its ノ): [] for most.
export function jisOf(charData) {
  const { medians } = charData;
  const found = [];
  for (let at = 0; at + 2 < medians.length; at++) {
    const [sweep, turns, press] = medians.slice(at, at + 3);
    const unit = distance(startOf(sweep), endOf(sweep));
    if (
      isFallingLeft(sweep) &&
      unit > JI_MIN_SWEEP &&
      // The ㇌: from near the ノ's top, right, left, right, left, ending low.
      distance(startOf(turns), startOf(sweep)) < 0.4 * unit &&
      sidewaysTurnsOf(turns, 0.05 * unit).join(' ') === 'right left right left' &&
      endOf(turns).y < startOf(turns).y - 0.6 * unit &&
      // The ㇏: from the ノ, right and down.
      endOf(press).x > startOf(press).x + 0.4 * unit &&
      endOf(press).y < startOf(press).y - 0.3 * unit &&
      startOf(press).x > endOf(sweep).x &&
      startOf(press).x < startOf(sweep).x + 0.15 * unit
    ) {
      found.push(at);
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) has the ㇌ of
// each 及 before its ノ; `charData` itself if it has none. Joins a second
// order already there as the 方 does, and is marked `altOrderIsFang` (a
// review says 'other') when there was none.
export function withJiTurnsFirst(charData) {
  const jis = jisOf(charData);
  if (jis.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const at of jis) {
    const sweepAt = altOrder.indexOf(at);
    // Only where the order has the ノ and the ㇌ next to each other, in that order.
    if (sweepAt !== -1 && altOrder[sweepAt + 1] === at + 1) {
      [altOrder[sweepAt], altOrder[sweepAt + 1]] = [at + 1, at];
    }
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- 婁 with its long 丨 before the second 口 is closed ----
//
// Both sets write the upper part of 婁 (樓, 數, 屢, 縷…) as a 口 crossed by a long
// level stroke, a second 口, and then the long 丨 through both. The owner
// (2026-12-31, in 樓) writes that 丨 before the level stroke that closes the
// second 口; charData.js adds this as a second order (withLouUprightFirst).
// Not checked against a source.
//
// Found by shape, as eight strokes in a row: 丨 ㇕, a long level stroke, a short
// one; 丨 ㇕ and a level stroke under them; and a 丨 that begins above all of
// it and ends near the last level stroke. Distances are measured against the
// long level stroke's length.

// The stroke numbers at which such a 婁 begins (the 丨 of its first 口): [] for most.
export function lousOf(charData) {
  const { medians } = charData;
  const found = [];
  const right = (median) => Math.max(...median.map(([x]) => x));
  // A short 丨 and a ㇕ beginning beside its top, going right and turning down.
  const isBoxTop = (side, turn, unit) =>
    endOf(side).y < startOf(side).y - 0.1 * unit &&
    Math.abs(endOf(side).x - startOf(side).x) < 0.35 * unit &&
    distance(startOf(side), startOf(turn)) < 0.25 * unit &&
    right(turn) > startOf(turn).x + 0.3 * unit &&
    endOf(turn).y < startOf(turn).y;
  for (let at = 0; at + 7 < medians.length; at++) {
    const [side, turn, long, short, side2, turn2, closing, upright] = medians.slice(at, at + 8);
    const unit = endOf(long).x - startOf(long).x;
    // (The short one in 嘍 and 藪 rises by 17°, more than isLevel allows.)
    const isShortLevel = (median) => {
      const across = endOf(median).x - startOf(median).x;
      return across > 0 && across < 0.85 * unit && Math.abs(endOf(median).y - startOf(median).y) < 0.4 * across;
    };
    if (
      unit > 0 &&
      isLevel(long) &&
      isBoxTop(side, turn, unit) &&
      startOf(long).x < startOf(side).x &&
      endOf(long).x > right(turn) &&
      isShortLevel(short) &&
      heightOf(short) < heightOf(long) &&
      isBoxTop(side2, turn2, unit) &&
      startOf(side2).y < heightOf(long) &&
      isShortLevel(closing) &&
      heightOf(closing) < heightOf(short) &&
      // The long 丨: from above everything, through both 口.
      startOf(upright).y > startOf(side).y &&
      endOf(upright).y < startOf(side2).y &&
      Math.abs(endOf(upright).x - startOf(upright).x) < 0.2 * unit &&
      endOf(upright).x > startOf(closing).x &&
      endOf(upright).x < endOf(closing).x
    ) {
      found.push(at);
    }
  }
  return found;
}

// A copy of `charData` whose second accepted order (`altOrder`) has the long 丨
// of each 婁 before the level stroke that closes its second 口; `charData`
// itself if it has none. Joins a second order already there as the 方 does,
// and is marked `altOrderIsFang` (a review says 'other') when there was none.
export function withLouUprightFirst(charData) {
  const lous = lousOf(charData);
  if (lous.length === 0) {
    return charData;
  }
  const altOrder = charData.altOrder ? [...charData.altOrder] : charData.strokes.map((stroke, index) => index);
  for (const at of lous) {
    const closingAt = altOrder.indexOf(at + 6);
    // Only where the order has the two next to each other, in that order.
    if (altOrder[closingAt + 1] === at + 7) {
      [altOrder[closingAt], altOrder[closingAt + 1]] = [at + 7, at + 6];
    }
  }
  return { ...charData, altOrder, ...(!charData.altOrder && { altOrderIsFang: true }) };
}

// ---- The branch of 匕 written right to left ----
//
// The Taiwan set writes the first stroke of 匕 (北, 比, 化, 死…) as a short
// level stroke rising from the 丨 of the next stroke to the right. Many write
// it from right to left instead, falling to the left (the owner, 2026-11-10,
// in 北). The big set's ノ for it is already a second shape (altShapes), but
// a flatter stroke, close to level, fits neither. So charData.js adds
// `reversedShapes`: the stroke run backwards, and the same tilted down at the
// left, which together fill the gap up to the ノ.
//
// Found as two strokes: a short level one rising to the right, and a long
// one after it that begins above it, goes down past it, and turns right
// and up (the ㇟), the short stroke starting at its 丨.

const BRANCH_MAX_LENGTH = 400;
const BRANCH_MIN_LENGTH = 150;
// How far the tilted copy falls at its left end, in degrees.
const BRANCH_TILT = 28;

// The numbers of the strokes that are such a branch: [] for most.
export function branchesOf(charData) {
  const { medians } = charData;
  const found = [];
  for (let at = 0; at + 1 < medians.length; at++) {
    const [branch, hook] = [medians[at], medians[at + 1]];
    const length = distance(startOf(branch), endOf(branch));
    const rises = endOf(branch).y > startOf(branch).y - 20 && Math.abs(angleOf(branch)) < LEVEL_WITHIN + 20;
    if (length < BRANCH_MIN_LENGTH || length > BRANCH_MAX_LENGTH || !rises || endOf(branch).x < startOf(branch).x + 100) {
      continue;
    }
    // The hook: starts above the branch, runs down along its start, ends
    // up and to the right of the lowest point.
    const lowest = hook.reduce((best, point) => (point[1] < best[1] ? point : best));
    const beside = hook.slice(1).some((point, index) => {
      const before = hook[index];
      const [top, bottom] = before[1] > point[1] ? [before, point] : [point, before];
      const share = (top[1] - startOf(branch).y) / (top[1] - bottom[1]);
      return share >= 0 && share <= 1 && Math.abs(top[0] + share * (bottom[0] - top[0]) - startOf(branch).x) < 80;
    });
    if (startOf(hook).y > startOf(branch).y + 150 && beside && endOf(hook).x > lowest[0] + 150 && endOf(hook).y > lowest[1] + 100) {
      found.push(at);
    }
  }
  return found;
}

// `charData` with `reversedShapes` ({ strokeNum: [median, ...] }): for each
// such branch, its line run backwards and that tilted; itself if none.
export function withReversedBranches(charData) {
  const branches = branchesOf(charData);
  if (branches.length === 0) {
    return charData;
  }
  const reversedShapes = {};
  for (const strokeNum of branches) {
    const [start, end] = [startOf(charData.medians[strokeNum]), endOf(charData.medians[strokeNum])];
    const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const length = distance(start, end);
    const angle = Math.atan2(start.y - end.y, start.x - end.x) + (BRANCH_TILT * Math.PI) / 180;
    // `angle` is the direction right to left, turned so the left end falls.
    const tilted = [
      [middle.x - (Math.cos(angle) * length) / 2, middle.y - (Math.sin(angle) * length) / 2],
      [middle.x + (Math.cos(angle) * length) / 2, middle.y + (Math.sin(angle) * length) / 2],
    ];
    reversedShapes[strokeNum] = [[[end.x, end.y], [start.x, start.y]], tilted];
  }
  return { ...charData, reversedShapes };
}
