// Exhibitor directory, collection inventory, brochure reader, journey tracker and help.
import { useEffect, useRef, useState } from 'preact/hooks';
import { html, Icon, fmtDist, fmtTime } from './html.js';
import { store, useStore, completeStep, toast, POINTS, MAX_SCORE, scoreOf } from '../state/store.js';
import { BOOTHS, BOOTH_BY_ID, EVENT, SESSION } from '../data/booths.js';
import { navigateTo } from '../state/actions.js';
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
        </div>` : html`<div class="empty">Nothing collected yet.<br/>Visit a booth, press <span class="kbd">E</span> and use <b>Scan with Nexora NOW</b> to collect a brochure.</div>`}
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

// Networking lounge: suggests exhibitors that match the visitor's interests, and "Sit down & meet"
// records the connection for the journey.
export function Lounge({ game }) {
  const s = useStore();
  const mine = s.registration?.interests || [];
  const picks = [...BOOTHS].sort((a, b) => (mine.includes(b.category) ? 1 : 0) - (mine.includes(a.category) ? 1 : 0)).slice(0, 3);
  const meet = () => {
    if (completeStep('lounge')) {
      toast('Networking: you made a connection', 'success', 4000);
      store.set({ connection: { at: Date.now(), boothId: picks[0].id, name: 'Jordan Ellis', role: 'Sales Lead' } }); // fictional contact, shown on the Nexora NOW timeline
    }
    else toast('You have already made a connection here', 'info');
  };
  return html`
    <aside class="side-panel glass">
      <div class="panel-hero" style="background:linear-gradient(135deg,#0b1f3a,#0f4a46)">
        <button class="close-x" onClick=${() => store.set({ panel: null })}>×</button>
        <div class="eyebrow">${EVENT.hall} · Lounge</div>
        <h2>Networking lounge</h2>
        <p>Meet · Charge · Recharge. Sit down, and meet people with the same interests.</p>
      </div>
      <div class="panel-body">
        <div class="dir-filters"><span class="tag">${s.journey.lounge ? '✓ Connection made' : 'No connection yet'}</span></div>
        <button class="btn btn-primary" style="width:100%" onClick=${meet} disabled=${!!s.journey.lounge}>${s.journey.lounge ? 'Connection made' : 'Sit down & meet someone'}</button>
        <div style="display:grid;gap:8px;margin-top:6px">
          <small class="dim">Exhibitors you might want to meet</small>
          ${picks.map((b) => html`
            <div class="dir-row">
              <div class="swatch" style=${{ background: b.color }}>${b.code}</div>
              <div class="meta"><b>${b.name}</b><small>${b.category}${mine.includes(b.category) ? ' · for you' : ''}</small></div>
              <button class="btn btn-sm btn-ghost" onClick=${() => navigateTo(b.id)}>Guide me</button>
            </div>`)}
        </div>
      </div>
      <div class="panel-foot"><span><span class="kbd">E</span> close</span></div>
    </aside>`;
}

export function Journey() {
  const s = useStore();
  const j = s.journey;
  // Finished stages fold away to keep the card short, but stay openable so the visitor can look back.
  const [opened, setOpened] = useState({});
  const tapRef = useRef({ key: null, n: 0, t: 0 });
  // Short labels; the stage tells the story, the card shows only what's now and what's next.
  const steps = [
    { stage: 'Before the show', key: 'registered', label: 'Register for the event', done: j.registered },
    { stage: 'Before the show', key: 'eventPlan', label: 'Explore your recommendations', done: !!j.eventPlan },
    { stage: 'Before the show', key: 'appSignedIn', label: 'Add your e-badge to RX Now', done: !!j.appSignedIn },
    { stage: 'Arrival', key: 'arrived', label: 'Arrive at the expo', done: !!j.arrived },
    { stage: 'Arrival', key: 'badgeCollected', label: 'Print your badge at a kiosk', done: !!(j.badgeCollected || j.entered) },
    { stage: 'Arrival', key: 'entered', label: 'Scan in at the gate', done: j.entered },
    { stage: 'Show floor', key: 'firstBooth', label: 'Visit your first booth', done: j.firstBooth },
    { stage: 'Show floor', key: 'collected', label: 'Scan an exhibitor QR', done: j.collected },
    { stage: 'Show floor', key: 'offerSaved', label: 'Save a show offer', done: !!j.offerSaved },
    { stage: 'Show floor', key: 'conference', label: 'Attend a conference session', done: !!j.conference },
    { stage: 'Show floor', key: 'lounge', label: 'Make a connection in the lounge', done: !!j.lounge },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const secretTap = (st) => {
    const r = tapRef.current, now = Date.now();
    if (r.key !== st.key || now - r.t > 1500) r.n = 0;
    r.key = st.key; r.t = now; r.n++;
    if (r.n < 3) return;
    r.n = 0;
    if (st.done) store.set({ journey: { ...store.get().journey, [st.key]: false } });
    else completeStep(st.key);
  };
  const current = steps.findIndex((x) => !x.done);
  if (!s.showJourney) {
    return html`<button class="journey glass journey-mini" onClick=${() => store.set({ showJourney: true })}>
      ${Icon.flag} Journey <b>${doneCount}/${steps.length}</b> <span class="kbd">J</span></button>`;
  }
  const stages = [...new Set(steps.map((x) => x.stage))];
  return html`
    <div class="journey glass simple">
      <h3>Your journey <span class="j-count">${doneCount}/${steps.length}</span><button class="collapse" onClick=${() => store.set({ showJourney: false })} title="Hide (J)" aria-label="Hide journey">–</button></h3>
      <div class="progress"><i style=${{ width: (doneCount / steps.length) * 100 + '%' }}></i></div>
      ${stages.map((g) => {
        const list = steps.filter((x) => x.stage === g), n = list.filter((x) => x.done).length, complete = n === list.length;
        const open = !complete || !!opened[g];
        return html`<div class="j-group ${complete ? 'complete' : ''} ${open ? 'open' : ''}">
          ${complete
            ? html`<button class="j-gh" onClick=${() => setOpened((o) => ({ ...o, [g]: !o[g] }))} aria-expanded=${open} title=${open ? 'Hide these steps' : 'Show these steps'}><span>${g}</span><small>✓ Done<i class="j-chev">${open ? '⌃' : '⌄'}</i></small></button>`
            : html`<div class="j-gh"><span>${g}</span><small>${n}/${list.length}</small></div>`}
          <ol class="steps compact">${list.map((st) => { const i = steps.indexOf(st); return html`<li onClick=${() => secretTap(st)} class="${st.done ? 'done' : i === current ? 'current' : ''}"><span class="dot">${st.done ? '✓' : i + 1}</span><span class="lbl">${st.label}</span>${st.meta && html`<small>${st.meta}</small>`}</li>`; })}</ol>
        </div>`;
      })}
      ${current < 0 && html`<div class="j-now done"><small>All done</small><b>Journey complete 🎉</b></div>`}
    </div>`;
}

// Score chip beside the RX Now button: total points, rank, and a "+N" burst whenever a task is completed.
const RANKS = [[0, 'Newcomer'], [300, 'Explorer'], [700, 'Networker'], [1100, 'Show pro'], [MAX_SCORE, 'Expo champion']];
export function ScoreChip() {
  const s = useStore(), score = scoreOf(s.journey), rank = [...RANKS].reverse().find(([n]) => score >= n)[1];
  const pop = s.scorePop && Date.now() - s.scorePop.at < 2600 ? s.scorePop : null;
  useEffect(() => { if (!s.scorePop) return; const t = setTimeout(() => store.set({ scorePop: null }), 2600); return () => clearTimeout(t); }, [s.scorePop?.at]);
  return html`<div class="score-chip glass" title="Journey points · ${rank}"><span class="sc-star">★</span><span class="sc-txt"><b key=${score}>${score} <small>pts</small></b><small class="sc-rank">${rank}</small></span>
    ${pop && html`<span class="score-pop" key=${pop.at}>+${pop.pts}</span>`}</div>`;
}

export function Help() {
  const rows = [
    [['W', 'S'], 'Walk forward / step back'], [['A', 'D'], 'Turn left / right (the camera follows)'], [['↑', '↓', '←', '→'], 'Walk in that direction on screen'], [['Shift'], 'Hold to jog — cars stop for you, but look both ways'], [['Click'], 'Lock mouse to look around (Esc releases)'],
    [['Right-drag'], 'Orbit camera without locking'], [['Wheel'], 'Zoom camera in / out'], [['V'], 'Switch view: follow camera / first person (Aerial in the view bar)'], [['[', ']'], 'Rotate the view left / right'], [['E'], 'Explore booth / close panel'],
    [['C'], 'Take out your phone: RX Now'],
    [['J'], 'Show / hide journey tracker'], [['N'], 'Stop guidance'], [['R'], 'Restart (entrance or full reset)'], [['H'], 'This help'],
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

