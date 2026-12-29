import type { Who } from '../actors/cast';
import type { PoseName } from '../actors/poses';
import type { Camp } from '../combat/bout';
import type { SceneDef } from '../world/scene';
import type { CharmName, ItemName } from './items';
import { DRESSING } from './dressing';
import { Rng } from '../core/rng';
import { signpost } from './kit';
import { bamboo } from './scenes/bamboo';
import { cape } from './scenes/cape';
import { well } from './springs';
import { CAGES, gorge } from './scenes/falls';
import { harbour, OIL, ROWER } from './scenes/harbour';
import { BELL_AT, temple } from './scenes/temple';
import { village } from './scenes/village';
import { beaconHill, moonwater, ridge, riverBend } from './shots';
import { drillYard } from './yard';

export type PlaceId = 'yard' | 'village' | 'river' | 'ridge' | 'shallows' | 'bamboo' | 'cape' | 'beacon' | 'harbour' | 'temple' | 'falls';

/** Where a path leaves, and where he stands when he comes in by it. */
export interface Exit {
  to: PlaceId;
  x: number;
  z: number;
  /** The way into this place. */
  heading: number;
}
export interface Find {
  what: ItemName | CharmName;
  x: number;
  z: number;
  /** Lies on something: search downward from this height above the ground. */
  up?: number;
}
/** What the story knows when somebody opens their mouth. */
export interface Facts {
  beaten(place: PlaceId): boolean;
  bosses: number;
  boats: number;
  shadow: number;
  lit: boolean;
}
export interface Talk {
  when?: (f: Facts) => boolean;
  lines: readonly (readonly [who: string, text: string | ((f: Facts) => string)])[];
}
export interface Person {
  who: Who;
  name: string;
  x: number;
  z: number;
  heading: number;
  /** The first one that fits is said. */
  talk: readonly Talk[];
  gift?: ItemName;
  /** Only here once the enemy has gone from this place. */
  after?: boolean;
  /** Locked up until this work of the place is done: how he stands then, and where he walks to. */
  held?: { work: number; pose: PoseName; to: readonly [x: number, z: number] };
}
/** Something to be done here that is not a fight, though it may start one. */
export interface Work {
  kind: 'free' | 'burn' | 'ring';
  x: number;
  z: number;
  /** For cages, which way the door looks: local +x. For bells, the beam that strikes. */
  turn?: number;
  reach: number;
  /** What E offers. */
  text: string;
  /** What Toma says when it is done. */
  line?: string;
  /** Who comes because of it. */
  camp?: number;
}
export interface Place {
  id: PlaceId;
  name: string;
  /** Shown under the name on arrival. */
  note: string;
  /** Position on the drawn map, in cells. */
  map: readonly [number, number];
  boss?: Who;
  /** 1 to 5: how hard the men here are. */
  danger: number;
  scene: () => SceneDef;
  /** Everybody who can fight here, in the order the camps count them. */
  enemies: readonly Who[];
  camps: readonly Camp[];
  inTurn?: boolean;
  exits: readonly Exit[];
  finds: readonly Find[];
  people: readonly Person[];
  /** He cannot go further than this from its middle. */
  bounds: { x: number; z: number; r: number };
  /** Metres still water rises with each phase of a boss. */
  tide?: number;
  /** The signal fire that can be lit here. */
  fire?: { x: number; z: number; reach: number };
  works?: readonly Work[];
}

const E = Math.PI / 2;
const crest = (z: number): number => Math.sin(z * 0.021) * 11 + Math.sin(z * 0.05 + 1) * 3;
const bend = (z: number): number => Math.sin(z * 0.13) * 3.2;

export const PLACES: Record<PlaceId, Place> = {
  yard: {
    id: 'yard', danger: 1, name: 'The drill yard', note: 'where he learned to stand still', map: [146, 76], scene: drillYard,
    enemies: ['swordsman', 'spearman', 'swordsman'], camps: drillYard().fight!.camps, inTurn: true,
    exits: [{ to: 'river', x: 5.4, z: 27.5, heading: Math.PI }, { to: 'village', x: -25, z: -1.4, heading: E }],
    finds: [{ what: 'riceBall', x: 9.6, z: -8.2, up: 6 }, { what: 'gourd', x: 7, z: -24.3, up: 2.4 }, { what: 'salve', x: -5.5, z: -23.4, up: 2.4 }],
    people: [
      {
        who: 'tatsu', name: 'Tatsu', x: 7.4, z: 9.4, heading: -2.4, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Tatsu', 'I saw it from the gate. I put the broom down for it.']] },
          { when: (f) => f.bosses >= 2, lines: [['Tatsu', 'They come through quieter now. They wipe their feet.']] },
          { lines: [['Tatsu', 'Mind the step. I have just done the step.'], ['Toma', 'There was fighting here, grandfather.'], ['Tatsu', 'There was dirt here. Now there is less. The village is west, past the wall.']] },
        ],
      },
    ],
    bounds: { x: 0, z: -3, r: 38 },
  },
  river: {
    id: 'river', danger: 2, name: 'River bend', note: 'the maples do not know there is a war', map: [204, 72], scene: riverBend,
    enemies: ['spearman', 'swordsman', 'veteran', 'swordsman', 'spearman'],
    camps: [
      { title: 'The water carriers', who: [{ enemy: 0, x: -6.2, z: 1.2, heading: -2.4 }, { enemy: 1, x: -8.4, z: -1.2, heading: 1.2, walk: [[-8.4, -1.2], [-11.5, 3.5]] }], line: 'Drop the buckets. Drop them!', farewell: 'They were only thirsty.' },
      { title: 'The far bank', who: [{ enemy: 2, x: 12, z: -11.5, heading: 2.6 }, { enemy: 3, x: 15.6, z: -9.2, heading: -1.9 }], line: 'One man. Good. I was falling asleep.', farewell: 'A steel face, and somebody\'s son behind it.', fakes: 1 },
      { title: 'The path guard', who: [{ enemy: 4, x: -16.5, z: -7.5, heading: 0.9, walk: [[-16.5, -7.5], [-13.4, -8.6]] }], line: 'Nobody goes to the grove. Captain\'s order.', farewell: 'Whose captain?' },
    ],
    exits: [{ to: 'yard', x: -2, z: 21, heading: Math.PI }, { to: 'falls', x: -25.5, z: 6, heading: E }, { to: 'bamboo', x: -19.5, z: -19.5, heading: E * 0.7 }, { to: 'ridge', x: 24.5, z: -19, heading: -E * 0.75 }],
    finds: [{ what: 'riceBall', x: 8.4, z: 11.2 }, { what: 'riceBall', x: -11.6, z: -12.6 }, { what: 'gourd', x: 17, z: -13.4 }],
    people: [
      {
        who: 'hana', name: 'Hana', x: 3.8, z: 13.2, heading: -2.6, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Hana', 'They can see that from the far shore. Good. Let them wonder who is cooking.']] },
          { lines: [['Hana', 'They ate the seed radishes. The seed ones. Who eats next year?'], ['Toma', 'They are gone now.'], ['Hana', 'Then I plant again. Take this. It is not a gift, you look like a rake.']] },
        ],
      },
    ],
    bounds: { x: 0, z: -6, r: 36 },
  },
  ridge: {
    id: 'ridge', danger: 3, name: 'Pampas ridge', note: 'grass high enough to hide a man who is willing to kneel', map: [148, 34], scene: ridge,
    enemies: ['swordsman', 'swordsman', 'spearman', 'veteran', 'brute'],
    camps: [
      { title: 'Two on the crest', who: [{ enemy: 0, x: crest(-14), z: -14, heading: 0.4, walk: [[crest(-14), -14], [crest(-5) + 3, -5]] }, { enemy: 1, x: crest(-19) - 2.4, z: -19, heading: 2.2 }], line: 'The grass moved. That was not the wind.', farewell: 'It was not the wind.' },
      { title: 'The lookout', who: [{ enemy: 2, x: crest(-33) + 1.2, z: -33, heading: Math.PI, walk: [[crest(-33) + 1.2, -33], [crest(-40), -40]] }, { enemy: 3, x: crest(-37) - 2.2, z: -37, heading: 0.2 }], line: 'Below you, everything burns. Look at it.', farewell: 'I looked.' },
      { title: 'The iron face', who: [{ enemy: 4, x: crest(-50.5), z: -50.5, heading: 0 }], line: 'Mm.', farewell: 'He never said his name. I would have asked.' },
    ],
    exits: [{ to: 'river', x: crest(24) + 0.4, z: 24, heading: Math.PI }, { to: 'shallows', x: crest(-26) - 25, z: -26, heading: E }, { to: 'temple', x: crest(-50) - 21, z: -50, heading: E }, { to: 'cape', x: crest(-66), z: -66, heading: 0 }],
    finds: [{ what: 'mending', x: crest(-42) + 5.5, z: -43 }, { what: 'riceBall', x: crest(-8) + 5, z: -9 }, { what: 'salve', x: crest(-56) - 3, z: -57 }],
    people: [
      {
        who: 'otsu', name: 'Otsu', x: crest(9) + 2.4, z: 9, heading: -1.9, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Otsu', 'Every deer on the ridge looked up. So did I.']] },
          { when: (f) => f.beaten('cape'), lines: [['Otsu', 'You walked through his fire and came out the other side. I would not hunt you.']] },
          { lines: [['Otsu', 'I had an arrow on you from the bend to here.'], ['Toma', 'Why did you not loose it?'], ['Otsu', 'You step around the nests. They do not. Go north when you are ready, the cape is burning.']] },
        ],
      },
    ],
    bounds: { x: crest(-22), z: -22, r: 50 },
  },
  village: {
    id: 'village', danger: 2, name: 'The fishing village', note: 'rain, smoke, and nobody at the nets', map: [92, 84], scene: village,
    enemies: ['swordsman', 'spearman', 'brute', 'swordsman', 'veteran', 'spearman'],
    camps: [
      { title: 'The gate', who: [{ enemy: 0, x: 14.8, z: 3.6, heading: -1.9 }, { enemy: 1, x: 16.2, z: -0.4, heading: 1.3 }], line: 'Closed. Come back when the war is over.', farewell: 'Open.' },
      { title: 'The square', who: [{ enemy: 2, x: 1.4, z: 1.6, heading: 1.5 }, { enemy: 3, x: 5.6, z: 3.2, heading: -2, walk: [[5.6, 3.2], [-0.5, 5]] }], line: 'Break him. Mind the pots.', farewell: 'You can come out now.' },
      { title: 'The boats', who: [{ enemy: 4, x: -12.4, z: -10.2, heading: 0.6, walk: [[-12.4, -10.2], [-6.2, -10.4]] }, { enemy: 5, x: -15.6, z: -2.2, heading: 0.8 }], line: 'He wants the boats. Burn them if I fall.', farewell: 'Four boats. All of them float.', fakes: 1 },
    ],
    exits: [{ to: 'yard', x: 33.4, z: 1.6, heading: -E }, { to: 'shallows', x: -32, z: 1, heading: E }, { to: 'harbour', x: -24, z: 25, heading: Math.PI }],
    finds: [{ what: 'salve', x: 15.5, z: -6.2, up: 5.5 }, { what: 'riceBall', x: 6.7, z: 6.6, up: 1.3 }, { what: 'gourd', x: -17.5, z: -5.4 }, { what: 'riceBall', x: -20.4, z: 3.9 }],
    people: [
      {
        who: 'ise', name: 'Ise', x: -5.6, z: -10.6, heading: 0.5, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Ise', 'So that is what it looks like.'], ['Ise', 'I had imagined it smaller.']] },
          { when: (f) => f.bosses >= 3, lines: [['Ise', 'All three. And you still stand like a man waiting to be told off.'], ['Ise', 'Go and light it. Nobody is stopping you now but you.']] },
          { when: (f) => f.shadow > 45, lines: [['Ise', 'You move better. You look worse.'], ['Toma', 'You taught me the first part.'], ['Ise', 'I dive for shells. The second part was already in the basket.']] },
          { lines: [['Ise', 'You fought bravely on that beach. I watched. It took less time than cooking rice.'], ['Toma', 'I had one fire to light.'], ['Ise', 'Then you still have it. Kneel in the grass, breathe out, and cut from behind.'], ['Ise', 'Pride is loud. Leave it here with the nets.']] },
        ],
      },
      {
        who: 'kiku', name: 'Kiku', x: -2.4, z: 4.4, heading: -2.2, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Kiku', (f) => `${f.boats}. I counted twice.`], ['Kiku', 'The small one has a dog in it.']] },
          { lines: [['Kiku', (f) => `${f.boats} boats have somebody to row them now.`], ['Toma', 'Is that enough?'], ['Kiku', 'No. Clear more paths. People only walk where nobody is shouting.']] },
        ],
      },
    ],
    bounds: { x: 0, z: 0, r: 37 },
  },
  shallows: {
    id: 'shallows', danger: 3, name: 'Moonlit shallows', note: 'the tide comes in whether he is ready or not', map: [66, 46], scene: moonwater, boss: 'naidan', tide: 0.2,
    enemies: ['naidan'],
    camps: [{ title: 'Naidan, the Spear on the Shore', boss: true, who: [{ enemy: 0, x: 0, z: -3.5, heading: Math.PI }], line: 'I waited on the beach for you. You were late then, too.', farewell: 'He was right. I was late.' }],
    exits: [{ to: 'village', x: 28.5, z: -20.5, heading: -E }, { to: 'ridge', x: -29.5, z: -19.5, heading: E }],
    finds: [{ what: 'riceBall', x: 13, z: -18.4 }, { what: 'gourd', x: -14.6, z: -16.6 }],
    people: [
      {
        who: 'seoyun', name: 'Seo-yun', x: -9.4, z: -17.4, heading: 0.4, gift: 'gourd', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Seo-yun', 'I built forty of those ships. I hope the wind is unkind to every plank.']] },
          { lines: [['Seo-yun', 'Do not draw. I build the ships. I did not ask to.'], ['Toma', 'Then why are you still here?'], ['Seo-yun', 'Because the men who row them are chained, and I know where the pins are.'], ['Seo-yun', 'The commander is on the cape. He watches the hand you like best. Change it.']] },
        ],
      },
    ],
    bounds: { x: 0, z: -9, r: 36 },
  },
  bamboo: {
    id: 'bamboo', danger: 4, name: 'The bamboo grove', note: 'somebody has swept the path', map: [248, 84], scene: bamboo, boss: 'masanari',
    enemies: ['spearman', 'swordsman', 'masanari'],
    camps: [
      { title: 'The sweepers', who: [{ enemy: 0, x: bend(13.6) - 0.7, z: 13.6, heading: 2.9 }, { enemy: 1, x: bend(10.6) + 0.8, z: 10.6, heading: Math.PI, walk: [[bend(10.6) + 0.8, 10.6], [bend(14) + 0.9, 14]] }], line: 'He said you would come. He said let you tire yourself.', farewell: 'I am not tired.' },
      { title: 'Kuga Masanari', boss: true, who: [{ enemy: 2, x: 0, z: -6.2, heading: 0 }], line: 'Thirty-one men ate breakfast today. Tell me which one you would like back in the sea.', farewell: 'All thirty-one, Captain. I am taking them all home.' },
    ],
    exits: [{ to: 'river', x: bend(28.5), z: 28.5, heading: Math.PI - 0.38 }, { to: 'beacon', x: bend(-27.5), z: -27.5, heading: -0.38 }],
    finds: [{ what: 'riceBall', x: -6.3, z: 6.4 }, { what: 'salve', x: 6.6, z: -6.7 }],
    people: [
      {
        who: 'rokuro', name: 'Rokuro', x: bend(18) + 2.3, z: 18, heading: -2.2, gift: 'gourd', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Rokuro', 'Dry wood. I told them to stack it dry.']] },
          { lines: [['Rokuro', 'Your captain had me sweep the path. Every morning. In a forest.'], ['Toma', 'He is not my captain.'], ['Rokuro', 'No. The hill is behind the grove. I cut the wood for that fire myself. It will burn.']] },
        ],
      },
    ],
    bounds: { x: 0, z: 0, r: 33 },
  },
  cape: {
    id: 'cape', danger: 5, name: 'The eastern cape', note: 'the grass is on fire and he has not moved', map: [222, 28], scene: cape, boss: 'arslan',
    enemies: ['veteran', 'brute', 'arslan'],
    camps: [
      { title: 'The honour guard', who: [{ enemy: 0, x: -11, z: 8.6, heading: 1.2 }, { enemy: 1, x: -8.4, z: 6, heading: -1.4 }], line: 'The Noyan is busy. You may die here instead.', farewell: 'He can see me now.' },
      { title: 'Arslan Noyan', boss: true, who: [{ enemy: 2, x: 4, z: -7.5, heading: -0.6 }], line: 'I left your beacons standing. A man who is running toward something is easy to find.', farewell: 'So is a man who stands still.' },
    ],
    exits: [{ to: 'ridge', x: -29.5, z: 7.2, heading: E }, { to: 'beacon', x: 26.5, z: 9.4, heading: -E }],
    finds: [{ what: 'salve', x: -8.2, z: 6.8 }, { what: 'gourd', x: 10.6, z: 7.4 }, { what: 'riceBall', x: 18.4, z: -2.6 }],
    people: [
      {
        who: 'chiyo', name: 'Chiyo', x: 16.8, z: 7.4, heading: -1.4, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Chiyo', 'Now sit down. That is not advice, that is medicine.']] },
          { lines: [['Chiyo', 'Hold still. No, the other arm.'], ['Toma', 'It is not deep.'], ['Chiyo', 'They all say that. The ones who are right say it more quietly.']] },
        ],
      },
    ],
    bounds: { x: 0, z: -1, r: 33 },
  },
  beacon: {
    id: 'beacon', danger: 5, name: 'The last beacon', note: 'one fire. it was the whole of his order', map: [272, 50], scene: beaconHill,
    enemies: ['veteran', 'spearman', 'swordsman'],
    camps: [{ title: 'The last watch', who: [{ enemy: 0, x: 1.6, z: -1.2, heading: 0.1 }, { enemy: 1, x: -3.2, z: -2.2, heading: -0.6 }, { enemy: 2, x: 4.6, z: 1.4, heading: 0.7, walk: [[4.6, 1.4], [-3.6, 2.6]] }], line: 'It is only wood. Why does everybody want this wood?', farewell: 'It is only wood.', fakes: 1 }],
    exits: [{ to: 'bamboo', x: 0.6, z: 25, heading: Math.PI }, { to: 'cape', x: -24.5, z: 4, heading: E }],
    finds: [{ what: 'riceBall', x: -4.2, z: 0.8 }, { what: 'gourd', x: 5.2, z: -2 }],
    people: [], bounds: { x: 0, z: 0, r: 30 }, fire: { x: 0, z: -6, reach: 3.4 },
  },
  harbour: {
    id: 'harbour', danger: 3, name: 'The black ships', note: 'eleven days, three ships, and nobody asked the trees', map: [34, 76], scene: harbour,
    enemies: ['swordsman', 'spearman', 'spearman', 'swordsman', 'veteran', 'swordsman', 'brute', 'veteran', 'spearman'],
    camps: [
      { title: 'The quay guard', who: [{ enemy: 0, x: 3.4, z: 3.6, heading: 2.6 }, { enemy: 1, x: -5.6, z: 1.6, heading: 0.9, walk: [[-5.6, 1.6], [8.4, 0.6]] }], line: 'No boats go out tonight.', farewell: 'Three will. A short way.' },
      { title: 'The first alarm', waits: true, who: [{ enemy: 2, x: -23.6, z: 8.2, heading: 1.6 }, { enemy: 3, x: -22, z: 5.4, heading: 1.4 }], line: 'Fire! Fire on the water!', farewell: 'It is on the water. Let it stay there.' },
      { title: 'The second alarm', waits: true, who: [{ enemy: 4, x: 7.4, z: 15.4, heading: 3 }, { enemy: 5, x: 9.6, z: 16, heading: 3 }], line: 'He is on the planks! Cut him off!', farewell: 'I can swim. They could not.' },
      { title: 'The whole harbour', waits: true, who: [{ enemy: 6, x: -4.6, z: 17.2, heading: 3 }, { enemy: 7, x: -2, z: 18, heading: 3 }, { enemy: 8, x: 0.4, z: 17.2, heading: 3 }], line: 'All of them. Wake all of them!', farewell: 'Now it is quiet enough to hear the oars.', fakes: 1 },
    ],
    exits: [{ to: 'village', x: 30.5, z: 8.4, heading: -E }],
    finds: [{ what: 'salve', x: -20.4, z: 10.6 }, { what: 'gourd', x: 17.6, z: 9.4 }, { what: 'riceBall', x: -3.2, z: 10.4 }],
    people: [
      {
        who: 'goro', name: 'Goro', x: ROWER[0], z: ROWER[1], heading: E, gift: 'salve', held: { work: 3, pose: 'folded', to: [-6.2, 7.4] },
        talk: [
          { when: (f) => f.lit, lines: [['Goro', 'I can row by that. I could row by half of that.']] },
          { when: (f) => f.beaten('harbour'), lines: [['Goro', 'Forty of us sat under those decks. We knew the ship by its nails.'], ['Toma', 'And now?'], ['Goro', 'Now we have forty backs and nothing to pull. Find me boats. I will bring the arms.']] },
          { lines: [['Goro', 'The woman who builds them told us about the pins. We pulled them. Nobody told us about the cage.'], ['Toma', 'Can you walk?'], ['Goro', 'I can carry you. Oil stands at the end of every jetty. Burn it and they will all come.']] },
        ],
      },
    ],
    works: [
      { kind: 'burn', x: OIL[0]!.x, z: OIL[0]!.z, reach: 3, text: 'burn the ship', line: 'One.', camp: 1 },
      { kind: 'burn', x: OIL[1]!.x, z: OIL[1]!.z, reach: 3, text: 'burn the ship', line: 'It was a good ship. That is the trouble with it.', camp: 2 },
      { kind: 'burn', x: OIL[2]!.x, z: OIL[2]!.z, reach: 3, text: 'burn the ship', line: 'Nobody rows this one again.', camp: 3 },
      { kind: 'free', x: ROWER[0], z: ROWER[1], turn: ROWER[2], reach: 2.6, text: 'open the cage' },
    ],
    bounds: { x: 0, z: 3, r: 35 },
  },
  temple: {
    id: 'temple', danger: 4, name: 'The temple in the snow', note: 'the bell has not spoken since the beach', map: [104, 16], scene: temple,
    enemies: ['veteran', 'spearman', 'swordsman', 'spearman', 'veteran', 'swordsman', 'brute', 'veteran', 'spearman'],
    camps: [
      { title: 'The stair guard', who: [{ enemy: 0, x: -1.8, z: 9.6, heading: 0.2 }, { enemy: 1, x: 2.2, z: 7, heading: -0.3, walk: [[2.2, 7], [1.4, 12.4]] }], line: 'The monks are praying. Go and pray somewhere else.', farewell: 'I was never good at it.' },
      { title: 'The first wave', waits: true, then: 2, who: [{ enemy: 2, x: -1.6, z: 15.4, heading: Math.PI }, { enemy: 3, x: 1.8, z: 15.2, heading: Math.PI }], line: 'Who touched the bell?', farewell: 'I did.' },
      { title: 'The second wave', waits: true, then: 3, who: [{ enemy: 4, x: -2, z: 14, heading: Math.PI }, { enemy: 5, x: 2.2, z: 14.4, heading: Math.PI }], line: 'Stop that sound!', farewell: 'It stops when it is finished.' },
      { title: 'The third wave', waits: true, who: [{ enemy: 6, x: 0, z: 14.6, heading: Math.PI }, { enemy: 7, x: -2.8, z: 15.6, heading: Math.PI }, { enemy: 8, x: 2.6, z: 15.4, heading: Math.PI }], line: 'Tear it down. Tear all of it down!', farewell: 'The whole island has heard it now.', fakes: 1 },
    ],
    exits: [{ to: 'ridge', x: 0.4, z: 31, heading: Math.PI }],
    finds: [{ what: 'salve', x: 8.8, z: -14.4 }, { what: 'gourd', x: -5.4, z: -14.2 }, { what: 'riceBall', x: 11, z: 0.8 }],
    people: [
      {
        who: 'enshin', name: 'Enshin', x: 2.4, z: -10.6, heading: 0, gift: 'gourd',
        talk: [
          { when: (f) => f.lit, lines: [['Enshin', 'First the bell, then the fire. You have been loud, for a quiet man.']] },
          { when: (f) => f.beaten('temple'), lines: [['Enshin', 'They came up the hill three times. You were there three times.'], ['Toma', 'I only stood where the stair is narrow.'], ['Enshin', 'Yes. That is most of the teaching.']] },
          { lines: [['Enshin', 'There are villages in the snow that do not know who is winning.'], ['Toma', 'Nobody is winning.'], ['Enshin', 'Then tell them that. Strike the bell. It will bring the wrong people first.'], ['Toma', 'And after them?'], ['Enshin', 'The right ones walk more slowly.']] },
        ],
      },
      {
        who: 'kaku', name: 'Kaku', x: -3.4, z: -12.2, heading: 0.4, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Kaku', 'I was supposed to be asleep. Everyone was supposed to be asleep.']] },
          { lines: [['Kaku', 'I hid in the bell once. It was a bad day to choose.'], ['Toma', 'Today would have been worse.'], ['Kaku', 'I kept this for whoever rang it. It has only been in my sleeve since the morning.']] },
        ],
      },
    ],
    works: [{ kind: 'ring', x: BELL_AT[0], z: BELL_AT[1], turn: BELL_AT[2], reach: 3.4, text: 'strike the bell', line: 'Wake up.', camp: 1 }],
    bounds: { x: 0, z: 5, r: 34 },
  },
  falls: {
    id: 'falls', danger: 3, name: 'The white falls', note: 'a good place to shout. nobody would know', map: [182, 101], scene: gorge,
    enemies: ['spearman', 'swordsman', 'swordsman', 'spearman', 'veteran', 'brute', 'swordsman'],
    camps: [
      { title: 'The first cage', who: [{ enemy: 0, x: -7.4, z: 8.8, heading: 0.4 }, { enemy: 1, x: -9.4, z: 3.6, heading: 1, walk: [[-9.4, 3.6], [-6.4, 0.4]] }], line: 'You there! Prisoners go on the left!', farewell: 'Stay where you are, grandmother. I have the pin.' },
      { title: 'The cook fire', who: [{ enemy: 2, x: 9.2, z: -3.4, heading: -1.2 }, { enemy: 3, x: 10.4, z: -9.6, heading: -0.7 }], line: 'Did you hear something? I never hear anything here.', farewell: 'The soup is still warm.' },
      { title: 'The white water', who: [{ enemy: 4, x: -9.4, z: -15.4, heading: 0.5 }, { enemy: 5, x: -7.6, z: -18.6, heading: 0.2 }, { enemy: 6, x: -11.4, z: -13, heading: 0.9, walk: [[-11.4, -13], [-8.8, -9.4]] }], line: 'The small one bites. We kept her for last.', farewell: 'So do I.', fakes: 1 },
    ],
    exits: [{ to: 'river', x: -8.4, z: 28.6, heading: Math.PI }],
    finds: [{ what: 'salve', x: 12.6, z: -13.6 }, { what: 'riceBall', x: 9.8, z: 6.8 }, { what: 'gourd', x: -14.2, z: -14.6 }],
    people: [
      {
        who: 'sada', name: 'Sada', x: CAGES[0][0], z: CAGES[0][1], heading: 1.4, gift: 'riceBall', held: { work: 0, pose: 'staff', to: [-8.4, 6.2] },
        talk: [
          { when: (f) => f.lit, lines: [['Sada', 'I have seen that fire twice now. The first time I was as tall as Mio.']] },
          { lines: [['Sada', 'You took your time.'], ['Toma', 'I am sorry, grandmother.'], ['Sada', 'Do not be sorry, be quick. The boy is over the water and the girl is up by the falls.']] },
        ],
      },
      {
        who: 'jiro', name: 'Jiro', x: CAGES[1][0], z: CAGES[1][1], heading: -1.4, gift: 'gourd', held: { work: 1, pose: 'plain', to: [9.6, -6.2] },
        talk: [
          { when: (f) => f.lit, lines: [['Jiro', 'I have a boat again. It is not mine. Nobody has complained.']] },
          { lines: [['Jiro', 'They wanted somebody who knows the currents. I told them all the wrong ones.'], ['Toma', 'And they believed you?'], ['Jiro', 'Two ships did. Tell Kiku I can row. She will know what to do with that.']] },
        ],
      },
      {
        who: 'mio', name: 'Mio', x: CAGES[2][0], z: CAGES[2][1], heading: 1.2, gift: 'salve', held: { work: 2, pose: 'small', to: [-9.8, -18.4] },
        talk: [
          { when: (f) => f.lit, lines: [['Mio', 'The bird saw it first. Then I saw it.']] },
          { lines: [['Mio', 'Are you a ghost? They said a ghost was coming.'], ['Toma', 'No. I am only late.'], ['Mio', 'The bird says that is all right. He does not talk, but he says it.']] },
        ],
      },
    ],
    works: CAGES.map(([x, z, turn], i) => ({ kind: 'free' as const, x, z, turn, reach: 2.6, text: 'open the cage', line: ['Slowly. It is over.', 'Can you stand?', 'You can keep the bird.'][i]! })),
    bounds: { x: 0, z: -1, r: 33 },
  },
};
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[];
export const START: PlaceId = 'yard';
export const BOSSES = PLACE_IDS.filter((p) => PLACES[p].boss);

/** Every path once, for drawing the map. */
export const PATHS: readonly (readonly [PlaceId, PlaceId])[] = PLACE_IDS.flatMap((a) => PLACES[a].exits.filter((e) => a < e.to).map((e) => [a, e.to] as const));

/** Metres from the path's end at which he appears, so he does not walk straight out again. */
const STEP_IN = 7;
export function entrance(place: Place, from: PlaceId | null): { x: number; z: number; heading: number } {
  const e = place.exits.find((o) => o.to === from) ?? (place.id === START ? null : place.exits[0]!);
  if (!e) {
    const a = place.scene().actors[0]!;
    return { x: a.x, z: a.z, heading: a.heading };
  }
  return { x: e.x + Math.sin(e.heading) * STEP_IN, z: e.z + Math.cos(e.heading) * STEP_IN, heading: e.heading };
}

/** The scene with everybody in it, ready to be played. */
export function stage(place: Place, o: { lit?: boolean; from?: PlaceId | null; done?: readonly number[] } = {}): SceneDef {
  const dress = DRESSING[place.id];
  const bare = place.scene();
  // Springs belong to the island, not to the first pictures of a place.
  const spring = dress?.spring ? well(dress.spring, bare) : null;
  const base = spring ? { ...bare, terrain: spring.terrain, water: spring.water } : bare;
  const at = entrance(place, o.from ?? null);
  const lights = dress?.fires;
  const { trees } = base;
  return {
    ...base,
    title: place.name,
    ...(place.works ? { works: place.works.map((w, i) => ({ kind: w.kind, x: w.x, z: w.z, turn: w.turn ?? 0, done: !!o.done?.includes(i) })) } : {}),
    ...(base.water && place.tide ? { water: { ...base.water, tide: place.tide } } : {}),
    ...(place.fire ? { igniteAt: o.lit ? 0 : Infinity } : {}),
    ...(trees && dress?.room ? { trees: { ...trees, spots: (h, rng) => trees.spots(h, rng).filter((t) => !dress.room!.some(([x, z, r]) => Math.hypot(t.x - x, t.z - z) < r)) } } : {}),
    ...(dress ? { flora: { patches: dress.flora, bounds: place.bounds }, life: dress.life, wheels: dress.wheels, falls: [...(dress.falls ?? []), ...(spring?.falls ?? [])] } : {}),
    ...(lights ? { fires: (h) => [...(base.fires?.(h) ?? []), ...lights(h)] } : {}),
    ...(base.cloth || dress?.cloth ? { cloth: (b, h) => {
      base.cloth?.(b, h);
      dress?.cloth?.(b, h, new Rng(base.seed + 511));
    } } : {}),
    ...(dress?.props ? { things: (b, h, _, solids) => {
      spring?.props(b, h, new Rng(base.seed + 419), solids);
      dress.props!(b, h, new Rng(base.seed + 313), solids);
    } } : {}),
    props: (b, h, rng, solids) => {
      base.props?.(b, h, rng, solids);

      for (const e of place.exits) {
        const [x, z] = [e.x + Math.cos(e.heading) * 1.9, e.z - Math.sin(e.heading) * 1.9];
        signpost(b, solids, x, h(x, z), z, e.heading + Math.PI);
      }
    },
    actors: [
      { who: 'toma', ...at },
      ...place.enemies.map((who, i) => {
        const post = place.camps.flatMap((c) => c.who).find((w) => w.enemy === i)!;
        return { who, x: post.x, z: post.z, heading: post.heading ?? 0 };
      }),
      ...place.people.map((p) => ({ who: p.who, x: p.x, z: p.z, heading: p.heading })),
    ],
    fight: { camps: place.camps, inTurn: place.inTurn ?? false, delay: place.inTurn ? 420 : 200, danger: place.danger },
  };
}
