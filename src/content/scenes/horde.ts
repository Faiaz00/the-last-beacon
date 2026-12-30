import { smooth, TAU } from '../../core/math';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { barrel, barricade, basket, bucket, campFire, cart, clothLine, felt, hearth, log, rag, sheaf, spearRack, table, target, warDrum } from '../details';
import type { Dressing } from '../dressing';
import { bannerCloth, bannerPole, crate, fence, FIELD_GRASS, landNoise, PAMPAS, PINE, rock } from '../kit';
import { post, saddles } from '../stone';

/** The three heaps of saddles and hay, and how they lie. */
export const TACK = [[-13.2, 7.8, 0.5], [13.4, 3.4, -0.4], [6.6, -16.4, 0.2]] as const;
const TENTS = [[-10.6, 15.4, 2.6, 2.6], [9.8, 14.6, -2.6, 2.5], [-17.4, -1.8, 1.4, 2.7], [18.6, -4.6, -1.6, 2.6], [-19, -13.4, 1.1, 2.6], [15, -13, -0.8, 2.5]] as const;
const BANNERS = [[-4.4, -11.8], [4.4, -11.8], [-3.6, 11.4], [3.6, 11.4]] as const;
const FIRES = [[-7.4, 1.8, 1.2], [7.4, -2.4, 1.2], [0.8, 16, 0.95], [-9.8, -8.8, 0.95]] as const;

/** A town of felt that can be folded up in one morning. Tonight nobody means to fold it. */
export function horde(): SceneDef {
  const n = landNoise(467);
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    const roll = 8 + n(x, z, 24, 3) * 2.4 * smooth(9, 24, d) + n(x, z, 6, 2) * 0.14;
    return roll + smooth(30, 80, d) * (6 + 16 * n(x, z, 40, 3)) + smooth(110, 420, d) * 90 * Math.max(0, n(x, z, 300, 4) + 0.15);
  };
  const trail = (x: number, z: number): number => Math.min(Math.abs(x - Math.sin(z * 0.2) * 1.2) + smooth(2, -3, z) * 30, Math.abs((x * 0.77 - z * 0.64)) + smooth(-3, 2, z + x * 0.2) * 30);
  return {
    title: 'The camp of nine tails', seed: 103, mood: 'moon', sun: { height: 31, azimuth: 148 }, clouds: { cover: 0.5, shadow: 0.35 },
    fog: [0.0034, 0.008, 7.4, 0.24], wind: { angle: -2.1, strength: 1.25 },
    terrain: {
      height,
      splat: (x, z) => {
        const ring = 1 - smooth(6.4, 9.4, Math.hypot(x, z + 3) + n(x, z, 6, 2) * 3);
        const p = Math.max(ring * 0.92, 1 - smooth(1.1, 2.3, trail(x, z) + n(x, z, 7, 2)));
        const patch = smooth(-0.1, 0.2, n(x, z, 13, 3));
        return { grass: (1 - p) * 0.95, path: p, sand: 0, tall: (1 - p) * patch * smooth(19, 25, Math.hypot(x, z)) * 0.85 };
      },
      colors: { earth: 0x2c2a28, grass: 0x36472e, path: 0x4c4238, sand: 0x6a6454, rock: 0x565c66 }, wetLine: -9,
    },
    grass: [...PAMPAS(0x2c3630, 0x93a6a4), ...FIELD_GRASS(0x233026, 0x7c987c, 0.44)],
    trees: {
      kinds: { pine: PINE },
      spots: (_, rng) => {
        const out: TreeSpot[] = [{ x: -23, z: 14, kind: 'pine', scale: 1.1 }, { x: 25, z: 9, kind: 'pine', scale: 1.05 }];
        for (let i = 0; i < 160 && out.length < 40; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(34, 82);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
          if (trail(x, z) > 6) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.35), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      for (const [x, z, t, r] of TENTS) felt(b, solids, x, h(x, z), z, t, r, 0xcfc4ac);
      // The one in the middle belongs to the banner, not to a man.
      felt(b, solids, 0, h(0, -20.4), -20.4, 0, 3.9, 0xe0d8c4);
      for (const [x, z, t] of TACK) saddles(b, solids, x, h(x, z), z, t, rng);
      for (const [x, z] of BANNERS) bannerPole(b, solids, x, h(x, z), z);
      for (const [x, z, r] of [[-22, 5.6, 1.1], [22.4, -10.8, 1.2], [-6.4, 20.6, 0.8], [20.6, 17.4, 1]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x565c66, 0.3, solids);
    },
    cloth: (b, h) => {
      for (const [x, z] of BANNERS) bannerCloth(b, x, h(x, z), z, 0x2f4fa0, 0xe0b24a);
    },
    fires: (h) => TACK.map(([x, z], i) => ({
      work: i, x, y: h(x, z) + 0.4, z, radius: 1.35, height: 3.4, letter: 0.29, flames: 220, smoke: 80, embers: 100,
      light: { power: 10, reach: 26, falloff: 0.06, color: [1, 0.44, 0.13] as [number, number, number], lift: 0.6 },
    })),
    fireflies: [{ x: -18, z: 10, radius: 6, count: 16 }],
    actors: [{ who: 'toma', x: 0, z: 22, heading: Math.PI }],
    camera: { yaw: 0, pitch: 0.16, distance: 3.9, fov: 61, side: 0.6, up: 0.3 },
    look: { exposure: 2.5, saturation: 1.16, ink: 2.1, shadowTint: [0.86, 0.94, 1.2], lightTint: [1.02, 1, 1] },
  };
}

/** Everything a hundred riders carry, laid out as if they owned the hill. */
export const HORDE: Dressing = {
  props: (b, h, rng, solids) => {
    for (const [x, z] of FIRES) hearth(b, x, z, h, rng);
    // The pens. The horses are down at the stream until morning.
    fence(b, -24.4, 0.6, -24, 11.4, h, rng, solids);
    fence(b, -24, 11.4, -17.4, 13.4, h, rng, solids);
    fence(b, 21.6, 1.8, 24.6, 12.4, h, rng, solids);
    for (const [x, z] of [[-20.6, 8.6], [-19.4, 10.2], [-21.4, 4], [20.4, 8.2], [21.4, 6], [19, 10.6], [9, -17.2], [4, -17.4]] as const) sheaf(b, x, h(x, z), z, 1.05);
    for (const [x, z] of [[-18.6, 6.6], [-18.2, 7.4]] as const) bucket(b, x, h(x, z), z);
    for (const [x, z, t] of [[-6, 3.2, 0.9], [-9, 0.4, -0.4], [6, -1.2, 0.8], [8.8, -3.8, -0.6], [2.6, 16.6, 1.3], [-10.8, -7.2, 0.4]] as const) log(b, solids, x, h(x, z), z, t, 1.8, 0.2, rng, false);
    for (const [x, z, t, s] of [[-7.6, 10.6, 0.5, 1], [10.6, 8.6, -0.6, 1], [-8, -16.4, 0.2, 0]] as const) spearRack(b, solids, x, h(x, z), z, t, 2.2, !!s);
    for (const [x, z, s] of [[-6.2, -10.8, 1.3], [6.2, -10.8, 1.3]] as const) warDrum(b, solids, x, h(x, z), z, x < 0 ? 0.5 : -0.5, s);
    post(b, solids, -10.4, h(-10.4, 12.6), 12.6, 2.6);
    post(b, solids, -15.4, h(-15.4, 3.2), 3.2, 2.5);
    table(b, solids, 11, h(11, 0), 0, 0.3);
    table(b, solids, -12.6, h(-12.6, 2.4), 2.4, -0.3);
    cart(b, solids, 16.6, h(16.6, 11.8), 11.8, 0.9, { load: 'straw' });
    cart(b, solids, -17, h(-17, -8.4), -8.4, -0.5, { load: 'crates' });
    target(b, solids, -21.4, h(-21.4, -5.6), -5.6, 1.4, rng);
    target(b, solids, -21, h(-21, -8), -8, 1.3, rng);
    for (const [x, z, t, k, y] of [[12.4, -9.8, 0.3, 0.46, 0.82], [13.4, -9.4, -0.1, 0.4, 0.7], [-14.6, -10.6, 0.6, 0.46, 0.82]] as const) crate(b, solids, x, h(x, z), z, t, k, y);
    for (const [x, z] of [[-8.4, 13], [7.6, 13], [12.2, -11], [-15.2, 1.6]] as const) barrel(b, solids, x, h(x, z), z);
    for (const [x, z, c] of [[10.2, 1.4, 0xb8452c], [-11.6, 3.6, 0xd8c890]] as const) basket(b, x, h(x, z), z, rng, c);
    for (const [x, z, t, l] of [[-5.6, 25.4, 0.3, 3], [5.6, 25.4, -0.3, 3], [-24, -14, 0.9, 3], [22.6, 14.6, 0.6, 2.8]] as const) barricade(b, solids, x, h(x, z), z, t, l, rng);
  },
  cloth: (b, h, rng) => {
    clothLine(b, -3.6, h(-3.6, 11.4) + 3.6, 11.4, 3.6, h(3.6, 11.4) + 3.6, 11.4, 'flags', rng, [0x2f4fa0, 0xe0b24a, 0xe8e0cc]);
    clothLine(b, -4.4, h(-4.4, -11.8) + 3.6, -11.8, 4.4, h(4.4, -11.8) + 3.6, -11.8, 'strips', rng, [0xe8e0cc, 0x1a1614]);
    clothLine(b, -10.4, h(-10.4, 12.6) + 2.5, 12.6, -15.4, h(-15.4, 3.2) + 2.4, 3.2, 'washing', rng, [0x8a4a30, 0xe8e0cc, 0x2f4fa0]);
    for (const [x, z, c] of [[-7.6, 6.2, 0x2f4fa0], [9.4, 5.4, 0x2f4fa0], [-15.8, 11, 0xe0b24a], [17.4, -9.2, 0x2f4fa0], [1.4, 20.4, 0xe0b24a]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 3);
  },
  fires: (h) => FIRES.map(([x, z, tall]) => campFire(x, z, h, tall)),
  flora: [{ kind: 'thistle', count: 120, on: 'grass', group: 5 }, { kind: 'daisy', count: 150, on: 'grass', group: 7 }, { kind: 'heather', count: 100, on: 'edge', group: 6 }, { kind: 'pineShrub', count: 24, on: 'grass' }, { kind: 'litter', count: 70, on: 'open', group: 5 }],
  life: [{ kind: 'moth', x: -7, z: 2, r: 3, count: 12 }, { kind: 'moth', x: 7, z: -2, r: 3, count: 12 }, { kind: 'crow', x: 0, z: -14, r: 4, count: 5 }],
};
