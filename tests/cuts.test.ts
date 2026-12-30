import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ANKLE, BALL, HEEL } from '../src/actors/footwork';
import { Bone, BONE_COUNT, Extra } from '../src/actors/skeleton';
import { CUTS } from '../src/content/cuts';
import { MOVES, total } from '../src/content/moves';
import { arena } from './bot';

const at = (m: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(m);

interface Report { hands: number; handsAt: string; slide: number; pop: number; popAt: string; deep: number; float: number; self: number; selfAt: number }

/** Plays one attack from its stance back to its stance and measures the drawn skeleton. */
function measure(move: string): Report {
  const kind = move.startsWith('sabre') ? 'swordsman' : move.startsWith('spear') ? 'spearman' : move.startsWith('club') ? 'brute' : move.startsWith('captain') ? 'masanari' : move.startsWith('steppe') ? 'archer' : move.startsWith('clay') ? 'thrower' : 'toma';
  const own = MOVES[move]!;
  const arms = /^(dag|twin|crab|vanish)/.test(move) ? 'daggers' : /^(chuck|hail|thunder|mill)/.test(move) ? 'nunchucks' : /^(bow|three|gate|fallingStars|steppe)/.test(move) ? 'bow' : /^(lance|ripTide|whirlpool|fallingMast)/.test(move) ? 'spear' : /^(iron|shutGate|walkingHill|millstone)/.test(move) ? 'club' : /^(great|longHarvest|splitCedar|lastWord)/.test(move) ? 'great' : 'sword';
  const a = arena(kind === 'toma' ? ['toma', 'swordsman'] : ['toma', kind]);
  const who = a.fight.fighters[kind === 'toma' ? 0 : 1]!;
  const foe = a.fight.fighters[kind === 'toma' ? 1 : 0]!;
  who.mover.place(0, 0, 0);
  foe.mover.place(0, 1.9, Math.PI);
  foe.health = 1e6;
  foe.posture = 1e6;
  if (kind === 'toma') who.mover.guard = /^(high|low)/.exec(move)?.[1] as 'high' | 'low' ?? 'middle';
  if (kind === 'toma') who.figure.arm(arms);
  if (own.out === 'sheath') who.mover.drawn = false;
  who.target = foe;
  a.run(60);
  if (own.out === 'air') { who.mover.leap(4.9, 0, 1); a.run(3); }
  if (own.out === 'sheath') who.mover.drawn = true;
  if (move === 'finisher') who.finish(foe); else who.attack(move);
  const out: Report = { hands: 0, handsAt: '', slide: 0, pop: 0, popAt: '', deep: 0, float: 0, self: 9, selfAt: 0 };
  const lock: (THREE.Vector3 | null)[] = [null, null];
  let old: THREE.Vector3[] | null = null;
  let speed: number[] = [];
  const m = who.mover;
  const { hold } = CUTS[MOVES[move]!.shape ?? move]!;
  let [px, pz, py] = [m.x, m.z, who.figure.animator.y];
  a.run(total(MOVES[move]!) + 25, (f) => {
    const frozen = who.pause > 0;
    const sk = who.figure.skeleton.frames;
    const act = who.act;
    if (act?.move && act.frame > 6 && act.frame < act.frames - 9) {
      // Distance from each fist to the shaft.
      const w = sk[arms === 'daggers' ? Extra.daggerR : arms === 'nunchucks' ? Extra.stickA : arms === 'sword' ? Bone.weapon : Extra[arms]]!;
      const inv = w.clone().invert();
      for (const [b, name] of [[Bone.handR, 'right'], [Bone.handL, 'left']] as const) {
        if (name === 'left' && (hold === 'one' || hold === 'pair')) continue;
        // The right hand is at the string.
        if (name === 'right' && (hold === 'bow' || (move === 'clayLob' && act.frame > own.windup))) continue;
        const p = at(sk[b]!).applyMatrix4(inv);
        const off = Math.hypot(p.x, p.z);
        if (off > out.hands) { out.hands = off; out.handsAt = `${name} frame ${act.frame}`; }
      }
      // The blade must not go through his own head.
      const head = at(sk[Bone.head]!).add(new THREE.Vector3(0, 0.1, 0));
      const tip = new THREE.Vector3(0, hold === 'shaft' ? 1.6 : arms === 'daggers' ? 0.46 : arms === 'nunchucks' ? 0.3 : arms === 'great' ? 1.4 : 0.95, 0).applyMatrix4(w);
      const near = new THREE.Line3(at(w), tip).closestPointToPoint(head, true, new THREE.Vector3()).distanceTo(head);
      if (near < out.self) { out.self = near; out.selfAt = act.frame; }
    }
    who.figure.animator.feet.feet.forEach((foot, i) => {
      const frame = sk[i ? Bone.footR : Bone.footL]!;
      if (!foot.planted) { lock[i] = null; return; }
      const roll = foot.pitch - foot.strike >= 0 ? BALL : -HEEL;
      const p = new THREE.Vector3(0, -ANKLE, roll).applyMatrix4(frame);
      out.deep = Math.max(out.deep, -p.y);
      out.float = Math.max(out.float, p.y);
      p.set(p.x - Math.sin(foot.yaw) * roll, 0, p.z - Math.cos(foot.yaw) * roll);
      if (lock[i]) out.slide = Math.max(out.slide, lock[i]!.distanceTo(p));
      else lock[i] = p;
    });
    const now = sk.slice(0, BONE_COUNT).map(at);
    if (old && !frozen) {
      const v = now.map((p, i) => Math.hypot(p.x - old![i]!.x - (m.x - px), p.y - old![i]!.y - (who.figure.animator.y - py), p.z - old![i]!.z - (m.z - pz)));
      if (speed.length) v.forEach((s, i) => {
        // Arms are meant to be quick, the trunk is not.
        if (i > Bone.head) return;
        const jump = s - speed[i]!;
        if (jump > out.pop) { out.pop = jump; out.popAt = `bone ${i} frame ${act?.frame ?? `after ${f}`}`; }
      });
      speed = v;
    }
    if (!frozen) { old = now; [px, pz, py] = [m.x, m.z, who.figure.animator.y]; }
  });
  return out;
}

describe('attack shapes on the skeleton', () => {
  for (const move of Object.keys(MOVES)) {
    it(move, () => {
      const r = measure(move);
      if (import.meta.env.VITE_DIAG) console.log(`${move.padEnd(14)} hands ${r.hands.toFixed(3)} ${r.handsAt.padEnd(16)} slide ${r.slide.toFixed(3)} pop ${r.pop.toFixed(3)} ${r.popAt.padEnd(20)} deep ${r.deep.toFixed(3)} float ${r.float.toFixed(3)} head ${r.self.toFixed(2)} @${r.selfAt}`);
      expect(r.hands, `a hand leaves the grip: ${r.handsAt}`).toBeLessThan(0.13);
      expect(r.slide, 'a planted foot slid').toBeLessThan(0.02);
      expect(r.pop, `${r.popAt} jumped`).toBeLessThan(0.12);
      expect(r.deep, 'a foot sinks').toBeLessThan(0.05);
      expect(r.float, 'a planted foot floats').toBeLessThan(0.05);
      expect(r.self, `the blade goes through his head at frame ${r.selfAt}`).toBeGreaterThan(0.1);
    });
  }
});
