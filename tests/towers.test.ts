import { describe, expect, it } from 'vitest';
import { MeshBuilder } from '../src/actors/builder';
import { Mover, REST_COMMAND, type Command } from '../src/actors/mover';
import { PLACE_IDS, PLACES } from '../src/content/places';
import { holeOf, joists, floorOf, furnish, inside, tower, wayTo, type Tower } from '../src/content/towers';
import type { Action } from '../src/content/controls';
import { Rng } from '../src/core/rng';
import { Solids } from '../src/world/solids';

const flat = { height: () => 0 };
const press = (c: Partial<Command>, ...actions: Action[]): Command => {
  const left = new Set(actions);
  return { ...REST_COMMAND, ...c, take: (a) => left.delete(a) };
};
const build = (t: Tower): Solids => {
  const s = new Solids(flat);
  const b = new MeshBuilder();
  tower(b, s, t, () => 0, new Rng(1));
  furnish(b, s, t, () => 0, new Rng(2));
  return s;
};
const all = PLACE_IDS.flatMap((id) => (PLACES[id].towers ?? []).map((t) => [id, t] as const));
const step = (m: Mover, n: number, c: Command): void => {
  for (let i = 0; i < n; i++) m.step(1 / 60, c);
};
/** Lets somebody find his own way, and says how long he took. */
function walk(m: Mover, t: Tower, to: { x: number; y: number; z: number }, pace = 1): number {
  for (let i = 0; i < 60 * 60; i++) {
    const w = wayTo([t], [0], m, { ...to, high: to.y });
    if (w === 'no') return -1;
    const at = w === 'straight' ? to : w;
    const d = Math.hypot(at.x - m.x, at.z - m.z);
    if (w === 'straight' && Math.abs(m.y - to.y) < 0.3) return i / 60;
    m.step(1 / 60, press({ x: ((at.x - m.x) / d) * pace, z: ((at.z - m.z) / d) * pace }));
  }
  return Infinity;
}

describe.each(all)('the tower in %s', (id, t) => {
  const top = t.rooms.length - 1;
  it('is climbed from the outside, all the way up', () => {
    const m = new Mover(build(t), () => -1e4);
    const [x, z] = inside(t, -0.7, -t.half - 0.6);
    m.place(x, z, t.turn, 1);
    m.step(1 / 60, press({}, 'interact'));
    expect(m.mode).toBe('hang');
    let high = 0;
    for (let i = 0; i < 60 * 40 && m.mode !== 'ground'; i++) {
      m.step(1 / 60, press({ stick: { x: 0, y: 1 }, x: Math.sin(t.turn), z: Math.cos(t.turn) }));
      high = Math.max(high, m.y);
      // Past the windows: he would rather go in, so he moves on along the wall.
    }
    expect(high).toBeGreaterThan(floorOf(top) - 0.6);
    expect(m.y).toBeCloseTo(floorOf(top), 1);
  });
  it('is entered through its open windows', () => {
    for (const l of t.windows ?? []) {
      const s = build(t);
      const h = s.holds.find((o) => o.over === 'window' && Math.abs(o.y - floorOf(l) - 0.95) < 0.01 && o.nx * -Math.sin(t.turn) + o.nz * -Math.cos(t.turn) > 0.9)!;
      expect(h).toBeDefined();
      const m = new Mover(s, () => -1e4);
      m.place(h.x + h.nx * 0.4, h.z + h.nz * 0.4, t.turn, 1);
      m.y = h.y - 1.92;
      m.leap(0, 0, 0);
      step(m, 60, press({ x: -h.nx, z: -h.nz, stick: { x: 0, y: 0 } }));
      expect(m.mode).toBe('hang');
      m.step(1 / 60, press({}, 'interact'));
      step(m, 120, press({}));
      expect(m.y).toBeCloseTo(floorOf(l), 1);
      expect(m.crouched).toBe(true);
    }
  });
  it('has stairs somebody can find, up and down', () => {
    const m = new Mover(build(t), () => -1e4);
    const [x, z] = inside(t, 6, -7);
    m.place(x, z, 0, 1);
    for (let l = 0; l <= top; l++) {
      const [ax, az] = inside(t, 0, 0.3);
      expect(walk(m, t, { x: ax, y: floorOf(l), z: az }), `up to ${l}`).toBeLessThan(30);
    }
    const [ox, oz] = inside(t, -7, 6);
    const time = walk(m, t, { x: ox, y: 0, z: oz });
    expect(time).toBeGreaterThan(0);
    expect(time).toBeLessThan(60);
    // The same at a stroll, as men do who go back to their posts.
    const [tx, tz] = inside(t, 0.2, 0.5);
    expect(walk(m, t, { x: tx, y: floorOf(top), z: tz }, 0.5)).toBeLessThan(60);
  });
  it('lets him up every flight, close to the wall as well as in the middle', () => {
    for (let l = 0; l < t.rooms.length - 1; l++) for (const out of [0, 0.5]) {
      const m = new Mover(build(t), () => -1e4);
      const side = l % 2 ? 1 : -1;
      const [x, z] = inside(t, side * (t.half - 0.75), 2.7);
      m.place(x, z, t.turn + Math.PI, 1);
      m.y = floorOf(l) + 0.05;
      const [ax, az] = inside({ x: 0, z: 0, turn: t.turn }, side * out, -1);
      step(m, 200, press({ x: ax, z: az }));
      expect(m.y, `floor ${l}, leaning ${out}`).toBeCloseTo(floorOf(l + 1), 1);
      const [dx, dz] = [m.x - t.x, m.z - t.z];
      expect(Math.max(Math.abs(dx * Math.cos(t.turn) - dz * Math.sin(t.turn)), Math.abs(dx * Math.sin(t.turn) + dz * Math.cos(t.turn)))).toBeLessThan(t.half);
    }
  });
  it('has no beam across a stair opening', () => {
    for (const side of [-1, 1]) {
      const hole = holeOf(t.half);
      const across = joists(t.half, side).filter((j) => j.z > hole.z0 && j.z < hole.z1 && Math.max(side * (j.x + j.half), side * (j.x - j.half)) > hole.x0 + 0.01);
      expect(across).toEqual([]);
    }
  });
  it('has its straw where he can get to', () => {
    if (!t.straw) return;
    const { bounds } = PLACES[id];
    const [x, z] = inside(t, 0, -t.half - 3.1);
    expect(Math.hypot(x - bounds.x, z - bounds.z) + 1).toBeLessThan(bounds.r);
  });
  it('lets him jump into the straw from the top', () => {
    if (!t.straw) return;
    const m = new Mover(build(t), () => -1e4);
    const h = m['solids'].holds.filter((o) => o.over === 'window').sort((a, b) => b.y - a.y).find((o) => o.nx * -Math.sin(t.turn) + o.nz * -Math.cos(t.turn) > 0.9)!;
    m.place(h.x + h.nx * 0.4, h.z + h.nz * 0.4, t.turn, 1);
    m.y = h.y - 1.92;
    m.leap(0, 0, 0);
    step(m, 60, press({ x: -h.nx, z: -h.nz, stick: { x: 0, y: 0 } }));
    expect(m.mode).toBe('hang');
    m.step(1 / 60, press({ stick: { x: 0, y: -1 } }, 'jump'));
    let fell = 0;
    for (let i = 0; i < 240 && m.mode === 'air'; i++) {
      m.step(1 / 60, press({}));
      fell = Math.max(fell, m.fell);
    }
    expect(fell).toBe(0);
    expect(m.y).toBeCloseTo(0.95, 1);
  });
  it('lands in the straw from a window, also while the stick still pulls away from the wall', () => {
    if (!t.straw) return;
    const m = new Mover(build(t), () => -1e4);
    const h = m['solids'].holds.filter((o) => o.over === 'window').sort((a, b) => a.y - b.y).find((o) => o.nx * -Math.sin(t.turn) + o.nz * -Math.cos(t.turn) > 0.9)!;
    m.place(h.x + h.nx * 0.4, h.z + h.nz * 0.4, t.turn, 1);
    m.y = h.y - 1.92;
    m.leap(0, 0, 0);
    step(m, 60, press({ x: -h.nx, z: -h.nz, stick: { x: 0, y: 0 } }));
    expect(m.mode).toBe('hang');
    // Pulls back, and Space comes only after his hands have started down.
    const away = { x: h.nx, z: h.nz, stick: { x: 0, y: -1 } };
    step(m, 14, press(away));
    m.step(1 / 60, press(away, 'jump'));
    for (let i = 0; i < 240 && m.mode !== 'ground'; i++) m.step(1 / 60, press(away));
    expect(m.y).toBeGreaterThan(0.8);
  });
  it('lets him wade through the straw to the wall', () => {
    if (!t.straw) return;
    const s = build(t);
    const m = new Mover(s, () => -1e4);
    const o = s.soft[0]!;
    const [nx, nz] = [-Math.sin(t.turn), -Math.cos(t.turn)];
    m.place(o.x + nx * 3, o.z + nz * 3, t.turn, 1);
    step(m, 200, press({ x: -nx, z: -nz }));
    expect((m.x - o.x) * nx + (m.z - o.z) * nz).toBeLessThan(-0.8);
  });
});
