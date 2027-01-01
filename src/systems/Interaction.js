import * as THREE from 'three';
// Proximity-based interaction: tracks which booth the player is near / inside the ring of,
// animates the rings and opens contextual panels on E.
import { store, completeStep, isUiBlocking, toast } from '../state/store.js';

const PREVIEW_DIST = 11;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Every floor highlight uses the same green glow.
export const GLOW_GREEN = '#3dff8a';
function greenGlow(m) { m.color.set(GLOW_GREEN); m.blending = THREE.AdditiveBlending; m.toneMapped = false; m.needsUpdate = true; }

export class Interaction {
  constructor(interactables) {
    this.items = interactables; // { id, kind, interactPoint, radius, ringMat, ring }
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyE' || e.repeat) return;
      const s = store.get();
      if (s.phase !== 'play') return;
      if (s.seated) { this.onStand?.(); return; }
      if (s.panel) { store.set({ panel: null }); return; }
      if (s.phone && s.phoneView === 'booth') { store.set({ phone: false, phoneView: null, phoneBooth: null }); return; }
      if (isUiBlocking(s)) return;
      if (s.inRadius) this.open(s.inRadius);
      else if (s.seatTarget != null) { store.set({ suggestion: null, navTarget: null }); this.onSit?.(s.seatTarget); }
    });
  }

  open(id) {
    const it = this.items.find((i) => i.id === id);
    if (!it) return;
    // Gate: the visitor taps their badge on the reader (sign in to RX Now first).
    if (it.kind === 'gate') {
      const j = store.get().journey;
      if (!j.appSignedIn) store.set({ phone: true, phoneView: null, phoneBooth: null });
      else if (!j.badgeCollected) toast('Collect your printed badge at the kiosk first — on your left, just before the gate', 'info', 4200);
      else if (!j.badgeScanned) store.set({ gateScan: true });
      return;
    }
    if (it.kind === 'kiosk') { this.onKiosk?.(); return; }
    if (it.kind === 'home') { this.onHome?.(); return; }
    if (it.kind === 'theatre-scan') { this.onTheatreScan?.(); return; }
    if (it.kind === 'info') { store.set({ panel: { kind: 'directory' } }); return; }
    if (it.kind === 'lounge') { store.set({ suggestion: null, navTarget: null, panel: { kind: 'lounge' } }); return; }
    if (it.kind === 'conference') { store.set({ suggestion: null, navTarget: null }); this.onSit?.(); return; }
    const s = store.get();
    // The exhibitor's page opens in RX Now (the app replaces the old booth panel).
    store.set({ phone: true, phoneView: 'booth', phoneBooth: id, panel: null, mapExpanded: false, explored: { ...s.explored, [id]: true }, suggestion: null });
    completeStep('firstBooth');
    if (s.navTarget === id) store.set({ navTarget: null });
  }

  update(t, playerPos) {
    let inRadius = null, near = null, nearD = Infinity;
    const noPreview = this.suppressNear?.(playerPos); // e.g. inside the theatre: booths are behind walls
    for (const it of this.items) {
      if (it.enabled && !it.enabled()) { it.ring.visible = false; continue; }
      // The gate only lights up once the badge has been printed at the kiosk.
      if (it.kind === 'gate') { const j = store.get().journey; if (!j.badgeCollected && !j.entered) { it.ring.visible = false; continue; } }
      const dx = playerPos.x - it.interactPoint.x, dz = playerPos.z - it.interactPoint.z;
      const d = Math.hypot(dx, dz);
      const inside = d < it.radius;
      if (inside) inRadius = it.id;
      if (it.kind === 'booth' && !noPreview && d < PREVIEW_DIST && d < nearD) { near = it.id; nearD = d; }
      it.distance = d;
      // Rings: dim when far, pulse when close, bright when inside.
      // Always drawn (popping in and out with distance was distracting); far rings just fade.
      it.ring.visible = true;
      if (!it.greened) greenGlow(it.ringMat), it.greened = true;
      {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3 + it.interactPoint.x);
        const far = clamp(1 - (d - 12) / 20, 0.45, 1); // full within 12 m, down to 0.45 from 23 m
        it.ringMat.opacity = inside ? 0.95 : d < 6 ? 0.45 + pulse * 0.3 : 0.28 * far;
        const base = it.baseScale ||= it.ring.scale.x;
        it.ring.scale.setScalar(base * (inside ? 1.0 + Math.sin(t * 6) * 0.02 : 1));
      }
    }
    const s = store.get();
    if (s.inRadius !== inRadius || s.nearBooth !== near) store.set({ inRadius, nearBooth: near });
  }
}
