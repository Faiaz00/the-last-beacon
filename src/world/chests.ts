import * as THREE from 'three';
import { V } from '../actors/bodies';
import { MeshBuilder, type Paint } from '../actors/builder';
import { RARITIES, type ChestDef, type Rarity } from '../content/chests';
import { Mat } from '../materials/table';
import { surfaceMaterials } from '../materials/surface';
import type { DrawList } from '../render/drawlist';
import type { Solids } from './solids';

/** Half width, half depth and height of the lower part, before the size of its rarity. */
const [W, D, H] = [0.46, 0.27, 0.36];
/** How far the lid swings, and the seconds in which it rattles before it does. */
const OPEN = 1.95;
const RATTLE = 0.32;

/** Boards, bands and what makes each kind known from afar, below the hinge or above it. */
function part(b: MeshBuilder, rarity: Rarity, lid: boolean): void {
  const r = RARITIES[rarity];
  const wood: Paint = { color: r.wood, mat: Mat.wood, gloss: rarity === 'rare' || rarity === 'relic' ? 0.7 : 0.2 };
  const dark: Paint = { color: 0x17120f, mat: Mat.wood };
  const iron: Paint = { color: rarity === 'relic' ? 0xc89a3a : 0x3a3c40, mat: Mat.steel, gloss: 0.6 };
  const glow: Paint = { color: r.band, mat: Mat.cloth, gloss: rarity === 'common' ? 0.3 : 1.5 };
  const bands = rarity === 'common' ? [-0.24, 0.24] : rarity === 'fine' ? [-0.26, 0.26] : [-0.32, 0, 0.32];
  if (!lid) {
    b.box(V(0, 0.03, 0), V(W + 0.02, 0.03, D + 0.02), dark);
    // Walls, so that something can lie inside.
    for (const s of [-1, 1]) {
      b.box(V(0, H / 2 + 0.03, s * (D - 0.025)), V(W, H / 2 - 0.03, 0.025), wood);
      b.box(V(s * (W - 0.025), H / 2 + 0.03, 0), V(0.025, H / 2 - 0.03, D - 0.05), wood);
      b.tube([{ c: V(s * (W + 0.02), H * 0.62, -0.09), rx: 0.016, rz: 0.016 }, { c: V(s * (W + 0.06), H * 0.45, 0), rx: 0.016, rz: 0.016 }, { c: V(s * (W + 0.02), H * 0.62, 0.09), rx: 0.016, rz: 0.016 }], iron, { sides: 6 });
      for (const q of [-1, 1]) b.box(V(s * (W - 0.03), 0.05, q * (D - 0.03)), V(0.05, 0.06, 0.05), iron);
    }
    // What shines in there is only seen once it is open.
    b.box(V(0, H * 0.72, 0), V(W - 0.06, 0.02, D - 0.06), { color: r.band, mat: Mat.cloth, gloss: 1.6 });
    for (let i = 0; i < 9; i++) b.blob(V(-0.32 + (i % 5) * 0.16, H * 0.78, -0.1 + Math.floor(i / 5) * 0.16), V(0.07, 0.035, 0.07), { color: 0xffc04a, mat: Mat.steel, gloss: 1.3 }, 6);
    for (const x of bands) b.box(V(x, H / 2 + 0.02, D + 0.008), V(0.032, H / 2, 0.012), glow);
    b.box(V(0, H - 0.08, D + 0.018), V(0.075, 0.08, 0.016), iron);
    if (r.key) b.box(V(0, H - 0.09, D + 0.036), V(0.016, 0.034, 0.006), { ...glow, gloss: 1.7 });
    return;
  }
  // The lid is built around its hinge, at the back.
  const arch = (a: number, out: number): THREE.Vector3 => V(0, Math.sin(a) * (0.17 + out), D - Math.cos(a) * (D + out));
  const n = 7;
  for (let i = 0; i < n; i++) {
    const [p, q] = [arch((i / n) * Math.PI, 0), arch(((i + 1) / n) * Math.PI, 0)];
    const flat = new THREE.Matrix4().makeRotationX(-Math.atan2(q.y - p.y, q.z - p.z)).setPosition((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    b.place(flat);
    b.box(V(0, 0, 0), V(W, 0.016, p.distanceTo(q) / 2 + 0.006), { ...wood, variant: (i % 3) * 0.3 });
    for (const x of bands) b.box(V(x, 0.02, 0), V(0.032, 0.012, p.distanceTo(q) / 2 + 0.008), glow);
  }
  b.place(null);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const y = 0.02 + i * 0.038;
    b.box(V(s * (W - 0.02), y, D), V(0.02, 0.02, Math.sqrt(Math.max(0.02, 1 - (y / 0.17) ** 2)) * D * 0.97), wood);
  }
  b.box(V(0, 0.015, D), V(W + 0.012, 0.02, D + 0.012), rarity === 'relic' ? { ...iron, gloss: 0.9 } : dark);
  if (rarity === 'rare') for (const x of [-0.16, 0.16]) b.blob(V(x, 0.19, D), V(0.035, 0.03, 0.035), glow, 7);
  if (rarity === 'relic') {
    // A small flame of brass stands on it, the sign of the watch.
    b.tube([[0.17, 0.05], [0.23, 0.075], [0.3, 0.05], [0.4, 0.006]].map(([y, w]) => ({ c: V(0, y!, D), rx: w!, rz: w! * 0.6 })), { color: 0xffb030, mat: Mat.steel, gloss: 1.5 }, { sides: 8, capEnd: true });
    for (const s of [-1, 1]) b.tube([{ c: V(s * 0.04, 0.19, D), rx: 0.03, rz: 0.02 }, { c: V(s * 0.15, 0.25, D), rx: 0.022, rz: 0.016 }, { c: V(s * 0.2, 0.36, D), rx: 0.004, rz: 0.004 }], { color: 0xffb030, mat: Mat.steel, gloss: 1.3 }, { sides: 6 });
  }
}
const cache = new Map<string, THREE.BufferGeometry>();
const shape = (rarity: Rarity, lid: boolean): THREE.BufferGeometry => {
  const key = `${rarity}:${lid}`;
  let g = cache.get(key);
  if (!g) {
    const b = new MeshBuilder();
    part(b, rarity, lid);
    cache.set(key, (g = b.build()));
  }
  return g;
};

export interface Chest {
  readonly def: ChestDef;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Name in the save. */
  readonly key: string;
  open: boolean;
  /** Seconds since the lid was touched, and whether it gave way. */
  since: number;
}

/** Boxes with a hinge. Closed ones breathe a little, as if what is in them wanted out. */
export class Chests {
  readonly all: Chest[] = [];
  private readonly lids: THREE.Mesh[] = [];

  constructor(private readonly list: DrawList) {}

  add(def: ChestDef, y: number, key: string, open: boolean, solids: Solids): void {
    const { scale } = RARITIES[def.rarity];
    const mesh = (lid: boolean): THREE.Mesh => {
      const m = new THREE.Mesh(shape(def.rarity, lid));
      m.frustumCulled = false;
      m.rotation.order = 'YXZ';
      m.scale.setScalar(scale);
      this.list.add({ mesh: m, ...surfaceMaterials({ doubleSided: true }) });
      return m;
    };
    const body = mesh(false);
    body.position.set(def.x, y, def.z);
    body.rotation.y = def.turn;
    body.updateMatrixWorld();
    this.lids.push(mesh(true));
    this.all.push({ def, x: def.x, y, z: def.z, key, open, since: open ? 60 : -1 });
    solids.add({ kind: 'box', x: def.x, z: def.z, turn: def.turn, hx: W * scale, hz: D * scale, y0: y - 0.1, y1: y + 0.5 * scale, thin: true });
    this.step(0, 0);
  }

  near(x: number, y: number, z: number, within = 1.75): Chest | null {
    const those = this.all.filter((c) => !c.open && Math.abs(c.y - y) < 1.1 && Math.hypot(c.x - x, c.z - z) < within);
    return those.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  }

  /** Somebody puts his hands on it. */
  touch(c: Chest, opens: boolean): void {
    c.open = opens;
    c.since = 0;
  }

  step(dt: number, time: number): void {
    this.all.forEach((c, i) => {
      if (c.since >= 0) c.since += dt;
      const lid = this.lids[i]!;
      const { scale } = RARITIES[c.def.rarity];
      const t = c.since;
      const shake = t >= 0 && t < RATTLE ? 0.09 * Math.abs(Math.sin(t * 42)) : 0;
      // It flies up, goes too far and falls back a little.
      const k = c.open ? Math.max(0, t - RATTLE) : 0;
      const swing = c.open && k > 0 ? 1 - Math.exp(-k * 9) * Math.cos(k * 13) : 0;
      const breath = c.open ? 0 : 0.018 * Math.max(0, Math.sin(time * 2.3 + i * 2)) ** 3;
      const [s, n] = [Math.sin(c.def.turn), Math.cos(c.def.turn)];
      lid.position.set(c.x - s * D * scale, c.y + H * scale, c.z - n * D * scale);
      lid.rotation.set(-(OPEN * swing + shake + breath), c.def.turn, 0);
      lid.updateMatrixWorld();
    });
  }
}
/** Seconds after which what is in it comes out. */
export const SPILL = RATTLE + 0.12;
