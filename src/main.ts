import '@fontsource/jetbrains-mono/latin-700.css';
import * as THREE from 'three';
import { OrbitCamera } from './camera/orbit';
import { SHOTS } from './content/shots';
import { startLoop, STEP } from './core/loop';
import { buildNoise, NOISE_SIZE } from './core/noise';
import { createRenderer, showUnsupported } from './render/gl';
import { G } from './render/globals';
import { loadFont } from './render/glyphs';
import { Pipeline } from './render/pipeline';
import { World } from './world/scene';

declare global {
  interface Window {
    /** Test hooks: step the world by hand and draw a frame. */
    beacon?: { advance(seconds: number): void; frame(count?: number): void; world: World; view: OrbitCamera; pipe: Pipeline };
  }
}

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const renderer = createRenderer(canvas);
  if (!renderer) return showUnsupported();
  await loadFont();
  const noise = buildNoise(1274);
  const tex = new THREE.DataTexture(noise, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  G.uNoise.value = tex;

  const query = new URLSearchParams(location.search);
  const pipe = new Pipeline(renderer);
  const fit = (): void => pipe.resize(innerWidth, innerHeight, devicePixelRatio);
  fit();
  addEventListener('resize', fit);

  const shot = Number(query.get('shot') ?? 1);
  const def = (SHOTS[shot] ?? SHOTS[1]!)();
  const world = new World(def, pipe, noise);
  const view = new OrbitCamera(def.camera);
  const focus = new THREE.Vector3();
  const draw = (dt: number): void => {
    const p = world.player.position;
    view.update(dt, p, world.player.heading, world.terrain);
    world.publish(view.camera);
    pipe.render(world.list, view.camera, focus.set(p.x, p.y + 0.8, p.z));
  };
  const advance = (seconds: number): void => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) world.step(STEP);
  };
  window.beacon = { advance, frame: (n = 1) => { for (let i = 0; i < n; i++) draw(STEP); }, world, view, pipe };

  // Every view starts a few seconds in, so cloth, leaves and water are already moving.
  advance(Number(query.get('t') ?? 8));
  if (query.has('still')) {
    window.beacon.frame(3);
  } else {
    startLoop(() => world.step(STEP), (_, dt) => draw(Math.min(dt, 0.05)));
  }
  document.documentElement.dataset.ready = '1';
}

void start();
