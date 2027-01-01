// Assembles the 3D world and runs the frame loop. The UI talks to it through the store, the
// settings store and a few methods (beginTitle, skipCinematic, newGame, continueGame, toTitle…).
//
// One scene: the town, the visitor's home and the RX World Expo (with Innovation Hall A inside
// it). Flow: title (press start → aerial flythrough → main menu) → intro (at home: registration,
// RX Now sign-in) → "a few days later…" → play (exhibition day: start at the expo's main
// entrance, scan in at the gate, explore the hall). The town is the backdrop around the venue.
import * as THREE from 'three';
import { buildEnvironments, installFilmicGrade } from './world/sky.js';
import { createPipeline } from './world/render.js';
import { CollisionWorld, NavGrid } from './world/Collision.js';
import { createHall, GATE_Z } from './world/Hall.js';
import { createBooth } from './world/Booth.js';
import { Attendees } from './world/Attendees.js';
import { setPeopleExclusion, updatePeople } from './world/ModelPeople.js';
const HOME_ZONE = { x: -1.5, z: 272, r: 80 }; // around the apartment building
import { Player } from './player/Player.js';
import { CameraRig } from './player/CameraRig.js';
import { Interaction } from './systems/Interaction.js';
import { Navigation } from './systems/Navigation.js';
import { AudioFX } from './systems/Audio.js';
import { Office } from './world/Office.js';
import { Workplace } from './world/Workplace.js';
import { createTown, HOME_SPAWN, PLAZA_SPAWN, SUN_DIR, insideHall } from './world/Town.js';
import { BOOTHS, SESSION, SESSION_SECONDS } from './data/booths.js';
import { store, completeStep, isUiBlocking, toast, hasSave, newGame } from './state/store.js';
import { settings } from './state/settings.js';

export const SPAWN = { x: 0, z: 27, yaw: Math.PI };

// Cinematic captions by flythrough progress (UI decides how to show them).
const HALL_LIGHT_Y = 10.4;        // below the trusses and high-bay lamps, so the roof casts nothing
const HALL_LIGHT_INTENSITY = 1.85; // the hall's own roof lighting, which replaces the sun indoors
const SUN_INTENSITY = 2.6;

const CAPTIONS = [[0.03, 0.3, 'title'], [0.36, 0.6, 'city'], [0.68, 0.92, 'desk']];

export class Game {
  constructor(canvas) {
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // refreshed on a schedule in frame()
    installFilmicGrade(renderer);          // filmic grade inside the material shaders: no extra pass
    renderer.toneMappingExposure = 0.95;

    const scene = this.scene = new THREE.Scene();
    // Image-based lighting: a painted sky outdoors, a cooler daylight-and-bounce mix in the hall.
    this.envs = buildEnvironments(renderer, SUN_DIR);
    scene.environment = this.envs.outdoor;

    this.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.2, 1500);
    this.post = createPipeline(renderer, scene, this.camera); // AO, bloom, grade (by graphics quality)
    this.audio = new AudioFX();

    // Lighting: warm late-afternoon sun (its shadow map follows the action). The environment map
    // now carries the sky and bounce, so the hemisphere light is only a light touch on top of it.
    scene.add(this.hemi = new THREE.HemisphereLight('#cfe0f5', '#9a8469', 0.42));
    const sun = this.sun = new THREE.DirectionalLight('#ffdcb0', SUN_INTENSITY);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    // Tighter than the old 44: the same map over less ground means denser texels and crisper
    // contact shadows, which is most of what reads as "grounded".
    this.shadowExt = 0; this.setShadowExtent(30);
    sun.shadow.bias = -0.00032; sun.shadow.normalBias = 0.035;
    scene.add(sun, sun.target);

    // Indoors the roof blocks the sun, so nothing would be grounded: everything floats on a flat
    // floor. This stands in for the hall's own roof lighting — a near-vertical light that casts
    // the soft contact shadows under people, booths and furniture. It sits below the trusses so
    // the roof itself is behind it and casts nothing, and only one of the two lights ever casts a
    // shadow at a time, so the cost is unchanged.
    const hallLight = this.hallLight = new THREE.DirectionalLight('#fff4e4', 0);
    hallLight.castShadow = false;
    hallLight.shadow.mapSize.set(2048, 2048);
    hallLight.shadow.bias = -0.0005; hallLight.shadow.normalBias = 0.03;
    Object.assign(hallLight.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 0.5, far: 24 });
    hallLight.shadow.camera.updateProjectionMatrix();
    scene.add(hallLight, hallLight.target);

    // World — the hall first (its nav grid only needs hall colliders), then the town around it.
    const world = this.world = new CollisionWorld();
    const hall = this.hall = createHall(world);
    scene.add(hall.group);
    this.booths = BOOTHS.map((b) => createBooth(b));
    this.booths.forEach((bo) => {
      scene.add(bo.group);
      const p = bo.platformBounds; world.addPad(p.min.x, p.min.z, p.max.x, p.max.z, 0.12);
    });
    world.harvest(scene);
    this.nav = new NavGrid(world, 0.5, 0.45); // built with the gate open so routes pass through it
    hall.setGateOpen(false);
    // Wanderers browse booth fronts: a spot on the aisle in front of each counter, facing the booth.
    const spots = this.booths.map((b) => {
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(b.group.quaternion);
      return { x: b.approachPoint.x + f.x * 1.7, z: b.approachPoint.z + f.z * 1.7, yaw: Math.atan2(-f.x, -f.z) };
    });
    this.attendees = new Attendees(scene, this.nav, 28, spots);

    const town = this.town = createTown({ world });
    scene.add(town.group);
    scene.fog = town.fog;
    this.office = new Office(scene);
    this.workplace = new Workplace(scene);
    world.addBox(-5.9, 267.75, 1.9, 275.9, 'town', 9);      // the house
    world.addBox(-4.1, 266.9, -3.3, 267.8, 'town', 0.3);    // porch step edge (walk up to the door, not through it)
    town.onHorn = (c) => { const d = Math.hypot(c.x - this.player.pos.x, c.z - this.player.pos.z); this.audio.horn(0.07 / (1 + d * 0.15)); };

    this.player = new Player(scene, world, this.attendees);
    this.player.town = town;
    this.player.spawn(HOME_SPAWN.x, HOME_SPAWN.z, HOME_SPAWN.yaw);
    this.player.onStep = (sp) => this.audio.step(sp);
    this.rig = new CameraRig(this.camera, canvas, world);
    this.rig.onLockChange = (locked) => store.set({ pointerLocked: locked });

    const interactables = [
      ...this.booths.map((b) => ({ id: b.id, kind: 'booth', interactPoint: b.interactPoint, radius: b.radius, ring: b.ring, ringMat: b.ringMat })),
      hall.info,
      hall.conference,
      hall.lounge,
      hall.gate,
    ];
    this.interaction = new Interaction(interactables);
    this.interaction.onSit = (seat) => this.sit(seat);
    this.interaction.onStand = () => this.stand();
    this.navigation = new Navigation(scene, this.nav, Object.fromEntries([
      ...this.booths.map((b) => [b.id, b]),
      ['info', { ...hall.info, data: { name: 'Information Desk', code: 'INFO' } }],
      ['conference', { ...hall.conference, data: { name: 'Conference Theatre', code: 'THEATRE' } }],
      ['lounge', { ...hall.lounge, data: { name: 'Networking Lounge', code: 'LOUNGE' } }],
    ]));
    this.navigation.groundHeight = (x, z) => world.groundHeight(x, z);

    // Opening cinematic → captions and menu
    this.office.onCineProgress = (u) => {
      const c = CAPTIONS.find(([a, b]) => u >= a && u <= b)?.[2] || null;
      if (store.get().caption !== c) store.set({ caption: c });
    };
    this.office.onCineEnd = () => { store.set({ titleStage: 'menu', caption: null }); this.audio.setScene('office'); this.audio.setIntroMusic(false, 7); };

    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      this.post?.resize();
      this.office.resize();
      this.workplace.resize();
    });
    this.where = 'town';

    // Performance + settings
    this.prScale = 1; this.ftEma = 16; this.adaptT = 0; this.goodChecks = 0; this.badChecks = 0; this.frameNo = 0;
    this.settleT = 0; this.settled = false;   // Auto quality sizes the machine up once, at the start
    this.baseFov = 58; this.fov = 58;
    this.applySettings(settings.get());
    settings.subscribe((st) => this.applySettings(st));

    // UI-driven state changes (+ sound cues)
    let prev = store.get();
    store.subscribe((s) => {
      if (isUiBlocking(s) && !isUiBlocking(prev)) this.rig.unlock();
      if (s.visited !== prev.visited) this.syncVisited();
      if (s.journey !== prev.journey) hall.setGateOpen(!!(s.journey.badgeScanned || s.journey.entered));
      if (s.phase !== prev.phase || s.where !== prev.where) this.audio.setScene(s.phase === 'play' ? (s.where === 'hall' ? 'hall' : 'street') : s.titleStage === 'cinematic' ? 'city' : 'office');
      if (s.toasts.length > prev.toasts.length && s.toasts.at(-1)?.kind === 'success') this.audio.chime();
      if (s.gateScan && !prev.gateScan) {
        this.audio.beep();
        // Turn to the nearest badge reader and hold the badge out to it.
        const p = this.player.pos, rx = [-3.2, -1.1, 1.1, 3.2].reduce((a, b) => (Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a));
        this.player.yaw = Math.atan2(rx - p.x, GATE_Z + 0.3 - p.z); this.player.root.rotation.y = this.player.yaw;
        this.player.scan();
      }
      if ((s.panel && !prev.panel) || (s.showInventory && !prev.showInventory) || (s.phone && !prev.phone)) this.audio.click();
      prev = s;
    });
    this.syncVisited();
    hall.setGateOpen(!!(store.get().journey.badgeScanned || store.get().journey.entered));
    // Surfaces reflect the environment properly: this is what makes metal, glass and polished
    // floors read as real rather than flat paint. Materials that set their own value keep it.
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (m.envMapIntensity === 1) m.envMapIntensity = 0.85; }); });
    this.clock = new THREE.Clock();
    this.t = 0;
    this.fps = 60;
  }

  // The hall interior (booths, ~100 people, the theatre) is only drawn when you can see into it.
  showHallInterior(on, inside) {
    if (this._hallOn !== on) {
      this._hallOn = on;
      this.hall.group.visible = on;
      this.scene.environment = on ? this.envs.indoor : this.envs.outdoor;
      this.booths.forEach((b) => { b.group.visible = on; });
      this.attendees.list.forEach((a) => { a.lod.visible = on; });
      this.town.setEntranceGlass(!on);
    }
    if (this._inside !== inside) {
      this._inside = inside;
      this.hall.theatre.group.visible = inside;
      // Hand the shadow map over to whichever light can actually reach the floor. The sun also
      // has to dim indoors: with its shadow off it would otherwise pour through the roof and
      // flatten everything. The two cross-fade in frame() so the doorway isn't a hard switch.
      const shadows = this.renderer.shadowMap.enabled;
      this.sun.castShadow = shadows && !inside;
      this.hallLight.castShadow = shadows && inside;
    }
  }

  setShadowExtent(e) {
    if (Math.abs(e - this.shadowExt) < 2) return;
    this.shadowExt = e;
    Object.assign(this.sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 260 + e * 2 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }
  // Centre the sun's shadow map on what the camera is looking at (snapped to texels to avoid shimmer).
  placeSun(focus) {
    const texel = (2 * this.shadowExt) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    const d = this.sunDir || SUN_DIR; // the home time-lapse moves the sun
    this.sun.position.set(fx + d.x * 160, d.y * 160, fz + d.z * 160);
  }

  // --- title flow -----------------------------------------------------------------------
  beginTitle() {
    this.audio.unlock();
    if (settings.get().playIntro) this.playIntro();
    else { this.office.skipCinematic(); }
  }
  playIntro() {
    this.office.startCinematic();
    store.set({ phase: 'title', titleStage: 'cinematic', caption: null });
    this.audio.setScene('city');
    this.audio.setIntroMusic(true, 2.5);
    this.audio.whoosh();
  }
  skipCinematic() { if (store.get().titleStage === 'cinematic') this.office.skipCinematic(); }

  // Main menu actions
  newGame() {
    newGame();
    this.player.spawn(HOME_SPAWN.x, HOME_SPAWN.z, HOME_SPAWN.yaw);
    this.office.showRoom();
  }
  continueGame() {
    const j = store.get().journey;
    if (j.entered) { this.enterWorld('hall'); return; }
    if (j.arrived || (j.registered && j.appSignedIn)) { this.enterWorld('plaza'); completeStep('arrived'); return; }
    this.office.showRoom();
    store.set({ phase: 'intro' });
  }
  toTitle() {
    this.audio.hush();
    if (store.get().seated) this.stand();
    this.rig.unlock();
    this.office.showRoom(); this.office.typing = false;
    store.set({ phase: 'title', titleStage: 'menu', paused: false, panel: null, phone: false, showInventory: false, openItem: null, showHelp: false, showRestart: false, navTarget: null, suggestion: null });
  }
  // Walk back in through the front door: the home interior (RX Now, badge, "head to the show").
  goHome() {
    this.rig.unlock();
    this.office.showRoom(); this.office.typing = false;
    store.set({ phase: 'intro', panel: null, navTarget: null, suggestion: null, phone: false });
  }
  hasSave() { return hasSave(); }

  // --- settings & performance ------------------------------------------------------------
  applySettings(st) {
    const r = this.renderer;
    this.prCap = st.quality === 'low' ? 1 : st.quality === 'medium' ? 1.25 : Math.min(devicePixelRatio, st.quality === 'high' ? 2 : 1.75);
    if (st.quality !== 'auto') this.prScale = 1;
    r.setPixelRatio(this.prCap * this.prScale);
    this.post?.setMode(st.quality === 'low' ? 'off' : st.quality === 'medium' ? 'medium' : 'high'); this.post?.resize();
    const shadows = st.quality !== 'low';
    if (shadows !== r.shadowMap.enabled) {
      r.shadowMap.enabled = shadows;
      this.sun.castShadow = shadows && !this._inside;
      this.hallLight.castShadow = shadows && !!this._inside;
      const refresh = (o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); };
      this.scene.traverse(refresh);
    }
    const size = st.quality === 'high' ? 3072 : st.quality === 'medium' ? 1536 : 2048;
    if (this.hallLight.shadow.mapSize.x !== size) { this.hallLight.shadow.mapSize.set(size, size); this.hallLight.shadow.map?.dispose(); this.hallLight.shadow.map = null; }
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.shadowEvery = 1; // refresh every frame: half-rate shadows visibly stutter under moving people
    this.rig.sensitivity = st.mouseSensitivity;
    this.rig.invertY = st.invertY;
    this.baseFov = st.fov;
    // Accessibility: no speed FOV kick, calmer camera, no UI animation; UI text scale.
    this.reduceMotion = !!st.reduceMotion;
    document.documentElement.classList.toggle('reduce-motion', this.reduceMotion);
    document.documentElement.style.setProperty('--ui-scale', String(st.textScale || 1));
    this.audio.setVolume(st.volume);
    this.audio.setSoundOn(st.sound !== false);
    this.audio.setMusicOn(st.music !== false);
  }

  // Auto quality. Watching the picture change mid-visit is worse than a slightly lower setting,
  // so the machine is sized up in the first few seconds — while the welcome card still covers the
  // view — and then left alone. After that only a sustained, serious drop moves anything, in one
  // small step at a time, and the effects never switch back on mid-visit.
  adapt(raw) {
    if (settings.get().quality !== 'auto' || raw > 0.1 || document.hidden) return;
    this.ftEma += (raw * 1000 - this.ftEma) * (this.settled ? 0.05 : 0.12);
    // The clock only runs once the world is actually on screen (loading frames say nothing).
    if (store.get().phase !== 'play') return;
    this.settleT = (this.settleT || 0) + raw;
    if (this.settleT < 1.2) return;                       // ignore the first second: still warming up
    const settling = this.settleT < 6;
    this.adaptT += raw;
    if (this.adaptT < (settling ? 0.5 : 2)) return;
    this.adaptT = 0;
    if (!settling && !this.settled) { this.settled = true; }
    const need = settling ? 1 : 3;                        // after settling, demand sustained evidence
    // Effects first (AO is the expensive one), resolution after that. Once dropped, they stay
    // dropped for the rest of the visit: flipping back and forth is exactly what reads as a glitch.
    if (this.ftEma > 19 && this.post.ao && ++this.badChecks >= need) { this.post.ao = false; this.badChecks = 0; this.goodChecks = 0; return; }
    if (this.ftEma > 24 && this.prScale > 0.6 && ++this.badChecks >= need) {
      this.prScale = Math.max(0.6, this.prScale - (settling ? 0.1 : 0.05)); this.goodChecks = 0; this.badChecks = 0;
      this.renderer.setPixelRatio(this.prCap * this.prScale); this.post.resize();
    } else if (this.ftEma < 13) {
      this.badChecks = 0;
      // Recover resolution only while still settling, and only back to where it started.
      if (settling && ++this.goodChecks >= 3 && this.prScale < 1) {
        this.prScale = Math.min(1, this.prScale + 0.1); this.goodChecks = 0;
        this.renderer.setPixelRatio(this.prCap * this.prScale); this.post.resize();
      }
    } else if (this.ftEma <= 24) { this.goodChecks = 0; this.badChecks = 0; }
  }

  stats() {
    const i = this.renderer.info.render;
    return { fps: this.fps, pixelRatio: this.renderer.getPixelRatio(), calls: i.calls, triangles: i.triangles };
  }

  // --- conference -------------------------------------------------------------------------
  // Sit in any empty seat (default: the reserved one). The keynote programme restarts for you
  // and attending it to the end completes the step and sends the transcript to RX Now.
  sit(seat) {
    const th = this.hall.theatre;
    const i = Number.isInteger(seat) && seat >= 0 ? seat : th.reservedIndex;
    this.audio.hush(); this.audio.setMusicLevel(0.08); // keep it hushed during the keynote
    this.seatIndex = i;
    th.setSeatTaken(i, true);
    this.player.sit(th.seatPos(i), Math.PI);
    th.setReservedVisible(i !== th.reservedIndex);
    this.rig.yaw = 0.25; this.rig.pitch = 0.12; this.rig.dist = 3.2;
    store.set({ seated: true, seatTarget: null, sessionStart: performance.now() });
  }
  stand() {
    const th = this.hall.theatre, i = this.seatIndex ?? th.reservedIndex;
    this.player.stand(th.standPos(i), 0);   // turn round to face the theatre doors (+z), ready to walk out
    th.setSeatTaken(i, false);
    th.setReservedVisible(true);
    this.seatIndex = null;
    this.rig.dist = 5.2;
    store.set({ seated: false, sessionStart: null });
    th.setProgramTime(null);
    this.audio.setMusicLevel(0.3);
  }
  updateSession(s) {
    const th = this.hall.theatre;
    // Looking at an empty seat inside the theatre offers it (E to sit).
    const look = !s.seated && !isUiBlocking(s) ? th.pickSeat(this.camera, this.player.pos) : th.pickSeat(this.camera, null);
    const seatTarget = look >= 0 ? look : null;
    if (seatTarget !== s.seatTarget) store.set({ seatTarget });
    if (!s.seated) return;
    const elapsed = (performance.now() - s.sessionStart) / 1000;
    const done = elapsed >= SESSION_SECONDS;
    th.setProgramTime(Math.min(elapsed, SESSION_SECONDS - 0.01), done);
    if (done && !s.journey.conference) {
      completeStep('conference');
      store.set({ sessions: { ...s.sessions, [SESSION.id]: Date.now() }, phoneNotice: { kind: 'session', id: SESSION.id, at: Date.now() } });
      toast('Journey: conference session attended', 'success', 4000);
      this.audio.chime?.();
    } else if (done && !s.sessions?.[SESSION.id]) {
      store.set({ sessions: { ...s.sessions, [SESSION.id]: Date.now() }, phoneNotice: { kind: 'session', id: SESSION.id, at: Date.now() } });
    }
  }

  syncVisited() { const v = store.get().visited; this.booths.forEach((b) => { b.tick.visible = !!v[b.id]; }); }

  // Spawn into the open world: outside the home's front door, on the expo plaza, or in the hall.
  enterWorld(where = 'home') {
    const sp = where === 'hall' ? SPAWN : where === 'plaza' ? PLAZA_SPAWN : HOME_SPAWN;
    this.player.spawn(sp.x, sp.z, sp.yaw); this.player._last = null;
    this.player.pos.y = this.world.groundHeight(sp.x, sp.z);
    store.set({ phase: 'play', paused: false });
    this.rig.mode = 'follow';
    const face = this.rig.firstPerson ? this.rig.facing?.() : undefined;   // first person: look where he faces
    this.rig.yaw = Number.isFinite(face) ? face + Math.PI : 0; [this.rig.pitch, this.rig.dist] = this.rig.thirdPreset(); this.rig.snap();
    this.rig.update(1, this.player.pos);
  }

  respawn() {
    if (store.get().seated) this.stand();
    const j = store.get().journey;
    this.enterWorld(j.entered ? 'hall' : 'plaza');
  }

  start() {
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    loop();
  }

  frame() {
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    this.t += dt;
    if (raw < 0.25) this.fps += (1 / Math.max(raw, 1e-3) - this.fps) * 0.05;
    this.adapt(raw);
    this.post.fadeAo(dt);
    this.frameNo++;
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = this.frameNo % this.shadowEvery === 0;

    const s = store.get();
    const t = this.t;
    if (s.phase !== 'play' && s.briefing) {
      // The manager's brief: its own set (far beyond the fog) with its own camera.
      this.office.setActive(false);
      this.workplace.setActive(true);
      this.workplace.update(dt);
      const cam = this.workplace.camera;
      this.setShadowExtent(12);
      this.placeSun(this.workplace.focus);
      this.town.setBeacon(false);
      this.showHallInterior(false, false);
      setPeopleExclusion(null);
      updatePeople(cam);
      this.post.render(cam);
      return;
    }
    this.workplace.setActive(false);
    if (s.phase !== 'play') {
      // Title + home: the flythrough / room camera; the town keeps living around it.
      this.player.root.visible = false; // the visitor is at the desk inside (Office), not out on the path
      // …except before the story reaches home: a new visitor is still at work (empty apartment).
      const away = s.phase === 'title' ? !s.registration : s.homeEmpty;
      this.office.person.root.visible = !away;
      // The laptop sleeps while nobody is home (it shows the show's site only once they sit down).
      const ls = this.office.laptopScreen;
      if (ls) { ls.userData.on ||= ls.material; ls.userData.off ||= new THREE.MeshBasicMaterial({ color: '#07090d' }); ls.material = away ? ls.userData.off : ls.userData.on; }
      this.office.setActive(true);
      this.office.update(dt);
      const cam = this.office.camera;
      if (s.titleStage === 'cinematic' && s.phase === 'title') this.audio.windSpeed(this.office.camSpeed);
      this.setShadowExtent(this.office.mode === 'shots' ? 24 : Math.min(200, Math.max(30, cam.position.y * 1.3)));
      this.placeSun(this.office.focus);
      this.town.setBeacon(false);
      this.showHallInterior(false, false);
      this.town.update(dt, t, cam, null);
      // Registration happens alone in the apartment: nobody loiters outside the building meanwhile.
      setPeopleExclusion(HOME_ZONE);
      updatePeople(cam);
      this.post.render(cam);
      return;
    }

    const blocked = isUiBlocking(s);
    this.player.root.visible = true;
    this.office.setActive(false);
    this.player.enabled = !blocked;
    this.rig.enabled = !blocked;
    this.player.update(dt, this.rig.viewYaw);
    this.rig.autoAlign(dt, this.player.yaw, !!this.player.headingControl, !!this.player.arrowControl);
    // Exhibition day happens on the expo grounds: the street beyond is backdrop only.
    { const q = this.player.pos; if (!insideHall(q.x, q.z)) { q.x = Math.max(-52, Math.min(52, q.x)); q.z = Math.max(-62, Math.min(63, q.z)); } }
    this.rig.update(dt, this.player.pos);
    this.player.setBodyHidden(this.rig.firstPerson);
    this.player.phoneOut = s.phone && !s.seated;
    // A touch wider field of view while jogging, for a sense of speed.
    const wantFov = this.baseFov + (this.reduceMotion ? 0 : Math.max(0, Math.min(1, (this.player.speed - 2.8) / 2.4)) * 6);
    this.fov += (wantFov - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }

    const p = this.player.pos;
    const where = insideHall(p.x, p.z) ? 'hall' : 'town';
    if (where !== s.where) store.set({ where });
    const nearHall = Math.abs(p.x) < 90 && p.z > -80 && p.z < 90;
    // The hall is always drawn (the renderer culls what is off screen): gating it on distance made
    // its floor, booths and crowd appear in one go as the visitor walked.
    this.showHallInterior(true, where === 'hall');
    this.setShadowExtent(where === 'hall' ? 34 : 38);
    this.placeSun(p);
    // Keep the hall light over the visitor, angled a little so shadows fall to one side.
    this.hallLight.target.position.set(p.x, 0, p.z);
    this.hallLight.position.set(p.x + 2.6, HALL_LIGHT_Y, p.z + 1.8);
    // Cross-fade sun and hall light across the entrance, over about a third of a second.
    const k = Math.min(1, dt * 3.4);
    this.sun.intensity += ((where === 'hall' ? 0.42 : SUN_INTENSITY) - this.sun.intensity) * k;
    this.hallLight.intensity += ((where === 'hall' ? HALL_LIGHT_INTENSITY * (this.hallLightScale ?? 1) : 0) - this.hallLight.intensity) * k;
    this.town.setBeacon(!s.journey.entered && where === 'town');
    this.town.update(dt, t, this.camera, p);
    if (nearHall) this.attendees.update(dt, p, this.camera);
    this.hall.update(t, dt, p);
    this.updateSession(s);
    // (No spoken PA announcements: the venue is carried by ambience and gentle background music.)
    if (nearHall) for (const b of this.booths) b.update(t, dt, s.nearBooth === b.id || s.panel?.id === b.id, Math.hypot(b.interactPoint.x - p.x, b.interactPoint.z - p.z));
    this.interaction.update(t, p);
    this.navigation.update(t, dt, p);
    if (!s.journey.entered && where === 'hall' && p.z < GATE_Z - 0.6) {
      completeStep('entered');
      toast('Exhibition entered — welcome to Innovation Hall A', 'success');
    }
    setPeopleExclusion(null);
    updatePeople(this.camera);
    this.post.render(this.camera);
    this.hall.theatre.renderExtras(this.renderer, this.scene); // live camera feed on the LED wall
  }

  // --- getters used by HUD components ---
  getPose() { return { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw, camYaw: this.rig.viewYaw }; }
  expoDistance() { return Math.hypot(this.player.pos.x, this.player.pos.z - 33); }
  getNavInfo() { return this.navigation.info; }
  boothDistance(id) {
    const b = this.booths.find((x) => x.id === id) || (id === 'conference' ? this.hall.conference : id === 'info' ? this.hall.info : null);
    return b ? Math.hypot(b.interactPoint.x - this.player.pos.x, b.interactPoint.z - this.player.pos.z) : Infinity;
  }
  boothGeometry() {
    return this.booths.map((b) => {
      const p = b.platformBounds;
      return { id: b.id, minX: p.min.x, maxX: p.max.x, minZ: p.min.z, maxZ: p.max.z, ix: b.interactPoint.x, iz: b.interactPoint.z };
    });
  }
}
