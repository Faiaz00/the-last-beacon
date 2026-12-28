import { Figure } from '../src/actors/actor';
import type { Manner } from '../src/actors/animator';
import type { Command } from '../src/actors/mover';
import type { Action } from '../src/content/controls';
import type { KindName } from '../src/content/fighters';
import type { PoseName } from '../src/actors/poses';
import { Bout, type Camp } from '../src/combat/bout';
import { Fight } from '../src/combat/fight';
import type { Fighter } from '../src/combat/fighter';
import { foeDamage, foeHealth, GEAR_NAMES } from '../src/content/gear';
import { Pack } from '../src/combat/pack';
import { Solids } from '../src/world/solids';

export const STEP = 1 / 60;
const flat = { height: () => 0 };

const MANNERS: Record<Exclude<KindName, 'toma' | 'swordsman' | 'spearman'>, Manner> = {
  veteran: { idle: 'twin', walk: 'keep', scale: 1.03, wide: 1.03, ready: 'twin', cover: 'sabreCover' },
  brute: { idle: 'brute', walk: 'keep', scale: 1.12, wide: 1.52, ready: 'brute', cover: 'bruteCover' },
  naidan: { idle: 'spear', walk: 'keep', scale: 1.1, wide: 1.17, ready: 'spearReady', cover: 'spearCover' },
  masanari: { idle: 'proud', walk: 'hilt', scale: 1.05, wide: 1.03 },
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
export function play(kinds: KindName[], rounds: Camp[], nerve: number, seed: number, most = 60 * 240, food = false, o: { danger?: number; gear?: number; hold?: boolean } = {}): { won: boolean; round: number; health: number; frames: number; log: Record<string, number> } {
  const solids = new Solids(flat);
  const fight = new Fight(seed);
  const hands = new Hands();
  fight.add(figure('toma', solids), 'toma', 0).input = hands;
  const danger = o.danger ?? 1;
  for (const k of kinds) fight.add(figure(k, solids), k, 1, foeHealth(danger), foeDamage(danger));
  const bout = new Bout(fight, rounds, solids, { x: 0, z: 0, heading: Math.PI }, { delay: 30, inTurn: true });
  const p = fight.player;
  p.mover.place(0, 0, Math.PI);
  if (food || o.gear) p.pack = new Pack({ items: food ? undefined : {} });
  if (o.gear) for (const g of GEAR_NAMES) p.pack!.gear[g] = o.gear;
  p.fit();
  p.health = p.kind.health;
  const log: Record<string, number> = {};
  const count = (k: string): void => void (log[k] = (log[k] ?? 0) + 1);
  fight.events.on('blow', (b) => count(`${b.to.team ? 'enemy' : 'toma'} ${b.outcome}`));
  fight.events.on('shattered', () => count('shield broken'));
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
        if (luck.next() < nerve) plan = threat.act!.move!.tell === 'white' ? { at: 7 + Math.round(luck.range(-3, 3)), how: 'parry' } : { at: 7, how: 'dodge' };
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
      // Behind the shield while something is coming that he does not mean to answer.
      if (o.hold && nerve > 0 && threat && !plan && !p.act && !p.shield.gone && threat.act!.move!.tell !== 'red') hands.block = true;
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
