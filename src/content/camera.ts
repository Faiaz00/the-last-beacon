export type ViewMode = 'explore' | 'run' | 'climb' | 'stealth' | 'duel' | 'group' | 'aim' | 'firstCut' | 'finish' | 'talk' | 'beacon' | 'title' | 'tale';

export interface ViewSetting {
  distance: number;
  /** Vertical field of view in degrees. */
  fov: number;
  /** Height of the point looked at, and how far the view sits to the right. */
  up: number;
  side: number;
  /** Resting tilt, positive looks down. */
  pitch: number;
  /** For views that hold two people: how far round from straight behind. */
  swing?: number;
  /** For the same views: how far from him toward the other one the view looks. */
  lean?: number;
}

export const VIEWS: Record<ViewMode, ViewSetting> = {
  explore: { distance: 3.6, fov: 61, up: 1.42, side: 0.5, pitch: 0.16 },
  run: { distance: 4.4, fov: 67, up: 1.4, side: 0.4, pitch: 0.15 },
  climb: { distance: 4.3, fov: 64, up: 1.35, side: 0.35, pitch: 0.02 },
  stealth: { distance: 2.4, fov: 60, up: 0.98, side: 0.55, pitch: 0.1 },
  duel: { distance: 3.8, fov: 48, up: 1.2, side: 0.45, pitch: 0.16, swing: 0.56 },
  group: { distance: 5, fov: 55, up: 1.3, side: 0.35, pitch: 0.25, swing: 0.38 },
  aim: { distance: 1.75, fov: 50, up: 1.5, side: 0.58, pitch: 0.05 },
  firstCut: { distance: 2.5, fov: 47, up: 1.0, side: 0.55, pitch: 0.03, swing: 0.62 },
  finish: { distance: 3.3, fov: 47, up: 1.05, side: 0.1, pitch: 0.12, swing: 0.95 },
  beacon: { distance: 7.5, fov: 64, up: 2.6, side: 0.4, pitch: -0.02 },
  title: { distance: 5.6, fov: 58, up: 1.7, side: -2.1, pitch: 0.1 },
  tale: { distance: 4.4, fov: 58, up: 1.75, side: 0.9, pitch: 0.1 },
  talk: { distance: 2.1, fov: 38, up: 1.22, side: 0.12, pitch: -0.05, swing: 0.62, lean: 0.8 },
};

export const VIEW = {
  /** The fastest the locked view turns, in radians per second. */
  whirl: 3.4,
  /** The same when a talk begins. */
  talk: 2.1,
  /** Aiming with a wall right behind him: how far beside him and above his eyes the lens is. */
  tight: { side: 0.3, up: 0.1 },
  minPitch: -0.85, maxPitch: 1.2, radius: 0.2,
  /** Seconds without steering before the view drifts behind him, and how fast it does. */
  driftAfter: 1.1, drift: 1.15,
  /** With several men close to him the view steps back, rises and looks down a little more. Counted within so many metres. */
  crowd: { within: 7, distance: 1.6, up: 0.28, tilt: 0.1 },
  /** Posts and thin trunks up to this half width open up instead of pushing the view in. */
  slim: 0.34,
  /** Height of a face above the feet, for talks. */
  face: 1.36,
  /** With a wall behind him: how far round the view may go in a fight, how high over his head, and the heights it tries when low eaves are in the way. */
  wall: { round: 1.25, over: 1.25, eaves: [1.25, 1.5, 1.75, 2, 2.3, 2.6] },
  /** Whoever stands in front of Toma, or right at the lens, loses this share of his letters. */
  thin: { before: 0.78, lens: 1 },
} as const;
