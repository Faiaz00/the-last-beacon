import * as THREE from 'three';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import { at, limb, mix, plate, trunk, V, type Lace } from './bodies';
import type { MeshBuilder, Paint, Ring, Skin } from './builder';
import { Bone, REST } from './skeleton';

/**
 * Single pieces of armour and gear that go on over a body. One letter covers about two centimetres of a man seen from
 * the follow camera, so nothing here is finer than that unless it glints.
 */
const UP = new THREE.Vector3(0, 1, 0);
const armOf = (s: number): [number, number] => (s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR]);
const legOf = (s: number): [number, number] => (s > 0 ? [Bone.thighL, Bone.shinL] : [Bone.thighR, Bone.shinR]);
const armAt = (s: number): THREE.Vector3[] => [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)];
const legAt = (s: number): THREE.Vector3[] => [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)];

type Row = [y: number, rx: number, rz: number];

/** Cords that run down the chest armour. Turns: 0 left, 0.25 front, 0.5 right, 0.75 back. */
export function cords(b: MeshBuilder, rows: Row[], turns: number[], paint: Paint, wide = 0.018, square = 2.6): void {
  for (const t of turns) {
    b.tube(rows.map(([y, rx, rz]) => ({ c: V(0, y, 0), rx: rx + 0.006, rz: rz + 0.006, square, dir: UP, skin: trunk(y) })), paint, { sides: 1, arc: [t - wide / 2, t + wide / 2] });
  }
}

/** A band all the way round the trunk. */
export function band(b: MeshBuilder, y: number, rx: number, rz: number, tall: number, paint: Paint, square = 2.6): void {
  b.tube([-1, 1].map((s) => ({ c: V(0, y + (s * tall) / 2, 0), rx, rz, square, dir: UP, skin: trunk(y) })), paint, { sides: 24 });
}

/** Ties around arms or legs. 1 is the elbow or knee, 2 the wrist or ankle. */
export function ties(b: MeshBuilder, where: 'arm' | 'leg', rings: [t: number, r: number][], paint: Paint, wide = 0.07, sides = [1, -1]): void {
  for (const s of sides) for (const [t, r] of rings) {
    limb(b, where === 'arm' ? armAt(s) : legAt(s), where === 'arm' ? armOf(s) : legOf(s), [[t - wide / 2, r], [t + wide / 2, r]], paint, { sides: 10 });
  }
}

/** Round plates on the elbows. */
export function elbows(b: MeshBuilder, paint: Paint, r = 0.05, sides = [1, -1]): void {
  for (const s of sides) {
    b.bind(...armOf(s));
    b.blob(at(REST.elbow, s).add(V(0.036 * s, 0.004, -0.032)), V(r * 0.8, r, r * 0.8), paint, 7);
  }
}

/** Domed knee plates with a rim. */
export function knees(b: MeshBuilder, paint: Paint, rim: Paint, wide = 1): void {
  for (const s of [1, -1]) {
    const [, shin] = legOf(s);
    b.bind(shin);
    const c = at(REST.knee, s).add(V(0.004 * s, 0.012, 0.062 * wide));
    b.blob(c, V(0.062 * wide, 0.07, 0.036), rim, 8);
    b.blob(c.clone().add(V(0, 0.003, 0.012)), V(0.046 * wide, 0.052, 0.036), paint, 8);
  }
}

/** Shin plates, tied on above and below. */
export function shins(b: MeshBuilder, paint: Paint, lace: Lace, tie: Paint, wide = 1): void {
  for (const s of [1, -1]) {
    plate(b, V(0.108 * s, 0.435, 0.066 * wide), V(0, 0, 1), 0.125 * wide, 0.3, -0.022, paint, { bones: [legOf(s)[1]] }, 0.26, lace);
  }
  ties(b, 'leg', [[1.3, 0.088 * wide], [1.72, 0.072 * wide]], tie, 0.05);
}

/** Plates that hang before the thighs, over wide trousers. */
export function thighs(b: MeshBuilder, paint: Paint, lace: Lace, z = 0.158): void {
  for (const s of [1, -1]) plate(b, V(0.108 * s, 0.86, z), V(0.12 * s, 0, 1).normalize(), 0.2, 0.34, 0.052, paint, mix(Bone.hips, legOf(s)[0], 0.78), 0.12, lace);
}

/** A guard for the throat, hung from the neck. */
export function throat(b: MeshBuilder, paint: Paint, edge: Paint): void {
  b.bind(Bone.chest);
  const r = (y: number, rx: number, rz: number): Ring => ({ c: V(0, y, 0), rx, rz, dir: UP });
  b.tube([r(1.36, 0.17, 0.175), r(1.43, 0.13, 0.15), r(1.5, 0.092, 0.105)], paint, { sides: 12, arc: [0.06, 0.44] });
  b.tube([r(1.335, 0.176, 0.18), r(1.365, 0.174, 0.18)], edge, { sides: 12, arc: [0.06, 0.44] });
}

/** A buckle with a raised frame, on the front of a belt. */
export function buckle(b: MeshBuilder, y: number, z: number, size: number, frame: Paint, core: Paint): void {
  b.bind(Bone.hips);
  b.box(V(0, y, z), V(size * 1.25, size, 0.012), frame);
  b.box(V(0, y, z + 0.01), V(size * 0.7, size * 0.52, 0.01), core);
}

/** Metal plaques all around a belt. */
export function plaques(b: MeshBuilder, y: number, rx: number, rz: number, n: number, size: number, paint: Paint): void {
  b.bind(Bone.hips);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    b.box(V(Math.sin(a) * rx, y, Math.cos(a) * rz), V(size, size * 1.1, 0.008), paint, new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(Math.sin(a) / rx, Math.cos(a) / rz)));
  }
}

/** A bag on the belt: body, flap and a button. */
export function pouch(b: MeshBuilder, turn: number, size: number, paint: Paint, flap: Paint, button: Paint, y = 0.93, reach = 0.215): void {
  b.bind(Bone.hips);
  const a = turn * TAU;
  const out = V(Math.sin(a), 0, Math.cos(a));
  const q = new THREE.Quaternion().setFromAxisAngle(UP, a);
  const c = V(out.x * reach, y, out.z * reach * 0.86);
  b.box(c, V(size, size * 0.95, size * 0.5), paint, q, 0.88);
  b.box(c.clone().add(V(0, size * 0.5, 0)).addScaledVector(out, size * 0.12), V(size * 1.08, size * 0.5, size * 0.5), flap, q);
  b.blob(c.clone().add(V(0, size * 0.12, 0)).addScaledVector(out, size * 0.66), V(0.013, 0.013, 0.01), button, 5);
}

/** Two loops and two ends. */
export function knot(b: MeshBuilder, p: THREE.Vector3, skin: Skin, paint: Paint, size = 0.05): void {
  b.bind(...skin.bones);
  const w = size * 0.24;
  const o = (x: number, y: number, z = 0): THREE.Vector3 => p.clone().add(V(x * size, y * size, z * size));
  for (const s of [1, -1]) {
    b.tube([{ c: o(0, 0), rx: w, rz: w }, { c: o(0.75 * s, 0.6, 0.2), rx: w, rz: w }, { c: o(1.15 * s, 0.1, 0.25), rx: w, rz: w }, { c: o(0.6 * s, -0.25, 0.15), rx: w, rz: w }, { c: o(0, 0), rx: w, rz: w }], paint, { sides: 5 });
    b.tube([{ c: o(0, 0), rx: w, rz: w }, { c: o(0.4 * s, -1.0, 0.2), rx: w, rz: w }, { c: o(0.5 * s, -1.9, 0.1), rx: w * 1.3, rz: w * 0.8 }], paint, { sides: 5, capEnd: true });
  }
  b.blob(o(0, 0, 0.15), V(w * 1.6, w * 1.5, w * 1.4), paint, 5);
}

/** Round heads of rivets. */
export function studs(b: MeshBuilder, bones: Skin['bones'], points: THREE.Vector3[], paint: Paint, r = 0.011): void {
  b.bind(...bones);
  for (const p of points) b.blob(p, V(r, r, r), paint, 4);
}

/** Things on a string around the neck. */
export function necklace(b: MeshBuilder, n: number, bead: Paint, r: number, low = 1.33, fang = false, deep = 0): void {
  b.bind(Bone.chest);
  const on = (i: number): THREE.Vector3 => {
    const t = i / (n - 1) * 2 - 1;
    const k = 1 - t * t;
    return V(0.115 * t * (1 + 0.35 * k), 1.475 - (1.475 - low) * k, 0.055 + (0.125 + deep) * Math.sqrt(k));
  };
  for (let i = 0; i < n; i++) {
    const p = on(i);
    if (fang) b.tube([{ c: p, rx: r, rz: r }, { c: p.clone().add(V(0, -r * 4, 0.006)), rx: r * 0.2, rz: r * 0.2 }], bead, { sides: 5, capStart: true });
    else b.blob(p, V(r, r, r), bead, 5);
  }
  if (fang) b.tube(Array.from({ length: n * 2 - 1 }, (_, i) => ({ c: on(i / 2), rx: 0.0045, rz: 0.0045 })), { color: 0x3a2616, mat: bead.mat }, { sides: 5 });
}

/** Links along a line, every other one turned. */
export function chain(b: MeshBuilder, bone: Skin['bones'], points: THREE.Vector3[], n: number, paint: Paint, r = 0.02): void {
  b.bind(...bone);
  const curve = new THREE.CatmullRomCurve3(points);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + 0.5) / n);
    const d = curve.getTangentAt((i + 0.5) / n);
    const q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), i % 2 ? Math.PI / 2 : 0));
    b.box(p, V(r, r * 0.62, r * 0.28), paint, q);
  }
}

/** A blanket rolled up and tied across the small of the back. */
export function bedroll(b: MeshBuilder, paint: Paint, tie: Paint, y = 1.2, r = 0.062, half = 0.2): void {
  b.bind(Bone.chest);
  const z = -0.165 - r;
  b.tube([-1, -0.96, 0, 0.96, 1].map((k) => ({ c: V(k * half, y, z), rx: r * (Math.abs(k) === 1 ? 0.86 : 1), rz: r * (Math.abs(k) === 1 ? 0.86 : 1) })), paint, { sides: 12, side: UP, capStart: true, capEnd: true });
  for (const s of [1, -1]) b.tube([{ c: V(s * half * 0.55 - 0.012, y, z), rx: r * 1.07, rz: r * 1.07 }, { c: V(s * half * 0.55 + 0.012, y, z), rx: r * 1.07, rz: r * 1.07 }], tie, { sides: 10, side: UP });
}

/** A coil of rope or fuse on the hip. */
export function coil(b: MeshBuilder, turn: number, paint: Paint, r = 0.07, y = 0.9): void {
  b.bind(Bone.hips);
  const a = turn * TAU;
  const out = V(Math.sin(a), 0, Math.cos(a));
  const side = V(out.z, 0, -out.x);
  for (const k of [0, 1]) {
    const c = V(out.x * 0.225, y - k * 0.012, out.z * 0.195).addScaledVector(out, k * 0.022);
    b.tube(Array.from({ length: 11 }, (_, i) => {
      const t = (i / 10) * TAU;
      return { c: c.clone().addScaledVector(side, Math.cos(t) * r * (1 - k * 0.12)).add(V(0, Math.sin(t) * r * 1.2 * (1 - k * 0.12), 0)), rx: 0.013, rz: 0.013 };
    }), paint, { sides: 5, side: out });
  }
}

/** A small gourd bottle hung from the belt. */
export function bottle(b: MeshBuilder, turn: number, paint: Paint, cord: Paint, y = 0.88): void {
  b.bind(Bone.hips);
  const a = turn * TAU;
  const c = V(Math.sin(a) * 0.235, y, Math.cos(a) * 0.205);
  b.tube([[-0.07, 0.012], [-0.055, 0.04], [-0.02, 0.05], [0.015, 0.024], [0.04, 0.032], [0.06, 0.016], [0.08, 0.012]].map(([dy, r]) => ({ c: c.clone().add(V(0, dy!, 0)), rx: r!, rz: r! })), paint, { sides: 10, capStart: true, capEnd: true });
  b.tube([0.004, 0.022].map((dy) => ({ c: c.clone().add(V(0, dy, 0)), rx: 0.03, rz: 0.03 })), cord, { sides: 8 });
}

/** A round mirror of metal on the chest, or on the back. */
export function mirror(b: MeshBuilder, y: number, z: number, r: number, rim: Paint, core: Paint): void {
  b.bind(Bone.chest);
  const f = Math.sign(z);
  const ringAt = (dz: number, k: number): Ring => ({ c: V(0, y, z + dz * f), rx: r * k, rz: r * k });
  b.tube([ringAt(-0.012, 1), ringAt(0.01, 1), ringAt(0.014, 0.78)], rim, { sides: 18 });
  b.tube([ringAt(0.012, 0.8), ringAt(0.02, 0.5), ringAt(0.026, 0.02)], core, { sides: 18 });
}

export const lacedWith = (cord: number, edge: number, n = 4, shine = 0.7): Lace => ({ cord: { color: cord, mat: Mat.cloth }, edge: { color: edge, mat: Mat.steel, gloss: shine }, n });
