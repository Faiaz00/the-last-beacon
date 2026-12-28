import type { Input } from '../core/input';
import type { Actor } from './actor';
import { wrap, type Command } from './mover';

/** Turns the player's hands into commands for Toma, relative to where the camera looks. */
export class Pilot implements Command {
  x = 0;
  z = 0;
  run = false;
  block = false;
  face: { x: number; z: number } | null = null;
  target: Actor | null = null;

  constructor(private readonly input: Input, private readonly me: Actor, private readonly others: () => Actor[]) {}

  take(a: Parameters<Command['take']>[0]): boolean {
    return this.input.presses.take(a);
  }

  held(a: Parameters<Command['take']>[0]): boolean {
    return this.input.held(a);
  }

  /** After a kill the eyes go to the next one by themselves. */
  carryOn(yaw: number): void {
    if (this.target && !this.others().includes(this.target)) this.target = this.nearest(yaw, 10);
  }

  /** `yaw` is the direction the camera looks in. */
  step(yaw: number): void {
    const { input } = this;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    this.x = s * input.move.y - c * input.move.x;
    this.z = c * input.move.y + s * input.move.x;
    this.run = input.held('run');
    this.block = input.held('block');
    if (this.take('lock')) this.target = this.target ? null : this.nearest(yaw);
    if (this.take('nextTarget') && this.target) this.target = this.next(yaw);
    if (this.target && this.reach(this.target) > 16) this.target = null;
    this.face = this.target ? { x: this.target.mover.x, z: this.target.mover.z } : null;
  }

  private reach(a: Actor): number {
    return Math.hypot(a.mover.x - this.me.mover.x, a.mover.z - this.me.mover.z);
  }

  private bearing(a: Actor, yaw: number): number {
    return wrap(Math.atan2(a.mover.x - this.me.mover.x, a.mover.z - this.me.mover.z) - yaw);
  }

  /** Whoever is closest to the middle of the view. */
  private nearest(yaw: number, within = 13): Actor | null {
    let best: Actor | null = null;
    let low = Infinity;
    for (const a of this.others()) {
      const d = this.reach(a);
      const off = Math.abs(this.bearing(a, yaw));
      if (d > within || (off > 1.4 && within === 13)) continue;
      const score = d + off * 5;
      if (score < low) {
        low = score;
        best = a;
      }
    }
    return best;
  }

  private next(yaw: number): Actor | null {
    const near = this.others().filter((a) => this.reach(a) < 13).sort((a, b) => this.bearing(b, yaw) - this.bearing(a, yaw));
    if (!near.length) return null;
    return near[(near.indexOf(this.target!) + 1) % near.length]!;
  }
}
