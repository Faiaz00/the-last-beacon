// Real keys and a real mouse, sent through the browser as a keyboard sends them, and the accidents that happen to them.
//   node tools/hands.mjs                 every check, about half a minute
//   BASE=http://localhost:5173/ node tools/hands.mjs edge drift
import { chromium } from '@playwright/test';

const base = process.env.BASE ?? 'http://localhost:5173/';
const only = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
let wrong = 0;

async function table() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => { wrong++; console.log('  error', e.message); });
  await page.goto(`${base}?new&at=village`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await page.waitForTimeout(700);
  const cdp = await context.newCDPSession(page);
  const read = () => page.evaluate(() => {
    const p = window.beacon.play;
    const m = p.fight.player.mover;
    return { x: m.x, z: m.z, yaw: p.rig.yaw, pitch: p.rig.pitch, speed: m.speed, block: p.pilot.block, still: p.still, act: p.fight.player.act?.kind ?? null, drawn: m.drawn, target: !!p.pilot.target, locked: !!document.pointerLockElement, light: p.light };
  });
  return { page, cdp, read, close: () => context.close() };
}
const turned = (a, b) => Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)));
const went = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
/** Nobody hunts him meanwhile, and he stands in the open. */
const calm = (t) => t.page.evaluate(() => { for (const f of window.beacon.play.fight.fighters) if (f.team === 1) f.away = true; });
/** Lets go of the mouse without opening the pause page. */
const unlock = (t) => t.page.evaluate(async () => { const c = document.querySelector('canvas'); c.requestPointerLock = undefined; const { input } = window.beacon.play; const f = input.onLetGo; input.onLetGo = () => {}; document.exitPointerLock(); await new Promise((r) => setTimeout(r, 200)); input.onLetGo = f; });

const checks = {
  async refused(t) {
    // The browser will not hold the mouse: the game goes on without it.
    await unlock(t);
    await t.page.evaluate(() => { const c = document.querySelector('canvas'); c.requestPointerLock = () => { document.dispatchEvent(new Event('pointerlockchange')); return Promise.reject(new Error('no')); }; });
    const a = await t.read();
    await t.page.keyboard.down('w');
    await t.page.waitForTimeout(900);
    await t.page.keyboard.up('w');
    const b = await t.read();
    return [went(a, b) > 1 && !b.still, `the browser refuses to hold the mouse: he walked ${went(a, b).toFixed(1)} m and the game ${b.still ? 'paused' : 'went on'}`];
  },
  async edge(t) {
    await unlock(t);
    await t.page.mouse.move(640, 360);
    await t.page.mouse.move(1275, 360, { steps: 8 });
    await t.page.waitForTimeout(300);
    const a = await t.read();
    await t.page.waitForTimeout(1500);
    const by = turned(a, await t.read());
    return [by < 0.05, `the pointer rests at the edge: the view turned ${by.toFixed(2)} by itself`];
  },
  async drift(t) {
    await t.page.keyboard.down('d');
    await t.page.waitForTimeout(400);
    const a = await t.read();
    let sum = 0, was = a;
    for (let i = 0; i < 10; i++) { await t.page.waitForTimeout(300); const n = await t.read(); sum += turned(was, n); was = n; }
    await t.page.keyboard.up('d');
    return [sum < 0.1, `three seconds sideways: the view turned ${sum.toFixed(2)} by itself`];
  },
  async command(t) {
    // macOS never says that a key was let go while Command is down.
    await t.page.keyboard.down('w');
    await t.page.waitForTimeout(400);
    await t.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Meta', code: 'MetaLeft', modifiers: 4, windowsVirtualKeyCode: 91 });
    await t.page.waitForTimeout(100);
    await t.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', modifiers: 0, windowsVirtualKeyCode: 91 });
    await t.page.waitForTimeout(500);
    const a = await t.read();
    await t.page.waitForTimeout(800);
    const by = went(a, await t.read());
    return [by < 0.1, `W let go under Command: he walked ${by.toFixed(1)} m on`];
  },
  async trackpad(t) {
    // Two fingers press, one finger lets go: down with the right button, up with the left.
    const at = { x: 640, y: 360 };
    await t.page.mouse.click(640, 360);
    await t.page.waitForTimeout(700);
    await t.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'right', buttons: 2, clickCount: 1, ...at });
    await t.page.waitForTimeout(400);
    const held = (await t.read()).block;
    await t.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, ...at });
    await t.page.waitForTimeout(300);
    const after = (await t.read()).block;
    return [held && !after, `a two-finger press let go with one finger: block ${held ? 'went up' : 'never went up'}, ${after ? 'and stays up for ever' : 'and came down'}`];
  },
  async control(t) {
    const out = [];
    for (const k of ['Control', 'Alt', 'Shift']) {
      await t.page.keyboard.down(k);
      const a = await t.read();
      await t.page.keyboard.down('w');
      await t.page.waitForTimeout(500);
      const by = went(a, await t.read());
      await t.page.keyboard.up('w');
      await t.page.keyboard.up(k);
      await t.page.waitForTimeout(300);
      if (by < 0.4) out.push(k);
    }
    return [!out.length, out.length ? `W is dead while ${out.join(' and ')} is down` : 'W works while Control, Alt or Shift is down'];
  },
  async focus(t) {
    await t.page.keyboard.down('w');
    await t.page.waitForTimeout(300);
    await t.page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await t.page.waitForTimeout(400);
    const a = await t.read();
    await t.page.waitForTimeout(400);
    const by = went(a, await t.read());
    await t.page.keyboard.up('w');
    if (!a.still || by > 0.05) return [false, 'the window lost the keyboard and the game went on without him'];
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(400);
    const b = await t.read();
    await t.page.keyboard.down('w');
    await t.page.waitForTimeout(500);
    const on = went(b, await t.read());
    await t.page.keyboard.up('w');
    return [!b.still && on > 0.4, `the window lost the keyboard: it paused, and after Esc he ${on > 0.4 ? 'walks again' : 'does not move'}`];
  },
  async pages(t) {
    // In and out of every page, keys held across it, and then every key has to work.
    const bad = [];
    for (const k of ['m', 'i', 'u', 'Escape', 'h']) {
      await t.page.keyboard.down('w');
      await t.page.waitForTimeout(150);
      await t.page.keyboard.press(k);
      await t.page.waitForTimeout(250);
      const open = (await t.read()).still;
      await t.page.keyboard.up('w');
      await t.page.keyboard.press(k === 'h' ? 'h' : 'Escape');
      await t.page.waitForTimeout(300);
      const a = await t.read();
      await t.page.waitForTimeout(400);
      const slid = went(a, await t.read());
      const b = await t.read();
      await t.page.keyboard.down('s');
      await t.page.waitForTimeout(450);
      const by = went(b, await t.read());
      await t.page.keyboard.up('s');
      await t.page.waitForTimeout(250);
      if (!open || a.still || slid > 0.25 || by < 0.3) bad.push(`${k}(open ${open}, shut ${!a.still}, slid ${slid.toFixed(1)}, walked ${by.toFixed(1)})`);
    }
    return [!bad.length, bad.length ? `after a page something is stuck: ${bad.join(' ')}` : 'map, bag, upgrades, pause and help open, shut and leave no key stuck'];
  },
  async through(t) {
    // Keys held down while a page opens and shuts go on counting.
    const bad = [];
    await calm(t);
    for (const [k, way] of [['i', 'd'], ['m', 'a'], ['Escape', 'd']]) {
      await t.page.keyboard.down('Shift');
      await t.page.keyboard.down(way);
      await t.page.waitForTimeout(300);
      await t.page.keyboard.press(k);
      await t.page.waitForTimeout(300);
      const a = await t.read();
      await t.page.waitForTimeout(200);
      const b = await t.read();
      await t.page.keyboard.press('Escape');
      await t.page.waitForTimeout(900);
      const c = await t.read();
      await t.page.keyboard.up(way);
      await t.page.keyboard.up('Shift');
      await t.page.waitForTimeout(400);
      const d = await t.read();
      if (went(a, b) > 0.05 || went(b, c) < 1.5 || d.speed > 0.3) bad.push(`${k}(moved behind it ${went(a, b).toFixed(2)}, then ran ${went(b, c).toFixed(1)} m, then stood ${d.speed.toFixed(1)})`);
    }
    return [!bad.length, bad.length ? `held keys and pages: ${bad.join(' ')}` : 'he runs on when a page shuts and the keys are still down'];
  },
  async dash(t) {
    // A dash right after a strike comes, whenever it was pressed.
    const lost = [];
    await t.page.keyboard.press('1');
    await t.page.waitForTimeout(900);
    for (const k of ['f', 'j']) for (const ms of [40, 90, 150, 240]) {
      await t.page.keyboard.press(k);
      await t.page.waitForTimeout(ms);
      await t.page.keyboard.press('q');
      let came = false;
      for (let i = 0; i < 22 && !came; i++) { await t.page.waitForTimeout(25); came = await t.page.evaluate(() => ['dodge', 'roll'].includes(window.beacon.play.fight.player.mover.mode)); }
      if (!came) lost.push(`${k} ${ms} ms`);
      await t.page.waitForTimeout(1300);
    }
    return [!lost.length, lost.length ? `a dash was forgotten after: ${lost.join(', ')}` : 'a dash comes after F and J, however soon'];
  },
  async blows(t) {
    const out = [];
    const tries = { 'left button': () => t.page.mouse.click(640, 360), F: () => t.page.keyboard.press('f'), J: () => t.page.keyboard.press('j') };
    await t.page.keyboard.press('1');
    await t.page.waitForTimeout(900);
    for (const [name, go] of Object.entries(tries)) for (const walk of [false, true]) {
      if (walk) await t.page.keyboard.down('w');
      await t.page.waitForTimeout(200);
      await go();
      let hit = false;
      for (let i = 0; i < 12 && !hit; i++) { await t.page.waitForTimeout(30); hit = (await t.read()).act === 'attack'; }
      if (walk) await t.page.keyboard.up('w');
      if (!hit) out.push(`${name}${walk ? ' while walking' : ''}`);
      await t.page.waitForTimeout(1100);
    }
    return [!out.length, out.length ? `no blow came from: ${out.join(', ')}` : 'left button, F and J strike, standing and walking'];
  },
  async handsfree(t) {
    // Without a mouse: arrows look, K blocks, L picks an enemy.
    const a = await t.read();
    await t.page.keyboard.down('ArrowRight');
    await t.page.waitForTimeout(500);
    await t.page.keyboard.up('ArrowRight');
    const b = await t.read();
    await t.page.waitForTimeout(500);
    const c = await t.read();
    await t.page.keyboard.press('1');
    await t.page.waitForTimeout(900);
    await t.page.keyboard.down('k');
    await t.page.waitForTimeout(200);
    const k = (await t.read()).block;
    await t.page.keyboard.up('k');
    const by = turned(a, b), on = turned(b, c);
    return [by > 0.4 && on < 0.15 && went(a, b) < 0.1 && k, `arrow key: the view turned ${by.toFixed(2)} and ${on.toFixed(2)} after it; K ${k ? 'blocks' : 'does nothing'}`];
  },
  async mouse(t) {
    await t.page.mouse.click(640, 360);
    await t.page.waitForTimeout(900);
    const a = await t.read();
    await t.page.mouse.move(740, 360, { steps: 10 });
    await t.page.waitForTimeout(200);
    const b = await t.read();
    await t.page.waitForTimeout(900);
    const c = await t.read();
    return [turned(a, b) > 0.1 && turned(b, c) < 0.02, `mouse ${a.locked ? 'held by the game' : 'free'}: the view turned ${turned(a, b).toFixed(2)}, and ${turned(b, c).toFixed(2)} after it rested`];
  },
};

const names = only.length ? only : Object.keys(checks);
const queue = [...names];
await Promise.all([0, 1, 2].map(async () => {
  for (let n; (n = queue.shift()); ) {
    const t = await table();
    await calm(t);
    const [ok, what] = await checks[n](t).catch((e) => [false, e.message.split('\n')[0]]);
    if (!ok) wrong++;
    console.log(ok ? 'ok   ' : 'WRONG', n.padEnd(10), what);
    await t.close();
  }
}));
await browser.close();
console.log(wrong ? `${wrong} wrong` : 'all right');
process.exit(wrong ? 1 : 0);
