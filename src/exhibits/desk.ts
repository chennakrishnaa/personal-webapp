/**
 * Desk exhibits: ultrawide monitor (About), agent orb (Troubleshooting Agent)
 * and tablet (Contact). Built in each anchor's local space; y = 0 is the desk top.
 */
import * as THREE from 'three';
import type { Hotspot } from '../contract';
import type { Link, Profile } from '../content/types';
import {
  FONT,
  MONO,
  PALETTE,
  Ticker,
  bodyMat,
  createScreen,
  fitText,
  focusFromLocal,
  glowMat,
  hexWithAlpha,
  rr,
  roundedBox,
  screenMaterial,
  wrap,
  type ExhibitCtx,
} from './util';

export interface Built {
  root: THREE.Object3D;
  hotspots: Hotspot[];
  update(t: number, dt: number): void;
  /** Optional cleanup for work that outlives construction (e.g. pending image loads). */
  dispose?(): void;
}

/** Bend a plane (in XY) around a vertical axis so the edges come toward +z. */
function curvedPlane(w: number, h: number, radius: number, segs: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h, segs, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const a = x / radius;
    pos.setX(i, radius * Math.sin(a));
    pos.setZ(i, pos.getZ(i) + radius * (1 - Math.cos(a)));
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Monitor (About)
// ---------------------------------------------------------------------------

type Cell = 0 | 1 | 2 | 3; // healthy, updating, provisioning, replicating
const CELL_COLOURS: Record<Cell, string> = { 0: PALETTE.cyan, 1: PALETTE.ember, 2: '#c7d2e0', 3: '#7cf0c4' };
const CELL_NAMES: Record<Cell, string> = { 0: 'healthy', 1: 'updating', 2: 'provisioning', 3: 'replicating' };

export function buildMonitor(anchor: THREE.Object3D, profile: Profile, c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:about';

  const W = 1.0;
  const H = 0.38;
  const R = 1.6;
  const cy = 0.45;
  const body = bodyMat(PALETTE.graphite, 0.35, 0.7);
  const metal = bodyMat(0x5a6270, 0.3, 0.85);

  // Base plate and neck.
  const base = new THREE.Mesh(roundedBox(0.34, 0.24, 0.016, 0.04), metal);
  base.rotation.x = -Math.PI / 2;
  base.position.set(0, 0.008, -0.02);
  const neck = new THREE.Mesh(roundedBox(0.06, 0.34, 0.022, 0.01), metal);
  neck.position.set(0, 0.17, -0.09);
  neck.rotation.x = -0.12;
  const neckLine = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.26, 0.002), glowMat(PALETTE.cyan, 0.8));
  neckLine.position.set(0, 0.17, -0.077);
  neckLine.rotation.x = -0.12;
  root.add(base, neck, neckLine);

  // Housing (slightly larger curved shell) and screen.
  const shell = new THREE.Mesh(curvedPlane(W + 0.024, H + 0.024, R, 48), new THREE.MeshStandardMaterial({ color: PALETTE.graphite, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }));
  shell.position.set(0, cy, -0.008);
  const backShell = new THREE.Mesh(curvedPlane(W * 0.7, H * 0.7, R, 32), body);
  backShell.position.set(0, cy, -0.04);
  backShell.rotation.y = Math.PI;
  // Rim: thin top/bottom edges to give the panel thickness.
  const rimGeo = new THREE.BoxGeometry(W + 0.02, 0.004, 0.03);
  const rimTop = new THREE.Mesh(rimGeo, body);
  rimTop.position.set(0, cy + H / 2 + 0.012, -0.018);
  const rimBot = new THREE.Mesh(rimGeo, body);
  rimBot.position.set(0, cy - H / 2 - 0.012, -0.018);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.002, 0.002), glowMat(PALETTE.cyan));
  led.position.set(0, cy - H / 2 - 0.008, 0.002);
  root.add(shell, backShell, rimTop, rimBot, led);

  const screen = createScreen(1600, 608, c.texScale);
  const scr = new THREE.Mesh(curvedPlane(W, H, R, 48), screenMaterial(screen, { fallback: 0x0b1a26 }));
  scr.position.set(0, cy, 0);
  scr.name = 'about:screen';
  root.add(scr);

  // Environment grid state.
  const cols = 18;
  const rows = 7;
  const cells: Cell[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < cols * rows; i++) cells.push(rnd() < 0.8 ? 0 : (Math.floor(rnd() * 3) + 1) as Cell);
  let step = 0;

  screen.lines = [profile.name, profile.headline, profile.tagline, profile.location];
  const draw = () =>
    screen.draw((g, w, h) => {
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0d141d');
      bg.addColorStop(1, '#080b10');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      // Top bar.
      g.fillStyle = hexWithAlpha(PALETTE.cyan, 0.9);
      g.fillRect(0, 0, w, 4);
      g.textBaseline = 'alphabetic';
      g.fillStyle = PALETTE.muted;
      g.font = `500 22px ${MONO}`;
      g.fillText('CONTROL PLANE  /  ABOUT', 64, 60);

      // Identity block: name, headline, tagline (wrapped), location.
      // The status line is left off here: it starts with the headline.
      g.fillStyle = PALETTE.text;
      fitText(g, profile.name, 64, 160, 640, 80, 700);
      g.fillStyle = PALETTE.cyan;
      fitText(g, profile.headline, 64, 222, 640, 42, 500);
      // Tagline, wrapped; shrink the font until it fits in four lines.
      g.fillStyle = PALETTE.text;
      let size = 32;
      let lines: string[] = [];
      for (; size >= 22; size -= 1) {
        g.font = `400 ${size}px ${FONT}`;
        lines = wrap(g, profile.tagline, 640);
        if (lines.length <= 4) break;
      }
      const lh = Math.round(size * 1.35);
      lines.slice(0, 4).forEach((l, i) => g.fillText(l, 64, 284 + i * lh));
      // Location with a pin dot, below the tagline.
      const locY = 284 + Math.min(lines.length, 4) * lh + 34;
      g.fillStyle = PALETTE.ember;
      g.beginPath();
      g.arc(76, locY - 11, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = PALETTE.muted;
      fitText(g, profile.location, 100, locY, 600, 30, 400);

      // Divider.
      g.fillStyle = 'rgba(232,236,241,0.08)';
      g.fillRect(760, 40, 2, h - 80);

      // Grid panel.
      const gx = 810;
      const gy = 90;
      const cw = 38;
      const gap = 4;
      g.fillStyle = PALETTE.muted;
      g.font = `500 22px ${MONO}`;
      g.fillText('ENVIRONMENTS', gx, 60);
      const sweep = step % (cols + 6);
      for (let r = 0; r < rows; r++) {
        for (let k = 0; k < cols; k++) {
          const s = cells[r * cols + k]!;
          const x = gx + k * (cw + gap);
          const y = gy + r * (cw + gap);
          const lit = k === sweep ? 1 : 0.75;
          rr(g, x, y, cw, cw, 6);
          if (s === 2) {
            g.strokeStyle = hexWithAlpha(CELL_COLOURS[2], 0.8 * lit);
            g.lineWidth = 2;
            g.stroke();
          } else {
            g.fillStyle = hexWithAlpha(CELL_COLOURS[s], (s === 0 ? 0.35 : 0.85) * lit);
            g.fill();
          }
        }
      }
      // Sweep line.
      const sx = gx + sweep * (cw + gap) - gap / 2;
      if (sweep < cols) {
        g.fillStyle = hexWithAlpha(PALETTE.cyan, 0.9);
        g.fillRect(sx, gy - 10, 2, rows * (cw + gap) + 10);
      }
      // Legend.
      const ly = gy + rows * (cw + gap) + 46;
      g.font = `400 24px ${FONT}`;
      let lx = gx;
      for (const s of [0, 1, 2, 3] as Cell[]) {
        rr(g, lx, ly - 18, 20, 20, 4);
        if (s === 2) {
          g.strokeStyle = CELL_COLOURS[2];
          g.lineWidth = 2;
          g.stroke();
        } else {
          g.fillStyle = CELL_COLOURS[s];
          g.fill();
        }
        g.fillStyle = PALETTE.text;
        g.fillText(CELL_NAMES[s], lx + 30, ly);
        lx += 40 + g.measureText(CELL_NAMES[s]).width + 26;
      }
    });

  const tick = () => {
    step++;
    // A few cells move through the lifecycle: provisioning -> healthy, healthy -> updating -> healthy, etc.
    for (let n = 0; n < 4; n++) {
      const i = Math.floor(rnd() * cells.length);
      const s = cells[i]!;
      cells[i] = s === 0 ? ((rnd() < 0.5 ? 1 : 3) as Cell) : 0;
    }
  };

  draw();
  const ticker = new Ticker(c.redrawInterval);
  let stepAcc = 0;
  const update = (_t: number, dt: number) => {
    if (c.q.reducedMotion) return;
    stepAcc += dt;
    if (!ticker.due(dt)) return;
    if (stepAcc >= 0.5) {
      stepAcc = 0;
      tick();
    }
    draw();
  };

  anchor.add(root);
  const hotspot: Hotspot = {
    id: 'about',
    kind: 'section',
    label: `About ${profile.name}`,
    object: root,
    focus: focusFromLocal(anchor, [0, cy + 0.08, 1.05], [0, cy, 0]),
  };
  return { root, hotspots: [hotspot], update };
}

// ---------------------------------------------------------------------------
// Agent orb (Troubleshooting Agent)
// ---------------------------------------------------------------------------

export function buildAgent(anchor: THREE.Object3D, profile: Profile, c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:agent';
  const flag = profile.flagships.agent;
  const metric = flag.metrics[0];

  const metal = bodyMat(PALETTE.graphite2, 0.3, 0.8);
  const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.03, 48), metal);
  dock.position.y = 0.015;
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.0025, 8, 64), glowMat(PALETTE.cyan));
  dockRing.rotation.x = Math.PI / 2;
  dockRing.position.y = 0.031;
  root.add(dock, dockRing);

  const orbMat = new THREE.MeshStandardMaterial({
    color: 0x0a1a24,
    emissive: new THREE.Color(PALETTE.cyan),
    emissiveIntensity: 0.3,
    roughness: 0.1,
    metalness: 0.3,
    transparent: true,
    opacity: 0.6,
  });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 48, 32), orbMat);
  orb.position.y = 0.13;
  const coreMat = glowMat('#bfefff', 0.95);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), coreMat);
  core.position.y = 0.13;
  root.add(orb, core);

  // Orbiting rings with tool-call nodes.
  const rings: THREE.Group[] = [];
  const ringSpecs: { r: number; tilt: number; color: string; nodes: number }[] = [
    { r: 0.1, tilt: 0.5, color: PALETTE.cyan, nodes: 3 },
    { r: 0.13, tilt: -0.9, color: PALETTE.ember, nodes: 2 },
  ];
  for (const s of ringSpecs) {
    const g = new THREE.Group();
    g.position.y = 0.13;
    g.rotation.set(s.tilt, 0, s.tilt * 0.4);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(s.r, 0.0012, 6, 96), glowMat(s.color, 0.55));
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const spin = new THREE.Group();
    for (let i = 0; i < s.nodes; i++) {
      const a = (i / s.nodes) * Math.PI * 2;
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 8), glowMat(s.color));
      node.position.set(Math.cos(a) * s.r, 0, Math.sin(a) * s.r);
      spin.add(node);
    }
    g.add(spin);
    root.add(g);
    rings.push(spin);
  }

  // Readout panel on a small easel to the right.
  const screen = createScreen(640, 360, c.texScale);
  screen.lines = [flag.title, metric?.value ?? '', metric?.label ?? '', flag.role];
  screen.draw((g, w, h) => {
    g.fillStyle = '#0a0f15';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = hexWithAlpha(PALETTE.cyan, 0.5);
    g.lineWidth = 3;
    rr(g, 3, 3, w - 6, h - 6, 18);
    g.stroke();
    g.fillStyle = PALETTE.muted;
    g.textBaseline = 'alphabetic';
    fitText(g, flag.title.toUpperCase(), 36, 64, w - 72, 28, 500, MONO);
    if (metric) {
      g.fillStyle = PALETTE.cyan;
      fitText(g, metric.value, 36, 170, w - 72, 92, 700);
      g.fillStyle = PALETTE.text;
      g.font = `500 34px ${FONT}`;
      wrap(g, metric.label, w - 72).slice(0, 2).forEach((l, i) => g.fillText(l, 36, 226 + i * 40));
    }
    g.fillStyle = PALETTE.ember;
    fitText(g, flag.role, 36, h - 30, w - 72, 30, 600);
  });
  const panel = new THREE.Group();
  const frame = new THREE.Mesh(roundedBox(0.2, 0.118, 0.008, 0.008), metal);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.107), screenMaterial(screen));
  face.position.z = 0.0045;
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.006), metal);
  leg.position.set(0, -0.06, -0.02);
  leg.rotation.x = 0.5;
  panel.add(frame, face, leg);
  panel.position.set(0.23, 0.075, 0.03);
  panel.rotation.set(-0.25, -0.35, 0);
  root.add(panel);

  let boost = 0;
  let boostTarget = 0;
  const update = (t: number, dt: number) => {
    boost += (boostTarget - boost) * Math.min(1, dt * 4);
    if (c.q.reducedMotion) {
      orbMat.emissiveIntensity = 0.35 + boostTarget * 0.25;
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
    orbMat.emissiveIntensity = 0.22 + pulse * 0.25 + boost * 0.25;
    core.scale.setScalar(0.92 + pulse * 0.12);
    rings.forEach((r, i) => (r.rotation.y += dt * (0.6 + i * 0.35) * (1 + boost) * (i % 2 ? -1 : 1)));
  };

  anchor.add(root);
  const hotspot: Hotspot = {
    id: 'agent',
    kind: 'section',
    label: flag.title,
    object: root,
    focus: focusFromLocal(anchor, [0.1, 0.42, 0.76], [0.1, 0.1, 0]),
    onFocus: () => (boostTarget = 1),
    onBlur: () => (boostTarget = 0),
  };
  return { root, hotspots: [hotspot], update };
}

// ---------------------------------------------------------------------------
// Tablet (Contact)
// ---------------------------------------------------------------------------

function displayHref(l: Link): string {
  return l.href.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
}

export function buildTablet(anchor: THREE.Object3D, profile: Profile, links: readonly Link[], c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:contact';
  const shown = links.filter((l) => l.public === true);

  const TW = 0.32;
  const TD = 0.225;
  const tilt = new THREE.Group();
  tilt.rotation.x = -Math.PI / 2 + 0.16; // lie flat, raised slightly at the back
  tilt.position.set(0, 0.018, 0);
  const shell = new THREE.Mesh(roundedBox(TW, TD, 0.009, 0.014), bodyMat(0x2a303a, 0.35, 0.8));
  const glass = new THREE.Mesh(roundedBox(TW - 0.004, TD - 0.004, 0.002, 0.012), new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.1, metalness: 0.2 }));
  glass.position.z = 0.0045;
  tilt.add(shell, glass);
  // Wedge stand under the back edge.
  const wedge = new THREE.Mesh(new THREE.BoxGeometry(TW * 0.8, 0.02, 0.05), bodyMat(PALETTE.graphite, 0.6, 0.3));
  wedge.position.set(0, 0.01, -0.06);

  const screen = createScreen(1080, 760, c.texScale);
  screen.lines = [profile.name, ...shown.flatMap((l) => [l.label, displayHref(l)])];
  screen.draw((g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f1620');
    bg.addColorStop(1, '#090c11');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'alphabetic';
    g.fillStyle = PALETTE.muted;
    g.font = `500 28px ${MONO}`;
    g.fillText('CONTACT', 60, 80);
    g.fillStyle = PALETTE.text;
    fitText(g, profile.name, 60, 150, w - 120, 60, 700);
    g.fillStyle = hexWithAlpha(PALETTE.cyan, 0.8);
    g.fillRect(60, 180, 90, 4);
    const rowH = 165;
    const avail = h - 230;
    const step = Math.min(rowH, avail / Math.max(1, shown.length));
    shown.forEach((l, i) => {
      const y = 220 + i * step;
      rr(g, 60, y, w - 120, step - 20, 18);
      g.fillStyle = 'rgba(232,236,241,0.05)';
      g.fill();
      g.strokeStyle = 'rgba(95,212,255,0.25)';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = i % 2 ? PALETTE.ember : PALETTE.cyan;
      g.beginPath();
      g.arc(110, y + (step - 20) / 2, 12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = PALETTE.text;
      fitText(g, l.label, 150, y + (step - 20) / 2 - 6, w - 280, 54, 600);
      g.fillStyle = PALETTE.muted;
      fitText(g, displayHref(l), 150, y + (step - 20) / 2 + 42, w - 280, 36, 500, MONO);
      g.fillStyle = PALETTE.muted;
      g.font = `400 44px ${FONT}`;
      g.fillText('↗', w - 120, y + (step - 20) / 2 + 14);
    });
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(TW - 0.018, (TW - 0.018) * (760 / 1080)), screenMaterial(screen));
  face.position.z = 0.0058;
  tilt.add(face);
  root.add(wedge, tilt);

  anchor.add(root);
  const hotspot: Hotspot = {
    id: 'contact',
    kind: 'section',
    label: 'Contact',
    object: root,
    focus: focusFromLocal(anchor, [0, 0.58, 0.4], [0, 0.03, 0.01]),
  };
  return { root, hotspots: [hotspot], update: () => {} };
}
