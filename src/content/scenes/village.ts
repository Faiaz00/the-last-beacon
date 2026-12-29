import { lerp, smooth, TAU } from '../../core/math';
import { Mat } from '../../materials/table';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { bannerCloth, bannerPole, boat, crate, fence, FIELD_GRASS, gate, house, landNoise, PAMPAS, PINE, rack, rock } from '../kit';
import { V } from '../../actors/bodies';

const LAND = 1.7;
const HOMES = [[-19, 7.5, 0.1, 3.1, 2.2], [-9.5, 8.6, -0.06, 3.5, 2.4], [1.6, 9.2, 0.04, 3.2, 2.2], [12.5, 8, -0.12, 3.6, 2.4], [-15, -8.6, 3.2, 2.7, 1.9], [15.5, -7.4, 3.05, 3.0, 2.0]] as const;
const BANNERS = [[23.6, 5.6, 0x7a1f1a, 0xe8dcc0], [23.6, -2.2, 0x7a1f1a, 0xe8dcc0], [-3.4, -5.8, 0x7a1f1a, 0xe8dcc0]] as const;

/** A fishing village under rain, held by the enemy: one street, the drying racks and the boats. */
export function village(): SceneDef {
  const n = landNoise(141);
  const height = (x: number, z: number): number => {
    const shore = z + 13.5 + Math.sin(x * 0.07) * 2.6 + n(x, z, 19, 3) * 3;
    const flat = LAND + n(x, z, 7, 2) * 0.09;
    const sand = lerp(-2.6, LAND, smooth(-24, 3, shore));
    const hill = smooth(12, 74, z + n(x, z, 34, 3) * 9) * (24 + 13 * n(x, z, 46, 3));
    const horn = smooth(38, 92, Math.abs(x)) * 21 * smooth(-60, 4, z + n(x, z, 40, 3) * 22);
    return Math.min(lerp(sand, flat, smooth(-1, 4, shore)), 90) + hill + horn + smooth(140, 460, z) * 120 * Math.max(0, n(x, z, 300, 4) + 0.2);
  };
  return {
    title: 'The fishing village', seed: 14, mood: 'day', sun: { height: 38, azimuth: 28 }, clouds: { cover: 0.62, shadow: 0.35 },
    fog: [0.007, 0.006, 1, 0.12], wind: { angle: 1.4, strength: 1.05 }, weather: 'rain',
    terrain: {
      height,
      splat: (x, z) => {
        const h = height(x, z);
        const beach = 1 - smooth(LAND - 0.55, LAND - 0.12, h + n(x, z, 5, 2) * 0.2);
        const street = (1 - smooth(3, 4.6, Math.abs(z - 1.4 + n(x, z, 9, 2) * 1.6))) * (1 - smooth(27, 34, Math.abs(x)));
        const lane = (1 - smooth(1, 1.9, Math.abs(x + 4 + n(z, x, 7, 2) * 2))) * smooth(-14, -10, z) * smooth(4, 0, z);
        const path = Math.max(street, lane) * (1 - beach);
        return { grass: (1 - beach) * (1 - path) * 0.92, path, sand: beach, tall: (1 - path) * smooth(LAND - 0.3, LAND + 0.05, h) * smooth(0.0, 0.2, n(x, z, 11, 3)) * smooth(11, 16, Math.max(Math.abs(x) * 0.6, z, -z * 1.4)) * 0.8 };
      },
      colors: { earth: 0x4a3426, grass: 0x4f5636, path: 0x6d4c38, sand: 0x7a6a5c, rock: 0x565c62 }, wetLine: 0.55,
    },
    grass: [...PAMPAS(0x494528, 0xb0a47c), ...FIELD_GRASS(0x37401f, 0x8f9a5a, 0.34)],
    water: { level: 0, speed: 0.55, drift: { x: 0.3, z: 1 }, shallow: 0x43544f, deep: 0x15262c, streaks: 230, ripple: 0.8 },
    trees: {
      kinds: { pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [{ x: -24.5, z: 12.5, kind: 'pine', scale: 1.1 }, { x: 7.3, z: 15.5, kind: 'pine', scale: 1.05 }, { x: 19.6, z: 13.6, kind: 'pine', scale: 1.15 }, { x: -4.4, z: 16.2, kind: 'pine', scale: 1.1 }, { x: 28, z: -9.5, kind: 'pine', scale: 0.95 }];
        for (let i = 0; i < 90 && out.length < 58; i++) {
          const x = rng.range(-90, 90);
          const z = rng.range(22, 90);
          if (h(x, z) > 2.4) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.3), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      HOMES.forEach(([x, z, t, w, d], i) => house(b, x, h(x, z) - 0.05, z, t, w, d, i % 3 === 1, solids));
      gate(b, solids, 21, h(21, 1.6), 1.6, Math.PI / 2, 2.5, 3.7, 0x5a4230);
      // The storehouse and the crates that lead to its roof.
      crate(b, solids, 12.1, h(12.1, -5.6), -5.6, 0.2, 0.5, 0.95);
      crate(b, solids, 11.7, h(11.7, -7.2), -7.2, -0.1, 0.55, 1.75);
      crate(b, solids, 6.7, h(6.7, 6.6), 6.6, 0.4, 0.42, 0.75);
      for (const [x, z, t, l] of [[-9.4, -12.4, 0.35, 4.6], [-1.2, -13.6, -0.2, 4.2], [5.4, -12.6, 0.12, 4.8], [27.6, -9.6, -0.5, 4.4]] as const) boat(b, solids, x, h(x, z) + 0.02, z, t, l, x > 0 ? 0.14 : -0.12);
      rack(b, solids, -8.6, h(-8.6, -5.4), -5.4, 0.12, 3.4, rng);
      rack(b, solids, 2.6, h(2.6, -6.6), -6.6, -0.1, 3.8, rng);
      fence(b, -28, 5.4, -23.4, 5.9, h, rng, solids);
      fence(b, 24.5, 6.4, 31, 7.2, h, rng, solids);
      fence(b, 6.2, 11.2, 8.6, 11.8, h, rng, solids);
      // The well in the middle of the street.
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU;
        for (const k of [0, 1]) rock(b, -4.2 + Math.cos(a + k * 0.3) * 0.75, h(-4.2, 2.9) + 0.12 + k * 0.34, 2.9 + Math.sin(a + k * 0.3) * 0.75, 0.25, rng, 0x7c7f7d, 0.7);
      }
      for (const s of [1, -1]) b.tube([{ c: V(-4.2 + s * 0.85, h(-4.2, 2.9), 2.9), rx: 0.06, rz: 0.06 }, { c: V(-4.2 + s * 0.8, h(-4.2, 2.9) + 2.1, 2.9), rx: 0.05, rz: 0.05 }], { color: 0x5a4230, mat: Mat.wood }, { sides: 6, capEnd: true });
      for (const s of [1, -1]) b.sheet(4, 3, 2.3, 0.75, (u, v) => V(-4.2 + s * (u - 0.5) * 2.3, h(-4.2, 2.9) + 2.05 + v * 0.42, 2.9 + s * 0.68 * (1 - v)), { color: 0x8d7a55, mat: Mat.roof });
      solids.add({ kind: 'round', x: -4.2, z: 2.9, r: 0.95, y0: h(-4.2, 2.9), y1: h(-4.2, 2.9) + 0.75, thin: true });
      for (const [x, z] of BANNERS) bannerPole(b, solids, x, h(x, z), z);
      for (const [x, z, r] of [[-27, -9, 1.5], [-22.5, -12, 0.9], [28.4, -15.6, 1.7], [9.6, -15.5, 0.6], [-16, -14.8, 0.7], [17.6, 11.8, 0.7]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x565c62, 0.4, solids);
    },
    cloth: (b, h) => {
      for (const [x, z, color, mark] of BANNERS) bannerCloth(b, x, h(x, z), z, color, mark);
    },
    fires: (h) => ([[4.6, 0.6, 0.34, 1.25], [18.6, 5.4, 0.2, 0.8], [-13.5, -4.2, 0.3, 1.1]] as const).map(([x, z, r, tall]) => ({
      x, y: h(x, z) + 0.12, z, radius: r, height: tall, letter: 0.19, flames: 110, smoke: 34, embers: 30,
      light: { power: 5.5, reach: 15, falloff: 0.2, color: [1, 0.45, 0.14] as [number, number, number], lift: 0.5 },
    })),
    birds: [{ x: -10, y: 22, z: -50, count: 12 }],
    actors: [{ who: 'toma', x: 26, z: 1.6, heading: -Math.PI / 2 }],
    camera: { yaw: Math.PI / 2, pitch: 0.16, distance: 3.8, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 1.18, saturation: 1.08, shadowTint: [0.9, 0.97, 1.12], lightTint: [1.05, 0.99, 0.93] },
  };
}
