import { describe, expect, it } from 'vitest';
import { Fight, type Blow } from '../src/combat/fight';
import { Tally } from '../src/combat/tally';
import { Solids } from '../src/world/solids';
import { figure, Hands } from './bot';

function match() {
  const solids = new Solids({ height: () => 0 });
  const fight = new Fight(3);
  fight.add(figure('toma', solids), 'toma', 0).input = new Hands();
  const foe = fight.add(figure('swordsman', solids), 'swordsman', 1);
  const tally = new Tally(fight);
  const come = (outcome: Blow['outcome'], health = 0): void => {
    fight.player.health -= health;
    fight.events.emit('blow', { from: foe, to: fight.player, outcome } as Blow);
    tally.step();
  };
  return { fight, tally, come, foe };
}

describe('the seal after a fight', () => {
  it('has four strokes for a fight without a scratch', () => {
    const { tally, come } = match();
    come('parry');
    come('perfectDodge');
    expect(tally.strokes()).toBe(4);
  });
  it('has three when he answered more than he took, and one when he only just stood', () => {
    const { tally, come } = match();
    come('hit', 12);
    come('parry');
    come('perfect');
    expect(tally.strokes()).toBe(3);
    come('hit', 30);
    come('hit', 30);
    expect(tally.strokes()).toBe(1);
  });
  it('is not fooled by food, and begins again for the next group', () => {
    const { tally, come, fight } = match();
    come('hit', 50);
    fight.player.health = 100;
    tally.step();
    expect(tally.strokes()).toBe(1);
    tally.clear();
    expect(tally.strokes()).toBe(4);
  });
  it('does not count blows against somebody else', () => {
    const { tally, fight, foe } = match();
    fight.events.emit('blow', { from: fight.player, to: foe, outcome: 'hit' } as Blow);
    expect(tally.strokes()).toBe(4);
  });
});
