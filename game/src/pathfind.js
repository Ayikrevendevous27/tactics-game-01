// Emberfall Tactics — movement and range geometry.
// Dijkstra over terrain costs for movement; Manhattan rings for attack range.

import { BOARD, TERRAIN } from './config.js';
import { terrainAt, unitAt } from './state.js';

export const tileKey = (x, y) => x + ',' + y;

export function inBoard(x, y) {
  return x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile `unit` can end its move on, with the cheapest cost to get there.
// Occupied tiles block both passing through and stopping (no stacking).
export function reachableTiles(unit) {
  const cost = new Map();
  const from = new Map();
  const startKey = tileKey(unit.x, unit.y);
  cost.set(startKey, 0);
  const queue = [{ x: unit.x, y: unit.y, c: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.c - b.c);
    const cur = queue.shift();
    if (cur.c > cost.get(tileKey(cur.x, cur.y))) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const terr = TERRAIN[terrainAt(nx, ny)];
      if (!terr.passable) continue;
      const blocker = unitAt(nx, ny);
      if (blocker && blocker.id !== unit.id) continue;
      const nc = cur.c + terr.moveCost;
      if (nc > unit.move) continue;
      const k = tileKey(nx, ny);
      if (nc < (cost.get(k) ?? Infinity)) {
        cost.set(k, nc);
        from.set(k, tileKey(cur.x, cur.y));
        queue.push({ x: nx, y: ny, c: nc });
      }
    }
  }
  return { cost, from };
}

// Reconstruct the step list from the unit's tile to (tx, ty), inclusive.
export function pathTo(unit, reach, tx, ty) {
  const target = tileKey(tx, ty);
  if (!reach.cost.has(target)) return null;
  const steps = [];
  let k = target;
  while (k) {
    const [x, y] = k.split(',').map(Number);
    steps.push({ x, y });
    if (x === unit.x && y === unit.y) break;
    k = reach.from.get(k);
  }
  return steps.reverse();
}

// Tiles a weapon with range [min, max] can strike from (x, y).
// Ranged weapons (max > 1) fired from a hill reach one tile further.
export function rangeTiles(x, y, range) {
  const [min, max0] = range;
  const hillBonus = max0 > 1 && TERRAIN[terrainAt(x, y)].height > 0 ? 1 : 0;
  const max = max0 + hillBonus;
  const tiles = [];
  for (let ty = 0; ty < BOARD.rows; ty++) {
    for (let tx = 0; tx < BOARD.cols; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty, dist: d });
    }
  }
  return tiles;
}

export function effectiveMaxRange(unit, range) {
  const r = range || unit.range;
  const hillBonus = r[1] > 1 && TERRAIN[terrainAt(unit.x, unit.y)].height > 0 ? 1 : 0;
  return r[1] + hillBonus;
}

export function inRange(unit, target, range) {
  const r = range || unit.range;
  const d = Math.abs(target.x - unit.x) + Math.abs(target.y - unit.y);
  return d >= r[0] && d <= effectiveMaxRange(unit, r);
}
