// Audience applause (procedural, no audio files): many people clapping at slightly different
// rates, swelling and then dying away, in a roomy theatre. Routed through the game's master
// volume. Used when the visitor walks into the conference theatre after scanning their badge.
export function playApplause(audio, { duration = 5.5, people = 34, level = 0.55 } = {}) {
  const ctx = audio?.ctx; if (!ctx || !audio.master) return;
  const now = ctx.currentTime + 0.05;

  // One short noise burst = one clap (a few variants so it isn't machine-like).
  const claps = [0, 1, 2, 3].map((v) => {
    const len = Math.floor(ctx.sampleRate * (0.045 + v * 0.008)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2 + v * 0.6) * (t < 0.04 ? t / 0.04 : 1); }
    return b;
  });

  // Room: band-limited, a short reverb tail, overall swell envelope.
  const out = ctx.createGain(); out.gain.value = 0; out.connect(audio.master);
  const swell = [[0, 0], [0.5, level * 0.75], [1.3, level], [duration * 0.62, level * 0.85], [duration, 0]];
  out.gain.setValueAtTime(0, now);
  for (const [t, v] of swell.slice(1)) out.gain.linearRampToValueAtTime(v, now + t);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.55;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
  const irLen = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3); }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.35;
  bp.connect(lp); lp.connect(out); lp.connect(verb).connect(wet).connect(out);

  // Each person claps at their own tempo with human timing jitter, spread across the stereo field.
  for (let p = 0; p < people; p++) {
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain(); g.gain.value = 0.25 + Math.random() * 0.35;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan).connect(bp); } else g.connect(bp);
    const rate = 3.6 + Math.random() * 2.2;                     // claps per second
    const start = Math.random() * 0.6, stop = duration * (0.7 + Math.random() * 0.3);
    for (let t = start; t < stop; t += (1 / rate) * (0.88 + Math.random() * 0.24)) {
      const s = ctx.createBufferSource(); s.buffer = claps[(Math.random() * claps.length) | 0];
      s.playbackRate.value = 0.85 + Math.random() * 0.35;
      s.connect(g); s.start(now + t);
    }
  }
  setTimeout(() => { try { out.disconnect(); } catch {} }, (duration + 2.5) * 1000);
}
