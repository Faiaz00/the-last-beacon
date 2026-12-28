// Esc, the pause page, every setting, how to play, the mouse wheel, and beginning again.
// Usage: node tools/menu.mjs   Needs the dev server. Pictures go to captures/menu.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

mkdirSync('captures/menu', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const bad = [];
page.on('pageerror', (e) => bad.push(String(e)));
page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
const check = (what, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what} ${more}`); if (!ok) bad.push(what); };
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `captures/menu/${n}.png` });
const get = (f) => page.evaluate(f);
const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await wait(90); } };
await page.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); });
await page.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = '1'; localStorage['the-last-beacon'] = JSON.stringify({ v: 1, at: 'river', visited: ['yard', 'river'], cleared: { yard: [0, 1, 2, 3], river: [0, 1, 2] }, taken: [], health: 100, shadow: 20, help: false }); } });
const load = async () => { await page.goto('http://localhost:5173/'); await page.waitForSelector('html[data-ready]', { state: 'attached' }); await wait(900); };
await load();
const at = () => get(() => { const { play } = window.beacon; return { still: play.still, menu: play.menu.open, sheet: play.menu.sheet, book: play.book.open, tab: play.book.tab }; });
const cell = await get(() => { const r = document.querySelector('#game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width / 320, h: r.height / 120 }; });
const click = async (col, row) => { await page.mouse.move(cell.x + (col - 3) * cell.w, cell.y + row * cell.h); await page.mouse.move(cell.x + col * cell.w, cell.y + row * cell.h, { steps: 3 }); await wait(60); await page.mouse.click(cell.x + col * cell.w, cell.y + row * cell.h); await wait(120); };

// The wheel changes weapons, one turn at a time.
const hand = () => get(() => { const p = window.beacon.play.fight.player; return p.wants ?? p.arms; });
await page.mouse.move(800, 450); await key('1'); await wait(900);
const first = await hand();
await page.mouse.wheel(0, 100); await wait(1200); const second = await hand();
await page.mouse.wheel(0, 100); await wait(1200); const third = await hand();
await page.mouse.wheel(0, -100); await wait(1200); const back = await hand();
check('the wheel goes through the weapons', new Set([first, second, third]).size === 3 && back === second, [first, second, third, back].join(' '));
for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 8);
await wait(1200);
check('one long roll is one step', (await hand()) === third, await hand());

await key('Escape'); await wait(300); await shot('pause');
let s = await at(); check('Esc opens the pause page', s.still && s.menu && s.sheet === 'pause');
const time = () => get(() => window.beacon.world.time);
const t0 = await time(); await wait(400); check('the world stands still', (await time()) === t0);
await key('Escape'); s = await at(); check('Esc again goes on', !s.still && !s.menu);
await key('Escape', 'ArrowDown', 'Enter'); await wait(500); await shot('fighting');
s = await at(); check('how to play', s.sheet === 'how');
await key('ArrowRight'); await shot('keys'); await key('ArrowRight'); await shot('island');
await key('Escape'); s = await at(); check('Esc goes back one page', s.menu && s.sheet === 'pause');
await key('ArrowDown', 'Enter'); await wait(200);
s = await at(); check('settings', s.sheet === 'settings', JSON.stringify(s));
await key('ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowRight');
await shot('settings');
const took = await get(() => { const { play } = window.beacon; return { speed: play.input.speed, flip: play.input.flip, assist: play.pilot.assist, reach: play.rig.reach, shake: play.rig.shake, words: play.hud.words, bright: play.settings.now.bright, hints: play.settings.now.hints }; });
check('every setting reaches the game', took.speed > 1.5 && took.flip && !took.assist && took.reach > 1.2 && took.shake === 0.8 && took.words && took.bright === 7 && took.hints === 0, JSON.stringify(took));
await click(142, 81); const music = await get(() => window.beacon.play.settings.now); check('a click sets a scale', JSON.stringify(music) !== '{}', JSON.stringify(music));
await key('Escape', 'Escape'); await wait(700); await shot('after');
const kept = await get(() => JSON.parse(localStorage['the-last-beacon-settings']));
await load();
check('settings are kept', await page.evaluate((k) => JSON.stringify(window.beacon.play.settings.now) === JSON.stringify(k), kept));
await key('Escape', 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'Enter'); await wait(100);
check('all back as it was at first', await get(() => { const n = window.beacon.play.settings.now; return n.look === 5 && n.flip === 0 && n.turn === 1 && n.view === 1 && n.bright === 5; }));
await key('Escape', 'ArrowDown', 'Enter'); s = await at(); check('the bag opens from here', s.book && s.tab === 'bag', JSON.stringify(s));
await key('Escape'); s = await at(); check('and Esc returns to the pause page', s.menu && !s.book && s.still);
await click(40, 26); s = await at(); check('a click on resume goes on', !s.still);
await get(() => window.beacon.play.input.onLetGo()); await wait(200); s = await at(); check('letting go of the mouse pauses', s.menu);
await key('ArrowUp', 'Enter'); await wait(100); await shot('sure'); check('it asks before starting again', await get(() => window.beacon.play.journey.at === 'river'));
await key('Enter'); await wait(1200);
check('then it starts again', await get(() => window.beacon.play.journey.at === 'yard' && !window.beacon.play.still));
console.log(bad.length ? `problems: ${bad.join('; ')}` : 'no problems');
await browser.close();
process.exit(bad.length ? 1 : 0);
