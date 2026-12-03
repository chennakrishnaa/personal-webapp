/**
 * Room (T1): "The Control Plane", a glass-walled architect's studio at night
 * high above Hyderabad. Shell, furniture, lights and the skyline outside the
 * z = -3 glazing. Content objects are NOT built here; they attach to anchors.
 */
import * as THREE from 'three';
import { ANCHOR_NAMES, ROOM, createAnchorObject, type AnchorName, type Quality, type RoomModule } from '../contract';
import { createInterior } from './interior';
import { createSkyline } from './skyline';

type Disposable = { dispose(): void };

/** Collect every geometry, material and texture under `root` (called before exhibits attach). */
function collectResources(root: THREE.Object3D): Set<Disposable> {
  const out = new Set<Disposable>();
  const addTex = (v: unknown) => {
    if (v instanceof THREE.Texture) out.add(v);
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) out.add(mesh.geometry);
    const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    for (const m of mats) {
      out.add(m);
      for (const v of Object.values(m)) addTex(v);
      if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) addTex(u.value);
    }
    if (o instanceof THREE.SpotLight || o instanceof THREE.DirectionalLight || o instanceof THREE.PointLight) {
      const shadow = o.shadow;
      out.add({ dispose: () => shadow.dispose() });
    }
  });
  return out;
}

export function createRoom(q: Quality): RoomModule {
  const group = new THREE.Group();
  group.name = 'room';
  const high = q.tier === 'high';

  // ---- Geometry --------------------------------------------------------------
  const interior = createInterior(q);
  for (const m of interior.meshes) group.add(m);
  const skyline = createSkyline(q);
  group.add(skyline.group);

  // ---- Lights ----------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0x9fb4d8, 0x45464d, 2.0);
  hemi.name = 'light-ambient';
  group.add(hemi);

  // Cool night fill through the glass.
  const windowFill = new THREE.DirectionalLight(0x8fb2e0, 0.9);
  windowFill.position.set(0.5, 2.6, -6);
  windowFill.target.position.set(0, 0.5, 1);
  windowFill.name = 'light-window';
  group.add(windowFill, windowFill.target);

  // Warm desk lamp: the one shadow caster on high tier.
  const lamp = new THREE.SpotLight(0xff8a4c, 2.2, 4.5, 0.85, 0.75, 1.6);
  lamp.position.copy(interior.lampPos);
  lamp.target.position.copy(interior.lampTarget);
  lamp.name = 'light-lamp';
  if (high) {
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.02;
    lamp.shadow.radius = 4;
    lamp.shadow.camera.near = 0.05;
    lamp.shadow.camera.far = 4.5;
  }
  group.add(lamp, lamp.target);

  // A soft warm glow from the lamp head into the room (cheap point, no shadow).
  const lampGlow = new THREE.PointLight(0xff8a4c, 1.0, 3.5, 2);
  lampGlow.position.copy(interior.lampPos).add(new THREE.Vector3(0, 0.05, 0.05));
  lampGlow.name = 'light-lamp-glow';
  group.add(lampGlow);

  if (high) {
    // Ceiling strips spill.
    const ceiling = new THREE.DirectionalLight(0xe8ecf1, 0.5);
    ceiling.position.set(0, ROOM.height, 3);
    ceiling.target.position.set(0, 0, -1);
    ceiling.name = 'light-ceiling';
    group.add(ceiling, ceiling.target);

    const rackAccent = new THREE.PointLight(0x5fd4ff, 4, 3.5, 2);
    rackAccent.position.set(-3.0, 2.6, -0.6);
    rackAccent.name = 'light-rack';
    const holoAccent = new THREE.PointLight(0x5fd4ff, 3, 3.2, 2);
    holoAccent.position.set(2.2, 1.9, 0.2);
    holoAccent.name = 'light-holo';
    const certWash = new THREE.PointLight(0xffe2c8, 1.6, 2.8, 2);
    certWash.position.set(3.7, 2.4, -1.2);
    certWash.name = 'light-certs';
    group.add(rackAccent, holoAccent, certWash);
  } else {
    // One shared cool accent between rack and holo-table zones.
    const accent = new THREE.PointLight(0x5fd4ff, 3, 5, 2);
    accent.position.set(-0.5, 2.6, -0.2);
    accent.name = 'light-accent';
    group.add(accent);
  }

  // Record resources now, before exhibits attach their own meshes to anchors.
  const resources = collectResources(group);

  // ---- Anchors ---------------------------------------------------------------
  const anchors = {} as Record<AnchorName, THREE.Object3D>;
  for (const name of ANCHOR_NAMES) {
    const a = createAnchorObject(name);
    anchors[name] = a;
    group.add(a);
  }

  let disposed = false;
  return {
    group,
    anchors,
    update(t: number, dt: number) {
      if (disposed) return;
      skyline.update(t, dt);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const r of resources) r.dispose();
      resources.clear();
    },
  };
}
