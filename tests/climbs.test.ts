import { describe, expect, it } from 'vitest';
import { MeshBuilder } from '../src/actors/builder';
import { Mover, REST_COMMAND, type Command } from '../src/actors/mover';
import { beside, CLIMBS, STAND } from '../src/content/climbs';
import type { Action } from '../src/content/controls';
import { PLACE_IDS, PLACES, stage, type PlaceId } from '../src/content/places';
import { Rng } from '../src/core/rng';
import { Solids } from '../src/world/solids';

const press = (c: Partial<Command>, ...actions: Action[]): Command => {
  const left = new Set(actions);
  return { ...REST_COMMAND, ...c, take: (a) => left.delete(a) };
};
/** Everything solid in a place, as in the game. */
interface Whole { s: Solids; h: (x: number, z: number) => number; mesh: number[]; fires: ReturnType<NonNullable<ReturnType<typeof stage>['fires']>> }
const cache = new Map<PlaceId, Whole>();
const whole = (id: PlaceId): Whole => {
  let w = cache.get(id);
  if (!w) {
    const def = stage(PLACES[id]);
    const h = def.terrain.height;
    const s = new Solids({ height: h });
    const b = new MeshBuilder();
    def.props?.(b, h, new Rng(def.seed), s);
    def.things?.(b, h, new Rng(def.seed), s);
    cache.set(id, (w = { s, h, mesh: b['pos'], fires: def.fires?.(h) ?? [] }));
  }
  return w;
};

describe.each(PLACE_IDS)('%s', (id) => {
  const place = PLACES[id];
  const { s, h, mesh, fires } = whole(id);
  it('has something under every fire', () => {
    const bad = fires.filter((f) => {
      if (f.work !== undefined || f.y - h(f.x, f.z) < 0.35) return false;
      for (let i = 0; i < mesh.length; i += 3) if (Math.abs(mesh[i + 1]! - f.y + 0.1) < 0.35 && Math.hypot(mesh[i]! - f.x, mesh[i + 2]! - f.z) < f.radius + 0.25) return false;
      return true;
    });
    expect(bad.map((f) => `${f.x.toFixed(1)}, ${f.z.toFixed(1)}, ${(f.y - h(f.x, f.z)).toFixed(1)} above the ground`)).toEqual([]);
  });
  it('lets nobody stand in a fire', () => {
    for (const f of fires) {
      const y = h(f.x, f.z);
      if (f.work === undefined && f.y - y < 0.35) expect(s.push({ x: f.x + 0.1, y, z: f.z }, 0.3, 1.75, 0.42), `${f.x}, ${f.z}`).toBe(true);
    }
  });
  it('has room around everybody and everything', () => {
    const bad: string[] = [];
    const see = (what: string, x: number, z: number, up = 0): void => {
      const y = h(x, z) + up;
      const at = s.floor(x, z, y + 0.3, 0).y;
      if (Math.abs(at - y) > 0.25) bad.push(`${what}: stands at ${at.toFixed(2)}, not ${y.toFixed(2)}`);
      if (s.push({ x, y: at, z }, 0.3, 1.75, 0.42)) bad.push(`${what}: something is in the way at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      if (Math.hypot(x - place.bounds.x, z - place.bounds.z) > place.bounds.r) bad.push(`${what}: out of bounds`);
    };
    for (const c of place.camps) for (const w of c.who) {
      see(c.title, w.x, w.z, w.up);
      for (const [x, z] of w.walk ?? []) see(`${c.title}, on his round`, x, z);
    }
    for (const p of place.people) see(p.name, p.x, p.z);
    expect(bad).toEqual([]);
  });
  const c = CLIMBS[id];
  if (!c) return;
  it.each(c.stands.map((t, i) => [i, t] as const))('stand %d is climbed from behind', (_, t) => {
    const m = new Mover(s, () => -1e4);
    const back = STAND.half + 0.08 + STAND.gap * (t.bars ?? 0);
    const [x, z] = beside(t, 0, -back - 0.8);
    m.place(x, z, t.turn, 1);
    m.y = h(x, z);
    for (let i = 0; i < 10; i++) m.step(1 / 60, press({}));
    m.step(1 / 60, press({}, 'interact'));
    expect(m.mode).toBe('hang');
    const on = { stick: { x: 0, y: 1 }, x: Math.sin(t.turn), z: Math.cos(t.turn) };
    for (let i = 0; i < 60 * 20 && m.mode !== 'ground'; i++) m.step(1 / 60, i % 30 === 29 && m.mode === 'hang' ? press(on, 'jump') : press(on));
    expect(m.y).toBeCloseTo(h(t.x, t.z) + t.h, 1);
  });
  it.each(c.walks ?? [])('the walk from %d to %d holds', (i, j) => {
    for (const [a, b] of [[c.stands[i]!, c.stands[j]!], [c.stands[j]!, c.stands[i]!]] as const) {
      const m = new Mover(s, () => -1e4);
      m.place(a.x, a.z, 0, 1);
      m.y = h(a.x, a.z) + a.h;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      let low = Infinity;
      for (let k = 0; k < 60 * 20 && Math.hypot(b.x - m.x, b.z - m.z) > 0.6; k++) {
        m.step(1 / 60, press({ x: ((b.x - a.x) / d) * 0.6, z: ((b.z - a.z) / d) * 0.6 }));
        low = Math.min(low, m.y);
      }
      expect(Math.hypot(b.x - m.x, b.z - m.z)).toBeLessThan(0.7);
      expect(low).toBeGreaterThan(Math.min(h(a.x, a.z) + a.h, h(b.x, b.z) + b.h) - 0.2);
    }
  });
});
