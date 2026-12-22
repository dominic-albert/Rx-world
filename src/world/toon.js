// Shared look for the stylised town: a merged-geometry builder, the pastel facade material
// (window atlas painted over vertex-coloured walls), ground textures, trees and cars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, toTexture } from './textures.js';

export const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export const PASTELS = ['#f5bf4f', '#f79a72', '#ee7f5c', '#7fd0bf', '#8fbde8', '#f6dca6', '#f2a5ab', '#bcd98a', '#f3dcc4', '#e56f50', '#a3d5ea', '#f9bdb0', '#ffd27a', '#b8a6e3', '#86c7a2'];
export const ROOF_TILE = '#c4553b';

// ---------------------------------------------------------------------------------------
// Builder: collects quads/boxes into one BufferGeometry (position, normal, uv, colour).
// Facade UVs: u = style * 1000 + bays, v = floors, so the shader can pick the atlas tile and
// repeat it; u < 0 means "plain paint" (roofs, trims).
export class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get empty() { return this.p.length === 0; }
  quad(v, n, uv, col) {
    const b = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(v[k][0], v[k][1], v[k][2]); this.n.push(n[0], n[1], n[2]); this.u.push(uv[k][0], uv[k][1]); this.c.push(col.r, col.g, col.b); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  tri(v, n, col) {
    const b = this.p.length / 3;
    for (let k = 0; k < 3; k++) { this.p.push(...v[k]); this.n.push(...n); this.u.push(-1, -1); this.c.push(col.r, col.g, col.b); }
    this.i.push(b, b + 1, b + 2);
  }
  // Wall quad from (x0,z0) to (x1,z1) between heights; it faces the side from which the
  // segment runs left → right (e.g. x0 < x1 at constant z faces +z).
  wall(x0, z0, x1, z1, y0, y1, col, { style = -1, bays = 1, floors = 1 } = {}) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
    const n = [-dz / L, 0, dx / L];
    const u0 = style < 0 ? -1 : style * 1000, u1 = style < 0 ? -1 : style * 1000 + bays;
    const v0 = style < 0 ? -1 : 0, v1 = style < 0 ? -1 : floors;
    this.quad([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], n, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], col);
  }
  // Axis-aligned box (all faces plain paint unless face styles are given).
  box(x0, x1, y0, y1, z0, z1, col, { top = true, bottom = false, topCol = col, sides = true } = {}) {
    if (sides) {
      this.wall(x0, z1, x1, z1, y0, y1, col); // +z
      this.wall(x1, z0, x0, z0, y0, y1, col); // -z
      this.wall(x1, z1, x1, z0, y0, y1, col); // +x
      this.wall(x0, z0, x0, z1, y0, y1, col); // -x
    }
    if (top) this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], topCol);
    if (bottom) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], col);
  }
  // Ground-type quad with world-scaled uvs (for tiled textures).
  flat(x0, x1, z0, z1, y, col, scale = 1) {
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[x0 / scale, -z1 / scale], [x1 / scale, -z1 / scale], [x1 / scale, -z0 / scale], [x0 / scale, -z0 / scale]], col);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const _c = new THREE.Color();
export const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
export const shadeHex = (hex, k) => '#' + _c.set(hex).multiplyScalar(k).getHexString();

// ---------------------------------------------------------------------------------------
// Window atlas: 4 tiles side by side, each one bay (3 m) by one floor (3 m).
// 0 window + sill, 1 balcony with shutters, 2 tall double window, 3 shopfront.
// Transparent pixels show the wall colour underneath.
function facadeAtlas() {
  const S = 256, [c, x] = canvas(S * 4, S);
  x.clearRect(0, 0, S * 4, S);
  const glass = (gx, gy, w, h) => {
    const g = x.createLinearGradient(gx, gy, gx + w * 0.6, gy + h);
    g.addColorStop(0, '#5c7896'); g.addColorStop(1, '#253447');
    x.fillStyle = g; x.fillRect(gx, gy, w, h);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + w * 0.45, gy); x.lineTo(gx, gy + h * 0.55); x.fill();
  };
  const frame = (gx, gy, w, h, fc = '#fbf6ec') => {
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(gx - 9, gy - 9, w + 20, h + 22); // soft shadow / reveal
    x.fillStyle = fc; x.fillRect(gx - 10, gy - 10, w + 20, h + 20);
    glass(gx, gy, w, h);
    x.fillStyle = fc; x.fillRect(gx + w / 2 - 4, gy, 8, h); x.fillRect(gx, gy + h * 0.42, w, 7);
  };
  // 0: single window with sill and lintel
  {
    const o = 0; frame(o + 78, 62, 100, 124);
    x.fillStyle = '#efe6d6'; x.fillRect(o + 60, 194, 136, 12); x.fillStyle = 'rgba(0,0,0,.15)'; x.fillRect(o + 60, 206, 136, 5);
    x.fillStyle = '#efe6d6'; x.fillRect(o + 66, 40, 124, 10);
  }
  // 1: french window with balcony railing and shutters
  {
    const o = S; frame(o + 84, 44, 88, 176);
    x.fillStyle = '#4f8a72'; x.fillRect(o + 40, 38, 34, 188); x.fillRect(o + 182, 38, 34, 188);
    x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 12; i++) { x.fillRect(o + 42, 44 + i * 15, 30, 3); x.fillRect(o + 184, 44 + i * 15, 30, 3); }
    x.fillStyle = '#e9e2d4'; x.fillRect(o + 20, 214, 216, 16); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(o + 20, 230, 216, 8);
    x.fillStyle = '#3a3a3a'; x.fillRect(o + 24, 160, 208, 6);
    for (let i = 0; i <= 13; i++) x.fillRect(o + 26 + i * 15.6, 164, 4, 50);
  }
  // 2: pair of tall windows
  {
    const o = S * 2; frame(o + 40, 50, 66, 150); frame(o + 150, 50, 66, 150);
    x.fillStyle = '#efe6d6'; x.fillRect(o + 24, 206, 208, 10);
    x.fillStyle = '#d0d4d8'; x.fillRect(o + 108, 150, 34, 24); // AC unit
    x.fillStyle = '#9ca3aa'; for (let i = 0; i < 5; i++) x.fillRect(o + 111, 153 + i * 4, 28, 2);
  }
  // 3: shopfront — big glass, door, sign band
  {
    const o = S * 3;
    x.fillStyle = '#ece4d6'; x.fillRect(o, 0, S, 46);
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(o, 46, S, 6);
    x.fillStyle = '#f4efe6'; x.fillRect(o + 10, 60, S - 20, S - 60);
    glass(o + 20, 70, 138, 150);
    x.fillStyle = 'rgba(255,240,210,.25)'; x.fillRect(o + 20, 70, 138, 150);
    x.fillStyle = '#5a3d2b'; x.fillRect(o + 172, 82, 64, S - 82);
    glass(o + 180, 92, 48, 110);
    x.fillStyle = '#d8b25a'; x.fillRect(o + 220, 170, 5, 18);
    x.fillStyle = '#b9b2a6'; x.fillRect(o, S - 10, S, 10);
  }
  const t = toTexture(c, { aniso: 8 });
  t.premultiplyAlpha = true;
  t.generateMipmaps = true;
  return t;
}

let facadeMat;
export function facadeMaterial() {
  if (facadeMat) return facadeMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, map: facadeAtlas() });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vMapUv.x > -0.5) {
          float st = floor(vMapUv.x / 1000.0);
          vec2 g = vec2(vMapUv.x - st * 1000.0, vMapUv.y);
          vec2 a = vec2((fract(g.x) * 0.94 + 0.03 + st) / 4.0, fract(g.y));
          vec4 tx = textureGrad(map, a, dFdx(g) * vec2(0.235, 1.0), dFdy(g) * vec2(0.235, 1.0));
          diffuseColor.rgb = diffuseColor.rgb * (1.0 - tx.a) + tx.rgb;
        }`);
  };
  m.customProgramCacheKey = () => 'rx-facade';
  facadeMat = m;
  return m;
}

// Plain vertex-coloured material (trims, roofs, props).
let paintMat;
export function paintMaterial() { return (paintMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); }

// ---------------------------------------------------------------------------------------
// Ground textures (world-scaled: 1 texture repeat per N metres via the Builder's flat()).
export function pavingTexture(base = '#d9d2c5', line = '#bdb4a5', tiles = 4) {
  const [c, x] = canvas(256, 256);
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  const s = 256 / tiles;
  for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
    x.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},0,${Math.random() * 0.025})`; x.fillRect(i * s, j * s, s, s);
  }
  x.strokeStyle = line; x.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 256); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(256, i * s); x.stroke(); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  return toTexture(c, { repeat: [1, 1] });
}
export function grassTexture() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#7fb24a'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const r = 6 + Math.random() * 26;
    x.fillStyle = Math.random() > 0.5 ? 'rgba(150,200,80,.13)' : 'rgba(70,120,40,.12)';
    x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, r, 0, 7); x.fill();
  }
  for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() > 0.5 ? 'rgba(190,225,120,.35)' : 'rgba(60,100,35,.3)'; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 3); }
  return toTexture(c, { repeat: [1, 1] });
}
export function asphaltTexture() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#4a4d55'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) { const v = 50 + Math.random() * 50; x.fillStyle = `rgba(${v},${v},${v + 6},.4)`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  for (let i = 0; i < 18; i++) { x.fillStyle = 'rgba(30,30,34,.12)'; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 30, 0, 7); x.fill(); }
  return toTexture(c, { repeat: [1, 1] });
}
// Painted kerb: alternating yellow / black, 1 m each (u = metres / 2).
export function kerbTexture() {
  const [c, x] = canvas(128, 16);
  x.fillStyle = '#f2c230'; x.fillRect(0, 0, 64, 16);
  x.fillStyle = '#26262a'; x.fillRect(64, 0, 64, 16);
  return toTexture(c, { repeat: [1, 1] });
}

// ---------------------------------------------------------------------------------------
// Trees: a cauliflower crown of soft blobs (vertex-shaded darker underneath) on a trunk.
function blobCrown(seed, { fruit = false } = {}) {
  const r = rng(seed), parts = [];
  const blobs = [[0, 0, 0, 1.6], [1.15, -0.3, 0.3, 1.15], [-1.05, -0.25, 0.4, 1.2], [0.2, -0.3, -1.1, 1.15], [0.1, -0.35, 1.05, 1.1], [0.2, 0.95, 0.0, 1.15]];
  for (const [bx, by, bz, br] of blobs) {
    const g = new THREE.IcosahedronGeometry(br * (0.9 + r() * 0.2), 1);
    g.translate(bx, by, bz); parts.push(g);
  }
  if (fruit) for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2, e = (r() - 0.25) * 1.6, rad = 1.9;
    const g = new THREE.IcosahedronGeometry(0.13, 0);
    g.translate(Math.cos(a) * Math.cos(e) * rad, Math.sin(e) * rad * 0.9 + 0.2, Math.sin(a) * Math.cos(e) * rad);
    g.userData.fruit = true; parts.push(g);
  }
  const cols = [];
  for (const g of parts) {
    const n = g.attributes.position.count, cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = g.attributes.position.getY(i);
      const k = g.userData.fruit ? null : 0.62 + Math.max(0, Math.min(1, (y + 1.5) / 3.2)) * 0.5;
      const c2 = g.userData.fruit ? col('#e3402f') : col('#7cbf4a', k);
      cc[i * 3] = c2.r; cc[i * 3 + 1] = c2.g; cc[i * 3 + 2] = c2.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.deleteAttribute('uv');
    cols.push(g);
  }
  const m = mergeGeometries(cols);
  m.computeBoundingSphere();
  return m;
}
let treeGeo;
export function treeGeometries() {
  if (treeGeo) return treeGeo;
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 3.2, 7); trunk.translate(0, 1.6, 0);
  const branch = new THREE.CylinderGeometry(0.07, 0.12, 1.2, 5); branch.rotateZ(0.7); branch.translate(0.45, 2.7, 0);
  const t = mergeGeometries([trunk, branch]);
  const crown = blobCrown(3); crown.translate(0, 4.4, 0);
  const fruit = blobCrown(11, { fruit: true }); fruit.translate(0, 4.4, 0);
  treeGeo = { trunk: t, crown, fruit };
  return treeGeo;
}
export const leafMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export const trunkMaterial = () => new THREE.MeshStandardMaterial({ color: '#7a5236', roughness: 0.9 });

// ---------------------------------------------------------------------------------------
// Vehicles: rounded-ish toy cars built from boxes; body painted white so instance colour shows.
function vcol(g, hex) {
  const n = g.attributes.position.count, cc = new Float32Array(n * 3), c2 = col(hex);
  for (let i = 0; i < n; i++) { cc[i * 3] = c2.r; cc[i * 3 + 1] = c2.g; cc[i * 3 + 2] = c2.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.deleteAttribute('uv');
  return g;
}
const bx = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return vcol(g, hex); };
function wheels(len, track, r = 0.34) {
  const out = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.CylinderGeometry(r, r, 0.26, 12); w.rotateZ(Math.PI / 2);
    w.translate(sx * track, r, sz * len); out.push(vcol(w, '#1d1d20'));
    const hub = new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.27, 8); hub.rotateZ(Math.PI / 2); hub.translate(sx * track, r, sz * len); out.push(vcol(hub, '#bfc3c8'));
  }
  return out;
}
// Cars face +Z (length along z).
export function carGeometry(kind = 'car') {
  const parts = [];
  if (kind === 'bus') {
    parts.push(bx(2.5, 2.4, 10.5, 0, 1.75, 0, '#ffffff'));
    parts.push(bx(2.54, 0.9, 9.2, 0, 2.2, -0.3, '#2b3644'));       // window band
    parts.push(bx(2.3, 1.3, 0.06, 0, 2.2, 5.26, '#2b3644'));        // windscreen
    parts.push(bx(2.56, 0.18, 10.56, 0, 0.62, 0, '#3a3d44'));
    parts.push(bx(0.4, 0.18, 0.05, -0.85, 0.95, 5.27, '#fff6d8'), bx(0.4, 0.18, 0.05, 0.85, 0.95, 5.27, '#fff6d8'));
    parts.push(...wheels(3.6, 1.12, 0.5));
    return mergeGeometries(parts);
  }
  const van = kind === 'van';
  const L = van ? 4.8 : 4.2;
  parts.push(bx(1.86, 0.62, L, 0, 0.66, 0, '#ffffff'));                                   // body
  if (van) parts.push(bx(1.8, 1.05, 3.4, 0, 1.48, -0.6, '#ffffff'), bx(1.82, 0.5, 0.6, 0, 1.4, 1.2, '#2b3644'));
  else {
    parts.push(bx(1.62, 0.56, 2.2, 0, 1.25, -0.25, '#2b3644'));                           // glasshouse
    parts.push(bx(1.66, 0.08, 1.9, 0, 1.56, -0.3, '#ffffff'));                             // roof
  }
  parts.push(bx(1.9, 0.16, L + 0.06, 0, 0.42, 0, '#3a3d44'));                              // bumpers / sills
  parts.push(bx(0.36, 0.14, 0.05, -0.62, 0.78, L / 2 + 0.01, '#fff6d8'), bx(0.36, 0.14, 0.05, 0.62, 0.78, L / 2 + 0.01, '#fff6d8'));
  parts.push(bx(0.36, 0.14, 0.05, -0.62, 0.78, -L / 2 - 0.01, '#d23a2a'), bx(0.36, 0.14, 0.05, 0.62, 0.78, -L / 2 - 0.01, '#d23a2a'));
  parts.push(...wheels(L / 2 - 0.85, 0.86));
  return mergeGeometries(parts);
}
export const CAR_COLOURS = ['#e64b3c', '#3c7fe6', '#f2c230', '#f4f4f4', '#2fae6b', '#ff8a3d', '#7a5cd6', '#e6e1d6', '#4ec3d9', '#e86aa6', '#3a3f4a', '#f2c230'];
export const vehicleMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 });
