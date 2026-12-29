import { lerp, smooth, TAU } from '../../core/math';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { riverAt, smoothRiver } from '../../world/water';
import { bluff } from '../details';
import { BAMBOO, FIELD_GRASS, gate, landNoise, lantern, rock, steps } from '../kit';

const bend = (z: number): number => Math.sin(z * 0.13) * 3.2 * smooth(3, 12, Math.abs(z));
/** Distance to anything that is kept clear: the path and the clearing in the middle. */
const clear = (x: number, z: number): number => Math.min(Math.abs(x - bend(z)) - 1.7 + 8 * smooth(27, 36, Math.abs(z)), Math.hypot(x, z) - 9.6);

/** Water from the rock on the west side. It keeps away from the path. */
const BROOK = smoothRiver([{ x: -18.6, z: -9.4, y: 2.8, w: 2.1 }, { x: -16.6, z: -7, y: 2.75, w: 2.4 }, { x: -14.8, z: -1, y: 2.45, w: 1.25 }, { x: -15.2, z: 8, y: 2.0, w: 1.1 }, { x: -17.4, z: 20, y: 1.35, w: 1.25 }, { x: -22, z: 34, y: 0.5, w: 1.4 }, { x: -28, z: 52, y: -0.6, w: 1.6 }], 6);

/** A bamboo grove with one clearing. Somebody sweeps it every morning. */
export function bamboo(): SceneDef {
  const n = landNoise(163);
  const height = (x: number, z: number): number => {
    const off = clear(x, z);
    const r = riverAt(BROOK, x, z);
    const bank = r.d - r.w;
    const land = 3 - z * 0.055 + n(x, z, 13, 3) * 1.3 * smooth(0, 7, off) + smooth(3, 44, off) * (7 + 9 * n(x, z, 38, 3)) + smooth(100, 400, Math.hypot(x, z)) * 130 * Math.max(0, n(x, z, 320, 5) + 0.2);
    if (bank > 6) return land + bluff(x, z, -19.3, -8, Math.PI / 2, 6.5, 6.4);
    const near = lerp(Math.max(r.y + 0.22, Math.min(land, r.y + 0.8)), land, smooth(0.6, 6, bank));
    return lerp(r.y - 0.4 - 0.3 * smooth(0, 1, 1 - r.d / r.w), near, smooth(-0.4, 0.5, bank)) + bluff(x, z, -19.3, -8, Math.PI / 2, 6.5, 6.4) * smooth(0, 1.1, bank);
  };
  return {
    title: 'The bamboo grove', seed: 27, mood: 'day', sun: { height: 47, azimuth: 206 }, clouds: { cover: 0.42, shadow: 0.3 },
    fog: [0.011, 0.02, 3, 0.22], wind: { angle: 2.2, strength: 0.85 },
    terrain: {
      height,
      splat: (x, z) => {
        const off = clear(x, z) + n(x, z, 5, 2) * 0.9;
        const path = 1 - smooth(-0.5, 0.5, off);
        return { grass: (1 - path) * (0.45 + 0.5 * smooth(-0.1, 0.2, n(x, z, 8, 3))), path, sand: 0, tall: (1 - path) * smooth(0.4, 1.4, off) * smooth(3.4, 1.8, off) * 0.55 * smooth(-0.02, 0.15, n(x, z, 6, 2)) };
      },
      colors: { earth: 0x3f3a22, grass: 0x40522a, path: 0x857a5a, sand: 0x8c8474, rock: 0x6a7066 }, wetLine: -9,
    },
    grass: [
      { spacing: 0.32, count: 84, from: 0, to: 18, height: 1.0, width: 0.075, segments: 4, letters: ['|!||l|!|', '|/|\\||/|', "'/|\\'|/i", 'YVvYVvyY'], root: 0x2e3a1c, tip: 0x9fb45e, cover: 'tall', shadow: 1, stiffness: 0.8 },
      ...FIELD_GRASS(0x2f3c1c, 0x86a050, 0.26),
    ],
    water: { river: BROOK, speed: 1.2, obstacles: [{ x: -15.4, z: -3.6, r: 0.4 }, { x: -14.9, z: 4, r: 0.35 }], shallow: 0x4a6a58, deep: 0x16302c, streaks: 170, ripple: 0.7 },
    trees: {
      kinds: { bamboo: BAMBOO },
      spots: (_, rng) => {
        const out: TreeSpot[] = [];
        const free = (x: number, z: number, gap: number): boolean => clear(x, z) > 0.8 && riverAt(BROOK, x, z).d > 3.1 && out.every((o) => Math.hypot(o.x - x, o.z - z) > gap);
        for (let i = 0; i < 900 && out.length < 62; i++) {
          const z = rng.range(-30, 30);
          const x = bend(z) + rng.range(-17, 17);
          if (clear(x, z) < 7.5 && free(x, z, 1.9)) out.push({ x, z, kind: 'bamboo', scale: rng.range(0.85, 1.15) });
        }
        for (let i = 0; i < 900 && out.length < 150; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(12, 58);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
          if (clear(x, z) > 6.5 && free(x, z, 2.7)) out.push({ x, z, kind: 'bamboo', scale: rng.range(0.95, 1.35), far: true });
        }
        return out;
      },
    },
    leaves: { count: 380, size: 0.09 },
    props: (b, h, rng, solids) => {
      gate(b, solids, bend(12.5), h(bend(12.5), 12.5), 12.5, -0.15, 1.8, 3.5);
      gate(b, solids, bend(-12.5), h(bend(-12.5), -12.5), -12.5, 0.15, 1.8, 3.5);
      for (const [x, z] of [[-7.6, 5.1], [7.8, 4.6], [-7.7, -5.2], [7.4, -5.6]] as const) lantern(b, solids, x, h(x, z), z);
      steps(b, solids, bend(-24), h(bend(-24), -21) - 0.1, -21.8, 0, 1.7, 3, 0.16, 0.42);
      for (const [x, z, r] of [[-8.6, 0.8, 0.8], [8.9, -1, 1.0], [4.2, 9.4, 0.5], [-3.7, -9.6, 0.55], [bend(20) + 2.6, 20, 0.6], [bend(-18) - 2.8, -18, 0.7]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x737a70, 0.9, solids);
      // Thirty-one small stones in a row, one for each man.
      for (let i = 0; i < 31; i++) {
        const a = -0.95 + (i / 30) * 1.9;
        const [x, z] = [Math.sin(a) * 8.7, -Math.cos(a) * 8.7];
        if (Math.abs(x - bend(z)) > 2) rock(b, x, h(x, z) + 0.05, z, 0.13 + 0.03 * (i % 3), rng, 0xa8a89c, 0.1);
      }
    },
    fireflies: [{ x: -6, z: -6, radius: 7, count: 24 }],
    actors: [{ who: 'toma', x: bend(26), z: 26, heading: Math.PI }],
    camera: { yaw: 0, pitch: 0.16, distance: 3.8, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 1.32, shafts: 0.16, saturation: 1.12, shadowTint: [0.92, 1.03, 1.02], lightTint: [1.02, 1.02, 0.94] },
  };
}
