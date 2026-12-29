import { COMBAT, type Move, type Tell } from '../content/moves';
import type { Guard } from '../content/movement';

/** What the attacked person is doing at the moment a blade reaches them. */
export interface Stance {
  /** Frame of a dodge or roll, 0 when not dodging. */
  dodge: number;
  rolling: boolean;
  safe: boolean;
  /** Frames since the block key went down, or a large number. */
  parryAge: number;
  blocking: boolean;
  /** Angle between where they look and where the attacker stands, 0 is straight ahead. */
  off: number;
  /** Cannot defend: staggered, attacking, on the ground. */
  helpless: boolean;
  /** Nothing can touch them now, such as during a finisher. */
  untouchable: boolean;
  /** Somebody else has just hit him. A second man's blow does him no harm yet, but he can still turn it. */
  spared: boolean;
  /** Frames by which a parry may come earlier than usual. */
  grace: number;
}
export const OPEN: Stance = { dodge: 0, rolling: false, safe: false, parryAge: 999, blocking: false, off: 0, helpless: false, untouchable: false, spared: false, grace: 0 };

export type Outcome = 'hit' | 'block' | 'parry' | 'perfect' | 'dodge' | 'perfectDodge' | 'none';

/** Who wins when a blow arrives. */
export function judge(tell: Tell, s: Stance): Outcome {
  if (s.untouchable) return 'none';
  if (s.safe) return !s.rolling && s.dodge >= COMBAT.dodge.perfectFrom && s.dodge <= COMBAT.dodge.perfectTo ? 'perfectDodge' : 'dodge';
  const hit = s.spared ? 'none' : 'hit';
  if (s.helpless || tell === 'red') return hit;
  // A parry is a matter of time and nothing else.
  if (s.parryAge < COMBAT.parry.perfect) return 'perfect';
  if (s.parryAge < (tell === 'gold' ? COMBAT.parry.marked : COMBAT.parry.window) + s.grace) return 'parry';
  return s.blocking && Math.abs(s.off) <= COMBAT.block.angle ? 'block' : hit;
}

export interface Toll {
  /** Taken from the one who was attacked. */
  health: number;
  posture: number;
  /** Taken from the attacker. */
  back: number;
  /** Resolve earned by the one who was attacked. */
  resolve: number;
}

/** What an outcome costs both sides. `suited` means the attacker holds the guard that beats this enemy. */
export function toll(o: Outcome, m: Pick<Move, 'health' | 'posture' | 'breaks'>, suited: boolean): Toll {
  const posture = m.posture * (suited ? COMBAT.rightGuard : 1);
  switch (o) {
    case 'hit': return { health: m.health, posture, back: 0, resolve: 0 };
    case 'block': return { health: 0, posture: m.breaks ? Infinity : posture * COMBAT.block.cost, back: 0, resolve: 0 };
    case 'parry': return { health: 0, posture: 0, back: COMBAT.parry.posture, resolve: 0 };
    case 'perfect': return { health: 0, posture: 0, back: COMBAT.parry.perfectPosture, resolve: COMBAT.parry.resolve };
    case 'perfectDodge': return { health: 0, posture: 0, back: 0, resolve: COMBAT.dodge.resolve };
    default: return { health: 0, posture: 0, back: 0, resolve: 0 };
  }
}

/** Posture returns after a pause, slower behind a raised guard. */
export function recover(posture: number, most: number, sinceLoss: number, guarding: boolean, dt: number): number {
  if (sinceLoss < COMBAT.regen.after) return posture;
  return Math.min(most, posture + (guarding ? COMBAT.regen.guarding : COMBAT.regen.perSecond) * dt * (most / COMBAT.posture));
}

/** Frames both fighters stop for. */
export function pauseFor(o: Outcome, heavy: boolean): number {
  const p = COMBAT.pause;
  if (o === 'hit') return heavy ? p.heavy : p.light;
  if (o === 'block') return heavy ? p.parry : p.block;
  if (o === 'parry') return p.parry;
  return o === 'perfect' ? p.perfect : 0;
}

export const suits = (guard: Guard, weak: Guard | null): boolean => guard === weak;

type P3 = { x: number; y: number; z: number };

/** Shortest distance between two segments, with the closest point on the first. */
export function segmentGap(a: P3, b: P3, c: P3, d: P3, out?: P3): number {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
  const vx = d.x - c.x, vy = d.y - c.y, vz = d.z - c.z;
  const wx = a.x - c.x, wy = a.y - c.y, wz = a.z - c.z;
  const A = ux * ux + uy * uy + uz * uz;
  const B = ux * vx + uy * vy + uz * vz;
  const C = vx * vx + vy * vy + vz * vz;
  const D = ux * wx + uy * wy + uz * wz;
  const E = vx * wx + vy * wy + vz * wz;
  const den = A * C - B * B;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (B * E - C * D) / den)) : 0;
  let t = C > 1e-9 ? (B * s + E) / C : 0;
  if (t < 0 || t > 1) {
    t = Math.min(1, Math.max(0, t));
    s = A > 1e-9 ? Math.min(1, Math.max(0, (B * t - D) / A)) : 0;
  }
  const px = a.x + ux * s, py = a.y + uy * s, pz = a.z + uz * s;
  if (out) {
    out.x = px;
    out.y = py;
    out.z = pz;
  }
  return Math.hypot(px - c.x - vx * t, py - c.y - vy * t, pz - c.z - vz * t);
}
