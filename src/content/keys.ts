/** What every key does: keyboard and mouse, gamepad, meaning. */
export const HELP: readonly (readonly [string, string, string])[] = [
  ['mouse, arrows', 'right stick', 'look around, no button needed'], ['W A S D', 'left stick', 'move'], ['Shift', 'L3', 'run, costs breath'], ['Space', 'A', 'jump'], ['Q', 'LT', 'dash, twice to roll'],
  ['left, J', 'X', 'attack. with the bow: hold to pull'], ['F', 'Y', 'heavy attack, hold to charge'], ['right or K, tap', 'LB, tap', 'parry, just as he strikes'], ['right or K, hold', 'LB, hold', 'block. with the bow: aim'],
  ['mouse wheel', 'pad', 'next or last weapon'], ['1 2 3 4, Tab', 'pad, RT', 'choose a weapon, weapon wheel'], ['G', 'RB + pad', 'high, middle or low guard'], ['middle or L, T', 'R3, flick', 'lock on, next enemy'], ['Z X V', 'RB + XYB', 'skills, cost resolve'],
  ['R', 'RB + A', 'eat or heal'], ['C', 'hold B', 'crouch and creep'], ['E', 'B', 'climb, take, speak, call out'], ['I, U', 'Start, bag', 'bag, upgrades'], ['M', 'View', 'map'], ['Esc', 'Start', 'pause, settings, how to play'], ['N', '', 'sound on or off'],
];
