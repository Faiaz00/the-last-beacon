import * as THREE from 'three';
import type { MeshBuilder, Paint } from '../actors/builder';
import { TAU } from '../core/math';
import { tileNoise } from '../core/noise';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { GrassLayer } from '../world/grass';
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

export function rock(b: MeshBuilder, x: number, y: number, z: number, r: number, rng: Rng, color = 0x7f8184, moss = 0.6): void {
  const a = rng.range(0, 9);
  const k = rng.range(3, 5);
  b.blob(V(x, y, z), V(r * rng.range(0.9, 1.25), r * rng.range(0.65, 0.95), r * rng.range(0.85, 1.15)), { color, mat: Mat.rock, variant: moss, gloss: 0.08 }, r > 0.9 ? 8 : 6, (n) => 1 + 0.17 * Math.sin(n.x * k + a) * Math.cos(n.z * k - a) + 0.09 * Math.sin(n.y * 7 + a), true);
}

const WOOD: Paint = { color: 0x8a6844, mat: Mat.wood };
const DARK_WOOD: Paint = { color: 0x5a4230, mat: Mat.wood };

/** A small house: posts, plank or paper walls and a heavy thatched roof. */
export function house(b: MeshBuilder, x: number, y: number, z: number, turn: number, w: number, d: number, lit: boolean): void {
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  b.box(V(0, 0.25, 0), V(w, 0.35, d), { color: 0x6f6a62, mat: Mat.rock });
  b.box(V(0, 1.5, 0), V(w * 0.92, 1.05, d * 0.9), lit ? { color: 0xd8b070, mat: Mat.wood } : WOOD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(V(sx * w * 0.93, 1.5, sz * d * 0.92), V(0.09, 1.15, 0.09), DARK_WOOD);
  const eave = 0.75;
  const ridge = 2.55 + d * 0.95;
  for (const s of [1, -1]) {
    b.sheet(6, 6, (w + eave) * 2, Math.hypot(d + eave, ridge - 2.35), (u, v) => {
      const kx = (u - 0.5) * 2 * (w + eave * (1 - v * 0.75));
      const kz = s * (d + eave) * (1 - v);
      return V(s * kx, 2.35 + (ridge - 2.35) * v ** 0.88, kz);
    }, { color: 0x8d7a55, mat: Mat.roof });
  }
  b.box(V(0, ridge + 0.04, 0), V(w * 0.55, 0.16, 0.24), DARK_WOOD);
  b.place(null);
}

/** Fence of uneven stakes between two points. */
export function fence(b: MeshBuilder, ax: number, az: number, bx: number, bz: number, height: (x: number, z: number) => number, rng: Rng): void {
  const n = Math.round(Math.hypot(bx - ax, bz - az) / 0.55);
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
export function beacon(b: MeshBuilder, x: number, y: number, z: number, rng: Rng): void {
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
