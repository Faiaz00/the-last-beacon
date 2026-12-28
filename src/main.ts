import '@fontsource/jetbrains-mono/latin-700.css';
import * as THREE from 'three';
import { OrbitCamera } from './camera/orbit';
import { SHOTS } from './content/shots';
import { startLoop, STEP } from './core/loop';
import { buildNoise, NOISE_SIZE } from './core/noise';
import { Explorer } from './debug/explorer';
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

  const order = Object.keys(SHOTS).map(Number);
  const still = query.has('still');
  let world: World;
  let view: OrbitCamera;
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
  const explorer = still ? null : new Explorer(canvas, pipe.text, order.map((n) => SHOTS[n]!().title), (i) => open(i));
  const open = (place: number): void => {
    world?.dispose();
    const def = SHOTS[order[place]!]!();
    world = new World(def, pipe, noise);
    view = new OrbitCamera(def.camera);
    pipe.reset();
    // Every place starts a moment in, so cloth, leaves and water are already moving.
    advance(Number(query.get('t') ?? (still ? 8 : 2)));
    explorer?.attach(world, view, place);
    window.beacon = { advance, frame: (n = 1) => { for (let i = 0; i < n; i++) draw(STEP); }, world, view, pipe };
  };
  open(Math.max(0, order.indexOf(Number(query.get('shot') ?? 1))));

  if (still) {
    window.beacon!.frame(3);
  } else {
    startLoop(() => world.step(STEP), (_, dt) => {
      explorer!.update(Math.min(dt, 0.25));
      draw(Math.min(dt, 0.05));
    });
  }
  document.documentElement.dataset.ready = '1';
}

void start();
