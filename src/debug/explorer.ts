import { clamp, damp } from '../core/math';
import type { OrbitCamera } from '../camera/orbit';
import type { TextGrid } from '../ui/textgrid';
import type { WeatherKind } from '../world/particles';
import type { World } from '../world/scene';

const WEATHERS: WeatherKind[] = ['clear', 'rain', 'snow'];

/** Lets a person look around a place: orbit, zoom, move the sun, change weather. */
export class Explorer {
  private readonly held = new Set<string>();
  private sun = { height: 0, azimuth: 0 };
  private weather = 0;
  private help = true;
  private drift = false;
  private dirty = true;
  private frames = 0;
  private spent = 0;
  private fps = 0;
  private world!: World;
  private view!: OrbitCamera;

  constructor(canvas: HTMLCanvasElement, private readonly text: TextGrid, private readonly places: string[], private readonly go: (place: number) => void) {
    let last: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      last = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.focus();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!last) return;
      this.view.turn(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    });
    const stop = (): void => void (last = null);
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.view.zoom(e.deltaY);
    }, { passive: false });
    addEventListener('blur', () => this.held.clear());
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.held.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
  }

  attach(world: World, view: OrbitCamera, place: number): void {
    this.world = world;
    this.view = view;
    this.sun = { ...world.sun };
    this.weather = WEATHERS.indexOf(world.def.weather ?? 'clear');
    this.place = place;
    this.dirty = true;
  }
  private place = 0;

  private press(code: string): void {
    const digit = code.startsWith('Digit') ? Number(code.slice(5)) - 1 : -1;
    if (digit >= 0 && digit < this.places.length) this.go(digit);
    else if (code === 'KeyR') {
      this.weather = (this.weather + 1) % WEATHERS.length;
      this.world.weather.set(WEATHERS[this.weather]!);
    } else if (code === 'KeyF') this.world.burning = !this.world.burning;
    else if (code === 'KeyT') this.sun = { ...this.world.def.sun };
    else if (code === 'KeyC') this.drift = !this.drift;
    else if (code === 'KeyH') this.help = !this.help;
    else return;
    this.dirty = true;
  }

  update(dt: number): void {
    const on = (code: string): number => (this.held.has(code) ? 1 : 0);
    this.sun.azimuth += (on('ArrowRight') - on('ArrowLeft')) * 45 * dt;
    this.sun.height = clamp(this.sun.height + (on('ArrowUp') - on('ArrowDown')) * 22 * dt, -12, 80);
    const { sun } = this.world;
    sun.azimuth = damp(sun.azimuth, this.sun.azimuth, 5, dt);
    sun.height = damp(sun.height, this.sun.height, 5, dt);
    if (this.drift) this.view.yaw += 0.22 * dt;

    this.frames++;
    this.spent += dt;
    if (this.spent >= 0.5) {
      const fps = Math.round(this.frames / this.spent);
      this.frames = this.spent = 0;
      if (fps !== this.fps && this.help) this.dirty = true;
      this.fps = fps;
    }
    if (this.dirty) this.draw();
  }

  private draw(): void {
    this.dirty = false;
    const { text } = this;
    text.clear();
    if (!this.help) return;
    const line = (row: number, keys: string, what: string): void => {
      text.write(4, row, ` ${keys.padEnd(12)}`, 'gold');
      text.write(4 + 26, row, `${what} `);
    };
    text.write(4, 3, ` ${this.world.def.title} `, 'paper');
    line(6, 'drag', 'look around');
    line(8, 'wheel', 'closer, farther');
    line(10, 'left right', 'turn the sun');
    line(12, 'up down', 'raise, lower the sun');
    line(14, 'T', 'sun back to start');
    line(16, 'R', `weather: ${WEATHERS[this.weather]}`);
    let row = 18;
    if (this.world.hasFire) line(row, 'F', this.world.burning ? 'put out the fire' : 'light the fire'), (row += 2);
    line(row, 'C', this.drift ? 'stop circling' : 'circle slowly');
    line(row + 2, 'H', 'hide this');
    this.places.forEach((name, i) => line(row + 5 + i * 2, String(i + 1), i === this.place ? `${name} <` : name));
    text.write(text.cols - 20, 3, ` ${String(this.fps).padStart(3)} fps `, 'dim');
  }
}
