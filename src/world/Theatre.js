// Enclosed conference theatre: walls, ceiling and one entrance; a stage with a presenting
// speaker and LED slides; a seated audience; and one reserved seat for the visitor.
import * as THREE from 'three';
import { canvas, toTexture, FONT, drawMark, signTexture, ringTexture } from './textures.js';
import { createPerson } from './ModelPeople.js';
import { SESSION } from '../data/booths.js';

// Theatre footprint (world coords). The entrance faces the hall at z = FRONT.
const X0 = -10, X1 = 10, BACK = -29.9, FRONT = -15.6, H = 5.6, DOOR = 1.35;
const ROWS = 6, ROW_Z0 = -21.8;
const SEAT_X = (c) => -7.5 + c; // c in 0..15, centre aisle at c = 7, 8
export const PLAYER_SEAT = { c: 9, r: 3 }; // aisle seat, right block, 4th row

const mat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function box(w, h, d, m, x, y, z, o = {}) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y + h / 2, z); b.castShadow = o.cast ?? true; b.receiveShadow = true;
  b.userData.collider = !!o.collider; b.userData.blocker = !!o.blocker;
  return b;
}
const THEATRE_CENTRE = new THREE.Vector3(0, 0, -22);
const mtx = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

// Slides shown on the LED wall during the keynote.
function slideDeck() {
  const [c, x] = canvas(1600, 900);
  const tex = toTexture(c);
  const draw = (i) => {
    const g = x.createLinearGradient(0, 0, 1600, 900); g.addColorStop(0, '#0b1f3a'); g.addColorStop(1, '#3b1a5a');
    x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
    x.fillStyle = '#ff3d6e'; x.fillRect(0, 860, 1600, 40);
    drawMark(x, 'rx', 130, 110, 120, '#ff3d6e');
    x.fillStyle = '#c9d6ea'; x.font = `500 34px ${FONT}`; x.fillText(`${SESSION.type.toUpperCase()} · ${SESSION.time}`, 230, 125);
    const slide = SESSION.slides[i % SESSION.slides.length];
    x.fillStyle = '#ffffff'; x.font = `700 92px ${FONT}`;
    wrap(x, slide.title, 120, 340, 1360, 104);
    x.fillStyle = '#c9d6ea'; x.font = `400 44px ${FONT}`;
    slide.points.forEach((p, k) => x.fillText('•  ' + p, 130, 560 + k * 72));
    x.fillStyle = '#8fa3c2'; x.font = `400 28px ${FONT}`; x.fillText(SESSION.speaker, 120, 825);
    x.textAlign = 'right'; x.fillText(`${(i % SESSION.slides.length) + 1} / ${SESSION.slides.length}`, 1480, 825); x.textAlign = 'left';
    tex.needsUpdate = true;
  };
  draw(0);
  return { tex, draw };
}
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
  const updaters = [];

  // Enclosure: side/back walls, front wall with a doorway, ceiling.
  g.add(box(0.3, H, FRONT - BACK, wallOut, X0, 0, (BACK + FRONT) / 2, { collider: true, blocker: true }));
  g.add(box(0.3, H, FRONT - BACK, wallOut, X1, 0, (BACK + FRONT) / 2, { collider: true, blocker: true }));
  const fw = (X1 - X0) / 2 - DOOR;
  g.add(box(fw, H, 0.3, wallOut, X0 + fw / 2, 0, FRONT, { collider: true, blocker: true }));
  g.add(box(fw, H, 0.3, wallOut, X1 - fw / 2, 0, FRONT, { collider: true, blocker: true }));
  g.add(box(DOOR * 2, H - 3, 0.3, wallOut, 0, 3, FRONT, { blocker: true }));
  for (const s of [-1, 1]) g.add(box(0.12, 3, 0.4, coral, s * DOOR, 0, FRONT, { cast: false }));
  g.add(box(DOOR * 2 + 0.24, 0.12, 0.4, coral, 0, 2.94, FRONT, { cast: false }));
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 0.3, 0.2, FRONT - BACK + 0.3), wallOut);
  ceil.position.set(0, H + 0.1, (BACK + FRONT) / 2); ceil.castShadow = true; ceil.userData.blocker = true; g.add(ceil);
  // Interior acoustic wall panels (inner faces)
  for (const s of [-1, 1]) {
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(FRONT - BACK - 0.4, H - 0.2), wall);
    inner.rotation.y = s * -Math.PI / 2; inner.position.set(s * (X1 - 0.16), H / 2, (BACK + FRONT) / 2); g.add(inner);
    for (let k = 0; k < 5; k++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, H - 1), new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false }));
      strip.rotation.y = s * -Math.PI / 2; strip.position.set(s * (X1 - 0.17), H / 2, -27 + k * 2.6); g.add(strip);
    }
  }
  // Exterior signage above the door and on the front wall
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.4), new THREE.MeshStandardMaterial({ map: signTexture({ w: 1400, h: 280, title: 'CONFERENCE THEATRE', sub: `${SESSION.type} ${SESSION.time} · In session — come in`, bg: '#0b1f3a', accent: '#ff3d6e' }), emissive: '#fff', emissiveIntensity: 0.35 }));
  sign.material.emissiveMap = sign.material.map; sign.position.set(0, 4.25, FRONT + 0.16); g.add(sign);
  for (const s of [-1, 1]) {
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.1), new THREE.MeshStandardMaterial({ map: posterTexture(), emissive: '#fff', emissiveIntensity: 0.2 }));
    poster.material.emissiveMap = poster.material.map; poster.position.set(s * 5.5, 2.0, FRONT + 0.16); g.add(poster);
  }

  // Stage, LED wall, lectern
  g.add(box(18, 0.7, 6, mat('#121826', 0.5), 0, 0, -26.6, { collider: true }));
  g.add(box(18.2, 0.06, 6.2, coral, 0, 0.66, -26.6, { cast: false }));
  const deck = slideDeck();
  const led = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), new THREE.MeshBasicMaterial({ map: deck.tex, toneMapped: false }));
  led.position.set(0, 3.05, -29.55); g.add(led);
  g.add(box(8.4, 4.9, 0.2, mat('#0a0c12', 0.4), 0, 0.6, -29.7, { cast: false }));
  g.add(box(0.8, 1.15, 0.55, mat('#f4f5f7', 0.35), 3.6, 0.7, -25.2));
  g.add(box(0.82, 0.1, 0.57, coral, 3.6, 1.62, -25.2, { cast: false }));
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: signTexture({ w: 256, h: 256, title: 'RX', bg: '#ff3d6e', stripe: false, titleSize: 120 }) }));
  logo.position.set(3.6, 1.25, -24.92); g.add(logo);
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.35), mat('#111', 0.3, 0.6)); mic.position.set(3.45, 1.85, -24.95); mic.rotation.x = 0.5; g.add(mic);

  // Lighting: warm stage wash + dim house light
  const wash = new THREE.SpotLight('#fff1dc', 120, 18, 0.7, 0.5, 1.4); wash.position.set(0, 5.3, -19); wash.target.position.set(1.5, 1, -26); g.add(wash, wash.target);
  const house = new THREE.PointLight('#9fb3ff', 12, 14, 1.6); house.position.set(0, 5, -19); g.add(house);
  const ledGlow = new THREE.PointLight('#c79bff', 10, 10, 2); ledGlow.position.set(0, 3, -27.5); g.add(ledGlow);

  // Seating (instanced) + collision for the two blocks, leaving the centre aisle free
  const seatG = new THREE.BoxGeometry(0.5, 0.08, 0.5), backG = new THREE.BoxGeometry(0.5, 0.5, 0.06), legG = new THREE.BoxGeometry(0.44, 0.45, 0.42);
  const fabric = mat('#33415c', 0.95), steel = mat('#3a3f47', 0.45, 0.6);
  const seats = [], backs = [], bases = [], seatSpots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < 16; c++) {
    if (c === 7 || c === 8) continue;
    const x = SEAT_X(c), z = ROW_Z0 + r;
    seats.push(mtx(x, 0.47, z)); backs.push(mtx(x, 0.76, z + 0.24)); bases.push(mtx(x, 0.225, z));
    seatSpots.push({ x, z, r, c });
  }
  const inst = (geo, m, list) => { const im = new THREE.InstancedMesh(geo, m, list.length); list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = true; im.receiveShadow = true; return im; };
  g.add(inst(seatG, fabric, seats), inst(backG, fabric, backs), inst(legG, steel, bases));
  world.addBox(-8.0, ROW_Z0 - 0.5, -1.2, ROW_Z0 + ROWS - 0.6);
  world.addBox(1.2, ROW_Z0 - 0.5, 8.0, ROW_Z0 + ROWS - 0.6);

  // Audience — most seats taken, the visitor's reserved seat kept free.
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const audience = [];
  for (const sp of seatSpots) {
    if (sp.c === PLAYER_SEAT.c && sp.r === PLAYER_SEAT.r) continue;
    if (rnd() < 0.28) continue;
    const [shirt, skin, hair, frame] = LOOKS[Math.floor(rnd() * LOOKS.length)];
    const p = createPerson({ shirt, skin, hair, frame, pants: rnd() > 0.5 ? '#2a2d34' : '#3b4252', jacket: rnd() > 0.55 ? '#22262e' : null, hairStyle: frame === 'f' ? (rnd() > 0.5 ? 'long' : 'bun') : 'short', badge: true, shadow: false, height: 0.95 + rnd() * 0.08 });
    p.root.position.set(sp.x, 0, sp.z + 0.06); p.root.rotation.y = Math.PI;
    p.update(0.016, 0, { pose: 'sit' });
    g.add(p.root);
    audience.push({ p, phase: rnd() * 10 });
  }

  // Speaker on stage, presenting from the lectern
  const speaker = createPerson({ shirt: '#ffffff', jacket: '#2a2f3a', pants: '#22262e', skin: '#c68d64', hair: '#1d140e', tie: '#ff3d6e', badge: false, shadow: true });
  speaker.root.position.set(3.0, 0.7, -25.6); g.add(speaker.root);
  let spT = 0;

  // Reserved seat interaction ring (in the aisle next to the seat)
  const seatX = SEAT_X(PLAYER_SEAT.c), seatZ = ROW_Z0 + PLAYER_SEAT.r;
  const ringPoint = new THREE.Vector3(0.35, 0, seatZ);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#c9a7ff', transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(ringPoint.x, 0.02, ringPoint.z); ring.renderOrder = 2; g.add(ring);
  const reserved = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), new THREE.MeshBasicMaterial({ map: signTexture({ w: 256, h: 84, title: 'RESERVED', bg: '#ff3d6e', stripe: false, titleSize: 44 }) }));
  reserved.position.set(seatX, 0.9, seatZ + 0.28); g.add(reserved);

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
    // Aluminium frame round the glass, and a sign panel at eye level.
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
  const reader = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.22), standSteel); reader.position.set(0, 1.1, 0.02); reader.rotation.x = 0.45; stand.add(reader); // tilted towards the visitor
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
  const theatreApi = { onEnter: null };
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
    if (doorsOpen && !entered && playerPos && playerPos.z < FRONT - 0.6 && Math.abs(playerPos.x) < X1) { entered = true; theatreApi.onEnter?.(); }
  };

  let slide = 0;
  return {
    group: g,
    interactable: { id: 'conference', kind: 'conference', interactPoint: ringPoint, approachPoint: ringPoint.clone(), radius: 0.9, ring, ringMat: ring.material },
    seatPos: new THREE.Vector3(seatX, 0, seatZ + 0.06),
    standPos: new THREE.Vector3(0.2, 0, seatZ),
    setReservedVisible(v) { reserved.visible = v; },
    scan: { id: 'theatre-scan', kind: 'theatre-scan', interactPoint: scanPoint, approachPoint: scanPoint.clone(), radius: 1.0, ring: scanRing, ringMat: scanRing.material, enabled: () => !doorsOpen, reader: new THREE.Vector3(2.25, 0, FRONT + 0.85) },
    get doorsOpen() { return doorsOpen; },
    setDoorsOpen,
    set onEnter(fn) { theatreApi.onEnter = fn; },
    setSlide(i) { if (i !== slide) { slide = i; deck.draw(i); } },
    update(t, dt, playerPos) {
      updateDoors(dt, playerPos);
      // Speaker: talks, gestures and shifts weight; turns between audience and slides.
      spT += dt;
      const turn = Math.sin(spT * 0.35) * 0.35 + (Math.sin(spT * 0.13) > 0.8 ? -0.9 : 0);
      speaker.root.rotation.y += (turn - speaker.root.rotation.y) * Math.min(1, dt * 2);
      speaker.root.position.x = 3.0 + Math.sin(spT * 0.2) * 0.35;
      speaker.update(dt, Math.abs(Math.cos(spT * 0.2)) * 0.07, { talk: true });
      // Audience only animates (breathing, glances) when the visitor is close.
      if (playerPos.distanceToSquared(THEATRE_CENTRE) < 30 * 30) {
        for (const a of audience) { a.phase += dt; a.p.update(dt, 0, { pose: 'sit', lookYaw: Math.sin(a.phase * 0.2) * 0.4 }); }
      }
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
