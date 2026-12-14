// Emberfall Tactics — static configuration: layout, terrain, classes, roster.
// Everything tunable lives here so the rules files stay about rules.

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { x: 24, y: 84, tile: 68, cols: 10, rows: 8 };
export const PANEL = { x: 724, y: 84, w: 532, h: 544 };
export const TOPBAR = { x: 0, y: 0, w: 1280, h: 70 };

// Clickable buttons in the right panel. render.js draws them, input.js hits them.
export const BUTTONS = [
  { id: 'attack',  x: 748, y: 352, w: 158, h: 46 },
  { id: 'ability', x: 916, y: 352, w: 158, h: 46 },
  { id: 'wait',    x: 1084, y: 352, w: 148, h: 46 },
  { id: 'help',    x: 748, y: 406, w: 158, h: 36 },
  { id: 'mute',    x: 916, y: 406, w: 158, h: 36 },
  { id: 'restart', x: 1084, y: 406, w: 148, h: 36 },
];

// Terrain keyed by the map glyphs below.
// moveCost: points to enter. cover: hit-chance penalty for shots into the tile.
// height: shooting from higher ground is steadier and reaches further.
export const TERRAIN = {
  '.': { name: 'Ember plain', moveCost: 1, cover: 0,  height: 0, passable: true,
         hint: 'Open ground. No cover.' },
  'F': { name: 'Ashwood forest', moveCost: 2, cover: 20, height: 0, passable: true,
         hint: 'Cover: shots into forest lose 20% hit. Costs 2 to enter.' },
  'H': { name: 'Cinder hill', moveCost: 2, cover: 0,  height: 1, passable: true,
         hint: 'High ground: +10% hit and +1 range for ranged attacks.' },
  'R': { name: 'Old ruins', moveCost: 1, cover: 10, height: 0, passable: true,
         hint: 'Broken walls: shots into ruins lose 10% hit.' },
  'W': { name: 'Stillwater', moveCost: 99, cover: 0, height: 0, passable: false,
         hint: 'Deep water. Nobody crosses here — use the middle ford.' },
};

// The one map: a river split by a forested ford in the middle rows.
// West bank is yours, east bank is theirs, the ford is where it is decided.
export const MAP_ROWS = [
  '..F.H.....',
  '.F...WW.H.',
  '..R..WW..F',
  'H....FF...',
  '...FF....H',
  '.R...WW.R.',
  '.H..WW...F',
  '.....H.F..',
];

// Unit classes. range is [min, max] in Manhattan tiles. speed sets initiative.
export const CLASSES = {
  knight: {
    label: 'Knight', glyph: 'sword', color: '#5aa2ff', dark: '#274b85',
    hp: 34, move: 4, range: [1, 1], damage: 9, hit: 90, speed: 5,
    ability: { name: 'Shield Wall', cooldown: 3, kind: 'self',
      text: 'Gain 8 shield; adjacent allies gain 4 shield.' },
    blurb: 'Front line. Holds the ford and soaks hits for the others.',
  },
  archer: {
    label: 'Archer', glyph: 'bow', color: '#7ed957', dark: '#356b24',
    hp: 22, move: 4, range: [2, 4], damage: 7, hit: 85, speed: 8,
    ability: { name: 'Piercing Shot', cooldown: 3, kind: 'enemy', range: [2, 5],
      text: 'Range 2-5, +3 damage, ignores cover.' },
    blurb: 'Long bow. Deadly from a hill, helpless up close.',
  },
  mage: {
    label: 'Mage', glyph: 'staff', color: '#c77dff', dark: '#5b2a86',
    hp: 20, move: 3, range: [1, 3], damage: 8, hit: 82, speed: 6,
    ability: { name: 'Ember Nova', cooldown: 3, kind: 'tile', range: [1, 3],
      text: 'Blast a tile: 6 damage to every foe on or beside it.' },
    blurb: 'Area fire. Punishes enemies who bunch up at the ford.',
  },
  cleric: {
    label: 'Cleric', glyph: 'cross', color: '#ffd166', dark: '#8a6420',
    hp: 24, move: 4, range: [1, 2], damage: 5, hit: 85, speed: 7,
    ability: { name: 'Mend', cooldown: 2, kind: 'ally', range: [0, 3],
      text: 'Restore 11 HP to an ally within 3 tiles.' },
    blurb: 'Keeps the line alive. Mend early, Mend often.',
  },
  brute: {
    label: 'Brute', glyph: 'axe', color: '#ff6b6b', dark: '#7c2626',
    hp: 30, move: 3, range: [1, 1], damage: 8, hit: 85, speed: 4,
    ability: null, blurb: 'Slow wall of muscle.',
  },
  stinger: {
    label: 'Stinger', glyph: 'dagger', color: '#ff9f43', dark: '#8a4d12',
    hp: 18, move: 5, range: [1, 1], damage: 6, hit: 90, speed: 8,
    ability: null, blurb: 'Fast. Reaches your back line in one turn.',
  },
  hexer: {
    label: 'Hexer', glyph: 'orb', color: '#e056fd', dark: '#6d1b7a',
    hp: 18, move: 3, range: [1, 3], damage: 7, hit: 82, speed: 6,
    ability: null, blurb: 'Ranged curse-slinger. Fragile.',
  },
  lurker: {
    label: 'Lurker', glyph: 'claw', color: '#54d1c4', dark: '#1f6a62',
    hp: 20, move: 4, range: [1, 2], damage: 6, hit: 88, speed: 8,
    ability: null, blurb: 'Throws from cover and slips away.',
  },
  shaman: {
    label: 'Shaman', glyph: 'totem', color: '#f368e0', dark: '#7d2568',
    hp: 20, move: 3, range: [1, 3], damage: 5, hit: 84, speed: 5,
    ability: null, blurb: 'Mends wounded foes. Kill it early.',
  },
  raider: {
    label: 'Raider', glyph: 'spear', color: '#ee5253', dark: '#7a1f20',
    hp: 24, move: 4, range: [1, 1], damage: 7, hit: 88, speed: 7,
    ability: null, blurb: 'Balanced brawler who loves high ground.',
  },
};

// Starting roster: [classKey, displayName, side, x, y]
export const ROSTER = [
  ['knight', 'Bram',  'player', 1, 3],
  ['archer', 'Sera',  'player', 0, 2],
  ['cleric', 'Odile', 'player', 1, 4],
  ['mage',   'Fenwick', 'player', 0, 5],
  ['brute',   'Ghor',   'enemy', 8, 3],
  ['stinger', 'Vex',    'enemy', 9, 2],
  ['shaman',  'Morga',  'enemy', 9, 4],
  ['hexer',   'Ilsa',   'enemy', 9, 5],
  ['lurker',  'Nyx',    'enemy', 8, 6],
  ['raider',  'Karg',   'enemy', 8, 1],
];

export const OBJECTIVE = 'Defeat all 6 foes. If every hero falls, the ford is lost.';
export const CRIT_CHANCE = 10;
export const CRIT_MULT = 1.5;
