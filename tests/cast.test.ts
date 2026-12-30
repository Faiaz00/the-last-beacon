import { ARMS } from '../src/content/weapons';
import { describe, expect, it } from 'vitest';
import { Figure } from '../src/actors/actor';
import { CAPTAINS } from '../src/actors/captains';
import { CAST, type Who } from '../src/actors/cast';
import { Ribbons } from '../src/actors/ribbons';
import { Bone } from '../src/actors/skeleton';
import { TOP } from '../src/content/gear';
import { buildNoise } from '../src/core/noise';
import { ACTS, actCommand } from '../src/debug/acts';
import { likeness, silhouette } from '../src/debug/silhouette';
import { Solids } from '../src/world/solids';
import { Wind } from '../src/world/wind';

const everyone = Object.keys(CAST) as Who[];
const people: Who[] = ['toma', 'ise', 'seoyun', 'kiku', 'masanari', 'arslan', 'naidan', 'veteran', ...(Object.keys(CAPTAINS) as Who[])];

describe('the cast', () => {
  it('stays inside the triangle budget', () => {
    for (const who of everyone) {
      const n = CAST[who].build().geometry.index!.count / 3;
      if (import.meta.env.VITE_DIAG) console.log(who, n);
      expect(n, who).toBeGreaterThan(3000);
      expect(n, who).toBeLessThan(people.includes(who) ? 19000 : 17000);
    }
    // Every step of his armour adds something to him.
    let last = 0;
    for (let worn = 0; worn <= TOP; worn++) {
      const n = CAST.toma.build(worn).geometry.index!.count / 3;
      if (import.meta.env.VITE_DIAG) console.log('toma', worn, n);
      expect(n).toBeGreaterThan(last);
      expect(n).toBeLessThan(23000);
      last = n;
    }
    // With all seven weapons on him.
    const full = CAST.toma.build(TOP, ARMS).geometry.index!.count / 3;
    if (import.meta.env.VITE_DIAG) console.log('toma, everything', full);
    expect(full).toBeLessThan(28000);
  });

  it('nobody can be mistaken for anybody else as a flat shape 20 rows tall', () => {
    const wind = new Wind(buildNoise(1274), 0.4, 0.7);
    const views = [0, 0.7].map((turn) => everyone.map((w) => silhouette(w, turn, wind)));
    const pairs: [number, string][] = [];
    everyone.forEach((a, i) => everyone.forEach((b, j) => {
      if (j > i) pairs.push([Math.min(...views.map((v) => likeness(v[i]!, v[j]!))), `${a} and ${b}`]);
    }));
    pairs.sort((x, y) => y[0] - x[0]);
    if (import.meta.env.VITE_DIAG) console.log(pairs.slice(0, 14).map(([k, n]) => `${k.toFixed(2)} ${n}`).join('\n'));
    expect(pairs[0]![0], pairs[0]![1]).toBeLessThan(0.75);
  });

  it('loose cloth never tears off or blows through the body', () => {
    const wind = new Wind(buildNoise(1274), 0.4, 1.2);
    for (const who of everyone) {
      const { ribbons: defs, manner } = CAST[who].build();
      for (const act of ACTS.filter((a) => ['run', 'jump', 'sharp turns', 'dodge into roll'].includes(a.name))) {
        const fig = new Figure({ ...manner }, new Solids({ height: () => 0 }), () => -1e4);
        fig.mover.place(0, 0, 0);
        const cloth = new Ribbons(defs, fig.skeleton, wind, manner.scale);
        const state = { heading: 0 };
        for (let f = 0; f < act.frames; f++) {
          wind.step(1 / 60);
          const m = fig.mover;
          fig.command = actCommand(act, f, m, 1 / 60, state);
          fig.move(1 / 60, f / 60, 0.5);
          cloth.step(1 / 60, f / 60, { x: m.x, z: m.z, ground: m.y, low: m.mode === 'roll' || m.crouched });
          expect(cloth.stretch(), `${who}, ${act.name}, frame ${f}: torn`).toBeLessThan(1.1);
          if (m.mode === 'roll') continue;
          defs.forEach((d, i) => {
            if (d.bone !== Bone.hips) return;
            const [root, ...rest] = cloth.points(i);
            const [x, z] = [root!.x - m.x, root!.z - m.z];
            const l = Math.hypot(x, z);
            for (const p of rest) expect(((p.x - root!.x) * x + (p.z - root!.z) * z) / l, `${who}, ${act.name}, frame ${f}: through the body`).toBeGreaterThan(-0.12);
          });
        }
      }
    }
  });
});
