// Plays through what the island offers with real key presses: paths, finds, people, stealth, the map, saving and the ending.
// Usage: node tools/journey.mjs [paths finds stealth map ending]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/island', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const base = process.env.BASE ?? 'http://localhost:5173/';
const problems = [];
async function open(at, save) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text().slice(0, 600)));
  page.on('pageerror', (e) => problems.push(e.stack ?? e.message));
  if (save) await page.addInitScript((s) => { if (!sessionStorage.getItem('once')) { localStorage.setItem('the-last-beacon', JSON.stringify(s)); sessionStorage.setItem('once', '1'); } }, save);
  await page.goto(`${base}${save ? '?go&open' : `?new&at=${at}`}`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 20000 });
  await page.evaluate(() => {  });
  const state = () => page.evaluate(() => { const { play } = window.beacon; const m = play.world.player.mover; const p = play.fight.player; return { place: play.roam?.place.id, x: +m.x.toFixed(2), y: +m.y.toFixed(2), z: +m.z.toFixed(2), prompt: play.hud.prompt?.text ?? null, bag: { ...p.pack.items }, charms: [...p.pack.charms], health: p.health, arms: p.arms, phase: play.bout.phase, speech: play.hud.speech?.text ?? null, map: play.book.open, picked: play.book.scroll.picked, shadow: play.journey?.shadow, foes: play.fight.fighters.slice(1).map((f) => [f.kind.name, Math.round(f.health), f.dead, f.away, f.aware]) }; });
  const put = (x, z, heading) => page.evaluate(([a, b, h]) => { const { play } = window.beacon; play.world.player.mover.place(a, b, h); play.rig.yaw = h; play.pilot.target = null; }, [x, z, heading]);
  const check = (name, ok, note) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(note)}`); if (!ok) problems.push(name); };
  const shot = (name) => page.screenshot({ path: `captures/island/${name}.png` });
  await page.mouse.move(960, 540); await page.waitForTimeout(500);
  return { page, state, put, check, shot, wait: (ms) => page.waitForTimeout(ms) };
}
const saved = (o) => ({ v: 1, at: 'yard', from: null, visited: ['yard'], cleared: {}, taken: [], bag: null, health: 60, shadow: 20, lit: false, help: false, ...o });
const ALL = { yard: [0, 1, 2, 3], river: [0, 1, 2], ridge: [0, 1, 2], village: [0, 1, 2], shallows: [0], bamboo: [0, 1], cape: [0, 1] };
const parts = {
  /** Opens every cage, burns every ship and rings the bell, and sees who comes. */
  async works() {
    for (const [id, order] of [['harbour', [3, 0, 1, 2]], ['temple', [0]], ['falls', [0, 1, 2]], ['cave', [0]], ['fort', [0, 1]], ['horde', [0, 1, 2]]]) {
      const { page, put, check, shot, wait } = await open(null, saved({ at: id, visited: ['yard', id], cleared: ALL, health: 160 }));
      const beat = () => page.evaluate(() => { const { play } = window.beacon; play.bout.camps.forEach((c, n) => { if (!c.waits || play.fight.hunters().length) for (const w of c.who) { const f = play.fight.fighters[w.enemy + 1]; if (!f.away) { f.health = 0; f.away = true; } } }); });
      const look = () => page.evaluate(() => { const { play } = window.beacon; return { place: play.roam.place.id, prompt: play.hud.prompt?.text ?? null, near: play.fight.fighters.slice(1).filter((f) => !f.away).length, left: play.roam.place.camps.filter((c, n) => !c.needs && !play.bout.cleared.has(n)).length, taken: [...play.journey.taken], phase: play.bout.phase }; });
      await beat(); await wait(600);
      const { works, camps } = await page.evaluate(() => { const p = window.beacon.play.roam.place; return { works: p.works, camps: p.camps.map((c) => ({ waits: !!c.waits, n: c.who.length })) }; });
      for (const n of order) {
        const w = works[n];
        const [dx, dz] = w.kind === 'burn' ? [0, 1] : w.kind === 'ring' ? [-2.8, 0] : [Math.cos(w.turn) * 2, -Math.sin(w.turn) * 2];
        await put(w.x + dx, w.z + dz, Math.atan2(-dx, -dz)); await wait(700);
        let s = await look(); check(`${id}: is offered "${w.text}"`, s.prompt === w.text, s);
        await page.keyboard.press('e'); await wait(500);
        s = await look(); check(`${id}: does it`, s.taken.includes(`work:${id}:${n}`), s);
        if (n === order[0]) await shot(`${id}-work`);
        if (w.camp === undefined) continue;
        // Everybody it calls, one wave after the other.
        for (let c = w.camp; c !== undefined; c = await page.evaluate((k) => window.beacon.play.bout.camps[k].then, c)) {
          await page.waitForFunction(() => window.beacon.play.fight.fighters.slice(1).some((f) => !f.away), null, { timeout: 9000 }).catch(() => {});
          s = await look(); check(`${id}: camp ${c} comes, ${camps[c].n} of them`, s.near === camps[c].n, s);
          if (c === w.camp && n === order.at(-1)) {
            await page.reload(); await page.waitForSelector('html[data-ready="1"]', { state: 'attached' }); await wait(400);
            s = await look(); check(`${id}: and they are still there tomorrow`, s.near === camps[c].n && s.taken.includes(`work:${id}:${n}`), s);
          }
          await page.evaluate(() => { for (const f of window.beacon.play.fight.fighters.slice(1)) if (!f.away) { f.health = 0; f.away = true; } }); await wait(500);
        }
      }
      await wait(1500);
      let s = await look(); check(`${id}: quiet at the end`, s.left === 0, s);
      const held = await page.evaluate(() => { const p = window.beacon.play.roam.place; return p.people.filter((q) => q.held).map((q) => q.held.to); });
      for (const [x, z] of held) { await put(x + 1.3, z + 0.6, Math.atan2(-1.3, -0.6)); await wait(900); s = await look(); check(`${id}: the one who was locked up can be spoken to: ${s.prompt}`, /^[A-Z]/.test(s.prompt ?? '') || /speak|talk/.test(s.prompt ?? ''), s); }
      await shot(`${id}-after`);
      await page.close();
    }
  },
  async paths() {
    const { page, state, put, check, shot, wait } = await open(null, saved({ cleared: ALL }));
    let s = await state(); check('comes back to a yard that is quiet', s.phase === 'over' && s.health === 60, s);
    await put(5.4, 20, 0); await wait(300); await shot('exit');
    await page.keyboard.down('w'); await wait(4200); await page.keyboard.up('w');
    s = await state(); check('walking the path leads to the river', s.place === 'river', s);
    await wait(900); await shot('arrive');
    await page.reload(); await page.waitForSelector('html[data-ready="1"]', { state: 'attached' }); s = await state(); check('and he is still there tomorrow', s.place === 'river', s);
  },
  async finds() {
    const { page, state, put, check, shot, wait } = await open(null, saved({ at: 'village', visited: ['yard', 'village'], cleared: ALL }));
    await put(-16.6, -3.9, Math.PI); await wait(700); let s = await state(); check('sees the gourd', /gourd/.test(s.prompt ?? ''), s); await shot('find');
    const had = s.bag.gourd; await page.keyboard.press('e'); await wait(300); s = await state(); check('takes it', s.bag.gourd === had + 1, s);
    await page.keyboard.press('r'); await wait(1500); s = await state(); check('eating heals', s.health > 60, s);
    await put(-4.9, -12.3, -0.4); await wait(1200); s = await state(); check('Ise can be spoken to', /Ise/.test(s.prompt ?? ''), s);
    await page.keyboard.press('e'); await wait(1100); s = await state(); check('she speaks', !!s.speech, s); await shot('ise');
    for (let i = 0; i < 6 && (await state()).speech; i++) { await page.keyboard.press('e'); await wait(200); }
    s = await state(); check('and stops, and gives him salve', !s.speech && s.bag.salve === 1, s);
    await put(-3.4, 6.2, 2.6); await wait(600); await page.keyboard.press('e'); await wait(1200); s = await state(); check('Kiku counts boats', /boats/.test(s.speech ?? ''), s); await shot('kiku');
  },
  async stealth() {
    const { page, state, put, check, shot, wait } = await open('ridge');
    const at = await page.evaluate(() => { const f = window.beacon.play.fight.fighters[2]; const h = f.mover.heading; return [f.x - Math.sin(h) * 5, f.z - Math.cos(h) * 5, h]; });
    await page.keyboard.press('c'); await put(...at); await wait(800); await shot('creep');
    await page.keyboard.down('w'); for (let i = 0; i < 40 && !/shadow/.test((await state()).prompt ?? ''); i++) await wait(100); await page.keyboard.up('w');
    let s = await state(); check('can strike from the shadow', /shadow/.test(s.prompt ?? ''), s); await shot('shadow');
    await page.mouse.click(960, 540);
    await wait(260); await shot('shadow-hit'); await wait(900); s = await state(); check('one quiet blow is enough', s.foes[1][2] && s.shadow > 20, s);
  },
  async map() {
    const { page, state, check, shot, wait } = await open(null, saved({ visited: ['yard', 'river', 'ridge'], cleared: ALL }));
    await page.keyboard.press('m'); await wait(400); let s = await state(); check('M opens the map', s.map, s);
    await page.keyboard.press('d', { delay: 80 }); await wait(200); s = await state(); check('D picks the river', s.picked === 'river', s); await shot('map-river');
    await page.keyboard.press('d', { delay: 80 }); await wait(200); await page.keyboard.press('e'); await wait(300); s = await state(); check('unwalked places are refused', s.map && s.picked === 'bamboo', s);
    await page.keyboard.press('a', { delay: 80 }); await wait(200); await page.keyboard.press('e'); await wait(2500); s = await state(); check('E travels', !s.map && s.place === 'river', s);
    for (const k of ['Escape', 'ArrowUp', 'ArrowUp', 'Enter']) { await page.keyboard.press(k); await wait(200); } await wait(1500); for (const k of ['ArrowDown', 'Enter', 'Enter']) { await page.keyboard.press(k); await wait(200); } await wait(1200); await page.keyboard.press('e'); await wait(1500); s = await state(); check('starting again from the main menu', s.place === 'yard' && s.health === 100 && s.phase !== 'over', s);
  },
  async ending() {
    const { page, state, put, check, shot, wait } = await open(null, saved({ at: 'beacon', from: 'bamboo', visited: ['yard', 'beacon'], cleared: { ...ALL, beacon: [0] } }));
    await put(0.4, -2.9, Math.PI); await wait(900); let s = await state(); check('the wood can be lit', /light/.test(s.prompt ?? ''), s); await shot('end-0');
    await page.keyboard.press('e'); await wait(1500); await shot('end-1');
    const stand = () => page.evaluate(() => { const { play } = window.beacon; for (const f of play.fight.hunters()) { f.health = 0; f.away = true; } return { lit: play.journey.lit, foes: play.fight.hunters().length, goal: play.roam.goal?.lines.at(-1)?.text }; });
    let groups = 0; for (const end = Date.now() + 45000; Date.now() < end;) { const came = (await state()).phase === 'coming' || (await state()).phase === 'fight'; const q = await stand(); if (came) groups++; if (q.lit) break; await wait(700); }
    check('three groups come for the fire, then it burns', groups === 3 && (await stand()).lit, { groups }); await wait(3000); await shot('end-2');
    await page.evaluate(() => { window.beacon.play.since = 38; }); await wait(1200); await shot('end-3');
    await page.evaluate(() => { window.beacon.play.since = 53; }); await wait(600); await shot('end-4');
    await page.evaluate(() => { window.beacon.play.since = 56.8; }); await wait(900);
    await page.keyboard.down('w'); await wait(500); await page.keyboard.up('w'); s = await state(); check('and he can go on walking', !(await page.evaluate(() => window.beacon.play.ended)), s);
  },
};
const want = process.argv.slice(2);
await Promise.all(Object.keys(parts).filter((k) => !want.length || want.includes(k)).map((k) => parts[k]().catch((e) => problems.push(`${k}: ${e.message}`))));
await browser.close();
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
