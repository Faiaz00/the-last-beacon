import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { SceneDef } from '../world/scene';
import type { Terrain } from '../world/terrain';

/** Third-person view that circles the player. yaw is measured from directly behind. */
export class OrbitCamera {
  readonly camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.12, 3000);
  yaw: number;
  pitch: number;
  distance: number;
  private y: number;
  private p: number;
  private d: number;
  private readonly look = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();

  constructor(private readonly def: SceneDef['camera']) {
    this.yaw = this.y = def.yaw;
    this.pitch = this.p = def.pitch;
    this.distance = this.d = def.distance;
    this.camera.fov = def.fov;
    this.camera.updateProjectionMatrix();
  }

  turn(dx: number, dy: number): void {
    this.yaw -= dx * 0.004;
    this.pitch = clamp(this.pitch + dy * 0.003, -0.25, 1.2);
  }

  zoom(amount: number): void {
    this.distance = clamp(this.distance * Math.exp(amount * 0.0012), 1.6, 14);
  }

  update(dt: number, target: THREE.Vector3, heading: number, terrain: Terrain): void {
    this.y = damp(this.y, this.yaw, 14, dt);
    this.p = damp(this.p, this.pitch, 14, dt);
    this.d = damp(this.d, this.distance, 10, dt);
    const a = heading + Math.PI + this.y;
    this.dir.set(Math.sin(a) * Math.cos(this.p), Math.sin(this.p), Math.cos(a) * Math.cos(this.p));
    // Toma sits a little left of centre.
    this.side.set(Math.cos(a), 0, -Math.sin(a));
    this.look.copy(target).addScaledVector(this.side, this.def.side).add(new THREE.Vector3(0, 1.15 + this.def.up, 0));
    const c = this.camera;
    c.position.copy(this.look).addScaledVector(this.dir, this.d);
    // Pull in or lift up so the camera never enters the ground.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const x = this.look.x + (c.position.x - this.look.x) * t;
      const z = this.look.z + (c.position.z - this.look.z) * t;
      const y = this.look.y + (c.position.y - this.look.y) * t;
      const floor = terrain.height(x, z) + 0.35;
      if (y < floor && t > 0) c.position.y += (floor - y) / t;
    }
    c.lookAt(this.look);
  }
}
