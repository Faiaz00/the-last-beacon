import '@fontsource/jetbrains-mono/latin-700.css';
import * as THREE from 'three';
import { OrbitCamera } from './camera/orbit';
import { SHOTS } from './content/shots';
import { drillYard } from './content/yard';
import { PLACE_IDS, PLACES, stage, type PlaceId } from './content/places';
import { night, opened, whereabouts } from './game/goals';
import { PROLOGUE } from './content/prologue';
import { Journey } from './game/journey';
import { Input } from './core/input';
import { Play } from './game/play';
import { Settings } from './game/settings';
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
  // Plain address: the island. ?place=n opens one place by itself, ?shot=n looks around a hero shot.
  if (query.has('place')) return play(pipe, noise, canvas, Number(query.get('place')));
  if (!query.has('shot')) return roam(pipe, noise, canvas, query);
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
    const def = turntable(who, turn, Number(query.get('close') ?? 1), (query.get('worn') ?? '').split(',').filter(Boolean).map(Number));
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

/** ?silhouettes and ?silhouettes=2: the whole cast as flat shapes 20 rows tall, fourteen to a page. */
function shapes(pipe: Pipeline, noise: Uint8Array): void {
  setVeil(0, 0, 0, 0);
  const world = new World(turntable(['toma'], 0), pipe, noise);
  const view = new OrbitCamera(world.def.camera);
  const wind = new Wind(noise, 0.4, 0.7);
  const { text } = pipe;
  for (let r = 0; r < text.rows; r++) text.write(0, r, ' '.repeat(text.cols), 'paper', 1, 1);
  const page = Math.max(1, Number(new URLSearchParams(location.search).get('silhouettes')) || 1);
  EVERYONE.slice((page - 1) * 14, page * 14).forEach((who, i) => {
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

/** One evening's worth of hands, ears and pictures around whatever is being played. */
function table(pipe: Pipeline, canvas: HTMLCanvasElement) {
  const input = new Input(canvas);
  const sound = new Sound();
  for (const e of ['mousedown', 'keydown'] as const) addEventListener(e, () => sound.wake());
  for (const e of ['focus', 'pageshow'] as const) addEventListener(e, () => sound.revive());
  document.addEventListener('visibilitychange', () => !document.hidden && sound.revive());
  const store = memory();
  const settings = new Settings(store);
  const focus = new THREE.Vector3();
  let now: Play;
  const draw = (dt: number, alpha: number): void => {
    const camera = now.view(dt, alpha);
    now.world.publish(camera, alpha);
    now.write(dt);
    now.effects.bursts.publish();
    sound.update(camera);
    const p = now.world.player.position;
    pipe.render(now.world.list, camera, focus.set(p.x, p.y + 0.8, p.z));
  };
  const suit = (): void => {
    const { sound: on, music, effects, ambience } = settings.now;
    sound.mix({ music: music / 10, effects: effects / 10, ambience: ambience / 10 }, on === 1);
    now?.suit();
  };
  settings.changed = suit;
  suit();
  const seat = (make: () => Play): Play => {
    now?.dispose();
    now = make();
    sound.attend(now);
    pipe.reset();
    const advance = (seconds: number): void => {
      for (let i = Math.round(seconds / STEP); i > 0; i--) now.step(STEP);
    };
    advance(1);
    window.beacon = { advance, frame: (c = 1) => { for (let i = 0; i < c; i++) draw(STEP, 1); }, world: now.world, view: undefined as never, pipe, play: now };
    return now;
  };
  // Another window took over: nobody should hit him meanwhile.
  document.addEventListener('visibilitychange', () => document.hidden && now?.pause());
  const begin = (each: () => void): void => {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyH') now.pause('how');
    });
    startLoop(() => { now.step(STEP); sound.step(); }, (alpha, dt) => {
      each();
      draw(Math.min(dt, 0.05), alpha);
    }, () => now.rate);
    document.documentElement.dataset.ready = '1';
  };
  return { input, sound, seat, begin, store, settings };
}

/** Where things are kept between visits. Some private windows have no memory. */
function memory(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** The island: eleven places joined by paths, and everything he did there. ?at=name starts somewhere else, ?new forgets. */
function roam(pipe: Pipeline, noise: Uint8Array, canvas: HTMLCanvasElement, query: URLSearchParams): void {
  const { input, sound, seat, begin, store, settings } = table(pipe, canvas);
  /** For building and testing: every road is open. */
  const free = query.has('at') || query.has('open');
  const fresh = (): Journey => {
    const j = new Journey(store);
    j.free = free;
    // An older journey may stand where the story has not led yet.
    const at = whereabouts(j);
    if (at !== j.at) [j.at, j.from] = [at, null];
    return j;
  };
  let journey = fresh();
  if (query.has('new')) {
    journey.forget();
    journey = fresh();
  }
  const want = query.get('at');
  if (want && (PLACE_IDS as string[]).includes(want)) {
    journey.at = want as PlaceId;
    journey.from = null;
    journey.visited.add(journey.at);
  }
  let now: Play;
  const open = (walked = false): void => {
    const place = PLACES[journey.at];
    const back = walked ? journey.patrol(place.id) : null;
    now = seat(() => {
      const cleared = [...(journey.cleared.get(place.id) ?? [])].filter((c) => c !== back);
      const done = (place.works ?? []).map((_, i) => i).filter((i) => journey.worked(place.id, i));
      const world = new World(stage(place, { lit: journey.lit, from: journey.from, done, shut: place.exits.filter((e) => !opened(journey).has(e.to)).map((e) => e.to), round: journey.round }), pipe, noise, {
        cleared, called: journey.called(place.id, new Set(cleared)), pack: journey.pack(), arms: journey.arms, health: journey.health,
      });
      return new Play(world, input, pipe, journey, place, settings);
    });
    now.menu.where.begun = journey.begun;
    now.hud.title(place.name, journey.lit ? '' : night(journey));
    Object.assign(now.menu.where, { lit: journey.lit, round: journey.round });
    now.menu.where.night = journey.lit ? '' : night(journey);
    sound.follow(now);
    if (journey.ping === place.id) {
      journey.ping = null;
      now.hud.pop('mark', { ink: 'blue' });
    }
    if (back !== null) now.hud.pop('foes', { ink: 'red' });
    now.roam!.keep();
  };
  /** How it began, one picture after the other. Then the first night. */
  const tell = (n: number): void => {
    const picture = PROLOGUE[n];
    if (!picture) return open();
    const place = PLACES[picture.at];
    const cleared = place.camps.map((_, i) => i).filter((i) => !picture.foes?.includes(i));
    const def = stage(place);
    now = seat(() => new Play(new World({ ...def, actors: def.actors.slice(0, 1 + place.enemies.length) }, pipe, noise, { cleared }), input, pipe, null, null, settings));
    now.tell(picture);
    sound.follow(now);
  };
  let page = -1;
  open();
  // A place asked for by name opens straight away, and so does ?go.
  if (!['at', 'new', 'go'].some((q) => query.has(q))) now!.title();
  let silent = false;
  if (query.has('tale')) tell((page = 0));
  begin(() => {
    if (now.restart) {
      journey.forget();
      journey = fresh();
      return tell((page = 0));
    }
    if (now.more) {
      journey.renew();
      return open();
    }
    if (now.told) return tell((page = now.told === 'all' ? PROLOGUE.length : page + 1));
    if (now.home) {
      open();
      now.title();
    }
    // Once he has left, the island is quiet too.
    if (silent !== now.menu.gone) {
      silent = now.menu.gone;
      sound.mix({ music: 0, effects: 0, ambience: 0 }, false);
      if (!silent) settings.changed();
    }
    const { goal } = now;
    if (!goal || now.light > 0.02) return;
    journey.from = goal.from;
    journey.at = goal.to;
    journey.visited.add(goal.to);
    journey.visits++;
    open(true);
  });
}

const SINGLE = [drillYard, ...Object.values(SHOTS)];

function play(pipe: Pipeline, noise: Uint8Array, canvas: HTMLCanvasElement, first: number): void {
  const { input, sound, seat, begin, settings } = table(pipe, canvas);
  let place = first;
  const open = (n: number): void => {
    place = (n + SINGLE.length) % SINGLE.length;
    sound.follow(seat(() => new Play(new World(SINGLE[place]!(), pipe, noise, {}), input, pipe, null, null, settings)));
  };
  open(first);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.code === 'BracketRight') open(place + 1);
    else if (e.code === 'BracketLeft') open(place - 1);
  });
  begin(() => undefined);
}

void start();
