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

  /** Where the pointer is, 0 to 1 from the top left, while it is not held. */
  readonly pointer = { x: 0.5, y: 0.5, inside: false };
  /** A page is open that wants the pointer free. */
  private free = false;
  /** Keys and clicks as they came, for pages. */
  private raw: string[] = [];
  /** Until when the mouse is left alone after it was let go with Esc. */
  private rest = 0;
  /** The pointer was let go by the browser, usually with Esc. */
  onLetGo: () => void = () => undefined;

  /** How fast looking around is, and whether up and down are swapped. */
  speed = 1;
  flip = false;
  /** When the wheel last moved, and when it last counted. */
  private readonly spun = { at: -1e4, counted: -1e4 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const press = (code: string): void => {
      this.device = 'keys';
      for (const [action, codes] of Object.entries(this.bindings)) if (codes.includes(code)) this.presses.press(action as Action);
    };
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      canvas.focus();
      this.aim(e);
      if (this.free) return void this.raw.push(`Mouse${e.button}`);
      this.capture();
      this.down.add(`Mouse${e.button}`);
      press(`Mouse${e.button}`);
    });
    addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      // The mouse steers whether the browser lets the page hold it or not.
      const fresh = !this.locked && !this.pointer.inside;
      this.aim(e);
      // Coming back into the window is not a turn of the head.
      if (this.free || fresh) return;
      this.device = 'keys';
      this.turned.x += e.movementX * LOOK.mouse;
      this.turned.y += e.movementY * LOOK.mouse;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      // With Shift held, which is how he runs, some systems turn the wheel sideways.
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!this.notch(delta)) return;
      const code = delta < 0 ? 'WheelUp' : 'WheelDown';
      if (this.free) this.raw.push(code);
      else press(code);
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      if (this.free) {
        this.device = 'keys';
        this.raw.push(e.code);
        return;
      }
      if (e.code !== 'Escape' && performance.now() > this.rest) this.capture();
      this.down.add(e.code);
      press(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.release());
    document.documentElement.addEventListener('mouseleave', () => (this.pointer.inside = false));
    let since = 0;
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) return void (since = performance.now());
      const brief = performance.now() - since < 300;
      this.release();
      if (this.free) return;
      this.rest = performance.now() + 1400;
      if (!brief) this.onLetGo();
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /** One turn of the wheel is one step, however many messages it sends. A trackpad that rolls on by itself is ignored. */
  private notch(delta: number): boolean {
    const { spun } = this;
    const now = performance.now();
    const rested = now - spun.at > 90;
    spun.at = now;
    if (Math.abs(delta) < 1 || now - spun.counted < (rested ? 90 : 320) || (!rested && Math.abs(delta) < 30)) return false;
    spun.counted = now;
    return true;
  }

  /** While a page is open the pointer belongs to it. */
  set page(on: boolean) {
    if (on === this.free) return;
    this.free = on;
    this.release();
    this.raw = [];
    if (on && this.locked) document.exitPointerLock();
    else if (!on) this.capture();
  }
  /** Everything typed and clicked since the last look. */
  typed(): string[] {
    return this.raw.splice(0);
  }

  private aim(e: MouseEvent): void {
    const r = this.canvas.getBoundingClientRect();
    Object.assign(this.pointer, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, inside: true });
  }

  /** Without hold of the mouse the view keeps turning while the pointer rests at the edge. */
  private edge(dt: number): void {
    const { x, y, inside } = this.pointer;
    if (!inside || this.locked || this.free || this.device !== 'keys') return;
    const pull = (v: number): number => Math.max(0, (v - (1 - LOOK.edge)) / LOOK.edge) - Math.max(0, (LOOK.edge - v) / LOOK.edge);
    this.turned.x += Math.max(-1, Math.min(1, pull(x))) * LOOK.edgeSpeed * dt;
    this.turned.y += Math.max(-1, Math.min(1, pull(y))) * LOOK.edgeSpeed * 0.35 * dt;
  }

  private capture(): void {
    // Browsers may refuse, for example right after Esc. The mouse steers all the same, and the next press asks again.
    if (this.locked || !this.canvas.requestPointerLock) return;
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => undefined);
  }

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
    this.edge(dt);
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
    const out = { x: this.turned.x * this.speed, y: this.turned.y * this.speed * (this.flip ? -1 : 1) };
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
