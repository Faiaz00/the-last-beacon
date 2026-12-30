import * as THREE from 'three';
import { letterMaterial, surfaceMaterials } from '../materials/surface';
import type { DrawItem, DrawList } from '../render/drawlist';
import { G } from '../render/globals';
import type { Pipeline } from '../render/pipeline';
import type { Solids } from '../world/solids';
import type { Wind } from '../world/wind';
import { WEAPONS, type Arms } from '../content/weapons';
import { Animator, type Manner, type Part } from './animator';
import type { Body } from './bodies';
import { Mover, REST_COMMAND, type Command } from './mover';
import type { PoseName } from './poses';
import { Ribbons } from './ribbons';
import { Flail } from './flail';
import { Bone, Extra, Skeleton, SLOT_COUNT } from './skeleton';

/** A body that moves, with its skeleton but nothing to draw. */
export class Figure {
  readonly skeleton = new Skeleton();
  readonly mover: Mover;
  readonly animator: Animator;
  readonly world = new THREE.Matrix4();
  readonly position = new THREE.Vector3();
  gaze: THREE.Vector3 | null = null;
  command: Command = REST_COMMAND;
  /** The action he is in, if any. */
  part: Part | null = null;
  /** Cloth may lie on the ground. */
  down = false;

  constructor(readonly manner: Manner, protected readonly solids: Solids, waterLevel: (x: number, z: number) => number) {
    this.mover = new Mover(solids, waterLevel);
    this.animator = new Animator(manner);
    this.flail = manner.arms === 'nunchucks' ? new Flail() : null;
  }

  private flail: Flail | null;
  /** How hard a blow pulls the free stick straight, 0 to 1. */
  whip = 0;

  get arms(): Arms {
    return this.animator.arms;
  }
  /** Changes the weapon he fights with. The others stay on his belt. */
  arm(arms: Arms): void {
    this.animator.arms = arms;
    const { ready, cover } = WEAPONS[arms];
    this.manner.ready = ready;
    this.manner.cover = cover;
    this.flail = arms === 'nunchucks' ? new Flail() : null;
  }

  /** Starts in a named pose. Guards also draw the sword. */
  begin(pose: PoseName): void {
    const { mover, animator } = this;
    const guard = pose === 'guardHigh' ? 'high' : pose === 'guardMiddle' ? 'middle' : pose === 'guardLow' ? 'low' : null;
    if (guard) {
      mover.drawn = true;
      mover.guard = guard;
    } else if (pose === 'lowered') {
      mover.drawn = true;
      animator.armedIdle = pose;
    } else this.manner.idle = pose;
  }

  move(dt: number, time: number, gust: number): void {
    const { mover: m, animator } = this;
    m.step(dt, this.command);
    const pose = animator.step(dt, m, time, gust, (x, z, y) => this.solids.floor(x, z, y, 0.45, 0.02).y, this.gaze, this.command.block, this.part);
    const s = this.manner.scale;
    this.world.makeRotationY(m.heading).scale(new THREE.Vector3(s * (this.manner.wide ?? 1), s, s)).setPosition(m.x, animator.y, m.z);
    this.position.set(m.x, m.y, m.z);
    this.skeleton.apply(pose, this.world, this.manner.wide);
    if (this.flail) {
      const { frames, matrices } = this.skeleton;
      if (pose.weapon) {
        this.flail.step(dt, frames[Extra.stickA]!, new THREE.Vector3().setFromMatrixPosition(frames[Bone.chest]!), this.whip, frames[Extra.stickB]!);
        matrices[Extra.stickB]!.copy(frames[Extra.stickB]!);
      } else this.flail.reset();
    }
  }

  /** One simulation step. `frozen` holds the body still for the moment of a hit. */
  step(dt: number, time: number, frozen = false): void {
    if (!frozen) this.move(dt, time, 0.4);
  }
}

/** A person in the scene: skinned body, loose cloth and hair, feet on the ground. */
export class Actor extends Figure {
  private readonly drawn: DrawItem[] = [];
  /** 0 whole, 1 almost gone. Only his letters leave him, never his shadow. */
  readonly loss = { value: 0 };
  /** What the shaders read: the pose blended between two simulation steps. */
  private readonly shown = Array.from({ length: 32 }, () => new THREE.Matrix4());
  private readonly before = Array.from({ length: SLOT_COUNT }, () => new THREE.Matrix4());
  private readonly place = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly ribbons: Ribbons;
  private started = false;

  constructor(readonly id: number, readonly look: Body, pipe: Pipeline, solids: Solids, waterLevel: (x: number, z: number) => number, private readonly wind: Wind, list: DrawList) {
    super({ ...look.manner }, solids, waterLevel);
    const sources = { lit: pipe.litTexture, ids: pipe.idTexture, ramps: pipe.glyphs.ramps, big: pipe.glyphs.big };
    const skin = { skinned: true, bones: this.shown, actor: id, loss: this.loss };
    const mesh = new THREE.Mesh(look.geometry);
    mesh.frustumCulled = false;
    this.drawn.push(list.add({ mesh, ...surfaceMaterials(skin), letters: letterMaterial(skin, sources), order: -1, at: this.mover }));
    this.ribbons = new Ribbons(look.ribbons, this.skeleton, wind, look.manner.scale);
    const loose = new THREE.Mesh(this.ribbons.geometry);
    loose.frustumCulled = false;
    const soft = { actor: id, doubleSided: true, loss: this.loss };
    this.drawn.push(list.add({ mesh: loose, ...surfaceMaterials(soft), letters: letterMaterial(soft, sources), order: -1, at: this.mover }));
  }

  /** Changes what he wears. The bones and the loose cloth stay. */
  wear(geometry: THREE.BufferGeometry): void {
    this.look.geometry.dispose();
    this.look.geometry = this.drawn[0]!.mesh.geometry = geometry;
  }

  /** Not in the world for now. */
  set hidden(on: boolean) {
    for (const d of this.drawn) d.mesh.userData.hidden = on;
  }
  get hidden(): boolean {
    return this.drawn[0]?.mesh.userData.hidden === true;
  }

  get heading(): number {
    return this.mover.heading;
  }

  override step(dt: number, time: number, frozen = false): void {
    const { skeleton, before, place } = this;
    for (let i = 0; i < SLOT_COUNT; i++) before[i]!.copy(skeleton.matrices[i]!);
    place[0]!.copy(place[1]!);
    const m = this.mover;
    if (!frozen) this.move(dt, time + this.id * 1.7, this.wind.gustAt(m.x, m.z));
    place[1]!.set(m.x, this.animator.y, m.z);
    this.ribbons.step(dt, time, { x: m.x, z: m.z, ground: m.y, low: m.mode === 'roll' || m.crouched || this.down });
    if (!this.started || place[0]!.distanceTo(place[1]!) > 1.5) {
      this.started = true;
      for (let i = 0; i < SLOT_COUNT; i++) before[i]!.copy(skeleton.matrices[i]!);
      place[0]!.copy(place[1]!);
    }
  }

  /** Letters he gives up for the moment, because he stands in the way of the view. */
  thin = 0;

  /** Smooth position between the last two steps, for the camera. */
  seen(alpha: number, out: THREE.Vector3): THREE.Vector3 {
    return out.lerpVectors(this.place[0]!, this.place[1]!, alpha);
  }

  publish(slot: number, alpha = 1): void {
    if (this.hidden) {
      G.uActors.value[slot]!.set(0, -1e3, 0, 0.1);
      return;
    }
    for (let i = 0; i < SLOT_COUNT; i++) {
      const a = this.before[i]!.elements;
      const b = this.skeleton.matrices[i]!.elements;
      const o = this.shown[i]!.elements;
      for (let k = 0; k < 16; k++) o[k] = a[k]! + (b[k]! - a[k]!) * alpha;
    }
    this.ribbons.publish(alpha);
    const p = this.position;
    G.uActors.value[slot]!.set(p.x, p.y, p.z, 0.62 * this.manner.scale);
  }
}
