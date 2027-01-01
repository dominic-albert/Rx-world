// Audience applause (procedural, no audio files), routed through the game's master volume.
// What makes it sound like a real room rather than a hiss:
//  - every clap is a sharp transient plus a short "body" resonance (cupped vs flat hands), and each
//    person keeps their own hand shape, tempo and loudness, drifting slightly as they clap;
//  - a handful of close neighbours are distinct and spread left/right, while the rest of the hall
//    blends into a dense, darker wash further away;
//  - people join within the first half-second, the crowd swells, then individuals stop one by one
//    (the last few stragglers are what make it believable);
//  - a theatre-sized reverb with a little pre-delay.
// Rendered into two stereo buffers in JS (near + far), so it's a couple of sources, not thousands.

const rnd = (a, b) => a + Math.random() * (b - a);

// One clap: broadband click + resonant body (RBJ band-pass run sample by sample).
function makeClap(sr, freq, q, bodyTau, clickTau) {
  const len = Math.floor(sr * 0.12), out = new Float32Array(len);
  const w = (2 * Math.PI * freq) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = al / a0, b2 = -al / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, peak = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr, att = Math.min(1, t / 0.0007);
    const n = Math.random() * 2 - 1;
    const x = n * att * Math.exp(-t / bodyTau);
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    const click = n * att * Math.exp(-t / clickTau);
    out[i] = y * 2.2 + click * 0.55;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < len; i++) out[i] /= peak || 1;
  return out;
}

// Mix one person's clapping into a stereo buffer.
function addPerson(L, R, sr, clap, { start, stop, rate, gain, pan, swing }) {
  const gl = Math.cos((pan + 1) * Math.PI / 4) * gain, gr = Math.sin((pan + 1) * Math.PI / 4) * gain;
  let t = start, r = rate, k = 0;
  while (t < stop) {
    // Loudness: settle in over the first claps, tail off over the last second.
    const env = Math.min(1, 0.45 + k * 0.18) * Math.min(1, (stop - t) / 0.9 + 0.25);
    const v = env * rnd(0.75, 1.1), at = Math.floor(t * sr);
    for (let i = 0; i < clap.length && at + i < L.length; i++) { const s = clap[i] * v; L[at + i] += s * gl; R[at + i] += s * gr; }
    r += rnd(-0.12, 0.12); r = Math.min(rate * 1.15, Math.max(rate * 0.85, r));   // tempo drifts a little
    t += (1 / r) * (k % 2 ? 1 + swing : 1 - swing) * rnd(0.94, 1.06);           // slight long-short lilt
    k++;
  }
}

export function playApplause(audio, { duration = 5.5, people = 120, level = 0.55 } = {}) {
  const ctx = audio?.ctx; if (!ctx || !audio.master) return;
  const sr = ctx.sampleRate, now = ctx.currentTime + 0.05, len = Math.floor(sr * (duration + 0.3));

  // A palette of hand shapes: low cupped "pop" to bright flat "slap".
  const palette = Array.from({ length: 14 }, (_, i) => {
    const cupped = i < 6;
    return makeClap(sr, cupped ? rnd(650, 1100) : rnd(1300, 2600), cupped ? rnd(4, 7) : rnd(2, 3.5), cupped ? rnd(0.010, 0.016) : rnd(0.006, 0.010), rnd(0.0015, 0.003));
  });
  const person = (near) => {
    const start = near ? rnd(0.05, 0.5) : rnd(0, 0.9);
    const quitEarly = Math.random() < 0.25;
    return {
      start,
      stop: duration * (quitEarly ? rnd(0.45, 0.7) : rnd(0.72, 0.98)),
      rate: rnd(3.4, 5.6), swing: rnd(0, 0.06),
      gain: near ? rnd(0.5, 1) : rnd(0.12, 0.3),
      pan: near ? rnd(-0.9, 0.9) : rnd(-0.6, 0.6),
    };
  };

  const near = ctx.createBuffer(2, len, sr), far = ctx.createBuffer(2, len, sr);
  const nearCount = 9, farCount = Math.max(20, people - nearCount);
  for (let p = 0; p < nearCount; p++) addPerson(near.getChannelData(0), near.getChannelData(1), sr, palette[(Math.random() * palette.length) | 0], person(true));
  for (let p = 0; p < farCount; p++) addPerson(far.getChannelData(0), far.getChannelData(1), sr, palette[(Math.random() * palette.length) | 0], person(false));
  // Normalise each layer so the level setting is predictable.
  for (const b of [near, far]) {
    let pk = 0; for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) pk = Math.max(pk, Math.abs(v));
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] /= pk || 1; }
  }

  // Room: theatre reverb (pre-delay, darker tail).
  const out = ctx.createGain(); out.gain.value = level; out.connect(audio.sfx || audio.master);
  const irLen = Math.floor(sr * 2.4), ir = ctx.createBuffer(2, irLen, sr), pre = Math.floor(sr * 0.018);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = pre; i < irLen; i++) { const t = (i - pre) / (irLen - pre); lp += ((Math.random() * 2 - 1) - lp) * (0.55 - t * 0.4); d[i] = lp * Math.pow(1 - t, 2.6); }
  }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet).connect(out);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;   // no boomy rumble
  hp.connect(out); hp.connect(verb);

  const nearSrc = ctx.createBufferSource(); nearSrc.buffer = near;
  const nearG = ctx.createGain(); nearG.gain.value = 0.55;
  nearSrc.connect(nearG).connect(hp);

  const farSrc = ctx.createBufferSource(); farSrc.buffer = far;
  const farLp = ctx.createBiquadFilter(); farLp.type = 'lowpass'; farLp.frequency.value = 3800; farLp.Q.value = 0.5;
  const farG = ctx.createGain(); farG.gain.value = 0.85;
  farSrc.connect(farLp).connect(farG).connect(hp);
  farG.connect(verb);                                                                   // the far crowd is mostly room

  nearSrc.start(now); farSrc.start(now);
  setTimeout(() => { try { out.disconnect(); } catch {} }, (duration + 3) * 1000);
}
