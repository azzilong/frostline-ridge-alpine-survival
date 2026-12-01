// Frostline Ridge — health, hunger and warmth.
// Three meters, one trade-off: food heals hunger, shelter and campfire
// restore warmth, and both empty meters drain health. Eating now versus
// saving berries for the cold night is the game's central choice.
import { CONFIG } from './config.js';
import { clamp } from './random.js';

export function createVitals() {
  const v = { health: 100, hunger: 100, warmth: 100 };

  function update(dt, env) {
    // env: { phase, nearFire, inShelter, hasTorch }
    v.hunger = clamp(v.hunger - CONFIG.hungerDrainPerSec * dt, 0, 100);
    let warmthDrain = env.phase === 'night' ? CONFIG.warmthDrainNightPerSec : CONFIG.warmthDrainDayPerSec;
    if (env.nearFire) warmthDrain -= 2.4;
    if (env.inShelter) warmthDrain -= 1.8;
    if (env.hasTorch) warmthDrain -= 0.5;
    v.warmth = clamp(v.warmth - warmthDrain * dt, 0, 100);
    // Warmth recovers fast beside a campfire; slowly inside a shelter.
    if (env.nearFire) v.warmth = clamp(v.warmth + 6 * dt, 0, 100);
    else if (env.inShelter && env.phase !== 'night') v.warmth = clamp(v.warmth + 2 * dt, 0, 100);

    let drain = 0;
    if (v.hunger <= 0) drain += CONFIG.healthDrainStarvingPerSec;
    if (v.warmth <= 0) drain += CONFIG.healthDrainFreezingPerSec;
    if (drain > 0) v.health = clamp(v.health - drain * dt, 0, 100);
    else if (v.health > 0 && v.hunger > 25 && v.warmth > 25) v.health = clamp(v.health + CONFIG.healthRegenPerSec * dt, 0, 100);
  }

  return {
    v,
    update,
    damage(amount) { v.health = clamp(v.health - amount, 0, 100); },
    eatBerries() {
      if (v.hunger >= 100 && v.health >= 100) return false;
      v.hunger = clamp(v.hunger + CONFIG.berryHunger, 0, 100);
      v.health = clamp(v.health + CONFIG.berryHeal, 0, 100);
      return true;
    },
    isDead() { return v.health <= 0; },
    // Spend food to heal: the crafting menu's emergency trade.
    spendFoodToHeal() {
      if (v.health >= 100) return false;
      v.health = clamp(v.health + 20, 0, 100);
      return true;
    },
  };
}
