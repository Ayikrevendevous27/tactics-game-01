// Emberfall Tactics — enemy AI: one scored decision per enemy turn.
// It weighs expected damage, kills, wounded targets, cover and high ground,
// so foes take the forest and the hills instead of charging in a line.

import { TERRAIN } from './config.js';
import { aliveUnits, manhattan, terrainAt } from './state.js';
import { pathTo, reachableTiles, tileKey } from './pathfind.js';
import { previewAttack } from './combat.js';

function tileBonus(x, y) {
  const t = TERRAIN[terrainAt(x, y)];
  return t.cover * 0.22 + t.height * 3.5;
}

// Score attacking `target` while standing on (x, y).
function attackScore(enemy, target, x, y) {
  const ox = enemy.x, oy = enemy.y;
  enemy.x = x; enemy.y = y;
  const p = previewAttack(enemy, target);
  enemy.x = ox; enemy.y = oy;
  if (!p.inRange) return -Infinity;
  const expected = (p.hitChance / 100) * ((p.damageMin + p.damageMax) / 2);
  let score = expected * 2;
  if (p.damageMax >= target.hp + target.shield) score += 26;      // finish them
  score += Math.max(0, 26 - target.hp) * 0.35;                     // focus the wounded
  if (target.classKey === 'cleric' || target.classKey === 'mage') score += 4;
  score += tileBonus(x, y);
  // Ranged foes dislike standing next to a hero who can hit back hard.
  if (enemy.range[1] > 1) {
    const nearest = Math.min(...aliveUnits('player').map((u) => Math.abs(u.x - x) + Math.abs(u.y - y)));
    if (nearest <= 1) score -= 5;
  }
  return score;
}

// Plan the whole turn: where to walk, then who to hit (or mend).
// Returns { steps, target, healTarget } — steps includes the start tile.
export function planEnemyTurn(enemy) {
  const reach = reachableTiles(enemy);
  const heroes = aliveUnits('player');
  let best = null;

  // The shaman mends a badly hurt ally before it thinks about attacking.
  if (enemy.classKey === 'shaman') {
    const hurt = aliveUnits('enemy')
      .filter((u) => u.id !== enemy.id && u.hp <= u.maxHp * 0.55)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) {
      for (const key of reach.cost.keys()) {
        const [x, y] = key.split(',').map(Number);
        if (Math.abs(hurt.x - x) + Math.abs(hurt.y - y) <= 3) {
          const score = 30 + tileBonus(x, y) - reach.cost.get(key) * 0.4;
          if (!best || score > best.score) {
            best = { score, x, y, target: null, healTarget: hurt };
          }
        }
      }
      if (best) {
        return { steps: pathTo(enemy, reach, best.x, best.y), target: null, healTarget: best.healTarget };
      }
    }
  }

  // Best (tile, target) attack combination.
  for (const key of reach.cost.keys()) {
    const [x, y] = key.split(',').map(Number);
    for (const hero of heroes) {
      const score = attackScore(enemy, hero, x, y) - reach.cost.get(key) * 0.15;
      if (score > -Infinity && (!best || score > best.score)) {
        best = { score, x, y, target: hero, healTarget: null };
      }
    }
  }
  if (best) {
    return { steps: pathTo(enemy, reach, best.x, best.y), target: best.target, healTarget: null };
  }

  // Nobody in reach: advance on the nearest hero, favouring cover on the way.
  let bestTile = { x: enemy.x, y: enemy.y };
  let bestScore = -Infinity;
  for (const key of reach.cost.keys()) {
    const [x, y] = key.split(',').map(Number);
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - x) + Math.abs(h.y - y)));
    const score = -nearest * 3 + tileBonus(x, y) - reach.cost.get(key) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      bestTile = { x, y };
    }
  }
  return { steps: pathTo(enemy, reach, bestTile.x, bestTile.y), target: null, healTarget: null };
}

export function describePlan(enemy, plan) {
  if (plan.healTarget) return enemy.name + ' hurries to mend ' + plan.healTarget.name + '.';
  if (plan.target) return enemy.name + ' moves on ' + plan.target.name + '.';
  return enemy.name + ' advances toward the ford.';
}

export { tileKey, manhattan };
