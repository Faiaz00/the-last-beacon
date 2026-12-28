import * as THREE from 'three';
import { GLSL_GLOBALS, G } from '../render/globals';
import { GLSL_HEAD, type Uniforms } from '../render/gl';

/** Shared by everything drawn as free letters in 3D space. */
const FREE_FRAG = /* glsl */ `${GLSL_HEAD}
in vec2 vCell;
flat in float vCode;
in vec4 vInk;
out vec4 o;
uniform sampler2DArray uBig;
void main() {
  float a = texture(uBig, vec3(vCell.x, 1.0 - vCell.y, floor(vCode + 0.5))).r;
  a = smoothstep(0.2, 0.62, a) * vInk.a;
  if (a < 0.3) discard;
  o = vec4(vInk.rgb, a);
}`;

const SHADOW_LETTER_FRAG = /* glsl */ `${GLSL_HEAD}
in vec2 vCell;
flat in float vCode;
in vec4 vInk;
out vec4 o;
uniform sampler2DArray uBig;
void main() {
  if (vInk.a < 0.3 || texture(uBig, vec3(vCell.x, 1.0 - vCell.y, floor(vCode + 0.5))).r < 0.35) discard;
  o = vec4(1.0);
}`;

/**
 * vertex must define `void letter()` which sets gl_Position, vCell, vCode and vInk.
 * With SHADOW defined it is drawn from the light.
 */
export function freeLetterMaterials(
  vertex: string,
  uniforms: Uniforms,
  big: THREE.Texture,
  o: { shadow?: boolean; depthWrite?: boolean } = {},
): { letters: THREE.RawShaderMaterial; shadow?: THREE.RawShaderMaterial } {
  const make = (fragmentShader: string, defines: Record<string, number>, blend: boolean): THREE.RawShaderMaterial =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: `${GLSL_HEAD}${GLSL_GLOBALS}
uniform mat4 viewMatrix, projectionMatrix;
out vec2 vCell;
flat out float vCode;
out vec4 vInk;
void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCell = vec2(0.0); vCode = 0.0; vInk = vec4(0.0); }
${vertex}
void main() { letter(); }`,
      fragmentShader,
      defines,
      uniforms: { ...G, ...uniforms, uBig: { value: big } },
      side: THREE.DoubleSide,
      transparent: blend,
      blending: blend ? THREE.NormalBlending : THREE.NoBlending,
      depthWrite: o.depthWrite ?? true,
    });
  return {
    letters: make(FREE_FRAG, {}, true),
    ...(o.shadow ? { shadow: make(SHADOW_LETTER_FRAG, { SHADOW: 1 }, false) } : {}),
  };
}

/** A strip of `segments` quads standing along v. Attribute position.x is -0.5 to 0.5, position.y is 0 to segments. */
export function stripGeometry(segments: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const pos: number[] = [];
  const idx: number[] = [];
  for (let s = 0; s < segments; s++) {
    const a = pos.length / 3;
    // z tells which segment a vertex belongs to, since neighbours share edges but not letters.
    pos.push(-0.5, s, s, 0.5, s, s, 0.5, s + 1, s, -0.5, s + 1, s);
    idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export const code = (ch: string): number => ch.charCodeAt(0) - 32;

/** Uniform array of character codes. */
export const codes = (text: string): number[] => [...text].map(code);
