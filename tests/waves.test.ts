import { describe, expect, it } from 'vitest';
import { Bout, type Camp } from '../src/combat/bout';
import { Fight } from '../src/combat/fight';
import { PLACES, type PlaceId } from '../src/content/places';
import { Journey } from '../src/game/journey';
import { Solids } from '../src/world/solids';
import { figure, Hands, STEP } from './bot';

const CAMPS: Camp[] = [
  { title: 'guard', who: [{ enemy: 0, x: 0, z: 9, heading: 0 }], line: '', farewell: '' },
  { title: 'first', waits: true, then: 2, who: [{ enemy: 1, x: 3, z: 12, heading: 0 }], line: '', farewell: '' },
  { title: 'second', waits: true, who: [{ enemy: 2, x: -3, z: 12, heading: 0 }], line: '', farewell: '' },
];

/** A yard with a guard and two waves that only a bell can bring. */
function yard(o: { called?: number[]; cleared?: number[] } = {}) {
  const solids = new Solids({ height: () => 0 });
  const fight = new Fight(5);
  fight.add(figure('toma', solids), 'toma', 0).input = new Hands();
  for (let i = 0; i < 3; i++) fight.add(figure('swordsman', solids), 'swordsman', 1);
  const bout = new Bout(fight, CAMPS, solids, { x: 0, z: -6, heading: 0 }, { delay: 30, cleared: o.cleared, called: o.called });
  let t = 0;
  const run = (n: number): void => {
    for (let i = 0; i < n; i++) {
      fight.player.health = fight.player.kind.health;
      fight.step(STEP, (t += STEP));
      bout.step();
    }
  };
  const fell = (i: number): void => {
    const f = fight.fighters[i + 1]!;
    f.health = 0;
    f.away = true;
  };
  return { fight, bout, run, fell, there: () => fight.fighters.slice(1).map((f) => !f.away) };
}

describe('waves', () => {
  it('stay away until they are called, and do not count as beaten', () => {
    const y = yard();
    y.run(60);
    expect(y.there()).toEqual([true, false, false]);
    y.fell(0);
    y.run(400);
    expect([...y.bout.cleared]).toEqual([0]);
    expect(y.there()).toEqual([false, false, false]);
  });
  it('come one after the other once the bell has rung', () => {
    const y = yard({ cleared: [0] });
    y.run(10);
    y.bout.summon(1, 110);
    y.run(60);
    expect(y.there()[1]).toBe(false);
    y.run(80);
    expect(y.there()).toEqual([false, true, false]);
    y.fell(1);
    y.run(60);
    expect(y.there()[2]).toBe(false);
    y.run(400);
    expect(y.there()[2]).toBe(true);
    y.fell(2);
    y.run(200);
    expect([...y.bout.cleared].sort()).toEqual([0, 1, 2]);
  });
  it('a wave already called is there when he comes back', () => {
    const y = yard({ cleared: [0], called: [1] });
    y.run(5);
    expect(y.there()).toEqual([false, true, false]);
  });
});

describe('work', () => {
  it('is remembered, and brings back whoever it called', () => {
    for (const [id, p] of Object.entries(PLACES) as [PlaceId, (typeof PLACES)[PlaceId]][]) p.works?.forEach((w, i) => {
      const j = new Journey(null);
      expect(j.worked(id, i)).toBe(false);
      j.work(id, i);
      expect(j.worked(id, i)).toBe(true);
      const called = j.called(id, new Set());
      if (w.camp !== undefined) {
        expect(p.camps[w.camp]!.waits, `${id} ${w.text}`).toBe(true);
        // Ships burn in any order, the alarms come in theirs.
        expect(called).toEqual([w.kind === 'burn' ? p.works!.find((o) => o.kind === 'burn')!.camp : w.camp]);
        expect(j.summons(id, i)).toBe(called[0]);
      } else expect(called).toEqual([]);
    });
  });
  it('every waiting camp can be called by something', () => {
    for (const p of Object.values(PLACES)) {
      const by = new Set([...(p.works ?? []).map((w) => w.camp), ...p.camps.map((c) => c.then), ...(p.fire ? [p.camps.findIndex((c) => c.stand)] : [])]);
      p.camps.forEach((c, i) => c.waits && expect(by.has(i), `${p.name}: ${c.title}`).toBe(true));
    }
  });
  it('the last stand: nobody before the wood has caught, then one group after the other', () => {
    const j = new Journey(null);
    const { camps } = PLACES.beacon;
    const stand = camps.flatMap((c, i) => (c.stand ? [i] : []));
    expect(stand.length).toBe(3);
    expect(j.called('beacon', new Set([0]))).toEqual([]);
    j.taken.add('did:spark');
    expect(j.called('beacon', new Set([0]))).toEqual([stand[0]]);
    expect(j.called('beacon', new Set([0, stand[0]!, stand[1]!]))).toEqual([stand[2]]);
    // They come for the fire. The hill itself counts as free without them.
    j.clear('beacon', 0);
    expect(j.beaten('beacon')).toBe(true);
    stand.slice(0, -1).forEach((i, n) => expect(camps[i]!.then).toBe(stand[n + 1]));
  });
  it('everyone in a cage has a way out', () => {
    for (const p of Object.values(PLACES)) for (const q of p.people) if (q.held) expect(p.works?.[q.held.work]?.kind).toBe('free');
  });
});
