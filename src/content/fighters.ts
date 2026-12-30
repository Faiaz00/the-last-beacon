import { Bone, Extra } from '../actors/skeleton';
import type { Guard } from './movement';
import { CAPTAIN_KINDS, type CaptainName } from './captains';
import type { Arms, Edge } from './weapons';

/** A string of attacks: which moves, from how far, how often, and how long the later ones may be held back. */
export interface Plan {
  moves: readonly string[];
  from: number;
  to: number;
  weight: number;
  /** Frames the second and later moves hang in the air before they fall. */
  delay?: readonly [number, number];
}
/** What changes when a boss has lost enough. */
export interface Phase {
  /** Begins at or below this share of his health. */
  at: number;
  /** Said as it begins. */
  line: string;
  plans: readonly Plan[];
  patience: readonly [number, number];
}
export interface Kind {
  name: string;
  health: number;
  posture: number;
  /** Share of a plain cut his armour swallows. Danger lays more iron on him. */
  mail: number;
  /** Sword guard that beats this enemy. */
  weak: Guard | null;
  edges: readonly Edge[];
  /** Distance he keeps while he waits, near and far. */
  ring: readonly [number, number];
  plans: readonly Plan[];
  /** Frames between attacks. */
  patience: readonly [number, number];
  /** Chance to cover up, or to step back, when attacked from the front. */
  cover: number;
  back: number;
  /** Chance to answer at once after covering. */
  riposte: number;
  /** The attack he runs in with when he is called out. */
  rush: string;
  /** Share of a small blow that makes him flinch. Bosses shrug most of them off. */
  steady?: number;
  phases?: readonly Phase[];
  title?: string;
  /** Which of Toma's weapons his sounds like. */
  arms?: Arms;
  /** Shoots: how near he lets anybody come, and from how far he likes it best. */
  range?: readonly [number, number];
  /** Sees this many times as far as others. */
  eyes?: number;
  /** Learns the weapon that hurts him most and covers against it. */
  learns?: boolean;
}

export type KindName = 'toma' | 'swordsman' | 'spearman' | 'veteran' | 'brute' | 'archer' | 'thrower' | 'marksman' | 'naidan' | 'masanari' | 'arslan' | CaptainName;
const main = (from: number, to: number): Edge => ({ bone: Bone.weapon, from, to });

export const KINDS: Record<KindName, Kind> = {
  ...CAPTAIN_KINDS,
  toma: { name: 'Toma', health: 100, posture: 100, mail: 0, weak: null, edges: [main(0.16, 0.96)], ring: [0, 0], plans: [], patience: [0, 0], cover: 0, back: 0, rush: 'running', riposte: 0 },
  swordsman: {
    name: 'Swordsman', health: 60, posture: 105, mail: 0, weak: 'middle', edges: [main(0.14, 0.9)], ring: [2.5, 3.4],
    plans: [
      { moves: ['sabreSlash', 'sabreReturn'], from: 0, to: 2.5, weight: 5, delay: [6, 24] },
      { moves: ['sabreSlash'], from: 0, to: 2.5, weight: 2 },
      { moves: ['sabreChop'], from: 0, to: 2.6, weight: 3.6 },
      { moves: ['sabreLeap'], from: 1.2, to: 2.6, weight: 2.6 },
      { moves: ['sabreSlash', 'sabreReturn', 'sabreChop'], from: 0, to: 2.4, weight: 1.2, delay: [4, 14] },
      { moves: ['sabreLeap'], from: 2.6, to: 4.4, weight: 2 },
      { moves: ['sabreLeap', 'sabreReturn'], from: 2.6, to: 4.2, weight: 2.4, delay: [4, 18] },
    ],
    patience: [22, 62], cover: 0.66, back: 0.16, rush: 'sabreLeap', riposte: 0.62,
  },
  spearman: {
    name: 'Spearman', health: 58, posture: 95, mail: 0, weak: 'low', edges: [main(1.0, 1.69), main(-1.05, -0.5)], ring: [3.3, 4.3],
    plans: [
      { moves: ['spearThrust', 'spearSecond'], from: 1.7, to: 3.6, weight: 5, delay: [2, 18] },
      { moves: ['spearDrive'], from: 1.7, to: 3.6, weight: 4 },
      { moves: ['spearThrust', 'spearSecond', 'spearSweep'], from: 1.7, to: 3.4, weight: 1.2, delay: [2, 12] },
      { moves: ['spearSweep'], from: 0, to: 3.1, weight: 2.4 },
      { moves: ['spearLunge'], from: 2.2, to: 5, weight: 3.4 },
      { moves: ['spearButt'], from: 0, to: 1.75, weight: 4 },
      { moves: ['spearHook'], from: 0, to: 1.75, weight: 5 },
      { moves: ['spearButt', 'spearDrive'], from: 0, to: 1.75, weight: 4, delay: [4, 10] },
    ],
    patience: [28, 72], cover: 0.46, back: 0.4, rush: 'spearLunge', riposte: 0.55,
  },
  veteran: {
    name: 'Veteran', health: 96, posture: 140, mail: 0.25, weak: 'middle', edges: [main(0.14, 0.92)], ring: [2.3, 3.2],
    plans: [
      { moves: ['sabreSlash', 'sabreReturn', 'sabreSlash', 'sabreReturn'], from: 0, to: 2.4, weight: 3, delay: [0, 26] },
      { moves: ['sabreReturn', 'sabreChop'], from: 0, to: 2.5, weight: 3, delay: [2, 22] },
      { moves: ['sabreLeap', 'sabreReturn', 'sabreSpin'], from: 2.4, to: 4.4, weight: 3, delay: [2, 14] },
      { moves: ['sabreSpin'], from: 0, to: 2.4, weight: 1.4 },
      { moves: ['sabreSweep'], from: 0, to: 2.5, weight: 2 },
    ],
    patience: [16, 50], cover: 0.78, back: 0.14, rush: 'sabreLeap', riposte: 0.75, steady: 0.35, learns: true,
  },
  brute: {
    name: 'Brute', arms: 'club', health: 124, posture: 215, mail: 0.3, weak: 'high', edges: [main(0.3, 1.02)], ring: [2.6, 3.6],
    plans: [
      { moves: ['clubSlam'], from: 0, to: 2.9, weight: 1.8 },
      { moves: ['clubSwipe', 'clubSlam'], from: 0, to: 2.6, weight: 2.2, delay: [0, 16] },
      { moves: ['clubSwipe', 'clubSweep'], from: 0, to: 2.6, weight: 4, delay: [0, 14] },
      { moves: ['clubSwipe', 'clubSwipe'], from: 0, to: 2.6, weight: 1.6, delay: [0, 18] },
      { moves: ['clubSweep'], from: 0, to: 2.6, weight: 2.4 },
      { moves: ['clubCharge'], from: 2.8, to: 5.4, weight: 3 },
    ],
    patience: [34, 80], cover: 0, back: 0.05, rush: 'clubCharge', riposte: 0, steady: 0.9,
  },
  archer: {
    name: 'Archer', health: 46, posture: 72, mail: 0, weak: null, edges: [{ bone: Extra.bow, from: -0.6, to: 0.62 }], ring: [1.8, 2.8], range: [8, 17], eyes: 1.25,
    plans: [
      { moves: ['steppeShot'], from: 4.5, to: 27, weight: 5 },
      { moves: ['steppeShot', 'steppeNext'], from: 5, to: 24, weight: 3, delay: [0, 26] },
      { moves: ['steppeIron'], from: 8, to: 28, weight: 1.6 },
      { moves: ['steppeShove'], from: 0, to: 2.4, weight: 5 },
      { moves: ['steppeShove', 'steppeNext'], from: 0, to: 2.4, weight: 3, delay: [0, 10] },
    ],
    patience: [44, 120], cover: 0, back: 0.5, rush: 'steppeShove', riposte: 0,
  },
  thrower: {
    name: 'Fire thrower', health: 64, posture: 96, mail: 0.1, weak: null, edges: [{ bone: Bone.handL, from: -0.2, to: 0.05 }], ring: [1.8, 2.8], range: [6.5, 12.5],
    plans: [
      { moves: ['clayLob'], from: 4, to: 17, weight: 5 },
      { moves: ['clayLob', 'clayLob'], from: 5, to: 15, weight: 2, delay: [0, 18] },
      { moves: ['clayShove'], from: 0, to: 2.4, weight: 5 },
    ],
    patience: [70, 150], cover: 0, back: 0.5, rush: 'clayShove', riposte: 0, steady: 0.8,
  },
  marksman: {
    name: 'Marksman of the Banner', health: 108, posture: 150, mail: 0.2, weak: null, edges: [{ bone: Extra.bow, from: -0.6, to: 0.62 }], ring: [1.8, 2.8], range: [10, 22], eyes: 1.45, steady: 0.5,
    plans: [
      { moves: ['steppeShot', 'steppeNext', 'steppeNext'], from: 5, to: 28, weight: 4, delay: [0, 30] },
      { moves: ['steppeNext', 'steppeIron'], from: 7, to: 28, weight: 3, delay: [0, 12] },
      { moves: ['steppeIron'], from: 8, to: 30, weight: 2.4 },
      { moves: ['steppeShove', 'steppeShove'], from: 0, to: 2.4, weight: 4, delay: [0, 12] },
      { moves: ['steppeShove', 'steppeIron'], from: 0, to: 2.4, weight: 3, delay: [0, 8] },
    ],
    patience: [30, 80], cover: 0, back: 0.6, rush: 'steppeShove', riposte: 0,
  },
  naidan: {
    name: 'Naidan', title: 'the Spear on the Shore', health: 720, posture: 270, mail: 0.12, weak: 'low', edges: [main(1.0, 2.05), main(-1.05, -0.5)], ring: [3.4, 4.6],
    plans: [
      { moves: ['spearThrust', 'spearSecond'], from: 1.7, to: 4, weight: 4, delay: [0, 20] },
      { moves: ['spearThrust', 'spearDrive'], from: 1.7, to: 4, weight: 4, delay: [0, 14] },
      { moves: ['spearSweep'], from: 0, to: 3.4, weight: 3.6 },
      { moves: ['spearLunge'], from: 2.8, to: 5.6, weight: 4 },
      { moves: ['spearButt', 'spearSweep'], from: 0, to: 1.8, weight: 3, delay: [0, 8] },
      { moves: ['spearHook'], from: 0, to: 1.8, weight: 6 },
    ],
    patience: [34, 80], cover: 0.42, back: 0.24, rush: 'spearLunge', riposte: 0.7, steady: 0.8,
    phases: [
      { at: 0.66, line: 'The tide is on my side, little lord.', patience: [20, 54], plans: [
        { moves: ['spearThrust', 'spearSecond', 'spearDrive'], from: 1.7, to: 4, weight: 5, delay: [0, 22] },
        { moves: ['spearWheel', 'spearThrust'], from: 0, to: 3.6, weight: 4, delay: [0, 12] },
        { moves: ['spearLunge', 'spearSweep'], from: 2.6, to: 5.6, weight: 4, delay: [0, 14] },
        { moves: ['spearButt', 'spearWheel'], from: 0, to: 1.8, weight: 3, delay: [0, 6] },
        { moves: ['spearHook', 'spearThrust'], from: 0, to: 2, weight: 6, delay: [0, 12] },
      ] },
      { at: 0.33, line: 'Good. Now we both stand in it.', patience: [12, 44], plans: [
        { moves: ['spearFall', 'spearDrive'], from: 2.2, to: 6, weight: 4, delay: [0, 10] },
        { moves: ['spearThrust', 'spearSecond', 'spearDrive', 'spearWheel'], from: 1.7, to: 4, weight: 5, delay: [0, 16] },
        { moves: ['spearLunge', 'spearSecond'], from: 2.2, to: 5.6, weight: 4, delay: [0, 10] },
        { moves: ['spearWheel', 'spearThrust'], from: 0, to: 3.6, weight: 3.4, delay: [0, 8] },
        { moves: ['spearButt', 'spearHook', 'spearSecond'], from: 0, to: 1.8, weight: 7, delay: [0, 6] },
      ] },
    ],
  },
  masanari: {
    name: 'Kuga Masanari', title: 'the Captain who Lived', health: 520, posture: 270, mail: 0.15, weak: 'middle', edges: [main(0.16, 1.0)], ring: [2.4, 3.4],
    plans: [
      { moves: ['captainOne', 'captainTwo'], from: 0, to: 2.6, weight: 4, delay: [0, 26] },
      { moves: ['captainOne', 'captainTwo', 'captainRise'], from: 0, to: 2.6, weight: 4, delay: [0, 18] },
      { moves: ['captainRise'], from: 0, to: 2.6, weight: 2.4 },
      { moves: ['captainHeavy'], from: 0, to: 2.8, weight: 2.6 },
      { moves: ['captainCross'], from: 2.4, to: 6, weight: 3 },
    ],
    patience: [36, 90], cover: 0.8, back: 0.14, rush: 'captainCross', riposte: 0.75, steady: 0.75,
    phases: [
      { at: 0.66, line: 'I taught you that one. Watch the rest of it.', patience: [28, 70], plans: [
        { moves: ['captainOne', 'captainTwo', 'captainThree'], from: 0, to: 2.6, weight: 3, delay: [0, 24] },
        { moves: ['captainLeaf'], from: 1.6, to: 4.6, weight: 2.4 },
        { moves: ['captainCross', 'captainTwo'], from: 1.7, to: 6, weight: 5, delay: [0, 14] },
        { moves: ['captainRise', 'captainHeavy'], from: 0, to: 2.6, weight: 3, delay: [0, 20] },
        { moves: ['captainTwo', 'captainRise'], from: 0, to: 2.6, weight: 3, delay: [0, 22] },
      ] },
      { at: 0.33, line: 'Thirty-one men, Toma. Count them.', patience: [20, 56], plans: [
        { moves: ['captainWinds', 'captainThree'], from: 0, to: 2.8, weight: 3, delay: [0, 12] },
        { moves: ['captainCross', 'captainCross'], from: 1.7, to: 6.5, weight: 4, delay: [0, 12] },
        { moves: ['captainOne', 'captainTwo', 'captainRise', 'captainThree'], from: 0, to: 2.6, weight: 4, delay: [0, 18] },
        { moves: ['captainLeaf', 'captainTwo'], from: 1.6, to: 4.6, weight: 3, delay: [0, 10] },
      ] },
    ],
  },
  arslan: {
    name: 'Arslan Noyan', title: 'Commander of the Vanguard', health: 820, posture: 340, mail: 0.2, weak: 'high', edges: [main(0.14, 0.96)], ring: [2.6, 3.8], learns: true,
    plans: [
      { moves: ['sabreSlash', 'sabreReturn', 'sabreChop'], from: 0, to: 2.6, weight: 4, delay: [0, 26] },
      { moves: ['sabreSpin', 'sabreReturn'], from: 0, to: 2.6, weight: 3, delay: [0, 14] },
      { moves: ['sabreLeap', 'sabreReturn'], from: 2.6, to: 4.8, weight: 4, delay: [0, 16] },
      { moves: ['sabreSweep'], from: 0, to: 2.6, weight: 2.4 },
    ],
    patience: [30, 78], cover: 0.72, back: 0.2, rush: 'sabreLeap', riposte: 0.8, steady: 0.8,
    phases: [
      { at: 0.66, line: 'You favour that hand. I will take it from you.', patience: [24, 62], plans: [
        { moves: ['sabreSlash', 'sabreReturn', 'sabreSpin'], from: 0, to: 2.6, weight: 4, delay: [0, 24] },
        { moves: ['sabreLeap', 'sabreChop'], from: 2.4, to: 4.8, weight: 4, delay: [0, 18] },
        { moves: ['sabreSweep', 'sabreReturn'], from: 0, to: 2.6, weight: 3, delay: [0, 12] },
        { moves: ['captainCross'], from: 3.2, to: 6.4, weight: 3 },
      ] },
      { at: 0.33, line: 'Light it, then. If you can still stand.', patience: [16, 48], plans: [
        { moves: ['sabreSpin', 'sabreSpin', 'sabreChop'], from: 0, to: 2.7, weight: 4, delay: [0, 12] },
        { moves: ['captainCross', 'sabreSweep'], from: 2.6, to: 6.4, weight: 4, delay: [0, 10] },
        { moves: ['sabreSlash', 'sabreReturn', 'sabreSlash', 'sabreReturn', 'sabreChop'], from: 0, to: 2.6, weight: 4, delay: [0, 14] },
        { moves: ['sabreLeap', 'sabreSpin'], from: 2.4, to: 5, weight: 4, delay: [0, 10] },
      ] },
    ],
  },
};

/** How hard the world is. Attackers is how many may strike at the same time. */
export const DIFFICULTY = { attackers: 2, gap: 50, damage: 1, /** Frames between one shot and the next, whoever shoots. */ shots: 120, /** Frames without a new shot once he was hit. */ breath: 40, /** Frames between an arrow and any other blow. */ apart: 32, /** Frames without a new attack by anybody else once he was hit. */ rally: 40, /** Frames between the blows of two men. */ between: 16, /** Frames after a hit in which only the man who landed it can hurt him again. */ spared: 32 } as const;

/** What he may choose: what a blow takes from him, how long they wait between attacks, and how many frames longer a parry counts. */
export interface Trial { hurt: number; wait: number; grace: number; follows?: boolean }
export const TRIALS: readonly Trial[] = [{ hurt: 0.6, wait: 1.35, grace: 4 }, { hurt: 1, wait: 1, grace: 0 }, { hurt: 1.35, wait: 0.75, grace: -2, follows: true }];

/** How a captain deals with somebody he cannot reach: how near he comes, how far he throws, how long he waits first, and between two stones. */
export const SIEGE = { from: 8, to: 12, far: 19, after: 50, every: [110, 190] } as const;

/** What a man who has not noticed him can see and hear, in metres. */
export const SENSES = {
  sight: 15, crouched: 7, grass: 2.2, angle: 1.05, near: 1.3,
  run: 8, walk: 3.4, creep: 0.8,
  /** Seconds to be sure at the closest and at the farthest. */
  quick: 0.35, slow: 2.2, forget: 4, warn: 9,
} as const;
