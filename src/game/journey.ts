import { extra } from '../combat/bout';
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
  ping?: PlaceId | null;
  visits?: number;
  round?: number;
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
  /** Where he means to go. */
  ping: PlaceId | null = null;
  /** How often he has walked in somewhere. */
  visits = 0;
  /** How often the fire has burned before. */
  round = 0;
  /** Nothing is closed: for looking around while building. Never written down. */
  free = false;

  /** There is something to go on with. */
  get begun(): boolean {
    return this.visited.size > 1 || this.cleared.size > 0 || this.taken.size > 0;
  }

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
      const number = (v: unknown, or: number, low: number, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(low, Math.min(most, v)) : or);
      this.health = number(s.health, 100, 1, 1000);
      this.shadow = number(s.shadow, 20, 0, 100);
      this.visits = number(s.visits, 0, 0, 1e6);
      this.round = number(s.round, 0, 0, 99);
      if (isPlace(s.ping)) this.ping = s.ping;
      this.lit = s.lit === true;
    } catch {
      // A save that cannot be read is the same as none.
    }
  }

  save(): void {
    const s: Saved = {
      v: 1, at: this.at, from: this.from, visited: [...this.visited], cleared: Object.fromEntries([...this.cleared].map(([p, c]) => [p, [...c]])),
      taken: [...this.taken], bag: this.bag, health: this.health, shadow: this.shadow, lit: this.lit, ping: this.ping, visits: this.visits, round: this.round,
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

  /** The same eight nights once more, with everything he owns and all he has learned. */
  renew(): void {
    const known = [...this.taken].filter((t) => ['did:draw', 'did:parry', 'did:dodge'].includes(t));
    this.taken.clear();
    for (const t of known) this.taken.add(t);
    this.cleared.clear();
    this.visited.clear();
    this.visited.add(START);
    Object.assign(this, { at: START, from: null, lit: false, ping: null, health: 1000, round: this.round + 1 });
    this.save();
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
  /**
   * Somebody always comes back: one ordinary camp of a quiet place is held again when he returns.
   * It keeps coins coming in, so nobody can run out of ways to grow stronger.
   */
  patrol(p: PlaceId): number | null {
    if (this.lit || PLACES[p].fire || !this.beaten(p)) return null;
    const plain = PLACES[p].camps.map((c, i) => (c.boss || extra(c) ? -1 : i)).filter((i) => i >= 0);
    return plain.length ? plain[this.visits % plain.length]! : null;
  }

  /** The paths to a place, first one first. Round closed places where there is a way round them. */
  way(from: PlaceId, to: PlaceId, open?: ReadonlySet<PlaceId>): PlaceId[] {
    const back = new Map<PlaceId, PlaceId>();
    const line: PlaceId[] = [from];
    for (const p of line) for (const e of PLACES[p].exits) if (e.to !== from && !back.has(e.to) && (!open || open.has(e.to) || e.to === to)) back.set(e.to, p), line.push(e.to);
    const out: PlaceId[] = [];
    for (let p: PlaceId | undefined = to; p && p !== from; p = back.get(p)) out.unshift(p);
    return open && !back.has(to) ? this.way(from, to) : out;
  }

  /** Something he did there that was not a fight: a cage, a ship, a bell. */
  worked(p: PlaceId, i: number): boolean {
    return this.taken.has(`work:${p}:${i}`);
  }
  work(p: PlaceId, i: number): void {
    this.taken.add(`work:${p}:${i}`);
  }
  /** Who comes for the work he has just done. Ships burn in any order, the alarms still come in theirs. */
  summons(p: PlaceId, i: number): number | undefined {
    const works = PLACES[p].works!;
    if (works[i]!.kind !== 'burn') return works[i]!.camp;
    const fires = works.flatMap((w, n) => (w.kind === 'burn' ? [n] : []));
    return works[fires[fires.filter((n) => this.worked(p, n)).length - 1]!]?.camp;
  }
  /** Who came because of that and is still there. */
  called(p: PlaceId, cleared: ReadonlySet<number>): number[] {
    const { works, camps } = PLACES[p];
    // Once the wood has caught, whoever is next is on the hill.
    const next = this.taken.has('did:spark') && !this.lit ? camps.findIndex((c, i) => c.stand && !cleared.has(i)) : -1;
    let fires = (works ?? []).filter((w, i) => w.kind === 'burn' && this.worked(p, i)).length;
    return [...(next < 0 ? [] : [next]), ...(works ?? []).flatMap((w, i) => {
      if (w.kind === 'burn' ? fires-- <= 0 : !this.worked(p, i)) return [];
      let c = w.camp;
      while (c !== undefined && cleared.has(c)) c = camps[c]!.then;
      return c === undefined ? [] : [c];
    })];
  }

  /** Nobody is left there. */
  beaten(p: PlaceId): boolean {
    return PLACES[p].camps.every((c, i) => extra(c) || this.cleared.get(p)?.has(i));
  }
  bossDown(p: PlaceId): boolean {
    const i = PLACES[p].camps.findIndex((c) => c.boss);
    return i >= 0 && !!this.cleared.get(p)?.has(i);
  }
  get bosses(): number {
    return BOSSES.filter((p) => this.bossDown(p)).length;
  }
  /** Every leader he has beaten, the three captains among them. */
  get leaders(): { down: number; all: number } {
    const all = PLACE_IDS.flatMap((p) => PLACES[p].camps.flatMap((c, i) => (c.boss ? [!!this.cleared.get(p)?.has(i)] : [])));
    return { down: all.filter(Boolean).length, all: all.length };
  }
  /** Groups that still stand there. Archers only come for a man with a bow. */
  standing(p: PlaceId): (typeof PLACES)[PlaceId]['camps'] {
    const bow = !!this.bag?.found?.includes('bow');
    return PLACES[p].camps.filter((c, i) => !this.cleared.get(p)?.has(i) && (!c.needs || bow));
  }
  left(p: PlaceId): number {
    return this.standing(p).length;
  }
  /** Boats with somebody to row them: more for every path that is safe and everyone he spoke to. */
  get boats(): number {
    const all = PLACE_IDS.reduce((n, p) => n + PLACES[p].camps.filter((c) => !extra(c)).length, 0);
    const done = [...this.cleared].reduce((n, [p, c]) => n + [...c].filter((i) => !extra(PLACES[p].camps[i]!)).length, 0);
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
