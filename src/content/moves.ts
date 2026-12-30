import type { ShotName } from './bow';
import { GUARDS, type Guard } from './movement';

/**
 * The three kinds of enemy attack.
 * White, a normal one: no mark. Block, parry or dodge.
 * Gold, a light one: a yellow asterisk. Turned at the right moment it hurts and stuns him who struck.
 * Red, a heavy one: a red asterisk. Goes through every guard, so it has to be dodged.
 */
export type Tell = 'white' | 'gold' | 'red';

/** One attack. Times are frames at 60 per second, distances metres. */
export interface Move {
  windup: number;
  active: number;
  recovery: number;
  health: number;
  posture: number;
  /** Longest step toward the target, and the distance he would like to strike from. */
  step: number;
  ideal: number;
  tell: Tell;
  /** Heavy blows stop time longer and knock people back. */
  heavy?: boolean;
  /** How far the target is pushed. */
  push: number;
  /** Frames of warning before the blow can land. */
  warn?: number;
  /** Which shape the body makes, when it is not the name of the move. */
  shape?: string;
  /** Goes through a block and breaks it. */
  breaks?: boolean;
  /** Reaches everyone this close, whatever the blade touches. */
  radius?: number;
  /** Cannot be interrupted. */
  firm?: boolean;
  /** Extra moments the same move can strike again, as frames of the move. */
  again?: readonly { from: number; to: number; health: number; posture: number }[];
  /** Which of his blades do the work. Only the first one, if nothing is said. */
  blades?: readonly number[];
  /** Turns once around himself while the blade can land. */
  spin?: boolean;
  /** A jump inside the attack: how fast upward. The blow falls as he lands. */
  leap?: number;
  /** Struck out of the air, out of a run, or out of the sheath. */
  out?: 'air' | 'run' | 'sheath';
  /** Lets something fly instead of striking. */
  shoot?: ShotName;
  /** Lets a smoke ball fall instead of striking. */
  smoke?: boolean;
  /** Passes through the target and ends behind it. */
  through?: number;
}

const cut = (windup: number, active: number, recovery: number, health: number, posture: number, more: Partial<Move> = {}): Move => ({ windup, active, recovery, health, posture, step: 0.75, ideal: 1.25, tell: 'white', push: 0.35, ...more });

/** SPEC 6.1, long sword. Every guard has its own set with the same numbers. */
const SWORD = {
  1: cut(10, 4, 14, 14, 8),
  2: cut(8, 4, 14, 14, 10),
  3: cut(14, 5, 22, 22, 16, { push: 0.7, step: 0.95 }),
  Heavy: cut(24, 5, 26, 30, 36, { heavy: true, push: 1.1, step: 1.2 }),
  Charged: cut(44, 6, 30, 48, 60, { heavy: true, push: 1.6, step: 1.5 }),
} as const;

const sets: Record<string, Move> = {};
for (const g of GUARDS) for (const [k, m] of Object.entries(SWORD)) sets[`${g}${k}`] = k === 'Charged' ? { ...m, shape: `${g}Heavy` } : m;
export const sword = (g: Guard, k: keyof typeof SWORD): string => `${g}${k}`;

export const MOVES: Record<string, Move> = {
  ...sets,
  running: cut(12, 5, 20, 24, 20, { out: 'run', step: 1.9, push: 0.8 }),
  jumping: cut(16, 6, 28, 34, 40, { out: 'air', heavy: true, push: 1, step: 0.5 }),
  counter: cut(6, 5, 16, 40, 40, { push: 0.8, step: 1.2 }),
  sideCut: cut(6, 5, 16, 26, 26, { push: 0.6, step: 1.3 }),
  drawCut: cut(13, 4, 18, 18, 14, { out: 'sheath', push: 0.5, step: 0.9 }),
  // Switch strikes: a weapon that is taken up in the middle of a combo comes in with a blow of its own.
  swordIn: cut(11, 6, 20, 26, 24, { step: 2.1, ideal: 1.2, push: 0.7 }),
  dagIn: cut(10, 6, 18, 30, 36, { step: 2.4, ideal: 0.9, push: 0.3, blades: [0, 1] }),
  chuckIn: cut(15, 5, 22, 20, 54, { step: 1.6, ideal: 0.95, push: 1, heavy: true }),
  // The left hand smashes a smoke ball at his feet.
  smoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true }),
  dagSmoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true }),
  chuckSmoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true, shape: 'smoke' }),
  bowSmoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true }),
  // Skills.
  crossingCut: cut(13, 7, 38, 24, 20, { step: 5.2, ideal: 0, through: 1.35, push: 0.1, firm: true, again: [{ from: 33, to: 38, health: 20, posture: 24 }] }),
  fallingLeaf: cut(36, 7, 24, 38, 90, { leap: 3.3, step: 2.9, ideal: 1.2, heavy: true, push: 1.2, breaks: true }),
  eightWinds: cut(15, 18, 24, 26, 34, { step: 0, heavy: true, push: 1.7, radius: 2.5, firm: true, spin: true }),
  firstCut: cut(3, 6, 60, 999, 999, { out: 'sheath', step: 9, ideal: 0, through: 1.6, push: 0, firm: true, heavy: true }),
  finisher: cut(16, 5, 66, 0, 0, { step: 0, push: 0, firm: true, heavy: true }),
  silent: cut(13, 4, 26, 32, 40, { step: 1.5, ideal: 0.85, push: 0.1 }),

  // Two daggers: quick and close, and four cuts of them are worth more than three of the sword.
  dag1: cut(7, 3, 10, 13, 8, { step: 0.95, ideal: 0.95, push: 0.2, blades: [0, 1] }),
  dag2: cut(6, 3, 10, 13, 9, { step: 0.9, ideal: 0.95, push: 0.2, blades: [0, 1] }),
  dag3: cut(7, 4, 11, 18, 12, { step: 0.9, ideal: 0.95, push: 0.25, blades: [0, 1] }),
  dag4: cut(10, 4, 16, 27, 20, { step: 1.2, ideal: 0.9, push: 0.7, blades: [0, 1] }),
  dagHeavy: cut(18, 5, 20, 34, 34, { heavy: true, step: 1.5, ideal: 0.95, push: 0.8, blades: [0, 1] }),
  dagCharged: cut(44, 6, 24, 58, 62, { heavy: true, step: 2.2, ideal: 0.95, push: 1.2, blades: [0, 1], shape: 'dagHeavy' }),
  dagRunning: cut(10, 5, 16, 26, 20, { out: 'run', step: 2.2, ideal: 0.9, push: 0.5, blades: [0, 1] }),
  dagJumping: cut(21, 8, 20, 38, 38, { out: 'air', heavy: true, step: 0.5, push: 0.7, blades: [0, 1] }),
  dagCounter: cut(5, 5, 14, 48, 42, { step: 1.3, ideal: 0.9, push: 0.6, blades: [0, 1] }),
  dagSide: cut(5, 4, 13, 32, 26, { step: 1.5, ideal: 0.9, push: 0.4, blades: [0, 1] }),
  dagDraw: cut(10, 4, 14, 20, 14, { out: 'sheath', step: 1, ideal: 0.95, push: 0.4, blades: [0, 1] }),
  dagSilent: cut(9, 4, 20, 44, 50, { step: 1.7, ideal: 0.75, push: 0.1, blades: [0, 1] }),
  twinCurrent: cut(9, 3, 58, 11, 9, { step: 1.1, ideal: 0.95, push: 0.02, firm: true, blades: [0, 1], again: [{ from: 18, to: 20, health: 11, posture: 9 }, { from: 25, to: 27, health: 11, posture: 9 }, { from: 32, to: 34, health: 11, posture: 9 }, { from: 39, to: 41, health: 11, posture: 9 }, { from: 49, to: 53, health: 16, posture: 40 }] }),
  crabClaw: cut(20, 5, 24, 30, 80, { step: 1.6, ideal: 0.95, push: 0.3, breaks: true, heavy: true, blades: [0, 1] }),
  vanishStep: cut(11, 7, 32, 22, 18, { step: 4.6, ideal: 0, through: 1.05, push: 0, firm: true, blades: [0, 1], again: [{ from: 30, to: 35, health: 50, posture: 40 }] }),

  // Two sticks and a chain: little blood, but nobody stays on his feet for long.
  chuck1: cut(9, 4, 12, 15, 21, { step: 0.95, ideal: 0.95, push: 0.35 }),
  chuck2: cut(8, 4, 12, 15, 22, { step: 0.9, ideal: 0.95, push: 0.35 }),
  chuck3: cut(8, 4, 13, 17, 24, { step: 0.9, ideal: 0.95, push: 0.4 }),
  chuck4: cut(13, 5, 20, 28, 42, { step: 1.1, ideal: 0.95, push: 0.9, heavy: true }),
  chuckHeavy: cut(23, 5, 23, 42, 72, { heavy: true, step: 1.3, ideal: 0.95, push: 1.2 }),
  chuckCharged: cut(44, 6, 28, 68, 117, { heavy: true, step: 1.7, ideal: 0.95, push: 1.7, shape: 'chuckHeavy' }),
  chuckRunning: cut(11, 5, 18, 30, 42, { out: 'run', step: 2, ideal: 0.95, push: 0.9 }),
  chuckJumping: cut(16, 6, 26, 46, 75, { out: 'air', heavy: true, step: 0.5, push: 1 }),
  chuckCounter: cut(6, 5, 16, 49, 84, { step: 1.2, ideal: 0.95, push: 1 }),
  chuckSide: cut(6, 5, 16, 34, 54, { step: 1.4, ideal: 0.95, push: 0.7 }),
  chuckDraw: cut(12, 4, 16, 23, 30, { out: 'sheath', step: 1, ideal: 0.95, push: 0.5 }),
  chuckSilent: cut(14, 4, 26, 49, 135, { step: 1.5, ideal: 0.85, push: 0.2, radius: 1.35 }),
  hailstorm: cut(10, 3, 52, 11, 18, { step: 1.2, ideal: 0.95, push: 0.02, firm: true, again: [{ from: 20, to: 22, health: 11, posture: 18 }, { from: 27, to: 29, health: 11, posture: 18 }, { from: 34, to: 36, health: 11, posture: 18 }, { from: 45, to: 49, health: 27, posture: 60 }] }),
  thunderSnap: cut(19, 5, 26, 38, 120, { step: 2.4, ideal: 1.0, push: 1.4, heavy: true, breaks: true }),
  millRace: cut(15, 26, 24, 30, 60, { step: 0, heavy: true, push: 1.6, radius: 2.3, firm: true }),
  // The spear of the shore: straight in, from where nobody can answer.
  lance1: cut(12, 5, 14, 21, 14, { step: 0.95, ideal: 1.95, push: 0.45, shape: 'spearThrust' }),
  lance2: cut(9, 4, 15, 21, 14, { step: 0.9, ideal: 1.95, push: 0.45, shape: 'spearSecond' }),
  lance3: cut(16, 6, 21, 34, 28, { step: 0.9, ideal: 1.7, push: 1, shape: 'spearSweep' }),
  lanceHeavy: cut(23, 5, 25, 46, 46, { heavy: true, step: 2.6, ideal: 1.95, push: 1.2, shape: 'spearLunge' }),
  lanceCharged: cut(44, 6, 30, 76, 80, { heavy: true, step: 3.8, ideal: 1.95, push: 1.8, breaks: true, shape: 'spearLunge' }),
  lanceRunning: cut(13, 5, 20, 34, 28, { out: 'run', step: 2.4, ideal: 1.95, push: 0.9, shape: 'spearThrust' }),
  lanceJumping: cut(16, 6, 28, 46, 48, { out: 'air', heavy: true, step: 0.5, push: 1, shape: 'spearFall' }),
  lanceCounter: cut(6, 5, 16, 58, 48, { step: 1.6, ideal: 1.9, push: 0.9, shape: 'spearSecond' }),
  lanceSide: cut(6, 5, 16, 38, 32, { step: 1.6, ideal: 1.9, push: 0.7, shape: 'spearSecond' }),
  lanceDraw: cut(14, 4, 18, 26, 20, { out: 'sheath', step: 1, ideal: 1.9, push: 0.6, shape: 'spearThrust' }),
  lanceIn: cut(13, 6, 20, 38, 32, { step: 2.4, ideal: 1.9, push: 0.8, shape: 'spearThrust' }),
  lanceSmoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true, shape: 'smoke' }),
  lanceSilent: cut(13, 4, 26, 52, 60, { step: 1.6, ideal: 1.7, push: 0.1, shape: 'spearSecond' }),
  ripTide: cut(18, 8, 30, 52, 50, { step: 5, ideal: 1.7, push: 1.3, firm: true, breaks: true, shape: 'spearLunge' }),
  whirlpool: cut(16, 18, 26, 42, 46, { step: 0, heavy: true, push: 1.7, radius: 2.9, firm: true, spin: true, shape: 'spearWheel' }),
  fallingMast: cut(38, 7, 28, 96, 110, { leap: 3.8, step: 3.6, ideal: 1.8, heavy: true, push: 1.5, breaks: true, firm: true, shape: 'spearFall' }),
  // The iron club: slow, and nothing that is hit stays where it was.
  iron1: cut(17, 6, 20, 36, 44, { step: 1, ideal: 1.3, push: 1.1, shape: 'clubSweep' }),
  iron2: cut(14, 6, 20, 36, 44, { step: 0.95, ideal: 1.3, push: 1.1, shape: 'clubReturn' }),
  iron3: cut(22, 5, 26, 60, 70, { heavy: true, step: 1.2, ideal: 1.3, push: 1.4, breaks: true, shape: 'clubSlam' }),
  ironHeavy: cut(30, 5, 28, 74, 90, { heavy: true, step: 1.4, ideal: 1.3, push: 1.6, breaks: true, shape: 'clubSlam' }),
  ironCharged: cut(44, 7, 34, 112, 130, { heavy: true, step: 2.6, ideal: 1.3, push: 2.2, breaks: true, firm: true, shape: 'clubCharge' }),
  ironRunning: cut(18, 6, 24, 52, 56, { out: 'run', heavy: true, step: 2.2, ideal: 1.3, push: 1.5, shape: 'clubCharge' }),
  ironJumping: cut(22, 6, 30, 66, 80, { out: 'air', heavy: true, step: 0.5, push: 1.4, breaks: true, shape: 'clubSlam' }),
  ironCounter: cut(9, 5, 18, 70, 80, { step: 1.3, ideal: 1.3, push: 1.3, shape: 'clubReturn' }),
  ironSide: cut(9, 5, 18, 48, 56, { step: 1.4, ideal: 1.3, push: 1.1, shape: 'clubReturn' }),
  ironDraw: cut(19, 5, 20, 38, 44, { out: 'sheath', step: 1, ideal: 1.3, push: 1, shape: 'clubSweep' }),
  ironIn: cut(20, 6, 22, 54, 70, { heavy: true, step: 2, ideal: 1.3, push: 1.2, shape: 'clubSlam' }),
  ironSmoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true, shape: 'smoke' }),
  ironSilent: cut(22, 5, 28, 56, 120, { step: 1.5, ideal: 1.1, push: 0.2, shape: 'clubSlam' }),
  shutGate: cut(24, 6, 28, 64, 120, { step: 1.6, ideal: 1.3, heavy: true, push: 1.8, radius: 2.3, breaks: true, firm: true, shape: 'clubSlam' }),
  walkingHill: cut(20, 9, 30, 70, 80, { step: 4.6, ideal: 1.2, heavy: true, push: 2.2, breaks: true, firm: true, shape: 'clubCharge' }),
  millstone: cut(18, 20, 30, 88, 110, { step: 0, heavy: true, push: 2.2, radius: 2.7, breaks: true, firm: true, spin: true, shape: 'clubMill' }),
  // The headsman's blade: wide, long and final.
  great1: cut(15, 5, 18, 38, 28, { step: 0.95, ideal: 1.6, push: 0.7, shape: 'middle1' }),
  great2: cut(13, 5, 18, 38, 28, { step: 0.95, ideal: 1.6, push: 0.7, shape: 'middle2' }),
  great3: cut(20, 6, 25, 62, 52, { heavy: true, step: 1.2, ideal: 1.6, push: 1.1, shape: 'high3' }),
  greatHeavy: cut(28, 6, 28, 82, 76, { heavy: true, step: 1.5, ideal: 1.6, push: 1.5, breaks: true, shape: 'highHeavy' }),
  greatCharged: cut(46, 7, 32, 134, 120, { heavy: true, step: 2.2, ideal: 1.6, push: 2, breaks: true, firm: true, shape: 'highHeavy' }),
  greatRunning: cut(15, 6, 22, 56, 46, { out: 'run', step: 2.2, ideal: 1.6, push: 1.1, shape: 'running' }),
  greatJumping: cut(17, 6, 30, 76, 74, { out: 'air', heavy: true, step: 0.5, push: 1.3, breaks: true, shape: 'jumping' }),
  greatCounter: cut(8, 5, 18, 84, 66, { step: 1.3, ideal: 1.6, push: 1.1, shape: 'counter' }),
  greatSide: cut(8, 5, 18, 56, 46, { step: 1.4, ideal: 1.6, push: 0.9, shape: 'sideCut' }),
  greatDraw: cut(19, 5, 20, 42, 32, { out: 'sheath', step: 1, ideal: 1.6, push: 0.8, shape: 'middle1' }),
  greatIn: cut(15, 6, 22, 58, 48, { step: 2.2, ideal: 1.6, push: 1, shape: 'swordIn' }),
  greatSmoke: cut(15, 2, 13, 0, 0, { step: 0, push: 0, blades: [], smoke: true, shape: 'smoke' }),
  greatSilent: cut(14, 4, 26, 72, 70, { step: 1.5, ideal: 1.2, push: 0.1, shape: 'silent' }),
  longHarvest: cut(17, 18, 26, 62, 58, { step: 0, heavy: true, push: 1.9, radius: 3.1, firm: true, spin: true, shape: 'eightWinds' }),
  splitCedar: cut(36, 7, 26, 96, 120, { leap: 3.3, step: 3, ideal: 1.5, heavy: true, push: 1.5, breaks: true, firm: true, shape: 'fallingLeaf' }),
  lastWord: cut(15, 7, 38, 70, 60, { step: 5.6, ideal: 0, through: 1.6, push: 0.1, firm: true, breaks: true, shape: 'crossingCut', again: [{ from: 35, to: 40, health: 70, posture: 60 }] }),
  // Swordsman.
  sabreSlash: cut(27, 5, 24, 21, 20, { warn: 15, step: 1.0, ideal: 1.2 }),
  sabreReturn: cut(20, 5, 28, 23, 22, { warn: 14, step: 0.9, ideal: 1.2 }),
  sabreChop: cut(44, 5, 38, 42, 46, { warn: 34, tell: 'red', heavy: true, push: 1.1, step: 1.3, ideal: 1.15 }),
  sabreLeap: cut(38, 6, 34, 26, 28, { warn: 26, tell: 'gold', step: 3.4, ideal: 1.15, push: 0.8 }),
  // Spearman.
  spearThrust: cut(29, 4, 26, 22, 20, { warn: 15, step: 0.9, ideal: 2.1, push: 0.5 }),
  spearSecond: cut(19, 4, 32, 20, 20, { warn: 13, step: 0.8, ideal: 2.1, push: 0.5 }),
  spearLunge: cut(44, 5, 40, 28, 32, { warn: 30, tell: 'gold', push: 1.1, step: 2.5, ideal: 2.05 }),
  spearDrive: cut(39, 5, 36, 25, 28, { warn: 27, tell: 'gold', push: 0.8, step: 1.2, ideal: 2.05, shape: 'spearThrust' }),
  spearHook: cut(36, 5, 32, 22, 26, { warn: 26, tell: 'gold', push: 1.2, step: 0.7, ideal: 0.95, blades: [1], shape: 'spearButt' }),
  spearSweep: cut(42, 7, 38, 32, 36, { warn: 34, tell: 'red', heavy: true, push: 0.7, step: 0.8, ideal: 1.85 }),
  spearWheel: cut(34, 18, 34, 26, 36, { warn: 28, tell: 'red', heavy: true, push: 1.3, step: 0, radius: 2.9, spin: true }),
  spearFall: cut(50, 6, 44, 42, 46, { leap: 4.3, warn: 38, tell: 'red', heavy: true, push: 1.4, step: 4.4, ideal: 1.9 }),
  // Veteran, Arslan.
  sabreSpin: cut(30, 16, 28, 22, 26, { warn: 24, tell: 'gold', push: 0.9, step: 0, radius: 2.15, spin: true }),
  sabreSweep: cut(38, 6, 36, 28, 32, { warn: 30, tell: 'red', heavy: true, push: 0.6, step: 1.1, ideal: 1.2 }),
  // Brute.
  clubSlam: cut(48, 5, 50, 48, 60, { warn: 38, tell: 'red', heavy: true, push: 1.5, step: 1.4, ideal: 1.35 }),
  clubSweep: cut(40, 6, 40, 30, 42, { warn: 30, tell: 'gold', push: 1.5, step: 0.9, ideal: 1.35 }),
  clubSwipe: cut(32, 6, 38, 24, 30, { warn: 17, push: 1.1, step: 0.8, ideal: 1.35, shape: 'clubSweep' }),
  clubCharge: cut(56, 7, 48, 40, 54, { warn: 44, tell: 'red', heavy: true, push: 2, step: 4, ideal: 1.3, firm: true }),
  // Masanari fights with what he taught.
  // Sorgan: two short knives.
  knifeOne: cut(23, 4, 18, 15, 13, { warn: 14, step: 1.1, ideal: 1, blades: [0, 1], shape: 'dag1' }),
  knifeTwo: cut(17, 4, 20, 15, 13, { warn: 12, step: 1, ideal: 1, blades: [0, 1], shape: 'dag2' }),
  knifeThree: cut(20, 4, 26, 20, 18, { warn: 14, step: 1.1, ideal: 1, blades: [0, 1], push: 0.5, shape: 'dag4' }),
  knifeCross: cut(34, 5, 32, 24, 28, { warn: 26, tell: 'gold', step: 2.2, ideal: 1, push: 0.8, blades: [0, 1], shape: 'dagHeavy' }),
  knifeDart: cut(36, 7, 36, 22, 24, { warn: 28, tell: 'gold', step: 5.6, ideal: 0, through: 1.15, push: 0.1, firm: true, blades: [0, 1], shape: 'vanishStep' }),
  knifeClaw: cut(42, 5, 38, 38, 44, { warn: 33, tell: 'red', heavy: true, step: 2, ideal: 1, push: 0.9, blades: [0, 1], shape: 'crabClaw' }),
  // Dorben: an oar.
  oarJab: cut(30, 5, 28, 20, 24, { warn: 16, step: 0.9, ideal: 2.1, push: 0.9, shape: 'spearThrust' }),
  oarSwing: cut(40, 7, 36, 28, 40, { warn: 30, tell: 'gold', step: 0.9, ideal: 1.9, push: 1.8, shape: 'spearSweep' }),
  oarHaft: cut(34, 5, 30, 20, 28, { warn: 25, tell: 'gold', step: 0.7, ideal: 0.95, push: 1.3, blades: [1], shape: 'spearButt' }),
  oarFlood: cut(42, 18, 38, 30, 44, { warn: 34, tell: 'red', heavy: true, step: 0, radius: 3.1, spin: true, push: 2, shape: 'spearWheel' }),
  oarMast: cut(54, 6, 48, 44, 54, { leap: 4.3, warn: 42, tell: 'red', heavy: true, step: 4.4, ideal: 1.9, push: 1.5, shape: 'spearFall' }),
  // The iron face: a club, and all the time in the world.
  malletSwipe: cut(34, 6, 34, 28, 34, { warn: 18, step: 0.9, ideal: 1.35, push: 1.2, shape: 'clubSweep' }),
  malletBack: cut(26, 6, 38, 28, 36, { warn: 16, step: 0.9, ideal: 1.35, push: 1.3, shape: 'clubReturn' }),
  malletHammer: cut(42, 5, 42, 34, 50, { warn: 32, tell: 'gold', step: 1.2, ideal: 1.35, push: 1.4, shape: 'clubSlam' }),
  malletFall: cut(56, 6, 52, 54, 70, { warn: 44, tell: 'red', heavy: true, step: 1.4, ideal: 1.35, radius: 2.5, push: 1.8, firm: true, shape: 'clubSlam' }),
  malletMarch: cut(52, 8, 46, 44, 56, { warn: 40, tell: 'red', heavy: true, step: 4.6, ideal: 1.3, push: 2.2, firm: true, shape: 'clubCharge' }),
  malletMill: cut(44, 20, 44, 38, 50, { warn: 36, tell: 'red', heavy: true, step: 0, radius: 2.7, spin: true, push: 2, firm: true, shape: 'clubMill' }),
  // Juntei: two sticks and a chain.
  chainOne: cut(23, 4, 18, 16, 20, { warn: 14, step: 1, ideal: 1.05, push: 0.5, shape: 'chuck1' }),
  chainTwo: cut(17, 4, 22, 16, 20, { warn: 12, step: 1, ideal: 1.05, push: 0.5, shape: 'chuck3' }),
  chainSnap: cut(35, 5, 32, 25, 38, { warn: 27, tell: 'gold', step: 3, ideal: 1.1, push: 1.1, shape: 'thunderSnap' }),
  chainThunder: cut(44, 5, 40, 44, 66, { warn: 34, tell: 'red', heavy: true, step: 1.6, ideal: 1.05, push: 1.5, shape: 'chuck4' }),
  chainStorm: cut(34, 26, 34, 30, 42, { warn: 28, tell: 'red', heavy: true, step: 0, radius: 2.4, push: 1.7, firm: true, shape: 'millRace' }),
  // Kharga: the great blade.
  axeWide: cut(34, 6, 30, 29, 28, { warn: 18, step: 1.1, ideal: 1.7, push: 0.8, shape: 'middle1' }),
  axeBack: cut(26, 6, 34, 29, 28, { warn: 16, step: 1, ideal: 1.7, push: 0.8, shape: 'middle2' }),
  axeRise: cut(38, 6, 36, 32, 36, { warn: 29, tell: 'gold', step: 1.2, ideal: 1.7, push: 1, shape: 'low2' }),
  axeStride: cut(42, 7, 42, 32, 36, { warn: 31, tell: 'gold', step: 6.2, ideal: 0, through: 1.6, push: 0.3, firm: true, shape: 'crossingCut' }),
  axeNeck: cut(54, 6, 48, 56, 60, { warn: 42, tell: 'red', heavy: true, step: 1.6, ideal: 1.65, push: 1.4, shape: 'highHeavy' }),
  axeLeap: cut(52, 7, 44, 48, 60, { leap: 3.6, warn: 41, tell: 'red', heavy: true, step: 3.8, ideal: 1.6, push: 1.4, shape: 'fallingLeaf' }),
  axeReaper: cut(42, 18, 38, 40, 46, { warn: 34, tell: 'red', heavy: true, step: 0, radius: 3.1, spin: true, firm: true, push: 1.8, shape: 'eightWinds' }),
  // Yesui: a long bow, and its two ends.
  heronShot: cut(50, 3, 32, 0, 0, { warn: 32, tell: 'gold', step: 0, shoot: 'steppe', shape: 'bowShot' }),
  heronNext: cut(33, 3, 34, 0, 0, { warn: 26, tell: 'gold', step: 0, shoot: 'steppe', shape: 'bowShot' }),
  heronIron: cut(76, 3, 42, 0, 0, { warn: 54, tell: 'red', step: 0, shoot: 'iron', shape: 'bowShot' }),
  heronWing: cut(30, 5, 28, 18, 24, { warn: 24, tell: 'gold', step: 1, ideal: 1, push: 2.2, shape: 'bowShove' }),
  heronStab: cut(42, 5, 36, 32, 38, { warn: 33, tell: 'red', heavy: true, step: 2, ideal: 1, push: 2.4, shape: 'bowShove' }),
  // Qadan: a short heavy blade, and a door.
  wallHack: cut(28, 5, 28, 26, 24, { warn: 16, step: 1, ideal: 1.05, blades: [0], shape: 'sabreSlash' }),
  wallBack: cut(22, 5, 32, 26, 26, { warn: 15, step: 1, ideal: 1.05, blades: [0], shape: 'sabreReturn' }),
  wallBash: cut(32, 6, 30, 22, 44, { warn: 25, tell: 'gold', step: 1.8, ideal: 0.95, push: 2, firm: true, blades: [1], shape: 'clayShove' }),
  wallCleave: cut(48, 6, 42, 48, 54, { warn: 37, tell: 'red', heavy: true, step: 1.5, ideal: 1.05, push: 1.3, blades: [0], shape: 'sabreChop' }),
  wallRush: cut(46, 10, 40, 38, 56, { warn: 36, tell: 'red', heavy: true, step: 4.8, ideal: 0.95, push: 2.6, firm: true, blades: [1], shape: 'clayShove' }),
  // Bayan: a lance with a banner.
  bannerThrust: cut(30, 5, 26, 24, 24, { warn: 16, step: 1, ideal: 2.3, push: 0.8, shape: 'spearThrust' }),
  bannerSecond: cut(22, 4, 30, 24, 24, { warn: 14, step: 1, ideal: 2.3, push: 0.8, shape: 'spearSecond' }),
  bannerSweep: cut(38, 7, 34, 30, 38, { warn: 29, tell: 'gold', step: 0.9, ideal: 2, push: 1.6, shape: 'spearSweep' }),
  bannerButt: cut(32, 5, 28, 22, 28, { warn: 24, tell: 'gold', step: 0.8, ideal: 0.95, push: 1.5, blades: [1], shape: 'spearButt' }),
  bannerRide: cut(42, 8, 40, 34, 36, { warn: 31, tell: 'gold', step: 6.4, ideal: 2, push: 1.4, firm: true, shape: 'spearLunge' }),
  bannerWheel: cut(42, 18, 38, 36, 44, { warn: 34, tell: 'red', heavy: true, step: 0, radius: 3.4, spin: true, push: 2, shape: 'spearWheel' }),
  bannerFall: cut(54, 6, 46, 50, 54, { leap: 4.6, warn: 42, tell: 'red', heavy: true, step: 4.8, ideal: 2, push: 1.6, shape: 'spearFall' }),
  captainOne: cut(24, 5, 22, 22, 20, { warn: 15, step: 1.1, ideal: 1.3, shape: 'middle1' }),
  captainTwo: cut(18, 5, 24, 22, 20, { warn: 13, step: 1, ideal: 1.3, shape: 'middle2' }),
  captainThree: cut(28, 5, 32, 30, 30, { warn: 18, step: 1.2, ideal: 1.3, shape: 'high3', push: 0.8 }),
  captainRise: cut(34, 6, 32, 26, 30, { warn: 26, tell: 'gold', step: 1.1, ideal: 1.25, shape: 'low2', push: 0.6 }),
  captainHeavy: cut(46, 5, 42, 46, 50, { warn: 36, tell: 'red', heavy: true, push: 1.4, step: 1.5, ideal: 1.3, shape: 'highHeavy' }),
  captainCross: cut(38, 7, 40, 26, 30, { warn: 28, tell: 'gold', step: 6.2, ideal: 0, through: 1.35, push: 0.2, firm: true, shape: 'crossingCut', again: [{ from: 58, to: 63, health: 20, posture: 26 }] }),
  captainLeaf: cut(48, 7, 40, 42, 60, { leap: 3.3, warn: 38, tell: 'red', heavy: true, push: 1.3, step: 3.6, ideal: 1.25, shape: 'fallingLeaf' }),
  captainWinds: cut(36, 18, 34, 30, 40, { warn: 30, tell: 'red', heavy: true, push: 1.6, step: 0, radius: 2.6, firm: true, spin: true, shape: 'eightWinds' }),
  spearButt: cut(17, 4, 24, 12, 16, { warn: 11, step: 0.5, ideal: 0.95, push: 1.7, blades: [1] }),
  // With the bow in his hand he shoves, and four skills of the string.
  bowShove: cut(12, 5, 18, 7, 26, { step: 1, ideal: 0.95, push: 1.9, heavy: true }),
  threeGeese: cut(30, 4, 24, 0, 0, { step: 0, shoot: 'goose', shape: 'bowShot' }),
  gateBreaker: cut(46, 4, 30, 0, 0, { step: 0, shoot: 'gate', shape: 'bowShot', firm: true }),
  fallingStars: cut(38, 4, 26, 0, 0, { step: 0, shoot: 'rain', shape: 'bowSky' }),
  // Men with bows. Every arrow is announced.
  steppeShot: cut(58, 3, 36, 0, 0, { warn: 34, tell: 'gold', step: 0, shoot: 'steppe', shape: 'bowShot' }),
  steppeNext: cut(36, 3, 36, 0, 0, { warn: 26, tell: 'gold', step: 0, shoot: 'steppe', shape: 'bowShot' }),
  steppeIron: cut(84, 3, 44, 0, 0, { warn: 56, tell: 'red', step: 0, shoot: 'iron', shape: 'bowShot' }),
  steppeShove: cut(28, 5, 28, 14, 18, { warn: 15, step: 0.8, ideal: 1, push: 1.7, shape: 'bowShove' }),
  // Men with pots of fire.
  clayLob: cut(62, 3, 40, 0, 0, { warn: 40, tell: 'red', step: 0, shoot: 'clay' }),
  // Anyone who leads men can also throw a stone.
  stoneThrow: cut(58, 3, 38, 0, 0, { warn: 40, tell: 'red', step: 0, shoot: 'stone' }),
  clayShove: cut(27, 5, 30, 12, 20, { warn: 24, tell: 'gold', step: 0.7, ideal: 0.85, push: 1.9 }),
};

export const total = (m: Move): number => m.windup + m.active + m.recovery;

/** SPEC 6.2 and the numbers it leaves open. */
export const COMBAT = {
  health: 100, posture: 100, resolve: 5,
  parry: { window: 9, perfect: 4, posture: 15,
    /** A yellow blow is announced: whoever answers the mark itself is in time. */
    marked: 18,
    /** What an attacker's own blow does to him when it is turned at the right moment. */
    harm: 12, perfectHarm: 26,
    /** An arrow sent back does this many times what it would have done. */
    returned: 2.4,
    perfectPosture: 35, resolve: 1, counterFrames: 34, recoil: 24, perfectRecoil: 42,
    /** Tapping again this soon only blocks, so hammering the key is no defence. */
    again: 18 },
  block: { angle: 1.25, broken: 50, push: 0.3, cost: 1 },
  broken: 70,
  /** A light attack that was parried leaves its owner helpless for three seconds, and hurts him this many times more. */
  stun: { frames: 180, harm: 1.5, end: 0.3 },
  /** Marked: so many frames before a red blow lands, its ring turns white. An earlier dash is safe too, but wins nothing. */
  dodge: { wide: 0.72, marked: 12, perfectFrom: 3, perfectTo: 7, resolve: 1, counterFrames: 34 },
  pause: { light: 3, heavy: 7, perfect: 9, block: 3, parry: 5 },
  /** Share of normal speed, and for how many simulated frames. */
  slow: { perfect: [0.34, 11], dodge: [0.45, 9], last: [0.28, 26], first: [0.2, 14] },
  rightGuard: 2,
  regen: { after: 66, perSecond: 17, guarding: 7 },
  heal: { frames: 40, at: 26, health: 35, resolve: 1 },
  swap: 14,
  flinch: 22, knock: 34, die: 96,
  /** After this many flinches in a row an enemy covers up. */
  flinchChain: 2,
  /** After this many a boss has had enough: he stands through the next blows and answers. */
  temper: { after: 2, frames: 58 },
  /** Frames after a blow's last active frame in which the next light attack, a dodge or a parry may begin. */
  chain: 3, cancel: 5,
  /** And from when walking on is enough to leave a light or a heavy attack. */
  walk: { light: 8, heavy: 15 },
  /** Extra frames before the next cut when a guard stopped this one. */
  bounce: 9,
  /** The next cut of a combo must start within this many frames of the last. */
  comboGap: 26,
  /** Frames at the start of an attack that can still be taken back. */
  regret: 5,
  /** So many frames before the blade meets anything it is too late for that. */
  falls: 3,
  charge: { hold: 18, from: 38, longest: 100 },
  finishReach: 2.6, finishGap: 1.12,
  /** Blows against someone who has not seen him: health and posture count this many times over. */
  unseen: { factor: 3, reach: 2.6 },
  /** A boss who has lost his balance takes this many times the harm, and can be ended below this share of health. */
  crit: 2.4, mercy: 0.2,
  assist: { reach: 3.6, angle: 1.35 },
} as const;

export interface Skill { name: string; move: string; resolve: number }

export const FIRST_CUT = {
  from: 3.6, to: 11, gap: 6.2,
  /** Frames to take the stance, then how long nothing happens. */
  settle: 84, wait: [80, 260], next: [34, 80],
  /** Frames to answer once he truly moves: first, second and third man. */
  window: [24, 20, 17],
  fakeChance: 0.5, fakeFrames: 26,
  most: 3, failHealth: 30,
} as const;
