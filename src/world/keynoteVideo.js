// The keynote programme shown on the theatre's LED wall: two motion-graphics films, a live
// camera feed of the speaker (IMAG), and applause breaks in between. Drawn procedurally into a
// canvas (no video files), only while someone can see it.
import * as THREE from 'three';
import { canvas, toTexture, FONT, drawMark } from './textures.js';
import { SESSION } from '../data/booths.js';

// Timeline in seconds. `applause` segments make the audience clap.
export const PROGRAM = [
  { id: 'film1', from: 0, to: 12 },
  { id: 'welcome', from: 12, to: 15.5, applause: true },
  { id: 'live', from: 15.5, to: 26 },
  { id: 'film2', from: 26, to: 36 },
  { id: 'thanks', from: 36, to: 40, applause: true },
];
export const PROGRAM_SECONDS = PROGRAM[PROGRAM.length - 1].to;
export const segmentAt = (t) => PROGRAM.find((s) => t >= s.from && t < s.to) || PROGRAM[PROGRAM.length - 1];

const W = 1024, H = 576;
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

// Seeded network nodes drifting behind the titles.
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const NODES = Array.from({ length: 34 }, () => ({ x: rnd() * W, y: rnd() * H, a: rnd() * 6.28, s: 0.2 + rnd() * 0.5, r: 1.5 + rnd() * 2.5 }));

export function createKeynoteVideo() {
  const [c, x] = canvas(W, H);
  const tex = toTexture(c, { aniso: 4 });
  // Lower-third overlay for the live camera segment (transparent canvas over the camera feed).
  const [oc, ox] = canvas(W, H);
  const overlay = toTexture(oc, { aniso: 4 });

  function bg(t, a = '#0b1f3a', b = '#3b1a5a') {
    const g = x.createLinearGradient(0, 0, W, H);
    const k = 0.5 + 0.5 * Math.sin(t * 0.25);
    g.addColorStop(0, a); g.addColorStop(0.6 + k * 0.3, b); g.addColorStop(1, '#120a24');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // network
    x.strokeStyle = 'rgba(255,143,171,0.16)'; x.lineWidth = 1;
    const pts = NODES.map((n) => [n.x + Math.sin(t * n.s + n.a) * 40, n.y + Math.cos(t * n.s * 0.8 + n.a) * 28]);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
      if (dx * dx + dy * dy < 150 * 150) { x.beginPath(); x.moveTo(pts[i][0], pts[i][1]); x.lineTo(pts[j][0], pts[j][1]); x.stroke(); }
    }
    x.fillStyle = 'rgba(255,255,255,0.55)';
    pts.forEach(([px, py], i) => { x.beginPath(); x.arc(px, py, NODES[i].r, 0, 6.28); x.fill(); });
  }
  function brandBar(label) {
    x.fillStyle = '#ff3d6e'; x.fillRect(0, H - 18, W, 18);
    drawMark(x, 'rx', 62, 54, 52, '#ff3d6e');
    x.fillStyle = '#c9d6ea'; x.font = `500 18px ${FONT}`; x.textAlign = 'left';
    x.fillText(label, 104, 60);
  }
  const slideIn = (t, at) => ease((t - at) / 0.7);
  function text(str, px, py, size, weight, color, k) {
    x.globalAlpha = k; x.fillStyle = color; x.font = `${weight} ${size}px ${FONT}`;
    x.fillText(str, px + (1 - k) * 60, py); x.globalAlpha = 1;
  }

  const S = SESSION.slides;
  // Film 1: the opening titles, then the first two slides as kinetic type.
  function film1(t) {
    bg(t); brandBar(`${SESSION.type.toUpperCase()} · ${SESSION.time}`);
    if (t < 5.5) {
      const k = slideIn(t, 0.3);
      text(S[0].title, 70, 270, 66, 700, '#ffffff', k);
      text(S[0].points[0], 72, 330, 30, 400, '#ff8fab', slideIn(t, 1.1));
      text(S[0].points[1], 72, 372, 22, 400, '#c9d6ea', slideIn(t, 1.8));
      // underline sweep
      x.fillStyle = '#ff3d6e'; x.fillRect(72, 395, 420 * ease((t - 1.4) / 1.2), 4);
    } else {
      const u = t - 5.5;
      text(S[1].title, 70, 200, 52, 700, '#ffffff', slideIn(u, 0));
      S[1].points.forEach((p, i) => {
        const k = slideIn(u, 0.8 + i * 1.2);
        x.globalAlpha = k; x.fillStyle = '#ff3d6e'; x.beginPath(); x.arc(92, 270 + i * 64 - 9, 8, 0, 6.28); x.fill(); x.globalAlpha = 1;
        text(p, 118, 270 + i * 64, 32, 400, '#e6ecf5', k);
      });
    }
  }
  function card(t, big, small) {
    bg(t, '#1a0f33', '#0b1f3a'); brandBar(`${SESSION.type.toUpperCase()} · ${SESSION.time}`);
    x.textAlign = 'center';
    const k = ease(t / 0.8);
    x.globalAlpha = k; x.fillStyle = '#fff'; x.font = `700 64px ${FONT}`; x.fillText(big, W / 2, H / 2 - 6);
    x.fillStyle = '#ff8fab'; x.font = `400 26px ${FONT}`; x.fillText(small, W / 2, H / 2 + 44);
    x.globalAlpha = 1; x.textAlign = 'left';
  }
  // Film 2: the visitor journey drawn as an animated path (app → show floor → follow-up).
  function film2(t) {
    bg(t, '#0b1f3a', '#16324f'); brandBar('THE CONNECTED TRADE SHOW');
    const steps = [S[1].title, S[2].title, S[3].title];
    const X = [190, 512, 834], Y = 250;
    const prog = ease((t - 0.6) / 6.5);
    x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 6; x.beginPath(); x.moveTo(X[0], Y); x.lineTo(X[2], Y); x.stroke();
    x.strokeStyle = '#ff3d6e'; x.beginPath(); x.moveTo(X[0], Y); x.lineTo(X[0] + (X[2] - X[0]) * prog, Y); x.stroke();
    steps.forEach((s, i) => {
      const on = prog >= i / 2 - 0.001;
      x.fillStyle = on ? '#ff3d6e' : '#1f2d48'; x.beginPath(); x.arc(X[i], Y, 34, 0, 6.28); x.fill();
      x.fillStyle = '#fff'; x.font = `700 30px ${FONT}`; x.textAlign = 'center'; x.fillText(String(i + 1), X[i], Y + 11);
      x.globalAlpha = on ? 1 : 0.4; x.font = `600 22px ${FONT}`; x.fillText(s, X[i], Y + 80);
      x.globalAlpha = 1; x.textAlign = 'left';
    });
    const active = S[Math.min(3, 1 + Math.floor(prog * 2.999))];
    active.points.forEach((p, i) => text(p, 300, 410 + i * 40, 24, 400, '#c9d6ea', slideIn(t, 1 + i * 0.5 + Math.floor(prog * 2.999) * 2.2)));
  }
  function liveOverlay(t) {
    ox.clearRect(0, 0, W, H);
    ox.fillStyle = 'rgba(11,31,58,0.88)'; ox.fillRect(40, H - 130, 620, 88);
    ox.fillStyle = '#ff3d6e'; ox.fillRect(40, H - 130, 8, 88);
    ox.fillStyle = '#fff'; ox.font = `700 28px ${FONT}`; ox.fillText(SESSION.speaker.replace(/\s*\(.*\)$/, ''), 66, H - 92);
    ox.fillStyle = '#c9d6ea'; ox.font = `400 20px ${FONT}`; ox.fillText(SESSION.title.slice(0, 52), 66, H - 60);
    // LIVE tag
    ox.fillStyle = 'rgba(0,0,0,0.55)'; ox.fillRect(W - 140, 30, 104, 38);
    ox.fillStyle = Math.sin(t * 5) > 0 ? '#ff3d55' : '#7a1c2a'; ox.beginPath(); ox.arc(W - 118, 49, 8, 0, 6.28); ox.fill();
    ox.fillStyle = '#fff'; ox.font = `700 20px ${FONT}`; ox.fillText('LIVE', W - 100, 57);
    overlay.needsUpdate = true;
  }

  let lastDraw = -1, lastSeg = null, lastOverlay = -1;
  return {
    tex, overlay,
    /** Draw the frame for programme time t (seconds). Returns the current segment. */
    draw(t, { fps = 20, finished = false } = {}) {
      const seg = finished ? { id: 'done' } : segmentAt(t);
      const now = performance.now();
      if (seg.id === 'live') {
        if (now - lastOverlay > 250 || lastSeg !== 'live') { liveOverlay(t); lastOverlay = now; }
        lastSeg = 'live';
        return seg;
      }
      if (seg.id === lastSeg && now - lastDraw < 1000 / fps) return seg;
      lastDraw = now; lastSeg = seg.id;
      const u = t - (seg.from || 0);
      if (seg.id === 'film1') film1(u);
      else if (seg.id === 'film2') film2(u);
      else if (seg.id === 'welcome') card(u, 'Please welcome', SESSION.speaker.replace(/\s*\(.*\)$/, ''));
      else if (seg.id === 'thanks') card(u, 'Thank you!', 'Transcript & slides are on their way to RX Now');
      else card(2, 'Thank you!', 'Transcript & slides are ready in your RX Now app');
      tex.needsUpdate = true;
      return seg;
    },
  };
}

// Live camera on the speaker, rendered into a small target for the LED wall.
export function createImag() {
  // Linear target (r160 writes linear, untone-mapped colour into render targets).
  const rt = new THREE.WebGLRenderTarget(640, 360);
  const cam = new THREE.PerspectiveCamera(12.5, 16 / 9, 0.3, 16);
  return { rt, cam };
}
