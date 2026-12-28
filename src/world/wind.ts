import { readNoise } from '../core/noise';
import { clamp } from '../core/math';
import { G } from '../render/globals';

/** The one wind field. Shaders read the same texture through gustAt() in render/globals.ts. */
export class Wind {
  offsetX = 0;
  offsetZ = 0;
  dirX = 1;
  dirZ = 0;
  strength = 1;
  /** How fast gust fronts cross the land, in metres per second. */
  travel = 9;
  private angle = 0;
  private time = 0;

  constructor(private readonly noise: Uint8Array, angle = 0, strength = 1) {
    this.angle = angle;
    this.strength = strength;
    this.step(0);
  }

  step(dt: number): void {
    this.time += dt;
    const a = this.angle + Math.sin(this.time * 0.05) * 0.22 + Math.sin(this.time * 0.017) * 0.15;
    this.dirX = Math.cos(a);
    this.dirZ = Math.sin(a);
    this.offsetX += this.dirX * this.travel * dt;
    this.offsetZ += this.dirZ * this.travel * dt;
  }

  /** 0 is still air, about 1 is a strong gust. */
  gustAt(x: number, z: number): number {
    const a = readNoise(this.noise, (x - this.offsetX) / 90, (z - this.offsetZ) / 90, 0);
    const b = readNoise(this.noise, (x - this.offsetX * 1.35) / 34, (z - this.offsetZ * 1.35) / 34, 1);
    return clamp((a - 0.5) * 2.6 + (b - 0.5) * 0.9 + 0.45, 0.05, 1.5) * this.strength;
  }

  publish(): void {
    G.uWindOffset.value.set(this.offsetX, this.offsetZ);
    G.uWind.value.set(this.dirX, this.dirZ, this.strength);
  }
}
