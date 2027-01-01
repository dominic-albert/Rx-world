// Exhibition hall shell and shared venue features: structure, lighting rigs, signage,
// entrance gate, information desk, conference theatre, café and networking lounge.
import * as THREE from 'three';
import { HALL } from './Collision.js';
import { floorTexture, floorRoughness, carpetTexture, wallTexture, signTexture, toTexture, canvas, FONT, drawMark, ringTexture } from './textures.js';
import { BOOTHS, EVENT } from '../data/booths.js';
import { createPerson } from './ModelPeople.js';
import { castPerson, seeded } from './people.js';
import { createTheatre } from './Theatre.js';
import { ledScreen, ledMaterial } from './ledscreen.js';

const shadeHex = (hex) => '#' + new THREE.Color(hex).multiplyScalar(0.62).getHexString();
const M = {
  white: new THREE.MeshStandardMaterial({ color: '#f2f3f5', roughness: 0.35 }),
  steel: new THREE.MeshStandardMaterial({ color: '#9aa1aa', roughness: 0.35, metalness: 0.8 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.45, metalness: 0.6 }),
  navy: new THREE.MeshStandardMaterial({ color: '#0b1f3a', roughness: 0.5 }),
  coral: new THREE.MeshStandardMaterial({ color: '#ff3d6e', roughness: 0.45 }),
  wood: new THREE.MeshStandardMaterial({ color: '#b48a5e', roughness: 0.6 }),
  fabric: new THREE.MeshStandardMaterial({ color: '#33415c', roughness: 0.95 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#cfe8ff', roughness: 0.05, transmission: 0.85, transparent: true, opacity: 0.3, depthWrite: false }),
};

function box(w, h, d, m, x, y, z, { collider = false, blocker = false, cast = true } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = cast; mesh.receiveShadow = true;
  mesh.userData.collider = collider; mesh.userData.blocker = blocker;
  return mesh;
}

function plane(w, h, map, { basic = false, emissive = 0 } = {}) {
  const m = basic ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: emissive ? '#fff' : '#000', emissiveMap: emissive ? map : null, emissiveIntensity: emissive });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

function instanced(geo, mat, matrices, { cast = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = cast; im.receiveShadow = true;
  return im;
}
const mtx = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));

// Welcome gate line. The entrance lobby runs from the doors (z = 30) to here: long enough to walk,
// collect a badge at the kiosks on the left and still have room for the camera.
export const GATE_Z = 16;

export function createHall(world) {
  const g = new THREE.Group(); g.name = 'hall';
  const W = HALL.maxX - HALL.minX, D = HALL.maxZ - HALL.minZ, H = HALL.height;
  const updaters = [];

  // Floor — polished, low roughness so the env map gives soft reflections of lights.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTexture(), roughnessMap: floorRoughness(), roughness: 1, metalness: 0.08, envMapIntensity: 1.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);

  // Aisle carpets
  const carpet = (x, z, w, d, color) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: carpetTexture(color, [w / 3, d / 3]), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    c.rotation.x = -Math.PI / 2; c.position.set(x, 0.008, z); // clear of the floor: no flicker at distance c.receiveShadow = true; g.add(c);
  };
  // Light warm-grey aisles: dark carpet made the dark-suited player and the floor graphics hard to tell apart.
  carpet(0, 5, 8, 34, '#b9bfc8');
  carpet(0, -0.5, 80 - 2, 4, '#b9bfc8');
  carpet(0, 14.5, 60, 3, '#c4c9d1');

  // Walls
  const wm = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.8 });
  const wallN = box(W, H, 0.4, wm, 0, 0, HALL.minZ - 0.2, { collider: true, blocker: true, cast: false });
  const wallE = box(0.4, H, D, wm, HALL.maxX + 0.2, 0, 0, { collider: true, blocker: true, cast: false });
  const wallW = box(0.4, H, D, wm, HALL.minX - 0.2, 0, 0, { collider: true, blocker: true, cast: false });
  g.add(wallN, wallE, wallW);
  // South wall with glazed entrance (opening x -10..10, height 6)
  const sz = HALL.maxZ + 0.2;
  g.add(box(30, H, 0.4, wm, -25, 0, sz, { collider: true, blocker: true, cast: false }));
  g.add(box(30, H, 0.4, wm, 25, 0, sz, { collider: true, blocker: true, cast: false }));
  g.add(box(20, H - 6, 0.4, wm, 0, 6, sz, { blocker: true, cast: false }));
  // Glazed entrance: fixed panes either side of automatic sliding doors (x -3.2..3.2).
  for (const [x0, x1] of [[-10, -3.2], [3.2, 10]]) g.add(box(x1 - x0, 6, 0.08, M.glass, (x0 + x1) / 2, 0, HALL.maxZ + 0.1, { collider: true, cast: false }));
  for (let i = 0; i <= 8; i++) { const x = -10 + i * 2.5; if (Math.abs(x) < 3.3) continue; g.add(box(0.12, 6, 0.16, M.darkSteel, x, 0, HALL.maxZ + 0.1, { cast: false })); }
  g.add(box(20, 0.25, 0.3, M.darkSteel, 0, 5.8, HALL.maxZ + 0.1, { cast: false }));
  g.add(box(6.6, 0.5, 0.36, M.darkSteel, 0, 3.0, HALL.maxZ + 0.1, { cast: false }));
  const doorLeaves = [-1, 1].map((sd) => {
    const leaf = new THREE.Group();
    leaf.add(box(3.15, 2.96, 0.06, M.glass, 0, 0.02, 0, { cast: false }));
    leaf.add(box(3.15, 0.08, 0.08, M.darkSteel, 0, 0, 0, { cast: false }), box(3.15, 0.08, 0.08, M.darkSteel, 0, 2.92, 0, { cast: false }), box(0.08, 3.0, 0.08, M.darkSteel, -sd * 1.55, 0, 0, { cast: false }));
    leaf.position.set(sd * 1.6, 0, HALL.maxZ + 0.1); g.add(leaf);
    return { leaf, sd };
  });
  let doorOpen = 0, doorWant = false;
  world.addBox(-3.2, HALL.maxZ + 0.02, 3.2, HALL.maxZ + 0.18, 'expo-door');
  updaters.push((t, dt) => {
    doorOpen += ((doorWant ? 1 : 0) - doorOpen) * Math.min(1, dt * 5);
    doorLeaves.forEach(({ leaf, sd }) => { leaf.position.x = sd * (1.6 + doorOpen * 3.0); });
  });
  const updateDoor = (p) => {
    const want = !!p && Math.abs(p.x) < 6 && Math.abs(p.z - HALL.maxZ) < 6;
    if (want === doorWant) return;
    doorWant = want;
    if (want) world.removeTag('expo-door'); else world.addBox(-3.2, HALL.maxZ + 0.02, 3.2, HALL.maxZ + 0.18, 'expo-door');
  };

  // Perimeter columns (instanced) + colliders
  const colGeo = new THREE.BoxGeometry(0.8, H, 0.8);
  const cols = [];
  for (let z = -20; z <= 20; z += 10) { cols.push([HALL.minX + 0.4, z], [HALL.maxX - 0.4, z]); }
  // North wall: none inside the conference theatre (x −16..16), where one stood in front of the screen.
  for (let x = -30; x <= 30; x += 10) if (Math.abs(x) > 16.5) cols.push([x, HALL.minZ + 0.4]);
  g.add(instanced(colGeo, M.white, cols.map(([x, z]) => mtx(x, H / 2, z))));
  cols.forEach(([x, z]) => world.addBox(x - 0.4, z - 0.4, x + 0.4, z + 0.4));

  // Roof: dark deck, steel trusses, skylight strips, light fixtures
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.9 }));
  roof.rotation.x = Math.PI / 2; roof.position.y = H; g.add(roof);
  const chord = new THREE.BoxGeometry(W, 0.3, 0.3);
  const trussM = [];
  for (let z = -27; z <= 27; z += 6) { trussM.push(mtx(0, H - 0.4, z), mtx(0, H - 2.0, z)); }
  g.add(instanced(chord, M.steel, trussM, { cast: false }));
  const web = new THREE.BoxGeometry(0.12, 1.9, 0.12);
  const webM = [];
  for (let z = -27; z <= 27; z += 6) for (let x = -39; x <= 39; x += 2) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, H - 1.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, (x / 2) % 2 ? 0.5 : -0.5)), new THREE.Vector3(1, 1, 1));
    webM.push(m);
  }
  g.add(instanced(web, M.steel, webM, { cast: false }));
  const purlin = new THREE.BoxGeometry(0.2, 0.2, D);
  g.add(instanced(purlin, M.darkSteel, [-30, -15, 0, 15, 30].map((x) => mtx(x, H - 0.3, 0)), { cast: false }));
  const sky = new THREE.MeshBasicMaterial({ color: '#dfeeff' });
  for (const x of [-22, 0, 22]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(6, D - 6), sky); s.rotation.x = Math.PI / 2; s.position.set(x, H - 0.02, 0); g.add(s); }
  // High-bay lamps
  const lampGeo = new THREE.CylinderGeometry(0.35, 0.6, 0.5, 16, 1, true);
  const lensGeo = new THREE.CircleGeometry(0.58, 16);
  const lamps = [];
  for (let x = -33; x <= 33; x += 11) for (let z = -24; z <= 24; z += 8) lamps.push([x, z]);
  g.add(instanced(lampGeo, M.darkSteel, lamps.map(([x, z]) => mtx(x, H - 2.6, z)), { cast: false }));
  const lensIm = instanced(lensGeo, new THREE.MeshBasicMaterial({ color: '#fff7ea' }), lamps.map(([x, z]) => new THREE.Matrix4().compose(new THREE.Vector3(x, H - 2.86, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1))), { cast: false });
  g.add(lensIm);
  // Light and shade on the floor. Adding glow over an already-bright slab reads as nothing, so
  // this works the other way round: one plane over the whole floor that is darkest between the
  // high-bays and clear beneath them, which is what gives the hall its pools of light. A single
  // draw call and no extra lights.
  const [lmC, lmX] = canvas(1024, 768);
  lmX.fillStyle = 'rgba(14,22,38,0.30)'; lmX.fillRect(0, 0, 1024, 768);
  lmX.globalCompositeOperation = 'destination-out';
  for (const [x, z] of lamps) {
    const px = ((x - HALL.minX) / W) * 1024, pz = ((z - HALL.minZ) / D) * 768, r = 140;
    const rg = lmX.createRadialGradient(px, pz, 0, px, pz, r);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.45, 'rgba(0,0,0,0.72)');
    rg.addColorStop(0.8, 'rgba(0,0,0,0.2)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    lmX.fillStyle = rg; lmX.beginPath(); lmX.arc(px, pz, r, 0, Math.PI * 2); lmX.fill();
  }
  lmX.globalCompositeOperation = 'source-over';
  // The theatre is a closed room with its own lighting: an even, darker floor inside it.
  { const tx0 = ((-16 - HALL.minX) / W) * 1024, tx1 = ((16 - HALL.minX) / W) * 1024, tz1 = ((-15.6 - HALL.minZ) / D) * 768;
    lmX.clearRect(tx0, 0, tx1 - tx0, tz1); lmX.fillStyle = 'rgba(10,14,26,0.26)'; lmX.fillRect(tx0, 0, tx1 - tx0, tz1); }
  const lightmap = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({
    map: toTexture(lmC, { srgb: false }), transparent: true, depthWrite: false, toneMapped: false,
  }));
  lightmap.rotation.x = -Math.PI / 2; lightmap.position.y = 0.012; lightmap.renderOrder = 1;
  g.add(lightmap);

  // Hanging event banners
  const banner = signTexture({ w: 512, h: 1024, title: '', bg: ['#0b1f3a', '#172f57'], stripe: false });
  const bc = banner.image, bctx = bc.getContext('2d');
  drawMark(bctx, 'nexora', 256, 200, 220, '#ff3d6e');
  bctx.fillStyle = '#fff'; bctx.textAlign = 'center';
  bctx.font = `700 74px ${FONT}`; bctx.fillText('NEXORA', 256, 360);
  bctx.font = `700 64px ${FONT}`; bctx.fillText('EXPO', 256, 440);
  bctx.font = `300 56px ${FONT}`; bctx.fillText('2026', 256, 510);
  bctx.fillStyle = '#ff3d6e'; bctx.fillRect(156, 570, 200, 8);
  bctx.fillStyle = '#c9d6ea'; bctx.font = `500 30px ${FONT}`; bctx.fillText('INNOVATION HALL A', 256, 650);
  bctx.font = `400 28px ${FONT}`; bctx.fillText(EVENT.dates, 256, 700);
  banner.needsUpdate = true;
  for (const [x, z] of [[-20, 20], [20, 20], [-20, -18], [20, -18], [-36, 0], [36, 0]]) {
    const bn = plane(3, 6, banner, { emissive: 0.15 }); bn.position.set(x, 8.5, z); bn.material.side = THREE.DoubleSide;
    if (Math.abs(x) > 30) bn.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(bn);
    g.add(box(3.2, 0.1, 0.1, M.darkSteel, x, 11.5, z, { cast: false }));
  }

  // Centre-hung four-sided LED cube over the main crossing (live event content + ticker).
  const cubeLed = ledScreen({ w: 1024, h: 576, period: 7 });
  const cubeMat = ledMaterial(cubeLed.texture);
  const ledCube = new THREE.Group(); ledCube.position.set(0, 9.6, 2.5);
  const CW = 7.2, CH = 4.05;
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cubeMat);
    const a = (i * Math.PI) / 2; f.position.set(Math.sin(a) * CW / 2, 0, Math.cos(a) * CW / 2); f.rotation.y = a; ledCube.add(f);
  }
  const frameM = new THREE.MeshStandardMaterial({ color: '#15181d', roughness: 0.4, metalness: 0.6 });
  for (const y of [CH / 2 + 0.12, -CH / 2 - 0.12]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(CW + 0.3, 0.24, CW + 0.3), frameM); fr.position.y = y; ledCube.add(fr); }
  const glowM = new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false });
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, bar = new THREE.Mesh(new THREE.BoxGeometry(CW + 0.34, 0.07, 0.08), glowM); bar.position.set(Math.sin(a) * (CW / 2 + 0.17), -CH / 2 - 0.27, Math.cos(a) * (CW / 2 + 0.17)); bar.rotation.y = a; ledCube.add(bar); }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.4), M.steel); c.position.set(x * CW * 0.4, CH / 2 + 1.3, z * CW * 0.4); ledCube.add(c); }
  g.add(ledCube);
  let ledAcc = 0, ledOn = false;
  updaters.push((t, dt) => { if (!ledOn) return; ledAcc += dt; if (ledAcc > 0.1) { ledAcc = 0; cubeLed.update(t); } });

  // Zone wayfinding: tall hanging fins that read from both directions.
  const zoneFin = (x, z, zone, label, color) => {
    const tex = signTexture({ w: 256, h: 1024, title: '', bg: [color, shadeHex(color)], stripe: false });
    const cx2 = tex.image.getContext('2d');
    cx2.fillStyle = '#fff'; cx2.textAlign = 'center'; cx2.font = `800 150px ${FONT}`; cx2.fillText(zone, 128, 230);
    cx2.font = `700 34px ${FONT}`; cx2.save(); cx2.translate(128, 620); cx2.rotate(-Math.PI / 2); cx2.fillText(label.toUpperCase(), 0, 12); cx2.restore();
    tex.needsUpdate = true;
    const fin = plane(1.3, 5.2, tex, { emissive: 0.35 }); fin.material.side = THREE.DoubleSide; fin.position.set(x, 9.0, z); fin.rotation.y = Math.PI / 2; g.add(fin);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 3.2), M.steel); c.position.set(x, 13.2, z); g.add(c);
  };
  BOOTHS.filter((b) => Math.abs(b.pos[0]) < 16).forEach((b) => zoneFin(Math.sign(b.pos[0]) * 6.4, b.pos[1], b.code[0], b.category, b.color));

  // Aisle overhead signs
  const aisleSign = (x, z, title, sub, ry = 0) => {
    const s = plane(5, 1.1, signTexture({ w: 1024, h: 224, title, sub, bg: '#0b1f3a', accent: '#ff3d6e' }), { emissive: 0.25 });
    s.position.set(x, 6.4, z); s.rotation.y = ry; s.material.side = THREE.DoubleSide; g.add(s);
    for (const dx of [-2.2, 2.2]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 6.6), M.steel); c.position.set(x + Math.cos(ry) * dx, 10.3, z - Math.sin(ry) * dx); g.add(c); }
  };
  aisleSign(0, 12.5, 'AISLE A', 'Retail Tech · Automation');
  aisleSign(0, -2.5, 'AISLE B', 'Packaging · Beauty');
  aisleSign(-20.5, -0.5, 'C01  AURELIA FOODS', 'Food & Beverage →', Math.PI / 2);
  aisleSign(20.5, -0.5, 'C05  HELIX MOBILITY', 'Electric Mobility →', -Math.PI / 2);

  // Entrance gate (spawn is just inside the doors)
  const gate = new THREE.Group(); gate.position.set(0, 0, GATE_Z);
  for (const x of [-5.5, 5.5]) {
    gate.add(box(1.2, 5.5, 1.2, M.white, x, 0, 0, { collider: true }));   // light pillars, coral caps
    gate.add(box(1.24, 0.3, 1.24, M.coral, x, 4.6, 0, { cast: false }));
  }
  const gateHead = box(12.2, 1.6, 1.0, M.navy, 0, 5.5, 0); gate.add(gateHead);
  const welcomeTex = signTexture({ w: 2048, h: 256, title: `WELCOME TO ${EVENT.name.toUpperCase()}`, sub: 'Innovation Hall A  ·  Exhibition  ·  Conference  ·  Networking', bg: '#0b1f3a', accent: '#ff3d6e' });
  const wf = plane(12, 1.5, welcomeTex, { emissive: 0.35 }); wf.position.set(0, 6.3, 0.51); gate.add(wf);
  const wb = plane(12, 1.5, signTexture({ w: 2048, h: 256, title: 'THANK YOU FOR VISITING', sub: 'Exit · Cloakroom · Shuttle buses', bg: '#0b1f3a', accent: '#ff3d6e' }), { emissive: 0.35 }); wb.position.set(0, 6.3, -0.51); wb.rotation.y = Math.PI; gate.add(wb);
  // Badge scanners / turnstiles
  const scanMat = new THREE.MeshBasicMaterial({ color: '#ff4d4d', toneMapped: false });
  for (const x of [-3.2, -1.1, 1.1, 3.2]) {
    gate.add(box(0.3, 1.0, 1.2, M.steel, x, 0, 0, { collider: true }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), scanMat); scr.position.set(x, 1.05, 0.3); scr.rotation.x = -Math.PI / 3; gate.add(scr);
  }
  // Glass barrier flaps in each lane; they swing open once a valid badge is scanned.
  const flapMat = new THREE.MeshPhysicalMaterial({ color: '#cfe8ff', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55, depthWrite: false });
  const flapEdge = new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false });
  const flaps = [];
  const LANES = [[-4.9, -3.35], [-3.05, -1.25], [-0.95, 0.95], [1.25, 3.05], [3.35, 4.9]];
  const VISITOR_LANE = 2;   // the centre lane is the visitor's; the others only open for queueing visitors
  const laneT = LANES.map(() => 0), laneAnim = LANES.map(() => 0);   // other visitors' lanes open briefly (queues.js)
  for (const [lane, [l, r]] of LANES.entries()) {
    const w = (r - l) / 2;
    for (const [hinge, dir] of [[l, 1], [r, -1]]) {
      const pivot = new THREE.Group(); pivot.position.set(hinge, 0.25, 0); gate.add(pivot);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.8, 0.03), flapMat); pane.position.set(dir * (w / 2), 0.4, 0); pivot.add(pane);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.04, 0.035), flapEdge); strip.position.set(dir * (w / 2), 0.78, 0); pivot.add(strip);
      flaps.push({ pivot, dir, lane });
    }
  }
  // Badge scan point on the entrance side of the gate.
  const gatePoint = new THREE.Vector3(0, 0, GATE_Z + 1.9);
  // Green glow (not pink) at the gate reader; shown only once the printed badge is collected (Interaction.js).
  const gateRing = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#3dff8a', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  gateRing.rotation.x = -Math.PI / 2; gateRing.position.set(0, 0.02, GATE_Z + 1.9); gateRing.renderOrder = 2; g.add(gateRing);
  const gateSign = plane(2.6, 0.6, signTexture({ w: 1024, h: 236, title: 'BADGE SCAN', sub: 'Visitors · press E to scan your badge', bg: '#ff3d6e', accent: '#0b1f3a' }), { emissive: 0.4 });
  gateSign.position.set(0, 2.3, 0.62); gate.add(gateSign);
  g.add(gate);
  let gateOpen = null, gateAnim = 0;
  updaters.push((t, dt) => {
    gateAnim += ((gateOpen ? 1 : 0) - gateAnim) * Math.min(1, dt * 3);
    for (let i = 0; i < laneT.length; i++) { laneT[i] = Math.max(0, laneT[i] - dt); laneAnim[i] += ((laneT[i] > 0 ? 1 : 0) - laneAnim[i]) * Math.min(1, dt * 4); }
    flaps.forEach((f) => { f.pivot.rotation.y = f.dir * Math.max(f.lane === VISITOR_LANE ? gateAnim : 0, laneAnim[f.lane]) * 1.45; });
  });
  const setGateOpen = (open) => {
    if (open === gateOpen) return;
    gateOpen = open;
    scanMat.color.set(open ? '#2fd37a' : '#ff4d4d');
    gateSign.visible = !open; gateRing.visible = !open;
    if (open) {
      world.removeTag('gate-barrier');
      world.addBox(-4.9, GATE_Z - 0.15, LANES[VISITOR_LANE][0], GATE_Z + 0.15, 'gate-side');
      world.addBox(LANES[VISITOR_LANE][1], GATE_Z - 0.15, 4.9, GATE_Z + 0.15, 'gate-side');
    } else {
      world.removeTag('gate-side');
      world.addBox(-4.9, GATE_Z - 0.15, 4.9, GATE_Z + 0.15, 'gate-barrier');
    }
  };
  // Floor logo at entrance
  const [lc, lctx] = canvas(512, 512);
  lctx.fillStyle = 'rgba(0,0,0,0)'; lctx.clearRect(0, 0, 512, 512);
  lctx.fillStyle = 'rgba(255,255,255,0.92)'; lctx.beginPath(); lctx.arc(256, 256, 250, 0, Math.PI * 2); lctx.fill();
  lctx.strokeStyle = '#ff3d6e'; lctx.lineWidth = 10; lctx.beginPath(); lctx.arc(256, 256, 236, 0, Math.PI * 2); lctx.stroke();
  drawMark(lctx, 'nexora', 256, 215, 200, '#ff3d6e');
  lctx.fillStyle = '#0b1f3a'; lctx.textAlign = 'center'; lctx.font = `700 50px ${FONT}`; lctx.fillText('NEXORA EXPO', 256, 375);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshStandardMaterial({ map: toTexture(lc), transparent: true, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }));
  logo.rotation.x = -Math.PI / 2; logo.position.set(0, 0.006, 23.2); g.add(logo);

  // Information desk
  const desk = new THREE.Group(); desk.position.set(0, 0, 9.4);   // just past the gate, in the centre aisle
  const deskBody = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.05, 40, 1, true, -Math.PI * 0.4, Math.PI * 0.8), M.white);
  deskBody.position.y = 0.52; deskBody.castShadow = true; deskBody.material = deskBody.material.clone(); deskBody.material.side = THREE.DoubleSide; desk.add(deskBody);
  const deskTop = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.55, 40, 1, -Math.PI * 0.9, Math.PI * 0.8), M.darkSteel);
  deskTop.rotation.x = -Math.PI / 2; deskTop.position.y = 1.07; desk.add(deskTop);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.12, 40, 1, true, -Math.PI * 0.4, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: '#ff3d6e', side: THREE.DoubleSide, toneMapped: false }));
  band.position.y = 0.9; desk.add(band);
  const deskCol = new THREE.Mesh(new THREE.BoxGeometry(4.9, 1, 3.2), new THREE.MeshBasicMaterial({ visible: false })); deskCol.position.set(0, 0.5, 0.85); deskCol.userData.collider = true; desk.add(deskCol);
  const pylon = box(0.5, 5.5, 0.5, M.navy, 0, 0, -0.6); desk.add(pylon);
  const iSign = new THREE.Group(); iSign.position.set(0, 5.8, -0.6);
  const iTex = signTexture({ w: 512, h: 512, title: 'i', sub: 'INFORMATION', bg: '#ff3d6e', accent: '#0b1f3a', titleSize: 260 });
  const iCube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), new THREE.MeshStandardMaterial({ map: iTex, emissive: '#fff', emissiveMap: iTex, emissiveIntensity: 0.25 }));
  iSign.add(iCube); desk.add(iSign);
  updaters.push((t) => { iSign.rotation.y = t * 0.4; });
  const rs = seeded(404);
  for (const [x, look] of [[-0.9, castPerson(rs, { role: 'staff', brand: '#ff3d6e' })], [1.0, castPerson(rs, { role: 'staff', brand: '#0b1f3a' })]]) {
    const staff = createPerson(look);
    staff.root.position.set(x, 0, 0.9); desk.add(staff.root);
    updaters.push((t, dt) => staff.update(dt, 0, { talk: x < 0 }));
  }
  // A host standing beside the badge kiosks, ready to help visitors print their badge.
  {
    const host = createPerson(castPerson(rs, { role: 'staff', brand: '#ff3d6e' }));
    host.root.position.set(-9.55, 0, 21.5); host.root.rotation.y = 0.55; g.add(host.root);
    world.addBox(-9.85, 21.2, -9.25, 21.8);
    updaters.push((t, dt) => host.update(dt, 0, { act: 'clasp' }));
  }
  g.add(desk);
  const infoPoint = new THREE.Vector3(0, 0, 12.6);
  const infoRing = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#ff8fab', transparent: true, opacity: 0.5, depthWrite: false }));
  infoRing.rotation.x = -Math.PI / 2; infoRing.position.set(0, 0.02, 12.6); infoRing.renderOrder = 2; g.add(infoRing);

  // Directory totems listing exhibitors
  const [dc, dctx] = canvas(512, 1024);
  dctx.fillStyle = '#0b1f3a'; dctx.fillRect(0, 0, 512, 1024);
  dctx.fillStyle = '#ff3d6e'; dctx.fillRect(0, 0, 512, 12);
  dctx.fillStyle = '#fff'; dctx.font = `700 52px ${FONT}`; dctx.fillText('EXHIBITORS', 40, 100);
  dctx.font = `400 26px ${FONT}`; dctx.fillStyle = '#9fb3d1'; dctx.fillText('Hall A floor directory', 40, 145);
  BOOTHS.forEach((b, i) => {
    const y = 230 + i * 120;
    dctx.fillStyle = b.color; dctx.fillRect(40, y - 40, 10, 70);
    dctx.fillStyle = '#fff'; dctx.font = `700 34px ${FONT}`; dctx.fillText(b.name, 70, y);
    dctx.fillStyle = '#9fb3d1'; dctx.font = `400 24px ${FONT}`; dctx.fillText(`${b.code} · ${b.category}`, 70, y + 32);
  });
  dctx.fillStyle = '#fff'; dctx.font = `600 26px ${FONT}`; dctx.fillText('Press F in-app to find a booth', 40, 980);
  const dirTex = toTexture(dc);
  for (const [x, z, ry] of [[8, 18, -0.3], [-3.6, -14.5, 0]]) { // the lobby's left side holds the badge kiosks
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = ry;
    t.add(box(1.3, 2.6, 0.3, M.navy, 0, 0, 0, { collider: true }));
    const face = plane(1.15, 2.3, dirTex, { emissive: 0.3 }); face.position.set(0, 1.35, 0.16); t.add(face);
    g.add(t);
  }

  // Conference theatre (enclosed room with speaker, audience and a reserved seat)
  const theatre = createTheatre(world);
  g.add(theatre.group);
  // Theatre sign
  const ts = plane(6, 1.2, signTexture({ w: 1024, h: 200, title: 'CONFERENCE THEATRE', sub: 'Keynote 14:00 · In session →', bg: '#0b1f3a', accent: '#ff3d6e' }), { emissive: 0.3 });
  ts.position.set(-19.2, 2.6, -15.2); ts.rotation.y = 0.45; g.add(ts);
  g.add(box(0.12, 2.0, 0.12, M.darkSteel, -19.2, 0, -15.2, { collider: true, cast: false }));

  // Café (east) and networking lounge (west)
  const cafe = new THREE.Group(); cafe.position.set(30, 0, 21);
  cafe.add(box(8, 1.1, 1.2, M.wood, 0, 0, 3.5, { collider: true }));
  cafe.add(box(8.2, 0.08, 1.4, M.white, 0, 1.1, 3.5, { cast: false }));
  cafe.add(box(8, 3.4, 0.3, M.navy, 0, 0, 5.6, { collider: true, blocker: true }));
  const cs = plane(5, 1, signTexture({ w: 1024, h: 200, title: 'CAFÉ  ·  COFFEE BAR', sub: 'Espresso · Pastries · Lunch', bg: '#0b1f3a', accent: '#ff3d6e' }), { emissive: 0.3 });
  cs.position.set(0, 2.6, 5.43); cs.rotation.y = Math.PI; cafe.add(cs);
  g.add(cafe);
  const tableTop = new THREE.CylinderGeometry(0.45, 0.45, 0.04, 20), tableLeg = new THREE.CylinderGeometry(0.04, 0.25, 0.74, 10), stool = new THREE.CylinderGeometry(0.2, 0.2, 0.46, 12);
  const tablesAt = [];
  for (const [ox, oz] of [[24, 16], [27.5, 18.5], [31, 16], [34.5, 18.5], [-34, 16], [-30.5, 18.5], [-27, 16], [-23.5, 18.5]]) tablesAt.push([ox, oz]);
  g.add(instanced(tableTop, M.white, tablesAt.map(([x, z]) => mtx(x, 0.74, z))), instanced(tableLeg, M.darkSteel, tablesAt.map(([x, z]) => mtx(x, 0.37, z)), { cast: false }));
  const stools = [];
  tablesAt.forEach(([x, z], i) => { for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + i; stools.push(mtx(x + Math.cos(a) * 0.85, 0.23, z + Math.sin(a) * 0.85)); } });
  g.add(instanced(stool, M.coral, stools));
  tablesAt.forEach(([x, z]) => world.addBox(x - 1.0, z - 1.0, x + 1.0, z + 1.0));
  // Lounge sofas
  const sofaM = new THREE.MeshStandardMaterial({ color: '#d9d4cc', roughness: 0.95 });
  for (const [x, z, ry] of [[-30, 23, 0], [-25, 23, 0], [-35.5, 20, Math.PI / 2]]) {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry;
    s.add(box(3.2, 0.45, 1.0, sofaM, 0, 0, 0)); s.add(box(3.2, 0.5, 0.25, sofaM, 0, 0.45, 0.38)); s.add(box(0.25, 0.3, 1.0, sofaM, -1.5, 0.45, 0)); s.add(box(0.25, 0.3, 1.0, sofaM, 1.5, 0.45, 0));
    const col = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1, 1.2), new THREE.MeshBasicMaterial({ visible: false })); col.position.y = 0.5; col.userData.collider = true; s.add(col);
    g.add(s);
  }
  const ls = plane(5, 1, signTexture({ w: 1024, h: 200, title: 'NETWORKING LOUNGE', sub: 'Meet · Charge · Recharge', bg: '#0b1f3a', accent: '#ff3d6e' }), { emissive: 0.3 });
  ls.position.set(-28, 3.0, 26.83); ls.rotation.y = Math.PI; g.add(ls);
  g.add(box(6, 4, 0.3, M.navy, -28, 0, 27, { collider: true, blocker: true }));

  // Planters along the front aisle
  const potGeo = new THREE.CylinderGeometry(0.5, 0.4, 0.8, 16), bushGeo = new THREE.IcosahedronGeometry(0.75, 1);
  const pots = [[14, 14.5], [7, 25], [-38, 28], [38, 28]]; // none in front of the badge kiosks (-7.6, 20.6)
  g.add(instanced(potGeo, M.darkSteel, pots.map(([x, z]) => mtx(x, 0.4, z))));
  g.add(instanced(bushGeo, new THREE.MeshStandardMaterial({ color: '#467d3f', roughness: 0.9, flatShading: true }), pots.map(([x, z]) => mtx(x, 1.3, z))));
  pots.forEach(([x, z]) => world.addBox(x - 0.55, z - 0.55, x + 0.55, z + 0.55));

  // Networking lounge: a ring by the sofas. E opens the lounge panel (Interaction.js).
  const loungePoint = new THREE.Vector3(-28, 0, 21.5);
  const loungeRing = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#7ff0d0', transparent: true, opacity: 0.5, depthWrite: false }));
  loungeRing.rotation.x = -Math.PI / 2; loungeRing.position.set(loungePoint.x, 0.02, loungePoint.z); loungeRing.renderOrder = 2; g.add(loungeRing);

  return {
    group: g,
    lounge: { id: 'lounge', kind: 'lounge', interactPoint: loungePoint, approachPoint: loungePoint.clone(), radius: 2.0, ring: loungeRing, ringMat: loungeRing.material },
    gate: { id: 'gate', kind: 'gate', interactPoint: gatePoint, approachPoint: gatePoint.clone(), radius: 2.2, ring: gateRing, ringMat: gateRing.material, enabled: () => !gateOpen },
    setGateOpen,
    /** Open one lane's flaps for `secs` (another visitor scanned in). Lanes 0–4, left to right; 2 is the visitor's. */
    openLane: (i, secs = 2) => { if (laneT[i] != null) laneT[i] = Math.max(laneT[i], secs); },
    laneCentres: LANES.map(([l, r]) => (l + r) / 2),
    conference: theatre.interactable,
    theatre,
    info: { id: 'info', kind: 'info', interactPoint: infoPoint, approachPoint: infoPoint.clone().add(new THREE.Vector3(0, 0, 0.6)), radius: 1.8, ring: infoRing, ringMat: infoRing.material },
    update(t, dt, playerPos) { ledOn = !!playerPos && playerPos.z < 46 && Math.abs(playerPos.x) < 42; updateDoor(playerPos); updaters.forEach((u) => u(t, dt)); theatre.update(t, dt, playerPos); },
  };
}
