// A game that stays open and is played a few seconds at a time, for a tester who needs time to think.
// Between commands the world stands still. hold, tap, down, up, mouse, click, wheel and monkey are real keys and a real mouse,
// sent through the browser. go, fight, turn and face are helpers that press keys inside the page.
//
//   node tools/tester.mjs open 5191 'new&at=village' combat      starts a game (run it in the background; it closes after 15 quiet minutes);
//                                                         the last word is who plays, for the workshop page (studio/crew.json)
//   node tools/tester.mjs 5191 'hold w+Shift 1500; shot a' plays it and prints what happened
//   node tools/tester.mjs 5191 close
//
// Commands, separated by ;
//   hold w+Shift 800     keys for so many milliseconds (w a s d Shift Space c q e f r b g t 1 2 3 4 z x v Tab m i Escape, left right middle)
//   tap q                one press          down w / up w     until told otherwise
//   turn 90              look so many degrees to the right      tilt 10    down      face x z    toward a spot
//   wheel 1              one notch down, -1 up                  wait 500
//   mouse 200 0          moves the real mouse so many pixels    click 640 360    clicks there, in pixels of 1600 x 900
//   say climbs the tower tells the workshop what you are doing; do this whenever it changes
//   monkey 20 [seed]     presses everything at random for so many seconds, loses releases and the window on the way, then lets go
//                        and checks that he stands, the view rests, and W, the mouse and the left button work again
//   lose                 the window loses the keyboard and gets it back, as when another window is clicked
//   go x z [run|walk]    walks there like someone who looks where he is going; says so when he gets stuck
//   fight 20 [good|poor|none]   fights whoever is awake for so many seconds; how well he answers the yellow and red signs
//   shot name            picture, captures/tester/<port>-name.png
//   film name 6 900      six small pictures over so many ms on one sheet, to judge a movement; keys set with `down` go on
//   state                everything about where he stands        near       people, finds, chests, towers, exits, enemies, works close by
//   put x z [degrees]    sets him down somewhere (not a move a player has)     quiet   nobody hunts him any more
//   bow                  gives him the bow and 24 arrows, as the gold chest in the harbour tower does; archers then stand in their places (3 draws it)
//   give bronzeKey       gives him a key (or goldKey)
//   open ?query          loads another page of the game, for example  open new&at=cape
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { CREW, LIVE, live } from '../studio/log.mjs';

const [first, second = '', query = 'new', who = ''] = process.argv.slice(2);
if (first !== 'open') {
  const r = await fetch(`http://127.0.0.1:${first}/`, { method: 'POST', body: second }).catch(() => null);
  console.log(r ? await r.text() : `Nothing is open on ${first}.`);
  process.exit(r?.ok ? 0 : 1);
}

if (who && !CREW.some((c) => c.id === who)) throw new Error(`Nobody is called ${who}`);
mkdirSync('captures/tester', { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5173/';
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 400)));
page.on('pageerror', (e) => errors.push(e.stack?.slice(0, 600) ?? e.message));

/** Runs in the page: a pair of hands, and a notebook. */
function hands() {
  const CODES = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', Shift: 'ShiftLeft', left: 'Mouse0', middle: 'Mouse1', right: 'Mouse2', 1: 'Digit1', 2: 'Digit2', 3: 'Digit3', 4: 'Digit4' };
  const code = (k) => CODES[k] ?? (k.length === 1 ? `Key${k.toUpperCase()}` : k);
  const canvas = document.querySelector('canvas');
  let mask = 0;
  const key = (k, on) => {
    const c = code(k);
    if (c.startsWith('Mouse')) mask = on ? mask | [1, 4, 2][+c[5]] : mask & ~[1, 4, 2][+c[5]];
    if (c.startsWith('Mouse')) (on ? canvas : window).dispatchEvent(new MouseEvent(on ? 'mousedown' : 'mouseup', { button: +c[5], buttons: mask, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true, cancelable: true }));
    else window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true, cancelable: true }));
  };
  const play = () => window.beacon.play;
  const me = () => play().fight.player;
  const known = new WeakSet();
  let log = [], frames = [], path = 0, last = null, began = performance.now(), froze = false, top = 0;
  const say = (t) => log.push(`${((performance.now() - began) / 1000).toFixed(2)}s ${t}`);
  const name = (f) => (f === me() ? 'me' : `${f.kind.name}#${play().fight.fighters.indexOf(f)}`);
  const meet = () => {
    const p = play();
    if (!p?.fight || known.has(p)) return;
    known.add(p);
    const e = p.fight.events;
    e.on('tell', ({ who, tell }) => say(`${name(who)} shows ${tell}`));
    e.on('blow', (b) => say(`${name(b.from)} ${b.move} -> ${name(b.to)}: ${b.outcome}${b.crit ? ' CRIT' : ''} (${name(b.to)} ${Math.round(b.to.health)})`));
    e.on('riposte', ({ who, perfect, stun }) => say(`turned back on ${name(who)}${perfect ? ', perfect' : ''}${stun ? ', stunned' : ''}`));
    e.on('broken', ({ who }) => say(`${name(who)} broken`));
    e.on('shattered', () => say('my block gave way'));
    e.on('dead', ({ who }) => say(`${name(who)} dead`));
    e.on('heal', ({ item }) => say(`heal ${item}`));
    e.on('swap', ({ who, arms }) => who === me() && say(`weapon ${arms}`));
    e.on('skill', ({ who, name: n }) => say(`${name(who)} skill ${n}`));
    e.on('phase', ({ stage }) => say(`boss stage ${stage}`));
    e.on('wake', ({ who }) => say(`${name(who)} notices me`));
    p.bout.events.on('camp', ({ camp }) => say(`camp "${camp.title}" comes`));
    p.bout.events.on('cleared', ({ camp }) => say(`camp "${camp.title}" beaten`));
    p.bout.events.on('lost', () => say('I died'));
    p.roam?.events.on('take', ({ what }) => say(`took ${JSON.stringify(what)}`));
    p.roam?.events.on('talk', ({ person }) => say(`talking to ${person.name}`));
    p.roam?.events.on('leave', ({ exit }) => say(`left for ${exit.to}`));
    p.roam?.events.on('work', ({ work }) => say(`did: ${work.text}`));
  };
  let was = '';
  const tick = (now) => {
    requestAnimationFrame(tick);
    const p = play();
    if (!p?.fight) return;
    meet();
    if (last && !froze) {
      frames.push(now - last.t);
      const m = me().mover;
      const step = Math.hypot(m.x - last.x, m.z - last.z);
      if (step > 1.5) say(`jumped ${step.toFixed(1)} m in one picture`);
      path += step; top = Math.max(top, m.speed);
      const mode = `${m.mode}${m.crouched ? ' crouched' : ''}${m.running ? ' running' : ''}${m.onBeam ? ' on beam' : ''}`;
      if (mode !== was) say(mode);
      was = mode;
    }
    const m = me().mover;
    last = { t: now, x: m.x, z: m.z };
  };
  requestAnimationFrame(tick);
  const until = (ms, each) => new Promise((ok) => {
    const from = performance.now();
    const go = (now) => { if (now - from >= ms || each?.(now - from) === false) ok(); else requestAnimationFrame(go); };
    requestAnimationFrame(go);
  });
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const look = (right, down = 0) => { const t = play().input.turned; t.x += right; t.y += down; };
  const turn = (right, down) => { const n = Math.max(4, Math.round(Math.abs(right || down) / 0.12)); let i = 0; return until(3000, () => { look(right / n, down / n); return ++i < n; }); };
  const toward = (x, z) => wrap(play().rig.yaw - Math.atan2(x - me().mover.x, z - me().mover.z));
  const awake = () => play().fight.fighters.slice(1).filter((f) => !f.dead && !f.away && f.aware);
  window.hands = {
    key,
    thaw() { const p = play(); began = performance.now(); log = []; frames = []; path = 0; top = 0; if (froze && !p.book?.open && !p.menu?.open) p.still = false; froze = false; meet(); },
    freeze() { const p = play(); if (p?.fight && !p.still) { p.still = true; froze = true; } },
    report() {
      frames.sort((a, b) => a - b);
      const at = (q) => (frames[Math.floor(frames.length * q)] ?? 0).toFixed(1);
      return { log, path: +path.toFixed(1), topSpeed: +top.toFixed(1), pictureMs: `usual ${at(0.5)}, slow ${at(0.95)}, worst ${at(0.999)}` };
    },
    wait: (ms) => until(ms),
    hold: async (keys, ms) => { for (const k of keys) key(k, true); await until(ms); for (const k of keys) key(k, false); },
    turn: (deg, down = 0) => turn((deg * Math.PI) / 180, (down * Math.PI) / 180),
    face: async (x, z) => turn(toward(x, z), 0),
    async go(x, z, how = 'run') {
      const away = () => Math.hypot(x - me().mover.x, z - me().mover.z);
      let best = away(), since = performance.now(), stuck = '';
      if (how === 'run') key('Shift', true);
      key('w', true);
      const p = play();
      await until(25000, () => {
        if (play() !== p) return false;
        const d = away();
        if (d < 0.9) return false;
        look(toward(x, z) * 0.2);
        if (d < best - 0.15) { best = d; since = performance.now(); }
        else if (performance.now() - since > 1600) { stuck = `STUCK at ${me().mover.x.toFixed(1)}, ${me().mover.z.toFixed(1)}, ${d.toFixed(1)} m short`; return false; }
        return true;
      });
      key('w', false); key('Shift', false);
      if (stuck) say(stuck); else if (play() === p) say(`arrived, ${away().toFixed(1)} m from it`);
    },
    async fight(seconds, skill = 'good') {
      const p = play();
      const [miss, slow] = { good: [0.1, 230], poor: [0.45, 330], none: [1, 0] }[skill];
      let due = null, up = 0, next = 0, seed = 7;
      const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const tell = ({ who, tell: t }) => { if (t !== 'none' && who.reach(me()) < 6 && chance() > miss) due = { t, at: performance.now() + slow + chance() * 90 }; };
      p.fight.events.on('tell', tell);
      if (!me().mover.drawn) { key('1', true); key('1', false); }
      await until(seconds * 1000, () => {
        const now = performance.now();
        if (play() !== p || me().dead) return false;
        if (up && now > up) { key('right', false); up = 0; }
        const foe = awake().sort((a, b) => me().reach(a) - me().reach(b))[0];
        if (!foe) return p.fight.hunters().length > 0;
        const d = me().reach(foe);
        if (!p.pilot.target) { look(toward(foe.x, foe.z) * 0.3); if (d < 11 && Math.random() < 0.05) { key('middle', true); key('middle', false); } }
        key('w', d > 2.1);
        if (due && now > due.at) {
          if (due.t === 'red') { key('q', true); key('q', false); } else if (!up) { key('right', true); up = now + 260; }
          due = null; next = now + 250;
        } else if (!due && !up && d < 2.6 && now > next) {
          const k = chance() < 0.8 ? 'left' : 'f';
          key(k, true); key(k, false); next = now + 240 + chance() * 260;
        }
        if (me().health < 40 && chance() < 0.05) { key('r', true); key('r', false); }
        return true;
      });
      for (const k of ['w', 'right']) key(k, false);
      say(`fight over: me ${Math.round(me().health)}, awake ${awake().map((f) => `${name(f)} ${Math.round(f.health)}`).join(', ') || 'nobody'}`);
    },
    state() {
      const p = play(); const m = me().mover; const g = p.roam?.goal;
      return { place: p.roam?.place.id, x: +m.x.toFixed(1), y: +m.y.toFixed(1), z: +m.z.toFixed(1), ground: +p.world.def.terrain.height(m.x, m.z).toFixed(1), looks: Math.round((p.rig.yaw * 180) / Math.PI), mode: m.mode, drawn: m.drawn, arms: me().arms, health: Math.round(me().health), breath: p.pilot.stamina ?? undefined, bag: me().pack?.items, coins: me().pack?.coins, camera: p.rig.mode, target: p.target ? name(p.target) : null, prompt: p.hud.prompt?.text ?? null, speech: p.hud.speech ?? null, goal: g && { title: g.title, now: g.lines.find((l) => l.now)?.text }, phase: p.bout.phase, page: p.menu?.open ? 'menu' : p.book?.open ? 'book' : null };
    },
    near() {
      const p = play(); const m = me().mover; const place = p.roam?.place; if (!place) return {};
      const how = (o) => ({ x: +o.x.toFixed(1), z: +o.z.toFixed(1), m: Math.round(Math.hypot(o.x - m.x, o.z - m.z)) });
      return {
        bounds: place.bounds, chests: play().roam?.chests?.all.map((c) => ({ rarity: c.def.rarity, up: c.def.up, open: c.open, ...how(c) })), towers: place.towers?.map((t) => ({ floors: t.rooms.length, ...how(t) })), exits: place.exits.map((e) => ({ to: e.to, ...how(e) })), people: place.people.map((q) => ({ name: q.name, ...how(q) })), finds: place.finds.map((f) => ({ what: f.what, up: f.up, ...how(f) })), works: (place.works ?? []).map((w) => ({ text: w.text, ...how(w) })),
        enemies: p.fight.fighters.slice(1).filter((f) => !f.dead && !f.away).map((f) => ({ who: name(f), health: Math.round(f.health), aware: f.aware, ...how(f) })), falls: (p.world.def.falls ?? []).map(how),
      };
    },
    bow() { const p = play(); const k = me().pack; k.found.add('bow'); k.arrows = 24; p.world.dress(k.gear.armour, k.arms); p.bout.arm(true); },
    give(k) { me().pack.keys[k]++; },
    put(x, z, deg) { const p = play(); const h = deg === undefined ? me().mover.heading : (deg * Math.PI) / 180; me().mover.place(x, z, h); p.rig.yaw = h; p.pilot.target = null; p.look(); last = null; },
    quiet() { const p = play(); p.roam?.place.camps.forEach((_, n) => (p.journey.clear(p.roam.place.id, n), p.bout.cleared.add(n))); for (const f of p.fight.fighters.slice(1)) f.away = true; p.bout.phase = 'over'; },
  };
}

async function load(q) {
  await page.goto(`${base}?${q.replace(/^\?/, '')}`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
  await page.evaluate(hands);
  await page.waitForTimeout(700);
}

const NAMES = { Shift: 'ShiftLeft', space: 'Space' };
const BUTTONS = ['left', 'middle', 'right'];
/** A real key or button, as the browser gets it from the keyboard. */
async function real(k, on) {
  if (BUTTONS.includes(k)) return page.mouse[on ? 'down' : 'up']({ button: k });
  return page.keyboard[on ? 'down' : 'up'](NAMES[k] ?? (/^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : /^\d$/.test(k) ? `Digit${k}` : k));
}
const spot = { x: 800, y: 450 };
async function shove(dx, dy) {
  // Held or not, the pointer stays well inside the window.
  if (spot.x + dx < 40 || spot.x + dx > 1560) spot.x = 800;
  if (spot.y + dy < 40 || spot.y + dy > 860) spot.y = 450;
  await page.mouse.move((spot.x += dx), (spot.y += dy), { steps: 6 });
}
async function lose() {
  await page.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); });
}
const look = () => page.evaluate(() => { const p = window.beacon.play; const m = p.fight.player.mover; return { x: m.x, z: m.z, yaw: p.rig.yaw, block: p.pilot.block, dead: p.fight.player.dead, title: p.resting, still: p.still, menu: !!p.menu?.open, book: !!p.book?.open, act: !!p.fight.player.act }; });
/** Closes whatever is open, as a player would. */
async function shut() {
  for (let i = 0; i < 6; i++) { const s = await look(); if (!s.still && !s.menu && !s.book) return true; await page.keyboard.press('Escape'); await page.waitForTimeout(350); }
  return false;
}
async function monkey(seconds, seed) {
  let n = seed || 1;
  const chance = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(chance() * a.length)];
  const KEYS = ['w', 'a', 's', 'd', 'w', 'Shift', 'Space', 'q', 'e', 'f', 'c', 't', 'r', 'g', '1', '2', '3', '4', 'z', 'x', 'v', 'b', 'Tab', 'j', 'k', 'l', 'ArrowLeft', 'ArrowRight', 'm', 'i', 'Escape', 'Control', 'Alt', ...BUTTONS];
  const down = new Set(), done = [];
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    const d = chance();
    if (d < 0.12) { await shove(Math.round((chance() - 0.5) * 700), Math.round((chance() - 0.5) * 120)); continue; }
    if (d < 0.14) { await lose(); down.clear(); done.push('lose'); continue; }
    const k = pick(KEYS);
    done.push(k);
    if (down.has(k)) { down.delete(k); await real(k, false); } else { down.add(k); await real(k, true); if (chance() < 0.6) { await page.waitForTimeout(chance() * 160); down.delete(k); await real(k, false); } }
  }
  for (const k of ['w', 'a', 's', 'd', 'Shift', 'Space', 'c', 'Tab', 'q', 'e', 'f', 'j', 'k', 'l', 'ArrowLeft', 'ArrowRight', 'Control', 'Alt', ...down]) await real(k, false);
  for (const k of BUTTONS) await real(k, false);
  const out = [];
  // The last button of the pause page leads to the title page. From there he goes on as a player would.
  if ((await look()).title) { done.push('(title page)'); await page.waitForTimeout(500); for (let i = 0; i < 8 && (await look()).title; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(700); } }
  if (!(await shut())) out.push(`WRONG no way back into the game: ${JSON.stringify(await look())}`);
  // Nobody disturbs the check, and he starts alive on open ground.
  await page.evaluate(() => { const p = window.beacon.play; for (const f of p.fight.fighters) if (f.team === 1) f.away = true; });
  await page.waitForTimeout(1600);
  const turned = (a, b) => Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw)));
  const went = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const a = await look();
  if (a.dead) return ['he died on the way, nothing to check'];
  await page.waitForTimeout(900);
  const b = await look();
  if (went(a, b) > 0.08) out.push(`WRONG he walks by himself, ${went(a, b).toFixed(2)} m`);
  if (turned(a, b) > 0.03) out.push(`WRONG the view turns by itself, ${turned(a, b).toFixed(2)}`);
  if (b.block) out.push('WRONG he blocks by himself');
  let far = 0;
  for (const k of ['w', 's', 'a', 'd']) { const c = await look(); await real(k, true); await page.waitForTimeout(600); await real(k, false); far = Math.max(far, went(c, await look())); }
  if (far < 0.6) out.push(`WRONG the walking keys do nothing, ${far.toFixed(2)} m`);
  const c = await look();
  await shove(220, 0); await page.waitForTimeout(200);
  if (turned(c, await look()) < 0.1) out.push('WRONG the mouse does not turn the view');
  await real('1', true); await real('1', false); await page.waitForTimeout(900);
  await real('left', true); await page.waitForTimeout(60); await real('left', false);
  let struck = false;
  for (let i = 0; i < 12 && !struck; i++) { await page.waitForTimeout(25); struck = (await look()).act; }
  if (!struck) out.push('WRONG the left button does not strike');
  return out.length ? [...out, `seed ${seed || 1}, the last presses: ${done.slice(-40).join(' ')}`] : [`monkey ${seconds} s, seed ${seed || 1}: ${done.length} presses, everything obeys`];
}

await load(query);
await page.evaluate(() => window.hands.freeze());

const call = (fn, ...a) => page.evaluate(([f, args]) => window.hands[f](...args), [fn, a]);
const num = (a) => a.map((v) => (Number.isNaN(Number(v)) ? v : Number(v)));
async function run(line, said) {
  const [what, ...a] = line.split(/\s+/);
  const keys = (a[0] ?? '').split('+');
  if (what === 'hold' || what === 'tap') { for (const k of keys) await real(k, true); await page.waitForTimeout(what === 'tap' ? 60 : Number(a[1] ?? 300)); for (const k of keys) await real(k, false); }
  else if (what === 'down' || what === 'up') for (const k of keys) await real(k, what === 'down');
  else if (what === 'mouse') await shove(Number(a[0] ?? 0), Number(a[1] ?? 0));
  else if (what === 'click') await page.mouse.click((spot.x = Number(a[0])), (spot.y = Number(a[1])));
  else if (what === 'lose') await lose();
  else if (what === 'monkey') said.push(...(await monkey(Number(a[0] ?? 15), Number(a[1] ?? 1))));
  else if (what === 'say') { if (who) live(who, { doing: a.join(' '), state: 'working' }); }
  else if (what === 'turn') await call('turn', Number(a[0]));
  else if (what === 'tilt') await call('turn', 0, Number(a[0]));
  else if (what === 'give') await call(what, a[0]);
  else if (['wait', 'go', 'fight', 'put', 'quiet', 'bow', 'face'].includes(what)) await call(what, ...num(a));
  else if (what === 'wheel') { await page.mouse.wheel(0, 120 * Number(a[0] ?? 1)); await page.waitForTimeout(120); }
  else if (what === 'state' || what === 'near') said.push(`${what}: ${JSON.stringify(await call(what))}`);
  else if (what === 'open') await load(a[0] ?? 'new');
  else if (what === 'shot') { const f = `captures/tester/${second}-${a[0] ?? 'now'}.png`; await page.screenshot({ path: f }); said.push(f); }
  else if (what === 'film') {
    const [n, ms] = [Number(a[1] ?? 6), Number(a[2] ?? 900)];
    // Pictures are taken in the page, so taking them does not slow the game down.
    const url = await page.evaluate(async ([count, span]) => {
      const src = document.querySelector('canvas');
      const [w, h, cols] = [800, 450, 3];
      const sheet = new OffscreenCanvas(w * cols, h * Math.ceil(count / cols));
      const c = sheet.getContext('2d');
      const from = performance.now();
      const shots = [];
      for (let i = 0; i < count; i++) {
        await window.hands.wait(Math.max(0, from + (i * span) / Math.max(1, count - 1) - performance.now()));
        shots.push(await createImageBitmap(src));
      }
      shots.forEach((s, i) => c.drawImage(s, (i % cols) * w, Math.floor(i / cols) * h, w, h));
      const bytes = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer());
      let t = '';
      for (let i = 0; i < bytes.length; i += 32768) t += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(t);
    }, [n, ms]);
    const f = `captures/tester/${second}-${a[0]}.png`;
    (await import('node:fs')).writeFileSync(f, Buffer.from(url, 'base64'));
    said.push(f);
  } else said.push(`? ${line}`);
}

/** What the workshop page shows of this game. */
async function tell() {
  if (!who) return;
  const place = await page.evaluate(() => window.beacon.play?.roam?.place.id);
  live(who, { state: 'working', ...(place && { place }) });
  await page.screenshot({ path: join(LIVE, `${who}.jpg`), type: 'jpeg', quality: 60 });
}
const leave = () => { if (who) live(who, { state: 'resting' }); process.exit(0); };
await tell();

let idle;
const rest = () => { clearTimeout(idle); idle = setTimeout(leave, 15 * 60e3); };
rest();
let queue = Promise.resolve();
createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    rest();
    if (body.trim() === 'close') { res.end('closed'); void browser.close().then(leave); return; }
    queue = queue.then(async () => {
      const said = [];
      errors.length = 0;
      try {
        await call('thaw');
        for (const line of body.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) await run(line, said);
        const r = await call('report');
        said.push(...r.log, `moved ${r.path} m, top speed ${r.topSpeed}, ms per picture: ${r.pictureMs}`);
        await call('freeze');
        await tell();
      } catch (e) { said.push(`FAILED: ${e.message.slice(0, 500)}`); res.statusCode = 500; }
      if (errors.length) said.push(`ERRORS IN THE GAME: ${[...new Set(errors)].join(' | ')}`);
      res.end(said.join('\n'));
    });
  });
}).listen(Number(second), '127.0.0.1', () => console.log(`open on ${second}`));
