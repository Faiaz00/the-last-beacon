export type ItemName = 'riceBall' | 'gourd' | 'salve';
export interface Item {
  name: string;
  note: string;
  /** Health at once, and health spread over some seconds. */
  health: number;
  over?: { health: number; seconds: number };
  stamina?: number;
  /** Most he can carry. */
  most: number;
  /** Price in coins. */
  cost: number;
  frames: number;
  at: number;
}
/** What he can eat, drink or put on a wound. */
export const ITEMS: Record<ItemName, Item> = {
  riceBall: { name: 'Rice ball', note: '+30 health', health: 30, most: 6, cost: 8, frames: 44, at: 28 },
  gourd: { name: 'Tea gourd', note: '+20 health, full breath', health: 20, stamina: 100, most: 4, cost: 12, frames: 36, at: 22 },
  salve: { name: 'Healing salve', note: '+60 health over 8 s', health: 0, over: { health: 60, seconds: 8 }, most: 3, cost: 25, frames: 52, at: 34 },
};
export const ITEM_NAMES = Object.keys(ITEMS) as ItemName[];

/** Worn for good once found. */
export const CHARMS = {
  mending: { name: 'Mending charm', note: 'wounds close slowly out of danger', perSecond: 1.6, after: 5 },
} as const;
export type CharmName = keyof typeof CHARMS;

export const START_BAG: Partial<Record<ItemName, number>> = { riceBall: 2, gourd: 1 };
