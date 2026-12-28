import * as THREE from 'three';
import { Pilot } from '../actors/pilot';
import { setVeil } from '../actors/shed';
import { CameraRig } from '../camera/rig';
import { clamp } from '../core/math';
import type { Input } from '../core/input';
import type { TextGrid } from '../ui/textgrid';
import type { World } from '../world/scene';

const HELP: [string, string, string][] = [
  ['W A S D', 'left stick', 'move'], ['mouse', 'right stick', 'look'], ['Shift', 'L3', 'run'], ['Space', 'A', 'dodge, twice to roll'], ['Shift+Space', 'L3 + A', 'jump'],
  ['E', 'B', 'climb a ledge'], ['C', 'hold B', 'crouch'], ['1', 'up', 'draw, sheathe'], ['wheel', 'RB + pad', 'change guard'], ['right mouse', 'LB', 'block'], ['middle, Tab', 'R3, flick', 'lock on, switch'],
];

/** One place being played: hands, Toma and the camera behind him. */
export class Play {
  readonly rig: CameraRig;
  readonly pilot: Pilot;
  help = true;
  private readonly at = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private dirty = true;
  private shown = '';
  private frames = 0;
  private spent = 0;
  private fps = 0;

  constructor(readonly world: World, readonly input: Input, private readonly text: TextGrid) {
    const me = world.player;
    this.pilot = new Pilot(input, me, () => world.actors.slice(1));
    me.command = this.pilot;
    this.rig = new CameraRig(world.solids);
    me.seen(1, this.at);
    this.rig.reset({ at: this.at, heading: me.heading, speed: 0 });
  }

  step(dt: number): void {
    this.input.poll(dt);
    this.pilot.step(this.rig.yaw);
    this.world.step(dt);
  }

  view(dt: number, alpha: number): THREE.PerspectiveCamera {
    const { rig, world, pilot } = this;
    const me = world.player;
    const m = me.mover;
    me.seen(alpha, this.at);
    const look = this.input.takeLook();
    rig.turn(look.x, look.y);
    const near = world.actors.filter((a) => a !== me && a.position.distanceTo(me.position) < 9).length;
    rig.mode = pilot.target ? (near > 2 ? 'group' : 'duel') : m.crouched ? 'stealth' : m.running && m.speed > 3 ? 'run' : 'explore';
    const target = pilot.target ? pilot.target.seen(alpha, this.aim) : null;
    rig.update(dt, { at: this.at, heading: m.heading, speed: m.speed }, target);
    const d = rig.camera.position.distanceTo(this.at);
    setVeil(this.at.x, this.at.y + (m.crouched ? 0.75 : 1.15), this.at.z, clamp(d * 0.2, 0.3, 0.75));
    return rig.camera;
  }

  toggleHelp(): void {
    this.help = !this.help;
    this.dirty = true;
  }

  hud(dt: number): void {
    this.frames++;
    this.spent += dt;
    if (this.spent >= 0.5) {
      this.fps = Math.round(this.frames / this.spent);
      this.frames = this.spent = 0;
    }
    const { input, text, world } = this;
    const m = world.player.mover;
    const shadow = Math.round(world.player.loss.value * 100);
    const state = [this.help, input.device, input.locked, m.drawn ? m.guard : '', !!this.pilot.target, shadow, this.fps].join();
    if (state === this.shown && !this.dirty) return;
    this.shown = state;
    this.dirty = false;
    text.clear();
    if (m.drawn) text.write(4, text.rows - 6, ` ${m.guard} guard `, 'paper');
    if (!input.locked && input.device === 'keys') {
      const line = ' click to look with the mouse ';
      text.write(Math.round(text.cols / 2 - line.length), text.rows - 14, line, 'gold');
    }
    if (!this.help) return;
    text.write(4, 3, ` ${world.def.title} `, 'paper');
    HELP.forEach(([keys, pad, what], i) => {
      text.write(4, 6 + i * 2, ` ${(input.device === 'pad' ? pad : keys).padEnd(12)}`, 'gold');
      text.write(30, 6 + i * 2, `${what} `);
    });
    const row = 7 + HELP.length * 2;
    text.write(4, row, ` ${'[  ]'.padEnd(12)}`, 'gold');
    text.write(30, row, 'other places ');
    text.write(4, row + 2, ` ${'-  ='.padEnd(12)}`, 'gold');
    text.write(30, row + 2, `shadow ${shadow} `);
    text.write(4, row + 4, ` ${'H'.padEnd(12)}`, 'gold');
    text.write(30, row + 4, 'hide this ');
    text.write(text.cols - 20, 3, ` ${String(this.fps).padStart(3)} fps `, 'dim');
  }
}
