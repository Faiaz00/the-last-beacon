import { describe, expect, it } from 'vitest';
import { GEAR } from '../src/content/gear';
import { coinsFor, CAMP_COINS } from '../src/content/gear';
import { CHAPTERS } from '../src/content/objectives';
import { PLACES } from '../src/content/places';
import type { KindName } from '../src/content/fighters';
import { chapterOf, deed, goal, placeOf, worksOf, type Owns } from '../src/game/goals';
import { Journey } from '../src/game/journey';

const own = (upgrades = 0, ...charms: string[]): Owns => ({ upgrades, charms: new Set(charms) });

describe('objectives', () => {
  it('name only things that exist, in few words', () => {
    for (const c of CHAPTERS) for (const { text, test: t } of c.steps) {
      expect(text.length).toBeLessThan(32);
      const at = placeOf(t);
      if (!at) continue;
      const p = PLACES[at];
      expect(p).toBeDefined();
      if ('camp' in t && t.camp !== undefined) expect(p.camps[t.camp]).toBeDefined();
      if ('meet' in t) expect(p.people.some((o) => o.who === t.meet)).toBe(true);
      if ('find' in t) expect(p.finds.some((o) => o.what === t.find)).toBe(true);
      if ('work' in t) expect(worksOf(t).length).toBeGreaterThan(0);
      if ('light' in t) expect(p.fire).toBeDefined();
    }
  });
  it('lead step by step from the drill yard to the fire, and then leave him alone', () => {
    const j = new Journey(null);
    let gear = 0;
    const seen: string[] = [];
    for (let i = 0; i < 90; i++) {
      const g = goal(j, own(gear));
      if (!g) break;
      if (seen.at(-1) !== g.title) seen.push(g.title);
      expect(g.lines.filter((l) => l.now)).toHaveLength(1);
      const t = g.step!.test;
      if ('go' in t) j.visited.add(t.go);
      else if ('beat' in t) PLACES[t.beat].camps.forEach((_, n) => (t.camp === undefined || t.camp === n) && j.clear(t.beat, n));
      else if ('meet' in t) j.taken.add(`met:${t.meet}`);
      else if ('gear' in t) gear = t.gear;
      else if ('did' in t) j.taken.add(deed(t.did));
      else if ('work' in t) worksOf(t).forEach((n) => j.work(t.work, n));
      else if ('light' in t) {
        // The hill refuses the fire until all three captains are beaten.
        expect(j.bosses).toBe(3);
        j.lit = true;
      }
    }
    expect(seen).toEqual(CHAPTERS.map((c) => c.title));
    expect(goal(j, own(gear))).toBeNull();
  });
  it('an old journey starts at the chapter it has reached', () => {
    const j = new Journey(null);
    PLACES.yard.camps.forEach((_, n) => j.clear('yard', n));
    expect(chapterOf(j, own())!.title).toBe('The fishing village');
  });
  it('the first upgrade can be paid with what the yard and the village give', () => {
    const coins = (['yard', 'village'] as const).reduce((s, id) => s + PLACES[id].camps.reduce((n, c) => n + CAMP_COINS + c.who.reduce((k, w) => k + coinsFor(PLACES[id].enemies[w.enemy] as Exclude<KindName, 'toma'>, PLACES[id].danger), 0), 0), 0);
    expect(coins).toBeGreaterThan(Math.min(...Object.values(GEAR).map((g) => g.costs[0])));
  });
});
