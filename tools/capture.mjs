// Captures pages on the real GPU. Usage: node tools/capture.mjs name=query [name=query ...]
// Needs a dev server: npm run dev (or set BASE to another address).
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.env.BASE ?? 'http://localhost:5173/';
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
mkdirSync('captures', { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=metal'] });
let failed = false;
await Promise.all(
  process.argv.slice(2).map(async (arg) => {
    const cut = arg.indexOf('=');
    const name = arg.slice(0, cut);
    const query = arg.slice(cut + 1);
    const page = await browser.newPage({ viewport: { width, height } });
    const problems = [];
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text().slice(0, 1800)));
    // A broken page fails at once instead of waiting for the timeout.
    const broken = new Promise((_, no) => page.on('pageerror', (e) => no(new Error(e.message))));
    broken.catch(() => undefined);
    try {
      await page.goto(`${base}?${query}`);
      await Promise.race([page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 15000 }), broken]);
      await page.screenshot({ path: `captures/${name}.png` });
      console.log(`captures/${name}.png`);
    } catch (e) {
      problems.push(String(e.message).split('\n')[0]);
    }
    if (problems.length) {
      failed = true;
      console.log(`[${name}]`, [...new Set(problems)].slice(0, 4).join('\n'));
    }
    await page.close();
  }),
);
await browser.close();
process.exit(failed ? 1 : 0);
