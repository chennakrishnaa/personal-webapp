/**
 * Server rack with one hot-swap blade per career era (profile order, top to
 * bottom). Each blade is its own hotspot; focus slides it out and brightens it.
 */
import * as THREE from 'three';
import type { Hotspot } from '../contract';
import type { Profile } from '../content/types';
import type { Built } from './desk';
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
  roundedBox,
  screenMaterial,
  type ExhibitCtx,
} from './util';

const RACK_W = 0.6;
const RACK_D = 0.6;
const RACK_H = 2.0;
const BLADE_H = 0.17;
const BLADE_STEP = 0.19;
const BLADE_TOP = 1.62;
const SLIDE = 0.25;

/** Static decorative panel (switch, blanks, UPS) drawn on a canvas. */
function panelScreen(kind: 'switch' | 'blank' | 'ups', c: ExhibitCtx) {
  const s = createScreen(800, 80, c.texScale);
  s.draw((g, w, h) => {
    g.fillStyle = '#10141a';
    g.fillRect(0, 0, w, h);
    if (kind === 'switch') {
      for (let i = 0; i < 24; i++) {
        const x = 40 + i * 28 + Math.floor(i / 6) * 10;
        g.fillStyle = '#05070a';
        g.fillRect(x, 22, 22, 30);
        g.fillStyle = i % 5 === 3 ? PALETTE.ember : i % 3 === 0 ? 'rgba(95,212,255,0.35)' : PALETTE.cyan;
        g.fillRect(x + 2, 58, 8, 4);
      }
    } else if (kind === 'blank') {
      g.fillStyle = '#07090c';
      for (let i = 0; i < 40; i++) g.fillRect(30 + i * 19, 20, 10, h - 40);
    } else {
      g.fillStyle = '#05070a';
      g.fillRect(30, 14, 200, h - 28);
      g.fillStyle = PALETTE.cyan;
      for (let i = 0; i < 5; i++) g.fillRect(44 + i * 36, 30, 26, h - 60);
      g.fillStyle = '#07090c';
      for (let i = 0; i < 26; i++) g.fillRect(270 + i * 19, 20, 10, h - 40);
    }
  });
  return s;
}

export function buildRack(anchor: THREE.Object3D, profile: Profile, c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:rack';
  const frameMat = bodyMat(PALETTE.graphite, 0.4, 0.7);
  const railMat = bodyMat(0x2b313b, 0.35, 0.8);
  const handleMat = bodyMat(0x8a93a0, 0.25, 0.9);

  // Frame: four posts, top cap and plinth.
  const postGeo = new THREE.BoxGeometry(0.035, RACK_H - 0.08, 0.035);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const p = new THREE.Mesh(postGeo, frameMat);
      p.position.set((x * (RACK_W - 0.035)) / 2, RACK_H / 2, (z * (RACK_D - 0.035)) / 2);
      root.add(p);
    }
  }
  const cap = new THREE.Mesh(roundedBox(RACK_W + 0.01, RACK_D + 0.01, 0.04, 0.01), frameMat);
  cap.rotation.x = -Math.PI / 2;
  cap.position.y = RACK_H - 0.02;
  const plinth = new THREE.Mesh(roundedBox(RACK_W + 0.01, RACK_D + 0.01, 0.06, 0.01), frameMat);
  plinth.rotation.x = -Math.PI / 2;
  plinth.position.y = 0.03;
  root.add(cap, plinth);
  // Side rails (open sides) and front mounting rails.
  const sideRailGeo = new THREE.BoxGeometry(0.02, 0.02, RACK_D - 0.04);
  for (const y of [0.5, 1.0, 1.5]) {
    for (const x of [-1, 1]) {
      const r = new THREE.Mesh(sideRailGeo, frameMat);
      r.position.set((x * (RACK_W - 0.035)) / 2, y, 0);
      root.add(r);
    }
  }
  const mountGeo = new THREE.BoxGeometry(0.02, RACK_H - 0.12, 0.012);
  for (const x of [-1, 1]) {
    const m = new THREE.Mesh(mountGeo, railMat);
    m.position.set(x * 0.262, RACK_H / 2, RACK_D / 2 - 0.045);
    root.add(m);
    // Thin light line on the inside face of each front post.
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.003, RACK_H - 0.2, 0.003), glowMat(PALETTE.cyan, 0.85));
    line.position.set((x * (RACK_W - 0.035)) / 2, RACK_H / 2, RACK_D / 2 + 0.0015);
    root.add(line);
  }
  // Dark back panel and a few cable runs.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(RACK_W - 0.04, RACK_H - 0.1), new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.9 }));
  back.position.set(0, RACK_H / 2, -RACK_D / 2 + 0.03);
  root.add(back);
  const cableMat = bodyMat(0x101318, 0.8, 0.1);
  [-0.2, -0.17, 0.19].forEach((x, i) => {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, RACK_H - 0.15, 8), i === 2 ? glowMat(PALETTE.ember, 0.6) : cableMat);
    cable.position.set(x, RACK_H / 2, -RACK_D / 2 + 0.06);
    root.add(cable);
  });

  // Static 1U/2U units: switch at top, blanks and UPS below the blades.
  const unit = (kind: 'switch' | 'blank' | 'ups', y: number, h: number) => {
    const g = new THREE.Group();
    const bodyM = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.5), railMat);
    bodyM.position.z = 0.0;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.5, h), screenMaterial(panelScreen(kind, c), { fallback: 0x10141a }));
    front.position.z = 0.251;
    g.add(bodyM, front);
    g.position.set(0, y, 0.0);
    root.add(g);
  };
  unit('switch', 1.86, 0.05);
  unit('switch', 1.8, 0.05);
  unit('blank', 0.66, 0.08);
  unit('blank', 0.56, 0.08);
  unit('blank', 0.46, 0.08);
  unit('ups', 0.24, 0.2);

  // Blades.
  const hotspots: Hotspot[] = [];
  const blades: {
    group: THREE.Group;
    face: THREE.MeshBasicMaterial;
    leds: THREE.MeshBasicMaterial[];
    slide: number;
    target: number;
    seed: number;
  }[] = [];
  const bodyGeo = new THREE.BoxGeometry(0.5, BLADE_H - 0.01, 0.5);
  const bezelGeo = roundedBox(0.52, BLADE_H, 0.022, 0.008);
  const handleBar = new THREE.BoxGeometry(0.012, 0.12, 0.012);
  const standoff = new THREE.BoxGeometry(0.012, 0.012, 0.03);
  const ledGeo = new THREE.BoxGeometry(0.006, 0.022, 0.003);

  profile.eras.forEach((era, i) => {
    const y = BLADE_TOP - i * BLADE_STEP;
    const group = new THREE.Group();
    group.name = `blade:${era.id}`;
    group.position.set(0, y, 0);
    group.userData.eraId = era.id;

    const bodyM = new THREE.Mesh(bodyGeo, railMat);
    const bezel = new THREE.Mesh(bezelGeo, frameMat);
    bezel.position.z = 0.262;
    group.add(bodyM, bezel);

    // Front label.
    const s = createScreen(1000, 330, c.texScale);
    s.lines = [era.company, era.role, era.period];
    s.draw((g, w, h) => {
      g.fillStyle = '#0c1016';
      g.fillRect(0, 0, w, h);
      // Accent bar and subtle gradient wash.
      const wash = g.createLinearGradient(0, 0, w, 0);
      wash.addColorStop(0, hexWithAlpha(era.accent, 0.16));
      wash.addColorStop(0.6, hexWithAlpha(era.accent, 0.02));
      g.fillStyle = wash;
      g.fillRect(0, 0, w, h);
      g.fillStyle = era.accent;
      g.fillRect(0, 0, 10, h);
      g.textBaseline = 'alphabetic';
      g.fillStyle = hexWithAlpha(era.accent, 0.9);
      g.font = `500 26px ${MONO}`;
      g.fillText(`BAY ${String(i + 1).padStart(2, '0')}`, 44, 56);
      g.fillStyle = PALETTE.text;
      fitText(g, era.company, 44, 148, w - 90, 76, 700);
      g.fillStyle = '#c3cad4';
      fitText(g, era.role, 44, 214, w - 90, 44, 500, FONT);
      g.fillStyle = era.accent;
      fitText(g, era.period, 44, 284, w - 90, 40, 600, MONO);
    });
    const faceMat = screenMaterial(s);
    faceMat.color.setScalar(0.7);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.39 * (330 / 1000)), faceMat);
    face.position.set(-0.05, 0, 0.2745);
    group.add(face);

    // Status LED strip in the era accent.
    const leds: THREE.MeshBasicMaterial[] = [];
    for (let k = 0; k < 4; k++) {
      const m = glowMat(era.accent);
      const led = new THREE.Mesh(ledGeo, m);
      led.position.set(0.168, 0.042 - k * 0.028, 0.2745);
      group.add(led);
      leds.push(m);
    }
    // Handle.
    const bar = new THREE.Mesh(handleBar, handleMat);
    bar.position.set(0.215, 0, 0.3);
    const s1 = new THREE.Mesh(standoff, handleMat);
    s1.position.set(0.215, 0.05, 0.285);
    const s2 = s1.clone();
    s2.position.y = -0.05;
    group.add(bar, s1, s2);

    root.add(group);
    const blade = { group, face: faceMat, leds, slide: 0, target: 0, seed: i * 1.7 };
    blades.push(blade);

    hotspots.push({
      id: `era:${era.id}`,
      kind: 'era',
      label: `${era.company}, ${era.role}, ${era.period}`,
      object: group,
      focus: focusFromLocal(anchor, [0.2, y + 0.12, RACK_D / 2 + SLIDE + 0.72], [-0.03, y, RACK_D / 2 + SLIDE]),
      onFocus: () => {
        blade.target = 1;
        if (c.q.reducedMotion) blade.slide = 1;
      },
      onBlur: () => {
        blade.target = 0;
        if (c.q.reducedMotion) blade.slide = 0;
      },
    });
  });

  const ledTicker = new Ticker(c.redrawInterval);
  const update = (t: number, dt: number) => {
    const blink = !c.q.reducedMotion && ledTicker.due(dt);
    for (const b of blades) {
      if (c.q.reducedMotion) b.slide = b.target;
      else b.slide += (b.target - b.slide) * Math.min(1, dt * 6);
      if (Math.abs(b.slide - b.target) < 0.001) b.slide = b.target;
      const e = b.slide * b.slide * (3 - 2 * b.slide);
      b.group.position.z = e * SLIDE;
      b.face.color.setScalar(0.7 + 0.3 * e);
      if (blink) {
        b.leds.forEach((m, k) => {
          const on = Math.sin(t * (2 + k) + b.seed * (k + 1)) > -0.3 || b.target === 1;
          m.opacity = on ? 1 : 0.25;
          m.transparent = true;
        });
      }
    }
  };

  anchor.add(root);
  return { root, hotspots, update };
}
