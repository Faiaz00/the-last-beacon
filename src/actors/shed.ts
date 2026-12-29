import * as THREE from 'three';
import { Rng } from '../core/rng';
import { G } from '../render/globals';
import type { DrawList } from '../render/drawlist';
import { codes, freeLetterMaterials, stripGeometry } from '../world/letters';
import type { Actor } from './actor';

const COUNT = 160;
const LIFE = 2.6;

const VERT = /* glsl */ `
in vec3 position;
in vec4 aBorn;
in vec4 aInk;
void letter() {
  float age = uTime - aBorn.w;
  if (age < 0.0 || age > ${LIFE.toFixed(1)}) { hide(); return; }
  float r = fract(aInk.w * 0.137 + aBorn.x * 7.1), k = age / ${LIFE.toFixed(1)};
  float gust = gustAt(aBorn.xz);
  vec3 p = aBorn.xyz;
  /* Peels away slowly, then the wind has it. */
  p.xz += uWind.xy * (age * age * (0.35 + 0.5 * gust) + age * 0.12) + vec2(-uWind.y, uWind.x) * sin(age * (2.0 + r * 2.0) + r * 20.0) * 0.12 * age;
  p.y += age * 0.16 + sin(age * 3.0 + r * 30.0) * 0.07 * age - age * age * 0.03 * r;
  float a = (r - 0.5) * age * 5.0;
  vec2 q = position.xy - vec2(0.0, 0.5);
  q = vec2(q.x * cos(a) - q.y * 1.4 * sin(a), q.x * sin(a) + q.y * 1.4 * cos(a)) * 0.036;
  p += uCamRight * q.x + uCamUp * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vCell = vec2(position.x + 0.5, position.y);
  vCode = aInk.w;
  vec4 fog = fogAt(p);
  vec3 c = aInk.rgb * (uAmbient * 1.2 + uSunColor * 0.5 * sunShadowFast(p)) * 2.0;
  vInk = vec4(mix(c, fog.rgb, fog.a), smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.6, 1.0, k)));
}`;

/** Letters that come off a body made of letters, and drift away downwind. */
export class Shed {
  private readonly rng = new Rng(777);
  private readonly born = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly ink = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly letters = codes('sScz~:-HE8=');
  private next = 0;
  private owed = 0;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();

  constructor(private readonly actor: Actor, big: THREE.Texture, list: DrawList) {
    const geo = stripGeometry(1);
    geo.setAttribute('aBorn', this.born);
    geo.setAttribute('aInk', this.ink);
    geo.instanceCount = COUNT;
    const mesh = new THREE.Mesh(geo);
    mesh.frustumCulled = false;
    list.add({ mesh, ...freeLetterMaterials(VERT, {}, big), order: 3 });
  }

  step(dt: number, time: number): void {
    const loss = this.actor.loss.value;
    if (loss <= 0.3) return;
    this.owed += dt * (loss - 0.3) * 75;
    const { attributes } = this.actor.look.geometry;
    while (this.owed > 1) {
      this.owed--;
      // Leaves from a real point on the skin, wherever that is in the current pose.
      const v = this.rng.int(0, attributes.position!.count);
      this.q.set(0, 0, 0);
      for (let i = 0; i < 4; i++) {
        const w = attributes.aWeights!.getComponent(v, i);
        if (w <= 0) continue;
        this.p.fromBufferAttribute(attributes.position!, v).applyMatrix4(this.actor.skeleton.matrices[attributes.aBones!.getComponent(v, i)]!);
        this.q.addScaledVector(this.p, w);
      }
      this.born.setXYZW(this.next, this.q.x, this.q.y, this.q.z, time);
      this.ink.setXYZW(this.next, attributes.aColor!.getX(v), attributes.aColor!.getY(v), attributes.aColor!.getZ(v), this.rng.pick(this.letters));
      this.next = (this.next + 1) % COUNT;
      this.born.needsUpdate = this.ink.needsUpdate = true;
    }
  }
}

/** Opens a gap in anything between the camera and this point. */
export function setVeil(x: number, y: number, z: number, radius: number): void {
  G.uVeil.value.set(x, y, z, radius);
  if (!radius) G.uVeilToo.value.set(0, 0, 0, 0);
}
/** The same for the man he fights. */
export function setVeilToo(x: number, y: number, z: number, radius: number): void {
  G.uVeilToo.value.set(x, y, z, radius);
}
