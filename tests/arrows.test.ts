import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Arrows } from '../src/combat/arrows';
import type { Blow } from '../src/combat/fight';
import type { Fighter } from '../src/combat/fighter';
import { Brain } from '../src/combat/brain';
import { Pack } from '../src/combat/pack';
import { QUIVER, SHOTS } from '../src/content/bow';
import type { KindName } from '../src/content/fighters';
import { arena } from './bot';

interface Range { a: ReturnType<typeof arena>; me: Fighter; foe: Fighter; blows: Blow[] }
/** Toma with bow and full quiver, and somebody so many metres in front of him. */
function range(kind: KindName, far: number, o: { bow?: boolean; still?: boolean } = {}): Range {
  const a = arena(['toma', kind]);
  const [me, foe] = a.fight.fighters as [Fighter, Fighter];
  me.pack = new Pack();
  me.pack.found.add('bow');
  me.pack.arrows = 12;
  me.fit();
  if (o.bow ?? true) me.figure.arm('bow');
  foe.mover.place(0, far, Math.PI);
  foe.aware = true;
  if (o.still ?? true) foe.input = { x: 0, z: 0, run: false, block: false, face: null, take: () => false };
  else {
    const b = new Brain(foe, a.fight);
    a.fight.steer(b);
    b.release();
  }
  const blows: Blow[] = [];
  a.fight.events.on('blow', (b) => void blows.push(b));
  a.run(30);
  me.target = foe;
  return { a, me, foe, blows };
}
/** Holds the string for so many frames and lets go. */
const shoot = (r: Range, hold: number, after = 60): void => {
  r.a.hands.press('light');
  r.a.hands.down.add('light');
  r.a.run(hold);
  r.a.hands.down.delete('light');
  r.a.run(after);
};

describe('the bow', () => {
  it.each([4, 12, 25])('reaches somebody %d metres away', (far) => {
    const r = range('swordsman', far);
    shoot(r, 80);
    expect(r.blows.map((b) => b.outcome)).toEqual(['hit']);
    expect(r.me.pack!.arrows).toBe(11);
  });
  it('hurts more the further it is pulled', () => {
    const harm = (hold: number): number => {
      const r = range('swordsman', 8);
      r.foe.health = 1000;
      shoot(r, hold);
      return 1000 - r.foe.health;
    };
    const [tap, full] = [harm(4), harm(90)];
    expect(tap).toBeGreaterThan(5);
    expect(full).toBeGreaterThan(tap * 1.8);
  });
  it('kills somebody who knows nothing with one arrow to the head, and hurts him more there', () => {
    const r = range('swordsman', 9);
    r.foe.aware = false;
    const head = new THREE.Vector3().setFromMatrixPosition(r.foe.figure.skeleton.frames[15]!);
    const from = Arrows.chest(r.me);
    head.set(r.foe.x, 1.62, r.foe.z);
    r.a.fight.arrows.loose(r.me, 'arrow', from, Arrows.toward(from, head, 52, SHOTS.arrow.drop));
    r.a.run(40);
    expect(r.blows[0]).toMatchObject({ head: true, unseen: true });
    expect(r.foe.dead).toBe(true);
  });
  it('can only be shot with arrows, and those that lie about go back into the quiver', () => {
    const r = range('swordsman', 30);
    r.me.pack!.arrows = 1;
    r.foe.mover.place(20, 30, 0);
    r.me.target = null;
    let empty = 0;
    r.a.fight.events.on('empty', () => void empty++);
    shoot(r, 80, 150);
    expect(r.me.pack!.arrows).toBe(0);
    const left = r.a.fight.arrows.all.find((m) => m.state === 'still')!;
    expect(left).toBeDefined();
    shoot(r, 80);
    expect(empty).toBe(1);
    r.me.mover.place(left.at.x, left.at.z, 0);
    r.a.run(3);
    expect(r.me.pack!.arrows).toBe(1);
    expect(r.a.fight.arrows.all.length).toBe(0);
  });
  it('each skill arrives', () => {
    for (const s of ['threeGeese', 'gateBreaker', 'fallingStars']) {
      const r = range('swordsman', 9);
      r.foe.health = 1000;
      r.me.attack(s);
      r.a.run(170);
      expect(r.blows.filter((b) => b.outcome === 'hit').length, s).toBeGreaterThan(0);
    }
  });
  it('never holds more than the quiver', () => {
    const p = new Pack();
    p.found.add('bow');
    expect(p.gather(99)).toBe(QUIVER.most);
    expect(p.gather(1)).toBe(0);
    p.arrows = 1;
    p.stock();
    expect(p.arrows).toBe(QUIVER.least);
    const again = new Pack(JSON.parse(JSON.stringify(p.data('bow'))));
    expect([again.arrows, again.found.has('bow')]).toEqual([QUIVER.least, true]);
  });
});
