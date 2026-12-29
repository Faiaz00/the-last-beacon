import { lerp, smooth, TAU } from '../../core/math';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { riverAt, smoothRiver, type Obstacle, type RiverPoint } from '../../world/water';
import { bluff, cage, cliff } from '../details';
import { FIELD_GRASS, landNoise, MAPLE, PINE, rock } from '../kit';

/** The three falls at the end of the gorge: middle of the lip, half width, height above the pool. */
export const FALLS = [[0, -31.6, 3.3, 13.5], [-9.6, -30.4, 1.1, 10.5], [9.2, -30.6, 1.3, 11.6]] as const;
export const CAGES = [[-11.6, 6.4, 0], [12.8, -6.4, Math.PI], [-13, -18.6, 0]] as const;
const POOL = 0.7;

/** A gorge that ends in white water. They keep their prisoners where nobody can hear them. */
export function gorge(): SceneDef {
  const n = landNoise(223);
  const path: RiverPoint[] = smoothRiver([
    { x: 0, z: -30, y: POOL, w: 11 }, { x: 0, z: -24, y: POOL, w: 8.5 }, { x: 0.6, z: -17.5, y: 0.6, w: 4.4 }, { x: 3.4, z: -9, y: 0.4, w: 2.9 }, { x: 0.4, z: 0, y: 0.2, w: 2.7 },
    { x: -2.4, z: 9, y: 0, w: 2.9 }, { x: 1.6, z: 19, y: -0.25, w: 3 }, { x: 3, z: 32, y: -0.6, w: 3.4 }, { x: 1, z: 62, y: -1.4, w: 4 },
  ], 7);
  const stones: Obstacle[] = [
    { x: 4.4, z: -10.6, r: 0.7 }, { x: 2.2, z: -7, r: 0.55 }, { x: -0.6, z: -1.2, r: 0.6 }, { x: 1.4, z: 2.2, r: 0.5 }, { x: -2.6, z: 7.4, r: 0.75 }, { x: -1.2, z: 11, r: 0.5 },
    { x: 2.4, z: 20.5, r: 0.8 }, { x: -4.6, z: -25.6, r: 1.2 }, { x: 5.4, z: -26.4, r: 1.4 }, { x: 2.2, z: -28.2, r: 0.9 }, { x: -1.6, z: -28.6, r: 1.1 },
  ];
  const height = (x: number, z: number): number => {
    const r = riverAt(path, x, z);
    const bank = r.d - r.w;
    const bed = r.y - 0.5 - 0.3 * smooth(0, 1, 1 - r.d / r.w) + n(x, z, 3, 2) * 0.1;
    const land = r.y + 0.42 + n(x, z, 13, 3) * 0.55 * smooth(0.4, 5, bank);
    // The walls stand closer the nearer the falls are.
    const side = Math.abs(x + n(z, 3, 19, 3) * 7) - (17.5 + 6 * smooth(-14, 24, z));
    const wall = smooth(0, 7.5, side + n(x, z, 6, 2) * 2) * (15 + 9 * n(x, z, 24, 3) + 13 * smooth(6, 40, side));
    return lerp(bed, land, smooth(-0.5, 0.4, bank)) + wall + bluff(x, z, 0, -31.4, 0, 21, 14.5, 60);
  };
  return {
    title: 'The white falls', seed: 41, mood: 'day', sun: { height: 41, azimuth: 32 }, clouds: { cover: 0.4, shadow: 0.35 },
    fog: [0.0055, 0.011, 1.2, 0.16], wind: { angle: 0.2, strength: 0.95 },
    terrain: {
      height,
      splat: (x, z) => {
        const r = riverAt(path, x, z);
        const b = r.d - r.w;
        const gravel = 1 - smooth(0.5, 1.7, b + n(x, z, 4, 2) * 1.1);
        const trail = 1 - smooth(0.7, 1.5, Math.abs(x + 8.6 + Math.sin(z * 0.17) * 1.5 + n(x, z, 8, 2)));
        const p = trail * smooth(-22, -17, z) * (1 - gravel);
        return { grass: (1 - gravel) * (1 - p) * (0.7 + 0.3 * smooth(-0.1, 0.2, n(x, z, 9, 3))), path: p, sand: gravel, tall: (1 - p) * smooth(0.4, 1.2, b) * smooth(4.4, 1.8, b) * 0.4 * smooth(0.0, 0.2, n(x, z, 6, 2)) };
      },
      colors: { earth: 0x43402a, grass: 0x4a6a30, path: 0x7a6444, sand: 0x8c8c80, rock: 0x6c7274 }, wetLine: -9,
    },
    grass: [
      { spacing: 0.34, count: 76, from: 0, to: 20, height: 0.8, width: 0.06, segments: 3, letters: ['|!||l|!|', '|/|\\||/|', "'/|\\'|/i"], root: 0x27431e, tip: 0x9ac05a, cover: 'tall', shadow: 1, stiffness: 0.8 },
      ...FIELD_GRASS(0x274a20, 0x8fbc58, 0.32),
    ],
    water: { river: path, speed: 1.8, obstacles: stones, shallow: 0x5a8a86, deep: 0x123a44, streaks: 400, ripple: 0.85 },
    trees: {
      kinds: { maple: MAPLE([0x5f9438, 0x7cae48, 0x4a7e34, 0x9cc258]), red: MAPLE([0xc8401c, 0xd9701f, 0xe0a02c]), pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [
          { x: -14.6, z: -8, kind: 'maple', scale: 1.05 }, { x: 13.4, z: 3.4, kind: 'red', scale: 1.05 }, { x: -15, z: 13.6, kind: 'maple', scale: 1.1 }, { x: 11.4, z: 13.4, kind: 'maple', scale: 1 },
          { x: 15.4, z: -16, kind: 'pine', scale: 0.95 }, { x: -6.6, z: 17.6, kind: 'red', scale: 0.95 }, { x: 9.2, z: 23.4, kind: 'pine', scale: 1.05 }, { x: -16.4, z: 24, kind: 'maple', scale: 1.1 },
        ];
        for (let i = 0; i < 160 && out.length < 48; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(24, 74);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d - 4];
          if (h(x, z) < 7) continue;
          out.push({ x, z, kind: rng.pick(['maple', 'maple', 'pine', 'red']), scale: rng.range(0.85, 1.3), far: true });
        }
        return out;
      },
    },
    leaves: { count: 260, size: 0.1 },
    props: (b, h, rng, solids) => {
      const [main, left, right] = FALLS;
      cliff(b, solids, main[0], main[1] - 0.4, 0, 5.6, POOL, 12.6, { at: 0, half: main[2] }, rng, 0x6f7678);
      cliff(b, solids, left[0] - 0.6, left[1] - 0.2, 0.16, 5.4, POOL, 10, { at: 0.5, half: left[2] }, rng, 0x6a7274);
      cliff(b, solids, right[0] + 0.6, right[1] - 0.2, -0.16, 5.4, POOL, 11, { at: -0.5, half: right[2] }, rng, 0x747a7a);
      for (const s of stones) rock(b, s.x, riverAt(path, s.x, s.z).y + s.r * 0.12, s.z, s.r * 1.05, rng, 0x78807f, 0.9, solids);
      for (const [x, z, t] of CAGES) cage(b, solids, x, h(x, z), z, t);
      for (let i = 0; i < 60; i++) {
        const p = path[rng.int(8, path.length - 8)]!;
        const [x, z] = [p.x + (rng.next() < 0.5 ? -1 : 1) * (p.w + rng.range(0.1, 1.2)), p.z + rng.range(-2, 2)];
        const r = riverAt(path, x, z);
        const s = rng.range(0.12, 0.55);
        if (r.d >= r.w) rock(b, x, h(x, z) + s * 0.15, z, s, rng, 0x828886, 0.8, solids);
      }
    },
    birds: [{ x: 0, y: 34, z: -60, count: 10 }],
    actors: [{ who: 'toma', x: -8, z: 22, heading: Math.PI }],
    camera: { yaw: 0, pitch: 0.14, distance: 3.9, fov: 62, side: 0.6, up: 0.3 },
    look: { exposure: 1.18, shafts: 0.07, saturation: 1.16, shadowTint: [0.9, 0.98, 1.1], lightTint: [1.04, 1.01, 0.93] },
  };
}
