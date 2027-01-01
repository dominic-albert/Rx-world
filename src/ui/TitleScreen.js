// Title flow UI: press start → cinematic (letterbox + captions, skippable) → main menu.
// Also the in-game pause menu, the shared settings panel and an optional FPS meter.
// Deliberately plain: the game logic lives in Game.js, so these screens can be restyled freely.
import { useEffect, useRef, useState } from 'preact/hooks';
import { html } from './html.js';
import { store, useStore } from '../state/store.js';
import { settings, useSettings, QUALITY } from '../state/settings.js';
import { EVENT } from '../data/booths.js';

const CAPTION_TEXT = {
  title: { big: 'RX WORLD EXPO 2026', small: `${EVENT.dates} · ${EVENT.hall}` },
  city: { small: 'Across the park, a visitor is getting ready for the show…' },
  desk: { small: 'It all starts at the office.' },
};

export function TitleScreen({ game }) {
  const s = useStore();
  if (s.titleStage === 'press') return html`<${PressStart} game=${game} />`;
  if (s.titleStage === 'cinematic') return html`<${Cinematic} game=${game} caption=${s.caption} />`;
  return html`<${MainMenu} game=${game} />`;
}

function PressStart({ game }) {
  useEffect(() => {
    const go = (e) => { if (e.type === 'keydown' && ['Tab', 'Meta', 'Alt', 'Control', 'Shift'].includes(e.key)) return; game.beginTitle(); };
    const t = setTimeout(() => { addEventListener('keydown', go, { once: true }); addEventListener('pointerdown', go, { once: true }); }, 300);
    return () => { clearTimeout(t); removeEventListener('keydown', go); removeEventListener('pointerdown', go); };
  }, []);
  return html`<div class="ts-press">
    <div class="ts-logo"><b>RX</b><span>WORLD EXPO</span></div>
    <div class="ts-press-hint">Press any key or click to start</div>
  </div>`;
}

function Cinematic({ game, caption }) {
  useEffect(() => {
    const skip = (e) => { if (e.type === 'pointerdown' || ['Space', 'Enter', 'Escape'].includes(e.code)) game.skipCinematic(); };
    addEventListener('keydown', skip); addEventListener('pointerdown', skip);
    return () => { removeEventListener('keydown', skip); removeEventListener('pointerdown', skip); };
  }, []);
  const c = caption && CAPTION_TEXT[caption];
  return html`<div class="ts-cine">
    <div class="ts-bar top"></div><div class="ts-bar bottom"></div>
    ${c && html`<div class="ts-caption ${c.big ? 'big' : ''}" key=${caption}>${c.big && html`<b>${c.big}</b>`}<span>${c.small}</span></div>`}
    <div class="ts-skip">Click or press Space to skip</div>
  </div>`;
}

function MainMenu({ game }) {
  useStore();
  const [view, setView] = useState('menu'); // menu | settings | controls | confirm
  const save = game.hasSave();
  const items = [
    save && { label: 'Continue', act: () => game.continueGame() },
    { label: save ? 'New game' : 'Start', act: () => (save ? setView('confirm') : game.newGame()) },
    { label: 'Settings', act: () => setView('settings') },
    { label: 'Replay intro', act: () => game.playIntro() },
    { label: 'Controls', act: () => setView('controls') },
  ].filter(Boolean);
  return html`<div class="ts-menu-wrap">
    <div class="ts-menu">
      <div class="ts-logo small"><b>RX</b><span>WORLD EXPO</span></div>
      ${view === 'menu' && html`<${MenuList} items=${items} game=${game} />`}
      ${view === 'confirm' && html`<div class="ts-confirm">
        <p>Start a new game? Your saved progress will be cleared.</p>
        <${MenuList} game=${game} items=${[{ label: 'Yes, start over', act: () => game.newGame() }, { label: 'Cancel', act: () => setView('menu') }]} />
      </div>`}
      ${view === 'settings' && html`<${SettingsPanel} onClose=${() => setView('menu')} />`}
      ${view === 'controls' && html`<${Controls} onClose=${() => setView('menu')} />`}
      <div class="ts-foot">Prototype · fictional exhibitors and sample content</div>
    </div>
  </div>`;
}

// Keyboard (↑/↓/Enter) and mouse navigable list of menu buttons.
function MenuList({ items, game }) {
  const [sel, setSelState] = useState(0);
  const ref = useRef(items); ref.current = items;
  const selRef = useRef(0);
  const setSel = (i) => { selRef.current = i; setSelState(i); };
  useEffect(() => {
    const onKey = (e) => {
      const n = ref.current.length;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { setSel((selRef.current + 1) % n); game.audio.hover(); e.preventDefault(); }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { setSel((selRef.current - 1 + n) % n); game.audio.hover(); e.preventDefault(); }
      if (e.code === 'Enter') { game.audio.click(); ref.current[selRef.current]?.act(); e.preventDefault(); }
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, []);
  return html`<div class="ts-list">${items.map((it, i) => html`
    <button class="ts-item ${i === sel ? 'sel' : ''}" onMouseEnter=${() => { if (i !== sel) { setSel(i); game.audio.hover(); } }} onClick=${() => { game.audio.click(); it.act(); }}>${it.label}</button>`)}
  </div>`;
}

export function SettingsPanel({ onClose }) {
  const st = useSettings();
  const row = (label, control) => html`<label class="ts-row"><span>${label}</span>${control}</label>`;
  const slider = (key, min, max, step, fmt = (v) => v) => html`<span class="ts-slider"><input type="range" min=${min} max=${max} step=${step} value=${st[key]} onInput=${(e) => settings.set({ [key]: +e.target.value })} /><em>${fmt(st[key])}</em></span>`;
  const toggle = (key) => html`<input type="checkbox" checked=${st[key]} onChange=${(e) => settings.set({ [key]: e.target.checked })} />`;
  return html`<div class="ts-settings">
    <h3>Settings</h3>
    ${row('Graphics quality', html`<span class="ts-seg">${QUALITY.map((q) => html`<button class=${st.quality === q ? 'on' : ''} onClick=${(e) => { e.preventDefault(); settings.set({ quality: q }); }}>${q[0].toUpperCase() + q.slice(1)}</button>`)}</span>`)}
    ${row('Field of view', slider('fov', 50, 75, 1, (v) => v + '°'))}
    ${row('Mouse sensitivity', slider('mouseSensitivity', 0.3, 2.5, 0.05, (v) => v.toFixed(2) + '×'))}
    ${row('Invert mouse Y', toggle('invertY'))}
    ${row('Sound effects & ambience', toggle('sound'))}
    ${row('Background music', toggle('music'))}
    ${row('Volume', slider('volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'))}
    ${row('Show FPS', toggle('showFps'))}
    ${row('Play intro on launch', toggle('playIntro'))}
    <p class="ts-note">Auto adjusts the render resolution to keep the frame rate smooth.</p>
    <div class="ts-actions"><button class="ts-item" onClick=${() => settings.reset()}>Reset</button><button class="ts-item sel" onClick=${onClose}>Done</button></div>
  </div>`;
}

function Controls({ onClose }) {
  const rows = [['W A S D', 'Move'], ['Shift', 'Jog'], ['Mouse', 'Look (click to lock, Esc releases)'], ['Wheel', 'Zoom'], ['E', 'Interact'], ['C', 'RX Now app'], ['F', 'Find exhibitor'], ['M', 'Map'], ['I', 'Collection'], ['Esc', 'Pause menu']];
  return html`<div class="ts-settings">
    <h3>Controls</h3>
    ${rows.map(([k, d]) => html`<div class="ts-row"><span>${d}</span><b class="ts-key">${k}</b></div>`)}
    <div class="ts-actions"><button class="ts-item sel" onClick=${onClose}>Back</button></div>
  </div>`;
}

export function PauseMenu({ game }) {
  const [view, setView] = useState('menu');
  const resume = () => store.set({ paused: false });
  return html`<div class="ts-pause">
    <div class="ts-menu">
      <div class="ts-logo small"><b>RX</b><span>PAUSED</span></div>
      ${view === 'menu' && html`<${MenuList} game=${game} items=${[
        { label: 'Resume', act: resume },
        { label: 'Settings', act: () => setView('settings') },
        { label: 'Controls', act: () => setView('controls') },
        { label: 'Return to checkpoint', act: () => { game.respawn(); resume(); } },
        { label: 'Main menu', act: () => game.toTitle() },
      ]} />`}
      ${view === 'settings' && html`<${SettingsPanel} onClose=${() => setView('menu')} />`}
      ${view === 'controls' && html`<${Controls} onClose=${() => setView('menu')} />`}
    </div>
  </div>`;
}

export function FpsMeter({ game }) {
  const st = useSettings();
  const ref = useRef();
  useEffect(() => {
    if (!st.showFps) return;
    const iv = setInterval(() => {
      const x = game.stats();
      if (ref.current) ref.current.textContent = `${Math.round(x.fps)} fps · ${x.pixelRatio.toFixed(2)}× · ${x.calls} draws`;
    }, 500);
    return () => clearInterval(iv);
  }, [st.showFps]);
  return st.showFps ? html`<div class="ts-fps passthrough" ref=${ref}>…</div>` : null;
}
