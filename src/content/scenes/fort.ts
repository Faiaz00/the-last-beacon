import { lerp, smooth, TAU } from '../../core/math';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { arrows, barrel, barricade, campFire, cart, grave, hearth, jar, log, rag, spearRack, stump, table, warDrum, woodpile } from '../details';
import type { Dressing } from '../dressing';
import { bannerCloth, bannerPole, crate, FIELD_GRASS, gate, landNoise, MAPLE, PAMPAS, PINE, rock } from '../kit';
import { rampart, thrower } from '../stone';

/** The two machines, and which way they throw. */
export const THROWERS = [[-6.4, -9.8, 2.2], [7.2, 9.4, 1.9]] as const;
const BANNERS = [[-14.2, 10.4], [-14.2, 1.8], [14.2, -5.8], [14.2, 4.4]] as const;
const FIRES = [[-4.6, 4.6], [5.4, -9.4], [-21.6, 4.6]] as const;
const road = (x: number): number => 3.4 - x * 0.24 + Math.sin(x * 0.2) * 1.1;

/** What is left of the fort in the pass. Every wall in it has been taken by somebody. */
export function fort(): SceneDef {
  const n = landNoise(433);
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    const court = 1 - smooth(16, 22, d);
    const open = 6 + n(x, z, 15, 3) * 2 - smooth(17, 34, d) * 2.2 + n(x, z, 4, 2) * 0.14;
    const off = Math.abs(z - road(x)) - 5.6;
    const hills = smooth(3, 26, off + n(x, z, 14, 2) * 5) * smooth(19, 32, d) * (12 + 11 * n(x, z, 30, 3));
    const far = smooth(70, 300, d) * 70 * Math.max(0, n(x, z, 220, 4) + 0.15);
    return lerp(open, 6 + n(x, z, 6, 2) * 0.12, court) + hills + far;
  };
  return {
    title: 'The broken fort', seed: 97, mood: 'sunset', sun: { height: 13, azimuth: 262 }, clouds: { cover: 0.66, shadow: 0.35 },
    fog: [0.0044, 0.009, 5, 0.14], wind: { angle: 0.5, strength: 1.3 },
    terrain: {
      height,
      splat: (x, z) => {
        const d = Math.hypot(x, z);
        const yard = 1 - smooth(9.5, 13.5, d + n(x, z, 6, 2) * 4);
        const trail = 1 - smooth(1.2, 2.4, Math.abs(z - road(x)) + n(x, z, 7, 2));
        const p = Math.max(yard * 0.9, trail);
        const patch = smooth(-0.1, 0.2, n(x, z, 12, 3));
        return { grass: (1 - p) * 0.95, path: p, sand: 0, tall: (1 - p) * patch * smooth(12, 17, d) * 0.75 };
      },
      colors: { earth: 0x43352c, grass: 0x6a5a34, path: 0x6e5a48, sand: 0x8a7658, rock: 0x716a62 }, wetLine: -9,
    },
    grass: [...PAMPAS(0x5a4a30, 0xe0a868), ...FIELD_GRASS(0x4a4526, 0xb89a58, 0.4)],
    trees: {
      kinds: { maple: MAPLE([0xc8401c, 0xb0341a, 0xd9701f]), pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [{ x: -19, z: 14.6, kind: 'maple', scale: 1.1 }, { x: 19.4, z: -14, kind: 'maple', scale: 1.15 }, { x: -8.6, z: -21, kind: 'pine', scale: 1.05 }, { x: 4, z: 23, kind: 'pine', scale: 1.1 }];
        for (let i = 0; i < 200 && out.length < 46; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(25, 72);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
          if (Math.abs(z - road(x)) > 7) out.push({ x, z, kind: rng.next() < 0.45 ? 'maple' : 'pine', scale: rng.range(0.8, 1.3), far: true });
        }
        return out.filter((t) => h(t.x, t.z) < 30);
      },
    },
    leaves: { count: 240, size: 0.1 },
    props: (b, h, rng, solids) => {
      // Four walls with a gate in the west and one in the east. The north one has a hole in it.
      rampart(b, solids, -15.4, 14, -15.4, 9.6, h, 3.6, 0.25, rng);
      rampart(b, solids, -15.4, 3, -15.4, -13.6, h, 3.6, 0.45, rng);
      rampart(b, solids, -14.6, -14.2, -2.6, -14.2, h, 3.6, 0.5, rng);
      rampart(b, solids, 3.6, -14.2, 14.6, -14.2, h, 3.6, 0.35, rng);
      rampart(b, solids, 15.4, -13.6, 15.4, -4.6, h, 3.6, 0.4, rng);
      rampart(b, solids, 15.4, 2.8, 15.4, 6.2, h, 3.6, 0.3, rng);
      rampart(b, solids, -14.6, 14.6, 8.4, 14.6, h, 3.6, 0.55, rng);
      gate(b, solids, -15.4, h(-15.4, 6.3), 6.3, Math.PI / 2, 2.4, 4.4, 0x5a3a24);
      gate(b, solids, 15.4, h(15.4, -0.9), -0.9, Math.PI / 2, 2.6, 4.6, 0x5a3a24);
      for (const [x, z, t] of THROWERS) thrower(b, solids, x, h(x, z), z, t);
      for (const [x, z] of BANNERS) bannerPole(b, solids, x, h(x, z), z);
      for (const [x, z, r] of [[-20.4, -1.6, 1.1], [20.6, 5.4, 1.3], [1.2, -17.4, 1], [-1.8, -15.8, 0.6], [2.6, -15.4, 0.5], [22, -9.6, 0.8], [-23.6, 12.4, 1.2]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x716a62, 0.4, solids);
    },
    cloth: (b, h) => {
      for (const [x, z] of BANNERS) bannerCloth(b, x, h(x, z), z, 0x55663a, 0xc99a40);
    },
    fires: (h) => THROWERS.map(([x, z], i) => ({
      work: i, x, y: h(x, z) + 0.6, z, radius: 1.5, height: 3.8, letter: 0.3, flames: 230, smoke: 90, embers: 110,
      light: { power: 11, reach: 30, falloff: 0.05, color: [1, 0.44, 0.13] as [number, number, number], lift: 0.6 },
    })),
    birds: [{ x: 0, y: 30, z: -50, count: 12 }],
    actors: [{ who: 'toma', x: -23, z: road(-23), heading: Math.PI / 2 }],
    camera: { yaw: -Math.PI / 2, pitch: 0.16, distance: 3.9, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 1.42, shafts: 0.08, saturation: 1.12, bloom: 1, shadowTint: [0.92, 0.92, 1.16], lightTint: [1.05, 0.99, 0.93] },
  };
}

/** The camp they made between the walls, and what the last three sieges left. */
export const FORT: Dressing = {
  room: [[-21.6, 4.6, 3]],
  props: (b, h, rng, solids) => {
    for (const [x, z] of FIRES) hearth(b, x, z, h, rng);
    log(b, solids, -6, h(-6, 6.2), 6.2, 0.7, 2, 0.22, rng, false);
    log(b, solids, 3.8, h(3.8, -10.6), -10.6, -0.4, 1.8, 0.2, rng, false);
    // Stones for the throwers, squared so that they fly straight.
    for (const [x, z] of [[-9.8, -8.4], [-10.4, -9.2], [-9.7, -9.5], [10.6, 7.6], [11.3, 8.3], [10.5, 8.7], [11, 7.2]] as const) rock(b, x, h(x, z) + 0.12, z, 0.34, rng, 0x8b877c, 0);
    rock(b, -10, h(-10, -9) + 0.6, -9, 0.32, rng, 0x8b877c, 0);
    woodpile(b, solids, 12.6, h(12.6, 11.8), 11.8, 0.1, 2.4, 5, rng);
    for (const [x, z, t, k, y] of [[-12.6, -4.4, 0.2, 0.48, 0.85], [-12.4, -5.6, -0.2, 0.42, 0.75], [12.4, -11.6, 0.5, 0.5, 0.9], [11.2, -12.2, 0.1, 0.42, 0.75]] as const) crate(b, solids, x, h(x, z), z, t, k, y);
    for (const [x, z] of [[-12.8, -7], [9.8, -12.2], [-9.2, 12.4], [-8.2, 12.8]] as const) barrel(b, solids, x, h(x, z), z);
    for (const [x, z, s] of [[-3, 12.6, 1], [-2.2, 12.9, 0.8]] as const) jar(b, solids, x, h(x, z), z, s, 0x6a4a3a);
    spearRack(b, solids, -12.6, h(-12.6, 10.8), 10.8, 1.1, 2.2, true);
    spearRack(b, solids, 12.6, h(12.6, -8.6), -8.6, -1.4, 2.2, true);
    warDrum(b, solids, 12.4, h(12.4, 3.8), 3.8, -1.6, 1.2);
    table(b, solids, -0.6, h(-0.6, 9.8), 9.8, 0.2);
    cart(b, solids, -20.6, h(-20.6, 1.4), 1.4, 0.7, { broken: true });
    cart(b, solids, 3.4, h(3.4, 12), 12, -0.5, { load: 'crates' });
    for (const [x, z, t, l] of [[-19.6, 13.4, 0.9, 2.8], [19.4, 1.8, -1.2, 2.8], [0.4, -13, 0.1, 3]] as const) barricade(b, solids, x, h(x, z), z, t, l, rng);
    for (const [x, z, t, k] of [[22.6, 9.6, 0.2, 1], [24, 10.4, 0.1, 0], [23, 11.6, -0.2, 1], [25, 12, 0, 1], [24.4, 8.6, 0.1, 0]] as const) grave(b, x, h(x, z), z, t, { helmet: !!k });
    stump(b, solids, 9.4, h(9.4, 12.2), 12.2, 0.34, true);
    arrows(b, -17.6, 6, 3.5, 16, h, rng, 0.8);
    arrows(b, 0, 0, 7, 14, h, rng, -0.4);
  },
  cloth: (b, h) => {
    for (const [x, z, c] of [[-22.4, 3.2, 0x55663a], [18.4, -4.4, 0x7a1f1a], [21, 12.6, 0xe8e0cc], [-11.4, 13, 0x55663a], [2.2, -13, 0x7a1f1a]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 2.8);
  },
  fires: (h) => FIRES.map(([x, z]) => campFire(x, z, h)),
  flora: [{ kind: 'thistle', count: 140, on: 'grass', group: 5 }, { kind: 'heather', count: 130, on: 'edge', group: 6 }, { kind: 'autumnShrub', count: 34, on: 'grass' }, { kind: 'daisy', count: 60, on: 'grass', group: 6 }, { kind: 'litter', count: 90, on: 'open', group: 5 }],
  life: [{ kind: 'crow', x: 4, z: -4, r: 6, count: 8 }, { kind: 'crow', x: 23, z: 10, r: 3, count: 4 }, { kind: 'sparrow', x: -9, z: 9, r: 4, count: 7 }],
};
