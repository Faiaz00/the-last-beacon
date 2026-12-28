import * as THREE from 'three';
import { Mat, type MatId } from '../materials/table';
import type { Wind } from '../world/wind';
import { Bone, type Skeleton } from './skeleton';

export interface RibbonDef {
  bone: number;
  /** Anchor in the rest space of the body. */
  at: THREE.Vector3;
  /** Direction the ribbon leaves in, rest space. */
  out: THREE.Vector3;
  length: number;
  width: number;
  /** Width at the end as a share of the start. */
  taper?: number;
  segments: number;
  color: number;
  mat?: MatId;
  /** How strongly the wind takes it. */
  light: number;
}

interface Ribbon {
  def: RibbonDef;
  p: THREE.Vector3[];
  old: THREE.Vector3[];
  /** Where it was drawn one step ago. */
  was: THREE.Vector3[];
  first: number;
}

/** Headband tails, cords, hair and sash ends: simple ropes driven by wind and motion. */
export class Ribbons {
  readonly geometry = new THREE.BufferGeometry();
  private readonly ropes: Ribbon[] = [];
  private readonly pos: Float32Array;
  private readonly nor: Float32Array;
  private readonly anchor = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private settled = false;

  constructor(defs: RibbonDef[], private readonly skeleton: Skeleton, private readonly wind: Wind, private readonly scale = 1) {
    let verts = 0;
    const uv: number[] = [];
    const col: number[] = [];
    const surf: number[] = [];
    const idx: number[] = [];
    const c = new THREE.Color();
    for (const def of defs) {
      const n = def.segments + 1;
      c.setHex(def.color, THREE.SRGBColorSpace);
      for (let i = 0; i < n; i++) {
        const w = def.width * (1 + ((def.taper ?? 1) - 1) * (i / def.segments));
        for (const s of [-0.5, 0.5]) {
          uv.push(s * w, -(i / def.segments) * def.length);
          col.push(c.r, c.g, c.b, 0);
          surf.push(def.mat ?? Mat.cloth, 0, 0.35, 0);
        }
        if (i > 0) {
          const a = verts + i * 2;
          idx.push(a - 2, a, a - 1, a - 1, a, a + 1);
        }
      }
      this.ropes.push({ def, p: Array.from({ length: n }, () => new THREE.Vector3()), old: Array.from({ length: n }, () => new THREE.Vector3()), was: Array.from({ length: n }, () => new THREE.Vector3()), first: verts });
      verts += n * 2;
    }
    this.pos = new Float32Array(verts * 3);
    this.nor = new Float32Array(verts * 3);
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 4));
    g.setIndex(idx);
  }

  step(dt: number, time: number, body: { x: number; z: number; ground: number; low: boolean }): void {
    this.ropes.forEach((r, ri) => {
      r.p.forEach((p, i) => r.was[i]!.copy(p));
      const m = this.skeleton.matrices[r.def.bone]!;
      this.anchor.copy(r.def.at).applyMatrix4(m);
      this.dir.copy(r.def.out).transformDirection(m);
      const link = (r.def.length / r.def.segments) * this.scale;
      // After being moved somewhere else the cloth starts again from the body.
      if (!this.settled || r.p[0]!.distanceTo(this.anchor) > 1.5) {
        r.p.forEach((p, i) => {
          p.copy(this.anchor).addScaledVector(this.dir, i * link);
          r.old[i]!.copy(p);
          r.was[i]!.copy(p);
        });
      }
      r.p[0]!.copy(this.anchor);
      r.p[1]!.copy(this.anchor).addScaledVector(this.dir, link);
      // Cloth tied to the trunk stays on the side it is tied to. Otherwise wind pushes it right through him.
      const tied = r.def.bone === Bone.hips || r.def.bone === Bone.chest;
      this.side.set(this.anchor.x - body.x, 0, this.anchor.z - body.z).normalize();
      const gust = this.wind.gustAt(this.anchor.x, this.anchor.z);
      for (let i = 2; i < r.p.length; i++) {
        const p = r.p[i]!;
        const o = r.old[i]!;
        this.tmp.copy(p).sub(o).multiplyScalar(0.965);
        o.copy(p);
        const flap = Math.sin(time * (6.5 + ri * 0.7) - i * 0.95 + ri * 1.9) + 0.5 * Math.sin(time * 3.1 - i * 0.5 + ri * 2.7);
        const push = r.def.light * (2.5 + 11 * gust);
        p.add(this.tmp);
        p.x += (this.wind.dirX * push - this.wind.dirZ * flap * r.def.light * (9 + 22 * gust)) * dt * dt;
        p.z += (this.wind.dirZ * push + this.wind.dirX * flap * r.def.light * (9 + 22 * gust)) * dt * dt;
        p.y += (-9.8 + flap * r.def.light * 13 * gust + r.def.light * 5 * gust) * dt * dt;
      }
      for (let it = 0; it < 6; it++) {
        for (let i = 1; i < r.p.length; i++) {
          const a = r.p[i - 1]!;
          const b = r.p[i]!;
          this.tmp.copy(b).sub(a);
          const l = this.tmp.length() || 1e-6;
          const k = (l - link) / l;
          if (i <= 2) b.addScaledVector(this.tmp, -k);
          else {
            a.addScaledVector(this.tmp, k * 0.5);
            b.addScaledVector(this.tmp, -k * 0.5);
          }
        }
        // Stay outside the body and above the ground.
        for (let i = 2; i < r.p.length; i++) {
          const p = r.p[i]!;
          if (body.low) {
            p.y = Math.max(p.y, body.ground + 0.02);
            continue;
          }
          if (tied) {
            const into = (p.x - this.anchor.x) * this.side.x + (p.z - this.anchor.z) * this.side.z;
            if (into < -0.015) p.addScaledVector(this.side, -0.015 - into);
            p.y = Math.max(p.y, body.ground + 0.02);
            continue;
          }
          const dx = p.x - body.x;
          const dz = p.z - body.z;
          const d = Math.hypot(dx, dz) || 1e-4;
          const keep = (p.y - body.ground > 1.5 * this.scale ? 0.11 : 0.19) * this.scale;
          if (d < keep) {
            p.x = body.x + (dx / d) * keep;
            p.z = body.z + (dz / d) * keep;
          }
          p.y = Math.max(p.y, body.ground + 0.02);
        }
      }
      // Whatever pushed it around, cloth never stretches or comes off.
      for (let i = 1; i < r.p.length; i++) {
        const a = r.p[i - 1]!;
        const b = r.p[i]!;
        const l = b.distanceTo(a) || 1e-6;
        if (l > link * 1.02) b.sub(a).multiplyScalar((link * 1.02) / l).add(a);
      }
    });
    this.settled = true;
  }

  /** Largest stretch of any piece, 1 is its true length. For tests. */
  stretch(): number {
    return Math.max(...this.ropes.map((r) => Math.max(...r.p.slice(1).map((p, i) => (p.distanceTo(r.p[i]!) * r.def.segments) / (r.def.length * this.scale)))));
  }

  /** Drawn points of one ribbon. For tests. */
  points(i: number): readonly THREE.Vector3[] {
    return this.ropes[i]!.p;
  }

  publish(alpha = 1): void {
    const side = new THREE.Vector3();
    const t = new THREE.Vector3();
    const n = new THREE.Vector3();
    const p = new THREE.Vector3();
    const at = (r: Ribbon, i: number, out: THREE.Vector3): THREE.Vector3 => out.lerpVectors(r.was[i]!, r.p[i]!, alpha);
    const q = new THREE.Vector3();
    for (const r of this.ropes) {
      const m = this.skeleton.matrices[r.def.bone]!;
      for (let i = 0; i < r.p.length; i++) {
        at(r, Math.min(i + 1, r.p.length - 1), t).sub(at(r, Math.max(i - 1, 0), q)).normalize();
        side.set(0, 1, 0).cross(t);
        if (side.lengthSq() < 0.02) side.set(1, 0, 0).transformDirection(m);
        // Twists a little along its length, like real cloth.
        side.normalize();
        n.copy(t).cross(side).normalize();
        const roll = Math.min(1, i * 0.25) * 1.1;
        side.multiplyScalar(Math.cos(roll)).addScaledVector(n, Math.sin(roll)).normalize();
        n.copy(t).cross(side).normalize();
        const w = r.def.width * (1 + ((r.def.taper ?? 1) - 1) * (i / r.def.segments)) * 0.5 * this.scale;
        const o = (r.first + i * 2) * 3;
        at(r, i, p);
        this.pos.set([p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w], o);
        this.nor.set([n.x, n.y, n.z, n.x, n.y, n.z], o);
      }
    }
    this.geometry.attributes.position!.needsUpdate = true;
    this.geometry.attributes.normal!.needsUpdate = true;
  }
}
