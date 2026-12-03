import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANCHOR_NAMES, createAnchorObject, type AnchorName, type Quality } from '../../src/contract';
import { createExhibits, certLines } from '../../src/exhibits';
import { profile } from '../../src/content/profile';

const EXPECTED_IDS = ['about', 'dr', 'agent', 'certs', 'skills', 'contact', ...profile.eras.map((e) => `era:${e.id}`)];

function makeAnchors(offset = new THREE.Vector3()): { room: THREE.Group; anchors: Record<AnchorName, THREE.Object3D> } {
  const room = new THREE.Group();
  room.position.copy(offset);
  const anchors = {} as Record<AnchorName, THREE.Object3D>;
  for (const n of ANCHOR_NAMES) {
    anchors[n] = createAnchorObject(n);
    room.add(anchors[n]);
  }
  return { room, anchors };
}

const qualities: Quality[] = [
  { tier: 'high', reducedMotion: false },
  { tier: 'low', reducedMotion: true },
];

describe('exhibits', () => {
  for (const q of qualities) {
    it(`builds exactly the 11 hotspots (${q.tier}, reducedMotion=${q.reducedMotion})`, () => {
      const { anchors } = makeAnchors();
      const ex = createExhibits(anchors, profile, q);
      const ids = ex.hotspots.map((h) => h.id);
      expect(ids.length).toBe(11);
      expect([...ids].sort()).toEqual([...EXPECTED_IDS].sort());
      expect(new Set(ids).size).toBe(11);
      for (const h of ex.hotspots) {
        expect(h.kind).toBe(h.id.startsWith('era:') ? 'era' : 'section');
        expect(h.label.length).toBeGreaterThan(0);
        expect(h.object.parent).not.toBeNull();
      }
      ex.dispose();
    });

    it(`focus poses stay inside the room bounds (${q.tier})`, () => {
      const { anchors } = makeAnchors();
      const ex = createExhibits(anchors, profile, q);
      for (const h of ex.hotspots) {
        const p = h.focus.position;
        expect(p.x, h.id).toBeGreaterThanOrEqual(-3.8);
        expect(p.x, h.id).toBeLessThanOrEqual(3.8);
        expect(p.z, h.id).toBeGreaterThanOrEqual(-2.8);
        expect(p.z, h.id).toBeLessThanOrEqual(2.8);
        expect(p.y, h.id).toBeGreaterThanOrEqual(0.4);
        expect(p.y, h.id).toBeLessThanOrEqual(2.8);
        const objPos = h.object.getWorldPosition(new THREE.Vector3());
        const box = new THREE.Box3().setFromObject(h.object);
        const nearest = box.isEmpty() ? objPos : box.clampPoint(p, new THREE.Vector3());
        expect(p.distanceTo(nearest), h.id).toBeGreaterThanOrEqual(0.6);
      }
      ex.dispose();
    });

    it(`focus/blur/update/dispose do not throw (${q.tier})`, () => {
      const { anchors } = makeAnchors();
      const ex = createExhibits(anchors, profile, q);
      expect(() => {
        for (let i = 0; i < 30; i++) ex.update(i * 0.05, 0.05);
        for (const h of ex.hotspots) {
          h.onFocus?.();
          ex.update(2, 0.5);
          h.onBlur?.();
          ex.update(3, 0.5);
        }
        ex.dispose();
        ex.dispose();
        ex.update(4, 0.016);
      }).not.toThrow();
    });
  }

  it('era blades are stacked top to bottom in profile order', () => {
    const { anchors } = makeAnchors();
    const ex = createExhibits(anchors, profile, qualities[0]!);
    const blades = ex.hotspots.filter((h) => h.kind === 'era');
    expect(blades.map((h) => h.id)).toEqual(profile.eras.map((e) => `era:${e.id}`));
    const ys = blades.map((h) => h.object.getWorldPosition(new THREE.Vector3()).y);
    for (let i = 1; i < ys.length; i++) expect(ys[i]!).toBeLessThan(ys[i - 1]!);
    ex.dispose();
  });

  it('a focused blade slides out and returns on blur', () => {
    const { anchors } = makeAnchors();
    const ex = createExhibits(anchors, profile, { tier: 'high', reducedMotion: true });
    const h = ex.hotspots.find((x) => x.id === `era:${profile.eras[0]!.id}`)!;
    const z0 = h.object.position.z;
    h.onFocus?.();
    ex.update(1, 0.016);
    expect(h.object.position.z - z0).toBeGreaterThan(0.2);
    h.onBlur?.();
    ex.update(2, 0.016);
    expect(h.object.position.z).toBeCloseTo(z0);
    ex.dispose();
  });

  it('focus poses follow the room when it is not at the origin', () => {
    const a = makeAnchors();
    const b = makeAnchors(new THREE.Vector3(0.5, 0, -0.3));
    const exA = createExhibits(a.anchors, profile, qualities[0]!);
    const exB = createExhibits(b.anchors, profile, qualities[0]!);
    const tA = exA.hotspots.find((h) => h.id === 'about')!.focus.target;
    const tB = exB.hotspots.find((h) => h.id === 'about')!.focus.target;
    expect(tB.x - tA.x).toBeCloseTo(0.5);
    expect(tB.z - tA.z).toBeCloseTo(-0.3);
    exA.dispose();
    exB.dispose();
  });

  it('every certification frame shows issuer and name only, all lit alike', () => {
    const { anchors } = makeAnchors();
    const ex = createExhibits(anchors, profile, qualities[0]!);
    const certs = ex.hotspots.find((h) => h.id === 'certs')!.object;
    const faces: THREE.Object3D[] = [];
    certs.traverse((o) => {
      if (o.name.startsWith('cert-face:')) faces.push(o);
    });
    expect(faces.length).toBe(profile.certifications.length);
    for (const f of faces) {
      const lines = f.userData.lines as string[];
      expect(lines.join(' ')).not.toMatch(/lapsed|active/i);
      expect(lines).toHaveLength(2);
    }
    for (const cert of profile.certifications) expect(certLines(cert)).toEqual([cert.issuer, cert.name]);
    // Same parts (halo, frame, face, light line) on every frame, so all are lit alike.
    for (const cert of profile.certifications) {
      expect(certs.getObjectByName(`cert:${cert.id}`)!.children.length).toBe(4);
    }
    ex.dispose();
  });

  it('dispose detaches exhibits from the anchors', () => {
    const { anchors } = makeAnchors();
    const before = Object.values(anchors).reduce((n, a) => n + a.children.length, 0);
    const ex = createExhibits(anchors, profile, qualities[0]!);
    ex.dispose();
    const after = Object.values(anchors).reduce((n, a) => n + a.children.length, 0);
    expect(after).toBe(before);
  });
});

describe('holo-table (cross-region DR)', () => {
  it('gives each cloud its own primary and DR region, with nothing crossing between clouds', () => {
    const { anchors } = makeAnchors();
    const ex = createExhibits(anchors, profile, qualities[0]!);
    const dr = ex.hotspots.find((h) => h.id === 'dr')!;
    const byCloud: Record<string, string[]> = {};
    dr.object.traverse((o) => {
      if (o.userData.holoLabel) (byCloud[o.userData.cloud as string] ??= []).push(...(o.userData.lines as string[]));
    });
    for (const cloud of ['AWS', 'GCP']) {
      expect(byCloud[cloud], cloud).toEqual(expect.arrayContaining([cloud, 'Primary region', 'DR region']));
      expect(byCloud[cloud]!.filter((l) => l === 'Primary region').length, cloud).toBe(1);
      expect(byCloud[cloud]!.filter((l) => l === 'DR region').length, cloud).toBe(1);
    }
    // Every element of a cloud (discs, points, stream, pulse) stays on its own side of x = 0.
    for (const name of ['cloud:AWS', 'cloud:GCP']) {
      const g = dr.object.getObjectByName(name)!;
      const proj = g.parent!;
      proj.updateMatrixWorld(true);
      const toProj = proj.matrixWorld.clone().invert();
      const box = new THREE.Box3();
      g.traverse((o) => {
        const geo = (o as THREE.Mesh).geometry;
        if (!geo || o.userData.holoLabel) return;
        geo.computeBoundingBox();
        if (geo.boundingBox!.isEmpty()) return;
        box.union(geo.boundingBox!.clone().applyMatrix4(o.matrixWorld).applyMatrix4(toProj));
      });
      if (name === 'cloud:AWS') expect(box.max.x).toBeLessThan(0);
      else expect(box.min.x).toBeGreaterThan(0);
    }
    ex.dispose();
  });
});
