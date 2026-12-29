import { describe, expect, it } from 'vitest';
import { Pack } from '../src/combat/pack';
import { EMBLEMS } from '../src/content/emblems';
import { GEAR, GEAR_NAMES, STEPS, TOP } from '../src/content/gear';
import { CHARMS, type CharmName } from '../src/content/items';
import { beside, shelf } from '../src/ui/goods';

const packs = (): [string, Pack][] => {
  const rich = new Pack();
  rich.found.add('bow');
  (Object.keys(CHARMS) as CharmName[]).forEach((c) => rich.charms.add(c));
  const some = new Pack();
  some.charms.add('watchSash');
  return [['a new bag', new Pack()], ['a bag with one charm', some], ['a full bag', rich]];
};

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
    for (const s of STEPS) expect(s in EMBLEMS).toBe(true);
    for (const g of GEAR_NAMES) for (let l = 0; l < TOP; l++) {
      const [now, next] = [GEAR[g].stats(l), GEAR[g].stats(l + 1)];
      now.forEach((s, i) => {
        expect(next[i]!.share).toBeGreaterThan(s.share);
        expect(next[i]!.share).toBeLessThanOrEqual(1);
        expect(next[i]!.text).not.toBe(s.text);
      });
    }
  });
});
