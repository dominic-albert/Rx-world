// Orbiting third-person follow camera. Pointer lock (click) or right-drag to orbit, wheel to zoom.
// Mouse input sets a target yaw/pitch that the view eases toward, for smooth motion even with
// noisy mice; the camera pulls in when a wall would come between it and the player.
// No allocations per frame.
import * as THREE from 'three';
import { HALL } from '../world/Collision.js';
import { insideHall } from '../world/Town.js';

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const VIEWS = { follow: [0.3, 5.2], aerial: [0.85, 10] };   // [pitch, distance]

export class CameraRig {
  constructor(camera, dom, world) {
    this.camera = camera; this.dom = dom; this.world = world;
    this.yaw = 0; this.pitch = 0.32; this.dist = 5.2; this.curDist = 5.2;   // targets
    this.viewYaw = 0; this.viewPitch = 0.32;                                // smoothed, used for rendering + movement
    this.minDist = 2.2; this.maxDist = 14; this.minPitch = -0.15; this.maxPitch = 1.2;
    this.sensitivity = 1; this.invertY = false;
    this.target = new THREE.Vector3();
    this.mode = 'intro';
    this.ray = new THREE.Raycaster();
    this.enabled = true;
    this.locked = false;
    // First-person ("through his eyes"): eyes(v) writes the eye position into v. V toggles it.
    this.firstPerson = false; this.eyes = null;
    this._eye = new THREE.Vector3(); this._look = new THREE.Vector3();
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyV' || e.repeat || !this.enabled || this.mode === 'intro') return;
      const tag = (e.target && e.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      this.toggleView();
    });
    this.onLockChange = () => {};
    this._dir = new THREE.Vector3(); this._desired = new THREE.Vector3();
    this._hits = [];
    let dragging = false, lx = 0, ly = 0;

    dom.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.mode === 'intro') return;
      if (e.button === 0 && !this.locked) dom.requestPointerLock?.()?.catch?.(() => {});
      if (e.button === 2) { dragging = true; lx = e.clientX; ly = e.clientY; }
    });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mouseup', () => { dragging = false; });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || this.mode === 'intro') return;
      if (this.locked) this.rotate(e.movementX, e.movementY);
      else if (dragging) { this.rotate(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.onLockChange(this.locked);
    });
    dom.addEventListener('wheel', (e) => {
      if (this.mode === 'intro') return;
      this.dist = THREE.MathUtils.clamp(this.dist + Math.sign(e.deltaY) * 0.6, this.minDist, this.maxDist);
      e.preventDefault();
    }, { passive: false });
  }

  setFirstPerson(on) {
    this.firstPerson = on;
    this.pitch = on ? THREE.MathUtils.clamp(this.pitch, -0.9, 0.9) : THREE.MathUtils.clamp(this.pitch, this.minPitch, this.maxPitch);
    this.onViewChange?.(this.viewName());
  }
  thirdPreset() { return VIEWS[this.thirdView || 'follow']; }
  viewName() { return this.firstPerson ? 'first' : (this.thirdView || 'follow'); }

  // Camera presets. follow = the default over-the-shoulder view; aerial = the original higher,
  // further-back angle; first = through his eyes, looking the way he faces.
  setView(v) {
    if (v === 'first') {
      if (!this.firstPerson && this.facing) { const f = this.facing(); if (f != null) this.yaw = f + Math.PI; this.pitch = 0.05; }
      return this.setFirstPerson(true);
    }
    this.thirdView = v === 'aerial' ? 'aerial' : 'follow';
    const [p, d] = VIEWS[this.thirdView];
    this.firstPerson = false;
    this.pitch = p; this.dist = d;
    this.onViewChange?.(this.viewName());
  }

  // V: switch between first person and the follow camera.
  toggleView() { this.setView(this.firstPerson ? 'follow' : 'first'); }

  // Turn the view by a fixed step (on-screen rotate buttons).
  turn(step) { this.yaw += step; this.lookIdle = 0; }

  rotate(dx, dy) {
    // Ignore the occasional huge spike some browsers report when pointer lock engages.
    if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return;
    this.lookIdle = 0;   // the visitor is looking around: hold the view until the mouse rests
    const k = this.sensitivity;
    this.yaw -= dx * 0.0032 * k;
    const [lo, hi] = this.firstPerson ? [-0.9, 0.9] : [this.minPitch, this.maxPitch];
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0026 * k * (this.invertY ? -1 : 1), lo, hi);
  }

  // A/D turning: while he walks or turns with W/A/S/D (and the mouse has been still for a moment)
  // the view eases round behind him; it keeps settling briefly after he stops. Mouse look wins.
  autoAlign(dt, heading, active, hold = false) {
    this.lookIdle = (this.lookIdle ?? 9) + dt;
    this.moveT = hold ? 9 : active ? 0 : (this.moveT ?? 9) + dt;
    if (this.moveT > 2 || this.lookIdle < 1.2 || this.mode === 'intro' || this.mode === 'transition') return;
    const rate = this.firstPerson ? 6 : 2.4;
    this.yaw += angleDiff(heading + Math.PI, this.yaw) * (1 - Math.exp(-dt * rate));
  }

  // Jump the smoothed view straight to the target (after teleports / cut scenes).
  snap() { this.viewYaw = this.yaw; this.viewPitch = this.pitch; this.curDist = this.dist; }

  unlock() { if (this.locked) document.exitPointerLock?.(); }

  update(dt, playerPos) {
    const cam = this.camera;
    const ease = 1 - Math.exp(-dt * 26);
    this.viewYaw += angleDiff(this.yaw, this.viewYaw) * ease;
    this.viewPitch += (this.pitch - this.viewPitch) * ease;
    // First person: the camera sits at the character's eyes and looks wherever the mouse turns.
    const near = this.firstPerson && this.eyes ? 0.04 : 0.2;
    if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
    if (this.firstPerson && this.eyes && this.eyes(this._eye)) {
      const cp = Math.cos(this.viewPitch);
      this._look.set(-Math.sin(this.viewYaw) * cp, -Math.sin(this.viewPitch), -Math.cos(this.viewYaw) * cp);
      cam.position.copy(this._eye);
      cam.lookAt(this._look.add(this._eye));
      this.curDist = this.dist;
      return;
    }
    this.target.set(playerPos.x, playerPos.y + 1.55, playerPos.z);
    const cp = Math.cos(this.viewPitch);
    const dir = this._dir.set(Math.sin(this.viewYaw) * cp, Math.sin(this.viewPitch), Math.cos(this.viewYaw) * cp);
    let want = this.dist;
    this.ray.set(this.target, dir); this.ray.far = want + 0.3;
    this._hits.length = 0;
    const indoors = insideHall(playerPos.x, playerPos.z);
    const hit = indoors ? this.ray.intersectObjects(this.world.blockers, false, this._hits)[0] : null;
    if (hit) want = Math.max(0.8, hit.distance - 0.35);
    if (!indoors) { const d = this.world.rayBoxes(this.target, dir, want + 0.3); if (d < want + 0.3) want = Math.max(0.8, d - 0.35); }
    this.curDist += (want - this.curDist) * Math.min(1, dt * (want < this.curDist ? 18 : 4));
    const desired = this._desired.copy(this.target).addScaledVector(dir, this.curDist);
    if (indoors) {
      desired.y = Math.max(0.4, Math.min(HALL.height - 1, desired.y));
      desired.x = THREE.MathUtils.clamp(desired.x, HALL.minX + 0.3, HALL.maxX - 0.3);
      // The glazed entrance (x −10..10, below 5.8 m) is see-through: let the camera back out
      // through it so the lobby near the doors isn't squashed into an overhead view.
      const glazed = Math.abs(desired.x) < 9.4 && desired.y < 5.5;
      desired.z = THREE.MathUtils.clamp(desired.z, HALL.minZ + 0.3, glazed ? HALL.maxZ + 8 : HALL.maxZ - 0.3);
      if (glazed && desired.z > HALL.maxZ - 0.6) desired.y = Math.min(desired.y, 2.6);   // stay under the door transom
    } else desired.y = Math.max(playerPos.y + 0.35, desired.y);
    const blend = this.mode === 'transition' ? 1 - Math.exp(-dt * 2.2) : 1 - Math.exp(-dt * 20);
    cam.position.lerp(desired, blend);
    if (this.mode === 'transition') {
      this.transT = (this.transT || 0) + dt;
      if (this.transT > 1.6 || cam.position.distanceTo(desired) < 0.2) { this.mode = 'follow'; this.transT = 0; }
    }
    cam.lookAt(this.target);
  }
}
