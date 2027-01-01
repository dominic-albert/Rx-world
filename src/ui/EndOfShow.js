// End of the show. Once every journey task is done the visitor is asked whether to stay on the
// floor or head back to the office; going back plays a short closing scene at the workplace —
// the same set as the manager's brief — where they report what they brought home.
import { useEffect, useState } from 'preact/hooks';
import { html } from './html.js';
import { store, useStore, MAX_SCORE, scoreOf } from '../state/store.js';
import { EVENT, SESSION, BOOTHS } from '../data/booths.js';

// The choice, offered once: stay and keep exploring, or wrap the day up.
export function EndPrompt({ game }) {
  const s = useStore();
  const stay = () => store.set({ endPrompt: false });
  const leave = () => { store.set({ endPrompt: false, phase: 'outro' }); game.rig?.unlock?.(); };
  return html`<div class="end-ask">
    <div class="end-card glass" role="dialog" aria-label="End of the show">
      <small>${EVENT.name} · ${s.showClockText || '17:00'}</small>
      <b>That's everything on your list</b>
      <span>The hall closes soon. You can stay and keep exploring the floor, or head back to the office and report what you found.</span>
      <div class="end-btns">
        <button class="btn btn-ghost" onClick=${stay}>Stay at the show</button>
        <button class="btn btn-primary" onClick=${leave}>Head back to the office →</button>
      </div>
    </div>
  </div>`;
}

// Closing scene at the workplace: camera shots over a few beats, then the visitor's report.
const BEATS = [
  { shot: 'wide', place: 'Verdana House · the next morning', time: 'Back at the office', text: null, hold: 2600 },
  { shot: 'boss', who: 'Sara · Procurement Lead', text: 'You’re back! How was it — anything worth following up?', hold: 4200 },
  { shot: 'me', who: 'You', text: 'Plenty. I scanned the stands that fit the brief, saved the show offers, and sat in on the keynote.', hold: 4800 },
  { shot: 'screen', who: 'Sara · Procurement Lead', text: 'Good. Put it in front of the team — everything you collected is already in RX Now.', hold: 4600 },
];

export function EndScene({ game }) {
  const s = useStore();
  const [i, setI] = useState(0);
  const [out, setOut] = useState(false);
  const wp = game.workplace;
  const beat = BEATS[Math.min(i, BEATS.length - 1)];
  const done = i >= BEATS.length;

  useEffect(() => {
    store.set({ briefing: true, homeEmpty: true });
    game.audio?.setMusicLevel?.(0.22, 1.4);
    return () => { wp.voice = null; wp.speaker = null; store.set({ briefing: false, homeEmpty: false }); game.audio?.setMusicLevel?.(0.55, 2); };
  }, []);

  useEffect(() => {
    wp.setShot(done ? 'wide' : beat.shot);
    // No recorded dialogue for this scene. Workplace.update drives the talking animation from
    // `voice` (who, and the spans they speak over), so stand one in for the length of the line.
    if (done || !beat.text) { wp.voice = null; }
    else {
      const t0 = performance.now(), secs = beat.hold / 1000;
      wp.voice = { who: beat.who.startsWith('You') ? 'me' : 'boss', line: { spans: [[0.15, secs - 0.5]], mood: beat.mood }, fps: 30, time: () => (performance.now() - t0) / 1000 };
    }
    if (done) return;
    const t = setTimeout(() => setI((k) => k + 1), beat.hold);
    return () => clearTimeout(t);
  }, [i]);

  const finish = () => {
    if (out) return;
    setOut(true);
    setTimeout(() => { store.set({ phase: 'play', briefing: false, homeEmpty: false }); wp.voice = null; wp.speaker = null; }, 900);
  };

  const scanned = [...new Set(s.collection.map((c) => c.boothId))].length;
  const score = scoreOf(s.journey);
  const stat = (n, label) => html`<div class="es-stat"><b>${n}</b><small>${label}</small></div>`;

  return html`<div class="cine ${out ? 'out' : ''}" onClick=${() => !done && setI((k) => k + 1)}>
    <i class="cine-bar top passthrough"></i><i class="cine-bar bot passthrough"></i>
    ${!done && beat.place && html`<div class="cine-place passthrough"><b>${beat.place}</b><span>${beat.time}</span></div>`}
    ${!done && beat.text && html`<div class="cine-sub passthrough" key=${i}><small>${beat.who}</small><p>${beat.text}</p></div>`}
    ${done && !out && html`<div class="end-report glass" onClick=${(e) => e.stopPropagation()}>
      <small>${EVENT.name} · your day</small>
      <b>Show complete</b>
      <div class="es-stats">
        ${stat(scanned, 'Exhibitors scanned')}${stat((s.offers || []).length, 'Offers collected')}
        ${stat(s.sessions?.[SESSION.id] ? 1 : 0, 'Sessions attended')}${stat(s.connection ? 1 : 0, 'People met')}
      </div>
      <div class="es-score"><span>★</span><b>${score}</b><small>of ${MAX_SCORE} points</small></div>
      <span class="es-note">Everything you collected stays in RX Now — the timeline, the offers and the keynote slides.</span>
      <button class="btn btn-primary" onClick=${finish}>Back to the show floor</button>
    </div>`}
    ${!done && html`<button class="cine-skip" onClick=${(e) => { e.stopPropagation(); setI(BEATS.length); }}>Skip scene ›</button>`}
  </div>`;
}
