// Walks the whole story from the drill yard to the fire, in its own order, over real roads and with real key presses.
// Only the fights are decided by hand. Three walks side by side share the way between them, each begins where the one
// before it ends. Usage: node tools/story.mjs [first step] [last step]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('captures/story', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const base = process.env.BASE ?? 'http://localhost:5173/';
const problems = [];
const ready = (page) => page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 20000 });
async function open() {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text().slice(0, 500)));
  page.on('pageerror', (e) => problems.push(e.stack ?? e.message));
  await page.goto(`${base}?go`);
  await ready(page);
  return page;
}
const t0 = Date.now();
async function walk(from, last) {
  const page = await open();
  const wait = (ms) => page.waitForTimeout(ms);
  const steps = await page.evaluate(async () => (await import('/src/game/goals.ts')).LINE.map((l) => ({ chapter: l.chapter.title, night: l.chapter.night, text: l.step.text, test: l.step.test })));
  if (from) {
    // Everything up to here has been done already.
    await page.evaluate(async (from) => {
      const { LINE, deed, worksOf, placeOf } = await import('/src/game/goals.ts');
      const { PLACES } = await import('/src/content/places.ts');
      const s = { v: 1, at: 'yard', from: null, visited: ['yard'], cleared: {}, taken: [], bag: null, health: 100, shadow: 20, lit: false };
      for (const { step: { test: t } } of LINE.slice(0, from)) {
        s.at = placeOf(t) ?? s.at;
        if (t.go) s.visited.push(t.go);
        if (t.beat) s.cleared[t.beat] = t.camp === undefined ? PLACES[t.beat].camps.flatMap((c, n) => (c.stand ? [] : [n])) : [...(s.cleared[t.beat] ?? []), t.camp];
        if (t.meet) s.taken.push(`met:${t.meet}`);
        if (t.did) s.taken.push(deed(t.did));
        if (t.work) for (const n of worksOf(t)) s.taken.push(`work:${t.work}:${n}`);
      }
      window.addEventListener('pagehide', () => localStorage.setItem('the-last-beacon', JSON.stringify(s)));
    }, from);
    await page.reload();
    await ready(page);
  }
  const state = () => page.evaluate(async () => {
    const { opened, goal, LINE, turn } = await import('/src/game/goals.ts');
    const { play } = window.beacon; const j = play.journey; const m = play.world.player.mover;
    // This walks the story, it does not fight it: nobody can hurt him here.
    if (!play.fight.player.dead) play.fight.player.health = 1e6;
    return { place: play.roam.place.id, x: m.x, z: m.z, goal: LINE[turn(j)]?.step.text ?? null, open: [...opened(j)], prompt: play.hud.prompt?.text ?? null, lit: j.lit, phase: play.bout.phase, camps: play.bout.camps.map((c, n) => `${n}${play.bout.cleared.has(n) ? 'x' : ''}:${c.who.filter((w) => !play.fight.fighters[w.enemy + 1].away).length}`).join(' '), talking: !!play.hud.speech };
  });
  const put = (x, z, h) => page.evaluate(([x, z, h]) => { const { play } = window.beacon; play.world.player.mover.place(x, z, h); play.rig.yaw = h; play.pilot.target = null; }, [x, z, h]);
  const fell = (camps) => page.evaluate((list) => { const { play } = window.beacon; play.fight.player.health = 1e6; play.bout.camps.forEach((c, n) => { if (list ? list.includes(n) : !c.tower && !c.needs) for (const w of c.who) { const f = play.fight.fighters[w.enemy + 1]; if (!f.away && !f.kept) { f.health = 0; f.away = true; } } }); }, camps);
  const fail = (what, note) => { console.log('FAIL', what, JSON.stringify(note)); problems.push(what); };
  const until = async (what, ok, ms = 7000) => { const end = Date.now() + ms; let s; do { s = await state(); if (ok(s)) return s; await wait(150); } while (Date.now() < end); fail(what, s); return s; };
  /** Goes near something from a side where he can stand and is offered it. */
  const near = async (x, z, r, want) => {
    for (const a of [0, 1, -1, 2, -2, 3]) {
      await put(x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI);
      for (let i = 0; i < 7; i++) { await wait(120); const s = await state(); if (want.test(s.prompt ?? '')) return true; }
    }
    return false;
  };
  let title = '';
  const shot = (n) => page.screenshot({ path: `captures/story/${n}.png` });
  for (const [i, s] of steps.entries()) {
    if (i < from || i >= last) continue;
    if (problems.length) return;
    if (s.chapter !== title) { title = s.chapter; console.log(`-- ${title}, night ${s.night}, ${Math.round((Date.now() - t0) / 1000)} s`); }
    const t = s.test;
    // The guards of a cage may have fallen together with the ones before them.
    const past = t.beat ? steps[i + 1]?.text : null;
    const at = await until(`the goal is now "${s.text}"`, (q) => q.goal === s.text || q.goal === past || q.lit);
    if (past && at.goal === past) continue;
    const mine = `${s.chapter}: ${s.text}`;
    const to = t.go ?? t.light ?? t.at;
    if (to && (t.go || at.place !== to)) {
      // Over every road between here and there.
      for (let hop = 0; hop < 5 && (await state()).place !== to; hop++) {
        const e = await page.evaluate((to) => { const { play } = window.beacon; const { place, journey } = play.roam; const next = journey.way(place.id, to)[0]; const e = place.exits.find((o) => o.to === next); return { ...e }; }, to);
        await put(e.x + Math.sin(e.heading) * 5, e.z + Math.cos(e.heading) * 5, e.heading + Math.PI);
        // A patrol may have come back since, and nobody leaves in the middle of a fight.
        await fell(null); await wait(700);
        await page.keyboard.down('w');
        await until(`${mine}: the road to ${e.to}`, (q) => q.place === e.to, 9000);
        await page.keyboard.up('w');
        await wait(500);
      }
      if (t.go) await wait(500), await shot(`${String(i).padStart(2, '0')}-${to}`);
      if (t.go) continue;
    }
    if (t.beat) {
      const end = Date.now() + 20000;
      while ((await state()).goal === s.text && Date.now() < end) { await fell(t.camp === undefined ? null : [t.camp]); await page.evaluate(() => window.beacon.advance(0.7)); await wait(60); }
      if ((await state()).goal === s.text) fail(mine, await state());
    } else if (t.meet) {
      const p = await page.evaluate((who) => { const o = window.beacon.play.roam.people.find((q) => q.person.who === who); return { name: o.person.name, hidden: o.actor.hidden, x: o.actor.mover?.x ?? o.person.x, z: o.actor.mover?.z ?? o.person.z, held: o.person.held?.to }; }, t.meet);
      const [x, z] = p.held ?? [p.x, p.z];
      if (!(await near(x, z, 1.5, new RegExp(p.name)))) fail(`${mine}: is offered`, { ...p, ...(await state()) });
      await page.keyboard.press('e'); await wait(900);
      await shot(`${String(i).padStart(2, '0')}-${t.meet}`);
      for (let k = 0; k < 14 && (await state()).talking; k++) { await page.keyboard.press('e'); await wait(90); }
    } else if (t.work) {
      const works = await page.evaluate((t) => window.beacon.play.roam.place.works.map((w, n) => ({ n, kind: w.kind, x: w.x, z: w.z, turn: w.turn ?? 0, text: w.text })).filter((w) => (t.nr === undefined || t.nr === w.n) && (!t.kind || t.kind === w.kind)), t);
      for (const w of works) {
        const [dx, dz] = w.kind === 'burn' ? [0, 1] : w.kind === 'ring' ? [-2.8, 0] : [Math.cos(w.turn) * 2, -Math.sin(w.turn) * 2];
        await fell(null);
        await put(w.x + dx, w.z + dz, Math.atan2(-dx, -dz)); await wait(700);
        if ((await state()).prompt !== w.text && !(await near(w.x, w.z, 2, new RegExp(w.text)))) fail(`${mine} (${w.n}) is offered`, await state());
        await page.keyboard.press('e'); await wait(700);
      }
      await shot(`${String(i).padStart(2, '0')}-work`);
    } else if (t.light) {
      // The hill is held against everybody who comes, one group after the other.
      for (const end = Date.now() + 45000; !(await state()).lit && Date.now() < end;) { await fell(null); await page.evaluate(() => window.beacon.advance(0.7)); await wait(60); }
    } else if (t.did) {
      await put(0.4, -2.9, Math.PI); await wait(900);
      await shot(`${String(i).padStart(2, '0')}-wood`);
      await page.keyboard.press('e'); await wait(1200);
    }
  }
  if (last >= steps.length) {
    await until('the fire burns', (q) => q.lit);
    await wait(2500); await shot('end');
  }
  await page.close();
  console.log(`steps ${from} to ${Math.min(last, steps.length) - 1} in ${Math.round((Date.now() - t0) / 1000)} s`);
}
const [a, b] = process.argv.slice(2).map(Number);
await Promise.all((process.argv[2] ? [[a, b || 999]] : [[0, 18], [18, 34], [34, 49], [49, 62], [62, 999]]).map(([f, l]) => walk(f, l).catch((e) => problems.push(`from ${f}: ${e.message}`))));
await browser.close();
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
