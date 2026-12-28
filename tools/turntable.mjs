// Contact sheets of scripted moves seen from several sides. One page per move, all at once in small groups.
// Usage: node tools/turntable.mjs [who[,who]] [act numbers, for example 1,2,8]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const who = process.argv[2] ?? 'toma';
const acts = (process.argv[3] ?? '0,1,2,3,4,5,6,7,8,9,10,11,12,13,14').split(',').map(Number);
const turns = [0, 0.785, 1.571, 2.356, 3.142, 3.927];
const base = process.env.BASE ?? 'http://localhost:5173/';
mkdirSync('captures/turntable', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const problems = [];
const queue = [...acts];
const worker = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text().slice(0, 500)));
  for (let act = queue.shift(); act !== undefined; act = queue.shift()) {
    await page.goto(`${base}?turntable&still&t=0.02&who=${who}&act=${act}`);
    await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 15000 });
    // Six moments of the move, each from another side, joined into one picture.
    const url = await page.evaluate(async (angles) => {
      const { beacon } = window;
      const { act: move } = beacon.director;
      const canvas = document.querySelector('#game');
      const sheet = document.createElement('canvas');
      sheet.width = 1920; sheet.height = 720;
      const ctx = sheet.getContext('2d');
      for (let i = 0; i < angles.length; i++) {
        beacon.advance(move.frames / 60 / (angles.length + 1));
        beacon.view.yaw = beacon.view.y = Math.PI + angles[i];
        beacon.pipe.reset();
        beacon.frame(2);
        ctx.drawImage(canvas, canvas.width * 0.2, 0, canvas.width * 0.6, canvas.height, (i % 3) * 640, Math.floor(i / 3) * 360, 640, 360);
      }
      return sheet.toDataURL('image/png');
    }, turns);
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`captures/turntable/${who.replaceAll(',', '-')}-${act}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
};
await Promise.all([worker(), worker(), worker()]);
await browser.close();
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exit(1); }
console.log(`${acts.length} sheets in captures/turntable`);
