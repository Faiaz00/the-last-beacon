import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Figure } from '../src/actors/actor';
import { ANKLE, BALL, HEEL } from '../src/actors/footwork';
import type { Manner } from '../src/actors/animator';
import { CAST, type Who } from '../src/actors/cast';
import { Bone, BONE_COUNT } from '../src/actors/skeleton';
import { arena } from './bot';
import { ACTS, actCommand, type Act } from '../src/debug/acts';
import { Solids } from '../src/world/solids';

const STEP = 1 / 60;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

interface Report { slide: number; pop: number; popAt: string; deep: number; gap: number; sunk: number; travelled: number; all: string[] }

/** Plays a scripted move and measures the real skeleton, exactly as it is drawn. */
function play(act: Act, ground: (x: number, z: number) => number, who: Manner = { idle: 'stand', walk: 'hilt', scale: 1 }, setup?: (s: Solids) => void): Report {
  const { scale } = who;
  const solids = new Solids({ height: ground });
  setup?.(solids);
  const fig = new Figure({ ...who }, solids, () => -1e4);
  fig.mover.place(0, 0, 0);
  const state = { heading: 0 };
  const out: Report = { slide: 0, pop: 0, popAt: '', deep: 0, gap: 0, sunk: 0, travelled: 0, all: [] };
  const lock: (THREE.Vector3 | null)[] = [null, null];
  let old: THREE.Matrix4[] | null = null;
  let speed: number[] = [];
  for (let f = 0; f < act.frames; f++) {
    const m = fig.mover;
    const [px, py, pz] = [m.x, fig.animator.y, m.z];
    fig.command = actCommand(act, f, m, STEP, state);
    fig.move(STEP, f * STEP, 0.4);
    out.sunk = Math.max(out.sunk, Math.abs(fig.animator.y - m.y));
    out.travelled += Math.hypot(m.x - px, m.z - pz);
    fig.animator.feet.feet.forEach((foot, i) => {
      const frame = fig.skeleton.frames[i ? Bone.footR : Bone.footL]!;
      const sole = (z: number): THREE.Vector3 => V(0, -ANKLE, z).applyMatrix4(frame);
      if (!foot.planted) {
        lock[i] = null;
        return;
      }
      const at = sole(foot.pitch - foot.strike >= 0 ? BALL : -HEEL);
      const flat = V(at.x, 0, at.z);
      // The pivot may pass from heel to ball once per step, so compare through the foot's own spot.
      const roll = foot.pitch - foot.strike >= 0 ? BALL : -HEEL;
      flat.x -= Math.sin(foot.yaw) * roll * scale;
      flat.z -= Math.cos(foot.yaw) * roll * scale;
      const l = lock[i];
      if (l) out.slide = Math.max(out.slide, l.distanceTo(flat));
      else lock[i] = flat;
      const lowest = Math.min(sole(BALL).y - ground(sole(BALL).x, sole(BALL).z), sole(-HEEL).y - ground(sole(-HEEL).x, sole(-HEEL).z));
      out.gap = Math.max(out.gap, lowest);
      out.deep = Math.max(out.deep, -lowest);
    });
    // Popping: how fast each bone moves beyond what the body itself does.
    const now = fig.skeleton.frames.map((x) => x.clone());
    if (old) {
      const v = now.map((x, i) => {
        const a = V(0, 0, 0).setFromMatrixPosition(x);
        const b = V(0, 0, 0).setFromMatrixPosition(old![i]!);
        return Math.hypot(a.x - b.x - (m.x - px), a.y - b.y - (fig.animator.y - py), a.z - b.z - (m.z - pz));
      });
      for (let i = 0; i < BONE_COUNT; i++) {
        // Feet stop dead when they meet the ground, and a changing guard is meant to be quick.
        const quick = [Bone.shinL, Bone.footL, Bone.shinR, Bone.footR].includes(i as never) ? 0.45 : [Bone.handL, Bone.handR, Bone.weapon].includes(i as never) ? 0.8 : 1;
        const jump = (v[i]! - (speed[i] ?? v[i]!)) * quick;
        if (jump > 0.06) out.all.push(`${act.name} f${f} ${m.mode} bone${i} ${jump.toFixed(2)}`);
        if (jump > out.pop) {
          out.pop = jump;
          out.popAt = `bone ${i} frame ${f} ${m.mode}`;
        }
      }
      speed = v;
    }
    old = now;
  }
  return out;
}

const hills = (x: number, z: number): number => Math.sin(x * 0.7) * 0.25 + Math.sin(z * 0.5 + 1) * 0.35;

describe('every move, measured on the drawn skeleton', () => {
  // A smaller body has to swing its legs faster to run at the same speed.
  const limit = (scale: number): number => 0.1 / scale;
  for (const act of ACTS) {
    it(act.name, () => {
      const flat = play(act, () => 0);
      const rough = play(act, hills);
      const small = play(act, () => 0, { idle: 'stand', walk: 'hilt', scale: 0.82 });
      if (import.meta.env.VITE_DIAG) console.log([...flat.all, ...(flat.all.length ? [] : rough.all.map((l) => `hills ${l}`))].join('\n'), `\n${act.name}: slide ${flat.slide.toFixed(3)}/${rough.slide.toFixed(3)} gap ${flat.gap.toFixed(3)}/${rough.gap.toFixed(3)} deep ${flat.deep.toFixed(3)}/${rough.deep.toFixed(3)}`);
      for (const [where, r, scale] of [['flat', flat, 1], ['hills', rough, 1], ['small body', small, 0.82]] as const) {
        expect(r.slide, `${where}: a planted foot slid (metres)`).toBeLessThan(0.02);
        expect(r.pop, `${where}: ${r.popAt} jumped (metres in one frame)`).toBeLessThan(limit(scale));
        expect(r.sunk, `${where}: the body is drawn away from where it stands`).toBeLessThan(0.1);
        expect(r.gap, `${where}: a planted foot floats`).toBeLessThan(0.05);
        expect(r.deep, `${where}: a planted foot sinks`).toBeLessThan(0.05);
      }
    });
  }
});

describe('everyone in the cast, every move they have', () => {
  for (const who of Object.keys(CAST) as Who[]) {
    it(CAST[who].name, () => {
      const { manner } = CAST[who].build();
      // Metres on a wide or tall body are larger for the same turn of a joint, and a short one has to hurry.
      const size = Math.max(manner.scale * (manner.wide ?? 1), 1 / manner.scale);
      for (const act of ACTS) {
        if (act.sword && manner.walk !== 'hilt') continue;
        const r = play(act, () => 0, manner);
        if (import.meta.env.VITE_DIAG) console.log(who, act.name, r.slide.toFixed(3), r.pop.toFixed(3), r.popAt, r.gap.toFixed(3), r.deep.toFixed(3));
        expect(r.slide, `${act.name}: a planted foot slid`).toBeLessThan(0.02);
        expect(r.pop, `${act.name}: ${r.popAt} jumped`).toBeLessThan(0.1 * size);
        expect(r.gap, `${act.name}: a planted foot floats`).toBeLessThan(0.05);
        expect(r.deep, `${act.name}: a planted foot sinks`).toBeLessThan(0.05);
      }
    });
  }
});

describe('turning round', () => {
  it.each([false, true])('his feet come round with him, running: %s', (run) => {
    const a = arena(['toma']);
    const p = a.fight.player;
    p.mover.place(0, 0, 0);
    a.hands.run = run;
    a.hands.z = 1;
    a.run(50);
    // From a stand, as when somebody looks about first.
    a.hands.z = 0;
    a.run(36);
    a.hands.z = -1;
    let wrong = 0;
    const line: string[] = [];
    a.run(40, () => {
      const h = p.mover.heading;
      const off = p.figure.animator.feet.feet.map((f) => Math.abs(Math.atan2(Math.sin(f.yaw - h), Math.cos(f.yaw - h))));
      // A foot still points back where he came from.
      if (Math.max(...off) > 1.6) wrong++;
      if (import.meta.env.VITE_DIAG) line.push(off.map((o) => o.toFixed(1)).join('/'));
    });
    if (import.meta.env.VITE_DIAG) console.log('feet behind for', wrong, line.join(' '));
    expect(wrong).toBeLessThan(10);
  });
});
