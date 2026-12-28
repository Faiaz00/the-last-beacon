import * as THREE from 'three';
import { letterMaterial, surfaceMaterials } from '../materials/surface';
import type { DrawList } from '../render/drawlist';
import { G } from '../render/globals';
import type { Pipeline } from '../render/pipeline';
import type { Terrain } from '../world/terrain';
import type { Wind } from '../world/wind';
import type { Body } from './bodies';
import { makePose, type PoseName } from './poses';
import { Ribbons } from './ribbons';
import { Skeleton } from './skeleton';

/** A person in the scene: skinned body, loose cloth and hair, feet on the ground. */
export class Actor {
  readonly skeleton = new Skeleton();
  readonly position = new THREE.Vector3();
  readonly world = new THREE.Matrix4();
  heading = 0;
  pose: PoseName = 'stand';
  private readonly ribbons: Ribbons;
  private readonly placed = new THREE.Vector3();

  constructor(readonly id: number, body: Body, pipe: Pipeline, private readonly terrain: Terrain, private readonly wind: Wind, list: DrawList) {
    const sources = { lit: pipe.litTexture, ids: pipe.idTexture, ramps: pipe.glyphs.ramps, big: pipe.glyphs.big };
    const skin = { skinned: true, bones: this.skeleton.matrices, actor: id };
    const mesh = new THREE.Mesh(body.geometry);
    mesh.frustumCulled = false;
    list.add({ mesh, ...surfaceMaterials(skin), letters: letterMaterial(skin, sources), order: -1 });
    this.ribbons = new Ribbons(body.ribbons, this.skeleton, wind);
    const loose = new THREE.Mesh(this.ribbons.geometry);
    loose.frustumCulled = false;
    const soft = { actor: id, doubleSided: true };
    list.add({ mesh: loose, ...surfaceMaterials(soft), letters: letterMaterial(soft, sources), order: -1 });
  }

  step(dt: number, time: number): void {
    const { position: p, terrain } = this;
    const pose = makePose(this.pose, time + this.id * 1.7, this.wind.gustAt(p.x, p.z));
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    // Each foot meets the ground where it stands, and the hips follow the lower one.
    const ground = terrain.height(p.x, p.z);
    let low = Infinity;
    for (const f of [pose.footL, pose.footR]) {
      const x = p.x + f.p.x * c + f.p.z * s;
      const z = p.z - f.p.x * s + f.p.z * c;
      const h = terrain.height(x, z) - ground;
      const n = terrain.normal(x, z, this.placed);
      const fx = Math.sin(this.heading + f.yaw);
      const fz = Math.cos(this.heading + f.yaw);
      f.pitch += Math.atan2(n.x * fx + n.z * fz, n.y);
      f.p.y += h;
      low = Math.min(low, h);
    }
    const drop = low * 0.8;
    pose.hips.y += drop;
    const lift = new THREE.Matrix4().makeTranslation(0, drop, 0);
    pose.weapon?.premultiply(lift);
    for (const h of [pose.handL, pose.handR]) if (h) h.p.y += drop;
    this.world.makeRotationY(this.heading).setPosition(p.x, ground, p.z);
    p.y = ground;
    this.skeleton.apply(pose, this.world);
    this.ribbons.step(dt, time, { x: p.x, z: p.z, ground });
  }

  publish(slot: number): void {
    this.ribbons.publish();
    G.uActors.value[slot]!.set(this.position.x, this.position.y, this.position.z, 0.62);
  }
}
