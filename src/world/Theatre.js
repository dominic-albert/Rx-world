// Enclosed conference theatre: walls, ceiling and one entrance; a stage with a presenting
// speaker and a big LED wall playing the keynote programme (films, live camera, applause);
// three blocks of seats with a partly seated audience. Any empty seat the visitor looks at can
// be taken; one is reserved for them as a guide.
import * as THREE from 'three';
import { canvas, toTexture, FONT, drawMark, signTexture, ringTexture } from './textures.js';
import { createPerson } from './ModelPeople.js';
import { SESSION } from '../data/booths.js';
import { createKeynoteVideo, createImag, segmentAt, PROGRAM_SECONDS } from './keynoteVideo.js';

// Theatre footprint (world coords). The entrance faces the hall at z = FRONT.
const X0 = -16, X1 = 16, BACK = -29.9, FRONT = -15.6, H = 8.4, DOOR = 1.35;
const STAGE_FRONT = -25.1, STAGE_H = 0.8;
// Seating: five rows in three blocks of twelve, with aisles between and beside the blocks.
const ROWS = 5, ROW_Z = (r) => -22.4 + r * 1.05, PITCH = 0.6;
const BLOCKS = [-12.0 + 0 * PITCH, -3.3, 5.4];       // x of each block's first seat
const AISLES = [-13.9, -4.35, 4.35, 13.9];           // aisle centre lines (x)
export const PLAYER_SEAT = { block: 1, i: 11, r: 2 }; // reserved: centre block, aisle seat, 3rd row
const INSIDE = (p) => p && p.z < FRONT - 0.3 && p.z > BACK && p.x > X0 && p.x < X1;

const mat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function box(w, h, d, m, x, y, z, o = {}) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y + h / 2, z); b.castShadow = o.cast ?? true; b.receiveShadow = true;
  b.userData.collider = !!o.collider; b.userData.blocker = !!o.blocker;
  return b;
}
const THEATRE_CENTRE = new THREE.Vector3(0, 0, -22);
const mtx = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

function wrap(ctx, text, x, y, max, lh) {
  let line = '', yy = y;
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > max && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  ctx.fillText(line, x, yy);
}

const LOOKS = [
  ['#2b4c7e', '#e7b98e', '#3b2a1e', 'm'], ['#7a2e3a', '#8d5a3b', '#1d140e', 'f'], ['#e8e8e8', '#c68d64', '#2a2a2a', 'm'],
  ['#334d3a', '#f1c9a5', '#c9a46a', 'f'], ['#5b4a8a', '#6b4630', '#1d140e', 'm'], ['#c47f2c', '#d9a77f', '#6b4a2b', 'f'],
  ['#1f1f24', '#e0b089', '#8a8a8a', 'm'], ['#3f6f78', '#c68d64', '#2a2a2a', 'f'], ['#9c3d54', '#e7b98e', '#3b2a1e', 'm'],
];

export function createTheatre(world) {
  const g = new THREE.Group(); g.name = 'theatre';
  const wall = mat('#1c2233', 0.85), wallOut = mat('#0b1f3a', 0.6), coral = mat('#ff3d6e', 0.45);
  const D = FRONT - BACK, CZ = (BACK + FRONT) / 2;

  // Enclosure: side walls, front wall with a doorway, ceiling. (The hall's north wall is the back.)
  g.add(box(0.3, H, D, wallOut, X0, 0, CZ, { collider: true, blocker: true }));
  g.add(box(0.3, H, D, wallOut, X1, 0, CZ, { collider: true, blocker: true }));
  const fw = (X1 - X0) / 2 - DOOR;
  g.add(box(fw, H, 0.3, wallOut, X0 + fw / 2, 0, FRONT, { collider: true, blocker: true }));
  g.add(box(fw, H, 0.3, wallOut, X1 - fw / 2, 0, FRONT, { collider: true, blocker: true }));
  g.add(box(DOOR * 2, H - 3, 0.3, wallOut, 0, 3, FRONT, { blocker: true }));
  for (const s of [-1, 1]) g.add(box(0.12, 3, 0.4, coral, s * DOOR, 0, FRONT, { cast: false }));
  g.add(box(DOOR * 2 + 0.24, 0.12, 0.4, coral, 0, 2.94, FRONT, { cast: false }));
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 0.3, 0.2, D + 0.3), wallOut);
  ceil.position.set(0, H + 0.1, CZ); ceil.castShadow = true; ceil.userData.blocker = true; g.add(ceil);
  // Back wall finish behind the stage (the hall wall is pale; the room should read dark).
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 - 0.3, H), wall);
  backWall.position.set(0, H / 2, BACK + 0.02); g.add(backWall);
  // Inner faces of the side and front walls, with coral light strips.
  const stripMat = new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false });
  for (const s of [-1, 1]) {
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.4, H - 0.2), wall);
    inner.rotation.y = s * -Math.PI / 2; inner.position.set(s * (X1 - 0.16), H / 2, CZ); g.add(inner);
    for (let k = 0; k < 5; k++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, H - 1.6), stripMat);
      strip.rotation.y = s * -Math.PI / 2; strip.position.set(s * (X1 - 0.17), H / 2, -27.4 + k * 2.6); g.add(strip);
    }
  }
  for (const s of [-1, 1]) {
    const innerF = new THREE.Mesh(new THREE.PlaneGeometry(fw, H - 0.2), wall);
    innerF.rotation.y = Math.PI; innerF.position.set(s * (DOOR + fw / 2), H / 2, FRONT - 0.16); g.add(innerF);
  }
  // Ceiling downlights (one instanced draw).
  const dl = [];
  for (let x = -13; x <= 13; x += 3.25) for (let z = -27.5; z <= -17; z += 3.5) dl.push(new THREE.Matrix4().compose(new THREE.Vector3(x, H - 0.01, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
  const dlIm = new THREE.InstancedMesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color: '#ffe9cf', toneMapped: false }), dl.length);
  dl.forEach((m, i) => dlIm.setMatrixAt(i, m)); g.add(dlIm);

  // Exterior signage above the door and on the front wall
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.8), new THREE.MeshStandardMaterial({ map: signTexture({ w: 1400, h: 280, title: 'CONFERENCE THEATRE', sub: `${SESSION.type} ${SESSION.time} · In session — come in`, bg: '#0b1f3a', accent: '#ff3d6e' }), emissive: '#fff', emissiveIntensity: 0.35 }));
  sign.material.emissiveMap = sign.material.map; sign.position.set(0, 5.4, FRONT + 0.16); g.add(sign);
  const poster = new THREE.MeshStandardMaterial({ map: posterTexture(), emissive: '#fff', emissiveIntensity: 0.2 });
  poster.emissiveMap = poster.map;
  for (const x of [-11, -5.5, 5.5, 11]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.1), poster); p.position.set(x, 2.0, FRONT + 0.16); g.add(p);
  }

  // Stage, LED wall, lectern
  g.add(box(26, STAGE_H, STAGE_FRONT - (BACK + 0.1), mat('#121826', 0.5), 0, 0, (BACK + 0.1 + STAGE_FRONT) / 2, { collider: true }));
  g.add(box(26.2, 0.06, 0.12, coral, 0, STAGE_H - 0.05, STAGE_FRONT, { cast: false }));
  for (const s of [-1, 1]) { // steps up to the stage at each end
    g.add(box(1.4, 0.27, 0.45, mat('#1a2130', 0.6), s * 11.4, 0, STAGE_FRONT + 0.5));
    g.add(box(1.4, 0.54, 0.45, mat('#1a2130', 0.6), s * 11.4, 0, STAGE_FRONT + 0.05));
  }
  const video = createKeynoteVideo();
  const LED_W = 11.2, LED_H = 6.3, LED_Y = STAGE_H + 0.6 + LED_H / 2, LED_Z = BACK + 0.35;
  const ledMat = new THREE.MeshBasicMaterial({ map: video.tex, toneMapped: false });
  const led = new THREE.Mesh(new THREE.PlaneGeometry(LED_W, LED_H), ledMat);
  led.position.set(0, LED_Y, LED_Z); g.add(led);
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(LED_W, LED_H), new THREE.MeshBasicMaterial({ map: video.overlay, transparent: true, toneMapped: false, depthWrite: false }));
  overlay.position.set(0, LED_Y, LED_Z + 0.01); overlay.visible = false; g.add(overlay);
  g.add(box(LED_W + 0.4, LED_H + 0.4, 0.2, mat('#0a0c12', 0.4), 0, LED_Y - LED_H / 2 - 0.2, LED_Z - 0.15, { cast: false }));
  // Tall banners either side of the screen
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.66), poster); b.scale.setScalar(1.45);
    b.position.set(s * 9.6, STAGE_H + 3.3, BACK + 0.06); g.add(b);
  }
  const LX = 4.6, LZ = -26.2;
  g.add(box(0.8, 1.15, 0.55, mat('#f4f5f7', 0.35), LX, STAGE_H, LZ));
  g.add(box(0.82, 0.1, 0.57, coral, LX, STAGE_H + 0.92, LZ, { cast: false }));
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: signTexture({ w: 256, h: 256, title: 'RX', bg: '#ff3d6e', stripe: false, titleSize: 120 }) }));
  logo.position.set(LX, STAGE_H + 0.55, LZ + 0.28); g.add(logo);
  // Gooseneck microphone on the lectern: base plate, curved neck, foam-tipped capsule with a red ring.
  {
    const black = mat('#111', 0.3, 0.6), mg = new THREE.Group();
    mg.position.set(LX - 0.18, STAGE_H + 0.97, LZ - 0.12);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.02, 16), black); mg.add(base);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.18, 0.02), new THREE.Vector3(0.02, 0.32, -0.06), new THREE.Vector3(0.05, 0.38, -0.17)]);
    mg.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.006, 6), black));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.07, 12), mat('#1b1d22', 0.8)); cap.position.set(0.055, 0.39, -0.2); cap.rotation.x = Math.PI / 2 - 0.4; mg.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 6, 16), new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false })); ring.position.set(0.05, 0.38, -0.17); ring.rotation.x = Math.PI / 2 - 0.4; mg.add(ring);
    g.add(mg);
  }

  // Lighting: warm stage wash, dim house light, glow from the LED wall.
  const wash = new THREE.SpotLight('#fff1dc', 190, 26, 0.62, 0.5, 1.4); wash.position.set(0, H - 0.6, -18.5); wash.target.position.set(2.5, 1, -27); g.add(wash, wash.target);
  const house = new THREE.PointLight('#b4c3ff', 46, 26, 1.4); house.position.set(0, H - 0.8, -19.5); g.add(house);
  const ledGlow = new THREE.PointLight('#c79bff', 16, 14, 1.8); ledGlow.position.set(0, LED_Y, -27.6); g.add(ledGlow);

  // Seating (instanced) + one collider per block (the aisles stay walkable).
  const seatG = new THREE.BoxGeometry(0.5, 0.08, 0.5), backG = new THREE.BoxGeometry(0.5, 0.5, 0.06), legG = new THREE.BoxGeometry(0.44, 0.45, 0.42);
  const fabric = mat('#33415c', 0.95), steel = mat('#3a3f47', 0.45, 0.6);
  const seatM = [], backM = [], baseM = [], seats = [];
  for (let r = 0; r < ROWS; r++) BLOCKS.forEach((x0, block) => {
    for (let i = 0; i < 12; i++) {
      const x = x0 + i * PITCH, z = ROW_Z(r);
      seatM.push(mtx(x, 0.47, z)); backM.push(mtx(x, 0.76, z + 0.24)); baseM.push(mtx(x, 0.225, z));
      const aisle = AISLES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
      seats.push({ x, z, r, block, i, aisle, taken: false, reserved: block === PLAYER_SEAT.block && i === PLAYER_SEAT.i && r === PLAYER_SEAT.r });
    }
  });
  const inst = (geo, m, list) => { const im = new THREE.InstancedMesh(geo, m, list.length); list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = true; im.receiveShadow = true; return im; };
  g.add(inst(seatG, fabric, seatM), inst(backG, fabric, backM), inst(legG, steel, baseM));
  for (const x0 of BLOCKS) world.addBox(x0 - 0.3, ROW_Z(0) - 0.35, x0 + 11 * PITCH + 0.3, ROW_Z(ROWS - 1) + 0.35);

  // Audience — about a third of the seats taken, scattered, so there is always room to sit.
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const audience = [];
  for (const sp of seats) {
    if (sp.reserved || rnd() > 0.34) continue;
    sp.taken = true;
    const [shirt, skin, hair, frame] = LOOKS[Math.floor(rnd() * LOOKS.length)];
    const p = createPerson({ shirt, skin, hair, frame, pants: rnd() > 0.5 ? '#2a2d34' : '#3b4252', jacket: rnd() > 0.45 ? '#22262e' : null, hairStyle: frame === 'f' ? (rnd() > 0.5 ? 'long' : 'bun') : 'short', badge: true, shadow: false, height: 0.95 + rnd() * 0.08 });
    p.root.position.set(sp.x, 0, sp.z + 0.06); p.root.rotation.y = Math.PI;
    p.update(0.016, 0, { pose: 'sit' });
    g.add(p.root);
    audience.push({ p, phase: rnd() * 10, clapDelay: rnd() * 0.5 });
  }

  // Speaker on stage, presenting from beside the lectern
  const speaker = createPerson({ shirt: '#ffffff', jacket: '#2a2f3a', pants: '#22262e', skin: '#c68d64', hair: '#1d140e', tie: '#ff3d6e', badge: false, shadow: true });
  const SPX = LX, SPZ = LZ - 0.55;                         // just behind the lectern
  speaker.root.position.set(SPX, STAGE_H, SPZ); g.add(speaker.root);
  let spT = 0;
  // He presents from the lectern, then walks the stage: centre, the far side, back again.
  const STOPS = [{ x: SPX, z: SPZ, hold: [9, 14], lectern: true }, { x: 0.4, z: -26.1, hold: [7, 11] }, { x: -3.6, z: -26.4, hold: [6, 9] }, { x: 1.2, z: -25.9, hold: [5, 8] }];
  let stop = 0, holdT = 10, walking = false, gestureT = 4, gesture = 0;
  // Headset microphone: a thin boom from the left ear to the corner of the mouth (fitted once the model loads).
  let headset = false;
  const fitHeadset = () => {
    const head = speaker.model?.getObjectByName('Head'); if (!head) return;
    // Points in body space relative to the head bone (+z forward, +y up, +x his left), mapped into
    // the bone's own frame, so the bone's axes and the model's scale don't matter.
    speaker.root.updateWorldMatrix(true, true);
    const origin = head.getWorldPosition(new THREE.Vector3());
    const rootQ = speaker.root.getWorldQuaternion(new THREE.Quaternion());
    const toHead = (x, y, z) => head.worldToLocal(new THREE.Vector3(x, y, z).applyQuaternion(rootQ).add(origin));
    const ws = new THREE.Vector3(); head.getWorldScale(ws); const k = 1 / (ws.x || 1);
    const pts = [[0.078, 0.085, -0.005], [0.074, 0.05, 0.055], [0.035, 0.03, 0.1]].map((p) => toHead(...p));
    const hs = new THREE.Group();
    hs.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0022 * k, 5), new THREE.MeshStandardMaterial({ color: '#d9b08c', roughness: 0.5 })));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0065 * k, 8, 6), new THREE.MeshStandardMaterial({ color: '#2a2a2a' })); tip.position.copy(pts[2]); hs.add(tip);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.009 * k, 8, 6), tip.material); ear.position.copy(pts[0]); hs.add(ear);
    head.add(hs); headset = true;
  };

  // Reserved seat: guide ring in the aisle next to it, and a RESERVED card on the seat back.
  const res = seats.find((s) => s.reserved);
  const ringPoint = new THREE.Vector3(res.aisle, 0, res.z);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#c9a7ff', transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(ringPoint.x, 0.02, ringPoint.z); ring.renderOrder = 2; g.add(ring);
  const reserved = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), new THREE.MeshBasicMaterial({ map: signTexture({ w: 256, h: 84, title: 'RESERVED', bg: '#ff3d6e', stripe: false, titleSize: 44 }) }));
  reserved.position.set(res.x, 0.9, res.z + 0.28); g.add(reserved);

  // Seat highlight: a soft glow round the seat being looked at, and a marker bobbing above it.
  const hlMat = new THREE.MeshBasicMaterial({ color: '#3dff8a', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.62, 0.62), hlMat); hl.visible = false; hl.renderOrder = 3; g.add(hl);
  const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 4), new THREE.MeshBasicMaterial({ color: '#3dff8a', toneMapped: false }));
  chevron.rotation.x = Math.PI; chevron.visible = false; g.add(chevron);
  let target = -1;

  // --- Entry control: glass doors that stay shut until the visitor scans their badge -------
  const glass = new THREE.MeshStandardMaterial({ color: '#6f8fb3', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 1.2 });
  const frost = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false });
  const doorFrame = mat('#2a3242', 0.35, 0.7);
  const doorSignMat = new THREE.MeshStandardMaterial({ map: signTexture({ w: 560, h: 236, title: 'KEYNOTE', sub: 'In session · scan badge to enter', bg: '#0b1f3a', accent: '#ff3d6e' }), emissive: '#fff', emissiveIntensity: 0.25 });
  doorSignMat.emissiveMap = doorSignMat.map;
  const doors = [];
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.BoxGeometry(DOOR - 0.04, 2.86, 0.04), glass); pane.position.y = 1.45; pane.renderOrder = 3;
    const band = new THREE.Mesh(new THREE.BoxGeometry(DOOR - 0.1, 0.14, 0.045), frost); band.position.y = 1.15; band.renderOrder = 4;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.88, 0.06), doorFrame); edge.position.set(-s * (DOOR / 2 - 0.03), 1.45, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 8), doorFrame); handle.position.set(-s * (DOOR / 2 - 0.14), 1.15, 0.06);
    const rail = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), doorFrame); m.position.set(x, y, 0); leaf.add(m); };
    rail(DOOR, 0.07, 0, 0.04); rail(DOOR, 0.07, 0, 2.86); rail(DOOR, 0.16, 0, 0.12); rail(0.05, 2.88, s * (DOOR / 2 - 0.03), 1.45);
    for (const z of [0.026, -0.026]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(DOOR * 0.78, DOOR * 0.78 * 0.42), doorSignMat);
      panel.position.set(0, 1.62, z); if (z < 0) panel.rotation.y = Math.PI; leaf.add(panel);
    }
    leaf.add(pane, band, edge, handle);
    leaf.position.set(s * DOOR / 2, 0, FRONT);
    g.add(leaf); doors.push({ leaf, s });
  }
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ff3d55', toneMapped: false });
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.04), lampMat); lamp.position.set(0, 3.12, FRONT + 0.2); g.add(lamp);

  // Badge scan stand, just outside the doors on the right.
  const stand = new THREE.Group(); stand.position.set(2.25, 0, FRONT + 0.85);
  const standSteel = mat('#3a4150', 0.35, 0.65);
  stand.add(box(0.46, 1.02, 0.36, mat('#0b1f3a', 0.5), 0, 0, 0, { collider: true }));
  stand.add(box(0.5, 0.05, 0.4, coral, 0, 1.02, 0, { cast: false }));
  const reader = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.22), standSteel); reader.position.set(0, 1.1, 0.02); reader.rotation.x = 0.45; stand.add(reader);
  const scrMat = new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.13), scrMat); scr.position.set(0, 1.124, 0.03); scr.rotation.x = -(Math.PI / 2 - 0.45); stand.add(scr);
  const standSign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), new THREE.MeshStandardMaterial({ map: signTexture({ w: 620, h: 420, title: 'SCAN BADGE', sub: 'Conference entry · press E', bg: '#ff3d6e', accent: '#0b1f3a' }), emissive: '#fff', emissiveIntensity: 0.3 }));
  standSign.material.emissiveMap = standSign.material.map;
  standSign.position.set(0, 1.62, -0.05); stand.add(standSign);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), standSteel); post.position.set(0, 1.3, -0.08); stand.add(post);
  g.add(stand);
  const scanPoint = new THREE.Vector3(2.25, 0, FRONT + 1.75);
  const scanRing = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#ff8fab', transparent: true, opacity: 0.5, depthWrite: false }));
  scanRing.rotation.x = -Math.PI / 2; scanRing.position.set(scanPoint.x, 0.02, scanPoint.z); scanRing.renderOrder = 2; g.add(scanRing);

  let doorsOpen = false, doorAnim = 0, doorBox = false, entered = false;
  const hooks = { onEnter: null, onApplause: null };
  const setDoorsOpen = (v) => {
    doorsOpen = v;
    lampMat.color.set(v ? '#2fd37a' : '#ff3d55'); scrMat.color.set(v ? '#2fd37a' : '#ff3d6e');
    if (v) world.removeTag('theatre-door');
    else if (doorBox) world.addBox(-DOOR, FRONT - 0.18, DOOR, FRONT + 0.18, 'theatre-door');
  };
  const updateDoors = (dt, playerPos) => {
    // Shut on first update (the walk-route grid is built before this, with the doorway open).
    if (!doorBox) { doorBox = true; if (!doorsOpen) world.addBox(-DOOR, FRONT - 0.18, DOOR, FRONT + 0.18, 'theatre-door'); }
    doorAnim += ((doorsOpen ? 1 : 0) - doorAnim) * Math.min(1, dt * 2.2);
    for (const d of doors) d.leaf.position.x = d.s * (DOOR / 2 + doorAnim * (DOOR - 0.15));
    if (doorsOpen && !entered && INSIDE(playerPos)) { entered = true; hooks.onEnter?.(); }
  };

  // --- Programme clock: loops on its own; while the visitor is seated it is driven by the session.
  let progT = 0, driven = null, finished = false, segId = null, clapT = 0;
  const imag = createImag();
  let live = false, imagFrame = 0, playerInside = false, near = false, audienceShown = true;
  const camFwd = new THREE.Vector3(), v = new THREE.Vector3();

  return {
    group: g,
    interactable: { id: 'conference', kind: 'conference', interactPoint: ringPoint, approachPoint: ringPoint.clone(), radius: 0.8, ring, ringMat: ring.material },
    seats,
    reservedIndex: seats.indexOf(res),
    seatPos: (i) => new THREE.Vector3(seats[i].x, 0, seats[i].z + 0.06),
    standPos: (i) => new THREE.Vector3(seats[i].aisle, 0, seats[i].z),
    setReservedVisible(vis) { reserved.visible = vis; },
    setSeatTaken(i, taken) { if (seats[i]) seats[i].taken = taken; },
    scan: { id: 'theatre-scan', kind: 'theatre-scan', interactPoint: scanPoint, approachPoint: scanPoint.clone(), radius: 1.0, ring: scanRing, ringMat: scanRing.material, enabled: () => !doorsOpen, reader: new THREE.Vector3(2.25, 0, FRONT + 0.85) },
    get doorsOpen() { return doorsOpen; },
    setDoorsOpen,
    set onEnter(fn) { hooks.onEnter = fn; },
    set onApplause(fn) { hooks.onApplause = fn; },
    inside: INSIDE,
    /** Drive the programme from the session clock (seconds), or null to let it loop. */
    setProgramTime(t, done = false) { driven = t; finished = done; },
    /** Best empty seat the camera is looking at (index), or -1. */
    pickSeat(camera, playerPos) {
      let best = -1, bestScore = 1;
      if (INSIDE(playerPos)) {
        camera.getWorldDirection(camFwd);
        for (let i = 0; i < seats.length; i++) {
          const s = seats[i];
          if (s.taken) continue;
          if (Math.hypot(s.x - playerPos.x, s.z - playerPos.z) > 9) continue;
          v.set(s.x - camera.position.x, 0.55 - camera.position.y, s.z - camera.position.z);
          const d = v.length(); v.divideScalar(d);
          const ang = Math.acos(Math.min(1, v.dot(camFwd)));
          const score = ang / Math.max(0.06, Math.atan(0.42 / d)) * (i === target ? 0.8 : 1); // sticky
          if (score < bestScore) { bestScore = score; best = i; }
        }
      }
      if (best !== target) {
        target = best;
        hl.visible = chevron.visible = best >= 0;
        if (best >= 0) { const s = seats[best]; hl.position.set(s.x, 0.62, s.z + 0.04); chevron.position.set(s.x, 1.45, s.z); }
      }
      return best;
    },
    update(t, dt, playerPos) {
      updateDoors(dt, playerPos);
      playerInside = INSIDE(playerPos);
      near = !!playerPos && playerPos.distanceToSquared(THEATRE_CENTRE) < 30 * 30;
      // The seated audience (~50 people, several hundred draw calls) can only be seen from inside
      // or through the glass doors: elsewhere in the hall it is skipped entirely.
      const seeIn = playerInside || (!!playerPos && Math.abs(playerPos.x) < 11 && playerPos.z > FRONT && playerPos.z < FRONT + 14);
      if (seeIn !== audienceShown) { audienceShown = seeIn; for (const a of audience) a.p.root.visible = seeIn; }
      if (hl.visible) { hlMat.opacity = 0.28 + 0.14 * Math.sin(t * 5); chevron.position.y = 1.45 + Math.sin(t * 4) * 0.05; chevron.rotation.y += dt * 2; }

      // Programme
      if (driven === null) progT = (progT + dt) % PROGRAM_SECONDS; else progT = driven;
      const seg = segmentAt(progT);
      if (seg.id !== segId) {
        segId = seg.id;
        if (seg.applause && !finished) { clapT = seg.to - seg.from; if (playerInside) hooks.onApplause?.(clapT); }
      }
      if (clapT > 0) clapT -= dt;
      live = !finished && seg.id === 'live';
      if (near && g.visible) video.draw(progT, { finished });
      ledMat.map = live ? imag.rt.texture : video.tex;
      overlay.visible = live;

      // Speaker: presents from the lectern, walks the stage between points, gestures while he talks,
      // and turns between the audience and the slides. Stays put while the audience applauds.
      spT += dt;
      if (!headset && near) fitHeadset();
      const sp = speaker.root.position, S = STOPS[stop];
      let spd = 0, faceYaw = speaker.root.rotation.y; // (unchanged on the frame he arrives)
      if (walking) {
        const dx = S.x - sp.x, dz = S.z - sp.z, d = Math.hypot(dx, dz);
        if (d < 0.06) { walking = false; holdT = S.hold[0] + Math.random() * (S.hold[1] - S.hold[0]); }
        else { spd = Math.min(0.85, d * 2); sp.x += (dx / d) * spd * dt; sp.z += (dz / d) * spd * dt; faceYaw = Math.atan2(dx, dz); }
      } else {
        holdT -= dt;
        if (holdT <= 0 && clapT <= 0) { stop = (stop + 1) % STOPS.length; walking = true; }
        // Facing the audience (+z), now and then turning to the slides behind him.
        faceYaw = Math.sin(spT * 0.35) * 0.3 + (Math.sin(spT * 0.13) > 0.82 && !S.lectern ? -2.4 : 0);
      }
      let dy = faceYaw - speaker.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      speaker.root.rotation.y += dy * Math.min(1, dt * (walking ? 5 : 2));
      // Open-hand gesture every few seconds while talking away from the lectern.
      gestureT -= dt;
      if (gestureT <= 0) { gestureT = 4 + Math.random() * 5; gesture = !walking && !S.lectern && clapT <= 0 ? 1.4 : 0; }
      gesture = Math.max(0, gesture - dt);
      const wave = gesture > 0 ? Math.min(1, gesture * 2, (1.4 - gesture) * 3) * 0.35 : 0;
      speaker.update(dt, spd, { talk: clapT <= 0, wave, act: !walking && S.lectern && clapT <= 0 ? 'clasp' : undefined });
      // Audience only animates (breathing, glances, applause) when the visitor is close.
      if (near) {
        for (const a of audience) {
          a.phase += dt;
          const clap = clapT > 0 && clapT < 3.6 - a.clapDelay;
          a.p.update(dt, 0, clap ? { pose: 'sit', act: 'clap' } : { pose: 'sit', lookYaw: Math.sin(a.phase * 0.2) * 0.4 });
        }
      }
    },
    /** After the main render: refresh the live camera feed (every other frame, only when seen). */
    renderExtras(renderer, scene) {
      if (!live || !near || !g.visible || (imagFrame++ & 1)) return;
      const c = imag.cam, sp = speaker.root.position;
      c.position.set(-1.4, 2.6, -19.6);
      c.lookAt(sp.x, STAGE_H + 1.45, sp.z);
      led.visible = overlay.visible = hl.visible = chevron.visible = false;
      const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(imag.rt); renderer.render(scene, c); renderer.setRenderTarget(prev);
      renderer.shadowMap.autoUpdate = auto;
      led.visible = overlay.visible = true; hl.visible = chevron.visible = target >= 0;
    },
  };
}

function posterTexture() {
  const [c, x] = canvas(440, 620);
  const g = x.createLinearGradient(0, 0, 0, 620); g.addColorStop(0, '#3b1a5a'); g.addColorStop(1, '#0b1f3a');
  x.fillStyle = g; x.fillRect(0, 0, 440, 620);
  drawMark(x, 'rx', 80, 80, 70, '#ff3d6e');
  x.fillStyle = '#fff'; x.font = `700 40px ${FONT}`; wrap(x, SESSION.type.toUpperCase(), 40, 220, 360, 46);
  x.font = `700 34px ${FONT}`; wrap(x, SESSION.title, 40, 290, 360, 42);
  x.fillStyle = '#ff8fab'; x.font = `600 28px ${FONT}`; x.fillText(`Today · ${SESSION.time}`, 40, 520);
  x.fillStyle = '#c9d6ea'; x.font = `400 20px ${FONT}`; wrap(x, SESSION.speaker, 40, 565, 360, 24);
  return toTexture(c);
}
