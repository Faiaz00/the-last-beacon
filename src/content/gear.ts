import type { Emblem } from './emblems';
import type { KindName } from './fighters';
import { WEAPONS, type Arms } from './weapons';

/** Everything that can be made better, in the order the menu shows it. */
export const GEAR_NAMES = ['sword', 'daggers', 'bow', 'spear', 'club', 'nunchucks', 'great', 'armour', 'guard'] as const;
export type GearName = (typeof GEAR_NAMES)[number];
/** Better than this is not made on Tsushima. */
export const TOP = 4;

/** Share of extra harm a weapon does per level, share of harm armour keeps off, and health it adds. */
export const GAIN = { weapon: 0.22, armour: 0.125, health: 12 } as const;

export interface Ward {
  /** What his block takes before it breaks, and seconds until he can hold one again. */
  most: number;
  back: number;
}
export const WARDS: readonly Ward[] = [{ most: 80, back: 5 }, { most: 106, back: 4.6 }, { most: 140, back: 4.1 }, { most: 185, back: 3.6 }, { most: 245, back: 3 }];

/** What holding a block costs: light attacks with a mark take more of it, and it comes back after a pause. A parry gives this share back at once, and takes the same share off the wait. */
export const GUARD = { marked: 1.4, after: 80, refill: 0.3, holding: 0.35, stagger: 30, parry: 0.5, perfect: 1 } as const;

export interface Gear {
  /** The name at every level. */
  names: readonly [string, string, string, string, string];
  costs: readonly [number, number, number, number];
  /** What it is worth at a level, as bars. */
  stats: (level: number) => readonly Stat[];
}
/** One thing a piece of gear does: what stands for it, its name in a word, how full its bar is, and the number. */
export interface Stat { sign: Emblem; word: string; share: number; text: string }
const harm = (arms: Arms) => (l: number): Stat[] => [{ sign: 'strike', word: 'harm', share: l / TOP, text: `+${Math.round(100 * GAIN.weapon * l)}%` },
  { sign: 'armour', word: 'through iron', share: WEAPONS[arms].pierce, text: `${Math.round(100 * WEAPONS[arms].pierce)}%` }];
export const GEAR: Record<GearName, Gear> = {
  sword: { names: ['Long sword', 'Whetted long sword', 'Oil-quenched long sword', 'Folded long sword', 'Sword of the last watch'], costs: [40, 85, 150, 230], stats: harm('sword') },
  daggers: { names: ['Twin daggers', 'Honed daggers', 'Tide-steel daggers', 'Night daggers', 'The two that wait'], costs: [35, 75, 130, 200], stats: harm('daggers') },
  nunchucks: { names: ['Nunchucks', 'Oak nunchucks', 'Iron-capped nunchucks', 'Bronze nunchucks', 'Thunder and its brother'], costs: [35, 75, 130, 200], stats: harm('nunchucks') },
  bow: { names: ['Bow of the last watch', 'Rattan-bound bow', 'Horn-backed bow', 'Lacquered war bow', 'Bow that calls the boats'], costs: [40, 85, 150, 230], stats: harm('bow') },
  spear: { names: ['Spear of the shore', 'Whetted spear', 'Oak-hearted spear', 'Winged war spear', 'Spear the tide obeys'], costs: [45, 95, 165, 250], stats: harm('spear') },
  club: { names: ['Iron club', 'Bound iron club', 'Studded iron club', 'Bronze-shod club', 'Hammer of the ridge'], costs: [45, 95, 165, 250], stats: harm('club') },
  great: { names: ['The headsman\'s blade', 'Whetted great blade', 'Oil-quenched great blade', 'Folded great blade', 'Blade without a master'], costs: [60, 120, 200, 300], stats: harm('great') },
  armour: { names: ['Beach-worn armour', 'Mended armour', 'Laced armour', 'Lacquered armour', 'Armour of thirty-one men'], costs: [50, 100, 170, 260], stats: (l) => [
    { sign: 'armour', word: 'harm taken', share: l / TOP, text: `-${Math.round(100 * GAIN.armour * l)}%` },
    { sign: 'life', word: 'health', share: (100 + GAIN.health * l) / (100 + GAIN.health * TOP), text: `+${GAIN.health * l}` },
  ] },
  guard: { names: ['Cracked hand guard', 'Bound hand guard', 'Iron hand guard', 'Bronze hand guard', 'Hand guard of gate iron'], costs: [40, 90, 160, 240], stats: (l) => [
    { sign: 'guard', word: 'block', share: WARDS[l]!.most / WARDS[TOP]!.most, text: `${WARDS[l]!.most}` },
    { sign: 'clock', word: 'whole again in', share: WARDS[TOP]!.back / WARDS[l]!.back, text: `${WARDS[l]!.back} s` },
  ] },
};

/** Places are not equally dangerous. Every step up makes the men there harder to kill and harder to stand up to. */
export const DANGER = { health: 0.46, damage: 0.36, mail: 0.12, most: 0.74 } as const;
/** By how much every place grows more dangerous each time he walks the island again. */
export const ROUND_DANGER = 2;
export const foeHealth = (danger: number): number => 1 + DANGER.health * (danger - 1);
export const foeDamage = (danger: number): number => 1 + DANGER.damage * (danger - 1);
/** The deeper into the island, the more iron they wear. A sword alone does not get through it. */
export const foeMail = (mail: number, danger: number): number => Math.min(DANGER.most, mail + DANGER.mail * (danger - 1));

/** Coins on a man, before danger adds to it. */
export const PURSE: Record<Exclude<KindName, 'toma'>, number> = { swordsman: 11, spearman: 11, veteran: 26, brute: 32, archer: 16, thrower: 22, marksman: 44, naidan: 130, masanari: 130, arslan: 160, sorgan: 70, dorben: 80, ironFace: 100, juntei: 90, kharga: 100, yesui: 90, qadan: 110, bayan: 130 };
export const CAMP_COINS = 15;
/** On top of that, for every stroke of the seal after the first. */
export const STROKE_COINS = 4;
export const coinsFor = (who: Exclude<KindName, 'toma'>, danger: number): number => Math.round(PURSE[who] * (1 + 0.25 * (danger - 1)));
