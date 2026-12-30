import * as THREE from 'three';
import { MOVE } from '../content/movement';
import type { Arms } from '../content/weapons';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Footwork, type Step, type Walker } from './footwork';
import { wrap, type Grip, type Mover } from './mover';
import { carry, GUARD_POSE, mixDir, mixKey, sheathed, stance, toPose, V, type Archery, type Key, type Life, type PoseName } from './poses';
import { BACK, REST, SHIN, THIGH, type Pose } from './skeleton';

/** How one kind of person stands and walks. */
export interface Manner {
  idle: PoseName;
  /** 'hilt' keeps a hand on the sheath, 'free' swings both arms, 'keep' carries the idle pose along. */
  walk: 'hilt' | 'free' | 'keep';
  scale: number;
  /** Extra width of the whole body. */
  wide?: number;
  /** Fighting stance and block of people who do not use the three guards. */
  ready?: PoseName | undefined;
  cover?: PoseName | undefined;
  /** What he fights with, when it is not in the right hand. */
  arms?: Arms;
}

/** An action that takes over the body, such as an attack. */
export interface Part {
  /** Changes whenever a new action begins. */
  id: number;
  /** Frames to blend in from the last pose. 0 when the action itself starts from `from`. */
  blend: number;
  /** `feet` above zero places the feet by hand, at that blend per step. */
  pose(from: Key, home: Key, life: Life): { key: Key; feet: number };
  /** How far the body will still travel, and how long one step takes. */
  lead: { x: number; z: number };
  quick: number;
}

/** Kept a little short of straight, because a knee snaps when a leg locks. */
const LEG = THIGH + SHIN - 0.02;
/** Goes a little past the end and comes back, for weight. */
const ease = (t: number): number => t * t * (3 - 2 * t);
const overshoot = (t: number): number => ease(Math.min(1, t * 1.35)) + 0.07 * Math.sin(Math.PI * ease(t)) * t;

/** Turns the state of a Mover into a full body pose. */
export class Animator {
  readonly feet = new Footwork();
  /** Height the body is drawn at, smoothed over steps. */
  y = 0;
  readonly landed: Step[] = [];
  arms: Arms = 'sword';
  /** Kept up to date by whoever shoots. */
  bow: Archery | null = null;
  private lagY = 0;
  private climbRate = 0;
  private wasAir = false;
  private wave = 0;
  private bob = 0;
  private roll = 0;
  private lastY = 0;
  private lastX = 0;
  private lastZ = 0;
  private label = '';
  private from: Key | null = null;
  private last: Key | null = null;
  private fade = 1;
  private fadeFrames = 10;
  private bouncy = false;
  private mode: Mover['mode'] = 'ground';
  private part = 0;
  private partFrom: Key | null = null;
  private actFrom: Key | null = null;
  private actLast: Key | null = null;
  private actFade = 1;
  private actFrames = 6;
  private sunk = 0;
  /** Which foot leads the current dodge. */
  private leading: 0 | 1 = 0;
  private squash = 0;
  private squashV = 0;
  private readonly lean = new THREE.Vector3();
  private readonly look = new THREE.Vector2();
  private lvx = 0;
  private lvz = 0;
  private fresh = true;

  constructor(readonly manner: Manner) {
    this.arms = manner.arms ?? 'sword';
  }

  /** `gaze` is a point in the world worth looking at. */
  step(dt: number, m: Mover, t: number, gust: number, floor: (x: number, z: number, y: number) => number, gaze: THREE.Vector3 | null, block: boolean, part: Part | null = null): Pose {
    const { manner, feet } = this;
    const s = Math.sin(m.heading);
    const c = Math.cos(m.heading);
    const v = m.speed;
    const pace = v <= MOVE.walk ? v / MOVE.walk : 1 + clamp((v - MOVE.walk) / (MOVE.run - MOVE.walk), 0, 1);
    const jump = Math.hypot(m.x - this.lastX, m.z - this.lastZ) > 1.5;
    if (this.fresh || jump) {
      this.lastY = m.y;
      this.lagY = 0;
      this.lvx = m.vx;
      this.lvz = m.vz;
    }
    const moved = this.fresh || jump ? V(0, 0, 0) : V(m.x - this.lastX, m.y - this.lastY, m.z - this.lastZ);
    this.lastX = m.x;
    this.lastZ = m.z;
    // Arms and hips follow the feet with a little inertia, so a broken rhythm never shows as a jump.
    const beat = 2 * Math.PI * (feet.phase - feet.duty / 2);
    this.wave = damp(this.wave, Math.cos(2 * Math.PI * feet.phase) * feet.gait, 24, dt);
    this.bob = damp(this.bob, Math.cos(2 * beat) * feet.gait, 30, dt);
    this.roll = damp(this.roll, Math.cos(beat) * feet.gait, 24, dt);
    const life: Life = { ...(this.bow ? { bow: this.bow } : {}), arms: this.arms, t, gust, phase: feet.phase, wave: this.wave, pace, goX: v > 0.1 ? (m.vx * c - m.vz * s) / v : 0, goZ: v > 0.1 ? (m.vx * s + m.vz * c) / v : 1 };

    // 1. What the body is doing underneath any special action.
    const [name, base] = this.ground(m, life, block);
    const [label, frames, target] = this.withHands(m, life, name, base);
    if (label !== this.label) {
      this.from = this.last;
      this.fade = this.last ? 0 : 1;
      this.fadeFrames = frames;
      this.bouncy = label.startsWith('guard') && this.label.startsWith('guard');
      this.label = label;
    }
    this.fade = Math.min(1, this.fade + (dt * 60) / this.fadeFrames);
    const mixed = this.from && this.fade < 1 ? mixKey(this.from, target, this.bouncy ? overshoot(this.fade) : ease(this.fade)) : target;
    this.last = mixed;

    // 2. Weight: leaning into speed, bobbing with each step, sinking after a landing.
    if (m.impact > 0) this.squashV -= Math.min(m.impact, 8) * 0.42;
    this.squashV += (-240 * this.squash - 19 * this.squashV) * dt;
    this.squash = Math.max(-0.42, this.squash + this.squashV * dt);
    const ax = (m.vx - this.lvx) / Math.max(dt, 1e-3);
    const az = (m.vz - this.lvz) / Math.max(dt, 1e-3);
    this.lvx = m.vx;
    this.lvz = m.vz;
    const ground = m.mode === 'ground';
    const front = ground ? clamp((ax * s + az * c) * 0.011, -0.16, 0.16) : 0;
    const sideways = ground ? clamp((ax * c - az * s) * -0.011, -0.13, 0.13) : 0;
    this.lean.x = damp(this.lean.x, front, 9, dt);
    this.lean.z = damp(this.lean.z, sideways, 9, dt);
    const rush = clamp(pace - 1, 0, 1);
    const moving = smooth(0.15, 0.8, pace) * (ground ? 1 : 0);
    const small = m.crouched ? 0.75 : name.startsWith('guard') || name === 'block' ? 0.7 : 1;
    const shift = V(
      0.02 * this.roll * moving * (1 - rush),
      (lerp(0.014, -0.042, rush) * this.bob - 0.01 * feet.gait) * moving * small + this.squash,
      0,
    );
    let key = carry(mixed, shift, this.lean);
    key.spine = key.spine.clone();
    key.spine.x -= this.squash * 1.1;
    key.head = key.head.clone();
    key.head.x += this.squash * 0.6;
    if (!part) this.gaze(key, m, gaze, dt);

    // 3. Special actions take over the whole body.
    let act = this.action(m, key, life);
    const partId = part?.id ?? 0;
    const begins = partId !== this.part;
    if (begins && part) this.partFrom = this.actLast ?? key;
    if (part) {
      const under = act;
      act = part.pose(this.partFrom!, under.key, life);
      if (m.mode === 'air') {
        // In the air the legs belong to the jump.
        act = { key: { ...act.key, footL: under.key.footL, footR: under.key.footR }, feet: under.feet };
      }
    }
    if (part && !part.blend && begins) {
      this.mode = m.mode;
      this.actFrom = null;
      this.actFade = 1;
    } else if (part && !part.blend) {
      this.mode = m.mode;
    } else if (m.mode !== this.mode || begins) {
      // Every change of action blends from wherever the body is right now.
      this.mode = m.mode;
      this.actFrom = this.actLast;
      if (this.actFrom) this.actFrom = { ...this.actFrom, spin: wrap(this.actFrom.spin) };
      this.actFade = 0;
      this.actFrames = part ? part.blend : { ground: 10, air: 9, dodge: 4, roll: 4, climb: 5, land: 4, act: 6, hang: 6 }[m.mode];
    }
    this.part = partId;
    this.actFade = Math.min(1, this.actFade + (dt * 60) / this.actFrames);
    key = this.actFrom && this.actFade < 1 ? mixKey(this.actFrom, act.key, ease(this.actFade)) : act.key;
    if (!act.key.blade && this.actFade < 1 && !this.actFrom?.blade) key.blade = null;
    this.actLast = key;

    // 4. Height over steps, then feet.
    const rise = m.y - this.lastY;
    this.lastY = m.y;
    // The speed of a fall means nothing once he stands.
    if (this.wasAir && m.mode !== 'air') this.climbRate = rise;
    this.wasAir = m.mode === 'air';
    // A slope is followed exactly. Only sudden steps, such as stairs, are smoothed.
    const sudden = rise - this.climbRate;
    if (m.mode !== 'climb' && m.mode !== 'air' && m.mode !== 'hang' && Math.abs(sudden) > 0.03 && Math.abs(sudden) < 0.6) {
      this.lagY -= sudden;
      this.climbRate = lerp(this.climbRate, rise, 0.12);
    } else this.climbRate = lerp(this.climbRate, rise, 0.4);
    this.lagY *= Math.exp(-13 * dt);
    this.y = m.y + this.lagY;
    const k = manner.scale;
    const kx = k * (manner.wide ?? 1);
    const walker: Walker = {
      x: m.x, y: m.y, z: m.z, vx: m.vx, vz: m.vz, heading: m.heading, scale: k, wide: manner.wide ?? 1, homes: [key.footL, key.footR], rush, small,
      floor: (x, z) => floor(x, z, m.y),
      ...(part ? { step: { x: part.lead.x, z: part.lead.z, quick: part.quick } } : {}),
    };
    this.landed.length = 0;
    if (this.fresh || jump) feet.reset(walker);
    if (act.feet > 0) {
      for (const side of [0, 1] as const) {
        const f = side ? key.footR : key.footL;
        const at = f.p.clone();
        let pitch = f.pitch;
        if (key.spin) {
          at.sub(key.hips).applyAxisAngle(V(1, 0, 0), key.spin).add(key.hips);
          pitch += key.spin;
        }
        feet.hold(side, V(m.x + at.x * c * kx + at.z * s * k, this.y + at.y * k, m.z - at.x * s * kx + at.z * c * k), m.heading + f.yaw, pitch, act.feet, moved);
      }
    } else {
      feet.step(dt, walker);
      this.landed.push(...feet.steps);
    }

    // 5. Bring the feet back into body space and lower the hips until both planted legs reach.
    const out = key.spin ? { ...key, footL: { ...key.footL }, footR: { ...key.footR } } : key;
    const spun = key.spin;
    const pose = toPose({ ...out, spin: spun });
    for (const side of [0, 1] as const) {
      const f = feet.feet[side];
      const dx = f.ankle.x - m.x;
      const dz = f.ankle.z - m.z;
      const target2 = side ? pose.footR : pose.footL;
      target2.p.set((dx * c - dz * s) / kx, (f.ankle.y - this.y) / k, (dx * s + dz * c) / k);
      target2.yaw = f.yaw - m.heading;
      target2.pitch = feet.sole(f);
    }
    if (act.feet === 0) this.reach(pose, m);
    else if (this.sunk > 0.002 && m.mode !== 'climb' && m.mode !== 'hang') {
      // Hips that were lowered to reach the ground rise over a few frames, not at once.
      this.sunk *= 0.8;
      this.lower(pose, this.sunk);
    }
    this.fresh = false;
    return pose;
  }

  private ground(m: Mover, o: Life, block: boolean): [string, Key] {
    const { idle, walk, ready, cover } = this.manner;
    if (m.onBeam && !m.drawn) return ['balance', stance('balance', o)];
    if (this.bow && this.arms === 'bow' && m.drawn) {
      // The bow goes wherever his feet go. Low down he shoots from the knees.
      if (m.crouched) return ['bowLow', carry(stance('bowAim', o), V(0, -0.27, 0), V(0.05, 0, 0))];
      return m.running && this.bow.up < 0.05 && m.mode !== 'act' ? this.keep('bowReady', o) : ['bowReady', stance('bowReady', o)];
    }
    if (m.crouched) return m.drawn ? ['crouchArmed', stance('crouchArmed', o)] : ['crouch', stance('crouch', o)];
    if (m.drawn) {
      const steady = m.mode === 'act';
      if (block && !steady) return ['block', stance(cover ?? 'block', o)];
      if (ready) return !steady && m.running ? this.keep(ready, o) : [ready, stance(ready, o)];
      if (!steady && (m.running || (!m.facing && o.pace > 0.25))) return ['travelArmed', stance('travelArmed', o)];
      const g = this.armedIdle ?? GUARD_POSE[m.guard];
      return [g, stance(g, o)];
    }
    if (o.pace < 0.12) return ['idle', stance(idle, o)];
    if (walk === 'hilt') return ['travel', stance('travel', o)];
    const k = stance('travel', o);
    if (walk === 'free') {
      const m2 = stance('travel', { ...o, wave: -o.wave }).handR;
      const flip = (p: THREE.Vector3): THREE.Vector3 => V(-p.x, p.y, p.z);
      k.handL = { p: flip(m2.p), grip: flip(m2.grip), pole: flip(m2.pole) };
      return ['travelFree', k];
    }
    return this.keep(idle, o);
  }

  /** Travels and keeps hold of whatever a stance holds. */
  private keep(name: PoseName, o: Life): [string, Key] {
    const k = stance('travel', o);
    const i = stance(name, o);
    const sink = V(0, k.hips.y - i.hips.y - 0.02, 0.02);
    const held = carry(i, sink, V(0.04, 0, 0));
    return ['travelKeep', { ...held, footL: k.footL, footR: k.footR, hips: V(0, held.hips.y, held.hips.z) }];
  }
  /** Replaces the first guard after a scene starts, for example a lowered blade. */
  armedIdle: PoseName | null = null;

  /** Drawing and putting away the sword, on top of standing or moving. */
  private withHands(m: Mover, o: Life, name: string, base: Key): [string, number, Key] {
    if (m.hand === 'guard') this.armedIdle = null;
    if (m.hand !== 'draw' && m.hand !== 'sheathe') return [name, name === 'idle' ? 16 : name === 'block' ? 5 : name.startsWith('guard') ? (this.label.startsWith('guard') ? 14 : 12) : 11, base];
    const empty = m.speed > 0.25 ? stance(m.crouched ? 'crouch' : 'travel', o) : stance(m.crouched ? 'crouch' : this.manner.idle, o);
    const home = sheathed(empty);
    const onHilt = (pull: number): Key => {
      if (this.arms === 'bow') {
        // The left hand takes it off the back and swings it round to the front.
        const grip = home.grip.clone().lerp(V(0.42, 1.34, 0.12), pull);
        return { ...empty, handL: { p: grip.clone().add(V(0.03, 0, 0.05)), grip: home.along.clone(), pole: V(1, 0.2, -0.3) }, blade: { grip, along: mixDir(home.along, V(-0.1, 1, 0), pull), edge: mixDir(home.edge, V(0.9, 0, 0.3), pull) } };
      }
      if (BACK[this.arms]) {
        // The right hand reaches over the shoulder and swings it out in front of him.
        const grip = home.grip.clone().lerp(V(-0.32, 1.42, 0.2), pull);
        const along = mixDir(home.along, V(-0.25, 0.9, 0.2), pull);
        return { ...empty, handR: { p: grip.clone().add(V(-0.05, 0.02, 0.03)), grip: along.clone(), pole: V(-1, 0.35, -0.2) }, blade: { grip, along, edge: mixDir(home.edge, V(0, -0.2, 1), pull) } };
      }
      if (this.arms !== 'sword') {
        // Short weapons come off the belt with one quick pull forward.
        const grip = home.grip.clone().addScaledVector(home.along, -pull * 0.22).add(V(-0.06 * pull, 0.1 * pull, 0.12 * pull));
        const flip = (p: THREE.Vector3): THREE.Vector3 => V(-p.x, p.y, p.z);
        const handR = { p: grip.clone().add(V(-0.07, 0.02, 0.02)), grip: home.along.clone(), pole: V(-0.8, -0.1, -0.8) };
        return {
          ...empty, handR, handL: this.arms === 'daggers' ? { p: flip(handR.p), grip: flip(handR.grip), pole: flip(handR.pole) } : empty.handL,
          blade: { grip, along: home.along.clone(), edge: home.edge.clone() },
        };
      }
      const grip = home.grip.clone().addScaledVector(home.along, -pull * 0.93).add(V(-0.1 * pull, 0.12 * pull, 0));
      const turned = { ...empty, turn: empty.turn.clone(), chest: empty.chest.clone() };
      turned.chest.y += lerp(0.32, -0.34, pull);
      turned.chest.x += 0.08 * (1 - pull);
      return {
        ...turned,
        handR: { p: grip.clone().add(V(-0.085, 0.035, 0.0)), grip: home.along.clone(), pole: V(-0.7, lerp(0.3, -0.2, pull), -0.5) },
        blade: { grip, along: home.along.clone(), edge: home.edge.clone() },
      };
    };
    const t = clamp(m.handFrame / m.handFrames, 0, 1);
    const k = m.hand === 'draw' ? t : 1 - t;
    // k runs from empty hands to a ready blade in both directions.
    const [a, b] = m.hand === 'draw' ? [0.3, 0.6] : [0.24, 0.56];
    let key: Key;
    if (k < a) key = { ...mixKey(empty, onHilt(0), ease(k / a)), blade: null };
    else if (k < b) key = onHilt(ease((k - a) / (b - a)));
    else key = mixKey(onHilt(1), base, ease((k - b) / (1 - b)));
    return [m.hand, 5, key];
  }

  private gaze(k: Key, m: Mover, at: THREE.Vector3 | null, dt: number): void {
    let yaw = 0;
    let pitch = 0;
    if (at) {
      const dx = at.x - m.x;
      const dz = at.z - m.z;
      const d = Math.hypot(dx, dz);
      const a = wrap(Math.atan2(dx, dz) - m.heading);
      if (Math.abs(a) < 1.9 && d > 0.3) {
        yaw = clamp(a, -1.0, 1.0);
        pitch = clamp(-Math.atan2(at.y - (m.y + 1.6 * this.manner.scale), d), -0.5, 0.5);
      }
    }
    this.look.x = damp(this.look.x, yaw, 5, dt);
    this.look.y = damp(this.look.y, pitch, 5, dt);
    const { x, y } = this.look;
    if (Math.abs(x) + Math.abs(y) < 1e-3) return;
    // The head takes most of it and undoes what the trunk already turned.
    k.head.y += x - (at ? (k.turn.y + k.spine.y + k.chest.y + k.head.y) * Math.min(1, Math.abs(x) * 2) * 0.6 : 0);
    k.head.y = clamp(k.head.y, -1.15, 1.15);
    k.head.x += y;
  }

  /** Whole-body moves. `feet` above zero means the move places the feet, at that blend per step. */
  private action(m: Mover, base: Key, o: Life): { key: Key; feet: number } {
    const t = m.frames ? clamp(m.frame / m.frames, 0, 1) : 0;
    const home = (k: Key): Key => ({ ...k, footL: { ...k.footL, p: k.footL.p.clone() }, footR: { ...k.footR, p: k.footR.p.clone() } });
    if (m.mode === 'dodge') {
      const s = Math.sin(m.heading);
      const c = Math.cos(m.heading);
      const x = m.dirX * c - m.dirZ * s;
      const z = m.dirX * s + m.dirZ * c;
      const sink = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 0.13 + 0.03;
      const tip = 1 - smooth(0.25, 0.95, t);
      const k = home(carry(base, V(-x * 0.05 * tip, -sink, -z * 0.05 * tip), V(z * 0.26 * tip, 0, -x * 0.3 * tip)));
      if (t > 0.72) return { key: k, feet: 0 };
      // A low, fast skim: the near foot reaches out while the far foot pushes and follows.
      const lead = smooth(0.05, 0.6, t);
      const hop = Math.sin(Math.PI * smooth(0, 0.8, t));
      if (m.frame <= 1) this.leading = x * k.footL.p.x + z * k.footL.p.z >= x * k.footR.p.x + z * k.footR.p.z ? 0 : 1;
      const near = this.leading ? k.footR : k.footL;
      for (const f of [k.footL, k.footR]) {
        const go = f === near ? lerp(-0.05, 0.3, lead) : lerp(-0.42, 0.02, lead);
        f.p.x += x * go;
        f.p.z += z * go;
        f.p.y = 0.085 + hop * (f === near ? 0.1 : 0.05);
        f.pitch = f === near ? -0.1 : 0.35 * (1 - lead);
      }
      return { key: k, feet: 0.6 };
    }
    if (m.mode === 'roll') {
      const w = smooth(0, 0.18, t) * (1 - smooth(0.74, 1, t));
      const tuck = home(base);
      tuck.hips = V(0, 0.4, 0);
      tuck.turn = V(0.5, 0, 0);
      tuck.spine = V(0.55, 0, 0);
      tuck.chest = V(0.5, 0, 0);
      tuck.head = V(0.75, 0, 0);
      tuck.footL.p.set(0.12, 0.16, 0.26);
      tuck.footR.p.set(-0.12, 0.2, 0.2);
      tuck.footL.pitch = tuck.footR.pitch = 0.5;
      tuck.handL = { p: V(0.24, 0.36, 0.36), grip: V(-0.4, 0, 1), pole: V(1, 0.3, 0) };
      if (base.blade) {
        const along = V(-0.9, 0.05, -0.35).normalize();
        const grip = V(-0.34, 0.5, 0.2);
        tuck.blade = { grip, along, edge: V(0, -1, 0) };
        tuck.handR = { p: grip.clone().add(V(0.03, 0.05, -0.02)), grip: along, pole: V(-1, 0.3, 0) };
      } else tuck.handR = { p: V(-0.24, 0.36, 0.34), grip: V(0.4, 0, 1), pole: V(-1, 0.3, 0) };
      const k = mixKey(home(base), tuck, w);
      const key = { ...k, spin: Math.PI * 2 * smooth(0.02, 0.84, t) };
      if (t > 0.86) key.spin = 0;
      return { key, feet: t > 0.86 ? 0 : 0.65 };
    }
    if (m.mode === 'air') {
      const up = smooth(-3.5, 3, m.vy);
      const fast = smooth(1, 4, m.speed);
      const k = home(carry(base, V(0, -0.03, 0), V(0.1 * fast, 0, 0)));
      const left = o.phase < 0.25 || o.phase > 0.75;
      const [front, back] = left ? [k.footL, k.footR] : [k.footR, k.footL];
      front.p.set(front.p.x * 0.8, lerp(0.14, 0.44, up), lerp(0.24, 0.36, fast));
      back.p.set(back.p.x * 0.8, lerp(0.16, 0.36, up), lerp(-0.06, -0.38, fast));
      front.pitch = lerp(0.25, -0.1, up);
      back.pitch = lerp(0.4, 1.1, up * fast);
      if (!base.blade) {
        k.handR = { p: V(-0.52, lerp(1.32, 1.16, up), 0.18), grip: V(0.2, 0.2, 1), pole: V(-0.5, -0.4, -0.8) };
        k.handL = { p: V(0.5, lerp(1.36, 1.12, up), 0.05), grip: V(-0.2, 0.2, 1), pole: V(0.5, -0.4, -0.8) };
        k.handR.p.lerp(base.handR.p, 1 - smooth(0, 8, m.frame));
        k.handL.p.lerp(base.handL.p, 1 - smooth(0, 8, m.frame));
        k.handR.grip = mixDir(base.handR.grip, k.handR.grip, smooth(0, 8, m.frame));
        k.handL.grip = mixDir(base.handL.grip, k.handL.grip, smooth(0, 8, m.frame));
      }
      // The feet peel off the ground instead of being pulled off it.
      return { key: k, feet: lerp(0.07, 0.34, smooth(0, 7, m.frame)) };
    }
    if (m.mode === 'land') {
      const w = smooth(0, 0.12, t) * (1 - smooth(0.45, 1, t));
      const k = carry(base, V(0, -0.4 * w, -0.04 * w), V(0.35 * w, 0, 0));
      k.head = k.head.clone();
      k.head.x -= 0.25 * w;
      return { key: k, feet: 0 };
    }
    if (m.mode === 'climb' && m.climb) return this.climbing(m, home(base), t);
    if (m.mode === 'hang' && m.grip) return this.hanging(m, m.grip, home(base), o);
    return { key: base, feet: 0 };
  }

  /** Where each hand holds on, in metres along the hold, left first. They let go one after the other. */
  private readonly palms = [{ s: 0, lift: 0 }, { s: 0, lift: 0 }];

  private hanging(m: Mover, g: Grip, k: Key, o: Life): { key: Key; feet: number } {
    const { hold: h } = g;
    const s = Math.sin(m.heading);
    const c = Math.cos(m.heading);
    const toBody = (x: number, y: number, z: number): THREE.Vector3 => {
      const dx = (x - m.x) / this.manner.scale;
      const dz = (z - m.z) / this.manner.scale;
      return V(dx * c - dz * s, (y - m.y) / this.manner.scale, dx * s + dz * c);
    };
    const bar = h.wall === null;
    const moving = !!g.from;
    const t = moving ? g.t : 1;
    const breath = Math.sin(o.t * 1.7);
    for (const [i, side, name] of [[0, 1, 'handL'], [1, -1, 'handR']] as const) {
      const palm = this.palms[i]!;
      const want = g.s - side * 0.21;
      if (moving || Math.abs(want - palm.s) > 0.8) {
        palm.s = want;
        palm.lift = 0;
      } else {
        // A hand that is left behind goes to its next place, the other one holds.
        const other = this.palms[1 - i]!;
        if (palm.lift === 0 && other.lift === 0 && Math.abs(want - palm.s) > 0.13) palm.lift = 0.01;
        if (palm.lift > 0) {
          palm.lift = Math.min(1, palm.lift + 1 / 11);
          palm.s = lerp(palm.s, want + g.going * 0.12, palm.lift * 0.6);
          if (palm.lift >= 1) palm.lift = 0;
        }
      }
      const at = toBody(h.x + h.nz * palm.s, h.y + 0.03 + 0.09 * Math.sin(Math.PI * palm.lift), h.z - h.nx * palm.s);
      at.z += 0.015 - 0.07 * Math.sin(Math.PI * palm.lift);
      if (g.from) {
        // The hand nearer to where he is going leads.
        const first = g.leap ? true : (side < 0) === (g.path % 2 < 1);
        const go = g.leap ? smooth(0.2, 0.75, t) : first ? smooth(0, 0.5, t) : smooth(0.4, 0.92, t);
        const f = g.from;
        const was = toBody(f.x - side * 0.21 * f.nz, f.y + 0.03, f.z + side * 0.21 * f.nx);
        at.lerpVectors(was, at, go);
        at.z -= Math.sin(Math.PI * go) * (g.leap ? 0.2 : 0.12);
        at.y += Math.sin(Math.PI * go) * 0.06;
      }
      k[name] = { p: at, grip: V(-side, 0.08, bar ? 0.05 : 0.25), pole: V(side * 0.75, -0.8, -0.35) };
    }
    const sway = Math.sin(o.t * 2.1);
    const pull = moving ? Math.sin(Math.PI * t) : 0;
    const run = Math.sin(g.path * 7.5);
    k.blade = null;
    if (bar) {
      // Nothing under his feet: he swings.
      const swing = Math.sin(m.frame * 0.085) * (0.12 + 0.3 * Math.exp(-m.frame / 90));
      k.hips = V(0.01 * sway, 0.93 + 0.05 * pull, -0.12 - 0.34 * swing);
      k.turn = V(-0.75 * swing, 0, 0.03 * sway);
      k.spine = V(-0.1 - 0.12 * swing, 0, 0);
      k.chest = V(-0.12, 0, 0);
      k.head = V(0.05, 0, 0);
      for (const [side, f] of [[1, k.footL], [-1, k.footR]] as const) {
        f.p.set(side * 0.1, 0.13 + (side > 0 ? 0.08 : 0) + 0.12 * Math.abs(swing), -0.2 - 1.15 * swing - (side > 0 ? 0.1 : 0));
        f.pitch = 0.75 + 0.5 * swing;
        f.yaw = side * 0.08;
      }
      return { key: k, feet: 0.4 };
    }
    const wall = (MOVE.hang.out + h.wall!) / this.manner.scale - 0.13;
    k.hips = V(0.012 * sway + 0.03 * run * Math.abs(g.going), 0.86 + 0.006 * breath + 0.06 * pull, lerp(0.02, -0.02, pull));
    k.turn = V(-0.06, 0.05 * sway - 0.22 * g.going, 0.05 * run * Math.abs(g.going));
    k.spine = V(-0.04, -0.06 * g.going, 0);
    k.chest = V(-0.06 - 0.012 * breath, 0.05 * g.going, 0);
    k.head = V(-0.34 + 0.25 * Math.abs(g.going), -0.75 * g.going + 0.22 * Math.sin(o.t * 0.5), 0);
    for (const [side, f] of [[1, k.footL], [-1, k.footR]] as const) {
      const beat = Math.max(0, side * run) * (Math.abs(g.going) + pull);
      const high = side > 0 ? 0.5 : 0.3;
      // In a leap both legs push off and trail, then find the wall again.
      const trail = g.leap && moving ? Math.sin(Math.PI * smooth(0.05, 0.9, t)) : 0;
      f.p.set(side * (0.15 + 0.03 * beat), high + 0.1 * beat - 0.3 * trail, wall - 0.05 * beat - 0.34 * trail);
      f.pitch = -0.72 + 0.9 * trail;
      f.yaw = side * 0.22;
    }
    return { key: k, feet: 0.45 };
  }

  private climbing(m: Mover, k: Key, t: number): { key: Key; feet: number } {
    const e = m.climb!;
    const { scale } = this.manner;
    const s = Math.sin(m.heading);
    const c = Math.cos(m.heading);
    const low = e.rise <= MOVE.climb.vault;
    const toBody = (x: number, y: number, z: number): THREE.Vector3 => {
      const dx = (x - m.x) / scale;
      const dz = (z - m.z) / scale;
      return V(dx * c - dz * s, (y - m.y) / scale, dx * s + dz * c);
    };
    // Hands stay on the same two spots of the edge while the body rises past them.
    const hold = smooth(0, low ? 0.16 : 0.18, t) * (1 - smooth(low ? 0.62 : 0.8, low ? 0.9 : 0.98, t));
    for (const [side, h] of [[1, 'handL'], [-1, 'handR']] as const) {
      if (low && side < 0 && k.blade) continue;
      const at = toBody(e.x + -e.nx * 0.08 + e.nz * -0.23 * side, e.top + 0.07, e.z + -e.nz * 0.08 + e.nx * 0.23 * side);
      if (at.x * side < 0) at.x *= -1;
      const from = k[h];
      k[h] = { p: from.p.clone().lerp(at, hold), grip: mixDir(from.grip, V(-side, 0.1, 0.35), hold), pole: from.pole.clone().lerp(V(side * 0.6, -0.8, -0.4), hold) };
    }
    const heave = smooth(0.1, 0.4, t) * (1 - smooth(0.75, 1, t));
    const over = smooth(low ? 0.25 : 0.5, low ? 0.6 : 0.78, t) * (1 - smooth(low ? 0.7 : 0.84, 1, t));
    k.hips = V(0, lerp(k.hips.y, low ? 0.72 : 0.78, heave), lerp(k.hips.z, 0.02, heave));
    k.turn = k.turn.clone().multiplyScalar(1 - heave).add(V(0.5 * over, 0, 0));
    k.spine = k.spine.clone().multiplyScalar(1 - heave).add(V(0.35 * over - 0.05 * heave, 0, 0));
    k.head = k.head.clone().multiplyScalar(1 - heave).add(V(lerp(-0.45, -0.5, over) * heave, 0, 0));
    // Feet push against the wall, then step over the edge one after the other.
    const wall = (low ? 0.42 : 0.36) / scale - 0.13;
    for (const [side, f] of [[1, k.footL], [-1, k.footR]] as const) {
      const first = side < 0;
      const go = low ? smooth(first ? 0.2 : 0.4, first ? 0.62 : 0.86, t) : smooth(first ? 0.56 : 0.7, first ? 0.86 : 0.99, t);
      const push = Math.sin(t * 13 + (first ? 0 : Math.PI)) * 0.1;
      const onWall = V(side * 0.12, lerp(0.16, 0.26, heave) + push * heave, wall);
      const base = f.p.clone();
      const start = smooth(0, 0.2, t);
      f.p.copy(base.clone().lerp(onWall, start).lerp(base, go));
      f.p.y += Math.sin(Math.PI * go) * (low ? 0.3 : 0.26);
      f.p.z += Math.sin(Math.PI * go) * 0.1;
      f.pitch = lerp(-0.75 * start, 0, go);
      f.yaw *= go;
    }
    return { key: k, feet: 0.5 };
  }

  private reach(pose: Pose, m: Mover): void {
    const q = new THREE.Quaternion().setFromEuler(pose.hipsTurn);
    let drop = Math.max(0, this.sunk - 0.03);
    const most = this.sunk + 0.045;
    this.feet.feet.forEach((f, i) => {
      if (!f.planted) return;
      const root = V(REST.hip.x * (i ? -1 : 1), REST.hip.y - REST.hips.y, 0).applyQuaternion(q).add(pose.hips);
      const a = i ? pose.footR.p : pose.footL.p;
      const d2 = (root.x - a.x) ** 2 + (root.z - a.z) ** 2;
      const need = root.y - a.y - Math.sqrt(Math.max(0.02, LEG * LEG - d2));
      // Rather let go of a foothold than be yanked down by it.
      if (need > most && !this.fresh) this.feet.release(i as 0 | 1);
      else drop = Math.max(drop, need);
    });
    this.sunk = drop;
    // On uneven ground the hips also sink toward the lower foot.
    if (drop <= 0 || m.mode === 'climb' || m.mode === 'hang') return;
    drop = Math.min(drop, 0.5);
    this.lower(pose, drop);
  }

  private lower(pose: Pose, drop: number): void {
    pose.hips.y -= drop;
    for (const h of [pose.handL, pose.handR]) if (h) h.p.y -= drop;
    pose.weapon?.premultiply(new THREE.Matrix4().makeTranslation(0, -drop, 0));
  }
}
