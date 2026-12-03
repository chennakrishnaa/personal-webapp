/**
 * Procedural textures built from typed arrays (DataTexture), so they work in
 * the browser and in Node unit tests alike. No canvas, no network.
 */
import * as THREE from 'three';

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise on an integer lattice of `cells` per side. */
function valueNoise(size: number, cells: number, seed: number): Float32Array {
  const r = rng(seed);
  const lattice = new Float32Array(cells * cells);
  for (let i = 0; i < lattice.length; i++) lattice[i] = r();
  const out = new Float32Array(size * size);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const fy = (y / size) * cells;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = s(fx - x0);
      const ty = s(fy - y0);
      const x1 = (x0 + 1) % cells;
      const y1 = (y0 + 1) % cells;
      const a = lattice[y0 * cells + x0]!;
      const b = lattice[y0 * cells + x1]!;
      const c = lattice[y1 * cells + x0]!;
      const d = lattice[y1 * cells + x1]!;
      out[y * size + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

function fbm(size: number, seed: number, octaves: number[]): Float32Array {
  const out = new Float32Array(size * size);
  let total = 0;
  octaves.forEach((cells, i) => {
    const w = 1 / (i + 1);
    total += w;
    const n = valueNoise(size, cells, seed + i * 101);
    for (let k = 0; k < out.length; k++) out[k] = out[k]! + n[k]! * w;
  });
  for (let k = 0; k < out.length; k++) out[k] = out[k]! / total;
  return out;
}

function makeTexture(data: Uint8Array, w: number, h: number, srgb: boolean, repeat = true): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Dark polished concrete: mottled albedo + matching roughness map. */
export function concreteTextures(size = 256): { map: THREE.DataTexture; roughness: THREE.DataTexture } {
  const n = fbm(size, 7, [4, 8, 16, 48]);
  const fine = valueNoise(size, 128, 99);
  const r = rng(3);
  const col = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const speck = r() < 0.004 ? 14 : 0;
    const v = 40 + (n[i]! - 0.5) * 24 + (fine[i]! - 0.5) * 6 + speck;
    col[i * 4] = clamp255(v * 0.95);
    col[i * 4 + 1] = clamp255(v * 0.98);
    col[i * 4 + 2] = clamp255(v * 1.05);
    col[i * 4 + 3] = 255;
    const rv = 70 + (n[i]! - 0.5) * 90 + (fine[i]! - 0.5) * 30;
    rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = clamp255(rv);
    rough[i * 4 + 3] = 255;
  }
  return { map: makeTexture(col, size, size, true), roughness: makeTexture(rough, size, size, false) };
}

/** Graphite wall: very subtle plaster noise with a vertical panel seam at the texture edge. */
export function wallTexture(size = 128): THREE.DataTexture {
  const n = fbm(size, 21, [4, 16, 64]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const seam = x < 1 ? -9 : x < 2 ? 4 : 0;
      const v = 68 + (n[i]! - 0.5) * 10 + seam;
      data[i * 4] = clamp255(v * 0.9);
      data[i * 4 + 1] = clamp255(v * 0.97);
      data[i * 4 + 2] = clamp255(v * 1.12);
      data[i * 4 + 3] = 255;
    }
  }
  return makeTexture(data, size, size, true);
}

/** Low-pile rug: soft woven noise with a thin inset border line. */
export function rugTexture(size = 256): THREE.DataTexture {
  const n = fbm(size, 41, [8, 32, 128]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const e = Math.min(x, y, size - 1 - x, size - 1 - y);
      const border = e > 12 && e < 15 ? 1 : 0;
      const weave = ((x + y) & 3) === 0 ? 3 : 0;
      const v = 44 + (n[i]! - 0.5) * 14 + weave;
      data[i * 4] = clamp255(v * 0.92 + border * 22);
      data[i * 4 + 1] = clamp255(v * 0.95 + border * 20);
      data[i * 4 + 2] = clamp255(v * 1.0 + border * 16);
      data[i * 4 + 3] = 255;
    }
  }
  return makeTexture(data, size, size, true, false);
}

/**
 * Fake glossy reflection of the window on the floor: vertical streaky glow
 * that fades away from the glass (v = 1 at the window, 0 into the room).
 */
export function floorReflectionTexture(w = 256, h = 128): THREE.DataTexture {
  const r = rng(77);
  const cols = new Float32Array(w);
  // Bright columns roughly where buildings and window panes would reflect.
  for (let x = 0; x < w; x++) cols[x] = 0.35 + 0.65 * r();
  const smooth = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += cols[(x + k + w) % w]!;
    smooth[x] = s / 7;
  }
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const fade = Math.pow(v, 2.4);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // Mullion gaps every 1/6 of the width.
      const u = x / w;
      const pane = Math.abs(((u * 6) % 1) - 0.5) > 0.485 ? 0.25 : 1;
      const edge = Math.min(1, Math.min(u, 1 - u) * 12);
      const a = fade * smooth[x]! * pane * edge;
      data[i * 4] = clamp255(120 * a);
      data[i * 4 + 1] = clamp255(150 * a);
      data[i * 4 + 2] = clamp255(200 * a);
      data[i * 4 + 3] = 255;
    }
  }
  return makeTexture(data, w, h, true, false);
}

/** Metro train side: dark body with a lit window band. u along train, v up. */
export function trainTexture(w = 128, h = 16): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const carGap = x % 32 < 1;
      const win = y >= 6 && y <= 11 && x % 4 !== 0 && !carGap;
      const stripe = y === 3;
      let rr = 18, g = 22, b = 30;
      if (win) { rr = 230; g = 240; b = 255; }
      else if (stripe) { rr = 60; g = 190; b = 240; }
      data[i * 4] = rr;
      data[i * 4 + 1] = g;
      data[i * 4 + 2] = b;
      data[i * 4 + 3] = 255;
    }
  }
  const t = makeTexture(data, w, h, true, false);
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}
