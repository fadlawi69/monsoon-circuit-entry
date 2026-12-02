// Monsoon Circuit — the world. Builds the track, the four cars on the grid,
// the rain and the race clock, and steps the whole race forward one frame.
// main.js drives it live; shots.js drives it from an autopilot for screenshots.
import { CAR, PLAYER, RACE, RAIN, RIVALS, TRACK, VIEW } from './config.js';
import { buildScenery, formatTime } from './render.js';
import { makeCar, raceOrder, separateCars, stepCar, stepLap } from './physics.js';
import { driveRival, makeRivalDriver } from './rivals.js';
import { buildTrack } from './track.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const track = buildTrack();
  const rng = makeRng(seed);
  // Grid slots: two rows of two, just behind the start line, player last so
  // the race starts as a chase.
  const slots = [];
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const back = (track.count - 10 - row * 52) % track.count;
      const [cx, cy] = track.samples[back];
      const t = track.tangent[back];
      const nx = Math.cos(t + Math.PI / 2);
      const ny = Math.sin(t + Math.PI / 2);
      const lat = col === 0 ? -30 : 30;
      slots.push({ x: cx + nx * lat, y: cy + ny * lat, angle: t });
    }
  }
  const player = makeCar(PLAYER, slots[3].x, slots[3].y, slots[3].angle);
  const cars = [player];
  const drivers = [];
  RIVALS.forEach((def, i) => {
    const slot = slots[i];
    const car = makeCar(def, slot.x, slot.y, slot.angle);
    cars.push(car);
    drivers.push(makeRivalDriver(car, def, track));
  });
  // The player needs a driver object too, for the autopilot in screenshots.
  const playerDriver = makeRivalDriver(player, { ...PLAYER, skill: 0.99 }, track);
  playerDriver.lateral = 0;
  playerDriver.lookAhead = 30;

  const rain = [];
  for (let i = 0; i < RAIN.drops; i += 1) {
    rain.push({ x: rng() * VIEW.width, y: rng() * VIEW.height });
  }
  return {
    track,
    scenery: buildScenery(track),
    cars,
    drivers,
    playerDriver,
    player,
    marks: [],
    rain,
    rng,
    raceTime: 0,
    running: false,
    over: false,
    results: null,
    lapBanner: null,
    lapBannerTime: 0,
    camera: { x: 0, y: 0 },
  };
}

export function resetWorld(world, seed) {
  const fresh = createWorld(seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

// One fixed step of the race. `playerDrive` is { throttle, steer }.
// Returns 'lap' | 'finish' | null for the player's lap events.
export function stepWorld(world, dt, playerDrive) {
  const { track, cars, drivers, player, playerDriver } = world;
  if (!world.running || world.over) return null;
  world.raceTime += dt;
  let event = null;
  stepCar(player, playerDrive, dt, track, world.marks);
  const lapEvent = stepLap(player, track, world.raceTime);
  if (lapEvent) event = lapEvent;
  for (const driver of drivers) {
    const drive = driveRival(driver, track, dt, player, world.rng);
    stepCar(driver.car, drive, dt, track, world.marks);
    stepLap(driver.car, track, world.raceTime);
  }
  separateCars(cars);
  if (event === 'lap') {
    world.lapBanner = `LAP ${Math.min(player.lap, RACE.laps)} — ${formatTime(player.lapTimes[player.lapTimes.length - 1])}`;
    world.lapBannerTime = 0;
  }
  if (event === 'finish') {
    // Rivals keep racing until they finish or the clock runs out; the results
    // screen shows whoever has finished, the rest by laps completed. Stamp
    // unfinished cars with the race time so no row ever shows 0:00.0.
    for (const car of cars) {
      if (!car.finished) car.totalTime = world.raceTime;
    }
    world.over = true;
    world.results = raceOrder(cars);
  }
  if (world.lapBanner) {
    world.lapBannerTime += dt;
    if (world.lapBannerTime > 2.2) world.lapBanner = null;
  }
  // Camera chases the player, clamped to the world with a margin.
  const targetX = player.x - VIEW.width / 2;
  const targetY = player.y - VIEW.height / 2;
  const k = Math.min(1, 5 * dt);
  world.camera.x += (targetX - world.camera.x) * k;
  world.camera.y += (targetY - world.camera.y) * k;
  const m = 160;
  world.camera.x = Math.max(track.bounds.minX - m, Math.min(track.bounds.maxX + m - VIEW.width, world.camera.x));
  world.camera.y = Math.max(track.bounds.minY - m, Math.min(track.bounds.maxY + m - VIEW.height, world.camera.y));
  return event;
}

export function positionOf(world, car) {
  return raceOrder(world.cars).indexOf(car) + 1;
}
