/** Notes of a five-note scale on D, in hertz, low to high. */
const D = 73.42;
const STEPS = [0, 1, 5, 7, 8];
export const note = (n: number): number => D * 2 ** ((STEPS[((n % 5) + 5) % 5]! + 12 * Math.floor(n / 5)) / 12);

/** Plucked phrases for quiet moments: scale steps with the beats before the next one. */
export const PHRASES: readonly (readonly (readonly [number, number])[])[] = [
  [[10, 2], [12, 1], [11, 3], [8, 4]],
  [[13, 1.5], [12, 0.5], [10, 2], [7, 4]],
  [[8, 1], [10, 1], [11, 2], [10, 4]],
  [[5, 3], [12, 1], [13, 1], [12, 4]],
  [[15, 2], [13, 2], [12, 1], [11, 4]],
  [[7, 1], [8, 2], [5, 5]],
];
/** Long flute notes: start, end. */
export const BREATHS: readonly (readonly [number, number])[] = [[12, 11], [13, 12], [10, 8], [15, 13], [11, 10]];

export interface Beat {
  tempo: number;
  /** Sixteen steps: X strong, x soft, o rim, . nothing. */
  drums: readonly string[];
  /** Low string: a scale step per sixteenth, or null. */
  bass: readonly (number | null)[];
  /** High answer, used every other bar. */
  lead: readonly (number | null)[];
}
const _ = null;
export const FIGHT: Beat = {
  tempo: 104,
  drums: ['X..x..x.X..x.oxo', 'X..x..x.X.x.xoxx'],
  bass: [0, _, _, 0, _, _, 5, _, 0, _, _, 1, _, _, 3, _],
  lead: [10, _, _, _, 11, _, _, 10, _, _, 8, _, _, _, _, _],
};
/** One for each phase of a great opponent. */
export const BOSS: readonly Beat[] = [
  { tempo: 96, drums: ['X.....x.X...x...', 'X.....x.X.x.x.oo'], bass: [0, _, _, _, 0, _, 1, _, 0, _, _, _, 3, _, 1, _], lead: [12, _, _, _, _, _, 11, _, 10, _, _, _, _, _, _, _] },
  { tempo: 114, drums: ['X..x..x.X..x..xo', 'X.xx..x.X.xx.oxo'], bass: [0, _, 0, _, 5, _, 1, _, 0, _, 0, _, 3, _, 5, _], lead: [13, _, _, 12, _, _, 11, _, _, 10, _, _, 11, _, _, _] },
  { tempo: 132, drums: ['X.x.Xxx.X.x.Xxoo', 'XxxxX.x.XxxxXoxo'], bass: [0, _, 5, 0, _, 0, 6, _, 0, _, 5, 0, _, 1, 3, _], lead: [15, _, 13, _, 12, _, 11, _, 13, _, 12, _, 11, _, 10, _] },
];
