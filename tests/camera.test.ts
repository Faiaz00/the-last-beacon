import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/camera/rig';
import { VIEWS } from '../src/content/camera';
import { Solids } from '../src/world/solids';

/** A house whose long wall stands right behind him, and a man in front of him. */
function scene(o: { post?: boolean; wall?: boolean; locked?: boolean; fighting?: boolean }) {
  const solids = new Solids({ height: () => 0 });
  if (o.wall) solids.add({ kind: 'box', x: 0, z: -2.6, turn: 0, hx: 4, hz: 2, y0: 0, y1: 3.2 });
  if (o.post) solids.add({ kind: 'round', x: 0.1, z: -1.4, r: 0.18, y0: 0, y1: 3 });
  const rig = new CameraRig(solids);
  const at = new THREE.Vector3(0, 0, 0);
  const foe = new THREE.Vector3(0, 0, 2);
  rig.mode = 'group';
  rig.crowd = 1;
  rig.fighting = o.fighting ?? true;
  rig.reset({ at, heading: 0, speed: 0 });
  let least = Infinity;
  for (let i = 0; i < 180; i++) {
    rig.update(1 / 60, { at, heading: 0, speed: 0 }, o.locked ? foe : null);
    least = Math.min(least, rig.camera.position.distanceTo(new THREE.Vector3(0, 1.2, 0)));
  }
  rig.camera.updateMatrixWorld();
  const seen = (v: THREE.Vector3): THREE.Vector3 => v.clone().project(rig.camera);
  return { rig, least, far: rig.camera.position.distanceTo(new THREE.Vector3(0, 1.2, 0)), chest: seen(new THREE.Vector3(0, 1.2, 0)), foe: seen(new THREE.Vector3(0, 1.2, 2)) };
}
const inside = (p: THREE.Vector3): boolean => Math.abs(p.x) < 0.85 && Math.abs(p.y) < 0.9 && p.z < 1;

describe('the hand on the view', () => {
  const walk = (follow: boolean): number => {
    const rig = new CameraRig(new Solids({ height: () => 0 }));
    const at = new THREE.Vector3();
    rig.follow = follow;
    rig.reset({ at, heading: 0, speed: 3 });
    // Sideways for five seconds, as with D held: his heading is always a quarter turn from the view.
    for (let i = 0; i < 300; i++) rig.update(1 / 60, { at, heading: rig.yaw - 1.57, speed: 4 }, null);
    return Math.abs(rig.yaw);
  };
  it('never turns by itself with a mouse, however long he walks sideways', () => {
    expect(walk(false)).toBe(0);
    expect(walk(true)).toBeGreaterThan(0.5);
  });
});

describe('the aiming view', () => {
  it.each([[0, true], [0.3, true], [0.6, true], [1.2, true], [0.3, false]] as const)('goes where the hand points it and nowhere else, wall at %s m, men about: %s', (gap, fighting) => {
    const solids = new Solids({ height: () => 0 });
    if (gap) solids.add({ kind: 'box', x: 0, z: -2 - gap, turn: 0, hx: 4, hz: 2, y0: 0, y1: 3.2 });
    for (const follow of [false, true]) {
      const rig = new CameraRig(solids);
      const at = new THREE.Vector3();
      rig.follow = follow;
      rig.fighting = fighting;
      rig.crowd = fighting ? 1 : 0;
      rig.threat = 1;
      rig.mode = 'aim';
      rig.reset({ at, heading: 0, speed: 0 });
      const d = new THREE.Vector3();
      const tilt = (): [number, number] => (rig.camera.getWorldDirection(d), [Math.atan2(d.x, d.z), Math.asin(-d.y)]);
      const wait = (n: number): void => {
        for (let i = 0; i < n; i++) rig.update(1 / 60, { at, heading: 0.4, speed: 1 }, null);
      };
      wait(120);
      const [yaw, down] = tilt();
      expect([yaw, down - rig.pitch].map((v) => Math.abs(v) < 0.002)).toEqual([true, true]);
      rig.turn(0.2, -0.3);
      wait(120);
      const [yaw2, down2] = tilt();
      expect(yaw2 - yaw).toBeCloseTo(-0.2, 2);
      expect(down2 - down).toBeCloseTo(-0.3, 2);
    }
  });
});

describe('small jumps of the view', () => {
  it('there are none when he fixes his eyes on a man far off, or lets go of him', () => {
    const rig = new CameraRig(new Solids({ height: () => 0 }));
    const at = new THREE.Vector3();
    const foe = new THREE.Vector3(0, 0, 11);
    rig.follow = false;
    rig.reset({ at, heading: 0, speed: 0 });
    let most = 0;
    const last = new THREE.Vector3();
    for (let i = 0; i < 400; i++) {
      rig.mode = i > 100 && i < 250 ? 'duel' : 'explore';
      rig.update(1 / 60, { at, heading: 0, speed: 0 }, i > 100 && i < 250 ? foe : null);
      if (i > 1) most = Math.max(most, last.distanceTo(rig.camera.position));
      last.copy(rig.camera.position);
    }
    expect(most).toBeLessThan(0.28);
  });
  it('nor when the man he watches leaps past him', () => {
    const rig = new CameraRig(new Solids({ height: () => 0 }));
    const at = new THREE.Vector3();
    const foe = new THREE.Vector3(0.2, 0, 3);
    rig.mode = 'duel';
    rig.reset({ at, heading: 0, speed: 0 });
    let [fastest, change] = [0, 0];
    let [was, pace] = [0, 0];
    for (let i = 0; i < 400; i++) {
      if (i > 200 && i < 220) foe.z -= 0.3;
      rig.update(1 / 60, { at, heading: 0, speed: 0 }, foe);
      const now = Math.atan2(Math.sin(rig.yaw - was), Math.cos(rig.yaw - was)) * 60;
      if (i > 1) [fastest, change] = [Math.max(fastest, Math.abs(now)), Math.max(change, Math.abs(now - pace))];
      [was, pace] = [rig.yaw, now];
    }
    expect(fastest).toBeLessThan(3.5);
    expect(change).toBeLessThan(1.6);
    const off = rig.yaw - Math.atan2(foe.x, foe.z) - VIEWS.duel.swing!;
    expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.05);
  });
  it('and it stays where the mouse put it while he hangs on a wall', () => {
    const rig = new CameraRig(new Solids({ height: () => 0 }));
    rig.follow = false;
    rig.wall = true;
    rig.mode = 'climb';
    rig.reset({ at: new THREE.Vector3(), heading: 0, speed: 0 });
    rig.turn(0.4, 0);
    for (let i = 0; i < 200; i++) rig.update(1 / 60, { at: new THREE.Vector3(), heading: 0, speed: 0 }, null);
    expect(rig.yaw).toBeCloseTo(-0.4, 5);
  });
});

describe('with his back to a wall and nobody near', () => {
  it.each([0.24, 0.3, 0.4, 0.6])('he stays in the picture, %s m from the boards', (gap) => {
    const solids = new Solids({ height: () => 0 });
    solids.add({ kind: 'box', x: 0, z: -2 - gap, turn: 0, hx: 4, hz: 2, y0: 0, y1: 3.2 });
    const rig = new CameraRig(solids);
    const at = new THREE.Vector3();
    rig.reset({ at, heading: 0, speed: 0 });
    for (let i = 0; i < 120; i++) rig.update(1 / 60, { at, heading: 0, speed: 0 }, null);
    rig.camera.updateMatrixWorld();
    expect(rig.close).toBe(false);
    expect(inside(new THREE.Vector3(0, 1.2, 0).project(rig.camera))).toBe(true);
    expect(rig.yaw).toBe(0);
  });
});

describe('the view in a fight', () => {
  it.each([true, false])('keeps him and his man in the picture with a wall behind him, locked on: %s', (locked) => {
    const s = scene({ wall: true, locked });
    expect(s.rig.close).toBe(false);
    expect([inside(s.chest), inside(s.foe)]).toEqual([true, true]);
    expect(s.far).toBeGreaterThan(2);
  });
  it('looks past a post instead of jumping in front of it', () => {
    expect(scene({ post: true, locked: true }).least).toBeGreaterThan(3.5);
  });
  it('steps back in the open when there are many', () => {
    expect(scene({ locked: true }).far).toBeGreaterThan(5.5);
  });
  it('turns toward the men and not toward the boards when nobody is locked on', () => {
    const solids = new Solids({ height: () => 0 });
    solids.add({ kind: 'box', x: 0, z: -2.6, turn: 0, hx: 4, hz: 2, y0: 0, y1: 3.2 });
    const rig = new CameraRig(solids);
    const at = new THREE.Vector3(0, 0, 0);
    rig.mode = 'group';
    rig.crowd = rig.threat = 0;
    rig.fighting = true;
    rig.reset({ at, heading: 0.9, speed: 0 });
    for (let i = 0; i < 240; i++) rig.update(1 / 60, { at, heading: 2.6, speed: 2 }, null);
    expect(Math.abs(rig.yaw)).toBeLessThan(1.75);
    expect(rig.close).toBe(false);
  });
  it('does not leave a room by its window', () => {
    const rig = new CameraRig(new Solids({ height: () => 0 }));
    const at = new THREE.Vector3(1, 0, -2.5);
    rig.mode = 'group';
    rig.crowd = 1;
    rig.fighting = true;
    rig.room = { x: 0, z: 0, turn: 0.4, half: 4 };
    rig.reset({ at, heading: 0, speed: 0 });
    for (let i = 0; i < 400; i++) {
      rig.yaw = i * 0.02;
      rig.update(1 / 60, { at, heading: 0, speed: 0 }, null);
      const { x, z } = rig.camera.position;
      const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
      expect(Math.max(Math.abs(x * c - z * s), Math.abs(x * s + z * c))).toBeLessThan(3.95);
    }
  });
  it('comes closer step by step while he walks along the corner of a house', () => {
    const solids = new Solids({ height: () => 0 });
    solids.add({ kind: 'box', x: 4, z: -4, turn: 0, hx: 2, hz: 2, y0: 0, y1: 6 });
    const rig = new CameraRig(solids);
    const at = new THREE.Vector3(-2, 0, 0);
    rig.mode = 'group';
    rig.crowd = 1;
    rig.fighting = true;
    rig.reset({ at, heading: 0, speed: 3 });
    let was = Infinity;
    let jump = 0;
    for (let i = 0; i < 120; i++) {
      at.x += 3 / 60;
      rig.yaw = 0;
      rig.update(1 / 60, { at, heading: 1.57, speed: 3 }, null);
      const d = rig.camera.position.distanceTo(at);
      if (was < Infinity) jump = Math.max(jump, was - d);
      was = d;
    }
    expect(jump).toBeLessThan(1.6);
  });
  it('waits while something crosses the view for a moment, and comes in when it stays', () => {
    const solids = new Solids({ height: () => 0 });
    const rig = new CameraRig(solids);
    const at = new THREE.Vector3();
    rig.mode = 'group';
    rig.crowd = 1;
    rig.fighting = true;
    rig.reset({ at, heading: 0, speed: 0 });
    const run = (n: number): number => {
      let least = Infinity;
      for (let i = 0; i < n; i++) {
        rig.update(1 / 60, { at, heading: 0, speed: 0 }, null);
        least = Math.min(least, rig.camera.position.distanceTo(at));
      }
      return least;
    };
    run(120);
    const box = { kind: 'box', x: 0, z: -1.6, turn: 0, hx: 1, hz: 0.5, y0: 0, y1: 5 } as const;
    solids.add(box);
    expect(run(15)).toBeGreaterThan(4);
    solids.remove(box);
    expect(run(30)).toBeGreaterThan(4);
    solids.add(box);
    expect(run(60)).toBeLessThan(3.4);
  });
});

describe('the view in a talk', () => {
  it.each([
    ['in the open', 0, 0, 0],
    ['with a wall behind him', 0, 1, 0],
    ['with a house at his shoulder', 0, 0, 1],
    ['when he comes from above', 0.5, 0, 0],
  ])('shows the face of the other one %s', (_, pitch, wall, house) => {
    const solids = new Solids({ height: () => 0 });
    if (wall) solids.add({ kind: 'box', x: 0, z: -1.6, turn: 0, hx: 4, hz: 1, y0: 0, y1: 3.2 });
    if (house) solids.add({ kind: 'box', x: -2, z: -1.4, turn: 0, hx: 1.2, hz: 2, y0: 0, y1: 3.2 });
    const rig = new CameraRig(solids);
    const at = new THREE.Vector3();
    rig.reset({ at, heading: 0, speed: 0 });
    rig.pitch = pitch;
    rig.mode = 'talk';
    for (let i = 0; i < 100; i++) rig.update(1 / 60, { at, heading: 0, speed: 0 }, new THREE.Vector3(0, 0, 1.5));
    rig.camera.updateMatrixWorld();
    const face = new THREE.Vector3(0, 1.5, 1.5).project(rig.camera);
    expect(Math.abs(face.x)).toBeLessThan(0.7);
    expect(Math.abs(face.y)).toBeLessThan(0.7);
    expect(face.z).toBeLessThan(1);
  });
});

describe('the view afterwards', () => {
  const modes = Object.keys(VIEWS) as (keyof typeof VIEWS)[];
  /** How far the picture looks past where the hand points, and where Toma stands in it. */
  const check = (rig: CameraRig, at: THREE.Vector3): void => {
    rig.camera.updateMatrixWorld();
    const d = rig.camera.getWorldDirection(new THREE.Vector3());
    expect(Math.abs(Math.atan2(Math.sin(Math.atan2(d.x, d.z) - rig.yaw), Math.cos(Math.atan2(d.x, d.z) - rig.yaw)))).toBeLessThan(0.12);
    const he = at.clone().setY(at.y + 1.1).project(rig.camera);
    expect(Math.max(Math.abs(he.x), Math.abs(he.y))).toBeLessThan(0.95);
    expect(he.z).toBeLessThan(1);
  };
  it.each(modes)('lets go of the other one after "%s", and follows Toma and the hand again', (mode) => {
    for (const gone of ['at once', 'later'] as const) {
      const rig = new CameraRig(new Solids({ height: () => 0 }));
      const at = new THREE.Vector3();
      const other = new THREE.Vector3(0.4, 0, 1.6);
      rig.follow = false;
      rig.reset({ at, heading: 0, speed: 0 });
      rig.mode = mode;
      for (let i = 0; i < 120; i++) rig.update(1 / 60, { at, heading: 0, speed: 0 }, other);
      if (gone === 'later') for (let i = 0; i < 30; i++) rig.update(1 / 60, { at, heading: 0, speed: 0 }, null);
      rig.mode = 'explore';
      for (let i = 0; i < 240; i++) {
        // He walks off to the side while the hand turns the view right round.
        at.x += 0.05;
        rig.turn(0.026, 0);
        rig.update(1 / 60, { at, heading: 1.57, speed: 3 }, null);
        if (i > 60) check(rig, at);
      }
    }
  });
  it('forgets an old talk when he is put somewhere else', () => {
    const rig = new CameraRig(new Solids({ height: () => 0 }));
    const at = new THREE.Vector3();
    rig.mode = 'talk';
    rig.reset({ at, heading: 0, speed: 0 });
    for (let i = 0; i < 120; i++) rig.update(1 / 60, { at, heading: 0, speed: 0 }, new THREE.Vector3(0, 0, 1.5));
    rig.mode = 'explore';
    at.set(30, 0, -20);
    rig.reset({ at, heading: 2, speed: 0 });
    rig.update(1 / 60, { at, heading: 2, speed: 0 }, null);
    check(rig, at);
  });
});

describe('no room behind him', () => {
  it.each([0.1, 0.25, 0.5])('keeps Toma there while he aims, wall at %s m', (gap) => {
    const solids = new Solids({ height: () => 0 });
    solids.add({ kind: 'box', x: 0, z: -1 - gap - 0.3, turn: 0, hx: 4, hz: 1, y0: 0, y1: 3.2 });
    const rig = new CameraRig(solids);
    const at = new THREE.Vector3();
    rig.follow = false;
    rig.mode = 'aim';
    rig.reset({ at, heading: 0, speed: 0 });
    for (let i = 0; i < 120; i++) rig.update(1 / 60, { at, heading: 0, speed: 0 }, null);
    expect(rig.close).toBe(false);
    // Beside him, never inside his head.
    expect(Math.hypot(rig.camera.position.x, rig.camera.position.z)).toBeGreaterThan(0.27);
  });
  it('turns to a face without a rush, over the nearer shoulder', () => {
    for (const from of [-1.2, 1.2]) {
      const rig = new CameraRig(new Solids({ height: () => 0 }));
      const at = new THREE.Vector3();
      rig.reset({ at, heading: from, speed: 0 });
      rig.mode = 'talk';
      let most = 0;
      for (let i = 0; i < 150; i++) {
        const { yaw } = rig;
        rig.update(1 / 60, { at, heading: 0, speed: 0 }, new THREE.Vector3(0, 0, 1.5));
        most = Math.max(most, Math.abs(rig.yaw - yaw) * 60);
      }
      expect(most).toBeLessThan(2.2);
      expect(Math.sign(rig.yaw)).toBe(Math.sign(from));
    }
  });
});
