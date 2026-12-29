/** What is written while the beacon burns. Seconds since it caught, and rows from the top. */
export interface FinalLine {
  from: number;
  to: number;
  row: number;
  text: (boats: number) => string;
  color?: 'paper' | 'gold' | 'dim';
  size?: 1 | 2 | 3;
}
const say = (from: number, to: number, who: string, text: (boats: number) => string): FinalLine[] => [
  { from, to, row: 97, text: () => who, color: 'gold' },
  { from, to, row: 100, text },
];
export const FINAL: readonly FinalLine[] = [
  ...say(4, 9, 'Toma', () => 'Eight nights late.'),
  ...say(10.5, 16, 'Kiku', () => 'Look, over the water. Iki has lit theirs.'),
  ...say(17.5, 22.5, 'Toma', () => 'How many boats are out?'),
  ...say(23.5, 29, 'Kiku', (n) => `${n}. I counted twice. The small one has a dog in it.`),
  { from: 32, to: 48, row: 42, text: () => 'Iki fell on 13 November 1274.', size: 3 },
  { from: 37, to: 48, row: 50, text: (n) => `${n} boats were already gone.`, color: 'gold', size: 3 },
  { from: 50, to: 57, row: 44, text: () => 'THE LAST BEACON', color: 'gold', size: 3 },
  { from: 52, to: 57, row: 50, text: () => 'the paths stay open for as long as he wants to walk them', color: 'dim' },
];
