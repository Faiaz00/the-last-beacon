// Pictures from chosen spots, with nobody hunting him. Usage: node tools/look.mjs place:x:z:heading[:quiet][:bow][:e] [...]   heading in radians, 0 looks toward +z; quiet: every camp is beaten; bow: he has it, and so have they; e: press E once.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/look', { recursive: true });
const want = process.argv.slice(2).map((s, i) => [i, ...s.split(':')]);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
await Promise.all([0, 1].map(async () => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 500)));
  page.on('pageerror', (e) => console.log(e.stack));
  for (let w = want.shift(); w; w = want.shift()) {
    const [i, id, x, z, a, ...more] = w;
    await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?new&at=${id}`);
    await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
    await page.evaluate(([x, z, a, quiet, use, bow]) => {
      const { play, advance } = window.beacon;
      play.input.capture = () => {};
      play.bout.asleep = true;
      for (const f of play.fight.fighters.slice(1)) f.aware = false;
      play.world.player.mover.place(+x, +z, +a);
      if (quiet) {
        play.roam.place.camps.forEach((_, n) => (play.journey.clear(play.roam.place.id, n), play.bout.cleared.add(n)));
        for (const f of play.fight.fighters.slice(1)) f.away = true;
        play.bout.phase = 'over';
      }
      if (bow) {
        play.fight.player.pack.found.add('bow');
        play.bout.arm(true);
        play.wants = 'bow';
        play.fight.player.figure.arm('bow');
      }
      play.look();
      advance(3);
      if (use) play.roam.use();
      advance(use ? 2.5 : 0);
    }, [x, z, a, more.includes('quiet'), more.includes('e'), more.includes('bow')]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `captures/look/${id}-${i}.png` });
  }
}));
await browser.close();
