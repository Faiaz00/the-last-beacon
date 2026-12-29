import { describe, expect, it } from 'vitest';
import { Mover, REST_COMMAND, type Command } from '../src/actors/mover';
import type { Action } from '../src/content/controls';
import { MOVE } from '../src/content/movement';
import { Solids } from '../src/world/solids';

const flat = { height: () => 0 };
const dry = (): number => -1e4;
const press = (c: Partial<Command>, ...actions: Action[]): Command => {
  const left = new Set(actions);
  return { ...REST_COMMAND, ...c, take: (a) => left.delete(a) };
};
function run(m: Mover, frames: number, c: Command): void {
  for (let i = 0; i < frames; i++) m.step(1 / 60, c);
}

describe('walking', () => {
  it('responds within two frames and reaches full speed', () => {
    const m = new Mover(new Solids(flat), dry);
    run(m, 2, press({ z: 1 }));
    expect(m.z).toBeGreaterThan(0.004);
    run(m, 40, press({ z: 1 }));
    expect(m.speed).toBeCloseTo(MOVE.walk, 2);
    run(m, 40, press({ z: 1, run: true }));
    expect(m.speed).toBeCloseTo(MOVE.run, 2);
    run(m, 40, press({}));
    expect(m.speed).toBeLessThan(0.01);
  });
  it('is stopped by walls and slides along them', () => {
    const s = new Solids(flat);
    s.add({ kind: 'box', x: 0, z: 3, turn: 0.4, hx: 4, hz: 0.3, y0: 0, y1: 3 });
    const m = new Mover(s, dry);
    run(m, 100, press({ z: 1, run: true }));
    const c = Math.cos(0.4);
    const n = Math.sin(0.4);
    const across = m.x * n + (m.z - 3) * c;
    expect(across).toBeLessThan(-0.55);
    expect(Math.abs(m.x)).toBeGreaterThan(1);
  });
  it('steps up stairs but not walls', () => {
    const s = new Solids(flat);
    for (let i = 0; i < 5; i++) s.add({ kind: 'box', x: 0, z: 2 + i * 0.35, turn: 0, hx: 2, hz: 0.18, y0: 0, y1: 0.2 * (i + 1) });
    s.add({ kind: 'box', x: 0, z: 5, turn: 0, hx: 2, hz: 1.4, y0: 0, y1: 1 });
    const m = new Mover(s, dry);
    run(m, 150, press({ z: 1 }));
    expect(m.y).toBeCloseTo(1, 3);
  });
  it('cannot walk up a cliff', () => {
    const m = new Mover(new Solids({ height: (_, z) => Math.max(0, z - 2) * 2 }), dry);
    run(m, 300, press({ z: 1, run: true }));
    expect(m.y).toBeLessThan(1);
  });
  it('wades, but stops before deep water', () => {
    const m = new Mover(new Solids({ height: (_, z) => -Math.max(0, z) * 0.2 }), () => 0);
    run(m, 900, press({ z: 1 }));
    expect(m.depth).toBeGreaterThan(0.8);
    expect(m.depth).toBeLessThan(MOVE.wade + 0.02);
  });
  it('walks along the edge of deep water instead of sticking to it', () => {
    const wet = (): number => 0;
    for (const side of [1, -1]) {
      const m = new Mover(new Solids({ height: (_, z) => -Math.max(0, z) * 0.2 }), wet);
      m.place(0, 5.4, 0);
      run(m, 240, press({ x: side * Math.SQRT1_2, z: Math.SQRT1_2 }));
      expect(m.x * side, 'along a shore').toBeGreaterThan(3);
      expect(m.depth).toBeLessThan(MOVE.wade + 0.02);
      // A jetty with a drop on three sides.
      const s = new Solids({ height: () => -4 });
      s.add({ kind: 'box', x: 0, z: 0, turn: 0, hx: 6, hz: 2, y0: -4, y1: 0.4 });
      const j = new Mover(s, wet);
      j.place(0, 1.5, 0, 0.4);
      run(j, 90, press({ x: side * Math.SQRT1_2, z: Math.SQRT1_2 }));
      expect(j.x * side, 'along a jetty').toBeGreaterThan(1.5);
      expect(j.y).toBeCloseTo(0.4, 3);
      run(j, 300, press({ x: side * Math.SQRT1_2, z: Math.SQRT1_2 }));
      expect(j.y, 'never off its end').toBeCloseTo(0.4, 3);
    }
  });
});

describe('dodging and jumping', () => {
  it('dodges the set distance in 18 frames and is safe from frame 3 to 12', () => {
    const m = new Mover(new Solids(flat), dry);
    const c = press({ x: 1, face: { x: 0, z: 10 } }, 'dodge');
    m.step(1 / 60, c);
    const safe: number[] = [];
    while (m.mode === 'ground') m.step(1 / 60, c);
    while (m.mode === 'dodge') {
      m.step(1 / 60, c);
      if (m.safe) safe.push(m.frame);
    }
    expect([safe[0], safe.at(-1)]).toEqual([3, 12]);
    expect(m.x).toBeGreaterThan(2.1);
    expect(m.x).toBeLessThan(2.9);
  });
  it('turns a second dodge into a longer roll', () => {
    const m = new Mover(new Solids(flat), dry);
    m.step(1 / 60, press({ z: 1 }, 'dodge'));
    run(m, 18, press({ z: 1 }));
    m.step(1 / 60, press({ z: 1 }, 'dodge'));
    expect(m.mode).toBe('roll');
    const z = m.z;
    while (m.mode === 'roll') m.step(1 / 60, press({ z: 1 }));
    expect(m.z - z).toBeGreaterThan(MOVE.dodge.distance);
  });
  it('jumps when running and when standing, and lands', () => {
    const m = new Mover(new Solids(flat), dry);
    run(m, 40, press({ z: 1, run: true }));
    m.step(1 / 60, press({ z: 1, run: true }, 'jump'));
    let top = 0;
    for (let i = 0; i < 60; i++) {
      m.step(1 / 60, press({ z: 1, run: true }));
      top = Math.max(top, m.y);
    }
    expect(top).toBeGreaterThan(0.7);
    expect(m.mode).toBe('ground');
    expect(m.y).toBe(0);
  });
});

describe('climbing', () => {
  const wall = (top: number, ledge = true): Mover => {
    const s = new Solids(flat);
    s.add({ kind: 'box', x: 0, z: 3, turn: 0, hx: 2, hz: 1.5, y0: 0, y1: top, ledge });
    const m = new Mover(s, dry);
    m.place(0, 1.0, 0);
    return m;
  };
  it('climbs marked ledges and stands on top', () => {
    for (const top of [0.9, 1.6, 2.4]) {
      const m = wall(top);
      m.step(1 / 60, press({}, 'interact'));
      expect(m.mode).toBe('climb');
      while (m.mode === 'climb') m.step(1 / 60, press({}));
      run(m, 5, press({}));
      expect(m.y).toBeCloseTo(top, 3);
      expect(m.z).toBeGreaterThan(1.6);
    }
  });
  it('refuses unmarked or too high walls', () => {
    for (const m of [wall(1.6, false), wall(3)]) {
      m.step(1 / 60, press({}, 'interact'));
      expect(m.mode).toBe('ground');
    }
  });
  it('rolls out of a long fall when moving', () => {
    const m = wall(3.4);
    m.place(0, 3, 0);
    const seen = new Set<string>();
    for (let i = 0; i < 160; i++) {
      m.step(1 / 60, press({ z: 1, run: true }));
      seen.add(m.mode);
    }
    expect(seen.has('air')).toBe(true);
    expect(seen.has('roll')).toBe(true);
    expect(m.y).toBe(0);
  });
});

describe('a rail', () => {
  const rail = { kind: 'box', x: 0, z: 3, turn: 0, hx: 6, hz: 0.06, y0: 10, y1: 10.9, ledge: true } as const;
  const deck = { kind: 'box', x: 0, z: 0, turn: 0, hx: 6, hz: 3, y0: 9, y1: 10 } as const;
  it('high on a tower holds him, however fast he comes and with an eave behind it or not', () => {
    for (const eave of [false, true]) {
      const s = new Solids(flat);
      s.add(deck, rail);
      if (eave) s.add({ kind: 'box', x: 0, z: 4, turn: 0, hx: 6, hz: 0.9, y0: 9.2, y1: 9.4 });
      const m = new Mover(s, dry);
      m.place(0, 0, 0, 10);
      run(m, 200, press({ z: 1, run: true }));
      expect(m.y).toBeCloseTo(10, 2);
    }
  });
  it('is hurdled when the floor goes on behind it', () => {
    const s = new Solids(flat);
    s.add(deck, rail, { ...deck, z: 6 });
    const m = new Mover(s, dry);
    m.place(0, 0, 0, 10);
    run(m, 100, press({ z: 1, run: true }));
    expect(m.z).toBeGreaterThan(3.6);
    expect(m.y).toBeCloseTo(10, 2);
  });
});

describe('camera path', () => {
  it('stops at walls and land, but looks past thin things', () => {
    const s = new Solids(flat);
    s.add({ kind: 'box', x: 0, z: -2, turn: 0, hx: 3, hz: 0.2, y0: 0, y1: 3 }, { kind: 'round', x: 2, z: 0, r: 0.2, y0: 0, y1: 5, thin: true });
    expect(s.clear(0, 1.4, 0, 0, 1.4, -4, 0.2)).toBeCloseTo(0.4, 2);
    expect(s.clear(0, 1.4, 0, 4, 1.4, 0, 0.2)).toBe(1);
    expect(s.clear(0, 1.4, 2, 0, -1, 6, 0.2)).toBeLessThan(0.6);
  });
});
