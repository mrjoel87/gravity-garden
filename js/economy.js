// Currency, upgrades, generators, offline earnings and the save file.
export const CONFIG = {
  offlineBaseHours: 4,        // offline cap before upgrades
  offlineHoursPerLevel: 2,
  offlineEfficiency: 1.0,     // share of the live rate earned while closed
  crystalBase: 5,
  crystalRespawn: 75,         // seconds
};

export const SAVE_KEY = 'gravity-garden-v1';

export const UPGRADES = {
  accel:    { name: 'Acceleration',    desc: 'Get rolling sooner',            max: 8,  base: 60,  growth: 1.75 },
  speed:    { name: 'Top Speed',       desc: 'A faster roll',                 max: 8,  base: 80,  growth: 1.75 },
  jump:     { name: 'Jump Height',     desc: 'Higher flicks',                 max: 6,  base: 120, growth: 1.9 },
  grip:     { name: 'Surface Grip',    desc: 'Tighter control',               max: 6,  base: 90,  growth: 1.8 },
  magnet:   { name: 'Crystal Magnet',  desc: 'Attract crystals from further', max: 8,  base: 70,  growth: 1.8 },
  value:    { name: 'Crystal Value',   desc: '+25% per crystal collected',    max: 25, base: 100, growth: 1.55 },
  passive:  { name: 'Passive Income',  desc: '+15% from every generator',     max: 25, base: 200, growth: 1.6 },
  offline:  { name: 'Offline Storage', desc: '+2 hours of offline earnings',  max: 10, base: 250, growth: 1.8 },
};

export const GENERATORS = {
  sprout: { name: 'Crystal Sprout', desc: 'An automatic crystal generator', perMin: 6,  base: 40,  growth: 1.17, max: 40 },
  mine:   { name: 'Crystal Mine',   desc: 'Digs deep for bigger hauls',     perMin: 45, base: 500, growth: 1.2,  max: 30 },
};

export const CIRCUIT = { maxLevel: 10, maxMarbles: 8, perMin: 14 };
const CIRCUIT_SCALE = { sky: 1, neon: 3, zen: 7, space: 16 };

export const SKINS = [
  { id: 'blue',     name: 'Blue Glass',    need: null },
  { id: 'clear',    name: 'Clear Crystal', need: ['lifetime', 150] },
  { id: 'stripes',  name: 'Retro Stripes', need: ['jumps', 40] },
  { id: 'chrome',   name: 'Polished Chrome', need: ['courses', 1] },
  { id: 'ocean',    name: 'Ocean Glass',   need: ['secrets', 2] },
  { id: 'pearl',    name: 'Pearl',         need: ['lifetime', 2000] },
  { id: 'obsidian', name: 'Obsidian',      need: ['secrets', 4] },
  { id: 'gold',     name: 'Liquid Gold',   need: ['lifetime', 10000] },
  { id: 'lava',     name: 'Lava',          need: ['courses', 5] },
  { id: 'galaxy',   name: 'Galaxy',        need: ['worlds', 4] },
];
export const TRAILS = [
  { id: 'none', name: 'No trail', need: null },
  { id: 'mist', name: 'Morning Mist', need: ['lifetime', 80] },
  { id: 'petals', name: 'Petal Drift', need: ['secrets', 1] },
  { id: 'sparks', name: 'Starlight', need: ['courses', 2] },
  { id: 'rainbow', name: 'Rainbow Ribbon', need: ['lifetime', 5000] },
];
export const JUMPFX = [
  { id: 'puff', name: 'Soft Puff', need: null },
  { id: 'stars', name: 'Star Burst', need: ['jumps', 100] },
  { id: 'petals', name: 'Blossom Pop', need: ['worlds', 3] },
];
export const LANDFX = [
  { id: 'dust', name: 'Dust Ring', need: null },
  { id: 'ripple', name: 'Light Ripple', need: ['jumps', 200] },
  { id: 'confetti', name: 'Confetti', need: ['courses', 3] },
];
export const COLLECTFX = [
  { id: 'sparkle', name: 'Sparkle', need: null },
  { id: 'bubbles', name: 'Bubbles', need: ['lifetime', 600] },
  { id: 'fireworks', name: 'Fireworks', need: ['secrets', 6] },
];
export const NEED_TEXT = {
  lifetime: n => `Earn ${n.toLocaleString()} crystals in total`,
  jumps: n => `Jump ${n} times`,
  courses: n => `Finish ${n} different course${n > 1 ? 's' : ''}`,
  secrets: n => `Find ${n} secret${n > 1 ? 's' : ''}`,
  worlds: n => `Unlock ${n} worlds`,
};

export function freshSave() {
  return {
    version: 1,
    crystals: 0, lifetime: 0, jumps: 0,
    world: 'sky',
    worlds: { sky: true },
    owned: {},
    upgrades: {},
    gens: {},                  // world -> {sprout, mine, circuit, marbles}
    secrets: {},
    courses: {},
    checkpoints: {},
    cosmetics: { skin: 'blue', trail: 'none', jump: 'puff', land: 'dust', collect: 'sparkle' },
    unlockedSeen: {},
    settings: {
      controls: 'motion', tiltSens: 1, flickSens: 1, smoothing: 0.25, neutral: { pitch: 35, roll: 0 },
      calibrated: false, haptics: true, music: 0.55, sfx: 0.8, quality: 'medium',
      jumpButton: true, touchStick: true, cameraFollow: true,
    },
    lastActive: Date.now(),
  };
}

export function mergeSave(raw) {
  const base = freshSave();
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base, ...raw };
  for (const k of ['worlds', 'owned', 'upgrades', 'gens', 'secrets', 'courses', 'checkpoints', 'cosmetics', 'unlockedSeen', 'settings'])
    out[k] = { ...base[k], ...(raw[k] || {}) };
  return out;
}

export function loadSave(storage = localStorage) {
  try { return mergeSave(JSON.parse(storage.getItem(SAVE_KEY))); }
  catch { return freshSave(); }
}
export function writeSave(s, storage = localStorage, now = Date.now()) {
  s.lastActive = now;
  try { storage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}

export const level = (s, id) => s.upgrades[id] || 0;
export const gen = (s, w) => s.gens[w] || (s.gens[w] = { sprout: 0, mine: 0, circuit: 0, marbles: 0 });

export function upgradeCost(s, id) {
  const u = UPGRADES[id], l = level(s, id);
  return l >= u.max ? null : Math.round(u.base * Math.pow(u.growth, l));
}
export function generatorCost(s, w, id) {
  const g = GENERATORS[id], n = gen(s, w)[id];
  return n >= g.max ? null : Math.round(g.base * Math.pow(g.growth, n) * Math.sqrt(CIRCUIT_SCALE[w]));
}
export function circuitCost(s, w) {
  const l = gen(s, w).circuit;
  return l >= CIRCUIT.maxLevel ? null : Math.round(220 * CIRCUIT_SCALE[w] * Math.pow(1.7, l));
}
export function marbleCost(s, w) {
  const n = gen(s, w).marbles;
  return !gen(s, w).circuit || n >= CIRCUIT.maxMarbles ? null : Math.round(180 * CIRCUIT_SCALE[w] * Math.pow(1.85, Math.max(0, n - 1)));
}

export const circuitRate = (s, w) => { const g = gen(s, w); return CIRCUIT.perMin * g.circuit * g.marbles * CIRCUIT_SCALE[w]; };

export function incomePerMinute(s) {
  let total = 0;
  for (const w of Object.keys(s.gens)) {
    const g = s.gens[w];
    total += (g.sprout * GENERATORS.sprout.perMin + g.mine * GENERATORS.mine.perMin) * Math.sqrt(CIRCUIT_SCALE[w]) + circuitRate(s, w);
  }
  return total * (1 + 0.15 * level(s, 'passive'));
}

/** Exploring stays worthwhile: a crystal is also worth a few seconds of passive income. */
export function crystalValue(s, big = false) {
  const v = CONFIG.crystalBase * (1 + 0.25 * level(s, 'value')) + incomePerMinute(s) * 0.04;
  return Math.round(v * (big ? 8 : 1));
}

export const offlineCapHours = s => CONFIG.offlineBaseHours + CONFIG.offlineHoursPerLevel * level(s, 'offline');

export function offlineEarnings(s, now = Date.now()) {
  const away = Math.max(0, (now - s.lastActive) / 1000);
  const counted = Math.min(away, offlineCapHours(s) * 3600);
  return { away, counted, capped: away > counted, amount: Math.floor(incomePerMinute(s) / 60 * counted * CONFIG.offlineEfficiency) };
}

export function earn(s, n) { s.crystals += n; s.lifetime += n; }
export function spend(s, n) { if (n === null || s.crystals < n) return false; s.crystals -= n; return true; }

export function progress(s, key) {
  if (key === 'lifetime') return s.lifetime;
  if (key === 'jumps') return s.jumps;
  if (key === 'courses') return Object.keys(s.courses).length;
  if (key === 'secrets') return Object.keys(s.secrets).length;
  if (key === 'worlds') return Object.keys(s.worlds).length;
  return 0;
}
export const unlocked = (s, item) => !item.need || progress(s, item.need[0]) >= item.need[1];

export function stats(s) {
  return {
    accel: 15 * (1 + 0.06 * level(s, 'accel')),
    maxSpeed: 11 * (1 + 0.055 * level(s, 'speed')),
    grip: 1 + 0.05 * level(s, 'grip'),
    jumpMin: 1.35 + 0.12 * level(s, 'jump'),
    jumpMax: 3.3 + 0.25 * level(s, 'jump'),
    magnet: 1.15 + 0.35 * level(s, 'magnet'),
  };
}

export function format(n) {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString('en-US');
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e5 ? 1 : 0) + 'k';
  return (n / 1e6).toFixed(2) + 'M';
}
