import type { Who } from '../actors/cast';
import type { CharmName } from './items';
import type { PlaceId, Work } from './places';

/** What counts as done. Everything here can be read from the journey, so it survives closing the game. */
export type Test =
  | { go: PlaceId }
  /** One camp of a place, or all of them. */
  | { beat: PlaceId; camp?: number }
  | { meet: Who; at: PlaceId }
  | { find: CharmName; at: PlaceId }
  /** So many upgrades bought in all. */
  | { gear: number }
  | { did: Deed }
  | { light: PlaceId }
  /** Cages, ships and bells: one kind of them, or all there is to do in a place. */
  | { work: PlaceId; kind?: Work['kind'] };
/** Things to try out once. */
export type Deed = 'draw' | 'parry' | 'dodge';
export interface Step {
  text: string;
  test: Test;
  /** Good to do, but the way goes on without it. */
  extra?: true;
}
export interface Chapter { title: string; steps: readonly Step[] }

/** The way from the beach to the fire. The first chapter with something left to do is the one he is in. */
export const CHAPTERS: readonly Chapter[] = [
  { title: 'The drill yard', steps: [
    { text: 'draw a weapon: 1, 2 or 3', test: { did: 'draw' }, extra: true },
    { text: 'beat the patrol', test: { beat: 'yard' } },
    { text: 'yellow mark: tap right mouse', test: { did: 'parry' }, extra: true },
    { text: 'red mark: dash with Q', test: { did: 'dodge' }, extra: true },
  ] },
  { title: 'The fishing village', steps: [
    { text: 'follow the path west', test: { go: 'village' } },
    { text: 'free the village', test: { beat: 'village' } },
    { text: 'speak to Ise by the boats', test: { meet: 'ise', at: 'village' } },
    { text: 'speak to Kiku', test: { meet: 'kiku', at: 'village' } },
  ] },
  { title: 'Better steel', steps: [
    { text: 'buy an upgrade: I, then Tab', test: { gear: 1 } },
  ] },
  { title: 'The spear on the shore', steps: [
    { text: 'go to the shallows', test: { go: 'shallows' } },
    { text: 'beat Naidan', test: { beat: 'shallows' } },
    { text: 'speak to Seo-yun', test: { meet: 'seoyun', at: 'shallows' } },
  ] },
  { title: 'The black ships', steps: [
    { text: 'go west of the village', test: { go: 'harbour' } },
    { text: 'free the chained rower', test: { work: 'harbour', kind: 'free' } },
    { text: 'burn the ships', test: { work: 'harbour', kind: 'burn' } },
    { text: 'beat everyone who comes', test: { beat: 'harbour' } },
    { text: 'speak to Goro', test: { meet: 'goro', at: 'harbour' } },
  ] },
  { title: 'The iron face', steps: [
    { text: 'climb the pampas ridge', test: { go: 'ridge' } },
    { text: 'clear the ridge', test: { beat: 'ridge' } },
    { text: 'find the mending charm', test: { find: 'mending', at: 'ridge' }, extra: true },
  ] },
  { title: 'The bell in the snow', steps: [
    { text: 'climb to the temple', test: { go: 'temple' } },
    { text: 'clear the stair', test: { beat: 'temple', camp: 0 } },
    { text: 'speak to Enshin', test: { meet: 'enshin', at: 'temple' } },
    { text: 'strike the great bell', test: { work: 'temple' } },
    { text: 'hold the yard, three waves', test: { beat: 'temple' } },
  ] },
  { title: 'The white falls', steps: [
    { text: 'three upgrades in all', test: { gear: 3 }, extra: true },
    { text: 'clear the river bend', test: { beat: 'river' } },
    { text: 'follow the river to the falls', test: { go: 'falls' } },
    { text: 'open the cages', test: { work: 'falls' } },
    { text: 'leave no guard behind', test: { beat: 'falls' } },
    { text: 'speak to Mio', test: { meet: 'mio', at: 'falls' }, extra: true },
  ] },
  { title: 'The captain who lived', steps: [
    { text: 'beat the sweepers', test: { beat: 'bamboo', camp: 0 } },
    { text: 'beat Kuga Masanari', test: { beat: 'bamboo', camp: 1 } },
  ] },
  { title: 'The man on the cape', steps: [
    { text: 'six upgrades in all', test: { gear: 6 }, extra: true },
    { text: 'go to the eastern cape', test: { go: 'cape' } },
    { text: 'beat the honour guard', test: { beat: 'cape', camp: 0 } },
    { text: 'beat Arslan Noyan', test: { beat: 'cape', camp: 1 } },
  ] },
  { title: 'The last beacon', steps: [
    { text: 'climb the beacon hill', test: { go: 'beacon' } },
    { text: 'beat the last watch', test: { beat: 'beacon' } },
    { text: 'light the fire', test: { light: 'beacon' } },
  ] },
];
