import * as THREE from 'three';
import type { Arms } from '../content/weapons';

export const Bone = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  clavL: 5, armL: 6, foreL: 7, handL: 8,
  clavR: 9, armR: 10, foreR: 11, handR: 12,
  thighL: 13, shinL: 14, footL: 15,
  thighR: 16, shinR: 17, footR: 18,
  weapon: 19, sheath: 20,
} as const;
/** Weapons carried besides the first one. They hang on the body until they are in the hand. */
export const Extra = { daggerR: 21, daggerL: 22, stickA: 23, stickB: 24, bow: 25, string: 26, arrow: 27, spear: 28, great: 29, club: 30 } as const;
export type BoneName = keyof typeof Bone;
export const BONE_COUNT = 21;
/** Everything the shader can bind to, extra weapons included. */
export const SLOT_COUNT = 31;

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const mirror = (v: THREE.Vector3, s: number): THREE.Vector3 => V(v.x * s, v.y, v.z);

/** Rest positions. The body faces +z, so its left side is +x. */
export const REST = {
  hips: V(0, 0.96, 0), spine: V(0, 1.08, 0), chest: V(0, 1.26, 0), neck: V(0, 1.47, -0.005), head: V(0, 1.56, 0.0),
  shoulder: V(0.205, 1.42, 0), elbow: V(0.292, 1.145, 0), wrist: V(0.366, 0.905, 0),
  hip: V(0.1, 0.93, 0), knee: V(0.108, 0.5, 0.012), ankle: V(0.108, 0.085, -0.005),
};
export const UPPER_ARM = REST.shoulder.distanceTo(REST.elbow);
export const FOREARM = REST.elbow.distanceTo(REST.wrist);
export const THIGH = REST.hip.distanceTo(REST.knee);
export const SHIN = REST.knee.distanceTo(REST.ankle);



/** Where the extra weapons hang, in the space of the hips. */
export const DAGGER_BELT = { grip: V(0.225, 0.075, -0.02), along: V(-0.42, -0.3, -0.86) };
export const STICK_BELT = { grip: V(-0.205, 0.1, 0.09), along: V(-0.12, -1, -0.12) };
const hung = (grip: THREE.Vector3, along: THREE.Vector3): THREE.Matrix4 => {
  const y = along.clone().normalize();
  const z = V(0, -1, 0.3).addScaledVector(y, -V(0, -1, 0.3).dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(grip);
};
const STOWED: Record<number, THREE.Matrix4> = {
  [Extra.daggerR]: hung(mirror(DAGGER_BELT.grip, -1), mirror(DAGGER_BELT.along, -1)),
  [Extra.daggerL]: hung(DAGGER_BELT.grip, DAGGER_BELT.along),
  [Extra.stickA]: hung(STICK_BELT.grip, STICK_BELT.along),
  [Extra.stickB]: hung(STICK_BELT.grip.clone().add(V(-0.012, 0.09, -0.045)), STICK_BELT.along),
};

/** The bow hangs across his back, in the space of the chest: string to the body, long end over the left shoulder. */
const BOW_BACK = { grip: V(0.03, -0.02, -0.215), along: V(0.5, 0.86, -0.04), edge: V(0, -0.05, -1) };
/** What is too long for the belt. The spear stands over his right shoulder; blade and club hang from it, grip up. */
export const BACK: Partial<Record<Arms, typeof BOW_BACK>> = {
  bow: BOW_BACK,
  spear: { grip: V(0.0, -0.05, -0.245), along: V(-0.42, 0.9, -0.05), edge: V(0, -0.05, -1) },
  great: { grip: V(-0.27, 0.3, -0.235), along: V(0.52, -0.86, -0.02), edge: V(-0.86, -0.52, 0) },
  club: { grip: V(-0.27, 0.27, -0.25), along: V(0.5, -0.87, 0.02), edge: V(0, 0.05, -1) },
};
const onBack = ({ grip, along, edge }: typeof BOW_BACK): THREE.Matrix4 => {
  const y = along.clone().normalize();
  const z = edge.clone().addScaledVector(y, -edge.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(grip);
};
const ON_BACK = onBack(BOW_BACK);
const LONG = (['spear', 'great', 'club'] as const).map((arms) => ({ arms, slot: Extra[arms], at: onBack(BACK[arms]!) }));
/** How far the string is from the grip when nobody pulls it. */
export const BRACE = 0.17;

/** Rest place of a carried weapon on the belt, in the space the body is built in. */
export const beltFrame = (i: number): THREE.Matrix4 => new THREE.Matrix4().setPosition(REST.hips).multiply(STOWED[i]!);

/** Frame with y pointing from `to` back to `from`, and x as the hinge. */
function limbFrame(from: THREE.Vector3, to: THREE.Vector3, hinge: THREE.Vector3): THREE.Matrix4 {
  const y = from.clone().sub(to).normalize();
  const x = hinge.clone().addScaledVector(y, -hinge.dot(y)).normalize();
  const z = x.clone().cross(y);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(from);
}

/** Elbow or knee position for a limb of two parts. */
export function solveLimb(root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): { joint: THREE.Vector3; end: THREE.Vector3 } {
  const dir = target.clone().sub(root);
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + 0.01, a + b - 0.002);
  dir.normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { joint: root.clone().addScaledVector(dir, along).addScaledVector(side, out), end: root.clone().addScaledVector(dir, d) };
}

export interface HandTarget {
  p: THREE.Vector3;
  /** Direction the closed fist's grip points along. */
  grip: THREE.Vector3;
  /** Where the elbow wants to go. */
  pole: THREE.Vector3;
}
export interface FootTarget {
  p: THREE.Vector3;
  yaw: number;
  pitch: number;
  pole?: THREE.Vector3;
}

/** A full pose in the space of the character, before it is placed in the world. */
export interface Pose {
  hips: THREE.Vector3;
  hipsTurn: THREE.Euler;
  spine: THREE.Euler;
  chest: THREE.Euler;
  head: THREE.Euler;
  /** null lets the arm hang. */
  handL: HandTarget | null;
  handR: HandTarget | null;
  footL: FootTarget;
  footR: FootTarget;
  /** Which weapon he uses, and where it is. null keeps it on his belt. */
  arms: Arms;
  weapon: THREE.Matrix4 | null;
  /** What the right hand does with a bow: nothing at 0, an arrow in the fingers from a third on, the string between them at 1. */
  nock: number;
  sheath: THREE.Matrix4;
}

/** World matrices relative to the rest pose, ready for skinning. */
export class Skeleton {
  readonly matrices = Array.from({ length: 32 }, () => new THREE.Matrix4());
  /** World frame of each bone, for attaching ropes and effects. */
  readonly frames = Array.from({ length: SLOT_COUNT }, () => new THREE.Matrix4());
  /** The long weapon that hangs on his back. */
  back: Arms | null = null;
  private readonly restInverse: THREE.Matrix4[] = [];
  private readonly rest: THREE.Matrix4[];

  constructor() {
    const at = (v: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().setPosition(v);
    const arm = (s: number): THREE.Matrix4[] => {
      const [a, b, c] = [mirror(REST.shoulder, s), mirror(REST.elbow, s), mirror(REST.wrist, s)];
      const x = V(1, 0, 0);
      return [at(V(0.05 * s, 1.42, 0)), limbFrame(a, b, x), limbFrame(b, c, x), limbFrame(c, c.clone().add(c.clone().sub(b)), x)];
    };
    const leg = (s: number): THREE.Matrix4[] => {
      const [a, b, c] = [mirror(REST.hip, s), mirror(REST.knee, s), mirror(REST.ankle, s)];
      return [limbFrame(a, b, V(1, 0, 0)), limbFrame(b, c, V(1, 0, 0)), at(c)];
    };
    this.rest = [
      at(REST.hips), at(REST.spine), at(REST.chest), at(REST.neck), at(REST.head),
      ...arm(1), ...arm(-1), ...leg(1), ...leg(-1), ...Array.from({ length: SLOT_COUNT - Bone.weapon }, () => new THREE.Matrix4()),
    ];
    this.restInverse = this.rest.map((m) => m.clone().invert());
  }

  /** `wide` is how far `world` stretches the body sideways. Feet are not stretched, or a turned foot would skew. */
  apply(pose: Pose, world: THREE.Matrix4, wide = 1): void {
    const f = this.frames;
    const chain = (parent: THREE.Matrix4 | null, i: number, turn: THREE.Euler, from: THREE.Vector3): THREE.Matrix4 => {
      const offset = this.rest[i]!.clone().setPosition(V(0, 0, 0).setFromMatrixPosition(this.rest[i]!).sub(from));
      const local = offset.multiply(new THREE.Matrix4().makeRotationFromEuler(turn));
      return f[i]!.copy(parent ? parent.clone().multiply(local) : local);
    };
    f[Bone.hips]!.makeRotationFromEuler(pose.hipsTurn).setPosition(pose.hips);
    chain(f[Bone.hips]!, Bone.spine, pose.spine, REST.hips);
    chain(f[Bone.spine]!, Bone.chest, pose.chest, REST.spine);
    const half = new THREE.Euler(pose.head.x * 0.4, pose.head.y * 0.4, pose.head.z * 0.4);
    const rest = new THREE.Euler(pose.head.x * 0.6, pose.head.y * 0.6, pose.head.z * 0.6);
    chain(f[Bone.chest]!, Bone.neck, half, REST.chest);
    chain(f[Bone.neck]!, Bone.head, rest, REST.neck);

    const chest = f[Bone.chest]!;
    const hips = f[Bone.hips]!;
    for (const s of [1, -1]) {
      const [clav, up, fore, hand] = s > 0
        ? [Bone.clavL, Bone.armL, Bone.foreL, Bone.handL]
        : [Bone.clavR, Bone.armR, Bone.foreR, Bone.handR];
      const target = s > 0 ? pose.handL : pose.handR;
      const local = (v: THREE.Vector3): THREE.Vector3 => mirror(v, s).sub(REST.chest).applyMatrix4(chest);
      f[clav]!.copy(chest).multiply(new THREE.Matrix4().setPosition(V(0.05 * s, 1.42, 0).sub(REST.chest)));
      const root = local(REST.shoulder);
      const goal = target?.p ?? local(V(0.33, 0.93, 0.1));
      const pole = target?.pole ?? V(0.35 * s, -0.1, -1).transformDirection(chest);
      // The shoulder reaches a little when the hand is far away.
      const reach = goal.clone().sub(root);
      const over = Math.max(0, reach.length() - (UPPER_ARM + FOREARM) * 0.96);
      root.addScaledVector(reach.normalize(), Math.min(0.09, over));
      const { joint, end } = solveLimb(root, goal, UPPER_ARM, FOREARM, pole);
      const u = joint.clone().sub(root).normalize();
      const v = end.clone().sub(joint).normalize();
      const hinge = u.clone().cross(v).negate();
      if (hinge.lengthSq() < 1e-6) hinge.set(1, 0, 0).transformDirection(chest);
      f[up]!.copy(limbFrame(root, joint, hinge));
      f[fore]!.copy(limbFrame(joint, end, hinge));
      const grip = target?.grip ?? V(0, 0, 1).transformDirection(chest);
      const y = v.clone().negate();
      const z = grip.clone().addScaledVector(y, -grip.dot(y)).normalize();
      f[hand]!.makeBasis(y.clone().cross(z), y, z).setPosition(end);
    }
    for (const s of [1, -1]) {
      const [thigh, shin, foot] = s > 0 ? [Bone.thighL, Bone.shinL, Bone.footL] : [Bone.thighR, Bone.shinR, Bone.footR];
      const t = s > 0 ? pose.footL : pose.footR;
      const root = mirror(REST.hip, s).sub(REST.hips).applyMatrix4(hips);
      const fwd = V(Math.sin(t.yaw), 0, Math.cos(t.yaw));
      const { joint, end } = solveLimb(root, t.p, THIGH, SHIN, t.pole ?? fwd);
      const u = joint.clone().sub(root).normalize();
      const v = end.clone().sub(joint).normalize();
      const hinge = u.clone().cross(v);
      if (hinge.lengthSq() < 1e-6) hinge.set(Math.cos(t.yaw), 0, -Math.sin(t.yaw));
      f[thigh]!.copy(limbFrame(root, joint, hinge));
      f[shin]!.copy(limbFrame(joint, end, hinge));
      f[foot]!.makeRotationFromEuler(new THREE.Euler(t.pitch, t.yaw, 0, 'YXZ'));
      if (wide !== 1) f[foot]!.premultiply(new THREE.Matrix4().makeScale(1 / wide, 1, 1)).scale(V(Math.min(wide, 1.25), 1, 1));
      f[foot]!.setPosition(end);
    }
    f[Bone.sheath]!.copy(hips).multiply(pose.sheath);
    const held = (arms: Arms): THREE.Matrix4 | null => (pose.arms === arms ? pose.weapon : null);
    const belt = (i: number): THREE.Matrix4 => hips.clone().multiply(STOWED[i]!);
    this.carry(Bone.weapon, held('sword'), f[Bone.sheath]!);
    // Thrown, and not yet replaced.
    if (pose.nock < -0.5) f[Bone.weapon]!.scale(V(1e-3, 1e-3, 1e-3));
    this.carry(Extra.daggerR, held('daggers'), belt(Extra.daggerR));
    this.carry(Extra.daggerL, held('daggers') && this.leftGrip(), belt(Extra.daggerL));
    this.carry(Extra.stickA, held('nunchucks'), belt(Extra.stickA));
    f[Extra.stickB]!.copy(belt(Extra.stickB));
    this.carry(Extra.bow, held('bow'), chest.clone().multiply(ON_BACK));
    for (const { arms, slot, at } of LONG) {
      this.carry(slot, held(arms), chest.clone().multiply(at));
      // One long weapon on his back is enough: the others wait out of sight.
      if (held(arms)) this.back = arms;
      else if (this.back !== arms) f[slot]!.scale(V(1e-3, 1e-3, 1e-3));
    }
    this.stringUp(pose);
    for (let i = 0; i < SLOT_COUNT; i++) {
      f[i]!.premultiply(world);
      this.matrices[i]!.multiplyMatrices(f[i]!, this.restInverse[i]!);
    }
  }

  /** The middle of the string and the arrow follow the right hand as far as it holds them. */
  private stringUp(pose: Pose): void {
    const f = this.frames;
    const bow = f[Extra.bow]!;
    const h = f[Bone.handR]!;
    const [x, y, z] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
    h.extractBasis(x, y, z);
    const pinch = V(0, 0, 0).setFromMatrixPosition(h).addScaledVector(y, -0.1);
    const nock = pose.arms === 'bow' && pose.weapon ? pose.nock : 0;
    const rest = V(0, 0.02, -BRACE);
    const at = pinch.clone().applyMatrix4(bow.clone().invert());
    const on = THREE.MathUtils.smoothstep(nock, 0.8, 1);
    const mid = rest.clone().lerp(at.setZ(Math.min(at.z, -BRACE)), on);
    f[Extra.string]!.copy(bow).multiply(new THREE.Matrix4().makeTranslation(mid.x - rest.x, mid.y - rest.y, mid.z - rest.z));
    // The arrow lies on the thumb, above the grip.
    const tail = pinch.lerp(mid.applyMatrix4(bow), on);
    const to = V(0.02, 0.035, 0.05).applyMatrix4(bow).sub(tail).normalize();
    // Out of the quiver it comes point down, and turns forward on the way to the string.
    to.lerp(V(0.2, -1, 0.35).transformDirection(f[Bone.chest]!), 1 - THREE.MathUtils.smoothstep(nock, 0.45, 0.85)).normalize();
    const side = V(1, 0, 0).transformDirection(bow);
    side.addScaledVector(to, -side.dot(to)).normalize();
    f[Extra.arrow]!.makeBasis(side, to.clone().cross(side), to).setPosition(tail);
    if (nock < 0.3) f[Extra.arrow]!.scale(V(1e-3, 1e-3, 1e-3));
  }

  /** A weapon in the closed left hand. */
  private leftGrip(): THREE.Matrix4 {
    const h = this.frames[Bone.handL]!;
    const [x, y, z] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
    h.extractBasis(x, y, z);
    // The point runs along the grip, the edge looks away from the forearm.
    return new THREE.Matrix4().makeBasis(x, z, y.clone().negate()).setPosition(V(0, 0, 0).setFromMatrixPosition(h).addScaledVector(y, -0.075).addScaledVector(z, -0.045));
  }

  private readonly shownAt = new Map<number, { at: THREE.Matrix4; from: THREE.Matrix4 | null; t: number; inHand: boolean }>();

  /** A weapon that changes hands or goes to the belt gets there in a few frames, never at once. */
  private carry(i: number, hand: THREE.Matrix4 | null, belt: THREE.Matrix4): void {
    const want = hand ?? belt;
    const s = this.shownAt.get(i) ?? { at: want.clone(), from: null, t: 1, inHand: !!hand };
    this.shownAt.set(i, s);
    const gap = V(0, 0, 0).setFromMatrixPosition(want).distanceTo(V(0, 0, 0).setFromMatrixPosition(s.at));
    const swaps = s.inHand !== !!hand;
    s.inHand = !!hand;
    if (swaps && gap > 0.2) {
      s.from = s.at.clone();
      s.t = 0;
    }
    if (s.from && s.t < 1) {
      s.t = Math.min(1, s.t + 1 / 9);
      const [p, q, k] = [V(0, 0, 0), new THREE.Quaternion(), V(1, 1, 1)];
      const [p2, q2] = [V(0, 0, 0), new THREE.Quaternion()];
      s.from.decompose(p, q, k);
      want.decompose(p2, q2, k);
      const e = s.t * s.t * (3 - 2 * s.t);
      s.at.compose(p.lerp(p2, e), q.slerp(q2, e), V(1, 1, 1));
    } else s.at.copy(want);
    this.frames[i]!.copy(s.at);
  }
}
