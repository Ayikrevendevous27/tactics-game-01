// Emberfall Tactics — entry point and turn flow.
// Owns the animation loop, player actions, the enemy phase, and the
// deterministic ?shot= scenes used for screenshots.

import { CLASSES } from './config.js';
import {
  activeUnit, addFloater, addLog, beginTurnFlags, buildOrder, checkEnd,
  game, resetGame, seedRng, setBanner, terrainAt, unitAt,
} from './state.js';
import { inRange, pathTo, reachableTiles, tileKey } from './pathfind.js';
import { healUnit, resolveAttack, resolveNova, resolveShieldWall } from './combat.js';
import { describePlan, planEnemyTurn } from './ai.js';
import { sfx, toggleMute } from './audio.js';
import { draw } from './render.js';
import { attachInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let generation = 0; // bumped on restart so stale async turns stop
let busy = false;   // true while a unit is walking or an enemy is acting

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Walk a unit along path steps, tweening its pixel position tile by tile.
async function walkPath(unit, steps, gen) {
  if (!steps || steps.length < 2) return;
  busy = true;
  sfx('move');
  for (let i = 1; i < steps.length; i++) {
    const from = steps[i - 1];
    const to = steps[i];
    const start = performance.now();
    const dur = 150;
    while (performance.now() - start < dur) {
      if (gen !== generation) return;
      const k = (performance.now() - start) / dur;
      unit.px = from.x + (to.x - from.x) * k;
      unit.py = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 0.08;
      await sleep(16);
    }
    unit.x = to.x; unit.y = to.y; unit.px = to.x; unit.py = to.y;
  }
  busy = false;
}

function afterAction(unit) {
  if (checkEnd()) {
    sfx(game.screen === 'victory' ? 'victory' : 'defeat');
    return;
  }
  if (unit.moved && unit.acted) {
    busy = true;
    const gen = generation;
    sleep(420).then(() => {
      busy = false;
      if (gen === generation) advanceTurn();
    });
  } else {
    game.mode = unit.acted ? 'move' : unit.moved ? 'attack' : 'move';
  }
}

function advanceTurn() {
  if (game.screen !== 'battle') return;
  game.turnIndex += 1;
  while (game.turnIndex < game.order.length) {
    const next = game.units.find((u) => u.id === game.order[game.turnIndex]);
    if (next && !next.dead) break;
    game.turnIndex += 1;
  }
  if (game.turnIndex >= game.order.length) {
    game.round += 1;
    buildOrder();
    game.turnIndex = 0;
    setBanner('Round ' + game.round);
    addLog('— Round ' + game.round + ' begins. —');
  }
  const unit = activeUnit();
  if (!unit) return;
  beginTurnFlags(unit);
  if (unit.side === 'enemy') {
    runEnemyTurn(unit, generation);
  } else {
    sfx('turn');
    addLog(unit.name + ' the ' + CLASSES[unit.classKey].label + ' to act' +
      (unit.cooldown === 0 && CLASSES[unit.classKey].ability
        ? ' — ' + CLASSES[unit.classKey].ability.name + ' is ready.' : '.'));
  }
}

async function runEnemyTurn(unit, gen) {
  busy = true;
  game.mode = 'busy';
  await sleep(520);
  if (gen !== generation || unit.dead || game.screen !== 'battle') { busy = false; return; }
  const plan = planEnemyTurn(unit);
  addLog(describePlan(unit, plan), 'bad');
  await walkPath(unit, plan.steps, gen);
  if (gen !== generation) return;
  unit.moved = true;
  await sleep(260);
  if (gen !== generation || game.screen !== 'battle') { busy = false; return; }
  if (plan.healTarget && !plan.healTarget.dead) {
    unit.acted = true;
    healUnit(unit, plan.healTarget, 9);
  } else if (plan.target && !plan.target.dead && inRange(unit, plan.target)) {
    resolveAttack(unit, plan.target);
  } else {
    unit.acted = true;
    addLog(unit.name + ' holds position and watches the ford.');
  }
  busy = false;
  if (checkEnd()) {
    sfx(game.screen === 'victory' ? 'victory' : 'defeat');
    return;
  }
  await sleep(480);
  if (gen === generation) advanceTurn();
}

// ------------------------------------------------------------- player verbs
async function playerMove(unit, x, y) {
  const reach = reachableTiles(unit);
  const steps = pathTo(unit, reach, x, y);
  if (!steps) return false;
  unit.moved = true;
  await walkPath(unit, steps, generation);
  const terrName = { '.': 'the plain', F: 'the ashwood', H: 'the cinder hill', R: 'the ruins' };
  addLog(unit.name + ' moves to ' + (terrName[terrainAt(x, y)] || 'a new tile') + '.');
  afterAction(unit);
  return true;
}

function playerAttack(unit, target, opts = {}) {
  resolveAttack(unit, target, opts);
  afterAction(unit);
}

function useAbilityOnTile(unit, x, y) {
  const ability = CLASSES[unit.classKey].ability;
  const target = unitAt(x, y);
  if (ability.kind === 'enemy') {
    if (target && target.side === 'enemy' && inRange(unit, target, ability.range)) {
      unit.cooldown = ability.cooldown;
      playerAttack(unit, target, { bonusDamage: 3, ignoreCover: true, range: ability.range });
      return true;
    }
  } else if (ability.kind === 'ally') {
    if (target && target.side === 'player' && inRange(unit, target, ability.range)) {
      unit.cooldown = ability.cooldown;
      unit.acted = true;
      healUnit(unit, target, 11);
      afterAction(unit);
      return true;
    }
  } else if (ability.kind === 'tile') {
    const dist = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (dist >= ability.range[0] && dist <= ability.range[1]) {
      unit.cooldown = ability.cooldown;
      resolveNova(unit, x, y);
      afterAction(unit);
      return true;
    }
  }
  sfx('denied');
  addFloater(x, y - 0.4, 'not a valid target', '#ffb3b3');
  return false;
}

const actions = {
  start() {
    if (game.screen === 'title') {
      generation += 1;
      busy = false;
      resetGame();
      sfx('turn');
    } else if (game.screen === 'victory' || game.screen === 'defeat') {
      actions.restart();
    }
  },
  restart() {
    generation += 1;
    busy = false;
    seedRng((Math.random() * 1e9) >>> 0);
    resetGame();
    sfx('turn');
  },
  toggleHelp() { game.showHelp = !game.showHelp; },
  closeHelp() { game.showHelp = false; },
  toggleMute() {
    const muted = toggleMute();
    addLog(muted ? 'Sound muted.' : 'Sound on.');
  },
  pressButton(id) {
    if (id === 'help') return actions.toggleHelp();
    if (id === 'mute') return actions.toggleMute();
    if (id === 'restart') return actions.restart();
    const unit = activeUnit();
    if (!unit || unit.side !== 'player' || busy || game.screen !== 'battle') return;
    if (id === 'wait') {
      addLog(unit.name + ' ends the turn.');
      advanceTurn();
    } else if (id === 'attack') {
      if (unit.acted) { sfx('denied'); return; }
      game.mode = game.mode === 'attack' ? 'move' : 'attack';
      sfx('select');
    } else if (id === 'ability') {
      const ability = CLASSES[unit.classKey].ability;
      if (!ability || unit.acted || unit.cooldown > 0) { sfx('denied'); return; }
      if (ability.kind === 'self') {
        unit.cooldown = ability.cooldown;
        resolveShieldWall(unit);
        afterAction(unit);
      } else {
        game.mode = game.mode === 'ability' ? 'move' : 'ability';
        sfx('select');
      }
    }
  },
  tileClicked(x, y) {
    if (game.screen !== 'battle' || game.showHelp) return;
    const unit = activeUnit();
    if (!unit || unit.side !== 'player' || busy) return;
    game.hover = { x, y };

    if (game.mode === 'ability') {
      useAbilityOnTile(unit, x, y);
      return;
    }
    const target = unitAt(x, y);
    if (target && target.side === 'enemy' && !unit.acted) {
      if (inRange(unit, target)) {
        playerAttack(unit, target);
      } else {
        sfx('denied');
        addFloater(x, y - 0.5, 'out of range', '#ffb3b3');
        addLog(target.name + ' is out of ' + unit.name + "'s range — move closer (blue tiles) or end the turn.", 'miss');
      }
      return;
    }
    if (target && target.id === unit.id) {
      game.mode = unit.acted ? 'move' : 'attack';
      sfx('select');
      return;
    }
    if (!unit.moved && !target) {
      const reach = reachableTiles(unit);
      if (reach.cost.has(tileKey(x, y))) {
        playerMove(unit, x, y);
        return;
      }
      sfx('denied');
      addFloater(x, y - 0.4, 'cannot reach', '#ffb3b3');
    }
  },
  cancel() {
    if (game.showHelp) { game.showHelp = false; return; }
    if (game.mode === 'ability' || game.mode === 'attack') game.mode = 'move';
  },
};

// ------------------------------------------------------------- shot scenes
// Deterministic mid-game states for screenshots: rich board, overlays on,
// log filled, some heroes and foes already wounded.
function place(name, x, y, hp, extra = {}) {
  const u = game.units.find((unit) => unit.name === name);
  u.x = x; u.y = y; u.px = x; u.py = y; u.hp = hp;
  Object.assign(u, extra);
  return u;
}

function midGameSetup() {
  seedRng(20261214);
  resetGame();
  game.round = 3;
  place('Bram', 4, 3, 26, { shield: 4 });
  place('Sera', 4, 0, 18);
  place('Odile', 3, 4, 24);
  place('Fenwick', 2, 5, 15);
  place('Ghor', 6, 3, 21);
  place('Vex', 7, 2, 12);
  place('Morga', 8, 4, 20);
  place('Ilsa', 8, 5, 14);
  place('Nyx', 7, 6, 20);
  place('Karg', 7, 1, 17);
  buildOrder();
  game.log = [
    { text: '— Round 3 begins. —', kind: 'info' },
    { text: 'Bram raises Shield Wall, covering Odile. Shield now 8.', kind: 'good' },
    { text: 'Ghor hits Bram for 4. Bram at 26/34 HP.', kind: 'bad' },
    { text: 'Fenwick hits Ghor for 9 (critical!). Ghor at 21/30 HP.', kind: 'good' },
    { text: 'Ilsa attacks Odile: Missed — ashwood forest cover! (62% to hit)', kind: 'miss' },
    { text: 'Vex hits Fenwick for 5. Fenwick at 15/20 HP.', kind: 'bad' },
    { text: 'Sera the Archer to act — Piercing Shot is ready.', kind: 'info' },
  ];
  game.bannerAge = 99;
  game.time = 2.3;
  game.stats = { dealt: 38, taken: 21, kills: 0, heals: 11 };
}

function setupShot(name) {
  game.shotMode = name;
  if (name === 'title') {
    seedRng(7);
    resetGame();
    game.screen = 'title';
    game.time = 1.4;
    return;
  }
  midGameSetup();
  const sera = game.units.find((u) => u.name === 'Sera');
  game.turnIndex = game.order.indexOf(sera.id);
  beginTurnFlags(sera);
  if (name === 'battle') {
    game.mode = 'move';
    game.hover = { x: 7, y: 1 }; // Karg: damage preview shows alongside overlays
    addFloater(6, 2.45, 'CRIT -9', '#ffe066');
    game.floaters[0].age = 0.35;
  } else if (name === 'preview') {
    game.mode = 'ability';
    game.hover = { x: 6, y: 3 }; // Ghor in forest: Piercing Shot ignores his cover
  } else if (name === 'victory') {
    game.round = 5;
    for (const u of game.units) {
      if (u.side === 'enemy') { u.dead = true; u.hp = 0; }
    }
    place('Bram', 7, 3, 19, { shield: 0 });
    place('Sera', 4, 0, 14);
    place('Odile', 7, 4, 21);
    place('Fenwick', 3, 5, 11);
    game.stats = { dealt: 132, taken: 57, kills: 6, heals: 33 };
    game.log.push({ text: 'The last foe falls. The ford — and the valley — is yours.', kind: 'good' });
    game.screen = 'victory';
    game.hover = null;
  }
}

// ------------------------------------------------------------- boot + loop
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  setupShot(shot);
} else {
  seedRng((Math.random() * 1e9) >>> 0);
  resetGame();
  game.screen = 'title';
}
attachInput(canvas, actions);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.shotMode) {
    game.time += dt;
    game.bannerAge += dt;
    game.shake *= Math.pow(0.001, dt);
    for (const u of game.units) u.flash = Math.max(0, u.flash - dt * 3);
    for (const f of game.floaters) f.age += dt;
    game.floaters = game.floaters.filter((f) => f.age < 1.5);
    for (const p of game.particles) p.age += dt;
    game.particles = game.particles.filter((p) => p.age < p.life);
  }
  draw(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
