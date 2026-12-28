import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { DrawList } from '../render/drawlist';
import { codes, freeLetterMaterials, stripGeometry } from './letters';

const COLS = 15;
const ROWS = 11;
/** What each shield is made of: its letters and its colour. */
const LOOKS: readonly { letters: string; color: readonly [number, number, number] }[] = [
  { letters: '=#H=', color: [0.95, 0.62, 0.32] },
  { letters: '%#8=', color: [1.15, 0.6, 0.34] },
  { letters: 'H#+=', color: [0.85, 1.0, 1.25] },
  { letters: 'M8#O', color: [1.75, 1.15, 0.42] },
  { letters: '@#8M', color: [2.3, 1.55, 0.55] },
];

const VERT = /* glsl */ `
in vec3 position;
in vec4 aSeat;
uniform vec4 uAt;
uniform vec4 uState;
uniform vec4 uHit;
uniform vec3 uTint;
void letter() {
  float up = uState.x, left = uState.y;
  float row = aSeat.y;
  /* The rows rise one after another, and the letters that are used up are missing. */
  float here = smoothstep(row * 0.55, row * 0.55 + 0.45, up);
  if (here < 0.02 || aSeat.z > left + 0.04) { hide(); return; }
  float since = uTime - uHit.w;
  float wave = exp(-since * 7.0);
  float near = exp(-pow((aSeat.x - uHit.x) * 2.4, 2.0) - pow((row - uHit.y) * 2.2, 2.0));
  float a = uAt.w + aSeat.x * 1.12;
  float r = 0.98 + 0.035 * sin(uTime * 3.1 + aSeat.z * 40.0) - 0.26 * wave * near - 0.1 * (1.0 - here);
  vec3 out_ = vec3(sin(a), 0.0, cos(a)), side = vec3(cos(a), 0.0, -sin(a));
  vec3 p = uAt.xyz + out_ * r + vec3(0.0, 0.16 + row * 1.62 * here + 0.02 * sin(uTime * 2.3 + aSeat.x * 5.0), 0.0);
  float size = 0.135 * (0.6 + 0.4 * here) * (1.0 + 0.7 * wave * near);
  p += side * position.x * size + vec3(0.0, (position.y - 0.5) * size * 1.35, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = aSeat.w;
  vec3 lit = uTint * (uAmbient * 1.5 + uSunColor * 0.5 + 0.12);
  vec3 weak = vec3(1.9, 0.3, 0.14);
  vec3 c = mix(lit, weak, (1.0 - smoothstep(0.12, 0.5, left)) * (0.5 + 0.3 * sin(uTime * 9.0)));
  c += vec3(2.6, 2.1, 1.3) * wave * (0.15 + near);
  vInk = vec4(c, here);
}`;

/** The guard he holds up: a curved wall of letters that thins out with every blow. */
export class GuardWall {
  private readonly mesh: THREE.Mesh;
  private readonly at = { value: new THREE.Vector4() };
  private readonly state = { value: new THREE.Vector4(0, 1, 0, 0) };
  private readonly hit = { value: new THREE.Vector4(0, 0, 0, -99) };
  private readonly tint = { value: new THREE.Vector3() };
  private readonly seats: THREE.InstancedBufferAttribute;
  private readonly rng = new Rng(77);
  private tier = -1;

  constructor(big: THREE.Texture, list: DrawList) {
    const geo = stripGeometry(1);
    this.seats = new THREE.InstancedBufferAttribute(new Float32Array(COLS * ROWS * 4), 4);
    let n = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = ((c + (r % 2) * 0.5 + 0.25) / COLS) * 2 - 1;
        const y = r / (ROWS - 1);
        // Rounded at the corners.
        if (Math.abs(x) ** 3 + Math.abs(y * 2 - 1) ** 4 > 1.12) continue;
        this.seats.setXYZW(n++, x, y, this.rng.next(), 0);
      }
    }
    geo.setAttribute('aSeat', this.seats);
    geo.instanceCount = n;
    this.mesh = new THREE.Mesh(geo);
    this.mesh.frustumCulled = false;
    this.mesh.userData.hidden = true;
    list.add({ mesh: this.mesh, ...freeLetterMaterials(VERT, { uAt: this.at, uState: this.state, uHit: this.hit, uTint: this.tint }, big, { depthWrite: false }), order: 5 });
    this.wear(0);
  }

  wear(tier: number): void {
    if (tier === this.tier) return;
    this.tier = tier;
    const look = LOOKS[tier]!;
    const list = codes(look.letters);
    for (let i = 0; i < this.seats.count; i++) this.seats.setW(i, list[(i + (i >> 3)) % list.length]!);
    this.seats.needsUpdate = true;
    this.tint.value.set(...look.color);
  }

  /** A blow came from this side, -1 to 1, at this height, 0 to 1. */
  struck(side: number, height: number, time: number): void {
    this.hit.value.set(side, height, 0, time);
  }

  step(dt: number, x: number, y: number, z: number, heading: number, up: boolean, left: number): void {
    const s = this.state.value;
    s.x += ((up ? 1 : 0) - s.x) * Math.min(1, dt * (up ? 17 : 11));
    s.y = left;
    this.at.value.set(x, y, z, heading);
    this.mesh.userData.hidden = s.x < 0.03;
  }

  /** Points on it, for when it bursts. */
  *pieces(): Generator<{ x: number; y: number; z: number; ox: number; oz: number; code: number }> {
    const { x, y, z, w } = this.at.value;
    for (let i = 0; i < (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount; i += 2) {
      const a = w + this.seats.getX(i) * 1.12;
      yield { x: x + Math.sin(a) * 0.98, y: y + 0.16 + this.seats.getY(i) * 1.62, z: z + Math.cos(a) * 0.98, ox: Math.sin(a), oz: Math.cos(a), code: this.seats.getW(i) };
    }
  }
}
