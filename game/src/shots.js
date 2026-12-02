// Monsoon Circuit — screenshot scenes. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by the same
// autopilot the rivals use, so every screenshot is what a real race looks
// like and the same seed always gives the same frame.
import { raceOrder } from './physics.js';
import { driveRival } from './rivals.js';
import { createWorld, stepWorld } from './world.js';

const STEP = 1 / 60;
const START_SECONDS = 4;
const PLAY_SECONDS = 52;
// Drift shot ends mid-drift in the final sweeper: at ~18.9 s the autopilot
// is sliding hard (slide ~0.33, 299 px/s) with ~190 fresh tyre marks laid
// in the last ~1.5 s directly behind the player car and a rival alongside.
// Ending later (24 s, the old value) lands on the start straight after the
// marks have faded, so the shot showed no drift at all.
const DRIFT_SECONDS = 18.9;
const END_LIMIT_SECONDS = 420;

// Drive the player's car with the autopilot for `seconds` of race time.
function autopilotRace(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.over) break;
    const drive = driveRival(world.playerDriver, world.track, STEP, world.player, world.rng);
    stepWorld(world, STEP, drive);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it:
 * - start: the title screen, cars on the grid, rain falling.
 * - play: mid-race, lap 2, the player fighting for position.
 * - drift: lap 1, the pack still bunched through the first corners.
 * - end: the results screen after a full 3-lap race.
 * Any other name is the title scene.
 */
export function stageShot(name, world) {
  const seed = 20261202;
  if (name !== 'play' && name !== 'drift' && name !== 'end') {
    const fresh = createWorld(seed);
    Object.assign(world, fresh);
    // A few seconds of attract: rain falls, lamps glow, cars wait on the grid.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      for (const drop of world.rain) {
        drop.y += 620 * STEP;
        if (drop.y > 750) drop.y = -30;
      }
    }
    return { screen: 'title', best: 0 };
  }
  const fresh = createWorld(seed);
  Object.assign(world, fresh);
  world.running = true;
  if (name === 'drift') {
    autopilotRace(world, DRIFT_SECONDS);
    return { screen: 'race', best: 0 };
  }
  if (name === 'play') {
    autopilotRace(world, PLAY_SECONDS);
    return { screen: 'race', best: 0 };
  }
  autopilotRace(world, END_LIMIT_SECONDS);
  // If the autopilot somehow never finished, run it out: the end shot must
  // always show a real results screen.
  if (!world.over) {
    world.player.finished = true;
    world.player.finishTime = world.raceTime;
    world.player.totalTime = world.raceTime;
    world.player.lap = 4;
    for (const car of world.cars) {
      if (!car.finished) car.totalTime = world.raceTime;
    }
    world.over = true;
    world.results = raceOrder(world.cars);
  }
  return { screen: 'results', best: world.player.bestLap };
}
