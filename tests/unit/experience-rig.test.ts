import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CameraRig, FLIGHT_SECONDS, YAW_LIMIT, applyLook, clamp, damp, easeInOutCubic, lerpPose } from '../../src/experience/rig';
import { hotspotForObject } from '../../src/experience';
import type { Hotspot } from '../../src/contract';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const home = () => ({ position: v(0, 1.6, 2.6), target: v(0, 1.2, -1) });

describe('easing and damping', () => {
  it('easeInOutCubic is clamped, monotonic and symmetric', () => {
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(2)).toBe(1);
    let prev = 0;
    for (let t = 0; t <= 1; t += 0.05) {
      const e = easeInOutCubic(t);
      expect(e).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = e;
      expect(easeInOutCubic(1 - t)).toBeCloseTo(1 - e);
    }
  });
  it('damp converges and is frame-rate independent', () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 4, 1 / 60);
    const b = damp(0, 1, 4, 1);
    expect(a).toBeCloseTo(b, 6);
    expect(damp(5, 5, 4, 0.1)).toBe(5);
    expect(clamp(3, 0, 1)).toBe(1);
  });
  it('lerpPose hits both ends exactly', () => {
    const a = home();
    const b = { position: v(2, 1, 0), target: v(2, 0.5, -1) };
    const out = { position: new THREE.Vector3(), target: new THREE.Vector3() };
    lerpPose(a, b, 0, out);
    expect(out.position.distanceTo(a.position)).toBeLessThan(1e-9);
    lerpPose(a, b, 1, out);
    expect(out.position.distanceTo(b.position)).toBeLessThan(1e-9);
    expect(out.target.distanceTo(b.target)).toBeLessThan(1e-9);
  });
  it('applyLook with zero offsets returns the target', () => {
    const p = home();
    expect(applyLook(p, 0, 0, new THREE.Vector3()).distanceTo(p.target)).toBeLessThan(1e-9);
    const t = applyLook(p, 0.3, 0, new THREE.Vector3());
    expect(t.distanceTo(p.position)).toBeCloseTo(p.target.distanceTo(p.position));
  });
});

describe('CameraRig', () => {
  it('flies to a pose over FLIGHT_SECONDS and returns home', () => {
    const rig = new CameraRig(home(), false);
    const cam = new THREE.PerspectiveCamera();
    const dest = { position: v(2, 1.4, 1), target: v(2.2, 0.9, 0.2) };
    rig.goTo(dest);
    expect(rig.flying).toBe(true);
    rig.update(FLIGHT_SECONDS / 2, cam);
    expect(cam.position.distanceTo(dest.position)).toBeGreaterThan(0.1);
    rig.update(FLIGHT_SECONDS, cam);
    expect(rig.flying).toBe(false);
    expect(cam.position.distanceTo(dest.position)).toBeLessThan(1e-6);
    rig.goTo(null);
    expect(rig.isHome).toBe(true);
    rig.update(FLIGHT_SECONDS + 0.1, cam);
    expect(cam.position.distanceTo(home().position)).toBeLessThan(1e-6);
  });
  it('cuts instead of flying with reduced motion, and has no parallax drift', () => {
    const rig = new CameraRig(home(), true);
    const cam = new THREE.PerspectiveCamera();
    rig.setPointer(1, 1);
    rig.update(1, cam);
    expect(cam.position.distanceTo(home().position)).toBeLessThan(1e-9);
    const dest = { position: v(-2, 1.4, 0), target: v(-3, 1, -0.6) };
    rig.goTo(dest);
    expect(rig.flying).toBe(false);
    rig.update(0.016, cam);
    expect(cam.position.distanceTo(dest.position)).toBeLessThan(1e-9);
  });
  it('drag is limited and springs back on release', () => {
    const rig = new CameraRig(home(), false);
    const cam = new THREE.PerspectiveCamera();
    rig.update(0, cam);
    const base = new THREE.Vector3();
    cam.getWorldDirection(base);
    rig.beginDrag();
    rig.drag(100000, 0);
    for (let i = 0; i < 120; i++) rig.update(1 / 60, cam);
    const d = new THREE.Vector3();
    cam.getWorldDirection(d);
    expect(d.angleTo(base)).toBeLessThanOrEqual(YAW_LIMIT + 1e-3);
    expect(d.angleTo(base)).toBeGreaterThan(YAW_LIMIT * 0.9);
    rig.endDrag();
    for (let i = 0; i < 300; i++) rig.update(1 / 60, cam);
    cam.getWorldDirection(d);
    expect(d.angleTo(base)).toBeLessThan(0.01);
  });
});

describe('hotspotForObject', () => {
  it('walks up to the hotspot root', () => {
    const root = new THREE.Group();
    const child = new THREE.Mesh();
    root.add(child);
    const spot = { id: 'about', object: root } as unknown as Hotspot;
    expect(hotspotForObject([spot], child)).toBe(spot);
    expect(hotspotForObject([spot], new THREE.Mesh())).toBeUndefined();
  });
});
