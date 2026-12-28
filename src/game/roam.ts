import * as THREE from 'three';
import type { Actor } from '../actors/actor';
import { wrap } from '../actors/mover';
import type { Fight } from '../combat/fight';
import type { Bout } from '../combat/bout';
import { CHARMS, ITEMS, type CharmName, type ItemName } from '../content/items';
import { CAMP_COINS, coinsFor } from '../content/gear';
import type { KindName } from '../content/fighters';
import { PLACES, type Exit, type Person, type Place, type PlaceId } from '../content/places';
import { Events } from '../core/events';
import { Rng } from '../core/rng';
import type { Hud } from '../ui/hud';
import type { Bursts } from '../world/bursts';
import { Finds, type Thing } from '../world/finds';
import { code } from '../world/letters';
import type { World } from '../world/scene';
import type { Journey } from './journey';

const GOLD = [2.7, 1.5, 0.35] as const;
const JADE = [0.7, 2.2, 1.1] as const;
const EMBER = [2.5, 0.8, 0.2] as const;
const SIGN = [0.6, 1.5, 3.0] as const;
const DROP_CHANCE = 0.3;
const isCharm = (t: Thing): t is CharmName => t in CHARMS;
export const nameOf = (t: Thing): string => (isCharm(t) ? CHARMS[t].name : ITEMS[t].name);

/** What there is to do in a place besides fighting: things to take, people to speak to, paths to follow, a fire to light. */
export class Roam {
  readonly finds: Finds;
  readonly events = new Events<{ leave: { exit: Exit }; take: { what: Thing }; talk: { person: Person }; line: null; lit: null; coins: { n: number } }>();
  readonly people: { person: Person; actor: Actor }[];
  private readonly rng: Rng;
  private readonly me: Actor;
  private readonly offs: (() => void)[] = [];
  private frame = 0;
  private warned = -999;
  private left = false;
  /** The conversation he is in. */
  private said: { person: Person; lines: { who: string; text: string }[]; at: number } | null = null;

  constructor(readonly place: Place, private readonly world: World, private readonly fight: Fight, private readonly bout: Bout, private readonly journey: Journey, private readonly hud: Hud, private readonly bursts: Bursts) {
    this.me = world.player;
    this.rng = new Rng(world.def.seed * 977 + 5);
    this.finds = new Finds(world.list);
    place.finds.forEach((f, i) => {
      const key = `${place.id}:${i}`;
      if (journey.taken.has(key)) return;
      const ground = world.terrain.height(f.x, f.z);
      const y = f.up === undefined ? ground : world.solids.floor(f.x, f.z, ground, f.up).y;
      this.finds.add(f.what, f.x, Math.max(y, world.water?.levelAt(f.x, f.z) ?? -1e4), f.z, key);
    });
    const first = 1 + place.enemies.length;
    this.people = place.people.map((person, i) => ({ person, actor: world.actors[first + i]! }));
    this.offs.push(
      fight.events.on('dead', ({ who }) => {
        if (who.team === 0) return;
        const kind = place.enemies[fight.fighters.indexOf(who) - 1] as Exclude<KindName, 'toma'>;
        this.earn(coinsFor(kind, place.danger), who.x, who.mover.y + 0.8, who.z);
        const boss = !!who.kind.phases;
        if (!boss && this.rng.next() > DROP_CHANCE) return;
        const roll = this.rng.next();
        this.finds.drop(boss || roll < 0.18 ? 'salve' : roll < 0.45 ? 'gourd' : 'riceBall', who.x + this.rng.range(-0.5, 0.5), who.mover.y, who.z + this.rng.range(-0.5, 0.5));
      }),
      bout.events.on('cleared', ({ index }) => {
        journey.clear(place.id, index);
        this.earn(CAMP_COINS);
        this.keep();
      }),
      fight.events.on('blow', (b) => {
        if (b.from.team === 0 && b.unseen && b.outcome === 'hit') journey.darken(5);
        else if (b.move === 'firstCut' && b.from.team === 0 && b.outcome === 'hit') journey.darken(-4);
      }),
    );
    this.gather();
  }

  get calm(): boolean {
    return !this.fight.hunters().length && !['firstCut', 'coming', 'fight', 'lost'].includes(this.bout.phase);
  }
  get talking(): Person | null {
    return this.said?.person ?? null;
  }

  /** The body of the one he speaks to. */
  get partner(): Actor | null {
    return this.people.find((p) => p.person === this.said?.person)?.actor ?? null;
  }

  /** Writes down where he is and what he has. */
  keep(): void {
    const { journey } = this;
    const p = this.fight.player;
    journey.health = p.dead ? p.kind.health : p.health;
    journey.bag = p.pack!.data(p.arms);
    journey.save();
  }

  /** People come out of their houses once it is quiet. */
  private gather(): void {
    const quiet = this.journey.beaten(this.place.id);
    for (const { person, actor } of this.people) actor.hidden = !!person.after && !quiet;
  }

  private distance(x: number, z: number): number {
    return Math.hypot(this.me.mover.x - x, this.me.mover.z - z);
  }

  /** What E would do right now. */
  private option(): { text: string; act: () => void } | null {
    const m = this.me.mover;
    const { said, place, journey } = this;
    if (said) return { text: said.at < said.lines.length - 1 ? 'go on' : 'nod', act: () => this.next() };
    if (this.fight.player.act || this.fight.player.dead) return null;
    const thing = this.finds.near(m.x, m.y, m.z);
    if (thing) return { text: `take the ${nameOf(thing.what).toLowerCase()}`, act: () => this.take(thing) };
    if (!this.calm) return null;
    const near = this.people.find(({ person, actor }) => !actor.hidden && this.distance(person.x, person.z) < 2.3);
    if (near) return { text: `speak to ${near.person.name}`, act: () => this.speak(near.person) };
    const { fire } = place;
    if (fire && !journey.lit && this.distance(fire.x, fire.z) < fire.reach) {
      if (journey.bosses < 3) return { text: 'look at the wood', act: () => this.hud.say('Toma', this.refusal(), 4.5) };
      if (journey.beaten(place.id)) return { text: 'light the beacon', act: () => this.light() };
    }
    return null;
  }

  private refusal(): string {
    const left = Object.values(PLACES).filter((p) => p.boss && !this.journey.bossDown(p.id));
    return left.length === 1 ? `Not yet. While ${left[0]!.name.toLowerCase()} is theirs, they would put it out within the hour.` : `Not yet. ${left.length === 3 ? 'Three' : 'Two'} of them hold the paths. They would put it out within the hour.`;
  }

  get prompt(): string | null {
    return this.option()?.text ?? null;
  }

  /** True when the press was used. */
  use(): boolean {
    const o = this.option();
    o?.act();
    return !!o;
  }

  /** Coins for him. They fly to him from where they lay. */
  private earn(n: number, x?: number, y?: number, z?: number): void {
    this.fight.player.pack!.coins += n;
    this.hud.earned(n);
    this.events.emit('coins', { n });
    if (x === undefined) return;
    const m = this.me.mover;
    for (let i = 0; i < Math.min(16, 4 + n / 3); i++) this.bursts.add({ x, y: y!, z: z!, vx: (m.x - x) * 1.1 + this.rng.range(-1, 1), vy: this.rng.range(1, 3), vz: (m.z - z!) * 1.1 + this.rng.range(-1, 1), life: this.rng.range(0.6, 1), code: code('o'), color: GOLD, size: 0.085, drag: 0.6, gravity: 6, glow: true, delay: this.rng.range(0, 0.25) }, this.world.time);
  }

  private take(l: Finds['lying'][number]): void {
    const pack = this.fight.player.pack!;
    if (isCharm(l.what)) {
      pack.charms.add(l.what);
      this.hud.toast(`${CHARMS[l.what].name}: ${CHARMS[l.what].note}`, 'gold');
    } else if (pack.add(l.what)) this.hud.toast(`${ITEMS[l.what].name}  ${ITEMS[l.what].note}`, 'gold');
    else return this.hud.toast(`he cannot carry another ${ITEMS[l.what].name.toLowerCase()}`, 'dim');
    l.taken = true;
    if (l.key) this.journey.taken.add(l.key);
    this.events.emit('take', { what: l.what });
    for (let i = 0; i < 10; i++) this.bursts.add({ x: l.x, y: l.y + 0.35, z: l.z, vx: this.rng.range(-1, 1), vy: this.rng.range(0.6, 2), vz: this.rng.range(-1, 1), life: 0.7, code: code(this.rng.next() < 0.5 ? '+' : '*'), color: GOLD, size: 0.07, drag: 2, gravity: 1, glow: true }, this.world.time);
    this.keep();
  }

  private speak(person: Person): void {
    const talk = person.talk.find((t) => !t.when || t.when(this.journey))!;
    this.said = { person, at: 0, lines: talk.lines.map(([who, text]) => ({ who, text: typeof text === 'string' ? text : text(this.journey) })) };
    this.show();
    this.events.emit('talk', { person });
  }
  private show(): void {
    const l = this.said!.lines[this.said!.at]!;
    this.hud.speech = l;
    this.events.emit('line', null);
  }
  private next(): void {
    const s = this.said!;
    if (++s.at < s.lines.length) return this.show();
    this.hud.speech = null;
    this.said = null;
    const { person } = s;
    const key = `met:${person.who}`;
    if (this.journey.taken.has(key)) return;
    this.journey.taken.add(key);
    if (person.gift) {
      this.fight.player.pack!.add(person.gift);
      this.hud.toast(`${person.name} gives him: ${ITEMS[person.gift].name.toLowerCase()}`, 'gold');
      this.events.emit('take', { what: person.gift satisfies ItemName });
    }
    this.keep();
  }

  private light(): void {
    this.journey.lit = true;
    this.world.burning = true;
    this.events.emit('lit', null);
    this.keep();
  }

  step(dt: number): void {
    this.frame++;
    const { place, world, bursts, rng } = this;
    const m = this.me.mover;
    this.finds.step(dt, world.time);
    if (this.frame % 30 === 0) this.gather();
    if (this.said && this.distance(this.said.person.x, this.said.person.z) > 4) {
      this.said = null;
      this.hud.speech = null;
    }
    if (this.said && m.speed < 0.2) m.heading += wrap(Math.atan2(this.said.person.x - m.x, this.said.person.z - m.z) - m.heading) * 0.08;
    for (const { person, actor } of this.people) {
      // They turn to him when he is near.
      const d = this.distance(person.x, person.z);
      const want = d < 5 ? Math.atan2(m.x - person.x, m.z - person.z) : person.heading;
      actor.mover.heading += wrap(want - actor.mover.heading) * 0.05;
    }
    // Small lights rise from things worth taking, and embers from the paths that lead on.
    if (this.frame % 9 === 0) {
      for (const l of this.finds.lying) {
        if (l.taken || Math.hypot(l.x - m.x, l.z - m.z) > 26) continue;
        const color = isCharm(l.what) ? JADE : GOLD;
        bursts.add({ x: l.x + rng.range(-0.22, 0.22), y: l.y + 0.35, z: l.z + rng.range(-0.22, 0.22), vx: 0, vy: rng.range(0.5, 1.1), vz: 0, life: 1.7, code: code(rng.pick(['.', '+', '*', "'"])), color, size: 0.09, drag: 0.4, glow: true }, world.time);
      }
    }
    if (this.frame % 7 === 0) {
      for (const e of place.exits) {
        const d = this.distance(e.x, e.z);
        if (d < 3) continue;
        const goal = e.to === this.onward;
        const a = rng.range(0, 6.28);
        const r = goal ? rng.range(0, 0.35) : rng.range(0.3, 1.5);
        const [x, z] = [e.x + Math.cos(a) * r, e.z + Math.sin(a) * r];
        bursts.add({ x, y: world.solids.floor(x, z, world.terrain.height(x, z), 0.5).y + 0.1, z, vx: 0, vy: goal ? rng.range(2, 5) : rng.range(0.7, 1.7), vz: 0, life: 2.6, code: code(rng.pick(goal ? ['|', '|', '^', 'I'] : ['*', "'", '.', '^'])), color: goal ? SIGN : EMBER, size: (goal ? 0.11 : 0.05) + 0.0028 * d, drag: 0.15, glow: true }, world.time);
      }
    }
    this.borders();
  }

  private borders(): void {
    const { place } = this;
    const m = this.me.mover;
    if (this.fight.player.dead) return;
    const out = place.exits.find((e) => Math.hypot(m.x - e.x, m.z - e.z) < 1.9);
    if (out && !this.left) {
      if (this.calm) {
        this.left = true;
        this.keep();
        this.events.emit('leave', { exit: out });
      } else if (this.frame - this.warned > 180) {
        this.warned = this.frame;
        this.hud.toast('not while they are after him', 'red');
      }
    }
    const { x, z, r } = place.bounds;
    const d = Math.hypot(m.x - x, m.z - z);
    if (d <= r) return;
    m.x = x + ((m.x - x) / d) * r;
    m.z = z + ((m.z - z) / d) * r;
    if (this.frame - this.warned > 240) {
      this.warned = this.frame;
      this.hud.toast('no path leads on from here', 'dim');
    }
  }

  /** The next place on the way to the mark on his map. */
  private get onward(): PlaceId | null {
    const { ping } = this.journey;
    return ping && ping !== this.place.id ? this.journey.way(this.place.id, ping)[0] ?? null : null;
  }

  /** Where the names of the paths are written in the view. */
  *signs(): Generator<{ at: THREE.Vector3; text: string; d: number; goal?: boolean }> {
    const at = new THREE.Vector3();
    const next = this.onward;
    for (const e of this.place.exits) {
      const d = this.distance(e.x, e.z);
      yield { at: at.set(e.x, this.world.terrain.height(e.x, e.z) + 2.7, e.z), text: PLACES[e.to].name, d, goal: e.to === next };
    }
    for (const { person, actor } of this.people) if (!actor.hidden) yield { at: at.set(person.x, actor.mover.y + 1.95 * actor.manner.scale, person.z), text: person.name, d: this.distance(person.x, person.z) + 12 };
  }

  dispose(): void {
    for (const off of this.offs) off();
  }
}
