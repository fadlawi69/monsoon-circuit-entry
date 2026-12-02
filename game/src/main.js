// Monsoon Circuit — the game loop. Title → countdown → 3-lap race → results.
// One state machine, one fixed-step simulation, one canvas. The `?shot=`
// query stages a deterministic screenshot scene instead of the live game.
import { VIEW } from './config.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { drawCountdown, drawHud, drawLapBanner, drawResults, drawTitle, drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, positionOf, resetWorld, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = makeInput();
input.attach(canvas);
const audio = makeAudio();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 20261202);

const world = createWorld(seed);
let screen = 'title';
let countdownStep = 0;
let countdownTime = 0;
let paused = false;
let bestLap = loadBestLap();
let shot = false;
let lastFrame = performance.now();

function loadBestLap() {
  try {
    const raw = window.localStorage.getItem('monsoon-circuit-best-lap');
    const value = raw === null ? null : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function saveBestLap(value) {
  try {
    window.localStorage.setItem('monsoon-circuit-best-lap', String(value));
  } catch {
    // A browser that refuses storage still gets the race.
  }
}

function startCountdown() {
  resetWorld(world, (Date.now() % 2147483647) || 1);
  world.running = false;
  world.over = false;
  screen = 'countdown';
  countdownStep = 0;
  countdownTime = 0;
  paused = false;
  setStatus('Countdown. Get ready.');
}

function setStatus(text) {
  if (status) status.textContent = `Monsoon Circuit. ${text}`;
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  // --- input ---------------------------------------------------------------
  if (input.consume('mute')) {
    const muted = audio.toggleMute();
    setStatus(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (screen === 'title') {
    if (input.consume('enter') || input.consume('click')) {
      audio.unlock();
      startCountdown();
    }
  } else if (screen === 'countdown') {
    if (input.consume('escape')) screen = 'title';
  } else if (screen === 'race') {
    if (input.consume('pause')) {
      paused = !paused;
      setStatus(paused ? 'Paused.' : 'Racing.');
    }
    if (input.consume('escape')) {
      world.running = false;
      screen = 'title';
      setStatus('Back at the menu.');
    }
  } else if (screen === 'results') {
    if (input.consume('restart')) {
      audio.unlock();
      startCountdown();
    }
    if (input.consume('escape')) {
      world.running = false;
      screen = 'title';
      setStatus('Back at the menu.');
    }
  }
  if (input.consume('click')) audio.unlock();

  // --- simulation ----------------------------------------------------------
  if (screen === 'countdown') {
    countdownTime += dt;
    const step = Math.floor(countdownTime / 0.8);
    if (step !== countdownStep) {
      countdownStep = step;
      if (countdownStep >= 3) {
        world.running = true;
        world.raceTime = 0;
        for (const car of world.cars) {
          car.lapStart = 0;
          car.sample = 0;
        }
        screen = 'race';
        setStatus('Go! Lap 1 of 3.');
      }
    }
  } else if (screen === 'race' && !paused) {
    const event = stepWorld(world, dt, input.drive());
    if (event === 'lap') {
      audio.lapChime();
      setStatus(`Lap ${Math.min(world.player.lap, 3)} of 3.`);
    }
    if (event === 'finish') {
      if (world.player.bestLap !== null && (bestLap === null || world.player.bestLap < bestLap)) {
        bestLap = world.player.bestLap;
        saveBestLap(bestLap);
      }
      screen = 'results';
      setStatus(`Race complete. You finished P${positionOf(world, world.player)} of 4.`);
    }
  } else if (screen === 'title') {
    // Attract mode: the camera drifts slowly around the circuit.
    const t = now / 1000;
    const cx = (world.track.bounds.minX + world.track.bounds.maxX) / 2;
    const cy = (world.track.bounds.minY + world.track.bounds.maxY) / 2;
    const r = 320;
    world.camera.x = cx + Math.cos(t * 0.08) * r - VIEW.width / 2;
    world.camera.y = cy + Math.sin(t * 0.08) * r * 0.6 - VIEW.height / 2;
  }

  // --- audio + render ------------------------------------------------------
  const racing = screen === 'race' && !paused;
  audio.update(world.player.speed, world.player.slide, racing);

  drawWorld(ctx, world, world.camera, world.rain, dt);
  if (screen === 'title') {
    drawTitle(ctx, world, bestLap);
  } else if (screen === 'countdown') {
    drawHud(ctx, world, 0, positionOf(world, world.player));
    drawCountdown(ctx, countdownStep);
  } else if (screen === 'race') {
    drawHud(ctx, world, world.raceTime, positionOf(world, world.player));
    if (world.lapBanner) {
      const alpha = world.lapBannerTime > 1.6 ? Math.max(0, (2.2 - world.lapBannerTime) / 0.6) : 1;
      drawLapBanner(ctx, world.lapBanner, alpha);
    }
    if (paused) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 9, 18, 0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 48px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
      ctx.font = '19px Arial, sans-serif';
      ctx.fillText('Press P to keep racing', VIEW.width / 2, VIEW.height / 2 + 40);
      ctx.restore();
    }
  } else if (screen === 'results') {
    // No HUD here: the results panel already carries every number, and the
    // HUD's off-track warning would show through the panel.
    drawResults(ctx, world.results || [], world.player);
  }

  input.endFrame();
  if (!shot) requestAnimationFrame(frame);
}

// Screenshot scenes: stage the world, draw one settled frame, then stop.
if (shotName) {
  shot = true;
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  if (staged.best) bestLap = staged.best;
  world.running = false;
  // Settle the camera on the player, then draw once.
  world.camera.x = world.player.x - VIEW.width / 2;
  world.camera.y = world.player.y - VIEW.height / 2;
  const m = 160;
  world.camera.x = Math.max(world.track.bounds.minX - m, Math.min(world.track.bounds.maxX + m - VIEW.width, world.camera.x));
  world.camera.y = Math.max(world.track.bounds.minY - m, Math.min(world.track.bounds.maxY + m - VIEW.height, world.camera.y));
  drawWorld(ctx, world, world.camera, world.rain, 0);
  if (screen === 'title') drawTitle(ctx, world, bestLap);
  if (screen === 'race') drawHud(ctx, world, world.raceTime, positionOf(world, world.player));
  if (screen === 'results') drawResults(ctx, world.results || [], world.player);
  setStatus(`Screenshot scene: ${shotName}.`);
  document.title = `Monsoon Circuit — ${shotName}`;
} else {
  requestAnimationFrame(frame);
}

// Debug handle for the headless play-test: read-only race state.
window.__monsoon = {
  get screen() { return screen; },
  get world() { return world; },
  get paused() { return paused; },
  get bestLap() { return bestLap; },
  startCountdown,
};
