import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { DrawList } from '../render/drawlist';
import { codes, freeLetterMaterials, stripGeometry } from './letters';

export interface FallDef {
  /** Middle of the lip. */
  x: number;
  z: number;
  /** Where the water leaves the rock, and where it lands. */
  top: number;
  foot: number;
  /** Half its width. */
  half: number;
  /** Which way it falls: 0 is toward +z. */
  turn: number;
  /** Letters in the falling water. */
  count: number;
  color?: number;
  /** Ledges on which it breaks, as shares of the height from the top. */
  ledges?: readonly number[];
}

const HEAD = /* glsl */ `
in vec3 position;
in vec4 aSeed;
uniform float uCodes[8];
uniform vec4 uLip;
uniform vec4 uWay;
uniform vec4 uTint;
uniform vec4 uLedge;
/* x is across, d is how far the water has thrown itself out from the rock. */
vec3 fallAt(float x, float d, float y) { return vec3(uLip.x + uWay.y * x + uWay.x * d, y, uLip.z - uWay.x * x + uWay.y * d); }
vec3 lightAt(vec3 p) {
  vec3 c = uAmbient * 1.15 + uSunColor * (0.35 + 0.5 * sunShadowFast(p));
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    c += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * 0.5;
  }
  return c;
}
void turned(vec3 p, vec2 size, float turn) {
  vec2 q = (position.xy - vec2(0.0, 0.5)) * vec2(1.0, 1.45) * size;
  q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
  p += uCamRight * q.x + uCamUp * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
}
`;

const DROP = /* glsl */ `${HEAD}
void letter() {
  float H = uLip.y - uLip.w;
  float T = sqrt(2.0 * H / 9.0) * (0.92 + 0.16 * aSeed.y);
  float t = fract(uTime / T + aSeed.x);
  float run = floor(uTime / T + aSeed.x);
  float x = (aSeed.z * 2.0 - 1.0);
  /* Threads: the water gathers in strands that wander slowly. */
  x += 0.09 * sin(x * 17.0 + uTime * 0.5) + 0.03 * sin(run * 3.1 + aSeed.w * 20.0);
  float fell = 0.16 * t + 0.84 * t * t;
  float out1 = 0.25 + 1.1 * t * (0.6 + 0.4 * aSeed.w) * min(1.0, H / 7.0);
  /* Every ledge throws it outward again. */
  float broken = 0.0;
  for (int i = 0; i < 3; i++) {
    float l = uLedge[i];
    if (l <= 0.0) continue;
    float past = fell - l;
    out1 += step(0.0, past) * (0.35 + 0.5 * aSeed.y) * (1.0 - exp(-past * 9.0));
    broken = max(broken, exp(-abs(past) * 16.0));
  }
  vec3 p = fallAt(x * uWay.z * (1.0 + 0.10 * t), out1, uLip.y - fell * H);
  p.xz += uWind.xy * gustAt(uLip.xz) * t * t * 0.35;
  float d = distance(p, uCamPos);
  float size = (0.17 + 0.10 * aSeed.w) * (1.0 + clamp((d - 10.0) * 0.022, 0.0, 1.6));
  float speed = 0.16 + 1.68 * t;
  turned(p, vec2(size, size * (0.9 + 0.75 * speed) * (1.0 - 0.5 * broken)), sin(aSeed.w * 40.0 + uTime) * 0.07);
  vCode = uCodes[broken > 0.45 ? 6 + int(aSeed.y * 1.99) : int(aSeed.w * 5.99)];
  float strand = 0.62 + 0.38 * sin(x * 23.0 + aSeed.y * 1.5);
  vec3 c = mix(uTint.rgb * 0.38, vec3(0.80, 0.90, 0.97), clamp(strand * strand * 0.9 + broken * 0.45 + (t - 0.5) * 0.25, 0.0, 1.0));
  vec4 fog = fogAt(p);
  vInk = vec4(mix(c * lightAt(p) * 0.74, fog.rgb, fog.a * 0.85), 0.98);
}`;

/** Foam that boils where it lands, and rings that run outward. */
const FOAM = /* glsl */ `${HEAD}
void letter() {
  float rate = 0.7 + 0.7 * aSeed.y;
  float t = fract(uTime * rate + aSeed.x), run = floor(uTime * rate + aSeed.x);
  vec2 r = hash22(vec2(run * 0.71, aSeed.z * 131.0));
  float x = (r.x * 2.0 - 1.0) * uWay.z * 1.15;
  float a = (r.y - 0.5) * 2.4;
  float reach = 0.9 + t * (1.4 + 1.8 * aSeed.w);
  vec3 p = fallAt(x + sin(a) * t * 1.6, reach + cos(a) * t * 0.8, uLip.w + 0.05);
  p.y += sin(t * 3.1416) * (0.12 + 0.75 * aSeed.w * aSeed.w) * step(0.35, aSeed.w);
  float d = distance(p, uCamPos);
  turned(p, vec2(0.14 + 0.12 * aSeed.w) * (1.0 + clamp((d - 10.0) * 0.02, 0.0, 1.2)), aSeed.y * 6.0 + t);
  vCode = uCodes[int(aSeed.w * 7.99)];
  vec4 fog = fogAt(p);
  vInk = vec4(mix(vec3(0.88, 0.95, 1.0) * lightAt(p) * 0.85, fog.rgb, fog.a * 0.85), smoothstep(1.0, 0.5, t) * 1.1);
}`;

/** Spray that hangs in the air and drifts off with the wind. */
const SPRAY = /* glsl */ `${HEAD}
void letter() {
  float rate = 0.13 + 0.08 * aSeed.y;
  float t = fract(uTime * rate + aSeed.x);
  float H = uLip.y - uLip.w;
  vec3 p = fallAt((aSeed.z * 2.0 - 1.0) * uWay.z * (1.1 + t), 1.0 + t * 2.6, uLip.w + 0.2 + t * (0.4 + aSeed.w) * min(H * 0.5, 3.2));
  p.xz += uWind.xy * t * t * (1.5 + 3.0 * aSeed.w);
  p += vec3(sin(uTime * 0.8 + aSeed.x * 30.0), 0.0, cos(uTime * 0.7 + aSeed.y * 30.0)) * 0.3 * t;
  float d = distance(p, uCamPos);
  turned(p, vec2(0.13 + 0.3 * t), sin(uTime * 0.5 + aSeed.w * 20.0));
  vCode = uCodes[int(aSeed.w * 7.99)];
  vec4 fog = fogAt(p);
  vInk = vec4(mix(vec3(0.8, 0.88, 0.95) * lightAt(p) * 0.85, fog.rgb, fog.a), smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.4, t) * 0.62 * smoothstep(1.2, 3.0, d));
}`;

export function addFall(f: FallDef, rng: Rng, big: THREE.Texture, list: DrawList): void {
  const tint = new THREE.Color().setHex(f.color ?? 0x7fb0c8, THREE.SRGBColorSpace);
  const uniforms = {
    uLip: { value: new THREE.Vector4(f.x, f.top, f.z, f.foot) },
    uWay: { value: new THREE.Vector4(Math.sin(f.turn), Math.cos(f.turn), f.half, 0) },
    uTint: { value: new THREE.Vector4(tint.r, tint.g, tint.b, 1) },
    uLedge: { value: new THREE.Vector4(f.ledges?.[0] ?? 0, f.ledges?.[1] ?? 0, f.ledges?.[2] ?? 0, 0) },
  };
  const add = (vertex: string, count: number, letters: string, order: number, depthWrite: boolean): void => {
    const g = stripGeometry(1);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => rng.next()), 4));
    g.instanceCount = count;
    const mesh = new THREE.Mesh(g);
    mesh.frustumCulled = false;
    list.add({ mesh, letters: freeLetterMaterials(vertex, { ...uniforms, uCodes: { value: codes(letters) } }, big, { depthWrite }).letters, order });
  };
  add(DROP, f.count, '|!l|i;*o', 3, true);
  add(FOAM, Math.round(90 + f.half * 60), "oO*8&'o.", 4, true);
  add(SPRAY, Math.round(30 + f.half * 14), "~()o'.-~", 5, false);
}
