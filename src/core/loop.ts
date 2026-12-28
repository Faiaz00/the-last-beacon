export const STEP = 1 / 60;
const MAX_STEPS = 5;

/** Fixed 60 Hz stepping. Leftover time becomes the blend factor for rendering. */
export class FixedClock {
  private left = 0;

  /** Returns how many steps to run and how far (0 to 1) the picture is into the next one. */
  advance(seconds: number): { steps: number; alpha: number } {
    this.left += Math.max(0, seconds);
    let steps = Math.floor(this.left / STEP + 1e-9);
    if (steps > MAX_STEPS) {
      // After a long pause, drop the lost time instead of racing to catch up.
      steps = MAX_STEPS;
      this.left = 0;
    } else {
      this.left = Math.max(0, this.left - steps * STEP);
    }
    return { steps, alpha: Math.min(1, this.left / STEP) };
  }
}

export function startLoop(step: () => void, render: (alpha: number, frameSeconds: number) => void, rate: () => number = () => 1): () => void {
  const clock = new FixedClock();
  let last = performance.now();
  let id = 0;
  const tick = (now: number): void => {
    id = requestAnimationFrame(tick);
    // The first picture can carry a time from before the loop began.
    const dt = Math.max(0, now - last) / 1000;
    last = now;
    const { steps, alpha } = clock.advance(Math.min(dt, 0.25) * rate());
    for (let i = 0; i < steps; i++) step();
    render(alpha, dt);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}
