/** Everything he can set to his liking. `most` makes a scale from `least` in steps of one, `names` a choice, neither a switch. */
interface Option {
  name: string;
  note: string;
  start: number;
  group: 'hands' | 'eyes' | 'ears';
  least?: number;
  most?: number;
  names?: readonly string[];
}

const option = <K extends string>(o: Record<K, Option>): Record<K, Option> => o;

export const OPTIONS = option({
  look: { group: 'hands', name: 'look speed', note: 'how far the view turns when the mouse or the right stick moves', start: 5, least: 1, most: 10 },
  flip: { group: 'hands', name: 'look up and down', note: 'which way the view goes when the mouse is pushed away', start: 0, names: ['normal', 'turned over'] },
  turn: { group: 'hands', name: 'block turns to enemies', note: 'the block faces whoever is about to strike. off: it faces where the camera looks', start: 1 },
  trial: { group: 'hands', name: 'fights', note: 'calm: blows hurt less and a parry may come earlier. fierce: they hit hard and wait for nobody', start: 1, names: ['calm', 'even', 'fierce'] },
  view: { group: 'eyes', name: 'camera', note: 'how far behind him the camera walks', start: 1, names: ['close', 'normal', 'far'] },
  shake: { group: 'eyes', name: 'camera shake', note: 'how strongly blows are felt in the picture', start: 10, least: 0, most: 10 },
  bright: { group: 'eyes', name: 'brightness', note: 'darker or lighter, the colours stay the same', start: 5, least: 1, most: 9 },
  words: { group: 'eyes', name: 'words', note: 'also writes what the symbols on screen mean', start: 0 },
  goals: { group: 'eyes', name: 'objectives', note: 'the next steps of the journey, at the top left', start: 1 },
  hints: { group: 'eyes', name: 'key hints', note: 'small pictures of keys: on the skills, and beside a mark until he knows it', start: 1 },
  sound: { group: 'ears', name: 'sound', note: 'everything at once. N does the same at any time', start: 1 },
  music: { group: 'ears', name: 'music', note: 'drums and flute', start: 7, least: 0, most: 10 },
  effects: { group: 'ears', name: 'steel and steps', note: 'blades, feet, voices and the pages of this menu', start: 9, least: 0, most: 10 },
  ambience: { group: 'ears', name: 'wind and sea', note: 'weather, water, fire and birds', start: 8, least: 0, most: 10 },
});
export type OptionName = keyof typeof OPTIONS;
export const OPTION_NAMES = Object.keys(OPTIONS) as OptionName[];

/** Distance of the camera for each choice. */
export const VIEW_REACH = [0.8, 1, 1.28] as const;
