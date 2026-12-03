/**
 * ============================================================================
 *  FROZEN SHARED CONTRACT
 * ============================================================================
 *
 * This file is the agreement between the parallel workstreams:
 *
 *   T1 room          src/room/**                    -> createRoom(q): RoomModule
 *   T2 exhibits      src/exhibits/**                -> createExhibits(anchors, profile, q): ExhibitsModule
 *   T3 interaction   src/experience/**, src/ui/**   -> createExperience(opts): Experience
 *   T4 static        src/static/**, index.html body -> renderStaticHtml(profile): string
 *
 * Rules:
 * - Do not rename or remove anything here. Additive changes only, and only
 *   after agreeing with the other workstreams.
 * - Workers import from here; nobody imports from another worker's folder
 *   except through the factory entry points listed above.
 *
 * Coordinate system (shared by everyone):
 * - Units are metres. Right-handed, y up (three.js default).
 * - Room interior spans x in [-4, 4], z in [-3, 3], y in [0, 3.2].
 * - The glass window wall is the back wall at z = -3 (it spans most of that
 *   wall). The visitor starts near the front (CAMERA_HOME: z = +2.85, eye
 *   height 1.65, fov 58) looking toward it.
 * - Hyderabad skyline is outside the window, i.e. at z < -3.
 */
import * as THREE from 'three';
import type { EraId } from './content/types';

export type { Profile, EraId } from './content/types';

// ---------------------------------------------------------------------------
// Quality
// ---------------------------------------------------------------------------

/**
 * Global quality settings decided once in main.ts and passed to every factory.
 * - tier 'low': no shadows, fewer lights/particles, pixel ratio capped at 1.
 * - tier 'high': shadows and post effects allowed, pixel ratio capped at 2.
 * - reducedMotion: honour prefers-reduced-motion. No idle animation loops that
 *   move the camera; exhibits may still change state on interaction, but
 *   instantly or with very short fades.
 */
export interface Quality {
  tier: 'low' | 'high';
  reducedMotion: boolean;
}

// ---------------------------------------------------------------------------
// Anchors
// ---------------------------------------------------------------------------

/**
 * Named attachment points the room provides and exhibits build on.
 * Each anchor is an empty THREE.Object3D placed at ANCHORS[name].position,
 * rotated so that its LOCAL +z axis points into the room (toward the viewer
 * of that object). Exhibits add their meshes as children of the anchor and
 * build in the anchor's local space: local x = to the viewer's right,
 * local y = up, local +z = toward the viewer.
 */
export type AnchorName =
  | 'desk'
  | 'monitor'
  | 'rack'
  | 'holoTable'
  | 'agentOrb'
  | 'certWall'
  | 'shelf'
  | 'tablet'
  | 'window';

export interface AnchorSpec {
  /** World position in metres. */
  position: readonly [number, number, number];
  /**
   * Rotation about world Y in radians, applied so that local +z faces the
   * direction described in `facing`.
   *   0         -> local +z = world +z (faces the front of the room / camera home)
   *   +PI/2     -> local +z = world +x
   *   -PI/2     -> local +z = world -x
   */
  rotationY: number;
  /** Human description of where local +z points, for readers. */
  facing: '+z' | '+x' | '-x';
  /** What sits here. */
  note: string;
}

/**
 * World placement of every anchor. y is the height of the surface the exhibit
 * sits on (desk top = 0.75), or the floor (0) for free-standing objects, or
 * the centre height for wall-mounted ones.
 */
export const ANCHORS: Readonly<Record<AnchorName, AnchorSpec>> = {
  desk: { position: [0, 0.75, -1.6], rotationY: 0, facing: '+z', note: 'Desk top surface centre' },
  monitor: { position: [0, 0.75, -1.85], rotationY: 0, facing: '+z', note: 'Monitor base, on the desk (About)' },
  agentOrb: { position: [0.75, 0.75, -1.5], rotationY: 0, facing: '+z', note: 'Agent orb base, on the desk (Troubleshooting Agent)' },
  tablet: { position: [-0.7, 0.75, -1.35], rotationY: 0, facing: '+z', note: 'Tablet, lying on the desk (Contact)' },
  rack: { position: [-3.2, 0, -0.6], rotationY: Math.PI / 2, facing: '+x', note: 'Server rack footprint centre on the floor, against the left wall (work history blades)' },
  holoTable: { position: [2.2, 0, 0.2], rotationY: 0, facing: '+z', note: 'Holo-table footprint centre on the floor (cross-region DR)' },
  certWall: { position: [3.95, 1.6, -1.2], rotationY: -Math.PI / 2, facing: '-x', note: 'Right wall surface, centre of the frame group (Certifications)' },
  shelf: { position: [-3.9, 1.3, 1.4], rotationY: Math.PI / 2, facing: '+x', note: 'Left wall shelf, centre (Skills and domains)' },
  window: { position: [0, 1.6, -3], rotationY: 0, facing: '+z', note: 'Centre of the glass window wall; skyline lives at z < -3' },
};

export const ANCHOR_NAMES = Object.keys(ANCHORS) as AnchorName[];

/** Build an empty, correctly placed and oriented anchor object. Used by the room. */
export function createAnchorObject(name: AnchorName): THREE.Object3D {
  const spec = ANCHORS[name];
  const o = new THREE.Object3D();
  o.name = `anchor:${name}`;
  o.position.set(...spec.position);
  o.rotation.y = spec.rotationY;
  return o;
}

// ---------------------------------------------------------------------------
// Room geometry constants
// ---------------------------------------------------------------------------

export const ROOM = {
  minX: -4,
  maxX: 4,
  minZ: -3,
  maxZ: 3,
  height: 3.2,
  /** The window occupies most of the back wall (z = minZ). */
  windowWallZ: -3,
  deskHeight: 0.75,
} as const;

/** Camera home pose. The experience returns here on focus(null). */
export const CAMERA_HOME = {
  position: [0, 1.65, 2.85] as const,
  target: [0, 1.15, -1] as const,
  fov: 58,
} as const;

// ---------------------------------------------------------------------------
// Room module (T1)
// ---------------------------------------------------------------------------

/**
 * Returned by createRoom(q) in src/room/index.ts.
 * - group: everything the room draws (shell, furniture, lights, skyline).
 * - anchors: one Object3D per AnchorName, already added somewhere under
 *   `group` so their world matrices are correct once `group` is in the scene.
 * - update(t, dt): t = seconds since start, dt = seconds since last frame.
 * - dispose(): free geometries, materials, textures.
 */
export interface RoomModule {
  group: THREE.Group;
  anchors: Record<AnchorName, THREE.Object3D>;
  update(t: number, dt: number): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Exhibits module (T2)
// ---------------------------------------------------------------------------

/**
 * Hotspot ids. Exactly these exist:
 *   'about'   -> monitor     'dr'      -> holoTable   'agent' -> agentOrb
 *   'certs'   -> certWall    'skills'  -> shelf       'contact' -> tablet
 *   'era:<EraId>' -> one blade per era in the rack (five total)
 */
export type SectionHotspotId = 'about' | 'dr' | 'agent' | 'certs' | 'skills' | 'contact';
export type EraHotspotId = `era:${EraId}`;
export type HotspotId = SectionHotspotId | EraHotspotId;

export const SECTION_HOTSPOTS: Readonly<Record<SectionHotspotId, AnchorName>> = {
  about: 'monitor',
  dr: 'holoTable',
  agent: 'agentOrb',
  certs: 'certWall',
  skills: 'shelf',
  contact: 'tablet',
};

/**
 * A clickable thing in the room.
 * - id: a HotspotId (typed as string for flexibility).
 * - kind: 'section' for the six section objects, 'era' for rack blades.
 * - label: short accessible name (used for aria/tooltip).
 * - object: the Object3D to raycast against (the experience tests it and its
 *   descendants). Must be in the scene graph.
 * - focus: WORLD-space camera position and look-at target used when this
 *   hotspot is focused.
 * - onFocus/onBlur: optional exhibit-side reactions (blade slides out, etc.).
 */
export interface Hotspot {
  id: string;
  kind: 'section' | 'era';
  label: string;
  object: THREE.Object3D;
  focus: { position: THREE.Vector3; target: THREE.Vector3 };
  onFocus?(): void;
  onBlur?(): void;
}

/** Returned by createExhibits(anchors, profile, q) in src/exhibits/index.ts. */
export interface ExhibitsModule {
  group: THREE.Group;
  hotspots: Hotspot[];
  update(t: number, dt: number): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Experience (T3)
// ---------------------------------------------------------------------------

/**
 * Returned by createExperience(opts) in src/experience/index.ts.
 * - start(): begin the render loop.
 * - focus(id): move the camera to a hotspot's focus pose and show its UI
 *   panel; focus(null) returns to CAMERA_HOME and closes panels.
 * - dispose(): stop the loop, remove listeners, dispose renderer + modules.
 */
export interface Experience {
  start(): void;
  focus(id: string | null): void;
  dispose(): void;
}
