import { Bout } from '../src/combat/bout';
import { Fight } from '../src/combat/fight';
import type { Fighter } from '../src/combat/fighter';
import { Pack } from '../src/combat/pack';
import { Solids } from '../src/world/solids';
import { WEAPONS, type Arms, type Weapon } from '../src/content/weapons';
import { describe, expect, it } from 'vitest';
import type { Camp } from '../src/combat/bout';
import type { Blow } from '../src/combat/fight';
import { FirstCut } from '../src/combat/firstcut';
import { judge, OPEN, recover, segmentGap, toll } from '../src/combat/rules';
import { COMBAT, FIRST_CUT, MOVES } from '../src/content/moves';
import { KINDS } from '../src/content/fighters';
import { GAIN, WARDS } from '../src/content/gear';
import { STAMINA } from '../src/content/movement';
import { Rng } from '../src/core/rng';
import { arena, figure, Hands, play, STEP } from './bot';

describe('rules', () => {
  it('parry: perfect for 4 frames, then ordinary until frame 9', () => {
    const at = (parryAge: number): string => judge('white', { ...OPEN, parryAge });
    expect([0, 3, 4, 8, 9].map(at)).toEqual(['perfect', 'perfect', 'parry', 'parry', 'hit']);
  });
  it('block stops everything but red from the front only', () => {
    expect(judge('white', { ...OPEN, blocking: true })).toBe('block');
    expect(judge('white', { ...OPEN, blocking: true, off: 2.4 })).toBe('hit');
    expect(judge('gold', { ...OPEN, blocking: true })).toBe('block');
    // A parry only asks when, not where.
    expect(judge('gold', { ...OPEN, parryAge: 6, off: 2.4 })).toBe('parry');
    expect(judge('gold', { ...OPEN, parryAge: 2 })).toBe('perfect');
    expect(judge('red', { ...OPEN, parryAge: 0, blocking: true })).toBe('hit');
  });
  it('dodge: safe frames protect from everything, frames 3 to 7 are perfect', () => {
    for (const tell of ['white', 'gold', 'red'] as const) {
      expect(judge(tell, { ...OPEN, dodge: 5, safe: true })).toBe('perfectDodge');
      expect(judge(tell, { ...OPEN, dodge: 9, safe: true })).toBe('dodge');
      expect(judge(tell, { ...OPEN, dodge: 14 })).toBe('hit');
    }
    expect(judge('white', { ...OPEN, dodge: 5, safe: true, rolling: true })).toBe('dodge');
  });
  it('counts damage, posture and resolve', () => {
    const m = MOVES.middle1!;
    expect(toll('hit', m, false)).toEqual({ health: 14, posture: 8, back: 0, resolve: 0 });
    expect(toll('hit', m, true).posture).toBe(16);
    expect(toll('block', m, false)).toMatchObject({ health: 0, posture: 8 });
    expect(toll('parry', m, false).back).toBe(15);
    expect(toll('perfect', m, false)).toMatchObject({ back: 35, resolve: 1 });
    expect(toll('perfectDodge', m, false).resolve).toBe(1);
    expect(toll('block', MOVES.fallingLeaf!, false).posture).toBe(Infinity);
  });
  it('posture comes back after a pause, slower while covering', () => {
    expect(recover(40, 100, 10, false, 1)).toBe(40);
    expect(recover(40, 100, 99, false, 1)).toBe(57);
    expect(recover(40, 100, 99, true, 1)).toBe(47);
    expect(recover(99, 100, 99, false, 1)).toBe(100);
  });
  it('uses the move numbers of the spec', () => {
    const row = (n: string): number[] => { const m = MOVES[n]!; return [m.windup, m.active, m.recovery, m.health, m.posture]; };
    expect(row('middle1')).toEqual([10, 4, 14, 14, 8]);
    expect(row('low2')).toEqual([8, 4, 14, 14, 10]);
    expect(row('high3')).toEqual([14, 5, 22, 22, 16]);
    expect(row('middleHeavy')).toEqual([24, 5, 26, 30, 36]);
    expect(row('highCharged')).toEqual([44, 6, 30, 48, 60]);
    expect(row('counter')).toEqual([6, 5, 16, 40, 40]);
  });
  it('measures the distance between two segments', () => {
    const p = (x: number, y: number, z: number): { x: number; y: number; z: number } => ({ x, y, z });
    expect(segmentGap(p(-1, 0, 0), p(1, 0, 0), p(0, 1, -1), p(0, 1, 1))).toBeCloseTo(1);
    expect(segmentGap(p(0, 0, 0), p(1, 0, 0), p(3, 0, 0), p(4, 0, 0))).toBeCloseTo(2);
    expect(segmentGap(p(0, 0, 0), p(0, 2, 0), p(0.5, 1, 0), p(0.5, 5, 0))).toBeCloseTo(0.5);
  });
});

describe('a smoke ball', () => {
  const yard = (kinds: ('swordsman' | 'spearman' | 'masanari')[], balls = 1) => {
    const a = arena(['toma', ...kinds]);
    const [p, ...men] = a.fight.fighters as [typeof a.fight.player, ...(typeof a.fight.player)[]];
    p.pack = new Pack({ items: { smoke: balls } });
    p.mover.place(0, 0, 0);
    p.mover.drawn = true;
    men.forEach((f, i) => f.mover.place(i * 1.2 - 1, 2, Math.PI));
    a.run(10);
    return { a, p, men };
  };
  it('blinds everyone near him, and a blade finds them unready', () => {
    const { a, p, men } = yard(['swordsman', 'swordsman', 'spearman']);
    a.hands.press('smoke');
    a.run(24);
    expect(p.pack!.items.smoke).toBe(0);
    expect(men.map((f) => [f.act?.kind, f.aware])).toEqual(men.map(() => ['cough', false]));
    const blows: boolean[] = [];
    a.fight.events.on('blow', (b) => void (b.from === p && blows.push(b.unseen)));
    a.run(12);
    a.hands.press('light');
    a.run(30);
    expect(blows[0]).toBe(true);
    // The others still cough, and nobody has touched him.
    expect(men.filter((f) => f.act?.kind === 'cough' && !f.aware).length).toBe(2);
    expect(p.health).toBe(100);
  });
  it('only stops a leader for a breath', () => {
    const { a, men } = yard(['masanari']);
    a.hands.press('smoke');
    a.run(24);
    expect([men[0]!.act?.kind, men[0]!.aware]).toEqual(['cough', true]);
    a.run(60);
    expect(men[0]!.act?.kind).not.toBe('cough');
  });
  it('hides him while it hangs, catches each man once, and is gone in the end', () => {
    const { a, p, men } = yard(['swordsman']);
    a.hands.press('smoke');
    let coughs = 0;
    a.fight.events.on('cough', () => coughs++);
    a.run(20);
    expect(a.fight.smoked(men[0]!.mover, p.mover)).toBe(true);
    a.run(340);
    expect(coughs).toBe(1);
    expect(a.fight.clouds.length).toBe(0);
  });
  it('does nothing without a ball', () => {
    const { a, p } = yard(['swordsman'], 0);
    a.hands.press('smoke');
    a.run(20);
    expect(a.fight.clouds.length + (p.act?.name === 'smoke' ? 1 : 0)).toBe(0);
  });
});

describe('changing the weapon in a combo', () => {
  const turn = (away: number, key: 'weapon2' | 'weapon4' | 'weapon5' | 'weapon6' | 'weapon7', twice = false): { did: string[]; health: number } => {
    const a = arena(['toma', 'swordsman']);
    const [p, foe] = [a.fight.player, a.fight.fighters[1]!];
    p.mover.place(0, 0, 0);
    foe.mover.place(0, away, Math.PI);
    foe.health = foe.posture = 1e5;
    a.hands.face = { x: 0, z: 9 };
    p.mover.drawn = true;
    a.run(30);
    const did: string[] = [];
    a.fight.events.on('swing', (e) => void (e.who === p && did.push(e.move)));
    a.hands.press('light');
    a.run(22);
    a.hands.press(key);
    a.run(38);
    if (twice) a.hands.press('weapon1');
    a.run(60);
    return { did, health: foe.health };
  };
  it('comes in with a blow of its own after a hit', () => {
    expect(turn(1.3, 'weapon2').did).toEqual(['middle1', 'dagIn']);
    expect((['weapon4', 'weapon5', 'weapon6', 'weapon7'] as const).map((k) => turn(1.3, k).did.at(-1))).toEqual(['lanceIn', 'ironIn', 'chuckIn', 'greatIn']);
  });
  it('is only a change after a miss, and never two such blows in a row', () => {
    expect(turn(12, 'weapon2').did).toEqual(['middle1']);
    expect(turn(1.3, 'weapon2', true).did).toEqual(['middle1', 'dagIn']);
  });
});

describe('a weapon asked for', () => {
  const start = (...found: ('daggers' | 'bow' | 'spear')[]) => {
    const a = arena(['toma', 'swordsman']);
    const p = a.fight.player;
    p.pack = new Pack();
    found.forEach((f) => p.pack!.found.add(f));
    p.fit();
    a.fight.fighters[1]!.mover.place(0, 12, Math.PI);
    a.run(30);
    return { a, p };
  };
  it('in the middle of a blow is in his hand after it', () => {
    for (const blow of ['light', 'heavy'] as const) for (const after of [1, 4, 9, 14, 20, 30]) {
      const { a, p } = start('daggers');
      a.hands.press(blow);
      a.run(after);
      a.hands.press('weapon2');
      a.run(110);
      expect(p.arms, `${blow} ${after}`).toBe('daggers');
    }
  });
  it('by the wheel when there is only the sword stays where it is', () => {
    const { a, p } = start();
    for (const w of ['nextWeapon', 'lastWeapon', 'nextWeapon'] as const) {
      a.hands.press(w);
      a.run(60);
      expect(p.mover.drawn).toBe(true);
    }
  });
  it('stays in his hand when the wheel comes back to it in the middle of a blow', () => {
    for (const [first, second] of [['nextWeapon', 'lastWeapon'], ['nextWeapon', 'nextWeapon']] as const) {
      const { a, p } = start('daggers');
      a.hands.press('light');
      a.run(4);
      a.hands.press(first);
      a.run(3);
      a.hands.press(second);
      a.run(110);
      expect([p.arms, p.mover.drawn]).toEqual(['sword', true]);
    }
  });
  it('does not strike long after, when he dashed away instead', () => {
    const { a, p } = start('spear');
    let swung = 0;
    a.fight.events.on('swing', (e) => void (e.who === p && swung++));
    a.hands.press('weapon4');
    a.run(9);
    a.hands.press('light');
    a.run(2);
    a.hands.z = -1;
    a.hands.press('dodge');
    a.run(90);
    expect(swung).toBe(0);
  });
  it('strikes as soon as it is out, whenever the button was pressed', () => {
    for (const after of [1, 5, 8, 11, 14, 18]) {
      const { a, p } = start('spear');
      let swung = 0;
      a.fight.events.on('swing', (e) => void (e.who === p && swung++));
      a.hands.press('weapon4');
      a.run(after);
      a.hands.press('light');
      a.run(70);
      expect(swung, `${after}`).toBe(1);
    }
  });
});

describe('a red blow', () => {
  const hits = (kind: 'brute' | 'spearman' | 'swordsman' | 'bayan' | 'kharga' | 'qadan', move: string, after: number, x: number, z: number, away: number): boolean => {
    const a = arena(['toma', kind]);
    const foe = a.fight.fighters[1]!;
    const p = a.fight.player;
    p.mover.place(0, 0, 0);
    foe.mover.place(0, away, Math.PI);
    a.hands.face = { x: 0, z: 9 };
    a.run(30);
    let hurt = false;
    a.fight.events.on('blow', (b) => void (hurt ||= b.to === p && b.outcome === 'hit'));
    foe.target = p;
    foe.order = { move, wait: 0 };
    const m = MOVES[move]!;
    a.run(150, () => {
      const mine = foe.act?.name === move ? foe.act.frame : 0;
      if (mine === m.windup - m.warn! + after) [a.hands.x, a.hands.z] = [x, z], a.hands.press('dodge');
      if (mine > m.windup - m.warn! + after + 4) [a.hands.x, a.hands.z] = [0, 0];
    });
    return hurt;
  };
  it.each([['brute', 'clubCharge', 2.6], ['brute', 'clubSlam', 1.8], ['swordsman', 'sabreChop', 1.7], ['spearman', 'spearSweep', 2.2], ['spearman', 'spearFall', 4], ['swordsman', 'sabreSweep', 1.6], ['bayan', 'bannerWheel', 1.6], ['kharga', 'axeReaper', 1.6], ['qadan', 'malletMill', 1.5], ['spearman', 'spearWheel', 1.5]] as const)('of a %s (%s) falls where he stood, however early he dashed', (kind, move, away) => {
    expect(MOVES[move]!.tell).toBe('red');
    expect(hits(kind, move, 500, 1, 0, away), 'it does hit who stays').toBe(true);
    const bad: string[] = [];
    for (let after = 9; after < MOVES[move]!.warn! - 2; after += 3) for (const [x, z] of [[1, 0], [-1, 0], [0, -1]] as const) if (hits(kind, move, after, x, z, away)) bad.push(`${after}:${x},${z}`);
    expect(bad).toEqual([]);
  });
});

/** The player's answer pressed so many frames before the blade can land. */
function answer(move: string, key: 'block' | 'dodge', before: number, hold = false): { blows: Blow[]; health: number; posture: number; resolve: number; foe: string | undefined; foeHealth: number; counter: number } {
  const a = arena(['toma', move.startsWith('spear') ? 'spearman' : 'swordsman']);
  const foe = a.fight.fighters[1]!;
  const p = a.fight.player;
  p.mover.place(0, 0, 0);
  foe.mover.place(0, move.startsWith('spear') ? 2.2 : 1.4, Math.PI);
  a.hands.face = { x: 0, z: 9 };
  a.run(30);
  const blows: Blow[] = [];
  a.fight.events.on('blow', (b) => void blows.push(b));
  foe.target = p;
  foe.order = { move, wait: 0 };
  let landed = 0;
  // First find out when the blade really arrives, then answer relative to that.
  const probe = arena(['toma', move.startsWith('spear') ? 'spearman' : 'swordsman']);
  const q = probe.fight.fighters[1]!;
  probe.fight.player.mover.place(0, 0, 0);
  q.mover.place(0, move.startsWith('spear') ? 2.2 : 1.4, Math.PI);
  probe.hands.face = { x: 0, z: 9 };
  probe.run(30);
  probe.fight.events.on('blow', () => void (landed ||= q.act!.frame));
  q.target = probe.fight.player;
  q.order = { move, wait: 0 };
  probe.run(90);
  expect(landed, `${move} reaches him`).toBeGreaterThan(0);
  a.run(120, () => {
    if (foe.act?.name === move && foe.act.frame === landed - before) {
      a.hands.press(key);
      if (key === 'dodge') a.hands.x = 1;
      if (hold) a.hands.block = true;
    }
    if (blows.length) a.hands.x = 0;
  });
  return { blows, health: p.health, posture: p.posture, resolve: p.resolve, foe: foe.act?.kind, foeHealth: foe.health, counter: p.counter };
}

describe('on real bodies', () => {
  it('every attack of the player reaches a man in front of him', () => {
    for (const [arms, w] of Object.entries(WEAPONS) as [Arms, Weapon][]) {
      const list = [...Array.from({ length: w.combo }, (_, i) => (arms === 'sword' ? ['high', 'middle', 'low'] as const : ['middle'] as const).map((g) => w.light(g, i + 1))).flat(), ...(['high', 'middle', 'low'] as const).map((g) => w.heavy(g)), w.running, w.jumping, w.counter, w.side, w.draw, w.silent, ...w.skills.map((k) => k.move)];
      for (const move of list) {
        const own = MOVES[move]!;
        const a = arena(['toma', 'swordsman']);
        const [p, foe] = a.fight.fighters as [typeof a.fight.player, typeof a.fight.player];
        p.figure.arm(arms);
        foe.mover.place(0, own.through || own.leap ? 3 : 1.5, Math.PI);
        foe.health = 1000;
        let hits = 0;
        a.fight.events.on('blow', (b) => { if (b.outcome === 'hit') hits++; });
        a.run(20);
        p.target = foe;
        if (own.out === 'air') p.mover.leap(4.9, 0, 0.6);
        p.attack(move);
        a.run(110);
        // Of several arrows it is enough that some arrive.
        if (own.shoot) expect(hits, move).toBeGreaterThan(0);
        else expect(hits, move).toBe(1 + (own.again?.length ?? 0));
      }
    }
  });
  it('misses a man behind him and one out of reach', () => {
    for (const [x, z] of [[0, -1.6], [0, 4]] as const) {
      const a = arena(['toma', 'swordsman']);
      a.fight.fighters[1]!.mover.place(x, z, 0);
      let hits = 0;
      a.fight.events.on('blow', () => void hits++);
      a.run(20);
      a.hands.press('light');
      a.run(60);
      expect(hits).toBe(0);
    }
  });
  it('blocks, parries and dodges enemy attacks at the right moment', () => {
    const held = answer('sabreSlash', 'block', 20, true);
    expect(held.blows[0]?.outcome).toBe('block');
    expect(held.health).toBe(100);
    expect(answer('sabreSlash', 'block', 6).blows[0]?.outcome).toBe('parry');
    const perfect = answer('sabreSlash', 'block', 2);
    expect(perfect.blows[0]?.outcome).toBe('perfect');
    expect(perfect.resolve).toBe(1);
    // Light attacks can be blocked and turned, but nothing stops a red one.
    expect(answer('sabreLeap', 'block', 20, true).blows[0]?.outcome).toBe('block');
    expect(answer('sabreLeap', 'block', 2).blows[0]?.outcome).toBe('perfect');
    expect(answer('spearSweep', 'block', 20, true).blows[0]?.outcome).toBe('hit');
    expect(answer('sabreChop', 'block', 2).blows[0]?.outcome).toBe('hit');
    expect(answer('spearSweep', 'block', 2).blows[0]?.outcome).toBe('hit');
    const away = answer('spearSweep', 'dodge', 5);
    expect(away.blows[0]?.outcome).toBe('perfectDodge');
    expect(away.health).toBe(100);
    expect(away.resolve).toBe(1);
  });
  it('kills an ordinary soldier in two or three clean hits', () => {
    for (const kind of ['swordsman', 'spearman'] as const) {
      const a = arena(['toma', kind]);
      const foe = a.fight.fighters[1]!;
      let hits = 0;
      a.fight.events.on('blow', () => void hits++);
      a.run(300, () => { if (!foe.dead && !a.fight.player.act) { a.hands.press('light'); } });
      expect(foe.dead).toBe(true);
      expect(hits).toBeGreaterThanOrEqual(2);
      expect(hits).toBeLessThanOrEqual(4);
    }
  });
  it('breaks posture into a finisher', () => {
    const a = arena(['toma', 'swordsman']);
    const [p, foe] = [a.fight.player, a.fight.fighters[1]!];
    foe.posture = 5;
    const broken: string[] = [];
    a.fight.events.on('broken', (b) => void broken.push(b.who.kind.name));
    a.hands.press('light');
    a.run(24);
    expect(broken).toEqual(['Swordsman']);
    expect(foe.broken).toBe(true);
    a.run(20);
    a.hands.press('light');
    a.run(6);
    expect(p.act?.name).toBe('finisher');
    a.run(140);
    expect(foe.dead).toBe(true);
    expect(p.act).toBeNull();
    expect(p.resolve).toBe(1);
  });
  it('the block wears down, breaks, is gone for some seconds and comes back whole', () => {
    const a = arena(['toma', 'swordsman']);
    const [p, foe] = [a.fight.player, a.fight.fighters[1]!];
    let [broke, blocks] = [0, 0];
    a.fight.events.on('shattered', () => void broke++);
    a.fight.events.on('blow', (b) => { if (b.outcome === 'block') blocks++; });
    a.hands.block = true;
    a.hands.face = foe;
    foe.target = p;
    for (let i = 0; i < 12 && !broke; i++) {
      foe.order = { move: 'sabreSlash', wait: 0 };
      a.run(75);
    }
    expect(broke).toBe(1);
    expect(blocks).toBeGreaterThanOrEqual(3);
    expect(blocks).toBeLessThanOrEqual(6);
    expect(p.health).toBe(100);
    expect(p.warded).toBe(false);
    const before = blocks;
    foe.order = { move: 'sabreSlash', wait: 0 };
    a.run(75);
    expect(blocks).toBe(before);
    expect(p.health).toBeLessThan(100);
    a.run(WARDS[0]!.back * 60);
    expect(p.ward).toMatchObject({ gone: 0, now: WARDS[0]!.most });
    expect(p.warded).toBe(true);
  });
  it('a parry hurts the one who struck, a perfect one more', () => {
    const lost = (before: number): number => {
      const a = answer('sabreSlash', 'block', before);
      return a.foeHealth;
    };
    expect(lost(6)).toBe(KINDS.swordsman.health - COMBAT.parry.harm);
    expect(lost(2)).toBe(KINDS.swordsman.health - COMBAT.parry.perfectHarm);
  });
  it('a parried light attack hurts and stuns for three seconds, and gives his block back', () => {
    const a = arena(['toma', 'swordsman']);
    const [p, foe] = [a.fight.player, a.fight.fighters[1]!];
    let [stuns, left] = [0, 0];
    a.fight.events.on('riposte', (r) => { if (r.stun) stuns++; });
    a.hands.face = foe;
    a.run(30);
    Object.assign(p.ward, { now: 0, gone: 200 });
    foe.target = p;
    foe.health = 1000;
    foe.order = { move: 'sabreLeap', wait: 0 };
    a.run(400, () => {
      if (foe.act?.name === 'sabreLeap' && foe.act.frame === MOVES.sabreLeap!.windup - 1) a.hands.press('block');
      if (foe.stunned) left++;
      if (foe.stunned && left === 1) expect(p.ward.gone).toBeLessThan(110);
    });
    expect(stuns).toBe(1);
    expect(foe.health).toBeLessThanOrEqual(1000 - COMBAT.parry.harm * COMBAT.stun.harm);
    expect(left).toBeGreaterThanOrEqual(175);
    expect(left).toBeLessThanOrEqual(190);
  });
  it('the mouse wheel goes round through his weapons', () => {
    const a = arena(['toma']);
    const seen = (['nextWeapon', 'nextWeapon', 'nextWeapon', 'lastWeapon'] as const).map((k) => {
      a.hands.press(k);
      a.run(30);
      return a.fight.player.arms;
    });
    expect(seen).toEqual(['daggers', 'bow', 'spear', 'bow']);
  });
  it('everyone who fights has all three kinds of attack', () => {
    for (const [name, kind] of Object.entries(KINDS)) {
      // Whoever shoots has nothing without a mark: arrows.test.
      if (name === 'toma' || kind.range) continue;
      const all = [kind.plans, ...(kind.phases ?? []).map((p) => p.plans)].flat().flatMap((p) => p.moves);
      expect([...new Set(all.map((m) => MOVES[m]!.tell))].sort(), name).toEqual(['gold', 'red', 'white']);
    }
  });
  it('what he bought is felt in a fight', () => {
    const hit = (gear: number): number => {
      const a = arena(['toma', 'swordsman']);
      const [p, foe] = [a.fight.player, a.fight.fighters[1]!];
      p.pack = new Pack({ gear: { sword: gear } });
      p.fit();
      foe.health = 1000;
      a.hands.press('light');
      a.run(40);
      return 1000 - foe.health;
    };
    expect(hit(4) / hit(0)).toBeCloseTo(1 + 4 * GAIN.weapon);
    const hurt = (gear: number): number => {
      const a = arena(['toma', 'swordsman']);
      const [p, foe] = [a.fight.player, a.fight.fighters[1]!];
      p.pack = new Pack({ gear: { armour: gear } });
      p.fit();
      foe.target = p;
      foe.order = { move: 'sabreSlash', wait: 0 };
      a.run(75);
      return 100 - p.health;
    };
    expect(hurt(4) / hurt(0)).toBeCloseTo(1 - 4 * GAIN.armour);
  });
  it('charges a heavy attack while the key is held', () => {
    for (const [hold, name] of [[4, 30], [60, 48]] as const) {
      const a = arena(['toma', 'swordsman']);
      const foe = a.fight.fighters[1]!;
      foe.health = 1000;
      a.hands.press('heavy');
      a.hands.down.add('heavy');
      a.run(200, (f) => { if (f === hold) a.hands.down.delete('heavy'); });
      expect(1000 - foe.health).toBe(name);
    }
  });
  it('a combo flows on in a new guard after a hit', () => {
    const a = arena(['toma', 'swordsman']);
    const foe = a.fight.fighters[1]!;
    foe.health = 1000;
    const moves: string[] = [];
    a.fight.events.on('begin', (b) => void (b.who === a.fight.player && moves.push(b.move)));
    a.hands.press('light');
    a.run(70, (f) => { if (f === 22) a.hands.press('guardTurn'); if (f === 24) a.hands.press('light'); });
    expect(moves).toEqual(['middle1', 'low2']);
  });
  it('skills and healing cost resolve', () => {
    const a = arena(['toma', 'swordsman']);
    const p = a.fight.player;
    a.hands.press('skill3');
    a.run(4);
    expect(p.act).toBeNull();
    p.resolve = 3;
    a.hands.press('skill3');
    a.run(4);
    expect(p.act?.name).toBe('eightWinds');
    expect(p.resolve).toBe(1);
    a.run(80);
    p.health = 40;
    a.hands.press('heal');
    a.run(60);
    expect(p.health).toBe(75);
    expect(p.resolve).toBe(0);
  });
});

describe('breath', () => {
  it('limits running, and returns at rest', () => {
    const a = arena(['toma']);
    const m = a.fight.player.mover;
    a.hands.z = 1;
    a.hands.run = true;
    a.run(60 * 6);
    expect(m.running).toBe(true);
    a.run(60 * 5);
    expect(m.winded).toBe(true);
    expect(m.running).toBe(false);
    a.hands.z = 0;
    a.run(60 * 5);
    expect(m.stamina).toBe(STAMINA.most);
    expect(m.winded).toBe(false);
  });
});

describe('first cut', () => {
  const run = (o: { letGo: 'strike' | 'early' | 'never'; index?: number; late?: number; hold?: boolean }, seed = 3): string => {
    const c = new FirstCut(new Rng(seed), o.index ?? 0);
    let since = 0;
    for (let f = 0; f < 600 && !c.done; f++) {
      if (c.phase === 'strike') since++;
      const up = (o.letGo === 'strike' && since > (o.late ?? 8)) || (o.letGo === 'early' && c.phase === 'still' && c.frame > 20);
      c.step(o.hold !== false && f > 10 && !up);
    }
    return c.phase;
  };
  it('is won only by letting go after he moves', () => {
    expect(run({ letGo: 'strike' })).toBe('won');
    expect(run({ letGo: 'early' })).toBe('early');
    expect(run({ letGo: 'never' })).toBe('late');
    expect(run({ letGo: 'strike', hold: false })).toBe('late');
    expect(run({ letGo: 'strike', late: FIRST_CUT.window[2] + 1, index: 2 })).toBe('late');
  });
  it('fakes do not count as moving', () => {
    let fakes = 0;
    for (let seed = 1; seed < 20; seed++) {
      const c = new FirstCut(new Rng(seed), 0, 2);
      for (let f = 0; f < 1500 && !c.done; f++) {
        c.step(c.phase !== 'strike' || c.frame < 5);
        if (c.phase === 'fake' && c.frame === 0) fakes++;
      }
      expect(c.phase).toBe('won');
    }
    expect(fakes).toBeGreaterThan(5);
  });
});

const ROUNDS: Camp[] = [
  { title: 'one', who: [{ enemy: 0, x: 0, z: -9 }] },
  { title: 'two', who: [{ enemy: 1, x: 3, z: -9 }] },
  { title: 'three', who: [{ enemy: 0, x: -4, z: -9 }, { enemy: 1, x: 4, z: -9 }] },
];

describe('the bot', () => {
  it('usually wins when it answers and usually loses when it only swings', () => {
    const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
    const wins = (nerve: number): number => seeds.filter((s) => {
      const r = play(['swordsman', 'spearman'], ROUNDS, nerve, s);
      if (import.meta.env.VITE_DIAG && s < 6) console.log(nerve, r.won, r.round, Math.round(r.health), (r.frames / 60).toFixed(0), JSON.stringify(r.log));
      return r.won;
    }).length / seeds.length;
    const rate = [0.95, 0.6, 0].map(wins) as [number, number, number];
    if (import.meta.env.VITE_DIAG) console.log('win rates', rate);
    expect(rate[0]).toBeGreaterThan(0.75);
    expect(rate[2]).toBeLessThan(0.45);
  }, 120000);
  it('the same seed gives the same fight', () => {
    expect(play(['swordsman', 'spearman'], ROUNDS, 0.95, 2)).toEqual(play(['swordsman', 'spearman'], ROUNDS, 0.95, 2));
  });
});

describe('bosses', () => {
  it.each(['naidan', 'masanari', 'arslan'] as const)('%s can be beaten by someone who answers, not by someone who only swings', (who) => {
    const seeds = Array.from({ length: 16 }, (_, i) => i + 1);
    const camp: Camp[] = [{ title: who, boss: true, who: [{ enemy: 0, x: 0, z: -9 }] }];
    const all = [0.95, 0.6, 0].map((nerve) => seeds.map((s) => play([who], camp, nerve, s, 60 * 240, true)));
    const rate = all.map((l) => l.filter((r) => r.won).length / seeds.length);
    const long = all[0]!.filter((r) => r.won).map((r) => r.frames / 60).sort((a, b) => a - b);
    if (import.meta.env.VITE_DIAG) console.log(who, rate, long.map((l) => Math.round(l)).join(' '));
    expect(rate[0]).toBeGreaterThan(0.2);
    expect(rate[2]).toBeLessThan(0.1);
    expect(long[Math.floor(long.length / 2)]).toBeGreaterThan(25);
  }, 120000);
});

describe('getting stronger', () => {
  const D = { naidan: 3, masanari: 4, arslan: 5 } as const;
  it.each(['naidan', 'masanari', 'arslan'] as const)('%s as he stands on the island is very hard with a bare sword and fair with what he has won by then', (who) => {
    const camp: Camp[] = [{ title: who, boss: true, who: [{ enemy: 0, x: 0, z: -7 }] }];
    const wins = (gear: number, arms: Arms): number => Array.from({ length: 24 }, (_, s) => play([who], camp, 0.6, s + 1, 60 * 200, true, { danger: D[who], gear, arms, hold: true })).filter((r) => r.won).length / 24;
    const [bare, ready] = [wins(0, 'sword'), wins(3, ({ naidan: 'daggers', masanari: 'nunchucks', arslan: 'great' } as const)[who])];
    if (import.meta.env.VITE_DIAG) console.log(who, bare, ready);
    // Naidan is the first of them and forgives the most.
    expect(bare).toBeLessThan(who === 'naidan' ? 0.7 : 0.25);
    expect(ready).toBeGreaterThan(0.6);
  }, 120000);
});

describe('other weapons, food and stealth', () => {
  it('changes weapons, and the new one is drawn at once', () => {
    const a = arena(['toma', 'swordsman']);
    const p = a.fight.player;
    a.fight.fighters[1]!.health = 1e5;
    a.hands.press('weapon2');
    a.run(30);
    expect(p.arms).toBe('daggers');
    expect(p.mover.drawn).toBe(true);
    const begun: string[] = [];
    a.fight.events.on('begin', (b) => void (b.who === p && begun.push(b.move)));
    a.run(60, (f) => { if (f % 6 === 0) a.hands.press('light'); });
    expect(begun.slice(0, 4)).toEqual(['dag1', 'dag2', 'dag3', 'dag4']);
    a.run(60);
    a.hands.press('weapon2');
    a.run(60);
    expect(p.mover.drawn).toBe(false);
  });
  it('eats, and a salve works slowly', () => {
    const a = arena(['toma']);
    const p = a.fight.player;
    p.pack = new Pack({ items: { riceBall: 1, salve: 1 } });
    p.health = 20;
    a.hands.press('heal');
    a.run(60);
    expect(p.health).toBe(50);
    expect(p.pack.items.riceBall).toBe(0);
    a.hands.press('heal');
    a.run(45);
    expect(p.health).toBeLessThan(65);
    a.run(60 * 9);
    expect(p.health).toBe(100);
  });
  it('a blow against someone who has not seen him does far more', () => {
    const hurt = (aware: boolean): number => {
      const a = arena(['toma', 'brute']);
      const foe = a.fight.fighters[1]!;
      foe.mover.place(0, 1.6, 0);
      foe.health = 1000;
      foe.aware = aware;
      a.hands.press('light');
      a.run(50);
      return 1000 - foe.health;
    };
    // Of a plain cut his armour keeps its share. Struck unawares it does not help him.
    expect(hurt(true)).toBeCloseTo(14 * (1 - KINDS.brute.mail), 6);
    expect(hurt(false)).toBe(96);
  });
  const camp = (crouched: boolean, heading: number): { seen: number; bout: Bout; p: Fighter } => {
    const solids = new Solids({ height: () => 0 });
    const fight = new Fight(5);
    const hands = new Hands();
    fight.add(figure('toma', solids), 'toma', 0).input = hands;
    fight.add(figure('swordsman', solids), 'swordsman', 1);
    fight.add(figure('spearman', solids), 'spearman', 1);
    const bout = new Bout(fight, [{ title: 'camp', who: [{ enemy: 0, x: 0, z: 0, heading }, { enemy: 1, x: 5, z: 3, heading }] }], solids, { x: 0, z: -16, heading: 0 });
    const p = fight.player;
    p.mover.place(0, -16, 0);
    p.mover.crouched = crouched;
    let seen = -1;
    for (let f = 0; f < 60 * 25 && seen < 0; f++) {
      hands.z = p.z < -1.7 ? 1 : 0;
      if (p.z >= -1.7) break;
      hands.tick();
      bout.step();
      fight.step(STEP, f * STEP);
      if (fight.hunters().length) seen = f;
    }
    return { seen, bout, p };
  };
  it('guards see him coming, but not if he creeps up behind them', () => {
    const front = camp(false, Math.PI);
    expect(front.seen).toBeGreaterThan(0);
    expect(front.bout.left.length).toBe(2);
    expect(Math.abs(front.p.z)).toBeGreaterThan(5);
    expect(camp(true, 0).seen).toBe(-1);
    expect(camp(false, 0).seen).toBeGreaterThan(0);
  });
  it('a master changes his ways as he weakens, and is not ended by one finisher', () => {
    const a = arena(['toma', 'naidan']);
    const [p, foe] = a.fight.fighters as [Fighter, Fighter];
    const stages: number[] = [];
    a.fight.events.on('phase', (e) => void stages.push(e.stage));
    for (let i = 0; i < 9 && !foe.dead; i++) {
      foe.mover.place(p.x, p.z + 1.4, Math.PI);
      foe.suffer('stagger', 70, 0, 0, 0);
      a.run(6);
      a.hands.press('light');
      a.run(150);
    }
    expect(stages).toEqual([1, 2]);
    expect(foe.dead).toBe(true);
  });
});

describe('a second man', () => {
  const just = { ...OPEN, spared: true };
  it('does no harm right after a hit, but his blow can still be turned', () => {
    expect(judge('white', just)).toBe('none');
    expect(judge('red', { ...just, helpless: true })).toBe('none');
    expect(judge('gold', { ...just, parryAge: 0 })).toBe('perfect');
    expect(judge('white', { ...just, blocking: true })).toBe('block');
  });
});
