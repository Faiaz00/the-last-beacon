import { Mat } from '../materials/table';
import { GLSL_GLOBALS, LAMP_NEAR, SHADOW_LAMPS } from './globals';

/** Ambient occlusion and short contact shadows, at half the geometry resolution. */
export const OCCLUSION_FRAG = /* glsl */ `${GLSL_GLOBALS}
in vec2 vUv;
out vec4 o;
uniform sampler2D uDepth, uG1;
void main() {
  float d = texture(uDepth, vUv).r;
  if (d >= 1.0) { o = vec4(1.0); return; }
  vec3 p = worldFromDepth(vUv, d);
  vec3 n = octDecode(texture(uG1, vUv).xy);
  float z = linearDepth(d);
  if (z > 90.0) { o = vec4(1.0); return; }
  ivec2 px = ivec2(gl_FragCoord.xy) & 3;
  float turn = float((px.x * 5 + px.y * 11) & 15) / 16.0;
  float radius = clamp(z * 0.055, 0.22, 1.6);
  float occ = 0.0;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + 0.5) / 10.0;
    float a = (k * 3.0 + turn) * 2.0 * PI;
    float y = 1.0 - k * 0.85;
    vec3 s = vec3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y));
    vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0)));
    vec3 b = cross(n, t);
    vec3 q = p + n * 0.02 + (t * s.x + n * s.y + b * s.z) * radius * (0.25 + 0.75 * fract(turn + k * 1.618));
    vec4 c = uViewProj * vec4(q, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    float zs = linearDepth(texture(uDepth, uv).r);
    float diff = c.w - zs;
    occ += step(0.015, diff) * smoothstep(1.0, 0.0, diff / (radius * 2.2));
  }
  float contact = 1.0;
  if (z < 40.0) {
    float len = clamp(z * 0.05, 0.12, 0.7);
    for (int i = 1; i <= 8; i++) {
      vec3 q = p + n * 0.01 + uSunDir * len * (float(i) - 0.5 + turn * 0.5) / 8.0;
      vec4 c = uViewProj * vec4(q, 1.0);
      float zs = linearDepth(texture(uDepth, c.xy / c.w * 0.5 + 0.5).r);
      float diff = c.w - zs;
      if (diff > 0.02 && diff < 0.35) { contact = 0.0; break; }
    }
  }
  o = vec4(1.0 - occ / 10.0, contact, 0.0, 1.0);
}`;

/** Smooths the 4 x 4 sampling pattern without crossing depth jumps. */
export const OCCLUSION_BLUR_FRAG = /* glsl */ `${GLSL_GLOBALS}
in vec2 vUv;
out vec4 o;
uniform sampler2D uSource, uDepth;
void main() {
  vec2 px = 1.0 / vec2(textureSize(uSource, 0));
  float z = linearDepth(texture(uDepth, vUv).r);
  vec2 sum = vec2(0.0);
  float w = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 uv = vUv + (vec2(x, y) + 0.5) * px;
    float k = max(0.0, 1.0 - abs(linearDepth(texture(uDepth, uv).r) - z) / (z * 0.04 + 0.05)) + 1e-3;
    sum += texture(uSource, uv).rg * k;
    w += k;
  }
  o = vec4(sum / w, 0.0, 1.0);
}`;

export const LIGHT_FRAG = /* glsl */ `${GLSL_GLOBALS}
in vec2 vUv;
out vec4 o;
uniform sampler2D uDepth, uG0, uG1, uG2, uOcclusion;
uniform float uWet;

const vec2 DISC[12] = vec2[12](
  vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457), vec2(-0.203, 0.621),
  vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893),
  vec2(0.507, 0.064), vec2(0.896, 0.412), vec2(-0.322, -0.933), vec2(-0.792, -0.598));

/* Crisp next to the caster, softer further away. */
float sunShadow(vec3 wp, vec3 n) {
  vec3 q;
  float slope = 1.0 - max(dot(n, uSunDir), 0.0);
  int c = cascadeFor(wp, q);
  if (c < 0) return 1.0;
  vec4 info = uShadowInfo[c];
  c = cascadeFor(wp + n * info.y * (1.0 + 2.5 * slope), q);
  if (c < 0) return 1.0;
  info = uShadowInfo[c];
  float bias = info.y * 1.2 / info.z;
  float z = q.z - bias;
  float search = 0.35 / info.x;
  float sum = 0.0, count = 0.0;
  for (int i = 0; i < 12; i += 2) {
    vec2 uv = clamp(q.xy + DISC[i] * search * 0.5, 0.002, 0.998);
    float dz = z - textureLod(uShadowMap, vec2((uv.x + float(c)) / 3.0, uv.y), 0.0).r;
    if (dz > 0.0) { sum += dz * info.z; count += 1.0; }
  }
  float gap = count > 0.0 ? sum / count : 0.0;
  float r = clamp(gap * 0.035, info.y * 0.7, 0.45) / info.x * 0.5;
  float lit = 0.0;
  for (int i = 0; i < 12; i++) lit += shadowTap(c, q.xy + DISC[i] * r, z);
  return smoothstep(0.1, 0.9, lit / 12.0);
}

float lampShadow(int lamp, vec3 wp, vec3 n) {
  vec3 v = wp + n * 0.05 - uLampPos[lamp].xyz;
  vec3 a = abs(v);
  int axis = a.x > a.y && a.x > a.z ? 0 : (a.y > a.z ? 1 : 2);
  float s = v[axis] > 0.0 ? 1.0 : -1.0;
  vec3 f = vec3(0.0); f[axis] = s;
  vec3 up = axis == 1 ? vec3(0, 0, 1) : vec3(0, 1, 0);
  vec3 right = cross(f, up);
  float z = a[axis];
  vec2 uv = vec2(dot(v, right), dot(v, up)) / z * 0.5 + 0.5;
  int face = axis * 2 + (s > 0.0 ? 0 : 1);
  float near = ${LAMP_NEAR}, far = uLampPos[lamp].w;
  float ref = (far / (far - near)) * (1.0 - near / (z * 0.985 - 0.02));
  float lit = 0.0;
  for (int i = 0; i < 12; i += 2) {
    vec2 t = clamp(uv + DISC[i] * 0.006, 0.003, 0.997);
    lit += step(ref, textureLod(uLampMap, (t + vec2(face, lamp)) / vec2(6.0, ${SHADOW_LAMPS}.0), 0.0).r);
  }
  return mix(lit / 6.0, 1.0, smoothstep(26.0, 46.0, length(v)));
}

/* Six clear levels, so round forms show planes instead of a blurry gradient. */
float steps6(float x) {
  float k = x * 6.0;
  float f = floor(k);
  return min((f + smoothstep(0.35, 0.65, k - f)) / 6.0, 1.0);
}

void main() {
  float d = texture(uDepth, vUv).r;
  vec3 wp = worldFromDepth(vUv, min(d, 0.999999));
  vec3 view = normalize(wp - uCamPos);
  if (d >= 1.0) { o = vec4(skyColor(view, true), 0.0); return; }

  vec4 g0 = texture(uG0, vUv);
  vec4 g1 = texture(uG1, vUv);
  vec4 g2 = texture(uG2, vUv);
  vec3 albedo = g0.rgb * g0.rgb;
  float emissive = g0.a * 8.0;
  vec3 n = octDecode(g1.xy);
  int mat = int(g1.z + 0.5);
  bool actor = g1.w > 0.5;
  float gloss = g2.r, through = g2.g, cavity = g2.b;
  if (dot(n, view) > 0.15) n = -n;

  vec2 occ = texture(uOcclusion, vUv).rg;
  float ao = mix(1.0, occ.x * occ.x, 0.9) * cavity;

  float wetness = uWet * clamp(n.y, 0.0, 1.0) * (mat == ${Mat.water} ? 0.0 : 1.0);
  albedo *= 1.0 - 0.4 * wetness;
  gloss = max(gloss, wetness * 0.75);

  float ndl = dot(n, uSunDir);
  float shade = sunShadow(wp, n) * cloudShadow(wp.xz);
  if (d < 1.0 && !(through > 0.3)) shade *= mix(1.0, occ.y, 0.85);
  float diffuse = steps6(clamp(ndl * 0.92 + 0.08, 0.0, 1.0)) * shade;
  float glow = through * clamp(0.35 - ndl * 0.65, 0.0, 1.0) * shade * (0.6 + 0.8 * pow(max(dot(view, uSunDir), 0.0), 2.0));

  vec3 sky = mix(uBounce, uAmbient, n.y * 0.5 + 0.5);
  vec3 c = albedo * (sky * ao + uSunColor * (diffuse * mix(1.0, ao, 0.35) + glow));

  float power = mat == ${Mat.steel} ? 90.0 : 26.0;
  vec3 h = normalize(uSunDir - view);
  float spec = gloss * pow(max(dot(n, h), 0.0), power) * shade * (mat == ${Mat.steel} ? 6.0 : 1.6);
  c += uSunColor * spec * (mat == ${Mat.armour} ? mix(vec3(1.0), albedo * 6.0, 0.3) : vec3(1.0));
  if (gloss > 0.05) {
    vec3 r = reflect(view, n);
    float fres = 0.08 + 0.92 * pow(1.0 - max(dot(-view, n), 0.0), 4.0);
    float k = mat == ${Mat.steel} ? 0.75 : fres * 0.6;
    c += skyGradient(normalize(vec3(r.x, abs(r.y) + 0.02, r.z))) * gloss * k * ao;
  }

  vec3 rimLight = uSunColor * mix(0.35, 1.0, shade);
  vec3 rimDir = uSunDir;
  float best = luma(uSunColor);
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - wp;
    float dist = length(l);
    float reach = uLampPos[i].w;
    if (dist > reach) continue;
    l /= dist;
    float fall = pow(clamp(1.0 - pow(dist / reach, 2.0), 0.0, 1.0), 2.0) / (1.0 + dist * dist * uLampColor[i].w);
    vec3 e = uLampColor[i].rgb * fall;
    float s = i < ${SHADOW_LAMPS} ? lampShadow(i, wp, n) : 1.0;
    float nl = dot(n, l);
    c += albedo * e * s * (steps6(clamp(nl * 0.9 + 0.1, 0.0, 1.0)) * mix(1.0, ao, 0.4) + through * clamp(0.3 - nl * 0.7, 0.0, 1.0));
    c += e * s * gloss * pow(max(dot(n, normalize(l - view)), 0.0), power) * (mat == ${Mat.steel} ? 4.0 : 1.2);
    if (luma(e) * s > best) { best = luma(e) * s; rimLight = e * s; rimDir = l; }
  }
  if (actor) {
    float edge = pow(1.0 - max(dot(-view, n), 0.0), 2.5);
    float side = smoothstep(-0.25, 0.55, dot(n, rimDir));
    c += rimLight * edge * side * (0.14 + 0.6 * albedo) * 2.0;
    /* A little extra sky light so people never sink into the dark. */
    c += albedo * sky * (0.55 + 0.45 * n.y);
    if (mat == ${Mat.steel}) c += albedo * rimLight * 0.3;
  }
  c += albedo * emissive;
  o = vec4(max(c, 0.0), emissive);
}`;

/** Averages colour to the sample buffer, keeps ids whole, and adds water reflections, haze and shafts. */
export const RESOLVE_FRAG = /* glsl */ `${GLSL_GLOBALS}
in vec2 vUv;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oInfo;
uniform sampler2D uDepth, uG0, uG1, uG2, uLit, uShafts;

vec3 waterColor(vec3 base, vec3 wp, vec3 n, float shallow) {
  vec3 view = normalize(wp - uCamPos);
  vec3 r = reflect(view, n);
  r.y = abs(r.y) + 0.01;
  r = normalize(r);
  vec3 mirror = skyColor(r, false);
  mirror += uSunGlow * uSkyParams.y * 0.5 * smoothstep(0.985, 0.9995, dot(r, uSunDir));
  float stride = 0.10 + length(wp - uCamPos) * 0.018;
  vec3 p = wp + r * stride * 0.6;
  for (int i = 0; i < 26; i++) {
    vec4 c = uViewProj * vec4(p, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (c.w < 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float zs = linearDepth(textureLod(uDepth, uv, 0.0).r);
    float diff = c.w - zs;
    if (diff > 0.0 && diff < stride * 2.2 + 0.25 && int(textureLod(uG1, uv, 0.0).z + 0.5) != ${Mat.water}) {
      vec2 e = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(1.0), vec2(0.92), uv);
      mirror = mix(mirror, textureLod(uLit, uv, 0.0).rgb, e.x * e.y);
      break;
    }
    p += r * stride;
    stride *= 1.13;
  }
  float fres = 0.06 + 0.94 * pow(1.0 - max(dot(-view, n), 0.0), 3.5);
  fres *= mix(0.55, 1.0, clamp(1.0 - shallow, 0.0, 1.0));
  return mix(base, mirror, clamp(fres, 0.0, 0.92));
}

void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * 2;
  ivec2 nearest = base;
  float dmin = 2.0;
  for (int i = 0; i < 4; i++) {
    ivec2 q = base + ivec2(i & 1, i >> 1);
    float d = texelFetch(uDepth, q, 0).r;
    if (d < dmin) { dmin = d; nearest = q; }
  }
  vec4 id = texelFetch(uG1, nearest, 0);
  bool actor = id.w > 0.5;
  vec4 sum = vec4(0.0);
  float w = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 q = base + ivec2(i & 1, i >> 1);
    if ((texelFetch(uG1, q, 0).w > 0.5) != actor) continue;
    sum += min(texelFetch(uLit, q, 0), vec4(24.0));
    w += 1.0;
  }
  vec4 lit = sum / max(w, 1.0);
  int mat = dmin >= 1.0 ? 0 : int(id.z + 0.5);
  float z = 3000.0;
  float haze = 0.0;
  vec2 uv = (vec2(nearest) + 0.5) / vec2(textureSize(uDepth, 0));
  if (dmin < 1.0) {
    vec3 wp = worldFromDepth(uv, dmin);
    z = linearDepth(dmin);
    if (mat == ${Mat.water}) {
      vec4 g2 = texelFetch(uG2, nearest, 0);
      /* Shadows must read on water too, although a true mirror would hide them. */
      float shade = sunShadowFast(wp);
      lit.rgb = waterColor(lit.rgb, wp, octDecode(id.xy), g2.g) * mix(0.5, 1.0, shade);
      lit.rgb += g2.b * (uSunColor * 0.5 * shade + uAmbient * 0.9);
    }
    vec4 fog = fogAt(wp);
    haze = fog.a;
    lit.rgb = mix(lit.rgb, fog.rgb, fog.a * (1.0 - min(lit.a * 0.2, 0.7)));
  }
  lit.rgb += lampGlow(normalize(worldFromDepth(uv, 0.9) - uCamPos), z) + texture(uShafts, vUv).rgb;
  oColor = vec4(lit.rgb, z);
  oInfo = vec4(float(mat) / 255.0, id.w * (dmin < 1.0 ? 1.0 : 0.0) / 255.0, clamp(lit.a / 8.0, 0.0, 1.0), haze);
}`;

/** Light shafts: walks each view ray through the shadow map. */
export const SHAFT_FRAG = /* glsl */ `${GLSL_GLOBALS}
in vec2 vUv;
out vec4 o;
uniform sampler2D uDepth;
uniform float uShaftPower;
void main() {
  float d = texture(uDepth, vUv).r;
  vec3 wp = worldFromDepth(vUv, min(d, 0.99999));
  vec3 v = wp - uCamPos;
  float len = min(length(v), 60.0);
  v = normalize(v);
  ivec2 px = ivec2(gl_FragCoord.xy) & 3;
  float jitter = float((px.x * 5 + px.y * 11) & 15) / 16.0;
  float sum = 0.0;
  for (int i = 0; i < 14; i++) {
    float t = (float(i) + jitter) / 14.0;
    vec3 p = uCamPos + v * len * t * t;
    float dens = 0.5 + textureLod(uNoise, (p.xz - uWindOffset * 0.6) / 30.0 + p.y * 0.02, 0.0).a;
    sum += sunShadowFast(p) * cloudShadow(p.xz) * dens * t;
  }
  float phase = 0.12 + pow(max(dot(v, uSunDir), 0.0), 6.0);
  o = vec4(uSunColor * sum / 7.0 * phase * uShaftPower * (len / 60.0), 1.0);
}`;

/** r: outline on the background side, g: crease. */
export const EDGE_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uColor, uInfo, uG1;
vec3 octDecode(vec2 e) {
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  return normalize(n);
}
float zAt(ivec2 p) { return texelFetch(uColor, clamp(p, ivec2(0), textureSize(uColor, 0) - 1), 0).a; }
vec3 nAt(ivec2 p) { return octDecode(texelFetch(uG1, clamp(p * 2, ivec2(0), textureSize(uG1, 0) - 1), 0).xy); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float z = zAt(p);
  float l = zAt(p + ivec2(-1, 0)), r = zAt(p + ivec2(1, 0)), d = zAt(p + ivec2(0, -1)), u = zAt(p + ivec2(0, 1));
  /* A flat slope has equal steps on both sides, so only true jumps remain. */
  float jx = max(z - l - max(r - z, 0.0) * 1.5, z - r - max(l - z, 0.0) * 1.5);
  float jy = max(z - d - max(u - z, 0.0) * 1.5, z - u - max(d - z, 0.0) * 1.5);
  float outline = smoothstep(0.05, 0.12, max(jx, jy) / min(z, 400.0));
  float crease = 0.0;
  if (z < 60.0) {
    vec3 n = nAt(p);
    crease = 1.0 - min(dot(n, nAt(p + ivec2(1, 0))), dot(n, nAt(p + ivec2(0, 1))));
    crease = smoothstep(0.35, 0.8, crease) * (1.0 - outline) * smoothstep(60.0, 25.0, z);
  }
  o = vec4(outline, crease, 0.0, 1.0);
}`;
