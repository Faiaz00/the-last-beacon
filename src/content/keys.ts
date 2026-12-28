/** What every key does: keyboard and mouse, gamepad, meaning. */
export const HELP: readonly (readonly [string, string, string])[] = [
  ['mouse', 'right stick', 'look around, no button needed'], ['W A S D', 'left stick', 'move'], ['Shift', 'L3', 'run, costs breath'], ['Space', 'A', 'jump'], ['Q', 'LT', 'dash, twice to roll'],
  ['left mouse', 'X', 'attack'], ['F', 'Y', 'heavy attack, hold to charge'], ['right, tap', 'LB, tap', 'parry just as he strikes: hurts him'], ['right, hold', 'LB, hold', 'shield, breaks if hit too often'],
  ['mouse wheel', 'RB + pad', 'sword guard'], ['middle, T', 'R3, flick', 'lock on, next enemy'], ['1 2 3, Tab', 'pad, RT', 'weapons, weapon wheel'], ['Z X V', 'RB + XYB', 'skills, cost resolve'],
  ['R', 'RB + A', 'eat or heal'], ['C', 'hold B', 'crouch and creep'], ['E', 'B', 'climb, take, speak, call out'], ['I', 'Start', 'bag and upgrades'], ['M', 'View', 'map'], ['N', '', 'sound on or off'],
];
