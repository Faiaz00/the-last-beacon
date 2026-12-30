import type { Hold } from '../world/solids';
import type * as THREE from 'three';
import type { Actor } from '../actors/actor';
import type { Fighter } from '../combat/fighter';
import { SHOTS } from '../content/bow';
import { RARITIES, type Rarity } from '../content/chests';
import { smooth } from '../core/math';
import type { Play } from '../game/play';
import { Ambience } from './ambience';
import { Kit } from './kit';
import { Music } from './music';
import * as V from './voices';

/** Voices at the same time: from `few` on the faint ones are left out, and beyond `most` the oldest makes room. */
const CROWD = { few: 14, most: 26, faint: 0.16 };
/** Seconds without a sign of life before the ears are tried again, and before they are made anew. Every `span` seconds it is measured whether the sound keeps up, and `lag` is too little. `slack` is the sound kept ready ahead, at first and at most. */
const CARE = { again: 0.7, anew: 2.5, span: 3, lag: 0.6, slack: [0.035, 0.14] } as const;

const RANKS = Object.keys(RARITIES) as Rarity[];
export interface Levels {
  music: number;
  effects: number;
  ambience: number;
}

/** The ears of the game. Hears the fight and the world, never touches them. */
export class Sound {
  private ctx: AudioContext | null = null;
  private kit!: Kit;
  private music!: Music;
  private ambience!: Ambience;
  private buses!: Record<keyof Levels, GainNode>;
  private wet!: GainNode;
  private master!: GainNode;
  private play: Play | null = null;
  private offs: (() => void)[] = [];
  private camera: THREE.PerspectiveCamera | null = null;
  private readonly was = new Map<Fighter, { hand: string; mode: string; act: number; held: Hold | null }>();
  private quiet = 0;
  private heard = -1;
  /** What rings now, and until when. */
  private ringing: { nodes: AudioNode[]; gain: GainNode; until: number }[] = [];
  /** The clock of the ears when it last moved, and when that was. */
  private pulse = { clock: -1, at: 0, tried: 0 };
  private span = { clock: 0, at: 0 };
  private slack: number = CARE.slack[0];
  levels: Levels = { music: 0.7, effects: 0.9, ambience: 0.8 };
  muted = false;

  /** Browsers only allow sound after the first click or key. */
  wake(): void {
    if (this.ctx && this.ctx.state !== 'closed') this.revive();
    else this.build();
  }

  /** Another window, a sleeping computer or new headphones may stop the ears. Then they are asked to go on. */
  revive(): void {
    const { ctx } = this;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    ctx.resume().catch(() => undefined);
  }

  /** Called with every picture: nothing may keep the game silent for longer than a moment. */
  private tend(ctx: AudioContext): void {
    const now = performance.now() / 1000;
    const { pulse } = this;
    // No picture for a while, so nobody was watching the clock.
    if (now - this.drawn > 1) pulse.at = this.span.at = now;
    if (this.span.at === now) this.span.clock = ctx.currentTime;
    this.drawn = now;
    // On a computer with too much to do the sound falls behind until hardly any is left. More of it in store helps.
    if (now - this.span.at > CARE.span) {
      const pace = (ctx.currentTime - this.span.clock) / (now - this.span.at);
      this.span = { clock: ctx.currentTime, at: now };
      if (ctx.state === 'running' && this.sang && pace < CARE.lag && this.slack < CARE.slack[1]) {
        this.slack = Math.min(CARE.slack[1], this.slack * 2);
        this.build();
        return;
      }
    }
    if (ctx.state === 'running' && ctx.currentTime !== pulse.clock) {
      pulse.clock = ctx.currentTime;
      pulse.at = now;
      return;
    }
    const still = now - pulse.at;
    // A clock that says it runs and stands still belongs to a loudspeaker that has gone.
    if (this.sang && still > CARE.anew) {
      pulse.at = now;
      this.build();
    } else if (still > CARE.again && now - pulse.tried > CARE.again) {
      pulse.tried = now;
      this.revive();
    }
  }
  private drawn = 0;
  /** The browser has let it play at least once. */
  private sang = false;

  private build(): void {
    const old = this.ctx;
    if (old && old.state !== 'closed') old.close().catch(() => undefined);
    this.ringing = [];
    this.heard = -1;
    // A little more room than the shortest: a busy picture must not tear holes into the sound.
    const ctx = (this.ctx = new AudioContext({ latencyHint: this.slack }));
    const at = performance.now() / 1000;
    this.span = { clock: 0, at };
    this.pulse = { clock: -1, at, tried: 0 };
    ctx.addEventListener('statechange', () => {
      if (ctx !== this.ctx) return;
      if (ctx.state === 'running') this.sang = true;
      else if (this.sang) this.revive();
    });
    this.kit = new Kit(ctx);
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -14;
    press.ratio.value = 5;
    press.attack.value = 0.003;
    press.release.value = 0.16;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.85, ctx.currentTime + 0.8);
    this.master.connect(press).connect(ctx.destination);
    const room = ctx.createConvolver();
    room.buffer = this.kit.room();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.34;
    this.wet.connect(room).connect(this.master);
    const bus = (n: keyof Levels, send: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = this.levels[n];
      g.connect(this.master);
      if (send) {
        const s = ctx.createGain();
        s.gain.value = send;
        g.connect(s).connect(this.wet);
      }
      return g;
    };
    this.buses = { music: bus('music', 0.7), effects: bus('effects', 0.55), ambience: bus('ambience', 0) };
    this.music = new Music(this.kit, this.buses.music);
    this.ambience = new Ambience(this.kit, this.buses.ambience);
  }

  /** Listens to another place from now on. */
  attend(play: Play): void {
    for (const off of this.offs) off();
    this.was.clear();
    this.play = play;
    const { events } = play.fight;
    const weapon = (f: Fighter): Parameters<typeof V.whoosh>[0] => (f.team === 0 ? f.arms : f.kind.arms ?? (f.kind.range ? 'bow' : f.kind.edges.length > 1 ? 'spear' : 'sword'));
    const deep = (f: Fighter): number => (f.team === 0 ? 1.08 : 1.12 - 0.22 * (f.figure.manner.wide ?? 1));
    this.offs = [
      events.on('swing', ({ who }) => {
        if (who.act?.move?.shoot) return;
        const heavy = !!who.act?.move?.heavy;
        this.from(who, V.whoosh(weapon(who), heavy));
        if (heavy || this.luck(who.team ? 0.5 : 0.28)) this.from(who, V.effort(deep(who), heavy), 1.4);
      }),
      // With a bow in his hands nothing can be parried, so nothing calls for it.
      events.on('tell', ({ who, tell }) => this.from(who, V.tell(tell === 'gold' && !play.fight.player.parries ? 'white' : tell), 1)),
      events.on('blow', (b) => {
        const w = weapon(b.from);
        if (b.outcome === 'hit') {
          if (b.far) this.from(b.to, V.thud(1), 1.1);
          if ((b.dulled ?? 0) > 0.2) this.from(b.to, V.block(false), 0.5 + b.dulled!);
          this.from(b.to, V.strike(b.far ? 'sword' : w, b.heavy || b.crit), 1.1);
          if (b.unseen) this.from(b.to, V.quietKill);
          else if (this.luck(0.6)) this.from(b.to, V.effort(deep(b.to), b.heavy), 1.3);
        } else if (b.outcome === 'block') this.from(b.to, V.block(b.heavy));
        else if (b.outcome === 'parry') this.from(b.to, V.parry);
        else if (b.outcome === 'perfect') {
          this.from(b.to, V.perfect, 0.95);
          this.duck(0.35, 0.9);
        } else this.from(b.to, V.dash, 1.2);
      }),
      events.on('broken', ({ who }) => this.from(who, V.broken)),
      events.on('loose', ({ who, missile: m }) => {
        const lob = SHOTS[m.kind].lob;
        if (lob) return this.from(who, V.effort(deep(who), true), 1.2);
        if (m.kind !== 'rain') this.at(m.at.x, m.at.y, m.at.z, V.twang(m.pull), who.team ? 1.3 : 1);
        // What comes at him can be heard before it is seen.
        const me = play.fight.player;
        if (who.team) this.from(me, V.whistle(Math.min(0.9, me.reach(who) / SHOTS[m.kind].speed[1])), 0.8);
      }),
      events.on('stuck', ({ missile: m, body }) => void (!body && this.at(m.at.x, m.at.y, m.at.z, V.thud(m.kind === 'rain' ? 0.6 : 1), 1.4))),
      events.on('burst', ({ at, fire }) => this.at(at.x, at.y, at.z, fire ? V.burst : V.thud(1), fire ? 1.7 : 2.6)),
      events.on('smoke', ({ at }) => this.at(at.x, at.y, at.z, V.smoke, 1.5)),
      events.on('cough', ({ who }) => {
        for (const at of [0.25, 1.15]) this.from(who, V.cough(deep(who)), 0.9, at);
      }),
      events.on('burn', ({ who }) => this.from(who, V.effort(deep(who), false), 0.8)),
      events.on('gather', () => this.ui(V.take, 0, 0.5)),
      events.on('full', ({ who }) => this.from(who, V.creak, 0.9)),
      events.on('empty', () => this.ui(V.tick, 0, 0.6)),
      events.on('shattered', ({ who }) => {
        this.from(who, V.broken, 1.2);
        this.from(who, V.block(true), 1, 0.05);
      }),
      events.on('riposte', ({ who, perfect }) => {
        this.from(who, V.strike('sword', perfect), 1, 0.03);
        this.from(who, V.effort(deep(who), perfect), 1.2, 0.05);
      }),
      events.on('dead', ({ who }) => {
        this.from(who, V.effort(deep(who) * 0.86, true), 1);
        this.from(who, V.fall, 0.9, 0.52);
      }),
      events.on('charged', ({ who }) => this.from(who, V.charge)),
      events.on('flow', ({ who }) => this.from(who, V.charge, 0.5)),
      events.on('skill', ({ who }) => this.from(who, V.skill)),
      events.on('heal', ({ who }) => this.from(who, V.heal)),
      events.on('phase', ({ who }) => {
        this.from(who, V.horn);
        this.from(who, V.drum(0.6, 1.3));
      }),
      events.on('fell', ({ who }) => this.from(who, V.fall, 1)),
      events.on('wake', ({ who }) => {
        if (this.quiet > 0) return;
        this.quiet = 60;
        this.from(who, V.seen, 0.8);
      }),
      play.bout.events.on('lost', () => this.ui(V.lost)),
      play.bout.events.on('cleared', () => this.ui(V.won, 0.5)),
      play.bout.events.on('camp', ({ camp }) => camp.boss && this.ui(V.horn)),
    ];
  }

  /** The quieter things that happen between fights. */
  follow(play: Play): void {
    const { roam, book, menu } = play;
    for (const page of [book, menu]) {
      this.offs.push(
        page.events.on('page', () => this.ui(V.page)),
        page.events.on('pick', () => this.ui(V.tick, 0, 0.6)),
        page.events.on('refuse', () => this.ui(V.block(false), 0, 0.35)),
        page.events.on('deal', () => {
          if (page === book) this.ui(V.coins(5));
          this.ui(V.take, 0.12, 0.8);
        }),
      );
    }
    if (!roam) return;
    this.offs.push(
      roam.events.on('take', () => this.ui(V.take, 0, 0.9)),
      roam.events.on('line', () => this.ui(V.tick, 0, 0.6)),
      roam.events.on('leave', () => this.ui(V.page, 0, 0.7)),
      roam.events.on('spark', () => {
        const { fire } = roam.place;
        if (fire) this.at(fire.x, 60, fire.z, V.blaze, 1.2);
        this.ui(V.horn, 3.2, 0.8);
      }),
      roam.events.on('lit', () => {
        this.ui(V.drum(0.55, 1.4));
        this.ui(V.horn, 0.6);
        this.ui(V.won, 2.2);
      }),
      roam.events.on('work', ({ work, at }) => {
        if (work.kind === 'ring') {
          this.at(work.x, at + 1.9, work.z, V.bell, 1.5, 0.42);
          this.duck(0.35, 5);
        } else this.at(work.x, at + 1, work.z, work.kind === 'burn' ? V.blaze : V.unlock, 1.2);
        if (work.camp !== undefined) this.ui(V.horn, work.kind === 'ring' ? 2.4 : 0.9, 0.7);
      }),
      roam.events.on('soon', ({ work, at }) => this.at(work.x, at + 1.4, work.z, work.kind === 'ring' ? V.hum : V.thud(0.7), 0.8)),
      roam.events.on('chest', ({ chest, opens }) => {
        this.at(chest.x, chest.y + 0.4, chest.z, V.lid(opens ? RANKS.indexOf(chest.def.rarity) : -1), 1.1);
      }),
      roam.events.on('seal', ({ strokes }) => {
        this.ui(V.drum(0.4, 0.5), 0.08, 0.8);
        for (let i = 0; i < strokes; i++) this.ui(V.tick, 0.26 + i * 0.16, 0.7);
        if (strokes === 4) this.ui(V.won, 0.9, 0.5);
      }),
      roam.events.on('coins', ({ n }) => this.ui(V.coins(Math.min(9, 2 + n / 8)), 0.35, 0.7)),
    );
  }

  private luck(p: number): boolean {
    return !!this.ctx && this.kit.rng.next() < p;
  }

  /** A sound that comes from somewhere: quieter far away, and from its own side. */
  at(x: number, y: number, z: number, voice: V.Voice, level = 1, delay = 0): void {
    if (!this.ctx || !this.camera) return;
    const p = this.camera.position;
    const [dx, dy, dz] = [x - p.x, y - p.y, z - p.z];
    const d = Math.hypot(dx, dy, dz);
    const loud = (level * 4.2) / (4.2 + Math.max(0, d - 3) * 1.15);
    if (!(loud >= 0.02) || !this.room(loud)) return;
    const e = this.camera.matrixWorld.elements;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = d > 0.1 ? Math.max(-0.8, Math.min(0.8, ((dx * e[0]! + dy * e[1]! + dz * e[2]!) / d) * 0.9)) : 0;
    this.ring(voice, loud, delay, pan);
  }
  private from(f: Fighter, voice: V.Voice, level = 1, delay = 0): void {
    this.at(f.x, f.mover.y + 1.1, f.z, voice, level, delay);
  }
  ui(voice: V.Voice, delay = 0, level = 0.8): void {
    if (this.room(level)) this.ring(voice, level, delay);
  }

  /** Whether one more may be heard. In a crowd the faint ones are left out and the oldest makes room. */
  private room(loud: number): boolean {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    this.sweep(this.ctx.currentTime);
    if (this.ringing.length >= CROWD.few && loud < CROWD.faint) return false;
    if (this.ringing.length >= CROWD.most) this.hush(this.ringing[0]!, this.ctx.currentTime);
    return true;
  }
  private ring(voice: V.Voice, loud: number, delay: number, last?: AudioNode): void {
    const { ctx, kit } = this;
    const gain = ctx!.createGain();
    gain.gain.value = loud;
    (last ? gain.connect(last) : gain).connect(this.buses.effects);
    kit.until = 0;
    voice(kit, gain, ctx!.currentTime + 0.002 + delay);
    this.ringing.push({ nodes: last ? [gain, last] : [gain], gain, until: kit.until });
  }
  /** Fades one out at once. */
  private hush(r: { gain: GainNode; until: number }, now: number): void {
    r.gain.gain.setTargetAtTime(0, now, 0.012);
    r.until = Math.min(r.until, now + 0.06);
    this.ringing.push(this.ringing.shift()!);
  }
  /** Takes away what has ended, so nothing piles up in a long evening. */
  private sweep(now: number): void {
    this.ringing = this.ringing.filter((r) => {
      if (r.until > now) return true;
      for (const n of r.nodes) n.disconnect();
      return false;
    });
  }

  /** The music steps back for a moment, so one sound can ring. */
  private duck(to: number, seconds: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const n of ['music', 'ambience'] as const) {
      this.buses[n].gain.cancelScheduledValues(t);
      this.buses[n].gain.setTargetAtTime(this.levels[n] * to, t, 0.02);
      this.buses[n].gain.setTargetAtTime(this.levels[n], t + seconds * 0.4, seconds * 0.35);
    }
  }

  /** How loud everything is from now on. */
  mix(levels: Levels, on: boolean): void {
    this.levels = levels;
    this.muted = !on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.85 : 0, t, 0.05);
    for (const n of ['music', 'effects', 'ambience'] as const) {
      // The end of a bell must not bring back how loud it was before.
      this.buses[n].gain.cancelScheduledValues(t);
      this.buses[n].gain.setTargetAtTime(levels[n], t, 0.05);
    }
  }

  /** Once per simulation step: feet, hands and falls. */
  step(): void {
    const { play } = this;
    if (!play || !this.ctx) return;
    if (this.quiet > 0) this.quiet--;
    const { world, fight } = play;
    for (const f of fight.fighters) {
      if (f.away) continue;
      const m = f.mover;
      let w = this.was.get(f);
      if (!w) this.was.set(f, (w = { hand: m.hand, mode: m.mode, act: 0, held: null }));
      const wet = (world.water?.levelAt(m.x, m.z) ?? -1e4) > m.y + 0.03;
      if (!f.pause) {
        const { grass } = m.speed > 0.2 ? world.def.terrain.splat(m.x, m.z) : { grass: 0 };
        const on: V.Footing = wet ? 'water' : m.y > world.terrain.height(m.x, m.z) + 0.12 ? 'stone' : grass > 0.5 ? 'grass' : 'earth';
        const hush = m.crouched ? 0.22 : 1;
        for (const s of (f.figure as Actor).animator.landed) this.at(s.x, s.y, s.z, V.step(on, s.force * hush), (f.team ? 0.75 : 0.6) * (on === 'water' ? 2 : 1));
        if (m.impact > 2) this.from(f, V.land(Math.min(1, m.impact / 9)));
      }
      if (m.mode !== w.mode && (m.mode === 'dodge' || m.mode === 'roll')) this.from(f, V.dash, 0.8);
      const held = m.grip?.hold ?? null;
      if (held && held !== w.held) this.from(f, V.grab, 0.7);
      else if (m.mode === 'climb' && w.mode !== 'climb') this.from(f, V.grab, 0.45);
      w.held = held;
      if (m.hand !== w.hand) {
        if (m.hand === 'draw') this.from(f, V.draw(f.arms), f.team ? 0.6 : 0.8);
        else if (m.hand === 'sheathe') this.from(f, V.sheathe, 0.8);
      }
      w.mode = m.mode;
      w.hand = m.hand;
    }
  }

  /** Once per picture. */
  update(camera: THREE.PerspectiveCamera): void {
    this.camera = camera;
    if (this.ctx) this.tend(this.ctx);
    const { play, ctx } = this;
    if (!play || !ctx || ctx.state !== 'running') return;
    const { world, fight, bout } = play;
    const now = ctx.currentTime;
    if (now - this.heard < 0.06) return;
    this.heard = now;
    this.sweep(now);
    const p = fight.player;
    const watched = fight.fighters.some((f) => f.team === 1 && !f.dead && !f.away && !f.aware && (f.notice > 0.2 || p.reach(f) < 14));
    this.music.stage = bout.boss?.stage ?? 0;
    this.music.tension = bout.phase === 'firstCut' ? 'silent' : bout.phase === 'lost' ? 'after' : bout.boss ? 'boss' : bout.phase === 'fight' && fight.hunters().length ? 'fight' : bout.phase === 'coming' || watched ? 'watched' : 'calm';
    this.music.update(now);
    const c = camera.position;
    let river = 0;
    let sea = 0;
    const { water } = world.def;
    if (water?.river) {
      let d = 1e3;
      for (const r of water.river) d = Math.min(d, Math.hypot(r.x - c.x, r.z - c.z) - r.w);
      river = 1 - smooth(0, 26, d);
    }
    // Falling water carries further than a brook.
    for (const f of world.def.falls ?? []) river = Math.max(river, 1 - smooth(3, 34, Math.hypot(f.x - c.x, f.z - c.z)));
    if (water?.level !== undefined) sea = 1 - smooth(1, 26, world.terrain.height(c.x, c.z) - water.level);
    let fire = 0;
    if (world.burning) for (const f of world.fireSpots) fire = Math.max(fire, Math.min(1, 0.35 + f.radius) * (1 - smooth(1, 12 + f.height * 4, Math.hypot(f.x - c.x, f.y - c.y, f.z - c.z))));
    this.ambience.update(now, {
      gust: world.wind.gustAt(c.x, c.z), river, sea, fire, rain: world.weather.wet, night: world.def.mood === 'moon' || world.def.mood === 'night' ? 1 : 0,
      leaves: world.def.trees ? 1 : 0.4, hush: bout.hush,
    });
    this.wet.gain.setTargetAtTime(0.34 + 0.3 * bout.hush, now, 0.2);
  }
}
