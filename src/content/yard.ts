import * as THREE from 'three';
import { lerp, smooth, TAU } from '../core/math';
import { Mat } from '../materials/table';
import type { SceneDef } from '../world/scene';
import type { TreeSpot } from '../world/trees';
import { riverAt, smoothRiver } from '../world/water';
import { bluff } from './details';
import { bannerCloth, bannerPole, block, crate, drumTower, fence, FIELD_GRASS, house, landNoise, MAPLE, PINE, rock, steps, trainingPost, wall } from './kit';

const FLOOR = 2;
const BANNERS = [[-3.9, -15.2, 0x2f4488, 0xe2dccb], [3.9, -15.2, 0x2f4488, 0xe2dccb], [-13.2, 6.4, 0xa9281f, 0xe8dcc0]] as const;

/** An abandoned drill yard: the place to learn to move, and later to fight. */
export function drillYard(): SceneDef {
  const n = landNoise(83);
  const stream = smoothRiver([
    { x: -62, z: 8, y: 1.5, w: 2.6 }, { x: -34, z: 15, y: 1.2, w: 2.4 }, { x: -12, z: 13.5, y: 0.95, w: 2.6 }, { x: 5, z: 16, y: 0.75, w: 2.3 }, { x: 24, z: 14.5, y: 0.5, w: 2.6 }, { x: 60, z: 24, y: -0.2, w: 3 },
  ], 7);
  const yard = (x: number, z: number): number => (1 - smooth(13.5, 17.5, Math.abs(x))) * (1 - smooth(8, 11, z)) * smooth(-37, -32, z);
  const height = (x: number, z: number): number => {
    const r = riverAt(stream, x, z);
    const bank = r.d - r.w;
    const bed = r.y - 0.42 - 0.3 * smooth(0, 1, 1 - r.d / r.w) + n(x, z, 3, 2) * 0.1;
    const wild = r.y + 0.5 + n(x, z, 17, 3) * 1.1 + smooth(5, 70, bank) * (12 + 14 * n(x, z, 44, 3)) + smooth(110, 420, Math.hypot(x, z)) * 170 * Math.max(0, n(x, z, 340, 5) + 0.18);
    const land = lerp(wild, FLOOR + n(x, z, 6, 2) * 0.05, yard(x, z));
    return lerp(bed, land, smooth(-0.5, 0.7, bank)) + bluff(x, z, -26, 18.7, Math.PI, 8, 7) * smooth(0, 1.2, bank);
  };
  return {
    title: 'The drill yard', seed: 21, mood: 'autumn', sun: { height: 34, azimuth: 232 }, clouds: { cover: 0.47, shadow: 0.4 },
    fog: [0.005, 0.004, 1.5, 0.14], wind: { angle: 0.7, strength: 0.95 },
    terrain: {
      height,
      splat: (x, z) => {
        const r = riverAt(stream, x, z);
        const gravel = 1 - smooth(0.2, 1.1, r.d - r.w + n(x, z, 4, 2) * 0.8);
        const trodden = yard(x, z) * smooth(-0.32, 0.12, 0.25 - smooth(9, 13, Math.abs(x)) * 0.4 + n(x, z, 5, 3));
        const trail = (1 - smooth(0.6, 1.4, Math.abs(x + 1.5 + Math.sin(z * 0.35) * 0.8))) * smooth(7, 9, z);
        const path = Math.max(trodden, trail) * (1 - gravel);
        return { grass: (1 - gravel) * (1 - path) * 0.92, path, sand: gravel, tall: (1 - path) * (1 - gravel) * smooth(0.02, 0.24, n(x, z, 12, 3)) * smooth(11, 15, Math.max(Math.abs(x), z)) * 0.7 };
      },
      colors: { earth: 0x6b4a2c, grass: 0x6c6a2c, path: 0x97795a, sand: 0x8c8474, rock: 0x78736b }, wetLine: -9,
    },
    grass: [
      { spacing: 0.3, count: 90, from: 0, to: 20, height: 1.05, width: 0.07, segments: 4, letters: ['|!||l|!|', '|/|\\||/|', "'/|\\'|/i", 'fYVfYvfY'], root: 0x4c4a20, tip: 0xd9c27a, cover: 'tall', shadow: 1, stiffness: 0.8 },
      ...FIELD_GRASS(0x46481c, 0xb8ab4c, 0.32),
    ],
    water: { river: stream, speed: 1.1, obstacles: [{ x: -9.4, z: 13.1, r: 0.5 }, { x: 1.2, z: 16.4, r: 0.6 }, { x: 11, z: 14.8, r: 0.55 }], shallow: 0x5a6a52, deep: 0x16302f, streaks: 300, ripple: 0.7 },
    trees: {
      kinds: { maple: MAPLE([0xc8401c, 0xd9701f, 0xe0a02c, 0xb52a1a]), pine: PINE },
      spots: (_, rng) => {
        const out: TreeSpot[] = [
          { x: -10.5, z: -11.5, kind: 'maple', scale: 1.05 }, { x: -16.5, z: 1, kind: 'maple', scale: 1.1 }, { x: 16.5, z: 4, kind: 'maple', scale: 1.05 }, { x: 7.5, z: 10.4, kind: 'maple', scale: 0.95 },
          { x: -9, z: 18, kind: 'maple', scale: 1.1 }, { x: 11, z: 20, kind: 'pine', scale: 1.05 }, { x: -11, z: -25, kind: 'pine', scale: 1.1 }, { x: 18, z: -14, kind: 'maple', scale: 1.15 }, { x: -18, z: -18, kind: 'pine', scale: 1.15 },
        ];
        for (let i = 0; i < 90 && out.length < 72; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(27, 90);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d - 8];
          const r = riverAt(stream, x, z);
          if (r.d - r.w < 3) continue;
          out.push({ x, z, kind: rng.next() < 0.65 ? 'maple' : 'pine', scale: rng.range(0.85, 1.3), far: true });
        }
        return out;
      },
    },
    leaves: { count: 520, size: 0.105 },
    props: (b, h, rng, solids) => {
      const stone = { color: 0x8a867c, mat: Mat.rock, variant: 0.35 } as const;
      // The upper terrace: up the steps, or straight over its edge.
      block(b, solids, 0, FLOOR - 0.5, -26, 0, 13.5, 2.5, 6, stone, { ledge: true });
      steps(b, solids, 0, FLOOR, -16.4, 0, 2.3, 10, 0.2, 0.36);
      drumTower(b, solids, 7, FLOOR + 2, -26.5);
      house(b, -5.5, FLOOR + 1.8, -28, 0.02, 3.4, 2.1, false, solids);
      // Storehouse with crates leading to its roof.
      house(b, 10, FLOOR - 0.05, -6.5, Math.PI / 2, 3.2, 2.1, true, solids);
      crate(b, solids, 6.3, FLOOR, -6.2, 0.12, 0.55, 1.05);
      crate(b, solids, 6.2, FLOOR, -8.0, -0.2, 0.5, 0.95);
      crate(b, solids, 6.15, FLOOR, -4.6, 0.35, 0.42, 0.75);
      wall(b, solids, -14, -15, -14, -3.5, FLOOR, 1.75);
      wall(b, solids, -14, 0.5, -14, 7.2, FLOOR, 1.75);
      fence(b, -11.5, 8.6, -3.4, 9.0, h, rng, solids);
      fence(b, 0.6, 9.0, 5.2, 8.6, h, rng, solids);
      for (const [x, z] of [[-7.6, -6.2], [-9.4, -4.4], [-7.2, -2.6]] as const) trainingPost(b, solids, x, h(x, z), z, rng);
      for (const [x, z] of BANNERS) bannerPole(b, solids, x, h(x, z), z);
      // A felled log is the dry way across the stream.
      const [ax, az, bx, bz] = [4.6, 12.0, 6.2, 19.4];
      const top = Math.max(h(ax, az), h(bx, bz)) + 0.42;
      const len = Math.hypot(bx - ax, bz - az);
      const turn = Math.atan2(bx - ax, bz - az);
      b.tube([{ c: new THREE.Vector3(ax, top - 0.2, az), rx: 0.22, rz: 0.22 }, { c: new THREE.Vector3((ax + bx) / 2, top - 0.2, (az + bz) / 2), rx: 0.2, rz: 0.2 }, { c: new THREE.Vector3(bx, top - 0.2, bz), rx: 0.18, rz: 0.18 }], { color: 0x6a4e36, mat: Mat.bark }, { sides: 12, side: new THREE.Vector3(0, 1, 0), capStart: true, capEnd: true });
      solids.add({ kind: 'box', x: (ax + bx) / 2, z: (az + bz) / 2, turn, hx: 0.2, hz: len / 2, y0: top - 0.4, y1: top, beam: true, thin: true });
      for (const s of [[-9.4, 13.1, 0.5], [1.2, 16.4, 0.6], [11, 14.8, 0.55]] as const) rock(b, s[0], riverAt(stream, s[0], s[1]).y + s[2] * 0.1, s[1], s[2] * 1.05, rng, 0x7c7f7d, 0.9, solids);
      for (const [x, z, r] of [[12.8, 7.2, 0.7], [-12, -13.6, 0.9], [3.4, 10.9, 0.45], [-1, 21, 1.1], [15.5, -11, 1.3]] as const) rock(b, x, h(x, z) + r * 0.15, z, r, rng, 0x86837c, 0.6, solids);
      // Weapon rack by the storehouse.
      const y = FLOOR;
      for (const z of [-1.2, 0.8]) b.box(new THREE.Vector3(8.6, y + 0.65, z), new THREE.Vector3(0.05, 0.65, 0.05), { color: 0x5a4230, mat: Mat.wood });
      for (const k of [0.45, 1.05]) b.box(new THREE.Vector3(8.6, y + k, -0.2), new THREE.Vector3(0.04, 0.035, 1.15), { color: 0x5a4230, mat: Mat.wood });
      for (let i = 0; i < 6; i++) b.tube([{ c: new THREE.Vector3(8.42, y, -1 + i * 0.32), rx: 0.018, rz: 0.018 }, { c: new THREE.Vector3(8.66, y + 1.7 + (i % 3) * 0.25, -1 + i * 0.32), rx: 0.016, rz: 0.016 }], { color: 0x8a6844, mat: Mat.wood }, { sides: 6, capEnd: true });
      solids.add({ kind: 'box', x: 8.6, z: -0.2, turn: 0, hx: 0.2, hz: 1.2, y0: y, y1: y + 1.4, thin: true });
    },
    cloth: (b, h) => {
      for (const [x, z, color, mark] of BANNERS) bannerCloth(b, x, h(x, z), z, color, mark);
    },
    birds: [{ x: 10, y: 38, z: -70, count: 11 }],
    actors: [
      { who: 'toma', x: 0, z: 3, heading: Math.PI, pose: 'stand' },
      { who: 'swordsman', x: -2.6, z: -14, heading: 0.25 },
      { who: 'spearman', x: 2.6, z: -14, heading: 0.1 },
      { who: 'swordsman', x: 4, z: -14.5, heading: 0.1 },
    ],
    fight: {
      inTurn: true, delay: 420,
      camps: [
        { title: 'The first scout', who: [{ enemy: 0, x: 0.4, z: -14 }], line: 'You there. Why are you not dead?', farewell: 'One.' },
        { title: 'The long spear', who: [{ enemy: 1, x: -1, z: -14 }], line: 'He has a sword. Good. I have a tree.', farewell: 'The spear wants room. Do not give it any.' },
        { title: 'Two at once', who: [{ enemy: 0, x: -3, z: -14 }, { enemy: 1, x: 3.4, z: -14.6 }], line: 'Go round him. Go round!', farewell: 'Keep one of them in front of the other.' },
        { title: 'The last of the patrol', who: [{ enemy: 0, x: -4, z: -13.5 }, { enemy: 2, x: 0, z: -14.8 }, { enemy: 1, x: 4, z: -14 }], farewell: 'Nobody left to tell them. Not from here.' },
      ],
    },
    camera: { yaw: 0.2, pitch: 0.18, distance: 3.8, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 1.2, shafts: 0.08, saturation: 1.16, shadowTint: [0.93, 0.98, 1.08], lightTint: [1.04, 1.0, 0.93] },
  };
}
