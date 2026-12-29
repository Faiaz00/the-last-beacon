// Compares the approved hero shots of two running builds pixel by pixel. Usage: node tools/same.mjs http://localhost:5181/ [http://localhost:5173/]
import { chromium } from '@playwright/test';
const [a, b = 'http://localhost:5173/'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let bad = 0;
for (const n of [1, 3, 9]) {
  const pics = [];
  for (const base of [a, b]) {
    await page.goto(`${base}?shot=${n}&still`);
    await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
    await page.waitForTimeout(400);
    pics.push((await page.screenshot()).toString('base64'));
  }
  const part = await page.evaluate(async (pair) => {
    const px = await Promise.all(pair.map(async (s) => {
      const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
      const c = new OffscreenCanvas(im.width, im.height).getContext('2d');
      c.drawImage(im, 0, 0);
      return c.getImageData(0, 0, im.width, im.height).data;
    }));
    let d = 0;
    for (let i = 0; i < px[0].length; i += 4) if (Math.abs(px[0][i] - px[1][i]) + Math.abs(px[0][i + 1] - px[1][i + 1]) + Math.abs(px[0][i + 2] - px[1][i + 2]) > 24) d++;
    return d / (px[0].length / 4);
  }, pics);
  console.log(`shot ${n}: ${(part * 100).toFixed(2)}% differs`);
  if (part > 0.01) bad++;
}
await browser.close();
process.exit(bad ? 1 : 0);
