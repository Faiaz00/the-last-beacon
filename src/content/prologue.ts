import type { PlaceId } from './places';

/** One picture of how it began: where, how he stands there, and what is written over it. */
export interface Picture {
  at: PlaceId;
  seconds: number;
  /** Where he stands, and which way he looks. */
  x: number;
  z: number;
  heading: number;
  /** The view, against the way he looks, and how fast it wanders. */
  turn: number;
  drift: number;
  /** He walks ahead, with a blade in his hand. */
  walks?: boolean;
  /** Camps that are there. Nobody else is. */
  foes?: readonly number[];
  /** Seconds, and what is said in them. */
  lines: readonly (readonly [from: number, to: number, text: string, color?: 'paper' | 'gold' | 'red'])[];
}

/** The morning the fire was not lit. Shown once, before the first night. */
export const PROLOGUE: readonly Picture[] = [
  {
    at: 'beacon', seconds: 9.5, x: 0.4, z: -1.2, heading: Math.PI, turn: 0.45, drift: 0.03,
    lines: [[0.6, 4.6, 'Tsushima, 5 November 1274', 'gold'], [1.8, 4.6, 'Toma guards a signal fire.'], [5, 9.3, 'If enemy ships come, he must light it.'], [6.4, 9.3, 'Then the next island is warned.']],
  },
  {
    at: 'harbour', seconds: 7, x: 0.5, z: 5.5, heading: Math.PI, turn: -0.5, drift: 0.04,
    lines: [[0.6, 6.8, 'The ships came.', 'red'], [2.4, 6.8, 'He saw his lord ride out to meet them, and left the fire to fight beside him.']],
  },
  {
    at: 'shallows', seconds: 8, x: 0, z: -12.5, heading: 0, turn: 0.5, drift: -0.03, walks: true, foes: [0],
    lines: [[0.6, 7.8, 'The battle was lost by noon.', 'red'], [2.6, 7.8, 'Nobody lit the fire.'], [4.6, 7.8, 'On Iki, nobody knows what is coming.']],
  },
  {
    at: 'yard', seconds: 7, x: 0, z: 2, heading: 0.6, turn: 2.7, drift: 0.03,
    lines: [[0.6, 6.8, 'He woke among the dead.'], [2.6, 6.8, 'In eight nights the fleet sails on to Iki.'], [4.2, 6.8, 'One beacon is still standing.', 'gold']],
  },
];
