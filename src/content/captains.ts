import { Bone, Extra } from '../actors/skeleton';
import type { Kind } from './fighters';

/** Those who hold a place. Whoever beats them takes their weapon. Danger multiplies their health on top of this. */
export type CaptainName = 'sorgan' | 'dorben' | 'ironFace' | 'juntei' | 'kharga' | 'yesui' | 'qadan' | 'bayan';

export const CAPTAIN_KINDS: Record<CaptainName, Kind> = {
  /** Fast and close. He dances through people and is never where he was. */
  sorgan: {
    name: 'Sorgan', title: 'the Two Knives', arms: 'daggers', health: 480, posture: 210, mail: 0, weak: 'low', edges: [{ bone: Extra.daggerR, from: 0.08, to: 0.58 }, { bone: Extra.daggerL, from: 0.08, to: 0.58 }], ring: [2.2, 3.4],
    plans: [
      { moves: ['knifeOne', 'knifeTwo'], from: 0, to: 2.2, weight: 5, delay: [0, 16] },
      { moves: ['knifeOne', 'knifeTwo', 'knifeCross'], from: 0, to: 2.2, weight: 3, delay: [0, 12] },
      { moves: ['knifeClaw'], from: 0, to: 2.6, weight: 2.4 },
      { moves: ['knifeDart'], from: 2, to: 5.4, weight: 4 },
    ],
    patience: [30, 72], cover: 0.4, back: 0.5, rush: 'knifeDart', riposte: 0.6, steady: 0.55,
    phases: [
      { at: 0.62, line: 'Oh, you are quick. Good. So am I.', patience: [20, 54], plans: [
        { moves: ['knifeOne', 'knifeTwo', 'knifeThree'], from: 0, to: 2.2, weight: 4, delay: [0, 14] },
        { moves: ['knifeDart', 'knifeTwo'], from: 1.8, to: 5.4, weight: 4, delay: [0, 12] },
        { moves: ['knifeTwo', 'knifeClaw'], from: 0, to: 2.4, weight: 3, delay: [0, 18] },
        { moves: ['knifeCross'], from: 0, to: 2.8, weight: 2.4 },
      ] },
      { at: 0.3, line: 'Two knives, two hands, and nothing left to lose!', patience: [12, 40], plans: [
        { moves: ['knifeDart', 'knifeDart'], from: 1.8, to: 6, weight: 4, delay: [0, 10] },
        { moves: ['knifeOne', 'knifeTwo', 'knifeThree', 'knifeClaw'], from: 0, to: 2.2, weight: 4, delay: [0, 12] },
        { moves: ['knifeCross', 'knifeTwo'], from: 0, to: 2.8, weight: 3, delay: [0, 8] },
      ] },
    ],
  },
  /** Reach and weight: whoever stands at the end of the oar is thrown over the quay. */
  dorben: {
    name: 'Dorben', title: 'Master of the Ships', arms: 'spear', health: 370, posture: 270, mail: 0.05, weak: 'high', edges: [{ bone: Bone.weapon, from: 0.7, to: 1.78 }, { bone: Bone.weapon, from: -1.12, to: -0.5 }], ring: [3, 4.2],
    plans: [
      { moves: ['oarJab', 'oarSwing'], from: 1.4, to: 3.4, weight: 4, delay: [0, 18] },
      { moves: ['oarSwing'], from: 0, to: 3.3, weight: 3 },
      { moves: ['oarHaft', 'oarSwing'], from: 0, to: 1.8, weight: 5, delay: [0, 10] },
      { moves: ['oarFlood'], from: 0, to: 3, weight: 2.2 },
      { moves: ['oarMast'], from: 2.4, to: 6, weight: 2.6 },
    ],
    patience: [44, 96], cover: 0.12, back: 0.1, rush: 'oarMast', riposte: 0.3, steady: 0.85,
    phases: [
      { at: 0.6, line: 'My ships! You put fire to my ships!', patience: [30, 70], plans: [
        { moves: ['oarJab', 'oarSwing', 'oarFlood'], from: 1.2, to: 3.4, weight: 4, delay: [0, 16] },
        { moves: ['oarMast', 'oarHaft'], from: 2.2, to: 6, weight: 3, delay: [0, 10] },
        { moves: ['oarHaft', 'oarFlood'], from: 0, to: 1.9, weight: 5, delay: [0, 12] },
        { moves: ['oarSwing', 'oarSwing'], from: 0, to: 3.3, weight: 3, delay: [0, 14] },
      ] },
    ],
  },
  /** Never hurries and never speaks. Nothing but patience, good legs and heavy iron gets through to him. */
  ironFace: {
    name: 'The iron face', title: 'who has never said his name', arms: 'club', health: 430, posture: 340, mail: 0.32, weak: 'high', edges: [{ bone: Bone.weapon, from: 0.25, to: 1.04 }], ring: [2.6, 3.6],
    plans: [
      { moves: ['malletSwipe', 'malletBack'], from: 0, to: 2.7, weight: 4, delay: [0, 20] },
      { moves: ['malletSwipe', 'malletFall'], from: 0, to: 2.7, weight: 3, delay: [0, 26] },
      { moves: ['malletBack', 'malletHammer'], from: 0, to: 2.7, weight: 3, delay: [0, 20] },
      { moves: ['malletMarch'], from: 2.6, to: 6, weight: 3 },
    ],
    patience: [44, 92], cover: 0, back: 0, rush: 'malletMarch', riposte: 0, steady: 0.95,
    phases: [
      { at: 0.62, line: '...', patience: [30, 70], plans: [
        { moves: ['malletSwipe', 'malletBack', 'malletHammer'], from: 0, to: 2.7, weight: 4, delay: [0, 22] },
        { moves: ['malletMill'], from: 0, to: 2.8, weight: 2.4 },
        { moves: ['malletMarch', 'malletBack'], from: 2.4, to: 6, weight: 3, delay: [0, 12] },
        { moves: ['malletFall'], from: 0, to: 2.8, weight: 2.4 },
      ] },
      { at: 0.3, line: '......', patience: [18, 50], plans: [
        { moves: ['malletMill', 'malletBack'], from: 0, to: 2.8, weight: 3, delay: [0, 10] },
        { moves: ['malletSwipe', 'malletBack', 'malletHammer', 'malletFall'], from: 0, to: 2.7, weight: 4, delay: [0, 20] },
        { moves: ['malletMarch', 'malletMarch'], from: 2.4, to: 7, weight: 3, delay: [0, 10] },
      ] },
    ],
  },
  /** Rhythm. The chain comes round again sooner than anybody thinks. */
  juntei: {
    name: 'Juntei', title: 'who opened the Gate', arms: 'nunchucks', health: 420, posture: 280, mail: 0.02, weak: 'middle', edges: [{ bone: Extra.stickB, from: 0.02, to: 0.56 }], ring: [2.2, 3.2],
    plans: [
      { moves: ['chainOne', 'chainTwo', 'chainOne'], from: 0, to: 2.2, weight: 5, delay: [0, 12] },
      { moves: ['chainOne', 'chainSnap'], from: 0, to: 2.4, weight: 4, delay: [0, 18] },
      { moves: ['chainSnap'], from: 1.6, to: 4, weight: 3 },
      { moves: ['chainThunder'], from: 0, to: 2.4, weight: 2.4 },
    ],
    patience: [26, 64], cover: 0.6, back: 0.2, rush: 'chainSnap', riposte: 0.7, steady: 0.7,
    phases: [
      { at: 0.6, line: 'The bell is only iron. I told them so. I told them to open.', patience: [18, 50], plans: [
        { moves: ['chainOne', 'chainTwo', 'chainSnap'], from: 0, to: 2.3, weight: 4, delay: [0, 14] },
        { moves: ['chainStorm', 'chainTwo'], from: 0, to: 2.4, weight: 3, delay: [0, 10] },
        { moves: ['chainTwo', 'chainThunder'], from: 0, to: 2.3, weight: 3, delay: [0, 20] },
        { moves: ['chainSnap', 'chainOne', 'chainTwo'], from: 1.6, to: 4, weight: 3, delay: [0, 10] },
      ] },
    ],
  },
  /** One blow at a time, and each of them wide enough for three. */
  kharga: {
    name: 'Kharga', title: 'the Headsman', arms: 'great', health: 390, posture: 300, mail: 0.06, weak: 'middle', edges: [{ bone: Bone.weapon, from: 0.2, to: 1.42 }], ring: [2.9, 3.9],
    plans: [
      { moves: ['axeWide', 'axeBack'], from: 0, to: 3, weight: 5, delay: [0, 24] },
      { moves: ['axeWide', 'axeNeck'], from: 0, to: 3, weight: 3, delay: [0, 28] },
      { moves: ['axeRise'], from: 0, to: 3, weight: 3 },
      { moves: ['axeStride'], from: 2.6, to: 6.4, weight: 3 },
    ],
    patience: [38, 86], cover: 0.3, back: 0.1, rush: 'axeStride', riposte: 0.5, steady: 0.85,
    phases: [
      { at: 0.62, line: 'Kneel. It is quicker when they kneel.', patience: [26, 64], plans: [
        { moves: ['axeWide', 'axeBack', 'axeRise'], from: 0, to: 3, weight: 4, delay: [0, 22] },
        { moves: ['axeReaper'], from: 0, to: 3.1, weight: 2.6 },
        { moves: ['axeStride', 'axeBack'], from: 2, to: 6.4, weight: 3, delay: [0, 14] },
        { moves: ['axeLeap'], from: 2, to: 5, weight: 2.6 },
      ] },
      { at: 0.3, line: 'Nobody has ever made me work this long.', patience: [16, 46], plans: [
        { moves: ['axeReaper', 'axeBack'], from: 0, to: 3.1, weight: 3, delay: [0, 10] },
        { moves: ['axeWide', 'axeBack', 'axeWide', 'axeNeck'], from: 0, to: 3, weight: 4, delay: [0, 18] },
        { moves: ['axeLeap', 'axeRise'], from: 1.8, to: 5, weight: 3, delay: [0, 12] },
        { moves: ['axeStride', 'axeStride'], from: 2, to: 7, weight: 3, delay: [0, 12] },
      ] },
    ],
  },
  /** Far away, and never for long. Every arrow can be sent back or stepped past; up close she only wants room. */
  yesui: {
    name: 'Yesui', title: 'the Heron', arms: 'bow', health: 560, posture: 190, mail: 0.04, weak: null, edges: [{ bone: Extra.bow, from: -0.78, to: 0.96 }], ring: [1.8, 2.8], range: [7, 15], eyes: 1.5,
    plans: [
      { moves: ['heronShot', 'heronNext'], from: 4, to: 30, weight: 5, delay: [0, 24] },
      { moves: ['heronIron'], from: 6, to: 30, weight: 3.4 },
      { moves: ['heronWing', 'heronNext'], from: 0, to: 2.8, weight: 5, delay: [0, 10] },
      { moves: ['heronStab'], from: 0, to: 2.8, weight: 2.4 },
    ],
    patience: [30, 76], cover: 0, back: 0.6, rush: 'heronWing', riposte: 0, steady: 0.6,
    phases: [
      { at: 0.62, line: 'You crossed the water. Nobody crosses the water.', patience: [22, 58], plans: [
        { moves: ['heronShot', 'heronNext', 'heronNext'], from: 4, to: 30, weight: 5, delay: [0, 26] },
        { moves: ['heronNext', 'heronIron'], from: 6, to: 30, weight: 3, delay: [0, 14] },
        { moves: ['heronWing', 'heronIron'], from: 0, to: 2.8, weight: 4, delay: [0, 8] },
        { moves: ['heronStab', 'heronWing'], from: 0, to: 2.8, weight: 3, delay: [0, 12] },
      ] },
      { at: 0.3, line: 'Stand still! Stand still and be a fish!', patience: [12, 40], plans: [
        { moves: ['heronNext', 'heronNext', 'heronNext', 'heronIron'], from: 4, to: 30, weight: 4, delay: [0, 16] },
        { moves: ['heronIron', 'heronNext'], from: 6, to: 30, weight: 3, delay: [0, 10] },
        { moves: ['heronWing', 'heronStab', 'heronNext'], from: 0, to: 2.8, weight: 5, delay: [0, 10] },
      ] },
    ],
  },
  /** A door that walks. From the front nearly nothing gets past it: a parry, a red mark dodged, or iron that breaks his guard. */
  qadan: {
    name: 'Qadan', title: 'the Wall', health: 780, posture: 320, mail: 0.16, weak: 'high', edges: [{ bone: Bone.weapon, from: 0.12, to: 0.76 }, { bone: Bone.handL, from: -0.55, to: 0.5 }], ring: [2.1, 3],
    plans: [
      { moves: ['wallHack', 'wallBack'], from: 0, to: 2.4, weight: 4, delay: [0, 22] },
      { moves: ['wallBash', 'wallHack'], from: 0, to: 2.3, weight: 4, delay: [0, 12] },
      { moves: ['wallCleave'], from: 0, to: 2.5, weight: 2.4 },
      { moves: ['wallRush'], from: 2.2, to: 5.6, weight: 3 },
    ],
    patience: [22, 58], cover: 0.86, back: 0, rush: 'wallRush', riposte: 0.8, steady: 0.9,
    phases: [
      { at: 0.62, line: 'I held this gate when it still had one!', patience: [24, 60], plans: [
        { moves: ['wallBash', 'wallHack', 'wallCleave'], from: 0, to: 2.3, weight: 4, delay: [0, 18] },
        { moves: ['wallRush', 'wallBack'], from: 1.8, to: 5.8, weight: 4, delay: [0, 10] },
        { moves: ['wallHack', 'wallBack', 'wallBash'], from: 0, to: 2.4, weight: 4, delay: [0, 18] },
        { moves: ['wallCleave'], from: 0, to: 2.5, weight: 2 },
      ] },
      { at: 0.3, line: 'Then go through me! There is no other way!', patience: [14, 42], plans: [
        { moves: ['wallRush', 'wallRush'], from: 1.8, to: 6.4, weight: 3, delay: [0, 12] },
        { moves: ['wallBash', 'wallHack', 'wallBack', 'wallCleave'], from: 0, to: 2.4, weight: 5, delay: [0, 14] },
        { moves: ['wallCleave', 'wallBash'], from: 0, to: 2.5, weight: 3, delay: [0, 12] },
      ] },
    ],
  },
  /** The longest reach on the island, and a banner that hides where the point is. */
  bayan: {
    name: 'Bayan', title: 'who carries the Standard', arms: 'spear', health: 340, posture: 290, mail: 0.08, weak: 'low', edges: [{ bone: Bone.weapon, from: 1.0, to: 2.06 }, { bone: Bone.weapon, from: -1.1, to: -0.5 }], ring: [3.4, 4.6],
    plans: [
      { moves: ['bannerThrust', 'bannerSecond'], from: 1.7, to: 4, weight: 5, delay: [0, 20] },
      { moves: ['bannerSweep'], from: 0, to: 3.6, weight: 3 },
      { moves: ['bannerRide'], from: 2.6, to: 7, weight: 4 },
      { moves: ['bannerButt', 'bannerSweep'], from: 0, to: 2, weight: 4, delay: [0, 10] },
      { moves: ['bannerWheel'], from: 0, to: 3.4, weight: 2 },
    ],
    patience: [30, 74], cover: 0.4, back: 0.3, rush: 'bannerRide', riposte: 0.6, steady: 0.8,
    phases: [
      { at: 0.66, line: 'Nine tails. Nine cities. You are not even a village.', patience: [20, 54], plans: [
        { moves: ['bannerThrust', 'bannerSecond', 'bannerSweep'], from: 1.7, to: 4, weight: 4, delay: [0, 18] },
        { moves: ['bannerRide', 'bannerWheel'], from: 2.2, to: 7, weight: 4, delay: [0, 12] },
        { moves: ['bannerFall'], from: 2.4, to: 6.4, weight: 3 },
        { moves: ['bannerButt', 'bannerWheel'], from: 0, to: 2, weight: 4, delay: [0, 8] },
        { moves: ['bannerSweep', 'bannerThrust'], from: 0, to: 3.6, weight: 3, delay: [0, 14] },
      ] },
      { at: 0.33, line: 'The standard does not touch the ground. Never!', patience: [12, 42], plans: [
        { moves: ['bannerFall', 'bannerSecond'], from: 2.2, to: 6.4, weight: 4, delay: [0, 12] },
        { moves: ['bannerRide', 'bannerRide', 'bannerWheel'], from: 2.2, to: 7.5, weight: 4, delay: [0, 10] },
        { moves: ['bannerThrust', 'bannerSecond', 'bannerSweep', 'bannerWheel'], from: 1.7, to: 4, weight: 4, delay: [0, 14] },
        { moves: ['bannerButt', 'bannerSweep', 'bannerWheel'], from: 0, to: 2.2, weight: 4, delay: [0, 8] },
      ] },
    ],
  },
};
