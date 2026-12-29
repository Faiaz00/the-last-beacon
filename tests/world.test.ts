import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildSwordsman, buildToma } from '../src/actors/bodies';
import { makePose, type PoseName } from '../src/actors/poses';
import { Bone, FOREARM, Skeleton, solveLimb, UPPER_ARM } from '../src/actors/skeleton';
import { SHOTS } from '../src/content/shots';
import { buildNoise } from '../src/core/noise';
import { riverAt, smoothRiver } from '../src/world/water';
import { Wind } from '../src/world/wind';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

describe('wind', () => {
  const noise = buildNoise(1274);
  it('is the same for the same seed and time', () => {
    const run = (): number[] => {
      const w = new Wind(noise, 0.4, 1);
      for (let i = 0; i < 600; i++) w.step(1 / 60);
      return [w.gustAt(3, 9), w.gustAt(-40, 22)];
    };
    expect(run()).toEqual(run());
  });
  it('sends gusts across the land', () => {
    const w = new Wind(noise, 0.4, 1);
    const seen: number[] = [];
    for (let i = 0; i < 1800; i++) {
      w.step(1 / 60);
      seen.push(w.gustAt(0, 0));
    }
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.25);
  });
});

describe('river', () => {
  const path = smoothRiver([{ x: 0, z: 0, y: 2, w: 3 }, { x: 10, z: 0, y: 1, w: 3 }, { x: 20, z: 5, y: 0, w: 4 }], 8);
  it('only ever runs downhill', () => {
    for (let i = 1; i < path.length; i++) expect(path[i]!.y).toBeLessThanOrEqual(path[i - 1]!.y);
  });
  it('knows its middle and its banks', () => {
    expect(riverAt(path, 10, 0).d).toBeLessThan(0.01);
    expect(riverAt(path, 5, 8).d).toBeGreaterThan(3);
  });
});

describe('body', () => {
  it('keeps limb lengths when reaching, even too far', () => {
    for (const target of [V(0.1, -0.3, 0.2), V(5, 0, 0)]) {
      const { joint, end } = solveLimb(V(0, 0, 0), target, UPPER_ARM, FOREARM, V(0, 0, -1));
      expect(joint.length()).toBeCloseTo(UPPER_ARM, 4);
      expect(end.distanceTo(joint)).toBeCloseTo(FOREARM, 4);
    }
  });
  it('puts hands and feet where every pose asks', () => {
    const skeleton = new Skeleton();
    for (const name of ['stand', 'lowered', 'guardMiddle', 'guardHigh', 'sabreReady'] as PoseName[]) {
      const pose = makePose(name, 1.3, 0.6);
      skeleton.apply(pose, new THREE.Matrix4());
      const at = (b: number): THREE.Vector3 => V(0, 0, 0).setFromMatrixPosition(skeleton.frames[b]!);
      expect(at(Bone.footL).distanceTo(pose.footL.p), `${name} left foot`).toBeLessThan(0.03);
      expect(at(Bone.footR).distanceTo(pose.footR.p), `${name} right foot`).toBeLessThan(0.03);
      expect(at(Bone.handR).distanceTo(pose.handR!.p), `${name} right hand`).toBeLessThan(0.05);
      expect(at(Bone.handL).distanceTo(pose.handL!.p), `${name} left hand`).toBeLessThan(0.05);
    }
  });
  it('stays inside the triangle budget', () => {
    for (const body of [buildToma(), buildSwordsman()]) {
      const triangles = body.geometry.index!.count / 3;
      expect(triangles).toBeGreaterThan(5000);
      expect(triangles).toBeLessThan(19000);
      for (const v of body.geometry.attributes.position!.array) expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('places', () => {
  it('describe themselves the same way every time', () => {
    for (const make of Object.values(SHOTS)) {
      const a = make();
      const b = make();
      expect(a.title).toBe(b.title);
      for (const [x, z] of [[0, 0], [12, -30], [-90, 44]] as const) {
        expect(Number.isFinite(a.terrain.height(x, z))).toBe(true);
        expect(a.terrain.height(x, z)).toBe(b.terrain.height(x, z));
      }
    }
  });
});
