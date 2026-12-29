import * as THREE from 'three';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import { at, blade, buildSwordsman, buildToma, face, fist, foot, limb, mix, plate, sheath, torso, V, type Body, type Lace } from './bodies';
import { MeshBuilder, type Paint, type Ring, type Skin } from './builder';
import { band, bedroll, bottle, buckle, chain, coil, cords, elbows, knees, knot, lacedWith, mirror, necklace, plaques, pouch, shins, studs, thighs, throat, ties } from './pieces';
import type { PoseName } from './poses';
import type { RibbonDef } from './ribbons';
import { Bone, REST } from './skeleton';

const cloth = (color: number, variant = 0): Paint => ({ color, mat: Mat.cloth, variant });
const fur = (color: number): Paint => ({ color, mat: Mat.hair });
const leather = (color: number): Paint => ({ color, mat: Mat.wood, gloss: 0.12 });
const lames = (color: number, gloss = 0.45, laced = 0): Paint => ({ color, mat: Mat.armour, gloss, variant: laced });
const iron = (color: number, gloss = 0.6): Paint => ({ color, mat: Mat.steel, gloss });
const skinOf = (color: number): Paint => ({ color, mat: Mat.skin, gloss: 0.06 });
const wood: Paint = { color: 0x7a5636, mat: Mat.wood };
const UP = V(0, 1, 0);

const ring = (y: number, rx: number, rz: number, z = 0, more: Partial<Ring> = {}): Ring => ({ c: V(0, y, z), rx, rz, dir: UP.clone(), ...more });

function sleeves(b: MeshBuilder, paint: Paint, o: { to?: number; wide?: number; cuff?: Paint; loose?: number } = {}): void {
  const to = o.to ?? 1.6;
  const w = o.wide ?? 1;
  for (const s of [1, -1]) {
    const pts = [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)];
    const bones: [number, number] = s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR];
    const rows: [number, number][] = [[-0.2, 0.055 * w], [0, 0.084 * w], [0.4, 0.08 * w]];
    if (to > 0.9) rows.push([0.9, 0.068 * w]);
    rows.push([to, (to > 0.9 ? 0.052 : 0.084) * w]);
    limb(b, pts, bones, rows, paint, { sides: 14, loose: (t) => t * (o.loose ?? 0.2) });
    if (o.cuff) limb(b, pts, bones, [[to - 0.12, 0.058 * w], [to + 0.05, 0.058 * w]], o.cuff, { sides: 12 });
  }
}

/** Bare skin or plain wrap from shoulder to wrist. */
function arms(b: MeshBuilder, paint: Paint, thick = 1): void {
  for (const s of [1, -1]) {
    limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR],
      [[-0.18, 0.045 * thick], [0, 0.068 * thick], [0.3, 0.064 * thick], [0.55, 0.061 * thick], [0.95, 0.045 * thick], [1.25, 0.05 * thick], [1.6, 0.041 * thick], [2, 0.03 * thick]], paint, { sides: 13 });
  }
}

function bracers(b: MeshBuilder, paint: Paint): void {
  for (const s of [1, -1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR], [[1.3, 0.052], [1.7, 0.046], [2, 0.039]], paint, { sides: 11 });
}

function hands(b: MeshBuilder, paint: Paint): void {
  for (const s of [1, -1]) fist(b, s, paint);
}

function legs(b: MeshBuilder, paint: Paint, shoe: Paint, o: { wide?: number; wrap?: Paint; boot?: boolean; flare?: number } = {}): void {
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
function skirt(b: MeshBuilder, paint: Paint, to: number, flare: number, o: { split?: number; trim?: Paint; from?: number; wide?: number } = {}): void {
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
    return ring(from + (to - from) * t, (0.178 + flare * t) * w, (0.146 + flare * 0.95 * t) * w, 0, { skin: skinAt(from + (to - from) * t, side) });
  });
  const fold = (t: number, a: number): number => 1 + 0.05 * a * Math.sin(t * TAU * 9);
  // Angles are measured from the left side (+x) toward the front (+z), so the opening sits at a quarter turn.
  const halves: [number, [number, number]][] = gap ? [[1, [-0.25, 0.25 - gap]], [-1, [0.25 + gap, 0.75]]] : [[0, [0, 1]]];
  for (const [side, arc] of halves) {
    b.tube(rows(side), paint, { sides: gap ? 16 : 30, arc, shape: fold, sway: (t) => t * t * 1.1 });
    if (o.trim) {
      const last = rows(side).slice(-1)[0]!;
      const edge = [{ ...last, c: last.c.clone().add(V(0, 0.05, 0)), rx: last.rx + 0.004, rz: last.rz + 0.004 }, { ...last, rx: last.rx + 0.008, rz: last.rz + 0.008 }];
      b.tube(edge, o.trim, { sides: gap ? 16 : 30, arc, shape: (t) => fold(t, 1), sway: () => 1.1 });
    }
  }
}

function belt(b: MeshBuilder, paint: Paint, y = 1.0, tall = 0.07, w = 1): void {
  b.bind(Bone.hips);
  b.tube([ring(y - tall / 2, 0.187 * w, 0.154 * w), ring(y, 0.19 * w, 0.157 * w), ring(y + tall / 2, 0.186 * w, 0.153 * w)], paint, { sides: 22 });
}

function shoulders(b: MeshBuilder, paint: Paint, w: number, h: number, flare: number, sides = [1, -1], lace?: Lace): void {
  for (const s of sides) plate(b, V(0.235 * s, 1.495, 0), V(s, 0.1, 0), w, h, flare, paint, { bones: [s > 0 ? Bone.armL : Bone.armR, Bone.chest], weights: [0.62, 0.38] }, 0.2, lace);
}

/** Hair as a cap, with an optional fringe line lower on the forehead. */
function hairCap(b: MeshBuilder, color: number, size = 1, low = 0.3): void {
  b.bind(Bone.head);
  b.blob(V(0, 1.688, -0.014), V(0.09, 0.096, 0.102).multiplyScalar(size), { color, mat: Mat.hair, gloss: 0.3 }, 14, (n) => (n.z > 0.32 && n.y < low + 0.25 * Math.abs(n.x) ? 0.8 : 1) * (1 + 0.03 * Math.sin(n.x * 24 + n.z * 15)));
}

function strap(b: MeshBuilder, side: number, paint: Paint, r = 0.02): void {
  b.bind(Bone.chest);
  const p = (x: number, y: number, z: number): Ring => ({ c: V(x * side, y, z), rx: r, rz: 0.009 });
  b.tube([p(0.1, 1.5, -0.08), p(0.115, 1.5, 0.02), p(0.05, 1.38, 0.168), p(-0.09, 1.18, 0.168), p(-0.17, 1.1, 0.06), p(-0.13, 1.14, -0.13), p(0.02, 1.36, -0.168), p(0.1, 1.5, -0.08)], paint, { sides: 6, side: V(0, 0, 1) });
}

/** Straight shaft along the weapon, with a leaf-shaped point. */
function spear(b: MeshBuilder, down: number, up: number, tassel: number, tip = 0.3): void {
  b.bind(Bone.weapon);
  b.tube([{ c: V(0, -down, 0), rx: 0.013, rz: 0.013 }, { c: V(0, 0, 0), rx: 0.016, rz: 0.016 }, { c: V(0, up, 0), rx: 0.013, rz: 0.013 }], { color: 0x5b3c26, mat: Mat.wood }, { sides: 8, capStart: true });
  b.tube([{ c: V(0, up - 0.02, 0), rx: 0.02, rz: 0.02 }, { c: V(0, up + 0.05, 0), rx: 0.013, rz: 0.018 }, { c: V(0, up + 0.05 + tip * 0.3, 0), rx: 0.009, rz: 0.04 }, { c: V(0, up + 0.05 + tip, 0), rx: 0.002, rz: 0.003 }], { color: 0xd6dde6, mat: Mat.steel, gloss: 0.9 }, { sides: 8, side: V(1, 0, 0), capEnd: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    b.tube([{ c: V(Math.cos(a) * 0.014, up - 0.03, Math.sin(a) * 0.014), rx: 0.012, rz: 0.012 }, { c: V(Math.cos(a) * 0.055, up - 0.13, Math.sin(a) * 0.055), rx: 0.014, rz: 0.014 }, { c: V(Math.cos(a) * 0.045, up - 0.24, Math.sin(a) * 0.045), rx: 0.002, rz: 0.002 }], fur(tassel), { sides: 5 });
  }
}

function pointedHelmet(b: MeshBuilder, metal: Paint, edge: Paint, spike: number): void {
  b.bind(Bone.head);
  b.tube([ring(1.688, 0.104, 0.119, -0.004), ring(1.735, 0.103, 0.117, -0.004), ring(1.79, 0.083, 0.094, -0.004), ring(1.835, 0.045, 0.05, -0.004), ring(1.862, 0.018, 0.018, -0.004), ring(1.862 + spike, 0.005, 0.005, -0.004)], metal, { sides: 18, capEnd: true });
  b.tube([ring(1.68, 0.108, 0.123, -0.004), ring(1.71, 0.111, 0.126, -0.004)], edge, { sides: 20 });
}

/** Curtain of mail or cloth hanging from a helmet, open at the face. */
function neckGuard(b: MeshBuilder, paint: Paint, long: number, flare: number): void {
  b.bind(Bone.head);
  b.tube([ring(1.69, 0.106, 0.12, -0.006), ring(1.69 - long * 0.5, 0.115 + flare * 0.5, 0.128 + flare * 0.5, -0.012), ring(1.69 - long, 0.12 + flare, 0.134 + flare, -0.018)], paint, { sides: 22, arc: [0.36, 1.14] });
}

const quiet = (b: MeshBuilder, ribbons: RibbonDef[], idle: PoseName, walk: 'hilt' | 'free' | 'keep', scale: number, wide = 1): Body => ({ geometry: b.build(), ribbons, manner: { idle, walk, scale, wide } });
const tail = (bone: number, p: THREE.Vector3, out: THREE.Vector3, length: number, width: number, color: number, light = 0.7, mat: Paint['mat'] = Mat.cloth): RibbonDef => ({ bone, at: p, out, length, width, taper: 0.7, segments: Math.max(4, Math.round(length * 14)), color, mat, light });

/** Ise, diver: short and broad, white wrap, rope at the waist, knife. */
function buildIse(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa8714a);
  const white = cloth(0xc4bfb0);
  torso(b, [[0.92, 0.175, 0.145], [1.02, 0.166, 0.136], [1.14, 0.172, 0.14], [1.29, 0.194, 0.156], [1.4, 0.176, 0.12], [1.465, 0.1, 0.08], [1.495, 0.07, 0.064]], white, 24);
  b.bind(Bone.chest);
  for (const s of [1, -1]) b.tube([{ c: V(0.082 * s, 1.49, -0.05), rx: 0.02, rz: 0.012 }, { c: V(0.074 * s, 1.47, 0.05), rx: 0.022, rz: 0.012 }, { c: V(-0.02 * s, 1.35, 0.163), rx: 0.02, rz: 0.01 }], cloth(0x9f9888), { sides: 6, side: UP });
  arms(b, skin, 1.12);
  sleeves(b, white, { to: 0.62, wide: 1.16, loose: 0.6 });
  hands(b, skin);
  skirt(b, white, 0.62, 0.075, { wide: 1.04 });
  for (const s of [1, -1]) {
    limb(b, [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)], s > 0 ? [Bone.thighL, Bone.shinL] : [Bone.thighR, Bone.shinR], [[0.3, 0.088], [0.8, 0.076], [1, 0.064], [1.3, 0.068], [1.7, 0.046], [1.98, 0.038]], skin, { sides: 13 });
    foot(b, s, { color: 0xa58a52, mat: Mat.straw }, skin, false);
  }
  // Coil of rope, wound three times and hung at the right hip.
  b.bind(Bone.hips);
  for (let k = 0; k < 4; k++) b.tube([ring(0.985 + k * 0.028, 0.198, 0.166), ring(1.0 + k * 0.028, 0.212, 0.18), ring(1.013 + k * 0.028, 0.198, 0.166)], { color: k % 2 ? 0xa98a52 : 0xc0a066, mat: Mat.straw }, { sides: 20 });
  for (let k = 0; k < 4; k++) {
    const rows: Ring[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * TAU;
      rows.push({ c: V(-0.225 - k * 0.014, 0.87 + Math.cos(a) * (0.115 + k * 0.007), Math.sin(a) * (0.1 + k * 0.007)), rx: 0.015, rz: 0.015, dir: V(0, -Math.sin(a), Math.cos(a)) });
    }
    b.tube(rows, { color: k % 2 ? 0xa98a52 : 0xc6a76c, mat: Mat.straw }, { sides: 6 });
  }
  b.box(V(0.13, 0.99, 0.155), V(0.016, 0.075, 0.012), leather(0x3b2a1c));
  b.box(V(0.13, 1.09, 0.158), V(0.013, 0.05, 0.013), wood);
  face(b, skin, { soft: true, lips: 0x9c5442 });
  hairCap(b, 0x2a2320, 0.98);
  b.tube([ring(1.708, 0.094, 0.11, -0.006), ring(1.736, 0.094, 0.109, -0.006), ring(1.77, 0.07, 0.083, -0.01)], white, { sides: 20 });
  b.blob(V(0, 1.665, -0.115), V(0.045, 0.045, 0.036), fur(0x2a2320), 9);
  blade(b, { length: 0.2, width: 0.028, curve: 0.01, grip: 0.1, guard: 0.018, wrap: 0x6b4a30, metal: 0xc6ced8, bone: Bone.sheath });
  return quiet(b, [
    tail(Bone.head, V(0.03, 1.72, -0.11), V(0.3, -0.4, -1), 0.24, 0.036, 0xc4bfb0, 0.8), tail(Bone.head, V(-0.03, 1.72, -0.11), V(-0.3, -0.6, -1), 0.2, 0.034, 0xb5b0a2, 0.8),
    tail(Bone.hips, V(-0.23, 0.77, 0.02), V(-0.1, -1, 0), 0.34, 0.026, 0xb8985c, 0.35, Mat.straw),
  ], 'plain', 'free', 0.9, 1.17);
}

/** Seo-yun, shipwright: tall and lean, leather apron, high hair, long ruler on her back. */
function buildSeoyun(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xd2a077);
  const grey = cloth(0x7d8f8a);
  torso(b, [[0.9, 0.158, 0.128], [1.02, 0.142, 0.112], [1.15, 0.148, 0.116], [1.3, 0.174, 0.13], [1.4, 0.158, 0.106], [1.47, 0.092, 0.075], [1.5, 0.064, 0.06]], grey, 22);
  sleeves(b, grey, { to: 1.5, wide: 0.95, cuff: cloth(0xd9cfb8) });
  arms(b, skin, 0.86);
  hands(b, skin);
  legs(b, cloth(0x4a5350), cloth(0x8a7f68), { wide: 0.88, flare: 0.5 });
  // Apron: bib, straps and a long front panel.
  const hide = leather(0x9a5c2e);
  b.bind(Bone.chest);
  b.sheet(6, 6, 0.26, 0.34, (u, v) => V((0.5 - u) * -0.27 * (1 - v * 0.25), 1.06 + v * 0.34, 0.165 - 1.6 * ((u - 0.5) * 0.27) ** 2 - v * 0.012), hide, (_, v) => mix(Bone.spine, Bone.chest, v));
  for (const s of [1, -1]) b.tube([{ c: V(0.1 * s, 1.39, 0.14), rx: 0.015, rz: 0.007 }, { c: V(0.105 * s, 1.49, 0.02), rx: 0.015, rz: 0.007 }, { c: V(0.05 * s, 1.36, -0.137), rx: 0.015, rz: 0.007 }, { c: V(-0.08 * s, 1.08, -0.125), rx: 0.015, rz: 0.007 }], hide, { sides: 6, side: V(1, 0, 0) });
  b.sheet(8, 10, 0.4, 0.58, (u, v) => V((u - 0.5) * (0.34 + 0.1 * (1 - v)), 0.47 + v * 0.6, 0.158 + 0.06 * (1 - v) - 1.5 * ((u - 0.5) * 0.36) ** 2), hide, (u, v) => ({ bones: [Bone.hips, u > 0.5 ? Bone.thighL : Bone.thighR], weights: [0.35 + 0.65 * v, 0.65 * (1 - v)] }), (_, v) => (1 - v) * 0.5);
  belt(b, leather(0x4a2c18), 1.04, 0.045, 0.9);
  for (const [x, h, c] of [[0.09, 0.1, 0xb8bec6], [0.13, 0.13, 0x7a5636], [-0.11, 0.11, 0xb8bec6]] as const) b.box(V(x, 0.98, 0.15), V(0.011, h * 0.6, 0.009), { color: c, mat: c === 0x7a5636 ? Mat.wood : Mat.steel, gloss: 0.5 });
  // The ruler: longer than her back, marked in finger widths.
  b.bind(Bone.chest);
  const tilt = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.42);
  b.box(V(0.0, 1.36, -0.175), V(0.03, 0.62, 0.011), { color: 0xd9b878, mat: Mat.wood }, tilt);
  for (let i = -7; i <= 7; i++) b.box(V(0, 1.36, -0.175).add(V(0.012, i * 0.08, -0.012).applyQuaternion(tilt)), V(i % 2 ? 0.012 : 0.022, 0.006, 0.004), { color: 0x2a1c12, mat: Mat.wood }, tilt);
  strap(b, 1, leather(0x4a2c18), 0.014);
  face(b, skin, { soft: true, lips: 0xb0604e });
  hairCap(b, 0x17120f, 1, 0.42);
  b.tube([{ c: V(0, 1.77, -0.035), rx: 0.03, rz: 0.03 }, { c: V(0, 1.82, -0.055), rx: 0.02, rz: 0.02 }, { c: V(0, 1.87, -0.09), rx: 0.034, rz: 0.03 }, { c: V(0, 1.85, -0.15), rx: 0.03, rz: 0.026 }], fur(0x17120f), { sides: 10, capEnd: true });
  b.tube([{ c: V(0, 1.8, -0.045), rx: 0.027, rz: 0.027 }, { c: V(0, 1.83, -0.06), rx: 0.027, rz: 0.027 }], cloth(0xd06a2c), { sides: 9 });
  return quiet(b, [
    tail(Bone.head, V(0, 1.85, -0.15), V(0, -0.5, -1), 0.46, 0.055, 0x17120f, 0.75, Mat.hair), tail(Bone.head, V(0.015, 1.85, -0.15), V(0.3, -0.6, -1), 0.38, 0.045, 0x231b16, 0.75, Mat.hair),
    tail(Bone.hips, V(0.03, 1.03, -0.145), V(0.2, -1, -0.4), 0.36, 0.03, 0x4a2c18, 0.45),
  ], 'folded', 'free', 1.045, 0.93);
}

/** Kiku, messenger: small, a straw hat too big for her, a message tube across her back. */
function buildKiku(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xd0986c);
  const green = cloth(0x6f8f4a, 1);
  torso(b, [[0.9, 0.16, 0.134], [1.02, 0.148, 0.122], [1.15, 0.152, 0.124], [1.3, 0.17, 0.132], [1.4, 0.152, 0.106], [1.465, 0.09, 0.075], [1.495, 0.062, 0.058]], green, 20);
  sleeves(b, green, { to: 1.0, wide: 1.05, loose: 0.7 });
  arms(b, skin, 0.84);
  hands(b, skin);
  skirt(b, green, 0.6, 0.06, { wide: 0.95 });
  legs(b, cloth(0xb9a884), cloth(0xcfc4a8), { wide: 0.82, wrap: cloth(0xd8ccb0) });
  belt(b, cloth(0xc4502c), 1.02, 0.1, 0.92);
  // Lacquered tube, slung across.
  b.bind(Bone.chest);
  const a = V(0.2, 1.5, -0.165);
  const c = V(-0.23, 1.06, -0.165);
  b.tube([{ c: a, rx: 0.045, rz: 0.045 }, { c, rx: 0.045, rz: 0.045 }], { color: 0xb03a22, mat: Mat.armour, gloss: 0.7 }, { sides: 12, side: V(0, 0, 1), capStart: true, capEnd: true });
  for (const t of [0.0, 0.14, 0.86, 1]) b.tube([{ c: a.clone().lerp(c, Math.max(0, t - 0.02)), rx: 0.049, rz: 0.049 }, { c: a.clone().lerp(c, Math.min(1, t + 0.02)), rx: 0.049, rz: 0.049 }], iron(0xc79a3c), { sides: 12, side: V(0, 0, 1), capStart: true, capEnd: true });
  strap(b, 1, cloth(0x4a3524), 0.013);
  // A child's head is larger for her body.
  b.place(new THREE.Matrix4().makeTranslation(0, 1.56, 0).scale(V(1.14, 1.12, 1.14)).multiply(new THREE.Matrix4().makeTranslation(0, -1.56, 0)));
  face(b, skin, { soft: true, lips: 0xb8604c });
  hairCap(b, 0x241a15, 1, 0.25);
  for (const s of [1, -1]) b.tube([{ c: V(0.07 * s, 1.67, 0.03), rx: 0.022, rz: 0.018 }, { c: V(0.088 * s, 1.6, 0.03), rx: 0.017, rz: 0.014 }, { c: V(0.085 * s, 1.53, 0.035), rx: 0.004, rz: 0.004 }], fur(0x241a15), { sides: 6 });
  const straw: Paint = { color: 0xa88a48, mat: Mat.straw };
  const rim = (y: number, r: number): Ring => ring(y, r, r, -0.02, { dir: V(0, 1, 0.12) });
  b.tube([rim(1.655, 0.335), rim(1.7, 0.24), rim(1.757, 0.14), rim(1.8, 0.075), rim(1.825, 0.012)], straw, { sides: 28, shape: (t) => 1 + 0.018 * Math.sin(t * TAU * 11) });
  b.tube([rim(1.825, 0.012), rim(1.792, 0.075), rim(1.749, 0.14), rim(1.692, 0.24), rim(1.65, 0.335)], { ...straw, color: 0x6e5830 }, { sides: 28 });
  b.tube([rim(1.65, 0.333), rim(1.662, 0.34)], { ...straw, color: 0x8a6c34 }, { sides: 28 });
  b.place(null);
  return quiet(b, [
    tail(Bone.head, V(0.09, 1.66, 0.02), V(0.3, -1, 0), 0.24, 0.016, 0xc4502c, 0.8), tail(Bone.head, V(-0.09, 1.66, 0.02), V(-0.3, -1, 0), 0.24, 0.016, 0xc4502c, 0.8),
    tail(Bone.hips, V(-0.02, 1.02, -0.145), V(0, -1, -0.5), 0.34, 0.06, 0xc4502c, 0.65), tail(Bone.hips, V(0.04, 1.02, -0.145), V(0.3, -1, -0.5), 0.27, 0.055, 0xa84224, 0.65),
  ], 'small', 'free', 0.79, 0.98);
}

/** Full plate of the old kind: the skirt, sleeves and shins a complete armour has. */
function fullArmour(b: MeshBuilder, plates: Paint, under: Paint, cord: Paint, trim: Paint): void {
  const lace: Lace = { cord, edge: trim, n: 5 };
  torso(b, [[0.92, 0.17, 0.138], [1.05, 0.16, 0.13], [1.3, 0.19, 0.14], [1.42, 0.165, 0.11], [1.475, 0.1, 0.08], [1.505, 0.07, 0.064]], under, 20);
  torso(b, [[0.985, 0.176, 0.142], [1.05, 0.176, 0.142], [1.13, 0.184, 0.148], [1.22, 0.2, 0.158], [1.31, 0.215, 0.166], [1.38, 0.206, 0.152], [1.41, 0.18, 0.13]], plates, 30, 2.7);
  b.bind(Bone.chest);
  b.tube([ring(1.4, 0.186, 0.137), ring(1.425, 0.17, 0.122)], trim, { sides: 26 });
  sleeves(b, under, { to: 1.5, wide: 1.02 });
  cords(b, [[1.04, 0.178, 0.144], [1.13, 0.184, 0.148], [1.22, 0.2, 0.158], [1.31, 0.215, 0.166], [1.38, 0.206, 0.152]], [0.05, 0.11, 0.17, 0.33, 0.39, 0.45, 0.56, 0.64, 0.72, 0.8, 0.88, 0.95], cord, 0.02, 2.7);
  band(b, 1.045, 0.182, 0.148, 0.03, trim, 2.7);
  bracers(b, plates);
  ties(b, 'arm', [[1.36, 0.056], [1.86, 0.047]], cord);
  elbows(b, trim, 0.046);
  throat(b, plates, trim);
  thighs(b, plates, lace, 0.15);
  for (const s of [1, -1]) knot(b, V(0.27 * s, 1.47, 0.11), { bones: [s > 0 ? Bone.armL : Bone.armR, Bone.chest], weights: [0.62, 0.38] }, cord, 0.045);
  shoulders(b, plates, 0.36, 0.4, 0.11, [1, -1], lace);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    const side = Math.sin(a) > 0.25 ? Bone.thighL : Math.sin(a) < -0.25 ? Bone.thighR : Bone.hips;
    plate(b, V(out.x * 0.186, 0.99, out.z * 0.156), out, 0.18, 0.36, 0.11, plates, mix(Bone.hips, side, 0.4), 0.1, lace);
  }
  belt(b, cord, 1.0, 0.055, 1.02);
}

/** Masanari: complete black armour, horned helmet, very straight. */
function buildMasanari(): Body {
  const b = new MeshBuilder();
  const black = lames(0x15151a, 0.3, 0);
  const gold = iron(0xb88d34, 0.5);
  fullArmour(b, black, cloth(0x3b1f28), cloth(0x8c1d22), gold);
  hands(b, leather(0x2a2322));
  legs(b, cloth(0x33262e), lames(0x1a1a20, 0.3), { wide: 1.12, wrap: lames(0x17171c, 0.3), flare: 0.4 });
  mirror(b, 1.27, 0.176, 0.046, gold, cloth(0x8c1d22));
  knot(b, V(0, 1.0, 0.17), { bones: [Bone.hips] }, cloth(0x8c1d22), 0.06);
  face(b, skinOf(0xc39a78), { beard: 0x4a4644, age: 0.95, stern: 0.7, iris: 0x4b4238, scars: [[[0.012, 1.712], [0.03, 1.69], [0.047, 1.66], [0.052, 1.636]]] });
  // Helmet bowl, wide neck guard, brow plate and two tall horns.
  b.bind(Bone.head);
  b.tube([ring(1.69, 0.112, 0.126, -0.004), ring(1.745, 0.115, 0.129, -0.004), ring(1.8, 0.1, 0.112, -0.004), ring(1.842, 0.062, 0.07, -0.004), ring(1.86, 0.014, 0.014, -0.004)], black, { sides: 22, capEnd: true, shape: (t) => 1 + 0.02 * Math.cos(t * TAU * 12) });
  for (let k = 0; k < 4; k++) b.tube([ring(1.7 - k * 0.042, 0.117 + k * 0.024, 0.13 + k * 0.024, -0.01), ring(1.655 - k * 0.042, 0.142 + k * 0.026, 0.156 + k * 0.026, -0.014)], k === 3 ? gold : black, { sides: 26, arc: [0.35, 1.15] });
  b.box(V(0, 1.725, 0.133), V(0.062, 0.016, 0.02), gold);
  for (const s of [1, -1]) {
    b.tube([{ c: V(0.03 * s, 1.735, 0.132), rx: 0.022, rz: 0.012 }, { c: V(0.115 * s, 1.79, 0.145), rx: 0.036, rz: 0.013 }, { c: V(0.215 * s, 1.92, 0.13), rx: 0.036, rz: 0.012 }, { c: V(0.24 * s, 2.07, 0.1), rx: 0.025, rz: 0.01 }, { c: V(0.215 * s, 2.2, 0.075), rx: 0.004, rz: 0.004 }], gold, { sides: 8, side: V(0, 0, 1), capEnd: true });
    b.tube([{ c: V(0.082 * s, 1.67, 0.04), rx: 0.012, rz: 0.026 }, { c: V(0.074 * s, 1.6, 0.062), rx: 0.012, rz: 0.024 }, { c: V(0.03 * s, 1.55, 0.09), rx: 0.01, rz: 0.016 }], black, { sides: 7, side: V(0, 0, 1) });
  }
  blade(b, { length: 0.9, width: 0.042, curve: 0.08, grip: 0.28, guard: 0.044, wrap: 0x1b1b20, metal: 0xe6ebf4 });
  sheath(b, 0.94, 0.083, 0.048, { color: 0x121216, mat: Mat.armour, gloss: 0.5 }, 0xb88d34);
  return quiet(b, [
    tail(Bone.head, V(0.02, 1.83, -0.1), V(0.1, -0.3, -1), 0.42, 0.05, 0x8c1d22, 0.7), tail(Bone.chest, V(0.03, 1.38, -0.17), V(0.1, -1, -0.3), 0.5, 0.05, 0x8c1d22, 0.5), tail(Bone.chest, V(-0.03, 1.38, -0.17), V(-0.1, -1, -0.3), 0.44, 0.05, 0x741a20, 0.5),
  ], 'proud', 'hilt', 1.05, 1.03);
}

/** Arslan: long scale coat, fur collar, pointed helmet with a horsetail. */
function buildArslan(): Body {
  const b = new MeshBuilder();
  const scale = lames(0x66727e, 0.45, 1);
  const red = cloth(0x8a2230, 1);
  torso(b, [[0.98, 0.18, 0.146], [1.08, 0.18, 0.146], [1.2, 0.194, 0.156], [1.32, 0.212, 0.164], [1.41, 0.182, 0.128], [1.47, 0.11, 0.088], [1.5, 0.076, 0.07]], scale, 30, 2.5);
  skirt(b, scale, 0.24, 0.17, { split: 0.03, trim: fur(0x3a2c22), wide: 1.05 });
  const gilt = iron(0xcfa23e, 0.75);
  const lace = lacedWith(0x8a2230, 0xcfa23e, 4);
  sleeves(b, red, { to: 1.55, wide: 1.08 });
  bracers(b, scale);
  ties(b, 'arm', [[1.36, 0.057], [1.92, 0.047]], gilt, 0.06);
  elbows(b, gilt, 0.05);
  shoulders(b, scale, 0.27, 0.24, 0.07, [1, -1], lace);
  // A mirror of dark metal on the breast.
  mirror(b, 1.24, 0.17, 0.072, gilt, iron(0x6c7884, 0.35));
  cords(b, [[1.09, 0.181, 0.147], [1.2, 0.194, 0.156], [1.32, 0.212, 0.164], [1.38, 0.194, 0.14]], [0.04, 0.11, 0.39, 0.46, 0.57, 0.66, 0.75, 0.84, 0.93], red, 0.018, 2.5);
  thighs(b, scale, lace, 0.17);
  knees(b, iron(0xaab4c0, 0.9), gilt, 1.14);
  shins(b, scale, { edge: gilt, cord: red, n: 3 }, leather(0x3d2b20), 1.08);
  plaques(b, 1.02, 0.205, 0.17, 14, 0.019, iron(0xe2bd5a, 0.9));
  pouch(b, 0.36, 0.05, leather(0x5a1d24), leather(0x7a2a30), gilt, 0.93, 0.235);
  hands(b, leather(0x3d2b20));
  legs(b, cloth(0x4a3a34), leather(0x4a2f1e), { boot: true });
  belt(b, iron(0xcfa23e, 0.7), 1.02, 0.06, 1.05);
  // Heavy fur collar, standing off the shoulders.
  b.bind(Bone.chest);
  const pelt = fur(0x6d5440);
  const rows: Ring[] = [];
  for (let i = 0; i <= 7; i++) {
    const t = (i / 7) * TAU * 0.6 + 0.2;
    rows.push(ring(1.445 + 0.055 * Math.sin(t), 0.15 + 0.075 * Math.cos(t) * -1 + 0.03, 0.125 + 0.06 * Math.cos(t) * -1 + 0.03, -0.012));
  }
  b.tube(rows, pelt, { sides: 30, shape: (t, a) => 1 + 0.06 * Math.sin(t * TAU * 15 + a * 6) });
  b.tube([ring(1.4, 0.245, 0.185), ring(1.45, 0.238, 0.178), ring(1.5, 0.16, 0.13)], pelt, { sides: 30, shape: (t, a) => 1 + 0.07 * Math.sin(t * TAU * 17 + a * 4) });
  face(b, skinOf(0xb48157), { beard: 0x4e4a47, age: 0.85, broad: 1.08, nose: 1.25, stern: 0.6, iris: 0x7a6a3a, scars: [[[-0.05, 1.652], [-0.04, 1.635], [-0.034, 1.614]], [[-0.058, 1.645], [-0.049, 1.628], [-0.042, 1.61]]] });
  pointedHelmet(b, iron(0xaab4c0, 0.95), iron(0xcfa23e, 0.8), 0.12);
  neckGuard(b, scale, 0.17, 0.035);
  blade(b, { length: 0.86, width: 0.05, curve: 0.17, grip: 0.18, guard: 0.036, wrap: 0x2a1a14, metal: 0xdde4ee, flare: 0.3 });
  sheath(b, 0.9, 0.17, 0.054, { color: 0x5a1d24, mat: Mat.armour, gloss: 0.7 }, 0xcfa23e);
  const plume: RibbonDef[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    plume.push(tail(Bone.head, V(Math.cos(a) * 0.012, 1.965, Math.sin(a) * 0.012 - 0.004), V(Math.cos(a) * 0.5, 0.6, Math.sin(a) * 0.5 - 0.5), 0.5 + (i % 3) * 0.06, 0.045, i % 2 ? 0x1b1512 : 0x2b211b, 0.55, Mat.hair));
  }
  const body = quiet(b, plume, 'heavy', 'hilt', 1.07, 1.08);
  return { ...body, manner: { ...body.manner, ready: 'sabreReady', cover: 'sabreCover' } };
}

/** Naidan: bare arms, huge shoulders, a spear longer than he is tall. */
function buildNaidan(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa96f46);
  const teal = cloth(0x1f6a68, 1);
  const hide = lames(0x5f4630, 0.35, 1);
  torso(b, [[0.92, 0.166, 0.14], [1.03, 0.162, 0.136], [1.16, 0.185, 0.15], [1.3, 0.225, 0.17], [1.4, 0.222, 0.145], [1.46, 0.14, 0.1], [1.5, 0.088, 0.078]], skin, 24, 2.4);
  torso(b, [[1.0, 0.176, 0.146], [1.12, 0.186, 0.154], [1.24, 0.212, 0.17], [1.31, 0.221, 0.175]], hide, 26);
  strap(b, 1, leather(0x3a2616), 0.032);
  arms(b, skin, 1.42);
  b.bind(Bone.chest);
  for (const s of [1, -1]) {
    b.blob(V(0.2 * s, 1.44, 0), V(0.105, 0.085, 0.095), { ...skin, color: 0xa96f46 }, 12);
    b.bind(s > 0 ? Bone.armL : Bone.armR);
    b.blob(V(0.222 * s, 1.4, 0), V(0.092, 0.1, 0.096), skin, 12);
    b.bind(Bone.chest);
  }
  for (const s of [1, -1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR], [[1.45, 0.066], [1.7, 0.06], [1.95, 0.05]], leather(0x3a2616), { sides: 12 });
  const bronze = iron(0xb8873a, 0.7);
  const bone: Paint = { color: 0xe6dcc2, mat: Mat.steel, gloss: 0.35 };
  // Claws on a string, rings on the arms, nails in the hide.
  necklace(b, 9, bone, 0.015, 1.31, true);
  ties(b, 'arm', [[0.42, 0.081], [0.56, 0.08]], bronze, 0.05);
  ties(b, 'arm', [[1.55, 0.068], [1.85, 0.059]], bronze, 0.06);
  cords(b, [[1.01, 0.177, 0.147], [1.12, 0.186, 0.154], [1.24, 0.212, 0.17], [1.31, 0.221, 0.175]], [0.08, 0.2, 0.3, 0.42, 0.6, 0.75, 0.9], cloth(0xd98a2b), 0.02, 2.5);
  band(b, 1.315, 0.225, 0.179, 0.028, bronze, 2.5);
  elbows(b, bronze, 0.052);
  for (const [turn, h] of [[0.12, 0.26], [0.34, 0.26], [0.66, 0.24], [0.88, 0.24]] as const) {
    const a = turn * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    plate(b, V(out.x * 0.196, 0.985, out.z * 0.166), out, 0.19, h, 0.085, hide, mix(Bone.hips, Math.sin(a) > 0.2 ? Bone.thighL : Bone.thighR, 0.4), 0.1, lacedWith(0xd98a2b, 0xb8873a, 3));
  }
  knees(b, bronze, leather(0x3a2616), 1.16);
  shins(b, hide, lacedWith(0x1f6a68, 0xb8873a, 3), leather(0x2c1d12), 1.1);
  buckle(b, 1.01, 0.172, 0.05, bronze, cloth(0x1f6a68));
  chain(b, [Bone.hips], [V(0.17, 1.0, 0.1), V(0.12, 0.9, 0.2), V(0, 0.87, 0.22), V(-0.12, 0.9, 0.2), V(-0.17, 1.0, 0.1)], 11, iron(0x9aa2ab, 0.8), 0.022);
  hands(b, skin);
  skirt(b, teal, 0.66, 0.1, { split: 0.05 });
  legs(b, cloth(0x6b5a44), leather(0x4b3322), { boot: true, wide: 1.1 });
  belt(b, cloth(0xd98a2b), 1.01, 0.11, 1.02);
  face(b, skin, { beard: 0x17110e, age: 0.5, broad: 1.12, nose: 1.2, bent: 1, stern: 1, iris: 0x8a6a2a, paint: { color: 0x1f6a68, how: 'claws' }, scars: [[[0.004, 1.722], [0.016, 1.704], [0.024, 1.69]], [[-0.02, 1.612], [-0.021, 1.6], [-0.019, 1.588]]] });
  b.bind(Bone.head);
  // Shaved, with one long braid from the crown and a ring in each ear.
  b.blob(V(0, 1.735, -0.03), V(0.045, 0.045, 0.055), fur(0x17110e), 9);
  for (const s of [1, -1]) b.blob(V(0.088 * s, 1.622, 0.0), V(0.009, 0.018, 0.018), iron(0xcfa23e), 6);
  spear(b, 1.05, 1.65, 0x1f6a68, 0.42);
  const body = quiet(b, [
    tail(Bone.head, V(0, 1.75, -0.07), V(0, -0.2, -1), 0.56, 0.036, 0x17110e, 0.45, Mat.hair), tail(Bone.hips, V(-0.1, 1.0, 0.165), V(-0.1, -1, 0.3), 0.5, 0.065, 0xd98a2b, 0.6), tail(Bone.hips, V(-0.06, 1.0, 0.17), V(0.1, -1, 0.3), 0.4, 0.06, 0xb8701f, 0.6),
  ], 'spear', 'keep', 1.1, 1.17);
  return { ...body, manner: { ...body.manner, ready: 'spearReady', cover: 'spearCover' } };
}

/** Shield bearer: large round shield, squat. */
function buildShieldBearer(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb27a50);
  const coat = cloth(0x7c6a3a);
  torso(b, [[0.98, 0.176, 0.144], [1.1, 0.178, 0.144], [1.27, 0.2, 0.154], [1.38, 0.19, 0.136], [1.45, 0.12, 0.096], [1.49, 0.08, 0.072]], coat, 24);
  torso(b, [[1.04, 0.186, 0.152], [1.18, 0.196, 0.16], [1.31, 0.212, 0.166]], lames(0x6b5a40, 0.3, 1), 26);
  skirt(b, coat, 0.68, 0.085, { trim: fur(0x5a4632) });
  sleeves(b, coat, { to: 1.55, cuff: fur(0x5a4632) });
  hands(b, skin);
  legs(b, cloth(0x5a5040), leather(0x46301e), { boot: true, wide: 1.05 });
  belt(b, leather(0x3a2616));
  const grey = iron(0x949ca5, 0.65);
  strap(b, -1, leather(0x3a2616), 0.022);
  studs(b, [Bone.chest], [[-0.05, 1.38, 0.18], [0.02, 1.28, 0.183], [0.09, 1.18, 0.181]].map(([x, y, z]) => V(x!, y!, z!)), grey, 0.013);
  cords(b, [[1.06, 0.187, 0.153], [1.18, 0.196, 0.16], [1.29, 0.21, 0.165]], [0.06, 0.18, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92], cloth(0x9a2a22), 0.02, 2.5);
  band(b, 1.055, 0.193, 0.158, 0.035, leather(0x3a2616), 2.5);
  shoulders(b, lames(0x6b5a40, 0.3, 1), 0.23, 0.2, 0.06, [1, -1], lacedWith(0x9a2a22, 0x949ca5, 4, 0.6));
  ties(b, 'arm', [[1.62, 0.053], [1.78, 0.05], [1.94, 0.046]], leather(0x3a2616), 0.06);
  buckle(b, 1.0, 0.168, 0.036, grey, leather(0x241710));
  knees(b, grey, leather(0x3a2616), 1.18);
  shins(b, lames(0x6b5a40, 0.3, 1), { edge: grey, n: 3 }, leather(0x3a2616), 1.1);
  coil(b, 0.62, { color: 0xb59a5e, mat: Mat.straw }, 0.072);
  face(b, skin, { moustache: 0x1c1512, stubble: 0x5e4433, age: 0.25, stern: 0.5, paint: { color: 0x9a2a22, how: 'chin' } });
  pointedHelmet(b, iron(0x8d949c, 0.7), leather(0x3a2616), 0.05);
  neckGuard(b, leather(0x6b4a2c), 0.15, 0.03);
  // The shield hangs outside the left forearm. Its face points away from the hand.
  b.bind(Bone.handL);
  const w = REST.wrist;
  b.place(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)).setPosition(w.x + 0.1, w.y + 0.02, w.z));
  const disc = (z: number, r: number): Ring => ({ c: V(0, 0, z), rx: r, rz: r, dir: V(0, 0, -1) });
  const face2: Paint = { color: 0x7f3020, mat: Mat.wood, gloss: 0.1 };
  b.tube([disc(0.02, 0.42), disc(-0.02, 0.4), disc(-0.05, 0.3)], face2, { sides: 32 });
  b.tube([disc(-0.05, 0.3), disc(-0.066, 0.2), disc(-0.076, 0.1)], { ...face2, color: 0x99712c }, { sides: 32 });
  b.tube([disc(-0.07, 0.115), disc(-0.115, 0.08), disc(-0.135, 0.008)], iron(0x8f969f, 0.6), { sides: 20 });
  b.tube([disc(0.03, 0.418), disc(0.0, 0.438), disc(-0.035, 0.41)], iron(0x9aa2ab, 0.8), { sides: 32 });
  b.tube([disc(-0.04, 0.3), disc(0.0, 0.4), disc(0.024, 0.415)].reverse().map((r) => ({ ...r, c: r.c.clone().add(V(0, 0, 0.012)) })), { color: 0x5a4028, mat: Mat.wood }, { sides: 32, capEnd: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.blob(V(Math.cos(a) * 0.355, Math.sin(a) * 0.355, -0.038), V(0.022, 0.022, 0.014), iron(0xa4abb4, 0.6), 5);
  }
  b.place(null);
  blade(b, { length: 0.66, width: 0.05, curve: 0.1, grip: 0.15, guard: 0.034, wrap: 0x3a2418, metal: 0xc4cad2, flare: 0.3 });
  return quiet(b, [tail(Bone.hips, V(-0.1, 1.0, 0.16), V(-0.1, -1, 0.3), 0.36, 0.05, 0xa3402a, 0.6)], 'shield', 'keep', 0.97, 1.1);
}

/** Spearman: long coat split at the front, tall spear. */
function buildSpearman(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb98457);
  const coat = cloth(0x9c3f26, 1);
  const trim = fur(0xd8c7a0);
  torso(b, [[0.98, 0.17, 0.14], [1.1, 0.168, 0.138], [1.26, 0.188, 0.148], [1.38, 0.18, 0.13], [1.45, 0.115, 0.092], [1.49, 0.078, 0.07]], coat, 24);
  b.bind(Bone.chest);
  b.tube([{ c: V(0.075, 1.49, 0.03), rx: 0.025, rz: 0.012 }, { c: V(0.02, 1.38, 0.14), rx: 0.025, rz: 0.012 }, { c: V(-0.1, 1.24, 0.14), rx: 0.025, rz: 0.012 }, { c: V(-0.14, 1.06, 0.115), rx: 0.025, rz: 0.012 }], trim, { sides: 7, side: UP });
  skirt(b, coat, 0.2, 0.15, { split: 0.045, trim });
  sleeves(b, coat, { to: 1.6, cuff: trim });
  hands(b, skin);
  legs(b, cloth(0x5a5146), leather(0x3f2b1d), { boot: true });
  belt(b, cloth(0x2f4d55), 1.01, 0.08);
  // A half vest over the coat, laced at the sides.
  const vest = lames(0x5a5560, 0.4, 1);
  const lace = lacedWith(0xd8c7a0, 0x9aa2ab, 4, 0.6);
  plate(b, V(0, 1.37, 0.142), V(0, 0, 1), 0.25, 0.27, 0.012, vest, { bones: [Bone.chest, Bone.spine], weights: [0.75, 0.25] }, 0.1, lace);
  plate(b, V(0, 1.4, -0.136), V(0, 0, -1), 0.25, 0.28, 0.012, vest, { bones: [Bone.chest, Bone.spine], weights: [0.75, 0.25] }, 0.1, lace);
  b.bind(Bone.chest);
  for (const s of [1, -1]) b.tube([{ c: V(0.085 * s, 1.36, 0.16), rx: 0.022, rz: 0.01 }, { c: V(0.1 * s, 1.475, 0.02), rx: 0.022, rz: 0.01 }, { c: V(0.085 * s, 1.39, -0.155), rx: 0.022, rz: 0.01 }], leather(0x3f2b1d), { sides: 6 });
  shoulders(b, vest, 0.21, 0.24, 0.05, [1, -1], lace);
  // A cloth around the neck, knotted at the side.
  b.tube([ring(1.44, 0.125, 0.11), ring(1.475, 0.13, 0.116), ring(1.515, 0.095, 0.092)], cloth(0x2f4d55), { sides: 18, shape: (t, a) => 1 + 0.06 * Math.sin(t * TAU * 7 + a * 4) });
  knot(b, V(0.1, 1.46, 0.09), { bones: [Bone.chest] }, cloth(0x3c626c), 0.04);
  ties(b, 'arm', [[1.75, 0.05], [1.9, 0.048]], leather(0x3f2b1d));
  knees(b, leather(0x6b4a30), leather(0x3f2b1d), 1.14);
  shins(b, vest, { cord: trim, n: 3 }, leather(0x3f2b1d), 1.08);
  bottle(b, 0.4, { color: 0x8a6a3a, mat: Mat.wood, gloss: 0.4 }, cloth(0x9c3f26));
  pouch(b, 0.62, 0.046, leather(0x6b4a30), leather(0x4a3220), iron(0x9aa2ab), 0.94);
  bedroll(b, cloth(0x6d6a50, 1), leather(0x3f2b1d), 1.16, 0.055, 0.17);
  face(b, skin, { beard: 0x201712, age: 0.6, nose: 1.1, stern: 0.7 });
  b.bind(Bone.head);
  // Tall felt hat with an upturned brim.
  b.tube([ring(1.69, 0.103, 0.118, -0.004), ring(1.76, 0.098, 0.111, -0.004), ring(1.86, 0.07, 0.08, -0.01), ring(1.95, 0.03, 0.035, -0.018), ring(1.965, 0.006, 0.006, -0.02)], cloth(0x4a4a44), { sides: 18, capEnd: true });
  b.tube([ring(1.685, 0.108, 0.122, -0.004), ring(1.69, 0.136, 0.15, -0.004), ring(1.735, 0.142, 0.156, -0.004)], trim, { sides: 22, shape: (t) => 1 + 0.03 * Math.sin(t * TAU * 13) });
  spear(b, 1.05, 1.32, 0xb8321f, 0.32);
  const body = quiet(b, [tail(Bone.hips, V(-0.12, 1.0, 0.15), V(-0.1, -1, 0.3), 0.44, 0.055, 0x2f4d55, 0.6)], 'spear', 'keep', 1.02, 0.98);
  return { ...body, manner: { ...body.manner, ready: 'spearReady', cover: 'spearCover' } };
}

/** Archer: side quiver, light armour, half turned, bow in hand. */
function buildArcher(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xbd895d);
  const coat = cloth(0x586b3c);
  torso(b, [[0.98, 0.164, 0.134], [1.1, 0.16, 0.13], [1.26, 0.18, 0.142], [1.38, 0.172, 0.126], [1.45, 0.11, 0.09], [1.49, 0.076, 0.07]], coat, 22);
  torso(b, [[1.12, 0.171, 0.141], [1.24, 0.188, 0.153], [1.33, 0.19, 0.15]], leather(0x7a5230), 22);
  skirt(b, coat, 0.66, 0.07, { split: 0.03 });
  sleeves(b, coat, { to: 1.5, wide: 0.94 });
  bracers(b, leather(0x4b321f));
  hands(b, skin);
  legs(b, cloth(0x8a7a5c), leather(0x5a3d26), { boot: true, wide: 0.92 });
  belt(b, leather(0x3a2616));
  // Quiver at the right hip, thrown open at the back, full of arrows.
  b.bind(Bone.hips);
  const q0 = V(-0.2, 0.66, 0.03);
  const q1 = V(-0.34, 1.1, -0.2);
  b.tube([{ c: q0, rx: 0.062, rz: 0.042 }, { c: q0.clone().lerp(q1, 0.5), rx: 0.078, rz: 0.054 }, { c: q1, rx: 0.105, rz: 0.07 }], leather(0x8c3f24), { sides: 12, capStart: true });
  const dir = q1.clone().sub(q0).normalize();
  for (let i = 0; i < 9; i++) {
    const p = q1.clone().add(V((i % 3 - 1) * 0.045, 0, (Math.floor(i / 3) - 1) * 0.03));
    const e = p.clone().addScaledVector(dir, 0.24 + (i % 4) * 0.03);
    b.tube([{ c: p, rx: 0.005, rz: 0.005 }, { c: e, rx: 0.005, rz: 0.005 }], wood, { sides: 4 });
    b.tube([{ c: e.clone().addScaledVector(dir, -0.09), rx: 0.008, rz: 0.018 }, { c: e.clone().addScaledVector(dir, -0.05), rx: 0.012, rz: 0.03 }, { c: e, rx: 0.008, rz: 0.022 }], cloth(i % 2 ? 0xe8e0cc : 0xc0452c), { sides: 5 });
  }
  strap(b, 1, leather(0x3a2616), 0.014);
  const horn: Paint = { color: 0xd8c8a0, mat: Mat.steel, gloss: 0.35 };
  const green = cloth(0x9aa860);
  // Only the arm that holds the bow is guarded: one shoulder, a long bracer with splints.
  shoulders(b, leather(0x7a5230), 0.23, 0.24, 0.06, [1], { cord: green, edge: horn, n: 4 });
  ties(b, 'arm', [[1.35, 0.057], [1.5, 0.055], [1.65, 0.052], [1.8, 0.05], [1.95, 0.046]], horn, 0.05, [1]);
  ties(b, 'arm', [[1.6, 0.051], [1.9, 0.046]], green, 0.06, [-1]);
  cords(b, [[1.13, 0.172, 0.142], [1.24, 0.188, 0.153], [1.33, 0.19, 0.15]], [0.1, 0.2, 0.3, 0.4, 0.65, 0.85], green, 0.018, 2.5);
  band(b, 1.125, 0.176, 0.146, 0.026, horn, 2.5);
  necklace(b, 5, horn, 0.012, 1.38);
  buckle(b, 1.0, 0.166, 0.032, horn, leather(0x241710));
  pouch(b, 0.13, 0.048, leather(0x8c3f24), leather(0x5a2a18), horn, 0.94);
  bottle(b, 0.34, { color: 0x9a7a40, mat: Mat.wood, gloss: 0.4 }, green);
  knees(b, leather(0x7a5230), green, 1.08);
  ties(b, 'leg', [[1.3, 0.088], [1.5, 0.082], [1.7, 0.073]], green, 0.05);
  face(b, skin, { moustache: 0x2a1d15, stubble: 0x6e4c38, age: 0.45, broad: 1.05, stern: 0.4 });
  b.bind(Bone.head);
  b.tube([ring(1.695, 0.1, 0.115, -0.004), ring(1.75, 0.1, 0.113, -0.004), ring(1.81, 0.07, 0.08, -0.004), ring(1.835, 0.012, 0.012, -0.004)], cloth(0x3d4a2a), { sides: 18, capEnd: true });
  b.tube([ring(1.685, 0.106, 0.12, -0.004), ring(1.725, 0.11, 0.124, -0.004)], leather(0x7a5230), { sides: 20 });
  // Short recurved bow, string toward him, one arrow resting on it.
  b.bind(Bone.weapon);
  for (const s of [1, -1]) {
    b.tube([{ c: V(0, 0, 0), rx: 0.013, rz: 0.018 }, { c: V(0, 0.2 * s, 0.035), rx: 0.016, rz: 0.012 }, { c: V(0, 0.42 * s, -0.02), rx: 0.015, rz: 0.01 }, { c: V(0, 0.56 * s, -0.13), rx: 0.012, rz: 0.009 }, { c: V(0, 0.66 * s, -0.13), rx: 0.008, rz: 0.008 }], { color: 0x6b3a20, mat: Mat.wood, gloss: 0.4 }, { sides: 7, side: V(1, 0, 0), capEnd: true });
    b.tube([{ c: V(0, 0.63 * s, -0.14), rx: 0.004, rz: 0.004 }, { c: V(0, 0, -0.3), rx: 0.004, rz: 0.004 }], cloth(0xe8e0cc), { sides: 4 });
  }
  b.tube([{ c: V(0.012, 0.01, -0.3), rx: 0.005, rz: 0.005 }, { c: V(0.012, 0.01, 0.42), rx: 0.005, rz: 0.005 }], { color: 0xb08a58, mat: Mat.wood }, { sides: 5 });
  b.tube([{ c: V(0.012, 0.01, 0.41), rx: 0.012, rz: 0.012 }, { c: V(0.012, 0.01, 0.48), rx: 0.001, rz: 0.001 }], iron(0xd6dde6, 0.9), { sides: 6 });
  return quiet(b, [tail(Bone.head, V(0, 1.7, -0.12), V(0, -0.5, -1), 0.26, 0.034, 0x7a5230, 0.8)], 'archer', 'keep', 0.99, 0.95);
}

/** Brute: twice as wide, iron club, face covered. */
function buildBrute(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0x9c6a44);
  const dark = lames(0x4b4642, 0.5, 1);
  const pelt = fur(0x57432f);
  torso(b, [[0.86, 0.2, 0.2], [0.98, 0.21, 0.225], [1.1, 0.21, 0.235], [1.25, 0.215, 0.215], [1.38, 0.205, 0.17], [1.46, 0.14, 0.12], [1.5, 0.09, 0.09]], leather(0x5a4430), 26, 2.6);
  torso(b, [[1.0, 0.216, 0.232], [1.12, 0.216, 0.241], [1.26, 0.22, 0.222], [1.35, 0.214, 0.19]], dark, 28, 2.7);
  b.bind(Bone.chest);
  b.tube([ring(1.38, 0.228, 0.2), ring(1.44, 0.23, 0.19), ring(1.51, 0.15, 0.14)], pelt, { sides: 28, shape: (t, a) => 1 + 0.08 * Math.sin(t * TAU * 14 + a * 5) });
  arms(b, skin, 1.55);
  for (const s of [1, -1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR], [[1.3, 0.082], [1.6, 0.078], [1.95, 0.062]], dark, { sides: 12 });
  const lace = lacedWith(0x7a2219, 0x8d949c, 4, 0.7);
  shoulders(b, dark, 0.27, 0.26, 0.08, [-1], lace);
  const steel = iron(0x8d949c, 0.75);
  const gilt = iron(0xb98a38, 0.7);
  // Spikes on the bare shoulder's strap, a chain over the chest, plates around the waist.
  b.bind(Bone.armR, Bone.chest);
  for (const z of [-0.075, 0, 0.075]) b.tube([{ c: V(-0.285, 1.49, z), rx: 0.02, rz: 0.02 }, { c: V(-0.35, 1.56, z * 1.15), rx: 0.002, rz: 0.002 }], steel, { sides: 6 });
  chain(b, [Bone.chest], [V(0.15, 1.42, 0.17), V(0.06, 1.3, 0.232), V(-0.06, 1.18, 0.25), V(-0.17, 1.08, 0.2)], 11, steel, 0.027);
  cords(b, [[1.02, 0.217, 0.234], [1.12, 0.217, 0.242], [1.26, 0.221, 0.223], [1.34, 0.215, 0.194]], [0.05, 0.13, 0.37, 0.45, 0.57, 0.67, 0.75, 0.83, 0.93], cloth(0x7a2219), 0.018, 2.7);
  ties(b, 'arm', [[0.5, 0.097], [1.36, 0.089], [1.88, 0.074]], gilt, 0.06);
  elbows(b, steel, 0.062);
  for (const turn of [0, 0.17, 0.34, 0.5, 0.66, 0.83]) {
    const a = turn * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    plate(b, V(out.x * 0.226, 0.945, out.z * 0.24), out, 0.21, 0.25, 0.07, dark, mix(Bone.hips, Math.sin(a) > 0.2 ? Bone.thighL : Math.sin(a) < -0.2 ? Bone.thighR : Bone.hips, 0.4), 0.1, lace);
  }
  knees(b, steel, leather(0x33241a), 1.24);
  shins(b, dark, { edge: steel, cord: cloth(0x7a2219), n: 3 }, leather(0x33241a), 1.18);
  hands(b, skin);
  skirt(b, leather(0x4a3626), 0.6, 0.09, { wide: 1.2, trim: pelt });
  legs(b, cloth(0x4e4438), leather(0x33241a), { boot: true, wide: 1.3 });
  b.bind(Bone.hips);
  b.tube([ring(0.96, 0.225, 0.24), ring(1.02, 0.225, 0.246)], iron(0x7d858e, 0.6), { sides: 24 });
  b.box(V(0, 0.985, 0.243), V(0.06, 0.055, 0.014), iron(0xb98a38, 0.7));
  // The head stays narrow although the body is wide. An iron face with slits for eyes.
  const thin = 1 / 1.3;
  b.place(new THREE.Matrix4().makeScale(thin, 1, 1));
  face(b, skin);
  b.bind(Bone.head);
  b.tube([ring(1.545, 0.07, 0.092, 0.012), ring(1.6, 0.09, 0.116, 0.012), ring(1.66, 0.104, 0.128, 0.008), ring(1.72, 0.108, 0.126, 0.002), ring(1.79, 0.09, 0.102, -0.004), ring(1.83, 0.045, 0.05, -0.004), ring(1.845, 0.006, 0.006, -0.004)], iron(0x6d747c, 0.7), { sides: 20, capStart: true, capEnd: true });
  const slit: Paint = { color: 0x050505, mat: Mat.skin };
  const rim = iron(0xb98a38, 0.7);
  const dome = (t: number): number => Math.sqrt(1 - Math.min(1, (t / 0.105) ** 2)) * 0.128 + 0.006;
  for (const s of [1, -1]) {
    // Narrow eyes under a brow that points down to the nose, and something awake behind them.
    b.box(V(0.041 * s, 1.672, dome(0.041) + 0.001), V(0.026, 0.0075, 0.004), slit, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.34 * s, 0.2 * s)));
    b.blob(V(0.037 * s, 1.6715, dome(0.037) + 0.0045), V(0.0062, 0.0045, 0.002), { color: 0xffb03a, mat: Mat.steel, gloss: 1 }, 6);
    b.tube([{ c: V(0.006 * s, 1.684, 0.138), rx: 0.008, rz: 0.007 }, { c: V(0.042 * s, 1.7, dome(0.042) + 0.004), rx: 0.0095, rz: 0.008 }, { c: V(0.088 * s, 1.713, 0.074), rx: 0.005, rz: 0.005 }], rim, { sides: 7, side: V(0, 1, 0), capEnd: true });
    // Hammered cheeks, breathing holes and teeth.
    b.blob(V(0.052 * s, 1.628, 0.098), V(0.028, 0.018, 0.016), iron(0x7b828b, 0.8), 9);
    for (let i = 0; i < 3; i++) b.box(V((0.036 + i * 0.013) * s, 1.594 + i * 0.003, dome(0.036 + i * 0.013) - 0.006), V(0.0035, 0.009, 0.004), slit, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.4 * s));
    for (const [x, y] of [[0.078, 1.655], [0.074, 1.62], [0.066, 1.585], [0.09, 1.735], [0.05, 1.772]] as const) b.blob(V(x * s, y, dome(x) * (y > 1.72 ? 0.9 : 0.97)), V(0.0052, 0.0052, 0.005), rim, 5);
  }
  b.tube([{ c: V(0, 1.7, 0.133), rx: 0.009, rz: 0.008 }, { c: V(0, 1.655, 0.143), rx: 0.011, rz: 0.012 }, { c: V(0, 1.628, 0.146), rx: 0.017, rz: 0.013 }, { c: V(0, 1.618, 0.13), rx: 0.014, rz: 0.006 }], iron(0x7b828b, 0.8), { sides: 8, capEnd: true });
  b.box(V(0, 1.594, 0.129), V(0.024, 0.0105, 0.004), slit);
  for (let i = -2; i <= 2; i++) for (const s of [1, -1]) b.box(V(i * 0.0095, 1.594 + 0.0062 * s, 0.132), V(0.0032, 0.0042, 0.003), { color: 0xd8cfb8, mat: Mat.steel, gloss: 0.4 });
  b.tube([{ c: V(0, 1.715, 0.133), rx: 0.0075, rz: 0.007 }, { c: V(0, 1.78, 0.108), rx: 0.0075, rz: 0.007 }, { c: V(0, 1.842, 0.01), rx: 0.0075, rz: 0.007 }, { c: V(0, 1.78, -0.105), rx: 0.0075, rz: 0.007 }], rim, { sides: 6 });
  b.place(null);
  // Iron club: eight-sided, studded, longer than an arm.
  b.bind(Bone.weapon);
  b.tube([{ c: V(0, -0.2, 0), rx: 0.017, rz: 0.021 }, { c: V(0, 0.12, 0), rx: 0.018, rz: 0.023 }, { c: V(0, 0.3, 0), rx: 0.028, rz: 0.036 }, { c: V(0, 0.95, 0), rx: 0.056, rz: 0.072 }, { c: V(0, 1.02, 0), rx: 0.046, rz: 0.06 }], iron(0x5b6068, 0.55), { sides: 8, capStart: true, capEnd: true });
  for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) {
    const a = ((i + (r % 2) * 0.5) / 6) * TAU;
    const y = 0.42 + r * 0.095;
    const k = 0.034 + (y - 0.3) * 0.042;
    b.blob(V(Math.cos(a) * k, y, Math.sin(a) * k * 1.28), V(0.013, 0.015, 0.017), iron(0xaab2bb, 0.8), 4);
  }
  const body = quiet(b, [tail(Bone.head, V(0, 1.84, -0.02), V(0, 0.1, -1), 0.3, 0.05, 0x7a2219, 0.6, Mat.hair), tail(Bone.hips, V(0.1, 0.98, 0.24), V(0.1, -1, 0.2), 0.34, 0.06, 0x7a2219, 0.5)], 'brute', 'keep', 1.12, 1.52);
  return { ...body, manner: { ...body.manner, ready: 'brute', cover: 'bruteCover' } };
}

/** Fire thrower: bag of clay bombs, glowing fuse. */
function buildFireThrower(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa8744c);
  const coat = cloth(0x4a4038);
  const clay: Paint = { color: 0xb0623a, mat: Mat.ground };
  torso(b, [[0.96, 0.166, 0.138], [1.1, 0.164, 0.136], [1.27, 0.186, 0.146], [1.38, 0.176, 0.13], [1.45, 0.112, 0.09], [1.49, 0.078, 0.07]], coat, 22);
  skirt(b, coat, 0.6, 0.08, { trim: cloth(0xd0641f) });
  sleeves(b, coat, { to: 1.2, wide: 1.02, cuff: cloth(0xd0641f) });
  arms(b, skin, 0.96);
  hands(b, leather(0x33241a));
  legs(b, cloth(0x6b5b45), cloth(0x8a7a5c), { wide: 0.95, wrap: cloth(0x94845f) });
  belt(b, leather(0x33241a));
  // Pots on a strap over the shoulder, each with its bit of fuse.
  b.bind(Bone.chest);
  const straw: Paint = { color: 0xd8cdb0, mat: Mat.straw };
  for (const [x, y, z] of [[-0.07, 1.41, 0.17], [-0.005, 1.31, 0.195], [0.06, 1.21, 0.195]] as const) {
    b.blob(V(x, y, z), V(0.034, 0.034, 0.034), clay, 7);
    b.tube([{ c: V(x, y + 0.028, z), rx: 0.01, rz: 0.01 }, { c: V(x + 0.01, y + 0.058, z + 0.008), rx: 0.006, rz: 0.006 }], straw, { sides: 5, capEnd: true });
  }
  const burnt = leather(0x4a2f1c);
  shoulders(b, burnt, 0.22, 0.2, 0.055, [1, -1], { cord: cloth(0xd0641f), edge: iron(0x8a6a3a), n: 4 });
  ties(b, 'arm', [[1.35, 0.06], [1.6, 0.055], [1.88, 0.048]], burnt, 0.1);
  elbows(b, burnt, 0.05);
  knees(b, burnt, cloth(0xd0641f), 1.0);
  ties(b, 'leg', [[1.35, 0.075], [1.55, 0.07], [1.75, 0.06]], cloth(0xd0641f), 0.045);
  coil(b, 0.72, straw, 0.078);
  buckle(b, 1.0, 0.17, 0.034, iron(0x8a6a3a), burnt);
  pouch(b, 0.55, 0.046, leather(0x6b3f22), burnt, iron(0x8a6a3a), 0.93);
  // Leather apron against sparks, and a hood that covers all but the eyes.
  b.sheet(6, 8, 0.32, 0.5, (u, v) => V((u - 0.5) * 0.32, 0.74 + v * 0.58, 0.168 + 0.03 * (1 - v) - 1.5 * ((u - 0.5) * 0.32) ** 2), leather(0x6b3f22), (_, v) => mix(Bone.hips, Bone.chest, Math.min(1, Math.max(0, v * 1.4 - 0.5))));
  face(b, skin);
  b.bind(Bone.head);
  const hood = cloth(0xb5521c);
  b.tube([ring(1.5, 0.108, 0.1, -0.004, { skin: { bones: [Bone.chest] } }), ring(1.56, 0.09, 0.103, 0.004), ring(1.61, 0.092, 0.116, 0.006), ring(1.645, 0.093, 0.117, 0.005)], hood, { sides: 20 });
  b.tube([ring(1.697, 0.099, 0.114, -0.002), ring(1.74, 0.1, 0.112, -0.004), ring(1.79, 0.074, 0.084, -0.01), ring(1.81, 0.012, 0.014, -0.012)], hood, { sides: 20, capEnd: true });
  b.tube([ring(1.64, 0.094, 0.112, -0.004), ring(1.7, 0.099, 0.114, -0.004)], hood, { sides: 14, arc: [0.42, 1.08] });
  // Bag bulging at the left hip, three bombs showing.
  b.bind(Bone.hips);
  b.blob(V(0.29, 0.84, 0.02), V(0.15, 0.17, 0.19), leather(0x7a5636), 11, (n) => 1 + 0.06 * Math.sin(n.y * 9 + n.x * 5));
  for (const [x, y, z] of [[0.27, 1.0, 0.09], [0.34, 1.0, -0.02], [0.24, 1.01, -0.08]] as const) {
    b.blob(V(x, y, z), V(0.066, 0.063, 0.066), clay, 9);
    b.tube([{ c: V(x, y + 0.055, z), rx: 0.018, rz: 0.018 }, { c: V(x, y + 0.09, z), rx: 0.013, rz: 0.013 }], { color: 0xd8cdb0, mat: Mat.straw }, { sides: 6, capEnd: true });
  }
  strap(b, -1, leather(0x33241a), 0.02);
  // The one in his hand, with its fuse burning.
  b.bind(Bone.weapon);
  b.blob(V(0, 0.08, 0), V(0.1, 0.094, 0.1), clay, 12);
  b.tube([{ c: V(0, 0.15, 0), rx: 0.03, rz: 0.03 }, { c: V(0, 0.19, 0), rx: 0.022, rz: 0.022 }], { color: 0x5a3020, mat: Mat.ground }, { sides: 9, capEnd: true });
  b.tube([{ c: V(0, 0.185, 0), rx: 0.009, rz: 0.009 }, { c: V(0.025, 0.24, 0.01), rx: 0.009, rz: 0.009 }, { c: V(0.015, 0.29, 0.03), rx: 0.008, rz: 0.008 }], { color: 0xd8cdb0, mat: Mat.straw }, { sides: 5 });
  b.blob(V(0.015, 0.305, 0.034), V(0.028, 0.036, 0.028), { color: 0xffa030, mat: Mat.fire, through: 1 }, 6);
  return quiet(b, [tail(Bone.head, V(0.02, 1.68, -0.11), V(0.2, -0.4, -1), 0.4, 0.045, 0xb5521c, 0.9), tail(Bone.head, V(-0.02, 1.68, -0.11), V(-0.3, -0.6, -1), 0.3, 0.04, 0x9a4316, 0.9)], 'thrower', 'keep', 0.96, 1);
}

/** Veteran: masked helmet, two swords, scarred plates. */
function buildVeteran(): Body {
  const b = new MeshBuilder();
  const plates = lames(0x6f6878, 0.6, 1);
  const worn = iron(0x868d98, 0.75);
  const under = cloth(0x4b2f4a);
  torso(b, [[0.96, 0.17, 0.14], [1.1, 0.166, 0.136], [1.28, 0.19, 0.15], [1.38, 0.18, 0.13], [1.45, 0.115, 0.092], [1.49, 0.08, 0.072]], under, 22);
  torso(b, [[0.99, 0.178, 0.146], [1.1, 0.18, 0.148], [1.22, 0.2, 0.16], [1.32, 0.212, 0.166], [1.39, 0.19, 0.14]], plates, 28, 2.6);
  // Old blows, still bright in the metal.
  b.bind(Bone.chest);
  for (const [x, y, a, l] of [[0.06, 1.27, 0.7, 0.13], [-0.09, 1.21, -0.5, 0.09], [0.0, 1.34, 0.9, 0.07]] as const) b.box(V(x, y, 0.166 - x * x * 1.2), V(0.006, l, 0.008), { color: 0xd8dee6, mat: Mat.steel, gloss: 0.9 }, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a));
  const ochre = cloth(0xc08a2c);
  const lace: Lace = { cord: ochre, edge: worn, n: 4 };
  sleeves(b, under, { to: 1.45 });
  bracers(b, plates);
  cords(b, [[1.0, 0.179, 0.147], [1.1, 0.18, 0.148], [1.22, 0.2, 0.16], [1.32, 0.212, 0.166], [1.38, 0.193, 0.143]], [0.05, 0.12, 0.38, 0.45, 0.55, 0.62, 0.69, 0.81, 0.88, 0.95], ochre);
  band(b, 1.0, 0.184, 0.152, 0.028, worn);
  ties(b, 'arm', [[1.38, 0.056], [1.86, 0.048]], ochre);
  elbows(b, worn, 0.048);
  shoulders(b, plates, 0.27, 0.3, 0.085, [-1], lace);
  shoulders(b, { ...plates, color: 0x574f5e }, 0.24, 0.17, 0.06, [1], { cord: cloth(0x7a5a3a), edge: iron(0x5a5f68), n: 3 });
  knot(b, V(-0.262, 1.47, 0.08), { bones: [Bone.armR, Bone.chest], weights: [0.62, 0.38] }, ochre, 0.04);
  throat(b, plates, worn);
  knees(b, worn, leather(0x2d2320), 1.12);
  shins(b, plates, { cord: ochre, edge: worn, n: 3 }, leather(0x2d2320), 1.06);
  // Coins of men he has beaten, on a string at his side.
  chain(b, [Bone.hips], [V(-0.16, 1.0, 0.11), V(-0.13, 0.9, 0.19), V(-0.02, 0.88, 0.225), V(0.06, 0.98, 0.175)], 9, iron(0xd0a040, 0.9), 0.02);
  pouch(b, 0.44, 0.048, leather(0x3a2430), leather(0x55344a), worn, 0.93, 0.235);
  hands(b, leather(0x2d2320));
  skirt(b, under, 0.52, 0.11, { split: 0.03 });
  for (const [turn, h] of [[0.0, 0.26], [0.18, 0.3], [0.36, 0.2], [0.5, 0.3], [0.66, 0.3], [0.84, 0.17]] as const) {
    const a = turn * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    plate(b, V(out.x * 0.186, 0.99, out.z * 0.156), out, 0.17, h, 0.09, plates, mix(Bone.hips, Math.sin(a) > 0.25 ? Bone.thighL : Math.sin(a) < -0.25 ? Bone.thighR : Bone.hips, 0.4), 0.1, lace);
  }
  belt(b, cloth(0xc08a2c), 1.01, 0.06, 1.02);
  legs(b, cloth(0x3d3440), leather(0x3a2a22), { boot: true, wide: 1.04 });
  face(b, skinOf(0xa87a56));
  pointedHelmet(b, worn, iron(0x4b4b55, 0.6), 0.06);
  neckGuard(b, plates, 0.18, 0.04);
  // Steel mask with narrow eyes and a bared mouth.
  b.bind(Bone.head);
  b.tube([ring(1.555, 0.05, 0.075, 0.03), ring(1.59, 0.075, 0.103, 0.022), ring(1.64, 0.088, 0.117, 0.014), ring(1.69, 0.093, 0.117, 0.008)], worn, { sides: 22, arc: [0.02, 0.48] });
  b.tube([{ c: V(0, 1.68, 0.126), rx: 0.012, rz: 0.01 }, { c: V(0, 1.635, 0.143), rx: 0.017, rz: 0.012 }, { c: V(0, 1.625, 0.13), rx: 0.014, rz: 0.006 }], worn, { sides: 7, capEnd: true });
  const slit: Paint = { color: 0x050505, mat: Mat.skin };
  const gilt = iron(0xc08a2c, 0.7);
  for (const s of [1, -1]) {
    b.box(V(0.036 * s, 1.67, 0.1245), V(0.021, 0.0065, 0.003), slit, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3 * s, 0.24 * s)));
    b.blob(V(0.033 * s, 1.6695, 0.1285), V(0.006, 0.0045, 0.0016), { color: 0xd6c8b4, mat: Mat.skin, gloss: 0.4 }, 6);
    b.blob(V(0.032 * s, 1.6695, 0.1298), V(0.0026, 0.0036, 0.0012), { color: 0x120a08, mat: Mat.skin, gloss: 0.6 }, 5);
    // Cast brows, a curled moustache of gilt wire and lines worked into the cheeks.
    b.tube([{ c: V(0.009 * s, 1.683, 0.13), rx: 0.0045, rz: 0.005 }, { c: V(0.035 * s, 1.6915, 0.127), rx: 0.0062, rz: 0.006 }, { c: V(0.066 * s, 1.692, 0.1), rx: 0.002, rz: 0.003 }], gilt, { sides: 6, side: V(0, 1, 0), capEnd: true });
    b.tube([{ c: V(0.005 * s, 1.613, 0.129), rx: 0.004, rz: 0.004 }, { c: V(0.024 * s, 1.6135, 0.1265), rx: 0.0045, rz: 0.0045 }, { c: V(0.043 * s, 1.606, 0.116), rx: 0.0036, rz: 0.0036 }, { c: V(0.053 * s, 1.616, 0.108), rx: 0.0014, rz: 0.0014 }], gilt, { sides: 6, capEnd: true });
    for (const d of [0, 0.011]) b.tube([{ c: V((0.03 + d) * s, 1.65 - d * 0.4, 0.119 - d * 0.35), rx: 0.0018, rz: 0.0018 }, { c: V((0.045 + d) * s, 1.633 - d * 0.4, 0.111 - d * 0.45), rx: 0.0024, rz: 0.0024 }, { c: V((0.05 + d) * s, 1.612, 0.106 - d * 0.6), rx: 0.0012, rz: 0.0012 }], { color: 0x3a3d45, mat: Mat.steel, gloss: 0.4 }, { sides: 5 });
    b.blob(V(0.08 * s, 1.645, 0.066), V(0.0055, 0.0055, 0.0055), gilt, 5);
  }
  b.box(V(0, 1.5985, 0.1235), V(0.029, 0.0085, 0.003), slit);
  for (let i = -3; i <= 3; i++) for (const s of [1, -1]) b.box(V(i * 0.0082, 1.5985 + 0.0048 * s, 0.1255 - 0.0006 * Math.abs(i)), V(0.0028, 0.0034, 0.0024), { color: 0xcfc4a8, mat: Mat.steel, gloss: 0.4 });
  // One old cut through the steel.
  b.tube([{ c: V(-0.02, 1.7, 0.1265), rx: 0.001, rz: 0.001 }, { c: V(-0.05, 1.655, 0.114), rx: 0.0026, rz: 0.0022 }, { c: V(-0.07, 1.625, 0.09), rx: 0.001, rz: 0.001 }], slit, { sides: 5 });
  blade(b, { length: 0.84, width: 0.044, curve: 0.13, grip: 0.18, guard: 0.036, wrap: 0x2a1c2a, metal: 0xd6dde8, flare: 0.25 });
  // Second, shorter sword held in the left fist.
  const w = REST.wrist;
  b.place(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)).setPosition(w.x + 0.005, w.y - 0.075, w.z - 0.02));
  blade(b, { length: 0.56, width: 0.042, curve: 0.08, grip: 0.15, guard: 0.033, wrap: 0x2a1c2a, metal: 0xd6dde8, bone: Bone.handL });
  b.place(null);
  sheath(b, 0.88, 0.13, 0.05, leather(0x3a2430), 0x9a7a3a);
  const body = quiet(b, [tail(Bone.head, V(0, 1.9, -0.01), V(0, 0.2, -1), 0.34, 0.045, 0xc08a2c, 0.75, Mat.hair), tail(Bone.hips, V(0.08, 1.0, 0.165), V(0.1, -1, 0.3), 0.42, 0.055, 0xc08a2c, 0.6)], 'twin', 'keep', 1.03, 1.03);
  return { ...body, manner: { ...body.manner, ready: 'twin', cover: 'sabreCover' } };
}

export type Who = 'toma' | 'ise' | 'seoyun' | 'kiku' | 'masanari' | 'arslan' | 'naidan' | 'swordsman' | 'shield' | 'spearman' | 'archer' | 'brute' | 'thrower' | 'veteran';

export const CAST: Record<Who, { name: string; build: (worn?: number) => Body }> = {
  toma: { name: 'Toma', build: buildToma },
  ise: { name: 'Ise', build: buildIse },
  seoyun: { name: 'Seo-yun', build: buildSeoyun },
  kiku: { name: 'Kiku', build: buildKiku },
  masanari: { name: 'Masanari', build: buildMasanari },
  arslan: { name: 'Arslan', build: buildArslan },
  naidan: { name: 'Naidan', build: buildNaidan },
  swordsman: { name: 'Swordsman', build: buildSwordsman },
  shield: { name: 'Shield bearer', build: buildShieldBearer },
  spearman: { name: 'Spearman', build: buildSpearman },
  archer: { name: 'Archer', build: buildArcher },
  brute: { name: 'Brute', build: buildBrute },
  thrower: { name: 'Fire thrower', build: buildFireThrower },
  veteran: { name: 'Veteran', build: buildVeteran },
};
