import { ITEMS, type ItemName } from '../content/items';
import { WEAPONS, type Arms } from '../content/weapons';
import type { Pack } from '../combat/pack';
import { GLYPHS } from '../content/emblems';
import type { TextGrid } from './textgrid';

export type Choice = { arms: Arms } | { item: ItemName };
/** Clockwise from the top. Weapons above, things to eat below. */
const SLOTS: readonly { choice: Choice; angle: number }[] = [
  { choice: { arms: 'sword' }, angle: 0 }, { choice: { arms: 'daggers' }, angle: 60 }, { choice: { item: 'salve' }, angle: 120 },
  { choice: { item: 'gourd' }, angle: 180 }, { choice: { item: 'riceBall' }, angle: 240 }, { choice: { arms: 'nunchucks' }, angle: 300 },
];

/** Held open while time crawls. Pushing the mouse or stick toward a slot chooses it. */
export class Wheel {
  open = false;
  private x = 0;
  private y = 0;
  private time = 0;
  pick: Choice | null = null;

  begin(): void {
    this.open = true;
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
    for (const s of SLOTS) {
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
    for (const { choice, angle } of SLOTS) {
      const a = (angle * Math.PI) / 180;
      const on = this.pick !== null && JSON.stringify(this.pick) === JSON.stringify(choice);
      const has = 'arms' in choice || pack.items[choice.item] > 0;
      const x = cx + Math.sin(a) * 33 * 1.62 * grow;
      const y = cy - Math.cos(a) * 33 * grow;
      const art = GLYPHS['arms' in choice ? choice.arms : choice.item];
      const color = on ? 'gold' : has ? 'paper' : 'dim';
      const w = Math.max(...art.map((l) => l.length));
      art.forEach((l, i) => text.write(Math.round(x - w), Math.round(y - art.length - 1 + i * 2), l.padEnd(w), color, 2, on ? 0.85 : 0.6));
      const name = 'arms' in choice ? WEAPONS[choice.arms].name + (choice.arms === arms ? ' *' : '') : `${ITEMS[choice.item].name} x${pack.items[choice.item]}`;
      text.write(Math.round(x - name.length - 2), Math.round(y + art.length), ` ${name} `, color);
    }
    const note = !this.pick ? 'push toward one, then let go' : 'arms' in this.pick ? WEAPONS[this.pick.arms].note : ITEMS[this.pick.item].note;
    text.write(Math.round(cx - note.length - 2), cy - 1, ` ${note} `, 'paper');
  }
}
