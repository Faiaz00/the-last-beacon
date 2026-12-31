import { clamp } from '../core/math';

interface Common {
  x: number;
  z: number;
  y0: number;
  y1: number;
  /** Thin things the camera looks past instead of moving in front of. */
  thin?: boolean;
  /** A rope along an edge: it holds whoever walks into it, and nothing else. Arrows and eyes go through, and nobody stands on it. */
  rail?: boolean;
}
export interface BoxSolid extends Common {
  kind: 'box';
  turn: number;
  hx: number;
  hz: number;
  /** Extra height at the far (+z) side, for ramps and roofs. */
  rise?: number;
  /** Can be climbed. */
  ledge?: boolean;
  /** Narrow walkway along local z. */
  beam?: boolean;
  /** Straw and the like: falling on it hurts nobody. */
  soft?: boolean;
}
export interface RoundSolid extends Common {
  kind: 'round';
  r: number;
}
export type Solid = BoxSolid | RoundSolid;

export interface GroundShape {
  height(x: number, z: number): number;
}

export interface Floor {
  y: number;
  solid: Solid | null;
}
export interface Ledge {
  /** Point on the edge, straight ahead. */
  x: number;
  z: number;
  top: number;
  /** Away from the wall. */
  nx: number;
  nz: number;
  /** Too thin to stand on, so he goes over and drops down behind it. */
  hop?: boolean;
}

/** A place for two hands: a rod, a sill, an edge. He hangs in front of it and moves along it. */
export interface Hold {
  /** Middle of it, where the fingers close. */
  x: number;
  y: number;
  z: number;
  /** Away from the wall. */
  nx: number;
  nz: number;
  /** Half its length. */
  half: number;
  /** How far the wall is behind the fingers. Null for a bar in the open, which can be swung from either side. */
  wall: number | null;
  /** What pulling himself up here leads to: standing on it, or through a window and down inside. */
  over?: 'stand' | 'window';
}
export type Way = 'up' | 'down' | 'left' | 'right';
/** Where on a hold his hands are: metres to his right of its middle. */
export interface Spot {
  hold: Hold;
  s: number;
}
export const spotAt = ({ hold: h, s }: Spot): { x: number; y: number; z: number } => ({ x: h.x + h.nz * s, y: h.y, z: h.z - h.nx * s });
const nearest = (h: Hold, x: number, z: number): number => clamp((x - h.x) * h.nz - (z - h.z) * h.nx, -Math.max(0, h.half - 0.2), Math.max(0, h.half - 0.2));

/** Side of one field of the index, and how far beyond a shape people still ask about it. */
const CELL = 4;
const MARGIN = 0.9;

/** Everything that can be stood on, bumped into or climbed. Plain shapes, no renderer. */
export class Solids {
  readonly list: Solid[] = [];
  readonly holds: Hold[] = [];
  /** Straw heaps. */
  readonly soft: Solid[] = [];
  /** Shapes by the field of ground they lie on, in the order they were added. */
  private readonly fields = new Map<number, Solid[]>();
  private static readonly NONE: readonly Solid[] = [];

  constructor(readonly ground: GroundShape) {}

  add(...s: Solid[]): void {
    this.list.push(...s);
    for (const o of s) if (o.kind === 'box' && o.soft) this.soft.push(o);
    for (const o of s) this.over(o, (k) => {
      const f = this.fields.get(k);
      if (f) f.push(o);
      else this.fields.set(k, [o]);
    });
  }
  remove(s: Solid): void {
    const i = this.list.indexOf(s);
    if (i < 0) return;
    this.list.splice(i, 1);
    this.over(s, (k) => {
      const f = this.fields.get(k)!;
      f.splice(f.indexOf(s), 1);
    });
  }
  private over(s: Solid, each: (key: number) => void): void {
    const r = MARGIN + (s.kind === 'round' ? s.r : 0);
    const [c, n] = s.kind === 'box' ? [Math.abs(Math.cos(s.turn)), Math.abs(Math.sin(s.turn))] : [0, 0];
    const wx = r + (s.kind === 'box' ? s.hx * c + s.hz * n : 0);
    const wz = r + (s.kind === 'box' ? s.hx * n + s.hz * c : 0);
    for (let i = Math.floor((s.x - wx) / CELL); i <= Math.floor((s.x + wx) / CELL); i++) for (let j = Math.floor((s.z - wz) / CELL); j <= Math.floor((s.z + wz) / CELL); j++) each(i * 4096 + j);
  }
  /** Whatever may be within reach of a point. */
  private around(x: number, z: number): readonly Solid[] {
    return this.fields.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? Solids.NONE;
  }

  /** The hold he can catch from where he stands or flies: `low` to `high` above his feet, up to `far` in front. */
  catch(p: { x: number; y: number; z: number }, dx: number, dz: number, far: number, low: number, high: number, not: Hold | null = null): Spot | null {
    let best: Spot | null = null;
    let least = Infinity;
    for (const o of this.holds) {
      const up = o.y - p.y;
      if (o === not || up < low || up > high) continue;
      if (Math.hypot(o.x - p.x, o.z - p.z) > o.half + far + 0.5) continue;
      // A bar in the open is taken from the side he comes from.
      const face = o.nx * dx + o.nz * dz;
      const h: Hold = o.wall === null && face > 0 ? { ...o, nx: -o.nx, nz: -o.nz } : o;
      if (Math.abs(face) < 0.55 || (o.wall !== null && face > 0)) continue;
      const s = nearest(h, p.x, p.z);
      const at = spotAt({ hold: h, s });
      const out = (p.x - at.x) * h.nx + (p.z - at.z) * h.nz;
      const side = Math.abs((p.x - at.x) * h.nz - (p.z - at.z) * h.nx);
      if (out < -0.25 || out > far || side > 0.45) continue;
      const score = out + side + Math.abs(up - 2.1) * 0.7;
      if (score < least) [least, best] = [score, { hold: h, s }];
    }
    return best;
  }

  /** The next hold in one direction from the one he hangs on. `far` is how far he can throw himself. */
  onward(from: Spot, way: Way, far: number): Spot | null {
    const { hold: h } = from;
    const at = spotAt(from);
    let best: Spot | null = null;
    let least = Infinity;
    for (const o of this.holds) {
      if (Math.hypot(o.x - at.x, o.z - at.z) > o.half + far + 0.6 || Math.abs(o.y - h.y) > far + 0.1) continue;
      if (o === h || (o.x === h.x && o.y === h.y && o.z === h.z)) continue;
      const same = o.nx * h.nx + o.nz * h.nz;
      if (o.wall === null ? Math.abs(same) < 0.8 : same < -0.2) continue;
      const to: Hold = o.wall === null && same < 0 ? { ...o, nx: -o.nx, nz: -o.nz } : o;
      const s = nearest(to, at.x, at.z);
      const p = spotAt({ hold: to, s });
      const up = p.y - at.y;
      const side = (p.x - at.x) * h.nz - (p.z - at.z) * h.nx;
      const out = (p.x - at.x) * h.nx + (p.z - at.z) * h.nz;
      const gap = Math.hypot(up, side, out);
      if (gap > far) continue;
      // Round a corner only with a short reach.
      if (same < 0.8 && (gap > 0.95 || way === 'up' || way === 'down')) continue;
      if (same >= 0.8 && Math.abs(out) > 0.75) continue;
      let score: number;
      if (way === 'up' || way === 'down') {
        const rise = way === 'up' ? up : -up;
        if (rise < 0.2 || Math.abs(side) > 0.25 + rise * 0.55) continue;
        score = rise + Math.abs(side) * 1.4;
      } else {
        const go = way === 'right' ? side : -side;
        if (go < 0.12 && same >= 0.8) continue;
        if (Math.abs(up) > 0.25 + Math.max(go, 0) * 0.45) continue;
        score = gap + Math.abs(up) * 0.7;
      }
      if (score < least) [least, best] = [score, { hold: to, s }];
    }
    return best;
  }

  private local(s: BoxSolid, x: number, z: number): [number, number] {
    const c = Math.cos(s.turn);
    const n = Math.sin(s.turn);
    const dx = x - s.x;
    const dz = z - s.z;
    return [dx * c - dz * n, dx * n + dz * c];
  }

  /** Top of a shape at a point, or null when the point is outside it. */
  private top(s: Solid, x: number, z: number, grow: number): number | null {
    if (s.kind === 'round') return Math.hypot(x - s.x, z - s.z) <= s.r + grow ? s.y1 : null;
    const [lx, lz] = this.local(s, x, z);
    if (Math.abs(lx) > s.hx + grow || Math.abs(lz) > s.hz + grow) return null;
    return s.y1 + (s.rise ?? 0) * (clamp(lz / s.hz, -1, 1) * 0.5 + 0.5);
  }

  /** Something stands on the ground here. */
  covers(x: number, z: number, y: number, grow: number): boolean {
    return this.around(x, z).some((s) => !s.rail && s.y0 < y + 0.5 && s.y1 > y + 0.05 && this.top(s, x, z, grow) !== null);
  }

  /** The highest thing to stand on that is no higher than `reach` above y. */
  floor(x: number, z: number, y: number, reach: number, grow = 0): Floor {
    const best: Floor = { y: this.ground.height(x, z), solid: null };
    for (const s of this.around(x, z)) {
      const t = s.rail ? null : this.top(s, x, z, grow);
      if (t !== null && t > best.y && t <= y + reach) {
        best.y = t;
        best.solid = s;
      }
    }
    return best;
  }

  /** Moves a standing cylinder out of walls. Returns true when something was touched. */
  push(p: { x: number; y: number; z: number }, r: number, height: number, step: number): boolean {
    let touched = false;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const s of this.around(p.x, p.z)) {
        if (s.y0 > p.y + height) continue;
        // Through straw he wades.
        if (s.kind === 'box' && s.soft) continue;
        if (s.kind === 'round') {
          if (s.y1 <= p.y + step) continue;
          const dx = p.x - s.x;
          const dz = p.z - s.z;
          const d = Math.hypot(dx, dz);
          const gap = s.r + r;
          if (d >= gap) continue;
          const k = d > 1e-5 ? gap / d : 0;
          p.x = d > 1e-5 ? s.x + dx * k : s.x + gap;
          p.z = d > 1e-5 ? s.z + dz * k : s.z;
          moved = true;
          continue;
        }
        const [lx, lz] = this.local(s, p.x, p.z);
        const cx = clamp(lx, -s.hx, s.hx);
        const cz = clamp(lz, -s.hz, s.hz);
        const top = s.y1 + (s.rise ?? 0) * ((cz / s.hz) * 0.5 + 0.5);
        if (top <= p.y + step) continue;
        let ox = lx - cx;
        let oz = lz - cz;
        const d = Math.hypot(ox, oz);
        if (d >= r) continue;
        if (d > 1e-5) {
          ox *= (r - d) / d;
          oz *= (r - d) / d;
        } else {
          // Inside: leave by the nearest side.
          const ex = s.hx - Math.abs(lx);
          const ez = s.hz - Math.abs(lz);
          ox = ex <= ez ? Math.sign(lx || 1) * (ex + r) : 0;
          oz = ex <= ez ? 0 : Math.sign(lz || 1) * (ez + r);
        }
        const c = Math.cos(s.turn);
        const n = Math.sin(s.turn);
        p.x += ox * c + oz * n;
        p.z += -ox * n + oz * c;
        moved = true;
      }
      if (!moved) break;
      touched = true;
    }
    return touched;
  }

  /** A climbable edge straight ahead. */
  ledge(p: { x: number; y: number; z: number }, dx: number, dz: number, reach: number, lowest: number, highest: number): Ledge | null {
    let best: Ledge | null = null;
    let near = reach;
    for (const s of this.around(p.x, p.z)) {
      if (s.kind !== 'box' || !s.ledge) continue;
      const [lx, lz] = this.local(s, p.x, p.z);
      const c = Math.cos(s.turn);
      const n = Math.sin(s.turn);
      const vx = dx * c - dz * n;
      const vz = dx * n + dz * c;
      let enter = -Infinity;
      let leave = Infinity;
      let axis = 0;
      for (const [o, v, h, k] of [[lx, vx, s.hx, 0], [lz, vz, s.hz, 1]] as const) {
        if (Math.abs(v) < 1e-6) {
          if (Math.abs(o) > h) enter = Infinity;
          continue;
        }
        const a = (-Math.sign(v) * h - o) / v;
        const b = (Math.sign(v) * h - o) / v;
        if (a > enter) {
          enter = a;
          axis = k;
        }
        leave = Math.min(leave, b);
      }
      if (enter > leave || enter < 0 || enter > near) continue;
      const nx = axis === 0 ? -Math.sign(vx) : 0;
      const nz = axis === 1 ? -Math.sign(vz) : 0;
      // Only when facing it.
      if (nx * vx + nz * vz > -0.5) continue;
      const ez = lz + vz * enter;
      const top = s.y1 + (s.rise ?? 0) * (clamp(ez / s.hz, -1, 1) * 0.5 + 0.5);
      if (top - p.y < lowest || top - p.y > highest || s.y0 > p.y + 1.2) continue;
      const wx = nx * c + nz * n;
      const wz = -nx * n + nz * c;
      const edge: Ledge = { x: p.x + dx * enter, z: p.z + dz * enter, top, nx: wx, nz: wz };
      // There must be room to stand up there.
      const over = this.floor(edge.x - wx * 0.35, edge.z - wz * 0.35, top, 0.6);
      if (over.y < top - 0.3) {
        if (top - p.y > 1.15 || Math.min(s.hx, s.hz) > 0.25) continue;
        best = { ...edge, hop: true };
        near = enter;
        continue;
      }
      if (over.y > top + 0.35) continue;
      const probe = { x: edge.x - wx * 0.4, y: over.y, z: edge.z - wz * 0.4 };
      if (this.push({ ...probe }, 0.15, 1.6, 0.42)) continue;
      near = enter;
      best = { ...edge, top: over.y };
    }
    return best;
  }

  /** How much of the way from a to b is clear for a ball of radius r, 0 to 1. `all` counts thin things too, `slim` overlooks everything narrower than this. */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, all = false, slim = 0): number {
    let t = 1;
    const dy = by - ay;
    const [x0, x1] = ax < bx ? [ax, bx] : [bx, ax];
    const [z0, z1] = az < bz ? [az, bz] : [bz, az];
    for (const s of this.list) {
      if (s.rail || (s.thin && !all)) continue;
      if (slim && (s.kind === 'round' ? s.r : Math.max(s.hx, s.hz)) < slim) continue;
      // Most things are nowhere near the line.
      const wide = r + (s.kind === 'round' ? s.r : Math.hypot(s.hx, s.hz));
      if (s.x + wide < x0 || s.x - wide > x1 || s.z + wide < z0 || s.z - wide > z1) continue;
      if (s.kind === 'box' && s.rise) {
        // Roofs and ramps: walk along the line and compare with the slope itself.
        for (let i = 0; i <= 20; i++) {
          const k = (i / 20) * t;
          const y = ay + dy * k;
          const h = this.top(s, ax + (bx - ax) * k, az + (bz - az) * k, r);
          if (h === null || y > h + r || y < s.y0 - r) continue;
          t = Math.min(t, Math.max(0, k - t / 20));
          break;
        }
        continue;
      }
      const top = s.y1;
      let lo = 0;
      let hi = t;
      const slab = (o: number, d: number, a: number, b: number): void => {
        if (Math.abs(d) < 1e-9) {
          if (o < a || o > b) lo = Infinity;
          return;
        }
        lo = Math.max(lo, Math.min((a - o) / d, (b - o) / d));
        hi = Math.min(hi, Math.max((a - o) / d, (b - o) / d));
      };
      slab(ay, dy, s.y0 - r, top + r);
      if (s.kind === 'box') {
        const [px, pz] = this.local(s, ax, az);
        const [qx, qz] = this.local(s, bx, bz);
        slab(px, qx - px, -s.hx - r, s.hx + r);
        slab(pz, qz - pz, -s.hz - r, s.hz + r);
      } else {
        const ox = ax - s.x;
        const oz = az - s.z;
        const vx = bx - ax;
        const vz = bz - az;
        const a = vx * vx + vz * vz;
        const b = ox * vx + oz * vz;
        const c = ox * ox + oz * oz - (s.r + r) ** 2;
        const disc = b * b - a * c;
        if (disc < 0 || a < 1e-9) continue;
        lo = Math.max(lo, (-b - Math.sqrt(disc)) / a);
        hi = Math.min(hi, (-b + Math.sqrt(disc)) / a);
      }
      if (lo < hi) t = Math.min(t, lo);
    }
    // Land, stepped finely enough for the distances a camera uses.
    const n = 14;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (k > t) break;
      if (ay + dy * k - r < this.ground.height(ax + (bx - ax) * k, az + (bz - az) * k)) {
        t = Math.min(t, Math.max(0, (i - 1) / n));
        break;
      }
    }
    return t;
  }
}
