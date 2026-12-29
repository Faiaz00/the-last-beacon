import { V } from '../../actors/bodies';
import { Mat } from '../../materials/table';
import { lerp, smooth, TAU } from '../../core/math';
import { BELL } from '../../world/works';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { riverAt, smoothRiver, type RiverPoint } from '../../world/water';
import { bell, bluff, cliff } from '../details';
import { fence, FIELD_GRASS, gate, house, landNoise, lantern, PINE, rock } from '../kit';

export const TERRACE = 3.6;
export const BELL_AT = [10.4, -5.4, Math.PI] as const;
export const ICE_FALL = [-20.4, -16.6, 1.5, 9] as const;
const SNOW = { color: 0xe6edf4, mat: Mat.snow };

/** A temple above the ridge, in the first snow. Its bell has been silent since the beach. */
export function temple(): SceneDef {
  const n = landNoise(307);
  const brook: RiverPoint[] = smoothRiver([
    { x: -18.4, z: -18, y: TERRACE - 0.35, w: 2.3 }, { x: -16.8, z: -10, y: TERRACE - 0.4, w: 1.8 }, { x: -16, z: -1, y: TERRACE - 0.5, w: 1.5 }, { x: -16.4, z: 7, y: 2.1, w: 1.4 },
    { x: -16, z: 16, y: -0.1, w: 1.6 }, { x: -17, z: 28, y: -0.4, w: 1.9 }, { x: -20, z: 60, y: -1.4, w: 2.4 },
  ], 7);
  const height = (x: number, z: number): number => {
    const top = TERRACE * smooth(16.5, 3.5, z) + n(x, z, 12, 3) * 0.3;
    const r = riverAt(brook, x, z);
    const bank = r.d - r.w;
    const land = lerp(r.y + 0.35, top, smooth(0.2, 2.6, bank));
    const out = Math.hypot(x * 0.96, (z - 3) * 0.72) - 23;
    const hills = smooth(0, 16, out + n(x, z, 10, 3) * 4) * (12 + 12 * n(x, z, 36, 3)) * (z > 12 ? smooth(9, 26, Math.abs(x)) : 1);
    const far = smooth(60, 300, Math.hypot(x, z)) * 120 * Math.max(0, n(x, z, 190, 5) + 0.16);
    return lerp(r.y - 0.42, land, smooth(-0.5, 0.3, bank)) + hills * smooth(0.5, 3, bank) + far + bluff(x, z, ICE_FALL[0], ICE_FALL[1], 0.9, 8, 9, 30) * smooth(0, 1, bank);
  };
  return {
    title: 'The temple in the snow', seed: 67, mood: 'day', sun: { height: 24, azimuth: 52 }, clouds: { cover: 0.42, shadow: 0.22 },
    fog: [0.0055, 0.005, 3, 0.12], wind: { angle: 0.5, strength: 0.7 }, weather: 'snow',
    terrain: {
      height, snow: 1,
      splat: (x, z) => {
        const way = 1 - smooth(0.9, 1.7, Math.abs(x + n(x, z, 7, 2) * 1.2));
        const yard = (1 - smooth(8, 11.5, Math.hypot(x * 0.8, z + 5) + n(x, z, 6, 2) * 2.6)) * 0.75;
        const p = Math.max(way * smooth(-14, -11, z), yard);
        return { grass: (1 - p) * 0.35, path: p, sand: 0, tall: 0 };
      },
      colors: { earth: 0x6a6460, grass: 0x747a66, path: 0x7c7268, sand: 0x8a8a8a, rock: 0x6a7078 },
    },
    grass: [...FIELD_GRASS(0x6a7058, 0xd8dcd0, 0.24)],
    water: { river: brook, speed: 1.1, obstacles: [], shallow: 0x7a9ca8, deep: 0x24424e, streaks: 200, ripple: 0.6 },
    trees: {
      kinds: { pine: { ...PINE, leaves: [0xdde7ee, 0x5c7c60, 0xc4d4dc, 0x3d5a43, 0xeef3f6] } },
      spots: (h, rng) => {
        const out: TreeSpot[] = [
          { x: -11.6, z: 8, kind: 'pine', scale: 0.95 }, { x: 13.4, z: 7.4, kind: 'pine', scale: 1.05 }, { x: 15.6, z: -14.6, kind: 'pine', scale: 1.15 }, { x: -11.6, z: -17.6, kind: 'pine', scale: 1.05 },
          { x: 9.4, z: 21.4, kind: 'pine', scale: 1 }, { x: -9, z: 24.4, kind: 'pine', scale: 1.1 }, { x: 19, z: 1, kind: 'pine', scale: 1.1 },
        ];
        for (let i = 0; i < 170 && out.length < 70; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(27, 78);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
          if (Math.abs(x) < 9 && z > 0) continue;
          if (h(x, z) > 1) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.35), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      const roof = { ...SNOW };
      house(b, 0, h(0, -18.6) + 0.1, -18.6, 0, 6.2, 3.4, true, solids, roof);
      house(b, 13.4, h(13.4, -18.2) - 0.05, -18.2, -0.5, 2.7, 2, false, solids, roof);
      house(b, -9.6, h(-9.6, -11) - 0.05, -11, 0.34, 2.4, 1.8, true, solids, roof);
      gate(b, solids, 0, h(0, 18.6), 18.6, 0, 2.3, 4, 0xa83222);
      gate(b, solids, 0, h(0, 3.4), 3.4, 0, 2.5, 4.3, 0xa83222);
      for (const [z, half, y] of [[18.6, 2.3, 4], [3.4, 2.5, 4.3]] as const) b.sheet(10, 2, half * 2.8, 0.5, (u, v) => V((u - 0.5) * half * 2.76, h(0, z) + y + 0.35 + 0.05 * Math.sin(u * 13) - 0.08 * Math.abs(2 * v - 1), z + (v - 0.5) * 0.46), roof);
      bell(b, solids, BELL_AT[0], h(BELL_AT[0], BELL_AT[1]), BELL_AT[1], BELL_AT[2], BELL, true, roof);
      cliff(b, solids, ICE_FALL[0] - 0.3, ICE_FALL[1] - 0.2, 0.9, 6.5, TERRACE - 0.6, 8.2, { at: 0, half: ICE_FALL[2] }, rng, 0x7a838c);
      for (const z of [15.4, 11.6, 7.8]) for (const s of [-1, 1]) lantern(b, solids, s * 2.4, h(s * 2.4, z), z);
      for (const s of [-1, 1]) lantern(b, solids, s * 4.4, h(s * 4.4, -13.4), -13.4);
      fence(b, 3.4, 3.4, 13.6, 3, h, rng, solids);
      fence(b, -3.4, 3.4, -12.6, 3.2, h, rng, solids);
      for (const [x, z, r] of [[-12.8, -7, 0.8], [16.4, -4.6, 1.1], [6.8, 13.6, 0.7], [-6.8, 15.2, 0.9], [6.4, 27, 0.8]] as const) rock(b, x, h(x, z) + r * 0.15, z, r, rng, 0x9aa4ae, 0.1, solids);
    },
    fires: (h) => ([[-4.6, -9.4], [5, -11]] as const).map(([x, z]) => ({
      x, y: h(x, z) + 0.75, z, radius: 0.24, height: 0.95, letter: 0.17, flames: 90, smoke: 30, embers: 26,
      light: { power: 5.5, reach: 15, falloff: 0.18, color: [1, 0.5, 0.18] as [number, number, number], lift: 0.45 },
    })),
    birds: [{ x: 10, y: 30, z: -50, count: 8 }],
    actors: [{ who: 'toma', x: 0, z: 24, heading: Math.PI }],
    camera: { yaw: 0, pitch: 0.14, distance: 3.9, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 1.3, shafts: 0.05, saturation: 1.12, shadowTint: [0.9, 0.96, 1.16], lightTint: [1.06, 0.98, 0.92] },
  };
}
