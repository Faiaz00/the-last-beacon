// Renders every sound without playing it and measures it. Usage: node tools/sound.mjs [out folder for wav files]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(e.message));
await page.goto(`${process.env.BASE ?? 'http://localhost:5173/'}?silhouettes`);
const rows = await page.evaluate(async (wav) => {
  const { Kit } = await import('/src/audio/kit.ts');
  const V = await import('/src/audio/voices.ts');
  const { Music } = await import('/src/audio/music.ts');
  const { Ambience } = await import('/src/audio/ambience.ts');
  const list = {
    'whoosh sword': V.whoosh('sword', false), 'whoosh heavy': V.whoosh('sword', true), 'whoosh daggers': V.whoosh('daggers', false), 'whoosh nunchucks': V.whoosh('nunchucks', false), 'whoosh club': V.whoosh('club', true),
    'hit light': V.strike('sword', false), 'hit heavy': V.strike('sword', true), 'hit nunchucks': V.strike('nunchucks', false), block: V.block(false), parry: V.parry, perfect: V.perfect, broken: V.broken,
    'tell white': V.tell('white'), 'tell gold': V.tell('gold'), 'tell red': V.tell('red'), 'step earth': V.step('earth', 1), 'step grass': V.step('grass', 1), 'step water': V.step('water', 1), 'step stone': V.step('stone', 1),
    dash: V.dash, land: V.land(1), fall: V.fall, draw: V.draw('sword'), 'draw daggers': V.draw('daggers'), 'draw nunchucks': V.draw('nunchucks'), sheathe: V.sheathe, effort: V.effort(1, true), heal: V.heal, take: V.take, charge: V.charge, skill: V.skill,
    seen: V.seen, 'quiet kill': V.quietKill, lost: V.lost, won: V.won, tick: V.tick, page: V.page, horn: V.horn, drum: V.drum(1, 1), flute: V.flute(293.7, 2.5, 0.3),
  };
  const rate = 44100;
  const measure = (name, d) => {
    let peak = 0; let last = 0; let sum = 0; let bright = 0; let prev = 0; let bad = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (!(a < 1e4)) bad++; if (a > peak) peak = a; sum += a * a; bright += Math.abs(d[i] - prev); prev = d[i]; }
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.02) last = i;
    let abs = 0; for (const v of d) abs += Math.abs(v);
    return { name, peak: +peak.toFixed(2), rms: +Math.sqrt(sum / d.length).toFixed(3), seconds: +(last / rate).toFixed(2), bright: +((bright / Math.max(abs, 1e-9)) * 10).toFixed(1), bad, ...(wav ? { data: Array.from(d, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)) } : {}) };
  };
  const res = [];
  for (const [name, v] of Object.entries(list)) {
    const c = new OfflineAudioContext(1, rate * 3.4, rate);
    v(new Kit(c), c.destination, 0.01);
    res.push(measure(name, (await c.startRendering()).getChannelData(0)));
  }
  for (const [tension, stage] of [['calm', 0], ['watched', 0], ['fight', 0], ['boss', 0], ['boss', 1], ['boss', 2]]) {
    const c = new OfflineAudioContext(1, rate * 16, rate);
    const m = new Music(new Kit(c), c.destination);
    m.tension = tension; m.stage = stage;
    for (let t = 0; t < 15.8; t += 0.128) void c.suspend(t).then(() => { m.update(c.currentTime); void c.resume(); });
    res.push(measure(`music ${tension} ${stage}`, (await c.startRendering()).getChannelData(0)));
  }
  for (const [name, a] of Object.entries({ calm: { gust: 0.3 }, storm: { gust: 1.4, rain: 1 }, river: { gust: 0.5, river: 1, leaves: 1 }, 'sea at night': { gust: 0.4, sea: 1, night: 1 }, fire: { gust: 0.4, fire: 1 }, 'held breath': { gust: 0.4, hush: 1, leaves: 1 } })) {
    const c = new OfflineAudioContext(1, rate * 10, rate);
    const m = new Ambience(new Kit(c), c.destination);
    for (let t = 0; t < 9.8; t += 0.128) void c.suspend(t).then(() => { m.update(c.currentTime, { gust: 0, river: 0, sea: 0, fire: 0, rain: 0, night: 0, leaves: 0, hush: 0, ...a }); void c.resume(); });
    res.push(measure(`air ${name}`, (await c.startRendering()).getChannelData(0)));
  }
  return res;
}, !!out);
await browser.close();
for (const r of rows) {
  console.log(`${r.name.padEnd(18)} peak ${String(r.peak).padStart(5)}  rms ${String(r.rms).padStart(6)}  ${String(r.seconds).padStart(5)} s  bright ${String(r.bright).padStart(5)}${r.bad ? '  BAD' : ''}`);
  if (!out) continue;
  mkdirSync(out, { recursive: true });
  const b = Buffer.alloc(44 + r.data.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + r.data.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(r.data.length * 2, 40);
  r.data.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  writeFileSync(`${out}/${r.name.replaceAll(' ', '-')}.wav`, b);
}
