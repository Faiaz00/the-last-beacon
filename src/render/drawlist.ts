import * as THREE from 'three';

export type PassName = 'geometry' | 'shadow' | 'letters';

export interface DrawItem {
  mesh: THREE.Mesh;
  geometry?: THREE.Material;
  shadow?: THREE.Material;
  letters?: THREE.Material;
  /** Which sun cascades this casts into, as bits. Default all. */
  cascades?: number;
  /** Casts lamp shadows. Default true when it has a shadow material. */
  lamps?: boolean;
  /** Where it stands, for things that walk about: lamps too far from it leave it out. */
  at?: { readonly x: number; readonly z: number };
  /** Draw order inside the letters pass. */
  order?: number;
}

/** Every drawable in the scene with one material per pass. */
export class DrawList {
  readonly scene = new THREE.Scene();
  private readonly items: DrawItem[] = [];

  constructor() {
    this.scene.matrixWorldAutoUpdate = false;
  }

  add(item: DrawItem): DrawItem {
    if (!item.mesh.parent) this.scene.add(item.mesh);
    item.mesh.renderOrder = item.order ?? 0;
    this.items.push(item);
    return item;
  }

  remove(item: DrawItem): void {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    item.mesh.removeFromParent();
  }

  /** Swaps materials and hides whatever does not belong to this pass. */
  prepare(pass: PassName, cascade = -1, lamp?: { x: number; z: number; w: number }): void {
    for (const it of this.items) {
      const m = it[pass];
      let show = !!m && it.mesh.userData.hidden !== true;
      if (show && pass === 'shadow') show = cascade >= 0 ? ((it.cascades ?? 7) & (1 << cascade)) !== 0 : it.lamps !== false;
      if (show && lamp && it.at) show = Math.hypot(it.at.x - lamp.x, it.at.z - lamp.z) < lamp.w + 1.5;
      it.mesh.visible = show;
      if (m) it.mesh.material = m;
    }
  }

  dispose(): void {
    for (const it of this.items) {
      it.mesh.geometry.dispose();
      it.geometry?.dispose();
      it.shadow?.dispose();
      it.letters?.dispose();
    }
    this.items.length = 0;
    this.scene.clear();
  }
}
