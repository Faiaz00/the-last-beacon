import * as THREE from 'three';

export const TEXT_COLORS = {
  paper: 0,
  dim: 1,
  gold: 2,
  red: 3,
  blue: 4,
  yellow: 5,
  scarlet: 6,
  green: 7,
  violet: 8,
  teal: 9,
  orange: 10,
  steel: 11,
} as const;

/** Authored characters that override the picture: HUD, dialogue and menus. */
export class TextGrid {
  readonly texture: THREE.DataTexture;
  readonly palette = [
    new THREE.Vector3(0.93, 0.9, 0.82),
    new THREE.Vector3(0.6, 0.58, 0.54),
    new THREE.Vector3(1.0, 0.8, 0.36),
    new THREE.Vector3(0.95, 0.32, 0.24),
    new THREE.Vector3(0.55, 0.72, 0.95),
    new THREE.Vector3(1.0, 0.92, 0.1),
    new THREE.Vector3(1.0, 0.13, 0.08),
    new THREE.Vector3(0.5, 0.86, 0.48),
    new THREE.Vector3(0.76, 0.6, 1.0),
    new THREE.Vector3(0.24, 0.86, 0.8),
    new THREE.Vector3(1.0, 0.56, 0.2),
    new THREE.Vector3(0.8, 0.88, 1.0),
  ];
  private readonly data: Uint8Array<ArrayBuffer>;

  constructor(readonly cols: number, readonly rows: number) {
    this.data = new Uint8Array(cols * rows * 4);
    this.texture = new THREE.DataTexture(this.data, cols, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
  }

  clear(): void {
    this.data.fill(0);
    this.texture.needsUpdate = true;
  }

  /** One cell, for pictures drawn with letters. The caller writes the whole grid. */
  put(col: number, row: number, ch: string, color: keyof typeof TEXT_COLORS, shade: number): void {
    const o = ((this.rows - 1 - row) * this.cols + col) * 4;
    this.data[o] = ch.charCodeAt(0) - 32;
    this.data[o + 1] = TEXT_COLORS[color];
    this.data[o + 2] = 16;
    this.data[o + 3] = Math.round(shade * 255);
    this.texture.needsUpdate = true;
  }

  /** Rows count from the top. Size 2 spreads each character over 2 x 2 cells. shade 0 to 1 darkens behind the text. */
  write(col: number, row: number, text: string, color: keyof typeof TEXT_COLORS = 'paper', size: 1 | 2 | 3 = 2, shade = 0.72): void {
    [col, row] = [Math.round(col), Math.round(row)];
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) - 32;
      if (code < 0 || code > 94) continue;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const cx = col + i * size + x;
          const cy = this.rows - 1 - (row + y);
          if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) continue;
          const o = (cy * this.cols + cx) * 4;
          this.data[o] = code;
          this.data[o + 1] = TEXT_COLORS[color];
          this.data[o + 2] = (size << 4) | ((size - 1 - y) << 2) | x;
          this.data[o + 3] = Math.max(1, Math.round(shade * 255));
        }
      }
    }
    this.texture.needsUpdate = true;
  }
}
