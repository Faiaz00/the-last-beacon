import type { TextGrid } from './textgrid';

/** Slow water of letters behind every page. `calm` keeps it down where symbols lie on it. */
export function paper(text: TextGrid, t: number, shade = 0.96, calm = false): void {
  for (let y = 0; y < text.rows; y++) {
    for (let x = 0; x < text.cols; x++) {
      const w = Math.sin(x * 0.045 + 1.4 * Math.sin(y * 0.08 + t * 0.21) - t * 0.42) + 0.7 * Math.sin(y * 0.17 - x * 0.021 + t * 0.33);
      const edge = Math.abs(w - 1.15) < 0.05;
      text.put(x, y, edge ? (calm ? '.' : '-') : w > 1.42 && (x + y * 3) % 7 === 0 ? '.' : ' ', edge && !calm ? 'blue' : 'dim', shade);
    }
  }
}
