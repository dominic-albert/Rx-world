// RX Now phone app: the visitor signs in by scanning their own badge at home right after
// registering (automatic, animated). Colleqt — the collect feature inside RX Now — is then
// used at booths. Also the automatic badge scan at the welcome gate. Prototype animations only.
import { useEffect, useState } from 'preact/hooks';
import { html, RxNowLogo } from './html.js';
import { store, useStore, completeStep, toast } from '../state/store.js';
import { qrDataURL } from '../world/textures.js';
import { badgePayload } from '../state/badges.js';
import { EVENT } from '../data/booths.js';

const BadgeMini = ({ reg }) => html`
  <div class="badge-mini">
    <div class="bm-top">RX WORLD EXPO 2026 <span>VISITOR</span></div>
    <b>${reg.firstName} ${reg.lastName}</b>
    <small>${reg.company || 'Attendee'}</small>
    <img src=${qrDataURL(badgePayload(reg.badgeId), 3)} alt="" />
    <small class="bm-id">${reg.badgeId}</small>
  </div>`;

// Phone overlay: opens the app and signs in by scanning the badge, with no choices to make.
export function RxNowPhone({ onClose, atHome = false }) {
  const s = useStore();
  const reg = s.registration;
  const signedIn = !!s.journey.appSignedIn;
  const [stage, setStage] = useState(signedIn ? 'home' : 'splash'); // splash → scan → done → home
  useEffect(() => {
    if (signedIn) return;
    const t1 = setTimeout(() => setStage('scan'), 900);
    const t2 = setTimeout(() => {
      setStage('done');
      if (completeStep('appSignedIn')) toast(`Signed in to RX Now as ${reg?.firstName || 'Guest'}`, 'success');
    }, 3300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  const close = onClose || (() => store.set({ phone: false }));
  return html`
    <div class="phone-wrap ${atHome ? 'at-home' : ''}">
      <div class="phone">
        <div class="phone-notch"></div>
        <div class="phone-screen">
          <div class="app-bar"><${RxNowLogo} /><b>RX Now</b><button class="close-x" style="top:10px;right:10px;width:28px;height:28px" onClick=${close}>×</button></div>
          ${stage === 'splash' && html`<div class="app-center"><div class="app-logo-big"><${RxNowLogo} /></div><b>RX Now</b><small>Opening…</small></div>`}
          ${stage === 'scan' && html`
            <div class="app-pad">
              <b class="app-title">Sign in with your e-badge</b>
              <small class="dim">${atHome ? 'Scan the e-badge from your email' : 'Hold your e-badge in front of the camera'}</small>
              <div class="app-cam">
                <div class="badge-slide">${reg && html`<${BadgeMini} reg=${reg} />`}</div>
                <div class="corners"></div><div class="scanline"></div>
              </div>
              <small class="app-status">Scanning e-badge…</small>
            </div>`}
          ${(stage === 'done' || stage === 'home') && html`
            <div class="app-pad">
              ${stage === 'done' && html`<div class="check-circle" style="margin:18px auto 10px"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></div>`}
              <b class="app-title" style="text-align:center">${stage === 'done' ? 'You\'re signed in' : `Hi ${reg?.firstName || 'there'}`}</b>
              <small class="dim" style="text-align:center;display:block">${EVENT.name}</small>
              <div class="app-card"><span>Visitor</span><b>${reg?.firstName} ${reg?.lastName}</b><small>${[reg?.company, reg?.badgeId].filter(Boolean).join(' · ')}</small></div>
              <div class="app-stats">
                <div><b>${s.collection.length}</b><small>Collected</small></div>
                <div><b>${Object.keys(s.visited).length}</b><small>Booths</small></div>
                <div><b>${Object.keys(s.sessions || {}).length}</b><small>Sessions</small></div>
              </div>
              <small class="dim" style="display:block;text-align:center;margin-top:10px">${s.journey.entered ? 'Use Colleqt in RX Now to scan booth QR codes and collect brochures.' : !(s.journey.badgeCollected) ? (atHome ? 'You\'re all set. On show day, scan this app at a badge kiosk inside the doors to print your badge.' : 'Next: scan this app at a badge kiosk inside the doors to print your badge.') : 'Next: scan your printed badge at the welcome gate (press E there).'}</small>
              <button class="btn btn-primary" style="width:100%;margin-top:14px" onClick=${close}>${stage === 'done' && atHome ? 'Done' : stage === 'done' ? 'Continue' : 'Close'}</button>
            </div>`}
        </div>
      </div>
      <div class="dim" style="font-size:11px;text-align:center;margin-top:8px">Prototype animation · no RX Now backend connected</div>
    </div>`;
}

// Badge scan at the welcome gate, started when the visitor presses E at the reader.
export function GateScan() {
  const s = useStore();
  const reg = s.registration;
  const [stage, setStage] = useState('scan');
  useEffect(() => {
    const t1 = setTimeout(() => setStage('ok'), 1900);
    const t2 = setTimeout(() => {
      store.set({ journey: { ...store.get().journey, badgeScanned: true }, gateScan: false });
      toast(`Access granted — welcome, ${reg?.firstName || 'visitor'}!`, 'success');
    }, 3000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  return html`
    <div class="gate-scan glass">
      <div class="gs-reader ${stage}">
        <div class="gs-badge">${reg && html`<${BadgeMini} reg=${reg} />`}</div>
        <div class="gs-beam"></div>
      </div>
      <div class="gs-text">
        ${stage === 'scan' ? html`<b>Scanning your badge…</b><small>Welcome gate · Visitor entry</small>` : html`<b style="color:var(--ok)">✓ Access granted</b><small>Barriers opening — walk through to enter</small>`}
      </div>
    </div>`;
}

// Show day, entrance lobby: the visitor holds the RX Now QR under a kiosk scanner and the
// kiosk prints their physical badge. Started with E at a kiosk.
export function KioskScan({ onDone }) {
  const s = useStore();
  const reg = s.registration;
  const [stage, setStage] = useState('scan'); // scan → print → done
  useEffect(() => {
    const t1 = setTimeout(() => setStage('print'), 1700);
    const t2 = setTimeout(() => setStage('done'), 3600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  return html`
    <div class="kiosk-scan glass" role="dialog" aria-label="Badge kiosk">
      <div class="ks-visual">
        <div class="ks-phone ${stage}">
          <div class="ks-app"><${RxNowLogo} /><small>My badge</small></div>
          <img src=${qrDataURL(badgePayload(reg?.badgeId), 3)} alt="" />
          <small class="bm-id">${reg?.badgeId}</small>
        </div>
        ${stage !== 'scan' && html`<div class="ks-print ${stage}">${reg && html`<${BadgeMini} reg=${reg} />`}</div>`}
      </div>
      <div class="ks-text">
        ${stage === 'scan' && html`<b>Scanning your RX Now QR…</b><small>Badge kiosk · hold the phone under the scanner</small>`}
        ${stage === 'print' && html`<b>Printing your badge…</b><small>${reg?.firstName} ${reg?.lastName} · Visitor</small>`}
        ${stage === 'done' && html`<b style="color:var(--ok)">✓ Badge collected</b><small>Wear it on the lanyard and scan it at the welcome gate.</small>
          <button class="btn btn-primary" style="margin-top:10px" onClick=${onDone}>Put on badge</button>`}
      </div>
    </div>`;
}
