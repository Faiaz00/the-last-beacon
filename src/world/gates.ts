import * as THREE from 'three';
import { MeshBuilder } from '../actors/builder';
import { roadblock } from '../content/details';
import { surfaceMaterials } from '../materials/surface';
import type { DrawList } from '../render/drawlist';
import type { Solid, Solids } from './solids';

/** Where a road is blocked. `turn` is the way into this place. */
export interface GateSpot { x: number; z: number; turn: number }
const HALF = 2.5;

/** Stakes and logs across the roads that are not open yet. When one is, they fall over and lie there. */
export class Gates {
  private readonly all: { mesh: THREE.Mesh; wall: Solid; since: number }[];

  constructor(spots: readonly GateSpot[], height: (x: number, z: number) => number, private readonly solids: Solids, list: DrawList) {
    this.all = spots.map((s) => {
      const y = height(s.x, s.z);
      const b = new MeshBuilder();
      const [c, n] = [Math.cos(s.turn), Math.sin(s.turn)];
      // Every stake stands on the ground where it is.
      roadblock(b, HALF, (x) => height(s.x + c * x, s.z - n * x) - y);
      const mesh = new THREE.Mesh(b.build());
      mesh.frustumCulled = false;
      mesh.rotation.order = 'YXZ';
      mesh.position.set(s.x, y, s.z);
      mesh.rotation.y = s.turn;
      mesh.updateMatrixWorld();
      list.add({ mesh, ...surfaceMaterials({ doubleSided: true }), lamps: false });
      const wall: Solid = { kind: 'box', x: s.x, z: s.z, turn: s.turn, hx: HALF, hz: 0.45, y0: y - 1, y1: y + 2.3, thin: true };
      solids.add(wall);
      return { mesh, wall, since: -1 };
    });
  }

  open(i: number): void {
    const g = this.all[i];
    if (!g || g.since >= 0) return;
    g.since = 0;
    this.solids.remove(g.wall);
  }

  step(dt: number): void {
    for (const { mesh, since } of this.all) {
      if (since < 0 || since > 4) continue;
      // It leans, falls away from him, bounces once and settles.
      const fall = Math.min(1, (since / 0.95) ** 2);
      const bounce = since > 0.95 ? 0.09 * Math.abs(Math.sin((since - 0.95) * 7)) * Math.exp(-(since - 0.95) * 4) : 0;
      mesh.rotation.x = -(Math.PI / 2 - 0.12) * (fall - bounce);
      mesh.updateMatrixWorld();
    }
    for (const g of this.all) if (g.since >= 0) g.since += dt;
  }
}
