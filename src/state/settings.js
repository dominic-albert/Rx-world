// Player settings (graphics, controls, audio), saved in localStorage. The game applies them
// live via settings.subscribe; UI screens read and write them with useSettings / settings.set.
import { useLayoutEffect, useState } from 'preact/hooks';

const KEY = 'rxworld.settings.v1';
export const QUALITY = ['auto', 'low', 'medium', 'high'];
const DEFAULTS = { quality: 'auto', fov: 58, mouseSensitivity: 1, invertY: false, volume: 0.7, sound: true, music: true, showFps: false, playIntro: true, subtitles: true, reduceMotion: false, textScale: 1 };

let state = { ...DEFAULTS };
try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const listeners = new Set();

export const settings = {
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    listeners.forEach((l) => l(state));
  },
  reset() { settings.set({ ...DEFAULTS }); },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

export function useSettings() {
  const [s, setS] = useState(state);
  useLayoutEffect(() => { const off = settings.subscribe(setS); setS(state); return off; }, []);
  return s;
}
