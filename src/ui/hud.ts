import * as THREE from 'three';
import type { Bout } from '../combat/bout';
import type { Fight } from '../combat/fight';
import type { Missile } from '../combat/arrows';
import type { Fighter } from '../combat/fighter';
import { QUIVER, SHOTS } from '../content/bow';
import { Bone } from '../actors/skeleton';
import type { Emblem } from '../content/emblems';
import { ITEMS } from '../content/items';
import { GUARDS, STAMINA } from '../content/movement';
import { COMBAT, type Tell } from '../content/moves';
import { WEAPONS } from '../content/weapons';
import { clamp, smooth } from '../core/math';
import type { Input } from '../core/input';
import type { World } from '../world/scene';
import { Symbols, WIDE, type Ink } from './symbols';
import type { TextGrid } from './textgrid';

/** The sword guard at the bottom left. The blade that grows out of it is his health. */
const HILT = { x: 46, y: 109, r: 8 } as const;
const SKILLS = [[25, 102], [11, 108], [25, 113]] as const;
const SKILL = 6;
/** Cells for each point of health and of block. */
const BLADE = { health: 0.46, ward: 0.46 } as const;
const FOOD = { r: 7, y: 109, right: 16 } as const;
const PURSE = { y: 109, right: 38, half: 6 } as const;
const POUCH = { y: 111, right: 59, r: 4.2 } as const;
/** The next steps of the journey, at the top left. */
const GOALS = { x: 6, y: 5, row: 3 } as const;
/** So many good parries and dodges until he is trusted to know the buttons. */
const LEARNT = 3;

export interface Aims { title: string; lines: readonly { text: string; done: boolean; now: boolean; extra: boolean }[]; lead: { x: number; z: number; d: number } | null }
type Mark = { flies?: Missile; cut?: boolean; side?: -1 | 1; tell: Tell; left: number; act: Fighter['act']; since: number };

/** What is to be known at a glance while fighting: shapes in the corners, light on them, and nothing in the middle. */
export class Hud {
  /** Health as it was a moment ago, so a loss can be seen running out. */
  private readonly ghost = new Map<Fighter, number>();
  private readonly tells = new Map<Fighter, Mark>();
  /** Signs at the left and right edge so far in this picture. */
  private asides = [0, 0];
  private readonly woke = new Map<Fighter, number>();
  private readonly sym: Symbols;
  /** Signs that appear in the middle for a moment. Some then fly to the corner they belong to. */
  private pops: { what: Emblem; ink: Ink; age: number; to: 'food' | 'purse' | null; no: boolean }[] = [];
  private lines: { who: string; text: string; left: number }[] = [];
  /** When somebody was last told to wait for his turn. */
  private hushed = -9;
  private card: { title: string; under: string; left: number } | null = null;
  /** Seconds the skills stay in view after they mattered, and how far they are out. */
  private busy = 0;
  private out = 0;
  private time = 0;
  /** Coins that came in just now. */
  private gain = { n: 0, left: 0 };
  /** Seconds since things in the corners changed. */
  private readonly fresh = { arms: 9, food: 9, block: 9, quiver: 9, struck: 9 };
  private readonly learnt = { parry: 0, dodge: 0 };
  /** What somebody is saying to him right now. Stays until he goes on. */
  speech: { who: string; text: string } | null = null;
  /** Names of paths, and the way to the mark on his map. */
  signs: () => Iterable<{ at: THREE.Vector3; text: string; d: number; goal?: boolean; shut?: boolean }> = () => [];
  /** What to do next. */
  /** What there is to do. Undefined while the list is put away, null when all of it is done. */
  goal: () => Aims | null | undefined = () => null;
  /** The chapter on screen, how long it has been there, and when each line was ticked. */
  private aims: { title: string; age: number; ticked: Map<string, number>; last: Aims } | null = null;
  /** Shows which key does what, as a small picture of the key. */
  hints = true;
  /** Also writes what a symbol means. */
  words = false;
  /** While something else fills the middle, lines and prompts wait. */
  quiet = false;
  prompt: { key: string; text: string; sign: Emblem } | null = null;
  private readonly crowns = new WeakMap<Fighter, THREE.Vector3>();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  /** Puts one great letter into the world. */
  flare: (at: THREE.Vector3, tell: Tell, size: number) => void = () => undefined;

  constructor(private readonly text: TextGrid, private readonly world: World, private readonly fight: Fight, private readonly bout: Bout, private readonly input: Input) {
    this.sym = new Symbols(text);
    const { events } = fight;
    events.on('tell', ({ who, tell }) => void (tell !== 'white' && this.tells.set(who, { tell, left: 0.6, act: who.act, since: this.world.time })));
    events.on('loose', ({ who, missile }) => {
      const t = this.tells.get(who);
      if (t && t.act === who.act) t.flies = missile;
      if (!who.team) this.fresh.quiver = 0;
    });
    events.on('gather', () => void (this.fresh.quiver = 0));
    events.on('blow', (b) => {
      if (b.from !== this.fight.player || b.head === undefined || b.outcome !== 'hit') return;
      this.fresh.struck = 0;
      this.gold = b.head;
    });
    events.on('empty', () => this.pop('arrow', { no: true }));
    events.on('wake', ({ who }) => void this.woke.set(who, 1.1));
    events.on('swap', ({ who }) => {
      this.busy = 4;
      if (!who.team) this.fresh.arms = 0;
    });
    events.on('phase', ({ who, line }) => this.say(who.kind.name, line, 4.5));
    events.on('riposte', ({ who }) => void (who.team && this.learnt.parry++));
    events.on('blow', (b) => {
      this.busy = 4;
      if (b.to.team) return;
      // He tried to stop what cannot be stopped.
      if (b.outcome === 'hit' && b.tell === 'red') this.learnt.dodge = Math.min(this.learnt.dodge, LEARNT - 1);
      if (b.outcome === 'hit' || b.outcome === 'block') this.fresh.block = 0;
    });
    bout.events.on('aside', ({ who, text }) => {
      if (this.time - this.hushed < 9) return;
      this.hushed = this.time;
      this.say(who.kind.name, text, 3.4);
    });
    bout.events.on('camp', ({ camp }) => {
      this.busy = 6;
      if (camp.line && camp.boss) this.say(this.fight.fighters[(camp.who[0]?.enemy ?? 0) + 1]?.kind.name ?? '', camp.line, 4);
    });
    bout.events.on('cleared', ({ camp }) => void (camp.farewell && this.say('Toma', camp.farewell, 3.5)));
    // The last words of a captain, before Toma answers them.
    events.on('dead', ({ who }) => {
      const last = who.team ? bout.camps.find((c) => c.last && fight.fighters[c.who[0]!.enemy + 1] === who)?.last : undefined;
      if (last) this.say(who.kind.name, last, 5);
    });
  }

  /** Shows a sign for a moment. `no` shakes it: that does not work. */
  pop(what: Emblem, o: { ink?: Ink; to?: 'food' | 'purse'; no?: boolean } = {}): void {
    this.pops = [...this.pops.filter((p) => p.what !== what), { what, ink: o.ink ?? (o.no ? 'red' : 'gold'), age: 0, to: o.to ?? null, no: o.no ?? false }].slice(-3);
  }
  /** How well a fight went: a seal with one to four cuts through it. */
  stamp(strokes: number): void {
    this.seal = { strokes, age: 0 };
  }
  private seal: { strokes: number; age: number } | null = null;
  private stamped(dt: number): void {
    const { seal, sym, text, time } = this;
    if (!seal || (seal.age += dt) > 2.9) return void (this.seal = null);
    const { strokes, age } = seal;
    // It comes down with weight, and leaves in pieces.
    const r = 9 + 9 * (1 - smooth(0, 0.13, age));
    const [x, y] = [Math.round(text.cols / 2), 24];
    const gone = smooth(2.3, 2.9, age);
    const all = strokes === 4;
    sym.disc(x, y, r, 0.78 * (1 - gone));
    for (const d of [0, 0.9]) sym.arc(x, y, r - d, gone, 1, (s) => (Math.sin(s * 40 + time * 3) > 0.6 ? '%' : '#'), all ? 'gold' : 'red', 0.78 * (1 - gone));
    for (let i = 0; i < 4; i++) {
      const cut = smooth(0.22 + i * 0.16, 0.34 + i * 0.16, age) * (1 - gone);
      for (let k = -5; k <= -5 + 10 * (i < strokes ? cut : 1 - gone); k++) {
        const at = Math.round(x - 8.5 + i * 5 - k * 0.5);
        text.write(at, y + k, i < strokes ? '###' : ' .', i < strokes ? (all ? 'gold' : 'paper') : 'dim', 1, 0.78);
      }
    }
  }

  earned(n: number): void {
    this.gain = { n: (this.gain.left > 0 ? this.gain.n : 0) + n, left: 2.6 };
  }
  say(who: string, text: string, seconds = 4): void {
    this.lines.push({ who, text, left: seconds });
  }
  title(title: string, under = ''): void {
    this.card = { title, under, left: 3.4 };
  }

  private centre(row: number, text: string, color: Ink, size: 1 | 2 | 3 = 2, shade?: number): void {
    this.text.write(Math.round(this.text.cols / 2 - (text.length * size) / 2), row, text, color, size, shade);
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
    this.out = clamp(this.out + (this.busy > 0 ? dt : -dt) * 5, 0, 1);
    for (const k of ['arms', 'food', 'block', 'quiver', 'struck'] as const) this.fresh[k] += dt;
    this.names(camera);
    this.heads(dt, camera, target);
    this.own(dt, target);
    this.carried(dt);
    this.pouch();
    this.boss();
    if (!this.quiet) this.middle(dt);
    if (!this.quiet) this.stamped(dt);
    this.grip(dt);
    if (!this.quiet) this.sight();
    this.steps(dt, camera);
  }

  /** The mouse is not held by the game: a small mouse asks for a click. */
  private grip(dt: number): void {
    this.slack = this.input.loose ? this.slack + dt : 0;
    if (this.slack < 1.5) return;
    const { text, time } = this;
    this.sym.mouse(text.cols * 0.76, 108, 'left', 'gold', time % 1.1 < 0.25);
  }
  private slack = 0;

  /** Where the arrow will go: a point in the middle of the view, and four small marks that close in as he pulls. */
  private sight(): void {
    const { text, fresh } = this;
    const me = this.fight.player;
    const a = me.archer;
    if (!a?.busy || me.dead) return;
    const [x, y] = [Math.round(text.cols / 2), Math.round(text.rows / 2)];
    const full = a.pull >= 1;
    const head = a.mark && a.point.y > this.q.setFromMatrixPosition(a.mark.figure.skeleton.frames[Bone.neck]!).y + 0.02;
    const ink: Ink = !me.pack!.arrows ? 'red' : full ? 'gold' : 'paper';
    const r = Math.round(3 + 4 * (1 - a.pull));
    const side = Math.round(r * WIDE);
    // Darkness round every stroke, so that it can be seen on snow, straw and leaves.
    for (const from of [x - side - 5, x + side - 1]) for (const row of [y - 2, y, y - 1]) text.write(from, row, '      ', ink, 1, 0.8);
    for (const from of [y - r - 4, y + r - 2]) for (let i = 0; i < 5; i++) text.write(x - 2, from + i, '    ', ink, 1, 0.8);
    for (const from of [x - side - 4, x + side]) text.write(from, y - 1, '====', ink, 1, 0.9);
    for (const from of [y - r - 3, y + r - 1]) for (let i = 0; i < 3; i++) text.write(x - 1, from + i, 'HH', ink, 1, 0.9);
    text.write(x - 1, y - 1, head ? '*' : a.mark ? 'o' : '+', a.covered ? 'dim' : head ? 'yellow' : a.mark ? 'gold' : ink, 2, 0.95);
    // Four strokes say that it struck, gold ones that it struck a head.
    const t = fresh.struck;
    if (t < 0.4) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) for (let i = 0; i < (this.gold ? 4 : 2); i++) text.write(x + Math.round(sx * (3 + i + t * 6) * WIDE), y + Math.round(sy * (3 + i + t * 6)), sx * sy > 0 ? '\\' : '/', this.gold ? 'yellow' : 'paper', 1, 0.3);
  }
  private gold = false;

  /** The list at the top left. A finished line is ticked before it goes, and a new chapter is written in letter by letter. */
  private steps(dt: number, camera: THREE.PerspectiveCamera): void {
    const now = this.goal();
    if (now === undefined) return;
    if (!this.aims) {
      if (!now) return;
      this.aims = { title: now.title, age: 0, ticked: new Map(now.lines.filter((l) => l.done).map((l) => [l.text.split('  ')[0]!, 9])), last: now };
    }
    const a = this.aims;
    a.age += dt;
    const over = now?.title !== a.title;
    // The old chapter stays a moment with everything ticked.
    const show: Aims = over ? { ...a.last, lead: null, lines: a.last.lines.map((l) => ({ ...l, done: l.done || !l.extra, now: false, text: l.extra && !l.done ? l.text : l.text.replace(/\d+\/(\d+)$/, '$1/$1') })) } : now!;
    a.last = show;
    for (const l of show.lines) if (l.done) a.ticked.set(l.text.split('  ')[0]!, (a.ticked.get(l.text.split('  ')[0]!) ?? 0) + dt);
    if (over && Math.min(...show.lines.filter((l) => l.done).map((l) => a.ticked.get(l.text.split('  ')[0]!) ?? 0)) > 1.9) {
      this.aims = null;
      return;
    }
    const { text, time } = this;
    const { x, row } = GOALS;
    let { y } = GOALS;
    const fighting = this.fight.hunters().length > 0;
    const typed = Math.ceil(a.age * 34);
    text.write(x, y, ` ${show.title.slice(0, typed)} `, over ? 'green' : 'gold', 2, 0.76);
    const w = Math.round((show.title.length + 2) * 2 * smooth(0, 0.6, a.age));
    for (let i = 0; i < w; i++) text.write(x + i, y + 2, Math.sin(i * 0.3 - time * 3) > 0.55 ? '=' : '-', over ? 'green' : 'gold', 1, 0.4);
    y += row + 1;
    // What was done goes, and only the next thing after this one is announced.
    const next = show.lines.find((l, i) => !l.done && !l.now && !l.extra && i > show.lines.findIndex((o) => o.now));
    let place = 0;
    let needle = null as { x: number; y: number; at: NonNullable<Aims['lead']> } | null;
    const shown = show.lines.filter((l) => l.now || l.extra || l.done || l === next);
    shown.forEach((l) => {
      const age = l.done ? a.ticked.get(l.text.split('  ')[0]!)! : 0;
      const old = l.done && age > 1.9;
      // In a fight only what matters now stays.
      if ((fighting && !over && (old || (!l.now && !l.extra))) || (old && !over)) return;
      const i = place++;
      const k = clamp(a.age * 40 - 8 - i * 7, 0, l.text.length);
      const ink: Ink = l.done ? (old ? 'dim' : 'green') : l.now ? 'paper' : 'dim';
      const box = l.done ? '[x]' : l.now ? (time % 1.2 > 0.6 ? '[>]' : '[ ]') : l.extra ? '( )' : '[ ]';
      const s = ` ${box} ${l.text.slice(0, k)} `;
      text.write(x, y, s, ink, 2, 0.74);
      // A stroke runs through what is done.
      if (l.done && !old) for (let c = 0; c < l.text.length * 2 * smooth(0, 0.35, age); c++) text.write(x + 10 + c, y + 1, '-', 'green', 1, 0.5);
      if (l.now && show.lead && !over && k >= l.text.length) needle = { x: x + Math.max(...shown.map((o) => o.text.length + 6)) * 2 + 5, y: y + 1, at: show.lead };
      y += row;
    });
    if (needle) this.lead(needle.x, needle.y, needle.at, camera);
  }

  /** A small needle that points there, seen from where the camera looks, and the distance. */
  private lead(cx: number, cy: number, at: { x: number; z: number; d: number }, camera: THREE.PerspectiveCamera): void {
    const { text, q } = this;
    const me = this.fight.player;
    camera.getWorldDirection(q);
    const a = Math.atan2(q.x, q.z) - Math.atan2(at.x - me.x, at.z - me.z);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const put = (along: number, side: number, ch: string, ink: Ink): void => text.write(Math.round(cx + (s * along + c * side) * WIDE), Math.round(cy - c * along + s * side), ch, ink, 1, 0.74);
    this.sym.disc(cx, cy, 2.6, 0.74);
    for (let r = -2; r <= 2; r += 0.5) put(r, 0, '#', 'gold');
    for (let r = 0.5; r <= 1.6; r += 0.5) for (const d of [-1, 1]) put(2.2 - r, d * r, '#', 'gold');
    text.write(cx + 6, cy - 1, `${Math.max(1, Math.round(at.d))}m`, 'gold', 2, 0.74);
  }

  /** Signs, prompts and what is said. Most of the time there is nothing here. */
  private middle(dt: number): void {
    const { sym, time, text } = this;
    const pad = this.input.device === 'pad';
    const down = time % 1.1 > 0.72;
    if (this.prompt) {
      const { key, text: what, sign } = this.prompt;
      const x = Math.round(text.cols * 0.66);
      sym.disc(x + 9, 90, 6.4, 0.7);
      sym.press(x - 8, 90, key, down);
      sym.emblem(x + 9, 90, down ? 4.6 : 4.2, sign, 'paper', { shade: 0.7 });
      if (this.words) text.write(x - 12, 99, ` ${what} `, 'paper');
    }
    this.pops = this.pops.filter((p) => (p.age += dt) < (p.to ? 1.15 : 1.4));
    for (const p of this.pops) {
      const go = p.to ? smooth(0.55, 1.1, p.age) : 0;
      const end = text.cols - (p.to === 'purse' ? PURSE.right : p.what === 'smoke' ? POUCH.right : FOOD.right);
      const x = text.cols / 2 + (end - text.cols / 2) * go + (p.no ? Math.round(Math.sin(p.age * 38) * 3 * (1 - smooth(0.2, 0.6, p.age))) : 0);
      const y = 47 - 5 * smooth(0, 0.18, p.age) + (FOOD.y - 42) * go * go;
      if (p.age > 1.2 && Math.sin(p.age * 40) > 0) continue;
      const big = 6 + 2 * (1 - smooth(0, 0.16, p.age)) - 1.5 * go;
      sym.disc(x, y, big + 2.2, 0.7);
      sym.emblem(x, y, big, p.what, p.ink, { shade: 0.7 });
      if (p.to && go >= 1) this.fresh.food = 0;
    }
    if (this.speech) this.spoken(this.speech.who, this.speech.text);
    const line = this.speech ? undefined : this.lines[0];
    if (line) {
      line.left -= dt;
      this.spoken(line.who, line.text);
      if (line.left <= 0) this.lines.shift();
    }
    if (this.card) {
      const { title, under } = this.card;
      this.card.left -= dt * (this.fight.hunters().length ? 4 : 1);
      const age = 3.4 - this.card.left;
      this.centre(26, ` ${title.slice(0, Math.ceil(age * 26))} `, 'paper', 3, 0.5);
      // One stroke of a brush under it.
      const w = Math.round(title.length * 3.4 * smooth(0.1, 0.9, age));
      for (let i = 0; i < w; i++) text.write(Math.round(text.cols / 2 - title.length * 1.7) + i, 30 + (Math.sin(i * 0.12) > 0.5 ? 1 : 0), i < 4 ? '#' : i > w - 6 ? '-' : Math.sin(i * 0.5 - time * 5) > 0.7 ? '%' : '=', 'gold', 1, 0.3);
      if (under && age > 0.7) this.centre(33, ` ${under.slice(0, Math.ceil((age - 0.7) * 26))} `, 'gold', 2, 0.5);
      if (this.card.left <= 0) this.card = null;
    }
    const cut = this.bout.phase === 'firstCut' ? this.bout.cut : null;
    // Hold it. When to let go, only the other man can tell him.
    if (cut && !cut.done) {
      const off = cut.phase === 'strike';
      const x = text.cols / 2;
      sym.press(x, 86, pad ? 'X' : 'left', !off && (cut.holding || down), off ? 'yellow' : cut.holding ? 'paper' : 'gold', 2);
      // Arrows push the button down until he holds it, and fly off it when he should let go.
      if (!cut.holding || off) for (let i = 0; i < 3; i++) {
        const k = (time * (off ? 5 : 1.8) + i / 3) % 1;
        text.write(x - 1, Math.round(off ? 75 - k * 8 : 66 + k * 8), off ? '^' : 'v', off ? 'yellow' : 'gold', 2, 0.6);
      }
    }
    if (this.bout.phase === 'lost' && this.bout.frame > 70) {
      this.centre(48, ' The beacon stays dark ', 'red', 3);
      if (this.bout.frame > 120) {
        sym.press(text.cols / 2 - 7, 60, pad ? 'B' : 'E', down);
        sym.emblem(text.cols / 2 + 8, 60, 4, 'rise', 'paper');
      }
    }
  }

  /** Long lines go over two rows, between the corners. */
  private spoken(who: string, words: string): void {
    const most = 50;
    const out: string[] = [''];
    for (const w of words.split(' ')) {
      if (out[out.length - 1]!.length + w.length + 1 > most) out.push('');
      out[out.length - 1] += `${out[out.length - 1] ? ' ' : ''}${w}`;
    }
    this.centre(106, ` ${who} `, 'gold');
    out.forEach((l, i) => this.centre(109 + i * 2, ` ${l} `, 'paper'));
  }

  private names(camera: THREE.PerspectiveCamera): void {
    const { text, p } = this;
    if (this.fight.hunters().length) return;
    for (const { at, text: name, d, goal, shut } of this.signs()) {
      if (goal) this.way(camera, at, d);
      if (d > 20 || this.card) continue;
      p.copy(at).project(camera);
      if (p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.9) continue;
      text.write(Math.round((p.x * 0.5 + 0.5) * text.cols - name.length - 2), clamp(Math.round((0.5 - p.y * 0.5) * text.rows), 4, 88), shut ? `X ${name} X` : ` ${name} `, shut ? 'red' : goal ? 'blue' : 'paper', 2, shut ? 0.86 : 0.45);
    }
  }

  /** The path to the mark on his map: arrows that run toward it. */
  private way(camera: THREE.PerspectiveCamera, at: THREE.Vector3, d: number): void {
    const { text, p, sym } = this;
    p.copy(at).applyMatrix4(camera.matrixWorldInverse);
    const behind = p.z > 0;
    const side = Math.sign(p.x) || 1;
    p.copy(at).project(camera);
    const step = Math.floor(this.time * 5) % 4;
    if (behind || Math.abs(p.x) > 0.8) {
      for (let i = 0; i < 3; i++) text.write(side > 0 ? text.cols - 20 + i * 5 : 16 - i * 5, 57, side > 0 ? '>' : '<', i === step ? 'paper' : 'blue', 3, 0.5);
      return;
    }
    if (d < 20) return;
    const [x, y] = [Math.round((p.x * 0.5 + 0.5) * text.cols), clamp(Math.round((0.5 - p.y * 0.5) * text.rows) - 6, 10, 78)];
    sym.emblem(x, y - 6, 4, 'mark', 'blue', { shade: 0.5 });
    for (let i = 0; i < 2; i++) text.write(x - 1, y + i * 2, 'v', i === step % 2 ? 'paper' : 'blue', 2, 0.5);
  }

  /** The bottom left: sword guard, blade, scabbard, flames and the crests of the skills. */
  private own(dt: number, target: Fighter | null): void {
    const { text, time, sym, fresh } = this;
    const p = this.fight.player;
    const m = p.mover;
    const w = WEAPONS[p.arms];
    const { x, y, r } = HILT;
    const k = p.health / p.kind.health;
    const low = k < 0.3;
    const from = x + Math.round(r * WIDE) - 4;
    // Better armour makes the blade longer.
    const long = Math.round(p.kind.health * BLADE.health);
    const hurt = p.sinceHurt < 20;
    const jolt = hurt ? Math.round(Math.sin(p.sinceHurt * 1.9) * 2 * (1 - p.sinceHurt / 20)) : 0;
    this.sym.strip(this.time, from, y - 5 + jolt, long, 2, k, this.was(p, dt), low ? (Math.sin(time * 9) > 0 ? 'scarlet' : 'red') : 'green', { lean: 1, soon: p.mending / p.kind.health, light: '@' });
    text.write(from + long, y - 4 + jolt, '>', low ? 'red' : 'dim', 1, 0.82);
    // The scabbard is his block. Broken, it is put together again piece by piece.
    const s = p.ward;
    const wide = Math.round(s.most * BLADE.ward);
    const gone = s.gone > 0;
    const share = gone ? 1 - s.gone / s.wait : s.now / s.most;
    const rattle = fresh.block < 0.25 ? Math.round(Math.sin(fresh.block * 60)) : 0;
    const [full, ink]: [string, Ink] = gone ? ['/', 'red'] : p.warded ? ['X', 'paper'] : [share < 0.35 ? '-' : '=', share < 0.35 ? 'red' : 'gold'];
    if (p.arms === 'bow') {
      // No block with a bow: here stand his arrows.
      const n = p.pack!.arrows;
      const hop = fresh.quiver < 0.2 ? 1 : 0;
      for (let i = 0; i < QUIVER.most; i++) {
        const on = i < n;
        const q: Ink = !on ? 'dim' : n < 4 ? 'red' : hop && i === n - 1 ? 'paper' : 'green';
        text.write(from + 9 + i * 3, y - 1 - (hop && i === n - 1 ? 1 : 0), on ? '^' : '.', q, 1, 0.82);
        if (on) text.write(from + 9 + i * 3, y, '|', q, 1, 0.82);
      }
    } else if (gone || p.warded || share < 1 || this.busy > 0) this.sym.strip(this.time, from + 2 + rattle, y - 1, wide, 1, share, 0, ink, { full, light: gone ? '/' : '%', parts: Math.max(2, Math.round(s.most / 22)), empty: gone ? 'x' : '.' });
    for (let i = 0; i < COMBAT.resolve; i++) {
      // Small flames that lean from side to side.
      const on = p.resolve >= i + 1;
      const lean = Math.sin(time * 4.2 + i * 1.9);
      if (on || this.busy > 0) text.write(from + 8 + i * 4, y + 2, on ? (lean > 0.35 ? ')' : lean < -0.35 ? '(' : '|') : '.', on ? 'gold' : 'dim', 2, 0.7);
    }
    this.crests(w.skills, w.ink);
    // The guard itself, with what he holds. Its rim is his breath, one piece for each dash.
    const turn = 1 - smooth(0, 0.22, fresh.arms);
    sym.disc(x, y, r + 1.2);
    sym.arc(x, y, r + 1, 0, 1, (a) => (Math.sin(a * Math.PI * 16 + time * 0.8) > 0.2 ? '=' : '-'), hurt ? 'scarlet' : w.ink);
    const breath = (m.stamina ?? 0) / STAMINA.most;
    const n = Math.round(STAMINA.most / STAMINA.dodge);
    for (let i = 0; i < n; i++) {
      const part = clamp(breath * n - i, 0, 1);
      const [a, b] = [(i + 0.06) / n, (i + 0.94) / n];
      const tired: Ink = Math.sin(time * 12) > 0 ? 'scarlet' : 'red';
      for (const d of [0, 0.8]) {
        sym.arc(x, y, r - 0.9 - d, a, b, '.', 'dim');
        sym.arc(x, y, r - 0.9 - d, a, a + (b - a) * part, part < 1 ? '+' : '#', m.winded ? tired : part < 1 ? 'dim' : 'paper');
      }
    }
    if (turn > 0) {
      // Another weapon: a ring of light opens from the middle.
      sym.arc(x, y, r * (1 - turn), 0, 1, '*', 'paper');
    }
    if (turn < 0.6) sym.emblem(x, y, 5.2 * (1 - 0.5 * turn), p.arms, m.drawn ? w.ink : 'dim', { time });
    // High, middle, low: a notch at the rim. The one that beats the man in front of him glows.
    if (!w.ready && m.drawn) {
      const want = target?.kind.weak;
      GUARDS.forEach((g, i) => {
        const [gx, gy] = [x - Math.round(Math.sqrt((r + 2) ** 2 - ((i - 1) * 4) ** 2) * WIDE), y + (i - 1) * 4];
        const on = m.guard === g;
        const wants = want === g;
        text.write(gx - 1, gy - 1, on ? '>' : wants ? (Math.sin(time * 8) > 0 ? '*' : '+') : '-', wants ? 'yellow' : on ? 'paper' : 'dim', 2, 0.8);
      });
    }
  }

  /** The skills come out beside the guard when somebody is near, and go again. */
  private crests(skills: readonly { move: string; resolve: number }[], ink: Ink): void {
    if (this.out <= 0) return;
    const { sym, text } = this;
    const pad = this.input.device === 'pad';
    const { resolve } = this.fight.player;
    skills.forEach((s, i) => {
      const [tx, ty] = SKILLS[i]!;
      const k = smooth(0, 1, this.out);
      const [cx, cy] = [Math.round(HILT.x + (tx - HILT.x) * k), Math.round(HILT.y + (ty - HILT.y) * k)];
      const can = resolve >= s.resolve;
      sym.crest(cx, cy, SKILL, clamp(resolve / s.resolve, 0, 1), can ? ink : 'dim');
      sym.emblem(cx, cy - (this.hints ? 1.2 : 0), 2.75, s.move as Emblem, can ? 'paper' : 'dim', { shade: 0.84 });
      if (this.hints && k > 0.95) text.write(cx - 1, cy + 2, pad ? 'XYB'[i]! : 'ZXV'[i]!, can ? 'gold' : 'dim', 2, 0.84);
    });
  }

  /** The bottom right: what he can eat, and his purse. */
  private carried(dt: number): void {
    const { text, sym, time, fresh } = this;
    const p = this.fight.player;
    if (!p.pack) return;
    const x = text.cols - FOOD.right;
    const { y, r } = FOOD;
    const item = p.pack.ready;
    const many = item ? p.pack.items[item] : 0;
    // It calls for him when he is hurt.
    const wanted = p.health < p.kind.health * 0.4 && (many > 0 || p.resolve >= 1);
    const beat = wanted ? 0.7 * Math.max(0, Math.sin(time * 7)) : 1.6 * (1 - smooth(0, 0.3, fresh.food));
    sym.disc(x, y, r + 0.6 + beat);
    const most = item ? ITEMS[item].most : 1;
    for (let i = 0; i < most; i++) sym.arc(x, y, r + beat, (i + 0.08) / most, (i + 0.92) / most, i < many ? '#' : '.', i < many ? (wanted ? 'yellow' : 'green') : 'dim');
    sym.emblem(x, y - 1.4, 3.5, item ?? 'fire', item ? 'paper' : p.resolve >= 1 ? 'gold' : 'dim', { time: item ? time + 2 : 0 });
    if (this.hints) text.write(x - 1, y + 3, this.input.device === 'pad' ? 'A' : 'R', many || p.resolve >= 1 ? 'gold' : 'dim', 2, 0.86);
    this.gain.left = Math.max(0, this.gain.left - dt);
    const cx = text.cols - PURSE.right;
    const got = this.gain.left > 0;
    sym.crest(cx, y, PURSE.half, 1, got ? 'gold' : 'dim');
    // The coin turns on its edge.
    sym.emblem(cx, y - 2, 2.3, 'coin', 'gold', { shade: 0.84, squeeze: 0.15 + 0.85 * Math.abs(Math.sin(time * (got ? 7 : 0.9))) });
    const sum = String(p.pack.coins);
    text.write(Math.round(cx - sum.length), y + 1, sum, got ? 'gold' : 'paper', 2, 0.84);
    if (got) text.write(cx - 4, y - 10 - Math.round((1 - this.gain.left / 2.6) * 5), `+${this.gain.n}`, 'gold', 2, 0.5);
  }

  /** Smoke balls, as soon as he has any. */
  private pouch(): void {
    const { text, sym, time } = this;
    const pack = this.fight.player.pack;
    const n = pack?.items.smoke ?? 0;
    if (!n) return;
    const x = text.cols - POUCH.right;
    const { y, r } = POUCH;
    const most = ITEMS.smoke.most;
    // It breathes when several men are at him.
    const wanted = this.fight.hunters().filter((f) => f.reach(this.fight.player) < 5).length > 1;
    sym.disc(x, y, r + 0.6);
    for (let i = 0; i < most; i++) sym.arc(x, y, r + (wanted ? 0.5 * Math.max(0, Math.sin(time * 6)) : 0), (i + 0.1) / most, (i + 0.9) / most, i < n ? '#' : '.', i < n ? (wanted ? 'gold' : 'paper') : 'dim');
    sym.emblem(x, y - 0.4, 2.5, 'smoke', 'paper', { shade: 0.86 });
    if (this.hints) text.write(x - 1, Math.round(y - r) - 5, this.input.device === 'pad' ? 'v' : 'B', wanted ? 'gold' : 'dim', 2, 0.86);
  }

  /** It has gone by. */
  private past(m: Missile): boolean {
    const me = this.fight.player;
    return (me.x - m.at.x) * m.v.x + (me.z - m.at.z) * m.v.z < 0;
  }
  /** Frames until something that was or will be shot gets to him. */
  private due(t: Mark, f: Fighter): number {
    const a = t.act!;
    const shot = SHOTS[a.move!.shoot!];
    if (t.flies) return 60 * (t.flies.land ? t.flies.flight - t.flies.age : this.p.set(this.fight.player.x, this.fight.player.mover.y + 1.2, this.fight.player.z).distanceTo(t.flies.at) / shot.speed[1]);
    return Math.max(0, a.move!.windup - a.frame) + 60 * (shot.lob ?? Math.max(0, this.fight.player.reach(f) - 0.6) / shot.speed[1]);
  }

  /** What stands over the heads of enemies: how much is left in them, and what they know. */
  private heads(dt: number, camera: THREE.PerspectiveCamera, target: Fighter | null): void {
    const { text, world, fight, p } = this;
    // A mark stays until the blow has fallen.
    for (const [f, t] of this.tells) {
      const a = t.act;
      const over = a?.move?.shoot ? (t.flies ? t.flies.state !== 'fly' || t.flies.from !== f || t.flies.struck.has(fight.player) || (!t.flies.land && this.past(t.flies)) : f.act !== a) : a?.move ? f.act !== a || a.frame > a.move.windup + a.move.active : (t.left -= dt) <= 0;
      if (!over && !f.dead) continue;
      this.tells.delete(f);
      // A red one came down and he was not there.
      if (t.tell === 'red' && a?.move && fight.player.sinceHurt > 30 && fight.player.reach(f) < 6) this.learnt.dodge++;
    }
    for (const [f, t] of this.woke) t - dt <= 0 ? this.woke.delete(f) : this.woke.set(f, t - dt);
    const me = fight.player;
    this.asides = [0, 0];
    for (const f of fight.fighters) {
      if (f.team === 0 || f.away || (f.dead && f.sinceHurt > 40)) continue;
      const was = this.was(f, dt);
      const d = me.reach(f);
      if (d > (f.kind.range ? 38 : 24)) continue;
      p.copy(this.crown(f, dt));
      const { x, y, z } = camera.position;
      const aside = this.q.copy(p).applyMatrix4(camera.matrixWorldInverse).x;
      const hidden = world.solids.clear(x, y, z, p.x, p.y, p.z, 0.02) < 0.97;
      p.project(camera);
      const outside = p.z > 1 || Math.abs(p.x) > 0.97;
      const told = this.tells.get(f);
      const shoots = !!told?.act?.move?.shoot;
      const urgent = !!told && (d < 7 || shoots);
      if (told && urgent && outside) this.aside(told, f, aside);
      // Whoever is about to hit him is shown through a wall as well.
      if (outside || (hidden && !(told && (d < 3.2 || shoots)))) continue;
      const col = Math.round((p.x * 0.5 + 0.5) * text.cols);
      const row = clamp(Math.round((0.5 - p.y * 0.5) * text.rows), 12, text.rows - 24);
      const boss = !!f.kind.phases && f.aware;
      if (!boss && !hidden) this.plate(f, col, row, d, was, f === target);
      const top = boss ? row - 3 : row - 6;
      if (told) this.mark(told, f, col, top, d, camera);
      else if (this.woke.has(f)) text.write(col - 1, top - 3, '!', 'red', 3, 0.4);
      else if (!f.aware && f.notice > 0.04) text.write(col - 1, top - 3, '?', f.notice > 0.6 ? 'gold' : 'paper', f.notice > 0.4 ? 3 : 2, 0.4);
    }
  }

  /** A hand above his real head, for he leans and crouches when he strikes. It follows softly, so nothing shakes. */
  private crown(f: Fighter, dt: number): THREE.Vector3 {
    const now = this.q.setFromMatrixPosition(f.figure.skeleton.frames[Bone.head]!);
    now.y += 0.46 * f.figure.manner.scale;
    let at = this.crowns.get(f);
    if (!at) this.crowns.set(f, (at = now.clone()));
    if (at.distanceToSquared(now) > 4) at.copy(now);
    // It keeps up with his feet and only smooths his bowing.
    at.set(now.x, at.y + (now.y - at.y) * (1 - Math.exp(-9 * dt)), now.z);
    return at;
  }

  /** A thin line between two points: health, and under it his balance. */
  private plate(f: Fighter, col: number, row: number, d: number, was: number, chosen: boolean): void {
    const { text, time } = this;
    // Nothing over men who are whole and far off, or do not know of him yet.
    if (!chosen && !f.aware && f.health >= f.kind.health) return;
    const near = d < 10;
    const w = Math.round((near ? 26 : 16) * (0.8 + f.kind.health / 260));
    const left = col - Math.round(w / 2);
    const y = row - 4;
    const k = f.health / f.kind.health;
    const angry = f.temper > 0;
    this.sym.strip(this.time, left, y, w, near ? 2 : 1, k, was, f.stunned || f.broken ? 'yellow' : angry ? 'scarlet' : chosen ? 'gold' : 'paper');
    if (f.aware && near) this.sym.strip(this.time, left + 2, y + 2, w - 4, 1, f.posture / f.kind.posture, 0, f.posture < f.kind.posture * 0.3 ? 'red' : 'blue', { full: '=', light: '~', empty: ' ' });
    if (chosen) {
      const beat = Math.round(0.5 + 0.5 * Math.sin(time * 5));
      text.write(left - 4 - beat, y, '<', 'gold', 2, 0.6);
      text.write(left + w + 2 + beat, y, '>', 'gold', 2, 0.6);
    }
    if (f.aware && near) this.iron(f, left, y - 3);
    // Fury burns on top of the line.
    if (angry) for (let i = 0; i < w; i += 2) text.write(left + i, y - 1 - (Math.sin(i * 1.7 + time * 6) > 0.3 ? 1 : 0), Math.sin(i * 0.9 - time * 4) > 0 ? '^' : "'", 'scarlet', 1, 0.3);
  }

  /** The plates of his armour: grey ones stop the weapon in Toma's hand, hollow ones do not. */
  private iron(f: Fighter, x: number, y: number): void {
    const plates = Math.round(f.mail * 7);
    const stops = Math.round(f.mail * (1 - WEAPONS[this.fight.player.arms].pierce) * 7);
    for (let i = 0; i < plates; i++) this.text.write(x + i * 3, y, i < stops ? 'H' : 'n', i < stops ? 'steel' : 'dim', i < stops ? 2 : 1, i < stops ? 0.6 : 0.4);
  }

  /** How far the ring still has to close, 1 to 0, and whether now is the moment. */
  private timing(told: Mark, f: Fighter): { left: number; cutting: boolean; ripe: boolean } {
    const move = told.act?.move;
    const due = move?.shoot ? this.due(told, f) : move && f.act === told.act ? move.windup - told.act!.frame : null;
    const left = due === null ? 0.4 : clamp(due / ((move!.warn ?? 30) + (move!.shoot ? 24 : 0)), 0, 1);
    // It opened a first cut, where letting go is the answer.
    const cutting = (told.cut ??= this.bout.phase === 'firstCut');
    return { left, cutting, ripe: cutting || (due !== null && due <= (told.tell === 'gold' ? COMBAT.parry.marked : COMBAT.dodge.marked)) };
  }

  /** The great asterisk over a man who is about to strike: yellow can be turned, red has to be dodged. A ring closes on it as the blow comes. */
  private mark(told: Mark, f: Fighter, col: number, top: number, d: number, camera: THREE.PerspectiveCamera): void {
    const { text, p } = this;
    const age = this.world.time - told.since;
    const move = told.act?.move;
    const { left, cutting, ripe } = this.timing(told, f);
    const gold = told.tell === 'gold';
    const color: Ink = gold ? 'yellow' : 'scarlet';
    const big = (d < 11 ? 1 : 0.62) * smooth(0, 0.09, age) * (1 + 0.09 * Math.sin(age * 24)) * (1 + 0.35 * (1 - left));
    // High up in the view it stands beside him, so it never leaves the picture.
    let [cx, cy] = top - 6 < 14 ? [col + (col < text.cols / 2 ? 26 : -26), Math.max(20, top + 4)] : [col, top - 6];
    const depth = -this.q.copy(p.set(f.x, f.mover.y + 2, f.z)).applyMatrix4(camera.matrixWorldInverse).z;
    const row = top + 6;
    // A man between the camera and him would hang his mark right over him: then it moves to the side.
    const me = this.fight.player.mover;
    const mine = -this.q.set(me.x, me.y + 1.7, me.z).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth < mine) {
      this.q.set(me.x, me.y + 1.8, me.z).project(camera);
      const [at, head] = [(this.q.x * 0.5 + 0.5) * text.cols, (0.5 - this.q.y * 0.5) * text.rows];
      const feet = (0.5 - this.q.set(me.x, me.y, me.z).project(camera).y * 0.5) * text.rows;
      const over = smooth(head - 14, head - 4, cy) * (1 - smooth(feet, feet + 10, cy));
      told.side ??= cx < at ? -1 : 1;
      const off = (cx - at) * told.side;
      cx += told.side * Math.max(0, 28 - off) * over;
    }
    // The whole ring stays in the picture.
    cx = clamp(cx, 25, text.cols - 25);
    p.set(f.x, f.mover.y + 2, f.z).project(camera);
    p.set((cx / text.cols) * 2 - 1, 1 - (cy / text.rows) * 2, p.z).unproject(camera);
    // It hangs right in front of the eye, so no banner or branch can cover it.
    const close = Math.min(1, 0.8 / depth);
    p.sub(camera.position).multiplyScalar(close).add(camera.position);
    this.flare(p, told.tell, 0.2 * big * depth * close * Math.tan((camera.fov * Math.PI) / 360));
    // The ring closes on the mark. It turns white when the moment has come.
    const r = 5.6 * big + left * 9;
    for (const o of [0, 0.8, 1.6]) this.sym.arc(cx, cy, r + o, 0, 1, ripe ? '#' : '*', ripe ? 'paper' : color, 0.7);
    // Away from his head, a trail of marks leads back to him.
    const [ax, ay] = [(cx - col) / WIDE, cy - row];
    const away = Math.hypot(ax, ay);
    if (Math.abs(ax) > 8) for (let k = r + 2.6; k < away - 1; k += 1.8) text.write(Math.round(cx - (ax / away) * k * WIDE), Math.round(cy - (ay / away) * k), '*', color, 1, 0.6);
    const hint = Math.round(cx + (cx > text.cols - 48 ? -30 : 30));
    // Until he has done it a few times, the button is shown, and it goes down when it should.
    if (cutting) this.sym.press(hint, Math.round(cy), this.input.device === 'pad' ? 'X' : 'left', false, color, 2);
    else if ((d < 11 || move?.shoot) && this.hints && this.learnt[gold ? 'parry' : 'dodge'] < LEARNT) {
      const pad = this.input.device === 'pad';
      this.sym.press(hint, Math.round(cy), gold ? (pad ? 'LB' : 'right') : pad ? 'LT' : 'Q', ripe, color, 2);
    }
    if (d < 11 && this.words) text.write(Math.round(cx - 7), Math.round(cy) - 11, cutting ? ' let go ' : gold ? ' parry ' : ' dodge ', color, 2, 0.6);
  }

  /** Somebody he cannot see is about to strike: the mark waits at the side he comes from. */
  private aside(told: Mark, f: Fighter, side: number): void {
    const { text, sym, time } = this;
    const { left, ripe } = this.timing(told, f);
    const right = side > 0;
    const row = Math.round(text.rows * 0.42) + 30 * this.asides[right ? 1 : 0]++;
    const age = this.world.time - told.since;
    const big = smooth(0, 0.09, age) * (1 + 0.1 * Math.sin(age * 24)) * (1 + 0.35 * (1 - left));
    const color: Ink = told.tell === 'gold' ? 'yellow' : 'scarlet';
    const x = right ? text.cols - 40 : 40;
    // The same ring as over a man in view, so the same moment counts.
    for (const o of [0, 0.8, 1.6]) sym.arc(x, row, 4.6 * big + left * 8 + o, 0, 1, ripe ? '#' : '*', ripe ? 'paper' : color, 0.7);
    // An asterisk out of asterisks: one line up and two across.
    for (const [dx, dy] of [[0, 1.1], [1.35, 0.75], [1.35, -0.75]] as const) for (let k = -4; k <= 4; k += 0.5) text.write(Math.round(x + dx * k * big), Math.round(row + dy * k * big), '**', ripe ? 'paper' : color, 1, 0.85);
    const hop = Math.round(1.5 * Math.sin(time * 16));
    for (const k of [0, 4]) text.write(right ? x + 31 + k + hop : x - 33 - k - hop, row - 2, right ? '>' : '<', color, 3, 0.75);
  }

  /** A captain has a name, and a long line at the top with a point for every time he will rise again. */
  private boss(): void {
    const b = this.bout.boss;
    if (!b) return;
    const { text, time } = this;
    const w = 132;
    const left = Math.round(text.cols / 2 - w / 2);
    const k = b.health / b.kind.health;
    this.centre(3, ` ${b.kind.name} `, 'paper', 2, 0.5);
    this.sym.strip(this.time, left, 6, w, 2, k, this.ghost.get(b) ?? 1, b.stunned || b.broken ? 'yellow' : b.temper > 0 ? 'scarlet' : 'gold', { light: '@', parts: 6 });
    this.sym.strip(this.time, left + 6, 8, w - 12, 1, b.posture / b.kind.posture, 0, 'blue', { full: '=', light: '~', empty: ' ' });
    this.iron(b, left + 8, 10);
    // Two waves run out from the ends.
    for (const s of [-1, 1]) {
      const at = s < 0 ? left - 3 : left + w + 2;
      for (let i = 0; i < 18; i++) text.write(at + s * i, 7 + Math.round(Math.sin(i * 0.55 - time * 2.4) * 1.2 * (1 - i / 22)), i === 0 ? (s < 0 ? '<' : '>') : i > 13 ? '.' : i % 5 === 0 ? 'o' : '~', i < 6 ? 'gold' : 'dim', 1, 0.4);
    }
    for (const ph of b.kind.phases ?? []) {
      const on = k > ph.at;
      text.write(left + Math.round(ph.at * w) - 1, 9, on ? 'V' : '.', on ? 'paper' : 'dim', 2, 0.6);
    }
  }
}
