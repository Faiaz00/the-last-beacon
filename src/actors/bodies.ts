import * as THREE from 'three';
import type { Arms } from '../content/weapons';
import { smooth, TAU } from '../core/math';
import { Mat } from '../materials/table';
import type { Manner } from './animator';
import { MeshBuilder, type Paint, type Ring, type Skin } from './builder';
import type { RibbonDef } from './ribbons';
import { band, bottle, cords, elbows, knees, knot, pouch, shins, studs, thighs, throat, ties, buckle, necklace } from './pieces';
import { BRACE, beltFrame, Bone, Extra, REST } from './skeleton';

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

const wave = (k: number): number => Math.sin(k);
const near = (d: number, w: number): number => Math.exp(-((d / w) ** 2));
/** Brightness of cloth by the height of its fold: a little light on the ridge, a lot of dark in the valley. */
export const fallen = (fold: number, deep = 1): number => (fold > 0 ? 1 + 0.22 * deep * fold : 1 / (1 - 2.8 * deep * fold));
/** Rows between the rows, so that cloth has room to fold. */
function finer(rows: readonly (readonly number[])[], n: number): number[][] {
  const [a, z] = [rows[0]![0]!, rows.at(-1)![0]!];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = a + ((z - a) * i) / n;
    const j = Math.max(1, rows.findIndex((r) => r[0]! >= t - 1e-9));
    const [p, q] = [rows[j - 1]!, rows[j]!];
    const k = (t - p[0]!) / (q[0]! - p[0]!);
    return [t, ...p.slice(1).map((v, c) => v + ((q[c + 1] ?? v) - v) * k)];
  });
}
/** Cloth on the trunk: gathered over the belt, pulled from the armpits, smooth on the chest. Height of the fold, -1 to 1, and how deep it is. */
const gather = (u: number, y: number): [number, number] => {
  const belt = near(y - 1.06, 0.085);
  const pull = 0.55 * near(y - 1.27, 0.12) * Math.abs(Math.cos(u * TAU)) ** 2;
  const fold = belt * wave(u * TAU * 9 + 2.4 * wave(u * TAU * 2 + 1)) + pull * wave(u * TAU * 6 + y * 62);
  return [fold, 0.021 * fold + 0.03 * near(y - 1.095, 0.04) * near(y - 1.2, 0.3)];
};
/** Cloth on an arm or a leg: long folds, and creases that pile up in the bend. */
const crease = (u: number, t: number): [number, number] => {
  const bend = near(t - 1, 0.2);
  const fold = 0.55 * (1 - bend) * wave(u * TAU * 4 + t * 4) + bend * wave(t * 44 + 1.8 * wave(u * TAU));
  return [fold, 0.05 * fold];
};

export function torso(b: MeshBuilder, rows: [y: number, rx: number, rz: number, z?: number][], paint: Paint, sides = 26, square = 2.5, shape?: (turn: number, t: number) => number): void {
  const [low, high] = [rows[0]![0], rows.at(-1)![0]];
  // Fewer sides means that armour covers it.
  const soft = paint.mat === Mat.cloth && !shape && high - low > 0.3 && sides > 22;
  const own = soft ? finer(rows.map((r) => [r[0], r[1], r[2], r[3] ?? 0]), 15) as typeof rows : rows;
  const yAt = (t: number): number => low + (high - low) * t;
  b.tube(own.map(([y, rx, rz, z]) => ({ c: V(0, y, z ?? 0), rx, rz, square, skin: trunk(y), dir: V(0, 1, 0) })), paint, {
    sides: soft ? 40 : sides, capEnd: true,
    ...(shape ? { shape } : soft ? { shape: (u: number, t: number) => 1 + gather(u, yAt(t))[1], tint: (u: number, t: number) => fallen(gather(u, yAt(t))[0]) } : {}),
  });
}

/** What makes one face differ from the next. */
export interface Features {
  beard?: number;
  /** Colour of a few days without a razor. */
  stubble?: number;
  moustache?: number;
  brow?: number;
  soft?: boolean;
  lips?: number;
  /** 0 young to 1 old: hollows, bags and lines. */
  age?: number;
  /** Width of the jaw and cheekbones, 1 is Toma. */
  broad?: number;
  /** Size of the nose, and how far it was once pushed to a side. */
  nose?: number;
  bent?: number;
  /** Something covers him from the nose down, so none of that is built. */
  masked?: boolean;
  /** Proportions of the head: wide, tall, deep. 1 is Toma. */
  head?: readonly [number, number, number];
  /** Size of the eyes, how far their outer corners rise, and how thick the brows are. */
  eye?: number;
  slant?: number;
  brows?: number;
  /** How far the lips stand out. */
  full?: number;
  /** How thick the neck is. */
  neck?: number;
  /** How low the brows sit toward the nose, 0 calm to 1 furious. */
  stern?: number;
  iris?: number;
  /** Cuts that healed, as points on the face: x, y. */
  scars?: readonly (readonly [number, number])[][];
  /** Colour of a stripe painted across the eyes or down the cheeks. */
  paint?: { color: number; how: 'band' | 'claws' | 'chin' };
}

const shade = (hex: number, by: number): number => {
  const c = (n: number): number => Math.max(0, Math.min(255, Math.round(((hex >> n) & 255) * by)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

export function face(b: MeshBuilder, skin: Paint, o: Features = {}): void {
  b.bind(Bone.head);
  const { age = 0.35, broad = 1, nose = 1, bent = 0, stern = 0.4, eye = 1, slant = 0, brows = 1, full = 1, neck = o.soft ? 0.84 : 1 } = o;
  // The chin moves, the crown stays under the hat.
  const [wideness, tallness, depth] = o.head ?? [1, 1, 1];
  const before = b.placed;
  const head = before.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.72, 0)).multiply(new THREE.Matrix4().makeScale(wideness, tallness, depth)).multiply(new THREE.Matrix4().makeTranslation(0, -1.72, 0));
  b.place(head);
  const c = V(0, 1.655, 0.012);
  const R = V(0.079, 0.114, 0.094);
  const bump = (v: number, at: number, k: number): number => Math.exp(-((v - at) ** 2) * k);
  // Skull narrows into the jaw. Brow ridge, eye hollows, cheekbones, the corner of the jaw and a chin.
  const lump = (n: THREE.Vector3): number => {
    const ax = Math.abs(n.x);
    const f = n.z > 0 ? Math.min(1, n.z * 2.2) : 0;
    const jaw = n.y < -0.1 ? 1 - ((o.soft ? 0.31 : 0.24) - (broad - 1) * 0.5) * Math.min(1, (-n.y - 0.1) / 0.8) * (0.6 + 0.4 * ax) : 1;
    const front = n.z > 0.55 ? 1 - 0.07 * (n.z - 0.55) : 1;
    const eyes = bump(n.y, 0.12, 110) * bump(ax, 0.38, 28) * 0.075 * f;
    const ridge = bump(n.y, 0.31, 150) * bump(ax, 0.34, 9) * (o.soft ? 0.018 : 0.04) * f;
    const cheek = bump(n.y, -0.1, 60) * bump(ax, 0.6, 30) * (0.045 + 0.03 * age) * broad * f;
    const hollow = bump(n.y, -0.42, 26) * bump(ax, 0.62, 26) * 0.07 * age * f;
    const corner = bump(n.y, -0.55, 40) * bump(ax, 0.72, 30) * (o.soft ? 0 : 0.05) * broad;
    const chin = bump(n.y, -0.86, 60) * bump(ax, 0, 14) * 0.055 * f;
    const temple = bump(n.y, 0.42, 30) * bump(ax, 0.86, 40) * 0.045;
    return jaw * front - eyes + ridge + cheek - hollow + corner + chin - temple;
  };
  // What lies deeper is darker: the eyes under their ridge, the hollow of the cheek, under the jaw.
  const shadow = (n: THREE.Vector3): number => {
    const ax = Math.abs(n.x);
    const f = n.z > 0 ? Math.min(1, n.z * 2.2) : 0;
    const eyes = bump(n.y, 0.17, 70) * bump(ax, 0.38, 14) * 0.5;
    const nosed = bump(n.y, -0.02, 14) * bump(ax, 0.235, 200) * 0.3;
    const hollow = bump(n.y, -0.4, 22) * bump(ax, 0.66, 20) * (o.soft ? 0.1 : 0.2 + 0.4 * age);
    const chin = bump(n.y, -0.645, 260) * bump(ax, 0, 30) * 0.4;
    const temple = bump(n.y, 0.42, 26) * bump(ax, 0.84, 34) * 0.24;
    return Math.max(0.3, 1 - (eyes + nosed + hollow + chin + temple) * f - 0.5 * smooth(-0.8, -0.97, n.y));
  };
  b.blob(c, R, skin, o.masked ? 21 : 28, lump, false, 0, shadow);
  /** A point on the skin in front, x and height given, lifted off it a little. */
  const on = (x: number, y: number, lift = 0): THREE.Vector3 => {
    const n = V(x / R.x, (y - c.y) / R.y, 0);
    for (let i = 0; i < 6; i++) {
      n.z = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, n.x * n.x + n.y * n.y)));
      const l = lump(n.clone().normalize());
      n.x = x / R.x / l;
      n.y = (y - c.y) / R.y / l;
    }
    n.z = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, n.x * n.x + n.y * n.y)));
    return n.normalize().multiply(R).multiplyScalar(lump(n.clone().divide(R).normalize())).add(c).add(V(0, 0, lift));
  };
  /** A point on the skin by angle from the front and height from chin (-1) to crown (1), for hair round the jaw. */
  const round = (a: number, y: number, lift: number): THREE.Vector3 => {
    const k = Math.sqrt(Math.max(0, 1 - y * y));
    const n = V(Math.sin(a) * k, y, Math.cos(a) * k);
    const l = lump(n);
    return n.multiply(R).multiplyScalar(l + lift / 0.09).add(c);
  };
  const line = (points: readonly (readonly [number, number])[], wide: number, paint: Paint, lift = 0.0005): void => {
    b.tube(points.map(([x, y], i) => ({ c: on(x, y, lift), rx: wide * (i === 0 || i === points.length - 1 ? 0.35 : 1), rz: wide * 0.8 * (i === 0 || i === points.length - 1 ? 0.35 : 1) })), paint, { sides: 5, side: V(0.3, 1, 0) });
  };
  const deep: Paint = { ...skin, color: shade(skin.color, 0.55), gloss: 0 };
  const fold: Paint = { ...skin, color: shade(skin.color, 0.7), gloss: 0 };
  const lit: Paint = { ...skin, color: shade(skin.color, 1.12) };

  // The nose: bridge, tip, wings and the dark under them.
  if (!o.masked) {
  const tip = 0.118 + 0.006 * (nose - 1);
  b.tube(
    [
      { c: V(0, 1.69, 0.1), rx: 0.0075 * nose, rz: 0.007 },
      { c: V(bent * 0.006, 1.672, 0.1065), rx: 0.0085 * nose, rz: 0.0095 },
      { c: V(bent * 0.004, 1.65, 0.1135), rx: 0.0095 * nose, rz: 0.012 },
      { c: V(bent * 0.002, 1.636, tip), rx: 0.0125 * nose, rz: 0.0135 },
      { c: V(0, 1.6275, 0.108), rx: 0.01 * nose, rz: 0.008 },
    ],
    skin,
    { sides: 10, capStart: true, capEnd: true },
  );
  for (const s of [1, -1]) {
    b.blob(V(0.0125 * s * nose, 1.634, 0.1065), V(0.0075 * nose, 0.0075, 0.0095), skin, 8);
    b.blob(V(0.0075 * s * nose, 1.6262, 0.1115), V(0.0042 * nose, 0.0024, 0.0046), { ...deep, color: shade(skin.color, 0.3) }, 5);
  }

  }

  const dark: Paint = { color: o.brow ?? 0x16110f, mat: Mat.hair };
  for (const s of [1, -1]) {
    // Brow: thick at the nose, pulled down there when he is angry.
    const low = 0.0065 * stern;
    const thick = (o.soft ? 0.72 : 1.12) * brows;
    b.tube([{ c: on(0.011 * s, 1.689 - low, 0.003), rx: 0.0052 * thick, rz: 0.0052 }, { c: on(0.026 * s, 1.6955 - low * 0.3, 0.0035), rx: 0.0064 * thick, rz: 0.0062 }, { c: on(0.043 * s, 1.6985 + low * 0.2, 0.003), rx: 0.0048 * thick, rz: 0.0056 }, { c: on(0.06 * s, 1.692, 0.001), rx: 0.0014, rz: 0.003 }], dark, { sides: 7, side: V(0, 1, 0) });
    // The eye sits in its hollow: white, iris, pupil and one point of light.
    const e = V(0.032 * s, 1.6735, 0.0905);
    b.place(new THREE.Matrix4().makeTranslation(e.x, e.y, e.z).multiply(new THREE.Matrix4().makeRotationZ(slant * s)).multiply(new THREE.Matrix4().makeScale(1.12 * eye, 1.22 * eye, 1.03)).multiply(new THREE.Matrix4().makeTranslation(-e.x, -e.y, -e.z)).premultiply(head));
    b.blob(e, V(0.0145, 0.0072, 0.0085), { color: 0xd6c8b4, mat: Mat.skin, gloss: 0.35 }, 9);
    b.blob(e.clone().add(V(-0.0012 * s, 0.0002, 0.0062)), V(0.0068, 0.0068, 0.0034), { color: o.iris ?? 0x3a2114, mat: Mat.skin, gloss: 0.6 }, 7);
    b.blob(e.clone().add(V(-0.0012 * s, 0.0002, 0.0086)), V(0.0034, 0.0036, 0.0016), { color: 0x060404, mat: Mat.skin, gloss: 0.9 }, 5);
    b.blob(e.clone().add(V(-0.0012 * s + 0.0016, 0.0024, 0.0098)), V(0.0013, 0.0013, 0.0008), { color: 0xffffff, mat: Mat.steel, gloss: 1 }, 4);
    // Upper lid with its lashes, lower lid, the fold above and the bag below.
    b.tube([{ c: V(0.0165 * s, 1.6725 - low * 0.3, 0.0965), rx: 0.0014, rz: 0.003 }, { c: V(0.025 * s, 1.6795 - low * 0.3, 0.0992), rx: 0.0026, rz: 0.0045 }, { c: V(0.036 * s, 1.681, 0.0978), rx: 0.0028, rz: 0.005 }, { c: V(0.05 * s, 1.6745, 0.0875), rx: 0.0016, rz: 0.004 }], { color: 0x24150f, mat: Mat.skin }, { sides: 6, side: V(0, 1, 0) });
    b.tube([{ c: V(0.019 * s, 1.6685, 0.0962), rx: 0.0012, rz: 0.002 }, { c: V(0.033 * s, 1.6655, 0.0968), rx: 0.002, rz: 0.0035 }, { c: V(0.047 * s, 1.6705, 0.0885), rx: 0.0012, rz: 0.002 }], fold, { sides: 5, side: V(0, 1, 0) });
    b.place(head);
    line([[0.02 * s, 1.6865], [0.034 * s, 1.6885], [0.05 * s, 1.684]], 0.0016, fold);
    if (age > 0.3) line([[0.02 * s, 1.661], [0.033 * s, 1.6565], [0.047 * s, 1.662]], 0.0012 + 0.0012 * age, fold);
    // From the nose to the corner of the mouth, and crow's feet.
    if (!o.masked) line([[0.0175 * s, 1.633], [0.0275 * s, 1.617], [0.031 * s, 1.601]], 0.0012 + 0.0018 * age, age > 0.6 ? deep : fold);
    if (age > 0.5) for (const [y, d] of [[1.676, 0.004], [1.671, -0.001], [1.666, -0.006]] as const) line([[0.054 * s, y], [0.061 * s, y + d * 0.5], [0.066 * s, y + d]], 0.0011, deep);
    // Two short lines between the brows.
    if (stern > 0.3) line([[0.0045 * s, 1.684], [0.006 * s, 1.694], [0.0045 * s, 1.703]], 0.0014, deep, 0.001);
    // Ears with a rim and a hollow.
    b.blob(V(0.0785 * s, 1.657, -0.004), V(0.0085, 0.0275, 0.0165), skin, 10);
    b.tube([{ c: V(0.084 * s, 1.636, 0.004), rx: 0.0028, rz: 0.0028 }, { c: V(0.087 * s, 1.66, 0.011), rx: 0.003, rz: 0.003 }, { c: V(0.0885 * s, 1.68, 0.002), rx: 0.0034, rz: 0.0034 }, { c: V(0.0885 * s, 1.672, -0.015), rx: 0.003, rz: 0.003 }, { c: V(0.086 * s, 1.648, -0.014), rx: 0.002, rz: 0.002 }], lit, { sides: 5 });
    b.blob(V(0.0862 * s, 1.66, -0.002), V(0.0018, 0.0125, 0.007), deep, 6);
  }
  if (age > 0.5) for (const y of [1.716, 1.729]) line([[-0.036, y], [-0.018, y + 0.003], [0, y + 0.0015], [0.018, y + 0.003], [0.036, y]], 0.0012, fold);
  // Mouth: a dark line between two lips, and the dent over the chin.
  if (!o.masked) {
  const lips: Paint = { color: o.lips ?? 0x9c5a45, mat: Mat.skin, gloss: 0.12 };
  const wide = 0.0225 * (0.85 + 0.15 * broad);
  line([[-wide, 1.6005 - 0.002 * stern], [-wide * 0.45, 1.6035], [0, 1.6025], [wide * 0.45, 1.6035], [wide, 1.6005 - 0.002 * stern]], 0.0018 + 0.0004 * full, { color: 0x3c1712, mat: Mat.skin }, 0.0022);
  line([[-wide * 0.86, 1.603], [-wide * 0.35, 1.6085], [0, 1.6072], [wide * 0.35, 1.6085], [wide * 0.86, 1.603]], 0.0028 * full, { ...lips, color: shade(lips.color, 0.86) });
  line([[-wide * 0.78, 1.5985], [-wide * 0.35, 1.5955], [0, 1.595], [wide * 0.35, 1.5955], [wide * 0.78, 1.5985]], (o.soft ? 0.0042 : 0.0036) * full, lips, 0.001);
  line([[-0.012, 1.586], [0, 1.5845], [0.012, 1.586]], 0.0018, fold);
  }

  b.place(before);
  // Neck with its two cords and the apple between them. The jaw throws a shadow on it.
  const nape = (y: number, rx: number, rz: number, z: number, bone: number): Ring => ({ c: V(0, y, z), rx: rx * neck, rz: rz * neck, skin: { bones: [bone] } });
  b.tube([nape(1.44, 0.078 * broad, 0.068, -0.012, Bone.chest), nape(1.475, 0.062 * broad, 0.06, -0.01, Bone.neck), nape(1.515, 0.0535 * broad, 0.055, -0.006, Bone.neck), nape(1.555, 0.052, 0.055, -0.003, Bone.neck), nape(1.595, 0.055, 0.058, 0, Bone.head)], skin, { sides: 18, tint: (u, a) => 1 - (0.2 + 0.35 * Math.max(0, Math.sin(u * TAU))) * smooth(0.45, 0.95, a) });
  if (!o.soft && !o.masked) {
    b.bind(Bone.neck);
    b.blob(V(0, 1.515, 0.055 * neck - 0.01), V(0.009, 0.014, 0.008), skin, 7);
    for (const s of [1, -1]) b.tube([{ c: V(0.016 * s, 1.462, 0.05), rx: 0.006, rz: 0.006 }, { c: V(0.036 * s, 1.52, 0.038), rx: 0.0085, rz: 0.0075 }, { c: V(0.056 * s, 1.585, 0.004), rx: 0.006, rz: 0.006 }], lit, { sides: 6 });
    b.bind(Bone.head);
  }

  b.place(head);
  if (o.stubble !== undefined) {
    // Cut hair standing just off the skin along the jaw, the chin and the lip.
    const hair: Paint = { color: o.stubble, mat: Mat.skin, gloss: 0 };
    b.sheet(24, 8, 0.2, 0.06, (u, v) => {
      const a = (u - 0.5) * 2;
      const k = Math.abs(a);
      return round(a * 1.5, -0.92 + 0.4 * k ** 1.6 + v * (0.22 + 0.26 * k ** 1.7), 0.0013);
    }, hair);
    b.sheet(8, 3, 0.04, 0.01, (u, v) => on((u - 0.5) * 0.043, 1.6115 + v * 0.009 - Math.abs(u - 0.5) * 0.008, 0.0012), hair);
  }
  if (o.beard !== undefined) {
    const hair: Paint = { color: o.beard, mat: Mat.hair };
    const glint: Paint = { color: shade(o.beard, 1.5), mat: Mat.hair };
    b.sheet(24, 7, 0.2, 0.055, (u, v) => {
      const a = (u - 0.5) * 2;
      const k = Math.abs(a);
      // Full on the chin, a strip along the jaw, and narrow where it meets the hair at the ear.
      return round(a * 1.5, -0.93 + 0.52 * k ** 1.8 + v * (0.26 + 0.2 * k ** 1.5) * (1 - 0.35 * k ** 6), 0.004 * (1 - 0.6 * k ** 4));
    }, hair);
    // Locks that hang from the chin, each a little different.
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2;
      const x = a * 0.034;
      const long = 0.088 * (1 - 0.55 * a * a) * (0.9 + 0.2 * Math.abs(Math.sin(i * 4.7)));
      b.tube([{ c: V(x, 1.578, 0.079 - 0.02 * a * a), rx: 0.0105, rz: 0.011 }, { c: V(x * 0.86, 1.578 - long * 0.5, 0.092 - 0.018 * a * a), rx: 0.0085, rz: 0.009 }, { c: V(x * 0.5 + 0.003 * Math.sin(i * 3), 1.578 - long, 0.086 - 0.01 * a * a), rx: 0.0012, rz: 0.0012 }], i % 3 === 1 ? glint : hair, { sides: 6 });
    }
  }
  const lip = o.moustache ?? o.beard;
  if (lip !== undefined) for (const s of [1, -1]) {
    for (const [d, l] of [[0, 1], [0.0035, 0.8]] as const) b.tube([{ c: on(0.003 * s, 1.6165 - d, 0.004), rx: 0.0042, rz: 0.0042 }, { c: on(0.018 * s, 1.6125 - d, 0.0055), rx: 0.0052, rz: 0.0048 }, { c: on(0.033 * s, 1.5985 - d, 0.005), rx: 0.0042, rz: 0.004 }, { c: on(0.041 * s, 1.6 - 0.034 * l, 0.005), rx: 0.001, rz: 0.001 }], { color: d ? shade(lip, 1.35) : lip, mat: Mat.hair }, { sides: 6 });
  }
  for (const scar of o.scars ?? []) {
    line(scar, 0.0026, { color: shade(skin.color, 1.28), mat: Mat.skin, gloss: 0.25 }, 0.0012);
    line(scar.map(([x, y]) => [x + 0.0034, y - 0.001] as const), 0.0013, { color: 0x8f3b2c, mat: Mat.skin }, 0.0008);
  }
  if (o.paint) {
    const ink: Paint = { color: o.paint.color, mat: Mat.skin, gloss: 0 };
    if (o.paint.how === 'band') b.sheet(26, 3, 0.15, 0.02, (u, v) => on((u - 0.5) * 0.138, 1.651 + v * 0.013 + 0.004 * Math.abs(u - 0.5), 0.0012), ink);
    else if (o.paint.how === 'claws') for (const s of [1, -1]) for (let i = 0; i < 3; i++) line([[(0.028 + i * 0.012) * s, 1.655 - i * 0.002], [(0.031 + i * 0.012) * s, 1.63], [(0.029 + i * 0.01) * s, 1.603 + i * 0.006]], 0.0032, ink, 0.0008);
    else line([[0, 1.592], [0, 1.578], [0.0, 1.558]], 0.0055, ink, 0.001);
  }
  b.place(before);
}

/**
 * Lacquered half mask: covers nose, cheeks and chin and leaves the eyes free.
 * The mouth is open and bares its teeth, the cheeks are creased as if it were shouting,
 * and laced plates hang from the chin over the throat.
 */
function halfMask(b: MeshBuilder, worn: number): void {
  const lacquer: Paint = { color: worn >= 3 ? 0x9a160e : 0x82150f, mat: Mat.wood, gloss: 0.6 };
  const dark: Paint = { color: 0x1c0d0e, mat: Mat.skin, gloss: 0.1 };
  const ridge: Paint = { color: 0xa81c10, mat: Mat.wood, gloss: 0.8 };
  const gold: Paint = { color: 0xd2a64c, mat: Mat.steel, gloss: 0.7 };
  const bone: Paint = { color: 0xeee4c8, mat: Mat.snow, gloss: 0.4 };
  const cord: Paint = { color: 0xc92a20, mat: Mat.cloth };
  b.bind(Bone.head);
  // Upper edge: high on the nose, dipping under the eyes, up again before the ears.
  const top = (k: number): number => 1.6505 + 0.014 * Math.exp(-((k / 0.13) ** 2)) + 0.012 * smooth(0.55, 1, Math.abs(k));
  const low = (k: number): number => 1.522 + 0.05 * Math.abs(k) ** 2;
  // Its own form, clear of the skin: wide at the cheekbones, in under them, and a jutting chin.
  const hump = (y: number, at: number, wide: number): number => Math.exp(-(((y - at) / wide) ** 2));
  const shell = (k: number, v: number, lift = 0): THREE.Vector3 => {
    const y = low(k) + (top(k) - low(k)) * v;
    const a = k * 1.32;
    const wide = 0.05 + 0.037 * smooth(1.515, 1.625, y) + lift;
    const deep = 0.103 + 0.012 * hump(y, 1.545, 0.02) + 0.004 * smooth(1.6, 1.64, y) + lift;
    const cheek = 0.007 * hump(Math.abs(k), 0.52, 0.2) * hump(y, 1.632, 0.018);
    return V(Math.sin(a) * (wide + cheek), y, Math.cos(a) ** 0.85 * (deep + cheek) + 0.004);
  };
  // Bright on the cheekbones and the chin, nearly black in the hollows and round the mouth, so it reads from afar.
  const worked = (k: number, v: number): number => {
    const mouth = Math.exp(-((k / 0.42) ** 2) - ((v - 0.45) / 0.26) ** 2);
    const hollow = Math.exp(-(((Math.abs(k) - 0.6) / 0.2) ** 2) - ((v - 0.42) / 0.24) ** 2);
    const cheek = Math.exp(-(((Math.abs(k) - 0.5) / 0.24) ** 2) - ((v - 0.86) / 0.12) ** 2);
    const chin = Math.exp(-((k / 0.3) ** 2) - ((v - 0.1) / 0.12) ** 2);
    return Math.max(0.12, 1 - 0.75 * mouth - 0.7 * hollow + 0.75 * cheek + 0.6 * chin);
  };
  b.sheet(30, 14, 0.2, 0.11, (u, v) => shell((u - 0.5) * 2, v), lacquer, undefined, undefined, (u, v) => worked((u - 0.5) * 2, v));
  // The chin is a cup of its own, closed underneath.
  b.sheet(14, 2, 0.12, 0.04, (u, v) => {
    const k = (u - 0.5) * 1.5;
    return shell(k, 0).lerp(V(Math.sin(k * 1.2) * 0.045, 1.53 + 0.03 * k * k, 0.045), 1 - v);
  }, lacquer);
  const seam = (points: readonly (readonly [number, number])[], wide: number, paint: Paint, lift: number): void => void b.tube(points.map(([k, v], i) => {
    const thin = i === 0 || i === points.length - 1 ? 0.4 : 1;
    return { c: shell(k, v, lift), rx: wide * thin, rz: wide * thin };
  }), paint, { sides: 5, side: V(0.2, 1, 0.1) });
  seam(Array.from({ length: 17 }, (_, i) => [(i / 16 - 0.5) * 2, 1] as const), 0.0044, gold, 0.0015);
  seam(Array.from({ length: 15 }, (_, i) => [(i / 14 - 0.5) * 2, 0] as const), 0.0032, gold, 0.001);
  // A strong nose with flared wings.
  b.tube([{ c: V(0, 1.672, 0.112), rx: 0.009, rz: 0.008 }, { c: V(0, 1.655, 0.1235), rx: 0.0125, rz: 0.0125 }, { c: V(0, 1.6385, 0.1315), rx: 0.0155, rz: 0.0155 }, { c: V(0, 1.625, 0.122), rx: 0.0125, rz: 0.011 }], lacquer, { sides: 11, capStart: true, capEnd: true });
  seam([[0, 1.02], [0, 0.86]], 0.003, ridge, 0.014);
  for (const s of [1, -1]) {
    b.blob(V(0.0165 * s, 1.6345, 0.12), V(0.0095, 0.009, 0.011), lacquer, 8);
    b.blob(V(0.0085 * s, 1.6245, 0.128), V(0.0048, 0.003, 0.005), dark, 5);
    // Creases that run from the nose round the open mouth, each with a shadow under it.
    for (const [i, line] of ([[[0.2, 0.86], [0.36, 0.74], [0.45, 0.5], [0.4, 0.24]], [[0.32, 0.92], [0.5, 0.78], [0.6, 0.5], [0.54, 0.2]], [[0.48, 0.9], [0.66, 0.74], [0.74, 0.46]]] as const).entries()) {
      seam(line.map(([k, v]) => [k * s, v] as const), 0.0056 - i * 0.0006, ridge, 0.003);
      seam(line.map(([k, v]) => [(k + 0.045) * s, v - 0.02] as const), 0.0036, dark, 0.0008);
    }
    // Side hooks with the cord that holds it on.
    b.blob(shell(0.93 * s, 0.6, 0.003), V(0.005, 0.005, 0.005), gold, 6);
    b.tube([{ c: shell(0.93 * s, 0.6, 0.004), rx: 0.0042, rz: 0.0042 }, { c: V(0.092 * s, 1.662, -0.02), rx: 0.0045, rz: 0.0045 }, { c: V(0.079 * s, 1.672, -0.082), rx: 0.0045, rz: 0.0045 }, { c: V(0.018 * s, 1.678, -0.12), rx: 0.0042, rz: 0.0042 }], cord, { sides: 6, side: V(0, 1, 0) });
    b.tube([{ c: shell(0.8 * s, 0.12, 0.003), rx: 0.0038, rz: 0.0038 }, { c: V(0.07 * s, 1.575, -0.01), rx: 0.004, rz: 0.004 }, { c: V(0.052 * s, 1.6, -0.075), rx: 0.004, rz: 0.004 }], cord, { sides: 6, side: V(0, 1, 0) });
    // Whiskers of pale horsehair, swept outward.
    for (let i = 0; i < 5; i++) {
      const from = shell((0.05 + i * 0.032) * s, 0.7 - i * 0.012, 0.003);
      b.tube([{ c: from, rx: 0.0034, rz: 0.0034 }, { c: from.clone().add(V((0.011 + i * 0.002) * s, -0.002 - i * 0.0012, 0.006)), rx: 0.003, rz: 0.003 }, { c: from.clone().add(V((0.026 + i * 0.0035) * s, -0.012 - (i % 3) * 0.004, 0.003)), rx: 0.0006, rz: 0.0006 }], { color: i % 2 ? 0xe6ddca : 0xbdb09a, mat: Mat.hair }, { sides: 4 });
    }
  }
  // The mouth: a dark opening with a raised lip, drawn down at the corners.
  const lip = (a: number): readonly [number, number] => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [c * 0.3, 0.47 + s * 0.125 - 0.075 * Math.abs(c) ** 2.2];
  };
  b.sheet(14, 6, 0.05, 0.025, (u, v) => {
    const k = (u - 0.5) * 2;
    const half = Math.sqrt(Math.max(0, 1 - k * k));
    return shell(k * 0.3, 0.47 - 0.075 * Math.abs(k) ** 2.2 + (v - 0.5) * 2 * half * 0.125, 0.0014);
  }, dark);
  b.tube(Array.from({ length: 19 }, (_, i) => {
    const [k, v] = lip((i / 18) * TAU);
    return { c: shell(k, v, 0.003), rx: 0.0033, rz: 0.0033 };
  }), gold, { sides: 5, side: V(0, 0, 1) });
  for (const row of [1, -1]) for (let i = 0; i < 8; i++) {
    const k = (i - 3.5) / 3.5;
    const fang = i === 1 || i === 6;
    const p = shell(k * 0.24, 0.47 - 0.06 * k * k + row * 0.078 * (1 - 0.3 * k * k), 0.0045);
    const h = (fang ? 0.0105 : 0.0048) * (row < 0 ? 0.85 : 1);
    b.tube([{ c: p.clone().add(V(0, row * 0.003, 0)), rx: 0.0036, rz: 0.003 }, { c: p.clone().add(V(0, -row * h * 0.6, 0.0008)), rx: 0.0026, rz: 0.0024 }, { c: p.clone().add(V(0, -row * h, 0)), rx: fang ? 0.0004 : 0.002, rz: fang ? 0.0004 : 0.0016 }], fang ? gold : bone, { sides: 5, capEnd: true });
  }
  // A tuft on the chin.
  for (let i = 0; i < 5; i++) {
    const k = (i - 2) / 2;
    const from = shell(k * 0.09, 0.06, 0);
    b.tube([{ c: from, rx: 0.0034, rz: 0.0034 }, { c: from.clone().add(V(k * 0.002, -0.013, 0.007)), rx: 0.0034, rz: 0.0034 }, { c: from.clone().add(V(-k * 0.004, -0.028 + 0.006 * k * k, 0.005)), rx: 0.0005, rz: 0.0005 }], { color: i % 2 ? 0xd8ccb4 : 0xa89c88, mat: Mat.hair }, { sides: 4 });
  }
  // Three laced plates over the throat. They follow the head halfway.
  for (let r = 0; r < 3; r++) {
    const y = 1.532 - r * 0.0265;
    const wide = 0.074 + r * 0.0125;
    b.sheet(16, 1, 0.18, 0.031, (u, v) => {
      const a = (u - 0.5) * 2.5;
      const flare = wide + 0.007 * (1 - v);
      return V(Math.sin(a) * flare, y - 0.031 * (1 - v) + 0.014 * (1 - Math.cos(a)), Math.cos(a) * flare * 0.98 + 0.008);
    }, { color: r % 2 ? 0x2a1a1c : 0x3a2022, mat: Mat.armour, gloss: 0.5 }, () => mix(Bone.head, Bone.neck, 0.3 + r * 0.25));
    for (let i = 0; i < 7; i++) {
      const a = ((i + 0.5) / 7 - 0.5) * 2.3;
      b.bind(...(mix(Bone.head, Bone.neck, 0.3 + r * 0.25).bones));
      b.tube([0.002, -0.026].map((d) => ({ c: V(Math.sin(a) * (wide + 0.006), y + d + 0.014 * (1 - Math.cos(a)), Math.cos(a) * (wide + 0.006) * 0.98 + 0.008), rx: 0.0024, rz: 0.0018 })), { color: 0xc92a20, mat: Mat.cloth }, { sides: 5, capEnd: true });
    }
  }
  b.bind(Bone.head);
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

/** Hair that shows under a cap: from ear to ear round the back, in strands, down to `to`. */
export function backHair(b: MeshBuilder, color: number, to = 1.56): void {
  b.bind(Bone.head);
  const comb = (u: number, a: number): number => Math.sin(u * TAU * 34 + 5 * a);
  const rows = 5;
  b.tube(Array.from({ length: rows + 1 }, (_, i) => {
    const a = i / rows;
    return { c: V(0, 1.735 + (to - 1.735) * a, -0.008 - 0.012 * a), rx: 0.091 - 0.012 * a, rz: 0.108 - 0.012 * a, dir: V(0, -1, 0) };
  }), { color, mat: Mat.hair, gloss: 0.2 }, { sides: 30, arc: [-0.03, 0.53], shape: (u, a) => 1 + 0.03 * comb(u, a) + 0.05 * a * Math.sin(u * TAU * 8), tint: (u, a) => (1 + 0.4 * comb(u, a)) * (1 - 0.3 * a) });
}

/** A cloak hung over the shoulders behind, open in front. `ragged` tears its lower edge. */
export function cloak(b: MeshBuilder, paint: Paint, edge: Paint, to: number, o: { wide?: number; ragged?: number; arc?: [number, number] } = {}): void {
  const w = o.wide ?? 1;
  const [t0, t1] = o.arc ?? [-0.02, 0.52];
  const n = 8;
  const hang = (u: number, a: number): number => Math.min(1, a * 1.6) * (0.8 * Math.sin(u * TAU * 11 + 0.6 * Math.sin(u * TAU * 3)) + 0.3 * Math.sin(u * TAU * 23));
  const row = (a: number, more = 0): Ring => {
    const y = 1.495 + (to - 1.495) * a;
    const over = Math.min(1, a * 5);
    return { c: V(0, y, -0.012 - 0.05 * a), rx: (0.085 + 0.165 * over + 0.055 * a) * w + more, rz: (0.085 + 0.1 * over + 0.085 * a) * w + more, dir: V(0, -1, 0), skin: { bones: [Bone.chest, Bone.hips], weights: [1 - 0.55 * a, 0.55 * a] } };
  };
  const tear = (u: number, a: number): number => (o.ragged ? 1 - o.ragged * a ** 5 * (0.5 + 0.5 * Math.sin(u * TAU * 31 + 3 * Math.sin(u * 40))) : 1);
  const shape = (u: number, a: number): number => (1 + 0.055 * hang(u, a)) * tear(u, a);
  b.tube(Array.from({ length: n + 1 }, (_, i) => row((i / n) ** 1.3)), paint, { sides: 40, arc: [t0, t1], shape: (u, a) => shape(u, a ** 1.3), tint: (u, a) => fallen(hang(u, a ** 1.3), 0.85), sway: (a) => a * a * 1.3 });
  b.tube([row(0.93, 0.003), row(1, 0.006)], edge, { sides: 40, arc: [t0, t1], shape: (u) => shape(u, 1), tint: (u) => fallen(hang(u, 1), 0.85), sway: () => 1.3 });
  // The collar it hangs from.
  b.bind(Bone.chest);
  b.tube([row(0, 0.004), row(0.035, 0.008)], edge, { sides: 24, arc: [t0, t1] });
}

export function limb(b: MeshBuilder, points: THREE.Vector3[], bones: [number, number], rows: [t: number, rx: number, rz?: number][], paint: Paint, o: { sides?: number; shape?: (turn: number, t: number) => number; loose?: (t: number) => number; tint?: (turn: number, t: number) => number; start?: boolean } = {}): void {
  // t runs 0 to 1 on the first bone and 1 to 2 on the second.
  const p = (t: number): THREE.Vector3 => (t <= 1 ? points[0]!.clone().lerp(points[1]!, t) : points[1]!.clone().lerp(points[2]!, t - 1));
  const [first, last] = [rows[0]![0], rows.at(-1)![0]];
  const soft = paint.mat === Mat.cloth && !o.shape && last - first > 0.7;
  const own = soft ? finer(rows.map(([t, rx, rz]) => [t, rx, rz ?? rx]), Math.round((last - first) * 9)) as [number, number, number][] : rows;
  const tAt = (a: number): number => first + (last - first) * a;
  const rings: Ring[] = own.map(([t, rx, rz]) => ({ c: p(t), rx, rz: rz ?? rx, skin: mix(bones[0], bones[1], THREE.MathUtils.smoothstep(t, 0.78, 1.22)) }));
  const shape = o.shape ?? (soft ? (u: number, a: number) => 1 + crease(u, tAt(a))[1] : undefined);
  const tint = o.tint ?? (soft ? (u: number, a: number) => fallen(crease(u, tAt(a))[0]) : undefined);
  b.tube(rings, paint, { sides: o.sides ?? 14, side: V(1, 0, 0), ...(shape ? { shape } : {}), ...(o.loose ? { sway: o.loose } : {}), ...(tint ? { tint } : {}), ...(o.start ? { capStart: true } : {}) });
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
export interface Lace {
  /** Upright cords that hold the rows together. */
  cord?: Paint;
  /** Metal along the lower edge and the top. */
  edge?: Paint;
  n?: number;
}
export function plate(b: MeshBuilder, top: THREE.Vector3, out: THREE.Vector3, w: number, h: number, flare: number, paint: Paint, skin: Skin, bow = 0.12, lace?: Lace): void {
  const side = V(0, 1, 0).cross(out).normalize();
  const on = (k: number, v: number, lift: number): THREE.Vector3 => {
    const x = (k - 0.5) * w * (1 + 0.12 * (1 - v));
    return top.clone().add(V(0, -(1 - v) * h, 0)).addScaledVector(side, x).addScaledVector(out, flare * (1 - v) + bow * w * (1 - (2 * k - 1) ** 2) + lift);
  };
  for (const face of [1, -1]) {
    b.sheet(6, 6, w, h, (u, v) => on(face > 0 ? u : 1 - u, v, face > 0 ? 0.007 : 0), face > 0 ? paint : { ...paint, color: 0x1c1816, variant: 0, gloss: 0.1 }, () => skin);
  }
  if (lace?.cord) {
    const n = lace.n ?? 4;
    const wide = Math.min(0.022 / w, 0.45 / n);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n - wide / 2;
      b.sheet(1, 3, wide * w, h * 0.9, (u, v) => on(k + u * wide, 0.05 + v * 0.9, 0.013), lace.cord, () => skin);
    }
  }
  if (lace?.edge) {
    const tall = 0.026 / h;
    for (const v0 of [-0.01, 1 - tall * 0.8]) b.sheet(6, 1, w, 0.026, (u, v) => on(u, v0 + v * tall, 0.017), lace.edge, () => skin);
  }
}

/** The two daggers, one on each hip. */
function twoDaggers(b: MeshBuilder): void {
  const lacquer: Paint = { color: 0x3a1c1c, mat: Mat.armour, gloss: 0.7 };
  const brass: Paint = { color: 0xb08a3c, mat: Mat.steel, gloss: 0.7 };
  for (const s of [1, -1]) {
    blade(b, { length: 0.35, width: 0.036, curve: 0.022, grip: 0.115, guard: 0.021, wrap: 0x6e2a24, metal: 0xe8edf6, bone: s > 0 ? Extra.daggerL : Extra.daggerR });
    // The sheath stays on the belt when the dagger leaves it.
    b.bind(Bone.hips);
    b.place(beltFrame(s > 0 ? Extra.daggerL : Extra.daggerR));
    b.tube([0, 0.25, 0.5, 0.75, 1].map((v) => ({ c: V(0, 0.105 + v * 0.365, -0.022 * v * v), rx: 0.0115 - 0.002 * v, rz: 0.0235 - 0.005 * v })), lacquer, { sides: 9, capStart: true, capEnd: true });
    for (const v of [0.02, 0.5, 0.97]) b.tube([{ c: V(0, 0.1 + v * 0.37, -0.022 * v * v), rx: 0.0135, rz: 0.0255 }, { c: V(0, 0.112 + v * 0.36, -0.022 * v * v), rx: 0.0135, rz: 0.0255 }], brass, { sides: 9 });
    b.place(null);
  }
}

/** Two sticks and their chain. */
export function sticks(b: MeshBuilder): void {
  const brass: Paint = { color: 0xb08a3c, mat: Mat.steel, gloss: 0.7 };
  const wood: Paint = { color: 0x8a5a30, mat: Mat.wood, gloss: 0.35 };
  const stick = (bone: number, from: number, to: number): void => {
    b.bind(bone);
    const at = (v: number): THREE.Vector3 => V(0, from + (to - from) * v, 0);
    b.tube([{ c: at(0), rx: 0.0135, rz: 0.0135 }, { c: at(0.5), rx: 0.0155, rz: 0.0155 }, { c: at(1), rx: 0.0175, rz: 0.0175 }], wood, { sides: 9, capStart: true, capEnd: true });
    for (const v of [0.05, 0.93]) b.tube([{ c: at(v), rx: 0.0185, rz: 0.0185 }, { c: at(v + 0.045), rx: 0.0185, rz: 0.0185 }], brass, { sides: 9 });
  };
  stick(Extra.stickA, 0.3, 0);
  stick(Extra.stickB, 0.1, 0.4);
  // Links, half on each stick so the chain folds between them.
  const iron: Paint = { color: 0xaeb4bd, mat: Mat.steel, gloss: 0.9 };
  for (let i = 0; i < 5; i++) {
    b.bind(i < 2 ? Extra.stickA : Extra.stickB);
    b.blob(V(0, i < 2 ? 0.315 + i * 0.022 : 0.012 + (i - 2) * 0.032, 0), V(i % 2 ? 0.0055 : 0.011, 0.014, i % 2 ? 0.011 : 0.0055), iron, 6);
  }
}

/** Naidan's spear, cut down to a length one man can carry through a wood: long leaf, teal hair, a ring for every tide. */
function tideSpear(b: MeshBuilder): void {
  b.bind(Extra.spear);
  const steel: Paint = { color: 0xe4e9f2, mat: Mat.steel, gloss: 1, variant: 1 };
  const brass: Paint = { color: 0xc49a3c, mat: Mat.steel, gloss: 0.8 };
  b.tube([{ c: V(0, -0.78, 0), rx: 0.013, rz: 0.013 }, { c: V(0, 0, 0), rx: 0.016, rz: 0.016 }, { c: V(0, 1.12, 0), rx: 0.014, rz: 0.014 }], { color: 0x3c2a22, mat: Mat.wood, gloss: 0.5 }, { sides: 8, capStart: true });
  b.tube([{ c: V(0, -0.86, 0), rx: 0.003, rz: 0.003 }, { c: V(0, -0.78, 0), rx: 0.019, rz: 0.019 }, { c: V(0, -0.72, 0), rx: 0.016, rz: 0.016 }], brass, { sides: 8 });
  b.tube([{ c: V(0, 1.08, 0), rx: 0.021, rz: 0.021 }, { c: V(0, 1.16, 0), rx: 0.014, rz: 0.02 }, { c: V(0, 1.2, 0), rx: 0.011, rz: 0.028 }, { c: V(0, 1.28, 0), rx: 0.009, rz: 0.044 }, { c: V(0, 1.42, 0), rx: 0.007, rz: 0.03 }, { c: V(0, 1.56, 0), rx: 0.002, rz: 0.003 }], steel, { sides: 8, capEnd: true });
  // Two wings below the leaf stop whatever runs up the shaft.
  for (const s of [1, -1]) b.tube([{ c: V(0, 1.17, 0.012 * s), rx: 0.008, rz: 0.012 }, { c: V(0, 1.2, 0.06 * s), rx: 0.006, rz: 0.009 }, { c: V(0, 1.25, 0.085 * s), rx: 0.002, rz: 0.003 }], steel, { sides: 6, side: V(1, 0, 0), capEnd: true });
  for (const y of [-0.42, 0.3, 0.52, 0.98]) b.tube([{ c: V(0, y, 0), rx: 0.0195, rz: 0.0195 }, { c: V(0, y + 0.028, 0), rx: 0.0195, rz: 0.0195 }], brass, { sides: 8 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    b.tube([{ c: V(Math.cos(a) * 0.014, 1.08, Math.sin(a) * 0.014), rx: 0.012, rz: 0.012 }, { c: V(Math.cos(a) * 0.05, 0.99, Math.sin(a) * 0.05), rx: 0.013, rz: 0.013 }, { c: V(Math.cos(a) * 0.036, 0.85, Math.sin(a) * 0.036), rx: 0.002, rz: 0.002 }], { color: i % 2 ? 0x1f8a86 : 0x2fb0a4, mat: Mat.hair }, { sides: 5 });
  }
}

/** The headsman's blade: as long as Toma's chest is high, broad toward the point. */
export function greatBlade(b: MeshBuilder, bone: number = Extra.great): void {
  blade(b, { length: 1.32, width: 0.078, curve: 0.13, grip: 0.42, guard: 0.062, wrap: 0x7a1f1a, metal: 0xe9eef7, flare: 0.3, bone });
  b.bind(bone);
  const red: Paint = { color: 0xb0281e, mat: Mat.cloth };
  // Cord bound around the root of the blade, where the second hand can go.
  for (let i = 0; i < 5; i++) b.tube([{ c: V(0, 0.13 + i * 0.03, -0.001), rx: 0.013, rz: 0.045 }, { c: V(0, 0.148 + i * 0.03, -0.001), rx: 0.013, rz: 0.045 }], i % 2 ? red : { color: 0x2a1a18, mat: Mat.cloth }, { sides: 8 });
}

/** Iron, eight-sided, studded, and too heavy for a sensible man. */
export function ironClub(b: MeshBuilder, bone: number = Extra.club, big = 1): void {
  b.bind(bone);
  const dark: Paint = { color: 0x5b6068, mat: Mat.steel, gloss: 0.55 };
  const stud: Paint = { color: 0xaab2bb, mat: Mat.steel, gloss: 0.8 };
  b.tube([{ c: V(0, -0.2, 0), rx: 0.015, rz: 0.018 }, { c: V(0, 0.12, 0), rx: 0.016, rz: 0.02 }, { c: V(0, 0.28, 0), rx: 0.024, rz: 0.03 }, { c: V(0, 0.9, 0), rx: 0.047 * big, rz: 0.058 * big }, { c: V(0, 0.97, 0), rx: 0.038 * big, rz: 0.048 * big }], dark, { sides: 8, capStart: true, capEnd: true });
  b.tube([{ c: V(0, -0.21, 0), rx: 0.024, rz: 0.026 }, { c: V(0, -0.18, 0), rx: 0.024, rz: 0.026 }], { color: 0xb98a38, mat: Mat.steel, gloss: 0.7 }, { sides: 8, capStart: true });
  for (let i = 0; i < 6; i++) b.tube([{ c: V(0, -0.15 + i * 0.045, 0), rx: 0.0195, rz: 0.0235 }, { c: V(0, -0.125 + i * 0.045, 0), rx: 0.0195, rz: 0.0235 }], { color: 0x4a2a20, mat: Mat.cloth }, { sides: 7 });
  for (let r = 0; r < 6; r++) for (let i = 0; i < 5; i++) {
    const a = ((i + (r % 2) * 0.5) / 5) * TAU;
    const y = 0.38 + r * 0.094;
    const k = 0.029 + (y - 0.28) * (0.034 + 0.076 * (big - 1));
    b.blob(V(Math.cos(a) * k, y, Math.sin(a) * k * 1.25), V(0.011, 0.013, 0.014), stud, 4);
  }
}

/** A bow around the bow slot: grip in the middle, string toward him, far ends at `up` and `down`. The string and the arrow have slots of their own. */
export function bowAndArrow(b: MeshBuilder, o: { up: number; down: number; bend: number; wood: number; wrap: number; metal: number; feather: number }): void {
  const limb: Paint = { color: o.wood, mat: Mat.wood, gloss: 0.5 };
  const bind: Paint = { color: o.wrap, mat: Mat.cloth };
  const nock = V(0, 0.02, -BRACE);
  b.bind(Extra.bow);
  for (const [s, len] of [[1, o.up], [-1, o.down]] as const) {
    // Away from him near the grip, back toward him at the ends, and forward again at the very tip.
    const at = (v: number): THREE.Vector3 => V(0, s * len * v, o.bend * Math.sin(Math.PI * Math.min(1, v * 1.15)) - (BRACE - 0.012) * v * v * (v > 0.9 ? 1 - (v - 0.9) * 0.8 : 1));
    b.tube([0, 0.18, 0.36, 0.54, 0.72, 0.88, 1].map((v) => ({ c: at(v), rx: 0.0165 - 0.008 * v, rz: 0.0145 - 0.0075 * v })), limb, { sides: 7, side: V(1, 0, 0), capEnd: true });
    for (const v of [0.22, 0.45, 0.68, 0.9]) b.tube([{ c: at(v), rx: 0.0195 - 0.008 * v, rz: 0.018 - 0.0075 * v }, { c: at(v + 0.035), rx: 0.0195 - 0.008 * v, rz: 0.018 - 0.0075 * v }], bind, { sides: 7, side: V(1, 0, 0) });
    const tip = at(0.965);
    b.tube([{ c: tip, rx: 0.0042, rz: 0.0042, skin: { bones: [Extra.bow] } }, { c: nock, rx: 0.0042, rz: 0.0042, skin: { bones: [Extra.string] } }], { color: 0xf0e8d4, mat: Mat.cloth }, { sides: 4 });
  }
  b.tube([{ c: V(0, -0.075, 0), rx: 0.019, rz: 0.019 }, { c: V(0, 0.075, 0), rx: 0.019, rz: 0.019 }], bind, { sides: 9, capStart: true, capEnd: true });
  b.bind(Extra.arrow);
  arrow(b, V(0, 0, 0), V(0, 0, 1), 0.84, o.feather, o.metal);
}

export function arrow(b: MeshBuilder, tail: THREE.Vector3, to: THREE.Vector3, long: number, feather: number, metal: number): void {
  const on = (v: number): THREE.Vector3 => tail.clone().addScaledVector(to, v);
  b.tube([{ c: on(0), rx: 0.0055, rz: 0.0055 }, { c: on(long - 0.06), rx: 0.0055, rz: 0.0055 }], { color: 0xc49a62, mat: Mat.wood, gloss: 0.3 }, { sides: 5, capStart: true });
  b.tube([{ c: on(0.02), rx: 0.004, rz: 0.018 }, { c: on(0.06), rx: 0.005, rz: 0.027 }, { c: on(0.16), rx: 0.005, rz: 0.012 }], { color: feather, mat: Mat.cloth }, { sides: 5 });
  b.tube([{ c: on(long - 0.07), rx: 0.013, rz: 0.013 }, { c: on(long), rx: 0.001, rz: 0.001 }], { color: metal, mat: Mat.steel, gloss: 0.9 }, { sides: 6, capStart: true });
}

/** The bow from the gold chest, taller than his shoulders, and its quiver on his back. */
function longBow(b: MeshBuilder): void {
  bowAndArrow(b, { up: 0.94, down: 0.6, bend: 0.055, wood: 0x2a1a18, wrap: 0xc03024, metal: 0xe4e9f2, feather: 0xf0e8d8 });
  b.bind(Bone.chest);
  const [q0, q1] = [V(-0.075, 1.09, -0.185), V(-0.17, 1.5, -0.2)];
  const lacquer: Paint = { color: 0x3a1c1c, mat: Mat.armour, gloss: 0.7 };
  b.tube([{ c: q0, rx: 0.04, rz: 0.036 }, { c: q0.clone().lerp(q1, 0.5), rx: 0.046, rz: 0.04 }, { c: q1, rx: 0.056, rz: 0.048 }], lacquer, { sides: 10, capStart: true });
  for (const v of [0.08, 0.93]) b.tube([{ c: q0.clone().lerp(q1, v), rx: 0.05 + 0.01 * v, rz: 0.044 + 0.01 * v }, { c: q0.clone().lerp(q1, v + 0.05), rx: 0.05 + 0.01 * v, rz: 0.044 + 0.01 * v }], { color: 0xb08a3c, mat: Mat.steel, gloss: 0.7 }, { sides: 10 });
  const dir = q1.clone().sub(q0).normalize();
  for (let i = 0; i < 6; i++) {
    // Feathers up, so only the last hand's width shows.
    const p = q1.clone().add(V((i % 3 - 1) * 0.03, 0, (Math.floor(i / 3) - 0.5) * 0.034)).addScaledVector(dir, 0.13 + (i % 4) * 0.018);
    arrow(b, p, dir.clone().negate(), 0.2, i % 2 ? 0xf0e8d8 : 0xc03024, 0xe4e9f2);
  }
}

/**
 * `worn` is how far his armour has come, 0 to 4. It came out of the sea with him in pieces, and every step puts something
 * back: the lost plates, new cords, lacquer and guards, and in the end a tag for each of the men he buried.
 */
export function buildToma(worn = 0, arms: readonly Arms[] = ['sword']): Body {
  const b = new MeshBuilder();
  const indigo: Paint = { color: 0x33478c, mat: Mat.cloth, variant: 0 };
  const crest: Paint = { color: 0x2c3e7e, mat: Mat.cloth, variant: 1 };
  const deep: Paint = { color: 0x1f2a55, mat: Mat.cloth };
  const plateP: Paint = { color: worn >= 3 ? 0x2a2024 : 0x4a4038, mat: Mat.armour, gloss: worn >= 3 ? 0.5 : worn === 2 ? 0.4 : 0.55, variant: 1 };
  const brass: Paint = { color: worn >= 4 ? 0xd8a83c : 0xa8874a, mat: Mat.steel, gloss: 0.5 };
  const cord: Paint = { color: worn >= 2 ? 0xc43222 : 0x7d3a2c, mat: Mat.cloth };
  const lace: Lace = { cord, n: 4, ...(worn >= 3 ? { edge: brass } : {}) };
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
  const chest: [number, number, number][] = [[1.06, 0.171, 0.137], [1.2, 0.193, 0.153], [1.28, 0.207, 0.161], [1.36, 0.202, 0.153]];
  // Old cords, some of them gone. New ones all the way round.
  cords(b, chest, worn >= 2 ? [0.06, 0.13, 0.19, 0.31, 0.37, 0.44, 0.56, 0.63, 0.7, 0.8, 0.87, 0.94] : [0.13, 0.31, 0.44, 0.63, 0.87], cord);
  band(b, 1.045, 0.177, 0.143, 0.03, worn >= 3 ? brass : { color: 0x3a2c24, mat: Mat.wood, gloss: 0.2 });
  if (worn >= 3) band(b, 1.33, 0.212, 0.166, 0.022, brass);
  b.bind(Bone.chest);
  b.tube([{ c: V(0, 1.37, 0), rx: 0.201, rz: 0.151, dir: V(0, 1, 0), square: 2.7 }, { c: V(0, 1.392, 0), rx: 0.194, rz: 0.144, dir: V(0, 1, 0), square: 2.7 }], { color: 0x6b5a34, mat: Mat.steel, gloss: 0.4 }, { sides: 26 });
  for (const s of [1, -1]) {
    // Shoulder straps. The left one is torn, so it ends in the air.
    const end = s > 0 && !worn ? V(0.128, 1.47, 0.02) : V(0.128 * s, 1.38, 0.135);
    b.tube([{ c: V(0.125 * s, 1.37, -0.135), rx: 0.034, rz: 0.012 }, { c: V(0.132 * s, 1.462, -0.05), rx: 0.034, rz: 0.012 }, { c: V(0.13 * s, 1.475, 0.0), rx: 0.034, rz: 0.012 }, { c: end, rx: s > 0 && !worn ? 0.022 : 0.032, rz: 0.01 }], iron, { sides: 7, capEnd: true });
  }

  // Sleeves, forearm armour and hands.
  for (const s of [1, -1]) {
    const pts = [at(REST.shoulder, s), at(REST.elbow, s), at(REST.wrist, s)];
    const bones: [number, number] = s > 0 ? [Bone.armL, Bone.foreL] : [Bone.armR, Bone.foreR];
    limb(b, pts, bones, [[-0.22, 0.042], [-0.14, 0.066], [-0.03, 0.08], [0.12, 0.087], [0.3, 0.092], [0.5, 0.096], [0.65, 0.095], [0.78, 0.092], [0.86, 0.09], [0.94, 0.087], [1.02, 0.084], [1.1, 0.08], [1.2, 0.073], [1.3, 0.065], [1.42, 0.05]], s > 0 ? crest : indigo, { sides: 16, shape: (t, a) => 1 + 0.07 * Math.sin(t * TAU * 4 + a * 7) * a + 0.045 * near(a - 0.72, 0.16) * wave(a * 60 + 1.6 * wave(t * TAU)), tint: (t, a) => fallen(0.7 * Math.sin(t * TAU * 4 + a * 7) * Math.min(1, a * 1.6) + 0.7 * near(a - 0.72, 0.16) * wave(a * 60 + 1.6 * wave(t * TAU))), loose: (t) => 0.35 * t });
    limb(b, pts, bones, [[1.16, 0.049, 0.055], [1.4, 0.05, 0.054], [1.75, 0.042, 0.046], [2.0, 0.037, 0.042]], iron, { sides: 12 });
    // Splints along the forearm, and what ties them on.
    const fore = bones[1];
    const e = at(REST.elbow, s);
    const down = at(REST.wrist, s).sub(e);
    b.bind(fore);
    for (const k of [-1, 0, 1]) {
      const p0 = e.clone().addScaledVector(down, 0.36).add(V(0.034 * s, 0.012, k * 0.027));
      b.tube([{ c: p0, rx: 0.011, rz: 0.012 }, { c: p0.clone().addScaledVector(down, 0.52).add(V(-0.008 * s, 0, 0)), rx: 0.009, rz: 0.01 }], worn >= 3 ? brass : { color: 0x8a8580, mat: Mat.steel, gloss: 0.5 }, { sides: 5, capStart: true, capEnd: true });
    }
    fist(b, s, SKIN);
    b.bind(s > 0 ? Bone.handL : Bone.handR);
    const w = at(REST.wrist, s);
    const d = w.clone().sub(at(REST.elbow, s)).normalize();
    plate(b, w.clone().addScaledVector(d, 0.0).add(V(0.028 * s, 0, 0)), V(s, 0, 0), 0.075, 0.07, 0.012, { ...iron, color: 0x4a4541 }, { bones: [s > 0 ? Bone.handL : Bone.handR] });
  }
  ties(b, 'arm', [[1.38, 0.056], [1.82, 0.047]], cord, 0.07);
  // Only the right shoulder still has its plate, until somebody makes him another.
  for (const s of worn ? [-1, 1] : [-1]) {
    const own: Skin = { bones: [s > 0 ? Bone.armL : Bone.armR, Bone.chest], weights: [0.62, 0.38] };
    // The new one never quite matches, before the lacquer.
    plate(b, V(0.245 * s, 1.5, 0), V(s, 0.12, 0), 0.31, 0.34, 0.075, { ...plateP, color: worn >= 3 ? 0x2e2226 : s > 0 ? 0x5e4a36 : 0x51463c }, own, 0.2, { ...lace, n: 5 });
    b.bind(Bone.chest);
    b.tube([{ c: V(0.14 * s, 1.475, 0), rx: 0.012, rz: 0.012 }, { c: V(0.2 * s, 1.51, 0), rx: 0.012, rz: 0.012 }, { c: V(0.25 * s, 1.5, 0), rx: 0.01, rz: 0.01 }], red, { sides: 6 });
    if (worn >= 2) knot(b, V(0.262 * s, 1.47, 0.09), own, cord, 0.036);
  }
  if (worn >= 3) {
    elbows(b, brass);
    throat(b, plateP, brass);
  }
  if (worn >= 2) thighs(b, plateP, lace);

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
      { sides: 54, side: V(1, 0, 0), shape: pleat, sway: (t) => t * t * 1.1, tint: (u, t) => fallen(Math.sin(u * TAU * 9), 0.35 + 0.5 * t) },
    );
    limb(b, [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)], [thigh, shin], [[1.25, 0.062, 0.068], [1.55, 0.06, 0.07], [1.85, 0.046, 0.052], [1.98, 0.043, 0.05]], iron, { sides: 11 });
    foot(b, s, straw, { color: 0xcfc8b8, mat: Mat.cloth }, false);
  }
  // Sash and armour skirt. The front left plate is gone.
  b.tube([{ c: V(0, 0.955, 0), rx: 0.185, rz: 0.152, dir: V(0, 1, 0) }, { c: V(0, 1.01, 0), rx: 0.183, rz: 0.15, dir: V(0, 1, 0) }, { c: V(0, 1.035, 0), rx: 0.18, rz: 0.147, dir: V(0, 1, 0) }], deep, { sides: 22 });
  const skirt: [number, boolean][] = [[0.0, true], [0.17, false], [0.33, true], [0.5, true], [0.67, true], [0.83, true]];
  for (const [turn, keep] of skirt) {
    if (!keep && !worn) continue;
    const a = turn * TAU;
    const out = V(Math.sin(a), 0, Math.cos(a));
    const side = Math.sin(a) > 0.2 ? Bone.thighL : Math.sin(a) < -0.2 ? Bone.thighR : Bone.hips;
    plate(b, V(out.x * 0.182, 0.985, out.z * 0.152), out, 0.185, 0.3, 0.085, plateP, mix(Bone.hips, side, 0.38), 0.1, lace);
  }
  // What he lives on, at the back where it is not in the way of the blades.
  pouch(b, 0.42, 0.05, { color: 0x6e4b30, mat: Mat.wood, gloss: 0.12 }, { color: 0x52351f, mat: Mat.wood, gloss: 0.2 }, brass, 0.95);
  bottle(b, 0.6, { color: 0xb06a34, mat: Mat.wood, gloss: 0.45 }, red, 0.9);
  knot(b, V(0.0, 1.0, -0.17), { bones: [Bone.hips] }, { ...deep, color: 0x3a4a92 }, 0.055);
  if (worn >= 4) {
    // Thirty-one tags, one for every man.
    b.bind(Bone.hips);
    for (let i = 0; i < 31; i++) {
      const a = ((i + 0.5) / 31) * TAU;
      b.box(V(Math.sin(a) * 0.2, 0.985, Math.cos(a) * 0.17), V(0.0105, 0.024, 0.005), brass, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a));
    }
  }

  // Head: hair, loosened topknot, headband, a few days of beard and a cut on the cheek.
  face(b, SKIN, { eye: 1.08, slant: 0.08, brows: 1.15, age: 0.45, stern: 0.55, masked: true, iris: 0x4a2c18, scars: [[[-0.018, 1.7], [-0.021, 1.69], [-0.022, 1.683]]] });
  halfMask(b, worn);
  b.bind(Bone.head);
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
  if (worn >= 3) {
    // A brow plate on the headband, with rivets.
    b.tube([1.724, 1.757].map((y) => ({ c: V(0, y, -0.002), rx: 0.0985, rz: 0.115, dir: V(0, 1, 0.1) })), { color: 0x6f7884, mat: Mat.steel, gloss: 0.4 }, { sides: 10, arc: [0.15, 0.35] });
    studs(b, [Bone.head], [1, -1].map((s) => V(0.052 * s, 1.74, 0.096)), brass, 0.009);
  }

  blade(b, { length: 0.86, width: 0.04, curve: 0.075, grip: 0.27, guard: 0.042, wrap: 0x2a2f45, metal: 0xe4e9f2 });
  sheath(b, 0.9, 0.078, 0.046, { color: 0x241a1a, mat: Mat.armour, gloss: 0.7 }, 0xb08a3c);

  if (arms.includes('daggers')) twoDaggers(b);
  if (arms.includes('nunchucks')) sticks(b);
  if (arms.includes('bow')) longBow(b);
  if (arms.includes('spear')) tideSpear(b);
  if (arms.includes('great')) greatBlade(b);
  if (arms.includes('club')) ironClub(b);

  const ribbons: RibbonDef[] = [
    { bone: Bone.head, at: V(0.012, 1.705, -0.13), out: V(0.25, -0.1, -1), length: 0.92, width: 0.042, segments: 13, color: 0xc92a20, light: 1.15 },
    { bone: Bone.head, at: V(-0.012, 1.7, -0.13), out: V(-0.5, -0.5, -1), length: 0.74, width: 0.038, taper: 0.7, segments: 11, color: 0xb0211a, light: 1.05 },
    { bone: Bone.head, at: V(0.028, 1.815, -0.15), out: V(0.1, -0.3, -1), length: 0.3, width: 0.03, taper: 0.2, segments: 6, color: 0x1d1713, mat: Mat.hair, light: 0.8 },
    { bone: Bone.head, at: V(0.07, 1.68, 0.05), out: V(0.5, -1, 0.2), length: 0.2, width: 0.008, taper: 0.3, segments: 5, color: 0x1d1713, mat: Mat.hair, light: 0.9 },
    { bone: Bone.head, at: V(-0.066, 1.69, 0.058), out: V(-0.5, -1, 0.2), length: 0.23, width: 0.009, taper: 0.3, segments: 5, color: 0x1d1713, mat: Mat.hair, light: 0.9 },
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
  const red: Paint = { color: 0xa8362a, mat: Mat.cloth };
  const brass: Paint = { color: 0xb08a4a, mat: Mat.steel, gloss: 0.6 };
  cords(b, [[1.08, 0.187, 0.152], [1.18, 0.195, 0.158], [1.3, 0.21, 0.164], [1.35, 0.206, 0.158]], [0.05, 0.12, 0.19, 0.31, 0.38, 0.45, 0.58, 0.68, 0.82, 0.92], red);
  band(b, 1.075, 0.19, 0.156, 0.035, leather);
  necklace(b, 7, { color: 0xe0d6bc, mat: Mat.steel, gloss: 0.3 }, 0.013, 1.36, true);
  buckle(b, 1.018, 0.166, 0.036, brass, { color: 0x3a2418, mat: Mat.wood });
  pouch(b, 0.6, 0.052, leather, { ...leather, color: 0x6e5236 }, brass, 0.93);
  knees(b, { color: 0x8a8f96, mat: Mat.steel, gloss: 0.6 }, leather, 1.12);
  shins(b, lamellar, { cord: red, n: 3 }, leather, 1.06);
  ties(b, 'arm', [[1.7, 0.047], [1.86, 0.045]], red);
  b.bind(Bone.chest);
  b.tube([{ c: V(0, 1.44, -0.01), rx: 0.115, rz: 0.1, dir: V(0, 1, 0) }, { c: V(0, 1.485, -0.012), rx: 0.105, rz: 0.095, dir: V(0, 1, 0) }], trim, { sides: 16, shape: (t) => 1 + 0.05 * Math.sin(t * TAU * 13) });
  // A wolf's pelt over the shoulders, longer behind.
  cloak(b, fur, trim, 1.12, { ragged: 0.12, arc: [-0.06, 0.56] });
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
    plate(b, V(0.225 * s, 1.475, 0), V(s, 0.1, 0), 0.2, 0.19, 0.05, lamellar, { bones: [s > 0 ? Bone.armL : Bone.armR, Bone.chest], weights: [0.65, 0.35] }, 0.2, { cord: red, edge: brass, n: 4 });
    fist(b, s, skin);
    const thigh = s > 0 ? Bone.thighL : Bone.thighR;
    const shin = s > 0 ? Bone.shinL : Bone.shinR;
    const leg = [at(REST.hip, s), at(REST.knee, s), at(REST.ankle, s)];
    limb(b, leg, [thigh, shin], [[0.05, 0.1], [0.5, 0.098], [0.95, 0.082], [1.2, 0.072]], { color: 0x7a6a50, mat: Mat.cloth }, { sides: 13 });
    limb(b, leg, [thigh, shin], [[1.08, 0.09, 0.094], [1.2, 0.082, 0.088], [1.6, 0.066, 0.076], [1.95, 0.052, 0.062]], leather, { sides: 13 });
    limb(b, leg, [thigh, shin], [[1.05, 0.098, 0.102], [1.14, 0.096, 0.1]], fur, { sides: 13 });
    foot(b, s, { color: 0x2c211a, mat: Mat.wood }, leather, true);
  }

  face(b, skin, { head: [0.97, 1.05, 1], eye: 0.94, slant: 0.14, brows: 1.15, beard: 0x1a1310, age: 0.4, stern: 0.8, nose: 1.1, iris: 0x2c1a10, scars: [[[-0.03, 1.712], [-0.036, 1.69], [-0.04, 1.652], [-0.038, 1.63]]] });
  b.bind(Bone.head);
  backHair(b, 0x1a1310, 1.53);
  // Two braids in front of the shoulders, tied with red.
  for (const s of [1, -1]) {
    b.tube(Array.from({ length: 11 }, (_, i) => ({ c: V((0.088 + 0.012 * Math.sin(i * 0.3)) * s, 1.63 - i * 0.022, 0.03 + 0.06 * Math.min(1, i / 5)), rx: 0.0125 + 0.0045 * (i % 2), rz: 0.0125 + 0.0045 * (i % 2), skin: mix(Bone.head, Bone.chest, i / 14) })), { color: 0x1f1712, mat: Mat.hair }, { sides: 7, capEnd: true });
    b.tube([{ c: V(0.09 * s, 1.425, 0.09), rx: 0.017, rz: 0.017, skin: mix(Bone.head, Bone.chest, 0.7) }, { c: V(0.09 * s, 1.4, 0.09), rx: 0.013, rz: 0.013, skin: mix(Bone.head, Bone.chest, 0.7) }], red, { sides: 7, capEnd: true });
  }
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
