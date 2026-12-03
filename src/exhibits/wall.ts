/**
 * Wall exhibits: backlit certification frames (right wall) and skill slabs on
 * the left-wall shelf.
 */
import * as THREE from 'three';
import type { Hotspot } from '../contract';
import type { Certification, Profile } from '../content/types';
import type { Built } from './desk';
import {
  FONT,
  MONO,
  PALETTE,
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

/** Text lines shown on a certification frame: issuer and name only, no status wording. */
export function certLines(cert: Certification): string[] {
  return [cert.issuer, cert.name];
}

export function buildCerts(anchor: THREE.Object3D, profile: Profile, c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:certs';
  const certs = profile.certifications;
  const FW = 0.46;
  const FH = 0.54;
  const perRow = 3;
  const rows = Math.ceil(certs.length / perRow);
  const frameMat = bodyMat(PALETTE.graphite, 0.35, 0.7);
  let disposed = false;
  const pending: HTMLImageElement[] = [];
  const frameGeo = roundedBox(FW, FH, 0.03, 0.012);
  // Soft backlight glow texture shared by all frames.
  const glow = createScreen(256, 300, c.texScale);
  glow.draw((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 40;
    ctx.fillStyle = '#ffffff';
    rr(ctx, 46, 46, w - 92, h - 92, 12);
    ctx.fill();
    ctx.fill();
  });

  certs.forEach((cert, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, certs.length - row * perRow);
    const col = i - row * perRow;
    const x = (col - (inRow - 1) / 2) * (FW + 0.08);
    const y = ((rows - 1) / 2 - row) * (FH + 0.08);
    const accent = PALETTE.cyan;

    const g = new THREE.Group();
    g.name = `cert:${cert.id}`;
    g.position.set(x, y, 0);
    // Backlight halo on the wall.
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(FW * 1.55, FH * 1.5),
      new THREE.MeshBasicMaterial({ color: accent, map: glow.texture, transparent: true, opacity: glow.texture ? 0.55 : 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    halo.position.z = 0.003;
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.z = 0.02;
    g.add(halo, frame);

    const lines = certLines(cert);
    const s = createScreen(600, 700, c.texScale);
    s.lines = lines;
    const paint = (badge: HTMLImageElement | null) =>
      s.draw((ctx, w, h) => {
        ctx.fillStyle = '#0e141c';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = hexWithAlpha(PALETTE.cyan, 0.9);
        ctx.fillRect(0, 0, w, 8);
        ctx.textBaseline = 'alphabetic';
        if (badge) {
          // Badge in the upper two thirds, issuer and name below it.
          // Same slight dim for every badge so white areas stay under the bloom threshold.
          const size = 390;
          ctx.globalAlpha = 0.82;
          ctx.drawImage(badge, (w - size) / 2, 34, size, size);
          ctx.globalAlpha = 1;
          ctx.fillStyle = PALETTE.muted;
          ctx.textAlign = 'center';
          fitText(ctx, cert.issuer.toUpperCase(), w / 2, 474, w - 72, 24, 500, MONO);
          ctx.fillStyle = PALETTE.text;
          ctx.font = `700 40px ${FONT}`;
          const nameLines = wrap(ctx, cert.name, w - 72).slice(0, 3);
          nameLines.forEach((l, k) => fitText(ctx, l, w / 2, 532 + k * 50, w - 72, 40, 700));
          ctx.textAlign = 'left';
          return;
        }
        ctx.fillStyle = PALETTE.muted;
        fitText(ctx, cert.issuer.toUpperCase(), 44, 84, w - 88, 26, 500, MONO);
        // Name block centred vertically in the space below the issuer line.
        ctx.fillStyle = PALETTE.text;
        ctx.font = `700 50px ${FONT}`;
        const nameLines = wrap(ctx, cert.name, w - 88).slice(0, 7);
        const lh = 62;
        const top = 120;
        const bottom = h - 40;
        const y0 = Math.max(top, top + (bottom - top - nameLines.length * lh) / 2) + 46;
        nameLines.forEach((l, k) => ctx.fillText(l, 44, y0 + k * lh));
      });
    // Text-only frame first; the badge (if any) is drawn once its image has loaded.
    paint(null);
    if (cert.badge && s.g && typeof Image !== 'undefined') {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!disposed) paint(img);
      };
      img.onerror = () => {}; // keep the text-only frame
      img.src = cert.badge;
      pending.push(img);
    }
    const faceMat = screenMaterial(s);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(FW - 0.05, (FW - 0.05) * (700 / 600)), faceMat);
    face.position.z = 0.0355;
    face.userData.lines = lines;
    if (cert.badge) face.userData.badge = cert.badge;
    face.name = `cert-face:${cert.id}`;
    g.add(face);
    // Light line under each frame.
    const line = new THREE.Mesh(new THREE.BoxGeometry(FW * 0.7, 0.003, 0.003), glowMat(PALETTE.cyan));
    line.position.set(0, -FH / 2 - 0.018, 0.02);
    g.add(line);
    root.add(g);
  });

  anchor.add(root);
  const hotspot: Hotspot = {
    id: 'certs',
    kind: 'section',
    label: 'Certifications',
    object: root,
    focus: focusFromLocal(anchor, [0, 0, 1.9], [0, 0, 0]),
  };
  return {
    root,
    hotspots: [hotspot],
    update: () => {},
    dispose: () => {
      disposed = true;
      for (const img of pending) {
        img.onload = null;
        img.onerror = null;
      }
      pending.length = 0;
    },
  };
}

export function buildShelf(anchor: THREE.Object3D, profile: Profile, c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:skills';
  const slabs: { title: string; items: string[]; accent: string }[] = [
    ...profile.skills.map((s) => ({ title: s.title, items: s.items, accent: PALETTE.cyan })),
    { title: 'Domains', items: profile.domains.map((d) => d.name), accent: PALETTE.ember },
  ];
  const SW = 0.25;
  const SH = 0.34;
  const stepX = SW + 0.03;
  const totalW = slabs.length * stepX + 0.04;

  // Thin plinth with a front light line so the slabs sit on something even without a shelf.
  const plinth = new THREE.Mesh(roundedBox(totalW, 0.26, 0.02, 0.008), bodyMat(PALETTE.graphite2, 0.4, 0.6));
  plinth.rotation.x = -Math.PI / 2;
  plinth.position.set(0, 0.01, 0);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(totalW - 0.02, 0.003, 0.003), glowMat(PALETTE.cyan, 0.9));
  lip.position.set(0, 0.012, 0.131);
  root.add(plinth, lip);

  const slabGeo = roundedBox(SW, SH, 0.022, 0.01);
  const slabMat = bodyMat(PALETTE.graphite, 0.3, 0.7);
  slabs.forEach((s, i) => {
    const g = new THREE.Group();
    g.position.set((i - (slabs.length - 1) / 2) * stepX, 0.02 + SH / 2, 0);
    g.rotation.x = -0.06;
    const body = new THREE.Mesh(slabGeo, slabMat);
    const scr = createScreen(400, 560, c.texScale);
    const maxItems = 10;
    const shown = s.items.slice(0, maxItems);
    scr.lines = [s.title, ...shown];
    scr.draw((ctx, w, h) => {
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = s.accent;
      ctx.fillRect(0, 0, w, 6);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = PALETTE.text;
      fitText(ctx, s.title, 28, 64, w - 56, 38, 700);
      ctx.fillStyle = hexWithAlpha(s.accent, 0.8);
      ctx.fillRect(28, 82, 56, 3);
      let y = 124;
      let drawn = 0;
      for (const it of shown) {
        ctx.font = `400 24px ${FONT}`;
        const ls = wrap(ctx, it, w - 70);
        if (y + (ls.length - 1) * 28 > h - 56) break;
        ctx.fillStyle = s.accent;
        ctx.fillRect(28, y - 9, 6, 6);
        ctx.fillStyle = '#c9d0da';
        ls.forEach((l, k) => fitText(ctx, l, 44, y + k * 28, w - 70, 24, 400));
        y += ls.length * 28 + 14;
        drawn++;
      }
      const rest = s.items.length - drawn;
      if (rest > 0) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `500 22px ${MONO}`;
        ctx.fillText(`+${rest} more`, 44, y);
      }
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(SW - 0.02, (SW - 0.02) * (560 / 400)), screenMaterial(scr));
    face.position.z = 0.0115;
    face.userData.lines = scr.lines;
    g.add(body, face);
    root.add(g);
  });

  anchor.add(root);
  const hotspot: Hotspot = {
    id: 'skills',
    kind: 'section',
    label: 'Skills and domains',
    object: root,
    focus: focusFromLocal(anchor, [0, 0.27, 1.42], [0, 0.16, 0]),
  };
  return { root, hotspots: [hotspot], update: () => {} };
}
