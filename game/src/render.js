// Frostline Ridge — all canvas drawing: sky, ridge, camp, creatures, HUD.
// One renderer, three layers: background (sky, peaks, snow), world (nodes,
// shelter, campfire, player, wolves) and HUD (meters, dial, hotbar, menus).
// The cover frame is a dusk render: low sun and rising moon share the sky,
// so day and night read in a single frame.
import { CONFIG, HOTBAR, RECIPES } from './config.js';
import { clamp, lerp } from './random.js';

function skyColors(phase, light) {
  if (phase === 'day' || phase === 'dawn') return ['#7fb2d9', '#cfe8f2', '#eef6f8'];
  if (phase === 'dusk') return ['#3a4a7a', '#c96a4a', '#f2b06a'];
  return ['#0b1226', '#16233f', '#24365e'];
}

function drawSky(ctx, W, H, dn) {
  const phase = dn.state.phase;
  const cols = skyColors(phase, dn.light());
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, cols[0]);
  g.addColorStop(0.6, cols[1]);
  g.addColorStop(1, cols[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.62);
  // Stars fade in as the light falls; aurora shimmers at night.
  const starAlpha = clamp(1 - dn.light(), 0, 1);
  if (starAlpha > 0.05) {
    ctx.fillStyle = `rgba(255,255,255,${0.85 * starAlpha})`;
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 137.5) % 1280);
      const sy = ((i * 89.3) % 240);
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    }
  }
  if (dn.state.aurora > 0.05) {
    ctx.save();
    ctx.globalAlpha = dn.state.aurora * 0.16;
    ctx.fillStyle = '#8affd2';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(240 + i * 300, 70 + i * 16, 180, 13, -0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Granite peaks along the horizon.
  ctx.fillStyle = phase === 'night' ? '#1a2742' : '#5d7396';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  const peaks = [[0, 300], [140, 180], [300, 320], [470, 150], [640, 300], [820, 170], [1000, 310], [1150, 200], [1280, 300]];
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.lineTo(1280, H * 0.62);
  ctx.closePath();
  ctx.fill();
  // Snow caps on the two tallest peaks.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(430, 190); ctx.lineTo(470, 150); ctx.lineTo(510, 190); ctx.lineTo(490, 178); ctx.lineTo(470, 196); ctx.lineTo(450, 178); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(785, 205); ctx.lineTo(820, 170); ctx.lineTo(855, 205); ctx.lineTo(838, 192); ctx.lineTo(820, 208); ctx.lineTo(802, 192); ctx.closePath(); ctx.fill();
  // Sun low on one horizon, moon rising on the other — the dusk cover.
  // Drawn after the peaks so neither body hides behind a mountain.
  const sun = dn.sunPos();
  const moon = dn.moonPos();
  if (phase !== 'night') {
    const sx = sun.x * W;
    const sy = sun.y * H * 0.62;
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    sg.addColorStop(0, 'rgba(255,214,120,0.95)');
    sg.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 90, sy - 90, 180, 180);
    ctx.fillStyle = '#ffdf8a';
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
  }
  if (phase === 'dusk' || phase === 'night') {
    const mx = moon.x * W;
    const my = moon.y * H * 0.62;
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,190,210,0.7)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 7, my + 7, 4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGround(ctx, W, H, cam, world, dn) {
  // Snow field with soft drifts and wind-blown streaks.
  const light = dn.light();
  ctx.fillStyle = light > 0.6 ? '#e8eef4' : light > 0.3 ? '#c9d4e2' : '#8fa0b8';
  ctx.fillRect(0, H * 0.55, W, H * 0.45);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 26; i++) {
    const dx = ((i * 211) % 1400) - 60 - cam.x * 0.02;
    const dy = H * 0.58 + ((i * 67) % 280);
    ctx.beginPath(); ctx.ellipse(dx, dy, 60 + (i % 4) * 22, 10, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Frozen tarn, lower-left of the world.
  const t = world.tarn;
  const tx = t.x - cam.x;
  const ty = t.y - cam.y;
  if (tx > -300 && tx < W + 300 && ty > -200 && ty < H + 200) {
    ctx.fillStyle = '#9fc6dd';
    ctx.beginPath(); ctx.ellipse(tx, ty, t.rx, t.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(tx, ty, t.rx - 14, t.ry - 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawPine(ctx, x, y, r, sway, light) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(sway) * 0.02);
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(-4, -6, 8, 16);
  const shade = light > 0.6 ? '#2e6b46' : '#1d4a32';
  ctx.fillStyle = shade;
  ctx.beginPath(); ctx.moveTo(0, -r * 2.6); ctx.lineTo(r * 0.95, -r * 0.4); ctx.lineTo(-r * 0.95, -r * 0.4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -r * 2.0); ctx.lineTo(r * 0.8, r * 0.3); ctx.lineTo(-r * 0.8, r * 0.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(0, -r * 2.6); ctx.lineTo(r * 0.4, -r * 1.9); ctx.lineTo(-r * 0.4, -r * 1.9); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBush(ctx, x, y, r, berriesLeft) {
  ctx.fillStyle = '#3f7a4e';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x - r * 0.5, y + 4, r * 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.5, y + 4, r * 0.7, 0, Math.PI * 2); ctx.fill();
  if (berriesLeft > 0) {
    ctx.fillStyle = '#d94f6a';
    for (let i = 0; i < berriesLeft; i++) {
      ctx.beginPath(); ctx.arc(x - 8 + i * 8, y - 6 + (i % 2) * 8, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawShelter(ctx, x, y) {
  // Snow shelter: domed drift with a dark doorway and a windbreak of pines.
  ctx.fillStyle = '#f4f8fb';
  ctx.beginPath(); ctx.ellipse(x, y, 64, 40, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#c8d4e0';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, 64, 40, 0, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#2b2f38';
  ctx.beginPath(); ctx.ellipse(x, y - 2, 18, 22, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,90,0.9)';
  ctx.beginPath(); ctx.ellipse(x, y - 2, 8, 10, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 26 - 3, y - 46, 6, 46);
}

function drawCampfire(ctx, x, y, t, lit) {
  ctx.fillStyle = '#7d7468';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.save(); ctx.translate(x, y + 4); ctx.rotate(0.5); ctx.fillRect(-22, -3, 44, 6); ctx.rotate(-1); ctx.fillRect(-22, -3, 44, 6); ctx.restore();
  if (!lit) return;
  const flick = Math.sin(t * 9) * 3 + Math.sin(t * 23) * 2;
  const glow = ctx.createRadialGradient(x, y - 6, 4, x, y - 6, 120);
  glow.addColorStop(0, 'rgba(255,180,70,0.55)');
  glow.addColorStop(1, 'rgba(255,180,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 120, y - 126, 240, 240);
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath(); ctx.moveTo(x, y - 34 + flick); ctx.quadraticCurveTo(x + 16, y - 8, x, y + 6); ctx.quadraticCurveTo(x - 16, y - 8, x, y - 34 + flick); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(x, y - 20 + flick * 0.5); ctx.quadraticCurveTo(x + 9, y - 2, x, y + 6); ctx.quadraticCurveTo(x - 9, y - 2, x, y - 20 + flick * 0.5); ctx.fill();
  // Smoke curls up from the fire.
  ctx.fillStyle = 'rgba(200,200,200,0.35)';
  for (let i = 0; i < 3; i++) {
    const sy = y - 40 - ((t * 22 + i * 26) % 78);
    ctx.beginPath(); ctx.arc(x + Math.sin(t * 2 + i) * 8, sy, 5 + i * 2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayer(ctx, p, t) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.35, 1.35);
  const walking = p.moving ? Math.sin(t * 12) * 3 : 0;
  // Shadow on the snow.
  ctx.fillStyle = 'rgba(20,30,50,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 14, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Legs, parka body, head with fur hood.
  ctx.fillStyle = '#2c3e50';
  ctx.fillRect(-9, 2 + walking, 7, 12);
  ctx.fillRect(2, 2 - walking, 7, 12);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath(); ctx.roundRect(-13, -14, 26, 20, 7); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(0, -22, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.beginPath(); ctx.arc(0, -24, 11, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath(); ctx.arc(-4, -22, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(4, -22, 1.8, 0, Math.PI * 2); ctx.fill();
  // Axe in hand, angled toward the facing direction.
  ctx.save();
  ctx.translate(14, -6);
  ctx.rotate(p.facing + 0.6);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-2, -14, 4, 26);
  ctx.fillStyle = '#b9c4cc';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(12, -10); ctx.lineTo(12, -4); ctx.lineTo(0, -8); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Torch glow when carrying one.
  if (p.hasTorch) {
    const tg = ctx.createRadialGradient(0, 0, 4, 0, 0, 110);
    tg.addColorStop(0, 'rgba(255,170,60,0.4)');
    tg.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(-110, -110, 220, 220);
  }
  ctx.restore();
}

function drawWolf(ctx, w, t) {
  ctx.save();
  ctx.translate(w.x, w.y);
  const dir = w.facing >= 0 ? 1 : -1;
  ctx.scale(dir, 1);
  ctx.fillStyle = 'rgba(20,30,50,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 10, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
  const flash = w.hitFlash > 0;
  ctx.fillStyle = flash ? '#d8dee6' : '#6b7280';
  // Body, tail, legs, head with ears and snout.
  ctx.beginPath(); ctx.ellipse(0, -2, 26, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-24, -6); ctx.quadraticCurveTo(-40, -14, -38, 2); ctx.quadraticCurveTo(-30, -2, -24, 2); ctx.fill();
  ctx.fillStyle = flash ? '#d8dee6' : '#5a616e';
  ctx.fillRect(-18, 6, 5, 10); ctx.fillRect(-6, 6, 5, 10); ctx.fillRect(6, 6, 5, 10); ctx.fillRect(16, 6, 5, 10);
  ctx.beginPath(); ctx.arc(24, -10, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, -18); ctx.lineTo(19, -28); ctx.lineTo(23, -18); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(26, -19); ctx.lineTo(30, -28); ctx.lineTo(33, -18); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(32, -12); ctx.lineTo(42, -8); ctx.lineTo(32, -4); ctx.closePath(); ctx.fill();
  // Red eyes — the threat reads even at small size.
  ctx.fillStyle = '#ff2e2e';
  ctx.beginPath(); ctx.arc(27, -12, 2.6, 0, Math.PI * 2); ctx.fill();
  if (w.state === 'attack') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(34, -4, 6, 4);
  }
  ctx.restore();
  // Health bar over a wounded wolf.
  if (w.hp < 60) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 22, w.y - 40, 44, 6);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(w.x - 21, w.y - 39, 42 * (w.hp / 60), 4);
  }
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(10,16,28,0.72)';
  ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 6); ctx.fill();
  ctx.fillStyle = '#202835';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h, 4); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${label} ${Math.round(value)}`, x + 8, y + h / 2 + 0.5);
}

export function drawHUD(ctx, g) {
  const W = CONFIG.canvasWidth;
  const v = g.vitals.v;
  // Top-left meters: health, hunger, warmth — big bars, labelled, numbered.
  bar(ctx, 18, 16, 250, 20, v.health / 100, '#e74c3c', '♥ Health', v.health);
  bar(ctx, 18, 46, 250, 20, v.hunger / 100, '#e67e22', '🍖 Hunger', v.hunger);
  bar(ctx, 18, 76, 250, 20, v.warmth / 100, '#3498db', '🔥 Warmth', v.warmth);
  // Top-right: day label + day/night dial with sun and moon.
  ctx.fillStyle = 'rgba(10,16,28,0.72)';
  ctx.beginPath(); ctx.roundRect(W - 268, 12, 250, 62, 8); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(g.dayNight.label(), W - 178, 32);
  const cx = W - 178;
  const cy = 58;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 12, Math.PI, 0); ctx.stroke();
  const t = g.dayNight.state.time;
  const ang = Math.PI + t * Math.PI;
  const hx = cx + Math.cos(ang) * 12;
  const hy = cy + Math.sin(ang) * 12;
  ctx.fillStyle = g.dayNight.state.phase === 'night' ? '#f4f1de' : '#ffdf8a';
  ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '12px sans-serif';
  ctx.fillText('☀ day', cx - 62, cy + 4);
  ctx.fillText('☾ night', cx + 62, cy + 4);
  // Threat warning + objective line.
  const threat = g.threats.nearestThreat(g.player.x, g.player.y);
  ctx.textAlign = 'left';
  if (threat && threat.dist < 700) {
    ctx.fillStyle = '#ff5252';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`⚠ WOLF ${Math.round(threat.dist)}m — stay near the campfire!`, 18, 122);
  }
  ctx.fillStyle = '#fff';
  ctx.font = '15px sans-serif';
  ctx.fillText(g.objective, 18, 146);
  // Bottom hotbar: six slots, distinct icons, selected slot highlighted.
  const slots = g.inventory.slots();
  const bw = 62;
  const bh = 64;
  const gap = 8;
  const totalW = slots.length * bw + (slots.length - 1) * gap;
  let bx = (W - totalW) / 2;
  const by = CONFIG.canvasHeight - 80;
  const iconColors = { wood: '#8a5a2b', stone: '#9aa3ad', berries: '#d94f6a', fibre: '#c9b458', torch: '#ff9a3c', snare: '#7fb069' };
  slots.forEach((s, i) => {
    ctx.fillStyle = i === g.inventory.selected ? 'rgba(255,215,106,0.95)' : 'rgba(10,16,28,0.75)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.fill();
    ctx.fillStyle = iconColors[s.key] || '#fff';
    if (s.key === 'wood') { ctx.fillRect(bx + 22, by + 10, 18, 8); ctx.fillRect(bx + 24, by + 20, 14, 6); }
    else if (s.key === 'stone') { ctx.beginPath(); ctx.arc(bx + 31, by + 22, 12, 0, Math.PI * 2); ctx.fill(); }
    else if (s.key === 'berries') { for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(bx + 22 + k * 9, by + 20 + (k % 2) * 6, 5, 0, Math.PI * 2); ctx.fill(); } }
    else if (s.key === 'fibre') { ctx.fillRect(bx + 20, by + 12, 4, 22); ctx.fillRect(bx + 28, by + 10, 4, 24); ctx.fillRect(bx + 36, by + 12, 4, 22); }
    else if (s.key === 'torch') { ctx.fillRect(bx + 29, by + 12, 5, 22); ctx.beginPath(); ctx.arc(bx + 31, by + 12, 7, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.strokeStyle = iconColors.snare; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx + 31, by + 22, 11, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(s.count), bx + 31, by + 44);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(s.label, bx + 31, by + 56);
    bx += bw + gap;
  });
  // Floating pickup text.
  ctx.textAlign = 'center';
  for (const f of g.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = '#ffe27a';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(f.label, f.x - g.cam.x, f.y - g.cam.y - (1 - f.life) * 30);
  }
  ctx.globalAlpha = 1;
  // Build panel (B).
  if (g.buildOpen) {
    const pw = 420;
    const ph = 210;
    const px = (W - pw) / 2;
    const py = 120;
    ctx.fillStyle = 'rgba(10,16,28,0.88)';
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Build — press 1-4', px + 16, py + 28);
    let ry = py + 56;
    Object.entries(RECIPES).forEach(([key, r], i) => {
      const afford = g.crafting.canBuild(key);
      ctx.fillStyle = afford ? '#fff' : '#8a94a6';
      ctx.font = '15px sans-serif';
      ctx.fillText(`${i + 1}. ${r.name} — ${r.wood} wood, ${r.stone} stone, ${r.fibre} fibre`, px + 16, ry);
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#b9c4cc';
      ctx.fillText(r.desc, px + 16, ry + 16);
      ry += 40;
    });
  }
  // Toast message line.
  if (g.toast && g.toastLife > 0) {
    ctx.globalAlpha = clamp(g.toastLife, 0, 1);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.toast, W / 2, 190);
    ctx.globalAlpha = 1;
  }
}

function drawMenu(ctx, g, title, lines, hint) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  ctx.fillStyle = 'rgba(8,12,24,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(title, W / 2, 190);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#dfe8f2';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 250 + i * 32));
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(hint, W / 2, 250 + lines.length * 32 + 30);
}

export function render(ctx, g) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  const dn = g.dayNight;
  drawSky(ctx, W, H, dn);
  drawGround(ctx, W, H, g.cam, g.world, dn);
  const cam = g.cam;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Night darkness veil over the world, lifted around campfire light.
  const light = dn.light();
  // Nodes.
  for (const t of g.world.trees) if (t.wood > 0) drawPine(ctx, t.x, t.y, t.r, t.sway + g.time, light);
  for (const s of g.world.stumps) {
    ctx.fillStyle = '#6b4a26';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of g.world.bushes) drawBush(ctx, b.x, b.y, b.r, b.berries);
  for (const r of g.world.rocks) {
    ctx.fillStyle = '#8b95a1';
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#aab4bf';
    ctx.beginPath(); ctx.ellipse(r.x - 4, r.y - 4, r.r * 0.5, r.r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const t of g.world.tufts) {
    if (t.fibre <= 0) continue;
    ctx.strokeStyle = '#c9b458';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x - 6, t.y); ctx.lineTo(t.x - 8, t.y - 12);
    ctx.moveTo(t.x, t.y); ctx.lineTo(t.x, t.y - 14);
    ctx.moveTo(t.x + 6, t.y); ctx.lineTo(t.x + 8, t.y - 12);
    ctx.stroke();
  }
  // Gather target highlight.
  if (g.gatherTarget) {
    const n = g.gatherTarget;
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(n.x, n.y, (n.r || 20) + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (g.gatherProgress > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(n.x - 24, n.y - 48, 48, 7);
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(n.x - 23, n.y - 47, 46 * g.gatherProgress, 5);
    }
  }
  // Built things: shelter, campfire, snares.
  for (const s of g.crafting.built.shelter) drawShelter(ctx, s.x, s.y);
  for (const c of g.crafting.built.campfire) drawCampfire(ctx, c.x, c.y, g.time, c.lit);
  for (const s of g.crafting.built.snare) {
    ctx.strokeStyle = '#7fb069';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s.x - 14, s.y); ctx.lineTo(s.x + 14, s.y); ctx.moveTo(s.x, s.y - 14); ctx.lineTo(s.x, s.y + 14); ctx.stroke();
  }
  // Build ghost preview.
  if (g.buildGhost) {
    ctx.globalAlpha = 0.55;
    if (g.buildGhost.kind === 'shelter') drawShelter(ctx, g.buildGhost.x, g.buildGhost.y);
    else drawCampfire(ctx, g.buildGhost.x, g.buildGhost.y, g.time, true);
    ctx.globalAlpha = 1;
  }
  // Wolves, then the player on top.
  for (const w of g.threats.wolves) drawWolf(ctx, w, g.time);
  if (g.screen !== 'menu') drawPlayer(ctx, g.player, g.time);
  ctx.restore();
  // Night veil: darken everything except firelight.
  if (light < 0.55) {
    ctx.fillStyle = `rgba(8,14,32,${clamp((0.55 - light) * 1.4, 0, 0.55)})`;
    ctx.fillRect(0, 0, W, H);
    for (const c of g.crafting.built.campfire) {
      const fx = c.x - cam.x;
      const fy = c.y - cam.y;
      const glow = ctx.createRadialGradient(fx, fy, 10, fx, fy, 220);
      glow.addColorStop(0, 'rgba(255,180,70,0.35)');
      glow.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - 220, fy - 220, 440, 440);
    }
  }
  // Off-screen threat arrow: the camera shows danger before it arrives.
  const threat = g.threats.nearestThreat(g.player.x, g.player.y);
  if (threat && g.screen === 'playing') {
    const sx = threat.wolf.x - cam.x;
    const sy = threat.wolf.y - cam.y;
    if (sx < 0 || sx > W || sy < 0 || sy > H) {
      const ax = clamp(sx, 30, W - 30);
      const ay = clamp(sy, 30, H - 30);
      ctx.fillStyle = '#ff2e2e';
      ctx.beginPath(); ctx.moveTo(ax, ay - 12); ctx.lineTo(ax + 10, ay + 8); ctx.lineTo(ax - 10, ay + 8); ctx.closePath(); ctx.fill();
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WOLF', ax, ay + 26);
    }
  }
  // Whiteout snow.
  if (dn.state.whiteout > 0.05) {
    ctx.fillStyle = `rgba(255,255,255,${dn.state.whiteout * 0.5})`;
    for (let i = 0; i < 120; i++) {
      const fx = ((i * 173 + g.time * (60 + i * 3)) % (W + 40)) - 20;
      const fy = ((i * 97 + g.time * (30 + i)) % H);
      ctx.fillRect(fx, fy, 2.5, 2.5);
    }
  }
  drawHUD(ctx, g);
  if (g.screen === 'menu') {
    drawMenu(ctx, g, 'FROSTLINE RIDGE', [
      'Alpine survival — forage, build shelter, outlast the whiteout.',
      'WASD / arrows move · E gather · B build · Q eat berries · Space swing axe',
      'Click a tree, bush or rock to gather it. Survive 3 nights to win.',
      'Wolves hunt at night. Campfire light and torches keep them back.',
    ], 'Press ENTER or click to start  ·  H for how to play');
  } else if (g.screen === 'howto') {
    drawMenu(ctx, g, 'HOW TO PLAY', [
      'Gather: stand near a pine, berry bush, rock or fibre tuft and hold E.',
      'Build: press B, then 1 campfire, 2 snow shelter, 3 torch, 4 snare.',
      'Survive: hunger and warmth drain — eat berries (Q), stay near fire at night.',
      'Wolves: they stalk at dusk and hunt at night. Swing your axe (Space) or',
      'stand in campfire light to drive them off. Snares catch berries each dawn.',
      'Win: live through 3 nights. Lose: health reaches zero.',
    ], 'Press ENTER to start  ·  Esc to go back');
  } else if (g.screen === 'paused') {
    drawMenu(ctx, g, 'PAUSED', ['The ridge waits. The cold does not.', 'M mute sound · P resume'], 'Press P or Esc to resume');
  } else if (g.screen === 'dead') {
    drawMenu(ctx, g, 'THE RIDGE CLAIMS YOU', [
      `You survived ${g.dayNight.state.day - 1} night${g.dayNight.state.day - 1 === 1 ? '' : 's'} on Frostline Ridge.`,
      `Wood gathered: ${g.stats.wood} · Berries eaten: ${g.stats.berriesEaten} · Wolves driven off: ${g.stats.wolvesDriven}`,
    ], 'Press R to try again');
  } else if (g.screen === 'won') {
    drawMenu(ctx, g, 'DAWN OF DAY 4 — YOU SURVIVED', [
      'Three whiteout nights behind you. The ridge is yours.',
      `Wood gathered: ${g.stats.wood} · Berries eaten: ${g.stats.berriesEaten} · Wolves driven off: ${g.stats.wolvesDriven}`,
    ], 'Press R to play again');
  }
}
