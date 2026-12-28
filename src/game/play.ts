import * as THREE from 'three';
import type { Actor } from '../actors/actor';
import { Pilot } from '../actors/pilot';
import { setVeil } from '../actors/shed';
import { CameraRig } from '../camera/rig';
import type { Bout } from '../combat/bout';
import type { Fight } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import { ARMS } from '../content/weapons';
import { clamp, damp, smooth } from '../core/math';
import type { Input } from '../core/input';
import type { Pipeline } from '../render/pipeline';
import { Hud } from '../ui/hud';
import { Scroll } from '../ui/scroll';
import { Wheel } from '../ui/wheel';
import type { World } from '../world/scene';
import { Effects } from './effects';
import type { Journey } from './journey';
import { Roam } from './roam';
import { FINAL } from '../content/ending';
import type { Place, PlaceId } from '../content/places';

const HELP: [string, string, string][] = [
  ['W A S D', 'left stick', 'move'], ['mouse', 'right stick', 'look'], ['Shift', 'L3', 'run, costs breath'], ['Space', 'A', 'jump'], ['Q', 'LT', 'dash, twice to roll'],
  ['left mouse', 'X', 'attack'], ['F', 'Y', 'heavy attack, hold to charge'], ['right mouse', 'LB', 'block, tap in time to parry'], ['mouse wheel', 'RB + pad', 'sword guard'],
  ['middle, T', 'R3, flick', 'lock on, next enemy'], ['1 2 3, Tab', 'pad, RT', 'weapons, weapon wheel'], ['Z X V', 'RB + XYB', 'skills, cost resolve'],
  ['R', 'RB + A', 'eat or heal'], ['C', 'hold B', 'crouch and creep'], ['E', 'B', 'climb, take, speak, call out'], ['M', 'View', 'map'], ['N', '', 'sound on or off'],
];

/** One place being played: hands, Toma, his enemies, the camera and what is written on screen. */
export class Play {
  readonly rig: CameraRig;
  readonly pilot: Pilot;
  readonly fight: Fight;
  readonly bout: Bout;
  readonly effects: Effects;
  readonly hud: Hud;
  readonly wheel = new Wheel();
  /** Only in places that belong to the island. */
  readonly roam: Roam | null = null;
  readonly scroll = new Scroll();
  /** Where he is going, and how he gets there. */
  goal: { to: PlaceId; from: PlaceId | null } | null = null;
  private refused: string | null = null;
  /** An unlit hill is seen with eyes that are used to the dark. */
  private night = 1;
  private stick = false;
  private sure = false;
  /** He wants to begin again. */
  restart = false;
  /** Seconds since the beacon caught. */
  private since = -1;
  help = true;
  /** 0 dark, 1 fully lit. Used when arriving, leaving and falling. */
  light = 0;
  dark = false;
  /** Paused for the map. */
  still = false;
  private readonly at = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly base: { exposure: number; saturation: number };
  private hurt = 0;
  private frames = 0;
  private spent = 0;
  private fps = 0;

  constructor(readonly world: World, readonly input: Input, private readonly pipe: Pipeline, readonly journey: Journey | null = null, place: Place | null = null) {
    if (!world.fight || !world.bout) throw new Error('This place was not opened to be played');
    this.fight = world.fight;
    this.bout = world.bout;
    const me = world.player;
    this.pilot = new Pilot(input, me, () => this.alive());
    this.fight.player.input = this.pilot;
    this.rig = new CameraRig(world.solids);
    this.effects = new Effects(world, this.fight, this.rig, pipe.glyphs.big);
    this.hud = new Hud(pipe.text, world, this.fight, this.bout, input);
    const { exposure, saturation } = pipe.look;
    this.base = { exposure: exposure.value, saturation: saturation.value };
    this.fight.events.on('blow', (b) => {
      if (b.to.team === 0 && b.outcome === 'hit') this.hurt = 1;
    });
    this.bout.events.on('again', () => {
      this.pilot.target = null;
      if (journey?.bag) this.fight.player.pack!.restore(journey.bag);
      this.look();
    });
    if (journey && place) {
      if (place.fire && !journey.lit) this.night = 1.55;
      const roam = (this.roam = new Roam(place, world, this.fight, this.bout, journey, this.hud, this.effects.bursts));
      this.hud.signs = () => roam.signs();
      roam.events.on('leave', ({ exit }) => this.go(exit.to, place.id));
      roam.events.on('lit', () => {
        this.since = 0;
      });
    }
    this.look();
  }

  /** The view closes, and the next place opens behind it. */
  private go(to: PlaceId, from: PlaceId | null): void {
    this.goal = { to, from };
    this.dark = true;
  }

  /** Puts the camera straight behind him. */
  look(): void {
    const me = this.world.player;
    this.at.set(me.mover.x, me.mover.y, me.mover.z);
    this.rig.mode = 'explore';
    this.rig.reset({ at: this.at, heading: me.heading, speed: 0 });
  }

  private alive(): Actor[] {
    return this.fight.fighters.filter((f) => f.team === 1 && !f.dead && !f.away).map((f) => f.figure as Actor);
  }
  get target(): Fighter | null {
    return this.pilot.target ? this.world.fighters.get(this.pilot.target) ?? null : null;
  }

  /** How fast the world runs right now. */
  get rate(): number {
    return this.still ? 0 : this.wheel.open ? 0.12 : this.fight.rate;
  }

  step(dt: number): void {
    const { input, pilot, fight, bout, wheel, world } = this;
    input.poll(dt);
    const me = fight.player;
    pilot.step(this.rig.yaw);
    pilot.carryOn(this.rig.yaw);
    if (bout.phase === 'lost') {
      pilot.target = null;
      if (bout.frame > 120 && input.presses.take('interact')) bout.again();
    }
    me.target = this.target;
    if (this.roam && !bout.mayCall && input.presses.waiting('interact') && this.roam.use()) input.presses.take('interact');
    if (input.presses.take('map') && this.roam && !this.goal && !wheel.open) this.unroll();
    if (bout.phase === 'firstCut' && bout.rival) pilot.target = bout.rival.figure as Actor;
    if (wheel.open !== (input.held('wheel') && !me.dead)) {
      if (!wheel.open) wheel.begin();
      else {
        const c = wheel.end();
        if (c && 'arms' in c) {
          if (c.arms !== me.arms || !me.mover.drawn) input.presses.press((['weapon1', 'weapon2', 'weapon3'] as const)[ARMS.indexOf(c.arms)]!);
        } else if (c) {
          me.pack!.item = c.item;
          if (me.pack!.items[c.item]) this.hud.toast('press R to use it', 'dim');
        }
      }
    }
    this.world.step(dt);
    this.effects.step();
    this.roam?.step(dt);
    if (this.journey) world.player.loss.value = this.journey.loss;
    if (this.since >= 0) this.since += dt;
    this.hud.prompt = this.prompts();
  }

  /** What the E key or a quiet blow would do here and now. */
  private prompts(): Hud['prompt'] {
    const { fight, bout, input } = this;
    const me = fight.player;
    const pad = input.device === 'pad';
    const other = this.roam?.prompt;
    if (this.roam?.talking && other) return { key: pad ? 'B' : 'E', text: other };
    if (me.dead || me.act || bout.phase === 'firstCut') return null;
    if (bout.mayCall) return { key: pad ? 'B' : 'E', text: 'call him out' };
    const quiet = fight.foes(me).find((o) => !o.aware && me.reach(o) < 2.6 && Math.abs(Math.sin((me.bearing(o) - me.mover.heading) / 2)) < 0.68);
    if (quiet) return { key: pad ? 'X' : 'left mouse', text: 'strike from the shadow' };
    const weak = fight.foes(me).find((o) => o.broken && me.reach(o) < 2.6 && o.act?.name !== 'spent');
    if (weak) return { key: pad ? 'X' : 'left mouse', text: weak.kind.phases ? 'a great blow' : 'end it' };
    if (other) return { key: pad ? 'B' : 'E', text: other };
    return null;
  }

  private unroll(): void {
    const calm = this.fight.hunters().length === 0 && this.bout.phase !== 'firstCut';
    if (!calm) return this.hud.toast('not while they are after him', 'red');
    this.refused = null;
    this.sure = false;
    this.still = true;
    this.scroll.begin(this.roam!.place.id);
    this.hud.quiet = true;
  }

  private fold(): void {
    this.still = false;
    this.scroll.close();
  }

  /** On the map, twice in a row forgets everything. */
  forget(): void {
    if (!this.scroll.open) return;
    if (this.sure) this.restart = true;
    this.sure = true;
    this.refused = 'Backspace again forgets everything he did. any other key keeps it';
  }

  /** The hands while the world stands still for the map. */
  private read(dt: number): void {
    const { input, scroll, roam, journey } = this;
    input.poll(dt);
    const p = input.presses;
    const { x, y } = input.move;
    const pushed = Math.hypot(x, y) > 0.6;
    if (pushed && !this.stick) {
      this.refused = null;
      this.sure = false;
      scroll.move(Math.abs(x) >= Math.abs(y) ? Math.sign(x) : 0, Math.abs(y) > Math.abs(x) ? -Math.sign(y) : 0);
    }
    this.stick = pushed;
    if (p.take('map') || p.take('crouch') || p.take('wheel')) {
      this.fold();
    } else if (p.take('interact')) {
      const to = scroll.picked;
      if (to === roam!.place.id) this.fold();
      else if (!journey!.visited.has(to)) this.refused = 'he has never been there. the paths have to be walked first';
      else {
        roam!.keep();
        this.fold();
        this.go(to, null);
      }
    }
    for (const a of ['light', 'heavy', 'jump', 'dodge', 'lock', 'heal'] as const) p.take(a);
  }

  view(dt: number, alpha: number): THREE.PerspectiveCamera {
    const { rig, world, pilot, bout, fight } = this;
    const me = world.player;
    const m = me.mover;
    me.seen(alpha, this.at);
    const look = this.input.takeLook();
    if (this.still && this.scroll.open) this.read(dt);
    if (this.wheel.open) this.wheel.push(look.x, look.y);
    else if (!this.still) rig.turn(look.x, look.y);
    const act = fight.player.act;
    const near = fight.hunters().filter((f) => fight.player.reach(f) < 9).length;
    rig.mode = this.since > 1.5 ? 'beacon' : this.roam?.talking ? 'talk' : act?.name === 'finisher' || act?.name === 'firstCut' ? 'finish' : bout.phase === 'firstCut' ? 'firstCut' : pilot.target ? (near > 1 || bout.boss ? 'group' : 'duel') : m.crouched ? 'stealth' : m.running && m.speed > 3 ? 'run' : near > 1 ? 'group' : 'explore';
    const other = this.roam?.partner ?? pilot.target ?? (act?.name === 'finisher' ? (act.target!.figure as Actor) : null);
    const target = other ? other.seen(alpha, this.aim) : null;
    rig.update(dt, { at: this.at, heading: m.heading, speed: m.speed }, target);
    const d = rig.camera.position.distanceTo(this.at);
    setVeil(this.at.x, this.at.y + (m.crouched ? 0.75 : 1.15), this.at.z, clamp(d * 0.2, 0.3, 0.75));
    // The picture itself reacts: a hit drains it, falling darkens it.
    const L = this.pipe.look;
    const lost = bout.phase === 'lost' ? smooth(20, 110, bout.frame) : 0;
    this.light = damp(this.light, this.dark ? 0 : 1, this.dark ? 7 : 2.6, dt);
    this.hurt = Math.max(0, this.hurt - dt * 3.2);
    const weak = 1 - smooth(0.1, 0.35, fight.player.health / fight.player.kind.health);
    if (this.journey?.lit) this.night = damp(this.night, 1, 0.9, dt);
    L.exposure.value = this.base.exposure * this.night * this.light * (1 - 0.72 * lost) * (1 - 0.28 * this.hurt);
    L.saturation.value = this.base.saturation * (1 - 0.8 * lost) * (1 - 0.3 * weak) * (1 - 0.35 * this.hurt) * (1 - 0.25 * bout.hush);
    return rig.camera;
  }

  toggleHelp(): void {
    this.help = !this.help;
  }

  write(dt: number): void {
    this.frames++;
    this.spent += dt;
    if (this.spent >= 0.5) {
      this.fps = Math.round(this.frames / this.spent);
      this.frames = this.spent = 0;
    }
    const { input } = this;
    const { text } = this.pipe;
    text.clear();
    if (this.scroll.open) {
      this.scroll.draw(text, dt, this.journey!, { place: this.roam!.place.id, heading: this.world.player.heading }, this.refused, input.device === 'pad');
      return;
    }
    if (this.dark) return;
    if (this.since >= 0) {
      this.ending();
      return;
    }
    this.hud.quiet = this.wheel.open;
    this.hud.draw(dt, this.rig.camera, this.target);
    if (this.wheel.open) this.wheel.draw(text, dt, this.fight.player.arms, this.fight.player.pack!);
    if (!input.locked && input.device === 'keys') {
      const line = ' click to look with the mouse ';
      text.write(Math.round(text.cols / 2 - line.length), text.rows - 14, line, 'gold');
    }
    if (!this.help) {
      text.write(4, 3, ' H  keys ', 'dim', 2, 0.4);
      return;
    }
    HELP.forEach(([keys, pad, what], i) => {
      text.write(4, 3 + i * 2, ` ${(input.device === 'pad' ? pad : keys).padEnd(12)}`, 'gold');
      text.write(30, 3 + i * 2, `${what} `);
    });
    text.write(4, 5 + HELP.length * 2, ` H  hide this `, 'dim');
    text.write(text.cols - 20, 3, ` ${String(this.fps).padStart(3)} fps `, 'dim');
  }

  /** The fire has caught. What it was for is told in a few lines, and then he may go on walking. */
  private ending(): void {
    const { text } = this.pipe;
    const { since } = this;
    for (const l of FINAL) {
      if (since < l.from || since >= l.to) continue;
      const line = ` ${l.text(this.journey!.boats)} `;
      const size = l.size ?? 2;
      text.write(Math.round(text.cols / 2 - (line.length * size) / 2), l.row, line, l.color ?? 'paper', size, 0.62);
    }
    if (since > FINAL[FINAL.length - 1]!.to) this.since = -1;
  }
  get ended(): boolean {
    return this.since >= 0;
  }

  dispose(): void {
    this.roam?.dispose();
    this.effects.dispose();
    this.pipe.look.exposure.value = this.base.exposure;
    this.pipe.look.saturation.value = this.base.saturation;
    this.world.dispose();
  }
}
