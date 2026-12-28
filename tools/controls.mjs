// Presses every key of the look-around build and reports errors and the live frame rate.
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const problems = [];
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text().slice(0, 400)));
page.on('pageerror', (e) => problems.push(e.message));
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?shot=1`);
await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 15000 });
const state = () => page.evaluate(() => {
  const { world, view } = window.beacon;
  return { title: world.def.title, height: world.sun.height, azimuth: world.sun.azimuth, yaw: view.yaw, distance: view.distance, wet: world.weather.wet, burning: world.burning };
});
const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(300); };
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) problems.push(name); };
const a = await state();
await page.mouse.move(900, 500); await page.mouse.down(); await page.mouse.move(1200, 480, { steps: 8 }); await page.mouse.up();
await page.mouse.wheel(0, 300);
const b = await state();
check('drag turns the view', Math.abs(b.yaw - a.yaw) > 0.5);
check('wheel changes distance', b.distance > a.distance);
await hold('ArrowUp', 900); await hold('ArrowRight', 600);
const c = await state();
check('arrows move the sun', c.height > a.height + 5 && c.azimuth > a.azimuth + 5);
await page.screenshot({ path: 'captures/live-sun.png' });
await page.keyboard.press('t'); await page.waitForTimeout(1500);
check('T brings the sun back', Math.abs((await state()).height - a.height) < 1);
await page.keyboard.press('r'); await page.waitForTimeout(2200);
check('R brings rain', (await state()).wet > 0.4);
await page.screenshot({ path: 'captures/live-rain.png' });
await page.keyboard.press('r'); await page.waitForTimeout(2200);
await page.screenshot({ path: 'captures/live-snow.png' });
for (const [key, title] of [['2', 'Moonlit shallows'], ['3', 'The beacon'], ['4', 'River bend, autumn'], ['3', 'The beacon']]) {
  await page.keyboard.press(key); await page.waitForTimeout(700);
  check(`${key} opens ${title}`, (await state()).title === title);
}
await page.waitForTimeout(1500);
check('the beacon lights itself', (await state()).burning);
await page.keyboard.press('f');
check('F puts it out', !(await state()).burning);
await page.keyboard.press('c'); await page.keyboard.press('h');
const fps = await page.evaluate(() => new Promise((done) => {
  let n = 0; const t = performance.now();
  const tick = () => { n++; performance.now() - t > 3000 ? done((n * 1000) / (performance.now() - t)) : requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}));
console.log(`live frame rate ${fps.toFixed(1)}`);
await browser.close();
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exit(1); }
