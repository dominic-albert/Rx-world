// Pre-event, at the visitor's office desk. Each stage is triggered by the visitor:
//   invite  → an email invitation; they open the registration site (powered by Mercury)
//   site    → camera moves onto the laptop; the show's website: tickets → 3-step registration →
//             confirmation → personalised event plan (see RegSite.js)
//   break   → laptop closed, camera pulls back to the office for a moment
//   days    → time passes until 3 days before the show, when the e-badge is issued
//   notify  → "your e-badge is ready"; they open RX Now and scan the e-badge to sign in
//   ready   → "a few days later…" — straight to the expo entrance on exhibition day
// Prototype only — details stay in this browser and are never sent anywhere.
import { useEffect, useRef, useState } from 'preact/hooks';
import { html } from './html.js';
import { store, useStore, completeStep, resetSession } from '../state/store.js';
import { BOOTHS, EVENT } from '../data/booths.js';
import { RxNowPhone } from './RxNowApp.js';
import { RegSite, blankForm, AiIcon } from './RegSite.js';
import { startTimelapse } from '../world/timelapse.js';

export function Onboarding({ game }) {
  const s = useStore();
  const [form, setForm] = useState(() => ({ ...blankForm, ...(s.registration || {}) }));
  const [sitePage, setSitePage] = useState(null);
  const [goto, setGoto] = useState(null);
  // Opening the personalised event plan is a journey task of its own.
  useEffect(() => { if (sitePage === 'plan' && s.registration) completeStep('eventPlan'); }, [sitePage, !!s.registration]);
  const [scene, setScene] = useState(() => (!s.registration ? 'role' : !s.journey.appSignedIn ? 'notify' : 'ready'));
  const [phoneOpen, setPhoneOpen] = useState(false);
  const onScreen = scene === 'site';
  const onBadge = scene === 'badgeSite';
  const leaving = scene === 'leaving';
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => { game.office.setShot('wide'); game.office.typing = false; }, []);
  // Before the brief the visitor is still at work: the apartment stays empty until they come home.
  useEffect(() => { if (scene !== 'brief') store.set({ homeEmpty: scene === 'role' }); }, [scene]);
  useEffect(() => () => store.set({ homeEmpty: false }), []);
  // After closing the laptop, give the visitor a moment in the office before RX Now pings them.
  useEffect(() => {
    if (scene !== 'break') return;
    const t = setTimeout(() => setScene('days'), 2200);
    return () => clearTimeout(t);
  }, [scene]);
  // Days pass until the e-badge is issued, 3 days before the show: a short time-lapse in which the
  // visitor leaves the desk at sunset and comes back on Saturday morning (world/timelapse.js).
  const [day, setDay] = useState(0);
  const [clock, setClock] = useState('16:36');
  useEffect(() => {
    if (scene !== 'days') return;
    setDay(0);
    const lapse = startTimelapse(game, {
      onHour: (h) => {
        setDay(Math.min(3, Math.floor(h / 24)));
        const m = Math.floor((h % 24) * 60 / 15) * 15; // the clock ticks in quarter hours
        setClock(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
      },
      onDone: () => setTimeout(() => setScene('notify'), 500),
    });
    return () => lapse.stop();
  }, [scene]);

  const openSite = () => {
    setScene('zooming');
    game.office.typing = true;
    game.office.setShot('screen', () => setScene('site'));
  };
  // "Your e-badge is ready" email → the laptop opens the e-badge page with its QR code; the
  // visitor then holds RX Now up to the screen and scans it to sign in.
  const openBadge = () => {
    setScene('zooming');
    game.office.typing = true;
    game.office.setShot('screen', () => setScene('badgeSite'));
  };
  const closeLaptop = () => {
    setScene('break');
    game.office.typing = false;
    game.office.setShot('wide');
  };
  // Signed in → the days pass and the visitor appears at the expo entrance on show day.
  // Signed in → pause on a "get ready for show day" card before the time skip.
  const closePhone = () => { setPhoneOpen(false); if (store.get().journey.appSignedIn) { game.office.typing = false; game.office.setShot('wide'); setScene('getready'); } };
  const [regPop, setRegPop] = useState(false);

  // Complete Order on the site → the visitor is registered (badge issued 3 days before the show).
  const submit = (f) => {
    const reg = {
      ...f,
      firstName: f.firstName.trim() || 'Guest', lastName: f.lastName.trim(), company: f.company.trim(), jobTitle: f.jobTitle.trim(),
      country: (f.companyAddress || '').split(',').pop().trim(),
      role: 'attendee',
      badgeId: s.registration?.badgeId || 'VIS-' + Math.floor(100000 + Math.random() * 900000),
      registeredAt: Date.now(),
    };
    store.set({ registration: reg });
    completeStep('registered');
    game.audio.chime?.();
    setTimeout(() => setRegPop(true), 1400);
  };
  const travel = () => {
    setScene('leaving');
    game.office.typing = false;
    store.set({ timeskip: true });
  };

  // Skip: register as a guest, auto sign in to RX Now, and head straight out to the show.
  const skipAll = () => {
    store.set({ briefing: false, homeEmpty: false });
    const cur = store.get();
    const reg = cur.registration || { ...blankForm, firstName: 'Guest', lastName: 'Visitor', role: 'attendee', badgeId: 'VIS-' + Math.floor(100000 + Math.random() * 900000), registeredAt: Date.now(), skipped: true };
    store.set({ registration: reg, journey: { ...cur.journey, registered: true, appSignedIn: true } });
    setPhoneOpen(false);
    game.office.typing = false;
    travel();
  };

  return html`
    <div class="office-stage ${leaving ? 'leaving' : ''}">
      ${scene === 'role' && html`<${RolePicker} game=${game} onAttendee=${() => { game.audio.click?.(); setScene('brief'); }} />`}
      ${scene === 'brief' && html`<${BriefScene} game=${game} onDone=${openSite} />`}
      ${scene === 'invite' && html`<div class="office-card glass">
        <div class="oc-ic">✉️</div>
        <div class="oc-body"><small>New email · ${EVENT.name}</small><b>Registration for ${EVENT.name} is now open</b><span>${EVENT.hall} · ${EVENT.dates}. Register to get your visitor badge.</span></div>
        <button class="btn btn-primary" onClick=${openSite}>Open registration site</button>
      </div>`}
      ${scene === 'break' && html`<div class="office-caption glass"><b>Registered ✓</b><span>Your e-badge will be issued 3 days before the show. Back to work for now…</span></div>`}
      ${scene === 'days' && html`<div class="office-caption glass days-caption"><b>${day < 3 ? 'Days pass…' : '3 days before the show'} <em>${clock}</em></b>
        <div class="ts-days">${['Wed 14 Oct', 'Thu 15 Oct', 'Fri 16 Oct', 'Sat 17 Oct'].map((d, i) => html`<span class="${i < day ? 'past' : i === day ? 'now' : ''}">${d}</span>`)}</div>
        <span>${day < 3 ? 'Waiting for your e-badge' : 'Your e-badge is being issued'}</span></div>`}
      ${scene === 'notify' && !phoneOpen && html`<div class="office-card glass notif">
        <div class="oc-ic"><span class="rxnow-logo"><b>RX</b><i>now</i></span></div>
        <div class="oc-body"><small>Email · Sat 17 Oct · 3 days to go</small><b>Your e-badge for ${EVENT.name} is ready</b><span>Open it on the registration site, then scan its QR code with the RX Now app to sign in.</span></div>
        <button class="btn btn-primary" onClick=${openBadge}>Open my e-badge</button>
      </div>`}
      ${scene === 'ready' && !phoneOpen && html`<div class="office-card glass">
        <div class="oc-ic">📅</div>
        <div class="oc-body"><small>All set</small><b>You're registered and signed in to RX Now</b><span>${EVENT.name} · ${EVENT.hall} · ${EVENT.dates}</span></div>
        <button class="btn btn-primary" onClick=${travel}>Go to exhibition day →</button>
      </div>`}
      ${onBadge && html`<${RegSite} form=${form} setForm=${setForm} registered startPage="confirm" badgeReady badgeId=${s.registration?.badgeId} onComplete=${() => {}} onPage=${setSitePage} />`}
      ${onBadge && !phoneOpen && html`<div class="close-laptop glass nudge"><span><b>📱 Scan your e-badge</b> · open RX Now and point it at the QR code on screen</span><button class="btn btn-primary" onClick=${() => setPhoneOpen(true)}>Open RX Now</button></div>`}
      ${phoneOpen && html`<${RxNowPhone} atHome scanScreen=${onBadge} onClose=${closePhone} />`}
      ${onScreen && regPop && html`<div class="pause-pop" role="dialog" aria-modal="true"><div class="pause-card glass">
        <div class="pause-ic ok">✓</div>
        <h2>You're registered for ${EVENT.name}!</h2>
        <p class="muted">Here's what happens next:</p>
        <ol class="pause-steps">
          <li><span>1</span><div><b>Now · see your recommendations</b><small>Exhibitors and sessions picked out from your answers.</small></div></li>
          <li><span>2</span><div><b>3 days before · download your e-badge</b><small>We'll email you when its QR code is ready on the registration site.</small></div></li>
          <li><span>3</span><div><b>Scan it into RX Now</b><small>Sign in to the app with the QR code — that's your ticket on show day.</small></div></li>
        </ol>
        <button class="btn btn-primary" onClick=${() => setRegPop(false)}>Got it</button>
      </div></div>`}
      ${scene === 'getready' && html`<div class="pause-pop" role="dialog" aria-modal="true"><div class="pause-card glass">
        <div class="pause-ic">📅</div>
        <h2>Get ready for event day</h2>
        <p class="muted">You're signed in to RX Now — your e-badge lives in the app now.</p>
        <ol class="pause-steps">
          <li><span>✓</span><div><b>Registered</b><small>${EVENT.name} · ${EVENT.dates}</small></div></li>
          <li><span>✓</span><div><b>E-badge in RX Now</b><small>Scan it at a kiosk inside the doors to print your badge.</small></div></li>
          <li><span>→</span><div><b>Next: ${EVENT.hall}, ${EVENT.venue}</b><small>Doors open 10:00 · bring your phone.</small></div></li>
        </ol>
        <button class="btn btn-primary" onClick=${travel}>Go to event day →</button>
      </div></div>`}
      ${!leaving && scene !== 'ready' && scene !== 'getready' && scene !== 'brief' && !regPop && !phoneOpen && html`<button class="skip-reg" onClick=${skipAll} title="Register as a guest and go straight to exhibition day">Skip registration <span>→</span></button>`}
      ${onScreen && html`<${RegSite} form=${form} setForm=${setForm} registered=${!!s.registration} onComplete=${submit} onPage=${setSitePage} goto=${goto} />`}
      ${onScreen && s.registration && !regPop && (sitePage === 'confirm' || sitePage === 'plan') && html`<div class="close-laptop glass ${s.journey.eventPlan ? '' : 'nudge'}">
        ${s.journey.eventPlan
          ? html`<span><b>✓ Recommendations explored</b> · your e-badge arrives 3 days before the show</span><button class="btn btn-primary" onClick=${closeLaptop}>Done — close laptop</button>`
          : html`<span><b>🎉 Registered!</b> Next task: see the exhibitors and sessions picked out for you</span><button class="btn btn-primary ai" onClick=${() => setGoto({ page: 'plan', t: Date.now() })}><${AiIcon} />See my recommendations</button><button class="btn btn-ghost btn-sm" onClick=${closeLaptop}>Later</button>`}
      </div>`}
    </div>`;
}

// The reason for going: at head office, the visitor's manager asks for eco-friendly packaging,
// and the visitor finds the show where suppliers bring samples. Played in the Workplace set
// (world/Workplace.js) as a short scene of shots with subtitles and recorded dialogue: neural
// voices generated offline (tools/voice/generate.py → assets/audio/brief/), so every browser and
// device hears the same performance. brief.json carries each line's shot, subtitle, audio file,
// loudness envelope (drives the jaw), speech spans (gestures) and stress beats (nods).
const BRIEF = 'assets/audio/brief/';
let briefData = null;
const loadBrief = () => (briefData ||= fetch(BRIEF + 'brief.json').then((r) => r.json()));

function BriefScene({ game, onDone }) {
  const [data, setData] = useState(null);
  const [i, setI] = useState(0);
  const [out, setOut] = useState(false);
  const wp = game.workplace;
  const lines = data?.lines || [];
  const line = lines[Math.min(i, lines.length - 1)] || {};
  const done = !!data && i >= lines.length;
  useEffect(() => {
    store.set({ briefing: true, homeEmpty: true });
    game.audio.setMusicLevel?.(0.18, 1.2);           // duck the music under the dialogue
    loadBrief().then((d) => {
      setData(d);
      // start fetching + decoding every line now, so each one is ready when its shot comes up
      for (const l of d.lines) if (l.audio) game.audio.loadVoice(BRIEF + l.audio).catch(() => {});
    }).catch(() => setI(99));
    return () => { wp.voice = null; wp.speaker = null; store.set({ briefing: false }); game.audio.setMusicLevel?.(0.55, 2); };
  }, []);
  useEffect(() => {
    if (!data) return;
    wp.setShot(done ? 'wide' : line.shot);
    wp.voice = null; wp.speaker = null;
    if (done) return;
    let gone = false, playing = null;
    const timers = [];
    const advance = () => { if (!gone) { gone = true; setI((k) => k + 1); } };
    if (!line.audio) { timers.push(setTimeout(advance, line.hold || 2500)); }
    else {
      // A clock for lip sync: the audio's own playback time, or wall time if there's no audio.
      const fallback = () => {
        const t0 = performance.now();
        wp.voice = { who: line.who, line, fps: data.fps, time: () => (performance.now() - t0) / 1000 };
        timers.push(setTimeout(advance, line.duration * 1000 + 450));
      };
      game.audio.loadVoice(BRIEF + line.audio).then((buf) => {
        if (gone) return;
        if (!buf) return fallback();
        playing = game.audio.playVoice(buf, () => { wp.voice = null; timers.push(setTimeout(advance, 450)); });
        wp.voice = { who: line.who, line, fps: data.fps, time: playing.time };
        timers.push(setTimeout(advance, line.duration * 1000 + 3000));   // in case the context is suspended
      }).catch(() => { if (!gone) fallback(); });
    }
    return () => { gone = true; playing?.stop(); timers.forEach(clearTimeout); wp.voice = null; };
  }, [i, data]);
  const next = () => { if (data && !done) setI((k) => k + 1); };
  const leave = () => {
    if (out) return;
    setOut(true);
    setTimeout(() => { store.set({ briefing: false, homeEmpty: false }); wp.voice = null; wp.speaker = null; }, 900);
    setTimeout(onDone, 3200);
  };
  const who = line.who && data?.voices[line.who];
  return html`<div class="cine ${out ? 'out' : ''}" onClick=${next}>
    <i class="cine-bar top passthrough"></i><i class="cine-bar bot passthrough"></i>
    ${line.place && !done && html`<div class="cine-place passthrough"><b>${line.place}</b><span>${line.time}</span></div>`}
    ${!done && line.text && html`<div class="cine-sub passthrough" key=${i}><small>${who?.role ? `${who.name} · ${who.role}` : 'You'}</small><p>${line.text}</p></div>`}
    ${done && !out && html`<div class="cine-task glass" onClick=${(e) => e.stopPropagation()}>
      <small>Your task</small><b>Find eco-friendly packaging at ${EVENT.name}</b>
      <span>Register for the show today, then bring back a shortlist of suppliers.</span>
      <button class="btn btn-primary" onClick=${leave}>Back to my desk to register →</button></div>`}
    ${!done && html`<button class="cine-skip" onClick=${(e) => { e.stopPropagation(); setI(99); }}>Skip scene ›</button>`}
    <div class="cine-fade passthrough"><div><b>Later that day</b><span>Back at your desk</span></div></div>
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
