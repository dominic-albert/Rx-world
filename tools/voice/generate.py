"""Generate the brief's voice-over with Kokoro-82M (Apache-2.0), locally, no API.

  ~/.cache/rx-world-voice/.venv/bin/python tools/voice/generate.py            # all lines
  ~/.cache/rx-world-voice/.venv/bin/python tools/voice/generate.py b2 m1      # some lines

Reads tools/voice/brief.script.json and writes assets/audio/brief/<id>.mp3 plus brief.json:
the scene's lines with each audio file, its duration, a loudness envelope for lip sync, the
spans where someone is actually speaking (gestures), stressed beats (head nods) and a viseme track
(`vis`: [time, viseme] events, Oculus viseme order) for the characters' mouth shapes.
Setup (once): see tools/voice/README.md.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path.home() / '.cache' / 'rx-world-voice' / 'models'
SCRIPT = ROOT / 'tools' / 'voice' / 'brief.script.json'
OUT = ROOT / 'assets' / 'audio' / 'brief'
FPS = 40                     # envelope frames per second
HEAD, TAIL = 0.06, 0.25      # silence before / after each line (s)


def trim(a, sr, thr=0.012):
    """Cut the model's leading/trailing silence, keeping a short natural edge."""
    loud = np.where(np.abs(a) > thr)[0]
    if not len(loud):
        return a
    s, e = max(0, loud[0] - int(0.03 * sr)), min(len(a), loud[-1] + int(0.08 * sr))
    return a[s:e]


def fade(a, sr, ms=12):
    n = min(len(a) // 2, int(sr * ms / 1000))
    if n:
        r = np.linspace(0, 1, n)
        a[:n] *= r
        a[-n:] *= r[::-1]
    return a


def room(sr, seconds=0.32, seed=7):
    """A small meeting room: a few early reflections and a short, soft tail."""
    rng = np.random.default_rng(seed)
    n = int(sr * seconds)
    t = np.arange(n) / sr
    ir = rng.standard_normal(n) * np.exp(-t / 0.07) * 0.18
    for d, g in [(0.011, 0.32), (0.017, 0.22), (0.026, 0.16), (0.039, 0.1)]:
        ir[int(d * sr)] += g
    ir[0] = 1.0
    return ir


def convolve(a, ir):
    n = len(a) + len(ir) - 1
    size = 1 << (n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(a, size) * np.fft.rfft(ir, size), size)[:n]
    return y


def master(a, sr, ir, wet=0.16, target_db=-18.0):
    dry = a
    rev = convolve(a, ir)[: len(a) + int(0.25 * sr)]
    out = np.zeros(len(rev))
    out[: len(dry)] += dry
    out += (rev - np.pad(dry, (0, len(rev) - len(dry)))) * wet   # reflections only
    rms = np.sqrt(np.mean(out[np.abs(out) > 0.01] ** 2) + 1e-12)
    out *= 10 ** (target_db / 20) / rms
    peak = np.max(np.abs(out))
    if peak > 0.89:                                               # ceiling at -1 dBFS
        out *= 0.89 / peak
    return out.astype(np.float32)


# --- Visemes -------------------------------------------------------------------------------------
# Kokoro doesn't report phoneme timings, so they are estimated: each phrase is synthesised on its own,
# so its start and end in the line are exact; inside it, pauses found in the audio anchor the clauses
# (when they match the punctuation), and phonemes share the remaining time by typical relative length.
# The mouth's opening is scaled by the real loudness at run time, so closures and silences stay true.
VIS = ['sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U']
PH = {}   # IPA symbol -> (viseme, relative duration)
for chars, vis, w in [
    ('pbm', 'PP', 0.8), ('fv', 'FF', 0.9), ('θð', 'TH', 0.8), ('tdɾʈɖ', 'DD', 0.55), ('kɡgŋxq', 'kk', 0.7),
    ('ʃʒʧʤç', 'CH', 1.0), ('sz', 'SS', 1.0), ('nlɫɲ', 'nn', 0.7), ('ɹrɻ', 'RR', 0.7),
    ('ɑaæʌɐ', 'aa', 1.1), ('ɛeɜ', 'E', 1.0), ('ə', 'E', 0.55), ('ᵻ', 'I', 0.5), ('iɪjy', 'I', 0.9),
    ('oɔɒ', 'O', 1.1), ('uʊwɯ', 'U', 0.9), ('ɚ', 'RR', 0.9), ('ʔ', 'sil', 0.3),
    ('AIOWY', 'aa', 1.3)]:                       # misaki diphthong letters, if they ever appear
    for c in chars:
        PH[c] = (VIS.index(vis), w)
BREAK = set(',.;:!?—…')


def runs(a, sr, gap=0.12):
    """Voiced stretches of a phrase: [(start, end)] in seconds, split at pauses of at least `gap`."""
    hop = int(sr * 0.01)
    e = np.array([np.sqrt(np.mean(a[i:i + hop] ** 2)) for i in range(0, len(a), hop)])
    on = e > max(0.01, np.percentile(e, 90) * 0.12)
    out, start, quiet = [], None, 0
    for i, v in enumerate(on):
        if v:
            if start is None:
                start = i
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet * 0.01 >= gap:
                out.append((start * 0.01, (i - quiet + 1) * 0.01)); start = None
    if start is not None:
        out.append((start * 0.01, (len(on) - quiet) * 0.01))
    return out or [(0, len(a) / sr)]


def visemes(phonemes, a, sr, t0):
    """[[time, viseme]] for one phrase whose audio starts at t0 in the line."""
    groups, cur = [], []
    for c in phonemes:
        if c in BREAK:
            if cur: groups.append(cur); cur = []
        elif c == 'ː' and cur:
            cur[-1] = (cur[-1][0], cur[-1][1] + 0.6)
        elif c == ' ':
            cur.append((None, 0.25))             # word joins: hold the shape a moment
        elif c == 'h':
            cur.append(('h', 0.6))               # takes the shape of the vowel after it
        elif c in PH:
            cur.append(PH[c])
    if cur: groups.append(cur)
    r = runs(a, sr)
    slots = r if len(r) == len(groups) else [(r[0][0], r[-1][1])]
    if len(slots) == 1 and len(groups) > 1:
        groups = [[p for g in groups for p in g + [(None, 0.6)]][:-1]]
    ev = []
    for g, (s, e) in zip(groups, slots):
        total = sum(w for _, w in g) or 1
        t = s
        for i, (v, w) in enumerate(g):
            if v == 'h':
                v = next((x for x, _ in g[i + 1:] if isinstance(x, int) and x >= 10), VIS.index('E'))
            if v is not None and (not ev or ev[-1][1] != v):
                ev.append([round(t0 + t, 3), v])
            t += (e - s) * w / total
        ev.append([round(t0 + e, 3), 0])
    return ev


def analyse(a, sr, spans):
    """Envelope (0..1) for the jaw, plus stressed beats for nods."""
    hop = sr // FPS
    frames = len(a) // hop + 1
    env = np.array([np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(frames)])
    env = np.convolve(env, np.ones(2) / 2, mode='same')
    ref = np.percentile(env[env > 1e-3], 95) if np.any(env > 1e-3) else 1
    jaw = np.clip(env / ref, 0, 1) ** 0.75
    jaw[jaw < 0.08] = 0
    # beats: syllable-energy peaks well above the local level, at least 0.5 s apart
    slow = np.convolve(env, np.ones(9) / 9, mode='same')
    beats, last = [], -1
    for i in range(2, frames - 2):
        if env[i] == max(env[i - 2:i + 3]) and env[i] > slow[i] * 1.35 and env[i] > ref * 0.55 and i / FPS - last > 0.5:
            beats.append(round(i / FPS, 2)); last = i / FPS
    return [round(float(v), 2) for v in jaw], beats


def main(only):
    script = json.loads(SCRIPT.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    k = Kokoro(str(CACHE / 'kokoro-v1.0.onnx'), str(CACHE / 'voices-v1.0.bin'))
    prev = {}
    if (OUT / 'brief.json').exists():
        prev = {l['id']: l for l in json.loads((OUT / 'brief.json').read_text())['lines']}
    lines = []
    for line in script['lines']:
        line = dict(line)
        say = line.pop('say', None)
        if not say or (only and line['id'] not in only):
            if say and line['id'] in prev:
                line.update({x: prev[line['id']][x] for x in ('audio', 'duration', 'env', 'spans', 'beats', 'vis') if x in prev[line['id']]})
            lines.append(line)
            continue
        v = script['voices'][line['who']]
        sr, parts, spans, vis, t = 24000, [np.zeros(int(HEAD * 24000), np.float32)], [], [], HEAD
        for text, speed, pause in say:
            a, sr = k.create(text, voice=v['voice'], speed=float(speed), lang=v.get('lang', 'en-us'))
            a = fade(trim(np.asarray(a, np.float32), sr), sr)
            spans.append([round(t, 2), round(t + len(a) / sr, 2)])
            vis += visemes(k.tokenizer.phonemize(text, v.get('lang', 'en-us')), a, sr, t)
            parts += [a, np.zeros(int(sr * pause / 1000), np.float32)]
            t += len(a) / sr + pause / 1000
        parts.append(np.zeros(int(TAIL * sr), np.float32))
        audio = master(np.concatenate(parts), sr, room(sr))
        name = f"{line['id']}.mp3"
        sf.write(OUT / name, audio, sr, format='MP3')
        env, beats = analyse(audio, sr, spans)
        line.update({'audio': name, 'duration': round(len(audio) / sr, 2), 'env': env, 'spans': spans, 'beats': beats, 'vis': vis})
        print(f"{line['id']:>4}  {v['voice']:<12} {line['duration']:5.2f}s  beats {len(beats)}")
        lines.append(line)
    out = {'fps': FPS, 'visemes': VIS, 'voices': script['voices'], 'lines': lines}
    (OUT / 'brief.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print('wrote', OUT / 'brief.json')


if __name__ == '__main__':
    main(set(sys.argv[1:]))
