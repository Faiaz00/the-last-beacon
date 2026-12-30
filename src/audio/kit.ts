import { Rng } from '../core/rng';

/** What every sound is made from: a clock, a strip of noise and some luck. No recordings anywhere. */
export class Kit {
  readonly white: AudioBuffer;
  readonly rng = new Rng(90210);
  private readonly strings = new Map<string, AudioBuffer>();
  /** When the last thing that was asked for will have ended. */
  until = 0;

  constructor(readonly ctx: BaseAudioContext) {
    this.white = this.fill(3, () => this.rng.range(-1, 1));
  }

  private fill(seconds: number, sample: (i: number) => number, channels = 1): AudioBuffer {
    const n = Math.round(seconds * this.ctx.sampleRate);
    const b = this.ctx.createBuffer(channels, n, this.ctx.sampleRate);
    for (let c = 0; c < channels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = sample(i);
    }
    return b;
  }

  /** An open valley with hills around it: a few early answers, then a soft tail. */
  room(seconds = 2.4): AudioBuffer {
    const { ctx, rng } = this;
    const rate = ctx.sampleRate;
    let low = 0;
    const b = this.fill(seconds, (i) => {
      const t = i / rate;
      // The tail loses its brightness as it fades.
      const a = Math.exp(-t * 9) * 0.55 + 0.05;
      low += (rng.range(-1, 1) - low) * a;
      return low * Math.exp((-t * 5.2) / (seconds * 0.8)) * Math.min(1, t * 90) * 0.9;
    }, 2);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (const [at, g] of [[0.021, 0.5], [0.037, -0.36], [0.058, 0.3], [0.091, -0.2]] as const) d[Math.round((at + c * 0.004) * rate)]! += g;
    }
    return b;
  }

  /** A gain that starts at zero, jumps up and dies away. */
  env(t: number, attack: number, level: number, decay: number, out: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay / 4);
    g.connect(out);
    return g;
  }

  tone(type: OscillatorType, t: number, freq: number, seconds: number, out: AudioNode, to?: number, glide = seconds): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
    o.connect(out);
    o.start(t);
    o.stop(t + seconds);
    this.until = Math.max(this.until, t + seconds);
    return o;
  }

  /** A stretch of noise through one filter whose pitch may travel. */
  hiss(type: BiquadFilterType, t: number, freq: number, q: number, seconds: number, out: AudioNode, path: readonly (readonly [number, number])[] = []): BiquadFilterNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.white;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    for (const [at, hz] of path) f.frequency.exponentialRampToValueAtTime(hz, t + at);
    s.connect(f).connect(out);
    s.start(t, this.rng.range(0, 2));
    s.stop(t + seconds);
    this.until = Math.max(this.until, t + seconds);
    return f;
  }

  /** Metal: tones that do not fit each other, the high ones dying first. */
  metal(t: number, base: number, level: number, decay: number, out: AudioNode, bright = 1, count = 7): void {
    const ratios = [1, 1.51, 2.76, 3.92, 5.4, 7.13, 8.93, 11.6, 13.3];
    ratios.slice(0, count).forEach((r, i) => {
      const hz = base * r * this.rng.range(0.994, 1.006);
      if (hz > 16000) return;
      const life = decay / (1 + i * 0.42);
      this.tone('sine', t, hz, life * 1.6, this.env(t, 0.0012, (level * bright ** i) / (1 + i * 0.55), life, out));
    });
  }

  /** A plucked string, worked out once per pitch and kept. */
  string(hz: number, damp = 0.5, seconds = 2.2): AudioBuffer {
    const key = `${hz.toFixed(1)},${damp}`;
    let b = this.strings.get(key);
    if (b) return b;
    const rate = this.ctx.sampleRate;
    const n = Math.max(2, Math.round(rate / hz));
    const loop = new Float32Array(n);
    let low = 0;
    // Plucked near the bridge: the noise is combed, so it twangs.
    for (let i = 0; i < n; i++) loop[i] = low += (this.rng.range(-1, 1) - low) * 0.65;
    const comb = Float32Array.from(loop, (v, i) => v - loop[(i + Math.round(n * 0.83)) % n]!);
    let p = 0;
    const keep = 0.5 ** (1 / (hz * (0.32 + damp)));
    b = this.fill(seconds, (i) => {
      const next = (p + 1) % n;
      const v = comb[p]!;
      comb[p] = (v * 0.52 + comb[next]! * 0.48) * keep;
      p = next;
      return v * Math.min(1, (seconds - i / rate) * 8) * 0.8;
    });
    this.strings.set(key, b);
    return b;
  }

  play(b: AudioBuffer, t: number, level: number, out: AudioNode, bend?: readonly [number, number]): void {
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    if (bend) {
      s.playbackRate.setValueAtTime(bend[0], t);
      s.playbackRate.linearRampToValueAtTime(1, t + bend[1]);
    }
    const g = this.ctx.createGain();
    g.gain.value = level;
    s.connect(g).connect(out);
    s.start(t);
    this.until = Math.max(this.until, t + b.duration * 1.1);
  }
}
