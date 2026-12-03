/**
 * Room shell and non-content furniture. Static parts are merged per material
 * so the whole interior costs roughly one draw call per material.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOM, type Quality } from '../contract';
import { concreteTextures, floorReflectionTexture, rugTexture, wallTexture, rng } from './textures';

type MatKey =
  | 'wall'
  | 'ceiling'
  | 'floor'
  | 'metal'
  | 'darkMetal'
  | 'wood'
  | 'fabric'
  | 'stone'
  | 'leaf'
  | 'stripWhite'
  | 'stripCyan'
  | 'stripEmber'
  | 'rug'
  | 'alcove';

const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();

/** Compose a transform: translate, rotate (XYZ euler, radians), scale. */
export function tr(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  tmpQ.setFromEuler(tmpE.set(rx, ry, rz));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), tmpQ, new THREE.Vector3(sx, sy, sz));
}

class Batch {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();

  add(key: MatKey, geo: THREE.BufferGeometry, matrix: THREE.Matrix4, uvScale?: [number, number]): void {
    const g = geo.clone();
    g.applyMatrix4(matrix);
    if (uvScale) {
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale[0], uv.getY(i) * uvScale[1]);
    }
    // Strip groups so differently built primitives merge cleanly.
    g.clearGroups();
    const list = this.parts.get(key) ?? [];
    list.push(g);
    this.parts.set(key, list);
  }

  build(materials: Record<MatKey, THREE.Material>, shadows: boolean): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, materials[key]);
      mesh.name = `room-${key}`;
      const emissive = key.startsWith('strip');
      mesh.receiveShadow = shadows && !emissive && key !== 'ceiling';
      mesh.castShadow = shadows && (key === 'wood' || key === 'metal' || key === 'fabric' || key === 'leaf' || key === 'stone');
      out.push(mesh);
    }
    return out;
  }
}

export interface Interior {
  meshes: THREE.Object3D[];
  /** World position of the lamp bulb, for the warm light. */
  lampPos: THREE.Vector3;
  lampTarget: THREE.Vector3;
}

export function createInterior(q: Quality): Interior {
  const shadows = q.tier === 'high';
  const W = ROOM.maxX - ROOM.minX;
  const D = ROOM.maxZ - ROOM.minZ;
  const H = ROOM.height;

  const concrete = concreteTextures(q.tier === 'high' ? 256 : 128);
  const wallTex = wallTexture();
  const rugTex = rugTexture();
  // The roughness map gave clipped specular hot spots under ACES + bloom; the floor uses flat roughness.
  concrete.roughness.dispose();

  const materials: Record<MatKey, THREE.Material> = {
    wall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallTex, roughness: 0.88, metalness: 0 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: concrete.map,
      // Rough enough that the window fill never makes a clipped specular hot spot.
      roughness: 1,
      metalness: 0,
    }),
    metal: new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.55, metalness: 0.7 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x0f1115, roughness: 0.5, metalness: 0.5 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x3b2a1f, roughness: 0.5, metalness: 0 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.95 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.7 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x24432f, roughness: 0.65, side: THREE.DoubleSide }),
    stripWhite: new THREE.MeshBasicMaterial({ color: 0xe8ecf1 }),
    stripCyan: new THREE.MeshBasicMaterial({ color: 0x5fd4ff }),
    stripEmber: new THREE.MeshBasicMaterial({ color: 0xffb27a }),
    rug: new THREE.MeshStandardMaterial({ color: 0xffffff, map: rugTex, roughness: 1 }),
    alcove: new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.6, metalness: 0.2 }),
  };

  const b = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const plane = new THREE.PlaneGeometry(1, 1);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 32);
  const cylLow = new THREE.CylinderGeometry(1, 1, 1, 12);
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  /** Axis-aligned box from min/max corners. */
  const aabb = (key: MatKey, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    b.add(key, box, tr((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0));

  // ---- Shell ---------------------------------------------------------------
  const PANEL = 1.2;
  b.add('floor', plane, tr(0, 0, 0, -Math.PI / 2, 0, 0, W, D, 1), [W / 2.4, D / 2.4]);
  b.add('ceiling', plane, tr(0, H, 0, Math.PI / 2, 0, 0, W, D, 1));
  b.add('wall', plane, tr(ROOM.minX, H / 2, 0, 0, Math.PI / 2, 0, D, H, 1), [D / PANEL, 1]);
  b.add('wall', plane, tr(ROOM.maxX, H / 2, 0, 0, -Math.PI / 2, 0, D, H, 1), [D / PANEL, 1]);
  b.add('wall', plane, tr(0, H / 2, ROOM.maxZ, 0, Math.PI, 0, W, H, 1), [W / PANEL, 1]);

  // Shadow-gap skirting and ceiling reveal.
  aabb('darkMetal', ROOM.minX, 0, ROOM.minZ, ROOM.minX + 0.015, 0.07, ROOM.maxZ);
  aabb('darkMetal', ROOM.maxX - 0.015, 0, ROOM.minZ, ROOM.maxX, 0.07, ROOM.maxZ);
  aabb('darkMetal', ROOM.minX, 0, ROOM.maxZ - 0.015, ROOM.maxX, 0.07, ROOM.maxZ);

  // Window wall: solid returns, head, sill, slim mullions.
  const gx = 3.7;
  const sillTop = 0.06;
  const headBottom = 3.0;
  const wz = ROOM.windowWallZ;
  aabb('wall', ROOM.minX, 0, wz - 0.1, -gx, H, wz);
  aabb('wall', gx, 0, wz - 0.1, ROOM.maxX, H, wz);
  aabb('ceiling', -gx, headBottom, wz - 0.1, gx, H, wz + 0.02);
  aabb('metal', -gx, 0, wz - 0.06, gx, sillTop, wz + 0.04);
  aabb('metal', -gx, headBottom - 0.04, wz - 0.06, gx, headBottom, wz + 0.04);
  const bays = 6;
  for (let i = 0; i <= bays; i++) {
    const x = -gx + (i * 2 * gx) / bays;
    aabb('metal', x - 0.025, sillTop, wz - 0.06, x + 0.025, headBottom - 0.04, wz + 0.05);
  }
  // Glazing (transparent, kept separate from batches).
  const glassGeo = new THREE.PlaneGeometry(2 * gx, headBottom - sillTop);
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0x9fc6e0,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(0, (headBottom + sillTop) / 2, wz - 0.02);
  glass.name = 'room-glass';

  // Fake glossy reflection of the glazing on the concrete.
  const reflTex = floorReflectionTexture();
  const reflGeo = new THREE.PlaneGeometry(2 * gx, 3.2);
  reflGeo.rotateX(-Math.PI / 2);
  const reflMat = new THREE.MeshBasicMaterial({
    map: reflTex,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const refl = new THREE.Mesh(reflGeo, reflMat);
  refl.position.set(0, 0.002, wz + 1.6);
  refl.name = 'room-floor-reflection';
  refl.renderOrder = 1;

  // Ceiling: two recessed linear light strips running front to back + one across.
  for (const x of [-1.6, 1.6]) {
    aabb('darkMetal', x - 0.07, H - 0.01, -2.5, x + 0.07, H, 2.5);
    aabb('stripWhite', x - 0.025, H - 0.015, -2.45, x + 0.025, H - 0.01, 2.45);
  }
  aabb('darkMetal', -1.53, H - 0.01, 1.43, 1.53, H, 1.57);
  aabb('stripWhite', -1.53, H - 0.015, 1.475, 1.53, H - 0.01, 1.525);
  // Perimeter cove glow along the window head.
  aabb('stripEmber', -gx, H - 0.03, wz + 0.02, gx, H - 0.02, wz + 0.05);

  // ---- Desk (top surface exactly at y = 0.75) --------------------------------
  const deskZ = -1.6;
  const top = ROOM.deskHeight;
  aabb('wood', -0.95, top - 0.035, deskZ - 0.42, 0.95, top, deskZ + 0.42);
  // Slab legs and a recessed modesty rail.
  for (const sx of [-1, 1]) {
    aabb('metal', sx * 0.88 - 0.015, 0, deskZ - 0.38, sx * 0.88 + 0.015, top - 0.035, deskZ + 0.38);
  }
  aabb('metal', -0.87, 0.5, deskZ - 0.3, 0.87, 0.56, deskZ - 0.27);
  // Under-desk cable tray glow (cyan, very subtle).
  aabb('stripCyan', -0.8, top - 0.045, deskZ - 0.33, 0.8, top - 0.04, deskZ - 0.32);

  // ---- Chair -------------------------------------------------------------------
  // Pushed out to the left of the desk and angled, so it never blocks the monitor from home.
  const chair = tr(-1.3, 0, -0.95, 0, 0.75, 0);
  const chairPart = (key: MatKey, geo: THREE.BufferGeometry, local: THREE.Matrix4) =>
    b.add(key, geo, chair.clone().multiply(local));
  chairPart('metal', cylLow, tr(0, 0.25, 0, 0, 0, 0, 0.025, 0.4, 0.025));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    chairPart('metal', box, tr(Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15, 0, -a, 0, 0.3, 0.03, 0.04));
    chairPart('darkMetal', sphere, tr(Math.cos(a) * 0.29, 0.025, Math.sin(a) * 0.29, 0, 0, 0, 0.025, 0.025, 0.025));
  }
  chairPart('fabric', box, tr(0, 0.48, 0, 0, 0, 0, 0.5, 0.08, 0.48));
  chairPart('fabric', box, tr(0, 0.85, 0.25, -0.12, 0, 0, 0.48, 0.58, 0.06));
  chairPart('metal', box, tr(0, 0.62, 0.27, -0.12, 0, 0, 0.06, 0.25, 0.02));

  // ---- Desk lamp ---------------------------------------------------------------
  const lampBase = new THREE.Vector3(-0.82, top, -1.92);
  b.add('metal', cyl, tr(lampBase.x, top + 0.01, lampBase.z, 0, 0, 0, 0.085, 0.02, 0.085));
  b.add('metal', cylLow, tr(lampBase.x, top + 0.24, lampBase.z, 0, 0, 0, 0.008, 0.46, 0.008));
  // Arm reaching forward and right.
  const armStart = new THREE.Vector3(lampBase.x, top + 0.46, lampBase.z);
  const armEnd = new THREE.Vector3(-0.58, top + 0.5, -1.72);
  const armMid = armStart.clone().add(armEnd).multiplyScalar(0.5);
  const armDir = armEnd.clone().sub(armStart);
  const armQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), armDir.clone().normalize());
  b.add('metal', cylLow, new THREE.Matrix4().compose(armMid, armQ, new THREE.Vector3(0.008, armDir.length(), 0.008)));
  const shade = new THREE.CylinderGeometry(0.035, 0.1, 0.13, 24, 1, true);
  const shadeM = tr(armEnd.x, armEnd.y - 0.04, armEnd.z, 0.25, 0, -0.15);
  b.add('metal', shade, shadeM);
  b.add('stripEmber', cyl, tr(armEnd.x, armEnd.y - 0.1, armEnd.z, 0.25, 0, -0.15, 0.085, 0.005, 0.085));
  const lampPos = new THREE.Vector3(armEnd.x, armEnd.y - 0.1, armEnd.z);
  const lampTarget = new THREE.Vector3(-0.35, top, -1.45);

  // ---- Rack alcove + plinth (rack anchor at -3.2, 0, -0.6, facing +x) ---------
  const rz0 = -1.35;
  const rz1 = 0.15;
  aabb('alcove', ROOM.minX, 0, rz0, ROOM.minX + 0.012, H, rz1);
  for (const z of [rz0, rz1]) aabb('wall', ROOM.minX, 0, z - 0.06, ROOM.minX + 0.55, H, z + 0.06);
  aabb('wall', ROOM.minX, H - 0.25, rz0, ROOM.minX + 0.55, H, rz1);
  aabb('stripCyan', ROOM.minX + 0.45, H - 0.255, rz0 + 0.1, ROOM.minX + 0.5, H - 0.25, rz1 - 0.1);
  aabb('darkMetal', ROOM.minX, 0, rz0 + 0.06, -2.55, 0.06, rz1 - 0.06);
  aabb('stripCyan', -2.56, 0.012, rz0 + 0.08, -2.545, 0.03, rz1 - 0.08);

  // ---- Holo-table plinth (2.2, 0, 0.2) ------------------------------------------
  b.add('darkMetal', cyl, tr(2.2, 0.025, 0.2, 0, 0, 0, 1.0, 0.05, 1.0));
  const ring = new THREE.TorusGeometry(1.0, 0.007, 6, 96);
  b.add('stripCyan', ring, tr(2.2, 0.05, 0.2, Math.PI / 2, 0, 0));
  const ring2 = new THREE.TorusGeometry(0.62, 0.004, 6, 72);
  b.add('stripCyan', ring2, tr(2.2, 0.051, 0.2, Math.PI / 2, 0, 0));

  // ---- Wall shelf board (anchor at -3.9, 1.3, 1.4): board top at y = 1.3 --------
  aabb('wood', ROOM.minX, 1.27, 0.6, ROOM.minX + 0.28, 1.3, 2.2);
  aabb('stripEmber', ROOM.minX + 0.24, 1.262, 0.65, ROOM.minX + 0.26, 1.27, 2.15);

  // ---- Credenza under the certification wall ------------------------------------
  aabb('wood', 3.52, 0.12, -2.2, ROOM.maxX, 0.52, -0.2);
  aabb('metal', 3.55, 0, -2.15, 3.95, 0.12, -0.25);
  for (const z of [-1.55, -0.88]) aabb('darkMetal', 3.515, 0.14, z - 0.004, 3.52, 0.5, z + 0.004);
  // Picture-light wash above the frame group.
  aabb('stripWhite', ROOM.maxX - 0.05, 2.5, -2.1, ROOM.maxX - 0.03, 2.515, -0.3);
  aabb('darkMetal', ROOM.maxX - 0.07, 2.5, -2.12, ROOM.maxX, 2.53, -0.28);

  // ---- Rug under the desk zone ---------------------------------------------------
  b.add('rug', plane, tr(0, 0.004, -1.15, -Math.PI / 2, 0, 0, 3.2, 2.3, 1));

  // ---- Plants ---------------------------------------------------------------------
  const r = rng(5);
  const potGeo = new THREE.CylinderGeometry(0.24, 0.19, 0.5, 24);
  const leafGeo = new THREE.SphereGeometry(1, 10, 6);
  // Broad-leaf plant, right window corner.
  {
    const px = 3.3;
    const pz = -2.45;
    b.add('stone', potGeo, tr(px, 0.25, pz));
    const n = q.tier === 'high' ? 16 : 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.5;
      const h = 0.7 + r() * 0.9;
      const lean = 0.25 + r() * 0.35;
      const sx = Math.sin(a) * lean;
      const sz = Math.cos(a) * lean;
      // stem
      const stemTop = new THREE.Vector3(px + sx * 0.6, 0.5 + h, pz + sz * 0.6);
      const stemBase = new THREE.Vector3(px, 0.48, pz);
      const dir = stemTop.clone().sub(stemBase);
      const qd = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      b.add('leaf', cylLow, new THREE.Matrix4().compose(stemBase.clone().add(dir.clone().multiplyScalar(0.5)), qd, new THREE.Vector3(0.008, dir.length(), 0.008)));
      // leaf blade
      b.add('leaf', leafGeo, tr(stemTop.x + sx * 0.2, stemTop.y + 0.12, stemTop.z + sz * 0.2, -0.5 * Math.cos(a) + 0.2, a, 0.5 * Math.sin(a), 0.13, 0.32, 0.018));
    }
  }
  // Snake plant, left window corner.
  {
    const px = -3.35;
    const pz = -2.5;
    b.add('stone', potGeo, tr(px, 0.21, pz, 0, 0, 0, 0.72, 0.84, 0.72));
    const n = q.tier === 'high' ? 11 : 7;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.09;
      const h = 0.45 + r() * 0.4;
      b.add('leaf', leafGeo, tr(px + Math.cos(a) * d, 0.42 + h * 0.5, pz + Math.sin(a) * d, (r() - 0.5) * 0.25, a, (r() - 0.5) * 0.25, 0.05, h * 0.55, 0.012));
    }
  }

  const meshes: THREE.Object3D[] = b.build(materials, shadows);
  meshes.push(glass, refl);

  for (const g of [box, plane, cyl, cylLow, sphere, shade, ring, ring2, potGeo, leafGeo]) g.dispose();

  return { meshes, lampPos, lampTarget };
}
