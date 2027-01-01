// Microsoft Rocketbox characters (MIT, © 2020 Microsoft; glTF from rocketbox-threejs) in the game's
// rig pipeline. Rocketbox uses 3ds Max Biped bone names (Bip01_L_Thigh …); rig.js expects
// Mixamo-style names (LeftUpLeg …). toMixamo() renames the skeleton and any clips that drive it, so
// walk / sit / type / scan / clap etc. (rig.js) work unchanged. Face bones keep their names, and the
// root node becomes "Root" so stripRootMotion() catches its travel.
// Files: assets/characters/rocketbox/ (avatars *.mid.glb, clip packs rocketbox-anims-{male,female}.glb,
// 25 clips each: idle, walk, talk, listen, wave, sit_chair_idle, sit_table_idle, phone_talk …).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** A GLTFLoader that can read the Rocketbox files (meshopt-compressed, quantised). */
export const rocketboxLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
function mixamoName(n) {
  if (n === 'Bip01') return 'Root';
  let m = /^Bip01_(L|R)_(.+)$/.exec(n);
  if (m) {
    const s = m[1] === 'L' ? 'Left' : 'Right', p = m[2];
    const f = /^Finger(\d)(\d?)$/.exec(p);
    if (f) return `${s}Hand${FINGERS[+f[1]]}${(+(f[2] || 0)) + 1}`;
    return s + ({ Clavicle: 'Shoulder', UpperArm: 'Arm', Forearm: 'ForeArm', Hand: 'Hand', Thigh: 'UpLeg', Calf: 'Leg', Foot: 'Foot', Toe0: 'ToeBase' }[p] || p);
  }
  m = /^Bip01_(Pelvis|Spine|Spine1|Spine2|Neck|Head)$/.exec(n);
  if (m) return m[1] === 'Pelvis' ? 'Hips' : m[1];
  return n;
}

/** Rename a Rocketbox model's skeleton (and clips targeting it) to Mixamo-style names, in place. */
export function toMixamo(model, clips = []) {
  if (model.userData.mixamo) return model;
  model.traverse((o) => { if (/^Bip01/.test(o.name)) o.name = mixamoName(o.name); });
  for (const c of clips) renameClip(c);
  model.userData.mixamo = true;
  return model;
}
export function renameClip(c) {
  for (const t of c.tracks) { const i = t.name.lastIndexOf('.'); t.name = mixamoName(t.name.slice(0, i)) + t.name.slice(i); }
  // the jaw belongs to the face (visemes), not the body clip
  c.tracks = c.tracks.filter((t) => !/MJaw/.test(t.name));
  return c;
}

/** Material fixes: eyelashes / hair cards are alpha-blended in the files; alpha-test them instead. */
export function prepMaterials(model) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) if (m.transparent || /opacity/i.test(m.name)) { m.alphaTest = 0.4; m.transparent = false; m.depthWrite = true; }
  });
}
