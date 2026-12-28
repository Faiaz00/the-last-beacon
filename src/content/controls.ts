export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'run' | 'crouch' | 'dodge' | 'interact'
  | 'light' | 'block' | 'lock' | 'nextTarget' | 'weapon1' | 'guardUp' | 'guardDown'
  | 'guardHigh' | 'guardMiddle' | 'guardLow';

/** Keyboard codes, mouse buttons (Mouse0 left, Mouse1 middle, Mouse2 right) and wheel turns. */
export const KEYS: Record<Action, readonly string[]> = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'], dodge: ['Space'], interact: ['KeyE'],
  light: ['Mouse0'], block: ['Mouse2'], lock: ['Mouse1'], nextTarget: ['Tab'], weapon1: ['Digit1'],
  guardUp: ['WheelUp'], guardDown: ['WheelDown'], guardHigh: [], guardMiddle: [], guardLow: [],
};

/** Standard gamepad button numbers. `with` must be held as well; `without` must not be. */
export interface PadBind { button: number; with?: number; without?: number }
export const PAD: Partial<Record<Action, PadBind>> = {
  dodge: { button: 0, without: 5 }, interact: { button: 1, without: 5 }, crouch: { button: 1, without: 5 }, light: { button: 2, without: 5 }, block: { button: 4 },
  run: { button: 10 }, lock: { button: 11 }, weapon1: { button: 12, without: 5 },
  guardHigh: { button: 12, with: 5 }, guardMiddle: { button: 14, with: 5 }, guardLow: { button: 15, with: 5 },
};

export const LOOK = { mouse: 0.0024, stick: 2.9, deadZone: 0.16, padHoldFrames: 18 } as const;
/** A press stays waiting for this many frames until something can use it. */
export const BUFFER_FRAMES = 8;
