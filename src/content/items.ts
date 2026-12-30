export type ItemName = 'riceBall' | 'gourd' | 'salve' | 'smoke';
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
  /** Thrown with a key of its own, never eaten. */
  thrown?: boolean;
}
/** What he can eat, drink or put on a wound. */
export const ITEMS: Record<ItemName, Item> = {
  riceBall: { name: 'Rice ball', note: '+30 health', health: 30, most: 6, cost: 8, frames: 44, at: 28 },
  gourd: { name: 'Tea gourd', note: '+20 health, full breath', health: 20, stamina: 100, most: 4, cost: 12, frames: 36, at: 22 },
  salve: { name: 'Healing salve', note: '+60 health over 8 s', health: 0, over: { health: 60, seconds: 8 }, most: 3, cost: 25, frames: 52, at: 34 },
  smoke: { name: 'Smoke ball', note: 'whoever stands in it loses him', health: 0, most: 3, cost: 18, frames: 0, at: 0, thrown: true },
};
/** The cloud of a smoke ball: metres, frames it hangs, frames a man coughs, and a leader. */
export const SMOKE = { reach: 3.9, high: 2.4, frames: 340, cough: [120, 165], leader: 56 } as const;
export const ITEM_NAMES = Object.keys(ITEMS) as ItemName[];

/** Worn for good once found. */
export const CHARMS = {
  mending: { name: 'Mending charm', note: 'wounds close slowly out of danger', perSecond: 1.6, after: 5 },
  gullFeather: { name: 'Gull feather', note: 'running and jumping cost half the breath', breath: 0.5 },
  catPaw: { name: 'Cat bell without a tongue', note: 'no fall hurts him, and his steps are quieter', hush: 0.6 },
  wolfTooth: { name: 'Wolf tooth', note: 'every kill out of the dark gives one resolve' },
  holedCoin: { name: 'Coin with two holes', note: 'half again as many coins', coins: 1.5 },
  gateIron: { name: 'Splinter of gate iron', note: 'his block takes a third more', block: 1.34 },
  watchSash: { name: 'Sash of the last watch', note: '30 more health', health: 30 },
  tideEdge: { name: 'Tide edge', note: 'the sword cuts a quarter deeper', arms: 'sword', harm: 1.25 },
  twinFang: { name: 'Twin fangs', note: 'the daggers cut a quarter deeper', arms: 'daggers', harm: 1.25 },
  heronFeather: { name: 'Heron feather', note: 'arrows bite a quarter deeper', arms: 'bow', harm: 1.25 },
  gateNail: { name: 'Nail from a gate', note: 'the iron club strikes a quarter harder', arms: 'club', harm: 1.25 },
  nineTails: { name: 'Hair of nine horses', note: 'the spear goes a quarter deeper', arms: 'spear', harm: 1.25 },
  stormKnot: { name: 'Storm knot', note: 'the nunchucks strike a quarter harder', arms: 'nunchucks', harm: 1.25 },
} as const;
export type CharmName = keyof typeof CHARMS;

/** What opens the better chests. Any key of a kind fits any chest of its kind. */
export const KEYS = {
  bronzeKey: { name: 'Bronze key', note: 'opens a violet chest' },
  goldKey: { name: 'Gold key', note: 'opens a chest of the last watch' },
} as const;
export type KeyName = keyof typeof KEYS;
export const KEY_NAMES = Object.keys(KEYS) as KeyName[];

export const START_BAG: Partial<Record<ItemName, number>> = { riceBall: 2, gourd: 1 };
