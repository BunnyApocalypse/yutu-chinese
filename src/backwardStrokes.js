// Strokes the big set (hanzi-writer-data, from Make Me a Hanzi) stores the
// wrong way round: the middle line runs from where the brush lifts to where
// it lands. Hanzi Writer asks for each stroke in the direction of its middle
// line, and animates it that way, so such a stroke had to be written
// backwards. The owner, 2026-12-04: the short ノ inside the 鬲 of 獻 had to be
// written upwards, unlike the same stroke in 商.
//
// Listed by hand, by the stroke's number in the data's own order (from 0).
// Found by looking, for every stroke ending higher than it starts, at whether
// its outline is thinner at its start than at its end (a brush stroke is
// thickest where it lands), then comparing each one found with the same
// part in other characters (鬲 in 隔 融 膈 嗝, 𠂢 in 派, the ノ under 囗 in
// 溫, 衣 in 衰). Most strokes found that way are real rising strokes (提)
// with a blunt start: the 飠 of 餃, the 戈 of 棧. The dot of 讞's 鬲 was found
// by comparing it with the others, not by its outline. The Taiwan set has
// none (none of its rising strokes is thinner at its start).
export const BACKWARD_STROKES = {
  獻: [12], // the ノ inside 鬲
  鬳: [12], // the same
  讞: [19], // the dot inside 鬲
  哌: [7], // the short ノ of 𠂢, as in 派
  豱: [9], // the ノ under 囗, as in 溫
  裒: [4, 10], // the short 一 at the right of 臼 (it ran leftward); the short ノ at the bottom right of 衣, as in 衰
  笫: [6], // the flat ノ under 竹, as in 姊
};

// The big set's data for `char` with its backward strokes turned round (a
// copy; the data itself is left alone). Only the middle line is turned: the
// outline is the same shape either way.
export function withBackwardStrokesTurned(char, data) {
  const backward = BACKWARD_STROKES[char];
  if (!backward) {
    return data;
  }
  return {
    ...data,
    medians: data.medians.map((median, index) => (backward.includes(index) ? [...median].reverse() : median)),
  };
}
