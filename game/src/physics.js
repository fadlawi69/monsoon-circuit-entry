// Monsoon Circuit — cars and the race. One car object per driver, one update
// step per frame: throttle, steering, drift, off-track grip loss, tyre marks,
// and the lap/gate bookkeeping that decides the race.
import { CAR, RACE, TRACK } from './config.js';
import { indexDelta, nearestSample } from './track.js';

export function makeCar(def, x, y, angle) {
  return {
    name: def.name,
    number: def.number,
    color: def.color,
    dark: def.dark,
    light: def.light,
    x,
    y,
    angle,
    speed: 0,
    // Lateral slide: the gap between where the nose points and where the car
    // actually travels. High slide = visible drift + tyre marks + skid sound.
    slide: 0,
    sample: 0,
    offTrack: false,
    lap: 1,
    gates: 0,
    progress: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    totalTime: 0,
    finished: false,
    finishTime: null,
    marks: 0,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// One physics step. `drive` is { throttle: -1..1, steer: -1..1 }.
// Returns nothing; the car and the shared `marks` list are updated in place.
export function stepCar(car, drive, dt, track, marks) {
  const near = nearestSample(track, car.x, car.y);
  car.offTrack = near.dist > TRACK.halfWidth - 6;
  const top = car.offTrack ? CAR.offTrackTop : CAR.topSpeed;

  if (drive.throttle > 0) car.speed += CAR.accel * drive.throttle * dt;
  else if (drive.throttle < 0) {
    car.speed += (car.speed > 5 ? -CAR.brake : CAR.accel * 0.55) * dt;
  }
  car.speed -= car.speed * CAR.drag * dt;
  if (car.speed > top) car.speed = top;
  if (car.speed < -CAR.reverseTop) car.speed = -CAR.reverseTop;
  if (Math.abs(car.speed) < 2 && drive.throttle === 0) car.speed = 0;

  // Steering bites only while moving, and less at very high speed.
  const authority = Math.min(1, Math.abs(car.speed) / 130) * (1 - Math.min(0.35, Math.abs(car.speed) / 1600));
  const direction = car.speed >= 0 ? 1 : -1;
  car.angle += drive.steer * CAR.steerRate * authority * direction * dt;

  // Drift: hard steering at speed builds lateral slide; grip bleeds it away.
  // Off the asphalt the car slides more and grips less.
  const wantSlide = drive.steer * Math.min(1, Math.abs(car.speed) / 260) * 0.55;
  const grip = car.offTrack ? CAR.driftGrip * 0.55 : CAR.driftGrip;
  car.slide += (wantSlide - car.slide) * Math.min(1, grip * dt);

  const travel = car.angle + car.slide;
  car.x += Math.cos(travel) * car.speed * dt;
  car.y += Math.sin(travel) * car.speed * dt;

  // Tyre marks: two dark streaks while the car is really sliding.
  if (Math.abs(car.slide) > 0.16 && Math.abs(car.speed) > 150) {
    const nx = Math.cos(car.angle + Math.PI / 2);
    const ny = Math.sin(car.angle + Math.PI / 2);
    for (const side of [-1, 1]) {
      marks.push({
        x: car.x - Math.cos(car.angle) * 14 + nx * 9 * side,
        y: car.y - Math.sin(car.angle) * 14 + ny * 9 * side,
        angle: car.angle,
        life: 1,
      });
    }
    car.marks += 2;
    if (marks.length > 420) marks.splice(0, marks.length - 420);
  }
  for (let i = marks.length - 1; i >= 0; i -= 1) {
    marks[i].life -= dt * 0.12;
    if (marks[i].life <= 0) marks.splice(i, 1);
  }
}

// Advance lap bookkeeping after a step. `now` is race time in seconds.
// Progress is the signed distance travelled along the centreline, so a lap
// counts only after a full loop forward — cutting a corner cannot fake it.
// Returns 'lap' when a lap completes, 'finish' on the final lap, else null.
export function stepLap(car, track, now) {
  const near = nearestSample(track, car.x, car.y);
  const delta = indexDelta(track, car.sample, near.index);
  car.sample = near.index;
  car.progress += delta;
  // Gates passed this lap, for the HUD checkpoint dots.
  car.gates = Math.max(0, Math.min(4, Math.floor(car.progress / (track.count * 0.25))));
  if (car.progress >= track.count) {
    const lapTime = now - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = now;
    car.gates = 0;
    car.progress -= track.count;
    car.lap += 1;
    if (car.lap > RACE.laps) {
      car.finished = true;
      car.finishTime = now;
      car.totalTime = now;
      return 'finish';
    }
    return 'lap';
  }
  return null;
}

// Simple circle push-apart so cars cannot drive through each other. The
// gap is just under a car's width, so a faster car can still squeeze
// alongside and pass instead of queuing behind a slower one forever.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 26;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// Race order: finished cars by finish time, then by lap, then by progress.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (a.lap !== b.lap) return b.lap - a.lap;
    return b.progress - a.progress;
  });
}

export { angleDiff };
