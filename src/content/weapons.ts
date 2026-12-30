import { Bone, Extra } from '../actors/skeleton';
import type { PoseName } from '../actors/poses';
import type { Guard } from './movement';
import { sword, type Skill } from './moves';

export type Arms = 'sword' | 'daggers' | 'bow' | 'spear' | 'club' | 'nunchucks' | 'great';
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
  /** How much of an enemy's armour it goes through, 0 to 1. */
  pierce: number;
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
  ink: 'blue' | 'violet' | 'gold' | 'green' | 'teal' | 'orange' | 'steel';
}

export const WEAPONS: Record<Arms, Weapon> = {
  sword: {
    ink: 'blue', name: 'Long sword', note: 'three guards, reach and weight', combo: 3, pierce: 0,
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
    ink: 'violet', name: 'Twin daggers', hidden: true, note: 'fast and close, deadly from behind', combo: 4, pierce: 0.55,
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
    ink: 'green', name: 'Bow of the last watch', note: 'right mouse aims, hold left to pull, let go', hidden: true, combo: 1, pierce: 0.6,
    light: () => 'bowShove', heavy: () => 'bowShove', charged: () => 'bowShove',
    running: 'bowShove', jumping: 'jumping', counter: 'counter', side: 'sideCut', draw: 'bowShove', smoke: 'bowSmoke', silent: 'silent', finisher: 'finisher', ready: 'bowReady', cover: 'bowReady',
    skills: [
      { name: 'Three Geese', move: 'threeGeese', resolve: 1 },
      { name: 'Gate Breaker', move: 'gateBreaker', resolve: 1 },
      { name: 'Falling Stars', move: 'fallingStars', resolve: 2 },
    ],
    edges: [{ bone: Extra.bow, from: -0.5, to: 0.75 }],
  },
  spear: {
    ink: 'teal', name: 'Spear of the shore', hidden: true, note: 'the longest reach there is', combo: 3, pierce: 0.7,
    light: (_, n) => `lance${n}`, heavy: () => 'lanceHeavy', charged: () => 'lanceCharged',
    running: 'lanceRunning', jumping: 'lanceJumping', counter: 'lanceCounter', side: 'lanceSide', draw: 'lanceDraw', enter: 'lanceIn', smoke: 'lanceSmoke', silent: 'lanceSilent', finisher: 'lanceFinisher', ready: 'spearReady', cover: 'spearCover',
    skills: [
      { name: 'Rip Tide', move: 'ripTide', resolve: 1 },
      { name: 'Whirlpool', move: 'whirlpool', resolve: 1 },
      { name: 'Falling Mast', move: 'fallingMast', resolve: 2 },
    ],
    // The shaft hurts as well, or nobody could be hit who has come too close.
    edges: [{ bone: Extra.spear, from: 0.25, to: 1.55 }],
  },
  club: {
    ink: 'orange', name: 'Iron club', hidden: true, note: 'slow, and no armour helps against it', combo: 3, pierce: 1,
    light: (_, n) => `iron${n}`, heavy: () => 'ironHeavy', charged: () => 'ironCharged',
    running: 'ironRunning', jumping: 'ironJumping', counter: 'ironCounter', side: 'ironSide', draw: 'ironDraw', enter: 'ironIn', smoke: 'ironSmoke', silent: 'ironSilent', finisher: 'finisher', ready: 'clubReady', cover: 'block',
    skills: [
      { name: 'Shut Gate', move: 'shutGate', resolve: 1 },
      { name: 'Walking Hill', move: 'walkingHill', resolve: 1 },
      { name: 'Millstone', move: 'millstone', resolve: 2 },
    ],
    edges: [{ bone: Extra.club, from: 0.2, to: 0.97 }],
  },
  nunchucks: {
    ink: 'gold', name: 'Nunchucks', hidden: true, note: 'break balance, sweep a crowd', combo: 4, pierce: 0.9,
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
  great: {
    ink: 'steel', name: 'The headsman\'s blade', hidden: true, note: 'one cut for two men', combo: 3, pierce: 0.75,
    light: (_, n) => `great${n}`, heavy: () => 'greatHeavy', charged: () => 'greatCharged',
    running: 'greatRunning', jumping: 'greatJumping', counter: 'greatCounter', side: 'greatSide', draw: 'greatDraw', enter: 'greatIn', smoke: 'greatSmoke', silent: 'greatSilent', finisher: 'finisher', ready: 'guardHigh', cover: 'block',
    skills: [
      { name: 'Long Harvest', move: 'longHarvest', resolve: 1 },
      { name: 'Split Cedar', move: 'splitCedar', resolve: 1 },
      { name: 'Last Word', move: 'lastWord', resolve: 2 },
    ],
    edges: [{ bone: Extra.great, from: 0.16, to: 1.42 }],
  },
};
/** In the order the story gives them to him. His place in this row is the number of its key. */
export const ARMS = Object.keys(WEAPONS) as Arms[];
export const weaponKey = (a: Arms): `weapon${1 | 2 | 3 | 4 | 5 | 6 | 7}` => `weapon${(ARMS.indexOf(a) + 1) as 1}`;
