// "Days pass…" at the home desk, as a short cinematic time-lapse (about 11 s):
//   the visitor finishes up in the late afternoon, stands, and walks out of shot as the sun sets;
//   the room lights go off and the empty flat runs through the nights and days (sunlight sweeping
//   across the floor, the sky going gold → navy → dawn, clouds streaming by); on the morning of
//   Saturday they walk back in, sit down, and the e-badge email arrives.
// Everything it changes (sun, sky, fog, exposure, room lights, image-based light) is restored
// when it ends or is stopped.
import * as THREE from 'three';

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const C = (c) => new THREE.Color(c);
const SKY = {
  day: { top: C('#7fb2e0'), mid: C('#f3e1c6') },
  gold: { top: C('#5d7fb4'), mid: C('#ffb27a'), horizon: C('#f39a72') },
  night: { top: C('#0a1631'), mid: C('#1d2d52'), horizon: C('#2c3a5e') },
};
const DOWN = new THREE.Vector3(0, -1, 0);
const SUN_DAY = C('#ffe6c4'), SUN_GOLD = C('#ff9452');

// Clock keyframes: [seconds, hour since Wed 00:00]. Slow while someone is in shot, fast when empty.
const CLOCK = [[0, 16.6], [1.4, 17.2], [4.0, 18.5], [7.2, 79.6], [8.6, 80.4], [11.2, 81.2]];
const T_END = 11.2;
const hourAt = (t) => {
  for (let i = 1; i < CLOCK.length; i++) {
    const [t0, h0] = CLOCK[i - 1], [t1, h1] = CLOCK[i];
    if (t <= t1) { const u = (t - t0) / (t1 - t0); return h0 + (h1 - h0) * (i === 3 ? u : u * u * (3 - 2 * u)); }
  }
  return CLOCK[CLOCK.length - 1][1];
};

// Room-local route from the chair out of shot to the right (towards the kitchen and hallway) — reversed to come back.
const ROUTE = [[0, 0.12], [0.3, 0.9], [1.4, 1.35], [2.6, 1.5], [3.4, 1.5]];
const pathPoint = (d) => {
  for (let i = 1; i < ROUTE.length; i++) {
    const [x0, z0] = ROUTE[i - 1], [x1, z1] = ROUTE[i], L = Math.hypot(x1 - x0, z1 - z0);
    if (d <= L) return { x: x0 + (x1 - x0) * d / L, z: z0 + (z1 - z0) * d / L, yaw: Math.atan2(x1 - x0, z1 - z0) };
    d -= L;
  }
  const [x0, z0] = ROUTE[ROUTE.length - 2], [x1, z1] = ROUTE[ROUTE.length - 1];
  return { x: x1, z: z1, yaw: Math.atan2(x1 - x0, z1 - z0) };
};
const ROUTE_LEN = ROUTE.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]), 0);
const PACE = 2.3; // m/s: a brisk, slightly fast-forwarded walk

export function startTimelapse(game, { onHour, onDone } = {}) {
  const office = game.office, room = office.group, town = game.town, scene = game.scene, R = game.renderer;
  const [skyRect, ceil, lamp] = office.interiorLights;
  const U = town.sky.material.uniforms;
  // Remember everything we touch.
  const saved = {
    exposure: R.toneMappingExposure, sunColor: game.sun.color.clone(), sunI: game.sun.intensity,
    hemiI: game.hemi.intensity, hemiColor: game.hemi.color.clone(),
    top: U.top.value.clone(), mid: U.mid.value.clone(), horizon: U.horizon.value.clone(), sunU: U.sun.value.clone(),
    fog: scene.fog?.color.clone(), lights: [skyRect, ceil, lamp].map((l) => [l.intensity, l.color.clone()]),
    shadowEvery: game.shadowEvery, cloudX: town.cloudGroup?.position.x || 0,
  };
  const envMats = new Map(), glowMats = new Set();
  scene.traverse((o) => [].concat(o.material || []).forEach((m) => {
    if (m.envMapIntensity !== undefined && !envMats.has(m)) envMats.set(m, m.envMapIntensity);
  }));
  room.traverse((o) => { const m = o.material; if (m?.isMeshBasicMaterial && m.color.getHexString() === 'fff8ec') glowMats.add(m); });
  const cloudMat = town.cloudGroup?.children[0]?.material;
  const cloudEm = cloudMat?.emissiveIntensity;
  const dayHorizon = saved.horizon.clone();

  // Camera: from the kitchen-island corner towards the desk and the open window, easing in slowly.
  const L = (x, y, z) => room.localToWorld(new THREE.Vector3(x, y, z));
  const camA = L(2.5, 1.8, 3.7), camB = L(2.15, 1.72, 3.2), look = L(-0.75, 0.95, -0.25);
  office.lapseCam = { pos: camA.clone(), look };

  const person = office.person, root = person.root;
  const seat = { x: root.position.x, z: root.position.z, yaw: root.rotation.y };
  const q = room.getWorldQuaternion(new THREE.Quaternion());
  const sunDir = new THREE.Vector3();
  let t = 0, done = false, lightsOn = 1;

  const pose = (tt) => {
    // 0–1.4 seated · 1.4–2.1 stand · walk out · gone · 7.2 walk in · sit at the end
    const outT = 2.1, outEnd = outT + ROUTE_LEN / PACE, inT = 7.6, inEnd = inT + ROUTE_LEN / PACE;
    if (tt < 1.4 || tt >= inEnd + 0.25) return { sit: true, x: seat.x, z: seat.z, yaw: seat.yaw, visible: true, typing: tt < 1.4 || tt > inEnd + 0.9 };
    if (tt < outT) { const u = smooth(1.4, outT, tt); return { sit: false, x: seat.x, z: seat.z + 0.25 * u, yaw: seat.yaw, visible: true, speed: 0 }; }
    if (tt < outEnd) { const p = pathPoint((tt - outT) * PACE); return { sit: false, ...p, visible: true, speed: PACE }; }
    if (tt < inT) return { visible: false };
    if (tt < inEnd) { const p = pathPoint(ROUTE_LEN - (tt - inT) * PACE); return { sit: false, x: p.x, z: p.z, yaw: p.yaw + Math.PI, visible: true, speed: PACE }; }
    // turn to the desk and lower into the chair
    const u = smooth(inEnd, inEnd + 0.25, tt);
    return { sit: false, x: seat.x, z: seat.z + 0.25 * (1 - u), yaw: seat.yaw, visible: true, speed: 0 };
  };

  const light = (h) => {
    const hod = ((h % 24) + 24) % 24;
    const el = Math.sin(((hod - 6) / 12) * Math.PI);          // −1 … 1, positive in daytime
    const day = smooth(-0.1, 0.3, el);
    const gold = smooth(-0.16, 0.02, el) * (1 - smooth(0.06, 0.4, el));
    // the sun swings across the window: low from one side in the morning, the other at sunset
    const a = THREE.MathUtils.clamp((hod - 12) / 6, -1.25, 1.25) * 0.95, ang = Math.max(0.08, Math.asin(Math.max(el, 0)) * 0.9);
    sunDir.set(-Math.cos(a) * Math.cos(ang), Math.sin(ang), Math.sin(a) * Math.cos(ang)).applyQuaternion(q).normalize();
    game.sunDir = sunDir;
    game.sun.intensity = saved.sunI * day * (1 + gold * 0.35);
    game.sun.color.copy(SUN_DAY).lerp(SUN_GOLD, gold);
    game.hemi.intensity = saved.hemiI * (0.3 + 0.7 * day);
    game.hemi.color.copy(saved.hemiColor).lerp(SKY.night.mid, 1 - day);
    // sky dome + fog
    U.top.value.copy(SKY.night.top).lerp(SKY.day.top, day).lerp(SKY.gold.top, gold * 0.6);
    U.mid.value.copy(SKY.night.mid).lerp(SKY.day.mid, day).lerp(SKY.gold.mid, gold * 0.85);
    U.horizon.value.copy(SKY.night.horizon).lerp(dayHorizon, day).lerp(SKY.gold.horizon, gold * 0.8);
    U.sun.value.copy(el > -0.05 ? sunDir : DOWN);
    scene.fog?.color.copy(U.horizon.value);
    if (cloudMat) { cloudMat.emissiveIntensity = cloudEm * (0.08 + 0.92 * day); cloudMat.color.copy(SKY.night.mid).lerp(C('#ffffff'), 0.25 + 0.75 * day).lerp(SKY.gold.mid, gold * 0.5); }
    for (const [m, base] of envMats) m.envMapIntensity = base * (0.22 + 0.78 * day);
    R.toneMappingExposure = saved.exposure * (0.82 + 0.18 * day);
    // indoors: window daylight (moonlit blue at night) and the room lights, on only while someone is home
    skyRect.intensity = saved.lights[0][0] * (0.3 + 0.7 * day) * (1 + gold * 0.2);
    skyRect.color.copy(C('#5d72b0')).lerp(saved.lights[0][1], day).lerp(SUN_GOLD, gold * 0.35);
    ceil.intensity = saved.lights[1][0] * lightsOn * (1.2 - 0.4 * day);
    lamp.intensity = saved.lights[2][0] * lightsOn * (1.5 - 0.6 * day);
    for (const m of glowMats) m.color.set('#fff8ec').multiplyScalar(0.25 + 0.75 * lightsOn);
    return hod;
  };

  const api = {
    update(dt) {
      if (done) return;
      t = Math.min(T_END, t + dt);
      const h = hourAt(t);
      const p = pose(t);
      // lights click off a moment after they leave; back on when they come home
      const want = p.visible ? 1 : 0;
      lightsOn += (want - lightsOn) * (1 - Math.exp(-dt * 14));
      light(h);
      game.shadowEvery = 1; // the sun is moving: refresh its shadows every frame
      if (town.cloudGroup) town.cloudGroup.position.x += dt * (t > 4 && t < 7.2 ? 160 : 12); // clouds race by while it's empty
      root.visible = p.visible;
      if (p.visible) { root.position.x = p.x; root.position.z = p.z; root.rotation.y = p.yaw; }
      person.update(dt, p.speed || 0, p.sit ? { pose: 'sit', typing: p.typing } : {});
      const e = smooth(0, T_END, t);
      office.lapseCam.pos.copy(camA).lerp(camB, e);
      onHour?.(h);
      if (t >= T_END) api.stop(true);
    },
    stop(finished = false) {
      if (done) return; done = true;
      Object.assign(game, { sunDir: null, shadowEvery: saved.shadowEvery });
      R.toneMappingExposure = saved.exposure;
      game.sun.color.copy(saved.sunColor); game.sun.intensity = saved.sunI;
      game.hemi.intensity = saved.hemiI; game.hemi.color.copy(saved.hemiColor);
      U.top.value.copy(saved.top); U.mid.value.copy(saved.mid); U.horizon.value.copy(saved.horizon); U.sun.value.copy(saved.sunU);
      if (saved.fog) scene.fog.color.copy(saved.fog);
      if (cloudMat) { cloudMat.emissiveIntensity = cloudEm; cloudMat.color.set('#ffffff'); }
      if (town.cloudGroup) town.cloudGroup.position.x = saved.cloudX;
      for (const [m, base] of envMats) m.envMapIntensity = base;
      [skyRect, ceil, lamp].forEach((l, i) => { l.intensity = saved.lights[i][0]; l.color.copy(saved.lights[i][1]); });
      for (const m of glowMats) m.color.set('#fff8ec');
      root.visible = true; root.position.x = seat.x; root.position.z = seat.z; root.rotation.y = seat.yaw;
      office.lapse = null; office.lapseCam = null;
      if (finished) onDone?.();
    },
  };
  office.lapse = api;
  return api;
}
