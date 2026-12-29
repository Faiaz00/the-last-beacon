import * as THREE from 'three';
import { MeshBuilder } from '../actors/builder';
import { wheelBody } from '../content/details';
import { TAU } from '../core/math';
import { surfaceMaterials } from '../materials/surface';
import type { DrawList } from '../render/drawlist';

export interface WheelDef {
  x: number;
  z: number;
  /** Which way its rim runs: 0 is along z. */
  turn: number;
  r: number;
  half: number;
  /** Hub above the ground. */
  hub: number;
  /** Turns in a minute. */
  pace: number;
}

/** A wheel in running water. It never turns quite evenly. */
export class Wheel {
  private readonly mesh: THREE.Mesh;
  private time = 0;

  constructor(private readonly def: WheelDef, height: (x: number, z: number) => number, list: DrawList) {
    const b = new MeshBuilder();
    wheelBody(b, def.r, def.half);
    this.mesh = new THREE.Mesh(b.build());
    this.mesh.rotation.order = 'YXZ';
    this.mesh.position.set(def.x, height(def.x, def.z) + def.hub, def.z);
    list.add({ mesh: this.mesh, ...surfaceMaterials({ doubleSided: true }), lamps: false, cascades: 3 });
    this.step(0);
  }

  step(dt: number): void {
    this.time += dt;
    const turned = (this.time * this.def.pace) / 60 + 0.012 * Math.sin(this.time * 1.7);
    this.mesh.rotation.set((turned % 1) * TAU, this.def.turn, 0);
    this.mesh.updateMatrixWorld();
  }
}
