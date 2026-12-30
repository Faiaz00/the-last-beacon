// Pictures of the island as it is played. Usage: node tools/island.mjs [place,place] [map] ; BASE overrides the address.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/island', { recursive: true });
const all = ['yard', 'village', 'river', 'ridge', 'shallows', 'bamboo', 'cape', 'beacon', 'harbour', 'temple', 'falls', 'cave', 'fort', 'horde'];
const want = process.argv[2] ? process.argv[2].split(',') : [...all, 'map'];
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const base = process.env.BASE ?? 'http://localhost:5173/';
const problems = [];
await Promise.all([0, 1].map(async () => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text().slice(0, 600)));
  page.on('pageerror', (e) => problems.push(e.stack ?? e.message));
  for (let id = want.shift(); id; id = want.shift()) {
    const t = Date.now();
    await page.goto(`${base}?new&at=${id === 'map' ? 'yard' : id}`);
    await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 20000 });
    const ready = Date.now() - t;
    await page.evaluate(() => {  });
    if (id === 'map') {
      await page.evaluate(() => { for (const p of ['river', 'village', 'ridge', 'cape']) window.beacon.play.journey.visited.add(p); });
      await page.keyboard.press('m');
      await page.waitForTimeout(700);
      await page.screenshot({ path: 'captures/island/map.png' });
      continue;
    }
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `captures/island/${id}.png` });
    // A second look, from the middle of the place, with nobody in the way.
    const info = await page.evaluate(() => {
      const { play, advance } = window.beacon;
      const b = play.roam.place;
      const last = b.camps[b.camps.length - 1].who[0];
      for (const f of play.fight.fighters.slice(1)) f.aware = false;
      play.world.player.mover.place(last.x + Math.sin(last.heading ?? 0) * 7, last.z + Math.cos(last.heading ?? 0) * 7, (last.heading ?? 0) + Math.PI);
      play.look();
      advance(0.4);
      return { t: play.world.time };
    });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `captures/island/${id}-2.png` });
    const ms = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => (++n < 60 ? requestAnimationFrame(f) : r((performance.now() - t0) / 60)); requestAnimationFrame(f); }));
    console.log(id, `ready ${ready} ms`, `${ms.toFixed(1)} ms/frame`, info.t.toFixed(1));
  }
}));
await browser.close();
console.log(problems.length ? [...new Set(problems)].join('\n') : 'no problems');
