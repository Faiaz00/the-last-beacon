import * as THREE from 'three';
import type { MeshBuilder, Paint } from '../actors/builder';
import { TAU } from '../core/math';
import { tileNoise } from '../core/noise';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { GrassLayer } from '../world/grass';
import type { Solids } from '../world/solids';
import type { TreeKind } from '../world/trees';

/** Parts and settings shared by several places. */
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Layered noise for shaping land. size is the width of the largest hills in metres. */
export function landNoise(seed: number): (x: number, z: number, size: number, octaves?: number) => number {
  const n = tileNoise(seed);
  return (x, z, size, octaves = 4) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1 / size;
    for (let i = 0; i < octaves; i++) {
      sum += n(x * f + 31.7 * i, z * f - 17.3 * i, 256) * amp;
      amp *= 0.48;
      f *= 2.03;
    }
    return sum;
  };
}

export const FIELD_GRASS = (root: number, tip: number, height = 0.42): GrassLayer[] => [
  { spacing: 0.115, count: 170, from: 0, to: 13, height, width: 0.055, segments: 2, letters: ["|!|li|!|", "/'|\\,'/|"], root, tip, cover: 'grass', shadow: 1 },
  { spacing: 0.34, count: 150, from: 11, to: 36, height: height * 1.2, width: 0.13, segments: 1, letters: ["/\\|v'Y/|"], root, tip, cover: 'grass' },
  { spacing: 0.95, count: 130, from: 32, to: 95, height: height * 1.7, width: 0.36, segments: 1, letters: ["/\\|'v/\\,"], root, tip, cover: 'grass' },
];

export const PAMPAS = (root: number, tip: number): GrassLayer[] => [
  { spacing: 0.3, count: 110, from: 0, to: 24, height: 1.25, width: 0.075, segments: 4, letters: ["|!||l|!|", "|/|\\||/|", "ifjtlift", "f%YfW&fY"], root, tip, cover: 'tall', shadow: 3, stiffness: 0.75 },
  { spacing: 0.75, count: 120, from: 21, to: 75, height: 1.5, width: 0.2, segments: 2, letters: ["|/|\\|/|\\", "fY%fYfWY"], root, tip, cover: 'tall', stiffness: 0.75 },
];

export const MAPLE = (leaves: number[]): TreeKind => ({
  height: [6, 9], girth: 0.24, branches: 8, crown: 0.36, spread: 3.0, bark: 0x5c4a3c, leaves, letters: '&%@*8&*%', leafSize: 0.2, leavesPerTree: 1500, sheds: true,
});
export const PINE: TreeKind = {
  height: [7, 11], girth: 0.27, branches: 9, crown: 0.4, spread: 2.9, bark: 0x5d4232, leaves: [0x34502e, 0x3d5a33, 0x2c4a30], letters: '*w%Y*vW&', leafSize: 0.19, leavesPerTree: 1100, pads: true, sheds: false,
};

export function rock(b: MeshBuilder, x: number, y: number, z: number, r: number, rng: Rng, color = 0x7f8184, moss = 0.6, solids?: Solids): void {
  if (r > 0.3) solids?.add({ kind: 'round', x, z, r: r * 0.88, y0: y - r, y1: y + r * 0.68, thin: r < 0.8 });
  const a = rng.range(0, 9);
  const k = rng.range(3, 5);
  b.blob(V(x, y, z), V(r * rng.range(0.9, 1.25), r * rng.range(0.65, 0.95), r * rng.range(0.85, 1.15)), { color, mat: Mat.rock, variant: moss, gloss: 0.08 }, r > 0.9 ? 8 : 6, (n) => 1 + 0.17 * Math.sin(n.x * k + a) * Math.cos(n.z * k - a) + 0.09 * Math.sin(n.y * 7 + a), true);
}

const WOOD: Paint = { color: 0x8a6844, mat: Mat.wood };
const DARK_WOOD: Paint = { color: 0x5a4230, mat: Mat.wood };

/** A small house: posts, plank or paper walls and a heavy thatched roof. It looks toward local -z; 'warm' has a light behind its paper windows. */
export function house(b: MeshBuilder, x: number, y: number, z: number, turn: number, w: number, d: number, lit: boolean | 'warm', solids?: Solids, roof: Paint = { color: 0x8d7a55, mat: Mat.roof }): void {
  solids?.add({ kind: 'box', x, z, turn, hx: w, hz: d, y0: y - 1, y1: y + 2.4 });
  roofSolids(solids, x, y, z, turn, w, d, 0.75, 2.35, 2.55 + d * 0.95);
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  b.box(V(0, 0.25, 0), V(w, 0.35, d), { color: 0x6f6a62, mat: Mat.rock });
  b.box(V(0, 1.5, 0), V(w * 0.92, 1.05, d * 0.9), lit ? { color: 0xd8b070, mat: Mat.wood } : WOOD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(V(sx * w * 0.93, 1.5, sz * d * 0.92), V(0.09, 1.15, 0.09), DARK_WOOD);
  if (lit === 'warm') for (const s of [-1, 1]) for (const wx of [-0.5, 0.42]) {
    const [cx, cz, hx] = [wx * w, s * d * 0.905, w * 0.2];
    b.box(V(cx, 1.5, cz), V(hx, 0.4, 0.015), { color: 0xffa850, mat: Mat.cloth, gloss: 1.55 });
    for (const k of [-1, -0.33, 0.33, 1]) b.box(V(cx + k * hx, 1.5, cz + s * 0.02), V(0.025, 0.42, 0.02), DARK_WOOD);
    for (const k of [-1, 0, 1]) b.box(V(cx, 1.5 + k * 0.4, cz + s * 0.02), V(hx + 0.03, 0.025, 0.02), DARK_WOOD);
  }
  const eave = 0.75;
  const ridge = 2.55 + d * 0.95;
  for (const s of [1, -1]) {
    b.sheet(6, 6, (w + eave) * 2, Math.hypot(d + eave, ridge - 2.35), (u, v) => {
      const kx = (u - 0.5) * 2 * (w + eave * (1 - v * 0.75));
      const kz = s * (d + eave) * (1 - v);
      return V(s * kx, 2.35 + (ridge - 2.35) * v ** 0.88, kz);
    }, roof);
  }
  b.box(V(0, ridge + 0.04, 0), V(w * 0.55, 0.16, 0.24), DARK_WOOD);
  b.place(null);
}

/** Fence of uneven stakes between two points. */
export function fence(b: MeshBuilder, ax: number, az: number, bx: number, bz: number, height: (x: number, z: number) => number, rng: Rng, solids?: Solids): void {
  const n = Math.round(Math.hypot(bx - ax, bz - az) / 0.55);
  const parts = Math.max(1, Math.round(n / 5));
  for (let i = 0; i < parts; i++) {
    const k = (i + 0.5) / parts;
    const [x, z] = [ax + (bx - ax) * k, az + (bz - az) * k];
    const y = height(x, z);
    solids?.add({ kind: 'box', x, z, turn: Math.atan2(-(bz - az), bx - ax), hx: Math.hypot(bx - ax, bz - az) / parts / 2, hz: 0.06, y0: y - 0.5, y1: y + 0.85, ledge: true, thin: true });
  }
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const z = az + ((bz - az) * i) / n;
    const h = rng.range(0.75, 1.1);
    const y = height(x, z);
    b.tube([{ c: V(x, y - 0.2, z), rx: 0.045, rz: 0.045 }, { c: V(x + rng.range(-0.06, 0.06), y + h, z + rng.range(-0.06, 0.06)), rx: 0.035, rz: 0.035 }], DARK_WOOD, { sides: 5, capEnd: true });
    if (i > 0) {
      const px = ax + ((bx - ax) * (i - 1)) / n;
      const pz = az + ((bz - az) * (i - 1)) / n;
      b.tube([{ c: V(px, height(px, pz) + 0.55, pz), rx: 0.022, rz: 0.022 }, { c: V(x, y + 0.55, z), rx: 0.022, rz: 0.022 }], WOOD, { sides: 4 });
    }
  }
}

/** The signal fire: a stone ring, a tall crib of timber and brushwood. */
export function beacon(b: MeshBuilder, x: number, y: number, z: number, rng: Rng, solids?: Solids): void {
  solids?.add({ kind: 'round', x, z, r: 2.05, y0: y - 1, y1: y + 2.6, thin: true });
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 13; i++) {
      const a = ((i + r * 0.5) / 13) * TAU;
      rock(b, x + Math.cos(a) * 1.75, y + 0.12 + r * 0.42, z + Math.sin(a) * 1.75, 0.38, rng, 0x8b8478, 0.1);
    }
  }
  const log = (p: THREE.Vector3, q: THREE.Vector3, r: number): void => {
    b.tube([{ c: p, rx: r, rz: r }, { c: q, rx: r * 0.9, rz: r * 0.9 }], { color: 0x6b4a30, mat: Mat.bark }, { sides: 7, capStart: true, capEnd: true });
  };
  for (let l = 0; l < 7; l++) {
    const h = y + 0.75 + l * 0.27;
    const s = 1.12 - l * 0.05;
    for (const o of [-0.8, 0, 0.8]) {
      if (l % 2) log(V(x - s, h, z + o * s), V(x + s, h + rng.range(-0.05, 0.05), z + o * s), 0.12);
      else log(V(x + o * s, h, z - s), V(x + o * s, h + rng.range(-0.05, 0.05), z + s), 0.12);
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    log(V(x + Math.cos(a) * 1.35, y + 0.4, z + Math.sin(a) * 1.35), V(x + Math.cos(a) * 0.25, y + 3.5 + rng.range(-0.3, 0.3), z + Math.sin(a) * 0.25), 0.085);
  }
}

/** Two slopes that can be stood on, matching a gabled roof. */
function roofSolids(solids: Solids | undefined, x: number, y: number, z: number, turn: number, w: number, d: number, eave: number, low: number, high: number): void {
  for (const s of [1, -1]) {
    const half = (d + eave) / 2;
    // Each half is a ramp whose local +z climbs toward the ridge.
    const t = turn + (s > 0 ? Math.PI : 0);
    solids?.add({ kind: 'box', x: x + Math.sin(turn) * s * half, z: z + Math.cos(turn) * s * half, turn: t, hx: w + eave * 0.6, hz: half, y0: y + low - 0.25, y1: y + low, rise: high - low, ledge: true });
  }
}

const PLASTER: Paint = { color: 0xcbbfa4, mat: Mat.ground };
const STONE: Paint = { color: 0x8a867c, mat: Mat.rock, variant: 0.35 };
const STRAW: Paint = { color: 0xb59a5e, mat: Mat.straw };

/** Box in its own turned frame that is both seen and solid. */
export function block(b: MeshBuilder, solids: Solids, x: number, y0: number, z: number, turn: number, hx: number, h: number, hz: number, paint: Paint, o: { ledge?: boolean; thin?: boolean } = {}): void {
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y0, z));
  b.box(V(0, h / 2, 0), V(hx, h / 2, hz), paint);
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx, hz, y0, y1: y0 + h, ...o });
}

/** Packing crate with corner battens. Always climbable. */
export function crate(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, half: number, h: number): void {
  block(b, solids, x, y, z, turn, half, h, half, WOOD, { ledge: true });
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(V(sx * half, h / 2, sz * half), V(0.045, h / 2 + 0.02, 0.045), DARK_WOOD);
  for (const s of [-1, 1]) {
    b.box(V(0, h * 0.86, s * half), V(half, 0.05, 0.03), DARK_WOOD);
    b.box(V(s * half, h * 0.86, 0), V(0.03, 0.05, half), DARK_WOOD);
  }
  b.place(null);
}

/** Plastered yard wall under a small tiled roof. */
export function wall(b: MeshBuilder, solids: Solids, ax: number, az: number, bx: number, bz: number, y: number, h: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  const turn = Math.atan2(-(bz - az), bx - ax);
  const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  b.box(V(0, 0.2, 0), V(len / 2, 0.3, 0.27), STONE);
  b.box(V(0, h / 2, 0), V(len / 2, h / 2, 0.2), PLASTER);
  const posts = Math.max(2, Math.round(len / 2.4));
  for (let i = 0; i <= posts; i++) b.box(V((i / posts - 0.5) * len, h / 2, 0), V(0.07, h / 2, 0.23), DARK_WOOD);
  for (const s of [1, -1]) {
    b.sheet(8, 2, len + 0.3, 0.5, (u, v) => V(s * (u - 0.5) * (len + 0.3), h - 0.04 + v * 0.22, s * 0.46 * (1 - v)), { color: 0x4f565e, mat: Mat.roof });
  }
  b.tube([{ c: V(-len / 2 - 0.15, h + 0.2, 0), rx: 0.07, rz: 0.07 }, { c: V(len / 2 + 0.15, h + 0.2, 0), rx: 0.07, rz: 0.07 }], { color: 0x3f454c, mat: Mat.roof }, { sides: 7, side: V(0, 1, 0), capStart: true, capEnd: true });
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: len / 2, hz: 0.42, y0: y - 1, y1: y + h + 0.16, ledge: true });
}

/** Stone steps climbing along local -z from (x, z). */
export function steps(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, half: number, count: number, rise: number, run: number): void {
  for (let i = 0; i < count; i++) {
    const d = -(i + 0.5) * run;
    const depth = ((count - i) * run) / 2;
    const c = d - depth + run / 2;
    block(b, solids, x + Math.sin(turn) * c, y - 0.2, z + Math.cos(turn) * c, turn, half - (i % 2) * 0.04, 0.2 + (i + 1) * rise, depth, STONE);
  }
}

/** Straw-wrapped post for sword practice. */
export function trainingPost(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, rng: Rng): void {
  const lean = rng.range(-0.05, 0.05);
  b.tube([{ c: V(x, y - 0.2, z), rx: 0.07, rz: 0.07 }, { c: V(x + lean, y + 1.85, z), rx: 0.06, rz: 0.06 }], DARK_WOOD, { sides: 8, capEnd: true });
  b.tube([{ c: V(x + lean * 0.3, y + 0.7, z), rx: 0.12, rz: 0.12 }, { c: V(x + lean * 0.5, y + 1.1, z), rx: 0.15, rz: 0.15 }, { c: V(x + lean * 0.8, y + 1.6, z), rx: 0.12, rz: 0.12 }], STRAW, { sides: 11, shape: (t, a) => 1 + 0.05 * Math.sin(t * TAU * 6 + a * 9) });
  for (const h of [0.85, 1.15, 1.45]) b.tube([{ c: V(x + lean * 0.5, y + h - 0.02, z), rx: 0.155, rz: 0.155 }, { c: V(x + lean * 0.5, y + h + 0.02, z), rx: 0.155, rz: 0.155 }], { color: 0x6b4a30, mat: Mat.straw }, { sides: 11 });
  solids.add({ kind: 'round', x, z, r: 0.16, y0: y, y1: y + 1.85, thin: true });
}

/** Open drum tower: tall enough to be seen from everywhere nearby. */
/** A lookout on four legs with a drum under its roof. Bars between two of the legs lead up to it: `side` is the one they are on, along z. */
export function drumTower(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, side: 1 | -1 = 1): void {
  const leg = (h: number): number => 1.75 - 0.049 * h;
  for (const h of [2.15, 3.3, 4.45]) {
    const out = leg(h) + 0.2;
    b.tube([-1, 1].map((k) => ({ c: V(x + k * (leg(h) + 0.25), y + h, z + side * out), rx: 0.065, rz: 0.06 })), { color: 0xc08a48, mat: Mat.wood }, { sides: 7, side: V(0, 1, 0), capStart: true, capEnd: true });
    for (const k of [-1, 1]) b.tube([{ c: V(x + k * leg(h), y + h - 0.13, z + side * (out - 0.06)), rx: 0.2, rz: 0.14 }, { c: V(x + k * leg(h), y + h + 0.13, z + side * (out - 0.06)), rx: 0.19, rz: 0.13 }], { color: 0xb49a68, mat: Mat.cloth }, { sides: 7 });
    solids.holds.push({ x, y: y + h + 0.03, z: z + side * out, nx: 0, nz: side, half: 1.25, wall: 0.3 });
  }
  solids.add({ kind: 'box', x, z, turn: 0, hx: 1.7, hz: 1.7, y0: y + 5.3, y1: y + 5.52, ledge: true });
  solids.add({ kind: 'box', x, z, turn: 0, hx: 0.7, hz: 0.5, y0: y + 6.05, y1: y + 7.4 });
  solids.holds.push({ x, y: y + 5.5, z: z + side * 1.74, nx: 0, nz: side, half: 1.35, wall: 0.05, over: 'stand' });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.tube([{ c: V(x + sx * 1.75, y - 0.2, z + sz * 1.75), rx: 0.17, rz: 0.17 }, { c: V(x + sx * 1.35, y + 8.2, z + sz * 1.35), rx: 0.14, rz: 0.14 }], DARK_WOOD, { sides: 8 });
      solids.add({ kind: 'round', x: x + sx * 1.7, z: z + sz * 1.7, r: 0.2, y0: y, y1: y + 8, thin: true });
    }
  }
  for (const [h, r] of [[2.7, 1.72], [5.3, 1.55], [8.1, 1.4]] as const) {
    for (const s of [-1, 1]) {
      b.box(V(x, y + h, z + s * r), V(r + 0.2, 0.1, 0.08), WOOD);
      b.box(V(x + s * r, y + h, z), V(0.08, 0.1, r + 0.2), WOOD);
    }
  }
  b.box(V(x, y + 5.45, z), V(1.7, 0.07, 1.7), WOOD);
  for (const s of [-1, 1]) {
    if (s !== side) b.box(V(x, y + 6.25, z + s * 1.6), V(1.65, 0.05, 0.05), DARK_WOOD);
    b.box(V(x + s * 1.6, y + 6.25, z), V(0.05, 0.05, 1.65), DARK_WOOD);
  }
  // The drum, hung between the posts.
  b.tube([{ c: V(x - 0.62, y + 6.75, z), rx: 0.5, rz: 0.5 }, { c: V(x, y + 6.75, z), rx: 0.64, rz: 0.64 }, { c: V(x + 0.62, y + 6.75, z), rx: 0.5, rz: 0.5 }], { color: 0x8f2a20, mat: Mat.wood }, { sides: 16, side: V(0, 1, 0) });
  for (const s of [-1, 1]) b.tube([{ c: V(x + s * 0.62, y + 6.75, z), rx: 0.51, rz: 0.51 }, { c: V(x + s * 0.66, y + 6.75, z), rx: 0.48, rz: 0.48 }], { color: 0xd8c9a4, mat: Mat.skin }, { sides: 16, side: V(0, 1, 0), capEnd: true });
  for (const s of [1, -1]) {
    b.sheet(6, 5, 5.4, 2.4, (u, v) => V(x + s * (u - 0.5) * 2 * 2.7 * (1 - v * 0.55), y + 8.1 + 1.7 * v ** 0.8, z + s * 2.5 * (1 - v)), { color: 0x565d66, mat: Mat.roof });
    b.sheet(6, 5, 5.4, 2.4, (u, v) => V(x + s * 2.65 * (1 - v * 0.62), y + 8.05 + 1.35 * v ** 0.8, z - s * (u - 0.5) * 2 * 2.4 * (1 - v)), { color: 0x4b525a, mat: Mat.roof });
  }
}

/** Tall war banner on a pole. The cloth part goes into the swaying mesh. */
export function bannerPole(b: MeshBuilder, solids: Solids, x: number, y: number, z: number): void {
  b.tube([{ c: V(x, y - 0.3, z), rx: 0.045, rz: 0.045 }, { c: V(x, y + 4.3, z), rx: 0.03, rz: 0.03 }], { color: 0x3c2c20, mat: Mat.wood }, { sides: 7, capEnd: true });
  b.tube([{ c: V(x, y + 4.15, z), rx: 0.02, rz: 0.02 }, { c: V(x + 0.75, y + 4.15, z), rx: 0.018, rz: 0.018 }], { color: 0x3c2c20, mat: Mat.wood }, { sides: 5, side: V(0, 1, 0) });
  solids.add({ kind: 'round', x, z, r: 0.07, y0: y, y1: y + 4.3, thin: true });
}
export function bannerCloth(b: MeshBuilder, x: number, y: number, z: number, color: number, mark: number): void {
  b.sheet(5, 18, 0.7, 2.9, (u, v) => V(x + 0.04 + u * 0.7, y + 1.22 + v * 2.9, z), { color, mat: Mat.cloth, through: 0.4 }, undefined, (u, v) => (0.25 + 0.75 * u) * (1.05 - v) * 0.9);
  b.sheet(3, 4, 0.4, 0.5, (u, v) => V(x + 0.19 + u * 0.4, y + 3.0 + v * 0.42, z + 0.012), { color: mark, mat: Mat.cloth, through: 0.4 }, undefined, (u, v) => (0.4 + 0.55 * u) * (0.42 - v * 0.14) * 0.9);
}

/** Bamboo: tight clumps of straight canes with leaves only near the top. */
export const BAMBOO: TreeKind = {
  height: [9, 13], girth: 0.42, branches: 11, crown: 0.42, spread: 1.15, bark: 0x7f9a4a, leaves: [0x6f9440, 0x86a84c, 0x5a7f3a, 0x9ab45a], letters: '/\\v/y\\Vl', leafSize: 0.17, leavesPerTree: 620, sheds: true, canes: 5,
};

/** Post with an arrow board at the start of a path. The arrow points along `turn`. */
export function signpost(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number): void {
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  b.tube([{ c: V(0, -0.3, 0), rx: 0.065, rz: 0.065 }, { c: V(0.02, 2.05, 0), rx: 0.05, rz: 0.05 }], DARK_WOOD, { sides: 7, capEnd: true });
  b.box(V(0, 1.72, 0.22), V(0.03, 0.13, 0.42), WOOD);
  for (const s of [1, -1]) b.box(V(0, 1.72 + 0.075 * s, 0.7), V(0.03, 0.05, 0.13), WOOD, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.72 * s));
  b.tube([{ c: V(0.02, 2.05, 0), rx: 0.2, rz: 0.2 }, { c: V(0.02, 2.22, 0), rx: 0.02, rz: 0.02 }], STRAW, { sides: 8, capStart: true });
  // A strip of red cloth, tied by somebody who hoped to come back.
  b.tube([{ c: V(0, 1.42, 0), rx: 0.075, rz: 0.075 }, { c: V(0, 1.5, 0), rx: 0.075, rz: 0.075 }], { color: 0xa9281f, mat: Mat.cloth }, { sides: 8 });
  b.place(null);
  solids.add({ kind: 'round', x, z, r: 0.12, y0: y, y1: y + 2, thin: true });
}

type Tops = (THREE.Vector3 | null)[];

/** Stakes where the land he walks ends, and where a rope can be tied to them. `gone` says where none can stand. */
export function boundary(b: MeshBuilder, height: (x: number, z: number) => number, o: { x: number; z: number; r: number }, rng: Rng, gone: (x: number, z: number) => boolean): Tops {
  const n = Math.round((o.r * Math.PI * 2) / 2.7);
  const tops: (THREE.Vector3 | null)[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + rng.range(-0.12, 0.12)) / n) * Math.PI * 2;
    const [x, z] = [o.x + Math.sin(a) * (o.r + 0.55), o.z + Math.cos(a) * (o.r + 0.55)];
    if (gone(x, z)) {
      tops.push(null);
      continue;
    }
    const y = height(x, z);
    const top = V(x + rng.range(-0.07, 0.07), y + rng.range(1.12, 1.3), z + rng.range(-0.07, 0.07));
    b.tube([{ c: V(x, y - 0.25, z), rx: 0.055, rz: 0.055 }, { c: top, rx: 0.042, rz: 0.042 }], DARK_WOOD, { sides: 5, capEnd: true });
    tops.push(top);
  }
  return tops;
}

/** The straw rope from stake to stake. It belongs to what the wind moves. */
export function edgeRope(b: MeshBuilder, tops: Tops): void {
  tops.forEach((from, i) => {
    const to = tops[(i + 1) % tops.length];
    if (!from || !to || Math.abs(from.y - to.y) > 1.6) return;
    const at = (k: number): THREE.Vector3 => from.clone().lerp(to, k).add(V(0, -0.14 - 0.72 * k * (1 - k), 0));
    b.tube([0, 0.25, 0.5, 0.75, 1].map((k) => ({ c: at(k), rx: 0.024, rz: 0.024 })), STRAW, { sides: 4, sway: (k) => 0.5 * Math.sin(Math.PI * k) });
    // Folded paper hangs from it: this far and no further.
    if (i % 2) return;
    const c = at(0.5);
    const along = to.clone().sub(from).setY(0).normalize();
    b.sheet(1, 6, 0.09, 0.34, (u, v) => {
      const aside = (u - 0.5) * 0.09 + (Math.floor(v * 3) % 2 ? 0.03 : -0.03);
      return V(c.x + along.x * aside, c.y - v * 0.34, c.z + along.z * aside);
    }, { color: 0xe8e0cc, mat: Mat.cloth }, undefined, (_, v) => 0.5 + 0.45 * v);
  });
}

/** A small fishing boat pulled up on the sand, or afloat. */
export function boat(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, tilt = 0.12): void {
  b.place(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn, tilt, 'YXZ')).setPosition(x, y, z));
  const half = long / 2;
  const wide = (v: number): number => 0.62 * Math.sin(Math.PI * (0.08 + 0.84 * v)) ** 0.7 + 0.05;
  const lift = (v: number): number => 0.34 * Math.abs(2 * v - 1) ** 2.6;
  for (const s of [1, -1]) {
    b.sheet(5, 16, 1, long, (u, v) => {
      const a = u * 1.35;
      return V(s * wide(v) * Math.sin(a) * 1.02, lift(v) + 0.62 * (1 - Math.cos(a)) * 0.9, (v - 0.5) * long);
    }, WOOD);
    b.tube(Array.from({ length: 13 }, (_, i) => {
      const v = i / 12;
      return { c: V(s * wide(v), lift(v) + 0.46, (v - 0.5) * long), rx: 0.045, rz: 0.035 };
    }), DARK_WOOD, { sides: 6 });
  }
  for (const v of [0.28, 0.52, 0.76]) b.box(V(0, 0.36 + lift(v), (v - 0.5) * long), V(wide(v) * 0.95, 0.025, 0.12), WOOD);
  b.tube([{ c: V(0, 0.36, half * 0.96), rx: 0.06, rz: 0.06 }, { c: V(0, 1.0, half * 1.1), rx: 0.035, rz: 0.035 }], DARK_WOOD, { sides: 6, capEnd: true });
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: 0.6, hz: half * 0.92, y0: y - 0.4, y1: y + 0.62, ledge: true, thin: true });
}

/** Poles with fish and nets hung between them. */
export function rack(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, long: number, rng: Rng): void {
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  for (const s of [1, -1]) for (const d of [0.32, -0.32]) b.tube([{ c: V(s * long * 0.5, -0.1, d), rx: 0.035, rz: 0.035 }, { c: V(s * long * 0.5, 1.75, -d * 0.12), rx: 0.03, rz: 0.03 }], DARK_WOOD, { sides: 6, capEnd: true });
  for (const h of [1.62, 1.12]) b.tube([{ c: V(-long * 0.56, h, 0), rx: 0.026, rz: 0.026 }, { c: V(long * 0.56, h, 0), rx: 0.026, rz: 0.026 }], WOOD, { sides: 6, side: V(0, 1, 0) });
  for (let i = 0; i < long * 5; i++) {
    const at = -long * 0.46 + (i / (long * 5 - 1)) * long * 0.92;
    const h = i % 2 ? 1.6 : 1.1;
    const l = rng.range(0.24, 0.38);
    b.tube([{ c: V(at, h, 0), rx: 0.012, rz: 0.012 }, { c: V(at, h - l * 0.45, 0.01), rx: 0.022, rz: 0.05 }, { c: V(at, h - l * 0.85, 0), rx: 0.01, rz: 0.016 }, { c: V(at, h - l, 0), rx: 0.006, rz: 0.05 }], { color: 0x9aa2a8, mat: Mat.steel, gloss: 0.35 }, { sides: 6 });
  }
  b.place(null);
  solids.add({ kind: 'box', x, z, turn, hx: long * 0.55, hz: 0.22, y0: y, y1: y + 1.7, thin: true });
}

/** Stone lantern beside a path. */
export function lantern(b: MeshBuilder, solids: Solids, x: number, y: number, z: number): void {
  const lit: Paint = { color: 0xffc060, mat: Mat.fire, gloss: 0 };
  b.tube([[0, 0.3], [0.12, 0.28], [0.16, 0.13], [0.85, 0.11], [0.92, 0.26], [1.02, 0.27]].map(([h, r]) => ({ c: V(x, y + h!, z), rx: r!, rz: r! })), STONE, { sides: 8, capEnd: true });
  b.box(V(x, y + 1.19, z), V(0.13, 0.15, 0.13), lit);
  for (const s of [1, -1]) for (const t of [1, -1]) b.box(V(x + s * 0.16, y + 1.19, z + t * 0.16), V(0.045, 0.17, 0.045), STONE);
  b.tube([[1.34, 0.4], [1.42, 0.34], [1.6, 0.1], [1.72, 0.07], [1.78, 0.01]].map(([h, r]) => ({ c: V(x, y + h!, z), rx: r!, rz: r! })), STONE, { sides: 6, capStart: true, capEnd: true });
  solids.add({ kind: 'round', x, z, r: 0.3, y0: y, y1: y + 1.7, thin: true });
}

/** Two posts and two beams: the way in to somewhere that matters. */
export function gate(b: MeshBuilder, solids: Solids, x: number, y: number, z: number, turn: number, half: number, h: number, color = 0x9a2f22): void {
  const paint: Paint = { color, mat: Mat.wood };
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  for (const s of [1, -1]) b.tube([{ c: V(s * half * 1.06, -0.3, 0), rx: 0.19, rz: 0.19 }, { c: V(s * half * 0.94, h, 0), rx: 0.15, rz: 0.15 }], paint, { sides: 12 });
  b.box(V(0, h * 0.8, 0), V(half * 1.12, 0.11, 0.09), paint);
  for (const s of [1, -1]) b.box(V(s * half * 0.66, h + 0.1, 0), V(half * 0.72, 0.13, 0.15), paint, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.07 * s));
  b.box(V(0, h + 0.27, 0), V(half * 1.36, 0.06, 0.2), DARK_WOOD);
  b.place(null);
  for (const s of [1, -1]) solids.add({ kind: 'round', x: x + Math.cos(turn) * s * half, z: z - Math.sin(turn) * s * half, r: 0.2, y0: y, y1: y + h, thin: true });
}
