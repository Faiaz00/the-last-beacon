import type { KeyName } from '../content/items';
import type { Arms } from '../content/weapons';
import { COMBAT, FIRST_CUT } from '../content/moves';
import { Events } from '../core/events';
import type { Solids } from '../world/solids';
import { Brain } from './brain';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { FirstCut } from './firstcut';

export interface Post {
  /** Which of the place's enemies stands here. */
  enemy: number;
  x: number;
  z: number;
  /** How high above the ground, for men on upper floors. */
  up?: number;
  heading?: number;
  /** The round he walks. */
  walk?: readonly (readonly [number, number])[];
  /** Stays up there and shoots, whatever happens. */
  hold?: boolean;
}
/** Not everybody has to be beaten for a place to be free. */
export const extra = (c: Camp): boolean => !!c.tower || !!c.needs || !!c.stand;
/** People who belong together: when one knows, all know. */
export interface Camp {
  /** Shown for a moment as it begins. */
  title: string;
  who: readonly Post[];
  /** How often the first cut may be faked. */
  fakes?: number;
  /** One great opponent, who cannot be surprised. */
  boss?: boolean;
  /** Does not raise a hand, and cannot be touched, before this camp has fallen. Who comes too close meets that camp first. */
  after?: number;
  /** Not here until somebody calls them. */
  waits?: boolean;
  /** Holds a floor of a tower. Nobody has to go in there for the place to be free. */
  tower?: boolean;
  /** Stands about only once he owns this. Like a tower, nobody has to beat it. */
  needs?: Arms;
  /** Comes up the hill for the fire, on the last night. The place counts as free without it. */
  stand?: boolean;
  /** The camp that comes a moment after this one has fallen. */
  then?: number;
  /** The weapon that is his once they are beaten. */
  gives?: Arms;
  /** The last of them carries a key. */
  key?: KeyName;
  /** Said when they notice him, and when the last of them falls. */
  line?: string;
  farewell?: string;
  /** Said to whoever strikes at him before it is his turn. */
  aside?: string;
  /** The last words of a great opponent. */
  last?: string;
}
export type BoutPhase = 'calm' | 'coming' | 'fight' | 'firstCut' | 'won' | 'lost' | 'over';
export interface BoutOptions {
  /** One camp after the other walks in, instead of all standing about from the start. */
  inTurn?: boolean;
  delay?: number;
  /** Camps he has already beaten. */
  cleared?: readonly number[];
  /** Of those who wait: camps that have been called already, and stand at their posts. */
  called?: readonly number[];
}

/** Frames between one wave and the next. */
const BREATHER = 150;
/** On the hill he gets a little longer: there is no way out of there. */
const LONG_BREATHER = 260;

/** Leads one place through its fights: who knows of him, calling out, winning, losing and trying again. */
export class Bout {
  phase: BoutPhase = 'calm';
  frame = 0;
  /** The camp that was roused last. */
  round = 0;
  cut: FirstCut | null = null;
  /** The man he faces in a first cut. */
  rival: Fighter | null = null;
  private struck = 0;
  /** The world holds its breath, 0 to 1. */
  hush = 0;
  readonly brains: Brain[];
  readonly cleared: Set<number>;
  readonly events = new Events<{ camp: { index: number; camp: Camp }; cleared: { index: number; camp: Camp }; lost: null; again: null; aside: { who: Fighter; text: string } }>();
  deaths = 0;
  /** Nobody comes and nobody looks up, while the first page is open. */
  private resting = false;
  set asleep(on: boolean) {
    this.resting = on;
    for (const b of this.brains) b.blind = on;
  }
  /** He is speaking to somebody. Nobody new comes or notices him until they are done. */
  private manners = false;
  set polite(on: boolean) {
    if (on === this.manners) return;
    this.manners = on;
    for (const b of this.brains) {
      b.blind = on || this.resting;
      if (on && !b.me.aware) b.me.notice = 0;
    }
  }
  private readonly delay: number;
  private readonly inTurn: boolean;
  private readonly home = new Map<Fighter, number>();
  /** How near he may come to somebody whose turn it is not. */
  private static readonly NEAR = 11;
  private lonely = 0;
  /** Camps nobody has called yet. */
  private readonly dormant = new Set<number>();
  /** Who has been called and is on the way, and how long each still takes. */
  private coming: { camp: number; in: number }[] = [];

  constructor(readonly fight: Fight, readonly camps: readonly Camp[], private readonly solids: Solids | null, private readonly start: { x: number; z: number; heading: number }, o: BoutOptions = {}) {
    this.delay = o.delay ?? 150;
    this.inTurn = o.inTurn ?? false;
    this.cleared = new Set(o.cleared ?? []);
    camps.forEach((c, i) => c.waits && !o.called?.includes(i) && !this.cleared.has(i) && this.dormant.add(i));
    this.arm();
    this.brains = fight.fighters.slice(1).map((f) => {
      const b = new Brain(f, fight);
      fight.steer(b);
      f.away = true;
      return b;
    });
    camps.forEach((c, i) => c.who.forEach((w) => this.home.set(fight.fighters[w.enemy + 1]!, i)));
    // One shout, and everybody around the fire is up.
    fight.events.on('wake', ({ who }) => {
      const i = this.home.get(who);
      if (i === undefined) return;
      for (const f of this.members(i)) fight.wake(f);
    });
    fight.events.on('blow', ({ to }) => {
      const text = to.kept ? this.camps[this.home.get(to) ?? -1]?.aside : undefined;
      if (text) this.events.emit('aside', { who: to, text });
    });
    // Steel on steel carries a long way, a knife in the dark does not.
    fight.events.on('blow', (b) => {
      const far = b.unseen ? 3.2 : 9;
      for (const f of fight.fighters) if (f.team === 1 && !f.dead && !f.away && !f.aware && f !== b.to && Math.abs(f.mover.y - b.to.mover.y) < 1.7 && f.reach(b.to) < far) fight.wake(f);
    });
    while (this.cleared.has(this.round)) this.round++;
    if (!this.inTurn) this.settle();
    if (camps.length && this.cleared.size >= camps.length) this.phase = 'over';
  }

  /** Whoever waited for him to find a weapon comes to his post. */
  arm(late = false): void {
    this.camps.forEach((c, i) => {
      if (!c.needs || this.cleared.has(i)) return;
      if (!this.fight.player.pack?.found.has(c.needs)) return void this.dormant.add(i);
      if (this.dormant.delete(i) && late) this.settle(i);
    });
  }

  get player(): Fighter {
    return this.fight.player;
  }
  get left(): Fighter[] {
    return this.fight.hunters();
  }
  private members(i: number): Fighter[] {
    return this.camps[i]!.who.map((w) => this.fight.fighters[w.enemy + 1]!).filter((f) => !f.dead && !f.away);
  }
  /** The boss he is fighting, if any. */
  get boss(): Fighter | null {
    return this.left.find((f) => f.kind.phases) ?? null;
  }

  private floor(w: Post): number | undefined {
    return w.up === undefined || !this.solids ? undefined : this.solids.ground.height(w.x, w.z) + w.up + 0.3;
  }

  /** Everyone who is still alive goes back to where he belongs. */
  private settle(only?: number): void {
    this.camps.forEach((c, i) => {
      if (only !== undefined && i !== only) return;
      for (const w of c.who) {
        const f = this.fight.fighters[w.enemy + 1]!;
        if (this.cleared.has(i) || this.dormant.has(i)) {
          f.away = true;
          continue;
        }
        const heading = w.heading ?? 0;
        f.revive(w.x, w.z, heading, this.floor(w));
        f.aware = false;
        f.notice = 0;
        f.mover.drawn = !!f.kind.phases ? false : f.figure.manner.walk === 'keep' && f.figure.manner.idle !== 'stand';
        const b = this.brains[w.enemy]!;
        b.post = { x: w.x, y: f.mover.y, z: w.z, heading, walk: w.walk ?? [], ...(w.hold ? { hold: true } : {}) };
        b.watchful = !!c.boss;
        b.calm = false;
      }
    });
  }

  /** Whoever comes later in the story stands there and lets the others go first. */
  private order(): void {
    this.camps.forEach((c, i) => {
      if (c.after === undefined || this.cleared.has(i)) return;
      const kept = !this.cleared.has(c.after);
      for (const w of c.who) {
        const f = this.fight.fighters[w.enemy + 1]!;
        if (kept && !this.player.dead && this.player.reach(f) < Bout.NEAR) for (const g of this.members(c.after)) if (!g.aware) this.fight.wake(g);
        f.kept = kept;
        this.brains[w.enemy]!.blind = kept || this.resting || this.manners;
      }
    });
  }

  /** Calling out is possible now. */
  get mayCall(): Fighter | null {
    if (this.phase !== 'coming' || this.player.act || this.player.dead || this.camps[this.round]?.boss) return null;
    const near = this.left.sort((a, b) => this.player.reach(a) - this.player.reach(b))[0];
    // Nobody comes over for a duel from up there, or with a string in his hand.
    if (!near || near.kind.range) return null;
    const d = this.player.reach(near);
    return d >= FIRST_CUT.from && d <= FIRST_CUT.to && Math.abs(near.mover.y - this.player.mover.y) < 1 ? near : null;
  }

  private go(p: BoutPhase): void {
    this.phase = p;
    this.frame = 0;
  }

  /** Puts everyone back who has not been beaten for good. */
  again(): void {
    const { player } = this;
    player.revive(this.start.x, this.start.z, this.start.heading);
    player.resolve = Math.max(1, player.resolve);
    this.cut = null;
    this.rival = null;
    // Whoever was on his way has arrived meanwhile.
    for (const n of this.coming) this.dormant.delete(n.camp);
    this.coming = [];
    if (this.inTurn) for (const f of this.fight.fighters.slice(1)) f.away = true;
    else this.settle();
    this.go('calm');
    this.frame = Math.max(0, this.delay - 50);
    this.events.emit('again', null);
  }

  /** Everything from the beginning, beaten camps too. */
  restart(): void {
    this.round = 0;
    this.cleared.clear();
    this.camps.forEach((c, i) => c.waits && this.dormant.add(i));
    this.arm();
    this.coming = [];
    this.player.resolve = 1;
    this.again();
  }

  /** They come running, and they know where he is. */
  summon(i: number, after = 0): void {
    if (!this.dormant.has(i) || this.cleared.has(i)) return;
    if (after > 0) {
      if (!this.coming.some((n) => n.camp === i)) this.coming.push({ camp: i, in: after });
      return;
    }
    this.coming = this.coming.filter((n) => n.camp !== i);
    this.dormant.delete(i);
    this.settle(i);
    for (const f of this.members(i)) this.fight.wake(f);
  }

  /** Those of a camp who are left at their posts set out for him at once. */
  rally(i: number): void {
    if (this.dormant.has(i) || this.cleared.has(i)) return;
    for (const f of this.members(i)) this.fight.wake(f);
  }

  private open(): void {
    const c = this.camps[this.round]!;
    for (const b of this.brains) b.calm = true;
    for (const w of c.who) {
      const f = this.fight.fighters[w.enemy + 1]!;
      f.revive(w.x, w.z, Math.atan2(this.player.x - w.x, this.player.z - w.z), this.floor(w));
      f.aware = true;
      f.notice = 1;
      f.mover.drawn = true;
    }
    this.struck = 0;
    this.go('coming');
    this.events.emit('camp', { index: this.round, camp: c });
  }

  /** Somebody has seen him. */
  private rouse(): void {
    const { player } = this;
    const first = this.left.sort((a, b) => player.reach(a) - player.reach(b))[0]!;
    this.round = this.home.get(first) ?? 0;
    const c = this.camps[this.round]!;
    this.struck = 0;
    this.lonely = 0;
    this.events.emit('camp', { index: this.round, camp: c });
    // Nobody bows on a staircase: guards of a house come at once.
    const fair = !c.tower && !this.left.some((f) => f.kind.range) && player.reach(first) > FIRST_CUT.from + 0.4 && !player.attacking && this.left.every((f) => f.health === f.kind.health);
    if (!fair) return this.charge();
    for (const b of this.brains) b.calm = true;
    this.go('coming');
  }

  step(): void {
    if (this.resting) return;
    this.order();
    const { player } = this;
    this.frame++;
    const still = this.phase === 'firstCut' && !this.cut?.done;
    this.hush += ((still ? 1 : 0) - this.hush) * (still ? 0.035 : 0.12);
    if (player.dead && this.phase !== 'lost') {
      this.deaths++;
      this.go('lost');
      this.events.emit('lost', null);
    }
    if (!player.dead && !this.manners) for (const n of [...this.coming]) if (--n.in <= 0) this.summon(n.camp);
    switch (this.phase) {
      case 'calm':
      case 'won':
        if (this.inTurn) {
          if (this.phase === 'calm') {
            if (this.frame >= this.delay) this.open();
          } else if (this.frame > 190) {
            this.round++;
            if (this.round >= this.camps.length) this.go('over');
            else {
              this.go('calm');
              this.frame = Math.max(0, this.delay - 90);
            }
          }
          break;
        }
        if (this.left.length) this.rouse();
        else if (this.phase === 'calm') this.quiet();
        else if (this.frame > 190) this.go(this.cleared.size >= this.camps.length ? 'over' : 'calm');
        break;
      case 'coming': {
        if (!this.left.length) {
          this.win();
          break;
        }
        if (player.input.take('interact')) {
          const rival = this.mayCall;
          if (rival) return this.call(rival);
        }
        const near = Math.min(...this.left.map((f) => player.reach(f)));
        const hurt = this.left.some((f) => f.health < f.kind.health || f.posture < f.kind.posture);
        // He waits to be answered, but not for ever.
        if (near < 2.9 || hurt || (near < 8 && player.attacking) || this.frame > (this.camps[this.round]!.boss ? 260 : 420)) this.charge();
        else this.alone();
        break;
      }
      case 'fight':
        if (!this.left.length) {
          // The last cut is finished first. If they only lost sight of him, nothing is won.
          if (player.act?.name === 'finisher') break;
          if (this.camps.some((_, i) => !this.cleared.has(i) && !this.dormant.has(i) && !this.members(i).length)) this.win();
          else this.go('calm');
        }
        else this.alone();
        break;
      case 'firstCut': this.duel(); break;
      default: break;
    }
  }

  /** He ran so far that they gave up. */
  private alone(): void {
    if (this.inTurn) return;
    // As the bird flies: somebody on a tower right above them has not run away.
    const { player } = this;
    const near = Math.min(...this.left.map((f) => Math.hypot(f.x - player.x, f.mover.y - player.mover.y, f.z - player.z)));
    this.lonely = near > 30 ? this.lonely + 1 : 0;
    if (this.lonely < 200) return;
    this.lonely = 0;
    const up = new Set(this.left.map((f) => this.home.get(f)!));
    for (const i of up) this.settle(i);
    this.go('calm');
  }

  /** Camps that were emptied without a sound count as well. */
  private quiet(): void {
    if (this.camps.some((_, i) => !this.cleared.has(i) && !this.dormant.has(i) && !this.members(i).length)) this.win();
  }

  private win(): void {
    const { player } = this;
    player.health = Math.min(player.kind.health, player.health + 15);
    if (this.inTurn) {
      this.cleared.add(this.round);
      this.events.emit('cleared', { index: this.round, camp: this.camps[this.round]! });
    } else {
      this.camps.forEach((camp, index) => {
        if (this.cleared.has(index) || this.dormant.has(index) || this.members(index).length) return;
        this.cleared.add(index);
        if (camp.then !== undefined) this.summon(camp.then, camp.stand ? LONG_BREATHER : BREATHER);
        this.events.emit('cleared', { index, camp });
      });
    }
    this.go('won');
  }

  private charge(): void {
    for (const b of this.brains) b.release();
    this.go('fight');
  }

  private call(rival: Fighter): void {
    const { player } = this;
    this.cut = new FirstCut(this.fight.rng, 0, this.camps[this.round]!.fakes ?? 0);
    this.rival = rival;
    this.struck = 0;
    for (const b of this.brains) b.calm = true;
    this.face(rival);
    // The first cut belongs to the long sword.
    if (player.arms !== 'sword') {
      player.figure.arm('sword');
      player.fit();
    }
    player.mover.drawn = false;
    player.mover.hand = 'none';
    player.suffer('await', 100000, 0, 0, 0);
    player.bound = true;
    this.go('firstCut');
  }

  /** Both turn to each other and stand at the right distance. */
  private face(rival: Fighter): void {
    const { player } = this;
    player.target = rival;
    rival.bound = true;
    rival.order = null;
    player.mover.drive.face = player.bearing(rival);
    player.mover.drive.turn = 8;
  }

  private duel(): void {
    const cut = this.cut!;
    const { player } = this;
    const rival = this.rival!;
    if (cut.done) {
      if (cut.phase !== 'won') return;
      // After the cut the next man may already be on his way.
      if (player.act?.name === 'firstCut' && player.act.frame < 34) return;
      const next = this.struck < FIRST_CUT.most ? this.left.filter((f) => player.reach(f) < 12).sort((a, b) => player.reach(a) - player.reach(b))[0] : undefined;
      if (!next) {
        if (player.act?.name === 'firstCut' && player.act.frame < player.act.frames - 2) return;
        player.bound = false;
        if (this.left.length) this.charge();
        else this.win();
        return;
      }
      this.cut = new FirstCut(this.fight.rng, this.struck);
      this.rival = next;
      player.mover.drawn = false;
      player.bound = false;
      player.suffer('await', 100000, 0, 0, 0);
      this.face(next);
      player.bound = true;
      return;
    }
    player.mover.drive.face = player.bearing(rival);
    player.mover.drive.turn = 8;
    rival.mover.heading += Math.sin(rival.bearing(player) - rival.mover.heading) * 0.12;
    this.space(rival, cut);
    const phase = cut.step(player.input.held?.('light') ?? false);
    if (phase === 'fake' && cut.frame === 0) rival.suffer('deflect', FIRST_CUT.fakeFrames - 4, 0, 0, 0, this.fight.rng.next() < 0.5 ? 1 : -1);
    if (phase === 'strike' && cut.frame === 0) {
      rival.bound = false;
      rival.attack(rival.kind.rush);
      // He is already moving when he is seen to move.
      rival.act!.frame = Math.max(0, rival.act!.move!.windup - 30);
      rival.bound = true;
      this.fight.events.emit('tell', { who: rival, tell: 'gold' });
    }
    if (phase === 'won') {
      player.bound = false;
      player.mover.drawn = true;
      player.attack('firstCut');
      player.act!.aim = player.bearing(rival);
      player.bound = true;
      this.struck++;
      this.fight.slowDown(COMBAT.slow.first);
    } else if (phase === 'early' || phase === 'late') {
      this.fail(rival);
    }
  }

  /** They drift to the distance a first cut is made from. */
  private space(rival: Fighter, cut: FirstCut): void {
    const { player } = this;
    const d = player.reach(rival);
    const want = cut.index ? Math.min(d, FIRST_CUT.gap) : FIRST_CUT.gap;
    const off = d - want;
    if (cut.phase === 'strike' || Math.abs(off) < 0.05) return;
    const rate = cut.index ? 0.05 : 0.014;
    const k = Math.max(-1, Math.min(1, off)) * rate;
    rival.mover.x += ((player.x - rival.x) / d) * k;
    rival.mover.z += ((player.z - rival.z) / d) * k;
    this.solids?.push(rival.mover, 0.3, 1.7, 0.4);
  }

  private fail(rival: Fighter): void {
    const { player } = this;
    player.bound = rival.bound = false;
    rival.act?.struck.add(player);
    player.mover.drawn = true;
    player.health = Math.min(player.health, FIRST_CUT.failHealth);
    player.sinceHurt = 0;
    const x = player.x - rival.x;
    const z = player.z - rival.z;
    const d = Math.hypot(x, z) || 1;
    // He is through before the hand has closed.
    rival.mover.x = player.x - (x / d) * Math.min(d, 1.3);
    rival.mover.z = player.z - (z / d) * Math.min(d, 1.3);
    player.suffer('knock', COMBAT.knock, x / d, z / d, 1.5, 1);
    const at = player.edge[0].clone().set(player.x, player.mover.y + 1.2, player.z);
    this.fight.events.emit('blow', { from: rival, to: player, outcome: 'hit', heavy: true, tell: 'white', move: 'firstCut', at, way: at.clone().set(x / d, 0, z / d), suited: false, unseen: false, crit: false, health: 0 });
    rival.pause = player.pause = 7;
    this.charge();
  }
}
