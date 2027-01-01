// Exhibitor booth: raised platform, branded walls, hanging sign, screen, counter with QR stand,
// category-specific product displays and a staff member. Local +Z is the open (aisle) side.
import * as THREE from 'three';
import { boothWallTexture, boothScreen, carpetTexture, qrTexture, signTexture, shade, ringTexture, poolTexture } from './textures.js';
import { qrPayload } from '../data/booths.js';
import { createPerson } from './ModelPeople.js';
import { castPerson, seeded } from './people.js';

const white = new THREE.MeshStandardMaterial({ color: '#f4f5f7', roughness: 0.35 });
const graphite = new THREE.MeshStandardMaterial({ color: '#25282e', roughness: 0.5, metalness: 0.3 });
const chrome = new THREE.MeshStandardMaterial({ color: '#d9dde3', roughness: 0.15, metalness: 0.9 });
const glass = new THREE.MeshPhysicalMaterial({ color: '#dff3ff', roughness: 0.05, metalness: 0, transmission: 0.9, transparent: true, opacity: 0.25, depthWrite: false });
let ringTex, poolTex, beamTex;

function box(w, h, d, m, x = 0, y = 0, z = 0, o = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = o.cast ?? true; mesh.receiveShadow = true;
  if (o.collider) mesh.userData.collider = true;
  if (o.blocker) mesh.userData.blocker = true;
  return mesh;
}

export function createBooth(b) {
  const [W, D] = b.size;
  const group = new THREE.Group();
  group.name = 'booth:' + b.id;
  const brand = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.45 });
  const brandDark = new THREE.MeshStandardMaterial({ color: shade(b.color, -0.5), roughness: 0.6 });
  const updaters = [];

  // Platform
  const plat = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, D), new THREE.MeshStandardMaterial({ map: carpetTexture(shade(b.color, -0.72), [W / 2, D / 2]), roughness: 0.95 }));
  plat.position.y = 0.06; plat.receiveShadow = true; group.add(plat);
  const edge = box(W + 0.04, 0.03, D + 0.04, brand, 0, 0.1, 0, { cast: false }); group.add(edge);

  // Back wall with graphic, side wall
  const wallH = 4.2;
  const back = box(W, wallH, 0.25, white, 0, 0.12, -D / 2 + 0.125, { collider: true, blocker: true }); group.add(back);
  const gfx = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, (W - 0.6) / 2), new THREE.MeshStandardMaterial({ map: boothWallTexture(b), roughness: 0.6 }));
  gfx.position.set(0, 0.12 + wallH - (W - 0.6) / 4 - 0.25, -D / 2 + 0.26); group.add(gfx);
  // Exterior face of the back wall also carries branding (visible from the rear aisle).
  const rear = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, (W - 1) / 4), new THREE.MeshStandardMaterial({ map: signTexture({ title: b.name, sub: `${b.category} · Booth ${b.code}`, bg: '#ffffff', fg: '#16202c', accent: b.color, mark: b.mark, markColor: b.color }), roughness: 0.6 }));
  rear.rotation.y = Math.PI; rear.position.set(0, 2.6, -D / 2 - 0.01); group.add(rear);
  const sideD = D * 0.55;
  const side = box(0.25, wallH * 0.85, sideD, white, -W / 2 + 0.125, 0.12, -D / 2 + sideD / 2, { collider: true, blocker: true }); group.add(side);
  const sideStripe = box(0.27, 0.4, sideD, brand, -W / 2 + 0.125, 0.12 + wallH * 0.85 - 0.4, -D / 2 + sideD / 2, { cast: false }); group.add(sideStripe);
  const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(sideD - 0.4, (sideD - 0.4) / 4), new THREE.MeshStandardMaterial({ map: signTexture({ title: b.name, sub: b.category, bg: '#ffffff', fg: '#16202c', accent: b.color, mark: b.mark, markColor: b.color }), roughness: 0.6 }));
  sideSign.rotation.y = Math.PI / 2; sideSign.position.set(-W / 2 + 0.26, 2.1, -D / 2 + sideD / 2); group.add(sideSign);

  // Backlit LED header along the top of the back wall.
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.1, 0.04), new THREE.MeshBasicMaterial({ color: b.accent, toneMapped: false }));
  ledStrip.position.set(0, 0.12 + wallH - 0.12, -D / 2 + 0.27); group.add(ledStrip);

  // Light truss along back wall top with spot fixtures
  const truss = box(W, 0.18, 0.18, graphite, 0, 4.6, -D / 2 + 1.2, { cast: false }); group.add(truss);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.28, 10), graphite);
    s.position.set(-W / 2 + W * (i + 0.5) / 4, 4.45, -D / 2 + 1.25); s.rotation.x = 0.6; group.add(s);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshBasicMaterial({ color: '#fff6e0' }));
    lens.position.set(s.position.x, 4.33, -D / 2 + 1.33); lens.rotation.x = Math.PI / 2 + 0.6; lens.rotation.x = 0.6 + Math.PI / 2; group.add(lens);
  }
  [-W / 2 + 0.3, W / 2 - 0.3].forEach((x) => group.add(box(0.12, 4.6, 0.12, graphite, x, 0, -D / 2 + 1.2, { cast: false })));
  const light = new THREE.PointLight('#fff1dc', 40, 13, 1.8);
  light.position.set(0, 4.2, 0); group.add(light);

  // What the four truss spots actually throw: a soft beam through the air and a pool on the
  // stand. Real spotlights would be four more lights per booth, twenty-four across the hall;
  // these are additive geometry, two draw calls a booth, and they are what sells the lighting rig.
  const TILT = 0.6, DROP = 4.33, REACH = DROP * Math.tan(TILT);
  const beamLen = Math.hypot(DROP, REACH);
  poolTex ||= poolTexture(0.62);
  beamTex ||= poolTexture(0.5);
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: '#fff0d2', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beamGeo = new THREE.ConeGeometry(0.95, beamLen, 14, 1, true);
  beamGeo.translate(0, -beamLen / 2, 0);                 // apex at the fixture, opening downward
  const spotX = [0, 1, 2, 3].map((i) => -W / 2 + W * (i + 0.5) / 4);
  const beams = new THREE.InstancedMesh(beamGeo, beamMat, 4);
  beams.renderOrder = 3;
  spotX.forEach((x, i) => beams.setMatrixAt(i, new THREE.Matrix4().compose(
    new THREE.Vector3(x, 4.33, -D / 2 + 1.33),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-TILT, 0, 0)),
    new THREE.Vector3(1, 1, 1))));
  group.add(beams);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: '#fff0d2', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), poolMat, 4);
  pools.renderOrder = 2;
  spotX.forEach((x, i) => pools.setMatrixAt(i, new THREE.Matrix4().compose(
    new THREE.Vector3(x, 0.135, -D / 2 + 1.33 + REACH),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
    new THREE.Vector3(4.6, 4.6, 1))));
  group.add(pools);

  // Hanging brand sign (four-sided)
  const signMat = new THREE.MeshStandardMaterial({ map: signTexture({ w: 1024, h: 256, title: b.name, bg: [shade(b.color, -0.35), b.color], accent: b.accent, mark: b.mark, markColor: '#fff' }), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.12 });
  signMat.emissiveMap = signMat.map;
  const hang = new THREE.Group(); hang.position.set(0, 8.2, 0);
  const cube = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 1.4, W * 0.62), [signMat, signMat, brandDark, brandDark, signMat, signMat]);
  hang.add(cube);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 5.2), chrome);
    cable.position.set(x * W * 0.28, 3.3, z * W * 0.28); hang.add(cable);
  }
  group.add(hang);
  updaters.push((t) => { hang.rotation.y = Math.sin(t * 0.15) * 0.08; });

  // Screen on back wall
  const scr = boothScreen(b);
  const frame = box(3.4, 1.98, 0.08, graphite, W * 0.22, 1.25, -D / 2 + 0.3, { cast: false }); group.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 1.83), new THREE.MeshBasicMaterial({ map: scr.texture, toneMapped: false }));
  screen.position.set(W * 0.22, 1.25 + 0.99, -D / 2 + 0.35); group.add(screen);
  let acc = 0;
  updaters.push((t, dt, near) => { acc += dt; if (acc > (near ? 0.08 : 0.5)) { acc = 0; scr.update(t); } });
  scr.update(0);

  // Self-service touchscreen kiosk at the front corner (shows the booth's live screen content).
  const kiosk = new THREE.Group(); kiosk.position.set(-W / 2 + 0.8, 0.12, D / 2 - 0.8); kiosk.rotation.y = 0.45; group.add(kiosk);
  kiosk.add(box(0.5, 0.08, 0.4, graphite, 0, 0, 0));
  kiosk.add(box(0.14, 1.0, 0.12, white, 0, 0.08, -0.02, { collider: true }));
  const kHead = new THREE.Group(); kHead.position.set(0, 1.18, 0.02); kHead.rotation.x = -0.5; kiosk.add(kHead);
  kHead.add(box(0.62, 0.42, 0.05, graphite, 0, -0.21, 0, { cast: false }));
  const kScr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.34), new THREE.MeshBasicMaterial({ map: scr.texture, toneMapped: false })); kScr.position.set(0, 0, 0.027); kHead.add(kScr);
  const kGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.03), new THREE.MeshBasicMaterial({ color: b.accent, toneMapped: false })); kGlow.position.set(0, 0.09, 0.07); kiosk.add(kGlow);

  // Counter with brand front + QR stand
  const cz = D / 2 - 2.4, cx = -W * 0.18;
  const counter = new THREE.Group(); counter.position.set(cx, 0.12, cz); group.add(counter);
  const cBody = box(2.8, 1.0, 0.8, white, 0, 0, 0, { collider: true }); counter.add(cBody);
  const cTop = box(3.0, 0.06, 0.95, graphite, 0, 1.0, 0); counter.add(cTop);
  const cFront = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.8), new THREE.MeshStandardMaterial({ map: signTexture({ w: 1024, h: 300, title: b.name, sub: 'Welcome · Ask us for a demo', bg: b.color, accent: '#ffffff', mark: b.mark, markColor: '#fff' }), roughness: 0.5 }));
  cFront.position.set(0, 0.5, 0.405); counter.add(cFront);
  const qr = qrTexture(qrPayload(b), { label: 'COLLEQT · RX NOW' });
  const stand = box(0.36, 0.04, 0.3, graphite, 0.9, 1.06, 0.15, { cast: false }); counter.add(stand);
  const qrBoard = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42 * qr.aspect), new THREE.MeshBasicMaterial({ map: qr.texture }));
  qrBoard.position.set(0.9, 1.33, 0.2); qrBoard.rotation.x = -0.35; counter.add(qrBoard);
  const qrBack = box(0.46, 0.5, 0.02, graphite, 0.9, 1.08, 0.18, { cast: false }); qrBack.rotation.x = -0.35; counter.add(qrBack);
  // Small tablet on the counter
  const tab = box(0.32, 0.02, 0.22, graphite, -0.7, 1.06, 0.05, { cast: false }); tab.rotation.x = -0.3; counter.add(tab);

  // Staff member behind counter
  // Exhibitor staff: one behind the counter (waves you over as you approach, then talks you
  // through the product) and one demonstrating to a visitor beside the display.
  const rs = seeded(b.code.split('').reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7) % 2147483646 + 1);
  const staff = createPerson(castPerson(rs, { role: 'exhibitor', brand: b.color }));
  staff.root.position.set(cx + 0.3, 0.12, cz - 0.9); group.add(staff.root);
  let nearT = 0;
  updaters.push((t, dt, near) => {
    nearT = near ? nearT + dt : 0;
    const wave = near && nearT < 2.2 ? Math.min(1, nearT * 3, (2.2 - nearT) * 3) : 0;
    staff.update(dt, 0, { talk: near && nearT >= 2.2, wave, act: near ? undefined : 'clasp' });
  });
  const demoer = createPerson(castPerson(rs, { role: 'exhibitor', brand: b.color }));
  const guestLook = castPerson(rs); if (guestLook.prop === 'phone') guestLook.prop = null;
  const guest = createPerson(guestLook);
  demoer.root.position.set(W * 0.3 - 0.9, 0.12, D * 0.15 + 1.1); demoer.root.rotation.y = 0.9;
  guest.root.position.set(W * 0.3 - 0.1, 0.12, D * 0.15 + 1.75); guest.root.rotation.y = -2.3;
  group.add(demoer.root, guest.root);
  const pc = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
  pc.position.set(W * 0.3 - 0.5, 0.5, D * 0.15 + 1.45); pc.rotation.y = 0.6; pc.userData.collider = true; group.add(pc);
  let turnT = 0;
  updaters.push((t, dt, near, dist) => {
    if (dist > 30) return;
    turnT += dt;
    const demoTalks = (turnT % 11) < 7.5;
    demoer.update(dt, 0, { talk: demoTalks, listen: !demoTalks });
    guest.update(dt, 0, { talk: !demoTalks, listen: demoTalks });
  });

  // Product displays
  const displays = new THREE.Group(); group.add(displays);
  buildDisplays(b, displays, W, D, brand, updaters);

  // Seating corner
  const tbl = new THREE.Group(); tbl.position.set(-W / 2 + 1.6, 0.12, -D / 2 + 1.8);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 20), white); top.position.y = 0.74; top.castShadow = true; tbl.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.2, 0.74, 10), graphite); leg.position.y = 0.37; tbl.add(leg);
  for (const a of [0.6, 2.6]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 14), brand); st.position.set(Math.cos(a) * 0.85, 0.22, Math.sin(a) * 0.85); st.castShadow = true; tbl.add(st);
  }
  const tblCol = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 2.2), new THREE.MeshBasicMaterial({ visible: false }));
  tblCol.position.y = 0.4; tblCol.userData.collider = true; tbl.add(tblCol);
  group.add(tbl);
  const plant = new THREE.Group(); plant.position.set(W / 2 - 0.6, 0.12, -D / 2 + 0.7);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.6, 14), graphite); pot.position.y = 0.3; pot.userData.collider = true; plant.add(pot);
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: '#3d7a3a', roughness: 0.9, flatShading: true }));
  leaves.position.y = 1.15; leaves.scale.set(1, 1.3, 1); leaves.castShadow = true; plant.add(leaves);
  group.add(plant);

  // Booth number post at front corner
  const post = new THREE.Group(); post.position.set(W / 2 - 0.4, 0, D / 2 - 0.3);
  post.add(box(0.08, 2.4, 0.08, chrome, 0, 0, 0, { cast: false }));
  const num = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.06), [graphite, graphite, graphite, graphite,
    new THREE.MeshBasicMaterial({ map: signTexture({ w: 256, h: 140, title: b.code, bg: '#0b1f3a', accent: b.color, titleSize: 70 }) }),
    new THREE.MeshBasicMaterial({ map: signTexture({ w: 256, h: 140, title: b.code, bg: '#0b1f3a', accent: b.color, titleSize: 70 }) })]);
  num.position.y = 2.6; num.rotation.y = Math.PI / 4; post.add(num);
  group.add(post);

  // Interaction ring in front of the counter
  ringTex ||= ringTexture();
  const ringMat = new THREE.MeshBasicMaterial({ map: ringTex, color: b.accent, transparent: true, opacity: 0.5, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2;
  const R = 2.0;
  ring.scale.setScalar(R * 2);
  ring.position.set(cx, 0.14, cz + 1.6);
  group.add(ring);

  // Visited marker floating over the hanging sign
  const tick = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.09, 8, 24), new THREE.MeshBasicMaterial({ color: '#2fd37a' }));
  tick.position.set(0, 9.8, 0); tick.visible = false; group.add(tick);
  updaters.push((t) => { tick.rotation.y = t * 1.5; });

  // Position + face the central aisle.
  group.position.set(b.pos[0], 0, b.pos[1]);
  group.rotation.y = b.pos[0] < 0 ? Math.PI / 2 : -Math.PI / 2;
  group.updateMatrixWorld(true);

  const interactPoint = ring.getWorldPosition(new THREE.Vector3());
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion);
  const approachPoint = interactPoint.clone().addScaledVector(facing, 0.5);

  return {
    id: b.id, data: b, group, ring, ringMat, radius: R, interactPoint, approachPoint, tick,
    platformBounds: new THREE.Box3().setFromObject(plat),
    update(t, dt, near, dist = 0) { updaters.forEach((u) => u(t, dt, near, dist)); },
  };
}

function plinth(parent, x, z, h = 0.9, w = 0.8) {
  const p = box(w, h, w, white, x, 0.12, z, { collider: true }); parent.add(p);
  return h + 0.12;
}

function buildDisplays(b, g, W, D, brand, updaters) {
  const std = (c, r = 0.4, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const spots = [[W * 0.3, D * 0.15], [W * 0.05, -D * 0.12], [W * 0.38, -D * 0.2]];
  switch (b.display) {
    case 'screens': {
      // Tall holographic shelf units
      spots.forEach(([x, z], i) => {
        const unit = new THREE.Group(); unit.position.set(x, 0.12, z); g.add(unit);
        unit.add(box(1.1, 1.9, 0.5, std('#1b1e24', 0.3, 0.5), 0, 0, 0, { collider: true }));
        for (let s = 0; s < 3; s++) {
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.03, 0.45), std('#ffffff', 0.2)); shelf.position.set(0, 0.45 + s * 0.5, 0.05); unit.add(shelf);
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.05), new THREE.MeshBasicMaterial({ color: b.accent, toneMapped: false })); glow.position.set(0, 0.42 + s * 0.5, 0.28); unit.add(glow);
          for (let k = 0; k < 4; k++) { const prod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), std(['#f2f2f2', b.color, '#ffd166', '#ef476f'][(k + s + i) % 4], 0.4)); prod.position.set(-0.36 + k * 0.24, 0.6 + s * 0.5, 0.05); unit.add(prod); }
        }
        const holo = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: b.accent, wireframe: true, toneMapped: false }));
        holo.position.set(0, 2.25, 0); unit.add(holo);
        updaters.push((t) => { holo.rotation.y = t * 1.2 + i; holo.position.y = 2.25 + Math.sin(t * 2 + i) * 0.06; });
      });
      break;
    }
    case 'robotics': {
      // AMR robot driving a loop + robot arm on plinth
      const amr = new THREE.Group(); g.add(amr);
      amr.add(box(0.9, 0.35, 0.65, std('#f3f3f3', 0.3), 0, 0.05, 0));
      amr.add(box(0.92, 0.06, 0.67, brand, 0, 0.3, 0));
      const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), std('#111', 0.3)); lidar.position.y = 0.45; amr.add(lidar);
      const tote = box(0.6, 0.3, 0.45, std('#3a6ea5'), 0, 0.4, 0); amr.add(tote);
      const cx = W * 0.25, cz = -D * 0.02;
      updaters.push((t) => { const a = t * 0.5; amr.position.set(cx + Math.cos(a) * 1.4, 0.12, cz + Math.sin(a) * 1.0); amr.rotation.y = -a; lidar.rotation.y = t * 8; });
      const pz = -D * 0.25, px = W * 0.05;
      const top = plinth(g, px, pz, 0.7, 1.0);
      const arm = new THREE.Group(); arm.position.set(px, top, pz); g.add(arm);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 16), std('#2b2f36', 0.4, 0.5)); base.position.y = 0.1; arm.add(base);
      const j1 = new THREE.Group(); j1.position.y = 0.2; arm.add(j1);
      const seg = (len) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, len, 4, 10), std(b.color, 0.35, 0.2)); m.position.y = len / 2; m.castShadow = true; return m; };
      const j2 = new THREE.Group(); j1.add(j2); j2.add(seg(0.6));
      const j3 = new THREE.Group(); j3.position.y = 0.6; j2.add(j3); j3.add(seg(0.5));
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), std('#222')); grip.position.y = 0.55; j3.add(grip);
      const pkg = box(0.25, 0.2, 0.25, std('#c8a06a', 0.8), 0.45, 0, 0); arm.add(pkg);
      updaters.push((t) => { j1.rotation.y = Math.sin(t * 0.7) * 1.2; j2.rotation.z = 0.5 + Math.sin(t * 1.1) * 0.35; j3.rotation.z = 0.9 + Math.sin(t * 1.3 + 1) * 0.4; });
      break;
    }
    case 'packaging': {
      spots.forEach(([x, z], i) => {
        const top = plinth(g, x, z, 0.6 + i * 0.15, 1.0);
        const kraft = std('#c9a273', 0.9);
        for (let k = 0; k < 3 + i; k++) {
          const s = 0.42 - k * 0.04;
          const bx = box(s, s * 0.7, s, k % 2 ? kraft : std('#e8dcc8', 0.9), (k % 2) * 0.08 - 0.04, top + k * s * 0.68, 0); bx.rotation.y = k * 0.3; g.add(bx);
          bx.position.x += x; bx.position.z = z;
        }
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), std(b.color, 0.6)); leaf.scale.set(1, 0.3, 2); leaf.position.set(x + 0.3, top + 0.05, z + 0.3); g.add(leaf);
      });
      const film = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.9, 24), new THREE.MeshPhysicalMaterial({ color: '#b6f0cf', roughness: 0.15, transmission: 0.6, transparent: true, opacity: 0.8 }));
      film.rotation.z = Math.PI / 2; film.position.set(W * 0.3, 1.2, D * 0.15); g.add(film);
      updaters.push((t) => { film.rotation.x = t * 0.6; });
      break;
    }
    case 'beauty': {
      spots.forEach(([x, z], i) => {
        const top = plinth(g, x, z, 1.0, 0.7);
        const dome = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.5, 0.66), glass); dome.position.set(x, top + 0.25, z); g.add(dome);
        for (let k = 0; k < 3; k++) {
          const bottle = new THREE.Group(); bottle.position.set(x - 0.18 + k * 0.18, top, z);
          const bod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2 + k * 0.04, 16), std(k === 1 ? b.color : '#f7e8ef', 0.15, 0.1)); bod.position.y = 0.11 + k * 0.02; bod.castShadow = true; bottle.add(bod);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.07, 10), chrome); cap.position.y = 0.26 + k * 0.04; bottle.add(cap);
          g.add(bottle);
        }
      });
      const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.02, metalness: 1 }));
      mirror.position.set(-W * 0.02, 2.0, -D / 2 + 0.27); g.add(mirror);
      const mRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 40), new THREE.MeshBasicMaterial({ color: b.accent, toneMapped: false })); mRing.position.copy(mirror.position); g.add(mRing);
      break;
    }
    case 'food': {
      spots.forEach(([x, z], i) => {
        const top = plinth(g, x, z, 0.8, 0.9);
        for (let k = 0; k < 5; k++) {
          const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.32, 12), new THREE.MeshPhysicalMaterial({ color: '#6b7f1a', roughness: 0.1, transmission: 0.4, transparent: true, opacity: 0.9 }));
          bottle.position.set(x - 0.3 + k * 0.15, top + 0.16, z - 0.15); bottle.castShadow = true; g.add(bottle);
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.1, 8), std('#e0a400', 0.4, 0.6)); neck.position.set(bottle.position.x, top + 0.37, z - 0.15); g.add(neck);
        }
        const crate = box(0.6, 0.18, 0.3, std('#9a6b3c', 0.9), x, top, z + 0.2); g.add(crate);
        for (let k = 0; k < 6; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), std(k % 2 ? '#d6452b' : '#f0b429', 0.6)); f.position.set(x - 0.22 + k * 0.09, top + 0.22, z + 0.2); g.add(f); }
      });
      // Tasting table
      const tt = box(1.8, 0.9, 0.7, std('#7b5434', 0.7), W * 0.06, 0.12, D * 0.22, { collider: true }); g.add(tt);
      break;
    }
    case 'mobility': {
      const bike = (x, z, rot) => {
        const bk = new THREE.Group(); bk.position.set(x, 0.12, z); bk.rotation.y = rot; g.add(bk);
        const tire = std('#15171a', 0.8);
        [-0.55, 0.55].forEach((wx) => { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 8, 28), tire); w.position.set(wx, 0.37, 0); w.castShadow = true; bk.add(w);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), chrome); hub.rotation.x = Math.PI / 2; hub.position.copy(w.position); bk.add(hub); });
        const frameM = std(b.color, 0.3, 0.6);
        const tube = (x1, y1, x2, y2) => { const len = Math.hypot(x2 - x1, y2 - y1); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 8), frameM); m.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0); m.rotation.z = Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2; m.castShadow = true; bk.add(m); };
        tube(-0.55, 0.37, -0.1, 0.4); tube(-0.1, 0.4, 0.4, 0.82); tube(-0.15, 0.85, 0.4, 0.82); tube(-0.1, 0.4, -0.15, 0.85); tube(0.55, 0.37, 0.4, 0.82); tube(-0.55, 0.37, -0.15, 0.85);
        const batt = box(0.4, 0.12, 0.1, std('#1c1f24', 0.4), 0.12, 0.52, 0); batt.rotation.z = 0.7; bk.add(batt);
        const seat = box(0.22, 0.05, 0.1, std('#111', 0.6), -0.17, 0.88, 0); bk.add(seat);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), std('#111')); bar.rotation.x = Math.PI / 2; bar.position.set(0.4, 0.95, 0); bk.add(bar);
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 0.6), new THREE.MeshBasicMaterial({ visible: false })); col.position.y = 0.5; col.userData.collider = true; bk.add(col);
        return bk;
      };
      const turntable = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 40), std('#e9ecef', 0.2, 0.3)); turntable.position.set(W * 0.22, 0.17, -D * 0.05); turntable.receiveShadow = true; g.add(turntable);
      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.025, 6, 60), new THREE.MeshBasicMaterial({ color: b.accent, toneMapped: false })); glowRing.rotation.x = Math.PI / 2; glowRing.position.set(W * 0.22, 0.22, -D * 0.05); g.add(glowRing);
      const hero = bike(0, 0, 0); hero.position.set(W * 0.22, 0.22, -D * 0.05);
      const heroCol = hero.children.find((c) => c.userData.collider); heroCol.userData.collider = false;
      const ttCol = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 2.2), new THREE.MeshBasicMaterial({ visible: false })); ttCol.position.set(W * 0.22, 0.5, -D * 0.05); ttCol.userData.collider = true; g.add(ttCol);
      updaters.push((t) => { hero.rotation.y = t * 0.35; });
      bike(-W * 0.05, -D * 0.33, 0.2);
      // Charging dock
      const dock = box(0.35, 1.5, 0.35, std('#f5f7f8', 0.3), W * 0.42, 0.12, -D * 0.33, { collider: true }); g.add(dock);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.5), new THREE.MeshBasicMaterial({ color: b.accent, toneMapped: false })); led.position.set(W * 0.42, 1.1, -D * 0.33 + 0.18); g.add(led);
      break;
    }
  }
}
