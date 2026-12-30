import { Bone, Extra } from '../actors/skeleton';
import type { PoseName } from '../actors/poses';
import type { Guard } from './movement';
import { sword, type Skill } from './moves';

export type Arms = 'sword' | 'daggers' | 'bow' | 'nunchucks';
/** A stretch of a weapon that hurts, in metres along the bone that carries it. */
export interface Edge {
  bone: number;
  from: number;
  to: number;
}
export interface Weapon {
  name: string;
  note: string;
  /** Not his until he finds it. */
  hidden?: boolean;
  /** Hits in a full combo. */
  combo: number;
  light(guard: Guard, n: number): string;
  heavy(guard: Guard): string;
  charged(guard: Guard): string;
  running: string;
  jumping: string;
  counter: string;
  side: string;
  draw: string;
  /** How he throws a smoke ball with it in his hand. */
  smoke: string;
  /** The blow it comes in with when he changes to it after a hit. */
  enter?: string;
  silent: string;
  /** Shape of the move that ends someone who has lost his balance. */
  finisher: string;
  /** Fighting stance and block, for weapons without the three guards. */
  ready?: PoseName;
  cover?: PoseName;
  skills: readonly Skill[];
  edges: readonly Edge[];
  /** The colour that stands for it on screen. */
  ink: 'blue' | 'violet' | 'gold' | 'green';
}

export const WEAPONS: Record<Arms, Weapon> = {
  sword: {
    ink: 'blue', name: 'Long sword', note: 'three guards, reach and weight', combo: 3,
    light: (g, n) => sword(g, n as 1 | 2 | 3), heavy: (g) => sword(g, 'Heavy'), charged: (g) => sword(g, 'Charged'),
    running: 'running', jumping: 'jumping', counter: 'counter', side: 'sideCut', draw: 'drawCut', enter: 'swordIn', smoke: 'smoke', silent: 'silent', finisher: 'finisher',
    skills: [
      { name: 'Crossing Cut', move: 'crossingCut', resolve: 1 },
      { name: 'Falling Leaf', move: 'fallingLeaf', resolve: 1 },
      { name: 'Eight Winds', move: 'eightWinds', resolve: 2 },
    ],
    edges: [{ bone: Bone.weapon, from: 0.16, to: 0.96 }],
  },
  daggers: {
    ink: 'violet', name: 'Twin daggers', hidden: true, note: 'fast and close, deadly from behind', combo: 4,
    light: (_, n) => `dag${n}`, heavy: () => 'dagHeavy', charged: () => 'dagCharged',
    running: 'dagRunning', jumping: 'dagJumping', counter: 'dagCounter', side: 'dagSide', draw: 'dagDraw', enter: 'dagIn', smoke: 'dagSmoke', silent: 'dagSilent', finisher: 'dagFinisher', ready: 'daggerReady', cover: 'daggerCover',
    skills: [
      { name: 'Twin Current', move: 'twinCurrent', resolve: 1 },
      { name: 'Crab Claw', move: 'crabClaw', resolve: 1 },
      { name: 'Vanish Step', move: 'vanishStep', resolve: 2 },
    ],
    edges: [{ bone: Extra.daggerR, from: 0.08, to: 0.47 }, { bone: Extra.daggerL, from: 0.08, to: 0.47 }],
  },
  bow: {
    ink: 'green', name: 'Bow of the last watch', note: 'right mouse aims, hold left to pull, let go', hidden: true, combo: 1,
    light: () => 'bowShove', heavy: () => 'bowShove', charged: () => 'bowShove',
    running: 'bowShove', jumping: 'jumping', counter: 'counter', side: 'sideCut', draw: 'bowShove', smoke: 'bowSmoke', silent: 'silent', finisher: 'finisher', ready: 'bowReady', cover: 'bowReady',
    skills: [
      { name: 'Three Geese', move: 'threeGeese', resolve: 1 },
      { name: 'Gate Breaker', move: 'gateBreaker', resolve: 1 },
      { name: 'Falling Stars', move: 'fallingStars', resolve: 2 },
    ],
    edges: [{ bone: Extra.bow, from: -0.5, to: 0.75 }],
  },
  nunchucks: {
    ink: 'gold', name: 'Nunchucks', hidden: true, note: 'break balance, sweep a crowd', combo: 4,
    light: (_, n) => `chuck${n}`, heavy: () => 'chuckHeavy', charged: () => 'chuckCharged',
    running: 'chuckRunning', jumping: 'chuckJumping', counter: 'chuckCounter', side: 'chuckSide', draw: 'chuckDraw', enter: 'chuckIn', smoke: 'chuckSmoke', silent: 'chuckSilent', finisher: 'chuckFinisher', ready: 'chuckReady', cover: 'chuckCover',
    skills: [
      { name: 'Hailstorm', move: 'hailstorm', resolve: 1 },
      { name: 'Thunder Snap', move: 'thunderSnap', resolve: 1 },
      { name: 'Mill Race', move: 'millRace', resolve: 2 },
    ],
    // From the chain to the end of the flying stick.
    edges: [{ bone: Extra.stickB, from: 0.08, to: 0.5 }],
  },
};
/** In the order the story gives them to him. His place in this row is the number of its key. */
export const ARMS = Object.keys(WEAPONS) as Arms[];
export const weaponKey = (a: Arms): `weapon${1 | 2 | 3 | 4 | 5 | 6 | 7}` => `weapon${(ARMS.indexOf(a) + 1) as 1}`;
