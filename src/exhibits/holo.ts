/**
 * Holo-table (cross-region DR): two independent clouds, AWS and GCP, each with
 * a primary region and a DR region. Replication and failover run region to
 * region inside each cloud and never cross between clouds. Floating metric
 * labels come from profile.flagships.dr.
 */
import * as THREE from 'three';
import type { Hotspot } from '../contract';
import type { Profile } from '../content/types';
import type { Built } from './desk';
import {
  FONT,
  PALETTE,
  bodyMat,
  createScreen,
  fitText,
  focusFromLocal,
  glowMat,
  hexWithAlpha,
  rr,
  screenMaterial,
  wrap,
  type ExhibitCtx,
} from './util';

const TOP_Y = 0.88;
const PROJ_Y = 1.16;

function additive(color: THREE.ColorRepresentation, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export function buildHolo(anchor: THREE.Object3D, profile: Profile, c: ExhibitCtx): Built {
  const root = new THREE.Group();
  root.name = 'exhibit:dr';
  const flag = profile.flagships.dr;
  const low = c.q.tier === 'low';

  // Table.
  const metal = bodyMat(PALETTE.graphite2, 0.35, 0.75);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.03, 64), metal);
  foot.position.y = 0.015;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, TOP_Y - 0.06, 48), metal);
  column.position.y = (TOP_Y - 0.06) / 2 + 0.03;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.6, 0.05, 96), bodyMat(PALETTE.graphite, 0.3, 0.7));
  top.position.y = TOP_Y - 0.025;
  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.615, 0.003, 8, 160), glowMat(PALETTE.cyan));
  edge.rotation.x = Math.PI / 2;
  edge.position.y = TOP_Y - 0.004;
  const columnLine = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.002, 6, 96), glowMat(PALETTE.cyan, 0.7));
  columnLine.rotation.x = Math.PI / 2;
  columnLine.position.y = TOP_Y - 0.09;
  root.add(foot, column, top, edge, columnLine);

  // Emitter disc with a radial grid.
  const disc = createScreen(1024, 1024, c.texScale);
  disc.draw((g, w, h) => {
    g.fillStyle = '#04090e';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
    grad.addColorStop(0, 'rgba(95,212,255,0.28)');
    grad.addColorStop(1, 'rgba(95,212,255,0.02)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(95,212,255,0.35)';
    g.lineWidth = 2;
    for (let r = 80; r < w / 2; r += 80) {
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80);
      g.lineTo(cx + Math.cos(a) * (w / 2 - 4), cy + Math.sin(a) * (w / 2 - 4));
      g.stroke();
    }
  });
  const emitter = new THREE.Mesh(new THREE.CircleGeometry(0.57, 96), screenMaterial(disc, { fallback: 0x0a2a38 }));
  emitter.rotation.x = -Math.PI / 2;
  emitter.position.y = TOP_Y + 0.001;
  root.add(emitter);

  // Light cone.
  const coneMat = additive(PALETTE.cyan, 0.02);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.5, 0.55, 64, 1, true), coneMat);
  cone.position.y = TOP_Y + 0.275;
  root.add(cone);

  // Projection.
  const proj = new THREE.Group();
  proj.position.y = PROJ_Y;
  root.add(proj);
  const fades: { mat: THREE.Material & { opacity: number }; base: number }[] = [];
  const fade = <M extends THREE.Material & { opacity: number }>(mat: M): M => {
    fades.push({ mat, base: mat.opacity });
    return mat;
  };
  const perRegion = low ? 28 : 56;
  let seed = 3;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Round point sprite shared by all point clouds.
  const dot = createScreen(64, 64, 1);
  dot.draw((g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.9)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
  });

  /** A text tag drawn on a transparent canvas; userData.lines keeps the text for tests. */
  const tag = (text: string, color: string, w: number, h: number, px: number, planeW: number, cloud: string) => {
    const s = createScreen(w, h, c.texScale);
    s.lines = [text];
    s.draw((g, cw, ch) => {
      g.clearRect(0, 0, cw, ch);
      g.fillStyle = 'rgba(8,12,18,0.72)';
      rr(g, 4, 4, cw - 8, ch - 8, ch * 0.2);
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = PALETTE.text;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, text, cw / 2, ch / 2 + 2, cw - 28, px, 700);
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeW * (h / w)), screenMaterial(s, { transparent: true, fallback: color }));
    mesh.userData = { holoLabel: true, cloud, lines: s.lines };
    return mesh;
  };

  // Two independent clouds. Each has its own primary and DR region; replication
  // and failover stay inside the cloud. Nothing crosses the divider at x = 0.
  const R = 0.085; // region disc radius
  const clouds = [
    { name: 'AWS', cx: -0.27, color: PALETTE.ember, phase: 0 },
    { name: 'GCP', cx: 0.27, color: PALETTE.cyan, phase: 3 },
  ];
  const period = 6;
  type CloudAnim = {
    rep: THREE.QuadraticBezierCurve3;
    fail: THREE.QuadraticBezierCurve3;
    streamPos: Float32Array;
    streamGeo: THREE.BufferGeometry;
    pulse: THREE.Mesh;
    pulseMat: THREE.MeshBasicMaterial;
    shock: THREE.Mesh;
    shockMat: THREE.MeshBasicMaterial;
    phase: number;
  };
  const anims: CloudAnim[] = [];
  const streamN = low ? 6 : 12;
  const white = new THREE.Color('#ffffff');

  for (const cl of clouds) {
    const group = new THREE.Group();
    group.name = `cloud:${cl.name}`;
    group.position.x = cl.cx;
    proj.add(group);
    const px = -0.12; // primary region, local x
    const dx = 0.12; // DR region, local x

    // Cloud boundary: faint tinted plate with an outline.
    const plateGeo = new THREE.PlaneGeometry(0.46, 0.28);
    const plate = new THREE.Mesh(plateGeo, fade(additive(cl.color, 0.035)));
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = -0.002;
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(plateGeo),
      fade(new THREE.LineBasicMaterial({ color: cl.color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
    );
    outline.rotation.x = -Math.PI / 2;
    outline.position.y = -0.002;
    group.add(plate, outline);

    // Region discs with environment points. The primary shows the fleet with
    // DR-enabled environments in white; the DR region holds their replicas.
    const drIdx: number[] = [];
    for (const [rx, isDr] of [
      [px, false],
      [dx, true],
    ] as const) {
      const ringA = new THREE.Mesh(new THREE.RingGeometry(R, R + 0.005, 80), fade(additive(cl.color, isDr ? 0.7 : 0.9)));
      ringA.rotation.x = -Math.PI / 2;
      ringA.position.x = rx;
      const ringB = new THREE.Mesh(new THREE.RingGeometry(R * 0.62, R * 0.62 + 0.003, 80), fade(additive(cl.color, 0.4)));
      ringB.rotation.x = -Math.PI / 2;
      ringB.position.set(rx, -0.03, 0);
      const disc2 = new THREE.Mesh(new THREE.CircleGeometry(R, 48), fade(additive(cl.color, isDr ? 0.05 : 0.08)));
      disc2.rotation.x = -Math.PI / 2;
      disc2.position.x = rx;
      group.add(ringA, ringB, disc2);

      const count = isDr ? Math.max(4, drIdx.length) : perRegion;
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const base = new THREE.Color(cl.color);
      for (let i = 0; i < count; i++) {
        const rr2 = (R - 0.012) * Math.sqrt((i + 0.5) / count);
        const a = i * 2.39996;
        const enabled = isDr ? true : rnd() < 0.2;
        if (!isDr && enabled) drIdx.push(i);
        pos[i * 3] = rx + Math.cos(a) * rr2;
        pos[i * 3 + 1] = 0.012 + (!isDr && enabled ? 0.025 : rnd() * 0.01);
        pos[i * 3 + 2] = Math.sin(a) * rr2;
        const cc = isDr ? base.clone().lerp(white, 0.35) : enabled ? white : base;
        col.set([cc.r, cc.g, cc.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(
        geo,
        fade(new THREE.PointsMaterial({ size: 0.018, map: dot.texture, vertexColors: true, transparent: true, opacity: isDr ? 0.7 : 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
      );
      group.add(pts);

      const rl = tag(isDr ? 'DR region' : 'Primary region', cl.color, 400, 100, 58, 0.15, cl.name);
      rl.position.set(rx, -0.02, 0.17);
      rl.rotation.x = -0.25;
      group.add(rl);
    }

    // Cloud name above the pair.
    const cn = tag(cl.name, cl.color, 300, 120, 76, 0.14, cl.name);
    cn.position.set(0, 0.2, -0.02);
    cn.rotation.x = -0.15;
    group.add(cn);

    // Replication stream primary -> DR and the failover path, both local to this cloud.
    const rep = new THREE.QuadraticBezierCurve3(new THREE.Vector3(px, 0.04, 0), new THREE.Vector3(0, 0.15, -0.04), new THREE.Vector3(dx, 0.04, 0));
    const fail = new THREE.QuadraticBezierCurve3(new THREE.Vector3(px, 0.03, 0.03), new THREE.Vector3(0, 0.08, 0.1), new THREE.Vector3(dx, 0.03, 0.03));
    group.add(
      new THREE.Mesh(new THREE.TubeGeometry(rep, 48, 0.0022, 6), fade(additive(cl.color, 0.45))),
      new THREE.Mesh(new THREE.TubeGeometry(fail, 40, 0.0013, 6), fade(additive('#ffffff', 0.18))),
    );
    const streamPos = new Float32Array(streamN * 3);
    const streamGeo = new THREE.BufferGeometry();
    streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
    group.add(new THREE.Points(streamGeo, fade(new THREE.PointsMaterial({ color: '#e6f7ff', size: 0.024, map: dot.texture, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))));

    const pulseMat = additive('#ffffff', 0);
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), pulseMat);
    const shockMat = additive(cl.color, 0);
    const shock = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.048, 64), shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.set(dx, 0.02, 0);
    group.add(pulse, shock);
    anims.push({ rep, fail, streamPos, streamGeo, pulse, pulseMat, shock, shockMat, phase: cl.phase });
  }

  // Divider between the clouds.
  const divider = new THREE.Mesh(new THREE.PlaneGeometry(0.005, 0.26), fade(additive('#ffffff', 0.5)));
  divider.position.set(0, 0.1, 0);
  const dividerFloor = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.3), fade(additive('#ffffff', 0.3)));
  dividerFloor.rotation.x = -Math.PI / 2;
  proj.add(divider, dividerFloor);

  const p = new THREE.Vector3();
  const placeStreams = (t: number) => {
    for (const a of anims) {
      for (let i = 0; i < streamN; i++) {
        a.rep.getPoint((((i / streamN + (t + a.phase) * 0.14) % 1) + 1) % 1, p);
        a.streamPos.set([p.x, p.y, p.z], i * 3);
      }
      a.streamGeo.attributes.position!.needsUpdate = true;
    }
  };
  placeStreams(0);

  // Floating labels: title and one panel per metric.
  const labels = new THREE.Group();
  labels.position.y = 1.62;
  root.add(labels);
  const title = createScreen(1200, 120, c.texScale);
  title.lines = [flag.title];
  title.draw((g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = PALETTE.text;
    fitText(g, flag.title, w / 2, h / 2 - 10, w - 40, 60, 600);
    g.fillStyle = hexWithAlpha(PALETTE.cyan, 0.8);
    g.fillRect(w / 2 - 70, h - 14, 140, 4);
  });
  const titleMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.08), screenMaterial(title, { transparent: true }));
  titleMesh.position.y = 0.17;
  labels.add(titleMesh);

  const metrics = flag.metrics;
  const n = metrics.length;
  const pw = 0.23;
  const gap = 0.03;
  metrics.forEach((m, i) => {
    const s = createScreen(520, 270, c.texScale);
    s.lines = [m.value, m.label];
    s.draw((g, w, h) => {
      g.clearRect(0, 0, w, h);
      rr(g, 4, 4, w - 8, h - 8, 22);
      g.fillStyle = 'rgba(8,14,22,0.78)';
      g.fill();
      g.strokeStyle = hexWithAlpha(PALETTE.cyan, 0.55);
      g.lineWidth = 3;
      g.stroke();
      g.textBaseline = 'alphabetic';
      g.fillStyle = PALETTE.cyan;
      fitText(g, m.value, 36, 128, w - 72, 96, 700);
      g.fillStyle = PALETTE.text;
      g.font = `500 38px ${FONT}`;
      wrap(g, m.label, w - 72).slice(0, 2).forEach((l, k) => g.fillText(l, 36, 188 + k * 42));
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * (270 / 520)), screenMaterial(s, { transparent: true }));
    const x = (i - (n - 1) / 2) * (pw + gap);
    mesh.position.set(x, 0, -Math.abs(x) * 0.25);
    mesh.rotation.y = -x * 0.5;
    labels.add(mesh);
  });

  let intensity = 0.6;
  let target = 0.6;
  const apply = () => {
    for (const f of fades) f.mat.opacity = f.base * (0.45 + intensity * 0.75);
    coneMat.opacity = 0.012 + intensity * 0.022;
  };
  apply();
  const update = (t: number, dt: number) => {
    if (c.q.reducedMotion) {
      if (intensity !== target) {
        intensity = target;
        apply();
      }
      return;
    }
    if (Math.abs(target - intensity) > 0.001) {
      intensity += (target - intensity) * Math.min(1, dt * 4);
      apply();
    }
    placeStreams(t);
    proj.rotation.y = Math.sin(t * 0.15) * 0.1;
    // Failover pulse every 6 s in each cloud, half a period apart: a packet
    // travels primary -> DR inside the cloud, then a shock ring at the DR region.
    for (const a of anims) {
      const ph = (((t + a.phase) % period) + period) % period / period;
      if (ph < 0.3) {
        const k = ph / 0.3;
        a.fail.getPoint(k, a.pulse.position);
        a.pulseMat.opacity = Math.sin(k * Math.PI) * (0.6 + intensity * 0.4);
        a.shockMat.opacity = 0;
      } else if (ph < 0.55) {
        const k = (ph - 0.3) / 0.25;
        a.pulseMat.opacity = 0;
        a.shock.scale.setScalar(1 + k * 1.6);
        a.shockMat.opacity = (1 - k) * (0.5 + intensity * 0.5);
      } else {
        a.pulseMat.opacity = 0;
        a.shockMat.opacity = 0;
      }
    }
  };

  anchor.add(root);
  const hotspot: Hotspot = {
    id: 'dr',
    kind: 'section',
    label: flag.title,
    object: root,
    focus: focusFromLocal(anchor, [0, 1.78, 1.5], [0, 1.38, 0]),
    onFocus: () => (target = 1),
    onBlur: () => (target = 0.6),
  };
  return { root, hotspots: [hotspot], update };
}
