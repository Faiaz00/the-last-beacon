import type { Fighter } from '../combat/fighter';
import type { Pack } from '../combat/pack';
import { QUIVER } from '../content/bow';
import type { Emblem } from '../content/emblems';
import { GEAR, TOP, type GearName, type Stat } from '../content/gear';
import { CHARMS, ITEM_NAMES, ITEMS, SMOKE, type CharmName, type ItemName } from '../content/items';
import { COMBAT } from '../content/moves';
import { ARMS, WEAPONS, type Arms } from '../content/weapons';
import { clamp, smooth } from '../core/math';
import { Symbols, WIDE, type Ink } from './symbols';
import type { TextGrid } from './textgrid';

export type Thing = { gear: GearName } | { item: ItemName } | { charm: CharmName } | { arrows: true };
export type Shelf = 'bag' | 'upgrades';
/** Something on a page that can be chosen: its middle, its size in rows, and the cells that belong to it. */
export interface Slot { thing: Thing; x: number; y: number; r: number; col: number; row: number; w: number; h: number }

export const isArms = (g: GearName): g is Arms => g in WEAPONS;
const CHARM_NAMES = Object.keys(CHARMS) as CharmName[];
const ALONG = [34, 80] as const;
/** The weapons share one row, however many there are. */
const rack = (n: number): { step: number; r: number } => (n < 5 ? { step: 46, r: 10 } : { step: 180 / n, r: 52 / n - 0.6 });
/** Where the charms lie: five in a row. */
const charmAt = (i: number): [number, number] => [116 + (i % 5) * 21, 74 + Math.floor(i / 5) * 13];
/** A chain of steps begins beside the thing it belongs to. */
const CHAIN = { from: 33, step: 19, half: 6, w: 100 } as const;
export const PANEL = { x: 220, y: 14, w: 88, h: 93 } as const;
const MID = PANEL.x + PANEL.w / 2;

const round = (thing: Thing, x: number, y: number, r: number): Slot => ({ thing, x, y, r, col: Math.round(x - (r + 2) * WIDE), row: y - r - 2, w: Math.round((r + 2) * 2 * WIDE), h: r * 2 + 5 });

/** What lies on a page, and where. */
export function shelf(on: Shelf, pack: Pack): Slot[] {
  const bow = pack.arms.includes('bow');
  const n = pack.arms.length;
  const { step, r } = rack(n);
  if (on === 'bag') {
    return [
      ...pack.arms.map((gear, i) => round({ gear }, Math.round(n < 5 ? 34 + i * step : 10 + (i + 0.5) * step), 26, r)),
      ...ITEM_NAMES.map((item, i) => round({ item }, 30 + i * 37, 55, 7.4)),
      ...(bow ? [round({ arrows: true }, 30 + 4 * 37, 55, 7.4)] : []),
      round({ gear: 'armour' }, ALONG[0], 81, 8), round({ gear: 'guard' }, ALONG[1], 81, 8),
      ...CHARM_NAMES.flatMap((charm, i) => (pack.charms.has(charm) ? [round({ charm }, ...charmAt(i), 4.6)] : [])),
    ];
  }
  // Two columns, and lower steps when there are many.
  const made: GearName[] = [...pack.arms, 'armour', 'guard'];
  const half = Math.ceil(made.length / 2);
  const high = Math.min(23, Math.floor(73 / half));
  const chains = (names: readonly GearName[], left: number): Slot[] => names.map((gear, i) => ({ thing: { gear }, x: left + 11, y: 15 + Math.round(high * (i + 0.43)), r: Math.min(6, high / 2 - 3.4), col: left, row: 15 + i * high, w: CHAIN.w, h: high - 1 }));
  const goods: Thing[] = [...ITEM_NAMES.map((item) => ({ item })), ...(bow ? [{ arrows: true } as const] : [])];
  return [
    ...chains(made.slice(0, half), 13), ...chains(made.slice(half), 116),
    ...goods.map((thing, i) => ({ ...round(thing, 22 + i * 41, 97, 6), w: 39 })),
  ];
}

/** The next slot in a direction, or the first one from the other side. */
export function beside(slots: readonly Slot[], at: number, dx: number, dy: number): number {
  const from = slots[at]!;
  let best = at;
  let least = Infinity;
  slots.forEach((s, i) => {
    if (i === at) return;
    const [x, y] = [(s.x - from.x) / WIDE, s.y - from.y];
    const along = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    // Sideways he stays in his row as long as there is one.
    const far = (along > 2 ? along : along < -2 ? 600 + along : Infinity) + aside * (dx ? 9 : 1.6);
    if (far < least) [least, best] = [far, i];
  });
  return best;
}

const signOf = (t: Thing): Emblem => ('gear' in t ? t.gear : 'item' in t ? t.item : 'charm' in t ? t.charm : 'arrow');

export interface Leaf { on: Shelf; slots: readonly Slot[]; at: number; note: { text: string; good: boolean } | null; /** 1 just after he bought something, then falling. */ flash: number; /** The same for a no. */ shake: number; /** One click pointed it out, the next one buys. */ ready: boolean; pad: boolean }

/** Draws the bag and the upgrades: round guards, crests and bars instead of sentences. */
export class Goods {
  private sym!: Symbols;
  private time = 0;

  draw(text: TextGrid, time: number, me: Fighter, leaf: Leaf): void {
    if (this.sym?.text !== text) this.sym = new Symbols(text);
    this.time = time;
    leaf.slots.forEach((s, i) => (leaf.on === 'bag' ? this.owned(s, me, i === leaf.at, leaf.pad) : this.offer(s, me, i === leaf.at)));
    if (leaf.on === 'bag') {
      CHARM_NAMES.forEach((c, i) => !me.pack!.charms.has(c) && this.sym.arc(...charmAt(i), 4.4, 0, 1, (a) => (Math.sin(a * 44 + time * 0.7) > 0 ? '.' : ' '), 'dim'));
      this.body(me);
    }
    this.panel(me, leaf);
    if (leaf.flash > 0) this.sparks(me, leaf);
  }

  /** A round ground with an edge in pieces, as many lit as there are of something. */
  private medal(x: number, y: number, r: number, what: Emblem, ink: Ink, o: { n?: number; of?: number; lit?: Ink; rim?: Ink; glint?: boolean; chosen?: boolean } = {}): void {
    const { sym, time } = this;
    const { n = 0, of = 0, lit = 'gold', rim = 'dim', glint = false, chosen = false } = o;
    sym.disc(x, y, r + 1, 0.98);
    sym.arc(x, y, r + 1, 0, 1, (a) => (Math.sin(a * Math.PI * 16 + time * 0.8) > 0.2 ? '=' : '-'), rim, 0.98);
    for (let i = 0; i < of; i++) {
      const pad = of > 8 ? 0.16 : 0.07;
      for (const d of [0, 0.8]) sym.arc(x, y, r - 0.6 - d, (i + pad) / of, (i + 1 - pad) / of, i < n ? '#' : '.', i < n ? lit : 'dim', 0.98);
    }
    sym.emblem(x, y, r * (of ? 0.62 : 0.72), what, ink, { shade: 0.98, time: glint ? time : 0 });
    // A light walks around what he has chosen.
    if (chosen) for (const d of [2.4, 3]) sym.arc(x, y, r + d, 0, 1, (a) => ((((a * 3 - time * 0.55) % 1) + 1) % 1 < 0.62 ? '#' : '-'), 'gold', 0.98);
  }

  private count(s: Slot, n: number | string, ink: Ink): void {
    const t = `${n}`;
    this.sym.text.write(Math.round(s.x + s.r * WIDE) - 1, s.y + s.r - 2, t, ink, 2, 0.98);
  }

  /** Something in the bag. */
  private owned({ thing, x, y, r }: Slot, me: Fighter, chosen: boolean, pad: boolean): void {
    const { sym } = this;
    const pack = me.pack!;
    if ('charm' in thing) return this.medal(x, y, r, thing.charm, 'gold', { chosen, glint: chosen });
    if ('gear' in thing) {
      const { gear } = thing;
      const n = pack.gear[gear];
      if (!isArms(gear)) {
        const tired = gear === 'guard' && me.ward.gone > 0;
        return this.medal(x, y, r, gear, tired ? 'red' : 'paper', { n, of: TOP, chosen, glint: chosen, rim: tired ? 'red' : 'dim' });
      }
      const { ink } = WEAPONS[gear];
      const held = gear === (me.wants ?? me.arms);
      this.medal(x, y, r, gear, held ? ink : 'paper', { n, of: TOP, lit: ink, rim: held ? ink : 'dim', chosen, glint: held });
      if (held) sym.emblem(x, y + r + 5, 2.6, 'hand', ink, { shade: 0.98 });
      if (!pad) sym.key(x + r * WIDE + 1, y + r, `${ARMS.indexOf(gear) + 1}`, held ? 'gold' : 'dim');
      return;
    }
    const [n, of] = 'item' in thing ? [pack.items[thing.item], ITEMS[thing.item].most] : [pack.arrows, QUIVER.most];
    const next = 'item' in thing && thing.item === pack.ready;
    this.medal(x, y, r, signOf(thing), n ? 'paper' : 'dim', { n, of, lit: 'green', chosen, rim: next ? 'gold' : 'dim' });
    this.count({ thing, x, y, r } as Slot, n, n ? 'paper' : 'red');
    // This is what R reaches for.
    if (next) sym.key(x - r * WIDE - 2, y + r, pad ? 'RB+A' : 'R', 'gold');
  }

  /** Something that coins can do: a chain of steps, or goods. */
  private offer({ thing, x, y, r }: Slot, me: Fighter, chosen: boolean): void {
    const { sym, time } = this;
    const { text } = sym;
    const pack = me.pack!;
    if (!('gear' in thing)) {
      const quiver = !('item' in thing);
      const [n, of, cost] = 'item' in thing ? [pack.items[thing.item], ITEMS[thing.item].most, ITEMS[thing.item].cost] : [pack.arrows, QUIVER.most, QUIVER.cost];
      this.medal(x, y, r, signOf(thing), n < of ? 'paper' : 'dim', { n, of, lit: 'green', chosen });
      this.count({ thing, x, y, r } as Slot, quiver ? `+${QUIVER.bundle}` : n, n < of ? 'paper' : 'dim');
      if (n < of) this.price(x + r * WIDE + 7, y - 2, cost, pack.coins);
      else text.write(x + r * WIDE + 8, y - 2, 'full', 'green', 2, 0.95);
      return;
    }
    const { gear } = thing;
    const level = pack.gear[gear];
    const ink = isArms(gear) ? WEAPONS[gear].ink : 'gold';
    this.medal(x, y, r, gear, 'paper', { chosen, glint: level === TOP, rim: level === TOP ? ink : 'dim' });
    for (let i = 0; i < TOP; i++) {
      const cx = x - 11 + CHAIN.from + i * CHAIN.step;
      const has = i < level;
      const next = i === level;
      const a = i ? cx - CHAIN.step + 10 : x + Math.round((r + 1) * WIDE) + 1;
      // The chain runs toward the step that comes next.
      for (let c = a; c <= cx - 10; c++) text.write(c, y, next && Math.sin(c * 0.9 - time * 7) > 0 ? '>' : has ? '=' : '.', has || next ? ink : 'dim', 1, 0.95);
      const can = next && pack.coins >= pack.price(gear)!;
      const beat = next && can ? 0.5 + 0.5 * Math.sin(time * 4) : 0;
      const big = r > 5;
      sym.crest(cx, y, big ? CHAIN.half : 4.4, has ? 1 : can ? 0.25 + beat * 0.5 : -1, has ? ink : 'gold', 0.98);
      text.write(cx - 1, y - 1, `${i + 1}`, has ? ink : next ? 'paper' : 'dim', big ? 3 : 2, 0.98);
      if (next) this.price(cx - 6, y + (big ? 8 : 5), pack.price(gear)!, pack.coins);
    }
  }

  private price(x: number, y: number, cost: number, coins: number): void {
    const ink: Ink = coins >= cost ? 'gold' : 'red';
    this.sym.disc(x, y + 1, 1.8, 0.95);
    this.sym.emblem(x, y + 1, 1.7, 'coin', ink, { shade: 0.95 });
    this.sym.text.write(x + 4, y, `${cost}`, ink, 2, 0.95);
  }

  /** How he is: blood, block and resolve, as they stand at the foot of the screen in a fight. */
  private body(me: Fighter): void {
    const { sym, time } = this;
    const y = 100;
    const low = me.health < me.kind.health * 0.3;
    sym.emblem(20, y, 2.6, 'life', low ? 'red' : 'green', { shade: 0.95 });
    sym.strip(time, 28, y - 1, 76, 2, me.health / me.kind.health, 0, low ? 'red' : 'green', { lean: 1, soon: me.mending / me.kind.health, light: '@' });
    const word = (x: number, s: string): void => sym.text.write(x, y - 4, s, 'dim', 2, 0.95);
    word(28, 'health');
    word(126, 'block');
    word(178, 'resolve');
    const { gone, wait, now, most } = me.ward;
    sym.emblem(118, y, 2.6, 'guard', gone ? 'red' : 'gold', { shade: 0.95 });
    sym.strip(time, 126, y - 1, 40, 2, gone ? 1 - gone / wait : now / most, 0, gone ? 'red' : 'gold', { full: gone ? '/' : '=', parts: Math.max(2, Math.round(most / 22)) });
    for (let i = 0; i < COMBAT.resolve; i++) {
      const on = me.resolve >= i + 1;
      const lean = Math.sin(time * 4.2 + i * 1.9);
      sym.text.write(178 + i * 5, y - 1, on ? (lean > 0.35 ? ')' : lean < -0.35 ? '(' : '|') : '.', on ? 'gold' : 'dim', 2, 0.95);
    }
  }

  /** The one place where a thing is looked at closely. */
  private panel(me: Fighter, { slots, at, on, note, shake, flash, ready, pad }: Leaf): void {
    const { sym, time } = this;
    const { text } = sym;
    const pack = me.pack!;
    const { thing } = slots[at]!;
    const shop = on === 'upgrades';
    this.edge();
    const jolt = Math.round(Math.sin(shake * 34) * 3 * shake);
    const mid = MID + jolt;
    const centre = (row: number, s: string, ink: Ink, size: 2 | 3 = 2): void => text.write(Math.round(mid - (s.length * size) / 2), row, s, ink, size, 0.98);
    const level = 'gear' in thing ? pack.gear[thing.gear] : 0;
    const ink: Ink = 'gear' in thing && isArms(thing.gear) ? WEAPONS[thing.gear].ink : 'gold';
    const [n, of] = 'gear' in thing ? [level, TOP] : 'item' in thing ? [pack.items[thing.item], ITEMS[thing.item].most] : 'arrows' in thing ? [pack.arrows, QUIVER.most] : [0, 0];
    this.medal(mid, 31, 12 + flash, signOf(thing), 'paper', { n, of, lit: 'gear' in thing ? ink : 'green', rim: ink, glint: true });
    const name = 'gear' in thing ? GEAR[thing.gear].names[level]! : 'item' in thing ? ITEMS[thing.item].name : 'charm' in thing ? CHARMS[thing.charm].name : 'Arrows';
    centre(47, name, 'gold', 3);
    let row = 'gear' in thing && isArms(thing.gear) ? 59 : 60;
    const line = (s: Stat, next?: Stat): void => {
      const better = next && next.text !== s.text;
      sym.emblem(PANEL.x + 9, row + 1, 2.8, s.sign, 'paper', { shade: 0.98 });
      sym.strip(time, PANEL.x + 17, row, 46, 2, s.share, 0, ink, { soon: better ? next.share - s.share : 0 });
      text.write(PANEL.x + 66, row, s.text, 'paper', 2, 0.98);
      if (better) text.write(PANEL.x + 66, row + 3, next.text, 'blue', 2, 0.98), text.write(PANEL.x + 62, row + 3, Math.sin(time * 5) > 0 ? '>' : '-', 'blue', 2, 0.98);
      text.write(PANEL.x + 17, row - 3, s.word, 'dim', 2, 0.98);
      row += next ? 10 : 9;
    };
    let act: { sign: Emblem; cost?: number } | null = null;
    if ('gear' in thing) {
      const { gear } = thing;
      if (isArms(gear)) this.wrap(WEAPONS[gear].note).forEach((s, i) => centre(51 + i * 3, s, 'dim'));
      const now = GEAR[gear].stats(level);
      const then = shop && level < TOP ? GEAR[gear].stats(level + 1) : [];
      now.forEach((s, i) => line(s, then[i]));
      if (isArms(gear)) this.skills(gear, 84, pad);
      if (shop && level < TOP) act = { sign: 'rise', cost: pack.price(gear)! };
      if (!shop && isArms(gear) && gear !== (me.wants ?? me.arms)) act = { sign: 'hand' };
    } else if ('item' in thing) {
      const it = ITEMS[thing.item];
      if (it.thrown) {
        this.wrap(it.note).forEach((s, i) => centre(51 + i * 3, s, 'dim'));
        line({ sign: 'clock', word: 'hangs', share: SMOKE.frames / 600, text: `${(SMOKE.frames / 60).toFixed(0)} s` });
        line({ sign: 'foes', word: 'around him', share: SMOKE.reach / 6, text: `${Math.round(SMOKE.reach)} m` });
        if (!shop) sym.key(mid, 86, pad ? 'pad down' : 'B', 'gold');
        act = shop && n < of ? { sign: 'bag', cost: it.cost } : null;
      } else {
      const share = me.health / me.kind.health;
      const heal = it.health + (it.over?.health ?? 0);
      line({ sign: 'life', word: 'health', share, text: `+${heal}` });
      // On his own blood stands what it would give back.
      sym.strip(time, PANEL.x + 17, row - 10, 46, 2, share, 0, 'green', { soon: heal / me.kind.health });
      if (it.stamina) line({ sign: 'breath', word: 'stamina', share: 1, text: `${it.stamina}%` });
      if (it.over) line({ sign: 'clock', word: 'lasts', share: it.over.seconds / 10, text: `${it.over.seconds} s` });
      act = shop ? (n < of ? { sign: 'bag', cost: it.cost } : null) : n && share < 1 ? { sign: thing.item } : null;
      }
    } else if ('arrows' in thing) {
      line({ sign: 'arrow', word: 'arrows', share: n / of, text: `${n}` }, shop && n < of ? { sign: 'arrow', word: 'arrows', share: Math.min(1, (n + QUIVER.bundle) / of), text: `${Math.min(of, n + QUIVER.bundle)}` } : undefined);
      if (shop && n < of) act = { sign: 'arrow', cost: QUIVER.cost };
    } else this.wrap(CHARMS[thing.charm].note).forEach((s, i) => centre(57 + i * 3, s, 'paper'));
    if (note?.text) return centre(100, note.text, note.good ? 'gold' : 'red');
    if (!act) return;
    const wide = act.cost === undefined ? 0 : 9;
    // Arrows close in on the line that waits for a second click.
    if (ready) for (let i = 0; i < 4; i++) {
      const lit = Math.floor(time * 6) % 4 === i;
      text.write(Math.round(mid) - 40 + i * 4, 101, '>', lit ? 'paper' : 'gold', 2, 0.98);
      text.write(Math.round(mid) + 38 - i * 4, 101, '<', lit ? 'paper' : 'gold', 2, 0.98);
    }
    sym.key(mid - 8 - wide, 101, pad ? 'A' : 'E', 'gold', Math.sin(time * 3) > 0.8);
    sym.emblem(mid + 4 - wide, 101, 3, act.sign, 'paper', { shade: 0.98 });
    if (act.cost !== undefined) this.price(mid + 9, 100, act.cost, pack.coins);
  }

  /** The three things only this weapon can do, with their keys and what they cost in resolve. */
  private skills(arms: Arms, y: number, pad: boolean): void {
    const { sym, time } = this;
    const { skills, ink } = WEAPONS[arms];
    skills.forEach((s, i) => {
      const x = MID + (i - 1) * 27;
      sym.crest(x, y, 7, 1, ink, 0.98);
      sym.emblem(x, y, 3.2, s.move as Emblem, 'paper', { shade: 0.98 });
      sym.text.write(x - 4, y + 9, pad ? 'XYB'[i]! : 'ZXV'[i]!, 'gold', 2, 0.98);
      if (i === 1) sym.text.write(MID - 14, y + 11, 'costs ( resolve', 'dim', 2, 0.98);
      for (let k = 0; k < s.resolve; k++) sym.text.write(x + k * 3, y + 9, Math.sin(time * 4.2 + k * 1.9 + i) > 0 ? ')' : '(', 'gold', 2, 0.98);
    });
  }

  /** Lines of about the same length. */
  private wrap(s: string): string[] {
    const lines = Math.ceil(s.length / 42);
    const most = lines > 1 ? s.length / lines + 5 : s.length;
    const out = [''];
    for (const w of s.split(' ')) {
      if ((out[out.length - 1]! + w).length > most) out.push('');
      out[out.length - 1] += `${out[out.length - 1] ? ' ' : ''}${w}`;
    }
    return out;
  }

  /** The panel's ground and a line of letters that walks around it. */
  private edge(): void {
    const { text } = this.sym;
    const { x, y, w, h } = PANEL;
    const way = 2 * (w + h);
    const mark = (k: number, cx: number, cy: number): void => {
      const run = (((k - this.time * 5) % way) + way) % 31;
      text.write(cx, cy, run < 5 ? '#' : run < 9 ? '=' : '-', run < 9 ? 'gold' : 'dim', 1, 0.98);
    };
    for (let r = 1; r < h - 1; r++) text.write(x + 1, y + r, ' '.repeat(w - 2), 'dim', 1, 0.98);
    for (let i = 0; i < w; i++) mark(i, x + i, y), mark(w + h + (w - i), x + i, y + h - 1);
    for (let i = 1; i < h - 1; i++) mark(w + i, x + w - 1, y + i), mark(way - i, x, y + i);
  }

  /** Sparks run off what was just made better. */
  private sparks(me: Fighter, { slots, at, on, flash }: Leaf): void {
    const { thing, x, y } = slots[at]!;
    const cx = on === 'upgrades' && 'gear' in thing ? x - 11 + CHAIN.from + clamp(me.pack!.gear[thing.gear] - 1, 0, TOP - 1) * CHAIN.step : x;
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const r = (1 - flash) * (12 + (i % 5) * 5) + 4;
      if (smooth(0, 0.5, flash) * 5 > i % 5) this.sym.text.write(Math.round(cx + Math.cos(a) * r * WIDE), Math.round(y + Math.sin(a) * r), '*+\''[i % 3]!, i % 4 ? 'gold' : 'paper', 1, 0.95);
    }
  }
}
