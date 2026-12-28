import { smooth } from '../core/math';
import { Bone } from '../actors/skeleton';
import * as THREE from 'three';
import type { Actor } from '../actors/actor';
import type { Blow, Fight } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import type { Tell } from '../content/moves';
import type { CameraRig } from '../camera/rig';
import { Rng } from '../core/rng';
import { Bursts } from '../world/bursts';
import { codes } from '../world/letters';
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
const DRIP = codes(",;'*:\"%");
const DUST = codes('.,:;~');
const DROP = codes("'\"o.,:");
const SHARD = codes('#%&=<>/');
const [DASH, RING, STAR, GLOW] = codes('-o*+') as [number, number, number, number];

/** Everything a blow throws into the air, and the push it gives the view. Never feeds back into the fight. */
export class Effects {
  readonly bursts: Bursts;
  private readonly rng = new Rng(4242);
  private readonly p = new THREE.Vector3();
  private readonly ground: Rgb;
  private readonly offs: (() => void)[] = [];

  constructor(private readonly world: World, private readonly fight: Fight, private readonly rig: CameraRig, big: THREE.Texture) {
    this.bursts = new Bursts(big, world.list);
    const c = new THREE.Color(world.def.terrain.colors.path);
    this.ground = [c.r * 1.5 + 0.05, c.g * 1.5 + 0.05, c.b * 1.5 + 0.05];
    const { events } = fight;
    this.offs.push(
      events.on('blow', (b) => this.blow(b)),
      events.on('tell', ({ who, tell }) => {
        const tip = who.edge[1];
        if (tell === 'white') return this.put(tip, STAR, STEEL, 0.12, 0.12);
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
    this.bursts.add({ x: at.x, y: at.y, z: at.z, life, code, color, size, glow: true, spin: 2 }, this.world.time);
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
      this.throw(at, n, INK, DRIP, heavy ? 4.2 : 3, 0.7, 0.07, { way, gravity: 8, lit: true });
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
    for (const f of fight.fighters) {
      if (f.away) continue;
      const m = f.mover;
      const live = f.live && f.pause === 0;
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
