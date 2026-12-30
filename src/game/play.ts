import * as THREE from 'three';
import type { Actor } from '../actors/actor';
import { Pilot } from '../actors/pilot';
import { setVeil, setVeilToo } from '../actors/shed';
import { VIEW } from '../content/camera';
import { CameraRig } from '../camera/rig';
import type { Bout } from '../combat/bout';
import type { Fight } from '../combat/fight';
import type { Fighter } from '../combat/fighter';
import { weaponKey } from '../content/weapons';
import { clamp, damp, smooth } from '../core/math';
import type { Input } from '../core/input';
import type { Pipeline } from '../render/pipeline';
import { Hud } from '../ui/hud';
import { Book, type Order, type Tab } from '../ui/book';
import { Menu, type Choice, type Sheet } from '../ui/menu';
import { Wheel } from '../ui/wheel';
import type { World } from '../world/scene';
import { Effects } from './effects';
import type { Journey } from './journey';
import { Settings } from './settings';
import { Roam } from './roam';
import { QUIVER } from '../content/bow';
import { FINAL } from '../content/ending';
import { TRIALS } from '../content/fighters';
import type { Picture } from '../content/prologue';
import { opened } from './goals';
import { GAIN } from '../content/gear';
import { VIEW_REACH } from '../content/settings';
import { ITEMS } from '../content/items';
import { PLACES, type Place, type PlaceId } from '../content/places';

/** How much brighter the hill is shown before the fire burns. */
const NIGHT = 1.55;

/** One place being played: hands, Toma, his enemies, the camera and what is written on screen. */
export class Play {
  readonly rig: CameraRig;
  readonly pilot: Pilot;
  readonly fight: Fight;
  readonly bout: Bout;
  readonly effects: Effects;
  readonly hud: Hud;
  readonly wheel = new Wheel();
  /** Only in places that belong to the island. */
  readonly roam: Roam | null = null;
  readonly book = new Book();
  readonly menu: Menu;
  /** The book was opened from the pause page, and goes back there. */
  private nested = false;
  /** Where he is going, and how he gets there. */
  goal: { to: PlaceId; from: PlaceId | null } | null = null;
  /** An unlit hill is seen with eyes that are used to the dark. */
  private night = 1;
  private stick = false;
  /** He wants to begin again. */
  restart = false;
  /** He walks the island again with everything he owns. */
  more = false;
  /** Back to the first page. */
  home = false;
  /** The first page is open: the island lives on, and he only stands there. */
  resting = false;
  /** A picture of how it began: nobody plays, he only looks. */
  private tale: { picture: Picture; t: number } | null = null;
  /** The picture has been seen, or all of them have been waved away. */
  told: 'one' | 'all' | null = null;
  /** Seconds since the beacon caught. */
  private since = -1;
  /** 0 dark, 1 fully lit. Used when arriving, leaving and falling. */
  light = 0;
  dark = false;
  /** Paused for the bag, the map and the rest of the book. */
  still = false;
  /** Time slows down at once and comes back gently. Choosing a weapon only slows it while somebody is after him. */
  private flow = 1;
  private readonly at = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly base: { exposure: number; saturation: number };
  private hurt = 0;
  /** The gap in cloth and leaves through which he sees the man he fights: where, and how wide. */
  private readonly foeAt = new THREE.Vector3();
  private gap = 0;

  constructor(readonly world: World, readonly input: Input, private readonly pipe: Pipeline, readonly journey: Journey | null = null, place: Place | null = null, readonly settings = new Settings(null)) {
    if (!world.fight || !world.bout) throw new Error('This place was not opened to be played');
    this.fight = world.fight;
    this.bout = world.bout;
    const me = world.player;
    this.pilot = new Pilot(input, me, () => this.alive());
    this.fight.player.input = this.pilot;
    this.pilot.threat = () => this.threat();
    // Through a floor nobody can be fought. Up a slope or from a wall he can, if there is a line.
    this.pilot.sees = (a) => {
      const up = Math.abs(a.mover.y - me.mover.y);
      return (up < 1.7 || this.fight.player.arms === 'bow' || Math.hypot(a.mover.x - me.mover.x, a.mover.z - me.mover.z) > up * 2.6) && this.fight.place.open(me.mover, a.mover);
    };
    // A bow reaches further than a sword, and so do his eyes.
    this.rig = new CameraRig(world.solids);
    this.effects = new Effects(world, this.fight, this.rig, pipe.glyphs.big);
    this.hud = new Hud(pipe.text, world, this.fight, this.bout, input);
    this.hud.flare = (at, tell, size) => this.effects.flare(at, tell, size);
    this.menu = new Menu(settings);
    this.menu.where = { name: place?.name ?? '', note: place?.note ?? '', mapped: !!journey };
    const { exposure, saturation } = pipe.look;
    this.base = { exposure: exposure.value, saturation: saturation.value };
    this.fight.events.on('blow', (b) => {
      if (b.to.team === 0 && b.outcome === 'hit') this.hurt = 1;
    });
    this.bout.events.on('again', () => {
      this.pilot.target = null;
      if (journey?.bag) this.fight.player.pack!.restore(journey.bag);
      this.look();
    });
    if (journey && place) {
      if (place.fire && !journey.lit) this.night = NIGHT;
      const roam = (this.roam = new Roam(place, world, this.fight, this.bout, journey, this.hud, this.effects.bursts));
      this.hud.signs = () => roam.signs();
      this.hud.goal = () => (!this.settings.now.goals || roam.talking ? undefined : roam.goal ? { ...roam.goal, lead: roam.lead } : null);
      roam.events.on('leave', ({ exit }) => this.go(exit.to, place.id));
      roam.events.on('lit', () => {
        this.since = 0;
      });
    }
    input.onLetGo = () => this.pause();
    this.suit();
    this.look();
  }

  /** Takes over what he set to his liking. */
  suit(): void {
    const { now } = this.settings;
    this.input.speed = 2 ** ((now.look - 5) / 2.5);
    this.input.flip = now.flip === 1;
    this.pilot.assist = now.turn === 1;
    this.rig.shake = now.shake / 10;
    this.rig.reach = VIEW_REACH[now.view] ?? 1;
    this.fight.trial = TRIALS[now.trial] ?? this.fight.trial;
    this.hud.words = now.words === 1;
    this.hud.hints = now.hints === 1;
  }

  /** The view closes, and the next place opens behind it. */
  private go(to: PlaceId, from: PlaceId | null): void {
    this.goal = { to, from };
    this.dark = true;
  }

  /** Puts the camera straight behind him. */
  look(): void {
    const me = this.world.player;
    this.at.set(me.mover.x, me.mover.y, me.mover.z);
    this.rig.mode = 'explore';
    this.rig.reset({ at: this.at, heading: me.heading, speed: 0 });
  }

  private alive(): Actor[] {
    return this.fight.fighters.filter((f) => f.team === 1 && !f.dead && !f.away).map((f) => f.figure as Actor);
  }
  private watched: Fighter | null = null;
  /** Who his block should point at: first the one whose blow is on its way, then the one he looks at, then the closest. */
  private threat(): Actor | null {
    const me = this.fight.player;
    // An arrow on its way comes before everybody else.
    const missile = this.fight.arrows.coming(me, 0.5);
    if (missile) return missile.from.figure as Actor;
    const near = this.fight.hunters().filter((f) => me.reach(f) < 9 || (f.act?.move?.shoot && f.act.frame <= f.act.move.windup));
    const score = (f: Fighter): number => {
      const a = f.act;
      const coming = a?.kind === 'attack' && a.frame <= a.move!.windup + a.move!.active;
      // Between two of them he does not swing back and forth.
      return me.reach(f) - (coming ? 12 - (a.move!.windup - a.frame) * 0.1 : 0) - (f === this.target ? 3 : 0) - (f === this.watched ? 0.8 : 0);
    };
    this.watched = near.sort((a, b) => score(a) - score(b))[0] ?? null;
    return (this.watched?.figure as Actor | undefined) ?? null;
  }
  get target(): Fighter | null {
    return this.pilot.target ? this.world.fighters.get(this.pilot.target) ?? null : null;
  }

  /** How fast the world runs right now. */
  get rate(): number {
    return this.resting ? 1 : this.still ? 0 : this.flow;
  }

  step(dt: number): void {
    const { input, pilot, fight, bout, wheel, world } = this;
    if (this.tale) return this.telling(dt);
    if (this.resting) {
      world.step(dt);
      this.effects.step();
      this.roam?.step(dt);
      return;
    }
    input.poll(dt);
    const me = fight.player;
    const { position: o } = this.rig.camera;
    const d = this.rig.camera.getWorldDirection(this.aim);
    pilot.sight = { x: o.x, y: o.y, z: o.z, dx: d.x, dy: d.y, dz: d.z };
    // With the bow in his hands nothing holds his eyes: where it points is up to the mouse alone.
    pilot.loose = me.arms === 'bow' && me.mover.drawn;
    pilot.step(this.rig.yaw);
    // Whoever speaks with somebody stays where he is.
    if (this.roam?.talking) pilot.x = pilot.z = 0;
    pilot.carryOn(this.rig.yaw);
    if (bout.phase === 'lost') {
      pilot.target = null;
      if (bout.frame > 120 && input.presses.take('interact')) bout.again();
    }
    me.target = this.target;
    if (this.roam && !bout.mayCall && input.presses.waiting('interact') && this.roam.use()) input.presses.take('interact');
    for (const tab of ['map', 'bag', 'upgrades'] as const) if (input.presses.take(tab) && !wheel.open) this.unroll(tab);
    if (input.presses.take('menu')) this.pause();
    // From here on a page is open, and nothing moves any more.
    if (this.still) return;
    if (bout.phase === 'firstCut' && bout.rival) pilot.target = bout.rival.figure as Actor;
    if (wheel.open !== (input.held('wheel') && !me.dead)) {
      if (!wheel.open) wheel.begin(me.pack!);
      else {
        const c = wheel.end();
        if (c && 'arms' in c) {
          if (c.arms !== me.arms || !me.mover.drawn) input.presses.press(weaponKey(c.arms));
        } else if (c) {
          if (!ITEMS[c.item].thrown) me.pack!.item = c.item;
          if (me.pack!.items[c.item]) this.hud.pop(c.item, { to: 'food' });
        }
      }
    }
    this.world.step(dt);
    this.effects.step();
    this.roam?.step(dt);
    if (this.journey) world.player.loss.value = this.journey.loss;
    if (this.since >= 0) this.since += dt;
    this.hud.prompt = this.prompts();
  }

  /** What the E key or a quiet blow would do here and now. */
  private prompts(): Hud['prompt'] {
    const { fight, bout, input } = this;
    const me = fight.player;
    const pad = input.device === 'pad';
    const other = this.roam?.prompt;
    if (this.roam?.talking && other) return { key: pad ? 'B' : 'E', ...other };
    if (me.dead || me.act || bout.phase === 'firstCut') return null;
    if (bout.mayCall) return { key: pad ? 'B' : 'E', text: 'call him out', sign: 'duel' };
    if (me.quarry && (me.mover.mode === 'hang' || me.mover.mode === 'air')) return { key: pad ? 'X' : 'left', text: 'strike from the shadow', sign: 'shadow' };
    const quiet = fight.foes(me).find((o) => !o.aware && me.reach(o) < 2.6 && Math.abs(Math.sin((me.bearing(o) - me.mover.heading) / 2)) < 0.68);
    if (quiet) return { key: pad ? 'X' : 'left', text: 'strike from the shadow', sign: 'shadow' };
    const weak = fight.foes(me).find((o) => o.broken && me.reach(o) < 2.6 && o.act?.name !== 'spent');
    if (weak) return { key: pad ? 'X' : 'left', text: weak.finishable ? 'end it' : 'strike', sign: weak.finishable ? 'end' : 'strike' };
    if (other) return { key: pad ? 'B' : 'E', ...other };
    if (me.mover.within || (me.mover.mode === 'hang' && me.mover.grip?.hold.over && !me.mover.grip.from)) return { key: pad ? 'B' : 'E', text: 'climb', sign: 'climb' };
    return null;
  }

  /** Nobody is after him. */
  private get calm(): boolean {
    return this.roam ? this.roam.calm : this.fight.hunters().length === 0;
  }

  /** Esc, or the window lost the mouse. This works at any time, even in the middle of a blow. */
  pause(sheet: Sheet = 'pause'): void {
    if (this.still || this.tale || this.goal || this.dark || this.ended) return;
    if (this.wheel.open) this.wheel.end();
    this.fight.player.archer!.relax();
    this.still = true;
    this.input.page = true;
    this.menu.begin(sheet);
  }

  /** Shows one picture of how it began. E or Esc goes straight to the first night. */
  tell(picture: Picture): void {
    this.tale = { picture, t: 0 };
    this.pilot.idle = this.bout.asleep = true;
    const m = this.world.player.mover;
    m.place(picture.x, picture.z, picture.heading);
    if (picture.walks) m.drawn = true;
    this.look();
    this.rig.yaw = picture.heading + picture.turn;
  }
  private telling(dt: number): void {
    const { tale, input, pilot, world } = this;
    const { picture } = tale!;
    tale!.t += dt;
    input.poll(dt);
    pilot.x = picture.walks ? Math.sin(picture.heading) * 0.55 : 0;
    pilot.z = picture.walks ? Math.cos(picture.heading) * 0.55 : 0;
    world.step(dt);
    this.effects.step();
    if (this.told) return;
    if ((['interact', 'menu', 'jump', 'light'] as const).some((k) => input.presses.take(k))) this.told = 'all';
    else if (tale!.t > picture.seconds) this.told = 'one';
    // It closes before the next one opens.
    this.dark = tale!.t > picture.seconds - 0.6;
  }

  /** The first page: the island goes on behind it. */
  title(): void {
    this.resting = this.still = this.pilot.idle = this.bout.asleep = true;
    this.input.page = true;
    this.menu.begin('main');
  }
  private begin(): void {
    this.resting = this.pilot.idle = this.bout.asleep = false;
    this.fold();
    this.look();
    this.hud.title(this.menu.where.name, this.menu.where.night);
  }
  /** Everything is written down, and the window closes if the browser allows it. */
  private leave(): void {
    if (this.calm) this.roam?.keep();
    this.menu.farewell();
    setTimeout(() => window.close(), 700);
  }

  private get occupied(): boolean {
    return this.bout.phase === 'firstCut' || this.fight.player.dead;
  }

  /** Whoever stands between the eye and Toma, or right at the lens, thins out into loose letters. */
  private clear(dt: number): void {
    const eye = this.rig.camera.position;
    const { world, at } = this;
    const [dx, dz] = [at.x - eye.x, at.z - eye.z];
    const far = Math.max(0.1, Math.hypot(dx, dz));
    for (const [a, f] of world.fighters) {
      if (f.team === 0) continue;
      let want = 0;
      if (!f.dead && !f.away && !this.still) {
        const { x, y, z } = a.position;
        const s = f.figure.manner.scale;
        const along = ((x - eye.x) * dx + (z - eye.z) * dz) / far;
        const aside = Math.abs((x - eye.x) * dz - (z - eye.z) * dx) / far;
        // The line from the eye to his chest passes over somebody's head, or it does not.
        const line = eye.y + (at.y + 1.1 - eye.y) * clamp(along / far, 0, 1);
        const tall = 1 - smooth(1.75 * s, 2.05 * s, line - y);
        const before = (1 - smooth(0.3 * s, 0.75 * s, aside)) * smooth(0.2, 0.7, far - along) * smooth(-0.2, 0.3, along) * tall;
        const lens = 1 - smooth(0.9 * s, 1.7 * s, Math.hypot(x - eye.x, z - eye.z));
        want = Math.max(before * VIEW.thin.before, lens * tall * VIEW.thin.lens);
      }
      a.thin = damp(a.thin, want, want > a.thin ? 9 : 5, dt);
    }
  }

  unroll(tab: Tab): void {
    if (this.still || this.goal || this.dark || this.ended || this.occupied) return;
    this.nested = false;
    this.fight.player.archer!.relax();
    this.still = true;
    this.input.page = true;
    this.book.begin(tab, this.roam?.place.id ?? null, this.fight.player.pack!);
    this.hud.quiet = true;
  }

  private fold(): void {
    this.still = false;
    if (this.menu.open) this.menu.close();
    if (this.book.open) this.book.close();
    this.input.page = false;
  }

  /** What he chose behind Esc. */
  private decide(c: Choice): void {
    const { menu, book } = this;
    if (c.do === 'begin') {
      // Somebody who begins hears first what happened.
      if (this.journey && !this.menu.where.begun) {
        this.restart = true;
        this.input.page = false;
        return;
      }
      return this.begin();
    }
    if (c.do === 'exit') return this.leave();
    if (c.do === 'title') {
      if (this.calm) this.roam?.keep();
      this.home = true;
      return;
    }
    if (c.do === 'resume') return this.fold();
    if (c.do === 'more') {
      this.roam?.keep();
      this.more = true;
      this.input.page = false;
      return;
    }
    if (c.do === 'again') {
      this.restart = true;
      this.input.page = false;
      return;
    }
    if (this.occupied) return menu.refuse('not at this moment');
    menu.open = false;
    this.nested = true;
    book.begin(c.tab, this.roam?.place.id ?? null, this.fight.player.pack!);
  }

  /** The hands while the world stands still for a page. */
  private read(dt: number): void {
    const { input, book, menu, pipe } = this;
    const page = menu.open ? menu : book;
    const me = this.fight.player;
    input.poll(dt);
    const p = input.presses;
    if (input.device === 'keys' && input.pointer.inside) page.hover(input.pointer.x * pipe.text.cols, input.pointer.y * pipe.text.rows);
    const { x, y } = input.move;
    const pushed = Math.hypot(x, y) > 0.6;
    if (pushed && !this.stick) page.move(Math.abs(x) >= Math.abs(y) ? Math.sign(x) : 0, Math.abs(y) > Math.abs(x) ? -Math.sign(y) : 0);
    this.stick = pushed;
    const codes = input.typed();
    // The same page with a gamepad.
    for (const [a, code] of [['jump', 'KeyE'], ['light', 'KeyP'], ['interact', 'Escape'], ['menu', 'Escape'], ['map', 'Escape'], ['wheel', 'Tab'], ['dodge', 'WheelUp']] as const) if (p.take(a)) codes.push(code);
    for (const code of codes) {
      if (!this.still) return;
      if (menu.open) {
        const choice = menu.press(code);
        if (choice) this.decide(choice);
        continue;
      }
      const order = book.press(code, me);
      if (order) this.obey(order);
    }
  }

  /** Does what he decided on a page. */
  obey(o: Order): void {
    const { book, journey, roam, input } = this;
    const me = this.fight.player;
    const pack = me.pack!;
    const later = (): boolean => {
      if (this.calm) return false;
      book.answer('not while they hunt him', false);
      return true;
    };
    switch (o.do) {
      case 'close':
        if (!this.nested) return this.fold();
        book.open = false;
        return this.menu.begin();
      case 'hold':
        if (o.arms !== me.arms) me.wants = o.arms;
        else me.wants = null;
        book.answer('', true);
        break;
      case 'eat':
        if (!pack.items[o.item]) return book.answer('none left', false);
        pack.item = o.item;
        if (me.health >= me.kind.health) return book.answer('he is not hurt', false);
        this.fold();
        input.presses.press('heal');
        return;
      case 'improve': {
        const cost = pack.price(o.gear);
        if (cost === null) return book.answer('nothing better exists', false);
        if (later()) return;
        if (!pack.improve(o.gear)) return book.answer(`${cost - pack.coins} coins short`, false);
        me.fit();
        if (o.gear === 'armour') {
          me.health = Math.min(me.kind.health, me.health + GAIN.health);
          this.world.dress(pack.gear.armour, pack.arms);
        }
        book.answer('', true);
        break;
      }
      case 'buy': {
        const it = ITEMS[o.item];
        if (later()) return;
        if (pack.items[o.item] >= it.most) return book.answer('no room for more', false);
        if (!pack.buy(o.item)) return book.answer(`${it.cost - pack.coins} coins short`, false);
        book.answer('', true);
        break;
      }
      case 'arrows':
        if (later()) return;
        if (pack.arrows >= QUIVER.most) return book.answer('no room for more', false);
        if (!pack.bundle()) return book.answer(`${QUIVER.cost - pack.coins} coins short`, false);
        book.answer('', true);
        break;
      case 'ping': {
        const here = o.to === roam!.place.id;
        if (!opened(journey!).has(o.to)) return book.answer('', false);
        journey!.ping = here || journey!.ping === o.to ? null : o.to;
        book.answer(here ? 'he is standing there' : journey!.ping ? `marked: ${PLACES[o.to].name}. a blue light shows the way` : 'mark taken away', !here);
        break;
      }
      case 'go':
        if (o.to === roam!.place.id) return this.fold();
        if (later()) return;
        if (!opened(journey!).has(o.to)) return book.answer('', false);
        if (!journey!.visited.has(o.to)) return book.answer('he has never been there. mark it, and walk the path first', false);
        roam!.keep();
        this.fold();
        return this.go(o.to, null);
    }
    roam?.keep();
  }

  view(dt: number, alpha: number): THREE.PerspectiveCamera {
    const { rig, world, pilot, bout, fight } = this;
    const me = world.player;
    const m = me.mover;
    me.seen(alpha, this.at);
    const flow = Math.min(fight.rate, this.wheel.open && !this.calm ? 0.3 : 1);
    this.flow = flow < this.flow ? flow : this.flow > 0.98 ? 1 : damp(this.flow, flow, 14, dt);
    const look = this.input.takeLook();
    if (this.still && (this.book.open || this.menu.open)) this.read(dt);
    const aiming = fight.player.archer!.steady;
    if (this.wheel.open) this.wheel.push(look.x, look.y);
    // Past an arrow the world turns more slowly.
    else if (!this.still) rig.turn(look.x * (aiming ? 0.55 : 1), look.y * (aiming ? 0.55 : 1));
    const act = fight.player.act;
    const near = fight.hunters().filter((f) => fight.player.reach(f) < 9).length;
    if (this.resting) rig.yaw += dt * 0.05;
    if (this.tale) rig.yaw += dt * this.tale.picture.drift;
    rig.crowd = clamp((fight.hunters().filter((f) => fight.player.reach(f) < VIEW.crowd.within).length - 1) / 2, 0, 1);
    const close = fight.hunters().filter((f) => fight.player.reach(f) < 9);
    rig.fighting = close.length > 0;
    const [tx, tz] = [close.reduce((n, f) => n + (f.x - m.x) / fight.player.reach(f), 0), close.reduce((n, f) => n + (f.mover.z - m.z) / fight.player.reach(f), 0)];
    rig.threat = Math.hypot(tx, tz) > 0.3 ? Math.atan2(tx, tz) : null;
    rig.room = m.passing || m.mode === 'hang' || m.mode === 'climb' ? null : this.world.chamber(m);
    rig.follow = this.input.device === 'pad';
    rig.wall = m.mode === 'hang';
    rig.through = m.passing;
    rig.mode = this.tale ? 'tale' : this.resting ? 'title' : this.since > 1.5 ? 'beacon' : this.roam?.talking ? 'talk' : act?.name === 'finisher' || act?.name === 'firstCut' ? 'finish' : bout.phase === 'firstCut' ? 'firstCut' : aiming ? 'aim' : pilot.target ? (near > 1 || bout.boss ? 'group' : 'duel') : m.mode === 'hang' ? 'climb' : m.crouched ? 'stealth' : m.running && m.speed > 3 ? 'run' : near > 1 ? 'group' : 'explore';
    const other = this.roam?.partner ?? pilot.target ?? (act?.name === 'finisher' ? (act.target!.figure as Actor) : null);
    const target = other && !(aiming && other === pilot.target) ? other.seen(alpha, this.aim) : null;
    rig.update(dt, { at: this.at, heading: m.heading, speed: m.speed }, target);
    // With a wall right behind him the view is inside his collar: better without him.
    if (this.world.player.hidden !== rig.close) this.world.player.hidden = rig.close;
    this.clear(dt);
    const d = rig.camera.position.distanceTo(this.at);
    setVeil(this.at.x, this.at.y + (m.crouched ? 0.75 : 1.15), this.at.z, clamp(d * 0.2, 0.3, 0.75));
    // Whoever fights him must not vanish behind a banner either.
    const foe = (bout.phase === 'firstCut' ? bout.rival : null) ?? fight.hunters().filter((f) => fight.player.reach(f) < 9).sort((a, b) => fight.player.reach(a) - fight.player.reach(b))[0];
    // Through cloth and leaves only: a wall hides whoever is behind it.
    const eye = rig.camera.position;
    const seen = !!foe && this.world.solids.clear(eye.x, eye.y, eye.z, foe.x, foe.mover.y + 1.2, foe.z, 0.02) > 0.97;
    if (foe && seen) this.foeAt.set(foe.x, foe.mover.y + 1.2, foe.z);
    // A wall closes the gap at once, otherwise it opens and closes softly.
    this.gap = foe && !seen ? 0 : damp(this.gap, seen ? clamp(d * 0.12, 0.25, 0.42) : 0, 8, dt);
    if (this.gap > 0.05) setVeilToo(this.foeAt.x, this.foeAt.y, this.foeAt.z, this.gap);
    else setVeilToo(0, 0, 0, 0);
    // The picture itself reacts: a hit drains it, falling darkens it.
    const L = this.pipe.look;
    const lost = bout.phase === 'lost' ? smooth(20, 110, bout.frame) : 0;
    this.light = damp(this.light, this.dark ? 0 : 1, this.dark ? 7 : 2.6, dt);
    this.hurt = Math.max(0, this.hurt - dt * 3.2);
    const weak = 1 - smooth(0.1, 0.35, fight.player.health / fight.player.kind.health);
    // The brighter the fire, the less the eye has to open.
    if (this.night > 1) this.night = damp(this.night, this.journey?.lit ? 1 : NIGHT - (NIGHT - 1) * this.world.catching, 0.9, dt);
    L.exposure.value = this.base.exposure * 2 ** ((this.settings.now.bright - 5) * 0.16) * this.night * this.light * (1 - 0.72 * lost) * (1 - 0.28 * this.hurt);
    L.saturation.value = this.base.saturation * (1 - 0.8 * lost) * (1 - 0.3 * weak) * (1 - 0.35 * this.hurt) * (1 - 0.25 * bout.hush);
    return rig.camera;
  }

  write(dt: number): void {
    const { input } = this;
    const { text } = this.pipe;
    text.clear();
    if (this.book.open) {
      this.book.draw(text, dt, this.fight.player, this.journey, this.roam && { place: this.roam.place.id, heading: this.world.player.heading }, input.device === 'pad');
      return;
    }
    if (this.menu.open) return this.menu.draw(text, dt, this.fight.player, input.device === 'pad');
    if (this.tale) return this.caption();
    if (this.dark) return;
    if (this.since >= 0) {
      this.ending();
      return;
    }
    this.hud.quiet = this.wheel.open;
    this.hud.draw(dt, this.rig.camera, this.target);
    if (this.wheel.open) this.wheel.draw(text, dt, this.fight.player.arms, this.fight.player.pack!);
    this.effects.dizzy();
    this.effects.flying();
  }

  private caption(): void {
    const { text } = this.pipe;
    const { picture, t } = this.tale!;
    if (t > picture.seconds - 0.2) return;
    let row = 100;
    for (const [from, to, words, color] of picture.lines) {
      if (t >= to) continue;
      const size = 2;
      const rows: string[] = [''];
      for (const w of words.split(' ')) {
        if (rows.at(-1)!.length + w.length > 58) rows.push('');
        rows[rows.length - 1] += `${rows.at(-1) ? ' ' : ''}${w}`;
      }
      for (const r of rows) {
        const line = ` ${r} `;
        if (t >= from) text.write(Math.round(text.cols / 2 - (line.length * size) / 2), row, line.slice(0, Math.ceil((t - from) * 44)), color ?? 'paper', size, 0.7);
        row += 4;
      }
    }
    text.write(text.cols - 26, text.rows - 6, this.input.device === 'pad' ? ' B: skip ' : ' E: skip ', 'dim', 2, 0.6);
  }

  /** The fire has caught. What it was for is told in a few lines, and then he may go on walking. */
  private ending(): void {
    const { text } = this.pipe;
    const { since } = this;
    for (const l of FINAL) {
      if (since < l.from || since >= l.to) continue;
      const line = ` ${l.text(this.journey!.boats)} `;
      const size = l.size ?? 2;
      text.write(Math.round(text.cols / 2 - (line.length * size) / 2), l.row, line, l.color ?? 'paper', size, 0.62);
    }
    if (since > FINAL[FINAL.length - 1]!.to) this.since = -1;
  }
  get ended(): boolean {
    return this.since >= 0;
  }

  dispose(): void {
    this.roam?.dispose();
    this.effects.dispose();
    this.pipe.look.exposure.value = this.base.exposure;
    this.pipe.look.saturation.value = this.base.saturation;
    this.world.dispose();
  }
}
