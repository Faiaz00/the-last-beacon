import { FIRST_CUT } from '../content/moves';
import type { Rng } from '../core/rng';

export type CutPhase = 'settle' | 'still' | 'fake' | 'strike' | 'won' | 'early' | 'late';

/**
 * Two people standing still. He holds, waits for the other to truly move, and lets go.
 * Knows nothing about bodies: `held` goes in, a phase comes out.
 */
export class FirstCut {
  phase: CutPhase = 'settle';
  frame = 0;
  /** He has taken hold, so letting go now means something. */
  holding = false;
  private waitFor: number;
  private fakes: number;
  private readonly window: number;

  constructor(private readonly rng: Rng, readonly index: number, fakes = 0) {
    this.window = FIRST_CUT.window[Math.min(index, FIRST_CUT.window.length - 1)]!;
    this.fakes = fakes;
    this.waitFor = this.span();
  }

  private span(): number {
    const [a, b] = this.index ? FIRST_CUT.next : FIRST_CUT.wait;
    return Math.round(this.rng.range(a, b));
  }

  get done(): boolean {
    return this.phase === 'won' || this.phase === 'early' || this.phase === 'late';
  }

  step(held: boolean): CutPhase {
    if (this.done) return this.phase;
    this.frame++;
    const letGo = this.holding && !held;
    if (held) this.holding = true;
    if (this.phase === 'strike') {
      if (letGo) return this.go('won');
      return this.frame > this.window ? this.go('late') : this.phase;
    }
    if (letGo) {
      // Settling in, he may still change his mind.
      if (this.phase === 'settle') {
        this.holding = false;
        return this.phase;
      }
      return this.go('early');
    }
    if (this.phase === 'settle') {
      if (this.frame >= (this.index ? 12 : FIRST_CUT.settle)) this.go('still');
    } else if (this.phase === 'fake') {
      if (this.frame >= FIRST_CUT.fakeFrames) {
        this.waitFor = this.span();
        this.go('still');
      }
    } else if (this.frame >= this.waitFor) {
      if (this.fakes > 0 && this.rng.next() < FIRST_CUT.fakeChance) {
        this.fakes--;
        this.go('fake');
      } else this.go('strike');
    }
    return this.phase;
  }

  private go(p: CutPhase): CutPhase {
    this.phase = p;
    this.frame = 0;
    return p;
  }
}
