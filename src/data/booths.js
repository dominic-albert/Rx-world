// Fictional exhibitors and sample event content for the prototype.
// pos = booth centre on the hall floor (x, z); size = [width along aisle, depth].

// The show itself (fictional). "RX World Expo" is only the game's title; the registration site,
// signage and badges all carry the show's own name.
export const GAME_TITLE = 'RX World Expo';
export const EVENT = {
  name: 'Nexora Expo 2026',
  short: 'NEXORA',
  full: 'Nexora Expo — Retail, Technology & Innovation 2026',
  tagline: 'Retail, Technology & Innovation',
  hall: 'Innovation Hall A',
  venue: 'Harbourside Exhibition Centre',
  address: '1 Harbourside Way, Dockside Quarter',
  dates: '3 days · 20–22 October 2026',
  days: [['Tuesday, 20th Oct 2026', '10:00 - 18:00'], ['Wednesday, 21st Oct 2026', '10:00 - 18:00'], ['Thursday, 22nd Oct 2026', '10:00 - 16:00']],
  site: 'www.nexoraexpo.example',
  regSite: 'register.nexoraexpo.example',
  visitor: { name: 'Guest Visitor', company: 'Sample Registration', badge: 'VIS-204871' },
};

export const BOOTHS = [
  {
    id: 'lumora', code: 'A10', name: 'Lumora Optics', category: 'Retail Technology',
    tagline: 'Light that sells.', color: '#2f6bff', accent: '#9cc4ff', mark: 'circle',
    pos: [-12, 7], size: [10, 10], display: 'screens',
    about: 'Lumora builds holographic shelf-edge displays and electronic labels that let retailers change pricing, stories and promotions across thousands of stores in seconds.',
    products: [
      { name: 'HoloShelf 3', summary: 'Glasses-free 3D shelf display for hero products.', specs: ['32" light-field panel', '45° viewing cone', '12 W typical draw'] },
      { name: 'LumaTag ESL', summary: 'E-paper shelf labels with NFC and flash-to-locate.', specs: ['7-year battery', '4-colour e-ink', 'Cloud API'] },
    ],
    brochure: { title: 'Lumora Smart Shelf Brochure 2026', pages: 12, highlights: ['Pilot results: +18% dwell time at shelf', 'Integrations with major POS platforms', 'Lease and pilot pricing models'] },
  },
  {
    id: 'kinetiq', code: 'A14', name: 'Kinetiq Robotics', category: 'Warehouse Automation',
    tagline: 'Fulfilment, re-engineered.', color: '#ff7a1a', accent: '#ffd0a6', mark: 'hex',
    pos: [12, 7], size: [10, 10], display: 'robotics',
    about: 'Kinetiq designs autonomous mobile robots and collaborative picking arms for mid-size warehouses that need automation without rebuilding their racking.',
    products: [
      { name: 'Strider AMR', summary: 'Autonomous mobile robot for tote and shelf transport.', specs: ['600 kg payload', '2 m/s top speed', 'LiDAR + vision SLAM'] },
      { name: 'PickArm C6', summary: 'Six-axis cobot with suction and finger grippers.', specs: ['900 picks / hour', 'Force-limited joints', 'No-code task builder'] },
    ],
    brochure: { title: 'Kinetiq Automation Playbook', pages: 20, highlights: ['ROI calculator for 10–200 robot fleets', 'Case study: 3PL go-live in 9 weeks', 'Safety certification overview'] },
  },
  {
    id: 'verdana', code: 'B03', name: 'Verdana Pack', category: 'Sustainable Packaging',
    tagline: 'Packaging that returns to nature.', color: '#1fa463', accent: '#b6f0cf', mark: 'leaf',
    pos: [-12, -8], size: [10, 10], display: 'packaging',
    about: 'Verdana Pack produces seaweed-based films and mono-material corrugated packaging that is fully home-compostable and drop-in compatible with existing lines.',
    products: [
      { name: 'KelpWrap Film', summary: 'Compostable flow-wrap film made from farmed seaweed.', specs: ['Breaks down in 6 weeks', 'Heat-sealable at 120 °C', 'Food-contact certified'] },
      { name: 'FoldCrate', summary: 'Glue-free folding shipper with integrated handles.', specs: ['100% recycled fibre', 'Flat-packs to 18 mm', 'Custom print on demand'] },
    ],
    brochure: { title: 'Verdana Material Guide', pages: 16, highlights: ['Material comparison vs. LDPE and PET', 'Lifecycle assessment summary', 'Sample kit request details'] },
  },
  {
    id: 'solenne', code: 'B07', name: 'Solenne Beauty Lab', category: 'Cosmetics & Wellness',
    tagline: 'Clean formulas, clinical results.', color: '#d6408f', accent: '#ffc4e2', mark: 'drop',
    pos: [12, -8], size: [10, 10], display: 'beauty',
    about: 'Solenne is a contract formulation lab helping independent brands launch dermatologist-tested skincare in under 16 weeks, from brief to filled bottle.',
    products: [
      { name: 'Barrier Serum Base', summary: 'White-label ceramide serum ready for your brand.', specs: ['MOQ 2,000 units', 'Vegan + fragrance-free', 'Stability tested 24 months'] },
      { name: 'Refill Pods', summary: 'Aluminium refill pods for premium packaging.', specs: ['Infinitely recyclable', '30 / 50 ml formats', 'Airless pump compatible'] },
    ],
    brochure: { title: 'Solenne Private Label Catalogue', pages: 24, highlights: ['48 ready-to-launch formulas', 'Regulatory support for EU, UK, US', 'Typical launch timeline'] },
  },
  {
    id: 'aurelia', code: 'C01', name: 'Aurelia Foods', category: 'Food & Beverage',
    tagline: 'Taste the Mediterranean.', color: '#e0a400', accent: '#ffe7a3', mark: 'sun',
    pos: [-29, -0.5], size: [14, 10], display: 'food',
    about: 'Aurelia is a cooperative of 140 family producers exporting cold-pressed olive oils, preserved vegetables and artisan pasta to specialty retailers worldwide.',
    products: [
      { name: 'Riserva Olive Oil', summary: 'Single-estate early-harvest extra virgin oil.', specs: ['Polyphenols 520 mg/kg', 'PDO certified', '250 / 500 / 750 ml'] },
      { name: 'Bronze-cut Pasta', summary: 'Slow-dried durum wheat pasta in 12 shapes.', specs: ['48-hour drying', 'Organic option', 'Retail + food-service packs'] },
    ],
    brochure: { title: 'Aurelia Export Price List', pages: 8, highlights: ['Wholesale tiers and MOQs', 'Private label options', 'Shipping and Incoterms'] },
  },
  {
    id: 'helix', code: 'C05', name: 'Helix Mobility', category: 'Electric Mobility',
    tagline: 'Move the city, quietly.', color: '#13b5c9', accent: '#a7f1fa', mark: 'triangle',
    pos: [29, -0.5], size: [14, 10], display: 'mobility',
    about: 'Helix makes modular e-bikes and smart charging docks for shared fleets, campuses and last-mile delivery operators.',
    products: [
      { name: 'Helix Urban E-bike', summary: 'Fleet-grade e-bike with swappable battery.', specs: ['90 km range', 'Belt drive, 0 maintenance chain', 'IoT tracking built in'] },
      { name: 'DockOne Charger', summary: 'Solar-ready charging dock for 6 bikes.', specs: ['Modular 2-bay units', 'OCPP 2.0 compliant', 'Tap-to-unlock'] },
    ],
    brochure: { title: 'Helix Fleet Solutions Overview', pages: 14, highlights: ['Fleet pricing from 25 bikes', 'Dock installation guide', 'Uptime SLA options'] },
  },
];

export const BOOTH_BY_ID = Object.fromEntries(BOOTHS.map((b) => [b.id, b]));

// QR payloads printed on each booth counter. A real camera scan must decode one of these.
export const qrPayload = (b) => `RXWORLD:BOOTH:${b.code}:${b.id}`;
export const boothFromPayload = (text) => {
  const m = /^RXWORLD:BOOTH:[A-Z0-9]+:([a-z]+)$/.exec((text || '').trim());
  return m ? BOOTH_BY_ID[m[1]] || null : null;
};

// Today's conference programme: one keynote in the theatre (sample content).
export const SESSION = {
  id: 'keynote', time: '14:00', type: 'Keynote', mins: 25,
  title: 'The Connected Trade Show — data, discovery & digital journeys',
  speaker: 'Event Director, Nexora Expo (sample speaker)',
  slides: [
    { title: 'The Connected Trade Show', points: ['Data, discovery & digital journeys', 'Nexora Expo 2026 · Innovation Hall A'] },
    { title: 'Visitors arrive with a plan', points: ['Registered before the show', 'Signed in to RX Now with their badge', 'Recommendations from their interests'] },
    { title: 'Discovery on the show floor', points: ['Guided routes to exhibitors', 'Collect brochures with Colleqt', 'Everything saved in RX Now'] },
    { title: 'After the show', points: ['Follow up on what you collected', 'Share with your team', 'Thank you!'] },
  ],
};
// Sample transcript for the RX Now "transcript & slides" feature: [mm:ss, speaker, text].
export const TRANSCRIPT = [
  ['00:04', 'host', 'Good afternoon, everyone, and welcome to the Innovation Hall keynote.'],
  ['00:21', 'speaker', 'Thank you. Today I want to talk about the connected trade show — how data, discovery and digital journeys change what a day at an event feels like.'],
  ['01:10', 'audience', '[applause]'],
  ['01:16', 'speaker', 'It starts before anyone arrives. Visitors register ahead of the show, and their e-badge goes straight into the RX Now app.'],
  ['02:05', 'speaker', 'So when they walk through the doors, the kiosk prints their badge from the app in seconds, and the gate knows who they are.'],
  ['03:12', 'speaker', 'Recommendations come from the interests they told us about, so the first booth they visit is one they actually came for.'],
  ['04:40', 'speaker', 'On the show floor, guided routes take them to exhibitors, and Colleqt lets them scan a QR code to collect brochures instead of carrying paper.'],
  ['06:02', 'speaker', 'Everything they collect, every session they attend — like this one — is saved in RX Now.'],
  ['07:30', 'speaker', 'And after the show, that is where the value is: follow up on what you collected, and share it with your team.'],
  ['08:15', 'speaker', 'That is the connected trade show. Thank you!'],
  ['08:22', 'audience', '[applause]'],
];
export const SESSION_SECONDS = 12;
