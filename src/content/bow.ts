/** Everything that is shot or thrown, by him and at him. */
export type ShotName = 'arrow' | 'goose' | 'gate' | 'rain' | 'steppe' | 'iron' | 'clay';

export interface Shot {
  /** Metres per second at the weakest and at the fullest pull. */
  speed: readonly [number, number];
  /** What it does to whoever it hits, weakest and fullest. */
  health: readonly [number, number];
  posture: readonly [number, number];
  /** Pull of the ground. Arrows are light, a pot is not. */
  drop: number;
  push: number;
  heavy?: boolean;
  /** Goes on through the first body. */
  through?: boolean;
  /** Breaks where it lands and cannot be used again. */
  frail?: boolean;
  /** Harm to a head, times this. */
  head: number;
  /** Seconds in the air for things that are thrown in a high arc. */
  lob?: number;
  /** Bursts: how far around, and the fire it leaves, with harm twice a second. */
  burst?: { reach: number; fire: { seconds: number; reach: number; harm: number } };
  /** Colour of its trail. */
  ink: 'steel' | 'gold' | 'red' | 'ember';
}

export const SHOTS: Record<ShotName, Shot> = {
  arrow: { speed: [24, 52], health: [9, 35], posture: [8, 28], drop: 6, push: 0.35, head: 1.9, ink: 'steel' },
  // Three beside each other.
  goose: { speed: [44, 44], health: [22, 22], posture: [22, 22], drop: 6, push: 0.5, head: 1.5, frail: true, ink: 'gold' },
  // One that no body stops.
  gate: { speed: [64, 64], health: [58, 58], posture: [95, 95], drop: 2, push: 1.8, head: 1.6, heavy: true, through: true, frail: true, ink: 'gold' },
  // Falls out of the sky.
  rain: { speed: [30, 30], health: [16, 16], posture: [20, 20], drop: 9, push: 0.2, head: 1.3, frail: true, ink: 'gold' },
  steppe: { speed: [27, 27], health: [17, 17], posture: [20, 20], drop: 6, push: 0.4, head: 1, ink: 'gold' },
  iron: { speed: [44, 44], health: [30, 30], posture: [40, 40], drop: 3, push: 1.1, head: 1, heavy: true, ink: 'red' },
  clay: { speed: [12, 12], health: [24, 24], posture: [40, 40], drop: 13, push: 1.3, head: 1, heavy: true, lob: 1.15, burst: { reach: 1.9, fire: { seconds: 4.2, reach: 1.45, harm: 4 } }, ink: 'ember' },
};

export const BOW = {
  /** Frames to the full pull, and to put the next arrow on the string. */
  draw: 44, load: 24,
  /** A tap still pulls this far. */
  least: 0.34,
  /** Frames the bow stays up after a shot. */
  rest: 26,
  /** How far he can be helped: metres for a quick shot, and angles for it and for a careful one. */
  far: 32, wide: 0.6, near: 0.05,
  /** Share of a runner's way that is thought of beforehand. */
  lead: 0.9,
  /** How far ahead a glance through the crosshair looks for something to hit. */
  sight: 80,
} as const;

/** What the quiver holds, what it starts with, and what he always finds again on arriving somewhere. */
export const QUIVER = { most: 16, start: 12, least: 6, bundle: 5, cost: 12, reach: 1.15 } as const;

/** Arrows that lie or stick about stay this many seconds, and never more than so many at once. */
export const SPENT = { seconds: 90, most: 30 } as const;

/** Rain out of one shot: how many, how wide, how long it falls. */
export const RAIN = { count: 12, wide: 2.3, over: 44, high: 13, after: 26 } as const;
