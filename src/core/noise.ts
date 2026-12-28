import { Rng } from './rng';

/** Tileable gradient noise in roughly [-1, 1]. */
export function tileNoise(seed: number): (x: number, y: number, period: number) => number {
  const rng = new Rng(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = rng.int(0, i + 1);
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  const gx = perm.map((_, i) => Math.cos((i / 256) * Math.PI * 2));
  const gy = perm.map((_, i) => Math.sin((i / 256) * Math.PI * 2));
  const corner = (ix: number, iy: number, fx: number, fy: number): number => {
    const h = perm[(perm[ix & 255]! + iy) & 255]!;
    return gx[h]! * fx + gy[h]! * fy;
  };
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y, period) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const m = (n: number): number => ((n % period) + period) % period;
    const u = fade(fx);
    const v = fade(fy);
    const a = corner(m(x0), m(y0), fx, fy);
    const b = corner(m(x0 + 1), m(y0), fx - 1, fy);
    const c = corner(m(x0), m(y0 + 1), fx, fy - 1);
    const d = corner(m(x0 + 1), m(y0 + 1), fx - 1, fy - 1);
    return 1.5 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
  };
}

export const NOISE_SIZE = 256;

/**
 * The one noise texture shared by the simulation and every shader.
 * r: broad gusts, g: medium shapes, b: fine grain, a: layered clouds.
 */
export function buildNoise(seed: number): Uint8Array<ArrayBuffer> {
  const n = NOISE_SIZE;
  const a = tileNoise(seed);
  const b = tileNoise(seed + 1);
  const out = new Uint8Array(n * n * 4);
  const fbm = (f: typeof a, x: number, y: number, base: number, octaves: number): number => {
    let sum = 0;
    let amp = 0.5;
    let p = base;
    for (let o = 0; o < octaves; o++) {
      sum += f((x / n) * p, (y / n) * p, p) * amp;
      amp *= 0.5;
      p *= 2;
    }
    return sum;
  };
  const byte = (v: number): number => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      out[i] = byte(fbm(a, x, y, 4, 3) * 1.3);
      out[i + 1] = byte(fbm(b, x, y, 16, 3) * 1.3);
      out[i + 2] = byte(fbm(a, x, y, 64, 2) * 1.5);
      out[i + 3] = byte(fbm(b, x, y, 5, 6) * 1.25);
    }
  }
  return out;
}

/** Bilinear read matching the GPU's repeat and linear filtering. u and v are in texture units. */
export function readNoise(data: Uint8Array, u: number, v: number, channel: 0 | 1 | 2 | 3): number {
  const n = NOISE_SIZE;
  const x = u * n - 0.5;
  const y = v * n - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const at = (ix: number, iy: number): number =>
    data[((((iy % n) + n) % n) * n + (((ix % n) + n) % n)) * 4 + channel]! / 255;
  const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
  const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}
