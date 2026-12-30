import { nearestOnSegment, smooth, TAU } from '../../core/math';
import type { SceneDef } from '../../world/scene';
import type { TreeSpot } from '../../world/trees';
import { barrel, basket, cage, campFire, clothLine, hearth, jar, jetty, lampPost, log, rag, table } from '../details';
import type { Dressing } from '../dressing';
import { boat, crate, FIELD_GRASS, landNoise, PINE, rock } from '../kit';
import { arch, pillar, post } from '../stone';

const DARK = 0x5a696e;
/** Where the diver sits, and which way the door looks. */
export const DIVER = [-13.6, -4.6, 0] as const;
/** Columns that arrows break on. */
const COLUMNS = [[-7.4, 3.6, 0.95, 9.5], [0.6, -3.4, 1.05, 10.5], [-8.6, -10.8, 0.9, 9], [1.4, -14.6, 0.85, 8.4], [3.4, 7.6, 0.8, 8.8]] as const;
const FIRES = [[-3.2, 9.6], [-11.8, -13.4]] as const;
const way = (z: number): number => Math.sin(z * 0.16) * 2.6;

/** A cave whose roof fell into the sea long ago. The light comes down in one piece, and the water keeps it. */
export function cave(): SceneDef {
  const n = landNoise(401);
  /** The lagoon: 0 dry, 1 deep. */
  const pool = (x: number, z: number): number => Math.max(1 - smooth(0.54, 1.12, Math.hypot((x - 12.5) / 9.5, (z + 3) / 14) + n(x, z, 7, 2) * 0.3), smooth(14, 19, x) * (1 - smooth(3.6, 8.8, Math.abs(z + 3))));
  const height = (x: number, z: number): number => {
    const shelf = 1.1 + n(x, z, 8, 2) * 0.42;
    const wet = pool(x, z);
    let off = Math.hypot(x * 0.94, z + 3) - 20.5 - n(x, z, 13, 2) * 5;
    if (z > 8) off = Math.min(off, Math.abs(x - way(z)) - 4 - smooth(30, 42, z) * 20);
    off = Math.min(off, nearestOnSegment(x, z, -12, -16.5, -60, -16.5).d - 3.9 - smooth(-32, -46, x) * 14);
    if (x > 10) off = Math.min(off, Math.abs(z + 3) - 7.5 - smooth(26, 60, x) * 60);
    const up = smooth(0, 5.6, off + n(x, z, 4, 2) * 1.6) * (13 + 7 * n(x, z, 20, 3) + 7 * smooth(4, 40, off));
    // The rock broke off in steps, and each step kept a ledge.
    const step = up / 3.4 + n(x, z, 11, 2) * 0.5 * smooth(1, 4, up);
    const wall = up < 1.2 ? up : Math.max(1.2, up + (smooth(0.42, 1, step - Math.floor(step)) - (step - Math.floor(step))) * 2.6);
    const sea = smooth(30, 52, x);
    return (shelf * (1 - wet) - 1.9 * wet) * (1 - sea) - 4 * sea + wall;
  };
  return {
    title: 'The drowned cave', seed: 83, mood: 'day', sun: { height: 52, azimuth: 96 }, clouds: { cover: 0.4, shadow: 0.25 },
    fog: [0.0075, 0.016, 1.2, 0.2], wind: { angle: -1.4, strength: 0.6 },
    terrain: {
      height,
      splat: (x, z) => {
        const h = height(x, z);
        const beach = 1 - smooth(0.7, 1.15, h + n(x, z, 5, 2) * 0.3);
        const trail = 1 - smooth(1, 2.2, Math.min(Math.abs(x - way(z)) + smooth(6, 2, z) * 9, nearestOnSegment(x, z, -30, -16.5, -5, -9).d, nearestOnSegment(x, z, -5, -9, way(8), 8).d) + n(x, z, 6, 2));
        const p = trail * (1 - beach) * (1 - smooth(2.4, 3.6, h));
        const moss = smooth(-0.04, 0.2, n(x, z, 7, 3));
        return { grass: (1 - beach) * (1 - p) * moss * 0.8, path: p, sand: Math.max(beach, (1 - moss) * 0.45 * (1 - p)), tall: 0 };
      },
      colors: { earth: 0x3a4038, grass: 0x3a5a3c, path: 0x6c6a5c, sand: 0x9a9a86, rock: DARK }, wetLine: 0.55,
    },
    grass: FIELD_GRASS(0x24442e, 0x7ab07a, 0.3),
    water: { level: 0, speed: 0.55, drift: { x: -1, z: 0.3 }, shallow: 0x38b0a4, deep: 0x0c4a5e, streaks: 210, ripple: 0.75 },
    trees: {
      kinds: { pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [];
        for (let i = 0; i < 220 && out.length < 40; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(27, 62);
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d - 3];
          if (h(x, z) > 12) out.push({ x, z, kind: 'pine', scale: rng.range(0.75, 1.2), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      arch(b, h, [-22, 9.5, 11.5], [20.5, 10.5, 15], 5.5, 2.1, rng, 0x5a656a);
      arch(b, h, [-21.5, 10, -6], [5, 11.5, -24], 5.6, 1.8, rng, 0x525d62);
      arch(b, h, [17.5, 9, 11], [21, 9.5, -17.5], 6.4, 2, rng, 0x5e696c);
      for (const [x, z, r, tall] of COLUMNS) pillar(b, solids, x, h(x, z), z, r, tall, rng, 0x626d70);
      for (const [x, z, r] of [[-15.4, 6.8, 1.3], [-13.8, 8.4, 0.7], [5.8, -17.6, 1.2], [-3.8, -18.6, 1], [-18, -9.2, 0.9], [15.6, -14.4, 1.4], [17.4, 8.4, 1.5], [9.4, -1.2, 0.9], [12.6, -6.4, 0.7], [18.6, -2, 1.1]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x59646a, 0.7, solids);
      cage(b, solids, DIVER[0], h(DIVER[0], DIVER[1]), DIVER[1], DIVER[2]);
    },
    fireflies: [{ x: 11, z: -3, radius: 8, count: 34 }],
    birds: [{ x: 6, y: 24, z: -4, count: 8 }],
    actors: [{ who: 'toma', x: way(25), z: 25, heading: Math.PI }],
    camera: { yaw: 0, pitch: 0.15, distance: 3.9, fov: 62, side: 0.6, up: 0.3 },
    look: { exposure: 1.32, shafts: 0.2, saturation: 1.2, shadowTint: [0.8, 1.02, 1.16], lightTint: [1.02, 1.04, 0.95] },
  };
}

const LANTERN = [0xffb860, 0xff9a4a, 0xffc878];
/** What smugglers need: everything that belonged to somebody else. */
export const CAVE: Dressing = {
  props: (b, h, rng, solids) => {
    jetty(b, solids, 6.2, 0.75, 1.8, Math.PI / 2, 8, 1, rng);
    boat(b, solids, 12.4, -0.24, 4.6, 0.5, 4.4, 0.03);
    boat(b, solids, 9.6, -0.24, -7.6, 1.9, 4.6, 0.04);
    boat(b, solids, -1.4, h(-1.4, 12.6) + 0.1, 12.6, 1.1, 4.2, 0.12);
    for (const [x, z] of FIRES) hearth(b, x, z, h, rng);
    log(b, solids, -5.1, h(-5.1, 9), 9, 0.2, 1.8, 0.2, rng);
    log(b, solids, -12.2, h(-12.2, -11.6), -11.6, 1.5, 1.8, 0.2, rng);
    for (const [x, z, t, k, y] of [[-15, 1.6, 0.3, 0.5, 0.9], [-14.2, 2.7, -0.2, 0.42, 0.75], [-15.2, 2.9, 0.1, 0.4, 0.7], [2.6, 1.4, 0.5, 0.45, 0.8], [3.4, 0.4, 0.1, 0.4, 0.7], [-5.6, -14.8, 0.7, 0.5, 0.9], [-4.6, -15.6, 0.2, 0.42, 0.75]] as const) crate(b, solids, x, h(x, z), z, t, k, y);
    for (const [x, z] of [[-13.4, 0.8], [-13, -0.2], [3.2, 3.6], [-6.8, -15.4]] as const) barrel(b, solids, x, h(x, z), z, { scale: 0.92 });
    for (const [x, z, s] of [[-11.8, -1.8, 1], [-11.2, -2.6, 0.8], [1.6, 11, 0.9]] as const) jar(b, solids, x, h(x, z), z, s, 0x3a5a62);
    for (const [x, z, c] of [[-10.6, 7.6, 0xb8c4cc], [2.2, 4.6, 0xd8d0b8], [-10, -14.8, 0xb8c4cc]] as const) basket(b, x, h(x, z), z, rng, c);
    post(b, solids, -13.6, h(-13.6, 5.8), 5.8, 2.7);
    table(b, solids, -9.6, h(-9.6, -6.4), -6.4, 0.5);
    for (const [x, z, t] of [[4.6, 0.2, 0], [4.6, 3.4, 0], [way(20) - 2.4, 20, 0], [way(14) + 2.4, 14, Math.PI], [-17.6, -14.2, 1.5]] as const) lampPost(b, solids, x, h(x, z), z, t);
  },
  cloth: (b, h, rng) => {
    clothLine(b, -7.4, h(-7.4, 3.6) + 3.4, 3.6, 0.6, h(0.6, -3.4) + 3.6, -3.4, 'lanterns', rng, LANTERN);
    clothLine(b, -7.4, h(-7.4, 3.6) + 3, 3.6, -13.6, h(-13.6, 5.8) + 2.6, 5.8, 'net', rng, [0x9a8a5c]);
    clothLine(b, 0.6, h(0.6, -3.4) + 3.2, -3.4, 1.4, h(1.4, -14.6) + 3.2, -14.6, 'washing', rng, [0xe0e4e0, 0xe06a3c, 0x5d7f8c]);
    for (const [x, z, c] of [[-6, 6, 0xe06a3c], [5, -12, 0x5d7f8c], [-16.6, -13.2, 0xe06a3c]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 2.8);
  },
  fires: (h) => FIRES.map(([x, z]) => campFire(x, z, h)),
  flora: [{ kind: 'fern', count: 170, on: 'grass', group: 6 }, { kind: 'fern', count: 90, on: 'edge', group: 5 }, { kind: 'reed', count: 70, on: 'edge', group: 8, at: [6, 4, 12] }, { kind: 'bell', count: 70, on: 'grass', group: 6 }, { kind: 'butterbur', count: 40, on: 'edge', group: 4 }],
  life: [{ kind: 'fish', x: 12, z: -3, r: 6, count: 14 }, { kind: 'gull', x: 14, z: 2, r: 7, count: 7 }, { kind: 'moth', x: -3, z: 0, r: 5, count: 14 }],
  falls: [{ x: -15.8, z: 9.2, top: 11.5, foot: 1.15, half: 1, turn: 1.9, count: 520, ledges: [0.36, 0.7] }],
};
