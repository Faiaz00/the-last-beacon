import type { Fighter } from '../combat/fighter';
import { HELP } from '../content/keys';
import { ISLAND, LESSONS, STRIKES, type Tile } from '../content/howto';
import { OPTIONS, OPTION_NAMES, type OptionName } from '../content/settings';
import { WEAPONS } from '../content/weapons';
import { Events } from '../core/events';
import { smooth } from '../core/math';
import { range, type Settings } from '../game/settings';
import { banner } from './banner';
import { paper } from './paper';
import { Symbols } from './symbols';
import type { TEXT_COLORS, TextGrid } from './textgrid';

type Color = keyof typeof TEXT_COLORS;
export type Sheet = 'main' | 'pause' | 'settings' | 'how' | 'bye';
export type Choice = { do: 'resume' } | { do: 'open'; tab: 'bag' | 'upgrades' | 'map' } | { do: 'again' } | { do: 'more' } | { do: 'begin' } | { do: 'title' } | { do: 'exit' };
interface Row { name: string; note: string; pick: () => Choice | null; danger?: boolean }

const CHAPTERS = ['fighting', 'keys', 'the island'] as const;
const LEFT = 20;
/** Where the scales of the settings stand. */
const SCALE = { col: 130, step: 5, top: 17, row: 6 } as const;

/** The page behind Esc: go on, look something up, set something, learn how to play, or begin again. */
export class Menu {
  open = false;
  sheet: Sheet = 'pause';
  readonly events = new Events<{ page: null; pick: null; deal: null; refuse: null }>();
  /** What the pause page says about where he is. */
  where: { name: string; note: string; mapped: boolean; begun?: boolean; night?: string; lit?: boolean; round?: number } = { name: '', note: '', mapped: false };
  private readonly at: Record<Sheet, number> = { main: 0, pause: 0, settings: 0, how: 0, bye: 0 };
  private time = 0;
  /** The page that was opened first. Esc leaves from there. */
  private root: Sheet = 'pause';
  private sure = false;
  private note = '';
  private zones: { col: number; row: number; w: number; h: number; hover?: () => void; click?: () => Choice | null }[] = [];
  private readonly pointer = { col: -1, row: -1, shown: false };

  constructor(private readonly settings: Settings) {}

  begin(sheet: Sheet = 'pause'): void {
    this.open = true;
    this.root = sheet;
    this.at.pause = this.at.main = 0;
    Object.assign(this.pointer, { col: -1, row: -1, shown: false });
    this.turn(sheet);
  }
  close(): void {
    this.open = false;
    this.events.emit('page', null);
  }
  private turn(sheet: Sheet): null {
    this.sheet = sheet;
    this.sure = false;
    this.note = '';
    this.zones = [];
    this.events.emit('page', null);
    return null;
  }
  refuse(note: string): void {
    this.note = note;
    this.events.emit('refuse', null);
  }

  /** The page that settings and lessons go back to. */
  private get base(): Sheet {
    return this.root === 'main' ? 'main' : 'pause';
  }
  farewell(): void {
    this.turn('bye');
  }
  /** He has left. */
  get gone(): boolean {
    return this.open && this.sheet === 'bye';
  }

  private get first(): Row[] {
    const { begun, lit, round = 0 } = this.where;
    return [
      { name: begun ? 'continue' : 'begin', note: begun ? this.where.name.toLowerCase() : 'eight nights to light one fire', pick: () => ({ do: 'begin' }) },
      ...(lit ? [{ name: 'once more', note: `the eight nights again${round ? `, for the ${round + 2 > 3 ? `${round + 2}th` : '3rd'} time` : ''}. he keeps what he owns, and they are harder`, pick: (): Choice => ({ do: 'more' }) }] : []),
      ...(begun ? [{ name: this.sure ? 'really start again?' : 'new journey', note: this.sure ? 'once more forgets the whole journey. anything else keeps it' : 'forgets the old one and begins in the drill yard. settings stay', danger: this.sure, pick: (): Choice | null => {
        if (this.sure) return { do: 'again' };
        this.sure = true;
        this.events.emit('refuse', null);
        return null;
      } }] : []),
      { name: 'how to play', note: 'the three attacks, every key, and what to do on the island', pick: () => this.turn('how') },
      { name: 'settings', note: 'look speed, camera, brightness, sound', pick: () => this.turn('settings') },
      { name: 'exit', note: 'the journey is kept', pick: () => ({ do: 'exit' }) },
    ];
  }

  private get rows(): Row[] {
    if (this.sheet === 'main') return this.first;
    const { mapped } = this.where;
    return [
      { name: 'resume', note: 'back to the island', pick: () => ({ do: 'resume' }) },
      { name: 'how to play', note: 'the three attacks, every key, and what to do on the island', pick: () => this.turn('how') },
      { name: 'settings', note: 'look speed, camera, brightness, sound', pick: () => this.turn('settings') },
      { name: 'bag', note: 'weapons and food', pick: () => ({ do: 'open', tab: 'bag' }) },
      { name: 'upgrades', note: 'what coins can do', pick: () => ({ do: 'open', tab: 'upgrades' }) },
      ...(mapped ? [
        { name: 'map', note: 'the island, and how far the story has come', pick: (): Choice => ({ do: 'open', tab: 'map' }) },
        { name: 'main menu', note: 'new journey, or leave. everything won so far is kept', pick: (): Choice => ({ do: 'title' }) },
        { name: 'exit', note: 'leave the game. everything won so far is kept', pick: (): Choice => ({ do: 'exit' }) },
      ] : []),
    ];
  }
  private get count(): number {
    return this.sheet === 'bye' ? 1 : this.sheet === 'pause' || this.sheet === 'main' ? this.rows.length : this.sheet === 'settings' ? OPTION_NAMES.length + 1 : CHAPTERS.length;
  }

  private choose(i: number): void {
    const n = this.count;
    const next = (i + n) % n;
    if (next === this.at[this.sheet]) return;
    this.at[this.sheet] = next;
    this.sure = false;
    this.note = '';
    this.events.emit(this.sheet === 'how' ? 'page' : 'pick', null);
  }

  move(dx: number, dy: number): void {
    const { sheet, at } = this;
    if (sheet === 'how') this.choose(at.how + (dx || dy));
    else if (dy) this.choose(at[sheet] + dy);
    else if (sheet === 'settings') this.change(OPTION_NAMES[at.settings], dx);
  }
  private change(n: OptionName | undefined, by: number): void {
    if (n && this.settings.step(n, by)) this.events.emit('pick', null);
  }

  hover(col: number, row: number): void {
    const p = this.pointer;
    if (Math.abs(col - p.col) < 0.5 && Math.abs(row - p.row) < 0.5) return;
    const first = p.col < 0;
    Object.assign(p, { col, row, shown: !first });
    if (!first) this.zone()?.hover?.();
  }
  private zone(): (typeof this.zones)[number] | undefined {
    const { col, row } = this.pointer;
    return this.zones.find((z) => col >= z.col && col < z.col + z.w && row >= z.row && row < z.row + z.h);
  }

  press(code: string): Choice | null {
    const { sheet, at } = this;
    if (sheet === 'bye') return code.startsWith('Wheel') ? null : { do: 'title' };
    if (sheet === 'main' && (code === 'Escape' || code === 'Backspace')) return (this.sure = false), null;
    switch (code) {
      case 'Escape': return sheet === 'pause' || sheet === this.root ? { do: 'resume' } : this.turn(this.base);
      case 'Backspace': return sheet === 'pause' ? null : this.turn(this.base);
      case 'KeyH': return sheet !== 'how' ? this.turn('how') : this.root === 'how' ? { do: 'resume' } : this.turn(this.base);
      case 'KeyW': case 'ArrowUp': return this.move(0, -1), null;
      case 'KeyS': case 'ArrowDown': return this.move(0, 1), null;
      case 'KeyA': case 'ArrowLeft': return this.move(-1, 0), null;
      case 'KeyD': case 'ArrowRight': case 'Tab': return this.move(1, 0), null;
      case 'WheelUp': return this.wheel(1), null;
      case 'WheelDown': return this.wheel(-1), null;
      case 'KeyE': case 'Enter': case 'Space':
        if (sheet === 'pause' || sheet === 'main') return this.rows[at[sheet]]!.pick();
        if (sheet === 'how') return this.move(1, 0), null;
        return this.act(at.settings);
      case 'Mouse0': return this.zone()?.click?.() ?? null;
      default: return null;
    }
  }
  private wheel(up: number): void {
    if (this.sheet === 'settings') this.change(OPTION_NAMES[this.at.settings], up);
    else this.move(0, -up);
  }
  private act(i: number): null {
    const n = OPTION_NAMES[i];
    if (n) this.change(n, 1);
    else {
      this.settings.reset();
      this.note = 'everything is as it was at first';
      this.events.emit('deal', null);
    }
    return null;
  }

  draw(text: TextGrid, dt: number, me: Fighter, pad: boolean): void {
    this.time += dt;
    this.zones = [];
    // On the pause page the island still shows through, so he sees where he stands.
    if (this.sheet === 'pause' || this.sheet === 'main') this.veil(text);
    else if (this.sheet === 'bye') this.night(text);
    else paper(text, this.time);
    if (this.sheet === 'bye') return;
    if (this.sheet === 'main') this.main(text, pad);
    else if (this.sheet === 'pause') this.pause(text, me, pad);
    else if (this.sheet === 'settings') this.setting(text, pad);
    else this.how(text, pad);
    const { col, row, shown } = this.pointer;
    if (shown && !pad) text.write(Math.round(col) - 1, Math.round(row) - 1, Math.sin(this.time * 6) > 0 ? '+' : 'x', 'gold', 2, 0.9);
  }

  /** A curtain on the left with a hem that moves. */
  private veil(text: TextGrid): void {
    const t = this.time;
    for (let y = 0; y < text.rows; y++) {
      const hem = 164 + Math.sin(y * 0.09 + t * 0.9) * 4 + Math.sin(y * 0.23 - t * 1.4) * 2;
      for (let x = 0; x < text.cols; x++) {
        const d = hem - x;
        if (d > 0) {
          const w = Math.sin(x * 0.05 + y * 0.11 - t * 0.6) + Math.sin(y * 0.07 + t * 0.3);
          text.put(x, y, d < 1.5 ? '|' : d < 4 ? ':' : w > 1.72 ? '.' : ' ', d < 1.5 ? 'red' : 'dim', 0.9);
        }
      }
    }
  }

  private title(text: TextGrid, s: string): void {
    text.write(LEFT, 5, s, 'gold', 3, 0.97);
    for (let i = 0; i < s.length * 3; i++) text.write(LEFT + i, 9, Math.sin(i * 0.3 - this.time * 4) > 0.2 ? '=' : '-', 'gold', 1, 0.97);
  }
  private foot(text: TextGrid, s: string): void {
    text.write(LEFT, 114, ` ${s} `, 'dim', 2, 0.97);
  }

  private pause(text: TextGrid, me: Fighter, pad: boolean): void {
    const { where } = this;
    this.title(text, 'paused');
    if (where.name) text.write(LEFT, 13, `${where.name.toLowerCase()}${where.note ? `, ${where.note}` : ''}`.slice(0, 68), 'paper', 2, 0.9);
    this.choices(text, 22, 8);
    const y = 92;
    const line = (n: number, name: string, s: string): void => {
      text.write(LEFT, y + n * 3, name.padEnd(9), 'dim', 2, 0.9);
      text.write(LEFT + 20, y + n * 3, s, 'paper', 2, 0.9);
    };
    line(0, 'health', `${Math.ceil(me.health)} of ${me.kind.health}`);
    line(1, 'weapon', WEAPONS[me.arms].name);
    line(2, 'coins', `${me.pack?.coins ?? 0}`);
    if (this.note) text.write(LEFT, y + 11, this.note, 'red', 2, 0.95);
    this.foot(text, pad ? 'stick: choose    A: open    B: resume' : 'arrows or mouse: choose    Enter: open    Esc: resume');
  }

  /** The first page of all: the name of the game in letters that burn, over the island as it is right now. */
  private main(text: TextGrid, pad: boolean): void {
    const t = this.time;
    text.write(LEFT, 12, 'tsushima, november 1274', 'dim', 2, 0.9);
    const w = banner(text, LEFT, 17, 'THE LAST', 11, t);
    banner(text, LEFT, 31, 'BEACON', 15, t + 1.3);
    // Sparks leave the letters.
    for (let i = 0; i < 26; i++) {
      const k = (t * (0.16 + (i % 5) * 0.03) + i * 0.381) % 1;
      const x = LEFT + ((i * 37) % w) + Math.sin(t * 1.3 + i) * 3 + k * 14;
      text.write(Math.round(x), Math.round(44 - k * 38), k > 0.7 ? '.' : i % 3 ? "'" : '*', k > 0.55 ? 'red' : 'gold', 1, 0.3);
    }
    this.choices(text, 56, 9);
    this.foot(text, pad ? 'stick: choose    A: open' : 'arrows or mouse: choose    Enter: open');
  }

  /** The window could not close by itself. */
  private night(text: TextGrid): void {
    const t = this.time;
    for (let y = 0; y < text.rows; y++) {
      for (let x = 0; x < text.cols; x++) {
        const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const star = s - Math.floor(s);
        const sea = y > 84 && Math.sin(x * 0.07 + Math.sin(y * 0.9) * 2 + t * (0.4 + (y - 84) * 0.02)) > 0.86;
        text.put(x, y, sea ? '~' : star > 0.997 && y < 80 && Math.sin(t * 1.7 + star * 9e3) > -0.5 ? (star > 0.9988 ? '+' : '.') : ' ', sea ? 'blue' : 'dim', 1);
      }
    }
    // One small fire on a far shore.
    for (let i = 0; i < 14; i++) text.write(160 + Math.round(Math.sin(t * 5 + i * 2.3) * (1.6 - i * 0.1)), 82 - Math.floor(i / 2), i > 9 ? "'" : '*', i > 7 ? 'red' : 'gold', 1, 1);
    const mid = (row: number, s: string, ink: Color, size: 2 | 3): void => text.write(Math.round(text.cols / 2 - (s.length * size) / 2), row, s, ink, size, 1);
    mid(42, 'the journey is kept', 'paper', 3);
    mid(49, 'you can close this window now', 'gold', 2);
    mid(100, 'any key goes back', 'dim', 2);
  }

  private choices(text: TextGrid, top: number, gap: number): void {
    const t = this.time;
    const { rows, sheet } = this;
    rows.forEach((r, i) => {
      const on = i === this.at[sheet];
      const y = top + i * gap;
      const ink: Color = r.danger ? (on ? 'scarlet' : 'red') : on ? 'gold' : 'paper';
      const slide = on ? 6 + Math.round(1.2 * Math.sin(t * 5)) : 0;
      if (on) text.write(LEFT, y, '>', ink, 3, 0.95);
      text.write(LEFT + slide, y, r.name, ink, 3, 0.95);
      if (on) text.write(LEFT + 6, y + 4, r.note, 'dim', 2, 0.95);
      this.zones.push({ col: LEFT - 4, row: y - 2, w: 140, h: gap, hover: () => this.choose(i), click: () => (this.choose(i), r.pick()) });
    });
  }

  private back(text: TextGrid, pad: boolean, s: string): void {
    this.foot(text, `${s}    ${pad ? 'B' : 'Esc'}: back`);
    text.write(text.cols - 40, 5, '< back', 'paper', 3, 0.97);
    this.zones.push({ col: text.cols - 44, row: 2, w: 40, h: 9, click: () => (this.sheet === this.root ? { do: 'resume' } : this.turn(this.base)) });
  }

  private setting(text: TextGrid, pad: boolean): void {
    this.title(text, 'settings');
    let y: number = SCALE.top;
    let group = '';
    const { now } = this.settings;
    OPTION_NAMES.forEach((n, i) => {
      const o = OPTIONS[n];
      if (o.group !== group) {
        group = o.group;
        y += i ? 3 : 0;
        text.write(LEFT, y, group, 'blue', 2, 0.97);
        for (let k = 0; k < 220; k++) text.write(LEFT + 14 + k, y + 1, Math.sin(k * 0.11 - this.time * 1.8) > 0.6 ? '=' : '-', 'dim', 1, 0.97);
        y += 4;
      }
      const on = i === this.at.settings;
      const ink: Color = on ? 'gold' : 'paper';
      if (on) text.write(LEFT, y, '>', 'gold', 2, 0.97);
      text.write(LEFT + 5, y, o.name, ink, 2, 0.97);
      const [least, most] = range(n);
      const { col, step } = SCALE;
      let click: () => null;
      if (o.most !== undefined) {
        for (let v = least + 1; v <= most; v++) {
          const full = v <= now[n];
          const wave = Math.sin(v * 0.9 - this.time * 4) > 0.7;
          text.write(col + (v - least - 1) * step, y, full ? (wave ? '%%' : '##') : '..', full ? ink : 'dim', 2, 0.97);
        }
        text.write(col + 10 * step + 6, y, String(now[n]), ink, 2, 0.97);
        click = () => {
          if (this.pointer.col >= col - step && this.settings.set(n, least + Math.max(0, Math.ceil((this.pointer.col - col) / step)))) this.events.emit('pick', null);
          return null;
        };
      } else {
        const word = o.names ? o.names[now[n]]! : now[n] ? 'on' : 'off';
        text.write(col, y, `< ${word} >`, now[n] || o.names ? ink : 'dim', 2, 0.97);
        click = () => (this.change(n, 1), null);
      }
      this.zones.push({ col: LEFT, row: y - 1, w: 240, h: 4, hover: () => this.choose(i), click });
      y += 4;
    });
    const last = OPTION_NAMES.length;
    const on = this.at.settings === last;
    y += 3;
    text.write(LEFT, y, `${on ? '> ' : '  '} as it was at first`, on ? 'gold' : 'paper', 2, 0.97);
    this.zones.push({ col: LEFT, row: y - 1, w: 240, h: 4, hover: () => this.choose(last), click: () => this.act(last) });
    const n = OPTION_NAMES[this.at.settings];
    text.write(LEFT, 107, this.note || (n ? OPTIONS[n].note : 'puts every setting back'), 'gold', 2, 0.97);
    this.back(text, pad, pad ? 'stick: choose and change' : 'up, down: choose    left, right, wheel or click: change');
  }

  /** A great asterisk made of small ones, with the ring that closes on it. */
  private star(text: TextGrid, cx: number, cy: number, color: Color, ring: number): void {
    const { time: t } = this;
    const now = ring < 0.06;
    const r0 = 11 * (1 + 0.05 * Math.sin(t * 7)) * (now ? 1.18 : 1);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (let r = 0.5; r <= r0; r += 0.8) {
        for (let s = -1.7; s <= 1.7; s += 0.85) {
          const x = cx + (Math.sin(a) * r + Math.cos(a) * s) * 1.5;
          const y = cy - Math.cos(a) * r + Math.sin(a) * s;
          text.write(Math.round(x), Math.round(y), '*', color, 1, 0.97);
        }
      }
    }
    const r = 12.5 + ring * 9;
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * Math.PI * 2 + t;
      text.write(Math.round(cx + Math.sin(a) * r * 1.5), Math.round(cy - Math.cos(a) * r), '+', now ? 'paper' : color, 1, 0.97);
    }
  }

  private how(text: TextGrid, pad: boolean): void {
    this.title(text, 'how to play');
    let col = 74;
    CHAPTERS.forEach((c, i) => {
      const on = i === this.at.how;
      const s = on ? `[ ${c} ]` : `  ${c}  `;
      text.write(col, 6, s, on ? 'gold' : 'paper', 2, 0.97);
      this.zones.push({ col, row: 3, w: s.length * 2, h: 8, click: () => (this.choose(i), null) });
      col += s.length * 2 + 4;
    });
    const page = CHAPTERS[this.at.how]!;
    if (page === 'fighting') this.fighting(text, pad);
    else if (page === 'keys') this.keys(text, pad);
    else ISLAND.forEach((l, i) => this.tile(text, LEFT + 2 + (i % 4) * 73, 20 + Math.floor(i / 4) * 44, l, i, pad));
    this.back(text, pad, pad ? 'stick: next page' : 'left, right or click: next page');
  }

  /** One thing to know: its picture, the key for it, and a line or two. */
  private tile(text: TextGrid, x: number, y: number, l: Tile, i: number, pad: boolean): void {
    const sym = new Symbols(text);
    const down = (this.time + i * 0.21) % 1.8 > 1.4;
    sym.arc(x + 14, y + 8, 10.5, 0, 1, (s) => (Math.sin(s * 30 - this.time * 2) > 0.5 ? '=' : '-'), 'dim', 0.97);
    sym.emblem(x + 14, y + 8, 7.4, l.sign, 'gold', { shade: 0.97, time: this.time + i });
    const press = pad ? l.pad : l.press;
    if (press) sym.press(x + 36 + press.length, y + 8, press, down, 'paper');
    l.lines.forEach((s, k) => text.write(x, y + 22 + k * 3, s, 'paper', 2, 0.97));
  }

  private fighting(text: TextGrid, pad: boolean): void {
    // One blow after another: the ring closes, it falls, a breath, and again.
    const beat = (this.time % 2.2) / 2.2;
    const ring = 1 - smooth(0.1, 0.7, beat);
    const landed = beat > 0.62 && beat < 0.85;
    const sym = new Symbols(text);
    STRIKES.forEach((s, i) => {
      const x = LEFT + i * 98;
      const mid = x + 32;
      if (s.mark) this.star(text, mid, 32, s.color, ring);
      else {
        // A plain blade that falls, with a glint running along it.
        const a = -0.9 + 1.9 * smooth(0.55, 0.75, beat);
        for (let r = 0; r < 19; r++) text.write(Math.round(mid - 12 + Math.sin(a) * r * 1.6), Math.round(43 - Math.cos(a) * r), r < 4 ? '#' : Math.abs(r - ((this.time * 22) % 26)) < 1.5 ? '*' : '/', r < 4 ? 'dim' : 'paper', 2, 0.97);
      }
      // What to press is held for a block, and pressed at the right moment for the other two.
      sym.press(mid, 62, pad ? s.pad : s.press, s.mark ? landed : beat > 0.35 && beat < 0.9, 'gold');
      text.write(Math.round(mid - s.how.length), 70, s.how, s.color, 2, 0.97);
    });
    LESSONS.forEach((l, i) => this.tile(text, LEFT + 18 + i * 98, 78, l, i, pad));
  }

  private keys(text: TextGrid, pad: boolean): void {
    const sym = new Symbols(text);
    HELP.forEach((list, c) => list.forEach((h, i) => {
      const x = LEFT + c * 98;
      const y = 22 + i * 12;
      const down = (this.time * 0.9 - i * 0.16 - c * 0.5) % 3 > 2.6;
      if (pad) text.write(x, y - 1, h.pad, 'gold', 2, 0.97);
      else {
        let at = x;
        for (const k of h.keys) {
          const button = k === 'left' || k === 'right' || k === 'mouse';
          const w = button ? 11 : k.length * 2 + 4;
          if (button) sym.mouse(at + 5, y + 0.5, k === 'mouse' ? null : k, 'gold', down);
          else sym.key(at + w / 2, y, k, 'gold', down);
          at += w + 1;
        }
      }
      sym.emblem(x + 38, y, 4, h.sign, 'paper', { shade: 0.97, time: this.time + i * 0.3 + c });
      text.write(x + 48, y - 1, h.what, 'paper', 2, 0.97);
    }));
  }
}
