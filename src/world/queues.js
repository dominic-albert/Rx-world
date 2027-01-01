// Other visitors arriving in the entrance lobby: they come in through the main doors, some print a
// badge at the right-hand kiosk, then queue at the gate lanes either side of the visitor's own lane,
// scan in one at a time (that lane's flaps swing open), walk through into the hall and on out of
// view — then quietly loop back round to the doors to arrive again.
// The middle lane and the left kiosk are left free for the visitor. Kiosk use pauses while the
// visitor is printing their own badge or standing at the kiosks.
import * as THREE from 'three';
import { createPerson } from './ModelPeople.js';
import { castPerson, seeded } from './people.js';
import { GATE_Z } from './Hall.js';
import { KIOSK_POINT } from '../systems/kiosk.js';
import { store } from '../state/store.js';

const KRY = 0.3, FWD = new THREE.Vector2(Math.sin(KRY), Math.cos(KRY));
const KIOSK_USE = new THREE.Vector2(-7.17, 20.47).addScaledVector(FWD, 0.62);         // in front of the right kiosk
const KIOSK_WAIT = KIOSK_USE.clone().add(new THREE.Vector2(0.75, 1.0));
const KIOSK_FACE = Math.atan2(-FWD.x, -FWD.y);
const SLOT = 0.85, MAX_Q = 3;
const turn = (from, to, k) => { let d = to - from; d = Math.atan2(Math.sin(d), Math.cos(d)); return from + d * k; };

export function setupQueues(game) {
  const hall = game.hall, r = seeded(777);
  const lanes = [0, 1, 3, 4].map((i) => ({ i, x: hall.laneCentres[i], q: [] }));   // lane 2 is the visitor's
  const kiosk = { user: null, waiting: null };
  const agents = [];
  for (let k = 0; k < 10; k++) {
    const p = createPerson(castPerson(r));
    hall.group.add(p.root);
    const a = { p, x: 0, z: 0, yaw: Math.PI, state: 'gone', t: 1 + k * 1.6, target: null, lane: null, speed: 1.0 + r() * 0.3 };
    p.root.visible = false;
    agents.push(a);
  }
  // A few already queueing when the visitor first walks in.
  agents.slice(0, 5).forEach((a, k) => { const ln = lanes[k % lanes.length]; if (ln.q.length < MAX_Q) { ln.q.push(a); a.lane = ln; a.state = 'queue'; const s = ln.q.length - 1; a.x = ln.x; a.z = GATE_Z + 0.95 + s * SLOT; a.p.root.visible = true; a.t = 2 + Math.random() * 4; } });

  const frustum = new THREE.Frustum(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  const inView = (x, z) => { m.multiplyMatrices(game.camera.projectionMatrix, game.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(m); return frustum.containsPoint(v.set(x, 1, z)); };
  const shortest = () => lanes.filter((l) => l.q.length < MAX_Q).sort((a, b) => a.q.length - b.q.length)[0];
  const kioskFree = () => {
    const s = store.get(), pp = game.player.pos;
    return !s.kioskScan && !s.badgeDonning && Math.hypot(pp.x - KIOSK_POINT.x, pp.z - KIOSK_POINT.z) > 3.5;
  };

  // The visitor can't walk through them.
  const prevPush = game.attendees.pushOut.bind(game.attendees);
  game.attendees.pushOut = (pos, rad) => {
    prevPush(pos, rad);
    for (const a of agents) {
      if (a.state === 'gone') continue;
      const dx = pos.x - a.x, dz = pos.z - a.z, d2 = dx * dx + dz * dz, R = rad + 0.3;
      if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x += (dx / d) * (R - d); pos.z += (dz / d) * (R - d); }
    }
  };

  // Walk towards (tx, tz); returns true on arrival. Waits if the visitor is right in front.
  const walk = (a, tx, tz, dt) => {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.08) { a.spd = 0; return true; }
    const pp = game.player.pos, px = pp.x - a.x, pz = pp.z - a.z, pd = Math.hypot(px, pz);
    const blocked = pd < 1.1 && (px * dx + pz * dz) / (pd * d) > 0.55;
    a.spd = blocked ? 0 : Math.min(a.speed, d * 2.5);
    a.x += (dx / d) * a.spd * dt; a.z += (dz / d) * a.spd * dt;
    if (a.spd > 0.05) a.yaw = turn(a.yaw, Math.atan2(dx, dz), Math.min(1, dt * 7));
    return false;
  };

  let last = performance.now();
  const tick = () => {
    requestAnimationFrame(tick);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (store.get().phase !== 'play' || !hall.group.visible) return;
    const pp = game.player.pos;
    const near = Math.hypot(pp.x, pp.z - 22) < 45;   // only animate while the visitor is around the lobby
    for (const a of agents) {
      a.t -= dt; a.spd = 0;
      let o = {};
      switch (a.state) {
        case 'gone':                        // off stage: come back in through the main doors when unseen
          if (a.t > 0) break;
          a.x = -3 + Math.random() * 6; a.z = 29.2; a.yaw = Math.PI;
          if (inView(a.x, a.z) && a.t > -8) break;
          a.p.root.visible = true;
          a.state = 'enter';
          a.wantKiosk = Math.random() < 0.4;
          break;
        case 'enter': {
          if (a.wantKiosk && !kiosk.waiting && kioskFree()) { a.state = 'toKiosk'; kiosk.waiting = a; break; }
          const ln = shortest();
          if (!ln) { walk(a, a.x, 25, dt); break; }             // every lane full: hang back in the lobby
          ln.q.push(a); a.lane = ln; a.state = 'queue';
          break;
        }
        case 'toKiosk':
          if (kiosk.user == null && kioskFree()) { if (walk(a, KIOSK_USE.x, KIOSK_USE.y, dt)) { kiosk.user = a; kiosk.waiting = null; a.state = 'kiosk'; a.t = 5 + Math.random() * 3; a.p.drv?.scan?.(); } }
          else if (walk(a, KIOSK_WAIT.x, KIOSK_WAIT.y, dt)) a.yaw = turn(a.yaw, KIOSK_FACE, Math.min(1, dt * 3));
          break;
        case 'kiosk':
          a.yaw = turn(a.yaw, KIOSK_FACE, Math.min(1, dt * 4));
          if (a.t <= 0) { kiosk.user = null; a.state = 'enter'; a.wantKiosk = false; }
          break;
        case 'queue': {
          const s = a.lane.q.indexOf(a), tz = GATE_Z + 0.95 + s * SLOT;
          if (walk(a, a.lane.x, tz, dt)) {
            a.yaw = turn(a.yaw, Math.PI, Math.min(1, dt * 4));
            o = { listen: s > 0, act: s > 0 && a.p.look?.prop !== 'phone' ? 'clasp' : undefined };
            if (s === 0 && a.t <= 0) { a.state = 'scan'; a.t = 1.6; a.p.drv?.scan?.(); }
          } else if (s === 0 && a.t <= 0) a.t = 1.5 + Math.random() * 2.5;
          break;
        }
        case 'scan':
          if (a.t <= 0) { hall.openLane(a.lane.i, 2.6); a.lane.q.shift(); a.lane.q.forEach((b, k) => { if (k === 0) b.t = 2.5 + Math.random() * 3; }); a.state = 'through'; }
          break;
        case 'through':
          if (walk(a, a.lane.x, GATE_Z - 2.2, dt)) { a.state = 'away'; a.away = { x: a.lane.x * 2.2 + (Math.random() - 0.5) * 4, z: 7 - Math.random() * 6 }; }
          break;
        case 'away':
          if (walk(a, a.away.x, a.away.z, dt) || (!inView(a.x, a.z) && a.z < GATE_Z - 3)) {
            a.p.root.visible = false; a.state = 'gone'; a.lane = null; a.t = 6 + Math.random() * 10;
          }
          break;
      }
      if (!a.p.root.visible) continue;
      a.p.root.position.set(a.x, 0, a.z); a.p.root.rotation.y = a.yaw;
      if (near) a.p.update(dt, a.spd, o);
    }
  };
  tick();
  return { agents, lanes };
}
