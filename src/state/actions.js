// Journey actions shared by UI components.
import { store, toast, completeStep } from './store.js';
import { BOOTHS } from '../data/booths.js';

export const EXTRA_GOAL = 3; // "Additional exhibitors explored" completes at this many collected booths

// Adds the booth's brochure to the local collection. This is prototype-only state:
// there is no RX Now / Colleqt backend — items live in this browser session.
export function collectFromBooth(booth, method) {
  const s = store.get();
  const existing = s.collection.find((c) => c.boothId === booth.id);
  if (existing) return existing;
  const item = {
    id: `${booth.id}-${Date.now()}`,
    boothId: booth.id,
    title: booth.brochure.title,
    collectedAt: Date.now(),
    method, // 'camera' | 'simulated'
  };
  const visited = { ...s.visited, [booth.id]: Date.now() };
  store.set({ collection: [...s.collection, item], visited });
  if (completeStep('collected')) toast('Journey: first QR information collected', 'success');
  const count = Object.keys(visited).length;
  if (count >= EXTRA_GOAL) {
    store.set({ journey: { ...store.get().journey, explorer: true } });
    if (count === EXTRA_GOAL) toast(`Journey complete: ${EXTRA_GOAL} exhibitors explored`, 'success', 4500);
  }
  return item;
}

export function nearestUnvisited(game, excludeId) {
  const s = store.get();
  const candidates = BOOTHS.filter((b) => !s.visited[b.id] && b.id !== excludeId);
  if (!candidates.length) return null;
  const interests = s.registration?.interests || [];
  // Prefer exhibitors matching the attendee's registered interests, then the nearest.
  const score = (b) => game.boothDistance(b.id) - (interests.includes(b.category) ? 1000 : 0);
  return candidates.sort((a, b) => score(a) - score(b))[0];
}

export function navigateTo(id) {
  store.set({ navTarget: id, panel: null, suggestion: null, mapExpanded: false, showInventory: false, openItem: null });
}
