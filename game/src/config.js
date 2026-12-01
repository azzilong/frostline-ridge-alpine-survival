// Frostline Ridge — shared tuning constants for the alpine survival loop.
// One place holds every number the other modules read, so balance tweaks
// never require hunting through render or AI code.
export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 720,
  worldWidth: 2600,
  worldHeight: 1800,
  // A full day lasts 150 seconds of play; night is the dangerous third.
  dayLengthSec: 150,
  nightsToWin: 3,
  playerSpeed: 210,
  playerRadius: 18,
  gatherRange: 78,
  gatherTimeSec: 0.9,
  wolfSpeed: 132,
  wolfAttackRange: 44,
  wolfAttackDamage: 9,
  wolfAttackCooldownSec: 1.4,
  axeDamage: 34,
  axeRange: 86,
  // Survival drains, per second, before shelter/fire modifiers apply.
  hungerDrainPerSec: 0.55,
  warmthDrainDayPerSec: 0.35,
  warmthDrainNightPerSec: 1.5,
  healthDrainStarvingPerSec: 1.6,
  healthDrainFreezingPerSec: 2.2,
  healthRegenPerSec: 1.1,
  berryHeal: 12,
  berryHunger: 26,
  campfireWarmthRadius: 260,
  shelterWarmthRadius: 190,
  // Starting loadout: enough to reach the first trees, never enough to coast.
  startWood: 0,
  startStone: 0,
  startBerries: 2,
  startFibre: 0,
};

// Recipe table: what crafting and building cost, and what they give back.
// The loop is gather -> craft/build -> survive the night -> gather again.
export const RECIPES = {
  campfire: { name: 'Campfire', wood: 5, stone: 3, fibre: 0, desc: 'Warmth + light. Wolves keep their distance.' },
  shelter: { name: 'Snow Shelter', wood: 8, stone: 0, fibre: 4, desc: 'Blocks the wind. Warmth recovers inside.' },
  torch: { name: 'Pine Torch', wood: 2, stone: 0, fibre: 1, desc: 'Carried light. Scares wolves at close range.' },
  snare: { name: 'Berry Snare', wood: 1, stone: 0, fibre: 2, desc: 'Catches snowberries each dawn. Place near bushes.' },
};

export const HOTBAR = [
  { key: 'wood', label: 'Pinewood', color: '#8a5a2b' },
  { key: 'stone', label: 'Stone', color: '#9aa3ad' },
  { key: 'berries', label: 'Snowberries', color: '#d94f6a' },
  { key: 'fibre', label: 'Fibre', color: '#c9b458' },
  { key: 'torch', label: 'Torch', color: '#ff9a3c' },
  { key: 'snare', label: 'Snare', color: '#7fb069' },
];
