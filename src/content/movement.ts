/** How Toma moves. Metres, seconds, and frames at 60 per second. */
export const MOVE = {
  walk: 2.1, run: 5.4, crouch: 1.25, guard: 1.75, beam: 1.2,
  accelerate: 19, brake: 22, airControl: 4,
  turn: 13, turnRunning: 9,
  radius: 0.3, height: 1.75, stepUp: 0.42,
  gravity: 15, jump: 4.9, coyoteFrames: 5,
  /** Ground steeper than this (cosine) cannot be walked up. */
  steep: 0.66,
  /** Water deeper than this stops him. */
  wade: 1.1,
  dodge: { frames: 18, distance: 2.5, safeFrom: 3, safeTo: 12, chainFrames: 14 },
  roll: { frames: 32, distance: 4.1, safeFrom: 3, safeTo: 16 },
  climb: { reach: 0.75, lowest: 0.45, vault: 1.15, highest: 2.45, vaultFrames: 27, climbFrames: 40, perMetre: 14 },
  /** Hanging by the hands. Lengths from the fingers: down to his feet, and out to the middle of his body. */
  hang: {
    below: 1.92, out: 0.3, shimmy: 1.35,
    /** From the ground: how high the hands reach, with a small jump, and how far in front. */
    low: 1.25, high: 2.95, far: 0.95, grabFrames: 15,
    /** In the air the hands close on whatever passes this near. */
    air: 0.42, airFar: 0.62,
    /** Climbing on without letting go, and throwing himself. */
    reach: 1.25, leap: 2.7, reachFrames: 17, perMetre: 9,
    /** Frames he waits under a window before he climbs on. */
    listen: 26,
    back: { out: 4.7, up: 4.7 }, side: { along: 4.4, up: 3.6 }, swing: { out: 5.4, up: 4.9 },
  },
  /** On the run he goes over low things by himself. */
  freerun: { speed: 4, reach: 0.85 },
  /** Falls longer than this end in a roll or a heavy landing. */
  hardFall: 2.4, landFrames: 26,
  /** Falls longer than this hurt, this much for every metre more. */
  hurtFall: 6, hurtPerMetre: 9,
  /** Straw that he can reach with this speed is where he comes down. */
  softSpeed: 5.6,
  draw: 26, sheathe: 36, guardSwitch: 8,
  /** How fast the speed he came in with dies away once an attack takes over, per second. */
  coast: 13,
} as const;

/** Breath for running, dashing and jumping. Out of breath means no running until it is back to `ready`. */
export const STAMINA = {
  most: 100, run: 11, dodge: 20, roll: 14, jump: 10, heavy: 12,
  /** Seconds before it returns, and how fast per second: moving and standing. */
  after: 0.7, moving: 17, resting: 30, ready: 28,
} as const;

export const GUARDS = ['high', 'middle', 'low'] as const;
export type Guard = (typeof GUARDS)[number];
