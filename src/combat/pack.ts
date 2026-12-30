import { CHARMS, KEY_NAMES, ITEM_NAMES, ITEMS, START_BAG, type CharmName, type ItemName, type KeyName } from '../content/items';
import { GEAR, GEAR_NAMES, TOP, type GearName } from '../content/gear';
import { QUIVER } from '../content/bow';
import { ARMS, WEAPONS, type Arms } from '../content/weapons';

export interface PackData {
  items: Partial<Record<ItemName, number>>;
  charms: CharmName[];
  item: ItemName;
  arms: Arms;
  coins?: number;
  keys?: Partial<Record<KeyName, number>>;
  /** Weapons out of chests and from beaten men. */
  found?: Arms[];
  /** Saves from before the block belonged to the sword call it a shield. */
  gear?: Partial<Record<GearName | 'shield', number>>;
  arrows?: number;
}

/** What Toma carries: food and medicine, charms, and which of his weapons he reaches for. */
export class Pack {
  readonly items: Record<ItemName, number>;
  readonly charms = new Set<CharmName>();
  item: ItemName = 'riceBall';
  /** Weapons that were not his from the start. */
  readonly found = new Set<Arms>();
  owns(a: Arms): boolean {
    return !WEAPONS[a].hidden || this.found.has(a);
  }
  /** What he can reach for. */
  get arms(): readonly Arms[] {
    return ARMS.filter((a) => this.owns(a));
  }
  coins = 0;
  /** What is in the quiver. */
  arrows = 0;
  readonly keys: Record<KeyName, number> = { bronzeKey: 0, goldKey: 0 };
  /** How far each thing has been made better, 0 to 4. */
  readonly gear: Record<GearName, number> = Object.fromEntries(GEAR_NAMES.map((g) => [g, 0])) as Record<GearName, number>;

  constructor(data?: Partial<PackData>) {
    const start = data?.items ?? START_BAG;
    this.items = { riceBall: 0, gourd: 0, salve: 0, smoke: 0 };
    for (const n of ITEM_NAMES) this.items[n] = Math.max(0, Math.min(ITEMS[n].most, Math.floor(Number(start[n]) || 0)));
    for (const c of data?.charms ?? []) if (Object.hasOwn(CHARMS, c)) this.charms.add(c);
    if (data?.item && data.item in ITEMS && !ITEMS[data.item].thrown) this.item = data.item;
    const whole = (v: unknown, most: number): number => Math.max(0, Math.min(most, Math.floor(Number(v) || 0)));
    this.coins = whole(data?.coins, 99999);
    for (const a of data?.found ?? []) if (Object.hasOwn(WEAPONS, a)) this.found.add(a);
    this.arrows = whole(data?.arrows, QUIVER.most);
    for (const k of KEY_NAMES) this.keys[k] = whole(data?.keys?.[k], 99);
    for (const g of GEAR_NAMES) this.gear[g] = whole(data?.gear?.[g] ?? (g === 'guard' ? data?.gear?.shield : 0), TOP);
    // What he once paid for stays his, from the time when he had everything at the start.
    for (const a of ARMS) if (this.gear[a]) this.found.add(a);
  }

  /** Puts one in the bag. False when it is full. */
  add(n: ItemName): boolean {
    if (this.items[n] >= ITEMS[n].most) return false;
    this.items[n]++;
    if (!this.items[this.item] && !ITEMS[n].thrown) this.item = n;
    return true;
  }

  /** The chosen item, or another one when that has run out. */
  get ready(): ItemName | null {
    if (this.items[this.item] > 0) return this.item;
    return ITEM_NAMES.find((n) => this.items[n] > 0 && !ITEMS[n].thrown) ?? null;
  }

  use(n: ItemName): boolean {
    if (this.items[n] <= 0) return false;
    this.items[n]--;
    return true;
  }

  /** What the next step of something costs. Null when there is none. */
  price(g: GearName): number | null {
    return GEAR[g].costs[this.gear[g]] ?? null;
  }
  improve(g: GearName): boolean {
    const cost = this.price(g);
    if (cost === null || this.coins < cost) return false;
    this.coins -= cost;
    this.gear[g]++;
    return true;
  }
  buy(n: ItemName): boolean {
    if (this.coins < ITEMS[n].cost || !this.add(n)) return false;
    this.coins -= ITEMS[n].cost;
    return true;
  }

  /** Puts arrows into the quiver, as many as fit. */
  gather(n: number): number {
    const fit = Math.min(n, QUIVER.most - this.arrows);
    this.arrows += fit;
    return fit;
  }
  /** Nobody arrives with an empty quiver. */
  stock(): void {
    if (this.found.has('bow')) this.arrows = Math.max(this.arrows, QUIVER.least);
  }
  bundle(): boolean {
    if (this.coins < QUIVER.cost || !this.gather(QUIVER.bundle)) return false;
    this.coins -= QUIVER.cost;
    return true;
  }

  /** What was eaten in a fight that was lost comes back with him. */
  restore(data: PackData): void {
    this.arrows = Math.max(this.arrows, data.arrows ?? 0);
    for (const n of ITEM_NAMES) this.items[n] = Math.max(this.items[n], data.items[n] ?? 0);
  }

  data(arms: Arms): PackData {
    return { items: { ...this.items }, charms: [...this.charms], item: this.item, arms, coins: this.coins, keys: { ...this.keys }, found: [...this.found], arrows: this.arrows, gear: { ...this.gear } };
  }
}
