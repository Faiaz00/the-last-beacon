// Looks around with nothing but the mouse, blocks until his arms give way, parries, buys, improves and marks the map.
// Usage: node tools/book.mjs   Needs the dev server. Pictures go to captures/book.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

mkdirSync('captures/book', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const bad = [];
page.on('pageerror', (e) => bad.push(String(e)));
page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
const check = (what, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what} ${more}`); if (!ok) bad.push(what); };
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `captures/book/${n}.png` });
const get = (f) => page.evaluate(f);

// A browser that never lets the page hold the mouse, like a pane inside another program.
await page.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); });
const cleared = { yard: [0, 1, 2, 3] };
await page.addInitScript((c) => { if (!sessionStorage.once) { sessionStorage.once = '1'; localStorage['the-last-beacon'] = JSON.stringify({ v: 1, at: 'yard', visited: ['yard'], cleared: c, taken: ['met:tatsu'], health: 100, shadow: 20, help: false }); } }, cleared);
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?go&open`);
await page.waitForSelector('html[data-ready]');
await wait(900);

const yaw = () => get(() => window.beacon.play.rig.yaw);
await page.mouse.move(700, 400); await wait(100);
let a = await yaw();
await page.mouse.move(900, 400, { steps: 12 }); await wait(150);
let b = await yaw();
check('sliding the mouse turns the view, no button', Math.abs(b - a) > 0.3, (b - a).toFixed(2));
await page.mouse.move(1590, 400, { steps: 8 }); await wait(80); a = await yaw(); await wait(500); b = await yaw();
check('it keeps turning at the edge', Math.abs(b - a) > 0.4, (b - a).toFixed(2));
await page.mouse.move(800, 450); await wait(60); a = await yaw(); await wait(300); b = await yaw();
check('and rests in the middle', Math.abs(b - a) < 0.02);
await page.mouse.click(800, 450); await wait(500);
check('the first click already draws the sword', await get(() => window.beacon.play.fight.player.mover.drawn));

// Pages.
await page.keyboard.press('i'); await wait(400); await shot('bag');
check('I opens the bag and the world stands still', await get(() => window.beacon.play.still && window.beacon.play.book.tab === 'bag'));
await get(() => { window.beacon.play.fight.player.pack.coins = 205; });
await page.keyboard.press('Tab'); await wait(200);
await page.keyboard.press('e'); await wait(150); await shot('upgrades');
check('a better sword for 40 coins', await get(() => { const p = window.beacon.play.fight.player; return p.pack.gear.sword === 1 && p.pack.coins === 165 && p.power > 1.2; }));
for (const k of ['d', 'e']) await page.keyboard.press(k); await wait(100);
check('better armour, more health', await get(() => { const p = window.beacon.play.fight.player; return p.pack.gear.armour === 1 && p.kind.health === 112; }));
await page.keyboard.press('s'); await page.keyboard.press('e'); await wait(100);
check('a tougher block', await get(() => window.beacon.play.fight.player.ward.most === 95));
const c = await page.evaluate(() => { const r = document.querySelector('#game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width / 320, h: r.height / 120 }; });
const click = async (col, row, o) => { await page.mouse.move(c.x + (col - 3) * c.w, c.y + row * c.h); await page.mouse.move(c.x + col * c.w, c.y + row * c.h, { steps: 3 }); await wait(60); await page.mouse.click(c.x + col * c.w, c.y + row * c.h, o); await wait(120); };
await click(26, 97); await shot('ready');
check('one click only looks', await get(() => window.beacon.play.fight.player.pack.items.riceBall === 2));
await click(26, 97); await shot('buy');
check('a second click buys a rice ball', await get(() => window.beacon.play.fight.player.pack.items.riceBall === 3));
await page.keyboard.press('m'); await wait(300); await click(92, 82); await wait(500); await shot('map');
check('a click marks the village', await get(() => window.beacon.play.journey.ping === 'village'));
await page.keyboard.press('e'); await wait(100);
check('he cannot jump to where he has never been', await get(() => window.beacon.play.still && !window.beacon.play.goal));
await page.keyboard.press('Escape'); await wait(500);
check('Esc goes back to the world', await get(() => !window.beacon.play.still && !window.beacon.play.book.open));
await shot('way');
const saved = await get(() => JSON.parse(localStorage['the-last-beacon']));
check('everything is saved', saved.ping === 'village' && saved.bag.gear.sword === 1 && saved.bag.gear.guard === 1, JSON.stringify(saved.bag));

// Block and parry, against one man who does as he is told.
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?place=0`); await page.waitForSelector('html[data-ready]'); await wait(500);
await get(() => {
  const { play } = window.beacon; const { fight, bout } = play; const p = fight.player; const f = fight.fighters[1];
  bout.step = () => {}; bout.phase = 'fight';
  f.away = false; f.aware = true; f.dead = false; f.figure.hidden = false; f.mover.drawn = true; p.mover.drawn = true; f.kind = { ...f.kind, health: 400 };
  f.revive(p.x + Math.sin(p.mover.heading) * 1.5, p.z + Math.cos(p.mover.heading) * 1.5, p.mover.heading + Math.PI); f.mover.drawn = true; f.target = p;
  play.pilot.target = f.figure; window.foe = f; window.log = [];
  for (const e of ['blow', 'riposte', 'shattered']) fight.events.on(e, (b) => window.log.push(e === 'blow' ? b.outcome : e));
});
const strike = async () => { await get(() => { const { fight } = window.beacon.play; const p = fight.player; const f = window.foe; if (f.act) return; f.mover.x = p.x + Math.sin(p.mover.heading) * 1.5; f.mover.z = p.z + Math.cos(p.mover.heading) * 1.5; f.order = { move: 'sabreSlash', wait: 0 }; }); };
await page.mouse.move(800, 450); await page.mouse.down({ button: 'right' });
let once = false;
for (let i = 0; i < 40; i++) {
  await strike(); await wait(200);
  const l = await get(() => window.log.join(' '));
  if (!once && l.includes('block')) { once = true; await shot('block'); }
  if (l.includes('shattered')) { await shot('shattered'); break; }
}
let l = await get(() => window.log.join(' '));
check('the block takes blows and then breaks', l.includes('block') && l.includes('shattered'), l);
check('there is none for a while', await get(() => window.beacon.play.fight.player.ward.gone > 60 && !window.beacon.play.fight.player.warded));
await page.mouse.up({ button: 'right' }); await wait(5200);
check('then it is back', await get(() => { const s = window.beacon.play.fight.player.ward; return s.gone === 0 && s.now === s.most; }));
await get(() => { window.log.length = 0; const f = window.foe; f.health = 400; let done = null; window.watch = setInterval(() => { const m = f.act?.move; if (m && f.act !== done && f.act.frame >= m.windup - 3 && f.act.frame <= m.windup) window.beacon.play.input.presses.press('block'), done = f.act; }, 4); });
for (let i = 0; i < 20; i++) { await strike(); await wait(90); if ((await get(() => window.log.join(' '))).includes('riposte')) { await shot('parry'); break; } }
l = await get(() => window.log.join(' '));
check('a well timed tap hurts the attacker', l.includes('riposte') && await get(() => window.foe.health < 400), `${l} ${await get(() => window.foe.health)}`);
console.log(bad.length ? `problems: ${bad.join('; ')}` : 'no problems');
await browser.close();
process.exit(bad.length ? 1 : 0);
