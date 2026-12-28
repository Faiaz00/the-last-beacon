import { CHARMS, ITEM_NAMES, ITEMS, START_BAG, type CharmName, type ItemName } from '../content/items';
import { ARMS, type Arms } from '../content/weapons';

export interface PackData {
  items: Partial<Record<ItemName, number>>;
  charms: CharmName[];
  item: ItemName;
  arms: Arms;
}

/** What Toma carries: food and medicine, charms, and which of his weapons he reaches for. */
export class Pack {
  readonly items: Record<ItemName, number>;
  readonly charms = new Set<CharmName>();
  item: ItemName = 'riceBall';
  readonly arms: readonly Arms[] = ARMS;

  constructor(data?: Partial<PackData>) {
    const start = data?.items ?? START_BAG;
    this.items = { riceBall: 0, gourd: 0, salve: 0 };
    for (const n of ITEM_NAMES) this.items[n] = Math.max(0, Math.min(ITEMS[n].most, Math.floor(Number(start[n]) || 0)));
    for (const c of data?.charms ?? []) if (c in CHARMS) this.charms.add(c);
    if (data?.item && data.item in ITEMS) this.item = data.item;
  }

  /** Puts one in the bag. False when it is full. */
  add(n: ItemName): boolean {
    if (this.items[n] >= ITEMS[n].most) return false;
    this.items[n]++;
    if (!this.items[this.item]) this.item = n;
    return true;
  }

  /** The chosen item, or another one when that has run out. */
  get ready(): ItemName | null {
    if (this.items[this.item] > 0) return this.item;
    return ITEM_NAMES.find((n) => this.items[n] > 0) ?? null;
  }

  use(n: ItemName): boolean {
    if (this.items[n] <= 0) return false;
    this.items[n]--;
    return true;
  }

  /** What was eaten in a fight that was lost comes back with him. */
  restore(data: PackData): void {
    for (const n of ITEM_NAMES) this.items[n] = Math.max(this.items[n], data.items[n] ?? 0);
  }

  data(arms: Arms): PackData {
    return { items: { ...this.items }, charms: [...this.charms], item: this.item, arms };
  }
}
