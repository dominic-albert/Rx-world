# RX World — what has been built

A walkable 3D prototype of the visitor journey for a trade show, running in a normal browser.
Three.js for the 3D, Preact for the interface, no build step, no backend. All exhibitors, people
and event content are fictional, and progress is saved only in the visitor's own browser.

Repository: https://github.com/dominic-albert/Rx-world (private)
Run locally: `python3 rx-world/serve.py 5174`, then open http://localhost:5174

---

## The journey, end to end

The prototype follows one visitor from an email invitation to the show floor. Every stage is
started by the visitor; nothing plays on rails except the opening flight.

**1 · Opening.** An aerial flight over a morning city, down a glass office tower and in through
the window to the visitor's desk. Skippable.

**2 · Registration.** The visitor picks a role (Attendee is live; Exhibitor is shown but marked
Coming Soon), then an email opens the show's website on the desk laptop. The show is called
**Nexora Expo 2026** (fictional); "RX World Expo" is only the game's title. The site follows real
RX registration flows: home page → ticket selection → Step 1 About You (company look-up, contact
preferences) → Step 2 Enhancing Your Experience (products, sector, recommendations) → Step 3 Review
(Terms & Conditions) → confirmation (badge countdown, recommended exhibitors, dates and venue) →
Your Personalised Event Plan (editable show objective, ranked exhibitors and sessions). Mandatory
fields are checked; a "fill in sample details" button speeds up demos.

**3 · Waiting for the e-badge.** Days pass. The e-badge is issued three days before the show,
not immediately, which mirrors how badges are really released.

**4 · The e-badge arrives.** An email notification; the visitor scans the e-badge into the
RX Now app to sign in.

**5 · Travel to the event.** A time skip to exhibition day, arriving outside the hall.

**6 · The printed badge.** Inside the doors, the visitor scans their RX Now QR at a badge kiosk,
which prints the physical badge. The badge then appears on a lanyard on the character.

**7 · The welcome gate.** The gate only accepts the printed badge. Scanning it opens the
barriers and the visitor enters the hall.

**8 · The show floor.** Visiting booths, collecting brochures by QR into a personal collection,
attending a keynote in a seated first-person view, and exploring further exhibitors.

A journey tracker on the left shows all nine steps, grouped into Before the show,
Exhibition day · arrival, and On the show floor.

---

## The world

- **A city** with traffic, pedestrians, a plaza and the visitor's apartment and office.
- **An exhibition hall:** a glazed entrance, a long entrance lobby, the welcome gate,
  an information desk, exhibitor booths, a café and a networking lounge.
- **An enclosed conference theatre** (32 m × 14 m, 8.4 m high) with its own badge-scan stand,
  a wide stage and an 11 m LED wall playing a 40-second keynote programme: two motion-graphics
  films, a live camera on the speaker, and applause breaks. 180 seats in three blocks, about a
  third taken. Look at any empty seat and press E to sit in it (one is reserved as a guide).
  Sitting to the end sends an RX Now notification; the app then shows the transcript, slides
  and key takeaways (sample content).
- **Crowds** of rigged attendees, every one wearing an event badge.
- **Sound generated in the browser** with no audio files: city wind, hall crowd, footsteps,
  interface cues, and separate, livelier music on exhibition day.

## Getting around

Walking and jogging, mouse-look, an orbiting follow camera, and a first-person view that
switches with the V key or the on-screen control, with buttons to rotate the view.
A minimap, an exhibitor directory, a venue map, and on-floor arrows that guide the visitor
to any booth they choose.

## Interface

A journey tracker, an objective guide that always names the next step, the RX Now phone app,
booth panels with products and brochures, a personal collection, a help screen, settings
(graphics quality, field of view, mouse sensitivity, volume) and a full restart that genuinely
starts from step one.

---

## Worth knowing

- **It is a prototype.** The characters and buildings are built for the walkthrough, not to a
  finished visual standard, and the stand-in character is a simple model.
- **No backend.** Nothing is sent anywhere. QR codes hold only a badge or booth identifier, and
  progress lives in the browser's own storage.
- **Exhibitors are invented** for the demo, as is all event content.
