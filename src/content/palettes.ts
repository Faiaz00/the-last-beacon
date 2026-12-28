/** Light and air for each mood. Colours are linear RGB, so values may pass 1. */
export type Rgb = [number, number, number];

export interface Mood {
  sun: Rgb;
  skyTop: Rgb;
  skyLow: Rgb;
  glow: Rgb;
  cloud: Rgb;
  cloudShade: Rgb;
  ambient: Rgb;
  bounce: Rgb;
  fog: Rgb;
  /** Sky disc: cosine of its size, and brightness. */
  disc: [number, number];
  stars: number;
}

export const MOODS = {
  sunset: {
    sun: [3.6, 1.75, 0.62], skyTop: [0.085, 0.09, 0.26], skyLow: [0.95, 0.42, 0.16], glow: [1.5, 0.62, 0.16],
    cloud: [1.25, 0.5, 0.24], cloudShade: [0.2, 0.12, 0.24], ambient: [0.2, 0.2, 0.42], bounce: [0.17, 0.1, 0.08],
    fog: [0.62, 0.32, 0.22], disc: [0.99935, 5], stars: 0,
  },
  moon: {
    sun: [0.62, 0.86, 1.3], skyTop: [0.006, 0.012, 0.035], skyLow: [0.03, 0.06, 0.13], glow: [0.2, 0.3, 0.46],
    cloud: [0.13, 0.19, 0.3], cloudShade: [0.012, 0.02, 0.045], ambient: [0.045, 0.075, 0.16], bounce: [0.015, 0.025, 0.05],
    fog: [0.028, 0.055, 0.115], disc: [0.99915, 9], stars: 0.55,
  },
  night: {
    sun: [0.2, 0.27, 0.46], skyTop: [0.004, 0.005, 0.02], skyLow: [0.02, 0.022, 0.06], glow: [0.06, 0.07, 0.13],
    cloud: [0.05, 0.05, 0.09], cloudShade: [0.007, 0.008, 0.022], ambient: [0.028, 0.034, 0.085], bounce: [0.012, 0.012, 0.024],
    fog: [0.014, 0.018, 0.05], disc: [0.99955, 4], stars: 0.8,
  },
  autumn: {
    sun: [2.9, 2.2, 1.35], skyTop: [0.13, 0.25, 0.46], skyLow: [0.6, 0.62, 0.6], glow: [0.75, 0.55, 0.3],
    cloud: [0.95, 0.88, 0.78], cloudShade: [0.32, 0.36, 0.44], ambient: [0.24, 0.32, 0.44], bounce: [0.15, 0.13, 0.08],
    fog: [0.46, 0.5, 0.5], disc: [0.9995, 6], stars: 0,
  },
  dawn: {
    sun: [2.0, 1.15, 0.95], skyTop: [0.05, 0.05, 0.17], skyLow: [0.6, 0.3, 0.32], glow: [1.0, 0.45, 0.25],
    cloud: [0.85, 0.42, 0.42], cloudShade: [0.14, 0.1, 0.22], ambient: [0.16, 0.16, 0.32], bounce: [0.1, 0.07, 0.09],
    fog: [0.36, 0.22, 0.3], disc: [0.9994, 5], stars: 0.15,
  },
  day: {
    sun: [3.0, 2.7, 2.2], skyTop: [0.1, 0.23, 0.52], skyLow: [0.55, 0.65, 0.74], glow: [0.6, 0.52, 0.36],
    cloud: [1.05, 1.02, 0.96], cloudShade: [0.36, 0.42, 0.52], ambient: [0.27, 0.36, 0.52], bounce: [0.17, 0.15, 0.1],
    fog: [0.46, 0.54, 0.62], disc: [0.9996, 7], stars: 0,
  },
} satisfies Record<string, Mood>;

export type MoodName = keyof typeof MOODS;

/** What the sky turns into when the sun is moved away from a place's own mood, by height in degrees. */
export const SUN_KEYS: [number, MoodName][] = [
  [-12, 'moon'],
  [-4, 'dawn'],
  [9, 'sunset'],
  [26, 'autumn'],
  [55, 'day'],
];
