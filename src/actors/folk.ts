import * as THREE from 'three';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import { at, face, foot, limb, mix, torso, V, type Body } from './bodies';
import { MeshBuilder, type Paint, type Ring } from './builder';
import { apron, arms, bareLeg, bareTorso, belt, cloth, fur, hairCap, hands, iron, leather, legs, quiet, ring, shoulders, skinOf, skirt, sleeves, strap, tail, UP, wood } from './garments';
import { band, bottle, chain, coil, knot, necklace, pouch, ties } from './pieces';
import { Bone, REST } from './skeleton';

/** The people of the island who carry no swords. */
export type Folk = 'tatsu' | 'hana' | 'rokuro' | 'otsu' | 'chiyo' | 'enshin' | 'kaku' | 'sada' | 'mio' | 'jiro' | 'goro' | 'heizo' | 'denzo' | 'matsu' | 'nagi' | 'gonza' | 'dol';

const straw = (color = 0xa88a48): Paint => ({ color, mat: Mat.straw });
const pole = (b: MeshBuilder, p: THREE.Vector3, q: THREE.Vector3, r: number, paint: Paint, thin = 1, sides = 7): void => void b.tube([{ c: p, rx: r, rz: r }, { c: q, rx: r * thin, rz: r * thin }], paint, { sides, capStart: true, capEnd: true });

/** Chest and belly in one piece of cloth, with the two edges of the collar crossing on it. */
function robe(b: MeshBuilder, paint: Paint, collar: Paint, w = 1, d = 1): void {
  torso(b, [[0.9, 0.165, 0.138], [1.02, 0.156, 0.128], [1.15, 0.162, 0.132], [1.3, 0.184, 0.142], [1.4, 0.166, 0.112], [1.465, 0.096, 0.078], [1.498, 0.068, 0.063]].map(([y, x, z]) => [y!, x! * w, z! * d]), paint, 24);
  b.bind(Bone.chest);
  for (const s of [1, -1]) {
    const row = (x: number, y: number, z: number): Ring => ({ c: V(x * s, y, z), rx: 0.021, rz: 0.01 });
    b.tube([row(0.06, 1.495, -0.05), row(0.078, 1.47, 0.04), row(0.045, 1.38, 0.13 * d + (s > 0 ? 0.006 : 0)), row(-0.02, 1.26, 0.147 * d + (s > 0 ? 0.008 : 0)), row(-0.075, 1.14, 0.138 * d)], collar, { sides: 6, side: V(1, 0.3, 0) });
  }
}

/** Bare shins, straw sandals. */
function bareLegs(b: MeshBuilder, skin: Paint, thick = 1): void {
  for (const s of [1, -1]) {
    bareLeg(b, s, skin, thick);
    foot(b, s, straw(0xa58a52), skin, false);
  }
}

/** Cloth over the shoulders, longer behind. */
function shawl(b: MeshBuilder, paint: Paint, edge: Paint, long = 0.3, wide = 1): void {
  const fold = (t: number, a: number): number => 1 + 0.04 * a * Math.sin(t * TAU * 8);
  const skin = { bones: [Bone.chest, Bone.armL, Bone.armR] as number[], weights: [0.7, 0.15, 0.15] };
  const rows = [ring(1.5, 0.082, 0.082), ring(1.465, 0.155 * wide, 0.112), ring(1.4, 0.238 * wide, 0.158), ring(1.4 - long * 0.55, 0.27 * wide, 0.19), ring(1.4 - long, 0.278 * wide, 0.202)].map((r) => ({ ...r, skin }));
  b.tube(rows as Ring[], paint, { sides: 26, shape: fold, sway: (t) => t * t * 0.4 });
  const end = rows.at(-1)!;
  b.tube([{ ...end, rx: end.rx + 0.004, rz: end.rz + 0.004 }, { ...end, c: end.c.clone().add(V(0, -0.028, 0)), rx: end.rx + 0.007, rz: end.rz + 0.007 }] as Ring[], edge, { sides: 26, shape: (t) => fold(t, 1), sway: () => 0.4 });
}

/** Basket carried on the back, with whatever is in it. */
function creel(b: MeshBuilder, r: number, y0: number, y1: number, fill: (b: MeshBuilder, y: number, z: number) => void): void {
  b.bind(Bone.chest);
  const z = -0.15 - r;
  const paint = straw(0x9a7a42);
  b.tube([0, 0.25, 0.5, 0.75, 1].map((t) => ({ c: V(0, y0 + (y1 - y0) * t, z), rx: r * (0.72 + 0.28 * t), rz: r * (0.68 + 0.26 * t), dir: UP.clone() })), paint, { sides: 18, capStart: true, shape: (t) => 1 + 0.03 * Math.sin(t * TAU * 18) });
  for (const t of [0.05, 0.5, 0.97]) b.tube([-0.012, 0.012].map((d) => ({ c: V(0, y0 + (y1 - y0) * t + d, z), rx: r * (0.75 + 0.28 * t), rz: r * (0.71 + 0.26 * t), dir: UP.clone() })), straw(0x6e5328), { sides: 18 });
  for (const s of [1, -1]) strap(b, s, straw(0x8a6c3a), 0.013);
  fill(b, y1 - 0.02, z);
}

/** Tatsu, who keeps the gate of the drill yard: old, white beard, straw cape, and a broom taller than he is. */
function buildTatsu(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb98a64);
  const brown = cloth(0x6a5238, 2);
  robe(b, brown, cloth(0xc8bca0));
  sleeves(b, brown, { to: 1.35, wide: 1.1, loose: 0.5 });
  arms(b, skin, 0.82, undefined, 0.28);
  hands(b, skin, 0.92);
  skirt(b, brown, 0.55, 0.05, { trim: cloth(0x3c2c1c) });
  legs(b, cloth(0x4a4a44), cloth(0x8a7f68), { wide: 0.86, wrap: cloth(0xa89c80) });
  belt(b, cloth(0x2f3a5a), 1.0, 0.06);
  // The cape: three layers of rice straw, every stalk its own way.
  b.bind(Bone.chest);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 22; i++) {
    const a = 0.75 + (i / 21) * (TAU - 1.5);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const top = 1.47 - layer * 0.12;
    const r = 0.1 + layer * 0.085;
    const long = 0.24 + 0.05 * Math.sin(i * 5.3 + layer);
    b.tube([{ c: V(s * r * 1.35, top, c * r), rx: 0.03, rz: 0.012 }, { c: V(s * (r + 0.09) * 1.3, top - long * 0.5, c * (r + 0.08)), rx: 0.034, rz: 0.012 }, { c: V(s * (r + 0.13) * 1.25, top - long, c * (r + 0.115)), rx: 0.012, rz: 0.006 }], straw(i % 3 ? 0xa88c50 : 0x8a7038), { sides: 5, side: V(c, 0, -s), sway: (t) => t * 0.5 });
  }
  face(b, skin, { head: [0.95, 1.03, 1], eye: 0.9, slant: -0.1, brows: 1.5, neck: 0.8, age: 1, stern: -0.5, beard: 0xd8d2c4, brow: 0xc8c2b4, nose: 1.15, soft: false });
  hairCap(b, 0xb8b2a4, 0.97, 0.75);
  b.blob(V(0, 1.77, -0.07), V(0.026, 0.03, 0.026), fur(0xcfc9ba), 7);
  // The broom: twigs at the far end of the shaft.
  b.bind(Bone.weapon);
  pole(b, V(0, -0.72, 0), V(0, 0.85, 0), 0.015, wood, 0.9);
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4;
    const r = 0.03 + 0.05 * ((i % 5) / 5);
    b.tube([{ c: V(Math.cos(a) * 0.015, 0.78, Math.sin(a) * 0.015), rx: 0.007, rz: 0.007 }, { c: V(Math.cos(a) * r, 0.98, Math.sin(a) * r), rx: 0.006, rz: 0.006 }, { c: V(Math.cos(a) * r * 2.1, 1.16 + 0.04 * Math.sin(i), Math.sin(a) * r * 2.1), rx: 0.002, rz: 0.002 }], straw(i % 2 ? 0x7a5c30 : 0x94713c), { sides: 4 });
  }
  b.tube([ring(0.82, 0.034, 0.034), ring(0.87, 0.036, 0.036)], cloth(0xb03a28), { sides: 9 });
  return quiet(b, [tail(Bone.hips, V(0.05, 1.0, -0.15), V(0.2, -1, -0.4), 0.3, 0.045, 0x2f3a5a, 0.6)], 'sweep', 'free', 0.93, 0.95);
}

/** Hana, who grows vegetables by the river: red apron, blue headcloth, a creel full of radishes. */
function buildHana(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xc48e62);
  const blue = cloth(0x4a6288, 1);
  robe(b, blue, cloth(0xd8d0bc), 0.96, 1.04);
  sleeves(b, blue, { to: 1.0, wide: 1.1, loose: 0.6, cuff: cloth(0xb03a28) });
  arms(b, skin, 0.92, undefined, 0.28);
  hands(b, skin);
  skirt(b, blue, 0.42, 0.05, { trim: cloth(0xd8c49a) });
  bareLegs(b, skin, 0.95);
  apron(b, cloth(0xb03a28, 2), cloth(0xd8c49a), 0.5, 0.36);
  belt(b, cloth(0x8a2c20), 1.01, 0.05);
  creel(b, 0.2, 0.96, 1.42, (m, y, z) => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.2;
      const p = V(Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.09);
      m.tube([{ c: p.clone().add(V(0, -0.08, 0)), rx: 0.034, rz: 0.034 }, { c: p, rx: 0.04, rz: 0.04 }, { c: p.clone().add(V(0, 0.035, 0)), rx: 0.016, rz: 0.016 }], { color: 0xeae4d4, mat: Mat.snow }, { sides: 8 });
      for (let k = 0; k < 4; k++) {
        const q = k * 1.57 + i;
        m.tube([{ c: p.clone().add(V(0, 0.03, 0)), rx: 0.01, rz: 0.008 }, { c: p.clone().add(V(Math.cos(q) * 0.05, 0.14, Math.sin(q) * 0.05)), rx: 0.022, rz: 0.006 }, { c: p.clone().add(V(Math.cos(q) * 0.11, 0.17, Math.sin(q) * 0.11)), rx: 0.004, rz: 0.003 }], { color: k % 2 ? 0x4f8a3a : 0x6aa448, mat: Mat.leaves }, { sides: 4 });
      }
    }
  });
  face(b, skin, { head: [1.05, 0.97, 1], eye: 1.05, slant: -0.03, nose: 1.02, full: 1.2, soft: true, lips: 0xa85a48, age: 0.3, stern: -0.5 });
  hairCap(b, 0x1d1613, 0.98, 0.3);
  // Headcloth, knotted under the chin.
  b.bind(Bone.head);
  const wrap = cloth(0x36508e, 1);
  b.tube([ring(1.6, 0.1, 0.108, -0.03), ring(1.68, 0.106, 0.114, -0.022), ring(1.75, 0.099, 0.108, -0.014), ring(1.8, 0.066, 0.076, -0.012), ring(1.815, 0.012, 0.014, -0.012)], wrap, { sides: 22, arc: [0.34, 1.16] });
  b.tube([ring(1.728, 0.1, 0.116, -0.004), ring(1.765, 0.092, 0.106, -0.006), ring(1.805, 0.05, 0.06, -0.01)], wrap, { sides: 20 });
  for (const s of [1, -1]) b.tube([{ c: V(0.095 * s, 1.66, 0.01), rx: 0.018, rz: 0.008 }, { c: V(0.066 * s, 1.575, 0.055), rx: 0.017, rz: 0.008 }, { c: V(0.01 * s, 1.535, 0.082), rx: 0.013, rz: 0.008 }], wrap, { sides: 5 });
  knot(b, V(0, 1.532, 0.09), { bones: [Bone.head] }, wrap, 0.03);
  return quiet(b, [tail(Bone.head, V(0.02, 1.64, -0.13), V(0.2, -0.8, -1), 0.24, 0.07, 0x36508e, 0.8), tail(Bone.hips, V(-0.03, 1.01, -0.15), V(-0.2, -1, -0.4), 0.3, 0.045, 0x8a2c20, 0.6)], 'plain', 'free', 0.93, 1.02);
}

/** Rokuro, who cuts bamboo: broad as a door, black beard, a bundle of canes and a hatchet. */
function buildRokuro(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa87048);
  const green = cloth(0x56643c, 3);
  robe(b, green, cloth(0x9a8a64), 1.16, 1.18);
  arms(b, skin, 1.35, undefined, 0.28);
  sleeves(b, green, { to: 0.5, wide: 1.3, loose: 0.5 });
  hands(b, skin, 1.13);
  skirt(b, green, 0.72, 0.05, { wide: 1.15, trim: cloth(0x2e3622) });
  legs(b, cloth(0x3f3a30), leather(0x5a4028), { wide: 1.12, wrap: straw(0x8a7444) });
  belt(b, leather(0x3a281a), 1.0, 0.085, 1.16);
  // Waistcoat of bear fur, open in front.
  b.tube([ring(1.02, 0.2, 0.168), ring(1.14, 0.206, 0.174), ring(1.3, 0.228, 0.184), ring(1.41, 0.206, 0.144), ring(1.47, 0.13, 0.1)].map((r) => ({ ...r, skin: { bones: [r.c.y > 1.2 ? Bone.chest : Bone.spine] } })), fur(0x3a2c20), { sides: 26, arc: [0.34, 1.16], shape: (t) => 1 + 0.03 * Math.sin(t * TAU * 17) });
  // Seven canes across his back.
  b.bind(Bone.chest);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * TAU;
    const off = i ? V(Math.cos(a) * 0.055, 0, Math.sin(a) * 0.055) : V(0, 0, 0);
    const [p, q] = [V(0.36, 0.72, -0.255).add(off), V(-0.42 - 0.04 * (i % 3), 2.16 + 0.05 * (i % 4), -0.27).add(off)];
    const n = 7;
    b.tube(Array.from({ length: n * 3 }, (_, k) => {
      const t = (Math.floor(k / 3) + [0.02, 0.06, 0.96][k % 3]!) / n;
      return { c: p.clone().lerp(q, t), rx: k % 3 === 0 ? 0.031 : 0.026, rz: k % 3 === 0 ? 0.031 : 0.026 };
    }), { color: i % 2 ? 0x86a048 : 0x9ab058, mat: Mat.bark }, { sides: 7, side: V(0, 0, 1), capStart: true, capEnd: true });
  }
  for (const t of [0.28, 0.72]) {
    const c = V(0.36, 0.72, -0.255).lerp(V(-0.44, 2.2, -0.27), t);
    b.tube([-0.02, 0.02].map((d) => ({ c: c.clone().add(V(-d * 0.5, d, 0)), rx: 0.096, rz: 0.096 })), straw(0xc0a066), { sides: 12, side: V(0, 0, 1) });
  }
  strap(b, 1, straw(0xb09050), 0.018);
  // Hatchet through the belt.
  b.bind(Bone.hips);
  pole(b, V(0.2, 0.74, 0.1), V(0.235, 1.16, 0.12), 0.014, wood);
  b.tube([{ c: V(0.225, 1.12, 0.09), rx: 0.03, rz: 0.012 }, { c: V(0.23, 1.12, 0.19), rx: 0.036, rz: 0.01 }, { c: V(0.232, 1.12, 0.235), rx: 0.056, rz: 0.002 }], iron(0xb8c0c8, 0.8), { sides: 8, side: UP, capStart: true });
  face(b, skin, { head: [1.06, 1.0, 1.02], eye: 0.92, brows: 1.55, neck: 1.25, age: 0.6, stern: 0.35, broad: 1.12, nose: 1.2, beard: 0x1c1512, iris: 0x3a2818 });
  hairCap(b, 0x1c1512, 1.04, 0.4);
  b.tube([ring(1.71, 0.1, 0.116, -0.006), ring(1.728, 0.108, 0.122, -0.006), ring(1.746, 0.1, 0.114, -0.006)], cloth(0xd0c4a4), { sides: 22, shape: (t) => 1 + 0.03 * Math.sin(t * TAU * 14) });
  return quiet(b, [tail(Bone.hips, V(0.04, 1.0, -0.17), V(0.2, -1, -0.4), 0.32, 0.05, 0x9a8a64, 0.6)], 'plain', 'free', 1.06, 1.2);
}

/** Otsu, hunter of the ridge: deer hide, a long bow, and the tail of a fox on her hood. */
function buildOtsu(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb67c50);
  const hide = leather(0x8a5a34);
  robe(b, cloth(0x6a3a30), cloth(0x3a2a22), 0.94, 0.94);
  sleeves(b, cloth(0x6a3a30), { to: 1.5, wide: 0.92, cuff: leather(0x4a301e) });
  arms(b, skin, 0.88, undefined, 0.28);
  hands(b, skin, 0.95);
  skirt(b, hide, 0.68, 0.055, { split: 0.03, trim: fur(0xb89870), wide: 0.98 });
  legs(b, cloth(0x4a4236), leather(0x6a4428), { wide: 0.9, boot: true });
  belt(b, leather(0x3a2416), 1.01, 0.06, 0.98);
  pouch(b, 0.12, 0.045, leather(0x6e4628), leather(0x4a2e1a), iron(0xc8a860), 0.93, 0.205);
  // Fur over the shoulders.
  b.bind(Bone.chest);
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const r = 0.085 + layer * 0.075;
    const y = 1.5 - layer * 0.05;
    b.tube([{ c: V(s * r * 1.45, y, c * r), rx: 0.03, rz: 0.018 }, { c: V(s * (r + 0.06) * 1.45, y - 0.05, c * (r + 0.055)), rx: 0.03, rz: 0.018 }, { c: V(s * (r + 0.085) * 1.42, y - 0.12 - 0.02 * (i % 3), c * (r + 0.075)), rx: 0.004, rz: 0.004 }], fur(i % 3 ? 0xb08c62 : 0xd0b48c), { sides: 5, side: V(c, 0, -s) });
  }
  // Quiver at the right hip, long feathers behind.
  b.bind(Bone.hips);
  pole(b, V(-0.18, 0.72, -0.02), V(-0.24, 1.1, -0.2), 0.05, hide, 1.1, 10);
  for (let i = 0; i < 7; i++) {
    const o = V(Math.cos(i * 0.9) * 0.026, 0, Math.sin(i * 0.9) * 0.026);
    const tip = V(-0.275, 1.36, -0.32).add(o.clone().multiplyScalar(1.6));
    pole(b, V(-0.24, 1.08, -0.19).add(o), tip, 0.005, wood, 1, 4);
    for (const s of [1, -1]) b.box(tip.clone().add(V(0.012 * s, -0.05, 0)), V(0.013, 0.055, 0.003), cloth(i % 2 ? 0xe8e0cc : 0xa83a28));
  }
  // The bow stands on the ground beside her, taller than she is.
  b.bind(Bone.weapon);
  const limbs = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const y = -1.0 + t * 2.12;
    return { c: V(0, y, 0.17 * Math.sin(Math.PI * t) ** 0.8 - 0.05 * Math.exp(-(((t - 0.03) / 0.05) ** 2)) - 0.05 * Math.exp(-(((t - 0.97) / 0.05) ** 2)) - 0.16), rx: 0.013 * (1 - 0.55 * Math.abs(2 * t - 1)), rz: 0.017 * (1 - 0.55 * Math.abs(2 * t - 1)) };
  });
  b.tube(limbs, { color: 0x5a2a1c, mat: Mat.wood, gloss: 0.5 }, { sides: 7, side: V(1, 0, 0), capStart: true, capEnd: true });
  for (const t of [3, 6, 8, 10, 13]) b.tube([limbs[t]!, { ...limbs[t]!, c: limbs[t]!.c.clone().add(V(0, 0.03, 0)) }].map((r) => ({ ...r, rx: r.rx + 0.004, rz: r.rz + 0.004 })), cloth(0xd8c8a0), { sides: 7, side: V(1, 0, 0) });
  pole(b, limbs[0]!.c, limbs[16]!.c, 0.003, straw(0xe0d4b8), 1, 4);
  face(b, skin, { head: [0.96, 1.05, 1], eye: 0.96, slant: 0.1, nose: 1.08, brows: 1.25, neck: 0.92, soft: true, lips: 0x9c5444, age: 0.35, stern: 0.35, scars: [[[-0.03, 1.66], [-0.042, 1.64], [-0.046, 1.622]]] });
  hairCap(b, 0x2a1d15, 0.98, 0.35);
  // Hood of fox fur with two ears.
  b.bind(Bone.head);
  const fox = fur(0xb8602c);
  b.tube([ring(1.62, 0.108, 0.112, -0.035), ring(1.7, 0.114, 0.12, -0.026), ring(1.77, 0.104, 0.112, -0.016), ring(1.82, 0.066, 0.074, -0.014), ring(1.835, 0.01, 0.012, -0.014)], fox, { sides: 20, arc: [0.33, 1.17], shape: (t) => 1 + 0.03 * Math.sin(t * TAU * 15) });
  b.tube([ring(1.735, 0.106, 0.122, -0.006), ring(1.775, 0.097, 0.11, -0.008), ring(1.82, 0.05, 0.06, -0.012)], fox, { sides: 18 });
  for (const s of [1, -1]) b.tube([{ c: V(0.06 * s, 1.79, 0.0), rx: 0.034, rz: 0.014 }, { c: V(0.072 * s, 1.85, -0.004), rx: 0.02, rz: 0.01 }, { c: V(0.078 * s, 1.895, -0.008), rx: 0.002, rz: 0.002 }], fox, { sides: 7, side: V(1, 0, 0) });
  return quiet(b, [
    tail(Bone.head, V(0, 1.68, -0.15), V(0, -0.5, -1), 0.44, 0.09, 0xb8602c, 0.7, Mat.hair), tail(Bone.head, V(0.02, 1.68, -0.15), V(0.2, -0.6, -1), 0.4, 0.07, 0xe0c8a0, 0.7, Mat.hair),
  ], 'spear', 'free', 1.0, 0.94);
}

/** Chiyo, healer: grey bun with a long pin, a chest of small drawers on her back. */
function buildChiyo(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xc49a74);
  const plum = cloth(0x6a4468, 1);
  robe(b, plum, cloth(0xe0d8c4), 0.98);
  sleeves(b, plum, { to: 1.5, wide: 1.25, loose: 0.8, cuff: cloth(0xc89a3c) });
  arms(b, skin, 0.84, undefined, 0.28);
  hands(b, skin, 0.93);
  skirt(b, plum, 0.16, 0.075, { trim: cloth(0xc89a3c) });
  legs(b, plum, cloth(0xd8d0bc), { wide: 0.8 });
  belt(b, cloth(0xc8a040), 1.04, 0.13, 0.95);
  knot(b, V(0, 1.05, -0.17), { bones: [Bone.hips] }, cloth(0xc8a040), 0.07);
  // The medicine chest.
  b.bind(Bone.chest);
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, p: Paint): void => void b.box(V(x, y, z - 0.29), V(hx, hy, hz), p);
  box(0, 1.34, 0, 0.19, 0.29, 0.105, { color: 0x7a3a24, mat: Mat.wood, gloss: 0.4 });
  box(0, 1.645, 0, 0.215, 0.02, 0.13, { color: 0x4a2216, mat: Mat.wood, gloss: 0.4 });
  box(0, 1.045, 0, 0.205, 0.02, 0.12, { color: 0x4a2216, mat: Mat.wood, gloss: 0.4 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    box((c - 1) * 0.118, 1.13 + r * 0.137, -0.108, 0.05, 0.057, 0.008, { color: 0x9a5434, mat: Mat.wood, gloss: 0.4 });
    b.blob(V((c - 1) * 0.118, 1.13 + r * 0.137, -0.41), V(0.011, 0.011, 0.011), iron(0xe0b850), 5);
  }
  // A small roof on two sticks keeps the rain off it.
  for (const s of [1, -1]) pole(b, V(0.17 * s, 1.64, -0.29), V(0.17 * s, 1.9, -0.26), 0.01, wood, 1, 5);
  for (const s of [1, -1]) b.sheet(4, 3, 0.56, 0.3, (u, v) => V(s * (u - 0.5) * 0.6, 1.9 + v * 0.1, -0.26 + s * 0.24 * (1 - v)), straw(0xb09654));
  for (const s of [1, -1]) strap(b, s, cloth(0xb8a888), 0.017);
  face(b, skin, { head: [1.03, 0.95, 1], eye: 0.88, slant: -0.12, nose: 1.12, full: 0.85, neck: 0.78, soft: true, lips: 0x9c5a4c, age: 0.85, stern: -0.5, brow: 0x8a847a });
  hairCap(b, 0x9a948c, 1, 0.45);
  b.blob(V(0, 1.8, -0.07), V(0.05, 0.045, 0.05), fur(0xa8a298), 10);
  pole(b, V(-0.12, 1.835, -0.075), V(0.12, 1.79, -0.065), 0.005, { color: 0xb8302a, mat: Mat.wood, gloss: 0.6 }, 1, 6);
  b.blob(V(-0.12, 1.835, -0.075), V(0.014, 0.014, 0.014), iron(0xe0b850), 6);
  return quiet(b, [tail(Bone.hips, V(0.05, 1.03, -0.17), V(0.2, -1, -0.4), 0.46, 0.08, 0xc8a040, 0.55), tail(Bone.hips, V(-0.05, 1.03, -0.17), V(-0.2, -1, -0.4), 0.42, 0.08, 0xb08c34, 0.55)], 'folded', 'free', 0.92, 0.92);
}

/** Enshin, abbot of the temple in the snow: shaved head, saffron robe over one shoulder, ringed staff. */
function buildEnshin(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb88a62);
  const under = cloth(0x5a4a44);
  const saffron = cloth(0xd08a24, 1);
  robe(b, under, cloth(0xe0d6c0), 1.04, 1.12);
  sleeves(b, under, { to: 1.45, wide: 1.35, loose: 0.9 });
  arms(b, skin, 0.94, undefined, 0.28);
  hands(b, skin);
  skirt(b, under, 0.14, 0.11, { wide: 1.08, trim: cloth(0x8a5a1c) });
  legs(b, under, cloth(0xd8d0bc), { wide: 0.85 });
  // Patched cloth from the left shoulder to the right hip.
  b.tube([ring(0.42, 0.262, 0.236), ring(0.7, 0.236, 0.21), ring(1.0, 0.202, 0.176)].map((r) => ({ ...r, skin: { bones: [Bone.hips] } })), saffron, { sides: 28, shape: (t, a) => 1 + 0.05 * (1 - a) * Math.sin(t * TAU * 8), sway: (t) => (1 - t) * 0.7 });
  b.sheet(12, 10, 0.6, 0.6, (u, v) => {
    const a = -1.9 + u * 3.6;
    const y = 0.98 + v * (0.5 - 0.34 * (1 - Math.sin(a) * 0.5 - 0.5));
    const k = 1 + 0.12 * Math.max(0, (y - 1.05) * 1.6) - 0.9 * Math.max(0, y - 1.4);
    return V(Math.sin(a) * 0.204 * k, y, Math.cos(a) * 0.172 * k);
  }, saffron, (_, v) => mix(Bone.spine, Bone.chest, v));
  for (let i = 0; i < 5; i++) b.sheet(1, 6, 0.014, 0.5, (u, v) => {
    const a = -1.3 + i * 0.62 + u * 0.05;
    return V(Math.sin(a) * (0.262 - 0.06 * v), 0.44 + v * 0.54, Math.cos(a) * (0.236 - 0.056 * v)).multiply(V(1.03, 1, 1.03));
  }, cloth(0xf0c060), () => ({ bones: [Bone.hips] }), (_, v) => (1 - v) * 0.7);
  necklace(b, 27, { color: 0x5a2a1c, mat: Mat.wood, gloss: 0.7 }, 0.018, 1.2);
  face(b, skin, { head: [0.96, 1.07, 1], eye: 0.92, slant: -0.05, brows: 1.6, age: 0.9, stern: 0.02, nose: 1.1, brow: 0xd8d4cc, moustache: 0xd8d4cc, beard: 0xd8d4cc });
  b.bind(Bone.head);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) b.blob(V((i - 1) * 0.016, 1.762 - r * 0.012, 0.045 + r * 0.013), V(0.0035, 0.002, 0.0035), { color: 0x7a4a34, mat: Mat.skin }, 4);
  // Staff with six rings that ring.
  b.bind(Bone.weapon);
  pole(b, V(0, -1.08, 0), V(0, 0.82, 0), 0.017, { color: 0x4a2c1c, mat: Mat.wood, gloss: 0.4 });
  const brass = iron(0xd8b050, 0.8);
  b.tube([ring(0.8, 0.022, 0.022), ring(0.86, 0.026, 0.026), ring(0.9, 0.015, 0.015)], brass, { sides: 9 });
  b.tube(Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * TAU;
    return { c: V(Math.sin(a) * 0.09, 0.99 - Math.cos(a) * 0.1, 0), rx: 0.009, rz: 0.009 };
  }), brass, { sides: 6, side: V(0, 0, 1) });
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) b.tube(Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * TAU;
    return { c: V(s * (0.09 + Math.sin(a) * 0.03), 0.96 + k * 0.02 - 0.03 + Math.cos(a) * 0.03, 0.02 * (k - 1)), rx: 0.0045, rz: 0.0045 };
  }), brass, { sides: 4, side: V(0, 0, 1) });
  pole(b, V(0, 1.09, 0), V(0, 1.15, 0), 0.012, brass, 0.1, 6);
  return quiet(b, [tail(Bone.chest, V(0.1, 1.46, -0.12), V(0.1, -1, -0.4), 0.5, 0.1, 0xd08a24, 0.5)], 'spear', 'free', 1.02, 1.06);
}

/** Kaku, the youngest monk: thin, cold, a wide hat of reed on his back and a scarf round and round. */
function buildKaku(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xd0a078);
  const grey = cloth(0x7c848c, 2);
  robe(b, grey, cloth(0xe8e2d4), 0.88, 0.9);
  sleeves(b, grey, { to: 1.4, wide: 1.15, loose: 0.8 });
  arms(b, skin, 0.76, undefined, 0.28);
  hands(b, skin, 0.89);
  skirt(b, grey, 0.4, 0.05, { wide: 0.9, trim: cloth(0xa83a30) });
  legs(b, cloth(0x4a4e56), straw(0xb09654), { wide: 0.76, wrap: cloth(0xd8d4c8) });
  belt(b, cloth(0x2a2e36), 1.0, 0.04, 0.9);
  // The hat hangs flat on his back.
  b.bind(Bone.chest);
  const hat = (k: number, r: number): Ring => ({ c: V(0, 1.22, -0.16 - k), rx: r, rz: r, dir: V(0, 0, -1) });
  b.tube([hat(0, 0.36), hat(0.05, 0.26), hat(0.1, 0.15), hat(0.14, 0.07), hat(0.16, 0.01)], straw(0xc0a25c), { sides: 26, shape: (t) => 1 + 0.015 * Math.sin(t * TAU * 13) });
  b.tube([hat(0.16, 0.01), hat(0.09, 0.15), hat(0.04, 0.26), hat(-0.012, 0.36)], straw(0x7a6434), { sides: 26 });
  // Scarf.
  b.bind(Bone.neck);
  for (let k = 0; k < 3; k++) b.tube(Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * TAU;
    return { c: V(Math.sin(a) * (0.092 - k * 0.008), 1.478 + k * 0.034 + 0.008 * Math.sin(a * 2 + k), Math.cos(a) * (0.092 - k * 0.006) + 0.004), rx: 0.024, rz: 0.024 };
  }), cloth(k % 2 ? 0xa8342a : 0xc04a34), { sides: 7, side: UP });
  face(b, skin, { head: [1.04, 0.92, 1], eye: 1.26, nose: 0.78, brows: 1.0, neck: 0.72, age: 0.05, stern: -0.9, soft: true, lips: 0xa8604c });
  b.bind(Bone.head);
  b.blob(V(0, 1.694, -0.01), V(0.084, 0.082, 0.096), { color: 0x6a5a4c, mat: Mat.skin }, 12, (n) => (n.z > 0.3 && n.y < 0.5 ? 0.86 : 1));
  // Beads round the right hand.
  b.bind(Bone.handR);
  const w = at(REST.wrist, -1);
  for (let i = 0; i < 12; i++) b.blob(V(w.x + Math.sin((i / 12) * TAU) * 0.035, w.y - 0.09 - Math.cos((i / 12) * TAU) * 0.07, w.z + 0.03), V(0.0085, 0.0085, 0.0085), { color: 0x6a2c1c, mat: Mat.wood, gloss: 0.6 }, 4);
  return quiet(b, [tail(Bone.neck, V(-0.06, 1.49, -0.08), V(-0.3, -0.6, -1), 0.52, 0.075, 0xc04a34, 0.75), tail(Bone.neck, V(-0.03, 1.49, -0.09), V(0.1, -0.7, -1), 0.4, 0.07, 0xa8342a, 0.75)], 'pray', 'free', 0.9, 0.86);
}

/** Sada, who has seen worse: tiny, bent, white hair, a patched shawl and a stick. */
function buildSada(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xbc8e68);
  const dark = cloth(0x4a4a58, 3);
  robe(b, dark, cloth(0xa89c88), 1, 1.12);
  sleeves(b, dark, { to: 1.5, wide: 1.1, loose: 0.6 });
  arms(b, skin, 0.78, undefined, 0.28);
  hands(b, skin, 0.9);
  skirt(b, dark, 0.14, 0.08, { wide: 1.04, trim: cloth(0x7a8a6a) });
  legs(b, dark, cloth(0x9a9080), { wide: 0.85 });
  shawl(b, cloth(0x7a8a6a, 1), cloth(0xc8bc98), 0.36);
  b.bind(Bone.chest);
  for (const [a, y, c] of [[0.5, 1.22, 0xa84a34], [-0.9, 1.18, 0x3a5a8a], [2.6, 1.25, 0xc89a3c], [3.7, 1.14, 0x8a4a6a]] as const) b.sheet(2, 2, 0.1, 0.1, (u, v) => V(Math.sin(a + (u - 0.5) * 0.36) * 0.283, y + (v - 0.5) * 0.1, Math.cos(a + (u - 0.5) * 0.36) * 0.21), cloth(c, 1), undefined, () => 0.3);
  face(b, skin, { head: [0.98, 0.96, 1], eye: 0.88, slant: -0.14, full: 0.8, neck: 0.76, soft: true, age: 1, stern: -0.6, lips: 0x8c5648, brow: 0xe0dcd0, nose: 1.1 });
  hairCap(b, 0xdcd8cc, 1.02, 0.55);
  b.blob(V(0, 1.7, -0.115), V(0.042, 0.042, 0.034), fur(0xd0ccc0), 9);
  b.bind(Bone.weapon);
  b.tube([[-1.02, 0, 0], [-0.6, 0.012, 0.006], [-0.2, -0.008, 0], [0.1, 0.006, -0.004], [0.22, 0.03, 0.01], [0.26, 0.075, 0.012], [0.22, 0.11, 0.01]].map(([y, x, z]) => ({ c: V(x!, y!, z!), rx: 0.017, rz: 0.017 })), { color: 0x6a4a30, mat: Mat.bark }, { sides: 8, capStart: true, capEnd: true });
  return quiet(b, [tail(Bone.chest, V(0.05, 1.42, 0.17), V(0.1, -1, 0.3), 0.3, 0.05, 0xc8bc98, 0.5)], 'staff', 'free', 0.82, 1.02);
}

/** Mio, nine years old: red dress, two buns with bells, a wooden bird she will not let go of. */
function buildMio(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xd8a67c);
  const red = cloth(0xb83a34, 1);
  robe(b, red, cloth(0xf0e8d8), 0.9, 0.95);
  sleeves(b, red, { to: 1.2, wide: 1.35, loose: 0.9, cuff: cloth(0xd8a23a) });
  arms(b, skin, 0.78, undefined, 0.28);
  hands(b, skin, 0.9);
  skirt(b, red, 0.5, 0.095, { wide: 0.92, trim: cloth(0xd8a23a) });
  bareLegs(b, skin, 0.86);
  belt(b, cloth(0xe0a83c), 1.03, 0.12, 0.92);
  knot(b, V(0, 1.06, -0.16), { bones: [Bone.hips] }, cloth(0xe0a83c), 0.1);
  // The bird.
  b.bind(Bone.handR);
  const w = at(REST.wrist, -1);
  const bird: Paint = { color: 0xd8b070, mat: Mat.wood };
  b.blob(V(w.x, w.y - 0.11, w.z + 0.045), V(0.03, 0.028, 0.055), bird, 8);
  b.blob(V(w.x, w.y - 0.085, w.z + 0.095), V(0.02, 0.02, 0.022), bird, 7);
  b.tube([{ c: V(w.x, w.y - 0.085, w.z + 0.112), rx: 0.007, rz: 0.007 }, { c: V(w.x, w.y - 0.09, w.z + 0.138), rx: 0.001, rz: 0.001 }], { color: 0xc04a2c, mat: Mat.wood }, { sides: 5 });
  for (const s of [1, -1]) b.sheet(2, 2, 0.05, 0.08, (u, v) => V(w.x + s * (0.025 + 0.05 * v), w.y - 0.1 + 0.035 * v, w.z + 0.02 + u * 0.05), { color: 0xc04a2c, mat: Mat.wood });
  b.place(new THREE.Matrix4().makeTranslation(0, 1.56, 0).scale(V(1.2, 1.16, 1.2)).multiply(new THREE.Matrix4().makeTranslation(0, -1.56, 0)));
  face(b, skin, { head: [1.05, 0.91, 1], eye: 1.3, nose: 0.74, brows: 0.8, neck: 0.7, soft: true, lips: 0xc06a56, age: 0, stern: -0.8 });
  hairCap(b, 0x1a1310, 1.02, 0.18);
  for (const s of [1, -1]) {
    b.blob(V(0.078 * s, 1.765, -0.03), V(0.036, 0.036, 0.036), fur(0x1a1310), 9);
    b.tube([{ c: V(0.055 * s, 1.75, -0.02), rx: 0.024, rz: 0.024 }, { c: V(0.062 * s, 1.757, -0.022), rx: 0.024, rz: 0.024 }], cloth(0xe0a83c), { sides: 9 });
    b.blob(V(0.094 * s, 1.722, -0.012), V(0.012, 0.012, 0.012), iron(0xe8c050, 0.9), 6);
  }
  // Fringe, cut straight with a kitchen knife.
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 1.7;
    b.tube([{ c: V(Math.sin(a) * 0.082, 1.75, Math.cos(a) * 0.088), rx: 0.013, rz: 0.006 }, { c: V(Math.sin(a) * 0.086, 1.703, Math.cos(a) * 0.1), rx: 0.013, rz: 0.005 }], fur(0x1a1310), { sides: 5, side: V(Math.cos(a), 0, -Math.sin(a)), capEnd: true });
  }
  b.place(null);
  return quiet(b, [tail(Bone.hips, V(0.05, 1.06, -0.18), V(0.3, -1, -0.5), 0.4, 0.07, 0xe0a83c, 0.75), tail(Bone.hips, V(-0.05, 1.06, -0.18), V(-0.3, -1, -0.5), 0.36, 0.07, 0xc88c2c, 0.75)], 'small', 'free', 0.7, 0.96);
}

/** Jiro, fisherman: sunburnt arms, twisted headband, his net over one shoulder and floats down his back. */
function buildJiro(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0x9c6840);
  const white = cloth(0xb8b4a4);
  robe(b, white, cloth(0x2f4488), 1.02);
  arms(b, skin, 1.08);
  sleeves(b, white, { to: 0.3, wide: 1.12 });
  hands(b, skin);
  skirt(b, white, 0.78, 0.04, { trim: cloth(0x2f4488) });
  bareLegs(b, skin, 1.05);
  belt(b, cloth(0x2f4488), 1.0, 0.07);
  coil(b, 0.28, straw(0xb8985c));
  // The net: a roll over the left shoulder, front to back, with cork floats.
  b.bind(Bone.chest);
  const over = new THREE.CatmullRomCurve3([V(-0.13, 1.0, 0.17), V(0.02, 1.2, 0.2), V(0.13, 1.42, 0.15), V(0.165, 1.54, 0.0), V(0.13, 1.42, -0.16), V(0.02, 1.18, -0.21), V(-0.1, 0.94, -0.2)]);
  b.tube(Array.from({ length: 23 }, (_, i) => ({ c: over.getPoint(i / 22), rx: 0.062 + 0.012 * Math.sin(i * 1.9), rz: 0.045 + 0.008 * Math.sin(i * 2.7) })), straw(0x8a8a6a), { sides: 10, side: V(1, 0, 0), capStart: true, capEnd: true, shape: (t) => 1 + 0.12 * Math.sin(t * TAU * 5) });
  for (let i = 0; i < 9; i++) {
    const p = over.getPoint(0.1 + i * 0.1);
    b.blob(p.clone().add(V(0.05 * (i % 2 ? 1 : -1), 0.01, p.z > 0 ? 0.045 : -0.045)), V(0.026, 0.026, 0.022), { color: i % 2 ? 0xc8683a : 0xd8a860, mat: Mat.wood }, 7);
  }
  // Loose end of it, swinging behind his knee.
  for (let i = 0; i < 6; i++) b.tube([{ c: V(-0.16 + i * 0.026, 0.98, -0.2), rx: 0.008, rz: 0.008 }, { c: V(-0.2 + i * 0.034, 0.75, -0.23), rx: 0.007, rz: 0.007 }, { c: V(-0.19 + i * 0.03, 0.52 + 0.04 * (i % 3), -0.21), rx: 0.004, rz: 0.004 }], straw(0x8a8a6a), { sides: 4, sway: (t) => t });
  face(b, skin, { head: [1.0, 1.04, 1], eye: 1.02, slant: -0.03, nose: 1.12, brows: 1.25, neck: 1.1, age: 0.25, stern: -0.2, stubble: 0x7a5034, broad: 1.03, iris: 0x2a1c14 });
  hairCap(b, 0x18120f, 1, 0.5);
  for (let i = 0; i < 9; i++) {
    const a = 2 + i * 0.29;
    b.tube([{ c: V(Math.sin(a) * 0.07, 1.74, Math.cos(a) * 0.08 - 0.01), rx: 0.022, rz: 0.018 }, { c: V(Math.sin(a) * 0.125, 1.75 + 0.02 * (i % 2), Math.cos(a) * 0.135 - 0.01), rx: 0.003, rz: 0.003 }], fur(0x18120f), { sides: 5 });
  }
  // Two cloths twisted into one.
  for (const o of [0, Math.PI]) b.tube(Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * TAU;
    const k = a * 7 + o;
    return { c: V(Math.sin(a) * (0.098 + 0.009 * Math.cos(k)), 1.728 + 0.011 * Math.sin(k), Math.cos(a) * (0.114 + 0.009 * Math.cos(k)) - 0.006), rx: 0.011, rz: 0.011 };
  }), cloth(o ? 0x2f4488 : 0xe8e0cc), { sides: 5, side: UP });
  knot(b, V(0.03, 1.735, 0.12), { bones: [Bone.head] }, cloth(0xe8e0cc), 0.03);
  return quiet(b, [tail(Bone.hips, V(-0.04, 1.0, -0.15), V(-0.2, -1, -0.4), 0.3, 0.05, 0x2f4488, 0.6)], 'bound', 'free', 1.0, 1.02);
}

/** Goro, rower: a big man out of the belly of a ship, with the iron still on his wrists. */
function buildGoro(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa0683e);
  bareTorso(b, [[0.9, 0.185, 0.156], [1.02, 0.18, 0.156], [1.15, 0.186, 0.152], [1.3, 0.222, 0.165], [1.38, 0.216, 0.146], [1.45, 0.14, 0.104], [1.5, 0.082, 0.074]], skin);
  // The marks of the bench.
  b.bind(Bone.chest);
  for (let i = 0; i < 4; i++) b.tube([{ c: V(-0.12 + i * 0.02, 1.4 - i * 0.07, -0.165 - (i === 1 ? 0.006 : 0)), rx: 0.004, rz: 0.004 }, { c: V(0.02 + i * 0.02, 1.34 - i * 0.07, -0.178), rx: 0.008, rz: 0.006 }, { c: V(0.13, 1.3 - i * 0.06, -0.155), rx: 0.003, rz: 0.003 }], { color: 0xc48460, mat: Mat.skin }, { sides: 5 });
  arms(b, skin, 1.36);
  hands(b, skin, 1.13);
  skirt(b, cloth(0x7a6a50, 3), 0.56, 0.055, { wide: 1.17, trim: cloth(0x4a3d2c) });
  bareLegs(b, skin, 1.22);
  belt(b, straw(0xb09654), 1.0, 0.055, 1.12);
  // Rag across one shoulder.
  strap(b, -1, cloth(0x8a4a34), 0.045, 0.024);
  // Shackles, and what is left of the chain between them.
  const rust = iron(0x7a6a60, 0.4);
  for (const s of [1, -1]) {
    limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR], [[1.74, 0.062], [1.76, 0.07], [1.9, 0.07], [1.92, 0.06]], rust, { sides: 12 });
    const w = at(REST.wrist, s);
    chain(b, [s > 0 ? Bone.foreL : Bone.foreR], [V(w.x, w.y + 0.02, w.z + 0.06), V(w.x - 0.03 * s, w.y - 0.08, w.z + 0.09), V(w.x - 0.05 * s, w.y - 0.22, w.z + 0.08)], 7, rust, 0.022);
  }
  face(b, skin, { head: [1.05, 1.0, 1.03], eye: 0.92, slant: -0.05, brows: 1.5, neck: 1.35, age: 0.6, stern: 0.1, broad: 1.18, nose: 1.3, bent: 0.8, stubble: 0x7c5236, scars: [[[-0.05, 1.68], [-0.046, 1.65], [-0.05, 1.62]]] });
  b.bind(Bone.head);
  b.blob(V(0, 1.7, -0.012), V(0.087, 0.082, 0.098), { color: 0x3a2a20, mat: Mat.skin }, 12, (n) => (n.z > 0.3 && n.y < 0.5 ? 0.86 : 1));
  b.tube([ring(1.712, 0.095, 0.112, -0.006), ring(1.728, 0.099, 0.115, -0.006), ring(1.75, 0.092, 0.107, -0.006)], cloth(0x8a4a34), { sides: 20 });
  bottle(b, 0.62, { color: 0xb06a34, mat: Mat.wood, gloss: 0.4 }, cloth(0x8a4a34), 0.87);
  return quiet(b, [tail(Bone.head, V(-0.02, 1.72, -0.12), V(-0.3, -0.6, -1), 0.3, 0.05, 0x8a4a34, 0.8), tail(Bone.hips, V(0.1, 0.99, 0.17), V(0.1, -1, 0.3), 0.34, 0.06, 0x7a6a50, 0.6)], 'bound', 'free', 1.13, 1.22);
}

/** One of the thirty-one: what is left of a corporal's armour, his bedroll, and a back that stays straight. */
function buildHeizo(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb07c54);
  const blue = cloth(0x3c4a6e);
  robe(b, blue, cloth(0xc8c0a8), 1.04);
  arms(b, skin, 1.12, undefined, 0.28);
  sleeves(b, blue, { to: 0.72, wide: 1.1, loose: 0.3 });
  hands(b, skin);
  skirt(b, blue, 0.34, 0.09, { split: 0.3 });
  legs(b, cloth(0x2c3048), straw(0x9a8250), { wide: 1.05, wrap: cloth(0xa89c80) });
  belt(b, cloth(0x8c3a2c), 1.0, 0.07);
  // Half a breastplate, held by one cord.
  b.tube([ring(1.06, 0.19, 0.162), ring(1.18, 0.192, 0.166), ring(1.32, 0.212, 0.172), ring(1.42, 0.186, 0.134)].map((r) => ({ ...r, skin: { bones: [Bone.chest] } })), { color: 0x4a3a34, mat: Mat.armour, gloss: 0.4, variant: 1 }, { sides: 26, arc: [-0.3, 0.55] });
  strap(b, 1, cloth(0x8c3a2c), 0.016);
  shoulders(b, { color: 0x4a3a34, mat: Mat.armour, gloss: 0.4, variant: 1 }, 0.2, 0.3, 0.1, [1, -1]);
  // His bedroll, tied across the back.
  b.bind(Bone.chest);
  const roll = (x: number, r: number) => ({ c: V(x * 1.15, 1.44 + x * 0.22, -0.24), rx: r, rz: r });
  b.tube([roll(-0.4, 0.05), roll(-0.38, 0.085), roll(-0.12, 0.092), roll(0.12, 0.092), roll(0.38, 0.085), roll(0.4, 0.05)], straw(0xa8925a), { sides: 14, capStart: true, capEnd: true });
  for (const x of [-0.2, 0.2]) b.tube([roll(x - 0.014, 0.1), roll(x + 0.014, 0.1)], cloth(0x8c3a2c), { sides: 14 });
  face(b, skin, { head: [0.97, 1.06, 1], eye: 0.98, slant: 0.05, brows: 1.3, age: 0.45, stern: 0.25, broad: 1.06, nose: 1.05, stubble: 0x7a5236, scars: [[[0.02, 1.7], [0.045, 1.67], [0.05, 1.63]]] });
  hairCap(b, 0x1a1412, 1, 0.45);
  b.tube([ring(1.705, 0.094, 0.11, -0.004), ring(1.74, 0.096, 0.112, -0.004), ring(1.768, 0.082, 0.098, -0.008)], cloth(0xd8ccb0), { sides: 20 });
  b.tube([{ c: V(0, 1.77, -0.06), rx: 0.026, rz: 0.024 }, { c: V(0, 1.84, -0.07), rx: 0.03, rz: 0.028 }, { c: V(0, 1.87, -0.03), rx: 0.012, rz: 0.012 }], fur(0x1a1412), { sides: 9, capEnd: true });
  return quiet(b, [tail(Bone.head, V(0.05, 1.73, -0.11), V(0.4, -0.5, -1), 0.26, 0.045, 0xd8ccb0, 0.7), tail(Bone.hips, V(-0.12, 0.98, 0.16), V(-0.1, -1, 0.3), 0.32, 0.055, 0x8c3a2c, 0.6)], 'stand', 'free', 1.04, 1.06);
}

/** Another of them, as wide as a door, under a cape of straw. */
function buildDenzo(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0x9a6642);
  const grey = cloth(0x6a6258);
  robe(b, grey, cloth(0x4a4238), 1.2, 1.2);
  arms(b, skin, 1.4);
  hands(b, skin, 1.14);
  skirt(b, grey, 0.66, 0.05, { wide: 1.2, trim: cloth(0x3a342c) });
  bareLegs(b, skin, 1.25);
  belt(b, straw(0xb09654), 1.0, 0.06, 1.2);
  shawl(b, straw(0xa89050), straw(0x86703c), 0.42, 1.28);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    b.bind(Bone.chest);
    b.tube([{ c: V(Math.sin(a) * 0.35, 1.0, Math.cos(a) * 0.25), rx: 0.018, rz: 0.01 }, { c: V(Math.sin(a) * 0.38, 0.82 + 0.05 * (i % 3), Math.cos(a) * 0.28), rx: 0.004, rz: 0.004 }], straw(i % 2 ? 0xb89c5a : 0x927a42), { sides: 4, sway: (t) => t * 0.7 });
  }
  face(b, skin, { head: [1.08, 0.97, 1.03], eye: 0.9, brows: 1.6, neck: 1.3, age: 0.5, stern: 0.05, broad: 1.22, nose: 1.25, beard: 0x241a14, iris: 0x2a1c12 });
  // Shaved, but not lately.
  b.bind(Bone.head);
  b.blob(V(0, 1.7, -0.012), V(0.088, 0.084, 0.099), { color: 0x4a3628, mat: Mat.skin }, 12, (n) => (n.z > 0.3 && n.y < 0.5 ? 0.86 : 1));
  return quiet(b, [tail(Bone.hips, V(0.08, 0.98, 0.2), V(0.1, -1, 0.3), 0.3, 0.05, 0xb09654, 0.6)], 'folded', 'free', 1.1, 1.2);
}

/** The youngest of them. Somebody else's helmet, and a stick he calls a spear. */
function buildMatsu(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xc08c62);
  const sand = cloth(0xa08a5c, 2);
  robe(b, sand, cloth(0x6e2f28), 0.92, 0.94);
  arms(b, skin, 0.94, undefined, 0.28);
  sleeves(b, sand, { to: 0.45, wide: 1.05 });
  hands(b, skin);
  skirt(b, sand, 0.72, 0.03, { wide: 0.94, trim: cloth(0x6e2f28) });
  bareLegs(b, skin, 0.92);
  belt(b, cloth(0x6e2f28), 1.0, 0.06, 0.94);
  pouch(b, 0.7, 0.05, leather(0x6a4a2c), leather(0x523820), iron(0x9a8a60, 0.5));
  face(b, skin, { head: [0.95, 1.0, 1], eye: 1.18, brows: 0.95, neck: 0.8, age: 0.05, stern: -0.3, broad: 0.94, nose: 0.9, iris: 0x33241a });
  hairCap(b, 0x17110e, 1, 0.75);
  // A wide iron hat, too big for him.
  b.bind(Bone.head);
  b.tube([ring(1.715, 0.235, 0.25, 0), ring(1.735, 0.21, 0.225, 0), ring(1.8, 0.12, 0.13, -0.004), ring(1.85, 0.03, 0.03, -0.006)], iron(0x4e5058, 0.5), { sides: 24, capEnd: true });
  b.tube([ring(1.712, 0.238, 0.253, 0), ring(1.722, 0.242, 0.257, 0)], iron(0xa08848, 0.5), { sides: 24 });
  // The stick stands on the ground beside him.
  b.bind(Bone.handR);
  const at0 = at(REST.wrist, -1);
  pole(b, V(at0.x, at0.y - 0.9, at0.z + 0.03), V(at0.x, at0.y + 1.0, at0.z + 0.03), 0.015, wood);
  return quiet(b, [tail(Bone.hips, V(-0.1, 0.98, 0.15), V(-0.1, -1, 0.3), 0.3, 0.05, 0x6e2f28, 0.6)], 'staff', 'free', 0.92, 0.92);
}

/** Nagi, who dives for shells: white cloth, wet hair in a towel, a float on a rope and a flat iron in her belt. */
function buildNagi(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb07a50);
  const white = cloth(0xb9c0be);
  const sea = cloth(0x2f7f8c, 1);
  robe(b, white, sea, 0.92, 0.94);
  sleeves(b, white, { to: 0.9, wide: 1.05, loose: 0.4, cuff: sea });
  arms(b, skin, 0.92, undefined, 0.5);
  hands(b, skin, 0.94);
  skirt(b, white, 0.74, 0.05, { wide: 0.96, trim: sea });
  bareLegs(b, skin, 0.94);
  belt(b, sea, 1.0, 0.07, 0.94);
  knot(b, V(0.05, 1.0, 0.16), { bones: [Bone.hips] }, sea, 0.06);
  coil(b, 0.4, { color: 0xc8b078, mat: Mat.straw }, 0.085, 0.92);
  // The iron for the shells.
  b.bind(Bone.hips);
  b.box(V(-0.16, 0.95, 0.1), V(0.018, 0.13, 0.006), iron(0x9aa6b0, 0.8));
  // A float as big as a head, carried on the back in a net.
  b.bind(Bone.chest);
  b.blob(V(0.05, 1.24, -0.33), V(0.2, 0.2, 0.2), { color: 0xd8772c, mat: Mat.wood, gloss: 0.5 }, 16);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    b.tube(Array.from({ length: 13 }, (_, i) => ({ c: V(0.05 + Math.cos(a) * Math.sin((i / 12) * TAU) * 0.208, 1.24 + Math.cos((i / 12) * TAU) * 0.208, -0.33 + Math.sin(a) * Math.sin((i / 12) * TAU) * 0.208), rx: 0.006, rz: 0.006 })), straw(0xe0d0a0), { sides: 4, side: V(-Math.sin(a), 0, Math.cos(a)) });
  }
  strap(b, 1, straw(0xc8b078), 0.012);
  strap(b, -1, straw(0xc8b078), 0.012);
  necklace(b, 9, { color: 0xf0ece0, mat: Mat.steel, gloss: 0.9 }, 0.012, 1.36);
  face(b, skin, { head: [0.99, 1, 1], eye: 1.14, slant: 0.04, nose: 0.92, brows: 1, neck: 0.86, soft: true, lips: 0xa85c48, age: 0.15, stern: -0.1 });
  b.bind(Bone.head);
  // The towel: wound once, and tied over the brow.
  b.tube([ring(1.69, 0.1, 0.117, -0.004), ring(1.74, 0.106, 0.121, -0.008), ring(1.79, 0.086, 0.099, -0.014), ring(1.822, 0.036, 0.044, -0.018), ring(1.826, 0.004, 0.004, -0.018)], white, { sides: 22, shape: (t, a) => 1 + 0.03 * Math.sin(t * TAU * 5 + a * 7) });
  for (const s of [1, -1]) b.tube([{ c: V(0.01 * s, 1.735, 0.115), rx: 0.016, rz: 0.012 }, { c: V(0.05 * s, 1.765, 0.128), rx: 0.024, rz: 0.012 }, { c: V(0.085 * s, 1.75, 0.12), rx: 0.004, rz: 0.004 }], sea, { sides: 6 });
  return quiet(b, [
    tail(Bone.head, V(0.02, 1.7, -0.115), V(0.1, -1, -0.6), 0.56, 0.05, 0x14100e, 0.7, Mat.hair), tail(Bone.head, V(-0.03, 1.7, -0.115), V(-0.15, -1, -0.6), 0.5, 0.05, 0x1c1614, 0.7, Mat.hair),
    tail(Bone.hips, V(0.05, 0.98, 0.17), V(0.1, -1, 0.4), 0.3, 0.05, 0x2f7f8c, 0.6),
  ], 'plain', 'free', 0.95, 0.93);
}

/** Gonza, mason: he built the wall and will build it again. Apron, dust, a hammer as long as an arm. */
function buildGonza(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa87048);
  const dust = cloth(0x9a8f7c, 2);
  const hide = leather(0x6e4426);
  bareTorso(b, [[0.92, 0.184, 0.17], [1.04, 0.186, 0.172], [1.18, 0.192, 0.166], [1.31, 0.208, 0.164], [1.41, 0.194, 0.138], [1.46, 0.124, 0.1], [1.5, 0.086, 0.08]], skin, 0.7);
  arms(b, skin, 1.3);
  torso(b, [[0.96, 0.196, 0.184], [1.1, 0.196, 0.184], [1.24, 0.206, 0.182], [1.36, 0.212, 0.168]], dust, 26, 2.5, (t) => (Math.abs(t - 0.25) < 0.09 ? 0.9 : 1));
  hands(b, skin, 1.16);
  skirt(b, dust, 0.7, 0.05, { wide: 1.1 });
  apron(b, hide, cloth(0x4a2c18), 0.5, 0.36, 0.2);
  legs(b, cloth(0x5a5348), straw(0xa58a52), { wide: 1.05, wrap: cloth(0xc4b89c) });
  belt(b, cloth(0xb04a2c), 1.0, 0.09, 1.12);
  ties(b, 'arm', [[1.7, 0.056], [1.84, 0.053]], cloth(0xc4b89c), 0.07);
  // A squared stone on his back. He says it helps him think.
  b.bind(Bone.chest);
  b.box(V(0, 1.3, -0.33), V(0.27, 0.15, 0.12), { color: 0xa4a49c, mat: Mat.rock, gloss: 0.1 });
  for (const x of [-0.15, 0.15]) b.box(V(x, 1.3, -0.33), V(0.014, 0.158, 0.128), straw(0xc8b078));
  for (const s of [1, -1]) strap(b, s, straw(0xc8b078), 0.014);
  // Chisels in the belt, and a line on a reel.
  b.bind(Bone.hips);
  for (let i = 0; i < 4; i++) b.box(V(0.1 + i * 0.026, 0.97 + (i % 2) * 0.02, 0.17 - i * 0.012), V(0.007, 0.075, 0.007), iron(0xa8b0ba, 0.7));
  b.tube([{ c: V(-0.19, 0.93, 0.08), rx: 0.05, rz: 0.05, dir: V(-1, 0, 0) }, { c: V(-0.225, 0.93, 0.08), rx: 0.05, rz: 0.05, dir: V(-1, 0, 0) }], cloth(0xd83a2a), { sides: 12, capStart: true, capEnd: true, side: V(0, 1, 0) });
  face(b, skin, { head: [1.08, 0.97, 1.03], eye: 0.92, slant: -0.06, brows: 1.7, brow: 0xb8b0a0, neck: 1.25, broad: 1.15, nose: 1.4, moustache: 0xb8b0a0, beard: 0xc4bcac, age: 0.85, stern: 0.1 });
  b.bind(Bone.head);
  b.tube([ring(1.695, 0.106, 0.121, -0.002), ring(1.735, 0.107, 0.12, -0.004)], cloth(0xb04a2c), { sides: 24, shape: (t, a) => 1 + 0.03 * Math.sin(t * TAU * 9 + a * 6) });
  for (const s of [1, -1]) b.blob(V(0.09 * s, 1.67, -0.03), V(0.022, 0.05, 0.05), fur(0xb8b0a0), 8);
  // The hammer: he leans on it.
  b.bind(Bone.weapon);
  pole(b, V(0, -0.92, 0), V(0, 0.24, 0), 0.019, { color: 0x8a6238, mat: Mat.wood, gloss: 0.3 });
  b.box(V(0, -0.94, 0), V(0.062, 0.062, 0.13), iron(0x7c848e, 0.6));
  for (const s of [1, -1]) b.box(V(0, -0.94, s * 0.13), V(0.068, 0.068, 0.012), iron(0xb0b8c2, 0.8));
  return quiet(b, [tail(Bone.head, V(0.03, 1.71, -0.12), V(0.3, -0.7, -1), 0.26, 0.05, 0xb04a2c, 0.75), tail(Bone.hips, V(-0.09, 0.98, -0.18), V(-0.1, -1, -0.3), 0.36, 0.07, 0xb04a2c, 0.55)], 'staff', 'free', 0.98, 1.16);
}

/** Dol, who was taken along to feed the horses: a tall felt hat, a quilted coat too big for him, bridles over the shoulder. */
function buildDol(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xcf9a6e);
  const coat = cloth(0x8a4a30, 2);
  const cream = cloth(0xe6d8b4);
  const hide = leather(0x5a3a22);
  robe(b, coat, cream, 1.02, 1.04);
  sleeves(b, coat, { to: 1.86, wide: 1.12, loose: 0.3, cuff: fur(0xd8c8a4) });
  hands(b, skin, 0.92);
  skirt(b, coat, 0.44, 0.1, { trim: fur(0xd8c8a4), wide: 1.04 });
  legs(b, cream, hide, { boot: true, wide: 0.92 });
  belt(b, cloth(0x3c6e54), 1.02, 0.1, 1.02);
  knot(b, V(-0.07, 1.02, 0.16), { bones: [Bone.hips] }, cloth(0x3c6e54), 0.07);
  // Quilting: rows of stitches all round.
  for (const y of [1.1, 1.18, 1.26, 1.34]) band(b, y, 0.166 + (y - 1.1) * 0.09, 0.138 + (y - 1.1) * 0.05, 0.008, cream, 2);
  // Three bridles over one shoulder, and a nose bag full of oats.
  for (let k = 0; k < 3; k++) strap(b, 1, leather(k === 1 ? 0x9a6a3a : 0x4a2c18), 0.012 + k * 0.004);
  b.bind(Bone.hips);
  for (let k = 0; k < 3; k++) b.tube(Array.from({ length: 11 }, (_, i) => {
    const a = (i / 10) * TAU;
    return { c: V(-0.17 - k * 0.016, 0.88 + Math.cos(a) * (0.09 + k * 0.014), 0.02 + Math.sin(a) * (0.06 + k * 0.01)), rx: 0.007, rz: 0.007 };
  }), k === 1 ? iron(0xb0b8c2, 0.8) : hide, { sides: 5, side: V(1, 0, 0) });
  pouch(b, 0.1, 0.085, cream, hide, iron(0xb8903c, 0.7), 0.88, 0.19);
  face(b, skin, { head: [1.0, 0.98, 1], eye: 1.16, slant: 0, brows: 1.15, nose: 0.92, neck: 0.8, age: 0.08, stern: -0.6, soft: true, lips: 0xa8604c });
  hairCap(b, 0x18120e, 1.02, 0.3);
  // The hat.
  b.bind(Bone.head);
  b.tube([ring(1.72, 0.18, 0.19, -0.004), ring(1.728, 0.15, 0.16, -0.004), ring(1.735, 0.1, 0.112, -0.004), ring(1.82, 0.09, 0.1, -0.004), ring(1.95, 0.074, 0.08, -0.004), ring(1.97, 0.06, 0.066, -0.004), ring(1.972, 0.004, 0.004, -0.004)], fur(0x2c2824), { sides: 26 });
  b.tube([ring(1.74, 0.102, 0.114, -0.004), ring(1.77, 0.099, 0.11, -0.004)], cloth(0x3c6e54), { sides: 22 });
  return quiet(b, [tail(Bone.head, V(0.07, 1.6, 0.05), V(0.1, -1, 0.1), 0.34, 0.02, 0x3c6e54, 0.7), tail(Bone.head, V(-0.07, 1.6, 0.05), V(-0.1, -1, 0.1), 0.34, 0.02, 0x3c6e54, 0.7), tail(Bone.hips, V(-0.07, 1.0, 0.17), V(-0.1, -1, 0.3), 0.4, 0.05, 0x3c6e54, 0.6)], 'small', 'free', 0.93, 0.97);
}

export const FOLK: Record<Folk, { name: string; build: () => Body }> = {
  tatsu: { name: 'Tatsu', build: buildTatsu },
  hana: { name: 'Hana', build: buildHana },
  rokuro: { name: 'Rokuro', build: buildRokuro },
  otsu: { name: 'Otsu', build: buildOtsu },
  chiyo: { name: 'Chiyo', build: buildChiyo },
  enshin: { name: 'Enshin', build: buildEnshin },
  kaku: { name: 'Kaku', build: buildKaku },
  sada: { name: 'Sada', build: buildSada },
  mio: { name: 'Mio', build: buildMio },
  jiro: { name: 'Jiro', build: buildJiro },
  goro: { name: 'Goro', build: buildGoro },
  heizo: { name: 'Heizo', build: buildHeizo },
  denzo: { name: 'Denzo', build: buildDenzo },
  matsu: { name: 'Matsu', build: buildMatsu },
  nagi: { name: 'Nagi', build: buildNagi },
  gonza: { name: 'Gonza', build: buildGonza },
  dol: { name: 'Dol', build: buildDol },
};
