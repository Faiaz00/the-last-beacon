import type { KindName } from './fighters';

/** Everything that can be made better, in the order the menu shows it. */
export const GEAR_NAMES = ['sword', 'daggers', 'nunchucks', 'armour', 'shield'] as const;
export type GearName = (typeof GEAR_NAMES)[number];
/** Better than this is not made on Tsushima. */
export const TOP = 4;

/** Share of extra harm a weapon does per level, share of harm armour keeps off, and health it adds. */
export const GAIN = { weapon: 0.22, armour: 0.125, health: 12 } as const;

export interface Shield {
  /** What it takes before it breaks, and seconds until there is a new one. */
  most: number;
  back: number;
}
export const SHIELDS: readonly Shield[] = [{ most: 62, back: 5 }, { most: 95, back: 4.6 }, { most: 135, back: 4.1 }, { most: 185, back: 3.6 }, { most: 245, back: 3 }];

/** What holding the guard costs: heavy blows take more of it, and it comes back after a pause. */
export const GUARD = { heavy: 1.55, after: 80, refill: 0.3, holding: 0.35, stagger: 30 } as const;

export interface Gear {
  /** The name at every level. */
  names: readonly [string, string, string, string, string];
  costs: readonly [number, number, number, number];
  effect: (level: number) => string;
}
const harm = (l: number): string => (l ? `${Math.round(100 * GAIN.weapon * l)}% more harm` : 'as it was made');
export const GEAR: Record<GearName, Gear> = {
  sword: { names: ['Long sword', 'Whetted long sword', 'Oil-quenched long sword', 'Folded long sword', 'Sword of the last watch'], costs: [40, 85, 150, 230], effect: harm },
  daggers: { names: ['Twin daggers', 'Honed daggers', 'Tide-steel daggers', 'Night daggers', 'The two that wait'], costs: [35, 75, 130, 200], effect: harm },
  nunchucks: { names: ['Nunchucks', 'Oak nunchucks', 'Iron-capped nunchucks', 'Bronze nunchucks', 'Thunder and its brother'], costs: [35, 75, 130, 200], effect: harm },
  armour: { names: ['Beach-worn armour', 'Mended armour', 'Laced armour', 'Lacquered armour', 'Armour of thirty-one men'], costs: [50, 100, 170, 260], effect: (l) => (l ? `${Math.round(100 * GAIN.armour * l)}% less harm, +${GAIN.health * l} health` : 'it has been in the sea') },
  shield: { names: ['Split oak shield', 'Hide-bound shield', 'Iron-rimmed shield', 'Bronze shield', 'Temple gate shield'], costs: [40, 90, 160, 240], effect: (l) => `takes ${SHIELDS[l]!.most}, back after ${SHIELDS[l]!.back} s` },
};

/** Places are not equally dangerous. Every step up makes the men there harder to kill and harder to stand up to. */
export const DANGER = { health: 0.36, damage: 0.27 } as const;
export const foeHealth = (danger: number): number => 1 + DANGER.health * (danger - 1);
export const foeDamage = (danger: number): number => 1 + DANGER.damage * (danger - 1);

/** Coins on a man, before danger adds to it. */
export const PURSE: Record<Exclude<KindName, 'toma'>, number> = { swordsman: 11, spearman: 11, veteran: 26, brute: 32, naidan: 130, masanari: 130, arslan: 160 };
export const CAMP_COINS = 15;
export const coinsFor = (who: Exclude<KindName, 'toma'>, danger: number): number => Math.round(PURSE[who] * (1 + 0.25 * (danger - 1)));
