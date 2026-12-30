import * as THREE from 'three';
import { MeshBuilder, type Paint } from '../actors/builder';
import { V } from '../actors/bodies';
import type { CharmName, ItemName, KeyName } from '../content/items';
import { TAU } from '../core/math';
import { Mat } from '../materials/table';
import { surfaceMaterials } from '../materials/surface';
import type { DrawList } from '../render/drawlist';

export type Thing = ItemName | CharmName | KeyName;

/** What the things look like when they lie on the ground. All of them fit in a hand. */
const keyShape = (color: number, gloss: number) => (b: MeshBuilder): void => {
  const metal: Paint = { color, mat: Mat.steel, gloss };
  b.tube(Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * TAU;
    return { c: V(Math.cos(a) * 0.075, 0.33 + Math.sin(a) * 0.075, 0), rx: 0.02, rz: 0.02, dir: V(-Math.sin(a), Math.cos(a), 0) };
  }), metal, { sides: 7, side: V(0, 0, 1) });
  b.tube([{ c: V(0, 0.26, 0), rx: 0.022, rz: 0.022 }, { c: V(0, -0.02, 0), rx: 0.02, rz: 0.02 }], metal, { sides: 7, capEnd: true });
  for (const [y, w] of [[0.02, 0.05], [0.09, 0.036]] as const) b.box(V(w + 0.01, y, 0), V(w, 0.018, 0.014), metal);
  b.tube([{ c: V(0, 0.42, 0), rx: 0.012, rz: 0.012 }, { c: V(0.03, 0.5, 0), rx: 0.016, rz: 0.016 }, { c: V(0.01, 0.58, 0), rx: 0.006, rz: 0.006 }], { color: 0xb8231d, mat: Mat.cloth }, { sides: 6 });
};
const SHAPES: Partial<Record<Thing, (b: MeshBuilder) => void>> = {
  bronzeKey: keyShape(0xc07a3c, 0.8),
  goldKey: keyShape(0xffc23c, 1.25),
  riceBall: (b) => {
    const rice: Paint = { color: 0xf2ecdc, mat: Mat.snow };
    const leaf: Paint = { color: 0x3a5a34, mat: Mat.cloth };
    b.box(V(0, 0.015, 0), V(0.19, 0.012, 0.12), leaf);
    for (const x of [-0.085, 0.085]) {
      b.blob(V(x, 0.1, 0), V(0.08, 0.085, 0.055), rice, 9, (n) => 1 - 0.28 * Math.max(0, n.y) * Math.abs(n.x) - 0.1 * Math.max(0, n.y));
      b.box(V(x, 0.055, 0), V(0.036, 0.045, 0.058), { color: 0x1d241c, mat: Mat.cloth });
    }
  },
  gourd: (b) => {
    const skin: Paint = { color: 0xc98f3c, mat: Mat.wood, gloss: 0.4 };
    b.tube([[0, 0.05], [0.03, 0.1], [0.09, 0.125], [0.16, 0.095], [0.2, 0.05], [0.24, 0.062], [0.28, 0.07], [0.32, 0.05], [0.36, 0.022], [0.4, 0.02]].map(([y, r]) => ({ c: V(0, y!, 0), rx: r!, rz: r! })), skin, { sides: 12, capStart: true, capEnd: true });
    b.tube([{ c: V(0, 0.192, 0), rx: 0.062, rz: 0.062 }, { c: V(0, 0.215, 0), rx: 0.062, rz: 0.062 }], { color: 0xa9281f, mat: Mat.cloth }, { sides: 12 });
    b.tube([{ c: V(0, 0.4, 0), rx: 0.026, rz: 0.026 }, { c: V(0, 0.44, 0), rx: 0.022, rz: 0.022 }], { color: 0x4a3322, mat: Mat.wood }, { sides: 8, capEnd: true });
  },
  salve: (b) => {
    const clay: Paint = { color: 0x5d7f78, mat: Mat.rock, gloss: 0.5 };
    b.tube([[0, 0.075], [0.03, 0.11], [0.1, 0.12], [0.16, 0.1], [0.19, 0.075]].map(([y, r]) => ({ c: V(0, y!, 0), rx: r!, rz: r! })), clay, { sides: 12, capStart: true });
    b.tube([{ c: V(0, 0.185, 0), rx: 0.095, rz: 0.095 }, { c: V(0, 0.225, 0), rx: 0.085, rz: 0.085 }, { c: V(0, 0.25, 0), rx: 0.03, rz: 0.03 }], { color: 0xe6dcc4, mat: Mat.cloth }, { sides: 12, capEnd: true });
    b.tube([{ c: V(0, 0.18, 0), rx: 0.1, rz: 0.1 }, { c: V(0, 0.2, 0), rx: 0.1, rz: 0.1 }], { color: 0xa9281f, mat: Mat.cloth }, { sides: 12 });
  },
  smoke: (b) => {
    // Paper pasted round a ball of powder, tied crosswise, with a short fuse.
    b.blob(V(0, 0.11, 0), V(0.105, 0.1, 0.105), { color: 0x4a4a52, mat: Mat.cloth }, 11, () => 1);
    const cord: Paint = { color: 0xa9281f, mat: Mat.cloth };
    for (const across of [0, 1]) b.tube(Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return { c: V(across ? 0 : c * 0.108, 0.11 + s * 0.103, across ? c * 0.108 : 0), rx: 0.012, rz: 0.012, dir: V(across ? 0 : -s, c, across ? -s : 0) };
    }), cord, { sides: 5, side: across ? V(1, 0, 0) : V(0, 0, 1) });
    b.tube([{ c: V(0, 0.2, 0), rx: 0.014, rz: 0.014 }, { c: V(0.015, 0.27, 0), rx: 0.012, rz: 0.012 }, { c: V(0.05, 0.31, 0), rx: 0.009, rz: 0.009 }], { color: 0xd8c8a0, mat: Mat.cloth }, { sides: 6, capEnd: true });
  },
  mending: (b) => {
    const cord: Paint = { color: 0xb8231d, mat: Mat.cloth };
    const jade: Paint = { color: 0x7fd0a0, mat: Mat.steel, gloss: 0.8 };
    const ring = Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * TAU;
      return { c: V(Math.cos(a) * 0.095, 0.16 + Math.sin(a) * 0.095, 0), rx: 0.034, rz: 0.028, dir: V(-Math.sin(a), Math.cos(a), 0) };
    });
    b.tube(ring, jade, { sides: 9, side: V(0, 0, 1) });
    b.tube([{ c: V(0, 0.27, 0), rx: 0.012, rz: 0.012 }, { c: V(0.02, 0.36, 0), rx: 0.012, rz: 0.012 }, { c: V(-0.01, 0.44, 0), rx: 0.014, rz: 0.014 }], cord, { sides: 6 });
    for (const x of [-0.02, 0.02]) b.tube([{ c: V(x * 0.4, 0.07, 0), rx: 0.013, rz: 0.013 }, { c: V(x, -0.06, 0), rx: 0.02, rz: 0.02 }], cord, { sides: 6, capEnd: true });
  },
};
const cache = new Map<Thing, THREE.BufferGeometry>();
const shape = (what: Thing): THREE.BufferGeometry => {
  let g = cache.get(what);
  if (!g) {
    const b = new MeshBuilder();
    // What only chests hold never lies on the ground.
    SHAPES[what]?.(b);
    cache.set(what, (g = b.build()));
  }
  return g;
};

export interface Lying {
  what: Thing;
  x: number;
  y: number;
  z: number;
  /** Name in the save. Dropped things have none. */
  key: string | null;
  taken: boolean;
  /** Seconds since it fell, for things enemies leave behind. */
  age: number;
}

const DROPS = 5;

/** Things to pick up. They hang a hand above the ground and turn, so they are seen. */
export class Finds {
  readonly lying: Lying[] = [];
  private readonly meshes: THREE.Mesh[] = [];

  constructor(private readonly list: DrawList) {}

  add(what: Thing, x: number, y: number, z: number, key: string | null): void {
    const mesh = new THREE.Mesh(shape(what));
    mesh.frustumCulled = false;
    this.list.add({ mesh, ...surfaceMaterials({ doubleSided: true }) });
    this.meshes.push(mesh);
    this.lying.push({ what, x, y, z, key, taken: false, age: key ? 9 : 0 });
  }

  /** Something falls from a dead man's belt. The oldest forgotten one goes. */
  drop(what: Thing, x: number, y: number, z: number): void {
    const loose = this.lying.map((l, i) => [l, i] as const).filter(([l]) => !l.key);
    if (loose.length >= DROPS) {
      const [l, i] = loose.sort((a, b) => Number(b[0].taken) - Number(a[0].taken) || b[0].age - a[0].age)[0]!;
      Object.assign(l, { what, x, y, z, taken: false, age: 0 });
      this.meshes[i]!.geometry = shape(what);
    } else this.add(what, x, y, z, null);
  }

  near(x: number, y: number, z: number, within = 1.8): Lying | null {
    let best: Lying | null = null;
    let low = within;
    for (const l of this.lying) {
      const d = l.taken || l.age < 0.7 || Math.abs(l.y - y) > 0.8 ? Infinity : Math.hypot(l.x - x, l.z - z);
      if (d < low) [low, best] = [d, l];
    }
    return best;
  }

  step(dt: number, time: number): void {
    this.lying.forEach((l, i) => {
      const mesh = this.meshes[i]!;
      l.age += dt;
      mesh.userData.hidden = l.taken;
      const up = Math.min(1, l.age / 0.5);
      mesh.position.set(l.x, l.y + 0.42 + 0.07 * Math.sin(time * 2.1 + i * 1.7) + Math.sin(up * Math.PI) * 0.6 * (l.age < 0.5 ? 1 : 0), l.z);
      mesh.rotation.set(0, time * 1.1 + i, 0.12 * Math.sin(time * 1.6 + i));
      mesh.scale.setScalar(1.7 * (0.4 + 0.6 * up));
      mesh.updateMatrixWorld();
    });
  }
}
