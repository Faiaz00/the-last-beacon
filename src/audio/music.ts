import { BOSS, BREATHS, FIGHT, note, PHRASES, type Beat } from '../content/music';
import type { Kit } from './kit';
import { drum, flute } from './voices';

export type Tension = 'silent' | 'after' | 'calm' | 'watched' | 'fight' | 'boss';

/** Plays itself a little ahead of time. Tension decides which layers are heard. Only the first cut is silent, and after a death a low breath is left. */
export class Music {
  tension: Tension = 'calm';
  stage = 0;
  private readonly calm: GainNode;
  private readonly fight: GainNode;
  private readonly low: GainNode;
  private nextPhrase = 0;
  private nextBreath = 0;
  private nextStep = 0;
  private nextPulse = 0;
  private step = 0;
  private bar = 0;
  private lastPhrase = -1;

  constructor(private readonly k: Kit, out: AudioNode) {
    const make = (): GainNode => {
      const g = k.ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    };
    this.calm = make();
    this.fight = make();
    this.low = make();
    // A low breath under everything tense: two strings that never quite agree.
    const f = k.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 210;
    f.connect(this.low);
    for (const hz of [note(0), note(0) * 1.006, note(0) * 1.5]) {
      const o = k.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      const g = k.ctx.createGain();
      g.gain.value = 0.16;
      o.connect(g).connect(f);
      o.start();
    }
  }

  private fade(g: GainNode, to: number, now: number, seconds: number): void {
    g.gain.setTargetAtTime(to, now, seconds);
  }

  update(now: number): void {
    const { tension: t, k } = this;
    const beating = t === 'fight' || t === 'boss';
    this.fade(this.calm, t === 'calm' ? 0.55 : t === 'watched' ? 0.18 : 0, now, t === 'silent' ? 0.25 : 1.2);
    this.fade(this.fight, beating ? 0.62 : 0, now, beating ? 0.12 : 0.5);
    this.fade(this.low, t === 'watched' ? 0.3 : t === 'fight' ? 0.2 : t === 'boss' ? 0.34 : t === 'calm' ? 0.1 : t === 'after' ? 0.16 : 0, now, t === 'silent' ? 0.3 : 1.4);
    const ahead = now + 0.22;

    if (this.nextPhrase < now) this.nextPhrase = now + 0.1;
    if (this.nextPhrase < ahead && (t === 'calm' || t === 'watched')) {
      let i = k.rng.int(0, PHRASES.length);
      if (i === this.lastPhrase) i = (i + 1) % PHRASES.length;
      this.lastPhrase = i;
      let at = this.nextPhrase;
      for (const [n, beats] of PHRASES[i]!) {
        k.play(k.string(note(n), 0.85, 3), at, 0.4 * k.rng.range(0.75, 1), this.calm);
        if (k.rng.next() < 0.22) k.play(k.string(note(n - 5), 0.95, 3), at + 0.02, 0.3, this.calm);
        at += beats * 0.52 * k.rng.range(0.97, 1.05);
      }
      this.nextPhrase = at + k.rng.range(1, 2.8);
    }
    if (this.nextBreath < now) this.nextBreath = now + k.rng.range(7, 15);
    if (this.nextBreath < ahead && t === 'calm') {
      const [a, b] = k.rng.pick(BREATHS);
      flute(note(a), k.rng.range(3.2, 4.6), 0.2, note(b))(k, this.calm, this.nextBreath);
      this.nextBreath += k.rng.range(11, 24);
    }
    if (t === 'watched') {
      // A heart that knows it is being listened to.
      if (this.nextPulse < now) this.nextPulse = now + 0.05;
      while (this.nextPulse < ahead) {
        drum(0.56, 0.34)(k, this.low, this.nextPulse);
        drum(0.52, 0.24)(k, this.low, this.nextPulse + 0.24);
        this.nextPulse += 1.18;
      }
    }
    if (!beating) {
      this.step = this.bar = 0;
      this.nextStep = now + 0.05;
      return;
    }
    if (this.nextStep < now - 0.3) this.nextStep = now + 0.05;
    while (this.nextStep < ahead) {
      const b: Beat = t === 'boss' ? BOSS[Math.min(this.stage, BOSS.length - 1)]! : FIGHT;
      this.sixteenth(b, this.nextStep);
      this.nextStep += 60 / b.tempo / 4;
      if (++this.step === 16) {
        this.step = 0;
        this.bar++;
      }
    }
  }

  private sixteenth(b: Beat, t: number): void {
    const { k, step, bar, fight: out } = this;
    const c = b.drums[bar % 4 === 3 ? 1 : 0]![step];
    const human = t + k.rng.range(0, 0.007);
    if (c === 'X') drum(step ? 0.94 : 0.86, 0.95)(k, out, human);
    else if (c === 'x') drum(1.32, 0.42 * k.rng.range(0.85, 1.1))(k, out, human);
    else if (c === 'o') drum(1, 0.6, true)(k, out, human);
    const low = b.bass[step];
    if (low !== null && low !== undefined) k.play(k.string(note(low + (bar % 8 === 6 ? 1 : 0)), 0.42, 1.4), human, 0.5, out);
    const high = b.lead[step];
    if (bar % 4 >= 2 && high !== null && high !== undefined) k.play(k.string(note(high), 0.6, 2), human, 0.3, out);
  }
}
