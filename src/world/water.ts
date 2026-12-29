import * as THREE from 'three';
import { clamp, lerp, nearestOnSegment, smooth } from '../core/math';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { DrawList } from '../render/drawlist';
import { G, GLSL_GLOBALS, GLSL_GRAIN } from '../render/globals';
import { GLSL_HEAD } from '../render/gl';
import { code, freeLetterMaterials, stripGeometry } from './letters';
import { GLSL_TERRAIN, type Terrain } from './terrain';

export interface RiverPoint {
  x: number;
  z: number;
  /** Surface height. */
  y: number;
  /** Half width. */
  w: number;
}

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

export interface WaterDef {
  /** A river follows points; still water covers everything below `level`. A place can have both: a brook that runs into the sea. */
  river?: RiverPoint[];
  level?: number;
  /** Mean speed in metres per second. */
  speed: number;
  obstacles?: Obstacle[];
  shallow: number;
  deep: number;
  /** Number of travelling streaks. */
  streaks: number;
  /** Drift for still water. */
  drift?: { x: number; z: number };
  ripple: number;
  /** Still water rises this much with every phase of a boss. */
  tide?: number;
}

const RES = 192;
/** Surface heights baked for fast lookups. */
const LEVEL_RES = 512;

/** Nearest place on a river: distance, surface height, half width and direction. */
export function riverAt(points: RiverPoint[], x: number, z: number): { d: number; y: number; w: number; side: number; dx: number; dz: number } {
  let best = { d: Infinity, y: 0, w: 1, side: 0, dx: 1, dz: 0 };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const { d, t } = nearestOnSegment(x, z, a.x, a.z, b.x, b.z);
    if (d < best.d) {
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      const dx = (b.x - a.x) / l;
      const dz = (b.z - a.z) / l;
      const cross = dx * (z - a.z) - dz * (x - a.x);
      best = { d, y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), side: Math.sign(cross) || 1, dx, dz };
    }
  }
  return best;
}

/** Turns a few control points into a smooth dense path. */
export function smoothRiver(points: RiverPoint[], per = 10): RiverPoint[] {
  const out: RiverPoint[] = [];
  const cr = (a: number, b: number, c: number, d: number, t: number): number =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let i = 0; i < points.length - 1; i++) {
    const p = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!] as const;
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (key: keyof RiverPoint): number => cr(p[0][key], p[1][key], p[2][key], p[3][key], t);
      out.push({ x: f('x'), z: f('z'), y: lerp(p[1].y, p[2].y, t), w: f('w') });
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

const SURFACE_VERT = /* glsl */ `${GLSL_HEAD}
in vec3 position;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTide;
out vec3 vWorld;
void main() { vWorld = position; vWorld.y += uTide; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`;

const SURFACE_FRAG = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}${GLSL_TERRAIN}${GLSL_GRAIN}
in vec3 vWorld;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
uniform sampler2D uFlow;
uniform vec4 uFlowArea;
uniform vec3 uShallow, uDeep;
uniform float uRipple;
uniform vec4 uRings[8];
/* Noise stretched along the current. Two copies take turns so it never smears. */
float streaks(vec2 xz, vec2 dir, float speed, float phase) {
  vec2 q = vec2(dot(xz, dir), dot(xz, vec2(-dir.y, dir.x)));
  q.x -= speed * phase;
  return texture(uNoise, vec2(q.x / 26.0, q.y / 6.0)).g;
}
void main() {
  vec2 xz = vWorld.xz;
  vec4 flow = texture(uFlow, (xz - uFlowArea.xy) / uFlowArea.zw);
  float speed = length(flow.xy);
  vec2 dir = speed > 0.01 ? flow.xy / speed : uWind.xy;
  float depth = vWorld.y - groundHeight(xz);
  if (depth < 0.0) discard;
  const float CYCLE = 5.0;
  float t0 = fract(uTime / CYCLE), t1 = fract(uTime / CYCLE + 0.5);
  float a = streaks(xz, dir, speed, (t0 - 0.5) * CYCLE);
  float b = streaks(xz + 9.7, dir, speed, (t1 - 0.5) * CYCLE);
  float s = mix(a, b, abs(t0 - 0.5) * 2.0);
  /* Slopes for reflections. */
  vec2 e = vec2(0.35, 0.0);
  vec2 q = xz * 0.055, d1 = uWind.xy * uTime * 0.018 + dir * speed * uTime * 0.02, d2 = vec2(-uWind.y, uWind.x) * uTime * 0.013;
  float h0 = texture(uNoise, q + d1).g + texture(uNoise, q * 1.9 - d2).g * 0.6;
  float hx = texture(uNoise, q + d1 + e.xy * 0.055).g + texture(uNoise, q * 1.9 - d2 + e.xy * 0.1).g * 0.6;
  float hz = texture(uNoise, q + d1 + e.yx * 0.055).g + texture(uNoise, q * 1.9 - d2 + e.yx * 0.1).g * 0.6;
  float gust = gustAt(xz);
  float amp = uRipple * (0.5 + gust + speed * 0.7) * (0.35 + 0.65 * smoothstep(0.0, 0.5, depth));
  vec3 n = vec3((h0 - hx) * amp, 1.0, (h0 - hz) * amp);
  /* Rings spreading from people. */
  float ring = 0.0;
  for (int i = 0; i < 8; i++) {
    if (uRings[i].w <= 0.0) continue;
    vec2 v = xz - uRings[i].xy;
    float r = length(v), age = uRings[i].z;
    float w = exp(-pow((r - age * 0.9) / 0.10, 2.0)) * exp(-age * 0.9) * uRings[i].w;
    ring += w;
    n.xz += v / max(r, 0.01) * w * 0.8;
  }
  n = normalize(n);
  float shore = 1.0 - smoothstep(0.02, 0.16 + 0.10 * s, depth + (s - 0.5) * 0.12);
  float foam = clamp(flow.a * smoothstep(0.42, 0.62, s) * 1.3 + shore * smoothstep(0.35, 0.6, s) * (0.3 + min(speed, 1.0)) + ring * 0.8, 0.0, 1.0);
  float line = smoothstep(0.55, 0.66, s) * clamp(speed * 0.6 + 0.12, 0.0, 0.8);
  float shallow = 1.0 - smoothstep(0.05, 1.1, depth);
  vec3 c = mix(uDeep, uShallow, shallow) * (0.6 + 0.8 * s);
  o0 = vec4(sqrt(clamp(c, 0.0, 1.0)), 0.0);
  o1 = vec4(octEncode(n), ${Mat.water}.0, 0.0);
  o2 = vec4(0.0, shallow * 0.6, clamp(foam * 0.8 + line * 0.35, 0.0, 1.0), 1.0);
}`;

const STREAK_VERT = /* glsl */ `
in vec3 position;
in vec4 aPos;
in vec4 aInfo;
uniform float uTide;
void letter() {
  if (aInfo.x <= 0.01) { hide(); return; }
  vec3 p = aPos.xyz;
  p.y += uTide;
  float eye = distance(p, uCamPos);
  float size = aInfo.z * (1.0 + max(eye - 7.0, 0.0) * 0.045);
  vec3 along = vec3(cos(aPos.w), 0.0, sin(aPos.w));
  if (dot(along, uCamRight) < 0.0) along = -along;
  /* Lies on the water but leans toward the camera, so it stays readable at low angles. */
  vec3 up = normalize(mix(cross(along, vec3(0.0, 1.0, 0.0)) * -1.0, vec3(0.0, 1.0, 0.0), 0.45));
  if (dot(up, uCamUp) < 0.0) up = -up;
  p += along * position.x * size + up * (position.y - 0.5) * size * 1.5;
  p.y += 0.03;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = aInfo.y;
  float shade = sunShadowFast(aPos.xyz) * cloudShadow(aPos.xz);
  vec3 v = normalize(aPos.xyz - uCamPos);
  vec3 r = normalize(vec3(v.x, abs(v.y) + 0.05, v.z));
  vec3 light = skyGradient(r) * 0.75 + uSunColor * shade * 0.32 + uAmbient * 0.5;
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - aPos.xyz;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * 0.7;
  }
  vec4 fog = fogAt(aPos.xyz);
  vInk = vec4(mix(light * aInfo.w, fog.rgb, fog.a), smoothstep(0.0, 0.5, aInfo.x) * smoothstep(0.5, 1.4, eye));
}`;

const TRAIL = 12;

/** Rivers and still water: a solved current, a reflecting surface and letters that ride it. */
export class Water {
  /** How far still water stands above its usual level. */
  readonly tide = { value: 0 };
  readonly rings = Array.from({ length: 8 }, () => new THREE.Vector4());
  private readonly flow = new Float32Array(RES * RES * 4);
  private readonly area = new THREE.Vector4(-64, -64, 128, 128);
  private readonly streaks: { x: number; z: number; life: number; span: number; trail: Float32Array; filled: number; calm: number; foam: boolean }[] = [];
  private aPos!: THREE.InstancedBufferAttribute;
  private aInfo!: THREE.InstancedBufferAttribute;
  private ringNext = 0;
  private readonly levels = new Float32Array(LEVEL_RES * LEVEL_RES);

  constructor(readonly def: WaterDef, private readonly terrain: Terrain, private readonly rng: Rng, big: THREE.Texture, list: DrawList) {
    this.solve();
    if (def.river) this.bakeLevels(def.river);
    const tex = new THREE.DataTexture(new Float32Array(this.flow), RES, RES, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const col = (hex: number): THREE.IUniform => ({ value: new THREE.Color().setHex(hex, THREE.SRGBColorSpace) });
    const mesh = new THREE.Mesh(this.surface());
    mesh.frustumCulled = false;
    list.add({
      mesh,
      geometry: new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: SURFACE_VERT, fragmentShader: SURFACE_FRAG, side: THREE.DoubleSide,
        uniforms: {
          ...G, ...terrain.uniforms, uFlow: { value: tex }, uFlowArea: { value: this.area }, uShallow: col(def.shallow), uDeep: col(def.deep),
          uRipple: { value: def.ripple }, uRings: { value: this.rings }, uTide: this.tide,
        },
      }),
    });
    this.buildStreaks(big, list);
  }

  levelAt(x: number, z: number): number {
    const still = (this.def.level ?? -Infinity) + this.tide.value;
    if (!this.def.river) return still;
    const a = this.area;
    const i = Math.floor(((x - a.x) / a.z) * LEVEL_RES);
    const j = Math.floor(((z - a.y) / a.w) * LEVEL_RES);
    return i < 0 || j < 0 || i >= LEVEL_RES || j >= LEVEL_RES ? still : Math.max(still, this.levels[j * LEVEL_RES + i]!);
  }

  private bakeLevels(river: RiverPoint[]): void {
    const a = this.area;
    for (let j = 0; j < LEVEL_RES; j++) {
      for (let i = 0; i < LEVEL_RES; i++) {
        const r = riverAt(river, a.x + ((i + 0.5) / LEVEL_RES) * a.z, a.y + ((j + 0.5) / LEVEL_RES) * a.w);
        this.levels[j * LEVEL_RES + i] = r.d < r.w + 1.5 ? r.y : -Infinity;
      }
    }
  }

  flowAt(x: number, z: number): { x: number; z: number; foam: number } {
    const a = this.area;
    const px = clamp(((x - a.x) / a.z) * RES - 0.5, 0, RES - 1.001);
    const pz = clamp(((z - a.y) / a.w) * RES - 0.5, 0, RES - 1.001);
    const i = Math.floor(px);
    const j = Math.floor(pz);
    const u = px - i;
    const v = pz - j;
    const read = (k: number): number => {
      const at = (p: number, q: number): number => this.flow[(q * RES + p) * 4 + k]!;
      return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
    };
    return { x: read(0), z: read(1), foam: read(3) };
  }

  /** Starts a ring, for a step or a splash. */
  splash(x: number, z: number, power: number): void {
    this.rings[this.ringNext]!.set(x, z, 0, power);
    this.ringNext = (this.ringNext + 1) % this.rings.length;
  }

  /**
   * Solves the stream function: banks and rocks are streamlines, so the current speeds up where the
   * river narrows and curls around whatever stands in it.
   */
  private solve(): void {
    const { river, obstacles = [], speed, drift, level } = this.def;
    const cell = this.area.z / RES;
    const psi = new Float32Array(RES * RES);
    const fixed = new Uint8Array(RES * RES);
    const wet = new Uint8Array(RES * RES);
    const at = (i: number, j: number): [number, number] => [this.area.x + (i + 0.5) * cell, this.area.y + (j + 0.5) * cell];
    for (let j = 0; j < RES; j++) {
      for (let i = 0; i < RES; i++) {
        const [x, z] = at(i, j);
        const k = j * RES + i;
        let cross: number;
        let half: number;
        if (river) {
          const r = riverAt(river, x, z);
          cross = (r.d * r.side) / r.w;
          half = r.w;
        } else {
          cross = (-(drift?.z ?? 0) * x + (drift?.x ?? 1) * z) / 40;
          half = 40;
        }
        psi[k] = clamp(cross, -1, 1) * (river ? 1 : half / 40);
        if (river && Math.abs(cross) >= 1) fixed[k] = 1;
        else wet[k] = 1;
        if (i === 0 || j === 0 || i === RES - 1 || j === RES - 1) fixed[k] = 1;
      }
    }
    for (const o of obstacles) {
      const ci = Math.round((o.x - this.area.x) / cell - 0.5);
      const cj = Math.round((o.z - this.area.y) / cell - 0.5);
      const value = psi[clamp(cj, 0, RES - 1) * RES + clamp(ci, 0, RES - 1)]!;
      const n = Math.ceil(o.r / cell);
      for (let j = cj - n; j <= cj + n; j++) {
        for (let i = ci - n; i <= ci + n; i++) {
          if (i < 0 || j < 0 || i >= RES || j >= RES) continue;
          const [x, z] = at(i, j);
          if (Math.hypot(x - o.x, z - o.z) > o.r) continue;
          psi[j * RES + i] = value;
          fixed[j * RES + i] = 1;
        }
      }
    }
    for (let it = 0; it < 260; it++) {
      for (let j = 1; j < RES - 1; j++) {
        for (let i = 1 + ((it + j) & 1); i < RES - 1; i += 2) {
          const k = j * RES + i;
          if (!fixed[k]) psi[k]! += 1.6 * ((psi[k - 1]! + psi[k + 1]! + psi[k - RES]! + psi[k + RES]!) * 0.25 - psi[k]!);
        }
      }
    }
    const mean = river ? river.reduce((s, p) => s + p.w, 0) / river.length : 1;
    const gain = river ? speed * mean : speed * 40 / Math.max(0.01, Math.hypot(drift?.x ?? 1, drift?.z ?? 0));
    for (let j = 1; j < RES - 1; j++) {
      for (let i = 1; i < RES - 1; i++) {
        const k = j * RES + i;
        if (!wet[k]) continue;
        let vx = ((psi[k + RES]! - psi[k - RES]!) / (2 * cell)) * gain;
        let vz = (-(psi[k + 1]! - psi[k - 1]!) / (2 * cell)) * gain;
        const v = Math.hypot(vx, vz);
        const cap = speed * 2.6;
        if (v > cap) {
          vx *= cap / v;
          vz *= cap / v;
        }
        this.flow.set([vx, vz, 0, 0], k * 4);
      }
    }
    if (river && level !== undefined) {
      // The sea around a brook drifts on as it would without one.
      const l = Math.max(0.01, Math.hypot(drift?.x ?? 1, drift?.z ?? 0));
      for (let k = 0; k < RES * RES; k++) if (!wet[k]) this.flow.set([((drift?.x ?? 1) / l) * speed, ((drift?.z ?? 0) / l) * speed, 0, 0], k * 4);
    }
    // Foam trails downstream of every rock and gathers in fast water.
    for (let j = 1; j < RES - 1; j++) {
      for (let i = 1; i < RES - 1; i++) {
        const k = j * RES + i;
        if (!wet[k]) continue;
        const [x, z] = at(i, j);
        let foam = smooth(speed * 1.35, speed * 2.2, Math.hypot(this.flow[k * 4]!, this.flow[k * 4 + 1]!)) * 0.7;
        for (const o of obstacles) {
          const f = this.flowAt(o.x + o.r * 1.6, o.z);
          const g = this.flowAt(o.x - o.r * 1.6, o.z);
          const h = this.flowAt(o.x, o.z + o.r * 1.6);
          let dx = f.x + g.x + h.x;
          let dz = f.z + g.z + h.z;
          const l = Math.hypot(dx, dz) || 1;
          dx /= l;
          dz /= l;
          const a = (x - o.x) * dx + (z - o.z) * dz;
          const b = Math.abs(-(x - o.x) * dz + (z - o.z) * dx);
          const wake = a > -o.r * 1.5 ? Math.exp(-Math.max(0, a) / (o.r * 4)) * smooth(o.r * 1.7 + Math.max(0, a) * 0.12, o.r * 0.7, b) : 0;
          foam = Math.max(foam, wake * clamp(l, 0, 1));
        }
        this.flow[k * 4 + 3] = clamp(foam, 0, 1);
      }
    }
  }

  private surface(): THREE.BufferGeometry {
    const pos: number[] = [];
    const idx: number[] = [];
    const { river } = this.def;
    if (river) {
      const across = 8;
      river.forEach((p, i) => {
        const a = river[Math.max(0, i - 1)]!;
        const b = river[Math.min(river.length - 1, i + 1)]!;
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        const nx = -(b.z - a.z) / l;
        const nz = (b.x - a.x) / l;
        for (let k = 0; k <= across; k++) {
          const s = ((k / across) * 2 - 1) * (p.w + 1.5);
          pos.push(p.x + nx * s, p.y, p.z + nz * s);
          if (i > 0 && k > 0) {
            const q = i * (across + 1) + k;
            idx.push(q, q - 1, q - across - 2, q, q - across - 2, q - across - 1);
          }
        }
      });
    }
    if (!river || this.def.level !== undefined) {
      const y = this.def.level ?? 0;
      const s = 2000;
      const n = pos.length / 3;
      pos.push(-s, y, -s, s, y, -s, s, y, s, -s, y, s);
      idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  private buildStreaks(big: THREE.Texture, list: DrawList): void {
    const n = this.def.streaks;
    if (!n) return;
    const geo = stripGeometry(1);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(n * TRAIL * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aInfo = new THREE.InstancedBufferAttribute(new Float32Array(n * TRAIL * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', this.aPos);
    geo.setAttribute('aInfo', this.aInfo);
    geo.instanceCount = n * TRAIL;
    const mesh = new THREE.Mesh(geo);
    mesh.frustumCulled = false;
    list.add({ mesh, letters: freeLetterMaterials(STREAK_VERT, { uTide: this.tide }, big, { depthWrite: false }).letters, order: 4 });
    for (let i = 0; i < n; i++) {
      this.streaks.push({ x: 0, z: 0, life: 0, span: 1, trail: new Float32Array(TRAIL * 2 + 2), filled: 0, calm: 1, foam: false });
      this.launch(i, true);
    }
  }

  private focus = { x: 0, z: 0 };
  /** Streaks only live near the camera, so none are wasted. */
  follow(x: number, z: number): void {
    this.focus.x = x;
    this.focus.z = z;
  }

  private launch(i: number, first: boolean): void {
    const s = this.streaks[i]!;
    const { rng } = this;
    for (let tries = 0; tries < 24; tries++) {
      const reach = 34 * Math.sqrt(rng.next());
      const a = rng.range(0, Math.PI * 2);
      const x = this.focus.x + Math.cos(a) * reach;
      const z = this.focus.z + Math.sin(a) * reach;
      const level = this.levelAt(x, z);
      if (level === -Infinity || level - this.terrain.height(x, z) < 0.06) continue;
      const f = this.flowAt(x, z);
      const v = Math.hypot(f.x, f.z);
      s.foam = rng.next() < f.foam * 0.9;
      // Fast water gets more streaks: calm places reject some of them.
      if (!s.foam && this.def.river && this.def.level === undefined && rng.next() > 0.3 + v / this.def.speed) continue;
      s.x = x;
      s.z = z;
      s.calm = clamp(1.4 - v / (this.def.speed * 1.2), 0.25, 1);
      break;
    }
    s.span = rng.range(2.4, 5);
    s.life = first ? rng.range(0, s.span) : 0;
    s.filled = 0;
    for (let k = 0; k <= TRAIL; k++) {
      s.trail[k * 2] = s.x;
      s.trail[k * 2 + 1] = s.z;
    }
  }

  step(dt: number): void {
    for (const r of this.rings) if (r.w > 0) {
      r.z += dt;
      if (r.z > 4) r.w = 0;
    }
    for (let i = 0; i < this.streaks.length; i++) {
      const s = this.streaks[i]!;
      s.life += dt;
      const f = this.flowAt(s.x, s.z);
      s.x += f.x * dt;
      s.z += f.z * dt;
      const gap = s.foam ? 0.2 : 0.15;
      if (Math.hypot(s.x - s.trail[0]!, s.z - s.trail[1]!) >= gap) {
        s.trail.copyWithin(2, 0, TRAIL * 2);
        s.trail[0] = s.x;
        s.trail[1] = s.z;
        s.filled = Math.min(TRAIL, s.filled + 1);
      }
      const dry = this.levelAt(s.x, s.z) - this.terrain.height(s.x, s.z) < 0.03;
      if (s.life > s.span || dry) this.launch(i, false);
    }
  }

  publish(): void {
    if (!this.streaks.length) return;
    const calmLetters = ['~', '-', '~', '_', '-', '~'].map(code);
    const fastLetters = ['=', '~', '=', '-', '=', '~'].map(code);
    const foamLetters = ['*', 'o', "'", '*', '.', 'o'].map(code);
    this.streaks.forEach((s, i) => {
      const length = s.foam ? 4 : Math.round(lerp(7, TRAIL, s.calm));
      const fade = Math.min(1, s.life * 2.2, (s.span - s.life) * 1.6);
      const letters = s.foam ? foamLetters : s.calm > 0.6 ? calmLetters : fastLetters;
      for (let k = 0; k < TRAIL; k++) {
        const o = i * TRAIL + k;
        if (k >= length || k >= s.filled) {
          this.aInfo.setXYZW(o, 0, 0, 0, 0);
          continue;
        }
        const x = s.trail[k * 2]!;
        const z = s.trail[k * 2 + 1]!;
        const angle = Math.atan2(z - s.trail[k * 2 + 3]!, x - s.trail[k * 2 + 2]!);
        const bob = s.foam ? Math.sin(s.life * 9 + k * 2.1 + i) * 0.05 + 0.03 : 0;
        const taper = 1 - (k / length) * 0.6;
        this.aPos.setXYZW(o, x + (s.foam ? Math.sin(i * 7 + k * 3) * 0.12 : 0), this.levelAt(x, z) + bob, z + (s.foam ? Math.cos(i * 5 + k * 4) * 0.12 : 0), angle);
        this.aInfo.setXYZW(o, fade * taper, letters[(k + i) % letters.length]!, s.foam ? 0.17 : 0.14, s.foam ? 1.7 : 1.05);
      }
    });
    this.aPos.needsUpdate = this.aInfo.needsUpdate = true;
  }
}
