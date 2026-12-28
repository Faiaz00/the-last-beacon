import * as THREE from 'three';
import type { Bout } from '../combat/bout';
import type { Fight } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import { ITEMS } from '../content/items';
import { STAMINA } from '../content/movement';
import { COMBAT, type Tell } from '../content/moves';
import { WEAPONS } from '../content/weapons';
import { clamp } from '../core/math';
import type { Input } from '../core/input';
import type { World } from '../world/scene';
import type { TextGrid, TEXT_COLORS } from './textgrid';

type Color = keyof typeof TEXT_COLORS;

/** Bars, marks over heads, prompts and spoken lines, all as letters in the same grid as the world. */
export class Hud {
  /** Health as it was a moment ago, so a loss can be seen running out. */
  private readonly ghost = new Map<Fighter, number>();
  private readonly tells = new Map<Fighter, { tell: Tell; left: number }>();
  private readonly woke = new Map<Fighter, number>();
  private toasts: { text: string; color: Color; left: number }[] = [];
  private lines: { who: string; text: string; left: number }[] = [];
  private card: { title: string; note: string; left: number } | null = null;
  /** Seconds the skills stay in view after they mattered. */
  private busy = 0;
  private time = 0;
  /** Coins that came in just now. */
  private gain = { n: 0, left: 0 };
  /** What somebody is saying to him right now. Stays until he goes on. */
  speech: { who: string; text: string } | null = null;
  /** Names written over paths and people. */
  signs: () => Iterable<{ at: THREE.Vector3; text: string; d: number; goal?: boolean }> = () => [];
  /** While something else fills the middle, lines and prompts wait. */
  quiet = false;
  prompt: { key: string; text: string } | null = null;
  private readonly p = new THREE.Vector3();

  constructor(private readonly text: TextGrid, private readonly world: World, private readonly fight: Fight, private readonly bout: Bout, private readonly input: Input) {
    const { events } = fight;
    events.on('tell', ({ who, tell }) => void this.tells.set(who, { tell, left: 0.55 }));
    events.on('wake', ({ who }) => void this.woke.set(who, 1.1));
    events.on('swap', ({ who, arms }) => {
      this.busy = 4;
      if (!who.team) this.toast(WEAPONS[arms].name, 'gold');
    });
    events.on('skill', ({ who, name }) => !who.team && this.toast(name, 'gold'));
    events.on('shattered', () => this.toast('his shield is broken', 'red'));
    events.on('riposte', ({ perfect }) => this.toast(perfect ? 'perfect parry' : 'parry', 'gold'));
    events.on('phase', ({ who, line }) => this.say(who.kind.name, line, 4.5));
    events.on('blow', (b) => {
      this.busy = 4;
      if (b.from.team === 0 && b.unseen && b.outcome === 'hit') this.toast('from the shadow', 'red');
    });
    bout.events.on('camp', ({ camp }) => {
      this.busy = 6;
      if (camp.line) this.say(this.speaker(camp.who[0]?.enemy), camp.line, 4);
    });
    bout.events.on('cleared', ({ camp }) => {
      this.toast(`${camp.title}: quiet now`, 'gold');
      if (camp.farewell) this.say('Toma', camp.farewell, 4.5);
    });
  }

  private speaker(enemy = 0): string {
    return this.fight.fighters[enemy + 1]?.kind.name ?? '';
  }

  toast(text: string, color: Color = 'paper'): void {
    this.toasts = [...this.toasts.filter((t) => t.text !== text), { text, color, left: 2.4 }].slice(-4);
  }
  earned(n: number): void {
    this.gain = { n: (this.gain.left > 0 ? this.gain.n : 0) + n, left: 3 };
  }
  say(who: string, text: string, seconds = 4): void {
    this.lines.push({ who, text, left: seconds });
  }
  title(title: string, note: string): void {
    this.card = { title, note, left: 4.2 };
  }

  private centre(row: number, text: string, color: Color, size: 1 | 2 | 3 = 2, shade?: number): void {
    this.text.write(Math.round(this.text.cols / 2 - (text.length * size) / 2), row, text, color, size, shade);
  }

  private bar(col: number, row: number, width: number, now: number, was: number, color: Color, size: 1 | 2 = 2, full = '#'): void {
    const a = now <= 0 ? 0 : Math.max(1, Math.round(clamp(now, 0, 1) * width));
    const b = Math.max(0, Math.round(clamp(was, 0, 1) * width) - a);
    const { text } = this;
    text.write(col, row, full.repeat(a), color, size);
    text.write(col + a * size, row, '/'.repeat(b), 'red', size);
    text.write(col + (a + b) * size, row, '.'.repeat(Math.max(0, width - a - b)), 'dim', size);
  }

  private was(f: Fighter, dt: number): number {
    const now = f.health / f.kind.health;
    const old = Math.max(now, this.ghost.get(f) ?? now);
    // Holds for a moment, then runs down to where the health is.
    const next = f.sinceHurt < 26 ? old : Math.max(now, old - dt * 0.7);
    this.ghost.set(f, next);
    return next;
  }

  draw(dt: number, camera: THREE.PerspectiveCamera, target: Fighter | null): void {
    this.time += dt;
    this.busy = Math.max(0, this.busy - dt);
    if (this.fight.hunters().length) this.busy = Math.max(this.busy, 1.5);
    this.names(camera);
    this.heads(dt, camera, target);
    this.own(dt);
    this.boss(dt);
    const { text, input } = this;
    const pad = input.device === 'pad';
    if (this.quiet) return;
    if (this.prompt) {
      const { key, text: what } = this.prompt;
      const w = (key.length + what.length + 4) * 2;
      const col = Math.round(text.cols / 2 - w / 2);
      text.write(col, 93, ` ${key} `, 'gold');
      text.write(col + (key.length + 2) * 2, 93, `${what} `, 'paper');
    }
    this.toasts = this.toasts.filter((t) => (t.left -= dt) > 0);
    this.toasts.forEach((t, i) => this.centre(22 + i * 3, ` ${t.text} `, t.color));
    if (this.speech) {
      this.centre(97, ` ${this.speech.who} `, 'gold');
      this.wrapped(99, this.speech.text);
    }
    const line = this.speech ? undefined : this.lines[0];
    if (line) {
      line.left -= dt;
      this.centre(97, ` ${line.who} `, 'gold');
      this.wrapped(99, line.text);
      if (line.left <= 0) this.lines.shift();
    }
    if (this.card) {
      this.card.left -= dt * (this.fight.hunters().length ? 4 : 1);
      this.centre(30, ` ${this.card.title} `, 'paper', 3);
      this.centre(34, ` ${this.card.note} `, 'dim');
      if (this.card.left <= 0) this.card = null;
    }
    const cut = this.bout.phase === 'firstCut' ? this.bout.cut : null;
    if (cut && !cut.done) this.centre(84, cut.holding ? ' wait until he moves, then let go ' : pad ? ' hold X ' : ' hold the left mouse button ', cut.holding ? 'paper' : 'gold');
    if (this.bout.phase === 'lost' && this.bout.frame > 70) {
      this.centre(48, ' The beacon stays dark ', 'red', 3);
      if (this.bout.frame > 120) this.centre(54, pad ? ' B   rise again ' : ' E   rise again ', 'paper');
    }
  }

  /** Long lines go over two rows, between the bars and the skills. */
  private wrapped(row: number, words: string): void {
    const most = 52;
    const out: string[] = [''];
    for (const w of words.split(' ')) {
      if (out[out.length - 1]!.length + w.length + 1 > most) out.push('');
      out[out.length - 1] += `${out[out.length - 1] ? ' ' : ''}${w}`;
    }
    out.forEach((l, i) => this.centre(row + i * 2, ` ${l} `, 'paper'));
  }

  private names(camera: THREE.PerspectiveCamera): void {
    const { text, p } = this;
    if (this.fight.hunters().length) return;
    for (const { at, text: name, d, goal } of this.signs()) {
      if (goal) this.way(camera, at, name, d);
      if (goal || d > 34) continue;
      p.copy(at).project(camera);
      if (p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.9) continue;
      const size = d < 18 ? 2 : 1;
      text.write(Math.round((p.x * 0.5 + 0.5) * text.cols - ((name.length + 2) * size) / 2), clamp(Math.round((0.5 - p.y * 0.5) * text.rows), 4, 88), ` ${name} `, d < 14 ? 'gold' : 'paper', size, 0.5);
    }
  }

  /** The path to the mark on his map. It is shown at the edge of the view while he looks elsewhere. */
  private way(camera: THREE.PerspectiveCamera, at: THREE.Vector3, name: string, d: number): void {
    const { text, p } = this;
    p.copy(at).applyMatrix4(camera.matrixWorldInverse);
    const behind = p.z > 0;
    const side = p.x;
    p.copy(at).project(camera);
    const off = behind || Math.abs(p.x) > 0.72;
    const words = off ? (side > 0 ? ` ${name}  ${Math.round(d)} m >> ` : ` << ${name}  ${Math.round(d)} m `) : ` v ${name}  ${Math.round(d)} m v `;
    const w = words.length * 2;
    const nudge = Math.round(Math.sin(this.time * 4) * 1.4);
    const col = off ? (side > 0 ? text.cols - w - 5 + nudge : 5 - nudge) : clamp(Math.round((p.x * 0.5 + 0.5) * text.cols - w / 2), 4, text.cols - w - 4);
    text.write(col, off ? 58 : clamp(Math.round((0.5 - p.y * 0.5) * text.rows) + nudge, 12, 80), words, 'blue', 2, 0.75);
  }

  /** Health, breath, resolve and what he holds. */
  private own(dt: number): void {
    const { text, time, fight, input } = this;
    const p = fight.player;
    const k = p.health / p.kind.health;
    const pad = input.device === 'pad';
    const m = p.mover;
    const w = WEAPONS[p.arms];
    text.write(5, 103, ` ${w.name}${m.drawn && !w.ready ? `, ${m.guard} guard` : ''} `, 'paper');
    text.write(5, 106, ' health ', 'paper');
    this.bar(23, 106, 32, k, this.was(p, dt), k < 0.3 && time % 1 < 0.55 ? 'gold' : k < 0.3 ? 'red' : 'paper');
    text.write(89, 106, ` ${Math.ceil(p.health)} `, k < 0.3 ? 'red' : 'paper');
    text.write(5, 109, ' breath ', 'paper');
    this.bar(23, 109, 32, (m.stamina ?? 0) / STAMINA.most, 0, m.winded ? 'red' : 'blue', 2, '=');
    if (m.winded) text.write(89, 109, ' winded ', 'red');
    text.write(5, 112, ' resolve ', 'paper');
    for (let i = 0; i < COMBAT.resolve; i++) {
      // Small flames that lean from side to side.
      const on = p.resolve >= i + 1;
      const lean = Math.sin(time * 4.2 + i * 1.9);
      text.write(25 + i * 7, 112, on ? (lean > 0.35 ? ' ) ' : lean < -0.35 ? ' ( ' : ' | ') : ' . ', on ? 'gold' : 'dim');
    }
    const s = p.shield;
    const wait = Math.ceil(s.gone / 60);
    text.write(5, 115, ' shield ', 'paper');
    // Broken: the bar fills with the time until he has another.
    if (s.gone > 0) this.bar(23, 115, 32, 1 - s.gone / s.wait, 0, 'red', 2, '/');
    else this.bar(23, 115, 32, s.now / s.most, 0, s.since < 12 ? 'paper' : s.now / s.most < 0.35 ? 'red' : 'gold', 2, p.shielded ? 'H' : '=');
    if (s.gone > 0) text.write(89, 115, ` broken ${wait} s `, 'red');
    else if (p.pack) text.write(89, 115, ` ${'|'.repeat(p.pack.gear.shield + 1)} `, 'dim');
    this.gain.left = Math.max(0, this.gain.left - dt);
    const item = p.pack?.ready;
    const right = text.cols - 58;
    const name = item ? `${ITEMS[item].name} x${p.pack!.items[item]}` : p.resolve ? 'mend, 1 resolve' : 'nothing to eat';
    text.write(right, 112, ` ${pad ? 'RB+A' : 'R'} `, 'gold');
    text.write(right + 12, 112, `${name} `, item ? 'paper' : 'dim');
    if (p.pack) {
      text.write(right, 115, ` ${pad ? 'Start' : 'I'} `, 'gold');
      text.write(right + 12, 115, `bag, ${p.pack.coins} coins `, this.gain.left > 0 ? 'gold' : 'paper');
      if (this.gain.left > 0) text.write(right + 12, 100 + Math.round((this.gain.left / 3) * 2), ` +${this.gain.n} coins `, 'gold', 2, 0.6);
    }
    if (this.busy > 0) {
      w.skills.forEach((s, i) => {
        const can = p.resolve >= s.resolve;
        text.write(right, 103 + i * 3, ` ${pad ? ['RB+X', 'RB+Y', 'RB+B'][i] : 'ZXV'[i]} `, can ? 'gold' : 'dim');
        text.write(right + 12, 103 + i * 3, `${s.name} ${'|'.repeat(s.resolve)} `, can ? 'paper' : 'dim');
      });
    }
  }

  /** What stands over the heads of enemies: how much is left in them, and what they know. */
  private heads(dt: number, camera: THREE.PerspectiveCamera, target: Fighter | null): void {
    const { text, world, fight, p } = this;
    for (const [f, t] of this.tells) if ((t.left -= dt) <= 0 || f.dead) this.tells.delete(f);
    for (const [f, t] of this.woke) t - dt <= 0 ? this.woke.delete(f) : this.woke.set(f, t - dt);
    const me = fight.player;
    for (const f of fight.fighters) {
      if (f.team === 0 || f.away || (f.dead && f.sinceHurt > 40)) continue;
      const was = this.was(f, dt);
      const d = me.reach(f);
      if (d > 24) continue;
      p.set(f.x, f.mover.y + (f.mover.crouched ? 1.5 : 2.02) * f.figure.manner.scale, f.z);
      const { x, y, z } = camera.position;
      if (world.solids.clear(x, y, z, p.x, p.y, p.z, 0.02) < 0.97) continue;
      p.project(camera);
      if (p.z > 1 || Math.abs(p.x) > 1.05) continue;
      const col = Math.round((p.x * 0.5 + 0.5) * text.cols);
      const row = clamp(Math.round((0.5 - p.y * 0.5) * text.rows), 12, text.rows - 24);
      const w = d < 6 ? 24 : d < 12 ? 18 : 12;
      const left = col - Math.round(w / 2);
      if (f.kind.phases && f.aware) {
        // His strength stands at the top of the view.
      } else if (!f.dead || f.sinceHurt < 40) {
        const color: Color = f === target ? 'gold' : 'paper';
        this.bar(left, row - 3, w, f.health / f.kind.health, was, color, 1);
        if (d < 12) this.bar(left, row - 2, w, f.health / f.kind.health, was, color, 1);
        if (d < 12 && f.aware) this.bar(left, row - 1, w, f.posture / f.kind.posture, 0, f.broken ? 'red' : 'blue', 1, '=');
        if (f === target && d < 9) text.write(col - f.kind.name.length, row - 6, f.kind.name, 'paper', 2, 0.5);
      }
      const tell = this.tells.get(f)?.tell;
      const high = row - 10;
      if (tell) text.write(col - 1, high, tell === 'white' ? '*' : tell === 'gold' ? '!' : 'X', tell === 'white' ? 'paper' : tell === 'gold' ? 'gold' : 'red', 3, 0.4);
      else if (f.broken) text.write(col - 3, high, 'x_x', 'gold', 2, 0.5);
      else if (this.woke.has(f)) text.write(col - 1, high, '!', 'red', 3, 0.4);
      else if (!f.aware && f.notice > 0.04) text.write(col - 1, high, '?', f.notice > 0.6 ? 'gold' : 'paper', f.notice > 0.4 ? 3 : 2, 0.4);
    }
  }

  private boss(dt: number): void {
    const b = this.bout.boss;
    if (!b) return;
    const was = this.ghost.get(b) ?? 1;
    const { text } = this;
    const w = 72;
    const left = Math.round(text.cols / 2 - w);
    this.centre(4, ` ${b.kind.name}, ${b.kind.title} `, 'gold');
    this.bar(left, 7, w, b.health / b.kind.health, was, 'red', 2);
    // Where his next phase begins.
    for (const ph of b.kind.phases ?? []) if (b.health / b.kind.health > ph.at) text.write(left + Math.round(ph.at * w) * 2, 7, '|', 'gold');
    this.bar(left, 9, w * 2, b.posture / b.kind.posture, 0, 'blue', 1, '=');
    void dt;
  }
}
