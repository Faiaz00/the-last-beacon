import { smooth } from '../core/math';
import { Bone } from '../actors/skeleton';
import * as THREE from 'three';
import type { Actor } from '../actors/actor';
import type { Blow, Fight } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import type { Missile } from '../combat/arrows';
import { QUIVER, SHOTS } from '../content/bow';
import { SMOKE } from '../content/items';
import type { Tell } from '../content/moves';
import type { CameraRig } from '../camera/rig';
import { Rng } from '../core/rng';
import { Billows } from '../world/billows';
import { Bursts } from '../world/bursts';
import { code, codes } from '../world/letters';
import type { World } from '../world/scene';

type Rgb = readonly [number, number, number];
const SPARK: Rgb = [3.4, 1.9, 0.6];
const WHITE: Rgb = [3.4, 3.2, 2.7];
const EMBER: Rgb = [2.6, 0.75, 0.18];
const INK: Rgb = [0.75, 0.06, 0.05];
const STEEL: Rgb = [1.7, 1.8, 1.95];
const GOLD: Rgb = [3.0, 1.7, 0.4];
const MARK: Rgb = [3.0, 2.6, 0.12];
const ALARM: Rgb = [2.1, 0.015, 0.01];
const JADE: Rgb = [0.7, 2.0, 1.0];
const FOAM: Rgb = [0.75, 0.85, 0.95];

const HOT = codes("*+'\\/x");
const FLAME = codes("^*'(){");
const DRIP = codes(",;'*:\"%");
const DUST = codes('.,:;~');
const DROP = codes("'\"o.,:");
const SHARD = codes('#%&=<>/');
const [DASH, RING, STAR, GLOW, HEAD, FEATHER, CROSS] = codes('-o*+>=x') as [number, number, number, number, number, number, number];
const CLAY: Rgb = [0.75, 0.34, 0.17];
const STONE: Rgb = [0.62, 0.6, 0.56];
const SHAFT: Rgb = [0.95, 0.74, 0.46];
const DOWN: Rgb = [1.0, 0.93, 0.82];
const FIRE: readonly Rgb[] = [[3.2, 1.9, 0.5], [3.0, 1.0, 0.2], [2.2, 0.4, 0.08]];

/** Everything a blow throws into the air, and the push it gives the view. Never feeds back into the fight. */
export class Effects {
  readonly bursts: Bursts;
  private readonly billows: Billows;
  private readonly rng = new Rng(4242);
  private readonly p = new THREE.Vector3();
  private readonly ground: Rgb;
  private readonly offs: (() => void)[] = [];

  constructor(private readonly world: World, private readonly fight: Fight, private readonly rig: CameraRig, big: THREE.Texture) {
    this.bursts = new Bursts(big, world.list);
    this.billows = new Billows(world.list);
    const c = new THREE.Color(world.def.terrain.colors.path);
    this.ground = [c.r * 1.5 + 0.05, c.g * 1.5 + 0.05, c.b * 1.5 + 0.05];
    const { events } = fight;
    this.offs.push(
      events.on('blow', (b) => this.blow(b)),
      events.on('tell', ({ who, tell }) => {
        const tip = who.edge[1];
        if (tell === 'white') return this.put(tip, STAR, STEEL, 0.12, 0.12);
        if (tell === 'gold' && !fight.player.parries) return this.put(tip, STAR, STEEL, 0.12, 0.12);
        const color = tell === 'gold' ? MARK : ALARM;
        this.put(tip, STAR, color, 0.16, 0.2);
        this.throw(tip, 10, color, HOT, 1.8, 0.26, 0.055);
      }),
      events.on('broken', ({ who }) => {
        const at = this.chest(who);
        this.throw(at, 34, GOLD, SHARD, 4.6, 0.75, 0.085, { gravity: 7, up: 1.4 });
        this.ring(at, GOLD, 1.5);
        this.rig.kick(0, 0.5, 0, 60);
      }),
      events.on('riposte', ({ who, by, perfect }) => {
        // His own blow runs back up the blade and into him.
        const [a, b] = [this.chest(by), this.chest(who)];
        const n = perfect ? 26 : 14;
        for (let i = 0; i < n; i++) {
          const p = new THREE.Vector3().lerpVectors(a, b, 0.25 + (0.75 * i) / n);
          this.put(p, STAR, perfect ? WHITE : GOLD, 0.12 + 0.16 * (i / n), 0.12 + 0.2 * (i / n));
        }
        this.throw(b, perfect ? 40 : 22, INK, DRIP, 3.6, 0.7, 0.075, { gravity: 8, up: 1, lit: true });
        this.throw(b, perfect ? 26 : 12, perfect ? WHITE : GOLD, HOT, 5, 0.35, 0.07, { along: true });
      }),
      events.on('shattered', ({ who }) => {
        // Splinters of steel fly off his blade.
        const [near, far] = who.edge;
        for (let i = 0; i < 5; i++) this.throw(this.p.lerpVectors(near, far, i / 4).clone(), 9, i % 2 ? STEEL : EMBER, SHARD, 4, 0.8, 0.075, { gravity: 8, up: 1.2 });
        this.ring(this.feet(who), EMBER, 1.6);
        this.rig.kick(0, 1, 0, 80);
      }),
      events.on('dead', ({ who }) => {
        const at = this.chest(who);
        this.throw(at, 30, INK, DRIP, 2.4, 1.0, 0.075, { gravity: 5, up: 1.6, lit: true });
      }),
      events.on('charged', ({ who }) => this.throw(who.edge[1], 14, GOLD, HOT, 1.8, 0.35, 0.07)),
      events.on('flow', ({ who }) => this.throw(who.edge[1], 10, WHITE, HOT, 1.4, 0.3, 0.06)),
      events.on('skill', ({ who }) => {
        this.ring(this.feet(who), who.team ? ([3, 0.5, 0.3] as const) : WHITE, 1.6);
        this.rig.kick(0, 0, 0, 40);
      }),
      events.on('heal', ({ who }) => {
        const at = this.feet(who);
        for (let i = 0; i < 24; i++) {
          const a = this.rng.range(0, 6.28);
          const r = this.rng.range(0.25, 0.5);
          this.bursts.add({ x: at.x + Math.cos(a) * r, y: at.y + this.rng.range(0.1, 1.2), z: at.z + Math.sin(a) * r, vy: this.rng.range(0.5, 1.2), life: this.rng.range(0.6, 1.2), code: GLOW, color: JADE, size: 0.07, glow: true, delay: this.rng.range(0, 0.3) }, world.time);
        }
      }),
      events.on('loose', ({ who, missile: m }) => {
        // The string hums.
        const n = m.kind === 'gate' ? 26 : 7;
        this.throw(m.at, n, m.kind === 'gate' || m.kind === 'goose' ? GOLD : STEEL, HOT, m.kind === 'gate' ? 4 : 1.6, 0.22, 0.05);
        if (m.kind === 'gate') this.ring(m.at, WHITE, 1.2);
        if (who.team === 0) this.rig.kick(-m.way.x * 0.3 * m.pull, 0, -m.way.z * 0.3 * m.pull, 10 + 24 * m.pull);
      }),
      events.on('stuck', ({ missile: m, body }) => {
        if (!body) this.throw(m.at, 9, this.ground, SHARD, 1.7, 0.45, 0.05, { gravity: 6, lit: true, way: m.way.clone().negate() });
      }),
      events.on('burst', ({ at, reach, fire }) => {
        this.throw(at, 34, fire ? CLAY : STONE, SHARD, 6, 0.8, 0.09, { gravity: 9, up: 2, lit: true });
        if (fire) for (const c of FIRE) this.throw(at, 26, c, FLAME, 4.6, 0.6, 0.11, { gravity: -1.5, up: 1.6 });
        this.ring(new THREE.Vector3(at.x, at.y + 0.1, at.z), fire ? EMBER : STONE, reach);
        const d = this.rig.camera.position.distanceTo(at);
        this.rig.kick(0, 2.2 / (1 + d * 0.25), 0, 60 / (1 + d * 0.3));
      }),
      events.on('smoke', ({ at, reach }) => {
        // First it bursts outward, then it hangs and turns over until it is thin.
        this.throw(new THREE.Vector3(at.x, at.y + 0.2, at.z), 24, SPARK, HOT, 5, 0.35, 0.08, { up: 1.5 });
        this.billows.add(at, reach, SMOKE.frames / 60, this.rng, this.world.time);
        this.rig.kick(0, 0.7, 0, 30);
      }),
      events.on('burn', ({ who }) => this.throw(this.chest(who), 10, FIRE[1]!, FLAME, 1.4, 0.5, 0.08, { gravity: -2, up: 1 })),
      events.on('gather', ({ at, n }) => {
        const m = this.fight.player.mover;
        for (let i = 0; i < 4 + n * 2; i++) this.bursts.add({ x: at.x, y: at.y, z: at.z, vx: (m.x - at.x) * 2, vy: (m.y + 1.3 - at.y) * 2 + this.rng.range(-0.6, 0.9), vz: (m.z - at.z) * 2, life: 0.45, code: i % 3 ? DASH : GLOW, color: DOWN, size: 0.08, glow: true, how: i % 3 ? 'along' : 'spin', delay: i * 0.02 }, this.world.time);
      }),
      events.on('phase', ({ who }) => {
        const at = this.chest(who);
        this.throw(at, 60, EMBER, HOT, 6, 0.9, 0.09, { gravity: 2, up: 1.5 });
        for (const r of [1.4, 2.4, 3.4]) this.ring(this.feet(who), EMBER, r);
        this.rig.kick(0, 1.4, 0, 90);
      }),
    );
  }

  dispose(): void {
    for (const off of this.offs) off();
  }

  /** The great asterisk over a man about to strike, drawn anew for every picture so it stays with him. */
  flare(at: THREE.Vector3, tell: Tell, size: number): void {
    // A dark one behind it keeps it clear in front of red leaves and bright sky.
    this.bursts.hold({ x: at.x, y: at.y - size * 0.02, z: at.z, code: STAR, color: [0, 0, 0], size: size * 1.3, glow: true });
    this.bursts.hold({ x: at.x, y: at.y, z: at.z, code: STAR, color: tell === 'gold' ? MARK : ALARM, size, glow: true });
  }

  /** Everything that flies or sticks somewhere, drawn anew for every picture. */
  flying(): void {
    const { bursts, fight, world } = this;
    this.billows.step(world.time);
    const { all } = fight.arrows;
    const eye = this.rig.camera.position;
    const near = all.length > 34 ? [...all].sort((a, b) => Number(b.state === 'fly') - Number(a.state === 'fly') || a.at.distanceToSquared(eye) - b.at.distanceToSquared(eye)).slice(0, 34) : all;
    // The stone in a captain's hand, before it flies.
    for (const f of fight.fighters) {
      const move = f.act?.move;
      if (f.away || !move?.shoot || !SHOTS[move.shoot].left || f.act!.frame < move.windup * 0.3 || f.act!.frame > move.windup) continue;
      const p = new THREE.Vector3().setFromMatrixPosition(f.figure.skeleton.frames[Bone.handL]!);
      // Before the hand and a little over it, clear of what he wears on that arm.
      this.stone(p.x + Math.sin(f.mover.heading) * 0.34, p.y + 0.2, p.z + Math.cos(f.mover.heading) * 0.34, 0);
    }
    for (const m of near) {
      const shot = SHOTS[m.kind];
      const foe = m.from.team === 1;
      if (shot.lob) {
        this.pot(m, shot.burst!.reach);
        continue;
      }
      const on = m.state === 'fly';
      const turns = m.tell === 'gold' && fight.player.parries;
      const hot = on && (turns || m.tell === 'red' || shot.ink === 'gold');
      const tip: Rgb = !on ? STEEL : turns ? MARK : m.tell === 'red' ? ALARM : shot.ink === 'gold' ? GOLD : WHITE;
      const d = m.at.distanceTo(eye);
      // Far away it is drawn larger, or nobody would see it coming.
      const k = on ? 1 + Math.min(1.6, d * (foe ? 0.07 : 0.04)) : 1;
      const long = m.body ? 0.55 : 0.78;
      for (let i = 0; i < 6; i++) {
        const back = (i / 5) * long * k;
        const code = i === 0 ? HEAD : i > 3 ? FEATHER : DASH;
        if (i === 0 && !on) continue;
        bursts.hold({ x: m.at.x - m.way.x * back, y: m.at.y - m.way.y * back, z: m.at.z - m.way.z * back, vx: m.way.x, vy: m.way.y, vz: m.way.z, code, color: i === 0 ? tip : i > 3 ? DOWN : hot ? tip : SHAFT, size: (i === 0 ? 0.2 : i > 3 ? 0.15 : 0.13) * k, glow: on, how: 'stay' });
      }
      // What can be taken back twinkles now and then.
      if (m.state === 'still' && !(m.body && !m.body.who.dead) && fight.player.pack?.found.has('bow') && fight.player.pack.arrows < QUIVER.most && Math.sin(world.time * 3 + m.id * 2.1) > 0.3) bursts.hold({ x: m.at.x - m.way.x * long, y: m.at.y - m.way.y * long + 0.05, z: m.at.z - m.way.z * long, code: STAR, color: GOLD, size: 0.17, glow: true });
    }
  }

  private stone(x: number, y: number, z: number, age: number): void {
    // Small letters on a ball that turns. The side to the light is pale, so it looks round.
    for (let i = 0; i < 26; i++) {
      const up = 1 - (2 * (i + 0.5)) / 26;
      const [flat, turn] = [Math.sqrt(1 - up * up), i * 2.4 + age * 7];
      const [dx, dy, dz] = [Math.sin(turn) * flat, up, Math.cos(turn) * flat];
      const lit = 0.55 + 0.5 * Math.max(0, dy * 0.8 + dx * 0.4);
      this.bursts.hold({ x: x + dx * 0.17, y: y + dy * 0.15, z: z + dz * 0.17, code: code('#%@8'[i % 4]!), color: [STONE[0] * lit, STONE[1] * lit, STONE[2] * lit], size: 0.13 });
    }
  }

  /** A pot of fire on its way, and the place on the ground where it will come down. */
  private pot(m: Missile, reach: number): void {
    if (m.state !== 'fly') return;
    const { bursts } = this;
    const { at, land } = m;
    if (!SHOTS[m.kind].burst!.fire) this.stone(at.x, at.y, at.z, m.age);
    else for (const [dx, dy, c, s] of [[0, 0, RING, 0.34], [0.03, 0.02, RING, 0.22], [0, 0.16, STAR, 0.2]] as const) bursts.hold({ x: at.x + dx, y: at.y + dy, z: at.z, code: c, color: c === STAR ? FIRE[0]! : CLAY, size: s, glow: c === STAR, spin: m.age * 9 });
    if (!land) return;
    const t = Math.min(1, m.age / m.flight);
    const y = land.y + 0.07;
    for (const [r, n, c, s] of [[reach, 30, CROSS, 0.17], [reach * (1 - t) + 0.12, 16, RING, 0.13]] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + this.world.time * (c === CROSS ? 0.8 : -2);
        bursts.hold({ x: land.x + Math.sin(a) * r, y, z: land.z + Math.cos(a) * r, code: c, color: ALARM, size: s, glow: true });
      }
    }
  }

  /** Stars that go round the head of everyone who is stunned. They go out one after another until he is himself again. */
  dizzy(): void {
    const { time } = this.world;
    for (const f of this.fight.fighters) {
      if (!f.stunned || f.dead || f.away) continue;
      const { frame, frames } = f.act!;
      const head = this.p.setFromMatrixPosition(f.figure.skeleton.frames[Bone.head]!);
      const out = smooth(4, 16, frame);
      const [n, tail] = [5, 3];
      const left = Math.min(n, (1 - frame / frames) * (n + 0.4));
      for (let i = 0; i < n; i++) {
        const size = Math.min(1, Math.max(0, left - i) * 3);
        if (size <= 0) continue;
        for (let k = tail; k >= 0; k--) {
          const a = (i / n) * Math.PI * 2 + time * 5.2 - k * 0.17;
          const r = 0.36 * out;
          const y = head.y + 0.3 + 0.07 * Math.sin(a * 2 + 1) + 0.04 * Math.sin(time * 7);
          this.bursts.hold({ x: head.x + Math.sin(a) * r, y, z: head.z + Math.cos(a) * r, code: k ? GLOW : STAR, color: k ? GOLD : MARK, size: (k ? 0.05 - 0.01 * k : 0.15) * size, glow: true });
        }
      }
    }
  }

  private chest(f: Fighter): THREE.Vector3 {
    return new THREE.Vector3(f.x, f.mover.y + 1.2 * f.figure.manner.scale, f.z);
  }
  private feet(f: Fighter): THREE.Vector3 {
    return new THREE.Vector3(f.x, f.mover.y + 0.08, f.z);
  }

  private put(at: THREE.Vector3, code: number, color: Rgb, size: number, life: number): void {
    // Right in front of the lens a spark stays a spark.
    const most = this.rig.camera.position.distanceTo(at) * 0.09;
    this.bursts.add({ x: at.x, y: at.y, z: at.z, life, code, color, size: Math.min(size, most), glow: true, spin: 2 }, this.world.time);
  }

  /** Letters flying off in all directions, or mostly along one. */
  private throw(at: THREE.Vector3, n: number, color: Rgb, letters: number[], speed: number, life: number, size: number, o: { way?: THREE.Vector3; gravity?: number; up?: number; lit?: boolean; along?: boolean } = {}): void {
    const { rng } = this;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.283);
      const y = rng.range(-0.7, 1);
      const r = Math.sqrt(1 - Math.min(1, y * y));
      const v = speed * rng.range(0.35, 1);
      const w = o.way;
      this.bursts.add({
        x: at.x, y: at.y, z: at.z,
        vx: (Math.cos(a) * r + (w?.x ?? 0) * 1.6) * v, vy: (y + (w?.y ?? 0) * 1.6) * v + (o.up ?? 0), vz: (Math.sin(a) * r + (w?.z ?? 0) * 1.6) * v,
        life: life * rng.range(0.5, 1.1), code: rng.pick(letters), color, size: size * rng.range(0.75, 1.35),
        drag: 3.2, gravity: o.gravity ?? 6, glow: !o.lit, how: o.along ? 'along' : 'spin', spin: rng.range(-3, 3),
      }, this.world.time);
    }
  }

  /** A ring of letters running outward along the ground or through the air. */
  private ring(at: THREE.Vector3, color: Rgb, reach: number): void {
    const n = Math.round(18 + reach * 10);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      this.bursts.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * reach * 6, vz: Math.sin(a) * reach * 6, life: 0.36, code: RING, color, size: 0.07, drag: 6, glow: true }, this.world.time);
    }
  }

  private blow(b: Blow): void {
    const { at, way, outcome, to, from, heavy } = b;
    const mine = to.team === 0;
    const push = (k: number, punch = 0): void => this.rig.kick(way.x * k, way.y * k * 0.7, way.z * k, punch);
    if (outcome === 'hit') {
      const n = b.crit || b.unseen ? 46 : heavy ? 34 : 18;
      if (b.head) this.throw(at, 18, GOLD, HOT, 5.5, 0.4, 0.08, { along: true });
      // His armour kept most of it: grey splinters instead of a wound.
      const kept = b.dulled ?? 0;
      if (kept > 0.2) this.throw(at, 8 + Math.round(20 * kept), STEEL, SHARD, 3.4, 0.5, 0.075, { way, gravity: 9, up: 0.8 });
      this.throw(at, Math.round(n * (1 - kept)), INK, DRIP, heavy ? 4.2 : 3, 0.7, 0.07, { way, gravity: 8, lit: true });
      this.throw(at, heavy ? 12 : 6, WHITE, HOT, 5, 0.18, 0.06, { way, along: true });
      this.put(at, STAR, WHITE, heavy ? 0.42 : 0.28, 0.1);
      push(mine ? 2.1 : heavy ? 1.6 : 0.8, heavy ? 70 : 26);
    } else if (outcome === 'block') {
      // Steel on steel: sparks run down both blades.
      this.throw(at, heavy ? 26 : 16, SPARK, HOT, 3.8, 0.34, 0.055, { way, along: true });
      this.throw(at, 6, WHITE, HOT, 1.6, 0.16, 0.05, { up: 0.6 });
      this.put(at, STAR, SPARK, 0.24, 0.08);
      push(heavy ? 1.3 : 0.6);
    } else if (outcome === 'parry') {
      this.throw(at, 26, SPARK, HOT, 5.4, 0.42, 0.06, { along: true, up: 0.8 });
      this.put(at, STAR, SPARK, 0.4, 0.12);
      push(0.8, 34);
    } else if (outcome === 'perfect') {
      this.throw(at, 54, WHITE, HOT, 7.2, 0.6, 0.065, { along: true, up: 1 });
      this.throw(at, 20, GOLD, HOT, 3.5, 0.9, 0.06, { up: 1.2 });
      this.ring(at, WHITE, 1.9);
      this.put(at, STAR, WHITE, 0.75, 0.16);
      push(1.4, 95);
    } else if (outcome === 'perfectDodge') {
      this.ring(this.feet(to), STEEL, 1.3);
      this.rig.kick(0, 0, 0, 46);
    }
    if (from.team === 0 && outcome !== 'hit' && outcome !== 'block') push(0.4);
  }

  /** Once per simulation step: blades cut letters into the air, feet raise dust or water. */
  step(): void {
    const { world, fight, rng, bursts } = this;
    const { time } = world;
    for (const m of fight.arrows.all) {
      if (m.state !== 'fly') continue;
      const { ink, lob } = SHOTS[m.kind];
      if (lob) {
        if (SHOTS[m.kind].burst!.fire) bursts.add({ x: m.at.x, y: m.at.y + 0.15, z: m.at.z, vx: rng.range(-0.4, 0.4), vy: rng.range(0, 0.8), vz: rng.range(-0.4, 0.4), life: 0.5, code: rng.pick(HOT), color: rng.pick(FIRE), size: 0.08, glow: true, drag: 1 }, time);
        continue;
      }
      const color: Rgb = m.tell === 'gold' && fight.player.parries ? [1.6, 1.3, 0.1] : m.tell === 'red' ? [1.5, 0.02, 0.01] : ink === 'gold' ? GOLD : [0.9, 0.95, 1.05];
      for (let i = 0; i < 3; i++) {
        const k = (i + rng.next()) / 3;
        bursts.add({ x: m.was.x + (m.at.x - m.was.x) * k, y: m.was.y + (m.at.y - m.was.y) * k, z: m.was.z + (m.at.z - m.was.z) * k, vx: m.way.x, vy: m.way.y, vz: m.way.z, life: 0.14 + 0.16 * m.pull, code: DASH, color, size: 0.09, glow: true, how: 'stay' }, time);
      }
    }
    for (const f of fight.arrows.fires) {
      const k = Math.min(1, f.left / 1.2);
      for (let i = 0; i < 2; i++) {
        const a = rng.range(0, 6.283);
        const r = f.reach * Math.sqrt(rng.next());
        bursts.add({ x: f.x + Math.sin(a) * r, y: f.y + 0.06, z: f.z + Math.cos(a) * r, vy: rng.range(0.7, 1.9) * (0.4 + 0.6 * k), life: rng.range(0.35, 0.75), code: rng.pick(FLAME), color: rng.pick(FIRE), size: rng.range(0.14, 0.26) * (0.5 + 0.5 * k), glow: true, drag: 0.6, spin: rng.range(-0.5, 0.5) }, time);
      }
    }
    for (const f of fight.fighters) {
      if (f.away) continue;
      const m = f.mover;
      const live = f.live && f.pause === 0 && !f.act!.move!.shoot;
      if (live) {
        for (const n of f.act!.move!.blades ?? [0]) {
          const { edge, was } = f.blades[n]!;
          const strong = f.act!.move!.heavy || f.act!.crit;
          const color: Rgb = f.team === 0 ? (strong ? GOLD : STEEL) : strong ? EMBER : ([1.5, 1.25, 1.0] as const);
          for (let i = 0; i < 9; i++) {
            const k = 0.36 + 0.64 * (i / 8);
            const j = rng.next();
            const x = THREE.MathUtils.lerp(was[0].x + (was[1].x - was[0].x) * k, edge[0].x + (edge[1].x - edge[0].x) * k, j);
            const y = THREE.MathUtils.lerp(was[0].y + (was[1].y - was[0].y) * k, edge[0].y + (edge[1].y - edge[0].y) * k, j);
            const z = THREE.MathUtils.lerp(was[0].z + (was[1].z - was[0].z) * k, edge[0].z + (edge[1].z - edge[0].z) * k, j);
            this.p.lerpVectors(edge[0], edge[1], k).sub(new THREE.Vector3().lerpVectors(was[0], was[1], k));
            if (this.p.lengthSq() < 4e-4) continue;
            bursts.add({ x, y, z, vx: this.p.x, vy: this.p.y, vz: this.p.z, life: 0.12 + 0.17 * k, code: DASH, color, size: 0.07 + 0.11 * k, glow: true, how: 'stay' }, time);
          }
        }
      }
      if (f.pause) continue;
      const wet = (world.water?.levelAt(m.x, m.z) ?? -1e4) > m.y + 0.03;
      const color = wet ? FOAM : this.ground;
      const puff = (n: number, speed: number, up: number): void => {
        for (let i = 0; i < n; i++) {
          const a = rng.range(0, 6.283);
          bursts.add({ x: m.x + Math.cos(a) * 0.2, y: m.y + 0.06, z: m.z + Math.sin(a) * 0.2, vx: Math.cos(a) * speed * rng.next(), vy: up * rng.range(0.4, 1), vz: Math.sin(a) * speed * rng.next(), life: wet ? 0.55 : 0.8, code: rng.pick(wet ? DROP : DUST), color, size: wet ? 0.06 : 0.075, drag: wet ? 0.4 : 3, gravity: wet ? 9 : 0.5, spin: rng.range(-1, 1) }, time);
        }
      };
      if ((m.mode === 'dodge' || m.mode === 'roll') && m.frame % 3 === 1) puff(wet ? 6 : 4, 1.3, wet ? 2.4 : 0.9);
      if (m.impact > 2) puff(Math.min(22, 6 + m.impact * 2.5), 2.2, wet ? 3 : 1.1);
      if (m.speed > 3.2 && (f.figure as Actor).animator.landed.length) puff(wet ? 8 : 3, 0.9, wet ? 2.2 : 0.7);
      if (f.act?.move?.radius && f.beat === 0 && f.act.frame % 2 === 0) puff(5, 2.6, 1);
    }
  }
}
