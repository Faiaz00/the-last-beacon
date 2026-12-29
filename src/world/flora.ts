import * as THREE from 'three';
import type { MeshBuilder } from '../actors/builder';
import { FLORA, type FloraPatch } from '../content/flora';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { Mat } from '../materials/table';
import type { DrawList } from '../render/drawlist';
import { code, freeLetterMaterials, stripGeometry } from './letters';
import type { Splat } from './terrain';

const VERT = /* glsl */ `
in vec3 position;
in vec4 aAt;
in vec4 aRoot;
in vec4 aTint;
in vec4 aHow;
void letter() {
  /* aAt: place and height above the root. aRoot: root, chance. aTint: colour, size. aHow: letter, turn, looseness, lies flat. */
  float r = aRoot.w, up = aAt.w, dist = distance(aAt.xyz, uCamPos);
  if (dist > 62.0 || r < smoothstep(24.0, 62.0, dist) * 0.8) { hide(); return; }
  vec3 p = aAt.xyz;
  float gust = gustAt(aRoot.xz);
  float phase = dot(aRoot.xz, vec2(0.7, 1.3)) + r * 6.0;
  float loose = aHow.z;
  vec2 lean = uWind.xy * (gust * 0.5 + sin(uTime * (2.3 + 1.6 * r) + phase) * (0.10 + 0.16 * gust)) + vec2(-uWind.y, uWind.x) * sin(uTime * 1.7 + phase * 1.7) * 0.09;
  float push = 0.0;
  for (int i = 0; i < uActorCount; i++) {
    vec2 d = aRoot.xz - uActors[i].xz;
    float l = length(d);
    float k = 1.0 - smoothstep(uActors[i].w * 0.35, uActors[i].w * 0.95, l);
    lean += d / max(l, 0.05) * k * 1.1;
    push = max(push, k);
  }
  p.xz += lean * up * loose;
  p.y -= dot(lean, lean) * up * loose * 0.35;
  float turn = aHow.y + sin(uTime * (3.0 + 2.0 * r) + phase * 2.0) * (0.08 + 0.18 * gust) * loose + dot(lean, vec2(uCamRight.x, uCamRight.z)) * -0.6 * loose;
  float size = aTint.w * (1.0 + clamp((dist - 14.0) * 0.02, 0.0, 0.8));
  vec2 q = (position.xy - vec2(0.0, 0.5)) * vec2(1.0, 1.45);
  vec3 n = vec3(0.0, 1.0, 0.0);
  if (aHow.w > 0.5) {
    /* Fallen leaves: a gust lifts one edge and slides them along a little. */
    float stir = smoothstep(0.75, 1.3, gust + 0.35 * sin(uTime * 0.7 + r * 40.0));
    p.xz += uWind.xy * (sin(uTime * 1.9 + r * 30.0) * 0.10 * stir + 0.03 * sin(uTime * 0.6 + r * 17.0)) + normalize(aRoot.xz - uActors[0].xz + 1e-3) * push * 0.25;
    float a = aHow.y + stir * sin(uTime * 2.2 + r * 20.0) * 0.6 + push * 2.0;
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * size;
    p += vec3(q.x, 0.012 + 0.10 * stir * max(0.0, sin(uTime * 3.0 + r * 25.0 + q.x * 6.0)), q.y);
  } else {
    q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn)) * size;
#ifdef SHADOW
    p += vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y;
#else
    p += uCamRight * q.x + uCamUp * q.y;
#endif
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = aHow.x;
#ifdef SHADOW
  vInk = vec4(1.0);
#else
  if (veil(aAt.xyz) > fract(r * 37.3) * 0.9 + 0.08) { hide(); return; }
  float shade = sunShadowFast(aAt.xyz + n * 0.12) * cloudShadow(p.xz);
  vec3 view = normalize(p - uCamPos);
  float through = 0.55 + 0.7 * pow(max(dot(view, uSunDir), 0.0), 3.0);
  vec3 light = uAmbient * (0.75 + 0.25 * min(up * 2.0, 1.0)) + uSunColor * shade * through * 0.95;
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * 0.55 * lampShadowFast(i, p);
  }
  vec4 fog = fogAt(p);
  /* Leaves take on the colour of the light around them, so none of them glows at night. */
  float grey = dot(aTint.rgb, vec3(0.3, 0.59, 0.11));
  vec3 c = mix(aTint.rgb, vec3(grey) * vec3(1.12, 1.04, 0.6), 0.14 + 0.32 * step(aTint.r, aTint.g) * step(aTint.b, aTint.g));
  vInk = vec4(mix(c * light * 1.15, fog.rgb, fog.a), smoothstep(0.7, 1.7, dist));
#endif
}`;

export interface Land {
  height(x: number, z: number): number;
  splat(x: number, z: number): Splat;
  /** Surface of the water here, far below when it is dry. */
  water(x: number, z: number): number;
  /** Something stands here already. */
  taken(x: number, z: number): boolean;
  trees: readonly { x: number; z: number; colors: readonly number[] }[];
  bounds: { x: number; z: number; r: number };
}

/** Plants the patches of a place. The heavy cores of shrubs go into `mass`, everything else is letters. */
export class Flora {
  private readonly at: number[] = [];
  private readonly root: number[] = [];
  private readonly tint: number[] = [];
  private readonly how: number[] = [];
  private readonly ink = new THREE.Color();
  readonly count: number;

  constructor(patches: readonly FloraPatch[], land: Land, rng: Rng, mass: MeshBuilder, big: THREE.Texture, list: DrawList) {
    for (const p of patches) this.sow(p, land, rng, mass);
    this.count = this.at.length / 4;
    const geo = stripGeometry(1);
    for (const [name, data] of [['aAt', this.at], ['aRoot', this.root], ['aTint', this.tint], ['aHow', this.how]] as const) geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), 4));
    geo.instanceCount = this.count;
    const mesh = new THREE.Mesh(geo);
    mesh.frustumCulled = false;
    list.add({ mesh, ...freeLetterMaterials(VERT, {}, big, { shadow: true }), cascades: 1, lamps: false, order: 2 });
  }

  private put(p: THREE.Vector3, up: number, root: { x: number; y: number; z: number }, chance: number, color: number, shade: number, size: number, letter: string, turn: number, loose: number, flat = 0): void {
    this.at.push(p.x, p.y, p.z, up);
    this.root.push(root.x, root.y, root.z, chance);
    this.ink.setHex(color, THREE.SRGBColorSpace);
    this.tint.push(this.ink.r * shade, this.ink.g * shade, this.ink.b * shade, size);
    this.how.push(code(letter), turn, loose, flat);
  }

  private fits(p: FloraPatch, land: Land, x: number, z: number, rng: Rng): boolean {
    const y = land.height(x, z);
    const depth = land.water(x, z) - y;
    const s = land.splat(x, z);
    if (p.on === 'shore') {
      if (depth > 0.3) return false;
      // Wet ground or water within a step.
      const close = [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].some(([a, b]) => land.water(x + a!, z + b!) > land.height(x + a!, z + b!) + 0.05);
      return close && !land.taken(x, z);
    }
    if (depth > -0.05 || land.taken(x, z)) return false;
    if (p.on === 'open') return s.path + s.sand > 0.5 && rng.next() < 0.8;
    if (p.on === 'edge') return s.path > 0.12 && s.path < 0.72;
    return s.grass > 0.35 && s.path < 0.3 && rng.next() < s.grass;
  }

  private sow(p: FloraPatch, land: Land, rng: Rng, mass: MeshBuilder): void {
    const kind = FLORA[p.kind];
    const [cx, cz, reach] = p.at ?? [land.bounds.x, land.bounds.z, land.bounds.r + 6];
    let placed = 0;
    let home: [number, number] | null = null;
    for (let tries = 0; tries < p.count * 40 && placed < p.count; tries++) {
      let x: number;
      let z: number;
      let colors: readonly number[] = p.colors ?? kind.green;
      if (p.on === 'trees') {
        if (!land.trees.length) return;
        const t = rng.pick(land.trees as { x: number; z: number; colors: readonly number[] }[]);
        const a = rng.range(0, TAU);
        const d = 0.4 + 4.4 * Math.sqrt(rng.next());
        [x, z] = [t.x + Math.cos(a) * d, t.z + Math.sin(a) * d];
        if (kind.flat && !p.colors) colors = t.colors;
        if (land.water(x, z) > land.height(x, z) - 0.03 || land.taken(x, z)) continue;
      } else {
        if (p.group && home && rng.next() > 1 / p.group) [x, z] = [home[0] + rng.range(-1.3, 1.3), home[1] + rng.range(-1.3, 1.3)];
        else {
          const a = rng.range(0, TAU);
          const d = reach * Math.sqrt(rng.next());
          [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
          home = null;
        }
        if (!this.fits(p, land, x, z, rng)) continue;
        home ??= [x, z];
      }
      placed++;
      const y = land.height(x, z);
      const root = { x, y, z };
      const chance = rng.next();
      const shade = rng.range(0.8, 1.2);
      if (kind.flat) {
        this.put(new THREE.Vector3(x, y + 0.02, z), 0, root, chance, rng.pick(colors as number[]), shade, kind.size * rng.range(0.7, 1.25), rng.pick([...kind.stalk]), rng.range(0, TAU), 0, 1);
        continue;
      }
      const h = rng.range(...kind.height);
      if (kind.mass) {
        const { r, leaves, letters } = kind.mass;
        const color = rng.pick(colors as number[]);
        const wide = r * rng.range(0.75, 1.25);
        const dark = this.ink.setHex(color, THREE.SRGBColorSpace).multiplyScalar(0.55).getHex(THREE.SRGBColorSpace);
        const c = new THREE.Vector3(x, y + h * 0.42, z);
        const a = rng.range(0, 9);
        mass.blob(c, new THREE.Vector3(wide * 0.86, h * 0.55, wide * 0.8), { color: dark, mat: Mat.leaves, through: 0.4 }, 6, (n) => 1 + 0.18 * Math.sin(n.x * 5 + a) * Math.cos(n.z * 5 - a), false, 0.12);
        for (let i = 0; i < leaves; i++) {
          const up = rng.range(-0.25, 1);
          const q = Math.sqrt(1 - up * up);
          const w = rng.range(0, TAU);
          const out = rng.range(0.86, 1.18);
          const at = new THREE.Vector3(c.x + Math.cos(w) * q * wide * out, Math.max(y + 0.03, c.y + up * h * 0.62 * out), c.z + Math.sin(w) * q * wide * out);
          this.put(at, at.y - y, root, rng.next(), rng.next() < 0.8 ? color : rng.pick(colors as number[]), rng.range(0.7, 1.3), kind.size * rng.range(0.7, 1.2), rng.pick([...letters]), rng.range(-1.4, 1.4), 0.32);
        }
        continue;
      }
      const color = rng.pick(colors as number[]);
      const start = rng.range(0, TAU);
      for (let s = 0; s < kind.stalks; s++) {
        const w = start + (s / kind.stalks) * TAU + rng.range(-0.3, 0.3);
        const lean = kind.spread * rng.range(0.6, 1.1);
        const long = h * rng.range(0.8, 1.1);
        const along = (t: number): THREE.Vector3 => new THREE.Vector3(x + Math.cos(w) * lean * long * t ** 1.4, y + long * t * (1 - lean * 0.42 * t), z + Math.sin(w) * lean * long * t ** 1.4);
        for (let i = 0; i < kind.steps; i++) {
          const t = (i + 0.5) / kind.steps;
          this.put(along(t), long * t, root, chance, color, shade * (0.7 + 0.5 * t), Math.max(kind.size, (long / kind.steps) * 0.78) * (1 - 0.3 * t), rng.pick([...kind.stalk]), rng.range(-0.2, 0.2), 1);
        }
        const { head } = kind;
        if (!head) continue;
        const top = along(1);
        const ink = rng.pick(head.colors);
        for (let i = 0; i < head.many; i++) {
          const a = (i / head.many) * TAU + start;
          const off = head.many > 1 ? head.size * 0.62 : 0;
          const at = top.clone().add(new THREE.Vector3(Math.cos(a) * off, Math.sin(a * 2) * off * 0.35, Math.sin(a) * off));
          this.put(at, long, root, chance, ink, rng.range(0.85, 1.2), head.size * rng.range(0.85, 1.15), rng.pick([...head.letters]), head.many > 2 ? Math.cos(a) * -0.9 : rng.range(-0.25, 0.25), 1);
        }
      }
    }
  }
}
