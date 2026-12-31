import * as THREE from 'three';
import type { Actor } from '../actors/actor';
import { REST_COMMAND, wrap } from '../actors/mover';
import { COMBAT } from '../content/moves';
import type { Fight } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import { extra, type Bout } from '../combat/bout';
import { QUIVER } from '../content/bow';
import { loot, RARITIES, type Prize } from '../content/chests';
import { CHARMS, ITEMS, KEYS, type CharmName, type ItemName, type KeyName } from '../content/items';
import { WEAPONS, type Arms } from '../content/weapons';
import { CAMP_COINS, coinsFor, ROUND_DANGER, STROKE_COINS } from '../content/gear';
import { Tally } from '../combat/tally';
import type { KindName } from '../content/fighters';
import { passed, PLACES, type Exit, type Person, type Place, type PlaceId, type Work } from '../content/places';
import { Events } from '../core/events';
import { Rng } from '../core/rng';
import type { Emblem } from '../content/emblems';
import type { Hud } from '../ui/hud';
import type { Bursts } from '../world/bursts';
import { Chests, SPILL, type Chest } from '../world/chests';
import { Finds, type Thing } from '../world/finds';
import { code } from '../world/letters';
import type { World } from '../world/scene';
import { deed, early, goal, opened, placeOf, standing, worksOf, type Goal } from './goals';
import type { Journey } from './journey';
import { CLOSED, type Deed } from '../content/objectives';

const GOLD = [2.7, 1.5, 0.35] as const;
const JADE = [0.7, 2.2, 1.1] as const;
const EMBER = [2.5, 0.8, 0.2] as const;
const SIGN = [0.6, 1.5, 3.0] as const;
const DROP_CHANCE = 0.3;
/** Frames after a talk in which nobody new notices him. */
const AFTER_TALK = 360;
const isCharm = (t: Thing): t is CharmName => t in CHARMS;
const isKey = (t: Thing): t is KeyName => t in KEYS;
export const nameOf = (t: Thing): string => (isCharm(t) ? CHARMS[t].name : isKey(t) ? KEYS[t].name : ITEMS[t].name);
/** Which key a group had, once it is his. */
const owed = (place: PlaceId, camp: number): string => `key:${place}:${camp}`;
const COLORS = { bronzeKey: [1.9, 0.8, 0.3], goldKey: [3, 1.8, 0.4] } as const;

/** What there is to do in a place besides fighting: things to take, people to speak to, paths to follow, a fire to light. */
export class Roam {
  readonly finds: Finds;
  readonly chests: Chests;
  /** What is still on its way out of a chest. */
  private spill: { at: number; act: () => void; own?: () => void }[] = [];
  private clock = 0;
  /** The last man struck out of the dark, and where the last one fell. */
  private struck: Fighter | null = null;
  private fell = { x: 0, y: 0, z: 0 };
  readonly events = new Events<{ leave: { exit: Exit }; take: { what: Thing }; chest: { chest: Chest; opens: boolean }; talk: { person: Person }; line: null; lit: null; spark: null; seal: { strokes: number }; work: { work: Work; at: number }; soon: { work: Work; at: number }; road: { exit: Exit }; coins: { n: number } }>();
  readonly people: { person: Person; actor: Actor }[];
  /** Which roads had a barrier when he came in, in the order they were built. */
  private readonly barred: readonly PlaceId[];
  private readonly rng: Rng;
  private readonly me: Actor;
  private readonly offs: (() => void)[] = [];
  private frame = 0;
  private readonly tally: Tally;
  private warned = -999;
  private left = false;
  /** Where the story lets him go, as it stood a moment ago. */
  private open: ReadonlySet<PlaceId>;
  private hindered = -999;
  /** The conversation he is in. */
  private said: { person: Person; passing: boolean; heard: string; lines: { who: string; text: string }[]; at: number } | null = null;

  constructor(readonly place: Place, private readonly world: World, private readonly fight: Fight, private readonly bout: Bout, private readonly journey: Journey, private readonly hud: Hud, private readonly bursts: Bursts) {
    this.me = world.player;
    this.tally = new Tally(fight);
    this.open = opened(journey);
    this.rng = new Rng(world.def.seed * 977 + 5);
    this.finds = new Finds(world.list);
    place.finds.forEach((f, i) => {
      const key = `${place.id}:${i}`;
      if (journey.taken.has(key)) return;
      const ground = world.terrain.height(f.x, f.z);
      const y = f.up === undefined ? ground : world.solids.floor(f.x, f.z, ground, f.up).y;
      this.finds.add(f.what, f.x, Math.max(y, world.water?.levelAt(f.x, f.z) ?? -1e4), f.z, key);
    });
    this.chests = new Chests(world.list);
    place.chests?.forEach((c, i) => {
      const key = `chest:${place.id}:${i}`;
      const ground = world.terrain.height(c.x, c.z);
      this.chests.add(c, c.up === undefined ? ground : world.solids.floor(c.x, c.z, ground, c.up).y, key, journey.taken.has(key), world.solids);
    });
    const first = 1 + place.enemies.length;
    this.barred = place.exits.filter((e) => !this.open.has(e.to)).map((e) => e.to);
    this.people = place.people.map((person, i) => ({ person, actor: world.actors[first + i]! }));
    this.offs.push(
      fight.events.on('dead', ({ who }) => {
        if (who.team === 0) return;
        this.fell = { x: who.x, y: who.mover.y, z: who.z };
        const me = fight.player;
        if (who === this.struck && me.pack!.charms.has('wolfTooth')) me.resolve = Math.min(COMBAT.resolve, me.resolve + 1);
        const kind = place.enemies[fight.fighters.indexOf(who) - 1] as Exclude<KindName, 'toma'>;
        this.earn(coinsFor(kind, place.danger + ROUND_DANGER * journey.round), who.x, who.mover.y + 0.8, who.z);
        // The arrows he had left are as good as any.
        if (who.kind.range && kind !== 'thrower') this.arrows(kind === 'marksman' ? 5 : 3, who.x, who.mover.y + 0.8, who.z);
        const boss = !!who.kind.phases;
        if (!boss && this.rng.next() > DROP_CHANCE) return;
        const roll = this.rng.next();
        // Whoever throws clay pots has other things in his bag.
        if (kind === 'thrower') return this.finds.drop('smoke', who.x, who.mover.y, who.z);
        this.finds.drop(boss || roll < 0.18 ? 'salve' : roll < 0.45 ? 'gourd' : 'riceBall', who.x + this.rng.range(-0.5, 0.5), who.mover.y, who.z + this.rng.range(-0.5, 0.5));
      }),
      bout.events.on('cleared', ({ index }) => {
        journey.clear(place.id, index);
        const strokes = this.tally.strokes();
        this.tally.clear();
        this.earn(CAMP_COINS + STROKE_COINS * (strokes - 1));
        this.hud.stamp(strokes);
        this.events.emit('seal', { strokes });
        this.keys(index);
        this.spoils(index);
        this.keep();
        if (place.camps[index]!.stand) this.feed();
      }),
      bout.events.on('again', () => {
        this.tally.clear();
        if (this.caught) this.muster();
      }),
      this.tally.off,
      fight.events.on('riposte', (r) => void (r.stun && r.who.team && this.did('parry'))),
      fight.events.on('blow', (b) => {
        if (b.from.team === 0) this.struck = b.unseen && b.outcome === 'hit' ? b.to : null;
        if (b.from.team === 0 && b.unseen && b.outcome === 'hit') journey.darken(5);
        else if (b.move === 'firstCut' && b.from.team === 0 && b.outcome === 'hit') journey.darken(-4);
      }),
    );
    for (const { person, actor } of this.people) {
      const { held } = person;
      if (!held || !journey.worked(place.id, held.work)) continue;
      actor.manner.idle = held.pose;
      actor.mover.place(held.to[0], held.to[1], person.heading);
    }
    this.gather();
    if (this.caught && !journey.lit) this.muster();
    fight.player.pack!.stock();
    // Groups that were beaten before anybody looked for keys on them.
    for (const i of journey.cleared.get(place.id) ?? []) this.keys(i, true);
    // The same for weapons, wherever it was that he passed them.
    for (const [p, camps] of journey.cleared) for (const i of camps) {
      const { gives } = PLACES[p].camps[i]!;
      if (gives && !fight.player.pack!.owns(gives)) this.give(gives);
    }
  }

  /** What he fought with lies there, and flies to whoever beat him. */
  private spoils(camp: number): void {
    const { gives } = this.place.camps[camp]!;
    const me = this.fight.player;
    if (!gives || me.pack!.owns(gives)) return;
    me.pack!.found.add(gives);
    const { fell, rng } = this;
    for (let i = 0; i < 70; i++) {
      const a = rng.range(0, 6.28);
      const out = rng.range(0.3, 1.8);
      this.bursts.add({ x: fell.x, y: fell.y + 0.5, z: fell.z, vx: Math.cos(a) * out, vy: rng.range(2, 5.4), vz: Math.sin(a) * out, life: rng.range(0.9, 2), code: code(rng.pick(['*', '+', '/', "'"])), color: GOLD, size: rng.range(0.08, 0.13), drag: 1, gravity: 4, glow: true, delay: rng.range(0, 0.5) }, this.world.time);
    }
    this.spill.push({ at: this.clock + 1.5, act: () => this.award({ arms: gives }) });
  }

  /** The last of a group had a key on him. */
  private keys(camp: number, late = false): void {
    const key = this.place.camps[camp]?.key;
    if (!key || this.journey.taken.has(owed(this.place.id, camp))) return;
    this.journey.taken.add(owed(this.place.id, camp));
    this.fight.player.pack!.keys[key]++;
    const { fell } = this;
    const m = this.me.mover;
    if (!late) for (let i = 0; i < 22; i++) this.bursts.add({ x: fell.x, y: fell.y + 0.8, z: fell.z, vx: (m.x - fell.x) * 1.1 + this.rng.range(-0.8, 0.8), vy: this.rng.range(1.5, 3.4), vz: (m.z - fell.z) * 1.1 + this.rng.range(-0.8, 0.8), life: this.rng.range(0.7, 1.2), code: code(this.rng.pick(['F', '?', '*', '+'])), color: COLORS[key], size: 0.11, drag: 0.6, gravity: 6, glow: true, delay: this.rng.range(0, 0.3) }, this.world.time);
    this.spill.push({ at: this.clock + (late ? 1.5 : 0.8), act: () => {
      this.hud.pop('key', { ink: key === 'goldKey' ? 'yellow' : 'violet' });
      this.events.emit('take', { what: key });
    } });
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

  /** Puts it into his bag, once. The sight of it may come later. */
  private settle(s: { own?: () => void }): void {
    const { own } = s;
    delete s.own;
    own?.();
  }

  /** Writes down where he is and what he has. */
  keep(): void {
    const { journey } = this;
    const p = this.fight.player;
    // What still flies towards him is his already.
    for (const s of this.spill) this.settle(s);
    journey.health = p.dead ? p.kind.health : p.health;
    journey.bag = p.pack!.data(p.arms);
    journey.save();
  }

  /** People come out of their houses once it is quiet. */
  private gather(): void {
    const quiet = this.journey.beaten(this.place.id);
    // While he holds the hill, his friends hold the paths below it.
    const away = this.caught && !this.journey.lit;
    for (const { person, actor } of this.people) actor.hidden = away || (!!person.after && !quiet) || !!(person.since && !person.since(this.journey));
  }

  private distance(x: number, z: number): number {
    return Math.hypot(this.me.mover.x - x, this.me.mover.z - z);
  }

  /** What there is to do now, as it stood a moment ago. */
  goal: Goal | null = null;
  private aim(): void {
    const pack = this.fight.player.pack!;
    this.goal = goal(this.journey, { upgrades: Object.values(pack.gear).reduce((a, b) => a + b, 0), charms: pack.charms, arms: pack.found });
    this.roads();
  }
  /** A road opens with the step that leads there: what blocked it falls over. */
  private roads(): void {
    const was = this.open;
    this.open = opened(this.journey);
    if (this.open.size === was.size) return;
    const { place, world, bursts, rng } = this;
    const shut = place.exits.filter((e) => !was.has(e.to));
    for (const e of shut) {
      if (!this.open.has(e.to)) continue;
      world.gates.open(this.barred.indexOf(e.to));
      this.hud.pop('mark', { ink: 'blue' });
      this.events.emit('road', { exit: e });
      const [x, z] = [e.x + Math.sin(e.heading) * 1.7, e.z + Math.cos(e.heading) * 1.7];
      for (let i = 0; i < 60; i++) {
        const across = rng.range(-2.6, 2.6);
        const [px, pz] = [x + Math.cos(e.heading) * across, z - Math.sin(e.heading) * across];
        bursts.add({ x: px, y: world.terrain.height(px, pz) + rng.range(0.1, 1.4), z: pz, vx: -Math.sin(e.heading) * rng.range(0, 3), vy: rng.range(0.5, 3), vz: -Math.cos(e.heading) * rng.range(0, 3), life: rng.range(0.7, 1.6), code: code(rng.pick(['/', '|', '-', "'", '.', '%'])), color: [0.8, 0.62, 0.42], size: 0.11, drag: 1.3, gravity: 5, delay: rng.range(0, 0.9) }, world.time);
      }
    }
  }
  /** He has tried something for the first time. */
  private did(d: Deed): void {
    if (this.journey.taken.has(deed(d))) return;
    this.journey.taken.add(deed(d));
    this.aim();
  }

  /** Where the next step leads: a man, a friend, a thing, the fire, or the path to another place. */
  private get spot(): { x: number; z: number } | null {
    const t = this.goal?.step?.test;
    if (!t) return null;
    const { place } = this;
    const to = placeOf(t);
    if (to && to !== place.id) return place.exits.find((e) => e.to === this.journey.way(place.id, to, this.open)[0]) ?? null;
    if ('beat' in t) {
      const m = this.me.mover;
      // Whoever need not be beaten is never pointed at, so between two waves there is no arrow.
      const spare = new Set(place.camps.flatMap((c) => (extra(c) ? c.who.map((w) => this.fight.fighters[w.enemy + 1]!) : [])));
      const those = this.fight.fighters.filter((f) => f.team === 1 && !f.dead && !f.away && (t.camp === undefined ? !spare.has(f) : place.camps[t.camp]!.who.some((w) => this.fight.fighters[w.enemy + 1] === f)));
      return those.sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0] ?? null;
    }
    if ('meet' in t) return this.people.find((p) => p.person.who === t.meet && !p.actor.hidden)?.actor.mover ?? null;
    if ('work' in t) return worksOf(t).filter((i) => !this.journey.worked(place.id, i)).map((i) => place.works![i]!).sort((a, b) => this.distance(a.x, a.z) - this.distance(b.x, b.z))[0] ?? null;
    if ('light' in t || ('did' in t && (t.did === 'wood' || t.did === 'spark'))) return place.fire ?? null;
    return null;
  }
  /** Which way and how far, for the list of goals. */
  get lead(): { x: number; z: number; d: number } | null {
    const s = this.spot;
    return s && { x: s.x, z: s.z, d: this.distance(s.x, s.z) };
  }

  /** What E would do right now. */
  private option(): { text: string; sign: Emblem; act: () => void } | null {
    const m = this.me.mover;
    const { said, place, journey } = this;
    if (said) return { text: said.at < said.lines.length - 1 ? 'go on' : 'nod', sign: 'next', act: () => this.next() };
    if (this.fight.player.act || this.fight.player.dead) return null;
    const thing = this.finds.near(m.x, m.y, m.z);
    if (thing) return { text: `take the ${nameOf(thing.what).toLowerCase()}`, sign: 'take', act: () => this.take(thing) };
    const chest = this.chests.near(m.x, m.y, m.z);
    if (chest && m.mode !== 'hang') {
      const { key, name } = RARITIES[chest.def.rarity];
      const can = !key || this.fight.player.pack!.keys[key] > 0;
      return { text: can ? `open: ${name.toLowerCase()}` : `needs a ${KEYS[key].name.toLowerCase()}`, sign: can ? 'chest' : 'key', act: () => this.unlock(chest) };
    }
    if (!this.calm) return null;
    const todo = place.works?.findIndex((w, i) => this.due(i) && this.distance(w.x, w.z) < w.reach) ?? -1;
    if (todo >= 0) {
      const w = place.works![todo]!;
      return { text: w.text, sign: w.kind, act: () => this.work(w, todo) };
    }
    const soon = place.works?.findIndex((w, i) => w.early && !journey.worked(place.id, i) && this.distance(w.x, w.z) < w.reach) ?? -1;
    if (soon >= 0) return { text: 'not yet', sign: place.works![soon]!.kind, act: () => this.tooSoon(place.works![soon]!) };
    const near = this.people.find((p) => !p.actor.hidden && this.loose(p.person) && this.distance(p.actor.mover.x, p.actor.mover.z) < 2.3 && Math.abs(p.actor.mover.y - this.fight.player.mover.y) < 2);
    if (near) return { text: `speak to ${near.person.name}`, sign: 'speak', act: () => this.speak(near.person) };
    const { fire } = place;
    if (fire && !journey.lit && !this.caught && this.distance(fire.x, fire.z) < fire.reach) {
      if (!journey.beaten(place.id)) return null;
      if (journey.bosses < 3 || early(journey, (t) => 'did' in t && t.did === 'spark')) return { text: 'look at the wood', sign: 'speak', act: () => this.wood() };
      return { text: 'light the beacon', sign: 'fire', act: () => this.kindle() };
    }
    return null;
  }

  private refusal(): string[] {
    const { journey } = this;
    if (!journey.bossDown('cape')) return ['Dry, and stacked well. He left this one standing for me.', journey.bossDown('horde') ? 'Arslan would see it from his cape before Iki does. Him first.' : 'A hundred riders would put it out before Iki sees it. The riders first. Then Arslan.'];
    return journey.bosses < 3 ? ['Not yet. Their captains still hold the paths.'] : ['Not yet. The thirty-one are still in their cages.'];
  }

  /** Finds out why this one is still standing. */
  private wood(): void {
    for (const l of this.refusal()) this.hud.say('Toma', l, 4.2);
    this.did('wood');
    this.keep();
  }

  /** He lays a hand on it and thinks better of it. A bell hums a little all the same. */
  private tooSoon(w: Work): void {
    if (this.frame - this.touched < 240) return;
    this.touched = this.frame;
    this.hud.say('Toma', w.early!, 3.6);
    this.events.emit('soon', { work: w, at: this.world.terrain.height(w.x, w.z) });
  }
  private touched = -240;
  private quiet = 0;

  /** Something to be done here whose turn has come. */
  private due(i: number): boolean {
    const { place, journey } = this;
    return !journey.worked(place.id, i) && !early(journey, (t) => 'work' in t && t.work === place.id && worksOf(t).includes(i));
  }

  get prompt(): { text: string; sign: Emblem } | null {
    const o = this.option();
    return o && { text: o.text, sign: o.sign };
  }

  /** True when the press was used. */
  use(): boolean {
    const o = this.option();
    o?.act();
    return !!o;
  }

  /** Tries a lid. What is inside flies up and comes to him, one thing after another. */
  private unlock(c: Chest): void {
    const { rng, bursts, hud, journey } = this;
    const { pack } = this.fight.player;
    const r = RARITIES[c.def.rarity];
    if (r.key && !pack!.keys[r.key]) {
      this.chests.touch(c, false);
      this.events.emit('chest', { chest: c, opens: false });
      return hud.pop('key', { no: true, ink: r.key === 'goldKey' ? 'yellow' : 'violet' });
    }
    if (r.key) pack!.keys[r.key]--;
    this.chests.touch(c, true);
    this.events.emit('chest', { chest: c, opens: true });
    journey.taken.add(c.key);
    const got = loot(c.def, this.place.danger + ROUND_DANGER * this.journey.round, rng);
    const from = c.y + 0.45 * r.scale;
    this.me.mover.bend(26);
    this.me.mover.heading = Math.atan2(c.x - this.me.mover.x, c.z - this.me.mover.z);
    const rank = Object.keys(RARITIES).indexOf(c.def.rarity);
    for (let i = 0; i < 26 + rank * 26; i++) {
      const a = rng.range(0, 6.28);
      const out = rng.range(0.2, 1.1 + rank * 0.3);
      bursts.add({ x: c.x, y: from, z: c.z, vx: Math.cos(a) * out, vy: rng.range(1.5, 3.6 + rank), vz: Math.sin(a) * out, life: rng.range(0.7, 1.5 + rank * 0.25), code: code(rng.pick(['*', '+', 'o', "'", '$'])), color: rng.next() < 0.6 ? r.glow : GOLD, size: rng.range(0.07, 0.12), drag: 1.1, gravity: 4, glow: true, delay: SPILL + rng.range(0, 0.25) }, this.world.time);
    }
    const next = (after: number, act: () => void, own?: () => void): void => void this.spill.push({ at: this.clock + SPILL + after, act, own });
    next(0.1, () => this.shower(this.worth(got.coins), c.x, from, c.z), () => void (pack!.coins += this.worth(got.coins)));
    const fits: boolean[] = [];
    got.items.forEach((what, i) => next(0.5 + i * 0.55, () => {
      // What does not fit in his bag stays beside the chest.
      if (fits[i]) hud.pop(what, { to: 'food' });
      else this.finds.drop(what, c.x + Math.sin(c.def.turn) * 0.9, c.y, c.z + Math.cos(c.def.turn) * 0.9);
      this.events.emit('take', { what });
    }, () => void (fits[i] = pack!.add(what))));
    let shafts = 0;
    next(0.35, () => shafts && this.fight.events.emit('gather', { at: new THREE.Vector3(c.x, from, c.z), n: shafts }), () => void (shafts = pack!.found.has('bow') ? pack!.gather(3 + rank) : 0));
    const { prize } = got;
    if (prize) next(0.6 + got.items.length * 0.55, () => this.award(prize), () => this.own(prize));
    this.keep();
  }

  /** For the quiver, if he has one. */
  private arrows(n: number, x: number, y: number, z: number): void {
    const pack = this.fight.player.pack!;
    if (!pack.found.has('bow') || !(n = pack.gather(n))) return;
    this.fight.events.emit('gather', { at: new THREE.Vector3(x, y, z), n });
  }

  /** Something there is only one of goes into his bag. A bow comes with arrows. */
  private own(p: Prize): void {
    const pack = this.fight.player.pack!;
    if ('charm' in p) return void pack.charms.add(p.charm);
    if (p.arms === 'bow' && !pack.found.has('bow')) pack.found.add('bow'), pack.gather(QUIVER.start);
    pack.found.add(p.arms);
  }

  /** A weapon is his from now on, and hangs on him. */
  private give(arms: Arms): void {
    const pack = this.fight.player.pack!;
    this.own({ arms });
    // Word gets round. From now on they have bows as well.
    if (arms === 'bow') this.bout.arm(true);
    this.world.dress(pack.gear.armour, pack.arms);
  }

  /** He sees what he has won. */
  private award(p: Prize): void {
    const me = this.fight.player;
    if ('arms' in p) {
      this.give(p.arms);
      me.wants = p.arms;
      this.hud.pop(p.arms);
      this.hud.say(WEAPONS[p.arms].name, WEAPONS[p.arms].note, 4.5);
    } else {
      const c = CHARMS[p.charm];
      this.own(p);
      me.fit();
      this.hud.pop(p.charm);
      this.hud.say(c.name, c.note, 4.5);
      this.events.emit('take', { what: p.charm });
    }
    this.keep();
  }

  /** Coins for him. They fly to him from where they lay. */
  private earn(sum: number, x?: number, y?: number, z?: number): void {
    const n = this.worth(sum);
    this.fight.player.pack!.coins += n;
    this.shower(n, x, y, z);
  }
  private worth(sum: number): number {
    return Math.round(sum * (this.fight.player.pack!.charms.has('holedCoin') ? CHARMS.holedCoin.coins : 1));
  }
  private shower(n: number, x?: number, y?: number, z?: number): void {
    this.hud.earned(n);
    this.events.emit('coins', { n });
    if (x === undefined) return;
    const m = this.me.mover;
    for (let i = 0; i < Math.min(16, 4 + n / 3); i++) this.bursts.add({ x, y: y!, z: z!, vx: (m.x - x) * 1.1 + this.rng.range(-1, 1), vy: this.rng.range(1, 3), vz: (m.z - z!) * 1.1 + this.rng.range(-1, 1), life: this.rng.range(0.6, 1), code: code('o'), color: GOLD, size: 0.085, drag: 0.6, gravity: 6, glow: true, delay: this.rng.range(0, 0.25) }, this.world.time);
  }

  private take(l: Finds['lying'][number]): void {
    const pack = this.fight.player.pack!;
    if (isKey(l.what)) {
      pack.keys[l.what]++;
      this.hud.pop('key', { ink: l.what === 'goldKey' ? 'yellow' : 'violet' });
    } else if (isCharm(l.what)) {
      pack.charms.add(l.what);
      this.fight.player.fit();
      this.hud.pop(l.what);
      // A charm works from now on, and only words can tell how.
      this.hud.say(CHARMS[l.what].name, CHARMS[l.what].note, 4);
    } else if (pack.add(l.what)) this.hud.pop(l.what, { to: 'food' });
    else return this.hud.pop(l.what, { no: true });
    l.taken = true;
    if (l.key) this.journey.taken.add(l.key);
    this.events.emit('take', { what: l.what });
    for (let i = 0; i < 10; i++) this.bursts.add({ x: l.x, y: l.y + 0.35, z: l.z, vx: this.rng.range(-1, 1), vy: this.rng.range(0.6, 2), vz: this.rng.range(-1, 1), life: 0.7, code: code(this.rng.next() < 0.5 ? '+' : '*'), color: GOLD, size: 0.07, drag: 2, gravity: 1, glow: true }, this.world.time);
    this.keep();
  }

  private speak(person: Person): void {
    const i = person.talk.findIndex((t) => !t.when || t.when(this.journey));
    const talk = person.talk[i]!;
    this.me.mover.putAway();
    const lines = talk.lines.map(([who, text]) => ({ who, text: typeof text === 'string' ? text : text(this.journey) }));
    // Nobody tells him the same thing twice. They only say once more what matters.
    const heard = `said:${this.place.id}:${person.who}:${i}`;
    const old = !talk.passing && this.journey.taken.has(heard);
    this.said = { person, passing: !!talk.passing, heard, at: 0, lines: old ? [talk.again ? { who: person.name, text: talk.again } : lines.filter((l) => l.who !== 'Toma').at(-1)!] : lines };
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
    if (s.passing) return;
    this.journey.taken.add(s.heard);
    if (this.journey.taken.has(key)) return this.keep();
    this.journey.taken.add(key);
    if (person.gift) {
      this.fight.player.pack!.add(person.gift);
      this.hud.pop(person.gift, { to: 'food' });
      this.events.emit('take', { what: person.gift satisfies ItemName });
    }
    this.keep();
  }

  /** Free to speak: not behind bars. */
  private loose(p: Person): boolean {
    return !p.held || this.journey.worked(this.place.id, p.held.work);
  }

  /** A cage, a ship or a bell. Whoever hears it comes. */
  private work(w: Work, i: number): void {
    const { world, bursts, rng, journey } = this;
    journey.work(this.place.id, i);
    world.works.finish(i);
    this.events.emit('work', { work: w, at: world.terrain.height(w.x, w.z) });
    // Several of the same: the words follow the order he does them in, not the places they stand in.
    const kin = this.place.works!.flatMap((o, n) => (o.line && o.text === w.text ? [{ line: o.line, done: journey.worked(this.place.id, n) }] : []));
    if (w.line) this.hud.say('Toma', w.own ? w.line : kin[kin.filter((o) => o.done).length - 1]!.line, 4);
    const called = this.journey.summons(this.place.id, i);
    if (called !== undefined) this.bout.summon(called, w.kind === 'ring' ? 200 : 110);
    const y = world.terrain.height(w.x, w.z);
    if (w.kind === 'ring') {
      // The sound can be seen: rings of letters run out from it.
      for (let k = 0; k < 4; k++) for (let n = 0; n < 40; n++) {
        const a = (n / 40) * Math.PI * 2;
        bursts.add({ x: w.x, y: y + 1.9, z: w.z, vx: Math.cos(a) * 7, vy: 0.1, vz: Math.sin(a) * 7, life: 1.9, code: code(k % 2 ? 'o' : ')'), color: GOLD, size: 0.17, drag: 0.35, gravity: 0, glow: true, delay: 0.42 + k * 0.38 }, world.time);
      }
    } else {
      const color = w.kind === 'burn' ? EMBER : GOLD;
      for (let n = 0; n < 34; n++) bursts.add({ x: w.x + rng.range(-0.5, 0.5), y: y + rng.range(0.3, 1.4), z: w.z + rng.range(-0.5, 0.5), vx: rng.range(-2, 2), vy: rng.range(1, 4), vz: rng.range(-2, 2), life: rng.range(0.6, 1.3), code: code(rng.pick(w.kind === 'burn' ? ['*', '^', "'", 'A'] : ['/', '|', '-', '\\'])), color, size: 0.1, drag: 1.2, gravity: w.kind === 'burn' ? -1.5 : 7, glow: true }, world.time);
    }
    this.aim();
    this.keep();
  }

  /** The wood has caught, and the hill has to be held until it burns. */
  private get caught(): boolean {
    return !!this.place.fire && this.journey.taken.has('did:spark');
  }
  private kindle(): void {
    this.did('spark');
    this.gather();
    this.feed();
    this.hud.say('Toma', 'It has caught. Now it needs time.', 4);
    const first = standing(this.place.id)[0];
    if (first === undefined) return this.light();
    this.bout.summon(first, 330);
    this.events.emit('spark', null);
    this.keep();
  }
  /** The fire takes a step up with every group that does not come down the hill again. */
  private feed(): void {
    const { place, world, journey, bursts, rng } = this;
    const all = standing(place.id);
    const held = all.filter((i) => journey.cleared.get(place.id)?.has(i)).length;
    world.catching = 0.2 + 0.42 * (held / Math.max(1, all.length)) ** 1.4;
    const { fire } = place;
    const y = world.terrain.height(fire!.x, fire!.z);
    for (let n = 0; n < 60 + held * 50; n++) bursts.add({ x: fire!.x + rng.range(-1.2, 1.2), y: y + rng.range(0.6, 2.2), z: fire!.z + rng.range(-1.2, 1.2), vx: rng.range(-2, 2), vy: rng.range(3, 8 + held * 2), vz: rng.range(-2, 2), life: rng.range(1, 2.4), code: code(rng.pick(['*', "'", '^', '.', '+'])), color: EMBER, size: 0.12, drag: 1, gravity: -0.6, glow: true, delay: rng.range(0, 0.5) }, world.time);
    if (held === all.length) this.spill.push({ at: this.clock + 1.6, act: () => this.light() });
  }
  /** After a fall, or after coming back: the fire still glows, and whoever is next sets out again. */
  private muster(): void {
    this.feed();
    const next = standing(this.place.id).find((i) => !this.journey.cleared.get(this.place.id)?.has(i));
    if (next !== undefined) this.spill.push({ at: this.clock + 2.4, act: () => this.bout.rally(next) });
  }

  private light(): void {
    this.journey.lit = true;
    this.world.burning = true;
    this.events.emit('lit', null);
    this.gather();
    this.keep();
  }

  step(dt: number): void {
    this.frame++;
    this.tally.step();
    const { place, world, bursts, rng } = this;
    const m = this.me.mover;
    this.finds.step(dt, world.time);
    this.chests.step(dt, world.time);
    this.clock += dt;
    if (this.spill.length) {
      const now = this.spill.filter((s) => s.at <= this.clock);
      this.spill = this.spill.filter((s) => s.at > this.clock);
      for (const s of now) this.settle(s), s.act();
    }
    // A few quiet seconds afterwards as well, so that a farewell is no trap.
    this.quiet = this.said ? AFTER_TALK : Math.max(0, this.quiet - 1);
    this.bout.polite = this.quiet > 0;
    this.shine();
    if (this.frame % 30 === 0) this.gather();
    if (this.frame % 12 === 1) this.aim();
    if (m.drawn) this.did('draw');
    if (m.drawn && this.fight.player.arms === 'daggers') this.did('daggers');
    if (m.safe && this.fight.hunters().some((f) => f.act?.move?.tell === 'red' && f.act.frame >= f.act.move.windup && f.act.frame <= f.act.move.windup + f.act.move.active && f.reach(this.fight.player) < 4)) this.did('dodge');
    if (this.said && this.distance(this.partner!.mover.x, this.partner!.mover.z) > 4) {
      this.said = null;
      this.hud.speech = null;
    }
    if (this.said && m.speed < 0.2) m.heading += wrap(Math.atan2(this.partner!.mover.x - m.x, this.partner!.mover.z - m.z) - m.heading) * 0.08;
    for (const { person, actor } of this.people) {
      // They turn to him when he is near.
      const { x, z } = actor.mover;
      if (person.held && this.loose(person)) {
        // Out of the cage first, on his own feet.
        const [dx, dz] = [person.held.to[0] - x, person.held.to[1] - z];
        const far = Math.hypot(dx, dz);
        actor.manner.idle = person.held.pose;
        actor.command = far > 0.35 && this.said?.person !== person ? { ...REST_COMMAND, x: (dx / far) * 0.62, z: (dz / far) * 0.62 } : REST_COMMAND;
        if (actor.command !== REST_COMMAND) continue;
      }
      const want = this.distance(x, z) < 5 ? Math.atan2(m.x - x, m.z - z) : person.heading;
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
    // Whatever waits to be done breathes out small signs.
    if (this.frame % 11 === 0) place.works?.forEach((w, i) => {
      if (!this.due(i) || this.distance(w.x, w.z) > 40) return;
      bursts.add({ x: w.x + rng.range(-0.8, 0.8), y: world.terrain.height(w.x, w.z) + (w.kind === 'burn' ? 1 : 2), z: w.z + rng.range(-0.8, 0.8), vx: 0, vy: rng.range(0.5, 1.2), vz: 0, life: 2.2, code: code(rng.pick(['+', "'", '|', '.'])), color: SIGN, size: 0.08 + 0.0025 * this.distance(w.x, w.z), drag: 0.3, glow: true }, world.time);
    });
    if (this.frame % 7 === 0) {
      for (const e of place.exits) {
        const d = this.distance(e.x, e.z);
        if (d < 3 || !this.open.has(e.to)) continue;
        const goal = e.to === this.onward;
        const a = rng.range(0, 6.28);
        const r = goal ? rng.range(0, 0.35) : rng.range(0.3, 1.5);
        const [x, z] = [e.x + Math.cos(a) * r, e.z + Math.sin(a) * r];
        bursts.add({ x, y: world.solids.floor(x, z, world.terrain.height(x, z), 0.5).y + 0.1, z, vx: 0, vy: goal ? rng.range(2, 5) : rng.range(0.7, 1.7), vz: 0, life: 2.6, code: code(rng.pick(goal ? ['|', '|', '^', 'I'] : ['*', "'", '.', '^'])), color: goal ? SIGN : EMBER, size: (goal ? 0.11 : 0.05) + 0.0028 * d, drag: 0.15, glow: true }, world.time);
      }
    }
    this.borders();
  }

  /** Every closed chest stands in its own light: a ring on the floor and letters that climb out of it, higher the rarer it is. */
  private shine(): void {
    const { world, bursts, rng, frame } = this;
    const m = this.me.mover;
    this.chests.all.forEach((c, i) => {
      if (c.open || (frame + i) % 4) return;
      const d = Math.hypot(c.x - m.x, c.z - m.z);
      if (d > 34 || Math.abs(c.y - m.y) > 9) return;
      const r = RARITIES[c.def.rarity];
      const far = 1 + d * 0.03;
      const a = (frame / 4) * 2.4 + i;
      const w = 0.62 * r.scale;
      const [x, z] = [c.x + Math.cos(a) * w, c.z + Math.sin(a) * w];
      const life = 1.5;
      bursts.add({ x, y: c.y + 0.05, z, vx: -Math.sin(a) * 0.25, vy: r.beam / life / 1.6 * rng.range(0.6, 1), vz: Math.cos(a) * 0.25, life, code: code(rng.pick(['|', "'", '+', '*', ':'])), color: r.glow, size: 0.075 * r.scale * far, drag: 0.3, glow: true }, world.time);
      if ((frame + i) % 8 === 0) bursts.add({ x: c.x + rng.range(-0.1, 0.1), y: c.y + 0.5 * r.scale, z: c.z + rng.range(-0.1, 0.1), vx: 0, vy: r.beam / 1.7, vz: 0, life: 1.7, code: code(rng.pick(['|', 'I', '!', '*'])), color: r.glow, size: 0.1 * r.scale * far, drag: 0.2, glow: true }, world.time);
    });
  }

  /** In front of a road that is still blocked he says why. */
  private blocked(e: Exit): void {
    if (this.frame - this.hindered < 900 || !this.calm || this.said) return;
    this.hindered = this.frame;
    this.hud.pop('shut', { no: true });
    this.hud.say('Toma', CLOSED[e.to] ?? 'Not this way. Not yet.', 3.4);
  }

  private borders(): void {
    const { place } = this;
    const m = this.me.mover;
    if (this.fight.player.dead) return;
    const near = place.exits.find((e) => !this.open.has(e.to) && this.distance(e.x, e.z) < 4.4);
    if (near) this.blocked(near);
    const out = place.exits.find((e) => this.open.has(e.to) && passed(e, m));
    if (out && !this.left) {
      if (this.calm) {
        this.left = true;
        this.keep();
        this.events.emit('leave', { exit: out });
      } else if (this.frame - this.warned > 180) {
        this.warned = this.frame;
        this.hud.pop('duel', { no: true });
      }
    }
    const { x, z, r } = place.bounds;
    const d = Math.hypot(m.x - x, m.z - z);
    if (d <= r) return;
    const [ox, oz] = [(m.x - x) / d, (m.z - z) / d];
    m.x = x + ox * r;
    m.z = z + oz * r;
    // The rope holds him, so his legs stop with him.
    const out2 = m.vx * ox + m.vz * oz;
    if (out2 > 0) [m.vx, m.vz] = [m.vx - ox * out2, m.vz - oz * out2];
    if (this.frame - this.warned > 240) {
      this.warned = this.frame;
      this.hud.pop('mark', { no: true });
    }
  }

  /** The next place on the way to the mark on his map. */
  private get onward(): PlaceId | null {
    // His own mark comes first, then the next step of the story.
    const ping = this.journey.ping ?? (this.goal?.step ? placeOf(this.goal.step.test) : null);
    return ping && ping !== this.place.id ? this.journey.way(this.place.id, ping, this.open)[0] ?? null : null;
  }

  /** Where the names of the paths are written in the view. */
  *signs(): Generator<{ at: THREE.Vector3; text: string; d: number; goal?: boolean; shut?: boolean }> {
    const at = new THREE.Vector3();
    const next = this.onward;
    for (const e of this.place.exits) {
      const d = this.distance(e.x, e.z);
      yield { at: at.set(e.x, this.world.terrain.height(e.x, e.z) + 2.7, e.z), text: PLACES[e.to].name, d, goal: e.to === next, shut: !this.open.has(e.to) };
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
  }
}
