// The expo crowd as real rigged people: Microsoft Rocketbox characters (MIT, © 2020 Microsoft — see
// assets/characters/rocketbox/LICENSE-ROCKETBOX.md and CREDITS.md). Each character is loaded once and
// turned into a crowd template: its head / body / hair meshes are merged into one skinned mesh with one
// texture atlas (one draw call per person, ~7–9k triangles) and the 67 face morphs are dropped (the
// crowd doesn't lip-sync). Every visitor, exhibitor and staff member is a skinned clone with its own
// height and build. The player's model is never used for the crowd.
//
// createPerson(look) returns the same API as the old procedural humanoid:
//   { root, update(dt, speed, { talk, listen, wave, act, pose, lookYaw }) }
// A tiny procedural stand-in shows until the models arrive, and for people off screen (updatePeople
// picks the nearest visible people every few frames).
import { talkMouth } from './lipSync.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createLowHumanoid } from '../player/Avatar.js';
import { stripRootMotion, buildMotions, clipSpeed, pickClip, createDriver } from '../player/rig.js';
import { rocketboxLoader, toMixamo, renameClip } from '../player/rocketbox.js';

const DIR = 'assets/characters/rocketbox/';
const CLIPS = ['idle', 'walk', 'talk', 'listen', 'wave'];
const ALIAS = { sit: 'sit_chair_idle', type: 'sit_table_idle' };

// The cast. Everyone on the show floor is business formal, smart business casual or formal national
// dress. g: 'm' | 'f' pool; w: weight in its pool; tags pick who suits a casting (suit, senior, casual);
// low: colours for the distant / loading stand-in.
const SUITM = { frame: 'm', shirt: '#f0f0f0' }, SUITF = { frame: 'f', shirt: '#f2f2f2' };
const CAST = {
  // Gulf national dress: thobe with keffiyeh and agal, or thobe with a kufi cap.
  Male_Adult_19: { g: 'm', w: 1.4, tags: 'gulf', low: { frame: 'm', skin: '#c99a76', hair: '#e9e4e4', hairStyle: 'short', jacket: '#f4f4f2', shirt: '#f4f4f2', pants: '#f4f4f2' } },
  Male_Adult_21: { g: 'm', w: 1.4, tags: 'gulf', low: { frame: 'm', skin: '#c99a76', hair: '#e9d9d9', hairStyle: 'short', jacket: '#f4f4f2', shirt: '#f4f4f2', pants: '#f4f4f2' } },
  Male_Adult_15: { g: 'm', w: 1.1, tags: 'gulf', low: { frame: 'm', skin: '#b5835e', hair: '#e8e0cc', hairStyle: 'short', jacket: '#eee8dc', shirt: '#eee8dc', pants: '#eee8dc' } },
  // Suits.
  Business_Male_01: { g: 'm', w: 1, tags: 'suit', low: { ...SUITM, skin: '#e8bfa0', hair: '#2a1d16', hairStyle: 'short', jacket: '#1f2126', pants: '#1f2126' } },
  Business_Male_02: { g: 'm', w: 1, tags: 'suit', low: { ...SUITM, skin: '#e3b896', hair: '#1c1714', hairStyle: 'short', jacket: '#26304a', pants: '#26304a' } },
  Business_Male_04: { g: 'm', w: 1, tags: 'suit senior', low: { ...SUITM, skin: '#e6b99a', hair: '#bdb6ae', hairStyle: 'bald', jacket: '#3b3e38', pants: '#2a2c2a' } },
  Business_Male_05: { g: 'm', w: 1, tags: 'suit', low: { ...SUITM, skin: '#7a5038', hair: '#141110', hairStyle: 'short', jacket: '#1d1e22', pants: '#1d1e22' } },
  Business_Male_06: { g: 'm', w: 0.8, tags: 'smart', low: { frame: 'm', skin: '#d9a985', hair: '#1c1714', hairStyle: 'short', jacket: '#f2f2f2', shirt: '#f2f2f2', pants: '#1d1e22' } },
  Business_Male_07: { g: 'm', w: 0.8, tags: 'smart senior', low: { frame: 'm', skin: '#efc4a6', hair: '#d8d8d8', hairStyle: 'short', jacket: '#eef0f4', shirt: '#eef0f4', pants: '#3e4a62' } },
  // Smart business casual.
  Male_Adult_03: { g: 'm', w: 0.8, tags: 'smart senior', low: { frame: 'm', skin: '#e8bc9c', hair: '#9c9a96', hairStyle: 'short', jacket: '#55524c', shirt: '#7a3434', pants: '#2a2a2c' } },
  Male_Adult_08: { g: 'm', w: 0.7, tags: 'casual', low: { frame: 'm', skin: '#e6b48e', hair: '#3a2416', hairStyle: 'short', jacket: '#9fbfe0', shirt: '#9fbfe0', pants: '#2b3550' } },
  Male_Adult_14: { g: 'm', w: 0.7, tags: 'casual', low: { frame: 'm', skin: '#e9bd9b', hair: '#6a4a2e', hairStyle: 'short', jacket: '#7d8079', shirt: '#7d8079', pants: '#b8a582' } },
  Business_Female_01: { g: 'f', w: 1, tags: 'suit', low: { ...SUITF, skin: '#8a5a3e', hair: '#1a1412', hairStyle: 'bob', jacket: '#1d1e22', pants: '#1d1e22' } },
  Business_Female_02: { g: 'f', w: 1, tags: 'suit', low: { ...SUITF, skin: '#efc8aa', hair: '#d8b878', hairStyle: 'bob', jacket: '#6a2a2a', pants: '#2a2020' } },
  Business_Female_03: { g: 'f', w: 1, tags: 'suit', low: { ...SUITF, skin: '#e6bfa2', hair: '#2a1d16', hairStyle: 'bob', jacket: '#7a6a5a', pants: '#5a4a3e' } },
  // Hijab with a long dress; black abaya.
  Female_Adult_06: { g: 'f', w: 0.9, tags: 'gulf', low: { frame: 'f', skin: '#d9a985', hair: '#f2f0ea', hairStyle: 'bun', jacket: '#7d7440', shirt: '#7d7440', pants: '#7d7440' } },
  Female_Adult_10: { g: 'f', w: 0.9, tags: 'gulf', low: { frame: 'f', skin: '#d9a985', hair: '#141414', hairStyle: 'bun', jacket: '#161616', shirt: '#161616', pants: '#161616' } },
  Female_Adult_09: { g: 'f', w: 0.9, tags: 'smart', low: { frame: 'f', skin: '#efc6a8', hair: '#6a4a2e', hairStyle: 'bun', jacket: '#6a5e52', shirt: '#f2f2f2', pants: '#1d1d1f' } },
  Female_Adult_14: { g: 'f', w: 0.9, tags: 'smart', low: { frame: 'f', skin: '#efc6a8', hair: '#7a5a3a', hairStyle: 'bob', jacket: '#bdb3a4', shirt: '#f2f2f2', pants: '#2a2e3a' } },
  Female_Adult_15: { g: 'f', w: 0.8, tags: 'smart', low: { frame: 'f', skin: '#efc6a8', hair: '#8a5a2e', hairStyle: 'curly', jacket: '#4a5aa0', shirt: '#4a5aa0', pants: '#1d1d1f' } },
  Female_Adult_05: { g: 'f', w: 0.6, tags: 'casual', low: { frame: 'f', skin: '#c98e68', hair: '#2e1d14', hairStyle: 'bob', jacket: '#e8a8b8', shirt: '#f2f2f2', pants: '#3e5a80' } },
  Female_Adult_11: { g: 'f', w: 0.6, tags: 'casual', low: { frame: 'f', skin: '#c98e68', hair: '#2e1d14', hairStyle: 'bob', jacket: '#4a3024', shirt: '#4a3024', pants: '#4a3024' } },
};
const NAMES = Object.keys(CAST);

// ---------------------------------------------------------------------------------------------
// Crowd template building.
const ATLAS = 1024, CELL = ATLAS / 2, PAD = 4;
const loader = rocketboxLoader();
const load = (f) => loader.loadAsync(DIR + f);

// meshoptimizer's simplifier (MIT) for the lightest tier; without it that tier keeps the full mesh.
const simplifier = import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_simplifier.module.js')
  .then(async (m) => { await m.MeshoptSimplifier.ready; return m.MeshoptSimplifier; })
  .catch((e) => { console.warn('[people] no mesh simplifier; the 20 m+ tier keeps the full mesh', e?.message || e); return null; });

/** One float geometry in the first mesh's bind space (gltfpack quantisation folded in), uv into its atlas cell. */
function plainGeometry(mesh, ref, cell) {
  const g = mesh.geometry, n = g.attributes.position.count, out = new THREE.BufferGeometry();
  // Each skin's inverse binds include its own dequantisation: ref.inv[j] · S = inv[j]  ⇒  S = ref.inv[j]⁻¹ · inv[j].
  const S = ref.skeleton.boneInverses[0].clone().invert().multiply(mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix);
  const N = new THREE.Matrix3().getNormalMatrix(S), v = new THREE.Vector3();
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
  const A = g.attributes, s = (CELL - 2 * PAD) / ATLAS;
  const remap = mesh.skeleton.bones.map((b) => Math.max(0, ref.skeleton.bones.indexOf(b))); // skins share bones, maybe not their order
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(A.position, i).applyMatrix4(S).toArray(P, i * 3);
    v.fromBufferAttribute(A.normal, i).applyMatrix3(N).normalize().toArray(Nn, i * 3);
    U[i * 2] = (cell[0] + PAD) / ATLAS + A.uv.getX(i) * s; U[i * 2 + 1] = (cell[1] + PAD) / ATLAS + A.uv.getY(i) * s;
    let t = 0; for (let c = 0; c < 4; c++) { SI[i * 4 + c] = remap[A.skinIndex.getComponent(i, c)]; t += (SW[i * 4 + c] = A.skinWeight.getComponent(i, c)); }
    if (t > 0) for (let c = 0; c < 4; c++) SW[i * 4 + c] /= t;
  }
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  out.setIndex(new THREE.Uint32BufferAttribute(Uint32Array.from(g.index.array), 1));
  return out;
}

async function buildTemplate(name, clipsBase) {
  const C = CAST[name];
  const g = await load(name + '.mid.glb');
  const model = g.scene;
  toMixamo(model);
  model.updateMatrixWorld(true);
  const meshes = []; model.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length || meshes.length > 4) throw new Error(`unexpected mesh count ${meshes.length}`);
  // The body gets the first atlas cell; then head, then the rest (hair / lashes, alpha-tested).
  meshes.sort((a, b) => rank(a) - rank(b));
  const ref = meshes[0];
  // Atlas: 2×2 cells of 512² with a small gutter; the diffuse maps only (normal / roughness maps are
  // left out: at crowd distances they cost far more memory than they add).
  const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS;
  const cx = cv.getContext('2d'); cx.fillStyle = '#808080'; cx.fillRect(0, 0, ATLAS, ATLAS);
  const cells = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]];
  const geos = meshes.map((m, i) => {
    const img = m.material.map?.image;
    if (img) { cx.clearRect(cells[i][0], cells[i][1], CELL, CELL); cx.drawImage(img, cells[i][0] + PAD, cells[i][1] + PAD, CELL - 2 * PAD, CELL - 2 * PAD); }
    return plainGeometry(m, ref, cells[i]);
  });
  for (const m of meshes) { // free the source textures (never uploaded) and morph data
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) { const t = m.material[k]; if (t) { t.image?.close?.(); t.dispose(); } }
    m.material.dispose(); m.geometry.dispose();
  }
  const geo = mergeGeometries(geos, false); geos.forEach((x) => x.dispose());
  const map = new THREE.CanvasTexture(cv); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0, alphaTest: 0.4, envMapIntensity: 0.45 });
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.name = 'crowd-body';
  ref.parent.add(mesh); mesh.bind(ref.skeleton, new THREE.Matrix4());
  for (const m of meshes) m.parent.remove(m);
  model.updateMatrixWorld(true);

  // Lightest tier (20 m+, ~12% of the triangles): a simplified index buffer over the same vertices.
  // Only used where a person is a few dozen pixels tall: up close the layered clothing pokes through.
  let tiny = null;
  const MS = await simplifier;
  if (MS) try {
    const idx = geo.index.array, [ix] = MS.simplify(idx, geo.attributes.position.array, 3, Math.floor(idx.length * 0.12 / 3) * 3, 0.04, []);
    tiny = new THREE.BufferGeometry();
    for (const [key, a] of Object.entries(geo.attributes)) tiny.setAttribute(key, a);
    tiny.setIndex(new THREE.Uint32BufferAttribute(ix, 1));
  } catch (e) { console.warn('[people] simplify failed', name, e?.message || e); tiny = null; }

  // Bounds, scale and clips.
  mesh.computeBoundingSphere(); const sphere = mesh.boundingSphere.clone(); sphere.radius *= 1.5;
  const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
  const natural = Math.min(Math.max(size.y, C.g === 'f' ? 1.55 : 1.66), C.g === 'f' ? 1.76 : 1.9);
  const k = natural / Math.max(size.y, 1e-3);
  const clips = [...clipsBase[C.g]];
  clips.push(...buildMotions(model, clips));
  const walk = pickClip(clips, /^walk$/i);
  const walkSpeed = (walk && clipSpeed(model, walk) * k) || 1.3;
  return {
    name, model, clips, k, walkSpeed, sphere, h: natural, tiny,
    offset: new THREE.Vector3(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k),
  };
}
function rank(m) {
  const n = (m.material?.name || '') + ' ' + m.name;
  return /body/i.test(n) ? 0 : /head/i.test(n) ? 1 : /opacity|hair|lash/i.test(n) ? 3 : 2;
}

async function loadClips(g) {
  const p = await load(`rocketbox-anims-${g === 'f' ? 'female' : 'male'}.glb`);
  const out = p.animations.filter((c) => CLIPS.includes(c.name));
  // Seated mocap replaces rig.js's generated seated poses (which turned the palms up on this skeleton).
  for (const [role, src] of Object.entries(ALIAS)) { const c = p.animations.find((a) => a.name === src); if (c) { const k = c.clone(); k.name = role; out.push(k); } }
  return out.map((c) => stripRootMotion(renameClip(c)));
}

const templates = {};
let loaded = false;
export const peopleReady = Promise.all([loadClips('m'), loadClips('f')])
  .then(([m, f]) => Promise.all(NAMES.map((n) => buildTemplate(n, { m, f }).then((T) => { templates[n] = T; })
    .catch((e) => console.warn('[people] could not load', n, e?.message || e)))))
  .catch((e) => console.warn('[people] could not load the clip packs', e?.message || e))
  .then(() => { loaded = true; console.info(`[people] ${Object.keys(templates).length} Rocketbox crowd characters ready`); persons.forEach((p) => p._build()); });

// ---------------------------------------------------------------------------------------------
const persons = [];
let serial = 0;

// Choose a character that suits the casting (gender expression, age, outfit style). The Gulf-dress
// characters are weighted up on purpose: Nexora draws a large Gulf delegation.
function chooseKind(look, r, street) {
  const g = look.frame === 'f' ? 'f' : 'm';
  if (look.tie) return g === 'f' ? 'Business_Female_01' : 'Business_Male_01'; // the keynote speaker: a suit and tie
  const senior = /#(8f|a8|c9|e0|5d)/i.test(look.hair || '') || look.hairStyle === 'bald';
  const suit = !!look.jacket && look.pants === look.jacket;
  const pool = NAMES.filter((n) => CAST[n].g === g).map((n) => {
    const t = CAST[n].tags; let w = CAST[n].w;
    if (suit && /suit/.test(t)) w *= 1.6;
    if (senior && /senior/.test(t)) w *= 2;
    if (street && /casual/.test(t)) w *= 1.8;
    return [n, w];
  });
  let x = r() * pool.reduce((s, [, w]) => s + w, 0);
  for (const [n, w] of pool) if ((x -= w) <= 0) return n;
  return pool[0][0];
}

class Person {
  constructor(look = {}, { seed, street = false } = {}) {
    let s = (seed ?? (++serial * 7919 + 17)) % 2147483646 + 1;
    this.r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.look = look;
    this.kind = chooseKind(look, this.r, street);
    const C = CAST[this.kind];
    this.height = (look.height || 1) * (0.97 + this.r() * 0.06);
    this.build = 0.96 + this.r() * 0.08;
    this.root = new THREE.Group();
    this.root.name = 'person';
    this.root.userData.person = this; // lets the badge system (src/player/badge.js) read look.lanyard / role
    // Distant / loading stand-in dressed like the character it stands in for.
    this.low = createLowHumanoid({ ...C.low, height: this.height * (C.g === 'f' ? 1.66 : 1.78) / 1.75, badge: true });
    this.root.add(this.low);
    this.near = false; this.dist = 1e9; this.speed = 0; this.skip = 0;
    this.isModel = true;
    persons.push(this);
    if (loaded) this._build();
  }

  _build() {
    const T = templates[this.kind] || Object.values(templates).find((t) => CAST[t.name].g === CAST[this.kind].g) || Object.values(templates)[0];
    if (!T || this.model) return;
    const model = cloneSkinned(T.model);
    const mesh = model.getObjectByName('crowd-body');
    mesh.boundingSphere = T.sphere.clone(); mesh.frustumCulled = true; mesh.castShadow = false; mesh.receiveShadow = true;
    this.fullGeo = mesh.geometry; this.tinyGeo = T.tiny || mesh.geometry;
    const holder = new THREE.Group();
    holder.add(model);
    holder.scale.set(T.k * this.height * this.build, T.k * this.height, T.k * this.height * this.build);
    holder.position.copy(T.offset).multiplyScalar(this.height);
    holder.visible = false;
    this.root.add(holder);
    this.holder = holder; this.model = model; this.mesh = mesh;
    this.drv = createDriver(model, T.clips, { walkSpeed: T.walkSpeed * this.height });
    this.neck = model.getObjectByName('Neck');
    this.drv.update(2, 0, this.lastO || {});
  }

  /** Same signature as the procedural humanoid's update. */
  update(dt, speed = 0, o = {}) {
    this.lastO = o; this.speed = speed;
    if (!this.drv || !this.holder.visible) return;
    // The lightest tier is 20 m+ away: animate it at a third of the rate (same motion, fewer updates).
    if (this.tier === 'tiny') { this.dtAcc = (this.dtAcc || 0) + dt; if (++this.skip % 3) return; dt = this.dtAcc; }
    this.dtAcc = 0;
    this.drv.update(dt, speed, o);
    if (o.lookYaw && this.neck) this.neck.rotateY(o.lookYaw * 0.5);
    if (this.tier === 'near' || this.tier === 'far') talkMouth(this.mouth ||= {}, this.model, dt, !!o.talk); // lips move while talking (lipSync.js)
  }

  // 'near' (full mesh, may cast a shadow) | 'far' (full mesh) | 'tiny' (simplified, a third of the
  // animation rate) | 'low' (stand-in). A simplified mid tier was tried: layered clothing pokes through.
  _show(mode) {
    if (!this.holder) return;
    if (this.tier === mode) return;
    this.tier = mode;
    const model = mode !== 'low';
    this.holder.visible = model; this.low.visible = !model;
    if (model) this.mesh.geometry = mode === 'tiny' ? this.tinyGeo : this.fullGeo;
    this.near = mode === 'near';
    if (!this.near) this.mesh.castShadow = false;
  }
}

export function createPerson(look, opts) { return new Person(look, opts); }

// ---------------------------------------------------------------------------------------------
// Budget: the nearest few on-screen people may cast shadows, the next ring keeps the full mesh, and
// everyone beyond gets the simplified mesh at a third of the animation rate.
// All are skinned and animated, so nobody slides along unanimated.
// Distances are metres from the camera; HYST keeps people at the budget edge from flipping.
const NEAR_MAX = 10, NEAR_DIST = 10, FAR_MAX = 28, FAR_DIST = 22, SHADOW_DIST = 7, SHADOW_MAX = 4, HYST = 1.5;
// Ranking uses a widened view (people just off-screen keep their detail while the camera turns);
// exact per-frame culling is left to the renderer via each clone's bounding sphere.
const _frustum = new THREE.Frustum(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Sphere(new THREE.Vector3(), 6);
let frame = 0;
const visibleInScene = (o) => { for (let n = o; n; n = n.parent) { if (!n.visible) return false; if (n.isScene) return true; } return false; };

// People inside the exclusion zone are hidden (e.g. around the apartment during registration).
let zone = null;
export function setPeopleExclusion(z) { zone = z; }

export function updatePeople(camera) {
  if (!loaded || (frame++ % 4)) return;
  for (const p of persons) {
    let hide = false;
    if (zone) { p.root.getWorldPosition(_p); hide = (_p.x - zone.x) ** 2 + (_p.z - zone.z) ** 2 < zone.r * zone.r; }
    if (hide !== !!p.zoneHidden) { p.zoneHidden = hide; p.root.visible = !hide; }
  }
  _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const cand = [];
  for (const p of persons) {
    if (!p.holder) continue;
    if (!visibleInScene(p.root)) { p._show('low'); continue; }
    p.root.getWorldPosition(_p);
    p.dist = _p.distanceTo(camera.position);
    p.rank = p.dist - (p.tier === 'near' ? HYST : 0);
    _s.center.copy(_p).y += 0.9;
    // Off screen (beyond arm's reach): the unanimated stand-in, which costs nothing while culled. The
    // ranking frustum is widened (6 m spheres), so people get their model back before they appear.
    if (!_frustum.intersectsSphere(_s)) { if (p.dist > 6) p._show('low'); continue; }
    cand.push(p);
  }
  cand.sort((a, b) => a.rank - b.rank);
  let near = 0, far = 0, shadows = 0;
  for (const p of cand) {
    if (near < NEAR_MAX && p.rank < NEAR_DIST) { near++; p._show('near'); p.mesh.castShadow = shadows < SHADOW_MAX && p.dist < SHADOW_DIST && !!++shadows; }
    else if (far < FAR_MAX && p.dist - (p.tier === 'far' ? HYST : 0) < FAR_DIST) { far++; p._show('far'); }
    else p._show('tiny');
  }
}

export const peopleStats = () => { const c = { total: persons.length, near: 0, far: 0, tiny: 0, low: 0 }; for (const p of persons) if (p.tier) c[p.tier]++; return c; };
