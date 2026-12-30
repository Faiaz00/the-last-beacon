import type { Who } from '../actors/cast';
import type { CharmName } from './items';
import type { PlaceId, Work } from './places';
import type { Arms } from './weapons';

/** What counts as done. Everything here can be read from the journey, so it survives closing the game. */
export type Test =
  | { go: PlaceId }
  /** One camp of a place, or all of them. */
  | { beat: PlaceId; camp?: number }
  | { meet: Who; at: PlaceId }
  | { find: CharmName; at: PlaceId }
  | { own: Arms; at: PlaceId }
  /** So many upgrades bought in all. */
  | { gear: number }
  | { did: Deed; at?: PlaceId }
  | { light: PlaceId }
  /** Cages, ships and bells: one of them, one kind of them, or all there is to do in a place. */
  | { work: PlaceId; kind?: Work['kind']; nr?: number };
/** Things to do once. */
export type Deed = 'draw' | 'daggers' | 'parry' | 'dodge' | 'wood' | 'spark';
export interface Step {
  text: string;
  test: Test;
  /** Good to do, but the way goes on without it. */
  extra?: true;
}
export interface Chapter { title: string; night: number; steps: readonly Step[] }

export const NIGHTS = 8;

/**
 * The whole story in the one order it can be played in. A step begins when the one before it is done, and a place
 * opens with the first step that leads there.
 */
export const CHAPTERS: readonly Chapter[] = [
  { title: 'The drill yard', night: 1, steps: [
    { text: 'draw your sword: 1', test: { did: 'draw' }, extra: true },
    { text: 'beat the patrol', test: { beat: 'yard' } },
    { text: 'yellow mark: tap right mouse', test: { did: 'parry' }, extra: true },
    { text: 'red mark: dash with Q', test: { did: 'dodge' }, extra: true },
    { text: 'speak to Tatsu', test: { meet: 'tatsu', at: 'yard' } },
  ] },
  { title: 'The fishing village', night: 1, steps: [
    { text: 'take the west road', test: { go: 'village' } },
    { text: 'beat the guards at the gate', test: { beat: 'village', camp: 0 } },
    { text: 'free the square', test: { beat: 'village', camp: 1 } },
    { text: 'beat Sorgan of the two knives', test: { beat: 'village', camp: 2 } },
    { text: 'fight with the daggers: 2', test: { did: 'daggers' }, extra: true },
    { text: 'speak to Ise by the boats', test: { meet: 'ise', at: 'village' } },
    { text: 'speak to Kiku', test: { meet: 'kiku', at: 'village' } },
    { text: 'buy an upgrade: I, then Tab', test: { gear: 1 }, extra: true },
  ] },
  { title: 'The black ships', night: 2, steps: [
    { text: 'go down to the harbour', test: { go: 'harbour' } },
    { text: 'beat the quay guard', test: { beat: 'harbour', camp: 0 } },
    { text: 'open the cage', test: { work: 'harbour', kind: 'free' } },
    { text: 'speak to Goro', test: { meet: 'goro', at: 'harbour' } },
    { text: 'burn the ships', test: { work: 'harbour', kind: 'burn' } },
    { text: 'beat Dorben, the shipmaster', test: { beat: 'harbour' } },
    { text: 'a bow lies up in the tower', test: { own: 'bow', at: 'harbour' }, extra: true },
  ] },
  { title: 'The Heron', night: 3, steps: [
    { text: 'take the path to the cave', test: { go: 'cave' } },
    { text: 'beat the smugglers', test: { beat: 'cave', camp: 0 } },
    { text: 'clear the counting table', test: { beat: 'cave', camp: 1 } },
    { text: 'beat Yesui the Heron', test: { beat: 'cave', camp: 2 } },
    { text: 'open the cage', test: { work: 'cave' } },
    { text: 'speak to Nagi', test: { meet: 'nagi', at: 'cave' } },
  ] },
  { title: 'The spear on the shore', night: 3, steps: [
    { text: 'find Naidan in the shallows', test: { go: 'shallows' } },
    { text: 'beat Naidan', test: { beat: 'shallows', camp: 0 } },
    { text: 'speak to Seo-yun', test: { meet: 'seoyun', at: 'shallows' } },
  ] },
  { title: 'The iron face', night: 4, steps: [
    { text: 'climb the pampas ridge', test: { go: 'ridge' } },
    { text: 'beat the two on the crest', test: { beat: 'ridge', camp: 0 } },
    { text: 'take the lookout', test: { beat: 'ridge', camp: 1 } },
    { text: 'beat the iron face', test: { beat: 'ridge', camp: 2 } },
    { text: 'speak to Otsu', test: { meet: 'otsu', at: 'ridge' } },
    { text: 'find the mending charm', test: { find: 'mending', at: 'ridge' }, extra: true },
  ] },
  { title: 'The bell in the snow', night: 5, steps: [
    { text: 'climb to the temple', test: { go: 'temple' } },
    { text: 'clear the stair', test: { beat: 'temple', camp: 0 } },
    { text: 'speak to Enshin', test: { meet: 'enshin', at: 'temple' } },
    { text: 'strike the great bell', test: { work: 'temple' } },
    { text: 'hold the yard, and beat Juntei', test: { beat: 'temple' } },
    { text: 'speak to Kaku', test: { meet: 'kaku', at: 'temple' } },
  ] },
  { title: 'The river bend', night: 6, steps: [
    { text: 'go down to the river', test: { go: 'river' } },
    { text: 'beat the far bank', test: { beat: 'river', camp: 1 } },
    { text: 'beat the water carriers', test: { beat: 'river', camp: 0 } },
    { text: 'beat the path guard', test: { beat: 'river', camp: 2 } },
    { text: 'speak to Hana', test: { meet: 'hana', at: 'river' } },
    { text: 'three upgrades in all', test: { gear: 3 }, extra: true },
  ] },
  { title: 'The headsman', night: 6, steps: [
    { text: 'follow the prisoners', test: { go: 'falls' } },
    { text: 'beat the first guards', test: { beat: 'falls', camp: 0 } },
    { text: 'open the first cage', test: { work: 'falls', nr: 0 } },
    { text: 'beat the men at the fire', test: { beat: 'falls', camp: 1 } },
    { text: 'open the second cage', test: { work: 'falls', nr: 1 } },
    { text: 'beat Kharga the headsman', test: { beat: 'falls', camp: 2 } },
    { text: 'open the last cage', test: { work: 'falls', nr: 2 } },
    { text: 'speak to Sada', test: { meet: 'sada', at: 'falls' } },
  ] },
  { title: 'The Wall', night: 7, steps: [
    { text: 'go to the broken fort', test: { go: 'fort' } },
    { text: 'beat the gate guard', test: { beat: 'fort', camp: 0 } },
    { text: 'beat the men at the thrower', test: { beat: 'fort', camp: 1 } },
    { text: 'burn the stone throwers', test: { work: 'fort', kind: 'burn' } },
    { text: 'beat Qadan the Wall', test: { beat: 'fort', camp: 2 } },
    { text: 'speak to Gonza', test: { meet: 'gonza', at: 'fort' } },
  ] },
  { title: 'The captain who lived', night: 7, steps: [
    { text: 'go into the bamboo grove', test: { go: 'bamboo' } },
    { text: 'beat the sweepers', test: { beat: 'bamboo', camp: 0 } },
    { text: 'beat Kuga Masanari', test: { beat: 'bamboo', camp: 1 } },
    { text: 'speak to Rokuro', test: { meet: 'rokuro', at: 'bamboo' } },
  ] },
  { title: 'The bait', night: 7, steps: [
    { text: 'climb the beacon hill', test: { go: 'beacon' } },
    { text: 'beat the last watch', test: { beat: 'beacon' } },
    { text: 'look at the wood', test: { did: 'wood', at: 'beacon' } },
  ] },
  { title: 'Nine tails', night: 8, steps: [
    { text: 'go to the riders\' camp', test: { go: 'horde' } },
    { text: 'beat the night guard', test: { beat: 'horde', camp: 0 } },
    { text: 'beat the saddle watch', test: { beat: 'horde', camp: 1 } },
    { text: 'beat the men at the fire', test: { beat: 'horde', camp: 2 } },
    { text: 'burn the saddles', test: { work: 'horde', kind: 'burn' } },
    { text: 'beat Bayan', test: { beat: 'horde', camp: 3 } },
    { text: 'speak to Dol', test: { meet: 'dol', at: 'horde' } },
  ] },
  { title: 'The man on the cape', night: 8, steps: [
    { text: 'six upgrades in all', test: { gear: 6 }, extra: true },
    { text: 'go to the eastern cape', test: { go: 'cape' } },
    { text: 'beat the honour guard', test: { beat: 'cape', camp: 0 } },
    { text: 'beat Arslan Noyan', test: { beat: 'cape', camp: 1 } },
    { text: 'open the three cages', test: { work: 'cape' } },
    { text: 'speak to Heizo', test: { meet: 'heizo', at: 'cape' } },
  ] },
  { title: 'The last beacon', night: 8, steps: [
    { text: 'go back up and light the wood', test: { did: 'spark', at: 'beacon' } },
    { text: 'hold the hill while it catches', test: { light: 'beacon' } },
  ] },
];

/** Why a road is still closed, said by him when he stands in front of it. */
export const CLOSED: Partial<Record<PlaceId, string>> = {
  village: 'Tatsu first. He knows what is still standing.',
  harbour: 'The village first.',
  cave: 'Not yet. I would be a duck on that path.',
  shallows: 'Not yet. Somebody would shoot me in the back.',
  ridge: 'Naidan holds this road. There is no way around him.',
  temple: 'The ridge first, or they follow me up the stair.',
  river: 'The east is full of them. Not yet.',
  falls: 'I do not know yet what is up there.',
  fort: 'The old fort. I will need a reason to knock.',
  horde: 'I can hear horses. Too many. Not yet.',
  bamboo: 'The grove. Somebody keeps this path very clean. Not yet.',
  beacon: 'The hill is right there. And they know it.',
  cape: 'Fires on the cape. That is where it ends. Not yet.',
};
