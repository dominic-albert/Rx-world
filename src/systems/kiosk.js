// Badge collection kiosks in the entrance lobby (between the main doors and the welcome gate).
// On show day the visitor scans the QR in the RX Now app at a kiosk, which prints their
// physical badge. The gate only accepts the printed badge, so this is a step of its own.
import * as THREE from 'three';
import { signTexture, ringTexture } from '../world/textures.js';
import { store, completeStep, toast } from '../state/store.js';

// Lobby: doors at z = 30, gate at GATE_Z (16). Two kiosks stand side by side on the left, a few
// metres in front of the gate line (where the left directory board used to be), facing the entrance.
const KRY = 0.3, KC = { x: -7.6, z: 20.6 }, GAP = 0.45;
const ax = Math.cos(KRY), az = -Math.sin(KRY);              // kiosk-local +x in world space
const SPOTS = [-1, 1].map((s) => ({ x: KC.x + ax * GAP * s, z: KC.z + az * GAP * s }));
export const KIOSK_POINT = new THREE.Vector3(KC.x + Math.sin(KRY) * 1.1, 0, KC.z + Math.cos(KRY) * 1.1);

const mat = (c, r = 0.55, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

function buildKiosk({ x, z }, screenTex) {
  const k = new THREE.Group(); k.position.set(x, 0, z); k.rotation.y = KRY; // front faces the entrance
  const navy = mat('#0b1f3a', 0.45), white = mat('#f3f5f9', 0.4), coral = mat('#ff3d6e', 0.5), steel = mat('#3a4150', 0.35, 0.6);
  const add = (geo, m, x, y, zz, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, zz); o.rotation.x = rx; o.castShadow = true; o.receiveShadow = true; k.add(o); return o; };
  add(new THREE.BoxGeometry(0.62, 0.08, 0.5), steel, 0, 0.04, 0);                 // foot
  add(new THREE.BoxGeometry(0.5, 1.05, 0.36), white, 0, 0.6, -0.02);             // body
  add(new THREE.BoxGeometry(0.52, 0.06, 0.38), coral, 0, 0.18, -0.02);           // coral band
  add(new THREE.BoxGeometry(0.56, 0.72, 0.1), navy, 0, 1.42, -0.06, -0.22);      // screen housing, tilted back
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  scr.position.set(0, 1.42, -0.004); scr.rotation.x = -0.22; k.add(scr);
  // QR scanner window under the screen, and the badge printer slot below it.
  add(new THREE.BoxGeometry(0.3, 0.04, 0.16), steel, 0, 1.0, 0.14, 0.35);
  const scanGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false }));
  scanGlow.position.set(0, 1.024, 0.15); scanGlow.rotation.x = -Math.PI / 2 + 0.35; k.add(scanGlow);
  add(new THREE.BoxGeometry(0.34, 0.05, 0.06), mat('#141a26', 0.6), 0, 0.7, 0.16);
  // The printed badge: hidden in the slot, slides out when printing.
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.004, 0.15), mat('#ffffff', 0.5));
  card.position.set(0, 0.7, 0.12); card.visible = false; k.add(card);
  // Header sign above the screen
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshStandardMaterial({ map: signTexture({ w: 620, h: 200, title: 'BADGE KIOSK', sub: 'Scan RX Now · print badge', bg: '#ff3d6e', accent: '#0b1f3a' }), emissive: '#fff', emissiveIntensity: 0.25 }));
  sign.material.emissiveMap = sign.material.map; sign.position.set(0, 1.92, -0.08); k.add(sign);
  return { group: k, card, scanGlow };
}

function screenTexture() {
  const c = document.createElement('canvas'); c.width = 460; c.height = 600;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 600); grd.addColorStop(0, '#13284d'); grd.addColorStop(1, '#0b1f3a');
  g.fillStyle = grd; g.fillRect(0, 0, 460, 600);
  g.fillStyle = '#ff3d6e'; g.font = '800 44px sans-serif'; g.textAlign = 'center'; g.fillText('NEXORA', 175, 90);
  g.fillStyle = '#fff'; g.font = '300 34px sans-serif'; g.fillText('EXPO', 335, 90);
  g.font = '800 40px sans-serif'; g.fillText('Collect your badge', 230, 190);
  g.fillStyle = '#b4c0d3'; g.font = '500 26px sans-serif';
  g.fillText('Open RX Now and hold your', 230, 250); g.fillText('badge QR under the scanner', 230, 286);
  g.strokeStyle = '#ff8fab'; g.lineWidth = 6; g.setLineDash([22, 14]); g.strokeRect(140, 330, 180, 180);
  g.setLineDash([]); g.fillStyle = '#ff3d6e'; g.beginPath(); g.moveTo(230, 560); g.lineTo(200, 525); g.lineTo(260, 525); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function setupKiosk(game) {
  const tex = screenTexture();
  const kiosks = SPOTS.map((p) => buildKiosk(p, tex));
  const parent = game.hall?.group || game.scene;
  kiosks.forEach((k) => parent.add(k.group));
  SPOTS.forEach(({ x, z }) => game.world.addBox(x - 0.36, z - 0.36, x + 0.36, z + 0.36, 'badge-kiosk'));

  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: ringTexture(), color: '#ff8fab', transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(KIOSK_POINT.x, 0.02, KIOSK_POINT.z); ring.renderOrder = 2; parent.add(ring);
  const collected = () => { const j = store.get().journey; return !!(j.badgeCollected || j.entered); };
  game.interaction.items.push({ id: 'kiosk', kind: 'kiosk', interactPoint: KIOSK_POINT, approachPoint: KIOSK_POINT.clone(), radius: 1.5, ring, ringMat: ring.material, enabled: () => !collected() });
  game.interaction.onKiosk = () => {
    if (collected()) return;
    if (!store.get().journey.appSignedIn) { toast('Sign in to Nexora NOW first', 'info'); store.set({ phone: true, phoneView: null, phoneBooth: null }); return; }
    store.set({ kioskScan: true });
  };

  // Printing animation: the visitor faces the nearest kiosk and holds the phone to the scanner,
  // then the badge slides out of the printer slot.
  let active = null, t = 0;
  store.subscribe((s) => {
    if (s.kioskScan && !active) {
      const p = game.player.pos;
      const d = (k) => Math.hypot(k.group.position.x - p.x, k.group.position.z - p.z);
      active = kiosks.reduce((a, b) => (d(b) < d(a) ? b : a));
      game.player.yaw = Math.atan2(active.group.position.x - p.x, active.group.position.z - p.z); game.player.root.rotation.y = game.player.yaw;
      game.player.scan?.(); game.audio.beep?.();
      active.scanGlow.material.color.set('#2fd37a'); active.card.visible = true; active.card.position.z = 0.12; t = 0;
    }
    if (!s.kioskScan && active) { active.scanGlow.material.color.set('#ff3d6e'); active.card.visible = false; active = null; }
  });
  // Putting the badge on: camera swings to a side profile (never the front), then back behind him.
  let donCam = null;
  store.subscribe((s) => {
    if (s.badgeDonning !== true || donCam) return;
    const pl = game.player, rig = game.rig;
    if (!pl.donBadge || rig.firstPerson) { store.set({ badgeDonning: false }); return; }
    donCam = { yaw: rig.yaw, pitch: rig.pitch, dist: rig.dist };
    rig.yaw = pl.yaw + Math.PI - 1.45; rig.pitch = 0.14; rig.dist = 3.0;
    pl.donBadge.start(
      () => { store.set({ badgeDonning: 'worn' }); game.audio.click?.(); },
      () => { rig.yaw = pl.yaw + Math.PI; rig.pitch = donCam.pitch; rig.dist = donCam.dist; donCam = null; store.set({ badgeDonning: false }); },
    );
  });
  const tick = () => {
    requestAnimationFrame(tick);
    if (!active) return;
    t += 1 / 60;
    const u = Math.min(1, Math.max(0, (t - 1.6) / 1.6)); // starts sliding out once the QR is read
    active.card.position.z = 0.12 + u * 0.1;
  };
  tick();
}

// Called by the kiosk overlay once the badge has printed.
export function finishKiosk(name) {
  store.set({ kioskScan: false, badgeDonning: true });   // he picks it up and puts it on (see setupKiosk)
  if (completeStep('badgeCollected')) toast(`Badge printed — welcome, ${name || 'visitor'}! Scan it at the gate`, 'success');
}
