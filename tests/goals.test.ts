import { describe, expect, it } from 'vitest';
import { GEAR } from '../src/content/gear';
import { coinsFor, CAMP_COINS } from '../src/content/gear';
import { CHAPTERS } from '../src/content/objectives';
import { PLACES } from '../src/content/places';
import type { KindName } from '../src/content/fighters';
import { chapterOf, deed, early, goal, LINE, opened, placeOf, turn, whereabouts, worksOf, type Owns } from '../src/game/goals';
import { NIGHTS, CLOSED, type Test } from '../src/content/objectives';
import { PLACE_IDS, START, type PlaceId } from '../src/content/places';
import { PROLOGUE } from '../src/content/prologue';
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
    expect(goal(j, own())!.step!.text).toBe('speak to Tatsu');
    j.taken.add('met:tatsu');
    expect(chapterOf(j)!.title).toBe('The fishing village');
  });
  it('the first upgrade can be paid with what the yard and the village give', () => {
    const coins = (['yard', 'village'] as const).reduce((s, id) => s + PLACES[id].camps.reduce((n, c) => n + CAMP_COINS + c.who.reduce((k, w) => k + coinsFor(PLACES[id].enemies[w.enemy] as Exclude<KindName, 'toma'>, PLACES[id].danger), 0), 0), 0);
    expect(coins).toBeGreaterThan(Math.min(...Object.values(GEAR).map((g) => g.costs[0])));
  });
});

/** Does what a step asks for. */
function act(j: Journey, t: Test): void {
  if ('go' in t) j.visited.add(t.go);
  else if ('beat' in t) PLACES[t.beat].camps.forEach((_, n) => (t.camp === undefined || t.camp === n) && j.clear(t.beat, n));
  else if ('meet' in t) j.taken.add(`met:${t.meet}`);
  else if ('did' in t) j.taken.add(deed(t.did));
  else if ('work' in t) worksOf(t).forEach((n) => j.work(t.work, n));
  else if ('light' in t) j.lit = true;
}

describe('the story', () => {
  it('opens one place after the other, and each can be walked to over open roads', () => {
    const j = new Journey(null);
    expect([...opened(j)]).toEqual([START]);
    const order: PlaceId[] = [START];
    let here: PlaceId = START;
    for (const { step } of LINE) {
      const open = opened(j);
      for (const p of open) if (!order.includes(p)) order.push(p);
      const to = placeOf(step.test);
      if (to && to !== here) {
        // On foot from where the last step left him, and never through a place that is still closed.
        const seen = new Set<PlaceId>([here]);
        for (const p of seen) for (const e of PLACES[p].exits) if (open.has(e.to)) seen.add(e.to);
        expect(seen.has(to), `${here} to ${to} for "${step.text}"`).toBe(true);
        expect(j.way(here, to).every((p) => open.has(p)), `the shown way from ${here} to ${to}`).toBe(true);
        here = to;
      }
      act(j, step.test);
    }
    expect(order).toEqual(['yard', 'village', 'harbour', 'cave', 'shallows', 'ridge', 'temple', 'river', 'falls', 'fort', 'bamboo', 'beacon', 'horde', 'cape']);
    expect(order.length).toBe(PLACE_IDS.length);
    expect(goal(j, own())).toBeNull();
  });
  it('knows why every road is closed, and counts the nights', () => {
    for (const p of PLACE_IDS) if (p !== START) expect(CLOSED[p], p).toBeTruthy();
    let last = 1;
    for (const c of CHAPTERS) {
      expect(c.night).toBeGreaterThanOrEqual(last);
      expect(c.night - last).toBeLessThan(2);
      last = c.night;
    }
    expect(last).toBe(NIGHTS);
  });
  it('loses nobody\'s scene to a word spoken too early', () => {
    const meets = LINE.flatMap(({ step: { test: t } }, i) => ('meet' in t ? [{ i, person: PLACES[t.at].people.find((p) => p.who === t.meet)!, at: t.at }] : []));
    const said = (j: Journey, k: number) => meets[k]!.person.talk.find((t) => !t.when || t.when(j))!;
    const upTo = (n: number): Journey => { const j = new Journey(null); for (const { step } of LINE.slice(0, n)) act(j, step.test); return j; };
    meets.forEach(({ i, person, at }, k) => {
      const due = said(upTo(i), k);
      expect(due.passing, person.name).toBeFalsy();
      for (let n = 0; n < i; n++) {
        const j = upTo(n);
        if (!opened(j).has(at) || (person.held && !j.worked(at, person.held.work))) continue;
        const now = said(j, k);
        if (!now.passing) expect(now.lines, `${person.name} at step ${n}`).toBe(due.lines);
      }
    });
  });
  it('lets the cages at the falls and their headsman come in any order', () => {
    const at = LINE.findIndex(({ step: { test: t } }) => 'work' in t && t.work === 'falls');
    const cage = (nr: number): Test => ({ work: 'falls', nr });
    const kharga: Test = { beat: 'falls', camp: 2 };
    const orders = (left: Test[]): Test[][] => (left.length ? left.flatMap((t) => orders(left.filter((o) => o !== t)).map((r) => [t, ...r])) : [[]]);
    const sada = PLACES.falls.people.find((p) => p.who === 'sada')!;
    const all = orders([cage(0), cage(1), cage(2), kharga]);
    expect(all.length).toBe(24);
    for (const order of all) {
      const j = new Journey(null);
      for (const { step } of LINE.slice(0, at)) act(j, step.test);
      for (const t of order) {
        for (const nr of [0, 1, 2]) expect(early(j, (o) => 'work' in o && o.work === 'falls' && worksOf(o).includes(nr))).toBe(false);
        // Until everything is done Sada only sends him on, so her story is never lost.
        if (j.worked('falls', 0)) expect(sada.talk.find((s) => !s.when || s.when(j))!.passing).toBe(true);
        act(j, t);
      }
      expect(LINE[turn(j)]!.step.test).toEqual({ meet: 'sada', at: 'falls' });
      expect(sada.talk.find((s) => !s.when || s.when(j))!.passing).toBeFalsy();
    }
  });
  it('leads over open roads only, wherever he stands', () => {
    const j = new Journey(null);
    for (const { step } of LINE) {
      const open = opened(j);
      const to = placeOf(step.test);
      if (to) for (const from of open) for (const p of j.way(from, to, open)) expect(open.has(p), `${from} to ${to} over ${p}`).toBe(true);
      act(j, step.test);
    }
  });
  it('lets nobody start with something whose turn has not come', () => {
    const j = new Journey(null);
    const ship = (t: Test): boolean => 'work' in t && t.work === 'harbour' && t.kind === 'burn';
    expect(early(j, ship)).toBe(true);
    for (const { step } of LINE) {
      if (ship(step.test)) break;
      act(j, step.test);
    }
    expect(early(j, ship)).toBe(false);
    j.free = true;
    expect(early(j, (t) => 'light' in t)).toBe(false);
    expect(opened(j).size).toBe(PLACE_IDS.length);
  });
  it('puts an older journey back to where the story is, and keeps what it has done', () => {
    const j = new Journey(null);
    j.at = 'cape';
    PLACE_IDS.forEach((p) => j.visited.add(p));
    expect(whereabouts(j)).toBe('yard');
    PLACES.yard.camps.forEach((_, n) => j.clear('yard', n));
    PLACES.cape.camps.forEach((_, n) => j.clear('cape', n));
    j.taken.add('met:tatsu');
    expect(whereabouts(j)).toBe('village');
    expect(j.beaten('cape')).toBe(true);
    expect(LINE[turn(j)]!.chapter.title).toBe('The fishing village');
  });
  it('begins with pictures of places that exist, with words short enough to read', () => {
    for (const p of PROLOGUE) {
      expect(PLACES[p.at]).toBeDefined();
      for (const [from, to, text] of p.lines) {
        expect(to).toBeLessThanOrEqual(p.seconds);
        expect((to - from) * 22, text).toBeGreaterThan(text.length);
      }
    }
  });
});
