// Runs and crouches with real keys while weapons change, measures his speed and takes pictures. Usage: node tools/handling.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/handling', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const problems = [];
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text().slice(0, 400)));
page.on('pageerror', (e) => problems.push(e.message));
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?place=1`);
await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
await page.waitForTimeout(500);
await page.evaluate(() => { const { play } = window.beacon; play.input.capture = () => {}; });
await page.mouse.move(960, 540);
const state = () => page.evaluate(() => { const p = window.beacon.play.fight.player; const m = p.mover; return { arms: p.arms, drawn: m.drawn, crouched: m.crouched, running: m.running, speed: +m.speed.toFixed(2) }; });
const watch = () => page.evaluate(() => { const m = window.beacon.play.fight.player.mover; window.low = 99; clearInterval(window.timer); window.timer = setInterval(() => (window.low = Math.min(window.low, m.speed)), 8); });
const low = () => page.evaluate(() => +window.low.toFixed(2));
const shot = (n) => page.screenshot({ path: `captures/handling/${n}.png`, clip: { x: 480, y: 130, width: 960, height: 800 } });
const check = (name, ok, more) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${JSON.stringify(more)}`); if (!ok) problems.push(name); };
await page.keyboard.down('KeyS'); await page.keyboard.down('ShiftLeft');
await page.waitForTimeout(500);
await watch();
for (const [i, d] of [[0, [0, 120]], [1, [120, 0]], [2, [120, 0]]]) {
  await page.mouse.wheel(d[0], d[1]);
  await page.waitForTimeout(150); await shot(`run-${i}a`);
  await page.waitForTimeout(350); await shot(`run-${i}b`);
}
const a = await state();
check('changes weapons on the run', a.drawn && a.running && (await low()) > 5, { ...a, low: await low() });
await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyS');
await page.waitForTimeout(400);
await page.keyboard.press('KeyC');
await page.keyboard.down('KeyW');
await page.waitForTimeout(500);
await watch();
for (const k of ['Digit1', 'Digit2', 'Digit3']) {
  await page.keyboard.press(k);
  await page.waitForTimeout(110); await shot(`crouch-${k}a`);
  await page.waitForTimeout(500); await shot(`crouch-${k}b`);
}
const c = await state();
check('changes weapons in a crouch', c.drawn && c.crouched && (await low()) > 1.1, { ...c, low: await low() });
await browser.close();
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exit(1); }
