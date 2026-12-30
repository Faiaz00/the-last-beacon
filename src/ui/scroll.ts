import type { Rarity } from '../content/chests';
import { landNoise } from '../content/kit';
import { PATHS, PLACE_IDS, PLACES, type PlaceId } from '../content/places';
import { SIGHTS } from '../content/emblems';
import { nearestOnSegment, smooth } from '../core/math';
import { LINE, night, opened, placeOf, turn } from '../game/goals';
import type { Journey } from '../game/journey';
import type { TEXT_COLORS, TextGrid } from './textgrid';

type Color = keyof typeof TEXT_COLORS;
/** Cells are taller than wide. */
const WIDE = 0.667;

/** What grows where, as letters from sparse to dense. */
const GROWTH: Record<PlaceId, string> = { yard: ' ..n%', village: ' .,_u', river: ' .%&8', ridge: " /|fY", shallows: ' ..,o', bamboo: ' |/l!', cape: " /|wY", beacon: ' .^^A', harbour: ' .,|n', temple: " .'*^", falls: ' .&%(', cave: ' ..o%', fort: ' ..,#', horde: ' .,|m' };

/** The colour of each small picture. */
const INKS: Record<PlaceId, Color> = { yard: 'paper', village: 'paper', river: 'red', ridge: 'gold', shallows: 'blue', bamboo: 'paper', cape: 'red', beacon: 'gold', harbour: 'red', temple: 'paper', falls: 'blue', cave: 'blue', fort: 'paper', horde: 'violet' };

const CHEST: Record<Rarity, Color> = { common: 'paper', fine: 'blue', rare: 'violet', relic: 'yellow' };

/** The island drawn with a brush: places, paths, what is quiet and what is not. It keeps moving while it is open. */
export class Scroll {
  picked: PlaceId = 'yard';
  private time = 0;
  /** Height over the sea for every cell, and which place is closest. */
  private land: Float32Array | null = null;
  private near!: Uint8Array;
  private grain!: Float32Array;
  /** Bare ground around every place, so its picture and name stand clear. */
  private bare!: Uint8Array;

  private survey(cols: number, rows: number): void {
    const n = landNoise(311);
    this.land = new Float32Array(cols * rows);
    this.near = new Uint8Array(cols * rows);
    this.grain = new Float32Array(cols * rows);
    this.bare = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = x * WIDE;
        let d = Infinity;
        for (const [a, b] of PATHS) {
          const [p, q] = [PLACES[a].map, PLACES[b].map];
          d = Math.min(d, nearestOnSegment(px, y, p[0] * WIDE, p[1], q[0] * WIDE, q[1]).d);
        }
        let low = Infinity;
        PLACE_IDS.forEach((id, i) => {
          const [mx, my] = PLACES[id].map;
          const o = Math.hypot(px - mx * WIDE, y - my);
          if (o < low) [low, this.near[y * cols + x]] = [o, i];
        });
        const k = y * cols + x;
        const [mx, my] = PLACES[PLACE_IDS[this.near[k]!]!].map;
        if (((x - mx) / 23) ** 2 + ((y - my + 0.5) / 11) ** 2 + 0.5 * n(x, y, 5, 2) < 1) this.bare[k] = 1;
        this.land[k] = 15 - Math.min(d, low * 0.92) + n(px, y, 42, 4) * 26;
        this.grain[k] = n(px * 3.1, y * 3.1, 9, 2) + 0.5;
      }
    }
  }

  /** The closest place in a direction. */
  move(dx: number, dy: number): boolean {
    const [x, y] = PLACES[this.picked].map;
    let best: PlaceId | null = null;
    let low = Infinity;
    for (const id of PLACE_IDS) {
      const [ox, oy] = [(PLACES[id].map[0] - x) * WIDE, PLACES[id].map[1] - y];
      const ahead = ox * dx + oy * dy;
      if (id === this.picked || ahead <= 1) continue;
      const score = ahead + Math.abs(ox * dy - oy * dx) * 2.2;
      if (score < low) [low, best] = [score, id];
    }
    if (!best) return false;
    this.picked = best;
    return true;
  }

  private under(col: number, row: number): PlaceId | null {
    let best: PlaceId | null = null;
    let low = 13;
    for (const id of PLACE_IDS) {
      const d = Math.hypot((PLACES[id].map[0] - col) * WIDE, PLACES[id].map[1] - row);
      if (d < low) [low, best] = [d, id];
    }
    return best;
  }
  /** The pointer is over a place. */
  over(col: number, row: number): boolean {
    return this.under(col, row) !== null;
  }
  /** Chooses the place under the pointer. True when that is another one. */
  touch(col: number, row: number): boolean {
    const id = this.under(col, row);
    if (!id || id === this.picked) return false;
    this.picked = id;
    return true;
  }

  /** What is there, one letter for each thing. */
  private symbols(id: PlaceId, j: Journey): { ch: string; color: Color }[] {
    const p = PLACES[id];
    const out: { ch: string; color: Color }[] = [];
    if (id === 'beacon' && j.lit) out.push({ ch: 'A', color: 'gold' });
    const done = j.cleared.get(id);
    const left = p.camps.filter((_, i) => !done?.has(i));
    if (left.some((c) => c.boss)) out.push({ ch: 'X', color: 'red' });
    const groups = left.filter((c) => !c.boss).length;
    // Many groups are a number.
    if (groups > 3) out.push({ ch: `!${groups}`, color: 'paper' }, { ch: ' ', color: 'dim' });
    else for (let i = 0; i < groups; i++) out.push({ ch: '!', color: 'paper' });
    if (!out.length) out.push({ ch: '=', color: 'dim' });
    p.works?.forEach((w, i) => !j.worked(id, i) && out.push({ ch: w.kind === 'free' ? 'n' : w.kind === 'burn' ? 'W' : 'U', color: 'gold' }));
    p.people.forEach((q) => out.push({ ch: '@', color: j.taken.has(`met:${q.who}`) ? 'dim' : 'blue' }));
    // Chests he left closed, in the colour of their light.
    if (j.visited.has(id)) p.chests?.forEach((c, i) => !j.taken.has(`chest:${id}:${i}`) && out.push({ ch: '$', color: CHEST[c.rarity] }));
    if (p.finds.some((_, i) => !j.taken.has(`${id}:${i}`))) out.push({ ch: '+', color: 'gold' });
    return out;
  }

  /** The small picture of a place, with whatever moves in it moving. */
  private sight(text: TextGrid, id: PlaceId, x: number, y: number, color: Color, lit: boolean): void {
    const t = this.time;
    SIGHTS[id].forEach((line, r) => {
      let out = '';
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]!;
        if (ch === '~' || ch === '-') out += id === 'shallows' && r < 3 ? ch : Math.sin(i * 1.5 + r * 2 - t * 2.4) > 0 ? '~' : '-';
        else if (id === 'ridge' && r === 4) out += Math.sin(i * 0.8 - t * 2.2) > 0 ? '/' : '|';
        else if (id === 'falls' && ch === '|') out += Math.sin(r * 2.1 + i * 1.7 - t * 5.5) > 0 ? '|' : ';';
        else if (ch === '.' && id === 'temple') out += Math.sin(i * 2.3 + r * 1.9 - t * 2.6) > 0.1 ? '*' : ' ';
        else if (ch === '*' && id === 'beacon') out += lit ? '*' : ' ';
        else out += ch;
      }
      // Flames and smoke lean, bamboo and leaves nod.
      const soft = id === 'cape' ? 4 - r : id === 'harbour' && r < 2 ? 1.4 : id === 'village' ? Math.max(0, 2 - r) * 1.6 : id === 'bamboo' ? (4 - r) * 0.45 : id === 'river' && r < 4 ? 1 : 0;
      text.write(x - 9 + Math.round(Math.sin(t * 2.1 + r * 0.9 + x) * 0.42 * soft), y - 8 + r * 2, out, color, 2, 0.9);
    });
  }

  draw(text: TextGrid, dt: number, j: Journey, here: { place: PlaceId; heading: number }, note: { text: string; good: boolean } | null, pad: boolean): void {
    this.time += dt;
    const { cols, rows } = text;
    const t = this.time;
    if (!this.land || this.land.length !== cols * rows) this.survey(cols, rows);
    const { land, near, grain, bare } = this;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const k = y * cols + x;
        const h = land![k]!;
        const g = grain[k]!;
        let ch = ' ';
        let color: Color = 'dim';
        if (h < 0) {
          // Rows of waves roll toward the coast and break on it.
          const w = Math.sin(h * 0.75 + t * 1.5 + g * 5) + 0.45 * Math.sin(x * 0.11 - y * 0.23 + t * 0.6);
          color = 'blue';
          if (h > -1.6) ch = Math.sin(t * 1.5 + g * 9) > -0.2 ? '~' : '-';
          else if (w > 1.02 - 0.25 * smooth(-14, 0, h)) ch = w > 1.25 ? '~' : '-';
        } else if (h < 1.1) {
          ch = g > 0.45 ? ':' : '.';
          color = 'gold';
        } else {
          const id = PLACE_IDS[near[k]!]!;
          const grows = GROWTH[id];
          const gust = Math.sin(x * 0.09 + y * 0.05 - t * 1.7 + g * 1.2);
          const level = Math.floor(Math.max(0, Math.min(0.999, (g - 0.36) * 2.2 + 0.12 * gust)) * grows.length);
          ch = grows[level]!;
          if (ch === '/' || ch === '|') ch = gust > 0.4 ? '/' : gust < -0.55 ? '\\' : '|';
          color = id === 'bamboo' || !j.visited.has(id) ? 'dim' : id === 'cape' && g > 0.62 && Math.sin(t * 7 + g * 90) > 0 ? 'red' : 'dim';
        }
        if (bare[k] && h > 0) ch = g > 0.86 ? '.' : ' ';
        text.put(x, y, ch, color, h < 0 ? 0.95 : 0.93);
      }
    }
    const open = opened(j);
    // His own mark comes first, then the next step of the story.
    const step = LINE[turn(j)]?.step;
    const next = step ? placeOf(step.test) : null;
    const to = j.ping ?? next;
    const route = to ? [here.place, ...j.way(here.place, to, open)] : [];
    for (const [a, b] of PATHS) {
      const both = j.visited.has(a) && j.visited.has(b) && open.has(a) && open.has(b);
      const shut = !open.has(a) || !open.has(b);
      const [p, q] = [PLACES[a].map, PLACES[b].map];
      const n = Math.round(Math.hypot((q[0] - p[0]) * WIDE, q[1] - p[1]) / 1.7);
      const at = route.findIndex((r, i) => i > 0 && ((r === a && route[i - 1] === b) || (r === b && route[i - 1] === a)));
      const back = at > 0 && route[at] === a;
      for (let i = 1; i < n; i++) {
        const v = i / n;
        const sag = Math.sin(v * Math.PI) * 4 * Math.sin(p[0] + q[1]);
        const [x, y] = [Math.round(p[0] + (q[0] - p[0]) * v), Math.round(p[1] + (q[1] - p[1]) * v + sag)];
        // A light runs along every path he has walked.
        const lit = both && Math.abs(((t * 0.22) % 1) - v) < 0.03;
        if (at > 0) {
          // The way to his mark runs ahead of him.
          const run = Math.sin((back ? -v : v) * n * 0.9 - t * 6) > 0;
          text.write(x, y, run ? '#' : 'o', 'blue', 1, 0.95);
        } else text.write(x, y, lit ? '*' : both ? 'o' : shut ? (i % 3 ? ' ' : 'x') : '.', both ? 'gold' : shut ? 'red' : 'paper', 1, 0.95);
      }
    }
    for (const id of PLACE_IDS) {
      const p = PLACES[id];
      const [x, y] = p.map;
      const closed = !open.has(id);
      const seen = j.visited.has(id) && !closed;
      const pick = id === this.picked;
      const things: { ch: string; color: Color }[] = closed ? [{ ch: 'X', color: 'red' }] : this.symbols(id, j);
      const ink: Color = pick ? 'gold' : closed ? 'dim' : 'paper';
      this.sight(text, id, x, y, pick ? 'gold' : closed ? 'dim' : INKS[id], j.lit);
      if (pick) {
        const beat = Math.round(Math.sin(t * 5) * 0.6);
        for (let r = 0; r < 5; r++) {
          text.write(x - 13 - beat, y - 8 + r * 2, r === 0 ? '/' : r === 4 ? '\\' : '|', 'gold', 2, 0.97);
          text.write(x + 11 + beat, y - 8 + r * 2, r === 0 ? '\\' : r === 4 ? '/' : '|', 'gold', 2, 0.97);
        }
      }
      text.write(Math.round(x - p.name.length - 2), y + 3, ` ${p.name} `, ink, 2, 0.95);
      if (seen) for (const s of [-1, 1]) text.write(x + s * (p.name.length + 2) - 1, y + 3, '-', 'gold', 2, 0.95);
      things.forEach((s, i) => text.write(Math.round(x - things.length * 2 + i * 4), y + 6, s.ch.padEnd(2), s.color, 2, 0.95));
      if (id === next && id !== j.ping) {
        // The story goes on here.
        text.write(x + 14, y - 11 + Math.round(Math.abs(Math.sin(t * 3))), '!', 'yellow', 3, 0.97);
      }
      if (id === j.ping) {
        // A flag, and rings that spread from it.
        const wave = (t * 0.7) % 1;
        for (let i = 0; i < 44; i++) {
          const a = (i / 44) * 6.283;
          const r = 9 + wave * 9;
          if (wave < 0.85) text.write(Math.round(x + (Math.cos(a) * r) / WIDE), Math.round(y - 3 + Math.sin(a) * r), '*', 'blue', 1, 0.8);
        }
        text.write(x + 14, y - 11, Math.sin(t * 5) > 0 ? '|>>' : '|~>', 'blue', 2, 0.97);
        text.write(x + 14, y - 9, '|', 'blue', 2, 0.97);
      }
      if (id === here.place) {
        const up = Math.round(Math.abs(Math.sin(t * 3)) * 2);
        text.write(x - 6, y - 13 - up, ' Toma ', 'paper', 2, 0.97);
        text.write(x - 1, y - 11 - up, 'v', 'paper', 2, 0.97);
      }
    }
    const p = PLACES[this.picked];
    const closed = !open.has(p.id);
    const seen = j.visited.has(p.id) && !closed;
    const left = p.camps.length - (j.cleared.get(p.id)?.size ?? 0);
    const state = closed ? 'the road there is still closed' : left === 0 ? 'quiet now, though somebody may have come back' : p.boss && !j.bossDown(p.id) ? `${p.camps.find((c) => c.boss)!.title}${left > 1 ? `, and ${left - 1} more` : ''}` : `${left} ${left === 1 ? 'group' : 'groups'} of them left`;
    text.write(14, 13, ` Tsushima, November 1274, ${night(j)} `, 'paper', 2, 0.97);
    text.write(14, 16, ` ${j.boats} boats have somebody to row them `, 'dim', 2, 0.97);
    text.write(14, 19, ` ${j.bosses} of 3 captains gone `, 'dim', 2, 0.97);
    text.write(14, 98, ` ${p.name} `, 'gold', 3, 0.97);
    text.write(14, 102, ` ${closed ? 'later in the story' : seen ? p.note : 'a path he has not walked'} `, 'paper', 2, 0.97);
    text.write(14, 105, ` ${state} `, left || closed ? 'red' : 'dim', 2, 0.97);
    text.write(14, 108, ` danger ${'#'.repeat(p.danger)}${'.'.repeat(5 - p.danger)} `, p.danger > 3 ? 'red' : p.danger > 1 ? 'gold' : 'paper', 2, 0.97);
    if (note?.text) text.write(14, 111, ` ${note.text} `, note.good ? 'gold' : 'red', 2, 0.97);
    text.write(14, 114, pad ? ' stick: choose   X: mark   A: go there   LT RT: page   B: close ' : ' click or P: mark    E: go there    Tab: next page    M: close ', 'dim', 2, 0.97);
    const signs: [string, Color, string][] = [['X', 'red', 'captain, or closed'], ['!', 'paper', 'enemies'], ['=', 'dim', 'quiet'], ['-', 'gold', 'he has been there'], ['@', 'blue', 'a friend'], ['+', 'gold', 'something to find'], ['n', 'gold', 'cage, W to burn, U bell'], ['$', 'violet', 'a closed chest']];
    signs.forEach(([ch, color, what], i) => {
      text.write(250, 94 + i * 3, ` ${ch} `, color, 2, 0.97);
      text.write(256, 94 + i * 3, `${what} `, 'dim', 2, 0.97);
    });
    for (const [i, line] of ['  N', 'W-+-E', '  S'].entries()) text.write(cols - 20, 14 + i * 2, line, 'dim', 2, 0.95);
  }
}
