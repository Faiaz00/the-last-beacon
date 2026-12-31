import { ROUND_DANGER } from './gear';
import type { Who } from '../actors/cast';
import type { PoseName } from '../actors/poses';
import type { Camp } from '../combat/bout';
import type { SceneDef } from '../world/scene';
import type { ChestDef } from './chests';
import type { CharmName, ItemName, KeyName } from './items';
import { DRESSING } from './dressing';
import { Rng } from '../core/rng';
import { beside, CLIMBS, climbs, roomFor, type Stand } from './climbs';
import { boundary, edgeRope, signpost } from './kit';
import { bamboo } from './scenes/bamboo';
import { cape, CAPE_CAGES } from './scenes/cape';
import { cave, DIVER } from './scenes/cave';
import { fort, THROWERS } from './scenes/fort';
import { horde, TACK } from './scenes/horde';
import { well } from './springs';
import { CAGES, gorge } from './scenes/falls';
import { harbour, OIL, ROWER } from './scenes/harbour';
import { BELL_AT, temple } from './scenes/temple';
import { village } from './scenes/village';
import { beaconHill, moonwater, ridge, riverBend } from './shots';
import { floorOf, furnish, inside, lamps, level, tower, trodden, type Tower } from './towers';
import { drillYard } from './yard';

/** Where a man stands on a floor of a tower: x and z in its own directions, z toward the door. */
const on = (t: Tower, l: number, x: number, z: number, heading = 0): { x: number; z: number; up: number; heading: number } => {
  const [px, pz] = inside(t, x, z);
  return { x: px, z: pz, up: floorOf(l), heading: heading + t.turn };
};
/** On the floor of a shooting stand, behind its screen. */
const up = (p: PlaceId, i: number): { x: number; z: number; up: number; heading: number; hold: true } => {
  const s: Stand = CLIMBS[p]!.stands[i]!;
  const [x, z] = beside(s, 0, 0.6);
  return { x, z, up: s.h, heading: s.turn, hold: true };
};
/** Beside the stairs on the highest floor, looking into the room. */
const top = (t: Tower, x: number, z: number): { x: number; z: number; up: number; turn: number } => {
  const { heading, ...at } = on(t, t.rooms.length - 1, x, z, Math.PI);
  return { ...at, turn: heading };
};
const TOWERS = {
  village: { x: 20, z: -17, turn: -1.36, half: 4, rooms: ['store', 'sleep', 'drum'], walls: 0xb8ac94, timber: 0x4a3626, roof: 0x5a5448, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
  river: { x: 17, z: 15.5, turn: -1.9, half: 4, rooms: ['store', 'guards', 'bare'], walls: 0x9c8c6c, timber: 0x5a3826, roof: 0x6a4a38, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
  harbour: { x: 27, z: -2, turn: -2.05, half: 4.2, rooms: ['arms', 'guards', 'sleep', 'drum'], walls: 0xa8a49a, timber: 0x33291f, roof: 0x3f4a55, windows: [1, 2], rods: true, lamps: [0, 1, 2, 3], straw: true },
  temple: { x: 14.5, z: 19.5, turn: -2.7, half: 4.2, rooms: ['shrine', 'sleep', 'guards', 'shrine'], walls: 0xd8d0c0, timber: 0x7a2c22, roof: 0x3c4c52, windows: [1, 2], rods: true, lamps: [0, 2, 3], straw: true },
  falls: { x: 15.5, z: 17.5, turn: -2.8, half: 4, rooms: ['guards', 'store', 'bare'], walls: 0xb0a890, timber: 0x3f3226, roof: 0x4a5a48, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
  shallows: { x: -5, z: -35, turn: 0, half: 4, rooms: ['store', 'sleep', 'bare'], walls: 0xa89c84, timber: 0x4c4034, roof: 0x66604c, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
  bamboo: { x: 14.5, z: -12.5, turn: -0.95, half: 4, rooms: ['shrine', 'arms', 'bare'], walls: 0xc8c4a8, timber: 0x2e2a22, roof: 0x3a4438, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
  cape: { x: 15, z: -19.8, turn: -0.64, half: 4, rooms: ['guards', 'arms', 'bare'], walls: 0x9a7a68, timber: 0x3a1e18, roof: 0x4a2a26, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
  fort: { x: 19.2, z: -17.6, turn: -0.83, half: 4, rooms: ['store', 'sleep', 'arms'], walls: 0x9a948a, timber: 0x3a2c20, roof: 0x4a4640, windows: [1], rods: true, lamps: [0, 1, 2], straw: true },
} satisfies Record<string, Tower>;

export type PlaceId = 'yard' | 'village' | 'river' | 'ridge' | 'shallows' | 'bamboo' | 'cape' | 'beacon' | 'harbour' | 'temple' | 'falls' | 'cave' | 'fort' | 'horde';

/** Where a path leaves, and where he stands when he comes in by it. */
export interface Exit {
  to: PlaceId;
  x: number;
  z: number;
  /** The way into this place. */
  heading: number;
}
export interface Find {
  what: ItemName | CharmName | KeyName;
  x: number;
  z: number;
  /** Lies on something: search downward from this height above the ground. */
  up?: number;
}
/** What the story knows when somebody opens their mouth. */
export interface Facts {
  beaten(place: PlaceId): boolean;
  bossDown(place: PlaceId): boolean;
  worked(place: PlaceId, work: number): boolean;
  bosses: number;
  boats: number;
  shadow: number;
  lit: boolean;
}
export interface Talk {
  /** Only a word in passing. What he has to say is still to come, so it does not count as having spoken. */
  passing?: true;
  when?: (f: Facts) => boolean;
  lines: readonly (readonly [who: string, text: string | ((f: Facts) => string)])[];
  /** What is said when he has heard it all before. Without it, the last thing they told him. */
  again?: string;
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
  /** Only here once this is true. */
  since?: (f: Facts) => boolean;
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
  /** The line belongs to this one. Otherwise lines of the same kind come in the order he does the work in. */
  own?: true;
  /** What he says when he tries it before its turn. */
  early?: string;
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
  /** Tall buildings with floors, stairs and a way up the back. */
  towers?: readonly Tower[];
  chests?: readonly ChestDef[];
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
    id: 'yard', danger: 1, name: 'The drill yard', note: 'where he woke, the night after the battle', map: [146, 76], scene: drillYard,
    enemies: ['swordsman', 'spearman', 'swordsman'], camps: drillYard().fight!.camps, inTurn: true,
    exits: [{ to: 'river', x: 5.4, z: 27.5, heading: Math.PI }, { to: 'village', x: -25, z: -1.4, heading: E }],
    finds: [{ what: 'riceBall', x: 9.6, z: -8.2, up: 6 }, { what: 'bronzeKey', x: 10.6, z: -5, up: 6 }, { what: 'gourd', x: 7, z: -24.3, up: 2.4 }, { what: 'salve', x: -5.5, z: -23.4, up: 2.4 }],
    people: [
      {
        who: 'tatsu', name: 'Tatsu', x: 5.4, z: 7.6, heading: -2.4, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Tatsu', 'I saw it from the gate. I put the broom down for it.']] },
          { lines: [['Tatsu', 'You are alive. They said nobody came back from the beach.'], ['Toma', 'Is any beacon still standing, grandfather?'], ['Tatsu', 'One. On a hill far in the east. They pulled down all the others.'], ['Tatsu', 'But the east road is full of them. Go west, to the village, and ask for Ise.']] },
        ],
      },
    ],
    chests: [{ x: -17, z: -1, turn: 1.4, rarity: 'common' }, { x: 8, z: -27.6, up: 7.6, turn: 0, rarity: 'fine' }, { x: -22, z: 23, turn: 2.4, rarity: 'common' }],
    bounds: { x: 0, z: -3, r: 38 },
  },
  river: {
    id: 'river', danger: 4, name: 'River bend', note: 'the maples do not know there is a war', map: [204, 72], scene: riverBend,
    enemies: ['spearman', 'swordsman', 'veteran', 'swordsman', 'spearman', 'swordsman', 'spearman', 'swordsman', 'veteran', 'archer', 'archer'],
    camps: [
      { title: 'The water carriers', who: [{ enemy: 0, x: -6.2, z: 1.2, heading: -2.4 }, { enemy: 1, x: -8.4, z: -1.2, heading: 1.2, walk: [[-8.4, -1.2], [-11.5, 3.5]] }], line: 'Drop the buckets. Drop them!', farewell: 'They were only thirsty.' },
      { title: 'The far bank', who: [{ enemy: 2, x: 12, z: -11.5, heading: 2.6 }, { enemy: 3, x: 15.6, z: -9.2, heading: -1.9 }], line: 'One man. Good. I was falling asleep.', farewell: 'A steel face, and somebody\'s son behind it.', fakes: 1 },
      { title: 'The path guard', who: [{ enemy: 4, x: -16.5, z: -7.5, heading: 0.9, walk: [[-16.5, -7.5], [-13.4, -8.6]] }], line: 'Nobody goes to the grove. Captain\'s order.', farewell: 'Whose captain?' },
      { title: 'The rice store', tower: true, who: [{ enemy: 5, ...on(TOWERS.river, 0, 0.6, 0.4, 0.2) }], line: 'Taxes. We are collecting taxes.', farewell: 'Paid.' },
      { title: 'The dice players', key: 'bronzeKey', tower: true, who: [{ enemy: 6, ...on(TOWERS.river, 1, -0.5, -1.9, 0) }, { enemy: 7, ...on(TOWERS.river, 1, 1.5, 1.7, 0.5) }], line: 'Leave the dice. Leave them as they lie!', farewell: 'A four and a one. He would have lost.' },
      { title: 'The river watch', tower: true, who: [{ enemy: 8, ...on(TOWERS.river, 2, -1.2, 0.6, 0.4) }], line: 'I saw you from the bend. I wanted to see whether you would dare.', farewell: 'He had the best view on the river.' },
      { title: 'Bows over the bend', needs: 'bow', who: [{ enemy: 9, ...up('river', 0) }, { enemy: 10, ...up('river', 1) }], line: 'He has a bow. Good. So have we.', farewell: 'They shot well. The river moved more than I did.' },
    ],
    exits: [{ to: 'yard', x: -2, z: 21, heading: Math.PI }, { to: 'falls', x: -25.5, z: 6, heading: E }, { to: 'fort', x: -19.5, z: -19.5, heading: E * 0.7 }, { to: 'ridge', x: 24.5, z: -19, heading: -E * 0.75 }],
    finds: [{ what: 'riceBall', x: 8.4, z: 11.2 }, { what: 'smoke', x: 7.7, z: 11.8 }, { what: 'riceBall', x: -11.6, z: -12.6 }, { what: 'gourd', x: 17, z: -13.4 }],
    people: [
      {
        who: 'hana', name: 'Hana', x: 3.8, z: 13.2, heading: -2.6, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Hana', 'They can see that from the far shore. Good. Let them wonder who is cooking.']] },
          { lines: [['Hana', 'Three of them on one rope. An old woman, a fisherman and a small girl.'], ['Toma', 'Where to?'], ['Hana', 'Up the water, to the falls. Take this with you. It is not a gift, you look like a rake.']], again: 'Up the water, to the falls. The girl is the smallest one.' },
        ],
      },
    ],
    towers: [TOWERS.river],
    chests: [{ x: 0, z: 15, turn: 3, rarity: 'common' }, { x: 20, z: -32, turn: -0.6, rarity: 'fine' }, { ...top(TOWERS.river, 1.9, 3.1), rarity: 'rare', prize: { charm: 'catPaw' } }],
    bounds: { x: 0, z: -6, r: 36 },
  },
  ridge: {
    id: 'ridge', danger: 3, name: 'Pampas ridge', note: 'grass high enough to hide a man who is willing to kneel', map: [148, 34], scene: ridge,
    enemies: ['swordsman', 'swordsman', 'spearman', 'veteran', 'ironFace', 'marksman', 'archer', 'thrower'],
    camps: [
      { title: 'Two on the crest', who: [{ enemy: 0, x: crest(-14), z: -14, heading: 0.4, walk: [[crest(-14), -14], [crest(-5) + 3, -5]] }, { enemy: 1, x: crest(-19) - 2.4, z: -19, heading: 2.2 }], line: 'The grass moved. That was not the wind.', farewell: 'It was not the wind.' },
      { title: 'The lookout', who: [{ enemy: 2, x: crest(-33) + 1.2, z: -33, heading: Math.PI, walk: [[crest(-33) + 1.2, -33], [crest(-40), -40]] }, { enemy: 3, x: crest(-37) - 2.2, z: -37, heading: 0.2 }], line: 'Below you, everything burns. Look at it.', farewell: 'I looked.' },
      { title: 'The iron face', gives: 'club', boss: true, key: 'bronzeKey', who: [{ enemy: 4, x: crest(-50.5), z: -50.5, heading: 0 }], line: 'Mm.', farewell: 'He never said his name.' },
      { title: 'Eyes on the ridge', needs: 'bow', who: [{ enemy: 5, x: crest(-40) - 6.6, z: -39.6, up: 5.6, heading: 0, hold: true }, { enemy: 6, x: crest(-29) + 3.4, z: -29, heading: 0.3 }, { enemy: 7, x: crest(-45) + 1.4, z: -45, heading: 0.1 }], line: 'Let him come up. The wind is with us.', farewell: 'The wind is with nobody.' },
    ],
    exits: [{ to: 'river', x: crest(24) + 0.4, z: 24, heading: Math.PI }, { to: 'shallows', x: crest(-26) - 25, z: -26, heading: E }, { to: 'temple', x: crest(-50) - 21, z: -50, heading: E }, { to: 'cape', x: crest(-66), z: -66, heading: 0 }],
    finds: [{ what: 'mending', x: crest(-42) + 5.5, z: -43 }, { what: 'riceBall', x: crest(-8) + 5, z: -9 }, { what: 'salve', x: crest(-56) - 3, z: -57 }],
    people: [
      {
        who: 'otsu', name: 'Otsu', x: crest(-46) + 3, z: -46, heading: 1.2, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Otsu', 'Every deer on the ridge looked up. So did I.']] },
          { when: (f) => f.beaten('cape'), lines: [['Otsu', 'You walked through his fire and came out the other side. I would not hunt you.']] },
          { lines: [['Otsu', 'See the dark hill in the east? That is your beacon.'], ['Toma', 'And the smoke below it?'], ['Otsu', 'Villages. The ones up in the snow are still asleep. Nobody has warned them.'], ['Otsu', 'The temple has a bell they would all hear. It is up that stair.']] },
        ],
      },
    ],
    chests: [{ x: 3.8, z: 19, turn: 2.6, rarity: 'common' }, { x: 7.8, z: 7, turn: -1.4, rarity: 'fine' }, { x: -13.2, z: -44, turn: 1.4, rarity: 'rare', prize: { charm: 'stormKnot' } }],
    bounds: { x: crest(-22), z: -22, r: 50 },
  },
  village: {
    id: 'village', danger: 2, name: 'The fishing village', note: 'rain, smoke, and nobody at the nets', map: [92, 84], scene: village,
    enemies: ['swordsman', 'spearman', 'brute', 'swordsman', 'sorgan', 'spearman', 'swordsman', 'spearman', 'swordsman', 'veteran', 'archer', 'archer', 'thrower'],
    camps: [
      { title: 'The gate', who: [{ enemy: 0, x: 13, z: 3.5, heading: -1.9 }, { enemy: 1, x: 14.2, z: -0.6, heading: 2.9 }], line: 'The village is closed. So is the sea.', farewell: 'Open.' },
      { title: 'The square', who: [{ enemy: 2, x: -4.6, z: 0.8, heading: 1.5 }, { enemy: 3, x: -1.6, z: 1.8, heading: -2, walk: [[-1.6, 1.8], [-6.4, -2.6]] }], line: 'Break him. Mind the pots.', farewell: 'You can come out now.' },
      { title: 'Sorgan of the Two Knives', gives: 'daggers', boss: true, who: [{ enemy: 4, x: -11.3, z: -10.8, heading: 0.6 }, { enemy: 5, x: -15.6, z: -2.2, heading: 0.8 }], line: 'You want the boats? Come and ask my two friends here.', last: 'Take them, then. They were never mine either.', farewell: 'The boats still float. Good.' },
      { title: 'The net loft', tower: true, who: [{ enemy: 6, ...on(TOWERS.village, 0, 0.6, 0.2, 0.3) }], line: 'The nets are ours now. So is the roof.', farewell: 'They kept the nets dry, at least.' },
      { title: 'The sleepers', key: 'bronzeKey', tower: true, who: [{ enemy: 7, ...on(TOWERS.village, 1, -0.5, -1.9, 0.1) }, { enemy: 8, ...on(TOWERS.village, 1, 1.2, 1.6, 0.5) }], line: 'Up! He is on the stairs!', farewell: 'They can sleep now.' },
      { title: 'The drummer', key: 'goldKey', tower: true, who: [{ enemy: 9, ...on(TOWERS.village, 2, 0.2, -0.9, 0) }], line: 'One stroke on this and the whole bay hears it.', farewell: 'He never lifted the stick.' },
      { title: 'Bows on the beach', needs: 'bow', who: [{ enemy: 10, ...up('village', 0) }, { enemy: 11, ...up('village', 1) }, { enemy: 12, x: -13.4, z: 3.6, heading: 1.5 }], line: 'There he is! Shoot the one with the mask!', farewell: 'Somebody will want the wood of those stands.' },
    ],
    exits: [{ to: 'yard', x: 33.4, z: 1.6, heading: -E }, { to: 'shallows', x: -32, z: 1, heading: E }, { to: 'harbour', x: -24, z: 25, heading: Math.PI }],
    finds: [{ what: 'salve', x: 15.5, z: -6.2, up: 5.5 }, { what: 'smoke', x: -18.2, z: -5.9 }, { what: 'riceBall', x: 6.7, z: 6.6, up: 1.3 }, { what: 'gourd', x: -17.5, z: -5.4 }, { what: 'riceBall', x: -20.4, z: 3.9 }],
    people: [
      {
        who: 'ise', name: 'Ise', x: -5.6, z: -10.6, heading: 0.5, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Ise', 'So that is what it looks like.'], ['Ise', 'I had imagined it smaller.']] },
          { when: (f) => f.bosses >= 3, lines: [['Ise', 'All of their captains. And you still stand like a man waiting to be told off.'], ['Ise', 'Go and light it. Nobody is stopping you now but you.']] },
          { when: (f) => f.shadow > 45 && f.bosses > 0, lines: [['Ise', 'You move better. You look worse.'], ['Toma', 'You taught me the first part.'], ['Ise', 'I dive for shells. The second part was already in the basket.']] },
          { lines: [['Ise', 'So you are the one from the signal fire. We waited for it all morning.'], ['Toma', 'I left it. I wanted to fight beside my lord.'], ['Ise', 'And now they sail on to Iki, and nobody there knows. There is one beacon left. Light that one.'], ['Ise', 'Speak to Kiku first. She has a plan for the people here.']], again: 'Kiku counts boats. I count days. Go.' },
        ],
      },
      {
        who: 'kiku', name: 'Kiku', x: -2.4, z: 4.4, heading: -2.2, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Kiku', (f) => `${f.boats}. I counted twice.`], ['Kiku', 'The small one has a dog in it.']] },
          { when: (f) => f.beaten('harbour') && !f.beaten('cave'), lines: [['Kiku', 'I can see the rowers from here. Forty men, waiting behind the point.'], ['Toma', 'Why do they wait?'], ['Kiku', 'A woman sits in the cave there, and she does not miss. Go round by the harbour.']] },
          { when: (f) => f.beaten('harbour'), lines: [['Kiku', (f) => `The rowers came! ${f.boats} boats can go now.`], ['Toma', 'Is that enough?'], ['Kiku', 'No. Free more people. I will keep counting.']] },
          { lines: [['Kiku', 'We have boats to get everybody away. We have nobody to row them.'], ['Toma', 'Where are the rowers?'], ['Kiku', 'Chained up in the harbour, west of here, where the black ships are.'], ['Kiku', (f) => `${f.boats} boats can go tonight. Bring me rowers, and I count again.`]] },
        ],
      },
    ],
    towers: [TOWERS.village],
    chests: [{ x: -21, z: 12, turn: 0.6, rarity: 'common' }, { x: 26, z: 2, turn: -1.8, rarity: 'fine' }, { ...top(TOWERS.village, 1.9, 3.1), rarity: 'rare', prize: { charm: 'wolfTooth' } }],
    bounds: { x: 0, z: 0, r: 37 },
  },
  shallows: {
    id: 'shallows', danger: 3, name: 'Moonlit shallows', note: 'the only road north, and Naidan stands on it', map: [66, 46], scene: moonwater, boss: 'naidan', tide: 0.2,
    enemies: ['naidan', 'swordsman', 'spearman', 'archer', 'archer', 'thrower'],
    camps: [{ title: 'Naidan, the Spear on the Shore', gives: 'spear', key: 'goldKey', boss: true, who: [{ enemy: 0, x: 0, z: -3.5, heading: Math.PI }], line: 'You burned my ships. This is the only road north, and I am standing on it.', last: 'The road is yours. The sea is not.', farewell: 'The road north is open.' },
      { title: 'The drying house', tower: true, who: [{ enemy: 1, ...on(TOWERS.shallows, 0, 0.6, 0.4, 0.2) }], line: 'This is where the fish go. You can go with them.', farewell: 'It smells the same as before.' },
      { title: 'The net menders', tower: true, who: [{ enemy: 2, ...on(TOWERS.shallows, 1, -0.5, -1.9, 0) }], line: 'I was told to mend these. I do not know how.', farewell: 'I would have shown him.' },
      { title: 'Bows over the beach', needs: 'bow', who: [{ enemy: 3, ...on(TOWERS.shallows, 2, 0, 3.4), hold: true }, { enemy: 4, ...up('shallows', 0) }, { enemy: 5, x: 2.4, z: -25.4, heading: 0 }], line: 'Wait until he is in the water. He is slow in the water.', farewell: 'I was slow. They were slower.' }],
    exits: [{ to: 'village', x: 28.5, z: -20.5, heading: -E }, { to: 'ridge', x: -29.5, z: -19.5, heading: E }, { to: 'cave', x: -12.6, z: -36.5, heading: 0 }],
    finds: [{ what: 'riceBall', x: 13, z: -18.4 }, { what: 'gourd', x: -14.6, z: -16.6 }],
    people: [
      {
        who: 'seoyun', name: 'Seo-yun', x: -9.4, z: -17.4, heading: 0.4, gift: 'gourd', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Seo-yun', 'I built forty of those ships. I hope the wind is unkind to every plank.']] },
          { lines: [['Seo-yun', 'Do not draw. I build their ships. I did not ask to.'], ['Toma', 'When do they sail for Iki?'], ['Seo-yun', 'On the eighth night. Burning three ships cost them their head start, not more.'], ['Toma', 'Six nights, and this is one of them.'], ['Seo-yun', 'Take the ridge. From up there you can see your beacon.']] },
        ],
      },
    ],
    towers: [TOWERS.shallows],
    chests: [{ ...top(TOWERS.shallows, 1.9, 3.1), rarity: 'fine' }, { x: -21, z: -22, turn: 0.8, rarity: 'common' }, { x: 11, z: -29, turn: -0.3, rarity: 'fine' }, { x: 25, z: -31, turn: -0.9, rarity: 'rare', prize: { charm: 'holedCoin' } }],
    bounds: { x: 0, z: -9, r: 36 },
  },
  bamboo: {
    id: 'bamboo', danger: 4, name: 'The bamboo grove', note: 'his own captain keeps this path clean', map: [280, 80], scene: bamboo, boss: 'masanari',
    enemies: ['spearman', 'swordsman', 'masanari', 'spearman', 'veteran', 'archer', 'marksman'],
    camps: [
      { title: 'The sweepers', who: [{ enemy: 0, x: bend(13.6) - 0.7, z: 13.6, heading: 2.9 }, { enemy: 1, x: bend(10.6) + 0.8, z: 10.6, heading: Math.PI, walk: [[bend(10.6) + 0.8, 10.6], [bend(14) + 0.9, 14]] }], line: 'He said you would come. He said let you tire yourself.', farewell: 'I am not tired.' },
      { title: 'Kuga Masanari', key: 'goldKey', boss: true, after: 0, who: [{ enemy: 2, x: 0, z: -6.2, heading: 0 }], line: 'They have thirty-one of our men, Toma. As long as I show them the paths, those men live.', aside: 'My men first. Then you and I.', last: 'The cape. Arslan keeps them on the cape. All thirty-one. Bring them home.', farewell: 'All of them, Captain.' },
      { title: 'The tea room', tower: true, who: [{ enemy: 3, ...on(TOWERS.bamboo, 0, 0.6, 0.6, 0.2) }], line: 'The captain takes his tea at noon. You are early.', farewell: 'The water is still hot.' },
      { title: 'The sword room', tower: true, who: [{ enemy: 4, ...on(TOWERS.bamboo, 1, -0.5, -2, 0) }], line: 'He practises here. He lets us watch.', farewell: 'They watched well.' },
      { title: 'Bows in the bamboo', needs: 'bow', who: [{ enemy: 5, ...on(TOWERS.bamboo, 2, 0, 3.4), hold: true }, { enemy: 6, ...up('bamboo', 0) }], line: 'Do not move. You will not hear it.', farewell: 'I heard it.' },
    ],
    exits: [{ to: 'fort', x: bend(28.5), z: 28.5, heading: Math.PI - 0.38 }, { to: 'beacon', x: bend(-27.5), z: -27.5, heading: -0.38 }],
    finds: [{ what: 'riceBall', x: -6.3, z: 6.4 }, { what: 'salve', x: 6.6, z: -6.7 }],
    people: [
      {
        who: 'rokuro', name: 'Rokuro', x: 3.6, z: 17.6, heading: -2.2, gift: 'gourd', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Rokuro', 'Dry wood. I told them to stack it dry.']] },
          { lines: [['Rokuro', 'He had me sweep this path every morning. In a forest.'], ['Toma', 'Is the beacon behind it?'], ['Rokuro', 'Up the hill. I cut the wood myself. It will burn.'], ['Rokuro', 'Strange, though. They pulled down every other beacon. This one they guard.']] },
        ],
      },
    ],
    towers: [TOWERS.bamboo],
    chests: [{ ...top(TOWERS.bamboo, 1.9, 3.1), rarity: 'fine' }, { x: 10, z: 9, turn: -2, rarity: 'common' }, { x: 8, z: -24, turn: -0.4, rarity: 'fine' }, { x: -17, z: -17, turn: 0.8, rarity: 'rare', prize: { charm: 'twinFang' } }],
    bounds: { x: 0, z: 0, r: 33 },
  },
  cape: {
    id: 'cape', danger: 5, name: 'The eastern cape', note: 'Arslan waits here, with thirty-one men in cages', map: [222, 28], scene: cape, boss: 'arslan',
    enemies: ['veteran', 'brute', 'arslan', 'swordsman', 'veteran', 'marksman', 'archer', 'thrower'],
    camps: [
      { title: 'The honour guard', key: 'bronzeKey', who: [{ enemy: 0, x: -11, z: 8.6, heading: 1.2 }, { enemy: 1, x: -8.4, z: 6, heading: -1.4 }], line: 'The Noyan is busy. You may die here instead.', farewell: 'He can see me now.' },
      { title: 'Arslan Noyan', boss: true, after: 0, who: [{ enemy: 2, x: 4, z: -7.5, heading: -0.6 }], line: 'I left one beacon standing. I knew that you would come back to it.', aside: 'You have not earned this yet.', last: 'One fire. All this for one fire.', farewell: 'It was the whole of my order.' },
      { title: 'The map room', tower: true, who: [{ enemy: 3, ...on(TOWERS.cape, 0, -1.1, 0.9, 0.2) }], line: 'You are not on the list.', farewell: 'There was no list.' },
      { title: 'The letter room', tower: true, who: [{ enemy: 4, ...on(TOWERS.cape, 1, -0.5, -2, 0) }], line: 'Do you know how long it takes to write to a khan?', farewell: 'He can start again.' },
      { title: 'The Noyan\'s bows', needs: 'bow', who: [{ enemy: 5, x: -22, z: -9.6, up: 5.6, heading: 0.9, hold: true }, { enemy: 6, ...on(TOWERS.cape, 2, 0, 3.4), hold: true }, { enemy: 7, x: 17.6, z: 1.4, heading: -1.2 }], line: 'One arrow for every step he takes.', farewell: 'I took more steps than they had arrows.' },
    ],
    exits: [{ to: 'ridge', x: -29.5, z: 7.2, heading: E }, { to: 'horde', x: 26.5, z: 9.4, heading: -E }],
    finds: [{ what: 'salve', x: -8.2, z: 6.8 }, { what: 'gourd', x: 10.6, z: 7.4 }, { what: 'riceBall', x: 18.4, z: -2.6 }],
    people: [
      {
        who: 'chiyo', name: 'Chiyo', x: 16.8, z: 7.4, heading: -1.4, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Chiyo', 'Now sit down. That is not advice, that is medicine.']] },
          { lines: [['Chiyo', 'Hold still. No, the other arm.'], ['Toma', 'It is not deep.'], ['Chiyo', 'They all say that. Go and open those cages. I will look at the men.']] },
        ],
      },
      {
        who: 'heizo', name: 'Heizo', x: CAPE_CAGES[0][0], z: CAPE_CAGES[0][1], heading: 1.2, gift: 'riceBall', held: { work: 0, pose: 'stand', to: [-0.6, 15] },
        talk: [
          { when: (f) => f.lit, lines: [['Heizo', 'So that is what we were kept away from.']] },
          { lines: [['Heizo', 'Thirty-one, and nobody is missing. The others are on their way up. Where is the captain?'], ['Toma', 'He is dead. He showed them the paths so that they kept you alive.'], ['Heizo', 'Then he shall have something for it. We hold the hill. You light the fire.']] },
        ],
      },
      {
        who: 'denzo', name: 'Denzo', x: CAPE_CAGES[1][0], z: CAPE_CAGES[1][1], heading: 1.4, held: { work: 1, pose: 'folded', to: [-1.2, 18] },
        talk: [
          { when: (f) => f.lit, lines: [['Denzo', 'I could sleep now. I will not. But I could.']] },
          { lines: [['Denzo', 'They fed us every day. I did not ask why. I should have asked.']] },
        ],
      },
      {
        who: 'matsu', name: 'Matsu', x: CAPE_CAGES[2][0], z: CAPE_CAGES[2][1], heading: -1.4, held: { work: 2, pose: 'staff', to: [3.2, 15.8] },
        talk: [
          { when: (f) => f.lit, lines: [['Matsu', 'I am going to tell everybody that I stood here.']] },
          { lines: [['Matsu', 'I was sure that nobody would come.'], ['Toma', 'So was I.']] },
        ],
      },
    ],
    works: CAPE_CAGES.map(([x, z, turn], i) => ({ kind: 'free' as const, x, z, turn, reach: 2.6, text: 'open the cage', ...(i ? {} : { line: 'Eight nights. I am sorry it took so long.' }) })),
    towers: [TOWERS.cape],
    chests: [{ ...top(TOWERS.cape, 1.9, 3.1), rarity: 'fine' }, { x: 8, z: 17, turn: 2.8, rarity: 'common' }, { x: 19, z: -11, turn: -1, rarity: 'fine' }, { x: -21, z: -12, up: 5.6, turn: 0, rarity: 'rare', prize: { charm: 'gateIron' } }],
    bounds: { x: 0, z: -1, r: 33 },
  },
  beacon: {
    id: 'beacon', danger: 5, name: 'The last beacon', note: 'the only one they left standing', map: [272, 50], scene: beaconHill,
    enemies: ['veteran', 'spearman', 'swordsman', 'archer', 'archer', 'marksman', 'thrower', 'swordsman', 'spearman', 'swordsman', 'veteran', 'spearman', 'thrower', 'brute', 'veteran', 'swordsman'],
    camps: [{ title: 'The last watch', who: [{ enemy: 0, x: 1.6, z: -1.2, heading: 0.1 }, { enemy: 1, x: -3.2, z: -2.2, heading: -0.6 }, { enemy: 2, x: 4.6, z: 1.4, heading: 0.7, walk: [[4.6, 1.4], [-3.6, 2.6]] }], line: 'Nobody touches the wood! The Noyan wants it left as it is!', farewell: 'Why would he leave it standing?', fakes: 1 },
      { title: 'The last bows', needs: 'bow', who: [{ enemy: 3, ...up('beacon', 0) }, { enemy: 4, ...up('beacon', 1) }, { enemy: 5, x: -1.6, z: -8.8, heading: 0 }, { enemy: 6, x: 8, z: 7.4, heading: 0.4 }], line: 'Keep him away from the wood!', farewell: 'The wood is dry. The hill is quiet.' },
      { title: 'They have seen the smoke', stand: true, waits: true, then: 3, who: [{ enemy: 7, x: 11, z: 15.6, heading: -2.5 }, { enemy: 8, x: 13.4, z: 14.2, heading: -2.4 }, { enemy: 9, x: 15, z: 11.8, heading: -2.2 }], line: 'Smoke on the hill! Put it out!', farewell: 'Burn. Burn faster.' },
      { title: 'From the cape', stand: true, waits: true, then: 4, who: [{ enemy: 10, x: -15.4, z: -6.6, heading: 1.4 }, { enemy: 11, x: -16.4, z: -9, heading: 1.3 }, { enemy: 12, x: -18, z: -7.4, heading: 1.3 }], line: 'It is one man! One!', farewell: 'One was enough.' },
      { title: 'The last of them', stand: true, waits: true, who: [{ enemy: 13, x: 12, z: 14.6, heading: -2.4 }, { enemy: 14, x: -15.6, z: -7, heading: 1.4 }, { enemy: 15, x: 14.4, z: 12.6, heading: -2.3 }], line: 'Throw earth on it! Throw yourselves on it!', farewell: 'Now they can see it.', fakes: 1 }],
    exits: [{ to: 'bamboo', x: 0.6, z: 25, heading: Math.PI }, { to: 'horde', x: -24.5, z: 4, heading: E }],
    finds: [{ what: 'riceBall', x: -4.2, z: 0.8 }, { what: 'gourd', x: 5.2, z: -2 }],
    people: [
      {
        who: 'heizo', name: 'Heizo', x: 2.6, z: 11.6, heading: 0.2, since: (f) => f.worked('cape', 0) && f.worked('cape', 1) && f.worked('cape', 2),
        talk: [
          { when: (f) => f.lit, lines: [['Heizo', 'So that is what we were kept away from.']] },
          { lines: [['Heizo', 'Ten men on each path, and one of them is afraid. Light it, and we go down. Whoever gets past us is yours.']] },
        ],
      },
      {
        who: 'denzo', name: 'Denzo', x: -2.4, z: 12.2, heading: -0.3, since: (f) => f.worked('cape', 0) && f.worked('cape', 1) && f.worked('cape', 2),
        talk: [
          { when: (f) => f.lit, lines: [['Denzo', 'I could sleep now. I will not. But I could.']] },
          { lines: [['Denzo', 'I carried wood up here in the summer. I complained the whole way.']] },
        ],
      },
      {
        who: 'matsu', name: 'Matsu', x: -12.6, z: 3.2, heading: -1.4, since: (f) => f.worked('cape', 0) && f.worked('cape', 1) && f.worked('cape', 2),
        talk: [
          { when: (f) => f.lit, lines: [['Matsu', 'I am going to tell everybody that I stood here.']] },
          { lines: [['Matsu', 'Is it true that they can see it from Iki?'], ['Toma', 'We will find out.']] },
        ],
      },
    ],
    chests: [{ x: -11, z: -8, turn: 0.9, rarity: 'common' }, { x: 0, z: 16, turn: 3.1, rarity: 'relic', prize: { charm: 'watchSash' } }],
    bounds: { x: 0, z: 0, r: 30 }, fire: { x: 0, z: -6, reach: 3.4 },
  },
  harbour: {
    id: 'harbour', danger: 3, name: 'The black ships', note: 'three ships, and the men who were chained to them', map: [34, 76], scene: harbour,
    enemies: ['swordsman', 'spearman', 'spearman', 'swordsman', 'veteran', 'swordsman', 'dorben', 'veteran', 'spearman', 'spearman', 'swordsman', 'veteran', 'spearman', 'brute', 'marksman', 'archer', 'thrower'],
    camps: [
      { title: 'The quay guard', who: [{ enemy: 0, x: 3.4, z: 3.6, heading: 2.6 }, { enemy: 1, x: -5.6, z: 1.6, heading: 0.9, walk: [[-5.6, 1.6], [8.4, 0.6]] }], line: 'No boats go out tonight.', farewell: 'Three will. A short way.' },
      { title: 'The first alarm', waits: true, who: [{ enemy: 2, x: -23.6, z: 8.2, heading: 1.6 }, { enemy: 3, x: -22, z: 5.4, heading: 1.4 }], line: 'Fire! Fire on the water!', farewell: 'It is on the water. Let it stay there.' },
      { title: 'The second alarm', waits: true, who: [{ enemy: 4, x: 7.4, z: 15.4, heading: 3 }, { enemy: 5, x: 9.6, z: 16, heading: 3 }], line: 'He is on the planks! Cut him off!', farewell: 'I can swim. They could not.' },
      { title: 'Dorben, Master of the Ships', boss: true, waits: true, who: [{ enemy: 6, x: -4.6, z: 17.2, heading: 3 }, { enemy: 7, x: -2, z: 18, heading: 3 }, { enemy: 8, x: 0.4, z: 17.2, heading: 3 }], line: 'Who lit that? Who lit that! I will break him over my knee!', last: 'No boat gets past the Heron. Not yours either.', farewell: 'Three ships less. Naidan can see that from the shallows. Let him.' },
      { title: 'The armoury', tower: true, who: [{ enemy: 9, ...on(TOWERS.harbour, 0, 0.6, 0.6, 0.2) }], line: 'Those spears are counted!', farewell: 'One short.' },
      { title: 'The tally room', tower: true, who: [{ enemy: 10, ...on(TOWERS.harbour, 1, -0.5, -2, 0) }, { enemy: 11, ...on(TOWERS.harbour, 1, 1.6, 1.8, 0.5) }], line: 'He is inside. How is he inside?', farewell: 'Through the window, like the rain.' },
      { title: 'The late watch', key: 'bronzeKey', tower: true, who: [{ enemy: 12, ...on(TOWERS.harbour, 2, 0.5, -2, 0) }], line: 'I only just lay down.', farewell: 'Lie down, then.' },
      { title: 'The harbour master', tower: true, who: [{ enemy: 13, ...on(TOWERS.harbour, 3, 0.2, -1, 0) }], line: 'Every ship asks me first.', farewell: 'These ones did not ask.' },
      { title: 'Bows over the quay', needs: 'bow', who: [{ enemy: 14, x: 11.4, z: 12.8, up: 5.6, heading: 0.2, hold: true }, { enemy: 15, x: 1.2, z: -5.6, heading: 0.2 }, { enemy: 16, x: -20.6, z: -1.4, heading: 1.2 }], line: 'He took the bow! He took the bow from the box!', farewell: 'It was in a box. It should be on a back.' },
    ],
    exits: [{ to: 'village', x: 30.5, z: 8.4, heading: -E }, { to: 'cave', x: -18, z: 30.5, heading: Math.PI }],
    finds: [{ what: 'salve', x: -20.4, z: 10.6 }, { what: 'gourd', x: 17.6, z: 9.4 }, { what: 'riceBall', x: -3.2, z: 10.4 }],
    people: [
      {
        who: 'goro', name: 'Goro', x: ROWER[0], z: ROWER[1], heading: E, gift: 'salve', held: { work: 3, pose: 'folded', to: [-6.2, 7.4] },
        talk: [
          { when: (f) => f.lit, lines: [['Goro', 'I can row by that. I could row by half of that.']] },
          { when: (f) => f.beaten('harbour'), lines: [['Goro', 'Three ships less. My forty men want to row to Kiku. They cannot get past the point.'], ['Toma', 'What is at the point?'], ['Goro', 'A cave, and a woman with a bow. They call her the Heron. Behind the pines there is a path up to it.']] },
          { lines: [['Goro', 'Forty of us rowed those ships in chains. The others got away. I got a cage.'], ['Toma', 'There is a village with boats and nobody to row them.'], ['Goro', 'Then we row for them. But burn the three ships first, or they hunt us on the water.'], ['Goro', 'Oil stands at the end of every jetty. They will all come running.']] },
        ],
      },
    ],
    works: [
      { kind: 'burn', x: OIL[0]!.x, z: OIL[0]!.z, reach: 3, text: 'burn the ship', line: 'One.', early: 'Not yet. People first, then ships.', camp: 1 },
      { kind: 'burn', x: OIL[1]!.x, z: OIL[1]!.z, reach: 3, text: 'burn the ship', line: 'It was a good ship. That is the trouble with it.', early: 'Not yet. People first, then ships.', camp: 2 },
      { kind: 'burn', x: OIL[2]!.x, z: OIL[2]!.z, reach: 3, text: 'burn the ship', line: 'Nobody rows this one again.', early: 'Not yet. People first, then ships.', camp: 3 },
      { kind: 'free', x: ROWER[0], z: ROWER[1], turn: ROWER[2], reach: 2.6, text: 'open the cage' },
    ],
    towers: [TOWERS.harbour],
    chests: [{ x: -9, z: -5, turn: 0.2, rarity: 'common' }, { x: 12.4, z: 10.4, up: 5.6, turn: 0, rarity: 'fine' }, { ...top(TOWERS.harbour, -1.9, 3.3), rarity: 'relic', prize: { arms: 'bow' } }],
    bounds: { x: 0, z: 3, r: 35 },
  },
  temple: {
    id: 'temple', danger: 4, name: 'The temple in the snow', note: 'one bell, and every village in the snow would hear it', map: [104, 16], scene: temple,
    enemies: ['veteran', 'spearman', 'swordsman', 'spearman', 'veteran', 'swordsman', 'juntei', 'veteran', 'spearman', 'spearman', 'veteran', 'swordsman', 'veteran', 'archer', 'thrower', 'marksman'],
    camps: [
      { title: 'The stair guard', who: [{ enemy: 0, x: -1.8, z: 9.6, heading: 0.2 }, { enemy: 1, x: 2.2, z: 7, heading: -0.3, walk: [[2.2, 7], [1.4, 12.4]] }], line: 'The monks are praying. Go and pray somewhere else.', farewell: 'I was never good at it.' },
      { title: 'The first wave', waits: true, then: 2, who: [{ enemy: 2, x: -1.6, z: 15.4, heading: Math.PI }, { enemy: 3, x: 1.8, z: 15.2, heading: Math.PI }], line: 'Who touched the bell?', farewell: 'I did.' },
      { title: 'The second wave', waits: true, then: 3, who: [{ enemy: 4, x: -2, z: 14, heading: Math.PI }, { enemy: 5, x: 2.2, z: 14.4, heading: Math.PI }], line: 'Stop that sound!', farewell: 'It stops when it is finished.' },
      { title: 'Juntei, who opened the Gate', gives: 'nunchucks', boss: true, waits: true, who: [{ enemy: 6, x: 0, z: 14.6, heading: Math.PI }, { enemy: 7, x: -1.5, z: 16.4, heading: Math.PI }, { enemy: 8, x: 1.5, z: 16.3, heading: Math.PI }], line: 'I swept this yard for twenty years. Get away from my bell!', last: 'It does sound well. I had forgotten.', farewell: 'The whole island has heard it now.' },
      { title: 'The gatekeeper', tower: true, who: [{ enemy: 9, ...on(TOWERS.temple, 0, 0.6, 0.6, 0.2) }], line: 'Shoes off or head off. Choose.', farewell: 'He was wearing his.' },
      { title: 'The guest cells', tower: true, who: [{ enemy: 10, ...on(TOWERS.temple, 1, -0.5, -2, 0) }], line: 'The monks said nobody comes up here.', farewell: 'The monks were being kind.' },
      { title: 'The relic guard', tower: true, who: [{ enemy: 11, ...on(TOWERS.temple, 2, 0.5, -2, 0) }], line: 'You smell of snow.', farewell: 'It was open. I came in.' },
      { title: 'The highest room', tower: true, who: [{ enemy: 12, ...on(TOWERS.temple, 3, 0, 0.6, 0.4) }], line: 'From here you can see every village we burned.', farewell: 'And every one we did not lose.' },
      { title: 'Bows in the snow', needs: 'bow', who: [{ enemy: 13, ...up('temple', 0) }, { enemy: 14, x: -6.4, z: 0.6, heading: 0.1 }, { enemy: 15, x: 7.4, z: -3.4, heading: 0.1 }], line: 'Aim for the breath. You can see his breath.', farewell: 'Three breaths less on this hill.' },
    ],
    exits: [{ to: 'ridge', x: 0.4, z: 31, heading: Math.PI }],
    finds: [{ what: 'salve', x: 8.8, z: -14.4 }, { what: 'gourd', x: -5.4, z: -14.2 }, { what: 'riceBall', x: 11, z: 0.8 }],
    people: [
      {
        who: 'enshin', name: 'Enshin', x: 2.4, z: -10.6, heading: 0, gift: 'gourd',
        talk: [
          { when: (f) => f.lit, lines: [['Enshin', 'First the bell, then the fire. You have been loud, for a quiet man.']] },
          { when: (f) => f.beaten('temple'), lines: [['Enshin', 'They came up the hill three times. You were there three times.'], ['Toma', 'Are the villages awake?'], ['Enshin', 'Look down. Every one of those lights is walking to the boats.']] },
          { lines: [['Enshin', 'The soldiers let us keep our heads, as long as the bell is quiet.'], ['Toma', 'And if it rings?'], ['Enshin', 'Then every village in the snow walks down to the sea. But the soldiers will be here first.'], ['Toma', 'Good. Then they come to me, and not to them.']] },
        ],
      },
      {
        who: 'kaku', name: 'Kaku', x: -3.4, z: -12.2, heading: 0.4, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Kaku', 'I was supposed to be asleep. Everyone was supposed to be asleep.']] },
          { lines: [['Kaku', 'They took Sada. And Mio, and Jiro. Down to the river, and up to the falls.'], ['Toma', 'Why them?'], ['Kaku', 'Sada saw who shows the soldiers our paths. She said it was one of ours.'], ['Toma', 'One of ours.']] },
        ],
      },
    ],
    works: [{ kind: 'ring', x: BELL_AT[0], z: BELL_AT[1], turn: BELL_AT[2], reach: 3.4, text: 'strike the bell', line: 'Wake up.', early: 'Not yet. Enshin should hear of it before the whole hill does.', camp: 1 }],
    towers: [TOWERS.temple],
    chests: [{ x: -14, z: -20, turn: 0.7, rarity: 'common' }, { x: 18, z: -15, turn: -0.8, rarity: 'fine' }, { ...top(TOWERS.temple, -1.9, 3.3), rarity: 'relic', prize: { charm: 'tideEdge' } }],
    bounds: { x: 0, z: 5, r: 34 },
  },
  falls: {
    id: 'falls', danger: 4, name: 'The white falls', note: 'three prisoners, and nobody to hear them', map: [182, 101], scene: gorge,
    enemies: ['spearman', 'swordsman', 'swordsman', 'spearman', 'kharga', 'brute', 'swordsman', 'swordsman', 'spearman', 'swordsman', 'brute', 'archer', 'archer', 'thrower'],
    camps: [
      { title: 'The first cage', who: [{ enemy: 0, x: -7.4, z: 8.8, heading: 0.4 }, { enemy: 1, x: -9.4, z: 3.6, heading: 1, walk: [[-9.4, 3.6], [-6.4, 0.4]] }], line: 'You there! Prisoners go on the left!', farewell: 'Stay where you are, grandmother. I have the pin.' },
      { title: 'The cook fire', who: [{ enemy: 2, x: 9.2, z: -3.4, heading: -1.2 }, { enemy: 3, x: 10.4, z: -9.6, heading: -0.7 }], line: 'Did you hear something? I never hear anything here.', farewell: 'The soup is still warm.' },
      { title: 'Kharga, the Headsman', gives: 'great', boss: true, key: 'bronzeKey', who: [{ enemy: 4, x: -9.4, z: -15.4, heading: 0.5 }, { enemy: 5, x: -7.6, z: -18.6, heading: 0.2 }, { enemy: 6, x: -11.4, z: -13, heading: 0.9, walk: [[-11.4, -13], [-8.8, -9.4]] }], line: 'The small one bites. I kept her for last.', last: 'That was a clean cut. Who taught you?', farewell: 'I bite too.' },
      { title: 'The mill guard', tower: true, who: [{ enemy: 7, ...on(TOWERS.falls, 0, -1.1, 0.9, 0.2) }], line: 'Speak up! The water!', farewell: 'He never heard the door.' },
      { title: 'The grain floor', tower: true, who: [{ enemy: 8, ...on(TOWERS.falls, 1, -0.5, -1.9, 0) }, { enemy: 9, ...on(TOWERS.falls, 1, 1.5, 1.7, 0.5) }], line: 'The window! Who left the window?', farewell: 'Somebody always does.' },
      { title: 'The big one upstairs', tower: true, who: [{ enemy: 10, ...on(TOWERS.falls, 2, 0.2, -0.6, 0) }], line: 'Stairs. They made me climb stairs.', farewell: 'He could have stayed down.' },
      { title: 'Bows over the gorge', needs: 'bow', who: [{ enemy: 11, ...up('falls', 0) }, { enemy: 12, ...up('falls', 1) }, { enemy: 13, x: -10.6, z: -20.6, heading: 0.4 }], line: 'Nobody hears a string beside the water!', farewell: 'I saw it instead.' },
    ],
    exits: [{ to: 'river', x: -8.4, z: 28.6, heading: Math.PI }],
    finds: [{ what: 'salve', x: 12.6, z: -13.6 }, { what: 'riceBall', x: 9.8, z: 6.8 }, { what: 'gourd', x: -14.2, z: -14.6 }],
    people: [
      {
        who: 'sada', name: 'Sada', x: CAGES[0][0], z: CAGES[0][1], heading: 1.4, gift: 'riceBall', held: { work: 0, pose: 'staff', to: [-8.4, 6.2] },
        talk: [
          { when: (f) => f.lit, lines: [['Sada', 'I have seen that fire twice now. The first time I was as tall as Mio.']] },
          { passing: true, when: (f) => !(f.worked('falls', 1) && f.worked('falls', 2) && f.bossDown('falls')), lines: [['Sada', 'You took your time.'], ['Toma', 'I am sorry, grandmother.'], ['Sada', (f) => `Do not be sorry, be quick. ${f.worked('falls', 1) ? (f.worked('falls', 2) ? 'We are all out, but the headsman still stands between us and the road.' : 'The girl is still up by the falls.') : f.worked('falls', 2) ? 'Jiro is still over the water.' : 'Jiro is over the water, and the girl is up by the falls.'}`]] },
          { lines: [['Sada', 'All three of us. Good. Now listen. I saw the man who shows them our paths.'], ['Toma', 'Who is he?'], ['Sada', 'He wears your armour. They call him captain.'], ['Toma', 'Kuga Masanari. He gave me the order to stay at the fire.'], ['Sada', 'He keeps the bamboo grove, below your beacon. But the road goes through the old fort, and there is another in that gate, as wide as the gate.']] },
        ],
      },
      {
        who: 'jiro', name: 'Jiro', x: CAGES[1][0], z: CAGES[1][1], heading: -1.4, gift: 'gourd', held: { work: 1, pose: 'plain', to: [9.6, -6.2] },
        talk: [
          { when: (f) => f.lit, lines: [['Jiro', 'I have a boat again. It is not mine. Nobody has complained.']] },
          { lines: [['Jiro', 'They wanted somebody who knows the currents. I told them all the wrong ones.'], ['Toma', 'And they believed you?'], ['Jiro', 'Two ships did. I am going to Kiku. I can row.']] },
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
    works: CAGES.map(([x, z, turn], i) => ({ kind: 'free' as const, x, z, turn, reach: 2.6, text: 'open the cage', line: ['Slowly. It is over.', 'Can you stand?', 'You can keep the bird.'][i]!, own: true as const })),
    towers: [TOWERS.falls],
    chests: [{ x: -12, z: -23, turn: 0.4, rarity: 'common' }, { x: 12, z: -24, turn: -0.4, rarity: 'fine' }, { ...top(TOWERS.falls, 1.9, 3.1), rarity: 'rare', prize: { charm: 'gullFeather' } }],
    bounds: { x: 0, z: -1, r: 33 },
  },
  cave: {
    id: 'cave', danger: 3, name: 'The drowned cave', note: 'the roof fell in long ago, and the Heron moved in', map: [24, 45], scene: cave,
    enemies: ['swordsman', 'spearman', 'swordsman', 'veteran', 'yesui', 'archer', 'archer'],
    camps: [
      { title: 'The smugglers', who: [{ enemy: 0, x: 0.2, z: 8.4, heading: 0.2, walk: [[0.2, 8.4], [2.2, 13.4]] }, { enemy: 1, x: -4.6, z: 5.8, heading: 0.4 }], line: 'Toll. One arm, or both your swords.', farewell: 'I only had one sword.' },
      { title: 'The counting table', who: [{ enemy: 2, x: -10.8, z: -4, heading: 1 }, { enemy: 3, x: -11.8, z: -9.4, heading: 0.6 }], line: 'He walked in. Past her. Nobody walks in past her!', farewell: 'She let me. She was curious.' },
      { title: 'Yesui, the Heron', key: 'bronzeKey', boss: true, after: 1, who: [{ enemy: 4, x: -1.6, z: -10, heading: 0.2 }], line: 'Four ships tried this channel. Count the masts under the water.', aside: 'Let the men earn their rice first.', last: 'You did not stand still. They all stand still, in the end.', farewell: 'The channel is open.' },
      { title: 'Bows over the water', needs: 'bow', who: [{ enemy: 5, ...up('cave', 0) }, { enemy: 6, x: -15.6, z: -16.2, heading: 0.8 }], line: 'She taught us. Now watch what she taught us.', farewell: 'She did not teach them to run.' },
    ],
    exits: [{ to: 'harbour', x: Math.sin(29 * 0.16) * 2.6, z: 29, heading: Math.PI }, { to: 'shallows', x: -30.5, z: -16.5, heading: E }],
    finds: [{ what: 'riceBall', x: -11.6, z: 5.4 }, { what: 'gourd', x: 3.6, z: -10.4 }, { what: 'smoke', x: -6.6, z: -17 }],
    people: [
      {
        who: 'nagi', name: 'Nagi', x: DIVER[0], z: DIVER[1], heading: 1.3, gift: 'gourd', held: { work: 0, pose: 'folded', to: [-10.2, -3.6] },
        talk: [
          { when: (f) => f.lit, lines: [['Nagi', 'You can see it from under the water. I looked.']] },
          { lines: [['Nagi', 'I dived under her boats for nine days. She always knew where I would come up.'], ['Toma', 'She will not look for you now.'], ['Nagi', 'Then the boats can come round. I will show them the channel.'], ['Nagi', 'You want the man with the spear. The back way out of here ends in the shallows, right behind him.']] },
        ],
      },
    ],
    works: [{ kind: 'free', x: DIVER[0], z: DIVER[1], turn: DIVER[2], reach: 2.6, text: 'open the cage', line: 'The tide is out. Come.' }],
    chests: [{ x: -16.4, z: 0.2, turn: 1.4, rarity: 'common' }, { x: 3.4, z: -17.2, turn: -0.3, rarity: 'fine' }, { x: -20.4, z: -14.8, turn: 0.2, rarity: 'rare', prize: { charm: 'heronFeather' } }],
    bounds: { x: 0, z: 0, r: 36 },
  },
  fort: {
    id: 'fort', danger: 4, name: 'The broken fort', note: 'taken three times, and nobody ever mended it', map: [231, 84], scene: fort,
    enemies: ['veteran', 'spearman', 'swordsman', 'brute', 'qadan', 'swordsman', 'spearman', 'veteran', 'archer', 'marksman', 'thrower'],
    camps: [
      { title: 'The gate guard', who: [{ enemy: 0, x: -12, z: 7.4, heading: -1.4 }, { enemy: 1, x: -11.4, z: 4.2, heading: -1.2 }], line: 'The gate is closed!', farewell: 'What gate?' },
      { title: 'The men at the thrower', who: [{ enemy: 2, x: -3, z: -7.6, heading: 0.6 }, { enemy: 3, x: -9.6, z: -5.6, heading: 0.9 }], line: 'We could throw you from here to your beacon.', farewell: 'So that is what they are for.' },
      { title: 'Qadan the Wall', boss: true, after: 1, who: [{ enemy: 4, x: 5, z: 0.4, heading: -E }], line: 'I took this door off by myself. Knock.', aside: 'The others first. I am a wall. I have time.', last: 'Finally. It was heavy.', farewell: 'The road is open. It only needed one gate less.' },
      { title: 'The powder room', tower: true, who: [{ enemy: 5, ...on(TOWERS.fort, 0, 0.6, 0.4, 0.2) }], line: 'No fire in here! Are you mad?', farewell: 'I left the fire outside.' },
      { title: 'The sleepers', key: 'bronzeKey', tower: true, who: [{ enemy: 6, ...on(TOWERS.fort, 1, -0.5, -1.9, 0) }], line: 'Is it my watch?', farewell: 'It was.' },
      { title: 'The highest wall', tower: true, who: [{ enemy: 7, ...on(TOWERS.fort, 2, -1.2, 0.6, 0.4) }], line: 'From here you see your beacon. We measured the distance.', farewell: 'Measure again.' },
      { title: 'Bows on the wall', needs: 'bow', who: [{ enemy: 8, ...up('fort', 0) }, { enemy: 9, x: 11, z: 3.4, heading: -1.4 }, { enemy: 10, x: 10.4, z: -6.4, heading: -1.2 }], line: 'There, in the gate! Loose!', farewell: 'Good stone. It stopped most of them.' },
    ],
    exits: [{ to: 'river', x: -28, z: 10.4, heading: E }, { to: 'bamboo', x: 28.5, z: -4.2, heading: -E }],
    finds: [{ what: 'salve', x: 11.4, z: 5.8 }, { what: 'riceBall', x: -7, z: 10.6 }, { what: 'gourd', x: 8.4, z: -11.6 }],
    people: [
      {
        who: 'gonza', name: 'Gonza', since: (f) => THROWERS.every((_, i) => f.worked('fort', i)), x: 1.4, z: 6.4, heading: -2.6, gift: 'riceBall', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Gonza', 'A good fire. Dry stone under it, I hope. Wet stone cracks.']] },
          { lines: [['Gonza', 'My grandfather built this wall. I mended it twice. He took the door off in one morning.'], ['Toma', 'And the stone throwers?'], ['Gonza', 'They are aimed at your hill. If the beacon ever burned, they were to knock it down from here.'], ['Toma', 'They throw nothing now.'], ['Gonza', 'The grove begins behind the east gate. Somebody sweeps the path there. I never liked that.']] },
        ],
      },
    ],
    works: THROWERS.map(([x, z], i) => ({ kind: 'burn' as const, x, z, reach: 3.8, text: 'burn the thrower', line: ['That one will not reach the hill.', 'Nor that one.'][i]!, early: 'Not with his men still standing round it.' })),
    towers: [TOWERS.fort],
    chests: [{ x: -13, z: 12.8, turn: 2.2, rarity: 'common' }, { x: 13, z: -5.2, turn: -1.5, rarity: 'fine' }, { ...top(TOWERS.fort, 1.9, 3.1), rarity: 'rare', prize: { charm: 'gateNail' } }],
    bounds: { x: 0, z: 0, r: 35 },
  },
  horde: {
    id: 'horde', danger: 5, name: 'The camp of nine tails', note: 'a hundred riders, and one man who carries their banner', map: [268, 19], scene: horde,
    enemies: ['veteran', 'spearman', 'swordsman', 'veteran', 'brute', 'swordsman', 'bayan', 'swordsman', 'archer', 'marksman', 'archer'],
    camps: [
      { title: 'The night guard', who: [{ enemy: 0, x: -1.8, z: 12.8, heading: 0.2 }, { enemy: 1, x: 2, z: 13.2, heading: -0.2, walk: [[2, 13.2], [5.4, 9.6]] }], line: 'Who walks at night, on his own feet?', farewell: 'I had a horse once. He was cleverer than I am.' },
      { title: 'The saddle watch', who: [{ enemy: 2, x: -10.6, z: 5.4, heading: 1 }, { enemy: 3, x: -14.4, z: 4.4, heading: 0.8 }], line: 'Away from the saddles! Those are older than you!', farewell: 'Then they burn well.' },
      { title: 'The men at the fire', who: [{ enemy: 4, x: 9.2, z: -0.8, heading: 0.4 }, { enemy: 5, x: 5.4, z: -4.2, heading: 0.8 }], line: 'He comes to our fire! Give him the hot end of it!', farewell: 'It was warm. I thank you.' },
      { title: 'Bayan, who carries the Standard', key: 'goldKey', boss: true, after: 2, who: [{ enemy: 6, x: 0, z: -8.4, heading: 0 }, { enemy: 7, x: -3, z: -10, heading: 0.2 }], line: 'Where this banner stands, the ground is ours. Look where it stands.', aside: 'Show me first that you can fight on foot.', last: 'Do not... let it fall in the mud.', farewell: 'I leaned it against a tent.' },
      { title: 'The riders\' bows', needs: 'bow', who: [{ enemy: 8, ...up('horde', 0) }, { enemy: 9, x: -7, z: -12.4, heading: 0.4 }, { enemy: 10, x: 11, z: -8, heading: -0.4 }], line: 'We hit geese from the saddle. You are slower than geese.', farewell: 'Geese do not shoot back.' },
    ],
    exits: [{ to: 'beacon', x: 0, z: 29, heading: Math.PI }, { to: 'cape', x: -18.6, z: -22.4, heading: 0.69 }],
    finds: [{ what: 'salve', x: -11.8, z: 11.2 }, { what: 'riceBall', x: 13, z: -0.6 }, { what: 'gourd', x: 9.8, z: -13.2 }],
    people: [
      {
        who: 'dol', name: 'Dol', since: (f) => TACK.every((_, i) => f.worked('horde', i)), x: -17.4, z: 10, heading: 1.4, gift: 'salve', after: true,
        talk: [
          { when: (f) => f.lit, lines: [['Dol', 'The horses looked at it all night. They were not afraid at all.']] },
          { lines: [['Dol', 'I only feed the horses! They took me along with the horses!'], ['Toma', 'Where are they?'], ['Dol', 'Down at the stream. Without saddles nobody rides them. They never liked anybody here but me.'], ['Dol', 'So nobody rides up your hill tonight. Only the Noyan is left, on his cape. He does not need a horse. He waits.']] },
        ],
      },
    ],
    works: TACK.map(([x, z], i) => ({ kind: 'burn' as const, x, z, reach: 3, text: 'burn the saddles', line: ['A hundred men on foot.', 'Walking is good for the thoughts.', 'That was the last of them.'][i]!, early: 'Quietly first. Then loud.' })),
    chests: [{ x: -14.8, z: 12.8, turn: 1.6, rarity: 'common' }, { x: 21, z: 1, turn: -1.6, rarity: 'fine' }, { x: 5.8, z: -21.6, turn: -0.7, rarity: 'relic', prize: { charm: 'nineTails' } }],
    bounds: { x: 0, z: 0, r: 35 },
  },
};
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[];
export const START: PlaceId = 'yard';
export const BOSSES = PLACE_IDS.filter((p) => PLACES[p].boss);

/** Every path once, for drawing the map. */
export const PATHS: readonly (readonly [PlaceId, PlaceId])[] = PLACE_IDS.flatMap((a) => PLACES[a].exits.filter((e) => a < e.to).map((e) => [a, e.to] as const));

/** He has come to the end of a road, or has run past it on open ground. */
export const passed = (e: Exit, m: { x: number; z: number }): boolean => {
  const [dx, dz] = [m.x - e.x, m.z - e.z];
  if (Math.hypot(dx, dz) < 1.9) return true;
  const [s, c] = [Math.sin(e.heading), Math.cos(e.heading)];
  return dx * s + dz * c < 0.4 && Math.abs(dx * c - dz * s) < 4.6;
};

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
/** How far inside the end of a road its barrier stands. */
const BLOCK = 1.7;
export function stage(place: Place, o: { lit?: boolean; from?: PlaceId | null; done?: readonly number[]; shut?: readonly PlaceId[]; round?: number } = {}): SceneDef {
  const dress = DRESSING[place.id];
  const bare = place.scene();
  // Springs belong to the island, not to the first pictures of a place.
  const spring = dress?.spring ? well(dress.spring, bare) : null;
  const wet = spring ? { ...bare, terrain: spring.terrain, water: spring.water } : bare;
  const towers = place.towers ?? [];
  const perches = CLIMBS[place.id];
  const base = towers.length ? { ...wet, terrain: { ...wet.terrain, height: level(towers, wet.terrain.height), splat: trodden(towers, wet.terrain.splat) } } : wet;
  const at = entrance(place, o.from ?? null);
  const lights = dress?.fires || towers.length ? (h: (x: number, z: number) => number) => [...(dress?.fires?.(h) ?? []), ...towers.flatMap((t) => lamps(t, h))] : null;
  const burning = (h: (x: number, z: number) => number) => [...(base.fires?.(h) ?? []), ...(lights?.(h) ?? [])];
  const room = [...(dress?.room ?? []), ...towers.map((t) => [t.x, t.z, t.half * 1.42 + 2] as const), ...roomFor(perches)];
  const { trees } = base;
  let stakes: ReturnType<typeof boundary> = [];
  return {
    ...base,
    title: place.name,
    ...(place.works ? { works: place.works.map((w, i) => ({ kind: w.kind, x: w.x, z: w.z, turn: w.turn ?? 0, done: !!o.done?.includes(i) })) } : {}),
    gates: place.exits.filter((e) => o.shut?.includes(e.to)).map((e) => ({ x: e.x + Math.sin(e.heading) * BLOCK, z: e.z + Math.cos(e.heading) * BLOCK, turn: e.heading })),
    ...(base.water && place.tide ? { water: { ...base.water, tide: place.tide } } : {}),
    ...(place.fire ? { igniteAt: o.lit ? 0 : Infinity } : {}),
    ...(trees && room.length ? { trees: { ...trees, spots: (h, rng) => trees.spots(h, rng).filter((t) => !room.some(([x, z, r]) => Math.hypot(t.x - x, t.z - z) < r)) } } : {}),
    ...(dress ? { flora: { patches: dress.flora, bounds: place.bounds }, life: dress.life, wheels: dress.wheels, falls: [...(dress.falls ?? []), ...(spring?.falls ?? [])] } : {}),
    ...(lights ? { fires: burning } : {}),
    cloth: (b, h) => {
      base.cloth?.(b, h);
      dress?.cloth?.(b, h, new Rng(base.seed + 511));
      edgeRope(b, stakes);
    },
    ...(dress?.props || towers.length || perches ? { things: (b, h, _, solids) => {
      spring?.props(b, h, new Rng(base.seed + 419), solids);
      dress?.props?.(b, h, new Rng(base.seed + 313), solids);
      for (const t of towers) furnish(b, solids, t, h, new Rng(base.seed + 911));
      if (perches) climbs(b, solids, perches, h, new Rng(base.seed + 1201));
      // Nobody stands or fights in the middle of a fire.
      for (const f of burning(h)) {
        const y = h(f.x, f.z);
        if (f.work === undefined && f.y - y < 0.35 && !solids.covers(f.x, f.z, y, 0)) solids.add({ kind: 'round', x: f.x, z: f.z, r: f.radius + 0.12, y0: y - 0.5, y1: y + 0.6, thin: true });
      }
    } } : {}),
    ...(towers.length ? { towers } : {}),
    props: (b, h, rng, solids) => {
      base.props?.(b, h, rng, solids);
      for (const t of towers) tower(b, solids, t, h, new Rng(base.seed + 701));
      for (const e of place.exits) {
        const [x, z] = [e.x + Math.cos(e.heading) * 1.9, e.z - Math.sin(e.heading) * 1.9];
        signpost(b, solids, x, h(x, z), z, e.heading + Math.PI);
      }
      const sea = base.water?.level ?? -Infinity;
      const { bounds: o } = place;
      stakes = boundary(b, h, o, new Rng(base.seed + 1409), (x, z) => {
        const y = h(x, z);
        // Nobody drives stakes into deep water, up a cliff, across a road or through a wall.
        const steep = Math.hypot(h(x + 0.5, z) - h(x - 0.5, z), h(x, z + 0.5) - h(x, z - 0.5));
        return y < sea - 0.7 || steep > 1.05 || place.exits.some((e) => Math.hypot(e.x - x, e.z - z) < 4.2) || solids.covers(x, z, y + 0.5, 0.3);
      });
    },
    actors: [
      { who: 'toma', ...at },
      ...place.enemies.map((who, i) => {
        const post = place.camps.flatMap((c) => c.who).find((w) => w.enemy === i)!;
        return { who, x: post.x, z: post.z, heading: post.heading ?? 0, ...(post.up !== undefined ? { up: post.up } : {}) };
      }),
      ...place.people.map((p) => ({ who: p.who, x: p.x, z: p.z, heading: p.heading })),
    ],
    fight: { camps: place.camps, inTurn: place.inTurn ?? false, delay: place.inTurn ? 420 : 200, danger: place.danger + ROUND_DANGER * (o.round ?? 0) },
  };
}
