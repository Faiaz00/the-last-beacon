import * as THREE from 'three';
import { VIEW, VIEWS, type ViewMode, type ViewSetting } from '../content/camera';
import { wrap } from '../actors/mover';
import { clamp, damp, lerp, smooth } from '../core/math';
import type { Solids } from '../world/solids';

export interface Subject {
  /** Smoothed position of the feet. */
  at: THREE.Vector3;
  heading: number;
  speed: number;
}

/** The play camera: behind him, sprung, never inside a wall. Angles are directions the camera looks in. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(61, 16 / 9, 0.12, 3000);
  mode: ViewMode = 'explore';
  yaw = 0;
  pitch: number = VIEWS.explore.pitch;
  /** With a stick the view helps itself behind him. With a mouse or keys only the hand turns it, or the man he watches. */
  follow = true;
  /** He hangs on a wall: the view comes round behind him by itself. */
  wall = false;
  /** He goes through a window: for a moment the view waits outside instead of ducking under the frame with him. */
  through = false;
  private waits = 0;
  /** So near that he would only be in the way. */
  close = false;
  private over = 0;
  /** Seconds since the player last steered. */
  private idle = 0;
  private readonly spot = new THREE.Vector3();
  private readonly now: ViewSetting & { swing: number; lean: number } = { ...VIEWS.explore, swing: 0, lean: 0.3 };
  /** Share of the full distance that is free of walls. */
  private open = 1;
  private rising = 0;
  private last = 0;
  private pair = 0;
  /** Metres it stands farther back to hold a second man. */
  private extra = 0;
  /** How fast the locked view turns now, in radians per second. */
  private whirl = 0;
  /** 1 while he aims: then the view starts from his shoulder, and only the hand moves it. */
  private aim = 0;
  /** 1 when he aims and there is no room behind him. */
  private tight = 0;
  private readonly foe = new THREE.Vector3();
  private readonly nudge = { x: 0, y: 0 };
  private readonly dir = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly want = new THREE.Vector3();

  /** A blow pushes the view, and a stiff spring brings it back. */
  private readonly jolt = new THREE.Vector3();
  private readonly joltV = new THREE.Vector3();
  private zoom = 0;
  private zoomV = 0;
  /** How strongly blows are felt, 0 to 1. */
  shake = 1;
  /** How many men press around him, 0 to 1. */
  crowd = 0;
  private many = 0;
  /** He fights: then the view finds its own way out of a corner. */
  fighting = false;
  /** How far round it has gone for that, in radians. */
  private round = 0;
  /** In a talk: which shoulder the view looks over, 1 or -1, and how far it has turned to the other face. */
  private side = 0;
  private face = 0;
  /** Share of the usual distance he wants to be seen from. */
  reach = 1;

  constructor(private readonly solids: Solids) {}

  /** Metres per second in the world, and degrees per second of narrowing. */
  kick(x: number, y: number, z: number, punch = 0): void {
    this.joltV.x += x * this.shake;
    this.joltV.y += y * this.shake;
    this.joltV.z += z * this.shake;
    this.zoomV -= punch * this.shake;
  }

  private rise = 0.42;
  /** The closed room he is in. The view does not leave it by a window. */
  room: { x: number; z: number; turn: number; half: number } | null = null;
  /** Where the men who hunt him are, seen from him. */
  threat: number | null = null;

  /** Share of the way from his head to there that is free. */
  private sees(x: number, y: number, z: number): number {
    const { head, room } = this;
    let k = this.solids.clear(head.x, head.y, head.z, x, y, z, VIEW.radius, false, VIEW.slim);
    if (room) {
      const [c, s] = [Math.cos(room.turn), Math.sin(room.turn)];
      const most = room.half - 0.36;
      const [ax, az, bx, bz] = [head.x - room.x, head.z - room.z, x - room.x, z - room.z];
      for (const [a, b] of [[ax * c - az * s, bx * c - bz * s], [ax * s + az * c, bx * s + bz * c]] as const) if (Math.abs(b) > most && Math.abs(b - a) > 1e-6) k = Math.min(k, clamp((Math.sign(b) * most - a) / (b - a), 0, 1));
    }
    return k;
  }

  /** What crosses the view for a moment in a fight opens up by itself, so the view waits before it comes in. Never from inside a wall. */
  private patient(dt: number, free: number): number {
    const { want } = this;
    if (!this.fighting || this.wall || this.room || free > this.open - 0.12) {
      this.crossed = 0;
      return free;
    }
    this.crossed += dt;
    const k = this.open;
    const { head } = this;
    const [x, y, z] = [lerp(head.x, want.x, k), lerp(head.y, want.y, k), lerp(head.z, want.z, k)];
    const inside = this.solids.clear(x, y, z, x + 0.01, y, z, 0.12) < 1;
    return this.crossed < 0.4 && !inside ? k : free;
  }
  private crossed = 0;

  /** A wall that will soon be in the way is felt a little to both sides, so in a fight the view comes in early and gently. */
  private nearing(free: number): number {
    if (!this.fighting || this.wall) return free;
    const { head, want } = this;
    let k = free;
    for (const by of [-0.4, -0.2, 0.2, 0.4]) {
      const [c, s] = [Math.cos(by), Math.sin(by)];
      const [x, z] = [want.x - head.x, want.z - head.z];
      const side = this.sees(head.x + x * c + z * s, want.y, head.z - x * s + z * c);
      // The farther to the side, the less it counts.
      k = Math.min(k, lerp(side, 1, Math.abs(by) * 1.1));
    }
    return k;
  }

  /** With a wall behind him in a fight the view goes round to the side that has room. */
  private corner(dt: number, tilt: number, free: number, locked: boolean): void {
    const { head, now, threat } = this;
    const far = (now.distance + VIEW.crowd.distance * this.many) * this.reach;
    let best = 0;
    if (this.fighting && !this.wall && (free * far < 2.6 || Math.abs(this.round) > 0.05)) {
      let most = -Infinity;
      const from = locked ? this.round : 0;
      for (let i = -5; i <= 5; i++) {
        const by = (i / 5) * (locked ? VIEW.wall.round * (this.room ? 0.6 : 1) : 1.6);
        const a = this.yaw - from + by;
        const k = this.sees(head.x - Math.sin(a) * Math.cos(tilt) * far, head.y + Math.sin(tilt) * far, head.z - Math.cos(a) * Math.cos(tilt) * far);
        // Room counts up to a good distance. Straight behind is best, and staying where it is comes next.
        const worth = Math.min(k * far, 3.4) - (locked ? 0.5 * Math.abs(by) + 0.4 * Math.abs(by - from) : 0.25 * Math.abs(by) + (threat === null ? 0 : 1.1 * Math.max(0, Math.abs(wrap(a - threat)) - 0.6)));
        if (worth > most) [most, best] = [worth, by];
      }
    }
    if (locked) this.round = damp(this.round, best, 2.4, dt);
    else {
      this.round = 0;
      // Without a man in his eye the view itself turns, slowly, and only while the hand on it rests.
      if (this.follow && this.mode !== 'aim' && this.idle > 0.25 && Math.abs(best) > 0.05) this.yaw = wrap(this.yaw + clamp(best * 2.4, -1.7, 1.7) * dt);
    }
  }

  private settle(dt: number): void {
    for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.joltV.addScaledVector(this.jolt, -420 * h).multiplyScalar(Math.exp(-17 * h));
      this.jolt.addScaledVector(this.joltV, h);
      this.zoomV = (this.zoomV - 300 * this.zoom * h) * Math.exp(-17 * h);
      this.zoom += this.zoomV * h;
    }
  }

  /** Jumps straight behind the subject. */
  reset(s: Subject): void {
    this.yaw = s.heading;
    this.pitch = VIEWS[this.mode].pitch;
    this.spot.copy(s.at);
    this.open = 1;
    this.pair = this.many = this.round = this.extra = this.aim = this.tight = this.side = this.face = this.over = this.whirl = this.nudge.x = this.nudge.y = 0;
    Object.assign(this.now, { swing: 0, lean: 0.3 }, VIEWS[this.mode]);
  }

  turn(dx: number, dy: number): void {
    if (Math.abs(dx) + Math.abs(dy) < 1e-5) return;
    this.idle = 0;
    if (this.pair > 0.5) {
      // While locked on, steering leans the view and then lets go.
      this.nudge.x = clamp(this.nudge.x - dx, -0.9, 0.9);
      this.nudge.y = clamp(this.nudge.y + dy, -0.35, 0.6);
      return;
    }
    this.yaw = wrap(this.yaw - dx);
    this.pitch = clamp(this.pitch + dy, VIEW.minPitch, VIEW.maxPitch);
  }

  /** The shoulder with more room behind it. */
  private better(aim: number, want: ViewSetting): number {
    const { x, y, z } = this.spot;
    const room = (by: number): number => this.solids.clear(x, y + want.up, z, x - Math.sin(aim + by) * want.distance, y + want.up, z - Math.cos(aim + by) * want.distance, VIEW.radius);
    const swing = want.swing ?? 0;
    const [l, r] = [room(-swing), room(swing)];
    if (Math.abs(l - r) > 0.12) return l > r ? -1 : 1;
    // Room on both sides: the one that is nearer to where the view is.
    return Math.abs(wrap(aim - swing - this.yaw)) < Math.abs(wrap(aim + swing - this.yaw)) ? -1 : 1;
  }

  update(dt: number, s: Subject, target: THREE.Vector3 | null): void {
    const { now, camera } = this;
    const want = VIEWS[this.mode];
    const speed = this.mode === 'stealth' || this.mode === 'aim' ? 7 : 4.5;
    now.distance = damp(now.distance, want.distance, speed, dt);
    now.fov = damp(now.fov, want.fov, speed, dt);
    now.up = damp(now.up, want.up, speed, dt);
    now.side = damp(now.side, want.side, speed, dt);
    now.swing = damp(now.swing, want.swing ?? 0, speed, dt);
    now.lean = damp(now.lean, want.lean ?? 0.3, speed, dt);

    // Out quickly enough to help, back slowly, so it does not breathe with every man who falls.
    const packed = this.mode === 'explore' || this.mode === 'run' || this.mode === 'duel' || this.mode === 'group' ? this.crowd : 0;
    this.many = damp(this.many, packed, packed > this.many ? 2.6 : this.mode === 'aim' ? 9 : 1, dt);
    const tilt = Math.max(this.pitch, Math.min(VIEW.maxPitch, this.pitch + VIEW.crowd.tilt * this.many));

    // Sideways the view keeps up closely. Up and down it is softer, so jumps and stairs do not shake it.
    this.spot.x = damp(this.spot.x, s.at.x, 13, dt);
    this.spot.z = damp(this.spot.z, s.at.z, 13, dt);
    this.spot.y = damp(this.spot.y, s.at.y, 8, dt);

    this.pair = damp(this.pair, target ? 1 : 0, 5, dt);
    this.idle += dt;
    let apart = 0;
    if (!target) this.whirl = this.nudge.x = this.nudge.y = 0;
    // The moment a talk is over, however it ended, nobody else holds the view.
    if (!target || this.mode !== 'talk') this.side = 0;
    const aiming = this.mode === 'aim';
    this.aim = damp(this.aim, aiming ? 1 : 0, 9, dt);
    if (target) {
      if (this.pair < 0.05) this.foe.copy(target);
      this.foe.lerp(target, 1 - Math.exp(-10 * dt));
      const dx = this.foe.x - this.spot.x;
      const dz = this.foe.z - this.spot.z;
      const gap = Math.hypot(dx, dz);
      this.nudge.x *= Math.exp(-1.6 * dt);
      this.nudge.y *= Math.exp(-1.6 * dt);
      if (this.mode === 'talk' && !this.side) this.side = this.better(Math.atan2(dx, dz), want);
      const aim = Math.atan2(dx, dz) + now.swing * (this.side || 1) + this.nudge.x + this.round;
      // Whoever leaps past him is followed with the head, not thrown round after.
      const most = this.mode === 'talk' ? VIEW.talk : VIEW.whirl;
      this.whirl = damp(this.whirl, clamp(wrap(aim - this.yaw) * (this.mode === 'talk' ? 4 : 6.5), -most, most), this.mode === 'talk' ? 8 : 14, dt);
      this.yaw = wrap(this.yaw + this.whirl * dt);
      this.pitch = damp(this.pitch, want.pitch + this.nudge.y, 5, dt);
      apart = clamp((gap - 2.6) * 0.32, 0, 2.6);
    } else if (aiming) {
      // Nothing helps and nothing pulls.
    } else if (this.wall && this.idle > 0.5 && (this.follow || this.open < 0.35)) {
      const off = wrap(s.heading - this.yaw);
      this.yaw = wrap(this.yaw + off * (1 - Math.exp(-2.2 * dt)));
    } else if (this.follow && this.idle > VIEW.driftAfter && s.speed > 0.8 && !(this.fighting && this.open < 0.7)) {
      const off = wrap(s.heading - this.yaw);
      // Running toward the camera is a choice, so it is left alone.
      const pull = smooth(0.06, 0.6, Math.abs(off)) * (1 - smooth(1.9, 2.6, Math.abs(off)));
      const ease = smooth(VIEW.driftAfter, VIEW.driftAfter + 0.8, this.idle);
      this.yaw = wrap(this.yaw + Math.sign(off) * pull * ease * VIEW.drift * Math.min(1, s.speed / 3) * dt);
      this.pitch = damp(this.pitch, want.pitch, 0.7 * ease, dt);
    }

    this.extra = damp(this.extra, apart, 5, dt);
    const { dir, right, look, head } = this;
    dir.set(Math.sin(this.yaw) * Math.cos(tilt), -Math.sin(tilt), Math.cos(this.yaw) * Math.cos(tilt));
    right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    head.copy(this.spot).setY(this.spot.y + now.up + VIEW.crowd.up * this.many);
    // Aiming with a wall at his back, the lens comes in to his shoulder, so that bow and hands stay in the picture.
    this.tight = damp(this.tight, aiming ? 1 - smooth(0.2, 0.55, this.open) : 0, 9, dt);
    look.copy(head).addScaledVector(right, lerp(now.side, VIEW.tight.side, this.tight));
    look.y += VIEW.tight.up * this.tight;
    // With a wall at his back the lens comes up beside his ear, never into his neck.
    if (this.aim > 0.01) head.lerp(look, this.aim * Math.max(0, this.solids.clear(head.x, head.y, head.z, look.x, look.y, look.z, VIEW.radius) - 0.02));
    if (this.pair > 0.01) {
      // Leans toward the middle of the pair so both stay in the frame.
      const k = this.pair * now.lean;
      const gap = Math.min(1, 3.4 / Math.max(0.1, Math.hypot(this.foe.x - this.spot.x, this.foe.z - this.spot.z)));
      look.x += (this.foe.x - this.spot.x) * k * gap;
      look.z += (this.foe.z - this.spot.z) * k * gap;
      look.y += clamp(this.foe.y - this.spot.y, -2, 2) * k;
    }
    this.want.copy(look).addScaledVector(dir, -(now.distance + this.extra + VIEW.crowd.distance * this.many) * this.reach);
    const free = this.patient(dt, this.sees(this.want.x, this.want.y, this.want.z));
    const near = this.nearing(free);
    this.corner(dt, tilt, free, !!target);
    if (free < 0.45 && !target && !this.fighting && !this.wall && !aiming && this.follow && this.idle > 0.35 && s.speed < 0.5) {
      // With his back to a wall the view slides round to where there is room. Never while he walks: that would turn him about.
      const room = (by: number): number => {
        const [sx, sz] = [Math.sin(this.yaw + by) * Math.cos(this.pitch), Math.cos(this.yaw + by) * Math.cos(this.pitch)];
        const d = now.distance * this.reach;
        return this.solids.clear(head.x, head.y, head.z, head.x - sx * d, head.y - dir.y * d, head.z - sz * d, VIEW.radius, false, VIEW.slim);
      };
      const [l, r] = [room(0.7), room(-0.7)];
      if (Math.max(l, r) > free + 0.08) this.yaw = wrap(this.yaw + (l > r ? 1 : -1) * 1.5 * dt);
    }
    this.waits = this.through ? 0.3 : Math.max(0, this.waits - dt);
    // In at once, out slowly. On stairs inside the next floor comes between them soon, so there it hardly backs out at all.
    this.rising = damp(this.rising, (this.spot.y - this.last) / Math.max(dt, 1e-3), 6, dt);
    this.last = this.spot.y;
    const stairs = this.room && Math.abs(this.rising) > 0.5 && Math.abs(this.rising) < 4;
    if (free >= this.open || this.waits === 0) this.open = free < this.open ? damp(this.open, free, 32, dt) : near < this.open ? damp(this.open, near, 5, dt) : damp(this.open, near, stairs ? 0.7 : 3.2, dt);
    const k = this.waits > 0 ? this.open : Math.min(this.open, lerp(free, 1, 0.04));
    camera.position.lerpVectors(head, this.want, Math.max(0.06, k));
    // Hardly any room behind him: up over his head, looking down past him.
    const room = k * head.distanceTo(this.want);
    const lift = this.wall || this.side || aiming ? 0 : this.fighting ? 1 - smooth(1.1, 2.5, room) : 1 - smooth(0.7, 1.7, room);
    this.over = damp(this.over, lift, 9, dt);
    // He must stay in the picture, so it climbs until it looks down on him.
    let rise = 0.42;
    if (this.over > 0.01) {
      const { x, y, z } = camera.position;
      // Right at the wall there is no measuring from the view itself, so what is free above his head counts as well.
      const above = (px: number, pz: number): number => this.solids.clear(px, y, pz, px, y + VIEW.wall.over, pz, VIEW.radius);
      const open = Math.max(above(x, z), above(head.x, head.z));
      rise = Math.max(0.42, VIEW.wall.over * open);
      // Low eaves over him open up like everything else between the lens and him. Only a roof with sky above it, and never out of a room.
      if (open < 0.6 && !this.room) {
        const sky = VIEW.wall.eaves.find((up) => this.solids.clear(head.x, y + up, head.z, head.x, y + up + 4, head.z, VIEW.radius) === 1);
        if (sky) rise = sky;
      }
    }
    this.rise = damp(this.rise, rise, 8, dt);
    camera.position.y += this.over * this.rise;
    // Beside his shoulder the lens is not in his way.
    this.close = Math.hypot(room, this.over * this.rise) < 0.62 && this.aim < 0.6;
    this.settle(dt);
    camera.position.add(this.jolt);
    const floor = this.solids.ground.height(camera.position.x, camera.position.z) + 0.22;
    if (camera.position.y < floor) camera.position.y = floor;
    // Pulled in close it looks over his shoulder instead of into his back.
    this.want.copy(camera.position).add(dir).setY(this.want.y - this.over * (0.22 + (this.rise - 0.42) * 1.3));
    if (this.over > 0.01) {
      // From up there it looks at the ground a step in front of him, so that he stands in the lower half.
      const [sx, sz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      const down = Math.atan2(camera.position.y - this.spot.y - 0.9, Math.max(0.2, (this.spot.x - camera.position.x) * sx + (this.spot.z - camera.position.z) * sz + 1));
      const t = lerp(Math.asin(clamp((camera.position.y - this.want.y) / camera.position.distanceTo(this.want), -1, 1)), Math.min(1.15, down), this.over);
      this.want.set(camera.position.x + sx * Math.cos(t), camera.position.y - Math.sin(t), camera.position.z + sz * Math.cos(t));
    }
    // Two people talk: whatever pushed the view about, it looks the other one in the face.
    this.face = damp(this.face, this.side ? 1 : 0, 6, dt);
    if (this.face > 0.01) {
      this.want.sub(camera.position).normalize();
      const [fx, fy, fz] = [lerp(this.foe.x, this.spot.x, 0.16) - camera.position.x, this.foe.y + VIEW.face - camera.position.y, lerp(this.foe.z, this.spot.z, 0.16) - camera.position.z];
      const far = Math.max(0.1, Math.hypot(fx, fy, fz));
      this.want.set(lerp(this.want.x, fx / far, this.face), lerp(this.want.y, fy / far, this.face), lerp(this.want.z, fz / far, this.face)).add(camera.position);
    }
    camera.lookAt(this.want);
    camera.fov = now.fov + (1 - k) * 6 + this.zoom;
    camera.updateProjectionMatrix();
  }
}
