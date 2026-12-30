// The workshop, a page beside the game: who is playing what right now, which bugs are found and solved, what has been built.
//   npm run studio        then open http://localhost:5180
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CREW, HERE, LIVE, read } from './log.mjs';

const mine = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 5180);

/** The island as the game knows it. */
function island() {
  const t = readFileSync(join(mine, '../src/content/places.ts'), 'utf8');
  const starts = [...t.matchAll(/id: '(\w+)', danger: (\d), name: '([^']+)'.*?map: \[(\d+), (\d+)\]/g)];
  const places = starts.map(([, id, danger, name, x, y]) => ({ id, danger: +danger, name, x: +x, y: +y }));
  const paths = [];
  starts.forEach((m, i) => {
    const part = t.slice(m.index, starts[i + 1]?.index ?? t.indexOf('export const PATHS'));
    for (const [, to] of part.matchAll(/\bto: '(\w+)'/g)) if (m[1] < to && places.some((q) => q.id === to)) paths.push([m[1], to]);
  });
  return { places, paths };
}

let pushes = [];
const history = () => execFile('git', ['log', '--format=%h%x09%aI%x09%s', '-n', '400'], { cwd: mine }, (e, out) => {
  if (!e) pushes = out.trim().split('\n').map((l) => { const [id, at, text] = l.split('\t'); return { id, at, text }; });
});
history();
setInterval(history, 5000);

const page = () => ({ crew: CREW, ...island(), ...read(), pushes });
const watchers = new Set();
let was = '';
setInterval(() => {
  if (!watchers.size) return;
  const now = JSON.stringify(page());
  if (now === was) return;
  was = now;
  for (const w of watchers) w.write(`data: ${now}\n\n`);
}, 1000);

createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(readFileSync(join(mine, 'index.html')));
  if (pathname === '/state') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(page()));
  if (pathname === '/live') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write(`data: ${JSON.stringify(page())}\n\n`);
    watchers.add(res);
    return void req.on('close', () => watchers.delete(res));
  }
  const m = /^\/(shots|seen)\/([\w.-]+\.jpg)$/.exec(pathname);
  const file = m && join(m[1] === 'shots' ? join(HERE, 'shots') : LIVE, basename(m[2]));
  if (file && existsSync(file)) return res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': statSync(file).size, 'cache-control': 'no-store' }).end(readFileSync(file));
  res.writeHead(404).end('nothing here');
}).on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  // Started twice: the first one still serves the page.
  console.log(`the workshop is already open: http://localhost:${port}`);
  process.exit(0);
}).listen(port, '127.0.0.1', () => console.log(`the workshop is open: http://localhost:${port}`));
