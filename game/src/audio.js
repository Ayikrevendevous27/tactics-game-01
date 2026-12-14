// Emberfall Tactics — synthesized WebAudio sound effects. No audio files.
// Every effect is a few oscillators with an envelope; M toggles mute.

import { game } from './state.js';

let ctx = null;
let master = null;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

// One tone: freq slides to freqEnd over dur seconds.
function tone(freq, freqEnd, dur, type = 'sine', vol = 0.25, delay = 0) {
  if (!ensureContext() || game.muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// Short filtered noise burst for impacts and whooshes.
function noise(dur, filterFreq, vol = 0.2, delay = 0) {
  if (!ensureContext() || game.muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

const EFFECTS = {
  select() { tone(660, 880, 0.08, 'triangle', 0.12); },
  move() { noise(0.16, 900, 0.10); tone(220, 180, 0.14, 'triangle', 0.08); },
  hit() { noise(0.14, 1600, 0.28); tone(160, 60, 0.18, 'square', 0.16); },
  crit() { noise(0.2, 2400, 0.32); tone(880, 220, 0.24, 'sawtooth', 0.14); tone(1320, 660, 0.2, 'triangle', 0.12, 0.05); },
  miss() { noise(0.22, 3000, 0.12); tone(500, 900, 0.18, 'sine', 0.06); },
  heal() { tone(523, 523, 0.16, 'sine', 0.14); tone(659, 659, 0.16, 'sine', 0.14, 0.1); tone(784, 1046, 0.28, 'sine', 0.14, 0.2); },
  nova() { noise(0.45, 700, 0.34); tone(110, 40, 0.45, 'sawtooth', 0.18); },
  shield() { tone(392, 392, 0.14, 'triangle', 0.14); tone(587, 587, 0.24, 'triangle', 0.14, 0.09); },
  death() { tone(330, 55, 0.5, 'sawtooth', 0.14); noise(0.3, 500, 0.16); },
  turn() { tone(440, 440, 0.1, 'triangle', 0.1); tone(587, 587, 0.14, 'triangle', 0.1, 0.09); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.32, 'triangle', 0.16, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.4, 'triangle', 0.15, i * 0.18)); },
  denied() { tone(180, 140, 0.14, 'square', 0.1); },
};

export function sfx(name) {
  if (game.muted || game.shotMode) return;
  const fn = EFFECTS[name];
  if (fn) {
    try { fn(); } catch (err) { /* audio is decoration, never fatal */ }
  }
}

export function toggleMute() {
  game.muted = !game.muted;
  return game.muted;
}
