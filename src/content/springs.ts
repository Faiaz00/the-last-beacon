import type { MeshBuilder } from '../actors/builder';
import { lerp, nearestOnSegment, smooth } from '../core/math';
import type { Rng } from '../core/rng';
import type { FallDef } from '../world/falls';
import type { SceneDef } from '../world/scene';
import type { Solids } from '../world/solids';
import { riverAt, smoothRiver, type Obstacle, type RiverPoint, type WaterDef } from '../world/water';
import { bluff, cliff } from './details';
import { rock } from './kit';

type H = (x: number, z: number) => number;

/** A rock face with water coming down it, laid over a place that has none of its own. */
export interface Spring {
  /** Foot of the rock, and which way it looks: 0 is toward +z. */
  x: number;
  z: number;
  turn: number;
  /** Half its length, and its height. */
  half: number;
  rise: number;
  color: number;
  /** The water: where along the rock, half its width, its letters. */
  falls: readonly { at: number; half: number; count: number; top?: number }[];
  tint?: number;
  ledges?: readonly number[];
  /** Half the width of the pool, and where the water runs from there. Without it the water drops into what is there already. */
  pool?: number;
  brook?: readonly (readonly [x: number, z: number, half: number])[];
  /** Colours and speed of the brook, where the place has no water of its own to take them from. */
  water?: Pick<WaterDef, 'speed' | 'shallow' | 'deep' | 'streaks' | 'ripple'>;
  stones?: readonly (readonly [x: number, z: number, r: number])[];
  /** Feet have worn a way to it through these points, and other ways that need showing. */
  trail?: readonly (readonly [x: number, z: number])[];
  ways?: readonly (readonly (readonly [x: number, z: number])[])[];
  /** Pool this far below the ground it lies in. */
  sunk?: number;
}

const out = (s: Spring, along: number, away: number): [number, number] => {
  const [c, n] = [Math.cos(s.turn), Math.sin(s.turn)];
  return [s.x + c * along + n * away, s.z - n * along + c * away];
};

/** The land, water, rock and falls of a spring, worked out from the ground it stands on. */
export function well(s: Spring, scene: SceneDef): Pick<SceneDef, 'terrain' | 'water'> & { falls: FallDef[]; props: (b: MeshBuilder, h: H, rng: Rng, solids: Solids) => void } {
  const { height, splat } = scene.terrain;
  const sea = scene.water?.level;
  const pool = s.pool ?? 0;
  let path: RiverPoint[] | null = null;
  let foot = sea ?? 0;
  if (s.brook) {
    const [px, pz] = out(s, 0, pool);
    foot = height(px, pz) - (s.sunk ?? 0.4);
    const [ax, az] = out(s, 0, 0.2);
    const rough: RiverPoint[] = [{ x: ax, z: az, y: foot, w: pool }, { x: px, z: pz, y: foot, w: pool }];
    path = smoothRiver([...rough, ...s.brook.map(([x, z, w]) => ({ x, z, y: 0, w }))], 6);
    // Water only ever runs down, a hand below its banks, until it meets the sea.
    let y = foot;
    path.forEach((p, i) => {
      if (i > 8) y = Math.min(y - 0.004, height(p.x, p.z) - 0.38);
      p.y = y = Math.max(y, sea ?? -1e4);
    });
  }
  const land: H = (x, z) => {
    let h = height(x, z);
    let dry = 1;
    if (path) {
      const r = riverAt(path, x, z);
      const bank = r.d - r.w;
      if (bank < 4) {
        const shore = lerp(r.y + 0.3, h, smooth(0.15, 3.4, bank));
        // Where the ground is under water anyway, there is nothing to dig.
        h = sea !== undefined && r.y <= sea + 0.01 ? Math.min(h, shore) : lerp(r.y - 0.4, shore, smooth(-0.5, 0.3, bank));
        dry = smooth(0, 1, bank);
      }
    }
    return h + bluff(x, z, s.x, s.z, s.turn, s.half + 1.5, s.rise + 0.6, 30) * dry;
  };
  const stones: Obstacle[] = (s.stones ?? []).map(([x, z, r]) => ({ x, z, r }));
  const own = s.water ?? scene.water;
  return {
    terrain: {
      ...scene.terrain, height: land,
      splat: (x, z) => {
        let p = splat(x, z);
        const ways = [...(s.trail ? [s.trail] : []), ...(s.ways ?? [])];
        if (ways.length) {
          let d = Infinity;
          for (const w of ways) for (let i = 1; i < w.length; i++) d = Math.min(d, nearestOnSegment(x, z, ...w[i - 1]!, ...w[i]!).d);
          const worn = 1 - smooth(0.7, 1.7, d + 0.25 * Math.sin(x * 2.3) * Math.cos(z * 1.9));
          if (worn > 0) p = { grass: p.grass * (1 - worn), path: Math.max(p.path, worn), sand: p.sand * (1 - worn), tall: p.tall * (1 - worn) };
        }
        if (!path) return p;
        const r = riverAt(path, x, z);
        const g = 1 - smooth(0.25, 1.1, r.d - r.w + 0.3 * Math.sin(x * 3.1 + z * 2.3));
        return g <= 0 ? p : { grass: p.grass * (1 - g), path: p.path * (1 - g), sand: lerp(p.sand, 1, g), tall: p.tall * (1 - g) };
      },
    },
    ...(path && own ? { water: { ...own, level: sea, drift: scene.water?.drift, river: path, obstacles: stones } } : scene.water ? { water: scene.water } : {}),
    falls: s.falls.map((f) => {
      const [x, z] = out(s, f.at, 0.25);
      return { x, z, top: foot + s.rise - 1 + (f.top ?? 0), foot: foot + 0.05, half: f.half, turn: s.turn, count: f.count, color: s.tint, ledges: s.ledges };
    }),
    props: (b, h, rng, solids) => {
      const main = s.falls[0]!;
      cliff(b, solids, ...out(s, 0, -0.2), s.turn, s.half, foot, s.rise, { at: main.at, half: main.half }, rng, s.color);
      for (const o of stones) rock(b, o.x, riverAt(path!, o.x, o.z).y + o.r * 0.1, o.z, o.r, rng, s.color, 0.7, solids);
      // Pebbles and boulders along the banks.
      if (path) for (let i = 10; i < path.length; i += 2) {
        const p = path[i]!;
        const side = rng.next() < 0.5 ? -1 : 1;
        const q = path[Math.min(path.length - 1, i + 1)]!;
        const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const d = p.w + rng.range(0.1, 0.9);
        const [x, z, r] = [p.x - ((q.z - p.z) / l) * side * d, p.z + ((q.x - p.x) / l) * side * d, rng.range(0.1, 0.36)];
        rock(b, x, h(x, z) + r * 0.15, z, r, rng, s.color, 0.6);
      }
    },
  };
}
