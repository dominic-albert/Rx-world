// Proximity-based interaction: tracks which booth the player is near / inside the ring of,
// animates the rings and opens contextual panels on E.
import { store, completeStep, isUiBlocking, toast } from '../state/store.js';

const PREVIEW_DIST = 11;

export class Interaction {
  constructor(interactables) {
    this.items = interactables; // { id, kind, interactPoint, radius, ringMat, ring }
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyE' || e.repeat) return;
      const s = store.get();
      if (s.phase !== 'play') return;
      if (s.seated) { this.onStand?.(); return; }
      if (s.panel) { store.set({ panel: null }); return; }
      if (isUiBlocking(s)) return;
      if (s.inRadius) this.open(s.inRadius);
    });
  }

  open(id) {
    const it = this.items.find((i) => i.id === id);
    if (!it) return;
    // Gate: the visitor taps their badge on the reader (sign in to RX Now first).
    if (it.kind === 'gate') {
      const j = store.get().journey;
      if (!j.appSignedIn) store.set({ phone: true });
      else if (!j.badgeCollected) toast('Collect your printed badge at the kiosk first — on your left, inside the doors', 'info', 4200);
      else if (!j.badgeScanned) store.set({ gateScan: true });
      return;
    }
    if (it.kind === 'kiosk') { this.onKiosk?.(); return; }
    if (it.kind === 'home') { this.onHome?.(); return; }
    if (it.kind === 'theatre-scan') { this.onTheatreScan?.(); return; }
    if (it.kind === 'info') { store.set({ panel: { kind: 'directory' } }); return; }
    if (it.kind === 'conference') { store.set({ suggestion: null, navTarget: null }); this.onSit?.(); return; }
    const s = store.get();
    store.set({ panel: { kind: 'booth', id }, explored: { ...s.explored, [id]: true }, suggestion: null });
    completeStep('firstBooth');
    if (s.navTarget === id) store.set({ navTarget: null });
  }

  update(t, playerPos) {
    let inRadius = null, near = null, nearD = Infinity;
    for (const it of this.items) {
      if (it.enabled && !it.enabled()) { it.ring.visible = false; continue; }
      const dx = playerPos.x - it.interactPoint.x, dz = playerPos.z - it.interactPoint.z;
      const d = Math.hypot(dx, dz);
      const inside = d < it.radius;
      if (inside) inRadius = it.id;
      if (it.kind === 'booth' && d < PREVIEW_DIST && d < nearD) { near = it.id; nearD = d; }
      it.distance = d;
      // Rings: dim when far, pulse when close, bright when inside.
      const vis = d < 18;
      it.ring.visible = vis;
      if (vis) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3 + it.interactPoint.x);
        it.ringMat.opacity = inside ? 0.95 : d < 6 ? 0.45 + pulse * 0.3 : 0.28;
        const base = it.baseScale ||= it.ring.scale.x;
        it.ring.scale.setScalar(base * (inside ? 1.0 + Math.sin(t * 6) * 0.02 : 1));
      }
    }
    const s = store.get();
    if (s.inRadius !== inRadius || s.nearBooth !== near) store.set({ inRadius, nearBooth: near });
  }
}
