// Shared helpers for rigged humanoid models (GLB from Meshy / Mixamo-style bone names).
// Everything is computed in world space from each model's own skeleton, so poses fit any
// proportions. Used by the player (ModelAvatar.js) and by the crowd (world/ModelPeople.js).
import * as THREE from 'three';

export const pickClip = (clips, re) => clips.find((c) => re.test(c.name));
export const findBone = (model, re) => { let b = null; model.traverse((o) => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Finger curl tuning (axis in the finger bone's local frame); 0 disables.
let CURL = 0; let ARM_SWING_WALK = 0.32, ARM_SWING_RUN = 0.62;
export const setArmSwing = (w, r) => { ARM_SWING_WALK = w; if (r !== undefined) ARM_SWING_RUN = r; }; let SEAT_THIGH = 0.1, LAP_PRONATE = -1.25;
export const setSeatThigh = (v) => { SEAT_THIGH = v; }; let WALK_OUT = 0.34; // Applause (seated or standing): upper-arm and forearm aims, palm turn, and hand spread at the open
// point of each clap. Tunable while testing via setClap().
let CLAP = { gap: 0.035, fwd: 0.3, drop: 0.28, pole: [0.6, -1, -0.3], roll: -0.8, rollFingers: -1.57, rollMeasured: -2.2, wristMeasured: 0.2, wrist: 0.45, open: 0.11 };
export const setClap = (o) => { CLAP = { ...CLAP, ...o }; };
let TYPE_TWIST = -0.9, TYPE_PRONATE = -1.25;
export const setTypeTwist = (v, p) => { TYPE_TWIST = v; if (p !== undefined) TYPE_PRONATE = p; };
export const setWalkArmOut = (v) => { WALK_OUT = v; }; const CURL_AXIS = new THREE.Vector3(0, 0, 1);
export const setFingerCurl = (k, axis) => { CURL = k; if (axis) CURL_AXIS.copy(axis); };

// Keep animations "in place": the game drives position, so drop horizontal root motion.
export function stripRootMotion(clip) {
  for (const tr of clip.tracks) {
    if (!/(hips|root|pelvis)[^.]*\.position$/i.test(tr.name)) continue;
    const v = tr.values, first = [v[0], v[2]];
    for (let i = 0; i < v.length; i += 3) { v[i] = first[0]; v[i + 2] = first[1]; }
  }
  return clip;
}

// Rotate `bone` (keeping its parent fixed) so the direction to `child` points along worldDir.
export function aim(bone, child, worldDir) {
  if (!bone || !child) return;
  bone.updateWorldMatrix(true, true);
  const from = child.getWorldPosition(_v).sub(bone.getWorldPosition(_v2)).normalize();
  const delta = _q.setFromUnitVectors(from, worldDir.clone().normalize());
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const worldQ = bone.getWorldQuaternion(_q2).premultiply(delta);
  bone.quaternion.copy(parentQ.invert().multiply(worldQ));
  bone.updateWorldMatrix(false, true);
}

// Small rotation about a world axis, applied in the bone's own frame.
function rot(bone, axisWorld, ang) {
  if (!bone || !ang) return;
  bone.updateWorldMatrix(true, false);
  const wq = bone.getWorldQuaternion(new THREE.Quaternion());
  const localAxis = axisWorld.clone().applyQuaternion(wq.invert());
  bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(localAxis, ang));
  bone.updateWorldMatrix(false, true);
}

// Mean pose of each bone across a clip (sign-aligned quaternion average).
function meanQuats(clip) {
  const out = {};
  for (const tr of clip.tracks) {
    if (!tr.name.endsWith('.quaternion')) continue;
    const v = tr.values, acc = new THREE.Quaternion(0, 0, 0, 0), ref = new THREE.Quaternion(v[0], v[1], v[2], v[3]);
    for (let i = 0; i < v.length; i += 4) {
      const s = ref.x * v[i] + ref.y * v[i + 1] + ref.z * v[i + 2] + ref.w * v[i + 3] < 0 ? -1 : 1;
      acc.x += v[i] * s; acc.y += v[i + 1] * s; acc.z += v[i + 2] * s; acc.w += v[i + 3] * s;
    }
    out[tr.name.slice(0, -11)] = acc.normalize();
  }
  return out;
}

// Sample a procedural pose function into a clip that animates only `bones`.
function poseClip(name, bones, duration, frames, fps = 12) {
  const times = [], data = new Map(bones.map((b) => [b, { q: [], p: [] }]));
  const N = Math.max(2, Math.round(duration * fps) + 1);
  for (let i = 0; i < N; i++) {
    const t = (i / (N - 1)) * duration; times.push(t);
    frames(t, t / duration);
    for (const b of bones) { const d = data.get(b); d.q.push(...b.quaternion.toArray()); d.p.push(...b.position.toArray()); }
  }
  const tracks = [];
  for (const [b, d] of data) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, d.q));
    if (/hips|pelvis/i.test(b.name)) tracks.push(new THREE.VectorKeyframeTrack(`${b.name}.position`, times, d.p));
  }
  return new THREE.AnimationClip(name, duration, tracks);
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Build the extra motions a locomotion-only rig needs, and make its walk/run arms hang naturally.
 * Returns clips: idle, sit, type, talk, listen, clasp, clap, wave, scan (each only where missing).
 * The model must be in its rest pose and face +Z (its left = +X).
 */
export function buildMotions(model, clips) {
  const bones = []; model.traverse((o) => { if (o.isBone) bones.push(o); });
  const bind = new Map(bones.map((b) => [b, { q: b.quaternion.clone(), p: b.position.clone() }]));
  const reset = () => { for (const [b, r] of bind) { b.quaternion.copy(r.q); b.position.copy(r.p); } model.updateMatrixWorld(true); };
  const B = (re) => findBone(model, re);
  const hips = B(/^hips$/i) || B(/hips|pelvis/i);
  const spine = B(/^spine01$/i) || B(/^spine1$/i) || B(/spine/i);
  const chest = B(/^spine02$/i) || B(/^spine2$/i) || spine;
  const neck = B(/^neck$/i) || B(/neck/i), head = B(/^head$/i);
  const side = {};
  for (const [s, k] of [['Left', 1], ['Right', -1]]) side[s] = {
    k, sh: B(new RegExp(`^${s}Shoulder$`, 'i')), arm: B(new RegExp(`^${s}Arm$`, 'i')), fore: B(new RegExp(`^${s}ForeArm$`, 'i')), hand: B(new RegExp(`^${s}Hand$`, 'i')),
    up: B(new RegExp(`^${s}UpLeg$`, 'i')), leg: B(new RegExp(`^${s}Leg$`, 'i')), foot: B(new RegExp(`^${s}Foot$`, 'i')),
    fingers: bones.filter((b) => new RegExp(`^${s}Hand.+`, 'i').test(b.name)),
  };
  const L = side.Left, R = side.Right;
  if (!L.arm || !R.arm || !L.fore || !R.fore) return [];
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  const armChain = (sd) => [sd.sh, sd.arm, sd.fore, sd.hand, ...sd.fingers].filter(Boolean);
  const arms = [...armChain(L), ...armChain(R)];
  const upper = [spine, chest, neck, head].filter((b, i, a) => b && a.indexOf(b) === i);

  // Relaxed arms: upper arm hangs close to the torso, slight elbow bend, fingers gently curled.
  // Twist a bone about its own length (bone → child), e.g. to turn the palms toward the thighs.
  const twist = (bone, child, ang) => { if (!bone || !child || !ang) return; bone.updateWorldMatrix(true, true); rot(bone, child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize(), ang); };
  const palmsIn = (sd, k = 1) => { twist(sd.arm, sd.fore, sd.k * 0.6 * k); twist(sd.fore, sd.hand, sd.k * 0.85 * k); };
  const relax = (sd, out = 0.12, bend = 0.2, foreOut = 0.02) => {
    aim(sd.arm, sd.fore, V(sd.k * out, -1, 0.03));
    aim(sd.fore, sd.hand, V(sd.k * foreOut, -1, bend));
    palmsIn(sd);
    curl(sd, 0.35);
  };
  // Finger curl (only rigs with finger bones): bend each non-thumb finger joint toward the palm.
  const curl = (sd, amt) => { if (!CURL) return; for (const f of sd.fingers) { if (/thumb/i.test(f.name)) continue; f.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(CURL_AXIS, amt * sd.k * CURL)); } };

  // Local rest quaternions of the relaxed arms (used to straighten the walk/run arm swing).
  // Moving arms swing a little wider than at rest so the hands clear the hips and jacket.
  reset(); relax(L, WALK_OUT, 0.24, WALK_OUT * 0.5); relax(R, WALK_OUT, 0.24, WALK_OUT * 0.5);
  const armBones = [L.sh, L.arm, L.fore, L.hand, R.sh, R.arm, R.fore, R.hand].filter(Boolean);
  const restQ = new Map(armBones.map((b) => [b.name, b.quaternion.clone()]));
  // Running arms: upper arms by the sides, elbows bent about 90°, hands at waist height and
  // slightly out, so the swing stays forward/back beside the body instead of crossing in front.
  reset();
  for (const sd of [L, R]) { aim(sd.arm, sd.fore, V(sd.k * 0.26, -1, -0.04)); aim(sd.fore, sd.hand, V(sd.k * 0.4, -0.3, 1)); palmsIn(sd, 1); }
  const runQ = new Map(armBones.map((b) => [b.name, b.quaternion.clone()]));
  reset();

  // Walk/run clips from these rigs swing the arms around an A-pose (elbows out, wrists flicking
  // outward) and, once re-centred, barely move them. Replace the arm tracks with a natural swing
  // timed to the legs: each arm swings opposite its own leg (forward/back beside the body, clear
  // of the thighs), the elbow bending a little more on the forward swing.
  const armSet = new Set(armBones.map((b) => b.name));
  for (const c of clips) {
    if (!/walk|run|jog/i.test(c.name)) continue;
    const isRun = /run|jog/i.test(c.name), base = isRun ? runQ : restQ;
    const A = isRun ? ARM_SWING_RUN : ARM_SWING_WALK, Bend = isRun ? 0.35 : 0.22;
    // Leg phase: left foot ahead of (+1) or behind (-1) the hips across the cycle.
    const mixer = new THREE.AnimationMixer(model), act = mixer.clipAction(c); act.play();
    const N = 32, times = [], zs = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * c.duration; times.push(t); mixer.setTime(t); model.updateMatrixWorld(true);
      zs.push(L.foot.getWorldPosition(new THREE.Vector3()).z - hips.getWorldPosition(new THREE.Vector3()).z);
    }
    act.stop(); mixer.uncacheRoot(model);
    const zmin = Math.min(...zs), zmax = Math.max(...zs), mid = (zmin + zmax) / 2, half = Math.max(1e-4, (zmax - zmin) / 2);
    const data = new Map(armBones.map((b) => [b, []]));
    for (let i = 0; i <= N; i++) {
      const sL = THREE.MathUtils.clamp((zs[i] - mid) / half, -1, 1);
      reset();
      for (const b of armBones) b.quaternion.copy(base.get(b.name));
      model.updateMatrixWorld(true);
      for (const [sd, sw] of [[L, sL], [R, -sL]]) {      // sw = +1: this arm's leg is forward → arm back
        if (sd.sh) rot(sd.sh, X, sw * A * 0.12);
        rot(sd.arm, X, sw * A);                           // + about X swings a hanging arm backward
        rot(sd.fore, X, -Bend * Math.max(0, -sw));        // extra elbow bend on the forward swing
      }
      for (const [b, arr] of data) arr.push(...b.quaternion.toArray());
    }
    c.tracks = c.tracks.filter((tr) => !(tr.name.endsWith('.quaternion') && armSet.has(tr.name.slice(0, -11))));
    for (const [b, arr] of data) c.tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, arr));
    reset();
  }

  const out = [];
  const has = (re) => pickClip(clips, re);
  const all = bones;

  if (!has(/idle|breath|stand/i)) out.push(poseClip('idle', all, 8, (t, u) => {
    reset(); relax(L, 0.2 + Math.sin(u * Math.PI * 2) * 0.012, 0.22, 0.08); relax(R, 0.2 - Math.sin(u * Math.PI * 2 + 0.6) * 0.012, 0.22, 0.08);
    const br = Math.sin(u * Math.PI * 2 * 3); // three breaths per loop
    const sway = Math.sin(u * Math.PI * 2);
    rot(hips, Z, sway * 0.022); rot(spine, Z, -sway * 0.018);
    rot(chest, X, -br * 0.014);
    rot(L.sh, Z, br * 0.01); rot(R.sh, Z, -br * 0.01);
    rot(neck, Y, Math.sin(u * Math.PI * 2 * 2 + 1) * 0.09); rot(head, X, br * 0.012 + 0.02);
  }));

  const seat = (handsForward) => (t, u) => {
    reset();
    const floorY = L.foot.getWorldPosition(new THREE.Vector3()).y; // ankle height when standing
    for (const sd of [L, R]) {
      // Thighs level with the knees a touch higher, shins angled slightly back under the seat: the
      // pelvis then settles low onto the cushion with the feet flat on the floor.
      aim(sd.up, sd.leg, V(sd.k * 0.09, SEAT_THIGH, 1));
      aim(sd.leg, sd.foot, V(sd.k * 0.02, -1, -0.12));
      if (handsForward) { aim(sd.arm, sd.fore, V(sd.k * 0.14, -1, 0.85)); aim(sd.fore, sd.hand, V(-sd.k * 0.42, -0.2, 1)); }
      else { palmsIn(sd, -0.9); aim(sd.arm, sd.fore, V(sd.k * 0.08, -1, 0.3)); aim(sd.fore, sd.hand, V(-sd.k * 0.05, -0.62, 1)); }
      if (handsForward) palmsIn(sd, TYPE_TWIST); curl(sd, handsForward ? 0.25 : 0.4);
      { // pronate: palms down (over the keyboard, or resting on the thighs) — forearm + wrist share the turn
        const pr = handsForward ? TYPE_PRONATE : LAP_PRONATE;
        twist(sd.fore, sd.hand, sd.k * pr * 0.5);
        if (sd.hand && sd.fore) { sd.hand.updateWorldMatrix(true, false); rot(sd.hand, sd.hand.getWorldPosition(new THREE.Vector3()).sub(sd.fore.getWorldPosition(new THREE.Vector3())).normalize(), sd.k * pr * 0.5); }
      }
    }
    // Pelvis down until the (now raised) feet rest on the floor again: seat height ≈ knee height.
    const footY = L.foot.getWorldPosition(new THREE.Vector3()).y;
    const hw = hips.getWorldPosition(new THREE.Vector3()); hw.y -= footY - floorY;
    hips.position.copy(hips.parent.worldToLocal(hw)); model.updateMatrixWorld(true);
    const br = Math.sin(u * Math.PI * 2 * 2);
    rot(spine, X, (handsForward ? 0.1 : 0.04) + br * 0.01);
    rot(neck, Y, Math.sin(u * Math.PI * 2) * 0.06);
    if (handsForward) { rot(head, X, 0.12); for (const sd of [L, R]) rot(sd.hand, X, Math.sin(u * Math.PI * 2 * 6 + sd.k) * 0.08); }
  };
  if (!has(/^sit$/i) && L.up && hips) out.push(poseClip('sit', all, 4, seat(false)));
  if (!has(/^type$/i) && L.up && hips) out.push(poseClip('type', all, 2, seat(true)));

  // Conversation gestures (arms + torso): open-handed explaining, hands returning to rest.
  out.push(poseClip('talk', [...arms, ...upper], 6, (t, u) => {
    reset();
    const g1 = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 2), g2 = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 3 + 1.3);
    for (const [sd, g] of [[R, g1], [L, g2 * 0.7]]) {
      aim(sd.arm, sd.fore, V(sd.k * (0.14 + g * 0.1), -1, 0.15 + g * 0.35));
      aim(sd.fore, sd.hand, V(sd.k * (0.1 + g * 0.35), -0.15 + g * 0.35, 1));
      palmsIn(sd, 0.5 - g * 0.3); curl(sd, 0.2);
    }
    rot(chest, Y, Math.sin(u * Math.PI * 2) * 0.06);
    rot(neck, X, Math.sin(u * Math.PI * 2 * 4) * 0.05); rot(head, Y, Math.sin(u * Math.PI * 2 * 2) * 0.08);
  }));
  // Listening: attentive nods and small head tilts.
  out.push(poseClip('listen', upper.filter((b) => b === neck || b === head), 5, (t, u) => {
    reset(); rot(neck, X, 0.05 + Math.max(0, Math.sin(u * Math.PI * 2 * 3)) * 0.07); rot(head, Z, Math.sin(u * Math.PI * 2) * 0.05);
  }));
  // Hands clasped in front (waiting / browsing).
  out.push(poseClip('clasp', arms, 2, () => {
    reset();
    for (const sd of [L, R]) { aim(sd.arm, sd.fore, V(sd.k * 0.06, -1, 0.22)); aim(sd.fore, sd.hand, V(-sd.k * 0.55, -0.45, 1)); palmsIn(sd, 0.8); curl(sd, 0.5); }
  }));
  // Applause: both hands meet in front of the chest, 7 claps in 2 s (3.5 per second). Arms only, so it
  // layers over 'sit' (or idle) and the legs and pelvis keep the base pose. Sampled at 30 fps so each
  // clap keeps its shape (hands meet sharply, open more slowly).
  reset();
  const unit = (head.getWorldPosition(new THREE.Vector3()).y - L.foot.getWorldPosition(new THREE.Vector3()).y) / 1.55; // model units per metre
  // Palm direction in each hand bone's own frame, taken from the rest pose (palms toward the thighs:
  // the inward direction, perpendicular to the forearm).
  const palmLocal = new Map();
  const measured = new Set();
  for (const sd of [L, R]) {
    const wp = (o) => o.getWorldPosition(new THREE.Vector3()), fb = (re) => sd.fingers.find((f) => re.test(f.name));
    const I = fb(/Index1$/i), P = fb(/Pinky1$/i) || fb(/Ring1$/i), Mi = fb(/Middle1$/i);
    let n;
    if (I && P && Mi) { // measured from the knuckles: (pinky → index) × (wrist → middle), signed per hand
      n = wp(I).sub(wp(P)).cross(wp(Mi).sub(wp(sd.hand))).multiplyScalar(-sd.k).normalize(); measured.add(sd);
    } else {
      const ax = wp(sd.hand).sub(wp(sd.fore)).normalize();
      n = V(-sd.k, 0, 0); n.sub(ax.clone().multiplyScalar(n.dot(ax))).normalize();
    }
    palmLocal.set(sd, n.applyQuaternion(sd.hand.getWorldQuaternion(new THREE.Quaternion()).invert()));
  }
  out.push(poseClip('clap', arms, 2, (t, u) => {
    reset();
    const ph = (u * 7) % 1, open = ph < 0.25 ? ph / 0.25 : 1 - smooth(0.45, 1, ph); // 0 = hands together
    for (const sd of [L, R]) {
      const o = CLAP.open * open;
      // Wrist target in front of the sternum (neck − drop), just on this hand's side of the midline.
      const c = (neck || chest).getWorldPosition(new THREE.Vector3());
      const W = V(c.x + sd.k * (CLAP.gap + o) * unit, c.y - CLAP.drop * unit, c.z + CLAP.fwd * unit);
      // Two-bone IK: elbow from shoulder, target and bone lengths, bending down / out / back.
      const S = sd.arm.getWorldPosition(new THREE.Vector3()), E0 = sd.fore.getWorldPosition(new THREE.Vector3()), H0 = sd.hand.getWorldPosition(new THREE.Vector3());
      const a = S.distanceTo(E0), b = E0.distanceTo(H0), toW = W.clone().sub(S), d = Math.min(toW.length(), (a + b) * 0.995);
      const dir = toW.normalize(), cosA = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
      const pole = V(sd.k * CLAP.pole[0], CLAP.pole[1], CLAP.pole[2]); const perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * Math.sqrt(1 - cosA * cosA));
      aim(sd.arm, sd.fore, E.clone().sub(S));
      aim(sd.fore, sd.hand, W.clone().sub(sd.fore.getWorldPosition(new THREE.Vector3())));
      rot(sd.hand, Y, -sd.k * (measured.has(sd) ? CLAP.wristMeasured : CLAP.wrist));       // angle the hand forward at the wrist so the fingers don't cross
      { // roll the forearm about its own axis until the palm faces the midline (the wrist stays put)
        const ax = sd.hand.getWorldPosition(new THREE.Vector3()).sub(sd.fore.getWorldPosition(new THREE.Vector3())).normalize();
        const flat = (v) => v.sub(ax.clone().multiplyScalar(v.dot(ax))).normalize();
        const cur = flat(palmLocal.get(sd).clone().applyQuaternion(sd.hand.getWorldQuaternion(new THREE.Quaternion())));
        const want = flat(V(-sd.k, 0, 0));
        const ang = Math.atan2(cur.clone().cross(want).dot(ax), cur.dot(want));
        rot(sd.fore, ax, ang + sd.k * (measured.has(sd) ? CLAP.rollMeasured : sd.fingers.length ? CLAP.rollFingers : CLAP.roll)); // the guessed rest-palm frame differs between rigs
      }
      curl(sd, 0.1);
    }
  }, 30));
  // Friendly wave with the right hand.
  out.push(poseClip('wave', armChain(R), 1.2, (t, u) => {
    reset(); aim(R.arm, R.fore, V(-0.75, 0.25, 0.25)); aim(R.fore, R.hand, V(-0.2 + Math.sin(u * Math.PI * 2 * 2) * 0.35, 1, 0.15));
  }));
  // Badge scan: lean forward and hold the badge out to the scanner with the right hand.
  out.push(poseClip('scan', [...armChain(R), ...armChain(L), ...upper, hips].filter(Boolean), 2.6, (t) => {
    reset(); relax(L); relax(R);
    const f = smooth(0, 0.7, t) * (1 - smooth(1.9, 2.6, t));
    model.updateMatrixWorld(true);
    rot(spine, X, 0.32 * f); rot(chest, X, 0.14 * f); rot(neck, X, 0.12 * f);
    if (f > 0) {
      const ua = V(-0.1, -1, 0.03).lerp(V(-0.12, -0.35, 1), f), fa = V(-0.03, -1, 0.22).lerp(V(0.08, -0.25, 1), f);
      aim(R.arm, R.fore, ua); aim(R.fore, R.hand, fa);
      rot(R.hand, X, -0.25 * f + Math.sin(t * 9) * 0.03 * f);
    }
  }));
  reset();
  return out;
}

// Ground speed (m/s, model units) of an in-place locomotion clip: how fast a planted foot moves back.
export function clipSpeed(model, clip) {
  const foot = findBone(model, /^LeftFoot$/i) || findBone(model, /left.?foot/i); if (!foot) return null;
  const mixer = new THREE.AnimationMixer(model), a = mixer.clipAction(clip); a.play();
  const zs = [], N = 40;
  for (let i = 0; i <= N; i++) { mixer.setTime((i / N) * clip.duration); model.updateMatrixWorld(true); zs.push(foot.getWorldPosition(new THREE.Vector3()).z); }
  a.stop(); mixer.uncacheRoot(model);
  const range = Math.max(...zs) - Math.min(...zs);
  return range > 0 ? (2 * range) / clip.duration : null;
}

/**
 * Drives one character's mixer: idle/walk/run blend by speed, seated poses, and gesture layers
 * (talk, listen, clasp, wave, scan) blended on top with strong weights.
 */
export function createDriver(model, clips, { walkSpeed = 1.4, runSpeed = 4.6 } = {}) {
  const mixer = new THREE.AnimationMixer(model);
  const clip = {
    idle: pickClip(clips, /^idle$/i) || pickClip(clips, /idle|breath|stand/i), walk: pickClip(clips, /^walk$/i) || pickClip(clips, /walk/i),
    run: pickClip(clips, /^run$/i) || pickClip(clips, /run|jog/i), sit: pickClip(clips, /^sit$/i), type: pickClip(clips, /^type$/i),
    talk: pickClip(clips, /^talk$/i), listen: pickClip(clips, /^listen$/i), clasp: pickClip(clips, /^clasp$/i), clap: pickClip(clips, /^clap$/i), wave: pickClip(clips, /^wave$/i), scan: pickClip(clips, /^scan$/i),
  };
  const act = {}, w = {};
  for (const [name, c] of Object.entries(clip)) {
    if (!c) continue;
    const a = mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play(); act[name] = a; w[name] = name === 'idle' ? 1 : 0;
    a.time = Math.random() * c.duration;
  }
  if (act.scan) { act.scan.setLoop(THREE.LoopOnce, 1); act.scan.clampWhenFinished = true; act.scan.stop(); }
  let scanT = -1, lastHalf = -1;
  const api = {
    mixer, clip, act, onStep: null,
    scan() { if (!act.scan) return 0; act.scan.reset(); act.scan.play(); scanT = 0; return clip.scan.duration; },
    update(dt, speed = 0, o = {}) {
      const t = {};
      const pose = o.pose === 'sit' && act.sit ? (o.typing && act.type ? 'type' : 'sit') : null;
      if (pose) { t[pose] = 1; if (o.act === 'clap' && pose === 'sit') t.clap = 8; } // applause over the seated pose
      else {
        const run = act.run ? THREE.MathUtils.clamp((speed - 2.8) / 2.0, 0, 1) : 0;
        const move = act.walk ? THREE.MathUtils.clamp(speed / 0.9, 0, 1) : 0;
        t.idle = 1 - move; t.walk = move * (1 - run); t.run = move * run;
        const still = 1 - move;
        // Gesture layers: weight W means "mostly this" over the base pose (mixer normalises).
        if (o.talk) t.talk = 2.5 * still; else if (o.listen) t.listen = 3 * still;
        if (o.act === 'clasp' && !o.talk) t.clasp = 4 * still;
        if (o.wave) t.wave = 8 * o.wave * still;
        if (o.act === 'clap') t.clap = 8 * still;
      }
      const a = 1 - Math.exp(-dt * 6);
      for (const k in act) { if (k === 'scan') continue; w[k] += ((t[k] || 0) - w[k]) * a; act[k].setEffectiveWeight(w[k]); }
      if (act.walk) act.walk.timeScale = THREE.MathUtils.clamp(speed / walkSpeed, 0.5, 2.2);
      if (act.run) act.run.timeScale = THREE.MathUtils.clamp(speed / runSpeed, 0.6, 2.2);
      if (act.walk && act.run && w.run > 0.05 && w.walk > 0.05) act.walk.time = (act.run.time / clip.run.duration) * clip.walk.duration;
      if (scanT >= 0) {
        scanT += dt;
        act.scan.setEffectiveWeight(scanT < clip.scan.duration ? 12 : 0);
        if (scanT >= clip.scan.duration) { scanT = -1; act.scan.stop(); }
      }
      mixer.update(dt);
      const lead = w.run > w.walk ? act.run : act.walk;
      if (api.onStep && lead && (w.walk + (w.run || 0)) > 0.4) {
        const half = Math.floor((lead.time / lead.getClip().duration) * 2);
        if (half !== lastHalf) { lastHalf = half; api.onStep(speed); }
      }
    },
  };
  return api;
}
