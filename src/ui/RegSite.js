// The show's website on the visitor's laptop: home page → ticket selection → a three-step
// registration (About You · Enhancing Your Experience · Review · Payment for paid passes) →
// confirmation → personalised
// event plan. Modelled on RX event registration sites; one visual theme for every page.
// Prototype only — nothing is sent anywhere, details stay in this browser.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { html } from './html.js';
import { BOOTHS, EVENT, SESSION } from '../data/booths.js';
import { qrDataURL } from '../world/textures.js';
import { badgePayload } from '../state/badges.js';

// --- data ---------------------------------------------------------------------------------
const PRODUCTS = [...new Set(BOOTHS.map((b) => b.category))];
const SECTORS = ['Retail & e-commerce', 'Grocery & food service', 'Beauty & personal care', 'Logistics & 3PL', 'Manufacturing', 'Hospitality', 'Transport & mobility', 'Consultancy', 'Other'];
const HEARD = ['Email', 'Social media', 'Search engine', 'Colleague or word of mouth', 'Industry press', 'Previous visit'];
const CODES = ['+44', '+33', '+49', '+1', '+91', '+971', '+81', '+61', '+39', '+34'];
// Fictional companies for the company look-up.
const COMPANIES = [
  { name: 'Brightwater Retail Group', address: '14 Quayside Street, Dockside Quarter, United Kingdom' },
  { name: 'Copperline Logistics Ltd', address: 'Unit 4, Meadow Park Industrial Estate, United Kingdom' },
  { name: 'Halden & Rowe Foods', address: '22 Rue des Halles, Lyon, France' },
  { name: 'Silverleaf Cosmetics', address: 'Kanalstraße 8, Hamburg, Germany' },
  { name: 'Orbital Mobility', address: '300 Harbor Blvd, Suite 12, San Diego, United States' },
  { name: 'Kestrel Packaging Co.', address: 'Plot 9, Riverside Business Park, United Kingdom' },
  { name: 'Lantern Grocers', address: '7 Market Row, Old Town, United Kingdom' },
  { name: 'Aster Home & Living', address: 'Via Roma 41, Milan, Italy' },
];
const SAMPLE = {
  email: 'alex.morgan@brightwater.example', email2: 'alex.morgan@brightwater.example', firstName: 'Alex', lastName: 'Morgan', jobTitle: 'Head of Store Innovation',
  company: COMPANIES[0].name, companyAddress: COMPANIES[0].address, phoneCC: '+44', phone: '7700 900123',
};
// Ticket types: free visitor entry, and two paid passes (prices excl. VAT).
export const TICKETS = [
  { id: 'visitor', name: 'Visitor', price: 0, badge: 'TRADE VISITOR', blurb: 'Free entry to the exhibition on all three days.', perks: ['Exhibition floor, all 3 days', 'Free keynote in the Conference Theatre', 'RX Now app & Colleqt'] },
  { id: 'conference', name: 'Conference Pass', price: 149, badge: 'CONFERENCE DELEGATE', blurb: 'Everything in Visitor, plus every conference session.', perks: ['All 60+ conference sessions', 'Reserved theatre seating', 'Session recordings & slides'] },
  { id: 'vip', name: 'VIP Buyer Pass', price: 295, badge: 'VIP BUYER', blurb: 'For senior buyers: lounge access and hosted meetings.', perks: ['Everything in Conference Pass', 'VIP lounge & fast-track entry', 'Hosted meetings with exhibitors'] },
];
const VAT = 0.2;
const money = (n) => `£${n % 1 ? n.toFixed(2) : n}`;
export const ticketOf = (id) => TICKETS.find((t) => t.id === id) || TICKETS[0];
const PREF_KEYS = [['email', 'Email'], ['phone', 'Phone'], ['sms', 'SMS (Text)'], ['mail', 'Mail (Post)']];
const yesAll = () => ({ email: true, phone: true, sms: true, mail: true });
export const blankForm = {
  email: '', email2: '', firstName: '', lastName: '', jobTitle: '', company: '', companyAddress: '', phoneCC: '+44', phone: '', landlineCC: '+44', landline: '',
  prefsShow: yesAll(), prefsRx: yesAll(), shareOptOut: false,
  ticket: 'visitor', payMethod: 'card',
  website: '', linkedin: '', interests: [], sectors: [], heard: [], personalised: 'yes', terms: true, objective: '',
};
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const initials = (n) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const defaultObjective = (f) => `My goal at ${EVENT.name} is to discover new ${f.interests.length ? f.interests.map((x) => x.toLowerCase()).join(', ') : 'products and suppliers'} for ${f.company || 'my business'}, meet exhibitors face to face, and come away with practical ideas I can pilot with my team${f.sectors.length ? ` in ${f.sectors[0].toLowerCase()}` : ''}.`;

// Mandatory fields per step: [key, label, ok(form)]
const REQUIRED = {
  1: [
    ['email', 'Email Address', (f) => validEmail(f.email)],
    ['email2', 'Confirm Email Address', (f) => f.email2.trim() !== '' && f.email2.trim().toLowerCase() === f.email.trim().toLowerCase()],
    ['firstName', 'First Name', (f) => !!f.firstName.trim()],
    ['lastName', 'Last Name', (f) => !!f.lastName.trim()],
    ['jobTitle', 'Job Title', (f) => !!f.jobTitle.trim()],
    ['company', 'Company', (f) => !!f.company.trim()],
    ['phone', 'Mobile Phone', (f) => f.phone.replace(/\D/g, '').length >= 6],
  ],
  2: [
    ['interests', 'Product you are interested in', (f) => f.interests.length > 0],
    ['sectors', 'Sector or industry', (f) => f.sectors.length > 0],
    ['heard', 'Where did you hear about us', (f) => f.heard.length > 0],
    ['personalised', 'Personalised recommendations', (f) => !!f.personalised],
  ],
  3: [['terms', 'Terms & Conditions', (f) => f.terms]],
  4: [['payMethod', 'Payment method', (f) => !!f.payMethod]],
};

// --- shared chrome ------------------------------------------------------------------------
const Mark = ({ size = 34 }) => html`<svg class="nx-mark" width=${size} height=${size} viewBox="0 0 40 40" aria-hidden="true">
  <path d="M20 2 36 11v18L20 38 4 29V11z" fill="#ff3d6e"/><path d="M13 27V13l14 14V13" stroke="#fff" stroke-width="3.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
export const Logo = ({ small }) => html`<span class="nx-logo ${small ? 'sm' : ''}"><${Mark} size=${small ? 26 : 34} /><span><b>NEXORA</b><i>EXPO 2026</i></span></span>`;
const Cal = () => html`<svg viewBox="0 0 24 24" class="ic"><rect x="3" y="5" width="18" height="16" rx="2.5" fill="currentColor"/><path d="M3 10h18" stroke="#2b2b2b" stroke-width="1.6"/><path d="M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const Pin = () => html`<svg viewBox="0 0 24 24" class="ic"><path d="M12 22s7-7.1 7-12.2A7 7 0 0 0 5 9.8C5 14.9 12 22 12 22z" fill="currentColor"/><circle cx="12" cy="9.8" r="2.6" fill="#2b2b2b"/></svg>`;
const Chevron = () => html`<svg viewBox="0 0 24 24" class="ic chev"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>`;
export const AiIcon = () => html`<svg viewBox="0 0 24 24" class="ic spark"><path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z" fill="currentColor"/></svg>`;
const Sparkle = AiIcon;

function SiteHeader({ nav, go, registered }) {
  if (!nav) return html`<header class="rs-top slim"><div class="rs-wrap"><button class="rs-logo-btn" onClick=${() => go('home')}><${Logo} /></button>
    <div class="rs-when"><span><${Cal} />${EVENT.dates}</span><span><${Pin} />${EVENT.venue}</span></div></div></header>`;
  return html`<header class="rs-top"><div class="rs-wrap">
      <button class="rs-logo-btn" onClick=${() => go('home')}><${Logo} /></button>
      <div class="rs-when stacked"><span><${Cal} />${EVENT.dates}</span><span><${Pin} />${EVENT.venue}</span></div>
      <div class="rs-cta">${registered
        ? html`<button class="rs-pill ghost" onClick=${() => go('plan')}>My event plan</button><button class="rs-pill" onClick=${() => go('confirm')}>My registration</button>`
        : html`<button class="rs-pill" onClick=${() => go('tickets')}>Register now</button>`}</div>
    </div>
    <nav class="rs-nav">${['About Us', 'Visitor'].map((t) => html`<span>${t} <${Chevron} /></span>`)}<span>Conference</span><span>Travel</span><span>Media</span>${registered && html`<span class="on" onClick=${() => go('plan')}>My Event Plan</span>`}</nav>
  </header>`;
}
function SiteFooter() {
  return html`<footer class="rs-foot">
    <div class="rs-wrap rs-foot-a">
      <${Logo} small />
      <div class="rs-links"><span>Cookie Policy</span><span>Cookie Settings</span><span>Privacy Policy</span><span>Your Privacy Choices</span><span>Terms & Conditions of Use</span><span>Accessibility</span><span>Admission Policy</span></div>
      <span class="rs-help"><i>?</i>Contact Customer Services</span>
    </div>
    <div class="rs-foot-b"><div class="rs-wrap"><span class="rs-org"><b>RX</b><small>In the business of<br/>building businesses</small></span><small>Copyright © 2026 · Sample event site for the RX World Expo prototype</small><span></span></div></div>
  </footer>`;
}
function OrderSummary({ empty, ticket }) {
  if (empty) return html`<aside class="rs-card rs-order"><div class="rs-cart"><svg viewBox="0 0 24 24"><path d="M3 4h2l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="19.5" r="1.4" fill="currentColor"/><circle cx="17" cy="19.5" r="1.4" fill="currentColor"/></svg><small>Your basket is empty</small></div></aside>`;
  const t = ticketOf(ticket), vat = t.price * VAT;
  return html`<aside class="rs-card rs-order"><h3>Order Summary</h3><div class="rs-os-sec">BADGES</div>
    <div class="rs-os-row"><b>1x ${t.name}</b><span>${money(t.price)}</span></div>
    ${t.price > 0 && html`<div class="rs-os-row sub"><span>VAT (20%)</span><span>${money(vat)}</span></div>`}
    <div class="rs-os-row total"><b>Total</b><b>${money(t.price + vat)}</b></div></aside>`;
}
function Steps({ n, of, title }) {
  return html`<div class="rs-steps"><div class="rs-steps-t"><b>Step ${n} of ${of}</b><span>${title}</span></div>
    <div class="rs-bars" style=${{ gridTemplateColumns: `repeat(${of}, 1fr)` }}>${Array.from({ length: of }, (_, k) => k + 1).map((i) => html`<i class=${i < n ? 'done' : i === n ? 'cur' : ''}></i>`)}</div></div>`;
}

// --- form controls ------------------------------------------------------------------------
function Field({ label, opt, err, children, hint }) {
  return html`<label class="rs-field ${err ? 'err' : ''}"><span class="rs-label">${label}${opt && html` <em>(Optional)</em>`}</span>${children}${hint && html`<small class="rs-hint">${hint}</small>`}${err && html`<small class="rs-err">${err}</small>`}</label>`;
}
function MultiSelect({ options, value, onChange, placeholder, err }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off);
  }, [open]);
  const toggle = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return html`<div class="rs-ms ${open ? 'open' : ''} ${err ? 'err' : ''}" ref=${ref}>
    <div class="rs-ms-box" onClick=${() => setOpen(!open)}>
      ${value.length ? value.map((v) => html`<span class="rs-tag">${v}<button onClick=${(e) => { e.stopPropagation(); toggle(v); }} aria-label=${`Remove ${v}`}>×</button></span>`) : html`<span class="rs-ph">${placeholder}</span>`}
      <${Chevron} />
    </div>
    ${open && html`<div class="rs-ms-list">${options.map((o) => html`<button class=${value.includes(o) ? 'on' : ''} onClick=${() => toggle(o)}><i>${value.includes(o) ? '✓' : ''}</i>${o}</button>`)}</div>`}
  </div>`;
}
function CompanyPicker({ form, set, err }) {
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(!form.company);
  if (form.company && !editing) {
    return html`<div class="rs-co-card"><b>${form.company}</b><p>${form.companyAddress || 'Address not provided'}</p>
      <div class="rs-seg"><button class="on" onClick=${() => { setQ(form.company); setEditing(true); }}>Edit</button><button onClick=${() => { set({ company: '', companyAddress: '' }); setQ(''); setEditing(true); }}>Remove</button></div></div>`;
  }
  const hits = q.trim().length < 1 ? [] : COMPANIES.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5);
  const pick = (c) => { set({ company: c.name, companyAddress: c.address }); setEditing(false); };
  return html`<div class="rs-co ${err ? 'err' : ''}"><span class="rs-label">Company Name</span>
    <input class="rs-in" value=${q} placeholder="Start typing company name..." onInput=${(e) => setQ(e.target.value)} />
    ${q.trim() && html`<div class="rs-co-list">${hits.map((c) => html`<button onClick=${() => pick(c)}><b>${c.name}</b><small>${c.address}</small></button>`)}
      <button class="add" onClick=${() => pick({ name: q.trim(), address: '' })}>+ Use “${q.trim()}” as a new company</button></div>`}</div>`;
}
function Prefs({ title, body, value, onChange }) {
  const all = PREF_KEYS.every(([k]) => !value[k]);
  return html`<div class="rs-prefs-block"><h4>${title}</h4><p>${body}</p>
    <div class="rs-prefs">${PREF_KEYS.map(([k, l]) => html`<div class="rs-pref"><span>${l}</span><div class="rs-yn">
        <button class=${value[k] ? 'on' : ''} onClick=${() => onChange({ ...value, [k]: true })}>${value[k] ? '✓ ' : ''}Yes</button>
        <button class=${!value[k] ? 'on' : ''} onClick=${() => onChange({ ...value, [k]: false })}>${!value[k] ? '✓ ' : ''}No</button></div></div>`)}
      <div class="rs-pref end"><span></span><button class="rs-optout ${all ? 'on' : ''}" onClick=${() => onChange(all ? yesAll() : { email: false, phone: false, sms: false, mail: false })}>${all ? 'Opt back in to all' : 'Opt-out of all'}</button></div>
    </div></div>`;
}

// --- pages --------------------------------------------------------------------------------
// Home: a general introduction to the show (tickets only appear once you choose Register now).
function Home({ go }) {
  const sectors = [...new Set(BOOTHS.map((b) => b.category))];
  return html`<div class="rs-home">
    <section class="rs-hero">
      <div class="rs-hero-bg" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => html`<i style=${{ left: `${(i * 23) % 100}%`, top: `${(i * 41) % 90}%`, width: `${60 + (i % 4) * 40}px`, animationDelay: `${i * 0.4}s` }}></i>`)}</div>
      <div class="rs-wrap rs-hero-in">
        <div class="rs-hero-txt">
          <span class="rs-eyebrow">${EVENT.dates} · ${EVENT.venue}</span>
          <h1>Where the future of retail comes to life</h1>
          <p>${EVENT.name} brings together the brands, buyers and innovators shaping how we shop — three days of new products, live demos, big ideas and the connections that move business forward.</p>
          <div class="rs-row"><span class="rs-hero-note">${EVENT.hall} · Doors open 10:00</span></div>
        </div>
        <div class="rs-hero-art"><div class="rs-hero-ring"></div><img src="assets/ui/role-attendee.webp" alt="" draggable="false" /></div>
      </div>
    </section>
    <div class="rs-wrap rs-facts">${[['3', 'days of business'], [String(BOOTHS.length * 40) + '+', 'exhibiting brands'], ['20,000+', 'trade visitors'], ['60+', 'conference sessions']].map(([n, l]) => html`<div><b>${n}</b><small>${l}</small></div>`)}</div>
    <section class="rs-wrap rs-about">
      <div><span class="rs-eyebrow dark">About the show</span><h2>One hall. The whole retail value chain.</h2>
        <p>From smart shelves and warehouse robots to compostable packaging, clean beauty, artisan food and electric fleets, ${EVENT.name.replace(' 2026', '')} is where retailers and suppliers meet to discover what's next. Walk the show floor, collect brochures with Colleqt in the RX Now app, and join keynotes and panels in the Conference Theatre.</p></div>
      <div class="rs-sectors">${sectors.map((c) => { const b = BOOTHS.find((x) => x.category === c); return html`<div><i style=${{ background: b.color }}></i><b>${c}</b><small>${b.name} and more</small></div>`; })}</div>
    </section>
    <section class="rs-wrap rs-whyvisit">${[['Discover', 'Hundreds of product launches and live demos across six sectors.'], ['Connect', 'Meet suppliers face to face and book meetings through RX Now.'], ['Learn', 'Keynotes, panels and case studies in the Conference Theatre.']].map(([t, d], i) => html`<div><span>0${i + 1}</span><b>${t}</b><p>${d}</p></div>`)}</section>
    <div class="rs-venue"><div class="rs-wrap"><h2>Venue & Travel Guide</h2><p>We're looking forward to welcoming you to ${EVENT.venue}. Here you'll find the essentials: how to get there, opening times, and helpful travel and accommodation details.</p><button class="rs-pill">Travel guide</button></div></div>
  </div>`;
}
function Tickets({ go, form, set }) {
  return html`<div class="rs-wrap rs-cols">
    <div class="rs-card rs-main">
      <h2 class="rs-show">${EVENT.name.toUpperCase()}</h2><b class="rs-sub">Trade Visitor Registration</b>
      ${TICKETS.map((t) => html`<div class="rs-ticket ${t.price ? 'paid' : ''}"><div><b>${t.name}${t.id === 'vip' && html` <em class="rs-flag">Limited</em>`}</b><span class="rs-price">${t.price ? html`${money(t.price)} <small>+ VAT</small>` : 'Free'}</span>
          <p>${t.blurb}</p><ul>${t.perks.map((p) => html`<li>${p}</li>`)}</ul>${t.id === 'visitor' && html`<p class="rs-muted sm">Individuals below the age of 18 are not permitted in the show.</p>`}</div>
        <button class="rs-btn" onClick=${() => { set({ ticket: t.id }); go('step1'); }}>${t.price ? 'Buy' : 'Register'}</button></div>`)}
      <hr /><p class="rs-note">Please note prices displayed here are excluding tax</p>
    </div>
    <${OrderSummary} empty />
  </div>`;
}
function Step1({ form, set, errs, fill }) {
  const e = (k) => errs[k];
  const inp = (k, props = {}) => html`<input class=${'rs-in' + (form[k] ? ' filled' : '')} value=${form[k]} onInput=${(ev) => set({ [k]: ev.target.value })} ...${props} />`;
  return html`
    <h1 class="rs-h1">About You</h1><p class="rs-lead">Please provide your email address so we can keep you updated with essential registration and event information.</p>
    <button class="rs-fill" onClick=${fill}>Prototype: fill in sample details</button>
    <${Field} label="Email Address" err=${e('email')}>${inp('email', { type: 'email', autocomplete: 'off' })}</${Field}>
    <${Field} label="Confirm Email Address" err=${e('email2')}>${inp('email2', { type: 'email', autocomplete: 'off' })}</${Field}>
    <h3 class="rs-h3">Badge Details</h3><p class="rs-lead sm">Let us know how you would like your name and job title displayed on your event badge. Exhibitors will be able to scan your badge to connect with you.</p>
    <${Field} label="First Name" err=${e('firstName')}>${inp('firstName')}</${Field}>
    <${Field} label="Last Name" err=${e('lastName')}>${inp('lastName')}</${Field}>
    <${Field} label="Job Title" err=${e('jobTitle')}>${inp('jobTitle')}</${Field}>
    <div class="rs-field ${e('company') ? 'err' : ''}"><span class="rs-label">Company</span><div class="rs-co-wrap"><${CompanyPicker} form=${form} set=${set} err=${e('company')} /></div>${e('company') && html`<small class="rs-err">${e('company')}</small>`}</div>
    <h3 class="rs-h3">Contact Details</h3>
    <${Field} label="Mobile Phone" err=${e('phone')}><div class="rs-tel"><select value=${form.phoneCC} onChange=${(ev) => set({ phoneCC: ev.target.value })}>${CODES.map((c) => html`<option>${c}</option>`)}</select>${inp('phone', { inputmode: 'tel' })}</div></${Field}>
    <${Field} label="Company Landline" opt><div class="rs-tel"><select value=${form.landlineCC} onChange=${(ev) => set({ landlineCC: ev.target.value })}>${CODES.map((c) => html`<option>${c}</option>`)}</select>${inp('landline', { inputmode: 'tel' })}</div></${Field}>
    <${Prefs} title=${EVENT.name.toUpperCase()} body=${html`<b>${EVENT.name}</b> sends communications leading up to the event with important information and updates, including related events and services to support your event experience. If you <b>do not wish</b> to receive such information, please update your preferences below.`} value=${form.prefsShow} onChange=${(v) => set({ prefsShow: v })} />
    <${Prefs} title="RX (organiser)" body=${html`<b>RX</b> would like to keep you informed about related events and services. If you <b>do not wish</b> to receive such information, please update your preferences below.`} value=${form.prefsRx} onChange=${(v) => set({ prefsRx: v })} />
    <label class="rs-consent"><input type="checkbox" checked=${form.shareOptOut} onChange=${(ev) => set({ shareOptOut: ev.target.checked })} />
      <span><u>RX</u> may share your registration details entered above (including telephone and email address, as applicable) with ${EVENT.name} <u>exhibitors</u>, <u>sponsors</u>, <u>media partners</u> and <u>participating trade associations</u> as well as other <u>RX events</u> who may contact you with information on similar products, services and other events. If you do not want your details to be shared, please tick the box above. You can <u>withdraw your consent</u> at any time.</span></label>`;
}
function Step2({ form, set, errs, fill }) {
  return html`
    <h1 class="rs-h1">Enhancing Your Experience</h1><p class="rs-lead">Your answers help us connect you with relevant exhibitors, sponsors, and opportunities, and generate insights that enhance the event experience for all participants.</p>
    <button class="rs-fill" onClick=${fill}>Prototype: fill in sample answers</button>
    <h3 class="rs-h3">Company Details</h3>
    <${Field} label="Website" opt><input class="rs-in" value=${form.website} onInput=${(e) => set({ website: e.target.value })} /></${Field}>
    <h3 class="rs-h3">More About You</h3>
    <${Field} label="LinkedIn URL" opt><input class="rs-in" value=${form.linkedin} placeholder="https://www.linkedin.com/in/username/" onInput=${(e) => set({ linkedin: e.target.value })} /></${Field}>
    <div class="rs-field ${errs.interests ? 'err' : ''}"><span class="rs-label">Product you are interested in <em>(Select at least 1)</em> <i class="rs-q" title="Used to recommend exhibitors">?</i></span>
      <${MultiSelect} options=${PRODUCTS} value=${form.interests} onChange=${(v) => set({ interests: v })} placeholder="Select products…" err=${errs.interests} />${errs.interests && html`<small class="rs-err">${errs.interests}</small>`}</div>
    <div class="rs-field ${errs.sectors ? 'err' : ''}"><span class="rs-label">Which sector or industry do you represent? <em>(Select at least 1)</em> <i class="rs-q" title="Used to tailor sessions and exhibitors">?</i></span>
      <${MultiSelect} options=${SECTORS} value=${form.sectors} onChange=${(v) => set({ sectors: v })} placeholder="Select sectors…" err=${errs.sectors} />${errs.sectors && html`<small class="rs-err">${errs.sectors}</small>`}</div>
    <div class="rs-field ${errs.heard ? 'err' : ''}"><span class="rs-label">Where did you hear about us? <em>(Select at least 1)</em></span>
      <div class="rs-list">${HEARD.map((h) => html`<label><input type="checkbox" checked=${form.heard.includes(h)} onChange=${() => set({ heard: form.heard.includes(h) ? form.heard.filter((x) => x !== h) : [...form.heard, h] })} /><span>${h}</span></label>`)}</div>${errs.heard && html`<small class="rs-err">${errs.heard}</small>`}</div>
    <div class="rs-field"><span class="rs-label">Do you wish to receive personalised recommendations?</span>
      <small class="rs-hint top">Your answers to the above questions will also be used to provide you with <u><b>tailored recommendations</b></u>. These recommendations make it easier for you to find the most relevant products new to the market and exhibitors to connect with, helping you optimise your time at the event.</small>
      <div class="rs-list radio">${[['yes', 'Yes (best experience)'], ['no', 'No, I wish to receive only generic recommendations not personalised to me']].map(([v, l]) => html`<label><input type="radio" name="pers" checked=${form.personalised === v} onChange=${() => set({ personalised: v })} /><span>${l}</span></label>`)}</div></div>`;
}
function Step3({ form, set, errs, goStep }) {
  const row = (label, text, step) => html`<div class="rs-rv"><span>${label}</span><p>${text}</p><button onClick=${() => goStep(step)}>Edit</button></div>`;
  return html`
    <h1 class="rs-h1">Review</h1>
    <div class="rs-review">
      ${row('Ticket', `${ticketOf(form.ticket).name} · ${ticketOf(form.ticket).price ? money(ticketOf(form.ticket).price) + ' + VAT' : 'Free'}`, 'tickets')}
      ${row('About You', [`${form.firstName} ${form.lastName}`.trim(), form.email, form.jobTitle].filter(Boolean).join(', '), 1)}
      ${row('Company', [form.company, form.companyAddress].filter(Boolean).join(', '), 1)}
      ${row('Objectives', [...form.interests, ...form.sectors].join(' - '), 2)}
    </div>
    <h3 class="rs-h3 sm">Terms & Conditions</h3>
    <label class="rs-terms ${errs.terms ? 'err' : ''}"><input type="checkbox" checked=${form.terms} onChange=${(e) => set({ terms: e.target.checked })} />
      <span>I acknowledge and agree that registration and/or participation in the event and/or any additional purchases made as part of this order are governed by the <u><b>Terms and Conditions</b></u> and confirm that I have read and agree, on behalf of myself and any individuals whom I have registered, to be bound by the Terms & Conditions.</span></label>
    ${errs.terms && html`<small class="rs-err">${errs.terms}</small>`}
    <p class="rs-legal">By scanning a Colleqt QR code or badge, collecting an offer, or allowing your badge or event credentials to be scanned (collectively, "Scan") by <u><b>exhibitors</b></u>, <u><b>sponsors</b></u> or other participants (collectively, "Participants"), or by RX on behalf of itself or other Participants, you agree to your registration details (including your name, job title, company, contact information and, where provided, event interests and purchasing authority) and relevant event interactions (such as visits or engagement activity) being shared with those Participants. They may use this information to better understand your interests, enhance engagement, obtain insights, analytics and reporting, and create more meaningful interactions before, during and after the event. They may also contact you about their products or services in line with their own privacy policies. Such Participants may be located outside your country.<br/>If you do not wish to share your details with such Participants, do not Scan.</p>`;
}

function Payment({ form, set, paying }) {
  const t = ticketOf(form.ticket), total = t.price * (1 + VAT);
  return html`
    <h1 class="rs-h1">Payment</h1><p class="rs-lead">Choose how you'd like to pay for your ${t.name}. Your badge is issued once payment is confirmed.</p>
    <div class="rs-list radio pay">${[['card', 'Credit / debit card', 'Visa · Mastercard · Amex'], ['invoice', 'Pay by invoice', 'Company invoice, payable within 14 days']].map(([v, l, sub]) => html`
      <label><input type="radio" name="pay" checked=${form.payMethod === v} onChange=${() => set({ payMethod: v })} /><span><b>${l}</b><small>${sub}</small></span></label>`)}</div>
    ${form.payMethod === 'card' ? html`<div class="rs-demo-card"><div class="rs-cc"><span>DEMO CARD</span><b>•••• •••• •••• 4242</b><small>${(form.firstName + ' ' + form.lastName).trim().toUpperCase() || 'CARD HOLDER'} · 12/29</small></div>
        <p>Prototype checkout: no card details are entered and no payment is taken. A demo card is used so you can see the flow.</p></div>`
      : html`<div class="rs-demo-card"><p>An invoice for <b>${money(total)}</b> will be sent to ${form.email || 'your email'} for ${form.company || 'your company'} (prototype — nothing is sent).</p></div>`}
    <div class="rs-paytotal"><span>Total to pay</span><b>${money(total)}</b></div>
    ${paying && html`<div class="rs-paying"><i></i>Processing payment…</div>`}`;
}

// The e-badge, issued 3 days before the show (opened from the "your e-badge is ready" email).
// The RX Now app signs in by scanning this QR straight off the screen.
function EBadge({ form, badgeId, go }) {
  const t = ticketOf(form.ticket);
  return html`<div class="rs-wrap rs-ebadge">
    <div class="rs-eb-left">
      <div class="rs-ok"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>YOUR E-BADGE IS READY</div>
      <h2>Sign in to RX Now with your e-badge</h2>
      <ol class="rs-eb-steps">
        <li><b>Open the RX Now app</b> on your phone.</li>
        <li><b>Scan this QR code</b> with the app's camera — this links your badge and signs you in.</li>
        <li><b>On show day</b>, scan the app at a badge kiosk inside the doors to print your badge.</li>
      </ol>
      <div class="rs-row"><button class="rs-out" onClick=${() => go('confirm')}>View my registration</button><button class="rs-a" onClick=${() => go('plan')}>My event plan</button></div>
    </div>
    <div class="rs-eb-card">
      <div class="rs-eb-top"><${Logo} small /><span>${t.badge}</span></div>
      <div class="rs-eb-body"><b>${form.firstName} ${form.lastName}</b><small>${form.jobTitle}</small><small class="co">${form.company}</small>
        <div class="rs-eb-qr"><img src=${qrDataURL(badgePayload(badgeId), 5)} alt="E-badge QR code" /><i class="rs-eb-scan"></i></div>
        <small class="id">${badgeId} · ${EVENT.dates}</small></div>
    </div>
  </div>`;
}

function Countdown() {
  // In the story it is Wed 14 Oct 2026, 10:09; e-badges are issued Sat 17 Oct, 09:00.
  const start = useMemo(() => Date.now(), []);
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(iv); }, []);
  const left = Math.max(0, (2 * 86400 + 22 * 3600 + 51 * 60) - Math.floor((Date.now() - start) / 1000));
  const d = Math.floor(left / 86400), h = Math.floor((left % 86400) / 3600), m = Math.floor((left % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return html`<div class="rs-count"><small>Badge download ready in...</small>
    <div class="rs-cd">${[[pad(d), 'DAYS'], [pad(h), 'HOURS'], [pad(m), 'MINUTES']].map(([n, l], i) => html`${i > 0 && html`<i>:</i>`}<div><b>${n}</b><span>${l}</span></div>`)}</div>
    <small>You will receive an email notification when your badge is ready!</small></div>`;
}
function BoothLogo({ b, size = 'md' }) {
  return html`<span class="rs-blogo ${size}" style=${{ background: b.color }}><b>${initials(b.name)}</b><small>${b.code}</small></span>`;
}
function Confirm({ form, go, celebrate, badgeReady, badgeId }) {
  const [slide, setSlide] = useState(0);
  const [note, setNote] = useState('');
  const pages = Math.ceil(BOOTHS.length / 3);
  const t = ticketOf(form.ticket);
  return html`<div class="rs-confirm">
    ${celebrate && html`<div class="rs-confetti" aria-hidden="true">${Array.from({ length: 70 }, (_, i) => html`<i style=${{ left: `${(i * 37) % 100}%`, background: ['#ff3d6e', '#ffc94d', '#2f6bff', '#1fa463', '#c79bff'][i % 5], animationDelay: `${(i % 14) * 0.07}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s`, transform: `rotate(${i * 47}deg)` }}></i>`)}</div>`}
    ${celebrate && html`<div class="rs-wrap"><div class="rs-yay"><span class="rs-yay-ic">🎉</span><div><b>You're in, ${form.firstName || 'there'}! See you at ${EVENT.name}.</b><small>${t.price ? `Payment received for your ${t.name}. ` : ''}Next step: see your personalised recommendations, made from your answers.</small></div><button class="rs-pink" onClick=${() => go('plan')}><${Sparkle} />See my recommendations</button></div></div>`}
    <div class="rs-wrap rs-cf-top">
      <div class="rs-cf-left">
        <div class="rs-ok"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>REGISTRATION COMPLETE</div>
        <h2>${EVENT.full}</h2>
        <p>A confirmation email has been sent to ${form.email || 'your email address'}</p>
        <div class="rs-cf-btns"><button class="rs-out" onClick=${() => setNote('Added to your calendar: ' + EVENT.dates + ' (prototype)')}><${Cal} />Add to Calendar</button>
          <button class="rs-out" onClick=${() => go('plan')}><${Sparkle} />Show Objectives</button></div>
        ${note && html`<small class="rs-inline-note">✓ ${note}</small>`}
        <p class="rs-fine">Your registration, entry, participation in, and any additional purchases made in connection with, the Event are subject to the <u>Attendee Terms and Conditions</u>, including the terms of Management's <u>Privacy Policy</u>.</p>
      </div>
      ${badgeReady ? html`<div class="rs-count ready"><small>Your e-badge is ready</small>
        <b class="rs-ready-t">Scan it with RX Now</b>
        <div class="rs-count-qr"><img src=${qrDataURL(badgePayload(badgeId), 4)} alt="E-badge QR code" /><i class="rs-eb-scan"></i></div>
        <small class="id">${badgeId}</small>
        <small>Open the RX Now app and point the camera at this code to sign in.</small></div>` : html`<${Countdown} />`}
    </div>
    <div class="rs-wrap"><div class="rs-badge-band"><small>My Badge</small><span>${t.badge}</span><h3>${t.name}${form.jobTitle ? ' - ' + form.jobTitle : ''}</h3><p>Check what your badge gives access to and upgrade to get the most out of your event.</p><i></i></div></div>
    <div class="rs-wrap"><div class="rs-personal">
      <div class="rs-pers-art"><div class="rs-mini-list"><b>Recommended for You</b>${[0, 1, 2].map((i) => html`<span><i style=${{ background: BOOTHS[i].color }}></i><em></em></span>`)}</div><img src="assets/ui/role-attendee.webp" alt="" draggable="false" /></div>
      <div><h2>Let's personalise your event</h2><h4>Join 1,000+ attendees discovering their perfect event matches</h4>
        <p>Explore exhibitors and sessions matched to your interests, discover new opportunities, and enjoy a personalised event experience without endless searching.</p>
        <div class="rs-row"><button class="rs-pink" onClick=${() => go('plan')}><${Sparkle} />See my recommendations</button><button class="rs-a" onClick=${() => setNote('Recommendations use the products, sectors and objective from your registration.')}>ⓘ Learn how it works</button></div></div>
    </div></div>
    <section class="rs-grey">
      <h3>Who's exhibiting?</h3><small>Here's some exhibitors we think you will like…</small>
      <div class="rs-carousel"><button class="rs-arr" disabled=${slide === 0} onClick=${() => setSlide(slide - 1)}>‹</button>
        <div class="rs-cards">${BOOTHS.slice(slide * 3, slide * 3 + 3).map((b) => html`<div class="rs-ex"><${BoothLogo} b=${b} size="lg" /><b>${b.name}</b><p>${b.about.slice(0, 92)}…</p><small>${b.category}, ${b.products.map((p) => p.name).join(', ')}</small></div>`)}</div>
        <button class="rs-arr" disabled=${slide >= pages - 1} onClick=${() => setSlide(slide + 1)}>›</button></div>
      <div class="rs-dots">${Array.from({ length: pages }, (_, i) => html`<i class=${i === slide ? 'on' : ''}></i>`)}</div>
      <h3 style="margin-top:34px">When and where?</h3>
      <div class="rs-when-card"><b>Show Dates</b>${EVENT.days.map(([d, t]) => html`<div><b>${d}</b><span>${t}</span></div>`)}
        <b style="margin-top:18px">Show Location</b><div><b>${EVENT.venue} · ${EVENT.hall}</b><span>${EVENT.address}</span></div></div>
    </section>
  </div>`;
}

// --- recommendations ----------------------------------------------------------------------
// Logos for the recommendation cards, drawn here as SVG (fictional brands, nothing licensed): each
// exhibitor's own mark in its brand colour with its name, and for sessions the host's logo — the
// exhibitor presenting it, or the show's own conference mark.
function LogoMark({ mark, color, label }) {
  const c = color;
  switch (mark) {
    case 'circle': return html`<circle r="12" fill="none" stroke=${c} stroke-width="3.4"/><circle r="4.8" fill=${c}/>`;
    case 'hex': return html`<polygon points="0,-14 12.1,-7 12.1,7 0,14 -12.1,7 -12.1,-7" fill=${c}/><rect x="-2" y="-7" width="4" height="14" fill="rgba(255,255,255,.88)"/>`;
    case 'leaf': return html`<ellipse rx="7" ry="13.5" fill=${c} transform="rotate(45)"/><path d="M-8 8 8 -8" stroke="rgba(255,255,255,.8)" stroke-width="1.6"/>`;
    case 'drop': return html`<path d="M0-14C12 0 10 14 0 14S-12 0 0-14z" fill=${c}/>`;
    case 'sun': return html`<circle r="6.5" fill=${c}/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return html`<rect x=${Math.cos(a) * 11 - 2} y=${Math.sin(a) * 11 - 2} width="4" height="4" rx="1" fill=${c}/>`; })}`;
    case 'triangle': return html`<polygon points="0,-13 13,10 -13,10" fill=${c}/>`;
    case 'nexora': return html`<polygon points="0,-14 11.5,-7.5 11.5,6.5 0,13.5 -11.5,6.5 -11.5,-7.5" fill="#ff3d6e"/><path d="M-5 5V-5L5 5V-5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
    default: return html`<rect x="-14" y="-14" width="28" height="28" rx="7" fill=${c}/><text y="5" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${label}</text>`;
  }
}
function LogoPic({ mark, color, name, tag, sub }) {
  const long = name.length > 17;
  return html`<span class="rs-pic logo" style=${{ '--pc': color }}><svg viewBox="0 0 120 88" aria-hidden="true">
    <rect width="120" height="88" fill="#fff"/><rect width="120" height="3" fill=${color}/>
    <g transform="translate(60 32)"><${LogoMark} mark=${mark} color=${color} label=${initials(name)} /></g>
    <text x="60" y="61" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1f2430" textLength=${long ? 104 : undefined} lengthAdjust="spacingAndGlyphs">${name}</text>
    ${sub && html`<text x="60" y="71" text-anchor="middle" font-size="6.5" font-weight="700" letter-spacing=".8" fill="#8a909c">${sub}</text>`}
  </svg><i>${tag}</i></span>`;
}
const ExPic = ({ e }) => html`<${LogoPic} mark=${e.mark} color=${e.color} name=${e.name} tag=${e.code} />`;
function SePic({ s, exhibitors }) {
  const host = exhibitors.find((e) => s.speaker?.includes(e.name));
  return host
    ? html`<${LogoPic} mark=${host.mark} color=${host.color} name=${host.name} tag=${s.time} sub="PRESENTS" />`
    : html`<${LogoPic} mark="nexora" color="#ff3d6e" name="Nexora Expo" tag=${s.time} sub=${(s.type || 'Session').toUpperCase() + ' · STAGE'} />`;
}
// Three more fictional exhibitors so the list reaches ten (the hall itself has seven stands).
export const MORE_EX = [
  { id: 'x1', code: 'B14', name: 'Northfield Fresh', category: 'Grocery & Fresh', color: '#1fa463', chips: ['Grocery & Fresh', 'Chilled logistics', 'Own-label ranges'], text: 'A grower-owned supplier of chilled produce and prepared ranges for grocers and food service, with a chilled network covering the whole country. On the stand: own-label development, shelf-life trials and a live packing demo.' },
  { id: 'x2', code: 'C06', name: 'Kestrel Packaging Co.', category: 'Packaging & Sustainability', color: '#8a6bd6', chips: ['Packaging & Sustainability', 'Compostable film', 'Recycled board'], text: 'Compostable films, recycled board and refill systems for retail brands moving away from single-use plastic. Bring a pack and the team will cost a like-for-like swap on the stand.' },
  { id: 'x4', code: 'C19', name: 'Silverleaf Beauty Lab', category: 'Beauty & Personal Care', color: '#c2548c', chips: ['Beauty & Personal Care', 'Refill formats', 'Clean formulation'], text: 'Clean-formulation skincare and haircare made for refill: concentrates, solid bars and returnable bottles, with the regulatory evidence pack buyers ask for. Sampling bar on the stand all three days.' },
  { id: 'x3', code: 'D02', name: 'Orbital Fleet Services', category: 'Transport & Mobility', color: '#2a7fb8', chips: ['Transport & Mobility', 'Electric vans', 'Route planning'], text: 'Electric last-mile fleets, depot charging and route planning for retailers and 3PLs. Two demo vehicles are parked beside the stand for the full three days.' },
];
const SESSION_COLORS = ['#0b1f3a', '#2f6bff', '#1f6f3a', '#8a3fa0', '#b5531f', '#1b6b7a', '#5a3fb0', '#8a1f4a', '#355e3b', '#2b2b2b'];
// The conference programme: the keynote the player can actually sit in on, plus nine more.
export const MORE_SESSIONS = [
  { time: '10:30', day: 'Day 1', type: 'Panel', mins: 45, title: 'Shelf to screen: making omnichannel pay', speaker: 'Panel of retail operations leads (sample speakers)', chips: ['Retail Technology', 'Omnichannel'], text: 'Four operators on what actually moved margin after unifying stock across stores and online — and what they stopped doing.' },
  { time: '11:15', day: 'Day 1', type: 'Case study', mins: 30, title: 'Cutting packaging weight by a third in one season', speaker: 'Head of Packaging, Kestrel Packaging Co. (sample speaker)', chips: ['Packaging & Sustainability', 'Cost to serve'], text: 'A step-by-step account of a pack redesign: the trials that failed, the line changes needed, and the freight saving that paid for it.' },
  { time: '12:00', day: 'Day 1', type: 'Workshop', mins: 60, title: 'Buying with data: a practical range review', speaker: 'Category planning workshop (sample facilitator)', chips: ['Buying & Merchandising', 'Analytics'], text: 'Hands-on session: bring a category and leave with a reviewed range plan. Laptops provided, 40 places.' },
  { time: '15:00', day: 'Day 1', type: 'Keynote', mins: 35, title: 'What shoppers want next', speaker: 'Consumer Insight Director (sample speaker)', chips: ['Consumer Insight', 'Trends'], text: 'The year ahead in shopper behaviour, drawn from a sample panel of 12,000 households across six markets.' },
  { time: '10:00', day: 'Day 2', type: 'Panel', mins: 45, title: 'Automation on the warehouse floor — what is ready now', speaker: 'Panel of supply chain directors (sample speakers)', chips: ['Logistics & 3PL', 'Automation'], text: 'Picking robots, goods-to-person and the jobs that changed. An honest look at payback periods.' },
  { time: '11:30', day: 'Day 2', type: 'Case study', mins: 30, title: 'Electrifying the last mile without stranding the fleet', speaker: 'Fleet Director, Orbital Fleet Services (sample speaker)', chips: ['Transport & Mobility', 'Electric vans'], text: 'Depot charging, duty cycles and the routes that still need diesel — plus the grid connection that took 14 months.' },
  { time: '13:30', day: 'Day 2', type: 'Talk', mins: 25, title: 'Clean beauty claims that stand up', speaker: 'Regulatory lead, personal care (sample speaker)', chips: ['Beauty & Personal Care', 'Compliance'], text: 'What you can and cannot say on pack, and how to evidence it before a buyer asks.' },
  { time: '15:30', day: 'Day 2', type: 'Panel', mins: 45, title: 'Own-label: premium without the price shock', speaker: 'Panel of grocery buyers (sample speakers)', chips: ['Grocery & Fresh', 'Own-label'], text: 'Tiering, sourcing and packaging decisions behind own-label ranges that hold their price.' },
  { time: '11:00', day: 'Day 3', type: 'Talk', mins: 25, title: 'Store design for a smaller footprint', speaker: 'Retail design studio (sample speaker)', chips: ['Store Design', 'Sustainability'], text: 'Fit-outs that reuse what is already there, with energy and waste figures from three recent refits.' },
];

// The 4-stage "making your recommendations" screen shown when the plan page opens.
const LOADING = [
  ['Getting Things Ready...', 'Understanding your interests.'],
  ['Creating Your Show Objective...', 'Finding what matters most to you.'],
  ['Finding Your Best Matches...', 'Discovering relevant exhibitors and sessions.'],
  ['Almost There!', 'Finalising your personalised recommendations.'],
];
// Three magenta four-point stars: a large outlined one and two small solid ones that twinkle.
const star = (cx, cy, r, w = 0.28) => `M${cx} ${cy - r}L${cx + r * w} ${cy - r * w}L${cx + r} ${cy}L${cx + r * w} ${cy + r * w}L${cx} ${cy + r}L${cx - r * w} ${cy + r * w}L${cx - r} ${cy}L${cx - r * w} ${cy - r * w}Z`;
const LoadStars = () => html`<svg class="rs-load-stars" viewBox="0 0 110 150" aria-hidden="true">
  <path class="big" d=${star(50, 75, 50) + star(50, 75, 18, 0.32)} fill-rule="evenodd" />
  <path class="s1" d=${star(88, 26, 21)} /><path class="s2" d=${star(88, 120, 21)} />
</svg>`;
function PlanLoading({ step }) {
  const [title, sub] = LOADING[Math.min(step, LOADING.length - 1)];
  return html`<div class="rs-wrap rs-loadwrap"><div class="rs-load" role="status" aria-live="polite">
    <${LoadStars} />
    <div class="rs-load-txt" key=${step}><b>${title}</b><p>${sub}</p></div>
  </div></div>`;
}

function Plan({ form: f0, set, go }) {
  const form = f0.objective ? f0 : { ...f0, objective: defaultObjective(f0) };
  const [tab, setTab] = useState('ex');
  const [load, setLoad] = useState(0);
  useEffect(() => {
    if (load >= LOADING.length) return;
    const t = setTimeout(() => setLoad((n) => n + 1), load === LOADING.length - 1 ? 900 : 1150);
    return () => clearTimeout(t);
  }, [load]);
  const [view, setView] = useState('list');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(form.objective);
  const [revs, setRevs] = useState(5);
  const [more, setMore] = useState({});
  const [note, setNote] = useState('');
  const top = useRef();
  const words = (form.objective || '').toLowerCase();
  // Ten recommended exhibitors: the seven stands in the hall, plus three more from the show.
  const exhibitors = [
    ...BOOTHS.map((b) => ({
      id: b.id, code: b.code, name: b.name, category: b.category, color: b.color, mark: b.mark,
      chips: [b.category, ...b.products.map((p) => p.name)],
      text: `${b.about} ${b.brochure.highlights.join('. ')}.`,
      obj: b.products.some((p) => words.includes(p.name.toLowerCase().split(' ')[0])) || words.includes(b.category.toLowerCase().split(' ')[0]),
    })),
    ...MORE_EX.map((e) => ({ ...e, obj: words.includes(e.category.toLowerCase().split(' ')[0]) })),
  ].map((e) => {
    const hit = form.interests.includes(e.category);
    return { ...e, hit, score: (hit ? 2 : 0) + (e.obj ? 1 : 0) };
  }).sort((a, z) => z.score - a.score).slice(0, 10);
  // Ten recommended sessions: the keynote you can sit in on, then the rest of the programme.
  const sessions = [
    { id: SESSION.id, time: SESSION.time, day: 'Day 1', type: SESSION.type, mins: SESSION.mins, title: SESSION.title, speaker: SESSION.speaker, chips: ['Conference Theatre', 'Digital journeys', ...form.interests.slice(0, 2)], text: SESSION.slides.map((s) => s.title).join(' · ') + '.', hit: true },
    ...MORE_SESSIONS.map((s) => ({ ...s, id: s.title, hit: form.interests.includes(s.chips[0]) || form.sectors.includes(s.chips[0]) })),
  ].slice(0, 10).map((s, i) => ({ ...s, color: SESSION_COLORS[i % SESSION_COLORS.length] }));
  const save = () => { set({ objective: draft.trim() || form.objective }); setEditing(false); if (draft.trim() !== form.objective) setRevs((r) => Math.max(0, r - 1)); };
  if (load < LOADING.length) return html`<div class="rs-plan"><${PlanLoading} step=${load} /></div>`;
  return html`<div class="rs-plan" ref=${top}>
    <div class="rs-wrap">
      <button class="rs-back" onClick=${() => go('confirm')}>‹ Back to my registration</button>
      <div class="rs-plan-hero">
        <span class="rs-kicker">${EVENT.name.replace(' 2026', '')} · ${EVENT.dates}</span>
        <div class="rs-plan-head"><div><h1>Your Personalised Event Plan</h1><small>Personalised just for you based on your registration info! <button class="rs-a" onClick=${() => setNote('Ranked from your products of interest, sectors and show objective.')}>ⓘ Learn more</button></small></div>
          <button class="rs-out pink" onClick=${() => setNote('Summary saved to your downloads (prototype — no file is created).')}>⤓ Download summary</button></div>
        ${note && html`<small class="rs-inline-note">${note}</small>`}
        <div class="rs-objective"><div class="rs-obj-top"><b><${Sparkle} />My Show Objective</b><span>Revisions left ${revs}/5 ${!editing && html`<button class="rs-pink sm" disabled=${revs === 0} onClick=${() => { setDraft(form.objective); setEditing(true); }}>✎ Edit</button>`}</span></div>
          ${editing ? html`<textarea class="rs-in" rows="4" value=${draft} onInput=${(e) => setDraft(e.target.value)}></textarea><div class="rs-row end"><button class="rs-a" onClick=${() => setEditing(false)}>Cancel</button><button class="rs-pink sm" onClick=${save}>Save objective</button></div>`
            : html`<p>${form.objective}</p>`}</div>
      </div>
      <div class="rs-tabs"><button class=${tab === 'ex' ? 'on' : ''} onClick=${() => setTab('ex')}>▦ Exhibitors <em>${exhibitors.length}</em></button><button class=${tab === 'se' ? 'on' : ''} onClick=${() => setTab('se')}>🎙 Sessions <em>${sessions.length}</em></button>
        <span class="rs-view"><button class=${view === 'list' ? 'on' : ''} onClick=${() => setView('list')}>☰ List</button><button class=${view === 'grid' ? 'on' : ''} onClick=${() => setView('grid')}>▦ Grid</button></span></div>
      ${tab === 'ex' && html`<div class="rs-recs ${view}">${exhibitors.map((e) => html`
        <div class="rs-rec"><${ExPic} e=${e} /><div class="rs-rec-body">
          <div class="rs-rec-top"><h3>${e.name}</h3>${e.hit && html`<span class="rs-rel">Most relevant</span>`}</div>
          <b class="rs-why"><${Sparkle} />Reason for Recommendation</b>
          <div class="rs-chips">${e.chips.map((t) => html`<span>${t}</span>`)}</div>
          <p class=${more[e.id] ? 'open' : ''}>${e.text}<button class="rs-more" onClick=${() => setMore({ ...more, [e.id]: !more[e.id] })}>${more[e.id] ? 'Less ˄' : 'More ˅'}</button></p>
          <span class="rs-stand">STAND <i>●</i><b>${e.code}</b> · ${EVENT.hall}</span></div></div>`)}</div>`}
      ${tab === 'se' && html`<div class="rs-recs ${view}">${sessions.map((s) => html`
        <div class="rs-rec"><${SePic} s=${s} exhibitors=${exhibitors} /><div class="rs-rec-body">
          <div class="rs-rec-top"><h3>${s.title}</h3>${s.hit && html`<span class="rs-rel">Most relevant</span>`}</div>
          <b class="rs-why"><${Sparkle} />Reason for Recommendation</b>
          <div class="rs-chips">${[s.type, ...s.chips].map((t) => html`<span>${t}</span>`)}</div>
          <p class=${more[s.id] ? 'open' : ''}>${s.speaker}. ${s.text}<button class="rs-more" onClick=${() => setMore({ ...more, [s.id]: !more[s.id] })}>${more[s.id] ? 'Less ˄' : 'More ˅'}</button></p>
          <span class="rs-stand">THEATRE <i>●</i><b>${s.day} · ${s.time}</b> · ${s.mins} min</span></div></div>`)}</div>`}
      <div class="rs-explored"><img src="assets/ui/role-attendee.webp" alt="" draggable="false" /><div><h2>All matches explored! Looking for more?</h2>
        <p>You've explored all your recommended exhibitors, but there's still more to find. Browse all exhibitors to discover new opportunities, or refine your objective for a fresh set of recommendations.</p>
        <div class="rs-row"><button class="rs-pink" onClick=${() => { top.current?.scrollIntoView({ behavior: 'smooth' }); setDraft(form.objective); setEditing(true); }}>✎ Edit My Objective</button><button class="rs-out pink" onClick=${() => setNote(`All ${exhibitors.length} recommended exhibitors are listed above for this prototype.`)}>Explore All Exhibitors</button>
          <button class="rs-a" style="margin-left:auto" onClick=${() => top.current?.scrollIntoView({ behavior: 'smooth' })}>↑ Back to top</button></div></div></div>
    </div></div>`;
}

// --- the site -----------------------------------------------------------------------------
/**
 * props: form, setForm, registered (bool), onComplete(form) → registers, onPage(page)
 */
export function RegSite({ form, setForm, registered, onComplete, onPage, goto, startPage, badgeId, badgeReady }) {
  const first = startPage || (registered ? 'confirm' : 'home');
  const [page, setPage] = useState(first);
  const [hist, setHist] = useState(() => ({ list: [first], i: 0 })); // browser history
  const [errs, setErrs] = useState({});
  const [celebrate, setCelebrate] = useState(false);
  const [paying, setPaying] = useState(false);
  const paid = ticketOf(form.ticket).price > 0, steps = paid ? 4 : 3;
  const scroller = useRef();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const show = (p) => { setErrs({}); setPage(p); scroller.current?.scrollTo({ top: 0 }); };
  const go = (p) => {
    if (registered && /^(tickets|step\d)$/.test(p)) p = 'confirm';
    if (p === page) return show(p);
    setHist((h) => ({ list: [...h.list.slice(0, h.i + 1), p], i: h.i + 1 }));
    show(p);
  };
  // Back / forward through the visited pages. After the order is placed, the form pages are
  // skipped (like a real checkout, you can't go back into a completed order).
  const usable = (p) => !(registered && /^(tickets|step\d)$/.test(p));
  const step = (dir) => {
    let i = hist.i + dir;
    while (i >= 0 && i < hist.list.length && !usable(hist.list[i])) i += dir;
    if (i < 0 || i >= hist.list.length) return;
    setHist({ ...hist, i }); show(hist.list[i]);
  };
  const canBack = hist.list.slice(0, hist.i).some(usable), canFwd = hist.list.slice(hist.i + 1).some(usable);
  useEffect(() => { onPage?.(page); }, [page]);
  useEffect(() => { if (goto?.page) go(goto.page); }, [goto]);
  const stepN = { step1: 1, step2: 2, step3: 3, step4: 4 }[page];
  const req = stepN ? REQUIRED[stepN] : [];
  const done = req.filter(([, , ok]) => ok(form)).length;
  const next = () => {
    const missing = Object.fromEntries(req.filter(([, , ok]) => !ok(form)).map(([k, l]) => [k, k === 'email2' && form.email2 ? 'Email addresses do not match' : k === 'email' && form.email ? 'Enter a valid email address' : `${l} is required`]));
    setErrs(missing);
    if (Object.keys(missing).length) {
      requestAnimationFrame(() => scroller.current?.querySelector('.err')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    const finish = () => {
      const f = { ...form, objective: form.objective || defaultObjective(form) };
      setForm(f); onComplete(f); setCelebrate(true); go('confirm');
    };
    if (stepN === steps) {
      if (!paid) finish();
      else { setPaying(true); setTimeout(() => { setPaying(false); finish(); }, 1400); }
    } else go('step' + (stepN + 1));
  };
  const fill = () => {
    if (stepN === 1) set(SAMPLE);
    else set({ interests: form.interests.length ? form.interests : [PRODUCTS[0], PRODUCTS[2]], sectors: form.sectors.length ? form.sectors : [SECTORS[0]], heard: form.heard.length ? form.heard : ['Email'], personalised: 'yes' });
    setErrs({});
  };
  const url = page === 'home' ? `${EVENT.site}/`
    : page === 'plan' ? `${EVENT.site}/my-event-plan` : page === 'ebadge' ? `${EVENT.regSite}/visitor/e-badge` : `${EVENT.regSite}/visitor/${page === 'tickets' ? 'tickets' : page === 'confirm' ? 'confirmation' : 'step-' + stepN}`;
  const site = page === 'home' || page === 'plan';
  return html`<div class="laptop-window rs">
    <div class="browser-bar"><i></i><i></i><i></i>
      <span class="rs-navbtns"><button disabled=${!canBack} onClick=${() => step(-1)} title="Back" aria-label="Back">‹</button><button disabled=${!canFwd} onClick=${() => step(1)} title="Forward" aria-label="Forward">›</button><button onClick=${() => show(page)} title="Reload" aria-label="Reload">↻</button></span>
      <span class="rs-url">🔒 ${url}</span></div>
    <div class="rs-page" ref=${scroller}>
      <${SiteHeader} nav=${site} go=${go} registered=${registered} />
      ${page === 'home' && html`<${Home} go=${go} />`}
      ${page === 'tickets' && html`<${Tickets} go=${go} form=${form} set=${set} />`}
      ${stepN && html`<div class="rs-wrap rs-cols"><div class="rs-card rs-main" key=${page}>
          <${Steps} n=${stepN} of=${steps} title=${['About You', 'Enhancing Your Experience', 'Review', 'Payment'][stepN - 1]} />
          ${stepN === 1 && html`<${Step1} form=${form} set=${set} errs=${errs} fill=${fill} />`}
          ${stepN === 2 && html`<${Step2} form=${form} set=${set} errs=${errs} fill=${fill} />`}
          ${stepN === 3 && html`<${Step3} form=${form} set=${set} errs=${errs} goStep=${(n) => go(typeof n === 'number' ? 'step' + n : n)} />`}
          ${stepN === 4 && html`<${Payment} form=${form} set=${set} paying=${paying} />`}
          <div class="rs-formfoot"><span>${done}/${req.length} mandatory fields completed</span>
            <div><button class="rs-btn ghost" onClick=${() => go(stepN === 1 ? 'tickets' : 'step' + (stepN - 1))}>Back</button>
              <button class="rs-btn" disabled=${paying} onClick=${next}>${stepN === steps ? (paid ? `Pay ${money(ticketOf(form.ticket).price * (1 + VAT))}` : 'Complete Order') : stepN === 3 && paid ? html`Continue to payment <span>›</span>` : html`Next <span>›</span>`}</button></div></div>
        </div><${OrderSummary} ticket=${form.ticket} /></div>`}
      ${page === 'confirm' && html`<${Confirm} form=${form} go=${go} celebrate=${celebrate} badgeReady=${badgeReady} badgeId=${badgeId} />`}
      ${page === 'ebadge' && html`<${EBadge} form=${form} badgeId=${badgeId} go=${go} />`}
      ${page === 'plan' && html`<${Plan} form=${form} set=${set} go=${go} />`}
      <div class="rs-spacer"></div>
      <${SiteFooter} />
    </div>
  </div>`;
}
