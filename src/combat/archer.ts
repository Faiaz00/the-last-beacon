import * as THREE from 'three';
import type { Archery } from '../actors/poses';
import { wrap } from '../actors/mover';
import { Extra } from '../actors/skeleton';
import { BOW, SHOTS, type ShotName } from '../content/bow';
import { clamp, lerp } from '../core/math';
import { Arrows } from './arrows';
import type { Fighter } from './fighter';

const UP = new THREE.Vector3(0, 1, 0);

/** What Toma does with the bow while his feet do what they like: raise, pull, look along the arrow, let go. */
export class Archer {
  readonly view: Archery = { up: 0, pull: 0, load: 1, pitch: 0 };
  /** Holding the bow up and looking past it. */
  aiming = false;
  /** Pulling, or about to as soon as an arrow is on the string. */
  drawing = false;
  /** Where the arrow should go, and who stands there. */
  readonly point = new THREE.Vector3();
  mark: Fighter | null = null;
  /** Something stands between the bow and him. */
  covered = false;
  private drawn = 0;
  private rest = 0;
  /** Something broke the pull while his fingers stayed on the string. */
  private again = false;

  constructor(private readonly me: Fighter) {}

  /** The bow is up, so he walks slowly and keeps his face to the target. */
  get busy(): boolean {
    return this.aiming;
  }
  /** The eyes stay where they are through a jolt, as long as his fingers have not let go. */
  get steady(): boolean {
    const { me } = this;
    const { mode } = me.mover;
    return this.aiming || (!me.dead && me.arms === 'bow' && me.mover.drawn && me.act?.kind !== 'attack' && mode !== 'hang' && mode !== 'climb' && (this.again || (!!me.act && me.input.block)));
  }
  get face(): { x: number; z: number } | null {
    return this.busy ? { x: this.point.x, z: this.point.z } : null;
  }
  /** 0 to 1. */
  get pull(): number {
    return this.drawn;
  }

  press(): void {
    const { me } = this;
    if (!me.pack!.arrows) return me.fight.events.emit('empty', { who: me });
    if (!this.drawing) this.drawn = 0;
    this.drawing = true;
  }

  /** Something else has his attention: the string goes back slowly, and the arrow stays on it. */
  relax(): void {
    this.again ||= this.drawing;
    this.drawing = this.aiming = false;
    this.rest = this.drawn = 0;
  }

  step(): void {
    const { me, view } = this;
    const m = me.mover;
    const has = me.arms === 'bow';
    me.figure.animator.bow = has ? view : null;
    const able = has && m.drawn && m.hand === 'none' && !me.act && !me.dead && !me.bound && (m.mode === 'ground' || m.mode === 'air' || m.mode === 'land');
    if (has && view.load < 1 && me.pack!.arrows > 0 && (able || me.act)) view.load = Math.min(1, view.load + 1 / BOW.load);
    if (!able) {
      this.again = has && (this.again || this.drawing) && !!me.input.held?.('light');
      this.drawing = this.aiming = false;
      this.rest = this.drawn = 0;
      view.up = Math.max(0, view.up - 0.12);
      view.pull = Math.max(0, view.pull - 0.1);
      if (me.act?.move?.shoot) this.look();
      return;
    }
    if (this.again && me.input.held?.('light') && me.pack!.arrows) this.press();
    this.again = false;
    // Every shot is aimed by hand, with the right button or by pulling the string.
    if (this.rest > 0) this.rest--;
    this.aiming = me.input.block || this.drawing || this.rest > 0;
    if (this.busy) this.look();
    view.up = clamp(view.up + (this.busy ? 0.095 : -0.05), 0, 1);
    if (this.drawing && view.load >= 1 && view.up > 0.55) {
      const before = this.drawn;
      this.drawn = Math.min(1, this.drawn + 1 / BOW.draw);
      if (before < 1 && this.drawn === 1) me.fight.events.emit('full', { who: me });
      if (!me.input.held?.('light') && this.drawn >= BOW.least && view.up > 0.9) this.loose();
    }
    const want = this.drawing ? 1 - (1 - this.drawn) ** 1.7 : 0;
    // The string snaps back at once.
    view.pull = want >= view.pull ? want : Math.max(want, view.pull - 0.34);
  }

  /** The line of his eyes, or straight ahead when nobody says where they look. */
  private sight(): { o: THREE.Vector3; d: THREE.Vector3 } {
    const { me } = this;
    const s = me.input.sight;
    if (s) return { o: new THREE.Vector3(s.x, s.y, s.z), d: new THREE.Vector3(s.dx, s.dy, s.dz) };
    const h = me.mover.heading;
    return { o: Arrows.chest(me), d: new THREE.Vector3(Math.sin(h), 0, Math.cos(h)) };
  }

  private look(): void {
    const { me, view, point } = this;
    const { fight } = me;
    const { o, d } = this.sight();
    const chest = Arrows.chest(me);
    // Nothing between the camera and him counts.
    const seen = fight.arrows.cast(me, o, d, Math.max(0, chest.clone().sub(o).dot(d)) + 0.45);
    this.mark = seen.who;
    point.copy(seen.at);
    this.covered = !!this.mark && fight.place.free(this.origin, point) < 1;
    const flat = Math.hypot(point.x - chest.x, point.z - chest.z);
    // Right in front of a wall the arrow still goes where he looks.
    if (flat < 1.1 && !this.mark) point.copy(chest).addScaledVector(d, 12);
    const eye = me.mover.y + (me.mover.crouched ? 1.13 : 1.4);
    const pitch = Math.atan2(point.y - eye, Math.max(0.6, Math.hypot(point.x - chest.x, point.z - chest.z)));
    view.pitch += (clamp(pitch, -1.1, 1.1) - view.pitch) * 0.35;
  }

  /** From where an arrow leaves. Never through the wall he leans against. */
  private get origin(): THREE.Vector3 {
    const { me } = this;
    const bow = new THREE.Vector3().setFromMatrixPosition(me.figure.skeleton.frames[Extra.bow]!);
    const chest = Arrows.chest(me);
    return me.fight.place.free(chest, bow) < 1 ? chest : bow;
  }

  private loose(): void {
    const { me } = this;
    const shot = SHOTS.arrow;
    const from = this.origin;
    const speed = lerp(shot.speed[0], shot.speed[1], this.drawn);
    // He looks along the arrow for a full pull. With less it is slower and comes down short.
    me.fight.arrows.loose(me, 'arrow', from, Arrows.toward(from, this.point, shot.speed[1], shot.drop).setLength(speed), { pull: this.drawn, harm: me.power });
    me.pack!.arrows--;
    this.view.load = 0;
    this.rest = BOW.rest;
    this.drawing = false;
    this.drawn = 0;
  }

  /** A skill of the string. */
  volley(kind: ShotName): void {
    const { me } = this;
    const { arrows, place } = me.fight;
    const shot = SHOTS[kind];
    const from = this.origin;
    if (kind === 'rain') {
      const at = this.mark ? new THREE.Vector3(this.mark.x, this.mark.mover.y, this.mark.z) : this.point.clone();
      const away = Math.hypot(at.x - me.x, at.z - me.z);
      if (away > BOW.far) {
        at.set(me.x + ((at.x - me.x) / away) * 16, 0, me.z + ((at.z - me.z) / away) * 16);
        at.y = place.height(at.x, at.z);
      }
      return arrows.rain(me, at);
    }
    const v = Arrows.toward(from, this.point, shot.speed[1], shot.drop);
    for (const by of kind === 'goose' ? [-0.075, 0, 0.075] : [0]) arrows.loose(me, kind, from, v.clone().applyAxisAngle(UP, by), { harm: me.power });
  }

  /** Which way he should stand while a skill of the bow winds up. */
  get heading(): number {
    return wrap(Math.atan2(this.point.x - this.me.x, this.point.z - this.me.z));
  }
}
