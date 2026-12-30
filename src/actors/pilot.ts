import type { Input } from '../core/input';
import type { Actor } from './actor';
import { wrap, type Command } from './mover';

/** How far away he can keep somebody in sight. */
const REACH = 13;
/** Nobody in view: then whoever is this close behind him, in metres. */
const BEHIND = 9;

/** Turns the player's hands into commands for Toma, relative to where the camera looks. */
export class Pilot implements Command {
  x = 0;
  z = 0;
  run = false;
  block = false;
  face: { x: number; z: number } | null = null;
  readonly stick = { x: 0, y: 0 };
  target: Actor | null = null;
  /** Whoever he should hold his block against right now. */
  threat: () => Actor | null = () => null;
  /** Nobody can be locked on to. */
  loose = false;
  /** The guard helps itself to the right direction. */
  assist = true;
  /** He stands still, whatever is pressed. */
  idle = false;
  /** The line through the middle of the view. */
  sight: Command['sight'] = null;
  /** Whether he could fight him from here, and not only on a map. */
  sees: (a: Actor) => boolean = () => true;
  /** Frames without a free line to the one he watches. */
  private hidden = 0;
  /** Frames his block still points somewhere after he let go of it. */
  private raised = 0;

  constructor(private readonly input: Input, private readonly me: Actor, private readonly others: () => Actor[]) {}

  take(a: Parameters<Command['take']>[0]): boolean {
    return !this.idle && this.input.presses.take(a);
  }

  held(a: Parameters<Command['take']>[0]): boolean {
    return !this.idle && this.input.held(a);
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
    // On a wall, up is up. Left and right stay what they are on the screen, even when he is seen from the front.
    this.stick.x = input.move.x * (Math.cos(yaw - this.me.heading) < -0.2 ? -1 : 1);
    this.stick.y = input.move.y;
    this.block = input.held('block');
    // Nobody runs behind a raised blade.
    this.run = input.held('run') && !this.block;
    this.raised = this.block || input.presses.waiting('block') ? 14 : Math.max(0, this.raised - 1);
    if (this.loose) this.target = null;
    if (this.take('lock') && !this.loose) this.target = this.target ? null : (this.nearest(yaw) ?? this.nearest(yaw, Math.min(BEHIND, REACH)));
    if (this.take('nextTarget') && this.target) this.target = this.next(yaw);
    if (this.target) {
      this.hidden = this.sees(this.target) ? 0 : this.hidden + 1;
      if (this.hidden > 40 || this.reach(this.target) > REACH + 3) this.target = null;
    }
    const at = (this.raised && this.assist ? this.threat() : null) ?? this.target;
    // The feet go wherever the keys say. The blade stays between him and them, or where he looks when nobody is there.
    this.face = at ? { x: at.mover.x, z: at.mover.z } : this.raised ? { x: this.me.mover.x + s * 6, z: this.me.mover.z + c * 6 } : null;
  }

  private reach(a: Actor): number {
    return Math.hypot(a.mover.x - this.me.mover.x, a.mover.z - this.me.mover.z);
  }

  private bearing(a: Actor, yaw: number): number {
    return wrap(Math.atan2(a.mover.x - this.me.mover.x, a.mover.z - this.me.mover.z) - yaw);
  }

  /** Whoever is closest to the middle of the view. */
  private nearest(yaw: number, within = 0): Actor | null {
    const far = within || REACH;
    let best: Actor | null = null;
    let low = Infinity;
    for (const a of this.others()) {
      const d = this.reach(a);
      const off = Math.abs(this.bearing(a, yaw));
      if (d > far || (off > 1.4 && !within) || !this.sees(a)) continue;
      const score = far > 13 ? d * 0.25 + off * 12 : d + off * 5;
      if (score < low) {
        low = score;
        best = a;
      }
    }
    return best;
  }

  private next(yaw: number): Actor | null {
    const near = this.others().filter((a) => this.reach(a) < REACH && this.sees(a)).sort((a, b) => this.bearing(b, yaw) - this.bearing(a, yaw));
    if (!near.length) return null;
    return near[(near.indexOf(this.target!) + 1) % near.length]!;
  }
}
