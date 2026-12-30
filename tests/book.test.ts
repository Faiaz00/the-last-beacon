import { describe, expect, it } from 'vitest';
import { Pack } from '../src/combat/pack';
import { EMBLEMS } from '../src/content/emblems';
import { GEAR, GEAR_NAMES, TOP } from '../src/content/gear';
import { ARMS } from '../src/content/weapons';
import { CHARMS, type CharmName } from '../src/content/items';
import { CHAPTERS } from '../src/content/objectives';
import { PLACES, type PlaceId } from '../src/content/places';
import { beside, isArms, shelf } from '../src/ui/goods';
import { slots } from '../src/ui/wheel';

const packs = (): [string, Pack][] => {
  const rich = new Pack();
  ARMS.forEach((a) => rich.found.add(a));
  (Object.keys(CHARMS) as CharmName[]).forEach((c) => rich.charms.add(c));
  const some = new Pack();
  some.charms.add('watchSash');
  const early = new Pack();
  early.found.add('daggers').add('bow');
  return [['a bag after the harbour', early], ['a new bag', new Pack()], ['a bag with one charm', some], ['a full bag', rich]];
};

describe('his weapons', () => {
  it('begins with nothing but the sword, everywhere', () => {
    const p = new Pack();
    expect(p.arms).toEqual(['sword']);
    expect(slots(p).flatMap((s) => ('arms' in s.choice ? [s.choice.arms] : []))).toEqual(['sword']);
    for (const on of ['bag', 'upgrades'] as const) expect(shelf(on, p).flatMap((s) => ('gear' in s.thing && isArms(s.thing.gear) ? [s.thing.gear] : []))).toEqual(['sword']);
  });
  it('each of the others is won in exactly one place, in the order of the keys', () => {
    const line = CHAPTERS.flatMap((c) => c.steps.flatMap((s) => ('go' in s.test ? [s.test.go] : [])));
    const won = (['yard', ...line] as PlaceId[]).flatMap((id) => [...PLACES[id].camps.flatMap((c) => (c.gives ? [c.gives] : [])), ...(PLACES[id].chests ?? []).flatMap((c) => (c.prize && 'arms' in c.prize ? [c.prize.arms] : []))]);
    expect(won).toEqual(ARMS.slice(1));
  });
  it('keeps what was paid for in an older journey', () => {
    expect(new Pack({ gear: { daggers: 2 } }).arms).toEqual(['sword', 'daggers']);
  });
});

describe('the bag and the upgrades', () => {
  it.each(packs())('%s: every thing can be reached with the keys', (_, pack) => {
    for (const on of ['bag', 'upgrades'] as const) {
      const slots = shelf(on, pack);
      const seen = new Set([0]);
      for (const at of seen) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) seen.add(beside(slots, at, dx, dy));
      expect(seen.size, on).toBe(slots.length);
    }
  });
  it.each(packs())('%s: nothing lies on something else or off the page', (_, pack) => {
    for (const on of ['bag', 'upgrades'] as const) {
      const slots = shelf(on, pack);
      slots.forEach((a, i) => {
        expect(a.col).toBeGreaterThanOrEqual(0);
        expect(a.col + a.w).toBeLessThanOrEqual(220);
        slots.slice(i + 1).forEach((b) => expect(Math.hypot((a.x - b.x) / 1.5, a.y - b.y), `${JSON.stringify(a.thing)} ${JSON.stringify(b.thing)}`).toBeGreaterThan(a.r + b.r + 2));
      });
    }
  });
  it('has a sign for every charm and every step, and bars that only grow', () => {
    for (const c of Object.keys(CHARMS)) expect(c in EMBLEMS, c).toBe(true);
    for (const g of GEAR_NAMES) for (let l = 0; l < TOP; l++) {
      const [now, next] = [GEAR[g].stats(l), GEAR[g].stats(l + 1)];
      now.forEach((s, i) => {
        // What a weapon does to iron lies in its shape, and no smith changes that.
        if (s.word === 'through iron') return void expect(next[i]).toEqual(s);
        expect(next[i]!.share).toBeGreaterThan(s.share);
        expect(next[i]!.share).toBeLessThanOrEqual(1);
        expect(next[i]!.text).not.toBe(s.text);
      });
    }
  });
});
