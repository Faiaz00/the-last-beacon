import { ITEMS, type ItemName } from '../content/items';
import { WEAPONS, type Arms } from '../content/weapons';
import type { Pack } from '../combat/pack';
import { GLYPHS } from '../content/emblems';
import type { TextGrid } from './textgrid';

export type Choice = { arms: Arms } | { item: ItemName };
/** Clockwise from the top. Weapons above, things to eat below. */
const FIRST: readonly Choice[] = [{ arms: 'sword' }, { arms: 'daggers' }, { item: 'salve' }, { item: 'gourd' }, { item: 'riceBall' }, { arms: 'nunchucks' }];
/** A weapon he found gets its own place, and the others move together. */
const slots = (pack: Pack): { choice: Choice; angle: number }[] => {
  const all = [...FIRST, ...pack.arms.filter((a) => !FIRST.some((c) => 'arms' in c && c.arms === a)).map((arms) => ({ arms }))];
  return all.map((choice, i) => ({ choice, angle: (i * 360) / all.length }));
};

/** Held open while time crawls. Pushing the mouse or stick toward a slot chooses it. */
export class Wheel {
  open = false;
  private x = 0;
  private y = 0;
  private time = 0;
  pick: Choice | null = null;
  private slots: { choice: Choice; angle: number }[] = [];

  begin(pack: Pack): void {
    this.open = true;
    this.slots = slots(pack);
    this.x = this.y = this.time = 0;
    this.pick = null;
  }

  /** Look movement: right and down are positive. */
  push(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    const l = Math.hypot(this.x, this.y);
    if (l > 0.3) {
      this.x *= 0.3 / l;
      this.y *= 0.3 / l;
    }
    if (l < 0.07) return;
    const a = (Math.atan2(this.x, -this.y) * 180) / Math.PI;
    let low = 999;
    for (const s of this.slots) {
      const off = Math.abs(((a - s.angle + 540) % 360) - 180);
      if (off < low) [low, this.pick] = [off, s.choice];
    }
  }

  end(): Choice | null {
    this.open = false;
    return this.pick;
  }

  draw(text: TextGrid, dt: number, arms: Arms, pack: Pack): void {
    this.time += dt;
    const cx = text.cols / 2;
    const cy = 57;
    const grow = 1 - Math.exp(-this.time * 14);
    // Two slowly turning rings of letters.
    for (const [r, n, turn, ch] of [[19, 44, 0.25, '.'], [46, 96, -0.12, ':']] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.time * turn;
        text.write(Math.round(cx + Math.sin(a) * r * 1.5 * grow), Math.round(cy - Math.cos(a) * r * grow), ch, 'dim', 1, 0.5);
      }
    }
    for (const { choice, angle } of this.slots) {
      const a = (angle * Math.PI) / 180;
      const on = this.pick !== null && JSON.stringify(this.pick) === JSON.stringify(choice);
      const has = 'arms' in choice || pack.items[choice.item] > 0;
      const x = cx + Math.sin(a) * 33 * 1.62 * grow;
      const y = cy - Math.cos(a) * 33 * grow;
      const art = GLYPHS['arms' in choice ? choice.arms : choice.item];
      const color = on ? 'gold' : has ? ('arms' in choice ? WEAPONS[choice.arms].ink : 'paper') : 'dim';
      const w = Math.max(...art.map((l) => l.length));
      art.forEach((l, i) => text.write(Math.round(x - w), Math.round(y - art.length - 1 + i * 2), l.padEnd(w), color, 2, on ? 0.85 : 0.6));
      if ('item' in choice) {
        // One point for each he has, and an empty one for each he could carry.
        const most = ITEMS[choice.item].most;
        for (let i = 0; i < most; i++) text.write(Math.round(x - most * 1.5 + i * 3), Math.round(y + art.length + 1), i < pack.items[choice.item] ? 'o' : '.', i < pack.items[choice.item] ? 'green' : 'dim', 2, 0.6);
      } else if (choice.arms === 'bow' && choice.arms !== arms) text.write(Math.round(x - 3), Math.round(y + art.length + 1), String(pack.arrows), pack.arrows ? 'green' : 'red', 2, 0.6);
      else if (choice.arms === arms) text.write(Math.round(x - 3), Math.round(y + art.length + 1), '===', 'gold', 2, 0.6);
    }
    // The needle in the middle points where he is pushing.
    const l = Math.hypot(this.x, this.y);
    for (let i = 1; i < 9; i++) text.write(Math.round(cx - 1 + (this.x / Math.max(l, 0.01)) * i * 1.9 * Math.min(1, l / 0.2)), Math.round(cy - 1 + (this.y / Math.max(l, 0.01)) * i * 1.25 * Math.min(1, l / 0.2)), i > 6 ? '*' : '+', this.pick ? 'gold' : 'dim', 2, 0.6);
  }
}
