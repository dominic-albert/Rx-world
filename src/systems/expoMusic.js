// Exhibition-day music: a different, livelier piece from the calm home / registration theme.
// Bright electric-piano chords, a walking bass, a soft kick and shaker groove at ~108 BPM over
// Fmaj9 – Dm9 – Bbmaj7 – C6/9. Plays on the expo grounds and in the hall; the home theme
// takes over again elsewhere. Rides on the game's music bus, so the scene levels, the volume
// setting and the conference "hush" all still apply. Procedural — no audio files.
import { store } from '../state/store.js';

const BPM = 108, BEAT = 60 / BPM, BAR = BEAT * 4;
const PROG = [
  { bass: 41, chord: [57, 60, 64, 67, 69] },   // Fmaj9
  { bass: 38, chord: [57, 60, 62, 65, 69] },   // Dm9
  { bass: 46, chord: [57, 58, 62, 65, 69] },   // Bbmaj7(add)
  { bass: 48, chord: [55, 60, 62, 64, 69] },   // C6/9
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function startExpoMusic(game) {
  const audio = game.audio;
  let bus = null, noise = null, bar = 0, next = 0, on = false;

  const setup = () => {
    const ctx = audio.ctx; if (!ctx || !audio.music) return false;
    bus = ctx.createGain(); bus.gain.value = 0;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200;
    bus.connect(tone).connect(audio.music);
    const len = ctx.sampleRate; noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    next = ctx.currentTime + 0.2;
    return true;
  };

  const ep = (ctx, t, f, dur, gain) => {   // electric piano: sine + soft bell partial, quick decay
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
    o1.type = 'sine'; o1.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 3.01; g2.gain.value = 0.18;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(g); o2.connect(g2).connect(g); g.connect(bus);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  };
  const bass = (ctx, t, f, dur, gain) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 420;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.015); g.gain.setTargetAtTime(gain * 0.5, t + 0.05, 0.15); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(lp).connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
  };
  const kick = (ctx, t, gain) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 0.32);
  };
  const shaker = (ctx, t, gain, dur = 0.05) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(), hp = ctx.createBiquadFilter();
    s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7000;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(hp).connect(g).connect(bus); s.start(t, Math.random() * 0.8, dur + 0.02);
  };

  const playBar = (ctx, t, i) => {
    const { bass: b, chord } = PROG[i % PROG.length];
    // Chords: syncopated stabs (1, the "and" of 2, 4) — light and upbeat.
    for (const at of [0, 1.5, 3]) for (const n of chord) ep(ctx, t + at * BEAT, hz(n), BEAT * (at === 3 ? 1.6 : 1.3), 0.016);
    // Melody sparkle: a short rising figure every other bar.
    if (i % 2 === 1) [chord[2] + 12, chord[3] + 12, chord[4] + 12, chord[3] + 12].forEach((n, k) => ep(ctx, t + (2 + k * 0.5) * BEAT, hz(n), 0.6, 0.014));
    // Walking bass.
    [0, 0, 7, 5].forEach((iv, k) => bass(ctx, t + k * BEAT, hz(b + iv - 12), BEAT * 0.9, 0.09));
    // Groove: soft kick on 1 and 3, shaker on eighths (accent off-beats).
    kick(ctx, t, 0.16); kick(ctx, t + 2 * BEAT, 0.12);
    for (let k = 0; k < 8; k++) shaker(ctx, t + k * BEAT / 2 + (k % 2 ? 0.012 : 0), k % 2 ? 0.05 : 0.025);
  };

  const fade = (node, v, time) => { const ctx = audio.ctx, n = ctx.currentTime; node.gain.cancelScheduledValues(n); node.gain.setValueAtTime(node.gain.value, n); node.gain.linearRampToValueAtTime(v, n + time); };

  setInterval(() => {
    if (!bus && !setup()) return;
    const ctx = audio.ctx;
    const want = store.get().phase === 'play';                // exhibition day: plaza + hall
    if (want !== on) {
      on = want;
      fade(bus, on ? 1 : 0, 3);
      if (audio.musicIn) fade(audio.musicIn, on ? 0 : 1, 3);   // calm home theme steps aside
      if (on) { bar = 0; next = Math.max(next, ctx.currentTime + 0.1); }
    }
    if (!on && bus.gain.value < 0.001) { next = ctx.currentTime + 0.1; return; }
    while (next < ctx.currentTime + 1.2) { playBar(ctx, next, bar++); next += BAR; }
  }, 250);
}
