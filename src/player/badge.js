// Event badges for every rigged character (the player and all NPC models).
// Standalone: it watches the scene for rigged people and fits each one with a lanyard and
// a badge card, parented to the upper-chest bone so it moves with the body. The lanyard is
// shaped to the character's own chest (measured from the skinned mesh), so it sits on the
// clothing instead of floating or cutting through it. Lanyard colour shows the role:
// visitor = RX coral, exhibitor = blue, venue staff = amber.
// The player gets his badge on exhibition day — it stays hidden at home during registration.
import * as THREE from 'three';
import { store } from '../state/store.js';

const ROLES = {
  visitor: { color: '#ff3d6e', label: 'VISITOR' },
  exhibitor: { color: '#2f6bff', label: 'EXHIBITOR' },
  staff: { color: '#f2b705', label: 'STAFF' },
};
const roleFromLanyard = (hex) => (/2f6bff/i.test(hex || '') ? 'exhibitor' : /f2b705/i.test(hex || '') ? 'staff' : 'visitor');

const done = new WeakSet();       // skeletons already badged
const badges = [];                // { group, home }  home: hide while at home / on the title screen
const mats = {};
const V = () => new THREE.Vector3();

function cardTexture(role) {
  const { color, label } = ROLES[role];
  const c = document.createElement('canvas'); c.width = 256; c.height = 360;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 360);
  g.fillStyle = color; g.fillRect(0, 0, 256, 92);
  g.fillStyle = '#fff'; g.font = '800 30px Nunito, Arial, sans-serif'; g.fillText('NEXORA', 20, 50);
  g.font = '700 17px Nunito, Arial, sans-serif'; g.fillText('EXPO 2026', 156, 49);
  g.font = '600 14px Nunito, Arial, sans-serif'; g.globalAlpha = 0.9; g.fillText('Innovation Hall A · 20–22 Oct', 20, 76); g.globalAlpha = 1;
  g.fillStyle = '#0b1f3a'; g.fillRect(20, 112, 150, 16); g.fillStyle = '#9aa6b8'; g.fillRect(20, 138, 110, 11);
  // QR-style code
  let s = role.length * 977 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const q = 9, ox = 64, oy = 166, n = 14;
  g.fillStyle = '#0b1f3a';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (rnd() < 0.5) g.fillRect(ox + x * q, oy + y * q, q, q);
  for (const [fx, fy] of [[0, 0], [n - 4, 0], [0, n - 4]]) { g.fillRect(ox + fx * q, oy + fy * q, q * 4, q * 4); g.fillStyle = '#fff'; g.fillRect(ox + fx * q + q * 0.7, oy + fy * q + q * 0.7, q * 2.6, q * 2.6); g.fillStyle = '#0b1f3a'; g.fillRect(ox + fx * q + q * 1.3, oy + fy * q + q * 1.3, q * 1.4, q * 1.4); }
  g.fillStyle = color; g.fillRect(0, 322, 256, 38);
  g.fillStyle = '#fff'; g.font = '800 22px Nunito, Arial, sans-serif'; g.textAlign = 'center'; g.fillText(label, 128, 349);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function materials(role) {
  if (mats[role]) return mats[role];
  return (mats[role] = {
    strap: new THREE.MeshStandardMaterial({ color: ROLES[role].color, roughness: 0.75 }),
    face: new THREE.MeshStandardMaterial({ map: cardTexture(role), roughness: 0.45 }),
    sleeve: new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.2, metalness: 0, transparent: true, opacity: 0.55 }),
    clip: new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: 0.4, metalness: 0.6 }),
  });
}

const bone = (sk, re) => sk.bones.find((b) => re.test(b.name));

// Everything is worked out in the model's rest (bind) pose, in its own mesh units, then the
// badge is parented to the upper-chest bone with the matching rest-pose offset — so it stays
// on the chest exactly, whatever pose or animation the character is in.
const restCache = new WeakMap();
function restFit(mesh, B) {
  const key = mesh.geometry; if (restCache.has(key)) return restCache.get(key);
  const sk = mesh.skeleton;
  const rest = (b) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[sk.bones.indexOf(b)].clone().invert());
  const neck = rest(B.neck), hips = rest(B.hips);
  const U = neck.distanceTo(hips) / 0.52;                    // mesh units per metre (adult torso ≈ 0.52 m)
  const up = neck.clone().sub(hips).normalize();
  const side = rest(B.la).sub(rest(B.ra)); side.addScaledVector(up, -side.dot(up)).normalize();
  const fwd = new THREE.Vector3().crossVectors(side, up).normalize();
  if (B.hf && B.head && rest(B.hf).sub(rest(B.head)).dot(fwd) < 0) { fwd.negate(); side.negate(); }
  const pos = mesh.geometry.attributes.position, N = pos.count, step = Math.max(1, Math.floor(N / 15000));
  const pts = [], v = new THREE.Vector3();
  for (let i = 0; i < N; i += step) {
    v.fromBufferAttribute(pos, i).sub(neck).divideScalar(U);
    const h = v.dot(up); if (h > 0.08 || h < -0.38) continue;
    pts.push([v.dot(side), h, v.dot(fwd)]);
  }
  const fit = { neck, up, side, fwd, U, pts };
  restCache.set(key, fit);
  return fit;
}

function badgeFor(mesh, role, home) {
  const sk = mesh.skeleton;
  const B = {
    chest: bone(sk, /^spine0?2$/i) || bone(sk, /^spine0?1$/i), neck: bone(sk, /^neck$/i), hips: bone(sk, /^hips$/i),
    la: bone(sk, /^leftarm$/i), ra: bone(sk, /^rightarm$/i), head: bone(sk, /^head$/i), hf: bone(sk, /^headfront$/i),
  };
  if (!B.chest || !B.neck || !B.hips || !B.la || !B.ra) return false;
  const { neck, up, side, fwd, U, pts } = restFit(mesh, B);

  // Frontmost surface depth (metres, relative to the neck) at lateral x / height h.
  const front = (x, h, r = 0.022) => { let m = -Infinity; for (const p of pts) if (Math.abs(p[0] - x) < r && Math.abs(p[1] - h) < r && p[2] > m) m = p[2]; return m; };
  const cardH = -0.215;
  let zc = Math.max(front(0, cardH, 0.035), front(0, cardH + 0.045, 0.03));
  if (!isFinite(zc)) zc = 0.12;
  const cardZ = zc + 0.014, clipH = cardH + 0.06;
  const at = (x, h, z) => new THREE.Vector3(x, h - cardH, z - cardZ);  // badge-local metres (origin = card centre)

  // Lanyard: card clip → up over the chest → round the collar → behind the neck → back down.
  const sideOf = (s) => {
    const one = [];
    for (const [x, h] of [[0.012, clipH + 0.005], [0.03, (clipH - 0.07) / 2], [0.052, -0.075], [0.064, -0.03]]) {
      const z = front(s * x, h);
      one.push(at(s * x, h, (isFinite(z) ? z : cardZ) + 0.005));
    }
    one.push(at(s * 0.062, 0.005, -0.005), at(s * 0.035, 0.02, -0.05));
    return one;
  };
  const path = new THREE.CatmullRomCurve3([...sideOf(1), ...sideOf(-1).reverse()]);

  const m = materials(role);
  const group = new THREE.Group(); group.name = 'event-badge';
  group.userData.fit = { samples: pts.length, chestDepth: +zc.toFixed(3) };
  const strap = new THREE.Mesh(new THREE.TubeGeometry(path, 56, 0.0036, 5, false), m.strap);
  strap.scale.set(1, 1, 0.6);
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.108, 0.004), m.sleeve);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.098), m.face); card.position.z = 0.0022;
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.006), m.clip); clip.position.set(0, 0.06, 0.001);
  group.add(strap, sleeve, card, clip);
  group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

  // Rest-pose placement (mesh units), then into the chest bone's local space.
  const centre = neck.clone().addScaledVector(up, cardH * U).addScaledVector(fwd, cardZ * U);
  const restM = new THREE.Matrix4().makeBasis(side, up, fwd).scale(new THREE.Vector3(U, U, U)).setPosition(centre);
  const local = sk.boneInverses[sk.bones.indexOf(B.chest)].clone().multiply(restM);
  local.decompose(group.position, group.quaternion, group.scale);
  B.chest.add(group);
  badges.push({ group, home });
  return true;
}

function roleOf(mesh, game) {
  for (let o = mesh; o; o = o.parent) {
    if (o === game.player?.root) return { role: 'visitor', home: true };
    const person = o.userData?.person;
    if (person) return { role: roleFromLanyard(person.look?.lanyard), home: false };
  }
  return { role: 'visitor', home: true }; // e.g. the player's model at the home desk
}

export function startBadges(game) {
  const queue = [];
  const scan = () => {
    game.scene.traverse((o) => {
      if (!o.isSkinnedMesh || !o.skeleton || done.has(o.skeleton)) return;
      if (!o.skeleton.bones.some((b) => /^spine0?2$/i.test(b.name))) return; // only the rigged models
      done.add(o.skeleton); queue.push(o);
    });
  };
  const work = () => {
    for (let i = 0; i < 3 && queue.length; i++) {
      const mesh = queue.shift();
      try { const { role, home } = roleOf(mesh, game); badgeFor(mesh, role, home); }
      catch (e) { console.warn('[badge] could not fit a badge', e); }
    }
    // The player only wears a badge once it has been printed at the lobby kiosk.
    const st = store.get(), j = st.journey;
    const noBadge = ['title', 'intro'].includes(st.phase) || !(j.badgeCollected || j.entered);
    const donning = st.badgeDonning === true;   // still in his hand: not on the chest yet
    for (const b of badges) b.group.visible = !b.group.userData.off && !(b.home && (noBadge || donning));
  };
  setInterval(scan, 1500); scan();
  setInterval(work, 250);
  return { count: () => badges.length };
}
