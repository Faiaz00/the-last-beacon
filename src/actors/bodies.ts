import * as THREE from 'three';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import type { Manner } from './animator';
import { MeshBuilder, type Paint, type Ring, type Skin } from './builder';
import type { RibbonDef } from './ribbons';
import { Bone, REST } from './skeleton';

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
export const mix = (a: number, b: number, t: number): Skin => ({ bones: [a, b], weights: [1 - t, t] });
export const at = (v: THREE.Vector3, s: number): THREE.Vector3 => V(v.x * s, v.y, v.z);

export interface Body {
  geometry: THREE.BufferGeometry;
  ribbons: RibbonDef[];
  manner: Manner;
}

const SKIN: Paint = { color: 0xc58d63, mat: Mat.skin, gloss: 0.06 };

/** Weights for the trunk by height. */
export function trunk(y: number): Skin {
  if (y < 1.02) return { bones: [Bone.hips] };
  if (y < 1.17) return mix(Bone.hips, Bone.spine, (y - 1.02) / 0.15);
  if (y < 1.3) return mix(Bone.spine, Bone.chest, (y - 1.17) / 0.13);
  return { bones: [Bone.chest] };
}

export function torso(b: MeshBuilder, rows: [y: number, rx: number, rz: number, z?: number][], paint: Paint, sides = 26, square = 2.5, shape?: (turn: number, t: number) => number): void {
  b.tube(rows.map(([y, rx, rz, z]) => ({ c: V(0, y, z ?? 0), rx, rz, square, skin: trunk(y), dir: V(0, 1, 0) })), paint, { sides, ...(shape ? { shape } : {}), capEnd: true });
}

export function face(b: MeshBuilder, skin: Paint, o: { beard?: number; brow?: number; soft?: boolean; lips?: number } = {}): void {
  b.bind(Bone.head);
  const c = V(0, 1.655, 0.012);
  // Skull narrows into the jaw, with a flat plane for the face and hollows at the eyes.
  b.blob(c, V(0.079, 0.114, 0.094), skin, 18, (n) => {
    const jaw = n.y < -0.1 ? 1 - (o.soft ? 0.31 : 0.24) * Math.min(1, (-n.y - 0.1) / 0.8) * (0.6 + 0.4 * Math.abs(n.x)) : 1;
    const front = n.z > 0.55 ? 1 - 0.07 * (n.z - 0.55) : 1;
    const eyes = Math.exp(-((n.y - 0.1) ** 2) * 90 - (Math.abs(n.x) - 0.38) ** 2 * 26) * (n.z > 0 ? 0.055 : 0);
    const cheek = Math.exp(-((n.y + 0.14) ** 2) * 40 - (Math.abs(n.x) - 0.5) ** 2 * 30) * (n.z > 0 ? 0.035 : 0);
    return jaw * front - eyes + cheek;
  });
  // Nose, brows, eyes, mouth and ears.
  b.tube(
    [
      { c: V(0, 1.682, 0.101), rx: 0.008, rz: 0.008 },
      { c: V(0, 1.655, 0.114), rx: 0.011, rz: 0.012 },
      { c: V(0, 1.634, 0.118), rx: 0.016, rz: 0.014 },
      { c: V(0, 1.626, 0.106), rx: 0.012, rz: 0.008 },
    ],
    skin,
    { sides: 7, capStart: true, capEnd: true },
  );
  const dark: Paint = { color: o.brow ?? 0x16110f, mat: Mat.hair };
  for (const s of [1, -1]) {
    b.tube([{ c: V(0.012 * s, 1.687, 0.105), rx: 0.006, rz: 0.006 }, { c: V(0.034 * s, 1.696, 0.099), rx: o.soft ? 0.0038 : 0.0062, rz: o.soft ? 0.005 : 0.007 }, { c: V(0.056 * s, 1.69, 0.082), rx: 0.002, rz: 0.004 }], dark, { sides: 5, side: V(0, 1, 0) });
    b.blob(V(0.032 * s, 1.672, 0.09), V(0.0145, 0.006, 0.009), { color: 0xb9a48e, mat: Mat.skin, gloss: 0.15 }, 6);
    b.blob(V(0.031 * s, 1.672, 0.097), V(0.0078, 0.0066, 0.005), { color: 0x120c0a, mat: Mat.skin, gloss: 0.4 }, 5);
    // Upper lid and the shadow beside the nose.
    b.tube([{ c: V(0.016 * s, 1.676, 0.099), rx: 0.0022, rz: 0.004 }, { c: V(0.033 * s, 1.6805, 0.099), rx: 0.0028, rz: 0.005 }, { c: V(0.051 * s, 1.674, 0.088), rx: 0.002, rz: 0.004 }], { color: 0x2a1a14, mat: Mat.skin }, { sides: 5, side: V(0, 1, 0) });
    b.tube([{ c: V(0.02 * s, 1.632, 0.104), rx: 0.0018, rz: 0.002 }, { c: V(0.034 * s, 1.606, 0.092), rx: 0.0022, rz: 0.002 }], { color: 0x8a5439, mat: Mat.skin }, { sides: 4 });
    b.blob(V(0.08 * s, 1.655, 0.0), V(0.011, 0.027, 0.016), skin, 6);
  }
  b.box(V(0, 1.602, 0.102), V(0.023, 0.0024, 0.006), { color: 0x5a2c22, mat: Mat.skin });
  b.box(V(0, 1.594, 0.101), V(0.016, 0.0042, 0.005), { color: o.lips ?? 0xa5644c, mat: Mat.skin });
  b.tube([{ c: V(0, 1.44, -0.012), rx: 0.075, rz: 0.066, skin: { bones: [Bone.chest] } }, { c: V(0, 1.5, -0.006), rx: 0.056, rz: 0.058, skin: { bones: [Bone.neck] } }, { c: V(0, 1.585, 0), rx: 0.054, rz: 0.058, skin: { bones: [Bone.head] } }], skin, { sides: 12 });
  if (o.beard) {
    b.bind(Bone.head);
    b.tube([{ c: V(0, 1.575, 0.075), rx: 0.034, rz: 0.03 }, { c: V(0, 1.54, 0.085), rx: 0.022, rz: 0.02 }, { c: V(0, 1.5, 0.082), rx: 0.004, rz: 0.004 }], { color: o.beard, mat: Mat.hair }, { sides: 8, capStart: true });
    for (const s of [1, -1]) b.tube([{ c: V(0.006 * s, 1.614, 0.112), rx: 0.004, rz: 0.004 }, { c: V(0.034 * s, 1.6, 0.1), rx: 0.004, rz: 0.004 }, { c: V(0.046 * s, 1.565, 0.09), rx: 0.001, rz: 0.001 }], { color: o.beard, mat: Mat.hair }, { sides: 5 });
  }
}

export function fist(b: MeshBuilder, s: number, paint: Paint): void {
  b.bind(s > 0 ? Bone.handL : Bone.handR);
  const w = at(REST.wrist, s);
  const down = at(REST.wrist, s).sub(at(REST.elbow, s)).normalize();
  const palm = w.clone().addScaledVector(down, 0.05);
  const inward = V(-s, 0, 0);
  b.tube([{ c: w.clone().addScaledVector(down, -0.02), rx: 0.024, rz: 0.03 }, { c: w.clone().addScaledVector(down, 0.03), rx: 0.022, rz: 0.042 }, { c: palm.clone().addScaledVector(down, 0.035), rx: 0.02, rz: 0.042 }], paint, { sides: 8, capEnd: true, side: V(1, 0, 0) });
  for (let i = 0; i < 4; i++) {
    const z = 0.031 - i * 0.021;
    const knuckle = palm.clone().addScaledVector(down, 0.034).add(V(0, 0, z));
    b.tube(
      [
        { c: knuckle, rx: 0.0105, rz: 0.0105 },
        { c: knuckle.clone().addScaledVector(down, 0.022).addScaledVector(inward, 0.02), rx: 0.0105, rz: 0.0105 },
        { c: knuckle.clone().addScaledVector(down, 0.004).addScaledVector(inward, 0.044), rx: 0.0095, rz: 0.0095 },
        { c: knuckle.clone().addScaledVector(down, -0.022).addScaledVector(inward, 0.036), rx: 0.008, rz: 0.008 },
      ],
      paint,
      { sides: 5, side: V(0, 0, 1), capEnd: true },
    );
  }
  const thumb = palm.clone().add(V(0, 0, 0.04));
  b.tube([{ c: thumb, rx: 0.012, rz: 0.012 }, { c: thumb.clone().addScaledVector(inward, 0.03).addScaledVector(down, 0.014).add(V(0, 0, 0.008)), rx: 0.0105, rz: 0.0105 }, { c: thumb.clone().addScaledVector(inward, 0.046).addScaledVector(down, 0.032), rx: 0.008, rz: 0.008 }], paint, { sides: 5, capEnd: true });
}

export function limb(b: MeshBuilder, points: THREE.Vector3[], bones: [number, number], rows: [t: number, rx: number, rz?: number][], paint: Paint, o: { sides?: number; shape?: (turn: number, t: number) => number; loose?: (t: number) => number; dy?: number } = {}): void {
  // t runs 0 to 1 on the first bone and 1 to 2 on the second.
  const p = (t: number): THREE.Vector3 => (t <= 1 ? points[0]!.clone().lerp(points[1]!, t) : points[1]!.clone().lerp(points[2]!, t - 1));
  const rings: Ring[] = rows.map(([t, rx, rz]) => ({ c: p(t), rx, rz: rz ?? rx, skin: mix(bones[0], bones[1], THREE.MathUtils.smoothstep(t, 0.78, 1.22)) }));
  b.tube(rings, paint, { sides: o.sides ?? 14, side: V(1, 0, 0), ...(o.shape ? { shape: o.shape } : {}), ...(o.loose ? { sway: o.loose } : {}) });
}

/** Curved blade standing along +y from its grip, edge toward +z. Belongs to the weapon bone. */
export function blade(b: MeshBuilder, o: { length: number; width: number; curve: number; grip: number; guard: number; wrap: number; metal: number; flare?: number; bone?: number }): void {
  b.bind(o.bone ?? Bone.weapon);
  const start = 0.1;
  const mid = (v: number): THREE.Vector3 => V(0, start + v * o.length, -o.curve * v * v);
  const wide = (v: number): number => {
    const tip = v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1;
    return o.width * (1 - 0.22 * v + (o.flare ?? 0) * Math.exp(-((v - 0.78) ** 2) * 40)) * tip;
  };
  const steel: Paint = { color: o.metal, mat: Mat.steel, gloss: 1, variant: 1 };
  for (const s of [1, -1]) {
    // u runs from the back of the blade to its edge.
    // The far side runs from tip to grip, so both sides face outward.
    b.sheet(3, 22, 1, o.length, (u, along) => {
      const v = s > 0 ? along : 1 - along;
      const m = mid(v);
      const w = wide(v);
      const thick = 0.0055 * (u < 0.35 ? 1 : 1 - (u - 0.35) / 0.65) * (v > 0.96 ? 0.4 : 1);
      return m.add(V(s * thick, 0, (u - 0.5) * w));
    }, steel);
  }
  // Collar, guard, wrapped grip, pommel.
  const gold: Paint = { color: 0xb08a3c, mat: Mat.steel, gloss: 0.7 };
  b.tube([{ c: V(0, start - 0.004, 0), rx: o.guard, rz: o.guard * 1.12 }, { c: V(0, start + 0.004, 0), rx: o.guard, rz: o.guard * 1.12 }], { color: 0x3a332b, mat: Mat.steel, gloss: 0.5 }, { sides: 14, capStart: true, capEnd: true });
  b.tube([{ c: V(0, start, 0), rx: 0.009, rz: 0.018 }, { c: V(0, start + 0.03, 0), rx: 0.008, rz: 0.018 }], gold, { sides: 8 });
  b.tube([{ c: V(0, start, 0), rx: 0.014, rz: 0.019 }, { c: V(0, start - o.grip * 0.5, 0.003), rx: 0.0125, rz: 0.017 }, { c: V(0, start - o.grip, 0.008), rx: 0.0145, rz: 0.019 }], { color: o.wrap, mat: Mat.cloth }, { sides: 9, capEnd: true });
  b.tube([{ c: V(0, start - o.grip, 0.008), rx: 0.0165, rz: 0.021 }, { c: V(0, start - o.grip - 0.018, 0.01), rx: 0.015, rz: 0.019 }], gold, { sides: 9, capEnd: true });
}

export function sheath(b: MeshBuilder, length: number, curve: number, width: number, paint: Paint, band: number): void {
  b.bind(Bone.sheath);
  const rings: Ring[] = [];
  for (let i = 0; i <= 10; i++) {
    const v = i / 10;
    rings.push({ c: V(0, 0.1 + v * length, -curve * v * v), rx: width * 0.42 * (1 - 0.15 * v), rz: width * 0.72 * (1 - 0.2 * v) });
  }
  b.tube(rings, paint, { sides: 9, capStart: true, capEnd: true });
  for (const v of [0.02, 0.18, 0.4, 0.97]) {
    const c = V(0, 0.1 + v * length, -curve * v * v);
    b.tube([{ c: c.clone().add(V(0, -0.012, 0)), rx: width * 0.5, rz: width * 0.8 }, { c: c.clone().add(V(0, 0.012, 0)), rx: width * 0.5, rz: width * 0.8 }], { color: band, mat: Mat.steel, gloss: 0.6 }, { sides: 9 });
  }
}

export function foot(b: MeshBuilder, s: number, sole: Paint, top: Paint, boot: boolean): void {
  b.bind(s > 0 ? Bone.footL : Bone.footR);
  const a = at(REST.ankle, s);
  b.tube(
    [
      { c: V(a.x, 0.04, -0.075), rx: 0.034, rz: 0.03 },
      { c: V(a.x, 0.055, -0.02), rx: 0.042, rz: 0.05 },
      { c: V(a.x, 0.045, 0.06), rx: 0.046, rz: 0.038 },
      { c: V(a.x + 0.004 * s, 0.034, 0.135), rx: 0.044, rz: 0.024 },
      { c: V(a.x + 0.004 * s, boot ? 0.05 : 0.03, 0.18), rx: boot ? 0.02 : 0.03, rz: 0.014 },
    ],
    top,
    { sides: 9, side: V(1, 0, 0), capStart: true, capEnd: true },
  );
  b.box(V(a.x + 0.002 * s, 0.009, 0.045), V(0.05, 0.011, 0.135), sole);
  if (!boot) {
    for (const z of [0.02, 0.075, 0.115]) b.tube([{ c: V(a.x - 0.047, 0.03, z), rx: 0.006, rz: 0.006 }, { c: V(a.x, 0.09 - z * 0.25, z - 0.01), rx: 0.007, rz: 0.007 }, { c: V(a.x + 0.047, 0.03, z), rx: 0.006, rz: 0.006 }], sole, { sides: 5 });
  }
}

/** Hanging laced plate, slightly curved. */
export function plate(b: MeshBuilder, top: THREE.Vector3, out: THREE.Vector3, w: number, h: number, flare: number, paint: Paint, skin: Skin, bow = 0.12): void {
  const side = V(0, 1, 0).cross(out).normalize();
  for (const face of [1, -1]) {
    b.sheet(6, 6, w, h, (u, v) => {
      const k = face > 0 ? u : 1 - u;
      const x = (k - 0.5) * w * (1 + 0.12 * (1 - v));
      const down = (1 - v) * h;
      return top.clone().add(V(0, -down, 0)).addScaledVector(side, x).addScaledVector(out, flare * (1 - v) + bow * w * (1 - (2 * k - 1) ** 2) + (face > 0 ? 0.007 : 0));
    }, face > 0 ? paint : { ...paint, color: 0x1c1816, variant: 0, gloss: 0.1 }, () => skin);
  }
}

export function buildToma(): Body {
  const b = new MeshBuilder();
  const indigo: Paint = { color: 0x33478c, mat: Mat.cloth, variant: 0 };
  const crest: Paint = { color: 0x2c3e7e, mat: Mat.cloth, variant: 1 };
  const deep: Paint = { color: 0x1f2a55, mat: Mat.cloth };
  const plateP: Paint = { color: 0x4a4038, mat: Mat.armour, gloss: 0.55, variant: 1 };
  const iron: Paint = { color: 0x55504c, mat: Mat.armour, gloss: 0.5 };
  const straw: Paint = { color: 0xb59a5e, mat: Mat.straw };
  const red: Paint = { color: 0xb8231d, mat: Mat.cloth };
  const hair: Paint = { color: 0x1d1713, mat: Mat.hair, gloss: 0.35 };

  // Under-robe, crossing collar and chest armour.
  torso(b, [[0.9, 0.17, 0.135], [1.0, 0.158, 0.12], [1.15, 0.168, 0.125], [1.32, 0.195, 0.135], [1.42, 0.168, 0.112], [1.475, 0.105, 0.082, -0.01], [1.505, 0.072, 0.066, -0.012]], indigo, 22);
  b.bind(Bone.chest);
  for (const s of [1, -1]) {
    b.tube([{ c: V(0.078 * s, 1.5, -0.045), rx: 0.017, rz: 0.012 }, { c: V(0.074 * s, 1.475, 0.045), rx: 0.021, rz: 0.012 }, { c: V(0.012 * s, 1.385, 0.142), rx: 0.022, rz: 0.012 }, { c: V(-0.03 * s, 1.33, 0.15), rx: 0.02, rz: 0.01 }], { color: 0xd8d2c4, mat: Mat.cloth }, { sides: 6, side: V(0, 1, 0) });
  }
  torso(b, [[0.985, 0.172, 0.138], [1.05, 0.171, 0.137], [1.12, 0.178, 0.143], [1.2, 0.193, 0.153], [1.28, 0.207, 0.161], [1.345, 0.206, 0.158], [1.375, 0.196, 0.146]], plateP, 30, 2.7);
  b.bind(Bone.chest);
  b.tube([{ c: V(0, 1.37, 0), rx: 0.201, rz: 0.151, dir: V(0, 1, 0), square: 2.7 }, { c: V(0, 1.392, 0), rx: 0.194, rz: 0.144, dir: V(0, 1, 0), square: 2.7 }], { color: 0x6b5a34, mat: Mat.steel, gloss: 0.4 }, { sides: 26 });
  for (const s of [1, -1]) {
    // Shoulder straps. The left one is torn, so it ends in the air.
    const end = s > 0 ? V(0.128, 1.47, 0.02) : V(-0.128, 1.38, 0.135);
    b.tube([{ c: V(0.125 * s, 1.37, -0.135), rx: 0.034, rz: 0.012 }, { c: V(0.132 * s, 1.462, -0.05), rx: 0.034, rz: 0.012 }, { c: V(0.13 * s, 1.475, 0.0), rx: 0.034, rz: 0.012 }, { c: end, rx: s > 0 ? 0.022 : 0.032, rz: 0.01 }], iron, { sides: 7, capEnd: true });
  }

  // Sleeves, forearm armour and hands.
  for (const s of [1, -1]) {
    const pts = [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)];
    const bones: [number, number] = s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR];
    limb(b, pts, bones, [[-0.22, 0.05], [-0.06, 0.082], [0.2, 0.093], [0.5, 0.097], [0.8, 0.093], [1.05, 0.084], [1.3, 0.066], [1.42, 0.05]], s > 0 ? crest : indigo, { sides: 16, shape: (t, a) => 1 + 0.07 * Math.sin(t * TAU * 4 + a * 7) * a, loose: (t) => 0.35 * t });
    limb(b, pts, bones, [[1.16, 0.049, 0.055], [1.4, 0.05, 0.054], [1.75, 0.042, 0.046], [2.0, 0.037, 0.042]], iron, { sides: 12 });
    fist(b, s, SKIN);
    b.bind(s > 0 ? Bone.handL : Bone.handR);
    const w = at(REST.wrist, s);
    const d = w.clone().sub(at(REST.elbow, s)).normalize();
    plate(b, w.clone().addScaledVector(d, 0.0).add(V(0.028 * s, 0, 0)), V(s, 0, 0), 0.075, 0.07, 0.012, { ...iron, color: 0x4a4541 }, { bones: [s > 0 ? Bone.handL : Bone.handR] });
  }
  // Only the right shoulder still has its plate.
  plate(b, V(-0.245, 1.5, 0), V(-1, 0.12, 0), 0.31, 0.34, 0.075, { ...plateP, color: 0x51463c }, { bones: [Bone.armR, Bone.chest], weights: [0.62, 0.38] }, 0.2);
  b.bind(Bone.chest);
  b.tube([{ c: V(-0.14, 1.475, 0), rx: 0.012, rz: 0.012 }, { c: V(-0.2, 1.51, 0), rx: 0.012, rz: 0.012 }, { c: V(-0.25, 1.5, 0), rx: 0.01, rz: 0.01 }], red, { sides: 6 });

  // Wide trousers.
  for (const s of [1, -1]) {
    const thigh = s > 0 ? Bone.thighL : Bone.thighR;
    const shin = s > 0 ? Bone.shinL : Bone.shinR;
    const pleat = (turn: number, t: number): number => 1 + 0.085 * Math.sin(turn * TAU * 9) * (0.35 + 0.65 * t);
    b.tube(
      [
        { c: V(0.075 * s, 1.0, 0), rx: 0.105, rz: 0.13, skin: { bones: [Bone.hips] } },
        { c: V(0.09 * s, 0.86, 0), rx: 0.135, rz: 0.155, skin: mix(Bone.hips, thigh, 0.55) },
        { c: V(0.11 * s, 0.7, 0.004), rx: 0.148, rz: 0.17, skin: { bones: [thigh] } },
        { c: V(0.118 * s, 0.54, 0.01), rx: 0.155, rz: 0.182, skin: mix(thigh, shin, 0.35) },
        { c: V(0.122 * s, 0.4, 0.004), rx: 0.164, rz: 0.195, skin: mix(thigh, shin, 0.8) },
        { c: V(0.124 * s, 0.27, 0), rx: 0.176, rz: 0.21, skin: { bones: [shin] } },
        { c: V(0.124 * s, 0.17, 0), rx: 0.182, rz: 0.218, skin: { bones: [shin] } },
      ],
      { ...indigo, color: 0x2b3c78 },
      { sides: 30, side: V(1, 0, 0), shape: pleat, sway: (t) => t * t * 1.1 },
    );
    limb(b, [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)], [thigh, shin], [[1.25, 0.062, 0.068], [1.55, 0.06, 0.07], [1.85, 0.046, 0.052], [1.98, 0.043, 0.05]], iron, { sides: 11 });
    foot(b, s, straw, { color: 0xcfc8b8, mat: Mat.cloth }, false);
  }
  // Sash and armour skirt. The front left plate is gone.
  b.tube([{ c: V(0, 0.955, 0), rx: 0.185, rz: 0.152, dir: V(0, 1, 0) }, { c: V(0, 1.01, 0), rx: 0.183, rz: 0.15, dir: V(0, 1, 0) }, { c: V(0, 1.035, 0), rx: 0.18, rz: 0.147, dir: V(0, 1, 0) }], deep, { sides: 22 });
  const skirt: [number, boolean][] = [[0.0, true], [0.17, false], [0.33, true], [0.5, true], [0.67, true], [0.83, true]];
  for (const [turn, keep] of skirt) {
    if (!keep) continue;
    const a = turn * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    const side = Math.sin(a) > 0.2 ? Bone.thighL : Math.sin(a) < -0.2 ? Bone.thighR : Bone.hips;
    plate(b, V(out.x * 0.182, 0.985, out.z * 0.152), out, 0.185, 0.3, 0.085, plateP, mix(Bone.hips, side, 0.38), 0.1);
  }

  // Head: hair, loosened topknot, headband, a few days of beard and a cut on the cheek.
  face(b, SKIN);
  b.bind(Bone.head);
  b.blob(V(0, 1.572, 0.03), V(0.055, 0.03, 0.064), { color: 0x7d5540, mat: Mat.skin }, 10);
  b.tube([{ c: V(0.046, 1.655, 0.094), rx: 0.0018, rz: 0.0018 }, { c: V(0.056, 1.63, 0.086), rx: 0.0024, rz: 0.002 }, { c: V(0.055, 1.612, 0.083), rx: 0.0016, rz: 0.0016 }], { color: 0x8f2f22, mat: Mat.skin }, { sides: 4 });
  b.blob(V(0, 1.69, -0.012), V(0.089, 0.093, 0.1), hair, 14, (n) => (n.z > 0.35 && n.y < 0.45 ? 0.82 : 1) * (1 + 0.035 * Math.sin(n.x * 22 + n.z * 13)));
  for (let i = 0; i < 17; i++) {
    const a = Math.PI + ((i / 16) * 2 - 1) * 2.0;
    const d = V(Math.sin(a), 0, Math.cos(a));
    const y = 1.645 + 0.035 * Math.sin(i * 2.3);
    const root = V(d.x * 0.078, y, d.z * 0.09 - 0.012);
    const long = 0.075 + 0.05 * Math.abs(Math.sin(i * 5.1));
    b.tube([{ c: root, rx: 0.018, rz: 0.012 }, { c: root.clone().addScaledVector(d, 0.022).add(V(0, -long * 0.5, 0)), rx: 0.014, rz: 0.009 }, { c: root.clone().addScaledVector(d, 0.03 + 0.012 * Math.sin(i)).add(V(0, -long, 0)), rx: 0.002, rz: 0.002 }], hair, { sides: 5 });
  }
  b.tube([{ c: V(0.0, 1.77, -0.045), rx: 0.027, rz: 0.027 }, { c: V(0.008, 1.808, -0.068), rx: 0.017, rz: 0.017 }, { c: V(0.016, 1.835, -0.1), rx: 0.027, rz: 0.022 }, { c: V(0.026, 1.828, -0.145), rx: 0.025, rz: 0.017 }, { c: V(0.03, 1.79, -0.175), rx: 0.005, rz: 0.004 }], hair, { sides: 9, capEnd: true });
  b.tube([{ c: V(0.006, 1.8, -0.062), rx: 0.021, rz: 0.021 }, { c: V(0.01, 1.815, -0.072), rx: 0.021, rz: 0.021 }], { color: 0xd8d2c4, mat: Mat.cloth }, { sides: 8 });
  b.tube([{ c: V(0, 1.709, -0.008), rx: 0.094, rz: 0.11, dir: V(0, 1, 0.1) }, { c: V(0, 1.725, -0.006), rx: 0.0945, rz: 0.11, dir: V(0, 1, 0.1) }, { c: V(0, 1.741, -0.004), rx: 0.091, rz: 0.106, dir: V(0, 1, 0.1) }], red, { sides: 22 });
  b.blob(V(0, 1.708, -0.122), V(0.024, 0.02, 0.016), red, 7);

  blade(b, { length: 0.86, width: 0.04, curve: 0.075, grip: 0.27, guard: 0.042, wrap: 0x2a2f45, metal: 0xe4e9f2 });
  sheath(b, 0.9, 0.078, 0.046, { color: 0x241a1a, mat: Mat.armour, gloss: 0.7 }, 0xb08a3c);

  const ribbons: RibbonDef[] = [
    { bone: Bone.head, at: V(0.012, 1.705, -0.13), out: V(0.25, -0.1, -1), length: 0.92, width: 0.042, segments: 13, color: 0xc92a20, light: 1.15 },
    { bone: Bone.head, at: V(-0.012, 1.7, -0.13), out: V(-0.5, -0.5, -1), length: 0.74, width: 0.038, taper: 0.7, segments: 11, color: 0xb0211a, light: 1.05 },
    { bone: Bone.head, at: V(0.028, 1.815, -0.15), out: V(0.1, -0.3, -1), length: 0.3, width: 0.03, taper: 0.2, segments: 6, color: 0x1d1713, mat: Mat.hair, light: 0.8 },
    { bone: Bone.head, at: V(0.07, 1.68, 0.05), out: V(0.5, -1, 0.2), length: 0.2, width: 0.014, taper: 0.3, segments: 5, color: 0x1d1713, mat: Mat.hair, light: 0.9 },
    { bone: Bone.head, at: V(-0.066, 1.69, 0.058), out: V(-0.5, -1, 0.2), length: 0.23, width: 0.014, taper: 0.3, segments: 5, color: 0x1d1713, mat: Mat.hair, light: 0.9 },
    { bone: Bone.chest, at: V(0.135, 1.47, 0.02), out: V(0.6, -0.4, 0.5), length: 0.26, width: 0.02, segments: 5, color: 0x8e2a20, light: 0.6 },
    { bone: Bone.chest, at: V(0.15, 1.46, -0.03), out: V(1, -0.5, -0.2), length: 0.33, width: 0.016, segments: 6, color: 0x8e2a20, light: 0.6 },
    { bone: Bone.hips, at: V(0.06, 0.99, -0.155), out: V(0.2, -1, -0.5), length: 0.46, width: 0.06, segments: 7, color: 0x222d5c, light: 0.55 },
    { bone: Bone.hips, at: V(0.02, 0.99, -0.158), out: V(-0.1, -1, -0.5), length: 0.36, width: 0.055, segments: 6, color: 0x1c264e, light: 0.55 },
  ];
  return { geometry: b.build(), ribbons, manner: { idle: 'stand', walk: 'hilt', scale: 1 } };
}

export function buildSwordsman(): Body {
  const b = new MeshBuilder();
  const skin: Paint = { color: 0xb87f55, mat: Mat.skin, gloss: 0.06 };
  const coat: Paint = { color: 0xb87a3c, mat: Mat.cloth, variant: 1 };
  const trim: Paint = { color: 0xcdb68c, mat: Mat.hair };
  const fur: Paint = { color: 0x6b4c30, mat: Mat.hair };
  const leather: Paint = { color: 0x54402c, mat: Mat.wood, gloss: 0.12 };
  const lamellar: Paint = { color: 0x94805f, mat: Mat.armour, gloss: 0.4 };

  // Short coat, lamellar vest over it, wide belt.
  torso(b, [[0.98, 0.172, 0.14], [1.1, 0.176, 0.14], [1.25, 0.198, 0.15], [1.38, 0.196, 0.14], [1.445, 0.13, 0.1], [1.48, 0.085, 0.075]], coat, 24);
  torso(b, [[1.06, 0.184, 0.15], [1.18, 0.195, 0.158], [1.3, 0.21, 0.164], [1.36, 0.205, 0.156]], lamellar, 28, 2.6);
  b.bind(Bone.chest);
  b.tube([{ c: V(0, 1.44, -0.01), rx: 0.115, rz: 0.1, dir: V(0, 1, 0) }, { c: V(0, 1.485, -0.012), rx: 0.105, rz: 0.095, dir: V(0, 1, 0) }], trim, { sides: 16, shape: (t) => 1 + 0.05 * Math.sin(t * TAU * 13) });
  b.bind(Bone.hips);
  b.tube(
    [
      { c: V(0, 1.02, 0), rx: 0.18, rz: 0.146, skin: { bones: [Bone.hips] }, dir: V(0, 1, 0) },
      { c: V(0, 0.88, 0), rx: 0.215, rz: 0.19, skin: { bones: [Bone.hips] }, dir: V(0, 1, 0) },
      { c: V(0, 0.72, 0), rx: 0.255, rz: 0.235, skin: { bones: [Bone.hips, Bone.thighL, Bone.thighR], weights: [0.6, 0.2, 0.2] }, dir: V(0, 1, 0) },
      { c: V(0, 0.6, 0), rx: 0.275, rz: 0.26, skin: { bones: [Bone.hips, Bone.thighL, Bone.thighR], weights: [0.4, 0.3, 0.3] }, dir: V(0, 1, 0) },
    ],
    coat,
    { sides: 30, shape: (t, a) => 1 + 0.06 * a * Math.sin(t * TAU * 8), sway: (t) => t * t * 1.2 },
  );
  b.tube([{ c: V(0, 0.615, 0), rx: 0.276, rz: 0.261, dir: V(0, 1, 0) }, { c: V(0, 0.575, 0), rx: 0.284, rz: 0.268, dir: V(0, 1, 0) }].map((r) => ({ ...r, skin: { bones: [Bone.hips, Bone.thighL, Bone.thighR], weights: [0.4, 0.3, 0.3] } as Skin })), trim, { sides: 30, shape: (t) => 1 + 0.06 * Math.sin(t * TAU * 8), sway: () => 1.2 });
  b.bind(Bone.hips);
  b.tube([{ c: V(0, 0.98, 0), rx: 0.192, rz: 0.158, dir: V(0, 1, 0) }, { c: V(0, 1.055, 0), rx: 0.19, rz: 0.156, dir: V(0, 1, 0) }], { color: 0x7a2d1f, mat: Mat.cloth }, { sides: 20 });

  for (const s of [1, -1]) {
    const pts = [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)];
    const bones: [number, number] = s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR];
    limb(b, pts, bones, [[-0.2, 0.055], [0, 0.084], [0.4, 0.08], [0.9, 0.068], [1.3, 0.056], [1.62, 0.05]], coat, { sides: 14, loose: (t) => t * 0.2 });
    limb(b, pts, bones, [[1.5, 0.056], [1.66, 0.056]], trim, { sides: 12 });
    limb(b, pts, bones, [[1.6, 0.043], [2.0, 0.036]], leather, { sides: 10 });
    plate(b, V(0.225 * s, 1.475, 0), V(s, 0.1, 0), 0.2, 0.19, 0.05, lamellar, { bones: [s > 0 ? Bone.armL : Bone.armR, Bone.chest], weights: [0.65, 0.35] }, 0.2);
    fist(b, s, skin);
    const thigh = s > 0 ? Bone.thighL : Bone.thighR;
    const shin = s > 0 ? Bone.shinL : Bone.shinR;
    const leg = [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)];
    limb(b, leg, [thigh, shin], [[0.05, 0.1], [0.5, 0.098], [0.95, 0.082], [1.2, 0.072]], { color: 0x7a6a50, mat: Mat.cloth }, { sides: 13 });
    limb(b, leg, [thigh, shin], [[1.08, 0.09, 0.094], [1.2, 0.082, 0.088], [1.6, 0.066, 0.076], [1.95, 0.052, 0.062]], leather, { sides: 13 });
    limb(b, leg, [thigh, shin], [[1.05, 0.098, 0.102], [1.14, 0.096, 0.1]], fur, { sides: 13 });
    foot(b, s, { color: 0x2c211a, mat: Mat.wood }, leather, true);
  }

  face(b, skin, { beard: 0x1a1310 });
  b.bind(Bone.head);
  // Round cap with a thick fur edge and a small point.
  b.tube([{ c: V(0, 1.7, -0.004), rx: 0.1, rz: 0.115, dir: V(0, 1, 0) }, { c: V(0, 1.75, -0.004), rx: 0.098, rz: 0.112, dir: V(0, 1, 0) }, { c: V(0, 1.81, -0.004), rx: 0.075, rz: 0.085, dir: V(0, 1, 0) }, { c: V(0, 1.85, -0.004), rx: 0.03, rz: 0.034, dir: V(0, 1, 0) }, { c: V(0, 1.885, -0.004), rx: 0.008, rz: 0.008, dir: V(0, 1, 0) }], { color: 0x7a2d1f, mat: Mat.cloth }, { sides: 18, capEnd: true });
  const roll: Ring[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = (i / 5) * Math.PI;
    roll.push({ c: V(0, 1.695 + 0.055 * (1 - Math.cos(t)) * 0.5, -0.004), rx: 0.1 + 0.036 * Math.sin(t), rz: 0.114 + 0.036 * Math.sin(t), dir: V(0, 1, 0) });
  }
  b.tube(roll, fur, { sides: 24, shape: (t) => 1 + 0.03 * Math.sin(t * TAU * 17) });
  for (const s of [1, -1]) plate(b, V(0.09 * s, 1.71, -0.01), V(s, 0, 0), 0.075, 0.11, 0.012, { ...fur, gloss: 0 }, { bones: [Bone.head] });

  blade(b, { length: 0.8, width: 0.046, curve: 0.17, grip: 0.17, guard: 0.035, wrap: 0x3a2418, metal: 0xccd2da, flare: 0.35 });
  sheath(b, 0.84, 0.17, 0.05, { color: 0x4a2f1c, mat: Mat.wood, gloss: 0.2 }, 0x8a7a4a);
  return {
    geometry: b.build(),
    ribbons: [
      { bone: Bone.hips, at: V(-0.1, 1.0, 0.16), out: V(-0.1, -1, 0.3), length: 0.42, width: 0.06, segments: 6, color: 0x8a3322, light: 0.6 },
      { bone: Bone.hips, at: V(-0.06, 1.0, 0.165), out: V(0.1, -1, 0.3), length: 0.34, width: 0.055, segments: 5, color: 0x7a2d1f, light: 0.6 },
      { bone: Bone.head, at: V(0, 1.885, -0.004), out: V(0, 0.3, -1), length: 0.24, width: 0.03, segments: 5, color: 0xb8442c, light: 0.9 },
    ],
    manner: { idle: 'sabreReady', walk: 'keep', scale: 1, ready: 'sabreReady', cover: 'sabreCover' },
  };
}
