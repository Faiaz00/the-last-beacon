import * as THREE from 'three';
import type { Figure } from '../actors/actor';
import { wrap } from '../actors/mover';
import { Bone } from '../actors/skeleton';
import { SMOKE, type ItemName } from '../content/items';
import { ARMS, WEAPONS, type Arms } from '../content/weapons';
import { GUARD } from '../content/gear';
import { DIFFICULTY, KINDS, TRIALS, type KindName, type Trial } from '../content/fighters';
import { SHOTS } from '../content/bow';
import { COMBAT, MOVES, type Move, type Tell } from '../content/moves';
import { Events } from '../core/events';
import { Rng } from '../core/rng';
import { Arrows, type Missile } from './arrows';
import { Fighter } from './fighter';
import { judge, pauseFor, segmentGap, suits, toll, type Outcome } from './rules';

export interface Blow {
  from: Fighter;
  to: Fighter;
  outcome: Exclude<Outcome, 'none' | 'dodge'>;
  heavy: boolean;
  move: string;
  tell: Tell;
  /** Where steel met, and which way it was going. */
  at: THREE.Vector3;
  way: THREE.Vector3;
  suited: boolean;
  /** Struck before he knew, or while he could not defend himself. */
  unseen: boolean;
  crit: boolean;
  health: number;
  /** Share of it that his armour kept. */
  dulled?: number;
  /** Came through the air, and whether it struck a head. */
  far?: boolean;
  head?: boolean;
}
/** What a fight needs to know about the place it is in. */
export interface Ground {
  height(x: number, z: number): number;
  /** Nothing solid between the eyes of one and the chest of the other. Points are where their feet are. */
  open(a: Point, b: Point): boolean;
  /** Share of a straight line that nothing solid stands in, 0 to 1. */
  free(a: Point, b: Point): number;
  /** Standing in tall grass, 0 to 1. */
  hides(x: number, z: number): number;
  /** The next point on the way to somebody, through doors and over stairs. */
  way(a: Point, b: Point): { x: number; z: number } | 'straight' | 'no';
}
export interface Point { readonly x: number; readonly y: number; readonly z: number }
const PLAIN: Ground = { height: () => 0, open: () => true, free: (a, b) => (b.y >= 0 ? 1 : a.y <= 0 ? 0 : a.y / (a.y - b.y)), hides: () => 0, way: () => 'straight' };
/** What struck, when it was not a blade in somebody's hand. */
export interface Far { at: THREE.Vector3; way: THREE.Vector3; head: boolean; name: string }
export type FightEvents = {
  begin: { who: Fighter; move: string };
  swing: { who: Fighter; move: string };
  tell: { who: Fighter; tell: Tell };
  blow: Blow;
  broken: { who: Fighter };
  /** A turned blow came back to the one who struck it. */
  riposte: { who: Fighter; by: Fighter; health: number; perfect: boolean; stun: boolean };
  /** His block gave way. */
  shattered: { who: Fighter };
  dead: { who: Fighter; by: Fighter | null };
  charged: { who: Fighter };
  flow: { who: Fighter };
  skill: { who: Fighter; name: string };
  heal: { who: Fighter; item: ItemName | null };
  smoke: { who: Fighter; at: THREE.Vector3; reach: number };
  /** The smoke has him. */
  cough: { who: Fighter };
  swap: { who: Fighter; arms: Arms };
  phase: { who: Fighter; stage: number; line: string };
  /** He fell too far. */
  fell: { who: Fighter; health: number };
  wake: { who: Fighter };
  /** Something left a string or a hand, came to rest, burst, burned somebody, or went back into the quiver. */
  loose: { who: Fighter; missile: Missile };
  stuck: { missile: Missile; body: Fighter | null };
  burst: { at: THREE.Vector3; reach: number; fire: boolean };
  burn: { who: Fighter; health: number };
  gather: { at: THREE.Vector3; n: number };
  /** The bow is pulled as far as it goes, or there is nothing to put on the string. */
  full: { who: Fighter };
  empty: { who: Fighter };
};

const SUBSTEPS = 4;

/** Everyone who fights in one place, and what happens when their blades meet bodies. */
export class Fight {
  readonly events = new Events<FightEvents>();
  readonly fighters: Fighter[] = [];
  /** How hard he wants it to be. */
  trial: Trial = TRIALS[1]!;
  readonly rng: Rng;
  readonly arrows: Arrows;
  /** Time runs slower for a moment: share of normal speed. */
  private slow = { rate: 1, left: 0 };
  time = 0;
  /** Smoke that hangs somewhere, and whom it has caught already. */
  readonly clouds: { x: number; y: number; z: number; left: number; had: Set<Fighter> }[] = [];
  /** Frames since anyone on the other side began an attack. */
  sinceAttack = 999;
  /** And since anyone let something fly. */
  sinceShot = 999;
  private readonly minds: { think(): void }[] = [];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(seed: number, readonly place: Ground = PLAIN) {
    this.rng = new Rng(seed);
    this.arrows = new Arrows(this);
    this.events.on('begin', ({ who }) => {
      if (who.team !== 1) return;
      if (who.act?.move?.shoot) this.sinceShot = 0;
      else this.sinceAttack = 0;
    });
  }

  /** `tough` and `power` multiply what a man can take and what he hands out. */
  add(figure: Figure, kind: KindName, team: 0 | 1, tough = 1, power = 1, mail = KINDS[kind].mail): Fighter {
    const k = KINDS[kind];
    const f = new Fighter(figure, tough === 1 ? k : { ...k, health: Math.round(k.health * tough), posture: Math.round(k.posture * (1 + (tough - 1) * 0.5)) }, team, this);
    f.power = power;
    f.mail = mail;
    this.fighters.push(f);
    return f;
  }
  steer(mind: { think(): void }): void {
    this.minds.push(mind);
  }

  get player(): Fighter {
    return this.fighters[0]!;
  }
  foes(of: Fighter): Fighter[] {
    return this.fighters.filter((f) => f.team !== of.team && !f.dead && !f.away && !f.kept);
  }
  get rate(): number {
    return this.slow.left > 0 ? this.slow.rate : 1;
  }
  slowDown([rate, frames]: readonly [number, number]): void {
    if (this.slow.left > 0 && this.slow.rate < rate) return;
    this.slow = { rate, left: frames };
  }

  /** Enemies who know he is here. */
  hunters(): Fighter[] {
    return this.fighters.filter((f) => f.team === 1 && !f.dead && !f.away && f.aware);
  }
  /** Blows of the player that reached a body, by weapon, so clever enemies can learn. */
  readonly tally: Record<Arms, number> = Object.fromEntries(ARMS.map((a) => [a, 0])) as Record<Arms, number>;
  /** The weapon he leans on, once it is clear. */
  get habit(): Arms | null {
    const t = this.tally;
    const sum = Object.values(t).reduce((a, b) => a + b, 0);
    const [top] = (Object.keys(t) as Arms[]).sort((a, b) => t[b] - t[a]);
    return sum >= 6 && t[top!] > sum * 0.6 ? top! : null;
  }

  /** Frames until this move, begun now or some frames ago, gets to the player. */
  private lands(f: Fighter, move: Move, frame = 0): number {
    const shot = move.shoot ? SHOTS[move.shoot] : null;
    return move.windup - frame + (shot ? 60 * (shot.lob ? Arrows.air(f, this.player, shot.lob) : f.reach(this.player) / shot.speed[1]) : 0);
  }
  /** Two blows must not arrive together, because nobody can answer both. An arrow needs more room than a blade, and nobody breaks off a string of blows for another blade. */
  clash(me: Fighter, name: string, string = false): boolean {
    const move = MOVES[name]!;
    const at = this.lands(me, move);
    const p = this.player;
    const near = (t: number, shot = true): boolean => Math.abs(t - at) < (shot ? DIFFICULTY.apart : string ? 0 : DIFFICULTY.between);
    const by = this.fighters.some((f) => {
      if (f === me || f.team !== 1 || f.dead || f.away) return false;
      // What he has made up his mind to do counts like what he does.
      const next = f.order && MOVES[f.order.move];
      if (next && near(this.lands(f, next, -f.order!.wait), !!(move.shoot || next.shoot))) return true;
      const own = f.attacking ? f.act!.move! : null;
      return !!own && f.act!.frame <= own.windup && near(this.lands(f, own, f.act!.frame), !!(move.shoot || own.shoot));
    });
    return by
      || this.arrows.all.some((m) => m.state === 'fly' && m.from.team === 1 && !m.struck.has(p) && near(60 * (m.land ? m.flight - m.age : Math.hypot(p.x - m.at.x, p.z - m.at.z) / Math.max(1, Math.hypot(m.v.x, m.v.z)))));
  }

  /** Whether an enemy may start an attack now, so there is always a gap to answer. */
  mayAttack(me: Fighter): boolean {
    const p = this.player;
    if (p.dead || p.bound || p.act?.name === 'finisher' || p.act?.name === 'firstCut') return false;
    if (p.act?.kind === 'knock' && p.act.frame < 24) return false;
    // After a hit the others let him stand up straight. Whoever landed it may go on.
    if (p.hitBy !== me && p.sinceHit < DIFFICULTY.rally) return false;
    const busy = this.fighters.filter((f) => f !== me && f.team === 1 && f.attacking && f.act!.frame <= f.act!.move!.windup + f.act!.move!.active).length;
    return busy < DIFFICULTY.attackers && (busy === 0 || this.sinceAttack > DIFFICULTY.gap);
  }

  /** The same for somebody who shoots. Arrows keep their own time, but nobody shoots into a crowd of blows. */
  mayShoot(me: Fighter): boolean {
    const p = this.player;
    if (p.dead || p.bound || p.act?.name === 'finisher' || p.act?.name === 'firstCut') return false;
    if (p.act?.kind === 'knock' && p.act.frame < 24) return false;
    // After a hit he gets a moment to stand up straight.
    if (this.sinceShot < DIFFICULTY.shots || p.sinceHurt < DIFFICULTY.breath) return false;
    // One string at a time, so that every arrow can be seen coming.
    const busy = this.fighters.filter((f) => f !== me && f.team === 1 && f.attacking && f.act!.frame <= f.act!.move!.windup);
    const about = this.fighters.some((f) => f !== me && f.team === 1 && !f.dead && !!f.order && !!MOVES[f.order.move]?.shoot);
    return !about && busy.length < DIFFICULTY.attackers && !busy.some((f) => f.act!.move!.shoot);
  }

  step(dt: number, time: number): void {
    this.time = time;
    if (this.slow.left > 0) this.slow.left--;
    this.sinceAttack++;
    this.sinceShot++;
    this.haze();
    for (const m of this.minds) m.think();
    for (const f of this.fighters) f.step(dt, time);
    this.finishers();
    this.apart();
    for (const f of this.fighters) if (f.live && f.pause === 0) this.sweep(f);
    this.arrows.step(dt);
  }

  /** A ball bursts at his feet. */
  smoke(who: Fighter): void {
    const { x, y, z } = who.mover;
    this.clouds.push({ x, y, z, left: SMOKE.frames, had: new Set() });
    this.events.emit('smoke', { who, at: new THREE.Vector3(x, y, z), reach: SMOKE.reach });
  }

  /** Whoever stands in the smoke or walks into it coughs and loses him from sight. Each man once, and a leader only for a breath. */
  private haze(): void {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]!;
      if (--c.left <= 0) {
        this.clouds.splice(i, 1);
        continue;
      }
      // Near the end it is too thin.
      if (c.left < 80) continue;
      for (const f of this.fighters) {
        if (f.team === 0 || f.dead || f.away || f.kept || c.had.has(f) || Math.hypot(f.x - c.x, f.mover.z - c.z) > SMOKE.reach || Math.abs(f.mover.y - c.y) > SMOKE.high) continue;
        const { mode } = f.mover;
        // What has begun with him already, or holds him elsewhere, goes on.
        if (f.act?.fatal || f.act?.kind === 'finished' || (mode !== 'ground' && mode !== 'act' && mode !== 'land')) continue;
        c.had.add(f);
        f.order = null;
        const leader = !!f.kind.phases;
        f.suffer('cough', leader ? SMOKE.leader : Math.round(this.rng.range(...SMOKE.cough)), 0, 0, 0);
        if (!leader) {
          f.aware = false;
          f.notice = 0.3;
        }
        this.events.emit('cough', { who: f });
      }
    }
  }

  /** Smoke hangs between two people, or around one of them. */
  smoked(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    return this.clouds.some((c) => {
      if (c.left < 40 || Math.min(Math.abs(a.y - c.y), Math.abs(b.y - c.y)) > SMOKE.high) return false;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < SMOKE.reach * 0.85;
    });
  }

  /** The two cuts of a finisher land at fixed moments. */
  private finishers(): void {
    for (const f of this.fighters) {
      const a = f.act;
      if (a?.name !== 'finisher' || !a.target || f.pause > 0) continue;
      const o = a.target;
      if (a.frame !== 19 && a.frame !== 51) continue;
      if (a.struck.has(o) && a.frame === 19) continue;
      a.struck.add(o);
      const at = this.at.set(o.x, o.mover.y + (a.frame === 19 ? 1.1 : 0.8), o.z).clone();
      f.pause = o.pause = a.frame === 19 ? 5 : 11;
      a.frame++;
      this.events.emit('blow', { from: f, to: o, outcome: 'hit', heavy: true, move: 'finisher', tell: 'white', at, way: this.wayOf(f), suited: false, unseen: false, crit: true, health: a.frame > 40 ? o.kind.health : 0 });
      if (o.act!.frame < 60 && a.frame > 40) {
        f.resolve = Math.min(COMBAT.resolve, f.resolve + 1);
        this.events.emit('dead', { who: o, by: f });
        this.afterDeath(f);
      }
    }
  }

  private wayOf(f: Fighter): THREE.Vector3 {
    const b = f.blades[f.act?.move?.blades?.[0] ?? 0]!;
    const w = b.edge[1].clone().sub(b.was[1]);
    return w.lengthSq() > 1e-6 ? w.normalize() : w.set(Math.sin(f.mover.heading), 0, Math.cos(f.mover.heading));
  }

  /** Bodies take up room. */
  private apart(): void {
    const list = this.fighters;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.dead || b.dead || a.away || b.away || a.mover.drive.ghost || b.mover.drive.ghost || a.act?.name === 'finisher') continue;
        if (a.mover.mode === 'climb' || b.mover.mode === 'climb' || Math.abs(a.mover.y - b.mover.y) > 1.5) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz) || 1e-3;
        const gap = 0.36 * (a.figure.manner.scale * (a.figure.manner.wide ?? 1) + b.figure.manner.scale * (b.figure.manner.wide ?? 1));
        if (d >= gap) continue;
        const k = ((gap - d) / d) * 0.25;
        a.mover.x -= dx * k;
        a.mover.z -= dz * k;
        b.mover.x += dx * k;
        b.mover.z += dz * k;
      }
    }
  }

  /** Shortest distance between a moving blade and a body, over the last step. */
  private gap(f: Fighter, o: Fighter): number {
    const s = o.figure.skeleton.frames;
    const head = this.tmp.setFromMatrixPosition(s[Bone.head]!).clone();
    const hips = this.tmp.setFromMatrixPosition(s[Bone.hips]!).clone();
    const foot = this.tmp.setFromMatrixPosition(s[Bone.footL]!).add(new THREE.Vector3().setFromMatrixPosition(s[Bone.footR]!)).multiplyScalar(0.5).clone();
    let best = Infinity;
    const p = new THREE.Vector3();
    for (const n of f.act!.move!.blades ?? [0]) for (let i = 1; i <= SUBSTEPS; i++) {
      const k = i / SUBSTEPS;
      const t = f.blades[n]!;
      this.a.lerpVectors(t.was[0], t.edge[0], k);
      this.b.lerpVectors(t.was[1], t.edge[1], k);
      for (const [c, d] of [[head, hips], [hips, foot]] as const) {
        const g = segmentGap(this.a, this.b, c, d, p);
        if (g < best) {
          best = g;
          this.at.copy(p);
        }
      }
    }
    return best;
  }

  private sweep(f: Fighter): void {
    const act = f.act!;
    const move = act.move!;
    if (act.name === 'finisher' || move.shoot) return;
    const again = f.beat > 0 ? move.again![f.beat - 1]! : null;
    for (const o of this.fighters) {
      if (o.team === f.team || o.dead || o.away || act.struck.has(o)) continue;
      const size = o.figure.manner.scale * (o.figure.manner.wide ?? 1);
      const room = (0.19 * size + 0.06);
      const dashing = o.mover.mode === 'dodge';
      const gap = move.radius ? (f.reach(o) <= move.radius * (act.spot ? COMBAT.dodge.wide : 1) && Math.abs(o.mover.y - f.mover.y) < 1.4 ? 0 : Infinity) : this.gap(f, o);
      if (move.radius) this.at.set(o.x, o.mover.y + 1.1, o.z);
      // A dodge that only just escaped still counts as a narrow one.
      if (gap > room + (dashing ? 0.75 : 0)) continue;
      const s = o.stance(f);
      const outcome = judge(move.tell, s);
      if (outcome === 'none') {
        // Spared: this swing is over for him, even if the blade stays where he is.
        if (s.spared) act.struck.add(o);
        continue;
      }
      if (gap > room && outcome !== 'perfectDodge') continue;
      act.struck.add(o);
      if (outcome === 'dodge') continue;
      this.land(f, o, outcome, again ? { ...move, health: again.health, posture: again.posture } : move);
    }
  }

  /** Something that flew meets a body. */
  strike(f: Fighter, o: Fighter, outcome: Exclude<Outcome, 'none' | 'dodge'>, move: Move, far: Far): void {
    this.at.copy(far.at);
    this.land(f, o, outcome, move, far);
  }

  /** Fire under his feet. It hurts, but it does not throw him. */
  burn(o: Fighter, by: Fighter, harm: number): void {
    o.health -= harm * o.worn * (o.team === 0 ? this.trial.hurt : 1);
    o.sinceHurt = 0;
    this.events.emit('burn', { who: o, health: harm });
    this.spent(o, by, 0, 0, 0, 1);
  }

  private land(f: Fighter, o: Fighter, outcome: Exclude<Outcome, 'none' | 'dodge'>, move: Move, far: Far | null = null): void {
    if (o.kept) {
      // It is not his turn. He turns the blade away without looking up.
      if (!far) f.act!.bounced = true;
      f.pause = o.pause = 3;
      if (!o.mover.drawn) o.mover.pull(12);
      else o.suffer('deflect', 26, f.x - o.x, f.mover.z - o.z, 0);
      this.events.emit('blow', { from: f, to: o, outcome: 'block', heavy: false, move: far?.name ?? f.act!.name, tell: move.tell, at: this.at.clone(), way: far?.way ?? this.wayOf(f), suited: false, unseen: false, crit: false, health: 0, ...(far ? { far: true, head: false } : {}) });
      return;
    }
    const act = far ? null : f.act!;
    const suited = !far && f.team === 0 && f.arms === 'sword' && suits(f.mover.guard, o.kind.weak);
    const t = toll(outcome, move, suited);
    const unseen = !o.aware || !!act?.fatal;
    const crit = !!act?.crit && o.broken;
    if (unseen || crit) {
      const k = unseen ? COMBAT.unseen.factor : COMBAT.crit;
      t.health *= k;
      t.posture *= k;
    }
    if (unseen && (act?.fatal || far?.head) && !o.kind.phases && outcome === 'hit') t.health = Math.max(t.health, 1e4);
    // Iron keeps a part of the blow. Where he lies open, or bareheaded, there is none.
    const open = unseen || crit || !!far?.head || o.broken || !!act?.fatal || move.health > 900;
    const dulled = f.team === 0 && outcome === 'hit' && !open ? o.mail * (1 - WEAPONS[far ? 'bow' : f.arms].pierce) : 0;
    t.health *= 1 - dulled;
    const heavy = !!move.heavy || crit;
    const pause = pauseFor(outcome, heavy);
    const dx = o.x - f.x;
    const dz = o.z - f.z;
    const d = Math.hypot(dx, dz) || 1;
    const flat = far ? Math.hypot(far.way.x, far.way.z) || 1 : 1;
    const [x, z] = far ? [far.way.x / flat, far.way.z / flat] : act && move.through && f.beat === 0 ? [Math.sin(act.aim), Math.cos(act.aim)] : [dx / d, dz / d];
    // A person reels to the side the blade was travelling to.
    const way = far ? far.way : this.wayOf(f);
    const h = o.mover.heading;
    const side = way.x * Math.cos(h) - way.z * Math.sin(h) >= 0 ? 1 : -1;
    const blow: Blow = { from: f, to: o, outcome, heavy, move: act?.name ?? far!.name, tell: move.tell, at: this.at.clone(), way, suited, unseen, crit, health: outcome === 'hit' ? Math.min(t.health, o.health / Math.max(0.1, f.power)) : 0, dulled, ...(far ? { far: true, head: far.head } : {}) };
    if (act) f.pause = Math.max(f.pause, pause);
    o.pause = Math.max(o.pause, pause);
    o.resolve = Math.min(COMBAT.resolve, o.resolve + t.resolve);
    this.events.emit('blow', blow);

    if (outcome === 'perfectDodge') {
      if (act) o.side = COMBAT.dodge.counterFrames;
      this.slowDown(COMBAT.slow.dodge);
      return;
    }
    if (outcome === 'parry' || outcome === 'perfect') {
      const perfect = outcome === 'perfect';
      o.parryAge = 999;
      o.suffer('deflect', perfect ? 16 : 12, 0, 0, 0, side);
      this.meet(o, f);
      if (perfect) {
        if (act) o.counter = COMBAT.parry.counterFrames;
        this.slowDown(COMBAT.slow.perfect);
      }
      if (!act) return void (o.team === 0 && o.earn(perfect ? GUARD.perfect : GUARD.parry));
      f.sinceLoss = 0;
      f.posture -= t.back;
      if (o.team === 0) {
        // His own strength comes back at him. A light attack thrown back leaves him reeling.
        const stun = move.tell === 'gold';
        const harm = (perfect ? COMBAT.parry.perfectHarm : COMBAT.parry.harm) * o.power * (stun ? COMBAT.stun.harm : 1);
        o.earn(perfect ? GUARD.perfect : GUARD.parry);
        f.health -= harm;
        f.sinceHurt = 0;
        this.events.emit('riposte', { who: f, by: o, health: harm, perfect, stun });
        if (this.spent(f, o, -x, -z, 0.6, side) || this.stirred(f, -x, -z, side)) return;
        if (stun) return this.stun(f, -x, -z);
      }
      if (f.posture <= 0) this.crack(f, -x, -z);
      else if (!move.firm) f.suffer('recoil', perfect ? COMBAT.parry.perfectRecoil : COMBAT.parry.recoil, -x, -z, 0.35, side);
      return;
    }
    if (act) act.landed = act.landed || outcome === 'hit';
    if (f.team === 0 && outcome === 'hit') this.tally[far ? 'bow' : f.arms]++;
    if (outcome === 'block' && o.team === 0) {
      // His arms take it, until they cannot.
      if (act) act.bounced = true;
      if (o.bear((move.breaks ? 1e4 : t.posture) * f.power * (move.tell === 'white' ? 1 : GUARD.marked))) {
        o.suffer('deflect', 10, x, z, heavy ? 0.7 : COMBAT.block.push, side);
        return this.meet(o, f);
      }
      this.events.emit('shattered', { who: o });
      this.slowDown(COMBAT.slow.dodge);
      return o.suffer('knock', GUARD.stagger, x, z, 1.1, side);
    }
    o.sinceLoss = 0;
    o.posture = Math.max(0, o.posture - t.posture);
    if (outcome === 'block') {
      if (act) act.bounced = true;
      if (o.posture <= 0) this.crack(o, x, z);
      else o.suffer('deflect', 10, x, z, heavy ? 0.7 : COMBAT.block.push, side);
      return;
    }
    o.sinceHurt = o.sinceHit = 0;
    o.hitBy = f;
    // What flies carries its own strength.
    o.health -= t.health * (far ? 1 : f.power) * o.worn * (f.team === 1 ? DIFFICULTY.damage * this.trial.hurt : 1);
    if (this.spent(o, f, x, z, move.push + 0.25, side)) return;
    if (unseen) this.wake(o);
    if (this.stirred(o, x, z, side)) return;
    if (crit) {
      // One great blow, then he is on his feet again.
      o.act!.name = 'spent';
      o.act!.frame = Math.max(o.act!.frame, COMBAT.broken - 24);
      return;
    }
    if (o.broken) {
      // Blows on a stunned man add up, until one cut can end it.
      if (o.stunned && o.posture <= 0) {
        o.act!.name = 'stagger';
        this.events.emit('broken', { who: o });
      }
      return;
    }
    if (o.posture <= 0) return this.crack(o, x, z);
    if (o.act?.move?.firm) return;
    // On a wall he bites his teeth together and holds on.
    if (o.team === 0 && (o.mover.mode === 'hang' || o.mover.mode === 'climb')) return;
    // Once the warning has shown, a small cut does not stop what is coming. It has to be answered.
    if (o.team === 1 && !heavy && o.attacking && !o.act!.move!.shoot && o.act!.frame >= o.act!.move!.windup - (o.act!.move!.warn ?? 0) && o.act!.frame <= o.act!.move!.windup + o.act!.move!.active) return;
    // Big men and masters stand through a good deal.
    if (o.kind.steady && !unseen && this.rng.next() < o.kind.steady * (heavy ? 0.5 : 1)) return;
    if (o.kind.phases && !unseen) {
      if (o.temper > 0) return;
      if (o.flinches >= COMBAT.temper.after) {
        o.flinches = 0;
        o.temper = COMBAT.temper.frames;
        return;
      }
    }
    o.flinches++;
    const short = o.team === 1 && o.flinches >= COMBAT.flinchChain;
    if (heavy) o.suffer('knock', COMBAT.knock, x, z, move.push, side);
    else o.suffer('flinch', short ? 12 : o.team === 0 ? 18 : COMBAT.flinch, x, z, move.push, side);
  }

  /** Nothing is left in him. */
  private spent(o: Fighter, by: Fighter, x: number, z: number, push: number, side: number): boolean {
    if (o.health > 0.5) return false;
    o.suffer('die', COMBAT.die, x, z, push, side);
    by.resolve = Math.min(COMBAT.resolve, by.resolve + (o.team === 1 ? 1 : 0));
    this.events.emit('dead', { who: o, by });
    this.afterDeath(by);
    return true;
  }

  /** A boss who has lost enough begins to fight in another way. */
  private stirred(o: Fighter, x: number, z: number, side: number): boolean {
    const { phases } = o.kind;
    if (!phases || o.stage >= phases.length || o.health > phases[o.stage]!.at * o.kind.health) return false;
    const { line } = phases[o.stage++]!;
    o.posture = o.kind.posture;
    this.events.emit('phase', { who: o, stage: o.stage, line });
    o.suffer('knock', COMBAT.knock, x, z, 1.2, side);
    return true;
  }

  private crack(o: Fighter, x: number, z: number): void {
    o.posture = 0;
    o.suffer('stagger', o.team === 0 ? COMBAT.block.broken : COMBAT.broken, x, z, 0.5);
    this.events.emit('broken', { who: o });
  }

  /** Three seconds in which he can do nothing. */
  private stun(o: Fighter, x: number, z: number): void {
    const gone = o.posture <= 0;
    o.posture = Math.max(0, o.posture);
    o.suffer('stagger', COMBAT.stun.frames, x, z, 0.5);
    if (gone) this.events.emit('broken', { who: o });
    else o.act!.name = 'stunned';
  }

  /** Turns to whoever the blade came from. */
  private meet(o: Fighter, from: Fighter): void {
    if (o.team !== 0) return;
    o.mover.drive.face = o.bearing(from);
    o.mover.drive.turn = 26;
  }

  /** He knows now, and so does everyone close enough to hear. */
  wake(o: Fighter): void {
    // A shout does not help a man who cannot see for coughing. A blade does: then he does not cough any more.
    if (o.aware || o.kept || o.act?.kind === 'cough') return;
    o.aware = true;
    o.notice = 1;
    if (!o.mover.drawn) o.mover.pull(20);
    this.events.emit('wake', { who: o });
  }

  private afterDeath(by: Fighter): void {
    if (by.team === 0 && !this.hunters().length) this.slowDown(COMBAT.slow.last);
  }

  /** How far someone is turned away from a point. */
  static off(f: Fighter, x: number, z: number): number {
    return wrap(Math.atan2(x - f.x, z - f.z) - f.mover.heading);
  }
}
