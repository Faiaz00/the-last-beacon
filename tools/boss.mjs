// Fights each boss in his place with a simple pair of hands, checks his phases and takes pictures. Usage: node tools/boss.mjs [naidan masanari arslan]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/boss', { recursive: true });
const WHERE = { naidan: 'shallows', masanari: 'bamboo', arslan: 'cape' };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(WHERE);
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
let bad = 0;
await Promise.all(want.map(async (who) => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && (bad++, console.log(who, m.text().slice(0, 400))));
  page.on('pageerror', (e) => (bad++, console.log(who, e.stack)));
  const id = WHERE[who];
  await page.addInitScript(([p, first]) => localStorage.setItem('the-last-beacon', JSON.stringify({ v: 1, at: p, from: null, visited: [p], cleared: { [p]: first }, taken: [], bag: { items: { riceBall: 6, gourd: 4, salve: 3 }, charms: [], item: 'riceBall', arms: 'sword', coins: 0, gear: { sword: 3, armour: 3, shield: 3 } }, health: 136, shadow: 20, lit: false, help: false })), [id, id === 'shallows' ? [] : [0]]);
  await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?go&open`);
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 25000 });
  await page.evaluate(() => {
    const { play } = window.beacon;
    play.still = true; play.input.capture = () => {};
    const { fight, bout } = play;
    const me = fight.player;
    const boss = fight.fighters.find((f) => f.kind.phases);
    const h = boss.mover.heading;
    me.mover.place(boss.x + Math.sin(h) * 9, boss.z + Math.cos(h) * 9, h + Math.PI);
    play.look();
    const seen = { stages: [], told: {}, hurts: 0, parries: 0, deaths: 0, tide: 0, frames: 0, lines: [] };
    fight.events.on('phase', ({ line }) => seen.lines.push(line));
    fight.events.on('tell', ({ who, tell }) => { if (who === boss) seen.told[tell] = (seen.told[tell] ?? 0) + 1; });
    fight.events.on('blow', (b) => { if (b.to === boss) (seen.log ??= []).push(`${Math.round(seen.frames / 6) / 10}s ${b.move} ${b.outcome}${b.crit ? ' CRIT' : ''} ${Math.round(boss.health)}`); if (b.to === me) { if (b.outcome === 'hit') seen.hurts++; else if (b.outcome !== 'dodge') seen.parries++; } });
    bout.events.on('lost', () => seen.deaths++);
    let wait = 0;
    let act = null;
    const key = (c, on) => play.input.down[on ? 'add' : 'delete'](c);
    fight.events.on('tell', ({ who, tell }) => { if (who === boss) act = { tell, in: tell === 'red' ? 14 : 20 }; });
    window.play30 = (n) => {
      for (let i = 0; i < n && !boss.dead; i++) {
        seen.frames++;
        if (bout.phase === 'lost') { if (bout.frame > 130) bout.again(); }
        else {
          if (!play.pilot.target && me.reach(boss) < 12) play.input.presses.press('lock');
          const d = me.reach(boss);
          if (!play.pilot.target) play.rig.yaw = Math.atan2(boss.x - me.x, boss.z - me.z);
          key('KeyW', d > 2.1);
          if (act && --act.in <= 0) { play.input.presses.press(act.tell === 'red' ? 'dodge' : 'block'); if (act.tell !== 'red') { key('Mouse2', true); wait = 16; } act = null; }
          else if (!act && wait <= 0 && d < 2.6 && seen.frames % 14 === 0) play.input.presses.press(seen.frames % 5 ? 'light' : 'heavy');
          if (wait > 0 && --wait === 0) key('Mouse2', false);
          if (me.health < 45) play.input.presses.press('heal');
        }
        window.beacon.advance(1 / 60);
        play.view(1 / 60, 1);
        seen.tide = Math.max(seen.tide, play.world.water?.tide.value ?? 0);
      }
      return { stage: boss.stage, health: boss.health / boss.kind.health, dead: boss.dead, mine: me.health, phase: bout.phase, d: me.reach(boss), ...seen };
    };
  });
  let last = -1;
  let s;
  for (let i = 0; i < 900; i++) {
    s = await page.evaluate(() => window.play30(30));
    if (s.dead) break;
    if (s.stage !== last && s.phase === 'fight') {
      last = s.stage;
      await page.evaluate(() => { window.play30(24); play30; window.beacon.frame(2); });
      await page.screenshot({ path: `captures/boss/${who}-${last}.png` });
    }
  }
  await page.evaluate(() => { window.beacon.frame(1); });
  await page.screenshot({ path: `captures/boss/${who}-end.png` });
  await page.evaluate(() => { window.beacon.advance(4); window.beacon.frame(2); });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('the-last-beacon')).cleared);
  if (!process.env.LOG) delete s.log;
  delete s.lines;
  console.log(who, JSON.stringify({ ...s, seconds: Math.round(s.frames / 60), kept }));
}));
await browser.close();
process.exit(bad ? 1 : 0);
