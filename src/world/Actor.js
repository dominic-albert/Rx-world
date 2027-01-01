// Cutscene actors: realistic rigged people with facial blend shapes, for the dialogue scenes.
// Models: Microsoft Rocketbox (MIT, © 2020 Microsoft) as glTF from the rocketbox-threejs project —
// see assets/characters/rocketbox/LICENSE-ROCKETBOX.md. Each has an 80-bone Biped rig (Bip01_*), the
// 15 Oculus visemes (AA_VI_00_Sil … AA_VI_14_U) and the 52 ARKit shapes (AK_01_BrowDownLeft …).
//
// An Actor layers, every frame:
//   body   — a looping clip (idle / talk / listen / sit_table_idle / work_table), cross-faded; the
//            clips' jaw tracks are removed so the mouth belongs to the visemes
//   mouth  — the line's viseme track (tools/voice/generate.py), co-articulated with the next shape
//            and opened by the audio's real loudness
//   face   — blinks (random, sometimes double), brow lifts on stressed beats, a mood per line
//            (warm / concerned / neutral / attentive), small listening nods
//   head   — turns toward whoever they're talking to, plus spring-damped nods on the beats; applied
//            about the character's own axes after the clip, clamped, never accumulated
import * as THREE from 'three';
import { rocketboxLoader } from '../player/rocketbox.js';

const DIR = 'assets/characters/rocketbox/';
const loader = rocketboxLoader();
const files = new Map();
const load = (f) => { if (!files.has(f)) files.set(f, loader.loadAsync(DIR + f)); return files.get(f); };

const MOODS = {
  neutral:   { smile: 0.06 },
  warm:      { smile: 0.32, cheek: 0.18, browUp: 0.08 },
  concerned: { browIn: 0.42, frown: 0.16, press: 0.12 },
  attentive: { smile: 0.12, browUp: 0.06 },
  thinking:  { browDown: 0.18, press: 0.18, lookDown: 0.25 },
};
const EXPR = { smile: ['MouthSmileLeft', 'MouthSmileRight'], cheek: ['CheekSquintLeft', 'CheekSquintRight'], browUp: ['BrowOuterUpLeft', 'BrowOuterUpRight'],
  browIn: ['BrowInnerUp'], frown: ['MouthFrownLeft', 'MouthFrownRight'], press: ['MouthPressLeft', 'MouthPressRight'], browDown: ['BrowDownLeft', 'BrowDownRight'],
  lookDown: ['EyeLookDownLeft', 'EyeLookDownRight'], blink: ['EyeBlinkLeft', 'EyeBlinkRight'] };

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _a = new THREE.Quaternion();
const _side = new THREE.Vector3(), _up = new THREE.Vector3();
const damp = (x, target, rate, dt) => x + (target - x) * (1 - Math.exp(-rate * dt));

/** Loads one actor: model file + its animation pack. */
export async function loadActor(modelFile, animFile) {
  const [m, a] = await Promise.all([load(modelFile), load(animFile)]);
  return new Actor(m.scene, a.animations);
}

export class Actor {
  constructor(model, clips) {
    this.root = new THREE.Group();
    this.model = model; this.root.add(model);
    this.faces = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      for (const mt of [].concat(o.material)) if (mt.transparent || /opacity/i.test(mt.name)) { mt.alphaTest = 0.4; mt.transparent = false; mt.depthWrite = true; }
      if (o.morphTargetDictionary) this.faces.push(o);
    });
    // morph names → index per face mesh
    const dict = this.faces[0]?.morphTargetDictionary || {};
    this.vis = [];
    for (const [k, i] of Object.entries(dict)) { const m = /^AA_VI_(\d+)_/.exec(k); if (m) this.vis[+m[1]] = i; }
    this.expr = {};
    for (const [key, names] of Object.entries(EXPR)) this.expr[key] = names.map((n) => Object.entries(dict).find(([k]) => k.endsWith('_' + n))?.[1]).filter((i) => i != null);
    this.morphCount = Object.keys(dict).length;
    this.w = new Float32Array(this.morphCount);           // what we write this frame

    this.head = model.getObjectByName('Bip01_Head');
    this.neck = model.getObjectByName('Bip01_Neck');
    // Body: strip jaw tracks (the visemes own the mouth).
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const c of clips) {
      const clip = c.clone();
      clip.tracks = clip.tracks.filter((t) => !/MJaw/.test(t.name));
      this.actions[clip.name] = this.mixer.clipAction(clip);
    }
    this.clip = null;
    // face state
    this.mouth = new Float32Array(15);
    this.mood = { ...MOODS.neutral }; this.moodNow = {};
    for (const k of Object.keys(EXPR)) this.moodNow[k] = 0;
    this.blinkT = 1 + Math.random() * 2; this.blink = 0; this.blinkPhase = -1; this.blinkAgain = false;
    this.brow = 0; this.lastBeat = -1; this.line = null;
    this.nod = 0; this.nodV = 0; this.tilt = 0; this.tiltV = 0;
    this.yaw = 0; this.pitch = 0; this.lookAt = null;
    this.idleT = 0;
  }

  /** Cross-fade the body to a clip (by name), offsetting start so two actors never move in step. */
  play(name, fade = 0.6) {
    const next = this.actions[name];
    if (!next || this.clip === name) return;
    next.reset(); next.time = Math.random() * next.getClip().duration; next.setEffectiveWeight(1).play();
    if (this.clip) this.actions[this.clip].crossFadeTo(next, fade, false);
    this.clip = name;
  }

  setMood(name) { this.mood = { ...(MOODS[name] || MOODS.neutral) }; }

  /**
   * dt; o = { line, t, fps, speaking, listeningTo: {beats,t} , lookAt: Vector3 (world) }.
   * line: the brief.json line this actor is saying (or null), t: its playback time.
   */
  update(dt, o = {}) {
    this.mixer.update(dt);
    this.model.updateMatrixWorld(true);
    this.updateMouth(dt, o.line, o.t || 0, o.fps || 40);
    this.updateFace(dt, o);
    this.updateHead(dt, o);
    // write morphs
    const w = this.w; w.fill(0);
    for (let i = 0; i < 15; i++) if (this.vis[i] != null) w[this.vis[i]] = this.mouth[i];
    for (const [k, idx] of Object.entries(this.expr)) for (const i of idx) w[i] = Math.max(w[i], this.moodNow[k]);
    for (const i of this.expr.blink) w[i] = Math.max(w[i], this.blink);
    for (const i of this.expr.browUp) w[i] = Math.min(1, w[i] + this.brow * 0.35);
    for (const i of this.expr.browIn) w[i] = Math.min(1, w[i] + this.brow * 0.25);
    for (const f of this.faces) { const m = f.morphTargetInfluences; for (let i = 0; i < m.length && i < w.length; i++) m[i] = w[i]; }
  }

  updateMouth(dt, line, t, fps) {
    const target = new Float32Array(15);
    const ev = line?.vis;
    if (ev && ev.length) {
      const tt = t + 0.035;                                // shapes lead the sound slightly, as in real speech
      let i = -1;
      for (let k = 0; k < ev.length && ev[k][0] <= tt; k++) i = k;
      if (i >= 0) {
        const env = line.env || [];
        const f = t * fps, n = Math.floor(f);
        const amp = n >= 0 && n < env.length - 1 ? env[n] + (env[n + 1] - env[n]) * (f - n) : 0;
        const v = ev[i][1];
        const vowel = v >= 10, closure = v === 1 || v === 2 || v === 3;
        const gain = v === 0 ? 0 : closure ? 0.95 : vowel ? Math.min(1, 0.25 + amp * 0.85) : 0.55 + amp * 0.35;
        if (v) target[v] = gain;
        // co-articulation: blend toward the coming shape in the last 60 ms
        const nx = ev[i + 1];
        if (nx && nx[1] && nx[0] - tt < 0.06) {
          const k = 1 - (nx[0] - tt) / 0.06;
          target[nx[1]] = Math.max(target[nx[1]], k * 0.6 * (nx[1] >= 10 ? Math.min(1, 0.25 + amp * 0.85) : 0.8));
          if (v) target[v] *= 1 - k * 0.4;
        }
        if (amp < 0.03 && vowel) target[v] *= 0.3;       // the audio is silent: let the mouth settle
      }
    }
    for (let i = 1; i < 15; i++) this.mouth[i] = damp(this.mouth[i], target[i], target[i] > this.mouth[i] ? 32 : 20, dt);
  }

  updateFace(dt, o) {
    // mood (eased)
    for (const k of Object.keys(this.moodNow)) this.moodNow[k] = damp(this.moodNow[k], this.mood[k] || 0, 3, dt);
    // blinks: 2–5.5 s apart, ~150 ms, sometimes a double; a blink also comes with a stress beat now and then
    this.blinkT -= dt;
    if (this.blinkPhase < 0 && this.blinkT <= 0) { this.blinkPhase = 0; this.blinkAgain = Math.random() < 0.15; }
    if (this.blinkPhase >= 0) {
      this.blinkPhase += dt;
      const p = this.blinkPhase;
      this.blink = p < 0.06 ? p / 0.06 : p < 0.08 ? 1 : Math.max(0, 1 - (p - 0.08) / 0.11);
      if (p > 0.2) {
        this.blinkPhase = -1; this.blink = 0;
        this.blinkT = this.blinkAgain ? 0.12 : 2 + Math.random() * 3.5; this.blinkAgain = false;
      }
    }
    // beats: the speaker lifts the brows and nods; a listener sometimes nods back
    const line = o.line || o.listening;
    if (line !== this.line) { this.line = line; this.lastBeat = -1; }
    if (line?.beats) {
      const t = o.t || 0;
      for (const b of line.beats) {
        if (b <= t && b > this.lastBeat) {
          this.lastBeat = b;
          if (o.line) {
            this.brow = Math.min(1, this.brow + 0.8);
            this.nodV += 0.55 + Math.random() * 0.35;
            this.tiltV += (Math.random() - 0.5) * 0.5;
            if (Math.random() < 0.2 && this.blinkPhase < 0) this.blinkT = 0;
          } else if (Math.random() < 0.3) this.nodV += 0.35;
        }
      }
    }
    this.brow *= Math.exp(-dt * 2.2);
  }

  updateHead(dt, o) {
    const h = this.head;
    if (!h) return;
    // springs: nod (pitch) and tilt (roll), critically-ish damped so they settle without wobble
    this.nodV += (-60 * this.nod - 11 * this.nodV) * dt; this.nod += this.nodV * dt;
    this.tiltV += (-30 * this.tilt - 9 * this.tiltV) * dt; this.tilt += this.tiltV * dt;
    // where to look: turn (a share of) the way to the target, measured in the body's frame
    let yaw = 0, pitch = 0;
    if (o.lookAt) {
      h.getWorldPosition(_v);
      _w.copy(o.lookAt).sub(_v);
      this.model.getWorldQuaternion(_q);
      _w.applyQuaternion(_r.copy(_q).invert());            // into the body's frame (+Z forward)
      yaw = Math.atan2(_w.x, _w.z); pitch = -Math.atan2(_w.y, Math.hypot(_w.x, _w.z));
      // the clip's own head pose already faces roughly forward: only add the difference, limited
      yaw = THREE.MathUtils.clamp(yaw * (o.lookShare ?? 0.7), -0.55, 0.55);
      pitch = THREE.MathUtils.clamp(pitch * 0.5, -0.25, 0.2);
    }
    this.yaw = damp(this.yaw, yaw, 3.5, dt); this.pitch = damp(this.pitch, pitch, 3.5, dt);
    // apply about the body's up / side axes, in the head's parent space
    this.model.getWorldQuaternion(_q);
    const pw = h.parent.getWorldQuaternion(_r).invert();
    _up.set(0, 1, 0).applyQuaternion(_q).applyQuaternion(pw).normalize();
    _side.set(1, 0, 0).applyQuaternion(_q).applyQuaternion(pw).normalize();
    _w.set(0, 0, 1).applyQuaternion(_q).applyQuaternion(pw).normalize();
    h.quaternion
      .premultiply(_a.setFromAxisAngle(_up, this.yaw))
      .premultiply(_a.setFromAxisAngle(_side, this.pitch + THREE.MathUtils.clamp(this.nod, -0.12, 0.12)))
      .premultiply(_a.setFromAxisAngle(_w, THREE.MathUtils.clamp(this.tilt * 0.6, -0.06, 0.06)));
  }
}
