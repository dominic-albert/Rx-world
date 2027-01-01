import { Game } from './Game.js';
import { mountUI } from './ui/App.js';
import { startBadges } from './player/badge.js';
import { setupConference } from './systems/conference.js';
import { startExpoMusic } from './systems/expoMusic.js';
import { setupKiosk } from './systems/kiosk.js';
import { setupPress } from './world/press.js';
import { setupQueues } from './world/queues.js';
import { setupDaylight } from './world/daylight.js';
import { setupRealism } from './world/realism.js';
import { store } from './state/store.js';

const boot = document.getElementById('boot');
try {
  const game = new Game(document.getElementById('scene'));
  mountUI(document.getElementById('ui'), game);
  game.start();
  window.__rxworld = game; // handy for debugging in the console
  window.__badges = startBadges(game); // event badge + lanyard on every rigged character
  setupConference(game);                // theatre doors + badge scan, applause, first-person seat
  startExpoMusic(game);                 // separate, livelier music on exhibition day
  setupKiosk(game);                     // badge collection kiosks in the entrance lobby
  window.__press = setupPress(game);    // photographers with flashes + a TV crew
  window.__queues = setupQueues(game);  // other visitors queueing at the kiosks and gate lanes
  window.__daylight = setupDaylight(game); // show-day clock: morning to late-afternoon light
  window.__realism = setupRealism(game);   // detail normals, hall reflection probe, skin, preloading
  game.rig.facing = () => game.player?.root?.rotation.y;   // V: first person looks where he faces
  game.rig.onViewChange = (v) => store.set({ camView: v, firstPersonView: v === 'first' });
  // "Restart the whole experience": after the reload, play the opening again and go straight
  // into the journey from step 1 (role selection) instead of stopping at the menu.
  if (sessionStorage.getItem('rxworld.fresh')) {
    const off = store.subscribe((s) => {
      if (s.phase === 'title' && s.titleStage === 'menu') { off?.(); sessionStorage.removeItem('rxworld.fresh'); game.newGame(); }
    });
  }
  setTimeout(() => boot.classList.add('done'), 150);
} catch (err) {
  console.error(err);
  boot.querySelector('.boot-label').textContent = 'Could not start the 3D world: ' + err.message;
}
