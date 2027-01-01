// RX Now phone app: the visitor signs in by scanning their own badge at home right after
// registering (automatic, animated). Colleqt — the collect feature inside RX Now — is then
// used at booths. Also the automatic badge scan at the welcome gate. Prototype animations only.
import { useEffect, useState } from 'preact/hooks';
import { html, RxNowLogo } from './html.js';
import { store, useStore, completeStep, toast, MAX_SCORE, scoreOf } from '../state/store.js';
import { qrDataURL } from '../world/textures.js';
import { badgePayload } from '../state/badges.js';
import { EVENT, SESSION, TRANSCRIPT, BOOTHS, qrPayload } from '../data/booths.js';
import { MORE_EX, MORE_SESSIONS } from './RegSite.js';
import { navigateTo, collectFromBooth } from '../state/actions.js';

const BadgeMini = ({ reg }) => html`
  <div class="badge-mini">
    <div class="bm-top">${EVENT.name.toUpperCase()} <span>VISITOR</span></div>
    <b>${reg.firstName} ${reg.lastName}</b>
    <small>${reg.company || 'Attendee'}</small>
    <img src=${qrDataURL(badgePayload(reg.badgeId), 3)} alt="" />
    <small class="bm-id">${reg.badgeId}</small>
  </div>`;

// Phone overlay: the show's own app, "Nexora NOW" (the RX Now platform under the show's brand).
// Splash → choose a login method (scan your badge, or a login link by email) → camera scan →
// "Hello …" → Explore (exhibitors, sessions, your event plan) with Map · Timeline · Offers tabs.
const I = {
  pin: 'M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  bag: 'M5 8h14l-1 12H6L5 8Z M9 8V6a3 3 0 0 1 6 0v2',
  talk: 'M4 18h9 M6 18l2-7h5l2 7 M10.5 11V7 M14 5l5-2v8l-5-2',
  route: 'M7 4v11a3 3 0 0 0 6 0V9a3 3 0 0 1 6 0v11 M5 6l2-2 2 2 M17 18l2 2 2-2',
  mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
  badge: 'M8 3l4 5 4-5 M7 8h10v13H7z M10 12h4 M10 15h4 M10 18h2',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v5 M12 8h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4 21c1-4 4-6 8-6s7 2 8 6',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M3 19c.6-3 3-5 6-5s5.4 2 6 5 M16 5a3 3 0 0 1 0 6 M17 14c2 .5 3.4 2.2 4 5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M20 20l-4-4',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M15.5 8.5l-2 5-5 2 2-5 5-2Z',
  map: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18 M3 12h18',
  tag: 'M3 12V4h8l10 10-8 8L3 12Z M7.5 8.5h.01',
  scan: 'M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M8 12h8',
  ext: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2',
  cal: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  spark: 'M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6L10 3Z M18 13l.8 2.2L21 16l-2.2.8L18 19l-.8-2.2L15 16l2.2-.8L18 13Z',
  filter: 'M4 5h16l-6 8v6l-4-2v-4L4 5Z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z',
  qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2v2h-2z M18 18h2v2h-2z M18 14h2 M14 18v2',
};
const Ic = ({ n, s = 18 }) => html`<svg class="nx-ic" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d=${I[n]} /></svg>`;
const NxLogo = ({ dark }) => html`<div class="nx-logo ${dark ? 'dark' : ''}"><span class="nx-word"><b>nexora</b><small>expo 2026</small></span><i></i><span class="nx-now">NOW</span></div>`;

const ALL_EX = () => [
  ...BOOTHS.map((b) => ({ id: b.id, code: b.code, name: b.name, category: b.category, color: b.color, tagline: b.tagline, text: b.about, chips: [b.category, ...(b.products || []).map((p) => p.name)].slice(0, 2), hall: true })),
  ...MORE_EX,
];
const ALL_SESSIONS = () => [{ ...SESSION, day: 'Day 1', chips: ['Keynote', 'Digital journeys'], text: SESSION.slides[1].points.join(' · ') }, ...MORE_SESSIONS];

// One sample show offer per exhibitor (fictional), collected by scanning the offer QR at the stand.
const OFFER_TEXT = [
  ['10% off a show pilot', 'Sign up for a pilot during the show and take 10% off the first three months. Ask for a demo at the counter.'],
  ['Free sample pack', 'Limited daily quantities. Pick up a pack of material samples to try on your own lines, while stocks last.'],
  ['Two seats at the live workshop', 'Hands-on session at the stand every afternoon. Saving this offer holds two seats for you and a colleague.'],
  ['Private demo slot', 'A 20-minute one-to-one demo with the product team, away from the crowds. First come, first served.'],
  ['Free trial month', 'Start a trial at the show and the first month is on us. No card needed on the day.'],
  ['Show-only bundle price', 'Order the starter bundle at the show for a one-off bundle price, valid until the doors close on Thursday.'],
];
const exList = () => [...BOOTHS.map((b) => ({ id: b.id, code: b.code, name: b.name, color: b.color, hall: true })), ...MORE_EX];
export const offerFor = (b) => {
  const i = exList().findIndex((x) => x.id === b.id), [title, text] = OFFER_TEXT[Math.max(0, i) % OFFER_TEXT.length];
  return { id: `offer-${b.id}`, boothId: b.id, title, text, booth: b.name, code: b.code, color: b.color };
};
const ALL_OFFERS = () => exList().map(offerFor);
// Saving an offer (from the list or by scanning its QR at the stand) is a journey task of its own.
export function saveOffer(o) {
  const cur = store.get().offers || [];
  if (!cur.some((x) => x.id === o.id)) store.set({ offers: [...cur, { ...o, at: Date.now() }], offersSeen: false });
  if (completeStep('offerSaved')) toast('Journey: show offer saved in Nexora NOW', 'success');
}

// The app opens only for an RX Now action, straight on that screen (store.phoneView):
//   null → sign in / Explore · 'collect' → scan a booth's QR for its brochure · 'offer' → scan its offer QR
//   'map' · 'timeline' · 'offers' → those tabs · 'session' → keynote transcript & slides.
// Not signed in yet → log in first, then carry on to the screen that was asked for.
export function RxNowPhone({ onClose, atHome = false, scanScreen = false }) {
  const s = useStore();
  const reg = s.registration;
  const signedIn = !!s.journey.appSignedIn;
  const view = s.phoneView, booth = BOOTHS.find((b) => b.id === s.phoneBooth);
  const target = () => (view === 'wrapup' ? 'wrapup' : view === 'session' && s.sessions?.[SESSION.id] ? 'session' : view === 'booth' && booth ? 'booth' : (view === 'collect' || view === 'offer') && booth ? 'boothScan' : 'home');
  const [stage, setStage] = useState('splash');
  const [sheet, setSheet] = useState(null); // 'badge' | 'email' while choosing how to log in
  const [got, setGot] = useState(null);     // what a booth scan just collected
  // Scan: at a stand (inside its ring) it reads that stand's QR; anywhere else it says there is no QR.
  const scanNow = () => {
    const st = store.get();
    if (!st.journey.entered) return toast('Scanning opens on show day, at the booths', 'info', 2600);
    const here = BOOTHS.find((b) => b.id === st.inRadius);
    if (here) { store.set({ phoneView: 'collect', phoneBooth: here.id }); setStage('boothScan'); }
    else { store.set({ phoneBooth: null }); setStage('noQr'); }
  };
  useEffect(() => {
    if (stage === 'splash') { const t = setTimeout(() => setStage(store.get().journey.appSignedIn ? target() : 'login'), signedIn ? 650 : 1100); return () => clearTimeout(t); }
    if (stage === 'boothScan') {
      const t = setTimeout(() => {
        if (view === 'offer') {
          const o = offerFor(booth); saveOffer(o);
          setGot({ kind: 'offer', title: o.title, sub: `${o.booth} · Stand ${o.code}` });
        } else {
          const it = collectFromBooth(booth, 'simulated');
          setGot({ kind: 'collect', title: it.title, sub: `${booth.name} · Stand ${booth.code}`, item: it.id });
        }
        setStage('got');
      }, 2300);
      return () => clearTimeout(t);
    }
    if (stage === 'scanner') {
      const t = setTimeout(() => { if (completeStep('appSignedIn')) toast(`Signed in to Nexora NOW as ${reg?.firstName || 'Guest'}`, 'success'); setStage('hello'); }, 2600);
      return () => clearTimeout(t);
    }
    if (stage === 'hello') { const t = setTimeout(() => setStage(target()), 1700); return () => clearTimeout(t); }
  }, [stage]);
  const close = onClose || (() => store.set({ phone: false, phoneView: null, phoneBooth: null }));
  const signIn = () => { if (completeStep('appSignedIn')) toast(`Signed in to Nexora NOW as ${reg?.firstName || 'Guest'}`, 'success'); setSheet(null); setStage('hello'); };
  const name = [reg?.firstName, reg?.lastName].filter(Boolean).join(' ') || 'Guest Visitor';
  return html`
    <div class="phone-wrap nx ${atHome ? 'at-home' : `sim${s.panel ? ' beside' : ''}`}">
      <button class="nx-close-phone" onClick=${close} aria-label="Close app">×</button>
      <div class="phone">
        <div class="phone-notch"></div>
        <div class="phone-screen nx-screen">
          ${stage === 'splash' && html`<div class="nx-splash"><${NxLogo} /></div>`}
          ${stage === 'login' && html`<${Login} sheet=${sheet} setSheet=${setSheet} reg=${reg} onScan=${() => { setSheet(null); setStage('scanner'); }} onEmailIn=${signIn} />`}
          ${stage === 'scanner' && html`<${Scanner} reg=${reg} scanScreen=${scanScreen} onCancel=${() => setStage('login')} />`}
          ${stage === 'hello' && html`<div class="nx-hello"><small>Hello</small><b>${name}</b></div>`}
          ${stage === 'session' && html`<div class="nx-docs"><${SessionDocs} onBack=${() => { setStage('home'); store.set({ phoneView: null }); }} /></div>`}
          ${stage === 'boothScan' && html`<div class="nx-scanner">
            <button class="nx-x light" onClick=${close} aria-label="Cancel">×</button>
            <div class="nx-scan-ic"><${Ic} n=${view === 'offer' ? 'tag' : 'qr'} s=${50} /></div>
            <b>${view === 'offer' ? 'Scan the offer QR code' : 'Scan the exhibitor QR code'}</b>
            <div class="nx-cam"><div class="nx-cam-qr"><img src=${qrDataURL(qrPayload(booth), 4)} alt="" /></div><div class="nx-corners"></div><div class="scanline"></div></div>
            <small>${booth.name} · Stand ${booth.code}</small></div>`}
          ${stage === 'booth' && booth && html`<${ExhibitorPage} b=${booth} s=${s} close=${close} onScan=${() => setStage('boothScan')} onHome=${() => setStage('home')} />`}
          ${stage === 'noQr' && html`<div class="nx-scanner">
            <button class="nx-x light" onClick=${() => setStage('home')} aria-label="Back">×</button>
            <div class="nx-scan-ic"><${Ic} n="qr" s=${50} /></div>
            <b>No QR code here</b>
            <div class="nx-cam nx-cam-empty"><div class="nx-corners"></div><div class="scanline"></div><small>Nothing in view</small></div>
            <small>Walk up to a stand and press E at its counter to scan its QR. Show offers are collected in Offers.</small>
            <button class="nx-btn" onClick=${() => setStage('home')}>Back to app</button></div>`}
          ${stage === 'got' && got && got.kind === 'collect' && html`<${SavedToTimeline} b=${booth} s=${s} onDone=${close} />`}
          ${stage === 'got' && got && got.kind === 'offer' && html`<div class="nx-got">
            <div class="nx-ok">✓</div>
            <div class="nx-saved-lines"><span>🏷️ Saved to “Offers” and “My Timeline”</span></div>
            <div class="nx-got-card"><span style=${{ background: booth.color }}>%</span><div><b>${got.title}</b><small>${got.sub}</small></div></div>
            <button class="nx-btn" onClick=${() => { store.set({ phoneView: 'offers' }); setStage('home'); }}>See my offers</button>
            <button class="nx-btn ghost" onClick=${close}>Done</button></div>`}
          ${stage === 'wrapup' && html`<${WrapUp} s=${s} name=${name} back=${() => { setStage('home'); store.set({ phoneView: 'timeline' }); }} close=${close} />`}
          ${stage === 'home' && html`<${Home} s=${s} reg=${reg} atHome=${atHome} openDocs=${() => setStage('session')} close=${close} startTab=${['map', 'timeline', 'offers', 'collection'].includes(view) ? view : 'explore'} scanNow=${scanNow} />`}
        </div>
      </div>
      <div class="nx-proto">Prototype · no app backend connected</div>
    </div>`;
}

function Login({ sheet, setSheet, reg, onScan, onEmailIn }) {
  const [agree, setAgree] = useState(false);
  const [email, setEmail] = useState(reg?.email || '');
  const [sent, setSent] = useState(false);
  const soon = (what) => toast(`${what} (prototype)`, 'info', 2200);
  return html`<div class="nx-login ${sheet ? 'dimmed' : ''}">
    <div class="nx-top"><button class="nx-lang">English ▾</button><button class="nx-info" onClick=${() => soon('About Nexora NOW')}><${Ic} n="info" /></button></div>
    <${NxLogo} />
    <div class="nx-feat"><b>Simplify your day, capture everything</b>
      <div>${[['pin', 'Find exhibitors'], ['bag', 'Collect info'], ['talk', 'Plan sessions'], ['route', 'Review your day']].map(([n, l]) => html`<span><${Ic} n=${n} /><small>${l}</small></span>`)}</div></div>
    <small class="nx-choose">Choose your preferred login method</small>
    <button class="nx-opt" onClick=${() => setSheet('email')}><span class="nx-opt-ic"><${Ic} n="mail" s=${28} /></span><span><b>Login with registered email</b><small>Get a personalised login link via email.</small></span></button>
    <div class="nx-or"><i></i>or<i></i></div>
    <button class="nx-opt" onClick=${() => setSheet('badge')}><span class="nx-opt-ic"><${Ic} n="badge" s=${28} /></span><span><b>Scan your badge to login</b><small>Quick access with your exhibition badge QR code</small></span></button>
    <div class="nx-links"><button onClick=${() => soon('Registration opens on the show website')}>Not registered?</button><button onClick=${() => soon('Opening the full show website')}>Access full show website</button></div>
    ${sheet && html`<div class="nx-sheet" role="dialog">
      <div class="nx-sheet-top">${sheet === 'badge' ? html`<button class="nx-lang dark">English ▾</button>` : html`<span></span>`}<button class="nx-x" onClick=${() => { setSheet(null); setSent(false); }} aria-label="Close">×</button></div>
      ${sheet === 'badge' && html`
        <div class="nx-sheet-ic"><${Ic} n="qr" s=${34} /></div>
        <b class="nx-sheet-t">Scan your badge to login</b>
        <label class="nx-check"><input type="checkbox" checked=${agree} onChange=${(e) => setAgree(e.target.checked)} /><span>I agree to the <u>Terms of Participation</u> on the event website, <u>Terms of Use</u> & <u>Offers Terms of Use</u>.</span></label>
        <div class="nx-privacy"><b>Privacy Notice:</b> By scanning a QR code or a badge, collecting an offer, or allowing my badge to be scanned, I consent to sharing my registration details (name, organisation and contact details) with the chosen exhibitor, sponsor or participant, who may be located in another country. I can refer to their privacy policy for further details and <u>withdraw my consent</u> at any time. <u>Privacy Policy</u></div>
        <button class="nx-btn" disabled=${!agree} onClick=${onScan}><${Ic} n="scan" s=${16} />Scan my badge</button>`}
      ${sheet === 'email' && html`
        <div class="nx-sheet-ic mail"><${Ic} n="mail" s=${34} /></div>
        <b class="nx-sheet-t">Log in with registered email</b>
        <small class="nx-sheet-sub">${sent ? `We've sent a login link to ${email}.` : 'Get a personalised login link via email.'}</small>
        ${!sent ? html`<input class="nx-input" type="email" placeholder="username@example.com" value=${email} onInput=${(e) => setEmail(e.target.value)} />
          <button class="nx-btn" disabled=${!/.+@.+\..+/.test(email)} onClick=${() => setSent(true)}>Request my login link</button>`
        : html`<button class="nx-btn" onClick=${onEmailIn}>Open the login link</button><small class="nx-note">Prototype: no email is actually sent.</small>`}`}
    </div>`}
  </div>`;
}

function Scanner({ reg, scanScreen, onCancel }) {
  return html`<div class="nx-scanner">
    <button class="nx-x light" onClick=${onCancel} aria-label="Cancel">×</button>
    <div class="nx-scan-ic"><${Ic} n="badge" s=${54} /></div>
    <b>Scan your badge</b>
    <div class="nx-cam">
      ${scanScreen
        ? html`<div class="screen-slide"><div class="ss-bar"><i></i><i></i><i></i></div><div class="ss-page"><b>NEXORA</b><img src=${qrDataURL(badgePayload(reg?.badgeId), 4)} alt="" /><small>${reg?.firstName} ${reg?.lastName}</small></div></div>`
        : html`<div class="nx-cam-qr"><img src=${qrDataURL(badgePayload(reg?.badgeId), 4)} alt="" /></div>`}
      <div class="nx-corners"></div><div class="scanline"></div>
    </div>
    <small>${scanScreen ? 'Hold steady over the QR code on your laptop screen' : 'Hold your badge QR code inside the frame'}</small>
  </div>`;
}

// --- Timeline: every scan (brochure QR, offer QR) and the keynote land here, newest first --------
const contactFor = (b) => ({ web: `www.${b.id}.example`, email: `hello@${b.id}.example`, phone: `+44 20 7946 0${String(100 + BOOTHS.indexOf(b) * 37).slice(-3)}` });
const fmtT = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const Tile = ({ b, big }) => html`<span class="nx-tile ${big ? 'big' : ''}" style=${{ background: `linear-gradient(135deg, ${b.color}, #0b1f3a)` }}><b>${b.name.split(' ')[0]}</b></span>`;
const Contact = ({ b }) => { const c = contactFor(b); return html`<div class="nx-contact">
  <span><${Ic} n="map" s=${15} /><u>${c.web}</u></span><span><${Ic} n="mail" s=${15} /><u>${c.email}</u></span><span><svg class="nx-ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg><u>${c.phone}</u></span></div>`; };

function SavedToTimeline({ b, s, onDone }) {
  const [more, setMore] = useState(false);
  const p = b.products?.[0];
  return html`<div class="nx-saved">
    <div class="nx-complete"><b>✓ Scan complete</b><small>You can close the app now</small></div>
    <div class="nx-ok">✓</div>
    <div class="nx-saved-lines"><span><${Ic} n="route" s=${13} /> Saved to “My Timeline” to review anytime</span><span><${Ic} n="mail" s=${13} /> Included in your Show wrap-up email today</span></div>
    <div class="nx-saved-card">
      <div class="nx-sc-h"><${Tile} b=${b} /><b>${(p?.name || b.brochure.title).toUpperCase()}</b></div>
      <p class=${more ? 'open' : ''}>${p ? `${p.summary} ${b.about}` : b.about}</p>${!more && html`<button class="nx-more" onClick=${() => setMore(true)}>More ⌄</button>`}
      <div class="nx-sc-ex"><span class="nx-of-logo" style=${{ background: b.color }}>${b.name[0]}</span><b>${b.name}</b></div>
      <div class="nx-of-stands"><span><${Ic} n="pin" s=${13} /> Stand(s)</span><i class="blue">${b.code}</i></div>
      <${Contact} b=${b} />
    </div>
    <button class="nx-btn nx-done" onClick=${onDone}>Close app</button>
  </div>`;
}

// Exhibitor page (opened with E at a stand). The counter QR saves the exhibitor's details to
// My Timeline; the show offer is collected separately and lives only in Offers.
function ExhibitorPage({ b, s, close, onScan, onHome }) {
  const [open, setOpen] = useState(0);
  const item = s.collection.find((c) => c.boothId === b.id);
  const offer = (s.offers || []).find((o) => o.boothId === b.id), of = offerFor(b);
  return html`<div class="nx-exp">
    <div class="nx-exp-hero" style=${{ background: `linear-gradient(135deg, ${b.color}, #0b1f3a)` }}>
      <div class="nx-exp-top"><button class="nx-back light" onClick=${onHome} aria-label="Explore">‹</button></div>
      <small>Stand ${b.code} · ${b.category}</small>
      <b>${b.name}</b>
      <span>${b.tagline}</span>
      ${item && html`<i class="nx-exp-tag">✓ Details saved</i>`}
    </div>
    <div class="nx-exp-body">
      <p class="nx-exp-about">${b.about}</p>
      <small class="nx-count"><b>Products on show</b></small>
      ${b.products.map((p, i) => html`<button class="nx-exp-prod ${open === i ? 'open' : ''}" onClick=${() => setOpen(open === i ? -1 : i)}>
        <span><b>${p.name}</b><i>${open === i ? '−' : '+'}</i></span><small>${p.summary}</small>
        ${open === i && html`<ul>${p.specs.map((x) => html`<li>${x}</li>`)}</ul>`}</button>`)}
      <small class="nx-count"><b>Exhibitor details</b></small>
      ${item ? html`<div class="nx-exp-card done"><span class="nx-ok sm">✓</span><div><b>Saved to My Timeline</b><small>Contact details, brochure and product sheets</small></div><button class="nx-link" onClick=${() => { store.set({ phoneView: 'timeline', phoneBooth: null }); }}>View ›</button></div>`
        : html`<div class="nx-exp-card"><img src=${qrDataURL(qrPayload(b), 3)} alt="" /><div><b>Scan the counter QR</b><small>Saves ${b.name}'s contact details and brochure to My Timeline</small></div></div>
          <button class="nx-btn" onClick=${onScan}><${Ic} n="scan" s=${14} /> Scan exhibitor QR</button>`}
      <small class="nx-count"><b>Show offer</b></small>
      <div class="nx-exp-card offer ${offer ? 'done' : ''}"><span class="nx-of-logo" style=${{ background: b.color }}>%</span><div><b>${of.title}</b><small>${offer ? 'Collected · show only' : of.text}</small></div></div>
      <button class="nx-btn ${offer ? 'ghost' : ''}" onClick=${() => store.set({ phoneView: 'offers', phoneBooth: null })}><${Ic} n="tag" s=${14} /> ${offer ? 'View my offers' : 'Collect a show offer'}</button>
    </div>
  </div>`;
}

// Sessions: a room for each, a date per show day, and similarity by shared hashtags.
const DAY_LABEL = { 'Day 1': 'Today', 'Day 2': '21 Oct', 'Day 3': '22 Oct' };
const ROOMS = ['Seminar Stage B, Innovation Hall A', 'Retail Futures Theatre, Innovation Hall A', 'Packaging Live, Innovation Hall A'];
const roomFor = (x) => (x.id === SESSION.id ? `Conference Theatre, ${EVENT.hall}` : ROOMS[(x.title?.length || 0) % ROOMS.length]);
const endTime = (x) => { const [h, m] = x.time.split(':').map(Number), t = h * 60 + m + x.mins; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const sessKey = (x) => x.id || x.title;
const similarSessions = (x) => ALL_SESSIONS().filter((y) => sessKey(y) !== sessKey(x)).sort((a, b) => (b.chips || []).filter((c) => (x.chips || []).includes(c)).length - (a.chips || []).filter((c) => (x.chips || []).includes(c)).length);
const similarEx = (b) => ALL_EX().filter((y) => y.id !== b.id).sort((p, q) => (q.category === b.category) - (p.category === b.category));

function SessionCard({ x, s, close, openDocs, expand = false, onSimilar }) {
  const [open, setOpen] = useState(expand);
  const k = sessKey(x), inAgenda = !!s.agenda?.[k], attended = x.id === SESSION.id && !!s.sessions?.[SESSION.id];
  const locate = () => { if (x.id === SESSION.id && store.get().phase === 'play') { close(); navigateTo('conference'); } else toast(`${roomFor(x)} (sample room)`, 'info', 2400); };
  const toggle = () => { store.set({ agenda: { ...(s.agenda || {}), [k]: !inAgenda } }); toast(inAgenda ? 'Removed from your agenda' : 'Added to your agenda', 'success', 1800); };
  return html`<div class="nx-ss">
    <div class="nx-ss-t"><span><${Ic} n="clock" s=${12} /> ${x.time} - ${endTime(x)} (${x.mins} mins)</span>${attended ? html`<em class="att">Attended</em>` : html`<em>Included</em>`}</div>
    <b class="nx-ss-title">${x.title}</b>
    <div class="nx-tags">${(x.chips || []).slice(0, open ? 4 : 2).map((c) => html`<span>#${c.toUpperCase()}</span>`)}${!open && (x.chips || []).length > 2 ? html`<span>+${x.chips.length - 2}</span>` : null}</div>
    ${open ? html`<p class="nx-ss-text">${x.text || ''}</p><div class="nx-ss-spk"><small><${Ic} n="people" s=${11} /> Speaker(s)</small><b>${x.speaker.replace(/\s*\(.*\)$/, '')}</b><small>${x.speaker.match(/\((.*)\)/)?.[1] || ''}</small></div>`
      : html`<small class="nx-ss-who"><${Ic} n="people" s=${11} /> ${x.speaker.replace(/\s*\(.*\)$/, '')}</small>`}
    <div class="nx-ss-room"><span>${roomFor(x)}</span><button onClick=${locate}><${Ic} n="pin" s=${11} /> Locate ›</button></div>
    <div class="nx-ss-act">${attended && html`<button class="nx-chip" onClick=${openDocs}>Transcript & slides</button>`}<button class="nx-cal ${inAgenda ? 'on' : ''}" onClick=${toggle} title="Add to my agenda"><${Ic} n="cal" s=${12} /></button><button class="nx-chip" onClick=${() => setOpen(!open)}>${open ? 'Less ⌃' : 'More ›'}</button></div>
    ${open && onSimilar && html`<button class="nx-similar" onClick=${onSimilar}><span class="nx-spark"><${Ic} n="spark" s=${15} /></span><u>Discover similar sessions</u> →</button>`}
  </div>`;
}

function Recommendations({ s, from, back, close, openDocs }) {
  const sess = from.session ? similarSessions(from.session) : ALL_SESSIONS();
  const exs = from.b ? similarEx(from.b).slice(0, 4) : [];
  const days = ['Day 1', 'Day 2', 'Day 3'];
  return html`<div class="nx-tlv">
    <div class="nx-h"><button class="nx-back plain" onClick=${back}>←</button><b style="flex:1;margin-left:6px">Recommendations</b></div>
    <small class="nx-count">Explore these recommendations based on your scanned or attended sessions${from.b ? ` and your visit to ${from.b.name}` : ''}.</small>
    ${exs.length ? html`<b class="nx-day-h">More like ${from.b.name}</b>${exs.map((x) => html`<div class="nx-rec-ex"><${Tile} b=${x} /><span><b>${x.name}</b><small>${x.category} · Stand ${x.code}</small></span><button class="nx-chip" onClick=${() => { if (x.hall && store.get().phase === 'play') { close(); navigateTo(x.id); } else toast(`Stand ${x.code}`, 'info'); }}>Locate ›</button></div>`)}` : null}
    ${days.map((d) => { const list = sess.filter((x) => x.day === d).slice(0, 3); return list.length ? html`<b class="nx-day-h">${d === 'Day 1' ? 'Today' : DAY_LABEL[d].toUpperCase()}</b>${list.map((x) => html`<${SessionCard} x=${x} s=${s} close=${close} openDocs=${openDocs} />`)}` : null; })}
  </div>`;
}

function TimelineTab({ s, openDocs, close }) {
  const [open, setOpen] = useState(null);
  const [recs, setRecs] = useState(null);
  const [day, setDay] = useState(true);
  const items = [
    ...s.collection.map((c) => ({ key: c.id, at: c.collectedAt, b: BOOTHS.find((x) => x.id === c.boothId), kind: 'Exhibitor', tag: 'QR Scanned', item: c })),
    ...(s.offers || []).map((o) => ({ key: o.id, at: o.at || Date.now(), b: BOOTHS.find((x) => x.id === o.boothId) || { ...o, name: o.booth, about: o.text, id: o.boothId }, kind: 'Offer', tag: 'Offer saved', title: o.title })),
    ...(s.sessions?.[SESSION.id] ? [{ key: 'keynote', at: s.sessions[SESSION.id], kind: 'Session', tag: 'Attended', session: ALL_SESSIONS()[0] }] : []),
    ...(s.connection ? [{ key: 'conn', at: s.connection.at, b: BOOTHS.find((x) => x.id === s.connection.boothId), kind: 'Exhibitor', tag: 'Scanned by exhibitor', person: s.connection }] : []),
  ].filter((x) => x.b || x.session).sort((a, b) => b.at - a.at);
  if (open) return html`<${TimelineDetail} e=${open} s=${s} back=${() => setOpen(null)} close=${close} />`;
  if (recs) return html`<${Recommendations} s=${s} from=${recs} back=${() => setRecs(null)} close=${close} openDocs=${openDocs} />`;
  const share = () => toast('Your timeline will be in today’s show wrap-up email (prototype: nothing is sent)', 'info', 2800);
  return html`<div class="nx-tlv">
    <div class="nx-h"><b>My Timeline</b><span class="nx-h-btns"><button class="nx-avatar" onClick=${share} title="Share"><${Ic} n="ext" s=${15} /></button></span></div>
    ${items.length > 0 && html`<button class="nx-wu-entry" onClick=${() => store.set({ phoneView: 'wrapup' })}><span>✦</span><div><b>Your show wrap-up</b><small>Everything from today in one place</small></div><span class="nx-chev">›</span></button>`}
    <button class="nx-day" onClick=${() => setDay(!day)}><b>Today, Tue 20 Oct</b><i></i><span>${day ? '⌄' : '›'}</span></button>
    ${day && (items.length ? html`<div class="nx-tl-list">${items.map((e) => html`
      <div class="nx-tl-row"><div class="nx-tl-when"><span class="nx-tl-ic ${e.session || e.person ? 'blue' : ''}"><${Ic} n=${e.kind === 'Offer' ? 'tag' : e.session ? 'talk' : e.person ? 'people' : 'bag'} s=${12} /></span><small>${fmtT(e.at)}</small></div>
        <div class="nx-tl-box">
          ${e.session ? html`<button class="nx-tl-card" onClick=${openDocs}><span class="nx-tl-txt"><b>${e.session.title}</b><em class="blue">Attended</em></span><span class="nx-chev">›</span></button>
              <button class="nx-tl-foot blue" onClick=${() => setRecs({ session: e.session })}>✦ <u>Discover similar sessions</u> →</button>`
            : html`<button class="nx-tl-card" onClick=${() => setOpen(e)}><${Tile} b=${e.b} /><span class="nx-tl-txt"><b>${e.title || e.b.name}</b><small>${e.kind}${e.title ? ` · ${e.b.name}` : ''}</small><em class=${e.person ? 'blue' : e.kind === 'Offer' ? 'green' : ''}>${e.tag}</em></span><span class="nx-chev">›</span></button>
              ${e.person ? html`<div class="nx-person"><span>${e.person.name.split(' ').map((w) => w[0]).join('')}</span><div><b>${e.person.name}</b><small>${e.person.role}</small><small>${e.b.name}</small></div></div>`
                : e.kind !== 'Offer' && html`<button class="nx-tl-foot" onClick=${() => setRecs({ b: e.b })}><span class="nx-minis">${similarEx(e.b).slice(0, 3).map((x) => html`<i style=${{ background: x.color }}>${x.name[0]}</i>`)}</span><u>More like ${e.b.name}</u> →</button>`}`}
        </div></div>`)}</div>`
      : html`<div class="nx-empty">Nothing here yet. Every QR you scan at a stand, every offer you save, the sessions you attend and the people you meet are added to your timeline.</div>`)}
  </div>`;
}

// End-of-day summary: the stands, offers, talks and people from today, plus the journey score.
const WU_RANKS = [[0, 'Newcomer'], [300, 'Explorer'], [700, 'Networker'], [1100, 'Show pro'], [MAX_SCORE, 'Expo champion']];
function WrapUp({ s, name, back, close }) {
  const score = scoreOf(s.journey), rank = [...WU_RANKS].reverse().find(([n]) => score >= n)[1];
  const scanned = [...new Set(s.collection.map((c) => c.boothId))].map((id) => BOOTHS.find((b) => b.id === id)).filter(Boolean);
  const offers = s.offers || [], talks = s.sessions?.[SESSION.id] ? 1 : 0, met = s.connection ? 1 : 0;
  const steps = Object.keys(s.journey).filter((k) => s.journey[k]).length, total = Object.keys(s.journey).length;
  const stat = (n, label, icon) => html`<div class="nx-wu-stat"><${Ic} n=${icon} s=${16} /><b>${n}</b><small>${label}</small></div>`;
  const send = () => toast('Your wrap-up would be emailed to you (prototype: nothing is sent)', 'info', 2800);
  return html`<div class="nx-wu">
    <div class="nx-wu-hero">
      <button class="nx-x light" onClick=${back} aria-label="Back">‹</button>
      <small>${EVENT.name || 'Nexora Expo 2026'} · Show wrap-up</small>
      <b>Thanks for visiting, ${name.split(' ')[0]}</b>
      <div class="nx-wu-score"><span>★</span><b>${score}</b><small>pts · ${rank}</small></div>
      <div class="nx-wu-bar"><i style=${{ width: `${Math.round((score / MAX_SCORE) * 100)}%` }}></i></div>
      <small>${steps} of ${total} journey steps done</small>
    </div>
    <div class="nx-wu-stats">
      ${stat(scanned.length, 'Exhibitors scanned', 'qr')}${stat(offers.length, 'Offers saved', 'tag')}
      ${stat(talks, 'Sessions attended', 'talk')}${stat(met, 'People met', 'people')}
    </div>
    ${scanned.length > 0 && html`<div class="nx-wu-sec"><b>Exhibitors</b>${scanned.map((b) => html`<div class="nx-wu-row"><${Tile} b=${b} /><span><b>${b.name}</b><small>Stand ${b.code}</small></span></div>`)}</div>`}
    ${offers.length > 0 && html`<div class="nx-wu-sec"><b>Offers</b>${offers.map((o) => html`<div class="nx-wu-row"><span class="nx-wu-pct">%</span><span><b>${o.title}</b><small>${o.booth}</small></span></div>`)}</div>`}
    ${talks > 0 && html`<div class="nx-wu-sec"><b>Sessions</b><div class="nx-wu-row"><span class="nx-wu-pct blue">▶</span><span><b>${SESSION.title}</b><small>Transcript & slides in My Timeline</small></span></div></div>`}
    ${met > 0 && html`<div class="nx-wu-sec"><b>People</b><div class="nx-wu-row"><span class="nx-wu-pct blue">${s.connection.name.split(' ').map((w) => w[0]).join('')}</span><span><b>${s.connection.name}</b><small>${s.connection.role}</small></span></div></div>`}
    <div class="nx-wu-foot"><button class="nx-btn" onClick=${send}>Email me this summary</button><button class="nx-btn ghost" onClick=${close}>Done</button></div>
  </div>`;
}

function TimelineDetail({ e, s, back, close }) {
  const b = e.b, [tab, setTab] = useState('docs'), [more, setMore] = useState(false);
  const docs = [{ t: b.brochure?.title || 'Company brochure', tag: 'Brochure', item: s.collection.find((c) => c.boothId === b.id) }, ...(b.products || []).map((p) => ({ t: `${p.name} — product sheet`, tag: 'Product' }))];
  return html`<div class="nx-tld">
    <button class="nx-back" onClick=${back}>‹</button>
    <div class="nx-tld-card"><span class="nx-tld-logo" style=${{ background: `linear-gradient(135deg, ${b.color}, #0b1f3a)` }}>${b.name.split(' ')[0]}</span>
      <b>${b.name}</b><p class=${more ? 'open' : ''}>${b.about}</p>
      <div class="nx-of-stands"><span><${Ic} n="pin" s=${13} /> Stand(s)</span><i class="grey">${b.code}</i><button class="nx-more" onClick=${() => setMore(!more)}>${more ? 'Less ⌃' : 'More ⌄'}</button></div></div>
    <div class="nx-of-seg"><button class=${tab === 'docs' ? 'on' : ''} onClick=${() => setTab('docs')}>Documents (${docs.length})</button><button class=${tab === 'contact' ? 'on' : ''} onClick=${() => setTab('contact')}>Contact</button></div>
    ${tab === 'docs' && html`<b class="nx-sec"><${Ic} n="bag" s=${15} /> Company documents (${docs.length})</b>
      <div class="nx-docs-grid">${docs.map((d) => html`<button class="nx-doc" onClick=${() => { if (d.item) { close(); store.set({ openItem: d.item.id }); } else toast(`${d.t} (sample document)`, 'info', 2200); }}>
        <span class="nx-doc-img" style=${{ background: `linear-gradient(160deg, #fff, ${b.color}33)` }}><em>${d.tag}</em><i>${b.name}</i></span><b>${d.t}</b></button>`)}</div>`}
    <b class="nx-sec"><${Ic} n="mail" s=${15} /> Contact</b>
    <div class="nx-white"><${Contact} b=${b} /></div>
    <div class="nx-white nx-learn"><u>Learn more about us</u> →</div>
    <div class="nx-white nx-scanrow"><b>${b.code}</b><em>${e.tag}</em><small>${fmtT(e.at)}, 20/10/26</small></div>
    <button class="nx-btn nx-done" onClick=${back}>Done</button>
  </div>`;
}

// --- Map: the hall's floor plan (pink stand outlines), "Locate exhibitor" search, and a zoomed,
// ringed stand when one is picked — with Guide me to walk there. Before show day it isn't ready yet.
const PLACES = [
  { id: 'conference', name: 'Conference Theatre', code: 'Theatre', pos: [0, -22], size: [22, 10] },
  { id: 'lounge', name: 'Networking Lounge', code: 'Lounge', pos: [-28, 21.5], size: [12, 7] },
  { id: 'info', name: 'Information Desk', code: 'Info', pos: [0, 12.6], size: [6, 2.5] },
];
const FILL = (() => { const r = []; for (const x of [-37, 37]) for (let z = -18; z <= 10; z += 4.5) r.push([x, z]); for (let x = -20; x <= 20; x += 5) if (Math.abs(x) > 6) r.push([x, 20.5]); return r; })();
function FloorPlan({ sel, pick }) {
  const vb = sel ? `${sel.pos[0] - 17} ${sel.pos[1] - 17} 34 34` : '-42 -32 84 64';
  const stand = (x, z, w, d, label, code, on, click, fill) => html`<g class="nx-fp-stand ${on ? 'on' : ''}" onClick=${click}>
    <rect x=${x - w / 2} y=${z - d / 2} width=${w} height=${d} fill=${fill || '#fff'} />
    ${label && html`<text x=${x} y=${z - (sel ? 0.8 : 0.2)} font-size=${sel ? 1.9 : 1.55}>${label}</text>`}
    ${code && html`<text class="code" x=${x - w / 2 + 0.6} y=${z + d / 2 - 0.7} font-size=${sel ? 1.5 : 1.2}>${code}</text>`}</g>`;
  return html`<svg class="nx-fp" viewBox=${vb} preserveAspectRatio="xMidYMid meet">
    <rect class="hall" x="-40" y="-30" width="80" height="60" />
    ${FILL.map(([x, z]) => html`<rect class="fill" x=${x - 1.6} y=${z - 1.6} width="3.2" height="3.2" />`)}
    ${PLACES.map((p) => stand(p.pos[0], p.pos[1], p.size[0], p.size[1], p.name, null, sel?.id === p.id, () => pick(p), '#f4f6fb'))}
    ${BOOTHS.map((b) => stand(b.pos[0], b.pos[1], b.size[0], b.size[1], b.name, b.code, sel?.id === b.id, () => pick(b)))}
    <line class="gate" x1="-9" y1="16" x2="9" y2="16" /><text class="small" x="0" y="18.4">Welcome gate</text>
    <text class="small" x="0" y="28.6">▲ Entrance</text>
    ${sel && html`<circle class="ring" cx=${sel.pos[0]} cy=${sel.pos[1]} r="9" /><circle class="ring2" cx=${sel.pos[0]} cy=${sel.pos[1]} r="9" />`}
  </svg>`;
}
function MapTab({ s, close, openMe }) {
  const [search, setSearch] = useState(false), [q, setQ] = useState(''), [sel, setSel] = useState(null);
  const play = store.get().phase === 'play';
  const all = [...BOOTHS, ...PLACES];
  const hits = all.filter((x) => !q || `${x.name} ${x.code} ${x.category || ''}`.toLowerCase().includes(q.toLowerCase()));
  const pick = (x) => { setSel(x); setQ(x.name); setSearch(false); };
  if (!play && !s.journey.arrived) return html`<div class="nx-mapv"><div class="nx-h"><b>Map</b><button class="nx-avatar" onClick=${openMe}><${Ic} n="user" /></button></div>
    <div class="nx-map-soon"><span class="nx-map-blocks"></span><svg viewBox="0 0 24 32" width="34"><path d="M12 31s10-11 10-19a10 10 0 0 0-20 0c0 8 10 19 10 19Z" fill="#2b4fbd"/><circle cx="12" cy="12" r="4" fill="#fff"/></svg><b>The map will be available<br/>closer to the show</b></div></div>`;
  if (search) return html`<div class="nx-mapv">
    <div class="nx-h"><button class="nx-back" onClick=${() => setSearch(false)}>←</button><b style="flex:1;margin-left:8px">Locate exhibitor</b></div>
    <label class="nx-search big"><${Ic} n="pin" s=${14} /><input autofocus placeholder="Exhibitor, stand or area" value=${q} onInput=${(e) => setQ(e.target.value)} />${q && html`<button class="nx-clear" onClick=${() => setQ('')}>×</button>`}</label>
    <small class="nx-count">${hits.length} result(s)</small>
    <div class="nx-loc-list">${hits.map((x) => html`<button onClick=${() => pick(x)}><span>${x.name}</span><small>${x.code === 'Theatre' || x.code === 'Lounge' || x.code === 'Info' ? 'Area' : `Stand ${x.code}`}</small></button>`)}</div></div>`;
  return html`<div class="nx-mapv">
    <div class="nx-h"><b>Map</b><button class="nx-avatar" onClick=${openMe}><${Ic} n="user" /></button></div>
    ${!sel && html`<div class="nx-of-banner small"><span>Plan your route<br/>round the hall.</span><b>${EVENT.hall}<small>${EVENT.venue}</small></b></div>`}
    <label class="nx-search big" onClick=${() => setSearch(true)}><${Ic} n="pin" s=${14} /><span class=${sel ? '' : 'ph'}>${sel ? sel.name : 'Locate exhibitor'}</span>${sel && html`<button class="nx-clear" onClick=${(e) => { e.stopPropagation(); setSel(null); setQ(''); }}>×</button>`}</label>
    <div class="nx-fp-wrap ${sel ? 'zoom' : ''}"><${FloorPlan} sel=${sel} pick=${pick} /></div>
    ${sel ? html`<div class="nx-white nx-map-sel"><div><b>${sel.name}</b><small>${sel.category ? `Stand ${sel.code} · ${sel.category}` : EVENT.hall}</small></div>
        <button class="nx-btn" onClick=${() => { close(); navigateTo(sel.id); }}>Guide me</button></div>`
      : html`<small class="nx-count">Tap a stand or search to locate an exhibitor.</small>
        <button class="nx-btn ghost" onClick=${() => { close(); store.set({ mapExpanded: true }); }}>Open the full venue map</button>`}
  </div>`;
}

// Offers: a sponsor banner, All / Saved, and coupon-style cards (Collect → saved, with steps to redeem).
const Logo = ({ o }) => html`<span class="nx-of-logo" style=${{ background: o.color }}>${o.booth.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>`;
function OffersTab({ s, openMe, close }) {
  const saved = s.offers || [];
  const [got, setGot] = useState(null); // the offer just collected: shows the done message
  const [seg, setSeg] = useState(saved.length && !s.offersSeen ? 'saved' : 'all');
  useEffect(() => { if (seg === 'saved') store.set({ offersSeen: true }); }, [seg]);
  const isSaved = (o) => saved.some((x) => x.id === o.id);
  const all = ALL_OFFERS();
  const Card = ({ o, done }) => html`<div class="nx-of ${done ? 'saved' : ''}">
    <div class="nx-of-top"><${Logo} o=${o} /><div><small>${o.booth}</small><b>${o.title}</b></div>${done && html`<span class="nx-of-tick">✓</span>`}</div>
    <div class="nx-of-cut"></div>
    <div class="nx-of-body"><p>${o.text}</p>
      ${done ? html`<b class="nx-of-steps-t">Steps to redeem</b>
        <ol class="nx-of-steps"><li>Go to stand ${o.code} <u>(${EVENT.hall})</u></li><li>Show this coupon to redeem the offer</li></ol>
        <div class="nx-of-stands"><span><${Ic} n="pin" s=${13} /> Stand(s)</span><i>${o.code}</i></div>`
        : html`<button class="nx-btn" onClick=${() => { saveOffer(o); setGot(o); }}>Collect a show offer</button>`}
    </div></div>`;
  return html`<div class="nx-offers">
    <div class="nx-h"><b>Offers</b><button class="nx-avatar" onClick=${openMe}><${Ic} n="user" /></button></div>
    ${got && html`<div class="nx-complete"><b>✓ Show offer collected</b><small>${got.booth} · ${got.title}</small><small>You can close the app now</small><button class="nx-btn nx-done" onClick=${close}>Close app</button></div>`}
    <div class="nx-of-banner"><span>Packaging that<br/>returns to nature.</span><b>Verdana Pack<small>Stand B03 · Sustainable packaging</small></b></div>
    <div class="nx-of-seg"><button class=${seg === 'all' ? 'on' : ''} onClick=${() => setSeg('all')}>All Offers (${all.length})</button><button class=${seg === 'saved' ? 'on' : ''} onClick=${() => setSeg('saved')}>Saved Offers (${saved.length})${saved.length && !s.offersSeen && seg !== 'saved' ? html`<i class="nx-dot"></i>` : null}</button></div>
    ${seg === 'all' ? all.filter((o) => !isSaved(o)).map((o) => html`<${Card} o=${o} />`)
      : saved.length ? [...saved].reverse().map((o) => html`<${Card} o=${o} done />`)
      : html`<div class="nx-empty">No saved offers yet. Tap <b>Collect</b> on an offer, or scan the offer QR at a stand.</div>`}
    <small class="nx-count">Sample offers from fictional exhibitors</small>
  </div>`;
}

function Home({ s, reg, atHome, openDocs, close, scanNow, startTab = 'explore' }) {
  const [tab, setTab] = useState(startTab);
  useEffect(() => setTab(startTab), [startTab]);
  const [list, setList] = useState('ex');
  const [q, setQ] = useState('');
  const [plan, setPlan] = useState(false);
  // Opening the event plan is a journey task. It is normally done on the laptop at home, but the
  // same plan lives here, so a visitor who skipped it can still tick it off from the show floor.
  useEffect(() => { if (plan && s.registration && completeStep('eventPlan')) toast('Journey: your event plan explored', 'success'); }, [plan]);
  const [sday, setSday] = useState('Day 1');
  const [recs, setRecs] = useState(null);
  const exs = ALL_EX(), sess = ALL_SESSIONS();
  const want = reg?.interests || [];
  const recEx = [...exs].sort((a, b) => (want.includes(b.category) ? 1 : 0) - (want.includes(a.category) ? 1 : 0)).slice(0, 3);
  const recSe = sess.filter((x) => x.chips?.some((c) => want.includes(c))).slice(0, 2);
  const match = (x) => !q || `${x.name || x.title} ${x.category || ''} ${(x.chips || []).join(' ')}`.toLowerCase().includes(q.toLowerCase());
  const guide = (x) => { if (store.get().phase === 'play' && x.hall) { close(); navigateTo(x.id); } else toast(`${x.name} · Stand ${x.code}, ${EVENT.hall}`, 'info', 2400); };
  const next = s.journey.entered ? 'Tap the scan button at a booth to collect brochures.' : !s.journey.badgeCollected ? 'On show day, scan this app at a badge kiosk to print your badge.' : 'Scan your printed badge at the welcome gate.';
  const docs = !!s.sessions?.[SESSION.id];
  const ExCard = ({ x, i }) => html`<div class="nx-ex">
    <div class="nx-ex-img" style=${{ background: `radial-gradient(120% 140% at 85% 20%, ${x.color}cc, transparent 60%), linear-gradient(135deg, ${x.color}55, ${x.color} 70%)` }}>${i === 0 && html`<span class="nx-feat-b"><${Ic} n="star" s=${10} /> Featured</span>`}<em>${x.name.split(' ')[0]}</em><small>${x.tagline || x.category || ''}</small></div>
    <div class="nx-ex-body">
      <div class="nx-ex-h"><span class="nx-ex-logo" style=${{ color: x.color }}>${x.name.split(' ')[0]}</span><b>${x.name}</b></div>
      <p>${x.text}</p>
      <div class="nx-tags">${(x.chips || []).slice(0, 2).map((c) => html`<span>#${c.toUpperCase()}</span>`)}</div>
      <div class="nx-ex-f"><span><${Ic} n="pin" s=${13} /> Stand(s)</span><span class="nx-stand">${x.code}</span><button onClick=${() => guide(x)}>${store.get().phase === 'play' && x.hall ? 'Guide me' : 'Details'}</button></div>
    </div></div>`;
  const SeCard = ({ x }) => html`<div class="nx-se"><span class="nx-se-t">${x.day} · ${x.time}<i>${x.type} · ${x.mins} min</i></span><b>${x.title}</b><small>${x.speaker}</small>${x.id === SESSION.id && docs && html`<button class="nx-btn sm" onClick=${openDocs}>Transcript & slides</button>`}</div>`;
  return html`<div class="nx-home ${tab === 'explore' && !plan && !recs ? 'nx-xbg' : ''}">
    <div class="nx-body">
      ${tab === 'explore' && recs && html`<${Recommendations} s=${s} from=${recs} back=${() => setRecs(null)} close=${close} openDocs=${openDocs} />`}
      ${tab === 'explore' && !plan && !recs && html`
        <div class="nx-h nx-xh"><b>Explore</b><button class="nx-avatar" title="My badge & collection" onClick=${() => setTab('collection')}><${Ic} n="user" /></button></div>
        ${list === 'ex' ? html`<div class="nx-bigtabs">${[['ex', 'people', 'Exhibitors'], ['se', 'talk', 'Sessions']].map(([k, n, l]) => html`<button class=${list === k ? 'on' : ''} onClick=${() => setList(k)}><span class="nx-seg-ic"><${Ic} n=${n} s=${15} /></span>${l}</button>`)}</div>`
          : html`<div class="nx-ftabs"><button class="nx-ft-arrow" onClick=${() => setList('ex')} aria-label="Exhibitors">‹</button><button onClick=${() => setList('ex')}>Exhibitors</button><button class="on"><span class="nx-seg-ic"><${Ic} n="talk" s=${13} /></span>Sessions</button><button onClick=${() => setTab('offers')}><span class="nx-seg-ic plain"><${Ic} n="tag" s=${13} /></span>Offers</button><button class="nx-ft-arrow" onClick=${() => setTab('offers')} aria-label="Offers">›</button></div>`}
        ${list === 'ex' && html`<div class="nx-plan"><b>Your personalised event plan <${Ic} n="info" s=${12} /></b><button class="nx-btn" onClick=${() => setPlan(true)}><${Ic} n="ext" s=${13} />View my plan</button><u>Learn how your event plan is generated</u></div>
        <div class="nx-next">${atHome ? 'You\'re all set.' : 'Next:'} ${next}</div>`}
        ${list === 'ex' && html`<label class="nx-search big"><${Ic} n="search" s=${14} /><input placeholder=${list === 'ex' ? 'Search for exhibitors or categories...' : 'Search sessions or topics...'} value=${q} onInput=${(e) => setQ(e.target.value)} /></label>`}
        ${list === 'ex' ? html`<small class="nx-count big"><b>All exhibitors</b> (${exs.filter(match).length})</small>${exs.filter(match).map((x, i) => html`<${ExCard} x=${x} i=${q ? 1 : i} />`)}`
          : html`<div class="nx-drow"><div class="nx-dates">${['Day 1', 'Day 2', 'Day 3'].map((d) => html`<button class=${sday === d ? 'on' : ''} onClick=${() => setSday(d)}>${DAY_LABEL[d]}</button>`)}<span class="nx-dmore">›</span></div><button class="nx-filter" onClick=${() => toast('Filters: topic, theatre, time (prototype)', 'info', 2000)} aria-label="Filter"><${Ic} n="filter" s=${13} /></button></div>
            ${sess.filter((x) => x.day === sday && match(x)).map((x, i) => html`<${SessionCard} key=${sessKey(x)} x=${x} s=${s} close=${close} openDocs=${openDocs} expand=${i === 0} onSimilar=${() => setRecs({ session: x })} />`)}`}`}
      ${tab === 'explore' && plan && html`
        <div class="nx-h"><button class="nx-back" onClick=${() => setPlan(false)}>‹</button><b>My event plan</b><span></span></div>
        <small class="nx-count">Picked from your registration answers${want.length ? `: ${want.join(', ')}` : ''}.</small>
        <small class="nx-count"><b>Exhibitors for you</b> (${recEx.length})</small>${recEx.map((x) => html`<${ExCard} x=${x} i=${1} />`)}
        <small class="nx-count"><b>Sessions for you</b> (${recSe.length || 1})</small>${(recSe.length ? recSe : sess.slice(0, 1)).map((x) => html`<${SeCard} x=${x} />`)}`}
      ${tab === 'map' && html`<${MapTab} s=${s} close=${close} openMe=${() => setTab('collection')} />`}
      ${tab === 'timeline' && html`<${TimelineTab} s=${s} openDocs=${openDocs} close=${close} />`}
      ${tab === 'collection' && html`<div class="nx-h"><button class="nx-back" onClick=${() => setTab('explore')}>‹</button><b>My collection</b><span></span></div>
        <div class="nx-me"><img src=${qrDataURL(badgePayload(reg?.badgeId), 3)} alt="" /><div><b>${reg?.firstName || 'Guest'} ${reg?.lastName || ''}</b><small>${[reg?.company, reg?.badgeId].filter(Boolean).join(' · ')}</small></div></div>
        <small class="nx-count"><b>Exhibitors scanned</b> (${s.collection.length})</small>
        ${s.collection.length ? s.collection.map((it) => { const b = BOOTHS.find((x) => x.id === it.boothId); return html`<button class="nx-place" onClick=${() => { close(); store.set({ openItem: it.id }); }}><span class="nx-col-ic" style=${{ background: b?.color }}>${b?.code}</span><span class="nx-col-t"><b>${it.title}</b><small>${b?.name}</small></span><i>Open ›</i></button>`; })
          : html`<div class="nx-empty">Nothing scanned yet. At a stand, press E and tap <b>Scan exhibitor QR</b>.</div>`}`}
      ${tab === 'offers' && html`<${OffersTab} s=${s} openMe=${() => setTab('collection')} close=${close} />`}
    </div>
    <nav class="nx-nav">${[['explore', 'compass', 'Explore'], ['map', 'map', 'Map'], ['timeline', 'route', 'Timeline'], ['offers', 'tag', 'Offers']].map(([k, n, l]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => { setTab(k); setPlan(false); }}><span><${Ic} n=${n} /></span>${l}</button>`)}
      <button class="nx-scanbtn" onClick=${scanNow} aria-label="Scan"><${Ic} n="scan" s=${17} /><small>Scan</small></button></nav>
  </div>`;
}

// Badge scan at the welcome gate, started when the visitor presses E at the reader.
// Conference docs: the transcript, the slide deck and key takeaways (sample content; no real
// speech-to-text or document service behind it).
function SessionDocs({ onBack }) {
  const [tab, setTab] = useState('transcript');
  const who = { host: 'Host', speaker: SESSION.speaker.replace(/\s*\(.*\)$/, ''), audience: 'Audience' };
  const lines = TRANSCRIPT.map(([t, w, text]) => ({ t, who: who[w], text }));
  const takeaways = SESSION.slides.slice(1).map((sl) => ({ title: sl.title, text: sl.points.join(' · ') }));
  const share = (what) => toast(`${what} saved to your RX Now library (prototype — nothing is sent)`, 'success', 3200);
  return html`<div class="app-pad session-docs">
    <button class="sd-back" onClick=${onBack}>‹ Home</button>
    <span class="sd-kicker">${SESSION.type} · ${SESSION.time} · ${SESSION.mins} min</span>
    <b class="app-title" style="margin:2px 0 2px">${SESSION.title}</b>
    <small class="dim">${SESSION.speaker}</small>
    <div class="sd-tabs">${[['transcript', 'Transcript'], ['slides', 'Slides'], ['takeaways', 'Takeaways']].map(([k, l]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${l}</button>`)}</div>
    <div class="sd-body">
      ${tab === 'transcript' && lines.map((l) => html`<div class="sd-line ${l.who === 'Audience' ? 'aud' : ''}"><span>${l.t}</span><p>${l.who !== 'Audience' && html`<b>${l.who}</b>`}${l.text}</p></div>`)}
      ${tab === 'slides' && SESSION.slides.map((sl, i) => html`<div class="sd-slide"><i>${i + 1}</i><div><b>${sl.title}</b><small>${sl.points.join(' · ')}</small></div></div>`)}
      ${tab === 'takeaways' && takeaways.map((k) => html`<div class="sd-take"><b>${k.title}</b><small>${k.text}</small></div>`)}
    </div>
    <small class="dim" style="display:block;margin:6px 0">Auto-generated transcript · sample content</small>
    <button class="btn btn-primary" style="width:100%" onClick=${() => share(tab === 'slides' ? 'Slide deck (PDF)' : tab === 'takeaways' ? 'Takeaways' : 'Transcript')}>Save ${tab === 'slides' ? 'slides PDF' : tab}</button>
  </div>`;
}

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
