import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { DrawList } from '../render/drawlist';
import { codes, freeLetterMaterials, stripGeometry } from './letters';
import { GLSL_TERRAIN, type Terrain } from './terrain';

/** Small animals. Their whole path is a function of time and of where he is, so they cost the CPU nothing. */
export type LifeName = 'butterfly' | 'dragonfly' | 'sparrow' | 'crow' | 'gull' | 'fish' | 'moth';
export interface LifeDef { kind: LifeName; x: number; z: number; r: number; count: number }

const HEAD = /* glsl */ `${GLSL_TERRAIN}
in vec3 position;
in vec4 aSeed;
uniform float uCodes[8];
uniform vec4 uHome;
uniform vec3 uInks[4];
uniform float uLevel;
void place(vec3 p, float size, float turn, vec2 stretch) {
  vec2 q = (position.xy - vec2(0.0, 0.5)) * vec2(1.0, 1.45) * stretch * size;
  q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
  p += uCamRight * q.x + uCamUp * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
}
vec3 inkOf(float r) { return uInks[int(fract(r * 7.13) * 3.99)]; }
void lit(vec3 p, vec3 c, float a) {
  vec3 light = uAmbient * 1.1 + uSunColor * 0.75 * sunShadowFast(p);
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * 0.6;
  }
  vec4 fog = fogAt(p);
  vInk = vec4(mix(c * light * 1.6, fog.rgb, fog.a * 0.9), a);
}
/* Two letters make one winged animal: instance pairs share a seed, aSeed.w tells left from right. */
`;

/** Wanders from flower to flower. */
const FLUTTER = /* glsl */ `${HEAD}
uniform vec4 uFly;
void letter() {
  float t = uTime * uFly.x + aSeed.x * 40.0;
  vec2 xz = uHome.xy + (aSeed.yz - 0.5) * uHome.w * 1.8;
  xz += vec2(sin(t * 0.7 + aSeed.y * 9.0) + 0.5 * sin(t * 1.9), cos(t * 0.6 + aSeed.z * 9.0) + 0.5 * cos(t * 2.3)) * uFly.y;
  vec2 away = xz - uActors[0].xz;
  float l = length(away);
  xz += away / max(l, 0.1) * (1.0 - smoothstep(0.6, 2.2, l)) * 1.4;
  float y = max(groundHeight(xz), uLevel) + uFly.z * (0.7 + 0.5 * sin(t * 1.1 + aSeed.x * 20.0)) + 0.12 * sin(t * 6.0);
  vec3 p = vec3(xz.x, y, xz.y);
  float side = aSeed.w < 0.5 ? -1.0 : 1.0;
  float flap = abs(sin(uTime * uFly.w + aSeed.x * 30.0));
  float size = 0.06 + 0.03 * aSeed.y;
  p += uCamRight * side * size * 0.45 * (0.35 + 0.65 * flap);
  place(p, size, side * (0.25 + 0.5 * (1.0 - flap)), vec2(0.35 + 0.65 * flap, 1.0));
  vCode = uCodes[side < 0.0 ? 0 : 1];
  float d = distance(p, uCamPos);
  lit(p, inkOf(aSeed.x), smoothstep(1.4, 2.3, d) * smoothstep(40.0, 30.0, d));
}`;

/** Pecks on the ground and flies up when somebody comes near. */
const PECK = /* glsl */ `${HEAD}
uniform vec4 uFly;
void letter() {
  float beat = uTime * (0.5 + 0.3 * aSeed.x) + aSeed.y * 20.0;
  float leg = floor(beat), k = smoothstep(0.0, 0.22, fract(beat));
  vec2 a = hash22(vec2(leg, aSeed.x * 91.0)) - 0.5, b = hash22(vec2(leg + 1.0, aSeed.x * 91.0)) - 0.5;
  vec2 xz = uHome.xy + (aSeed.yz - 0.5) * uHome.w * 1.6 + mix(a, b, k) * 0.9;
  vec2 from = xz - uActors[0].xz;
  float l = length(from);
  float up = 1.0 - smoothstep(uFly.x * 0.55, uFly.x, l + aSeed.x * 1.5);
  vec2 dir = normalize(from + (aSeed.yz - 0.5) * 1.5 + 1e-3);
  float hop = sin(k * 3.1416) * 0.10 * (1.0 - up);
  xz += dir * up * (4.0 + 3.0 * aSeed.z) + vec2(sin(uTime * 1.7 + aSeed.x * 30.0), cos(uTime * 1.5 + aSeed.y * 30.0)) * up * 1.6;
  vec3 p = vec3(xz.x, max(groundHeight(xz), uLevel) + uFly.y * 0.55 + hop + up * up * (3.6 + 2.6 * aSeed.y), xz.y);
  float side = aSeed.w < 0.5 ? -1.0 : 1.0;
  float flap = sin(uTime * uFly.z + aSeed.x * 30.0);
  float facing = sign(dot(b - a, vec2(uCamRight.x, uCamRight.z)) + 1e-4);
  if (up > 0.12) {
    p += uCamRight * side * uFly.y * 0.55 + uCamUp * abs(flap) * uFly.y * 0.25;
    place(p, uFly.y * 1.25, side * flap * 0.7, vec2(1.0));
    vCode = uCodes[side < 0.0 ? 2 : 3];
  } else {
    /* Body and head. The head dips to the ground now and then. */
    float dip = smoothstep(0.75, 0.9, sin(beat * 6.2831 + aSeed.z * 5.0)) * step(0.3, fract(beat));
    if (side > 0.0) p += uCamRight * facing * uFly.y * 0.5 + uCamUp * uFly.y * (0.42 - 0.85 * dip);
    place(p, uFly.y * (side > 0.0 ? 0.72 : 1.1), 0.0, vec2(side > 0.0 ? 1.0 : 1.35, 0.8));
    vCode = uCodes[side > 0.0 ? 1 : 0];
  }
  float d = distance(p, uCamPos);
  lit(p, inkOf(aSeed.x), smoothstep(0.4, 1.0, d) * smoothstep(60.0, 45.0, d));
}`;

/** Jumps out of the water, rarely, and never twice in the same spot. */
const LEAP = /* glsl */ `${HEAD}
uniform vec4 uFly;
void letter() {
  float beat = uTime * (0.10 + 0.08 * aSeed.x) + aSeed.y * 9.0;
  float leg = floor(beat), t = fract(beat) * 9.0;
  if (t > 1.0) { hide(); return; }
  vec2 r = hash22(vec2(leg, aSeed.z * 77.0)), xz = uHome.xy + (r - 0.5) * uHome.w * 1.7;
  float a = r.x * 40.0;
  float side = aSeed.w < 0.5 ? 0.0 : 1.0;
  float at = clamp(t - side * 0.09, 0.0, 1.0);
  xz += vec2(cos(a), sin(a)) * (at - 0.5) * 1.3;
  float level = uHome.z;
  if (groundHeight(xz) > level - 0.12) { hide(); return; }
  vec3 p = vec3(xz.x, level + sin(at * 3.1416) * 0.62 - 0.04, xz.y);
  float way = sign(dot(vec2(cos(a), sin(a)), vec2(uCamRight.x, uCamRight.z)) + 1e-4);
  place(p, side > 0.5 ? 0.13 : 0.19, way * (0.9 - 1.8 * at), vec2(1.2, 1.0));
  vCode = uCodes[side > 0.5 ? (way > 0.0 ? 2 : 3) : (way > 0.0 ? 0 : 1)];
  lit(p, inkOf(aSeed.x), 1.0);
}`;

interface Kind { vert: string; letters: string; inks: number[]; fly: [number, number, number, number] }
const KINDS: Record<LifeName, Kind> = {
  // speed, wander, height, wing beat
  butterfly: { vert: FLUTTER, letters: 'BB33BB33', inks: [0xffd84a, 0xf6f0ff, 0xff8a3c, 0x8ab8ff], fly: [0.55, 1.3, 0.75, 11] },
  dragonfly: { vert: FLUTTER, letters: '=-=-=-=-', inks: [0xd83a2a, 0x3ab0c8, 0xd8b03a, 0x4a8ad8], fly: [1.15, 2.1, 0.7, 34] },
  moth: { vert: FLUTTER, letters: "vv''vv''", inks: [0xd8d0c0, 0xb8b0a0, 0xe8e0d0, 0xa8a090], fly: [0.9, 0.8, 1.5, 17] },
  // distance at which it flies, size, wing beat
  sparrow: { vert: PECK, letters: 'oo\\/oo\\/', inks: [0x8a6038, 0xa87848, 0x705030, 0x9a7050], fly: [4.6, 0.13, 26, 0] },
  crow: { vert: PECK, letters: 'Oo\\/Oo\\/', inks: [0x18181e, 0x202028, 0x141418, 0x26262e], fly: [6.2, 0.24, 13, 0] },
  gull: { vert: PECK, letters: 'Oo\\/Oo\\/', inks: [0xf0f0ec, 0xe0e4e8, 0xf6f4ee, 0xc8ccd0], fly: [5.6, 0.22, 11, 0] },
  fish: { vert: LEAP, letters: 'DC<>DC<>', inks: [0xc8d4dc, 0xa8b8c4, 0xe0e4e4, 0xd89a6a], fly: [0, 0, 0, 0] },
};

export function addLife(d: LifeDef, level: number, terrain: Terrain, rng: Rng, big: THREE.Texture, list: DrawList): void {
  const k = KINDS[d.kind];
  const g = stripGeometry(1);
  const seeds = new Float32Array(d.count * 8);
  for (let i = 0; i < d.count; i++) {
    const s = [rng.next(), rng.next(), rng.next()];
    for (const half of [0, 1]) seeds.set([...s, half], i * 8 + half * 4);
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = d.count * 2;
  const mesh = new THREE.Mesh(g);
  mesh.frustumCulled = false;
  list.add({
    mesh, order: 3,
    letters: freeLetterMaterials(k.vert, {
      ...terrain.uniforms, uHome: { value: new THREE.Vector4(d.x, d.z, level, d.r) }, uFly: { value: new THREE.Vector4(...k.fly) }, uLevel: { value: level },
      uInks: { value: k.inks.map((c) => new THREE.Color().setHex(c, THREE.SRGBColorSpace)) }, uCodes: { value: codes(k.letters) },
    }, big).letters,
  });
}
