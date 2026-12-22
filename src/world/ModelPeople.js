// The expo crowd as real rigged people. Six professionally modelled characters (CC0, Grab3D —
// see assets/people/LICENSE.txt) are loaded once; every visitor, exhibitor and staff member is a
// skinned clone of one of them with its own outfit colourway, height and build, so nobody looks
// like the next person — or like the player (whose model is never used for the crowd).
//
// createPerson(look) returns the same API as the old procedural humanoid:
//   { root, update(dt, speed, { talk, listen, wave, act, pose, lookYaw }) }
// A tiny procedural stand-in shows until the models arrive, and for people far away / beyond the
// on-screen budget (updatePeople picks the nearest visible people every few frames).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createLowHumanoid } from '../player/Avatar.js';
import { stripRootMotion, buildMotions, clipSpeed, pickClip, createDriver } from '../player/rig.js';

const DIR = 'assets/people/';
// Outfit colourways: recolour one clothing hue band (from ± width, saturated pixels only) to a new
// hue/saturation/brightness, and optionally tint neutral greys (suits). Skin and hair are untouched.
const KINDS = {
  'business-woman': { fem: 1, h: 1.68, low: { frame: 'f', skin: '#e9c2a4', hair: '#1c1714', hairStyle: 'bob', jacket: '#2a2c31', shirt: '#f2f2f2', pants: '#2a2c31' },
    variants: [{}, { grey: [0.6, 0.32, 1.25], low: { jacket: '#27375a', pants: '#27375a' } }, { grey: [0.07, 0.22, 2.1], low: { jacket: '#7a6a58', pants: '#7a6a58' } }, { grey: [0.95, 0.25, 1.3], low: { jacket: '#5a2f3a', pants: '#5a2f3a' } }] },
  man: { h: 1.8, low: { frame: 'm', skin: '#e2b48e', hair: '#3a2416', hairStyle: 'quiff', jacket: '#5a6138', shirt: '#ece7dc', pants: '#26324c' },
    variants: [{}, { band: [0.2, 0.07, 0.25, 0.61, 0.9, 0.7], low: { jacket: '#2b3550' } }, { band: [0.2, 0.07, 0.25, 0.0, 0.85, 0.7], low: { jacket: '#5b2a2c' } }, { band: [0.2, 0.07, 0.25, 0.08, 0.15, 0.9], low: { jacket: '#5a5752' } }] },
  woman: { fem: 1, h: 1.7, low: { frame: 'f', skin: '#efc6a8', hair: '#7a3a22', hairStyle: 'curly', jacket: '#b85a34', shirt: '#f4f4f4', pants: '#1d2550' },
    variants: [{}, { band: [0.04, 0.05, 0.55, 0.58, 0.7, 0.75], low: { jacket: '#3d5a7a' } }, { band: [0.04, 0.05, 0.55, 0.36, 0.55, 0.8], low: { jacket: '#4d6b4a' } }, { band: [0.65, 0.07, 0.3, 0.0, 0.05, 0.45], low: { pants: '#1d1d1f' } }] },
  teacher: { h: 1.78, low: { frame: 'm', skin: '#e3b08e', hair: '#bdbdbd', hairStyle: 'bald', jacket: '#7a5a3e', shirt: '#e8e2d6', pants: '#b39a72', glasses: '#3b2a1e' },
    variants: [{}, { band: [0.24, 0.08, 0.2, 0.62, 0.8, 0.8], low: {} }, { band: [0.24, 0.08, 0.2, 0.98, 0.8, 0.8], low: {} }] },
  'woman-in-sweater': { fem: 1, h: 1.65, low: { frame: 'f', skin: '#c98e68', hair: '#2e1d14', hairStyle: 'bun', shirt: '#e0a830', pants: '#30558a' },
    variants: [{}, { band: [0.12, 0.05, 0.4, 0.98, 0.85, 0.75], low: { shirt: '#a8343a' } }, { band: [0.12, 0.05, 0.4, 0.48, 0.6, 0.7], low: { shirt: '#2f7a78' } }, { band: [0.12, 0.05, 0.4, 0.1, 0.18, 1.15], low: { shirt: '#e8dcc6' } }] },
  'elderly-man': { h: 1.74, low: { frame: 'm', skin: '#efc3a2', hair: '#d8d8d8', hairStyle: 'short', jacket: '#4f6a3a', shirt: '#efe9dc', pants: '#6e4428', glasses: '#8a8f96' },
    variants: [{}, { band: [0.26, 0.08, 0.2, 0.62, 0.7, 0.8], low: { jacket: '#2f3f5e' } }, { band: [0.26, 0.08, 0.2, 0.02, 0.6, 0.75], low: { jacket: '#5e2f30' } }] },
};
const NAMES = Object.keys(KINDS);

// ---------------------------------------------------------------------------------------------
const RECOLOUR = /* glsl */ `
uniform vec4 uBand; uniform vec3 uBandTo; uniform vec3 uGrey;
vec3 rx_rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10; return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }
vec3 rx_hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
`;
const RECOLOUR_APPLY = /* glsl */ `
#include <color_fragment>
{
  vec3 sc = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
  vec3 hsv = rx_rgb2hsv(sc);
  if (uBand.y > 0.0) {
    float d = abs(fract(hsv.x - uBand.x + 0.5) - 0.5);
    float m = (1.0 - smoothstep(uBand.y * 0.6, uBand.y, d)) * smoothstep(uBand.z * 0.7, uBand.z, hsv.y) * step(0.08, hsv.z);
    vec3 to = vec3(uBandTo.x, hsv.y * uBandTo.y, min(1.0, hsv.z * uBandTo.z));
    hsv = mix(hsv, to, m);
  }
  if (uGrey.y > 0.0) {
    float m = (1.0 - smoothstep(0.1, 0.16, hsv.y)) * smoothstep(0.06, 0.12, hsv.z) * (1.0 - smoothstep(0.62, 0.75, hsv.z));
    vec3 to = vec3(uGrey.x, max(hsv.y, uGrey.y), min(1.0, hsv.z * uGrey.z));
    hsv = mix(hsv, to, m);
  }
  diffuseColor.rgb = pow(rx_hsv2rgb(hsv), vec3(2.2));
}`;
function recoloured(base, v) {
  if (!v.band && !v.grey) return base;
  const m = base.clone();
  const band = v.band || [0, 0, 0, 0, 1, 1], grey = v.grey || [0, 0, 1];
  const u = { uBand: { value: new THREE.Vector4(band[0], band[1], band[2], 0) }, uBandTo: { value: new THREE.Vector3(band[3], band[4], band[5]) }, uGrey: { value: new THREE.Vector3(grey[0], grey[1], grey[2]) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = RECOLOUR + sh.fragmentShader.replace('#include <color_fragment>', RECOLOUR_APPLY);
  };
  m.customProgramCacheKey = () => 'rx-recolour';
  return m;
}

// ---------------------------------------------------------------------------------------------
const loader = new GLTFLoader();
const load = (f) => new Promise((res, rej) => loader.load(DIR + f, res, undefined, rej));
const templates = {};
let loaded = false;

async function loadKind(name) {
  const K = KINDS[name];
  const g = await load(name + '.glb');
  const model = g.scene, clips = g.animations.map((c) => stripRootMotion(c));
  model.updateMatrixWorld(true);
  clips.push(...buildMotions(model, clips));
  let mesh = null; model.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  mesh.material.envMapIntensity = 0.45;
  model.updateMatrixWorld(true);
  // Generous bounds (covers gestures and walking) so the renderer can frustum-cull each clone.
  mesh.computeBoundingSphere(); const sphere = mesh.boundingSphere.clone(); sphere.radius *= 1.5;
  const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
  const k = K.h / Math.max(size.y, 1e-3);
  const walk = pickClip(clips, /walk/i);
  const walkSpeed = (walk && clipSpeed(model, walk) * k) || 1.3;
  let far = null;
  // Light distant version (12k triangles, colours baked into the vertices) shares the skeleton.
  { try { const f = await load(name + '-far.glb'); f.scene.traverse((o) => { if (o.isSkinnedMesh && !far) far = o; }); far.material.envMapIntensity = 0.45; } catch { far = null; } }
  templates[name] = {
    name, model, clips, k, walkSpeed, far, sphere,
    offset: new THREE.Vector3(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k),
    mats: K.variants.map((v) => recoloured(mesh.material, v)),
    farMats: far ? K.variants.map((v) => recoloured(far.material, v)) : null,
  };
}

export const peopleReady = Promise.all(NAMES.map((n) => loadKind(n).catch((e) => console.warn('[people] could not load', n, e?.message || e))))
  .then(() => { loaded = true; const n = Object.keys(templates).length; console.info(`[people] ${n} rigged character models ready`); persons.forEach((p) => p._build()); });

// ---------------------------------------------------------------------------------------------
const persons = [];
let serial = 0;

// Choose a model that suits the person's casting (gender expression, age, outfit style).
function chooseKind(look, r) {
  const fem = look.frame === 'f';
  const senior = /#(8f|a8|c9|e0|5d)/i.test(look.hair || '') || look.hairStyle === 'bald';
  const suit = !!look.jacket && look.pants === look.jacket;
  const pool = fem
    ? (suit ? ['business-woman', 'business-woman', 'woman'] : look.jacket ? ['woman', 'business-woman', 'woman-in-sweater'] : ['woman-in-sweater', 'woman', 'business-woman'])
    : senior ? ['elderly-man', 'teacher', 'elderly-man'] : suit || look.jacket ? ['teacher', 'man', 'man'] : ['man', 'man', 'elderly-man'];
  return pool[Math.floor(r() * pool.length)];
}

class Person {
  constructor(look = {}, { seed } = {}) {
    let s = (seed ?? (++serial * 7919 + 17)) % 2147483646 + 1;
    this.r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.look = look;
    this.kind = chooseKind(look, this.r);
    const K = KINDS[this.kind];
    this.variant = Math.floor(this.r() * K.variants.length);
    this.height = (look.height || 1) * (0.97 + this.r() * 0.06);
    this.build = 0.96 + this.r() * 0.08;
    this.root = new THREE.Group();
    this.root.name = 'person';
    this.root.userData.person = this; // lets the badge system (src/player/badge.js) read look.lanyard / role
    // Distant / loading stand-in dressed like the model it stands in for.
    this.low = createLowHumanoid({ ...K.low, ...K.variants[this.variant].low, height: this.height * K.h / 1.75, badge: true });
    this.root.add(this.low);
    this.near = false; this.useFar = false; this.dist = 1e9; this.speed = 0;
    this.isModel = true;
    persons.push(this);
    if (loaded) this._build();
  }

  _build() {
    const T = templates[this.kind] || templates[NAMES.find((n) => templates[n])];
    if (!T || this.model) return;
    const model = cloneSkinned(T.model);
    let mesh = null; model.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    mesh.material = T.mats[this.variant % T.mats.length];
    mesh.boundingSphere = T.sphere.clone(); mesh.frustumCulled = true; mesh.castShadow = false; mesh.receiveShadow = true;
    if (T.far) {
      const f = new THREE.SkinnedMesh(T.far.geometry, T.farMats[this.variant % T.farMats.length]);
      f.bind(mesh.skeleton, mesh.bindMatrix);
      f.boundingSphere = T.sphere.clone(); f.receiveShadow = true; f.visible = false;
      mesh.parent.add(f); this.farMesh = f;
    }
    const holder = new THREE.Group();
    holder.add(model);
    holder.scale.set(T.k * this.height * this.build, T.k * this.height, T.k * this.height * this.build);
    holder.position.copy(T.offset).multiplyScalar(this.height);
    holder.visible = false;
    this.root.add(holder);
    this.holder = holder; this.model = model; this.mesh = mesh;
    this.drv = createDriver(model, T.clips, { walkSpeed: T.walkSpeed * this.height });
    this.neck = model.getObjectByName('neck') || model.getObjectByName('Neck');
    this.drv.update(2, 0, this.lastO || {});
  }

  /** Same signature as the procedural humanoid's update. */
  update(dt, speed = 0, o = {}) {
    this.lastO = o; this.speed = speed;
    if (!this.drv || !this.holder.visible) return;
    this.drv.update(dt, speed, o);
    if (o.lookYaw && this.neck) this.neck.rotateY(o.lookYaw * 0.5);
  }

  _show(mode) { // 'near' | 'far' | 'low'
    if (!this.holder) return;
    const model = mode !== 'low';
    this.holder.visible = model; this.low.visible = !model;
    if (this.farMesh) { this.farMesh.visible = mode === 'far'; this.mesh.visible = mode !== 'far'; }
    this.near = mode === 'near';
  }
}

export function createPerson(look, opts) { return new Person(look, opts); }

// ---------------------------------------------------------------------------------------------
// Budget: the nearest on-screen people get the full model (with shadows close up), the next ring
// the light mesh where one exists, everyone else the stand-in.
const NEAR_MAX = 26, NEAR_DIST = 30, FAR_MAX = 90, FAR_DIST = 150, SHADOW_DIST = 16;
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
    // Hysteresis (no flip-flopping at the budget edge); people on the move get priority, since a
    // static stand-in gliding along would look like it floats.
    p.rank = p.dist - (p.near ? 4 : 0) - (p.speed > 0.2 ? 12 : 0);
    _s.center.copy(_p).y += 0.9;
    if (!_frustum.intersectsSphere(_s)) { if (p.dist > 12) p._show('low'); continue; }
    cand.push(p);
  }
  cand.sort((a, b) => a.rank - b.rank);
  let near = 0, far = 0;
  for (const p of cand) {
    if (near < NEAR_MAX && p.rank < NEAR_DIST) { near++; p._show('near'); p.mesh.castShadow = p.dist < SHADOW_DIST; }
    else if (p.farMesh && far < FAR_MAX && p.dist < FAR_DIST) { far++; p._show('far'); }
    else p._show('low');
  }
}

export const peopleStats = () => ({ total: persons.length, near: persons.filter((p) => p.near).length, far: persons.filter((p) => p.holder?.visible && !p.near).length });
