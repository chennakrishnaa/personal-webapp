/**
 * Experience (T3): renderer, render loop, camera rig, picking, and wiring
 * between hotspots and the DOM overlay UI.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CAMERA_HOME, type ExhibitsModule, type Experience, type Hotspot, type Quality, type RoomModule } from '../contract';
import type { Profile } from '../content/types';
import { createUi } from '../ui';
import { hashToId, idToHash } from '../ui/content';
import { CameraRig } from './rig';

export interface ExperienceOptions {
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
  room: RoomModule;
  exhibits: ExhibitsModule;
  profile: Profile;
  quality: Quality;
}

const DRAG_THRESHOLD_PX = 6;
const HOVER_THROTTLE_MS = 60;

/** Find the hotspot whose object is `o` or an ancestor of `o`. */
export function hotspotForObject(hotspots: readonly Hotspot[], o: THREE.Object3D | null): Hotspot | undefined {
  while (o) {
    const found = hotspots.find((h) => h.object === o);
    if (found) return found;
    o = o.parent;
  }
  return undefined;
}

export function createExperience(opts: ExperienceOptions): Experience {
  const { canvas, uiRoot, room, exhibits, profile, quality } = opts;
  const high = quality.tier === 'high';

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: high, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1.25));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    `3D studio of ${profile.name} at night. Objects in the room open content; use the section navigation to reach the same content.`,
  );
  canvas.style.touchAction = 'none';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1116);
  scene.add(room.group, exhibits.group);

  const camera = new THREE.PerspectiveCamera(CAMERA_HOME.fov, 1, 0.05, 200);
  const rig = new CameraRig(
    { position: new THREE.Vector3(...CAMERA_HOME.position), target: new THREE.Vector3(...CAMERA_HOME.target) },
    quality.reducedMotion,
  );
  rig.update(0, camera);

  // ---------- post-processing (high tier only) ----------
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (high) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.4, 0.85);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the room framed on portrait screens by widening the vertical fov.
    camera.fov = w / h < 0.8 ? Math.min(75, CAMERA_HOME.fov / Math.max(0.6, w / h / 0.8)) : CAMERA_HOME.fov;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setSize(w, h);
      // Bloom at half resolution keeps it cheap.
      bloom?.resolution.set(w / 2, h / 2);
    }
  };
  resize();

  // ---------- UI + focus ----------
  let focused: string | null = null;
  const findHotspot = (id: string | null) => (id ? exhibits.hotspots.find((h) => h.id === id) : undefined);

  const ui = createUi(uiRoot, profile, { navigate: (id) => focus(id) });

  const syncHash = (id: string | null) => {
    const hash = idToHash(id);
    if (location.hash === hash || (!hash && !location.hash)) return;
    history.replaceState(history.state, '', hash || location.pathname + location.search);
  };

  function focus(id: string | null, instant = false): void {
    if (id === focused) return;
    // Only accept ids that have a card (or null).
    if (id !== null && !ui.show(id)) return;
    findHotspot(focused)?.onBlur?.();
    focused = id;
    if (id === null) ui.show(null);
    const spot = findHotspot(id);
    rig.goTo(spot ? { position: spot.focus.position, target: spot.focus.target } : null, instant);
    spot?.onFocus?.();
    ui.setHover(null);
    syncHash(id);
    ui.interacted();
  }

  // ---------- picking ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const box = new THREE.Box3();
  const tmp = new THREE.Vector3();

  const pick = (clientX: number, clientY: number): Hotspot | undefined => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(
      exhibits.hotspots.map((h) => h.object),
      true,
    );
    for (const hit of hits) {
      const spot = hotspotForObject(exhibits.hotspots, hit.object);
      if (spot) return spot;
    }
    return undefined;
  };

  let lastHover = 0;
  const updateHover = (x: number, y: number) => {
    const spot = pick(x, y);
    canvas.style.cursor = spot ? 'pointer' : drag ? 'grabbing' : rig.isHome ? 'grab' : 'default';
    if (!spot || spot.id === focused) {
      ui.setHover(null);
      return;
    }
    // Place the label just above the object's bounding box.
    box.setFromObject(spot.object);
    box.getCenter(tmp);
    tmp.y = box.max.y;
    tmp.project(camera);
    const rect = canvas.getBoundingClientRect();
    const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
    const sy = rect.top + ((1 - tmp.y) / 2) * rect.height;
    const onScreen = tmp.z < 1 && sx > 0 && sx < rect.width && sy > 0 && sy < rect.height;
    ui.setHover(spot.label, onScreen ? sx : x, onScreen ? sy : y - 12);
  };

  // ---------- pointer: drag vs click ----------
  let drag: { id: number; x: number; y: number; lastX: number; lastY: number; moved: boolean } | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
    canvas.setPointerCapture?.(e.pointerId);
    ui.interacted();
  };
  const onPointerMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    rig.setPointer(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    if (drag && drag.id === e.pointerId) {
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > DRAG_THRESHOLD_PX) {
        drag.moved = true;
        rig.beginDrag();
        ui.setHover(null);
        canvas.style.cursor = 'grabbing';
      }
      if (drag.moved) {
        rig.drag(e.clientX - drag.lastX, e.clientY - drag.lastY);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        return;
      }
    }
    if (e.pointerType === 'touch') return;
    const now = performance.now();
    if (now - lastHover < HOVER_THROTTLE_MS) return;
    lastHover = now;
    updateHover(e.clientX, e.clientY);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const wasDrag = drag.moved;
    drag = null;
    canvas.releasePointerCapture?.(e.pointerId);
    if (wasDrag) {
      rig.endDrag();
      canvas.style.cursor = rig.isHome ? 'grab' : 'default';
      return;
    }
    const spot = pick(e.clientX, e.clientY);
    if (spot) focus(spot.id === focused ? null : spot.id);
    else if (focused !== null) focus(null);
  };
  const onPointerCancel = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) {
      drag = null;
      rig.endDrag();
    }
  };
  const onPointerLeave = () => {
    ui.setHover(null);
    rig.setPointer(0, 0);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.style.cursor = 'grab';

  // ---------- hash routing ----------
  const onHashChange = () => focus(hashToId(location.hash, profile));
  window.addEventListener('hashchange', onHashChange);

  // ---------- loop ----------
  const timer = new THREE.Timer();
  let running = false;
  let firstFrame = true;

  // Shift the projection so the focused object sits in the space the card leaves free.
  const viewShift = { x: 0, y: 0 };
  const updateViewShift = (dt: number) => {
    const size = focused !== null ? ui.cardSize() : null;
    const gx = size && !size.sheet ? (size.w + 20) / 2 : 0;
    const gy = size && size.sheet ? size.h / 2 : 0;
    const k = quality.reducedMotion ? 1 : 1 - Math.exp(-3 * dt);
    viewShift.x += (gx - viewShift.x) * k;
    viewShift.y += (gy - viewShift.y) * k;
    if (Math.abs(viewShift.x) < 0.5 && Math.abs(viewShift.y) < 0.5 && gx === 0 && gy === 0) {
      viewShift.x = viewShift.y = 0;
      if (camera.view?.enabled) camera.clearViewOffset();
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.setViewOffset(w, h, viewShift.x, viewShift.y, w, h);
  };

  const frame = (now: number) => {
    timer.update(now);
    const t = timer.getElapsed();
    const dt = Math.min(timer.getDelta(), 0.1);
    room.update(t, dt);
    exhibits.update(t, dt);
    rig.update(dt, camera);
    updateViewShift(dt);
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      ui.ready();
    }
  };

  const loop = (on: boolean) => renderer.setAnimationLoop(on ? frame : null);
  const onVisibility = () => {
    if (!running) return;
    if (document.hidden) loop(false);
    else {
      timer.reset();
      loop(true);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', resize);

  // Deep link on load: cut straight to the pose.
  const initial = hashToId(location.hash, profile);
  if (initial) focus(initial, true);

  return {
    start() {
      if (running) return;
      running = true;
      timer.reset();
      if (!document.hidden) loop(true);
    },
    focus: (id) => focus(id),
    dispose() {
      running = false;
      loop(false);
      window.removeEventListener('resize', resize);
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.style.cursor = '';
      ui.dispose();
      bloom?.dispose();
      composer?.dispose();
      exhibits.dispose();
      room.dispose();
      renderer.dispose();
    },
  };
}
