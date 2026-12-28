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
import { G } from '../render/globals';
import type { Pipeline } from '../render/pipeline';
import { Shed } from '../actors/shed';
import { DriftingLeaves } from './drift';
import { Grass, type GrassLayer } from './grass';
import { addBirds, addFireflies, Fire, setLamp, Weather, type FireDef, type WeatherKind } from './particles';
import { Sky } from './sky';
import { Solids } from './solids';
import { Terrain, type TerrainDef } from './terrain';
import { Trees, type TreeKind, type TreeSpot } from './trees';
import { Water, type WaterDef } from './water';
import { Wind } from './wind';

export interface SceneDef {
  title: string;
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
  /** Hanging cloth that moves with the wind. */
  cloth?: (b: MeshBuilder, height: (x: number, z: number) => number) => void;
  /** Burning props: emissive meshes inside flames. */
  fires?: (height: (x: number, z: number) => number) => (FireDef & { light: { power: number; reach: number; falloff: number; color: [number, number, number]; lift: number } })[];
  /** Seconds after arriving when the fires catch. */
  igniteAt?: number;
  birds?: { x: number; y: number; z: number; count: number }[];
  fireflies?: { x: number; z: number; radius: number; count: number }[];
  weather?: WeatherKind;
  /** The first one is the player. Without a pose they stand in their own way. */
  actors: { who: Who; x: number; z: number; heading: number; pose?: PoseName }[];
  camera: { yaw: number; pitch: number; distance: number; fov: number; side: number; up: number };
  look?: Partial<{ exposure: number; shafts: number; saturation: number; ink: number; paper: number; shadowTint: [number, number, number]; lightTint: [number, number, number]; bloom: number }>;
}

/** Everything alive in one place. Steps at 60 Hz and publishes to the renderer. */
export class World {
  readonly list = new DrawList();
  readonly wind: Wind;
  readonly sky: Sky;
  readonly terrain: Terrain;
  readonly solids: Solids;
  readonly water: Water | null;
  readonly weather: Weather;
  readonly actors: Actor[];
  readonly sun: { height: number; azimuth: number };
  time = 0;
  private readonly grass: Grass;
  private readonly leaves: DriftingLeaves | null;
  private readonly fires: { fire: Fire; def: ReturnType<NonNullable<SceneDef['fires']>>[number] }[];
  private readonly lampColor = new THREE.Color();
  private stepRing = 0;
  private readonly shed: Shed | null;
  private readonly eyes = new THREE.Vector3();
  private fireLevel: number;
  burning: boolean;

  constructor(readonly def: SceneDef, private readonly pipe: Pipeline, noise: Uint8Array) {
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
    const height = (x: number, z: number): number => this.terrain.height(x, z);

    if (def.props) {
      const b = new MeshBuilder();
      def.props(b, height, rng, this.solids);
      if (b.triangles) list.add({ mesh: new THREE.Mesh(b.build()), ...surfaceMaterials({ doubleSided: true }) });
    }
    if (def.cloth) {
      const b = new MeshBuilder();
      def.cloth(b, height);
      list.add({ mesh: new THREE.Mesh(b.build()), ...surfaceMaterials({ doubleSided: true, sway: true }) });
    }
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
      const actor = new Actor(i + 1, CAST[a.who].build(), pipe, this.solids, (x, z) => this.water?.levelAt(x, z) ?? -1e4, this.wind, list);
      if (a.pose) actor.begin(a.pose);
      actor.mover.place(a.x, a.z, a.heading);
      return actor;
    });
    const first = this.actors[0];
    this.shed = first ? new Shed(first, first.look.geometry, big, list) : null;
    G.uActorCount.value = this.actors.length;
    G.uLampCount.value = 0;
    this.fires = (def.fires?.(height) ?? []).map((d) => ({ fire: new Fire(d, rng, big, list), def: d }));
    for (const b of def.birds ?? []) addBirds(b.x, b.y, b.z, b.count, rng, big, list);
    for (const f of def.fireflies ?? []) addFireflies(f.x, height(f.x, f.z) + 1, f.z, f.radius, f.count, rng, big, list);
    this.weather = new Weather(rng, this.terrain, def.water?.level ?? -1e4, big, list);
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

  get hasFire(): boolean {
    return this.fires.length > 0;
  }

  get player(): Actor {
    return this.actors[0]!;
  }

  step(dt: number): void {
    const before = this.time;
    this.time += dt;
    const { igniteAt } = this.def;
    if (igniteAt !== undefined && before < igniteAt && this.time >= igniteAt) this.burning = true;
    this.fireLevel += ((this.burning ? 1 : 0) - this.fireLevel) * Math.min(1, dt * 1.5);
    this.wind.step(dt);
    this.sky.step(dt, this.wind.dirX, this.wind.dirZ);
    for (const a of this.actors) {
      // People look at whoever is close.
      let near = 8;
      a.gaze = null;
      for (const o of this.actors) {
        const d = o === a ? near : o.position.distanceTo(a.position);
        if (d >= near) continue;
        near = d;
        a.gaze = this.eyes.copy(o.position).setY(o.position.y + 1.55 * o.manner.scale);
      }
      a.step(dt, this.time);
      if (this.water) {
        for (const s of a.animator.landed) if (this.water.levelAt(s.x, s.z) > s.y + 0.02) this.water.splash(s.x, s.z, Math.min(1.6, s.force * 1.4));
      }
    }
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
        if (this.water.levelAt(p.x, p.z) > p.y + 0.03) this.water.splash(p.x, p.z, 0.8);
      }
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
    this.fires.forEach(({ def, fire }, i) => {
      const { light } = def;
      const flicker = 0.86 + 0.08 * Math.sin(t * 11.3 + i * 3) + 0.06 * Math.sin(t * 17.9 + i) + 0.05 * Math.sin(t * 5.1 + i * 5);
      const w = this.fireLevel < 0.01 ? 0 : this.fireLevel;
      fire.power.value.x = def.height * (0.25 + 0.75 * w);
      fire.power.value.w = w;
      const sway = Math.sin(t * 8.3 + i) * def.radius * 0.18;
      setLamp(i, def.x + sway, def.y + def.height * light.lift, def.z + Math.cos(t * 7.1 + i) * def.radius * 0.18, light.reach, this.lampColor.setRGB(...light.color), light.power * flicker * w, light.falloff);
    });
  }

  dispose(): void {
    this.list.dispose();
  }
}
