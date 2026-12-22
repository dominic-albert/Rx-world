// HUD root: intro, toolbar, prompts, navigation indicator, suggestion, and panel routing.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { html, Icon, fmtDist } from './html.js';
import { store, useStore, completeStep, isUiBlocking, resetSession, toast } from '../state/store.js';
import { BOOTH_BY_ID, EVENT, SESSION, SESSION_SECONDS } from '../data/booths.js';
import { nearestUnvisited, navigateTo } from '../state/actions.js';
import { Minimap } from './Minimap.js';
import { Onboarding } from './Onboarding.js';
import { TitleScreen, PauseMenu, FpsMeter } from './TitleScreen.js';
import { RxNowPhone, GateScan, KioskScan } from './RxNowApp.js';
import { finishKiosk, KIOSK_POINT } from '../systems/kiosk.js';
import { GATE_Z } from '../world/Hall.js';
import { BoothPanel } from './BoothPanel.js';
import { Directory, Inventory, Brochure, Journey, Help } from './Panels.js';

export function mountUI(el, game) { render(html`<${App} game=${game} />`, el); }

function App({ game }) {
  const s = useStore();
  useShortcuts(game);
  useSuggestions(game);
  return html`
    ${s.phase === 'title' && html`<${TitleScreen} game=${game} />`}
    ${s.phase === 'intro' && html`<${Onboarding} game=${game} /><${Journey} />`}
    <${FpsMeter} game=${game} />
    ${s.timeskip && html`<${TimeSkip} game=${game} />`}
    ${s.phase === 'play' && html`
      <${Journey} />
      <${Toolbar} />
      ${!s.panel && !s.timeskip && html`<${ViewControl} game=${game} />`}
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
      ${s.seated && html`<${SessionHUD} />`}
      ${s.phone && html`<${RxNowPhone} />`}
      ${s.paused && html`<${PauseMenu} game=${game} />`}
      ${s.gateScan && html`<${GateScan} />`}
      ${s.kioskScan && html`<${KioskScan} onDone=${() => finishKiosk(s.registration?.firstName)} />`}
      ${s.showInventory && html`<${Inventory} />`}
      ${s.openItem && html`<${Brochure} id=${s.openItem} />`}
      ${s.showHelp && html`<${Help} />`}
      ${s.showRestart && html`<${RestartDialog} game=${game} />`}
      ${!isUiBlocking(s) && !s.pointerLocked && !s.mapExpanded && html`<div class="look-hint passthrough">Click to look around · <b>H</b> for controls</div>`}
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
  if (hidden || (j.entered && j.firstBooth)) return null;
  const name = s.registration?.firstName && s.registration.firstName !== 'Guest' ? `, ${s.registration.firstName}` : '';
  const [icon, title, text] = j.entered
    ? ['🎉', 'You\'re in! Explore freely.', 'Walk up to any booth, step into the glowing ring at its counter and press E. The information desk ahead can guide you to exhibitors.']
    : s.where === 'hall'
      ? (j.badgeScanned ? ['✅', 'Badge accepted', 'The gate is open — walk through to enter Innovation Hall A.'] : ['🎟️', `Welcome to ${EVENT.name}${name}`, j.appSignedIn ? 'Walk up to the welcome gate and press E to scan your badge.' : 'Open the RX Now app (press C) and scan your badge to sign in.'])
      : j.arrived
        ? ['☀️', `It's exhibition day${name}!`, 'You\'re at the main entrance of RX World Expo. Walk in through the glass doors and scan your badge at the gate. W A S D to walk, Shift to jog, click to look around.']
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
    <div class="sh-foot"><small class="dim">${done ? 'Session complete — added to your journey.' : `Listening… ${Math.ceil(SESSION_SECONDS * (1 - p))}s left (shortened for the prototype)`}</small>
      <span><span class="kbd">E</span> ${done ? 'Stand up' : 'Leave'}</span></div>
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

function Toolbar() {
  const s = useStore();
  const btn = (label, key, icon, onClick, extra) => html`<button class="tool glass" onClick=${onClick} title="${label} (${key})">${icon}<span class="label">${label}</span><span class="kbd">${key}</span>${extra}</button>`;
  return html`<div class="toolbar">
    ${btn('RX Now', 'C', html`<span class="app-dot">◎</span>`, () => store.set({ phone: !s.phone }), !s.journey.appSignedIn ? html`<span class="count pulse">!</span>` : null)}
    ${btn('Find booth', 'F', Icon.search, () => store.set({ panel: s.panel?.kind === 'directory' ? null : { kind: 'directory' } }))}
    ${btn('Collection', 'I', Icon.bag, () => store.set({ showInventory: !s.showInventory }), s.collection.length ? html`<span class="count">${s.collection.length}</span>` : null)}
    ${btn('Restart', 'R', Icon.restart, () => store.set({ showRestart: true }))}
    ${btn('Help', 'H', Icon.help, () => store.set({ showHelp: true }))}
  </div>`;
}

// Camera view switch: follow camera <-> his eyes (V), plus rotate-left/right buttons.
function ViewControl({ game }) {
  const s = useStore();
  const fp = !!s.firstPersonView;
  const step = Math.PI / 4;
  return html`<div class="view-ctl glass" role="group" aria-label="Camera view">
    <button class="vc-rot" title="Rotate view left" aria-label="Rotate view left" onClick=${() => game.rig.turn(step)}>⟲</button>
    <button class="vc-mode ${fp ? 'on' : ''}" title="Switch view (V)" onClick=${() => game.rig.toggleView()}>
      <span class="vc-ic">${fp ? '👁' : '🎥'}</span><span>${fp ? 'His view' : 'Follow cam'}</span><span class="kbd">V</span>
    </button>
    <button class="vc-rot" title="Rotate view right" aria-label="Rotate view right" onClick=${() => game.rig.turn(-step)}>⟳</button>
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
    ${(inside || inInfo) && html`<div class="prompt glass"><span class="kbd">E</span> ${s.inRadius === 'kiosk' ? 'Press E to scan your RX Now QR and print your badge' : s.inRadius === 'gate' ? (!s.journey.appSignedIn ? 'Sign in to the RX Now app first — press C' : !(s.journey.badgeCollected || s.journey.entered) ? 'Collect your printed badge at the kiosk first' : 'Press E to scan your badge at the gate')  : s.inRadius === 'conference' ? 'Press E to take your reserved seat' : inInfo ? 'Press E to ask the information desk' : 'Press E to explore booth'}</div>`}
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
function useSuggestions(game) {
  const prev = useRef(store.get().panel);
  useEffect(() => store.subscribe((s) => {
    const was = prev.current; prev.current = s.panel;
    if (was?.kind === 'booth' && !s.panel && !s.navTarget) {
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
        case 'KeyI': store.set({ showInventory: !s.showInventory, openItem: null }); break;
        case 'KeyJ': store.set({ showJourney: !s.showJourney }); break;
        case 'KeyM': store.set({ mapExpanded: !s.mapExpanded }); break;
        case 'KeyF': store.set({ panel: s.panel?.kind === 'directory' ? null : { kind: 'directory' } }); break;
        case 'KeyH': store.set({ showHelp: !s.showHelp }); break;
        case 'BracketLeft': game.rig.turn(Math.PI / 4); break;
        case 'BracketRight': game.rig.turn(-Math.PI / 4); break;
        case 'KeyN': store.set({ navTarget: null }); break;
        case 'KeyC': if (!s.gateScan && (s.phone || !isUiBlocking(s))) store.set({ phone: !s.phone }); break;
        case 'KeyR': if (!isUiBlocking(s)) store.set({ showRestart: true }); break;
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
