import { describe, expect, it } from 'vitest';
import { Events } from '../src/core/events';
import { FixedClock, STEP } from '../src/core/loop';
import { Rng } from '../src/core/rng';

describe('Rng', () => {
  it('repeats exactly for the same seed', () => {
    const a = new Rng(1274);
    const b = new Rng(1274);
    for (let i = 0; i < 1000; i++) expect(a.next()).toBe(b.next());
  });
  it('differs between seeds and stays in range', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    let same = 0;
    let sum = 0;
    for (let i = 0; i < 10000; i++) {
      const v = a.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      if (v === b.next()) same++;
      sum += v;
    }
    expect(same).toBeLessThan(3);
    expect(sum / 10000).toBeCloseTo(0.5, 1);
  });
  it('continues from a saved state', () => {
    const a = new Rng(7);
    a.next();
    const saved = a.save();
    const expected = [a.next(), a.next()];
    a.restore(saved);
    expect([a.next(), a.next()]).toEqual(expected);
  });
});

describe('FixedClock', () => {
  it('runs the same number of steps at any frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const clock = new FixedClock();
      let steps = 0;
      for (let i = 0; i < fps * 10; i++) steps += clock.advance(1 / fps).steps;
      expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
    }
  });
  it('drops time after a long pause and keeps the blend in range', () => {
    const clock = new FixedClock();
    expect(clock.advance(10).steps).toBe(5);
    const { alpha } = clock.advance(STEP * 0.5);
    expect(alpha).toBeCloseTo(0.5, 5);
  });
});

describe('Events', () => {
  it('delivers to listeners until they unsubscribe', () => {
    const bus = new Events<{ hit: number }>();
    let total = 0;
    const off = bus.on('hit', (n) => (total += n));
    bus.emit('hit', 3);
    off();
    bus.emit('hit', 5);
    expect(total).toBe(3);
  });
});
