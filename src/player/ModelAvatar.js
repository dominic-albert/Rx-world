// Main playable character from a professionally modelled, rigged asset (GLB/GLTF or Mixamo FBX).
// Reads assets/character/character.json, loads the model and its animation clips once, and hands
// out independent instances (the player, and the same person at home registering):
//   { root, update(dt, speed, { pose, typing }), scan(), onStep, meshes, isModel }
// Motions: walk/run come with the model (arm swing re-centred so the arms hang naturally);
// idle, sitting, typing and the badge-scan lean are generated from its own skeleton (rig.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { stripRootMotion, buildMotions, clipSpeed, pickClip, createDriver } from './rig.js';
import { rocketboxLoader, toMixamo, prepMaterials } from './rocketbox.js';

const BASE = 'assets/character/';
const at = (f) => (/^(https?:)?\/\//.test(f) || f.startsWith('/') ? f : BASE + f);

function loadFile(url) {
  const loader = /\.fbx$/i.test(url) ? new FBXLoader() : rocketboxLoader();   // GLTFLoader + meshopt decoder
  return new Promise((resolve, reject) => loader.load(url, (res) => {
    resolve(res.scene ? { scene: res.scene, animations: res.animations || [] } : { scene: res, animations: res.animations || [] });
  }, undefined, reject));
}

// FBX files come with Phong materials; switch them to PBR so they light like the rest of the scene.
function toPBR(m) {
  if (m.isMeshStandardMaterial) { m.envMapIntensity = 0.6; return m; }
  const s = new THREE.MeshStandardMaterial({
    name: m.name, map: m.map || null, normalMap: m.normalMap || null, color: m.color || new THREE.Color('#fff'),
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side,
    roughness: /shoe|leather|eye|cornea/i.test(m.name) ? 0.35 : /skin|body|face|head/i.test(m.name) ? 0.55 : 0.75,
    metalness: 0, envMapIntensity: 0.6,
  });
  if (s.map) s.map.colorSpace = THREE.SRGBColorSpace;
  return s;
}

let templatePromise = null;
async function loadTemplate() {
  const res = await fetch(BASE + 'character.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('no character.json');
  const cfg = await res.json();
  if (!cfg.model) throw new Error('character.json has no "model"');
  const main = await loadFile(at(cfg.model));
  const model = main.scene;
  const clips = [...main.animations];
  for (const [role, file] of Object.entries(cfg.animations || {})) {
    if (!file) continue;
    try {
      const a = await loadFile(at(file));
      // "clips": [names] picks named clips from a multi-clip pack (keeping their names); otherwise
      // a file's first clip takes the role's name
      // ("alias": {role: clipName} renames a pack clip, e.g. a mocap seated clip used as "sit")
      if (cfg.clips) {
        const al = cfg.alias || {}, want = [...cfg.clips, ...Object.values(al)];
        a.animations.filter((c) => want.includes(c.name)).forEach((c) => {
          for (const [r, n] of Object.entries(al)) if (n === c.name) clips.push(Object.assign(c.clone(), { name: r }));
          if (cfg.clips.includes(c.name)) clips.push(c);
        });
      }
      else a.animations.forEach((c, i) => { c.name = i === 0 ? role : `${role}-${i}`; clips.push(c); });
    }
    catch (e) { console.warn(`[character] could not load "${role}" animation ${file}:`, e.message || e); }
  }
  // Rocketbox characters: Mixamo bone names for rig.js, alpha-tested lashes
  if (cfg.rig === 'rocketbox') { toMixamo(model, clips); prepMaterials(model); }
  if (cfg.rotateY) model.rotation.y = THREE.MathUtils.degToRad(cfg.rotateY);
  model.updateMatrixWorld(true);
  clips.forEach(stripRootMotion);
  clips.push(...buildMotions(model, clips));
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; // skinned bounds are unreliable
    o.material = Array.isArray(o.material) ? o.material.map(toPBR) : toPBR(o.material);
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
  const k = (cfg.height || 1.8) / Math.max(size.y, 1e-3);
  const walk = pickClip(clips, /walk/i), run = pickClip(clips, /run|jog/i);
  const walkSpeed = cfg.walkSpeed || (walk && clipSpeed(model, walk) * k) || 1.45;
  const runSpeed = cfg.runSpeed || (run && clipSpeed(model, run) * k) || 4.6;
  console.info('[character] loaded rigged model', cfg.model, { clips: clips.map((c) => c.name), walk: +walkSpeed.toFixed(2), run: +runSpeed.toFixed(2) });
  return { model, clips, k, offset: new THREE.Vector3(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k), walkSpeed, runSpeed };
}

/** A new instance of the main character (loads the asset on first call). */
export async function loadModelAvatar() {
  templatePromise ||= loadTemplate();
  const T = await templatePromise;
  const model = cloneSkinned(T.model);
  const root = new THREE.Group(), holder = new THREE.Group();
  holder.add(model); root.add(holder);
  holder.scale.setScalar(T.k); holder.position.copy(T.offset);
  const drv = createDriver(model, T.clips, { walkSpeed: T.walkSpeed, runSpeed: T.runSpeed });
  const api = {
    root, meshes: [], isModel: true,
    clips: Object.fromEntries(Object.entries(drv.clip).map(([n, c]) => [n, c?.name || null])),
    get onStep() { return drv.onStep; }, set onStep(f) { drv.onStep = f; },
    scan: () => drv.scan(),
    update: (dt, speed, o = {}) => drv.update(dt, speed, o),
  };
  model.traverse((o) => { if (o.isMesh) api.meshes.push(o); });
  return api;
}
