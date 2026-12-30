export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'run' | 'crouch' | 'jump' | 'dodge' | 'interact'
  | 'light' | 'heavy' | 'block' | 'lock' | 'nextTarget' | 'weapon1' | 'weapon2' | 'weapon3' | 'weapon4' | 'weapon5' | 'weapon6' | 'weapon7' | 'wheel' | 'map' | 'guardTurn' | 'nextWeapon' | 'lastWeapon'
  | 'lookLeft' | 'lookRight' | 'lookUp' | 'lookDown'
  | 'guardHigh' | 'guardMiddle' | 'guardLow' | 'skill1' | 'skill2' | 'skill3' | 'heal' | 'smoke' | 'bag' | 'upgrades' | 'menu';

/** Keyboard codes, mouse buttons (Mouse0 left, Mouse1 middle, Mouse2 right) and wheel turns. */
export const KEYS: Record<Action, readonly string[]> = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  lookLeft: ['ArrowLeft'], lookRight: ['ArrowRight'], lookUp: ['ArrowUp'], lookDown: ['ArrowDown'],
  run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'], jump: ['Space'], dodge: ['KeyQ'], interact: ['KeyE'],
  light: ['Mouse0', 'KeyJ'], heavy: ['KeyF'], block: ['Mouse2', 'KeyK'], lock: ['Mouse1', 'KeyL'], nextTarget: ['KeyT'], weapon1: ['Digit1'], weapon2: ['Digit2'], weapon3: ['Digit3'], weapon4: ['Digit4'], weapon5: ['Digit5'], weapon6: ['Digit6'], weapon7: ['Digit7'], wheel: ['Tab'], map: ['KeyM'],
  guardTurn: ['KeyG'], nextWeapon: ['WheelDown'], lastWeapon: ['WheelUp'], guardHigh: [], guardMiddle: [], guardLow: [],
  skill1: ['KeyZ'], skill2: ['KeyX'], skill3: ['KeyV'], heal: ['KeyR'], smoke: ['KeyB'], bag: ['KeyI'], upgrades: ['KeyU'], menu: ['Escape'],
};

/** Standard gamepad button numbers. `with` must be held as well; `without` must not be. */
export interface PadBind { button: number; with?: number; without?: number }
export const PAD: Partial<Record<Action, PadBind>> = {
  jump: { button: 0, without: 5 }, dodge: { button: 6 }, interact: { button: 1, without: 5 }, crouch: { button: 1, without: 5 }, light: { button: 2, without: 5 }, heavy: { button: 3, without: 5 }, block: { button: 4 },
  run: { button: 10 }, lock: { button: 11 }, lastWeapon: { button: 14, without: 5 }, nextWeapon: { button: 15, without: 5 }, weapon1: { button: 12, without: 5 }, smoke: { button: 13 }, wheel: { button: 7 }, map: { button: 8 },
  guardHigh: { button: 12, with: 5 }, guardMiddle: { button: 14, with: 5 }, guardLow: { button: 15, with: 5 },
  skill1: { button: 2, with: 5 }, skill2: { button: 3, with: 5 }, skill3: { button: 1, with: 5 }, heal: { button: 0, with: 5 }, menu: { button: 9 },
};

export const LOOK = {
  mouse: 0.0024, stick: 2.9, deadZone: 0.16, padHoldFrames: 18,
  /** How fast the arrow keys turn the view. */
  keys: 2.3,
} as const;
/** A press stays waiting for this many frames until something can use it. */
export const BUFFER_FRAMES = 11;
/** A dash waits longer: it is what saves him, and the blade may still be falling. */
export const DASH_FRAMES = 18;
