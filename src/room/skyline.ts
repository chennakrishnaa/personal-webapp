/**
 * Night skyline outside the z = -3 glazing. Everything is cheap:
 * - sky dome: one shader draw (gradient, horizon glow, distant city carpet, sparse stars)
 * - three building layers: one instanced draw each, windows drawn in the shader
 * - elevated metro guideway + moving train, an expressway with light streaks
 * - aircraft warning lights on the tallest towers (one instanced draw)
 *
 * The world is "miniaturised" to stay inside the camera far plane (100 m):
 * the room floor is y = 0 and the city ground is far below, out of view.
 */
import * as THREE from 'three';
import type { Quality } from '../contract';
import { rng, trainTexture } from './textures';

const HAZE = new THREE.Color(0x1a1826);
const HORIZON = new THREE.Color(0x3b2a33);

const COMMON_GLSL = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;

// ---------------------------------------------------------------------------
// Sky dome
// ---------------------------------------------------------------------------

function createSky(radius: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x03050b) },
      uMid: { value: new THREE.Color(0x0a1122) },
      uHorizon: { value: HORIZON.clone() },
      uHaze: { value: HAZE.clone() },
      uWarm: { value: new THREE.Color(0xffa860) },
      uCool: { value: new THREE.Color(0xd8ecff) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uMid, uHorizon, uHaze, uWarm, uCool;
      varying vec3 vWorld;
      ${COMMON_GLSL}
      void main() {
        vec3 dir = normalize(vWorld - cameraPosition);
        float h = dir.y;
        vec3 col;
        if (h >= 0.0) {
          col = mix(uHorizon, uMid, smoothstep(0.0, 0.16, h));
          col = mix(col, uZenith, smoothstep(0.12, 0.65, h));
          // a faint warm band hugging the horizon (city light pollution)
          col += uWarm * 0.05 * exp(-h * 40.0);
          // sparse stars
          vec2 sc = floor(dir.xz / max(h, 0.05) * 90.0);
          float s = hash12(sc);
          col += vec3(0.5, 0.55, 0.7) * step(0.9985, s) * smoothstep(0.15, 0.5, h);
        } else {
          // Distant city carpet: project the view ray onto a ground plane far below.
          float H = 60.0;
          vec2 g = dir.xz * (H / max(-h, 0.004));
          vec2 c = g / 1.6;
          vec2 cell = floor(c);
          vec2 f = fract(c) - 0.5;
          float r = hash12(cell);
          float lit = step(r, 0.33);
          float dotShape = smoothstep(0.32, 0.0, length(f));
          vec3 lc = r < 0.24 ? uWarm : uCool;
          // streets: orange lines every few blocks
          vec2 sg = abs(fract(g / 14.0) - 0.5);
          float street = smoothstep(0.47, 0.5, max(sg.x, sg.y));
          float px = max(fwidth(c.x), fwidth(c.y));
          float aa = smoothstep(0.3, 1.0, px);
          vec3 lights = lc * lit * dotShape * 0.9 + uWarm * street * 0.35;
          vec3 avg = uWarm * 0.07 + uCool * 0.03;
          lights = mix(lights, avg, aa);
          col = uHaze * 0.55 + lights;
          // haze thickens toward the horizon
          float hz = smoothstep(-0.25, 0.0, h);
          col = mix(col, uHorizon * 1.1, hz * 0.85);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------

interface LayerSpec {
  count: number;
  zMin: number;
  zMax: number;
  xSpread: number;
  widthMin: number;
  widthMax: number;
  topMin: number;
  topMax: number;
  towerChance: number;
  towerTop: number;
  density: number;
  seed: number;
}

const BASE_Y = -70;

interface Tower {
  x: number;
  y: number;
  z: number;
}

function createBuildingLayer(spec: LayerSpec, timeUniform: { value: number }, towers: Tower[]): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const seeds = new Float32Array(spec.count);
  const tops = new Float32Array(spec.count);
  const r = rng(spec.seed);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uBody: { value: new THREE.Color(0x070910) },
      uWarm: { value: new THREE.Color(0xffc98a) },
      uCool: { value: new THREE.Color(0xdcecff) },
      uAccent: { value: new THREE.Color(0x5fd4ff) },
      uHaze: { value: HAZE.clone() },
      uCell: { value: new THREE.Vector2(0.42, 0.4) },
      uDensity: { value: spec.density },
      uFogDensity: { value: 0.011 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aTop;
      varying vec3 vWorld;
      varying vec3 vN;
      varying float vSeed;
      varying float vTop;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vN = normal;
        vSeed = aSeed;
        vTop = aTop;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDensity, uFogDensity;
      uniform vec3 uBody, uWarm, uCool, uAccent, uHaze;
      uniform vec2 uCell;
      varying vec3 vWorld;
      varying vec3 vN;
      varying float vSeed;
      varying float vTop;
      ${COMMON_GLSL}
      void main() {
        vec3 body = uBody * (0.8 + 0.4 * vSeed);
        // faint uplight from the streets far below
        body += vec3(0.03, 0.02, 0.025) * clamp((vTop - vWorld.y) / 60.0, 0.0, 1.0);
        vec3 col = body * 0.7;
        if (vN.y < 0.5) {
          bool front = abs(vN.z) > 0.5;
          float hc = front ? vWorld.x : vWorld.z;
          // Some towers have wide curtain-wall bays, others punched windows.
          vec2 cellSize = uCell * (vSeed > 0.6 ? vec2(1.6, 1.0) : vec2(1.0, 1.0));
          vec2 c = vec2(hc, vWorld.y - vTop) / cellSize;
          vec2 cell = floor(c);
          vec2 f = fract(c);
          float inset = vSeed > 0.6 ? 0.06 : 0.2;
          float frame = step(inset, f.x) * step(f.x, 1.0 - inset) * step(0.22, f.y) * step(f.y, 0.8);
          vec2 key = cell + vec2(vSeed * 113.0, front ? 0.0 : 57.0);
          float h = hash12(key);
          float occ = uDensity * (0.45 + 0.9 * fract(vSeed * 7.31));
          float lit = step(h, occ);
          // A few windows switch on and off slowly.
          float tw = hash12(key + 19.7);
          if (tw > 0.94) lit = step(0.45, fract(uTime * (0.015 + 0.03 * tw) + h * 5.0));
          float h2 = hash12(key + 3.3);
          vec3 wc = h2 < 0.62 ? uWarm : (h2 < 0.95 ? uCool : uAccent);
          wc *= 0.3 + 0.45 * hash12(key + 8.1);
          vec3 win = mix(body * 1.25 + vec3(0.002, 0.003, 0.006), wc, lit);
          vec3 facade = mix(body, win, frame);
          float px = max(fwidth(c.x), fwidth(c.y));
          float aa = smoothstep(0.35, 1.0, px);
          vec3 avg = body + (uWarm * 0.6 + uCool * 0.4) * occ * 0.18;
          col = mix(facade, avg, aa);
          // Crown light strip on a subset of towers.
          float crown = step(0.86, vSeed) * step(vTop - vWorld.y, 0.22) * step(0.06, vTop - vWorld.y);
          col = mix(col, vSeed > 0.93 ? uAccent * 0.8 : vec3(0.85, 0.9, 1.0) * 0.7, crown);
        }
        float d = distance(vWorld, cameraPosition);
        float fog = 1.0 - exp(-d * uFogDensity);
        col = mix(col, uHaze, fog);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, spec.count);
  const m = new THREE.Matrix4();
  const maxDist = 84;
  for (let i = 0; i < spec.count; i++) {
    const z = spec.zMin + (spec.zMax - spec.zMin) * r();
    const zAbs = Math.abs(z);
    const xLimit = Math.min(spec.xSpread, Math.sqrt(Math.max(1, maxDist * maxDist - z * z)));
    const x = (r() * 2 - 1) * xLimit;
    const w = spec.widthMin + (spec.widthMax - spec.widthMin) * r();
    const d = spec.widthMin + (spec.widthMax - spec.widthMin) * r();
    const tower = r() < spec.towerChance;
    let top = tower ? spec.towerTop * (0.7 + 0.3 * r()) : spec.topMin + (spec.topMax - spec.topMin) * Math.pow(r(), 1.6);
    // Keep the view straight ahead over nearby rooftops open.
    if (zAbs < 30 && Math.abs(x) < 7) top = Math.min(top, -6.5);
    const height = top - BASE_Y;
    m.makeScale(tower ? w * 0.75 : w, height, tower ? d * 0.75 : d);
    m.setPosition(x, BASE_Y, z);
    mesh.setMatrixAt(i, m);
    seeds[i] = r();
    tops[i] = top;
    if (tower || top > spec.topMax - 2) towers.push({ x, y: top, z });
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  geo.setAttribute('aTop', new THREE.InstancedBufferAttribute(tops, 1));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.name = `skyline-layer-${spec.seed}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Expressway light streaks
// ---------------------------------------------------------------------------

function createExpressway(z: number, y: number, timeUniform: { value: number }): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(170, 2.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: timeUniform,
      uHead: { value: new THREE.Color(0xfff2d8) },
      uTail: { value: new THREE.Color(0xff3a2a) },
      uLamp: { value: new THREE.Color(0xff9a4a) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uHead, uTail, uLamp;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${COMMON_GLSL}
      float cars(float x, float lane, float speed) {
        float p = x + uTime * speed;
        float seg = floor(p / 3.0);
        float f = fract(p / 3.0);
        float on = step(hash12(vec2(seg, lane)), 0.45);
        return on * smoothstep(0.0, 0.1, f) * smoothstep(0.6, 0.3, f);
      }
      void main() {
        float x = vWorld.x;
        float v = vUv.y;
        float laneA = smoothstep(0.08, 0.0, abs(v - 0.3));
        float laneB = smoothstep(0.08, 0.0, abs(v - 0.7));
        vec3 col = uHead * cars(x, 1.0, -9.0) * laneA + uTail * cars(x, 2.0, 7.5) * laneB * 0.9;
        // street lamps along the median
        float lamp = smoothstep(0.25, 0.0, abs(fract(x / 4.0) - 0.5)) * smoothstep(0.05, 0.0, abs(v - 0.5));
        col += uLamp * lamp * 0.7 + uLamp * 0.04;
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float d = distance(vWorld, cameraPosition);
        col *= edge * exp(-d * 0.01);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, y, z);
  mesh.name = 'expressway';
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------

export interface Skyline {
  group: THREE.Group;
  update(t: number, dt: number): void;
}

export function createSkyline(q: Quality): Skyline {
  const group = new THREE.Group();
  group.name = 'skyline';
  const time = { value: 37.0 };
  const low = q.tier === 'low';

  group.add(createSky(92));

  const towers: Tower[] = [];
  const layers: LayerSpec[] = [
    { count: low ? 10 : 18, zMin: -14, zMax: -27, xSpread: 26, widthMin: 2.5, widthMax: 5, topMin: -13, topMax: -4, towerChance: 0.08, towerTop: 3.5, density: 0.32, seed: 11 },
    { count: low ? 35 : 70, zMin: -29, zMax: -52, xSpread: 50, widthMin: 3, widthMax: 8, topMin: -18, topMax: -3, towerChance: 0.05, towerTop: 6, density: 0.32, seed: 23 },
    { count: low ? 70 : 150, zMin: -50, zMax: -80, xSpread: 75, widthMin: 3, widthMax: 9, topMin: -22, topMax: -2, towerChance: 0.05, towerTop: 8, density: 0.3, seed: 37 },
  ];
  for (const spec of layers) group.add(createBuildingLayer(spec, time, towers));

  // Aircraft warning lights on the tallest tops.
  towers.sort((a, b) => b.y - a.y);
  const beacons = towers.slice(0, low ? 4 : 8);
  const beaconGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, Math.max(1, beacons.length));
  beaconMesh.count = beacons.length;
  const m = new THREE.Matrix4();
  beacons.forEach((b, i) => {
    const s = 1 + Math.abs(b.z) / 40;
    m.makeScale(s, s, s).setPosition(b.x, b.y + 0.25 * s, b.z);
    beaconMesh.setMatrixAt(i, m);
  });
  beaconMesh.frustumCulled = false;
  beaconMesh.name = 'aircraft-lights';
  group.add(beaconMesh);

  // Elevated metro: guideway (dark), pillars, and a train that glides across.
  const guideZ = -26;
  const guideY = -5.2;
  const guideMat = new THREE.MeshBasicMaterial({ color: 0x10131a });
  const guideGeo = new THREE.BoxGeometry(150, 0.35, 1.1);
  const guide = new THREE.Mesh(guideGeo, guideMat);
  guide.position.set(0, guideY - 0.6, guideZ);
  guide.name = 'metro-guideway';
  group.add(guide);
  const edgeGeo = new THREE.BoxGeometry(150, 0.04, 0.04);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x2a6f8a });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.position.set(0, guideY - 0.42, guideZ + 0.56);
  group.add(edge);

  const trainTex = trainTexture();
  const trainGeo = new THREE.BoxGeometry(16, 0.75, 0.8);
  const trainMat = new THREE.MeshBasicMaterial({ map: trainTex, color: 0xb8c4d6 });
  const train = new THREE.Mesh(trainGeo, trainMat);
  train.position.set(-20, guideY, guideZ);
  train.name = 'metro-train';
  group.add(train);

  if (!low) group.add(createExpressway(-44, -11.5, time));

  const reduced = q.reducedMotion;
  const trainSpan = 140;
  const trainSpeed = 7;
  const trainPeriod = trainSpan / trainSpeed + 8;
  const beaconOn = new THREE.Color(0xff2a1a);
  const beaconOff = new THREE.Color(0x3a0805);

  return {
    group,
    update(t: number) {
      if (reduced) return;
      time.value = 37 + t;
      const p = (t + 5) % trainPeriod;
      train.position.x = -trainSpan / 2 + Math.min(p * trainSpeed, trainSpan + 20);
      train.visible = p * trainSpeed < trainSpan;
      // Beacons pulse once every 2.4 s.
      const phase = (t % 2.4) / 2.4;
      const k = phase < 0.35 ? Math.sin((phase / 0.35) * Math.PI) : 0;
      beaconMat.color.copy(beaconOff).lerp(beaconOn, k);
    },
  };
}
