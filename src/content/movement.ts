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
  /** Falls longer than this end in a roll or a heavy landing. */
  hardFall: 2.4, landFrames: 26,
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
