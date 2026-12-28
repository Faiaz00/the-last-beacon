import { Pack, type PackData } from '../combat/pack';
import type { Facts, PlaceId } from '../content/places';
import { BOSSES, PLACE_IDS, PLACES, START } from '../content/places';
import { ARMS, type Arms } from '../content/weapons';

const KEY = 'the-last-beacon';

export interface Saved {
  v: 1;
  at: PlaceId;
  from: PlaceId | null;
  visited: PlaceId[];
  cleared: Partial<Record<PlaceId, number[]>>;
  /** Things picked up, and people he has spoken to. */
  taken: string[];
  bag: PackData | null;
  health: number;
  shadow: number;
  lit: boolean;
  help: boolean;
}
export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const isPlace = (p: unknown): p is PlaceId => typeof p === 'string' && (PLACE_IDS as string[]).includes(p);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Everything that is remembered between places and between evenings. */
export class Journey implements Facts {
  at: PlaceId = START;
  from: PlaceId | null = null;
  readonly visited = new Set<PlaceId>([START]);
  readonly cleared = new Map<PlaceId, Set<number>>();
  readonly taken = new Set<string>();
  bag: PackData | null = null;
  health = 100;
  /** 0 is a man everybody can see, 100 is a rumour. */
  shadow = 20;
  lit = false;
  help = true;

  constructor(private readonly store: Store | null) {
    this.read();
  }

  /** Whatever is wrong with an old save, the rest of it is kept. */
  private read(): void {
    try {
      const s = JSON.parse(this.store?.getItem(KEY) ?? 'null') as Partial<Saved> | null;
      if (!s || typeof s !== 'object' || s.v !== 1) return;
      if (isPlace(s.at)) this.at = s.at;
      if (isPlace(s.from) && PLACES[this.at].exits.some((e) => e.to === s.from)) this.from = s.from;
      for (const p of list(s.visited)) if (isPlace(p)) this.visited.add(p);
      this.visited.add(this.at);
      for (const p of PLACE_IDS) for (const n of list(s.cleared?.[p])) if (Number.isInteger(n) && PLACES[p].camps[n as number]) this.clear(p, n as number);
      for (const t of list(s.taken)) if (typeof t === 'string') this.taken.add(t);
      if (s.bag && typeof s.bag === 'object') this.bag = s.bag;
      const number = (v: unknown, or: number, low: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(low, Math.min(100, v)) : or);
      this.health = number(s.health, 100, 1);
      this.shadow = number(s.shadow, 20, 0);
      this.lit = s.lit === true;
      this.help = s.help !== false;
    } catch {
      // A save that cannot be read is the same as none.
    }
  }

  save(): void {
    const s: Saved = {
      v: 1, at: this.at, from: this.from, visited: [...this.visited], cleared: Object.fromEntries([...this.cleared].map(([p, c]) => [p, [...c]])),
      taken: [...this.taken], bag: this.bag, health: this.health, shadow: this.shadow, lit: this.lit, help: this.help,
    };
    try {
      this.store?.setItem(KEY, JSON.stringify(s));
    } catch {
      // Private windows may refuse. The evening goes on without it.
    }
  }

  forget(): void {
    try {
      this.store?.removeItem(KEY);
    } catch {
      // Nothing was kept, so there is nothing to forget.
    }
  }

  pack(): Pack {
    return new Pack(this.bag ?? undefined);
  }
  get arms(): Arms {
    return this.bag && ARMS.includes(this.bag.arms) ? this.bag.arms : 'sword';
  }

  clear(p: PlaceId, camp: number): void {
    if (!this.cleared.has(p)) this.cleared.set(p, new Set());
    this.cleared.get(p)!.add(camp);
  }
  /** Nobody is left there. */
  beaten(p: PlaceId): boolean {
    return (this.cleared.get(p)?.size ?? 0) >= PLACES[p].camps.length;
  }
  bossDown(p: PlaceId): boolean {
    const i = PLACES[p].camps.findIndex((c) => c.boss);
    return i >= 0 && !!this.cleared.get(p)?.has(i);
  }
  get bosses(): number {
    return BOSSES.filter((p) => this.bossDown(p)).length;
  }
  /** Boats with somebody to row them: more for every path that is safe and everyone he spoke to. */
  get boats(): number {
    const all = PLACE_IDS.reduce((n, p) => n + PLACES[p].camps.length, 0);
    const done = [...this.cleared.values()].reduce((n, c) => n + c.size, 0);
    const people = PLACE_IDS.flatMap((p) => PLACES[p].people);
    const met = people.filter((p) => this.taken.has(`met:${p.who}`)).length;
    return 12 + Math.round((40 * done) / all + (8 * met) / people.length);
  }

  darken(by: number): void {
    this.shadow = Math.max(0, Math.min(100, this.shadow + by));
  }
  /** How much of him is no longer written down, 0 to 1. */
  get loss(): number {
    return Math.max(0, (this.shadow - 20) / 130);
  }
}
