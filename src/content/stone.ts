import * as THREE from 'three';
import type { MeshBuilder, Paint } from '../actors/builder';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { Solids } from '../world/solids';
import { block } from './kit';

type H = (x: number, z: number) => number;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const TIMBER: Paint = { color: 0x5c4028, mat: Mat.wood, gloss: 0.15 };
const IRON: Paint = { color: 0x7c848e, mat: Mat.steel, gloss: 0.5 };
const ROPE: Paint = { color: 0xb59a5e, mat: Mat.straw };

/** A bridge of living rock from wall to wall, with stone teeth hanging from it. */
export function arch(b: MeshBuilder, h: H, from: readonly [number, number, number], to: readonly [number, number, number], rise: number, r: number, rng: Rng, color: number): void {
  const [p, q] = [V(...from), V(...to)];
  const across = V(q.z - p.z, 0, p.x - q.x).normalize();
  // Both ends go on until the cliff has swallowed them.
  const out = V(p.x - q.x, 0, p.z - q.z).normalize().multiplyScalar(0.5);
  for (const [end, s] of [[p, 1], [q, -1]] as const) for (let i = 0; i < 24 && h(end.x, end.z) < end.y + r * 2.2; i++) end.addScaledVector(out, s);
  const paint: Paint = { color, mat: Mat.rock, variant: 0.5, gloss: 0.15 };
  const s = rng.range(0, 9);
  const on = (t: number): THREE.Vector3 => p.clone().lerp(q, t).add(V(0, rise * (1 - (2 * t - 1) ** 2), 0)).addScaledVector(across, Math.sin(t * 5 + s) * 0.9);
  b.tube(Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const k = r * (1.55 - 0.75 * Math.sin(t * Math.PI)) * (1 + 0.14 * Math.sin(i * 2.7 + s));
    return { c: on(t), rx: k * 1.15, rz: k * 0.85 };
  }), paint, { sides: 14, side: across, shape: (t, a) => 1 + 0.13 * Math.sin(t * TAU * 3 + a * 14 + s) + 0.08 * Math.sin(t * TAU * 7 - a * 23) });
  for (let i = 0; i < 11; i++) {
    const t = rng.range(0.14, 0.86);
    const c = on(t).addScaledVector(across, rng.range(-0.6, 0.6) * r);
    const l = rng.range(0.7, 2.3);
    c.y -= r * 0.55;
    b.tube([{ c, rx: 0.3, rz: 0.26 }, { c: c.clone().add(V(0.03, -l * 0.5, 0)), rx: 0.14, rz: 0.12 }, { c: c.clone().add(V(0, -l, 0)), rx: 0.01, rz: 0.01 }], paint, { sides: 7 });
  }
}

/** A column that water needed a long time for. Nobody shoots through it. */
export function pillar(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, r: number, h: number, rng: Rng, color: number): void {
  const paint: Paint = { color, mat: Mat.rock, variant: 0.5, gloss: 0.2 };
  const s = rng.range(0, 9);
  b.tube([[-0.6, 1.5], [0.25, 1.3], [0.9, 1.02], [h * 0.4, 0.8], [h * 0.65, 0.86], [h * 0.85, 1.05], [h, 1.3]].map(([up, k], i) => ({ c: V(x + 0.08 * Math.sin(i * 2 + s), y + up!, z + 0.08 * Math.cos(i * 1.7 + s)), rx: r * k!, rz: r * k! })), paint, {
    sides: 14, capEnd: true, shape: (t, a) => 1 + 0.1 * Math.sin(t * TAU * 4 + a * 7 + s) + 0.05 * Math.sin(t * TAU * 9),
  });
  solids.add({ kind: 'round', x, z, r: r * 1.02, y0: y - 1, y1: y + h });
}

/** A wall of squared stone, broken along the top. Each piece can be climbed where it is low. */
export function rampart(b: MeshBuilder, solids: Solids, ax: number, az: number, bx: number, bz: number, h: H, tall: number, broken: number, rng: Rng, color = 0x8b877c): void {
  const long = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(long / 2.1));
  const turn = Math.atan2(-(bz - az), bx - ax);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
    const y = h(x, z);
    const up = Math.max(0.7, tall * (1 - broken * rng.next()));
    const paint: Paint = { color: i % 2 ? color : 0x7d796f, mat: Mat.rock, variant: 0.35 };
    block(b, solids, x, y - 0.4, z, turn, long / n / 2 + 0.02, up + 0.4, 0.55, paint, { ledge: true });
    b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    // Joints, and a toothed top where it still stands.
    for (let k = 1; k * 0.62 < up; k++) for (const s of [1, -1]) b.box(V(((k % 2) - 0.5) * 0.4, k * 0.62, s * 0.56), V(long / n / 2 - 0.05, 0.022, 0.012), { color: 0x4c4a44, mat: Mat.rock });
    if (up > tall * 0.86) b.box(V(0, up + 0.24, 0), V(0.5, 0.25, 0.5), paint);
    b.place(null);
    if (up < tall * 0.6) for (let k = 0; k < 3; k++) b.blob(V(x + rng.range(-1, 1), y + 0.12, z + rng.range(0.7, 1.5) * (rng.next() < 0.5 ? 1 : -1)), V(0.3, 0.2, 0.26), paint, 6);
  }
}

/** A machine that throws stones as heavy as a man: a long arm, a box of earth, and wheels. */
export function thrower(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  const beam = (p: THREE.Vector3, q: THREE.Vector3, r: number, paint = TIMBER): void => void b.tube([{ c: p, rx: r, rz: r }, { c: q, rx: r, rz: r }], paint, { sides: 6, capStart: true, capEnd: true, side: Math.abs(q.x - p.x) > 0.7 * p.distanceTo(q) ? V(0, 0, 1) : V(1, 0, 0) });
  for (const s of [1, -1]) {
    beam(V(s * 0.8, 0.45, -1.9), V(s * 0.8, 0.45, 1.9), 0.13);
    beam(V(s * 0.8, 0.45, -1.4), V(s * 0.72, 2.9, 0), 0.1);
    beam(V(s * 0.8, 0.45, 1.4), V(s * 0.72, 2.9, 0), 0.1);
    beam(V(s * 0.8, 1.5, -0.8), V(s * 0.8, 1.5, 0.8), 0.07);
    for (const e of [-1.35, 1.35]) {
      b.tube([{ c: V(s * 0.98, 0.42, e), rx: 0.42, rz: 0.42, dir: V(1, 0, 0) }, { c: V(s * 1.12, 0.42, e), rx: 0.42, rz: 0.42, dir: V(1, 0, 0) }], TIMBER, { sides: 16, side: V(0, 1, 0), capStart: true, capEnd: true });
      b.tube([{ c: V(s * 0.99, 0.42, e), rx: 0.45, rz: 0.45, dir: V(1, 0, 0) }, { c: V(s * 1.11, 0.42, e), rx: 0.45, rz: 0.45, dir: V(1, 0, 0) }], IRON, { sides: 16, side: V(0, 1, 0) });
    }
  }
  for (const e of [-1.7, 1.7]) beam(V(-0.8, 0.45, e), V(0.8, 0.45, e), 0.11);
  beam(V(-0.95, 2.9, 0), V(0.95, 2.9, 0), 0.1, IRON);
  // The arm lies back, wound down and ready.
  const [low, high] = [V(0, 0.95, 3.5), V(0, 3.75, -1.55)];
  b.tube([{ c: low, rx: 0.07, rz: 0.07 }, { c: V(0, 2.9, 0), rx: 0.15, rz: 0.15 }, { c: high, rx: 0.16, rz: 0.16 }], TIMBER, { sides: 8, capStart: true, capEnd: true });
  for (let i = 0; i < 4; i++) b.tube([0, 0.05].map((d) => ({ c: low.clone().lerp(high, 0.3 + i * 0.12 + d * 0.3), rx: 0.16, rz: 0.16 })), ROPE, { sides: 8 });
  b.box(V(0, 2.85, -1.6), V(0.55, 0.6, 0.5), TIMBER);
  for (const s of [0.35, -0.35]) b.box(V(0, 2.85 + s, -1.6), V(0.57, 0.04, 0.52), IRON);
  b.tube([{ c: low, rx: 0.02, rz: 0.02 }, { c: V(0, 0.35, 2.7), rx: 0.02, rz: 0.02 }], ROPE, { sides: 5 });
  b.blob(V(0, 0.32, 2.5), V(0.3, 0.28, 0.3), { color: 0x7d796f, mat: Mat.rock }, 8);
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 1.1, hz: 2, y0: y - 0.5, y1: y + 2.9 });
}

/** A plain post for a line to hang from. */
export function post(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, up: number): void {
  b.tube([{ c: V(x, y - 0.2, z), rx: 0.065, rz: 0.065 }, { c: V(x, y + up, z), rx: 0.05, rz: 0.05 }], TIMBER, { sides: 8, capEnd: true });
  solids.add({ kind: 'round', x, z, r: 0.08, y0: y - 0.2, y1: y + up, thin: true });
}

/** Saddles over a rail, one behind the other, on a bed of hay. */
export function saddles(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, rng: Rng): void {
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  b.blob(V(0, 0.25, 0), V(1.7, 0.55, 0.95), ROPE, 12, (n) => 1 + 0.08 * Math.sin(n.x * 9) * Math.cos(n.z * 8));
  for (const s of [-1.35, 1.35]) b.tube([{ c: V(s, -0.2, 0), rx: 0.07, rz: 0.07 }, { c: V(s, 1.35, 0), rx: 0.06, rz: 0.06 }], TIMBER, { sides: 7, capEnd: true });
  b.tube([{ c: V(-1.6, 1.28, 0), rx: 0.06, rz: 0.06 }, { c: V(1.6, 1.28, 0), rx: 0.06, rz: 0.06 }], TIMBER, { sides: 7, side: V(0, 0, 1), capStart: true, capEnd: true });
  for (let i = 0; i < 4; i++) {
    const c = [0x7a3a24, 0x2f4fa0, 0x8a5a2c, 0x6e1f28][i]!;
    const o = -1 + i * 0.66;
    b.sheet(4, 8, 0.5, 1.4, (u, v) => {
      const a = (v - 0.5) * 2;
      return V(o + (u - 0.5) * 0.5, 1.38 - 0.62 * Math.abs(a) ** 1.7, a * 0.4);
    }, { color: c, mat: Mat.cloth, variant: 1 });
    b.blob(V(o, 1.42, 0), V(0.21, 0.075, 0.15), { color: 0x5a3420, mat: Mat.wood, gloss: 0.5 }, 9);
    for (const e of [1, -1]) b.blob(V(o + e * 0.19, 1.51, 0), V(0.035, 0.09, 0.11), { color: 0xc79a3c, mat: Mat.steel, gloss: 0.6 }, 7);
    for (const e of [1, -1]) b.tube([{ c: V(o, 1.0, e * 0.42), rx: 0.05, rz: 0.012 }, { c: V(o, 0.72 + rng.range(-0.04, 0.04), e * 0.44), rx: 0.06, rz: 0.014 }], IRON, { sides: 6 });
  }
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 1.6, hz: 0.65, y0: y - 0.5, y1: y + 1.4 });
}
