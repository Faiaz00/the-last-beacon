/** Small plants. Everything is letters on stalks: they bend in the wind and part around whoever walks through. */
export type FloraName = 'lily' | 'daisy' | 'bell' | 'butterbur' | 'fern' | 'reed' | 'thistle' | 'shrub' | 'autumnShrub' | 'pineShrub' | 'heather' | 'sprout' | 'cabbage' | 'charred' | 'litter' | 'snowShrub' | 'plum';

export interface FloraKind {
  height: [number, number];
  /** Stalks from one root, and letters along each. */
  stalks: number;
  steps: number;
  /** How far the stalks lean out, 0 to 1. */
  spread: number;
  stalk: string;
  green: number[];
  /** Letters at the end of every stalk. */
  head?: { letters: string; colors: number[]; size: number; many: number };
  size: number;
  /** A round mass of leaves this wide instead of stalks. */
  mass?: { r: number; leaves: number; letters: string };
  /** Lies on the ground. */
  flat?: true;
}

export const FLORA: Record<FloraName, FloraKind> = {
  lily: { height: [0.42, 0.68], stalks: 1, steps: 3, spread: 0.16, stalk: '|l!i', green: [0x5a7a34, 0x486a2c], size: 0.15, head: { letters: 'YWvV', colors: [0xe0301c, 0xc81f1a, 0xf04a2c], size: 0.13, many: 7 } },
  daisy: { height: [0.2, 0.38], stalks: 4, steps: 2, spread: 0.45, stalk: "|'!,", green: [0x5e7a3a, 0x4a6a30], size: 0.11, head: { letters: '*+*o', colors: [0xf6f0dc, 0xf2d86a, 0xffffff], size: 0.12, many: 1 } },
  bell: { height: [0.3, 0.52], stalks: 3, steps: 3, spread: 0.3, stalk: '|!li', green: [0x4e6e3c, 0x5e7e44], size: 0.12, head: { letters: 'VUwu', colors: [0x7f7ae0, 0x9a8cf0, 0x5f6cd0], size: 0.12, many: 2 } },
  butterbur: { height: [0.3, 0.55], stalks: 5, steps: 2, spread: 0.6, stalk: '|/\\!', green: [0x4c7a34, 0x5c8c3c], size: 0.14, head: { letters: '@O@Q', colors: [0x5f9a40, 0x6fae4a, 0x4e8638], size: 0.27, many: 1 } },
  fern: { height: [0.42, 0.75], stalks: 8, steps: 5, spread: 0.95, stalk: 'YvVy', green: [0x4f8a38, 0x64a044, 0x3f7430], size: 0.15 },
  reed: { height: [0.95, 1.6], stalks: 5, steps: 5, spread: 0.16, stalk: '|!|l', green: [0x8a9050, 0x6f7c40, 0xa39a5a], size: 0.24, head: { letters: '0&8%', colors: [0x7a4a28, 0x8f5a30], size: 0.17, many: 2 } },
  thistle: { height: [0.5, 0.9], stalks: 3, steps: 4, spread: 0.34, stalk: '|Y!y', green: [0x7a6a44, 0x8c7a4c], size: 0.17, head: { letters: '*%&*', colors: [0xb06a9a, 0xd8b070, 0x9a5a88], size: 0.15, many: 2 } },
  heather: { height: [0.22, 0.42], stalks: 9, steps: 3, spread: 0.65, stalk: "';%:", green: [0x9a5a7a, 0x7a4a66, 0xb8708c], size: 0.1 },
  sprout: { height: [0.3, 0.9], stalks: 1, steps: 4, spread: 0.05, stalk: '^A^A', green: [0x9a8a4a, 0x7f7a3c, 0xb09a58], size: 0.21 },
  cabbage: { height: [0.14, 0.2], stalks: 0, steps: 0, spread: 0, stalk: '|', green: [0x6f9a50, 0x86ae60], size: 0.13, mass: { r: 0.2, leaves: 26, letters: '@&@8' } },
  shrub: { height: [0.45, 0.85], stalks: 0, steps: 0, spread: 0, stalk: '|', green: [0x44682e, 0x567c36, 0x3a5a2a], size: 0.15, mass: { r: 0.62, leaves: 95, letters: '&%*8' } },
  autumnShrub: { height: [0.45, 0.85], stalks: 0, steps: 0, spread: 0, stalk: '|', green: [0xc8551c, 0xd98a24, 0xb03a1c], size: 0.15, mass: { r: 0.62, leaves: 95, letters: '&*%@' } },
  pineShrub: { height: [0.4, 0.8], stalks: 0, steps: 0, spread: 0, stalk: '|', green: [0x34523a, 0x2c4a38, 0x42604a], size: 0.15, mass: { r: 0.66, leaves: 95, letters: '*w%Y' } },
  snowShrub: { height: [0.4, 0.75], stalks: 0, steps: 0, spread: 0, stalk: '|', green: [0xdfe8f0, 0xb8c8d4, 0x4a6452], size: 0.14, mass: { r: 0.62, leaves: 95, letters: '*o%&' } },
  plum: { height: [0.6, 1.0], stalks: 5, steps: 5, spread: 0.5, stalk: '/|\\Y', green: [0x4a3430, 0x5a4038], size: 0.2, head: { letters: '*o*@', colors: [0xf08aa8, 0xffb8c8, 0xe05a80], size: 0.13, many: 5 } },
  charred: { height: [0.35, 0.8], stalks: 4, steps: 4, spread: 0.4, stalk: "|!/'", green: [0x2a2226, 0x3a2c2c, 0x1c181c], size: 0.17, head: { letters: "*'.*", colors: [0xff5a1c, 0x3a2c2c, 0x2a2226], size: 0.08, many: 1 } },
  litter: { height: [0, 0], stalks: 0, steps: 0, spread: 0, stalk: '&%*8', green: [], size: 0.13, flat: true },
};

/** Where a plant likes to stand. */
export type Ground = 'grass' | 'edge' | 'shore' | 'open' | 'trees';
export interface FloraPatch {
  kind: FloraName;
  count: number;
  on: Ground;
  /** Grow in groups of about this many. */
  group?: number;
  /** Only within this circle. Default: the whole place. */
  at?: readonly [x: number, z: number, r: number];
  colors?: number[];
}
