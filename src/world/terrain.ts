import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { Mat } from '../materials/table';
import type { DrawList } from '../render/drawlist';
import { G, GLSL_GLOBALS, GLSL_GRAIN } from '../render/globals';
import { GLSL_HEAD } from '../render/gl';
import { SHADOW_FRAG } from '../materials/surface';

export interface Splat {
  /** Grass cover 0 to 1. */
  grass: number;
  /** Bare trodden earth. */
  path: number;
  /** Sand or gravel. */
  sand: number;
  /** Tall plume grass cover. */
  tall: number;
}

export interface GroundColors {
  earth: number;
  grass: number;
  path: number;
  sand: number;
  rock: number;
}

export interface TerrainDef {
  height(x: number, z: number): number;
  splat(x: number, z: number): Splat;
  colors: GroundColors;
  /** Height below which the ground is wet, for beaches and river beds. */
  wetLine?: number;
  snow?: number;
}

const NEAR_SIZE = 256;
const NEAR_RES = 512;
const FAR_SIZE = 4096;
const FAR_RES = 512;
const LEVELS = 7;
const PATCH = 48;
const BASE_CELL = 0.4;

/** Heights on the GPU, read with exact bilinear filtering so they match the CPU. */
export const GLSL_TERRAIN = /* glsl */ `
uniform sampler2D uHeightNear, uHeightFar, uSplat;
float heightTex(sampler2D t, vec2 uv, float res) {
  vec2 p = clamp(uv * res - 0.5, vec2(0.0), vec2(res - 1.001));
  ivec2 i = ivec2(p);
  vec2 f = p - vec2(i);
  float a = texelFetch(t, i, 0).r, b = texelFetch(t, i + ivec2(1, 0), 0).r;
  float c = texelFetch(t, i + ivec2(0, 1), 0).r, d = texelFetch(t, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float groundHeight(vec2 xz) {
  float e = max(abs(xz.x), abs(xz.y));
  float far = e > ${(NEAR_SIZE / 2 - 14).toFixed(1)} ? heightTex(uHeightFar, xz / ${FAR_SIZE.toFixed(1)} + 0.5, ${FAR_RES}.0) : 0.0;
  float near = e < ${(NEAR_SIZE / 2).toFixed(1)} ? heightTex(uHeightNear, xz / ${NEAR_SIZE.toFixed(1)} + 0.5, ${NEAR_RES}.0) : 0.0;
  return mix(near, far, smoothstep(${(NEAR_SIZE / 2 - 14).toFixed(1)}, ${(NEAR_SIZE / 2 - 2).toFixed(1)}, e));
}
vec4 splatAt(vec2 xz) { return textureLod(uSplat, xz / ${NEAR_SIZE.toFixed(1)} + 0.5, 0.0); }
`;

const VERT = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}${GLSL_TERRAIN}
in vec3 position;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec4 uPatch;
out vec3 vWorld;
out vec3 vNormal;
void main() {
  float s = uPatch.z;
  vec2 g = position.xz;
  /* Slide odd vertices onto the coarser grid near the rim, so levels join without cracks. */
  float rim = max(abs(g.x), abs(g.y)) / ${PATCH / 2}.0;
  float k = clamp((rim - 0.7) / 0.25, 0.0, 1.0);
  vec2 cell = g + uPatch.xy / s;
  g -= mod(cell, 2.0) * k;
  vec2 xz = uPatch.xy + g * s;
  float e = max(s, 0.4);
  float h = groundHeight(xz);
  vNormal = normalize(vec3(
    groundHeight(xz - vec2(e, 0)) - groundHeight(xz + vec2(e, 0)), 2.0 * e,
    groundHeight(xz - vec2(0, e)) - groundHeight(xz + vec2(0, e))));
  vWorld = vec3(xz.x, h, xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;


const FRAG = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}${GLSL_TERRAIN}${GLSL_GRAIN}
in vec3 vWorld;
in vec3 vNormal;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
uniform vec4 uHole;
uniform vec3 uEarth, uGrass, uPath, uSand, uRock;
uniform float uWetLine, uSnow;
void main() {
  if (abs(vWorld.x - uHole.x) < uHole.z && abs(vWorld.z - uHole.y) < uHole.z) discard;
  vec2 xz = vWorld.xz;
  vec3 n = normalize(vNormal);
  vec4 s = splatAt(xz);
  float inside = step(max(abs(xz.x), abs(xz.y)), ${(NEAR_SIZE / 2 - 1).toFixed(1)});
  float broad = texture(uNoise, xz / 47.0).g, wide = texture(uNoise, xz / 230.0).r;
  float g = marks(xz);
  float grassy = mix(0.85, max(s.r, s.a), inside);
  vec3 c = mix(uEarth, uGrass, grassy);
  c = mix(c, uPath, s.g * inside);
  c = mix(c, uSand, s.b * inside);
  int mat = grassy > 0.45 && s.g * inside < 0.5 && s.b * inside < 0.5 ? ${Mat.grass} : ${Mat.ground};
  c *= 0.72 + 0.55 * broad;
  c *= 0.8 + 0.4 * wide;
  float cavity = 1.0, gloss = 0.0;
  /* Ripples in sand and mud. */
  float ripple = sin((xz.x * 0.6 + xz.y * 1.4 + broad * 3.0) * 7.0);
  float px = length(fwidth(xz));
  float close = clamp(1.4 - px * 14.0, 0.0, 1.0);
  cavity *= 1.0 - 0.3 * close * s.b * inside * smoothstep(0.2, 1.0, ripple);
  float steep = smoothstep(0.80, 0.62, n.y + (broad - 0.5) * 0.25);
  if (steep > 0.5) mat = ${Mat.rock};
  /* Steep rock lies in tilted layers, with cracks between the blocks and dark streaks where water runs. */
  vec2 side = abs(n.x) > abs(n.z) ? vWorld.zy : vWorld.xy;
  float bend = texture(uNoise, side / 19.0).g, lump = texture(uNoise, side / 7.0 + 0.3).r;
  float bed = vWorld.y * 0.62 + side.x * 0.09 + bend * 2.6;
  float layer = fract(sin(floor(bed) * 12.9898) * 43758.5453), seam = fract(bed);
  float block = fract(side.x * (0.17 + 0.16 * layer) + floor(bed) * 0.37 + lump * 0.5);
  float open = max(smoothstep(0.13, 0.0, seam), smoothstep(0.06, 0.0, block));
  float run = smoothstep(0.56, 0.72, texture(uNoise, vec2(side.x / 11.0, side.y / 90.0)).g);
  float lit = (0.45 + 0.95 * layer) * (0.55 + 0.9 * smoothstep(0.3, 0.7, lump)) * (0.8 + 0.4 * smoothstep(0.1, 0.95, seam)) * (1.0 - 0.4 * run);
  c = mix(c, uRock * lit * 1.25, steep);
  cavity *= 1.0 - 0.6 * open * steep * clamp(1.6 - length(fwidth(side)) * 2.0, 0.0, 1.0);
  gloss = max(gloss, run * steep * 0.45);
  float wet = smoothstep(uWetLine + 0.35, uWetLine, vWorld.y + (broad - 0.5) * 0.3);
  c *= 1.0 - 0.45 * wet;
  gloss = max(gloss, wet * 0.6);
  float snow = uSnow * smoothstep(0.62, 0.8, n.y) * smoothstep(0.25, 0.45, broad + uSnow * 0.35);
  if (snow > 0.5) mat = ${Mat.snow};
  c = mix(c, vec3(0.78, 0.82, 0.9), snow);
  c *= g;
  o0 = vec4(sqrt(clamp(c, 0.0, 1.0)), 0.0);
  o1 = vec4(octEncode(n), float(mat), 0.0);
  o2 = vec4(gloss, mat == ${Mat.grass} ? 0.25 : 0.0, cavity, 1.0);
}`;

export class Terrain {
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly heights: Float32Array;
  private readonly far: Float32Array;
  private readonly splats: Uint8Array<ArrayBuffer>;
  private readonly patches: { mesh: THREE.Mesh; cell: number; patch: THREE.Vector4; hole: THREE.Vector4 }[] = [];

  constructor(readonly def: TerrainDef, list: DrawList) {
    const bake = (size: number, res: number): Float32Array<ArrayBuffer> => {
      const out = new Float32Array(res * res);
      for (let j = 0; j < res; j++) {
        for (let i = 0; i < res; i++) {
          out[j * res + i] = def.height(((i + 0.5) / res - 0.5) * size, ((j + 0.5) / res - 0.5) * size);
        }
      }
      return out;
    };
    const heights = bake(NEAR_SIZE, NEAR_RES);
    const far = bake(FAR_SIZE, FAR_RES);
    this.heights = heights;
    this.far = far;
    const tex = (d: Float32Array<ArrayBuffer>, n: number): THREE.DataTexture => {
      const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType);
      t.needsUpdate = true;
      return t;
    };
    const S = 256;
    this.splats = new Uint8Array(S * S * 4);
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const s = def.splat(((i + 0.5) / S - 0.5) * NEAR_SIZE, ((j + 0.5) / S - 0.5) * NEAR_SIZE);
        this.splats.set([s.grass, s.path, s.sand, s.tall].map((v) => Math.round(clamp(v, 0, 1) * 255)), (j * S + i) * 4);
      }
    }
    const splat = new THREE.DataTexture(this.splats, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    splat.minFilter = splat.magFilter = THREE.LinearFilter;
    splat.needsUpdate = true;
    this.uniforms = { uHeightNear: { value: tex(heights, NEAR_RES) }, uHeightFar: { value: tex(far, FAR_RES) }, uSplat: { value: splat } };

    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= PATCH; j++) for (let i = 0; i <= PATCH; i++) pos.push(i - PATCH / 2, 0, j - PATCH / 2);
    for (let j = 0; j < PATCH; j++) {
      for (let i = 0; i < PATCH; i++) {
        const a = j * (PATCH + 1) + i;
        idx.push(a, a + PATCH + 1, a + 1, a + 1, a + PATCH + 1, a + PATCH + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const c = def.colors;
    const col = (hex: number): THREE.IUniform => ({ value: new THREE.Color().setHex(hex, THREE.SRGBColorSpace) });
    const shared = {
      ...G, ...this.uniforms, uEarth: col(c.earth), uGrass: col(c.grass), uPath: col(c.path), uSand: col(c.sand), uRock: col(c.rock),
      uWetLine: { value: def.wetLine ?? -1e4 }, uSnow: { value: def.snow ?? 0 },
    };
    for (let l = 0; l < LEVELS; l++) {
      const cell = BASE_CELL * 2 ** l;
      const patch = new THREE.Vector4(0, 0, cell, 0);
      const hole = new THREE.Vector4(0, 0, -1, 0);
      const make = (fragmentShader: string): THREE.RawShaderMaterial =>
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader,
          uniforms: { ...shared, uPatch: { value: patch }, uHole: { value: hole } },
        });
      const mesh = new THREE.Mesh(geo);
      mesh.frustumCulled = false;
      list.add({ mesh, geometry: make(FRAG), shadow: make(SHADOW_FRAG), cascades: l < 2 ? 7 : l < 5 ? 6 : 4, lamps: l < 5 });
      this.patches.push({ mesh, cell, patch, hole });
    }
  }

  /** Keeps the fine patches centred on the camera. */
  follow(x: number, z: number): void {
    this.patches.forEach((p, i) => {
      const snap = p.cell * 2;
      p.patch.x = Math.round(x / snap) * snap;
      p.patch.y = Math.round(z / snap) * snap;
      const inner = this.patches[i - 1];
      if (inner) p.hole.set(inner.patch.x, inner.patch.y, (inner.cell * PATCH) / 2, 0);
    });
  }

  /** Ground height, identical to what the shaders draw. */
  height(x: number, z: number): number {
    const read = (d: Float32Array, size: number, res: number): number => {
      const px = clamp((x / size + 0.5) * res - 0.5, 0, res - 1.001);
      const pz = clamp((z / size + 0.5) * res - 0.5, 0, res - 1.001);
      const i = Math.floor(px);
      const j = Math.floor(pz);
      const at = (a: number, b: number): number => d[b * res + a]!;
      return lerp(lerp(at(i, j), at(i + 1, j), px - i), lerp(at(i, j + 1), at(i + 1, j + 1), px - i), pz - j);
    };
    const e = Math.max(Math.abs(x), Math.abs(z));
    const edge = NEAR_SIZE / 2;
    if (e <= edge - 14) return read(this.heights, NEAR_SIZE, NEAR_RES);
    if (e >= edge) return read(this.far, FAR_SIZE, FAR_RES);
    return lerp(read(this.heights, NEAR_SIZE, NEAR_RES), read(this.far, FAR_SIZE, FAR_RES), smooth(edge - 14, edge - 2, e));
  }

  normal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const e = 0.4;
    return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize();
  }
}
