import type { TEXT_COLORS } from '../ui/textgrid';
import type { Emblem } from './emblems';

type Color = keyof typeof TEXT_COLORS;

/** The three ways an enemy strikes, side by side, and the one thing to press. `pad` is the same on a gamepad. */
export const STRIKES: readonly { name: string; color: Color; mark: boolean; press: string; pad: string; how: string }[] = [
  { name: 'no star', color: 'paper', mark: false, press: 'right', pad: 'LB', how: 'hold: block' },
  { name: 'yellow star', color: 'yellow', mark: true, press: 'right', pad: 'LB', how: 'tap as it closes: parry' },
  { name: 'red star', color: 'scarlet', mark: true, press: 'Q', pad: 'LT', how: 'dash. no block helps' },
];

/** A picture, what to press for it if anything, and as few words as will do. */
export interface Tile { sign: Emblem; press?: string; pad?: string; lines: readonly string[] }

export const LESSONS: readonly Tile[] = [
  { sign: 'guard', lines: ['too many blows', 'break any block'] },
  { sign: 'strike', press: 'F', pad: 'Y', lines: ['blue bar empty:', 'strike hard'] },
  { sign: 'duel', press: 'E', pad: 'B', lines: ['call one out, cut', 'when he moves'] },
  { sign: 'armour', lines: ['grey H: iron stops', 'the weapon you hold'] },
  { sign: 'daggers', press: '2', pad: 'pad', lines: ['change weapon after', 'a hit: a special blow'] },
];

export const ISLAND: readonly Tile[] = [
  { sign: 'mark', press: 'M', pad: 'View', lines: ['mark a place,', 'follow the blue light'] },
  { sign: 'coin', press: 'U', pad: 'Start', lines: ['coins buy', 'better steel'] },
  { sign: 'riceBall', press: 'R', pad: 'RB + A', lines: ['eat when hurt'] },
  { sign: 'shadow', press: 'C', pad: 'hold B', lines: ['from behind, unseen:', 'three times the harm'] },
  { sign: 'climb', press: 'E', pad: 'B', lines: ['ledges, ladders', 'and windows'] },
  { sign: 'chest', press: 'E', pad: 'B', lines: ['violet and gold', 'ones need a key'] },
  { sign: 'bow', press: '3', pad: 'pad', lines: ['aim right, pull left,', 'let go'] },
  { sign: 'nunchucks', press: 'Tab', pad: 'RT', lines: ['chests and strong men', 'hold new weapons'] },
];
