import { RARITIES } from '../src/content/chests';
import { MAX_ACTORS } from '../src/render/globals';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/actors/cast';
import { KINDS } from '../src/content/fighters';
import { BOSSES, entrance, passed, PLACE_IDS, PLACES, START, stage, type PlaceId } from '../src/content/places';
import { Rng } from '../src/core/rng';
import { MeshBuilder } from '../src/actors/builder';
import { Pack } from '../src/combat/pack';
import { Journey, type Store } from '../src/game/journey';
import { MOVE } from '../src/content/movement';
import { Solids } from '../src/world/solids';

const memory = (first?: string): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>(first === undefined ? [] : [['the-last-beacon', first]]);
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

/** Walks over a coarse grid of the place the way feet could, and says how near it gets to each spot. */
function walk(id: PlaceId) {
  const place = PLACES[id];
  const def = stage(place);
  const height = def.terrain.height;
  const solids = new Solids({ height } as never);
  def.props?.(new MeshBuilder(), height, new Rng(def.seed), solids);
  def.things?.(new MeshBuilder(), height, new Rng(def.seed), solids);
  const cell = 0.7;
  const { x: cx, z: cz, r } = place.bounds;
  const n = Math.ceil(r / cell);
  const seen = new Set<string>();
  const at = entrance(place, place.exits[0]!.to);
  const queue: [number, number][] = [[Math.round((at.x - cx) / cell), Math.round((at.z - cz) / cell)]];
  const spots: [number, number][] = [];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    const key = `${i},${j}`;
    if (seen.has(key) || Math.hypot(i, j) > n) continue;
    seen.add(key);
    const [x, z] = [cx + i * cell, cz + j * cell];
    spots.push([x, z]);
    const h = height(x, z);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [nx, nz] = [x + a * cell, z + b * cell];
      const up = (height(nx, nz) - h) / cell;
      if (up > Math.tan(Math.acos(MOVE.steep))) continue;
      if (solids.clear(x, h + 0.9, z, nx, height(nx, nz) + 0.9, nz, 0.2) < 0.98) continue;
      queue.push([i + a, j + b]);
    }
  }
  return {
    near: (x: number, z: number): number => Math.min(...spots.map(([a, b]) => Math.hypot(a - x, b - z))),
    /** Of eight steps around a spot, how many have nothing standing on them. */
    free: (x: number, z: number): number => Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).filter((a) => {
      const [px, pz] = [x + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2];
      return !solids.covers(px, pz, height(px, pz), 0.15);
    }).length,
  };
}

describe('the island', () => {
  it('has paths that lead both ways, and all of it can be reached', () => {
    for (const id of PLACE_IDS) for (const e of PLACES[id].exits) expect(PLACES[e.to].exits.some((b) => b.to === id), `${e.to} back to ${id}`).toBe(true);
    const seen = new Set<PlaceId>();
    const go = (p: PlaceId): void => {
      if (seen.has(p)) return;
      seen.add(p);
      PLACES[p].exits.forEach((e) => go(e.to));
    };
    go(START);
    expect(seen.size).toBe(PLACE_IDS.length);
    expect(BOSSES).toHaveLength(3);
  });

  it.each(PLACE_IDS)('%s: everybody can be reached on foot, and so can everything else', (id) => {
    const place = PLACES[id];
    const { near, free } = walk(id);
    for (const e of place.exits) {
      const start = entrance(place, e.to);
      const spots = [...place.camps.flatMap((c) => c.who), ...place.chests ?? [], ...place.finds ?? [], ...place.people ?? [], ...place.works ?? []];
      for (const s of [start, ...spots]) expect(place.exits.some((o) => passed(o, s)), `${s.x}, ${s.z} lies beyond a way out`).toBe(false);
      expect(near(e.x, e.z), `path to ${e.to}`).toBeLessThan(1.2);
      expect(Math.hypot(e.x - place.bounds.x, e.z - place.bounds.z), `path to ${e.to} is inside`).toBeLessThan(place.bounds.r);
    }
    for (const c of place.camps) for (const w of c.who) if (w.up === undefined) expect(near(w.x, w.z), `${c.title} ${w.enemy}`).toBeLessThan(1.2);
    for (const p of place.people) expect(near(p.x, p.z), p.name).toBeLessThan(1.2);
    for (const w of place.works ?? []) expect(near(w.x, w.z), `${w.text} at ${w.x}, ${w.z}`).toBeLessThan(w.reach - 0.8);
    for (const f of place.finds) if (f.up === undefined) {
      expect(near(f.x, f.z), `${f.what} at ${f.x}, ${f.z}`).toBeLessThan(1.2);
      expect(free(f.x, f.z), `room around ${f.what} at ${f.x}, ${f.z}`).toBeGreaterThanOrEqual(4);
    }
  });

  it.each(PLACE_IDS)('%s: its chests stand where hands can reach them', (id) => {
    const place = PLACES[id];
    const { near, free } = walk(id);
    for (const c of place.chests ?? []) {
      const at = `${c.rarity} at ${c.x}, ${c.z}`;
      expect(Math.hypot(c.x - place.bounds.x, c.z - place.bounds.z), at).toBeLessThan(place.bounds.r - 1);
      if (c.up !== undefined) continue;
      expect(near(c.x, c.z), at).toBeLessThan(1.4);
      expect(free(c.x, c.z), `room around ${at}`).toBeGreaterThanOrEqual(5);
    }
  });

  it('hides as many keys as there are locks, and nothing twice', () => {
    const chests = PLACE_IDS.flatMap((id) => PLACES[id].chests ?? []);
    const keys = [...PLACE_IDS.flatMap((id) => PLACES[id].camps.flatMap((c) => c.key ?? [])), ...PLACE_IDS.flatMap((id) => PLACES[id].finds.map((f) => f.what))];
    for (const key of ['bronzeKey', 'goldKey'] as const) expect(keys.filter((k) => k === key).length, key).toBeGreaterThanOrEqual(chests.filter((c) => RARITIES[c.rarity].key === key).length);
    const prizes = chests.flatMap((c) => (c.prize ? JSON.stringify(c.prize) : []));
    expect(new Set(prizes).size).toBe(prizes.length);
    for (const c of chests) expect(!!c.prize).toBe(!!RARITIES[c.rarity].key);
  });

  it('has a fighter for every enemy, nobody twice, and room when he comes in', () => {
    for (const id of PLACE_IDS) {
      const place = PLACES[id];
      const used = place.camps.flatMap((c) => c.who.map((w) => w.enemy)).sort((a, b) => a - b);
      expect([...new Set(used)], id).toEqual(place.enemies.map((_, i) => i));
      for (const w of place.enemies) expect(w in KINDS, w).toBe(true);
      for (const p of place.people) expect(p.who in CAST && p.talk.some((t) => !t.when)).toBe(true);
      expect(stage(place).actors.length).toBeLessThanOrEqual(MAX_ACTORS);
      for (const e of place.exits) {
        const at = entrance(place, e.to);
        for (const c of place.camps) for (const w of c.who) if (!place.inTurn) expect(Math.hypot(w.x - at.x, w.z - at.z), `${id} from ${e.to}: ${c.title}`).toBeGreaterThan(7.5);
      }
    }
  });
});

describe('the journey', () => {
  it('remembers everything', () => {
    const store = memory();
    const a = new Journey(store);
    a.at = 'river';
    a.from = 'yard';
    a.visited.add('river');
    a.clear('yard', 0);
    a.clear('yard', 2);
    a.taken.add('yard:1');
    a.health = 41;
    a.darken(12);
    a.bag = { items: { riceBall: 3 }, charms: ['mending'], item: 'riceBall', arms: 'daggers' };
    a.save();
    const b = new Journey(store);
    expect([b.at, b.from, b.health, b.shadow, b.arms]).toEqual(['river', 'yard', 41, 32, 'daggers']);
    expect([...b.cleared.get('yard')!]).toEqual([0, 2]);
    expect(b.pack().items.riceBall).toBe(3);
    expect(b.pack().charms.has('mending')).toBe(true);
    expect(b.taken.has('yard:1')).toBe(true);
  });

  it('remembers coins, upgrades and the mark on the map, and reads saves from before there were any', () => {
    const store = memory();
    const a = new Journey(store);
    const pack = a.pack();
    pack.coins = 130;
    expect(pack.improve('guard')).toBe(true);
    expect(pack.improve('guard')).toBe(true);
    expect(pack.improve('sword')).toBe(false);
    pack.coins = 9;
    expect([pack.buy('riceBall'), pack.buy('riceBall'), pack.coins]).toEqual([true, false, 1]);
    a.bag = pack.data('sword');
    a.ping = 'cape';
    a.save();
    const b = new Journey(store);
    expect([b.pack().coins, b.pack().gear.guard, b.pack().gear.sword, b.ping]).toEqual([1, 2, 0, 'cape']);
    const old = new Journey(memory('{"v":1,"at":"river","visited":["yard"],"cleared":{},"taken":[],"bag":{"items":{"gourd":2},"charms":[],"item":"gourd","arms":"sword"}}'));
    expect([old.at, old.ping, old.pack().coins, old.pack().gear.armour, old.pack().items.gourd]).toEqual(['river', null, 0, 0, 2]);
    const odd = new Journey(memory('{"v":1,"ping":"moon","bag":{"coins":-4,"gear":{"sword":99,"armour":"x"}}}'));
    expect([odd.ping, odd.pack().coins, odd.pack().gear.sword, odd.pack().gear.armour]).toEqual([null, 0, 4, 0]);
  });

  it('finds a way from every place to every other', () => {
    const j = new Journey(null);
    for (const a of PLACE_IDS) for (const b of PLACE_IDS) {
      const way = j.way(a, b);
      expect(way.at(-1) ?? a).toBe(b);
      way.reduce((p, q) => { expect(PLACES[p].exits.some((e) => e.to === q)).toBe(true); return q; }, a);
    }
  });

  it('can be walked once more: the story begins again, what he owns stays, and it is remembered', () => {
    const store = memory();
    const j = new Journey(store);
    j.bag = { ...new Pack().data('daggers'), coins: 77 };
    for (const p of PLACE_IDS) PLACES[p].camps.forEach((_, i) => j.clear(p, i));
    for (const t of ['met:tatsu', 'did:wood', 'did:spark', 'did:parry']) j.taken.add(t);
    j.lit = true;
    j.renew();
    const again = new Journey(store);
    for (const k of [j, again]) {
      expect([k.at, k.lit, k.round, k.beaten('yard'), k.bosses, k.bag?.coins]).toEqual(['yard', false, 1, false, 0, 77]);
      expect([...k.taken]).toEqual(['did:parry']);
      expect([...k.visited]).toEqual(['yard']);
    }
    expect(stage(PLACES.yard, { round: 1 }).fight!.danger).toBeGreaterThan(PLACES.yard.danger);
  });
  it('somebody comes back to a quiet place, but never a captain, and never to the beacon', () => {
    const j = new Journey(null);
    expect(j.patrol('village')).toBeNull();
    for (const p of PLACE_IDS) PLACES[p].camps.forEach((_, i) => j.clear(p, i));
    for (j.visits = 0; j.visits < 6; j.visits++) for (const p of PLACE_IDS) {
      const c = j.patrol(p);
      if (c !== null) expect(PLACES[p].camps[c]!.boss).toBeFalsy();
    }
    expect([j.patrol('shallows'), j.patrol('beacon')]).toEqual([null, null]);
    expect(j.patrol('village')).not.toBeNull();
  });

  it('survives broken, foreign and missing memory', () => {
    for (const bad of ['', '{', 'null', '[]', '{"v":2}', '{"v":1,"at":"moon","cleared":{"yard":[99,"x"]},"health":"many","visited":3,"bag":{"items":null}}']) {
      const j = new Journey(memory(bad));
      expect(j.at).toBe('yard');
      expect(j.health).toBe(100);
      expect(j.cleared.size).toBe(0);
      expect(() => j.pack()).not.toThrow();
    }
    const shut: Store = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } };
    expect(() => new Journey(shut).save()).not.toThrow();
  });

  it('counts bosses and boats', () => {
    const j = new Journey(null);
    expect([j.bosses, j.boats]).toEqual([0, 12]);
    for (const p of PLACE_IDS) PLACES[p].camps.forEach((_, i) => j.clear(p, i));
    for (const p of PLACE_IDS) for (const o of PLACES[p].people) j.taken.add(`met:${o.who}`);
    expect([j.bosses, j.boats]).toEqual([3, 60]);
  });
});
