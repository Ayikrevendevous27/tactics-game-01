// Emberfall Tactics — mouse and keyboard input.
// Translates raw events into the action verbs defined in main.js.

import { BOARD, BUTTONS } from './config.js';
import { game } from './state.js';

function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function tileAtPoint(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return { x, y };
}

function buttonAtPoint(px, py) {
  return BUTTONS.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) || null;
}

export function attachInput(canvas, actions) {
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(canvas, event);
    game.hover = tileAtPoint(p.x, p.y);
    game.usingKeyboard = false;
    canvas.style.cursor = buttonAtPoint(p.x, p.y) || game.hover ? 'pointer' : 'default';
  });

  canvas.addEventListener('mouseleave', () => {
    game.hover = null;
  });

  canvas.addEventListener('click', (event) => {
    const p = canvasPoint(canvas, event);
    if (game.showHelp) {
      actions.closeHelp();
      return;
    }
    if (game.screen === 'title' || game.screen === 'victory' || game.screen === 'defeat') {
      actions.start();
      return;
    }
    const button = buttonAtPoint(p.x, p.y);
    if (button) {
      actions.pressButton(button.id);
      return;
    }
    const tile = tileAtPoint(p.x, p.y);
    if (tile) actions.tileClicked(tile.x, tile.y);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const arrows = {
      arrowup: [0, -1],
      arrowdown: [0, 1],
      arrowleft: [-1, 0],
      arrowright: [1, 0],
    };

    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }

    if (game.screen === 'title') {
      if (key === 'enter' || key === ' ') actions.start();
      if (key === 'h') actions.toggleHelp();
      return;
    }
    if (game.screen === 'victory' || game.screen === 'defeat') {
      if (key === 'r' || key === 'enter' || key === ' ') actions.restart();
      return;
    }

    if (key === 'h') return actions.toggleHelp();
    if (key === 'm') return actions.toggleMute();
    if (key === 'r') return actions.restart();
    if (key === 'escape') return actions.cancel();
    if (game.showHelp) return;

    const move = arrows[key];
    if (move) {
      game.usingKeyboard = true;
      game.cursor.x = Math.max(0, Math.min(BOARD.cols - 1, game.cursor.x + move[0]));
      game.cursor.y = Math.max(0, Math.min(BOARD.rows - 1, game.cursor.y + move[1]));
      game.hover = { ...game.cursor };
      return;
    }
    if (key === 'a') return actions.pressButton('attack');
    if (key === 'q') return actions.pressButton('ability');
    if (key === ' ') {
      actions.pressButton('wait');
    } else if (key === 'enter') {
      // Enter confirms the keyboard-cursor tile; with the mouse in charge
      // it ends the turn instead.
      if (game.usingKeyboard) actions.tileClicked(game.cursor.x, game.cursor.y);
      else actions.pressButton('wait');
    }
  });
}
