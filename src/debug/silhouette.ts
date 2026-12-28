import * as THREE from 'three';
import { Figure } from '../actors/actor';
import { CAST, type Who } from '../actors/cast';
import { Ribbons } from '../actors/ribbons';
import { Solids } from '../world/solids';
import type { Wind } from '../world/wind';

/** A grown man is 20 rows tall. Cells are 6 wide and 9 high. */
const ROWS_PER_METRE = 20 / 1.75;
const COLS_PER_METRE = ROWS_PER_METRE * 1.5;
export const SHAPE_COLS = 40;
export const SHAPE_ROWS = 30;
const FINE = 4;

/** One character standing in their own way, flattened to filled cells. Row 0 is the top. */
export function silhouette(who: Who, turn: number, wind: Wind): boolean[][] {
  const body = CAST[who].build();
  const fig = new Figure({ ...body.manner }, new Solids({ height: () => 0 }), () => -1e4);
  fig.mover.place(0, 0, turn);
  const ribbons = new Ribbons(body.ribbons, fig.skeleton, wind, body.manner.scale);
  const dt = 1 / 60;
  for (let f = 0; f < 100; f++) {
    fig.move(dt, f * dt, 0.3);
    ribbons.step(dt, f * dt, { x: 0, z: 0, ground: 0, low: false });
  }
  ribbons.publish(1);

  const w = SHAPE_COLS * FINE;
  const h = SHAPE_ROWS * FINE;
  const fine = new Uint8Array(w * h);
  const fill = (g: THREE.BufferGeometry, skinned: boolean): void => {
    const { position, aBones, aWeights } = g.attributes;
    const n = position!.count;
    const x = new Float32Array(n);
    const y = new Float32Array(n);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(position!, i);
      if (skinned) {
        q.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const weight = aWeights!.getComponent(i, k);
          if (weight > 0) q.addScaledVector(new THREE.Vector3().copy(p).applyMatrix4(fig.skeleton.matrices[aBones!.getComponent(i, k)]!), weight);
        }
      } else q.copy(p);
      // Seen from +z, so the character's left is on the viewer's right.
      x[i] = (SHAPE_COLS / 2 + q.x * COLS_PER_METRE) * FINE;
      y[i] = (SHAPE_ROWS - 1 - q.y * ROWS_PER_METRE) * FINE;
    }
    const index = g.index!;
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      const x0 = Math.max(0, Math.floor(Math.min(x[a]!, x[b]!, x[c]!)));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(x[a]!, x[b]!, x[c]!)));
      const y0 = Math.max(0, Math.floor(Math.min(y[a]!, y[b]!, y[c]!)));
      const y1 = Math.min(h - 1, Math.ceil(Math.max(y[a]!, y[b]!, y[c]!)));
      const side = (i: number, j: number, px: number, py: number): number => (x[j]! - x[i]!) * (py - y[i]!) - (y[j]! - y[i]!) * (px - x[i]!);
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const [u, v, s] = [side(a, b, px + 0.5, py + 0.5), side(b, c, px + 0.5, py + 0.5), side(c, a, px + 0.5, py + 0.5)];
          if ((u >= 0 && v >= 0 && s >= 0) || (u <= 0 && v <= 0 && s <= 0)) fine[py * w + px] = 1;
        }
      }
    }
  };
  fill(body.geometry, true);
  fill(ribbons.geometry, false);

  return Array.from({ length: SHAPE_ROWS }, (_, r) => Array.from({ length: SHAPE_COLS }, (_, col) => {
    let sum = 0;
    for (let i = 0; i < FINE; i++) for (let j = 0; j < FINE; j++) sum += fine[(r * FINE + i) * w + col * FINE + j]!;
    return sum >= FINE * FINE * 0.3;
  }));
}

/** Share of filled cells two shapes have in common, at the best sideways fit. 1 is the same shape. */
export function likeness(a: boolean[][], b: boolean[][]): number {
  let best = 0;
  for (let shift = -3; shift <= 3; shift++) {
    let both = 0;
    let any = 0;
    a.forEach((row, r) => row.forEach((on, c) => {
      const other = b[r]![c + shift] ?? false;
      if (on && other) both++;
      if (on || other) any++;
    }));
    best = Math.max(best, both / any);
  }
  return best;
}
