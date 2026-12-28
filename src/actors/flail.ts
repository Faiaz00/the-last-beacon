import * as THREE from 'three';

const LENGTH = 0.4;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** The free stick of the nunchucks: a weight on a chain, thrown around by the stick in the hand. */
export class Flail {
  /** Top of the first stick, in its own space. */
  static readonly TOP = 0.3;
  private readonly tip = V(0, 0, 0);
  private readonly old = V(0, 0, 0);
  private readonly root = V(0, 0, 0);
  private fresh = true;

  reset(): void {
    this.fresh = true;
  }

  /** `stick` is the world frame of the held stick, `chest` the middle of the body it must not pass through. `drive` 0 to 1 pulls it straight. */
  step(dt: number, stick: THREE.Matrix4, chest: THREE.Vector3, drive: number, out: THREE.Matrix4): void {
    const along = V(0, 0, 0).setFromMatrixColumn(stick, 1).normalize();
    const root = V(0, Flail.TOP, 0).applyMatrix4(stick);
    if (this.fresh || root.distanceTo(this.root) > 1) {
      this.fresh = false;
      this.tip.copy(root).addScaledVector(along, LENGTH * 0.4).add(V(0, -LENGTH * 0.8, 0));
      this.old.copy(this.tip);
    }
    this.root.copy(root);
    if (dt > 0) {
      const v = this.tip.clone().sub(this.old).multiplyScalar(0.985);
      this.old.copy(this.tip);
      this.tip.add(v).add(V(0, -16 * dt * dt, 0));
      this.tip.lerp(root.clone().addScaledVector(along, LENGTH), 0.34 * drive);
    }
    for (let i = 0; i < 2; i++) {
      const d = this.tip.clone().sub(root);
      if (d.lengthSq() < 1e-6) d.copy(along);
      d.setLength(LENGTH);
      // The chain cannot fold the sticks into each other.
      const back = d.dot(along) / LENGTH;
      if (back < -0.86) d.addScaledVector(along, (-0.86 - back) * LENGTH).setLength(LENGTH);
      this.tip.copy(root).add(d);
      const flat = V(this.tip.x - chest.x, 0, this.tip.z - chest.z);
      const r = flat.length();
      if (this.tip.y < chest.y + 0.55 && this.tip.y > chest.y - 0.7 && r < 0.27) this.tip.add(flat.setLength(0.27 - r + 1e-3));
    }
    const y = this.tip.clone().sub(root).normalize();
    const z = V(0, 0, 0).setFromMatrixColumn(stick, 2);
    z.addScaledVector(y, -z.dot(y));
    if (z.lengthSq() < 1e-5) z.set(1, 0, 0).addScaledVector(y, -y.x);
    z.normalize();
    out.makeBasis(y.clone().cross(z), y, z).setPosition(root);
  }
}
