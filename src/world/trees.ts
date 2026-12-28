import * as THREE from 'three';
import { MeshBuilder, type Ring } from '../actors/builder';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { surfaceMaterials } from '../materials/surface';
import { Mat } from '../materials/table';
import type { DrawList } from '../render/drawlist';
import { codes, freeLetterMaterials, stripGeometry } from './letters';
import type { Terrain } from './terrain';

export interface TreeKind {
  height: [number, number];
  /** Trunk radius at the root. */
  girth: number;
  branches: number;
  /** Height at which branches start, 0 to 1. */
  crown: number;
  spread: number;
  bark: number;
  /** Colours picked per tree. */
  leaves: number[];
  letters: string;
  leafSize: number;
  leavesPerTree: number;
  /** Flat layered pads like an old pine, or round clumps. */
  pads?: boolean;
  /** Several thin jointed stems from one root instead of a trunk. */
  canes?: number;
  /** Sheds leaves. */
  sheds: boolean;
}

export interface TreeSpot {
  x: number;
  z: number;
  kind: string;
  scale?: number;
  far?: boolean;
}

interface Shape {
  geometry: THREE.BufferGeometry;
  clumps: { c: THREE.Vector3; r: THREE.Vector3; sway: number }[];
  height: number;
}

const LEAF_VERT = /* glsl */ `
in vec3 position;
in vec4 aLeaf;
in vec4 aRoot;
in vec4 aTint;
in vec4 aNormal;
uniform float uCodes[8];
uniform float uSize;
void letter() {
  float up = aLeaf.w;
  vec3 p = aLeaf.xyz;
  /* The same trunk sway as the bark in materials/surface.ts, then branches, then fast leaves. */
  float phase = dot(aRoot.xz, vec2(0.37, 0.73));
  float gust = gustAt(aRoot.xz);
  p.xz += uWind.xy * up * up * (0.22 * gust + 0.10 * sin(uTime * 0.9 + phase)) * 1.6;
  p.xz += vec2(-uWind.y, uWind.x) * up * up * 0.09 * sin(uTime * 1.35 + phase * 1.7);
  float local = gustAt(p.xz);
  float r = aNormal.w;
  float swing = sin(uTime * 2.1 + phase + r * 3.0 + p.y) * (0.05 + 0.11 * local);
  p.xz += uWind.xy * (swing + 0.10 * local) * up;
  p.y += sin(uTime * 2.7 + r * 9.0 + p.x) * (0.03 + 0.06 * local);
  float spin = sin(uTime * (6.0 + 5.0 * r) + r * 40.0) * (0.25 + 0.7 * local);
  p += vec3(sin(r * 50.0 + uTime * 7.0), cos(r * 70.0 + uTime * 6.0), 0.0) * 0.02 * local;
  vec3 n = normalize(aNormal.xyz);
#ifdef SHADOW
  vec3 rx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 ry = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float dist = 10.0;
#else
  vec3 rx = uCamRight, ry = uCamUp;
  float dist = distance(p, uCamPos);
#endif
  float a = r * 6.283 + spin;
  vec2 q = position.xy - vec2(0.0, 0.5);
  q = vec2(q.x * cos(a) - q.y * 1.4 * sin(a), q.x * sin(a) + q.y * 1.4 * cos(a));
  float size = uSize * (0.7 + 0.6 * fract(r * 7.7)) * aTint.w * (1.0 + clamp((dist - 25.0) * 0.012, 0.0, 1.2));
#ifndef SHADOW
  if (veil(p) > fract(r * 37.3) * 0.9 + 0.08) { hide(); return; }
  /* Far trees need fewer, larger letters. */
  if (fract(r * 91.7) < smoothstep(30.0, 110.0, dist) * 0.7) { hide(); return; }
#endif
  p += (rx * q.x + ry * q.y) * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = uCodes[int(fract(r * 13.3) * 7.99)];
#ifdef SHADOW
  vInk = vec4(1.0);
#else
  float shade = sunShadowFast(p + n * 0.35) * cloudShadow(p.xz);
  float ndl = dot(n, uSunDir);
  vec3 view = normalize(p - uCamPos);
  float facing = floor(clamp(ndl * 0.8 + 0.25, 0.0, 1.0) * 6.0) / 6.0;
  float through = clamp(0.3 - ndl * 0.5, 0.0, 1.0) * (0.5 + 1.2 * pow(max(dot(view, uSunDir), 0.0), 3.0));
  vec3 light = mix(uBounce, uAmbient, n.y * 0.5 + 0.5) * 0.9 + uSunColor * shade * (facing * 0.9 + through);
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * (0.35 + 0.65 * max(dot(n, normalize(l)), 0.0)) * lampShadowFast(i, p + normalize(l) * 0.6);
  }
  vec4 fog = fogAt(p);
  vec3 c = aTint.rgb * (0.65 + 0.7 * fract(r * 5.1)) * light * 1.7;
  vInk = vec4(mix(c, fog.rgb, fog.a), smoothstep(0.7, 1.8, dist));
#endif
}`;

/** Straight jointed stems that lean apart, with small tufts from half way up. */
function growCanes(kind: TreeKind, rng: Rng, simple: boolean): Shape {
  const b = new MeshBuilder();
  const clumps: Shape['clumps'] = [];
  let height = 0;
  for (let c = 0; c < kind.canes!; c++) {
    const a = (c / kind.canes!) * TAU + rng.range(-0.4, 0.4);
    const out = rng.range(0.12, 0.36);
    const h = rng.range(...kind.height);
    height = Math.max(height, h);
    const lean = rng.range(0.03, 0.09);
    const at = (t: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * (out + h * lean * t ** 2.4), t * h - 0.2, Math.sin(a) * (out + h * lean * t ** 2.4));
    const joints = simple ? 5 : 14;
    const thick = rng.range(0.042, 0.062);
    const shade = new THREE.Color().setHex(kind.bark, THREE.SRGBColorSpace).multiplyScalar(rng.range(0.75, 1.2)).getHex(THREE.SRGBColorSpace);
    const rings: Ring[] = [];
    for (let i = 0; i <= joints; i++) {
      const t = i / joints;
      const r = thick * (1 - 0.72 * t);
      if (!simple && i > 0 && i < joints) rings.push({ c: at(t - 0.006), rx: r, rz: r }, { c: at(t), rx: r * 1.32, rz: r * 1.32, paint: { color: 0xc9c79a, mat: Mat.bark } });
      rings.push({ c: at(t + (i && i < joints ? 0.006 : 0)), rx: r, rz: r });
    }
    b.tube(rings, { color: shade, mat: Mat.bark, gloss: 0.25 }, { sides: simple ? 4 : 7, sway: (t) => t * 1.25 });
    for (let i = 0; i < kind.branches; i++) {
      const t = Math.min(1, kind.crown + (1 - kind.crown) * ((i + rng.next()) / kind.branches));
      const w = rng.range(0, TAU);
      const reach = kind.spread * rng.range(0.35, 1) * (1.15 - 0.5 * t);
      const tip = at(t).add(new THREE.Vector3(Math.cos(w) * reach, reach * rng.range(-0.15, 0.3), Math.sin(w) * reach));
      clumps.push({ c: tip, r: new THREE.Vector3(reach * 0.75, reach * 0.34, reach * 0.75), sway: t });
      if (!simple && i % 2) b.tube([{ c: at(t), rx: 0.012, rz: 0.012 }, { c: tip, rx: 0.004, rz: 0.004 }], { color: shade, mat: Mat.bark }, { sides: 4, sway: () => t * 1.25 });
    }
  }
  return { geometry: b.build(), clumps, height };
}

function growTree(kind: TreeKind, rng: Rng, simple: boolean): Shape {
  if (kind.canes) return growCanes(kind, rng, simple);
  const b = new MeshBuilder();
  const bark = { color: kind.bark, mat: Mat.bark };
  const height = rng.range(...kind.height);
  const clumps: Shape['clumps'] = [];
  const bendA = rng.range(0, TAU);
  const trunkAt = (t: number): THREE.Vector3 =>
    new THREE.Vector3(Math.cos(bendA) * Math.sin(t * 2.6) * height * 0.055, t * height, Math.sin(bendA + t * 2) * Math.sin(t * 2.1) * height * 0.05);
  const steps = simple ? 4 : 9;
  const rings: Ring[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const flare = 1 + 0.9 * Math.exp(-t * 16);
    const r = kind.girth * (1 - t * 0.82) * flare;
    rings.push({ c: trunkAt(t).add(new THREE.Vector3(0, i === 0 ? -0.35 : 0, 0)), rx: r, rz: r });
  }
  b.tube(rings, bark, { sides: simple ? 5 : 10, shape: (turn, t) => 1 + 0.13 * Math.sin(turn * TAU * 3 + t * 5), sway: (t) => t });
  for (let i = 0; i < kind.branches; i++) {
    const t = kind.crown + (1 - kind.crown) * ((i + rng.range(0.1, 0.9)) / kind.branches);
    const from = trunkAt(t);
    const a = i * 2.4 + rng.range(-0.4, 0.4);
    const reach = kind.spread * (1.15 - 0.75 * (t - kind.crown) / (1 - kind.crown + 1e-3)) * rng.range(0.75, 1.15);
    const rise = kind.pads ? rng.range(-0.05, 0.22) : rng.range(0.25, 0.75);
    const dir = new THREE.Vector3(Math.cos(a), rise, Math.sin(a));
    const tip = from.clone().addScaledVector(dir, reach);
    const mid = from.clone().lerp(tip, 0.5).add(new THREE.Vector3(rng.range(-0.2, 0.2), kind.pads ? 0.25 : -0.12, rng.range(-0.2, 0.2)).multiplyScalar(reach * 0.35));
    const r = kind.girth * (1 - t * 0.8) * 0.5;
    if (!simple) {
      b.tube(
        [{ c: from, rx: r, rz: r }, { c: mid, rx: r * 0.7, rz: r * 0.7 }, { c: tip, rx: r * 0.25, rz: r * 0.25 }],
        bark,
        { sides: 5, sway: (s) => Math.min(1, t + s * 0.15) },
      );
    }
    const size = reach * (kind.pads ? 0.62 : 0.5) * rng.range(0.85, 1.2);
    const rr = kind.pads ? new THREE.Vector3(size, size * 0.26, size) : new THREE.Vector3(size, size * 0.72, size);
    clumps.push({ c: tip, r: rr, sway: Math.min(1, t + 0.1) });
    if (!simple) clumps.push({ c: mid.clone().add(new THREE.Vector3(0, size * 0.35, 0)), r: rr.clone().multiplyScalar(0.7), sway: t });
  }
  const top = trunkAt(1);
  clumps.push({ c: top, r: new THREE.Vector3(1, kind.pads ? 0.35 : 0.8, 1).multiplyScalar(kind.spread * 0.45), sway: 1 });
  // Dark inner masses give the crown weight behind the loose leaves.
  const inner = new THREE.Color().setHex(kind.leaves[0]!, THREE.SRGBColorSpace).multiplyScalar(simple ? 0.8 : 0.62).getHex(THREE.SRGBColorSpace);
  for (const c of clumps) {
    b.blob(c.c, c.r.clone().multiplyScalar(simple ? 1 : 0.74), { color: inner, mat: Mat.leaves, through: 0.5 }, simple ? 4 : 5, (n) => 1 + 0.16 * Math.sin(n.x * 5 + c.c.x) * Math.cos(n.z * 6 + c.c.z), false, c.sway);
  }
  return { geometry: b.build(), clumps, height };
}

export class Trees {
  /** World positions leaves can fall from, with their colours. */
  readonly sources: { p: THREE.Vector3; color: THREE.Color; letters: number[] }[] = [];

  constructor(kinds: Record<string, TreeKind>, spots: TreeSpot[], terrain: Terrain, rng: Rng, big: THREE.Texture, list: DrawList) {
    for (const [name, kind] of Object.entries(kinds)) {
      const mine = spots.filter((s) => s.kind === name);
      if (!mine.length) continue;
      const near = Array.from({ length: 3 }, () => growTree(kind, rng, false));
      const far = Array.from({ length: 2 }, () => growTree(kind, rng, true));
      const leaf: number[] = [];
      const root: number[] = [];
      const tint: number[] = [];
      const normal: number[] = [];
      for (const s of mine) {
        const shape = rng.pick(s.far ? far : near);
        const scale = (s.scale ?? 1) * rng.range(0.88, 1.12);
        const mesh = new THREE.Mesh(shape.geometry);
        mesh.position.set(s.x, terrain.height(s.x, s.z), s.z);
        mesh.rotation.y = rng.range(0, TAU);
        mesh.scale.setScalar(scale);
        mesh.updateMatrixWorld();
        const mats = surfaceMaterials({ sway: true });
        list.add({ mesh, ...mats, cascades: s.far ? 4 : 7, lamps: !s.far });
        const color = new THREE.Color().setHex(rng.pick(kind.leaves), THREE.SRGBColorSpace);
        const total = Math.round(kind.leavesPerTree * (s.far ? 0.22 : 1));
        const volume = shape.clumps.reduce((v, c) => v + c.r.x * c.r.x, 0);
        for (const c of shape.clumps) {
          const n = Math.round((total * c.r.x * c.r.x) / volume);
          for (let i = 0; i < n; i++) {
            const z = rng.range(-1, 1);
            const a = rng.range(0, TAU);
            const q = Math.sqrt(1 - z * z);
            const dir = new THREE.Vector3(q * Math.cos(a), z, q * Math.sin(a));
            const p = dir.clone().multiply(c.r).multiplyScalar(rng.range(0.72, 1.14)).add(c.c).applyMatrix4(mesh.matrixWorld);
            dir.applyQuaternion(mesh.quaternion);
            leaf.push(p.x, p.y, p.z, c.sway);
            root.push(s.x, 0, s.z, 0);
            const shade = rng.range(0.8, 1.2);
            tint.push(color.r * shade, color.g * shade, color.b * shade, s.far ? 2.1 : 1);
            normal.push(dir.x, dir.y + 0.15, dir.z, rng.next());
            if (kind.sheds && !s.far && rng.next() < 0.04) this.sources.push({ p, color, letters: codes(kind.letters) });
          }
        }
      }
      const geo = stripGeometry(1);
      geo.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(new Float32Array(leaf), 4));
      geo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(new Float32Array(root), 4));
      geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 4));
      geo.setAttribute('aNormal', new THREE.InstancedBufferAttribute(new Float32Array(normal), 4));
      geo.instanceCount = leaf.length / 4;
      const mesh = new THREE.Mesh(geo);
      mesh.frustumCulled = false;
      list.add({
        mesh,
        ...freeLetterMaterials(LEAF_VERT, { uCodes: { value: codes(kind.letters.padEnd(8, kind.letters).slice(0, 8)) }, uSize: { value: kind.leafSize } }, big, { shadow: true }),
        cascades: 2,
        lamps: false,
        order: 2,
      });
    }
  }
}
