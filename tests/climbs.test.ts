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
  it('holds him on every edge but the one he climbed up, however he pushes, runs, dashes and strikes', () => {
    const fell: string[] = [];
    const spots = [
      ...c.stands.map((t, i) => ({ name: `stand ${i}`, x: t.x, z: t.z, y: h(t.x, t.z) + t.h, back: t.turn + Math.PI })),
      ...(c.walks ?? []).flatMap(([i, j]) => [0.25, 0.5, 0.75].map((k) => {
        const [a, b] = [c.stands[i]!, c.stands[j]!];
        const [ya, yb] = [h(a.x, a.z) + a.h, h(b.x, b.z) + b.h];
        return { name: `walk ${i} to ${j} at ${k}`, x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: ya + (yb - ya) * k, back: null };
      })),
    ];
    for (const o of spots) for (let n = 0; n < 24; n++) for (const how of ['walk', 'run', 'dash', 'lunge'] as const) {
      const a = (n / 24) * Math.PI * 2;
      // The back of a stand is the way up and down.
      if (o.back !== null && Math.cos(a - o.back) > 0.05) continue;
      const m = new Mover(s, () => -1e4);
      m.place(o.x, o.z, a, o.y + 0.2);
      m.y = o.y;
      const go = { x: Math.sin(a), z: Math.cos(a), run: how === 'run' };
      let low = Infinity;
      for (let k = 0; k < 75; k++) {
        if (how === 'lunge' && k === 5) Object.assign(m.drive, { x: go.x * 9, z: go.z * 9 }), m.hold();
        if (how === 'lunge' && k === 30) m.release();
        m.step(1 / 60, press(go, ...(how === 'dash' && k % 25 === 5 ? ['dodge' as const] : [])));
        // Along the planks he comes to a stand, and from there the way down behind is open.
        if (c.stands.some((t) => Math.hypot(m.x - t.x, m.z - t.z) < 1.3) && o.back === null) break;
        low = Math.min(low, m.y);
      }
      if (low < o.y - 0.6) fell.push(`${o.name}, ${how} toward ${Math.round((a * 180) / Math.PI)}`);
    }
    expect(fell).toEqual([]);
  });
  it('lets him jump over the rope if he wants to, and arrows and eyes pass', () => {
    for (const [i, j] of c.walks ?? []) {
      const [a, b] = [c.stands[i]!, c.stands[j]!];
      const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      const y = s.floor(x, z, 1e4, 0).y;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const [ox, oz] = [-(b.z - a.z) / d, (b.x - a.x) / d];
      expect(s.clear(x, y + 0.6, z, x + ox * 2, y + 0.6, z + oz * 2, 0.02, true)).toBe(1);
      const m = new Mover(s, () => -1e4);
      m.place(x, z, Math.atan2(ox, oz), y);
      m.y = y;
      for (let k = 0; k < 90; k++) m.step(1 / 60, press({ x: ox, z: oz }, ...(k === 4 ? ['jump' as const] : [])));
      expect(m.y).toBeLessThan(y - 1.5);
    }
  });
});
