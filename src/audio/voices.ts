import type { Tell } from '../content/moves';
import type { Arms } from '../content/weapons';
import type { Kit } from './kit';

/** One sound: nodes are made, played and forgotten. */
export type Voice = (k: Kit, out: AudioNode, t: number) => void;
const vary = (k: Kit, r = 0.06): number => k.rng.range(1 - r, 1 + r);

/** A blade or stick through the air. */
export const whoosh = (arms: Arms, heavy: boolean): Voice => (k, out, t) => {
  const v = vary(k, 0.12);
  const [low, high, len, level] = arms === 'daggers' ? [1100, 5200, 0.11, 0.34] : arms === 'nunchucks' ? [420, 1900, 0.17, 0.5] : arms === 'spear' ? [360, 2100, 0.2, 0.46] : arms === 'club' ? [130, 620, 0.32, 0.95] : arms === 'great' ? [260, 1500, 0.27, 0.72] : [620, 3400, 0.16, 0.42];
  const s = (len as number) * (heavy ? 1.45 : 1);
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level * (heavy ? 1.3 : 1), t + s * 0.42);
  g.gain.linearRampToValueAtTime(0, t + s);
  g.connect(out);
  k.hiss('bandpass', t, low * v, 1.5, s, g, [[s * 0.45, high * v * (heavy ? 0.75 : 1)], [s, low * 0.8]]);
  if (heavy) k.hiss('lowpass', t, 170, 1, s, g, [[s * 0.5, 480], [s, 120]]);
  if (arms === 'nunchucks') for (let i = 0; i < 4; i++) k.tone('triangle', t + i * 0.024, 2600 * vary(k, 0.2), 0.03, k.env(t + i * 0.024, 0.001, 0.07, 0.02, out));
};

/** A string let go: a dry snap, the hum after it, and the arrow leaving. */
export const twang = (pull: number): Voice => (k, out, t) => {
  const v = vary(k);
  k.hiss('bandpass', t, 2600 * v, 1.2, 0.04, k.env(t, 0.001, 0.5 * (0.5 + pull), 0.03, out));
  k.tone('triangle', t, (150 + 70 * pull) * v, 0.24, k.env(t, 0.001, 0.55, 0.16, out), 96, 0.2);
  k.tone('sine', t, 420 * v, 0.1, k.env(t, 0.001, 0.22, 0.06, out), 250, 0.08);
  k.hiss('bandpass', t + 0.02, 1700, 1.6, 0.24, k.env(t + 0.02, 0.02, 0.2 + 0.24 * pull, 0.18, out), [[0.22, 5200]]);
};
/** Something with feathers comes closer. */
export const whistle = (seconds: number): Voice => (k, out, t) => {
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.4, t + seconds * 0.85);
  g.gain.linearRampToValueAtTime(0, t + seconds + 0.05);
  g.connect(out);
  k.hiss('bandpass', t, 2300, 7, seconds + 0.06, g, [[seconds, 3900]]);
};
/** An arrow head going into wood or earth. */
export const thud = (hard: number): Voice => (k, out, t) => {
  const v = vary(k, 0.12);
  k.tone('triangle', t, 260 * v, 0.1, k.env(t, 0.001, 0.7 * hard, 0.05, out), 120, 0.05);
  k.hiss('lowpass', t, 1500, 0.8, 0.06, k.env(t, 0.001, 0.5 * hard, 0.03, out));
  // The shaft still trembles.
  k.tone('sine', t + 0.01, 74 * v, 0.2, k.env(t + 0.01, 0.004, 0.26 * hard, 0.16, out), 66, 0.18);
};
/** Wood under strain, at the end of the pull. */
export const creak: Voice = (k, out, t) => {
  for (let i = 0; i < 3; i++) k.tone('sawtooth', t + i * 0.035, 190 * vary(k, 0.15), 0.03, k.env(t + i * 0.035, 0.002, 0.05, 0.02, out), 150, 0.03);
};
/** Burning oil that spreads out all at once. */
export const burst: Voice = (k, out, t) => {
  k.metal(t, 2600, 0.12, 0.2, out, 0.7, 5);
  k.hiss('highpass', t, 2400, 0.7, 0.12, k.env(t, 0.001, 0.5, 0.09, out));
  k.tone('sine', t, 92, 0.5, k.env(t, 0.004, 1.2, 0.4, out), 34, 0.34);
  k.hiss('lowpass', t + 0.02, 320, 0.8, 1.2, k.env(t + 0.02, 0.05, 0.95, 0.9, out), [[0.18, 1500], [1.1, 260]]);
};

/** A smoke ball: a dull knock, a flash, and a long breath of smoke. */
export const smoke: Voice = (k, out, t) => {
  k.tone('sine', t, 120, 0.3, k.env(t, 0.003, 0.9, 0.22, out), 46, 0.2);
  k.hiss('highpass', t, 1800, 0.7, 0.1, k.env(t, 0.001, 0.4, 0.07, out));
  k.hiss('lowpass', t + 0.03, 900, 0.7, 2.6, k.env(t + 0.03, 0.12, 0.6, 2.2, out), [[0.4, 1300], [2.4, 260]]);
};
/** Two or three rough barks from the chest. */
export const cough = (deep: number): Voice => (k, out, t) => {
  const v = vary(k, 0.12);
  for (const [at, l] of [[0, 0.5], [0.19, 0.42], [0.36, 0.28]] as const) {
    k.hiss('bandpass', t + at, 620 * deep * v, 1.1, 0.13, k.env(t + at, 0.008, l, 0.1, out), [[0.1, 380 * deep]]);
    k.tone('sawtooth', t + at, 128 * deep * v, 0.09, k.env(t + at, 0.006, l * 0.25, 0.07, out), 84 * deep, 0.08);
  }
};

/** Steel or wood reaching a body. */
export const strike = (arms: Arms, heavy: boolean): Voice => (k, out, t) => {
  const v = vary(k);
  const blunt = arms === 'nunchucks' || arms === 'club' || arms === 'bow';
  k.tone('sine', t, (heavy ? 170 : 210) * v, 0.3, k.env(t, 0.002, heavy ? 1.1 : 0.75, heavy ? 0.26 : 0.15, out), heavy ? 38 : 58, 0.14);
  k.hiss('lowpass', t, blunt ? 900 : 1500, 0.8, 0.12, k.env(t, 0.001, blunt ? 0.95 : 0.6, 0.07, out));
  if (blunt) k.tone('triangle', t, 430 * v, 0.1, k.env(t, 0.001, 0.5, 0.05, out), 210, 0.06);
  else {
    // The cut itself: a short tear of cloth and air.
    k.hiss('bandpass', t + 0.004, 5200 * v, 1.1, 0.16, k.env(t + 0.004, 0.003, 0.5, 0.12, out), [[0.14, 2100]]);
    k.metal(t, 1900 * v, 0.05, 0.16, out, 0.8, 4);
  }
  if (heavy) k.hiss('lowpass', t + 0.012, 240, 1.2, 0.34, k.env(t + 0.012, 0.004, 0.9, 0.3, out));
};

export const block = (heavy: boolean): Voice => (k, out, t) => {
  const v = vary(k);
  k.metal(t, 410 * v, heavy ? 0.42 : 0.32, 0.2, out, 0.72, 6);
  k.hiss('bandpass', t, 1700, 0.9, 0.07, k.env(t, 0.001, 0.8, 0.045, out));
  k.tone('sine', t, 160, 0.16, k.env(t, 0.002, heavy ? 0.9 : 0.55, 0.12, out), 70, 0.1);
};

export const parry: Voice = (k, out, t) => {
  const v = vary(k, 0.04);
  k.metal(t, 830 * v, 0.34, 0.6, out, 0.88, 7);
  k.metal(t + 0.018, 1130 * v, 0.17, 0.42, out, 0.9, 5);
  k.hiss('highpass', t, 3800, 0.7, 0.09, k.env(t, 0.001, 0.65, 0.05, out));
  k.tone('sine', t, 190, 0.12, k.env(t, 0.002, 0.5, 0.09, out), 90, 0.08);
};

/** Two blades meeting at exactly the right moment. A struck bell, a drum under it, and the air opening up. */
export const perfect: Voice = (k, out, t) => {
  const f = 1046.5;
  k.tone('sine', t, 120, 0.7, k.env(t, 0.002, 1.15, 0.5, out), 41, 0.3);
  k.hiss('highpass', t, 5200, 0.6, 0.06, k.env(t, 0.0008, 1, 0.03, out));
  k.metal(t, f, 0.4, 1.5, out, 0.9, 9);
  // A fifth and an octave above, a hair late, slowly beating against each other.
  for (const [r, at, level] of [[1.5, 0.012, 0.2], [2, 0.022, 0.17], [2.006, 0.022, 0.17], [3.003, 0.034, 0.09], [4.01, 0.05, 0.05]] as const) k.tone('sine', t + at, f * r, 2.6, k.env(t + at, 0.003, level, 2.2, out));
  k.hiss('bandpass', t + 0.02, 900, 1.6, 0.85, k.env(t + 0.02, 0.24, 0.34, 0.6, out), [[0.3, 6200], [0.8, 9000]]);
  k.tone('triangle', t, 2093, 0.2, k.env(t, 0.001, 0.2, 0.14, out), 2093 * 1.5, 0.05);
};

/** A man's balance going. */
export const broken: Voice = (k, out, t) => {
  k.tone('sine', t, 230, 0.6, k.env(t, 0.002, 1, 0.45, out), 44, 0.35);
  for (let i = 0; i < 7; i++) {
    const at = t + i * 0.021 * vary(k, 0.4);
    k.hiss('bandpass', at, k.rng.range(700, 3600), 3.5, 0.07, k.env(at, 0.001, 0.6 - i * 0.06, 0.05, out));
  }
  k.metal(t, 247, 0.3, 0.9, out, 0.8, 8);
  k.tone('sawtooth', t, 620, 0.42, k.env(t, 0.004, 0.09, 0.4, out), 150, 0.4);
};

/** Each warning has its own shape: a glass point, two rising notes, a growl. */
export const tell = (kind: Tell): Voice => (k, out, t) => {
  if (kind === 'white') {
    k.metal(t, 2350, 0.2, 0.32, out, 0.8, 4);
  } else if (kind === 'gold') {
    for (const [i, f] of [660, 990].entries()) {
      k.tone('triangle', t + i * 0.085, f, 0.26, k.env(t + i * 0.085, 0.004, 0.42, 0.18, out));
      k.tone('sine', t + i * 0.085, f * 2.01, 0.2, k.env(t + i * 0.085, 0.003, 0.15, 0.12, out));
    }
  } else {
    const f = k.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(240, t);
    f.frequency.linearRampToValueAtTime(1500, t + 0.3);
    f.Q.value = 5;
    f.connect(k.env(t, 0.09, 0.62, 0.4, out));
    k.tone('sawtooth', t, 92, 0.6, f, 138, 0.35);
    k.tone('sawtooth', t, 97.6, 0.6, f, 146, 0.35);
  }
};

export type Footing = 'earth' | 'grass' | 'water' | 'stone';
export const step = (on: Footing, force: number): Voice => (k, out, t) => {
  const v = vary(k, 0.16);
  const l = Math.min(1.2, force);
  if (on === 'water') {
    k.hiss('bandpass', t, 620 * v, 1.2, 0.26, k.env(t, 0.008, 0.34 * l, 0.2, out), [[0.07, 1500 * v], [0.24, 420]]);
    for (let i = 0; i < 3; i++) k.tone('sine', t + 0.05 + i * 0.036, k.rng.range(500, 1100), 0.06, k.env(t + 0.05 + i * 0.036, 0.004, 0.06 * l, 0.04, out), 1500, 0.05);
    return;
  }
  k.tone('sine', t, (on === 'stone' ? 170 : 105) * v, 0.1, k.env(t, 0.003, 0.3 * l, 0.07, out), 52, 0.07);
  k.hiss('lowpass', t, on === 'stone' ? 2300 : on === 'grass' ? 900 : 620, 0.7, 0.1, k.env(t, 0.004, 0.2 * l, on === 'stone' ? 0.035 : 0.07, out));
  if (on === 'grass') k.hiss('bandpass', t + 0.01, 4200 * v, 0.8, 0.16, k.env(t + 0.01, 0.03, 0.11 * l, 0.1, out));
};

/** Cloth and air of a dash, and the soft weight at its end. */
export const dash: Voice = (k, out, t) => {
  k.hiss('bandpass', t, 380, 0.9, 0.26, k.env(t, 0.06, 0.55, 0.16, out), [[0.1, 1300], [0.25, 260]]);
  k.hiss('highpass', t + 0.02, 5200, 0.6, 0.12, k.env(t + 0.02, 0.04, 0.08, 0.08, out));
};
export const land = (hard: number): Voice => (k, out, t) => {
  k.tone('sine', t, 120, 0.22, k.env(t, 0.003, 0.35 + 0.6 * hard, 0.16, out), 42, 0.12);
  k.hiss('lowpass', t, 700, 0.8, 0.16, k.env(t, 0.004, 0.25 + 0.35 * hard, 0.1, out));
};
/** Two hands close on wood, and it takes his weight. */
export const grab: Voice = (k, out, t) => {
  for (const at of [t, t + 0.07 * vary(k, 0.3)]) {
    k.tone('triangle', at, 210 * vary(k, 0.25), 0.07, k.env(at, 0.002, 0.3, 0.05, out), 120, 0.06);
    k.hiss('bandpass', at, 900, 1.2, 0.05, k.env(at, 0.002, 0.22, 0.04, out));
  }
  k.tone('sawtooth', t + 0.09, 95 * vary(k, 0.3), 0.16, k.env(t + 0.09, 0.03, 0.035, 0.12, out), 130, 0.14);
};
export const fall: Voice = (k, out, t) => {
  land(0.8)(k, out, t);
  land(0.4)(k, out, t + 0.13);
  k.hiss('bandpass', t + 0.05, 1500, 0.7, 0.34, k.env(t + 0.05, 0.03, 0.2, 0.26, out), [[0.3, 500]]);
};

export const draw = (arms: Arms): Voice => (k, out, t) => {
  if (arms === 'bow') {
    // Off the back: cloth, a knock of wood, and the string touched once.
    k.hiss('bandpass', t, 1300, 1, 0.24, k.env(t, 0.06, 0.24, 0.14, out), [[0.2, 2400]]);
    k.tone('triangle', t + 0.2, 340, 0.08, k.env(t + 0.2, 0.001, 0.4, 0.05, out), 230, 0.05);
    k.tone('triangle', t + 0.23, 176, 0.2, k.env(t + 0.23, 0.001, 0.2, 0.16, out), 168, 0.18);
    return;
  }
  if (arms === 'nunchucks') {
    for (let i = 0; i < 9; i++) {
      const at = t + i * 0.021 * vary(k, 0.4);
      k.tone('triangle', at, 2100 * vary(k, 0.3), 0.04, k.env(at, 0.001, 0.12, 0.025, out));
    }
    k.tone('triangle', t + 0.19, 520, 0.09, k.env(t + 0.19, 0.001, 0.4, 0.05, out), 380, 0.05);
    return;
  }
  if (arms === 'club' || arms === 'spear') {
    // Wood or iron off his back, and the weight of it into his hands.
    const low = arms === 'club' ? 96 : 210;
    k.hiss('bandpass', t, 1100, 1, 0.26, k.env(t, 0.08, 0.26, 0.16, out), [[0.24, 1900]]);
    k.tone('triangle', t + 0.22, low * 1.7, 0.14, k.env(t + 0.22, 0.001, 0.55, 0.09, out), low, 0.08);
    if (arms === 'club') k.metal(t + 0.23, 380, 0.3, 0.3, out, 0.6, 4);
    return;
  }
  const len = arms === 'daggers' ? 0.13 : arms === 'great' ? 0.38 : 0.27;
  for (const [f, q, l] of [[2700, 9, 0.42], [4300, 12, 0.3]] as const) k.hiss('bandpass', t, f, q, len + 0.08, k.env(t, len * 0.6, l, 0.1, out), [[len, f * 1.75]]);
  k.metal(t + len, arms === 'daggers' ? 2100 : arms === 'great' ? 880 : 1420, 0.16, 0.7, out, 0.85, 5);
};
export const sheathe: Voice = (k, out, t) => {
  k.hiss('bandpass', t, 4200, 8, 0.3, k.env(t, 0.1, 0.26, 0.2, out), [[0.28, 1700]]);
  k.tone('triangle', t + 0.3, 310, 0.08, k.env(t + 0.3, 0.001, 0.5, 0.045, out), 190, 0.05);
  k.hiss('lowpass', t + 0.3, 1200, 0.8, 0.05, k.env(t + 0.3, 0.001, 0.4, 0.03, out));
};

/** Breath pushed out through an open mouth. Nobody speaks, but everybody breathes. */
export const effort = (deep: number, hard: boolean): Voice => (k, out, t) => {
  const v = vary(k, 0.1) * deep;
  const len = hard ? 0.3 : 0.17;
  const g = k.env(t, 0.02, hard ? 0.5 : 0.26, len, out);
  const mouth = [[640, 7, 1], [1120, 9, 0.6], [2500, 10, 0.25]] as const;
  for (const [f, q, l] of mouth) {
    const m = k.ctx.createGain();
    m.gain.value = l;
    m.connect(g);
    k.hiss('bandpass', t, f * v, q, len * 1.4, m, [[len, f * v * 0.86]]);
    const b = k.ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = f * v;
    b.Q.value = q;
    b.connect(m);
    k.tone('sawtooth', t, 148 * v, len * 1.2, b, 104 * v, len);
  }
};

export const heal: Voice = (k, out, t) => {
  for (const [i, f] of [392, 523.3, 587.3, 784].entries()) {
    k.play(k.string(f, 0.7), t + i * 0.09, 0.3, out);
    k.tone('sine', t + i * 0.09, f * 2, 0.9, k.env(t + i * 0.09, 0.02, 0.07, 0.8, out));
  }
};
/** A lid: the lock, the hinge, and a run of strings that climbs higher the rarer it is. -1 is a lock that holds. */
export const lid = (rank: number): Voice => (k, out, t) => {
  for (const at of [0, 0.07, 0.15]) {
    k.hiss('bandpass', t + at, 1300 * vary(k, 0.2), 2.4, 0.05, k.env(t + at, 0.001, 0.6, 0.04, out));
    k.metal(t + at, 520 * vary(k), 0.1, 0.09, out, 0.8, 4);
  }
  if (rank < 0) return;
  k.tone('sawtooth', t + 0.32, 96, 0.4, k.env(t + 0.32, 0.05, 0.12, 0.3, out), 190, 0.36);
  k.tone('sine', t + 0.62, 130, 0.25, k.env(t + 0.62, 0.002, 0.6, 0.18, out), 62, 0.15);
  const scale = [293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784, 880, 1046.5];
  for (let i = 0; i < 3 + rank * 2; i++) k.play(k.string(scale[i]!, 0.5 + rank * 0.25), t + 0.44 + i * 0.085, 0.3, out);
  if (rank === 3) k.metal(t + 1.25, 523.3, 0.22, 2, out, 0.9, 8);
};
export const take: Voice = (k, out, t) => {
  k.play(k.string(587.3, 0.4), t, 0.34, out);
  k.play(k.string(880, 0.4), t + 0.07, 0.3, out);
};
export const charge: Voice = (k, out, t) => {
  k.metal(t, 1318, 0.16, 0.7, out, 0.8, 4);
  k.hiss('bandpass', t, 700, 2.2, 0.4, k.env(t, 0.2, 0.3, 0.2, out), [[0.3, 3800]]);
};
export const skill: Voice = (k, out, t) => {
  drum(1.0, 1)(k, out, t);
  k.play(k.string(146.8, 0.9), t, 0.6, out, [1.12, 0.05]);
  k.play(k.string(293.7, 0.6), t + 0.03, 0.4, out);
};
/** Somebody has seen him. */
export const seen: Voice = (k, out, t) => {
  drum(1.1, 0.9)(k, out, t);
  for (const f of [311.1, 329.6, 466.2]) k.play(k.string(f, 0.35), t + 0.01, 0.42, out);
};
export const quietKill: Voice = (k, out, t) => {
  k.tone('sine', t, 74, 0.9, k.env(t, 0.03, 0.9, 0.7, out), 36, 0.7);
  k.play(k.string(110, 0.9), t + 0.03, 0.4, out, [0.94, 0.3]);
};
export const lost: Voice = (k, out, t) => {
  drum(0.7, 1.2)(k, out, t);
  drum(0.62, 1)(k, out, t + 0.62);
  flute(293.7, 2.6, 0.3, 246.9)(k, out, t + 0.25);
};
export const won: Voice = (k, out, t) => {
  for (const [at, f] of [[0, 146.8], [0, 293.7], [0.22, 392], [0.44, 440], [0.8, 587.3]] as const) k.play(k.string(f, 0.8), t + at, 0.42, out);
  drum(0.9, 0.8)(k, out, t);
};
export const tick: Voice = (k, out, t) => k.tone('triangle', t, 1250, 0.05, k.env(t, 0.001, 0.16, 0.03, out), 900, 0.03) as unknown as void;
/** Small copper falling on small copper. */
export const coins = (n: number): Voice => (k, out, t) => {
  for (let i = 0; i < n; i++) k.metal(t + i * 0.055 * vary(k, 0.3), 2300 * vary(k, 0.16), 0.1, 0.12, out, 0.92, 3);
};
export const page: Voice = (k, out, t) => {
  k.hiss('bandpass', t, 1800, 0.8, 0.24, k.env(t, 0.05, 0.28, 0.16, out), [[0.12, 4300], [0.22, 1500]]);
};
export const horn: Voice = (k, out, t) => {
  const f = k.ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(280, t);
  f.frequency.linearRampToValueAtTime(1100, t + 0.5);
  f.frequency.linearRampToValueAtTime(420, t + 1.9);
  f.connect(k.env(t, 0.18, 0.5, 2.6, out));
  for (const d of [1, 1.004, 1.5]) k.tone('sawtooth', t, 98 * d, 2.2, f, 110 * d, 0.3);
};

/** A temple bell taller than a man. It hums longer than anybody can hold his breath. */
export const bell: Voice = (k, out, t) => {
  k.tone('sine', t, 150, 0.5, k.env(t, 0.002, 0.8, 0.3, out), 70, 0.2);
  k.hiss('lowpass', t, 1100, 0.8, 0.1, k.env(t, 0.001, 0.5, 0.06, out));
  for (const [r, level, long] of [[0.5, 0.5, 9], [0.502, 0.3, 9], [1, 0.42, 7], [1.19, 0.2, 4.5], [1.5, 0.13, 3.4], [2.02, 0.16, 2.8], [2.71, 0.08, 1.8], [3.4, 0.05, 1]] as const) k.tone('sine', t, 146 * r, long, k.env(t, 0.004, level, long * 0.9, out));
};
/** A knuckle on bronze: it knows its note, but keeps it. */
export const hum: Voice = (k, out, t) => {
  k.tone('triangle', t, 210, 0.08, k.env(t, 0.001, 0.4, 0.05, out), 130, 0.05);
  k.tone('sine', t, 146, 0.9, k.env(t, 0.004, 0.2, 0.7, out));
  k.tone('sine', t, 174, 0.5, k.env(t, 0.004, 0.08, 0.4, out));
};
/** Wood splits, iron falls, hinges complain. */
export const unlock: Voice = (k, out, t) => {
  for (let i = 0; i < 4; i++) {
    const at = t + i * 0.045 * vary(k, 0.3);
    k.hiss('bandpass', at, k.rng.range(700, 2400), 2.4, 0.07, k.env(at, 0.001, 0.8 - i * 0.12, 0.05, out));
  }
  k.metal(t + 0.02, 620, 0.3, 0.3, out, 0.75, 6);
  k.metal(t + 0.42, 380, 0.2, 0.25, out, 0.75, 5);
  k.tone('sawtooth', t + 0.25, 210, 0.7, k.env(t + 0.25, 0.1, 0.05, 0.6, out), 330, 0.6);
};
/** Oil taking fire all at once. */
export const blaze: Voice = (k, out, t) => {
  k.hiss('lowpass', t, 180, 0.8, 1.9, k.env(t, 0.22, 1, 1.6, out), [[0.35, 1500], [1.7, 260]]);
  k.tone('sine', t, 74, 0.9, k.env(t, 0.05, 0.9, 0.8, out), 38, 0.7);
  for (let i = 0; i < 9; i++) {
    const at = t + 0.2 + k.rng.next() * 1.3;
    k.hiss('bandpass', at, k.rng.range(900, 3600), 4, 0.04, k.env(at, 0.001, 0.4, 0.03, out));
  }
};

// --- Instruments ---

/** A big skin drum. pitch 1 is about 78 Hz. */
export const drum = (pitch: number, level: number, rim = false): Voice => (k, out, t) => {
  if (rim) {
    k.tone('triangle', t, 760 * vary(k, 0.03), 0.06, k.env(t, 0.001, 0.34 * level, 0.035, out), 520, 0.03);
    k.hiss('bandpass', t, 2600, 1.6, 0.05, k.env(t, 0.001, 0.4 * level, 0.03, out));
    return;
  }
  k.tone('sine', t, 172 * pitch, 0.9, k.env(t, 0.002, level, 0.62 / pitch, out), 74 * pitch, 0.075);
  k.tone('sine', t, 208 * pitch, 0.4, k.env(t, 0.002, level * 0.32, 0.24, out), 139 * pitch, 0.06);
  k.hiss('lowpass', t, 1300 * pitch, 0.7, 0.06, k.env(t, 0.001, level * 0.5, 0.035, out));
};

/** Bamboo: breath and a tone with slow vibrato, which may slide to another note. */
export const flute = (hz: number, seconds: number, level: number, to?: number): Voice => (k, out, t) => {
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level * 0.75, t + 0.16);
  g.gain.linearRampToValueAtTime(level, t + seconds * 0.4);
  g.gain.linearRampToValueAtTime(0, t + seconds);
  g.connect(out);
  const vib = k.ctx.createOscillator();
  vib.frequency.setValueAtTime(3.4, t);
  vib.frequency.linearRampToValueAtTime(5.4, t + seconds);
  const depth = k.ctx.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(hz * 0.012, t + Math.min(1.1, seconds * 0.6));
  vib.connect(depth);
  vib.start(t);
  vib.stop(t + seconds);
  for (const [r, l] of [[1, 0.75], [2, 0.16], [3, 0.09]] as const) {
    const m = k.ctx.createGain();
    m.gain.value = l;
    m.connect(g);
    const o = k.ctx.createOscillator();
    // He leans into the note from just below.
    o.frequency.setValueAtTime(hz * r * 0.965, t);
    o.frequency.linearRampToValueAtTime(hz * r, t + 0.12);
    if (to) {
      o.frequency.setValueAtTime(hz * r, t + seconds * 0.55);
      o.frequency.linearRampToValueAtTime(to * r, t + seconds * 0.72);
    }
    depth.connect(o.frequency);
    o.connect(m);
    o.start(t);
    o.stop(t + seconds);
  }
  const b = k.ctx.createGain();
  b.gain.value = 0.5;
  b.connect(g);
  k.hiss('bandpass', t, hz * 2, 5, seconds, b);
  k.hiss('highpass', t, 4200, 0.5, 0.12, k.env(t, 0.02, level * 0.35, 0.09, out));
};
