import type { TEXT_COLORS, TextGrid } from './textgrid';

/** Great letters built from small ones: every word is drawn once with the game's own font and read back as cells. */
const known = new Map<string, { w: number; h: number; on: Uint8Array }>();

function shape(words: string, h: number): { w: number; h: number; on: Uint8Array } {
  const key = `${words}:${h}`;
  const old = known.get(key);
  if (old) return old;
  const px = Math.round(h * 1.36);
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const font = `700 ${px}px "JetBrains Mono"`;
  g.font = font;
  // Cells are half as tall again as they are wide.
  const w = Math.ceil(g.measureText(words).width * 1.5);
  c.width = w;
  c.height = h;
  g.font = font;
  g.scale(1.5, 1);
  g.textBaseline = 'alphabetic';
  g.fillText(words, 0, h - 0.5);
  // Heavier than the font itself, so the strokes hold a body of letters.
  g.lineWidth = px * 0.075;
  g.lineJoin = 'round';
  g.strokeText(words, 0, h - 0.5);
  const data = g.getImageData(0, 0, w, h).data;
  const on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) on[i] = data[i * 4 + 3]! > 110 ? 1 : 0;
  const made = { w, h, on };
  known.set(key, made);
  return made;
}

/** Writes a word `h` rows high. Heat climbs through it, as if something behind it were burning. */
export function banner(text: TextGrid, col: number, row: number, words: string, h: number, t: number, inks: readonly [keyof typeof TEXT_COLORS, keyof typeof TEXT_COLORS] = ['gold', 'red']): number {
  const { w, on } = shape(words, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on[y * w + x]) continue;
      const heat = Math.sin(x * 0.09 + Math.sin(y * 0.5 - t * 2.1) + t * 0.7) + (y / h) * 1.5;
      const edge = !on[y * w + x - 1] || !on[y * w + x + 1];
      text.write(col + x, row + y, edge ? '|' : heat > 1.7 ? '%' : heat > 0.7 ? '#' : '=', heat > 1.85 ? inks[1] : inks[0], 1, 0.95);
    }
  }
  return w;
}
