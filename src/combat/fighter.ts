import * as THREE from 'three';
import { tilt } from '../actors/poses';
import { SHOTS } from '../content/bow';
import { Archer } from './archer';
import { Arrows } from './arrows';
import type { Figure } from '../actors/actor';
import type { Part } from '../actors/animator';
import { react, strike, type React } from '../actors/cuts';
import { REST_COMMAND, wrap, type Command } from '../actors/mover';
import type { Action } from '../content/controls';
import { DIFFICULTY, type Kind } from '../content/fighters';
import { GAIN, GUARD, WARDS, type GearName } from '../content/gear';
import { CHARMS, ITEMS, type CharmName, type ItemName } from '../content/items';
import { ARMS, WEAPONS, weaponKey, type Arms, type Edge } from '../content/weapons';
import { MOVE, STAMINA } from '../content/movement';
import { COMBAT, MOVES, total, type Move } from '../content/moves';
import { clamp, smooth } from '../core/math';
import type { Fight } from './fight';
import type { Pack } from './pack';
import { spotAt } from '../world/solids';
import { recover, type Stance } from './rules';

export interface Act {
  kind: 'attack' | React;
  name: string;
  frame: number;
  frames: number;
  move: Move | null;
  /** Everyone this attack has already met. */
  struck: Set<Fighter>;
  /** It reached somebody's body, so a combo may flow on. */
  landed: boolean;
  /** It was stopped by a guard, so nothing follows quickly. */
  bounced: boolean;
  /** Direction of a push in the world, and how far it goes. */
  x: number;
  z: number;
  push: number;
  side: number;
  /** Metres an attack still wants to travel in total, and where it points. */
  travel: number;
  aim: number;
  /** Where the other man stood when he dashed away from a red blow. It falls there. */
  spot: { x: number; z: number } | null;
  charge: number;
  /** Frames the attack hangs in the air before it falls. */
  wait: number;
  /** Covering or parrying stays possible. */
  guarded: boolean;
  /** Light attacks in a row before this one. */
  combo: number;
  target: Fighter | null;
  /** Struck at someone who cannot defend himself. */
  crit: boolean;
  /** Out of the dark, through a window or from above: nobody but a master lives through it. */
  fatal: boolean;
  /** How far up a shot points. */
  pitch: number;
}
/** A blade in the world, now and one step ago: near end, far end. */
export interface Trail {
  edge: readonly [THREE.Vector3, THREE.Vector3];
  was: readonly [THREE.Vector3, THREE.Vector3];
}
const trail = (): Trail => ({ edge: [new THREE.Vector3(), new THREE.Vector3()], was: [new THREE.Vector3(), new THREE.Vector3()] });

const NEVER = 999;
/** Taking somebody by surprise. Through a window: how deep in the room and how far aside. From above: how far below him and beside him. */
const AMBUSH = { deep: 2.9, wide: 1.7, over: 1.1, high: 14, far: 5.5, speed: 8, reach: 1.9 } as const;
let ids = 0;

/** One person who can fight: a body, what it can take, and what it is doing. */
/** Finds that make one of his weapons better. */
const EDGES = ['tideEdge', 'twinFang', 'stormKnot', 'heronFeather', 'gateNail', 'nineTails'] as const;

export class Fighter {
  health: number;
  posture: number;
  resolve = 0;
  input: Command = REST_COMMAND;
  target: Fighter | null = null;
  act: Act | null = null;
  dead = false;
  /** Frames this body is held still by a hit. */
  pause = 0;
  parryAge = NEVER;
  /** Frames left in which the light attack becomes a counter. */
  counter = 0;
  side = 0;
  /** Set by whoever steers an enemy. */
  order: { move: string; wait: number } | null = null;
  /** Flinches in a row, and frames since the last one. */
  flinches = 0;
  /** Frames in which a boss stands through every blow, because he has had enough of it. */
  temper = 0;
  sinceHurt = NEVER;
  /** Who landed the last blow on him, and frames since. Fire does not count. */
  hitBy: Fighter | null = null;
  sinceHit = NEVER;
  sinceLoss = NEVER;
  readonly blades: Trail[] = [trail(), trail()];
  /** What he carries. Only Toma has one. */
  pack: Pack | null = null;
  /** What he does with a bow. Only Toma. */
  readonly archer: Archer | null = null;
  /** Harm his blows do, times this. */
  power = 1;
  /** Share of a plain cut his armour keeps. */
  mail = 0;
  /** What his block still takes, how long he has none, and frames since it was struck. Only Toma's wears out. */
  readonly ward = { now: WARDS[0]!.most, most: WARDS[0]!.most, gone: 0, wait: 1, since: NEVER };
  /** Health that still flows back, and how fast. */
  private mend = { left: 0, rate: 0 };
  /** An enemy who has not seen anyone yet, and how sure he is that something is there, 0 to 1. */
  aware = true;
  notice = 0;
  /** How many of a boss's phases have begun. */
  stage = 0;
  /** A weapon chosen but not yet in the hand. */
  wants: Arms | null = null;
  /** A blow asked for while the weapon was still on its way out. With a bow that was put away only if the finger stays down. */
  private eager: 'no' | 'yes' | 'held' = 'no';
  /** Frames his hand has been ready without that blow finding its moment. */
  private stale = 0;
  /** Not taking part: waiting out of sight. */
  away = false;
  /** It is not his turn yet: he only stands there. */
  kept = false;
  /** Somebody he is on his way to, in through a window or down through the air. */
  private prey: { who: Fighter; how: 'window' | 'above'; left: number } | null = null;
  /** Cannot be moved out of its stance, for first cuts. */
  bound = false;
  private combo = 0;
  private comboLeft = 0;
  private sinceTap = NEVER;
  private readonly pass = new Set<Action>();
  private part: Part | null = null;
  readonly command: Command;

  constructor(readonly figure: Figure, public kind: Kind, readonly team: 0 | 1, readonly fight: Fight) {
    this.health = kind.health;
    this.posture = kind.posture;
    const me = this;
    // Movement hears only what combat does not use itself.
    this.command = {
      get x() { return me.act ? 0 : me.input.x; },
      get z() { return me.act ? 0 : me.input.z; },
      get run() { return !me.act && me.input.run && !me.archer?.busy; },
      get block() { return me.covering || !!me.archer?.busy; },
      get face() { return me.archer?.face ?? me.input.face; },
      get stick() { return me.input.stick; },
      take: (a) => {
        if (me.pass.delete(a)) return true;
        if (me.act || me.bound || a === 'light' || a === 'heavy' || a === 'block' || a === 'heal' || a === 'smoke' || a.startsWith('skill') || a.startsWith('weapon') || a === 'nextWeapon' || a === 'lastWeapon') return false;
        return me.input.take(a);
      },
    };
    figure.command = this.command;
    if (team === 0) this.archer = new Archer(this);
    if (team === 1) {
      figure.mover.drawn = true;
      figure.mover.climbs = false;
    }
    else figure.mover.stamina = STAMINA.most;
  }

  get mover(): Figure['mover'] {
    return this.figure.mover;
  }
  get x(): number {
    return this.mover.x;
  }
  get z(): number {
    return this.mover.z;
  }
  get arms(): Arms {
    return this.figure.arms;
  }
  get edges(): readonly Edge[] {
    return this.mine ? WEAPONS[this.arms].edges : this.kind.edges;
  }
  /** The main blade. */
  get edge(): Trail['edge'] {
    return this.blades[0]!.edge;
  }
  /** The part of his attack that is in motion now: the first blow, or one of those after it. */
  get beat(): number {
    const a = this.act;
    if (!a?.move) return -1;
    if (a.frame > a.move.windup && a.frame <= a.move.windup + a.move.active) return 0;
    const i = a.move.again?.findIndex((g) => a.frame >= g.from && a.frame <= g.to) ?? -1;
    return i < 0 ? -1 : i + 1;
  }
  get attacking(): boolean {
    return this.act?.kind === 'attack';
  }
  /** The blade can land right now. */
  get live(): boolean {
    return this.act?.kind === 'attack' && this.beat >= 0;
  }
  get broken(): boolean {
    return this.act?.kind === 'stagger';
  }
  /** Helpless because his light attack was turned back at him. */
  get stunned(): boolean {
    return this.act?.kind === 'stagger' && this.act.name === 'stunned';
  }
  /** Can be ended with one cut. */
  get finishable(): boolean {
    return this.broken && this.act!.name !== 'spent' && (this.kind.phases ? this.health <= this.kind.health * COMBAT.mercy : !this.stunned || this.health <= this.kind.health * COMBAT.stun.end);
  }
  /** A bow turns nothing: the same button aims it. */
  get parries(): boolean {
    return !(this.mine && this.arms === 'bow');
  }
  /** Weapon raised in defence, held or just tapped. */
  get covering(): boolean {
    return this.mover.drawn && !this.bound && (!this.act || this.act.guarded) && ((this.input.block && !this.ward.gone && this.arms !== 'bow') || this.parryAge < COMBAT.parry.window + 3 + (this.team === 0 ? this.fight.trial.grace : 0)) && this.mover.mode !== 'dodge' && this.mover.mode !== 'roll';
  }
  private get mine(): boolean {
    return this.team === 0;
  }

  private level(g: GearName): number {
    return this.pack?.gear[g] ?? 0;
  }
  /** How much of his steps others hear. */
  hush = 1;
  /** Share of harm that gets through what he wears. */
  get worn(): number {
    return 1 - GAIN.armour * this.level('armour');
  }
  /** Puts on what the bag says he owns. */
  fit(): void {
    if (!this.mine) return;
    const has = (c: CharmName): boolean => !!this.pack?.charms.has(c);
    this.kind = { ...this.kind, health: COMBAT.health + GAIN.health * this.level('armour') + (has('watchSash') ? CHARMS.watchSash.health : 0) };
    const sharp = EDGES.find((c) => CHARMS[c].arms === this.arms && has(c));
    this.power = (1 + GAIN.weapon * this.level(this.arms)) * (sharp ? CHARMS[sharp].harm : 1);
    this.mover.ease = has('gullFeather') ? CHARMS.gullFeather.breath : 1;
    this.hush = has('catPaw') ? CHARMS.catPaw.hush : 1;
    const most = Math.round(WARDS[this.level('guard')]!.most * (has('gateIron') ? CHARMS.gateIron.block : 1));
    const s = this.ward;
    if (most !== s.most) Object.assign(s, { now: s.gone ? 0 : most, most });
  }
  /** Holding the guard up now. */
  get warded(): boolean {
    return this.mine && this.covering && this.input.block && !this.ward.gone && this.arms !== 'bow';
  }
  /** Takes a blow on the blade. False when that was too much for him. */
  bear(n: number): boolean {
    const s = this.ward;
    s.now = Math.max(0, s.now - n);
    s.since = 0;
    if (s.now > 0) return true;
    s.gone = s.wait = Math.round(WARDS[this.level('guard')]!.back * 60);
    return false;
  }
  /** A good parry gives his arms back their strength, even while the block is broken. */
  earn(share: number): void {
    const s = this.ward;
    if (s.gone > 0) s.gone = Math.round(s.gone * (1 - share));
    if (s.gone === 0) s.now = Math.min(s.most, s.now + s.most * share);
  }
  private mendWard(dt: number): void {
    const s = this.ward;
    s.since++;
    if (s.gone > 0) {
      if (--s.gone === 0) s.now = s.most;
    } else if (s.since > GUARD.after) s.now = Math.min(s.most, s.now + s.most * GUARD.refill * (this.warded ? GUARD.holding : 1) * dt);
  }

  /** Health a salve still has to give. */
  get mending(): number {
    return this.mend.left;
  }

  /** Metres between them. Somebody on another floor is far away, however close he stands on the plan. */
  reach(o: Fighter): number {
    const up = Math.abs(o.mover.y - this.mover.y);
    return Math.hypot(o.x - this.x, o.z - this.z) + Math.max(0, up - 1.6) * 3;
  }
  bearing(o: Fighter): number {
    return Math.atan2(o.x - this.x, o.z - this.z);
  }

  stance(from: Fighter): Stance {
    const m = this.mover;
    const a = this.act;
    const pair = !!a && (a.name === 'finisher' || a.name === 'firstCut' || a.kind === 'finished');
    return {
      dodge: m.mode === 'dodge' || m.mode === 'roll' ? m.frame : 0, rolling: m.mode === 'roll', safe: m.safe,
      parryAge: this.parries ? this.parryAge : NEVER, blocking: this.covering && this.input.block && !this.ward.gone && this.parries, off: wrap(this.bearing(from) - m.heading),
      helpless: this.bound || !this.aware || (!!a && !a.guarded) || !m.drawn || m.mode === 'air' || m.mode === 'climb' || m.mode === 'hang', untouchable: this.dead || this.away || pair,
      spared: this.team === 0 && this.hitBy !== from && this.sinceHit < DIFFICULTY.spared,
      grace: this.team === 0 ? this.fight.trial.grace : 0,
    };
  }

  // --- Beginning things ---

  private begin(kind: Act['kind'], name: string, frames: number, o: Partial<Act> = {}, blend = 0): Act {
    const act: Act = {
      kind, name, frames, frame: 0, move: null, struck: new Set(), landed: false, bounced: false, x: 0, z: 0, push: 0, side: 1, travel: 0, aim: this.mover.heading, spot: null, charge: 0, wait: 0, guarded: false, combo: 0, target: null, crit: false, fatal: false, pitch: 0, ...o,
    };
    this.act = act;
    this.parryAge = act.guarded ? this.parryAge : NEVER;
    if (this.mover.mode !== 'air') this.mover.hold();
    this.mover.drive.x = this.mover.drive.z = 0;
    this.mover.drive.face = null;
    const part: Part = {
      id: ++ids, blend, lead: { x: 0, z: 0 }, quick: kind === 'attack' ? 0.13 : 0.18,
      pose: (from, home) => {
        if (act.move?.shoot) {
          const { windup, active, recovery } = act.move;
          const up = smooth(0, windup * 0.6, act.frame) * (1 - smooth(windup + active + recovery * 0.2, windup + active + recovery * 0.75, act.frame));
          return { key: tilt(strike(act.move.shape ?? act.name, act.move, act.frame, from, home), act.pitch * up), feet: 0 };
        }
        if (act.move) return { key: strike(act.move.shape ?? act.name, act.move, act.frame + act.charge * 0.02, from, home), feet: act.move.spin && act.frame > act.move.windup && act.frame <= act.move.windup + act.move.active ? 0.55 : 0 };
        const h = this.mover.heading;
        const [s, c] = [Math.sin(h), Math.cos(h)];
        return react(act.name === 'stunned' ? 'stunned' : (act.kind as React), home, act.frame, act.frames, act.x * c - act.z * s, act.x * s + act.z * c, act.side);
      },
    };
    this.part = part;
    this.figure.part = part;
    return act;
  }

  private end(): void {
    this.act = null;
    this.part = null;
    this.figure.part = null;
    this.mover.release();
  }

  attack(name: string, o: { wait?: number; combo?: number; crit?: boolean; fatal?: boolean } = {}): void {
    const move = MOVES[name];
    if (!move) throw new Error(`Unknown move ${name}`);
    if (this.mine && this.arms === 'bow' && !move.shoot && !name.startsWith('bow')) this.blade();
    this.counter = this.side = 0;
    this.mover.crouched = false;
    if (move.out !== 'sheath') this.mover.hand = 'none';
    const target = this.pick(move);
    const act = this.begin('attack', name, total(move), { move, wait: o.wait ?? 0, combo: o.combo ?? 0, target, crit: o.crit ?? false, fatal: o.fatal ?? false });
    if (target) act.aim = this.bearing(target);
    else if (Math.hypot(this.input.x, this.input.z) > 0.3) act.aim = Math.atan2(this.input.x, this.input.z);
    this.fight.events.emit('begin', { who: this, move: name });
  }

  /** Up close the bow goes over his shoulder and the sword comes out in one movement. */
  private blade(): void {
    this.figure.arm('sword');
    this.fit();
    this.mover.drawn = true;
    this.mover.hand = 'none';
    for (const b of this.blades) this.trace(), b.was[0].copy(b.edge[0]), b.was[1].copy(b.edge[1]);
  }

  /** The locked target, or whoever stands closest to where he is pushing. */
  private pick(move: Move): Fighter | null {
    if (this.target && !this.target.dead && !this.target.away) return this.target;
    const { reach, angle } = COMBAT.assist;
    const push = Math.hypot(this.input.x, this.input.z) > 0.3;
    const want = push ? Math.atan2(this.input.x, this.input.z) : this.mover.heading;
    let best: Fighter | null = null;
    let low = Infinity;
    for (const o of this.fight.foes(this)) {
      const d = this.reach(o);
      const off = Math.abs(wrap(this.bearing(o) - want));
      if (d > Math.max(reach, move.step + 1.6) || off > angle) continue;
      if (d + off * 1.5 < low) {
        low = d + off * 1.5;
        best = o;
      }
    }
    return best;
  }

  /** Thrown off by a blow. */
  suffer(kind: React, frames: number, x: number, z: number, push: number, side = 1): void {
    this.begin(kind, kind, frames, { x, z, push, side, guarded: kind === 'deflect' }, kind === 'heal' || kind === 'await' ? 8 : kind === 'die' ? 5 : 3);
    this.comboLeft = 0;
    if (kind === 'die' || kind === 'finished') {
      this.dead = true;
      this.health = 0;
      this.bound = false;
    }
  }

  finish(o: Fighter): void {
    this.target = o;
    if (this.mine && this.arms === 'bow') this.blade();
    const move = this.mine ? { ...MOVES.finisher!, shape: WEAPONS[this.arms].finisher } : MOVES.finisher!;
    this.counter = 0;
    this.begin('attack', 'finisher', total(move), { move, target: o, aim: this.bearing(o) });
    o.suffer('finished', 118, 0, 0, 0);
    o.mover.heading = wrap(o.bearing(this));
    this.fight.events.emit('begin', { who: this, move: 'finisher' });
  }

  /** `y`: the floor he stands on is the highest one below this. */
  revive(x: number, z: number, heading: number, y?: number): void {
    this.end();
    this.dead = this.away = this.bound = false;
    this.health = this.kind.health;
    this.posture = this.kind.posture;
    this.order = null;
    this.pause = this.counter = this.side = this.flinches = this.temper = 0;
    this.sinceHurt = this.sinceLoss = this.sinceHit = NEVER;
    this.hitBy = null;
    this.parryAge = NEVER;
    this.figure.down = false;
    this.stage = 0;
    this.mend.left = 0;
    this.prey = null;
    Object.assign(this.ward, { now: this.ward.most, gone: 0, since: NEVER });
    this.wants = null;
    this.eager = 'no';
    if (this.mover.stamina !== null) this.mover.stamina = STAMINA.most;
    this.mover.winded = false;
    this.mover.place(x, z, heading, y);
  }

  // --- Every step ---

  step(dt: number, time: number): void {
    if (this.away) return;
    for (const b of this.blades) {
      b.was[0].copy(b.edge[0]);
      b.was[1].copy(b.edge[1]);
    }
    if (this.pause > 0) {
      this.pause--;
      this.figure.step(dt, time, true);
      // Presses made during a hit are not lost.
      this.listen();
      return;
    }
    this.parryAge++;
    this.sinceTap++;
    this.sinceHurt++;
    this.sinceHit++;
    this.sinceLoss++;
    if (this.temper > 0) this.temper--;
    if (this.sinceHurt > 60) this.flinches = 0;
    if (this.counter > 0) this.counter--;
    if (this.side > 0) this.side--;
    if (this.comboLeft > 0 && --this.comboLeft === 0) this.combo = 0;
    if (!this.broken && !this.dead) this.posture = recover(this.posture, this.kind.posture, this.sinceLoss, this.covering, dt);
    if (this.mine) this.mendWard(dt);
    this.heal(dt);
    this.listen();
    this.archer?.step();
    if (this.act) this.perform(this.act, dt);
    this.figure.down = this.dead && (this.act?.frame ?? 0) > 24;
    const a = this.act;
    this.figure.whip = !a?.move ? 0 : a.frame > a.move.windup - 5 && a.frame <= a.move.windup + a.move.active + 2 || this.beat > 0 ? 1 : 0.25;
    this.figure.step(dt, time);
    this.trace();
    const { fell } = this.mover;
    // Falling on somebody is softer than falling on stone.
    if (this.mine && fell > MOVE.hurtFall && !this.pack?.charms.has('catPaw') && !this.dead && !this.act?.fatal) {
      const harm = Math.min(this.health - 1, (fell - MOVE.hurtFall) * MOVE.hurtPerMetre);
      this.health -= harm;
      this.sinceHurt = 0;
      this.fight.events.emit('fell', { who: this, health: harm });
    }
  }

  /** Follows the blade through the world. */
  private trace(): void {
    this.edges.forEach((e, i) => {
      const m = this.figure.skeleton.frames[e.bone]!;
      const { edge } = this.blades[i]!;
      edge[0].set(0, e.from, 0).applyMatrix4(m);
      edge[1].set(0, e.to, 0).applyMatrix4(m);
    });
  }

  /** Slow healing: what a salve still gives, and what a charm does out of danger. */
  private heal(dt: number): void {
    if (this.dead || !this.pack) return;
    const most = this.kind.health;
    if (this.mend.left > 0) {
      const n = Math.min(this.mend.left, this.mend.rate * dt);
      this.mend.left -= n;
      this.health = Math.min(most, this.health + n);
    }
    const c = CHARMS.mending;
    if (this.pack.charms.has('mending') && this.sinceHurt > c.after * 60 && !this.act) this.health = Math.min(most, this.health + c.perSecond * dt);
  }

  /** Reaches for another weapon, or puts this one away. */
  arm(arms: Arms): void {
    this.wants = null;
    this.eager = 'no';
    if (arms === this.arms) {
      this.pass.add('weapon1');
      return;
    }
    this.figure.arm(arms);
    this.fit();
    this.mover.pull(COMBAT.swap);
    this.combo = 0;
    for (const b of this.blades) this.trace(), b.was[0].copy(b.edge[0]), b.was[1].copy(b.edge[1]);
    this.fight.events.emit('swap', { who: this, arms });
  }

  /** Eats, drinks or binds a wound. */
  private take(): boolean {
    const n = this.pack?.ready;
    if (!n || this.health >= this.kind.health) return false;
    this.suffer('heal', ITEMS[n].frames, 0, 0, 0);
    this.act!.name = n;
    return true;
  }

  /** The one he could take by surprise from here: hanging under a window, or above somebody. */
  get quarry(): { who: Fighter; how: 'window' | 'above' } | null {
    const m = this.mover;
    if (this.act || this.prey) return null;
    const g = m.mode === 'hang' && !m.grip?.from ? m.grip : null;
    if (g?.hold.over === 'window') {
      const { hold: h } = g;
      const at = spotAt(g);
      for (const o of this.fight.foes(this)) {
        const [dx, dz] = [o.x - at.x, o.z - at.z];
        const deep = -(dx * h.nx + dz * h.nz);
        if (!o.aware && deep > 0 && deep < AMBUSH.deep && Math.abs(dx * h.nz - dz * h.nx) < AMBUSH.wide && Math.abs(h.y - 0.95 - o.mover.y) < 0.9) return { who: o, how: 'window' };
      }
      return null;
    }
    if (m.mode !== 'air' && m.mode !== 'ground' && !g) return null;
    let best: Fighter | null = null;
    let low: number = AMBUSH.far;
    for (const o of this.fight.foes(this)) {
      const down = m.y - o.mover.y;
      const d = Math.hypot(o.x - this.x, o.z - this.z);
      if (o.aware || down < AMBUSH.over || down > AMBUSH.high || d > low || d > 0.9 + down * 0.8) continue;
      if (!this.fight.place.open(m, o.mover)) continue;
      [low, best] = [d, o];
    }
    return best && { who: best, how: 'above' };
  }

  /** In the middle of it. Nobody looks up before it is too late. */
  get pouncing(): boolean {
    return !!this.prey || !!this.act?.fatal;
  }

  /** Carries out what `quarry` offered. */
  private pounce(): void {
    const p = this.prey!;
    const m = this.mover;
    const o = p.who;
    if (o.dead || o.away || p.left-- <= 0 || (this.act && !this.act.fatal)) {
      this.prey = null;
      return;
    }
    if (p.how === 'window') {
      if (m.mode !== 'ground' || this.act) return;
      this.prey = null;
      m.drawn = true;
      this.target = o;
      this.attack(WEAPONS[this.arms].silent, { fatal: true });
      return;
    }
    if (m.mode !== 'air') {
      this.prey = null;
      return;
    }
    // He steers his fall, and strikes just before he is there.
    const down = m.y - o.mover.y;
    const g = MOVE.gravity;
    const t = Math.max(0.05, (m.vy + Math.sqrt(Math.max(0, m.vy * m.vy + 2 * g * down))) / g);
    const [dx, dz] = [o.x - this.x, o.z - this.z];
    const d = Math.hypot(dx, dz) || 1e-3;
    const v = Math.min(AMBUSH.speed, Math.max(0, d - 0.75) / t);
    m.vx = (dx / d) * v;
    m.vz = (dz / d) * v;
    m.heading = wrap(m.heading + wrap(this.bearing(o) - m.heading) * 0.3);
    if (this.act) return;
    const move = MOVES[WEAPONS[this.arms].jumping]!;
    if (t * 60 > move.windup + 2) return;
    m.drawn = true;
    this.target = o;
    this.attack(WEAPONS[this.arms].jumping, { fatal: true });
    const a = this.act as Act | null;
    if (a?.move) {
      a.move = { ...a.move, radius: AMBUSH.reach };
      // However short the fall, the blade is there when he is.
      a.frame = Math.max(0, Math.round(move.windup - t * 60));
    }
  }

  /** What he may do now, given what he is in the middle of. */
  private listen(): void {
    if (this.dead || this.bound) return;
    if (this.prey) this.pounce();
    if (this.mine && !this.act && !this.prey && this.input.take !== REST_COMMAND.take) {
      const q = this.mover.mode === 'hang' || this.mover.mode === 'air' ? this.quarry : null;
      if (q && this.input.take('light')) {
        this.prey = { ...q, left: 150 };
        if (q.how === 'window') this.mover.slip();
        else if (this.mover.mode === 'hang') this.mover.letGo();
        return;
      }
    }
    const a = this.act;
    const m = this.mover;
    if (!this.mine) {
      const { order } = this;
      const chains = !!a && a.kind === 'attack' && a.frame >= a.move!.windup + a.move!.active + COMBAT.chain;
      if (order && this.pause === 0 && (!a || chains) && m.mode !== 'air') {
        this.order = null;
        this.attack(order.move, { wait: order.wait });
      }
      return;
    }
    if (this.pause > 0) return;
    const { input } = this;
    const after = a?.kind === 'attack' ? a.frame - a.move!.windup - a.move!.active : 0;
    const bounce = a?.bounced ? COMBAT.bounce : 0;
    const settled = !a?.move?.again || a.frame > a.move.again.at(-1)!.to;
    const free = !a || a.guarded;
    // A blow can be taken back until just before the blade falls. A skill has been paid for and cannot.
    const back = a?.move && (a.combo || a.name.endsWith('Heavy')) ? Math.max(COMBAT.regret, a.move.windup - COMBAT.falls) : COMBAT.regret;
    const cancel = free || (a.kind === 'attack' && a.name !== 'finisher' && a.name !== 'firstCut' && settled && (a.frame <= back || after > COMBAT.cancel + bounce * 0.5)) || (a.kind === 'flinch' && a.frame > 14);
    const chain = free || (a.kind === 'attack' && a.name !== 'finisher' && a.name !== 'firstCut' && settled && after > COMBAT.chain + bounce);
    // Pushing on ends the follow-through, so he never stands and waits for his own sword.
    if (a?.kind === 'attack' && chain && after > (a.move!.heavy ? COMBAT.walk.heavy : COMBAT.walk.light) + bounce && Math.hypot(this.input.x, this.input.z) > 0.4 && m.mode === 'act') this.end();
    const grounded = m.mode === 'ground' || m.mode === 'act' || m.mode === 'land';

    if (cancel && a && (m.stamina ?? 1) > 0 && !m.winded && grounded && input.take('dodge')) {
      this.end();
      this.pass.add('dodge');
      return;
    }
    if (cancel && grounded && input.take('block')) {
      if (!m.drawn) this.pass.add('weapon1');
      else {
        if (a && !a.guarded) this.end();
        if (this.parries) {
          this.parryAge = this.sinceTap > COMBAT.parry.again ? 0 : NEVER;
          this.sinceTap = 0;
        }
      }
    }
    // Changing the guard cuts a recovery short.
    if (a?.kind === 'attack' && chain && after > 0) {
      const g = m.guard;
      const order = ['high', 'middle', 'low'] as const;
      const i = order.indexOf(g);
      const want = input.take('guardTurn') ? (i + 1) % order.length : input.take('guardHigh') ? 0 : input.take('guardMiddle') ? 1 : input.take('guardLow') ? 2 : i;
      if (want !== i) {
        m.guard = order[want]!;
        // Flowing Guard: after a hit the combo carries on in the new guard.
        if (a.landed) this.fight.events.emit('flow', { who: this });
        else this.combo = 0;
        this.comboLeft = COMBAT.comboGap;
      }
    }
    if ((chain || !a) && (m.mode === 'ground' || m.mode === 'act') && this.pack && this.pack.items.smoke > 0 && input.take('smoke')) {
      if (a) this.end();
      m.drawn = true;
      return this.attack(WEAPONS[this.arms].smoke);
    }
    if (!a && m.mode === 'ground' && input.take('heal')) {
      if (this.take()) return;
      if (this.resolve >= COMBAT.heal.resolve && this.health < this.kind.health) return this.suffer('heal', COMBAT.heal.frames, 0, 0, 0);
    }
    // Hands are free in every gait, on the run, crouched and in the middle of a dash.
    if (m.mode !== 'climb' && m.mode !== 'hang') {
      this.heed(!!a);
      if (this.wants && (chain || !a) && m.hand !== 'sheathe') {
        // A combo that has landed flows on into the new weapon. Only a combo: one such blow does not open the way for the next.
        const { enter } = WEAPONS[this.wants];
        const flows = !!enter && this.wants !== this.arms && a?.kind === 'attack' && a.combo > 0 && a.landed && m.mode === 'act';
        if (a) this.end();
        this.arm(this.wants);
        if (!flows) return;
        m.drawn = true;
        this.fight.events.emit('flow', { who: this });
        this.attack(enter);
        this.combo = 1;
        this.comboLeft = total(MOVES[enter]!) + COMBAT.comboGap;
        return;
      }
    }
    const w = WEAPONS[this.arms];
    if (chain && grounded && m.drawn) {
      for (const [i, key] of (['skill1', 'skill2', 'skill3'] as const).entries()) {
        const skill = w.skills[i]!;
        if (this.resolve < skill.resolve || !input.take(key)) continue;
        this.resolve -= skill.resolve;
        this.fight.events.emit('skill', { who: this, name: skill.name });
        return this.attack(skill.move);
      }
      if (!m.winded && input.take('heavy')) {
        m.spend(STAMINA.heavy);
        return this.attack(w.heavy(m.guard));
      }
    }
    if (a && a.kind !== 'attack') this.eager = 'no';
    // The weapon is still on its way out: the blow follows as soon as he has it.
    if (m.drawn && m.hand === 'draw' && (this.arms === 'bow' || m.handFrame > 6) && input.take('light')) this.eager = 'yes';
    this.stale = m.hand === 'draw' ? 0 : this.stale + 1;
    // Kept back by a dash or a wall it is forgotten, or he would strike long after.
    if (this.eager === 'yes' && this.stale > 6) this.eager = 'no';
    if (this.arms === 'bow' && m.drawn && m.hand === 'none' && chain && (grounded || m.mode === 'air') && this.strikes()) {
      // Somebody helpless within arm's reach gets the blade, everybody else an arrow.
      const by = (o: Fighter): boolean => this.reach(o) < COMBAT.unseen.reach && Math.abs(wrap(this.bearing(o) - m.heading)) < 1.5;
      if (grounded && this.fight.foes(this).some((o) => by(o) && (!o.aware || (o.broken && o.act!.name !== 'spent') || this.counter > 0))) return this.light(a);
      if (a) this.end();
      return this.archer!.press();
    }
    if (m.mode === 'air' && !a && m.drawn && this.strikes()) return this.attack(w.jumping);
    if ((chain || (this.side > 0 && m.mode === 'dodge' && m.frame > 6)) && (grounded || this.side > 0) && m.mode !== 'climb' && m.mode !== 'hang' && this.strikes()) this.light(a);
  }

  /** Listens which weapon he should take, also in the middle of a blow. It changes hands when the blow lets it. */
  private heed(busy: boolean): void {
    const { input } = this;
    const mine = this.pack?.arms ?? ARMS;
    for (const w of ARMS) if (input.take(weaponKey(w)) && mine.includes(w)) this.wants = busy && w === this.arms ? null : w;
    // The mouse wheel goes round through all he carries.
    const by = input.take('nextWeapon') ? 1 : input.take('lastWeapon') ? -1 : 0;
    if (!by) return;
    if (mine.length > 1) {
      const next = mine[(mine.indexOf(this.wants ?? this.arms) + by + mine.length) % mine.length]!;
      this.wants = next === this.arms ? null : next;
    }
    // With nothing to change to it only draws.
    else if (!this.mover.drawn) this.wants = this.arms;
  }

  /** The strike key, now or while his hand was still busy. */
  private strikes(): boolean {
    const { eager } = this;
    if (eager !== 'no' && this.mover.hand !== 'draw') {
      this.eager = 'no';
      if (eager === 'yes' || this.input.held?.('light')) return true;
    }
    return this.input.take('light');
  }

  private light(a: Act | null): void {
    const m = this.mover;
    const w = WEAPONS[this.arms];
    const foes = this.fight.foes(this);
    // Someone who has not noticed him, close by and in front: quietly.
    const blind = foes.filter((o) => !o.aware && this.reach(o) < COMBAT.unseen.reach && Math.abs(wrap(this.bearing(o) - m.heading)) < 1.5).sort((p, q) => this.reach(p) - this.reach(q))[0];
    if (blind && !m.running) {
      m.drawn = true;
      this.target = blind;
      return this.attack(w.silent);
    }
    if (this.arms === 'bow' && !m.drawn) {
      m.pull(COMBAT.swap);
      this.eager = 'held';
      return;
    }
    if (!m.drawn || m.hand === 'draw') {
      if (m.drawn && m.handFrame > 6) return;
      const near = foes.some((o) => this.reach(o) < COMBAT.assist.reach + 0.6);
      // Nobody in reach: he draws without breaking his step. On the run he cuts out of the run.
      if (!m.drawn && !near && (m.crouched || m.speed > 0.4 || m.mode !== 'ground')) return m.pull(MOVE.draw);
      m.drawn = true;
      if (m.running && m.speed > 3.4) return this.attack(w.running);
      return this.attack(w.draw);
    }
    const weak = foes.find((o) => o.broken && this.reach(o) < COMBAT.finishReach && Math.abs(wrap(this.bearing(o) - m.heading)) < 1.6);
    if (weak?.finishable) return this.finish(weak);
    if (weak && weak.act!.name !== 'spent' && !weak.stunned) return this.attack(w.counter, { crit: true });
    if (this.counter > 0) return this.attack(w.counter);
    if (this.side > 0) return this.attack(w.side);
    if (m.running && m.speed > 3.4) return this.attack(w.running);
    this.combo = this.comboLeft > 0 || (a?.kind === 'attack' && a.combo > 0) ? (this.combo % w.combo) + 1 : 1;
    this.attack(w.light(m.guard, this.combo), { combo: this.combo });
  }

  private perform(a: Act, dt: number): void {
    const m = this.mover;
    const { drive } = m;
    if (m.mode === 'ground' || m.mode === 'land') m.hold(this.mine && a.kind === 'attack' && a.name !== 'finisher');
    drive.x = drive.z = 0;
    const move = a.move;
    if (!move) {
      a.frame++;
      // A shove spends itself in the first third of a second.
      const span = 13;
      if (a.push > 0 && a.frame <= span) {
        const v = (a.push * (smooth(0, 1, a.frame / span) - smooth(0, 1, (a.frame - 1) / span))) / dt;
        drive.x = a.x * v;
        drive.z = a.z * v;
        const left = a.push * (1 - smooth(0, 1, a.frame / span));
        this.lead(a.x * left, a.z * left);
      } else this.lead(0, 0);
      if (a.kind === 'heal') {
        const item = a.name in ITEMS ? ITEMS[a.name as ItemName] : null;
        if (item && a.frame === item.at && this.pack!.use(a.name as ItemName)) {
          this.health = Math.min(this.kind.health, this.health + item.health);
          if (item.over) this.mend = { left: item.over.health, rate: item.over.health / item.over.seconds };
          if (item.stamina && m.stamina !== null) {
            m.stamina = Math.min(STAMINA.most, m.stamina + item.stamina);
            m.winded = false;
          }
          this.fight.events.emit('heal', { who: this, item: a.name as ItemName });
        } else if (!item && a.frame === COMBAT.heal.at) {
          this.resolve -= COMBAT.heal.resolve;
          this.health = Math.min(this.kind.health, this.health + COMBAT.heal.health);
          this.fight.events.emit('heal', { who: this, item: null });
        }
      }
      if (a.frame >= a.frames) {
        if (this.dead || a.kind === 'await') a.frame = a.frames;
        else {
          if (a.kind === 'stagger' && a.name !== 'stunned') this.posture = this.kind.posture;
          // A boss who was made a fool of does not wait to answer.
          if (a.name === 'stunned' && this.kind.phases) this.temper = COMBAT.temper.frames;
          this.end();
        }
      }
      return;
    }

    const w = move.windup;
    const last = w + move.active;
    // A held heavy attack gathers strength at the top of its wind-up.
    if (this.mine && a.name.endsWith('Heavy') && a.frame === COMBAT.charge.hold) {
      if (this.input.held?.('heavy') && a.charge < COMBAT.charge.longest) {
        a.charge++;
        if (a.charge + COMBAT.charge.hold === COMBAT.charge.from) this.fight.events.emit('charged', { who: this });
      } else if (a.charge + COMBAT.charge.hold >= COMBAT.charge.from) {
        const big = MOVES[a.name.replace('Heavy', 'Charged')]!;
        a.move = big;
        a.frames = total(big);
        a.frame = COMBAT.charge.from;
        a.charge = 0;
      } else {
        a.charge = 0;
        a.frame++;
      }
    } else if (a.wait > 0 && a.frame === Math.max(1, w - (move.warn ?? 12) - 1)) a.wait--;
    else a.frame++;
    const f = a.frame;
    if (move.warn && f === w - move.warn && !a.wait) this.fight.events.emit('tell', { who: this, tell: move.tell });
    if (f === w && !a.wait) this.fight.events.emit('swing', { who: this, move: a.name });
    if (move.smoke && f === w && this.pack?.use('smoke')) this.fight.smoke(this);
    if (move.shoot && f === w && !a.wait) {
      if (this.archer) this.archer.volley(move.shoot);
      else if (a.target) this.fight.arrows.fire(this, move, a.target);
    }
    if (move.again?.some((g) => g.from === f)) {
      a.struck.clear();
      this.fight.events.emit('swing', { who: this, move: a.name });
    }

    // Aim: follows the target until just before the blow, so stepping aside works.
    const t = a.target && (!a.target.dead || a.name === 'finisher') ? a.target : null;
    const lock = this.mine ? w - 1 : w - 7;
    if (t && !a.spot && !this.fight.trial.follows && move.tell === 'red' && !move.shoot && f > w - (move.warn ?? 0) && f < w && (t.mover.mode === 'dodge' || t.mover.mode === 'roll')) a.spot = { x: t.x, z: t.z };
    if (t && f <= lock && !move.through && !a.spot) a.aim = this.bearing(t);
    if (t && move.through && f <= 2) a.aim = this.bearing(t);
    if (move.shoot && f <= w) this.slope(a, t);
    drive.face = a.aim;
    drive.turn = this.mine ? 22 : 9;
    if (move.through && move.again && f > last + 4) {
      drive.face = t ? this.bearing(t) : a.aim + Math.PI;
      drive.turn = 24;
    }
    if (move.spin && f > w && f <= last) {
      drive.face = null;
      m.heading = wrap(m.heading + (Math.PI * 2) / move.active);
    }
    this.travel(a, move, f, dt, t);
    if (f >= a.frames) {
      if (a.combo) this.comboLeft = COMBAT.comboGap;
      this.end();
    } else if (a.combo && f === last) this.comboLeft = COMBAT.comboGap + move.recovery;
  }

  /** Points a shot at whom it is meant for, up or down as well. */
  private slope(a: Act, t: Fighter | null): void {
    if (this.archer) {
      a.aim = this.archer.heading;
      a.pitch = this.archer.view.pitch;
    } else if (t && !SHOTS[a.move!.shoot!].lob) {
      const [p, q] = [Arrows.chest(this), Arrows.chest(t)];
      a.pitch += (clamp(Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z)), -1, 1) - a.pitch) * 0.2;
    }
  }

  /** The step that carries an attack to its target. */
  private travel(a: Act, move: Move, f: number, dt: number, t: Fighter | null): void {
    const m = this.mover;
    const last = move.windup + move.active;
    if (a.name === 'finisher') {
      // Close in to the exact distance both bodies were posed for.
      if (t && f <= 12) {
        const d = this.reach(t) - COMBAT.finishGap;
        this.push(a.aim, (d * 0.3) / dt);
      }
      this.lead(0, 0);
      return;
    }
    if (move.out === 'air') {
      if (t && f === 2) {
        // He drifts toward the one he strikes at.
        const v = clamp((this.reach(t) - move.ideal) / 0.32, Math.min(m.speed, 1.5), 4.6);
        m.vx = Math.sin(a.aim) * v;
        m.vz = Math.cos(a.aim) * v;
      }
      this.lead(0, 0);
      return;
    }
    if (move.leap) {
      // A small step back, then up and over.
      const up = move.windup + 4 - Math.round(move.leap * 8);
      if (f < up) {
        const n = up - 1;
        const v = (1.15 * (smooth(0, 1, f / n) - smooth(0, 1, (f - 1) / n))) / dt;
        this.push(a.aim, -v);
        const left = -1.15 * (1 - smooth(0, 1, f / n));
        this.lead(Math.sin(a.aim) * left, Math.cos(a.aim) * left);
      } else if (f === up && m.mode === 'act') {
        const d = clamp(a.spot ? Math.hypot(a.spot.x - this.x, a.spot.z - this.z) - move.ideal : t ? this.reach(t) - move.ideal : 1.6, 0.2, move.step);
        const time = move.leap / 7.5;
        m.leap(move.leap, (Math.sin(a.aim) * d) / time, (Math.cos(a.aim) * d) / time);
      }
      return;
    }
    if (move.through && move.again && t && f > move.again[0]!.from - 9) {
      // Turned round, he steps back in for the second cut.
      const gap = this.reach(t) - 1;
      this.push(this.bearing(t), f <= move.again[0]!.from ? (clamp(gap, -0.2, 0.9) * 0.24) / dt : 0);
      this.lead(0, 0);
      return;
    }
    const from = move.out === 'run' ? 0 : move.through ? Math.max(0, move.windup - 3) : Math.max(0, move.windup - (move.step > 1.6 ? 13 : 8));
    if (f <= from + 1) {
      const d = a.spot ? Math.hypot(a.spot.x - this.x, a.spot.z - this.z) : t ? this.reach(t) : Infinity;
      const want = t ? (move.through ? d + move.through : d - move.ideal - Math.max(0, m.drift(a.aim))) : Math.min(0.35 + move.step * 0.35, move.step);
      a.travel = clamp(want, t ? 0 : 0.2, move.step);
      if (move.through && t && d > move.step - move.through) a.travel = move.step;
    }
    m.drive.ghost = !!move.through && f >= from && f <= last;
    const s = (x: number): number => smooth(0, 1, (x - from) / (last - from));
    if (f > from && f <= last) this.push(a.aim, (a.travel * (s(f) - s(f - 1))) / dt);
    const left = f <= last ? a.travel * (1 - s(f)) : 0;
    this.lead(Math.sin(a.aim) * left, Math.cos(a.aim) * left);
  }

  private push(angle: number, v: number): void {
    this.mover.drive.x = Math.sin(angle) * v;
    this.mover.drive.z = Math.cos(angle) * v;
  }

  private lead(x: number, z: number): void {
    if (!this.part) return;
    this.part.lead.x = x;
    this.part.lead.z = z;
  }
}
