// Emberfall Tactics — combat maths and resolution.
// previewAttack is the single source of truth: the UI shows exactly what
// resolveAttack rolls against, including every modifier and why.

import { CLASSES, CRIT_CHANCE, CRIT_MULT, TERRAIN } from './config.js';
import { addFloater, addLog, burst, game, rand, randInt, terrainAt } from './state.js';
import { effectiveMaxRange } from './pathfind.js';
import { sfx } from './audio.js';

// Full breakdown for attacker -> defender. opts: {bonusDamage, ignoreCover, range}
export function previewAttack(attacker, defender, opts = {}) {
  const range = opts.range || attacker.range;
  const dist = Math.abs(defender.x - attacker.x) + Math.abs(defender.y - attacker.y);
  const maxRange = effectiveMaxRange(attacker, range);
  const mods = [];
  let hit = attacker.hit;
  mods.push({ label: CLASSES[attacker.classKey].label + ' base accuracy', value: attacker.hit });

  const atkTerr = TERRAIN[terrainAt(attacker.x, attacker.y)];
  const defTerr = TERRAIN[terrainAt(defender.x, defender.y)];

  if (atkTerr.height > defTerr.height) {
    hit += 10;
    mods.push({ label: 'High ground', value: '+10% hit' });
    if (range[1] > 1) mods.push({ label: 'Hill range', value: 'max ' + maxRange });
  }
  if (defTerr.cover > 0 && !opts.ignoreCover) {
    hit -= defTerr.cover;
    mods.push({ label: defTerr.name + ' cover', value: '-' + defTerr.cover + '% hit' });
  }
  if (opts.ignoreCover && defTerr.cover > 0) {
    mods.push({ label: 'Piercing ignores cover', value: 'no penalty' });
  }
  if (dist > 3 && range[1] > 1) {
    hit -= 5 * (dist - 3);
    mods.push({ label: 'Long shot', value: '-' + 5 * (dist - 3) + '% hit' });
  }
  if (defender.shield > 0) {
    mods.push({ label: 'Shield absorbs', value: defender.shield + ' first' });
  }
  hit = Math.max(5, Math.min(98, hit));

  const base = attacker.damage + (opts.bonusDamage || 0);
  return {
    dist, minRange: range[0], maxRange,
    inRange: dist >= range[0] && dist <= maxRange,
    hitChance: hit,
    damageMin: Math.max(1, base - 1),
    damageMax: base + 1,
    critChance: CRIT_CHANCE,
    cover: opts.ignoreCover ? 0 : defTerr.cover,
    coverName: defTerr.name,
    mods,
  };
}

function applyDamage(target, amount, source) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed;
    left -= absorbed;
    if (absorbed > 0) addFloater(target.x, target.y - 0.55, 'shield -' + absorbed, '#9fd8ff');
  }
  target.hp -= left;
  target.flash = 1;
  if (source && source.side === 'player' && target.side === 'enemy') game.stats.dealt += left;
  if (target.side === 'player') game.stats.taken += left;
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0;
    target.dead = true;
    burst(target.x, target.y, CLASSES[target.classKey].color, 22);
    addFloater(target.x, target.y - 0.4, 'FALLEN', '#ffffff');
    addLog(target.name + ' the ' + CLASSES[target.classKey].label + ' has fallen!', target.side === 'enemy' ? 'good' : 'bad');
    if (target.side === 'enemy') game.stats.kills += 1;
    sfx('death');
  }
  return left;
}

// Roll one attack. Returns {hit, damage, crit, reason}.
export function resolveAttack(attacker, defender, opts = {}) {
  const p = previewAttack(attacker, defender, opts);
  const roll = rand() * 100;
  attacker.acted = true;
  if (roll >= p.hitChance) {
    const reason = p.cover > 0
      ? 'Missed — ' + p.coverName.toLowerCase() + ' cover!'
      : 'Missed — ' + defender.name + ' dodged!';
    addFloater(defender.x, defender.y - 0.5, 'MISS', '#cfd8e3');
    addFloater(defender.x, defender.y - 0.95, reason.replace('Missed — ', ''), '#ffb3b3');
    addLog(attacker.name + ' attacks ' + defender.name + ': ' + reason +
      ' (' + p.hitChance + '% to hit)', 'miss');
    burst(defender.x, defender.y, '#aab6c4', 6);
    sfx('miss');
    return { hit: false, damage: 0, crit: false, reason };
  }
  const crit = rand() * 100 < CRIT_CHANCE;
  let dmg = randInt(p.damageMin, p.damageMax);
  if (crit) dmg = Math.round(dmg * CRIT_MULT);
  const dealt = applyDamage(defender, dmg, attacker);
  addFloater(defender.x, defender.y - 0.5, (crit ? 'CRIT -' : '-') + dealt, crit ? '#ffe066' : '#ff8a8a');
  addLog(attacker.name + ' hits ' + defender.name + ' for ' + dealt +
    (crit ? ' (critical!)' : '') + '. ' + defender.name + ' at ' + defender.hp + '/' + defender.maxHp + ' HP.',
    attacker.side === 'player' ? 'good' : 'bad');
  burst(defender.x, defender.y, '#ffcf6b', crit ? 20 : 12);
  game.shake = crit ? 6 : 3;
  sfx(crit ? 'crit' : 'hit');
  return { hit: true, damage: dealt, crit, reason: '' };
}

export function healUnit(healer, target, amount) {
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  const gained = target.hp - before;
  game.stats.heals += gained;
  addFloater(target.x, target.y - 0.5, '+' + gained + ' HP', '#8dff9a');
  addLog(healer.name + ' mends ' + target.name + ' for ' + gained + ' HP (' +
    target.hp + '/' + target.maxHp + ').', 'good');
  burst(target.x, target.y, '#8dff9a', 14);
  sfx('heal');
  return gained;
}

// Ember Nova: flat damage to every foe on or beside the target tile.
export function resolveNova(mage, tx, ty) {
  mage.acted = true;
  burst(tx, ty, '#ff9f43', 30);
  burst(tx, ty, '#ffe066', 18);
  game.shake = 5;
  sfx('nova');
  const victims = game.units.filter((u) => !u.dead && u.side !== mage.side &&
    Math.abs(u.x - tx) + Math.abs(u.y - ty) <= 1);
  if (!victims.length) {
    addFloater(tx, ty - 0.5, 'no foes caught', '#cfd8e3');
    addLog(mage.name + ' unleashes Ember Nova — but catches nobody.', 'miss');
  }
  for (const v of victims) {
    const dealt = applyDamage(v, 6, mage);
    addFloater(v.x, v.y - 0.5, '-' + dealt + ' fire', '#ffb26b');
    addLog('Ember Nova scorches ' + v.name + ' for ' + dealt + ' (' + v.hp + '/' + v.maxHp + ' HP).', 'good');
  }
  return victims.length;
}

export function resolveShieldWall(knight) {
  knight.acted = true;
  knight.shield += 8;
  addFloater(knight.x, knight.y - 0.5, '+8 shield', '#9fd8ff');
  burst(knight.x, knight.y, '#9fd8ff', 16);
  const allies = game.units.filter((u) => !u.dead && u.side === knight.side &&
    u.id !== knight.id && Math.abs(u.x - knight.x) + Math.abs(u.y - knight.y) === 1);
  for (const a of allies) {
    a.shield += 4;
    addFloater(a.x, a.y - 0.5, '+4 shield', '#9fd8ff');
  }
  addLog(knight.name + ' raises Shield Wall' +
    (allies.length ? ', covering ' + allies.map((a) => a.name).join(' and ') + '.' : '.') +
    ' Shield now ' + knight.shield + '.', 'good');
  sfx('shield');
}
