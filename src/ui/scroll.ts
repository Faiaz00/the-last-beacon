import { landNoise } from '../content/kit';
import { PATHS, PLACE_IDS, PLACES, type PlaceId } from '../content/places';
import { Events } from '../core/events';
import { nearestOnSegment, smooth } from '../core/math';
import type { Journey } from '../game/journey';
import type { TEXT_COLORS, TextGrid } from './textgrid';

type Color = keyof typeof TEXT_COLORS;
/** Cells are taller than wide. */
const WIDE = 0.667;

/** What grows where, as letters from sparse to dense. */
const GROWTH: Record<PlaceId, string> = { yard: ' ..n%', village: ' .,_u', river: ' .%&8', ridge: " /|fY", shallows: ' ..,o', bamboo: ' |/l!', cape: " /|wY", beacon: ' .^^A' };

/** The island drawn with a brush: places, paths, what is quiet and what is not. It keeps moving while it is open. */
export class Scroll {
  open = false;
  readonly events = new Events<{ page: null; pick: null }>();
  picked: PlaceId = 'yard';
  private time = 0;
  /** Height over the sea for every cell, and which place is closest. */
  private land: Float32Array | null = null;
  private near!: Uint8Array;
  private grain!: Float32Array;

  private survey(cols: number, rows: number): void {
    const n = landNoise(311);
    this.land = new Float32Array(cols * rows);
    this.near = new Uint8Array(cols * rows);
    this.grain = new Float32Array(cols * rows);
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
        this.land[k] = 15 - Math.min(d, low * 0.92) + n(px, y, 42, 4) * 26;
        this.grain[k] = n(px * 3.1, y * 3.1, 9, 2) + 0.5;
      }
    }
  }

  begin(at: PlaceId): void {
    this.open = true;
    this.picked = at;
    this.events.emit('page', null);
  }

  close(): void {
    this.open = false;
    this.events.emit('page', null);
  }

  /** The closest place in a direction. */
  move(dx: number, dy: number): void {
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
    if (!best) return;
    this.picked = best;
    this.events.emit('pick', null);
  }

  /** Heard of: next to somewhere he has been. */
  private known(id: PlaceId, j: Journey): boolean {
    return j.visited.has(id) || PLACES[id].exits.some((e) => j.visited.has(e.to));
  }

  draw(text: TextGrid, dt: number, j: Journey, here: { place: PlaceId; heading: number }, note: string | null, pad: boolean): void {
    this.time += dt;
    const { cols, rows } = text;
    const t = this.time;
    if (!this.land || this.land.length !== cols * rows) this.survey(cols, rows);
    const { land, near, grain } = this;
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
        text.put(x, y, ch, color, h < 0 ? 0.95 : 0.9);
      }
    }
    for (const [a, b] of PATHS) {
      const known = j.visited.has(a) || j.visited.has(b);
      const both = j.visited.has(a) && j.visited.has(b);
      const [p, q] = [PLACES[a].map, PLACES[b].map];
      const n = Math.round(Math.hypot((q[0] - p[0]) * WIDE, q[1] - p[1]) / 1.7);
      if (!known) continue;
      for (let i = 1; i < n; i++) {
        const v = i / n;
        const sag = Math.sin(v * Math.PI) * 4 * Math.sin(p[0] + q[1]);
        const [x, y] = [Math.round(p[0] + (q[0] - p[0]) * v), Math.round(p[1] + (q[1] - p[1]) * v + sag)];
        // A light runs along every path he has walked.
        const lit = both && Math.abs(((t * 0.22) % 1) - v) < 0.03;
        text.write(x, y, lit ? '*' : both ? 'o' : '.', both ? 'gold' : 'paper', 1, 0.95);
      }
    }
    for (const id of PLACE_IDS) {
      const p = PLACES[id];
      const [x, y] = p.map;
      const known = this.known(id, j);
      const seen = j.visited.has(id);
      const quiet = j.beaten(id);
      const mark = id === 'beacon' && j.lit ? (Math.sin(t * 9) > 0 ? '^' : 'A') : !known ? '?' : quiet ? '+' : p.boss ? 'X' : '!';
      const pick = id === this.picked;
      const beat = pick ? Math.round(Math.sin(t * 5) * 0.6) : 0;
      text.write(x - 2, y - 1, mark, id === 'beacon' && j.lit ? 'gold' : quiet ? 'gold' : p.boss && known ? 'red' : 'paper', 3, 0.97);
      if (pick) {
        text.write(x - 6 - beat, y - 1, '[', 'gold', 3, 0.97);
        text.write(x + 2 + beat, y - 1, ']', 'gold', 3, 0.97);
      }
      const name = known ? p.name : 'unknown';
      text.write(Math.round(x - name.length), y + 3, name, pick ? 'gold' : seen ? 'paper' : 'dim', 2, 0.95);
      if (id === here.place) {
        const up = Math.round(Math.abs(Math.sin(t * 3)) * 2);
        text.write(x - 4, y - 6 - up, 'Toma', 'paper', 2, 0.97);
        text.write(x - 1, y - 4 - up, 'v', 'paper', 2, 0.97);
      }
    }
    const p = PLACES[this.picked];
    const known = this.known(this.picked, j);
    const left = p.camps.length - (j.cleared.get(p.id)?.size ?? 0);
    const state = !known ? 'nobody has told him what is there' : left === 0 ? 'quiet now' : p.boss && !j.bossDown(p.id) ? `${p.camps.find((c) => c.boss)!.title}${left > 1 ? `, and ${left - 1} more` : ''}` : `${left} ${left === 1 ? 'group' : 'groups'} of them left`;
    text.write(8, 4, ' Tsushima, November 1274 ', 'paper', 3, 0.97);
    text.write(8, 9, ` ${j.boats} boats have somebody to row them    ${j.bosses} of 3 captains gone `, 'dim', 2, 0.97);
    text.write(8, 104, ` ${known ? p.name : 'unknown'} `, 'gold', 3, 0.97);
    text.write(8, 108, ` ${known && j.visited.has(p.id) ? p.note : known ? 'a path he has not walked' : ''} `, 'paper', 2, 0.97);
    text.write(8, 111, ` ${state} `, left && known ? 'red' : 'dim', 2, 0.97);
    text.write(8, 115, note ? ` ${note} ` : pad ? ' stick: choose    B: go there    View: close ' : ' W A S D: choose    E: go there    M: close    Backspace: start over ', note ? 'red' : 'dim', 2, 0.97);
    for (const [i, line] of ['  N', 'W-+-E', '  S'].entries()) text.write(cols - 18, 105 + i * 2, line, 'dim', 2, 0.95);
  }
}
