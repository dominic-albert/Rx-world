// Radar + map. Collapsed: a round, heading-up radar (GTA style) over a pre-rendered town map,
// zooming in when you're inside Innovation Hall A. Expanded (M): the whole town north-up, or
// the hall floor plan where clicking a booth starts guided navigation.
import { useEffect, useRef, useState } from 'preact/hooks';
import { html } from './html.js';
import { store, useStore, toast } from '../state/store.js';
import { BOOTHS, BOOTH_BY_ID } from '../data/booths.js';
import { HALL } from '../world/Collision.js';
import { navigateTo } from '../state/actions.js';

const AREAS = [
  { label: 'CONFERENCE', minX: -15.8, maxX: 15.8, minZ: -29.8, maxZ: -15.8, color: 'rgba(150,110,230,.35)' },
  { label: 'CAFÉ', minX: 22, maxX: 37, minZ: 14.5, maxZ: 27, color: 'rgba(255,170,80,.28)' },
  { label: 'LOUNGE', minX: -37, maxX: -22, minZ: 14.5, maxZ: 27, color: 'rgba(80,200,170,.26)' },
];
const C = { road: '#4a5266', block: '#262b38', building: '#363e52', park: '#2f6a45', grass: '#2c5a3e', water: '#3a86a8', expo: '#ff3d6e', home: '#ffc94d', path: '#c9b98f' };
const EXPO_DOOR = { x: 0, z: 33 };

// Pre-render the town at 1 px per metre (× 2 for sharpness).
let baseCache = null;
function townBase(map) {
  if (baseCache) return baseCache;
  const { bounds: b } = map, k = 2;
  const W = (b.maxX - b.minX) * k, H = (b.maxZ - b.minZ) * k;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const X = (v) => (v - b.minX) * k, Z = (v) => (v - b.minZ) * k;
  x.fillStyle = C.road; x.fillRect(0, 0, W, H);
  for (const bl of map.blocks) {
    x.fillStyle = bl.type === 'park' ? C.park : bl.type === 'green' ? C.grass : bl.type === 'home' ? '#2c3a35' : bl.type === 'expo' ? '#3a2d3a' : C.block;
    x.fillRect(X(bl.x0), Z(bl.z0), (bl.x1 - bl.x0) * k, (bl.z1 - bl.z0) * k);
  }
  // park details
  const p = map.park;
  x.strokeStyle = C.path; x.lineWidth = 6 * k; x.beginPath(); x.moveTo(X(0), Z(p.z0)); x.lineTo(X(0), Z(p.z1)); x.stroke();
  x.lineWidth = 3 * k; x.beginPath(); x.moveTo(X(p.x0), Z(map.fountain.z)); x.lineTo(X(p.x1), Z(map.fountain.z)); x.stroke();
  x.fillStyle = C.path; x.beginPath(); x.arc(X(map.fountain.x), Z(map.fountain.z), 16 * k, 0, 7); x.fill();
  x.fillStyle = C.water; x.beginPath(); x.arc(X(map.fountain.x), Z(map.fountain.z), 6 * k, 0, 7); x.fill();
  x.beginPath(); x.ellipse(X(map.pond.x), Z(map.pond.z), map.pond.rx * k, map.pond.rz * k, 0, 0, 7); x.fill();
  // buildings
  x.fillStyle = C.building;
  for (const bd of map.buildings) x.fillRect(X(bd.x0), Z(bd.z0), (bd.x1 - bd.x0) * k, (bd.z1 - bd.z0) * k);
  // trees
  x.fillStyle = 'rgba(120,200,110,.35)';
  for (const [tx, tz] of map.trees) { x.beginPath(); x.arc(X(tx), Z(tz), 2.2 * k, 0, 7); x.fill(); }
  // expo + home
  const e = map.expo;
  x.fillStyle = 'rgba(255,61,110,.85)'; x.fillRect(X(e.x0), Z(e.z0), (e.x1 - e.x0) * k, (e.z1 - e.z0) * k);
  x.fillStyle = '#fff'; x.font = `800 ${16 * k}px sans-serif`; x.textAlign = 'center'; x.fillText('NEXORA EXPO', X(0), Z(4));
  x.fillStyle = C.home; x.fillRect(X(-5.8), Z(267.9), 7.6 * k, 7.9 * k);
  baseCache = { canvas: c, k };
  return baseCache;
}

function districtName(p, where) {
  if (where === 'hall') return 'Innovation Hall A';
  if (Math.abs(p.x) < 54 && p.z > -64 && p.z < 64) return 'Nexora Expo · Plaza';
  if (Math.abs(p.x) < 54 && p.z > 76 && p.z < 244) return 'Central Park';
  if (Math.abs(p.x) < 54 && p.z > 250 && p.z < 334) return 'Linden Street · Home';
  if (p.z > 250) return 'Southside';
  if (p.z < -64) return 'Harbour District';
  return p.x > 0 ? 'East Market' : 'Old Town';
}

function drawHallDetail(ctx, game, st, s, big) {
  // s: px per metre; drawn in world coordinates (caller set up the transform)
  ctx.fillStyle = '#1e2436'; ctx.fillRect(HALL.minX, HALL.minZ, HALL.maxX - HALL.minX, HALL.maxZ - HALL.minZ);
  ctx.fillStyle = '#2c3550';
  ctx.fillRect(-4, -12, 8, 34); ctx.fillRect(-39, -2.5, 78, 4); ctx.fillRect(-30, 13, 60, 3);
  for (const a of AREAS) {
    ctx.fillStyle = a.color; ctx.fillRect(a.minX, a.minZ, a.maxX - a.minX, a.maxZ - a.minZ);
  }
  for (const g of game.__boothGeo ||= game.boothGeometry()) {
    const b = BOOTH_BY_ID[g.id];
    ctx.globalAlpha = st.visited[g.id] ? 0.55 : 0.95;
    ctx.fillStyle = b.color; ctx.fillRect(g.minX, g.minZ, g.maxX - g.minX, g.maxZ - g.minZ);
    ctx.globalAlpha = 1;
    if (st.navTarget === g.id) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / s; ctx.strokeRect(g.minX - 0.6, g.minZ - 0.6, g.maxX - g.minX + 1.2, g.maxZ - g.minZ + 1.2); }
    if (big) {
      ctx.save(); ctx.translate((g.minX + g.maxX) / 2, (g.minZ + g.maxZ) / 2); ctx.scale(1 / s, 1 / s);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '800 13px sans-serif'; ctx.fillText(b.code, 0, -2);
      ctx.font = '500 10px sans-serif'; ctx.fillText(b.name, 0, 12);
      if (st.visited[g.id]) { ctx.fillStyle = '#2fd37a'; ctx.beginPath(); ctx.arc(26, -18, 6, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }
  ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); ctx.arc(0, 16.8, 1.4, 0, 7); ctx.fill();
  const path = st.navTarget && game.navigation.path;
  if (path) {
    ctx.strokeStyle = '#ff3d6e'; ctx.lineWidth = 2.5 / s; ctx.setLineDash([4 / s, 3 / s]);
    ctx.beginPath(); path.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z))); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  for (const a of game.attendees.list) ctx.fillRect(a.lod.position.x - 0.4, a.lod.position.z - 0.4, 0.8, 0.8);
}

function drawArrow(ctx, size) {
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ff3d6e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -7 * size); ctx.lineTo(5 * size, 5 * size); ctx.lineTo(0, 2.5 * size); ctx.lineTo(-5 * size, 5 * size); ctx.closePath(); ctx.stroke(); ctx.fill();
}

export function Minimap({ game }) {
  const s = useStore();
  const ref = useRef(), labelRef = useRef();
  const expanded = s.mapExpanded;
  const [view, setView] = useState(null); // expanded view: 'town' | 'hall'
  const mode = view || (s.where === 'hall' ? 'hall' : 'town');

  // ---------- collapsed radar ----------
  useEffect(() => {
    if (expanded || s.radarHidden) return;
    const cv = ref.current, ctx = cv.getContext('2d');
    const D = 136, R = D / 2, dpr = Math.min(2, devicePixelRatio);
    cv.width = D * dpr; cv.height = D * dpr; cv.style.width = D + 'px'; cv.style.height = D + 'px';
    const base = townBase(game.town.map), b = game.town.map.bounds;
    let raf, zoom = 0.75;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const st = store.get(), p = game.getPose();
      const want = st.where === 'hall' ? 2.6 : 0.75 + Math.min(0.35, (game.player.speed < 0.2 ? 0.25 : 0));
      zoom += (want - zoom) * 0.08;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, D, D);
      ctx.save();
      ctx.beginPath(); ctx.arc(R, R, R - 3, 0, 7); ctx.clip();
      ctx.fillStyle = '#1a1f2b'; ctx.fillRect(0, 0, D, D);
      ctx.translate(R, R + 18); ctx.rotate(p.camYaw); ctx.scale(zoom, zoom); ctx.translate(-p.x, -p.z);
      ctx.drawImage(base.canvas, b.minX, b.minZ, base.canvas.width / base.k, base.canvas.height / base.k);
      if (st.where === 'hall' || zoom > 1.4) drawHallDetail(ctx, game, st, zoom, false);
      ctx.restore();
      if (labelRef.current && (game.frameNo & 15) === 0) labelRef.current.firstChild.textContent = districtName(p, st.where);
      // objective blip (expo entrance until you're in), clamped to the rim
      const j = st.journey;
      const target = st.where !== 'hall' && !j.entered ? EXPO_DOOR : null;
      if (target) {
        const dx = target.x - p.x, dz = target.z - p.z, ca = Math.cos(p.camYaw), sa = Math.sin(p.camYaw);
        let sx = (dx * ca - dz * sa) * zoom, sy = (dx * sa + dz * ca) * zoom + 18;
        const d = Math.hypot(sx, sy), lim = R - 14;
        const out = d > lim;
        if (out) { sx *= lim / d; sy *= lim / d; }
        ctx.save(); ctx.translate(R + sx, R + sy);
        if (out) { ctx.rotate(Math.atan2(sy, sx) + Math.PI / 2); ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill(); }
        else { ctx.fillStyle = '#ff3d6e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = '800 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('RX', 0, 3); }
        ctx.restore();
      }
      // home blip
      {
        const dx = -2 - p.x, dz = 271.8 - p.z, ca = Math.cos(p.camYaw), sa = Math.sin(p.camYaw);
        let sx = (dx * ca - dz * sa) * zoom, sy = (dx * sa + dz * ca) * zoom + 18;
        const d = Math.hypot(sx, sy), lim = R - 12;
        if (d > lim) { sx *= lim / d; sy *= lim / d; }
        ctx.save(); ctx.translate(R + sx, R + sy); ctx.fillStyle = '#ffc94d'; ctx.strokeStyle = '#1a1f2b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(6, 0); ctx.lineTo(4, 0); ctx.lineTo(4, 5); ctx.lineTo(-4, 5); ctx.lineTo(-4, 0); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      // player
      ctx.save(); ctx.translate(R, R + 18); ctx.rotate(Math.PI - p.yaw + p.camYaw); drawArrow(ctx, 1.15); ctx.restore();
      // north marker on the rim
      const na = -Math.PI / 2 + p.camYaw;
      ctx.save(); ctx.translate(R + Math.cos(na) * (R - 11), R + Math.sin(na) * (R - 11));
      ctx.fillStyle = '#0d1018'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '800 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', 0, 0.5); ctx.restore();
      // rim
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(R, R, R - 3, 0, 7); ctx.stroke();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [expanded, !!s.radarHidden]);

  // ---------- expanded map ----------
  useEffect(() => {
    if (!expanded) return;
    const cv = ref.current, ctx = cv.getContext('2d');
    const W = Math.min(innerWidth - 80, 900), H = Math.min(innerHeight - 220, 640), dpr = Math.min(2, devicePixelRatio);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const base = townBase(game.town.map), b = game.town.map.bounds;
    let raf;
    const fit = mode === 'hall'
      ? { minX: HALL.minX - 2, maxX: HALL.maxX + 2, minZ: HALL.minZ - 2, maxZ: HALL.maxZ + 6 }
      : { minX: -260, maxX: 260, minZ: -120, maxZ: 380 };
    const sc = Math.min(W / (fit.maxX - fit.minX), H / (fit.maxZ - fit.minZ));
    const ox = (W - (fit.maxX - fit.minX) * sc) / 2 - fit.minX * sc, oz = (H - (fit.maxZ - fit.minZ) * sc) / 2 - fit.minZ * sc;
    cv.__toWorld = (px, py) => [(px - ox) / sc, (py - oz) / sc];
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const st = store.get(), p = game.getPose();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#141824'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(ox, oz); ctx.scale(sc, sc);
      ctx.drawImage(base.canvas, b.minX, b.minZ, base.canvas.width / base.k, base.canvas.height / base.k);
      if (mode === 'hall') drawHallDetail(ctx, game, st, sc, true);
      else if (!st.journey.entered && st.where !== 'hall') {
        ctx.strokeStyle = '#ff3d6e'; ctx.lineWidth = 3 / sc; ctx.setLineDash([8 / sc, 6 / sc]);
        ctx.beginPath(); ctx.moveTo(p.x, p.z); ctx.lineTo(EXPO_DOOR.x, EXPO_DOOR.z); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
      // labels
      if (mode === 'town') {
        const lab = (t, x, z, c = '#fff') => { ctx.fillStyle = 'rgba(10,12,20,.7)'; const tx = ox + x * sc, ty = oz + z * sc; ctx.font = '800 12px sans-serif'; const w = ctx.measureText(t).width + 14; ctx.beginPath(); ctx.roundRect(tx - w / 2, ty - 11, w, 22, 11); ctx.fill(); ctx.fillStyle = c; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, tx, ty + 0.5); };
        lab('NEXORA EXPO', 0, -44, '#ff8fab'); lab('CENTRAL PARK', 0, 120, '#9be3a6'); lab('HOME', -2, 292, '#ffc94d'); lab('METRO', 150, 20, '#cfd6e6');
      }
      ctx.save(); ctx.translate(ox + p.x * sc, oz + p.z * sc); ctx.rotate(Math.PI - p.yaw); drawArrow(ctx, 1.6); ctx.restore();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [expanded, mode]);

  const onClick = (e) => {
    if (!expanded) { store.set({ phone: true, phoneView: 'map', phoneBooth: null }); return; } // the map lives in the app
    if (mode !== 'hall') return;
    const r = ref.current.getBoundingClientRect();
    const [x, z] = ref.current.__toWorld(e.clientX - r.left, e.clientY - r.top);
    const hit = (game.__boothGeo ||= game.boothGeometry()).find((g) => x > g.minX && x < g.maxX && z > g.minZ && z < g.maxZ);
    if (hit) go(hit.id);
  };
  const go = (id) => {
    if (store.get().where !== 'hall') { toast('Head inside Innovation Hall A first — then guidance can take you to the booth', 'info', 3600); return; }
    navigateTo(id);
  };

  if (!expanded && s.radarHidden) {
    return html`<button class="radar-pill glass" onClick=${() => store.set({ radarHidden: false })} title="Show the map">⌖ <span>Map</span> ▴</button>`;
  }
  if (!expanded) {
    return html`<div class="radar">
      <button class="radar-min" onClick=${() => store.set({ radarHidden: true })} title="Collapse the map" aria-label="Collapse the map">–</button>
      <canvas ref=${ref} onClick=${onClick} title="Open the map in RX Now (M)"></canvas>
      <div class="radar-label" ref=${labelRef}><span>${districtName(game.getPose(), s.where)}</span></div>
    </div>`;
  }
  return html`
    <div class="overlay-dim" onClick=${() => { store.set({ mapExpanded: false }); setView(null); }}></div>
    <div class="bigmap glass">
      <div class="map-head">
        <div class="seg">
          <button class=${mode === 'town' ? 'on' : ''} onClick=${() => setView('town')}>Town</button>
          <button class=${mode === 'hall' ? 'on' : ''} onClick=${() => setView('hall')}>Hall A</button>
        </div>
        <span class="dim">${mode === 'hall' ? 'Click a booth to get directions' : 'Follow the pink line to the expo'}</span>
        <button class="close-x" onClick=${() => { store.set({ mapExpanded: false }); setView(null); }}>×</button>
      </div>
      <canvas ref=${ref} onClick=${onClick}></canvas>
      ${mode === 'hall' && html`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
        ${BOOTHS.map((b) => html`<button class="chip ${s.navTarget === b.id ? 'on' : ''}" onClick=${() => go(b.id)}>${b.code} ${b.name}${s.visited[b.id] ? ' ✓' : ''}</button>`)}
      </div>`}
      ${mode === 'town' && html`<div class="legend"><span><i style="background:#ff3d6e"></i>Nexora Expo</span><span><i style="background:#ffc94d"></i>Home</span><span><i style="background:#2f6a45"></i>Park</span><span><i style="background:#3a86a8"></i>Water</span></div>`}
    </div>`;
}
