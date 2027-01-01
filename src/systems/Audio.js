// Procedural sound (Web Audio, no files): gentle background music, wind for the flythrough, room
// tone in the office, crowd murmur in the hall, footsteps and small UI cues. No voice-overs. Audio starts on the first click or
// key press, as browsers require.

function noiseBuffer(ctx, seconds, kind) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else if (kind === 'pink') { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 1.8; }
    else d[i] = w;
  }
  return buf;
}

const BAR = 4 * 60 / 70; // 70 bpm, 4/4
const PROG = [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 50, 52, 57]];

export class AudioFX {
  constructor() {
    this.ctx = null; this.volume = 0.7; this.layers = {}; this.scene = null;
    const unlock = () => this.unlock();
    addEventListener('pointerdown', unlock, { once: true, capture: true });
    addEventListener('keydown', unlock, { once: true, capture: true });
  }

  unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    // Two buses under the master so the settings can silence sound effects / ambience and the
    // background music on their own. Everything non-musical goes through `sfx`.
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.soundOn === false ? 0 : 1; this.sfx.connect(this.master);
    this.musicOut = ctx.createGain(); this.musicOut.gain.value = this.musicOn === false ? 0 : 1; this.musicOut.connect(this.master);
    this.buffers = { white: noiseBuffer(ctx, 2, 'white'), pink: noiseBuffer(ctx, 4, 'pink'), brown: noiseBuffer(ctx, 4, 'brown') };
    // Persistent layers whose gains are faded between scenes.
    this.layers.wind = this.loop('pink', 'lowpass', 600, 0.6);
    this.layers.room = this.loop('brown', 'lowpass', 320, 0.7);
    this.layers.crowd = this.loop('pink', 'bandpass', 520, 0.9);
    this.layers.hum = this.loop('brown', 'lowpass', 140, 0.7);
    this.layers.traffic = this.loop('brown', 'lowpass', 240, 0.5);
    // Slow swell on the crowd murmur
    const crowd = this.layers.crowd, swell = ctx.createGain();
    crowd.filter.disconnect(); crowd.filter.connect(swell).connect(crowd.gain);
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    lfo.frequency.value = 0.13; lfoGain.gain.value = 0.3; lfo.connect(lfoGain).connect(swell.gain); lfo.start();
    this.startMusic();
    if (this.scene) this.setScene(this.scene, true);
  }

  // --- dialogue -------------------------------------------------------------------------------
  // Voice lines are files (MP3): decoded once, played on a bus under the sound-effects switch.
  async loadVoice(url) {
    this.voices ||= new Map();
    if (!this.voices.has(url)) this.voices.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }));
    const data = await this.voices.get(url);
    if (!this.ctx) return null;
    this.decoded ||= new Map();
    if (!this.decoded.has(url)) this.decoded.set(url, this.ctx.decodeAudioData(data.slice(0)));
    return this.decoded.get(url);
  }

  /** Plays a decoded line; returns { time() (s since start), stop() } and calls onEnd when done. */
  playVoice(buffer, onEnd) {
    const ctx = this.ctx;
    if (!this.voiceBus) { this.voiceBus = ctx.createGain(); this.voiceBus.gain.value = 1.15; this.voiceBus.connect(this.sfx); }
    const src = ctx.createBufferSource(); src.buffer = buffer; src.connect(this.voiceBus);
    const t0 = ctx.currentTime + 0.03; let stopped = false;
    src.onended = () => { if (!stopped) onEnd?.(); };
    src.start(t0);
    return { time: () => Math.max(0, ctx.currentTime - t0), stop: () => { stopped = true; try { src.stop(); } catch {} } };
  }

  loop(kind, type, freq, q) {
    const src = this.ctx.createBufferSource(); src.buffer = this.buffers[kind]; src.loop = true;
    const filter = this.ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfx); src.start();
    return { src, filter, gain };
  }

  fade(layer, value, time = 1.2) {
    const l = this.layers[layer]; if (!l) return;
    const g = l.gain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(value, now + time);
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  // Settings switches. Both stay off across scene changes; the audio graph keeps running so
  // turning one back on is instant.
  _switch(node, on) { if (node) node.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.04); }
  setSoundOn(on) { this.soundOn = on; this._switch(this.sfx, on); }
  setMusicOn(on) { this.musicOn = on; this._switch(this.musicOut, on); }

  // 'city' (flythrough), 'street' (walking in town), 'office', 'hall' or 'silent'
  setScene(name, instant) {
    this.scene = name;
    if (!this.ctx) return;
    const t = instant ? 0.05 : 1.5;
    const mix = { city: { wind: 0.16, room: 0, crowd: 0, hum: 0, traffic: 0.05 }, street: { wind: 0.04, room: 0, crowd: 0.035, hum: 0, traffic: 0.07 }, office: { wind: 0, room: 0.05, crowd: 0, hum: 0, traffic: 0.03 }, hall: { wind: 0, room: 0, crowd: 0.07, hum: 0.04, traffic: 0 }, silent: { wind: 0, room: 0, crowd: 0, hum: 0, traffic: 0 } }[name];
    for (const k in mix) this.fade(k, mix[k], t);
    this.setMusicLevel({ city: 0.6, office: 0.55, street: 0.55, hall: 0.45, silent: 0 }[name] ?? 0.4, instant ? 0.5 : 2.5);
  }

  // Wind follows the camera's speed during the flythrough.
  windSpeed(speed) {
    if (!this.ctx || this.scene !== 'city') return;
    const w = this.layers.wind, now = this.ctx.currentTime;
    w.filter.frequency.setTargetAtTime(300 + Math.min(speed, 40) * 45, now, 0.3);
    w.gain.gain.setTargetAtTime(0.05 + Math.min(speed, 40) / 40 * 0.2, now, 0.3);
  }

  burst({ freq = 900, type = 'lowpass', dur = 0.07, gain = 0.12, q = 1 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.buffers.white;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain, now + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(f).connect(g).connect(this.sfx); src.start(now, Math.random()); src.stop(now + dur + 0.05);
  }

  tone(freq, dur = 0.12, gain = 0.08, when = 0, type = 'sine') {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.sfx); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  step(speed = 2) { this.burst({ freq: 700 + Math.random() * 300 + speed * 40, dur: 0.06, gain: 0.05 + Math.min(speed, 5) * 0.012 }); }
  click() { this.tone(880, 0.05, 0.05, 0, 'triangle'); }
  hover() { this.tone(1320, 0.03, 0.02, 0, 'sine'); }
  chime() { this.tone(784, 0.25, 0.06); this.tone(1175, 0.35, 0.05, 0.09); }
  beep() { this.tone(1046, 0.09, 0.07, 0, 'square'); this.tone(1568, 0.14, 0.06, 0.12, 'square'); }
  horn(gain = 0.05) { this.tone(415, 0.32, gain, 0, 'sawtooth'); this.tone(523, 0.32, gain * 0.8, 0, 'sawtooth'); }
  // No voice-overs: kept as no-ops so older callers stay harmless.
  announce() {}
  hush() { try { window.speechSynthesis?.cancel(); } catch {} }

  // --- Gentle generative background music ------------------------------------------------
  // Soft warm pads, a slow bass and a sparse plucked arpeggio over a calm four-chord loop
  // (Dmaj7 – Bm7 – Gmaj7 – A6sus), with a light reverb. Quiet by design; follows master volume.
  startMusic() {
    const ctx = this.ctx; if (!ctx || this.music) return;
    this.music = ctx.createGain(); this.music.gain.value = 0;
    // Make-up gain: the voices are mixed very softly, so lift the whole bus to a clearly audible
    // (still gentle) level above the street / crowd ambience.
    const makeup = ctx.createGain(); makeup.gain.value = 5; this.music.connect(makeup).connect(this.musicOut);
    const len = Math.floor(ctx.sampleRate * 3.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.5; const dry = ctx.createGain(); dry.gain.value = 0.75;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600; tone.Q.value = 0.3;
    this.musicIn = ctx.createGain();
    this.musicIn.connect(tone); tone.connect(dry).connect(this.music); tone.connect(verb).connect(wet).connect(this.music);
    // Cinematic layer for the opening flythrough (strings, steady pulse, flowing arpeggio): faded
    // in during the aerial shots and out as the camera settles in the apartment.
    this.introBus = ctx.createGain(); this.introBus.gain.value = this.introOn ? 1 : 0;
    this.introBus.connect(this.musicIn);
    this.bar = 0; this.nextBar = ctx.currentTime + 0.3;
    const tick = () => { while (this.nextBar < ctx.currentTime + 2.5) { this.playBar(this.nextBar, this.bar++); this.nextBar += BAR; } };
    tick(); this.musicTimer = setInterval(tick, 300);
    this.setMusicLevel(this.musicLevel ?? 0.5);
  }
  setMusicLevel(v, time = 2.5) {
    this.musicLevel = v;
    if (!this.music) return;
    const g = this.music.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(v, now + time);
  }
  setIntroMusic(on, time = 3) {
    this.introOn = on;
    if (!this.introBus) return;
    const g = this.introBus.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(on ? 1 : 0, now + time);
  }
  playBar(t, i) {
    const ctx = this.ctx, chord = PROG[i % PROG.length], hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const voice = (freq, t0, dur, gain, type, attack, release, cutoff = 1800, dest = this.musicIn) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack);
      g.gain.setValueAtTime(gain, t0 + Math.max(attack, dur - release)); g.gain.linearRampToValueAtTime(0, t0 + dur);
      o.connect(f).connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
    };
    if (this.introOn || (this.introBus && this.introBus.gain.value > 0.01)) {
      const B = this.introBus, beat = BAR / 4;
      // Strings: warm detuned saws, mid register, slow bow.
      for (const n of chord.slice(0, 3)) for (const det of [-7, 0, 7]) voice(hz(n) * Math.pow(2, det / 1200), t, BAR * 1.05, 0.0065, 'sawtooth', 1.4, 1.2, 1300, B);
      // Flowing sixteenth arpeggio (plucked), rising through the chord.
      const up = [0, 1, 2, 3, 2, 3, 1, 2];
      for (let k = 0; k < 16; k++) voice(hz(chord[up[k % 8]] + 12 + (k >= 8 ? 12 : 0)), t + k * BAR / 16, 0.5, 0.012, 'triangle', 0.005, 0.45, 2600, B);
      // Soft heartbeat pulse on every beat (felt more than heard).
      for (let k = 0; k < 4; k++) {
        const t0 = t + k * beat, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(95, t0); o.frequency.exponentialRampToValueAtTime(42, t0 + 0.18);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(k % 2 ? 0.05 : 0.08, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.4);
        o.connect(g).connect(B); o.start(t0); o.stop(t0 + 0.45);
      }
      // Octave bass doubling.
      voice(hz(chord[0] - 12), t, BAR * 0.98, 0.015, 'sine', 0.4, 0.8, 300, B);
    }
    // Pad: chord an octave up, two slightly detuned voices per note.
    for (const n of chord) for (const det of [-4, 4]) { voice(hz(n + 12) * Math.pow(2, det / 1200), t, BAR * 1.1, 0.024, 'triangle', 1.2, 1.4, 1800); }
    // Soft electric-piano chord in the middle register (what small speakers actually reproduce),
    // struck on beat one and again, lighter, on beat three.
    for (const [off, g] of [[0, 0.03], [BAR / 2, 0.018]]) for (const n of chord) {
      voice(hz(n + 12), t + off, BAR * 0.55, g, 'sine', 0.01, BAR * 0.5, 2400);
      voice(hz(n + 24), t + off, BAR * 0.35, g * 0.35, 'sine', 0.005, BAR * 0.33, 3000);
    }
    // Bass: chord root, held (kept light; most speakers can't reproduce the low end anyway).
    voice(hz(chord[0] - 12), t, BAR * 0.98, 0.022, 'sine', 0.25, 0.8, 400);
    voice(hz(chord[0]), t, BAR * 0.98, 0.012, 'triangle', 0.25, 0.8, 700);
    // Arpeggio: soft plucks on eighth notes, some left out so it breathes.
    const pat = [0, 2, 1, 3, 2, 1, 3, 2];
    for (let k = 0; k < 8; k++) {
      if (Math.random() < (k % 2 ? 0.45 : 0.15)) continue;
      const n = chord[pat[k]] + 24 + (k === 7 && Math.random() < 0.3 ? 12 : 0);
      voice(hz(n), t + k * BAR / 8 + Math.random() * 0.02, 1.6, 0.038, 'sine', 0.008, 1.5, 3000);
    }
  }
  whoosh() { this.burst({ freq: 500, type: 'bandpass', dur: 0.6, gain: 0.1, q: 0.6 }); }
}
