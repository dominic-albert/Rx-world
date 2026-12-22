// Tiny observable store shared by the 3D game and the Preact UI.
// The save (registration, journey, visits, collection) lives in localStorage, so "Continue"
// works after the browser is closed. "New game" clears it.
import { useLayoutEffect, useState } from 'preact/hooks';

const KEY = 'rxworld.save.v2';
const PERSISTED = ['registration', 'journey', 'explored', 'visited', 'collection', 'sessions'];

const initial = {
  phase: 'title',            // 'title' (press start, cinematic, menu) | 'intro' (registration at home) | 'play' (expo entrance + hall)
  titleStage: 'press',       // 'press' | 'cinematic' | 'menu'
  caption: null,             // cinematic caption id
  paused: false,             // in-game pause menu
  registration: null,        // attendee registration details (prototype, local only)
  journey: { registered: false, appSignedIn: false, arrived: false, badgeCollected: false, entered: false, firstBooth: false, collected: false, conference: false },
  where: 'town',             // 'town' | 'hall' — where the player is in the open world
  sessions: {},              // sessionId -> timestamp attended (simulated)
  explored: {},              // boothId -> true when the booth panel was opened
  visited: {},               // boothId -> timestamp when its QR was collected
  collection: [],            // collected brochures
  nearBooth: null,           // booth id within preview distance
  inRadius: null,            // interactable id inside the interaction ring
  panel: null,               // { kind: 'booth' | 'directory', id? }
  navTarget: null,           // booth id being navigated to
  showInventory: false,
  openItem: null,            // collection item id being read
  showJourney: true,
  mapExpanded: false,
  showHelp: false,
  showRestart: false,
  phone: false,              // RX Now app overlay open
  gateScan: false,
  kioskScan: false,          // printing the physical badge at a lobby kiosk
  timeskip: false,           // "a few days later…" transition from registration to exhibition day           // badge scan animation running at the gate
  seated: false,             // sitting in the conference theatre
  sessionStart: null,
  suggestion: null,          // booth id suggested as next step
  toasts: [],
  pointerLocked: false,
};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const saved = JSON.parse(raw);
    return Object.fromEntries(PERSISTED.filter((k) => k in saved).map((k) => [k, saved[k]]));
  } catch { return {}; }
}

let state = { ...initial, ...load() };
const listeners = new Set();

export const store = {
  get: () => state,
  set(patch) {
    const next = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...next };
    listeners.forEach((l) => l(state));
    if (PERSISTED.some((k) => k in next)) {
      try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(PERSISTED.map((k) => [k, state[k]])))); } catch {}
    }
  },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

// Keep every open game tab in step with the save. Without this, an older tab still holding
// finished tasks in memory writes them back after "Restart the whole experience" in another tab.
try {
  addEventListener('storage', (e) => {
    if (e.storageArea !== localStorage || (e.key !== KEY && e.key !== null)) return;
    if (e.newValue === null) { location.reload(); return; }   // save cleared elsewhere: start over here too
    state = { ...state, ...load() };                          // progress made in another tab
    listeners.forEach((l) => l(state));
  });
} catch {}

let toastId = 0;
export function toast(text, kind = 'info', ms = 3200) {
  const id = ++toastId;
  store.set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
  setTimeout(() => store.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ms);
}

export function completeStep(step) {
  const s = store.get();
  if (s.journey[step]) return false;
  store.set({ journey: { ...s.journey, [step]: true } });
  return true;
}

export function resetSession() {
  try { localStorage.removeItem(KEY); sessionStorage.setItem('rxworld.fresh', '1'); } catch {}
  location.reload();
}

export const hasSave = (s = state) => !!(s.registration || s.journey.registered);

// Clears the save and starts again from the office invitation (no reload).
export function newGame() {
  try { localStorage.removeItem(KEY); } catch {}
  const keep = { titleStage: state.titleStage };
  state = { ...initial, ...keep, phase: 'intro' };
  listeners.forEach((l) => l(state));
}

export function useStore() {
  const [s, setS] = useState(state);
  // Subscribe synchronously after render and resync, so no update between mount and subscribe is lost.
  useLayoutEffect(() => { const off = store.subscribe(setS); setS(state); return off; }, []);
  return s;
}

export const isUiBlocking = (s = state) => s.phase !== 'play' || !!s.panel || s.showInventory || !!s.openItem || s.showHelp || s.showRestart || s.phone || s.gateScan || s.kioskScan || s.paused;
