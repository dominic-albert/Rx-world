// Visitor badges: QR payload format and a downloadable badge image.
// The QR carries only the badge ID, never personal data. Nothing is sent to a server.
import qrcode from 'qrcode-generator';
import { EVENT } from '../data/booths.js';

export const badgePayload = (badgeId) => `RXWORLD:BADGE:${badgeId}`;
export const badgeIdFromPayload = (text) => (/^RXWORLD:BADGE:(VIS-\d{6})$/.exec((text || '').trim()) || [])[1] || null;

// Renders the visitor badge (with its QR code) to a PNG and triggers a download.
export function downloadBadge(reg) {
  const W = 720, H = 1040;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const F = "'Helvetica Neue', Arial, sans-serif";
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#0b1f3a'; x.fillRect(0, 0, W, 210);
  x.fillStyle = '#ff3d6e'; x.fillRect(0, 210, W, 14);
  x.fillStyle = '#ff3d6e'; x.font = `800 64px ${F}`; x.fillText('RX', 48, 110);
  x.fillStyle = '#ffffff'; x.font = `300 44px ${F}`; x.fillText('WORLD EXPO 2026', 150, 108);
  x.font = `400 24px ${F}`; x.fillStyle = '#c9d6ea'; x.fillText(`${EVENT.hall} · ${EVENT.dates}`, 48, 160);
  x.fillStyle = '#0b1f3a'; x.font = `800 26px ${F}`;
  x.fillRect(48, 270, 170, 48); x.fillStyle = '#fff'; x.fillText('VISITOR', 70, 303);
  x.fillStyle = '#0b1f3a'; x.font = `700 60px ${F}`; x.fillText(`${reg.firstName}`, 48, 400);
  x.fillText(`${reg.lastName}`, 48, 466);
  x.font = `400 30px ${F}`; x.fillStyle = '#4a5a72'; x.fillText(reg.jobTitle, 48, 520);
  x.font = `700 32px ${F}`; x.fillStyle = '#0b1f3a'; x.fillText(reg.company, 48, 566);
  x.font = `400 24px ${F}`; x.fillStyle = '#6b7a90'; x.fillText(reg.country, 48, 604);
  const qr = qrcode(0, 'M'); qr.addData(badgePayload(reg.badgeId)); qr.make();
  const n = qr.getModuleCount(), size = 300, cell = Math.floor(size / (n + 8)), q0 = (W - cell * (n + 8)) / 2, top = 650;
  x.fillStyle = '#fff'; x.fillRect(q0, top, cell * (n + 8), cell * (n + 8));
  x.fillStyle = '#0b1f3a';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) x.fillRect(q0 + (k + 4) * cell, top + (r + 4) * cell, cell, cell);
  x.font = `600 22px ${F}`; x.fillStyle = '#6b7a90'; x.textAlign = 'center';
  x.fillText(`Badge ${reg.badgeId} · scan at the welcome gate`, W / 2, top + cell * (n + 8) + 36);
  const a = document.createElement('a');
  a.download = `rx-world-badge-${reg.badgeId}.png`;
  a.href = c.toDataURL('image/png');
  a.click();
}
