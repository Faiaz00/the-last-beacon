import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import type { FootKey } from './poses';
import { wrap } from './mover';

/** Ankle height, and how far the ball and heel are from the ankle. */
export const ANKLE = 0.085;
export const BALL = 0.12;
export const HEEL = 0.07;

/** Seconds a foot takes to come down after a jump or a clip. */
const DROP = 0.13;
/** A foot that points this far away from him, in radians, does not wait for its turn. */
const ABOUT = 0.8;
/** The longest a foot may stay behind or ahead before the leg runs out, front to back. */
const STANCE_TRAVEL = 0.84;

export interface Walker {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  scale: number;
  wide?: number;
  homes: [FootKey, FootKey];
  /** 0 walking to 1 running. */
  rush: number;
  /** Shorter steps for guard and crouch. */
  small: number;
  floor(x: number, z: number): number;
  /** During an attack the feet step by themselves to where the body will end up. */
  step?: { x: number; z: number; quick: number };
}

export interface Step { x: number; y: number; z: number; force: number; yaw: number }

class Foot {
  /** Flat ankle position on the ground while planted. */
  readonly spot = new THREE.Vector3();
  readonly ankle = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  slope = 0;
  planted = true;
  /** Progress of the current step. */
  p = 0;
  /** Falling straight down after a jump or a clip. */
  drop = false;
  /** Toe-up angle left over from landing. */
  strike = 0;
  readonly from = new THREE.Vector3();
  fromYaw = 0;
  fromPitch = 0;
  constructor(readonly side: 0 | 1) {}
}

/**
 * Decides where feet stand. A planted foot is locked to one spot in the world until it lifts,
 * so feet cannot slide no matter how the body moves above them.
 */
export class Footwork {
  readonly feet: [Foot, Foot] = [new Foot(0), new Foot(1)];
  /** Left foot lands at 0, right foot at 0.5. */
  phase = 0;
  duty = 0.6;
  readonly steps: Step[] = [];
  private walking = false;
  private free = false;
  /** Eases from 0 to 1 as walking starts, so nothing switches on or off at once. */
  gait = 0;

  reset(w: Walker): void {
    for (const f of this.feet) {
      this.aim(f, w, 0, f.spot);
      f.yaw = w.heading + w.homes[f.side].yaw;
      f.slope = this.slopeAt(f, w);
      f.planted = true;
      f.strike = 0;
      this.settle(f, w, 0);
    }
    this.free = false;
    this.walking = false;
    this.gait = 0;
  }

  step(dt: number, w: Walker): void {
    this.steps.length = 0;
    const v = Math.hypot(w.vx, w.vz) / w.scale;
    const released = this.free;
    this.free = false;
    const was = this.walking;
    this.walking = !w.step && v > (was ? 0.18 : 0.3);
    this.gait += ((this.walking ? 1 : 0) - this.gait) * (1 - Math.exp(-(this.walking ? 16 : 11) * dt));
    const stride = (0.49 + 0.485 * v) * w.small;
    this.duty = Math.min(0.62, STANCE_TRAVEL / stride);
    const swing = clamp(((1 - this.duty) * stride) / Math.max(v, 0.3), 0.16, 0.42);
    const { duty, feet } = this;

    if (released && this.walking) {
      // Landing on the move: the leading foot comes down ahead of the body and the other swings through.
      const lead = (f: Foot): number => f.ankle.x * w.vx + f.ankle.z * w.vz;
      const first = lead(feet[0]) >= lead(feet[1]) ? 0 : 1;
      this.phase = (1 - Math.min(0.3, (0.1 * v) / stride) + first * 0.5) % 1;
      this.gait = 1;
      for (const f of feet) this.lift(f, f.side === first);
    } else if (released) {
      for (const f of feet) this.lift(f, true);
    } else if (this.walking && !was) {
      // The foot that is further behind goes first.
      const back = (f: Foot): number => (f.spot.x - w.x) * w.vx + (f.spot.z - w.z) * w.vz;
      const first = feet[0].planted !== feet[1].planted ? (feet[0].planted ? 1 : 0) : back(feet[0]) <= back(feet[1]) ? 0 : 1;
      this.phase = (duty + (first ? 0.5 : 0)) % 1;
      if (feet[first].planted) this.lift(feet[first]);
    } else if (this.walking) {
      const old = this.phase;
      this.phase = (this.phase + (v * dt) / stride) % 1;
      for (const f of feet) {
        const u0 = (old + f.side * 0.5) % 1;
        const u = (this.phase + f.side * 0.5) % 1;
        const lifts = (u0 < duty && u >= duty) || (u < u0 && u0 < duty);
        const far = Math.hypot(f.spot.x - w.x, f.spot.z - w.z) > 0.66 * w.scale;
        // He has turned about: a foot that still points the old way steps round, one after the other.
        const o = feet[f.side ? 0 : 1];
        const about = this.off(f, w) > ABOUT && (o.planted || o.p > 0.4);
        if (f.planted && (lifts || far || about)) this.lift(f);
      }
    } else {
      // Standing: step only when a foot is clearly out of place, one at a time.
      let worst: Foot | null = null;
      let most = 1;
      for (const f of feet) {
        if (!f.planted) worst = null;
        const at = this.aim(f, w, 0, new THREE.Vector3());
        const off = Math.hypot(at.x - f.spot.x, at.z - f.spot.z) / (0.1 * w.scale) + Math.abs(wrap(w.heading + w.homes[f.side].yaw - f.yaw)) / 0.4;
        if (off > most) {
          most = off;
          worst = f;
        }
      }
      if (worst && feet[0].planted && feet[1].planted) this.lift(worst);
    }

    for (const f of feet) {
      if (f.planted) {
        f.strike *= Math.exp(-16 * dt);
        const s = Math.sin(f.yaw);
        const c = Math.cos(f.yaw);
        const behind = ((w.x - f.spot.x) * s + (w.z - f.spot.z) * c) / w.scale;
        const roll = this.gait * smooth(0.06, 0.46, behind) * lerp(0.95, 1.15, w.rush);
        f.pitch = lerp(f.pitch, roll, 1 - Math.exp(-30 * dt));
        this.settle(f, w, f.pitch - f.strike);
        continue;
      }
      const u = (this.phase + f.side * 0.5) % 1;
      const late = this.walking && u < duty && u < 0.3;
      f.p = Math.min(1, f.p + (dt / (f.drop ? DROP : this.walking ? swing : w.step?.quick ?? 0.27)) * (late || (this.walking && Math.abs(wrap(w.heading + w.homes[f.side].yaw - f.fromYaw)) > ABOUT) ? 2 : 1));
      const left = ((1 - f.p) * (f.drop ? DROP : swing) + (duty * stride) / Math.max(v, 0.3) / 2) * this.gait;
      const to = f.drop && !this.walking ? new THREE.Vector3(f.from.x, w.floor(f.from.x, f.from.z) + ANKLE * w.scale, f.from.z) : this.aim(f, w, left, new THREE.Vector3());
      const e = f.p * f.p * (3 - 2 * f.p);
      const yaw = w.heading + w.homes[f.side].yaw;
      f.yaw = f.fromYaw + wrap(yaw - f.fromYaw) * e;
      const g = f.drop ? 0 : this.gait;
      const strike = 0.26 * g * (1 - 0.7 * w.rush) * w.small;
      const kick = g * lerp(0.1, 1.05, w.rush) * Math.sin(Math.PI * Math.min(1, f.p * 1.25)) ** 2;
      f.pitch = lerp(f.fromPitch, -strike, e) + kick;
      const height = f.drop ? 0 : lerp(0.05, lerp(0.075, 0.27, w.rush) * lerp(0.7, 1, w.small), g);
      f.ankle.lerpVectors(f.from, to, e);
      f.ankle.y += height * w.scale * Math.sin(Math.PI * f.p ** lerp(0.9, 0.75, w.rush));
      // Clear steps and stones on the way.
      f.ankle.y = Math.max(f.ankle.y, lerp(f.from.y, w.floor(f.ankle.x, f.ankle.z) + ANKLE * w.scale, smooth(0, 0.35, f.p)));
      if (f.p >= 1) {
        f.spot.copy(to);
        f.planted = true;
        f.strike = strike;
        f.pitch = 0;
        f.slope = this.slopeAt(f, w);
        f.drop = false;
        this.settle(f, w, -strike);
        this.steps.push({ x: to.x, y: to.y - ANKLE * w.scale, z: to.z, force: 0.4 + v * 0.16, yaw: f.yaw });
      }
    }
  }

  /** An action such as a jump places the feet itself. Positions are ankles in the world. */
  hold(side: 0 | 1, at: THREE.Vector3, yaw: number, pitch: number, blend: number, moved: THREE.Vector3): void {
    const f = this.feet[side];
    if (!this.free && !side) this.feet.forEach((o) => (o.pitch = this.sole(o)));
    this.free = true;
    f.planted = false;
    f.strike = 0;
    // Travels with the body, so a fast jump does not leave the feet behind.
    f.ankle.add(moved).lerp(at, blend);
    f.yaw += wrap(yaw - f.yaw) * blend;
    f.pitch = lerp(f.pitch, pitch, blend);
    f.slope = 0;
  }

  /** Gives up a foothold the leg can no longer reach. */
  release(side: 0 | 1): void {
    this.lift(this.feet[side]);
  }

  /** How far a foot points away from where he faces. */
  private off(f: Foot, w: Walker): number {
    return Math.abs(wrap(w.heading + w.homes[f.side].yaw - f.yaw));
  }

  private lift(f: Foot, drop = false): void {
    f.planted = false;
    f.drop = drop;
    f.p = 0;
    f.from.copy(f.ankle);
    f.fromYaw = f.yaw;
    f.fromPitch = f.pitch - f.strike;
    f.strike = 0;
  }

  /** Where this foot should land if the body keeps moving for `ahead` seconds. */
  private aim(f: Foot, w: Walker, ahead: number, out: THREE.Vector3): THREE.Vector3 {
    const h = w.homes[f.side].p;
    const s = Math.sin(w.heading);
    const c = Math.cos(w.heading);
    const k = (1 - w.rush * 0.2) * (w.wide ?? 1);
    // While travelling the feet pass under the hips instead of keeping the guard's front and back.
    const z = h.z * (1 - 0.65 * this.gait);
    let dx = w.vx * ahead;
    let dz = w.vz * ahead;
    const l = Math.hypot(dx, dz);
    const most = 0.95 * w.scale + (1 - f.p) * 1.2;
    if (l > most) {
      dx *= most / l;
      dz *= most / l;
    }
    if (w.step) {
      dx += w.step.x;
      dz += w.step.z;
    }
    out.x = w.x + (h.x * k * c + z * s) * w.scale + dx;
    out.z = w.z + (-h.x * k * s + z * c) * w.scale + dz;
    out.y = w.floor(out.x, out.z) + ANKLE * w.scale;
    return out;
  }

  private slopeAt(f: Foot, w: Walker): number {
    const s = Math.sin(f.yaw) * 0.11 * w.scale;
    const c = Math.cos(f.yaw) * 0.11 * w.scale;
    const rise = w.floor(f.spot.x - s, f.spot.z - c) - w.floor(f.spot.x + s, f.spot.z + c);
    // A sudden drop is an edge, not a slope.
    return Math.abs(rise) > 0.2 ? 0 : Math.atan2(rise, 0.22 * w.scale);
  }

  /** Rolls a planted foot over its ball or its heel, which stay exactly where they are. */
  private settle(f: Foot, w: Walker, roll: number): void {
    const pivot = roll >= 0 ? BALL : -HEEL;
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const up = ANKLE * c + pivot * s;
    const along = pivot + ANKLE * s - pivot * c;
    f.ankle.set(f.spot.x + Math.sin(f.yaw) * along * w.scale, f.spot.y + (up - ANKLE) * w.scale, f.spot.z + Math.cos(f.yaw) * along * w.scale);
  }

  /** Final angle of the sole. */
  sole(f: Foot): number {
    return f.planted ? f.pitch - f.strike + f.slope : f.pitch;
  }
}
