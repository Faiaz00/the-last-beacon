// Close views of heads. Usage: node tools/faces.mjs [who,who] [turns in radians] [close]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const who = (process.argv[2] ?? 'toma,naidan,brute,arslan,swordsman,spearman,veteran,masanari').split(',');
const turns = (process.argv[3] ?? '0.15,0.8').split(',');
const close = process.argv[4] ?? '0.36';
mkdirSync('captures/faces', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const jobs = who.flatMap((w) => turns.map((t) => [w, t]));
const work = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log(e.message));
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?turntable&still&t=0.5&who=${j[0]}&act=0&turn=${j[1]}&close=${close}`);
    await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 20000 });
    await page.screenshot({ path: `captures/faces/${j[0]}-${j[1]}.png` });
  }
};
await Promise.all([work(), work(), work()]);
await browser.close();
