import * as THREE from 'three';
import type { MeshBuilder, Paint } from '../actors/builder';
import { smooth, TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { SceneDef } from '../world/scene';
import type { Solids } from '../world/solids';
import { rock } from './kit';

/** Things people leave lying about. `b` is the solid mesh; the ones named cloth… go into the mesh that moves with the wind. */
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const WOOD: Paint = { color: 0x8a6844, mat: Mat.wood };
const DARK: Paint = { color: 0x5a4230, mat: Mat.wood };
const GREY: Paint = { color: 0x75695c, mat: Mat.wood };
const STONE: Paint = { color: 0x8a867c, mat: Mat.rock, variant: 0.4 };
const STRAW: Paint = { color: 0xb59a5e, mat: Mat.straw };
const IRON: Paint = { color: 0x5c6066, mat: Mat.steel, gloss: 0.4 };
const ROPE: Paint = { color: 0xc4a870, mat: Mat.straw };
const RED: Paint = { color: 0xa9281f, mat: Mat.cloth };

const frame = (b: MeshBuilder, x: number, y: number, z: number, turn: number, tip = 0, roll = 0): void => void b.place(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tip, turn, roll, 'YXZ')).setPosition(x, y, z));
const pole = (b: MeshBuilder, p: THREE.Vector3, q: THREE.Vector3, r: number, paint: Paint = DARK, sides = 6, thin = 0.85): void => {
  const flat = Math.abs(q.y - p.y) < 0.75 * p.distanceTo(q);
  b.tube([{ c: p, rx: r, rz: r }, { c: q, rx: r * thin, rz: r * thin }], paint, { sides, capStart: true, capEnd: true, ...(flat ? { side: V(0, 1, 0) } : {}) });
};
const turnedPot = (b: MeshBuilder, rings: readonly (readonly [number, number])[], paint: Paint, sides = 12): void => void b.tube(rings.map(([h, r]) => ({ c: V(0, h, 0), rx: r, rz: r })), paint, { sides, capStart: true, capEnd: true });

export function barrel(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, o: { lying?: number; open?: boolean; scale?: number } = {}): void {
  const s = o.scale ?? 1;
  if (o.lying !== undefined) frame(b, x, y + 0.3 * s, z, o.lying, Math.PI / 2);
  else frame(b, x, y, z, (x * 7) % 3);
  const lift = o.lying !== undefined ? -0.4 * s : 0;
  const at = (h: number, r: number) => ({ c: V(0, lift + h * s, 0), rx: r * s, rz: r * s });
  b.tube([at(0, 0.25), at(0.2, 0.31), at(0.42, 0.33), at(0.64, 0.31), at(0.84, 0.25)], WOOD, { sides: 14, capStart: true, capEnd: !o.open });
  for (const h of [0.12, 0.62]) b.tube([at(h, 0.318), at(h + 0.05, 0.328)], IRON, { sides: 14 });
  if (o.open) b.tube([at(0.68, 0.0), at(0.68, 0.27)], { color: 0x2c4a58, mat: Mat.water, gloss: 0.6 }, { sides: 12 });
  b.place(null);
  solids.add({ kind: 'round', x, z, r: 0.33 * s, y0: y, y1: y + (o.lying !== undefined ? 0.6 : 0.84) * s, thin: true });
}

export function jar(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, s = 1, color = 0x6a4a3a): void {
  frame(b, x, y, z, 0);
  turnedPot(b, [[0, 0.13], [0.1, 0.21], [0.28, 0.26], [0.42, 0.21], [0.5, 0.13], [0.55, 0.16]].map(([h, r]) => [h! * s, r! * s] as const), { color, mat: Mat.rock, gloss: 0.5 });
  turnedPot(b, [[0.551 * s, 0.13 * s], [0.56 * s, 0.12 * s]], { color: 0x1c1814, mat: Mat.rock });
  b.place(null);
  solids.add({ kind: 'round', x, z, r: 0.25 * s, y0: y, y1: y + 0.55 * s, thin: true });
}

/** Woven basket, filled with something: fish, shells, radishes or stones. */
export function basket(b: MeshBuilder, x: number, y: number, z: number, rng: Rng, fill: number | null, s = 1): void {
  frame(b, x, y, z, rng.range(0, TAU));
  b.tube([[0, 0.17], [0.05, 0.22], [0.2, 0.27], [0.24, 0.285], [0.26, 0.27]].map(([h, r]) => ({ c: V(0, h! * s, 0), rx: r! * s, rz: r! * s })), STRAW, { sides: 12, capStart: true, shape: (t) => 1 + 0.02 * Math.sin(t * TAU * 12) });
  if (fill !== null) for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = 0.055 * Math.sqrt(i) * s;
    b.blob(V(Math.cos(a) * d, (0.24 - i * 0.004) * s, Math.sin(a) * d), V(0.075 * s, 0.05 * s, 0.045 * s), { color: fill, mat: Mat.steel, gloss: 0.3 }, 5);
  }
  b.place(null);
}

export function bucket(b: MeshBuilder, x: number, y: number, z: number, fallen = 0): void {
  frame(b, x, y + (fallen ? 0.13 : 0), z, x * 3, fallen);
  b.tube([{ c: V(0, 0, 0), rx: 0.11, rz: 0.11 }, { c: V(0, 0.24, 0), rx: 0.15, rz: 0.15 }], WOOD, { sides: 11, capStart: true });
  b.tube([{ c: V(0, 0.16, 0), rx: 0.142, rz: 0.142 }, { c: V(0, 0.19, 0), rx: 0.147, rz: 0.147 }], ROPE, { sides: 11 });
  const arch = Array.from({ length: 7 }, (_, i) => ({ c: V(Math.cos((i / 6) * Math.PI) * 0.145, 0.23 + Math.sin((i / 6) * Math.PI) * 0.16, 0), rx: 0.009, rz: 0.009 }));
  b.tube(arch, ROPE, { sides: 5, side: V(0, 0, 1) });
  b.place(null);
}

/** Split logs, stacked between two stakes, with the pale cut ends outward. */
export function woodpile(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, rows: number, rng: Rng): void {
  frame(b, x, y, z, turn);
  const n = Math.round(long / 0.2);
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) {
    const at = V((i - (n - 1 - (r % 2)) / 2) * 0.2, 0.09 + r * 0.165, 0);
    const k = rng.range(0.075, 0.1);
    b.tube([{ c: at.clone().setZ(-0.32 - rng.range(0, 0.05)), rx: k, rz: k, paint: { color: 0xc9a274, mat: Mat.wood } }, { c: at.clone().setZ(-0.315), rx: k, rz: k }, { c: at.clone().setZ(0.315), rx: k, rz: k }, { c: at.clone().setZ(0.32 + rng.range(0, 0.05)), rx: k, rz: k, paint: { color: 0xc9a274, mat: Mat.wood } }], { color: 0x6b4a30, mat: Mat.bark }, { sides: 7, side: V(0, 1, 0), capStart: true, capEnd: true });
  }
  for (const s of [-1, 1]) pole(b, V(s * (long / 2 + 0.06), -0.2, 0), V(s * (long / 2 + 0.1), rows * 0.165 + 0.3, 0), 0.04);
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: long / 2 + 0.1, hz: 0.36, y0: y, y1: y + rows * 0.165 + 0.05, thin: true, ledge: true });
}

/** Two-wheeled handcart. A broken one lies on its side with one wheel off. */
export function cart(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, o: { broken?: boolean; load?: 'straw' | 'crates' } = {}): void {
  const wheel = (c: THREE.Vector3, flat: boolean): void => {
    const [u, v] = flat ? [V(1, 0, 0), V(0, 0, 1)] : [V(0, 1, 0), V(0, 0, 1)];
    const on = (a: number, r: number): THREE.Vector3 => c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
    b.tube(Array.from({ length: 19 }, (_, i) => {
      const a = (i / 18) * TAU;
      return { c: on(a, 0.52), rx: 0.035, rz: 0.045, dir: on(a + 0.1, 1).sub(on(a - 0.1, 1)).normalize() };
    }), DARK, { sides: 6, side: flat ? V(0, 1, 0) : V(1, 0, 0) });
    for (let i = 0; i < 4; i++) pole(b, on((i / 4) * Math.PI, 0.5), on((i / 4) * Math.PI + Math.PI, 0.5), 0.022, WOOD, 5, 1);
    b.blob(c, V(0.09, 0.09, 0.09), DARK, 6);
  };
  frame(b, x, y, z, turn, 0, o.broken ? 0.34 : 0);
  const h = 0.56;
  b.box(V(0, h, 0), V(0.62, 0.04, 1.0), WOOD);
  for (const s of [-1, 1]) {
    b.box(V(s * 0.6, h + 0.17, 0), V(0.03, 0.15, 1.0), WOOD);
    pole(b, V(s * 0.5, h - 0.03, 0.9), V(s * 0.42, o.broken ? 0.1 : 0.62, 2.15), 0.034);
    if (!o.broken || s > 0) wheel(V(s * 0.74, 0.52, -0.1), false);
  }
  pole(b, V(-0.74, 0.52, -0.1), V(0.74, 0.52, -0.1), 0.035, DARK, 6, 1);
  pole(b, V(-0.44, o.broken ? 0.13 : 0.62, 2.05), V(0.44, o.broken ? 0.13 : 0.62, 2.05), 0.028, DARK, 6, 1);
  if (o.load === 'straw') for (const [px, pz, r] of [[-0.2, -0.45, 0.42], [0.22, 0.05, 0.46], [-0.1, 0.5, 0.38]] as const) b.blob(V(px, h + 0.25, pz), V(r, r * 0.62, r), STRAW, 8, (n) => 1 + 0.14 * Math.sin(n.x * 9) * Math.cos(n.z * 8));
  if (o.load === 'crates') for (const [px, pz, t] of [[-0.22, -0.5, 0.1], [0.2, 0.25, -0.2]] as const) b.box(V(px, h + 0.27, pz), V(0.27, 0.23, 0.3), DARK, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), t));
  b.place(null);
  if (o.broken) {
    frame(b, x - Math.cos(turn) * 1.5, y + 0.05, z + Math.sin(turn) * 1.5, turn);
    wheel(V(0, 0, 0), true);
    b.place(null);
  }
  solids.add({ kind: 'box', x, z, turn, hx: 0.78, hz: 1.05, y0: y, y1: y + 0.95, thin: true, ledge: true });
}

/** Bundle of rice straw standing on its feet, tied round the middle. */
export function sheaf(b: MeshBuilder, x: number, y: number, z: number, h: number): void {
  frame(b, x, y, z, x + z);
  b.tube([[0, 0.3], [0.35, 0.17], [0.55, 0.1], [0.72, 0.2], [0.95, 0.27], [1, 0.05]].map(([t, r]) => ({ c: V(0, t! * h, 0), rx: r! * h * 0.9, rz: r! * h * 0.9 })), STRAW, { sides: 11, shape: (t, a) => 1 + 0.1 * Math.sin(t * TAU * 7 + a * 4) });
  b.tube([{ c: V(0, 0.53 * h, 0), rx: 0.1 * h, rz: 0.1 * h }, { c: V(0, 0.58 * h, 0), rx: 0.1 * h, rz: 0.1 * h }], ROPE, { sides: 10 });
  b.place(null);
}
export function bale(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  frame(b, x, y + 0.27, z, turn);
  b.tube([-0.5, -0.46, -0.2, 0, 0.2, 0.46, 0.5].map((h, i) => ({ c: V(h, 0, 0), rx: [0.2, 0.26, 0.28, 0.265, 0.28, 0.26, 0.2][i]!, rz: [0.2, 0.26, 0.28, 0.265, 0.28, 0.26, 0.2][i]! })), STRAW, { sides: 13, side: V(0, 1, 0), capStart: true, capEnd: true });
  for (const h of [-0.3, 0, 0.3]) b.tube([{ c: V(h - 0.015, 0, 0), rx: 0.285, rz: 0.285 }, { c: V(h + 0.015, 0, 0), rx: 0.285, rz: 0.285 }], ROPE, { sides: 13, side: V(0, 1, 0) });
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 0.5, hz: 0.27, y0: y, y1: y + 0.54, thin: true, ledge: true });
}

const arrow = (b: MeshBuilder, tip: THREE.Vector3, dir: THREE.Vector3, long = 0.75): void => {
  const end = tip.clone().addScaledVector(dir, long);
  pole(b, tip, end, 0.009, { color: 0xb89a68, mat: Mat.wood }, 4, 1);
  for (const s of [0, 1, 2]) {
    const side = dir.clone().cross(V(0.3, 1, 0.2)).normalize().applyAxisAngle(dir, (s / 3) * TAU);
    b.sheet(1, 1, 0.05, 0.16, (u, v) => end.clone().addScaledVector(dir, -0.17 + v * 0.16).addScaledVector(side, u * 0.04 * (1 - v * 0.3)), { color: 0xe8e0d0, mat: Mat.cloth });
  }
};
/** Arrows that missed, or did not. */
export function arrows(b: MeshBuilder, x: number, z: number, spread: number, count: number, height: (x: number, z: number) => number, rng: Rng, from = 0.6): void {
  for (let i = 0; i < count; i++) {
    const [px, pz] = [x + rng.range(-spread, spread), z + rng.range(-spread, spread)];
    const a = from + rng.range(-0.3, 0.3);
    arrow(b, V(px, height(px, pz) - 0.07, pz), V(Math.sin(a) * 0.55, rng.range(0.6, 0.95), Math.cos(a) * 0.55).normalize());
  }
}
/** Round straw target on a trestle, with rings and a few arrows in it. */
export function target(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, rng: Rng): void {
  frame(b, x, y, z, turn);
  for (const s of [-1, 1]) pole(b, V(s * 0.5, -0.1, 0.22), V(s * 0.24, 1.72, -0.06), 0.035);
  pole(b, V(0, -0.1, -0.75), V(0, 1.6, -0.12), 0.035);
  const c = V(0, 1.08, 0.12);
  for (const [r, d, color] of [[0.56, 0, 0xc4a868], [0.4, 0.012, 0xe8e0cc], [0.26, 0.022, 0x2a2624], [0.11, 0.032, 0xb02a20]] as const) {
    b.tube([{ c: c.clone().add(V(0, 0, -0.08)), rx: r, rz: r }, { c: c.clone().add(V(0, 0, 0.05 + d)), rx: r, rz: r }], { color, mat: r > 0.5 ? Mat.straw : Mat.cloth }, { sides: 18, capEnd: true, side: V(1, 0, 0) });
  }
  for (let i = 0; i < 4; i++) arrow(b, c.clone().add(V(rng.range(-0.3, 0.3), rng.range(-0.3, 0.3), 0.04)), V(rng.range(-0.1, 0.1), rng.range(0.02, 0.2), 1).normalize());
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 0.55, hz: 0.3, y0: y, y1: y + 1.7, thin: true });
}

/** Crossed stakes with sharpened ends, lashed along a beam. */
export function barricade(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, rng: Rng): void {
  frame(b, x, y, z, turn);
  pole(b, V(-long / 2, 0.62, 0), V(long / 2, 0.62, 0), 0.06, DARK, 7, 1);
  const n = Math.max(3, Math.round(long / 0.42));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const px = ((i + 0.5) / n - 0.5) * long * 0.94 + s * 0.04;
    const [lo, hi] = [V(px, -0.12, s * 0.62), V(px + rng.range(-0.05, 0.05), 1.35 + rng.range(-0.1, 0.12), -s * 0.66)];
    b.tube([{ c: lo, rx: 0.045, rz: 0.045 }, { c: lo.clone().lerp(hi, 0.84), rx: 0.042, rz: 0.042 }, { c: hi, rx: 0.004, rz: 0.004, paint: { color: 0xc9a274, mat: Mat.wood } }], GREY, { sides: 6 });
  }
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: long / 2, hz: 0.45, y0: y, y1: y + 1.25, thin: true });
}

/** Ridge tent of heavy cloth, open at one end. */
export function tent(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, color: number): void {
  const h = 1.75;
  const w = 1.25;
  frame(b, x, y, z, turn);
  for (const s of [1, -1]) {
    b.sheet(8, 6, long, 2.1, (u, v) => {
      const k = (u - 0.5) * 2;
      return V(s * w * (1 - v) * (1 + 0.05 * Math.sin(u * 14)), h * v - 0.05 * Math.sin(v * Math.PI) * 2.2, s * k * long * 0.5);
    }, { color, mat: Mat.cloth, through: 0.25 });
    pole(b, V(0, 0, s * long * 0.5), V(0, h + 0.22, s * long * 0.5), 0.035);
    pole(b, V(s * w, 0.02, long * 0.4), V(s * (w + 0.7), -0.08, long * 0.5), 0.012, ROPE, 4, 1);
    pole(b, V(s * w, 0.02, -long * 0.4), V(s * (w + 0.7), -0.08, -long * 0.5), 0.012, ROPE, 4, 1);
  }
  b.sheet(4, 4, 2.2, 1.7, (u, v) => V((u - 0.5) * 2 * w * (1 - v), h * v, -long * 0.485), { color, mat: Mat.cloth, through: 0.25 });
  // Bedding inside.
  b.box(V(-0.45, 0.06, 0), V(0.32, 0.06, 0.85), STRAW);
  b.box(V(0.5, 0.08, -0.1), V(0.3, 0.08, 0.8), { color: 0x6a4038, mat: Mat.cloth });
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: w * 0.86, hz: long * 0.5, y0: y, y1: y + h * 0.8, thin: true });
}

/** Round felt tent of the enemy, bound with ropes and open at the top for smoke. */
export function felt(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, r: number, color = 0xcfc4ac): void {
  frame(b, x, y, z, turn);
  b.tube([[-0.15, 1], [1.35, 1], [1.45, 0.98], [2.0, 0.62], [2.35, 0.3], [2.42, 0.2]].map(([h, k]) => ({ c: V(0, h!, 0), rx: r * k!, rz: r * k! })), { color, mat: Mat.cloth }, { sides: 24, shape: (t) => 1 + 0.012 * Math.sin(t * TAU * 12) });
  b.tube([{ c: V(0, 2.38, 0), rx: r * 0.24, rz: r * 0.24 }, { c: V(0, 2.5, 0), rx: r * 0.22, rz: r * 0.22 }], DARK, { sides: 14 });
  for (const h of [0.45, 0.95, 1.32]) b.tube([{ c: V(0, h, 0), rx: r * 1.015, rz: r * 1.015 }, { c: V(0, h + 0.05, 0), rx: r * 1.015, rz: r * 1.015 }], { color: 0x7a2a20, mat: Mat.cloth }, { sides: 24 });
  b.box(V(0, 0.68, r * 0.985), V(0.46, 0.7, 0.07), { color: 0x8a3020, mat: Mat.wood });
  b.box(V(0, 0.66, r * 1.03), V(0.36, 0.6, 0.05), { color: 0x2a1a16, mat: Mat.cloth });
  b.place(null);
  solids.add({ kind: 'round', x, z, r: r * 1.02, y0: y - 0.5, y1: y + 1.9 });
}

/** Roofed box on a post, a bowl in front of it, and a strip of red. */
export function wayside(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  frame(b, x, y, z, turn);
  b.box(V(0, 0.14, 0), V(0.42, 0.18, 0.4), STONE);
  b.box(V(0, 0.62, 0), V(0.13, 0.32, 0.13), DARK);
  b.box(V(0, 1.18, -0.04), V(0.34, 0.26, 0.26), WOOD);
  b.box(V(0, 1.18, 0.21), V(0.24, 0.19, 0.03), { color: 0x241a14, mat: Mat.wood });
  b.blob(V(0, 1.12, 0.22), V(0.08, 0.12, 0.06), STONE, 7);
  for (const s of [1, -1]) b.sheet(4, 3, 1.1, 0.6, (u, v) => V(s * 0.56 * (1 - v), 1.44 + 0.32 * v ** 0.8, s * (u - 0.5) * -1.0), { color: 0x6a5c44, mat: Mat.roof });
  b.tube([{ c: V(-0.3, 1.4, 0.27), rx: 0.03, rz: 0.03 }, { c: V(0, 1.34, 0.29), rx: 0.045, rz: 0.045 }, { c: V(0.3, 1.4, 0.27), rx: 0.03, rz: 0.03 }], ROPE, { sides: 7, side: V(0, 1, 0) });
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x + Math.sin(turn) * 0.62, y, z + Math.cos(turn) * 0.62));
  turnedPot(b, [[0, 0.07], [0.05, 0.13], [0.1, 0.15]], { color: 0x9aa6a0, mat: Mat.rock, gloss: 0.5 });
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 0.42, hz: 0.4, y0: y, y1: y + 1.6, thin: true });
}

/** Small round-headed guardian of the road, with a red bib somebody sewed. */
export function guardian(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, s = 1): void {
  frame(b, x, y, z, turn);
  const at = (h: number, r: number, d = r) => ({ c: V(0, h * s, 0), rx: r * s, rz: d * s });
  b.box(V(0, 0.05 * s, 0), V(0.24 * s, 0.09 * s, 0.22 * s), STONE);
  b.tube([at(0.12, 0.17), at(0.3, 0.18, 0.15), at(0.5, 0.15, 0.13), at(0.58, 0.07)], STONE, { sides: 10 });
  b.blob(V(0, 0.7 * s, 0), V(0.125 * s, 0.14 * s, 0.125 * s), STONE, 9);
  for (const e of [-1, 1]) b.box(V(e * 0.045 * s, 0.71 * s, 0.118 * s), V(0.022 * s, 0.006 * s, 0.01 * s), { color: 0x3a3834, mat: Mat.rock });
  b.sheet(6, 3, 0.3, 0.22, (u, v) => {
    const a = (u - 0.5) * 2.3;
    const r = (0.155 + 0.035 * (1 - v)) * s;
    return V(Math.sin(a) * r, (0.38 + v * 0.2) * s, Math.cos(a) * r * 0.95);
  }, RED);
  b.place(null);
  solids.add({ kind: 'round', x, z, r: 0.22 * s, y0: y, y1: y + 0.8 * s, thin: true });
}

/** Flat stones stacked by people who passed. */
export function cairn(b: MeshBuilder, x: number, y: number, z: number, rng: Rng, n = 5, s = 1): void {
  let h = y;
  for (let i = 0; i < n; i++) {
    const r = (0.3 - i * 0.045) * s;
    const t = 0.075 * s;
    b.blob(V(x + rng.range(-0.03, 0.03), h + t, z + rng.range(-0.03, 0.03)), V(r, t, r * 0.85), { color: i % 2 ? 0x8f8c84 : 0x7a7872, mat: Mat.rock, variant: 0.3 }, 7, (q) => 1 + 0.1 * Math.sin(q.x * 5 + i));
    h += t * 1.75;
  }
}

/** Swords and helmets left standing where somebody fell. */
export function grave(b: MeshBuilder, x: number, y: number, z: number, turn: number, o: { helmet?: boolean } = {}): void {
  frame(b, x, y, z, turn, 0.1, 0.09);
  b.box(V(0, 0.42, 0), V(0.028, 0.46, 0.006), { color: 0xb8c0c8, mat: Mat.steel, gloss: 0.6 });
  turnedPot(b, [[0.86, 0.05], [0.885, 0.05]], { color: 0x3a3026, mat: Mat.steel, gloss: 0.4 }, 10);
  pole(b, V(0, 0.88, 0), V(0, 1.12, 0), 0.018, { color: 0x2f3c5c, mat: Mat.cloth }, 6, 1);
  if (o.helmet) {
    b.tube([[0.98, 0.17], [1.06, 0.16], [1.16, 0.1], [1.2, 0.02]].map(([h, r]) => ({ c: V(0, h!, 0), rx: r!, rz: r! })), { color: 0x4a4640, mat: Mat.steel, gloss: 0.3 }, { sides: 12 });
    b.tube([{ c: V(0, 0.93, 0), rx: 0.24, rz: 0.24 }, { c: V(0, 1.0, 0), rx: 0.17, rz: 0.17 }], { color: 0x5a3a30, mat: Mat.armour }, { sides: 12 });
  }
  b.place(null);
  for (let i = 0; i < 6; i++) b.blob(V(x + Math.cos(i * 1.05) * 0.3, y + 0.03, z + Math.sin(i * 1.05) * 0.22), V(0.1, 0.07, 0.09), STONE, 5);
}

export function log(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, r: number, rng: Rng, mossy = true): void {
  frame(b, x, y + r * 0.75, z, turn);
  b.tube([-0.5, -0.2, 0.15, 0.5].map((t) => ({ c: V(t * long, 0, 0), rx: r * (1 - (t + 0.5) * 0.18), rz: r * (1 - (t + 0.5) * 0.18) })), { color: 0x5e4836, mat: Mat.bark }, { sides: 11, side: V(0, 1, 0), capStart: true, capEnd: true, shape: (t, a) => 1 + 0.05 * Math.sin(t * TAU * 5 + a * 6) });
  if (mossy) for (let i = 0; i < 5; i++) b.blob(V(rng.range(-0.42, 0.42) * long, r * 0.72, rng.range(-0.3, 0.3) * r), V(rng.range(0.16, 0.34), r * 0.34, r * 0.6), { color: 0x5f7a38, mat: Mat.leaves }, 6);
  for (const s of [-0.28, 0.12]) pole(b, V(s * long, r * 0.6, 0), V(s * long + 0.14, r * 1.7, r * 0.7), r * 0.2, { color: 0x5e4836, mat: Mat.bark }, 6, 0.7);
  // Shelves of mushrooms.
  for (let i = 0; i < 5; i++) b.blob(V((-0.3 + i * 0.13) * long, r * (0.1 + 0.3 * (i % 2)), r * 0.96), V(0.1, 0.028, 0.08), { color: i % 2 ? 0xd8b070 : 0xc48a50, mat: Mat.rock }, 6);
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: long / 2, hz: r * 0.8, y0: y - 0.2, y1: y + r * 1.6, thin: true, ledge: true });
}

export function stump(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, r: number, axe = false): void {
  frame(b, x, y, z, x * 2);
  b.tube([[-0.2, 1.7], [0.05, 1.25], [0.2, 1.04], [0.46, 1]].map(([h, k]) => ({ c: V(0, h!, 0), rx: r * k!, rz: r * k! })), { color: 0x5e4836, mat: Mat.bark }, { sides: 12, shape: (t, a) => 1 + (0.13 - a * 0.1) * Math.sin(t * TAU * 5) });
  for (const [k, c] of [[0.99, 0xc9a274], [0.6, 0xb08a5c], [0.25, 0xc9a274]] as const) b.tube([{ c: V(0, 0.462 + (1 - k) * 0.006, 0), rx: r * k, rz: r * k }, { c: V(0, 0.463 + (1 - k) * 0.006, 0), rx: 0.001, rz: 0.001 }], { color: c, mat: Mat.wood }, { sides: 12 });
  if (axe) {
    pole(b, V(0.02, 0.52, 0), V(0.42, 1.02, 0.1), 0.02, WOOD, 6, 1);
    b.box(V(0.03, 0.55, 0), V(0.05, 0.11, 0.02), IRON, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.7));
  }
  b.place(null);
  solids.add({ kind: 'round', x, z, r: r * 1.05, y0: y, y1: y + 0.46, thin: true });
}

/** Ribs and planks of a ship the sea did not want. */
export function wreck(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, rng: Rng): void {
  frame(b, x, y, z, turn, 0.05, 0.3);
  const wide = (v: number): number => long * 0.2 * Math.sin(Math.PI * (0.06 + 0.88 * v)) ** 0.75;
  const deep = long * 0.17;
  pole(b, V(0, 0, -long / 2), V(0, 0.05, long / 2), 0.13, DARK, 8, 0.8);
  pole(b, V(0, 0, long / 2), V(0, deep * 1.9, long * 0.62), 0.12, DARK, 8, 0.6);
  const n = Math.round(long / 0.75);
  for (let i = 1; i < n; i++) {
    const v = i / n;
    for (const s of [1, -1]) {
      const cut = rng.next() < 0.35 ? rng.range(0.45, 0.8) : 1;
      b.tube(Array.from({ length: 7 }, (_, k) => {
        const a = (k / 6) * 1.45 * cut;
        return { c: V(s * wide(v) * Math.sin(a), deep * 1.25 * (1 - Math.cos(a)), (v - 0.5) * long), rx: 0.06, rz: 0.07 };
      }), GREY, { sides: 6, capEnd: true, side: V(0, 0, 1) });
    }
  }
  for (const s of [1, -1]) for (let k = 0; k < 5; k++) {
    if (rng.next() < 0.25) continue;
    const [v0, v1] = [rng.range(0.05, 0.35), rng.range(0.55, 0.95)];
    const a = 0.32 + k * 0.24;
    b.sheet(8, 1, (v1 - v0) * long, 0.2, (u, w) => {
      const v = v0 + (v1 - v0) * u;
      const q = a + w * 0.2;
      return V(s * wide(v) * Math.sin(q) * 1.05, deep * 1.25 * (1 - Math.cos(q)), (v - 0.5) * long);
    }, WOOD);
  }
  // The mast, snapped.
  pole(b, V(0, 0.1, long * 0.05), V(0.35, long * 0.3, long * 0.02), 0.12, DARK, 8, 0.85);
  pole(b, V(0.3, long * 0.31, long * 0.02), V(long * 0.3, 0.7, -long * 0.12), 0.1, DARK, 8, 0.6);
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: long * 0.17, hz: long * 0.46, y0: y - 0.5, y1: y + deep * 1.1, thin: true });
}

/** War ship at anchor: far away it is only a shape, near enough it has oars and shields. */
export function ship(b: MeshBuilder, x: number, y: number, z: number, turn: number, long: number, sail: number | null, solids?: Solids): void {
  frame(b, x, y, z, turn);
  const wide = (v: number): number => long * 0.135 * Math.sin(Math.PI * (0.1 + 0.82 * v)) ** 0.6;
  const sheer = (v: number): number => long * 0.1 * Math.abs(2 * v - 1) ** 2.2;
  const deep = long * 0.13;
  for (const s of [1, -1]) {
    b.sheet(16, 4, long, deep * 1.4, (u, v) => {
      const a = v * 1.5;
      return V(s * wide(u) * Math.sin(a) * 1.02, -deep * 0.35 + (deep + sheer(u)) * v ** 1.2, s * (u - 0.5) * long * (0.94 + 0.08 * v));
    }, { color: 0x4a3626, mat: Mat.wood });
    b.tube(Array.from({ length: 13 }, (_, i) => ({ c: V(s * wide(i / 12) * 1.03, deep * 0.66 + sheer(i / 12), (i / 12 - 0.5) * long * 1.02), rx: long * 0.008, rz: long * 0.008 })), { color: 0x7a2a20, mat: Mat.wood }, { sides: 5 });
    for (let i = 0; i < 8; i++) {
      const v = 0.2 + i * 0.085;
      b.blob(V(s * wide(v) * 1.08, deep * 0.62 + sheer(v), (v - 0.5) * long), V(long * 0.008, long * 0.022, long * 0.022), { color: i % 2 ? 0x8a3a24 : 0xb08a4a, mat: Mat.wood }, 6);
      pole(b, V(s * wide(v), deep * 0.4, (v - 0.5) * long), V(s * (wide(v) + long * 0.14), -deep * 0.3, (v - 0.5) * long + long * 0.02), long * 0.0035, GREY, 4, 1);
    }
  }
  b.sheet(2, 12, long * 0.2, long * 0.8, (u, v) => V((u - 0.5) * 2 * wide(0.08 + v * 0.84) * 0.94, deep * 0.5 + sheer(0.08 + v * 0.84) * 0.8, (v - 0.5) * long * 0.84), WOOD);
  b.box(V(0, deep * 0.95, -long * 0.36), V(long * 0.075, long * 0.045, long * 0.08), DARK);
  b.box(V(0, deep * 0.95 + long * 0.055, -long * 0.36), V(long * 0.092, long * 0.008, long * 0.1), { color: 0x5a2a20, mat: Mat.roof });
  pole(b, V(0, 0, long * 0.03), V(0, long * 0.62, long * 0.03), long * 0.011, DARK, 7, 0.6);
  if (sail !== null) {
    const [w, h] = [long * 0.19, long * 0.36];
    b.sheet(6, 8, w * 2, h, (u, v) => V((u - 0.5) * 2 * w, long * 0.2 + v * h, long * (0.045 + 0.05 * Math.sin(v * Math.PI) * Math.cos((u - 0.5) * 2.4))), { color: sail, mat: Mat.cloth, through: 0.35 });
    for (let i = 0; i <= 5; i++) pole(b, V(-w, long * 0.2 + (i / 5) * h, long * (0.05 + 0.05 * Math.sin((i / 5) * Math.PI))), V(w, long * 0.2 + (i / 5) * h, long * (0.05 + 0.05 * Math.sin((i / 5) * Math.PI))), long * 0.004, DARK, 4, 1);
  }
  b.place(null);
  solids?.add({ kind: 'box', x, z, turn, hx: long * 0.13, hz: long * 0.48, y0: y - 3, y1: y + deep * 1.1 });
}

/** Plank walk on posts, out over the water. Local +z leads out. */
export function jetty(b: MeshBuilder, solids: Solids, x: number, top: number, z: number, turn: number, long: number, half: number, rng: Rng): void {
  frame(b, x, top, z, turn);
  const n = Math.round(long / 0.3);
  for (let i = 0; i < n; i++) b.box(V(rng.range(-0.05, 0.05), -0.035 + rng.range(-0.012, 0.012), (i + 0.5) * (long / n)), V(half, 0.032, (long / n) * 0.45), i % 3 ? WOOD : GREY);
  for (let i = 0; i <= Math.round(long / 2.2); i++) for (const s of [-1, 1]) {
    const pz = Math.min(long - 0.1, i * 2.2 + 0.15);
    pole(b, V(s * half * 0.98, -3, pz), V(s * half, 0.42 + (i % 2) * 0.22, pz), 0.085, DARK, 7);
    if (i % 2) b.tube([{ c: V(s * half, 0.2, pz), rx: 0.105, rz: 0.105 }, { c: V(s * half, 0.32, pz), rx: 0.105, rz: 0.105 }], ROPE, { sides: 8 });
  }
  b.place(null);
  solids.add({ kind: 'box', x: x + Math.sin(turn) * long * 0.5, z: z + Math.cos(turn) * long * 0.5, turn, hx: half, hz: long / 2, y0: top - 0.2, y1: top, thin: true, ledge: true });
}

/** Small arched footbridge. Local +z leads across; `y` is the ground at its ends. */
export function bridge(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, half: number, rng: Rng, paint: Paint = WOOD): void {
  frame(b, x, y, z, turn);
  const arch = (t: number): number => 0.1 + 0.2 * Math.sin(Math.PI * t);
  const n = Math.round(long / 0.26);
  for (let i = 0; i < n; i++) b.box(V(rng.range(-0.03, 0.03), arch((i + 0.5) / n), (i + 0.5) * (long / n) - long / 2), V(half, 0.035, (long / n) * 0.45), i % 4 ? paint : GREY);
  for (const s of [-1, 1]) {
    for (const h of [-0.09, 0.78]) for (let i = 0; i < 5; i++) pole(b, V(s * half, arch(i / 5) + h, (i / 5 - 0.5) * long), V(s * half, arch((i + 1) / 5) + h, ((i + 1) / 5 - 0.5) * long), h > 0 ? 0.05 : 0.08, h > 0 ? paint : DARK, 6, 1);
    for (let i = 0; i <= 3; i++) pole(b, V(s * half, arch(i / 3) - 0.6, (i / 3 - 0.5) * long), V(s * half, arch(i / 3) + 0.9, (i / 3 - 0.5) * long), 0.065, paint, 7, 1);
  }
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: half, hz: long / 2, y0: y - 0.1, y1: y + 0.26, thin: true, ledge: true });
  for (const s of [-1, 1]) solids.add({ kind: 'box', x: x + Math.cos(turn) * s * half, z: z - Math.sin(turn) * s * half, turn, hx: 0.06, hz: long / 2, y0: y, y1: y + 1.1, thin: true });
}

/** A water wheel, turning about its local x. Paddles all round. */
export function wheelBody(b: MeshBuilder, r: number, half: number): void {
  const spokes = 10;
  const at = (a: number, d: number, x: number): THREE.Vector3 => V(x, Math.sin(a) * d, Math.cos(a) * d);
  pole(b, V(-half - 0.45, 0, 0), V(half + 0.45, 0, 0), 0.1, DARK, 8, 1);
  for (let i = 0; i < spokes; i++) {
    const [a, c] = [(i / spokes) * TAU, ((i + 1) / spokes) * TAU];
    for (const s of [-1, 1]) {
      pole(b, at(a, 0.08, s * half), at(a, r, s * half), 0.045, WOOD, 6, 1);
      pole(b, at(a, r * 0.94, s * half), at(c, r * 0.94, s * half), 0.055, DARK, 6, 1);
    }
    b.box(at(a, r * 0.93, 0), V(half, 0.03, r * 0.17), GREY, new THREE.Quaternion().setFromEuler(new THREE.Euler(-a, 0, 0)));
  }
}

/** What the wheel hangs in: two trestles, one on each bank. */
export function wheelStand(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, half: number, hub: number): void {
  frame(b, x, y, z, turn);
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) pole(b, V(s * (half + 0.34), -0.6, q * 0.75), V(s * (half + 0.34), hub + 0.1, q * 0.06), 0.085, DARK, 7, 1);
    pole(b, V(s * (half + 0.34), hub * 0.45, -0.45), V(s * (half + 0.34), hub * 0.45, 0.45), 0.06, WOOD, 6, 1);
  }
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: half + 0.4, hz: 0.9, y0: y - 1, y1: y + hub + 1, thin: true });
}

/** Flat stones sunk into the ground along a line, some of them missing. */
export function slabs(b: MeshBuilder, line: (t: number) => readonly [x: number, z: number], count: number, height: (x: number, z: number) => number, rng: Rng, s = 1, colors: readonly number[] = [0x8f897c, 0x7c776c, 0x9a9486]): void {
  for (let i = 0; i < count; i++) {
    if (rng.next() < 0.14) continue;
    const [x, z] = line((i + rng.range(0.3, 0.7)) / count);
    const [px, pz] = [x + rng.range(-0.22, 0.22), z + rng.range(-0.1, 0.1)];
    const a = rng.range(0, 9);
    b.blob(V(px, height(px, pz) + 0.005, pz), V(rng.range(0.3, 0.5) * s, 0.045, rng.range(0.26, 0.4) * s), { color: rng.pick(colors), mat: Mat.rock, variant: 0.45 }, 6, (n) => 1 + 0.14 * Math.sin(n.x * 4 + a) * Math.cos(n.z * 4 - a));
  }
}

/** Garden rows, seen from above as stripes of turned earth. */
export function beds(b: MeshBuilder, x: number, z: number, turn: number, long: number, rows: number, height: (x: number, z: number) => number): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (let r = 0; r < rows; r++) {
    const o = (r - (rows - 1) / 2) * 0.75;
    b.tube(Array.from({ length: 7 }, (_, i) => {
      const l = (i / 6 - 0.5) * long;
      const [px, pz] = [x + l * c + o * s, z - l * s + o * c];
      const k = i % 6 ? 1 : 0.3;
      return { c: V(px, height(px, pz) + 0.02, pz), rx: 0.13 * k, rz: 0.26 * k };
    }), { color: 0x4a3222, mat: Mat.ground }, { sides: 8, side: V(0, 1, 0) });
  }
}

/** Paper lamp on a crooked post. Burns, but lights nothing far away. */
export function lampPost(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  frame(b, x, y, z, turn);
  pole(b, V(0, -0.3, 0), V(0.04, 1.95, 0), 0.05);
  pole(b, V(0.04, 1.85, 0), V(0.46, 1.98, 0), 0.028);
  b.tube([[1.38, 0.08], [1.42, 0.13], [1.6, 0.17], [1.78, 0.13], [1.82, 0.08]].map(([h, r]) => ({ c: V(0.42, h!, 0), rx: r!, rz: r! })), { color: 0xffb860, mat: Mat.fire, gloss: 0 }, { sides: 12, capStart: true, capEnd: true });
  for (const h of [1.36, 1.8]) turnedRing(b, 0.42, h, 0.095);
  pole(b, V(0.42, 1.83, 0), V(0.42, 1.96, 0), 0.008, ROPE, 4, 1);
  b.place(null);
  solids.add({ kind: 'round', x, z, r: 0.08, y0: y, y1: y + 1.9, thin: true });
}
const turnedRing = (b: MeshBuilder, x: number, h: number, r: number): void => void b.tube([{ c: V(x, h, 0), rx: r, rz: r }, { c: V(x, h + 0.035, 0), rx: r, rz: r }], DARK, { sides: 12, capStart: true, capEnd: true });

/** Bench and low table, with bowls that are still warm. */
export function table(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  frame(b, x, y, z, turn);
  b.box(V(0, 0.5, 0), V(0.75, 0.03, 0.4), WOOD);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(V(s * 0.65, 0.24, t * 0.3), V(0.04, 0.26, 0.04), DARK);
  for (const s of [-1, 1]) {
    b.box(V(0, 0.28, s * 0.78), V(0.7, 0.028, 0.14), WOOD);
    for (const e of [-1, 1]) b.box(V(e * 0.55, 0.13, s * 0.78), V(0.035, 0.14, 0.11), DARK);
  }
  for (const [px, pz, c] of [[-0.4, 0.12, 0x9aa6a0], [0.12, -0.16, 0x7a3a2a], [0.45, 0.14, 0x9aa6a0]] as const) b.tube([[0.53, 0.04], [0.57, 0.085], [0.61, 0.1]].map(([h, r]) => ({ c: V(px, h!, pz), rx: r!, rz: r! })), { color: c, mat: Mat.rock, gloss: 0.6 }, { sides: 9, capStart: true });
  b.tube([[0.53, 0.05], [0.6, 0.08], [0.68, 0.05], [0.74, 0.03]].map(([h, r]) => ({ c: V(-0.08, h!, 0.12), rx: r!, rz: r! })), { color: 0x4a5a58, mat: Mat.rock, gloss: 0.6 }, { sides: 9, capStart: true, capEnd: true });
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 0.75, hz: 0.85, y0: y, y1: y + 0.55, thin: true, ledge: true });
}

/** Weapons leaning in a rack: spears, and shields hung in front. */
export function spearRack(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, shields: boolean): void {
  frame(b, x, y, z, turn);
  for (const s of [-1, 1]) pole(b, V(s * long * 0.5, -0.1, 0), V(s * long * 0.5, 1.3, 0), 0.05);
  for (const h of [0.4, 1.12]) pole(b, V(-long * 0.56, h, 0), V(long * 0.56, h, 0), 0.032, WOOD, 6, 1);
  const n = Math.round(long / 0.26);
  for (let i = 0; i < n; i++) {
    const px = ((i + 0.5) / n - 0.5) * long * 0.92;
    const tall = 2.1 + (i % 3) * 0.16;
    pole(b, V(px, 0, 0.26), V(px + 0.04, tall, -0.12), 0.018, WOOD, 6, 1);
    b.tube([{ c: V(px + 0.04, tall - 0.02, -0.12), rx: 0.02, rz: 0.012 }, { c: V(px + 0.042, tall + 0.08, -0.135), rx: 0.038, rz: 0.012 }, { c: V(px + 0.046, tall + 0.32, -0.17), rx: 0.002, rz: 0.002 }], { color: 0xb8c0c8, mat: Mat.steel, gloss: 0.7 }, { sides: 6 });
  }
  if (shields) for (const s of [-0.28, 0.24]) {
    b.tube([{ c: V(s * long, 0.62, 0.3), rx: 0.33, rz: 0.33 }, { c: V(s * long, 0.62, 0.35), rx: 0.3, rz: 0.3 }, { c: V(s * long, 0.62, 0.4), rx: 0.07, rz: 0.07 }], { color: 0x7f3020, mat: Mat.wood }, { sides: 16, capEnd: true });
  }
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: long * 0.55, hz: 0.28, y0: y, y1: y + 1.4, thin: true });
}

/** Big war drum on a stand. */
export function warDrum(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, s = 1): void {
  frame(b, x, y, z, turn);
  for (const e of [-1, 1]) {
    pole(b, V(e * 0.6 * s, 0, 0.42 * s), V(-e * 0.1 * s, 0.72 * s, 0.3 * s), 0.05 * s);
    pole(b, V(e * 0.6 * s, 0, -0.42 * s), V(-e * 0.1 * s, 0.72 * s, -0.3 * s), 0.05 * s);
  }
  b.tube([[-0.52, 0.5], [-0.3, 0.6], [0, 0.64], [0.3, 0.6], [0.52, 0.5]].map(([d, r]) => ({ c: V(0, 1.12 * s, d! * s), rx: r! * s, rz: r! * s })), { color: 0x8f2a20, mat: Mat.wood }, { sides: 18 });
  for (const e of [-1, 1]) {
    b.tube([{ c: V(0, 1.12 * s, e * 0.5 * s), rx: 0.52 * s, rz: 0.52 * s }, { c: V(0, 1.12 * s, e * 0.55 * s), rx: 0.49 * s, rz: 0.49 * s }], { color: 0xe0d2ac, mat: Mat.skin }, { sides: 18, capEnd: true });
    for (let i = 0; i < 12; i++) b.blob(V(Math.cos((i / 12) * TAU) * 0.535 * s, 1.12 * s + Math.sin((i / 12) * TAU) * 0.535 * s, e * 0.46 * s), V(0.022, 0.022, 0.022).multiplyScalar(s), { color: 0xc8a050, mat: Mat.steel, gloss: 0.6 }, 4);
  }
  b.place(null);
  solids.add({ kind: 'round', x, z, r: 0.65 * s, y0: y, y1: y + 1.75 * s, thin: true });
}

/** Bronze bell in an open frame with a roof. */
export function bell(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, s = 1, empty = false, roof: Paint = { color: 0x4f565e, mat: Mat.roof }): void {
  frame(b, x, y, z, turn);
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    pole(b, V(e * 1.3 * s, -0.2, f * 1.1 * s), V(e * 1.08 * s, 3.1 * s, f * 0.9 * s), 0.12 * s, DARK, 8);
    solids.add({ kind: 'round', x: x + (Math.cos(turn) * e * 1.25 + Math.sin(turn) * f * 1.05) * s, z: z + (-Math.sin(turn) * e * 1.25 + Math.cos(turn) * f * 1.05) * s, r: 0.14 * s, y0: y, y1: y + 3 * s, thin: true });
  }
  b.box(V(0, -0.05, 0), V(1.7 * s, 0.14, 1.5 * s), STONE);
  for (const f of [-1, 1]) b.box(V(0, 3.05 * s, f * 0.92 * s), V(1.4 * s, 0.09 * s, 0.08 * s), WOOD);
  b.box(V(0, 3.05 * s, 0), V(0.1 * s, 0.1 * s, 1.1 * s), WOOD);
  if (!empty) {
    bellBody(b, s, 0);
    bellBeam(b, s);
  }
  for (const f of [1, -1]) b.sheet(8, 5, 4.2 * s, 2.2 * s, (u, v) => V(f * (u - 0.5) * 2 * 2.05 * s * (1 - v * 0.45), (3.1 + 1.15 * v ** 0.75 + 0.28 * Math.abs(2 * u - 1) ** 3 * (1 - v)) * s, f * 1.75 * s * (1 - v)), roof);
  b.box(V(0, 4.27 * s, 0), V(1.15 * s, 0.1 * s, 0.12 * s), DARK);
  b.place(null);
}

/** The bell itself. `hung` is the height of its hook over the origin, so it can swing from there. */
export function bellBody(b: MeshBuilder, s: number, hung: number): void {
  const at = (h: number, r: number) => ({ c: V(0, h * s - hung, 0), rx: r * s, rz: r * s });
  b.tube([[1.02, 0.55], [1.1, 0.56], [1.5, 0.49], [2.1, 0.45], [2.45, 0.38], [2.62, 0.2], [2.66, 0.05]].map(([h, r]) => at(h!, r!)), { color: 0x4f7a68, mat: Mat.steel, gloss: 0.45 }, { sides: 20, capStart: true });
  for (const h of [1.18, 1.75, 2.3]) b.tube([at(h, 0.57 * (1.12 - h * 0.13)), at(h + 0.05, 0.57 * (1.12 - h * 0.13))], { color: 0x6f9a80, mat: Mat.steel, gloss: 0.5 }, { sides: 20 });
  pole(b, V(0, 2.62 * s - hung, 0), V(0, 3.05 * s - hung, 0), 0.04 * s, IRON, 6, 1);
}
/** The beam it is struck with, on two ropes. */
export function bellBeam(b: MeshBuilder, s: number): void {
  pole(b, V(0.75 * s, 1.5 * s, 0), V(1.95 * s, 1.55 * s, 0), 0.085 * s, WOOD, 9, 1);
  for (const e of [0.95, 1.75]) pole(b, V(e * s, 1.55 * s, 0), V(e * s, 3 * s, 0), 0.012, ROPE, 4, 1);
}
export const CAGE = 0.95;
/** Its door, drawn from the hinge: closed, it runs along local +z. */
export function cageDoor(b: MeshBuilder): void {
  const w = CAGE * 2;
  for (let i = 0; i < 7; i++) pole(b, V(0, 0.08, (i / 6) * w), V(0, 1.68, (i / 6) * w), i % 6 ? 0.03 : 0.042, i % 6 ? WOOD : DARK, 5, 1);
  for (const h of [0.3, 1.0, 1.6]) pole(b, V(0.02, h, 0), V(0.02, h, w), 0.036, DARK, 6, 1);
  pole(b, V(0.03, 0.3, 0), V(0.03, 1.6, w), 0.028, DARK, 5, 1);
  b.box(V(0.05, 0.98, w * 0.94), V(0.05, 0.1, 0.075), IRON);
}

/** Logs, crossed stakes and a red rag: a road nobody may take. Drawn across local x, points toward local +z. */
export function roadblock(b: MeshBuilder, half: number, ground: (x: number) => number): void {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * 2 * half;
    const y = ground(x);
    const lean = 0.12 * Math.sin(i * 2.3);
    pole(b, V(x - lean, y - 0.35, -0.42), V(x + lean, y + 1.75 + 0.18 * Math.sin(i * 1.7), 0.5), 0.062, i % 2 ? WOOD : DARK, 7, 0.7);
    // Sharpened: pale wood where the axe went.
    pole(b, V(x + lean, y + 1.75 + 0.18 * Math.sin(i * 1.7), 0.5), V(x + lean * 1.1, y + 2.02 + 0.18 * Math.sin(i * 1.7), 0.63), 0.044, { color: 0xd8b888, mat: Mat.wood }, 7, 0.08);
    pole(b, V(x + 0.2, y - 0.35, 0.42), V(x + 0.2 - lean, y + 1.45, -0.42), 0.055, i % 2 ? DARK : WOOD, 7, 0.8);
  }
  const end = (s: number): number => ground(s * half);
  for (const [h, z, r] of [[0.72, 0.0, 0.085], [1.22, 0.16, 0.07]] as const) pole(b, V(-half - 0.25, end(-1) + h, z), V(half + 0.25, end(1) + h + 0.07, z), r, DARK, 9, 0.92);
  // Rope around every crossing.
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * 2 * half;
    const y = end(-1) + (end(1) - end(-1)) * (i / (n - 1)) + 0.74;
    for (let k = 0; k < 3; k++) pole(b, V(x - 0.1, y - 0.1 + k * 0.045, -0.1), V(x + 0.1, y + 0.02 + k * 0.045, 0.1), 0.02, ROPE, 5, 1);
  }
  for (const x of [-half * 0.55, half * 0.35]) b.sheet(4, 5, 0.34, 0.6, (u, v) => V(x + (u - 0.5) * 0.36 + 0.04 * Math.sin(v * 5), ground(x) + 1.2 - v * 0.62, 0.25 + 0.05 * Math.sin(v * 6 + u * 3)), RED);
}

/** Cage of poles for people. */
export function cage(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  frame(b, x, y, z, turn);
  const r = CAGE;
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
    const k = (i / 6 - 0.5) * 2 * r;
    pole(b, V(k, -0.15, s * r), V(k, 1.75, s * r), 0.032, WOOD, 5, 1);
    // The side toward local +x is for the door.
    if (s < 0) pole(b, V(s * r, -0.15, k), V(s * r, 1.75, k), 0.032, WOOD, 5, 1);
  }
  for (const h of [0.25, 1.7]) {
    for (const s of [-1, 1]) pole(b, V(-r, h, s * r), V(r, h, s * r), 0.04, DARK, 6, 1);
    pole(b, V(-r, h, -r), V(-r, h, r), 0.04, DARK, 6, 1);
  }
  for (let i = 0; i < 6; i++) pole(b, V(-r, 1.76, (i / 5 - 0.5) * 2 * r), V(r, 1.76, (i / 5 - 0.5) * 2 * r), 0.03, WOOD, 5, 1);
  b.sheet(3, 3, 1.4, 1.4, (u, v) => V((u - 0.5) * 1.6, 0.04 + 0.02 * Math.sin(u * 9 + v * 7), -(v - 0.5) * 1.6), STRAW);
  b.place(null);
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  for (const s of [-1, 1]) solids.add({ kind: 'box', x: x + n * s * r, z: z + c * s * r, turn, hx: r, hz: 0.06, y0: y, y1: y + 1.8, thin: true });
  solids.add({ kind: 'box', x: x - c * r, z: z + n * r, turn, hx: 0.06, hz: r, y0: y, y1: y + 1.8, thin: true });
}

/** Rises behind a line like a wall of rock: 0 in front of it, h on top. Local +z of `turn` points out of the face. */
export function bluff(x: number, z: number, cx: number, cz: number, turn: number, half: number, h: number, deep = 26): number {
  const [dx, dz] = [x - cx, z - cz];
  const across = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
  const into = -(dx * Math.sin(turn) + dz * Math.cos(turn));
  return h * smooth(0, 1.7, into - 0.5 * Math.sin(across * 1.3)) * (1 - smooth(half, half + 11, across)) * (1 - 0.75 * smooth(deep * 0.4, deep, into));
}

/** Broken rock along the same line, with a gap where water comes down. */
export function cliff(b: MeshBuilder, solids: Solids, cx: number, cz: number, turn: number, half: number, foot: number, h: number, gap: { at: number; half: number } | null, rng: Rng, color = 0x74716c): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const paint: Paint = { color, mat: Mat.rock, variant: 0.55, gloss: 0.12 };
  const step = 1.55;
  for (let a = -half; a <= half; a += step) {
    const water = gap && Math.abs(a - gap.at) < gap.half + 0.35;
    const end = 1 - 0.5 * smooth(half * 0.55, half, Math.abs(a));
    const rows = Math.max(1, Math.round((h * end) / 1.7));
    for (let r = 0; r < rows; r++) {
      const y = foot + ((r + 0.4) / rows) * h * end;
      const out = (water ? -0.55 : rng.range(-0.15, 0.75)) - (r / rows) * 1.1;
      const l = a + rng.range(-0.35, 0.35);
      const q = rng.range(0, 9);
      const size = V(rng.range(1.05, 1.5), rng.range(1.0, 1.45), rng.range(0.8, 1.25));
      b.blob(V(cx + c * l + s * out, y, cz - s * l + c * out), size, water ? { ...paint, color: 0x3f4648, gloss: 0.6 } : { ...paint, color: r === rows - 1 && !water ? 0x7a8060 : color }, 7, (n) => 1 + 0.2 * Math.sin(n.x * 4 + q) * Math.cos(n.z * 4 - q) + 0.1 * Math.sin(n.y * 6 + q), true);
    }
  }
  solids.add({ kind: 'box', x: cx - s * 0.6, z: cz - c * 0.6, turn, hx: half * 0.92, hz: 1.2, y0: foot - 2, y1: foot + h });
  // Fallen pieces at the foot.
  for (let i = 0; i < half * 1.1; i++) {
    const l = rng.range(-half, half);
    if (gap && Math.abs(l - gap.at) < gap.half * 0.6) continue;
    const out = rng.range(1.2, 2.6);
    rock(b, cx + c * l + s * out, foot + 0.1, cz - s * l + c * out, rng.range(0.25, 0.7), rng, color, 0.6, solids);
  }
}

// What the wind moves. The last number says how freely.

/** Rope between two points with paper strips, washing, small flags or a net hanging from it. */
export function clothLine(b: MeshBuilder, ax: number, ay: number, az: number, bx: number, by: number, bz: number, what: 'strips' | 'washing' | 'flags' | 'net' | 'lanterns', rng: Rng, colors: readonly number[] = [0xe8e0cc]): void {
  const long = Math.hypot(bx - ax, bz - az);
  const sag = long * 0.055;
  const at = (t: number): THREE.Vector3 => V(ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t);
  const free = (t: number): number => 0.28 * Math.sin(Math.PI * t);
  b.tube(Array.from({ length: 11 }, (_, i) => ({ c: at(i / 10), rx: 0.013, rz: 0.013 })), ROPE, { sides: 5, side: V(0, 1, 0), sway: free });
  const dir = V(bx - ax, 0, bz - az).normalize();
  const hang = (t: number, w: number, h: number, paint: Paint, point = false, loose = 0.55): void => {
    const top = at(t);
    b.sheet(3, 4, w, h, (u, v) => top.clone().addScaledVector(dir, (u - 0.5) * w * (point ? v : 1)).add(V(0, -h * (1 - v), 0)), paint, undefined, (_, v) => free(t) + (1 - v) * loose);
  };
  if (what === 'net') {
    // A net is mostly holes: cords one way, cords the other.
    const h = 1.15;
    const n = Math.round(long / 0.2);
    for (let i = 0; i <= n; i++) {
      const t = 0.03 + (0.94 * i) / n;
      const p = at(t);
      b.sheet(1, 5, 0.02, h, (u, v) => p.clone().addScaledVector(dir, (u - 0.5) * 0.026 + 0.07 * Math.sin(v * 9 + i)).add(V(0, -h * (1 - v) * (0.86 + 0.14 * Math.sin(i * 1.7)), 0)), { color: 0x9a8a68, mat: Mat.straw }, undefined, (_, v) => free(t) + (1 - v) * 0.4);
    }
    for (let k = 1; k < 6; k++) b.sheet(12, 1, long, 0.02, (u, v) => at(0.03 + 0.94 * u).add(V(0, -h * (k / 6) - 0.05 * Math.sin(u * 26 + k) + v * 0.024, 0)), { color: 0x9a8a68, mat: Mat.straw }, undefined, (u) => free(u) + (k / 6) * 0.4);
    for (let i = 0; i < 6; i++) {
      const t = 0.1 + i * 0.16;
      b.blob(at(t).add(V(0, -h * 0.93, 0)), V(0.05, 0.05, 0.05), { color: 0xb86a3a, mat: Mat.wood }, 5, undefined, false, free(t) + 0.38);
    }
    return;
  }
  const gap = { strips: 0.24, washing: 0.85, flags: 0.5, lanterns: 1.15 }[what];
  const n = Math.max(1, Math.floor((long - 0.4) / gap));
  for (let i = 0; i < n; i++) {
    const t = (0.2 + (i + 0.5) * ((long - 0.4) / n)) / long;
    const color = rng.pick(colors as number[]);
    if (what === 'strips') hang(t, 0.085, rng.range(0.26, 0.42), { color, mat: Mat.cloth, through: 0.5 }, false, 0.7);
    else if (what === 'flags') hang(t, 0.34, 0.42, { color, mat: Mat.cloth, through: 0.4 }, true, 0.6);
    else if (what === 'washing') hang(t, rng.range(0.5, 0.74), rng.range(0.6, 1.0), { color, mat: Mat.cloth, through: 0.4 });
    else {
      const p = at(t);
      b.tube([[-0.06, 0.05], [-0.1, 0.1], [-0.24, 0.14], [-0.38, 0.1], [-0.42, 0.05]].map(([h, r]) => ({ c: p.clone().add(V(0, h!, 0)), rx: r!, rz: r! })), { color, mat: Mat.fire, gloss: 0 }, { sides: 10, capStart: true, capEnd: true, sway: (s) => free(t) + 0.1 + s * 0.12 });
    }
  }
}

/** Rag on a stick: what is left of somebody's banner. */
export function rag(b: MeshBuilder, x: number, y: number, z: number, turn: number, color: number, h = 2.2): void {
  const d = V(Math.cos(turn), 0, -Math.sin(turn));
  b.tube([{ c: V(x, y - 0.2, z), rx: 0.035, rz: 0.035 }, { c: V(x + 0.1, y + h, z), rx: 0.022, rz: 0.022 }], DARK, { sides: 6, capEnd: true });
  b.sheet(6, 8, 0.9, 0.8, (u, v) => V(x + 0.09, y + h - 0.85 + v * 0.8, z).addScaledVector(d, u * (0.6 + 0.3 * Math.sin(v * 11) + 0.12 * Math.sin(v * 27))), { color, mat: Mat.cloth, through: 0.4 }, undefined, (u) => u * 0.85);
}

/** A camp fire: small, orange, and seen from far away. */
export const campFire = (x: number, z: number, h: (x: number, z: number) => number, tall = 0.95): ReturnType<NonNullable<SceneDef['fires']>>[number] => ({
  x, y: h(x, z) + 0.1, z, radius: 0.28, height: tall, letter: 0.17, flames: 90, smoke: 26, embers: 26,
  light: { power: 4.6, reach: 13, falloff: 0.22, color: [1, 0.45, 0.14], lift: 0.5 },
});
/** The ring of stones it lies in. */
export function hearth(b: MeshBuilder, x: number, z: number, h: (x: number, z: number) => number, rng: Rng): void {
  for (let i = 0; i < 9; i++) rock(b, x + Math.cos(i * 0.698) * 0.46, h(x, z) + 0.05, z + Math.sin(i * 0.698) * 0.46, 0.14, rng, 0x6a6660, 0.1);
}
