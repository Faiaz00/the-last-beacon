import '@fontsource/jetbrains-mono/latin-700.css';
import * as THREE from 'three';
import { OrbitCamera } from './camera/orbit';
import { SHOTS } from './content/shots';
import { drillYard } from './content/yard';
import { Input } from './core/input';
import { Play } from './game/play';
import { setVeil } from './actors/shed';
import { startLoop, STEP } from './core/loop';
import { buildNoise, NOISE_SIZE } from './core/noise';
import { Explorer } from './debug/explorer';
import { ACTS } from './debug/acts';
import { SHAPE_COLS, SHAPE_ROWS, silhouette } from './debug/silhouette';
import { actsFor, Director, EVERYONE, turntable } from './debug/turntable';
import { CAST, type Who } from './actors/cast';
import { Wind } from './world/wind';
import { createRenderer, showUnsupported } from './render/gl';
import { G } from './render/globals';
import { loadFont } from './render/glyphs';
import { Pipeline } from './render/pipeline';
import { Sound } from './audio/sound';
import { World } from './world/scene';

declare global {
  interface Window {
    /** Test hooks: step the world by hand and draw a frame. */
    beacon?: { advance(seconds: number): void; frame(count?: number): void; world: World; view: OrbitCamera; pipe: Pipeline; play?: Play; director?: Director };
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

  if (query.has('turntable')) return spin(pipe, noise, query);
  if (query.has('silhouettes')) return shapes(pipe, noise);
  // Plain address: play. With ?shot=n: look around a hero shot.
  if (!query.has('shot')) return play(pipe, noise, canvas, Number(query.get('place') ?? 0));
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
  setVeil(0, 0, 0, 0);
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

/** ?turntable: everyone doing everything, seen from all sides. who=, act=, turn= and still pick one moment. */
function spin(pipe: Pipeline, noise: Uint8Array, query: URLSearchParams): void {
  setVeil(0, 0, 0, 0);
  const still = query.has('still');
  const row = query.get('who')?.split(',') as Who[] | undefined;
  const turn = Number(query.get('turn') ?? 0);
  const focus = new THREE.Vector3();
  let person = 0;
  let act = Number(query.get('act') ?? 0);
  let world!: World;
  let view!: OrbitCamera;
  let director!: Director;
  const open = (): void => {
    world?.dispose();
    const who = row ?? [EVERYONE[person]!];
    const def = turntable(who, turn, Number(query.get('close') ?? 1));
    world = new World(def, pipe, noise);
    view = new OrbitCamera(def.camera);
    const list = row ? ACTS : actsFor(who[0]!);
    act = (act + list.length) % list.length;
    director = new Director(world, list[act]!, turn);
    pipe.reset();
    pipe.text.clear();
    if (!still) pipe.text.write(4, 3, ` ${def.title}: ${list[act]!.name} `, 'paper');
    if (!still) pipe.text.write(4, 6, ' left right: person   up down: move ', 'gold');
    window.beacon = { advance, frame: (n = 1) => { for (let i = 0; i < n; i++) draw(STEP, 1); }, world, view, pipe, director };
  };
  const step = (): void => {
    director.step(STEP);
    world.step(STEP);
  };
  const advance = (seconds: number): void => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) step();
  };
  const at = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const draw = (dt: number, alpha: number): void => {
    // The middle of the row stays in the frame while everyone moves.
    at.set(0, 0, 0);
    for (const a of world.actors) at.add(a.seen(alpha, spot));
    at.divideScalar(world.actors.length).setY(0);
    view.update(dt, at, turn, world.terrain);
    world.publish(view.camera, alpha);
    pipe.render(world.list, view.camera, focus.set(at.x, 0.8, at.z));
  };
  open();
  advance(still ? Number(query.get('t') ?? 1) : 0.5);
  if (still) window.beacon!.frame(4);
  else {
    addEventListener('keydown', (e) => {
      if (e.code === 'ArrowRight') person = (person + 1) % EVERYONE.length;
      else if (e.code === 'ArrowLeft') person = (person + EVERYONE.length - 1) % EVERYONE.length;
      else if (e.code === 'ArrowDown') act++;
      else if (e.code === 'ArrowUp') act--;
      else return;
      open();
    });
    startLoop(() => {
      if (director.frame >= director.act.frames) {
        act++;
        const { yaw } = view;
        open();
        view.yaw = yaw;
      }
      step();
    }, (alpha, dt) => {
      view.yaw += 0.6 * Math.min(dt, 0.05);
      draw(Math.min(dt, 0.05), alpha);
    });
  }
  document.documentElement.dataset.ready = '1';
}

/** ?silhouettes: the whole cast as flat shapes 20 rows tall. */
function shapes(pipe: Pipeline, noise: Uint8Array): void {
  setVeil(0, 0, 0, 0);
  const world = new World(turntable(['toma'], 0), pipe, noise);
  const view = new OrbitCamera(world.def.camera);
  const wind = new Wind(noise, 0.4, 0.7);
  const { text } = pipe;
  for (let r = 0; r < text.rows; r++) text.write(0, r, ' '.repeat(text.cols), 'paper', 1, 1);
  EVERYONE.forEach((who, i) => {
    const x = (i % 7) * 45 + 3;
    const y = Math.floor(i / 7) * 58 + 1;
    [0, 0.7].forEach((turn, k) => {
      // The second view hangs lower, both on the same column.
      silhouette(who, turn, wind).forEach((cells, r) => {
        const line = cells.map((on) => (on ? '#' : ' ')).join('');
        if (r >= SHAPE_ROWS) return;
        text.write(x, y + r + k * 27 - 2, line.trimEnd().slice(0, SHAPE_COLS).padEnd(1), 'paper', 1, 1);
      });
    });
    text.write(x + 12, y + 55, CAST[who].name, 'gold', 1, 1);
  });
  view.update(STEP, world.player.position, 0, world.terrain);
  world.publish(view.camera);
  pipe.render(world.list, view.camera, world.player.position);
  document.documentElement.dataset.ready = '1';
}

const PLACES = [drillYard, ...Object.values(SHOTS)];

function play(pipe: Pipeline, noise: Uint8Array, canvas: HTMLCanvasElement, first: number): void {
  const input = new Input(canvas);
  const sound = new Sound();
  for (const e of ['mousedown', 'keydown'] as const) addEventListener(e, () => sound.wake());
  const focus = new THREE.Vector3();
  let now: Play;
  let place = first;
  const draw = (dt: number, alpha: number): void => {
    const camera = now.view(dt, alpha);
    now.world.publish(camera, alpha);
    now.effects.bursts.publish();
    now.write(dt);
    sound.update(camera);
    const p = now.world.player.position;
    pipe.render(now.world.list, camera, focus.set(p.x, p.y + 0.8, p.z));
  };
  const open = (n: number): void => {
    const help = now?.help ?? true;
    now?.dispose();
    place = (n + PLACES.length) % PLACES.length;
    const world = new World(PLACES[place]!(), pipe, noise, {});
    now = new Play(world, input, pipe);
    now.help = help;
    sound.attend(now);
    pipe.reset();
    const advance = (seconds: number): void => {
      for (let i = Math.round(seconds / STEP); i > 0; i--) now.step(STEP);
    };
    advance(1);
    window.beacon = { advance, frame: (c = 1) => { for (let i = 0; i < c; i++) draw(STEP, 1); }, world, view: undefined as never, pipe, play: now };
  };
  open(first);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.code === 'BracketRight') open(place + 1);
    else if (e.code === 'BracketLeft') open(place - 1);
    else if (e.code === 'KeyH') now.toggleHelp();
    else if (e.code === 'KeyN') now.hud.toast(sound.mute() ? 'sound off' : 'sound on');
  });
  startLoop(() => { now.step(STEP); sound.step(); }, (alpha, dt) => draw(Math.min(dt, 0.05), alpha), () => now.rate);
  document.documentElement.dataset.ready = '1';
}

void start();
