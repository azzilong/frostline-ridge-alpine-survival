// Frostline Ridge — crafting and building.
// Recipes turn gathered wood, stone and fibre into things that answer a
// danger: a campfire for warmth and wolf-repellent light, a snow shelter
// against the wind, a torch to carry, a snare that harvests berries at dawn.
import { RECIPES } from './config.js';

export function createCrafting(inventory) {
  const built = { campfire: [], shelter: [], torch: 0, snare: [] };

  function costOf(key) {
    const r = RECIPES[key];
    return { wood: r.wood, stone: r.stone, fibre: r.fibre };
  }

  function canBuild(key) {
    return inventory.has(costOf(key));
  }

  // Returns the placed structure, or null when the player cannot afford it.
  function build(key, x, y) {
    if (!canBuild(key)) return null;
    inventory.spend(costOf(key));
    if (key === 'campfire') {
      const c = { x, y, lit: true, fuel: 100 };
      built.campfire.push(c);
      return c;
    }
    if (key === 'shelter') {
      const s = { x, y, built: true };
      built.shelter.push(s);
      return s;
    }
    if (key === 'torch') { built.torch += 1; return { x, y, torch: true }; }
    if (key === 'snare') {
      const s = { x, y, ready: false };
      built.snare.push(s);
      return s;
    }
    return null;
  }

  function nearestCampfire(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const c of built.campfire) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  function nearestShelter(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const s of built.shelter) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  // Snares fill overnight; dawn harvests them into berries.
  function dawnHarvest() {
    let gained = 0;
    for (const s of built.snare) { if (!s.ready) { s.ready = true; gained += 3; } }
    if (gained > 0) inventory.add('berries', gained);
    return gained;
  }

  return { built, costOf, canBuild, build, nearestCampfire, nearestShelter, dawnHarvest, recipes: RECIPES };
}
