// Small turntable preview of the player's rigged character, for the role picker.
// Clones the model the game has already loaded (no second download), relaxes it out of
// its A-pose and adds breathing, a slow sway and a gentle turn. Renders only while mounted.
import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { html } from './html.js';

const V = () => new THREE.Vector3();

function find(root, re) { let b = null; root.traverse((o) => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; }

// Rotate `bone` so the direction towards `child` points along `dir` (world space).
function aim(bone, child, dir) {
  bone.updateWorldMatrix(true, true);
  const from = child.getWorldPosition(V()).sub(bone.getWorldPosition(V())).normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(from, dir.clone().normalize());
  const wq = bone.getWorldQuaternion(new THREE.Quaternion());
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(pq.invert().multiply(delta.multiply(wq)));
  bone.updateWorldMatrix(false, true);
}

function relax(model) {
  // Back to the bind (rest) pose. Skeleton.pose() would ignore the armature's unit scale on
  // the root bone, so rebuild each bone's local transform from its inverse bind matrix.
  let sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o.skeleton; });
  model.updateMatrixWorld(true);
  if (sk) {
    const inv = new THREE.Matrix4(), w = new THREE.Matrix4();
    model.traverse((o) => {
      const i = o.isBone ? sk.bones.indexOf(o) : -1; if (i < 0) return;
      w.copy(sk.boneInverses[i]).invert();
      inv.copy(o.parent.matrixWorld).invert().multiply(w);
      inv.decompose(o.position, o.quaternion, o.scale);
      o.updateMatrixWorld(true);
    });
  }
  for (const [s, sx] of [['Left', 1], ['Right', -1]]) {
    const arm = find(model, new RegExp(`^${s}Arm$`)), fore = find(model, new RegExp(`^${s}ForeArm$`)), hand = find(model, new RegExp(`^${s}Hand$`));
    if (!arm || !fore || !hand) continue;
    // Which side is this arm on (model may be mirrored)? Point the upper arm down, slightly out.
    const side = Math.sign(arm.getWorldPosition(V()).x - model.getWorldPosition(V()).x) || sx;
    aim(arm, fore, new THREE.Vector3(0.16 * side, -1, 0.02));
    aim(fore, hand, new THREE.Vector3(0.08 * side, -1, 0.2));
    // Turn the palm in towards the thigh (rotate the forearm about its own length).
    const axis = hand.getWorldPosition(V()).sub(fore.getWorldPosition(V())).normalize();
    const tw = new THREE.Quaternion().setFromAxisAngle(axis, 1.25 * side);
    const wq = fore.getWorldQuaternion(new THREE.Quaternion()), pq = fore.parent.getWorldQuaternion(new THREE.Quaternion());
    fore.quaternion.copy(pq.invert().multiply(tw.multiply(wq)));
    fore.updateWorldMatrix(false, true);
  }
  const bones = {};
  for (const n of ['Spine', 'Spine01', 'Spine02', 'Head', 'neck', 'LeftArm', 'RightArm', 'Hips']) {
    const b = find(model, new RegExp(`^${n}$`, 'i')); if (b) bones[n] = { b, q: b.quaternion.clone() };
  }
  return bones;
}

export function CharacterPreview({ game }) {
  const host = useRef();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let raf = 0, alive = true, renderer, wait;
    const start = () => {
      const av = game.player?.avatar;
      if (!av?.isModel) return false;
      const el = host.current; if (!el) return true;
      const w = el.clientWidth || 260, h = el.clientHeight || 220;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#dfe8ff', '#3a2a40', 1.6));
      const key = new THREE.DirectionalLight('#fff4e6', 2.6); key.position.set(1.5, 2.5, 2.5); scene.add(key);
      const rim = new THREE.DirectionalLight('#ff6f93', 1.8); rim.position.set(-2, 1.8, -2); scene.add(rim);
      // Own studio reflections (a texture from the game's renderer can't be shared across contexts).
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      const model = cloneSkinned(av.root);
      model.position.set(0, 0, 0); model.rotation.set(0, 0, 0);
      model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
      scene.add(model);
      const bones = relax(model);
      const box = new THREE.Box3().setFromObject(model);
      const H = box.max.y - box.min.y;
      const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 50);
      // Knee-up portrait framing.
      cam.position.set(0, box.min.y + H * 0.76, H * 1.75);
      cam.lookAt(0, box.min.y + H * 0.72, 0);

      const tmp = new THREE.Quaternion(), ax = new THREE.Vector3();
      const nudge = (k, x, y, z) => { const r = bones[k]; if (!r) return; r.b.quaternion.copy(r.q); tmp.setFromEuler(new THREE.Euler(x, y, z)); r.b.quaternion.multiply(tmp); };
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const t0 = performance.now();
      const tick = () => {
        if (!alive) return;
        const t = (performance.now() - t0) / 1000;
        const br = Math.sin(t * 1.6);
        model.rotation.y = reduce ? -0.35 : -0.35 + Math.sin(t * 0.35) * 0.45;
        nudge('Spine02', br * 0.012, 0, 0);
        nudge('Spine01', br * 0.008, Math.sin(t * 0.5) * 0.02, 0);
        nudge('Head', Math.sin(t * 0.7) * 0.02, Math.sin(t * 0.43) * 0.12, 0);
        nudge('Hips', 0, 0, Math.sin(t * 0.5) * 0.012);
        renderer.render(scene, cam);
        raf = requestAnimationFrame(tick);
      };
      tick();
      setReady(true);
      return true;
    };
    if (!start()) wait = setInterval(() => { if (start()) clearInterval(wait); }, 400);
    return () => {
      alive = false; cancelAnimationFrame(raf); clearInterval(wait);
      if (renderer) { renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); }
    };
  }, []);
  return html`<div class="char-preview ${ready ? 'ready' : ''}" ref=${host} aria-hidden="true"><span class="cp-shimmer"></span></div>`;
}
