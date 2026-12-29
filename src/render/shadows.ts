import * as THREE from 'three';
import type { DrawList } from './drawlist';
import { CASCADES, G, LAMP_NEAR, SHADOW_LAMPS } from './globals';
import { makeTarget } from './gl';

const DEPTH_RANGE = 260;

/** Sun cascades side by side in one map, plus cube faces for the two most important lamps. */
export class Shadows {
  readonly sun: THREE.WebGLRenderTarget;
  readonly lamps: THREE.WebGLRenderTarget;
  radii = [6.5, 26, 120];
  private readonly sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, DEPTH_RANGE);
  private readonly drawn = Array.from({ length: SHADOW_LAMPS }, () => new THREE.Vector4(1e6));
  private readonly lampCam = new THREE.PerspectiveCamera(90, 1, LAMP_NEAR, 50);
  private frame = 0;
  private readonly center = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  constructor(private readonly size = 1024, private readonly lampSize = 512) {
    this.sun = makeTarget(size * CASCADES, size, { depth: true });
    this.lamps = makeTarget(lampSize * 6, lampSize * SHADOW_LAMPS, { depth: true });
    this.sun.scissorTest = this.lamps.scissorTest = true;
    G.uShadowMap.value = this.sun.depthTexture;
    G.uLampMap.value = this.lamps.depthTexture;
  }

  /** Far cascades and the second lamp refresh less often; `all` forces everything. */
  render(renderer: THREE.WebGLRenderer, list: DrawList, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, all: boolean): void {
    this.frame++;
    camera.getWorldDirection(this.fwd);
    for (let c = 0; c < CASCADES; c++) {
      const due = all || c === 0 || (c === 1 ? this.frame % 2 === 0 : this.frame % 4 === 1);
      if (due) this.renderCascade(renderer, list, camera, focus, c);
    }
    for (let l = 0; l < Math.min(SHADOW_LAMPS, G.uLampCount.value); l++) {
      const p = G.uLampPos.value[l]!;
      const far = Math.hypot(p.x - focus.x, p.z - focus.z) > p.w + 12;
      // A slot that has just gone to another lamp cannot wait.
      const at = this.drawn[l]!;
      const moved = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) > 0.8;
      if (moved) at.copy(p);
      if (all || moved || (far ? this.frame % 6 === l * 3 : l === 0 || this.frame % 2 === 1)) this.renderLamp(renderer, list, l);
    }
    this.sun.viewport.set(0, 0, this.size * CASCADES, this.size);
  }

  private renderCascade(renderer: THREE.WebGLRenderer, list: DrawList, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, c: number): void {
    const r = this.radii[c]!;
    if (c === 0) this.center.copy(focus);
    else this.center.copy(camera.position).addScaledVector(this.fwd, r * 0.72);

    const dir = G.uSunDir.value;
    this.right.set(0, 1, 0).cross(dir).normalize();
    this.up.copy(dir).cross(this.right).normalize();
    // Snap to whole texels so edges stay still while the camera moves.
    const texel = (2 * r) / this.size;
    const sx = Math.round(this.center.dot(this.right) / texel) * texel;
    const sy = Math.round(this.center.dot(this.up) / texel) * texel;
    const sz = Math.round(this.center.dot(dir));
    this.center.set(0, 0, 0).addScaledVector(this.right, sx).addScaledVector(this.up, sy).addScaledVector(dir, sz);

    const cam = this.sunCam;
    cam.left = cam.bottom = -r;
    cam.right = cam.top = r;
    cam.updateProjectionMatrix();
    cam.position.copy(this.center).addScaledVector(dir, DEPTH_RANGE * 0.6);
    this.basis.makeBasis(this.right, this.up, dir);
    cam.quaternion.setFromRotationMatrix(this.basis);
    cam.updateMatrixWorld();
    G.uShadowMat.value[c]!.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    G.uShadowInfo.value[c]!.set(r, texel, DEPTH_RANGE, 0);

    this.sun.viewport.set(c * this.size, 0, this.size, this.size);
    this.sun.scissor.copy(this.sun.viewport);
    renderer.setRenderTarget(this.sun);
    renderer.clear(false, true, false);
    list.prepare('shadow', c);
    renderer.render(list.scene, cam);
  }

  private renderLamp(renderer: THREE.WebGLRenderer, list: DrawList, lamp: number): void {
    const p = G.uLampPos.value[lamp]!;
    const cam = this.lampCam;
    cam.far = p.w;
    cam.updateProjectionMatrix();
    cam.position.set(p.x, p.y, p.z);
    list.prepare('shadow', -1, p);
    for (let f = 0; f < 6; f++) {
      const axis = f >> 1;
      const s = f & 1 ? -1 : 1;
      this.face.set(axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0);
      this.up.set(0, axis === 1 ? 0 : 1, axis === 1 ? 1 : 0);
      this.right.crossVectors(this.face, this.up);
      this.basis.makeBasis(this.right, this.up, this.face.negate());
      cam.quaternion.setFromRotationMatrix(this.basis);
      cam.updateMatrixWorld();
      this.lamps.viewport.set(f * this.lampSize, lamp * this.lampSize, this.lampSize, this.lampSize);
      this.lamps.scissor.copy(this.lamps.viewport);
      renderer.setRenderTarget(this.lamps);
      renderer.clear(false, true, false);
      // Nothing worth a shadow hangs above a fire, so the face that looks up stays empty.
      if (f !== 2) renderer.render(list.scene, cam);
    }
  }
}
