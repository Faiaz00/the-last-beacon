// The workshop's memory: one line for everything that happens, read back into bugs, tasks and people.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = process.env.STUDIO ?? dirname(fileURLToPath(import.meta.url));
export const LOG = join(HERE, 'log.jsonl');
export const LIVE = join(HERE, 'live');
export const CREW = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'crew.json'), 'utf8'));
/** Where a bug can stand. */
export const STATES = ['found', 'fixing', 'solved', 'checked', 'dropped'];

/** Small lines are written in one go, so several people can write at once. */
export function add(line) {
  appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), ...line })}\n`);
}

/** What somebody does this minute. This is not kept. */
export function live(who, what) {
  mkdirSync(LIVE, { recursive: true });
  const file = join(LIVE, `${who}.json`);
  let was = {};
  try { was = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first time */ }
  const recent = what.doing && what.doing !== was.doing ? [{ at: new Date().toISOString(), text: what.doing }, ...(was.recent ?? [])].slice(0, 12) : was.recent ?? [];
  writeFileSync(file, JSON.stringify({ ...was, ...what, recent, at: new Date().toISOString() }));
}

export function read() {
  const bugs = [];
  const tasks = new Map();
  for (const line of existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n') : []) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.kind === 'bug') bugs.push({ ...e, id: bugs.length + 1, state: 'found', story: [{ at: e.at, to: 'found', by: e.who }] });
    else if (e.kind === 'move') {
      const b = bugs[e.id - 1];
      if (!b) continue;
      b.state = e.to;
      b.story.push({ at: e.at, to: e.to, by: e.by, note: e.note });
    } else if (e.kind === 'task') tasks.set(e.key, { ...tasks.get(e.key), ...e });
  }
  const people = {};
  for (const f of existsSync(LIVE) ? readdirSync(LIVE) : []) {
    if (!f.endsWith('.json')) continue;
    const who = f.slice(0, -5);
    try { people[who] = JSON.parse(readFileSync(join(LIVE, f), 'utf8')); } catch { continue; }
    const pic = join(LIVE, `${who}.jpg`);
    if (existsSync(pic)) people[who].seen = Math.round(statSync(pic).mtimeMs);
  }
  return { bugs, tasks: [...tasks.values()], people };
}
