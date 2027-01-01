// Show-day clock and light. The doors open at 09:30; a game hour passes every ~3 real minutes
// (capped at 17:30). The sun swings from a low, cool morning position through midday to a lower,
// warmer late afternoon, and the hall's roof lights fade up as the daylight through the glass drops.
import * as THREE from 'three';
import { store } from '../state/store.js';
import { SUN_DIR } from './Town.js';

const START = 9.5, END = 17.5, SECS_PER_HOUR = 180;
const lerp = THREE.MathUtils.lerp;
const COL = { morning: new THREE.Color('#fff3e2'), noon: new THREE.Color('#ffdcb0'), late: new THREE.Color('#ffb06a') };
const HALL = { morning: new THREE.Color('#fffaf0'), late: new THREE.Color('#ffe9cc') };

export function setupDaylight(game) {
  const base = SUN_DIR.clone();
  const baseAz = Math.atan2(base.z, base.x), baseEl = Math.asin(base.y);
  const dir = new THREE.Vector3(), tmp = new THREE.Color();
  const U = game.town?.sky?.material?.uniforms;
  let hours = START, last = performance.now(), shownMin = -1, active = false;

  const fmt = (h) => { const hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${hh}:${String(mm).padStart(2, '0')}`; };

  function apply(h) {
    // 0 at opening, 1 at close; midday (13:00) at ~0.44.
    const u = (h - START) / (END - START);
    const az = baseAz + lerp(0.75, -0.95, u);
    const el = baseEl * (u < 0.44 ? lerp(0.72, 1, u / 0.44) : lerp(1, 0.5, (u - 0.44) / 0.56));
    dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    game.sunDir = dir;
    if (U?.sun) U.sun.value.copy(dir);
    tmp.copy(u < 0.44 ? COL.morning : COL.noon).lerp(u < 0.44 ? COL.noon : COL.late, u < 0.44 ? u / 0.44 : (u - 0.44) / 0.56);
    game.sun.color.copy(tmp);
    // Morning reads brighter and crisper; by late afternoon the room leans on its own lights.
    game.renderer.toneMappingExposure = lerp(0.99, 0.93, u);
    game.hallLightScale = lerp(0.9, 1.15, u);
    game.hallLight?.color.copy(HALL.morning).lerp(HALL.late, u);
    if (game.hemi) game.hemi.intensity = (game.hemi.userData.base ??= game.hemi.intensity) * lerp(1.05, 0.9, u);
  }

  function restore() {
    game.sunDir = null;
    if (U?.sun) U.sun.value.copy(SUN_DIR);
    game.sun.color.set('#ffdcb0');
    game.renderer.toneMappingExposure = 0.95;
    game.hallLightScale = 1;
    game.hallLight?.color.set('#fff4e4');
    if (game.hemi?.userData.base != null) game.hemi.intensity = game.hemi.userData.base;
  }

  function tick() {
    requestAnimationFrame(tick);
    const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
    const s = store.get();
    const on = s.phase === 'play' && !s.timeskip;
    if (!on) { if (active) { active = false; restore(); } return; }
    if (!active) { active = true; hours = s.showClock ?? START; }
    if (!s.paused && !s.seated) hours = Math.min(END, hours + dt / SECS_PER_HOUR);
    else if (!s.paused) hours = Math.min(END, hours + dt / SECS_PER_HOUR * 0.6); // talks still pass time
    apply(hours);
    const min = Math.floor(hours * 60);
    if (min !== shownMin) { shownMin = min; store.set({ showClock: hours, showClockText: fmt(hours) }); }
  }
  requestAnimationFrame(tick);
  return { get hours() { return hours; }, set hours(h) { hours = THREE.MathUtils.clamp(h, START, END); store.set({ showClock: hours }); } };
}
