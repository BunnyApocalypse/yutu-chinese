// Supplies the stroke data Hanzi Writer needs to draw and grade a character.
//
// Hanzi Writer's default is to download this from a CDN on the internet, which
// would break offline use. Instead the data sits in the app's own public/
// folder (put there by scripts/copy-char-data.js) and is fetched from the
// app's own address, one small file per character, when needed.
//
// There are two sets:
//
//   char-data/     about 9,500 characters, from the hanzi-writer-data package.
//                  Its traditional characters are drawn in mainland-style
//                  forms: 為 as 爲, 辶 with three strokes, and so on.
//   char-data-tw/  about 1,000 traditional characters in Taiwan-standard
//                  forms, from the animCJK project.
//
// When writing traditional, the Taiwan set is used wherever it has the
// character, and the big set otherwise. When writing simplified, only the big
// set is used. The script matters even for characters that both scripts
// share, such as 花: Taiwan writes its 艹 with four strokes.
//
// The data for one character looks like this:
//   strokes:    one SVG outline per stroke (the printed shape)
//   medians:    one list of [x, y] points per stroke, running down its middle.
//               This is what a drawn stroke is graded against.
//   radStrokes: which stroke numbers belong to the radical (big set only)
//   altOrder:   Taiwan set only, and only for some characters: a second
//               accepted stroke order, as a list of stroke numbers. The
//               strokes themselves are listed in the order of Taiwan's
//               Ministry of Education; altOrder is the mainland order.
//               Also added when loaded to the big set's characters with a
//               艹 written 丨 一 丨 一 (the data's own order) or a 忄 written
//               丶 丶 丨 (the Taiwan order, then marked altOrderIsTaiwan;
//               inTaiwanOrder in shortcuts.js), and to those with a 韋, its
//               丨 first (withTaiwanWei in standardOrders.js). In both scripts, also
//               added to every character with a 方, its ノ before its ㇆
//               (withFangInEitherOrder; marked altOrderIsFang when that is
//               all that differs).
//   altShapes:  Taiwan set only, for some characters: strokes the mainland
//               form writes in another shape in the same place, as
//               { strokeNum: median } (the dot under 人 in 食, where Taiwan's
//               stroke is nearly flat). Either shape is accepted.
//   altForm:    Taiwan set only, for 充, 流, 育, 及 and 級: the big set's
//               form, a stroke more (less for 及, whose ㇌ is one stroke),
//               as { strokes, medians, from }.
//   altForms:   added when loaded, traditional only: every second form,
//               altForm's (and for 及, that form with its ㇌ first) and
//               those of the box at the top of 骨
//               (innerBox.js), each with `from`, the first stroke where it
//               differs, and maybe `altShapes` of its own.
// Strokes are numbered from 0, in writing order. Coordinates run from 0 to
// 1024 across, and from about -124 (bottom) to 900 (top) upwards.

import { innerBoxForms } from './innerBox.js';
import { inTaiwanOrder, withFangInEitherOrder, withChuiUprightLast, withBiDotsFirst, withLaiUprightFirst, withRanUprightFirst, withReversedBranches, jisOf, withJiTurnsFirst, withLouUprightFirst } from './shortcuts.js';
import { withListedOrder, inCorrectedOrder, withTaiwanWei } from './standardOrders.js';
import { withBackwardStrokesTurned } from './backwardStrokes.js';

// BASE_URL is the folder the app is served from ("/" during development).
const BASE = import.meta.env.BASE_URL;

// Data loaded so far, so each file is only fetched once. The key is the
// folder plus the character.
const loaded = new Map();

// Fetches one character's file from one of the two folders. Returns null if
// there is none.
//
// "async" means the function returns immediately with a promise, and the
// caller uses "await" to wait for the result without freezing the page.
async function fetchCharFile(folder, char) {
  const key = `${folder}/${char}`;
  if (loaded.has(key)) {
    return loaded.get(key);
  }

  // Files are named by the character's Unicode number in hexadecimal: 學 is 5b78.
  const unicodeNumber = char.codePointAt(0).toString(16);
  let data;
  try {
    const response = await fetch(`${BASE}${folder}/${unicodeNumber}.json`);
    if (!response.ok) {
      return null;
    }
    // Vite's dev server answers a request for a missing file with the app's
    // HTML page rather than a "not found" error. That page isn't valid JSON,
    // so json() fails and we land in the catch below.
    data = await response.json();
  } catch {
    return null;
  }

  loaded.set(key, data);
  return data;
}

// The characters the Taiwan set contains, as one long string. Fetched once,
// so we know where to look without asking for files that don't exist.
let taiwanCharsPromise = null;

function loadTaiwanChars() {
  if (!taiwanCharsPromise) {
    taiwanCharsPromise = fetch(`${BASE}char-data-tw/index.json`)
      .then((response) => response.json())
      .then((index) => new Set(Array.from(index.characters)))
      // If the list can't be loaded, carry on with the big set alone.
      .catch(() => new Set());
  }
  return taiwanCharsPromise;
}

// Fetches the stroke data for one character.
//
// script: 'traditional' or 'simplified'
//
// Returns null if there is no data for the character (zhuyin, punctuation,
// Latin letters, rare characters).
export async function loadCharData(char, script) {
  if (script === 'traditional') {
    const taiwanChars = await loadTaiwanChars();
    let data = taiwanChars.has(char) ? await fetchCharFile('char-data-tw', char) : null;
    if (!data) {
      const bigSetData = await fetchCharFile('char-data', char);
      data = bigSetData && inTaiwanOrder(correctedBigSet(char, bigSetData));
    }
    return data && withSecondForms(char, withMoreWays(withTaiwanWei(char, data), char));
  }
  const data = await fetchCharFile('char-data', char);
  return data && withMoreWays(correctedBigSet(char, data), char);
}

// The big set's data with its known mistakes put right: strokes stored backwards
// (backwardStrokes.js, which counts strokes in the file's order, so first), then
// strokes listed in the wrong order (standardOrders.js).
function correctedBigSet(char, data) {
  return inCorrectedOrder(char, withBackwardStrokesTurned(char, data));
}

// The Chinese characters of `text` with no stroke data in `script` (a rare
// form such as 幇, brought over from Skritter), in a list; punctuation and
// letters are left out. Without a connection, data not yet saved on the
// device can't be told from data that doesn't exist, and counts as missing.
export async function charsWithoutData(text, script) {
  const chars = Array.from(text).filter((char) => /\p{Script=Han}/u.test(char));
  const data = await Promise.all(chars.map((char) => loadCharData(char, script)));
  return chars.filter((char, index) => data[index] === null);
}

// The traditional character's data with all its second forms as `altForms`:
// the one stored with it (`altForm`, 充) and the other ways to write the box
// at the top of 骨 (innerBox.js). A copy, as the big set's data is shared
// with simplified, which has none of these.
function withSecondForms(char, data) {
  const stored = data.altForm ? [data.altForm, ...withJiTurnsFirstForms(data.altForm)] : [];
  const altForms = [...stored, ...innerBoxForms(char, data)];
  return altForms.length > 0 ? { ...data, altForms } : data;
}

// The stored second form of 及 and 級 is the big set's, with the ㇌ in one
// stroke. The owner (2026-11-23) writes that ㇌ before the ノ too, so the same
// form with the two swapped is a second form of its own (a form can't carry a
// second order). It parts from the Taiwan form at the ノ. [] for other forms.
function withJiTurnsFirstForms(form) {
  if (jisOf(form).length === 0) {
    return [];
  }
  const order = withJiTurnsFirst(form).altOrder;
  return [
    {
      strokes: order.map((index) => form.strokes[index]),
      medians: order.map((index) => form.medians[index]),
      from: Math.min(form.from, ...jisOf(form)),
    },
  ];
}

// `data` with the orders and shapes found by shape: the 方 with its ノ first,
// the 垂 with its 丨 late, the 必 with its dots first, the 來 with its 丨 early,
// the 冉 with its 丨 before its short 一, the 及 with its ㇌ first, the 婁 with its
// long 丨 before its second 口 is closed, the 匕 with its first stroke written
// right to left; and the few characters whose second order is listed by hand
// (standardOrders.js), last, since a listed order is only used where none is yet.
function withMoreWays(data, char) {
  const found = withReversedBranches(
    withLouUprightFirst(withJiTurnsFirst(withRanUprightFirst(withLaiUprightFirst(withBiDotsFirst(withChuiUprightLast(withFangInEitherOrder(data))))))),
  );
  return withListedOrder(char, found);
}
