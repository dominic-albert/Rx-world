// The visitor's workplace: a meeting room at Brightwater Retail Group's head office, where their
// manager briefs them on the problem (plastic packaging) that sends them to the show. It is a separate set, far from
// the town (beyond the fog), shown only during the brief with its own camera and shots.
// Room-local metres: window wall at x = -4, screen wall at z = -2.8, the visitor's seat at the origin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { loadActor } from './Actor.js';
import { canvas, toTexture, FONT, drawMark } from './textures.js';
import { EVENT } from '../data/booths.js';

const ORIGIN = new THREE.Vector3(0, 0, -1600);
const X0 = -4, X1 = 4, Z0 = -2.8, Z1 = 3.2, CEIL = 2.9;
const ME = { x: -0.3, z: 0.42 };                 // the visitor's chair (facing the screen, -Z)
const BOSS = { x: 1.75, z: -2.0 };               // the manager, standing beside the screen
const SEAT = { y: 0, z: 0 };                     // the seated clip's offset onto our chair (tuned by eye)

const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const rnd = (() => { let s = 98765; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

class Kit {
  constructor() { this.parts = new Map(); }
  add(mat, g) { if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(g.index ? g.toNonIndexed() : g); return g; }
  box(mat, x0, x1, y0, y1, z0, z1) {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    return this.add(mat, g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  }
  geo(mat, g, x, y, z, ry = 0) { if (ry) g.rotateY(ry); return this.add(mat, g.translate(x, y, z)); }
  build(parent, cast = true) {
    for (const [mat, gs] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = true; parent.add(m);
    }
    this.parts.clear();
  }
}

// --- textures ---------------------------------------------------------------------------------
function carpetTexture() {
  const [c, x] = canvas(512, 512); x.fillStyle = '#5d6168'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = 0.94 + rnd() * 0.1; x.fillStyle = `rgba(${(96 * t) | 0},${(100 * t) | 0},${(108 * t) | 0},1)`; x.fillRect(i * 128 + 1, j * 128 + 1, 126, 126); }
  for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.08})`; x.fillRect(rnd() * 512, rnd() * 512, 2, 1); }
  return c;
}
function skylineTexture() {
  const [c, x] = canvas(2048, 640);
  const g = x.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, '#9cc4ea'); g.addColorStop(0.7, '#dfe9f2'); g.addColorStop(1, '#eef1f2');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 640);
  for (let layer = 0; layer < 3; layer++) {
    let px = -20;
    while (px < 2048) {
      const w = 60 + rnd() * 140, h = (layer === 0 ? 120 : layer === 1 ? 220 : 320) + rnd() * (layer === 2 ? 220 : 160);
      const tone = [[178, 190, 204], [140, 154, 170], [96, 108, 124]][layer];
      x.fillStyle = `rgb(${tone.map((v) => (v * (0.92 + rnd() * 0.12)) | 0).join(',')})`;
      x.fillRect(px, 640 - h, w, h);
      if (layer === 2) for (let wy = 640 - h + 14; wy < 630; wy += 18) for (let wx = px + 8; wx < px + w - 10; wx += 14) { x.fillStyle = `rgba(220,235,250,${0.15 + rnd() * 0.25})`; x.fillRect(wx, wy, 8, 10); }
      px += w + (layer === 2 ? 30 + rnd() * 80 : 4);
    }
  }
  return c;
}
function slideTexture() {
  // One message, readable from across the room: the problem, two numbers, one trend, the goal.
  const [c, x] = canvas(1024, 576);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1024, 576);
  x.fillStyle = '#12355b'; x.fillRect(0, 0, 1024, 76);
  x.fillStyle = '#fff'; x.font = `700 30px ${FONT}`; x.fillText('Customer feedback', 44, 50);
  x.fillStyle = '#1f2430'; x.font = `800 44px ${FONT}`; x.fillText('Shoppers want less plastic', 44, 150);
  // the two numbers the boss quotes
  x.fillStyle = '#d6264e'; x.font = `800 112px ${FONT}`; x.fillText('3×', 44, 300);
  x.fillStyle = '#4d5361'; x.font = `600 26px ${FONT}`; x.fillText('more complaints', 214, 250); x.fillText('this year', 214, 284);
  x.fillStyle = '#12355b'; x.font = `800 64px ${FONT}`; x.fillText('6 in 10', 44, 410);
  x.fillStyle = '#4d5361'; x.font = `600 26px ${FONT}`; x.fillText('would switch brand', 290, 398);
  // the trend: complaints rising month by month
  x.fillStyle = '#6b7280'; x.font = `600 20px ${FONT}`; x.fillText('Complaints per month', 640, 214);
  const bars = [31, 38, 46, 58, 74, 96];
  bars.forEach((v, i) => {
    const h = v * 1.85, bx = 640 + i * 58;
    x.fillStyle = i === bars.length - 1 ? '#d6264e' : '#c9d9ea'; x.fillRect(bx, 420 - h, 40, h);
    x.fillStyle = '#6b7280'; x.font = `600 18px ${FONT}`; x.textAlign = 'center'; x.fillText(['A', 'M', 'J', 'J', 'A', 'S'][i], bx + 20, 448); x.textAlign = 'left';
  });
  // the ask
  x.fillStyle = '#12355b'; x.fillRect(0, 490, 1024, 86);
  x.fillStyle = '#fff'; x.font = `700 28px ${FONT}`; x.fillText('Goal: eco-friendly packaging that fits our lines', 44, 543);
  return c;
}
function searchTexture() {
  const [c, x] = canvas(768, 480);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 768, 480);
  x.fillStyle = '#e9ecf1'; x.fillRect(0, 0, 768, 34);
  ['#ff5f57', '#ffbd2e', '#28c840'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(20 + i * 20, 17, 6, 0, 7); x.fill(); });
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(90, 8, 420, 18, 9); x.fill();
  x.fillStyle = '#5d6472'; x.font = `500 12px ${FONT}`; x.fillText('search.example/?q=eco+friendly+packaging+suppliers', 102, 21);
  x.strokeStyle = '#d0d5dd'; x.lineWidth = 1.5; x.beginPath(); x.roundRect(30, 52, 500, 38, 19); x.stroke();
  x.fillStyle = '#1f2430'; x.font = `500 15px ${FONT}`; x.fillText('eco-friendly packaging suppliers trade show', 52, 76);
  x.fillStyle = '#6b7280'; x.font = `500 11px ${FONT}`; x.fillText('About 2,310 results', 32, 112);
  // top result: the show
  x.fillStyle = '#fff4f7'; x.beginPath(); x.roundRect(22, 124, 724, 150, 10); x.fill();
  x.strokeStyle = '#ff3d6e'; x.lineWidth = 2; x.beginPath(); x.roundRect(22, 124, 724, 150, 10); x.stroke();
  drawMark(x, 'nexora', 52, 152, 26, '#ff3d6e');
  x.fillStyle = '#4d5361'; x.font = `500 12px ${FONT}`; x.fillText(EVENT.site, 74, 156);
  x.fillStyle = '#1a0dab'; x.font = `700 21px ${FONT}`; x.fillText(`${EVENT.name} — Retail, Technology & Innovation`, 36, 192);
  x.fillStyle = '#1f2430'; x.font = `600 14px ${FONT}`; x.fillText(`${EVENT.dates} · ${EVENT.venue}`, 36, 218);
  x.fillStyle = '#4d5361'; x.font = `500 13.5px ${FONT}`; x.fillText('Meet sustainable packaging suppliers and see their samples in person.', 36, 242);
  x.fillText('Exhibitors include Verdana Pack (home-compostable packaging). Registration open.', 36, 262);
  // other results
  [['Compostable or recyclable? A buyer’s guide', 'grocer-weekly.example › guides'], ['What does plastic-free packaging cost?', 'packaging-forum.example › threads']].forEach(([t, u], i) => {
    const y = 314 + i * 74;
    x.fillStyle = '#4d5361'; x.font = `500 12px ${FONT}`; x.fillText(u, 36, y);
    x.fillStyle = '#1a0dab'; x.font = `600 17px ${FONT}`; x.fillText(t, 36, y + 24);
    x.fillStyle = '#8a909b'; x.font = `500 12.5px ${FONT}`; x.fillText('Compare materials, costs and how they run on existing packing lines…', 36, y + 46);
  });
  return c;
}
function logoTexture() {
  const [c, x] = canvas(1024, 160);
  x.fillStyle = 'rgba(255,255,255,0.0)'; x.fillRect(0, 0, 1024, 160);
  x.fillStyle = '#12355b'; x.beginPath(); x.arc(70, 80, 46, 0, 7); x.fill();
  x.fillStyle = '#ffffff'; x.font = `800 52px ${FONT}`; x.textAlign = 'center'; x.fillText('B', 70, 99); x.textAlign = 'left';
  x.fillStyle = '#12355b'; x.font = `800 60px ${FONT}`; x.fillText('BRIGHTWATER', 140, 92);
  x.fillStyle = '#4b6c8f'; x.font = `600 26px ${FONT}`; x.fillText('RETAIL GROUP · HEAD OFFICE', 144, 132);
  return c;
}

// --- the set ----------------------------------------------------------------------------------
export class Workplace {
  constructor(scene) {
    const room = this.group = new THREE.Group();
    room.position.copy(ORIGIN); room.visible = false;
    scene.add(room);
    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 120);
    this.build(room);

    // Cast: the visitor and their manager — realistic actors with facial rigs (world/Actor.js).
    this.speaker = null; this.voice = null; this.ready = false;
    this.laptopAt = new THREE.Vector3(ME.x, 0.8, -0.12).add(ORIGIN);
    const stub = { root: new THREE.Group(), update() {}, play() {}, setMood() {}, head: null };
    this.me = stub; this.boss = stub;
    Promise.all([loadActor('Business_Male_03.mid.glb', 'rocketbox-anims-male.glb'), loadActor('Business_Female_04.mid.glb', 'rocketbox-anims-female.glb')]).then(([me, boss]) => {
      me.root.position.set(ME.x, SEAT.y, ME.z + SEAT.z); me.root.rotation.y = Math.PI; room.add(me.root);
      me.play('sit_table_idle', 0); me.setMood('attentive');
      boss.root.position.set(BOSS.x, 0, BOSS.z);
      boss.root.rotation.y = Math.atan2(ME.x - BOSS.x, ME.z - BOSS.z) + 0.25;
      room.add(boss.root);
      boss.play('listen', 0); boss.setMood('neutral');
      this.me = me; this.boss = boss; this.ready = true;
      me.update(0.1, {}); boss.update(0.1, {});
    }).catch((e) => console.warn('[workplace] actors failed to load', e));

    const L = (x, y, z) => new THREE.Vector3(x, y, z).add(ORIGIN);
    const D = (x, y, z) => new THREE.Vector3(x, y, z);
    // Shots: start point, drift (m/s) and look target, room-local.
    this.shots = {
      wide: { pos: L(3.35, 1.85, 2.75), drift: D(-0.05, -0.01, -0.04), look: L(-0.4, 0.95, -1.0) },
      over: { pos: L(-0.2, 1.45, 1.05), drift: D(0.015, 0, -0.025), look: L(1.55, 1.4, -2.0) },
      boss: { pos: L(0.15, 1.45, -0.5), drift: D(0.02, 0, -0.02), look: L(BOSS.x, 1.48, BOSS.z) },
      screen: { pos: L(0.55, 1.58, 0.05), drift: D(0, 0, -0.025), look: L(0.6, 1.5, Z0) },
      me: { pos: L(1.3, 1.48, -1.45), drift: D(-0.02, 0, 0.02), look: L(ME.x, 1.1, ME.z) },
      laptop: { pos: L(0.02, 1.2, 0.48), drift: D(-0.006, -0.006, -0.02), look: L(ME.x, 0.87, -0.24) },
    };
    this.shot = 'wide'; this.shotT = 0; this.t = 0;
    this.focus = L(0, 1, -0.8);
    this.place();
  }

  build(room) {
    RectAreaLightUniformsLib.init();
    const K = new Kit();
    const wall = std('#eceae6', 0.92), white = std('#f8f8f6', 0.9), dark = std('#23272d', 0.45, 0.4), steel = std('#c4c8cd', 0.3, 0.85);
    const walnut = std('#6b4a33', 0.45), oak = std('#b38a5e', 0.5), fabric = std('#3c4a5e', 0.95), quartz = std('#f2f1ee', 0.3);
    const glassMat = new THREE.MeshStandardMaterial({ color: '#dceaf0', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const frost = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, roughness: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const leaf = std('#3f6d3a', 0.7);

    // shell
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), std('#ffffff', 0.95, 0, { map: toTexture(carpetTexture(), { repeat: [(X1 - X0) / 2, (Z1 - Z0) / 2] }) }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2); floor.receiveShadow = true; room.add(floor);
    K.box(wall, X0, X1, 0, CEIL, Z0 - 0.12, Z0);
    K.box(wall, X0, X1, 0, CEIL, Z1, Z1 + 0.12);
    K.box(white, X0 - 0.2, X1 + 0.2, CEIL, CEIL + 0.15, Z0 - 0.12, Z1 + 0.12);
    K.box(dark, X0, X1, 0, 0.07, Z0, Z0 + 0.015); K.box(dark, X0, X1, 0, 0.07, Z1 - 0.015, Z1);
    // ceiling light panels (the room's lights are below)
    const glow = new THREE.MeshBasicMaterial({ color: '#fbfbf6' });
    for (const x of [-2.2, 0, 2.2]) for (const z of [-1.2, 1.4]) K.box(glow, x - 0.55, x + 0.55, CEIL - 0.012, CEIL - 0.002, z - 0.55, z + 0.55);

    // window wall (x = X0): floor-to-ceiling glazing with mullions, the city beyond
    K.box(glassMat, X0 - 0.03, X0 - 0.01, 0.05, CEIL, Z0, Z1);
    for (let z = Z0; z <= Z1 + 0.01; z += (Z1 - Z0) / 4) K.box(dark, X0 - 0.06, X0 + 0.02, 0, CEIL, z - 0.03, z + 0.03);
    K.box(dark, X0 - 0.06, X0 + 0.02, 0, 0.05, Z0, Z1); K.box(dark, X0 - 0.06, X0 + 0.02, CEIL - 0.06, CEIL, Z0, Z1);
    const city = new THREE.Mesh(new THREE.PlaneGeometry(60, 18.75), new THREE.MeshBasicMaterial({ map: toTexture(skylineTexture()), fog: false, toneMapped: false }));
    city.position.set(X0 - 14, 3.2, 0.2); city.rotation.y = Math.PI / 2; room.add(city);
    const sill = new THREE.Mesh(new THREE.PlaneGeometry(14, 60), std('#c9ced4', 0.9)); // terrace roof below
    sill.rotation.x = -Math.PI / 2; sill.position.set(X0 - 7, -0.6, 0); room.add(sill);

    // corridor side (x = X1): glass partition with a frosted band and the company name
    K.box(glassMat, X1 + 0.01, X1 + 0.03, 0.05, CEIL, Z0, Z1);
    K.box(frost, X1 - 0.005, X1 + 0.005, 0.95, 1.45, Z0 + 0.1, Z1 - 0.1);
    for (const z of [Z0, 0.2, Z1]) K.box(dark, X1 - 0.02, X1 + 0.06, 0, CEIL, z - 0.03, z + 0.03);
    K.box(wall, X1 + 2.2, X1 + 2.3, 0, CEIL, Z0, Z1);       // corridor wall beyond
    K.box(std('#8a9bb0', 0.9), X1 + 0.1, X1 + 2.2, -0.01, 0.0, Z0, Z1);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.31), new THREE.MeshBasicMaterial({ map: toTexture(logoTexture()), transparent: true }));
    logo.position.set(X1 + 2.18, 1.9, 0.2); logo.rotation.y = -Math.PI / 2; room.add(logo);

    // back wall: oak slats, the presentation screen and a credenza
    for (let x = -3.6; x < -1.3; x += 0.1) K.box(oak, x, x + 0.05, 0.07, CEIL, Z0, Z0 + 0.04);
    K.box(dark, -0.62, 1.82, 0.88, 2.24, Z0, Z0 + 0.05);
    const slide = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 1.3275), new THREE.MeshBasicMaterial({ map: toTexture(slideTexture()), toneMapped: false }));
    slide.position.set(0.6, 1.56, Z0 + 0.052); room.add(slide);
    K.box(walnut, -0.7, 1.9, 0, 0.62, Z0 + 0.02, Z0 + 0.48);
    K.box(quartz, -0.72, 1.92, 0.62, 0.65, Z0 + 0.02, Z0 + 0.5);
    K.geo(std('#e8e4dc', 0.5), new THREE.CylinderGeometry(0.09, 0.07, 0.26, 18), -0.4, 0.78, Z0 + 0.25);
    for (let i = 0; i < 6; i++) K.geo(leaf, new THREE.IcosahedronGeometry(0.08, 0).scale(0.6, 1.5, 0.3), -0.4 + Math.sin(i) * 0.05, 0.98 + (i % 3) * 0.05, Z0 + 0.25 + Math.cos(i) * 0.05, i);

    // front wall: whiteboard with sticky notes
    K.box(white, -1.8, 0.8, 0.95, 2.1, Z1 - 0.03, Z1);
    K.box(steel, -1.8, 0.8, 0.92, 0.95, Z1 - 0.08, Z1);
    [['#ffd65a', -1.5, 1.8], ['#ff9fb8', -1.2, 1.75], ['#9fd4ff', -0.9, 1.85], ['#ffd65a', -1.35, 1.5], ['#b6f0a8', -0.6, 1.55]].forEach(([col, x, y]) => K.box(std(col, 0.9), x, x + 0.16, y, y + 0.16, Z1 - 0.035, Z1 - 0.03));

    // conference table: walnut top on two dark panel legs
    const tz0 = -1.38, tz1 = 0.2, tx0 = -1.85, tx1 = 1.25;
    K.box(walnut, tx0, tx1, 0.71, 0.75, tz0, tz1);
    K.box(dark, tx0 + 0.35, tx0 + 0.4, 0, 0.71, tz0 + 0.2, tz1 - 0.2); K.box(dark, tx1 - 0.4, tx1 - 0.35, 0, 0.71, tz0 + 0.2, tz1 - 0.2);
    K.box(dark, tx0 + 0.35, tx1 - 0.35, 0.6, 0.64, (tz0 + tz1) / 2 - 0.02, (tz0 + tz1) / 2 + 0.02);
    // chairs (facing the table)
    const chair = (cx, cz, ry) => {
      const part = (mat, g, lx, ly, lz, rx = 0) => { if (rx) g.rotateX(rx); g.translate(lx, ly, lz); g.rotateY(ry); g.translate(cx, 0, cz); K.add(mat, g); };
      part(fabric, new THREE.BoxGeometry(0.5, 0.07, 0.48), 0, 0.47, 0);
      part(fabric, new THREE.BoxGeometry(0.46, 0.55, 0.05), 0, 0.84, 0.26, -0.12);
      part(steel, new THREE.CylinderGeometry(0.025, 0.025, 0.38, 10), 0, 0.24, 0);
      for (let i = 0; i < 5; i++) part(steel, new THREE.BoxGeometry(0.035, 0.025, 0.3).translate(0, 0, 0.15).rotateY(i * 1.2566), 0, 0.05, 0);
      for (const s of [-1, 1]) part(dark, new THREE.BoxGeometry(0.04, 0.02, 0.26), s * 0.27, 0.66, 0.02);
    };
    for (const x of [-1.25, ME.x, 0.62]) chair(x, ME.z, 0);
    for (const x of [-1.25, -0.3]) chair(x, tz0 - 0.24, Math.PI);
    chair(0.75, tz0 - 0.42, Math.PI + 0.5);                  // the manager's, pushed back
    // on the table: the visitor's laptop, notepads, coffee, a conference phone
    K.geo(std('#e9e3d8', 0.4), new THREE.CylinderGeometry(0.04, 0.035, 0.1, 18), 0.12, 0.8, 0.02);
    K.geo(std('#e9e3d8', 0.4), new THREE.CylinderGeometry(0.04, 0.035, 0.1, 18), 0.62, 0.8, -1.2);
    K.box(std('#f4f2ec', 0.9), -1.42, -1.12, 0.75, 0.758, -0.15, 0.06);
    K.box(std('#f4f2ec', 0.9), 0.48, 0.78, 0.75, 0.758, -0.15, 0.06);
    K.geo(dark, new THREE.CylinderGeometry(0.16, 0.18, 0.04, 3), -0.4, 0.77, -0.65);
    // plants
    for (const [px, pz] of [[X0 + 0.45, Z0 + 0.45], [X0 + 0.45, Z1 - 0.45], [X1 - 0.4, Z1 - 0.45]]) {
      K.geo(std('#d3cdc2', 0.85), new THREE.CylinderGeometry(0.22, 0.17, 0.46, 20), px, 0.23, pz);
      for (let i = 0; i < 18; i++) { const a = i * 2.4, h = 0.6 + (i / 18) * 0.9, r = 0.1 + Math.sin(i) * 0.06; K.geo(leaf, new THREE.IcosahedronGeometry(0.12, 1).scale(1, 0.2, 0.7).rotateZ(0.5).rotateY(a), px + Math.cos(a) * r, h, pz + Math.sin(a) * r); }
    }
    K.build(room);

    // the visitor's laptop (screen faces them, +Z) with the search that finds the show
    const lap = new THREE.Group(); lap.position.set(ME.x, 0.75, -0.12);
    const alu = std('#c9ccd1', 0.3, 0.8);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.24), alu); base.position.y = 0.0075; lap.add(base);
    const lid = new THREE.Group(); lid.position.set(0, 0.015, -0.12); lid.rotation.x = -0.28; lap.add(lid);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.23, 0.008), alu); lidM.position.y = 0.115; lid.add(lidM);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.2), new THREE.MeshBasicMaterial({ map: toTexture(searchTexture()), toneMapped: false }));
    scr.position.set(0, 0.117, 0.0045); lid.add(scr);
    room.add(lap);

    // light: daylight through the glazing, the ceiling panels, a touch of warmth over the table
    const day = new THREE.RectAreaLight('#eef4ff', 4.2, Z1 - Z0, CEIL - 0.2);
    day.position.set(X0 + 0.05, CEIL / 2, (Z0 + Z1) / 2); day.rotation.y = -Math.PI / 2; room.add(day);
    const panels = new THREE.RectAreaLight('#fff6ea', 2.6, 5, 3);
    panels.position.set(0, CEIL - 0.02, 0.1); panels.rotation.x = -Math.PI / 2; room.add(panels);
    const fill = new THREE.PointLight('#ffe6c8', 1.6, 7, 1.8); fill.position.set(0.4, 2.3, -0.6); room.add(fill);
    this.lights = [day, panels, fill];
  }

  setActive(on) {
    if (on === this.group.visible) return;
    this.group.visible = on;
    for (const l of this.lights) l.visible = on;
  }

  setShot(name) { if (this.shots[name] && name !== this.shot) { this.shot = name; this.shotT = 0; this.place(); } }

  place() {
    const s = this.shots[this.shot], k = Math.min(this.shotT, 14);
    this.camera.position.copy(s.pos).addScaledVector(s.drift, k);
    this.camera.position.y += Math.sin(this.t * 0.5) * 0.004;
    this.camera.lookAt(s.look);
  }

  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  update(dt) {
    this.t += dt; this.shotT += dt;
    this.place();
    // The line being spoken (set by the UI): { who, line (brief.json entry), fps, time() }.
    const v = this.voice, t = v ? v.time() : 0;
    const talking = v && v.line.spans?.some(([a, b]) => t >= a - 0.15 && t <= b + 0.5);
    this.speaker = v ? (talking ? v.who : null) : null;
    const { me, boss } = this;
    // body: Sara gestures while she speaks and listens otherwise; the visitor sits at the table and
    // looks down at the laptop while they look the show up
    boss.play(this.speaker === 'boss' ? 'talk' : 'listen');
    me.play('sit_table_idle');
    // moods follow the line (brief.json `mood`), the listener stays attentive
    const mood = v?.line.mood;
    if (mood !== this.mood) {
      this.mood = mood;
      boss.setMood(v?.who === 'boss' ? mood || 'neutral' : 'attentive');
      me.setMood(v?.who === 'me' ? mood || 'neutral' : 'attentive');
    }
    // they look at each other; on the laptop the visitor looks down at the screen
    const meHead = me.head?.getWorldPosition(new THREE.Vector3()), bossHead = boss.head?.getWorldPosition(new THREE.Vector3());
    const onLaptop = this.shot === 'laptop';
    const lineFor = (who) => (v && v.who === who ? v.line : null);
    boss.update(dt, { line: lineFor('boss'), listening: lineFor('me'), t, fps: v?.fps, lookAt: meHead });
    me.update(dt, { line: lineFor('me'), listening: lineFor('boss'), t, fps: v?.fps, lookAt: onLaptop ? this.laptopAt : bossHead, lookShare: onLaptop ? 1 : 0.6 });
  }
}
