import * as THREE from 'three';
import { MeshBuilder } from '../actors/builder';
import { bellBeam, bellBody, CAGE, cageDoor } from '../content/details';
import { smooth, TAU } from '../core/math';
import { surfaceMaterials } from '../materials/surface';
import type { DrawList } from '../render/drawlist';
import type { Solid, Solids } from './solids';

/** Where something waits to be done in a place, and whether it has been. */
export interface WorkSpot {
  kind: 'free' | 'burn' | 'ring';
  x: number;
  z: number;
  turn: number;
  done: boolean;
}
/** Size of the great bell. */
export const BELL = 1.25;
const HOOK = 3.05 * BELL;
/** Seconds the beam needs to reach the bell. */
const REACH = 0.42;
const OPEN = 1.95;

/** The parts of these things that move: doors on hinges, a bell on its hook and the beam that strikes it. */
export class Works {
  readonly done: boolean[];
  /** Seconds since each was done. */
  private readonly since: number[];
  private readonly parts: ((t: number) => void)[] = [];
  private readonly doors: (Solid | null)[];

  constructor(spots: readonly WorkSpot[], height: (x: number, z: number) => number, private readonly solids: Solids, list: DrawList) {
    this.done = spots.map((s) => s.done);
    this.since = spots.map((s) => (s.done ? 60 : -1));
    this.doors = spots.map(() => null);
    const mesh = (build: (b: MeshBuilder) => void): THREE.Mesh => {
      const b = new MeshBuilder();
      build(b);
      const m = new THREE.Mesh(b.build());
      m.frustumCulled = false;
      m.rotation.order = 'YXZ';
      list.add({ mesh: m, ...surfaceMaterials({ doubleSided: true }), lamps: false });
      return m;
    };
    spots.forEach((s, i) => {
      const y = height(s.x, s.z);
      const [c, n] = [Math.cos(s.turn), Math.sin(s.turn)];
      if (s.kind === 'free') {
        const door = mesh(cageDoor);
        door.position.set(s.x + c * CAGE - n * CAGE, y, s.z - n * CAGE - c * CAGE);
        this.parts[i] = (t) => {
          // It flies open, and swings back a little.
          const k = t < 0 ? 0 : smooth(0, 0.55, t) + 0.09 * Math.sin(t * 7) * Math.exp(-t * 2.2);
          door.rotation.y = s.turn + OPEN * k;
          door.updateMatrixWorld();
        };
        if (!s.done) solids.add((this.doors[i] = { kind: 'box', x: s.x + c * CAGE, z: s.z - n * CAGE, turn: s.turn, hx: 0.06, hz: CAGE, y0: y, y1: y + 1.8, thin: true }));
      } else if (s.kind === 'ring') {
        const bell = mesh((b) => bellBody(b, BELL, HOOK));
        const beam = mesh((b) => bellBeam(b, BELL));
        bell.position.set(s.x, y + HOOK, s.z);
        this.parts[i] = (t) => {
          // Wind moves it a hair at any time. The blow moves it for a minute.
          const hit = Math.max(0, t - REACH);
          bell.rotation.set(0.012 * Math.sin(this.time * 0.9), s.turn, (t < REACH ? 0 : -0.16 * Math.sin((hit * TAU) / 2.6) * Math.exp(-hit / 9)) + 0.01 * Math.sin(this.time * 1.3));
          const back = t < 0 ? 0.03 * Math.sin(this.time * 1.1) : t < REACH ? 0.55 * Math.sin((t / REACH) * Math.PI * 0.5) * (1 - t / REACH) - 0.2 * smooth(0.5, 1, t / REACH) : -0.2 * Math.cos(hit * 2.4) * Math.exp(-hit * 0.5);
          beam.position.set(s.x + c * back * BELL, y, s.z - n * back * BELL);
          beam.rotation.y = s.turn;
          bell.updateMatrixWorld();
          beam.updateMatrixWorld();
        };
      }
    });
    this.step(0);
  }
  private time = 0;

  finish(i: number): void {
    if (this.done[i] !== false) return;
    this.done[i] = true;
    this.since[i] = 0;
    const door = this.doors[i];
    if (door) this.solids.list.splice(this.solids.list.indexOf(door), 1);
  }

  step(dt: number): void {
    this.time += dt;
    this.since.forEach((t, i) => {
      if (t >= 0) this.since[i] = t + dt;
      this.parts[i]?.(this.since[i]!);
    });
  }
}
