// Plays the drill yard with real key presses and takes pictures. Runs its parts side by side.
// Usage: node tools/play.mjs [move climb fight look]
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const problems = [];
const N = Math.PI;

async function open() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text().slice(0, 900)));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?go&open`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 15000 });
  const state = () => page.evaluate(() => {
    const { play } = window.beacon; const m = play.world.player.mover;
    return { x: m.x, y: m.y, z: m.z, mode: m.mode, speed: m.speed, drawn: m.drawn, guard: m.guard, crouched: m.crouched, view: play.rig.mode, target: !!play.pilot.target, yaw: play.rig.yaw, beam: m.onBeam, title: play.world.def.title };
  });
  const put = (x, z, heading, y) => page.evaluate(([a, b, h, c]) => { const { play } = window.beacon; play.world.player.mover.place(a, b, h, c); play.rig.yaw = h; play.pilot.target = null; }, [x, z, heading, y]);
  const shot = (name) => page.screenshot({ path: `captures/${name}.png` });
  const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${ok ? '' : note}`); if (!ok) problems.push(name); };
  const hold = async (keys, ms, during) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); if (during) await during(); for (const k of keys) await page.keyboard.up(k); };
  await page.mouse.move(960, 540); await page.waitForTimeout(500);
  return { page, state, put, shot, check, hold };
}

const parts = {
  async move({ page, state, put, shot, check, hold }) {
  let a; let b; 
  
    a = await state(); await page.mouse.move(1000, 540, { steps: 4 }); await page.waitForTimeout(100); check('the mouse turns the view without a button', Math.abs((await state()).yaw - a.yaw) > 0.05); await page.mouse.move(960, 540, { steps: 4 }); await page.waitForTimeout(100);
    await shot('play-start');
    a = await state();
    await hold(['w'], 900, () => shot('play-walk'));
    b = await state();
    check('W walks away from the camera', a.z - b.z > 1.2, JSON.stringify(b));
    await hold(['Shift', 'd'], 700, async () => { const s = await state(); check('Shift runs, view pulls back', s.speed > 4.5 && s.view === 'run', JSON.stringify(s)); await shot('play-run'); });
    await put(0, 3, N); await page.keyboard.press('q'); await page.waitForTimeout(90);
    check('Q dashes', (await state()).mode === 'dodge'); await shot('play-dodge'); await page.waitForTimeout(500);
    await put(0, 3, N); await page.keyboard.down('Shift'); await page.keyboard.down('w'); await page.waitForTimeout(500); await page.keyboard.press('Space'); await page.waitForTimeout(170);
    check('Space jumps', (await state()).mode === 'air'); await shot('play-jump'); await page.keyboard.up('w'); await page.keyboard.up('Shift'); await page.waitForTimeout(600);
  },
  async climb({ page, state, put, shot, check, hold }) {
  let a; 
    await put(5.05, -6.2, N / 2); await page.keyboard.press('e'); await page.waitForTimeout(230);
    check('E climbs the crate', (await state()).mode === 'climb'); await shot('play-vault'); await page.waitForTimeout(700);
    await hold(['w'], 160); await page.waitForTimeout(200); await page.keyboard.press('e'); await page.waitForTimeout(380); await shot('play-climb'); await page.waitForTimeout(900);
    a = await state(); check('then the roof', a.y > 4.2, JSON.stringify(a)); await shot('play-roof');
    await put(0, -15, N); await hold(['w'], 2300, () => shot('play-steps')); a = await state(); check('steps lead to the terrace', Math.abs(a.y - 4) < 0.15, JSON.stringify(a));
    await put(4.75, 12.4, 0.21); await hold(['w'], 1500, () => shot('play-beam')); check('balances on the log', (await state()).beam, JSON.stringify(await state()));
    await put(-8, 11.3, 0); await hold(['w'], 900, () => shot('play-wade'));
  },
  async fight({ page, state, put, shot, check }) {
  let a; 
    await page.evaluate(() => { window.beacon.play.bout.frame = 999; }); await put(-2, -4.5, N); await page.keyboard.press('1'); await page.waitForTimeout(700); await page.mouse.click(960, 540, { button: 'middle' }); await page.waitForTimeout(900);
    a = await state(); check('sword out, locked on', a.drawn && a.target && a.view === 'duel', JSON.stringify(a)); await shot('play-duel');
    const arms = () => page.evaluate(() => window.beacon.play.fight.player.arms);
    await page.keyboard.press('g'); await page.waitForTimeout(500); const one = (await state()).guard; check('G changes the guard', one !== a.guard, one); await shot('play-high');
    await page.keyboard.press('g'); await page.waitForTimeout(500); const two = (await state()).guard; check('and again', two !== one && two !== a.guard, two); await shot('play-low');
    await page.mouse.wheel(0, 120); await page.waitForTimeout(900); check('the wheel changes the weapon', (await arms()) !== 'sword', await arms());
    await page.mouse.wheel(0, -120); await page.waitForTimeout(900); check('and changes it back', (await arms()) === 'sword', await arms());
    await page.mouse.down({ button: 'right' }); await page.waitForTimeout(400); await shot('play-block'); await page.mouse.up({ button: 'right' });
    await page.mouse.click(960, 540, { button: 'middle' }); await page.keyboard.press('1'); await page.waitForTimeout(800); check('1 sheathes', !(await state()).drawn);
  },
  async look({ page, state, put, shot, check }) {
  await page.keyboard.press('c'); await page.waitForTimeout(900); check('C crouches, view drops', (await state()).view === 'stealth'); await shot('play-crouch'); await page.keyboard.press('c');
    await put(-12.6, -8, -N / 2); await page.mouse.move(700, 500); await page.waitForTimeout(900); await page.evaluate(() => { window.beacon.play.rig.yaw = Math.PI / 2; }); await page.waitForTimeout(900); await shot('play-wall');
    for (let i = 0; i < 6; i++) await page.keyboard.press('='); await put(0, 3, N + 0.7); await page.waitForTimeout(2500); await shot('play-loss6');
    for (let i = 0; i < 4; i++) await page.keyboard.press('='); await page.waitForTimeout(2500); await shot('play-loss10');
  },
};

const names = process.argv.slice(2);
await Promise.all((names.length ? names : Object.keys(parts)).map(async (n) => {
  const p = await open();
  await parts[n](p);
  await p.page.close();
}));
await browser.close();
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exit(1); }
