// Milliseconds per frame, simulation and picture together, with everybody in the place awake and fighting. Usage: [BOW=1] node tools/pace.mjs [place,place]   BOW: he owns it, so the archers are there too.
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => console.log(e.stack));
for (const id of process.argv[2]?.split(',') ?? ['yard', 'village', 'river', 'ridge', 'shallows', 'bamboo', 'cape', 'beacon', 'harbour', 'temple', 'falls', 'cave', 'fort', 'horde']) {
  await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?new&at=${id}`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
  const out = await page.evaluate((bow) => {
    const { play, advance, frame, pipe } = window.beacon;
    if (bow) {
      play.fight.player.pack.found.add('bow');
      play.bout.arm(true);
    }
    play.still = true;
    const gl = pipe.renderer.getContext();
    const px = new Uint8Array(4);
    const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const c = play.roam.place.camps[0].who[0];
    play.world.player.mover.place(c.x + 4, c.z + 3, 0);
    play.look();
    for (const f of play.fight.fighters.slice(1)) if (!f.away) play.fight.wake(f);
    advance(1); frame(5); wait();
    let t = performance.now(); advance(2); const sim = (performance.now() - t) / 120;
    frame(3); wait();
    t = performance.now(); frame(90); wait(); const pic = (performance.now() - t) / 90;
    return { sim, pic };
  }, !!process.env.BOW);
  console.log(id.padEnd(9), `step ${out.sim.toFixed(2)} ms, picture ${out.pic.toFixed(2)} ms`);
}
await browser.close();
