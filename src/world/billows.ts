import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import { GLSL_GLOBALS, G } from '../render/globals';
import { GLSL_HEAD } from '../render/gl';
import type { DrawList } from '../render/drawlist';

/** Heaps in one cloud, and clouds at the same time. */
const HEAPS = 42;
const CLOUDS = 3;

const VERT = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}
in vec3 position;
in vec4 aBorn;
in vec4 aGo;
in vec4 aHeap;
uniform mat4 viewMatrix, projectionMatrix;
out vec3 vWorld, vNormal, vOwn;
flat out vec2 vAge;
/* Slow swellings that roll upward over the heap. */
float swell(vec3 p, float t, float seed) {
  vec3 q = p * 2.7 + vec3(seed * 9.0, seed * 5.0 - t * 0.9, seed * 7.0);
  return 0.20 * sin(q.x + 1.3 * sin(q.y)) * cos(q.z + 0.8 * sin(q.x)) + 0.11 * sin(q.y * 2.1 + q.z * 1.7) * cos(q.x * 2.3);
}
void main() {
  float age = uTime - aBorn.w, life = aGo.w;
  if (age < 0.0 || age > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age + aHeap.y * 4.0;
  vec3 up = abs(position.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 a = normalize(cross(up, position)), b = cross(position, a);
  float e = 0.12, h = swell(position, t, aHeap.y);
  float da = swell(normalize(position + a * e), t, aHeap.y) - h, db = swell(normalize(position + b * e), t, aHeap.y) - h;
  vec3 n = normalize(position - a * da / e - b * db / e);
  /* It bursts outward, hangs, and is drawn along by the wind. */
  float out1 = 1.0 - exp(-age * 5.0);
  float size = aHeap.x * out1 * (1.0 + 0.05 * age) * (1.0 - 0.35 * smoothstep(0.7, 1.0, age / life));
  vec3 p = aBorn.xyz + aGo.xyz * out1 + vec3(uWind.x, 0.0, uWind.y) * 0.05 * age * age * 0.5 + vec3(0.0, 0.07 * age, 0.0);
  p += position * (1.0 + h) * size * vec3(1.0, 0.82, 1.0);
  vWorld = p;
  vNormal = n;
  vOwn = position + aHeap.y * 3.0;
  vAge = vec2(age / life, aHeap.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}
in vec3 vWorld, vNormal, vOwn;
flat in vec2 vAge;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
void main() {
  vec3 n = normalize(vNormal), eye = uCamPos - vWorld;
  float far = length(eye);
  float grain = 0.55 * texture(uNoise, vOwn.xy * 0.33 + vOwn.z * 0.21).g + 0.45 * texture(uNoise, vOwn.zy * 0.7 + vec2(0.0, uTime * 0.03)).b;
  /* Frayed where it turns away from the eye. Holes open and grow until nothing is left. He, the man he fights and the space at the lens stay clear. */
  float rim = 1.0 - abs(dot(n, eye / far));
  float thin = 0.7 * smoothstep(0.15, 0.95, rim) + smoothstep(0.6, 1.0, vAge.x) + veil(vWorld) + 1.0 - smoothstep(1.6, 4.2, far);
  if (grain < mix(0.3, 0.8, thin)) discard;
  float up = n.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.055, 0.058, 0.068), vec3(0.15, 0.15, 0.158), up) * vAge.y * (0.7 + 0.6 * grain);
  /* Light goes deep into smoke: no hard dark side as on a stone. */
  n = normalize(n * 0.8 + eye / far * 0.3 + vec3(0.0, 0.45, 0.0));
  o0 = vec4(sqrt(clamp(c, 0.0, 1.0)), 0.12);
  o1 = vec4(octEncode(n), float(${Mat.leaves}), 0.0);
  o2 = vec4(0.0, 0.5, 0.75 + 0.25 * up, 1.0);
}`;

/** Clouds of smoke: heaps with a real surface, so light falls on them and they hide what is behind. */
export class Billows {
  private readonly rows = [this.row(-99), this.row(), this.row()] as const;
  private readonly mesh: THREE.Mesh;
  private next = 0;
  private until = -1;

  constructor(list: DrawList) {
    const ball = new THREE.IcosahedronGeometry(1, 4);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', ball.getAttribute('position'));
    geo.setAttribute('aBorn', this.rows[0]);
    geo.setAttribute('aGo', this.rows[1]);
    geo.setAttribute('aHeap', this.rows[2]);
    geo.instanceCount = HEAPS * CLOUDS;
    this.mesh = new THREE.Mesh(geo);
    this.mesh.frustumCulled = false;
    this.mesh.userData.hidden = true;
    list.add({ mesh: this.mesh, geometry: new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...G } }) });
  }

  private row(fill = 0): THREE.InstancedBufferAttribute {
    return new THREE.InstancedBufferAttribute(new Float32Array(HEAPS * CLOUDS * 4).fill(fill), 4).setUsage(THREE.DynamicDrawUsage);
  }

  /** A cloud of this many metres and seconds. */
  add(at: { x: number; y: number; z: number }, reach: number, life: number, rng: Rng, time: number): void {
    const [born, go, heap] = this.rows;
    for (let i = 0; i < HEAPS; i++) {
      const k = this.next * HEAPS + i;
      const [a, r] = [i * 2.4 + rng.range(-0.25, 0.25), Math.sqrt((i + 0.4) / HEAPS) * reach * 0.9];
      const w = rng.range(0.42, 0.72);
      born.setXYZW(k, at.x, at.y + 0.25, at.z, time + rng.range(0, 0.12));
      // Lower in the middle, where he stands, and higher around him.
      go.setXYZW(k, Math.sin(a) * r, rng.range(-0.1, 0.35) + 0.4 * (r / reach), Math.cos(a) * r, life * rng.range(0.78, 1));
      heap.setXYZW(k, w, rng.range(0, 1), rng.range(0.75, 1.15), 0);
    }
    for (const row of this.rows) row.needsUpdate = true;
    this.next = (this.next + 1) % CLOUDS;
    this.until = time + life + 0.2;
  }

  step(time: number): void {
    this.mesh.userData.hidden = time > this.until;
  }
}
