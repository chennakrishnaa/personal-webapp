/**
 * Shared helpers for the exhibits: palette, canvas-backed screens (guarded so
 * they degrade to plain colour when no DOM canvas exists, e.g. in unit tests),
 * focus-pose maths and disposal.
 */
import * as THREE from 'three';
import type { Hotspot, Quality } from '../contract';

export const PALETTE = {
  graphite: 0x0e1116,
  graphite2: 0x171b22,
  graphite3: 0x222833,
  metal: 0x3a414d,
  cyan: '#5fd4ff',
  ember: '#ff8a4c',
  text: '#e8ecf1',
  muted: '#8a94a3',
  bg: '#0b0e13',
} as const;

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/** Focus camera bounds (world space). */
export const FOCUS_BOUNDS = { minX: -3.8, maxX: 3.8, minY: 0.4, maxY: 2.8, minZ: -2.8, maxZ: 2.8 } as const;

export interface ExhibitCtx {
  q: Quality;
  /** Texture scale: 1 on high tier, 0.5 on low. */
  texScale: number;
  /** Seconds between redraws of animated canvases. */
  redrawInterval: number;
}

export function makeCtx(q: Quality): ExhibitCtx {
  return { q, texScale: q.tier === 'low' ? 0.5 : 1, redrawInterval: q.tier === 'low' ? 0.2 : 0.1 };
}

/**
 * A canvas texture of a given logical size. `ctx` is null when there is no
 * DOM (tests); drawing is then skipped and `texture` is null.
 */
export interface Screen {
  canvas: HTMLCanvasElement | null;
  g: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture | null;
  /** Logical width/height; drawing code works in these units. */
  w: number;
  h: number;
  /** Text lines drawn on this screen (kept for tests and accessibility checks). */
  lines: string[];
  draw(fn: (g: CanvasRenderingContext2D, w: number, h: number) => void): void;
}

export function createScreen(w: number, h: number, scale: number): Screen {
  let canvas: HTMLCanvasElement | null = null;
  let g: CanvasRenderingContext2D | null = null;
  let texture: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    try {
      canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      g = canvas.getContext('2d');
    } catch {
      g = null;
    }
    if (g && canvas) {
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
    }
  }
  const screen: Screen = {
    canvas,
    g,
    texture,
    w,
    h,
    lines: [],
    draw(fn) {
      if (!g) return;
      g.save();
      g.setTransform(scale, 0, 0, scale, 0, 0);
      fn(g, w, h);
      g.restore();
      if (texture) texture.needsUpdate = true;
    },
  };
  return screen;
}

/** Unlit material showing a screen (or a flat colour without DOM). */
export function screenMaterial(s: Screen, opts: { transparent?: boolean; fallback?: THREE.ColorRepresentation } = {}): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: s.texture,
    color: s.texture ? 0xffffff : (opts.fallback ?? 0x1a2230),
    transparent: opts.transparent ?? false,
    toneMapped: false,
  });
}

/** Rounded rectangle path. */
export function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Draw text shrunk to fit maxW. Returns the width used. */
export function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, weight = 500, family = FONT): number {
  let s = size;
  g.font = `${weight} ${s}px ${family}`;
  while (g.measureText(text).width > maxW && s > 8) {
    s -= 1;
    g.font = `${weight} ${s}px ${family}`;
  }
  g.fillText(text, x, y);
  return g.measureText(text).width;
}

/** Word-wrap text into lines that fit maxW at the current font. */
export function wrap(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}

export function hexWithAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * World-space focus pose from a camera position and target given in the
 * anchor's local space. Clamped to FOCUS_BOUNDS.
 */
export function focusFromLocal(anchor: THREE.Object3D, camLocal: THREE.Vector3Tuple, targetLocal: THREE.Vector3Tuple): Hotspot['focus'] {
  anchor.updateWorldMatrix(true, false);
  const position = anchor.localToWorld(new THREE.Vector3(...camLocal));
  const target = anchor.localToWorld(new THREE.Vector3(...targetLocal));
  const b = FOCUS_BOUNDS;
  position.set(
    THREE.MathUtils.clamp(position.x, b.minX, b.maxX),
    THREE.MathUtils.clamp(position.y, b.minY, b.maxY),
    THREE.MathUtils.clamp(position.z, b.minZ, b.maxZ),
  );
  return { position, target };
}

/** Dispose every geometry, material and texture under root, then detach it. */
export function disposeTree(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    const mat = (m as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) mat.forEach((x) => mats.add(x));
    else if (mat) mats.add(mat);
  });
  for (const m of mats) {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
    m.dispose();
  }
  for (const g of geos) g.dispose();
  root.removeFromParent();
}

/** Standard graphite body material. */
export function bodyMat(color: number = PALETTE.graphite2, roughness = 0.45, metalness = 0.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/** Emissive "light line" material. */
export function glowMat(color: THREE.ColorRepresentation, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
}

/** Rounded box via ExtrudeGeometry: width w, height h, depth d, corner radius r. Centred. */
export function roundedBox(w: number, h: number, d: number, r: number, segs = 4): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const bev = Math.min(r * 0.5, d * 0.25);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: d - bev * 2,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: segs,
  });
  geo.translate(0, 0, -(d - bev * 2) / 2);
  return geo;
}

/** Throttled redraw helper. */
export class Ticker {
  private acc = Infinity;
  constructor(private interval: number) {}
  due(dt: number): boolean {
    this.acc += dt;
    if (this.acc >= this.interval) {
      this.acc = 0;
      return true;
    }
    return false;
  }
}
