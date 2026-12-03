import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANCHORS, ANCHOR_NAMES, type Quality } from '../../src/contract';
import { createRoom } from '../../src/room';

const tiers: Quality[] = [
  { tier: 'low', reducedMotion: false },
  { tier: 'low', reducedMotion: true },
  { tier: 'high', reducedMotion: false },
  { tier: 'high', reducedMotion: true },
];

function shadowCasters(root: THREE.Object3D): THREE.Light[] {
  const out: THREE.Light[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Light && o.castShadow) out.push(o);
  });
  return out;
}

describe('room', () => {
  for (const q of tiers) {
    it(`creates all anchors at contract positions (${q.tier}, reducedMotion=${q.reducedMotion})`, () => {
      const room = createRoom(q);
      expect(Object.keys(room.anchors).sort()).toEqual([...ANCHOR_NAMES].sort());
      room.group.updateMatrixWorld(true);
      for (const name of ANCHOR_NAMES) {
        const a = room.anchors[name];
        expect(a.name).toBe(`anchor:${name}`);
        // Anchor must be inside the room group.
        let p: THREE.Object3D | null = a;
        while (p && p !== room.group) p = p.parent;
        expect(p, name).toBe(room.group);
        const wp = a.getWorldPosition(new THREE.Vector3()).toArray();
        const spec = ANCHORS[name].position;
        for (let i = 0; i < 3; i++) expect(wp[i]).toBeCloseTo(spec[i]!, 6);
        expect(a.rotation.y).toBeCloseTo(ANCHORS[name].rotationY, 6);
      }
      expect(() => {
        room.update(0, 0);
        room.update(1.5, 0.016);
        room.update(120, 0.016);
      }).not.toThrow();
      expect(() => room.dispose()).not.toThrow();
      // Double dispose is harmless.
      expect(() => room.dispose()).not.toThrow();
    });
  }

  it('low tier creates no shadow-casting lights; high tier at most one', () => {
    const low = createRoom({ tier: 'low', reducedMotion: false });
    expect(shadowCasters(low.group)).toHaveLength(0);
    const high = createRoom({ tier: 'high', reducedMotion: false });
    expect(shadowCasters(high.group).length).toBeLessThanOrEqual(1);
    low.dispose();
    high.dispose();
  });

  it('dispose does not touch objects that exhibits attach to anchors', () => {
    const room = createRoom({ tier: 'low', reducedMotion: true });
    const geo = new THREE.BoxGeometry();
    let disposed = false;
    geo.addEventListener('dispose', () => (disposed = true));
    room.anchors.desk.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial()));
    room.dispose();
    expect(disposed).toBe(false);
  });
});
