// Tests for the characters whose second stroke order is listed by hand
// (src/standardOrders.js).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { withListedOrder, LISTED_CHARS, inCorrectedOrder, CORRECTED_CHARS } from '../src/standardOrders.js';

const bigSetData = (char) => JSON.parse(fs.readFileSync(`node_modules/hanzi-writer-data/${char}.json`, 'utf8'));

test('each listed character gets its order as a second order, a permutation of its strokes', () => {
  assert.deepEqual([...LISTED_CHARS].sort(), [...'衮滚磙虐谑盖芈陧尨'].sort());
  for (const char of LISTED_CHARS) {
    const data = bigSetData(char);
    const { altOrder, altOrderIsFang } = withListedOrder(char, data);
    const identity = data.strokes.map((stroke, index) => index);
    assert.deepEqual([...altOrder].sort((a, b) => a - b), identity, `${char} uses every stroke once`);
    assert.notDeepEqual(altOrder, identity, `${char}'s second order differs from its first`);
    assert.equal(altOrderIsFang, true, char);
  }
  assert.deepEqual(withListedOrder('盖', bigSetData('盖')).altOrder, [0, 1, 2, 3, 5, 4, 6, 7, 8, 9, 10]);
  assert.deepEqual(withListedOrder('尨', bigSetData('尨')).altOrder, [0, 1, 2, 4, 5, 6, 3]);
});

test('anything not listed, or not as listed, is left as it is', () => {
  const gong = bigSetData('公');
  assert.equal(withListedOrder('公', gong), gong);
  // Data with a second order already keeps it.
  const withOrder = { ...bigSetData('盖'), altOrder: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
  assert.equal(withListedOrder('盖', withOrder), withOrder);
  // Data with another number of strokes is not the data the list was made for.
  const other = bigSetData('蓋');
  assert.equal(withListedOrder('盖', other), other);
});

test('a corrected character has the same strokes in the standard order, and the old order only where it is accepted', () => {
  const onlyStandard = [...'肠裒袤蠹翰瀚毂蒯'];
  assert.equal(CORRECTED_CHARS.length, 22);
  for (const char of CORRECTED_CHARS) {
    const data = bigSetData(char);
    const corrected = inCorrectedOrder(char, data);
    assert.notDeepEqual(corrected.strokes, data.strokes, `${char}'s order changes`);
    assert.deepEqual([...corrected.strokes].sort(), [...data.strokes].sort(), `${char} keeps every stroke once`);
    // An outline and its middle line stay together.
    corrected.strokes.forEach((stroke, index) => {
      assert.equal(corrected.medians[index], data.medians[data.strokes.indexOf(stroke)], char);
    });
    // The radical is still the same strokes.
    const radical = (d) => (d.radStrokes ?? []).map((index) => d.strokes[index]).sort();
    assert.deepEqual(radical(corrected), radical(data), `${char}'s radical`);
    if (onlyStandard.includes(char)) {
      assert.equal(corrected.altOrder, undefined, `${char} has no second order`);
    } else {
      // Written in the second order, the strokes come as the data lists them.
      assert.deepEqual(corrected.altOrder.map((index) => corrected.strokes[index]), data.strokes, char);
    }
    assert.deepEqual(data, bigSetData(char), 'the data itself is left alone');
  }
  // 肠: the 𠃓 before both ノ.
  assert.deepEqual(inCorrectedOrder('肠', bigSetData('肠')).medians[4], bigSetData('肠').medians[5]);
  // 虛 and 噓: the two middle 丨 of the bottom, then the corner at the left.
  for (const [char, first] of [['虛', 6], ['噓', 9]]) {
    const { medians } = bigSetData(char);
    assert.deepEqual(
      inCorrectedOrder(char, bigSetData(char)).medians.slice(first, first + 3),
      [medians[first + 1], medians[first + 2], medians[first]],
      char,
    );
  }
  const chang = bigSetData('场');
  assert.equal(inCorrectedOrder('场', chang), chang);
});
