# Emberfall Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ayikrevendevous27/tactics-game-01/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ayikrevendevous27/tactics-game-01/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Four heroes. Six foes. One river ford — and the forest decides who lives.

Emberfall Tactics is an original turn-based tactics game that runs in desktop
Chrome from static files, with no build step and no network requests. A knight,
an archer, a mage and a cleric hold the west bank of a river against a brute, a
stinger, a hexer, a lurker, a shaman and a raider. The map ends when one side
falls.

## How to play

Open `game/index.html` through any static server (for example `node serve.ts`),
then click or press Enter to start.

- **Turn order** runs by speed and is always shown in the bar at the top;
  `NOW` marks the active unit. Heroes and foes interleave.
- **Move** by clicking a blue tile. The number on a tile is its terrain cost:
  forest and hills cost 2, plains and ruins cost 1, water is impassable.
- **Attack** by hovering a foe inside the red outline: the panel previews exact
  damage, hit chance, crit chance and every terrain modifier before you click
  to commit. Misses tell you why ("Missed — ashwood forest cover!").
- **Abilities** (Q): Bram's Shield Wall, Sera's cover-piercing Piercing Shot,
  Fenwick's area Ember Nova, Odile's Mend. Each has a cooldown.
- **Terrain matters**: forest gives -20% to be hit, ruins -10%, hills give
  +10% hit and +1 range to ranged attacks, and the river forces everyone
  through the forested ford in the middle.
- The enemy AI takes cover, holds hills, focuses wounded heroes, finishes
  kills, and the shaman mends its allies — kill it early.

### Controls

| Input | Action |
| --- | --- |
| Mouse click | Move / attack / use ability / press buttons |
| A | Attack mode |
| Q | Ability mode |
| Enter | Confirm cursor tile (keyboard) or end turn (mouse) |
| Space | End turn |
| Arrow keys | Move the keyboard cursor |
| Esc | Cancel mode / close help |
| H | Help overlay |
| M | Mute |
| R | Restart |

## Structure

- `game/index.html` — page shell and canvas.
- `game/src/config.js` — layout, terrain table, class stats, map, roster.
- `game/src/state.js` — game state, turn queue, seeded RNG, combat log.
- `game/src/pathfind.js` — Dijkstra movement range, paths, weapon ranges.
- `game/src/combat.js` — damage preview maths and attack/ability resolution.
- `game/src/ai.js` — scored enemy decision-making (cover, kills, healing).
- `game/src/render.js` — all canvas drawing: board, silhouettes, panels.
- `game/src/input.js` — mouse and keyboard events into game actions.
- `game/src/audio.js` — synthesized WebAudio effects, no audio files.
- `game/src/main.js` — entry point, turn flow, enemy phase, screenshot scenes.
- `main.ts` — make.fun hand-in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`.

Screenshot scenes are deterministic: append `?shot=title`, `?shot=battle`,
`?shot=preview` or `?shot=victory` to the game URL.
