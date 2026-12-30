import * as THREE from 'three';
import { CUTS, type Cut, type CutKey } from '../content/cuts';
import type { Move } from '../content/moves';
import { clamp, lerp, smooth } from '../core/math';
import { bladeFrame, carry, mixDir, mixKey, sheathed, V, type Blade, type HandKey, type Key } from './poses';

const RAD = Math.PI / 180;
export const dir = ([yaw, tilt]: readonly [number, number]): THREE.Vector3 => V(Math.sin(yaw * RAD) * Math.cos(tilt * RAD), Math.sin(tilt * RAD), Math.cos(yaw * RAD) * Math.cos(tilt * RAD));
const vec = (p: readonly [number, number, number]): THREE.Vector3 => V(p[0], p[1], p[2]);

/** A trunk turned by `tw` and bent by `ln`, looking ahead, without arms. */
export function trunk(k: Pick<CutKey, 'tw' | 'ln' | 'y' | 'f' | 'lead' | 'sp' | 'look'>): Pick<Key, 'hips' | 'turn' | 'spine' | 'chest' | 'head' | 'footL' | 'footR'> {
  const ln = k.ln ?? 0;
  const sp = k.sp ?? 0.36;
  const lead = k.lead ?? 1;
  const [ly, lp] = k.look ?? [0, 0];
  const front = { z: sp, yaw: 0.08 };
  const back = { z: -sp * 0.92, yaw: 0.75 };
  const [l, r] = lead > 0 ? [front, back] : [back, front];
  const x = 0.13 + sp * 0.12;
  return {
    hips: V(0, k.y ?? 0.83, k.f ?? 0),
    turn: V(ln * 0.34, k.tw * 0.45, 0), spine: V(ln * 0.38, k.tw * 0.2, 0), chest: V(ln * 0.28, k.tw * 0.35, 0),
    head: V(-ln * 0.72 + lp, clamp(-k.tw * 0.85, -1.05, 1.05) + ly, 0),
    footL: { p: V(x, 0.085, l.z), yaw: l.yaw, pitch: 0 }, footR: { p: V(-x, 0.085, r.z), yaw: -r.yaw, pitch: 0 },
  };
}

/** Where a shoulder is for a trunk like that. */
function shoulder(k: Pick<Key, 'hips' | 'turn' | 'spine' | 'chest'>, s: number): THREE.Vector3 {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k.turn.x, k.turn.y, k.turn.z)).setPosition(k.hips);
  m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k.spine.x, k.spine.y, k.spine.z)).setPosition(0, 0.12, 0));
  m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k.chest.x, k.chest.y, k.chest.z)).setPosition(0, 0.18, 0));
  return V(0.205 * s, 0.16, 0).applyMatrix4(m);
}

/** A fist closed around a shaft: the wrist sits on the side of the shoulder. */
function grasp(at: THREE.Vector3, along: THREE.Vector3, from: THREE.Vector3, s: number): HandKey {
  const out = from.clone().sub(at);
  out.addScaledVector(along, -out.dot(along)).normalize();
  const high = smooth(1.35, 1.68, at.y);
  return { p: at.clone().addScaledVector(out, 0.075), grip: along.clone(), pole: V(lerp(0.75, 1, high) * s, lerp(-0.65, -0.3, high), lerp(-0.3, 0.2, high)) };
}

interface Moment {
  t: number;
  /** All numbers that are blended, in one row. */
  n: number[];
  q: THREE.Quaternion;
  still: boolean;
}

const quat = (along: THREE.Vector3, edge: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(bladeFrame(V(0, 0, 0), along, edge));

/** Reads a finished pose back into a row of numbers, so moves can start from anywhere. */
function rowOf(k: Key, blade: Blade, on: readonly [number, number]): number[] {
  const f = (a: Key['footL']): number[] => [a.p.x, a.p.y, a.p.z, a.yaw, a.pitch];
  return [...k.hips.toArray(), ...k.turn.toArray(), ...k.spine.toArray(), ...k.chest.toArray(), ...k.head.toArray(), ...f(k.footL), ...f(k.footR), ...blade.grip.toArray(), on[0], on[1], ...(k.arms === 'bow' ? k.handR : k.handL).p.toArray(), k.nock ?? 0];
}
const N = { hips: 0, turn: 3, spine: 6, chest: 9, head: 12, footL: 15, footR: 20, grip: 25, on: 28, left: 30, nock: 33 } as const;

const ON: Record<Cut['hold'], readonly [number, number]> = { two: [0.045, -0.11], one: [0.02, 0.02], shaft: [-0.3, 0.24], pair: [0.02, 0.02], bow: [0, 0] };

/** The fixed part of a cut: every key as numbers, edges taken from the path of the tip. */
const built = new Map<string, { cut: Cut; moments: Moment[]; free: (THREE.Vector3 | null)[] }>();
function build(name: string): { cut: Cut; moments: Moment[]; free: (THREE.Vector3 | null)[] } {
  const had = built.get(name);
  if (had) return had;
  const cut = CUTS[name];
  if (!cut) throw new Error(`No shape for the move ${name}`);
  const tip = (k: CutKey): THREE.Vector3 => vec(k.g).addScaledVector(dir(k.d), 0.8);
  const moments = cut.keys.map((k, i): Moment => {
    const along = dir(k.d);
    const edge = k.e ? vec(k.e) : tip(cut.keys[Math.min(i + 1, cut.keys.length - 1)]!).sub(tip(cut.keys[Math.max(i - 1, 0)]!));
    if (!k.e && k.still && i < cut.keys.length - 1 && k.t < 1) edge.copy(tip(cut.keys[i + 1]!)).sub(tip(k));
    if (edge.clone().addScaledVector(along, -edge.dot(along)).lengthSq() < 1e-4) edge.set(0, -1, 0.1);
    const t = trunk(k);
    const l = k.l ? vec(k.l) : V(0, 0, 0);
    const key = { ...t, handL: { p: l, grip: l, pole: l }, handR: { p: l, grip: l, pole: l }, blade: null, nock: k.n ?? 0, spin: 0 };
    return { t: k.t, n: rowOf(key, { grip: vec(k.g), along, edge }, k.on ?? ON[cut.hold]), q: quat(along, edge), still: !!k.still };
  });
  const out = { cut, moments, free: cut.keys.map((k) => (k.ld ? dir(k.ld) : null)) };
  built.set(name, out);
  return out;
}

/** Turns a frame of a move into moments of its shape. */
export function moment(m: Pick<Move, 'windup' | 'active' | 'recovery'>, f: number): number {
  if (f <= m.windup) return f / m.windup;
  if (f <= m.windup + m.active) return 1 + (f - m.windup) / m.active;
  return 2 + Math.min(1, (f - m.windup - m.active) / m.recovery);
}
const frameAt = (m: Pick<Move, 'windup' | 'active' | 'recovery'>, t: number): number => (t <= 1 ? t * m.windup : t <= 2 ? m.windup + (t - 1) * m.active : m.windup + m.active + (t - 2) * m.recovery);

/**
 * The body at one frame of an attack. Starts at whatever pose came before and ends in `home`,
 * passing smoothly through every key of the shape.
 */
export function strike(shape: string, m: Pick<Move, 'windup' | 'active' | 'recovery'>, f: number, from: Key, home: Key): Key {
  const { cut, moments, free } = build(shape);
  const start = from.blade ?? sheathed(from);
  const end = home.blade ?? sheathed(home);
  const all: Moment[] = [
    { t: 0, n: rowOf(from, start, ON[cut.hold]), q: quat(start.along, start.edge), still: true },
    ...moments,
    { t: 3, n: rowOf(home, end, ON[cut.hold]), q: quat(end.along, end.edge), still: true },
  ];
  const at = moment(m, f);
  let i = 0;
  while (i < all.length - 2 && at > all[i + 1]!.t) i++;
  const a = all[i]!;
  const b = all[i + 1]!;
  const F = (k: Moment): number => frameAt(m, k.t);
  const span = Math.max(1e-3, F(b) - F(a));
  const u = clamp((f - F(a)) / span, 0, 1);
  const before = all[i - 1];
  const after = all[i + 2];
  const [h1, h2, h3, h4] = [2 * u ** 3 - 3 * u * u + 1, u ** 3 - 2 * u * u + u, -2 * u ** 3 + 3 * u * u, u ** 3 - u * u];
  // Speed through a key is the average of both sides, weighted by time, so quick parts do not overshoot into slow ones.
  const through = (p: Moment | undefined, k: Moment, n: Moment | undefined, get: (x: Moment) => number): number => {
    if (k.still || !p || !n) return 0;
    const d0 = Math.max(1e-3, F(k) - F(p));
    const d1 = Math.max(1e-3, F(n) - F(k));
    return ((get(k) - get(p)) / d0) * (d1 / (d0 + d1)) + ((get(n) - get(k)) / d1) * (d0 / (d0 + d1));
  };
  const blend = (get: (x: Moment) => number): number => h1 * get(a) + h2 * span * through(before, a, b, get) + h3 * get(b) + h4 * span * through(a, b, after, get);
  const row = a.n.map((_, j) => blend((x) => x.n[j]!));
  const signed = (q: THREE.Quaternion, ref: THREE.Quaternion, c: 'x' | 'y' | 'z' | 'w'): number => (q.dot(ref) < 0 ? -q[c] : q[c]);
  const part = (c: 'x' | 'y' | 'z' | 'w'): number => blend((x) => signed(x.q, a.q, c));
  const q = new THREE.Quaternion(part('x'), part('y'), part('z'), part('w')).normalize();

  const v = (o: number): THREE.Vector3 => V(row[o]!, row[o + 1]!, row[o + 2]!);
  const foot = (o: number): Key['footL'] => ({ p: v(o), yaw: row[o + 3]!, pitch: row[o + 4]! });
  const along = V(0, 1, 0).applyQuaternion(q);
  const edge = V(0, 0, 1).applyQuaternion(q);
  const grip = v(N.grip);
  const key: Key = {
    hips: v(N.hips), turn: v(N.turn), spine: v(N.spine), chest: v(N.chest), head: v(N.head), footL: foot(N.footL), footR: foot(N.footR),
    blade: { grip, along, edge }, arms: home.arms, handL: from.handL, handR: from.handR, spin: 0,
    // A string is held or it is not: nothing swings through.
    nock: lerp(a.n[N.nock]!, b.n[N.nock]!, u),
  };
  const right = shoulder(key, -1);
  const left = shoulder(key, 1);
  const [onR, onL] = [row[N.on]!, row[N.on + 1]!];
  let mine: HandKey = grasp(grip.clone().addScaledVector(along, onR), along, right, -1);
  let other: HandKey;
  if (cut.hold === 'bow') {
    other = grasp(grip.clone(), along, left, 1);
    mine = { p: v(N.left), grip: V(0.2, 0.75, 0.4), pole: V(-0.8, 0.15, -0.9) };
  } else if (cut.hold === 'two' || cut.hold === 'shaft') other = grasp(grip.clone().addScaledVector(along, onL), along, left, 1);
  else {
    const p = v(N.left);
    const j = clamp(i - 1, 0, free.length - 1);
    const j2 = clamp(i, 0, free.length - 1);
    const g = free[j] && free[j2] ? mixDir(free[j]!, free[j2]!, h3) : V(-0.2, 0.25, 1);
    const high = smooth(1.35, 1.68, p.y);
    other = { p, grip: g, pole: V(lerp(0.9, 1, high), lerp(-0.4, -0.3, high), lerp(-0.5, 0.2, high)) };
  }
  // Hands let go of what they did before, and find their place in the stance again at the end.
  const last = frameAt(m, 3);
  const into = smooth(0, Math.min(6, m.windup * 0.6), f);
  const outOf = 1 - smooth(last - Math.min(9, m.recovery * 0.5), last, f);
  const hands = (h: HandKey, side: 'handL' | 'handR'): HandKey => {
    let out = h;
    if (into < 1) out = mixHand(from[side], out, into);
    if (outOf < 1) out = mixHand(home[side], out, outOf);
    return out;
  };
  key.handR = hands(mine, 'handR');
  key.handL = hands(other, 'handL');
  return key;
}

const mixHand = (a: HandKey, b: HandKey, t: number): HandKey => ({ p: a.p.clone().lerp(b.p, t), grip: mixDir(a.grip, b.grip, t), pole: a.pole.clone().lerp(b.pole, t) });

export type React = 'flinch' | 'knock' | 'recoil' | 'deflect' | 'stagger' | 'stunned' | 'die' | 'finished' | 'heal' | 'await' | 'cough';

/** Hangs the weapon low, whoever holds it and however. */
function droop(k: Key, w: number): Key {
  if (!k.blade || w <= 0) return k;
  const flat = V(k.blade.along.x, 0, k.blade.along.z);
  if (flat.lengthSq() < 0.05) flat.set(-0.3, 0, 1);
  const along = mixDir(k.blade.along, flat.normalize().setY(-0.75).normalize(), w);
  const turn = new THREE.Quaternion().setFromUnitVectors(k.blade.along.clone().normalize(), along);
  const drop = V(0, -0.24 * w * smooth(0.9, 1.4, k.blade.grip.y) - 0.1 * w, 0.02 * w);
  const about = (p: THREE.Vector3): THREE.Vector3 => p.clone().sub(k.blade!.grip).applyQuaternion(turn).add(k.blade!.grip).add(drop);
  const near = (h: HandKey): HandKey => (h.p.distanceTo(k.blade!.grip) < 0.42 ? { p: about(h.p), grip: h.grip.clone().applyQuaternion(turn), pole: h.pole } : h);
  return { ...k, handL: near(k.handL), handR: near(k.handR), blade: { grip: k.blade.grip.clone().add(drop), along, edge: k.blade.edge.clone().applyQuaternion(turn) } };
}

/**
 * What a blow does to a body, on top of any stance. `x` and `z` say which way it is pushed, in body space.
 * Returns the pose and how firmly the move itself places the feet, 0 leaves them to the footwork.
 */
export function react(kind: React, base: Key, f: number, frames: number, x: number, z: number, side: number): { key: Key; feet: number } {
  const t = clamp(f / frames, 0, 1);
  const nod = (k: Key, a: number, turn = 0): Key => ({ ...k, head: k.head.clone().add(V(a, turn, 0)) });
  if (kind === 'flinch' || kind === 'knock') {
    const big = kind === 'knock' ? 1.75 : 1;
    // Snaps away in three frames, comes back slowly, with one small rebound.
    const w = (f < 3 ? smooth(0, 3, f) : Math.exp(-(f - 3) / (frames * 0.27)) * Math.cos((f - 3) / (frames * 0.22)) * 0.85 + 0.15 * (1 - smooth(3, frames, f))) * big;
    const k = carry(base, V(x * 0.09 * w, -0.05 * Math.abs(w), z * 0.09 * w), V(z * 0.26 * w, -side * 0.34 * w, -x * 0.26 * w));
    return { key: droop(nod({ ...k, spine: k.spine.clone().add(V(z * 0.16 * w, -side * 0.2 * w, 0)) }, z * 0.3 * w, side * 0.35 * w), clamp(w * 0.35, 0, 0.6)), feet: 0 };
  }
  if (kind === 'recoil') {
    // The weapon is thrown up and out, and he with it.
    const w = f < 4 ? smooth(0, 4, f) : 1 - smooth(frames * 0.35, frames, f);
    const k = carry(base, V(-0.05 * w, 0.02 * w, -0.14 * w), V(-0.34 * w, -0.62 * w * side, 0.12 * w));
    if (k.blade) {
      const up = mixDir(k.blade.along, V(-0.7 * side, 0.75, -0.55).normalize(), w * 0.85);
      const q = new THREE.Quaternion().setFromUnitVectors(k.blade.along.clone().normalize(), up);
      const lift = V(-0.06 * side, 0.16, -0.06).multiplyScalar(w);
      const about = (h: HandKey): HandKey => (h.p.distanceTo(k.blade!.grip) < 0.42 ? { p: h.p.clone().sub(k.blade!.grip).applyQuaternion(q).add(k.blade!.grip).add(lift), grip: h.grip.clone().applyQuaternion(q), pole: h.pole } : h);
      [k.handL, k.handR] = [about(k.handL), about(k.handR)];
      k.blade = { grip: k.blade.grip.clone().add(lift), along: up, edge: k.blade.edge.clone().applyQuaternion(q) };
    }
    return { key: nod(k, -0.2 * w), feet: 0 };
  }
  if (kind === 'deflect') {
    // A short, hard push through the other blade.
    const w = f < 3 ? smooth(0, 3, f) : 1 - smooth(5, frames, f);
    const k = carry(base, V(0.04 * side * w, -0.03 * w, 0.12 * w), V(0.12 * w, 0.42 * side * w, 0));
    if (k.blade) {
      const push = V(0.12 * side, 0.05, 0.06).multiplyScalar(w);
      for (const h of ['handL', 'handR'] as const) k[h] = { ...k[h], p: k[h].p.clone().add(push) };
      k.blade = { ...k.blade, grip: k.blade.grip.clone().add(push) };
    }
    return { key: k, feet: 0 };
  }
  if (kind === 'stagger') {
    const w = smooth(0, 9, f) * (1 - smooth(frames - 14, frames, f));
    const reel = Math.sin(f * 0.19) * 0.5 + Math.sin(f * 0.11 + 1) * 0.5;
    const k = carry(base, V(0.05 * reel * w, -0.17 * w, -0.05 * w), V((0.3 + 0.05 * Math.sin(f * 0.23)) * w, 0.22 * reel * w, 0.12 * reel * w));
    return { key: droop(nod({ ...k, spine: k.spine.clone().add(V(0.28 * w, 0, 0)) }, 0.26 * w, 0.2 * reel * w), w), feet: 0 };
  }
  if (kind === 'stunned') {
    // His own blow rang through him. He is thrown back, then his knees give, he reels in circles with his head rolling, and
    // near the end he shakes it off.
    const thrown = f < 5 ? smooth(0, 5, f) : 1 - smooth(8, 30, f);
    const wake = smooth(frames - 34, frames - 18, f) * (1 - smooth(frames - 8, frames, f));
    const w = smooth(6, 26, f) * (1 - smooth(frames - 22, frames, f));
    const a = f * 0.105;
    // Every second and a half one knee gives way and catches again.
    const dip = Math.max(0, Math.sin(f * 0.07 - 0.6)) ** 4 * w;
    const [sx, sz] = [Math.sin(a) * w, Math.cos(a) * w];
    const k = carry(base, V(0.11 * sx, -0.1 * w - 0.13 * dip + 0.02 * thrown, 0.05 * sz - 0.13 * thrown), V(0.2 * w + 0.14 * sz - 0.42 * thrown, 0.2 * sx - 0.5 * side * thrown, -0.26 * sx));
    const shake = Math.sin(f * 0.9) * 0.55 * wake;
    const lolling = nod({ ...k, spine: k.spine.clone().add(V(0.2 * w + 0.12 * dip, 0, -0.14 * sx)) }, 0.34 * w + 0.3 * Math.sin(a * 1.7) * w - 0.35 * thrown, 0.42 * Math.sin(a * 1.3 + 0.8) * w + shake);
    lolling.head.z += 0.4 * Math.cos(a * 1.7) * w;
    const key = droop(lolling, w);
    // The free hand goes up to his head.
    const up = smooth(26, 44, f) * (1 - smooth(frames - 40, frames - 24, f));
    if (up > 0 && key.blade && key.handL.p.distanceTo(key.blade.grip) > 0.2) key.handL = { p: key.handL.p.clone().lerp(V(0.13 + 0.09 * sx, 1.44 - 0.1 * w - 0.13 * dip, 0.24), up), grip: key.handL.grip, pole: key.handL.pole.clone().lerp(V(1, -0.5, 0.1), up) };
    return { key, feet: 0 };
  }
  if (kind === 'cough') {
    // Smoke in his eyes and his throat: bent over, fits of coughing that shake him, one hand before his mouth, blind steps.
    const w = smooth(0, 9, f) * (1 - smooth(frames - 16, frames, f));
    const fit = f % 54;
    const hack = fit < 34 ? Math.max(0, Math.sin((fit / 34) * Math.PI * 3)) ** 2 : 0;
    const sway = Math.sin(f * 0.06 + side);
    const k = carry(base, V(0.05 * sway * w, (-0.1 - 0.05 * hack) * w, 0.03 * w), V((0.2 + 0.17 * hack) * w, 0.24 * sway * w, 0.05 * sway * w));
    const key = droop(nod({ ...k, spine: k.spine.clone().add(V((0.2 + 0.14 * hack) * w, 0, 0)) }, (0.22 + 0.24 * hack) * w, 0.2 * Math.sin(f * 0.1) * w), w);
    if (key.blade && key.handL.p.distanceTo(key.blade.grip) > 0.2) key.handL = { p: key.handL.p.clone().lerp(V(0.07, 1.4 - 0.07 * hack, 0.3), w), grip: key.handL.grip, pole: key.handL.pole.clone().lerp(V(1, -0.5, 0), w) };
    return { key, feet: 0 };
  }
  if (kind === 'heal') {
    const w = smooth(0, 12, f) * (1 - smooth(frames - 10, frames, f));
    const k = carry(base, V(0, -0.06 * w, 0), V(-0.06 * w, 0, 0));
    const deep = Math.sin(Math.PI * t);
    return { key: droop(nod({ ...k, chest: k.chest.clone().add(V(-0.16 * deep, 0, 0)) }, -0.3 * w), w * 0.9), feet: 0 };
  }
  if (kind === 'await') {
    // Low, coiled, one hand near the hilt. Nothing moves but the breath.
    const w = smooth(0, 30, f);
    const home = trunk({ tw: 0.42, ln: 0.26, y: 0.72 + 0.004 * Math.sin(f * 0.05), lead: -1, sp: 0.42 });
    const s = sheathed({ ...home, arms: base.arms });
    const grip = s.grip.clone().addScaledVector(s.along, -0.02);
    const key: Key = {
      ...home, blade: null, arms: base.arms, spin: 0,
      handL: { p: s.grip.clone().add(V(0.02, -0.02, -0.03)), grip: s.along.clone(), pole: V(1, -0.2, -0.75) },
      handR: { p: grip.clone().add(V(-0.11, 0.05, 0.1)), grip: s.along.clone(), pole: V(-0.7, 0.2, -0.5) },
    };
    const k = mixKey(base, key, w);
    return { key: w > 0.55 ? { ...k, blade: null } : k, feet: 0 };
  }
  // Falling: buckle, topple the way he was pushed, lie still.
  const kneel = kind === 'finished';
  const [a, b] = kneel ? [f < 21 ? 0 : smooth(21, 36, f), smooth(56, 80, f)] : [smooth(0, 16, f), smooth(11, 46, f)];
  const forward = kneel ? 1 : z >= -0.15 ? 1 : -1;
  const roll = clamp(kneel ? 0.12 : x, -0.7, 0.7);
  const low = trunk({ tw: 0.25 * side, ln: forward > 0 ? 0.55 : 0.2, y: 0.46, f: forward > 0 ? 0.04 : -0.1, sp: 0.2, lead: 1 });
  const hand = (s: number, p: THREE.Vector3): HandKey => ({ p, grip: V(-0.3 * s, 0, 1), pole: V(s, 0.4, -0.3) });
  const buckled: Key = {
    ...low, arms: base.arms, spin: 0, footL: { p: V(0.15, 0.1, 0.02), yaw: 0.2, pitch: 0.35 }, footR: { p: V(-0.17, 0.12, -0.34), yaw: -0.3, pitch: 0.8 },
    handL: hand(1, V(0.24, 0.62, 0.3)), handR: hand(-1, V(-0.3, 0.55, 0.28)), blade: base.blade && { grip: V(-0.32, 0.5, 0.34), along: dir([-24, -20]), edge: V(-0.3, -1, 0.2) },
  };
  const flat: Key = {
    hips: V(0.05 * roll, 0.14, 0.12 * forward), turn: V(1.46 * forward, 0.1 * side, 0.25 * roll), spine: V(0.03 * forward, 0, 0), chest: V(0.02 * forward, 0.1 * side, 0), head: V(-0.12 * forward, 0.7 * side, 0), arms: base.arms, spin: 0,
    footL: { p: V(0.17, 0.11, -0.68 * forward), yaw: 0.5, pitch: 1.25 * forward }, footR: { p: V(-0.13, 0.1, -0.56 * forward + 0.02), yaw: -0.4, pitch: 1.2 * forward },
    handL: hand(1, V(0.46, 0.08, 0.72 * forward)), handR: hand(-1, V(-0.44, 0.08, 0.55 * forward)),
    blade: base.blade && { grip: V(-0.5, 0.05, 0.6 * forward), along: V(-0.55, 0.0, 0.8).normalize(), edge: V(0.8, 0.1, 0.55) },
  };
  let k = base;
  if (kneel && f < 21) return { key: react('stagger', base, f + 8, 200, 0, 0, side).key, feet: 0 };
  if (a > 0) k = mixKey(droop(base, a), buckled, a);
  if (b > 0) {
    // Falls faster and faster, then one dull bounce.
    const down = Math.min(1, b * b * 1.08);
    k = mixKey(k, flat, down);
    const land = kneel ? 80 : 46;
    const bounce = Math.max(0, Math.sin(clamp((f - land + 4) / 9, 0, 1) * Math.PI)) * 0.03;
    k.hips = k.hips.clone().add(V(0, bounce, 0));
  }
  return { key: k, feet: a > 0.02 ? lerp(0.12, 0.3, a) : 0 };
}
