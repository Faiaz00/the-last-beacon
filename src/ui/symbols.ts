import { EMBLEMS, type Emblem, type Stroke } from '../content/emblems';
import type { TEXT_COLORS, TextGrid } from './textgrid';

export type Ink = keyof typeof TEXT_COLORS;
/** A cell is half as tall again as it is wide. */
export const WIDE = 1.5;

/** Shapes that stand for things on screen, so words are not needed. Everything is still made of letters. */
export class Symbols {
  constructor(readonly text: TextGrid) {}

  /** A dark round ground for an emblem. */
  disc(cx: number, cy: number, r: number, shade = 0.86): void {
    for (let y = Math.ceil(-r); y <= r; y++) {
      const w = Math.sqrt(Math.max(0, r * r - y * y)) * WIDE;
      const from = Math.round(cx - w);
      this.text.write(from, Math.round(cy + y), ' '.repeat(Math.max(0, Math.round(cx + w) - from + 1)), 'dim', 1, shade);
    }
  }

  /** Part of a circle, clockwise from the top. `from` and `to` are shares of a full turn. */
  arc(cx: number, cy: number, r: number, from: number, to: number, ch: string | ((share: number) => string), ink: Ink, shade = 0.86): void {
    const n = Math.ceil(r * 2 * Math.PI * WIDE);
    let last = '';
    for (let i = Math.ceil(from * n); i < to * n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [x, y] = [Math.round(cx + Math.sin(a) * r * WIDE), Math.round(cy - Math.cos(a) * r)];
      if (last === `${x},${y}`) continue;
      last = `${x},${y}`;
      this.text.write(x, y, typeof ch === 'string' ? ch : ch(i / n), ink, 1, shade);
    }
  }

  /** A crest standing on its tip, with an edge that fills from below. */
  crest(cx: number, cy: number, half: number, filled: number, ink: Ink, shade = 0.84): void {
    for (let y = -half; y <= half; y++) {
      const w = Math.round((half - Math.abs(y)) * WIDE);
      this.text.write(cx - w, cy + y, ' '.repeat(w * 2 + 1), 'dim', 1, shade);
      const lit = (half - y) / (half * 2) <= filled;
      const [l, r] = y < 0 ? ['/', '\\'] : y > 0 ? ['\\', '/'] : ['<', '>'];
      this.text.write(cx - w, cy + y, lit ? l : '.', lit ? ink : 'dim', 1, shade);
      this.text.write(cx + w, cy + y, lit ? r : '.', lit ? ink : 'dim', 1, shade);
      if (w > 1 && lit) {
        this.text.write(cx - w + 1, cy + y, l, ink, 1, shade);
        this.text.write(cx + w - 1, cy + y, r, ink, 1, shade);
      }
    }
  }

  /** A solid emblem around its middle, `half` rows from there to its edge. A light runs over it now and then. */
  emblem(cx: number, cy: number, half: number, what: Emblem, ink: Ink, o: { shade?: number; time?: number; squeeze?: number } = {}): void {
    const { shade = 0.86, time = 0, squeeze = 1 } = o;
    for (const [x, y] of mask(what, Math.round(half * 4) / 4)) {
      const glint = time > 0 && Math.abs(((time * 24) % 120) - (x / WIDE - y + half * 2)) < 1.2;
      this.text.write(Math.round(cx + x * squeeze), Math.round(cy + y), glint ? '%' : '#', ink, 1, shade);
    }
  }

  /** A key on the keyboard. `down` presses it. */
  key(cx: number, cy: number, name: string, ink: Ink = 'gold', down = false): void {
    const w = name.length * 2 + 4;
    const x = Math.round(cx - w / 2);
    const y = Math.round(cy - 2) + (down ? 1 : 0);
    this.text.write(x, y, `.${'-'.repeat(w - 2)}.`, ink, 1, 0.92);
    for (const r of [1, 2]) this.text.write(x, y + r, `|${' '.repeat(w - 2)}|`, ink, 1, 0.92);
    this.text.write(x + 2, y + 1, name, ink, 2, 0.92);
    this.text.write(x, y + 3, `'${(down ? '-' : '=').repeat(w - 2)}'`, ink, 1, 0.92);
  }

  /** A mouse with one button lit. */
  mouse(cx: number, cy: number, button: 'left' | 'right' | null, ink: Ink = 'gold', down = false): void {
    const x = Math.round(cx - 5);
    const y = Math.round(cy - 4);
    const fill = (b: 'left' | 'right'): string => (button === b ? (down ? '####' : '%%%%') : '    ');
    const shape = [' .---.---. ', '/    |    \\', '|    |    |', '|----+----|', '|         |', '|         |', '|         |', " \\_______/ "];
    shape.forEach((l, i) => this.text.write(x, y + i, i > 0 && i < 7 ? l.replace(/ /g, '\u0020') : l, 'paper', 1, 0.92));
    for (const r of [1, 2]) {
      if (button) this.text.write(x + (button === 'left' ? 1 : 6), y + r + (down && r === 1 ? 0 : 0), fill(button), ink, 1, 0.92);
    }
    if (down && button) this.text.write(x + (button === 'left' ? 0 : 6), y - 1, "' ' '", ink, 1, 0.5);
  }

  /** What somebody has to press: a mouse button or a key. */
  press(cx: number, cy: number, what: string, down: boolean, ink: Ink = 'gold'): void {
    if (what === 'left' || what === 'right') this.mouse(cx, cy, what, ink, down);
    else this.key(cx, cy, what, ink, down);
  }
}

/** The cells an emblem covers, worked out once for each size. */
const known = new Map<string, [number, number][]>();
function mask(what: Emblem, half: number): [number, number][] {
  const key = `${what}:${half}`;
  let cells = known.get(key);
  if (cells) return cells;
  cells = [];
  const strokes: readonly Stroke[] = EMBLEMS[what];
  for (let y = -Math.ceil(half); y <= half + 0.5; y++) {
    for (let x = -Math.ceil(half * WIDE); x <= half * WIDE + 0.5; x++) {
      let on = false;
      for (const s of strokes) if (covers(s, x / WIDE / half, y / half, 0.36 / half)) on = !s.cut;
      if (on) cells.push([x, y]);
    }
  }
  known.set(key, cells);
  return cells;
}

/** `thin` is the least half width that still shows. */
function covers(s: Stroke, x: number, y: number, thin: number): boolean {
  if ('line' in s) {
    const [a, b, c, d] = s.line;
    const [ex, ey] = [c - a, d - b];
    const t = Math.max(0, Math.min(1, ((x - a) * ex + (y - b) * ey) / Math.max(1e-6, ex * ex + ey * ey)));
    return Math.hypot(x - a - ex * t, y - b - ey * t) < Math.max(s.w / 2, thin);
  }
  if ('ring' in s) {
    const [a, b, r] = s.ring;
    const d = Math.hypot(x - a, y - b);
    return d < r && (s.w === undefined || d > r - Math.max(s.w, thin * 2));
  }
  let inside = false;
  const p = s.shape;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1]! > y !== p[j + 1]! > y && x < ((p[j]! - p[i]!) * (y - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) inside = !inside;
  }
  return inside;
}
