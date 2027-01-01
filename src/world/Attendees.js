// The expo crowd. Each attendee is cast individually (see people.js). Some stand in small
// conversation groups (taking turns to speak, nodding along, greeting you as you pass), others
// wander the hall: they walk to a booth, stop to browse it for a while, then move on. Each person
// is a rigged character model (ModelPeople.js), which also handles distance detail.
import * as THREE from 'three';
import { createWheelchair } from '../player/Avatar.js';
import { createPerson } from './ModelPeople.js';
import { castPerson, seeded } from './people.js';

// Random walkable point inside the hall (past the entrance gate).
function insidePoint(nav, r = Math.random) {
  for (let k = 0; k < 50; k++) { const p = nav.randomFreePoint(r); if (p[1] < 21.5) return p; }
  return [0, 10];
}
const turn = (from, to, k) => { let d = to - from; d = Math.atan2(Math.sin(d), Math.cos(d)); return from + d * k; };

// Conversation groups: centre and how many people (wheelchair = one member is seated).
const GROUPS = [
  { c: [-3.5, 5.5], n: 3 }, { c: [4, -6], n: 2, wheelchair: true }, { c: [-19, 3], n: 2 }, { c: [21, -9], n: 3 },
  { c: [27, 13.5], n: 2 }, { c: [-3.2, -12], n: 3 }, { c: [-24, 13], n: 2, wheelchair: true }, { c: [10.5, 21], n: 2 },
  { c: [-29, 20.5], n: 3 }, { c: [17, 16.8], n: 2 },
];

export class Attendees {
  /** spots: booth fronts [{ x, z, yaw }] where wanderers stop to browse. */
  constructor(scene, nav, wanderers = 26, spots = []) {
    this.nav = nav; this.spots = spots;
    this.list = [];
    this.keepOut = [];   // { x, z, r }: places walkers step around (e.g. a TV crew filming) — see press.js
    const r = seeded(11);
    const make = (look, x, z, yaw, { seated = false } = {}) => {
      const hi = createPerson(look);
      const obj = new THREE.Group();
      if (seated) { obj.add(createWheelchair()); hi.root.position.z = -0.04; }
      obj.add(hi.root);
      obj.position.set(x, 0, z); obj.rotation.y = yaw;
      scene.add(obj);
      const a = { lod: obj, hi, look, seated, yaw, speed: 0.95 + r() * 0.45, path: null, wait: r() * 4, browse: 0, face: null, wave: 0, waveCd: 0, talk: false, listen: false, group: null };
      this.list.push(a);
      return a;
    };

    // Conversation groups
    this.groups = GROUPS.map((gr, gi) => {
      const members = [];
      for (let k = 0; k < gr.n; k++) {
        const ang = (k / gr.n) * Math.PI * 2 + gi;
        const rad = gr.n === 2 ? 0.58 : 0.72;
        const x = gr.c[0] + Math.sin(ang) * rad, z = gr.c[1] + Math.cos(ang) * rad;
        const seated = gr.wheelchair && k === 0;
        const look = castPerson(r);
        if (seated) { look.prop = null; look.backpack = null; }
        if (look.prop === 'phone') look.prop = null; // people in conversation put their phones away
        const a = make(look, x, z, Math.atan2(gr.c[0] - x, gr.c[1] - z), { seated });
        a.group = gi; a.act = r() < 0.3 ? 'clasp' : undefined;
        members.push(a);
      }
      return { members, speaker: 0, next: 3 + r() * 4 };
    });

    // Wanderers
    for (let i = 0; i < wanderers; i++) {
      const [x, z] = insidePoint(nav, r);
      make(castPerson(r), x, z, r() * Math.PI * 2);
    }
    // Hall roaming is only considered when the attendee is visible from the camera.
    this._v = new THREE.Vector3();
  }

  // Pick the next destination: usually a booth to browse, sometimes just somewhere in the hall.
  nextTarget(a) {
    if (this.spots.length && Math.random() < 0.65) {
      const s = this.spots[Math.floor(Math.random() * this.spots.length)];
      const j = (Math.random() - 0.5) * 2.4;
      return { x: s.x + Math.cos(s.yaw) * j, z: s.z - Math.sin(s.yaw) * j, face: s.yaw };
    }
    const [x, z] = insidePoint(this.nav);
    return { x, z, face: null };
  }

  update(dt, playerPos, camera) {
    // Conversation turn-taking
    for (const g of this.groups) {
      g.next -= dt;
      if (g.next <= 0) { g.speaker = (g.speaker + 1 + Math.floor(Math.random() * (g.members.length - 1))) % g.members.length; g.next = 3 + Math.random() * 6; }
      g.members.forEach((a, k) => { a.talk = k === g.speaker; a.listen = k !== g.speaker; });
    }

    for (const a of this.list) {
      const p = a.lod.position;
      let spd = 0;
      const pdx = playerPos.x - p.x, pdz = playerPos.z - p.z, pd2 = pdx * pdx + pdz * pdz;
      if (a.group == null) {
        if (!a.path || !a.path.length) {
          a.wait -= dt;
          if (a.face != null) a.yaw = turn(a.yaw, a.face, Math.min(1, dt * 3));
          if (a.wait <= 0) {
            const tg = this.nextTarget(a);
            a.path = this.nav.findPath(p.x, p.z, tg.x, tg.z);
            if (a.path) { a.path.shift(); a.face = tg.face; a.browse = tg.face != null; } else a.face = null;
            a.wait = a.browse ? 6 + Math.random() * 10 : 2 + Math.random() * 5;
          }
        } else {
          const [tx, tz] = a.path[0];
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
          if (d < 0.3 || this.keepOut.some((k) => Math.hypot(tx - k.x, tz - k.z) < k.r + 0.4)) a.path.shift(); // skip waypoints inside a keep-out
          else {
            // Slow down and wait politely if the player is right in front.
            const pd = Math.sqrt(pd2);
            const blocked = pd < 1.3 && (pdx * dx + pdz * dz) / (pd * d) > 0.5;
            spd = blocked ? 0 : a.speed;
            let mx = dx / d, mz = dz / d;
            // Step around keep-out circles: steer sideways (the side that's already closer) as they near one.
            for (const k of this.keepOut) {
              const ox = p.x - k.x, oz = p.z - k.z, od = Math.hypot(ox, oz), R = k.r + 0.9;
              if (od < R && od > 1e-3) {
                const nx = ox / od, nz = oz / od, push = (R - od) / R;
                const side = (-nz * mx + nx * mz) >= 0 ? 1 : -1;            // go round on the side they're heading
                mx += nx * push * 1.5 + -nz * side * push; mz += nz * push * 1.5 + nx * side * push;
                const n = Math.hypot(mx, mz) || 1; mx /= n; mz /= n;
              }
            }
            p.x += mx * spd * dt; p.z += mz * spd * dt;
            a.yaw = turn(a.yaw, Math.atan2(mx, mz), Math.min(1, dt * 6));
          }
        }
      } else if (pd2 < 12) {
        // Turn a little toward a nearby player, and greet them the first time they come close.
        a.yaw = turn(a.yaw, Math.atan2(pdx, pdz), Math.min(1, dt * 1.5) * 0.3);
        if (pd2 < 7 && a.waveCd <= 0 && !a.seated && Math.random() < 0.5) { a.wave = 2.2; }
        if (pd2 < 7) a.waveCd = 25;
      }
      a.waveCd -= dt;
      a.wave = Math.max(0, a.wave - dt);
      a.lod.rotation.y = a.yaw;
      if (a.seated) { a.hi.update(dt, 0, { pose: 'sit', talk: a.talk }); continue; }
      {
        const waveK = a.wave > 0 ? Math.min(1, a.wave * 2, (2.2 - a.wave) * 3) : 0;
        const browsing = !spd && a.browse && (!a.path || !a.path.length);
        a.hi.update(dt, spd, { talk: a.talk, listen: a.listen || browsing, wave: waveK, act: a.act ?? (browsing && !a.look.prop ? 'clasp' : undefined) });
      }
    }
  }

  // Treat attendees as soft circular obstacles for the player.
  pushOut(pos, r) {
    for (const a of this.list) {
      const p = a.lod.position, dx = pos.x - p.x, dz = pos.z - p.z, d2 = dx * dx + dz * dz, R = r + (a.seated ? 0.55 : 0.3);
      if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x += (dx / d) * (R - d); pos.z += (dz / d) * (R - d); }
    }
  }
}
