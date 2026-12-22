# RX World — walkable 3D exhibition prototype

Third-person, browser-based trade-show prototype built with **Three.js** (3D) and **Preact + htm** (UI state/panels).
No build step: modules load from jsDelivr via an import map.

## Run
```
python3 rx-world/serve.py
```
Open http://localhost:5174 in a desktop browser (Chrome/Edge/Safari/Firefox).
Camera scanning needs `localhost` or HTTPS. `qr.html` shows printable booth QR codes for a real scan.

## Game flow
1. **Press start** over an aerial view of the city.
2. **Opening cinematic** (~19 s, skippable with click/Space): flight over a morning skyline with traffic and an RX World Expo billboard, down the visitor's glass office tower and in through the open window to their desk.
3. **Main menu**: Continue · New game · Settings · Replay intro · Controls.
4. The visitor journey below. **Esc** (or **P**) opens the pause menu in the hall.

Settings (saved in this browser): graphics quality (Auto adjusts render resolution to hold frame rate; Low turns shadows off), field of view, mouse sensitivity, invert Y, volume, FPS meter, play intro on launch.
Sound is generated in the browser (no files): city wind, room tone, hall crowd, footsteps, UI cues.

## Visitor journey
Every stage is started by the visitor:
1. **Office — invitation:** an email says registration is open → *Open registration site*.
2. **Registration site (powered by Mercury):** the camera moves onto the laptop; role (Attendee active, Exhibitor coming soon), details, interests, review — no mandatory fields — then the visitor badge (QR holds only the badge ID; downloadable PNG). *Done — close laptop*.
3. **A pause in the office**, then an **RX Now** notification → *Open RX Now*: the app scans the visitor's own badge (animated) to sign in.
4. *Travel to the event* → arrive outside the hall.
5. **Welcome gate:** press **E** at the reader to scan the badge; the barriers open.
6. Visit a booth and collect its brochure with Colleqt (the collect feature in RX Now).
7. **Conference (next suggested task):** enter the enclosed theatre, walk to your reserved seat and press **E** to sit — the speaker presents the keynote with live slides; stay to the end to complete the task (E to stand).
8. Explore more exhibitors.

## Controls
WASD / arrows walk · Shift jog · click to lock mouse-look (Esc releases) · right-drag orbit · wheel zoom ·
E explore booth · C RX Now app · F find exhibitor · M map · I collection · J journey · N stop guidance · H help

## Structure
| Path | Role |
|---|---|
| `src/Game.js` | Renderer, lights, world assembly, frame loop |
| `src/world/Hall.js` | Venue shell, trusses, signage, gate, info desk, café, lounge |
| `src/world/Theatre.js` | Enclosed conference theatre: speaker, slides, seated audience, reserved seat |
| `src/world/Office.js` | Office in a glass tower; opening cinematic camera path and room camera shots |
| `src/world/City.js` | City for the flythrough: sky, merged buildings, trees, traffic, clouds, billboard |
| `src/systems/Audio.js` | Procedural Web Audio ambience and sound cues |
| `src/state/settings.js` | Player settings store (localStorage) |
| `src/ui/TitleScreen.js` | Press start, cinematic overlay, main/pause menus, settings panel, FPS meter |
| `src/world/Booth.js` | Reusable exhibitor booth + category product displays |
| `src/world/Collision.js` | AABB collision, walkable pads, grid A* nav |
| `src/world/Attendees.js` | Background attendees (path-finding, LOD) |
| `src/world/textures.js` | Procedural canvas textures, animated screens, QR codes |
| `src/player/*` | Procedural avatar + animation, player controller, follow camera |
| `src/systems/*` | Proximity interaction, guided navigation |
| `src/state/*` | Store (sessionStorage persistence) and journey actions |
| `src/ui/*` | HUD, minimap, booth panel + scan flow, directory, inventory, journey tracker |
| `src/data/booths.js` | Fictional exhibitors and sample event content |

## Prototype notes
- Exhibitors, registration and brochures are fictional sample content.
- QR collection: real camera scan decoded in-browser with jsQR, or a clearly labelled simulated scan.
- **No RX Now / Colleqt backend is connected.** Progress (the save) and settings live in this browser's `localStorage`; New game clears the save. Nothing is sent to a server.
