// Small helpers for working with lines: lists of { x, y } points, as drawn by
// a finger or as the middle line of a textbook stroke. Shared by the files
// that compare drawn strokes with textbook ones.
//
// Nothing here touches the page, so it also runs in Node for the tests and
// the data preparation script.

// Number of evenly spaced points lines are reduced to before being compared.
export const SAMPLE_COUNT = 32;

// Turns a middle line from the stroke data ([[x, y], ...]) into { x, y } points.
export function toPoints(median) {
  return median.map(([x, y]) => ({ x, y }));
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distance(points[i - 1], points[i]);
  }
  return total;
}

// The longest gap left between two points of a middle line by `filledIn`, in
// the stroke data's units (the box is 1024 across).
export const FILL_STEP = 30;

// A middle line from the stroke data ([[x, y], ...]) with points added along
// each straight stretch, so that no two are more than `step` apart. Every
// point it had is kept, so the line itself is exactly the same.
//
// Why: Hanzi Writer measures how far a drawn stroke is from a textbook stroke
// by the nearest *point* of the middle line, not the nearest place on it. The
// Taiwan set's lines have only two to four points, so the 丨 of 木 in 相 (three
// points over 860 units) counts as some 200 units away from a 丨 drawn right on
// it, and the ノ beside it, with a point near the 丨's middle, as nearer. Hanzi
// Writer then takes the ノ for the better fit and refuses the 丨 (the owner,
// 2026-12-04: such strokes had to be long to pass). With the points filled in,
// the distance is to the line.
export function filledIn(median, step = FILL_STEP) {
  const result = [median[0]];
  for (let i = 1; i < median.length; i++) {
    const [x0, y0] = median[i - 1];
    const [x1, y1] = median[i];
    const pieces = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step);
    for (let k = 1; k < pieces; k++) {
      result.push([x0 + ((x1 - x0) * k) / pieces, y0 + ((y1 - y0) * k) / pieces]);
    }
    result.push(median[i]);
  }
  return result;
}

// Returns `count` points spaced evenly along the line. A finger produces many
// points where it moves slowly and few where it moves fast; this evens that
// out so two lines can be compared point by point.
export function resample(points, count = SAMPLE_COUNT) {
  const step = lineLength(points) / (count - 1);
  const result = [points[0]];
  let traveled = 0; // distance covered since the last point we emitted
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1];
    const to = points[i];
    let segment = distance(from, to);
    while (segment > 0 && traveled + segment >= step && result.length < count - 1) {
      const fraction = (step - traveled) / segment;
      from = {
        x: from.x + (to.x - from.x) * fraction,
        y: from.y + (to.y - from.y) * fraction,
      };
      result.push(from);
      segment = distance(from, to);
      traveled = 0;
    }
    traveled += segment;
  }
  // Rounding can leave the list a point short; fill up with the end point so
  // the result always has exactly `count` points.
  while (result.length < count) {
    result.push(points[points.length - 1]);
  }
  return result;
}

// The average distance between two lines, point by point. Both must have the
// same number of points.
export function averageDistance(lineA, lineB) {
  let total = 0;
  for (let i = 0; i < lineA.length; i++) {
    total += distance(lineA[i], lineB[i]);
  }
  return total / lineA.length;
}

// The shape of a line with its position and size taken away: moved so it
// starts at (0, 0) and scaled so its length is 1.
export function shapeOf(points) {
  const start = points[0];
  const length = lineLength(points) || 1;
  return points.map((point) => ({
    x: (point.x - start.x) / length,
    y: (point.y - start.y) / length,
  }));
}
