// HUD root: intro, toolbar, prompts, navigation indicator, suggestion, and panel routing.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { html, Icon, fmtDist, RxNowLogo } from './html.js';
import { store, useStore, completeStep, isUiBlocking, resetSession, toast, scoreOf, MAX_SCORE } from '../state/store.js';
import { BOOTH_BY_ID, EVENT, SESSION, SESSION_SECONDS } from '../data/booths.js';
import { nearestUnvisited, navigateTo } from '../state/actions.js';
import { Minimap } from './Minimap.js';
import { Onboarding } from './Onboarding.js';
import { TitleScreen, PauseMenu, FpsMeter } from './TitleScreen.js';
import { settings, useSettings, QUALITY } from '../state/settings.js';
import { EndPrompt, EndScene } from './EndOfShow.js';
import { RxNowPhone, GateScan, KioskScan } from './RxNowApp.js';
import { finishKiosk, KIOSK_POINT } from '../systems/kiosk.js';
import { GATE_Z } from '../world/Hall.js';
import { BoothPanel } from './BoothPanel.js';
import { Directory, Inventory, Brochure, Journey, Help, Lounge, ScoreChip } from './Panels.js';

export function mountUI(el, game) { render(html`<${App} game=${game} />`, el); }

function App({ game }) {
  const s = useStore();
  useShortcuts(game);
  useSuggestions(game);
  useTourStart();
  return html`
    ${s.phase === 'title' && html`<${TitleScreen} game=${game} />`}
    ${s.phase === 'intro' && html`<${Onboarding} game=${game} />${!s.briefing && html`<${Journey} />`}`}
    ${s.phase === 'outro' && html`<${EndScene} game=${game} />`}
    <${FpsMeter} game=${game} />
    ${s.timeskip && html`<${TimeSkip} game=${game} />`}
    ${s.phase === 'play' && html`
      <${Journey} />
      <${Toolbar} game=${game} />
      <${Minimap} game=${game} />
      <div class="top-center passthrough">
        <${NavIndicator} game=${game} />
        <${ObjectiveGuide} game=${game} />
        <${Welcome} />
        ${s.toasts.map((t) => html`<div key=${t.id} class="toast glass ${t.kind}">${t.text}</div>`)}
      </div>
      ${!s.panel && !s.showInventory && !s.gateScan && !s.phone && html`<${BoothPreview} game=${game} />`}
      ${s.suggestion && !s.panel && html`<${Suggestion} game=${game} id=${s.suggestion} />`}
      ${s.panel?.kind === 'booth' && html`<${BoothPanel} key=${s.panel.id} id=${s.panel.id} />`}
      ${s.panel?.kind === 'directory' && html`<${Directory} game=${game} />`}
      ${s.panel?.kind === 'lounge' && html`<${Lounge} game=${game} />`}
      ${s.seated && html`<${SessionHUD} />`}
      ${s.seated && html`<${KeynoteSubs} />`}
      ${s.seatTarget != null && !s.seated && !s.inRadius && !isUiBlocking(s) && html`<div class="bottom-center passthrough"><div class="prompt glass"><span class="kbd">E</span> Take this seat</div></div>`}
      ${s.phoneNotice && !s.phone && html`<${PhoneNotice} />`}
      ${s.phone && html`<${RxNowPhone} key=${`${s.phoneView}:${s.phoneBooth}`} />`}
      ${s.tourStep != null && html`<${UiTour} />`}
      ${s.paused && html`<${PauseMenu} game=${game} />`}
      ${s.gateScan && html`<${GateScan} />`}
      ${s.kioskScan && html`<${KioskScan} onDone=${() => finishKiosk(s.registration?.firstName)} />`}
      ${s.showInventory && html`<${Inventory} />`}
      ${s.openItem && html`<${Brochure} id=${s.openItem} />`}
      ${s.showHelp && html`<${Help} />`}
      ${s.showRestart && html`<${RestartDialog} game=${game} />`}
      ${s.endPrompt && html`<${EndPrompt} game=${game} />`}
      ${s.pointerLocked && html`<div class="reticle passthrough"></div>`}
    `}`;
}

// Registration → "A few days later…" → exhibition day: the visitor appears at the expo entrance.
function TimeSkip({ game }) {
  const [stage, setStage] = useState(0); // 0 days passing · 1 show day · 2 revealing
  const [day, setDay] = useState(0);
  useEffect(() => {
    const tm = [];
    const at = (ms, fn) => tm.push(setTimeout(fn, ms));
    [1, 2, 3].forEach((d, i) => at(700 + i * 520, () => setDay(d)));
    at(2600, () => setStage(1));
    at(3300, () => { game.enterWorld('plaza'); completeStep('arrived'); });
    at(5000, () => setStage(2));
    at(6100, () => store.set({ timeskip: false }));
    return () => tm.forEach(clearTimeout);
  }, []);
  const skip = () => {
    if (store.get().phase !== 'play') { game.enterWorld('plaza'); completeStep('arrived'); }
    store.set({ timeskip: false });
  };
  const days = ['Sat 17 Oct', 'Sun 18 Oct', 'Mon 19 Oct', 'Tue 20 Oct'];
  return html`<div class="timeskip stage${stage}" onClick=${skip}>
    ${stage === 0 && html`<div class="ts-inner">
      <small>Signed in to RX Now · 3 days to go</small>
      <h2>A few days later…</h2>
      <div class="ts-days">${days.map((d, i) => html`<span class="${i < day ? 'past' : i === day ? 'now' : ''}">${d}</span>`)}</div>
    </div>`}
    ${stage >= 1 && html`<div class="ts-inner show">
      <small>Exhibition day</small>
      <h2>${EVENT.name}</h2>
      <p>Tuesday 20 October · 08:52 · Doors open 09:00</p>
      <span class="ts-place">${EVENT.hall} · Main entrance</span>
    </div>`}
    <em>Click to skip</em>
  </div>`;
}

function Welcome() {
  const s = useStore();
  const j = s.journey;
  const key = `${j.arrived}|${j.badgeScanned}|${j.entered}|${s.where}`;
  const [shown, setShown] = useState(key);
  const [hidden, setHidden] = useState(false);
  useEffect(() => { if (key !== shown) { setShown(key); setHidden(false); } const t = setTimeout(() => setHidden(true), j.entered ? 4000 : 9000); return () => clearTimeout(t); }, [key]);
  const up = !hidden && !(j.entered && j.firstBooth) && s.tourStep == null;
  useEffect(() => { if (!!s.welcomeUp !== up) store.set({ welcomeUp: up }); }, [up]);
  useEffect(() => () => store.set({ welcomeUp: false }), []);
  if (!up) return null;
  const name = s.registration?.firstName && s.registration.firstName !== 'Guest' ? `, ${s.registration.firstName}` : '';
  const [icon, title, text] = j.entered
    ? ['🎉', 'You\'re in! Explore freely.', 'Walk up to any booth, step into the glowing ring at its counter and press E. The information desk ahead can guide you to exhibitors.']
    : s.where === 'hall'
      ? (j.badgeScanned ? ['✅', 'Badge accepted', 'The gate is open — walk through to enter Innovation Hall A.'] : ['🎟️', `Welcome to ${EVENT.name}${name}`, j.appSignedIn ? 'Walk up to the welcome gate and press E to scan your badge.' : 'Press E at a badge kiosk: Nexora NOW opens so you can sign in with your badge.'])
      : j.arrived
        ? ['☀️', `It's exhibition day${name}!`, 'You\'re at the main entrance of Nexora Expo. Walk in through the glass doors and scan your badge at the gate. W A S D to walk, Shift to jog, click to look around.']
        : ['📍', 'Main entrance', 'Walk in through the glass doors under the big sign.'];
  return html`<div class="welcome glass">
    <div style="font-size:26px">${icon}</div>
    <div><b>${title}</b><p>${text}</p></div>
  </div>`;
}

// GTA-style objective: where to go next while you're out in town.
function ObjectiveGuide({ game }) {
  const s = useStore();
  const arrow = useRef(), dist = useRef();
  const collected = !!(s.journey.badgeCollected || s.journey.entered);
  const goal = s.where === 'town' ? 'doors' : !collected ? 'kiosk' : 'gate';
  const active = !s.timeskip && !s.journey.entered && !s.navTarget && !s.seated && !s.kioskScan && !s.gateScan;
  useEffect(() => {
    if (!active) return;
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!arrow.current) return;
      const p = game.player.pos, c = game.rig.viewYaw;
      const T = goal === 'kiosk' ? KIOSK_POINT : goal === 'gate' ? { x: 0, z: GATE_Z + 1.9 } : { x: 0, z: 33 };
      const dir = Math.atan2(T.x - p.x, T.z - p.z);
      arrow.current.style.transform = `rotate(${Math.atan2(Math.sin(dir - c), -Math.cos(dir - c))}rad)`;
      const d = goal === 'doors' ? game.expoDistance() : Math.hypot(T.x - p.x, T.z - p.z);
      dist.current.textContent = goal === 'kiosk' ? (d < 2 ? 'Press E at the kiosk' : `${fmtDist(d)} · badge kiosk, on your left`)
        : goal === 'gate' ? (d < 2.5 ? 'Press E to scan your badge' : `${fmtDist(d)} · welcome gate`)
        : d < 6 ? 'Right here — walk in through the doors' : `${fmtDist(d)} · main entrance doors`;
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [active, goal]);
  if (!active) return null;
  return html`<div class="objective">
    <div class="obj-tag">Objective</div>
    <div class="obj-body">
      <div class="nav-arrow" ref=${arrow}>${Icon.arrow}</div>
      <div><b>${goal === 'kiosk' ? 'Collect your printed badge' : goal === 'gate' ? 'Scan your badge at the gate' : 'Enter the exhibition'}</b><small ref=${dist}>…</small></div>
    </div>
  </div>`;
}

function SessionHUD() {
  const s = useStore();
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(iv); }, []);
  const p = Math.min(1, (performance.now() - (s.sessionStart || performance.now())) / (SESSION_SECONDS * 1000));
  const done = p >= 1;
  return html`<div class="session-hud glass">
    <div class="sh-top"><span class="tag" style="background:rgba(150,110,255,.25);color:#d9c9ff">${done ? '✓ Attended' : '● Live'}</span><small>${SESSION.type} · ${SESSION.time}</small></div>
    <b>${SESSION.title}</b>
    <small class="dim">${SESSION.speaker}</small>
    <div class="progress" style="margin:10px 0 8px"><i style=${{ width: p * 100 + '%' }}></i></div>
    <div class="sh-foot"><small class="dim">${done ? 'Session complete — transcript & slides sent to Nexora NOW (C to open).' : 'Listening…'}</small>
      <span><span class="kbd">E</span> ${done ? 'Stand up' : 'Leave'}</span></div>
  </div>`;
}

// Keynote subtitles while seated (Settings → Subtitles), cued to the 40 s LED programme.
const SUBS = [
  [0.5, 6, '[Music · opening film: "The connected trade show"]'],
  [6.5, 11.8, '[Music builds]'],
  [12, 15.4, 'Host: Good afternoon, everyone, and welcome to the Innovation Hall keynote. [applause]'],
  [15.6, 18.6, 'Speaker: Thank you. Today I want to talk about the connected trade show.'],
  [18.7, 21.4, 'Visitors register ahead of the show, and their e-badge goes straight into the RX Now app.'],
  [21.5, 23.8, 'The kiosk prints their badge in seconds, and the gate knows who they are.'],
  [23.9, 26, 'Recommendations come from their interests, so the first booth is one they came for.'],
  [26.2, 31, '[Film] Everything you collect, every session you attend, is saved in RX Now.'],
  [31.1, 35.8, '[Film] After the show, follow up on what you collected, and share it with your team.'],
  [36, 40, 'Speaker: That is the connected trade show. Thank you! [applause]'],
];
function KeynoteSubs() {
  const s = useStore(), st = useSettings();
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(iv); }, []);
  if (!st.subtitles || !s.sessionStart) return null;
  const t = (performance.now() - s.sessionStart) / 1000;
  const cue = SUBS.find(([a, b]) => t >= a && t < b);
  if (!cue) return null;
  const [who, line] = /^(Host|Speaker): /.test(cue[2]) ? [cue[2].split(':')[0], cue[2].replace(/^\w+: /, '')] : [null, cue[2]];
  return html`<div class="cine-sub keynote-sub passthrough" key=${cue[0]}>${who && html`<small>${who === 'Speaker' ? SESSION.speaker : 'Host'}</small>`}<p>${line}</p></div>`;
}

// RX Now push notification (top right), e.g. the keynote transcript & slides being ready.
function PhoneNotice() {
  const s = useStore();
  const n = s.phoneNotice;
  useEffect(() => { const t = setTimeout(() => store.set({ phoneNotice: null }), 12000); return () => clearTimeout(t); }, [n?.at]);
  const open = () => store.set({ phone: true, phoneView: n.kind, phoneNotice: null });
  return html`<div class="phone-notice" onClick=${open}>
    <div class="pn-icon"><${RxNowLogo} /></div>
    <div class="pn-body"><div class="pn-top"><b>RX Now</b><small>now</small></div>
      <b class="pn-title">${n.kind === 'wrapup' ? 'Your show wrap-up is ready' : 'Keynote transcript & slides are ready'}</b>
      <small>${n.kind === 'wrapup' ? 'Exhibitors, offers, sessions and points from today' : SESSION.title} — tap or press <span class="kbd">C</span> to open</small></div>
  </div>`;
}

function RestartDialog({ game }) {
  const close = () => store.set({ showRestart: false });
  const toEntrance = () => {
    game.respawn();
    store.set({ showRestart: false, panel: null, navTarget: null, suggestion: null, mapExpanded: false });
    toast('Back at your last checkpoint — your journey and collection are kept', 'info');
  };
  return html`
    <div class="overlay-dim" onClick=${close}></div>
    <div class="center-modal glass" style="width:min(460px,calc(100vw - 32px))">
      <header><button class="close-x" onClick=${close}>×</button><h2>Restart</h2>
        <div class="dim" style="font-size:13px;margin-top:4px">Choose how you'd like to start over.</div></header>
      <div class="content" style="display:grid;gap:10px">
        <button class="scan-opt" onClick=${toEntrance}>
          <span class="ic">${Icon.flag}</span>
          <span><b>Return to last checkpoint</b><small>Back to your front door, the expo plaza or the hall entrance — whichever you reached last. Keeps your progress.</small></span>
        </button>
        <button class="scan-opt" onClick=${resetSession}>
          <span class="ic">${Icon.restart}</span>
          <span><b>Restart the whole experience</b><small>Clears your journey and collection, then starts again from registration.</small></span>
        </button>
        <button class="btn btn-ghost btn-sm" style="justify-self:end" onClick=${close}>Cancel</button>
      </div>
    </div>`;
}

// Nexora NOW opens only to do something in it: the map, the timeline, a scan at a booth…
const openApp = (view) => {
  const s = store.get();
  if (view === null && s.phoneNotice && !s.phone) return store.set({ phone: true, phoneView: s.phoneNotice.kind, phoneBooth: null, phoneNotice: null });
  store.set(s.phone && (view === null || s.phoneView === view) ? { phone: false, phoneView: null, phoneBooth: null } : { phone: true, phoneView: view, phoneBooth: null, mapExpanded: false, panel: s.panel?.kind === 'booth' ? s.panel : null, showInventory: false });
};

// First time on show day: a short guided tour of the screen, one highlighted element at a time.
const TOUR = [
  { sel: '.journey', title: 'Your journey', text: 'Your tasks for the day, grouped by stage. The highlighted one is what to do next. Press J to hide it.', at: 'right' },
  { sel: '.score-chip', title: 'Points', text: 'Every task you complete earns points and moves you up a rank — Newcomer to Expo champion.', at: 'below' },
  { sel: '.phone-tool', title: 'RX Now', text: 'Your show app. Scan exhibitor QRs, save offers, find stands on the map and review your timeline. Shortcut: C.', at: 'below' },
  { sel: '.view-ctl.tb', title: 'Camera', text: 'Rotate the view with the arrows. Tap the camera to switch Follow · First person · Aerial (V).', at: 'below' },
  { sel: '.radar, .radar-pill', title: 'Mini map', text: 'Where you are in the venue. Tap it to open the full map in RX Now, or fold it away with –. Settings (⚙) has graphics, music & help.', at: 'right' },
];
function UiTour() {
  const s = useStore(), i = s.tourStep, st = TOUR[i];
  const [r, setR] = useState(null);
  useEffect(() => {
    const measure = () => { const el = document.querySelector(st.sel); setR(el ? el.getBoundingClientRect() : null); };
    measure(); const t = setTimeout(measure, 120);
    addEventListener('resize', measure);
    return () => { clearTimeout(t); removeEventListener('resize', measure); };
  }, [i]);
  const end = () => store.set({ tourStep: null, tourDone: true });
  const next = () => (i + 1 < TOUR.length ? store.set({ tourStep: i + 1 }) : end());
  useEffect(() => {
    const onKey = (e) => { if (e.code === 'Escape') { e.stopPropagation(); end(); } else if (e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); next(); } };
    addEventListener('keydown', onKey, true); return () => removeEventListener('keydown', onKey, true);
  }, [i]);
  if (!r) return html`<div class="tour-dim"></div>`;
  const pad = 6, W = 290;
  const hole = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
  const low = r.top > innerHeight / 2;   // lower half: pin the card's bottom to the element's bottom
  const card = st.at === 'right'
    ? { left: Math.min(innerWidth - W - 12, r.right + 18), ...(low ? { bottom: Math.max(12, innerHeight - r.bottom) } : { top: Math.max(12, r.top + 40) }) }
    : { left: Math.max(12, Math.min(innerWidth - W - 12, r.left + r.width / 2 - W / 2)), top: r.bottom + 18 };
  return html`<div class="tour" role="dialog" aria-label="Screen tour">
    <div class="tour-hole" style=${hole}></div>
    <div class="tour-card glass" key=${i} style=${{ ...card, width: W + 'px' }}>
      <small>${i + 1} of ${TOUR.length}</small>
      <b>${st.title}</b>
      <p>${st.text}</p>
      <div class="tour-f">
        <span class="tour-dots">${TOUR.map((_, k) => html`<i class=${k === i ? 'on' : ''}></i>`)}</span>
        <button class="tour-skip" onClick=${end}>Skip</button>
        <button class="btn btn-primary btn-sm" onClick=${next}>${i + 1 < TOUR.length ? 'Next' : 'Got it'}</button>
      </div>
    </div>
  </div>`;
}

function Toolbar({ game }) {
  const s = useStore();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const off = (e) => { if (!e.target.closest?.('.settings-wrap')) setMenu(false); };
    addEventListener('pointerdown', off);
    return () => removeEventListener('pointerdown', off);
  }, [menu]);
  return html`<div class="toolbar">
    <${ScoreChip} />
    <button class="tool glass phone-tool ${s.phone ? 'on' : ''}" onClick=${() => openApp(null)} title="RX Now (C)">${Icon.phone}<span class="pt-label">RX Now</span>${s.phoneNotice && !s.phone ? html`<span class="count pulse">1</span>` : null}</button>
    ${!s.timeskip && html`<${ViewControl} game=${game} />`}
    <div class="settings-wrap">
      <button class="tool glass settings-tool ${menu ? 'on' : ''}" onClick=${() => setMenu(!menu)} title="Settings" aria-label="Settings" aria-expanded=${menu}>${Icon.settings}</button>
      ${menu && html`<${SettingsMenu} close=${() => setMenu(false)} />`}
    </div>
  </div>`;
}

// Settings popover: graphics, audio and camera options (shared with the pause menu), plus help & restart.
function SettingsMenu({ close }) {
  const st = useSettings();
  const toggle = (key) => html`<button class="sm-switch ${st[key] ? 'on' : ''}" role="switch" aria-checked=${!!st[key]} onClick=${() => settings.set({ [key]: !st[key] })}><i></i></button>`;
  const slider = (key, min, max, step, fmt) => html`<span class="sm-slider"><input type="range" min=${min} max=${max} step=${step} value=${st[key]} onInput=${(e) => settings.set({ [key]: +e.target.value })} /><em>${fmt(st[key])}</em></span>`;
  const row = (label, control) => html`<div class="sm-row"><span>${label}</span>${control}</div>`;
  const item = (label, key, icon, onClick) => html`<button class="sm-item" onClick=${() => { close(); onClick(); }}>${icon}<span>${label}</span><span class="kbd">${key}</span></button>`;
  return html`<div class="settings-menu glass" role="dialog" aria-label="Settings">
    <h5>Graphics</h5>
    <div class="sm-seg">${QUALITY.map((q) => html`<button class=${st.quality === q ? 'on' : ''} onClick=${() => settings.set({ quality: q })}>${q[0].toUpperCase() + q.slice(1)}</button>`)}</div>
    ${row('Show FPS', toggle('showFps'))}
    <h5>Audio</h5>
    ${row('Music', toggle('music'))}
    ${row('Sound effects', toggle('sound'))}
    ${row('Volume', slider('volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'))}
    <h5>Camera</h5>
    ${row('Field of view', slider('fov', 50, 75, 1, (v) => v + '°'))}
    ${row('Mouse sensitivity', slider('mouseSensitivity', 0.3, 2.5, 0.05, (v) => v.toFixed(1) + '×'))}
    ${row('Invert mouse Y', toggle('invertY'))}
    <h5>Accessibility</h5>
    ${row('Subtitles', toggle('subtitles'))}
    ${row('Reduce motion', toggle('reduceMotion'))}
    <div class="sm-row"><span>Text size</span><div class="sm-seg sm-seg-sm">${[[1, 'A'], [1.15, 'A+'], [1.3, 'A++']].map(([v, l]) => html`<button class=${(st.textScale || 1) === v ? 'on' : ''} onClick=${() => settings.set({ textScale: v })} aria-label="Text size ${l}">${l}</button>`)}</div></div>
    <div class="sm-sep"></div>
    ${item('Help & controls', 'H', Icon.help, () => store.set({ showHelp: true }))}
    <button class="sm-item" onClick=${() => { close(); store.set({ tourStep: 0, phone: false, showJourney: true, radarHidden: false }); }}>${Icon.flag}<span>Screen tour</span></button>
    ${item('Restart experience', 'R', Icon.restart, () => store.set({ showRestart: true }))}
  </div>`;
}

const svg = (d) => html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const CAM_IC = {
  follow: svg(html`<path d="M3 8h11v9H3z"/><path d="M14 11l6-3v9l-6-3"/>`),                                   // video camera
  first: svg(html`<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>`), // eye
  aerial: svg(html`<rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9.5 9.5 7 7M14.5 9.5 17 7M9.5 14.5 7 17M14.5 14.5 17 17"/><circle cx="5.5" cy="5.5" r="2.5"/><circle cx="18.5" cy="5.5" r="2.5"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>`), // drone
  left: svg(html`<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>`),
  right: svg(html`<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4.5h-4.5"/>`),
};
const CAM = { follow: [CAM_IC.follow, 'Follow', 'first'], first: [CAM_IC.first, 'First person', 'aerial'], aerial: [CAM_IC.aerial, 'Aerial', 'follow'] }; // [icon, name, next]
// Camera views: Follow (default, over the shoulder) · First person (his eyes, V toggles) · Aerial.
function ViewControl({ game }) {
  const s = useStore();
  const v = s.camView || 'follow';
  const step = Math.PI / 4;
  return html`<div class="view-ctl tb glass" role="group" aria-label="Camera view">
    <button class="vc-rot" title="Rotate view left" aria-label="Rotate view left" onClick=${() => game.rig.turn(step)}>${CAM_IC.left}</button>
    <button class="vc-cycle" title="Camera: ${CAM[v][1]} — tap to switch (V)" aria-label="Switch camera view, now ${CAM[v][1]}" onClick=${() => { game.rig.setView(CAM[v][2]); toast(`Camera: ${CAM[CAM[v][2]][1]}`, 'info', 1200); }}>${CAM[v][0]}</button>
    <button class="vc-rot" title="Rotate view right" aria-label="Rotate view right" onClick=${() => game.rig.turn(-step)}>${CAM_IC.right}</button>
  </div>`;
}

function NavIndicator({ game }) {
  const s = useStore();
  const arrow = useRef(), dist = useRef();
  useEffect(() => {
    if (!s.navTarget) return;
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const info = game.getNavInfo(); if (!info || !arrow.current) return;
      const c = game.rig.yaw;
      const fwd = -Math.cos(info.dir - c), right = Math.sin(info.dir - c);
      arrow.current.style.transform = `rotate(${Math.atan2(right, fwd)}rad)`;
      dist.current.textContent = `${fmtDist(info.distance)} · follow the arrows on the floor`;
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [s.navTarget]);
  if (!s.navTarget) return null;
  const b = BOOTH_BY_ID[s.navTarget];
  const label = b ? `${b.name} · ${b.code}` : s.navTarget === 'conference' ? 'Conference Theatre' : 'Information desk';
  return html`<div class="nav-pill glass" style="pointer-events:auto">
    <div class="nav-arrow" ref=${arrow}>${Icon.arrow}</div>
    <div><b>Guiding to ${label}</b><small ref=${dist}>Calculating route…</small></div>
    <button class="btn btn-ghost btn-sm" onClick=${() => store.set({ navTarget: null })}>Stop <span class="kbd">N</span></button>
  </div>`;
}

function BoothPreview({ game }) {
  const s = useStore();
  const distRef = useRef();
  const id = s.nearBooth;
  useEffect(() => {
    if (!id) return;
    const iv = setInterval(() => { if (distRef.current) distRef.current.textContent = fmtDist(game.boothDistance(id)); }, 200);
    return () => clearInterval(iv);
  }, [id]);
  const inInfo = s.inRadius === 'info' || s.inRadius === 'conference' || s.inRadius === 'gate' || s.inRadius === 'home' || s.inRadius === 'kiosk';
  if ((!id && !inInfo) || s.kioskScan || s.gateScan) return null;
  const b = id && BOOTH_BY_ID[id];
  const inside = s.inRadius && s.inRadius === id;
  return html`<div class="bottom-center">
    ${(inside || inInfo) && html`<div class="prompt glass"><span class="kbd">E</span> ${s.inRadius === 'kiosk' ? 'Press E to scan your Nexora NOW QR and print your badge' : s.inRadius === 'gate' ? (!s.journey.appSignedIn ? 'Press E to sign in to Nexora NOW first' : !(s.journey.badgeCollected || s.journey.entered) ? 'Collect your printed badge at the kiosk first' : 'Press E to scan your badge at the gate')  : s.inRadius === 'conference' ? 'Press E to take your reserved seat' : inInfo ? 'Press E to ask the information desk' : 'Press E to explore booth'}</div>`}
    ${b && !inInfo && html`<div class="preview glass">
      <div class="swatch" style=${{ background: b.color }}>${b.code}</div>
      <div class="meta">
        <b>${b.name}</b>
        <div class="cat">${b.category}${s.visited[b.id] ? ' · ✓ collected' : ''}</div>
        <div class="prods">${b.products.map((p) => p.name).join(' · ')}</div>
      </div>
      <div class="dist"><div ref=${distRef}>${fmtDist(game.boothDistance(id))}</div><div class="dim">${inside ? 'at counter' : 'walk to the ring'}</div></div>
    </div>`}
  </div>`;
}

function Suggestion({ game, id }) {
  const b = BOOTH_BY_ID[id] || (id === 'conference' && { name: 'Conference Theatre', code: `${SESSION.type} ${SESSION.time}`, category: 'Keynote in session — take your reserved seat' });
  return html`<div class="suggestion glass">
    <div class="eyebrow">Suggested next stop</div>
    <b>${b.name} · ${b.code}</b>
    <div class="muted" style="font-size:13px">${b.category} · ${fmtDist(game.boothDistance(id))} away</div>
    <div class="row">
      <button class="btn btn-primary btn-sm" onClick=${() => navigateTo(id)}>Guide me</button>
      <button class="btn btn-ghost btn-sm" onClick=${() => store.set({ suggestion: null })}>I'll explore freely</button>
    </div>
  </div>`;
}

// After leaving a booth panel, suggest the nearest exhibitor not yet collected.
// Start the screen tour once, the first time the visitor is free to look around on show day.
function useTourStart() {
  useEffect(() => {
    let t = null;
    const check = (s) => {
      const ready = s.phase === 'play' && s.journey.arrived && !s.tourDone && s.tourStep == null && !isUiBlocking(s) && !s.timeskip && !s.seated && !s.welcomeUp;
      if (ready && !t) t = setTimeout(() => { t = null; const n = store.get(); if (!n.tourDone && n.tourStep == null && !isUiBlocking(n) && !n.welcomeUp) store.set({ tourStep: 0, showJourney: true, radarHidden: false }); }, 2600);
      else if (!ready && t) { clearTimeout(t); t = null; }
    };
    check(store.get());
    const off = store.subscribe(check);
    return () => { off(); clearTimeout(t); };
  }, []);
}

function useSuggestions(game) {
  const boothOf = (s) => (s.phone && s.phoneView === 'booth' ? s.phoneBooth : s.panel?.kind === 'booth' ? s.panel.id : null);
  const prev = useRef(boothOf(store.get()));
  useEffect(() => store.subscribe((s) => {
    const wasId = prev.current; prev.current = boothOf(s);
    const was = wasId ? { id: wasId } : null;
    if (was && !prev.current && !s.navTarget) {
      // After the first booth, the next task is the conference keynote.
      if (!s.journey.conference) { setTimeout(() => store.set({ suggestion: 'conference' }), 400); return; }
      const next = nearestUnvisited(game, was.id);
      if (next) setTimeout(() => store.set({ suggestion: next.id }), 400);
    }
  }), []);
}

function useShortcuts(game) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat) return;
      const s = store.get();
      if (s.phase !== 'play') return;
      if (s.paused && e.code !== 'Escape' && e.code !== 'KeyP') return;
      switch (e.code) {
        case 'KeyP': if (!s.gateScan) store.set({ paused: !s.paused }); break;
        case 'Escape':
          if (s.paused) store.set({ paused: false });
          else if (s.seated) game.stand();
          else if (s.phone) store.set({ phone: false });
          else if (s.showRestart) store.set({ showRestart: false });
          else if (s.openItem) store.set({ openItem: null });
          else if (s.showHelp) store.set({ showHelp: false });
          else if (s.showInventory) store.set({ showInventory: false });
          else if (s.mapExpanded) store.set({ mapExpanded: false });
          else if (s.panel) store.set({ panel: null });
          else if (!s.gateScan) store.set({ paused: true }); // nothing open: pause menu
          break;
        case 'KeyI': if (!s.gateScan) openApp('collection'); break;
        case 'KeyJ': store.set({ showJourney: !s.showJourney }); break;
        case 'KeyM': if (s.mapExpanded) store.set({ mapExpanded: false }); else if (!s.gateScan) openApp('map'); break;
        case 'KeyT': if (!s.gateScan) openApp('timeline'); break;
        case 'KeyF': if (!s.gateScan) openApp('explore'); break;
        case 'KeyH': store.set({ showHelp: !s.showHelp }); break;
        case 'BracketLeft': game.rig.turn(Math.PI / 4); break;
        case 'BracketRight': game.rig.turn(-Math.PI / 4); break;
        case 'KeyN': store.set({ navTarget: null }); break;
        case 'KeyC': if (!s.gateScan) openApp(null); break; // Nexora NOW: everything goes through the phone
        case 'KeyR': if (!isUiBlocking(s)) store.set({ showRestart: true }); break;
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
