import type { Kit } from './kit';

export interface Air {
  /** Gust at the listener, 0 to about 1.5. */
  gust: number;
  /** Closeness of running water, of the sea and of fire, 0 to 1. */
  river: number;
  sea: number;
  fire: number;
  rain: number;
  /** 0 day, 1 deep night. */
  night: number;
  /** Trees and grass nearby that can rustle. */
  leaves: number;
  /** The world holds its breath, 0 to 1. */
  hush: number;
}

/** Wind, water, fire and small animals. All of it follows the same field that bends the grass. */
export class Ambience {
  private readonly loops: Record<'wind' | 'whistle' | 'leaves' | 'river' | 'gurgle' | 'sea' | 'rain' | 'fire', { gain: GainNode; filter: BiquadFilterNode }>;
  private nextCrackle = 0;
  private nextCall = 0;
  private nextWave = 0;

  constructor(private readonly k: Kit, private readonly out: AudioNode) {
    const loop = (type: BiquadFilterType, hz: number, q: number): { gain: GainNode; filter: BiquadFilterNode } => {
      const s = k.ctx.createBufferSource();
      s.buffer = k.white;
      s.loop = true;
      s.playbackRate.value = k.rng.range(0.9, 1.1);
      const filter = k.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const gain = k.ctx.createGain();
      gain.gain.value = 0;
      s.connect(filter).connect(gain).connect(out);
      s.start(0, k.rng.range(0, 2));
      return { gain, filter };
    };
    this.loops = {
      wind: loop('lowpass', 260, 0.6), whistle: loop('bandpass', 620, 5), leaves: loop('bandpass', 4600, 0.6), river: loop('bandpass', 850, 0.5),
      gurgle: loop('bandpass', 420, 4), sea: loop('lowpass', 520, 0.5), rain: loop('highpass', 2600, 0.4), fire: loop('lowpass', 190, 0.8),
    };
  }

  update(now: number, a: Air): void {
    const { k, loops: l } = this;
    const open = 1 - 0.86 * a.hush;
    const set = (n: keyof typeof l, v: number, hz?: number, lag = 0.25): void => {
      l[n].gain.gain.setTargetAtTime(v, now, lag);
      if (hz) l[n].filter.frequency.setTargetAtTime(hz, now, lag);
    };
    set('wind', (0.05 + 0.24 * a.gust) * open, 170 + 330 * a.gust);
    set('whistle', 0.045 * a.gust ** 2 * open, 420 + 420 * a.gust);
    set('leaves', 0.075 * a.gust ** 1.6 * a.leaves * open, 3600 + 1700 * a.gust);
    set('river', 0.17 * a.river * open, 800 + 120 * Math.sin(now * 0.9));
    set('gurgle', 0.2 * a.river * open * (0.6 + 0.4 * Math.sin(now * 2.7) * Math.sin(now * 1.3)), 380 + 130 * Math.sin(now * 3.1) * Math.sin(now * 1.9), 0.06);
    set('rain', 0.11 * a.rain * open);
    set('fire', 0.42 * a.fire);
    // Waves come in one after another and run out over stones.
    if (this.nextWave < now) {
      this.nextWave = now + k.rng.range(4.2, 6.6);
      if (a.sea > 0.02) {
        const g = l.sea.gain.gain;
        g.cancelScheduledValues(now);
        g.setTargetAtTime(0.3 * a.sea * open, now, 0.7);
        g.setTargetAtTime(0.06 * a.sea * open, now + 1.7, 0.95);
        l.sea.filter.frequency.setTargetAtTime(1500, now, 0.7);
        l.sea.filter.frequency.setTargetAtTime(360, now + 1.6, 0.8);
      } else l.sea.gain.gain.setTargetAtTime(0, now, 0.5);
    }
    while (this.nextCrackle < now + 0.1) {
      if (this.nextCrackle < now - 1) this.nextCrackle = now;
      if (a.fire > 0.03) k.hiss('bandpass', this.nextCrackle, k.rng.range(1200, 5200), 2, 0.03, k.env(this.nextCrackle, 0.0008, a.fire * k.rng.range(0.08, 0.5), 0.016, this.out));
      this.nextCrackle += k.rng.range(0.02, 0.19);
    }
    if (this.nextCall < now) {
      const wait = a.night > 0.5 ? k.rng.range(0.7, 2.4) : k.rng.range(3, 9);
      this.nextCall = now + wait;
      if (a.hush > 0.3 || a.rain > 0.4) return;
      if (a.night > 0.5) this.cricket(now + 0.02);
      else if (a.leaves > 0.2) this.bird(now + 0.02);
    }
  }

  private place(level: number): AudioNode {
    const p = this.k.ctx.createStereoPanner();
    p.pan.value = this.k.rng.range(-0.9, 0.9);
    const g = this.k.ctx.createGain();
    g.gain.value = level;
    g.connect(p).connect(this.out);
    return g;
  }
  private cricket(t: number): void {
    const { k } = this;
    const out = this.place(k.rng.range(0.3, 1));
    const hz = k.rng.range(3900, 4700);
    for (let i = 0; i < k.rng.int(5, 12); i++) k.tone('sine', t + i * 0.047, hz, 0.04, k.env(t + i * 0.047, 0.006, 0.028, 0.03, out));
  }
  private bird(t: number): void {
    const { k } = this;
    const out = this.place(k.rng.range(0.25, 0.9));
    let at = t;
    const base = k.rng.range(2100, 3300);
    for (let i = 0; i < k.rng.int(2, 6); i++) {
      const len = k.rng.range(0.05, 0.16);
      k.tone('sine', at, base * k.rng.range(0.85, 1.25), len * 1.5, k.env(at, 0.012, 0.06, len, out), base * k.rng.range(0.8, 1.45), len);
      at += len + k.rng.range(0.03, 0.12);
    }
  }
}
