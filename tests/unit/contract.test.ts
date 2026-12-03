import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANCHORS, ANCHOR_NAMES, CAMERA_HOME, createAnchorObject } from '../../src/contract';
import { createRoom } from '../../src/room';
import { createExhibits } from '../../src/exhibits';
import { profile } from '../../src/content/profile';

const q = { tier: 'low', reducedMotion: true } as const;

describe('contract', () => {
  it('anchor local +z faces into the room', () => {
    for (const name of ANCHOR_NAMES) {
      const a = createAnchorObject(name);
      a.updateMatrixWorld(true);
      const fwd = new THREE.Vector3(0, 0, 1).transformDirection(a.matrixWorld);
      const pos = a.position.clone();
      // Local +z points toward the visitor's side of the room (camera home), in the XZ plane.
      const toCam = new THREE.Vector3(...CAMERA_HOME.position).sub(pos).setY(0);
      expect(fwd.dot(toCam), name).toBeGreaterThan(0);
      expect(pos.toArray()).toEqual([...ANCHORS[name].position]);
    }
  });

  it('room and exhibits stubs produce all anchors and hotspots', () => {
    const room = createRoom(q);
    expect(Object.keys(room.anchors).sort()).toEqual([...ANCHOR_NAMES].sort());
    const ex = createExhibits(room.anchors, profile, q);
    expect(ex.hotspots.map((h) => h.id).sort()).toEqual(
      ['about', 'dr', 'agent', 'certs', 'skills', 'contact', ...profile.eras.map((e) => `era:${e.id}`)].sort(),
    );
    ex.dispose();
    room.dispose();
  });
});
