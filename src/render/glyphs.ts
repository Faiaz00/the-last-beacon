import * as THREE from 'three';
import { FAMILIES, LAYER_COUNT, SURFACE_RAMPS } from '../materials/table';
import { ScreenPass } from './gl';

export const GLYPH_COUNT = 95;
const FONT = 'JetBrains Mono';

function drawGlyph(ctx: CanvasRenderingContext2D, code: number, x: number, y: number, w: number, h: number): void {
  // The advance of JetBrains Mono is 0.6 em, so this size makes a character exactly one cell wide.
  const size = w / 0.6;
  ctx.font = `700 ${size}px "${FONT}"`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillText(String.fromCharCode(32 + code), x, y + h * 0.5 + size * 0.29);
  ctx.restore();
}

function canvas2d(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}

function redChannel(ctx: CanvasRenderingContext2D, w: number, h: number): Uint8Array<ArrayBuffer> {
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]!;
  return out;
}

/** Mean ink of each character in a 2 x 3 block of regions, top row first. */
export function measureInk(): Float32Array {
  const w = 40;
  const h = 60;
  const ctx = canvas2d(w, h);
  const ink = new Float32Array(GLYPH_COUNT * 6);
  for (let g = 0; g < GLYPH_COUNT; g++) {
    ctx.clearRect(0, 0, w, h);
    drawGlyph(ctx, g, 0, 0, w, h);
    const px = redChannel(ctx, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        ink[g * 6 + (y < 20 ? 0 : y < 40 ? 2 : 4) + (x < 20 ? 0 : 1)]! += px[y * w + x]! / 255 / 400;
      }
    }
  }
  return ink;
}

export async function loadFont(): Promise<void> {
  await document.fonts.load(`700 20px "${FONT}"`);
}

export class Glyphs {
  /** 512 x 512 per material: six samples at eight levels to a character index. */
  readonly lookup: THREE.WebGLArrayRenderTarget;
  /** Large mip-mapped characters for letters placed in the 3D world. */
  readonly big: THREE.DataArrayTexture;
  /** Eight-step character ramps for surface letters, one row per material. */
  readonly ramps: THREE.DataTexture;
  /** Small atlas matching the grid cell size exactly. */
  atlas: THREE.DataTexture;
  readonly atlasCell = new THREE.Vector2();

  constructor(renderer: THREE.WebGLRenderer) {
    this.lookup = this.buildLookup(renderer);
    this.big = this.buildBig(renderer);
    this.ramps = this.buildRamps();
    this.atlas = this.buildAtlas(6, 9);
  }

  /** Rebuild when the window or the pixel ratio changes, so characters stay sharp. */
  resize(cellW: number, cellH: number): void {
    const w = Math.max(4, Math.round(cellW));
    const h = Math.max(6, Math.round(cellH));
    if (this.atlasCell.x === w && this.atlasCell.y === h) return;
    this.atlas.dispose();
    this.atlas = this.buildAtlas(w, h);
  }

  private buildAtlas(w: number, h: number): THREE.DataTexture {
    const ctx = canvas2d(w * 16, h * 6);
    for (let g = 0; g < GLYPH_COUNT; g++) drawGlyph(ctx, g, (g % 16) * w, Math.floor(g / 16) * h, w, h);
    const t = new THREE.DataTexture(redChannel(ctx, w * 16, h * 6), w * 16, h * 6, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.atlasCell.set(w, h);
    return t;
  }

  private buildBig(renderer: THREE.WebGLRenderer): THREE.DataArrayTexture {
    const w = 32;
    const h = 48;
    const ctx = canvas2d(w, h);
    const data = new Uint8Array(w * h * GLYPH_COUNT);
    for (let g = 0; g < GLYPH_COUNT; g++) {
      ctx.clearRect(0, 0, w, h);
      drawGlyph(ctx, g, 0, 0, w, h);
      data.set(redChannel(ctx, w, h), g * w * h);
    }
    const t = new THREE.DataArrayTexture(data, w, h, GLYPH_COUNT);
    t.format = THREE.RedFormat;
    t.type = THREE.UnsignedByteType;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.unpackAlignment = 1;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  }

  private buildRamps(): THREE.DataTexture {
    const data = new Uint8Array(8 * LAYER_COUNT);
    SURFACE_RAMPS.forEach((ramp, row) => {
      for (let i = 0; i < 8; i++) data[row * 8 + i] = ramp.charCodeAt(i) - 32;
    });
    const t = new THREE.DataTexture(data, 8, LAYER_COUNT, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  }

  private buildLookup(renderer: THREE.WebGLRenderer): THREE.WebGLArrayRenderTarget {
    const ink = measureInk();
    // Two texels per character: regions 0 to 3, then 4 and 5.
    const inkData = new Float32Array(GLYPH_COUNT * 2 * 4);
    for (let g = 0; g < GLYPH_COUNT; g++) {
      inkData.set(ink.subarray(g * 6, g * 6 + 4), g * 8);
      inkData.set(ink.subarray(g * 6 + 4, g * 6 + 6), g * 8 + 4);
    }
    const inkTex = new THREE.DataTexture(inkData, GLYPH_COUNT * 2, 1, THREE.RGBAFormat, THREE.FloatType);
    inkTex.needsUpdate = true;

    const target = new THREE.WebGLArrayRenderTarget(512, 512, LAYER_COUNT, { depthBuffer: false });
    target.texture.minFilter = target.texture.magFilter = THREE.NearestFilter;
    target.texture.generateMipmaps = false;
    const family = new Int32Array(GLYPH_COUNT);
    const pass = new ScreenPass(
      /* glsl */ `
      uniform sampler2D uInk;
      uniform int uFamily[${GLYPH_COUNT}];
      uniform int uSize;
      uniform float uNorm;
      out vec4 o;
      void main() {
        int i = int(gl_FragCoord.y) * 512 + int(gl_FragCoord.x);
        vec4 a = vec4(float(i & 7), float((i >> 3) & 7), float((i >> 6) & 7), float((i >> 9) & 7)) / 7.0;
        vec2 b = vec2(float((i >> 12) & 7), float((i >> 15) & 7)) / 7.0;
        float best = 1e9;
        int pick = 0;
        for (int k = 0; k < uSize; k++) {
          int g = uFamily[k];
          vec4 da = texelFetch(uInk, ivec2(g * 2, 0), 0) * uNorm - a;
          vec2 db = texelFetch(uInk, ivec2(g * 2 + 1, 0), 0).xy * uNorm - b;
          float d = dot(da, da) + dot(db, db);
          if (d < best) { best = d; pick = g; }
        }
        o = vec4(float(pick) / 255.0, 0.0, 0.0, 1.0);
      }`,
      { uInk: { value: inkTex }, uFamily: { value: family }, uSize: { value: 0 }, uNorm: { value: 1 } },
    );
    FAMILIES.forEach((text, layer) => {
      const codes = [...new Set([0, ...[...text].map((c) => c.charCodeAt(0) - 32)])];
      family.fill(0);
      family.set(codes);
      // Scale so the densest character of the family stands for full brightness.
      const peak = Math.max(...codes.map((g) => Math.max(...ink.subarray(g * 6, g * 6 + 6))));
      pass.uniforms.uSize!.value = codes.length;
      pass.uniforms.uNorm!.value = 1 / peak;
      pass.render(renderer, target as unknown as THREE.WebGLRenderTarget, layer);
    });
    renderer.setRenderTarget(null);
    inkTex.dispose();
    pass.material.dispose();
    return target;
  }
}
