// Procedural skinned human. Body parts are modelled from primitives in a relaxed bind pose,
// tinted with vertex colours and merged into ONE SkinnedMesh driven by a 19-bone skeleton,
// so every person is a single draw call. Joints (shoulders, elbows, knees, waist, neck) are
// weight-blended between bones so limbs bend smoothly. Idle / walk / run / talk are code-driven.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { radialTexture } from '../world/textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Skeleton in bind pose (world-space joint positions, metres). +Z is forward, +X is the person's left.
const BIND = {
  root: [0, 0, 0], hips: [0, 0.97, 0], spine: [0, 1.07, 0], chest: [0, 1.24, 0], neck: [0, 1.5, 0], head: [0, 1.57, 0],
  eyeL: [0.034, 1.672, 0.083], eyeR: [-0.034, 1.672, 0.083],
  upperArmL: [0.232, 1.43, 0], foreArmL: [0.24, 1.155, 0], handL: [0.243, 0.905, 0],
  upperArmR: [-0.232, 1.43, 0], foreArmR: [-0.24, 1.155, 0], handR: [-0.243, 0.905, 0],
  thighL: [0.095, 0.94, 0], shinL: [0.095, 0.52, 0], footL: [0.095, 0.085, 0],
  thighR: [-0.095, 0.94, 0], shinR: [-0.095, 0.52, 0], footR: [-0.095, 0.085, 0],
};
const PARENT = {
  hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', eyeL: 'head', eyeR: 'head',
  upperArmL: 'chest', foreArmL: 'upperArmL', handL: 'foreArmL', upperArmR: 'chest', foreArmR: 'upperArmR', handR: 'foreArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
};
const NAMES = Object.keys(BIND);
const IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, envMapIntensity: 0.38 });
// Physically based shading with per-part roughness (polished shoes, soft skin, matte wool), a
// fine fabric weave on cloth that fades out with distance, and only a faint rim for separation.
MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = 'attribute float rough;\nvarying float vRough;\nvarying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRough = rough; vObj = position;');
  sh.fragmentShader = 'varying float vRough;\nvarying vec3 vObj;\n' + sh.fragmentShader
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wp = vObj * 1100.0;
      float weave = sin(wp.x + wp.y) * sin(wp.y - wp.z);
      float wfade = clamp(1.0 - length(fwidth(wp)) * 0.25, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 + weave * 0.05 * wfade * step(0.62, vRough);`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float rim = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * 0.22;`);
};
MAT.customProgramCacheKey = () => 'rx-avatar';
const TOON_HEAD = 1.1, HEAD_Y = 1.57; // gently stylised head scale about the head joint (natural proportions)
const tmpColor = new THREE.Color();

// Smooth surface of revolution through control points [radius, y] (absolute y).
function lathe(pts, radial, rows) {
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
  const p = curve.getPoints(rows).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  p[0].x = 0; p[p.length - 1].x = 0; // closed ends
  return new THREE.LatheGeometry(p, radial);
}
const sphere = (r, seg, ...rest) => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.75)), ...rest);

// Builds the merged geometry for one look. q = quality multiplier (1 = full, ~0.4 = distant LOD).
function buildGeometry(o, q = 1) {
  const parts = [];
  const R = (n) => Math.max(6, Math.round(n * q));
  const smooth = (t) => t * t * (3 - 2 * t);
  const c = (hex) => new THREE.Color(hex);
  const darker = (hex, k = 0.75) => '#' + c(hex).multiplyScalar(k).getHexString();

  /**
   * Adds a primitive, tinted by `color` (hex or fn(x,y,z) -> hex), skinned to `bone`.
   * blends: [{ bone, a, b, max }] — weight toward that bone ramps 0→max as world y goes a→b.
   */
  const skinSet = new Set([o.skin]);
  const roughOf = (color) => typeof color !== 'string' ? 0.72 : skinSet.has(color) ? 0.58 : color === o.shoes ? 0.3 : color === o.hair ? 0.55 : color === '#f8f5f0' || color === '#080808' || color === o.eyes ? 0.08 : 0.72;
  const add = (geo, color, bone, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], blends = [], rough } = {}) => {
    geo.deleteAttribute('uv');
    if (!geo.index) { const n0 = geo.attributes.position.count; geo.setIndex([...Array(n0).keys()]); } // all parts indexed for merging
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    // Cartoon proportions: the whole head (and eyes) is enlarged about the neck joint.
    if (HS !== 1 && (bone === 'head' || bone === 'eyeL' || bone === 'eyeR')) { geo.translate(0, -HEAD_Y, 0); geo.scale(HS, HS, HS); geo.translate(0, HEAD_Y, 0); }
    const n = geo.attributes.position.count, p = geo.attributes.position;
    const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const fixed = typeof color === 'function' ? null : c(color);
    const cache = new Map();
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let cc = fixed;
      if (!cc) { const h = color(x, y, z); cc = cache.get(h) || cache.set(h, c(h)).get(h); }
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
      si[i * 4] = IDX[bone]; sw[i * 4] = 1;
      let best = 0, bb = null;
      for (const bl of blends) {
        const t = smooth(Math.min(1, Math.max(0, (y - bl.a) / (bl.b - bl.a)))) * (bl.max ?? 1);
        if (t > best) { best = t; bb = bl.bone; }
      }
      if (bb) { si[i * 4 + 1] = IDX[bb]; sw[i * 4] = 1 - best; sw[i * 4 + 1] = best; }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('rough', new THREE.BufferAttribute(new Float32Array(n).fill(rough ?? roughOf(color)), 1));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    parts.push(geo);
  };

  const fem = o.frame === 'f';
  const bw = o.build || 1;                                   // body width: 0.9 slim … 1.2 broad
  const sx = (fem ? 0.9 : 1) * bw, hx = (fem ? 1.07 : 1) * (0.5 + bw * 0.5);
  const belly = Math.max(1, 1 + (bw - 1) * 1.1);           // fuller waist on broader builds
  const HS = o.toon ? TOON_HEAD : 1, ES = 1;
  const armX = 0.236 * (0.4 + bw * 0.6);
  const top = o.jacket || o.shirt;
  const legC = o.skirt ? o.skin : o.pants;
  const beltC = darker(o.pants, 0.55);

  // --- Torso: one smooth shell from hips to neck, clothing painted per vertex ---
  const torsoPts = o.jacket
    ? [[0, 0.755], [0.166, 0.76], [0.175, 0.85], [0.172, 0.95], [0.162 * belly, 1.04], [0.155 * belly, 1.11], [0.16 * belly, 1.19], [0.172, 1.28], [0.184, 1.36], [0.187, 1.42], [0.176, 1.47], [0.142, 1.505], [0.07, 1.53], [0, 1.535]]
    : [[0, 0.97], [0.157, 0.975], [0.155 * belly, 1.04], [0.151 * belly, 1.11], [0.158 * belly, 1.19], [0.171, 1.28], [0.183, 1.36], [0.186, 1.42], [0.175, 1.47], [0.142, 1.505], [0.07, 1.53], [0, 1.535]];
  // Blend the waist smoothly into the hips (no step between torso and pelvis).
  const hipK = hx / sx;
  for (const pt of torsoPts) { const k = Math.min(1, Math.max(0, (pt[1] - 0.96) / 0.2)); pt[0] *= hipK + (1 - hipK) * smooth(k); }
  const zs = 0.66 * (0.7 + belly * 0.3);
  // Torso radius at height y (from the profile) and the front surface depth at (x, y).
  const radAt = (y) => { for (let i = 1; i < torsoPts.length; i++) { const [r0, y0] = torsoPts[i - 1], [r1, y1] = torsoPts[i]; if (y >= y0 && y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 0.15; };
  const surfZ = (x, y) => { const r = radAt(y); const flat = y < 1.0 ? 0.84 + 0.16 * smooth(Math.max(0, (y - 0.76) / 0.24)) : 1; return flat * r * zs * Math.sqrt(Math.max(0, 1 - (x / (r * sx)) ** 2)); };
  const vTop = 1.475, vBot = o.jacket ? 1.09 : 1.27, vHalf = 0.068;
  const tieC = o.tie && ((x, y) => {
    if (o.tiePattern !== 'plaid') return o.tie;
    const a = Math.floor((y + x) * 130) % 3 === 0, b = Math.floor((y - x) * 130) % 3 === 0;
    return a && b ? darker(o.tie, 0.62) : a || b ? darker(o.tie, 0.8) : o.tie;
  });
  const torsoColor = (x, y, z) => {
    const ax = Math.abs(x) / sx;
    const tieW = 0.011 + (1.46 - y) * 0.028;
    if (o.jacket) {
      if (z > 0.03 && y > vBot && y < vTop + 0.04) {
        const w = vHalf * (y - vBot) / (vTop - vBot);
        if (ax < w) return o.tie && ax < tieW && y < 1.47 ? tieC(x, y) : o.shirt;
        if (ax < w + 0.03) return darker(o.jacket, y > 1.34 && ax > w + 0.022 ? 0.7 : 0.86); // notched lapel
      }
      // Cutaway below the lowest button: shirt, belt, then trousers show through.
      if (z > 0.03 && y < 0.985 && ax < (0.985 - y) * 0.62) return y > 0.952 ? beltC : o.pants;
      if (z > 0.03 && ax < 0.0035 && y < vBot) return darker(o.jacket, 0.55); // front edge
      if (z < -0.05 && ax < 0.003 && y < 0.88) return darker(o.jacket, 0.55); // back vent
      return o.jacket;
    }
    if (y < 1.03) return o.pants;
    if (y < 1.062) return beltC;
    if (o.tie && z > 0.03 && ax < tieW && y > 1.1 && y < 1.47) return tieC(x, y);
    if (z > 0.03 && ax < 0.006 && y > 1.1) return darker(o.shirt, 0.82); // placket
    if (o.sleeves === 'short' && y > 1.44 && Math.abs(x) > 0.15) return o.shirt;
    return o.shirt;
  };
  const torsoGeo = lathe(torsoPts, R(56), R(48));
  { const tp = torsoGeo.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); if (y < 1.0) tp.setZ(i, tp.getZ(i) * (0.84 + 0.16 * smooth(Math.max(0, (y - 0.76) / 0.24)))); } }
  add(torsoGeo, torsoColor, 'spine', {
    scale: [sx, 1, zs],
    blends: [{ bone: 'hips', a: 1.05, b: 0.96 }, { bone: 'chest', a: 1.16, b: 1.3 }],
  });
  // Pelvis / seat (hidden under the jacket hem, visible as trousers otherwise)
  add(lathe([[0, 0.8], [0.1, 0.81], [0.15 * hx, 0.88], [0.156 * hx, 0.96], [0.15 * hx, 1.03], [0, 1.035]], R(28), R(10)), o.pants, 'hips', { scale: o.jacket ? [0.94, 1, 0.58] : [0.97, 1, 0.6] });
  if (o.skirt) add(lathe([[0, 1.0], [0.166 * hx, 0.99], [0.19 * hx, 0.85], [0.235 * hx, 0.6], [0.24 * hx, 0.57], [0, 0.565]], R(28), R(12)), o.pants, 'hips', { scale: [1, 1, 0.82] });
  // Tailoring details: buttons, flap pockets, breast pocket welt, belt buckle, tie knot, collar points.
  const onFront = (x, y, d = 0.002) => [x, y, surfZ(x, y) + d];
  if (o.jacket) {
    for (const by of [1.075, 0.995]) add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, R(12)), '#1d1b19', 'spine', { pos: onFront(0, by), rot: [Math.PI / 2, 0, 0], rough: 0.35, blends: [{ bone: 'hips', a: 1.05, b: 0.96 }] });
    for (const s of [1, -1]) {
      const px = s * 0.1 * sx, py = 0.905;
      add(new THREE.BoxGeometry(0.105, 0.03, 0.008), darker(o.jacket, 0.9), 'hips', { pos: onFront(px, py, 0.003), rot: [0, Math.atan2(-px, 0.16) * 0.9, 0] });
    }
    add(new THREE.BoxGeometry(0.07, 0.011, 0.005), darker(o.jacket, 0.78), 'chest', { pos: onFront(0.098 * sx, 1.335, 0.002), rot: [0, -0.5, 0] });
  } else {
    add(new THREE.BoxGeometry(0.032, 0.024, 0.006), '#b9b3a6', 'hips', { pos: onFront(0, 1.046, 0.002), rough: 0.25 });
  }
  if (o.tie) add(sphere(0.016, R(12)), o.tie, 'chest', { pos: [0, 1.475, surfZ(0, 1.47) + 0.004], scale: [1, 1.15, 0.6] });
  for (const s of [1, -1]) add(new THREE.BoxGeometry(0.022, 0.03, 0.004), o.shirt, 'chest', { pos: [s * 0.017, 1.492, 0.066], rot: [-0.3, s * 0.35, s * 0.45] });

  // Neck + collar
  add(lathe([[0, 1.47], [0.058, 1.48], [0.052, 1.54], [0.05, 1.6], [0, 1.61]], R(16), R(8)), o.skin, 'neck', { scale: [1, 1, 0.95], blends: [{ bone: 'chest', a: 1.52, b: 1.48 }, { bone: 'head', a: 1.56, b: 1.6 }] });
  add(new THREE.CylinderGeometry(0.066, 0.072, 0.05, R(20), 1, true), o.shirt, 'chest', { pos: [0, 1.505, 0.002], scale: [1, 1, 0.92] });

  if (o.badge) {
    for (const s of [1, -1]) add(new THREE.CapsuleGeometry(0.004, 0.19, 3, 6), o.lanyard || '#ff3d6e', 'chest', { pos: [s * 0.026, 1.39, 0.129], rot: [0.08, 0, -s * 0.25] });
    const bz = 0.121 * (0.7 + belly * 0.3);
    add(new THREE.BoxGeometry(0.072, 0.098, 0.005), '#f6f7f9', 'chest', { pos: [0, 1.25, bz] });
    add(new THREE.BoxGeometry(0.072, 0.022, 0.006), o.lanyard || '#0b1f3a', 'chest', { pos: [0, 1.288, bz + 0.001] });
  }

  // --- Head & face ---
  const hs = R(26);
  add(sphere(0.1, hs), o.skin, 'head', { pos: [0, 1.685, -0.008], scale: [0.88, 1.03, 1] });
  add(sphere(0.084, hs), o.skin, 'head', { pos: [0, 1.632, 0.018], scale: [0.86, 1.02, 0.97] });
  add(sphere(0.034, R(12)), o.skin, 'head', { pos: [0, 1.585, 0.058], scale: [1.15, 0.8, 0.95] }); // chin
  if (!fem) for (const s of [1, -1]) add(sphere(0.036, R(12)), o.skin, 'head', { pos: [s * 0.05, 1.598, 0.018], scale: [0.9, 0.85, 1.1] }); // jaw angles
  add(sphere(0.045, R(14)), o.skin, 'head', { pos: [0, 1.699, 0.06], scale: [1.4, 0.24, 0.45] }); // brow ridge
  const blush = '#' + c(o.skin).lerp(c('#d9786a'), 0.06).getHexString();
  skinSet.add(blush);
  for (const s of [1, -1]) add(sphere(0.026, R(12)), blush, 'head', { pos: [s * 0.041, 1.636, 0.048], scale: [1, 0.85, 0.8] }); // cheeks
  const skinD = darker(o.skin, 0.9); skinSet.add(skinD);
  add(new THREE.CylinderGeometry(0.0095, 0.021, 0.056, R(12)), o.skin, 'head', { pos: [0, 1.654, 0.102], rot: [0.34, 0, 0], scale: [1, 1, 0.85] }); // nose bridge
  add(sphere(0.0165, R(12)), o.skin, 'head', { pos: [0, 1.629, 0.113], scale: [1, 0.95, 0.95] }); // nose tip
  for (const s of [1, -1]) {
    add(sphere(0.0095, 8), skinD, 'head', { pos: [s * 0.0135, 1.626, 0.105] }); // nostril wing
    add(sphere(0.027, 10), skinD, 'head', { pos: [s * 0.087, 1.663, -0.004], scale: [0.36, 1, 0.72] }); // ear
    const eye = s > 0 ? 'eyeL' : 'eyeR';
    const [ex, ey] = BIND[eye], ez = 0.086;
    // Almond-shaped eye: a slightly flattened eyeball with a proportionate iris.
    add(sphere(0.0165, 14), '#f8f5f0', eye, { pos: [ex, ey, ez], scale: [1, 0.8, 1] });
    add(sphere(0.0112, 12), o.eyes || '#4a3424', eye, { pos: [ex, ey, ez + 0.0082], scale: [1, 0.92, 1] });
    add(sphere(0.0052, 8), '#080808', eye, { pos: [ex, ey, ez + 0.0148] });
    add(sphere(0.0018, 6), '#ffffff', eye, { pos: [ex + 0.004, ey + 0.004, ez + 0.0196 * ES] }); // catch-light
    add(sphere(0.019, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), skinD, eye, { pos: [ex, ey + 0.001, ez - 0.001] }); // upper lid
    const browC = o.hair === '#c9c9c9' || o.hair === '#e0ddd6' ? darker(o.hair, 0.8) : darker(o.hair, 0.9);
    add(new THREE.CapsuleGeometry(0.0058, 0.026, 4, 8), browC, 'head', { pos: [s * 0.03, 1.7, 0.1], rot: [0.25, 0, Math.PI / 2 - s * 0.05] }); // brow (inner)
    add(new THREE.CapsuleGeometry(0.0048, 0.018, 4, 8), browC, 'head', { pos: [s * 0.054, 1.697, 0.087], rot: [0.25, s * 0.5, Math.PI / 2 + s * 0.3] }); // brow (tail)
    if (!fem && ['short', 'quiff', 'buzz', 'curly'].includes(o.hairStyle || 'short')) add(new THREE.CapsuleGeometry(0.009, 0.03, 4, 8), o.hair, 'head', { pos: [s * 0.084, 1.648, 0.022], scale: [0.6, 1, 1] }); // sideburn
  }
  // Mouth: soft upper + lower lip with a slight, friendly upturn at the corners.
  const lipC = o.lips || '#' + c(o.skin).lerp(c('#9c4a44'), 0.35).multiplyScalar(0.86).getHexString();
  add(new THREE.CapsuleGeometry(0.0055, 0.026, 4, 10), darker(lipC, 0.9), 'head', { pos: [0, 1.6125, 0.099], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.7] });
  add(new THREE.CapsuleGeometry(0.0062, 0.02, 4, 10), lipC, 'head', { pos: [0, 1.6045, 0.097], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.75] });
  for (const s of [1, -1]) add(sphere(0.0036, 8), darker(lipC, 0.7), 'head', { pos: [s * 0.0185, 1.6115, 0.093] }); // corners

  // Facial hair
  if (o.beard) {
    const bc = o.beard === 'stubble' ? '#' + c(o.skin).lerp(c(o.hair), 0.45).getHexString() : o.hair;
    add(sphere(0.092, hs, 0, Math.PI, Math.PI * 0.5, Math.PI * 0.34), bc, 'head', { pos: [0, 1.64, 0.008], scale: [0.88, 1.02, 1.0] });
    if (o.beard !== 'stubble') add(new THREE.CapsuleGeometry(0.0075, 0.03, 4, 10), bc, 'head', { pos: [0, 1.619, 0.104], rot: [0, 0, Math.PI / 2] }); // moustache
  }
  if (o.moustache) {
    // Full moustache with drooping ends, plus an optional short trimmed chin beard.
    for (const s of [1, -1]) {
      add(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 10), o.hair, 'head', { pos: [s * 0.012, 1.6205, 0.104], rot: [0, -s * 0.35, Math.PI / 2 + s * 0.22] });
      add(new THREE.CapsuleGeometry(0.006, 0.016, 4, 8), o.hair, 'head', { pos: [s * 0.029, 1.614, 0.094], rot: [0, -s * 0.7, s * 0.6] });
    }
    if (o.moustache === 'beard') add(sphere(0.026, R(12)), o.hair, 'head', { pos: [0, 1.578, 0.066], scale: [1.25, 0.75, 0.75] });
  }
  // Glasses
  if (o.glasses) {
    for (const s of [1, -1]) {
      add(new THREE.TorusGeometry(0.0205, 0.0026, 6, R(18)), o.glasses, 'head', { pos: [s * 0.034, 1.671, 0.107], scale: [1.12, 0.86, 1] });
      add(new THREE.CapsuleGeometry(0.0018, 0.085, 3, 6), o.glasses, 'head', { pos: [s * 0.058, 1.676, 0.062], rot: [Math.PI / 2, 0, 0] });
    }
    add(new THREE.CapsuleGeometry(0.0022, 0.012, 3, 6), o.glasses, 'head', { pos: [0, 1.676, 0.108], rot: [0, 0, Math.PI / 2] });
  }

  // --- Hair ---
  const style = o.hairStyle || 'short';
  const capScale = style === 'buzz' ? [0.9, 1.0, 1.02] : [0.94, 1.03, 1.05];
  if (style !== 'bald' && style !== 'hijab' && style !== 'afro') add(sphere(0.106, hs, 0, Math.PI * 2, 0, Math.PI * 0.55), o.hair, 'head', { pos: [0, 1.688, -0.01], rot: [-0.38, 0, 0], scale: capScale });
  if (style === 'bald') add(sphere(0.104, hs, Math.PI / 2 + 1.25, Math.PI * 2 - 2.5, Math.PI * 0.42, Math.PI * 0.2), o.hair, 'head', { pos: [0, 1.684, -0.008], scale: [0.9, 1.03, 1.02] });
  if (style === 'afro') add(sphere(0.138, hs, 0, Math.PI * 2, 0, Math.PI * 0.56), o.hair, 'head', { pos: [0, 1.69, -0.025], rot: [-0.42, 0, 0], scale: [1.02, 1.0, 1.02] });
  if (style === 'curly') {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, rr = k % 2 ? 0.07 : 0.045;
      add(sphere(0.032, R(10)), o.hair, 'head', { pos: [Math.sin(a) * rr, 1.765 + (k % 3) * 0.008, -0.012 + Math.cos(a) * rr * 0.95] });
    }
  }
  if (style === 'ponytail') {
    add(new THREE.CapsuleGeometry(0.03, 0.15, 4, R(10)), o.hair, 'head', { pos: [0, 1.61, -0.128], rot: [0.28, 0, 0] });
    add(sphere(0.022, R(10)), o.scarf || darker(o.hair, 0.7), 'head', { pos: [0, 1.7, -0.11] });
  }
  if (style === 'bob') {
    add(sphere(0.112, hs, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.3), o.hair, 'head', { pos: [0, 1.672, -0.016], scale: [0.98, 1.0, 1.04] });
    add(sphere(0.112, hs, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.62, Math.PI * 0.12), o.hair, 'head', { pos: [0, 1.672, -0.016], scale: [0.98, 1.0, 1.04] });
  }
  if (style === 'hijab') {
    const sc = o.scarf || '#2f4858';
    add(sphere(0.122, hs, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, Math.PI * 0.8), sc, 'head', { pos: [0, 1.668, -0.012], scale: [0.94, 1.04, 1.0] });
    add(lathe([[0, 1.62], [0.078, 1.6], [0.1, 1.52], [0.17, 1.43], [0.205, 1.36], [0.19, 1.33], [0, 1.33]], R(28), R(12)), sc, 'neck', { scale: [sx * 1.02, 1, 0.82], blends: [{ bone: 'chest', a: 1.52, b: 1.42 }, { bone: 'head', a: 1.57, b: 1.61 }] });
  }
  if (style === 'short') add(sphere(0.062, R(14)), o.hair, 'head', { pos: [0.012, 1.77, 0.03], scale: [1.4, 0.45, 1.05] });
  if (style === 'quiff') {
    // swept-up front with a side part, like a cartoon leading man
    // swept-up front with volume, a side part and strands combed back
    add(sphere(0.058, R(16)), o.hair, 'head', { pos: [0.006, 1.768, 0.05], rot: [-0.55, 0, 0.12], scale: [1.45, 0.5, 0.95] });
    add(sphere(0.04, R(14)), o.hair, 'head', { pos: [-0.026, 1.777, 0.074], rot: [-0.75, 0, -0.1], scale: [1.2, 0.5, 0.85] });
    for (let k = 0; k < 5; k++) add(new THREE.CapsuleGeometry(0.009, 0.06, 3, 8), darker(o.hair, 0.86 + (k % 2) * 0.1), 'head', { pos: [-0.04 + k * 0.02, 1.772 - Math.abs(k - 2) * 0.006, 0.012], rot: [1.4, 0, (k - 2) * 0.12] });
  }
  if (style === 'long') {
    add(new THREE.CapsuleGeometry(0.085, 0.2, 4, R(14)), o.hair, 'head', { pos: [0, 1.585, -0.068], scale: [1.12, 1, 0.5] });
    for (const s of [1, -1]) add(new THREE.CapsuleGeometry(0.03, 0.13, 4, R(10)), o.hair, 'head', { pos: [s * 0.084, 1.605, -0.015] });
  }
  if (style === 'bun') add(sphere(0.048, R(14)), o.hair, 'head', { pos: [0, 1.755, -0.075] });

  // --- Arms: one continuous shell shoulder→wrist, elbow weight-blended ---
  const armPts = [[0, 0.895], [0.034, 0.9], [0.037, 0.935], [0.045, 1.0], [0.048, 1.07], [0.044, 1.15], [0.047, 1.2], [0.054, 1.28], [0.058, 1.35], [0.058, 1.4], [0.044, 1.44], [0, 1.452]];
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', x = s * armX;
    const armColor = (px, y) => {
      if (o.sleeves === 'short') return y > 1.3 ? o.shirt : o.skin;
      if (o.jacket && y < 0.93) return o.shirt; // shirt cuff
      return top;
    };
    add(lathe(armPts, R(20), R(24)), armColor, 'upperArm' + L, {
      pos: [x, 0, 0], scale: [(0.7 + bw * 0.3) * (o.jacket ? 1.1 : 1), 1, 0.92 * (0.7 + bw * 0.3) * (o.jacket ? 1.1 : 1)],
      blends: [{ bone: 'foreArm' + L, a: 1.2, b: 1.11 }, { bone: 'chest', a: 1.4, b: 1.475, max: 0.45 }],
    });
    // Shoulder: a long, low ellipsoid from the collar out over the top of the arm, so the
    // trapezius slopes smoothly into the deltoid instead of the arm reading as a separate tube.
    // Shoulder line: a squashed capsule from the collar out to the shoulder point (tailored, padded).
    add(new THREE.CapsuleGeometry(0.048, 0.15 * sx, 4, R(16)), top, 'chest', { pos: [s * 0.15 * sx, 1.447, -0.004], rot: [0, 0, -s * 1.87], scale: [1, 1, 1.75 * (0.7 + belly * 0.3)], blends: [{ bone: 'upperArm' + L, a: 1.44, b: 1.37, max: 0.5 }] });
    add(sphere(0.05, R(16)), top, 'upperArm' + L, { pos: [x - s * 0.008, 1.37, 0], scale: [0.92, 1.05, 0.88], blends: [{ bone: 'chest', a: 1.38, b: 1.45, max: 0.5 }] }); // deltoid
    // Hand: palm, four fingers, thumb (palm faces the thigh)
    const hx2 = s * (armX + 0.007);
    add(new THREE.CapsuleGeometry(0.019, 0.045, 4, R(10)), o.skin, 'hand' + L, { pos: [hx2, 0.855, 0.004], scale: [0.85, 1, 1.75] });
    [-0.024, -0.008, 0.008, 0.023].forEach((fz, k) => {
      const len = [0.04, 0.05, 0.052, 0.046][k];
      add(new THREE.CapsuleGeometry(0.0085, len, 4, R(8)), o.skin, 'hand' + L, { pos: [hx2, 0.812 - len * 0.3, fz + 0.004], rot: [0.32, 0, 0] });
    });
    add(new THREE.CapsuleGeometry(0.0098, 0.032, 3, 6), o.skin, 'hand' + L, { pos: [hx2 - s * 0.012, 0.852, 0.038], rot: [0.55, 0, s * 0.35] });
  }

  // --- Hand-held props ---
  if (o.prop === 'phone') {
    add(new THREE.BoxGeometry(0.008, 0.14, 0.07), '#15171c', 'handR', { pos: [-(armX + 0.007) + 0.024, 0.83, 0.012] });
    add(new THREE.BoxGeometry(0.002, 0.128, 0.062), '#3d6fb8', 'handR', { pos: [-(armX + 0.007) + 0.0285, 0.83, 0.012] });
  }
  if (o.prop === 'coffee') {
    add(lathe([[0, 0.775], [0.03, 0.775], [0.038, 0.885], [0, 0.885]], R(14), 4), '#f3efe6', 'handL', { pos: [armX - 0.028, 0, 0.012] });
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.016, R(14)), '#4a2e22', 'handL', { pos: [armX - 0.028, 0.892, 0.012] });
    add(new THREE.CylinderGeometry(0.0395, 0.0395, 0.03, R(14), 1, true), '#b07a4a', 'handL', { pos: [armX - 0.028, 0.83, 0.012] });
  }
  if (o.prop === 'briefcase') {
    const hxR = -(armX + 0.007), leather = o.caseColor || '#7b4125';
    add(new RoundedBoxGeometry(0.09, 0.29, 0.4, 3, 0.022), leather, 'handR', { pos: [hxR - 0.01, 0.62, 0.0], rough: 0.42 });
    add(new RoundedBoxGeometry(0.094, 0.12, 0.404, 2, 0.02), darker(leather, 0.82), 'handR', { pos: [hxR - 0.01, 0.705, 0.0], rough: 0.42 }); // flap
    add(new THREE.BoxGeometry(0.098, 0.05, 0.02), '#c9a35a', 'handR', { pos: [hxR - 0.01, 0.66, 0.0], rough: 0.2 }); // clasp
    add(new THREE.TorusGeometry(0.04, 0.008, 6, 14, Math.PI), darker(leather, 0.7), 'handR', { pos: [hxR - 0.01, 0.765, 0], rot: [0, Math.PI / 2, 0], rough: 0.42 }); // handle
  }
  if (o.watch) {
    add(new THREE.CylinderGeometry(0.038, 0.038, 0.016, R(14), 1, true), '#2a2622', 'foreArmL', { pos: [armX, 0.912, 0], rough: 0.35 });
    add(new THREE.CylinderGeometry(0.015, 0.015, 0.008, R(14)), '#c9a35a', 'foreArmL', { pos: [armX + 0.039, 0.912, 0], rot: [0, 0, Math.PI / 2], rough: 0.15 });
  }
  if (o.prop === 'backpack' || o.backpack) {
    const bp = o.backpack || '#3a4250';
    add(sphere(1, R(16)), bp, 'chest', { pos: [0, 1.25, -0.115 * (0.7 + belly * 0.3) - 0.055], scale: [0.15 * sx, 0.19, 0.07] });
    for (const s of [1, -1]) add(new THREE.CapsuleGeometry(0.009, 0.2, 3, 8), darker(bp, 0.7), 'chest', { pos: [s * 0.1 * sx, 1.36, 0.0], rot: [0, 0, 0], scale: [1, 1, 1] });
  }

  // --- Legs: one continuous shell hip→ankle, knee weight-blended ---
  const legPts = [[0, 0.075], [0.038, 0.08], [0.042, 0.13], [0.05, 0.2], [0.059, 0.29], [0.062, 0.35], [0.057, 0.43], [0.053, 0.5], [0.058, 0.56], [0.07, 0.63], [0.082, 0.73], [0.09, 0.83], [0.094, 0.91], [0.086, 0.97], [0, 0.99]];
  // Trousers fall straight from the knee to a slight break over the shoe.
  const trouserPts = [[0, 0.04], [0.054, 0.042], [0.063, 0.07], [0.064, 0.15], [0.064, 0.28], [0.065, 0.4], [0.067, 0.5], [0.073, 0.6], [0.082, 0.72], [0.09, 0.83], [0.094, 0.91], [0.086, 0.97], [0, 0.99]];
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', x = s * 0.095 * hx;
    const crease = '#' + c(o.pants).multiplyScalar(1.12).getHexString();
    const legColor = (px, y, pz) => (o.skirt ? (y < 0.6 ? o.skin : o.pants) : pz > 0.045 && Math.abs(px - x) < 0.0035 && y < 0.8 ? crease : o.pants);
    add(lathe(o.skirt ? legPts : trouserPts, R(20), R(30)), legColor, 'thigh' + L, {
      pos: [x, 0, 0], scale: [1, 1, 0.96],
      blends: [{ bone: 'shin' + L, a: 0.58, b: 0.47 }, { bone: 'hips', a: 0.86, b: 0.97, max: 0.55 }],
    });
    // Shoe: rounded upper + sole + heel
    add(sphere(1, R(16)), o.shoes, 'foot' + L, { pos: [x, 0.045, 0.045], scale: [0.05, 0.042, 0.135] });
    add(sphere(1, R(16)), o.shoes, 'foot' + L, { pos: [x, 0.055, -0.025], scale: [0.05, 0.05, 0.07] });
    add(sphere(1, R(16)), o.sole || darker(o.shoes, 0.55), 'foot' + L, { pos: [x, 0.016, 0.045], scale: [0.054, 0.016, 0.145] });
  }

  return mergeGeometries(parts);
}

const DEFAULTS = { toon: true, skin: '#e0b089', shirt: '#2b4c7e', pants: '#2a2d34', hair: '#2b1d14', shoes: '#1a1a1a', badge: false, shadow: true, jacket: null, hairStyle: 'short', frame: 'm', sleeves: 'long', skirt: false, tie: null, height: 1 };
let blobTex;

export function createHumanoid(opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (o.hairStyle === 'long' && !opts.frame) o.frame = 'f';
  const root = new THREE.Group();
  root.scale.setScalar(o.height);

  // Skeleton
  const bones = {};
  for (const n of NAMES) {
    const b = new THREE.Bone(); b.name = n; bones[n] = b;
    const p = BIND[n], q = PARENT[n] ? BIND[PARENT[n]] : [0, 0, 0];
    b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (o.toon && (n === 'eyeL' || n === 'eyeR')) b.position.multiplyScalar(TOON_HEAD);
    if (n.startsWith('upperArm') && o.build) b.position.x *= 0.4 + o.build * 0.6;
    if (PARENT[n]) bones[PARENT[n]].add(b);
  }
  const mesh = new THREE.SkinnedMesh(buildGeometry(o, o.detail || 1), MAT);
  mesh.add(bones.root);
  mesh.bind(new THREE.Skeleton(NAMES.map((n) => bones[n])));
  mesh.castShadow = o.shadow; mesh.receiveShadow = true;
  root.add(mesh);

  blobTex ||= radialTexture('rgba(0,0,0,0.5)');
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.renderOrder = 1;
  root.add(blob);

  const B = bones;
  const anim = { phase: Math.random() * 10, walk: 0, t: Math.random() * 10, blink: 2 + Math.random() * 3, gestureSeed: Math.random() * 10 };
  const sides = [['L', 1], ['R', -1]];

  // talk: gesturing while speaking · listen: nods along · wave: greeting (0..1) · act: 'phone' | 'coffee' | 'clasp'
  // Blend a bone toward a target rotation by k (used for fidgets that ease in and out).
  const toward = (b, x, y, z, k) => { b.rotation.set(b.rotation.x + (x - b.rotation.x) * k, b.rotation.y + (y - b.rotation.y) * k, b.rotation.z + (z - b.rotation.z) * k); };
  function update(dt, speed, { talk = false, listen = false, wave = 0, act = o.prop === 'phone' || o.prop === 'coffee' ? o.prop : null, actK = 1, lookYaw = 0, pose = 'stand', typing = false } = {}) {
    anim.t += dt;
    const t = anim.t;
    anim.walk += (Math.min(1, speed / 1.4) - anim.walk) * Math.min(1, dt * 8);
    const w = anim.walk;
    const run = Math.max(0, Math.min(1, (speed - 2.8) / 2));
    anim.phase += dt * (speed > 0.05 ? 2.2 + speed * 1.9 : 0);
    const p = anim.phase;
    // Footstep events: each half stride (one foot down) while actually walking.
    const stepIdx = Math.floor(p / Math.PI);
    if (stepIdx !== anim.lastStep) { anim.lastStep = stepIdx; if (w > 0.4) api.onStep?.(speed); }
    const stride = 0.42 + run * 0.38;
    const breathe = Math.sin(t * 1.7) * 0.01;

    sides.forEach(([L, s], i) => {
      const ph = p + i * Math.PI;
      const swing = Math.sin(ph) * stride * w;                       // + = leg back
      const knee = (Math.max(0, -Math.cos(ph)) * (0.75 + run * 0.7) + 0.05) * w + 0.02;
      B['thigh' + L].rotation.set(swing - run * 0.08 * w, 0, s * 0.02);
      B['shin' + L].rotation.x = knee;
      // Keep the foot roughly level, with toe-off at the end of the stride.
      B['foot' + L].rotation.x = -(swing + knee) * 0.8 + Math.max(0, Math.sin(ph)) * 0.35 * w;

      const idle = Math.sin(t * 1.1 + i) * 0.025 * (1 - w);
      // Conversational gestures drift between hands and rise and fall naturally (never a loop).
      const gs = anim.gestureSeed + i * 2.7;
      const gesture = talk ? Math.max(0, Math.min(1, Math.sin(t * (0.55 + i * 0.21) + gs) * 1.3 + (L === 'R' ? 0.35 : -0.25))) * (1 - w) : 0;
      B['upperArm' + L].rotation.set(-Math.sin(ph) * (0.42 + run * 0.4) * w + idle - gesture * (0.42 + Math.sin(t * 2.3 + gs) * 0.12), 0, s * (0.07 + run * 0.08 + (1 - w) * 0.02 + gesture * 0.12));
      B['foreArm' + L].rotation.set(-(0.18 + w * (0.15 + Math.max(0, -Math.sin(ph)) * 0.25) + run * 0.9 * w + gesture * (0.85 + Math.sin(t * 3.1 + gs) * 0.22)), -s * gesture * 0.5, 0);
      B['hand' + L].rotation.set(-0.1 - gesture * 0.3, s * (0.1 + gesture * 0.4), 0);
      if (act === 'clasp' && w < 0.5) { // hands loosely clasped in front
        B['upperArm' + L].rotation.set(-0.28, 0, -s * 0.06);
        B['foreArm' + L].rotation.set(-1.05, s * 0.55, 0);
        B['hand' + L].rotation.set(0.1, 0, -s * 0.3);
      }
    });
    // Props: reading a phone (right hand) / holding a coffee (left hand), also while walking.
    if (act === 'phone') {
      B.upperArmR.rotation.set(-0.32 - run * 0.3, 0, -0.12);
      B.foreArmR.rotation.set(-1.42, -1.35, 0);
      B.handR.rotation.set(0.05, 0, 0);
    }
    if (act === 'coffee') {
      B.upperArmL.rotation.set(-0.18 - Math.sin(p) * 0.08 * w, 0, 0.1);
      B.foreArmL.rotation.set(-1.15, 0, 0);
      B.handL.rotation.set(1.12, 0, 0);
    }
    // Carrying a briefcase: the right arm stays long and a little out from the leg, with a small swing.
    if (o.prop === 'briefcase') {
      B.upperArmR.rotation.set(B.upperArmR.rotation.x * 0.35, 0, -0.13);
      B.foreArmR.rotation.set(-0.06, 0, 0);
      B.handR.rotation.set(0, 0, 0.05);
    }
    // Idle fidgets, eased in/out by actK: glance at the wristwatch, straighten the tie.
    if (act === 'watch' && actK > 0) {
      const k = actK * (1 - w);
      toward(B.upperArmL, -0.62, 0, 0.32, k);
      toward(B.foreArmL, 0, 0.75, -1.62, k);
      toward(B.handL, 0, -0.9, 0, k);
    }
    if (act === 'tie' && actK > 0) {
      const k = actK * (1 - w);
      toward(B.upperArmR, -0.62, 0, 0.2, k);
      toward(B.foreArmR, 0, -0.45, 2.72, k);
      toward(B.handR, 0.3, 0, 0, k);
    }
    // Greeting wave (right arm).
    if (wave > 0) {
      const k = wave * (1 - w);
      B.upperArmR.rotation.set(B.upperArmR.rotation.x * (1 - k) - 0.25 * k, 0, B.upperArmR.rotation.z * (1 - k) - 2.35 * k);
      B.foreArmR.rotation.set(B.foreArmR.rotation.x * (1 - k), 0, k * (0.35 + Math.sin(t * 9) * 0.35));
      B.handR.rotation.set(0, -k * 1.2, k * 0.2);
    }

    B.hips.position.y = 0.97 + (Math.abs(Math.cos(p)) * 0.04 - 0.025) * w;
    // Standing still: a slow, natural weight shift from foot to foot.
    const shift = Math.sin(t * 0.37 + anim.gestureSeed) * (1 - w);
    B.hips.rotation.set(0, Math.sin(p) * 0.1 * w, Math.sin(p) * 0.03 * w + shift * 0.025);
    B.hips.position.x = shift * 0.012;
    B.spine.rotation.set(0.04 * w + run * 0.1, -Math.sin(p) * 0.08 * w, -Math.sin(p) * 0.02 * w);
    B.chest.rotation.set(0.02 * w + run * 0.06 + breathe * 0.5, -Math.sin(p) * 0.12 * w + (talk ? Math.sin(t * 0.7) * 0.06 : 0), 0);
    B.chest.scale.set(1 + breathe, 1, 1 + breathe * 1.5);
    const look = lookYaw * (1 - w) + (talk ? Math.sin(t * 0.9) * 0.25 : Math.sin(t * 0.33) * 0.18 * (1 - w));
    B.neck.rotation.set(-(B.spine.rotation.x + B.chest.rotation.x) * 0.5, look * 0.4, 0);
    const nod = listen ? Math.max(0, Math.sin(t * 0.6 + anim.gestureSeed)) * Math.sin(t * 5.2) * 0.06 : 0;
    const down = act === 'phone' ? 0.38 : 0;
    B.head.rotation.set(-0.02 + down + nod + (talk ? Math.sin(t * 2.2) * 0.04 : 0), look * 0.6 * (1 - down), Math.sin(t * 0.5) * 0.02 - shift * 0.02);
    if (act === 'watch') toward(B.head, 0.42, 0.42, 0.05, actK * (1 - w));
    if (act === 'tie') toward(B.head, -0.12, -0.15, 0, actK * (1 - w));

    if (pose === 'sit') sitPose(t, typing);

    anim.blink -= dt;
    const closed = anim.blink < 0.12 && anim.blink > 0;
    if (anim.blink <= 0) anim.blink = 2 + Math.random() * 4;
    B.eyeL.scale.y = B.eyeR.scale.y = closed ? 0.12 : 1;
  }

  // Seated at a desk, optionally typing on a keyboard in front of the lap.
  function sitPose(t, typing) {
    B.hips.position.y = 0.55; B.hips.rotation.set(0, 0, 0);
    B.spine.rotation.set(0.1, 0, 0);
    B.chest.rotation.set(0.06, Math.sin(t * 0.4) * 0.03, 0);
    B.neck.rotation.set(0.1, 0, 0);
    B.head.rotation.set(0.22 + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.25) * 0.12, 0);
    sides.forEach(([L, s], i) => {
      B['thigh' + L].rotation.set(-1.52, 0, s * 0.07);
      B['shin' + L].rotation.x = 1.42;
      B['foot' + L].rotation.x = 0.08;
      const tap = typing ? Math.max(0, Math.sin(t * 11 + i * 2.1)) * 0.06 : 0;
      if (typing) {
        B['upperArm' + L].rotation.set(-0.62, 0, s * 0.16);
        B['foreArm' + L].rotation.set(-1.0 - tap, -s * 0.2, 0);
        B['hand' + L].rotation.set(0.15 + tap, 0, -s * 0.35);
      } else {
        // Hands resting on the thighs.
        B['upperArm' + L].rotation.set(-0.32, 0, s * 0.12);
        B['foreArm' + L].rotation.set(-0.95, -s * 0.25, 0);
        B['hand' + L].rotation.set(0.3, 0, -s * 0.2);
      }
    });
  }

  const api = { root, update, meshes: [mesh], bones, onStep: null };
  return api;
}

// Distant attendees: same body at low tessellation, static (no skinning work).
const lowCache = new Map();
export function createLowHumanoid(opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (o.hairStyle === 'long' && !opts.frame) o.frame = 'f';
  const key = JSON.stringify(o);
  if (!lowCache.has(key)) {
    const g = buildGeometry(o, 0.5);
    g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    lowCache.set(key, g);
  }
  const m = new THREE.Mesh(lowCache.get(key), MAT);
  m.scale.setScalar(o.height);
  return m;
}

// Manual wheelchair (seat top ≈ 0.5 m) for seated attendees; +Z is forward, like the people.
export function createWheelchair(frame = '#2c3138') {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: frame, roughness: 0.35, metalness: 0.7 });
  const tyre = new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.8 });
  const fabric = new THREE.MeshStandardMaterial({ color: '#1d2027', roughness: 0.9 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o; };
  for (const s of [1, -1]) {
    add(new THREE.TorusGeometry(0.3, 0.022, 10, 36), tyre, s * 0.3, 0.32, -0.05, 0, Math.PI / 2, 0);
    add(new THREE.TorusGeometry(0.27, 0.008, 6, 36), metal, s * 0.325, 0.32, -0.05, 0, Math.PI / 2, 0); // push rim
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12), metal, s * 0.3, 0.32, -0.05, 0, 0, Math.PI / 2);
    add(new THREE.TorusGeometry(0.06, 0.016, 8, 18), tyre, s * 0.22, 0.075, 0.34, 0, Math.PI / 2, 0); // caster
    add(new THREE.CapsuleGeometry(0.012, 0.5, 4, 8), metal, s * 0.235, 0.52, -0.02, Math.PI / 2, 0, 0);   // seat rail
    add(new THREE.CapsuleGeometry(0.012, 0.52, 4, 8), metal, s * 0.235, 0.78, -0.27, -0.12, 0, 0);       // back post
    add(new THREE.CapsuleGeometry(0.012, 0.36, 4, 8), metal, s * 0.22, 0.33, 0.32, 0.35, 0, 0);          // leg rest
  }
  add(new THREE.BoxGeometry(0.44, 0.05, 0.44), fabric, 0, 0.5, 0.0);
  add(new THREE.BoxGeometry(0.44, 0.36, 0.03), fabric, 0, 0.78, -0.25, -0.12, 0, 0);
  add(new THREE.BoxGeometry(0.38, 0.02, 0.14), metal, 0, 0.14, 0.43);
  return g;
}
