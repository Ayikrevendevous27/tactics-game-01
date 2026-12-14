// Emberfall Tactics — game state: the board, the units, the turn queue.
// One mutable `game` object; every other module reads or mutates it.

import { BOARD, CLASSES, MAP_ROWS, ROSTER } from './config.js';

// Deterministic RNG so screenshot modes and replays are stable.
let rngState = 123456789;
export function seedRng(seed) {
  rngState = (seed >>> 0) || 1;
}
export function rand() {
  rngState ^= rngState << 13; rngState >>>= 0;
  rngState ^= rngState >> 17;
  rngState ^= rngState << 5; rngState >>>= 0;
  return rngState / 4294967296;
}
export function randInt(lo, hi) {
  return lo + Math.floor(rand() * (hi - lo + 1));
}

export const game = {
  screen: 'title',        // title | battle | victory | defeat
  round: 1,
  units: [],
  order: [],              // unit ids in initiative order for this round
  turnIndex: 0,           // whose turn it is inside `order`
  mode: 'move',           // move | attack | ability | busy | done
  hover: null,            // {x, y} tile under the mouse / keyboard cursor
  cursor: { x: 1, y: 3 }, // keyboard cursor tile
  usingKeyboard: false,
  showHelp: false,
  muted: false,
  log: [],
  floaters: [],           // floating combat text {x,y,text,color,age}
  particles: [],          // {x,y,vx,vy,age,life,color,size}
  banner: '',             // big centre announcement
  bannerAge: 99,
  shake: 0,
  time: 0,
  shotMode: null,         // set by ?shot= for deterministic screenshots
  stats: { dealt: 0, taken: 0, kills: 0, heals: 0 },
};

let nextId = 1;
export function makeUnit(classKey, name, side, x, y) {
  const c = CLASSES[classKey];
  return {
    id: nextId++, classKey, name, side, x, y,
    px: x, py: y,               // pixel-space position in tile units (animated)
    hp: c.hp, maxHp: c.hp, shield: 0,
    move: c.move, range: c.range, damage: c.damage, hit: c.hit, speed: c.speed,
    cooldown: 0, moved: false, acted: false, flash: 0, dead: false,
  };
}

export function resetGame() {
  nextId = 1;
  game.units = ROSTER.map(([k, name, side, x, y]) => makeUnit(k, name, side, x, y));
  game.round = 1;
  game.log = [];
  game.floaters = [];
  game.particles = [];
  game.stats = { dealt: 0, taken: 0, kills: 0, heals: 0 };
  game.screen = 'battle';
  buildOrder();
  game.turnIndex = 0;
  beginTurnFlags(activeUnit());
  addLog('The ford is contested. Sera moves first — take the hill, hold the trees.');
  setBanner('Round 1');
}

export function buildOrder() {
  game.order = game.units
    .filter((u) => !u.dead)
    .sort((a, b) => b.speed - a.speed || a.id - b.id)
    .map((u) => u.id);
}

export function unitById(id) {
  return game.units.find((u) => u.id === id) || null;
}

export function activeUnit() {
  if (game.turnIndex >= game.order.length) return null;
  return unitById(game.order[game.turnIndex]);
}

export function beginTurnFlags(unit) {
  if (!unit) return;
  unit.moved = false;
  unit.acted = false;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  game.mode = unit.side === 'player' ? 'move' : 'busy';
  game.cursor = { x: unit.x, y: unit.y };
}

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return 'W';
  return MAP_ROWS[y][x];
}

export function unitAt(x, y) {
  return game.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}

export function aliveUnits(side) {
  return game.units.filter((u) => !u.dead && (!side || u.side === side));
}

export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function addLog(text, kind = 'info') {
  game.log.push({ text, kind });
  if (game.log.length > 40) game.log.shift();
}

export function setBanner(text) {
  game.banner = text;
  game.bannerAge = 0;
}

export function addFloater(x, y, text, color) {
  game.floaters.push({ x, y, text, color, age: 0 });
}

export function burst(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const sp = 0.6 + rand() * 2.2;
    game.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
      age: 0, life: 0.45 + rand() * 0.4, color, size: 2 + rand() * 3,
    });
  }
}

// Returns 'victory', 'defeat' or null. Sets the screen when the map ends.
export function checkEnd() {
  if (game.screen !== 'battle') return null;
  if (aliveUnits('enemy').length === 0) {
    game.screen = 'victory';
    setBanner('VICTORY');
    addLog('The last foe falls. The ford — and the valley — is yours.', 'good');
    return 'victory';
  }
  if (aliveUnits('player').length === 0) {
    game.screen = 'defeat';
    setBanner('DEFEAT');
    addLog('Every hero has fallen. The river keeps the ford.', 'bad');
    return 'defeat';
  }
  return null;
}
