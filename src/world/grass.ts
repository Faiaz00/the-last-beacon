import * as THREE from 'three';
import type { DrawList } from '../render/drawlist';
import { codes, freeLetterMaterials, stripGeometry } from './letters';
import { GLSL_TERRAIN, type Terrain } from './terrain';

export interface GrassLayer {
  /** Distance between blades in metres. */
  spacing: number;
  /** Blades along one side of the square that follows the camera. */
  count: number;
  /** Fades in from `from` and out by `to`, in metres. */
  from: number;
  to: number;
  height: number;
  width: number;
  segments: number;
  /** Letters from root to tip, one string per segment, eight choices each. */
  letters: string[];
  root: number;
  tip: number;
  /** Which cover value drives it. */
  cover: 'grass' | 'tall';
  shadow?: number;
  stiffness?: number;
}

const VERT = /* glsl */ `${GLSL_TERRAIN}
in vec3 position;
in vec2 aCell;
uniform vec2 uCenter;
uniform vec4 uLayer;
uniform vec4 uShape;
uniform vec3 uRoot, uTip;
uniform float uCodes[40];
uniform vec4 uCoverMask;
void letter() {
  float spacing = uLayer.x;
  vec2 cell = floor(uCenter / spacing) + aCell;
  vec2 r = hash22(cell + uLayer.w * 31.0), r2 = hash22(cell * 1.7 + 91.3 + uLayer.w);
  vec2 xz = (cell + r) * spacing;
  float cover = dot(splatAt(xz), uCoverMask);
  float dist = distance(xz, uCamPos.xz);
  float keep = smoothstep(uLayer.y * 0.8, uLayer.y * 1.15 + 0.01, dist) * (1.0 - smoothstep(uLayer.z * 0.75, uLayer.z, dist));
  if (uLayer.y < 0.01) keep = 1.0 - smoothstep(uLayer.z * 0.75, uLayer.z, dist);
  float clump = textureLod(uNoise, xz / 19.0, 0.0).g;
  if (r2.x > cover * keep * (0.45 + clump * 1.1)) { hide(); return; }

  float t = position.y / uShape.z;
  float h = uShape.x * (0.55 + 0.75 * r2.y) * (0.65 + 0.7 * clump) * (0.5 + 0.5 * cover);
  float gust = gustAt(xz);
  float a = r.x * 6.283;
  vec2 lean = vec2(cos(a), sin(a)) * 0.28 * (0.4 + r.y);
  float flutter = sin(uTime * (5.0 + 3.0 * r.x) + r.y * 6.28 + dot(xz, uWind.xy) * 1.3) * (0.05 + 0.10 * gust);
  lean += uWind.xy * (gust * 0.85 + flutter) * uShape.w + vec2(-uWind.y, uWind.x) * flutter * 0.4;
  /* Blades part around people. */
  for (int i = 0; i < uActorCount; i++) {
    vec2 d = xz - uActors[i].xz;
    float l = length(d);
    float push = 1.0 - smoothstep(uActors[i].w * 0.4, uActors[i].w, l);
    lean += d / max(l, 0.05) * push * 1.5;
    h *= 1.0 - 0.45 * push;
  }
  float bend = min(length(lean), 1.5);
  vec3 base = vec3(xz.x, groundHeight(xz) - 0.02, xz.y);
  vec2 ld = lean / max(length(lean), 1e-4);
  float arc = bend * t;
  vec3 p = base + vec3(ld.x * h * t * sin(arc) * 0.9, h * t * cos(arc * 0.8), ld.y * h * t * sin(arc) * 0.9);
  vec3 up = normalize(vec3(ld.x * sin(arc * 1.6), cos(arc * 1.3), ld.y * sin(arc * 1.6)));
#ifdef SHADOW
  vec3 toEye = uSunDir;
#else
  vec3 toEye = normalize(uCamPos - p);
#endif
  vec3 side = normalize(cross(up, toEye) + 1e-4);
  float seg = position.z;
  float w = uShape.y * (0.8 + 0.5 * r.y) * (1.0 + dist * 0.012);
  p += side * position.x * w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y - seg);
  vCode = uCodes[int(seg) * 8 + int(r2.y * 7.99)];
#ifdef SHADOW
  vInk = vec4(1.0);
#else
  vec3 mid = base + vec3(0.0, h * 0.6, 0.0);
  h *= 1.0 - 0.8 * veil(mid);
  float shade = sunShadowFast(mid) * cloudShadow(xz);
  vec3 c = mix(uRoot, uTip, t * (0.7 + 0.5 * r.x)) * (0.75 + 0.5 * hash21(cell + 3.3)) * (0.7 + 0.6 * textureLod(uNoise, xz / 61.0, 0.0).r);
  float back = 0.35 + 0.65 * pow(max(dot(-toEye, uSunDir), 0.0), 2.0);
  float flash = 0.55 + 1.0 * smoothstep(0.35, 1.1, gust) * t;
  vec3 light = uAmbient * (0.35 + 0.65 * t) + uSunColor * shade * (0.25 + 0.55 * back + 0.35 * max(up.y * uSunDir.y, 0.0)) * flash * (0.35 + 0.65 * t);
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - mid;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w) * (0.3 + 0.7 * t) * 0.32 * lampShadowFast(i, mid);
  }
  vec4 fog = fogAt(mid);
  c = mix(c * light * 1.55, fog.rgb, fog.a);
  float eye = distance(p, uCamPos);
  vInk = vec4(c, smoothstep(0.35, 0.9, eye));
#endif
}`;

export class Grass {
  private readonly center = new THREE.Vector2();
  private readonly fwd = new THREE.Vector3();
  private readonly parts: { layer: GrassLayer; center: THREE.Vector2 }[] = [];

  constructor(layers: GrassLayer[], terrain: Terrain, big: THREE.Texture, list: DrawList) {
    layers.forEach((layer, n) => {
      const geo = stripGeometry(layer.segments);
      const cells = new Float32Array(layer.count * layer.count * 2);
      for (let j = 0; j < layer.count; j++) {
        for (let i = 0; i < layer.count; i++) {
          cells[(j * layer.count + i) * 2] = i - layer.count / 2;
          cells[(j * layer.count + i) * 2 + 1] = j - layer.count / 2;
        }
      }
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
      geo.instanceCount = layer.count * layer.count;
      const col = (hex: number): THREE.IUniform => ({ value: new THREE.Color().setHex(hex, THREE.SRGBColorSpace) });
      const center = new THREE.Vector2();
      const table = layer.letters.flatMap((s) => codes(s.padEnd(8, s).slice(0, 8)));
      const mats = freeLetterMaterials(
        VERT,
        {
          ...terrain.uniforms,
          uCenter: { value: center },
          uLayer: { value: new THREE.Vector4(layer.spacing, layer.from, layer.to, n + 1) },
          uShape: { value: new THREE.Vector4(layer.height, layer.width, layer.segments, layer.stiffness ?? 1) },
          uRoot: col(layer.root),
          uTip: col(layer.tip),
          uCodes: { value: [...table, ...Array(40).fill(0)].slice(0, 40) },
          uCoverMask: { value: layer.cover === 'grass' ? new THREE.Vector4(1, 0, 0, 0) : new THREE.Vector4(0, 0, 0, 1) },
        },
        big,
        { shadow: !!layer.shadow },
      );
      const mesh = new THREE.Mesh(geo);
      mesh.frustumCulled = false;
      list.add({ mesh, ...mats, cascades: layer.shadow ?? 0, lamps: false, order: 1 });
      this.parts.push({ layer, center });
    });
  }

  follow(camera: THREE.Camera): void {
    camera.getWorldDirection(this.fwd);
    const l = Math.hypot(this.fwd.x, this.fwd.z) || 1;
    for (const p of this.parts) {
      // Most of the square sits in front of the camera.
      const ahead = p.layer.spacing * p.layer.count * 0.38;
      this.center.set(camera.position.x + (this.fwd.x / l) * ahead, camera.position.z + (this.fwd.z / l) * ahead);
      p.center.copy(this.center);
    }
  }
}
