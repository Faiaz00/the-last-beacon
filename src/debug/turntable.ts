import * as THREE from 'three';
import { CAST, type Who } from '../actors/cast';
import { Mat } from '../materials/table';
import type { SceneDef, World } from '../world/scene';
import { ACTS, actCommand, type Act } from './acts';

export const EVERYONE = Object.keys(CAST) as Who[];

/** A plain floor in soft daylight, with one person or a row of them. */
export function turntable(who: Who[], turn: number, close = 1, worn: number[] = []): SceneDef {
  const gap = 1.75;
  const mid = (who.length - 1) / 2;
  return {
    title: who.map((w) => CAST[w].name).join(', '), seed: 5, mood: 'day', sun: { height: 42, azimuth: 40 }, clouds: { cover: 0.42, shadow: 0 },
    fog: [0.004, 0.002, 0, 0.1], wind: { angle: 0.4, strength: 0.7 },
    terrain: { height: () => 0, splat: () => ({ grass: 0, path: 1, sand: 0, tall: 0 }), colors: { earth: 0x6b5a48, grass: 0x6c6a2c, path: 0x8a7a66, sand: 0x8c8474, rock: 0x78736b }, wetLine: -9 },
    grass: [],
    props: (b) => {
      for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if ((i + j) % 2 === 0) b.sheet(1, 1, 2, 2, (u, v) => new THREE.Vector3(i * 2 + u * 2 - 1, 0.004, j * 2 + 1 - v * 2), { color: 0x6d6254, mat: Mat.ground });
    },
    actors: who.map((w, i) => ({ who: w, x: (mid - i) * -gap, z: 0, heading: turn, worn: worn[i] ?? 0 })),
    camera: { yaw: Math.PI - turn, pitch: 0.08, distance: (who.length > 1 ? 2.1 + who.length * 1.1 : 3.3) * close, fov: close < 0.5 ? 20 : 42, side: 0, up: close < 0.5 ? 0.49 : who.length > 1 ? 0.05 : -0.1 },
    look: { exposure: 0.95, bloom: 0.6 },
  };
}

/** Makes everyone in the row play the same scripted move. */
export class Director {
  frame = 0;
  private readonly states: { heading: number }[];

  constructor(private readonly world: World, public act: Act, turn: number) {
    this.states = world.actors.map(() => ({ heading: turn }));
  }

  /** Call before every world step. */
  step(dt: number): void {
    this.world.actors.forEach((a, i) => {
      a.command = actCommand(this.act, this.frame, a.mover, dt, this.states[i]!);
    });
    this.frame++;
  }
}

export const actsFor = (who: Who): Act[] => {
  const hilt = CAST[who].build().manner.walk === 'hilt';
  return ACTS.filter((a) => hilt || !a.sword);
};
