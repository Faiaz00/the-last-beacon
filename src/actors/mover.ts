import type { Action } from '../content/controls';
import { GUARDS, MOVE, STAMINA, type Guard } from '../content/movement';
import { clamp, smooth, TAU } from '../core/math';
import { spotAt, type Hold, type Ledge, type Solids, type Spot, type Way } from '../world/solids';

/** What a body is asked to do this step. Directions are in the world. */
export interface Command {
  x: number;
  z: number;
  run: boolean;
  block: boolean;
  /** Point to keep facing while locked on. */
  face: { x: number; z: number } | null;
  /** The same push as his hands see it when he hangs on a wall: right and up. */
  stick?: { x: number; y: number };
  take(a: Action): boolean;
  /** The heavy attack is being held to charge, or the light attack for a first cut. */
  held?(a: Action): boolean;
  /** Where his eyes are, and which way they look, for aiming. */
  sight?: { x: number; y: number; z: number; dx: number; dy: number; dz: number } | null;
}
export const REST_COMMAND: Command = { x: 0, z: 0, run: false, block: false, face: null, take: () => false };

export type Mode = 'ground' | 'air' | 'dodge' | 'roll' | 'climb' | 'land' | 'act' | 'hang';
export type HandAct = 'none' | 'draw' | 'sheathe' | 'guard';

export interface Climb extends Ledge {
  fromX: number;
  fromY: number;
  fromZ: number;
  rise: number;
}
/** Hanging by the hands, and on the way from one hold to the next. */
export interface Grip extends Spot {
  /** Where the hands were, and where the body was. Null once he has arrived. */
  from: { x: number; y: number; z: number; nx: number; nz: number; bx: number; by: number; bz: number } | null;
  t: number;
  frames: number;
  /** He lets go with everything for a moment. */
  leap: boolean;
  /** Metres moved along holds, for the hands and feet. */
  path: number;
  /** -1 to 1, along the hold. */
  going: number;
  /** Frames since he got there. Under a window he waits a moment and listens. */
  still: number;
  /** Space was pressed on the way here, with the stick this far up and to the side. */
  next?: [number, number];
}

/** Turns an angle into -pi to pi. */
export const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

/** How far he turns aside, a little more each time, when the water ahead is too deep. */
const ASIDE = [0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1, 1.2, -1.2, 1.4, -1.4];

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
  grip: Grip | null = null;
  /** Metres he fell, for the step in which he lands on something hard. */
  fell = 0;
  /** Comes down crouched, because he went in through a window. */
  private tuck = false;
  /** On his way in through a window. */
  get passing(): boolean {
    return this.tuck;
  }
  /** On his way into straw, which he does not steer away from. */
  private nested = false;
  /** What he let go of last, and how long his hands stay open. */
  private loose: Hold | null = null;
  private open = 0;
  facing = false;
  /** World direction of the current dodge or roll. */
  dirX = 0;
  dirZ = 1;
  /** Breath. Null for people who never tire. */
  stamina: number | null = null;
  winded = false;
  /** Knows how to use rods, sills and edges. */
  climbs = true;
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

  /** Share of the breath that running and jumping cost him. */
  ease = 1;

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
    if (this.running && this.speed > MOVE.walk + 0.4) this.spend(STAMINA.run * this.ease * dt);
    if (this.sinceEffort > STAMINA.after) this.stamina = Math.min(STAMINA.most, this.stamina + (this.speed > 0.4 ? STAMINA.moving : STAMINA.resting) * dt);
    if (this.winded && this.stamina >= STAMINA.ready) this.winded = false;
  }

  private enter(mode: Mode, frames: number): void {
    this.mode = mode;
    this.frame = 0;
    this.frames = frames;
    if (mode !== 'hang') this.grip = null;
    if (mode !== 'air') this.nested = false;
  }

  step(dt: number, c: Command): void {
    this.impact = this.fell = 0;
    this.frame++;
    if (this.open > 0) this.open--;
    this.sinceDodge++;
    this.facing = !!c.face;
    if (this.mode !== 'climb' && this.mode !== 'act' && this.mode !== 'hang') this.hands(c);
    this.breathe(dt);
    switch (this.mode) {
      case 'ground': this.walk(dt, c); break;
      case 'air': this.fly(dt, c); break;
      case 'dodge':
      case 'roll': this.dash(dt, c); break;
      case 'climb': this.scale(); break;
      case 'hang': this.hang(dt, c); break;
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

  /** Goes down on one knee for a moment, to reach something low. */
  bend(frames: number): void {
    if (this.mode !== 'ground') return;
    this.vx = this.vz = 0;
    this.enter('land', frames);
  }

  /** Puts it away, for company. */
  putAway(): void {
    if (!this.drawn || this.hand === 'sheathe') return;
    this.hand = 'sheathe';
    this.handFrame = 0;
    this.handFrames = MOVE.sheathe;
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

    if (c.take('interact') && (this.startClimb(MOVE.climb.reach) || this.grab())) return;
    // Running at something low, he goes over it without being asked.
    if (this.running && this.speed > MOVE.freerun.speed && this.clearRun() && this.startClimb(MOVE.freerun.reach, MOVE.climb.lowest, MOVE.climb.vault)) return;
    if (c.take('jump') && this.spend(STAMINA.jump * this.ease)) {
      if (push > 0.3 && this.grab()) return;
      this.vy = MOVE.jump;
      if (this.climbs && push > 0.3) [this.vx, this.vz] = this.toward(this.vx, this.vy, this.vz);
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
    // Under water he pushes himself up any bank.
    if (this.mode !== 'air' && !f.solid && this.waterLevel(this.x, this.z) - this.y < 0.12) {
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
    const most = Math.max(MOVE.wade, deep(x, z));
    if (deep(this.x, this.z) > most) {
      // Along the edge, as close to where he wanted as the water lets him.
      const [mx, mz] = [this.x - x, this.z - z];
      const found = ASIDE.some((a) => {
        const [c, k] = [Math.cos(a), Math.sin(a)];
        const pace = Math.max(0.3, Math.min(1, c * 1.5));
        this.x = x + (mx * c - mz * k) * pace;
        this.z = z + (mx * k + mz * c) * pace;
        this.solids.push(this, MOVE.radius, MOVE.height, MOVE.stepUp);
        // A post that pushes him straight back is no way along.
        return deep(this.x, this.z) <= most && Math.hypot(this.x - x, this.z - z) > 0.12 * Math.hypot(mx, mz);
      });
      if (!found) {
        this.x = x;
        this.z = z;
        this.vx = this.vz = 0;
      }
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
    if (this.vy <= 0 && this.sinceGround <= MOVE.coyoteFrames && c.take('jump') && this.spend(STAMINA.jump * this.ease)) this.vy = MOVE.jump;
    const push = Math.hypot(c.x, c.z);
    if (!this.nested) {
      this.vx += c.x * MOVE.airControl * dt;
      this.vz += c.z * MOVE.airControl * dt;
    }
    const top = this.airTop;
    if (this.speed > top) this.slow(dt, (this.speed - top) / dt);
    // Only onto what he moves toward: backing off a box while he aims must not lift him onto it again.
    if (push > 0.3 && c.x * Math.sin(this.heading) + c.z * Math.cos(this.heading) > 0 && this.startClimb(0.55, 0.15)) return;
    if (this.climbs && this.catch(c, push)) return;
    this.vy -= MOVE.gravity * dt;
    const fall = this.y + this.vy * dt;
    this.travel(dt);
    const f = this.solids.floor(this.x, this.z, Math.max(this.y, fall), 0.12);
    this.y = fall;
    if (this.vy <= 0 && fall <= f.y) {
      this.y = f.y;
      this.impact = -this.vy;
      this.vy = 0;
      const soft = (f.solid?.kind === 'box' && f.solid.soft) || this.waterLevel(this.x, this.z) - this.y > 0.6;
      const drop = soft ? 0 : this.topY - this.y;
      this.fell = drop;
      const tuck = this.tuck;
      this.tuck = false;
      if (drop > MOVE.hardFall) {
        if (this.speed > 2.5) this.startDash('roll', c, 0, true);
        else this.enter('land', MOVE.landFrames);
      } else {
        this.enter('ground', 0);
        this.crouched = tuck;
      }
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

  /** Something low in front, with ground behind it that is not far below. */
  private clearRun(): boolean {
    const [dx, dz] = [Math.sin(this.heading), Math.cos(this.heading)];
    const e = this.solids.ledge(this, dx, dz, MOVE.freerun.reach, MOVE.climb.lowest, MOVE.climb.vault);
    if (!e) return false;
    const beyond = (far: number): number => this.solids.floor(e.x - e.nx * far, e.z - e.nz * far, e.top, 0).y;
    // His own speed carries him on. A rail with a narrow eave behind it is still the edge of a tower.
    return beyond(2.6) > this.y - MOVE.hardFall && (!e.hop || beyond(1.1) > this.y - 1.2);
  }

  /** The hold right in front of him, if there is one he can reach from here. */
  get within(): Spot | null {
    const { low, high, far } = MOVE.hang;
    return this.mode === 'ground' ? this.solids.catch(this, Math.sin(this.heading), Math.cos(this.heading), far, low, high) : null;
  }
  private grab(): boolean {
    const to = this.within;
    if (to) this.seize(to, false);
    return !!to;
  }

  /** In the air his hands close on what they pass. */
  private catch(c: Command, push: number): boolean {
    const { below, air, airFar } = MOVE.hang;
    const v = this.speed;
    // He takes hold of what he moves or pushes toward, never of what is behind him.
    const [dx, dz] = push > 0.3 ? [c.x / push, c.z / push] : v > 1 ? [this.vx / v, this.vz / v] : [Math.sin(this.heading), Math.cos(this.heading)];
    if (this.vy > 3.4) return false;
    const to = this.solids.catch(this, dx, dz, airFar, below - air, below + air, this.open > 0 ? this.loose : null);
    if (to) this.seize(to, false);
    return !!to;
  }

  /** Both hands go to a hold, from wherever they are. */
  private seize(to: Spot, leap: boolean): void {
    const g = this.grip;
    const at = spotAt(to);
    const { hold: h } = to;
    // From the ground the hands start in front of the chest.
    const old = g ? spotAt(g) : { x: this.x + (at.x - this.x) * 0.5, y: Math.min(at.y, this.y + 1.5), z: this.z + (at.z - this.z) * 0.5 };
    const gap = Math.hypot(at.x - old.x, at.y - old.y, at.z - old.z);
    const { grabFrames, reachFrames, perMetre } = MOVE.hang;
    const grip: Grip = {
      ...to, t: 0, leap, path: (g?.path ?? 0) + (g ? gap : 0), going: 0, still: 0,
      frames: Math.round(g ? reachFrames + gap * perMetre : this.mode === 'air' ? 7 : grabFrames),
      from: { ...old, nx: g?.hold.nx ?? h.nx, nz: g?.hold.nz ?? h.nz, bx: this.x, by: this.y, bz: this.z },
    };
    this.vx = this.vy = this.vz = 0;
    this.crouched = this.running = this.drawn = false;
    this.hand = 'none';
    this.enter('hang', 0);
    this.grip = grip;
  }

  /** Opens his hands. */
  private drop(x = 0, up = 0, z = 0): void {
    [x, z] = this.toward(x, up, z);
    this.loose = this.grip?.hold ?? null;
    this.open = 26;
    this.vx = x;
    this.vz = z;
    this.vy = up;
    this.leave();
    this.airTop = Math.max(MOVE.run, Math.hypot(x, z));
  }

  /** High up, he jumps so that he comes down on straw, if there is some on that side. */
  private toward(x: number, up: number, z: number): [number, number] {
    const v = Math.hypot(x, z);
    this.nested = false;
    for (const s of this.solids.soft) {
      const down = this.y - s.y1;
      if (down < 1) continue;
      const [dx, dz] = [s.x - this.x, s.z - this.z];
      const d = Math.hypot(dx, dz);
      const t = (up + Math.sqrt(up * up + 2 * MOVE.gravity * down)) / MOVE.gravity;
      if (d / t > MOVE.softSpeed || (v > 0.5 && (dx * x + dz * z) / (d * v || 1) < 0.35)) continue;
      this.nested = true;
      return [dx / t, dz / t];
    }
    return [x, z];
  }

  private hang(dt: number, c: Command): void {
    const g = this.grip!;
    const { hold: h } = g;
    const M = MOVE.hang;
    const at = spotAt(g);
    const [bx, by, bz] = [at.x + h.nx * M.out, at.y - M.below, at.z + h.nz * M.out];
    const face = Math.atan2(-h.nx, -h.nz);
    const push = c.stick ?? { x: c.x * h.nz - c.z * h.nx, y: -(c.x * h.nx + c.z * h.nz) };
    const [up, side] = [Math.abs(push.y) >= Math.abs(push.x) ? push.y : 0, Math.abs(push.x) > Math.abs(push.y) ? push.x : 0];
    if (g.from) {
      g.t = Math.min(1, g.t + 1 / g.frames);
      const f = g.from;
      const k = smooth(0.1, 0.95, g.t);
      const rise = smooth(0.12, 0.85, g.t);
      const away = Math.sin(Math.PI * k) * (g.leap ? 0.22 : 0.06);
      this.x = f.bx + (bx - f.bx) * k + (f.nx + h.nx) * 0.5 * away;
      this.z = f.bz + (bz - f.bz) * k + (f.nz + h.nz) * 0.5 * away;
      this.y = f.by + (by - f.by) * rise + Math.sin(Math.PI * k) * (g.leap ? 0.16 : 0);
      this.heading = wrap(this.heading + wrap(face - this.heading) * 0.24);
      if (c.take('jump')) g.next = [up, side];
      // Away from the wall he jumps at once, whatever his hands were about to do.
      if (g.next && g.next[0] < -0.35) return this.spring(g, ...g.next);
      if (g.t >= 1) g.from = null;
      return;
    }
    this.heading = wrap(this.heading + wrap(face - this.heading) * 0.24);
    this.x = bx;
    this.y = by;
    this.z = bz;
    if (c.take('dodge') || c.take('crouch')) return this.drop();
    if (c.take('interact') && this.pullUp(g)) return;
    if (g.next || c.take('jump')) {
      const [a, b] = g.next ?? [up, side];
      g.next = undefined;
      return this.spring(g, a, b);
    }
    g.still++;
    const may = this.frame > 5 && g.still > (h.over === 'window' ? MOVE.hang.listen : 0);
    g.going += ((Math.abs(side) > 0.3 ? Math.sign(side) : 0) - g.going) * 0.25;
    if (up > 0.5 && may) {
      const next = this.solids.onward(g, 'up', M.reach);
      // Past a window he climbs on, unless he is told to go in. Onto a roof he goes at once.
      if (h.over === 'stand' && this.pullUp(g)) return;
      if (next) return this.seize(next, false);
      if (h.over === 'window') {
        // There may be a way on from one end of the sill. Then up means up, and only E means in.
        const room = Math.max(0, h.half - 0.2);
        const end = [room, -room].sort((a, b) => Math.abs(a - g.s) - Math.abs(b - g.s)).find((s) => this.solids.onward({ hold: h, s }, 'up', M.reach));
        if (end !== undefined) {
          const s = g.s + clamp(end - g.s, -M.shimmy * dt, M.shimmy * dt);
          g.path += Math.abs(s - g.s);
          g.going += (Math.sign(end - g.s) - g.going) * 0.25;
          g.s = s;
          return;
        }
      }
      if (this.pullUp(g)) return;
    } else if (up < -0.5 && may) {
      const next = this.solids.onward(g, 'down', M.reach);
      if (next) return this.seize(next, false);
      // Close above the ground he simply steps off.
      if (this.y - this.solids.floor(this.x, this.z, this.y, 0.1).y < 0.9) return this.drop();
    } else if (Math.abs(side) > 0.3) {
      const room = Math.max(0, h.half - 0.2);
      const s = clamp(g.s + side * M.shimmy * dt, -room, room);
      g.path += Math.abs(s - g.s);
      if (s === g.s) {
        const next = this.solids.onward(g, side > 0 ? 'right' : 'left', 0.95);
        if (next) return this.seize(next, false);
        g.going *= 0.5;
      }
      g.s = s;
    }
  }

  /** In through the window he hangs under, quicker than usual. */
  slip(): void {
    if (this.grip && this.pullUp(this.grip)) this.frames = Math.round(this.frames * 0.72);
  }
  /** Opens his hands to fall on somebody. */
  letGo(): void {
    const h = this.grip?.hold;
    if (h) this.drop(h.nx * 1.5, 0.5, h.nz * 1.5);
  }

  /** Over the edge he hangs on, or in through the window. */
  private pullUp(g: Grip): boolean {
    const { hold: h } = g;
    const at = spotAt(g);
    if (h.over) {
      const wall = h.wall ?? 0;
      this.climb = { x: at.x - h.nx * wall, z: at.z - h.nz * wall, top: h.y, nx: h.nx, nz: h.nz, ...(h.over === 'window' ? { hop: true } : {}), fromX: this.x, fromY: this.y, fromZ: this.z, rise: h.y - this.y };
      this.tuck = h.over === 'window';
      const { climbFrames, vault, perMetre } = MOVE.climb;
      this.enter('climb', Math.round(climbFrames - 6 + (this.climb.rise - vault) * perMetre));
      return true;
    }
    return this.startClimb(MOVE.hang.out + (h.wall ?? 0) + 0.45, 0.9, MOVE.climb.highest + 0.35);
  }

  /** Throws himself off the hold: up, sideways, or away from the wall. */
  private spring(g: Grip, up: number, side: number): void {
    const { hold: h } = g;
    const M = MOVE.hang;
    // Without a direction he goes on up. Away from the wall takes a pull back.
    const way: Way | null = up > 0.35 || (h.wall !== null && up > -0.35 && Math.abs(side) <= 0.35) ? 'up' : side > 0.35 ? 'right' : side < -0.35 ? 'left' : null;
    if (way) {
      const next = this.solids.onward(g, way, M.leap);
      if (next && this.spend(STAMINA.jump * this.ease)) return this.seize(next, true);
      if (way !== 'up') {
        // Nothing there to hold on to. He jumps all the same.
        const k = way === 'right' ? 1 : -1;
        return this.drop((h.nz * M.side.along) * k + h.nx * 0.7, M.side.up, (-h.nx * M.side.along) * k + h.nz * 0.7);
      }
    }
    if (h.wall === null) {
      const k = up < -0.35 ? 1 : -1;
      return this.drop(h.nx * k * M.swing.out, M.swing.up, h.nz * k * M.swing.out);
    }
    if (way === 'up' || (up > -0.35 && h.over)) return void this.pullUp(g);
    this.heading = Math.atan2(h.nx, h.nz);
    this.drop(h.nx * M.back.out, M.back.up, h.nz * M.back.out);
  }

  private startClimb(reach: number, lowest: number = MOVE.climb.lowest, highest: number = MOVE.climb.highest): boolean {
    const e = this.solids.ledge(this, Math.sin(this.heading), Math.cos(this.heading), reach, lowest, highest);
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
