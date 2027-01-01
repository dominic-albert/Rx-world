// Tiny observable store shared by the 3D game and the Preact UI.
// The save (registration, journey, visits, collection) lives in localStorage, so "Continue"
// works after the browser is closed. "New game" clears it.
import { useLayoutEffect, useState } from 'preact/hooks';

const KEY = 'rxworld.save.v2';
const PERSISTED = ['registration', 'journey', 'explored', 'visited', 'collection', 'sessions', 'offers', 'connection', 'agenda', 'tourDone', 'endAsked'];

const initial = {
  phase: 'title',            // 'title' (press start, cinematic, menu) | 'intro' (registration at home) | 'play' (expo entrance + hall)
  titleStage: 'press',       // 'press' | 'cinematic' | 'menu'
  caption: null,             // cinematic caption id
  paused: false,             // in-game pause menu
  registration: null,        // attendee registration details (prototype, local only)
  journey: { registered: false, eventPlan: false, appSignedIn: false, arrived: false, badgeCollected: false, entered: false, firstBooth: false, collected: false, offerSaved: false, conference: false, lounge: false },
  where: 'town',             // 'town' | 'hall' — where the player is in the open world
  sessions: {},              // sessionId -> timestamp attended (simulated)
  explored: {},              // boothId -> true when the booth panel was opened
  visited: {},               // boothId -> timestamp when its QR was collected
  collection: [],            // collected brochures
  offers: [],                // show offers saved in the app
  endPrompt: false,          // every task done: stay at the show, or head back to the office?
  endAsked: false,           // the choice has been offered once (don't nag)
  tourStep: null,            // UI tour step on show day (null = not showing)
  tourDone: false,
  radarHidden: false,        // minimap collapsed to a small pill
  scorePop: null,            // "+150 pts" burst on the journey tracker
  connection: null,          // a contact made in the networking lounge
  agenda: {},                // session id/title -> true when added to the visitor's agenda
  offersSeen: true,          // false → red dot on Saved Offers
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
  homeEmpty: false,          // the visitor isn't at the home desk yet (role picker, workplace brief)
  briefing: false,           // the manager's brief at the workplace (before registration)
  timeskip: false,           // "a few days later…" transition from registration to exhibition day           // badge scan animation running at the gate
  seated: false,             // sitting in the conference theatre
  sessionStart: null,
  seatTarget: null,          // index of the empty theatre seat being looked at (E to sit)
  phoneNotice: null,         // RX Now push notification on screen { kind, id, at }
  phoneView: null,           // RX Now screen to open on: null | 'collect' | 'offer' | 'map' | 'timeline' | 'offers' | 'session'
  phoneBooth: null,          // booth id for the 'collect' / 'offer' scans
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

// Journey score: points for each task, awarded the moment it's completed.
export const POINTS = { registered: 100, eventPlan: 50, appSignedIn: 100, arrived: 50, badgeCollected: 100, entered: 100, firstBooth: 50, collected: 150, offerSaved: 100, conference: 150, lounge: 150 };
export const MAX_SCORE = Object.values(POINTS).reduce((a, b) => a + b, 0);
export const scoreOf = (j) => Object.entries(POINTS).reduce((n, [k, p]) => n + (j[k] || (k === 'badgeCollected' && j.entered) ? p : 0), 0);

export function completeStep(step) {
  const s = store.get();
  if (s.journey[step]) return false;
  store.set({ journey: { ...s.journey, [step]: true } });
  if (POINTS[step]) store.set({ scorePop: { pts: POINTS[step], at: Date.now(), total: scoreOf(store.get().journey) } });
  // Every task done: the show wrap-up arrives in RX Now, then the show winds up and the visitor
  // chooses whether to stay on the floor or head back to the office.
  if (scoreOf(store.get().journey) >= MAX_SCORE) {
    setTimeout(() => store.set({ phoneNotice: { kind: 'wrapup', at: Date.now() } }), 4000);
    setTimeout(() => { const s2 = store.get(); if (!s2.endAsked && s2.phase === 'play') store.set({ endPrompt: true, endAsked: true }); }, 11000);
  }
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

export const isUiBlocking = (s = state) => s.phase !== 'play' || s.endPrompt || !!s.panel || s.showInventory || !!s.openItem || s.showHelp || s.showRestart || s.phone || s.gateScan || s.kioskScan || s.paused || s.tourStep != null || !!s.badgeDonning;
