import { lerp, smooth } from '../../core/math';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { cage, jar, jetty, ship } from '../details';
import { bannerCloth, bannerPole, drumTower, FIELD_GRASS, landNoise, PAMPAS, PINE, rock } from '../kit';

const LAND = 1.5;
/** The three moorings: x of the jetty, how long it is, and the way its ship lies. */
export const BERTHS = [[-15.5, 12, 1.52], [1, 13, 1.62], [16.5, 12, 1.5]] as const;
const SHORE = -6.4;
const PLANKS = 0.85;
/** Where the oil stands on each jetty, and where the ship behind it burns. */
export const OIL = BERTHS.map(([x, long]) => ({ x: x - 0.1, z: SHORE - long + 2.6, shipX: x, shipZ: SHORE - long - 3.6 }));
export const ROWER = [-9.6, 7.2, 0] as const;
const BANNERS = [[-6, -3.6], [7.6, -3.4], [21.6, 5.2], [21.6, 11]] as const;

/** The harbour they built in eleven days: three black ships, and oil enough for the whole coast. */
export function harbour(): SceneDef {
  const n = landNoise(271);
  const height = (x: number, z: number): number => {
    const shore = z + 6.5 + Math.sin(x * 0.11) * 1.1 + n(x, z, 15, 3) * 2.2;
    const flat = LAND + n(x, z, 8, 2) * 0.12;
    const sand = lerp(-2.8, LAND, smooth(-13, 2.4, shore));
    const hill = smooth(17, 70, z + n(x, z, 30, 3) * 9) * (25 + 14 * n(x, z, 42, 3));
    const horn = smooth(32, 74, Math.abs(x)) * 24 * smooth(-52, 2, z + n(x, z, 36, 3) * 20);
    return lerp(sand, flat, smooth(0, 3.4, shore)) + hill + horn;
  };
  const deck = 2.1;
  return {
    title: 'The black ships', seed: 58, mood: 'moon', sun: { height: 24, azimuth: 68 }, clouds: { cover: 0.42, shadow: 0.3 },
    fog: [0.0032, 0.006, 0.6, 0.2], wind: { angle: 2.2, strength: 1.05 },
    terrain: {
      height,
      splat: (x, z) => {
        const h = height(x, z);
        const beach = 1 - smooth(LAND - 0.5, LAND - 0.1, h + n(x, z, 5, 2) * 0.2);
        const yard = (1 - smooth(4.6, 6.6, Math.abs(z - 4.4 + n(x, z, 9, 2) * 2))) * (1 - smooth(26, 32, Math.abs(x)));
        const p = yard * (1 - beach);
        return { grass: (1 - beach) * (1 - p) * 0.9, path: p, sand: beach, tall: (1 - p) * (1 - beach) * smooth(0, 0.2, n(x, z, 12, 3)) * smooth(9, 14, z) * 0.8 };
      },
      colors: { earth: 0x2f2c28, grass: 0x33422c, path: 0x4a4038, sand: 0x5c5850, rock: 0x4c545e }, wetLine: 0.45,
    },
    grass: [...PAMPAS(0x2c3630, 0x8a9aa0), ...FIELD_GRASS(0x222f26, 0x6f8a76, 0.36)],
    water: { level: 0, speed: 0.5, drift: { x: 0.4, z: 1 }, shallow: 0x22343c, deep: 0x070f18, streaks: 230, ripple: 0.7 },
    trees: {
      kinds: { pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [{ x: -25.4, z: 13, kind: 'pine', scale: 1.1 }, { x: 13.6, z: 18.4, kind: 'pine', scale: 1.05 }, { x: -13, z: 19.6, kind: 'pine', scale: 1.15 }, { x: 27, z: 17.4, kind: 'pine', scale: 1.05 }];
        for (let i = 0; i < 110 && out.length < 56; i++) {
          const [x, z] = [rng.range(-80, 80), rng.range(23, 84)];
          if (h(x, z) > 2.4) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.3), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      BERTHS.forEach(([x, long, turn], i) => {
        jetty(b, solids, x, PLANKS, SHORE, Math.PI, long, 1.15, rng);
        ship(b, OIL[i]!.shipX, -0.5, OIL[i]!.shipZ, turn, 23, 0x8a2f28, solids);
        const { x: ox, z } = OIL[i]!;
        for (const [dx, dz, s] of [[-0.86, -2.2, 1], [-0.34, -2.32, 0.85], [0.88, -2.24, 1.05], [0.4, -2.34, 0.8]] as const) jar(b, solids, ox + dx, PLANKS, z + dz, s, 0x4a2c24);
      });
      drumTower(b, solids, 11.4, h(11.4, 11.4), 11.4);
      cage(b, solids, ROWER[0], h(ROWER[0], ROWER[1]), ROWER[1], ROWER[2]);
      for (const [x, z] of BANNERS) bannerPole(b, solids, x, h(x, z), z);
      for (const [x, z, r] of [[-24, -3.8, 1.3], [-22.4, -5.4, 0.8], [17.6, -5.8, 1.1], [8.6, -7.4, 0.6], [-7.6, -7.6, 0.7]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x4c545e, 0.3, solids);
    },
    cloth: (b, h) => {
      for (const [x, z] of BANNERS) bannerCloth(b, x, h(x, z), z, 0x5a1518, 0xcfa23e);
    },
    fires: (h) => [
      ...([[4.2, 5.8, 0.36, 1.3], [-17.4, 6.4, 0.32, 1.15], [20.2, 3.2, 0.22, 0.9]] as const).map(([x, z, r, tall]) => ({
        x, y: h(x, z) + 0.12, z, radius: r, height: tall, letter: 0.19, flames: 110, smoke: 34, embers: 34,
        light: { power: 5.2, reach: 18, falloff: 0.17, color: [1, 0.45, 0.14] as [number, number, number], lift: 0.5 },
      })),
      ...OIL.map((o, i) => ({
        work: i, x: o.shipX, y: deck, z: o.shipZ + 0.6, radius: 3.1, height: 6.4, letter: 0.42, flames: 330, smoke: 120, embers: 150,
        light: { power: 17, reach: 42, falloff: 0.028, color: [1, 0.42, 0.12] as [number, number, number], lift: 0.5 },
      })),
    ],
    actors: [{ who: 'toma', x: 22, z: 8, heading: -Math.PI / 2 }],
    camera: { yaw: Math.PI / 2, pitch: 0.16, distance: 3.9, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 2.6, saturation: 1.14, ink: 2.2, shadowTint: [0.86, 0.95, 1.2], lightTint: [1.02, 1.0, 1.0] },
  };
}
