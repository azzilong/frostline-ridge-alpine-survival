// Frostline Ridge — inventory and the bottom hotbar.
// Six slots, distinct shapes and colours so the bar reads at small size.
// Gathering adds, crafting spends; the selected slot is the build target.
import { HOTBAR } from './config.js';
import { clamp } from './random.js';

export function createInventory() {
  const items = { wood: 0, stone: 0, berries: 2, fibre: 0, torch: 0, snare: 0 };
  let selected = 0;

  return {
    items,
    get selected() { return selected; },
    select(i) { selected = clamp(i, 0, HOTBAR.length - 1); },
    selectedKey() { return HOTBAR[selected].key; },
    add(key, n = 1) { items[key] = (items[key] ?? 0) + n; },
    count(key) { return items[key] ?? 0; },
    has(cost) { return Object.entries(cost).every(([k, n]) => (items[k] ?? 0) >= n); },
    spend(cost) {
      if (!this.has(cost)) return false;
      for (const [k, n] of Object.entries(cost)) items[k] -= n;
      return true;
    },
    total() { return Object.values(items).reduce((a, b) => a + b, 0); },
    slots() { return HOTBAR.map((s) => ({ ...s, count: items[s.key] ?? 0 })); },
  };
}
