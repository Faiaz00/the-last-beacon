import * as THREE from 'three';
import { GLSL_GLOBALS, GLSL_GRAIN, G } from '../render/globals';
import { GLSL_HEAD } from '../render/gl';
import { Mat } from './table';

export const MAX_BONES = 32;
/** Size in metres of one letter at level zero. */
export const LETTER_W = 0.02;
export const LETTER_H = 0.03;
/** Height of one letter on a 1080 line screen. */
const LETTER_PX = '12.5';

const VERT = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}
in vec3 position;
in vec3 normal;
in vec2 uv;
in vec4 aColor;
in vec4 aSurf;
#ifdef SKINNED
in vec4 aBones;
in vec4 aWeights;
uniform mat4 uBones[${MAX_BONES}];
#endif
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec4 vColor;
flat out vec4 vSurf;
void main() {
#ifdef SKINNED
  mat4 m = uBones[int(aBones.x)] * aWeights.x + uBones[int(aBones.y)] * aWeights.y
         + uBones[int(aBones.z)] * aWeights.z + uBones[int(aBones.w)] * aWeights.w;
#else
  mat4 m = modelMatrix;
#endif
  vec4 wp = m * vec4(position, 1.0);
  vec3 n = normalize(mat3(m) * normal);
#ifdef SKINNED
  /* Loose cloth: aColor.a says how freely this point moves. */
  float loose = aColor.a;
  if (loose > 0.0) {
    float g = gustAt(wp.xz);
    float wave = sin(uTime * (4.5 + 3.0 * g) - wp.y * 9.0 + dot(wp.xz, uWind.xy) * 7.0);
    wp.xz += uWind.xy * loose * (0.05 * g + (0.02 + 0.045 * g) * wave);
    wp.xyz += n * loose * 0.018 * sin(uTime * 3.1 + wp.y * 14.0 + position.x * 20.0);
  }
#endif
#ifdef SWAY
  /* Trees: aColor.a holds how far up and out this vertex is. */
  float phase = dot(m[3].xz, vec2(0.37, 0.73));
  float gust = gustAt(m[3].xz);
  float up = aColor.a;
  wp.xz += uWind.xy * up * up * (0.22 * gust + 0.10 * sin(uTime * 0.9 + phase)) * 1.6;
  wp.xz += vec2(-uWind.y, uWind.x) * up * up * 0.09 * sin(uTime * 1.35 + phase * 1.7);
#endif
  vWorld = wp.xyz;
  vNormal = n;
  vUv = uv;
  vColor = aColor;
  vSurf = aSurf;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/** Patterns are functions of position on the object, so they never slide when the camera moves. */
const PATTERNS = /* glsl */ `
float fadeFor(vec2 uv, float size) {
  /* Fades a pattern to nothing before its details fall below two cells. */
  float px = max(length(dFdx(uv)), length(dFdy(uv)));
  return clamp(size / max(px * 5.0, 1e-6) - 0.6, 0.0, 1.0);
}
float noiseAt(vec2 p) { return texture(uNoise, p).g; }

void pattern(int mat, vec2 uv, vec3 wp, vec3 n, float variant, inout vec3 c, inout float gloss, inout float cavity) {
  if (mat == ${Mat.armour}) {
    float row = uv.y / 0.052;
    float f = fract(row);
    float k = fadeFor(uv, 0.052);
    c *= mix(1.0, 0.55 + 0.75 * smoothstep(0.0, 0.75, f), k);
    cavity *= mix(1.0, smoothstep(0.0, 0.16, f), k * 0.8);
    float lace = step(0.62, fract(uv.x / 0.03 + 0.5 * mod(floor(row), 2.0)));
    float k2 = fadeFor(uv, 0.03);
    vec3 cord = variant > 0.5 ? vec3(0.42, 0.045, 0.03) : c * 2.2;
    c = mix(c, cord, lace * k2 * step(0.3, f) * 0.8);
    gloss *= mix(1.0, 1.0 - 0.7 * lace, k2);
  } else if (mat == ${Mat.cloth}) {
    float fold = noiseAt(vec2(uv.x * 1.9, uv.y * 0.22) + variant * 0.31);
    c *= 0.62 + 0.76 * fold;
    vec2 q = uv / 0.135; q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = abs(fract(q) - 0.5);
    float d = f.x + f.y;
    float crest = step(d, 0.27) - step(d, 0.13);
    if (variant > 0.5 && variant < 1.5) c = mix(c, c * 2.6 + 0.02, crest * fadeFor(uv, 0.05) * 0.75);
    else if (variant > 1.5) {
      /* Woven: 2 stripes along the thread, 3 checks. */
      float up = smoothstep(0.55, 0.62, fract(uv.x / 0.052));
      float over = smoothstep(0.55, 0.62, fract(uv.y / 0.052));
      float woven = variant < 2.5 ? up : 0.5 * (up + over);
      c = mix(c, mix(c * 0.62, c * 2.0 + 0.012, woven), fadeFor(uv, 0.04));
    }
  } else if (mat == ${Mat.steel}) {
    if (variant > 0.5) {
      float line = 0.30 + 0.16 * sin(uv.y * 74.0) + 0.14 * sin(uv.y * 31.0 + 1.0);
      c = mix(c * 0.55, c * 1.35, smoothstep(line - 0.05, line + 0.05, uv.x));
    }
  } else if (mat == ${Mat.straw}) {
    float s = noiseAt(vec2(uv.x * 7.0, uv.y * 0.55));
    float row = fract(uv.y / 0.16 + s * 0.35);
    c *= 0.5 + 0.8 * s + 0.25 * row;
    cavity *= mix(1.0, smoothstep(0.0, 0.2, row), 0.7);
  } else if (mat == ${Mat.hair}) {
    c *= 0.55 + 0.95 * noiseAt(vec2(uv.x * 9.0, uv.y * 0.7));
  } else if (mat == ${Mat.wood}) {
    float plank = floor(uv.x / 0.24);
    float g = noiseAt(vec2(uv.x * 2.6 + plank * 0.37, uv.y * 0.12 + plank * 0.71));
    c *= 0.55 + 0.85 * g + 0.12 * hash11(plank);
    float gap = abs(fract(uv.x / 0.24) - 0.5) * 2.0;
    cavity *= mix(1.0, 1.0 - 0.75 * smoothstep(0.88, 0.97, gap), fadeFor(uv, 0.24));
  } else if (mat == ${Mat.roof}) {
    float row = uv.y / 0.26;
    float f = fract(row);
    c *= (0.55 + 0.6 * f) * (0.7 + 0.6 * noiseAt(vec2(uv.x * 2.5, floor(row) * 0.13)));
    cavity *= mix(1.0, smoothstep(0.0, 0.2, f), fadeFor(uv, 0.26));
  } else if (mat == ${Mat.rock}) {
    vec2 p = abs(n.y) > 0.6 ? wp.xz : (abs(n.x) > abs(n.z) ? wp.zy : wp.xy);
    float a = noiseAt(p * 0.045), b = texture(uNoise, p * 0.021 + 0.4).r;
    float crack = smoothstep(0.045, 0.0, abs(a - 0.5)) * fadeFor(p, 0.4);
    c *= 0.6 + 0.8 * b;
    cavity *= 1.0 - 0.6 * crack;
    float moss = smoothstep(0.45, 0.75, n.y) * smoothstep(0.42, 0.6, b);
    c = mix(c, vec3(0.07, 0.1, 0.03), moss * variant);
  } else if (mat == ${Mat.bark}) {
    float r = noiseAt(vec2(uv.x * 1.6, uv.y * 0.18));
    c *= 0.4 + 1.1 * r;
    cavity *= 0.6 + 0.4 * smoothstep(0.35, 0.55, r);
  } else if (mat == ${Mat.leaves}) {
    c *= 0.55 + 0.9 * noiseAt(wp.xz * 0.09 + wp.y * 0.07);
  }
}`;

/** Finds the letter under this pixel. `px` is how many screen pixels one pixel of this pass covers. */
const LETTER_GRID = /* glsl */ `
float letterUnit(int mat) { return uScreen.y / 1080.0 * (mat == ${Mat.skin} ? 0.62 : 1.0); }
void letterGrid(int mat, float variant, vec2 uv, float px, out vec2 l, out float level) {
  l = uv / vec2(${LETTER_W}, ${LETTER_H});
  if (mat == ${Mat.steel} && variant > 0.5) l = vec2(uv.x + 0.5, uv.y / ${LETTER_H});
  vec2 dx = dFdx(l), dy = dFdy(l);
  float high = px / max(length(vec2(dx.y, dy.y)), 1e-6);
  float wide = px / max(length(vec2(dx.x, dy.x)), 1e-6);
  level = floor(log2(max(high, wide * 1.4) / (${LETTER_PX} * letterUnit(mat))) + 0.5);
  if (mat == ${Mat.steel} && variant > 0.5) level = min(level, 0.0);
}
/* Whole letters leave him: first along his outline, then from everywhere. Blades and most of the face stay. */
bool lost(int mat, float variant, vec2 id, float level, vec3 n) {
  if (uLoss <= 0.3 || (mat == ${Mat.steel} && variant > 0.5)) return false;
  float rim = 1.0 - abs(dot(n, normalize(uCamPos - vWorld)));
  float first = smoothstep(0.3, 0.65, uLoss), last = smoothstep(0.62, 1.0, uLoss);
  float p = first * (0.09 + 0.8 * smoothstep(0.16, 0.6, rim)) + last * 0.62;
  if (mat == ${Mat.skin}) p *= 0.6;
  /* Each letter goes and comes back in its own slow time. */
  float h = fract(hash21(id + level * 17.0 + 3.7) + uTime * 0.021);
  return h < p;
}`;

const GEOMETRY_FRAG = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec4 vColor;
flat in vec4 vSurf;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
uniform float uActor, uEmissive, uLoss;
${PATTERNS}${GLSL_GRAIN}${LETTER_GRID}
void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  int mat = int(vSurf.x + 0.5);
  if (uActor < 0.5) {
    vec3 q = floor(vWorld * 13.0);
    bool opens = true;
#ifdef SWAY
    /* A lantern on a rope hides nobody, and half a lantern looks broken. */
    opens = mat != ${Mat.fire};
#endif
    if (opens && veil(vWorld) > hash21(q.xy + q.z * 7.3) * 0.34 + 0.4) discard;
    /* A post or an eave right at the lens is only a dark smear. The ground stays. */
    if (n.y < 0.9 && distance(vWorld, uCamPos) < 0.6) discard;
  } else {
    if (distance(vWorld, uCamPos) < 0.42) discard;
    vec2 l; float level;
    letterGrid(mat, vSurf.w, vUv, uGeoScale, l, level);
    if (lost(mat, vSurf.w, floor(l * exp2(level)), level, n)) discard;
  }
  vec3 c = vColor.rgb;
  float gloss = vSurf.y, cavity = 1.0;
  pattern(mat, vUv, vWorld, n, vSurf.w, c, gloss, cavity);
  if (uActor < 0.5) c *= marks(abs(n.y) > 0.7 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y));
  /* Gloss above 1 is light from behind, as in a paper window. */
  o0 = vec4(sqrt(clamp(c, 0.0, 1.0)), max(uEmissive, vSurf.y - 1.0) / 8.0);
  o1 = vec4(octEncode(n), float(mat), uActor);
  o2 = vec4(clamp(gloss, 0.0, 1.0), vSurf.z, clamp(cavity, 0.0, 1.0), 1.0);
}`;

export const SHADOW_FRAG = `${GLSL_HEAD} out vec4 o; void main() { o = vec4(1.0); }`;

/**
 * Letters fixed to a surface. Each letter takes its light from the lit picture at the letter's own centre,
 * and splits into four as it gets closer so its size on screen stays readable.
 */
const LETTER_FRAG = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec4 vColor;
flat in vec4 vSurf;
out vec4 o;
uniform sampler2D uLit, uIds, uRamps;
uniform sampler2DArray uBig;
uniform float uActor, uLoss;
${LETTER_GRID}
void main() {
  int mat = int(vSurf.x + 0.5);
  if (distance(vWorld, uCamPos) < 0.42) discard;
  vec2 l; float level;
  letterGrid(mat, vSurf.w, vUv, 1.0, l, level);
  vec2 dx = dFdx(l), dy = dFdy(l);
  float high = 1.0 / max(length(vec2(dx.y, dy.y)), 1e-6);
  float wide = 1.0 / max(length(vec2(dx.x, dy.x)), 1e-6);
  /* Faces use smaller, softer letters so eyes and brows stay readable. */
  bool skin = mat == ${Mat.skin};
  float unit = letterUnit(mat);
  float scale = exp2(level);
  vec2 cell = l * scale;
  vec2 id = floor(cell);
  vec2 f = cell - id;
  if (lost(mat, vSurf.w, id, level, normalize(gl_FrontFacing ? vNormal : -vNormal))) discard;

  /* Step from this pixel to the middle of its letter. */
  vec2 want = (id + 0.5 - cell) / scale;
  float det = dx.x * dy.y - dy.x * dx.y;
  vec2 hop = abs(det) > 1e-9 ? vec2(dy.y * want.x - dy.x * want.y, dx.x * want.y - dx.y * want.x) / det : vec2(0.0);
  float limit = ${LETTER_PX} * unit * 1.1;
  hop *= min(1.0, limit / max(length(hop), 1e-3));
  vec2 here = gl_FragCoord.xy / uScreen;
  vec2 uv = here + hop / uScreen;
  vec3 lit;
  if (abs(texture(uIds, uv).w - uActor) < 0.5) lit = texture(uLit, uv).rgb;
  else if (abs(texture(uIds, here).w - uActor) < 0.5) lit = texture(uLit, here).rgb;
  else lit = vColor.rgb * uAmbient;

  float v = 1.0 - exp(-luma(lit) * 5.5);
  float pick = clamp(pow(v, 0.7) * 8.0 + hash21(id + level * 17.0) * 1.6 - 0.8, 0.0, 7.0);
  float code = texelFetch(uRamps, ivec2(int(pick), mat), 0).r * 255.0;
  vec2 st = vec2(f.x, 1.0 - f.y);
  float cover = textureGrad(uBig, vec3(st, floor(code + 0.5)), dx * scale * vec2(1.0, -1.0), dy * scale * vec2(1.0, -1.0)).r;
  /* When a letter turns edge-on it becomes a plain stroke of colour. */
  float edge = smoothstep(1.5, 4.0, wide / scale / unit) * smoothstep(2.0, 5.0, high / scale / unit);
  cover = mix(0.45, smoothstep(0.25, 0.7, cover), edge);
  vec3 c = lit * (skin ? mix(0.72, 1.75, cover) : mix(0.34, 2.35, cover)) + 0.004 * cover;
  vec4 fog = fogAt(vWorld);
  o = vec4(mix(c, fog.rgb * mix(0.5, 1.2, cover), fog.a), 1.0);
}`;

export interface SurfaceOptions {
  skinned?: boolean;
  sway?: boolean;
  doubleSided?: boolean;
  actor?: number;
  emissive?: number;
  bones?: THREE.Matrix4[];
  /** How much of an actor has come apart, 0 to 1. */
  loss?: THREE.IUniform<number>;
}

export interface LetterSources {
  lit: THREE.Texture;
  ids: THREE.Texture;
  ramps: THREE.Texture;
  big: THREE.Texture;
}

function material(fragmentShader: string, o: SurfaceOptions, extra: Record<string, THREE.IUniform>, side: THREE.Side): THREE.RawShaderMaterial {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader,
    defines: { ...(o.skinned ? { SKINNED: 1 } : {}), ...(o.sway ? { SWAY: 1 } : {}) },
    side,
    uniforms: {
      ...G,
      uActor: { value: o.actor ?? 0 },
      uEmissive: { value: o.emissive ?? 0 },
      uLoss: o.loss ?? { value: 0 },
      ...(o.bones ? { uBones: { value: o.bones } } : {}),
      ...extra,
    },
  });
}

export function surfaceMaterials(o: SurfaceOptions = {}): { geometry: THREE.RawShaderMaterial; shadow: THREE.RawShaderMaterial } {
  const side = o.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  return {
    geometry: material(GEOMETRY_FRAG, o, {}, side),
    shadow: material(SHADOW_FRAG, o, {}, THREE.DoubleSide),
  };
}

export function letterMaterial(o: SurfaceOptions, s: LetterSources): THREE.RawShaderMaterial {
  return material(
    LETTER_FRAG,
    o,
    { uLit: { value: s.lit }, uIds: { value: s.ids }, uRamps: { value: s.ramps }, uBig: { value: s.big } },
    o.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  );
}

