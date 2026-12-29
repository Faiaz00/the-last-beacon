import * as THREE from 'three';
import { Bone, Extra } from '../actors/skeleton';
import { BOW, QUIVER, RAIN, SHOTS, SPENT, type Shot, type ShotName } from '../content/bow';
import { COMBAT, type Move, type Tell } from '../content/moves';
import { lerp } from '../core/math';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { judge, segmentGap } from './rules';

/** Something in the air, or what is left of it. */
export interface Missile {
  readonly id: number;
  readonly kind: ShotName;
  /** Whose it is by now. A parried arrow changes sides. */
  from: Fighter;
  tell: Tell;
  /** How far the bow was pulled, 0 to 1, and harm times this. */
  pull: number;
  harm: number;
  readonly at: THREE.Vector3;
  readonly was: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Which way it points, also when it no longer moves. */
  readonly way: THREE.Vector3;
  state: 'fly' | 'aside' | 'still' | 'gone';
  /** Seconds since it came into this state. */
  age: number;
  /** The body it sticks in, and where on it. */
  body: { who: Fighter; bone: number; at: THREE.Vector3; way: THREE.Vector3 } | null;
  readonly struck: Set<Fighter>;
  /** Where a thrown thing will come down. */
  land: THREE.Vector3 | null;
  /** Seconds the flight takes, for things that are thrown. */
  flight: number;
}
export interface Blaze { x: number; y: number; z: number; reach: number; left: number; seconds: number; harm: number; by: Fighter }

type P3 = { x: number; y: number; z: number };
let ids = 0;

/** Everything that flies: arrows with weight, pots of fire, and what becomes of them. */
export class Arrows {
  readonly all: Missile[] = [];
  readonly fires: Blaze[] = [];
  private pending: { in: number; act: () => void }[] = [];
  private readonly p = new THREE.Vector3();

  constructor(private readonly fight: Fight) {}

  loose(from: Fighter, kind: ShotName, at: P3, v: THREE.Vector3, o: { tell?: Tell; pull?: number; harm?: number; land?: THREE.Vector3; flight?: number } = {}): Missile {
    const m: Missile = {
      id: ++ids, kind, from, tell: o.tell ?? 'white', pull: o.pull ?? 1, harm: o.harm ?? 1, at: new THREE.Vector3(at.x, at.y, at.z), was: new THREE.Vector3(at.x, at.y, at.z), v: v.clone(), way: v.clone().normalize(),
      state: 'fly', age: 0, body: null, struck: new Set([from]), land: o.land ?? null, flight: o.flight ?? 0,
    };
    this.all.push(m);
    const spent = this.all.filter((x) => x.state === 'still');
    if (spent.length > SPENT.most) spent[0]!.state = 'gone';
    this.fight.events.emit('loose', { who: from, missile: m });
    return m;
  }

  /** The velocity with which something of this speed comes to a point, dropping on the way. */
  static toward(from: P3, to: P3, speed: number, drop: number, out = new THREE.Vector3()): THREE.Vector3 {
    let t = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / speed;
    for (let i = 0; i < 3; i++) {
      out.set(to.x - from.x, to.y - from.y + 0.5 * drop * t * t, to.z - from.z);
      t = out.length() / speed;
    }
    return out.normalize().multiplyScalar(speed);
  }

  /** The middle of a body, or its head. */
  static chest(o: Fighter, out = new THREE.Vector3()): THREE.Vector3 {
    const s = o.figure.skeleton.frames;
    return out.setFromMatrixPosition(s[Bone.chest]!);
  }

  /** The first part of him an arrow from here can get to: chest, neck, or what shows of his head. False when all of him is covered. */
  reach(from: THREE.Vector3, o: Fighter, out: THREE.Vector3): boolean {
    const s = o.figure.skeleton.frames;
    for (const bone of [Bone.chest, Bone.neck, Bone.head]) {
      out.setFromMatrixPosition(s[bone]!);
      if (bone === Bone.head) out.y += 0.08;
      if (this.fight.place.free(from, out) >= 1) return true;
    }
    Arrows.chest(o, out);
    return false;
  }

  /** An enemy lets go of what he aimed. */
  fire(by: Fighter, move: Move, to: Fighter): void {
    const { rng } = this.fight;
    const shot = SHOTS[move.shoot!];
    const s = by.figure.skeleton.frames;
    const from = new THREE.Vector3().setFromMatrixPosition(s[shot.lob ? Bone.handR : Extra.bow]!);
    const target = Arrows.chest(to);
    const { vx, vz } = to.mover;
    if (shot.lob) {
      const t = shot.lob;
      const [x, z] = [to.x + vx * t * 0.5 + rng.range(-0.3, 0.3), to.z + vz * t * 0.5 + rng.range(-0.3, 0.3)];
      const land = new THREE.Vector3(x, to.mover.y, z);
      const v = new THREE.Vector3((x - from.x) / t, (land.y - from.y) / t + 0.5 * shot.drop * t, (z - from.z) / t);
      this.loose(by, move.shoot!, from, v, { tell: move.tell, harm: by.power, land, flight: t });
      return;
    }
    const t = from.distanceTo(target) / shot.speed[1];
    // A plain arrow goes half way to where he will be. A careful one goes there.
    const lead = move.tell === 'red' ? 0.9 : 0.5;
    target.x += vx * t * lead;
    target.z += vz * t * lead;
    this.loose(by, move.shoot!, from, Arrows.toward(from, target, shot.speed[1], shot.drop), { tell: move.tell, harm: by.power });
  }

  /** Arrows that fall on a spot, one after another. */
  rain(by: Fighter, at: P3): void {
    const { rng } = this.fight;
    const shot = SHOTS.rain;
    for (let i = 0; i < RAIN.count; i++) {
      const a = i * 2.4;
      const r = RAIN.wide * Math.sqrt((i + 0.5) / RAIN.count);
      const [x, z] = [at.x + Math.sin(a) * r, at.z + Math.cos(a) * r];
      const slant = new THREE.Vector3(x - by.x, 0, z - by.z).setLength(1).multiplyScalar(-3.2);
      this.pending.push({ in: RAIN.after + Math.round((i / RAIN.count) * RAIN.over + rng.range(0, 5)), act: () => {
        const from = { x: x + slant.x, y: at.y + RAIN.high, z: z + slant.z };
        this.loose(by, 'rain', from, new THREE.Vector3(x - from.x, at.y - from.y, z - from.z).setLength(shot.speed[1]), { harm: by.power });
      } });
    }
  }

  /** The first thing on a line of sight: a body, a wall or the ground. */
  cast(from: Fighter, o: P3, d: P3, skip: number): { at: THREE.Vector3; who: Fighter | null } {
    const a = new THREE.Vector3(o.x + d.x * skip, o.y + d.y * skip, o.z + d.z * skip);
    const b = new THREE.Vector3(o.x + d.x * BOW.sight, o.y + d.y * BOW.sight, o.z + d.z * BOW.sight);
    b.lerpVectors(a, b, this.fight.place.free(a, b));
    let who: Fighter | null = null;
    let near = a.distanceTo(b);
    const p = new THREE.Vector3();
    for (const f of this.fight.foes(from)) {
      const g = this.gap(a, b, f, p);
      const l = a.distanceTo(p);
      if (g < this.room(f) + 0.06 && l < near) {
        near = l;
        who = f;
        b.copy(p);
      }
    }
    return { at: b, who };
  }

  /** The next thing of the other side that will reach him soon, once for each. */
  coming(to: Fighter, within: number): Missile | null {
    for (const m of this.all) {
      if (m.state !== 'fly' || m.from.team === to.team || m.struck.has(to)) continue;
      const [dx, dz] = [to.x - m.at.x, to.z - m.at.z];
      const v = Math.hypot(m.v.x, m.v.z) || 1;
      const ahead = (dx * m.v.x + dz * m.v.z) / v;
      if (ahead > 0 && ahead / v < within && Math.abs(dx * m.v.z - dz * m.v.x) / v < 0.8) return m;
    }
    return null;
  }

  private room(o: Fighter): number {
    return 0.19 * o.figure.manner.scale * (o.figure.manner.wide ?? 1) + 0.05;
  }
  /** How near a line comes to a body. */
  private gap(a: THREE.Vector3, b: THREE.Vector3, o: Fighter, out: THREE.Vector3): number {
    const s = o.figure.skeleton.frames;
    const at = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(s[i]!);
    const [head, hips] = [at(Bone.head), at(Bone.hips)];
    head.y += 0.08;
    const foot = at(Bone.footL).add(at(Bone.footR)).multiplyScalar(0.5);
    const g = segmentGap(a, b, head, hips, out);
    const p = new THREE.Vector3();
    const h = segmentGap(a, b, hips, foot, p);
    if (h < g) out.copy(p);
    return Math.min(g, h);
  }

  step(dt: number): void {
    const { fight } = this;
    for (const p of this.pending) if (--p.in <= 0) p.act();
    this.pending = this.pending.filter((p) => p.in > 0);
    for (const m of [...this.all]) {
      m.age += dt;
      if (m.state === 'fly') this.fly(m, dt);
      else if (m.state === 'aside') this.tumble(m, dt);
      else if (m.state === 'still') this.lie(m);
    }
    for (let i = this.all.length - 1; i >= 0; i--) if (this.all[i]!.state === 'gone') this.all.splice(i, 1);
    for (const f of this.fires) {
      const before = Math.ceil(f.left * 2);
      f.left -= dt;
      if (f.left > 0 && Math.ceil(f.left * 2) !== before) {
        for (const o of fight.fighters) if (o.team !== f.by.team && !o.dead && !o.away && !o.mover.safe && Math.abs(o.mover.y - f.y) < 1 && Math.hypot(o.x - f.x, o.z - f.z) < f.reach) fight.burn(o, f.by, f.harm * f.by.power);
      }
    }
    if (this.fires.some((f) => f.left <= 0)) this.fires.splice(0, this.fires.length, ...this.fires.filter((f) => f.left > 0));
  }

  private fly(m: Missile, dt: number): void {
    const { fight, p } = this;
    const shot = SHOTS[m.kind];
    m.was.copy(m.at);
    m.v.y -= shot.drop * dt;
    m.at.addScaledVector(m.v, dt);
    m.way.copy(m.v).normalize();
    const free = fight.place.free(m.was, m.at);
    const long = m.was.distanceTo(m.at);
    const end = p.lerpVectors(m.was, m.at, free).clone();
    // Whoever stands in the way, the nearest first.
    const hit = new THREE.Vector3();
    const those = fight.fighters.flatMap((o) => {
      if (o.team === m.from.team || o.dead || o.away || m.struck.has(o)) return [];
      const g = this.gap(m.was, end, o, hit);
      return g < this.room(o) + 0.75 ? [{ o, g, at: hit.clone(), d: hit.distanceTo(m.was) }] : [];
    }).sort((a, b) => a.d - b.d);
    for (const { o, g, at } of those) {
      const room = this.room(o);
      if (g > room && o.mover.mode !== 'dodge') continue;
      if (shot.burst) {
        if (g > room || o.mover.safe) continue;
        return this.burst(m, at);
      }
      const outcome = judge(m.tell, o.stance(m.from));
      if (outcome === 'none' || (g > room && outcome !== 'perfectDodge')) continue;
      m.struck.add(o);
      if (outcome === 'dodge') continue;
      this.meet(m, o, at, outcome, shot);
      if (m.state !== 'fly' || (!shot.through && outcome !== 'perfectDodge')) return;
    }
    if (free < 1) {
      m.at.copy(end);
      if (shot.burst) return this.burst(m, end);
      this.rest(m);
      fight.events.emit('stuck', { missile: m, body: null });
      // Whoever hears it hit the wall beside him looks up.
      if (m.from.team === 0) for (const o of fight.foes(m.from)) if (!o.aware && Math.abs(o.mover.y - m.at.y) < 3 && Math.hypot(o.x - m.at.x, o.z - m.at.z) < 4.5) o.notice = Math.min(0.95, o.notice + 0.45);
    } else if (m.age > 6 || long === 0) m.state = 'gone';
  }

  private meet(m: Missile, o: Fighter, at: THREE.Vector3, outcome: 'hit' | 'block' | 'parry' | 'perfect' | 'perfectDodge', shot: Shot): void {
    const head = at.y > new THREE.Vector3().setFromMatrixPosition(o.figure.skeleton.frames[Bone.neck]!).y + 0.02;
    const k = (r: readonly [number, number]): number => lerp(r[0], r[1], m.pull) * (head ? shot.head : 1);
    const move: Move = { windup: 0, active: 1, recovery: 0, step: 0, ideal: 0, tell: m.tell, push: shot.push, heavy: !!shot.heavy, health: k(shot.health) * m.harm, posture: k(shot.posture) };
    const { from } = m;
    this.fight.strike(from, o, outcome, move, { at, way: m.way.clone(), head, name: m.kind });
    // Whoever stands beside a man who drops with an arrow in him looks round.
    if (o.dead && from.team === 0) for (const f of this.fight.foes(from)) if (!f.aware && f.reach(o) < 6 && this.fight.place.open(f.mover, o.mover)) f.notice = Math.min(0.95, f.notice + 0.45);
    if (outcome === 'hit') {
      if (shot.through) return;
      if (shot.frail) return void (m.state = 'gone');
      const bone = head ? Bone.head : at.y > o.mover.y + 0.95 * o.figure.manner.scale ? Bone.chest : Bone.hips;
      const inv = o.figure.skeleton.frames[bone]!.clone().invert();
      // It goes a hand deep, never quite through.
      m.body = { who: o, bone, at: at.clone().addScaledVector(m.way, -0.04).applyMatrix4(inv), way: m.way.clone().transformDirection(inv) };
      this.rest(m);
      this.fight.events.emit('stuck', { missile: m, body: o });
      return;
    }
    if (outcome === 'perfect') {
      // Back to where it came from, faster.
      m.at.copy(at);
      m.struck.clear();
      m.struck.add(o);
      const to = Arrows.chest(from);
      m.from = o;
      m.tell = 'white';
      m.harm = o.team === 0 ? COMBAT.parry.returned * o.power : 1;
      m.pull = 1;
      m.age = 0;
      m.v.copy(Arrows.toward(at, to, 46, shot.drop));
      m.way.copy(m.v).normalize();
      return;
    }
    if (outcome === 'perfectDodge') return;
    const { rng } = this.fight;
    m.at.copy(at).addScaledVector(m.way, -0.15);
    m.v.set(m.way.z * rng.range(-3, 3) - m.way.x * 1.6, rng.range(2.2, 4), -m.way.x * rng.range(-3, 3) - m.way.z * 1.6);
    m.state = 'aside';
    m.age = 0;
  }

  /** Knocked out of its way, it turns over and over until it lies down. */
  private tumble(m: Missile, dt: number): void {
    m.was.copy(m.at);
    m.v.y -= 12 * dt;
    m.at.addScaledVector(m.v, dt);
    m.way.applyAxisAngle(this.p.set(-m.v.z, 0.4, m.v.x).normalize(), 15 * dt).normalize();
    const free = this.fight.place.free(m.was, m.at);
    if (free < 1) {
      m.at.lerpVectors(m.was, m.at, free);
      m.way.setY(m.way.y * 0.1).normalize();
      if (SHOTS[m.kind].frail) m.state = 'gone';
      else this.rest(m);
    } else if (m.age > 5) m.state = 'gone';
  }

  private rest(m: Missile): void {
    m.state = SHOTS[m.kind].frail ? 'gone' : 'still';
    m.was.copy(m.at);
    m.age = 0;
  }

  /** It sticks where it is, and he can have it back. */
  private lie(m: Missile): void {
    const { fight } = this;
    m.was.copy(m.at);
    if (m.body) {
      const { who, bone, at, way } = m.body;
      const f = who.figure.skeleton.frames[bone]!;
      m.at.copy(at).applyMatrix4(f);
      m.way.copy(way).transformDirection(f);
      if (who.away || (!who.dead && m.age > 40)) m.state = 'gone';
      if (!who.dead) return;
    }
    if (m.age > SPENT.seconds) m.state = 'gone';
    const me = fight.player;
    const { pack } = me;
    if (m.age < 0.35 || !pack?.found.has('bow') || me.dead || pack.arrows >= QUIVER.most) return;
    if (Math.hypot(me.x - m.at.x, me.z - m.at.z) > QUIVER.reach || m.at.y < me.mover.y - 0.7 || m.at.y > me.mover.y + 2.1) return;
    pack.arrows++;
    m.state = 'gone';
    fight.events.emit('gather', { at: m.at.clone(), n: 1 });
  }

  /** A pot breaks: a clap of fire, and then the ground burns. */
  private burst(m: Missile, at: THREE.Vector3): void {
    const { fight } = this;
    const shot = SHOTS[m.kind];
    const { reach, fire } = shot.burst!;
    m.state = 'gone';
    m.at.copy(at);
    const y = Math.max(fight.place.height(at.x, at.z), at.y - 0.15);
    fight.events.emit('burst', { at: at.clone(), reach });
    for (const o of fight.fighters) {
      if (o.team === m.from.team || o.dead || o.away) continue;
      const d = Math.hypot(o.x - at.x, o.z - at.z);
      if (d > reach || Math.abs(o.mover.y - at.y) > 1.7 || !fight.place.open({ x: at.x, y: at.y - 0.6, z: at.z }, o.mover)) continue;
      const outcome = judge('red', o.stance(m.from));
      if (outcome === 'none' || outcome === 'dodge') continue;
      const way = new THREE.Vector3(o.x - at.x, 0.2, o.z - at.z).normalize();
      const k = 1 - 0.45 * (d / reach);
      fight.strike(m.from, o, outcome, { windup: 0, active: 1, recovery: 0, step: 0, ideal: 0, tell: 'red', push: shot.push, heavy: true, health: shot.health[1] * k * m.harm, posture: shot.posture[1] }, { at: new THREE.Vector3(o.x, o.mover.y + 1.1, o.z), way, head: false, name: m.kind });
    }
    this.fires.push({ x: at.x, y, z: at.z, reach: fire.reach, left: fire.seconds, seconds: fire.seconds, harm: fire.harm, by: m.from });
  }

  clear(): void {
    this.all.length = this.fires.length = this.pending.length = 0;
  }
}
