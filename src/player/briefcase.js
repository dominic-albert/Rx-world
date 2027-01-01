// A leather briefcase the player carries in the left hand (the right hand does the badge scan).
// It is not parented to the hand bone: each frame it is hung from the hand's grip point and kept
// upright, tilting a little with the arm swing, so it never twists with the wrist.
import * as THREE from 'three';

function build() {
  const g = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: '#2b1a12', roughness: 0.55, metalness: 0.05 });
  const trim = new THREE.MeshStandardMaterial({ color: '#c9a45c', roughness: 0.3, metalness: 0.85 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  // Case: long side along the walking direction (local z), hanging below the handle (y < 0).
  const W = 0.42, H = 0.31, T = 0.09, top = -0.075;
  add(new THREE.BoxGeometry(T, H, W), leather, 0, top - H / 2, 0);
  add(new THREE.BoxGeometry(T + 0.006, 0.012, W + 0.006), leather, 0, top - 0.06, 0);   // flap seam
  for (const z of [-0.07, 0.07]) {
    add(new THREE.BoxGeometry(T + 0.01, 0.03, 0.035), trim, 0, top - 0.06, z);          // clasps
    add(new THREE.BoxGeometry(0.03, 0.05, 0.016), trim, 0, top - 0.02, z * 0.9);        // handle mounts
  }
  // Handle: a flattened arc the hand closes around (grip point = group origin).
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 18, Math.PI), leather);
  handle.rotation.y = Math.PI / 2; handle.scale.set(1, 0.85, 1); handle.position.y = top; handle.castShadow = true; g.add(handle);
  return g;
}

const _h = new THREE.Vector3(), _s = new THREE.Vector3(), _inv = new THREE.Matrix4();

const CURL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.75); // Rocketbox left fingers: +z curls toward the palm
const THUMB = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.3);

/** Attach to a rigged player avatar (Mixamo bone names). Returns { object, update(visible, dt) } or null. */
export function addBriefcase(playerRoot, avatarRoot) {
  let hand, grip, arm; const fingers = [];
  avatarRoot.traverse((o) => {
    if (!o.isBone) return;
    if (/^LeftHand$/i.test(o.name)) hand = o;
    else if (/^LeftHandMiddle2$/i.test(o.name)) grip = o;
    else if (/^LeftArm$/i.test(o.name)) arm = o;
    if (/^LeftHand(Index|Middle|Ring|Pinky|Thumb)\d$/i.test(o.name)) fingers.push({ b: o, thumb: /Thumb/i.test(o.name), base: o.quaternion.clone(), out: new THREE.Quaternion() });
  });
  if (!hand || !arm) return null;
  const bag = build(); playerRoot.add(bag);
  let tilt = 0;
  // Close the fingers round the handle. The mixer rewrites animated finger bones every frame;
  // for any it leaves alone, start again from the untouched pose so the curl never accumulates.
  const curl = (on) => {
    for (const f of fingers) {
      if (!f.b.quaternion.equals(f.out)) f.base.copy(f.b.quaternion);
      if (on) f.b.quaternion.copy(f.base).multiply(f.thumb ? THUMB : CURL); else f.b.quaternion.copy(f.base);
      f.out.copy(f.b.quaternion);
    }
  };
  return {
    object: bag,
    update(visible, dt = 1 / 60) {
      bag.visible = visible;
      curl(visible);
      if (!visible) return;
      playerRoot.updateMatrixWorld(true);
      _inv.copy(playerRoot.matrixWorld).invert();
      (grip || hand).getWorldPosition(_h).applyMatrix4(_inv);
      arm.getWorldPosition(_s).applyMatrix4(_inv);
      // Swing: lean the case with the arm direction in the side view (forward = +z).
      const want = THREE.MathUtils.clamp(Math.atan2(_h.z - _s.z, _s.y - _h.y) * 0.7, -0.5, 0.5);
      tilt += (want - tilt) * Math.min(1, dt * 12);
      bag.position.set(_h.x + 0.01, _h.y + 0.005, _h.z);
      bag.rotation.set(tilt, 0, 0);
    },
  };
}
