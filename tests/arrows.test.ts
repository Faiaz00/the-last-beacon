import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Arrows } from '../src/combat/arrows';
import type { Blow } from '../src/combat/fight';
import type { Fighter } from '../src/combat/fighter';
import { Brain } from '../src/combat/brain';
import { Pack } from '../src/combat/pack';
import { judge } from '../src/combat/rules';
import { BOW, QUIVER, SHOTS } from '../src/content/bow';
import { KINDS, type KindName } from '../src/content/fighters';
import { MOVES } from '../src/content/moves';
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

/** His eyes go through this point beside or on the other man, whatever happens. */
const look = (r: Range, x: number, y: number): void => {
  const d = new THREE.Vector3(x - 0.5, y - 1.6, r.foe.z + 1.8).normalize();
  r.a.hands.sight = { x: 0.5, y: 1.6, z: -1.8, dx: d.x, dy: d.y, dz: d.z };
};

describe('the bow', () => {
  it('shoots where he looks, not at whoever stands near or is locked on to', () => {
    const r = range('swordsman', 12);
    look(r, 0.75, 1.2);
    shoot(r, 80);
    expect(r.blows).toEqual([]);
    expect(r.me.pack!.arrows).toBe(11);
    look(r, 0, 1.2);
    shoot(r, 80);
    expect(r.blows.map((b) => [b.outcome, b.head])).toEqual([['hit', false]]);
  });
  it('turns no blow: the button that parries with a sword only aims here', () => {
    for (const from of ['sword', 'bow'] as const) {
      const r = range('swordsman', 2, { bow: from === 'bow' });
      r.a.run(40);
      expect(r.me.parries).toBe(from === 'sword');
      r.a.hands.press('block');
      r.a.hands.down.add('block');
      r.a.run(2);
      expect(judge('gold', r.me.stance(r.foe)), from).toMatch(from === 'sword' ? /perfect|parry/ : /hit/);
    }
  });
  it('is pulled by a button that was pressed while he still reached for it', () => {
    for (const after of [1, 5, 9, 12, 16]) for (const from of ['sword', 'bow'] as const) {
      const r = range('swordsman', 12);
      r.me.arm(from);
      if (from === 'bow') r.me.mover.drawn = false;
      r.a.run(60);
      if (from === 'sword') r.a.hands.press('weapon3'), r.a.run(after);
      r.a.hands.press('light');
      r.a.hands.down.add('light');
      r.a.run(100);
      expect(r.me.archer!.pull, `${from} ${after}`).toBe(1);
    }
  });
  it('keeps the arrow on the string when a page opens', () => {
    const r = range('swordsman', 12);
    look(r, 0, 1.2);
    r.a.hands.press('light');
    r.a.hands.down.add('light');
    r.a.run(70);
    r.me.archer!.relax();
    r.a.hands.down.clear();
    r.a.run(60);
    expect([r.me.pack!.arrows, r.me.archer!.pull]).toEqual([12, 0]);
    r.a.hands.press('light');
    r.a.hands.down.add('light');
    r.a.run(70);
    r.me.archer!.relax();
    r.a.run(70);
    expect([r.me.pack!.arrows, r.me.archer!.pull]).toEqual([12, 1]);
  });
  it('leaves his eyes as steady as they were when somebody hits him', () => {
    for (const by of ['left', 'right'] as const) {
      const r = range('swordsman', 12);
      if (by === 'right') r.a.hands.block = true;
      else {
        r.a.hands.press('light');
        r.a.hands.down.add('light');
      }
      r.a.run(70);
      expect(r.me.archer!.steady).toBe(true);
      r.me.suffer('flinch', 24, 0, 1, 0);
      for (let i = 0; i < 40; i++) {
        r.a.run(1);
        expect(r.me.archer!.steady, `${by}, frame ${i}`).toBe(true);
      }
    }
  });
  it('hurts a head far more than a chest', () => {
    const harm = (y: number): number => {
      const r = range('swordsman', 12);
      r.foe.health = 1000;
      look(r, 0, y);
      shoot(r, 90);
      return 1000 - r.foe.health;
    };
    expect(harm(1.7)).toBeGreaterThan(harm(1.2) * 2);
  });
  it('comes down short when the string is hardly pulled', () => {
    const r = range('swordsman', 28);
    look(r, 0, 1.15);
    shoot(r, 4, 120);
    expect(r.blows).toEqual([]);
  });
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
    // They wait for him, however long he takes, and he need not step right on them.
    r.a.run(60 * 100);
    expect(left.state).toBe('still');
    r.me.mover.place(left.at.x + 1.5, left.at.z, 0);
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

describe('a man behind a screen', () => {
  /** Something in front of him, this high. */
  const wall = (r: Range, top: number): void => {
    const free = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => {
      const k = (r.foe.z - 0.6 - a.z) / (b.z - a.z);
      return k > 0 && k < 1 && a.y + (b.y - a.y) * k < top ? k : 1;
    };
    Object.assign(r.a.fight, { place: { ...r.a.fight.place, free, height: () => 0, open: () => true, hides: () => 0, way: () => 'straight' } });
  };
  it('is hit only where he shows', () => {
    const chest = range('swordsman', 10);
    wall(chest, 1.42);
    shoot(chest, 80);
    expect(chest.blows).toEqual([]);
    const head = range('swordsman', 10);
    wall(head, 1.42);
    look(head, 0, 1.68);
    shoot(head, 80);
    expect(head.blows.map((b) => [b.outcome, b.head])).toEqual([['hit', true]]);
  });
  it('is marked as covered when the eyes see over it and the bow does not', () => {
    const r = range('swordsman', 10);
    wall(r, 1.48);
    const d = new THREE.Vector3(0, 1.45 - 2.9, r.foe.z + 1.8).normalize();
    r.a.hands.sight = { x: 0, y: 2.9, z: -1.8, dx: d.x, dy: d.y, dz: d.z };
    r.a.hands.press('light');
    r.a.hands.down.add('light');
    r.a.run(60);
    expect(r.me.archer!.covered).toBe(true);
  });
});

describe('a stone at somebody high up', () => {
  it('flies longer the higher he stands', () => {
    const r = range('swordsman', 8);
    const flat = Arrows.air(r.foe, r.me, 1);
    r.me.mover.y = 12;
    expect(flat).toBe(1);
    expect(Arrows.air(r.foe, r.me, 1)).toBeGreaterThan(1.5);
  });
});

describe('several at once', () => {
  it.each([[['toma', 'archer', 'thrower', 'swordsman', 'spearman']], [['toma', 'marksman', 'archer', 'swordsman']]] as [KindName[]][])('no arrow lands together with another blow: %s', (kinds) => {
    let together = 0;
    let shots = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const a = arena(kinds, seed);
      a.fight.fighters.slice(1).forEach((f, i) => {
        f.mover.place(i * 2 - 3, f.kind.range ? 10 : 4, Math.PI);
        f.aware = true;
        const b = new Brain(f, a.fight);
        a.fight.steer(b);
        b.release();
      });
      const me = a.fight.player;
      const at: [number, boolean][] = [];
      let t = 0;
      a.fight.events.on('blow', (b) => void (b.to === me && at.push([t, a.fight.arrows.all.some((m) => m.struck.has(me)) && !!SHOTS[b.move as keyof typeof SHOTS]])));
      a.run(1500, () => {
        t++;
        me.health = 1e4;
      });
      shots += at.filter(([, s]) => s).length;
      for (const [i, [x, s]] of at.entries()) if (i && (s || at[i - 1]![1]) && x - at[i - 1]![0] < 12) together++;
    }
    expect(shots).toBeGreaterThan(8);
    // A man may still be pushed into the way of something. It must stay rare.
    expect(together).toBeLessThanOrEqual(1);
  });
});

describe('a captain who cannot get at him', () => {
  it.each(['sorgan', 'kharga', 'bayan', 'qadan'] as const)('%s comes under his guard and throws stones', (kind) => {
    const r = range(kind, 22, { still: false });
    Object.assign(r.a.fight, { place: { ...r.a.fight.place, way: () => 'no' } });
    r.me.health = 1e5;
    const thrown: number[] = [];
    let [open, frames, side] = [0, 0, 0];
    r.a.fight.events.on('loose', ({ missile }) => void (missile.kind === 'stone' && thrown.push(missile.land!.distanceTo(new THREE.Vector3(r.me.x, 0, r.me.z)))));
    r.a.run(1200, () => {
      r.me.mover.place(0, 0, 0);
      frames++;
      if (!r.foe.act && !r.foe.input.block) open++;
      side = Math.max(side, Math.abs(r.foe.x));
    });
    expect(thrown.length).toBeGreaterThan(3);
    expect(Math.max(...thrown)).toBeLessThan(1);
    expect(r.blows.some((b) => b.move === 'stone' && b.outcome === 'hit')).toBe(true);
    expect(open / frames).toBeLessThan(0.05);
    expect(side).toBeGreaterThan(1);
    expect(r.foe.reach(r.me)).toBeLessThan(14);
  });
});

describe('arrows that come at him', () => {
  const at = (move: string, answer: (r: Range, left: number) => void, far = 14): Range => {
    const r = range('archer', far, { bow: false });
    r.foe.target = r.me;
    r.foe.attack(move);
    r.a.run(170, () => {
      const m = r.a.fight.arrows.all.find((x) => x.state === 'fly' && x.from === r.foe);
      answer(r, m ? (r.foe.reach(r.me) - Math.hypot(m.at.x - r.foe.x, m.at.z - r.foe.z)) / Math.hypot(m.v.x, m.v.z) * 60 : 999);
    });
    return r;
  };
  it('are announced, every one, long enough before', () => {
    for (const k of Object.values(KINDS)) if (k.range) for (const p of k.plans) for (const m of p.moves) if (MOVES[m]!.shoot) {
      expect(MOVES[m]!.tell, m).not.toBe('white');
      expect(MOVES[m]!.warn, m).toBeGreaterThanOrEqual(26);
    }
  });
  it('hit him when he does nothing', () => {
    expect(at('steppeShot', () => undefined).blows.map((b) => b.outcome)).toEqual(['hit']);
  });
  it('are stopped by a block', () => {
    expect(at('steppeShot', (r) => void (r.a.hands.block = true)).blows.map((b) => b.outcome)).toEqual(['block']);
  });
  it('a red one goes through a block', () => {
    expect(at('steppeIron', (r) => void (r.a.hands.block = true)).blows.map((b) => b.outcome)).toEqual(['hit']);
  });
  it('fly back to whoever shot them when they are parried in time', () => {
    let tapped = false;
    const r = at('steppeShot', (r, left) => {
      if (left > 6 || tapped) return;
      tapped = true;
      r.a.hands.press('block');
    });
    expect(r.blows[0]!.outcome).toMatch(/parry|perfect/);
    if (r.blows[0]!.outcome === 'perfect') expect(r.blows[1]).toMatchObject({ outcome: 'hit', to: r.foe });
  });
  it('miss him when he dashes aside', () => {
    let done = false;
    const r = at('steppeIron', (r, left) => {
      r.a.hands.x = 0;
      if (left > 14 || done) return;
      done = true;
      r.a.hands.x = 1;
      r.a.hands.press('dodge');
    });
    expect(r.blows.filter((b) => b.outcome === 'hit')).toEqual([]);
  });
  it('a pot of fire bursts where he stood, and the ground burns', () => {
    const r = range('thrower', 10, { bow: false });
    r.foe.target = r.me;
    r.foe.attack('clayLob');
    let burst = 0;
    r.a.fight.events.on('burst', () => void burst++);
    r.a.run(70);
    const pot = r.a.fight.arrows.all[0]!;
    expect(pot.land!.distanceTo(new THREE.Vector3(0, 0, 0))).toBeLessThan(0.8);
    r.me.mover.place(4, 0, 0);
    r.a.run(80);
    expect([burst, r.blows.length, r.a.fight.arrows.fires.length]).toEqual([1, 0, 1]);
    const { health } = r.me;
    r.me.mover.place(pot.at.x, pot.at.z, 0);
    r.a.run(70);
    expect(r.me.health).toBeLessThan(health - 4);
    r.a.run(260);
    expect(r.a.fight.arrows.fires.length).toBe(0);
  });
  it.each(['archer', 'marksman', 'thrower'] as const)('%s keeps his distance and shoots', (kind) => {
    const r = range(kind, 5, { bow: false, still: false });
    r.me.health = 1e5;
    let shots = 0;
    r.a.fight.events.on('loose', () => void shots++);
    r.a.run(900);
    expect(shots).toBeGreaterThan(2);
    expect(r.foe.reach(r.me)).toBeGreaterThan(5.5);
    expect(BOW.far).toBeGreaterThan(KINDS[kind].range![1]);
  });
});
