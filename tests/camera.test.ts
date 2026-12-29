import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/camera/rig';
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
});
