// Press at the show: photographers with flash cameras and a TV crew (reporter + camera operator).
//  - Two photographers by the main entrance turn to shoot arriving visitors as they walk past,
//    firing short flash bursts with a shutter click.
//  - Inside the hall, a reporter with a microphone does a piece to camera for a camera operator
//    with a shoulder rig, and another photographer works the show floor.
// Poses are layered on top of the normal idle animation by aiming arm bones (like the player's
// phone pose). One shared point light + a glow sprite make the flashes, so the light count never
// changes and no shaders recompile.
import * as THREE from 'three';
import { createPerson } from './ModelPeople.js';
import { castPerson, seeded } from './people.js';
import { store } from '../state/store.js';
import { settings } from '../state/settings.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const POSES = {
  // Body space: +z forward, +y up, -x is the character's right.
  photo: { RightArm: V(-0.35, -0.55, 0.75), RightForeArm: V(0.45, 0.75, 0.45), LeftArm: V(0.35, -0.6, 0.72), LeftForeArm: V(-0.4, 0.72, 0.55), head: 0.06 },
  shoulderCam: { RightArm: V(-0.55, 0.05, 0.84), RightForeArm: V(0.35, 0.78, -0.2), LeftArm: V(0.3, -0.45, 0.85), LeftForeArm: V(-0.35, 0.3, 0.9), head: 0 },
  mic: { RightArm: V(-0.22, -0.5, 0.84), RightForeArm: V(0.55, 0.8, 0.25), head: 0 },
};

const mat = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
function dslr() {
  const g = new THREE.Group(), black = mat('#16181c', 0.45, 0.3);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.075), black); g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.11, 16), black); lens.rotation.x = Math.PI / 2; lens.position.z = 0.09; g.add(lens);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), mat('#2a3a5a', 0.1, 0.8)); glass.position.z = 0.146; g.add(glass);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), black); flash.position.set(0, 0.075, 0.0); g.add(flash);
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.03), new THREE.MeshBasicMaterial({ color: '#ddd', toneMapped: false })); lamp.position.set(0, 0.08, 0.026); g.add(lamp);
  g.userData.lamp = lamp;
  return g;
}
function videoCam() {
  const g = new THREE.Group(), black = mat('#1b1d22', 0.5, 0.25);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.42), black); g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.18, 16), black); lens.rotation.x = Math.PI / 2; lens.position.z = 0.29; g.add(lens);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.06), black); hood.position.z = 0.4; g.add(hood);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.22), black); handle.position.set(0, 0.11, 0.05); g.add(handle);
  const tally = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false })); tally.position.set(0.05, 0.07, 0.2); g.add(tally);
  const vf = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.08), black); vf.position.set(-0.09, 0.05, -0.1); g.add(vf);
  return g;
}
function mic() {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.19, 10), mat('#1b1d22', 0.4, 0.4)); g.add(stick);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), mat('#3a3f48', 0.6, 0.6)); head.position.y = 0.11; g.add(head);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.055), mat('#ff3d6e', 0.5)); flag.position.y = 0.06; g.add(flag);
  return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _w = new THREE.Quaternion(), _inv = new THREE.Matrix4();
const AXIS_X = new THREE.Vector3(1, 0, 0);

class PressPerson {
  constructor(look, { pos, yaw, pose, prop, follow = 0 }) {
    this.p = createPerson(look);
    this.p.root.position.copy(pos); this.p.root.rotation.y = yaw;
    this.baseYaw = yaw; this.pose = POSES[pose]; this.poseName = pose; this.follow = follow;
    this.prop = prop; this.prop.visible = false; this.p.root.add(prop);
    this.bones = null; this.nextShot = 2 + Math.random() * 3; this.burst = 0; this.t = Math.random() * 10;
  }
  _bones() {
    if (this.bones || !this.p.model) return this.bones;
    const b = {};
    this.p.model.traverse((o) => { if (o.isBone) b[o.name.replace(/^mixamorig:?/i, '')] = o; });
    return (this.bones = b.RightArm ? b : null);
  }
  aim(bone, child, dir) {
    const root = this.p.root;
    bone.getWorldPosition(_a); child.getWorldPosition(_b); _d.subVectors(_b, _a).normalize();
    root.getWorldQuaternion(_rq); _t.copy(dir).applyQuaternion(_rq);
    _q.setFromUnitVectors(_d, _t);
    bone.getWorldQuaternion(_w); _w.premultiply(_q);
    bone.parent.getWorldQuaternion(_pq); _w.premultiply(_pq.invert());
    bone.quaternion.copy(_w); bone.updateMatrixWorld(true);
  }
  update(dt, playerPos, o = {}) {
    this.t += dt;
    const root = this.p.root;
    // Photographers turn to follow a visitor walking past (within `follow` metres).
    if (this.follow) {
      const dx = playerPos.x - root.position.x, dz = playerPos.z - root.position.z, d = Math.hypot(dx, dz);
      const want = d < this.follow ? Math.atan2(dx, dz) : this.baseYaw + Math.sin(this.t * 0.25) * 0.5;
      let diff = want - root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      root.rotation.y += diff * Math.min(1, dt * 3);
      this.tracking = d < this.follow;
    }
    this.p.update(dt, 0, o);
    const B = this._bones();
    if (!B || !this.p.holder?.visible) { this.prop.visible = false; return; }
    this.p.model.updateMatrixWorld(true);
    for (const [arm, fore, hand] of [['RightArm', 'RightForeArm', 'RightHand'], ['LeftArm', 'LeftForeArm', 'LeftHand']]) {
      if (!this.pose[arm] || !B[arm] || !B[fore] || !B[hand]) continue;
      this.aim(B[arm], B[fore], this.pose[arm]);
      this.aim(B[fore], B[hand], this.pose[fore]);
    }
    if (B.Head && this.pose.head) { B.Head.rotateOnAxis(AXIS_X, this.pose.head); B.Head.updateMatrixWorld(true); }
    // Prop placement in the person's local space.
    root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
    this.prop.visible = true;
    if (this.poseName === 'photo') {
      B.RightHand.getWorldPosition(_a).applyMatrix4(_inv); B.LeftHand.getWorldPosition(_b).applyMatrix4(_inv);
      this.prop.position.copy(_a).add(_b).multiplyScalar(0.5); this.prop.position.y += 0.03;
      this.prop.rotation.set(0, 0, 0);
    } else if (this.poseName === 'shoulderCam') {
      B.RightShoulder ? B.RightShoulder.getWorldPosition(_a).applyMatrix4(_inv) : B.RightArm.getWorldPosition(_a).applyMatrix4(_inv);
      this.prop.position.set(_a.x - 0.02, _a.y + 0.12, _a.z + 0.06); this.prop.rotation.set(0.04, 0, 0);
    } else {
      B.RightHand.getWorldPosition(_a).applyMatrix4(_inv);
      this.prop.position.set(_a.x + 0.02, _a.y + 0.05, _a.z + 0.03); this.prop.rotation.set(0.35, 0, -0.2);
    }
  }
}

export function setupPress(game) {
  const rs = seeded(4242);
  const crew = [];
  const add = (look, opts) => { const c = new PressPerson(look, opts); game.scene.add(c.p.root); crew.push(c); return c; };
  const press = (extra = {}) => ({ ...castPerson(rs, { role: 'visitor' }), lanyard: '#f2b705', ...extra });

  // Entrance plaza: either side of the walkway up to the main doors (doors at z 30, visitors arrive from z 42).
  const pA = add(press(), { pos: new THREE.Vector3(-3.4, 0, 35.2), yaw: 0.9, pose: 'photo', prop: dslr(), follow: 11 });
  const pB = add(press(), { pos: new THREE.Vector3(3.6, 0, 36.4), yaw: -0.95, pose: 'photo', prop: dslr(), follow: 11 });
  // Hall: a TV crew by the conference theatre, and a photographer on the show floor.
  const reporter = add(press(), { pos: new THREE.Vector3(4.3, 0, -12.6), yaw: Math.atan2(-1.4, 1.7), pose: 'mic', prop: mic() });
  const camOp = add(press(), { pos: new THREE.Vector3(2.9, 0, -10.9), yaw: Math.atan2(-1.4, 1.7) + Math.PI, pose: 'shoulderCam', prop: videoCam() });
  const pC = add(press(), { pos: new THREE.Vector3(-6.5, 0, 2.5), yaw: -2.3, pose: 'photo', prop: dslr(), follow: 7 });
  // Onlookers stopped to watch the interview: one films it on their phone, one just watches.
  const face = (x, z) => Math.atan2(4.3 - x, -12.6 - z);
  const phoneProp = () => { const ph = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.01), mat('#16181c', 0.35, 0.6)); const gg = new THREE.Group(); gg.add(ph); return gg; };
  const watchA = add(castPerson(rs), { pos: new THREE.Vector3(5.7, 0, -10.6), yaw: face(5.7, -10.6), pose: 'photo', prop: phoneProp() });
  const watchB = createPerson(castPerson(rs)); watchB.root.position.set(6.4, 0, -11.9); watchB.root.rotation.y = face(6.4, -11.9); game.scene.add(watchB.root);
  // The crowd steps round the crew and its onlookers instead of walking through the shot.
  game.attendees?.keepOut.push({ x: 3.9, z: -11.6, r: 1.7 }, { x: 6.0, z: -11.2, r: 0.8 });
  const flashers = [pA, pB, pC];
  for (const c of crew) { const { x, z } = c.p.root.position; game.world.addBox(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 'press'); }

  // One shared flash: a point light and a glow sprite moved to whoever is shooting.
  const light = new THREE.PointLight('#f4f7ff', 0, 9, 2); light.castShadow = false; game.scene.add(light);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(235,242,255,.7)'); gr.addColorStop(1, 'rgba(220,230,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glow.scale.setScalar(0.9); glow.visible = false; game.scene.add(glow);
  let flashT = -1;
  const shutter = (dist) => {
    const a = game.audio, ctx = a?.ctx; if (!ctx || !a.sfx || dist > 18) return;
    const vol = 0.16 * Math.max(0, 1 - dist / 18), now = ctx.currentTime;
    for (const [dt, f] of [[0, 3200], [0.055, 2200]]) {   // mirror up, mirror down
      const len = Math.floor(ctx.sampleRate * 0.02), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      const s = ctx.createBufferSource(); s.buffer = b;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.4;
      const g = ctx.createGain(); g.gain.value = vol; s.connect(bp).connect(g).connect(a.sfx); s.start(now + dt);
    }
  };
  const fire = (c, pp) => {
    const lamp = c.prop.userData.lamp; if (!lamp || !c.prop.visible) return;
    lamp.getWorldPosition(_a);
    light.position.copy(_a); glow.position.copy(_a); flashT = 0;
    shutter(_a.distanceTo(pp));
    // Shot at the visitor: they notice (glance at the camera, maybe a quick wave if standing).
  };

  let last = performance.now();
  const tick = () => {
    requestAnimationFrame(tick);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (store.get().phase !== 'play') { light.intensity = 0; glow.visible = false; return; }
    const pp = game.player.pos;
    for (const c of crew) {
      if (c.p.root.position.distanceToSquared(pp) > 70 * 70) continue;
      c.update(dt, pp, c === reporter ? { talk: true } : {});
    }
    if (watchB.root.position.distanceToSquared(pp) < 70 * 70) watchB.update(dt, 0, { act: 'clasp', listen: true });
    // Flash bursts: quicker when a photographer is tracking the visitor.
    for (const c of flashers) {
      c.nextShot -= dt;
      if (c.nextShot > 0) continue;
      if (c.p.root.position.distanceTo(pp) < 35) fire(c, pp);
      if (c.burst > 0) { c.burst--; c.nextShot = 0.22 + Math.random() * 0.15; }
      else { c.burst = Math.random() < 0.6 ? 1 + ((Math.random() * 2) | 0) : 0; c.nextShot = c.tracking ? 1.2 + Math.random() * 1.6 : 3 + Math.random() * 5; }
    }
    if (flashT >= 0) {
      flashT += dt;
      const k = Math.max(0, 1 - flashT / 0.09);
      // Reduce motion also softens the flashes (photosensitivity).
      const kk = settings.get().reduceMotion ? k * 0.2 : k;
      light.intensity = 26 * kk; glow.visible = kk > 0; glow.material.opacity = kk; glow.scale.setScalar(0.5 + kk * 0.6);
      if (k <= 0) flashT = -1;
    }
  };
  tick();
  return { crew };
}
