import * as THREE from 'three';
import { clamp, lerp, smooth, TAU } from '../core/math';
import { Mat } from '../materials/table';
import type { SceneDef } from '../world/scene';
import type { TreeSpot } from '../world/trees';
import { riverAt, smoothRiver, type Obstacle, type RiverPoint } from '../world/water';
import { bluff } from './details';
import { beacon, fence, FIELD_GRASS, house, landNoise, MAPLE, PAMPAS, PINE, rock } from './kit';

/** Shot 1: the ridge above the coast at sunset. The camera looks along -z, into the sun. */
export function ridge(): SceneDef {
  const n = landNoise(11);
  const crest = (z: number): number => Math.sin(z * 0.021) * 11 + Math.sin(z * 0.05 + 1) * 3;
  const height = (x: number, z: number): number => {
    const off = Math.abs(x - crest(z));
    const spine = 46 * Math.exp(-((off / 62) ** 2)) + 5 * Math.exp(-((off / 13) ** 2));
    const along = -smooth(30, 230, -z) * 34;
    const far = smooth(240, 900, Math.hypot(x, z)) * (90 * Math.max(0, n(x, z, 760, 5) + 0.02) ** 1.15 * 2.4);
    return spine + along + n(x, z, 34, 4) * 5.5 * smooth(6, 40, off) + n(x, z, 9, 2) * 0.55 + far;
  };
  return {
    title: 'Pampas ridge, sunset', seed: 1, mood: 'sunset', sun: { height: 9, azimuth: 197 }, clouds: { cover: 0.47, shadow: 0.35 },
    fog: [0.0021, 0.0032, 18, 0.05], wind: { angle: 0.35, strength: 1.05 },
    terrain: {
      height,
      splat: (x, z) => {
        const p = Math.abs(x - crest(z) + Math.sin(z * 0.3) * 0.4);
        const path = 1 - smooth(0.55, 1.15, p);
        return { grass: 0.95 * (1 - path), path, sand: 0, tall: smooth(1.3, 2.6, p) * (0.45 + 0.5 * smooth(-0.1, 0.25, n(x, z, 21, 3))) };
      },
      colors: { earth: 0x4c3a28, grass: 0x6f5a2c, path: 0x8a6a48, sand: 0xa58a60, rock: 0x6a5c54 },
    },
    grass: [...PAMPAS(0x6e5526, 0xf3dca6), ...FIELD_GRASS(0x5a4a22, 0xd9b765, 0.45)],
    trees: {
      kinds: { pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [{ x: -9.5, z: -17, kind: 'pine', scale: 1.05 }, { x: 13, z: -33, kind: 'pine', scale: 1.1 }];
        for (let i = 0; i < 34; i++) {
          const z = rng.range(-120, -30);
          const x = crest(z) + (rng.next() < 0.5 ? -1 : 1) * rng.range(22, 90);
          if (h(x, z) > 3) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.3), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      for (const [x, z, r] of [[-3.2, -5.5, 0.55], [2.9, -9, 0.8], [-5.8, -11, 1.2], [4.8, -3.5, 0.4], [3.6, -16, 1.1]] as const) rock(b, x + crest(z), h(x + crest(z), z) + r * 0.1, z, r, rng, 0x82746a, 0.2, solids);
    },
    birds: [{ x: 20, y: 74, z: -190, count: 16 }, { x: -60, y: 90, z: -260, count: 11 }],
    actors: [{ who: 'toma', x: crest(0), z: 0, heading: Math.PI + 0.06, pose: 'stand' }],
    camera: { yaw: -0.12, pitch: 0.1, distance: 3.6, fov: 60, side: 0.55, up: 0.25 },
    look: { exposure: 0.95, shafts: 0.05, saturation: 1.12, shadowTint: [0.88, 0.92, 1.2], lightTint: [1.05, 0.99, 0.9] },
  };
}

/** Shot 3: a duel in the shallows under a full moon. */
export function moonwater(): SceneDef {
  const n = landNoise(33);
  const height = (x: number, z: number): number => {
    const shore = z + 15 + Math.sin(x * 0.09) * 4 + n(x, z, 24, 3) * 4;
    const back = smooth(0, -16, shore);
    const bed = -0.09 + n(x, z, 6, 3) * 0.1 - smooth(7, 30, z) * 1.2;
    const hill = smooth(-14, -150, z) * (7 + 26 * Math.max(0, n(x, z, 90, 4) + 0.1)) * (0.35 + 0.65 * smooth(4, 50, Math.abs(x + 8)));
    const far = smooth(180, 700, Math.hypot(x, z)) * 95 * Math.max(0, n(x, z, 520, 5) + 0.1);
    return lerp(bed, 0.55 + n(x, z, 11, 3) * 0.7, back) + hill + far;
  };
  return {
    title: 'Moonlit shallows', seed: 3, mood: 'moon', sun: { height: 12.5, azimuth: 203 }, clouds: { cover: 0.52, shadow: 0.35 },
    fog: [0.0042, 0.013, 0.3, 0.32], wind: { angle: 2.7, strength: 0.75 },
    terrain: {
      height,
      splat: (x, z) => {
        const h = height(x, z);
        const g = smooth(0.35, 0.9, h);
        return { grass: g * 0.9, path: 0, sand: 1 - g, tall: smooth(0.28, 0.6, h) * smooth(2.2, 0.9, h) * 0.75 };
      },
      colors: { earth: 0x2f3324, grass: 0x33442c, path: 0x4c4436, sand: 0x6d6a5e, rock: 0x5e6470 }, wetLine: 0.12,
    },
    grass: [...PAMPAS(0x2c3a30, 0x9fb0b4), ...FIELD_GRASS(0x24332a, 0x7f9a86, 0.4)],
    water: { level: 0, speed: 0.4, drift: { x: 1, z: 0.25 }, shallow: 0x24353a, deep: 0x081019, streaks: 190, ripple: 0.42 },
    trees: {
      kinds: { pine: PINE },
      spots: (h, rng) => {
        const out: TreeSpot[] = [{ x: -20, z: -19, kind: 'pine', scale: 1.1 }, { x: -26, z: -25, kind: 'pine', scale: 1.25 }, { x: 15, z: -20, kind: 'pine', scale: 1.1 }, { x: 23, z: -26, kind: 'pine' }];
        for (let i = 0; i < 55; i++) {
          const x = rng.range(-85, 85);
          const z = rng.range(-110, -34);
          if (h(x, z) > 1 && Math.abs(x + 12) > 16) out.push({ x, z, kind: 'pine', scale: rng.range(0.8, 1.4), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      for (const [x, z, r] of [[-9.2, -3.5, 0.6], [-10.3, -4.2, 0.35], [5.4, -8, 0.9], [6.7, -7, 0.45], [-15, -9, 1.3], [3.2, 5.5, 0.4]] as const) rock(b, x, h(x, z) + r * 0.25, z, r, rng, 0x6b7280, 0.3, solids);
      for (const [x, z] of [[-6.2, -15.5], [8.6, -16.2]] as const) {
        const y = h(x, z);
        b.tube([{ c: new THREE.Vector3(x, y - 0.3, z), rx: 0.05, rz: 0.05 }, { c: new THREE.Vector3(x, y + 1.75, z), rx: 0.045, rz: 0.045 }], { color: 0x5a4230, mat: Mat.wood }, { sides: 6 });
        b.tube([{ c: new THREE.Vector3(x, y + 1.7, z), rx: 0.08, rz: 0.08 }, { c: new THREE.Vector3(x, y + 1.95, z), rx: 0.19, rz: 0.19 }], { color: 0x2c2620, mat: Mat.steel, gloss: 0.3 }, { sides: 8 });
      }
    },
    fires: (h) => ([[-6.2, -15.5], [8.6, -16.2]] as const).map(([x, z]) => ({
      x, y: h(x, z) + 1.9, z, radius: 0.16, height: 0.75, letter: 0.17, flames: 70, smoke: 14, embers: 16,
      light: { power: 5, reach: 17, falloff: 0.22, color: [1, 0.44, 0.13] as [number, number, number], lift: 0.4 },
    })),
    fireflies: [{ x: -9, z: -17, radius: 8, count: 40 }, { x: 12, z: -18, radius: 8, count: 40 }],
    actors: [
      { who: 'toma', x: -0.45, z: 0, heading: Math.PI + 0.12, pose: 'guardMiddle' },
      { who: 'swordsman', x: 0.35, z: -3.1, heading: -0.24, pose: 'sabreReady' },
    ],
    camera: { yaw: 0.36, pitch: 0.14, distance: 3.8, fov: 48, side: 0.75, up: -0.15 },
    look: { exposure: 2.4, saturation: 1.1, ink: 2.4, shafts: 0.03, shadowTint: [0.86, 0.95, 1.2], lightTint: [0.98, 1.0, 1.04] },
  };
}

/** Shot 9: the beacon takes, and the valley below wakes up. */
export function beaconHill(): SceneDef {
  const n = landNoise(57);
  const height = (x: number, z: number): number => {
    const r = Math.hypot(x, z * 1.05);
    const top = 58 * (1 - smooth(9, 105, r)) + 0;
    const valley = 6 * smooth(20, 120, r) + n(x, z, 46, 4) * 9 * smooth(16, 60, r);
    const slope = smooth(-66, -185, z + n(x, z, 70, 3) * 16) * 47;
    const walls = slope + smooth(210, 700, Math.hypot(x, z)) * (60 + 190 * Math.max(0, n(x, z, 420, 5) + 0.18));
    const gorge = -10 * Math.exp(-(((x + z * 0.35 - 14) / 16) ** 2)) * smooth(50, 90, r);
    return top + valley + walls + gorge + n(x, z, 7, 2) * 0.35 * smooth(3, 9, r);
  };
  const homes = [[-62, -146, 0.4], [-48, -153, -0.3], [-74, -158, 0.9], [-36, -148, 0.1], [-54, -166, 0.6], [-24, -159, -0.5], [-41, -172, 0.3], [18, -150, 1.1], [34, -157, 0.2], [48, -149, 0.6], [30, -170, 0.1], [62, -164, -0.4], [6, -166, 0.5]] as const;
  return {
    title: 'The beacon', seed: 9, mood: 'night', sun: { height: 42, azimuth: 60 }, clouds: { cover: 0.5, shadow: 0.3 },
    fog: [0.0012, 0.0045, 9, 0.09], wind: { angle: -0.5, strength: 1.1 },
    terrain: {
      height,
      splat: (x, z) => {
        const r = Math.hypot(x, z + 6);
        const bare = 1 - smooth(3.4, 5.4, r + n(x, z, 5, 2) * 1.4);
        const trail = 1 - smooth(0.5, 1.1, Math.abs(x + Math.sin(z * 0.4) * 0.5) + (z < -5 ? 9 : 0));
        const p = Math.max(bare, trail);
        return { grass: 0.95 * (1 - p), path: p, sand: 0, tall: smooth(5, 9, r) * (1 - trail) * 0.35 * smooth(-0.05, 0.2, n(x, z, 13, 3)) };
      },
      colors: { earth: 0x45382a, grass: 0x4a5230, path: 0x7a6248, sand: 0x8a7658, rock: 0x6c655e },
    },
    grass: [...PAMPAS(0x5a4c2a, 0xd8c49a), ...FIELD_GRASS(0x3a3d20, 0xa8a45c, 0.42)],
    trees: {
      kinds: { pine: PINE },
      spots: (_, rng) => {
        const out: TreeSpot[] = [{ x: -10.5, z: -13, kind: 'pine', scale: 1.0 }, { x: 11, z: -15, kind: 'pine', scale: 1.05 }];
        for (let i = 0; i < 130; i++) {
          const x = rng.range(-125, 125);
          const z = rng.range(-205, -45);
          if (homes.some(([a, b]) => Math.hypot(a - x, b - z) < 9) || Math.hypot(x, z) < 45) continue;
          out.push({ x, z, kind: 'pine', scale: rng.range(0.7, 1.25), far: true });
        }
        return out;
      },
    },
    props: (b, h, rng, solids) => {
      beacon(b, 0, h(0, -6), -6, rng, solids);
      homes.forEach(([x, z, t], i) => house(b, x, h(x, z), z, t, rng.range(2.6, 3.6), rng.range(1.9, 2.5), i % 2 === 0, solids));
      fence(b, -5.2, -10, 5.5, -10.6, h, rng, solids);
      for (const [x, z, r] of [[-4.4, -4, 0.5], [4.8, -5, 0.7], [-3.4, 2.5, 0.35]] as const) rock(b, x, h(x, z) + r * 0.2, z, r, rng, 0x857d72, 0.2, solids);
    },
    fires: (h) => [{
      x: 0, y: h(0, -6) + 1.4, z: -6, radius: 1.3, height: 5.4, letter: 0.3, flames: 620, smoke: 90, embers: 260,
      light: { power: 8, reach: 430, falloff: 0.00005, color: [1, 0.47, 0.13], lift: 0.42 },
    }],
    igniteAt: 3.2,
    actors: [{ who: 'toma', x: 0.1, z: 1.9, heading: Math.PI, pose: 'lowered' }],
    camera: { yaw: 0.2, pitch: 0.2, distance: 4.0, fov: 60, side: 1.05, up: 0.5 },
    look: { exposure: 1.05, saturation: 1.12, bloom: 1.15, shadowTint: [0.86, 0.88, 1.2], lightTint: [1.06, 0.99, 0.9] },
  };
}

/** Shot 11: a river bend in autumn forest. */
export function riverBend(): SceneDef {
  const n = landNoise(71);
  const path: RiverPoint[] = smoothRiver([
    { x: 34, z: -62, y: 2.6, w: 3.6 }, { x: 24, z: -44, y: 2.0, w: 3.2 }, { x: 9, z: -31, y: 1.45, w: 2.9 }, { x: -3.5, z: -20, y: 0.95, w: 3.3 },
    { x: -4.5, z: -9, y: 0.45, w: 3.0 }, { x: 3.5, z: -1.5, y: 0.1, w: 3.0 }, { x: 15, z: 3.5, y: -0.3, w: 3.5 }, { x: 30, z: 4, y: -0.8, w: 4 }, { x: 60, z: 10, y: -1.6, w: 4.5 },
  ], 7);
  const stones: Obstacle[] = [
    { x: -4.6, z: -10.4, r: 0.75 }, { x: -2.6, z: -7.2, r: 0.55 }, { x: 0.6, z: -4.6, r: 0.62 }, { x: -3.0, z: -15.5, r: 0.9 }, { x: 2.0, z: -24.8, r: 0.7 },
    { x: 5.4, z: -1.9, r: 0.55 }, { x: 4.6, z: 0.3, r: 0.4 }, { x: 9.6, z: 1.9, r: 0.8 }, { x: 8.2, z: -0.4, r: 0.5 }, { x: -5.6, z: -19, r: 0.6 }, { x: 13.4, z: -35, r: 0.9 },
  ];
  const height = (x: number, z: number): number => {
    const r = riverAt(path, x, z);
    const bank = r.d - r.w;
    const bed = r.y - 0.55 - 0.35 * smooth(0, 1, 1 - r.d / r.w) + n(x, z, 3, 2) * 0.12;
    const land = r.y + 0.38 + n(x, z, 15, 3) * 0.7 * smooth(0.5, 6, bank) + smooth(4, 60, bank) * (13 + 10 * n(x, z, 40, 3)) * (x < 6 || z < -12 ? 1 : 0.55);
    const far = smooth(110, 420, Math.hypot(x, z)) * 150 * Math.max(0, n(x, z, 330, 5) + 0.2);
    return lerp(bed, land, smooth(-0.55, 0.45, bank)) + far + bluff(x, z, 6.5, -34.2, 0.72, 10, 8.4) * smooth(0, 1.2, bank);
  };
  return {
    title: 'River bend, autumn', seed: 11, mood: 'autumn', sun: { height: 31, azimuth: 226 }, clouds: { cover: 0.5, shadow: 0.42 },
    fog: [0.0065, 0.006, 1.5, 0.14], wind: { angle: 0.9, strength: 0.95 },
    terrain: {
      height,
      splat: (x, z) => {
        const r = riverAt(path, x, z);
        const b = r.d - r.w;
        const gravel = 1 - smooth(0.5, 1.5, b + n(x, z, 4, 2) * 0.9);
        return { grass: (1 - gravel) * (0.62 + 0.38 * smooth(-0.12, 0.2, n(x, z, 9, 3))), path: 0, sand: gravel, tall: smooth(0.3, 0.9, b) * smooth(3.2, 1.2, b) * 0.35 * smooth(0.05, 0.25, n(x, z, 6, 2)) };
      },
      colors: { earth: 0x6b4424, grass: 0x6a6428, path: 0x7a5c3a, sand: 0x8c8474, rock: 0x74706a }, wetLine: -9,
    },
    grass: [
      { spacing: 0.3, count: 90, from: 0, to: 20, height: 0.85, width: 0.06, segments: 3, letters: ['|!||l|!|', '|/|\\||/|', "'/|\\'|/i"], root: 0x3f4a1e, tip: 0xb0a850, cover: 'tall', shadow: 1, stiffness: 0.8 },
      ...FIELD_GRASS(0x4a4a1c, 0xb8a848, 0.3),
    ],
    water: { river: path, speed: 1.5, obstacles: stones, shallow: 0x5a6a52, deep: 0x16302f, streaks: 420, ripple: 0.75 },
    trees: {
      kinds: { maple: MAPLE([0xc8401c, 0xd9701f, 0xe0a02c, 0xb52a1a]), pine: PINE },
      spots: (_, rng) => {
        const out: TreeSpot[] = [
          { x: -8.8, z: -6.5, kind: 'maple', scale: 1.0 }, { x: 3.6, z: -11.5, kind: 'maple', scale: 1.05 }, { x: -9.8, z: -15, kind: 'maple', scale: 1.15 },
          { x: 8.6, z: -9, kind: 'maple', scale: 0.95 }, { x: 4.4, z: -18, kind: 'pine', scale: 1.05 }, { x: -11, z: -24, kind: 'maple', scale: 1.1 }, { x: 14, z: -16, kind: 'maple', scale: 1.1 },
          { x: -14, z: -11, kind: 'pine', scale: 1.1 }, { x: 13.5, z: -23, kind: 'maple' }, { x: -4.5, z: -30, kind: 'maple', scale: 1.1 }, { x: -9.5, z: 4, kind: 'maple' }, { x: 9, z: 9.5, kind: 'maple' },
        ];
        for (let i = 0; i < 90 && out.length < 74; i++) {
          const a = rng.range(0, TAU);
          const d = rng.range(26, 88);
          const x = Math.cos(a) * d;
          const z = Math.sin(a) * d - 14;
          const r = riverAt(path, x, z);
          if (r.d - r.w < 3) continue;
          out.push({ x, z, kind: rng.next() < 0.72 ? 'maple' : 'pine', scale: rng.range(0.85, 1.3), far: true });
        }
        return out;
      },
    },
    leaves: { count: 620, size: 0.105 },
    props: (b, h, rng, solids) => {
      for (const s of stones) rock(b, s.x, riverAt(path, s.x, s.z).y + s.r * 0.12, s.z, s.r * 1.05, rng, 0x7c7f7d, 0.9, solids);
      for (let i = 0; i < 46; i++) {
        const p = path[rng.int(6, path.length - 6)]!;
        const side = rng.next() < 0.5 ? -1 : 1;
        const x = p.x + side * (p.w + rng.range(0.1, 1.1));
        const z = p.z + rng.range(-2, 2);
        const r = riverAt(path, x, z);
        if (r.d < r.w || Math.hypot(x, z - 2.4) < 1.2) continue;
        const s = clamp(rng.range(0.12, 0.62), 0.12, 0.6);
        rock(b, x, h(x, z) + s * 0.15, z, s, rng, 0x86837c, 0.7, solids);
      }
    },
    birds: [{ x: 0, y: 40, z: -80, count: 9 }],
    actors: [{ who: 'toma', x: 0.3, z: 2.35, heading: Math.PI - 0.32, pose: 'stand' }],
    camera: { yaw: 0.24, pitch: 0.2, distance: 3.9, fov: 61, side: 0.75, up: 0.3 },
    look: { exposure: 1.2, shafts: 0.1, saturation: 1.18, shadowTint: [0.93, 0.98, 1.08], lightTint: [1.04, 1.0, 0.93] },
  };
}

/** Hero shots, opened with ?shot=n. */
export const SHOTS: Record<number, () => SceneDef> = { 1: ridge, 3: moonwater, 9: beaconHill, 11: riverBend };
