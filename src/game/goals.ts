import { CHAPTERS, NIGHTS, type Chapter, type Deed, type Step, type Test } from '../content/objectives';
import { PLACE_IDS, PLACES, START, type PlaceId } from '../content/places';
import { extra } from '../combat/bout';
import type { Journey } from './journey';

/** What he owns, as far as the goals care. */
export interface Owns { upgrades: number; charms: ReadonlySet<string>; arms?: ReadonlySet<string> }
export interface Line { text: string; done: boolean; now: boolean; extra: boolean }
export interface Goal { title: string; lines: Line[]; step: Step | null }

export const deed = (d: Deed): string => `did:${d}`;

/** The place a step has to be done in. Null: anywhere. */
export function placeOf(t: Test): PlaceId | null {
  return 'go' in t ? t.go : 'beat' in t ? t.beat : 'at' in t ? t.at ?? null : 'light' in t ? t.light : 'work' in t ? t.work : null;
}

/** The things a step wants done in its place, as numbers in that place's list. */
export const worksOf = (t: Extract<Test, { work: PlaceId }>): number[] => (PLACES[t.work].works ?? []).flatMap((w, i) => ((!t.kind || w.kind === t.kind) && (t.nr === undefined || t.nr === i) ? [i] : []));

/** Who comes for the fire, one group after the other. */
export const standing = (p: PlaceId): number[] => PLACES[p].camps.flatMap((c, i) => (c.stand ? [i] : []));

export function done(t: Test, j: Journey, own: Owns): boolean {
  if ('go' in t) return j.visited.has(t.go);
  if ('beat' in t) return t.camp === undefined ? j.beaten(t.beat) : !!j.cleared.get(t.beat)?.has(t.camp);
  if ('meet' in t) return j.taken.has(`met:${t.meet}`);
  if ('find' in t) return own.charms.has(t.find);
  if ('own' in t) return !!own.arms?.has(t.own);
  if ('gear' in t) return own.upgrades >= t.gear;
  if ('did' in t) return j.taken.has(deed(t.did));
  if ('work' in t) return worksOf(t).every((i) => j.worked(t.work, i));
  return j.lit;
}

/** How far along, where there is something to count. */
function count(t: Test, j: Journey, own: Owns): string {
  if ('beat' in t && t.camp === undefined) {
    const all = PLACES[t.beat].camps.flatMap((c, i) => (extra(c) ? [] : [i]));
    return all.length > 1 ? `  ${all.filter((i) => j.cleared.get(t.beat)?.has(i)).length}/${all.length}` : '';
  }
  if ('work' in t) {
    const all = worksOf(t);
    return all.length > 1 ? `  ${all.filter((i) => j.worked(t.work, i)).length}/${all.length}` : '';
  }
  if ('light' in t) {
    const all = standing(t.light);
    return `  ${all.filter((i) => j.cleared.get(t.light)?.has(i)).length}/${all.length}`;
  }
  return 'gear' in t && t.gear > 1 ? `  ${Math.min(own.upgrades, t.gear)}/${t.gear}` : '';
}

const NOTHING: Owns = { upgrades: 0, charms: new Set() };
/** Every step the story cannot do without, one after the other. */
export const LINE: readonly { chapter: Chapter; step: Step }[] = CHAPTERS.flatMap((chapter) => chapter.steps.filter((s) => !s.extra).map((step) => ({ chapter, step })));

/** The number of the step he is at. Past the end once the fire burns. */
export function turn(j: Journey): number {
  if (j.lit) return LINE.length;
  const i = LINE.findIndex(({ step }) => !done(step.test, j, NOTHING));
  return i < 0 ? LINE.length : i;
}
export const chapterOf = (j: Journey): Chapter | null => LINE[turn(j)]?.chapter ?? null;

/** Every place the story has led him to so far. The rest is closed. */
export function opened(j: Journey): ReadonlySet<PlaceId> {
  if (j.free) return new Set(PLACE_IDS);
  return new Set([START, ...LINE.slice(0, turn(j) + 1).flatMap(({ step }) => placeOf(step.test) ?? [])]);
}

/** It is somebody's or something's turn later in the story, not now. */
export function early(j: Journey, is: (t: Test) => boolean): boolean {
  return !j.free && LINE.findIndex(({ step }) => is(step.test)) > turn(j);
}

/** Where the story goes on: for a journey that stands somewhere it cannot be yet. */
export function whereabouts(j: Journey): PlaceId {
  const open = opened(j);
  if (open.has(j.at)) return j.at;
  const steps = LINE.slice(0, turn(j) + 1).flatMap(({ step }) => placeOf(step.test) ?? []);
  return steps.reverse().find((p) => j.visited.has(p)) ?? START;
}

/** How long he still has. */
export function night(j: Journey): string {
  const left = NIGHTS + 1 - (chapterOf(j)?.night ?? NIGHTS);
  return left > 1 ? `${left} nights left` : 'the last night';
}

/** What there is to do now. Null once the fire burns. */
export function goal(j: Journey, own: Owns): Goal | null {
  const c = chapterOf(j);
  if (!c) return null;
  const { step } = LINE[turn(j)]!;
  return {
    title: c.title, step,
    lines: c.steps.map((s) => ({ text: s.text + count(s.test, j, own), done: done(s.test, j, own), now: s === step, extra: !!s.extra })),
  };
}
