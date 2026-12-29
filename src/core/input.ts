import { BUFFER_FRAMES, DASH_FRAMES, KEYS, LOOK, PAD, type Action } from '../content/controls';

/** Remembers presses for a few frames, so pressing slightly early still counts. */
export class PressBuffer {
  private readonly left = new Map<Action, number>();

  press(a: Action): void {
    this.left.set(a, a === 'dodge' ? DASH_FRAMES : BUFFER_FRAMES);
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

/** Which keys and buttons are down. A release can get lost: under Command, in another window, or between two fingers on a trackpad. So nothing is believed for longer than there is a sign of it. */
export class Held {
  private readonly down = new Set<string>();
  /** The last key that went down, while nothing else has happened since: the system repeats that one. */
  private last: { code: string; at: number; repeats: boolean } | null = null;

  press(code: string, now = 0): void {
    this.down.add(code);
    this.last = code.startsWith('Mouse') ? this.last : { code, at: now, repeats: false };
  }

  /** The system says again that this key is down. If its release was already believed, it is down after all. */
  again(code: string, now: number): void {
    this.down.add(code);
    if (this.last?.code === code) Object.assign(this.last, { at: now, repeats: true });
  }

  lift(code: string): void {
    this.down.delete(code);
    // While Command is down no other release is ever told.
    if (code.startsWith('Meta')) this.keys();
    if (!code.startsWith('Mouse')) this.last = null;
  }

  /** The buttons as the mouse itself reports them: 1 left, 2 right, 4 middle. */
  buttons(mask: number): void {
    for (const [code, bit] of [['Mouse0', 1], ['Mouse2', 2], ['Mouse1', 4]] as const) if (!(mask & bit)) this.down.delete(code);
  }

  /** A key that was repeated and then fell silent has been let go without a word. */
  tick(now: number): void {
    const { last } = this;
    if (!last?.repeats || now - last.at < SILENT) return;
    this.down.delete(last.code);
    this.last = null;
  }

  has(code: string): boolean {
    return this.down.has(code);
  }
  /** Forgets the keys and leaves the mouse. */
  keys(): void {
    for (const c of this.down) if (!c.startsWith('Mouse')) this.down.delete(c);
    this.last = null;
  }
  clear(): void {
    this.down.clear();
    this.last = null;
  }
}
/** The slowest repeat a system can be set to is about twice a second. */
const SILENT = 1500;

/** Keyboard, mouse and gamepad as named actions. */
export class Input {
  readonly presses = new PressBuffer();
  bindings: Record<Action, readonly string[]> = { ...KEYS };
  /** Left stick or keys: right and forward, length up to 1. */
  readonly move = { x: 0, y: 0 };
  /** Look movement in radians since last read. */
  private readonly turned = { x: 0, y: 0 };
  private readonly down = new Held();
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
  /** The browser said no to holding the mouse, so many times in a row. */
  private refused = 0;
  /** The pointer was let go by the browser, usually with Esc, or the keyboard went to another window. */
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
      this.down.press(`Mouse${e.button}`);
      press(`Mouse${e.button}`);
    });
    addEventListener('mouseup', (e) => {
      this.down.lift(`Mouse${e.button}`);
      this.down.buttons(e.buttons);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      // The mouse steers whether the browser lets the page hold it or not.
      const fresh = !this.locked && !this.pointer.inside;
      this.aim(e);
      this.down.buttons(e.buttons);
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
      // Command belongs to the system. Whatever is held now, its release will not be told.
      if (e.metaKey) return void this.down.keys();
      if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) {
        this.down.again(e.code, performance.now());
        return;
      }
      if (this.free) {
        this.device = 'keys';
        this.raw.push(e.code);
        // Held through the page and beyond it, it counts again when the page closes.
        this.down.press(e.code, performance.now());
        return;
      }
      if (e.code !== 'Escape' && performance.now() > this.rest) this.capture();
      this.down.press(e.code, performance.now());
      press(e.code);
    });
    addEventListener('keyup', (e) => this.down.lift(e.code));
    addEventListener('blur', () => this.away());
    document.documentElement.addEventListener('mouseleave', () => (this.pointer.inside = false));
    let since: number | null = null;
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) {
        this.refused = 0;
        return void (since = performance.now());
      }
      // A browser that refuses also reports a change. Only what was held can be let go.
      if (since === null) return;
      const brief = performance.now() - since < 300;
      since = null;
      this.release();
      if (this.free) return;
      this.rest = performance.now() + 1400;
      if (!brief) this.onLetGo();
    });
  }

  /** The keyboard went somewhere else. Nobody can steer him now, so the world waits. */
  private away(): void {
    this.attended = false;
    this.release();
    if (!this.free) this.onLetGo();
  }
  private attended = false;

  /** The mouse could be held and is not: a click takes it again. Where the browser never allows it, nobody is asked. */
  get loose(): boolean {
    return !this.locked && !this.free && this.device === 'keys' && this.refused < 3 && !!this.canvas.requestPointerLock;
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
    // What the fingers hold stays held, only nobody listens while the page is open.
    this.presses.clear();
    this.eyes.x = this.eyes.y = 0;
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

  /** Looking around with keys, for hands without a mouse. It sets in softly, so a tap is a small step. */
  private arrows(dt: number): void {
    const on = (a: Action): number => (!this.free && this.bindings[a].some((c) => this.down.has(c)) ? 1 : 0);
    const { eyes } = this;
    // It stops at once: a view that rolls on is a view out of control.
    const go = (now: number, want: number): number => (want ? now + (want - now) * Math.min(1, dt * 9) : now * Math.max(0, 1 - dt * 32));
    eyes.x = go(eyes.x, on('lookRight') - on('lookLeft'));
    eyes.y = go(eyes.y, on('lookDown') - on('lookUp'));
    if (Math.abs(eyes.x) + Math.abs(eyes.y) < 0.02) return;
    this.turned.x += eyes.x * LOOK.keys * dt;
    this.turned.y += eyes.y * LOOK.keys * 0.45 * dt;
  }
  private readonly eyes = { x: 0, y: 0 };

  private capture(): void {
    // Browsers may refuse, for example right after Esc. The mouse steers all the same, and the next press asks again.
    if (this.locked || !this.canvas.requestPointerLock) return;
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => this.refused++);
  }

  private release(): void {
    this.eyes.x = this.eyes.y = 0;
    this.down.clear();
    this.presses.clear();
  }

  held(a: Action): boolean {
    return !this.free && (this.padDown.has(a) || this.bindings[a].some((c) => this.down.has(c)));
  }

  /** Once per simulation step. */
  poll(dt: number): void {
    this.presses.tick();
    this.readPad(dt);
    // Some windows lose the keyboard without saying so.
    if (document.hasFocus()) this.attended = true;
    else if (this.attended) this.away();
    this.down.tick(performance.now());
    this.arrows(dt);
    const on = (a: Action): number => (!this.free && this.bindings[a].some((c) => this.down.has(c)) ? 1 : 0);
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
