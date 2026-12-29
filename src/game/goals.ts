import { CHAPTERS, type Chapter, type Deed, type Step, type Test } from '../content/objectives';
import { PLACES, type PlaceId } from '../content/places';
import type { Journey } from './journey';

/** What he owns, as far as the goals care. */
export interface Owns { upgrades: number; charms: ReadonlySet<string> }
export interface Line { text: string; done: boolean; now: boolean; extra: boolean }
export interface Goal { title: string; lines: Line[]; step: Step | null }

export const deed = (d: Deed): string => `did:${d}`;

/** The place a step has to be done in. Null: anywhere. */
export function placeOf(t: Test): PlaceId | null {
  return 'go' in t ? t.go : 'beat' in t ? t.beat : 'at' in t ? t.at : 'light' in t ? t.light : 'work' in t ? t.work : null;
}

/** The things a step wants done in its place, as numbers in that place's list. */
export const worksOf = (t: Extract<Test, { work: PlaceId }>): number[] => (PLACES[t.work].works ?? []).flatMap((w, i) => (!t.kind || w.kind === t.kind ? [i] : []));

export function done(t: Test, j: Journey, own: Owns): boolean {
  if ('go' in t) return j.visited.has(t.go);
  if ('beat' in t) return t.camp === undefined ? j.beaten(t.beat) : !!j.cleared.get(t.beat)?.has(t.camp);
  if ('meet' in t) return j.taken.has(`met:${t.meet}`);
  if ('find' in t) return own.charms.has(t.find);
  if ('gear' in t) return own.upgrades >= t.gear;
  if ('did' in t) return j.taken.has(deed(t.did));
  if ('work' in t) return worksOf(t).every((i) => j.worked(t.work, i));
  return j.lit;
}

/** How far along, where there is something to count. */
function count(t: Test, j: Journey, own: Owns): string {
  if ('beat' in t && t.camp === undefined) {
    const all = PLACES[t.beat].camps.length;
    return all > 1 ? `  ${Math.min(all, j.cleared.get(t.beat)?.size ?? 0)}/${all}` : '';
  }
  if ('work' in t) {
    const all = worksOf(t);
    return all.length > 1 ? `  ${all.filter((i) => j.worked(t.work, i)).length}/${all.length}` : '';
  }
  return 'gear' in t && t.gear > 1 ? `  ${Math.min(own.upgrades, t.gear)}/${t.gear}` : '';
}

export const chapterOf = (j: Journey, own: Owns): Chapter | null => (j.lit ? null : CHAPTERS.find((c) => c.steps.some((s) => !s.extra && !done(s.test, j, own))) ?? null);

/** What there is to do now. Null once the fire burns. */
export function goal(j: Journey, own: Owns): Goal | null {
  const c = chapterOf(j, own);
  if (!c) return null;
  const step = c.steps.find((s) => !s.extra && !done(s.test, j, own)) ?? null;
  return {
    title: c.title, step,
    lines: c.steps.map((s) => ({ text: s.text + count(s.test, j, own), done: done(s.test, j, own), now: s === step, extra: !!s.extra })),
  };
}
