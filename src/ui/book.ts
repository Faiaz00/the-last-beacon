import type { Fighter } from '../combat/fighter';
import type { Pack } from '../combat/pack';
import type { Emblem } from '../content/emblems';
import type { GearName } from '../content/gear';
import { ITEMS, KEY_NAMES, type ItemName } from '../content/items';
import type { PlaceId } from '../content/places';
import type { Arms } from '../content/weapons';
import { Events } from '../core/events';
import type { Journey } from '../game/journey';
import { beside, Goods, isArms, PANEL, shelf, type Slot } from './goods';
import { paper } from './paper';
import { Scroll } from './scroll';
import { Symbols } from './symbols';
import type { TextGrid } from './textgrid';

export type Tab = 'bag' | 'upgrades' | 'map';
const TABS: readonly Tab[] = ['bag', 'upgrades', 'map'];
const SIGN: Record<Tab, Emblem> = { bag: 'bag', upgrades: 'rise', map: 'mark' };

/** Something he decided on a page. */
export type Order =
  | { do: 'hold'; arms: Arms } | { do: 'eat'; item: ItemName } | { do: 'improve'; gear: GearName } | { do: 'buy'; item: ItemName } | { do: 'arrows' }
  | { do: 'go'; to: PlaceId } | { do: 'ping'; to: PlaceId } | { do: 'close' };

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
  private readonly goods = new Goods();
  private slots: Record<'bag' | 'upgrades', Slot[]> = { bag: [], upgrades: [] };
  private readonly at = { bag: 0, upgrades: 0 };
  private time = 0;
  private flash = 0;
  private shake = 0;
  private sym!: Symbols;
  private zones: { col: number; row: number; w: number; h: number; hover?: () => void; click?: () => Order | null }[] = [];
  /** What one click has already pointed out, and the next will buy. */
  private ready = -1;
  private pointer = { col: -1, row: -1, shown: false };

  begin(tab: Tab, here: PlaceId | null, pack: Pack): void {
    this.open = true;
    for (const on of ['bag', 'upgrades'] as const) {
      const slots = shelf(on, pack);
      // Something new moves the places, so he looks at the first one again.
      if (slots.length !== this.slots[on].length) this.at[on] = 0;
      this.slots[on] = slots;
    }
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
    this.ready = -1;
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
    else this.shake = 1;
    this.events.emit(good ? 'deal' : 'refuse', null);
  }

  move(dx: number, dy: number): void {
    this.note = null;
    if (this.tab === 'map') {
      if (this.scroll.move(dx, dy)) this.events.emit('pick', null);
      return;
    }
    this.choose(beside(this.slots[this.tab], this.at[this.tab], dx, dy));
  }
  private choose(i: number): void {
    if (this.tab === 'map' || i === this.at[this.tab]) return;
    this.ready = -1;
    this.at[this.tab] = i;
    this.note = null;
    this.events.emit('pick', null);
  }

  /** A click. What costs coins wants a second one, so that nobody pays for a look. */
  private touch(i: number, me: Fighter): Order | null {
    this.choose(i);
    if (this.tab === 'upgrades' && this.ready !== i) {
      this.ready = i;
      this.note = null;
      this.events.emit('pick', null);
      return null;
    }
    return this.act(me);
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
      case 'KeyI': return this.tab === 'bag' ? { do: 'close' } : (this.turn('bag'), null);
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
    const { thing: t } = this.slots[this.tab][this.at[this.tab]]!;
    if (this.tab === 'upgrades') return 'gear' in t ? { do: 'improve', gear: t.gear } : 'item' in t ? { do: 'buy', item: t.item } : { do: 'arrows' };
    if ('item' in t) return ITEMS[t.item].thrown ? null : { do: 'eat', item: t.item };
    if ('gear' in t && isArms(t.gear)) return t.gear === (me.wants ?? me.arms) ? null : { do: 'hold', arms: t.gear };
    // What he wears stays on him.
    return null;
  }

  draw(text: TextGrid, dt: number, me: Fighter, journey: Journey | null, here: { place: PlaceId; heading: number } | null, pad: boolean): void {
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    if (this.sym?.text !== text) this.sym = new Symbols(text);
    this.zones = [];
    if (this.tab === 'map') this.scroll.draw(text, dt, journey!, here!, this.note, pad);
    else {
      const on = this.tab;
      const slots = this.slots[on];
      paper(text, this.time, 0.97, true);
      this.goods.draw(text, this.time, me, { on, slots, at: this.at[on], note: this.note, flash: this.flash, shake: this.shake, ready: this.ready === this.at[on], pad });
      slots.forEach((z, i) => this.zones.push({ ...z, hover: () => this.choose(i), click: () => this.touch(i, me) }));
      // The line at the foot of the panel is a button too.
      if (!this.note?.text) this.zones.push({ col: PANEL.x, row: PANEL.y + PANEL.h - 11, w: PANEL.w, h: 11, click: () => this.act(me) });
      this.foot(pad);
    }
    this.head(text, me);
    const { col, row, shown } = this.pointer;
    if (shown && !pad) text.write(Math.round(col) - 1, Math.round(row) - 1, Math.sin(this.time * 6) > 0 ? '+' : 'x', 'gold', 2, 0.9);
  }

  /** The pages as emblems, and what he can pay with. */
  private head(text: TextGrid, me: Fighter): void {
    const { sym, time } = this;
    let x = 22;
    for (const tab of this.tabs) {
      const on = tab === this.tab;
      sym.disc(x, 5, 4.6, 0.98);
      sym.arc(x, 5, 4.6, 0, 1, (a) => (on ? (Math.sin(a * 25 - time * 4) > 0 ? '#' : '=') : '.'), on ? 'gold' : 'dim', 0.98);
      sym.emblem(x, 5, 2.9, SIGN[tab], on ? 'gold' : 'paper', { shade: 0.98, time: on ? time : 0 });
      this.zones.push({ col: x - 8, row: 0, w: 17, h: 11, click: () => (on ? null : (this.turn(tab), null)) });
      x += 19;
      if (on) {
        text.write(x - 9, 4, tab, 'gold', 3, 0.98);
        x += tab.length * 3 + 4;
      }
    }
    const pack = me.pack!;
    let right = text.cols - 14;
    const own = (what: Emblem, n: number, ink: 'gold' | 'yellow' | 'violet', squeeze = 1): void => {
      const s = `${n}`;
      text.write(right - s.length * 3, 4, s, ink, 3, 0.98);
      right -= s.length * 3 + 6;
      sym.disc(right, 5, 3.6, 0.98);
      sym.emblem(right, 5, 3.2, what, ink, { shade: 0.98, squeeze });
      right -= 12;
    };
    own('coin', pack.coins, 'gold', 0.15 + 0.85 * Math.abs(Math.sin(time * (this.flash > 0 ? 7 : 0.9))));
    if (this.tab !== 'map') for (const k of KEY_NAMES) if (pack.keys[k]) own('key', pack.keys[k], k === 'goldKey' ? 'yellow' : 'violet');
  }

  private foot(pad: boolean): void {
    const { sym } = this;
    let x = 22;
    for (const [key, what] of [[pad ? 'LS' : 'WASD', 'eightWinds'], [pad ? 'RT' : 'Tab', 'next'], [pad ? 'B' : 'Esc', 'shut']] as const) {
      sym.key(x, 114, key, 'dim');
      sym.emblem(x + key.length + 7, 114, 2.3, what, 'dim', { shade: 0.95 });
      x += key.length * 2 + 24;
    }
  }
}
