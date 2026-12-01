// Frostline Ridge — game loop and state machine.
// Owns the screen flow (menu → playing → paused / dead / won), the player,
// gathering, building, the wolf threat, and the deterministic staged shots
// (?shot=cover|gather|build|night&seed=1) the screenshots are taken from.
import { CONFIG, RECIPES } from './config.js';
import { makeRng, clamp } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld } from './world.js';
import { createDayNight } from './dayNight.js';
import { createVitals } from './hunger.js';
import { createInventory } from './inventory.js';
import { createCrafting } from './crafting.js';
import { createThreats } from './threats.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const input = createInput(canvas);
const audio = createAudio();
const rng = makeRng(seed);
const world = createWorld(seed);
const dayNight = createDayNight();
const vitals = createVitals();
const inventory = createInventory();
const crafting = createCrafting(inventory);
const threats = createThreats(rng);

const game = {
  screen: shot ? 'playing' : 'menu',
  time: 0,
  player: { x: world.camp.x, y: world.camp.y + 60, facing: -Math.PI / 2, moving: false, hasTorch: false, swingT: 0, swingCd: 0 },
  cam: { x: 0, y: 0 },
  vitals, dayNight, world, inventory, crafting, threats,
  floaters: [],
  toast: '',
  toastLife: 0,
  buildOpen: false,
  buildGhost: null,
  gatherTarget: null,
  gatherProgress: 0,
  objective: 'Gather pinewood and berries before dusk.',
  stats: { wood: 0, berriesEaten: 0, wolvesDriven: 0 },
};

function toast(msg, sec = 3) { game.toast = msg; game.toastLife = sec; }

function addFloater(label, x, y) {
  game.floaters.push({ label, x, y, life: 1 });
}

function resetGame() {
  vitals.v.health = 100; vitals.v.hunger = 100; vitals.v.warmth = 100;
  inventory.items.wood = 0; inventory.items.stone = 0; inventory.items.berries = 2;
  inventory.items.fibre = 0; inventory.items.torch = 0; inventory.items.snare = 0;
  crafting.built.campfire.length = 0; crafting.built.shelter.length = 0; crafting.built.snare.length = 0;
  crafting.built.torch = 0;
  threats.wolves.length = 0;
  game.player.x = world.camp.x; game.player.y = world.camp.y + 60;
  game.player.hasTorch = false;
  game.stats.wood = 0; game.stats.berriesEaten = 0; game.stats.wolvesDriven = 0;
  dayNight.setTime(1, 0.32);
  game.floaters.length = 0;
  game.objective = 'Gather pinewood and berries before dusk.';
  game.screen = 'playing';
  audio.startWind();
}

function startGame() {
  resetGame();
  toast('Day 1 — gather wood and berries before dusk.', 4);
}

// ---- deterministic staged shots for the screenshots ----
function applyShot(name) {
  resetGame();
  const p = game.player;
  if (name === 'cover') {
    // Dusk, day 3: shelter + campfire built, wolf approaching, wood gathered.
    dayNight.setTime(3, 0.68);
    inventory.items.wood = 20; inventory.items.stone = 8; inventory.items.berries = 5; inventory.items.fibre = 8; inventory.items.torch = 1;
    p.x = world.camp.x; p.y = world.camp.y + 60; p.facing = -Math.PI / 2; p.hasTorch = true;
    crafting.build('shelter', world.camp.x + 95, world.camp.y - 5);
    crafting.build('campfire', world.camp.x + 165, world.camp.y + 55);
    inventory.items.wood = 6; inventory.items.stone = 4; // top the pack back up for the shot
    threats.spawnWolf(p.x - 230, p.y - 30);
    const w = threats.wolves[0];
    w.state = 'approach'; w.facing = 1;
    addFloater('+1 Pinewood', p.x - 90, p.y - 30);
    vitals.v.health = 82; vitals.v.hunger = 64; vitals.v.warmth = 71;
    game.objective = 'Night is coming — keep the campfire lit and stay warm.';
    game.floaters[0].life = 0.9;
  } else if (name === 'gather') {
    dayNight.setTime(1, 0.42);
    const tree = world.trees.find((t) => t.wood > 0);
    p.x = tree.x; p.y = tree.y + 70; p.facing = -Math.PI / 2;
    game.gatherTarget = { ...tree, type: 'tree', ref: tree };
    game.gatherProgress = 0.6;
    inventory.items.wood = 3; inventory.items.berries = 2;
    addFloater('+1 Pinewood', p.x - 70, p.y - 40);
    game.objective = 'Gather pinewood — hold E near a tree.';
  } else if (name === 'build') {
    dayNight.setTime(1, 0.58);
    inventory.items.wood = 12; inventory.items.stone = 6; inventory.items.fibre = 6; inventory.items.berries = 4;
    p.x = world.camp.x; p.y = world.camp.y + 60;
    game.buildOpen = true;
    game.buildGhost = { kind: 'shelter', x: world.camp.x + 120, y: world.camp.y - 10 };
    game.objective = 'Build a snow shelter before dusk — press B, then 2.';
  } else if (name === 'night') {
    dayNight.setTime(2, 0.86);
    inventory.items.wood = 10; inventory.items.stone = 6; inventory.items.berries = 3; inventory.items.torch = 1;
    p.x = world.camp.x; p.y = world.camp.y + 60; p.hasTorch = true;
    crafting.build('campfire', world.camp.x + 170, world.camp.y + 60);
    inventory.items.wood = 4;
    threats.spawnPack(p.x, p.y, 3);
    threats.wolves.forEach((w, i) => { w.state = 'approach'; w.facing = 1; });
    dayNight.state.aurora = 0.7;
    dayNight.state.whiteout = 0.3;
    vitals.v.health = 74; vitals.v.hunger = 52; vitals.v.warmth = 58;
    game.objective = 'Night 2 — wolves at the firelight edge. Hold the campfire!';
  }
  updateCamera(0);
  render(ctx, game);
  refreshStats();
  window.__ready = true;
}

function updateCamera(dt) {
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;
  const tx = clamp(game.player.x - W / 2, 0, CONFIG.worldWidth - W);
  const ty = clamp(game.player.y - H / 2, 0, CONFIG.worldHeight - H);
  if (dt === 0) { game.cam.x = tx; game.cam.y = ty; return; }
  game.cam.x += (tx - game.cam.x) * Math.min(1, dt * 6);
  game.cam.y += (ty - game.cam.y) * Math.min(1, dt * 6);
}

function tryBuild(key) {
  const p = game.player;
  const placed = crafting.build(key, p.x + 90, p.y - 40);
  if (!placed) { toast(`Not enough resources for ${RECIPES[key].name}.`, 2.5); return; }
  audio.build();
  if (key === 'torch') { game.player.hasTorch = true; toast('Torch lit — wolves keep their distance.', 3); }
  else if (key === 'campfire') { toast('Campfire built — warmth and light.', 3); game.objective = 'Build a snow shelter, then survive the night.'; }
  else if (key === 'shelter') { toast('Snow shelter built — the wind cannot reach you here.', 3); }
  else if (key === 'snare') { toast('Snare set — it will catch berries by dawn.', 3); }
  game.buildOpen = false;
  game.buildGhost = null;
}

function update(dt) {
  game.time += dt;
  const p = game.player;
  // Global keys.
  if (input.wasPressed('KeyM')) { const m = audio.toggleMute(); toast(m ? 'Sound muted.' : 'Sound on.', 1.5); }
  if (game.screen === 'menu') {
    if (input.wasPressed('Enter', 'Space') || input.mouse.clicked) { audio.unlock(); startGame(); }
    else if (input.wasPressed('KeyH')) game.screen = 'howto';
  } else if (game.screen === 'howto') {
    if (input.wasPressed('Enter', 'Space')) { audio.unlock(); startGame(); }
    else if (input.wasPressed('Escape')) game.screen = 'menu';
  } else if (game.screen === 'paused') {
    if (input.wasPressed('KeyP', 'Escape')) game.screen = 'playing';
  } else if (game.screen === 'dead' || game.screen === 'won') {
    if (input.wasPressed('KeyR', 'Enter')) startGame();
  } else if (game.screen === 'playing') {
    if (input.wasPressed('KeyP', 'Escape')) { game.screen = 'paused'; input.endFrame(); return; }
    if (input.wasPressed('KeyB')) {
      game.buildOpen = !game.buildOpen;
      game.buildGhost = game.buildOpen ? { kind: 'shelter', x: p.x + 90, y: p.y - 40 } : null;
    }
    if (game.buildOpen) {
      const keys = ['campfire', 'shelter', 'torch', 'snare'];
      keys.forEach((k, i) => { if (input.wasPressed(`Digit${i + 1}`, `Numpad${i + 1}`)) tryBuild(k); });
      if (input.wasPressed('Digit1')) game.buildGhost = { kind: 'campfire', x: p.x + 90, y: p.y - 40 };
      if (input.wasPressed('Digit2')) game.buildGhost = { kind: 'shelter', x: p.x + 90, y: p.y - 40 };
    }
    if (input.wasPressed('KeyQ')) {
      if (inventory.count('berries') > 0 && vitals.eatBerries()) {
        inventory.items.berries -= 1;
        game.stats.berriesEaten += 1;
        audio.eat();
        toast('Ate snowberries. Hunger +26, health +12.', 2);
      } else toast('No berries — gather from bushes (E).', 2);
    }
    for (let i = 0; i < 6; i++) {
      if (input.wasPressed(`Digit${i + 1}`) && !game.buildOpen) inventory.select(i);
    }
    // Movement.
    let mx = 0;
    let my = 0;
    if (input.isDown('KeyW', 'ArrowUp')) my -= 1;
    if (input.isDown('KeyS', 'ArrowDown')) my += 1;
    if (input.isDown('KeyA', 'ArrowLeft')) mx -= 1;
    if (input.isDown('KeyD', 'ArrowRight')) mx += 1;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      p.x = clamp(p.x + (mx / len) * CONFIG.playerSpeed * dt, 30, CONFIG.worldWidth - 30);
      p.y = clamp(p.y + (my / len) * CONFIG.playerSpeed * dt, 30, CONFIG.worldHeight - 30);
      p.facing = Math.atan2(my, mx);
      p.moving = true;
    } else p.moving = false;
    // Mouse click gathers the nearest node under the cursor, or swings the axe.
    if (input.mouse.clicked) {
      const wx = input.mouse.x + game.cam.x;
      const wy = input.mouse.y + game.cam.y;
      const node = world.nearestNode(wx, wy, 90);
      if (node) { game.gatherTarget = node; game.gatherProgress = 0; }
      else if (game.buildOpen) { /* clicks on the panel are keyboard-driven */ }
      else {
        p.swingT = 0.25;
        audio.swing();
        const hits = threats.axeSwing(p.x, p.y, p.facing);
        if (hits > 0) { audio.wolfHit(); game.stats.wolvesDriven += hits; toast('Wolf driven off!', 2); }
      }
    }
    if (input.wasPressed('Space')) {
      p.swingT = 0.25;
      audio.swing();
      const hits = threats.axeSwing(p.x, p.y, p.facing);
      if (hits > 0) { audio.wolfHit(); game.stats.wolvesDriven += hits; toast('Wolf driven off!', 2); }
    }
    p.swingT = Math.max(0, p.swingT - dt);
    // Gathering: hold E near a node.
    const near = world.nearestNode(p.x, p.y, CONFIG.gatherRange);
    if (near && input.isDown('KeyE')) {
      if (!game.gatherTarget || game.gatherTarget.ref !== near.ref) { game.gatherTarget = near; game.gatherProgress = 0; }
      game.gatherProgress += dt / CONFIG.gatherTimeSec;
      if (Math.floor(game.gatherProgress * 4) !== Math.floor((game.gatherProgress - dt / CONFIG.gatherTimeSec) * 4)) audio.chop();
      if (game.gatherProgress >= 1) {
        const got = world.gather(near);
        if (got) {
          inventory.add(got.key, got.amount);
          if (got.key === 'wood') game.stats.wood += got.amount;
          audio.pickup();
          addFloater(got.label, near.x, near.y - 20);
        }
        game.gatherTarget = null;
        game.gatherProgress = 0;
      }
    } else {
      game.gatherTarget = near && !game.buildOpen ? near : game.gatherTarget;
      if (!input.isDown('KeyE')) game.gatherProgress = 0;
      if (!near) game.gatherTarget = null;
    }
    // Day/night + vitals + threats.
    dayNight.update(dt,
      (day) => {
        const gained = crafting.dawnHarvest();
        world.dawnRegrow();
        audio.dawn();
        if (day > CONFIG.nightsToWin) {
          game.screen = 'won';
          audio.win();
        } else {
          toast(`Dawn of day ${day} — you survived the night.${gained ? ` Snares caught ${gained} berries.` : ''}`, 4);
          game.objective = 'Gather and rebuild — the next night comes fast.';
        }
      },
      (day) => { toast(`Dusk — wolves will hunt tonight. Get to your campfire.`, 4); audio.howl(); });
    const nearFire = crafting.nearestCampfire(p.x, p.y, CONFIG.campfireWarmthRadius);
    const inShelter = crafting.nearestShelter(p.x, p.y, CONFIG.shelterWarmthRadius);
    vitals.update(dt, { phase: dayNight.state.phase, nearFire: !!nearFire, inShelter: !!inShelter, hasTorch: p.hasTorch });
    audio.setWind(dayNight.state.whiteout);
    threats.update(dt, {
      player: p,
      phase: dayNight.state.phase,
      day: dayNight.state.day,
      nearFire: !!nearFire,
      hasTorch: p.hasTorch,
      onPlayerHit: (dmg) => { vitals.damage(dmg); audio.hurt(); toast('A wolf bites you! Swing your axe (Space).', 2); },
      onWolfDown: () => { game.stats.wolvesDriven += 1; },
      onHowl: () => audio.howl(),
    });
    for (const w of threats.wolves) w.facing = p.x >= w.x ? 1 : -1;
    for (const f of game.floaters) f.life -= dt * 0.7;
    game.floaters = game.floaters.filter((f) => f.life > 0);
    game.toastLife = Math.max(0, game.toastLife - dt);
    updateCamera(dt);
    if (vitals.isDead()) { game.screen = 'dead'; audio.lose(); }
    if (dayNight.state.phase === 'night') game.objective = 'Night — stay warm, stay in the light.';
    else if (dayNight.state.phase === 'dusk') game.objective = 'Dusk — finish building before dark.';
  }
  input.endFrame();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render(ctx, game);
  refreshStats();
  requestAnimationFrame(frame);
}

window.__game = game;
window.__stats = { screen: game.screen, day: 1, phase: 'menu', health: 100, hunger: 100, warmth: 100, wood: 0, wolves: 0 };
function refreshStats() {
  Object.assign(window.__stats, {
    screen: game.screen,
    day: game.dayNight.state.day,
    phase: game.dayNight.state.phase,
    health: Math.round(game.vitals.v.health),
    hunger: Math.round(game.vitals.v.hunger),
    warmth: Math.round(game.vitals.v.warmth),
    wood: game.inventory.count('wood'),
    wolves: game.threats.wolves.length,
  });
}

if (shot) {
  applyShot(shot);
} else {
  updateCamera(0);
  render(ctx, game);
  window.__ready = true;
  requestAnimationFrame(frame);
}
