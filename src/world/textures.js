// Procedural canvas textures: floors, signage, brand marks, animated screens and QR codes.
import * as THREE from 'three';
import qrcode from 'qrcode-generator';

export const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

export function toTexture(c, { repeat, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function noise(ctx, w, h, amount, alpha = 0.05) {
  for (let i = 0; i < amount; i++) {
    const v = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

// Polished concrete tiles, 4 tiles per texture repeat. Mid-grey, not near-white: a bright floor
// with no tonal range is most of what makes a render look like plastic.
export function floorTexture() {
  const N = 2048, T = N / 2; // 4 tiles per repeat, 1024 px per tile
  const [c, ctx] = canvas(N, N);
  ctx.fillStyle = '#868b92'; ctx.fillRect(0, 0, N, N);
  // Cloudy polish: broad, soft tonal drift (troweling marks), never a flat colour.
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * N, y = Math.random() * N, r = 120 + Math.random() * 520;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = Math.random() > 0.45 ? 255 : 40;
    g.addColorStop(0, `rgba(${v},${v},${v + 6},${0.025 + Math.random() * 0.045})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
  }
  // Fine aggregate: tiny, low-contrast flecks (the old coarse speckle read as noise).
  for (let i = 0; i < 160000; i++) {
    const v = Math.random() > 0.5 ? 235 : 55;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * N, Math.random() * N, 1, 1);
  }
  for (let i = 0; i < 2600; i++) { // occasional larger stones in the polished slab
    const v = 95 + Math.random() * 90;
    ctx.fillStyle = `rgba(${v},${v},${v + 4},${0.10 + Math.random() * 0.12})`;
    ctx.beginPath(); ctx.ellipse(Math.random() * N, Math.random() * N, 1 + Math.random() * 2.2, 1 + Math.random() * 1.6, Math.random() * 3, 0, 6.3); ctx.fill();
  }
  // Saw-cut joints: a dark groove with a faint bright lip (the normal map turns this into depth).
  for (let i = 0; i <= 2; i++) {
    for (const [col, w, off] of [['rgba(46,50,56,0.55)', 3, 0], ['rgba(255,255,255,0.10)', 1, 2.5]]) {
      ctx.fillStyle = col;
      ctx.fillRect(i * T - w / 2 + off, 0, w, N); ctx.fillRect(0, i * T - w / 2 + off, N, w);
    }
  }
  return toTexture(c, { repeat: [20, 15], aniso: 16 });
}

// Where the polish is worn: broad soft patches plus darker, rougher grout lines. Fed to the
// floor's roughnessMap so reflections of the roof lights break up instead of mirroring evenly.
export function floorRoughness() {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = '#4a4a4a'; ctx.fillRect(0, 0, 512, 512);     // mid roughness over the slab
  for (let i = 0; i < 70; i++) {
    const r = 40 + Math.random() * 170;
    const g = ctx.createRadialGradient(Math.random() * 512, Math.random() * 512, 0, Math.random() * 512, Math.random() * 512, r);
    const v = Math.random() > 0.5 ? 255 : 0;
    g.addColorStop(0, `rgba(${v},${v},${v},${0.05 + Math.random() * 0.16})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  }
  noise(ctx, 512, 512, 14000, 0.1);
  ctx.strokeStyle = 'rgba(235,235,235,0.9)'; ctx.lineWidth = 2;   // grout: rough, no reflection
  for (let i = 0; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(i * 256, 0); ctx.lineTo(i * 256, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * 256); ctx.lineTo(512, i * 256); ctx.stroke();
  }
  return toTexture(c, { repeat: [20, 15], srgb: false, aniso: 8 });
}

export function carpetTexture(hex, repeat = [1, 1]) {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = hex; ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 256, 9000, 0.12);
  return toTexture(c, { repeat });
}

export function wallTexture() {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = '#d9dde2'; ctx.fillRect(0, 0, 512, 512);
  noise(ctx, 512, 512, 6000, 0.04);
  ctx.fillStyle = 'rgba(80,90,100,0.25)';
  ctx.fillRect(0, 0, 3, 512); ctx.fillRect(0, 254, 512, 2);
  return toTexture(c, { repeat: [40, 4] });
}

// Generic sign: background, optional brand mark, title and subtitle.
export function signTexture({ w = 1024, h = 256, bg = '#0b1f3a', fg = '#ffffff', title = '', sub = '', accent = '#ff3d6e', align = 'center', titleSize, mark, markColor, stripe = true }) {
  const [c, ctx] = canvas(w, h);
  if (Array.isArray(bg)) {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]);
    ctx.fillStyle = g;
  } else ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (stripe) { ctx.fillStyle = accent; ctx.fillRect(0, h - h * 0.06, w, h * 0.06); }
  const ts = titleSize || Math.min(h * 0.42, (w * 1.6) / Math.max(6, title.length));
  let x = align === 'center' ? w / 2 : h * 0.3;
  if (mark) {
    const ms = h * 0.5;
    if (align === 'center') {
      ctx.font = `700 ${ts}px ${FONT}`;
      const tw = ctx.measureText(title).width;
      const total = ms + h * 0.15 + tw;
      drawMark(ctx, mark, w / 2 - total / 2 + ms / 2, h * (sub ? 0.42 : 0.47), ms, markColor || accent);
      x = w / 2 - total / 2 + ms + h * 0.15; ctx.textAlign = 'left';
    } else {
      drawMark(ctx, mark, h * 0.3 + ms / 2, h * 0.47, ms, markColor || accent);
      x = h * 0.3 + ms + h * 0.15; ctx.textAlign = 'left';
    }
  } else ctx.textAlign = align === 'center' ? 'center' : 'left';
  ctx.fillStyle = fg; ctx.textBaseline = 'middle';
  ctx.font = `700 ${ts}px ${FONT}`;
  ctx.fillText(title, x, h * (sub ? 0.4 : 0.47));
  if (sub) {
    ctx.globalAlpha = 0.8; ctx.font = `500 ${ts * 0.42}px ${FONT}`;
    ctx.fillText(sub, x, h * 0.72);
    ctx.globalAlpha = 1;
  }
  return toTexture(c);
}

export function drawMark(ctx, mark, cx, cy, size, color) {
  const r = size / 2;
  ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = size * 0.12;
  ctx.beginPath();
  switch (mark) {
    case 'circle': ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.fill(); break;
    case 'hex': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-r * 0.15, -r * 0.5, r * 0.3, r); break;
    case 'leaf': ctx.ellipse(0, 0, r * 0.5, r * 0.95, Math.PI / 4, 0, Math.PI * 2); ctx.fill(); break;
    case 'drop': ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.9, 0, r * 0.7, r, 0, r); ctx.bezierCurveTo(-r * 0.7, r, -r * 0.9, 0, 0, -r); ctx.fill(); break;
    case 'sun': ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.fillRect(Math.cos(a) * r * 0.7 - r * 0.08, Math.sin(a) * r * 0.7 - r * 0.08, r * 0.16, r * 0.16); } break;
    case 'triangle': ctx.moveTo(0, -r); ctx.lineTo(r * 0.95, r * 0.75); ctx.lineTo(-r * 0.95, r * 0.75); ctx.closePath(); ctx.fill(); break;
    case 'nexora': { // the show's logo: a hexagon with an "N" (same as the registration site)
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const P = [[0, -1], [0.8, -0.55], [0.8, 0.45], [0, 0.95], [-0.8, 0.45], [-0.8, -0.55]];
      P.forEach(([px, py], i) => (i ? ctx.lineTo(px * r, py * r) : ctx.moveTo(px * r, py * r))); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.17; ctx.beginPath();
      ctx.moveTo(-0.35 * r, 0.35 * r); ctx.lineTo(-0.35 * r, -0.35 * r); ctx.lineTo(0.35 * r, 0.35 * r); ctx.lineTo(0.35 * r, -0.35 * r); ctx.stroke();
      break;
    }
    case 'rx': ctx.font = `800 ${size * 0.8}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('RX', 0, 0); break;
  }
  ctx.restore();
}

// Large graphic for booth back walls.
export function boothWallTexture(b) {
  const [c, ctx] = canvas(1024, 512);
  const g = ctx.createLinearGradient(0, 0, 1024, 512);
  g.addColorStop(0, b.color); g.addColorStop(1, shade(b.color, -0.45));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(820, 260, 60 + i * 55, 0, Math.PI * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.stroke(); }
  ctx.globalAlpha = 1;
  drawMark(ctx, b.mark, 120, 120, 110, '#ffffff');
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = `700 64px ${FONT}`; ctx.fillText(b.name, 200, 120);
  ctx.font = `300 46px ${FONT}`; ctx.fillText(b.tagline, 70, 270);
  ctx.font = `600 26px ${FONT}`; ctx.globalAlpha = 0.85;
  ctx.fillText(b.category.toUpperCase() + '  ·  BOOTH ' + b.code, 70, 340);
  ctx.globalAlpha = 1;
  return toTexture(c);
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, bl = n & 255;
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(bl)).toString(16).slice(1);
}

// Animated booth screen: cycles product slides with a live ticker.
export function boothScreen(b) {
  const [c, ctx] = canvas(512, 288);
  const tex = toTexture(c);
  let slide = -1;
  return {
    texture: tex,
    update(t) {
      const s = Math.floor(t / 5) % (b.products.length + 1);
      const p = (t % 5) / 5;
      const g = ctx.createLinearGradient(0, 0, 512, 288);
      g.addColorStop(0, shade(b.color, -0.6)); g.addColorStop(1, shade(b.color, -0.2));
      ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 288);
      ctx.save(); ctx.globalAlpha = 0.18; ctx.translate(380 + Math.sin(t) * 10, 140);
      ctx.rotate(t * 0.4); drawMark(ctx, b.mark, 0, 0, 220, '#fff'); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      if (s === 0) {
        ctx.font = `700 40px ${FONT}`; ctx.fillText(b.name, 28, 110);
        ctx.font = `300 24px ${FONT}`; ctx.fillText(b.tagline, 28, 150);
      } else {
        const prod = b.products[s - 1];
        ctx.font = `600 16px ${FONT}`; ctx.globalAlpha = 0.7; ctx.fillText('FEATURED PRODUCT', 28, 70); ctx.globalAlpha = 1;
        ctx.font = `700 38px ${FONT}`; ctx.fillText(prod.name, 28, 115);
        ctx.font = `400 18px ${FONT}`;
        prod.specs.forEach((sp, i) => ctx.fillText('• ' + sp, 28, 152 + i * 26));
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 248, 512, 40);
      ctx.fillStyle = b.accent; ctx.fillRect(0, 246, 512 * p, 3);
      ctx.fillStyle = '#fff'; ctx.font = `600 15px ${FONT}`;
      const tick = `LIVE DEMOS 11:00 · 14:00 · 16:30   ·   SCAN THE QR AT THE COUNTER   ·   BOOTH ${b.code}   ·   `;
      const off = (t * 60) % 700;
      ctx.fillText(tick + tick, -off, 273);
      tex.needsUpdate = true;
      slide = s;
    },
  };
}

export function qrTexture(text, { fg = '#0b1f3a', label } = {}) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount();
  const cell = 8, pad = 4 * cell, size = n * cell + pad * 2;
  const lh = label ? 56 : 0;
  const [c, ctx] = canvas(size, size + lh);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size + lh);
  ctx.fillStyle = fg;
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) ctx.fillRect(pad + q * cell, pad + r * cell, cell, cell);
  if (label) {
    ctx.font = `700 26px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, size / 2, size + lh / 2 - 8);
  }
  const tex = toTexture(c, { aniso: 4 });
  tex.magFilter = THREE.NearestFilter;
  return { texture: tex, aspect: (size + lh) / size, dataURL: () => c.toDataURL() };
}

export function qrDataURL(text, scale = 8) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  return qr.createDataURL(scale, 4);
}

export function radialTexture(inner = 'rgba(0,0,0,0.55)', outer = 'rgba(0,0,0,0)') {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return toTexture(c, { srgb: false });
}

// Soft light pool cast on the floor by a lamp overhead. Painted with a falloff closer to a real
// luminaire than a plain gradient: a bright core, a long soft skirt, and nothing at the rim.
export function poolTexture(core = 1) {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(255,255,255,${core})`);
  g.addColorStop(0.28, `rgba(255,255,255,${core * 0.74})`);
  g.addColorStop(0.58, `rgba(255,255,255,${core * 0.27})`);
  g.addColorStop(0.82, `rgba(255,255,255,${core * 0.06})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return toTexture(c, { srgb: false });
}

// Ring decal for interaction radius.
export function ringTexture() {
  const [c, ctx] = canvas(256, 256);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(128, 128, 118, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([14, 16]); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(128, 128, 100, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(128, 128, 40, 128, 128, 124);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.22)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
  return toTexture(c, { srgb: false });
}

export function chevronTexture() {
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(20, 90); ctx.lineTo(64, 30); ctx.lineTo(108, 90); ctx.lineTo(86, 90); ctx.lineTo(64, 60); ctx.lineTo(42, 90); ctx.closePath(); ctx.fill();
  return toTexture(c, { srgb: false });
}
