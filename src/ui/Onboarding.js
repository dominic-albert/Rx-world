// Pre-event, at the visitor's office desk. Each stage is triggered by the visitor:
//   invite  → an email invitation; they open the registration site (powered by Mercury)
//   site    → camera moves onto the laptop; registration form (no mandatory fields) + badge
//   break   → laptop closed, camera pulls back to the office for a moment
//   days    → time passes until 3 days before the show, when the e-badge is issued
//   notify  → "your e-badge is ready"; they open RX Now and scan the e-badge to sign in
//   ready   → "a few days later…" — straight to the expo entrance on exhibition day
// Prototype only — details stay in this browser and are never sent anywhere.
import { useEffect, useState } from 'preact/hooks';
import { html } from './html.js';
import { store, useStore, completeStep, resetSession } from '../state/store.js';
import { BOOTHS, EVENT } from '../data/booths.js';
import { qrDataURL } from '../world/textures.js';
import { badgePayload, downloadBadge } from '../state/badges.js';
import { RxNowPhone } from './RxNowApp.js';

const CATEGORIES = [...new Set(BOOTHS.map((b) => b.category))];
const REASONS = ['Sourcing products or suppliers', 'Meeting existing partners', 'Market research & trends', 'Networking', 'Attending conference sessions'];
const COUNTRIES = ['United Kingdom', 'France', 'Germany', 'Italy', 'Netherlands', 'Spain', 'United Arab Emirates', 'United States', 'India', 'China', 'Japan', 'Brazil', 'Other'];
const STEPS = ['Role', 'Your details', 'Interests', 'Review', 'Badge'];
const blank = { firstName: '', lastName: '', email: '', company: '', jobTitle: '', country: '', interests: [], reason: '', updates: false };

export function Onboarding({ game }) {
  const s = useStore();
  const [returning] = useState(() => !!s.registration); // fixed at mount: true only for returning visitors
  const [step, setStep] = useState(returning ? 4 : 1);
  const [form, setForm] = useState(() => ({ ...blank, ...(s.registration || {}) }));
  const [scene, setScene] = useState(() => (!s.registration ? 'role' : !s.journey.appSignedIn ? 'notify' : 'ready'));
  const [phoneOpen, setPhoneOpen] = useState(false);
  const onScreen = scene === 'site';
  const leaving = scene === 'leaving';
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => { game.office.setShot('wide'); game.office.typing = false; }, []);
  // After closing the laptop, give the visitor a moment in the office before RX Now pings them.
  useEffect(() => {
    if (scene !== 'break') return;
    const t = setTimeout(() => setScene('days'), 2200);
    return () => clearTimeout(t);
  }, [scene]);
  // Days pass until the e-badge is issued, 3 days before the show.
  const [day, setDay] = useState(0);
  useEffect(() => {
    if (scene !== 'days') return;
    setDay(0);
    const tm = [1, 2, 3].map((d, i) => setTimeout(() => setDay(d), 600 + i * 700));
    tm.push(setTimeout(() => setScene('notify'), 4300));
    return () => tm.forEach(clearTimeout);
  }, [scene]);

  const openSite = () => {
    setScene('zooming');
    game.office.typing = true;
    game.office.setShot('screen', () => setScene('site'));
  };
  const closeLaptop = () => {
    setScene('break');
    game.office.typing = false;
    game.office.setShot('wide');
  };
  // Signed in → the days pass and the visitor appears at the expo entrance on show day.
  const closePhone = () => { setPhoneOpen(false); if (store.get().journey.appSignedIn) travel(); };

  const submit = () => {
    const f = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
    const reg = {
      ...f,
      firstName: f.firstName || 'Guest', lastName: f.lastName || (f.firstName ? '' : 'Visitor'),
      role: 'attendee',
      badgeId: s.registration?.badgeId || 'VIS-' + Math.floor(100000 + Math.random() * 900000),
      registeredAt: Date.now(),
    };
    store.set({ registration: reg });
    setForm({ ...blank, ...reg });
    completeStep('registered');
    setStep(4);
  };
  const next = () => (step === 3 ? submit() : setStep(step + 1));
  const travel = () => {
    setScene('leaving');
    game.office.typing = false;
    store.set({ timeskip: true });
  };

  // Skip: register as a guest, auto sign in to RX Now, and head straight out to the show.
  const skipAll = () => {
    const cur = store.get();
    const reg = cur.registration || { ...blank, firstName: 'Guest', lastName: 'Visitor', role: 'attendee', badgeId: 'VIS-' + Math.floor(100000 + Math.random() * 900000), registeredAt: Date.now(), skipped: true };
    store.set({ registration: reg, journey: { ...cur.journey, registered: true, appSignedIn: true } });
    setPhoneOpen(false);
    game.office.typing = false;
    travel();
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== 'Enter' || !onScreen) return;
      if (phoneOpen) return;
      if (step === 4) closeLaptop(); else if (step > 0) { e.preventDefault(); next(); }
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  });

  const field = (k, label, props = {}) => html`
    <label class="field"><span>${label}</span>
      <input value=${form[k]} onInput=${(e) => set(k, e.target.value)} ...${props} />
    </label>`;
  const select = (k, label, options, ph) => html`
    <label class="field"><span>${label}</span>
      <select value=${form[k]} onChange=${(e) => set(k, e.target.value)}>
        <option value="">${ph}</option>${options.map((o) => html`<option value=${o}>${o}</option>`)}
      </select>
    </label>`;

  return html`
    <div class="office-stage ${leaving ? 'leaving' : ''}">
      ${scene === 'role' && html`<${RolePicker} game=${game} onAttendee=${() => { game.audio.click?.(); setScene('invite'); }} />`}
      ${scene === 'invite' && html`<div class="office-card glass">
        <div class="oc-ic">✉️</div>
        <div class="oc-body"><small>New email · RX World Expo</small><b>Registration for ${EVENT.name} is now open</b><span>${EVENT.hall} · ${EVENT.dates}. Register to get your visitor badge.</span></div>
        <button class="btn btn-primary" onClick=${openSite}>Open registration site</button>
      </div>`}
      ${scene === 'break' && html`<div class="office-caption glass"><b>Registered ✓</b><span>Your e-badge will be issued 3 days before the show. Back to work for now…</span></div>`}
      ${scene === 'days' && html`<div class="office-caption glass days-caption"><b>${day < 3 ? 'Days pass…' : '3 days before the show'}</b>
        <div class="ts-days">${['Wed 14 Oct', 'Thu 15 Oct', 'Fri 16 Oct', 'Sat 17 Oct'].map((d, i) => html`<span class="${i < day ? 'past' : i === day ? 'now' : ''}">${d}</span>`)}</div>
        <span>${day < 3 ? 'Waiting for your e-badge' : 'Your e-badge is being issued'}</span></div>`}
      ${scene === 'notify' && !phoneOpen && html`<div class="office-card glass notif">
        <div class="oc-ic"><span class="rxnow-logo"><b>RX</b><i>now</i></span></div>
        <div class="oc-body"><small>Email · Sat 17 Oct · 3 days to go</small><b>Your e-badge for ${EVENT.name} is ready</b><span>Scan it with the RX Now app to sign in. On show day, scan the app at a badge kiosk to print your badge.</span></div>
        <button class="btn btn-primary" onClick=${() => setPhoneOpen(true)}>Scan e-badge in RX Now</button>
      </div>`}
      ${scene === 'ready' && !phoneOpen && html`<div class="office-card glass">
        <div class="oc-ic">📅</div>
        <div class="oc-body"><small>All set</small><b>You're registered and signed in to RX Now</b><span>${EVENT.name} · ${EVENT.hall} · ${EVENT.dates}</span></div>
        <button class="btn btn-primary" onClick=${travel}>Go to exhibition day →</button>
      </div>`}
      ${phoneOpen && html`<${RxNowPhone} atHome onClose=${closePhone} />`}
      ${!leaving && scene !== 'ready' && html`<button class="skip-reg" onClick=${skipAll} title="Register as a guest and go straight to exhibition day">Skip registration <span>→</span></button>`}
      ${onScreen && html`
      <div class="laptop-window">
        <div class="browser-bar"><i></i><i></i><i></i><span>register.rxworldexpo.example</span></div>
        <div class="onb">
          <div class="onb-head">
            <div class="intro-brand">RX<span>WORLD</span></div>
            <div class="dim" style="font-size:12px">${EVENT.name} · ${EVENT.hall} · ${EVENT.dates}</div>
          </div>
          <ol class="stepper">${STEPS.map((t, i) => html`<li class="${i < step ? 'done' : i === step ? 'current' : ''}"><i></i><span>${t}${i === 0 ? ': Attendee' : ''}</span></li>`)}</ol>

          <div class="onb-body" key=${step}>

            ${step === 1 && html`
              <h1>Your details</h1>
              <p class="muted">All fields are optional — what you enter is printed on your badge.</p>
              <div class="grid2">${field('firstName', 'First name', { autocomplete: 'given-name' })}${field('lastName', 'Last name', { autocomplete: 'family-name' })}</div>
              ${field('email', 'Work email', { type: 'email', autocomplete: 'email', placeholder: 'name@company.com' })}
              <div class="grid2">${field('company', 'Company', { autocomplete: 'organization' })}${field('jobTitle', 'Job title', { autocomplete: 'organization-title' })}</div>
              ${select('country', 'Country', COUNTRIES, 'Select country…')}`}

            ${step === 2 && html`
              <h1>What are you interested in?</h1>
              <p class="muted">Optional — we'll recommend matching exhibitors.</p>
              <div class="chips-lg">
                ${CATEGORIES.map((c) => {
                  const on = form.interests.includes(c);
                  return html`<button class="chip ${on ? 'on' : ''}" onClick=${() => setForm((f) => ({ ...f, interests: f.interests.includes(c) ? f.interests.filter((x) => x !== c) : [...f.interests, c] }))}>${on ? '✓ ' : ''}${c}</button>`;
                })}
              </div>
              <div style="margin-top:18px">${select('reason', 'Main reason for visiting', REASONS, 'Select a reason…')}</div>`}

            ${step === 3 && html`
              <h1>Review your registration</h1>
              <div class="review">
                <div><span>Role</span><b>Attendee</b></div>
                <div><span>Name</span><b>${`${form.firstName} ${form.lastName}`.trim() || '—'}</b></div>
                <div><span>Email</span><b>${form.email || '—'}</b></div>
                <div><span>Company</span><b>${[form.company, form.jobTitle].filter(Boolean).join(' · ') || '—'}</b></div>
                <div><span>Country</span><b>${form.country || '—'}</b></div>
                <div><span>Interests</span><b>${form.interests.join(', ') || '—'}</b></div>
                <div><span>Visiting for</span><b>${form.reason || '—'}</b></div>
              </div>
              <button class="link" onClick=${() => setStep(1)}>Edit details</button>
              <label class="check">
                <input type="checkbox" checked=${form.updates} onChange=${(e) => set('updates', e.target.checked)} />
                <span>Send me event updates and exhibitor news (optional).</span>
              </label>`}

            ${step === 4 && html`
              <div class="check-circle"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></div>
              <h1 style="text-align:center">${returning ? `Welcome back, ${form.firstName}` : 'Registration complete'}</h1>
              <p class="muted" style="text-align:center">${returning ? 'Your e-badge is below.' : 'Your e-badge will be emailed to you 3 days before the show (Sat 17 Oct). Scan it with the RX Now app, then collect your printed badge at a kiosk on show day.'}</p>
              <div class="badge-card big">
                <div class="strip"></div>
                <div style="flex:1;min-width:0">
                  <div class="badge-type" style="display:inline-block;margin-bottom:8px">VISITOR</div>
                  <b>${form.firstName} ${form.lastName}</b>
                  ${form.jobTitle && html`<small>${form.jobTitle}</small>`}
                  ${form.company && html`<small style="font-weight:700;color:#0b1f3a">${form.company}</small>`}
                  <small>${form.country ? form.country + ' · ' : ''}Badge ${s.registration?.badgeId}</small>
                </div>
                ${returning ? html`<img class="badge-qr" src=${qrDataURL(badgePayload(s.registration?.badgeId), 3)} alt="Badge QR" />` : html`<div class="badge-qr pending"><b>17 Oct</b><small>E-badge issued</small></div>`}
              </div>
              ${returning && html`<div class="badge-actions"><button class="btn btn-ghost btn-sm" onClick=${() => downloadBadge(s.registration)}>⤓ Download badge</button></div>`}`}
          </div>

          <div class="onb-foot">
            ${step > 0 && step < 4 && html`
              ${step > 1 ? html`<button class="btn btn-ghost" onClick=${() => setStep(step - 1)}>Back</button>` : html`<span class="dim" style="font-size:11px">Details stay in this browser and are not sent anywhere.</span>`}
              <button class="btn btn-primary" onClick=${next}>${step === 3 ? 'Complete registration' : 'Continue'}</button>`}
            ${step === 4 && html`
              <button class="btn btn-ghost btn-sm" onClick=${resetSession}>Start over</button>
              <button class="btn btn-primary" style="height:46px;padding:0 26px" onClick=${closeLaptop}>Done — close laptop</button>`}
          </div>
          <div class="powered"><span class="mercury-mark"></span>Powered by <b>Mercury</b></div>
        </div>
      </div>`}
    </div>`;
}

// Role selection — its own stage between the intro and registration.
function RolePicker({ game, onAttendee }) {
  return html`<div class="role-select" role="dialog" aria-modal="true" aria-labelledby="role-title">
    <div class="role-panel">
      <div class="intro-brand">RX<span>WORLD</span></div>
      <h1 id="role-title">How are you joining ${EVENT.name}?</h1>
      <p class="muted">Choose your role to begin. ${EVENT.hall} · ${EVENT.dates}</p>
              <div class="roles" role="list">
                <div class="role role-on" role="listitem" onClick=${onAttendee}>
                  <div class="role-stage">
                    <img class="role-art role-img" src="assets/ui/role-attendee.webp" alt="" draggable="false" />
                  </div>
                  <div class="role-body">
                    <b>Attendee</b>
                    <small>Explore the hall, meet exhibitors and collect brochures with the RX Now app.</small>
                    <button class="role-cta" onClick=${(e) => { e.stopPropagation(); onAttendee(); }} aria-label="Get started as an attendee">Get Started <span aria-hidden="true">→</span></button>
                  </div>
                </div>
                <div class="role role-locked" role="listitem">
                  <div class="role-stage">
                    <img class="role-art role-img" src="assets/ui/role-exhibitor.webp" alt="" draggable="false" />
                    
                  </div>
                  <div class="role-body">
                    <b>Exhibitor</b>
                    <small>Showcase your products, connect with attendees, and grow your business.</small>
                    <button class="role-cta off" disabled aria-disabled="true" aria-label="Exhibitor registration — coming soon" title="Exhibitor registration is coming soon">Coming Soon</button>
                  </div>
                </div>
              </div>
    </div>
  </div>`;
}
