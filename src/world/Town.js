// The open world: a sunny, stylised town wrapped around the Nexora Expo venue.
// Two places matter — the visitor's HOME (south, across the park) and the EXPO (north).
// Everything else is there to make the walk between them feel alive: pastel blocks with
// shops and balconies, a central park with a fountain and pond, traffic with signals,
// pedestrians, power lines, an elevated metro, drifting clouds and warm haze.
//
// Geometry is merged per 130 m chunk (so frustum + shadow culling work) and repeated props
// are instanced. Static colliders go into the shared CollisionWorld as boxes with heights.
import * as THREE from 'three';
import { HALL } from './Collision.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, toTexture, FONT, drawMark, signTexture } from './textures.js';
import { createPerson } from './ModelPeople.js';
import { EVENT } from '../data/booths.js';
import { castPerson } from './people.js';
import { ledScreen, ledMaterial } from './ledscreen.js';
import {
  Builder, rng, col, shadeHex, PASTELS, ROOF_TILE, facadeMaterial, paintMaterial, pavingTexture, grassTexture,
  asphaltTexture, kerbTexture, treeGeometries, leafMaterial, trunkMaterial, carGeometry, CAR_COLOURS, vehicleMaterial,
} from './toon.js';

export const ROADS_X = [-330, -240, -150, -60, 60, 150, 240, 330]; // north–south roads (x = const)
export const ROADS_Z = [-160, -70, 70, 160, 250, 340, 430];        // east–west roads (z = const)
export const BOUNDS = { minX: -390, maxX: 390, minZ: -220, maxZ: 490 };
export const RW = 6;          // road half width (two 6 m lanes)
export const KERB = 0.12;     // sidewalk / block height
export const HOME = { x: 0.4, y: 0.3, z: 270.6, rotY: -Math.PI / 2 }; // origin of the home interior (see Office.js)
export const HOME_DOOR = new THREE.Vector3(-3.7, KERB, 266.4);
export const HOME_SPAWN = { x: -3.7, z: 265.2, yaw: Math.PI };
export const EXPO_DOOR = new THREE.Vector3(0, 0, 33);
export const PLAZA_SPAWN = { x: 0, z: 42, yaw: Math.PI }; // exhibition day: right outside the main doors
export const HALL_BOX = { minX: -40, maxX: 40, minZ: -30, maxZ: 30.4 };
export const SUN_DIR = new THREE.Vector3(-0.62, 0.66, 0.42).normalize();
export const HAZE = '#f2dcc0';

const CHUNK = 130;
const PARK = { x0: -54, x1: 54, z0: 76, z1: 244 };
const EXPO = { x0: -54, x1: 54, z0: -64, z1: 64 };
const HOMEBLOCK = { x0: -54, x1: 54, z0: 256, z1: 334 };
const FOUNTAIN = { x: 0, z: 160 };
const POND = { x: 30, z: 205, rx: 15, rz: 10 };
// Keep the opening flythrough corridor clear (x ≈ 0 from the park down to the home window).
const inCorridor = (x, z) => Math.abs(x) < 5 && z > 236 && z < 268;

const SHOP_NAMES = ['BAKERY', 'CAFÉ LUNA', 'PHARMACY', 'BOOKS & CO', 'FLORIST', 'NOODLE BAR', 'TAILOR', 'GELATO', 'HARDWARE', 'PIZZERIA', 'OPTICIAN', 'GROCER'];
const SHOP_COLOURS = ['#e8453c', '#2f7d5b', '#2c6fb7', '#e0a12b', '#c2477a', '#5a4fb0', '#1f8a8a', '#d9622b'];

export function insideHall(x, z) { return x > HALL_BOX.minX && x < HALL_BOX.maxX && z > HALL_BOX.minZ && z < HALL_BOX.maxZ; }

// --- road network ------------------------------------------------------------------------
function roadSegments() {
  const segs = [];
  for (const x of ROADS_X) segs.push({ axis: 'z', c: x, a: BOUNDS.minZ, b: BOUNDS.maxZ });
  for (const z of ROADS_Z) {
    if (z === 160) { segs.push({ axis: 'x', c: z, a: BOUNDS.minX, b: -60 }, { axis: 'x', c: z, a: 60, b: BOUNDS.maxX }); }
    else segs.push({ axis: 'x', c: z, a: BOUNDS.minX, b: BOUNDS.maxX });
  }
  return segs;
}
function intersections(segs) {
  const out = [];
  for (const xs of segs.filter((s) => s.axis === 'z')) for (const zs of segs.filter((s) => s.axis === 'x')) {
    if (xs.c >= zs.a - 0.1 && xs.c <= zs.b + 0.1 && zs.c >= xs.a && zs.c <= xs.b) out.push({ x: xs.c, z: zs.c });
  }
  return out;
}
function blocks() {
  const xs = [BOUNDS.minX, ...ROADS_X, BOUNDS.maxX], zs = [BOUNDS.minZ, ...ROADS_Z, BOUNDS.maxZ];
  const out = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i] + (i === 0 ? 0 : RW), x1 = xs[i + 1] - (i + 1 === xs.length - 1 ? 0 : RW);
    let z0 = zs[j] + (j === 0 ? 0 : RW), z1 = zs[j + 1] - (j + 1 === zs.length - 1 ? 0 : RW);
    if (x0 === PARK.x0 && x1 === PARK.x1) {
      if (z0 === 166) continue;           // merged into the park
      if (z0 === PARK.z0) z1 = PARK.z1;
    }
    let type = 'city';
    if (x0 === EXPO.x0 && x1 === EXPO.x1 && z0 === EXPO.z0) type = 'expo';
    else if (x0 === PARK.x0 && x1 === PARK.x1 && z0 === PARK.z0) type = 'park';
    else if (x0 === HOMEBLOCK.x0 && x1 === HOMEBLOCK.x1 && z0 === HOMEBLOCK.z0) type = 'home';
    out.push({ x0, x1, z0, z1, type, edge: i === 0 || j === 0 || i === xs.length - 2 || j === zs.length - 2 });
  }
  // A few pocket parks for green relief.
  const r = rng(91);
  const cands = out.filter((b) => b.type === 'city' && !b.edge);
  for (let k = 0; k < 6; k++) { const b = cands.splice(Math.floor(r() * cands.length), 1)[0]; if (b) b.type = 'green'; }
  return out;
}

// --- textures ------------------------------------------------------------------------------
function shopSignAtlas() {
  const [c, x] = canvas(1024, 96 * 6);
  SHOP_NAMES.forEach((n, i) => {
    const cx = (i % 2) * 512, cy = Math.floor(i / 2) * 96;
    x.fillStyle = SHOP_COLOURS[i % SHOP_COLOURS.length]; x.fillRect(cx, cy, 512, 96);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(cx, cy, 512, 8);
    x.fillStyle = '#fff'; x.font = `800 52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(n, cx + 256, cy + 52);
  });
  return toTexture(c);
}
function awningTexture() {
  const [c, x] = canvas(128, 64);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#cfcfcf'; x.fillRect(i * 16, 0, 16, 64); }
  x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, 54, 128, 10);
  return toTexture(c, { repeat: [1, 1] });
}
function parkTexture() {
  const W = PARK.x1 - PARK.x0 - 8, D = PARK.z1 - PARK.z0 - 8, S = 8; // 8 px per metre
  const [c, x] = canvas(W * S, D * S);
  const gx = (wx) => (wx - (PARK.x0 + 4)) * S, gz = (wz) => (wz - (PARK.z0 + 4)) * S;
  // grass
  const g = grassTexture().image;
  for (let i = 0; i < c.width; i += 256) for (let j = 0; j < c.height; j += 256) x.drawImage(g, i, j);
  for (let i = 0; i < 80; i++) { x.fillStyle = `rgba(${Math.random() > 0.5 ? '160,205,90' : '70,120,50'},.12)`; x.beginPath(); x.arc(Math.random() * c.width, Math.random() * c.height, 30 + Math.random() * 90, 0, 7); x.fill(); }
  const path = (w) => { x.lineWidth = w * S; x.strokeStyle = '#e6d6b4'; x.lineCap = 'round'; x.lineJoin = 'round'; };
  const edge = (draw, w) => { x.save(); x.lineWidth = (w + 0.5) * S; x.strokeStyle = '#c9b78f'; draw(); x.stroke(); x.restore(); path(w); draw(); x.stroke(); };
  // perimeter loop
  edge(() => { x.beginPath(); x.rect(gx(PARK.x0 + 7), gz(PARK.z0 + 7), (W - 6) * S, (D - 6) * S); }, 3);
  // diagonals to the plaza
  for (const [cx, cz] of [[PARK.x0 + 7, PARK.z0 + 7], [PARK.x1 - 7, PARK.z0 + 7], [PARK.x0 + 7, PARK.z1 - 7], [PARK.x1 - 7, PARK.z1 - 7]]) {
    edge(() => { x.beginPath(); x.moveTo(gx(cx), gz(cz)); x.quadraticCurveTo(gx(cx * 0.3), gz((cz + FOUNTAIN.z) / 2), gx(FOUNTAIN.x), gz(FOUNTAIN.z)); }, 2.6);
  }
  // east–west cross path
  edge(() => { x.beginPath(); x.moveTo(gx(PARK.x0 + 4), gz(FOUNTAIN.z)); x.lineTo(gx(PARK.x1 - 4), gz(FOUNTAIN.z)); }, 3.4);
  // promenade
  x.fillStyle = '#c9b78f'; x.fillRect(gx(-4), 0, 8 * S, c.height);
  x.fillStyle = '#ece0c4'; x.fillRect(gx(-3.6), 0, 7.2 * S, c.height);
  x.strokeStyle = 'rgba(160,140,100,.35)'; x.lineWidth = 2;
  for (let z = 0; z < c.height; z += S * 1.2) { x.beginPath(); x.moveTo(gx(-3.6), z); x.lineTo(gx(3.6), z); x.stroke(); }
  // fountain plaza
  x.fillStyle = '#c9b78f'; x.beginPath(); x.arc(gx(FOUNTAIN.x), gz(FOUNTAIN.z), 16.5 * S, 0, 7); x.fill();
  x.fillStyle = '#efe4cb'; x.beginPath(); x.arc(gx(FOUNTAIN.x), gz(FOUNTAIN.z), 16 * S, 0, 7); x.fill();
  x.strokeStyle = 'rgba(170,150,110,.5)'; x.lineWidth = 3;
  for (let r = 8; r < 16; r += 2.5) { x.beginPath(); x.arc(gx(FOUNTAIN.x), gz(FOUNTAIN.z), r * S, 0, 7); x.stroke(); }
  // flower beds around the plaza
  for (let k = 0; k < 4; k++) {
    const a0 = k * Math.PI / 2 + 0.25, a1 = a0 + Math.PI / 2 - 0.5;
    x.strokeStyle = '#6b4a2e'; x.lineWidth = 2.4 * S; x.beginPath(); x.arc(gx(FOUNTAIN.x), gz(FOUNTAIN.z), 18.4 * S, a0, a1); x.stroke();
    for (let i = 0; i < 700; i++) {
      const a = a0 + Math.random() * (a1 - a0), r = (17.5 + Math.random() * 1.8) * S;
      x.fillStyle = ['#e8264f', '#f5b800', '#ffffff', '#f2661b', '#a63fe0', '#2f9e44'][i % 6];
      x.beginPath(); x.arc(gx(FOUNTAIN.x) + Math.cos(a) * r, gz(FOUNTAIN.z) + Math.sin(a) * r, 1.4 + Math.random() * 1.6, 0, 7); x.fill();
    }
  }
  // pond shore
  x.fillStyle = '#b8a77f'; x.beginPath(); x.ellipse(gx(POND.x), gz(POND.z), (POND.rx + 1.6) * S, (POND.rz + 1.6) * S, 0, 0, 7); x.fill();
  x.fillStyle = '#3f7f8c'; x.beginPath(); x.ellipse(gx(POND.x), gz(POND.z), POND.rx * S, POND.rz * S, 0, 0, 7); x.fill();
  // playground sand
  x.fillStyle = '#ecd9a6'; x.beginPath(); x.roundRect(gx(-44), gz(98), 22 * S, 18 * S, 4 * S); x.fill();
  const t = toTexture(c, { aniso: 8 });
  return t;
}
function plazaTexture() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#cdbfa8'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#d3c5ad' : '#e0d4bf'; x.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); }
  for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  return toTexture(c, { repeat: [1, 1] });
}
// Shrinks the current font until the text fits maxW (keeps signs tidy whatever the show is called).
function fitFont(x, weight, px, text, maxW) { do { x.font = `${weight} ${px}px ${FONT}`; px -= 2; } while (px > 8 && x.measureText(text).width > maxW); }
const SHOW = EVENT.name.toUpperCase();
function flagTexture(i) {
  const cs = [['#ff3d6e', '#ffffff', '#0b1f3a'], ['#0b1f3a', '#ff3d6e'], ['#1fb5a8', '#ffffff', '#0b1f3a'], ['#ffc23d', '#0b1f3a']][i % 4]; // [bg, text, mark] — the mark's N is white, so no white marks
  const [c, x] = canvas(256, 160);
  x.fillStyle = cs[0]; x.fillRect(0, 0, 256, 160);
  drawMark(x, 'nexora', 128, 70, 90, cs[2] || cs[1]);
  x.fillStyle = cs[1]; fitFont(x, 700, 22, SHOW, 236); x.textAlign = 'center'; x.fillText(SHOW, 128, 138);
  return toTexture(c);
}
function expoSignTexture() {
  const [c, x] = canvas(2048, 256);
  x.fillStyle = '#0b1f3a'; x.fillRect(0, 0, 2048, 256);
  x.fillStyle = '#ff3d6e'; x.fillRect(0, 232, 2048, 24);
  drawMark(x, 'nexora', 170, 120, 170, '#ff3d6e');
  const right = `${EVENT.hall.toUpperCase()}  ·  ENTRANCE`;
  x.font = `500 40px ${FONT}`; const rw = x.measureText(right).width;
  x.fillStyle = '#fff'; fitFont(x, 800, 112, SHOW, 1990 - rw - 60 - 300); x.textBaseline = 'middle'; x.fillText(SHOW, 300, 124);
  x.font = `500 40px ${FONT}`; x.fillStyle = '#b8c6dc'; x.textAlign = 'right'; x.fillText(right, 1990, 124);
  return toTexture(c);
}

// --- sky -----------------------------------------------------------------------------------
function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#7fb2e0') }, mid: { value: new THREE.Color('#f3e1c6') }, horizon: { value: new THREE.Color(HAZE) }, sun: { value: SUN_DIR.clone() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sun; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.75, h));
        float s = max(dot(normalize(vDir), sun), 0.0);
        c += vec3(1.0, 0.85, 0.6) * (pow(s, 12.0) * 0.35 + pow(s, 600.0) * 1.2);
        if (h < 0.0) c = horizon;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
function createClouds(r) {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff1e0', emissiveIntensity: 0.35, roughness: 1 });
  const clouds = [];
  const group = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const parts = [];
    const n = 5 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) {
      const g = new THREE.IcosahedronGeometry(8 + r() * 10, 2);
      g.translate((k - n / 2) * 9 + r() * 6, r() * 5, (r() - 0.5) * 14); parts.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.scale.set(1, 0.55, 1);
    m.position.set((r() - 0.5) * 1400, 150 + r() * 90, (r() - 0.5) * 1400 + 135);
    group.add(m); clouds.push(m);
  }
  return { group, clouds };
}

// ===========================================================================================
export function createTown({ world }) {
  const group = new THREE.Group(); group.name = 'town';
  const r = rng(2026);
  const segs = roadSegments(), ints = intersections(segs), blks = blocks();
  const updaters = [];
  const map = { bounds: BOUNDS, segs, blocks: blks, buildings: [], trees: [], park: PARK, pond: POND, fountain: FOUNTAIN, home: { x: -2, z: 271.8 }, expo: { x0: -40.6, x1: 40.6, z0: -30.6, z1: 30.6 } };

  // Materials
  const MAT = {
    facade: facadeMaterial(), paint: paintMaterial(),
    pave: new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.9 }),
    plaza: new THREE.MeshStandardMaterial({ map: plazaTexture(), roughness: 0.85 }),
    kerb: new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.7 }),
    grass: new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }),
    marks: new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    awning: new THREE.MeshStandardMaterial({ map: awningTexture(), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }),
    signs: new THREE.MeshStandardMaterial({ map: shopSignAtlas(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.08 }),
  };
  MAT.signs.emissiveMap = MAT.signs.map;

  // Chunked builders: key -> { facade, paint, pave, kerb, grass, awning, signs }
  const chunks = new Map();
  const B = (kind, x, z) => {
    const key = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let ch = chunks.get(key); if (!ch) chunks.set(key, ch = {});
    return (ch[kind] ||= new Builder());
  };
  // Instanced props collected as matrices, keyed by prop type and chunk.
  const props = new Map();
  const P = (kind, x, z) => {
    const key = kind + '|' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    let a = props.get(key); if (!a) props.set(key, a = { kind, list: [] });
    return a.list;
  };
  const M4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  const collide = (x0, z0, x1, z1, h = 3) => world.addBox(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), 'town', h);

  // --- ground: asphalt everywhere, blocks sit on top -------------------------------------
  const asphalt = asphaltTexture(); asphalt.repeat.set(4000 / 9, 4000 / 9);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95, color: '#ffffff' }));
  // 2 cm below zero: at exactly 0 it was flush with the hall floor (Hall.js) and the two fought.
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, 135); ground.receiveShadow = true; group.add(ground);
  // Beyond the playable area the ground fades into warm dust so the haze reads as distance.
  const outer = new THREE.Mesh(new THREE.RingGeometry(560, 2000, 64, 1), new THREE.MeshStandardMaterial({ color: '#cdb99a', roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  outer.rotation.x = -Math.PI / 2; outer.position.set(0, 0.25, 135); group.add(outer);

  // --- road markings, zebra crossings, stop lines -----------------------------------------
  const mark = (x0, x1, z0, z1) => B('marks', (x0 + x1) / 2, (z0 + z1) / 2).flat(x0, x1, z0, z1, 0.022, col('#ffffff'));
  const nearInt = (axis, s, c) => ints.some((p) => (axis === 'x' ? Math.abs(p.x - s) < RW + 4 && p.z === c : Math.abs(p.z - s) < RW + 4 && p.x === c));
  for (const sg of segs) {
    for (let s = sg.a + 2; s < sg.b - 2; s += 6) {
      if (nearInt(sg.axis, s, sg.c) || nearInt(sg.axis, s + 3, sg.c)) continue;
      if (sg.axis === 'x') mark(s, s + 3, sg.c - 0.09, sg.c + 0.09); else mark(sg.c - 0.09, sg.c + 0.09, s, s + 3);
    }
  }
  const zebra = (cx, cz, along) => { // stripes across the road; `along` = road axis
    for (let k = -5; k <= 5; k++) {
      const o = k * 1.1;
      if (along === 'x') mark(cx - 1.5, cx + 1.5, cz + o - 0.3, cz + o + 0.3);
      else mark(cx + o - 0.3, cx + o + 0.3, cz - 1.5, cz + 1.5);
    }
  };
  for (const p of ints) {
    const has = (axis, c, s) => segs.some((sg) => sg.axis === axis && sg.c === c && s > sg.a && s < sg.b);
    if (has('x', p.z, p.x - RW - 3)) { zebra(p.x - RW - 2, p.z, 'x'); mark(p.x - RW - 4.3, p.x - RW - 3.9, p.z, p.z + RW - 0.3); }
    if (has('x', p.z, p.x + RW + 3)) { zebra(p.x + RW + 2, p.z, 'x'); mark(p.x + RW + 3.9, p.x + RW + 4.3, p.z - RW + 0.3, p.z); }
    if (has('z', p.x, p.z - RW - 3)) { zebra(p.x, p.z - RW - 2, 'z'); mark(p.x - RW + 0.3, p.x, p.z - RW - 4.3, p.z - RW - 3.9); }
    if (has('z', p.x, p.z + RW + 3)) { zebra(p.x, p.z + RW + 2, 'z'); mark(p.x, p.x + RW - 0.3, p.z + RW + 3.9, p.z + RW + 4.3); }
  }
  // Mid-block crossings on the walking route between home and the expo.
  zebra(0, 70, 'x'); zebra(0, 250, 'x');

  // --- blocks ------------------------------------------------------------------------------
  const kerbFace = (b, x0, z0, x1, z1, y0, y1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    b.quad([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [-dz, 0, dx], [[0, 0], [L / 2, 0], [L / 2, 1], [0, 1]], col('#ffffff'));
  };
  const slab = (bl, top = 'pave') => {
    const { x0, x1, z0, z1 } = bl, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const k = B('kerb', cx, cz);
    kerbFace(k, x0, z1, x1, z1, 0, KERB); kerbFace(k, x1, z0, x0, z0, 0, KERB); kerbFace(k, x1, z1, x1, z0, 0, KERB); kerbFace(k, x0, z0, x0, z1, 0, KERB);
    if (top === 'pave') B('pave', cx, cz).flat(x0, x1, z0, z1, KERB, col('#ffffff'), 2);
    else {
      // pavement ring + inner top
      const p = B('pave', cx, cz);
      p.flat(x0, x1, z0, z0 + 4, KERB, col('#ffffff'), 2); p.flat(x0, x1, z1 - 4, z1, KERB, col('#ffffff'), 2);
      p.flat(x0, x0 + 4, z0 + 4, z1 - 4, KERB, col('#ffffff'), 2); p.flat(x1 - 4, x1, z0 + 4, z1 - 4, KERB, col('#ffffff'), 2);
      if (top === 'grass') B('grass', cx, cz).flat(x0 + 4, x1 - 4, z0 + 4, z1 - 4, KERB, col('#ffffff'), 6);
    }
    world.addPad(x0, z0, x1, z1, KERB);
  };

  // Building generator ---------------------------------------------------------------------
  const tanks = [], acs = [];
  const building = (x0, x1, z0, z1, floors, front, { colour, house = false, shop = null } = {}) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const F = B('facade', cx, cz), T = B('paint', cx, cz);
    const base = KERB, gH = 3.6, H = base + gH + (floors - 1) * 3;
    const c = col(colour), trim = col('#f6efe2'), dark = col(shadeHex(colour, 0.72));
    const upStyle = house ? 0 : [0, 1, 2, 1][Math.floor(r() * 4)];
    const faces = { '+z': [x0, z1, x1, z1], '-z': [x1, z0, x0, z0], '+x': [x1, z1, x1, z0], '-x': [x0, z0, x0, z1] };
    for (const [k, [ax, az, bx, bz]] of Object.entries(faces)) {
      const L = Math.hypot(bx - ax, bz - az), bays = Math.max(1, Math.round(L / 3.2));
      const isFront = k === front, isBack = k === { '+z': '-z', '-z': '+z', '+x': '-x', '-x': '+x' }[front];
      const side = !isFront && !isBack;
      const st = side && !house && r() < 0.5 ? -1 : side ? 0 : upStyle;
      F.wall(ax, az, bx, bz, base, base + gH, c, { style: isFront && shop ? 3 : st === 1 ? 0 : st, bays, floors: 1 });
      if (floors > 1) F.wall(ax, az, bx, bz, base + gH, H, c, { style: st, bays, floors: floors - 1 });
    }
    // plinth, floor band, cornice
    T.box(x0 - 0.06, x1 + 0.06, base, base + 0.45, z0 - 0.06, z1 + 0.06, dark, { top: false });
    if (floors > 1) T.box(x0 - 0.1, x1 + 0.1, base + gH - 0.12, base + gH + 0.08, z0 - 0.1, z1 + 0.1, trim, { top: false, bottom: true });
    let roofTop = H;
    if (house && r() < 0.75) {
      // pitched tile roof along the longer side
      const along = x1 - x0 >= z1 - z0 ? 'x' : 'z', o = 0.45, rh = 2.3, rc = col(ROOF_TILE), rd = col(shadeHex(ROOF_TILE, 0.8));
      T.box(x0 - 0.15, x1 + 0.15, H - 0.15, H + 0.05, z0 - 0.15, z1 + 0.15, trim, { top: false, bottom: true });
      if (along === 'x') {
        const zm = cz, a = [x0 - o, H, z0 - o], b2 = [x1 + o, H, z0 - o], c2 = [x1 + o, H + rh, zm], d = [x0 - o, H + rh, zm];
        const e = [x0 - o, H, z1 + o], f = [x1 + o, H, z1 + o];
        const n1 = new THREE.Vector3(0, z1 - z0 + 2 * o, -2 * rh).normalize(), n2 = new THREE.Vector3(0, z1 - z0 + 2 * o, 2 * rh).normalize();
        T.quad([b2, a, d, c2], [n1.x, n1.y, n1.z], [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], rc);
        T.quad([e, f, c2, d], [n2.x, n2.y, n2.z], [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], rd);
        T.tri([[x0, H, z1], [x0, H + rh - 0.1, zm], [x0, H, z0]], [-1, 0, 0], c); T.tri([[x1, H, z0], [x1, H + rh - 0.1, zm], [x1, H, z1]], [1, 0, 0], c);
      } else {
        const xm = cx, a = [x0 - o, H, z1 + o], b2 = [x0 - o, H, z0 - o], c2 = [xm, H + rh, z0 - o], d = [xm, H + rh, z1 + o];
        const e = [x1 + o, H, z0 - o], f = [x1 + o, H, z1 + o];
        T.quad([b2, a, d, c2], [-(2 * rh), x1 - x0 + 2 * o, 0].map((v, i, arr) => v / Math.hypot(...arr)), [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], rc);
        T.quad([f, e, c2, d], [(2 * rh), x1 - x0 + 2 * o, 0].map((v, i, arr) => v / Math.hypot(...arr)), [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], rd);
        T.tri([[x0, H, z0], [xm, H + rh - 0.1, z0], [x1, H, z0]], [0, 0, -1], c); T.tri([[x1, H, z1], [xm, H + rh - 0.1, z1], [x0, H, z1]], [0, 0, 1], c);
      }
      roofTop = H + rh;
      if (r() < 0.6) T.box(cx + (x1 - x0) * 0.2, cx + (x1 - x0) * 0.2 + 0.7, H + 0.5, H + rh + 0.8, cz - 0.35, cz + 0.35, col('#b8846a'));
    } else {
      T.box(x0 - 0.22, x1 + 0.22, H - 0.1, H + 0.15, z0 - 0.22, z1 + 0.22, trim, { top: false, bottom: true });
      T.box(x0, x1, H + 0.15, H + 0.75, z0, z1, col(shadeHex(colour, 1.08)), { topCol: col('#d8cfc0') });
      roofTop = H + 0.75;
      // rooftop clutter: water tanks, AC units, stair cabin
      const nT = r() < 0.75 ? 1 + Math.floor(r() * 2) : 0;
      for (let k = 0; k < nT; k++) tanks.push(M4(x0 + 1.2 + r() * (x1 - x0 - 2.4), roofTop, z0 + 1.2 + r() * (z1 - z0 - 2.4), r() * 3));
      for (let k = 0; k < 2; k++) if (r() < 0.5) acs.push(M4(x0 + 1 + r() * (x1 - x0 - 2), roofTop, z0 + 1 + r() * (z1 - z0 - 2), r() * 3));
      if (r() < 0.35) T.box(cx - 1.4, cx + 1.4, roofTop, roofTop + 2.4, cz - 1.2, cz + 1.2, col(shadeHex(colour, 0.95)), { topCol: col('#cfc6b6') });
    }
    // Shop: awning + name sign over the front
    if (shop) {
      const [ax, az, bx2, bz2] = faces[front];
      const L = Math.hypot(bx2 - ax, bz2 - az), dx = (bx2 - ax) / L, dz = (bz2 - az) / L, nx = -dz, nz = dx;
      const w = Math.min(L - 1, 9), m0 = (L - w) / 2;
      const p0 = [ax + dx * m0, az + dz * m0], p1 = [ax + dx * (m0 + w), az + dz * (m0 + w)];
      const A = B('awning', cx, cz), ac = col(SHOP_COLOURS[shop.colour % SHOP_COLOURS.length]);
      const y0 = base + 2.85, y1 = base + 2.35, out = 1.6;
      A.quad([[p0[0] + nx * out, y1, p0[1] + nz * out], [p1[0] + nx * out, y1, p1[1] + nz * out], [p1[0] + nx * 0.02, y0, p1[1] + nz * 0.02], [p0[0] + nx * 0.02, y0, p0[1] + nz * 0.02]], [nx * 0.3, 0.95, nz * 0.3], [[0, 0], [w / 1, 0], [w / 1, 1], [0, 1]], ac);
      A.quad([[p0[0] + nx * out, y1 - 0.35, p0[1] + nz * out], [p1[0] + nx * out, y1 - 0.35, p1[1] + nz * out], [p1[0] + nx * out, y1, p1[1] + nz * out], [p0[0] + nx * out, y1, p0[1] + nz * out]], [nx, 0, nz], [[0, 0.85], [w, 0.85], [w, 1], [0, 1]], ac);
      const sw = Math.min(w, 6), s0 = (L - sw) / 2, sy0 = base + 2.95, sy1 = base + 3.55;
      const q0 = [ax + dx * s0 + nx * 0.06, az + dz * s0 + nz * 0.06], q1 = [ax + dx * (s0 + sw) + nx * 0.06, az + dz * (s0 + sw) + nz * 0.06];
      const i = shop.name, u0 = (i % 2) * 0.5, v0 = 1 - (Math.floor(i / 2) + 1) / 6, v1 = v0 + 1 / 6;
      B('signs', cx, cz).quad([[q0[0], sy0, q0[1]], [q1[0], sy0, q1[1]], [q1[0], sy1, q1[1]], [q0[0], sy1, q0[1]]], [nx, 0, nz], [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v1], [u0, v1]], col('#ffffff'));
    }
    collide(x0 - 0.15, z0 - 0.15, x1 + 0.15, z1 + 0.15, roofTop + 1);
    map.buildings.push({ x0, x1, z0, z1, h: roofTop });
  };

  // Fill a block's edges with buildings facing the streets.
  const fillBlock = (bl, { sides = ['-z', '+z', '-x', '+x'], skip = null, houses = false, tall = false } = {}) => {
    const ix0 = bl.x0 + 4, ix1 = bl.x1 - 4, iz0 = bl.z0 + 4, iz1 = bl.z1 - 4;
    const maxD = Math.min(19, (iz1 - iz0) / 2 - 2, (ix1 - ix0) / 2 - 2);
    const row = (a0, a1, place) => {
      let s = a0;
      while (s < a1 - 6) {
        let w = houses ? 9 + r() * 3 : 11 + r() * 12;
        if (a1 - (s + w) < 9) w = a1 - s;
        const d = houses ? 8 + r() * 2 : Math.max(9, maxD - r() * 6);
        const floors = houses ? 2 : tall ? 4 + Math.floor(r() * 5) : 2 + Math.floor(Math.pow(r(), 1.3) * 6);
        const colour = PASTELS[Math.floor(r() * PASTELS.length)];
        const shop = !houses && r() < 0.55 ? { name: Math.floor(r() * SHOP_NAMES.length), colour: Math.floor(r() * 8) } : null;
        place(s, s + w, d, floors, colour, shop);
        s += w + (r() < 0.25 ? 2 + r() * 3 : 0.0);
      }
    };
    const ok = (x0, x1, z0, z1) => !skip || !(x1 > skip.x0 && x0 < skip.x1 && z1 > skip.z0 && z0 < skip.z1);
    const setback = houses ? 6 : 0;
    if (sides.includes('-z')) row(ix0, ix1, (a, b, d, f, c, sh) => { const z0 = iz0 + setback; if (ok(a, b, z0, z0 + d)) building(a, b, z0, z0 + d, f, '-z', { colour: c, shop: sh, house: houses }); });
    if (sides.includes('+z')) row(ix0, ix1, (a, b, d, f, c, sh) => { const z1 = iz1 - setback; if (ok(a, b, z1 - d, z1)) building(a, b, z1 - d, z1, f, '+z', { colour: c, shop: sh, house: houses }); });
    if (sides.includes('-x')) row(iz0 + maxD + 1, iz1 - maxD - 1, (a, b, d, f, c, sh) => { if (ok(ix0, ix0 + d, a, b)) building(ix0, ix0 + d, a, b, f, '-x', { colour: c, shop: sh, house: houses }); });
    if (sides.includes('+x')) row(iz0 + maxD + 1, iz1 - maxD - 1, (a, b, d, f, c, sh) => { if (ok(ix1 - d, ix1, a, b)) building(ix1 - d, ix1, a, b, f, '+x', { colour: c, shop: sh, house: houses }); });
  };

  // Street trees on the outer edge of a block's sidewalk.
  const trees = []; // [x, z, scale, kind]
  const addTree = (x, z, s = 1, kind = r() < 0.18 ? 'fruit' : 'crown') => {
    if (inCorridor(x, z)) return;
    trees.push([x, z, s, kind]); map.trees.push([x, z]);
    collide(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 6);
  };
  const streetTrees = (bl, every = 20) => {
    const edges = [[bl.x0, bl.z0 + 1.3, bl.x1, bl.z0 + 1.3], [bl.x0, bl.z1 - 1.3, bl.x1, bl.z1 - 1.3], [bl.x0 + 1.3, bl.z0, bl.x0 + 1.3, bl.z1], [bl.x1 - 1.3, bl.z0, bl.x1 - 1.3, bl.z1]];
    for (const [ax, az, bx2, bz2] of edges) {
      const L = Math.hypot(bx2 - ax, bz2 - az);
      for (let s = 9; s < L - 9; s += every + r() * 4) {
        if (r() < 0.3) continue;
        addTree(ax + ((bx2 - ax) / L) * s, az + ((bz2 - az) / L) * s, 0.75 + r() * 0.45);
      }
    }
  };

  // --- iterate blocks -----------------------------------------------------------------------
  for (const bl of blks) {
    if (bl.type === 'expo') continue;
    if (bl.type === 'park') { slab(bl, 'park'); continue; }
    if (bl.type === 'green') {
      slab(bl, 'grass'); streetTrees(bl, 12);
      for (let k = 0; k < 14; k++) addTree(bl.x0 + 10 + r() * (bl.x1 - bl.x0 - 20), bl.z0 + 10 + r() * (bl.z1 - bl.z0 - 20), 0.9 + r() * 0.5);
      for (let k = 0; k < 4; k++) benchAt(bl.x0 + 12 + r() * (bl.x1 - bl.x0 - 24), bl.z0 + 12 + r() * (bl.z1 - bl.z0 - 24), r() * 6);
      continue;
    }
    if (bl.type === 'home') {
      slab(bl, 'grass');
      fillBlock(bl, { sides: ['-z'], houses: true, skip: { x0: -17, x1: 14, z0: 255, z1: 300 } });
      fillBlock(bl, { sides: ['+z', '-x', '+x'] });
      streetTrees(bl, 16);
      continue;
    }
    slab(bl, (bl.x1 - bl.x0) > 60 && r() < 0.5 ? 'grass' : 'pave');
    fillBlock(bl, { tall: bl.edge });
    streetTrees(bl, 22);
  }

  // --- park ---------------------------------------------------------------------------------
  {
    const parkTop = new THREE.Mesh(new THREE.PlaneGeometry(PARK.x1 - PARK.x0 - 8, PARK.z1 - PARK.z0 - 8), new THREE.MeshStandardMaterial({ map: parkTexture(), roughness: 0.95 }));
    parkTop.rotation.x = -Math.PI / 2; parkTop.position.set((PARK.x0 + PARK.x1) / 2, KERB + 0.003, (PARK.z0 + PARK.z1) / 2); parkTop.receiveShadow = true; group.add(parkTop);
    // Fountain
    const f = new THREE.Group(); f.position.set(FOUNTAIN.x, KERB, FOUNTAIN.z);
    const stone = new THREE.MeshStandardMaterial({ color: '#e9e1d2', roughness: 0.7 });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.4, 0.7, 48, 1, true), stone); wall.position.y = 0.35; wall.castShadow = true; wall.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.RingGeometry(5.7, 6.35, 48), stone); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.7;
    const water = new THREE.Mesh(new THREE.CircleGeometry(5.75, 48), new THREE.MeshStandardMaterial({ color: '#57a9c9', roughness: 0.08, metalness: 0.2, envMapIntensity: 1.5 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.5;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 1.8, 20), stone); ped.position.y = 0.9; ped.castShadow = true;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.8, 0.5, 28), stone); bowl.position.y = 1.9; bowl.castShadow = true;
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 1.2, 12), stone); ped2.position.y = 2.6;
    const jetMat = new THREE.MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: 0.55, depthWrite: false });
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.6, 12, 1, true), jetMat); jet.position.y = 4.4; jet.rotation.x = Math.PI;
    const spray = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 0.3, 1.6, 20, 1, true), jetMat); spray.position.y = 2.6;
    f.add(wall, rim, water, ped, bowl, ped2, jet, spray); group.add(f);
    updaters.push((t) => { jet.scale.set(1, 0.85 + Math.sin(t * 3.1) * 0.12, 1); spray.scale.set(1 + Math.sin(t * 2.3) * 0.05, 1, 1 + Math.sin(t * 2.3) * 0.05); jetMat.opacity = 0.45 + Math.sin(t * 5) * 0.08; });
    collide(FOUNTAIN.x - 6.3, FOUNTAIN.z - 6.3, FOUNTAIN.x + 6.3, FOUNTAIN.z + 6.3, 3);
    // Pond with ducks
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color: '#4f9db8', roughness: 0.06, metalness: 0.25, envMapIntensity: 1.6 }));
    pond.scale.set(POND.rx, POND.rz, 1); pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, KERB + 0.02, POND.z); group.add(pond);
    for (let a = 0; a < Math.PI * 2; a += 0.25) P('rock', 0, 0).push(M4(POND.x + Math.cos(a) * (POND.rx + 0.6), KERB, POND.z + Math.sin(a) * (POND.rz + 0.6), a * 3, 0.6 + r() * 0.5));
    for (let a = 0; a < Math.PI * 2; a += 0.18) { const x = POND.x + Math.cos(a) * POND.rx, z = POND.z + Math.sin(a) * POND.rz; collide(x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0.4); }
    const duckGeo = mergeGeometries([
      (() => { const g = new THREE.SphereGeometry(0.22, 10, 8); g.scale(1, 0.75, 1.4); g.translate(0, 0.12, 0); return g; })(),
      (() => { const g = new THREE.SphereGeometry(0.12, 10, 8); g.translate(0, 0.32, 0.22); return g; })(),
    ]);
    const ducks = [];
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Mesh(duckGeo, new THREE.MeshStandardMaterial({ color: i === 0 ? '#ffd23f' : '#f4f1ea', roughness: 0.6 }));
      d.castShadow = true; group.add(d); ducks.push({ d, a: r() * 6, s: 0.12 + r() * 0.08, k: 0.4 + r() * 0.35 });
    }
    updaters.push((t, dt) => ducks.forEach((u) => {
      u.a += u.s * dt;
      const x = POND.x + Math.cos(u.a) * POND.rx * u.k, z = POND.z + Math.sin(u.a) * POND.rz * u.k;
      u.d.position.set(x, KERB + 0.03 + Math.sin(t * 2 + u.a) * 0.01, z); u.d.rotation.y = -u.a;
    }));
    // Playground: slide + swing frame
    const pg = new THREE.Group(); pg.position.set(-33, KERB, 107);
    const red = new THREE.MeshStandardMaterial({ color: '#e8453c', roughness: 0.5 }), yel = new THREE.MeshStandardMaterial({ color: '#ffc23d', roughness: 0.5 }), blu = new THREE.MeshStandardMaterial({ color: '#2c6fb7', roughness: 0.5 });
    const add = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; pg.add(o); };
    add(new THREE.BoxGeometry(2, 0.15, 2), yel, -4, 2, 0);
    for (const [x, z] of [[-4.9, -0.9], [-3.1, -0.9], [-4.9, 0.9], [-3.1, 0.9]]) add(new THREE.CylinderGeometry(0.08, 0.08, 2), blu, x, 1, z);
    add(new THREE.BoxGeometry(1.0, 0.08, 4.2), red, -4, 1.0, 2.9, -0.5);
    add(new THREE.BoxGeometry(5, 0.12, 0.12), blu, 4, 2.6, 0);
    for (const x of [1.6, 6.4]) { add(new THREE.CylinderGeometry(0.07, 0.07, 2.8), blu, x, 1.3, -0.7, 0.25); add(new THREE.CylinderGeometry(0.07, 0.07, 2.8), blu, x, 1.3, 0.7, -0.25); }
    for (const x of [3, 5]) { add(new THREE.BoxGeometry(0.6, 0.06, 0.3), yel, x, 0.6, 0); add(new THREE.BoxGeometry(0.02, 2, 0.02), blu, x - 0.25, 1.6, 0); add(new THREE.BoxGeometry(0.02, 2, 0.02), blu, x + 0.25, 1.6, 0); }
    group.add(pg); collide(-39, 104, -26, 111, 3);
    // Trees: promenade avenue + scattered groves that avoid paths, pond and plaza
    for (let z = PARK.z0 + 10; z < PARK.z1 - 6; z += 12) {
      if (Math.abs(z - FOUNTAIN.z) < 22) continue;
      addTree(-9, z, 0.95, 'crown'); addTree(9, z, 0.95, 'crown');
    }
    const free = (x, z) => {
      if (Math.abs(x) < 13) return false;
      if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < 24) return false;
      if (((x - POND.x) / (POND.rx + 5)) ** 2 + ((z - POND.z) / (POND.rz + 5)) ** 2 < 1) return false;
      if (x > -46 && x < -20 && z > 96 && z < 118) return false;
      if (Math.abs(z - FOUNTAIN.z) < 4) return false;
      if (x < PARK.x0 + 11 || x > PARK.x1 - 11 || z < PARK.z0 + 11 || z > PARK.z1 - 11) return false;
      return true;
    };
    let placed = 0;
    for (let k = 0; k < 600 && placed < 70; k++) {
      const x = PARK.x0 + 10 + r() * (PARK.x1 - PARK.x0 - 20), z = PARK.z0 + 10 + r() * (PARK.z1 - PARK.z0 - 20);
      if (!free(x, z) || trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 6.5)) continue;
      addTree(x, z, 0.85 + r() * 0.55); placed++;
    }
    // Hedges along the park edge with openings at the paths
    const hedge = (x0, z0, x1, z1) => { B('paint', (x0 + x1) / 2, (z0 + z1) / 2).box(x0, x1, KERB, KERB + 0.9, z0, z1, col('#5f9a3e'), { topCol: col('#6eab48') }); collide(x0, z0, x1, z1, 1); };
    const hx0 = PARK.x0 + 4.6, hx1 = PARK.x1 - 4.6, hz0 = PARK.z0 + 4.6, hz1 = PARK.z1 - 4.6;
    for (const [a, b] of [[hx0 + 4, -5], [5, hx1 - 4]]) { hedge(a, hz0 - 0.5, b, hz0 + 0.5); hedge(a, hz1 - 0.5, b, hz1 + 0.5); }
    for (const [a, b] of [[hz0 + 4, FOUNTAIN.z - 5], [FOUNTAIN.z + 5, hz1 - 4]]) { hedge(hx0 - 0.5, a, hx0 + 0.5, b); hedge(hx1 - 0.5, a, hx1 + 0.5, b); }
    // Benches & lamps
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + 0.31; benchAt(FOUNTAIN.x + Math.cos(a) * 14.5, FOUNTAIN.z + Math.sin(a) * 14.5, -a + Math.PI / 2 + Math.PI); }
    for (let z = PARK.z0 + 16; z < PARK.z1 - 10; z += 24) { if (Math.abs(z - FOUNTAIN.z) < 20) continue; benchAt(-5.4, z, Math.PI / 2); benchAt(5.4, z + 12, -Math.PI / 2); }
    for (let z = PARK.z0 + 8; z < PARK.z1 - 4; z += 16) { if (Math.abs(z - FOUNTAIN.z) < 18) continue; lampAt(-4.6, z); lampAt(4.6, z); }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; lampAt(FOUNTAIN.x + Math.cos(a) * 16.8, FOUNTAIN.z + Math.sin(a) * 16.8); }
    // Wayfinding totems at both ends of the promenade
    wayfinder(6, PARK.z0 + 3, 0); wayfinder(-6, PARK.z1 - 3, Math.PI);
  }

  // --- benches, lamps, signage helpers (hoisted function declarations) ----------------------
  function benchAt(x, z, ry) { P('bench', x, z).push(M4(x, KERB, z, ry)); const c = Math.cos(ry), s = Math.sin(ry); const hw = Math.abs(c) * 0.95 + Math.abs(s) * 0.35, hd = Math.abs(s) * 0.95 + Math.abs(c) * 0.35; collide(x - hw, z - hd, x + hw, z + hd, 1); }
  function lampAt(x, z, y = KERB) { P('lamp', x, z).push(M4(x, y, z)); collide(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 4); }
  function wayfinder(x, z, ry) {
    const t = new THREE.Group(); t.position.set(x, KERB, z); t.rotation.y = ry;
    const tex = signTexture({ w: 512, h: 1024, title: '', bg: '#0b1f3a', stripe: false });
    const cx = tex.image.getContext('2d');
    drawMark(cx, 'nexora', 256, 170, 180, '#ff3d6e');
    cx.fillStyle = '#fff'; cx.textAlign = 'center'; fitFont(cx, 800, 64, `${EVENT.short} EXPO`, 470); cx.fillText(`${EVENT.short} EXPO`, 256, 330);
    cx.font = `500 40px ${FONT}`; cx.fillStyle = '#b8c6dc'; cx.fillText(EVENT.hall, 256, 390);
    cx.fillStyle = '#ff3d6e'; cx.font = `800 220px ${FONT}`; cx.fillText(ry === 0 ? '↑' : '↓', 256, 680);
    cx.fillStyle = '#fff'; cx.font = `600 44px ${FONT}`; cx.fillText(ry === 0 ? 'Straight ahead' : 'Back to the park', 256, 800);
    tex.needsUpdate = true;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.3, 0.25), new THREE.MeshStandardMaterial({ color: '#0b1f3a', roughness: 0.5 })); body.position.y = 1.15; body.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.25 }));
    face.position.set(0, 1.2, 0.13); const back = face.clone(); back.rotation.y = Math.PI; back.position.z = -0.13;
    t.add(body, face, back); group.add(t); collide(x - 0.6, z - 0.3, x + 0.6, z + 0.3, 2.4);
  }

  // --- expo grounds -----------------------------------------------------------------------
  const expoSign = expoSignTexture();
  {
    const plaza = B('plaza', 0, 0);
    // Paving around the hall, not under it: one slab over the whole block sat 2 cm above the hall
    // floor and covered its floor graphics (the entrance logo vanished as the camera moved).
    const { minX: hx0, maxX: hx1, minZ: hz0, maxZ: hz1 } = HALL;   // the hall floor's own edges (Hall.js)
    plaza.flat(EXPO.x0, EXPO.x1, EXPO.z0, hz0, 0.02, col('#ffffff'), 8);   // north
    plaza.flat(EXPO.x0, EXPO.x1, hz1, EXPO.z1, 0.02, col('#ffffff'), 8);   // south (entrance side)
    plaza.flat(EXPO.x0, hx0, hz0, hz1, 0.02, col('#ffffff'), 8);           // west
    plaza.flat(hx1, EXPO.x1, hz0, hz1, 0.02, col('#ffffff'), 8);           // east
    // shell around the hall (outward-facing faces only; the hall interior is in Hall.js)
    const S = B('paint', 0, 0), H = 15, X0 = -40.6, X1 = 40.6, Z0 = -30.6, Z1 = 30.6;
    const white = col('#f3f4f6'), glassC = col('#34506e'), coral = col('#ff3d6e'), navy = col('#0b1f3a');
    const band = (ax, az, bx, bz) => {
      S.wall(ax, az, bx, bz, 0, 0.6, col('#c9cdd3')); S.wall(ax, az, bx, bz, 0.6, 8, white);
      S.wall(ax, az, bx, bz, 8, 11.6, glassC); S.wall(ax, az, bx, bz, 11.6, 13, white); S.wall(ax, az, bx, bz, 13, H, navy);
    };
    band(X0, Z0, X0, Z1); band(X1, Z1, X1, Z0); band(X1, Z0, X0, Z0);
    band(X0, Z1, -10, Z1); band(10, Z1, X1, Z1);
    S.wall(-10, Z1, 10, Z1, 6, 8, white); S.wall(-10, Z1, 10, Z1, 8, 11.6, glassC); S.wall(-10, Z1, 10, Z1, 11.6, 13, white); S.wall(-10, Z1, 10, Z1, 13, H, navy);
    S.box(X0 - 0.3, X1 + 0.3, H, H + 0.5, Z0 - 0.3, Z1 + 0.3, coral, { topCol: col('#d9dde2') });
    // vertical fins
    for (let x = X0 + 4; x < X1 - 2; x += 4) { if (Math.abs(x) < 16) continue; P('fin', x, 0).push(M4(x, 0, Z1 + 0.3)); P('fin', x, 0).push(M4(x, 0, Z0 - 0.3)); }
    for (let z = Z0 + 4; z < Z1 - 2; z += 4) { P('fin', 0, z).push(M4(X0 - 0.3, 0, z, Math.PI / 2)); P('fin', 0, z).push(M4(X1 + 0.3, 0, z, Math.PI / 2)); }
    // entrance canopy
    S.box(-16, 16, 7.2, 7.8, Z1, 40, col('#ffffff'), { bottom: true, topCol: col('#d9dde2') });
    S.box(-16, 16, 7.0, 7.2, 39.6, 40, coral, { top: false });
    for (const x of [-15, -7.5, 7.5, 15]) { S.box(x - 0.35, x + 0.35, 0, 7.2, 39.0, 39.7, col('#e7e9ec')); collide(x - 0.4, 39, x + 0.4, 39.7, 7.5); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(30, 3.75), new THREE.MeshStandardMaterial({ map: expoSign, emissive: '#fff', emissiveMap: expoSign, emissiveIntensity: 0.3 }));
    sign.position.set(0, 9.7, 40.05); group.add(sign);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(30.4, 4, 0.3), new THREE.MeshStandardMaterial({ color: '#0b1f3a' })); signBack.position.set(0, 9.7, 39.85); group.add(signBack);
    // Grand entrance: a reflective glass curtain wall above the canopy, framed by steel mullions.
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(32, 7.2), new THREE.MeshStandardMaterial({ color: '#6f8fae', roughness: 0.06, metalness: 0.92, envMapIntensity: 1.4 }));
    curtain.position.set(0, 11.4, Z1 + 0.09); group.add(curtain);
    const mull = new THREE.MeshStandardMaterial({ color: '#d5d9df', roughness: 0.3, metalness: 0.7 });
    const mGeo = new THREE.BoxGeometry(0.16, 7.2, 0.22), tGeo = new THREE.BoxGeometry(32, 0.14, 0.2);
    const mi = new THREE.InstancedMesh(mGeo, mull, 17);
    for (let i = 0; i <= 16; i++) mi.setMatrixAt(i, M4(-16 + i * 2, 11.4, Z1 + 0.14));
    group.add(mi);
    for (const y of [9.6, 12.0, 14.6]) { const tr = new THREE.Mesh(tGeo, mull); tr.position.set(0, y, Z1 + 0.14); group.add(tr); }
    // Animated LED pylons either side of the approach.
    const pylonLed = ledScreen({ w: 384, h: 1024, portrait: true, period: 5 });
    const ledMat = ledMaterial(pylonLed.texture);
    for (const x of [-11.5, 11.5]) {
      const py = new THREE.Mesh(new THREE.BoxGeometry(2.0, 7.2, 0.7), new THREE.MeshStandardMaterial({ color: '#0b1f3a', roughness: 0.4, metalness: 0.3 }));
      py.position.set(x, 3.6, 47); py.castShadow = true; group.add(py);
      for (const sd of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 6.0), ledMat); f.position.set(x, 3.75, 47 + sd * 0.36); if (sd < 0) f.rotation.y = Math.PI; group.add(f); }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.8), new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false })); cap.position.set(x, 7.25, 47); group.add(cap);
      collide(x - 1.0, 46.6, x + 1.0, 47.4, 7.2);
    }
    let ledAcc = 0;
    updaters.push((t, dt) => { ledAcc += dt; if (ledAcc > 0.1) { ledAcc = 0; pylonLed.update(t); } });
    // Carpeted approach from the plaza to the doors, edged in coral.
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(7, 26), new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    runner.rotation.x = -Math.PI / 2; runner.position.set(0, 0.045, Z1 + 13); runner.receiveShadow = true; group.add(runner);
    for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 26), new THREE.MeshBasicMaterial({ color: '#ff3d6e', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); e.rotation.x = -Math.PI / 2; e.position.set(sd * 3.6, 0.06, Z1 + 13); group.add(e); }
    const big = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshStandardMaterial({ map: expoSign, emissive: '#fff', emissiveMap: expoSign, emissiveIntensity: 0.2 }));
    big.position.set(0, 18.2, 0); big.rotation.y = 0; group.add(big);
    const bigB = new THREE.Mesh(new THREE.BoxGeometry(40.6, 5.4, 0.5), new THREE.MeshStandardMaterial({ color: '#0b1f3a' })); bigB.position.set(0, 18.2, -0.3); group.add(bigB);
    for (const x of [-16, 16]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3, 0.4), new THREE.MeshStandardMaterial({ color: '#3a3f47' })); leg.position.set(x, 16, -0.3); group.add(leg); }
    // side banners
    for (const [x, ry] of [[X0 - 0.35, -Math.PI / 2], [X1 + 0.35, Math.PI / 2]]) for (const z of [-15, 0, 15]) {
      const t = flagTexture(Math.abs(z / 15 + (x > 0 ? 3 : 0)) | 0);
      const b2 = new THREE.Mesh(new THREE.PlaneGeometry(5, 7.5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
      b2.position.set(x, 4.6, z); b2.rotation.y = ry; group.add(b2);
    }
    // flags along the plaza front
    const flagMat = [0, 1, 2, 3].map((i) => {
      const m = new THREE.MeshStandardMaterial({ map: flagTexture(i), side: THREE.DoubleSide, roughness: 0.8 });
      m.userData.time = { value: 0 };
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = m.userData.time;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float w = uv.x; transformed.z += sin(uTime * 4.0 + position.x * 2.2) * 0.18 * w; transformed.y += sin(uTime * 3.0 + position.x * 1.7) * 0.05 * w;`);
      };
      return m;
    });
    const flagGeo = new THREE.PlaneGeometry(2.6, 1.6, 12, 4); flagGeo.translate(1.3, 0, 0);
    let fi = 0;
    for (let x = -44; x <= 44; x += 8) {
      if (Math.abs(x) < 10) continue;
      P('pole', x, 58).push(M4(x, 0, 58));
      const f2 = new THREE.Mesh(flagGeo, flagMat[fi++ % 4]); f2.position.set(x + 0.1, 9.6, 58); group.add(f2);
      collide(x - 0.15, 57.85, x + 0.15, 58.15, 11);
    }
    updaters.push((t) => flagMat.forEach((m) => { m.userData.time.value = t; }));
    // plaza planters + trees, lamps, benches, bus shelter
    for (const x of [-48, 48]) for (let z = -54; z <= 56; z += 11) addTree(x, z, 0.9 + r() * 0.2, 'crown');
    for (const x of [-30, -22, 22, 30]) { addTree(x, 48, 0.85, x < 0 ? 'fruit' : 'crown'); B('paint', x, 48).box(x - 1.5, x + 1.5, 0, 0.6, 46.5, 49.5, col('#c9b79a'), { topCol: col('#6b4a2e') }); collide(x - 1.5, 46.5, x + 1.5, 49.5, 1); }
    for (const x of [-20, 20]) for (const z of [44, 56]) lampAt(x, z, 0);
    for (const x of [-26, 26]) benchAt(x, 53.5, 0);
    // bus/taxi shelter on the boulevard
    const sh = B('paint', 32, 61); sh.box(26, 36, 2.6, 2.8, 60.2, 62.6, col('#2f3a48'), { bottom: true }); sh.box(26, 26.15, 0, 2.6, 60.2, 62.4, col('#3a3f47')); sh.box(35.85, 36, 0, 2.6, 60.2, 62.4, col('#3a3f47'));
    sh.box(26, 36, 0, 2.6, 60.2, 60.32, col('#9fb6c9')); sh.box(27, 35, 0.45, 0.55, 60.6, 61.2, col('#c98a3a'));
    collide(26, 60.2, 36, 60.5, 3);
    const ts = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.6), new THREE.MeshStandardMaterial({ map: signTexture({ w: 512, h: 200, title: 'SHUTTLE · TAXI', sub: EVENT.name, bg: '#ff3d6e', accent: '#0b1f3a' }) }));
    ts.position.set(31, 1.6, 60.12); ts.rotation.y = Math.PI; group.add(ts);
    // low kerb strip around the expo grounds (walkable)
    const k = B('kerb', 0, 0);
    kerbFace(k, EXPO.x0, EXPO.z1, EXPO.x1, EXPO.z1, 0, 0.06);
  }

  // --- the apartment building's forecourt (the building itself is built in Office.js) ---------
  {
    const T = B('paint', -2, 262);
    // light granite paving from the pavement to the facade
    B('pave', -2, 264).flat(-13.4, 10.4, 261.0, 267.85, KERB + 0.05, col('#d8d4cc'), 3);
    // low board-marked concrete planters with clipped hedges (path to the entrance and the
    // flythrough corridor at x ≈ 0 left open)
    for (const [x0, x1] of [[-13, -6.0], [1.4, 9.8]]) {
      T.box(x0, x1, KERB, KERB + 0.55, 261.4, 262.4, col('#c9c5bd'), { topCol: col('#c9c5bd') });
      T.box(x0 + 0.12, x1 - 0.12, KERB + 0.55, KERB + 0.95, 261.52, 262.28, col('#4f7d3d'), { topCol: col('#5e8f47') });
      collide(x0, 261.4, x1, 262.4, 1);
    }
    // bollard lights along the entrance path and a bike rack
    for (const z of [262.8, 264.6, 266.4]) for (const x of [-5.4, -2.0]) { T.box(x - 0.08, x + 0.08, KERB, KERB + 0.8, z - 0.08, z + 0.08, col('#2a2d31')); T.box(x - 0.085, x + 0.085, KERB + 0.62, KERB + 0.72, z - 0.085, z + 0.085, col('#fff3d6')); }
    for (let i = 0; i < 5; i++) { const x = 4 + i * 0.7; T.box(x - 0.03, x + 0.03, KERB, KERB + 0.75, 264.8, 264.86, col('#9aa0a6')); T.box(x - 0.03, x + 0.03, KERB + 0.7, KERB + 0.76, 264.86, 265.5, col('#9aa0a6')); T.box(x - 0.03, x + 0.03, KERB, KERB + 0.75, 265.44, 265.5, col('#9aa0a6')); }
    addTree(-9.6, 264.6, 0.8, 'crown'); addTree(7.2, 264.4, 0.75, 'crown'); addTree(12.6, 276, 0.95, 'crown'); addTree(-15, 280, 1, 'fruit');
    // the building (footprint matches Office.js: x -12.8 … 9.6, z 267.85 … 283.2)
    collide(-12.8, 267.85, 9.6, 283.2, 20);
  }

  // --- power lines, signals and street lamps ----------------------------------------------
  const wirePts = [];
  const poles = [];
  const poleLine = (axis, c, side) => {
    for (const sg of segs.filter((s) => s.axis === axis && s.c === c)) {
      for (let s = sg.a + 14; s < sg.b - 14; s += 32) {
        if (nearInt(axis, s, c) || nearInt(axis, s + 4, c) || nearInt(axis, s - 4, c)) continue;
        const x = axis === 'x' ? s : c + side * (RW + 0.6), z = axis === 'x' ? c + side * (RW + 0.6) : s;
        if (inCorridor(x, z) || (Math.abs(x) < 8 && (Math.abs(z - 64.6) < 3 || Math.abs(z - 75.4) < 3))) continue;
        if (x > PARK.x0 && x < PARK.x1 && z > PARK.z0 && z < PARK.z1) continue;
        poles.push({ x, z, axis });
      }
    }
  };
  for (const z of ROADS_Z) poleLine('x', z, 1);
  for (const x of [-240, -150, 150, 240]) poleLine('z', x, -1);
  poles.forEach((p) => { P('epole', p.x, p.z).push(M4(p.x, KERB, p.z, p.axis === 'x' ? 0 : Math.PI / 2)); collide(p.x - 0.18, p.z - 0.18, p.x + 0.18, p.z + 0.18, 9); });
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    if (a.axis !== b.axis || Math.hypot(a.x - b.x, a.z - b.z) > 70) continue;
    for (const [off, y] of [[-0.55, 8.6], [0, 8.6], [0.55, 8.6]]) {
      const ox = a.axis === 'x' ? 0 : off, oz = a.axis === 'x' ? off : 0;
      const L = Math.hypot(a.x - b.x, a.z - b.z), sag = 0.35 + L * 0.012;
      let px = a.x + ox, pz = a.z + oz, py = y + KERB;
      for (let k = 1; k <= 10; k++) {
        const u = k / 10, nx = a.x + (b.x - a.x) * u + ox, nz = a.z + (b.z - a.z) * u + oz, ny = y + KERB - sag * 4 * u * (1 - u);
        wirePts.push(px, py, pz, nx, ny, nz); px = nx; py = ny; pz = nz;
      }
    }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
  group.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#2b2b30', fog: true })));
  // Traffic signals on every corner; lamps per axis toggled by the cycle.
  const sigLamps = { xr: [], xg: [], zr: [], zg: [] };
  for (const p of ints) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = p.x + sx * (RW + 0.9), z = p.z + sz * (RW + 0.9);
    if (blks.some((b) => b.type === 'park' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) continue;
    P('sigpole', x, z).push(M4(x, KERB, z)); collide(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 4);
    // faces toward x traffic (±x) and z traffic (±z)
    sigLamps.xr.push(M4(x - sx * 0.22, KERB + 3.75, z)); sigLamps.xg.push(M4(x - sx * 0.22, KERB + 3.25, z));
    sigLamps.zr.push(M4(x, KERB + 3.75, z - sz * 0.22)); sigLamps.zg.push(M4(x, KERB + 3.25, z - sz * 0.22));
  }
  // corner street lamps
  for (const p of ints) for (const [sx, sz] of [[-1, 1], [1, -1]]) { const x = p.x + sx * (RW + 1.5), z = p.z + sz * (RW + 4); if (!blks.some((b) => b.type === 'park' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) lampAt(x, z); }

  // --- elevated metro along x = 150 ------------------------------------------------------
  const MX = 150, MY = 9;
  {
    const T = B('paint', MX, 0);
    for (let z = BOUNDS.minZ; z < BOUNDS.maxZ; z += 30) {
      if (ints.some((p) => p.x === MX && Math.abs(p.z - z) < 9)) continue;
      P('pillar', MX, z).push(M4(MX, 0, z)); collide(MX - 0.7, z - 0.7, MX + 0.7, z + 0.7, MY);
    }
    for (let z = BOUNDS.minZ; z < BOUNDS.maxZ; z += 60) {
      const B2 = B('paint', MX, z + 30);
      B2.box(MX - 3.4, MX + 3.4, MY, MY + 0.9, z, Math.min(z + 60, BOUNDS.maxZ), col('#e8dccb'), { bottom: true, topCol: col('#9a948a') });
      B2.box(MX - 3.4, MX - 3.2, MY + 0.9, MY + 1.9, z, Math.min(z + 60, BOUNDS.maxZ), col('#e8dccb'), { topCol: col('#e8dccb') });
      B2.box(MX + 3.2, MX + 3.4, MY + 0.9, MY + 1.9, z, Math.min(z + 60, BOUNDS.maxZ), col('#e8dccb'), { topCol: col('#e8dccb') });
    }
    void T;
  }
  const trainGeo = mergeGeometries([
    (() => { const g = new THREE.BoxGeometry(3, 3, 18); g.translate(0, 1.5, 0); return g; })(),
  ]);
  const trainMat = [new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: '#ff3d6e', roughness: 0.4 })];
  const train = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const car = new THREE.Mesh(trainGeo, trainMat[0]); car.position.z = i * 18.6; car.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.9, 18), new THREE.MeshStandardMaterial({ color: '#2b3a4a', roughness: 0.2 })); stripe.position.set(0, 2.0, i * 18.6);
    const band = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.25, 18), trainMat[1]); band.position.set(0, 0.9, i * 18.6);
    train.add(car, stripe, band);
  }
  train.position.set(MX + 1.5, MY + 0.95, 0); group.add(train);
  let trainZ = BOUNDS.minZ, trainDir = 1;
  updaters.push((t, dt) => {
    trainZ += trainDir * 16 * dt;
    if (trainZ > BOUNDS.maxZ - 80) { trainDir = -1; train.position.x = MX - 1.5; }
    if (trainZ < BOUNDS.minZ) { trainDir = 1; train.position.x = MX + 1.5; }
    train.position.z = trainZ;
  });

  // --- distant skyline (no collision; fades into haze) -----------------------------------
  {
    const S = new Builder();
    const rr = rng(7);
    for (let i = 0; i < 260; i++) {
      const a = rr() * Math.PI * 2, d = 470 + rr() * 520;
      const x = Math.cos(a) * d, z = Math.sin(a) * d + 135;
      if (x > BOUNDS.minX - 20 && x < BOUNDS.maxX + 20 && z > BOUNDS.minZ - 20 && z < BOUNDS.maxZ + 20) continue;
      const w = 18 + rr() * 30, h = 12 + Math.pow(rr(), 2) * 70;
      S.box(x - w / 2, x + w / 2, 0, h, z - w / 2, z + w / 2, col(PASTELS[Math.floor(rr() * PASTELS.length)], 0.92));
    }
    const m = new THREE.Mesh(S.geometry(), MAT.facade); group.add(m);
  }

  // --- build chunk meshes -------------------------------------------------------------------
  const matFor = { facade: MAT.facade, paint: MAT.paint, pave: MAT.pave, kerb: MAT.kerb, grass: MAT.grass, marks: MAT.marks, awning: MAT.awning, signs: MAT.signs, plaza: MAT.plaza };
  for (const ch of chunks.values()) for (const [kind, b] of Object.entries(ch)) {
    if (b.empty) continue;
    const m = new THREE.Mesh(b.geometry(), matFor[kind]);
    m.receiveShadow = true;
    m.castShadow = kind === 'facade' || kind === 'paint' || kind === 'awning';
    group.add(m);
  }

  // --- instanced props ------------------------------------------------------------------------
  const tg = treeGeometries();
  const leaf = leafMaterial(), trunk = trunkMaterial();
  const tchunks = new Map();
  for (const t of trees) { const key = Math.floor(t[0] / CHUNK) + ',' + Math.floor(t[1] / CHUNK); (tchunks.get(key) || tchunks.set(key, []).get(key)).push(t); }
  const greens = ['#ffffff', '#e9f2d6', '#f6ffe3', '#dbe7c4', '#fff6d6'].map((h) => new THREE.Color(h));
  for (const list of tchunks.values()) {
    const crowns = list.filter((t) => t[3] === 'crown'), fruits = list.filter((t) => t[3] === 'fruit');
    const mk = (geo, mat, arr, tint) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach(([x, z, s], i) => { im.setMatrixAt(i, M4(x, KERB, z, (x * 7 + z * 3) % 6.28, s)); if (tint) im.setColorAt(i, greens[Math.abs(Math.floor(x * 13 + z * 7)) % greens.length]); });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    };
    mk(tg.trunk, trunk, list);
    mk(tg.crown, leaf, crowns, true);
    mk(tg.fruit, leaf, fruits, true);
  }
  const propGeo = {
    bench: (() => {
      const wood = '#b77a45', iron = '#3a3f47';
      const parts = [[1.8, 0.08, 0.5, 0, 0.45, 0, wood], [1.8, 0.4, 0.06, 0, 0.75, -0.24, wood], [0.08, 0.45, 0.5, -0.8, 0.22, 0, iron], [0.08, 0.45, 0.5, 0.8, 0.22, 0, iron]];
      return mergeGeometries(parts.map(([w, h, d, x, y, z, c]) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return colorize(g, c); }));
    })(),
    lamp: mergeGeometries([colorize(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8).translate(0, 2.1, 0), '#2f3540'), colorize(new THREE.SphereGeometry(0.28, 12, 10).translate(0, 4.35, 0), '#fff1c9')]),
    epole: mergeGeometries([colorize(new THREE.CylinderGeometry(0.12, 0.17, 9.2, 7).translate(0, 4.6, 0), '#8c7a66'), colorize(new THREE.BoxGeometry(0.1, 0.12, 1.6).translate(0, 8.6, 0), '#6b5d4e'), colorize(new THREE.BoxGeometry(0.5, 0.7, 0.4).translate(0, 7.3, 0.2), '#7d8790')]),
    sigpole: mergeGeometries([colorize(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8).translate(0, 2.1, 0), '#2f3540'), colorize(new THREE.BoxGeometry(0.42, 1.1, 0.42).translate(0, 3.5, 0), '#22262c')]),
    tank: colorize(new THREE.CylinderGeometry(0.75, 0.75, 1.4, 14).translate(0, 0.7, 0), '#2a2a2e'),
    ac: colorize(new THREE.BoxGeometry(1.0, 0.7, 0.7).translate(0, 0.35, 0), '#c9ced4'),
    fin: colorize(new THREE.BoxGeometry(0.35, 15, 0.6).translate(0, 7.5, 0), '#e6e8ec'),
    pole: colorize(new THREE.CylinderGeometry(0.07, 0.09, 11, 8).translate(0, 5.5, 0), '#e9ebee'),
    pillar: colorize(new THREE.CylinderGeometry(0.65, 0.75, MY, 12).translate(0, MY / 2, 0), '#ddd2c2'),
    rock: colorize(new THREE.DodecahedronGeometry(0.7, 0).translate(0, 0.1, 0), '#b9b0a0'),
  };
  for (const { kind, list } of props.values()) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(propGeo[kind], MAT.paint, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = kind !== 'rock'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  for (const [kind, list] of [['tank', tanks], ['ac', acs]]) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(propGeo[kind], MAT.paint, list.length); list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true; im.computeBoundingSphere(); group.add(im);
  }
  // Signal lamps (emissive, toggled by the cycle)
  const lampGeo = new THREE.SphereGeometry(0.13, 8, 6);
  const sig = {};
  for (const [k, c] of [['xr', '#ff3b30'], ['xg', '#2fe07a'], ['zr', '#ff3b30'], ['zg', '#2fe07a']]) {
    const im = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), sigLamps[k].length);
    sigLamps[k].forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); group.add(im); sig[k] = im;
  }
  const signal = (axis, t) => { const c = t % 26; return axis === 'x' ? c < 11 : c >= 13 && c < 24; };

  // --- traffic ---------------------------------------------------------------------------------
  const lanes = [];
  for (const sg of segs) for (const dir of [1, -1]) {
    const lat = sg.axis === 'x' ? sg.c + dir * 2.8 : sg.c - dir * 2.8;
    const crossings = sg.axis === 'x' ? ROADS_X.filter((x) => x >= sg.a - 1 && x <= sg.b + 1) : ROADS_Z.filter((z) => z >= sg.a && z <= sg.b && (z !== 160 || Math.abs(sg.c) >= 60));
    lanes.push({ ...sg, dir, lat, crossings, cars: [] });
  }
  const kinds = {
    car: { geo: carGeometry('car'), len: 4.2, list: [] }, van: { geo: carGeometry('van'), len: 4.8, list: [] }, bus: { geo: carGeometry('bus'), len: 10.5, list: [] },
  };
  const cars = [];
  for (const ln of lanes) {
    const L = ln.b - ln.a, n = Math.max(1, Math.round(L / 120));
    for (let i = 0; i < n; i++) {
      const roll = r(), kind = roll < 0.07 ? 'bus' : roll < 0.17 ? 'van' : 'car';
      const c = { lane: ln, kind, s: ln.a + ((i + r() * 0.6) / n) * L, v: 6 + r() * 4, vmax: kind === 'bus' ? 8 : 9 + r() * 4, len: kinds[kind].len, idx: kinds[kind].list.length, stopT: 0, honked: 0, x: 0, z: 0, yaw: 0 };
      c.colour = kind === 'bus' ? '#ff3d6e' : CAR_COLOURS[Math.floor(r() * CAR_COLOURS.length)];
      kinds[kind].list.push(c); ln.cars.push(c); cars.push(c);
    }
  }
  const vmat = vehicleMaterial();
  for (const k of Object.values(kinds)) {
    k.mesh = new THREE.InstancedMesh(k.geo, vmat, k.list.length);
    k.list.forEach((c, i) => k.mesh.setColorAt(i, new THREE.Color(c.colour)));
    k.mesh.castShadow = true; k.mesh.receiveShadow = true; k.mesh.frustumCulled = false;
    k.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(k.mesh);
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  let horn = null;
  const updateTraffic = (t, dt, player) => {
    for (const ln of lanes) {
      const cs = ln.cars;
      cs.sort((a, b) => (a.s - b.s) * ln.dir);
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        let vT = c.vmax;
        const front = c.s + ln.dir * c.len / 2;
        // signals
        if (!signal(ln.axis, t)) {
          for (const X of ln.crossings) {
            const stop = X - ln.dir * (RW + 4.6);
            const d = (stop - front) * ln.dir;
            if (d > -0.8 && d < 34) { vT = Math.min(vT, d < 0.3 ? 0 : Math.sqrt(2 * 4.5 * d)); break; }
          }
        }
        // car ahead
        const ahead = cs[i + 1];
        if (ahead) { const gap = (ahead.s - c.s) * ln.dir - (ahead.len + c.len) / 2; vT = Math.min(vT, Math.max(0, (gap - 2.5) * 0.9)); }
        // the player on the road ahead
        let blocked = false;
        if (player) {
          const pl = ln.axis === 'x' ? player.z : player.x, ps = ln.axis === 'x' ? player.x : player.z;
          const da = (ps - front) * ln.dir;
          if (Math.abs(pl - ln.lat) < 2.3 && da > -c.len && da < 11) { vT = Math.min(vT, Math.max(0, da - 2.2) * 0.8); blocked = da < 6; }
        }
        const acc = vT > c.v ? 3 : 9;
        c.v += Math.max(-acc * dt, Math.min(acc * dt, vT - c.v));
        c.s += c.v * dt * ln.dir;
        if (ln.dir > 0 && c.s > ln.b + 6) c.s = ln.a - 6; else if (ln.dir < 0 && c.s < ln.a - 6) c.s = ln.b + 6;
        c.stopT = blocked && c.v < 0.3 ? c.stopT + dt : 0;
        if (c.stopT > 1.6 && t - c.honked > 6) { c.honked = t; horn?.(c); }
        if (ln.axis === 'x') { c.x = c.s; c.z = ln.lat; c.yaw = ln.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
        else { c.x = ln.lat; c.z = c.s; c.yaw = ln.dir > 0 ? 0 : Math.PI; }
      }
    }
    for (const k of Object.values(kinds)) {
      k.list.forEach((c, i) => { _q.setFromAxisAngle(UP, c.yaw); _p.set(c.x, 0, c.z); _m.compose(_p, _q, _s); k.mesh.setMatrixAt(i, _m); });
      k.mesh.instanceMatrix.needsUpdate = true;
    }
    const xs = signal('x', t), zs = signal('z', t);
    sig.xg.visible = xs; sig.xr.visible = !xs; sig.zg.visible = zs; sig.zr.visible = !zs;
  };

  // --- pedestrians ------------------------------------------------------------------------
  const SKIN = ['#8d5a3b', '#e7b98e', '#c68d64', '#f1c9a5', '#6b4630', '#d9a77f'], HAIR = ['#1d140e', '#3b2a1e', '#6b4a2b', '#c9a46a', '#2a2a2a'];
  const TOPS = ['#e64b3c', '#3c7fe6', '#f2c230', '#2fae6b', '#ff8a3d', '#7a5cd6', '#f4f4f4', '#e86aa6', '#4ec3d9', '#2b4c7e'];
  const pick = (a) => a[Math.floor(r() * a.length)];
  const peds = [];
  const loops = [];
  const near = blks.filter((b) => b.type !== 'expo' && b.type !== 'park' && Math.abs((b.x0 + b.x1) / 2) < 220 && (b.z0 + b.z1) / 2 > -120);
  for (const b of near) { const o = 2.5; loops.push({ kind: 'rect', x0: b.x0 + o, x1: b.x1 - o, z0: b.z0 + o, z1: b.z1 - o, y: KERB }); }
  const parkLoops = [{ kind: 'circle', x: FOUNTAIN.x, z: FOUNTAIN.z, rad: 10.5, y: KERB }, { kind: 'rect', x0: PARK.x0 + 7, x1: PARK.x1 - 7, z0: PARK.z0 + 7, z1: PARK.z1 - 7, y: KERB }, { kind: 'line', x0: -1.6, z0: PARK.z0 + 4, x1: -1.6, z1: PARK.z1 - 4, y: KERB }, { kind: 'line', x0: 1.6, z0: PARK.z1 - 4, x1: 1.6, z1: PARK.z0 + 4, y: KERB }];
  const pathPoint = (lp, s, out) => {
    if (lp.kind === 'circle') { const a = s / lp.rad; out.x = lp.x + Math.cos(a) * lp.rad; out.z = lp.z + Math.sin(a) * lp.rad; out.yaw = Math.atan2(-Math.sin(a), Math.cos(a)); return; }
    if (lp.kind === 'line') {
      const L = Math.hypot(lp.x1 - lp.x0, lp.z1 - lp.z0), u = ((s % (2 * L)) + 2 * L) % (2 * L), back = u > L, k = back ? 2 - u / L : u / L;
      out.x = lp.x0 + (lp.x1 - lp.x0) * k + (back ? 1.2 : 0); out.z = lp.z0 + (lp.z1 - lp.z0) * k;
      out.yaw = Math.atan2((lp.x1 - lp.x0) * (back ? -1 : 1), (lp.z1 - lp.z0) * (back ? -1 : 1)); return;
    }
    const w = lp.x1 - lp.x0, h = lp.z1 - lp.z0, per = 2 * (w + h), u = ((s % per) + per) % per;
    if (u < w) { out.x = lp.x0 + u; out.z = lp.z0; out.yaw = Math.PI / 2; }
    else if (u < w + h) { out.x = lp.x1; out.z = lp.z0 + (u - w); out.yaw = 0; }
    else if (u < 2 * w + h) { out.x = lp.x1 - (u - w - h); out.z = lp.z1; out.yaw = -Math.PI / 2; }
    else { out.x = lp.x0; out.z = lp.z1 - (u - 2 * w - h); out.yaw = Math.PI; }
  };
  const makePed = (lp, s, speed) => {
    const fem = r() > 0.5;
    const look = {
      frame: fem ? 'f' : 'm', shirt: pick(TOPS), pants: pick(['#2a2d34', '#3b4252', '#5a4b3c', '#22324a', '#7a6a55']), skin: pick(SKIN), hair: pick(HAIR),
      hairStyle: fem ? pick(['long', 'bun', 'long']) : pick(['short', 'buzz', 'quiff']), skirt: fem && r() > 0.6, sleeves: r() > 0.5 ? 'short' : 'long',
      shoes: pick(['#1a1a1a', '#f0f0f0', '#5a4630']), height: (fem ? 0.95 : 1) + (r() - 0.5) * 0.08, shadow: true, toon: true,
    };
    const hi = createPerson(look, { street: true }), lod = hi.root;
    group.add(lod);
    peds.push({ lp, s, speed, lod, hi, pos: { x: 0, z: 0, yaw: 0 }, wait: 0 });
  };
  for (let i = 0; i < 20; i++) { const lp = loops[Math.floor(r() * loops.length)]; makePed(lp, r() * 400, 1.0 + r() * 0.45); }
  for (let i = 0; i < 8; i++) { const lp = parkLoops[i % parkLoops.length]; makePed(lp, r() * 300, 0.9 + r() * 0.5); }
  // a few visitors waiting outside the expo entrance, chatting
  const idlers = [];
  for (const [x, z, yaw] of [[-6, 44, 0.6], [-5, 45.2, -2.4], [7, 43, -0.8], [8.2, 43.6, 2.2], [12, 52, 3.0], [-13, 51, 1.4], [-12, 52.2, -1.8]]) {
    const look = castPerson(r); if (look.prop === 'phone' && r() < 0.5) look.prop = null;
    const h = createPerson(look, { street: true });
    h.root.position.set(x, 0, z); h.root.rotation.y = yaw; group.add(h.root); idlers.push(h);
  }
  // Exhibition-day footfall: visitors streaming across the plaza to the main doors (and a few
  // heading back out to the shuttle stop).
  const arrivals = [];
  const resetArrival = (a, first) => {
    const edge = { x: (r() - 0.5) * 80, z: 60 + r() * 3 }, door = { x: (r() - 0.5) * 4.5, z: 31.6 };
    [a.from, a.to] = a.out ? [door, edge] : [edge, door];
    a.u = first ? r() : 0;
    a.len = Math.hypot(a.to.x - a.from.x, a.to.z - a.from.z);
    a.yaw = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z);
  };
  for (let i = 0; i < 14; i++) {
    const look = castPerson(r);
    const hi = createPerson(look, { street: true }), lod = hi.root; group.add(lod);
    const a = { lod, hi, out: i % 4 === 3, speed: 1.05 + r() * 0.35, pos: { x: 0, z: 0 } };
    resetArrival(a, true); arrivals.push(a);
  }
  const tmp = { x: 0, z: 0, yaw: 0 };
  const updatePeds = (t, dt, cam) => {
    for (const p of peds) {
      p.s += p.speed * dt;
      pathPoint(p.lp, p.s, tmp);
      p.lod.position.set(tmp.x, p.lp.y, tmp.z);
      let d = tmp.yaw - p.pos.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.pos.yaw += d * Math.min(1, dt * 6);
      p.lod.rotation.y = p.pos.yaw; p.pos.x = tmp.x; p.pos.z = tmp.z;
      p.hi.update(dt, p.speed);
    }
    idlers.forEach((h, i) => { h.update(dt, 0, { talk: ((t / 5 + (i >> 1)) | 0) % 2 === i % 2, listen: ((t / 5 + (i >> 1)) | 0) % 2 !== i % 2 }); });
    for (const a of arrivals) {
      a.u += (a.speed * dt) / a.len;
      if (a.u >= 1) resetArrival(a, false);
      const x = a.from.x + (a.to.x - a.from.x) * a.u, z = a.from.z + (a.to.z - a.from.z) * a.u;
      a.lod.position.set(x, 0, z); a.lod.rotation.y = a.yaw; a.pos.x = x; a.pos.z = z;
      a.hi.update(dt, a.speed);
    }
  };

  // --- sky, clouds, objective beacon ----------------------------------------------------
  const sky = createSky(); group.add(sky);
  const { group: cloudGroup, clouds } = createClouds(r); group.add(cloudGroup);
  updaters.push((t, dt) => clouds.forEach((c) => { c.position.x += dt * 2.5; if (c.position.x > 760) c.position.x = -760; }));
  const beacon = new THREE.Group(); beacon.position.set(EXPO_DOOR.x, 0, EXPO_DOOR.z + 6);
  // A quiet marker only (no glowing pink column): a soft white ring that pulses on the ground.
  const ringM = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
  ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.05; beacon.add(ringM);
  group.add(beacon);
  updaters.push((t) => { ringM.scale.setScalar(1 + (t % 2.4) * 0.12); ringM.material.opacity = 0.35 * (1 - (t % 2.4) / 2.4); });

  // Stand-in glazing for the entrance when the hall interior isn't being drawn (seen from afar).
  const entranceGlass = new THREE.Mesh(new THREE.PlaneGeometry(20, 6), new THREE.MeshStandardMaterial({ color: '#2c4058', roughness: 0.15, metalness: 0.4 }));
  entranceGlass.position.set(0, 3, 30.35); group.add(entranceGlass);

  // --- interface ----------------------------------------------------------------------------
  const fog = new THREE.Fog(HAZE, 170, 1050);
  const _cp = new THREE.Vector3();
  // From inside the hall the town shows only through the glazed entrance; when that opening is out
  // of view the whole town (hundreds of draw calls) is skipped.
  return {
    group, fog, map, sky, cloudGroup,
    set onHorn(fn) { horn = fn; },
    setBeacon(on) { beacon.visible = on; },
    setEntranceGlass(on) { entranceGlass.visible = on; },
    update(dt, t, camera, player) {
      // Always drawn: hiding the town whenever the doorway left the view made the whole outdoor
      // ground appear in one go as the visitor turned. The renderer culls what is off screen anyway.
      group.visible = true;
      sky.position.copy(camera.position);
      updaters.forEach((u) => u(t, dt));
      updateTraffic(t, dt, player);
      updatePeds(t, dt, camera);
      void _cp;
    },
    // Keep the player out of cars and passers-by (dynamic obstacles).
    pushOut(pos, rad) {
      for (const c of cars) {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        if (dx * dx + dz * dz > 49) continue;
        const ca = Math.cos(c.yaw), sa = Math.sin(c.yaw);
        // into car-local frame (car faces local +z)
        let lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;
        const hw = (c.kind === 'bus' ? 1.28 : 0.96) + rad, hl = c.len / 2 + rad;
        if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
          if (hw - Math.abs(lx) < hl - Math.abs(lz)) lx = Math.sign(lx || 1) * hw; else lz = Math.sign(lz || 1) * hl;
          pos.x = c.x + lx * ca + lz * sa; pos.z = c.z - lx * sa + lz * ca;
        }
      }
      for (const p of peds.concat(arrivals)) {
        const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z, d2 = dx * dx + dz * dz, R = rad + 0.3;
        if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = p.pos.x + (dx / d) * R; pos.z = p.pos.z + (dz / d) * R; }
      }
    },
  };
}

function colorize(g, hex) {
  const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g;
}
