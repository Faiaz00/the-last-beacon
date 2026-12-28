import { LAYER_FAR, LAYER_OUTLINE, Mat } from '../materials/table';

/** Turns the sample buffer into characters. Outputs: ink + character, paper + layer, and the held samples. */
export const ASCII_FRAG = /* glsl */ `
in vec2 vUv;
layout(location = 0) out vec4 oInk;
layout(location = 1) out vec4 oPaper;
layout(location = 2) out vec4 oHoldA;
layout(location = 3) out vec4 oHoldB;
uniform sampler2D uColor, uInfo, uEdge, uHoldA, uHoldB;
uniform sampler2DArray uLookup;
uniform float uContrast, uExposure, uHold, uInkGain, uPaperGain;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  float y[6];
  vec3 col[6];
  int mats[6];
  vec3 bright = vec3(0.0), plain = vec3(0.0);
  float wb = 0.0, wp = 0.0, peak = 0.0, edge = 0.0, haze = 0.0, emissive = 0.0, z = 0.0, people = 0.0;
  for (int i = 0; i < 6; i++) {
    /* Row 0 is the top of the character. */
    ivec2 q = ivec2(cell.x * 2 + (i & 1), cell.y * 3 + 2 - i / 2);
    vec4 c = texelFetch(uColor, q, 0);
    vec4 info = texelFetch(uInfo, q, 0);
    vec2 e = texelFetch(uEdge, q, 0).rg;
    mats[i] = int(info.r * 255.0 + 0.5);
    float person = info.g > 0.001 ? 1.0 : 0.0;
    people += person;
    /* People are drawn with their own surface letters, so they must not leak into the grid. */
    float keep = person > 0.5 ? 0.0 : 1.0;
    float dark = 1.0 - 0.88 * e.r - 0.3 * e.g;
    y[i] = (1.0 - exp(-luma(c.rgb) * uExposure * 1.9)) * dark * keep;
    col[i] = c.rgb;
    float w = (0.05 + y[i]) * keep;
    bright += c.rgb * w; wb += w;
    plain += c.rgb * dark * keep; wp += keep;
    peak = max(peak, y[i]);
    edge += e.r * keep; haze += info.a * keep; emissive += info.b * keep; z += min(c.a, 1500.0) * keep;
  }
  if (wp < 0.5) {
    oInk = vec4(0.0); oPaper = vec4(0.0, 0.0, 0.0, -1.0); oHoldA = vec4(0.0); oHoldB = vec4(0.0);
    return;
  }
  bright /= wb; plain /= wp; haze /= wp; emissive /= wp; z /= wp; edge /= wp;

  int mat = mats[2];
  int votes = 0;
  for (int i = 0; i < 6; i++) {
    int n = 0;
    for (int j = 0; j < 6; j++) if (mats[j] == mats[i]) n++;
    if (n > votes) { votes = n; mat = mats[i]; }
  }
  int layer = mat;
  if (mat != ${Mat.sky} && haze > 0.62 && emissive < 0.02) layer = ${LAYER_FAR};
  if (edge > 0.12 && edge < 0.9 && haze < 0.75) layer = ${LAYER_OUTLINE};

  float thin = mix(1.0, 0.55, haze);
  int digit[6];
  vec4 a; vec2 b;
  for (int i = 0; i < 6; i++) {
    float v = peak > 0.002 ? pow(y[i] / peak, uContrast) * peak * thin : 0.0;
    v = clamp(v * 1.12, 0.0, 1.0);
    if (i < 4) a[i] = v; else b[i - 4] = v;
    digit[i] = int(v * 7.0 + 0.5);
  }
  int idx = digit[0] | digit[1] << 3 | digit[2] << 6 | digit[3] << 9 | digit[4] << 12 | digit[5] << 15;
  float glyph = texelFetch(uLookup, ivec3(idx & 511, idx >> 9, layer), 0).r * 255.0;

  /* Keep last frame's character until the samples have clearly changed. */
  vec4 ha = texelFetch(uHoldA, cell, 0), hb = texelFetch(uHoldB, cell, 0);
  float change = max(max(max(abs(ha.x - a.x), abs(ha.y - a.y)), max(abs(ha.z - a.z), abs(ha.w - a.w))),
                     max(abs(hb.x - b.x), abs(hb.y - b.y)));
  bool held = uHold > 0.0 && int(hb.w * 255.0 + 0.5) == layer + 1 && change < uHold;
  if (held) { glyph = floor(hb.z * 255.0 + 0.5); a = ha; b = hb.xy; }

  /* Haze behind people so they never melt into the scene. */
  float near = 0.0;
  if (people < 0.5) {
    for (int i = 0; i < 8; i++) {
      vec2 o = vec2(cos(float(i) * 0.7854), sin(float(i) * 0.7854)) * vec2(5.0, 6.0);
      vec2 q = vec2(cell.x * 2 + 1, cell.y * 3 + 1) + o;
      ivec2 s = clamp(ivec2(q), ivec2(0), textureSize(uInfo, 0) - 1);
      if (texelFetch(uInfo, s, 0).g > 0.001 && texelFetch(uColor, s, 0).a < z - 0.35) near += 0.125;
    }
  } else near = 0.6;
  float shade = 1.0 - 0.5 * min(near * 1.6, 1.0) * (1.0 - min(emissive * 8.0, 1.0));

  vec3 ink = bright * uInkGain * shade;
  vec3 paper = plain * uPaperGain * mix(1.0, 1.9, haze) * shade;
  if (layer == ${LAYER_OUTLINE}) { ink *= 1.12; paper *= 0.75; }
  oInk = vec4(ink, glyph);
  oPaper = vec4(paper, float(layer));
  oHoldA = a;
  oHoldB = vec4(b, glyph / 255.0, float(layer + 1) / 255.0);
}`;

/** Draws the finished grid at screen resolution and writes scene depth for everything placed in front. */
export const GRID_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uInk, uPaper, uAtlas, uDepth, uG1;
uniform vec2 uGrid, uNearFar;
float linearDepth(float d) { float n = uNearFar.x, f = uNearFar.y; return 2.0 * n * f / (f + n - (d * 2.0 - 1.0) * (f - n)); }
float deviceDepth(float z) { float n = uNearFar.x, f = uNearFar.y; return ((f + n) / (f - n) - 2.0 * f * n / ((f - n) * z)) * 0.5 + 0.5; }
void main() {
  vec2 g = vUv * uGrid;
  ivec2 cell = ivec2(g);
  vec4 ink = texelFetch(uInk, cell, 0);
  vec4 paper = texelFetch(uPaper, cell, 0);
  vec2 f = fract(g);
  float code = floor(ink.a + 0.5);
  vec2 a = vec2(mod(code, 16.0) + f.x, floor(code / 16.0) + 1.0 - f.y) / vec2(16.0, 6.0);
  float cover = texture(uAtlas, a).r;
  o = vec4(paper.rgb * (1.0 - cover * 0.6) + ink.rgb * cover, 1.0);
  float d = texture(uDepth, vUv).r;
  /* People draw themselves over this pass, so their own coarse depth steps back a little. */
  if (texture(uG1, vUv).w > 0.5) d = deviceDepth(linearDepth(d) + 0.4);
  gl_FragDepth = d;
}`;
