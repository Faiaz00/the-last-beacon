import { smooth } from '../../core/math';
import { cage } from '../details';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { bannerCloth, bannerPole, FIELD_GRASS, landNoise, PAMPAS, PINE, rock } from '../kit';

const FIRES = [[-10.5, -13], [2.5, -17], [12.5, -11.5], [13, 1.5], [-13.5, -2.5]] as const;
/** Where the thirty-one are kept, and which way the doors look. */
export const CAPE_CAGES = [[-4.4, 15.8, 0], [-4.4, 19, 0], [6.2, 14.2, Math.PI]] as const;
const BANNERS = [[-3.4, -16.4, 0x2a1d2c, 0xcfa23e], [7.6, -15.2, 0x2a1d2c, 0xcfa23e]] as const;

/** The eastern cape before dawn. The pampas is burning, and he stands in the middle of it. */
export function cape(): SceneDef {
  const n = landNoise(197);
  const height = (x: number, z: number): number => {
    // Land narrows toward the point and drops into the sea on three sides.
    const edge = 27 + n(x, z, 22, 3) * 9 + smooth(-6, 46, z) * 60;
    const off = Math.hypot(x * 0.86, Math.min(0, z + 3) * 0.95) - edge;
    const top = 11 + n(x, z, 26, 3) * 1.8 + n(x, z, 6, 2) * 0.16 + smooth(20, 120, z) * 22;
    const cliff = smooth(0, 7, off + n(x, z, 5, 3) * 2.4);
    return top * (1 - cliff) - 6 * cliff;
  };
  const burnt = (x: number, z: number): number => 1 - smooth(1.6, 4.4, Math.min(...FIRES.map(([a, b]) => Math.hypot(a - x, b - z))) + n(x, z, 4, 2) * 2);
  return {
    title: 'The eastern cape', seed: 31, mood: 'dawn', sun: { height: 6, azimuth: 168 }, clouds: { cover: 0.55, shadow: 0.3 },
    fog: [0.0038, 0.005, 8, 0.1], wind: { angle: -0.9, strength: 1.35 },
    terrain: {
      height,
      splat: (x, z) => {
        const h = height(x, z);
        const ring = 1 - smooth(6.5, 9.5, Math.hypot(x, z + 4) + n(x, z, 6, 2) * 2.4);
        const trail = 1 - smooth(0.8, 1.7, Math.abs(z - 8 - Math.sin(x * 0.12) * 2.4 + n(x, z, 9, 2)));
        const p = Math.max(ring * 0.85, trail, burnt(x, z)) * smooth(7, 9, h);
        const rim = smooth(6, 9.4, h);
        return { grass: 0.85 * (1 - p) * rim, path: p, sand: 0, tall: (1 - p) * rim * (0.5 + 0.45 * smooth(-0.12, 0.2, n(x, z, 13, 3))) };
      },
      colors: { earth: 0x3a2c30, grass: 0x5a4a34, path: 0x4a3a38, sand: 0x8a7658, rock: 0x5a5462 }, wetLine: 0.4,
    },
    grass: [...PAMPAS(0x5a4030, 0xe8b98c), ...FIELD_GRASS(0x473526, 0xb58a62, 0.4)],
    water: { level: 0, speed: 0.7, drift: { x: 1, z: 0.4 }, shallow: 0x3c3a4e, deep: 0x14142a, streaks: 160, ripple: 0.9 },
    trees: {
      kinds: { pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [{ x: -20.5, z: -5.5, kind: 'pine', scale: 1.0 }, { x: 20.5, z: -4, kind: 'pine', scale: 1.05 }, { x: 5, z: 17.5, kind: 'pine', scale: 1.15 }];
        for (let i = 0; i < 80 && out.length < 34; i++) {
          const x = rng.range(-60, 60);
          const z = rng.range(24, 90);
          if (h(x, z) > 9) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.3), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      for (const [x, z, r] of [[-7.4, 5.2, 0.7], [9.6, 5.8, 0.9], [-16.5, -11, 1.3], [17, -9, 1.1], [-1.6, -20.5, 1.2]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x5a5462, 0.1, solids);
      for (const [x, z] of BANNERS) bannerPole(b, solids, x, h(x, z), z);
      for (const [x, z, t] of CAPE_CAGES) cage(b, solids, x, h(x, z), z, t);
    },
    cloth: (b, h) => {
      for (const [x, z, color, mark] of BANNERS) bannerCloth(b, x, h(x, z), z, color, mark);
    },
    fires: (h) => FIRES.map(([x, z], i) => ({
      x, y: h(x, z) + 0.05, z, radius: 1.5 + 0.35 * Math.sin(i * 2.1), height: 2.5 + 0.7 * Math.sin(i * 3.7), letter: 0.27, flames: 230, smoke: 60, embers: 120,
      light: { power: 6, reach: 24, falloff: 0.06, color: [1, 0.44, 0.13] as [number, number, number], lift: 0.42 },
    })),
    birds: [{ x: 30, y: 34, z: -70, count: 14 }],
    actors: [{ who: 'toma', x: -24, z: 8, heading: Math.PI / 2 }],
    camera: { yaw: -Math.PI / 2, pitch: 0.16, distance: 3.8, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 1.3, shafts: 0.06, saturation: 1.14, bloom: 1.05, shadowTint: [0.9, 0.88, 1.22], lightTint: [1.06, 0.98, 0.94] },
  };
}
