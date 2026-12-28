export type ViewMode = 'explore' | 'run' | 'stealth' | 'duel' | 'group' | 'aim' | 'firstCut' | 'talk';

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
}

export const VIEWS: Record<ViewMode, ViewSetting> = {
  explore: { distance: 3.6, fov: 61, up: 1.42, side: 0.5, pitch: 0.16 },
  run: { distance: 4.4, fov: 67, up: 1.4, side: 0.4, pitch: 0.15 },
  stealth: { distance: 2.4, fov: 60, up: 0.98, side: 0.55, pitch: 0.1 },
  duel: { distance: 3.8, fov: 48, up: 1.2, side: 0.5, pitch: 0.15, swing: 0.34 },
  group: { distance: 5, fov: 55, up: 1.3, side: 0.35, pitch: 0.24, swing: 0.2 },
  aim: { distance: 1.5, fov: 50, up: 1.52, side: 0.48, pitch: 0.05 },
  firstCut: { distance: 2, fov: 46, up: 0.95, side: 0.5, pitch: 0.02, swing: 0.16 },
  talk: { distance: 1.6, fov: 17, up: 1.56, side: 0.32, pitch: 0.02, swing: 0.2 },
};

export const VIEW = {
  minPitch: -0.85, maxPitch: 1.2, radius: 0.2,
  /** Seconds without steering before the view drifts behind him, and how fast it does. */
  driftAfter: 1.1, drift: 1.15,
} as const;
