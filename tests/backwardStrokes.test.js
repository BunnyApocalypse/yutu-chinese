// Tests for the big set's strokes stored the wrong way round
// (src/backwardStrokes.js), and for the middle lines with points filled in
// for Hanzi Writer (filledIn in src/lines.js).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { BACKWARD_STROKES, withBackwardStrokesTurned } from '../src/backwardStrokes.js';
import { filledIn } from '../src/lines.js';

const bigSetData = (char) => JSON.parse(fs.readFileSync(`node_modules/hanzi-writer-data/${char}.json`, 'utf8'));
const rise = (median) => median[median.length - 1][1] - median[0][1];
const run = (median) => median[median.length - 1][0] - median[0][0];

test('each listed stroke runs upward in the data and downward once turned', () => {
  // If an update of hanzi-writer-data fixes one, this fails: take it off the list.
  assert.deepEqual(Object.keys(BACKWARD_STROKES).sort(), [...'獻鬳讞哌豱裒笫'].sort());
  for (const [char, strokes] of Object.entries(BACKWARD_STROKES)) {
    const data = bigSetData(char);
    const turned = withBackwardStrokesTurned(char, data);
    for (const index of strokes) {
      // 裒's short 一 is level: it ran leftward, and runs rightward once turned.
      if (char === '裒' && index === 4) {
        assert.ok(run(data.medians[index]) < 0 && run(turned.medians[index]) > 0, '裒 stroke 4 runs rightward once turned');
        continue;
      }
      assert.ok(rise(data.medians[index]) > 0, `${char} stroke ${index} runs upward in the data`);
      assert.ok(rise(turned.medians[index]) < 0, `${char} stroke ${index} runs downward once turned`);
      assert.deepEqual(turned.medians[index], [...data.medians[index]].reverse());
    }
    // Nothing else changes, and the data itself is left alone.
    turned.medians.forEach((median, index) => {
      if (!strokes.includes(index)) assert.equal(median, data.medians[index]);
    });
    assert.equal(turned.strokes, data.strokes);
    assert.deepEqual(data, bigSetData(char));
  }
});

test('a character not listed is left as it is', () => {
  const shang = bigSetData('商');
  assert.equal(withBackwardStrokesTurned('商', shang), shang);
});

test('filledIn keeps every point and leaves no gap longer than the step', () => {
  const median = [[285, 834], [351, 767], [315, -23]];
  const filled = filledIn(median, 30);
  for (const point of median) assert.ok(filled.some((p) => p === point), `keeps ${point}`);
  assert.deepEqual(filled[0], median[0]);
  assert.deepEqual(filled[filled.length - 1], median[2]);
  for (let i = 1; i < filled.length; i++) {
    const gap = Math.hypot(filled[i][0] - filled[i - 1][0], filled[i][1] - filled[i - 1][1]);
    assert.ok(gap <= 30 + 1e-9 && gap > 0, `gap ${gap}`);
  }
  // Every added point lies on the line: the 丨 from (351, 767) to (315, -23).
  const onSecond = filled.filter((p) => p[1] < 767);
  for (const [x, y] of onSecond) {
    assert.ok(Math.abs(x - (351 + ((315 - 351) * (767 - y)) / (767 + 23))) < 1e-6);
  }
  // A line already dense enough is unchanged.
  assert.deepEqual(filledIn([[0, 0], [10, 0], [20, 5]], 30), [[0, 0], [10, 0], [20, 5]]);
});
