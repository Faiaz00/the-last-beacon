// Writes into the workshop's log.
//   node studio/note.mjs bug combat "title" --place village --where "10.2, 5" --bad blocks|annoys|polish --how "commands that show it" --seen "2 of 3" [--shot picture.png]
//   node studio/note.mjs move 12 fixing|solved|checked|dropped director "what was done"
//   node studio/note.mjs doing movement "climbs the harbour tower" [--place harbour] [--state working|resting]
//   node studio/note.mjs task key "title" done|now|next [--group "Playtest team"] [--note "one line"]
//   node studio/note.mjs list [combat] [found]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { add, CREW, HERE, live, read, STATES } from './log.mjs';

const plain = [];
const more = {};
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (more[args[i].slice(2)] = args[++i]) : plain.push(args[i]);
const [what, ...a] = plain;
const stop = (t) => { console.error(t); process.exit(1); };
const known = (who) => CREW.some((c) => c.id === who) || stop(`Nobody here is called ${who}. ${CREW.map((c) => c.id).join(', ')}`);

if (what === 'bug') {
  const [who, title] = a;
  known(who);
  if (!title) stop('What is wrong?');
  if (!['blocks', 'annoys', 'polish'].includes(more.bad)) stop('--bad blocks, annoys or polish');
  const same = read().bugs.find((b) => b.title === title && !['checked', 'dropped'].includes(b.state));
  if (same) stop(`That is already number ${same.id}.`);
  let shot;
  if (more.shot) {
    if (!existsSync(more.shot)) stop(`No picture at ${more.shot}`);
    mkdirSync(join(HERE, 'shots'), { recursive: true });
    shot = `${Date.now()}-${who}.jpg`;
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '-Z', '1280', more.shot, '--out', join(HERE, 'shots', shot)], { stdio: 'ignore' });
  }
  add({ kind: 'bug', who, title, place: more.place, where: more.where, bad: more.bad, how: more.how, seen: more.seen, shot });
  console.log(`number ${read().bugs.findLast((b) => b.title === title).id}`);
} else if (what === 'move') {
  const [id, to, by, note] = a;
  known(by);
  if (!STATES.includes(to)) stop(STATES.join(', '));
  if (!read().bugs[Number(id) - 1]) stop(`There is no number ${id}.`);
  add({ kind: 'move', id: Number(id), to, by, note });
} else if (what === 'doing') {
  known(a[0]);
  live(a[0], { doing: a[1], state: more.state ?? 'working', ...(more.place && { place: more.place }) });
} else if (what === 'task') {
  const [key, title, state] = a;
  if (!['done', 'now', 'next'].includes(state)) stop('done, now or next');
  add({ kind: 'task', key, title, state, ...(more.group && { group: more.group }), ...(more.note && { note: more.note }) });
} else if (what === 'list') {
  for (const b of read().bugs) if (a.every((w) => [b.who, b.state, b.bad].includes(w))) console.log(`${b.id} ${b.state} ${b.bad} ${b.who} ${b.place ?? ''} ${b.title}`);
} else stop('bug, move, doing, task or list');
