// Frostline Ridge — world generation and gathering nodes.
// A seeded ridge: pine stands, berry bushes, boulder fields, a flat camp
// shelf near the spawn, and a frozen tarn. Nodes regrow slowly so the player
// can keep gathering across all three nights.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const trees = [];
  const bushes = [];
  const rocks = [];
  const stumps = [];

  // Pine stands cluster on the lower slopes; the ridge crest stays open.
  for (let i = 0; i < 90; i++) {
    const x = rng.range(80, CONFIG.worldWidth - 80);
    const y = rng.range(420, CONFIG.worldHeight - 80);
    if (Math.hypot(x - 1300, y - 700) < 260) continue; // keep the camp shelf clear
    trees.push({ x, y, r: rng.range(15, 24), wood: 3, sway: rng.range(0, 6.28), kind: 'pine' });
  }
  for (let i = 0; i < 46; i++) {
    bushes.push({ x: rng.range(90, CONFIG.worldWidth - 90), y: rng.range(380, CONFIG.worldHeight - 90), r: rng.range(13, 19), berries: 3, kind: 'bush' });
  }
  for (let i = 0; i < 60; i++) {
    rocks.push({ x: rng.range(60, CONFIG.worldWidth - 60), y: rng.range(120, CONFIG.worldHeight - 60), r: rng.range(12, 26), stone: 3, kind: 'rock' });
  }
  // Decorative fibre tufts (dry ridge grass poking through snow).
  const tufts = [];
  for (let i = 0; i < 70; i++) tufts.push({ x: rng.range(60, CONFIG.worldWidth - 60), y: rng.range(300, CONFIG.worldHeight - 60), fibre: 2 });

  const camp = { x: 1300, y: 700 };
  const tarn = { x: 420, y: 1420, rx: 260, ry: 110 }; // frozen tarn, lower-left

  function nearestNode(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    const consider = (list, type) => {
      for (const n of list) {
        const amount = n.wood ?? n.berries ?? n.stone ?? n.fibre ?? 0;
        if (amount <= 0) continue;
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < bestD) { bestD = d; best = { ...n, type, ref: n }; }
      }
    };
    consider(trees, 'tree');
    consider(bushes, 'bush');
    consider(rocks, 'rock');
    consider(tufts, 'tuft');
    return best;
  }

  // One gather tick: take from the node, leave a stump when a tree is felled.
  function gather(node) {
    if (!node) return null;
    const n = node.ref;
    if (node.type === 'tree') { n.wood -= 1; if (n.wood <= 0) stumps.push({ x: n.x, y: n.y }); return { key: 'wood', amount: 1, label: '+1 Pinewood' }; }
    if (node.type === 'bush') { n.berries -= 1; return { key: 'berries', amount: 1, label: '+1 Snowberries' }; }
    if (node.type === 'rock') { n.stone -= 1; return { key: 'stone', amount: 1, label: '+1 Stone' }; }
    if (node.type === 'tuft') { n.fibre -= 1; return { key: 'fibre', amount: 1, label: '+1 Fibre' }; }
    return null;
  }

  // Nodes slowly regrow at dawn so later nights stay playable.
  function dawnRegrow() {
    for (const t of trees) if (t.wood < 3) t.wood += 1;
    for (const b of bushes) if (b.berries < 3) b.berries += 1;
    for (const r of rocks) if (r.stone < 3) r.stone += 1;
    for (const t of tufts) if (t.fibre < 2) t.fibre += 1;
  }

  return { trees, bushes, rocks, tufts, stumps, camp, tarn, nearestNode, gather, dawnRegrow };
}
