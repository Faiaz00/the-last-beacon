import * as THREE from 'three';
import type { Pose } from './skeleton';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const E = (x: number, y: number, z: number): THREE.Euler => new THREE.Euler(x, y, z);

/** Frame for a blade: y along the blade, z toward its edge. */
export function bladeFrame(grip: THREE.Vector3, along: THREE.Vector3, edge: THREE.Vector3): THREE.Matrix4 {
  const y = along.clone().normalize();
  const z = edge.clone().addScaledVector(y, -edge.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(grip);
}

/** The sheath in hip space: hung on the left, edge down, tip behind. */
const SHEATH = bladeFrame(V(0.225, 0.035, 0.16), V(0.06, -0.24, -1), V(0, -1, 0));

export type PoseName = 'stand' | 'guardMiddle' | 'guardHigh' | 'sabreReady' | 'lowered';

/** Both hands on a long grip. */
function twoHands(grip: THREE.Vector3, along: THREE.Vector3, edge: THREE.Vector3): Pick<Pose, 'handL' | 'handR' | 'weapon'> {
  const y = along.clone().normalize();
  return {
    weapon: bladeFrame(grip, along, edge),
    handR: { p: grip.clone().addScaledVector(y, 0.045).add(V(-0.075, 0.03, -0.06)), grip: y, pole: V(-0.75, -0.65, -0.3) },
    handL: { p: grip.clone().addScaledVector(y, -0.11).add(V(0.07, 0.02, -0.06)), grip: y, pole: V(0.75, -0.65, -0.3) },
  };
}

/** Poses breathe: `t` is time in seconds and `gust` the wind on the body. */
export function makePose(name: PoseName, t: number, gust: number): Pose {
  const breath = Math.sin(t * 1.75);
  const shift = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.71 + 1) * 0.4;
  const look = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.83 + 2) * 0.25;
  switch (name) {
    case 'stand': {
      const hips = V(0.012 * shift, 0.935 + 0.004 * breath, -0.01);
      return {
        hips,
        hipsTurn: E(0.02, 0.1 + 0.02 * shift, 0.012 * shift),
        spine: E(0.03 + 0.012 * breath, 0.02, -0.012 * shift),
        chest: E(-0.02 - 0.02 * breath + 0.02 * gust, -0.05 + 0.02 * shift, 0),
        head: E(0.04 + 0.01 * breath, 0.12 * look, 0.01 * shift),
        handL: { p: V(0.255, 0.985 + 0.004 * breath, 0.2), grip: V(0.02, 0.15, 1), pole: V(1, -0.2, -0.75) },
        handR: { p: V(-0.35, 0.86 + 0.006 * breath, 0.045 + 0.01 * shift), grip: V(0.12, 0, 1), pole: V(-0.5, 0, -1) },
        footL: { p: V(0.165, 0.085, 0.13), yaw: 0.28, pitch: 0 },
        footR: { p: V(-0.16, 0.085, -0.09), yaw: -0.34, pitch: 0 },
        weapon: null,
        sheath: SHEATH,
      };
    }
    case 'lowered': {
      const hips = V(0.01 * shift, 0.91 + 0.004 * breath, 0);
      const along = V(-0.32, -0.62, 0.62);
      const grip = V(-0.34, 0.84 + 0.006 * breath, 0.16);
      return {
        hips,
        hipsTurn: E(0.03, -0.12, 0),
        spine: E(0.05 + 0.012 * breath, 0.04, 0),
        chest: E(-0.01 - 0.02 * breath + 0.03 * gust, 0.05, 0),
        head: E(0.0 + 0.01 * breath, 0.06 * look, 0),
        handL: { p: V(0.37, 0.9 + 0.006 * breath, 0.05), grip: V(0.1, 0, 1), pole: V(0.6, 0, -1) },
        handR: { p: grip.clone().add(V(0.0, 0.055, -0.02)), grip: along.clone().normalize(), pole: V(-0.7, 0.1, -1) },
        footL: { p: V(0.215, 0.085, 0.16), yaw: 0.22, pitch: 0 },
        footR: { p: V(-0.215, 0.085, -0.13), yaw: -0.4, pitch: 0 },
        weapon: bladeFrame(grip, along, V(-0.5, -0.6, -0.3)),
        sheath: SHEATH,
      };
    }
    case 'guardMiddle': {
      const sway = Math.sin(t * 1.1) * 0.012;
      const grip = V(-0.005 + sway, 1.0 + 0.008 * breath, 0.36);
      return {
        hips: V(0.0, 0.83 + 0.006 * breath, 0.02 + sway),
        hipsTurn: E(0.06, -0.38, 0),
        spine: E(0.08, 0.14, 0),
        chest: E(0.03 - 0.015 * breath, 0.16, 0),
        head: E(-0.12, 0.08, 0),
        ...twoHands(grip, V(-0.3 + sway, 0.74, 0.62), V(-0.55, -0.6, 0.5)),
        footL: { p: V(0.19, 0.085, -0.34), yaw: 0.42, pitch: 0 },
        footR: { p: V(-0.13, 0.085, 0.34), yaw: -0.02, pitch: 0 },
        sheath: SHEATH,
      };
    }
    case 'guardHigh': {
      const sway = Math.sin(t * 1.0 + 1) * 0.012;
      const grip = V(-0.03 + sway, 1.72 + 0.008 * breath, 0.13);
      return {
        hips: V(0.0, 0.86 + 0.006 * breath, 0.0),
        hipsTurn: E(0.03, 0.4, 0),
        spine: E(0.02, -0.12, 0),
        chest: E(-0.06, -0.2, 0),
        head: E(0.02, -0.06, 0),
        ...twoHands(grip, V(-0.12, 0.72, -0.62), V(0, 0.62, 0.72)),
        footL: { p: V(0.13, 0.085, 0.3), yaw: 0.04, pitch: 0 },
        footR: { p: V(-0.18, 0.085, -0.3), yaw: -0.5, pitch: 0 },
        sheath: SHEATH,
      };
    }
    case 'sabreReady': {
      const sway = Math.sin(t * 1.25) * 0.02;
      const grip = V(-0.42, 1.36 + 0.01 * breath, 0.16 + sway);
      const along = V(0.5 + sway, 0.84, -0.12);
      return {
        hips: V(0.0, 0.84 + 0.007 * breath, 0.0),
        hipsTurn: E(0.05, 0.42, 0),
        spine: E(0.09, -0.1, 0),
        chest: E(0.04 - 0.015 * breath, -0.12, 0),
        head: E(-0.1, -0.14, 0),
        handL: { p: V(0.3 + sway, 1.13, 0.4), grip: V(-0.3, 0.9, 0.2), pole: V(0.8, -0.7, 0) },
        handR: { p: grip.clone().add(V(0.02, -0.02, -0.07)), grip: along.clone().normalize(), pole: V(-0.9, -0.6, -0.4) },
        footL: { p: V(0.31, 0.085, 0.27), yaw: 0.3, pitch: 0 },
        footR: { p: V(-0.36, 0.085, -0.2), yaw: -0.75, pitch: 0 },
        weapon: bladeFrame(grip, along, V(-0.8, 0.5, 0.45)),
        sheath: SHEATH,
      };
    }
  }
}
