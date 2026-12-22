// Third-person player: keyboard input, smoothed acceleration/turning, collision and grounding.
import * as THREE from 'three';
import { createHumanoid } from './Avatar.js';
import { loadModelAvatar } from './ModelAvatar.js';
import { PLAYER_LOOK } from '../world/Office.js';

const WALK = 2.6, RUN = 6.2, RADIUS = 0.34;

export class Player {
  constructor(scene, world, attendees) {
    this.world = world;
    this.attendees = attendees;
    // Stable root (position / facing / collision); the visible character is a child of it.
    this.root = new THREE.Group();
    scene.add(this.root);
    this.onStep = null; // footstep callback (audio)
    // Built-in stand-in until the rigged character asset (assets/character/) has loaded.
    this.setAvatar(createHumanoid({ ...PLAYER_LOOK, badge: true, detail: 1.7 }));
    loadModelAvatar()
      .then((av) => this.setAvatar(av))
      .catch((e) => console.info('[character] no rigged model yet — using the built-in stand-in.', e.message || e));
    this.pos = this.root.position;
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; // facing into the hall (-Z)
    this.keys = new Set();
    this.enabled = false;
    this.speed = 0;

    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  setAvatar(av) {
    if (this.avatar) this.root.remove(this.avatar.root);
    this.avatar = av;
    av.onStep = (sp) => this.onStep?.(sp);
    this.root.add(av.root);
    this.modelLoaded = !!av.isModel;
  }

  /** Badge-scan gesture (lean in, hold the badge to the reader). Returns its duration in seconds. */
  scan() { this.vel.set(0, 0, 0); this.scanT = this.avatar.scan?.() || 0; return this.scanT; }

  sit(pos, yaw) { this.seated = true; this.vel.set(0, 0, 0); this.pos.copy(pos); this.yaw = yaw; this.root.rotation.y = yaw; }
  stand(pos, yaw) { this.seated = false; this.pos.copy(pos); this.yaw = yaw; this.root.rotation.y = yaw; this._last = null; }

  spawn(x, z, yaw) { this.pos.set(x, 0, z); this.yaw = yaw; this.vel.set(0, 0, 0); this.root.rotation.y = yaw; }

  update(dt, camYaw) {
    if (this.seated) { this.root.rotation.y = this.yaw; this.avatar.update(dt, 0, { pose: 'sit' }); return; }
    const k = this.keys;
    let f = 0, s = 0;
    if (this.scanT > 0) this.scanT -= dt;
    if (this.enabled && !(this.scanT > 0)) {
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) s += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) s -= 1;
    }
    // Camera-relative directions on the floor plane.
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let dx = fx * f + rx * s, dz = fz * f + rz * s;
    const len = Math.hypot(dx, dz);
    const run = k.has('ShiftLeft') || k.has('ShiftRight');
    const target = len > 0 ? (run ? RUN : WALK) : 0;
    if (len > 0) { dx /= len; dz /= len; }

    const rate = target > this.vel.length() ? 9 : 7; // accelerate faster than we coast to a stop
    const a = 1 - Math.exp(-rate * dt);
    this.vel.x += (dx * target - this.vel.x) * a;
    this.vel.z += (dz * target - this.vel.z) * a;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.attendees?.pushOut(this.pos, RADIUS);
    this.town?.pushOut(this.pos, RADIUS);
    this.world.resolveCircle(this.pos, RADIUS);

    // Recompute effective velocity after collision so animation matches real motion.
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.speed > 0.15) {
      const targetYaw = Math.atan2(this.vel.x, this.vel.z);
      let d = targetYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 10);
    }
    this.root.rotation.y = this.yaw;

    const gh = this.world.groundHeight(this.pos.x, this.pos.z);
    this.pos.y += (gh - this.pos.y) * Math.min(1, dt * 14);
    // Standing still for a while: the occasional natural fidget (check the time, adjust the tie).
    const sp = this._moved(dt);
    if (sp > 0.2) { this.idleT = 0; this.fidget = null; }
    else if ((this.idleT = (this.idleT || 0) + dt) > 6 && !this.fidget) { this.fidget = { act: Math.random() < 0.55 ? 'watch' : 'tie', t: 0 }; }
    let act, actK = 0;
    if (this.fidget) {
      const f = this.fidget; f.t += dt;
      const dur = f.act === 'watch' ? 2.6 : 2.0;
      actK = Math.min(1, f.t / 0.45, (dur - f.t) / 0.45);
      act = f.act;
      if (f.t >= dur) { this.fidget = null; this.idleT = -4 - Math.random() * 6; }
    }
    this.avatar.update(dt, sp, act ? { act, actK: Math.max(0, actK) } : {});
  }

  _moved(dt) {
    // Use the actual displacement so walking into a wall does not "moonwalk".
    const p = this.pos;
    if (!this._last) this._last = p.clone();
    const sp = Math.hypot(p.x - this._last.x, p.z - this._last.z) / Math.max(dt, 1e-4);
    this._last.copy(p);
    this._sp = (this._sp || 0) + (sp - (this._sp || 0)) * Math.min(1, dt * 12);
    return this._sp;
  }
}

export const PLAYER_RADIUS = RADIUS;
