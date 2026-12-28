import { BUFFER_FRAMES, KEYS, LOOK, PAD, type Action } from '../content/controls';

/** Remembers presses for a few frames, so pressing slightly early still counts. */
export class PressBuffer {
  private readonly left = new Map<Action, number>();

  press(a: Action): void {
    this.left.set(a, BUFFER_FRAMES);
  }

  /** True once per press. */
  take(a: Action): boolean {
    return this.left.delete(a);
  }

  waiting(a: Action): boolean {
    return this.left.has(a);
  }

  tick(): void {
    for (const [a, n] of this.left) {
      if (n <= 1) this.left.delete(a);
      else this.left.set(a, n - 1);
    }
  }

  clear(): void {
    this.left.clear();
  }
}

/** Keyboard, mouse and gamepad as named actions. */
export class Input {
  readonly presses = new PressBuffer();
  bindings: Record<Action, readonly string[]> = { ...KEYS };
  /** Left stick or keys: right and forward, length up to 1. */
  readonly move = { x: 0, y: 0 };
  /** Look movement in radians since last read. */
  private readonly turned = { x: 0, y: 0 };
  private readonly down = new Set<string>();
  private readonly padDown = new Set<Action>();
  private padHeld = 0;
  private padMove = { x: 0, y: 0 };
  private flicked = false;
  /** The last device used, so prompts can match it. */
  device: 'keys' | 'pad' = 'keys';

  constructor(private readonly canvas: HTMLCanvasElement) {
    const press = (code: string): void => {
      this.device = 'keys';
      for (const [action, codes] of Object.entries(this.bindings)) if (codes.includes(code)) this.presses.press(action as Action);
    };
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      canvas.focus();
      if (!this.locked) {
        // The first click only takes hold of the mouse.
        this.capture();
        return;
      }
      this.down.add(`Mouse${e.button}`);
      press(`Mouse${e.button}`);
    });
    addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.turned.x += e.movementX * LOOK.mouse;
      this.turned.y += e.movementY * LOOK.mouse;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) >= 4) press(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      press(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.release());
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) this.release();
    });
  }

  /** Holding the mouse was refused, so it steers without being held. */
  private loose = false;

  get locked(): boolean {
    return this.loose || document.pointerLockElement === this.canvas;
  }

  private capture(): void {
    // Browsers may refuse, for example right after Esc. The next click tries again, and a second refusal means never.
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {
      this.loose = ++this.refused > 1;
    });
  }
  private refused = 0;

  private release(): void {
    this.down.clear();
    this.presses.clear();
  }

  held(a: Action): boolean {
    return this.padDown.has(a) || this.bindings[a].some((c) => this.down.has(c));
  }

  /** Once per simulation step. */
  poll(dt: number): void {
    this.presses.tick();
    this.readPad(dt);
    const on = (a: Action): number => (this.bindings[a].some((c) => this.down.has(c)) ? 1 : 0);
    let x = on('right') - on('left') + this.padMove.x;
    let y = on('forward') - on('back') + this.padMove.y;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    this.move.x = x;
    this.move.y = y;
  }

  takeLook(): { x: number; y: number } {
    const out = { ...this.turned };
    this.turned.x = this.turned.y = 0;
    return out;
  }

  private readPad(dt: number): void {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    this.padMove = { x: 0, y: 0 };
    if (!pad) {
      this.padDown.clear();
      return;
    }
    const stick = (i: number): { x: number; y: number } => {
      const x = pad.axes[i] ?? 0;
      const y = pad.axes[i + 1] ?? 0;
      const l = Math.hypot(x, y);
      if (l < LOOK.deadZone) return { x: 0, y: 0 };
      const k = Math.min(1, (l - LOOK.deadZone) / (0.95 - LOOK.deadZone)) / l;
      return { x: x * k, y: y * k };
    };
    const left = stick(0);
    const right = stick(2);
    this.padMove = { x: left.x, y: -left.y };
    if (left.x || left.y || right.x || right.y) this.device = 'pad';
    this.turned.x += right.x * Math.abs(right.x) * LOOK.stick * dt;
    this.turned.y += right.y * Math.abs(right.y) * LOOK.stick * 0.7 * dt;
    const flick = Math.abs(right.x) > 0.9;
    if (flick && !this.flicked) this.presses.press('nextTarget');
    this.flicked = flick;
    const isDown = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
    // B is a tap for interact and a hold for crouch.
    this.padHeld = isDown(1) && !isDown(5) ? this.padHeld + 1 : 0;
    for (const [name, bind] of Object.entries(PAD)) {
      const a = name as Action;
      let now = isDown(bind.button) && (bind.with === undefined || isDown(bind.with)) && (bind.without === undefined || !isDown(bind.without));
      if (a === 'crouch') now = this.padHeld >= LOOK.padHoldFrames;
      if (now && !this.padDown.has(a)) {
        this.presses.press(a);
        this.device = 'pad';
      }
      if (now) this.padDown.add(a);
      else this.padDown.delete(a);
    }
  }
}
