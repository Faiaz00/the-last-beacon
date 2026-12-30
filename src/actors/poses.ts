import * as THREE from 'three';
import type { Guard } from '../content/movement';
import { clamp, lerp, smooth } from '../core/math';
import type { Arms } from '../content/weapons';
import { BACK, BRACE, DAGGER_BELT, REST, STICK_BELT, type Pose } from './skeleton';

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Frame for a blade: y along the blade, z toward its edge. */
export function bladeFrame(grip: THREE.Vector3, along: THREE.Vector3, edge: THREE.Vector3): THREE.Matrix4 {
  const y = along.clone().normalize();
  const z = edge.clone().addScaledVector(y, -edge.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(grip);
}

export interface Blade { grip: THREE.Vector3; along: THREE.Vector3; edge: THREE.Vector3 }
export interface HandKey { p: THREE.Vector3; grip: THREE.Vector3; pole: THREE.Vector3 }
export interface FootKey { p: THREE.Vector3; yaw: number; pitch: number }

/** The sheath in hip space: hung on the left, edge down, tip behind. */
const SHEATH: Blade = { grip: V(0.225, 0.035, 0.16), along: V(0.06, -0.24, -1), edge: V(0, -1, 0) };
const DAGGERS: Blade = { grip: DAGGER_BELT.grip.clone().multiply(V(-1, 1, 1)), along: DAGGER_BELT.along.clone().multiply(V(-1, 1, 1)), edge: V(0, -1, 0.3) };
const STICKS: Blade = { grip: STICK_BELT.grip, along: STICK_BELT.along, edge: V(0, -1, 0.3) };
/** What a raised bow turns around when he aims up or down. */
const SIGHT = V(0, 1.4, 0);
const ASIDE = V(1, 0, 0);
const SHEATH_FRAME = bladeFrame(SHEATH.grip, SHEATH.along, SHEATH.edge);

/** One complete body shape made of plain numbers, so any two can be blended. Turns are x, y, z angles. */
export interface Key {
  hips: THREE.Vector3;
  turn: THREE.Vector3;
  spine: THREE.Vector3;
  chest: THREE.Vector3;
  head: THREE.Vector3;
  handL: HandKey;
  handR: HandKey;
  /** Where the feet belong. While walking the footwork decides instead. */
  footL: FootKey;
  footR: FootKey;
  /** null while the main weapon hangs at the hip. */
  blade: Blade | null;
  /** Which weapon that is. */
  arms?: Arms;
  /** What the right hand has of an arrow and a string, 0 to 1. */
  nock?: number;
  /** Rotation of the whole body around the hips, for rolls. */
  spin: number;
}

/** What a stance needs to know to stay alive. */
export interface Life {
  arms?: Arms;
  t: number;
  gust: number;
  /** Left foot lands at 0, right foot at 0.5. */
  phase: number;
  /** Arm swing, -1 to 1. Positive when the left leg leads. */
  wave: number;
  /** 0 standing, 1 walking, 2 running. */
  pace: number;
  /** Movement direction in body space. */
  goX: number;
  goZ: number;
  /** What he does with a bow just now. */
  bow?: Archery;
}
/** Raised 0 to 1, pulled 0 to 1, how much of an arrow is on the string, and how far up it points in radians. */
export interface Archery { up: number; pull: number; load: number; pitch: number }

export type PoseName =
  | 'stand' | 'lowered' | 'guardMiddle' | 'guardHigh' | 'guardLow' | 'sabreReady' | 'travel' | 'travelArmed' | 'crouch' | 'crouchArmed' | 'balance' | 'block'
  | 'spear' | 'shield' | 'archer' | 'brute' | 'thrower' | 'twin' | 'proud' | 'heavy' | 'plain' | 'small' | 'folded' | 'staff' | 'sweep' | 'pray' | 'bound'
  | 'sabreCover' | 'spearReady' | 'spearCover' | 'daggerReady' | 'daggerCover' | 'chuckReady' | 'chuckCover' | 'clubReady' | 'bruteCover' | 'bowReady' | 'bowAim';

const hand = (p: THREE.Vector3, grip: THREE.Vector3, pole: THREE.Vector3): HandKey => ({ p, grip, pole });
const foot = (x: number, z: number, yaw: number): FootKey => ({ p: V(x, 0.085, z), yaw, pitch: 0 });

/** Both hands on a long grip. */
export function twoHands(grip: THREE.Vector3, along: THREE.Vector3, edge: THREE.Vector3, apart = 0.155): Pick<Key, 'handL' | 'handR' | 'blade'> {
  const y = along.clone().normalize();
  return {
    blade: { grip, along: y, edge },
    handR: hand(grip.clone().addScaledVector(y, 0.045).add(V(-0.075, 0.03, -0.06)), y.clone(), V(-0.75, -0.65, -0.3)),
    handL: hand(grip.clone().addScaledVector(y, 0.045 - apart).add(V(0.07, 0.02, -0.06)), y.clone(), V(0.75, -0.65, -0.3)),
  };
}

/** The left hand resting on the sheath. */
const onSheath = (up = 0): HandKey => hand(V(0.255, 0.985 + up, 0.2), V(0.02, 0.15, 1), V(1, -0.2, -0.75));

const UP = V(0, 1, 0);
/** The long bow, held low with an arrow on the string, or raised and pulled along the line he looks. */
function archery(k: Key, breath: number, b: Archery, raised: boolean): Key {
  const { pull, load } = b;
  const pitch = raised ? b.pitch : 0;
  k.hips.set(0, (raised ? 0.885 : 0.87) + 0.004 * breath, raised ? -0.03 : 0);
  k.turn.set(0.02, raised ? -0.62 : -0.5, 0);
  k.spine.set(0.03 - pitch * 0.35, raised ? -0.24 : -0.12, 0);
  k.chest.set(-0.03 - 0.012 * breath - pitch * 0.35, raised ? -0.34 : -0.1, 0);
  k.head.set(-0.02 - pitch * 0.2, raised ? 1.08 : 0.62, raised ? -0.06 : 0);
  const about = (p: THREE.Vector3): THREE.Vector3 => p.sub(SIGHT).applyAxisAngle(ASIDE, -pitch).add(SIGHT);
  const grip = raised ? about(V(0.05, 1.45 + 0.003 * breath, 0.69)) : V(0.27, 1.02 + 0.006 * breath, 0.42);
  const along = (raised ? V(-0.13, 1, 0) : V(-0.62, 0.74, 0.12)).normalize();
  const edge = raised ? V(0.02, 0, 1) : V(0.18, -0.12, 1).normalize();
  if (raised) [along, edge].forEach((d) => d.applyAxisAngle(ASIDE, -pitch));
  k.handL = hand(grip.clone().add(raised ? about(V(0, 1.38, -0.07)).sub(about(V(0, 1.4, 0))) : V(0.02, 0.05, -0.06)), along, raised ? V(0.8, -0.7, 0) : V(0.8, -0.5, -0.4));
  // Where the fingers are with the string between them, and where they are without.
  const string = grip.clone().addScaledVector(edge, -BRACE).addScaledVector(along, 0.02);
  const back = raised ? 0.53 * pull : 0;
  const pinch = string.addScaledVector(edge, -back).addScaledVector(UP, 0.03 * pull);
  const from = raised ? V(-0.24 * (1 - pull * 0.6), -0.03, -1 + pull * 0.05).applyAxisAngle(ASIDE, -pitch) : V(-0.7, 0.1, -0.7);
  const wrist = pinch.clone().addScaledVector(from.normalize(), 0.1);
  const pole = raised ? V(-0.75, 0.15 + 0.25 * pull, -0.9) : V(-0.8, -0.4, -0.7);
  // The next arrow comes over the right shoulder.
  const quiver = V(-0.2, 1.6, -0.12);
  const free = raised ? V(-0.24, 1.44, -0.08) : V(-0.3, 1.05, 0.2);
  const [there, home] = [smooth(0, 0.45, load), smooth(0.5, 1, load)];
  const p = home > 0 ? quiver.clone().lerp(wrist, home).add(V(-0.12 * Math.sin(Math.PI * home), 0.02, 0)) : free.lerp(quiver, there);
  k.handR = hand(p, V(0.2, 0.75, 0.4), pole.lerp(V(-1, 0.6, 0.1), Math.sin(Math.PI * Math.min(1, load))));
  k.nock = load < 0.5 ? 0 : 0.35 + 0.65 * smooth(0.55, 1, load);
  k.footL = foot(0.12, 0.27, -0.2);
  k.footR = foot(-0.15, -0.25, -1.2);
  k.blade = { grip, along, edge };
  return k;
}

/** Stances breathe: every one of them moves a little all the time. */
export function stance(name: PoseName, o: Life): Key {
  const { t, gust } = o;
  const breath = Math.sin(t * 1.75);
  const shift = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.71 + 1) * 0.4;
  const look = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.83 + 2) * 0.25;
  const stand = (): Key => ({
    hips: V(0.012 * shift, 0.935 + 0.004 * breath, -0.01),
    turn: V(0.02, 0.1 + 0.02 * shift, 0.012 * shift),
    spine: V(0.03 + 0.012 * breath, 0.02, -0.012 * shift),
    chest: V(-0.02 - 0.02 * breath + 0.02 * gust, -0.05 + 0.02 * shift, 0),
    head: V(0.04 + 0.01 * breath, 0.12 * look, 0.01 * shift),
    handL: onSheath(0.004 * breath),
    handR: hand(V(-0.35, 0.86 + 0.006 * breath, 0.045 + 0.01 * shift), V(0.12, 0, 1), V(-0.5, 0, -1)),
    footL: foot(0.165, 0.13, 0.28),
    footR: foot(-0.16, -0.09, -0.34),
    blade: null,
    arms: o.arms,
    spin: 0,
  });
  /** Empty hands hanging. */
  const hang = (): Pick<Key, 'handL' | 'handR'> => ({
    handL: hand(V(0.33, 0.88 + 0.006 * breath, 0.06 - 0.01 * shift), V(-0.12, 0, 1), V(0.5, 0, -1)),
    handR: hand(V(-0.33, 0.88 + 0.006 * breath, 0.05 + 0.01 * shift), V(0.12, 0, 1), V(-0.5, 0, -1)),
  });
  switch (name) {
    case 'stand': return stand();
    case 'lowered': {
      const along = V(-0.32, -0.62, 0.62).normalize();
      const grip = V(-0.34, 0.84 + 0.006 * breath, 0.16);
      return {
        ...stand(),
        hips: V(0.01 * shift, 0.91 + 0.004 * breath, 0),
        turn: V(0.03, -0.12, 0),
        spine: V(0.05 + 0.012 * breath, 0.04, 0),
        chest: V(-0.01 - 0.02 * breath + 0.03 * gust, 0.05, 0),
        head: V(0.01 * breath, 0.06 * look, 0),
        handL: hand(V(0.37, 0.9 + 0.006 * breath, 0.05), V(0.1, 0, 1), V(0.6, 0, -1)),
        handR: hand(grip.clone().add(V(0.0, 0.055, -0.02)), along, V(-0.7, 0.1, -1)),
        footL: foot(0.215, 0.16, 0.22),
        footR: foot(-0.215, -0.13, -0.4),
        blade: { grip, along, edge: V(-0.5, -0.6, -0.3) },
      };
    }
    case 'guardMiddle': {
      const sway = Math.sin(t * 1.1) * 0.012;
      return {
        ...stand(),
        hips: V(0.0, 0.83 + 0.006 * breath, 0.02 + sway),
        turn: V(0.06, -0.38, 0),
        spine: V(0.08, 0.14, 0),
        chest: V(0.03 - 0.015 * breath, 0.16, 0),
        head: V(-0.12, 0.08, 0),
        ...twoHands(V(-0.005 + sway, 1.0 + 0.008 * breath, 0.36), V(-0.3 + sway, 0.74, 0.62), V(-0.55, -0.6, 0.5)),
        footL: foot(0.19, -0.34, 0.42),
        footR: foot(-0.13, 0.34, -0.02),
      };
    }
    case 'guardHigh': {
      const sway = Math.sin(t * 1.0 + 1) * 0.012;
      const k: Key = {
        ...stand(),
        hips: V(0.0, 0.86 + 0.006 * breath, 0.0),
        turn: V(0.03, 0.4, 0),
        spine: V(0.02, -0.12, 0),
        chest: V(-0.06, -0.2, 0),
        head: V(0.02, -0.06, 0),
        ...twoHands(V(-0.03 + sway, 1.72 + 0.008 * breath, 0.13), V(-0.12, 0.72, -0.62), V(0, 0.62, 0.72)),
        footL: foot(0.13, 0.3, 0.04),
        footR: foot(-0.18, -0.3, -0.5),
      };
      // Elbows open to the sides, so they do not flip over on the way up.
      k.handR.pole.set(-1, -0.25, 0.25);
      k.handL.pole.set(1, -0.25, 0.25);
      return k;
    }
    case 'guardLow': {
      // Weight low and back, blade trailing beside the right leg with its edge up.
      const sway = Math.sin(t * 0.9 + 2) * 0.012;
      return {
        ...stand(),
        hips: V(-0.02, 0.77 + 0.006 * breath, -0.04),
        turn: V(0.1, -0.62, 0),
        spine: V(0.14, -0.1, 0.03),
        chest: V(0.08 - 0.015 * breath, -0.14, 0),
        head: V(-0.2, 0.62, 0),
        ...twoHands(V(-0.24, 0.8 + 0.008 * breath, 0.14 + sway), V(-0.34, -0.42, 0.84), V(-0.2, 0.85, 0.4)),
        footL: foot(0.2, 0.36, 0.12),
        footR: foot(-0.24, -0.36, -0.95),
      };
    }
    case 'block': {
      return {
        ...stand(),
        hips: V(0.0, 0.8 + 0.004 * breath, -0.05),
        turn: V(0.02, -0.34, 0),
        spine: V(0.06, 0.12, 0),
        chest: V(-0.02, 0.2, 0),
        head: V(-0.06, 0.06, 0),
        ...twoHands(V(-0.24, 1.34 + 0.005 * breath, 0.4), V(0.86, 0.42, 0.1), V(0.1, 0.4, 0.9)),
        footL: foot(0.2, -0.36, 0.5),
        footR: foot(-0.14, 0.32, 0),
      };
    }
    case 'sabreReady': {
      const sway = Math.sin(t * 1.25) * 0.02;
      const grip = V(-0.42, 1.36 + 0.01 * breath, 0.16 + sway);
      const along = V(0.5 + sway, 0.84, -0.12).normalize();
      return {
        ...stand(),
        hips: V(0.0, 0.84 + 0.007 * breath, 0.0),
        turn: V(0.05, 0.42, 0),
        spine: V(0.09, -0.1, 0),
        chest: V(0.04 - 0.015 * breath, -0.12, 0),
        head: V(-0.1, -0.14, 0),
        handL: hand(V(0.3 + sway, 1.13, 0.4), V(-0.3, 0.9, 0.2), V(0.8, -0.7, 0)),
        handR: hand(grip.clone().add(V(0.02, -0.02, -0.07)), along, V(-0.9, -0.6, -0.4)),
        footL: foot(0.31, 0.27, 0.3),
        footR: foot(-0.36, -0.2, -0.75),
        blade: { grip, along, edge: V(-0.8, 0.5, 0.45) },
      };
    }
    case 'travel':
    case 'travelArmed': {
      // Walking and running. The arm opposite the leading leg swings forward.
      const r = clamp(o.pace - 1, 0, 1);
      const w = o.wave * clamp(o.pace, 0, 1);
      const k = stand();
      k.hips.set(0, lerp(0.915, 0.87, r), 0);
      k.turn.set(lerp(0.03, 0.12, r), -0.14 * w * (1 + r * 0.4), 0);
      k.spine.set(lerp(0.04, 0.14, r), 0.08 * w, 0);
      k.chest.set(lerp(0.0, 0.08, r) - 0.015 * breath, 0.17 * w * (1 + r * 0.5), 0);
      k.head.set(lerp(0.0, -0.22, r), -0.1 * w + 0.05 * look * (1 - r), 0);
      k.footL = foot(lerp(0.12, 0.085, r), 0, lerp(0.1, 0.03, r));
      k.footR = foot(lerp(-0.12, -0.085, r), 0, lerp(-0.1, -0.03, r));
      const swing = w * lerp(0.42, 0.95, r);
      const reach = lerp(0.56, 0.4, r);
      k.handR = hand(V(-0.33 + 0.05 * w * r, 1.42 - Math.cos(swing) * reach + r * 0.02, Math.sin(swing) * reach + lerp(0.05, 0.1, r)), V(0.12, lerp(0, 0.9, r), 1), V(-0.4, 0.05, -1));
      if (name === 'travel') {
        k.handL = hand(V(0.262, lerp(0.985, 1.0, r), 0.2 - 0.02 * w), V(0.02, 0.15, 1), V(1, -0.1, -0.9));
        return k;
      }
      // Blade carried low behind the right hip.
      const along = V(-0.3, -0.3 + 0.05 * w, lerp(-0.55, -0.9, r)).normalize();
      const grip = V(-0.33, lerp(0.9, 0.98, r) + 0.015 * w, lerp(0.02, 0.06, r) + 0.06 * w);
      k.handR = hand(grip.clone().add(V(0.01, 0.05, 0.0)), along, V(-0.8, 0.2, -0.7));
      k.handL = hand(V(0.33, 1.42 - Math.cos(swing) * reach, -Math.sin(swing) * reach + lerp(0.05, 0.12, r)), V(-0.12, lerp(0, 0.9, r), 1), V(0.4, 0.05, -1));
      k.blade = { grip, along, edge: V(-0.4, -0.8, 0.2) };
      return k;
    }
    case 'crouch':
    case 'crouchArmed': {
      const w = o.wave * clamp(o.pace, 0, 1);
      const k = stand();
      k.hips.set(0.01 * shift, 0.6 + 0.006 * breath, -0.06);
      k.turn.set(0.34, 0.12 - 0.1 * w, 0);
      k.spine.set(0.3, -0.04, 0);
      k.chest.set(0.14 - 0.015 * breath, 0.02 + 0.08 * w, 0);
      k.head.set(-0.62, 0.14 * look, 0);
      k.handL = hand(V(0.27, 0.72, 0.16), V(0.02, 0.15, 1), V(1, 0.1, -0.7));
      k.handR = hand(V(-0.27, 0.62 + 0.01 * breath, 0.36 + 0.1 * w), V(0.4, 0.2, 1), V(-0.9, 0, -0.5));
      k.footL = foot(0.17, 0.2, 0.2);
      k.footR = foot(-0.19, -0.2, -0.3);
      if (name === 'crouchArmed') {
        const along = V(-0.2, -0.1, -1).normalize();
        const grip = V(-0.36, 0.66, 0.08 + 0.04 * w);
        k.handR = hand(grip.clone().add(V(0.01, 0.05, 0)), along, V(-0.9, 0.3, -0.4));
        k.handL = hand(V(0.3, 0.62, 0.36 - 0.08 * w), V(-0.4, 0.2, 1), V(0.9, 0, -0.5));
        k.blade = { grip, along, edge: V(-0.2, -1, 0) };
      }
      return k;
    }
    case 'balance': {
      const wob = Math.sin(t * 2.3) * 0.5 + Math.sin(t * 3.7 + 1) * 0.3;
      const k = stand();
      k.hips.set(0.015 * wob, 0.87 + 0.004 * breath, 0);
      k.turn.set(0.04, 0.2, 0.05 * wob);
      k.spine.set(0.05, 0, -0.07 * wob);
      k.chest.set(0, -0.15, -0.04 * wob);
      k.head.set(0.22, 0, 0.03 * wob);
      k.handL = hand(V(0.68, 1.33 + 0.09 * wob, 0.05), V(0, 0, 1), V(0.2, -1, -0.3));
      k.handR = hand(V(-0.68, 1.33 - 0.09 * wob, 0.02), V(0, 0, 1), V(-0.2, -1, -0.3));
      k.footL = foot(0.03, 0.17, 0.12);
      k.footR = foot(-0.03, -0.17, -0.3);
      return k;
    }
    case 'sabreCover': {
      const k = stand();
      const grip = V(-0.3, 1.3 + 0.006 * breath, 0.38);
      const along = V(0.72, 0.66, 0.16).normalize();
      k.hips.set(0, 0.8, -0.06);
      k.turn.set(0.04, 0.3, 0);
      k.spine.set(0.1, -0.05, 0);
      k.chest.set(0.02, -0.05, 0);
      k.head.set(-0.04, -0.2, 0);
      k.handR = hand(grip.clone().add(V(-0.02, -0.03, -0.07)), along, V(-0.9, -0.6, -0.3));
      k.handL = hand(V(0.14, 1.42, 0.42), V(-0.6, 0.6, 0.2), V(0.9, -0.6, 0));
      k.footL = foot(0.24, 0.3, 0.2);
      k.footR = foot(-0.28, -0.26, -0.75);
      k.blade = { grip, along, edge: V(-0.2, 0.3, 0.9) };
      return k;
    }
    case 'daggerReady':
    case 'daggerCover': {
      // Low and narrow, one point forward, one back at the ribs. Covering crosses both in front of the face.
      const k = stand();
      const cover = name === 'daggerCover';
      const sway = Math.sin(t * 1.7) * 0.018;
      const grip = cover ? V(-0.06, 1.38 + 0.004 * breath, 0.42) : V(-0.27, 1.12 + 0.008 * breath, 0.2 + sway);
      const along = (cover ? V(0.62, 0.72, 0.1) : V(0.16, 0.24, 1)).normalize();
      const other = cover ? V(-0.62, 0.72, 0.14) : V(-0.26, 0.42, 1);
      k.hips.set(sway, cover ? 0.77 : 0.79 + 0.007 * breath, 0.01);
      k.turn.set(0.1, cover ? -0.08 : -0.36, 0);
      k.spine.set(0.14, 0.02, 0);
      k.chest.set(0.08 - 0.015 * breath, 0.02, 0);
      k.head.set(-0.22, cover ? 0.04 : 0.28, 0);
      k.handR = hand(grip.clone().add(V(-0.02, 0.0, -0.07)), along, V(-0.9, -0.6, -0.4));
      k.handL = hand(cover ? V(0.08, 1.34, 0.37) : V(0.17, 1.3 + 0.008 * breath, 0.42 - sway), other.normalize(), V(0.9, -0.7, -0.2));
      k.footL = foot(0.17, 0.3, 0.12);
      k.footR = foot(-0.19, -0.28, -0.7);
      k.blade = { grip, along, edge: cover ? V(0.1, 0.1, 1) : V(0, -1, 0.2) };
      return k;
    }
    case 'chuckReady':
    case 'chuckCover': {
      // One stick at the shoulder, the other hanging behind the arm. Covering pulls the chain tight across the face.
      const k = stand();
      const cover = name === 'chuckCover';
      const bounce = Math.sin(t * 2.3) * 0.012;
      const grip = cover ? V(-0.2, 1.48 + 0.004 * breath, 0.36) : V(-0.33, 1.4 + 0.01 * breath, 0.17 + bounce);
      const along = (cover ? V(0.96, 0.22, 0.08) : V(-0.1, 0.76, -0.6)).normalize();
      k.hips.set(bounce, (cover ? 0.79 : 0.82) + 0.006 * breath + bounce * 0.6, 0);
      k.turn.set(0.06, cover ? 0.0 : -0.4, 0);
      k.spine.set(0.09, 0.06, 0);
      k.chest.set(0.03 - 0.015 * breath, 0.06, 0);
      k.head.set(-0.12, cover ? 0 : 0.26, 0);
      k.handR = hand(grip.clone().add(V(-0.01, -0.04, -0.06)), along, V(-0.9, -0.7, -0.3));
      k.handL = hand(cover ? V(0.26, 1.42, 0.34) : V(0.18, 1.26 + 0.008 * breath, 0.42), cover ? V(-0.9, 0.3, 0.1) : V(-0.35, 0.8, 0.4), V(0.9, -0.7, -0.1));
      k.footL = foot(0.17, 0.27, 0.15);
      k.footR = foot(-0.19, -0.27, -0.7);
      k.blade = { grip, along, edge: V(0, 0.3, 1) };
      return k;
    }
    case 'clubReady': {
      // The iron rests on his shoulder and both fists are at the grip, feet wide under the weight.
      const k = stand();
      const heave = 0.012 * breath;
      const grip = V(-0.2, 1.2 + heave, 0.2);
      const along = V(-0.3, 0.72, -0.62).normalize();
      k.hips.set(0.012 * shift, 0.81 + 0.006 * breath, 0);
      k.turn.set(0.08, -0.34, 0);
      k.spine.set(0.1, 0.02, 0);
      k.chest.set(0.05 - 0.015 * breath, 0.02, 0);
      k.head.set(-0.16, 0.28, 0);
      Object.assign(k, twoHands(grip, along, V(0, 0.6, 0.8)));
      k.footL = foot(0.23, 0.28, 0.2);
      k.footR = foot(-0.24, -0.26, -0.7);
      return k;
    }
    case 'bruteCover': {
      const k = stance('brute', o);
      k.hips.y -= 0.05;
      return k;
    }
    case 'spearReady':
    case 'spearCover': {
      // Point low toward the foe, back hand at the hip. Covering lifts the shaft across the body.
      const k = stand();
      const cover = name === 'spearCover';
      const sway = Math.sin(t * 1.15) * 0.02;
      const grip = cover ? V(-0.02, 1.24 + 0.006 * breath, 0.36) : V(-0.12, 1.06 + 0.008 * breath, 0.16 + sway);
      const along = (cover ? V(0.62, 0.72, 0.18) : V(0.16 + sway, 0.02, 1)).normalize();
      k.hips.set(0, cover ? 0.79 : 0.8 + 0.006 * breath, -0.04);
      k.turn.set(0.06, cover ? -0.2 : -0.46, 0);
      k.spine.set(0.08, -0.12, 0);
      k.chest.set(0.02 - 0.015 * breath, cover ? -0.06 : -0.24, 0);
      k.head.set(-0.1, cover ? 0.3 : 0.7, 0);
      const back = grip.clone().addScaledVector(along, -0.3);
      const front = grip.clone().addScaledVector(along, 0.26);
      k.handR = hand(back.add(V(-0.06, 0.03, -0.03)), along, V(-0.8, -0.3, -0.7));
      k.handL = hand(front.add(V(0.05, -0.04, -0.04)), along, V(0.8, -0.8, -0.1));
      k.footL = foot(0.17, 0.36, 0.08);
      k.footR = foot(-0.19, -0.33, -0.85);
      k.blade = { grip, along, edge: V(0, -1, 0.1) };
      return k;
    }
    case 'spear': {
      // Tall spear upright beside him, point to the sky.
      const k = stand();
      const lean = 0.03 * shift;
      const grip = V(-0.42, 1.12, 0.2);
      const along = V(-0.05 + lean, 1, 0.03).normalize();
      k.turn.y = -0.2;
      k.handR = hand(grip.clone().add(V(0.03, 0.0, -0.05)), along, V(-0.8, -0.6, -0.4));
      k.handL = hand(V(0.33, 0.9 + 0.006 * breath, 0.08), V(-0.1, 0, 1), V(0.6, 0, -1));
      k.footL = foot(0.17, 0.08, 0.3);
      k.footR = foot(-0.19, -0.06, -0.4);
      k.blade = { grip, along, edge: V(0, 0, 1) };
      return k;
    }
    case 'shield': {
      const k = stand();
      const grip = V(-0.42, 1.02 + 0.008 * breath, 0.22);
      const along = V(-0.12, 0.72, 0.55).normalize();
      k.hips.set(0, 0.69 + 0.006 * breath, -0.05);
      k.turn.set(0.14, -0.5, 0);
      k.spine.set(0.14, 0.12, 0);
      k.chest.set(0.05, 0.16, 0);
      k.head.set(-0.22, 0.2, 0);
      k.handL = hand(V(-0.02, 1.05 + 0.008 * breath, 0.45), V(0, 1, 0), V(1, -0.35, 0.2));
      k.handR = hand(grip.clone().add(V(0.02, 0.0, -0.06)), along, V(-0.9, -0.5, -0.5));
      k.footL = foot(0.27, 0.34, 0.2);
      k.footR = foot(-0.31, -0.28, -0.7);
      k.blade = { grip, along, edge: V(-0.2, -0.4, 0.7) };
      return k;
    }
    case 'archer': {
      // The bow is in his left hand, whatever else he may own.
      // Half-turned, bow forward in the left hand, arrow hand at the string.
      const k = stand();
      const sway = Math.sin(t * 0.9) * 0.012;
      k.hips.set(0, 0.89 + 0.005 * breath, 0);
      k.turn.set(0.02, -0.85, 0);
      k.spine.set(0.03, -0.1, 0);
      k.chest.set(-0.02, -0.1, 0);
      k.head.set(-0.02, 0.95, 0);
      const grip = V(0.18, 1.12 + sway, 0.56);
      const along = V(-0.24, 0.95, 0.14).normalize();
      k.handL = hand(grip.clone(), along, V(0.7, -0.7, -0.1));
      k.handR = hand(V(0.05, 1.12 + sway, 0.31), V(0.3, 0.6, 0.5), V(-0.8, -0.3, -0.7));
      k.nock = 1;
      k.footL = foot(0.14, 0.26, -0.25);
      k.footR = foot(-0.16, -0.26, -1.25);
      k.blade = { grip, along, edge: V(0.1, -0.12, 1) };
      return k;
    }
    case 'bowReady':
    case 'bowAim': {
      const b = o.bow ?? { up: name === 'bowAim' ? 1 : 0, pull: name === 'bowAim' ? 1 : 0, load: 1, pitch: 0 };
      return mixKey(archery(stand(), breath, b, false), archery(stand(), breath, b, true), b.up * b.up * (3 - 2 * b.up));
    }
    case 'brute': {
      const k = stand();
      const heave = 0.02 * breath;
      const grip = V(-0.3, 1.28 + heave, 0.26);
      const along = V(-0.42, 0.55, -0.72).normalize();
      k.hips.set(0.02 * shift, 0.85 + 0.008 * breath, 0);
      k.turn.set(0.06, 0.15, 0.02 * shift);
      k.spine.set(0.14 + 0.02 * breath, 0, 0);
      k.chest.set(0.12 - 0.03 * breath, -0.08, 0);
      k.head.set(-0.22, 0.12 * look, 0);
      k.handR = hand(grip.clone().add(V(0.0, 0.03, -0.02)), along, V(-0.9, -0.5, 0));
      k.handL = hand(V(0.46, 0.86 + heave, 0.14), V(-0.3, 0, 1), V(0.9, 0.1, -0.7));
      k.footL = foot(0.29, 0.14, 0.45);
      k.footR = foot(-0.29, -0.1, -0.5);
      k.blade = { grip, along, edge: V(0, 0.8, 0.6) };
      return k;
    }
    case 'thrower': {
      const k = stand();
      k.hips.set(0.01 * shift, 0.86 + 0.005 * breath, 0);
      k.turn.set(0.1, 0.35, 0);
      k.spine.set(0.12, -0.05, 0);
      k.head.set(-0.14, -0.22 + 0.1 * look, 0);
      const grip = V(-0.34, 1.42 + 0.012 * breath, 0.2);
      k.handR = hand(grip.clone().add(V(0.0, -0.05, -0.03)), V(0.1, 1, 0), V(-0.9, -0.8, 0));
      k.handL = hand(V(0.26, 0.95, 0.3), V(-0.4, 0, 1), V(0.9, -0.2, -0.6));
      k.footL = foot(0.24, 0.24, 0.2);
      k.footR = foot(-0.24, -0.2, -0.6);
      k.blade = { grip, along: V(0, 1, 0), edge: V(0, 0, 1) };
      return k;
    }
    case 'twin': {
      // Long sword forward and low, short sword over the head.
      const k = stand();
      const sway = Math.sin(t * 1.05) * 0.014;
      const grip = V(-0.38, 1.0 + 0.008 * breath, 0.32 + sway);
      const along = V(-0.24, 0.12, 0.95).normalize();
      k.hips.set(0, 0.83 + 0.006 * breath, 0);
      k.turn.set(0.05, 0.3, 0);
      k.spine.set(0.08, -0.08, 0);
      k.chest.set(0, -0.12, 0);
      k.head.set(-0.08, -0.1, 0);
      k.handR = hand(grip.clone().add(V(0.02, 0.03, -0.07)), along, V(-0.9, -0.5, -0.4));
      k.handL = hand(V(0.38, 1.76 + 0.008 * breath, 0.1), V(-0.62, 0.42, 0.5), V(1, -0.1, 0));
      k.footL = foot(0.24, 0.3, 0.15);
      k.footR = foot(-0.26, -0.28, -0.6);
      k.blade = { grip, along, edge: V(-0.2, -0.95, 0.1) };
      return k;
    }
    case 'proud': {
      // Very straight, feet together, one hand on the hilt.
      const k = stand();
      k.hips.set(0, 0.952 + 0.003 * breath, 0);
      k.turn.set(-0.01, 0, 0);
      k.spine.set(-0.02, 0, 0);
      k.chest.set(-0.05 - 0.012 * breath, 0, 0);
      k.head.set(0.03, 0.05 * look, 0);
      k.handR = hand(V(-0.33, 0.87 + 0.003 * breath, 0.06), V(0.1, 0, 1), V(-0.6, 0, -1));
      k.footL = foot(0.12, 0.03, 0.2);
      k.footR = foot(-0.12, -0.02, -0.2);
      return k;
    }
    case 'heavy': {
      // Hands folded behind, as if the ground were already his.
      const k = stand();
      k.hips.set(0.008 * shift, 0.945 + 0.003 * breath, 0.01);
      k.turn.set(0, -0.08, 0);
      k.chest.set(-0.06 - 0.015 * breath, 0, 0);
      k.head.set(0.08, 0.14 * look, 0);
      k.handL = hand(V(0.05, 0.96, -0.24), V(-1, 0.1, 0), V(1, 0.1, -0.3));
      k.handR = hand(V(-0.05, 0.99, -0.27), V(1, 0.1, 0), V(-1, 0.1, -0.3));
      k.footL = foot(0.15, 0.06, 0.32);
      k.footR = foot(-0.15, -0.02, -0.32);
      return k;
    }
    case 'plain': return { ...stand(), ...hang() };
    case 'staff': {
      // Old bones: both hands on a staff in front, and the weight on it.
      const k = stand();
      const grip = V(-0.06, 1.12 + 0.004 * breath, 0.36);
      const along = V(0.03 + 0.012 * shift, 1, -0.05).normalize();
      k.hips.set(0.012 * shift, 0.915, -0.03);
      k.spine.x = 0.16 + 0.012 * breath;
      k.chest.set(0.1 - 0.02 * breath, 0, 0);
      k.head.set(-0.16, 0.16 * look, 0.02 * shift);
      return { ...k, ...twoHands(grip, along, V(0, 0, 1), 0.11), footL: foot(0.12, 0.05, 0.3), footR: foot(-0.14, -0.04, -0.35) };
    }
    case 'sweep': {
      // The broom goes from side to side, a little further each time.
      const k = stand();
      const way = Math.sin(t * 1.9);
      const grip = V(-0.06 - 0.05 * way, 1.02, 0.3);
      const along = V(-0.12 - 0.34 * way, -1, 0.42).normalize();
      k.hips.set(0.02 * way, 0.915, 0);
      k.turn.y = -0.12 * way;
      k.spine.x = 0.16;
      k.chest.set(0.08, -0.14 * way, 0);
      k.head.set(0.12, 0.05 * look, 0);
      return { ...k, ...twoHands(grip, along, V(1, 0, 0), 0.34), footL: foot(0.15, 0.1, 0.2), footR: foot(-0.16, -0.1, -0.3) };
    }
    case 'pray': {
      const k = stand();
      k.turn.y = 0;
      k.chest.x = 0.03 - 0.02 * breath;
      k.head.set(0.16 + 0.02 * breath, 0.05 * look, 0);
      k.handL = hand(V(0.03, 1.24 + 0.006 * breath, 0.27), V(0, 1, 0.25), V(0.85, -0.6, -0.2));
      k.handR = hand(V(-0.03, 1.24 + 0.006 * breath, 0.27), V(0, 1, 0.25), V(-0.85, -0.6, -0.2));
      k.footL = foot(0.09, 0, 0.12);
      k.footR = foot(-0.09, 0, -0.12);
      return k;
    }
    case 'bound': {
      // Wrists together, head down, too proud to sit.
      const k = stand();
      k.hips.set(0.02 * shift, 0.92, 0);
      k.turn.y = 0.04 * shift;
      k.spine.x = 0.09 + 0.014 * breath;
      k.chest.x = 0.06 - 0.03 * breath;
      k.head.set(0.24 - 0.1 * Math.max(0, look), 0.2 * look, 0.03 * shift);
      k.handL = hand(V(0.055, 0.98 + 0.006 * breath, 0.25), V(-0.3, -0.1, 1), V(0.9, -0.3, -0.5));
      k.handR = hand(V(-0.055, 0.98 + 0.006 * breath, 0.25), V(0.3, -0.1, 1), V(-0.9, -0.3, -0.5));
      k.footL = foot(0.13, 0.04, 0.2);
      k.footR = foot(-0.13, -0.05, -0.25);
      return k;
    }
    case 'small': {
      // Always about to run: weight on her toes, one hand on the strap.
      const k = { ...stand(), ...hang() };
      const quick = Math.sin(t * 2.1) * 0.5 + Math.sin(t * 3.3) * 0.3;
      k.hips.set(0.02 * quick, 0.93, 0.01);
      k.head.set(-0.08, 0.35 * look, 0.04 * quick);
      k.handL = hand(V(0.12, 1.2 + 0.006 * breath, 0.2), V(-0.5, 0.6, 0.2), V(0.9, -0.7, 0));
      k.footL = foot(0.1, 0.08, 0.15);
      k.footR = foot(-0.12, -0.06, -0.2);
      return k;
    }
    case 'folded': {
      const k = stand();
      k.turn.y = -0.12;
      k.head.y = 0.1 * look;
      k.handL = hand(V(-0.1, 1.2 - 0.004 * breath, 0.24), V(-0.4, 0.4, 0.4), V(0.9, -0.5, 0));
      k.handR = hand(V(0.1, 1.17 - 0.004 * breath, 0.27), V(0.4, 0.4, 0.4), V(-0.9, -0.5, 0));
      return k;
    }
  }
}

const mixV = (a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 => a.clone().lerp(b, t);
const mixHand = (a: HandKey, b: HandKey, t: number): HandKey => ({ p: mixV(a.p, b.p, t), grip: mixDir(a.grip, b.grip, t), pole: mixV(a.pole, b.pole, t) });
const mixFoot = (a: FootKey, b: FootKey, t: number): FootKey => ({ p: mixV(a.p, b.p, t), yaw: lerp(a.yaw, b.yaw, t), pitch: lerp(a.pitch, b.pitch, t) });

/** Blends two directions along the arc between them, so blades swing instead of shrinking through the middle. */
export function mixDir(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  const q = new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
  return a.clone().normalize().applyQuaternion(new THREE.Quaternion().slerp(q, t));
}

/** Where the blade is while it hangs in its sheath. */
export function sheathed(k: Pick<Key, 'hips' | 'turn' | 'arms'> & Partial<Pick<Key, 'spine' | 'chest'>>): Blade {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k.turn.x, k.turn.y, k.turn.z)).setPosition(k.hips);
  const back = BACK[k.arms ?? 'sword'];
  if (back) {
    // Over the bent trunk to the back.
    const at = (v: THREE.Vector3 | undefined, up: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(v?.x, v?.y, v?.z)).setPosition(up);
    m.multiply(at(k.spine, REST.spine.clone().sub(REST.hips))).multiply(at(k.chest, REST.chest.clone().sub(REST.spine)));
    return { grip: back.grip.clone().applyMatrix4(m), along: back.along.clone().transformDirection(m), edge: back.edge.clone().transformDirection(m) };
  }
  const b = k.arms === 'daggers' ? DAGGERS : k.arms === 'nunchucks' ? STICKS : SHEATH;
  return { grip: b.grip.clone().applyMatrix4(m), along: b.along.clone().transformDirection(m), edge: b.edge.clone().transformDirection(m) };
}

export function mixKey(a: Key, b: Key, t: number): Key {
  if (t <= 0) return a;
  if (t >= 1) return b;
  let blade: Blade | null = null;
  if (a.blade || b.blade) {
    const p = a.blade ?? sheathed(a);
    const q = b.blade ?? sheathed(b);
    blade = { grip: mixV(p.grip, q.grip, t), along: mixDir(p.along, q.along, t), edge: mixDir(p.edge, q.edge, t) };
  }
  return {
    hips: mixV(a.hips, b.hips, t), turn: mixV(a.turn, b.turn, t), spine: mixV(a.spine, b.spine, t), chest: mixV(a.chest, b.chest, t), head: mixV(a.head, b.head, t),
    handL: mixHand(a.handL, b.handL, t), handR: mixHand(a.handR, b.handR, t),
    footL: mixFoot(a.footL, b.footL, t), footR: mixFoot(a.footR, b.footR, t),
    blade, arms: b.arms ?? a.arms, nock: lerp(a.nock ?? 0, b.nock ?? 0, t), spin: lerp(a.spin, b.spin, t),
  };
}

/** Turns arms and bow up or down around the shoulders, to shoot at somebody higher or lower. */
export function tilt(k: Key, pitch: number): Key {
  if (Math.abs(pitch) < 1e-3 || !k.blade) return k;
  const about = (p: THREE.Vector3): THREE.Vector3 => p.clone().sub(SIGHT).applyAxisAngle(ASIDE, -pitch).add(SIGHT);
  const turned = (d: THREE.Vector3): THREE.Vector3 => d.clone().applyAxisAngle(ASIDE, -pitch);
  const hold = (h: HandKey): HandKey => ({ p: about(h.p), grip: turned(h.grip), pole: turned(h.pole) });
  const bent = (v: THREE.Vector3, by: number): THREE.Vector3 => V(v.x - pitch * by, v.y, v.z);
  return { ...k, spine: bent(k.spine, 0.35), chest: bent(k.chest, 0.35), head: bent(k.head, 0.2), handL: hold(k.handL), handR: hold(k.handR), blade: { grip: about(k.blade.grip), along: turned(k.blade.along), edge: turned(k.blade.edge) } };
}

/** Adds movement on top of a pose: the hips shift and lean, and the arms and blade go with them. */
export function carry(k: Key, shift: THREE.Vector3, lean: THREE.Vector3): Key {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean.x, lean.y, lean.z));
  const move = (p: THREE.Vector3): THREE.Vector3 => p.clone().sub(k.hips).applyQuaternion(q).add(k.hips).add(shift);
  const turn = (d: THREE.Vector3): THREE.Vector3 => d.clone().applyQuaternion(q);
  const h = (a: HandKey): HandKey => ({ p: move(a.p), grip: turn(a.grip), pole: turn(a.pole) });
  return {
    ...k, hips: k.hips.clone().add(shift), turn: k.turn.clone().add(lean), handL: h(k.handL), handR: h(k.handR),
    blade: k.blade && { grip: move(k.blade.grip), along: turn(k.blade.along), edge: turn(k.blade.edge) },
  };
}

/** Turns numbers into the pose the skeleton understands. */
export function toPose(k: Key): Pose {
  const E = (v: THREE.Vector3): THREE.Euler => new THREE.Euler(v.x, v.y, v.z);
  const blade = k.blade && bladeFrame(k.blade.grip, k.blade.along, k.blade.edge);
  const pose: Pose = {
    hips: k.hips.clone(), hipsTurn: E(k.turn), spine: E(k.spine), chest: E(k.chest), head: E(k.head),
    handL: { p: k.handL.p.clone(), grip: k.handL.grip.clone(), pole: k.handL.pole.clone() },
    handR: { p: k.handR.p.clone(), grip: k.handR.grip.clone(), pole: k.handR.pole.clone() },
    footL: { p: k.footL.p.clone(), yaw: k.footL.yaw, pitch: k.footL.pitch },
    footR: { p: k.footR.p.clone(), yaw: k.footR.yaw, pitch: k.footR.pitch },
    arms: k.arms ?? 'sword', weapon: blade, nock: k.nock ?? 0, sheath: SHEATH_FRAME,
  };
  if (Math.abs(k.spin) > 1e-4) {
    const r = new THREE.Matrix4().makeRotationX(k.spin);
    const about = (p: THREE.Vector3): void => void p.sub(k.hips).applyMatrix4(r).add(k.hips);
    pose.hipsTurn.setFromRotationMatrix(r.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(pose.hipsTurn)));
    for (const h of [pose.handL!, pose.handR!]) {
      about(h.p);
      h.grip.applyMatrix4(r);
      h.pole.applyMatrix4(r);
    }
    for (const f of [pose.footL, pose.footR]) {
      f.pole = V(Math.sin(f.yaw), 0, Math.cos(f.yaw)).applyMatrix4(r);
      about(f.p);
      f.pitch += k.spin;
    }
    if (pose.weapon) pose.weapon.premultiply(new THREE.Matrix4().makeTranslation(k.hips).multiply(r).multiply(new THREE.Matrix4().makeTranslation(-k.hips.x, -k.hips.y, -k.hips.z)));
  }
  return pose;
}

export const GUARD_POSE: Record<Guard, PoseName> = { high: 'guardHigh', middle: 'guardMiddle', low: 'guardLow' };

export const STILL: Life = { t: 0, gust: 0.4, phase: 0, wave: 0, pace: 0, goX: 0, goZ: 1 };

/** A stance on flat ground, ready for the skeleton. */
export const makePose = (name: PoseName, t: number, gust: number): Pose => toPose(stance(name, { ...STILL, t, gust }));
