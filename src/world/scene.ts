import * as THREE from 'three';
import { Actor } from '../actors/actor';
import { CAST, type Who } from '../actors/cast';
import { MeshBuilder } from '../actors/builder';
import type { PoseName } from '../actors/poses';
import type { MoodName } from '../content/palettes';
import { STEP } from '../core/loop';
import { Rng } from '../core/rng';
import { surfaceMaterials } from '../materials/surface';
import { DrawList } from '../render/drawlist';
import { G, MAX_LAMPS, SHADOW_LAMPS } from '../render/globals';
import type { Pipeline } from '../render/pipeline';
import { Shed } from '../actors/shed';
import { DriftingLeaves } from './drift';
import { addFall, type FallDef } from './falls';
import { Flora } from './flora';
import { addLife, type LifeDef } from './life';
import type { FloraPatch } from '../content/flora';
import { Grass, type GrassLayer } from './grass';
import { addBirds, addFireflies, Fire, setLamp, Weather, type FireDef, type WeatherKind } from './particles';
import { Sky } from './sky';
import { Prints } from './prints';
import { Solids } from './solids';
import { Terrain, type TerrainDef } from './terrain';
import { Bout, type Camp } from '../combat/bout';
import { chamber, floorOf, wayTo, type Tower } from '../content/towers';
import { Fight } from '../combat/fight';
import { Gates, type GateSpot } from './gates';
import type { Fighter } from '../combat/fighter';
import { Pack } from '../combat/pack';
import { KINDS, type KindName } from '../content/fighters';
import type { Arms } from '../content/weapons';
import { foeDamage, foeHealth, foeMail } from '../content/gear';
import { Trees, type TreeKind, type TreeSpot } from './trees';
import { Water, type WaterDef } from './water';
import { Wheel, type WheelDef } from './wheel';
import { Wind } from './wind';
import { Works, type WorkSpot } from './works';

export interface PlayOptions {
  /** Camps he has already beaten here. */
  cleared?: readonly number[];
  /** Camps he has called here, but not beaten. */
  called?: readonly number[];
  pack?: Pack;
  arms?: Arms;
  health?: number;
}

export interface SceneDef {
  title: string;
  /** Who fights here. Enemies stand first in the list of actors, right after the player. */
  fight?: { camps: readonly Camp[]; inTurn?: boolean; delay?: number; danger?: number };
  seed: number;
  mood: MoodName;
  sun: { height: number; azimuth: number };
  clouds: { cover: number; shadow: number };
  /** Haze density, mist density, mist base height, mist falloff. */
  fog: [number, number, number, number];
  wind: { angle: number; strength: number };
  terrain: TerrainDef;
  grass: GrassLayer[];
  water?: WaterDef;
  trees?: { kinds: Record<string, TreeKind>; spots: (height: (x: number, z: number) => number, rng: Rng) => TreeSpot[] };
  leaves?: { count: number; size: number };
  props?: (b: MeshBuilder, height: (x: number, z: number) => number, rng: Rng, solids: Solids) => void;
  /** What people left lying about. Casts no shadow from fires. */
  things?: SceneDef['props'];
  /** Hanging cloth that moves with the wind. */
  cloth?: (b: MeshBuilder, height: (x: number, z: number) => number) => void;
  /** Burning props: emissive meshes inside flames. One that belongs to a work is dark until that is done. */
  fires?: (height: (x: number, z: number) => number) => (FireDef & { work?: number; light: { power: number; reach: number; falloff: number; color: [number, number, number]; lift: number } })[];
  /** Seconds after arriving when the fires catch. */
  igniteAt?: number;
  /** Cages, bells and things to burn. */
  works?: readonly WorkSpot[];
  /** Roads that are still closed. */
  gates?: readonly GateSpot[];
  birds?: { x: number; y: number; z: number; count: number }[];
  fireflies?: { x: number; z: number; radius: number; count: number }[];
  weather?: WeatherKind;
  /** What grows and lives here besides grass and trees, and where water comes down. Bounds: where to plant. */
  flora?: { patches: readonly FloraPatch[]; bounds: { x: number; z: number; r: number } };
  life?: readonly LifeDef[];
  falls?: readonly FallDef[];
  /** Water wheels: the hub, how far round, and how many turns a minute. */
  wheels?: readonly WheelDef[];
  /** Tall buildings, so that people know their way through the doors and over the stairs. */
  towers?: readonly Tower[];
  /** The first one is the player. Without a pose they stand in their own way. `up` is how high above the ground, for people on upper floors. */
  actors: { who: Who; x: number; z: number; heading: number; pose?: PoseName; worn?: number; up?: number }[];
  camera: { yaw: number; pitch: number; distance: number; fov: number; side: number; up: number };
  look?: Partial<{ exposure: number; shafts: number; saturation: number; ink: number; paper: number; shadowTint: [number, number, number]; lightTint: [number, number, number]; bloom: number }>;
}

/** Everything alive in one place. Steps at 60 Hz and publishes to the renderer. */
export class World {
  /** The closed room of a tower somebody stands in. */
  chamber: (p: { x: number; y: number; z: number }) => Tower | null = () => null;
  readonly list = new DrawList();
  readonly wind: Wind;
  readonly sky: Sky;
  readonly terrain: Terrain;
  readonly solids: Solids;
  private readonly prints: Prints;
  readonly water: Water | null;
  readonly weather: Weather;
  readonly actors: Actor[];
  readonly sun: { height: number; azimuth: number };
  time = 0;
  private worn = 0;
  private carried = '';
  private readonly grass: Grass;
  private readonly leaves: DriftingLeaves | null;
  private readonly fires: { fire: Fire; def: ReturnType<NonNullable<SceneDef['fires']>>[number]; level: number; slot: number; near: number }[];
  readonly works: Works;
  readonly gates: Gates;
  private readonly wheels: readonly Wheel[];
  private readonly lampColor = new THREE.Color();
  private stepRing = 0;
  private readonly shed: Shed | null;
  private readonly eyes = new THREE.Vector3();
  private fireLevel: number;
  burning: boolean;
  /** How far a fire has caught that does not burn fully yet, 0 to 1. */
  catching = 0;
  /** Only when the place is played, not when it is looked at. */
  readonly fight: Fight | null = null;
  readonly bout: Bout | null = null;
  /** Whoever in this place can fight, by actor. */
  readonly fighters = new Map<Actor, Fighter>();

  constructor(readonly def: SceneDef, private readonly pipe: Pipeline, noise: Uint8Array, play?: PlayOptions) {
    const rng = new Rng(def.seed);
    const { list } = this;
    const big = pipe.glyphs.big;
    this.sun = { ...def.sun };
    this.burning = def.igniteAt === undefined;
    this.fireLevel = this.burning ? 1 : 0;
    this.wind = new Wind(noise, def.wind.angle, def.wind.strength);
    this.sky = new Sky(def.mood, def.sun.height, def.clouds.cover, def.clouds.shadow, def.fog);
    this.terrain = new Terrain(def.terrain, list);
    this.solids = new Solids(this.terrain);
    this.prints = new Prints(this.terrain, def.terrain, list);
    const height = (x: number, z: number): number => this.terrain.height(x, z);

    if (def.props) {
      const b = new MeshBuilder();
      def.props(b, height, rng, this.solids);
      if (b.triangles) list.add({ mesh: new THREE.Mesh(b.build()), ...surfaceMaterials({ doubleSided: true }) });
    }
    if (def.things) {
      const b = new MeshBuilder();
      def.things(b, height, rng, this.solids);
      if (b.triangles) list.add({ mesh: new THREE.Mesh(b.build()), ...surfaceMaterials({ doubleSided: true }), lamps: false, cascades: 3 });
    }
    if (def.cloth) {
      const b = new MeshBuilder();
      def.cloth(b, height);
      list.add({ mesh: new THREE.Mesh(b.build()), ...surfaceMaterials({ doubleSided: true, sway: true }), lamps: false });
    }
    this.works = new Works(def.works ?? [], height, this.solids, list);
    this.gates = new Gates(def.gates ?? [], height, this.solids, list);
    this.wheels = (def.wheels ?? []).map((w) => new Wheel(w, height, list));
    this.water = def.water ? new Water(def.water, this.terrain, rng, big, list) : null;
    this.grass = new Grass(def.grass, this.terrain, big, list);
    const spots = def.trees?.spots(height, rng) ?? [];
    const trees = def.trees ? new Trees(def.trees.kinds, spots, this.terrain, rng, big, list) : null;
    for (const s of spots) {
      const y = height(s.x, s.z);
      const k = def.trees!.kinds[s.kind]!;
      this.solids.add({ kind: 'round', x: s.x, z: s.z, r: k.girth * (s.scale ?? 1) * 0.85, y0: y - 1, y1: y + k.height[0], thin: true });
    }
    this.leaves = def.leaves && trees ? new DriftingLeaves(def.leaves.count, def.leaves.size, trees.sources, this.terrain, this.water, this.wind, rng, big, list) : null;

    this.actors = def.actors.map((a, i) => {
      const actor = new Actor(i + 1, CAST[a.who].build(a.worn), pipe, this.solids, (x, z) => this.water?.levelAt(x, z) ?? -1e4, this.wind, list);
      if (a.pose) actor.begin(a.pose);
      actor.mover.place(a.x, a.z, a.heading, a.up === undefined ? undefined : height(a.x, a.z) + a.up + 0.3);
      return actor;
    });
    if (play) [this.fight, this.bout] = this.enlist(play);
    const first = this.actors[0];
    this.shed = first ? new Shed(first, big, list) : null;
    G.uActorCount.value = this.actors.length;
    G.uLampCount.value = 0;
    this.fires = (def.fires?.(height) ?? []).map((d) => ({ fire: new Fire(d, rng, big, list), def: d, level: d.work !== undefined && def.works?.[d.work]?.done ? 1 : 0, slot: -1, near: 0 }));
    if (this.fires.length <= MAX_LAMPS) this.fires.forEach((f, i) => ([f.slot, f.near] = [i, 1]));
    for (const b of def.birds ?? []) addBirds(b.x, b.y, b.z, b.count, rng, big, list);
    for (const f of def.fireflies ?? []) addFireflies(f.x, height(f.x, f.z) + 1, f.z, f.radius, f.count, rng, big, list);
    this.grow(new Rng(def.seed + 977), spots, big);
    const [tall] = def.towers ?? [];
    const roof = tall ? { x: tall.x, z: tall.z, turn: tall.turn, half: tall.half + 0.1, top: height(tall.x, tall.z) + floorOf(tall.rooms.length) } : null;
    this.weather = new Weather(rng, this.terrain, def.water?.level ?? -1e4, big, list, roof);
    if (def.weather) this.weather.set(def.weather, true);

    const L = pipe.look;
    L.exposure.value = def.look?.exposure ?? 1.15;
    L.shafts.value = def.look?.shafts ?? 0;
    L.saturation.value = def.look?.saturation ?? 1.12;
    L.ink.value = def.look?.ink ?? 1.9;
    L.paper.value = def.look?.paper ?? 0.36;
    L.bloom.value = def.look?.bloom ?? 1;
    L.shadowTint.value.set(...(def.look?.shadowTint ?? [0.94, 0.98, 1.08]));
    L.lightTint.value.set(...(def.look?.lightTint ?? [1.03, 1.0, 0.95]));
    this.step(0);
  }

  /** Undergrowth, small animals and falling water. */
  private grow(rng: Rng, spots: readonly TreeSpot[], big: THREE.Texture): void {
    const { def, list, terrain, water } = this;
    const levelAt = (x: number, z: number): number => water?.levelAt(x, z) ?? -1e4;
    if (def.flora) {
      const height = (x: number, z: number): number => terrain.height(x, z);
      const mass = new MeshBuilder();
      new Flora(def.flora.patches, {
        height, splat: def.terrain.splat, water: levelAt, bounds: def.flora.bounds,
        taken: (x, z) => this.solids.covers(x, z, height(x, z), 0.12),
        trees: spots.filter((s) => !s.far).map((s) => ({ x: s.x, z: s.z, colors: def.trees!.kinds[s.kind]!.leaves })),
      }, rng, mass, big, list);
      if (mass.triangles) list.add({ mesh: new THREE.Mesh(mass.build()), ...surfaceMaterials({ sway: true }), cascades: 3, lamps: false });
    }
    for (const l of def.life ?? []) addLife(l, l.kind === 'fish' || def.water?.level !== undefined ? levelAt(l.x, l.z) : -1e4, terrain, rng, big, list);
    for (const f of def.falls ?? []) addFall(f, rng, big, list);
  }

  /** Puts his armour on him as good as it is by now, and the bow on his back once he has it. */
  dress(worn: number, arms: readonly Arms[]): void {
    if (this.def.actors[0]?.who !== 'toma' || (worn === this.worn && arms.join() === this.carried)) return;
    [this.worn, this.carried] = [worn, arms.join()];
    this.actors[0]!.wear(CAST.toma.build(worn, arms).geometry);
    // The long weapon he found last hangs on his back, until he takes up another.
    const { skeleton } = this.actors[0]!;
    skeleton.back = [...arms].reverse().find((a) => a === 'spear' || a === 'club' || a === 'great') ?? null;
  }

  private enlist(play: PlayOptions): [Fight, Bout] {
    const { def, solids, actors } = this;
    const { splat } = def.terrain;
    const towers = def.towers ?? [];
    const grounds = towers.map((t) => this.terrain.height(t.x, t.z));
    this.chamber = (p) => chamber(towers, grounds, p);
    const fight = new Fight(def.seed * 131 + 7, {
      height: (x, z) => this.terrain.height(x, z),
      open: (a, b) => solids.clear(a.x, a.y + 1.55, a.z, b.x, b.y + 1.1, b.z, 0.05) > 0.98,
      free: (a, b) => solids.clear(a.x, a.y, a.z, b.x, b.y, b.z, 0.015, true),
      hides: (x, z) => splat(x, z).tall,
      way: (a, b) => wayTo(towers, grounds, a, { x: b.x, y: b.y, z: b.z, high: b.y - this.terrain.height(b.x, b.z) }),
    });
    const camps = def.fight?.camps ?? [];
    const danger = def.fight?.danger ?? 1;
    const enemies = camps.reduce((n, c) => Math.max(n, ...c.who.map((w) => w.enemy + 1)), 0);
    actors.slice(0, enemies + 1).forEach((a, i) => {
      const who = def.actors[i]!.who;
      if (!(who in KINDS)) throw new Error(`${who} cannot fight`);
      // At ease the blade is in its sheath.
      if (who === 'swordsman') Object.assign(a.manner, { idle: 'stand', walk: 'hilt' });
      this.fighters.set(a, i ? fight.add(a, who as KindName, 1, foeHealth(danger), foeDamage(danger), foeMail(KINDS[who as KindName].mail, danger)) : fight.add(a, who as KindName, 0));
    });
    const me = fight.player;
    const start = def.actors[0]!;
    me.pack = play.pack ?? new Pack();
    if (play.arms && me.pack.owns(play.arms)) me.figure.arm(play.arms);
    me.fit();
    this.dress(me.pack.gear.armour, me.pack.arms);
    me.health = me.kind.health;
    const bout = new Bout(fight, camps, solids, { x: start.x, z: start.z, heading: start.heading }, { inTurn: def.fight?.inTurn ?? false, delay: def.fight?.delay ?? 200, cleared: play.cleared ?? [], called: play.called ?? [] });
    me.mover.place(start.x, start.z, start.heading);
    if (play.health) me.health = Math.min(me.kind.health, play.health);
    return [fight, bout];
  }

  get hasFire(): boolean {
    return this.fires.length > 0;
  }

  get fireSpots(): { x: number; y: number; z: number; radius: number; height: number }[] {
    return this.fires.filter((f) => f.def.work === undefined || f.level > 0.2).map((f) => f.def);
  }

  get player(): Actor {
    return this.actors[0]!;
  }

  step(dt: number): void {
    const before = this.time;
    this.time += dt;
    const { igniteAt } = this.def;
    if (igniteAt !== undefined && before < igniteAt && this.time >= igniteAt) this.burning = true;
    this.fireLevel += ((this.burning ? 1 : this.catching) - this.fireLevel) * Math.min(1, dt * 1.5);
    for (const f of this.fires) if (f.def.work !== undefined) f.level += ((this.works.done[f.def.work] ? 1 : 0) - f.level) * Math.min(1, dt * 0.55);
    this.works.step(dt);
    this.gates.step(dt);
    this.wind.step(dt);
    this.sky.step(dt, this.wind.dirX, this.wind.dirZ);
    for (const a of this.actors) a.gaze = this.gazeOf(a);
    const { fight, bout } = this;
    if (fight && bout) {
      if (dt > 0) bout.step();
      // The world holds its breath while two men stand still.
      this.wind.strength = this.def.wind.strength * (1 - 0.82 * bout.hush);
      fight.step(dt, this.time);
      if (this.water?.def.tide) {
        const want = bout.boss ? bout.boss.stage * this.water.def.tide : 0;
        this.water.tide.value += (want - this.water.tide.value) * Math.min(1, dt * 0.35);
      }
      this.fade(dt);
    }
    for (const a of this.actors) if (!this.fighters.has(a)) a.step(dt, this.time);
    for (const a of this.actors) {
      if (a.hidden || this.fighters.get(a)?.pause) continue;
      for (const s of a.animator.landed) {
        if (this.water && this.water.levelAt(s.x, s.z) > s.y + 0.02) this.water.splash(s.x, s.z, Math.min(1.6, s.force * 1.4));
        else this.prints.add(s.x, s.y, s.z, s.yaw, this.time);
      }
    }
    for (const w of this.wheels) w.step(dt);
    this.shed?.step(dt, this.time);
    this.water?.step(dt);
    this.leaves?.step(dt, this.time);
    this.weather.step(dt);
    this.stepRing += dt;
    if (this.water && this.stepRing > 1.1) {
      // Standing in water always sends out rings.
      this.stepRing = 0;
      for (const a of this.actors) {
        const p = a.position;
        if (!a.hidden && this.water.levelAt(p.x, p.z) > p.y + 0.03) this.water.splash(p.x, p.z, 0.8);
      }
    }
  }

  /** People look at whoever is close, and guards only at what they have noticed. */
  private gazeOf(a: Actor): THREE.Vector3 | null {
    const me = this.fighters.get(a);
    if (me && (me.dead || me.away)) return null;
    let best: Actor | null = null;
    if (me?.team === 1) best = me.aware || me.notice > 0.3 ? this.player : null;
    else {
      let near = 8;
      for (const o of this.actors) {
        const f = this.fighters.get(o);
        const d = o === a || f?.dead || f?.away ? near : o.position.distanceTo(a.position);
        if (d < near) [near, best] = [d, o];
      }
      if (me?.target && !me.target.dead) best = me.target.figure as Actor;
    }
    return best ? this.eyes.copy(best.position).setY(best.position.y + 1.55 * best.manner.scale).clone() : null;
  }

  /** The fallen lie a while, then their letters go with the wind. */
  private fade(dt: number): void {
    for (const [a, f] of this.fighters) {
      if (f.team === 0) continue;
      if (!f.dead) a.loss.value = a.thin;
      else if (f.act && f.act.frame >= f.act.frames) a.loss.value = Math.min(1.2, a.loss.value + dt * 0.22);
      a.hidden = f.away || a.loss.value >= 1.2;
    }
  }

  publish(camera: THREE.PerspectiveCamera, alpha = 1): void {
    G.uTime.value = this.time - (1 - alpha) * STEP;
    this.wind.publish();
    this.sky.apply(this.sun.height, this.sun.azimuth, this.weather.storm);
    this.terrain.follow(camera.position.x, camera.position.z);
    this.grass.follow(camera);
    this.water?.follow(this.player.position.x, this.player.position.z);
    this.water?.publish();
    this.leaves?.publish();
    this.actors.forEach((a, i) => a.publish(i, alpha));
    this.pipe.look.wet.value = this.weather.wet;
    const t = this.time;
    if (this.fires.length > MAX_LAMPS) this.share(camera.position);
    this.fires.forEach(({ def, fire, level, slot, near }, i) => {
      const { light } = def;
      const flicker = 0.86 + 0.08 * Math.sin(t * 11.3 + i * 3) + 0.06 * Math.sin(t * 17.9 + i) + 0.05 * Math.sin(t * 5.1 + i * 5);
      const lit = def.work === undefined ? this.fireLevel : level;
      const w = lit < 0.01 ? 0 : lit;
      fire.power.value.x = def.height * (0.25 + 0.75 * w);
      // A young fire is small, not pale.
      fire.power.value.w = Math.min(1, w * 5);
      const sway = Math.sin(t * 8.3 + i) * def.radius * 0.18;
      if (slot >= 0) setLamp(slot, def.x + sway, def.y + def.height * light.lift, def.z + Math.cos(t * 7.1 + i) * def.radius * 0.18, light.reach, this.lampColor.setRGB(...light.color), light.power * flicker * w * near, light.falloff);
    });
  }

  /** Many lamps, few places for them: the ones around him get one, and the two nearest throw shadows. */
  private share(eye: THREE.Vector3): void {
    const order = this.fires.map((f) => ({ f, d: Math.hypot(f.def.x - eye.x, (f.def.y - eye.y) * 1.6, f.def.z - eye.z) - f.def.light.reach * 0.5 - (f.slot >= 0 ? 1.5 : 0) })).sort((a, b) => a.d - b.d);
    const want = new Set(order.slice(0, MAX_LAMPS).map((o) => o.f));
    for (const f of this.fires) {
      if (f.slot < 0) continue;
      f.near = Math.max(0, Math.min(1, f.near + (want.has(f) ? 0.06 : -0.1)));
      if (f.near === 0) f.slot = -1;
    }
    const taken = (n: number) => this.fires.find((f) => f.slot === n);
    for (const f of want) if (f.slot < 0) for (let n = 0; n < MAX_LAMPS; n++) if (!taken(n)) {
      [f.slot, f.near] = [n, 0];
      break;
    }
    const best = order.slice(0, SHADOW_LAMPS).map((o) => o.f);
    for (const f of best) {
      if (f.slot < SHADOW_LAMPS) continue;
      for (let n = 0; n < SHADOW_LAMPS; n++) {
        const o = taken(n);
        if (!o || best.includes(o)) continue;
        [o.slot, f.slot] = [f.slot, n];
        break;
      }
    }
  }

  dispose(): void {
    this.list.dispose();
  }
}
