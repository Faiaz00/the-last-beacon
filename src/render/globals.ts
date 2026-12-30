import * as THREE from 'three';

export const MAX_LAMPS = 6;
export const SHADOW_LAMPS = 2;
export const CASCADES = 3;
export const MAX_ACTORS = 22;

const v4s = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());

/** Uniforms shared by reference between every material and pass. */
export const G = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  /** How far the wind field has travelled. */
  uWindOffset: { value: new THREE.Vector2() },
  /** Direction x, z and strength. */
  uWind: { value: new THREE.Vector3(1, 0, 1) },

  uCamPos: { value: new THREE.Vector3() },
  uCamRight: { value: new THREE.Vector3() },
  uCamUp: { value: new THREE.Vector3() },
  uViewProj: { value: new THREE.Matrix4() },
  uInvViewProj: { value: new THREE.Matrix4() },
  uNearFar: { value: new THREE.Vector2(0.1, 3000) },
  uScreen: { value: new THREE.Vector2(1920, 1080) },
  /** Vertical scale of the projection, used to size letters in pixels. */
  uPixelsPerMetre: { value: 1000 },

  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color() },
  uSkyTop: { value: new THREE.Color() },
  uSkyLow: { value: new THREE.Color() },
  uSunGlow: { value: new THREE.Color() },
  /** Disc size, disc brightness, stars, sky falloff. */
  uSkyParams: { value: new THREE.Vector4() },
  uCloudColor: { value: new THREE.Color() },
  uCloudShade: { value: new THREE.Color() },
  /** Offset x, z, cover, ground shadow strength. */
  uCloud: { value: new THREE.Vector4() },
  uAmbient: { value: new THREE.Color() },
  uBounce: { value: new THREE.Color() },
  uFogColor: { value: new THREE.Color() },
  /** Density, mist density, mist base height, mist falloff. */
  uFog: { value: new THREE.Vector4() },

  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMat: { value: Array.from({ length: CASCADES }, () => new THREE.Matrix4()) },
  /** Radius, texel size in metres, depth range, unused. */
  uShadowInfo: { value: v4s(CASCADES) },

  uLampMap: { value: null as THREE.Texture | null },
  uLampPos: { value: v4s(MAX_LAMPS) },
  uLampColor: { value: v4s(MAX_LAMPS) },
  uLampCount: { value: 0 },

  uActors: { value: v4s(MAX_ACTORS) },
  uActorCount: { value: 0 },
  /** What the camera must always see, and how wide a gap to open in front of it. */
  uVeil: { value: new THREE.Vector4() },
  uVeilToo: { value: new THREE.Vector4() },
  /** Screen pixels per geometry pixel. */
  uGeoScale: { value: 1.5 },
};

export const LAMP_NEAR = 0.15;

export const GLSL_GLOBALS = /* glsl */ `
#define PI 3.14159265
uniform float uTime;
uniform sampler2D uNoise;
uniform vec2 uWindOffset;
uniform vec3 uWind;
uniform vec3 uCamPos, uCamRight, uCamUp;
uniform mat4 uViewProj, uInvViewProj;
uniform vec2 uNearFar, uScreen;
uniform vec4 uVeil, uVeilToo;
uniform float uGeoScale;
uniform float uPixelsPerMetre;
uniform vec3 uSunDir, uSunColor, uSkyTop, uSkyLow, uSunGlow, uCloudColor, uCloudShade;
uniform vec4 uSkyParams, uCloud;
uniform vec3 uAmbient, uBounce, uFogColor;
uniform vec4 uFog;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMat[${CASCADES}];
uniform vec4 uShadowInfo[${CASCADES}];
uniform sampler2D uLampMap;
uniform vec4 uLampPos[${MAX_LAMPS}];
uniform vec4 uLampColor[${MAX_LAMPS}];
uniform int uLampCount;
uniform vec4 uActors[${MAX_ACTORS}];
uniform int uActorCount;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gap(vec3 p, vec4 to) {
  vec3 ray = to.xyz - uCamPos;
  float len = length(ray);
  ray /= len;
  float a = dot(p - uCamPos, ray);
  if (a > len - 0.38) return 0.0;
  float r = to.w * (0.4 + 0.6 * clamp(a / len, 0.0, 1.0));
  /* Close to him it narrows to his shoulders, so a wall beside him stays whole. */
  r *= 0.42 + 0.58 * smoothstep(0.38, 1.5, len - a);
  return 1.0 - smoothstep(r * 0.65, r * 1.15, length(p - uCamPos - ray * a));
}
/* 1 where something stands between the camera and the player, or the man he fights. */
float veil(vec3 p) {
  if (uVeil.w <= 0.0) return 0.0;
  float v = gap(p, uVeil);
  return uVeilToo.w > 0.0 ? max(v, gap(p, uVeilToo)) : v;
}
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }

vec2 octEncode(vec3 n) {
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  return n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
}
vec3 octDecode(vec2 e) {
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  return normalize(n);
}

/* The one wind field. world/wind.ts reads the same texture with the same numbers. */
float gustAt(vec2 xz) {
  float a = textureLod(uNoise, (xz - uWindOffset) / 90.0, 0.0).r;
  float b = textureLod(uNoise, (xz - uWindOffset * 1.35) / 34.0, 0.0).g;
  return clamp((a - 0.5) * 2.6 + (b - 0.5) * 0.9 + 0.45, 0.05, 1.5) * uWind.z;
}

float cloudShadow(vec2 xz) {
  float n = textureLod(uNoise, (xz + uCloud.xy) / 420.0, 0.0).a;
  return 1.0 - uCloud.w * smoothstep(0.5, 0.64, n);
}

int cascadeFor(vec3 wp, out vec3 q) {
  for (int i = 0; i < ${CASCADES}; i++) {
    q = (uShadowMat[i] * vec4(wp, 1.0)).xyz;
    vec3 e = abs(q);
    if (max(e.x, e.y) < 0.97 && e.z < 1.0) { q = q * 0.5 + 0.5; return i; }
  }
  return -1;
}

float shadowTap(int c, vec2 uv, float z) {
  uv = clamp(uv, 0.002, 0.998);
  return step(z, textureLod(uShadowMap, vec2((uv.x + float(c)) / ${CASCADES}.0, uv.y), 0.0).r);
}

/* One cheap tap, for letters lit in the vertex shader. */
float sunShadowFast(vec3 wp) {
  vec3 q;
  int c = cascadeFor(wp + uSunDir * 0.08, q);
  return c < 0 ? 1.0 : shadowTap(c, q.xy, q.z - 0.0008);
}

/* One tap of a lamp's shadow cube, for letters lit in the vertex shader. */
float lampShadowFast(int lamp, vec3 wp) {
  if (lamp >= ${SHADOW_LAMPS}) return 1.0;
  vec3 v = wp - uLampPos[lamp].xyz, a = abs(v);
  int axis = a.x > a.y && a.x > a.z ? 0 : (a.y > a.z ? 1 : 2);
  float s = v[axis] > 0.0 ? 1.0 : -1.0;
  vec3 f = vec3(0.0); f[axis] = s;
  vec3 up = axis == 1 ? vec3(0, 0, 1) : vec3(0, 1, 0);
  float z = a[axis], far = uLampPos[lamp].w;
  vec2 uv = clamp(vec2(dot(v, cross(f, up)), dot(v, up)) / z * 0.5 + 0.5, 0.003, 0.997);
  float ref = (far / (far - ${LAMP_NEAR})) * (1.0 - ${LAMP_NEAR} / (z * 0.97 - 0.05));
  float lit = step(ref, textureLod(uLampMap, (uv + vec2(axis * 2 + (s > 0.0 ? 0 : 1), lamp)) / vec2(6.0, float(${SHADOW_LAMPS})), 0.0).r);
  /* A great fire also lights the haze around it, so far slopes are never fully cut off. */
  return mix(lit, 1.0, smoothstep(26.0, 46.0, length(v)));
}

vec3 skyGradient(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, 1.0 - exp(-h * uSkyParams.w));
  float s = max(dot(d, uSunDir), 0.0);
  return c + uSunGlow * (0.18 * pow(s, 4.0) + 0.45 * pow(s, 24.0) + 0.7 * pow(s, 220.0));
}

vec3 skyColor(vec3 d, bool detail) {
  vec3 c = skyGradient(d);
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.14);
    float n = textureLod(uNoise, p * 0.075 + uCloud.xy * 0.0011, 0.0).a;
    float n2 = textureLod(uNoise, p * 0.19 + uCloud.xy * 0.0019 + 0.37, 0.0).a;
    float body = n * 0.68 + n2 * 0.32;
    float dens = smoothstep(uCloud.z, uCloud.z + 0.16, body);
    float toSun = textureLod(uNoise, (p + normalize(uSunDir.xz + 1e-4) * 0.35) * 0.075 + uCloud.xy * 0.0011, 0.0).a;
    float lit = clamp(0.5 + (n - toSun) * 5.0, 0.0, 1.0);
    vec3 cloud = mix(uCloudShade, uCloudColor, lit) + uSunGlow * 0.25 * pow(max(dot(d, uSunDir), 0.0), 6.0);
    float fade = smoothstep(0.0, 0.12, d.y);
    if (detail) {
      float disc = smoothstep(uSkyParams.x, uSkyParams.x + 0.0006, dot(d, uSunDir));
      c += uSunGlow * uSkyParams.y * disc;
      /* Stars are single points that twinkle and never fill more than one character. */
      vec2 sp = vec2(atan(d.z, d.x) * 34.0, d.y * 36.0), cell = floor(sp);
      vec2 at = 0.2 + 0.6 * hash22(cell);
      float star = step(0.80, hash21(cell)) * smoothstep(0.075, 0.03, length(sp - cell - at));
      c += star * uSkyParams.z * smoothstep(0.03, 0.3, d.y) * (0.5 + 1.2 * hash21(cell + 3.0)) * (0.7 + 0.3 * sin(uTime * (1.0 + hash21(cell + 7.0) * 2.0) + cell.x));
    }
    c = mix(c, cloud, dens * fade * 0.92);
    if (detail) {
      /* Long brush strokes that travel with the clouds, so the sky is never an even tone. */
      vec2 flow = normalize(uWind.xy + 1e-4);
      vec2 b = vec2(dot(p, flow), dot(p, vec2(-flow.y, flow.x))) + vec2(uCloud.x * flow.x + uCloud.y * flow.y, 0.0) * 0.011;
      float far = log2(1.0 / (d.y + 0.14));
      float k = exp2(floor(far)), f = fract(far);
      vec2 lo = b / k, hi = b / (k * 2.0);
      float s0 = textureLod(uNoise, lo * vec2(0.16, 0.7), 0.0).g, s1 = textureLod(uNoise, hi * vec2(0.16, 0.7), 0.0).g;
      float stroke = mix(s0, s1, f) * 0.62 + 0.38 * textureLod(uNoise, vec2(atan(d.z, d.x) * 0.55 + uCloud.x * 0.0007, d.y * 2.6), 0.0).g;
      float fine = mix(textureLod(uNoise, lo * vec2(0.8, 2.6), 0.0).b, textureLod(uNoise, hi * vec2(0.8, 2.6), 0.0).b, f);
      c *= (0.5 + 1.0 * smoothstep(0.3, 0.72, stroke)) * (0.4 + 1.2 * smoothstep(0.3, 0.7, fine));
    }
  }
  return c;
}

/* Warm air around a fire, seen along a view ray that ends at reach. */
vec3 lampGlow(vec3 dir, float reach) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - uCamPos;
    float size = uLampPos[i].w * 0.03;
    vec3 near = l - dir * clamp(dot(l, dir), 0.0, reach);
    sum += uLampColor[i].rgb * exp(-length(near) / size);
  }
  return sum * 0.022;
}

/* rgb: haze colour, a: amount. */
vec4 fogAt(vec3 wp) {
  vec3 v = wp - uCamPos;
  float d = length(v);
  v /= max(d, 1e-4);
  float haze = 1.0 - exp(-pow(d * uFog.x, 1.25));
  float mid = min(wp.y, uCamPos.y) * 0.6 + max(wp.y, uCamPos.y) * 0.4;
  float drift = 0.65 + 0.7 * textureLod(uNoise, (wp.xz - uWindOffset * 0.6) / 70.0, 0.0).a;
  float mist = (1.0 - exp(-d * uFog.y * drift)) * exp(-max(mid - uFog.z, 0.0) * uFog.w);
  float s = pow(max(dot(v, uSunDir), 0.0), 5.0);
  return vec4(uFogColor + uSunGlow * 0.3 * s, clamp(max(haze, mist), 0.0, 0.97));
}

vec3 worldFromDepth(vec2 uv, float depth) {
  vec4 p = uInvViewProj * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float linearDepth(float depth) {
  float n = uNearFar.x, f = uNearFar.y;
  return 2.0 * n * f / (f + n - (depth * 2.0 - 1.0) * (f - n));
}
float deviceDepth(float z) {
  float n = uNearFar.x, f = uNearFar.y;
  return ((f + n) / (f - n) - 2.0 * f * n / ((f - n) * z)) * 0.5 + 0.5;
}
`;

/** World-fixed grain whose size follows distance, so its marks always span a few cells. */
export const GLSL_GRAIN = /* glsl */ `
float grain(vec2 p, float size) {
  float px = max(length(dFdx(p)), length(dFdy(p)));
  float l = log2(max(px * 5.0, 1e-4));
  float a = exp2(floor(l)), f = fract(l);
  float n0 = texture(uNoise, p / (a * size)).b, n1 = texture(uNoise, p / (a * size * 2.0)).b;
  return smoothstep(0.3, 0.7, mix(n0, n1, f));
}
/* Broad marks of a few cells times fine ones inside each cell, so flat ground never repeats one character. */
float marks(vec2 p) { return (0.45 + 1.1 * grain(p, 76.0)) * (0.35 + 1.3 * grain(p + 3.7, 34.0)); }`;
