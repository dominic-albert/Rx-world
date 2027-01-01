// Putting on the event badge after it prints at the kiosk (the briefcase stays in the left hand):
//   1. the right hand brings the new badge up in front, head tips down to look at it;
//   2. the arm lifts the lanyard loop up and over the head;
//   3. it comes down onto the chest — the worn badge (src/player/badge.js) appears here;
//   4. a quick straighten of the card on the chest, then the arm drops back to rest.
// Applied after the mixer each frame by aiming arm bones at body-space directions, like phoneProp.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
// Body space: +z forward, +y up, -x is the character's right.
const KEYS = [
  //  time   upper arm (shoulder→elbow)   forearm (elbow→wrist)     head nod   held badge, loop
  { t: 0.0, up: V(-0.2, -0.97, 0.05), fo: V(-0.05, -0.98, 0.15), nod: 0, card: 1, loop: 0 },
  { t: 0.55, up: V(-0.22, -0.9, 0.35), fo: V(0.4, 0.35, 0.85), nod: -0.34, card: 1, loop: 0 },   // looks at the badge
  { t: 1.05, up: V(-0.25, -0.75, 0.6), fo: V(0.25, 0.85, 0.45), nod: -0.12, card: 1, loop: 1 },  // lifting
  { t: 1.55, up: V(-0.4, 0.62, 0.68), fo: V(0.8, 0.5, -0.32), nod: 0.04, card: 1, loop: 1 },    // over the head
  { t: 2.05, up: V(-0.3, -0.55, 0.78), fo: V(0.55, -0.35, 0.75), nod: -0.12, card: 0, loop: 0 }, // down onto the chest
  { t: 2.55, up: V(-0.18, -0.9, 0.4), fo: V(0.62, 0.5, 0.6), nod: -0.28, card: 0, loop: 0 },    // straightens the card
  { t: 3.1, up: V(-0.2, -0.97, 0.05), fo: V(-0.05, -0.98, 0.15), nod: 0, card: 0, loop: 0 },
];
const WORN_AT = 1.85, END = 3.1;
const smooth = (x) => x * x * (3 - 2 * x);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _w = new THREE.Quaternion(), _inv = new THREE.Matrix4();
const RIGHT = new THREE.Vector3(-1, 0, 0);

function buildProps() {
  const card = new THREE.Group();
  const face = document.createElement('canvas'); face.width = 64; face.height = 90;
  const g = face.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 90); g.fillStyle = '#ff3d6e'; g.fillRect(0, 0, 64, 22); g.fillRect(0, 80, 64, 10);
  g.fillStyle = '#0b1f3a'; g.fillRect(8, 30, 36, 5); g.fillRect(8, 40, 26, 4);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x * 7 + y * 3) % 3) g.fillRect(18 + x * 6, 50 + y * 5, 5, 4);
  const tex = new THREE.CanvasTexture(face); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.105, 0.003), [0, 0, 0, 0, 0, 0].map((_, i) => i === 4 || i === 5 ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }) : new THREE.MeshStandardMaterial({ color: '#e9ecf2' })));
  m.castShadow = true; card.add(m);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.005, 6, 40), new THREE.MeshStandardMaterial({ color: '#ff3d6e', roughness: 0.7 }));
  loop.castShadow = true;
  return { card, loop };
}

/** Attach to a rigged player avatar. Returns { start(onWorn, onDone), update(dt, visible), active } or null. */
export function addBadgeDon(playerRoot, avatarRoot) {
  const bone = {};
  avatarRoot.traverse((o) => { if (o.isBone && /^(mixamorig:?)?(RightArm|RightForeArm|RightHand|RightHandMiddle1|Neck|Head)$/i.test(o.name)) bone[o.name.replace(/^mixamorig:?/i, '')] = o; });
  const arm = bone.RightArm, fore = bone.RightForeArm, hand = bone.RightHand;
  if (!arm || !fore || !hand) return null;
  const { card, loop } = buildProps(); card.visible = loop.visible = false;
  playerRoot.add(card, loop);
  let t = -1, onWorn = null, onDone = null, worn = false;

  const aim = (b, child, dir, w) => {
    b.getWorldPosition(_a); child.getWorldPosition(_b);
    _d.subVectors(_b, _a).normalize();
    playerRoot.getWorldQuaternion(_rq);
    _t.copy(dir).applyQuaternion(_rq);
    _q.setFromUnitVectors(_d, _t);
    b.getWorldQuaternion(_w); _w.premultiply(_q);
    b.parent.getWorldQuaternion(_pq); _w.premultiply(_pq.invert());
    b.quaternion.slerp(_w, w); b.updateMatrixWorld(true);
  };
  const nod = (b, ang) => {
    if (!b || !ang) return;
    playerRoot.getWorldQuaternion(_rq);
    _t.copy(RIGHT).applyQuaternion(_rq); _q.setFromAxisAngle(_t, ang);
    b.getWorldQuaternion(_w); _w.premultiply(_q);
    b.parent.getWorldQuaternion(_pq); _w.premultiply(_pq.invert());
    b.quaternion.copy(_w); b.updateMatrixWorld(true);
  };
  const sample = (time) => {
    let i = 0; while (i < KEYS.length - 2 && time > KEYS[i + 1].t) i++;
    const A = KEYS[i], B = KEYS[i + 1], u = smooth(THREE.MathUtils.clamp((time - A.t) / (B.t - A.t), 0, 1));
    _u.copy(A.up).lerp(B.up, u).normalize(); _f.copy(A.fo).lerp(B.fo, u).normalize();
    return { nod: A.nod + (B.nod - A.nod) * u, card: u < 0.5 ? A.card : B.card, loop: A.loop + (B.loop - A.loop) * u };
  };

  return {
    get active() { return t >= 0; },
    start(worn_, done_) { t = 0; worn = false; onWorn = worn_; onDone = done_; },
    update(dt = 1 / 60, visible = true) {
      if (t < 0) return;
      t += dt;
      if (!worn && t >= WORN_AT) { worn = true; onWorn?.(); }
      if (t >= END) { t = -1; card.visible = loop.visible = false; const d = onDone; onDone = null; d?.(); return; }
      const k = sample(t);
      avatarRoot.updateMatrixWorld(true);
      aim(arm, fore, _u, 1); aim(fore, hand, _f, 1);
      nod(bone.Neck, k.nod * 0.5); nod(bone.Head, k.nod * 0.6);
      // Props follow the hand: the card in the palm, the lanyard loop hanging from it (round the head when lifted).
      playerRoot.updateMatrixWorld(true);
      _inv.copy(playerRoot.matrixWorld).invert();
      (bone.RightHandMiddle1 || hand).getWorldPosition(_a).applyMatrix4(_inv);
      hand.getWorldPosition(_b).applyMatrix4(_inv);
      _a.add(_b).multiplyScalar(0.5);
      card.visible = visible && k.card > 0.5;
      card.position.set(_a.x + 0.01, _a.y - 0.02, _a.z + 0.02); card.rotation.set(-0.35, 0.5, 0);
      loop.visible = visible && k.loop > 0.05;
      if (loop.visible) {
        // Hanging loop: centre below the hand, drawn towards the head as the arm goes up.
        const head = (bone.Head || hand).getWorldPosition(_b).applyMatrix4(_inv);
        const over = THREE.MathUtils.clamp((_a.y - head.y) / 0.25, 0, 1);
        loop.position.set(_a.x + (head.x - _a.x) * over, _a.y - 0.14 + over * 0.02, _a.z + (head.z - _a.z) * over * 0.9);
        loop.rotation.set(Math.PI / 2 - (1 - over) * 1.2, 0, 0.2);
        loop.scale.set(1, 1 + (1 - over) * 0.2, 1);
      }
    },
  };
}
