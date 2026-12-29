import * as THREE from 'three';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import { at, fallen, fist, foot, limb, plate, V, type Body, type Lace } from './bodies';
import type { MeshBuilder, Paint, Ring, Skin } from './builder';
import type { PoseName } from './poses';
import type { RibbonDef } from './ribbons';
import { Bone, REST } from './skeleton';

export { arms, bareLeg, bareTorso } from './flesh';

/** Clothes and weapons shared by everybody on the island. */
export const cloth = (color: number, variant = 0): Paint => ({ color, mat: Mat.cloth, variant });
export const fur = (color: number): Paint => ({ color, mat: Mat.hair });
export const leather = (color: number): Paint => ({ color, mat: Mat.wood, gloss: 0.12 });
export const lames = (color: number, gloss = 0.45, laced = 0): Paint => ({ color, mat: Mat.armour, gloss, variant: laced });
export const iron = (color: number, gloss = 0.6): Paint => ({ color, mat: Mat.steel, gloss });
export const skinOf = (color: number): Paint => ({ color, mat: Mat.skin, gloss: 0.06 });
export const wood: Paint = { color: 0x7a5636, mat: Mat.wood };
export const UP = V(0, 1, 0);

export const ring = (y: number, rx: number, rz: number, z = 0, more: Partial<Ring> = {}): Ring => ({ c: V(0, y, z), rx, rz, dir: UP.clone(), ...more });

export function sleeves(b: MeshBuilder, paint: Paint, o: { to?: number; wide?: number; cuff?: Paint; loose?: number } = {}): void {
  const to = o.to ?? 1.6;
  const w = o.wide ?? 1;
  for (const s of [1, -1]) {
    const pts = [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)];
    const bones: [number, number] = s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR];
    const rows: [number, number][] = [[-0.21, 0.032 * w], [-0.15, 0.056 * w], [-0.05, 0.072 * w], [0.12, 0.08 * w], [0.4, 0.079 * w]];
    if (to > 0.9) rows.push([0.9, 0.068 * w]);
    rows.push([to, (to > 0.9 ? 0.052 : 0.084) * w]);
    limb(b, pts, bones, rows, paint, { sides: 16, start: true, loose: (t) => t * (o.loose ?? 0.2) });
    // The seam runs from the neck over the shoulder into the sleeve.
    const over = (k: number): Skin => ({ bones: [Bone.chest, bones[0]], weights: [1 - k, k] });
    b.tube([{ c: V(0.055 * s, 1.488, -0.012), rx: 0.03, rz: 0.052, skin: over(0) }, { c: V(0.125 * s, 1.462, -0.006), rx: 0.034, rz: 0.066 * w, skin: over(0.12) }, { c: V(0.19 * s, 1.428, 0), rx: 0.038 * w, rz: 0.07 * w, skin: over(0.45) }, { c: V(0.235 * s, 1.385, 0), rx: 0.03 * w, rz: 0.06 * w, skin: over(0.8) }], paint, { sides: 12, side: V(0, 1, 0), capEnd: true });
    // A turned edge, and the dark inside.
    const edge = o.cuff ?? { ...paint, variant: 0 };
    const end = rows.at(-1)![1];
    limb(b, pts, bones, [[to - (o.cuff ? 0.12 : 0.05), end + 0.004 * w], [to + 0.012, end + 0.007 * w]], edge, { sides: 16, tint: () => (o.cuff ? 1 : 0.62) });
  }
}

export function bracers(b: MeshBuilder, paint: Paint): void {
  for (const s of [1, -1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR], [[1.3, 0.052], [1.7, 0.046], [2, 0.039]], paint, { sides: 11 });
}

export function hands(b: MeshBuilder, paint: Paint, size = 1): void {
  const before = b.placed;
  for (const s of [1, -1]) {
    const w = at(REST.wrist, s);
    b.place(before.clone().multiply(new THREE.Matrix4().makeTranslation(w.x, w.y, w.z)).multiply(new THREE.Matrix4().makeScale(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(-w.x, -w.y, -w.z)));
    fist(b, s, paint);
  }
  b.place(before);
}

export function legs(b: MeshBuilder, paint: Paint, shoe: Paint, o: { wide?: number; wrap?: Paint; boot?: boolean; flare?: number } = {}): void {
  const w = o.wide ?? 1;
  const f = o.flare ?? 0;
  for (const s of [1, -1]) {
    const bones: [number, number] = s > 0 ? [Bone.thighL, Bone.shinL] : [Bone.thighR, Bone.shinR];
    const leg = [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)];
    limb(b, leg, bones, [[-0.08, 0.098 * w], [0.2, 0.108 * w], [0.6, 0.1 * w], [1, (0.084 + 0.03 * f) * w], [1.35, (0.075 + 0.06 * f) * w], [1.6, (0.064 + 0.085 * f) * w]], paint, { sides: 14, loose: (t) => t * t * f });
    if (o.boot) {
      limb(b, leg, bones, [[1.12, 0.088], [1.25, 0.08, 0.086], [1.6, 0.066, 0.076], [1.95, 0.052, 0.062]], shoe, { sides: 13 });
      foot(b, s, { color: 0x2c211a, mat: Mat.wood }, shoe, true);
    } else {
      limb(b, leg, bones, [[1.3, 0.062, 0.066], [1.6, 0.056, 0.064], [1.98, 0.043, 0.05]], o.wrap ?? paint, { sides: 11 });
      foot(b, s, { color: 0xa58a52, mat: Mat.straw }, shoe, false);
    }
  }
}

/** Skirts of a coat or robe. `split` leaves it open at the front. */
export function skirt(b: MeshBuilder, paint: Paint, to: number, flare: number, o: { split?: number; trim?: Paint; from?: number; wide?: number } = {}): void {
  const from = o.from ?? 1.03;
  const w = o.wide ?? 1;
  const n = 6;
  const gap = o.split ?? 0;
  const skinAt = (y: number, side: number): Skin => {
    const k = Math.min(1, (from - y) / 0.75);
    if (!gap) return { bones: [Bone.hips, Bone.thighL, Bone.thighR], weights: [1 - 0.62 * k, 0.31 * k, 0.31 * k] };
    const leg = side > 0 ? Bone.thighL : Bone.thighR;
    const shin = side > 0 ? Bone.shinL : Bone.shinR;
    const low = Math.max(0, (0.55 - y) / 0.4) * 0.55;
    return { bones: [Bone.hips, leg, shin], weights: [1 - 0.72 * k, 0.72 * k * (1 - low), 0.72 * k * low] };
  };
  const rows = (side: number): Ring[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return ring(from + (to - from) * t, (0.178 + flare * 1.4 * t + 0.02 * Math.min(1, t * 4)) * w, (0.146 + flare * 0.95 * t) * w, 0, { skin: skinAt(from + (to - from) * t, side) });
  });
  const hang = (t: number, a: number): number => Math.sin(t * TAU * 9 + 0.9 * Math.sin(t * TAU * 2)) * 0.75 + 0.4 * a * Math.sin(t * TAU * 17 + 2);
  const fold = (t: number, a: number): number => 1 + (0.012 + 0.068 * a) * hang(t, a);
  const dim = (t: number, a: number): number => fallen(hang(t, a), 0.3 + 0.55 * a);
  // Angles are measured from the left side (+x) toward the front (+z), so the opening sits at a quarter turn.
  const halves: [number, [number, number]][] = gap ? [[1, [-0.25, 0.25 - gap]], [-1, [0.25 + gap, 0.75]]] : [[0, [0, 1]]];
  for (const [side, arc] of halves) {
    b.tube(rows(side), paint, { sides: gap ? 26 : 54, arc, shape: fold, tint: dim, sway: (t) => t * t * 1.1 });
    if (o.trim) {
      const last = rows(side).slice(-1)[0]!;
      const edge = [{ ...last, c: last.c.clone().add(V(0, 0.05, 0)), rx: last.rx + 0.004, rz: last.rz + 0.004 }, { ...last, rx: last.rx + 0.008, rz: last.rz + 0.008 }];
      b.tube(edge, o.trim, { sides: gap ? 26 : 54, arc, shape: (t) => fold(t, 1), tint: (t) => dim(t, 1), sway: () => 1.1 });
    }
  }
}

export function belt(b: MeshBuilder, paint: Paint, y = 1.0, tall = 0.07, w = 1): void {
  b.bind(Bone.hips);
  b.tube([ring(y - tall / 2, 0.187 * w, 0.154 * w), ring(y, 0.19 * w, 0.157 * w), ring(y + tall / 2, 0.186 * w, 0.153 * w)], paint, { sides: 22 });
}

export function shoulders(b: MeshBuilder, paint: Paint, w: number, h: number, flare: number, sides = [1, -1], lace?: Lace): void {
  for (const s of sides) plate(b, V(0.235 * s, 1.495, 0), V(s, 0.1, 0), w, h, flare, paint, { bones: [s > 0 ? Bone.armL : Bone.armR, Bone.chest], weights: [0.62, 0.38] }, 0.2, lace);
}

/** An apron from the belt to `to`, with a hem, that hangs in folds and is dragged along by the legs. */
export function apron(b: MeshBuilder, paint: Paint, hem: Paint, to: number, wide: number, z = 0.166): void {
  const tall = 1 - to;
  const hang = (u: number, v: number): number => (1 - v) ** 0.7 * (0.75 * Math.sin(u * TAU * 3.5 + 0.8) + 0.35 * Math.sin(u * TAU * 7 + 2.4 * v));
  const at = (u: number, v: number, lift: number): THREE.Vector3 => V((u - 0.5) * wide * (1 + 0.24 * (1 - v)), to + v * tall, z + 0.05 * (1 - v) + 0.013 * hang(u, v) + lift - 1.5 * ((u - 0.5) * wide) ** 2);
  // Between the legs it follows both, so the cloth stretches evenly.
  const skin = (u: number, v: number): Skin => {
    const k = 0.65 - 0.65 * v;
    return { bones: [Bone.hips, Bone.thighL, Bone.thighR], weights: [1 - k, k * u, k * (1 - u)] };
  };
  const sway = (_: number, v: number): number => (1 - v) ** 2;
  b.sheet(28, 9, wide * 1.1, tall, (u, v) => at(u, v, 0), paint, skin, sway, (u, v) => fallen(hang(u, v), 0.8));
  const low = 0.055 / tall;
  b.sheet(28, 1, wide * 1.2, 0.05, (u, v) => at(u, v * low, 0.005), hem, (u, v) => skin(u, v * low), (u, v) => sway(u, v * low), (u, v) => fallen(hang(u, v * low), 0.8));
}

/** Hair combed back from the forehead in strands, with an optional fringe line lower on it. */
export function hairCap(b: MeshBuilder, color: number, size = 1, low = 0.3): void {
  b.bind(Bone.head);
  const c = V(0, 1.688, -0.014);
  const R = V(0.09, 0.096, 0.102).multiplyScalar(size);
  const rows = [-0.93, -0.72, -0.48, -0.24, 0, 0.22, 0.42, 0.6, 0.76, 0.89, 0.97, 0.997];
  const yAt = (a: number): number => rows[Math.round(a * (rows.length - 1))]!;
  const comb = (u: number, a: number): number => Math.sin(u * TAU * 21 + 2.2 * a) * (0.7 + 0.3 * Math.sin(u * TAU * 5));
  b.tube(rows.map((y) => ({ c: V(c.x, c.y + y * R.y, c.z), rx: Math.sqrt(1 - y * y) * R.x, rz: Math.sqrt(1 - y * y) * R.z, dir: UP.clone() })), { color, mat: Mat.hair, gloss: 0.3 }, {
    sides: 63, capEnd: true,
    shape: (u, a) => {
      const y = yAt(a);
      const k = Math.sqrt(1 - y * y);
      const [x, z] = [Math.abs(Math.cos(u * TAU)) * k, Math.sin(u * TAU) * k];
      return (z > 0.32 && y < low + 0.25 * x ? 0.8 : 1) * (1 + 0.022 * comb(u, a));
    },
    tint: (u, a) => 0.98 + 0.42 * comb(u, a),
  });
}

export function strap(b: MeshBuilder, side: number, paint: Paint, r = 0.02, deep = 0): void {
  b.bind(Bone.chest);
  const p = (x: number, y: number, z: number): Ring => ({ c: V(x * side, y, z + (Math.abs(z) > 0.1 ? Math.sign(z) * deep : 0)), rx: r, rz: 0.009 });
  b.tube([p(0.1, 1.5, -0.08), p(0.115, 1.5, 0.02), p(0.05, 1.38, 0.168), p(-0.09, 1.18, 0.168), p(-0.17, 1.1, 0.06), p(-0.13, 1.14, -0.13), p(0.02, 1.36, -0.168), p(0.1, 1.5, -0.08)], paint, { sides: 6, side: V(0, 0, 1) });
}

/** Straight shaft along the weapon, with a leaf-shaped point. */
export function spear(b: MeshBuilder, down: number, up: number, tassel: number, tip = 0.3): void {
  b.bind(Bone.weapon);
  b.tube([{ c: V(0, -down, 0), rx: 0.013, rz: 0.013 }, { c: V(0, 0, 0), rx: 0.016, rz: 0.016 }, { c: V(0, up, 0), rx: 0.013, rz: 0.013 }], { color: 0x5b3c26, mat: Mat.wood }, { sides: 8, capStart: true });
  b.tube([{ c: V(0, up - 0.02, 0), rx: 0.02, rz: 0.02 }, { c: V(0, up + 0.05, 0), rx: 0.013, rz: 0.018 }, { c: V(0, up + 0.05 + tip * 0.3, 0), rx: 0.009, rz: 0.04 }, { c: V(0, up + 0.05 + tip, 0), rx: 0.002, rz: 0.003 }], { color: 0xd6dde6, mat: Mat.steel, gloss: 0.9 }, { sides: 8, side: V(1, 0, 0), capEnd: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    b.tube([{ c: V(Math.cos(a) * 0.014, up - 0.03, Math.sin(a) * 0.014), rx: 0.012, rz: 0.012 }, { c: V(Math.cos(a) * 0.055, up - 0.13, Math.sin(a) * 0.055), rx: 0.014, rz: 0.014 }, { c: V(Math.cos(a) * 0.045, up - 0.24, Math.sin(a) * 0.045), rx: 0.002, rz: 0.002 }], fur(tassel), { sides: 5 });
  }
}

export function pointedHelmet(b: MeshBuilder, metal: Paint, edge: Paint, spike: number): void {
  b.bind(Bone.head);
  b.tube([ring(1.688, 0.104, 0.119, -0.004), ring(1.735, 0.103, 0.117, -0.004), ring(1.79, 0.083, 0.094, -0.004), ring(1.835, 0.045, 0.05, -0.004), ring(1.862, 0.018, 0.018, -0.004), ring(1.862 + spike, 0.005, 0.005, -0.004)], metal, { sides: 18, capEnd: true });
  b.tube([ring(1.68, 0.108, 0.123, -0.004), ring(1.71, 0.111, 0.126, -0.004)], edge, { sides: 20 });
}

/** Curtain of mail or cloth hanging from a helmet, open at the face. */
export function neckGuard(b: MeshBuilder, paint: Paint, long: number, flare: number): void {
  b.bind(Bone.head);
  b.tube([ring(1.69, 0.106, 0.12, -0.006), ring(1.69 - long * 0.5, 0.115 + flare * 0.5, 0.128 + flare * 0.5, -0.012), ring(1.69 - long, 0.12 + flare, 0.134 + flare, -0.018)], paint, { sides: 22, arc: [0.36, 1.14] });
}

export const quiet = (b: MeshBuilder, ribbons: RibbonDef[], idle: PoseName, walk: 'hilt' | 'free' | 'keep', scale: number, wide = 1): Body => ({ geometry: b.build(), ribbons, manner: { idle, walk, scale, wide } });
export const tail = (bone: number, p: THREE.Vector3, out: THREE.Vector3, length: number, width: number, color: number, light = 0.7, mat: Paint['mat'] = Mat.cloth): RibbonDef => ({ bone, at: p, out, length, width, taper: 0.7, segments: Math.max(4, Math.round(length * 14)), color, mat, light });
