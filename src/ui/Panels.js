// Exhibitor directory, collection inventory, brochure reader, journey tracker and help.
import { useEffect, useState } from 'preact/hooks';
import { html, Icon, fmtDist, fmtTime } from './html.js';
import { store, useStore, completeStep, toast } from '../state/store.js';
import { BOOTHS, BOOTH_BY_ID, EVENT, SESSION } from '../data/booths.js';
import { navigateTo, EXTRA_GOAL } from '../state/actions.js';
import { shade } from '../world/textures.js';

export function Directory({ game }) {
  const s = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const cats = ['All', ...new Set(BOOTHS.map((b) => b.category))];
  const list = BOOTHS
    .filter((b) => (cat === 'All' || b.category === cat) && (b.name + b.category + b.products.map((p) => p.name).join(' ')).toLowerCase().includes(q.toLowerCase()))
    .map((b) => ({ b, d: game.boothDistance(b.id) }))
    .sort((a, b) => (s.registration?.interests?.includes(b.b.category) ? 1 : 0) - (s.registration?.interests?.includes(a.b.category) ? 1 : 0) || a.d - b.d);
  return html`
    <aside class="side-panel glass">
      <div class="panel-hero" style="background:linear-gradient(135deg,#0b1f3a,#26214f)">
        <button class="close-x" onClick=${() => store.set({ panel: null })}>×</button>
        <div class="eyebrow">${EVENT.hall} · Information</div>
        <h2>Find an exhibitor</h2>
        <p>Pick a booth and we'll guide you there — or just keep wandering.</p>
      </div>
      <div class="panel-body">
        <input class="search" placeholder="Search exhibitors or products" value=${q} onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => e.stopPropagation()} />
        <div class="dir-filters">${cats.map((c) => html`<button class="chip ${cat === c ? 'on' : ''}" onClick=${() => setCat(c)}>${c}</button>`)}</div>
        <div class="dir-row" style="border-color:rgba(201,167,255,.35)">
          <div class="swatch" style="background:#5b3fa0">🎤</div>
          <div class="meta"><b>Conference Theatre</b><small>${SESSION.type} ${SESSION.time} · in session · ${fmtDist(game.boothDistance('conference'))}${s.journey.conference ? ' · ✓ attended' : ''}</small></div>
          <button class="btn btn-sm ${s.navTarget === 'conference' ? 'btn-ghost' : 'btn-primary'}" onClick=${() => navigateTo('conference')}>${s.navTarget === 'conference' ? 'Guiding' : 'Guide me'}</button>
        </div>
        <div style="display:grid;gap:8px">
          ${list.map(({ b, d }) => html`
            <div class="dir-row">
              <div class="swatch" style=${{ background: b.color }}>${b.code}</div>
              <div class="meta"><b>${b.name}${s.registration?.interests?.includes(b.category) ? html` <span class="tag" style="padding:2px 6px;font-size:9px;background:rgba(255,61,110,.2);color:#ffb3c4">For you</span>` : ''}</b><small>${b.category} · ${fmtDist(d)}${s.visited[b.id] ? ' · ✓ visited' : s.explored[b.id] ? ' · explored' : ''}</small></div>
              <button class="btn btn-sm ${s.navTarget === b.id ? 'btn-ghost' : 'btn-primary'}" onClick=${() => navigateTo(b.id)}>${s.navTarget === b.id ? 'Guiding' : 'Guide me'}</button>
            </div>`)}
          ${!list.length && html`<div class="empty">No exhibitors match “${q}”.</div>`}
        </div>
      </div>
      <div class="panel-foot"><span><span class="kbd">F</span> directory · <span class="kbd">N</span> stop guidance</span></div>
    </aside>`;
}

export function Inventory() {
  const s = useStore();
  return html`
    <div class="overlay-dim" onClick=${() => store.set({ showInventory: false })}></div>
    <div class="center-modal glass">
      <header>
        <button class="close-x" onClick=${() => store.set({ showInventory: false })}>×</button>
        <h2>My collection</h2>
        <div class="dim" style="font-size:13px;margin-top:4px">${s.collection.length} item${s.collection.length === 1 ? '' : 's'} collected with Colleqt in RX Now · stored in this browser session (prototype — no backend sync)</div>
      </header>
      <div class="content">
        ${s.collection.length ? html`<div class="inv-grid">
          ${s.collection.map((it) => {
            const b = BOOTH_BY_ID[it.boothId];
            return html`<button class="inv-item" onClick=${() => store.set({ openItem: it.id })}>
              <div class="cover" style=${{ background: `linear-gradient(135deg, ${b.color}, ${shade(b.color, -0.5)})` }}><small>${b.code} · ${b.name.toUpperCase()}</small><b>${it.title}</b></div>
              <div class="info"><span>${fmtTime(it.collectedAt)}</span><span class="tag ${it.method === 'camera' ? 'ok' : 'sim'}">${it.method === 'camera' ? 'Camera' : 'Simulated'}</span></div>
            </button>`;
          })}
        </div>` : html`<div class="empty">Nothing collected yet.<br/>Visit a booth, press <span class="kbd">E</span> and use <b>Scan QR code</b> to collect a brochure.</div>`}
      </div>
    </div>`;
}

export function Brochure({ id }) {
  const s = useStore();
  const it = s.collection.find((c) => c.id === id);
  if (!it) return null;
  const b = BOOTH_BY_ID[it.boothId];
  const close = () => store.set({ openItem: null });
  return html`
    <div class="overlay-dim" style="z-index:19" onClick=${close}></div>
    <div class="center-modal glass" style="z-index:21">
      <header>
        <button class="close-x" onClick=${close}>×</button>
        <div class="dim" style="font-size:12px">Collected ${fmtTime(it.collectedAt)} · ${it.method === 'camera' ? 'camera scan' : 'simulated scan'}</div>
      </header>
      <div class="content">
        <div class="brochure-cover" style=${{ background: `linear-gradient(135deg, ${b.color}, ${shade(b.color, -0.55)})` }}>
          <small>${b.name.toUpperCase()} · BOOTH ${b.code}</small>
          <h3>${it.title}</h3>
          <div style="opacity:.85;font-size:14px">${b.brochure.pages}-page sample brochure · ${b.category}</div>
        </div>
        <p class="muted" style="font-size:14px;line-height:1.6;margin:0 0 18px">${b.about}</p>
        <div class="brochure-cols">
          <div><h4>Highlights</h4><ul>${b.brochure.highlights.map((h) => html`<li>${h}</li>`)}</ul></div>
          <div><h4>Products</h4><ul>${b.products.map((p) => html`<li><b>${p.name}</b> — ${p.summary}<br/><span class="dim">${p.specs.join(' · ')}</span></li>`)}</ul></div>
        </div>
        <div style="display:flex;gap:8px;margin-top:20px">
          <button class="btn btn-ghost btn-sm" onClick=${() => navigateTo(b.id)}>Guide me back to ${b.code}</button>
          <button class="btn btn-ghost btn-sm" onClick=${close}>Close</button>
        </div>
      </div>
    </div>`;
}

export function Journey() {
  const s = useStore();
  const j = s.journey;
  const visitedCount = Object.keys(s.visited).length;
  const items = [
    { group: 'Before the show' },
    { key: 'registered', label: 'Event registration completed', done: j.registered },
    { key: 'appSignedIn', label: 'E-badge ready (3 days before) — scanned into RX Now', done: !!j.appSignedIn },
    { group: 'Exhibition day · arrival' },
    { key: 'arrived', label: 'Arrived at the expo on exhibition day', done: !!j.arrived },
    { key: 'badgeCollected', label: 'Printed badge collected at the kiosk (scan RX Now)', done: !!(j.badgeCollected || j.entered) },
    { key: 'entered', label: 'Badge scanned at gate & entered', done: j.entered },
    { group: 'On the show floor' },
    { key: 'firstBooth', label: 'First booth visited', done: j.firstBooth },
    { key: 'collected', label: 'QR information collected', done: j.collected },
    { key: 'conference', label: 'Conference session attended', done: !!j.conference },
    { key: 'explorer', label: 'Additional exhibitors explored', done: visitedCount >= EXTRA_GOAL, meta: `${Math.min(visitedCount, EXTRA_GOAL)}/${EXTRA_GOAL}` },
  ];
  const steps = items.filter((x) => !x.group);
  const doneCount = steps.filter((x) => x.done).length;
  const current = steps.findIndex((x) => !x.done);
  if (!s.showJourney) {
    return html`<button class="journey glass" style="width:auto;padding:10px 14px;display:flex;gap:10px;align-items:center;font-size:13px;font-weight:600" onClick=${() => store.set({ showJourney: true })}>
      ${Icon.flag} Journey ${doneCount}/${steps.length} <span class="kbd">J</span></button>`;
  }
  return html`
    <div class="journey glass">
      <h3>Your journey <button class="collapse" onClick=${() => store.set({ showJourney: false })}>Hide <span class="kbd">J</span></button></h3>
      <div class="progress"><i style=${{ width: (doneCount / steps.length) * 100 + '%' }}></i></div>
      <ol class="steps">
        ${items.map((st) => {
          if (st.group) return html`<li class="group" aria-hidden="true">${st.group}</li>`;
          const i = steps.indexOf(st);
          return html`<li class="${st.done ? 'done' : i === current ? 'current' : ''}"><span class="dot">${st.done ? '✓' : i + 1}</span><span class="lbl">${st.label}</span>${st.meta && html`<small>${st.meta}</small>`}</li>`;
        })}
      </ol>
    </div>`;
}

export function Help() {
  const rows = [
    [['W', 'A', 'S', 'D'], 'Walk (arrow keys also work)'], [['Shift'], 'Hold to jog — cars stop for you, but look both ways'], [['Click'], 'Lock mouse to look around (Esc releases)'],
    [['Right-drag'], 'Orbit camera without locking'], [['Wheel'], 'Zoom camera in / out'], [['V'], 'Switch view: follow camera / through his eyes'], [['[', ']'], 'Rotate the view left / right'], [['E'], 'Explore booth / close panel'],
    [['F'], 'Find an exhibitor (directory)'], [['M'], 'Venue & hall map — click a booth to navigate'], [['I'], 'Open my collection'],
    [['J'], 'Show / hide journey tracker'], [['C'], 'Open the RX Now app'], [['N'], 'Stop guidance'], [['R'], 'Restart (entrance or full reset)'], [['H'], 'This help'],
  ];
  return html`
    <div class="overlay-dim" onClick=${() => store.set({ showHelp: false })}></div>
    <div class="center-modal glass" style="width:min(520px,calc(100vw - 32px))">
      <header><button class="close-x" onClick=${() => store.set({ showHelp: false })}>×</button><h2>Controls</h2></header>
      <div class="content">
        <div class="help-grid">${rows.map(([k, d]) => html`<div class="keys">${k.map((x) => html`<span class="kbd">${x}</span>`)}</div><div class="muted">${d}</div>`)}</div>
        <p class="dim" style="font-size:12px;margin-top:18px;line-height:1.5">Prototype with fictional exhibitors and sample event content. QR scanning works with a real camera (decoded locally) or as a clearly labelled simulation. No Colleqt backend is connected; progress is saved in this browser session.</p>
        <button class="btn btn-ghost btn-sm" style="margin-top:8px" onClick=${() => store.set({ showHelp: false, showRestart: true })}>Restart…</button>
      </div>
    </div>`;
}

