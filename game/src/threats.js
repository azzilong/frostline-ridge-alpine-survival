// Frostline Ridge — wolf threat AI.
// Grey wolves stalk from the treeline at dusk and hunt at night. They circle
// at the edge of firelight, lunge when the player is cold and alone, and
// break off when struck by the axe or driven back by torch and campfire.
// The camera shows the danger before it arrives: wolves howl and show a red
// alert marker while still off-screen.
import { CONFIG } from './config.js';
import { clamp } from './random.js';

export function createThreats(rng) {
  const wolves = [];
  let spawnTimer = 6;
  let howlTimer = 20;

  function spawnWolf(x, y) {
    wolves.push({
      x, y, hp: 60, state: 'stalk', // stalk -> approach -> attack -> flee
      angle: rng.range(0, Math.PI * 2),
      attackCd: 0, hitFlash: 0, howled: false, speedJitter: rng.range(0.85, 1.15),
      fleeT: 0, // seconds the wolf keeps fleeing after an axe hit
    });
  }

  function spawnPack(px, py, count) {
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(420, 620);
      spawnWolf(px + Math.cos(a) * d, py + Math.sin(a) * d);
    }
  }

  function update(dt, ctx) {
    // ctx: { player, phase, day, nearFire, hasTorch, onPlayerHit, onWolfDown }
    spawnTimer -= dt;
    howlTimer -= dt;
    if (howlTimer <= 0) {
      howlTimer = rng.range(24, 40);
      if (wolves.length > 0 && ctx.onHowl) ctx.onHowl();
    }
    if (spawnTimer <= 0) {
      spawnTimer = ctx.phase === 'night' ? rng.range(9, 15) : rng.range(22, 34);
      const want = ctx.phase === 'night' ? Math.min(2 + ctx.day, 5) : 1;
      if (wolves.length < want) spawnPack(ctx.player.x, ctx.player.y, 1);
    }
    const p = ctx.player;
    for (const w of wolves) {
      w.attackCd -= dt;
      w.hitFlash = Math.max(0, w.hitFlash - dt);
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      const fireScare = ctx.nearFire && d < 300;
      const torchScare = ctx.hasTorch && d < 170;
      if (w.fleeT > 0) { w.fleeT -= dt; w.state = 'flee'; }
      else if (w.hp <= 0) { w.state = 'flee'; }
      else if (fireScare || torchScare) { w.state = 'flee'; }
      else if (d < CONFIG.wolfAttackRange) { w.state = 'attack'; }
      else if (d < 420 || ctx.phase === 'night') { w.state = 'approach'; }
      else { w.state = 'stalk'; }

      const speed = CONFIG.wolfSpeed * w.speedJitter * (w.state === 'flee' ? 1.5 : 1);
      const dx = p.x - w.x;
      const dy = p.y - w.y;
      const len = Math.hypot(dx, dy) || 1;
      if (w.state === 'approach') { w.x += (dx / len) * speed * dt; w.y += (dy / len) * speed * dt; }
      else if (w.state === 'flee') { w.x -= (dx / len) * speed * dt; w.y -= (dy / len) * speed * dt; }
      else if (w.state === 'stalk') {
        w.angle += dt * 0.5;
        w.x += Math.cos(w.angle) * 30 * dt;
        w.y += Math.sin(w.angle) * 30 * dt;
      }
      if (w.state === 'attack' && w.attackCd <= 0 && d < CONFIG.wolfAttackRange + 8) {
        w.attackCd = CONFIG.wolfAttackCooldownSec;
        if (ctx.onPlayerHit) ctx.onPlayerHit(CONFIG.wolfAttackDamage);
      }
      w.x = clamp(w.x, 40, 2560);
      w.y = clamp(w.y, 40, 1760);
    }
    // Remove fled wolves once they are far away; remove the fallen.
    for (let i = wolves.length - 1; i >= 0; i--) {
      const w = wolves[i];
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      if (w.hp <= 0 && w.state === 'flee' && d > 500) { wolves.splice(i, 1); if (ctx.onWolfDown) ctx.onWolfDown(); }
      else if (w.state === 'flee' && d > 700) { wolves.splice(i, 1); }
    }
  }

  function axeSwing(px, py, facing) {
    let hits = 0;
    for (const w of wolves) {
      const d = Math.hypot(w.x - px, w.y - py);
      if (d > CONFIG.axeRange) continue;
      const ang = Math.atan2(w.y - py, w.x - px);
      let diff = Math.abs(ang - facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 1.1) {
        w.hp -= CONFIG.axeDamage;
        w.hitFlash = 0.25;
        w.fleeT = 3;
        w.state = 'flee';
        hits += 1;
      }
    }
    return hits;
  }

  function nearestThreat(px, py) {
    let best = null;
    let bestD = Infinity;
    for (const w of wolves) {
      const d = Math.hypot(w.x - px, w.y - py);
      if (d < bestD) { bestD = d; best = w; }
    }
    return best ? { wolf: best, dist: bestD } : null;
  }

  return { wolves, update, spawnPack, spawnWolf, axeSwing, nearestThreat };
}
