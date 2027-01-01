// The visitor takes out their phone whenever the Nexora NOW app is open: the right arm comes up,
// the forearm bends in front of the chest, the head tips down to the screen and a phone appears
// in the right hand. Applied on top of whatever the mixer played this frame, by aiming each arm
// bone at a target direction in body space (so it doesn't depend on the rig's local bone axes),
// and blended in / out over about a third of a second.
import * as THREE from 'three';

function build() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.01, 0.152), new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.35, metalness: 0.6 }));
  body.castShadow = true; g.add(body);
  // the lit screen faces +y (up, towards the face)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.142), new THREE.MeshBasicMaterial({ color: '#3a5fd0', toneMapped: false }));
  screen.rotation.x = -Math.PI / 2; screen.position.y = 0.0052; g.add(screen);
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.012), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  bar.rotation.x = -Math.PI / 2; bar.position.set(0, 0.0055, 0.045); g.add(bar);
  return g;
}

// Body-space directions (player root: +z forward, +y up, -x is the character's right).
const UPPER = new THREE.Vector3(-0.22, -0.93, 0.28).normalize(); // shoulder → elbow: down, a little forward and out
const FORE = new THREE.Vector3(0.42, 0.42, 0.8).normalize();     // elbow → wrist: forward, up, in towards the chest
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _w = new THREE.Quaternion(), _inv = new THREE.Matrix4();
const RIGHT = new THREE.Vector3(-1, 0, 0);

/** Attach to a rigged player avatar (Mixamo bone names). Returns { object, update(on, dt, visible) } or null. */
export function addPhone(playerRoot, avatarRoot) {
  const bone = {};
  avatarRoot.traverse((o) => { if (o.isBone && /^(RightArm|RightForeArm|RightHand|Neck|Head|RightHandMiddle1)$/i.test(o.name)) bone[o.name.replace(/^mixamorig:?/i, '')] = o; });
  const arm = bone.RightArm, fore = bone.RightForeArm, hand = bone.RightHand;
  if (!arm || !fore || !hand) return null;
  const phone = build(); phone.visible = false; playerRoot.add(phone);
  let k = 0;

  // Rotate `b` (blended by w) so the line from it to `child` points along body-space `dir`.
  const aim = (b, child, dir, w) => {
    b.getWorldPosition(_a); child.getWorldPosition(_b);
    _d.subVectors(_b, _a).normalize();
    playerRoot.getWorldQuaternion(_rq);
    _t.copy(dir).applyQuaternion(_rq);
    _q.setFromUnitVectors(_d, _t);
    b.getWorldQuaternion(_w); _w.premultiply(_q);                 // target world rotation
    b.parent.getWorldQuaternion(_pq);
    _w.premultiply(_pq.invert());                                 // → local
    b.quaternion.slerp(_w, w);
    b.updateMatrixWorld(true);
  };
  const nod = (b, ang) => {
    if (!b) return;
    playerRoot.getWorldQuaternion(_rq);
    _t.copy(RIGHT).applyQuaternion(_rq);
    _q.setFromAxisAngle(_t, ang);
    b.getWorldQuaternion(_w); _w.premultiply(_q);
    b.parent.getWorldQuaternion(_pq); _w.premultiply(_pq.invert());
    b.quaternion.copy(_w); b.updateMatrixWorld(true);
  };

  return {
    object: phone,
    get amount() { return k; },
    update(on, dt = 1 / 60, visible = true) {
      k = THREE.MathUtils.clamp(k + (on ? dt : -dt) / 0.35, 0, 1);
      const e = k * k * (3 - 2 * k);
      phone.visible = visible && e > 0.6;
      if (e <= 0) return;
      avatarRoot.updateMatrixWorld(true);
      aim(arm, fore, UPPER, e);
      aim(fore, hand, FORE, e);
      nod(bone.Neck, -0.18 * e); nod(bone.Head, -0.2 * e);
      if (!phone.visible) return;
      // Phone in the palm, screen tipped up towards the face.
      playerRoot.updateMatrixWorld(true);
      _inv.copy(playerRoot.matrixWorld).invert();
      (bone.RightHandMiddle1 || hand).getWorldPosition(_a).applyMatrix4(_inv);
      hand.getWorldPosition(_b).applyMatrix4(_inv);
      phone.position.set((_a.x + _b.x) / 2 + 0.01, (_a.y + _b.y) / 2 + 0.03, (_a.z + _b.z) / 2 + 0.01);
      phone.rotation.set(-0.55, 0.35, 0);
    },
  };
}
