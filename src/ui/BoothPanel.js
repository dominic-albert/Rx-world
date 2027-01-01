// Booth information panel (opens beside the live 3D view) and the Colleqt scan flow (the collect feature in RX Now).
import { useEffect, useRef, useState } from 'preact/hooks';
import { html, Icon, Colleqt, fmtTime } from './html.js';
import { store, useStore } from '../state/store.js';
import { BOOTH_BY_ID, qrPayload, boothFromPayload } from '../data/booths.js';
import { collectFromBooth } from '../state/actions.js';
import { offerFor } from './RxNowApp.js';
import { qrDataURL, shade } from '../world/textures.js';

export function BoothPanel({ id }) {
  const s = useStore();
  const b = BOOTH_BY_ID[id];
  const [openProd, setOpenProd] = useState(0);
  const [scanning, setScanning] = useState(false);
  const item = s.collection.find((c) => c.boothId === id);
  const offer = (s.offers || []).find((o) => o.boothId === id);

  return html`
    <aside class="side-panel glass">
      <div class="panel-hero" style=${{ background: `linear-gradient(135deg, ${b.color}, ${shade(b.color, -0.55)})` }}>
        <button class="close-x" onClick=${() => store.set({ panel: null })} title="Close (E / Esc)">×</button>
        <div class="eyebrow">Booth ${b.code} · ${b.category}</div>
        <h2>${b.name}</h2>
        <p>${b.tagline}</p>
        <div class="tags">
          <span class="tag">Exhibitor</span>
          ${s.visited[id] ? html`<span class="tag" style="background:rgba(47,211,122,.3)">✓ Visited</span>` : html`<span class="tag">Not yet collected</span>`}
        </div>
      </div>
      <div class="panel-body">
        <section>
          <h4>Exhibitor profile</h4>
          <p>${b.about}</p>
        </section>
        <section>
          <h4>Products on show</h4>
          ${b.products.map((p, i) => html`
            <div class="product" onClick=${() => setOpenProd(openProd === i ? -1 : i)}>
              <b>${p.name}<span class="dim">${openProd === i ? '−' : '+'}</span></b>
              <p>${p.summary}</p>
              ${openProd === i && html`<ul>${p.specs.map((sp) => html`<li>${sp}</li>`)}</ul>`}
            </div>`)}
        </section>
        <section>
          <h4>Collect information</h4>
          ${item ? html`
            <div class="collect-card done">
              <div class="cc-top">
                <span class="cc-tick">${Icon.check}</span>
                <div class="cc-text">
                  <b>Brochure collected</b>
                  <small>${item.title}</small>
                  <small class="cc-where">Saved at ${fmtTime(item.collectedAt)} · ${item.method === 'camera' ? 'camera scan' : 'simulated scan'}</small>
                </div>
              </div>
              <button class="btn btn-ghost btn-sm cc-go" onClick=${() => store.set({ openItem: item.id })}>Open brochure</button>
            </div>` : html`
            <div class="collect-card">
              <div class="cc-top">
                <img class="cc-qr" src=${qrDataURL(qrPayload(b), 4)} alt="" />
                <div class="cc-text">
                  <b>Scan to collect the brochure</b>
                  <small>${b.brochure.title} · ${b.brochure.pages} pages</small>
                  <small class="cc-where"><${Colleqt} /> With Colleqt in RX Now · the code is on the ${b.code} counter</small>
                </div>
              </div>
              <button class="btn btn-primary cc-go" onClick=${() => store.set({ phone: true, phoneView: 'collect', phoneBooth: id })}>${Icon.camera} Scan with Nexora NOW</button>
              <button class="cc-cam" onClick=${() => setScanning(true)}>or use this device's camera</button>
            </div>`}
        </section>
        <section>
          <h4>Show offer</h4>
          <div class="collect-card ${offer ? 'done' : ''}">
            <div class="cc-top">
              <span class="cc-tick" style=${offer ? null : { background: b.color }}>${offer ? Icon.check : '%'}</span>
              <div class="cc-text"><b>${offerFor(b).title}</b><small>${offer ? 'Collected in Nexora NOW · show only' : 'Collect it in Nexora NOW, under Offers'}</small></div>
            </div>
            <button class="btn ${offer ? 'btn-ghost' : 'btn-primary'} btn-sm cc-go" onClick=${() => store.set({ phone: true, phoneView: 'offers', phoneBooth: null })}>${offer ? 'View my offers' : 'Collect a show offer'}</button>
          </div>
        </section>
      </div>
      <div class="panel-foot">
        <span><span class="kbd">E</span> or <span class="kbd">Esc</span> to resume exploring</span>
        <button class="btn btn-ghost btn-sm" onClick=${() => store.set({ panel: null })}>Back to hall</button>
      </div>
      ${scanning && html`<${ScanFlow} booth=${b} onClose=${() => setScanning(false)} />`}
    </aside>`;
}

function ScanFlow({ booth, onClose }) {
  const [mode, setMode] = useState('simulated'); // simulated (automatic) | camera | success
  const simTimer = useRef();
  const [status, setStatus] = useState({ text: '', err: false });
  const [item, setItem] = useState(null);
  const videoRef = useRef(), streamRef = useRef(), rafRef = useRef();
  const hasCamera = !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

  const stopCamera = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };
  useEffect(() => stopCamera, []);
  useEffect(() => {
    const onKey = (e) => { if (e.code === 'Escape') { e.stopPropagation(); stopCamera(); onClose(); } };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, []);

  const succeed = (method) => {
    stopCamera();
    setItem(collectFromBooth(booth, method));
    setMode('success');
  };

  const startCamera = async () => {
    setMode('camera'); setStatus({ text: 'Requesting camera access…' });
    let jsQR;
    try {
      [jsQR, streamRef.current] = await Promise.all([
        import('jsqr').then((m) => m.default || m.jsQR),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }),
      ]);
    } catch (e) {
      setStatus({ text: e?.name === 'NotAllowedError' ? 'Camera permission was denied. You can use the simulated scan instead.' : 'Camera unavailable on this device. You can use the simulated scan instead.', err: true });
      return;
    }
    const v = videoRef.current; v.srcObject = streamRef.current; await v.play().catch(() => {});
    setStatus({ text: `Point your camera at the ${booth.code} QR code.` });
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    let last = '';
    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      if (v.readyState < 2) return;
      const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
      cv.width = w; cv.height = h; ctx.drawImage(v, 0, 0, w, h);
      const res = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      if (!res || res.data === last) return;
      last = res.data;
      const match = boothFromPayload(res.data);
      if (match?.id === booth.id) succeed('camera');
      else if (match) setStatus({ text: `That code belongs to ${match.name} (${match.code}). Scan the code at this booth's counter.`, err: true });
      else setStatus({ text: `QR read, but it isn't an RX World booth code: “${res.data.slice(0, 60)}”`, err: true });
    };
    tick();
  };

  // Scanning starts automatically with an animation; a real camera scan is optional.
  const startSim = () => {
    setMode('simulated'); setStatus({ text: `Scanning the ${booth.code} counter QR code…` });
    clearTimeout(simTimer.current);
    simTimer.current = setTimeout(() => succeed('simulated'), 1900);
  };
  useEffect(() => { startSim(); return () => clearTimeout(simTimer.current); }, []);
  const toCamera = () => { clearTimeout(simTimer.current); startCamera(); };

  return html`
    <div class="scan-wrap">
      <button class="close-x" onClick=${() => { stopCamera(); onClose(); }}>×</button>
      ${(mode === 'camera' || mode === 'simulated') && html`
        <h3>${mode === 'camera' ? 'Camera scan' : 'RX Now · Colleqt scanning…'}</h3>
        <div class="dim" style="font-size:12px">${booth.name} · Booth ${booth.code}</div>
        <div class="viewfinder">
          ${mode === 'camera' ? html`<video ref=${videoRef} playsinline muted></video>` : html`<img src=${qrDataURL(qrPayload(booth), 6)} alt="Booth QR code" />`}
          <div class="corners"></div><div class="scanline"></div>
        </div>
        <div class="scan-status ${status.err ? 'err' : ''}">${status.text}</div>
        <div style="display:flex;gap:8px;justify-content:center">
          ${mode === 'camera' && html`<button class="btn btn-ghost btn-sm" onClick=${() => { stopCamera(); startSim(); }}>Back to automatic scan</button>`}
        </div>
        ${mode === 'simulated' && hasCamera && html`<button class="link" style="align-self:center;margin-top:10px;font-size:12px" onClick=${toCamera}>Scan a real QR with my camera instead</button>`}
        <div class="dim" style="margin-top:auto;font-size:11px;text-align:center">Prototype animation · no RX Now backend connected — items are kept in this browser session.</div>`}
      ${mode === 'success' && item && html`
        <div class="success-burst">
          <div class="check-circle"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></div>
          <h3>Scan successful</h3>
          <p class="muted" style="font-size:13px;margin:4px 0 0">Booth ${booth.code} marked as visited.</p>
          <div class="item-card">
            <div class="cover" style=${{ background: booth.color }}>PDF</div>
            <div><b style="font-size:14px">${item.title}</b><div class="dim" style="font-size:12px">${booth.name} · added to your collection</div>
              <div style="margin-top:6px"><span class="tag ${item.method === 'camera' ? 'ok' : 'sim'}">${item.method === 'camera' ? 'Camera scan' : 'Simulated scan'}</span></div></div>
          </div>
          <div style="display:flex;gap:8px;justify-content:center">
            <button class="btn btn-ghost" onClick=${() => store.set({ openItem: item.id })}>Open brochure</button>
            <button class="btn btn-primary" onClick=${() => store.set({ panel: null })}>Continue exploring</button>
          </div>
        </div>`}
    </div>`;
}
