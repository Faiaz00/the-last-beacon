import type { Arms } from '../src/content/weapons';
import { Figure } from '../src/actors/actor';
import type { Manner } from '../src/actors/animator';
import type { Command } from '../src/actors/mover';
import type { Action } from '../src/content/controls';
import { KINDS, TRIALS, type KindName } from '../src/content/fighters';
import type { ItemName } from '../src/content/items';
import type { Tell } from '../src/content/moves';
import { Rng } from '../src/core/rng';
import type { PoseName } from '../src/actors/poses';
import { Bout, type Camp } from '../src/combat/bout';
import { Fight } from '../src/combat/fight';
import type { Fighter } from '../src/combat/fighter';
import { foeDamage, foeHealth, foeMail, GEAR_NAMES } from '../src/content/gear';
import { Pack } from '../src/combat/pack';
import { Solids } from '../src/world/solids';

export const STEP = 1 / 60;
const flat = { height: () => 0 };

const MANNERS: Record<Exclude<KindName, 'toma' | 'swordsman' | 'spearman'>, Manner> = {
  veteran: { idle: 'twin', walk: 'keep', scale: 1.03, wide: 1.03, ready: 'twin', cover: 'sabreCover' },
  brute: { idle: 'brute', walk: 'keep', scale: 1.12, wide: 1.52, ready: 'brute', cover: 'bruteCover' },
  archer: { idle: 'bowReady', walk: 'keep', scale: 0.99, wide: 0.95, ready: 'bowReady', cover: 'bowReady', arms: 'bow' },
  marksman: { idle: 'bowReady', walk: 'keep', scale: 1.05, wide: 1.02, ready: 'bowReady', cover: 'bowReady', arms: 'bow' },
  thrower: { idle: 'thrower', walk: 'keep', scale: 0.96, wide: 1, ready: 'thrower' },
  naidan: { idle: 'spear', walk: 'keep', scale: 1.1, wide: 1.17, ready: 'spearReady', cover: 'spearCover' },
  masanari: { idle: 'proud', walk: 'hilt', scale: 1.05, wide: 1.03 },
  sorgan: { idle: 'proud', walk: 'free', scale: 1.02, wide: 0.97, ready: 'daggerReady', cover: 'daggerCover', arms: 'daggers' },
  dorben: { idle: 'spear', walk: 'keep', scale: 1.1, wide: 1.24, ready: 'spearReady', cover: 'spearCover' },
  ironFace: { idle: 'brute', walk: 'keep', scale: 1.16, wide: 1.24, ready: 'brute', cover: 'bruteCover' },
  juntei: { idle: 'chuckReady', walk: 'keep', scale: 1.09, wide: 1.14, ready: 'chuckReady', cover: 'chuckCover', arms: 'nunchucks' },
  kharga: { idle: 'brute', walk: 'keep', scale: 1.14, wide: 1.16, ready: 'guardHigh', cover: 'block' },
  yesui: { idle: 'bowReady', walk: 'keep', scale: 1.09, wide: 0.9, ready: 'bowReady', cover: 'bowReady', arms: 'bow' },
  qadan: { idle: 'shield', walk: 'keep', scale: 1.13, wide: 1.2, ready: 'shield', cover: 'shield' },
  bayan: { idle: 'spear', walk: 'keep', scale: 1.12, wide: 1.06, ready: 'spearReady', cover: 'spearCover' },
  arslan: { idle: 'heavy', walk: 'hilt', scale: 1.07, wide: 1.08, ready: 'sabreReady', cover: 'sabreCover' },
};
export const figure = (kind: KindName, solids = new Solids(flat)): Figure =>
  new Figure(kind !== 'toma' && kind !== 'swordsman' && kind !== 'spearman' ? { ...MANNERS[kind] } : kind === 'toma' ? { idle: 'stand', walk: 'hilt', scale: 1 } : kind === 'swordsman' ? { idle: 'sabreReady', walk: 'keep', scale: 1, ready: 'sabreReady' as PoseName, cover: 'sabreCover' } : { idle: 'spear', walk: 'keep', scale: 1.02, wide: 0.98, ready: 'spearReady', cover: 'spearCover' }, solids, () => -1e4);

/** Hands that press what they are told to. */
export class Hands implements Command {
  x = 0;
  z = 0;
  run = false;
  block = false;
  face: { x: number; z: number } | null = null;
  readonly down = new Set<Action>();
  sight: Command["sight"] = null;
  private readonly pressed = new Map<Action, number>();
  press(a: Action): void {
    this.pressed.set(a, 8);
  }
  take(a: Action): boolean {
    return this.pressed.delete(a);
  }
  held(a: Action): boolean {
    return this.down.has(a);
  }
  tick(): void {
    for (const [a, n] of this.pressed) if (n <= 1) this.pressed.delete(a); else this.pressed.set(a, n - 1);
  }
}

/** A fight without a picture. The first is the player. */
export function arena(kinds: KindName[], seed = 1): { fight: Fight; hands: Hands; run(frames: number, each?: (f: number) => void): void } {
  const solids = new Solids(flat);
  const fight = new Fight(seed);
  const hands = new Hands();
  kinds.forEach((k, i) => {
    const f = fight.add(figure(k, solids), k, i ? 1 : 0);
    f.mover.place(0, i * 1.4, i ? Math.PI : 0);
  });
  const p = fight.player;
  p.input = hands;
  p.mover.drawn = true;
  let t = 0;
  const run = (frames: number, each?: (f: number) => void): void => {
    for (let i = 0; i < frames; i++) {
      each?.(i);
      hands.tick();
      fight.step(STEP, (t += STEP));
    }
  };
  return { fight, hands, run };
}

/** `nerve` 1 answers nearly every attack, 0 only swings. */
export function play(kinds: KindName[], rounds: Camp[], nerve: number, seed: number, most = 60 * 240, food = false, o: { danger?: number; gear?: number; hold?: boolean; arms?: Arms } = {}): { won: boolean; round: number; health: number; frames: number; log: Record<string, number> } {
  const solids = new Solids(flat);
  const fight = new Fight(seed);
  const hands = new Hands();
  fight.add(figure('toma', solids), 'toma', 0).input = hands;
  const danger = o.danger ?? 1;
  for (const k of kinds) fight.add(figure(k, solids), k, 1, foeHealth(danger), foeDamage(danger), foeMail(KINDS[k].mail, danger));
  const bout = new Bout(fight, rounds, solids, { x: 0, z: 0, heading: Math.PI }, { delay: 30, inTurn: true });
  const p = fight.player;
  p.mover.place(0, 0, Math.PI);
  if (food || o.gear) p.pack = new Pack({ items: food ? undefined : {} });
  if (o.gear) for (const g of GEAR_NAMES) p.pack!.gear[g] = o.gear;
  if (o.arms) {
    p.pack!.found.add(o.arms);
    p.arm(o.arms);
  }
  p.fit();
  p.health = p.kind.health;
  const log: Record<string, number> = {};
  const count = (k: string): void => void (log[k] = (log[k] ?? 0) + 1);
  fight.events.on('blow', (b) => count(`${b.to.team ? 'enemy' : 'toma'} ${b.outcome}`));
  fight.events.on('shattered', () => count('guard broken'));
  fight.events.on('riposte', () => count('riposte'));
  fight.events.on('broken', (b) => count(`${b.who.team ? 'enemy' : 'toma'} broken`));
  const luck = fight.rng;
  let answered: unknown = null;
  let plan: { at: number; how: 'parry' | 'dodge' } | null = null;
  let rest = 0;
  let f = 0;
  for (; f < most && bout.phase !== 'over' && bout.phase !== 'lost'; f++) {
    const foes = fight.foes(p).sort((a: Fighter, b: Fighter) => p.reach(a) - p.reach(b));
    const near = foes[0];
    hands.x = hands.z = 0;
    hands.block = hands.run = false;
    p.target = near ?? null;
    hands.face = near ? { x: near.x, z: near.z } : null;
    if (near) {
      const d = p.reach(near);
      const u = [(near.x - p.x) / d, (near.z - p.z) / d] as const;
      const threat = foes.find((o) => o.attacking && o.act!.frame <= o.act!.move!.windup + o.act!.move!.active && p.reach(o) < o.act!.move!.ideal + o.act!.move!.step + 0.9);
      if (threat && threat.act !== answered && threat.act!.wait === 0 && threat.act!.frame === Math.max(1, threat.act!.move!.windup - 11)) {
        answered = threat.act;
        if (luck.next() < nerve) plan = threat.act!.move!.tell !== 'red' ? { at: 7 + Math.round(luck.range(-3, 3)), how: 'parry' } : { at: 7, how: 'dodge' };
      }
      if (plan && --plan.at <= 0) {
        if (plan.how === 'parry') hands.press('block');
        else {
          hands.x = u[1];
          hands.z = -u[0];
          hands.press('dodge');
        }
        plan = null;
      }
      // Blade up while something is coming that he does not mean to answer.
      if (o.hold && nerve > 0 && threat && !plan && !p.act && !p.ward.gone && threat.act!.move!.tell !== 'red') hands.block = true;
      if (food && p.health < p.kind.health / 2 && !threat && !p.act) hands.press('heal');
      const open = !threat || nerve === 0;
      if (rest > 0) rest--;
      if (open) {
        if (d > 1.9) {
          hands.x = u[0];
          hands.z = u[1];
        } else if (rest === 0 && f % 5 === 0) {
          hands.press(near.broken || p.counter > 0 || nerve === 0 || luck.next() < 0.8 ? 'light' : 'heavy');
          if (p.act?.kind === 'attack' && luck.next() < 0.3) rest = nerve ? 25 : 0;
        }
      }
    }
    hands.tick();
    bout.step();
    fight.step(STEP, f * STEP);
  }
  return { won: bout.phase === 'over', round: bout.round, health: p.health, frames: f, log };
}

/** How well somebody plays. Times are frames, chances 0 to 1. */
export interface Player {
  /** From the mark to knowing what it means. */
  react: number;
  /** How far off his presses are, as a standard deviation. */
  slip: number;
  /** Chance to read a mark right. Read wrong it is only blocked. */
  read: number;
  /** Chance to try a parry against a plain and a yellow attack. Otherwise he holds a block. */
  parry: readonly [number, number];
  /** Chance per opening to swing into something that is already coming. */
  greed: number;
  /** Knows which guard beats whom, and uses his skills. */
  wise: boolean;
  /** Does nothing about attacks at all. */
  deaf?: boolean;
  /** Turns no blow and dodges none, only holds his block. */
  wall?: boolean;
}
export const PLAYERS = {
  swings: { react: 0, slip: 0, read: 0, parry: [0, 0], greed: 1, wise: false, deaf: true },
  blocks: { react: 14, slip: 4, read: 0, parry: [0, 0], greed: 0, wise: false, wall: true },
  beginner: { react: 21, slip: 6.5, read: 0.72, parry: [0.1, 0.55], greed: 0.4, wise: false },
  average: { react: 16, slip: 4, read: 0.9, parry: [0.4, 0.85], greed: 0.15, wise: false },
  good: { react: 13, slip: 2.6, read: 0.98, parry: [0.8, 0.98], greed: 0.03, wise: true },
} as const satisfies Record<string, Player>;
export type PlayerName = keyof typeof PLAYERS;

export interface Spar {
  won: boolean;
  /** Share of his health that was left, seconds it took, and share of the enemies' health that was gone. */
  left: number;
  seconds: number;
  done: number;
  /** Attacks that were announced and health lost, by kind. */
  told: Record<Tell, number>;
  lost: Record<Tell, number>;
  stuns: number;
  parries: number;
  shattered: number;
  eaten: number;
  /** Hits he took, and those of another man within half a second of the last one. */
  hits: number;
  doubled: number;
  /** What he was doing when he was hit. */
  why: Record<string, number>;
}

/** One group of enemies against one player who sees what is on the screen and is as slow and wrong as people are. */
export function spar(group: readonly KindName[], who: Player, seed: number, o: { danger?: number; gear?: number; bag?: Partial<Record<ItemName, number>>; most?: number; trial?: number; arms?: Arms } = {}): Spar {
  const solids = new Solids(flat);
  const fight = new Fight(seed);
  if (o.trial !== undefined) fight.trial = TRIALS[o.trial]!;
  const hands = new Hands();
  const danger = o.danger ?? 1;
  fight.add(figure('toma', solids), 'toma', 0).input = hands;
  for (const k of group) fight.add(figure(k, solids), k, 1, foeHealth(danger), foeDamage(danger), foeMail(KINDS[k].mail, danger));
  const camp: Camp = { title: '', boss: group.some((k) => KINDS[k].phases), who: group.map((_, i) => ({ enemy: i, x: (i - (group.length - 1) / 2) * 3, z: -8 })) };
  const bout = new Bout(fight, [camp], solids, { x: 0, z: 0, heading: Math.PI }, { delay: 5, inTurn: true });
  const p = fight.player;
  p.mover.place(0, 0, Math.PI);
  p.pack = new Pack({ items: o.bag ?? { riceBall: 2, gourd: 1 } });
  for (const g of GEAR_NAMES) p.pack.gear[g] = o.gear ?? 0;
  p.fit();
  p.health = p.kind.health;
  p.mover.drawn = true;
  if (o.arms) {
    p.pack.found.add(o.arms);
    p.arm(o.arms);
    p.fit();
  }
  const out: Spar = { won: false, left: 0, seconds: 0, done: 0, told: { white: 0, gold: 0, red: 0 }, lost: { white: 0, gold: 0, red: 0 }, stuns: 0, parries: 0, shattered: 0, eaten: 0, hits: 0, doubled: 0, why: {} };
  let f = 0;
  let last: { by: Fighter; at: number } | null = null;
  // His own luck, so that a change to him does not change theirs.
  const luck = new Rng(seed * 977 + 13);
  const normal = (): number => Math.sqrt(-2 * Math.log(1 - luck.next())) * Math.cos(2 * Math.PI * luck.next());
  type Answer = { act: NonNullable<Fighter['act']>; from: Fighter; how: 'parry' | 'block' | 'dodge'; at: number; done: boolean };
  let plan = null as Answer | null;
  let before = p.health;
  const answer = (f: Fighter, tell: Tell): void => {
    const move = f.act!.move!;
    if (who.deaf || p.reach(f) > Math.max(move.ideal + move.step + 1.2, (move.radius ?? 0) + 0.8)) return;
    const seen = tell === 'white' || luck.next() < who.read ? tell : 'white';
    const how = who.wall ? 'block' : seen === 'red' ? 'dodge' : luck.next() < who.parry[seen === 'gold' ? 1 : 0] ? 'parry' : 'block';
    const best = move.windup + (how === 'parry' ? -2 : how === 'dodge' ? -5 : -14) + normal() * who.slip;
    // The nearest danger counts, a later one waits until this is over.
    if (!plan || plan.done || plan.at > best || plan.from === f) plan = { act: f.act!, from: f, how, at: Math.max(f.act!.frame + who.react, best), done: false };
  };
  // A plain attack shows in the body from the first moment. A mark says more, but later.
  fight.events.on('begin', ({ who: f }) => void (f.team && f.act?.move?.tell === 'white' && answer(f, 'white')));
  fight.events.on('tell', ({ who: f, tell }) => {
    if (!f.team) return;
    out.told[tell]++;
    if (tell !== 'white') answer(f, tell);
  });
  fight.events.on('blow', (b) => {
    if (b.to === p && b.outcome === 'hit') {
      const why = !plan ? 'no plan' : plan.act !== b.from.act ? 'other plan' : !plan.done ? `waiting ${plan.how}` : `did ${plan.how}`;
      const k = `${b.tell} ${why} | ${p.act ? `${p.act.kind}${p.act.guarded ? ' guarded' : ''}` : p.mover.mode}${p.ward.gone ? ' noward' : ''}`;
      out.why[k] = (out.why[k] ?? 0) + 1;
    }
    if (b.to === p && b.outcome === 'hit') {
      out.hits++;
      if (last && last.by !== b.from && f - last.at < 30) out.doubled++;
      last = { by: b.from, at: f };
    }
    if (b.to === p && b.outcome === 'hit') out.lost[b.tell] += b.health * b.from.power * p.worn;
    if (b.to === p && (b.outcome === 'parry' || b.outcome === 'perfect')) out.parries++;
  });
  fight.events.on('riposte', (r) => void (r.stun && out.stuns++));
  fight.events.on('shattered', () => void out.shattered++);
  fight.events.on('heal', () => void out.eaten++);
  const whole = fight.fighters.slice(1).reduce((s, f) => s + f.kind.health, 0);
  const most = o.most ?? 60 * 200;
  let rest = 0;
  let greedy = false;
  for (; f < most && bout.phase !== 'won' && bout.phase !== 'over' && bout.phase !== 'lost'; f++) {
    const near = fight.foes(p).sort((a, b) => p.reach(a) - p.reach(b))[0];
    hands.x = hands.z = 0;
    hands.block = hands.run = false;
    if (p.health < before - 1) rest = Math.max(rest, 8);
    before = p.health;
    if (plan && (plan.from.act !== plan.act || plan.act.frame > plan.act.move!.windup + plan.act.move!.active + 1)) plan = null;
    if (near) {
      // Somebody who lies open is worth more than somebody who stands closer.
      const open = fight.foes(p).filter((e) => e.broken && p.reach(e) < 3.4)[0];
      const foe: Fighter = plan?.from ?? open ?? (p.target && !p.target.dead && !p.target.away && p.reach(p.target) < p.reach(near) + 1.2 ? p.target : near);
      p.target = foe;
      const d = p.reach(foe);
      const u = [(foe.x - p.x) / d, (foe.z - p.z) / d] as const;
      hands.face = { x: foe.x, z: foe.z };
      if (who.wise && foe.kind.weak && p.mover.guard !== foe.kind.weak && !p.act && !plan && f % 20 === 0) hands.press(foe.kind.weak === 'high' ? 'guardHigh' : foe.kind.weak === 'middle' ? 'guardMiddle' : 'guardLow');
      if (plan && plan.act.frame >= plan.at) {
        if (plan.how === 'dodge') {
          if (!plan.done) {
            const s = luck.next() < 0.5 ? 1 : -1;
            hands.press('dodge');
            hands.x = u[1] * s;
            hands.z = -u[0] * s;
          }
        } else {
          // Pressed and held: too early it is still a block.
          if (!plan.done) hands.press('block');
          hands.block = true;
        }
        plan.done = true;
      }
      if (f % 30 === 0) greedy = luck.next() < who.greed;
      if (rest > 0) rest--;
      // Who trusts only his block has it up whenever he is not swinging.
      if (who.wall && rest > 0 && d < 4) hands.block = true;
      const free = !plan || (greedy && !plan.done);
      if (free && !hands.block) {
        if (!who.deaf && p.health < p.kind.health * 0.42 && !p.act && d > 1.2 && !foe.attacking) hands.press('heal');
        else if (d > 1.9) {
          hands.x = u[0];
          hands.z = u[1];
          hands.run = d > 5;
        } else if (rest === 0 && f % 6 === 0) {
          if (who.wise && !foe.stunned && p.resolve >= 3 && luck.next() < 0.2) hands.press('skill1');
          else hands.press(foe.broken || p.counter > 0 || p.side > 0 || luck.next() < 0.85 ? 'light' : 'heavy');
          if (p.act?.kind === 'attack' && luck.next() < 0.25 && !foe.broken) rest = who.deaf ? 0 : 22;
        }
      }
    }
    hands.tick();
    bout.step();
    fight.step(STEP, f * STEP);
  }
  out.won = !p.dead && fight.foes(p).length === 0;
  out.left = Math.max(0, p.health / p.kind.health);
  out.seconds = f / 60;
  out.done = 1 - fight.foes(p).reduce((s, e) => s + e.health, 0) / whole;
  return out;
}
