import type { Action } from '../content/controls';
import { GUARDS, MOVE, STAMINA, type Guard } from '../content/movement';
import { clamp, smooth, TAU } from '../core/math';
import type { Ledge, Solids } from '../world/solids';

/** What a body is asked to do this step. Directions are in the world. */
export interface Command {
  x: number;
  z: number;
  run: boolean;
  block: boolean;
  /** Point to keep facing while locked on. */
  face: { x: number; z: number } | null;
  take(a: Action): boolean;
  /** The heavy attack is being held to charge, or the light attack for a first cut. */
  held?(a: Action): boolean;
}
export const REST_COMMAND: Command = { x: 0, z: 0, run: false, block: false, face: null, take: () => false };

export type Mode = 'ground' | 'air' | 'dodge' | 'roll' | 'climb' | 'land' | 'act';
export type HandAct = 'none' | 'draw' | 'sheathe' | 'guard';

export interface Climb extends Ledge {
  fromX: number;
  fromY: number;
  fromZ: number;
  rise: number;
}

/** Turns an angle into -pi to pi. */
export const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

/** Position, speed and state of one body. Knows nothing about drawing. */
export class Mover {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  heading = 0;
  mode: Mode = 'ground';
  /** Frames spent in this mode, and how many it lasts. */
  frame = 0;
  frames = 0;
  crouched = false;
  running = false;
  drawn = false;
  guard: Guard = 'middle';
  hand: HandAct = 'none';
  handFrame = 0;
  handFrames = 0;
  /** Set for one step when feet meet the ground, as metres per second. */
  impact = 0;
  depth = 0;
  onBeam = false;
  climb: Climb | null = null;
  facing = false;
  /** World direction of the current dodge or roll. */
  dirX = 0;
  dirZ = 1;
  /** Breath. Null for people who never tire. */
  stamina: number | null = null;
  winded = false;
  private sinceEffort = 9;
  /** While something else steers him, such as an attack: speed, and where to turn. */
  readonly drive = { x: 0, z: 0, face: null as number | null, turn: 0, ghost: false };
  /** Speed he brought into an attack. It carries him on for a moment. */
  private readonly coast = { x: 0, z: 0 };
  private airTop: number = MOVE.run;
  private topY = 0;
  private sinceGround = 0;
  private sinceDodge = 1e3;

  constructor(private readonly solids: Solids, private readonly waterLevel: (x: number, z: number) => number) {}

  place(x: number, z: number, heading: number, y?: number): void {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.y = this.solids.floor(x, z, y ?? 1e4, 0).y;
    this.vx = this.vy = this.vz = 0;
    this.enter('ground', 0);
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  /** Nothing can hit him now. */
  get safe(): boolean {
    const m = this.mode === 'dodge' ? MOVE.dodge : this.mode === 'roll' ? MOVE.roll : null;
    return !!m && this.frame >= m.safeFrom && this.frame <= m.safeTo;
  }

  /** How far his old speed will still carry him along a direction. */
  drift(angle: number): number {
    return (this.coast.x * Math.sin(angle) + this.coast.z * Math.cos(angle)) / MOVE.coast;
  }

  /** Hands the body over to `drive`. With `keep` it does not stop dead. */
  hold(keep = false): void {
    if (this.mode === 'act') return;
    this.coast.x = keep ? this.vx : 0;
    this.coast.z = keep ? this.vz : 0;
    this.crouched = false;
    this.running = false;
    this.enter('act', 0);
  }

  release(): void {
    this.drive.ghost = false;
    if (this.mode === 'act') this.enter('ground', 0);
  }

  /** Leaves the ground with this speed. */
  leap(up: number, x: number, z: number): void {
    this.vx = x;
    this.vz = z;
    this.vy = up;
    this.leave();
    this.airTop = Math.max(MOVE.run, Math.hypot(x, z));
  }

  /** Pays for an effort. False when he is out of breath. */
  spend(cost: number): boolean {
    if (this.stamina === null) return true;
    if (this.winded || (cost >= 6 && this.stamina < 6)) return false;
    this.stamina = Math.max(0, this.stamina - cost);
    this.sinceEffort = 0;
    if (this.stamina <= 0) this.winded = true;
    return true;
  }

  private breathe(dt: number): void {
    if (this.stamina === null) return;
    this.sinceEffort += dt;
    if (this.running && this.speed > MOVE.walk + 0.4) this.spend(STAMINA.run * dt);
    if (this.sinceEffort > STAMINA.after) this.stamina = Math.min(STAMINA.most, this.stamina + (this.speed > 0.4 ? STAMINA.moving : STAMINA.resting) * dt);
    if (this.winded && this.stamina >= STAMINA.ready) this.winded = false;
  }

  private enter(mode: Mode, frames: number): void {
    this.mode = mode;
    this.frame = 0;
    this.frames = frames;
  }

  step(dt: number, c: Command): void {
    this.impact = 0;
    this.frame++;
    this.sinceDodge++;
    this.facing = !!c.face;
    if (this.mode !== 'climb' && this.mode !== 'act') this.hands(c);
    this.breathe(dt);
    switch (this.mode) {
      case 'ground': this.walk(dt, c); break;
      case 'air': this.fly(dt, c); break;
      case 'dodge':
      case 'roll': this.dash(dt, c); break;
      case 'climb': this.scale(); break;
      case 'act':
        this.vx = this.drive.x + this.coast.x;
        this.vz = this.drive.z + this.coast.z;
        this.coast.x *= Math.exp(-MOVE.coast * dt);
        this.coast.z *= Math.exp(-MOVE.coast * dt);
        if (this.drive.face !== null) this.turnTo(this.drive.face, this.drive.turn, dt);
        this.travel(dt);
        this.settle();
        break;
      case 'land':
        this.slow(dt, 14);
        this.travel(dt);
        this.settle();
        if (this.mode === 'land' && this.frame >= this.frames) this.enter('ground', 0);
        break;
    }
    const level = this.waterLevel(this.x, this.z);
    this.depth = Math.max(0, level - this.y);
  }

  /** Pulls out a weapon in any gait: standing, walking, running or crouching. */
  pull(frames: number): void {
    this.drawn = true;
    this.hand = 'draw';
    this.handFrame = 0;
    this.handFrames = frames;
  }

  /** The guard he is on his way to, past the middle one. */
  private onTo = -1;

  private hands(c: Command): void {
    if (this.hand !== 'none' && ++this.handFrame >= this.handFrames) {
      if (this.hand === 'sheathe') this.drawn = false;
      this.hand = 'none';
    }
    // Drawing can cut a sheathe short only once the blade is home, so the two never fight over the hand.
    if (this.hand !== 'none' && this.hand !== 'guard') return;
    const act = (hand: HandAct, frames: number): void => {
      this.hand = hand;
      this.handFrame = 0;
      this.handFrames = frames;
    };
    if (!this.drawn) {
      const up = c.take('block');
      if (up || c.take('weapon1') || c.take('light')) {
        this.drawn = true;
        // Only a block makes him stand up.
        if (up) this.crouched = false;
        act('draw', MOVE.draw);
      }
      return;
    }
    if (c.take('weapon1')) return act('sheathe', MOVE.sheathe);
    const i = GUARDS.indexOf(this.guard);
    let want = this.hand === 'none' && this.onTo >= 0 ? this.onTo : i;
    if (this.hand === 'none') this.onTo = -1;
    if (c.take('guardTurn')) want = (i + 1) % GUARDS.length;
    if (c.take('guardHigh')) want = 0;
    if (c.take('guardMiddle')) want = 1;
    if (c.take('guardLow')) want = 2;
    if (Math.abs(want - i) === 2) {
      // From low to high the blade passes the middle, or the arms would have to snap.
      this.onTo = want;
      want = 1;
    }
    if (want !== i) {
      this.guard = GUARDS[want]!;
      act('guard', MOVE.guardSwitch);
    }
  }

  private slow(dt: number, rate: number): void {
    const v = this.speed;
    if (v < 1e-6) return;
    const k = Math.max(0, v - rate * dt) / v;
    this.vx *= k;
    this.vz *= k;
  }

  private turnTo(angle: number, rate: number, dt: number): void {
    this.heading = wrap(this.heading + wrap(angle - this.heading) * (1 - Math.exp(-rate * dt)));
  }

  private walk(dt: number, c: Command): void {
    const push = Math.min(1, Math.hypot(c.x, c.z));
    if (c.take('crouch')) this.crouched = !this.crouched;
    this.running = c.run && push > 0.4 && !this.onBeam && this.depth < 0.6 && !this.winded;
    if (this.running) this.crouched = false;

    if (c.take('interact') && this.startClimb(MOVE.climb.reach)) return;
    if (c.take('jump') && this.spend(STAMINA.jump)) {
      this.vy = MOVE.jump;
      this.leave();
      return this.fly(dt, c);
    }
    if (c.take('dodge')) {
      const roll = this.sinceDodge <= MOVE.dodge.chainFrames;
      if (this.spend(roll ? STAMINA.roll : STAMINA.dodge)) return this.startDash(roll ? 'roll' : 'dodge', c, push);
    }

    const top = this.top(c);
    const tx = (push > 0.05 ? c.x : 0) * top;
    const tz = (push > 0.05 ? c.z : 0) * top;
    const dx = tx - this.vx;
    const dz = tz - this.vz;
    const d = Math.hypot(dx, dz);
    const rate = (Math.hypot(tx, tz) >= this.speed - 0.05 ? MOVE.accelerate : MOVE.brake) * dt;
    const k = d > rate ? rate / d : 1;
    this.vx += dx * k;
    this.vz += dz * k;

    if (c.face && !this.running) this.turnTo(Math.atan2(c.face.x - this.x, c.face.z - this.z), MOVE.turn, dt);
    else if (push > 0.05) this.turnTo(Math.atan2(c.x, c.z), this.running ? MOVE.turnRunning : MOVE.turn, dt);
    this.travel(dt);
    this.settle();
  }

  /** The fastest he may go right now. */
  private top(c: Command): number {
    let top: number = this.running ? MOVE.run : this.crouched ? MOVE.crouch : c.block || (c.face && this.drawn) ? MOVE.guard : MOVE.walk;
    if (this.onBeam) top = Math.min(top, MOVE.beam);
    return top * (1 - 0.55 * smooth(0.25, 1, this.depth));
  }

  private leave(): void {
    this.topY = this.y;
    this.airTop = MOVE.run;
    this.sinceGround = 0;
    this.crouched = false;
    this.enter('air', 0);
  }

  /** Moves sideways, then out of walls, deep water and steep slopes. */
  private travel(dt: number): void {
    const { x, z } = this;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.solids.push(this, MOVE.radius, MOVE.height, MOVE.stepUp);
    const { ground } = this.solids;
    const f = this.solids.floor(this.x, this.z, this.y, MOVE.stepUp);
    if (this.mode !== 'air' && !f.solid) {
      const e = 0.35;
      const nx = ground.height(this.x - e, this.z) - ground.height(this.x + e, this.z);
      const nz = ground.height(this.x, this.z - e) - ground.height(this.x, this.z + e);
      const ny = 2 * e;
      const l = Math.hypot(nx, ny, nz);
      if (ny / l < MOVE.steep) {
        // Too steep: lose the uphill part and slip back.
        const h = Math.hypot(nx, nz);
        const ux = nx / h;
        const uz = nz / h;
        const up = (this.x - x) * ux + (this.z - z) * uz;
        const slip = 2.2 * dt * (1 - ny / l / MOVE.steep + 0.3);
        this.x += ux * (slip - Math.min(0, up));
        this.z += uz * (slip - Math.min(0, up));
      }
    }
    const deep = (px: number, pz: number): number => this.waterLevel(px, pz) - this.solids.floor(px, pz, this.y, MOVE.stepUp).y;
    const now = deep(this.x, this.z);
    if (now > MOVE.wade && now > deep(x, z)) {
      this.x = x;
      this.z = z;
      this.vx = this.vz = 0;
    }
    if (dt > 0) {
      // Speed is what really happened, so walking into a wall does not swing the legs.
      const rx = (this.x - x) / dt;
      const rz = (this.z - z) / dt;
      if (Math.hypot(rx, rz) < this.speed) {
        this.vx = rx;
        this.vz = rz;
      }
    }
  }

  private settle(): void {
    const f = this.solids.floor(this.x, this.z, this.y, MOVE.stepUp);
    if (f.y < this.y - MOVE.stepUp - 0.02) {
      this.vy = 0;
      this.leave();
      return;
    }
    this.y = f.y;
    const s = f.solid;
    this.onBeam = s?.kind === 'box' && !!s.beam;
    if (this.onBeam && s?.kind === 'box') {
      // Drawn gently to the middle of the beam.
      const ax = Math.cos(s.turn);
      const az = -Math.sin(s.turn);
      const off = (this.x - s.x) * ax + (this.z - s.z) * az;
      this.x -= ax * off * 0.12;
      this.z -= az * off * 0.12;
    }
  }

  private fly(dt: number, c: Command): void {
    this.sinceGround++;
    this.topY = Math.max(this.topY, this.y);
    if (this.vy <= 0 && this.sinceGround <= MOVE.coyoteFrames && c.take('jump') && this.spend(STAMINA.jump)) this.vy = MOVE.jump;
    const push = Math.hypot(c.x, c.z);
    this.vx += c.x * MOVE.airControl * dt;
    this.vz += c.z * MOVE.airControl * dt;
    const top = this.airTop;
    if (this.speed > top) this.slow(dt, (this.speed - top) / dt);
    if (push > 0.3 && this.startClimb(0.55, 0.15)) return;
    this.vy -= MOVE.gravity * dt;
    const fall = this.y + this.vy * dt;
    this.travel(dt);
    const f = this.solids.floor(this.x, this.z, Math.max(this.y, fall), 0.12);
    this.y = fall;
    if (this.vy <= 0 && fall <= f.y) {
      this.y = f.y;
      this.impact = -this.vy;
      this.vy = 0;
      const drop = this.topY - this.y;
      if (drop > MOVE.hardFall) {
        if (this.speed > 2.5) this.startDash('roll', c, 0, true);
        else this.enter('land', MOVE.landFrames);
      } else this.enter('ground', 0);
    }
  }

  private startDash(mode: 'dodge' | 'roll', c: Command, push: number, keep = false): void {
    if (keep) {
      const v = this.speed || 1;
      this.dirX = this.vx / v;
      this.dirZ = this.vz / v;
    } else if (push > 0.2) {
      const l = Math.hypot(c.x, c.z);
      this.dirX = c.x / l;
      this.dirZ = c.z / l;
    } else {
      this.dirX = -Math.sin(this.heading);
      this.dirZ = -Math.cos(this.heading);
    }
    this.crouched = false;
    this.enter(mode, mode === 'dodge' ? MOVE.dodge.frames : MOVE.roll.frames);
  }

  private dash(dt: number, c: Command): void {
    const m = this.mode === 'dodge' ? MOVE.dodge : MOVE.roll;
    const t = this.frame / m.frames;
    // Most of the distance comes early, then the weight settles.
    const shape = this.mode === 'dodge' ? 3 * (1 - t) ** 2 * 0.86 + 0.14 : 1.55 * (1 - t ** 2.2) * 0.94 + 0.06;
    const v = (m.distance / m.frames) * 60 * shape;
    this.vx = this.dirX * v;
    this.vz = this.dirZ * v;
    // Whoever keeps pushing comes out of it already moving.
    const push = Math.min(1, Math.hypot(c.x, c.z));
    const on = push > 0.3 ? smooth(0.55, 1, t) : 0;
    if (on > 0) {
      this.running = c.run && push > 0.4 && !this.winded;
      const top = this.top(c);
      this.vx += (c.x * top - this.vx) * on;
      this.vz += (c.z * top - this.vz) * on;
    }
    if (this.mode === 'roll') this.turnTo(Math.atan2(this.dirX, this.dirZ), 24, dt);
    else if (c.face) this.turnTo(Math.atan2(c.face.x - this.x, c.face.z - this.z), MOVE.turn, dt);
    this.travel(dt);
    this.settle();
    if (this.mode === 'air' || this.frame < m.frames) return;
    this.sinceDodge = this.mode === 'dodge' ? 0 : 1e3;
    if (!on) {
      this.vx *= 0.7;
      this.vz *= 0.7;
    }
    this.enter('ground', 0);
  }

  private startClimb(reach: number, lowest: number = MOVE.climb.lowest): boolean {
    const e = this.solids.ledge(this, Math.sin(this.heading), Math.cos(this.heading), reach, lowest, MOVE.climb.highest);
    if (!e) return false;
    const rise = e.top - this.y;
    this.climb = { ...e, fromX: this.x, fromY: this.y, fromZ: this.z, rise };
    this.vx = this.vy = this.vz = 0;
    this.crouched = false;
    this.running = false;
    const { vault, vaultFrames, climbFrames, perMetre } = MOVE.climb;
    this.enter('climb', Math.round(rise <= vault ? vaultFrames : climbFrames + (rise - vault) * perMetre));
    return true;
  }

  private scale(): void {
    const e = this.climb!;
    const t = clamp(this.frame / this.frames, 0, 1);
    const low = e.rise <= MOVE.climb.vault;
    this.heading = wrap(this.heading + wrap(Math.atan2(-e.nx, -e.nz) - this.heading) * 0.3);
    const wall = low ? 0.42 : 0.36;
    const align = smooth(0, low ? 0.25 : 0.2, t);
    const over = smooth(low ? 0.3 : 0.62, 1, t);
    const up = low ? smooth(0.08, 0.72, t) : 0.42 * smooth(0.05, 0.34, t) + 0.58 * smooth(0.4, 0.86, t);
    const px = e.x + e.nx * (wall + (-0.42 - wall) * over);
    const pz = e.z + e.nz * (wall + (-0.42 - wall) * over);
    this.x = e.fromX + (px - e.fromX) * align;
    this.z = e.fromZ + (pz - e.fromZ) * align;
    this.y = e.fromY + e.rise * up;
    if (this.frame >= this.frames) {
      this.y = e.top;
      this.climb = null;
      if (e.hop) {
        this.vx = -e.nx * 2;
        this.vz = -e.nz * 2;
        this.leave();
        return;
      }
      this.enter('ground', 0);
    }
  }
}
