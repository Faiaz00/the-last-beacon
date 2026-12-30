import type { Emblem } from './emblems';

/** What a key does: the keys as they are drawn, the same on a gamepad, a picture and a word or two. */
export interface Help { keys: readonly string[]; pad: string; sign: Emblem; what: string }

/** Three columns: getting about, fighting, everything else. */
export const HELP: readonly (readonly Help[])[] = [
  [
    { keys: ['W', 'A', 'S', 'D'], pad: 'left stick', sign: 'next', what: 'move' },
    { keys: ['mouse', '<', '>'], pad: 'right stick', sign: 'mark', what: 'look' },
    { keys: ['Shift'], pad: 'L3', sign: 'breath', what: 'run' },
    { keys: ['Space'], pad: 'A', sign: 'rise', what: 'jump' },
    { keys: ['Q'], pad: 'LT', sign: 'vanishStep', what: 'dash' },
    { keys: ['C'], pad: 'hold B', sign: 'shadow', what: 'creep' },
    { keys: ['E'], pad: 'B', sign: 'climb', what: 'climb, use' },
  ],
  [
    { keys: ['left', 'J'], pad: 'X', sign: 'sword', what: 'attack' },
    { keys: ['F'], pad: 'Y', sign: 'strike', what: 'heavy' },
    { keys: ['right', 'K'], pad: 'LB', sign: 'guard', what: 'block, parry' },
    { keys: ['L', 'T'], pad: 'R3, flick', sign: 'foes', what: 'watch one' },
    { keys: ['Z', 'X', 'V'], pad: 'RB + X Y B', sign: 'threeGeese', what: 'skills' },
    { keys: ['G'], pad: 'RB + pad', sign: 'crossingCut', what: 'guard' },
    { keys: ['1', '2', '3', '4'], pad: 'pad', sign: 'daggers', what: 'weapon' },
  ],
  [
    { keys: ['Tab'], pad: 'RT', sign: 'eightWinds', what: 'wheel' },
    { keys: ['R'], pad: 'RB + A', sign: 'riceBall', what: 'eat, heal' },
    { keys: ['B'], pad: 'pad down', sign: 'smoke', what: 'smoke' },
    { keys: ['M'], pad: 'View', sign: 'mark', what: 'map' },
    { keys: ['I'], pad: 'Start', sign: 'bag', what: 'bag' },
    { keys: ['U'], pad: 'Start', sign: 'armour', what: 'upgrades' },
    { keys: ['Esc'], pad: 'Start', sign: 'clock', what: 'pause' },
    { keys: ['N'], pad: '', sign: 'loud', what: 'sound' },
  ],
];
