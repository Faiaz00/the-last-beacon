import type { Action } from '../content/controls';
import type { Command, Mover } from '../actors/mover';

/** Scripted movement, used by the turntable and by the tests. Times are frames. */
export interface Act {
  name: string;
  frames: number;
  /** Only for people who carry a sword at the hip. */
  sword?: boolean;
  /** Body-relative wishes for this frame. */
  play(f: number, m: Mover): { ahead?: number; left?: number; run?: boolean; block?: boolean; lock?: boolean; turn?: number; press?: Action };
}

const once = (f: number, at: number, a: Action): { press?: Action } => (f === at ? { press: a } : {});

export const ACTS: Act[] = [
  { name: 'stand', frames: 240, play: () => ({}) },
  { name: 'walk', frames: 300, play: () => ({ ahead: 1, turn: 0.5 }) },
  { name: 'run', frames: 300, play: () => ({ ahead: 1, run: true, turn: 0.9 }) },
  { name: 'start and stop', frames: 300, play: (f) => ({ ahead: f % 100 < 50 ? 1 : 0, run: f > 150 }) },
  { name: 'turn on the spot', frames: 300, play: (f) => ({ ahead: f % 75 < 5 ? -0.3 : 0 }) },
  { name: 'sharp turns', frames: 300, play: (f) => ({ ahead: 1, run: true, turn: f % 60 < 8 ? 14 : 0 }) },
  { name: 'crouch and creep', frames: 300, play: (f) => ({ ahead: f > 60 && f < 230 ? 1 : 0, turn: 0.4, ...once(f, 10, 'crouch'), ...once(f, 260, 'crouch') }) },
  { name: 'jump', frames: 200, play: (f) => ({ ahead: 1, run: true, ...(f % 70 === 40 ? { press: 'jump' as const } : {}) }) },
  { name: 'jump on the spot', frames: 160, play: (f) => ({ ahead: f > 80 ? 1 : 0, ...(f % 80 === 20 ? { press: 'jump' as const } : {}) }) },
  { name: 'dodge eight ways', frames: 480, play: (f) => { const a = (Math.floor(f / 60) * Math.PI) / 4; const on = f % 60 > 14 && f % 60 < 24; return { lock: true, ahead: on ? Math.cos(a) : 0, left: on ? Math.sin(a) : 0, ...(f % 60 === 20 ? { press: 'dodge' as const } : {}) }; } },
  { name: 'dodge into roll', frames: 260, play: (f) => ({ ahead: f % 130 > 14 && f % 130 < 60 ? 1 : 0, ...(f % 130 === 20 || f % 130 === 38 ? { press: 'dodge' as const } : {}) }) },
  { name: 'draw and sheathe', frames: 260, sword: true, play: (f) => ({ ...once(f, 20, 'weapon1'), ...once(f, 130, 'weapon1') }) },
  { name: 'three guards', frames: 330, sword: true, play: (f) => ({ lock: true, ...once(f, 5, 'light'), ...once(f, 80, 'guardTurn'), ...once(f, 150, 'guardTurn'), ...once(f, 210, 'guardTurn'), ...once(f, 270, 'guardTurn') }) },
  { name: 'circle in guard', frames: 360, sword: true, play: (f) => ({ lock: true, left: f % 180 < 90 ? 1 : -1, ahead: f > 180 ? 0.6 : 0, ...once(f, 5, 'light') }) },
  { name: 'block', frames: 200, sword: true, play: (f) => ({ lock: true, block: f > 40 && f < 150, ahead: f > 80 && f < 130 ? -1 : 0, ...once(f, 5, 'light') }) },
  { name: 'run with the blade out', frames: 260, sword: true, play: (f) => ({ ahead: f > 40 ? 1 : 0, run: f > 100, turn: 0.6, ...once(f, 5, 'light') }) },
];

/** Turns body-relative wishes into a world command for this frame. */
export function actCommand(act: Act, f: number, m: Mover, dt: number, state: { heading: number }): Command {
  const w = act.play(f, m);
  state.heading += (w.turn ?? 0) * dt;
  const a = state.heading;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const z = w.ahead ?? 0;
  const x = w.left ?? 0;
  let press = w.press;
  return {
    x: x * c + z * s, z: -x * s + z * c, run: w.run ?? false, block: w.block ?? false,
    face: w.lock ? { x: m.x + s * 4, z: m.z + c * 4 } : null,
    take: (action) => {
      if (press !== action) return false;
      press = undefined;
      return true;
    },
  };
}
