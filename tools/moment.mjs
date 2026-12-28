// Plays a place frame by frame and saves pictures of chosen moments.
// Usage: node tools/moment.mjs name '<query>' '<js run in the page>' [times in frames, comma separated] [width]
// The script sees: play, fight, me, foe(n), press(action), hold(code, on), run(frames), at(frame, fn).
import { chromium } from '@playwright/test';
const [name, query, script, times = '1', width = '1920'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: Number(width), height: Math.round((Number(width) * 9) / 16) } });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600)));
page.on('pageerror', (e) => console.log(e.stack.slice(0, 900)));
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?${query}`);
await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
await page.evaluate((code) => {
  const { play } = window.beacon;
  play.still = true;
  play.help = false;
  play.light = 1;
  play.input.capture = () => {};
  play.input.loose = true;
  const later = [];
  let f = 0;
  const run = (n) => { for (let i = 0; i < n; i++) { for (const l of later) if (l.f === f) l.fn(); window.beacon.advance(1 / 60); play.view(1 / 60, 1); f++; } };
  Object.assign(window, {
    play, fight: play.fight, me: play.fight.player, foe: (n) => play.fight.fighters[n + 1], run, at: (n, fn) => later.push({ f: f + n, fn }),
    press: (a) => play.input.presses.press(a), hold: (c, on = true) => play.input.down[on ? 'add' : 'delete'](c), start: () => { f = 0; },
  });
  const out = new Function(code)();
  if (out !== undefined) console.warn(JSON.stringify(out));
}, script);
let done = 0;
for (const t of times.split(',').map(Number)) {
  await page.evaluate((n) => { window.run(n); window.beacon.frame(1); }, t - done);
  done = t;
  await page.waitForTimeout(60);
  await page.screenshot({ path: `captures/${name}-${String(t).padStart(4, '0')}.png` });
}
await browser.close();
