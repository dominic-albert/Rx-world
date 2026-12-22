// Casting for the expo crowd: a broad, respectful mix of ages, skin tones, body types, hairstyles,
// gender expressions and business / smart-casual outfits, so no two attendees look alike.
const SKIN = ['#f6d9c6', '#f1c9a5', '#ecbf9b', '#e3b08a', '#d9a77f', '#c99268', '#b98463', '#a8754f', '#8d5a3b', '#7a4a30', '#64402a', '#4f3322'];
const HAIR_YOUNG = ['#16110d', '#22170f', '#3b2a1e', '#5a3d26', '#7a4a26', '#a0662e', '#c9a46a', '#dcbf86', '#2a2a2a', '#6e2f1d'];
const HAIR_OLD = ['#8f8f8f', '#a8a8a8', '#c9c9c9', '#e0ddd6', '#5d5a57'];
const SUITS = ['#1f2533', '#2a2f3a', '#3b4150', '#20314f', '#4a4f57', '#5a4630', '#6d5c46', '#33413a', '#4a2f38', '#2d3c55'];
const BLAZERS = ['#b49a7a', '#7c8a6e', '#5b6f8f', '#8c4a3e', '#c7c2b8', '#3c5a74', '#6a5a7e', '#a65f45'];
const SHIRTS = ['#f4f5f7', '#dce7f3', '#eef0e8', '#f0e3df', '#cfe0ea', '#ffffff', '#e7e2f2'];
const TEES = ['#ffffff', '#1f1f24', '#2f4b6e', '#c9b79c', '#7c9a8a', '#d9a6a0', '#e8d9b0', '#40474f'];
const KNITS = ['#7a2e3a', '#355c4a', '#2b4c7e', '#c98b3c', '#8a8f96', '#d8cbb3', '#5a3f5e', '#a14e3a'];
const PANTS = ['#1f232b', '#2b2f38', '#3b4252', '#4a4237', '#6b6152', '#22324a', '#8a7d68', '#3a3a3e', '#25303d'];
const DRESSES = ['#1f2533', '#7a2e3a', '#2f5d62', '#c0784a', '#3b2f4d', '#40566e', '#8e6a8c'];
const SHOES = ['#141414', '#2b1d14', '#5a3820', '#7a4a28', '#efefef', '#3a3a3e'];
const SCARVES = ['#2f4858', '#7a2e3a', '#b9a38a', '#3d5a4a', '#5a3f5e', '#c98b3c', '#1f2533', '#d7b9b0'];
const EYES = ['#4a3424', '#3a2a1c', '#5b7b4a', '#3f7fc8', '#6b4a2a', '#2c2018'];

const pick = (a, r) => a[Math.floor(r() * a.length)];

export function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/**
 * role: 'visitor' | 'exhibitor' | 'staff'. brand colour dresses exhibitors in their booth colours.
 */
export function castPerson(r, { role = 'visitor', brand = null } = {}) {
  const fem = r() < 0.5;
  const age = r(); // 0 young … 1 senior
  const senior = age > 0.78;
  const skin = pick(SKIN, r);
  const darkSkin = SKIN.indexOf(skin) >= 7;
  const hair = senior ? pick(HAIR_OLD, r) : pick(HAIR_YOUNG, r);
  const build = 0.9 + r() * 0.26 + (senior ? 0.04 : 0);
  let hairStyle;
  if (fem) {
    hairStyle = pick(['long', 'long', 'bob', 'bun', 'ponytail', 'curly', 'short', darkSkin ? 'afro' : 'bob', 'hijab'], r);
    if (senior && hairStyle === 'long') hairStyle = 'bob';
  } else {
    hairStyle = pick(['short', 'short', 'buzz', 'quiff', 'curly', senior ? 'bald' : 'short', darkSkin ? 'afro' : 'buzz', r() < 0.15 ? 'ponytail' : 'short'], r);
    if (senior && r() < 0.4) hairStyle = 'bald';
  }
  const look = {
    toon: true, frame: fem ? 'f' : 'm', skin, hair, hairStyle, build, eyes: pick(EYES, r),
    height: (fem ? 0.95 : 1.0) + (r() - 0.5) * 0.09 - (senior ? 0.015 : 0),
    shoes: pick(SHOES, r), badge: true, shadow: true, tie: null, skirt: false, sleeves: 'long',
    lanyard: role === 'exhibitor' ? '#2f6bff' : role === 'staff' ? '#f2b705' : '#ff3d6e',
  };
  if (hairStyle === 'hijab') look.scarf = pick(SCARVES, r);
  if (!fem) { const fh = r(); if (fh < (senior ? 0.3 : 0.2)) look.beard = r() < 0.45 ? 'stubble' : 'full'; else if (fh < (senior ? 0.42 : 0.3)) look.moustache = r() < 0.5 ? 'beard' : true; }
  if (r() < 0.5) look.watch = true;
  if (r() < (senior ? 0.6 : 0.22)) look.glasses = pick(['#1a1a1a', '#3b2a1e', '#8a8f96', '#6b3a2a'], r);

  // Outfit
  const style = role === 'exhibitor' || role === 'staff' ? 'brand' : pick(['suit', 'suit', 'blazer', 'blazer', 'knit', 'shirt', fem ? 'dress' : 'polo'], r);
  if (style === 'brand') {
    // Exhibitors: booth-coloured polo or shirt, or a dark suit with a brand-coloured shirt.
    if (r() < 0.55) { look.shirt = brand || '#0b1f3a'; look.pants = pick(['#1f232b', '#2b2f38', '#3b4252'], r); look.sleeves = r() < 0.5 ? 'short' : 'long'; }
    else { look.jacket = pick(['#1f2533', '#2a2f3a', '#20314f'], r); look.shirt = brand || '#f4f5f7'; look.pants = look.jacket; }
  } else if (style === 'suit') {
    const c = pick(SUITS, r); look.jacket = c; look.pants = r() < 0.8 ? c : pick(PANTS, r); look.shirt = pick(SHIRTS, r);
    if (!fem && r() < 0.45) { look.tie = pick(['#7a1f2b', '#1f3a66', '#2d2d2d', '#3d5a4a', '#6b4a2a', '#4c5fb3'], r); if (r() < 0.4) look.tiePattern = 'plaid'; }
    if (role === 'visitor' && r() < 0.22) look.prop = 'briefcase';
    if (fem && r() < 0.35) { look.skirt = true; look.pants = c; }
  } else if (style === 'blazer') {
    look.jacket = pick(BLAZERS, r); look.shirt = pick(TEES, r); look.pants = pick(PANTS, r);
  } else if (style === 'knit') {
    look.shirt = pick(KNITS, r); look.pants = pick(PANTS, r);
  } else if (style === 'shirt') {
    look.shirt = pick(SHIRTS.concat(['#9fb7d0', '#c8d3bf']), r); look.pants = pick(PANTS, r); look.sleeves = r() < 0.3 ? 'short' : 'long';
  } else if (style === 'polo') {
    look.shirt = pick(TEES.concat(KNITS), r); look.pants = pick(PANTS, r); look.sleeves = 'short';
  } else { // dress
    const c = pick(DRESSES, r); look.shirt = c; look.pants = c; look.skirt = true; if (r() < 0.5) look.jacket = pick(['#1f2533', '#efe9df', '#3b4150'], r);
  }
  if (look.skirt) look.shoes = pick(['#141414', '#5a3820', '#7a2e3a', '#d9c3a5'], r);
  if (role === 'visitor' && look.prop !== 'briefcase') {
    const pr = r();
    look.prop = pr < 0.18 ? 'phone' : pr < 0.32 ? 'coffee' : pr < 0.42 ? 'backpack' : null;
  }
  return look;
}
