// Pictures from any point. Usage: node tools/spot.mjs place name:x:y:z:yaw:pitch[:fov] ...   y is above the ground there; yaw 0 looks toward +z, positive pitch looks down.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/spot', { recursive: true });
const [id, ...spots] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 500)));
page.on('pageerror', (e) => console.log(e.stack));
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?new&at=${id}`);
await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
for (const s of spots) {
  const [name, ...n] = s.split(':');
  await page.evaluate(([x, y, z, yaw, pitch, fov]) => {
    const { play, advance } = window.beacon;
    play.input.capture = () => {};
    play.bout.asleep = true;
    const { rig, world } = play;
    rig.update = () => {
      const c = rig.camera;
      c.position.set(x, world.terrain.height(x, z) + y, z);
      c.lookAt(x + Math.sin(yaw) * Math.cos(pitch), c.position.y - Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
      c.fov = fov || 60;
      c.updateProjectionMatrix();
    };
    advance(0.5);
  }, n.map(Number));
  await page.waitForTimeout(350);
  await page.screenshot({ path: `captures/spot/${name}.png` });
}
await browser.close();
