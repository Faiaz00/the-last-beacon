import type { Rng } from '../core/rng';
import type { CharmName, ItemName, KeyName } from './items';
import type { Arms } from './weapons';

export type Rarity = 'common' | 'fine' | 'rare' | 'relic';
/** What only one chest on the island holds. */
export type Prize = { charm: CharmName } | { arms: Arms };

export interface ChestDef {
  x: number;
  z: number;
  /** How high above the ground, on upper floors. */
  up?: number;
  /** Which way its front looks. */
  turn: number;
  rarity: Rarity;
  prize?: Prize;
}

export interface RarityDef {
  name: string;
  /** Light of its bands and of the letters that rise from it. */
  glow: readonly [number, number, number];
  /** The same as paint, for the bands, and the wood under them. */
  band: number;
  wood: number;
  key: KeyName | null;
  coins: readonly [number, number];
  items: readonly (readonly ItemName[])[];
  /** How high its light stands, and how large it is. */
  beam: number;
  scale: number;
}
export const RARITIES: Record<Rarity, RarityDef> = {
  common: { name: 'Straw-tied chest', glow: [1.5, 1.35, 0.95], band: 0xd8c8a0, wood: 0x6a4a2c, key: null, coins: [10, 22], items: [['riceBall'], ['gourd'], ['riceBall', 'riceBall'], ['riceBall', 'gourd']], beam: 1.6, scale: 0.9 },
  fine: { name: 'Blue-corded chest', glow: [0.4, 1.3, 3], band: 0x4a9cff, wood: 0x3e3a40, key: null, coins: [34, 58], items: [['salve'], ['salve', 'riceBall'], ['salve', 'gourd'], ['gourd', 'gourd', 'riceBall'], ['smoke', 'smoke'], ['smoke', 'salve']], beam: 2.8, scale: 1 },
  rare: { name: 'Violet lacquer chest', glow: [1.7, 0.5, 3.1], band: 0xb060ff, wood: 0x2c1c34, key: 'bronzeKey', coins: [70, 100], items: [['salve', 'gourd', 'smoke']], beam: 4.6, scale: 1.1 },
  relic: { name: 'Chest of the last watch', glow: [3.2, 1.7, 0.35], band: 0xffb030, wood: 0x5a1612, key: 'goldKey', coins: [140, 190], items: [['salve', 'salve']], beam: 7.5, scale: 1.25 },
};

export interface Loot {
  coins: number;
  items: readonly ItemName[];
  prize: Prize | null;
}
/** Harder places hide more. */
export function loot(c: ChestDef, danger: number, rng: Rng): Loot {
  const r = RARITIES[c.rarity];
  return { coins: Math.round(rng.range(...r.coins) * (1 + 0.15 * (danger - 1))), items: rng.pick(r.items), prize: c.prize ?? null };
}
