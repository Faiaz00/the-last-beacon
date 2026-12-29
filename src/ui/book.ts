import type { Fighter } from '../combat/fighter';
import { GLYPHS } from '../content/emblems';
import { QUIVER } from '../content/bow';
import { GEAR, TOP, type GearName } from '../content/gear';
import { CHARMS, ITEMS, KEY_NAMES, KEYS, type ItemName } from '../content/items';
import type { PlaceId } from '../content/places';
import { WEAPONS, type Arms } from '../content/weapons';
import { Events } from '../core/events';
import type { Journey } from '../game/journey';
import { paper } from './paper';
import { Scroll } from './scroll';
import type { TEXT_COLORS, TextGrid } from './textgrid';

type Color = keyof typeof TEXT_COLORS;
export type Tab = 'bag' | 'upgrades' | 'map';
const TABS: readonly Tab[] = ['bag', 'upgrades', 'map'];

/** Something he decided on a page. */
export type Order =
  | { do: 'hold'; arms: Arms } | { do: 'eat'; item: ItemName } | { do: 'improve'; gear: GearName } | { do: 'buy'; item: ItemName } | { do: 'arrows' }
  | { do: 'go'; to: PlaceId } | { do: 'ping'; to: PlaceId } | { do: 'close' };

type Card = { gear: GearName } | { item: ItemName } | { arrows: true };
/** Two rows of four, the same in the bag and among the upgrades. */
const CARDS: readonly Card[] = [
  { gear: 'sword' }, { gear: 'daggers' }, { gear: 'nunchucks' }, { gear: 'armour' },
  { item: 'riceBall' }, { item: 'gourd' }, { item: 'salve' }, { gear: 'guard' },
];
/** With the bow there is one more in each row, and all of them stand closer. */
const MORE: readonly Card[] = [...CARDS.slice(0, 3), { gear: 'bow' }, ...CARDS.slice(3, 7), { arrows: true }, CARDS[7]!];
const CARD = { left: 14, top: 22, w: 70, h: 31, dx: 74, dy: 34 };
const LESS = { ...CARD, w: 57, dx: 59.5 };
const isArms = (g: GearName): g is Arms => g in WEAPONS;

/** Everything there is to look up while the world stands still: what he carries, what can be made better, the island. */
export class Book {
  open = false;
  tab: Tab = 'bag';
  /** A line at the foot of the page that answers what he just did. */
  note: { text: string; good: boolean } | null = null;
  readonly scroll = new Scroll();
  readonly events = new Events<{ page: null; pick: null; deal: null; refuse: null }>();
  /** Places can only be shown where there is an island around him. */
  mapped = true;
  private at = 0;
  private bow = false;
  private get set(): readonly Card[] {
    return this.bow ? MORE : CARDS;
  }
  private get across(): number {
    return this.set.length / 2;
  }
  private get card(): typeof CARD {
    return this.bow ? LESS : CARD;
  }
  private time = 0;
  private flash = 0;
  private zones: { col: number; row: number; w: number; h: number; hover?: () => void; click?: () => Order | null }[] = [];
  private pointer = { col: -1, row: -1, shown: false };

  begin(tab: Tab, here: PlaceId | null, bow = false): void {
    this.open = true;
    if (bow !== this.bow) this.at = 0;
    this.bow = bow;
    this.mapped = here !== null;
    this.pointer.shown = false;
    if (here) this.scroll.picked = here;
    this.turn(tab);
  }
  close(): void {
    this.open = false;
    this.events.emit('page', null);
  }
  turn(tab: Tab): void {
    this.tab = tab === 'map' && !this.mapped ? 'bag' : tab;
    this.note = null;
    this.zones = [];
    this.events.emit('page', null);
  }
  private get tabs(): readonly Tab[] {
    return this.mapped ? TABS : TABS.filter((t) => t !== 'map');
  }

  answer(text: string, good: boolean): void {
    this.note = { text, good };
    if (good) this.flash = 1;
    this.events.emit(good ? 'deal' : 'refuse', null);
  }

  move(dx: number, dy: number): void {
    this.note = null;
    if (this.tab === 'map') {
      if (this.scroll.move(dx, dy)) this.events.emit('pick', null);
      return;
    }
    const n = this.across;
    const col = ((this.at % n) + dx + n) % n;
    const row = (Math.floor(this.at / n) + dy + 2) % 2;
    this.choose(row * n + col);
  }
  private choose(i: number): void {
    if (i === this.at) return;
    this.at = i;
    this.note = null;
    this.events.emit('pick', null);
  }

  /** The pointer moved to this cell. */
  hover(col: number, row: number): void {
    const p = this.pointer;
    if (Math.abs(col - p.col) < 0.5 && Math.abs(row - p.row) < 0.5) return;
    const first = p.col < 0;
    Object.assign(p, { col, row, shown: !first });
    if (first) return;
    const z = this.zone();
    if (z) z.hover?.();
    else if (this.tab === 'map' && this.scroll.touch(col, row)) {
      this.note = null;
      this.events.emit('pick', null);
    }
  }
  private zone(): (typeof this.zones)[number] | undefined {
    const { col, row } = this.pointer;
    return this.zones.find((z) => col >= z.col && col < z.col + z.w && row >= z.row && row < z.row + z.h);
  }

  /** A key, a click or a turn of the wheel. */
  press(code: string, me: Fighter): Order | null {
    const go = (by: number): null => {
      const { tabs } = this;
      this.turn(tabs[(tabs.indexOf(this.tab) + by + tabs.length) % tabs.length]!);
      return null;
    };
    switch (code) {
      case 'Escape': return { do: 'close' };
      case 'KeyI': case 'KeyB': return this.tab === 'bag' ? { do: 'close' } : (this.turn('bag'), null);
      case 'KeyU': return this.tab === 'upgrades' ? { do: 'close' } : (this.turn('upgrades'), null);
      case 'KeyM': return this.tab === 'map' ? { do: 'close' } : (this.turn('map'), null);
      case 'Tab': case 'WheelDown': return go(1);
      case 'WheelUp': return go(-1);
      case 'KeyW': case 'ArrowUp': return this.move(0, -1), null;
      case 'KeyS': case 'ArrowDown': return this.move(0, 1), null;
      case 'KeyA': case 'ArrowLeft': return this.move(-1, 0), null;
      case 'KeyD': case 'ArrowRight': return this.move(1, 0), null;
      case 'KeyE': case 'Enter': case 'Space': return this.act(me);
      case 'KeyP': case 'Mouse2': return this.tab === 'map' ? { do: 'ping', to: this.scroll.picked } : null;
      case 'Mouse0': {
        const z = this.zone();
        if (z) return z.click?.() ?? null;
        // On the map a click says where he means to go.
        return this.tab === 'map' && this.scroll.over(this.pointer.col, this.pointer.row) ? { do: 'ping', to: this.scroll.picked } : null;
      }
      default: return null;
    }
  }

  private act(me: Fighter): Order | null {
    if (this.tab === 'map') return { do: 'go', to: this.scroll.picked };
    const c = this.set[this.at]!;
    if ('arrows' in c) {
      if (this.tab === 'upgrades') return { do: 'arrows' };
      this.answer('they are for the bow. those that lie about can be used again', false);
      return null;
    }
    if (this.tab === 'upgrades') return 'gear' in c ? { do: 'improve', gear: c.gear } : { do: 'buy', item: c.item };
    if ('item' in c) return { do: 'eat', item: c.item };
    if (isArms(c.gear)) return { do: 'hold', arms: c.gear };
    this.answer(c.gear === 'guard' ? (me.ward.gone ? 'it needs a moment' : 'it is on his sword: hold the right mouse button to block') : 'he is wearing it', false);
    return null;
  }

  draw(text: TextGrid, dt: number, me: Fighter, journey: Journey | null, here: { place: PlaceId; heading: number } | null, pad: boolean): void {
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.zones = [];
    if (this.tab === 'map') this.scroll.draw(text, dt, journey!, here!, this.note, pad);
    else {
      paper(text, this.time);
      this.cards(text, me, pad);
    }
    this.head(text, me);
    const { col, row, shown } = this.pointer;
    if (shown && !pad) text.write(Math.round(col) - 1, Math.round(row) - 1, Math.sin(this.time * 6) > 0 ? '+' : 'x', 'gold', 2, 0.9);
  }

  private head(text: TextGrid, me: Fighter): void {
    let col = 14;
    for (const tab of this.tabs) {
      const on = tab === this.tab;
      const label = on ? `[ ${tab} ]` : `  ${tab}  `;
      text.write(col, 2, label, on ? 'gold' : 'paper', 3, 0.97);
      const w = label.length * 3;
      if (on) for (let i = 0; i < w; i++) text.write(col + i, 6, Math.sin(i * 0.35 - this.time * 4) > 0.2 ? '=' : '-', 'gold', 1, 0.97);
      this.zones.push({ col, row: 0, w, h: 8, click: () => (on ? null : (this.turn(tab), null)) });
      col += w + 4;
    }
    const coins = `${me.pack!.coins} coins`;
    text.write(text.cols - 14 - coins.length * 3, 2, coins, 'gold', 3, 0.97);
    const keys = KEY_NAMES.filter((k) => me.pack!.keys[k]).map((k) => `${me.pack!.keys[k]} ${KEYS[k].name.toLowerCase()}${me.pack!.keys[k] > 1 ? 's' : ''}`).join('   ');
    if (keys && this.tab !== 'map') text.write(text.cols - 14 - keys.length * 2, 7, keys, 'yellow', 2, 0.97);
  }

  private pips(level: number): string {
    return '#'.repeat(level) + '.'.repeat(TOP - level);
  }

  private cards(text: TextGrid, me: Fighter, pad: boolean): void {
    const pack = me.pack!;
    const shop = this.tab === 'upgrades';
    const { time: t } = this;
    const held = me.wants ?? me.arms;
    text.write(14, 11, shop ? 'what coins can do. enemies further along the paths are harder: go there prepared' : `health ${Math.ceil(me.health)} of ${me.kind.health}   block ${Math.round(me.ward.most)}   breath ${Math.round(me.mover.stamina ?? 0)}   resolve ${me.resolve}`, 'paper', 2, 0.97);
    const own = [...pack.charms];
    // With a few of them only the names fit, and the newest says what it does.
    const last = own[own.length - 1];
    const charms = own.length > 2 ? `${CHARMS[last!].name}: ${CHARMS[last!].note}` : own.map((c) => `${CHARMS[c].name}: ${CHARMS[c].note}`).join(', ');
    if (!shop && own.length > 2) text.write(14, 18, own.slice(0, -1).reverse().map((c) => CHARMS[c].name.toLowerCase()).join(', ').slice(0, Math.floor((text.cols - 28) / 2)), 'paper', 2, 0.97);
    text.write(14, 15, shop ? 'coins come from everyone he beats, and from every group that is gone' : charms || 'no charm yet. they lie about the island, and in its better chests', charms && !shop ? 'gold' : 'dim', 2, 0.97);
    const { card, across } = this;
    this.set.forEach((c, i) => {
      const x = Math.round(card.left + (i % across) * card.dx);
      const y = card.top + Math.floor(i / across) * card.dy;
      const on = i === this.at;
      const gear = 'gear' in c ? c.gear : null;
      const quiver = 'arrows' in c;
      const cost = 'gear' in c ? pack.price(c.gear) : quiver ? QUIVER.cost : ITEMS[c.item].cost;
      const [many, most] = quiver ? [pack.arrows, QUIVER.most] : 'item' in c ? [pack.items[c.item], ITEMS[c.item].most] : [0, 0];
      const full = !gear && many >= most;
      const can = cost !== null && !full && pack.coins >= cost;
      const has = !!gear || many > 0;
      this.frame(text, x, y, on);
      const art = GLYPHS['gear' in c ? c.gear : quiver ? 'arrows' : c.item];
      const w = Math.max(...art.map((l) => l.length)) * 2;
      const lift = on ? Math.round(0.5 + 0.5 * Math.sin(t * 3)) : 0;
      const ink: Color = on ? 'gold' : has || shop ? 'paper' : 'dim';
      art.forEach((l, k) => text.write(Math.round(x + card.w / 2 - w / 2), y + 5 - lift + k * 2, l, ink, 2, 0.97));
      const mid = (row: number, s: string, color: Color): void => text.write(Math.round(x + card.w / 2 - s.length), y + row, s, color, 2, 0.97);
      mid(19, 'gear' in c ? GEAR[c.gear].names[pack.gear[c.gear]]! : quiver ? 'Arrows' : ITEMS[c.item].name, ink);
      mid(22, 'gear' in c ? this.pips(pack.gear[c.gear]) : `${many} of ${most}`, 'gear' in c ? 'gold' : 'paper');
      if (shop) mid(26, cost === null ? 'nothing better exists' : full ? (quiver ? 'the quiver is full' : 'his bag is full') : quiver ? `${QUIVER.bundle} for ${cost} coins` : `${cost} coins`, can ? 'gold' : cost === null ? 'dim' : 'red');
      else if (gear && isArms(gear)) mid(26, gear === held ? 'in his hand' : '', 'gold');
      else if ('item' in c) mid(26, c.item === pack.ready ? 'next for R' : '', 'gold');
      else if (!quiver) mid(26, gear === 'guard' && me.ward.gone ? 'arms tired, back soon' : 'worn', gear === 'guard' && me.ward.gone ? 'red' : 'gold');
      const go = (): Order | null => {
        this.choose(i);
        return this.act(me);
      };
      this.zones.push({ col: x, row: y, w: card.w, h: card.h, hover: () => this.choose(i), click: go });
    });
    this.detail(text, me, shop, pad);
  }

  /** A line of letters that walks around the card. */
  private frame(text: TextGrid, x: number, y: number, on: boolean): void {
    const { w, h } = this.card;
    const t = this.time * (on ? 9 : 2.5);
    const way = 2 * (w + h);
    const mark = (k: number, cx: number, cy: number): void => {
      const run = (((k - t) % way) + way) % (on ? 11 : 29);
      text.write(cx, cy, run < (on ? 7 : 3) ? (on ? '#' : '+') : on ? '=' : '.', on ? 'gold' : 'dim', 1, 0.97);
    };
    for (let r = 1; r < h - 1; r++) text.write(x + 1, y + r, ' '.repeat(w - 2), 'dim', 1, 0.97);
    for (let i = 0; i < w; i++) {
      mark(i, x + i, y);
      mark(w + h + (w - i), x + i, y + h - 1);
    }
    for (let i = 1; i < h - 1; i++) {
      mark(w + i, x + w - 1, y + i);
      mark(way - i, x, y + i);
    }
  }

  private detail(text: TextGrid, me: Fighter, shop: boolean, pad: boolean): void {
    const pack = me.pack!;
    const c = this.set[this.at]!;
    const { card, across } = this;
    const put = (row: number, s: string, color: Color, size: 2 | 3 = 2): void => text.write(14, row, ` ${s} `, color, size, 0.97);
    let doing: string;
    if ('gear' in c) {
      const g = GEAR[c.gear];
      const level = pack.gear[c.gear];
      put(92, g.names[level]!, 'gold', 3);
      const about = isArms(c.gear) ? WEAPONS[c.gear].note : c.gear === 'guard' ? 'how long he can hold a block. a red mark goes through all of them' : 'keeps some of every blow off him';
      put(97, `now: ${g.effect(level)}.  ${about}`, 'paper');
      if (shop) put(100, level < TOP ? `next: ${g.names[level + 1]}, ${g.effect(level + 1)}` : 'this is as good as it gets', level < TOP ? 'blue' : 'dim');
      doing = shop ? 'make it better' : isArms(c.gear) ? 'take it in hand' : '';
    } else if ('arrows' in c) {
      put(92, 'Arrows', 'gold', 3);
      put(97, `he carries ${pack.arrows}, and at most ${QUIVER.most}.  most of them can be picked up again`, 'paper');
      doing = shop ? `buy ${QUIVER.bundle}` : '';
    } else {
      const it = ITEMS[c.item];
      put(92, it.name, 'gold', 3);
      put(97, `${it.note}.  he carries ${pack.items[c.item]}, and at most ${it.most}`, 'paper');
      doing = shop ? 'buy one' : 'use it';
    }
    if (this.note) put(105, this.note.text, this.note.good ? 'gold' : 'red');
    if (this.flash > 0) for (let i = 0; i < 40; i++) {
      // Sparks run off the card that was made better.
      const a = i * 2.4;
      const r = (1 - this.flash) * (16 + (i % 5) * 7);
      const x = card.left + (this.at % across) * card.dx + card.w / 2;
      const y = card.top + Math.floor(this.at / across) * card.dy + card.h / 2;
      text.write(Math.round(x + Math.cos(a) * r * 1.6), Math.round(y + Math.sin(a) * r), '*+\''[i % 3]!, 'gold', 1, 0.9);
    }
    this.foot(text, pad, doing);
  }

  private foot(text: TextGrid, pad: boolean, doing: string): void {
    const own = doing ? (pad ? `A: ${doing}    ` : `E or click: ${doing}    `) : '';
    text.write(14, 114, pad ? ` ${own}stick: choose    LT RT: page    B: close ` : ` ${own}arrows or mouse: choose    Tab: next page    Esc: close `, 'dim', 2, 0.97);
  }
}
