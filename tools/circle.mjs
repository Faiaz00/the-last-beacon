// Eight views around Toma in one picture. Usage: node tools/circle.mjs shot [distance]
import { chromium } from '@playwright/test';
const [shot = '1', distance] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?shot=${shot}&still`);
await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 15000 });
for (let i = 0; i < 8; i++) {
  await page.evaluate(([k, d]) => {
    const { view, frame } = window.beacon;
    view.yaw = (k / 8) * Math.PI * 2;
    if (d) view.distance = Number(d);
    frame(60);
  }, [i, distance]);
  await page.screenshot({ path: `captures/circle${shot}-${i}.png` });
}
await browser.close();
