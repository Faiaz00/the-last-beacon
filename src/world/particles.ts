import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { DrawList } from '../render/drawlist';
import { G } from '../render/globals';
import { codes, freeLetterMaterials, stripGeometry } from './letters';
import { GLSL_TERRAIN, type Terrain } from './terrain';

/** Particles whose whole path is a function of time, so they cost the CPU nothing. */
function seeded(count: number, rng: Rng): THREE.InstancedBufferGeometry {
  const g = stripGeometry(1);
  const d = new Float32Array(count * 4);
  for (let i = 0; i < d.length; i++) d[i] = rng.next();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(d, 4));
  g.instanceCount = count;
  return g;
}

const HEAD = /* glsl */ `
in vec3 position;
in vec4 aSeed;
uniform float uCodes[8];
void place(vec3 p, float size, float turn) {
  vec2 q = (position.xy - vec2(0.0, 0.5)) * vec2(1.0, 1.5) * size;
  q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
  p += uCamRight * q.x + uCamUp * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
}
`;

const FLAME = /* glsl */ `${HEAD}
uniform vec4 uFire;
uniform vec4 uHeat;
void letter() {
  float speed = 0.75 + 0.6 * aSeed.y;
  float t = fract(uTime * speed + aSeed.x);
  float loopId = floor(uTime * speed + aSeed.x);
  vec2 r = hash22(vec2(loopId, aSeed.z * 97.0));
  float gust = gustAt(uFire.xz);
  float R = uFire.w, H = uHeat.x * (0.6 + 0.6 * aSeed.w) * (0.85 + 0.3 * sin(uTime * 7.0 + aSeed.z * 6.0));
  float a = r.x * 6.283;
  float rad = R * sqrt(r.y) * (1.0 - t * 0.75);
  vec3 p = uFire.xyz + vec3(cos(a) * rad, t * H * (1.0 - 0.45 * sqrt(r.y)), sin(a) * rad);
  p.xz += uWind.xy * gust * t * t * H * 0.55;
  p.xz += vec2(sin(uTime * 5.0 + aSeed.z * 20.0 + t * 6.0), cos(uTime * 4.3 + aSeed.w * 20.0 + t * 5.0)) * R * 0.16 * t;
  float heat = (1.0 - t) * (1.0 - 0.45 * r.y);
  float size = uHeat.y * (0.6 + 0.8 * aSeed.w) * (1.0 - 0.45 * t);
  // Fire between the camera and him sinks, as a post opens up.
  // Right at the eye it shrinks: one letter of a small lamp would fill the view.
  place(p, size * (1.0 - veil(p)) * smoothstep(0.3, 1.6, distance(p, uCamPos)), sin(uTime * 6.0 + aSeed.x * 30.0) * 0.3);
  vCode = uCodes[int(clamp((1.0 - heat) * 5.0 + aSeed.y * 3.0, 0.0, 7.0))];
  vec3 c = mix(vec3(1.0, 0.10, 0.015), vec3(1.0, 0.42, 0.06), smoothstep(0.1, 0.5, heat));
  c = mix(c, vec3(1.0, 0.86, 0.45), smoothstep(0.5, 0.95, heat));
  vInk = vec4(c * mix(1.1, 4.2, heat) * uHeat.w, smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.75, t) * uHeat.w);
}`;

const SMOKE = /* glsl */ `${HEAD}
uniform vec4 uFire;
uniform vec4 uHeat;
void letter() {
  float t = fract(uTime * (0.09 + 0.04 * aSeed.y) + aSeed.x);
  float gust = gustAt(uFire.xz);
  float H = uHeat.x * 6.0;
  float a = aSeed.z * 6.283;
  vec3 p = uFire.xyz + vec3(cos(a), 0.0, sin(a)) * uFire.w * (0.3 + t * 3.2) * aSeed.w;
  p.y += uHeat.x * 0.7 + t * H * (1.0 - t * 0.3);
  p.xz += uWind.xy * t * t * H * (0.55 + 0.35 * gust);
  p.xz += vec2(sin(t * 9.0 + aSeed.x * 20.0 + uTime * 0.4), cos(t * 8.0 + aSeed.y * 20.0)) * t * 0.9;
  // Close to the eye it stays small, or one letter covers a man.
  place(p, min(uHeat.y * (0.9 + t * 3.0), 0.05 * distance(p, uCamPos)) * (1.0 - veil(p)), sin(aSeed.w * 30.0 + uTime * 0.6) * 0.8);
  vCode = uCodes[int(aSeed.w * 7.99)];
  vec3 glow = vec3(1.0, 0.36, 0.1) * exp(-t * 7.0) * 0.9;
  vInk = vec4((uAmbient * 0.35 + uSunColor * 0.05 + glow) * (0.5 + 0.6 * aSeed.z), smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.5, t) * uHeat.w);
}`;

const EMBER = /* glsl */ `${HEAD}
uniform vec4 uFire;
uniform vec4 uHeat;
void letter() {
  float t = fract(uTime * (0.10 + 0.16 * aSeed.y) + aSeed.x);
  float loopId = floor(uTime * (0.10 + 0.16 * aSeed.y) + aSeed.x);
  vec2 r = hash22(vec2(loopId, aSeed.z * 53.0));
  float a = r.x * 6.283;
  vec3 p = uFire.xyz + vec3(cos(a), 0.0, sin(a)) * uFire.w * r.y;
  float H = uHeat.x * (1.5 + 3.5 * aSeed.w);
  p.y += uHeat.x * 0.3 + H * (1.0 - pow(1.0 - t, 1.6));
  float gust = gustAt(uFire.xz + uWind.xy * t * 12.0);
  p.xz += uWind.xy * t * (3.0 + 9.0 * gust) * (0.4 + aSeed.w);
  p += vec3(sin(uTime * 3.0 + aSeed.x * 40.0), sin(uTime * 2.3 + aSeed.y * 40.0), cos(uTime * 2.7 + aSeed.z * 40.0)) * 0.45 * t;
  place(p, uHeat.z * (0.6 + 0.8 * aSeed.w) * (1.0 - veil(p)), uTime * 2.0 + aSeed.z * 6.0);
  vCode = uCodes[int(aSeed.w * 7.99)];
  float life = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.55, t);
  float wink = 0.6 + 0.4 * sin(uTime * 13.0 + aSeed.x * 60.0);
  vInk = vec4(mix(vec3(1.0, 0.18, 0.03), vec3(1.0, 0.62, 0.2), 1.0 - t) * 3.4 * wink, life * uHeat.w * 1.3);
}`;

export interface FireDef {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  /** Size of a flame letter in metres. */
  letter: number;
  flames: number;
  smoke: number;
  embers: number;
}

export class Fire {
  /** 0 is out, 1 is burning. */
  readonly power: { value: THREE.Vector4 };

  constructor(readonly def: FireDef, rng: Rng, big: THREE.Texture, list: DrawList) {
    const at = { value: new THREE.Vector4(def.x, def.y, def.z, def.radius) };
    this.power = { value: new THREE.Vector4(def.height, def.letter, def.letter * 0.42, 1) };
    const add = (vertex: string, count: number, letters: string, order: number, write: boolean): void => {
      if (!count) return;
      const mesh = new THREE.Mesh(seeded(count, rng));
      mesh.frustumCulled = false;
      list.add({ mesh, letters: freeLetterMaterials(vertex, { uFire: at, uHeat: this.power, uCodes: { value: codes(letters) } }, big, { depthWrite: write }).letters, order });
    };
    add(SMOKE, def.smoke, 'oO()~%@8', 5, false);
    add(FLAME, def.flames, 'WMAA^^*\'', 6, true);
    add(EMBER, def.embers, ".*'.,*`.", 7, false);
  }
}

/** Nothing falls inside a tower: middle, half its width, and how high its roof is. */
const DRY = /* glsl */ `
uniform vec4 uRoof;
uniform vec2 uRoofTurn;
bool dry(vec3 p) {
  vec2 d = p.xz - uRoof.xy;
  vec2 q = abs(vec2(d.x * uRoofTurn.x - d.y * uRoofTurn.y, d.x * uRoofTurn.y + d.y * uRoofTurn.x));
  return max(q.x, q.y) < uRoof.z && p.y < uRoof.w;
}`;
const RAIN = /* glsl */ `${HEAD}${DRY}
uniform vec4 uFall;
void letter() {
  vec3 box = vec3(26.0, 13.0, 26.0);
  float fast = 13.0 + 4.0 * aSeed.w;
  float gust = uWind.z * 0.8;
  vec3 v = vec3(uWind.x * gust * 3.2, -fast, uWind.y * gust * 3.2);
  vec3 p = aSeed.xyz * box + v * uTime;
  vec3 o = uCamPos - box * 0.5 + uCamRight * 0.0;
  p = o + mod(p - o, box);
  if (aSeed.w > uFall.x || dry(p)) { hide(); return; }
  vec3 up = normalize(-v);
  vec3 side = normalize(cross(up, uCamPos - p));
  p += side * position.x * 0.035 + up * position.y * 0.5;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = uCodes[int(aSeed.x * 7.99)];
  float d = distance(p, uCamPos);
  vec3 light = uAmbient * 1.1 + uSunColor * 0.12;
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * 0.6;
  }
  vInk = vec4(light * 1.7, smoothstep(1.0, 2.5, d) * smoothstep(14.0, 8.0, d) * 0.62);
}`;

const SNOW = /* glsl */ `${HEAD}${DRY}
uniform vec4 uFall;
void letter() {
  vec3 box = vec3(24.0, 11.0, 24.0);
  vec3 p = aSeed.xyz * box;
  p.y -= uTime * (0.8 + 0.6 * aSeed.w);
  p.xz += uWindOffset * (0.18 + 0.1 * aSeed.w);
  p.xz += vec2(sin(uTime * 0.9 + aSeed.x * 30.0), cos(uTime * 0.8 + aSeed.z * 30.0)) * 0.5;
  vec3 o = uCamPos - box * 0.5;
  p = o + mod(p - o, box);
  if (aSeed.w > uFall.x || dry(p)) { hide(); return; }
  float d = distance(p, uCamPos);
  place(p, 0.05 + 0.05 * aSeed.y, uTime * (aSeed.x - 0.5) * 2.0);
  vCode = uCodes[int(aSeed.y * 7.99)];
  vInk = vec4((uAmbient * 1.6 + uSunColor * 0.45 * sunShadowFast(p)), smoothstep(0.8, 2.0, d) * smoothstep(12.0, 8.0, d));
}`;

const SPLASH = /* glsl */ `${HEAD}${GLSL_TERRAIN}${DRY}
uniform vec4 uFall;
uniform float uWaterLevel;
void letter() {
  float rate = 2.2 + aSeed.w;
  float t = fract(uTime * rate + aSeed.x);
  float loopId = floor(uTime * rate + aSeed.x);
  vec2 r = hash22(vec2(loopId * 0.37, aSeed.z * 211.0));
  vec3 fwd = cross(uCamUp, uCamRight);
  vec2 xz = uCamPos.xz + normalize(fwd.xz + 1e-4) * 6.0 + (r - 0.5) * 18.0;
  vec3 p = vec3(xz.x, max(groundHeight(xz), uWaterLevel), xz.y);
  if (aSeed.w > uFall.x || dry(p)) { hide(); return; }
  p.y += 0.05 + 0.10 * sin(t * 3.14);
  place(p, 0.05 + 0.08 * t, 0.0);
  vCode = uCodes[int(t * 7.99)];
  vInk = vec4(uAmbient * 1.6 + uSunColor * 0.15, (1.0 - t) * 0.9);
}`;

export type WeatherKind = 'clear' | 'rain' | 'snow';

export class Weather {
  private readonly rain = { value: new THREE.Vector4(0, 0, 0, 0) };
  private readonly snow = { value: new THREE.Vector4(0, 0, 0, 0) };
  private target: WeatherKind = 'clear';
  private readonly meshes: { mesh: THREE.Mesh; amount: { value: THREE.Vector4 } }[] = [];

  constructor(rng: Rng, terrain: Terrain, waterLevel: number, big: THREE.Texture, list: DrawList, roof: { x: number; z: number; half: number; top: number; turn: number } | null = null) {
    const uRoof = { value: roof ? new THREE.Vector4(roof.x, roof.z, roof.half, roof.top) : new THREE.Vector4() };
    const uRoofTurn = { value: new THREE.Vector2(Math.cos(roof?.turn ?? 0), Math.sin(roof?.turn ?? 0)) };
    const add = (vertex: string, count: number, letters: string, amount: { value: THREE.Vector4 }): void => {
      const mesh = new THREE.Mesh(seeded(count, rng));
      mesh.frustumCulled = false;
      list.add({ mesh, letters: freeLetterMaterials(vertex, { ...terrain.uniforms, uWaterLevel: { value: waterLevel }, uFall: amount, uRoof, uRoofTurn, uCodes: { value: codes(letters) } }, big, { depthWrite: false }).letters, order: 9 });
      this.meshes.push({ mesh, amount });
    };
    add(RAIN, 2600, "||!|'|!|", this.rain);
    add(SPLASH, 260, "..'oo()~", this.rain);
    add(SNOW, 2200, '.*.+*.o*', this.snow);
    this.step(0);
  }

  set(kind: WeatherKind, instant = false): void {
    this.target = kind;
    if (instant) {
      this.rain.value.x = kind === 'rain' ? 1 : 0;
      this.snow.value.x = kind === 'snow' ? 1 : 0;
    }
  }

  /** How much of the sky the weather covers. */
  get storm(): number {
    return Math.max(this.rain.value.x, this.snow.value.x);
  }

  get wet(): number {
    return this.rain.value.x;
  }

  step(dt: number): void {
    const go = (v: THREE.Vector4, on: boolean): void => {
      v.x += ((on ? 1 : 0) - v.x) * Math.min(1, dt * 0.9);
      if (v.x < 0.004 && !on) v.x = 0;
    };
    go(this.rain.value, this.target === 'rain');
    go(this.snow.value, this.target === 'snow');
    for (const m of this.meshes) m.mesh.userData.hidden = m.amount.value.x === 0;
  }
}

const BIRD = /* glsl */ `${HEAD}
uniform vec4 uFlock;
void letter() {
  float lap = uTime * 0.045 + aSeed.w * 0.05;
  float a = lap * 6.283 + uFlock.w;
  vec3 mid = vec3(cos(a) * 95.0, 0.0, sin(a) * 60.0) + uFlock.xyz;
  vec3 p = mid + vec3((aSeed.x - 0.5) * 16.0, (aSeed.y - 0.5) * 5.0 + sin(uTime * 0.7 + aSeed.z * 9.0) * 1.2, (aSeed.z - 0.5) * 12.0);
  float d = distance(p, uCamPos);
  place(p, 1.15 + 0.5 * aSeed.y, sin(uTime * 0.8 + aSeed.x * 6.0) * 0.25);
  float flap = fract(uTime * (2.2 + aSeed.x) + aSeed.z);
  float glide = step(0.55, fract(uTime * 0.17 + aSeed.y));
  vCode = glide > 0.5 ? uCodes[1] : uCodes[int(flap * 4.0)];
  vec4 fog = fogAt(p);
  vInk = vec4(mix(uAmbient * 0.12, fog.rgb, fog.a * 0.6), 1.0);
}`;

export function addBirds(x: number, y: number, z: number, count: number, rng: Rng, big: THREE.Texture, list: DrawList): void {
  const mesh = new THREE.Mesh(seeded(count, rng));
  mesh.frustumCulled = false;
  list.add({
    mesh,
    letters: freeLetterMaterials(BIRD, { uFlock: { value: new THREE.Vector4(x, y, z, rng.next() * 6.28) }, uCodes: { value: codes('v~^-v~^-') } }, big).letters,
    order: 0,
  });
}

const FIREFLY = /* glsl */ `${HEAD}
uniform vec4 uFlock;
void letter() {
  vec3 p = uFlock.xyz + (aSeed.xyz - 0.5) * vec3(uFlock.w * 2.0, 1.8, uFlock.w * 2.0);
  p += vec3(sin(uTime * 0.7 + aSeed.x * 40.0), sin(uTime * 0.9 + aSeed.y * 40.0) * 0.5, cos(uTime * 0.6 + aSeed.z * 40.0)) * 0.8;
  float on = pow(max(sin(uTime * (0.8 + aSeed.w) + aSeed.x * 50.0), 0.0), 3.0);
  place(p, 0.07, 0.0);
  vCode = uCodes[int(aSeed.w * 7.99)];
  vInk = vec4(vec3(0.75, 1.0, 0.28) * 3.0 * on, on * 1.6);
}`;

export function addFireflies(x: number, y: number, z: number, radius: number, count: number, rng: Rng, big: THREE.Texture, list: DrawList): void {
  const mesh = new THREE.Mesh(seeded(count, rng));
  mesh.frustumCulled = false;
  list.add({
    mesh,
    letters: freeLetterMaterials(FIREFLY, { uFlock: { value: new THREE.Vector4(x, y, z, radius) }, uCodes: { value: codes('*.+*o.*+') } }, big, { depthWrite: false }).letters,
    order: 8,
  });
}

/** A lamp or fire light. Index 0 and 1 cast shadows. */
export function setLamp(i: number, x: number, y: number, z: number, reach: number, color: THREE.Color, power: number, falloff: number): void {
  G.uLampPos.value[i]!.set(x, y, z, reach);
  G.uLampColor.value[i]!.set(color.r * power, color.g * power, color.b * power, falloff);
  G.uLampCount.value = Math.max(G.uLampCount.value, i + 1);
}
