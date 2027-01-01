# Dialogue voices

Recorded dialogue for cutscenes is generated **offline** with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)
(Apache-2.0), an open-source neural TTS, via `kokoro-onnx`. The game only ships the resulting MP3s
plus a small JSON of timing data, so every browser and device hears the same voices, with no
system voices, API keys or running costs.

## Setup (once, ~400 MB, kept outside OneDrive)

```bash
python3 -m pip install --user uv
~/Library/Python/3.9/bin/uv venv --python 3.12 ~/.cache/rx-world-voice/.venv
~/Library/Python/3.9/bin/uv pip install --python ~/.cache/rx-world-voice/.venv/bin/python kokoro-onnx soundfile
mkdir -p ~/.cache/rx-world-voice/models && cd ~/.cache/rx-world-voice/models
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

## Edit and regenerate

1. Edit `brief.script.json`:
   - `voices.boss.voice` / `voices.me.voice` pick the speaker (e.g. `af_heart`, `bf_emma`, `bf_isabella`,
     `af_bella`, `am_michael`, `bm_george`). Compare options in `samples/`.
   - Each line's `say` is the performance: `[phrase, speed, pause after in ms]`. Slower speed on
     serious beats, short pauses for breaths, longer ones for emphasis.
   - `text` is the subtitle.
2. Run from `rx-world/`:

```bash
~/.cache/rx-world-voice/.venv/bin/python tools/voice/generate.py
```

   Pass line ids (e.g. `b1 b3`) to regenerate only those lines.

Output goes to `assets/audio/brief/`: one MP3 per line plus `brief.json`. The JSON holds a viseme
track (`vis`: mouth shapes timed from the phonemes, anchored to each phrase's real audio), the
loudness envelope (how wide each shape opens), speech spans (gestures only while speaking), stressed
beats (nods, brow lifts) and an optional `mood` per line (warm / concerned / neutral / thinking),
all read by `src/world/Actor.js` and `src/world/Workplace.js`.

The actors are Microsoft Rocketbox avatars (MIT; `assets/characters/rocketbox/LICENSE-ROCKETBOX.md`)
from the rocketbox-threejs glTF release, which have the 15 Oculus visemes and 52 ARKit face shapes.
The full set is cached in `~/.cache/rx-world-voice/rocketbox/` if you want a different character.

The phonemiser (espeak-ng, GPL) is only used here, on your machine; nothing from it ships with the game.
