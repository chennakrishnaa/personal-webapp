/**
 * Camera rig maths. Pure functions plus a small stateful rig that owns no DOM.
 *
 * The rig blends three things every frame:
 *  1. a base pose (home, a hotspot focus pose, or an in-flight interpolation),
 *  2. a damped pointer parallax offset (home only, off with reduced motion),
 *  3. a damped free-look yaw/pitch from dragging (home only), which springs
 *     back to zero when the pointer is released.
 */
import * as THREE from 'three';

export interface Pose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** Smooth ease in-out (cubic). Clamps t to [0, 1]. */
export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Frame-rate independent exponential damping of a scalar toward a goal. */
export function damp(current: number, goal: number, lambda: number, dt: number): number {
  return current + (goal - current) * (1 - Math.exp(-lambda * dt));
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export const FLIGHT_SECONDS = 1.2;
export const YAW_LIMIT = 0.55; // radians either side of home
export const PITCH_LIMIT = 0.22;
export const PARALLAX = { x: 0.14, y: 0.07 } as const; // metres at full pointer deflection
export const DRAG_RADIANS_PER_PX = 0.0035;

/** Interpolate between two poses with eased progress p in [0, 1]. Writes into out. */
export function lerpPose(from: Pose, to: Pose, p: number, out: Pose): Pose {
  const e = easeInOutCubic(p);
  out.position.lerpVectors(from.position, to.position, e);
  out.target.lerpVectors(from.target, to.target, e);
  // A slight lift mid-flight so the camera arcs instead of sliding through furniture.
  out.position.y += Math.sin(Math.PI * e) * 0.12 * Math.min(1, from.position.distanceTo(to.position) / 3);
  return out;
}

/** Rotate the look direction (target - position) by yaw about world Y and pitch about the camera's right axis. */
export function applyLook(pose: Pose, yaw: number, pitch: number, outTarget: THREE.Vector3): THREE.Vector3 {
  const dir = outTarget.subVectors(pose.target, pose.position);
  if (yaw !== 0) dir.applyAxisAngle(UP, yaw);
  if (pitch !== 0) {
    RIGHT.crossVectors(dir, UP).normalize();
    if (RIGHT.lengthSq() > 0) dir.applyAxisAngle(RIGHT, pitch);
  }
  return dir.add(pose.position);
}

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3();

export class CameraRig {
  readonly home: Pose;
  private base: Pose;
  private from: Pose;
  private to: Pose;
  private flightT = 1;
  private atHome = true;
  private reducedMotion: boolean;

  /** Pointer position in NDC, [-1, 1]. */
  private pointer = new THREE.Vector2();
  private parallax = new THREE.Vector2();
  private yaw = 0;
  private pitch = 0;
  private yawGoal = 0;
  private pitchGoal = 0;
  private dragging = false;
  private tmpTarget = new THREE.Vector3();

  constructor(home: Pose, reducedMotion: boolean) {
    this.home = { position: home.position.clone(), target: home.target.clone() };
    this.base = clonePose(home);
    this.from = clonePose(home);
    this.to = clonePose(home);
    this.reducedMotion = reducedMotion;
  }

  get isHome(): boolean {
    return this.atHome;
  }

  get flying(): boolean {
    return this.flightT < 1;
  }

  /** Fly (or cut) to a pose. Pass null to return home. */
  goTo(pose: Pose | null, instant = false): void {
    const dest = pose ?? this.home;
    this.atHome = pose === null;
    // Start from what the camera currently shows, including any look offset.
    this.from.position.copy(this.base.position);
    this.from.target.copy(applyLook(this.base, this.yaw, this.pitch, this.tmpTarget));
    this.to.position.copy(dest.position);
    this.to.target.copy(dest.target);
    this.yaw = this.pitch = this.yawGoal = this.pitchGoal = 0;
    if (instant || this.reducedMotion) {
      this.flightT = 1;
      this.base.position.copy(dest.position);
      this.base.target.copy(dest.target);
    } else {
      this.flightT = 0;
      this.base.position.copy(this.from.position);
      this.base.target.copy(this.from.target);
    }
  }

  setPointer(x: number, y: number): void {
    this.pointer.set(clamp(x, -1, 1), clamp(y, -1, 1));
  }

  beginDrag(): void {
    this.dragging = true;
  }

  /** Drag by a pixel delta. Only has effect at home. */
  drag(dxPx: number, dyPx: number): void {
    if (!this.atHome || this.flying) return;
    this.yawGoal = clamp(this.yawGoal + dxPx * DRAG_RADIANS_PER_PX, -YAW_LIMIT, YAW_LIMIT);
    this.pitchGoal = clamp(this.pitchGoal + dyPx * DRAG_RADIANS_PER_PX, -PITCH_LIMIT, PITCH_LIMIT);
  }

  endDrag(): void {
    this.dragging = false;
    this.yawGoal = 0;
    this.pitchGoal = 0;
  }

  /** Advance by dt seconds and write the result into the camera. */
  update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (this.flightT < 1) {
      this.flightT = Math.min(1, this.flightT + dt / FLIGHT_SECONDS);
      lerpPose(this.from, this.to, this.flightT, this.base);
    }
    const lookLambda = this.dragging ? 14 : 3.2;
    if (this.reducedMotion) {
      // No damping animation: snap look offsets, no parallax drift.
      this.yaw = this.yawGoal;
      this.pitch = this.pitchGoal;
      this.parallax.set(0, 0);
    } else {
      this.yaw = damp(this.yaw, this.yawGoal, lookLambda, dt);
      this.pitch = damp(this.pitch, this.pitchGoal, lookLambda, dt);
      const px = this.atHome && !this.flying ? this.pointer.x * PARALLAX.x : 0;
      const py = this.atHome && !this.flying ? this.pointer.y * PARALLAX.y : 0;
      this.parallax.set(damp(this.parallax.x, px, 2.5, dt), damp(this.parallax.y, py, 2.5, dt));
    }
    camera.position.copy(this.base.position);
    camera.position.x += this.parallax.x;
    camera.position.y += this.parallax.y;
    camera.lookAt(applyLook(this.base, this.yaw, this.pitch, this.tmpTarget));
  }
}

function clonePose(p: Pose): Pose {
  return { position: p.position.clone(), target: p.target.clone() };
}
