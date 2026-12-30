export const BRIGHT_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uScreen;
void main() {
  vec2 px = 1.0 / vec2(textureSize(uScreen, 0));
  vec3 sum = vec3(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec3 c = texture(uScreen, vUv + (vec2(x, y) - 1.5) * px).rgb;
    sum += max(c - 1.15, 0.0);
  }
  o = vec4(min(sum / 16.0, vec3(12.0)), 1.0);
}`;

export const BLUR_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uSource;
uniform vec2 uStep;
void main() {
  vec3 c = texture(uSource, vUv).rgb * 0.1964;
  vec2 a = uStep * 1.4118, b = uStep * 3.2941, d = uStep * 5.1765;
  c += (texture(uSource, vUv + a).rgb + texture(uSource, vUv - a).rgb) * 0.2969;
  c += (texture(uSource, vUv + b).rgb + texture(uSource, vUv - b).rgb) * 0.0945;
  c += (texture(uSource, vUv + d).rgb + texture(uSource, vUv - d).rgb) * 0.0104;
  o = vec4(c, 1.0);
}`;

export const FINAL_FRAG = /* glsl */ `
in vec2 vUv;
out vec4 o;
uniform sampler2D uScreen, uBloomA, uBloomB, uText, uAtlas;
uniform sampler2DArray uBig;
uniform vec2 uGrid;
uniform vec3 uShadowTint, uLightTint;
uniform float uSaturation, uBloom, uSeed;
uniform vec3 uTextColors[12];
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = texture(uScreen, vUv).rgb;
  c = min(c, vec3(1.5 + (c - 1.5) * 0.25));
  c += (texture(uBloomA, vUv).rgb * 0.55 + texture(uBloomB, vUv).rgb * 0.75) * uBloom;
  vec2 v = vUv - 0.5;
  c *= 1.0 - dot(v, v) * 0.55;
  /* Soft shoulder that keeps the hue of bright colours. */
  float m = max(c.r, max(c.g, c.b));
  float t = m <= 0.6 ? m : 0.6 + 0.4 * (1.0 - exp(-(m - 0.6) / 0.4));
  c = m > 1e-5 ? mix(c * (t / m), 1.0 - exp(-c * 1.25), 0.3) : c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  c *= mix(uShadowTint, uLightTint, smoothstep(0.0, 0.5, l));
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += (hash(floor(vUv * vec2(textureSize(uScreen, 0)) / 2.0) + uSeed) - 0.5) * 0.016;

  /* Authored text: exact characters over the picture. */
  vec2 g = vUv * uGrid;
  vec4 text = texelFetch(uText, ivec2(g), 0) * 255.0;
  if (text.a > 0.5) {
    vec2 f = fract(g);
    int size = int(text.b + 0.5) >> 4, qx = int(text.b + 0.5) & 3, qy = (int(text.b + 0.5) >> 2) & 3;
    f = (f + vec2(qx, qy)) / float(max(size, 1));
    /* Half a texel inside, so a cell never shows the edge of its neighbour. */
    vec2 half_ = 0.5 * vec2(16.0, 6.0) / vec2(textureSize(uAtlas, 0));
    vec2 e = clamp(f, half_, 1.0 - half_);
    vec2 a = vec2(mod(text.r, 16.0) + e.x, floor(text.r / 16.0) + 1.0 - e.y) / vec2(16.0, 6.0);
    float cover;
    /* Large words come from the large characters, so their edges are clean. */
    if (size > 1) {
      float tall = float(size) * float(textureSize(uAtlas, 0).y) / 6.0;
      cover = smoothstep(0.18, 0.78, textureLod(uBig, vec3(f.x, 1.0 - f.y, floor(text.r + 0.5)), max(0.0, log2(48.0 / tall) - 0.35)).r);
    } else cover = textureLod(uAtlas, a, 0.0).r;
    c = mix(c * (1.0 - text.a / 255.0), uTextColors[int(text.g + 0.5)], cover);
  }
  o = vec4(c, 1.0);
}`;
