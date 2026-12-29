import { clamp } from '../core/math';

interface Common {
  x: number;
  z: number;
  y0: number;
  y1: number;
  /** Thin things the camera looks past instead of moving in front of. */
  thin?: boolean;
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

/** Everything that can be stood on, bumped into or climbed. Plain shapes, no renderer. */
export class Solids {
  readonly list: Solid[] = [];

  constructor(readonly ground: GroundShape) {}

  add(...s: Solid[]): void {
    this.list.push(...s);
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
    return this.list.some((s) => s.y0 < y + 0.5 && s.y1 > y + 0.05 && this.top(s, x, z, grow) !== null);
  }

  /** The highest thing to stand on that is no higher than `reach` above y. */
  floor(x: number, z: number, y: number, reach: number, grow = 0): Floor {
    const best: Floor = { y: this.ground.height(x, z), solid: null };
    for (const s of this.list) {
      const t = this.top(s, x, z, grow);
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
      for (const s of this.list) {
        if (s.y0 > p.y + height) continue;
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
    for (const s of this.list) {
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

  /** How much of the way from a to b is clear for a ball of radius r, 0 to 1. */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): number {
    let t = 1;
    const dy = by - ay;
    for (const s of this.list) {
      if (s.thin) continue;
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
