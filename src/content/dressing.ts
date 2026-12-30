import { V } from '../actors/bodies';
import type { MeshBuilder } from '../actors/builder';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { FallDef } from '../world/falls';
import type { LifeDef } from '../world/life';
import type { SceneDef } from '../world/scene';
import type { Solids } from '../world/solids';
import { arrows, bale, barrel, barricade, basket, beds, bell, bridge, bucket, cairn, cart, cliff, clothLine, felt, grave, guardian, jar, jetty, lampPost, log, rag, sheaf, ship, slabs, spearRack, stump, table, target, tent, warDrum, wayside, wheelStand, woodpile, wreck } from './details';
import type { FloraPatch } from './flora';
import { FALLS } from './scenes/falls';
import type { Spring } from './springs';
import { ICE_FALL, TERRACE } from './scenes/temple';
import { bannerPole, boat, crate, drumTower, fence, gate, house, lantern, rack, rock } from './kit';

type H = (x: number, z: number) => number;
/** Everything that fills a place without being part of its fights: what people left, what grows, and what lives there. */
export interface Dressing {
  props?: (b: MeshBuilder, h: H, rng: Rng, solids: Solids) => void;
  cloth?: (b: MeshBuilder, h: H, rng: Rng) => void;
  fires?: NonNullable<SceneDef['fires']>;
  flora: readonly FloraPatch[];
  life: readonly LifeDef[];
  falls?: readonly FallDef[];
  /** Rock, falling water, a pool and a brook, for places that have none of their own. */
  spring?: Spring;
  wheels?: SceneDef['wheels'];
  /** No tree stands inside these circles. */
  room?: readonly (readonly [x: number, z: number, r: number])[];
}

const pole = (b: MeshBuilder, solids: Solids, x: number, y: number, z: number): void => bannerPole(b, solids, x, y - 1.7, z);
/** Small camp fire with stones round it. */
/** From the village street to the harbour road. */
const HARBOUR_WAY = [[-14.4, 2.6], [-14.4, 11.2], [-19, 12.9], [-23.4, 12.8], [-23.8, 17.6], [-24, 25]] as const;
const camp = (x: number, z: number, h: H, tall = 0.95): ReturnType<NonNullable<SceneDef['fires']>>[number] => ({
  x, y: h(x, z) + 0.1, z, radius: 0.28, height: tall, letter: 0.17, flames: 90, smoke: 26, embers: 26,
  light: { power: 4.6, reach: 13, falloff: 0.22, color: [1, 0.45, 0.14], lift: 0.5 },
});
const hearth = (b: MeshBuilder, x: number, z: number, h: H, rng: Rng): void => {
  for (let i = 0; i < 9; i++) rock(b, x + Math.cos(i * 0.698) * 0.46, h(x, z) + 0.05, z + Math.sin(i * 0.698) * 0.46, 0.14, rng, 0x6a6660, 0.1);
};

const crest = (z: number): number => Math.sin(z * 0.021) * 11 + Math.sin(z * 0.05 + 1) * 3;
const bend = (z: number): number => Math.sin(z * 0.13) * 3.2;
const ICY = [0xc4ccd4, 0xb0bac4, 0xd4dae0];
const LANTERN = [0xffb860, 0xff9a4a, 0xffc878];

export const DRESSING: Record<string, Dressing> = {
  yard: {
    room: [[-26, 17.5, 9]],
    falls: [{ x: -26, z: 18.6, top: 8.4, foot: 1.15, half: 1.9, turn: Math.PI, count: 900, ledges: [0.36, 0.7] }],
    props: (b, h, rng, solids) => {
      cliff(b, solids, -26, 18.9, Math.PI, 9, 1.2, 7.2, { at: 0, half: 1.9 }, rng);
      for (const z of [-9.4, -12.2]) target(b, solids, -12.4, h(-12.4, z), z, Math.PI / 2, rng);
      arrows(b, -10.8, -10.8, 1.5, 9, h, rng, Math.PI / 2);
      arrows(b, 2.4, -8.6, 2.4, 7, h, rng, 0.4);
      for (const [x, z, t] of [[-12.5, 2.4, 0.1], [-12.4, 3.2, -0.05], [-12.2, 6.2, 1.5]] as const) bale(b, solids, x, h(x, z), z, t);
      bale(b, solids, -12.45, h(-12.45, 2.8) + 0.52, 2.8, 0.05);
      for (const [x, z, s] of [[7.1, -2.9, 1], [7.4, -2.1, 0.9]] as const) barrel(b, solids, x, h(x, z), z, { open: s === 1, scale: s });
      barrel(b, solids, 12.9, h(12.9, 5.3), 5.3, { lying: 0.7 });
      woodpile(b, solids, 10.4, h(10.4, -2.8), -2.8, 0, 2.2, 5, rng);
      stump(b, solids, 12.2, h(12.2, -0.6), -0.6, 0.3, true);
      for (const [x, z] of [[12.9, -0.2], [11.6, -1.3], [12.6, -1.5]] as const) rock(b, x, h(x, z) + 0.02, z, 0.09, rng, 0xc9a274, 0);
      cart(b, solids, 10.8, h(10.8, 3), 3, 0.5, { load: 'straw' });
      for (const [x, z, s] of [[12.6, 3.4, 1.15], [12.9, 2.2, 1], [12.2, 4.4, 0.95]] as const) sheaf(b, x, h(x, z), z, s);
      for (const s of [-1, 1]) lampPost(b, solids, s * 2.9, h(s * 2.9, -15.4), -15.4, s > 0 ? 0 : Math.PI);
      for (const [x, z, k] of [[-10.8, 6.6, 1], [-9.8, 7.1, 0], [-8.7, 6.7, 1], [-7.6, 7.2, 0]] as const) grave(b, x, h(x, z), z, 0.2 + x, { helmet: !!k });
      jar(b, solids, 8.3, h(8.3, 1.6), 1.6, 0.9);
      jar(b, solids, 8.1, h(8.1, 2.2), 2.2, 0.7, 0x7a5a44);
      bucket(b, 6.6, h(6.6, -2.2), -2.2);
      // On the terrace.
      warDrum(b, solids, 2.4, 4, -23.4, 0.3);
      table(b, solids, -8.6, 4, -23.2, 0.2);
      spearRack(b, solids, -11.6, 4, -26.5, Math.PI / 2, 2.4, true);
      barrel(b, solids, 11.4, 4, -23, {});
      barrel(b, solids, 12.1, 4, -23.6, { scale: 0.9 });
      slabs(b, (t) => [Math.sin(t * 5) * 0.5, 7.6 - t * 22.6], 30, h, rng);
      slabs(b, (t) => [-1 - t * 12.4, -1.2 + Math.sin(t * 4) * 0.4], 15, h, rng);
      // Along the stream.
      log(b, solids, -5.4, h(-5.4, 19.4), 19.4, 0.5, 3.2, 0.26, rng);
      wayside(b, solids, 2.4, h(2.4, 21.6), 21.6, -1.2);
      for (const [x, z, s] of [[1.6, 23.4, 1], [2.1, 24, 0.8], [1.5, 24.6, 0.9]] as const) guardian(b, solids, x, h(x, z), z, -1.5, s);
      cairn(b, -3.6, h(-3.6, 11), 11, rng);
      cairn(b, 8, h(8, 18.4), 18.4, rng, 4, 0.8);
      stump(b, solids, -18.5, h(-18.5, -4.8), -4.8, 0.34);
      fence(b, -23, 1.2, -16, 0.9, h, rng, solids);
      fence(b, -23, -4.2, -16, -4, h, rng, solids);
      for (const [x, z] of [[7.4, 5.4], [12.4, 6.2]] as const) pole(b, solids, x, h(x, z), z);
    },
    cloth: (b, h, rng) => {
      clothLine(b, 7.4, h(7.4, 5.4) + 2.3, 5.4, 12.4, h(12.4, 6.2) + 2.3, 6.2, 'washing', rng, [0xe4dcc8, 0x3a4a7a, 0x8a3a2c, 0xc8b890]);
      clothLine(b, -14, 4.1, -3.4, -14, 4.1, 0.4, 'strips', rng, [0xf0ead8]);
      clothLine(b, -13.6, 5.9, -20.6, -2.6, 5.9, -20.6, 'flags', rng, [0x2f4488, 0xe2dccb, 0xa9281f]);
      rag(b, -19, h(-19, -6), -6, 0.6, 0x2f4488);
    },
    flora: [
      { kind: 'litter', count: 620, on: 'trees' }, { kind: 'litter', count: 160, on: 'open', colors: [0xc8401c, 0xd9701f, 0xe0a02c] },
      { kind: 'autumnShrub', count: 26, on: 'grass' }, { kind: 'shrub', count: 16, on: 'grass' }, { kind: 'lily', count: 130, on: 'grass', group: 9 },
      { kind: 'daisy', count: 90, on: 'edge', group: 5 }, { kind: 'fern', count: 45, on: 'trees' }, { kind: 'reed', count: 70, on: 'shore', group: 5 }, { kind: 'butterbur', count: 26, on: 'shore', group: 3 },
    ],
    life: [{ kind: 'sparrow', x: -4, z: 4.6, r: 3.4, count: 9 }, { kind: 'butterfly', x: -9, z: 9, r: 9, count: 9 }, { kind: 'dragonfly', x: 0, z: 15, r: 11, count: 10 }, { kind: 'crow', x: 5, z: -23, r: 5, count: 4 }, { kind: 'sparrow', x: 11, z: 1, r: 2.4, count: 5 }],
  },

  village: {
    room: [[-4.4, 16.2, 1], [-24.5, 12.5, 1.5], [-4, 28, 6]],
    spring: {
      x: -4, z: 31, turn: Math.PI, half: 7.5, rise: 14, color: 0x5c6468, falls: [{ at: 0, half: 2, count: 1000 }, { at: 4.4, half: 0.7, count: 260, top: -2.4 }], ledges: [0.3, 0.62],
      pool: 3.2, brook: [[-6, 22, 1.1], [-12, 17.6, 1], [-19, 15.8, 1], [-25, 14.8, 1], [-28.8, 10.5, 1], [-29.4, 6.6, 0.95], [-30.1, 3.2, 1.35], [-29.5, -0.6, 0.85], [-30.3, -4.4, 1.4], [-29.9, -8, 1], [-30.8, -12, 1.4], [-32, -19, 1.8], [-33, -28, 3]],
      stones: [[-7.6, 20.6, 0.5], [-15, 17, 0.4], [-29.2, -0.9, 0.4], [-2, 26.6, 0.7], [-30.6, -7, 0.5]],
      trail: [[-4, 5], [-3.4, 12], [-3.9, 18], [-3.8, 24]],
      ways: [HARBOUR_WAY],
    },
    wheels: [{ x: -29.6, z: 7.4, turn: 0, r: 1.35, half: 0.42, hub: 1.42, pace: 7 }],
    props: (b, h, rng, solids) => {
      // Stones hold the banks of the brook.
      for (const [x, z, q] of [[-28.2, 3.6, 0.34], [-28.4, 2.7, 0.2], [-31.8, 3.9, 0.4], [-28.5, -1.7, 0.3], [-30.8, -2, 0.26], [-28.5, -4.6, 0.42], [-32, -3.4, 0.3], [-32.1, -5.6, 0.36], [-28.7, -7.4, 0.28], [-31.2, -8.6, 0.4], [-28.1, 6, 0.3], [-31, 9.6, 0.36]] as const) rock(b, x, h(x, z) + q * 0.1, z, q, rng, 0x5c6468, 0.6, solids);
      // The mill, the two bridges, and the path up to the falls.
      house(b, -26, h(-26, 9.4) - 0.05, 9.4, 0.06, 2.1, 1.8, 'warm', solids);
      wheelStand(b, solids, -29.6, h(-29.6, 7.4), 7.4, 0, 0.42, 1.42);
      bridge(b, solids, -29.8, 1.66, 1.2, Math.PI / 2, 4.2, 1.15, rng);
      bridge(b, solids, -23.8, h(-23.8, 17.2), 15, 0, 4, 1, rng);
      slabs(b, (t) => [-4 + Math.sin(t * 5) * 0.4, 6.4 + t * 17], 22, h, rng, 0.85);
      gate(b, solids, -3.8, h(-3.8, 18.4), 18.4, 0, 1.7, 3.2, 0x9a2f22);
      for (const k of [-1, 1]) {
        lantern(b, solids, -3.8 + k * 1.9, h(-3.8 + k * 1.9, 21), 21);
        guardian(b, solids, -3.8 + k * 1.7, h(-3.8 + k * 1.7, 15.4), 15.4, -k * 1.3, 0.9);
      }
      wayside(b, solids, 1.6, h(1.6, 23.4), 23.4, 2.8);
      for (const [x, z, t] of [[-12.4, -5.2, 0.1], [10, -13.4, 0.2]] as const) rack(b, solids, x, h(x, z), z, t, 3, rng);
      // Stakes and nets out in the bay.
      for (const [x, z] of [[-11, -24], [-7.4, -25.4], [10, -24.6], [13.6, -25.8], [17.4, -24.8]] as const) pole(b, solids, x, 0.1, z);
      for (const [x, z, r] of [[-20, -26, 1.5], [-22, -27.6, 0.9], [19.6, -31, 1.8], [22, -30, 1], [-9, -34, 1.3]] as const) rock(b, x, 0.1, z, r, rng, 0x565c62, 0.4, solids);
      for (const [x, z, s] of [[-6.9, 5.7, 1], [-6.2, 5.5, 0.9], [4.9, 6.2, 1], [9.2, 5.2, 0.95], [-16.1, 4.6, 1]] as const) barrel(b, solids, x, h(x, z), z, { scale: s, open: x < -6.5 });
      for (const [x, z, s, c] of [[-12.3, 5.6, 1, 0x6a4a3a], [-11.7, 5.4, 0.8, 0x7a5a44], [-12.6, 6.3, 0.7, 0x5a4a42], [14.6, 5, 1, 0x6a4a3a], [15.3, 5.2, 0.75, 0x7a5a44], [-1.4, 6.4, 0.9, 0x5a4a42]] as const) jar(b, solids, x, h(x, z), z, s, c);
      woodpile(b, solids, 1.4, h(1.4, 6.3), 6.3, 0, 2.2, 5, rng);
      woodpile(b, solids, -18.6, h(-18.6, 4.7), 4.7, 0.1, 2, 4, rng);
      for (const [x, z, f] of [[-7.1, -4.6, 0xb8c4cc], [-9.9, -4.4, 0xb8c4cc], [3.6, -5.6, 0xb8c4cc], [1.1, -5.7, 0xe0d4c0], [-7, -11.6, 0xe0d4c0], [-3.4, -11.9, 0xb8c4cc], [8.4, -8.4, 0x8a6a50]] as const) basket(b, x, h(x, z), z, rng, f);
      cart(b, solids, 9.6, h(9.6, -3.2), -3.2, 2.2, { broken: true });
      cart(b, solids, -22.6, h(-22.6, 5.6), 5.6, 1.5, { load: 'crates' });
      table(b, solids, -0.6, h(-0.6, -2.9), -2.9, 0.3);
      tent(b, solids, 22.8, h(22.8, -7.4), -7.4, 0.3, 3, 0x7a6a58);
      spearRack(b, solids, 19.6, h(19.6, -4.6), -4.6, 0.1, 1.9, true);
      barricade(b, solids, 24.8, h(24.8, 4.6), 4.6, 0.3, 2.6, rng);
      barricade(b, solids, 25.2, h(25.2, -2.6), -2.6, -0.2, 2.8, rng);
      bucket(b, -5.4, h(-5.4, 2.2), 2.2);
      bucket(b, -5.6, h(-5.6, 3.4), 3.4, 1.4);
      wayside(b, solids, -25.6, h(-25.6, 3.7), 3.7, 2.6);
      for (const [x, z, s] of [[28.2, 4.2, 1], [28.9, 4.5, 0.8], [29.7, 4.3, 0.9]] as const) guardian(b, solids, x, h(x, z), z, Math.PI, s);
      // The way down to the harbour, between two houses and over the brook, with a light at every turn.
      HARBOUR_WAY.slice(1).forEach(([x, z], i) => {
        const [px, pz] = HARBOUR_WAY[i]!;
        // Planks carry him over the water.
        if (i !== 3) slabs(b, (t) => [px + (x - px) * t, pz + (z - pz) * t], Math.round(Math.hypot(x - px, z - pz) / 0.85), h, rng, 0.8);
      });
      for (const [x, z, t] of [[-13.1, 10.9, 2.6], [-18.6, 11.6, 1.6], [-22.4, 18, 2.8], [-25.4, 22.4, 0]] as const) lampPost(b, solids, x, h(x, z), z, t);
      beds(b, 20.8, 10.2, 0.08, 4.4, 3, h);
      beds(b, 27.4, 11, 0.1, 3.6, 3, h);
      slabs(b, (t) => [19 - t * 38, 1.5 + Math.sin(t * 9) * 0.5], 46, h, rng, 0.8);
      slabs(b, (t) => [-3.6 - t * 1.4, -1 - t * 10], 13, h, rng, 0.8);
      jetty(b, solids, 2.6, 0.72, -17.6, Math.PI, 13, 0.85, rng);
      boat(b, solids, 5, -0.28, -25.5, 0.1, 4.4, 0.02);
      boat(b, solids, -14.6, -0.3, -27, 1.2, 4.2, -0.03);
      barrel(b, solids, 3.1, 0.72, -28.6, { scale: 0.8 });
      ship(b, -34, -0.6, -62, 0.9, 24, null);
      ship(b, 24, -0.6, -66, -0.9, 26, null);
      ship(b, -4, -0.6, -82, 1.3, 28, null);
      grave(b, -20.6, h(-20.6, -5), -5, 0.4);
      grave(b, -21.4, h(-21.4, -4.4), -4.4, 1.2, { helmet: true });
      for (const [x, z] of [[-9.2, -1.7], [-9, 4.5], [6.4, -9.8], [11, -9.6], [-13.7, 5.2], [-15.2, 5], [6.9, 4.7], [7.4, -1.8]] as const) pole(b, solids, x, h(x, z) + 0.6, z);
      crate(b, solids, 17.6, h(17.6, 4.8), 4.8, 0.3, 0.4, 0.7);
    },
    cloth: (b, h, rng) => {
      clothLine(b, -9.2, h(-9.2, -1.7) + 3, -1.7, -9, h(-9, 4.5) + 3, 4.5, 'lanterns', rng, LANTERN);
      clothLine(b, 6.9, h(6.9, 4.7) + 3, 4.7, 7.4, h(7.4, -1.8) + 3, -1.8, 'lanterns', rng, LANTERN);
      clothLine(b, -13.7, h(-13.7, 5.2) + 3, 5.2, -15.2, h(-15.2, 5) + 3, 5, 'lanterns', rng, LANTERN);
      clothLine(b, 6.4, h(6.4, -9.8) + 2.1, -9.8, 11, h(11, -9.6) + 2.1, -9.6, 'net', rng);
      clothLine(b, -21, h(-21, -8) + 2.2, -9.2, -18.2, h(-18, -8) + 2.2, -9, 'washing', rng, [0xc8c0b0, 0x4a5a7a, 0x7a5a4a]);
      rag(b, 25.8, h(25.8, -3.6), -3.6, 0.3, 0x7a1f1a);
      clothLine(b, -11, 1.6, -24, -7.4, 1.6, -25.4, 'net', rng);
      clothLine(b, 10, 1.6, -24.6, 13.6, 1.6, -25.8, 'net', rng);
      clothLine(b, 13.6, 1.6, -25.8, 17.4, 1.6, -24.8, 'net', rng);
      clothLine(b, -5.4, h(-5.4, 18.4) + 2.7, 18.5, -2.2, h(-2.2, 18.4) + 2.7, 18.5, 'strips', rng, [0xf0ead8]);
    },
    flora: [
      { kind: 'cabbage', count: 26, on: 'grass', at: [20.8, 10.2, 2.4] }, { kind: 'cabbage', count: 18, on: 'grass', at: [27.4, 11, 2] }, { kind: 'shrub', count: 34, on: 'grass' }, { kind: 'pineShrub', count: 12, on: 'grass' },
      { kind: 'daisy', count: 110, on: 'edge', group: 6 }, { kind: 'bell', count: 90, on: 'grass', group: 7 }, { kind: 'fern', count: 40, on: 'trees' }, { kind: 'butterbur', count: 40, on: 'grass', group: 4 }, { kind: 'fern', count: 34, on: 'grass', at: [-4, 25, 8] }, { kind: 'lily', count: 50, on: 'grass', group: 7, at: [-10, 19, 9] },
      { kind: 'reed', count: 70, on: 'shore', group: 6 }, { kind: 'litter', count: 130, on: 'open', colors: [0x7a6a4a, 0x5a5a3a, 0x8a7a5a] },
    ],
    life: [{ kind: 'gull', x: -4, z: -16.5, r: 7, count: 9 }, { kind: 'gull', x: 9, z: -13, r: 4, count: 5 }, { kind: 'sparrow', x: -10, z: 2, r: 4, count: 7 }, { kind: 'crow', x: 22, z: 8.5, r: 3, count: 4 }, { kind: 'fish', x: 2, z: -34, r: 9, count: 8 }],
  },

  river: {
    room: [[7, -33, 8], [16.8, -6.4, 2.4], [6.4, 13.9, 2]],
    falls: [{ x: 6.6, z: -34, top: 10.4, foot: 1.55, half: 2.6, turn: 0.72, count: 1300, ledges: [0.3, 0.62] }],
    props: (b, h, rng, solids) => {
      cliff(b, solids, 6.4, -34.3, 0.72, 11, 1.6, 8.6, { at: 0, half: 2.6 }, rng, 0x757069);
      bucket(b, -5.2, h(-5.2, 0.6), 0.6);
      bucket(b, -7, h(-7, 0.2), 0.2, 1.4);
      bucket(b, -6.4, h(-6.4, 2.6), 2.6);
      tent(b, solids, 16.8, h(16.8, -6.4), -6.4, 2.5, 2.9, 0x8a6a48);
      hearth(b, 13.6, -8.2, h, rng);
      log(b, solids, 14.6, h(14.6, -6.6), -6.6, 0.6, 1.7, 0.2, rng, false);
      spearRack(b, solids, 18.6, h(18.6, -9.4), -9.4, 1.2, 1.7, false);
      barrel(b, solids, 18.4, h(18.4, -7.4), -7.4, { scale: 0.9 });
      log(b, solids, -4.9, h(-4.9, 8.8), 8.8, 0.7, 3.4, 0.27, rng);
      log(b, solids, 11.4, h(11.4, 7.2), 7.2, -0.5, 2.8, 0.24, rng);
      log(b, solids, -14.6, h(-14.6, -15.4), -15.4, 1.1, 3, 0.25, rng);
      stump(b, solids, -12.4, h(-12.4, 8.4), 8.4, 0.36);
      stump(b, solids, -10.9, h(-10.9, 9.3), 9.3, 0.28, true);
      woodpile(b, solids, -13.8, h(-13.8, 10.2), 10.2, 0.8, 2, 4, rng);
      wayside(b, solids, 2.2, h(2.2, 17.4), 17.4, -1.3);
      for (const [x, z, s] of [[-4.9, 17.9, 1], [-5.1, 17.2, 0.85], [-5.4, 16.5, 0.95]] as const) guardian(b, solids, x, h(x, z), z, 1.4, s);
      cart(b, solids, 6.4, h(6.4, 13.9), 13.9, 0.9, { broken: true });
      jar(b, solids, 4.9, h(4.9, 14.9), 14.9, 0.8);
      for (const [x, z, n] of [[1.4, 1.9, 5], [-8.4, -11.4, 4], [8.2, 3.4, 4], [2.2, -14.2, 5]] as const) cairn(b, x, h(x, z), z, rng, n, 0.85);
      grave(b, 10.6, h(10.6, -13.8), -13.8, 0.4, { helmet: true });
      grave(b, 9.7, h(9.7, -14.3), -14.3, 1);
      arrows(b, 9, -12, 1.8, 8, h, rng, 2.4);
      fence(b, -21.5, -15.4, -17.5, -12.2, h, rng, solids);
    },
    cloth: (b, h, rng) => {
      rag(b, 19.4, h(19.4, -8.4), -8.4, 0.4, 0x7a1f1a, 2.6);
      clothLine(b, 0.4, h(0.4, 18.6) + 1.9, 18.4, 3.4, h(3.4, 18.6) + 1.9, 18.9, 'strips', rng, [0xf0ead8]);
    },
    fires: (h) => [camp(13.6, -8.2, h)],
    flora: [
      { kind: 'litter', count: 1000, on: 'trees' }, { kind: 'autumnShrub', count: 34, on: 'grass' }, { kind: 'shrub', count: 18, on: 'grass' }, { kind: 'fern', count: 95, on: 'trees' }, { kind: 'lily', count: 170, on: 'grass', group: 10 },
      { kind: 'reed', count: 110, on: 'shore', group: 6 }, { kind: 'butterbur', count: 55, on: 'shore', group: 4 }, { kind: 'daisy', count: 70, on: 'grass', group: 6 }, { kind: 'bell', count: 60, on: 'grass', group: 6 },
    ],
    life: [{ kind: 'dragonfly', x: -3, z: -11, r: 7, count: 11 }, { kind: 'butterfly', x: 0, z: 9, r: 9, count: 12 }, { kind: 'fish', x: -4.2, z: -14.5, r: 2.3, count: 6 }, { kind: 'fish', x: 15, z: 3.4, r: 2.6, count: 5 }, { kind: 'sparrow', x: 2, z: 11, r: 5, count: 8 }, { kind: 'crow', x: 11, z: -15.5, r: 3, count: 4 }],
  },

  ridge: {
    room: [[crest(-37) + 5.4, -37, 3], [crest(-40) - 6.6, -41, 3]],
    spring: {
      x: 17, z: -14, turn: -1.72, half: 7, rise: 13, color: 0x82746a, tint: 0xb8b0b8, falls: [{ at: 0, half: 2, count: 1000 }, { at: -4, half: 0.8, count: 280, top: -1.6 }], ledges: [0.28, 0.6],
      pool: 3.2, brook: [[12.4, -20.5, 1.2], [13.5, -28, 1.1], [17.6, -35, 1.1], [21, -43, 1.1], [27, -52, 1.2], [36, -62, 1.4], [50, -74, 2]],
      stones: [[12.2, -12.2, 0.6], [13.4, -22.5, 0.45], [15.4, -31, 0.5], [19.4, -39.6, 0.5]],
      trail: [[crest(-9), -9], [4, -10.4], [8, -11], [12, -12.6]],
      water: { speed: 1.5, shallow: 0x7a7a74, deep: 0x2c3a48, streaks: 150, ripple: 0.7 },
    },
    props: (b, h, rng, solids) => {
      // The lookout's tower, and a way down to the water.
      drumTower(b, solids, crest(-40) - 6.6, h(crest(-40) - 6.6, -41), -41);
      slabs(b, (t) => [crest(-9) + 1.6 + t * 10.4, -9 - t * 3.4 + Math.sin(t * 6) * 0.4], 15, h, rng, 0.9);
      wayside(b, solids, 10.2, h(10.2, -9.4), -9.4, 1.9);
      lantern(b, solids, 9.4, h(9.4, -14.6), -14.6);
      lantern(b, solids, 11, h(11, -8), -8);
      log(b, solids, 9, h(9, -17.6), -17.6, 1.2, 2.4, 0.24, rng);
      bridge(b, solids, 13.6, h(11.2, -26.4) + 0.05, -26.4, Math.PI / 2, 4.6, 0.95, rng, { color: 0x9a3a28, mat: Mat.wood });
      for (const [o, z, k] of [[5.4, 14, 1.2], [6.3, 13.2, 1.1], [5.6, 12.2, 1.15], [-5, 7.4, 1.2], [-5.9, 6.6, 1.1], [-6.4, -54, 1.2], [-7.2, -53, 1.1], [6.2, -58.6, 1.15]] as const) sheaf(b, crest(z) + o, h(crest(z) + o, z), z, k);
      cart(b, solids, crest(11) + 7.6, h(crest(11) + 7.6, 11), 11, 2.3, { load: 'straw' });
      for (const [o, z, q] of [[-9, 0.6, 1.3], [8.6, 3, 1], [-8, -28, 1.6], [-10.4, -30, 1.1], [7.6, -52, 1.4], [9.4, -53.4, 0.9]] as const) rock(b, crest(z) + o, h(crest(z) + o, z) + q * 0.15, z, q, rng, 0x82746a, 0.25, solids);
      const at = (off: number, z: number): [number, number, number] => [crest(z) + off, h(crest(z) + off, z), z];
      for (const [o, z, n] of [[1.8, 12, 6], [-1.9, 3, 5], [1.9, -11, 5], [-2, -27, 6], [1.9, -45, 5], [-1.8, -61, 6]] as const) cairn(b, ...at(o, z), rng, n);
      wayside(b, solids, ...at(2.7, 17.5), -1.6);
      for (const [o, z, s] of [[-2.2, 15.4, 1], [-2.4, 14.6, 0.8], [-2.2, 13.9, 0.9]] as const) guardian(b, solids, ...at(o, z), 1.5, s);
      cart(b, solids, ...at(-3.6, -9), 0.6, { broken: true });
      barrel(b, solids, ...at(-4.6, -6.9), { lying: 0.4 });
      crate(b, solids, ...at(-3.1, -6.6), 0.5, 0.36, 0.6);
      for (let i = 0; i < 7; i++) grave(b, ...at(3.2 + (i % 2) * 1.5, -21.4 - i * 0.95), 0.3 + i, { helmet: i % 3 === 0 });
      arrows(b, crest(-23) - 2.6, -23, 2.4, 12, h, rng, 0.2);
      tent(b, solids, ...at(5.4, -37), -0.5, 3, 0x8a5a3a);
      spearRack(b, solids, ...at(3.4, -40.2), 0.4, 1.9, true);
      hearth(b, crest(-35.4) + 3, -35.4, h, rng);
      barrel(b, solids, ...at(3.3, -38.6), { scale: 0.9 });
      warDrum(b, solids, ...at(-3.8, -39.8), 0.9);
      barricade(b, solids, ...at(-3.4, -46.4), 0.25, 3, rng);
      barricade(b, solids, ...at(3.6, -46.8), -0.2, 3, rng);
      log(b, solids, ...at(4.4, -1.6), 1.1, 2.6, 0.24, rng);
      for (const z of [6, -30, -58]) for (const s of [-1.75, 1.75]) pole(b, solids, crest(z) + s, h(crest(z) + s, z) + 0.7, z);
    },
    cloth: (b, h, rng) => {
      for (const z of [6, -30, -58]) clothLine(b, crest(z) - 1.75, h(crest(z) - 1.75, z) + 3.1, z, crest(z) + 1.75, h(crest(z) + 1.75, z) + 3.1, z, z === 6 ? 'strips' : 'flags', rng, z === 6 ? [0xfff4dc] : [0xa9281f, 0xe8dcc0, 0x3a2c30]);
      clothLine(b, 9.6, h(9.6, -10.4) + 2.4, -10.4, 9.2, h(9.2, -13.6) + 2.4, -13.6, 'strips', rng, [0xfff4dc]);
      for (const [o, z, c] of [[-2.6, -20, 0x7a1f1a], [-6.6, -37.6, 0x7a1f1a], [4.2, -27.6, 0x2f4488], [-3, -49, 0x7a1f1a], [3.4, -63, 0x7a1f1a]] as const) rag(b, crest(z) + o, h(crest(z) + o, z), z, 0.35, c, 2.7);
    },
    fires: (h) => [camp(crest(-35.4) + 3, -35.4, h, 1.1)],
    flora: [
      { kind: 'thistle', count: 170, on: 'grass', group: 5 }, { kind: 'heather', count: 150, on: 'edge', group: 6 }, { kind: 'daisy', count: 110, on: 'edge', group: 6 }, { kind: 'pineShrub', count: 34, on: 'grass' }, { kind: 'autumnShrub', count: 22, on: 'grass' }, { kind: 'reed', count: 70, on: 'shore', group: 5 }, { kind: 'lily', count: 60, on: 'grass', group: 7, at: [11, -16, 8] },
      { kind: 'litter', count: 120, on: 'open', colors: [0xc8a060, 0x9a7a4a] },
    ],
    life: [{ kind: 'dragonfly', x: crest(-6), z: -6, r: 10, count: 14 }, { kind: 'crow', x: crest(-24) + 3.5, z: -24, r: 3.4, count: 8 }, { kind: 'butterfly', x: crest(8), z: 8, r: 7, count: 7 }, { kind: 'sparrow', x: crest(-54), z: -54, r: 4, count: 7 }],
  },

  shallows: {
    spring: {
      x: 30, z: -1.5, turn: -2.18, half: 7, rise: 12.5, color: 0x5e6470, tint: 0x9ab8d0,
      falls: [{ at: 0, half: 2.2, count: 1050 }, { at: 4.6, half: 0.7, count: 240, top: -2 }], ledges: [0.32, 0.66],
    },
    room: [[-18.4, -27, 4], [6.4, -28, 4]],
    props: (b, h, rng, solids) => {
      // Two fishermen's huts, a gate that stands in the sea, and stakes for the nets.
      house(b, -18.4, h(-18.4, -27) - 0.05, -27, Math.PI + 0.2, 2.9, 2, 'warm', solids);
      house(b, 6.4, h(6.4, -28) - 0.05, -28, Math.PI - 0.15, 2.6, 1.9, 'warm', solids);
      fence(b, -23, -23.4, -15.4, -23.8, h, rng, solids);
      rack(b, solids, 11.4, h(11.4, -24), -24, 0.2, 3.4, rng);
      gate(b, solids, 15.4, h(15.4, 15) - 0.1, 15, -0.75, 2.6, 4.4, 0x9a2f22);
      for (const [x, z] of [[19.2, -6.4], [20.8, -2.6]] as const) lantern(b, solids, x, h(x, z), z);
      for (const [x, z] of [[-20, 12], [-16.6, 13.4], [-13, 14], [-9.4, 13.4], [1.4, 18.6], [4.8, 19.4]] as const) pole(b, solids, x, 0.2, z);
      for (const [x, z, q] of [[-28, 6, 2.2], [-30.4, 8.8, 1.5], [-25.6, 9, 0.9], [-7, 25, 2], [-4.4, 26.6, 1.2], [9.6, 24, 1.4], [22.6, -7.6, 1.1], [24.4, 5.4, 1.2], [21.8, 3.4, 0.7], [-31, -5, 1.7], [-29.4, -7.4, 0.9]] as const) rock(b, x, h(x, z) + q * 0.15, z, q, rng, 0x5e6470, 0.35, solids);
      woodpile(b, solids, -14.6, h(-14.6, -26), -26, 0.1, 2.2, 4, rng);
      for (const [x, z, f] of [[10.4, -22.4, 0xb8c4cc], [12.4, -22.2, 0xe0d4c0], [-15.4, -22.2, 0xb8c4cc]] as const) basket(b, x, h(x, z), z, rng, f);
      boat(b, solids, 9.4, -0.2, 11.4, 0.9, 4.4, 0.03);
      wreck(b, solids, -18.5, -0.5, 4, 0.75, 12, rng);
      wreck(b, solids, 21, -0.9, 9.5, -0.9, 9, rng);
      ship(b, 34, -0.7, 74, 1.9, 34, 0x9aa0a8);
      ship(b, -46, -0.7, 92, 1.2, 36, 0x6a3a3a);
      ship(b, -4, -0.7, 128, 1.6, 38, 0x9aa0a8);
      boat(b, solids, -20.8, h(-20.8, -14.2) + 0.05, -14.2, 0.5, 4.4, 0.22);
      boat(b, solids, 20.6, h(20.6, -13) + 0.05, -13, -0.6, 4.6, -0.12);
      jetty(b, solids, 14.8, 0.62, -15.8, 0.1, 9, 0.8, rng);
      for (const [x, z, l] of [[11.6, -15.6, 0.4], [-12.6, -13.8, 1.8], [9.8, 4.2, 0.9]] as const) barrel(b, solids, x, h(x, z) - 0.06, z, { lying: l });
      crate(b, solids, 16.9, h(16.9, -17.6), -17.6, 0.4, 0.42, 0.7);
      crate(b, solids, 17.7, h(17.7, -18.3), -18.3, -0.2, 0.36, 0.6);
      tent(b, solids, -12.8, h(-12.8, -20.8), -20.8, 0.5, 2.8, 0x6a7a86);
      lampPost(b, solids, -8, h(-8, -19), -19, 0.4);
      lampPost(b, solids, 13.6, h(13.6, -16.6), -16.6, 0);
      lampPost(b, solids, 26.4, h(26.4, -18.6), -18.6, 2.6);
      table(b, solids, -10.6, h(-10.6, -20.2), -20.2, 0.3);
      for (const [x, z, k] of [[-3.8, -18.2, 1], [-2.6, -18.6, 0], [-1.2, -18.1, 1], [0.4, -18.7, 0], [2, -18.2, 0], [3.4, -18.6, 1]] as const) grave(b, x, h(x, z), z, 0.2 * x, { helmet: !!k });
      for (const [x, z] of [[-14, 8], [-11.6, 9.4], [12.6, 8.6], [15, 6], [16.2, 3]] as const) rock(b, x, h(x, z) + 0.1, z, rng.range(0.5, 1), rng, 0x5e6470, 0.3, solids);
      for (const [x, z] of [[-24.6, -18.2], [-21.4, -17]] as const) pole(b, solids, x, h(x, z) + 0.2, z);
      wayside(b, solids, -26, h(-26, -21.6), -21.6, 0.6);
      cairn(b, 9.4, h(9.4, -17.4), -17.4, rng);
      arrows(b, 0, -16.4, 5, 16, h, rng, 3);
    },
    cloth: (b, h, rng) => {
      for (const [ax, az, bx, bz] of [[-20, 12, -16.6, 13.4], [-16.6, 13.4, -13, 14], [-13, 14, -9.4, 13.4], [1.4, 18.6, 4.8, 19.4]] as const) clothLine(b, ax, 1.7, az, bx, 1.7, bz, 'net', rng);
      clothLine(b, -24.6, h(-24.6, -18.2) + 2.5, -18.2, -21.4, h(-21.4, -17) + 2.5, -17, 'net', rng);
      rag(b, -6.4, h(-6.4, -18.4), -18.4, 0.4, 0x3a4a6a, 2.8);
      rag(b, 6, h(6, -18), -18, 0.5, 0x6a2a2a, 2.4);
      rag(b, -16.4, 0, 2.6, 0.4, 0x9aa0a8, 4.6);
    },
    flora: [{ kind: 'reed', count: 190, on: 'shore', group: 8 }, { kind: 'shrub', count: 22, on: 'grass' }, { kind: 'pineShrub', count: 20, on: 'grass' }, { kind: 'bell', count: 120, on: 'grass', group: 7 }, { kind: 'daisy', count: 90, on: 'grass', group: 6 }, { kind: 'fern', count: 40, on: 'trees' }],
    life: [{ kind: 'moth', x: 13.8, z: -16.6, r: 2.2, count: 8 }, { kind: 'moth', x: -8, z: -19, r: 2.2, count: 8 }, { kind: 'fish', x: 4, z: 14, r: 9, count: 9 }, { kind: 'fish', x: -12, z: 10, r: 6, count: 6 }, { kind: 'gull', x: 11, z: -13.6, r: 3.6, count: 6 }],
  },

  bamboo: {
    room: [[-17.4, -8, 5.4], [11.8, 3, 3], [-6, 14.2, 1.6], [bend(18), 18, 3.6], [bend(-19), -19, 3.6]],
    falls: [{ x: -19.2, z: -8, top: 9.6, foot: 2.75, half: 1.7, turn: Math.PI / 2, count: 850, ledges: [0.4, 0.74] }],
    props: (b, h, rng, solids) => {
      cliff(b, solids, -19.4, -8, Math.PI / 2, 7.5, 2.9, 6.6, { at: 0, half: 1.7 }, rng, 0x6a7068);
      bell(b, solids, 11.8, h(11.8, 3), 3, 1.35, 0.8);
      wayside(b, solids, -3.7, h(-3.7, -11), -11, 0.3);
      wayside(b, solids, 3.4, h(3.4, -11.2), -11.2, -0.3);
      for (let i = 0; i < 9; i++) {
        const z = 24.4 - i * 0.95;
        guardian(b, solids, bend(z) - 2.5, h(bend(z) - 2.5, z), z, Math.PI / 2, 0.75 + (i % 3) * 0.12);
      }
      for (let i = 0; i < 6; i++) {
        const z = -16 - i * 1.1;
        guardian(b, solids, bend(z) + 2.5, h(bend(z) + 2.5, z), z, -Math.PI / 2, 0.75 + (i % 3) * 0.12);
      }
      slabs(b, (t) => [bend(26 - t * 13), 26 - t * 13], 18, h, rng);
      slabs(b, (t) => [bend(-11 - t * 12), -11 - t * 12], 15, h, rng);
      slabs(b, (t) => [Math.cos(t * 6.28) * 6.4, Math.sin(t * 6.28) * 6.4], 40, h, rng, 0.62);
      jar(b, solids, 6.9, h(6.9, 7.2), 7.2, 1.1, 0x6a7068);
      bucket(b, 6.2, h(6.2, 7.7), 7.7);
      woodpile(b, solids, -6, h(-6, 14.2), 14.2, 0.5, 2.4, 4, rng);
      table(b, solids, -8.3, h(-8.3, -2.4), -2.4, 1.4);
      for (const [x, z, n] of [[8.8, -3.6, 5], [-8.9, 3.4, 6], [3.9, 14.4, 4], [-4.2, -14, 5]] as const) cairn(b, x, h(x, z), z, rng, n);
      log(b, solids, 9.6, h(9.6, 12), 12, 0.8, 2.6, 0.22, rng);
      for (const z of [18, -19]) for (const s of [-2.1, 2.1]) pole(b, solids, bend(z) + s, h(bend(z) + s, z) + 0.6, z);
      for (const [x, z] of [[-14.2, -5.4], [-15, -11], [-13.4, 1.6], [-15.6, 6.8]] as const) rock(b, x, h(x, z) + 0.1, z, rng.range(0.4, 0.8), rng, 0x6a7068, 0.9, solids);
      fence(b, bend(23) + 2.4, 23, bend(17) + 2.6, 17, h, rng, solids);
      fence(b, bend(-15) - 2.6, -15, bend(-22) - 2.4, -22, h, rng, solids);
    },
    cloth: (b, h, rng) => {
      for (const z of [18, -19]) clothLine(b, bend(z) - 2.1, h(bend(z) - 2.1, z) + 3.05, z, bend(z) + 2.1, h(bend(z) + 2.1, z) + 3.05, z, 'lanterns', rng, LANTERN);
      clothLine(b, bend(12.5) - 1.7, h(bend(12.5), 12.5) + 2.75, 12.5, bend(12.5) + 1.7, h(bend(12.5), 12.5) + 2.75, 12.5, 'strips', rng, [0xf6f0e0]);
      clothLine(b, bend(-12.5) - 1.7, h(bend(-12.5), -12.5) + 2.75, -12.5, bend(-12.5) + 1.7, h(bend(-12.5), -12.5) + 2.75, -12.5, 'strips', rng, [0xf6f0e0]);
    },
    flora: [
      { kind: 'fern', count: 170, on: 'grass', group: 4 }, { kind: 'sprout', count: 90, on: 'trees' }, { kind: 'litter', count: 520, on: 'trees', colors: [0xc8b45a, 0x9aa04a, 0xa88a4a] }, { kind: 'shrub', count: 36, on: 'grass' },
      { kind: 'bell', count: 110, on: 'edge', group: 6 }, { kind: 'butterbur', count: 60, on: 'shore', group: 4 }, { kind: 'reed', count: 34, on: 'shore', group: 4 }, { kind: 'daisy', count: 50, on: 'edge', group: 5 },
    ],
    life: [{ kind: 'butterfly', x: -5, z: 6, r: 8, count: 12 }, { kind: 'dragonfly', x: -14.6, z: -3, r: 4, count: 8 }, { kind: 'sparrow', x: 2, z: 20, r: 3.4, count: 7 }, { kind: 'moth', x: 4, z: -18, r: 5, count: 8 }],
  },

  cape: {
    room: [[-17.4, 14.6, 4], [-9, 16.2, 4], [13.4, 15.8, 4], [2, 24, 5], [-22, -11, 3]],
    spring: {
      x: 2, z: 26.4, turn: Math.PI, half: 8, rise: 12.5, color: 0x5a5462, tint: 0xc0a8c0,
      falls: [{ at: 0, half: 2.3, count: 1000 }, { at: -5, half: 0.8, count: 240, top: -2.2 }], ledges: [0.3, 0.64],
      pool: 3.3, brook: [[8, 20.6, 1.2], [15, 20.8, 1.1], [23, 18.6, 1.1], [31, 14.6, 1.2], [38, 10.4, 1.4], [48, 6, 2], [60, 2, 3]],
      stones: [[4.6, 21.8, 0.7], [11.6, 20.4, 0.45], [19, 20.2, 0.5], [-0.6, 21.6, 0.5]],
      trail: [[0, 6], [1.4, 12], [2, 18.4], [2, 21]],
    },
    props: (b, h, rng, solids) => {
      // His tower over the sea, stakes along the edge, and what the fire has left of the trees.
      drumTower(b, solids, -22, h(-22, -11), -11);
      bridge(b, solids, 9.4, h(9.4, 18.4), 20.6, 0.1, 4.4, 1, rng);
      gate(b, solids, 2, h(2, 18.4), 18.4, 0, 2, 3.6, 0x4a3430);
      for (const k of [-1, 1]) lantern(b, solids, 2 + k * 2.4, h(2 + k * 2.4, 19.6), 19.6);
      slabs(b, (t) => [2 + Math.sin(t * 5) * 0.4, 9.4 + t * 9.6], 14, h, rng, 0.9);
      for (const [x, z, t] of [[-16.6, -16.6, 0.8], [15.6, -15, -0.7], [6.4, -22, 0.1], [-6.8, -22.4, -0.1]] as const) barricade(b, solids, x, h(x, z), z, t, 3, rng);
      for (const [x, z, q] of [[-8.6, -14.6, 0.3], [6.6, -13.4, 0.26], [16.4, -3.4, 0.3], [-17.6, -5.8, 0.28], [-5.4, 1.4, 0.24], [10.2, 3, 0.26]] as const) stump(b, solids, x, h(x, z), z, q);
      for (const [x, z, t] of [[-15, -8.6, 0.6], [14.4, -13.4, -0.8]] as const) log(b, solids, x, h(x, z), z, t, 3, 0.24, rng, false);
      for (const [x, z, q] of [[-24.6, -3, 1.5], [-26.2, -5, 0.9], [23.6, -8, 1.4], [22.6, -10.6, 0.9], [4.6, -26, 1.5], [-10, -24.6, 1.2], [-24, 19, 1.3]] as const) rock(b, x, h(x, z) + q * 0.15, z, q, rng, 0x5a5462, 0.1, solids);
      cart(b, solids, -21, h(-21, 9.8), 9.8, 0.9, { broken: true });
      felt(b, solids, -17.4, h(-17.4, 14.6), 14.6, 2.7, 2.3);
      felt(b, solids, -9, h(-9, 16.2), 16.2, 3.1, 2.5, 0xb8a890);
      felt(b, solids, 13.4, h(13.4, 15.8), 15.8, -2.8, 2.6);
      spearRack(b, solids, -4.4, h(-4.4, 12.6), 12.6, 3.1, 2.4, true);
      spearRack(b, solids, 17.4, h(17.4, 12), 12, 2.6, 1.9, false);
      warDrum(b, solids, 8.8, h(8.8, 11.8), 11.8, 0.3, 1.25);
      warDrum(b, solids, -12.8, h(-12.8, 12.4), 12.4, -0.3);
      table(b, solids, 0.4, h(0.4, 13.2), 13.2, 0.1);
      cart(b, solids, 20.6, h(20.6, 13), 13, 1.1, { load: 'crates' });
      for (const [x, z, t, l] of [[-22.4, 4.2, 0.4, 3.2], [-22.8, 11.6, -0.3, 3], [22.4, 5.4, -0.5, 3], [-18.6, 1.6, 0.9, 2.8], [17.8, -6, 0.6, 3]] as const) barricade(b, solids, x, h(x, z), z, t, l, rng);
      for (const [x, z] of [[-14.6, 11.4], [-14, 10.9], [10.8, 13], [2.2, 12.4]] as const) barrel(b, solids, x, h(x, z), z, { scale: 0.95 });
      for (const [x, z] of [[21.8, 11.2], [22.4, 11.8]] as const) crate(b, solids, x, h(x, z), z, x, 0.42, 0.75);
      for (const [x, z, k] of [[-12.4, -8, 1], [-11.2, -9.2, 0], [9.6, -12.4, 1], [11, -6.6, 0], [-10.6, 2.8, 0]] as const) grave(b, x, h(x, z), z, x, { helmet: !!k });
      arrows(b, -9, -7, 4, 14, h, rng, 0.8);
      arrows(b, 9, -8, 4, 14, h, rng, -0.6);
      for (const [x, z, t, s, c] of [[-44, -58, 0.7, 28, 0x7a2a26], [6, -82, 1.9, 34, 0xc8b0a0], [52, -56, 2.6, 28, 0x7a2a26], [92, -14, 3, 32, 0xc8b0a0], [-86, -34, 0.2, 32, 0x7a2a26], [36, -122, 1.4, 36, 0x7a2a26]] as const) ship(b, x, -0.7, z, t, s, c);
      log(b, solids, 14.8, h(14.8, 4.6), 4.6, 0.4, 2.8, 0.24, rng, false);
    },
    cloth: (b, h, rng) => {
      for (const [x, z, c] of [[-20.4, 6.2, 0x2a1d2c], [-14.8, 5.6, 0x7a1f1a], [15.6, 6.4, 0x2a1d2c], [20.6, 7.2, 0x7a1f1a], [-6.4, -17.4, 0x7a1f1a], [11.4, -15, 0x2a1d2c], [-22.4, -7.4, 0x7a1f1a], [17.8, -12.4, 0x7a1f1a]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 2.9);
      clothLine(b, -14.9, h(-14.9, 13) + 2.5, 13.4, -11.4, h(-11.4, 14) + 2.5, 14.4, 'flags', rng, [0x7a1f1a, 0xcfa23e, 0x2a1d2c]);
    },
    flora: [{ kind: 'charred', count: 170, on: 'open', group: 6 }, { kind: 'charred', count: 90, on: 'edge', group: 5 }, { kind: 'thistle', count: 130, on: 'grass', group: 5 }, { kind: 'heather', count: 90, on: 'edge', group: 6 }, { kind: 'pineShrub', count: 24, on: 'grass' }, { kind: 'fern', count: 30, on: 'grass', at: [2, 22, 8] }, { kind: 'reed', count: 50, on: 'shore', group: 5 }, { kind: 'litter', count: 160, on: 'open', colors: [0x3a2c30, 0x5a4038, 0x8a5a3a] }],
    life: [{ kind: 'crow', x: -11, z: -6, r: 5, count: 7 }, { kind: 'crow', x: 11, z: -8, r: 5, count: 7 }, { kind: 'gull', x: 0, z: -19, r: 6, count: 7 }, { kind: 'moth', x: 2, z: 13, r: 5, count: 8 }],
  },

  beacon: {
    room: [[8.4, -3.6, 3], [-18, -12, 4]],
    spring: {
      x: -20, z: -13.5, turn: 1.116, half: 6.5, rise: 11, color: 0x6c655e, tint: 0x90a8c0, falls: [{ at: 0, half: 1.9, count: 950 }, { at: 3.9, half: 0.7, count: 220, top: -1.8 }], ledges: [0.3, 0.62],
      pool: 2.8, brook: [[-14.4, -18.4, 1.1], [-13, -25, 1], [-14.4, -33, 1.1], [-18, -43, 1.2], [-22, -56, 1.5]],
      stones: [[-15.6, -10.4, 0.5], [-13.6, -21, 0.45], [-17.4, -15, 0.5]],
      trail: [[-3.4, -2.6], [-8, -5.4], [-12.6, -8.6], [-15, -10.6]],
      water: { speed: 1.6, shallow: 0x34444e, deep: 0x101a26, streaks: 120, ripple: 0.7 },
    },
    props: (b, h, rng, solids) => {
      // The keeper's hut, the gate he kept painted, and the way to his water.
      house(b, 13.6, h(13.6, 6.4) - 0.15, 6.4, 1.45, 2.6, 2, 'warm', solids);
      woodpile(b, solids, 12, h(12, 10), 10, 0.2, 2.2, 5, rng);
      for (const [x, z, k] of [[10.6, 9, 1], [10.2, 3.6, 0.8]] as const) jar(b, solids, x, h(x, z), z, k);
      stump(b, solids, 10.4, h(10.4, 7.4), 7.4, 0.32, true);
      fence(b, 17, 1.6, 18.4, 10.6, h, rng, solids);
      gate(b, solids, 0.3, h(0.3, 14.2), 14.2, 0, 1.9, 3.5, 0xa83222);
      slabs(b, (t) => [-4.6 - t * 10, -3.4 - t * 6.6 + Math.sin(t * 5) * 0.4], 16, h, rng, 0.9);
      for (const [x, z] of [[-13.2, -7], [-12.4, -10.6]] as const) lantern(b, solids, x, h(x, z), z);
      wayside(b, solids, -15.4, h(-15.4, -5.6), -5.6, 2);
      bucket(b, -13, h(-13, -9), -9);
      bucket(b, 4.4, h(4.4, -3.8), -3.8, 1.2);
      for (const [x, z, q] of [[-12.6, 6.8, 1.2], [-14, 5.4, 0.7], [10.4, 14, 1], [-8.6, 15, 0.9], [14.6, -8, 1.3], [15.8, -6.6, 0.7]] as const) rock(b, x, h(x, z) + q * 0.15, z, q, rng, 0x6c655e, 0.3, solids);
      for (const [x, z, n] of [[-6.6, 9.6, 5], [6.8, 11.4, 6], [-7.2, 18, 5]] as const) cairn(b, x, h(x, z), z, rng, n);
      woodpile(b, solids, -5.9, h(-5.9, -8.2), -8.2, 0.5, 2.8, 6, rng);
      woodpile(b, solids, 5.4, h(5.4, -8.6), -8.6, -0.4, 2.8, 6, rng);
      woodpile(b, solids, -9.6, h(-9.6, -3), -3, 1.4, 2, 4, rng);
      tent(b, solids, 8.4, h(8.4, -3.6), -3.6, -1.2, 3, 0x5a6a5a);
      stump(b, solids, -6.6, h(-6.6, 2.4), 2.4, 0.34, true);
      for (const [x, z] of [[-7.2, 1.7], [-5.9, 3.1], [-7.4, 3]] as const) rock(b, x, h(x, z) + 0.02, z, 0.1, rng, 0xc9a274, 0);
      barrel(b, solids, 6.6, h(6.6, -6.2), -6.2, { open: true });
      barrel(b, solids, 7.3, h(7.3, -6.7), -6.7, { open: true, scale: 0.9 });
      bucket(b, 5.9, h(5.9, -5.6), -5.6);
      bucket(b, 6.2, h(6.2, -7.1), -7.1, 1.4);
      cart(b, solids, 8, h(8, 2.4), 2.4, 0.7, { load: 'straw' });
      for (const [x, z] of [[6.7, 4.2], [7.4, 4.9], [-8.4, -2.6]] as const) sheaf(b, x, h(x, z), z, 1.05);
      warDrum(b, solids, -7.6, h(-7.6, -0.8), -0.8, 0.8);
      table(b, solids, 5.6, h(5.6, -1.6), -1.6, 0.4);
      const path = (z: number): number => -Math.sin(z * 0.4) * 0.5;
      for (const z of [5.5, 10.5, 15.5, 20.5]) for (const s of [-1.9, 1.9]) lampPost(b, solids, path(z) + s, h(path(z) + s, z), z, s > 0 ? Math.PI : 0);
      for (const z of [8, 18]) for (const s of [-1.8, 1.8]) pole(b, solids, path(z) + s, h(path(z) + s, z) + 0.7, z);
      wayside(b, solids, 2.9, h(2.9, 22.6), 22.6, -1.9);
      for (const [x, z, s] of [[-2.8, 22.8, 1], [-3, 22, 0.8], [-3.1, 21.2, 0.9], [-3, 13, 0.8], [3.1, 13.2, 0.9]] as const) guardian(b, solids, x, h(x, z), z, x < 0 ? 1.5 : -1.5, s);
      for (const [x, z, k] of [[-9.4, -7, 1], [-10, -5.8, 0], [-9.8, -4.6, 1]] as const) grave(b, x, h(x, z), z, 0.8, { helmet: !!k });
      cairn(b, 4.4, h(4.4, 6.6), 6.6, rng, 6);
      fence(b, -20, 6.4, -12, 5, h, rng, solids);
      arrows(b, -2, 1, 5, 12, h, rng, 0.2);
    },
    cloth: (b, h, rng) => {
      const path = (z: number): number => -Math.sin(z * 0.4) * 0.5;
      for (const z of [8, 18]) clothLine(b, path(z) - 1.8, h(path(z) - 1.8, z) + 3.1, z, path(z) + 1.8, h(path(z) + 1.8, z) + 3.1, z, z === 8 ? 'lanterns' : 'strips', rng, z === 8 ? LANTERN : [0xf0ead8]);
      clothLine(b, 10.4, h(10.4, 4) + 2.6, 4, 5.8, h(5.8, -0.4) + 2.6, -0.4, 'flags', rng, [0x2f4488, 0xf0ead8, 0xa9281f]);
      clothLine(b, -13.2, h(-13.2, -7) + 2.3, -7.2, -12.4, h(-12.4, -10.6) + 2.3, -10.4, 'strips', rng, [0xf0ead8]);
      rag(b, -8.8, h(-8.8, 1.4), 1.4, 0.4, 0x2f4488, 3);
      rag(b, 9.6, h(9.6, 0), 0, 0.4, 0x7a1f1a, 2.7);
    },
    flora: [{ kind: 'bell', count: 150, on: 'grass', group: 7 }, { kind: 'daisy', count: 150, on: 'edge', group: 6 }, { kind: 'daisy', count: 80, on: 'grass', group: 7 }, { kind: 'shrub', count: 26, on: 'grass' }, { kind: 'pineShrub', count: 22, on: 'grass' }, { kind: 'fern', count: 40, on: 'grass', at: [-16, -11, 7] }, { kind: 'reed', count: 40, on: 'shore', group: 5 }, { kind: 'thistle', count: 60, on: 'grass', group: 5 }, { kind: 'litter', count: 140, on: 'open', colors: [0xc9a274, 0x8a6a48] }],
    life: [{ kind: 'moth', x: 0, z: 10, r: 4, count: 14 }, { kind: 'moth', x: 0, z: 19, r: 4, count: 10 }, { kind: 'crow', x: -8, z: -4, r: 3, count: 4 }],
  },

  harbour: {
    room: [[-14.6, 11.6, 3.6], [22.4, 14.2, 3]],
    props: (b, h, rng, solids) => {
      felt(b, solids, -14.6, h(-14.6, 11.6), 11.6, 2.7, 2.5, 0x8a8478);
      tent(b, solids, 22.4, h(22.4, 14.2), 14.2, -0.4, 3, 0x5a4a48);
      tent(b, solids, -22.6, h(-22.6, 1.6), 1.6, 0.3, 2.8, 0x4a5058);
      for (const [x, z] of [[4.2, 5.8], [-17.4, 6.4]] as const) hearth(b, x, z, h, rng);
      log(b, solids, 5.6, h(5.6, 7.3), 7.3, 0.5, 1.8, 0.2, rng, false);
      log(b, solids, 2.5, h(2.5, 6.8), 6.8, -0.9, 1.6, 0.2, rng, false);
      // Timber, the way it came down from the hills.
      for (const [x, z, t, n] of [[-3.4, 13.8, 0.1, 6], [4.6, 13.4, -0.08, 5], [14.8, 3.2, 1.5, 4]] as const) woodpile(b, solids, x, h(x, z), z, t, 3.2, n, rng);
      for (const [x, z, s] of [[-12, -3.4, 1], [-11.3, -3.9, 0.9], [-12.2, -4.2, 0.95], [4.4, -4, 1], [5.1, -3.6, 0.9], [13.4, -3.8, 1], [19.4, -3.4, 0.95], [18.8, -4, 1]] as const) barrel(b, solids, x, h(x, z), z, { scale: s });
      for (const [x, z, t, k, y] of [[-5.4, -4.4, 0.3, 0.45, 0.8], [-4.4, -4.7, -0.2, 0.4, 0.7], [8.8, -2.6, 0.5, 0.45, 0.8], [9.7, -3, 0.1, 0.5, 0.9], [20.4, -2.2, 0.7, 0.42, 0.75], [-19.8, -2.8, 0.2, 0.5, 0.9]] as const) crate(b, solids, x, h(x, z), z, t, k, y);
      for (const [x, z, t, l] of [[24.6, 4, 0.5, 2.8], [24.8, 12.4, -0.4, 2.8], [-26, 11.8, 1.1, 3]] as const) barricade(b, solids, x, h(x, z), z, t, l, rng);
      spearRack(b, solids, -10.6, h(-10.6, 12.4), 12.4, 0.1, 2.2, true);
      spearRack(b, solids, 16, h(16, 12.8), 12.8, -0.2, 2, false);
      warDrum(b, solids, 7.6, h(7.6, 11.4), 11.4, -0.4, 1.2);
      table(b, solids, 17.6, h(17.6, 5.8), 5.8, 0.4);
      cart(b, solids, 10.4, h(10.4, 6.2), 6.2, 0.9, { load: 'crates' });
      stump(b, solids, -7.4, h(-7.4, 14.6), 14.6, 0.36, true);
      stump(b, solids, 0.8, h(0.8, 15), 15, 0.32);
      for (const x of [-15.5, 1, 16.5]) for (const s of [-1.7, 1.7]) lampPost(b, solids, x + s, h(x + s, -4.8), -4.8, s > 0 ? Math.PI : 0);
      for (const [x, z] of [[-11.6, -7.6], [6.6, -8.2]] as const) boat(b, solids, x, h(x, z) + 0.08, z, 0.3, 4.4, 0.1);
      boat(b, solids, 10.4, -0.28, -15.4, 0.4, 4.4, 0.02);
      wreck(b, solids, -26, -0.7, -14, 0.9, 11, rng);
      for (const [x, z, t, s] of [[-48, -66, 0.6, 26], [30, -78, 2.1, 30], [-8, -96, 1.5, 34], [70, -52, 2.7, 28]] as const) ship(b, x, -0.7, z, t, s, 0x2a2228);
      for (const [x, z] of [[25.6, 6.2], [25.6, 10.8], [-9.4, 9.4], [-3, 9]] as const) pole(b, solids, x, h(x, z) + 0.7, z);
    },
    cloth: (b, h, rng) => {
      clothLine(b, 25.6, h(25.6, 6.2) + 3.1, 6.2, 25.6, h(25.6, 10.8) + 3.1, 10.8, 'flags', rng, [0x7a1f1a, 0xcfa23e, 0x2a1d2c]);
      clothLine(b, -9.4, h(-9.4, 9.4) + 2.6, 9.4, -3, h(-3, 9) + 2.6, 9, 'lanterns', rng, LANTERN);
      for (const [x, z, c] of [[-19.6, 13, 0x7a1f1a], [12.8, -2.4, 0x2a1d2c], [-9.4, -2.6, 0x7a1f1a], [19.8, 8.4, 0x2a1d2c]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 2.8);
    },
    flora: [
      { kind: 'reed', count: 110, on: 'shore', group: 7 }, { kind: 'pineShrub', count: 34, on: 'grass' }, { kind: 'shrub', count: 26, on: 'grass' }, { kind: 'thistle', count: 80, on: 'grass', group: 5 },
      { kind: 'bell', count: 90, on: 'grass', group: 6 }, { kind: 'fern', count: 50, on: 'trees' }, { kind: 'litter', count: 200, on: 'open', colors: [0xb08a5a, 0x8a6a48, 0x5a4a3a] },
    ],
    life: [{ kind: 'moth', x: 1, z: -4.8, r: 2.6, count: 10 }, { kind: 'moth', x: -15.5, z: -4.8, r: 2.6, count: 8 }, { kind: 'moth', x: 16.5, z: -4.8, r: 2.6, count: 8 }, { kind: 'gull', x: 8.4, z: -5.4, r: 4, count: 6 }, { kind: 'crow', x: -8, z: 12.6, r: 3, count: 5 }, { kind: 'fish', x: -7, z: -15, r: 5, count: 8 }],
  },

  temple: {
    falls: [{ x: ICE_FALL[0], z: ICE_FALL[1], top: TERRACE + 7.4, foot: TERRACE - 0.3, half: ICE_FALL[2], turn: 0.9, count: 720, color: 0xa8d0e4, ledges: [0.34, 0.68] }],
    props: (b, h, rng, solids) => {
      for (const [x, z] of [[-4.6, -9.4], [5, -11]] as const) {
        // Iron bowls on three legs, for the fires in the yard.
        const y = h(x, z);
        for (let i = 0; i < 3; i++) rock(b, x + Math.cos(i * 2.09) * 0.2, y + 0.3, z + Math.sin(i * 2.09) * 0.2, 0.2, rng, 0x3a3c42, 0);
        jar(b, solids, x, y + 0.28, z, 0.95, 0x34363c);
      }
      const heap = (x: number, z: number, r: number): void => void b.blob(V(x, h(x, z) - r * 0.12, z), V(r * 1.25, r * 0.5, r), { color: 0xe8eff5, mat: Mat.snow }, 8, (n) => 1 + 0.12 * Math.sin(n.x * 4 + x) * Math.cos(n.z * 3 + z));
      for (const [x, z, r] of [[-7.4, -14.4, 1.1], [7.6, -15.8, 0.9], [-3.8, 4.6, 0.8], [4.2, 4.5, 0.9], [12.6, 1.4, 1.1], [-12.2, 1.6, 1], [-3.4, 19.6, 0.8], [3.5, 19.8, 0.9], [-11.4, -5, 0.9], [14.4, -9.8, 1.2], [3.6, 10, 0.6], [-3.7, 13.4, 0.7], [8.4, 11.2, 1.1], [-9.4, 13, 1.2]] as const) heap(x, z, r);
      for (const [x, z, k] of [[-13, 0.2, 0], [-12.2, -0.6, 1], [-11.4, 0.4, 0], [-12.6, -2, 0], [-11.6, -2.6, 1], [-10.6, -1.2, 0]] as const) grave(b, x, h(x, z), z, 0.3 + x, { helmet: !!k });
      for (const [x, z, s] of [[-2.9, 21.6, 1], [-3.1, 22.5, 0.8], [2.9, 21.8, 0.9], [3.1, 22.7, 1], [2.9, 23.6, 0.8]] as const) guardian(b, solids, x, h(x, z), z, x < 0 ? 1.4 : -1.4, s);
      wayside(b, solids, 5, h(5, 25.4), 25.4, -1.7);
      cairn(b, 7.2, h(7.2, 18), 18, rng, 6);
      cairn(b, -6, h(-6, 20.6), 20.6, rng, 5, 0.8);
      woodpile(b, solids, 9.6, h(9.6, -16), -16, 0.1, 2.4, 5, rng);
      bucket(b, 7.2, h(7.2, -13.4), -13.4);
      barrel(b, solids, -6.4, h(-6.4, -13.4), -13.4, { open: true });
      stump(b, solids, 12.4, h(12.4, -13.6), -13.6, 0.34, true);
      slabs(b, (t) => [Math.sin(t * 7) * 0.25, 27 - t * 38], 52, h, rng, 1.05, ICY);
      slabs(b, (t) => [1 + t * 8, -6 + Math.sin(t * 4) * 0.4], 10, h, rng, 0.9, ICY);
      for (const [x, z] of [[-6.4, 0.2], [6, 0.4], [6.6, -8.8], [-6.6, -7.4]] as const) pole(b, solids, x, h(x, z) + 0.7, z);
    },
    cloth: (b, h, rng) => {
      clothLine(b, -6.4, h(-6.4, 0.2) + 3.1, 0.2, 6, h(6, 0.4) + 3.1, 0.4, 'flags', rng, [0xc8402c, 0xe0a83c, 0x3a6a9a, 0xf0ece0, 0x4a8a5a]);
      clothLine(b, -6.4, h(-6.4, 0.2) + 3.1, 0.2, -6.6, h(-6.6, -7.4) + 3.1, -7.4, 'lanterns', rng, LANTERN);
      clothLine(b, 6, h(6, 0.4) + 3.1, 0.4, 6.6, h(6.6, -8.8) + 3.1, -8.8, 'lanterns', rng, LANTERN);
      clothLine(b, -2.3, h(-2.3, 18.6) + 3.1, 18.6, 2.3, h(2.3, 18.6) + 3.1, 18.6, 'strips', rng, [0xf6f2e8]);
      for (const [x, z, c] of [[-5, 27, 0xc8402c], [5.6, 8.6, 0xe0a83c], [-5.2, 9.4, 0xc8402c]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 2.8);
    },
    flora: [
      { kind: 'snowShrub', count: 62, on: 'grass' }, { kind: 'plum', count: 9, on: 'edge' }, { kind: 'plum', count: 10, on: 'grass' }, { kind: 'reed', count: 40, on: 'shore', group: 5 },
      { kind: 'litter', count: 130, on: 'open', colors: [0xe08098, 0xf0b0c0, 0xc86080] },
    ],
    life: [{ kind: 'sparrow', x: 3, z: -4, r: 3.4, count: 8 }, { kind: 'crow', x: -12, z: -1, r: 2.6, count: 5 }, { kind: 'fish', x: -17, z: -12, r: 1.4, count: 4 }],
  },

  falls: {
    falls: FALLS.map(([x, z, half, tall], i) => ({ x, z: z + 0.3, top: 0.7 + tall, foot: 0.75, half, turn: i === 1 ? 0.16 : i === 2 ? -0.16 : 0, count: i ? 460 : 1250, ledges: i ? [0.4, 0.72] : [0.26, 0.55, 0.8] })),
    room: [[-11.6, 6.4, 2.6], [12.8, -6.4, 2.6], [-13, -18.6, 2.6], [12.4, -1.4, 2.6]],
    props: (b, h, rng, solids) => {
      hearth(b, 8.4, -7.4, h, rng);
      tent(b, solids, 13, h(13, -1.2), -1.2, -1.4, 2.9, 0x7a6a4a);
      log(b, solids, 7.4, h(7.4, -5.9), -5.9, 0.4, 1.7, 0.2, rng, false);
      log(b, solids, -11.4, h(-11.4, 16.6), 16.6, 0.6, 3.4, 0.28, rng);
      log(b, solids, 8.4, h(8.4, 17.4), 17.4, -0.5, 3.2, 0.26, rng);
      log(b, solids, -6.2, h(-6.2, -11.2), -11.2, 1.2, 2.6, 0.24, rng);
      stump(b, solids, -12.2, h(-12.2, 1.4), 1.4, 0.36);
      stump(b, solids, 12, h(12, 8.8), 8.8, 0.32, true);
      spearRack(b, solids, 9.6, h(9.6, -12.2), -12.2, -0.4, 1.9, true);
      spearRack(b, solids, -12.8, h(-12.8, 10.2), 10.2, 0.5, 1.8, false);
      barrel(b, solids, 13.8, h(13.8, -9.2), -9.2);
      barrel(b, solids, 13.2, h(13.2, -9.9), -9.9, { open: true });
      crate(b, solids, -14, h(-14, 3.8), 3.8, 0.3, 0.42, 0.75);
      crate(b, solids, -14.4, h(-14.4, -15.8), -15.8, 0.1, 0.45, 0.8);
      barricade(b, solids, -5, h(-5, 14.4), 14.4, 0.2, 2.6, rng);
      barricade(b, solids, -5.8, h(-5.8, -8.4), -8.4, -0.3, 2.4, rng);
      warDrum(b, solids, -13.4, h(-13.4, -10.6), -10.6, 1.3);
      for (const [x, z, f] of [[6.9, -8.8, 0xb8c4cc], [9.8, -5.6, 0x8a6a50]] as const) basket(b, x, h(x, z), z, rng, f);
      bucket(b, 7.2, h(7.2, -9.8), -9.8);
      wayside(b, solids, -5.4, h(-5.4, 23.4), 23.4, -1.6);
      for (const [x, z, s] of [[-11.2, 23.6, 1], [-11.5, 22.8, 0.8], [-11.3, 22, 0.9], [-5.8, -21.4, 0.9], [-6.6, -21.8, 0.75]] as const) guardian(b, solids, x, h(x, z), z, x < -10 ? 1.5 : 0.4, s);
      for (const [x, z, n, s] of [[-5.6, 5.4, 5, 0.9], [6.2, 3.6, 6, 1], [-6.4, -4.6, 5, 0.9], [7.2, 12, 4, 1], [-9.4, -22.6, 6, 1]] as const) cairn(b, x, h(x, z), z, rng, n, s);
      slabs(b, (t) => [-8.6 - Math.sin((26 - t * 44) * 0.17) * 1.5, 26 - t * 44], 50, h, rng, 0.85);
      arrows(b, -7, 4, 2.6, 9, h, rng, 0.8);
      for (const [x, z] of [[-10.4, 20.4], [-6.2, 20.2]] as const) pole(b, solids, x, h(x, z) + 0.7, z);
    },
    cloth: (b, h, rng) => {
      clothLine(b, -10.4, h(-10.4, 20.4) + 3.1, 20.4, -6.2, h(-6.2, 20.2) + 3.1, 20.2, 'strips', rng, [0xf0ead8]);
      for (const [x, z, c] of [[-14.2, 8.4, 0x7a1f1a], [11.2, -11.4, 0x7a1f1a], [-10.2, -20.8, 0x7a1f1a]] as const) rag(b, x, h(x, z), z, 0.4 + x, c, 2.7);
    },
    fires: (h) => [camp(8.4, -7.4, h, 1.05), camp(-10.4, 9.4, h, 0.95), camp(-9.6, -20.2, h, 1.05)],
    flora: [
      { kind: 'fern', count: 110, on: 'trees' }, { kind: 'fern', count: 50, on: 'grass', group: 4 }, { kind: 'lily', count: 80, on: 'grass', group: 8 }, { kind: 'bell', count: 110, on: 'grass', group: 7 }, { kind: 'daisy', count: 90, on: 'edge', group: 6 },
      { kind: 'butterbur', count: 80, on: 'shore', group: 4 }, { kind: 'reed', count: 110, on: 'shore', group: 6 }, { kind: 'shrub', count: 40, on: 'grass' }, { kind: 'litter', count: 260, on: 'trees' },
    ],
    life: [{ kind: 'butterfly', x: -8, z: 14, r: 8, count: 13 }, { kind: 'dragonfly', x: 1, z: 3, r: 7, count: 12 }, { kind: 'fish', x: 0, z: -22, r: 5, count: 10 }, { kind: 'fish', x: -2, z: 9, r: 2.2, count: 5 }, { kind: 'sparrow', x: 8, z: 9, r: 4, count: 7 }],
  },
};
