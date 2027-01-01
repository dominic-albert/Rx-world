// The visitor's HOME: a contemporary first-floor apartment in a six-storey residential building
// on the street south of the park. Registration happens at the desk in its open-plan living room
// (oak floor, slatted feature wall, kitchen with island, lounge by the floor-to-ceiling glazing).
// The building lives in the same scene as the town and the expo; the opening flythrough circles
// the building from high up, descends to the balcony and glides in through the open slider, then
// camera "shots" frame the room.
//
// Room coordinates are local (glazing at x = -2.6, desk at the origin, apartment floor at y = 0)
// and the group is placed/rotated by HOME from Town.js so the glazing faces the park.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { loadModelAvatar } from '../player/ModelAvatar.js';
import { canvas, toTexture, FONT, drawMark } from './textures.js';
import { HOME, KERB } from './Town.js';
import { EVENT } from '../data/booths.js';

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// The procedural look of the player (fallback avatar in Player.js if the model can't load).
export const PLAYER_LOOK = { toon: true, shirt: '#f2f3f1', jacket: '#476689', pants: '#476689', tie: '#4c5fb3', tiePattern: 'plaid', skin: '#e2aa84', hair: '#4a3021', hairStyle: 'quiff', moustache: 'beard', shoes: '#9a5a2c', sole: '#3a2416', eyes: '#4a3424', watch: true, prop: 'briefcase', badge: false, shadow: true };

// --- layout (room-local metres) --------------------------------------------------------------
export const LIFT = 3.4;                       // the apartment is one floor up
const GY = KERB - (HOME.y + LIFT);             // street level in local coords
const FH = 3.3;                                // storey height (floor-to-floor)
const BX0 = -2.75, BX1 = 12.6;                 // building: front facade plane … back wall
const BAY = 1.6, BZ0 = -9.2, NB = 14, BZ1 = BZ0 + NB * BAY; // 14 facade bays along z
const TOPY = 5 * FH;                           // roof (ground floor + five storeys above)
const RX0 = -2.6, RX1 = 6.8, RZ0 = -1.2, RZ1 = 8.4, CEIL = 2.85; // the apartment's living room
const OPEN = { z0: RZ0 + 0.08, z1: 1.95 };     // lift-and-slide door, open (the camera flies in here)

// --- materials & textures ----------------------------------------------------------------------
const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const rnd = (() => { let s = 1234567; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

function oakTexture(planks = 8, len = 1024) {
  const [c, x] = canvas(1024, len), pw = 1024 / planks;
  for (let i = 0; i < planks; i++) {
    let y = -rnd() * len;
    while (y < len) {
      const l = 300 + rnd() * 500, tone = 0.88 + rnd() * 0.22;
      x.fillStyle = `rgb(${(201 * tone) | 0},${(160 * tone) | 0},${(112 * tone) | 0})`; x.fillRect(i * pw, y, pw, l);
      for (let k = 0; k < 26; k++) { // grain
        x.strokeStyle = `rgba(${90 + rnd() * 40},${55 + rnd() * 30},25,${0.05 + rnd() * 0.08})`; x.lineWidth = 1 + rnd() * 1.5;
        const gx = i * pw + rnd() * pw; x.beginPath(); x.moveTo(gx, y); x.bezierCurveTo(gx + (rnd() - 0.5) * 10, y + l * 0.3, gx + (rnd() - 0.5) * 10, y + l * 0.7, gx + (rnd() - 0.5) * 6, y + l); x.stroke();
      }
      x.fillStyle = 'rgba(60,40,20,.35)'; x.fillRect(i * pw, y, pw, 2);
      y += l;
    }
    x.fillStyle = 'rgba(60,40,20,.3)'; x.fillRect(i * pw, 0, 2, len);
  }
  return c;
}
function fabricTexture(hex, n = 14000) {
  const [c, x] = canvas(256, 256); x.fillStyle = hex; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.07})`; x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1); }
  return c;
}
function tileTexture() {
  const [c, x] = canvas(512, 256); x.fillStyle = '#d9d5cd'; x.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) {
    const t = 0.94 + rnd() * 0.06; x.fillStyle = `rgb(${(246 * t) | 0},${(244 * t) | 0},${(239 * t) | 0})`;
    x.fillRect(k * 128 + 2, r * 32 + 2, 124, 28);
  }
  return c;
}
function rugTexture() {
  const [c, x] = canvas(512, 384); x.fillStyle = '#d8cfbf'; x.fillRect(0, 0, 512, 384);
  x.strokeStyle = '#8c7b66'; x.lineWidth = 10; x.strokeRect(22, 22, 468, 340);
  x.strokeStyle = '#b8a991'; x.lineWidth = 3; x.strokeRect(42, 42, 428, 300);
  for (let i = 0; i < 30000; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '60,50,40'},${rnd() * 0.08})`; x.fillRect(rnd() * 512, rnd() * 384, 2, 2); }
  return c;
}
function artTexture() {
  const [c, x] = canvas(600, 400); x.fillStyle = '#efe9df'; x.fillRect(0, 0, 600, 400);
  x.fillStyle = '#c96f4a'; x.beginPath(); x.arc(220, 210, 120, 0, 7); x.fill();
  x.fillStyle = '#2f4858'; x.fillRect(300, 80, 170, 250);
  x.fillStyle = '#d9b26f'; x.beginPath(); x.arc(420, 300, 70, 0, 7); x.fill();
  x.strokeStyle = '#1d1d1d'; x.lineWidth = 3; x.beginPath(); x.moveTo(80, 330); x.bezierCurveTo(200, 250, 380, 380, 540, 120); x.stroke();
  return c;
}
function claddingTexture() {
  const [c, x] = canvas(256, 512); x.fillStyle = '#a8764a'; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 8; i++) { const t = 0.9 + rnd() * 0.2; x.fillStyle = `rgb(${(168 * t) | 0},${(118 * t) | 0},${(74 * t) | 0})`; x.fillRect(i * 32 + 2, 0, 28, 512); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(70,40,20,${rnd() * 0.12})`; x.fillRect(rnd() * 256, rnd() * 512, 1, 20 + rnd() * 60); }
  return c;
}

function screenTexture(kind) {
  const [c, x] = canvas(768, 480);
  const g = x.createLinearGradient(0, 0, 768, 480); g.addColorStop(0, '#0b1f3a'); g.addColorStop(1, '#26214f');
  x.fillStyle = g; x.fillRect(0, 0, 768, 480);
  x.fillStyle = '#1a2a46'; x.fillRect(0, 0, 768, 34);
  x.fillStyle = '#ff5f57'; x.beginPath(); x.arc(20, 17, 6, 0, 7); x.fill();
  x.fillStyle = '#ffbd2e'; x.beginPath(); x.arc(40, 17, 6, 0, 7); x.fill();
  x.fillStyle = '#28c840'; x.beginPath(); x.arc(60, 17, 6, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(90, 8, 400, 18);
  x.fillStyle = '#c9d6ea'; x.font = `500 12px ${FONT}`; x.fillText(kind === 'laptop' ? `${EVENT.site}/` : EVENT.regSite, 100, 21);
  if (kind === 'laptop') {
    // Mirrors the show website's home page as the visitor sees it on the laptop (RegSite.js):
    // charcoal header with the NEXORA mark and date strip, dark hero, then the facts bar.
    x.fillStyle = '#ffffff'; x.fillRect(0, 34, 768, 446);
    x.fillStyle = '#2b2b2b'; x.fillRect(0, 34, 768, 52);
    drawMark(x, 'nexora', 34, 60, 26, '#ff3d6e');
    x.fillStyle = '#fff'; x.font = `900 15px ${FONT}`; x.fillText(EVENT.short, 54, 58);
    x.fillStyle = '#ff3d6e'; x.font = `700 9px ${FONT}`; x.fillText('EXPO 2026', 54, 70);
    x.fillStyle = '#bdbdbd'; x.font = `500 10.5px ${FONT}`;
    x.fillText(EVENT.dates, 190, 56); x.fillText(EVENT.venue, 190, 70);
    x.fillStyle = '#ff3d6e'; x.beginPath(); x.roundRect(624, 47, 112, 26, 13); x.fill();
    x.fillStyle = '#fff'; x.font = `700 11.5px ${FONT}`; x.fillText('Register now', 648, 64);
    // nav strip
    x.fillStyle = '#f4f4f6'; x.fillRect(0, 86, 768, 28);
    x.fillStyle = '#4a4a4a'; x.font = `600 10.5px ${FONT}`;
    ['About Us', 'Visitor', 'Conference', 'Travel', 'Media'].forEach((t, i) => x.fillText(t, 36 + i * 86, 104));
    // hero
    const hg = x.createLinearGradient(0, 114, 768, 330); hg.addColorStop(0, '#20222b'); hg.addColorStop(1, '#3a2030');
    x.fillStyle = hg; x.fillRect(0, 114, 768, 216);
    x.save(); x.beginPath(); x.rect(0, 114, 768, 216); x.clip();
    x.fillStyle = 'rgba(255,61,110,.16)'; x.beginPath(); x.arc(650, 228, 120, 0, 7); x.fill(); x.restore();
    x.fillStyle = '#ff7ea1'; x.font = `700 11px ${FONT}`; x.fillText(`${EVENT.dates} · ${EVENT.venue}`, 40, 152);
    x.fillStyle = '#fff'; x.font = `800 29px ${FONT}`;
    x.fillText('Where the future of', 40, 196); x.fillText('retail comes to life', 40, 230);
    x.fillStyle = '#cfcbd6'; x.font = `500 11.5px ${FONT}`;
    x.fillText('Three days of new products, live demos, big ideas and the', 40, 258);
    x.fillText('connections that move business forward.', 40, 275);
    x.fillStyle = '#9a96a4'; x.font = `500 10.5px ${FONT}`; x.fillText(`${EVENT.hall} · Doors open 10:00`, 40, 310);
    // facts bar
    [['3', 'days of business'], ['280+', 'exhibiting brands'], ['20,000+', 'trade visitors'], ['60+', 'conference sessions']].forEach(([n, l], i) => {
      const cx2 = 96 + i * 192;
      x.fillStyle = '#2b2b2b'; x.font = `800 24px ${FONT}`; x.textAlign = 'center'; x.fillText(n, cx2, 374);
      x.fillStyle = '#6b6b6b'; x.font = `500 11px ${FONT}`; x.fillText(l, cx2, 392);
      x.textAlign = 'left';
    });
    x.strokeStyle = '#e4e4e8'; x.lineWidth = 1; x.beginPath(); x.moveTo(40, 410); x.lineTo(728, 410); x.stroke();
    x.fillStyle = '#2b2b2b'; x.font = `700 14px ${FONT}`; x.fillText('One hall. The whole retail value chain.', 40, 438);
    x.fillStyle = '#6b6b6b'; x.font = `500 11px ${FONT}`; x.fillText('About the show · Discover · Connect · Learn', 40, 458);
    x.fillStyle = '#9a9a9a'; x.font = `500 11px ${FONT}`; x.fillText('Powered by Mercury', 636, 458);
  } else {
    x.fillStyle = '#fff'; x.font = `700 26px ${FONT}`; x.fillText('Inbox', 30, 80);
    for (let i = 0; i < 7; i++) {
      x.fillStyle = i === 0 ? 'rgba(255,61,110,.25)' : 'rgba(255,255,255,.06)'; x.fillRect(30, 100 + i * 50, 708, 42);
      x.fillStyle = '#e8eef8'; x.font = `600 15px ${FONT}`;
      x.fillText([`${EVENT.name} — registration is open`, 'Q4 supplier review', 'Re: trade show budget', 'Travel booking confirmed', 'Team stand-up notes', 'Sample request', 'Newsletter'][i], 46, 126 + i * 50);
    }
  }
  return toTexture(c);
}

// Collects boxes per material and merges them into one mesh each (few draw calls).
class Kit {
  constructor() { this.parts = new Map(); }
  add(mat, geo, color) {
    if (mat.vertexColors) {
      const c = new THREE.Color(color || '#ffffff'), n = geo.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
    return geo;
  }
  box(mat, x0, x1, y0, y1, z0, z1, color) {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return this.add(mat, g, color);
  }
  geo(mat, g, x, y, z, color, ry = 0) { if (ry) g.rotateY(ry); g.translate(x, y, z); return this.add(mat, g, color); }
  build(parent, { cast = true, receive = true } = {}) {
    for (const [mat, gs] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = receive; parent.add(m);
    }
    this.parts.clear();
  }
}

export class Office {
  constructor(scene) {
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1500);
    const room = this.group = new THREE.Group();
    room.position.set(HOME.x, HOME.y + LIFT, HOME.z); room.rotation.y = HOME.rotY;
    scene.add(room);
    const L = (x, y, z) => room.localToWorld(new THREE.Vector3(x, y, z));
    room.updateMatrixWorld(true);

    this.buildBuilding(room);
    this.buildApartment(room);

    // The visitor — the same rigged character you play (same model, face, hair and suit) — sits at
    // the desk and types (faces -Z). Nothing is shown until the model has loaded.
    const seat = (p) => { p.root.position.set(0, 0.03, 0.12); p.root.rotation.y = Math.PI; room.add(p.root); };
    this.person = { root: new THREE.Group(), update() {} };
    loadModelAvatar().then((av) => { this.person = av; seat(av); av.update(2, 0, { pose: 'sit', typing: this.typing }); })
      .catch((e) => console.warn('[office] character model failed to load', e));

    // Camera shots (world space)
    this.shots = {
      wide: { pos: L(1.9, 1.65, 1.9), look: L(-0.1, 0.9, -0.45) },
      screen: { pos: L(0.05, 1.03, -0.1), look: L(0.05, 0.92, -0.52) },
    };
    this.windowPoint = L(-2.65, 1.62, 0.4);
    this.roomLook = L(2.6, 1.35, 0.7);
    this.buildingLook = L(5, 4, 2);

    // Opening flythrough (world space): a high aerial view of the apartment building that circles
    // round to its park-facing front, descends to the balcony and glides in through the open slider.
    const W = this.windowPoint;
    this.path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(78, 82, 348), new THREE.Vector3(70, 62, 290), new THREE.Vector3(48, 44, 238),
      new THREE.Vector3(16, 26, 228), new THREE.Vector3(3, 15, 243), new THREE.Vector3(0.8, 9.5, 254),
      new THREE.Vector3(0.4, 7.0, 261), new THREE.Vector3(W.x, W.y + 0.05, W.z - 2.6),
      new THREE.Vector3(W.x, W.y, W.z + 0.7), this.shots.wide.pos.clone().lerp(new THREE.Vector3(W.x, W.y, W.z + 0.7), 0.45),
      this.shots.wide.pos.clone(),
    ], false, 'centripetal');

    this.shot = 'wide';
    this.cam = { pos: this.shots.wide.pos.clone(), look: this.shots.wide.look.clone() };
    this.t = 0;
    this.typing = false;
    this.onShotReached = null;
    this.mode = 'cinematic-ready';           // 'cinematic-ready' | 'cinematic' | 'shots'
    this.cineT = 0; this.cineDur = 24;
    this.onCineProgress = null; this.onCineEnd = null;
    this.camSpeed = 0;
    this._prev = new THREE.Vector3(); this._look = new THREE.Vector3();
    this.placeCinematic(0);
  }

  // --- the residential building (exterior) -----------------------------------------------------
  buildBuilding(room) {
    const K = new Kit();
    const concrete = std('#ebe8e3', 0.85), render = std('#e2ded6', 0.92), roof = std('#8f8d88', 0.95);
    const mullion = std('#2a2d31', 0.45, 0.5);
    const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.65, envMapIntensity: 1.3 });
    const clad = std('#ffffff', 0.75, 0, { map: toTexture(claddingTexture(), { repeat: [1, 1] }) });
    const railGlass = new THREE.MeshStandardMaterial({ color: '#d6e8ee', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, depthWrite: false });
    const deck = std('#9c7350', 0.7);
    const glassTone = () => { const t = rnd(); return t < 0.12 ? '#8d8a82' : t < 0.2 ? '#5a6670' : new THREE.Color('#33434f').offsetHSL(0, 0, (rnd() - 0.5) * 0.06).getStyle(); };
    const zb = (b) => BZ0 + b * BAY;
    // Balconies per storey (bay ranges); storey 1 is the visitor's (balcony along the living room).
    const balconies = { 1: [[5, 11]], 2: [[1, 4], [8, 11]], 3: [[4, 7], [11, 14]], 4: [[1, 4], [8, 11]], 5: [[4, 7], [11, 14]] };
    const timber = (b, s) => b === 0 || b === NB - 1 || (s > 0 && (b + s * 2) % 7 === 0);

    for (let s = 0; s <= 5; s++) {
      const y0 = s === 0 ? GY : (s - 1) * FH, y1 = s * FH;  // storey s spans y0..y1 (ground floor s = 0)
      // slab edge band on top of each storey (and the parapet), interrupted by balconies of the storey above
      const above = balconies[s + 1] || [];
      let z = BZ0 - 0.3;
      for (const [a, b] of [...above, [NB + 1, NB + 1]]) {
        const za = Math.min(zb(a), BZ1 + 0.3);
        if (za > z) K.box(concrete, BX0 - 0.3, BX0 + 0.15, y1 - 0.32, y1 + 0.04, z, za);
        z = zb(b);
      }
      if (s === 5) { K.box(concrete, BX0 - 0.3, BX0 + 0.15, y1, y1 + 0.9, BZ0 - 0.3, BZ1 + 0.3); }
      const g0 = y0 + 0.04, g1 = y1 - 0.32;
      for (let b = 0; b < NB; b++) {
        const z0 = zb(b), z1 = zb(b + 1);
        const visitor = s === 1 && b >= 5 && b < 11; // the living room: clear glazing (built with the interior)
        if (!visitor) {
          if (timber(b, s)) K.box(clad, BX0 - 0.07, BX0, g0, g1, z0, z1);
          else if (s === 0 && (b === 8)) { /* entrance: built below */ }
          else K.box(glass, BX0 - 0.03, BX0 - 0.01, g0, g1, z0, z1, s === 0 ? '#2b3640' : glassTone());
        }
        if (!(s === 1 && b > 5 && b < 11)) K.box(mullion, BX0 - 0.1, BX0 + 0.04, g0, g1, z0 - 0.03, z0 + 0.03);
      }
      K.box(mullion, BX0 - 0.1, BX0 + 0.04, g0, g1, BZ1 - 0.03, BZ1 + 0.03);
      // balconies of this storey
      for (const [a, b] of balconies[s] || []) {
        const z0 = zb(a), z1 = zb(b), d = 1.6;
        K.box(concrete, BX0 - d, BX0, y0 - 0.32, y0, z0, z1);
        K.box(deck, BX0 - d + 0.05, BX0, y0, y0 + 0.03, z0 + 0.05, z1 - 0.05);
        K.box(railGlass, BX0 - d + 0.04, BX0 - d + 0.06, y0 + 0.03, y0 + 1.02, z0 + 0.05, z1 - 0.05);
        for (const zz of [z0 + 0.06, z1 - 0.06]) K.box(railGlass, BX0 - d + 0.04, BX0 - 0.1, y0 + 0.03, y0 + 1.02, zz - 0.01, zz + 0.01);
        K.box(mullion, BX0 - d + 0.02, BX0 - d + 0.08, y0 + 1.02, y0 + 1.07, z0 + 0.04, z1 - 0.04);
        K.box(mullion, BX0 - d + 0.08, BX0, y0 + 1.02, y0 + 1.07, z0 + 0.04, z0 + 0.1);
        K.box(mullion, BX0 - d + 0.08, BX0, y0 + 1.02, y0 + 1.07, z1 - 0.1, z1 - 0.04);
      }
    }
    // ground-floor entrance: glass double doors under a cantilevered canopy with the building name
    const ez0 = zb(8), ez1 = zb(9);
    K.box(glass, BX0 - 0.03, BX0 - 0.01, GY + 2.4, -0.28, ez0, ez1, '#2b3640');
    K.box(glass, BX0 - 0.05, BX0 - 0.03, GY, GY + 2.4, ez0 + 0.05, ez1 - 0.05, '#566572');
    K.box(mullion, BX0 - 0.08, BX0, GY, GY + 2.4, (ez0 + ez1) / 2 - 0.02, (ez0 + ez1) / 2 + 0.02);
    K.box(mullion, BX0 - 0.12, BX0 - 0.05, GY + 0.9, GY + 1.3, (ez0 + ez1) / 2 - 0.12, (ez0 + ez1) / 2 - 0.08);
    K.box(mullion, BX0 - 0.12, BX0 - 0.05, GY + 0.9, GY + 1.3, (ez0 + ez1) / 2 + 0.08, (ez0 + ez1) / 2 + 0.12);
    K.box(concrete, BX0 - 2.4, BX0, GY + 3.0, GY + 3.25, ez0 - 1.0, ez1 + 1.0);
    K.box(std('#ffffff', 0.9), BX0 - 2.0, BX0 - 0.6, GY - 0.02, GY + 0.04, ez0 - 0.4, ez1 + 0.4); // threshold
    // sides and back: rendered walls with punched windows
    const sideWin = (fixed, axis, a0, a1, sign) => {
      for (let s = 0; s <= 5; s++) {
        const y0 = s === 0 ? GY : (s - 1) * FH;
        for (let a = a0 + 1.4; a < a1 - 1.2; a += 2.6) {
          const w0 = a, w1 = a + 1.5, h0 = y0 + (s === 0 ? 0.6 : 0.5), h1 = y0 + 2.6;
          if (axis === 'x') K.box(glass, w0, w1, h0, h1, fixed + sign * 0.02, fixed + sign * 0.06, glassTone());
          else K.box(glass, fixed + sign * 0.02, fixed + sign * 0.06, h0, h1, w0, w1, glassTone());
          if (axis === 'x') K.box(concrete, w0 - 0.06, w1 + 0.06, h0 - 0.08, h0, fixed + sign * 0.02, fixed + sign * 0.12);
          else K.box(concrete, fixed + sign * 0.02, fixed + sign * 0.12, h0 - 0.08, h0, w0 - 0.06, w1 + 0.06);
        }
      }
    };
    K.box(render, BX0, BX1, GY - 0.1, TOPY + 0.9, BZ0 - 0.3, BZ0);
    K.box(render, BX0, BX1, GY - 0.1, TOPY + 0.9, BZ1, BZ1 + 0.3);
    K.box(render, BX1, BX1 + 0.3, GY - 0.1, TOPY + 0.9, BZ0 - 0.3, BZ1 + 0.3);
    sideWin(BZ0 - 0.3, 'x', BX0, BX1, -1); sideWin(BZ1 + 0.3, 'x', BX0, BX1, 1); sideWin(BX1 + 0.3, 'z', BZ0, BZ1, 1);
    // roof: slab, parapet, lift overrun, plant and solar panels
    K.box(roof, BX0, BX1, TOPY - 0.3, TOPY + 0.05, BZ0, BZ1);
    K.box(render, BX1 - 0.3, BX1, TOPY, TOPY + 0.9, BZ0, BZ1);
    K.box(render, 3.5, 7.5, TOPY, TOPY + 2.6, 0.5, 4.5);
    K.box(std('#b9bcbf', 0.5, 0.5), 8.5, 10.5, TOPY, TOPY + 1.2, -6, -3);
    K.box(std('#b9bcbf', 0.5, 0.5), 8.5, 10.5, TOPY, TOPY + 1.2, 7, 9.5);
    const solar = std('#1c2a44', 0.25, 0.6);
    for (let i = 0; i < 4; i++) K.geo(solar, new THREE.BoxGeometry(1.1, 0.05, 6).rotateZ(-0.35), -0.5 + i * 1.6, TOPY + 0.6, 8.5);
    K.build(room);

    // building name on the canopy fascia
    const [nc, nx] = canvas(512, 64); nx.fillStyle = '#ebe8e3'; nx.fillRect(0, 0, 512, 64);
    nx.fillStyle = '#2a2d31'; nx.font = `600 34px ${FONT}`; nx.textAlign = 'center'; nx.fillText('PARKSIDE  ·  12', 256, 45);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.35), new THREE.MeshStandardMaterial({ map: toTexture(nc), roughness: 0.8 }));
    name.position.set(BX0 - 2.41, GY + 3.125, (ez0 + ez1) / 2); name.rotation.y = -Math.PI / 2; room.add(name);
  }

  // --- the apartment interior --------------------------------------------------------------------
  buildApartment(room) {
    RectAreaLightUniformsLib.init();
    const K = new Kit();
    const wall = std('#f1eee9', 0.92), white = std('#fbfaf7', 0.9), black = std('#1f2124', 0.45, 0.4), steel = std('#c9ccd0', 0.3, 0.85);
    const oakMap = toTexture(oakTexture(), { repeat: [(RX1 - BX0) / 1.6, (RZ1 - RZ0) / 1.6] });
    const oak = std('#ffffff', 0.5, 0, { map: toTexture(oakTexture(6, 512), { repeat: [1, 1] }) });
    const cabinet = std('#e9e6e0', 0.55), quartz = std('#f6f4f0', 0.25), sage = std('#6f7d6c', 0.6);
    const linen = std('#ffffff', 0.95, 0, { map: toTexture(fabricTexture('#cfc7b9'), { repeat: [2, 2] }) });
    const charcoal = std('#ffffff', 0.95, 0, { map: toTexture(fabricTexture('#3b3f45'), { repeat: [2, 2] }) });
    const clear = new THREE.MeshStandardMaterial({ color: '#e4f0f4', transparent: true, opacity: 0.14, roughness: 0.03, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const leaf = new THREE.MeshStandardMaterial({ color: '#3f6d3a', roughness: 0.7 });

    // shell: oak floor, plaster walls, flat ceiling with recessed downlights, skirting
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(RX1 - BX0, RZ1 - RZ0), new THREE.MeshStandardMaterial({ map: oakMap, roughness: 0.42, envMapIntensity: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((BX0 + RX1) / 2, 0, (RZ0 + RZ1) / 2); floor.receiveShadow = true; room.add(floor);
    K.box(wall, RX1, RX1 + 0.12, 0, CEIL, RZ0 - 0.12, RZ1 + 0.12);
    K.box(wall, RX0, RX1, 0, CEIL, RZ0 - 0.12, RZ0);
    K.box(wall, RX0, RX1, 0, CEIL, RZ1, RZ1 + 0.12);
    K.box(white, RX0 - 0.2, RX1 + 0.12, CEIL, 3.0, RZ0 - 0.12, RZ1 + 0.12);
    K.box(white, RX0 + 0.05, RX1, 0, 0.08, RZ0, RZ0 + 0.015); K.box(white, RX0 + 0.05, RX1, 0, 0.08, RZ1 - 0.015, RZ1);
    K.box(white, RX1 - 0.015, RX1, 0, 0.08, RZ0, RZ1);
    const glow = new THREE.MeshBasicMaterial({ color: '#fff8ec' });
    for (const x of [-0.6, 1.6, 3.8, 5.6]) for (const z of [0.2, 3.2, 6.4]) K.geo(glow, new THREE.CylinderGeometry(0.06, 0.06, 0.01, 16), x, CEIL - 0.004, z);
    // hallway door in the back corner
    K.box(white, RX1 - 0.04, RX1, 0, 2.15, 7.1, 8.0);
    K.box(black, RX1 - 0.09, RX1 - 0.04, 1.0, 1.03, 7.2, 7.45);

    // floor-to-ceiling glazing (clear) with the lift-and-slide door open to the balcony
    K.box(clear, RX0 - 0.03, RX0 - 0.01, 0.03, CEIL, OPEN.z1 + 0.05, RZ1);
    K.box(clear, RX0 - 0.1, RX0 - 0.08, 0.03, CEIL, OPEN.z1 + 0.1, OPEN.z1 + 3.0); // the slid-open panel
    for (const z of [RZ0, OPEN.z1, OPEN.z1 + 3.0, RZ1]) K.box(black, RX0 - 0.12, RX0 + 0.02, 0, CEIL, z - 0.025, z + 0.025);
    K.box(black, RX0 - 0.12, RX0 + 0.02, CEIL - 0.05, CEIL + 0.12, RZ0, RZ1);
    K.box(black, RX0 - 0.12, RX0 + 0.02, 0, 0.03, RZ0, RZ1);
    // sheer curtains gathered at both ends of the glazing
    const sheer = new THREE.MeshStandardMaterial({ color: '#f4f0e8', roughness: 1, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
    for (const [z0, z1] of [[RZ0 + 0.05, RZ0 + 0.6], [RZ1 - 0.7, RZ1 - 0.05]]) {
      const g = new THREE.PlaneGeometry(z1 - z0, CEIL - 0.08, 24, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.035);
      g.computeVertexNormals(); g.rotateY(Math.PI / 2); g.translate(RX0 + 0.16, (CEIL - 0.08) / 2 + 0.03, (z0 + z1) / 2);
      const m = new THREE.Mesh(g, sheer); room.add(m);
    }

    // desk wall: oak slat feature panel on a dark backing, floating shelf, framed print
    K.box(black, -1.55, 1.75, 0.08, CEIL, RZ0, RZ0 + 0.02);
    for (let x = -1.5; x < 1.72; x += 0.09) K.box(oak, x, x + 0.045, 0.08, CEIL, RZ0 + 0.02, RZ0 + 0.05);
    K.box(oak, -1.3, 0.1, 1.5, 1.54, RZ0 + 0.05, RZ0 + 0.3);
    [['#2f4858', 0.24], ['#c96f4a', 0.21], ['#e9e3d8', 0.26], ['#6f7d6c', 0.2], ['#d9b26f', 0.23]].forEach(([c, h], i) => K.box(std(c, 0.8), -1.2 + i * 0.06, -1.15 + i * 0.06, 1.54, 1.54 + h, RZ0 + 0.08, RZ0 + 0.26));
    // desk: oak top on black steel sled legs
    K.box(oak, -0.8, 0.8, 0.72, 0.76, -0.925, -0.175);
    for (const x of [-0.72, 0.72]) {
      K.box(black, x - 0.02, x + 0.02, 0, 0.72, -0.86, -0.82); K.box(black, x - 0.02, x + 0.02, 0, 0.72, -0.28, -0.24);
      K.box(black, x - 0.02, x + 0.02, 0, 0.03, -0.86, -0.24); K.box(black, x - 0.02, x + 0.02, 0.69, 0.72, -0.86, -0.24);
    }
    // laptop (screen tilted back) — the registration happens here
    const laptop = new THREE.Group(); laptop.position.set(0.05, 0.76, -0.38);
    const alu = std('#c9ccd1', 0.3, 0.8);
    const lbase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.24), alu); lbase.position.y = 0.0075; laptop.add(lbase);
    const keys = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.002, 0.12), std('#1d1f23', 0.6)); keys.position.set(0, 0.016, -0.03); laptop.add(keys);
    const lid = new THREE.Group(); lid.position.set(0, 0.015, -0.12); lid.rotation.x = -0.28; laptop.add(lid);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.23, 0.008), alu); lidM.position.y = 0.115; lid.add(lidM);
    this.laptopTex = screenTexture('laptop');
    const lscreen = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.2), new THREE.MeshBasicMaterial({ map: this.laptopTex, toneMapped: false }));
    lscreen.position.set(0, 0.117, 0.0045); lid.add(lscreen);
    room.add(laptop); this.laptopScreen = lscreen;
    // monitor on a slim arm
    const mon = new THREE.Group(); mon.position.set(-0.45, 0.76, -0.78); mon.rotation.y = 0.35;
    const mm = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; mon.add(o); };
    mm(new THREE.BoxGeometry(0.2, 0.012, 0.16), black, 0, 0.006, 0); mm(new THREE.BoxGeometry(0.03, 0.3, 0.03), black, 0, 0.15, -0.03);
    mm(new THREE.BoxGeometry(0.62, 0.37, 0.02), std('#131416', 0.4), 0, 0.42, 0);
    const mscreen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), new THREE.MeshBasicMaterial({ map: screenTexture('monitor'), toneMapped: false }));
    mscreen.position.set(0, 0.42, 0.011); mon.add(mscreen); room.add(mon);
    // desk props: mug, notebook, small plant, matte black task lamp
    K.geo(std('#e9e3d8', 0.4), new THREE.CylinderGeometry(0.04, 0.036, 0.1, 18), 0.42, 0.81, -0.35);
    K.box(std('#2f4858', 0.8), 0.28, 0.44, 0.76, 0.775, -0.25, -0.13);
    K.geo(std('#d8d2c6', 0.8), new THREE.CylinderGeometry(0.06, 0.05, 0.11, 16), -0.62, 0.815, -0.33);
    for (let i = 0; i < 7; i++) K.geo(leaf, new THREE.IcosahedronGeometry(0.05, 0).scale(0.6, 1.4, 0.3), -0.62 + Math.sin(i * 0.9) * 0.04, 0.92 + (i % 3) * 0.03, -0.33 + Math.cos(i * 0.9) * 0.04, null, i);
    K.geo(black, new THREE.CylinderGeometry(0.07, 0.07, 0.015, 20), 0.66, 0.7675, -0.75);
    K.geo(black, new THREE.CylinderGeometry(0.008, 0.008, 0.48, 8).rotateX(0.2), 0.66, 1.0, -0.7);
    K.geo(black, new THREE.CylinderGeometry(0.03, 0.07, 0.12, 20, 1, true).rotateX(0.7), 0.66, 1.2, -0.58);
    // ergonomic chair
    const chair = new THREE.Group(); chair.position.set(0, 0, 0.05);
    const cm = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; o.receiveShadow = true; chair.add(o); };
    cm(new THREE.BoxGeometry(0.5, 0.07, 0.48), charcoal, 0, 0.47, 0);
    cm(new THREE.BoxGeometry(0.46, 0.58, 0.04), new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.9, transparent: true, opacity: 0.85 }), 0, 0.86, 0.26, -0.12);
    cm(new THREE.BoxGeometry(0.5, 0.04, 0.05), black, 0, 0.6, 0.27);
    cm(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 10), steel, 0, 0.24, 0);
    for (const s of [-1, 1]) { cm(new THREE.BoxGeometry(0.04, 0.02, 0.26), black, s * 0.27, 0.66, 0.02); cm(new THREE.BoxGeometry(0.02, 0.18, 0.02), black, s * 0.27, 0.57, 0.1); }
    for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(0.035, 0.025, 0.3); g.translate(0, 0, 0.15); g.rotateY(i * 1.2566); const o = new THREE.Mesh(g, steel); o.position.y = 0.05; chair.add(o); }
    room.add(chair);

    // kitchen along the back wall: base and wall units, quartz worktop, tiled splashback, hob, sink
    const kx0 = RX1 - 0.62;
    K.box(cabinet, kx0, RX1, 0.1, 0.88, 0.4, 6.4); K.box(black, kx0 + 0.02, RX1, 0, 0.1, 0.42, 6.38);
    K.box(quartz, kx0 - 0.03, RX1, 0.88, 0.92, 0.38, 6.42);
    for (let z = 0.4; z < 6.4; z += 0.6) K.box(std('#d6d2ca', 0.6), kx0 - 0.004, kx0, 0.12, 0.86, z - 0.004, z + 0.004);
    const splash = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 0.66), new THREE.MeshStandardMaterial({ map: toTexture(tileTexture(), { repeat: [6, 1] }), roughness: 0.3 }));
    splash.rotation.y = -Math.PI / 2; splash.position.set(RX1 - 0.005, 1.25, 3.4); room.add(splash);
    K.box(cabinet, RX1 - 0.36, RX1, 1.58, 2.35, 0.4, 2.0); K.box(cabinet, RX1 - 0.36, RX1, 1.58, 2.35, 4.0, 6.4);
    K.box(oak, RX1 - 0.28, RX1, 1.7, 1.74, 2.1, 3.9);
    [['#e9e3d8', 0.12], ['#2f4858', 0.18], ['#c96f4a', 0.1]].forEach(([c, h], i) => K.geo(std(c, 0.5), new THREE.CylinderGeometry(0.05, 0.05, h, 14), RX1 - 0.15, 1.74 + h / 2, 2.4 + i * 0.4));
    K.box(cabinet, kx0, RX1, 0, 2.35, 6.45, 7.05);                            // tall fridge column
    K.box(std('#141517', 0.15, 0.3), kx0 + 0.05, RX1 - 0.05, 0.92, 0.925, 2.5, 3.1); // induction hob
    K.box(steel, kx0 + 0.06, RX1 - 0.12, 0.85, 0.921, 4.6, 5.3);              // sink
    K.geo(steel, new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), RX1 - 0.08, 1.08, 4.95);
    K.geo(steel, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8).rotateZ(Math.PI / 2), RX1 - 0.18, 1.23, 4.95);
    // island with three stools and pendant lights above
    K.box(sage, 3.95, 4.75, 0.1, 0.9, 1.9, 4.9); K.box(black, 3.97, 4.73, 0, 0.1, 1.92, 4.88);
    K.box(quartz, 3.6, 4.8, 0.9, 0.94, 1.85, 4.95);
    for (const z of [2.3, 3.4, 4.5]) {
      K.geo(oak, new THREE.CylinderGeometry(0.17, 0.17, 0.04, 20), 3.25, 0.66, z);
      for (let i = 0; i < 4; i++) K.geo(black, new THREE.CylinderGeometry(0.012, 0.012, 0.66, 6), 3.25 + Math.cos(i * 1.57 + 0.78) * 0.12, 0.33, z + Math.sin(i * 1.57 + 0.78) * 0.12);
      K.geo(black, new THREE.CylinderGeometry(0.004, 0.004, 0.9, 4), 4.2, CEIL - 0.45, z);
      K.geo(black, new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 4.2, CEIL - 0.95, z);
      K.geo(glow, new THREE.SphereGeometry(0.05, 12, 8), 4.2, CEIL - 1.0, z);
    }

    // lounge by the window: linen sofa, round oak coffee table, wool rug, armchair, arc lamp, plant, print
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.2), new THREE.MeshStandardMaterial({ map: toTexture(rugTexture()), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(1.4, 0.006, 6.5); rug.receiveShadow = true; room.add(rug);
    K.box(linen, -0.1, 2.9, 0.08, 0.42, 7.35, 8.3); K.box(linen, -0.1, 2.9, 0.42, 0.85, 8.05, 8.3);
    K.box(linen, -0.25, -0.1, 0.08, 0.62, 7.35, 8.3); K.box(linen, 2.9, 3.05, 0.08, 0.62, 7.35, 8.3);
    for (const x of [0.0, 0.95, 1.9]) K.box(linen, x + 0.02, x + 0.93, 0.42, 0.52, 7.4, 8.0, null);
    K.box(charcoal, 0.25, 0.7, 0.5, 0.88, 7.85, 8.05); K.box(std('#c96f4a', 0.9), 2.1, 2.55, 0.5, 0.86, 7.85, 8.05);
    for (const [x, z] of [[-0.05, 7.4], [2.85, 7.4], [-0.05, 8.25], [2.85, 8.25]]) K.geo(black, new THREE.CylinderGeometry(0.02, 0.015, 0.08, 6), x, 0.04, z);
    K.geo(oak, new THREE.CylinderGeometry(0.5, 0.5, 0.04, 40), 1.4, 0.4, 6.3);
    K.geo(black, new THREE.CylinderGeometry(0.06, 0.18, 0.38, 20), 1.4, 0.19, 6.3);
    K.box(std('#e9e3d8', 0.6), 1.25, 1.55, 0.42, 0.45, 6.15, 6.4);
    // armchair facing into the room
    K.box(charcoal, -1.85, -1.05, 0.25, 0.45, 5.6, 6.4); K.box(charcoal, -1.95, -1.85, 0.25, 0.95, 5.6, 6.4);
    K.box(charcoal, -1.95, -1.05, 0.25, 0.65, 5.5, 5.6); K.box(charcoal, -1.95, -1.05, 0.25, 0.65, 6.4, 6.5);
    for (const [x, z] of [[-1.9, 5.55], [-1.1, 5.55], [-1.9, 6.45], [-1.1, 6.45]]) K.geo(oak, new THREE.CylinderGeometry(0.02, 0.015, 0.25, 6), x, 0.125, z);
    // arc floor lamp
    K.geo(std('#d9d6d0', 0.4), new THREE.CylinderGeometry(0.16, 0.16, 0.04, 24), 3.4, 0.02, 7.95);
    K.geo(steel, new THREE.CylinderGeometry(0.012, 0.012, 1.9, 8), 3.4, 0.97, 7.95);
    K.geo(steel, new THREE.CylinderGeometry(0.012, 0.012, 1.2, 8).rotateX(-1.1), 3.4, 2.15, 7.45);
    K.geo(black, new THREE.CylinderGeometry(0.08, 0.2, 0.18, 24, 1, true), 3.4, 2.0, 6.95);
    // big fiddle-leaf plant in the window corner
    K.geo(std('#d3cdc2', 0.85), new THREE.CylinderGeometry(0.24, 0.19, 0.5, 24), -2.05, 0.25, 7.85);
    K.geo(std('#6b4a30', 0.9), new THREE.CylinderGeometry(0.025, 0.03, 1.3, 8), -2.05, 1.1, 7.85);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, h = 0.9 + (i / 26) * 1.0, r = 0.12 + Math.sin(i) * 0.08;
      K.geo(leaf, new THREE.IcosahedronGeometry(0.13, 1).scale(1, 0.2, 0.75).rotateZ(0.5).rotateY(a), -2.05 + Math.cos(a) * r, h, 7.85 + Math.sin(a) * r);
    }
    // print above the sofa
    const art = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), new THREE.MeshStandardMaterial({ map: toTexture(artTexture()), roughness: 0.7 }));
    art.position.set(1.4, 1.75, RZ1 - 0.035); art.rotation.y = Math.PI; room.add(art);
    K.box(black, 0.62, 2.18, 1.22, 2.28, RZ1 - 0.03, RZ1);

    // balcony furniture: bistro table, two chairs, planters
    const by = 0.03, bx = BX0 - 0.8;
    K.geo(black, new THREE.CylinderGeometry(0.3, 0.3, 0.025, 24), bx, by + 0.72, 5.8);
    K.geo(black, new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8), bx, by + 0.36, 5.8);
    for (const dz of [-0.55, 0.55]) { K.box(black, bx - 0.2, bx + 0.2, by + 0.43, by + 0.46, 5.8 + dz - 0.2, 5.8 + dz + 0.2); K.box(black, bx - 0.2, bx + 0.2, by + 0.46, by + 0.85, 5.8 + dz * 1.36 - 0.01, 5.8 + dz * 1.36 + 0.01); }
    for (const z of [3.0, 7.9]) { K.box(std('#3a3d40', 0.8), BX0 - 1.4, BX0 - 0.9, by, by + 0.5, z - 0.25, z + 0.25); for (let i = 0; i < 5; i++) K.geo(leaf, new THREE.IcosahedronGeometry(0.22, 0), BX0 - 1.15 + Math.cos(i * 1.3) * 0.1, by + 0.65 + (i % 2) * 0.12, z + Math.sin(i * 1.3) * 0.1); }

    K.build(room);

    // Lighting: soft daylight through the glazing (area light), warm ceiling fill and the task lamp. Tuned for the filmic grade at exposure 0.86.
    const sky = new THREE.RectAreaLight('#eef3ff', 3.5, RZ1 - RZ0 - 0.4, CEIL - 0.2);
    sky.position.set(RX0 + 0.05, CEIL / 2, (RZ0 + RZ1) / 2); sky.rotation.y = -Math.PI / 2; room.add(sky);
    const ceil = new THREE.PointLight('#fff1dc', 3.0, 10, 1.6); ceil.position.set(1.6, 2.6, 2.6); room.add(ceil);
    const lamp = new THREE.PointLight('#ffd9a8', 2.2, 3.5, 2); lamp.position.set(0.62, 1.1, -0.5); room.add(lamp);
    this.interiorLights = [sky, ceil, lamp];
    this.lightsOn = true;
  }

  // Interior lights only matter while the apartment is on screen (saves shading in the expo).
  setActive(on) {
    if (on === this.lightsOn) return;
    this.lightsOn = on;
    for (const l of this.interiorLights) l.visible = on;
  }

  setShot(name, cb) { this.shot = name; this.onShotReached = cb || null; }

  startCinematic() { this.mode = 'cinematic'; this.cineT = 0; }
  skipCinematic() {
    this.mode = 'shots'; this.shot = 'wide';
    this.cam.pos.copy(this.shots.wide.pos); this.cam.look.copy(this.shots.wide.look);
    this.onCineEnd?.();
  }
  showRoom() { if (this.mode !== 'shots') { this.mode = 'shots'; this.cam.pos.copy(this.shots.wide.pos); this.cam.look.copy(this.shots.wide.look); } this.shot = 'wide'; }

  // Where the camera is looking (used to centre the sun's shadow map).
  get focus() { return this.mode === 'shots' ? this.cam.look : this._look; }

  // Eased progress: a slow aerial orbit of the building, a long descent to the balcony and a gentle
  // settle inside the room. The camera keeps the building in frame, then the open door, then the desk.
  placeCinematic(u) {
    const s = smooth(0, 1, u);
    const e = 1 - Math.pow(1 - s, 2.1);
    const pos = this.path.getPointAt(e);
    const look = this._look.copy(this.buildingLook).lerp(this.windowPoint, smooth(0.42, 0.8, e));
    const d = pos.distanceTo(this.windowPoint);
    look.lerp(this.roomLook, pos.z > this.windowPoint.z ? 1 : smooth(4, 0.6, d));
    look.lerp(this.shots.wide.look, smooth(0.93, 1, e));
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  update(dt) {
    this.t += dt;
    if (this.lapse) this.lapse.update(dt); // the "days pass" time-lapse drives the visitor (timelapse.js)
    else this.person.update(dt, 0, { pose: 'sit', typing: this.typing });
    this._prev.copy(this.camera.position);
    if (this.lapseCam) { this.cam.pos.copy(this.lapseCam.pos); this.cam.look.copy(this.lapseCam.look); this.camera.position.copy(this.cam.pos); this.camera.lookAt(this.cam.look); return; }
    if (this.mode !== 'shots') {
      if (this.mode === 'cinematic') {
        this.cineT += dt;
        const u = Math.min(1, this.cineT / this.cineDur);
        this.placeCinematic(u);
        this.onCineProgress?.(u);
        if (u >= 1) { this.mode = 'shots'; this.shot = 'wide'; this.cam.pos.copy(this.shots.wide.pos); this.cam.look.copy(this.shots.wide.look); this.onCineEnd?.(); }
      }
      this.camSpeed = this.camera.position.distanceTo(this._prev) / Math.max(dt, 1e-3);
      return;
    }
    const sh = this.shots[this.shot];
    const k = 1 - Math.exp(-dt * (this.shot === 'screen' ? 2.2 : 1.6));
    this.cam.pos.lerp(sh.pos, k); this.cam.look.lerp(sh.look, k);
    const drift = this.shot === 'wide' ? 0.04 : 0.004;
    this.camera.position.set(this.cam.pos.x + Math.sin(this.t * 0.3) * drift, this.cam.pos.y + Math.sin(this.t * 0.4) * drift * 0.5, this.cam.pos.z);
    this.camera.lookAt(this.cam.look);
    if (this.onShotReached && this.cam.pos.distanceTo(sh.pos) < 0.02) { const cb = this.onShotReached; this.onShotReached = null; cb(); }
  }
}
