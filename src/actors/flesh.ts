import { clamp, lerp, TAU } from '../core/math';
import { at, limb, trunk, V } from './bodies';
import type { MeshBuilder, Paint, Ring } from './builder';
import { Bone, REST } from './skeleton';

/** Bare bodies: muscles that swell, the dark between them, elbows and knees made of bone. */

/** A muscle: where it sits round the limb and along it, how wide and long, and how far it stands out. */
type Swell = readonly [turn: number, t: number, wide: number, long: number, out: number];

/** Turns run from the outside of the left arm: 0 outside, 0.25 behind, 0.5 at the ribs, 0.75 in front. */
const ARM: readonly Swell[] = [
  [0.0, 0.1, 0.17, 0.26, 0.22], [0.86, 0.12, 0.09, 0.22, 0.14], [0.14, 0.14, 0.09, 0.22, 0.12],
  [0.74, 0.56, 0.13, 0.24, 0.24],
  [0.17, 0.45, 0.085, 0.24, 0.18], [0.34, 0.5, 0.085, 0.27, 0.15],
  [0.93, 1.2, 0.13, 0.22, 0.24], [0.6, 1.24, 0.13, 0.22, 0.16], [0.16, 1.3, 0.12, 0.24, 0.1],
  [0.25, 1.0, 0.07, 0.055, 0.2], [0.08, 1.9, 0.07, 0.05, 0.16], [0.6, 1.92, 0.08, 0.05, 0.08],
];
/** Lines where two muscles meet: from one point to the next. */
const ARM_LINES: readonly (readonly [number, number, number, number, number])[] = [
  [0.87, 0.36, 0.02, 0.52, 0.9], [0.13, 0.38, 0.02, 0.52, 0.8], [0.6, 0.25, 0.6, 0.85, 0.8], [0.92, 0.5, 0.88, 0.9, 0.8],
  [0.255, 0.3, 0.255, 0.72, 0.6], [0.78, 1.0, 0.76, 1.6, 0.75], [0.05, 1.15, 0.1, 1.7, 0.6],
];
const LEG: readonly Swell[] = [
  [0.82, 0.5, 0.12, 0.34, 0.1], [0.62, 0.78, 0.09, 0.14, 0.15], [0.9, 0.7, 0.09, 0.18, 0.12], [0.25, 0.5, 0.16, 0.32, 0.1],
  [0.75, 1.0, 0.1, 0.07, 0.17], [0.17, 1.3, 0.1, 0.22, 0.24], [0.35, 1.34, 0.1, 0.24, 0.26], [0.75, 1.4, 0.05, 0.4, 0.06],
  [0.0, 1.95, 0.08, 0.04, 0.16], [0.5, 1.93, 0.08, 0.04, 0.16],
];
const LEG_LINES: readonly (readonly [number, number, number, number, number])[] = [
  [0.75, 0.3, 0.72, 0.86, 0.6], [0.97, 0.3, 0.97, 0.85, 0.6], [0.26, 1.12, 0.26, 1.5, 0.8], [0.02, 1.15, 0.06, 1.7, 0.6],
];

const apart = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 1;
  return d > 0.5 ? 1 - d : d;
};
const hill = (d: number, w: number): number => Math.exp(-((d / w) ** 2));

interface Form { out: (turn: number, t: number) => number; dark: (turn: number, t: number) => number }

/** `hard` is how far the muscles show: 0 a child or an old man, 1 a smith. */
function form(swells: readonly Swell[], lines: typeof ARM_LINES, hard: number, side: number): Form {
  // The right limb is the left one in a mirror.
  const own = (turn: number): number => (side > 0 ? turn : (1.5 - turn) % 1);
  const cut = (turn: number, t: number): number => {
    let c = 0;
    for (const [a0, t0, a1, t1, deep] of lines) {
      const k = clamp((t - t0) / (t1 - t0), 0, 1);
      let span = a1 - a0;
      if (span > 0.5) span -= 1;
      if (span < -0.5) span += 1;
      c = Math.max(c, deep * hill(apart(turn, (a0 + span * k + 1) % 1), 0.05) * hill(t - clamp(t, t0, t1), 0.07));
    }
    return c;
  };
  return {
    out: (turn, t) => {
      const u = own(turn);
      let r = 1 - 0.07 * hard * cut(u, t);
      for (const [a, c, wide, long, out] of swells) r += out * (0.3 + 0.7 * hard) * hill(apart(u, a), wide) * hill(t - c, long);
      return r;
    },
    dark: (turn, t) => 1 - 0.78 * hard * cut(own(turn), t),
  };
}

const steps = (from: number, to: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n));
const along = (rows: readonly (readonly [number, number])[], t: number): number => {
  const i = Math.max(1, rows.findIndex(([k]) => k >= t));
  const [a, b] = [rows[i - 1]!, rows[i]!];
  return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]), 0, 1));
};

const BONES_ARM: readonly (readonly [number, number])[] = [[-0.22, 0.034], [-0.12, 0.052], [0.05, 0.062], [0.3, 0.058], [0.55, 0.053], [0.85, 0.045], [1, 0.043], [1.25, 0.044], [1.6, 0.037], [1.85, 0.03], [2, 0.029]];
const BONES_LEG: readonly (readonly [number, number])[] = [[0.25, 0.086], [0.6, 0.08], [0.88, 0.062], [1, 0.057], [1.3, 0.055], [1.6, 0.045], [1.85, 0.036], [2, 0.037]];

/** Bare skin from shoulder to wrist. `thick` is his build, and a strong man shows his muscles. `from` leaves out what a sleeve hides. */
export function arms(b: MeshBuilder, paint: Paint, thick = 1, hard = clamp((thick - 0.72) / 0.55, 0.1, 1), from = -0.22): void {
  const ts = steps(from, 2, from > 0 ? 17 : 20);
  for (const s of [1, -1]) {
    const f = form(ARM, ARM_LINES, hard, s);
    const t = (a: number): number => lerp(from, 2, a);
    limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR],
      ts.map((k) => [k, along(BONES_ARM, k) * thick] as [number, number]), paint, { sides: 16, start: true, shape: (u, a) => f.out(u, t(a)), tint: (u, a) => f.dark(u, t(a)) });
  }
}

/** Bare leg from the thigh to the ankle. */
export function bareLeg(b: MeshBuilder, s: number, paint: Paint, thick = 1, hard = clamp((thick - 0.7) / 0.5, 0.1, 1)): void {
  const f = form(LEG, LEG_LINES, hard, s);
  const t = (a: number): number => lerp(0.25, 2, a);
  limb(b, [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)], s > 0 ? [Bone.thighL, Bone.shinL] : [Bone.thighR, Bone.shinR],
    steps(0.25, 2, 20).map((k) => [k, along(BONES_LEG, k) * thick] as [number, number]), paint, { sides: 16, shape: (u, a) => f.out(u, t(a)), tint: (u, a) => f.dark(u, t(a)) });
}

/** A bare chest and belly. Rows give the build, the rest is carved into it. */
export function bareTorso(b: MeshBuilder, rows: readonly (readonly [y: number, rx: number, rz: number])[], paint: Paint, hard = 1): void {
  const [low, high] = [rows[0]![0], rows.at(-1)![0]];
  const ys = steps(low, high, 44);
  const g = (v: number, c: number, w: number): number => hill(v - c, w);
  /** Metres out from the plain body, and the dark, at a point given by its angle from the front and its height. */
  const carve = (turn: number, y: number): [number, number] => {
    const front = Math.sin(turn * TAU);
    // Across the body, -1 to 1, on either side the same.
    const x = Math.abs(Math.cos(turn * TAU));
    let out = 0;
    let dark = 0;
    if (front > 0) {
      const pec = clamp(1 - ((x - 0.42) / 0.46) ** 2, 0, 1) * clamp(1 - ((y - 1.345) / 0.085) ** 2, 0, 1);
      out += 0.026 * Math.sqrt(pec);
      dark += 1.0 * g(y, 1.262 + 0.05 * Math.max(0, x - 0.5), 0.017) * clamp(1.4 - Math.abs(x - 0.42) * 2.4, 0, 1);
      dark += 0.9 * g(x, 0, 0.07) * clamp((y - 0.98) / 0.05, 0, 1) * clamp((1.42 - y) / 0.03, 0, 1);
      // Three pairs on the belly, and the line that runs down to the hip on each side of them.
      for (const c of [1.215, 1.145, 1.075]) {
        out += 0.011 * g(x, 0.2, 0.15) * g(y, c, 0.027);
        dark += 0.85 * g(y, c - 0.036, 0.013) * clamp(1.6 - x * 4, 0, 1);
      }
      dark += 0.7 * g(x, 0.44, 0.07) * clamp((1.23 - y) / 0.03, 0, 1);
      for (const c of [1.235, 1.195, 1.155]) dark += 0.6 * g(y, c - 0.05 * (x - 0.75), 0.012) * clamp(1 - Math.abs(x - 0.76) * 5, 0, 1);
      dark += 0.5 * g(x, 0, 0.05) * g(y, 1.035, 0.012);
      // Collar bones.
      out += 0.008 * g(y, 1.438 + 0.012 * x, 0.009) * clamp(1.3 - x * 1.2, 0, 1);
      dark += 0.8 * g(y, 1.418 + 0.012 * x, 0.013) * clamp(x * 5, 0, 1);
    } else {
      out += 0.018 * g(x, 0.5, 0.2) * g(y, 1.36, 0.07) + 0.012 * g(x, 0.2, 0.1) * clamp((1.25 - y) / 0.06, 0, 1);
      out -= 0.014 * g(x, 0, 0.07);
      dark += 0.95 * g(x, 0, 0.08) + 0.85 * g(x, 0.3 + 0.35 * (1.42 - y), 0.06) * g(y, 1.35, 0.06) + 0.8 * g(y, 1.265 + 0.1 * (x - 0.5), 0.016) * clamp(1.4 - Math.abs(x - 0.5) * 3, 0, 1);
    }
    return [out * hard, clamp(1 - dark * 0.85 * hard, 0.16, 1)];
  };
  const size = (y: number, i: 1 | 2): number => along(rows.map((r) => [r[0], r[i]] as const), y);
  const rings: Ring[] = ys.map((y) => ({ c: V(0, y, 0), rx: size(y, 1), rz: size(y, 2), square: 2.35, skin: trunk(y), dir: V(0, 1, 0) }));
  const yAt = (a: number): number => lerp(low, high, a);
  b.tube(rings, paint, { sides: 48, capEnd: true, shape: (u, a) => 1 + carve(u, yAt(a))[0] / 0.17, tint: (u, a) => carve(u, yAt(a))[1] });
  // The neck runs out into the shoulders.
  b.bind(Bone.chest);
  const wide = size(1.4, 1);
  for (const s of [1, -1]) b.tube([{ c: V(0.022 * s, 1.53, -0.016), rx: 0.016, rz: 0.024 }, { c: V(0.075 * s, 1.488, -0.025), rx: 0.034, rz: 0.05 }, { c: V(wide * 0.68 * s, 1.448, -0.012), rx: 0.034, rz: 0.054 }, { c: V(wide * 0.98 * s, 1.425, 0), rx: 0.02, rz: 0.04 }], paint, { sides: 12, side: V(0, 1, 0), capEnd: true });
}
