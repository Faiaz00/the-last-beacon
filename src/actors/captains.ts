import * as THREE from 'three';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import { at, backHair, blade, bowAndArrow, cloak, face, greatBlade, ironClub, limb, mix, plate, sticks, torso, V, type Body, type Lace } from './bodies';
import { MeshBuilder, type Paint } from './builder';
import { apron, arms, bareTorso, belt, bracers, cloth, fur, hairCap, hands, iron, leather, lames, legs, neckGuard, pointedHelmet, quiet, ring, shoulders, skinOf, skirt, sleeves, spear, strap, tail, wood } from './garments';
import { band, buckle, chain, coil, cords, elbows, knees, knot, lacedWith, necklace, pouch, shins, studs, thighs, throat, ties } from './pieces';
import { Bone, Extra, REST } from './skeleton';

/** Those who hold a place, each with a weapon that Toma takes from them. */

/** Full plate of the old kind: the skirt, sleeves and shins a complete armour has. */
export function fullArmour(b: MeshBuilder, plates: Paint, under: Paint, cord: Paint, trim: Paint): void {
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

const armR = (s: number): [number, number] => (s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR]);

/** Sorgan of the two knives: narrow, hooded, never still, with the knives of other men on his belt. */
function buildSorgan(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa9744c);
  const coat = cloth(0x2f4038, 1);
  const violet = cloth(0x7a3f96);
  const hide = leather(0x6a3b22);
  const brass = iron(0xc58a35, 0.75);
  torso(b, [[0.95, 0.158, 0.13], [1.08, 0.15, 0.124], [1.26, 0.176, 0.138], [1.38, 0.168, 0.122], [1.45, 0.108, 0.088], [1.49, 0.074, 0.068]], coat, 24);
  torso(b, [[1.0, 0.166, 0.138], [1.12, 0.166, 0.138], [1.24, 0.186, 0.15], [1.34, 0.19, 0.148]], hide, 26);
  cords(b, [[1.01, 0.167, 0.139], [1.12, 0.167, 0.139], [1.24, 0.187, 0.151], [1.33, 0.19, 0.149]], [0.04, 0.12, 0.2, 0.3, 0.38, 0.46, 0.6, 0.7, 0.8, 0.9], violet, 0.016, 2.5);
  band(b, 1.335, 0.194, 0.152, 0.026, brass, 2.5);
  sleeves(b, coat, { to: 1.2, wide: 0.92, cuff: violet });
  arms(b, skin, 0.94, undefined, 0.6);
  bracers(b, hide);
  ties(b, 'arm', [[1.3, 0.055], [1.5, 0.054], [1.7, 0.051], [1.9, 0.047]], violet, 0.05);
  elbows(b, brass, 0.044);
  // One shoulder in plate, the other free to throw.
  shoulders(b, lames(0x3a3440, 0.6, 1), 0.25, 0.27, 0.07, [1], { cord: violet, edge: brass, n: 5 });
  hands(b, hide, 0.98);
  skirt(b, coat, 0.6, 0.08, { split: 0.05, trim: violet, wide: 0.96 });
  legs(b, cloth(0x2a2a32), hide, { boot: true, wide: 0.92 });
  knees(b, brass, hide, 0.98);
  shins(b, lames(0x3a3440, 0.6, 1), { cord: violet, edge: brass, n: 3 }, hide, 1);
  belt(b, violet, 1.0, 0.09, 0.97);
  buckle(b, 1.0, 0.158, 0.04, brass, violet);
  // Seven small blades across the chest, taken from seven men.
  strap(b, 1, hide, 0.02);
  b.bind(Bone.chest);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x = 0.12 - 0.24 * t;
    const y = 1.41 - 0.32 * t;
    const z = 0.152 + 0.022 * Math.sin(Math.PI * t);
    b.box(V(x, y, z + 0.008), V(0.007, 0.042, 0.005), { color: 0xd8dfe8, mat: Mat.steel, gloss: 0.9 });
    b.box(V(x, y + 0.055, z + 0.008), V(0.01, 0.02, 0.007), i % 2 ? brass : hide);
  }
  pouch(b, 0.4, 0.044, hide, leather(0x4a2616), brass, 0.92);
  pouch(b, 0.62, 0.05, leather(0x4a2616), hide, brass, 0.92);
  face(b, skin, { masked: true, eye: 1.02, slant: 0.18, brows: 1.1, head: [0.93, 1.02, 1], age: 0.3, stern: 0.9, iris: 0xb08a3a, scars: [[[0.045, 0.1], [0.03, 0.02]]] });
  // Hood, and a violet cloth over nose and mouth.
  b.bind(Bone.head);
  b.tube([ring(1.545, 0.08, 0.1, 0.004), ring(1.59, 0.088, 0.115, 0.008), ring(1.642, 0.09, 0.117, 0.006)], violet, { sides: 22, shape: (t, a) => 1 + 0.02 * Math.sin(t * TAU * 5 + a * 4) });
  b.tube([ring(1.5, 0.118, 0.112, -0.012, { skin: { bones: [Bone.chest] } }), ring(1.56, 0.108, 0.118, -0.016), ring(1.64, 0.108, 0.124, -0.018), ring(1.72, 0.112, 0.128, -0.014), ring(1.8, 0.088, 0.1, -0.02), ring(1.846, 0.03, 0.036, -0.034), ring(1.852, 0.004, 0.004, -0.04)], coat, { sides: 26, arc: [0.37, 1.13] });
  b.tube([ring(1.71, 0.11, 0.13, -0.006), ring(1.78, 0.098, 0.114, -0.012), ring(1.836, 0.04, 0.05, -0.022)], coat, { sides: 26, capEnd: true });
  b.tube([ring(1.7, 0.114, 0.133, -0.004), ring(1.718, 0.114, 0.133, -0.004)], violet, { sides: 26 });
  for (const s of [1, -1]) blade(b, { length: 0.46, width: 0.046, curve: 0.09, grip: 0.12, guard: 0.026, wrap: 0x5a2c70, metal: 0xe6ecf6, flare: 0.25, bone: s > 0 ? Extra.daggerL : Extra.daggerR });
  const body = quiet(b, [
    tail(Bone.head, V(0.03, 1.6, -0.12), V(0.3, -0.3, -1), 0.62, 0.05, 0x7a3f96, 0.95), tail(Bone.head, V(-0.03, 1.6, -0.12), V(-0.3, -0.5, -1), 0.5, 0.045, 0x5f2f78, 0.95),
    tail(Bone.hips, V(0.14, 0.99, -0.1), V(0.4, -1, -0.4), 0.42, 0.06, 0x7a3f96, 0.7), tail(Bone.hips, V(-0.14, 0.99, -0.1), V(-0.4, -1, -0.4), 0.36, 0.055, 0x5f2f78, 0.7),
  ], 'proud', 'free', 1.02, 0.97);
  return { ...body, manner: { ...body.manner, ready: 'daggerReady', cover: 'daggerCover', arms: 'daggers' } };
}

/** Dorben, master of the ships: as wide as a door, tarred coat, an oar with an iron shoe in his fists. */
function buildDorben(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa06a45);
  const tar = leather(0x2b3440);
  const rope: Paint = { color: 0xc0a064, mat: Mat.straw };
  const sea = cloth(0x3f7f92, 2);
  const steel = iron(0x98a2ad, 0.75);
  bareTorso(b, [[0.88, 0.196, 0.19], [1.0, 0.2, 0.205], [1.12, 0.202, 0.206], [1.27, 0.222, 0.19], [1.39, 0.208, 0.154], [1.46, 0.14, 0.112], [1.5, 0.092, 0.084]], skin, 0.5);
  // An open coat: two fronts and a back, heavy with salt.
  torso(b, [[0.9, 0.214, 0.21], [1.05, 0.216, 0.217], [1.2, 0.224, 0.21], [1.33, 0.23, 0.186], [1.43, 0.19, 0.142]], tar, 30, 2.5, (t) => (Math.abs(t < 0.5 ? t : t - 1) < 0.055 ? 0.9 : 1));
  b.bind(Bone.chest);
  b.tube([ring(1.4, 0.226, 0.18), ring(1.45, 0.226, 0.178), ring(1.505, 0.148, 0.128)], fur(0x8a8378), { sides: 28, shape: (t, a) => 1 + 0.07 * Math.sin(t * TAU * 13 + a * 5) });
  arms(b, skin, 1.46);
  for (const s of [1, -1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], armR(s), [[0, 0.112], [0.4, 0.106], [0.72, 0.1]], tar, { sides: 14 });
  ties(b, 'arm', [[0.7, 0.104], [1.4, 0.084], [1.62, 0.08], [1.88, 0.07]], rope, 0.06);
  shoulders(b, lames(0x39454f, 0.4, 1), 0.27, 0.24, 0.07, [1, -1], lacedWith(0x3f7f92, 0x98a2ad, 4, 0.6));
  // The chain of an anchor over the shoulder, and the ring it once hung from.
  chain(b, [Bone.chest], [V(0.19, 1.43, 0.12), V(0.1, 1.33, 0.215), V(-0.04, 1.2, 0.236), V(-0.15, 1.08, 0.215), V(-0.22, 1.0, 0.12)], 10, steel, 0.036);
  coil(b, 0.36, rope, 0.095, 0.88);
  buckle(b, 0.98, 0.228, 0.055, steel, sea);
  for (const turn of [0.13, 0.36, 0.64, 0.87]) {
    const a = turn * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    plate(b, V(out.x * 0.214, 0.955, out.z * 0.212), out, 0.23, 0.3, 0.08, tar, mix(Bone.hips, Math.sin(a) > 0 ? Bone.thighL : Bone.thighR, 0.4), 0.1, { cord: sea, edge: rope, n: 4 });
  }
  hands(b, skin, 1.2);
  skirt(b, sea, 0.58, 0.09, { wide: 1.18, split: 0.04, trim: rope });
  legs(b, cloth(0x4b4a44), leather(0x2a241e), { boot: true, wide: 1.24 });
  knees(b, steel, leather(0x2a241e), 1.2);
  belt(b, sea, 0.98, 0.12, 1.24);
  necklace(b, 7, { color: 0xeee6cf, mat: Mat.steel, gloss: 0.4 }, 0.019, 1.33, true, 0.045);
  const thin = 1 / 1.22;
  b.place(new THREE.Matrix4().makeScale(thin, 1, 1));
  face(b, skin, { head: [1.08, 1, 1.03], eye: 0.86, slant: 0.02, brows: 1.7, brow: 0x6e675e, neck: 1.35, beard: 0x7d756a, moustache: 0x8a8278, age: 0.9, broad: 1.18, nose: 1.35, bent: -1, stern: 0.8, scars: [[[-0.05, 0.12], [-0.03, 0.02]], [[0.02, 0.13], [0.05, 0.1]]] });
  // A cloth wound round the head, knotted behind, and one ring.
  b.bind(Bone.head);
  b.tube([ring(1.695, 0.104, 0.12, -0.004), ring(1.73, 0.111, 0.126, -0.006), ring(1.775, 0.098, 0.111, -0.008), ring(1.815, 0.05, 0.058, -0.012), ring(1.822, 0.006, 0.006, -0.012)], sea, { sides: 22, shape: (t, a) => 1 + 0.03 * Math.sin(t * TAU * 6 + a * 9) });
  b.blob(V(0.094, 1.615, 0.0), V(0.008, 0.02, 0.02), iron(0xd9a83a, 0.9), 6);
  b.place(null);
  backHair(b, 0x6e675e, 1.52);
  // The oar.
  b.bind(Bone.weapon);
  const ash: Paint = { color: 0x9a7448, mat: Mat.wood, gloss: 0.3 };
  b.tube([{ c: V(0, -1.1, 0), rx: 0.021, rz: 0.021 }, { c: V(0, 0.2, 0), rx: 0.024, rz: 0.024 }, { c: V(0, 0.86, 0), rx: 0.032, rz: 0.024 }, { c: V(0, 1.08, 0), rx: 0.115, rz: 0.018 }, { c: V(0, 1.68, 0), rx: 0.145, rz: 0.014 }, { c: V(0, 1.76, 0), rx: 0.12, rz: 0.01 }], ash, { sides: 12, capStart: true, capEnd: true });
  b.tube([{ c: V(0, 1.42, 0), rx: 0.142, rz: 0.021 }, { c: V(0, 1.7, 0), rx: 0.154, rz: 0.021 }, { c: V(0, 1.79, 0), rx: 0.126, rz: 0.013 }], steel, { sides: 12, capEnd: true });
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) b.blob(V((i % 2 ? 1 : -1) * 0.075, 1.47 + i * 0.075, 0.02 * s), V(0.016, 0.016, 0.01), iron(0xd6dde6, 0.9), 5);
  for (let i = 0; i < 7; i++) b.tube([{ c: V(0, -0.32 + i * 0.05, 0), rx: 0.03, rz: 0.03 }, { c: V(0, -0.292 + i * 0.05, 0), rx: 0.03, rz: 0.03 }], rope, { sides: 8 });
  b.tube([{ c: V(0, -1.12, 0), rx: 0.034, rz: 0.034 }, { c: V(0, -0.98, 0), rx: 0.03, rz: 0.03 }], steel, { sides: 10, capStart: true });
  const body = quiet(b, [
    tail(Bone.head, V(0.02, 1.73, -0.13), V(0.2, -0.4, -1), 0.4, 0.05, 0x3f7f92, 0.85), tail(Bone.head, V(-0.02, 1.73, -0.13), V(-0.3, -0.6, -1), 0.32, 0.045, 0x2f6676, 0.85),
    tail(Bone.hips, V(0.16, 0.96, 0.17), V(0.2, -1, 0.3), 0.46, 0.05, 0xc0a064, 0.45, Mat.straw), tail(Bone.hips, V(-0.1, 0.96, 0.21), V(-0.1, -1, 0.3), 0.5, 0.075, 0x3f7f92, 0.55),
  ], 'spear', 'keep', 1.1, 1.24);
  return { ...body, manner: { ...body.manner, ready: 'spearReady', cover: 'spearCover' } };
}

/** The iron face: black iron from head to foot, a smooth mask with two slits, a crown of nails. Nobody has heard him speak. */
function buildIronFace(): Body {
  const b = new MeshBuilder();
  const black = lames(0x23252e, 0.4, 0);
  const steel = iron(0x6f7884, 0.55);
  const ember = cloth(0xc8461c);
  fullArmour(b, black, cloth(0x1c1a20), ember, iron(0x5c6470, 0.5));
  shoulders(b, black, 0.4, 0.26, 0.15, [1, -1], { cord: ember, edge: steel, n: 4 });
  b.bind(Bone.chest);
  // Ribs of iron over the chest, riveted.
  for (let i = 0; i < 4; i++) band(b, 1.12 + i * 0.075, 0.194 + i * 0.011, 0.156 + i * 0.006, 0.022, steel, 2.6);
  studs(b, [Bone.chest], Array.from({ length: 12 }, (_, i) => V((i % 2 ? 1 : -1) * 0.09, 1.12 + Math.floor(i / 2) * 0.0375 * 1.3, 0.176)), iron(0xb0b8c4, 0.7), 0.012);
  chain(b, [Bone.hips], [V(0.18, 1.0, 0.1), V(0.12, 0.88, 0.21), V(0, 0.84, 0.235), V(-0.12, 0.88, 0.21), V(-0.18, 1.0, 0.1)], 11, steel, 0.026);
  hands(b, iron(0x4c515b, 0.7), 1.2);
  legs(b, cloth(0x1c1a20), black, { boot: true, wide: 1.24 });
  knees(b, steel, black, 1.24);
  shins(b, black, { cord: ember, edge: steel, n: 4 }, leather(0x17151a), 1.2);
  belt(b, ember, 1.0, 0.075, 1.08);
  face(b, skinOf(0x8a6248), { masked: true, neck: 1.2 });
  b.bind(Bone.head);
  const mask = iron(0x7d8794, 0.5);
  b.tube([ring(1.53, 0.07, 0.092, 0.012), ring(1.585, 0.092, 0.12, 0.014), ring(1.65, 0.106, 0.134, 0.01), ring(1.72, 0.112, 0.134, 0.004), ring(1.79, 0.096, 0.11, -0.002), ring(1.836, 0.05, 0.058, -0.004), ring(1.85, 0.006, 0.006, -0.004)], mask, { sides: 30, capEnd: true });
  const slit: Paint = { color: 0x030303, mat: Mat.skin };
  for (const s of [1, -1]) {
    b.box(V(0.043 * s, 1.672, 0.129), V(0.03, 0.007, 0.01), slit, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.38 * s, 0.16 * s)));
    b.blob(V(0.041 * s, 1.672, 0.135), V(0.009, 0.0055, 0.004), { color: 0xff6a2a, mat: Mat.fire, through: 0.4 }, 5);
    // A tear of rust under each eye.
    b.tube([{ c: V(0.043 * s, 1.655, 0.137), rx: 0.005, rz: 0.002 }, { c: V(0.047 * s, 1.61, 0.131), rx: 0.0035, rz: 0.002 }, { c: V(0.044 * s, 1.575, 0.116), rx: 0.001, rz: 0.001 }], { color: 0x8a3a1a, mat: Mat.steel, gloss: 0.2 }, { sides: 5, side: V(1, 0, 0) });
  }
  b.box(V(0, 1.69, 0.137), V(0.006, 0.075, 0.006), iron(0x8b939f, 0.8));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const o = V(Math.sin(a), 0, Math.cos(a));
    b.tube([{ c: V(o.x * 0.1, 1.77, o.z * 0.116), rx: 0.014, rz: 0.014 }, { c: V(o.x * 0.128, 1.84, o.z * 0.146), rx: 0.011, rz: 0.011 }, { c: V(o.x * 0.138, 1.92 + (i % 2) * 0.03, o.z * 0.156), rx: 0.002, rz: 0.002 }], steel, { sides: 6 });
  }
  b.tube([ring(1.755, 0.112, 0.13, 0), ring(1.785, 0.11, 0.127, 0)], iron(0x7b838f, 0.8), { sides: 26 });
  ironClub(b, Bone.weapon, 1.22);
  cloak(b, cloth(0x33181a), ember, 0.4, { wide: 1.1, ragged: 0.25 });
  const body = quiet(b, [
    tail(Bone.hips, V(0.1, 0.99, 0.18), V(0.1, -1, 0.2), 0.42, 0.07, 0xc8461c, 0.6), tail(Bone.chest, V(-0.24, 1.46, -0.08), V(-0.5, -0.6, -1), 0.5, 0.07, 0xa8381a, 0.7),
  ], 'brute', 'keep', 1.16, 1.24);
  return { ...body, manner: { ...body.manner, ready: 'brute', cover: 'bruteCover' } };
}

/** Juntei, who opened the gate: a big monk, robe torn from one shoulder, prayer beads like fists, two sticks on a chain. */
function buildJuntei(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb88358);
  const robe = cloth(0x3a2a30, 1);
  const saffron = cloth(0xe0941f, 1);
  const brass = iron(0xd8a83a, 0.85);
  bareTorso(b, [[0.92, 0.176, 0.15], [1.03, 0.176, 0.152], [1.16, 0.19, 0.156], [1.3, 0.216, 0.162], [1.4, 0.204, 0.14], [1.46, 0.13, 0.1], [1.5, 0.088, 0.08]], skin, 0.9);
  arms(b, skin, 1.34);
  // The robe holds on one side only.
  b.sheet(14, 10, 0.62, 0.62, (u, v) => {
    const a = -1.7 + u * 3.9;
    const y = 0.97 + v * (0.5 - 0.36 * (1 - Math.sin(a) * 0.5 - 0.5));
    const k = 1.05 + 0.12 * Math.max(0, (y - 1.05) * 1.6) - 0.8 * Math.max(0, y - 1.41);
    return V(Math.sin(a) * 0.208 * k, y, Math.cos(a) * 0.178 * k);
  }, robe, (_, v) => mix(Bone.spine, Bone.chest, v));
  for (const s of [1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], armR(s), [[0, 0.1], [0.5, 0.1], [1, 0.108], [1.3, 0.13]], robe, { sides: 16, loose: (t) => 0.5 * t });
  ties(b, 'arm', [[1.42, 0.07], [1.54, 0.068], [1.66, 0.066], [1.78, 0.063], [1.9, 0.059]], cloth(0xe8dcc0), 0.075);
  ties(b, 'arm', [[0.45, 0.092]], brass, 0.06, [-1]);
  skirt(b, robe, 0.34, 0.12, { split: 0.05, trim: saffron, wide: 1.1 });
  belt(b, saffron, 1.0, 0.13, 1.1);
  knot(b, V(0.07, 0.99, 0.19), { bones: [Bone.hips] }, saffron, 0.075);
  hands(b, skin, 1.15);
  legs(b, cloth(0x5a4a44), cloth(0xe8dcc0), { wide: 1.08, wrap: cloth(0xe8dcc0) });
  necklace(b, 19, { color: 0x6e2a1a, mat: Mat.wood, gloss: 0.8 }, 0.032, 1.16, false, 0.045);
  // The key of the gate he opened, on a chain of its own.
  chain(b, [Bone.hips], [V(-0.18, 1.0, 0.1), V(-0.17, 0.9, 0.18), V(-0.15, 0.8, 0.2)], 6, brass, 0.016);
  b.bind(Bone.hips, Bone.thighR);
  b.box(V(-0.15, 0.735, 0.205), V(0.008, 0.075, 0.008), brass);
  b.box(V(-0.137, 0.68, 0.205), V(0.018, 0.009, 0.007), brass);
  b.box(V(-0.137, 0.71, 0.205), V(0.014, 0.008, 0.007), brass);
  pouch(b, 0.7, 0.05, robe, saffron, brass, 0.92, 0.23);
  face(b, skin, { head: [1.06, 1.02, 1.03], eye: 0.96, slant: 0.1, brows: 1.9, brow: 0x241612, neck: 1.35, broad: 1.12, nose: 1.15, bent: 0.8, age: 0.6, stern: 1, stubble: 0x5a4638, paint: { color: 0xe0941f, how: 'band' }, scars: [[[0.06, 0.13], [0.05, 0.02], [0.03, -0.03]]] });
  b.bind(Bone.head);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) b.blob(V((i - 1) * 0.02, 1.772 - r * 0.014, 0.04 + r * 0.016), V(0.005, 0.003, 0.005), { color: 0x6a3020, mat: Mat.skin }, 4);
  b.tube([ring(1.7, 0.097, 0.113, -0.002), ring(1.722, 0.097, 0.112, -0.002)], cloth(0xe8dcc0), { sides: 24 });
  for (const s of [1, -1]) b.blob(V(0.09 * s, 1.605, 0.0), V(0.009, 0.024, 0.012), brass, 6);
  sticks(b);
  const body = quiet(b, [
    tail(Bone.head, V(0.02, 1.71, -0.115), V(0.2, -0.3, -1), 0.5, 0.045, 0xe8dcc0, 0.9), tail(Bone.head, V(-0.02, 1.71, -0.115), V(-0.3, -0.5, -1), 0.42, 0.04, 0xcfc2a4, 0.9),
    tail(Bone.hips, V(0.09, 0.97, 0.2), V(0.1, -1, 0.3), 0.56, 0.09, 0xe0941f, 0.6), tail(Bone.hips, V(-0.05, 0.98, -0.17), V(-0.1, -1, -0.5), 0.6, 0.1, 0x3a2a30, 0.6),
  ], 'chuckReady', 'keep', 1.09, 1.14);
  return { ...body, manner: { ...body.manner, ready: 'chuckReady', cover: 'chuckCover', arms: 'nunchucks' } };
}

/** Kharga, the headsman: bare arms, a long apron, a hood with two holes, and the widest blade on the island. */
function buildKharga(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0x9a6a4a);
  const hood = cloth(0x6e1512, 1);
  const hide = leather(0x4a1f16);
  const steel = iron(0x9aa4b0, 0.8);
  bareTorso(b, [[0.9, 0.176, 0.152], [1.02, 0.176, 0.152], [1.16, 0.194, 0.158], [1.3, 0.226, 0.168], [1.4, 0.214, 0.144], [1.46, 0.138, 0.104], [1.5, 0.094, 0.084]], skin, 1);
  arms(b, skin, 1.52);
  strap(b, 1, hide, 0.03);
  strap(b, -1, hide, 0.03);
  studs(b, [Bone.chest], [-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => V(s * (0.12 - i * 0.055), 1.41 - i * 0.075, 0.175 + 0.006 * i))), steel, 0.014);
  buckle(b, 1.2, 0.178, 0.05, steel, hood);
  for (const s of [1, -1]) limb(b, [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)], armR(s), [[1.35, 0.08], [1.6, 0.076], [1.95, 0.063]], hide, { sides: 14 });
  ties(b, 'arm', [[1.4, 0.083], [1.62, 0.079], [1.9, 0.068]], steel, 0.05);
  ties(b, 'arm', [[0.52, 0.106]], hood, 0.1);
  shoulders(b, lames(0x3a2020, 0.5, 1), 0.27, 0.22, 0.08, [-1], lacedWith(0xb0281e, 0x9aa4b0, 4, 0.7));
  hands(b, hide, 1.2);
  skirt(b, cloth(0x2c2026, 1), 0.3, 0.12, { split: 0.05, trim: hood, wide: 1.12 });
  apron(b, hide, hood, 0.42, 0.42, 0.2);
  // Marks cut into the apron, five and five.
  for (let i = 0; i < 9; i++) if (i % 5 !== 4) b.sheet(1, 3, 0.01, 0.08, (u, v) => V((i - 4) * 0.032 + u * 0.01, 0.72 + v * 0.08, 0.232 - 0.02 * (0.72 + v * 0.08 - 0.7)), cloth(0xd8c8a8), () => ({ bones: [Bone.hips] }));
  belt(b, hide, 1.0, 0.1, 1.12);
  chain(b, [Bone.hips], [V(-0.19, 1.0, 0.06), V(-0.21, 0.86, 0.12), V(-0.19, 0.74, 0.15)], 8, steel, 0.02);
  legs(b, cloth(0x2c2026), hide, { boot: true, wide: 1.2 });
  knees(b, steel, hide, 1.18);
  shins(b, lames(0x3a2020, 0.5, 1), lacedWith(0xb0281e, 0x9aa4b0, 3), hide, 1.14);
  thighs(b, lames(0x3a2020, 0.5, 1), lacedWith(0xb0281e, 0x9aa4b0, 4), 0.17);
  const thin = 1 / 1.16;
  b.place(new THREE.Matrix4().makeScale(thin, 1, 1));
  face(b, skin, { masked: true, eye: 0.95, slant: 0.02, brows: 0.6, neck: 1.35, stern: 1, iris: 0x9a9288 });
  // A hood to the shoulders, sewn shut over the mouth.
  b.bind(Bone.head);
  b.tube([ring(1.455, 0.19, 0.155, 0.0, { skin: { bones: [Bone.chest] } }), ring(1.5, 0.13, 0.12, 0, { skin: { bones: [Bone.chest] } }), ring(1.55, 0.096, 0.116, 0.006), ring(1.61, 0.097, 0.124, 0.008), ring(1.648, 0.097, 0.121, 0.006)], hood, { sides: 26, shape: (t, a) => 1 + 0.025 * Math.sin(t * TAU * 7 + a * 5) });
  b.tube([ring(1.69, 0.1, 0.118, 0.001), ring(1.74, 0.1, 0.114, -0.004), ring(1.8, 0.074, 0.085, -0.012), ring(1.87, 0.028, 0.034, -0.03), ring(1.92, 0.004, 0.004, -0.06)], hood, { sides: 26, capEnd: true });
  b.tube([ring(1.645, 0.098, 0.119, 0.003), ring(1.695, 0.101, 0.119, 0.001)], hood, { sides: 20, arc: [0.41, 1.09] });
  b.box(V(0, 1.67, 0.119), V(0.012, 0.028, 0.004), hood);
  for (let i = -3; i <= 3; i++) b.box(V(i * 0.012, 1.585, 0.131 - Math.abs(i) * 0.0018), V(0.0022, 0.014, 0.003), cloth(0xd8c8a8), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), i % 2 ? 0.25 : -0.25));
  b.tube([ring(1.53, 0.112, 0.122, 0.002), ring(1.548, 0.106, 0.121, 0.003)], leather(0x1e1210), { sides: 22 });
  b.place(null);
  greatBlade(b, Bone.weapon);
  const body = quiet(b, [
    tail(Bone.head, V(0, 1.915, -0.06), V(0, -0.2, -1), 0.4, 0.05, 0x6e1512, 0.8), tail(Bone.hips, V(0.12, 0.97, -0.17), V(0.2, -1, -0.5), 0.52, 0.08, 0x8a1c16, 0.6), tail(Bone.hips, V(-0.1, 0.97, -0.17), V(-0.2, -1, -0.5), 0.46, 0.08, 0x6e1512, 0.6),
  ], 'brute', 'keep', 1.14, 1.16);
  return { ...body, manner: { ...body.manner, ready: 'guardHigh', cover: 'block' } };
}

/** Yesui, the Heron: long and thin, a mantle of grey feathers, a bow taller than most men. */
function buildYesui(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xc59a72);
  const slate = cloth(0x5d7f8c, 1);
  const bone: Paint = { color: 0xe6e2d4, mat: Mat.steel, gloss: 0.4 };
  const hide = leather(0x34302e);
  const coral = cloth(0xe06a3c);
  torso(b, [[0.96, 0.144, 0.12], [1.08, 0.132, 0.112], [1.24, 0.158, 0.13], [1.37, 0.158, 0.116], [1.45, 0.1, 0.084], [1.5, 0.066, 0.062]], slate, 24);
  torso(b, [[1.0, 0.15, 0.127], [1.1, 0.145, 0.124], [1.22, 0.166, 0.139], [1.32, 0.17, 0.14]], hide, 24);
  cords(b, [[1.01, 0.152, 0.128], [1.12, 0.149, 0.127], [1.22, 0.167, 0.14], [1.31, 0.171, 0.141]], [0.06, 0.16, 0.28, 0.4, 0.6, 0.76, 0.9], coral, 0.015, 2.5);
  sleeves(b, slate, { to: 1.3, wide: 0.88, cuff: coral });
  arms(b, skin, 0.86, undefined, 0.45);
  bracers(b, hide);
  ties(b, 'arm', [[1.3, 0.053], [1.45, 0.052], [1.6, 0.05], [1.75, 0.048], [1.9, 0.045]], bone, 0.05, [1]);
  hands(b, hide, 0.95);
  skirt(b, slate, 0.46, 0.1, { split: 0.06, trim: coral, wide: 0.94 });
  legs(b, cloth(0x3a444c), hide, { boot: true, wide: 0.86 });
  knees(b, bone, hide, 0.94);
  belt(b, coral, 1.0, 0.07, 0.92);
  buckle(b, 1.0, 0.148, 0.034, bone, hide);
  // Three rows of feathers over the shoulders, each with a will of its own.
  b.bind(Bone.chest);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 17; i++) {
    const a = 0.62 + (i / 16) * (TAU - 1.24) + (r % 2) * 0.12;
    const o = V(Math.sin(a), 0, Math.cos(a));
    const k = 0.13 + r * 0.055;
    const y = 1.47 - r * 0.055;
    const long = 0.24 + r * 0.05 + 0.03 * Math.sin(i * 2.3 + r);
    b.tube([{ c: V(o.x * k * 1.25, y, o.z * k), rx: 0.016, rz: 0.006 }, { c: V(o.x * (k + 0.09) * 1.25, y - long * 0.45, o.z * (k + 0.08)), rx: 0.034, rz: 0.007 }, { c: V(o.x * (k + 0.12) * 1.25, y - long, o.z * (k + 0.1)), rx: 0.004, rz: 0.003 }], cloth(r === 2 ? 0x8fa6b0 : r ? 0xc6d0d2 : 0xe9ebe4), { sides: 5, side: V(Math.cos(a), 0, -Math.sin(a)), sway: (t) => t * 0.5 });
  }
  pouch(b, 0.16, 0.044, hide, coral, bone, 0.92);
  // The quiver sits high on the back, and its arrows are white.
  b.bind(Bone.chest);
  const [q0, q1] = [V(0.13, 0.98, -0.2), V(-0.12, 1.5, -0.27)];
  b.tube([{ c: q0, rx: 0.05, rz: 0.04 }, { c: q1, rx: 0.078, rz: 0.058 }], hide, { sides: 12, capStart: true });
  b.tube([{ c: q1.clone().lerp(q0, 0.06), rx: 0.083, rz: 0.062 }, { c: q1, rx: 0.084, rz: 0.063 }], bone, { sides: 12 });
  const dir = q1.clone().sub(q0).normalize();
  for (let i = 0; i < 9; i++) {
    const p = q1.clone().add(V(((i % 3) - 1) * 0.04, 0, (Math.floor(i / 3) - 1) * 0.028));
    const e = p.clone().addScaledVector(dir, 0.2 + (i % 4) * 0.03);
    b.tube([{ c: p, rx: 0.005, rz: 0.005 }, { c: e, rx: 0.005, rz: 0.005 }], wood, { sides: 4 });
    b.tube([{ c: e.clone().addScaledVector(dir, -0.09), rx: 0.008, rz: 0.018 }, { c: e.clone().addScaledVector(dir, -0.05), rx: 0.012, rz: 0.03 }, { c: e, rx: 0.008, rz: 0.022 }], cloth(i % 3 ? 0xf0eee4 : 0xe06a3c), { sides: 5 });
  }
  face(b, skin, { head: [0.92, 1.08, 1], eye: 1.05, slant: 0.2, brows: 0.8, neck: 0.84, nose: 1.1, age: 0.3, stern: 0.7, lips: 0x8a4a3c, iris: 0xd8a030, paint: { color: 0x2c4048, how: 'band' }, soft: true });
  hairCap(b, 0x20262a, 1.03, 0.3);
  backHair(b, 0x20262a, 1.3);
  // A crest like the bird's: three long plumes, and a beak of bone over the brow.
  b.bind(Bone.head);
  b.tube([ring(1.71, 0.1, 0.115, -0.004), ring(1.738, 0.099, 0.112, -0.006)], hide, { sides: 22 });
  b.tube([{ c: V(0, 1.735, 0.1), rx: 0.024, rz: 0.016 }, { c: V(0, 1.75, 0.15), rx: 0.014, rz: 0.01 }, { c: V(0, 1.728, 0.21), rx: 0.002, rz: 0.002 }], bone, { sides: 7 });
  for (const [x, l, c] of [[0, 0.46, 0xf0eee4], [0.035, 0.38, 0x8fa6b0], [-0.035, 0.38, 0x8fa6b0]] as const) b.tube([{ c: V(x, 1.79, -0.05), rx: 0.012, rz: 0.006 }, { c: V(x * 2, 1.86 + l * 0.12, -0.05 - l * 0.5), rx: 0.024, rz: 0.006 }, { c: V(x * 3, 1.84, -0.05 - l), rx: 0.003, rz: 0.002 }], cloth(c), { sides: 5, side: V(1, 0, 0), sway: (t) => t * 0.6 });
  bowAndArrow(b, { up: 0.98, down: 0.78, bend: 0.1, wood: 0x26343c, wrap: 0xe06a3c, metal: 0xe6ecf4, feather: 0xf0eee4 });
  const body = quiet(b, [
    tail(Bone.hips, V(0.08, 0.99, -0.15), V(0.2, -1, -0.5), 0.6, 0.06, 0xe06a3c, 0.7), tail(Bone.hips, V(-0.08, 0.99, -0.15), V(-0.2, -1, -0.5), 0.52, 0.055, 0xb84a26, 0.7),
    tail(Bone.head, V(0.05, 1.7, -0.11), V(0.3, -0.4, -1), 0.42, 0.035, 0xe06a3c, 0.9),
  ], 'bowReady', 'keep', 1.09, 0.9);
  return { ...body, manner: { ...body.manner, ready: 'bowReady', cover: 'bowReady', arms: 'bow' } };
}

/** His forearm lies level, so the door is hung across it. */
const DOOR = -Math.PI / 2 + 0.1;
/** Qadan the Wall: he tore the door out of this fort, and has carried it on his arm since. */
function buildQadan(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xa87650);
  const moss = cloth(0x55663a, 1);
  const plates = lames(0x7a5a34, 0.45, 1);
  const steel = iron(0x8f98a4, 0.7);
  const brass = iron(0xc99a40, 0.8);
  const hide = leather(0x3a281a);
  torso(b, [[0.94, 0.196, 0.166], [1.06, 0.2, 0.17], [1.24, 0.218, 0.172], [1.38, 0.208, 0.146], [1.46, 0.134, 0.106], [1.5, 0.088, 0.08]], moss, 26);
  torso(b, [[1.0, 0.207, 0.177], [1.14, 0.211, 0.18], [1.28, 0.227, 0.182], [1.37, 0.222, 0.166]], plates, 28);
  cords(b, [[1.02, 0.208, 0.178], [1.15, 0.212, 0.181], [1.27, 0.227, 0.182]], [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95], cloth(0xc8b88a), 0.018, 2.5);
  band(b, 1.36, 0.226, 0.17, 0.032, brass, 2.5);
  sleeves(b, moss, { to: 1.5, wide: 1.12, cuff: fur(0x6e5c44) });
  shoulders(b, plates, 0.32, 0.27, 0.1, [1, -1], { cord: cloth(0xc8b88a), edge: brass, n: 4 });
  elbows(b, steel, 0.054);
  ties(b, 'arm', [[1.55, 0.066], [1.7, 0.062], [1.9, 0.056]], steel, 0.07);
  hands(b, hide, 1.16);
  skirt(b, moss, 0.56, 0.09, { trim: fur(0x6e5c44), wide: 1.14, split: 0.04 });
  for (const turn of [0.1, 0.35, 0.65, 0.9]) {
    const o = V(Math.sin(turn * TAU), 0, Math.cos(turn * TAU));
    plate(b, V(o.x * 0.21, 0.96, o.z * 0.182), o, 0.2, 0.28, 0.07, plates, mix(Bone.hips, o.x > 0 ? Bone.thighL : Bone.thighR, 0.4), 0.1, { cord: cloth(0xc8b88a), edge: brass, n: 4 });
  }
  legs(b, cloth(0x4c4636), hide, { boot: true, wide: 1.2 });
  knees(b, steel, hide, 1.2);
  shins(b, plates, { cord: cloth(0xc8b88a), edge: brass, n: 3 }, hide, 1.16);
  belt(b, hide, 1.0, 0.1, 1.18);
  buckle(b, 1.0, 0.196, 0.05, brass, hide);
  // Keys of the fort. The doors are gone, he kept the keys.
  b.bind(Bone.hips, Bone.thighR);
  b.tube(Array.from({ length: 11 }, (_, i) => ({ c: V(-0.17 + Math.sin((i / 10) * TAU) * 0.045, 0.91 + Math.cos((i / 10) * TAU) * 0.045, 0.19), rx: 0.006, rz: 0.006 })), steel, { sides: 5, side: V(0, 0, 1) });
  for (let i = 0; i < 4; i++) b.box(V(-0.215 + i * 0.03, 0.82 - (i % 2) * 0.02, 0.2), V(0.006, 0.05, 0.006), i % 2 ? brass : steel);
  const thin = 1 / 1.2;
  b.place(new THREE.Matrix4().makeScale(thin, 1, 1));
  face(b, skin, { head: [1.06, 1, 1.02], eye: 0.9, slant: 0.06, brows: 1.6, neck: 1.35, broad: 1.15, nose: 1.2, beard: 0x3a2a1e, moustache: 0x3a2a1e, age: 0.6, stern: 1, scars: [[[-0.05, 0.13], [-0.045, 0.05]]] });
  pointedHelmet(b, steel, brass, 0.03);
  neckGuard(b, plates, 0.17, 0.04);
  b.bind(Bone.head);
  // Horns of a ram, folded back along the helmet.
  for (const s of [1, -1]) b.tube([[0.09, 1.755, 0.02, 0.028], [0.15, 1.79, -0.02, 0.026], [0.185, 1.765, -0.08, 0.021], [0.18, 1.7, -0.11, 0.016], [0.165, 1.655, -0.08, 0.009], [0.17, 1.65, -0.04, 0.002]].map(([x, y, z, r]) => ({ c: V(x! * s, y!, z!), rx: r!, rz: r! })), { color: 0xd8caa4, mat: Mat.steel, gloss: 0.3 }, { sides: 8 });
  b.place(null);
  // The door.
  b.bind(Bone.handL);
  const w = REST.wrist;
  b.place(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)).setPosition(w.x + 0.12, w.y - 0.02, w.z).multiply(new THREE.Matrix4().makeRotationZ(DOOR)));
  const oak: Paint = { color: 0x7a5230, mat: Mat.wood, gloss: 0.2 };
  for (let i = 0; i < 5; i++) b.box(V((i - 2) * 0.128, 0.02 * Math.cos(i * 2.2), 0), V(0.061, 0.62 - 0.02 * Math.abs(i - 2), 0.024), { ...oak, color: i % 2 ? 0x6a4628 : 0x84592f });
  for (const y of [-0.42, 0, 0.42]) {
    b.box(V(0, y, -0.03), V(0.335, 0.034, 0.012), steel);
    for (let i = 0; i < 6; i++) b.blob(V(-0.28 + i * 0.112, y, -0.048), V(0.017, 0.017, 0.012), iron(0xc4ccd6, 0.9), 5);
  }
  for (const s of [1, -1]) b.box(V(s * 0.325, 0, -0.022), V(0.016, 0.6, 0.02), steel);
  // The ring somebody used to knock with, in the mouth of a beast.
  b.blob(V(0, 0.2, -0.05), V(0.075, 0.08, 0.05), brass, 9, (n) => 1 + 0.12 * Math.sin(n.x * 6) * Math.cos(n.y * 5));
  b.tube(Array.from({ length: 13 }, (_, i) => ({ c: V(Math.sin((i / 12) * TAU) * 0.075, 0.1 + Math.cos((i / 12) * TAU) * 0.075, -0.075), rx: 0.011, rz: 0.011 })), brass, { sides: 6, side: V(0, 0, 1) });
  for (const [x, y] of [[-0.2, -0.24], [0.17, 0.3], [0.22, -0.18]] as const) b.tube([{ c: V(x, y, -0.02), rx: 0.007, rz: 0.007 }, { c: V(x + 0.03, y + 0.05, -0.3), rx: 0.006, rz: 0.006 }], wood, { sides: 4, capEnd: true });
  b.place(null);
  blade(b, { length: 0.62, width: 0.085, curve: 0.05, grip: 0.16, guard: 0.045, wrap: 0x3a281a, metal: 0xccd4de, flare: 0.55 });
  const body = quiet(b, [
    tail(Bone.hips, V(0.1, 0.98, -0.2), V(0.2, -1, -0.4), 0.5, 0.08, 0x55663a, 0.5), tail(Bone.head, V(0, 1.86, -0.02), V(0, 0.2, -1), 0.36, 0.05, 0x3a2a1e, 0.8, Mat.hair),
  ], 'shield', 'keep', 1.13, 1.2);
  return { ...body, manner: { ...body.manner, ready: 'shield', cover: 'shield' } };
}

/** Bayan, who carries the standard: a wolf over his head, nine horse tails and a banner on his lance. */
function buildBayan(): Body {
  const b = new MeshBuilder();
  const skin = skinOf(0xb9855a);
  const blue = cloth(0x2f4fa0, 1);
  const wolf = fur(0x8c8a88);
  const dark = fur(0x4e4a4a);
  const gold = iron(0xe0b24a, 0.9);
  const scales = lames(0x4a566c, 0.65, 1);
  torso(b, [[0.96, 0.172, 0.142], [1.08, 0.168, 0.138], [1.25, 0.192, 0.15], [1.38, 0.182, 0.132], [1.45, 0.116, 0.094], [1.5, 0.078, 0.072]], blue, 26);
  torso(b, [[1.0, 0.181, 0.15], [1.12, 0.183, 0.152], [1.25, 0.201, 0.16], [1.36, 0.198, 0.15]], scales, 28);
  cords(b, [[1.02, 0.182, 0.151], [1.13, 0.184, 0.153], [1.25, 0.202, 0.161], [1.35, 0.199, 0.151]], [0.05, 0.14, 0.23, 0.32, 0.41, 0.5, 0.59, 0.68, 0.77, 0.86, 0.95], gold, 0.012, 2.5);
  // A round mirror over the heart. It has turned one arrow.
  b.blob(V(0, 1.24, 0.158), V(0.066, 0.066, 0.016), gold, 14);
  b.blob(V(0, 1.24, 0.17), V(0.044, 0.044, 0.01), iron(0xeef2f6, 1), 12);
  sleeves(b, blue, { to: 1.62, wide: 1, cuff: wolf });
  shoulders(b, scales, 0.27, 0.25, 0.09, [1, -1], { cord: blue, edge: gold, n: 4 });
  hands(b, leather(0x4a3020), 1.05);
  skirt(b, blue, 0.36, 0.11, { split: 0.07, trim: gold, wide: 1.04 });
  legs(b, cloth(0x6a5a44), leather(0x3a2418), { boot: true, wide: 1.06 });
  knees(b, gold, leather(0x3a2418), 1.08);
  thighs(b, scales, { cord: blue, edge: gold, n: 4 }, 0.16);
  belt(b, leather(0x3a2418), 1.0, 0.08, 1.06);
  buckle(b, 1.0, 0.176, 0.046, gold, blue);
  pouch(b, 0.62, 0.05, leather(0x4a3020), blue, gold, 0.92);
  throat(b, scales, gold);
  face(b, skin, { head: [0.99, 1.02, 1], eye: 1, slant: 0.12, brows: 1.3, neck: 1.1, nose: 1.15, moustache: 0x14100e, beard: 0x14100e, broad: 1.06, age: 0.35, stern: 0.9, paint: { color: 0x2f4fa0, how: 'chin' } });
  // The wolf: its face over his brow, its forelegs knotted on his chest.
  b.bind(Bone.head);
  b.tube([ring(1.6, 0.112, 0.116, -0.03), ring(1.68, 0.116, 0.126, -0.018), ring(1.76, 0.11, 0.122, -0.006), ring(1.82, 0.078, 0.092, 0.002), ring(1.85, 0.02, 0.026, 0)], wolf, { sides: 26, arc: [0.38, 1.12], shape: (t, a) => 1 + 0.05 * Math.sin(t * TAU * 11 + a * 6) });
  b.tube([{ c: V(0, 1.79, 0.02), rx: 0.086, rz: 0.062 }, { c: V(0, 1.795, 0.1), rx: 0.074, rz: 0.05 }, { c: V(0, 1.775, 0.17), rx: 0.042, rz: 0.032 }, { c: V(0, 1.765, 0.225), rx: 0.026, rz: 0.02 }], wolf, { sides: 12, capEnd: true });
  b.blob(V(0, 1.775, 0.232), V(0.015, 0.011, 0.011), { color: 0x0c0a0a, mat: Mat.skin, gloss: 0.8 }, 6);
  for (const s of [1, -1]) {
    b.tube([{ c: V(0.062 * s, 1.82, 0.02), rx: 0.03, rz: 0.014 }, { c: V(0.08 * s, 1.88, 0.0), rx: 0.022, rz: 0.01 }, { c: V(0.09 * s, 1.935, -0.012), rx: 0.002, rz: 0.002 }], dark, { sides: 7 });
    b.blob(V(0.04 * s, 1.812, 0.128), V(0.012, 0.009, 0.009), { color: 0xffc040, mat: Mat.steel, gloss: 1 }, 5);
    b.tube([{ c: V(0.02 * s, 1.757, 0.2), rx: 0.006, rz: 0.006 }, { c: V(0.021 * s, 1.722, 0.198), rx: 0.001, rz: 0.001 }], { color: 0xf4ecd8, mat: Mat.steel, gloss: 0.5 }, { sides: 5 });
    b.bind(Bone.chest);
    b.tube([{ c: V(0.16 * s, 1.47, 0.03), rx: 0.05, rz: 0.03 }, { c: V(0.12 * s, 1.4, 0.15), rx: 0.04, rz: 0.024 }, { c: V(0.05 * s, 1.33, 0.186), rx: 0.03, rz: 0.02 }, { c: V(0.03 * s, 1.2 + 0.03 * s, 0.196), rx: 0.024, rz: 0.018 }], wolf, { sides: 8, capEnd: true });
    b.bind(Bone.head);
  }
  cloak(b, wolf, dark, 0.62, { wide: 1.1, ragged: 0.35 });
  spear(b, 1.12, 1.62, 0x2f4fa0, 0.42);
  b.bind(Bone.weapon);
  b.tube([{ c: V(0, 1.4, 0), rx: 0.05, rz: 0.05 }, { c: V(0, 1.43, 0), rx: 0.075, rz: 0.075 }, { c: V(0, 1.46, 0), rx: 0.05, rz: 0.05 }], gold, { sides: 14, capStart: true, capEnd: true });
  const body = quiet(b, [
    // The banner and the horse tails under the blade.
    tail(Bone.weapon, V(0, 1.3, -0.03), V(0, -0.2, -1), 0.95, 0.34, 0x2f4fa0, 0.95), tail(Bone.weapon, V(0, 0.98, -0.03), V(0, -0.3, -1), 0.72, 0.2, 0xe0b24a, 0.95),
    ...[0, 1, 2, 3, 4].map((i) => tail(Bone.weapon, V(Math.sin(i * 1.26) * 0.06, 1.42, Math.cos(i * 1.26) * 0.06), V(Math.sin(i * 1.26) * 0.6, -1, Math.cos(i * 1.26) * 0.6), 0.44, 0.05, i % 2 ? 0x1a1614 : 0xd8d0c0, 0.7, Mat.hair)),
    tail(Bone.hips, V(-0.1, 0.98, 0.17), V(-0.1, -1, 0.3), 0.46, 0.08, 0xe0b24a, 0.6),
  ], 'spear', 'keep', 1.12, 1.06);
  return { ...body, manner: { ...body.manner, ready: 'spearReady', cover: 'spearCover' } };
}

export type Captain = 'sorgan' | 'dorben' | 'ironFace' | 'juntei' | 'kharga' | 'yesui' | 'qadan' | 'bayan';
export const CAPTAINS: Record<Captain, { name: string; build: () => Body }> = {
  sorgan: { name: 'Sorgan', build: buildSorgan },
  dorben: { name: 'Dorben', build: buildDorben },
  ironFace: { name: 'The iron face', build: buildIronFace },
  juntei: { name: 'Juntei', build: buildJuntei },
  kharga: { name: 'Kharga', build: buildKharga },
  yesui: { name: 'Yesui', build: buildYesui },
  qadan: { name: 'Qadan', build: buildQadan },
  bayan: { name: 'Bayan', build: buildBayan },
};
