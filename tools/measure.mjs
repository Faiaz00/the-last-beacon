// Checks SPEC 4.7 and 4.8 on real frames: movement, flicker, shimmer while turning, and time per frame.
// Usage: node tools/measure.mjs [shot ...]   Needs the dev server from tools/capture.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.env.BASE ?? 'http://localhost:5173/';
const shots = process.argv.slice(2).length ? process.argv.slice(2) : ['1', '3', '9', '11'];
mkdirSync('captures', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`${base}?shot=${shot}&still`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 15000 });
  const out = await page.evaluate(() => {
    const { advance, frame, view, pipe, world } = window.beacon;
    const gl = pipe.renderer.getContext();
    const [W, H, C, R] = [1920, 1080, 320, 120];
    const px = new Uint8Array(W * H * 4);
    /** Mean brightness of every character cell. */
    const cells = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const sum = new Float32Array(C * R * 6);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4;
        // Six parts per cell, so a changed character counts even at equal brightness.
        const part = ((((y % 9) / 3) | 0) * 2) + (((x % 6) / 3) | 0);
        sum[(((y / 9) | 0) * C + ((x / 6) | 0)) * 6 + part] += (px[o] * 0.3 + px[o + 1] * 0.59 + px[o + 2] * 0.11) / 9;
      }
      return sum;
    };
    const changed = (a, b, limit) => {
      const map = new Uint8Array(C * R);
      for (let i = 0; i < C * R; i++) {
        let m = 0;
        for (let k = 0; k < 6; k++) m = Math.max(m, Math.abs(a[i * 6 + k] - b[i * 6 + k]));
        map[i] = m > limit ? 1 : 0;
      }
      return map;
    };
    const share = (m) => (100 * m.reduce((s, v) => s + v, 0)) / m.length;
    frame(4);
    const a = cells();
    frame(1);
    const frozen = share(changed(a, cells(), 6));
    for (let i = 0; i < 60; i++) { advance(1 / 60); frame(1); }
    const b = cells();
    const moved = changed(a, b, 10);

    // Turn slowly with time stopped: a cell that flips back and forth is shimmer, one steady change is not.
    const yaw = view.yaw;
    let prev = cells(), before = null, flips = 0, steps = 0;
    for (let i = 0; i < 24; i++) {
      view.yaw += 0.0006;
      frame(1);
      const now = cells();
      if (before) {
        for (let c = 0; c < C * R; c++) {
          let p = 0, q = 0, r = 0;
          for (let k = 0; k < 6; k++) { p += before[c * 6 + k]; q += prev[c * 6 + k]; r += now[c * 6 + k]; }
          if ((q - p) * (r - q) < 0 && Math.min(Math.abs(q - p), Math.abs(r - q)) / 6 > 8) flips++;
        }
        steps += C * R;
      }
      before = prev;
      prev = now;
    }
    view.yaw = yaw;

    // Time per frame with the GPU kept busy: a pixel read forces each batch to finish.
    const one = new Uint8Array(4);
    const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    frame(5); wait();
    let t = performance.now();
    for (let i = 0; i < 120; i++) advance(1 / 60);
    const sim = (performance.now() - t) / 120;
    t = performance.now();
    for (let i = 0; i < 90; i++) frame(1);
    const cpu = (performance.now() - t) / 90;
    wait();
    const total = (performance.now() - t) / 90;
    const info = pipe.renderer.info.render;
    return { frozen, moved: share(moved), map: Array.from(moved), shimmer: (100 * flips) / steps, sim, cpu, total, calls: info.calls, triangles: info.triangles, title: world.def.title };
  });
  const rows = [];
  for (let y = 119; y >= 0; y--) rows.push(out.map.slice(y * 320, (y + 1) * 320).map((v) => (v ? 255 : 0)).join(' '));
  writeFileSync(`captures/motion${shot}.pgm`, `P2\n320 120\n255\n${rows.join('\n')}\n`);
  const f = (n, d = 2) => n.toFixed(d);
  console.log(`${shot} ${out.title}: moved in 1 s ${f(out.moved, 1)}%, changed while frozen ${f(out.frozen)}%, shimmer ${f(out.shimmer)}%, sim ${f(out.sim)} ms, draw ${f(out.total)} ms (cpu ${f(out.cpu)}), ${out.calls} draws, ${Math.round(out.triangles / 1000)}k triangles`);
  await page.close();
}
await browser.close();
