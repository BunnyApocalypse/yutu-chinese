// A few characters whose second accepted stroke order is listed by hand.
//
// The mainland standard (GF 0023-2020), as the table of it by zispace/data-strokes
// lists it (not checked in the ministry's own document), writes these in another
// order than the big set does. The owner went through each one's picture on
// 2026-11-16 and called the difference real. They are not found by shape because
// no shape rule narrow enough was found: the one tried for 衮's 八 (the right
// stroke written before the left) also found 犀, 霉, 雾 and 飛, which have nothing to
// do with it. A list is short and says exactly what it covers.
//
// Each order is the stroke numbers of the data in the order the standard writes
// them (strokes are numbered from 0). It is used only for data with that many
// strokes, in case the data is ever replaced by another with other strokes.
//
// Not listed, so that nobody wonders: the 冉 of 冉, 苒, 髯, 聃 and the rest is found
// by shape (`ransOf` in src/shortcuts.js); the other differences that audit found
// (宾, 宦, 艅, 融, 赘, 镣, 饽, 誓, 藤 and what has them in it) were judged by the
// owner to be mistakes of the audit's sorting, not different orders. 兜, 瀚, 翰
// and 裒, judged so too, turned out to be real: see CORRECTED_ORDERS below.

const STANDARD_ORDERS = {
  衮: [0, 1, 3, 2, 4, 5, 6, 7, 8, 9],
  滚: [0, 1, 2, 3, 4, 6, 5, 7, 8, 9, 10, 11, 12],
  磙: [0, 1, 2, 3, 4, 5, 6, 8, 7, 9, 10, 11, 12, 13, 14],
  虐: [0, 1, 2, 3, 4, 5, 6, 8, 7],
  谑: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 9],
  盖: [0, 1, 2, 3, 5, 4, 6, 7, 8, 9, 10],
  芈: [1, 0, 2, 3, 4, 5, 6],
  陧: [0, 1, 2, 3, 4, 5, 7, 6, 8],
  尨: [0, 1, 2, 4, 5, 6, 3],
};

// The characters listed, for the tests.
export const LISTED_CHARS = Object.keys(STANDARD_ORDERS);

// A copy of `charData` (the data of `char`) whose second accepted order
// (`altOrder`) is the standard's; `charData` itself if the character is not
// listed, its strokes are not as many as the listed order's, or it has a second
// order already (none of these have). Marked `altOrderIsFang` (a review says
// 'other'), as the other orders added by shape are.
export function withListedOrder(char, charData) {
  const order = STANDARD_ORDERS[char];
  if (!order || charData.altOrder || charData.strokes.length !== order.length) {
    return charData;
  }
  return { ...charData, altOrder: [...order], altOrderIsFang: true };
}

// ---- Characters whose strokes the big set lists in another order ----
//
// The second pass of the audit (2026-12-25, docs/writing.md) found these in
// another order than the mainland standard's, while the same parts in other
// characters (场, 将, 挥, 羽) are in the standard's: mostly slips in the data (肠 had
// a ノ before its 𠃓). They are put in the standard's order as they are
// loaded, so that is the order taught, shown and animated. The owner went
// through each one's picture and said, for each, whether the data's own order is
// still accepted (`oldToo`, as a second order) or was simply wrong.
//
// `order` is as in STANDARD_ORDERS: the data's stroke numbers, from 0, in the
// order the standard writes them.
const upTo = (from, to) => Array.from({ length: to - from + 1 }, (value, index) => from + index);

const CORRECTED_ORDERS = {
  // Only the standard's order.
  肠: { order: [0, 1, 2, 3, 5, 4, 6] },
  裒: { order: [0, 1, 6, 7, 8, 9, 4, 3, 2, 11, 10, 5] },
  袤: { order: [0, 1, 6, 7, 8, 4, 2, 10, 3, 9, 5] },
  蠹: { order: [0, 5, 1, 3, 2, 4, 6, 8, 10, 9, 7, 11, ...upTo(12, 23)] },
  翰: { order: [...upTo(0, 7), 11, 14, 10, 8, 9, 13, 15, 12] },
  瀚: { order: [...upTo(0, 10), 14, 17, 13, 11, 12, 16, 18, 15] },
  毂: { order: [...upTo(0, 6), 8, 7, 10, 9, 12, 11] },
  蒯: { order: [2, 0, 1, ...upTo(3, 12)] },
  // Either order.
  寝: { order: [0, 1, 2, 4, 5, 3, ...upTo(6, 12)], oldToo: true },
  髓: { order: [...upTo(0, 8), 10, 9, ...upTo(11, 20)], oldToo: true },
  兜: { order: [...upTo(2, 6), 0, 1, ...upTo(7, 10)], oldToo: true },
  蔸: { order: [0, 1, 2, ...upTo(5, 9), 3, 4, ...upTo(10, 13)], oldToo: true },
  篼: { order: [...upTo(0, 5), ...upTo(8, 12), 6, 7, ...upTo(13, 16)], oldToo: true },
  衙: { order: [0, 1, 2, ...upTo(6, 12), 3, 4, 5], oldToo: true },
  燮: { order: [...upTo(4, 10), ...upTo(0, 3), ...upTo(11, 16)], oldToo: true },
  躞: { order: [...upTo(0, 6), ...upTo(11, 17), ...upTo(7, 10), ...upTo(18, 23)], oldToo: true },
  夔: { order: [0, 1, 2, ...upTo(7, 12), ...upTo(3, 6), ...upTo(13, 20)], oldToo: true },
  齑: { order: [0, 1, 2, 3, 4, 14, ...upTo(5, 13)], oldToo: true },
  郓: { order: [0, 1, 2, 3, 5, 4, 6, 7], oldToo: true },
  皲: { order: [0, 1, 2, 3, 5, 4, ...upTo(6, 10)], oldToo: true },
  // Not from the audit: the standard's table has neither. The two middle 丨 of the
  // bottom come first, as in the data's own 歔 and the standard's 虚 (the owner,
  // 2027-01-02); the data goes from left to right.
  虛: { order: [...upTo(0, 5), 7, 8, 6, 9, 10, 11], oldToo: true },
  噓: { order: [...upTo(0, 8), 10, 11, 9, 12, 13, 14], oldToo: true },
};

export const CORRECTED_CHARS = Object.keys(CORRECTED_ORDERS);

// The big set's data for `char` with its strokes in the standard's order (a copy;
// the data itself is left alone), and the data's own order as `altOrder` where
// that is accepted too. `charData` itself for any other character. Used before
// anything that adds orders or shapes by stroke number.
export function inCorrectedOrder(char, charData) {
  const listed = CORRECTED_ORDERS[char];
  if (!listed || charData.strokes.length !== listed.order.length) {
    return charData;
  }
  const { order, oldToo } = listed;
  // Where each of the data's strokes stands now.
  const newPlace = order.map((unused, oldNumber) => order.indexOf(oldNumber));
  const corrected = {
    ...charData,
    strokes: order.map((index) => charData.strokes[index]),
    medians: order.map((index) => charData.medians[index]),
  };
  if (charData.radStrokes) {
    corrected.radStrokes = charData.radStrokes.map((index) => newPlace[index]).sort((a, b) => a - b);
  }
  return oldToo ? { ...corrected, altOrder: newPlace, altOrderIsFang: true } : corrected;
}

// ---- 韋 in the Taiwan order ----
//
// Taiwan's Ministry of Education writes the ㇕ at the top of 韋 before the short 丨
// through it. The big set (mainland style) has the 丨 first, and so, unlike
// its own 偉, does the Taiwan set in 圍 and 衛. Checked on 2027-01-02 in the
// pictures of every stroke at stroke-order.learningweb.moe.edu.tw for all of
// these but 禕, which has none there and follows the rest.
//
// For each character, the number (from 0) of the 丨 in the data, which the ㇕
// comes right after, and how many strokes the data has.
const WEI_UPRIGHTS = {
  韋: [0, 9],
  違: [0, 12],
  韌: [0, 12],
  韜: [0, 19],
  圍: [2, 12],
  幃: [3, 12],
  衛: [3, 15],
  瑋: [4, 13],
  禕: [4, 13],
  葦: [4, 13],
  緯: [6, 15],
  諱: [7, 16],
  韓: [8, 17],
  闈: [8, 17],
  韙: [9, 18],
};

export const WEI_CHARS = Object.keys(WEI_UPRIGHTS);

// A copy of `charData` with the ㇕ of its 韋 before the 丨, for writing
// traditional. The 丨 first, the mainland order, is the second accepted order
// (`altOrder`), as it is in 偉; where there is one already (the 艹 of 葦), the 丨
// comes first in that one too. `charData` itself for any other character.
export function withTaiwanWei(char, charData) {
  const [upright, strokeCount] = WEI_UPRIGHTS[char] ?? [];
  if (upright === undefined || charData.strokes.length !== strokeCount) {
    return charData;
  }
  // Swapping two strokes is undone by the same swap, so `order` gives both the
  // old number of each new stroke and the new number of each old one.
  const order = charData.strokes.map((stroke, index) => index);
  [order[upright], order[upright + 1]] = [upright + 1, upright];
  const oldOrder = charData.altOrder ?? charData.strokes.map((stroke, index) => index);
  return {
    ...charData,
    strokes: order.map((index) => charData.strokes[index]),
    medians: order.map((index) => charData.medians[index]),
    ...(charData.radStrokes && { radStrokes: charData.radStrokes.map((index) => order[index]).sort((a, b) => a - b) }),
    altOrder: oldOrder.map((index) => order[index]),
  };
}
