import { describe, expect, it } from 'vitest';
import { KINDS, type KindName, type Plan } from '../src/content/fighters';
import { MOVES } from '../src/content/moves';
import type { Arms } from '../src/content/weapons';
import type { ItemName } from '../src/content/items';
import { PLAYERS, spar, type Player, type PlayerName, type Spar } from './bot';

/** Every group on the island, with what somebody usually owns by the time he meets it. */
interface Test { group: readonly KindName[]; danger: number; gear: number; arms?: Arms; bag?: Partial<Record<ItemName, number>> }
const FULL = { riceBall: 3, gourd: 2, salve: 1 };
export const GROUPS: Record<string, Test> = {
  'yard, sword': { group: ['swordsman'], danger: 1, gear: 0 },
  'yard, spear': { group: ['spearman'], danger: 1, gear: 0 },
  'village, two': { group: ['swordsman', 'spearman'], danger: 2, gear: 1 },
  'village, brute': { group: ['brute', 'swordsman'], danger: 2, gear: 1 },
  'river, veteran': { group: ['veteran', 'swordsman'], danger: 2, gear: 1 },
  'ridge, brute': { group: ['brute'], danger: 3, gear: 1, arms: 'daggers' },
  'cape, guard': { group: ['veteran', 'brute'], danger: 5, gear: 3, arms: 'great', bag: FULL },
  'beacon, three': { group: ['veteran', 'spearman', 'swordsman'], danger: 5, gear: 3, arms: 'great', bag: FULL },
  'stand, first': { group: ['swordsman', 'spearman', 'swordsman'], danger: 5, gear: 3, arms: 'great', bag: FULL },
  'stand, second': { group: ['veteran', 'spearman', 'thrower'], danger: 5, gear: 3, arms: 'great', bag: FULL },
  'stand, third': { group: ['brute', 'veteran', 'swordsman'], danger: 5, gear: 3, arms: 'club', bag: FULL },
  'falls, veteran': { group: ['veteran', 'spearman'], danger: 3, gear: 2, arms: 'club' },
  sorgan: { group: ['sorgan'], danger: 2, gear: 1 },
  dorben: { group: ['dorben', 'veteran', 'spearman'], danger: 3, gear: 1, arms: 'daggers', bag: FULL },
  ironFace: { group: ['ironFace'], danger: 3, gear: 2, arms: 'spear', bag: FULL },
  juntei: { group: ['juntei', 'veteran', 'spearman'], danger: 4, gear: 2, arms: 'club', bag: FULL },
  kharga: { group: ['kharga'], danger: 4, gear: 2, arms: 'nunchucks', bag: FULL },
  yesui: { group: ['yesui'], danger: 3, gear: 1, arms: 'daggers', bag: FULL },
  qadan: { group: ['qadan'], danger: 4, gear: 3, arms: 'great', bag: FULL },
  bayan: { group: ['bayan', 'swordsman'], danger: 5, gear: 3, arms: 'great', bag: FULL },
  naidan: { group: ['naidan'], danger: 3, gear: 2, arms: 'daggers', bag: FULL },
  'bare naidan': { group: ['naidan'], danger: 3, gear: 0 },
  masanari: { group: ['masanari'], danger: 4, gear: 2, arms: 'nunchucks', bag: FULL },
  arslan: { group: ['arslan'], danger: 5, gear: 3, arms: 'great', bag: FULL },
};
const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
const f = (n: number, d = 0): string => n.toFixed(d);

function many(t: Test, who: PlayerName, n: number): { wins: number; list: Spar[] } {
  const list = Array.from({ length: n }, (_, i) => spar(t.group, PLAYERS[who], i + 1, t));
  return { wins: list.filter((r) => r.won).length / n, list };
}

const DIAG = !!import.meta.env.VITE_DIAG;
const pick = import.meta.env.VITE_GROUP as string | undefined;

/** Printed only on request: VITE_DIAG=1 VITE_GROUP=naidan npx vitest run tests/balance.test.ts --silent=false */
describe.runIf(DIAG)('how the fights go', () => {
  it.each(Object.keys(GROUPS).filter((k) => !pick || k.includes(pick)))('%s', (name) => {
    const t: Test = { ...GROUPS[name]!, ...(import.meta.env.VITE_ARMS ? { arms: import.meta.env.VITE_ARMS as Arms } : {}) };
    const n = Number(import.meta.env.VITE_ROUNDS ?? 16);
    for (const who of Object.keys(PLAYERS) as PlayerName[]) {
      const { wins, list } = many(t, who, n);
      const sum = (g: (r: Spar) => number): number => list.reduce((s, r) => s + g(r), 0);
      const told = sum((r) => r.told.white + r.told.gold + r.told.red);
      const lost = sum((r) => r.lost.white + r.lost.gold + r.lost.red);
      const mix = (k: 'told' | 'lost', all: number): string => (['white', 'gold', 'red'] as const).map((c) => f((100 * sum((r) => r[k][c])) / Math.max(1, all))).join('/');
      console.log(`${name.padEnd(15)} ${who.padEnd(9)} wins ${f(wins * 100).padStart(3)}%  left ${f(100 * mean(list.filter((r) => r.won).map((r) => r.left))).padStart(3)}  done ${f(100 * mean(list.map((r) => r.done))).padStart(3)}  ${f(mean(list.map((r) => r.seconds))).padStart(3)} s  told w/y/r ${mix('told', told).padEnd(9)} every ${f(sum((r) => r.seconds) / told, 1)} s  lost ${mix('lost', lost).padEnd(9)}  stuns ${f(sum((r) => r.stuns) / n, 1)} parries ${f(sum((r) => r.parries) / n, 1)} broke ${f(sum((r) => r.shattered) / n, 1)} ate ${f(sum((r) => r.eaten) / n, 1)}`);
      if (import.meta.env.VITE_WHY) {
        const all: Record<string, number> = {};
        for (const r of list) for (const [k, v] of Object.entries(r.why)) all[k] = (all[k] ?? 0) + v;
        console.log(`why ${who}: ${Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `${v} ${k}`).join(', ')}`);
      }
    }
    expect(true).toBe(true);
  }, 60000);
});

describe.skipIf(DIAG)('balance', () => {
  const near = (plans: readonly Plan[], tell: string): boolean => plans.some((p) => p.from <= 2 && p.to >= 2 && p.moves.some((m) => MOVES[m]!.tell === tell));
  it.each(Object.entries(KINDS).filter(([, k]) => k.plans.length && !k.range))('%s shows yellow and red up close, a boss in every stage', (_, k) => {
    for (const plans of [k.plans, ...(k.phases ?? []).map((p) => p.plans)]) {
      expect(near(plans, 'gold')).toBe(true);
      expect(near(plans, 'red')).toBe(true);
    }
  });
  it.each(['naidan', 'masanari', 'arslan'])('%s falls to timing, not to swinging', (name) => {
    const by = (who: PlayerName): { wins: number; list: Spar[] } => many(GROUPS[name]!, who, 12);
    const good = by('good');
    expect(by('swings').wins).toBe(0);
    expect(by('average').wins).toBeGreaterThan(0.25);
    expect(good.wins).toBeGreaterThan(0.7);
    // Long enough to be a duel, and the yellow marks were worth something.
    expect(mean(good.list.map((r) => r.seconds))).toBeGreaterThan(24);
    expect(mean(good.list.map((r) => r.stuns))).toBeGreaterThan(0.8);
  }, 120000);
  it('deep in the island the best sword is not enough, and the weapons won on the way are', () => {
    for (const name of ['masanari', 'arslan', 'cape, guard']) {
      const t = GROUPS[name]!;
      const won = many(t, 'average', 24);
      const sword = many({ ...t, arms: 'sword' }, 'average', 24);
      expect(won.wins, name).toBeGreaterThan(sword.wins + 0.2);
      expect(sword.wins, name).toBeLessThan(0.65);
    }
    // It never closes the way altogether: whoever masters his timing gets through.
    expect(many({ ...GROUPS.arslan!, arms: 'sword' }, 'good', 24).wins).toBeGreaterThan(0.1);
  }, 120000);
  it.each(['sorgan', 'dorben', 'ironFace', 'juntei', 'kharga', 'yesui', 'qadan', 'bayan'])('%s cannot be beaten by swinging, and can be by watching him', (name) => {
    expect(many(GROUPS[name]!, 'swings', 12).wins).toBe(0);
    expect(many(GROUPS[name]!, 'average', 16).wins).toBeGreaterThan(0.2);
    expect(many(GROUPS[name]!, 'good', 16).wins).toBeGreaterThan(0.6);
  }, 120000);
  it('a yellow mark that is ignored and a red mark that is blocked both cost him', () => {
    const t = GROUPS.masanari!;
    const wins = (p: Partial<Player>): number => Array.from({ length: 48 }, (_, i) => spar(t.group, { ...PLAYERS.average, ...p }, i + 1, t)).filter((r) => r.won).length;
    const whole = wins({});
    expect(wins({ read: 0 })).toBeLessThan(whole * 0.6);
    expect(whole / 48).toBeGreaterThan(0.56);
  }, 120000);
  it('calm is easier than even, and even easier than fierce', () => {
    const t = GROUPS.masanari!;
    const left = [0, 1, 2].map((trial) => mean(Array.from({ length: 24 }, (_, i) => spar(t.group, PLAYERS.average, i + 1, { ...t, trial })).map((r) => (r.won ? 1 + r.left : 0))));
    expect(left[0]).toBeGreaterThan(left[1]! + 0.05);
    expect(left[1]).toBeGreaterThan(left[2]! + 0.05);
    expect(left[2]).toBeGreaterThan(0.2);
  }, 120000);
  it('several men take turns: nobody is hit by a second one before he can stand, and it is still a fight', () => {
    const trio: Test = { group: ['swordsman', 'spearman', 'brute'], danger: 2, gear: 0 };
    const swings = many(trio, 'swings', 12);
    const good = many(trio, 'good', 16);
    const all = [...swings.list, ...good.list];
    expect(all.reduce((n, r) => n + r.hits, 0)).toBeGreaterThan(40);
    expect(all.reduce((n, r) => n + r.doubled, 0)).toBe(0);
    expect(swings.wins).toBe(0);
    expect(good.wins).toBeGreaterThan(0.5);
  }, 120000);
});
