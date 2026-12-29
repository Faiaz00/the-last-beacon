import { describe, expect, it } from 'vitest';
import { MOVE } from '../src/content/movement';
import { arena } from './bot';

const crew = (): ReturnType<typeof arena> => {
  const a = arena(['toma']);
  a.fight.player.mover.drawn = false;
  return a;
};
describe('weapons in every gait', () => {
  it.each(['weapon1', 'weapon2', 'weapon3', 'light'] as const)('%s on the run never slows him', (key) => {
    const a = crew();
    const m = a.fight.player.mover;
    a.hands.z = 1;
    a.hands.run = true;
    a.run(60);
    a.hands.press(key);
    let slowest = Infinity;
    a.run(50, () => (slowest = Math.min(slowest, m.speed)));
    expect(m.drawn).toBe(true);
    expect(m.running).toBe(true);
    expect(slowest).toBeGreaterThan(MOVE.run * 0.97);
  });
  it.each(['weapon1', 'weapon2', 'weapon3', 'light'] as const)('%s in a crouch keeps him low and moving', (key) => {
    const a = crew();
    const m = a.fight.player.mover;
    a.hands.press('crouch');
    a.hands.z = 1;
    a.run(40);
    a.hands.press(key);
    let slowest = Infinity;
    a.run(50, () => (slowest = Math.min(slowest, m.speed)));
    expect(m.drawn).toBe(true);
    expect(m.crouched).toBe(true);
    expect(slowest).toBeGreaterThan(MOVE.crouch * 0.95);
  });
  it('goes through all weapons quickly, one notch after another', () => {
    const a = crew();
    const p = a.fight.player;
    a.hands.z = 1;
    a.hands.run = true;
    a.run(40);
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      a.hands.press('nextWeapon');
      a.run(8);
      seen.push(p.arms);
    }
    expect(new Set(seen).size).toBe(3);
    expect(p.mover.running).toBe(true);
  });
});
describe('flow', () => {
  it('pushing on leaves the follow-through of a cut, standing still does not', () => {
    const time = (push: number): number => {
      const a = crew();
      const p = a.fight.player;
      p.mover.drawn = true;
      a.hands.press('light');
      a.run(12);
      a.hands.z = push;
      let n = 0;
      while (p.act && n < 60) a.run(1), n++;
      return n;
    };
    expect(time(1)).toBeLessThan(time(0) - 3);
  });
  it('comes out of a dash at running speed', () => {
    const a = crew();
    const m = a.fight.player.mover;
    a.hands.z = 1;
    a.hands.run = true;
    a.run(40);
    a.hands.press('dodge');
    a.run(3);
    while (m.mode === 'dodge') a.run(1);
    expect(m.speed).toBeGreaterThan(MOVE.run * 0.9);
  });
});
