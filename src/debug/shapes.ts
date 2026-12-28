import * as THREE from 'three';
import { MeshBuilder } from '../actors/builder';
import { letterMaterial, surfaceMaterials } from '../materials/surface';
import { Mat } from '../materials/table';
import { DrawList } from '../render/drawlist';
import type { Pipeline } from '../render/pipeline';

/** Plain shapes for tuning the look. The left figure uses grid letters, the right one surface letters. */
export function buildShapes(pipe: Pipeline): { list: DrawList; update: (t: number) => void } {
  const list = new DrawList();
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const ground = new MeshBuilder();
  ground.sheet(20, 20, 40, 40, (a, b) => V((a - 0.5) * 40, 0, (0.5 - b) * 40), { color: 0x7a6a50, mat: Mat.ground });
  ground.box(V(-3.4, 0.9, -2.2), V(0.7, 0.9, 0.7), { color: 0x8a6a45, mat: Mat.wood }, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, 0)));
  ground.blob(V(3.6, 0.5, -1.6), V(0.9, 0.8, 0.8), { color: 0x8a8a88, mat: Mat.rock }, 7, (n) => 1 + 0.12 * Math.sin(n.x * 5 + n.y * 3), true);
  ground.tube([{ c: V(5, 0, -6), rx: 0.3, rz: 0.3 }, { c: V(5.1, 5, -6), rx: 0.2, rz: 0.2 }], { color: 0x6a5040, mat: Mat.bark });
  list.add({ mesh: new THREE.Mesh(ground.build()), ...surfaceMaterials() });

  const figure = (): THREE.BufferGeometry => {
    const b = new MeshBuilder();
    b.tube(
      [
        { c: V(0, 0.02, 0), rx: 0.42, rz: 0.36 },
        { c: V(0, 0.5, 0), rx: 0.3, rz: 0.25 },
        { c: V(0, 0.95, 0), rx: 0.21, rz: 0.15 },
      ],
      { color: 0x34477e, mat: Mat.cloth, variant: 1 },
      { sides: 28, shape: (t) => 1 + 0.07 * Math.sin(t * Math.PI * 2 * 9) },
    );
    b.tube(
      [
        { c: V(0, 0.95, 0), rx: 0.2, rz: 0.15 },
        { c: V(0, 1.25, 0), rx: 0.25, rz: 0.17 },
        { c: V(0, 1.45, 0), rx: 0.2, rz: 0.13 },
      ],
      { color: 0x6b1f1a, mat: Mat.armour, gloss: 0.6 },
      { sides: 24, capEnd: true },
    );
    b.blob(V(0, 1.62, 0), V(0.1, 0.13, 0.11), { color: 0xc99570, mat: Mat.skin }, 12);
    b.tube([{ c: V(0.3, 0.7, 0.2), rx: 0.02, rz: 0.006 }, { c: V(0.6, 1.7, 0.4), rx: 0.016, rz: 0.005 }], { color: 0xd8dde6, mat: Mat.steel, gloss: 1, variant: 0 }, { sides: 6 });
    return b.build();
  };
  const left = new THREE.Mesh(figure());
  left.position.x = -0.75;
  list.add({ mesh: left, ...surfaceMaterials() });
  const right = new THREE.Mesh(left.geometry);
  right.position.x = 0.75;
  list.add({
    mesh: right,
    ...surfaceMaterials({ actor: 1 }),
    letters: letterMaterial({ actor: 1 }, { lit: pipe.litTexture, ids: pipe.idTexture, ramps: pipe.glyphs.ramps, big: pipe.glyphs.big }),
  });
  return {
    list,
    update: (t) => {
      left.rotation.y = right.rotation.y = t * 0.5;
    },
  };
}
