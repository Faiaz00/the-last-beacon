import { describe, expect, it } from 'vitest';
import { Bout, type Camp } from '../src/combat/bout';
import { Fight } from '../src/combat/fight';
import { Solids } from '../src/world/solids';
import { figure, Hands, STEP } from './bot';

const CAMPS: Camp[] = [
  { title: 'guard', who: [{ enemy: 0, x: 24, z: 22, heading: 0 }] },
  { title: 'captain', boss: true, after: 0, aside: 'Wait.', who: [{ enemy: 1, x: 0, z: 9, heading: Math.PI }] },
];
function yard() {
  const solids = new Solids({ height: () => 0 });
  const fight = new Fight(5);
  fight.add(figure('toma', solids), 'toma', 0).input = new Hands();
  fight.add(figure('swordsman', solids), 'swordsman', 1);
  fight.add(figure('naidan', solids), 'naidan', 1);
  const bout = new Bout(fight, CAMPS, solids, { x: 0, z: -6, heading: 0 }, { delay: 30 });
  // The world puts him at the start of the path.
  fight.player.mover.place(0, -6, 0);
  let t = 0;
  const run = (n: number): void => {
    for (let i = 0; i < n; i++) {
      fight.player.health = fight.player.kind.health;
      fight.step(STEP, (t += STEP));
      bout.step();
    }
  };
  return { fight, bout, run, guard: fight.fighters[1]!, captain: fight.fighters[2]! };
}

describe('a captain whose turn has not come', () => {
  it('stands there untouched while his guard comes for whoever walks up to him', () => {
    const y = yard();
    y.run(30);
    expect([y.guard.aware, y.captain.aware]).toEqual([false, false]);
    y.fight.player.mover.place(0, 7.6, 0);
    y.run(10);
    expect([y.guard.aware, y.captain.aware]).toEqual([true, false]);
    const { health } = y.captain;
    for (let i = 0; i < 4; i++) {
      y.fight.player.attack('running');
      y.run(50);
    }
    expect(y.captain.health).toBe(health);
    expect(y.captain.aware).toBe(false);
  });
  it('fights once the guard has fallen', () => {
    const y = yard();
    y.run(10);
    y.guard.health = 0;
    y.guard.away = true;
    y.run(260);
    expect(y.bout.cleared.has(0)).toBe(true);
    y.fight.player.mover.place(0, 2, 0);
    y.run(120);
    expect([y.captain.kept, y.captain.aware]).toEqual([false, true]);
  });
  it('has everybody come who was called, even two at once', () => {
    const solids = new Solids({ height: () => 0 });
    const fight = new Fight(5);
    fight.add(figure('toma', solids), 'toma', 0).input = new Hands();
    for (let i = 0; i < 2; i++) fight.add(figure('swordsman', solids), 'swordsman', 1);
    const bout = new Bout(fight, [0, 1].map((n) => ({ title: `alarm ${n}`, waits: true, who: [{ enemy: n, x: 20, z: 20 + n * 3 }] })), solids, { x: 0, z: 0, heading: 0 });
    bout.summon(0, 60);
    bout.summon(1, 60);
    for (let i = 0; i < 70; i++) bout.step();
    expect(fight.fighters.slice(1).map((f) => f.away)).toEqual([false, false]);
  });
});

describe('good manners', () => {
  it('nobody new notices him while he speaks to somebody, and afterwards they do', () => {
    const y = yard();
    y.bout.polite = true;
    // Right before the guard's eyes.
    y.fight.player.mover.place(24, 27, Math.PI);
    for (let i = 0; i < 300; i++) (y.bout.polite = true), y.run(1);
    expect([y.guard.aware, y.guard.notice]).toEqual([false, 0]);
    y.bout.polite = false;
    y.run(200);
    expect(y.guard.aware).toBe(true);
  });
  it('a captain says why he does not fight yet', () => {
    const y = yard();
    const said: string[] = [];
    y.bout.events.on('aside', ({ text }) => said.push(text));
    y.fight.player.mover.place(0, 7.6, 0);
    y.run(10);
    for (let i = 0; i < 4 && !said.length; i++) {
      y.fight.player.attack('running');
      y.run(50);
    }
    expect(said[0]).toBe('Wait.');
    expect(y.captain.health).toBe(y.captain.kind.health);
  });
});

describe('a lookout', () => {
  const sees = (high: number): boolean => {
    const solids = new Solids({ height: (_, z) => (z > 5 ? high : 0) });
    const fight = new Fight(5);
    fight.add(figure('toma', solids), 'toma', 0).input = new Hands();
    fight.add(figure('swordsman', solids), 'swordsman', 1);
    Object.assign(fight, { place: { ...fight.place, hides: () => 1, open: () => true, height: (_: number, z: number) => (z > 5 ? high : 0) } });
    fight.player.mover.place(0, -5, 0);
    const bout = new Bout(fight, [{ title: 'lookout', who: [{ enemy: 0, x: 0, z: 7.5, heading: Math.PI }] }], solids, { x: 0, z: -5, heading: 0 });
    for (let i = 0; i < 400; i++) {
      fight.step(STEP, i * STEP);
      bout.step();
    }
    return fight.fighters[1]!.aware;
  };
  it('finds a man who stands in tall grass below him, but not one on his own level', () => {
    expect([sees(4), sees(0)]).toEqual([true, false]);
  });
});
