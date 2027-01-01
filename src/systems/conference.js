// Conference theatre entry + seated view.
//  • Any empty seat you look at inside the theatre is highlighted; E sits you in it.
//  • The theatre's glass doors stay shut until the visitor scans their badge at the stand
//    outside (he turns to the reader and holds his badge to it, a beep, the doors slide open).
//  • Walking in for the first time after scanning: the audience applauds — the session is live.
//  • Sitting in the reserved seat switches to a first-person view through his eyes, so you can
//    look around the room with the mouse (V switches between first and third person any time).
import * as THREE from 'three';
import { store, toast } from '../state/store.js';
import { playApplause } from './applause.js';

export function setupConference(game) {
  const th = game.hall.theatre, rig = game.rig, player = game.player;

  // Badge scan stand → open the doors.
  game.interaction.items.push(th.scan);
  game.interaction.suppressNear = (p) => th.inside(p);
  game.interaction.onTheatreScan = () => {
    if (th.doorsOpen) return;
    const p = player.pos, r = th.scan.reader;
    player.yaw = Math.atan2(r.x - p.x, r.z - p.z); player.root.rotation.y = player.yaw;
    const t = player.scan() || 1.2;
    game.audio.beep?.();
    setTimeout(() => {
      th.setDoorsOpen(true);
      game.audio.chime?.();
      toast('Badge accepted — the keynote is in session, come in', 'success', 3600);
    }, Math.min(1800, t * 1000 * 0.6));
  };
  th.onEnter = () => playApplause(game.audio);
  // Applause breaks in the keynote programme (the audience claps along on screen).
  th.onApplause = (secs) => playApplause(game.audio, { duration: Math.max(2.5, secs), people: 110, level: 0.5 });

  // A short dip to black hides the jump into (and out of) a seat.
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;background:#05070c;opacity:0;pointer-events:none;z-index:40;transition:opacity .45s ease';
  document.body.appendChild(fade);
  const dip = () => { fade.style.transition = 'none'; fade.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { fade.style.transition = 'opacity .45s ease'; fade.style.opacity = '0'; })); };

  // Eye position of the current avatar (rigged model: face-front bone; stand-in: fixed height).
  let cachedFor = null, head = null, face = null;
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  rig.eyes = (out) => {
    const av = player.avatar;
    if (cachedFor !== av) {
      cachedFor = av; head = face = null;
      av?.root?.traverse((o) => { if (o.isBone) { if (/^head$/i.test(o.name)) head = o; if (/^headfront$/i.test(o.name)) face = o; } });
    }
    fwd.set(Math.sin(player.root.rotation.y), 0, Math.cos(player.root.rotation.y));
    if (head) {
      head.getWorldPosition(out);
      if (face) { face.getWorldPosition(tmp); out.lerp(tmp, 0.75); out.y = Math.max(out.y, tmp.y); }
      else out.y += 0.09;
      out.addScaledVector(fwd, 0.1);
      return true;
    }
    out.copy(player.pos); out.y += store.get().seated ? 1.18 : 1.62; out.addScaledVector(fwd, 0.12);
    return true;
  };

  // Seated → first person, looking at the stage; standing restores the previous view.
  let prevFP = false, prevPitch = 0.32;
  let wasSeated = store.get().seated;
  store.subscribe((s) => {
    if (s.seated === wasSeated) return;
    wasSeated = s.seated;
    dip();
    if (s.seated) {
      prevFP = rig.firstPerson; prevPitch = rig.pitch;
      rig.setFirstPerson(true);
      const p = player.pos; rig.yaw = Math.atan2(p.x, 29 + p.z); rig.pitch = 0.04; rig.snap(); // face the LED wall (x 0, z −29)
      toast('Look around with the mouse · V switches view · E to leave', 'info', 4200);
    } else {
      rig.setFirstPerson(prevFP);
      // Camera goes behind him as he faces the way out, so the exit is ahead on screen.
      const f = rig.facing?.(); if (Number.isFinite(f)) rig.yaw = f + Math.PI;
      rig.pitch = prevPitch; rig.snap();
    }
  });
}
