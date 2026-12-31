import * as THREE from 'three';
import type { MeshBuilder, Paint } from '../actors/builder';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { Solids } from '../world/solids';
import type { PlaceId } from './places';

type H = (x: number, z: number) => number;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const LEG: Paint = { color: 0x5a4230, mat: Mat.wood };
const PLANK: Paint = { color: 0x8a6844, mat: Mat.wood };
const GREY: Paint = { color: 0x75695c, mat: Mat.wood };
/** The same light wood wherever something can be climbed. */
const BAR: Paint = { color: 0xc08a48, mat: Mat.wood };
const STRAW: Paint = { color: 0xb59a5e, mat: Mat.straw };
const ROPE: Paint = { color: 0xc4a870, mat: Mat.straw };

/** A shooting stand on four legs: a screen in front, a straw roof, and bars up its back. */
export interface Stand {
  x: number;
  z: number;
  /** Which way its screen looks: 0 is toward +z. */
  turn: number;
  /** Height of its floor above the ground. */
  h: number;
  /** A row of bars that leads to its back, to be swung along: how many. */
  bars?: number;
}
export interface Climbs {
  stands: readonly Stand[];
  /** Planks on ropes from one stand to another. */
  walks?: readonly (readonly [from: number, to: number])[];
}

export const STAND = { half: 1.2, gap: 3.1, rung: 1.12 } as const;
/** Half as wide as the planks between two stands are, and how high the ropes beside them hold him. A jump still clears them. */
export const WALK = { half: 0.8, rail: 0.9 } as const;

/** Where bowmen look down from, and how somebody without an invitation gets up there. */
export const CLIMBS: Partial<Record<PlaceId, Climbs>> = {
  yard: { stands: [{ x: -10.2, z: -5.6, turn: Math.PI, h: 3, bars: 3 }] },
  river: { stands: [{ x: -10.8, z: -7.6, turn: 0, h: 3.6 }, { x: 2.4, z: -7.6, turn: 0, h: 3.6 }], walks: [[0, 1]] },
  village: { stands: [{ x: -3.2, z: -16.4, turn: 0, h: 3.6 }, { x: 8.2, z: -16.4, turn: 0, h: 3.6 }], walks: [[0, 1]] },
  shallows: { stands: [{ x: 12.6, z: -24.4, turn: 0, h: 3.4 }] },
  bamboo: { stands: [{ x: -9.6, z: -15.4, turn: 0, h: 3.4, bars: 2 }] },
  temple: { stands: [{ x: -10.6, z: 17.4, turn: 0, h: 3.6 }] },
  falls: { stands: [{ x: -5.8, z: -0.6, turn: 0, h: 3.6 }, { x: 8, z: 0.4, turn: 0, h: 3.6 }], walks: [[0, 1]] },
  cave: { stands: [{ x: 8.2, z: 10.2, turn: -2.5, h: 3.4 }] },
  fort: { stands: [{ x: -19.6, z: -4.6, turn: 0.4, h: 3.6 }] },
  horde: { stands: [{ x: 17, z: 7.2, turn: -2.1, h: 3.4 }] },
  beacon: { stands: [{ x: -8.2, z: 14.4, turn: 0, h: 3.4 }, { x: 9.4, z: 13.2, turn: 0, h: 3.4 }] },
};
/** A point in the directions of a stand. */
export const beside = (s: Stand, x: number, z: number): [number, number] => {
  const [c, n] = [Math.cos(s.turn), Math.sin(s.turn)];
  return [s.x + c * x + n * z, s.z - n * x + c * z];
};

/** Nothing grows where they stand, nor where somebody swings from bar to bar. */
export const roomFor = (c: Climbs | undefined): (readonly [number, number, number])[] =>
  (c?.stands ?? []).flatMap((s) => [[s.x, s.z, 3] as const, ...Array.from({ length: s.bars ?? 0 }, (_, i) => [...beside(s, 0, -STAND.half - STAND.gap * (i + 1) - (i + 1 === s.bars ? 0.7 : 0)), 2.2] as const)]);

function bar(b: MeshBuilder, solids: Solids, s: Stand, x0: number, x1: number, y: number, z: number, wall: number | null): void {
  const at = (x: number): THREE.Vector3 => {
    const [px, pz] = beside(s, x, z);
    return V(px, y, pz);
  };
  b.tube([{ c: at(x0), rx: 0.062, rz: 0.062 }, { c: at(x1), rx: 0.056, rz: 0.056 }], BAR, { sides: 7, side: V(0, 1, 0), capStart: true, capEnd: true });
  const [mx, mz] = beside(s, (x0 + x1) / 2, z);
  solids.holds.push({ x: mx, y: y + 0.03, z: mz, nx: -Math.sin(s.turn), nz: -Math.cos(s.turn), half: (x1 - x0) / 2 - 0.05, wall });
}

/** `open`: the sides, -1 or 1, where planks lead on. The others have a rope from post to post. */
export function stand(b: MeshBuilder, solids: Solids, s: Stand, h: H, rng: Rng, open: readonly number[] = []): void {
  const { half } = STAND;
  const y = h(s.x, s.z);
  const top = y + s.h;
  const [sin, cos] = [Math.sin(s.turn), Math.cos(s.turn)];
  const put = (): void => void b.place(new THREE.Matrix4().makeRotationY(s.turn).setPosition(s.x, top, s.z));
  const box = (x: number, z: number, hx: number, hz: number, y0: number, y1: number, o: { ledge?: boolean; thin?: boolean }): void => {
    const [px, pz] = beside(s, x, z);
    solids.add({ kind: 'box', x: px, z: pz, turn: s.turn, hx, hz, y0, y1, ...o });
  };
  put();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [px, pz] = beside(s, sx * (half + 0.12), sz * (half + 0.12));
    const foot = h(px, pz) - top - 0.3;
    b.tube([{ c: V(sx * (half + 0.12), foot, sz * (half + 0.12)), rx: 0.12, rz: 0.12 }, { c: V(sx * (half - 0.02), 2.25, sz * (half - 0.02)), rx: 0.085, rz: 0.085 }], LEG, { sides: 7, capEnd: true });
    // Rope where the floor is tied on.
    b.tube([{ c: V(sx * (half + 0.03), -0.24, sz * (half + 0.03)), rx: 0.15, rz: 0.15 }, { c: V(sx * (half + 0.03), 0.02, sz * (half + 0.03)), rx: 0.145, rz: 0.145 }], ROPE, { sides: 8 });
    solids.add({ kind: 'round', x: px, z: pz, r: 0.14, y0: y - 1, y1: top + 2.2, thin: true });
  }
  // Crossed braces on the sides.
  for (const sx of [-1, 1]) for (const k of [-1, 1]) b.tube([{ c: V(sx * (half + 0.1), -s.h + 0.5, k * half), rx: 0.05, rz: 0.05 }, { c: V(sx * (half + 0.06), -0.25, -k * half), rx: 0.045, rz: 0.045 }], LEG, { sides: 5 });
  for (let i = 0; i < 9; i++) b.box(V((i - 4) * (half / 4.5), -0.05 + rng.range(-0.01, 0.01), 0), V(half / 9.6, 0.04, half + 0.06 + rng.range(-0.04, 0.04)), i % 3 ? PLANK : GREY);
  for (const z of [-1, 1]) b.box(V(0, -0.15, z * half * 0.8), V(half + 0.15, 0.06, 0.07), LEG);
  // The screen: bundles of reed between two rails.
  for (let i = 0; i < 12; i++) {
    const x = (i / 11 - 0.5) * 2 * (half - 0.1);
    b.tube([{ c: V(x, -0.12, half + 0.02), rx: 0.105, rz: 0.06 }, { c: V(x, 0.45, half + 0.05), rx: 0.1, rz: 0.055 }, { c: V(x + rng.range(-0.02, 0.02), 0.9 + rng.range(-0.05, 0.08), half + 0.04), rx: 0.115, rz: 0.06 }], STRAW, { sides: 6, capEnd: true });
  }
  for (const at of [0.18, 0.7]) b.box(V(0, at, half + 0.12), V(half + 0.1, 0.035, 0.03), LEG);
  // Two ropes on each side where nothing leads on, and a rail that holds.
  const sides = [-1, 1].filter((k) => !open.includes(k));
  for (const sx of sides) {
    for (const up of [0.46, 0.92]) b.tube([-1, -0.5, 0, 0.5, 1].map((k) => ({ c: V(sx * (half + 0.05), up - 0.05 * (1 - k * k), k * half), rx: 0.034, rz: 0.034 })), ROPE, { sides: 6, side: V(0, 1, 0) });
    for (const k of [-0.36, 0.36]) b.tube([{ c: V(sx * (half + 0.05), -0.05, k * half), rx: 0.03, rz: 0.03 }, { c: V(sx * (half + 0.05), 0.95, k * half), rx: 0.026, rz: 0.026 }], LEG, { sides: 5, capEnd: true });
  }
  // The roof, with its ends hanging over.
  for (const k of [-1, 1]) b.sheet(8, 5, 3.6, 2.1, (u, v) => V((u - 0.5) * 3.3, 2.05 + 0.85 * v ** 0.85 - 0.06 * Math.sin(u * 19) * (1 - v), k * 1.85 * (1 - v)), STRAW);
  b.tube([{ c: V(-1.72, 2.9, 0), rx: 0.11, rz: 0.11 }, { c: V(1.72, 2.9, 0), rx: 0.11, rz: 0.11 }], { color: 0x8f7844, mat: Mat.straw }, { sides: 8, side: V(0, 1, 0), capStart: true, capEnd: true });
  b.place(null);
  box(0, 0, half + 0.06, half + 0.06, top - 0.12, top, { ledge: true });
  box(0, half + 0.05, half, 0.08, top, top + 0.9, { thin: true, ledge: true });
  for (const sx of sides) {
    const [px, pz] = beside(s, sx * (half + 0.05), 0);
    solids.add({ kind: 'box', x: px, z: pz, turn: s.turn, hx: 0.06, hz: half, y0: top - 0.1, y1: top + WALK.rail, thin: true, rail: true });
  }
  // Up the back: bars, and the edge of the floor.
  const [ex, ez] = beside(s, 0, -half - 0.08);
  solids.holds.push({ x: ex, y: top - 0.02, z: ez, nx: -sin, nz: -cos, half: half - 0.1, wall: 0.05, over: 'stand' });
  if (s.bars) {
    for (let i = 0; i < s.bars; i++) {
      const z = -half - 0.08 - STAND.gap * (i + 1);
      const [cx, cz] = beside(s, 0, z);
      // Low enough to be caught from the ground.
      const high = Math.min(top - 0.05, h(cx, cz) + 2.75);
      bar(b, solids, s, -1, 1, high, z, null);
      for (const k of [-1, 1]) {
        const [px, pz] = beside(s, k * 1.06, z);
        const g = h(px, pz);
        b.tube([{ c: V(px, g - 0.3, pz), rx: 0.085, rz: 0.085 }, { c: V(px, high + 0.27, pz), rx: 0.065, rz: 0.065 }], LEG, { sides: 7, capEnd: true });
        b.tube([{ c: V(px, high - 0.12, pz), rx: 0.1, rz: 0.1 }, { c: V(px, high + 0.13, pz), rx: 0.1, rz: 0.1 }], ROPE, { sides: 7 });
        solids.add({ kind: 'round', x: px, z: pz, r: 0.09, y0: g - 0.3, y1: high + 0.25, thin: true });
      }
    }
    return;
  }
  for (let up = s.h - STAND.rung; up > 1.6; up -= STAND.rung) bar(b, solids, s, -half - 0.2, half + 0.2, y + up, -half - 0.28, 0.2);
}

/** Planks on ropes, high above whatever is below. */
export function walk(b: MeshBuilder, solids: Solids, from: Stand, to: Stand, h: H, rng: Rng): void {
  const [ya, yb] = [h(from.x, from.z) + from.h, h(to.x, to.z) + to.h];
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const [ux, uz] = [(to.x - from.x) / d, (to.z - from.z) / d];
  const start = STAND.half + 0.05;
  const long = d - start * 2;
  const wide = WALK.half;
  const at = (k: number, side: number, up: number): THREE.Vector3 => V(from.x + ux * (start + long * k) + uz * side, ya + (yb - ya) * k + up, from.z + uz * (start + long * k) - ux * side);
  const n = Math.round(long / 0.34);
  const turn = Math.atan2(ux, uz);
  for (let i = 0; i < n; i++) {
    const c = at((i + 0.5) / n, 0, -0.045 + rng.range(-0.015, 0.01));
    b.place(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn + rng.range(-0.05, 0.05), rng.range(-0.03, 0.03), 'YXZ')).setPosition(c));
    b.box(V(0, 0, 0), V(wide + rng.range(-0.04, 0.05), 0.03, 0.135), i % 4 ? PLANK : GREY);
  }
  b.place(null);
  const m = Math.ceil(long / 0.9);
  for (const s of [-1, 1]) {
    const sag = (k: number): number => 1 - 0.14 * 4 * k * (1 - k);
    for (const [up, r] of [[sag, 0.036], [(k: number) => sag(k) * 0.5, 0.026], [() => -0.09, 0.04]] as const) b.tube(Array.from({ length: m + 1 }, (_, i) => ({ c: at(i / m, s * wide, up(i / m)), rx: r, rz: r })), ROPE, { sides: 5, side: V(0, 1, 0) });
    for (let i = 1; i < m; i++) b.tube([{ c: at(i / m, s * wide, -0.09), rx: 0.024, rz: 0.024 }, { c: at(i / m, s * wide, sag(i / m)), rx: 0.024, rz: 0.024 }], ROPE, { sides: 4 });
  }
  const mid = at(0.5, 0, 0);
  const low = Math.min(ya, yb);
  const deck = { kind: 'box', turn: yb >= ya ? turn : turn + Math.PI, hz: long / 2 + 0.12, y0: low - 0.1, rise: Math.abs(yb - ya), thin: true } as const;
  solids.add({ ...deck, x: mid.x, z: mid.z, hx: wide, y1: low, ledge: true });
  // The ropes hold him, whatever he does except jump.
  for (const s of [-1, 1]) {
    const edge = at(0.5, s * wide, 0);
    solids.add({ ...deck, x: edge.x, z: edge.z, hx: 0.06, y1: low + WALK.rail, rail: true });
  }
}

export function climbs(b: MeshBuilder, solids: Solids, c: Climbs, h: H, rng: Rng): void {
  c.stands.forEach((s, i) => {
    // Which side of it the planks begin on.
    const open = (c.walks ?? []).flatMap(([p, q]) => {
      const o = p === i ? c.stands[q]! : q === i ? c.stands[p]! : null;
      return o ? [Math.sign((o.x - s.x) * Math.cos(s.turn) - (o.z - s.z) * Math.sin(s.turn))] : [];
    });
    stand(b, solids, s, h, rng, open);
  });
  for (const [i, j] of c.walks ?? []) walk(b, solids, c.stands[i]!, c.stands[j]!, h, rng);
}
