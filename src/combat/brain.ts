import type { Command } from '../actors/mover';
import { wrap } from '../actors/mover';
import { SENSES, SIEGE, type Plan } from '../content/fighters';
import { clamp, lerp } from '../core/math';
import { MOVES } from '../content/moves';
import type { Fight } from './fight';
import type { Fighter } from './fighter';

/** How an enemy thinks: hunt, wait at the edge of reach, pick a moment, strike, cover. */
export class Brain implements Command {
  x = 0;
  z = 0;
  run = false;
  block = false;
  face: { x: number; z: number } | null = null;
  /** Stands and waits instead of attacking, for example before a first cut. */
  calm = false;
  /** Where he belongs, and the round he walks while nobody disturbs him. */
  post: { x: number; y: number; z: number; heading: number; walk: readonly (readonly [number, number])[]; hold?: boolean } = { x: 0, y: 0, z: 0, heading: 0, walk: [] };
  /** Cannot be surprised: sees anyone who comes near, whichever way he looks. */
  watchful = false;
  /** Notices nobody. */
  blind = false;
  private leg = 0;
  private rests = 60;
  private glance = 0;
  private stage = 0;
  private patience = 40;
  private turn = 1;
  private turnLeft = 0;
  private cover = 0;
  private coverIn = 0;
  private retreat = 0;
  private plan: { plan: Plan; next: number; age: number } | null = null;
  private answered = 0;
  private reply = 0;
  private stuck = 0;
  private lastX = 0;
  private lastZ = 0;
  /** Frames without a way to him, and frames of walking round something that stands in the way. */
  private lost = 0;
  private around = 0;
  /** Whether a shot would reach him, looked up a few times a second. */
  private clear = false;
  private lookIn = 0;
  /** Frames until the next stone. */
  private siegeIn = 0;
  /** How near he has come to the next corner of his way, for how long he has come no nearer, and frames in which he does without it. */
  private headway = { x: 0, z: 0, best: Infinity, since: 0, off: 0 };

  constructor(readonly me: Fighter, private readonly fight: Fight) {
    me.input = this;
    this.rest(1);
  }

  take(): boolean {
    return false;
  }

  /** The waiting is over, and he has had time to choose his moment. */
  release(): void {
    if (this.calm) this.patience = Math.min(this.patience, this.fight.rng.range(0, 14));
    this.calm = false;
  }

  private rest(k: number): void {
    const [a, b] = this.phase.patience;
    this.patience = this.fight.rng.range(a, b) * k * (this.me.team ? this.fight.trial.wait : 1);
  }

  /** What he does now: his own ways, or those of the phase a boss is in. */
  private get phase(): { plans: readonly Plan[]; patience: readonly [number, number] } {
    const { kind, stage } = this.me;
    return kind.phases?.[stage - 1] ?? kind;
  }

  /** Nobody is here, as far as he knows. He stands or walks his round, and listens. */
  private doze(foe: Fighter): void {
    const { me, fight, post } = this;
    if (me.act) return;
    const m = foe.mover;
    const eyes = me.kind.eyes ?? 1;
    // Through a floor nothing is seen, and little is heard.
    const d = me.reach(foe);
    // Eyes go the straight way down, not over the stairs.
    const far = Math.hypot(foe.x - me.x, foe.z - me.z, m.y - me.mover.y);
    const level = Math.abs(m.y - me.mover.y) < 1.7;
    const S = SENSES;
    let gain = 0;
    if (!foe.dead && far < 22 * eyes && !this.blind && !foe.pouncing && !fight.smoked(me.mover, m)) {
      const open = fight.place.open(me.mover, m);
      // From high above one looks down between the stalks. Only who crouches is still half hidden.
      const above = clamp((me.mover.y - m.y - 1.5) / 2, 0, 1);
      const grass = fight.place.hides(foe.x, foe.z) * (1 - above * (m.crouched ? 0.5 : 0.9));
      const range = (m.crouched ? lerp(S.crouched, S.grass, grass) : lerp(S.sight, S.crouched, grass)) * eyes;
      const off = Math.abs(wrap(me.bearing(foe) - me.mover.heading));
      if (open && (this.watchful ? d < 13 : far < range && off < S.angle)) gain = 1 / lerp(S.quick, S.slow, clamp(far / range, 0, 1));
      const loud = (m.speed > 3.4 || m.mode === 'land' ? S.run : m.speed > 0.4 ? (m.crouched ? S.creep : S.walk) : 0) * foe.hush;
      if (d < loud * (level ? 1 : 0.6)) gain = Math.max(gain, open ? 0.9 : 0.4);
      if (d < S.near && !m.crouched) gain = Math.max(gain, 2.5);
    }
    me.notice = clamp(me.notice + (gain > 0 ? gain : -1 / S.forget) / 60, 0, 1);
    if (me.notice >= 1) return fight.wake(me);
    if (me.notice > 0.3) {
      // Something is there. He turns to it, and takes a few steps when he is nearly sure.
      this.face = { x: foe.x, z: foe.z };
      if (me.notice > 0.6 && d > 3 && level && !post.hold) {
        this.x = ((foe.x - me.x) / d) * 0.45;
        this.z = ((foe.z - me.z) / d) * 0.45;
      }
      this.rests = 90;
      return;
    }
    const to = post.walk.length ? post.walk[this.leg % post.walk.length]! : ([post.x, post.z] as const);
    // Home may be on another floor.
    const by = fight.place.way(me.mover, { x: to[0], y: post.y, z: to[1] });
    const door = typeof by === 'string' ? null : by;
    const dx = (door?.x ?? to[0]) - me.x;
    const dz = (door?.z ?? to[1]) - me.z;
    const left = Math.max(door ? 0.6 : 0, Math.hypot(dx, dz));
    if (this.rests > 0) this.rests--;
    if (left > 0.5 && (this.rests === 0 || !post.walk.length)) {
      this.x = (dx / left) * 0.55;
      this.z = (dz / left) * 0.55;
      this.face = null;
      return;
    }
    if (post.walk.length && this.rests === 0) {
      this.leg++;
      this.rests = Math.round(fight.rng.range(120, 260));
      this.glance = fight.rng.range(-0.7, 0.7);
    }
    // Standing men look about.
    const h = (post.walk.length ? Math.atan2(post.walk[this.leg % post.walk.length]![0] - me.x, post.walk[this.leg % post.walk.length]![1] - me.z) : post.heading) + (post.walk.length ? this.glance : Math.sin(fight.time * 0.35 + post.x) * 0.45);
    this.face = { x: me.x + Math.sin(h) * 4, z: me.z + Math.cos(h) * 4 };
  }

  think(): void {
    const { me, fight } = this;
    this.x = this.z = 0;
    this.run = this.block = false;
    const foe = fight.player;
    if (me.dead || me.away || me.bound) return;
    if (!me.aware) {
      this.face = null;
      this.plan = null;
      return this.doze(foe);
    }
    if (me.stage !== this.stage) {
      this.stage = me.stage;
      this.plan = null;
      me.order = null;
      this.rest(0.6);
    }
    me.target = foe;
    this.face = { x: foe.x, z: foe.z };
    const dx = foe.x - me.x;
    const dz = foe.z - me.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    const [ux, uz] = [dx / d, dz / d];
    const go = (ahead: number, left: number): void => {
      const l = Math.max(1, Math.hypot(ahead, left));
      this.x = (ux * ahead + uz * left) / l;
      this.z = (uz * ahead - ux * left) / l;
    };
    const { rng } = fight;
    const act = me.act;
    if (act) {
      // The next move of a string is asked for in good time.
      const p = this.plan;
      if (p && act.kind === 'attack' && !me.order && p.next < p.plan.moves.length) {
        const { windup, active } = act.move!;
        if (act.frame > windup + active) {
          const near = d < p.plan.to + 1.3 && !foe.dead && !fight.clash(me, p.plan.moves[p.next]!, true);
          if (near) me.order = { move: p.plan.moves[p.next]!, wait: p.plan.delay ? Math.round(rng.range(...p.plan.delay)) : 0 };
          p.next = near ? p.next + 1 : 99;
        }
      }
      if (act.kind !== 'attack') {
        this.plan = null;
        // Hurt twice in a row he covers, and does not wait for a third.
        if (act.kind === 'flinch' && act.frame === 1 && me.flinches >= (rng.next() < 0.7 ? 1 : 2)) this.cover = me.kind.phases ? 0 : 40;
        if (act.guarded) {
          this.block = this.cover > 0;
          // A blade that bounced off his guard leaves an opening he knows how to use.
          if (act.push > 0 && act.frame === 1) {
            if (this.fight.rng.next() < me.kind.riposte && this.fight.mayAttack(me)) this.reply = 5;
            else this.cover = Math.max(this.cover, 26);
          }
          if (this.reply > 0 && --this.reply === 0) {
            const plan = this.choose(d);
            if (plan) {
              this.cover = 0;
              this.plan = { plan, next: 1, age: 0 };
              me.order = { move: plan.moves[0]!, wait: 0 };
            }
          }
        }
      }
      return;
    }
    if (this.plan && !me.order) {
      this.plan = null;
      this.rest(1);
      if (rng.next() < 0.45) this.retreat = Math.round(rng.range(16, 40));
    }
    if (foe.dead) {
      // It is over. He lowers his guard and keeps his distance.
      if (d < 2.6) go(-0.6, 0);
      return;
    }

    if (me.kind.range && this.shoot(foe, d, go)) return;
    if (!this.calm && this.follow(foe)) return;

    if (me.temper > 0) {
      this.cover = this.coverIn = this.retreat = 0;
      this.patience = 0;
    } else this.react(d);
    if (this.coverIn > 0 && --this.coverIn === 0) this.cover = 30;
    if (this.cover > 0) {
      this.cover--;
      this.block = true;
      if (this.cover === 0 && rng.next() < me.kind.riposte && d < me.kind.ring[0] + 0.6) this.patience = 0;
      return;
    }

    const [near, far] = me.kind.ring;
    this.unstick();
    if (d > 9) {
      go(1, this.stuck > 0 ? this.turn : 0);
      this.run = true;
      return;
    }
    if (this.retreat > 0) {
      this.retreat--;
      go(d < far + 0.4 ? -1 : 0, this.turn * 0.5);
      return;
    }
    if (this.calm) {
      // Close enough to be spoken to, and no closer.
      if (d > 5.6) go(1, this.stuck > 0 ? this.turn : 0);
      return;
    }
    if (d > far + 1.6) {
      go(1, this.stuck > 0 ? this.turn : this.turn * 0.18);
      this.run = d > 6.5 && !this.calm;
      return;
    }
    if (--this.turnLeft <= 0) {
      this.turnLeft = Math.round(rng.range(50, 150));
      this.turn = rng.next() < 0.5 ? -1 : 1;
    }
    // Two men do not stand on the same side.
    for (const o of fight.foes(foe)) {
      if (o === me || o.reach(me) > 2.6) continue;
      this.turn = wrap(Math.atan2(o.x - foe.x, o.z - foe.z) - Math.atan2(me.x - foe.x, me.z - foe.z)) > 0 ? 1 : -1;
    }
    if (!this.calm) {
      if (this.patience > 0) this.patience--;
      if (this.patience <= 0 && fight.mayAttack(me)) {
        const plan = this.choose(d);
        if (plan && fight.clash(me, plan.moves[0]!)) this.patience = 8;
        else if (plan) {
          this.plan = { plan, next: 1, age: 0 };
          me.order = { move: plan.moves[0]!, wait: 0 };
          return;
        }
        go(d > near ? 1 : -1, this.turn * 0.3);
        return;
      }
    }
    const ahead = d > far ? 1 : d < near ? -1 : 0;
    // Pressing in a little, then giving ground, so he never just orbits.
    const sway = Math.sin(this.turnLeft * 0.07) * 0.35;
    go(ahead + sway, this.turn * (this.calm ? 0 : 0.75));
    if (this.calm && ahead === 0) this.x = this.z = 0;
  }

  /** Keeps his distance and a free line, and shoots along it. False when he has to walk like everybody else. */
  private shoot(foe: Fighter, d: number, go: (ahead: number, left: number) => void): boolean {
    const { me, fight, post } = this;
    const [near, far] = me.kind.range!;
    if (--this.lookIn <= 0) {
      this.lookIn = 9;
      this.clear = fight.place.open(me.mover, foe.mover) && !fight.smoked(me.mover, foe.mover);
    }
    const level = Math.abs(foe.mover.y - me.mover.y) < 1.4;
    // Whoever has his place up here stays, also while the others bow.
    if (this.calm) return post.hold || d < far + 6;
    if (this.patience > 0) this.patience--;
    const close = d < 2.9 && level;
    if (this.clear && this.patience <= 0 && d < far + 10 && (close ? fight.mayAttack(me) : fight.mayShoot(me))) {
      const plan = this.choose(Math.hypot(d, foe.mover.y - me.mover.y));
      if (plan && fight.clash(me, plan.moves[0]!)) this.patience = 8;
      else if (plan) {
        this.plan = { plan, next: 1, age: 0 };
        me.order = { move: plan.moves[0]!, wait: 0 };
        return true;
      }
    }
    if (--this.turnLeft <= 0) {
      this.turnLeft = Math.round(fight.rng.range(70, 190));
      this.turn = fight.rng.next() < 0.5 ? -1 : 1;
    }
    if (post.hold && me.reach(foe) > 2.2) {
      // His place is up here. He goes from side to side, never over the edge.
      const [x, z] = [post.x + Math.cos(post.heading) * this.turn * 0.55, post.z - Math.sin(post.heading) * this.turn * 0.55];
      const off = Math.hypot(x - me.x, z - me.z);
      if (off > 0.25) {
        this.x = ((x - me.x) / off) * 0.4;
        this.z = ((z - me.z) / off) * 0.4;
      }
      this.forget(foe);
      return true;
    }
    if (!this.clear) return false;
    this.lost = 0;
    this.unstick();
    const back = this.stuck > 0 ? 0.2 : -1;
    if (d < near) go(back, this.turn * (this.stuck > 0 ? 0.8 : 0.35));
    else if (d > far) {
      go(1, this.turn * 0.2);
      this.run = d > far + 6;
    } else go(0, this.turn * 0.55);
    return true;
  }

  /** After a while without a sign of him nobody keeps looking. */
  private forget(foe: Fighter): void {
    const { me } = this;
    this.lost = this.clear ? 0 : this.lost + 1;
    if (this.lost < 480 || me.sinceHurt < 300 || me.reach(foe) < 4) return;
    this.lost = 0;
    me.aware = false;
    me.notice = 0;
  }

  /** Goes after him through doors and over stairs. True while there is still something between them. */
  private follow(foe: Fighter): boolean {
    const { me, fight } = this;
    const way = fight.place.way(me.mover, foe.mover);
    if (way === 'straight') {
      this.lost = 0;
      return false;
    }
    this.retreat = this.cover = 0;
    if (this.headway.off > 0) this.headway.off--;
    if ((way === 'no' || this.headway.off > 0) && me.kind.phases) {
      this.besiege(foe);
      return true;
    }
    // Nobody waits under a wall for ever.
    if (way === 'no' || ++this.lost > 1500) {
      this.lost++;
      if (this.lost > 420 && me.sinceHurt > 300 && !me.kind.phases) {
        this.lost = 0;
        me.aware = false;
        me.notice = 0;
      }
      this.block = me.reach(foe) < 12;
      return true;
    }
    const dx = way.x - me.x;
    const dz = way.z - me.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    // A door too narrow for a captain is no way for him.
    const h = this.headway;
    if (h.x !== way.x || h.z !== way.z || d < h.best - 0.3) [h.x, h.z, h.best, h.since] = [way.x, way.z, d, 0];
    else if (++h.since > 150) [h.since, h.best, h.off] = [0, Infinity, 700];
    const slow = Math.hypot(me.x - this.lastX, me.z - this.lastZ) < 0.008;
    this.lastX = me.x;
    this.lastZ = me.z;
    if (this.around > 0) this.around--;
    else if (slow && d > 0.3) {
      this.stuck++;
      if (this.stuck > 14) {
        this.stuck = 0;
        this.around = 26;
        this.turn = fight.rng.next() < 0.5 ? -1 : 1;
      }
    }
    const k = this.around > 0 ? this.turn : 0;
    this.x = (dx / d) * (k ? 0.35 : 1) + (dz / d) * k;
    this.z = (dz / d) * (k ? 0.35 : 1) - (dx / d) * k;
    this.face = { x: way.x, z: way.z };
    this.run = d > 2.2 && !this.around;
    return true;
  }

  /** A captain does not stand and be shot at. He comes under his guard, never in a straight line, and throws stones at whoever is out of his reach. */
  private besiege(foe: Fighter): void {
    const { me, fight } = this;
    const { from, to } = SIEGE;
    // On the plan: how high he stands does not matter to a stone.
    const d = Math.hypot(foe.x - me.x, foe.mover.z - me.mover.z) || 1e-3;
    this.block = true;
    this.unstick();
    if (--this.turnLeft <= 0) {
      this.turnLeft = Math.round(fight.rng.range(40, 100));
      this.turn = fight.rng.next() < 0.5 ? -1 : 1;
    }
    const [ux, uz] = [(foe.x - me.x) / d, (foe.mover.z - me.mover.z) / d];
    const ahead = this.stuck > 0 ? 0.2 : d > to ? 1 : d < from ? -1 : 0;
    const side = this.turn * (ahead > 0 ? 0.45 : 0.7);
    const l = Math.hypot(ahead, side);
    this.x = (ux * ahead + uz * side) / l;
    this.z = (uz * ahead - ux * side) / l;
    if (++this.lost < SIEGE.after || d > SIEGE.far || --this.siegeIn > 0 || !fight.mayShoot(me)) return;
    this.siegeIn = Math.round(fight.rng.range(...SIEGE.every));
    this.plan = { plan: { moves: ['stoneThrow'], from: 0, to: SIEGE.far, weight: 1 }, next: 1, age: 0 };
    me.order = { move: 'stoneThrow', wait: 0 };
  }

  /** A plan whose distance fits, with luck deciding between those that do. */
  private choose(d: number): Plan | null {
    const fit = this.phase.plans.filter((p) => d >= p.from && d <= p.to);
    const sum = fit.reduce((s, p) => s + p.weight, 0);
    let r = this.fight.rng.next() * sum;
    for (const p of fit) if ((r -= p.weight) <= 0) return p;
    return null;
  }

  /** Answers the player's attacks, once each, not always and not at once. */
  private react(d: number): void {
    const { me, fight } = this;
    const foe = fight.player;
    const a = foe.act;
    if (!a || a.kind !== 'attack' || a.move === null || this.answered === a.frame) return;
    if (a.frame !== 4) return;
    this.answered = a.frame;
    if (d > MOVES[a.name]!.step + 2.1) return;
    const r = fight.rng.next();
    // A clever one has watched which weapon he prefers.
    const known = me.kind.learns && fight.habit === foe.arms ? 0.16 : 0;
    // The longer the wind-up, the easier it is to see coming.
    const slow = (a.move.windup > 20 ? 0.12 : 0) + known;
    if (r < me.kind.cover + slow) this.coverIn = a.move.windup > 20 ? 8 : 3;
    else if (r < me.kind.cover + slow + me.kind.back) this.retreat = 22;
  }

  /** Walks around whatever is in the way. */
  private unstick(): void {
    const { me } = this;
    const moved = Math.hypot(me.x - this.lastX, me.z - this.lastZ);
    this.lastX = me.x;
    this.lastZ = me.z;
    if (this.stuck > 0) this.stuck--;
    else if (moved < 0.006 && Math.hypot(me.mover.vx, me.mover.vz) < 0.2 && me.reach(this.fight.player) > me.kind.ring[1] + 1.7) {
      this.stuck = 45;
      this.turn = this.fight.rng.next() < 0.5 ? -2 : 2;
    }
  }
}
