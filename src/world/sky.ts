import * as THREE from 'three';
import { MOODS, SUN_KEYS, type Mood, type MoodName, type Rgb } from '../content/palettes';
import { lerp, smooth } from '../core/math';
import { G } from '../render/globals';

const blend = (a: Mood, b: Mood, t: number): Mood => {
  const c = (x: Rgb, y: Rgb): Rgb => [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
  return {
    sun: c(a.sun, b.sun), skyTop: c(a.skyTop, b.skyTop), skyLow: c(a.skyLow, b.skyLow), glow: c(a.glow, b.glow),
    cloud: c(a.cloud, b.cloud), cloudShade: c(a.cloudShade, b.cloudShade), ambient: c(a.ambient, b.ambient),
    bounce: c(a.bounce, b.bounce), fog: c(a.fog, b.fog),
    disc: [lerp(a.disc[0], b.disc[0], t), lerp(a.disc[1], b.disc[1], t)], stars: lerp(a.stars, b.stars, t),
  };
};

function moodAt(height: number): Mood {
  const first = SUN_KEYS[0]!;
  if (height <= first[0]) return MOODS[first[1]];
  for (let i = 1; i < SUN_KEYS.length; i++) {
    const [h1, m1] = SUN_KEYS[i]!;
    const [h0, m0] = SUN_KEYS[i - 1]!;
    if (height <= h1) return blend(MOODS[m0], MOODS[m1], (height - h0) / (h1 - h0));
  }
  return MOODS[SUN_KEYS[SUN_KEYS.length - 1]![1]];
}

/** Sun, moon, clouds and air. Heights and directions are in degrees. */
export class Sky {
  cloudX = 0;
  cloudZ = 0;
  private readonly grey = new THREE.Color();
  constructor(
    readonly mood: MoodName,
    readonly homeHeight: number,
    readonly cover: number,
    readonly cloudShadow: number,
    readonly fog: [number, number, number, number],
  ) {}

  step(dt: number, windX: number, windZ: number): void {
    this.cloudX -= windX * 7 * dt;
    this.cloudZ -= windZ * 7 * dt;
  }

  apply(height: number, azimuth: number, storm: number): void {
    const away = smooth(2, 14, Math.abs(height - this.homeHeight));
    const m = away > 0 ? blend(MOODS[this.mood], moodAt(height), away) : MOODS[this.mood];
    // Below the horizon the light becomes the moon, high on the same side.
    const lift = height < 3 ? lerp(3, 34, smooth(3, -10, height)) : height;
    const h = THREE.MathUtils.degToRad(lift);
    const a = THREE.MathUtils.degToRad(azimuth);
    G.uSunDir.value.set(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h));
    G.uSunColor.value.setRGB(...m.sun);
    G.uSkyTop.value.setRGB(...m.skyTop);
    G.uSkyLow.value.setRGB(...m.skyLow);
    G.uSunGlow.value.setRGB(...m.glow);
    G.uSkyParams.value.set(m.disc[0], m.disc[1], m.stars, 3.4);
    G.uCloudColor.value.setRGB(...m.cloud);
    G.uCloudShade.value.setRGB(...m.cloudShade);
    G.uCloud.value.set(this.cloudX, this.cloudZ, this.cover, this.cloudShadow);
    G.uAmbient.value.setRGB(...m.ambient);
    G.uBounce.value.setRGB(...m.bounce);
    G.uFogColor.value.setRGB(...m.fog);
    G.uFog.value.set(...this.fog);
    if (storm <= 0) return;
    // Rain and snow bring their own cloud: less sun, softer shadows, closer air.
    G.uCloud.value.z = lerp(this.cover, 0.3, storm);
    G.uSunColor.value.multiplyScalar(1 - 0.62 * storm);
    G.uSunGlow.value.multiplyScalar(1 - 0.7 * storm);
    G.uFog.value.x *= 1 + 2.2 * storm;
    for (const c of [G.uSkyTop.value, G.uSkyLow.value, G.uCloudColor.value, G.uFogColor.value]) {
      this.grey.setScalar(c.r * 0.3 + c.g * 0.55 + c.b * 0.15);
      c.lerp(this.grey, 0.65 * storm).multiplyScalar(1 - 0.35 * storm);
    }
  }
}
