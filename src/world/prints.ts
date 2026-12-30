import * as THREE from 'three';
import { Mat } from '../materials/table';
import { G, GLSL_GLOBALS, GLSL_GRAIN } from '../render/globals';
import { GLSL_HEAD } from '../render/gl';
import type { DrawList } from '../render/drawlist';
import type { Terrain, TerrainDef } from './terrain';

const COUNT = 420;
/** Seconds until snow or wind has filled one. */
const LASTS = 75;
/** Half length and half width of the ground a print is drawn on, in metres. */
const LONG = 0.27;
const WIDE = 0.17;

const VERT = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}
in vec3 position;
in vec4 aSpot;
in vec4 aWay;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uLasts;
out vec3 vWorld;
out vec2 vAt;
flat out vec4 vWay;
flat out float vFull;
void main() {
  float age = uTime - aSpot.w;
  if (age < 0.0 || age > uLasts) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 to = aWay.xy, side = vec2(to.y, -to.x);
  /* Farther away the land is drawn more coarsely, and small things need more room to be seen. */
  float far = distance(aSpot.xyz, uCamPos), big = 1.0 + 0.9 * smoothstep(3.0, 12.0, far);
  vec2 q = (side * position.x * ${WIDE} + to * position.z * ${LONG}) * big;
  /* It lies along the slope. */
  vec3 p = aSpot.xyz + vec3(q.x, dot(q, aWay.zw) + 0.012, q.y);
  vWorld = p;
  p += (uCamPos - p) * 0.022;
  vAt = vec2(position.x * ${WIDE}, position.z * ${LONG});
  vWay = aWay;
  vFull = smoothstep(0.35, 1.0, age / uLasts);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `${GLSL_HEAD}${GLSL_GLOBALS}${GLSL_GRAIN}
in vec3 vWorld;
in vec2 vAt;
flat in vec4 vWay;
flat in float vFull;
uniform vec3 uFloor;
uniform float uKind;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
float round2(vec2 p, vec2 r) { return length(p / r) - 1.0; }
void main() {
  /* A straw sandal: the broad front and the heel. */
  float d = min(round2(vAt - vec2(0.0, 0.07), vec2(0.094, 0.145)), round2(vAt - vec2(0.0, -0.12), vec2(0.072, 0.095)));
  if (d > 0.35) discard;
  float inside = smoothstep(0.04, -0.14, d) * (1.0 - vFull), lip = smoothstep(0.35, 0.12, d) * smoothstep(-0.05, 0.12, d) * (1.0 - vFull);
  if (inside + lip < 0.06) discard;
  /* The walls of the hollow lean inward, so light picks out one side. */
  vec2 lean = normalize(vAt + 1e-4) * smoothstep(-0.5, 0.0, d) * inside * 0.9;
  vec2 to = vWay.xy, side = vec2(to.y, -to.x);
  vec2 tilt = -(side * lean.x + to * lean.y) - vWay.zw;
  vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y));
  vec3 c = uFloor * marks(vWorld.xz) * mix(vec3(1.0), uKind > 0.5 ? vec3(0.2, 0.26, 0.4) : vec3(0.3), inside) * (1.0 + 0.25 * lip);
  o0 = vec4(sqrt(clamp(c, 0.0, 1.0)), 0.0);
  o1 = vec4(octEncode(n), float(${Mat.ground}), 0.0);
  o2 = vec4(0.0, 0.0, 1.0 - 0.5 * inside, 1.0);
}`;

/** Footprints in snow and sand. Snow and wind fill them slowly. */
export class Prints {
  private readonly spot = this.row(-1e3);
  private readonly way = this.row();
  private readonly mesh: THREE.Mesh;
  private readonly snow: boolean;
  private readonly up = new THREE.Vector3();
  private next = 0;

  constructor(private readonly land: Terrain, private readonly def: TerrainDef, list: DrawList) {
    this.snow = (def.snow ?? 0) > 0.5;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    geo.setAttribute('aSpot', this.spot);
    geo.setAttribute('aWay', this.way);
    geo.instanceCount = COUNT;
    this.mesh = new THREE.Mesh(geo);
    this.mesh.frustumCulled = false;
    this.mesh.userData.hidden = true;
    const floor = this.snow ? new THREE.Color(0.78, 0.82, 0.9) : new THREE.Color().setHex(def.colors.sand, THREE.SRGBColorSpace);
    list.add({ mesh: this.mesh, geometry: new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { ...G, uFloor: { value: floor }, uKind: { value: this.snow ? 1 : 0 }, uLasts: { value: LASTS } },
    }) });
  }

  private row(fill = 0): THREE.InstancedBufferAttribute {
    return new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(fill), 4).setUsage(THREE.DynamicDrawUsage);
  }

  /** A foot comes down. Only soft open ground keeps it. */
  add(x: number, y: number, z: number, yaw: number, time: number): void {
    const ground = this.land.height(x, z);
    if (Math.abs(y - ground) > 0.07 || (!this.snow && this.def.splat(x, z).sand < 0.6)) return;
    const n = this.land.normal(x, z, this.up);
    if (n.y < 0.8) return;
    // Somebody who shifts his feet on one spot leaves one print, not twenty.
    for (let k = 1; k <= 40; k++) {
      const o = (this.next - k + COUNT) % COUNT;
      if (time - this.spot.getW(o) < LASTS * 0.5 && Math.hypot(this.spot.getX(o) - x, this.spot.getZ(o) - z) < 0.14) return;
    }
    const i = this.next;
    this.next = (i + 1) % COUNT;
    // He stands on his ankle, the sole reaches forward from it.
    const [dx, dz] = [Math.sin(yaw) * 0.05, Math.cos(yaw) * 0.05];
    this.spot.setXYZW(i, x + dx, this.land.height(x + dx, z + dz), z + dz, time);
    this.way.setXYZW(i, Math.sin(yaw), Math.cos(yaw), -n.x / n.y, -n.z / n.y);
    for (const a of [this.spot, this.way]) {
      a.addUpdateRange(i * 4, 4);
      a.needsUpdate = true;
    }
    this.mesh.userData.hidden = false;
  }
}
