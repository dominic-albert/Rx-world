// Animated LED-wall content (canvas texture): rotating pages with a slow parallax gradient,
// a live clock and a scrolling ticker. Used for the entrance pylons and the hall's hanging screens.
import * as THREE from 'three';
import { FONT, drawMark } from './textures.js';
import { BOOTHS, EVENT } from '../data/booths.js';

const DEFAULT_PAGES = [
  { kicker: 'EXHIBITION DAY 1', title: 'Welcome to', title2: EVENT.name, sub: `${EVENT.hall} · Doors open 09:00`, mark: 'rx' },
  { kicker: 'TODAY · 14:00', title: 'Keynote', title2: 'The Future of Retail', sub: 'Conference Theatre · Hall A', mark: 'rx' },
  ...BOOTHS.map((b) => ({ kicker: `BOOTH ${b.code}`, title: b.name, title2: b.tagline, sub: b.category, color: b.color, mark: b.mark })),
  { kicker: 'RX NOW', title: 'Collect brochures', title2: 'Scan booth QR codes', sub: 'Open the RX Now app · Colleqt', mark: 'rx' },
];
const TICKER = `${EVENT.name}  ·  ${EVENT.dates}  ·  ${BOOTHS.length} exhibitors in ${EVENT.hall}  ·  Keynote 14:00 in the Conference Theatre  ·  Café & networking lounge open all day  ·  Free Wi-Fi: RXWORLD-GUEST  ·  `;

export function ledScreen({ w = 1024, h = 512, pages = DEFAULT_PAGES, ticker = TICKER, period = 6, portrait = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  let tickW = 0;
  const update = (t) => {
    const k = Math.floor(t / period) % pages.length, pg = pages[k];
    const local = (t % period) / period;
    const fade = Math.min(1, local * 8, (1 - local) * 8);
    const accent = pg.color || '#ff3d6e';
    // background: deep navy with a drifting colour bloom
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#07142a'); g.addColorStop(1, '#0e2550');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const bx = w * (0.3 + 0.4 * Math.sin(t * 0.21)), by = h * (0.4 + 0.2 * Math.cos(t * 0.17));
    const rg = x.createRadialGradient(bx, by, 0, bx, by, Math.max(w, h) * 0.7);
    rg.addColorStop(0, accent + '88'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, w, h);
    // diagonal light sweeps
    x.save(); x.globalAlpha = 0.07; x.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) { const sx = ((t * 60 + i * w * 0.4) % (w * 1.6)) - w * 0.3; x.beginPath(); x.moveTo(sx, 0); x.lineTo(sx + 80, 0); x.lineTo(sx - 120, h); x.lineTo(sx - 200, h); x.fill(); }
    x.restore();
    // page content
    x.save(); x.globalAlpha = fade;
    const s = portrait ? w / 512 : h / 512;
    const cx = portrait ? w / 2 : w * 0.08;
    x.textAlign = portrait ? 'center' : 'left'; x.textBaseline = 'alphabetic';
    if (pg.mark) drawMark(x, pg.mark, portrait ? w / 2 : w - h * 0.32, portrait ? h * 0.2 : h * 0.42, (portrait ? w * 0.4 : h * 0.46), pg.mark === 'rx' ? '#ff3d6e' : accent);
    const top = portrait ? h * 0.42 : h * 0.3;
    x.fillStyle = accent; x.font = `800 ${34 * s}px ${FONT}`; x.fillText(pg.kicker, cx, top);
    x.fillStyle = '#fff'; x.font = `800 ${(portrait ? 66 : 74) * s}px ${FONT}`; x.fillText(pg.title, cx, top + 88 * s, portrait ? w * 0.9 : w * 0.62);
    x.font = `700 ${(portrait ? 46 : 54) * s}px ${FONT}`; x.fillStyle = '#dfe8ff'; x.fillText(pg.title2, cx, top + 156 * s, portrait ? w * 0.9 : w * 0.62);
    x.font = `500 ${30 * s}px ${FONT}`; x.fillStyle = '#9fb3d1'; x.fillText(pg.sub, cx, top + 210 * s, portrait ? w * 0.9 : w * 0.62);
    x.restore();
    // clock + ticker bar
    const th = 54 * s;
    x.fillStyle = '#ff3d6e'; x.fillRect(0, h - th, w, th);
    x.font = `800 ${28 * s}px ${FONT}`; x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'middle';
    tickW ||= x.measureText(ticker).width;
    const off = -((t * 90 * s) % tickW);
    x.fillText(ticker, off, h - th / 2); x.fillText(ticker, off + tickW, h - th / 2);
    const mins = 52 + Math.floor(t / 60), hh = 8 + Math.floor(mins / 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    x.fillStyle = '#0b1f3a'; x.fillRect(w - 150 * s, h - th, 150 * s, th);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(clock, w - 75 * s, h - th / 2);
    // LED pixel grid
    x.fillStyle = 'rgba(0,0,0,0.18)';
    for (let yy = 0; yy < h; yy += 4) x.fillRect(0, yy, w, 1);
    texture.needsUpdate = true;
  };
  update(0);
  return { texture, update };
}

export function ledMaterial(texture) {
  return new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
}
