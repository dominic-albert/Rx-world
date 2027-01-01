// Talking mouths for the Rocketbox characters: while someone is speaking, the jaw opens and closes
// in syllable-sized beats (about 4–6 a second, with pauses between phrases), and the lips follow it.
// Driven after the body animation each frame; eases shut when they stop talking.
// The Rocketbox jaw bone (Bip01_MJaw) opens around its local Z axis.
import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();

export function talkMouth(state, model, dt, talking) {
  if (!model) return;
  if (state.jaw === undefined) { state.jaw = model.getObjectByName('Bip01_MJaw') || null; state.base = state.jaw?.quaternion.clone(); }
  const jaw = state.jaw; if (!jaw) return;   // the body clips don't animate the jaw: apply on top of its rest pose
  state.t = (state.t || Math.random() * 10) + dt;
  // Phrase rhythm: speak for 1.5–3.5 s, breathe for 0.2–0.6 s.
  state.phrase = (state.phrase ?? 2) - dt;
  if (state.phrase <= 0) { state.pause = !state.pause; state.phrase = state.pause ? 0.2 + Math.random() * 0.4 : 1.5 + Math.random() * 2; }
  let target = 0;
  if (talking && !state.pause) {
    const t = state.t, syl = Math.sin(t * 29) * 0.5 + Math.sin(t * 17.3 + 1.3) * 0.35 + Math.sin(t * 7.1) * 0.25;
    target = Math.max(0, syl) * 0.16 + 0.015;
  }
  state.open = (state.open || 0) + (target - (state.open || 0)) * Math.min(1, dt * 22);
  _q.setFromAxisAngle(Z, state.open); jaw.quaternion.copy(state.base).multiply(_q);
}
