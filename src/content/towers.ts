import * as THREE from 'three';
import type { MeshBuilder, Paint } from '../actors/builder';
import { lerp, smooth } from '../core/math';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { SceneDef } from '../world/scene';
import type { Hold, Solids } from '../world/solids';
import { bale, barrel, basket, bucket, jar, spearRack, table, warDrum } from './details';
import { crate } from './kit';

type H = (x: number, z: number) => number;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** What stands about on one floor. */
export type Room = 'store' | 'guards' | 'sleep' | 'arms' | 'shrine' | 'drum' | 'bare';
/** A tall building with real floors, stairs between them, and a way up its back for people who do not knock. */
export interface Tower {
  x: number;
  z: number;
  /** Which way the door looks: 0 is toward +z. */
  turn: number;
  /** Half its width. */
  half: number;
  /** From the ground up. The last one is an open gallery under the roof. */
  rooms: readonly Room[];
  walls: number;
  timber: number;
  roof: number;
  /** Floors with an open window in the back wall. The others keep their shutters closed. */
  windows?: readonly number[];
  /** Rods in the back wall. Without them the tower is climbed by its stairs only. */
  rods?: boolean;
  /** A lamp burns on these floors. */
  lamps?: readonly number[];
  /** Straw under the back wall, for people in a hurry. */
  straw?: boolean;
}

/** Height of a floor, thickness of what lies between two of them, and of the walls. */
export const STOREY = 3.3;
const SLAB = 0.09;
const WALL = 0.11;
/** The tower stands this much above the ground. */
export const PLINTH = 0.3;
const STAIR = { half: 0.62, from: 2.35, to: -2.35, steps: 15 } as const;
const SILL = 0.95;
const HEAD = 2.35;

export const floorOf = (level: number): number => PLINTH + level * STOREY;
/** A point inside, in the tower's own directions: x to the right of someone looking in through the door's wall from inside, z toward the door. */
export const inside = (t: Pick<Tower, 'x' | 'z' | 'turn'>, x: number, z: number): [number, number] => {
  const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
  return [t.x + c * x + s * z, t.z - s * x + c * z];
};
/** Stairs change sides from floor to floor. */
const sideOf = (level: number): 1 | -1 => (level % 2 ? 1 : -1);

type Spot = { x: number; y: number; z: number };
/** Which tower somebody is in, and on which floor. -1 is outside. */
function room(towers: readonly Tower[], grounds: readonly number[], p: Spot): { i: number; l: number; x: number; z: number; up: number } {
  for (const [i, t] of towers.entries()) {
    const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
    const [dx, dz] = [p.x - t.x, p.z - t.z];
    const [x, z] = [dx * c - dz * s, dx * s + dz * c];
    const up = p.y - grounds[i]!;
    if (Math.max(Math.abs(x), Math.abs(z)) < t.half) return { i, l: Math.min(t.rooms.length - 1, Math.max(0, Math.floor((up - PLINTH + 0.7) / STOREY))), x, z, up };
  }
  return { i: -1, l: 0, x: 0, z: 0, up: 0 };
}

/** The closed room somebody stands in, or null. The top is open to all sides. */
export function chamber(towers: readonly Tower[], grounds: readonly number[], p: Spot): Tower | null {
  const { i, l, up } = room(towers, grounds, p);
  return i >= 0 && l < towers[i]!.rooms.length - 1 && up > -0.5 ? towers[i]! : null;
}

/**
 * The next point on the way from one man to another through doors and over stairs.
 * 'straight' when nothing lies between them, 'no' when there is no way on foot.
 */
export function wayTo(towers: readonly Tower[], grounds: readonly number[], me: Spot, foe: Spot & { high: number }): { x: number; z: number } | 'straight' | 'no' {
  const a = room(towers, grounds, me);
  const b = room(towers, grounds, foe);
  // On a roof, on a wall, or on top of something: `high` is how far he is above the ground.
  if (b.i < 0 && foe.high > 2.2 && Math.abs(foe.y - me.y) > 1.6) return 'no';
  if (a.i === b.i && a.i < 0) return 'straight';
  const go = (i: number, x: number, z: number): { x: number; z: number } => {
    const [px, pz] = inside(towers[i]!, x, z);
    return { x: px, z: pz };
  };
  if (a.i < 0) {
    // In through the door: first in front of it, then over the sill.
    const t = towers[b.i]!;
    const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
    const [dx, dz] = [me.x - t.x, me.z - t.z];
    const [x, z] = [dx * c - dz * s, dx * s + dz * c];
    const W = t.half;
    if (Math.abs(x) < 0.55 && z > 0) return go(b.i, 0, W - 1);
    if (z > W + 0.7) return go(b.i, 0, W + 1.1);
    // Round the corners first.
    if (Math.abs(x) > W + 0.5) return go(b.i, Math.sign(x) * (W + 1.3), W + 1.6);
    return go(b.i, Math.sign(x || 1) * (W + 1.5), z);
  }
  const t = towers[a.i]!;
  const W = t.half;
  const to = b.i === a.i ? b.l : 0;
  const lane = W - WALL - STAIR.half;
  const edge = W - WALL - STAIR.half * 2 - 0.65;
  const { x, z } = a;
  // On a flight of stairs: between which floors, and how far along.
  const flight = (p: typeof a): number => {
    const l = p.up < floorOf(p.l) - 0.12 ? p.l - 1 : p.up > floorOf(p.l) + 0.12 ? p.l : -1;
    return l >= 0 && l < t.rooms.length - 1 && Math.abs(p.x - sideOf(l) * lane) < STAIR.half + 0.1 ? l : -1;
  };
  const mine = flight(a);
  const his = b.i === a.i ? flight(b) : -1;
  if (mine >= 0 && mine === his) return 'straight';
  if (b.i === a.i && a.l === b.l && mine < 0) {
    // The last step up is still between the rails.
    const from = a.l > 0 ? sideOf(a.l - 1) : 1;
    if (a.l > 0 && from * x > W - WALL - STAIR.half * 2 - 0.1 && z > STAIR.to - 0.35 && z < 1.5) return go(a.i, from * lane, STAIR.to - 0.65);
    if (his < 0) return 'straight';
    const s = sideOf(his);
    const [end, out] = his === a.l ? [STAIR.from, 0.6] : [STAIR.to, -0.6];
    const past = his === a.l ? z > end : z < end;
    if (past && Math.abs(x - s * lane) < 0.5) return 'straight';
    return past ? go(a.i, s * lane, end + out) : go(a.i, s * edge, end + out);
  }
  // Halfway up there are only two ways to go.
  if (mine >= 0) return go(a.i, sideOf(mine) * lane, to > mine ? STAIR.to - 0.6 : STAIR.from + 0.6);
  if (to === a.l) return Math.abs(x) < 0.5 ? go(a.i, 0, W + 1.2) : go(a.i, 0, W - 1);
  if (a.l > 0) {
    // The way down opens at the back, behind a rail.
    const s = sideOf(a.l - 1);
    if (to < a.l) {
      if (Math.abs(x - s * lane) < 0.45 && z < STAIR.to + 0.4) return go(a.i, s * lane, STAIR.from + 0.6);
      if (z > STAIR.to) return s * x > edge && z > 1.2 ? go(a.i, s * (edge - 0.2), 2) : go(a.i, s * edge, STAIR.to - 0.65);
      return go(a.i, s * lane, STAIR.to - 0.65);
    }
    if (s * x > edge && z < STAIR.to + 0.2) return go(a.i, 0, STAIR.to - 0.5);
  }
  const s = sideOf(a.l);
  if (Math.abs(x - s * lane) < 0.45 && z > STAIR.from - 0.4) return go(a.i, s * lane, STAIR.to - 0.6);
  if (z < STAIR.from) return go(a.i, s * edge, STAIR.from + 0.6);
  return go(a.i, s * lane, STAIR.from + 0.6);
}

/** Ground made level under a tower and for two steps around it. */
export function level(towers: readonly Tower[], height: H): H {
  if (!towers.length) return height;
  const pads = towers.map((t) => ({ t, y: height(t.x, t.z) }));
  return (x, z) => {
    let h = height(x, z);
    for (const { t, y } of pads) {
      const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
      const [dx, dz] = [x - t.x, z - t.z];
      const d = Math.max(Math.abs(dx * c - dz * s), Math.abs(dx * s + dz * c)) - t.half;
      if (d < 5) h = lerp(y, h, smooth(1.6, 5, d));
    }
    return h;
  };
}

/** Nothing grows inside, and little right outside the door. */
export function trodden(towers: readonly Tower[], splat: SceneDef['terrain']['splat']): SceneDef['terrain']['splat'] {
  if (!towers.length) return splat;
  return (x, z) => {
    const p = splat(x, z);
    for (const t of towers) {
      const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
      const [dx, dz] = [x - t.x, z - t.z];
      const d = Math.max(Math.abs(dx * c - dz * s), Math.abs(dx * s + dz * c)) - t.half;
      const k = smooth(0.6, 2.2, d);
      if (k < 1) return { grass: p.grass * k, tall: p.tall * k, sand: p.sand, path: Math.max(p.path, 0.85 * (1 - k)) };
    }
    return p;
  };
}

interface Opening {
  at: number;
  half: number;
  y0: number;
  y1: number;
}

/** The way through a floor for the stairs that arrive there, on the side they come up. */
export const holeOf = (half: number): { x0: number; z0: number; z1: number } => ({ x0: half - WALL - STAIR.half * 2 - 0.08, z0: STAIR.to + 0.02, z1: 1.55 });
/** The beams under a floor, whose stairs arrive on this side. */
export function joists(half: number, side: number): { x: number; z: number; half: number }[] {
  const { x0, z0, z1 } = holeOf(half);
  return Array.from({ length: 7 }, (_, i) => (i - 3) * 1.15).map((z) => (z > z0 - 0.1 && z < z1 + 0.1 ? { x: (side * (x0 - half)) / 2, z, half: (half + x0) / 2 } : { x: 0, z, half }));
}

/** Walls, floors, stairs, roofs and everything he can hold on to. */
export function tower(b: MeshBuilder, solids: Solids, t: Tower, h: H, rng: Rng): void {
  const y = h(t.x, t.z);
  const W = t.half;
  const wood: Paint = { color: t.timber, mat: Mat.wood };
  const pale: Paint = { color: 0x9a7a52, mat: Mat.wood };
  const plaster: Paint = { color: t.walls, mat: Mat.rock, variant: 0.1 };
  const inner: Paint = { color: 0x8f7048, mat: Mat.wood };
  const tiles: Paint = { color: t.roof, mat: Mat.roof };
  const stone: Paint = { color: 0x7f7b72, mat: Mat.rock, variant: 0.35 };
  const top = t.rooms.length - 1;

  /** A box in the frame of one wall: u along it, `out` from its middle, heights from the ground. */
  const piece = (side: number, u: number, out: number, y0: number, half: number, high: number, deep: number, paint: Paint | null, solid: false | { ledge?: boolean; thin?: boolean; soft?: boolean } = {}): void => {
    const a = t.turn + (side * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [x, z] = [t.x + c * u + s * (W + out), t.z - s * u + c * (W + out)];
    if (paint) {
      b.place(new THREE.Matrix4().makeRotationY(a).setPosition(x, y + y0, z));
      b.box(V(0, high / 2, 0), V(half, high / 2, deep), paint);
      b.place(null);
    }
    if (solid) solids.add({ kind: 'box', x, z, turn: a, hx: half, hz: deep, y0: y + y0, y1: y + y0 + high, ...solid });
  };
  const hold = (side: number, u: number, out: number, up: number, half: number, wall: number, over?: Hold['over']): void => {
    const a = t.turn + (side * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    solids.holds.push({ x: t.x + c * u + s * (W + out), y: y + up, z: t.z - s * u + c * (W + out), nx: s, nz: c, half, wall, ...(over ? { over } : {}) });
  };
  /** The same for things on the floors: tower directions, turned with it. */
  const slab = (x: number, z: number, y0: number, hx: number, high: number, hz: number, paint: Paint, solid: false | { ledge?: boolean; thin?: boolean } = {}): void => {
    const [px, pz] = inside(t, x, z);
    b.place(new THREE.Matrix4().makeRotationY(t.turn).setPosition(px, y + y0, pz));
    b.box(V(0, high / 2, 0), V(hx, high / 2, hz), paint);
    b.place(null);
    if (solid) solids.add({ kind: 'box', x: px, z: pz, turn: t.turn, hx, hz, y0: y + y0, y1: y + y0 + high, ...solid });
  };

  // What it stands on, with a step in front of the door.
  slab(0, 0, -0.9, W + 0.34, 0.9 + PLINTH - 0.02, W + 0.34, stone, false);
  slab(0, 0, -0.9, W + 0.34, 0.9 + PLINTH, W + 0.34, inner);
  slab(0, W + 0.62, -0.3, 1.1, 0.45, 0.32, stone);

  for (let l = 0; l <= top; l++) {
    const f = floorOf(l);
    const open = l === top;
    // Floors, with a way through for the stairs that arrive here.
    if (l > 0) {
      const s = sideOf(l - 1);
      const inX = W - WALL;
      const hole = holeOf(W);
      const y0 = f - SLAB * 2;
      slab((-s * (inX - hole.x0)) / 2 + (s * 0), 0, y0, (inX + hole.x0) / 2, SLAB * 2, W - 0.02, pale);
      slab(s * ((hole.x0 + inX) / 2), (hole.z1 + W) / 2, y0, (inX - hole.x0) / 2, SLAB * 2, (W - hole.z1) / 2, pale);
      slab(s * ((hole.x0 + inX) / 2), (hole.z0 - W) / 2, y0, (inX - hole.x0) / 2, SLAB * 2, (hole.z0 + W) / 2, pale);
      // The beams that carry it stop where the stairs come through.
      for (const { x, z, half } of joists(W, s)) slab(x, z, y0 - 0.16, half, 0.16, 0.07, wood, false);
      // A rail keeps people out of the hole.
      const mid = (hole.z0 + hole.z1) / 2;
      const long = (hole.z1 - hole.z0) / 2;
      slab(s * hole.x0, mid, f, 0.05, 0.86, long, wood, { thin: true, ledge: true });
      slab(s * ((hole.x0 + inX) / 2), hole.z1, f, (inX - hole.x0) / 2, 0.86, 0.05, wood, { thin: true, ledge: true });
    }
    // Stairs up from here: closed underneath, with worn treads.
    if (!open) {
      const s = sideOf(l);
      const x = s * (W - WALL - STAIR.half);
      const run = (STAIR.from - STAIR.to) / STAIR.steps;
      const rise = STOREY / STAIR.steps;
      for (let i = 0; i < STAIR.steps; i++) {
        const z = STAIR.from - (i + 0.5) * run;
        slab(x, z, f + (i + 1) * rise - 0.07, STAIR.half, 0.07, run / 2 + 0.03, pale, false);
        slab(x, z - run / 2 + 0.02, f, STAIR.half - 0.03, (i + 1) * rise - 0.05, 0.03, inner, false);
      }
      const [px, pz] = inside(t, x, (STAIR.from + STAIR.to) / 2);
      // The slope he really walks on, rising toward the back.
      solids.add({ kind: 'box', x: px, z: pz, turn: t.turn + Math.PI, hx: STAIR.half, hz: (STAIR.from - STAIR.to) / 2, y0: y + f, y1: y + f, rise: STOREY });
      b.place(new THREE.Matrix4().makeRotationY(t.turn).setPosition(...((): [number, number, number] => {
        const [qx, qz] = inside(t, x - s * (STAIR.half + 0.02), 0);
        return [qx, y + f, qz];
      })()));
      b.sheet(8, 3, STAIR.from - STAIR.to, STOREY, (u, v) => V(0, v * STOREY * u, STAIR.from - u * (STAIR.from - STAIR.to)), inner);
      b.tube([{ c: V(0, 0.95, STAIR.from), rx: 0.045, rz: 0.045 }, { c: V(0, STOREY + 0.1, STAIR.to + 1.2), rx: 0.045, rz: 0.045 }], wood, { sides: 6, side: V(1, 0, 0), capStart: true, capEnd: true });
      b.tube([{ c: V(0, 0, STAIR.from), rx: 0.05, rz: 0.05 }, { c: V(0, 1.02, STAIR.from), rx: 0.05, rz: 0.05 }], wood, { sides: 6, capEnd: true });
      b.place(null);
    }

    for (let side = 0; side < 4; side++) {
      // Corner posts and the beam under each floor.
      piece(side, W, 0, f - (l ? 0.22 : 0), 0.15, STOREY + (l ? 0.22 : 0), 0.15, wood, open ? { thin: true } : {});
      if (l > 0) piece(side, 0, 0.05, f - 0.26, W + 0.12, 0.26, 0.14, wood, false);
      if (open) {
        // The gallery: a low wall all round, and posts that carry the roof.
        piece(side, 0, 0, f, W, SILL, 0.07, wood, { ledge: true });
        piece(side, 0, 0, f + SILL, W, 0.07, 0.13, pale, false);
        for (const u of [-W / 3, W / 3]) piece(side, u, 0, f, 0.09, STOREY, 0.09, wood, { thin: true });
        for (let i = 0; i < 7; i++) piece(side, (i / 6 - 0.5) * W * 1.8, 0.075, f + 0.08, 0.03, SILL - 0.1, 0.015, pale, false);
        hold(side, 0, 0.13, f + SILL + 0.05, W - 0.2, 0.06, 'window');
        continue;
      }
      const holes: Opening[] = [];
      if (side === 0 && l === 0) holes.push({ at: 0, half: 0.8, y0: 0, y1: 2.3 });
      const free = side === 2 && l > 0 && (t.windows ?? []).includes(l);
      const lean = l % 2 ? 0.7 : -0.7;
      if (free) holes.push({ at: lean, half: 0.68, y0: SILL, y1: HEAD });
      if (side === 0 && l > 0) holes.push({ at: 0, half: 0.68, y0: SILL, y1: HEAD });
      // Wall: panels beside every opening, and what is left above and below it.
      let from = -W;
      const panel = (u0: number, u1: number, y0: number, y1: number, ledge = false): void => {
        if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return;
        const [mid, half] = [(u0 + u1) / 2, (u1 - u0) / 2];
        piece(side, mid, 0, f + y0, half, y1 - y0, WALL, null, { ledge });
        piece(side, mid, 0.03, f + y0, half, y1 - y0, WALL - 0.03, l ? plaster : wood, false);
        piece(side, mid, -0.07, f + y0, half, y1 - y0, 0.03, inner, false);
      };
      for (const o of holes) {
        panel(from, o.at - o.half, 0, STOREY);
        panel(o.at - o.half, o.at + o.half, 0, o.y0, true);
        panel(o.at - o.half, o.at + o.half, o.y1, STOREY);
        from = o.at + o.half;
        for (const s of [-1, 1]) piece(side, o.at + s * (o.half + 0.05), 0.03, f + o.y0 - 0.05, 0.06, o.y1 - o.y0 + 0.1, WALL + 0.05, wood, false);
        piece(side, o.at, 0.03, f + o.y1, o.half + 0.16, 0.1, WALL + 0.07, wood, false);
        if (o.y0 > 0) {
          piece(side, o.at, 0.06, f + o.y0 - 0.07, o.half + 0.2, 0.07, WALL + 0.09, wood, false);
          hold(side, o.at, WALL + 0.12, f + o.y0, o.half + 0.12, 0.12, 'window');
          // One shutter hangs open beside it.
          const aside = o.at + (o.at > 0 ? 1 : -1) * (o.half * 2 + 0.12);
          piece(side, aside, WALL + 0.05, f + o.y0, o.half - 0.04, o.y1 - o.y0, 0.025, pale, false);
          for (const k of [0.2, 0.8]) piece(side, aside, WALL + 0.09, f + lerp(o.y0, o.y1, k), o.half - 0.04, 0.07, 0.015, wood, false);
        }
      }
      panel(from, W, 0, STOREY);
      // Timber frame, and paper windows with a light behind them.
      for (const u of [-W / 2 - 0.55, W / 2 + 0.55]) {
        if (holes.some((o) => Math.abs(u - o.at) < o.half + 0.15)) continue;
        piece(side, u, 0.07, f, 0.07, STOREY - 0.2, WALL, wood, false);
      }
      const shut = side % 2 ? [-1.1, 1.1] : side === 2 && !free && l > 0 ? [lean] : [];
      for (const u of shut) {
        piece(side, u, WALL - 0.01, f + 1.15, 0.52, 0.95, 0.02, { color: 0xffa850, mat: Mat.cloth, gloss: 1.5 }, false);
        for (const k of [-1, -0.34, 0.34, 1]) piece(side, u + k * 0.52, WALL + 0.02, f + 1.1, 0.026, 1.05, 0.02, wood, false);
        for (const k of [0, 0.5, 1]) piece(side, u, WALL + 0.02, f + 1.13 + k * 0.95, 0.56, 0.05, 0.02, wood, false);
      }
      if (side === 2 && t.rods) {
        // Rods on short pegs: a ladder that wants to be read first.
        const rod = (u: number, up: number, half: number): void => {
          const a = t.turn + Math.PI;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const at = (k: number, out: number): THREE.Vector3 => V(t.x + c * (u + k) + s * (W + out), y + f + up, t.z - s * (u + k) + c * (W + out));
          b.tube([{ c: at(-half, 0.26), rx: 0.075, rz: 0.075 }, { c: at(half, 0.26), rx: 0.068, rz: 0.068 }], { color: 0xc08a48, mat: Mat.wood }, { sides: 7, side: V(0, 1, 0), capStart: true, capEnd: true });
          for (const k of [-0.72, 0.72]) b.tube([{ c: at(k * half, 0.02), rx: 0.055, rz: 0.055 }, { c: at(k * half, 0.34), rx: 0.05, rz: 0.05 }], wood, { sides: 6, side: V(0, 1, 0), capEnd: true });
          hold(2, u, 0.27, f + up + 0.03, half, 0.16);
        };
        const next = -lean;
        // Beside the window, not across it.
        const past = lean + (lean > 0 ? -1.42 : 1.42);
        // Past this floor's window on one side, then across above it to the next one.
        // The first is long, so nobody has to look for it.
        rod(l ? past : next * 0.5, l ? 2.0 : 2.15, l ? 0.7 : 1.7);
        rod(lerp(l ? past : next, next, 0.6), 3.08, 0.65);
      }
      // A small roof runs round the tower at every floor, except where the rods are.
      if (side !== 2) {
        const a = t.turn + (side * Math.PI) / 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const e = floorOf(l + 1) + 0.05;
        const out = 1.15;
        b.place(new THREE.Matrix4().makeRotationY(a).setPosition(t.x + s * W, y, t.z + c * W));
        b.sheet(8, 3, W * 2 + out, 1.25, (u, v) => V((u - 0.5) * 2 * (W + out * (1 - v) * 0.92), e - 0.52 + 0.52 * v ** 0.8 + 0.12 * Math.abs(u - 0.5) ** 3 * 8 * (1 - v), out * (1 - v)), tiles);
        b.box(V(0, e - 0.56, out - 0.02), V(W + out * 0.86, 0.05, 0.05), wood);
        for (let i = -4; i <= 4; i++) b.box(V(i * W * 0.24, e - 0.5, out * 0.5), V(0.045, 0.05, out * 0.5), wood);
        b.place(null);
        const m = W + out / 2;
        solids.add({ kind: 'box', x: t.x + s * m, z: t.z + c * m, turn: a + Math.PI, hx: W + out * 0.7, hz: out / 2, y0: y + e - 0.6, y1: y + e - 0.5, rise: 0.5, ledge: true });
        hold(side, 0, out, e - 0.47, W + 0.5, 0.05, 'stand');
      }
    }
  }

  // The great roof, four slopes that turn up at the corners.
  const e = floorOf(top + 1) - 0.05;
  const out = 1.5;
  for (let side = 0; side < 4; side++) {
    const a = t.turn + (side * Math.PI) / 2;
    b.place(new THREE.Matrix4().makeRotationY(a).setPosition(t.x, y, t.z));
    b.sheet(12, 7, (W + out) * 2, W * 1.3, (u, v) => {
      const r = (W + out) * (1 - v * 0.97);
      const corner = (Math.abs(u - 0.5) * 2) ** 3;
      return V((u - 0.5) * 2 * r, e + (W * 0.86) * v ** 1.35 + 0.5 * corner * (1 - v) ** 2, r);
    }, tiles);
    b.sheet(6, 1, (W + out) * 2, 1, (u, v) => V((0.5 - u) * 2 * (W + out) * (1 - v), e + 0.5 * (Math.abs(u - 0.5) * 2) ** 3 * (1 - v) - 0.04, (W + out) * (1 - v)), inner);
    b.box(V(0, e - 0.1, W), V(W + 0.3, 0.12, 0.12), wood);
    b.place(null);
  }
  const tip = y + e + W * 0.86;
  b.tube([[-0.1, 0.16], [0.35, 0.1], [0.5, 0.2], [0.72, 0.13], [0.86, 0.17], [1.1, 0.06], [1.9, 0.01]].map(([k, r]) => ({ c: V(t.x, tip + k!, t.z), rx: r!, rz: r! })), { color: 0xb08a40, mat: Mat.steel, gloss: 0.6 }, { sides: 9, capEnd: true });
  solids.add({ kind: 'box', x: t.x, z: t.z, turn: t.turn, hx: W + 0.8, hz: W + 0.8, y0: y + e, y1: y + e + 1.6 });

  if (t.straw) {
    // Soft enough to fall on from the very top.
    const [sx, sz] = inside(t, 0, -W - 3.1);
    b.place(new THREE.Matrix4().makeRotationY(t.turn).setPosition(sx, y, sz));
    b.blob(V(0, 0.15, 0), V(2.2, 1.15, 1.55), { color: 0xc4a860, mat: Mat.straw }, 14, (n) => 1 + 0.06 * Math.sin(n.x * 9) * Math.cos(n.z * 7));
    b.place(null);
    solids.add({ kind: 'box', x: sx, z: sz, turn: t.turn, hx: 1.6, hz: 1.15, y0: y - 0.5, y1: y + 0.95, soft: true, thin: true });
  }
  void rng;
}

/** Barrels, beds and weapons on every floor. */
export function furnish(b: MeshBuilder, solids: Solids, t: Tower, h: H, rng: Rng): void {
  const ground = h(t.x, t.z);
  t.rooms.forEach((room, l) => {
    const y = ground + floorOf(l);
    const at = (x: number, z: number): [number, number, number] => {
      const [px, pz] = inside(t, x, z);
      return [px, y, pz];
    };
    // The side without stairs up from here, or down to below, is where things stand.
    const s = -sideOf(l);
    const W = t.half;
    const back = -W + 0.75;
    const front = W - 0.7;
    // Downstairs the door is in front, so weapons lean against the back.
    const rack = (x: number): [number, number, number, number] => (l ? [...at(x, front + 0.2), t.turn + Math.PI] : [...at(x, back - 0.2), t.turn]);
    if (room === 'store') {
      barrel(b, solids, ...at(s * (W - 0.6), front - 0.1));
      barrel(b, solids, ...at(s * (W - 1.3), front));
      barrel(b, solids, ...at(s * (W - 0.6), front - 0.9), { scale: 0.85 });
      crate(b, solids, ...at(-s * 1.5, back + 0.05), t.turn + 0.1, 0.48, 0.9);
      jar(b, solids, ...at(-s * 0.45, back), 1.1);
      jar(b, solids, ...at(-s * 0.9, back + 0.25), 0.8, 0x4a5a58);
      bale(b, solids, ...at(s * 1.5, back), t.turn);
      basket(b, ...at(s * 0.7, front), rng, 0xa8b0b8, 0.9);
    } else if (room === 'guards') {
      table(b, solids, ...at(s * 0.7, 0.4), t.turn + 0.2);
      spearRack(b, solids, ...rack(s * 0.3), 1.7, true);
      jar(b, solids, ...at(s * (W - 0.5), front - 0.1), 0.9);
      bucket(b, ...at(-s * 1.6, front));
    } else if (room === 'sleep') {
      for (const [mx, mz] of [[s * 1.9, 1.3], [s * 0.5, 1.5], [s * 1.9, -1.2]] as const) {
        const [px, py, pz] = at(mx, mz);
        b.place(new THREE.Matrix4().makeRotationY(t.turn + mx * 0.05).setPosition(px, py, pz));
        b.box(V(0, 0.03, 0), V(0.42, 0.035, 0.92), { color: 0xb9a468, mat: Mat.straw });
        b.box(V(0.03, 0.09, 0.22), V(0.4, 0.045, 0.6), { color: rng.pick([0x5a4668, 0x7a3a34, 0x3f5a5a]), mat: Mat.cloth });
        b.box(V(0, 0.1, -0.76), V(0.2, 0.06, 0.09), { color: 0xc8b898, mat: Mat.cloth });
        b.place(null);
      }
      basket(b, ...at(-s * 0.6, front), rng, null);
      jar(b, solids, ...at(s * (W - 0.55), front - 0.1), 0.7);
    } else if (room === 'arms') {
      spearRack(b, solids, ...rack(0.2), 2.2, true);
      // Upstairs that wall belongs to whoever comes up the stairs.
      if (!l) spearRack(b, solids, ...at(s * (W - 0.45), 0.2), t.turn + (s > 0 ? -Math.PI / 2 : Math.PI / 2), 1.9, false);
      crate(b, solids, ...at(s * (W - 0.7), front - 0.1), t.turn - 0.15, 0.45, 0.8);
    } else if (room === 'shrine') {
      const [px, py, pz] = l ? at(0, front) : at(0, back + 0.1);
      b.place(new THREE.Matrix4().makeRotationY(t.turn).setPosition(px, py, pz));
      b.box(V(0, 0.35, 0), V(0.9, 0.35, 0.35), { color: 0x7a2a22, mat: Mat.wood });
      b.box(V(0, 0.73, 0), V(1.0, 0.035, 0.42), { color: 0x4a3022, mat: Mat.wood });
      for (const k of [-0.7, -0.35, 0.35, 0.7]) b.tube([{ c: V(k, 0.76, 0), rx: 0.03, rz: 0.03 }, { c: V(k, 0.96, 0), rx: 0.025, rz: 0.025 }], { color: 0xffc070, mat: Mat.fire }, { sides: 6, capEnd: true });
      b.blob(V(0, 1.0, 0), V(0.2, 0.26, 0.16), { color: 0xb08a40, mat: Mat.steel, gloss: 0.6 }, 8);
      b.place(null);
      solids.add({ kind: 'box', x: px, z: pz, turn: t.turn, hx: 1, hz: 0.4, y0: py, y1: py + 0.76, thin: true });
    } else if (room === 'drum') warDrum(b, solids, ...at(0, 0.6), t.turn, 0.95);
    if (t.lamps?.includes(l)) {
      const [x, z] = lampAt(t, l);
      hangingLamp(b, x, y, z, t.turn);
    }
  });
}

/** Over everybody's head, and over the view that follows him. */
const FLAME = 2.34;
const lampAt = (t: Tower, l: number): [number, number] => inside(t, -sideOf(l) * 1.2, -t.half + 1.5);

/** An iron bowl of oil on three ropes from the ceiling. */
function hangingLamp(b: MeshBuilder, x: number, y: number, z: number, turn: number): void {
  const iron: Paint = { color: 0x4a4038, mat: Mat.steel, gloss: 0.4 };
  const rope: Paint = { color: 0x8a744c, mat: Mat.straw };
  const high = STOREY - SLAB * 2;
  b.place(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  b.tube([[-0.16, 0.03], [-0.13, 0.1], [-0.05, 0.17], [0.03, 0.19], [0.045, 0.2]].map(([k, r]) => ({ c: V(0, FLAME + k!, 0), rx: r!, rz: r! })), iron, { sides: 10, capStart: true });
  b.tube([{ c: V(0, FLAME - 0.01, 0), rx: 0.17, rz: 0.17 }, { c: V(0, FLAME, 0), rx: 0.17, rz: 0.17 }], { color: 0xffa040, mat: Mat.fire }, { sides: 10, capEnd: true });
  const knot = FLAME + 0.46;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    b.tube([{ c: V(Math.sin(a) * 0.19, FLAME + 0.03, Math.cos(a) * 0.19), rx: 0.014, rz: 0.014 }, { c: V(0, knot, 0), rx: 0.014, rz: 0.014 }], rope, { sides: 4 });
  }
  b.tube([{ c: V(0, knot - 0.03, 0), rx: 0.035, rz: 0.035 }, { c: V(0, knot + 0.04, 0), rx: 0.02, rz: 0.02 }, { c: V(0, high, 0), rx: 0.02, rz: 0.02 }], rope, { sides: 5, capStart: true });
  b.box(V(0, high, 0), V(0.16, 0.05, 0.07), { color: 0x4a3626, mat: Mat.wood });
  b.place(null);
}

/** Small lamps on the floors where somebody sits up. */
export function lamps(t: Tower, h: H): ReturnType<NonNullable<SceneDef['fires']>> {
  return (t.lamps ?? []).map((l) => {
    const [x, z] = lampAt(t, l);
    return {
      x, y: h(t.x, t.z) + floorOf(l) + FLAME, z, radius: 0.09, height: 0.24, letter: 0.07, flames: 26, smoke: 4, embers: 4,
      light: { power: 5.2, reach: 8.5, falloff: 0.35, color: [1, 0.62, 0.3], lift: 0.4 },
    };
  });
}
