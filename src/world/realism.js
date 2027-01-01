// Surface and lighting realism, layered onto the existing world without rebuilding it:
//  • Detail normal maps for ground surfaces (floors, paving, plaza tiles, carpets, asphalt, grass),
//    derived from each surface's own texture, plus maximum anisotropic filtering so floors stay crisp
//    at grazing angles.
//  • A reflection probe of Innovation Hall A: the real hall (booths, lights, signage) captured once
//    into a cube map and used for reflections and diffuse bounce on hall materials. That gives the
//    polished floor true reflections and the booths colour bleeding from their surroundings
//    (an image-based stand-in for global illumination; no per-frame cost).
//  • Skin: a soft, warm subsurface-scattering term on character skin.
//  • Preloading: every shader compiled and every texture uploaded before play, so nothing pops in.
import * as THREE from 'three';
import { store } from '../state/store.js';

// --- detail normals --------------------------------------------------------------------------
const lum = (d, i) => (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;

// Height (from a canvas's luminance, or a height canvas) → tangent-space normal map (Sobel).
export function normalFromCanvas(src, strength = 2, size = 512) {
  const n = Math.min(size, src.width || size);
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data;
  const h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = lum(d, i * 4);
  const out = x.createImageData(n, n), o = out.data;
  const H = (u, v) => h[((v + n) % n) * n + ((u + n) % n)]; // wraps: the maps tile
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
    const dx = (H(u + 1, v - 1) + 2 * H(u + 1, v) + H(u + 1, v + 1)) - (H(u - 1, v - 1) + 2 * H(u - 1, v) + H(u - 1, v + 1));
    const dy = (H(u - 1, v + 1) + 2 * H(u, v + 1) + H(u + 1, v + 1)) - (H(u - 1, v - 1) + 2 * H(u, v - 1) + H(u + 1, v - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (v * n + u) * 4;
    o[k] = (nx * 0.5 + 0.5) * 255; o[k + 1] = (ny * 0.5 + 0.5) * 255; o[k + 2] = (nz * 0.5 + 0.5) * 255; o[k + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
  return t;
}

function isGround(mesh) {
  const g = mesh.geometry; if (!g?.attributes?.normal) return false;
  if (g.type === 'PlaneGeometry' || g.type === 'CircleGeometry' || g.type === 'RingGeometry') {
    const nrm = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0).transformDirection(mesh.matrixWorld);
    return nrm.y > 0.9;
  }
  if (g.type === 'BoxGeometry') { const p = g.parameters; return p.height < 0.3 && p.width > 1 && p.depth > 1; }
  return false;
}

const normalCache = new WeakMap();
export function enhanceGround(root, maxAniso) {
  root.updateMatrixWorld(true);
  let n = 0;
  root.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    const mat = m.material;
    if (!mat?.isMeshStandardMaterial || mat.transparent || !mat.map || mat.normalMap) return;
    const img = mat.map.image;
    if (!(img instanceof HTMLCanvasElement) || mat.map.wrapS !== THREE.RepeatWrapping || !isGround(m)) return;
    let nm = normalCache.get(img);
    if (!nm) { nm = normalFromCanvas(img, 2.2, 512); normalCache.set(img, nm); }
    const t = nm.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.copy(mat.map.repeat); t.offset.copy(mat.map.offset); t.anisotropy = maxAniso;
    mat.normalMap = t; mat.normalScale.set(0.55, 0.55);
    mat.map.anisotropy = maxAniso; mat.map.needsUpdate = true;
    mat.needsUpdate = true; n++;
  });
  return n;
}

// --- skin ------------------------------------------------------------------------------------
// The crowd's textures pack skin and clothing into one atlas, so skin is picked out by colour
// (red-dominant, moderately saturated, warm hue) inside the shader. Light that would scatter
// under the skin is added back as a warm glow scaled by the ambient light reaching the surface.
const SKIN_GLSL = /* glsl */`
#include <lights_fragment_end>
{
  vec3 c = diffuseColor.rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  float hue = (c.g - c.b) / max(c.r - c.b, 1e-4);
  float skin = step(c.g, c.r) * step(c.b, c.g)
    * smoothstep(0.14, 0.26, sat) * (1.0 - smoothstep(0.7, 0.85, sat))
    * smoothstep(0.12, 0.28, hue) * (1.0 - smoothstep(0.62, 0.8, hue))
    * smoothstep(0.008, 0.03, mx);
  float amb = dot(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * 0.35, vec3(0.333)) / max(dot(c, vec3(0.333)), 0.02);
  reflectedLight.indirectDiffuse += skin * c * vec3(1.0, 0.38, 0.22) * 0.32 * amb;
  reflectedLight.directSpecular *= 1.0 - skin * 0.35;
}`;
const skinned = new WeakSet();
function patchSkin(mat) {
  if (!mat?.isMeshStandardMaterial || skinned.has(mat)) return;
  skinned.add(mat);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', SKIN_GLSL);
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|skin1';
  mat.needsUpdate = true;
}
function scanSkin(scene) {
  scene.traverse((o) => { if (o.isSkinnedMesh) [].concat(o.material).forEach(patchSkin); });
}

// --- hall reflection probe -------------------------------------------------------------------
// The hall's dark roof makes the raw capture dimmer than the painted daylight map it replaces;
// this gain keeps overall brightness where it was while the reflections become the real hall.
const PROBE_GAIN = 2.3;
function captureHallProbe(game) {
  const { renderer, scene } = game;
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.3, 160, rt);
  cam.position.set(0, 3.0, 3.0);
  scene.add(cam);
  // People and effects would be frozen into the reflections as ghosts: leave them out.
  const hidden = [];
  scene.traverse((o) => { if ((o.isSkinnedMesh || o.isSprite || o.isPoints) && o.visible) { o.visible = false; hidden.push(o); } });
  const th = game.hall.theatre.group, thVis = th.visible; th.visible = false;
  const prevRT = renderer.getRenderTarget();
  cam.update(renderer, scene);
  renderer.setRenderTarget(prevRT);
  hidden.forEach((o) => { o.visible = true; }); th.visible = thVis;
  scene.remove(cam);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(rt.texture).texture;
  pmrem.dispose(); rt.dispose();
  // Hall surfaces (not the theatre: it's a dark room with its own look).
  const apply = (root) => root.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh) return;
    for (const mat of [].concat(m.material)) if (mat?.isMeshStandardMaterial && !mat.envMap) { mat.envMap = env; mat.envMapIntensity *= PROBE_GAIN; mat.needsUpdate = true; }
  });
  const skip = th; th.userData.noProbe = true;
  game.hall.group.children.forEach((c) => { if (c !== skip) apply(c); });
  game.booths.forEach((b) => apply(b.group));
  return env;
}

// --- preload ---------------------------------------------------------------------------------
async function preload(game) {
  const { renderer, scene, camera } = game;
  const th = game.hall.theatre.group, thVis = th.visible; th.visible = true;
  const textures = new Set();
  scene.traverse((o) => {
    for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap']) if (m[k]?.isTexture) textures.add(m[k]);
  });
  textures.forEach((t) => { try { renderer.initTexture(t); } catch {} });
  // Compile for the post-processing target (no tone mapping in the shaders) and for the screen.
  const prevRT = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(game.post.composer.readBuffer);
    await renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await renderer.compileAsync(scene, camera);
  } catch (e) { console.warn('[realism] precompile', e); }
  renderer.setRenderTarget(prevRT);
  th.visible = thVis;
  return textures.size;
}

export function setupRealism(game) {
  const maxAniso = game.renderer.capabilities.getMaxAnisotropy();
  const grounds = enhanceGround(game.scene, maxAniso);
  const state = { grounds, probe: null, textures: 0 };
  preload(game).then((n) => { state.textures = n; console.info(`[realism] ${grounds} ground surfaces with detail normals, ${n} textures preloaded`); });
  // Skin materials arrive as characters stream in; the probe waits for the hall's own lighting.
  let lastScan = 0, probeT = 0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (now - lastScan > 1500) { lastScan = now; scanSkin(game.scene); }
    if (!state.probe) {
      const s = store.get();
      if (s.phase === 'play' && s.where === 'hall' && game.hallLight.intensity > 1.6) { if ((probeT += 1) > 30) state.probe = captureHallProbe(game); }
      else probeT = 0;
    }
  };
  requestAnimationFrame(tick);
  return state;
}
