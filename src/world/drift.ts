import * as THREE from 'three';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import type { DrawList } from '../render/drawlist';
import { freeLetterMaterials, stripGeometry } from './letters';
import type { Terrain } from './terrain';
import type { Water } from './water';
import type { Wind } from './wind';

const VERT = /* glsl */ `
in vec3 position;
in vec4 aPos;
in vec4 aTurn;
in vec4 aTint;
void letter() {
  if (aPos.w <= 0.0) { hide(); return; }
#ifndef SHADOW
  /* Never a leaf pressed against the lens. */
  if (distance(aPos.xyz, uCamPos) < 1.3) { hide(); return; }
#endif
  vec2 q = (position.xy - vec2(0.0, 0.5)) * vec2(1.0, 1.4) * aPos.w;
  vec3 v = vec3(q, 0.0);
  vec4 t = aTurn;
  v = v + 2.0 * cross(t.xyz, cross(t.xyz, v) + t.w * v);
  vec3 p = aPos.xyz + v;
#ifndef SHADOW
  /* A leaf seen edge-on would vanish, so it always keeps a little width toward the camera. */
  p += (uCamRight * q.x + uCamUp * q.y) * 0.35;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = aTint.w;
#ifdef SHADOW
  vInk = vec4(1.0);
#else
  vec3 n = vec3(0.0, 0.0, 1.0);
  n = n + 2.0 * cross(t.xyz, cross(t.xyz, n) + t.w * n);
  float shade = sunShadowFast(aPos.xyz) * cloudShadow(aPos.xz);
  vec3 light = uAmbient + uSunColor * shade * (0.35 + 0.65 * abs(dot(n, uSunDir)));
  for (int i = 0; i < uLampCount; i++) {
    vec3 l = uLampPos[i].xyz - aPos.xyz;
    float d2 = dot(l, l), reach = uLampPos[i].w;
    float f = clamp(1.0 - d2 / (reach * reach), 0.0, 1.0);
    light += uLampColor[i].rgb * f * f / (1.0 + d2 * uLampColor[i].w);
  }
  vec4 fog = fogAt(aPos.xyz);
  vInk = vec4(mix(aTint.rgb * light * 1.9, fog.rgb, fog.a), smoothstep(0.25, 0.7, distance(p, uCamPos)));
#endif
}`;

const enum State { Falling, Resting, Floating }

/** Loose leaves: they fall, tumble, land, slide, lift again in gusts and ride the river. */
export class DriftingLeaves {
  private readonly n: number;
  private readonly p: Float32Array;
  private readonly v: Float32Array;
  private readonly axis: Float32Array;
  private readonly spin: Float32Array;
  private readonly state: Uint8Array;
  private readonly age: Float32Array;
  private readonly aPos: THREE.InstancedBufferAttribute;
  private readonly aTurn: THREE.InstancedBufferAttribute;
  private readonly aTint: THREE.InstancedBufferAttribute;
  private readonly q = new THREE.Quaternion();
  private readonly ax = new THREE.Vector3();
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

  constructor(
    count: number,
    private readonly size: number,
    private readonly sources: { p: THREE.Vector3; color: THREE.Color; letters: number[] }[],
    private readonly terrain: Terrain,
    private readonly water: Water | null,
    private readonly wind: Wind,
    private readonly rng: Rng,
    big: THREE.Texture,
    list: DrawList,
  ) {
    this.n = sources.length ? count : 0;
    this.p = new Float32Array(this.n * 3);
    this.v = new Float32Array(this.n * 3);
    this.axis = new Float32Array(this.n * 3);
    this.spin = new Float32Array(this.n * 2);
    this.state = new Uint8Array(this.n);
    this.age = new Float32Array(this.n);
    const geo = stripGeometry(1);
    const dyn = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aPos = dyn();
    this.aTurn = dyn();
    this.aTint = dyn();
    geo.setAttribute('aPos', this.aPos);
    geo.setAttribute('aTurn', this.aTurn);
    geo.setAttribute('aTint', this.aTint);
    geo.instanceCount = this.n;
    const mesh = new THREE.Mesh(geo);
    mesh.frustumCulled = false;
    if (this.n) list.add({ mesh, ...freeLetterMaterials(VERT, {}, big, { shadow: true }), cascades: 3, lamps: false, order: 3 });
    for (let i = 0; i < this.n; i++) this.spawn(i, true);
    this.publish();
  }

  private spawn(i: number, anywhere: boolean): void {
    const { rng } = this;
    const s = rng.pick(this.sources);
    const o = i * 3;
    const ground = this.terrain.height(s.p.x, s.p.z);
    this.p[o] = s.p.x + rng.range(-0.5, 0.5);
    this.p[o + 1] = anywhere ? ground + (s.p.y - ground) * rng.next() : s.p.y;
    this.p[o + 2] = s.p.z + rng.range(-0.5, 0.5);
    this.v.fill(0, o, o + 3);
    const a = rng.range(0, TAU);
    this.axis[o] = Math.cos(a);
    this.axis[o + 1] = rng.range(-0.4, 0.4);
    this.axis[o + 2] = Math.sin(a);
    this.spin[i * 2] = rng.range(0, TAU);
    this.spin[i * 2 + 1] = rng.range(2.5, 6) * (rng.next() < 0.5 ? -1 : 1);
    this.state[i] = State.Falling;
    this.age[i] = 0;
    this.aTint.setXYZW(i, s.color.r, s.color.g, s.color.b, rng.pick(s.letters));
    this.aTint.needsUpdate = true;
    if (anywhere && rng.next() < 0.45) {
      this.p[o + 1] = ground;
      this.p[o]! += rng.range(-4, 4);
      this.p[o + 2]! += rng.range(-4, 4);
      this.age[i] = rng.range(0, 14);
    }
  }

  step(dt: number, time: number): void {
    const { p, v, rng } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      const x = p[o]!;
      const z = p[o + 2]!;
      const gust = this.wind.gustAt(x, z);
      const ground = this.terrain.height(x, z);
      this.age[i]! += dt;
      const state = this.state[i] as State;
      if (state === State.Falling) {
        const sway = Math.sin(time * 2.6 + i * 1.7);
        const drive = 1.6 + 5.2 * gust;
        v[o]! += (this.wind.dirX * drive + sway * 0.9 - v[o]!) * 1.6 * dt;
        v[o + 2]! += (this.wind.dirZ * drive + Math.cos(time * 2.2 + i) * 0.9 - v[o + 2]!) * 1.6 * dt;
        v[o + 1]! += (-1.15 + 0.6 * Math.abs(sway) + 0.75 * Math.max(0, gust - 0.6) - v[o + 1]!) * 2.4 * dt;
        this.spin[i * 2]! += this.spin[i * 2 + 1]! * (0.6 + gust) * dt;
        const level = this.water?.levelAt(x, z) ?? -Infinity;
        if (p[o + 1]! <= Math.max(ground, level) + 0.02) {
          this.state[i] = level > ground ? State.Floating : State.Resting;
          this.age[i] = 0;
        }
      } else if (state === State.Resting) {
        const slide = Math.max(0, gust - 0.55) * 1.6;
        v[o]! += (this.wind.dirX * slide - v[o]!) * 3 * dt;
        v[o + 2]! += (this.wind.dirZ * slide - v[o + 2]!) * 3 * dt;
        v[o + 1] = 0;
        p[o + 1] = ground + 0.025;
        if (gust > 0.85 && rng.next() < 0.9 * dt) {
          this.state[i] = State.Falling;
          v[o + 1] = rng.range(1.2, 2.8);
          p[o + 1]! += 0.08;
        }
        if ((this.water?.levelAt(x, z) ?? -Infinity) > ground) this.state[i] = State.Floating;
        if (this.age[i]! > 16) this.spawn(i, false);
      } else {
        const f = this.water!.flowAt(x, z);
        v[o]! += (f.x + this.wind.dirX * gust * 0.12 - v[o]!) * 2.5 * dt;
        v[o + 2]! += (f.z + this.wind.dirZ * gust * 0.12 - v[o + 2]!) * 2.5 * dt;
        v[o + 1] = 0;
        const level = this.water!.levelAt(x, z);
        if (level <= ground) this.state[i] = State.Resting;
        else p[o + 1] = level + 0.02 + Math.sin(time * 3 + i) * 0.008;
        this.spin[i * 2]! += 0.5 * dt;
        if (this.age[i]! > 26) this.spawn(i, false);
      }
      for (let k = 0; k < 3; k++) p[o + k]! += v[o + k]! * dt;
      if (Math.abs(p[o]!) > 120 || Math.abs(p[o + 2]!) > 120 || p[o + 1]! < ground - 3) this.spawn(i, false);
    }
  }

  publish(): void {
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      this.ax.set(this.axis[o]!, this.axis[o + 1]!, this.axis[o + 2]!).normalize();
      this.q.setFromAxisAngle(this.ax, this.spin[i * 2]!);
      if (this.state[i] !== State.Falling) {
        this.q.setFromAxisAngle(this.ax.set(0, 1, 0), this.spin[i * 2]!).multiply(this.flat);
      }
      this.aPos.setXYZW(i, this.p[o]!, this.p[o + 1]!, this.p[o + 2]!, this.size);
      this.aTurn.setXYZW(i, this.q.x, this.q.y, this.q.z, this.q.w);
    }
    this.aPos.needsUpdate = this.aTurn.needsUpdate = true;
  }
}
