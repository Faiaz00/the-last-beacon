import * as THREE from 'three';
import type { DrawList } from '../render/drawlist';
import { G } from '../render/globals';
import { freeLetterMaterials, stripGeometry } from './letters';

const COUNT = 1700;
/** Slots at the end for letters that are placed anew for every picture. */
const HELD = 300;

const VERT = /* glsl */ `
in vec3 position;
in vec4 aBorn;
in vec4 aGo;
in vec4 aInk;
in vec4 aHow;
void letter() {
  float age = uTime - aBorn.w, life = aGo.w;
  if (age < 0.0 || age > life) { hide(); return; }
  float k = age / life;
  /* Drag slows it, gravity takes it, the wind has the rest. */
  float drag = aHow.y, move = drag > 0.01 ? (1.0 - exp(-drag * age)) / drag : age;
  vec3 v = aGo.xyz * (drag > 0.01 ? exp(-drag * age) : 1.0) + vec3(0.0, -aHow.z * age, 0.0);
  vec3 p = aBorn.xyz + aGo.xyz * move + vec3(0.0, -0.5 * aHow.z * age * age, 0.0);
  p.xz += uWind.xy * age * age * 0.35 * step(0.5, drag);
  p.y = max(p.y, aBorn.y - 3.0);
  /* A letter right at the lens would be a wall. */
  if (aHow.x > 0.12 && distance(p, uCamPos) < 1.7) { hide(); return; }
  bool along = aHow.w > 5.0;
  vec3 way = along ? (aHow.w > 15.0 ? aGo.xyz : v) : vec3(0.0);
  if (aHow.w > 15.0) p = aBorn.xyz;
  vec2 flat2 = vec2(dot(way, uCamRight), dot(way, uCamUp));
  float turn = along ? atan(flat2.y, flat2.x) : aHow.w * (0.4 + age * 3.0);
  float size = aHow.x * (along ? 1.0 : 1.0 + k * 0.35);
  vec2 q = (position.xy - vec2(0.0, 0.5)) * vec2(1.0, 1.45) * size;
  q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
  p += uCamRight * q.x + uCamUp * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = floor(aInk.w);
  float own = fract(aInk.w) * 2.0;
  vec4 fog = fogAt(p);
  vec3 lit = aInk.rgb * (uAmbient * 1.3 + uSunColor * 0.55);
  vec3 c = mix(lit, aInk.rgb, own);
  vInk = vec4(mix(c, fog.rgb, fog.a * (1.0 - own * 0.6)), 1.0 - smoothstep(0.55, 1.0, k));
}`;

export interface Letter {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  life: number;
  code: number;
  color: readonly [number, number, number];
  size: number;
  drag?: number;
  gravity?: number;
  /** Shines by itself instead of being lit. */
  glow?: boolean;
  /** 'along' turns with its flight, 'stay' stays where it is and points along its velocity. */
  how?: 'spin' | 'along' | 'stay';
  spin?: number;
  /** Seconds from now until it appears. */
  delay?: number;
}

/** Letters thrown by blows, feet and blades. One ring of slots, all moved on the graphics card. */
export class Bursts {
  private readonly born = this.row(-99);
  private readonly go = this.row();
  private readonly ink = this.row();
  private readonly how = this.row();
  private next = 0;
  private from = Infinity;
  private to = -1;
  private whole = false;
  private held = 0;
  private shown = 0;

  constructor(big: THREE.Texture, list: DrawList) {
    const geo = stripGeometry(1);
    geo.setAttribute('aBorn', this.born);
    geo.setAttribute('aGo', this.go);
    geo.setAttribute('aInk', this.ink);
    geo.setAttribute('aHow', this.how);
    geo.instanceCount = COUNT + HELD;
    const mesh = new THREE.Mesh(geo);
    mesh.frustumCulled = false;
    list.add({ mesh, ...freeLetterMaterials(VERT, {}, big, { depthWrite: false }), order: 4 });
  }

  private row(fill = 0): THREE.InstancedBufferAttribute {
    return new THREE.InstancedBufferAttribute(new Float32Array((COUNT + HELD) * 4).fill(fill), 4).setUsage(THREE.DynamicDrawUsage);
  }

  add(l: Letter, time: number): void {
    const i = this.next;
    this.next = (i + 1) % COUNT;
    this.set(i, l, time);
    if (i < this.from && this.to >= 0 && i === 0) this.whole = true;
    this.from = Math.min(this.from, i);
    this.to = Math.max(this.to, i);
  }

  /** Shows a letter in the next picture only. */
  hold(l: Omit<Letter, 'life'>): void {
    if (this.held < HELD) this.set(COUNT + this.held++, { ...l, life: 1e3 }, G.uTime.value - 0.01);
  }

  private set(i: number, l: Letter, time: number): void {
    this.born.setXYZW(i, l.x, l.y, l.z, time + (l.delay ?? 0));
    this.go.setXYZW(i, l.vx ?? 0, l.vy ?? 0, l.vz ?? 0, l.life);
    this.ink.setXYZW(i, l.color[0], l.color[1], l.color[2], l.code + (l.glow ? 0.5 : 0));
    this.how.setXYZW(i, l.size, l.drag ?? 0, l.gravity ?? 0, l.how === 'along' ? 10 : l.how === 'stay' ? 20 : (l.spin ?? 0));
  }

  publish(): void {
    for (let i = this.held; i < this.shown; i++) this.go.setW(COUNT + i, -1);
    if (this.held || this.shown) [this.whole, this.to] = [true, COUNT];
    this.shown = this.held;
    this.held = 0;
    if (this.to < 0) return;
    for (const a of [this.born, this.go, this.ink, this.how]) {
      a.clearUpdateRanges();
      if (!this.whole) a.addUpdateRange(this.from * 4, (this.to - this.from + 1) * 4);
      a.needsUpdate = true;
    }
    this.from = Infinity;
    this.to = -1;
    this.whole = false;
  }
}
