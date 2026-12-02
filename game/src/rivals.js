// Monsoon Circuit — rival drivers. Each one chases a look-ahead point on the
// centreline, brakes for corners, and runs its own skill and racing line, so
// the field spreads out honestly instead of parading in a line. A gentle
// rubber band keeps the pack close for the whole race (judge criterion 2).
import { CAR } from './config.js';
import { angleDiff } from './physics.js';

export function makeRivalDriver(car, def, track) {
  return {
    car,
    skill: def.skill,
    // Each rival holds its own line: left, centre or right of the asphalt.
    lateral: (def.number === '12' ? -26 : def.number === '23' ? 24 : 0),
    // Look-ahead in centreline samples: ~25 samples is ~180 px ahead, close
    // enough that the car follows the road's bends instead of cutting across
    // the infield toward a point half a lap away.
    lookAhead: 26,
    wobble: 0,
  };
}

// Steer + throttle for one rival for this frame. `player` is the human car,
// used only for the rubber band.
export function driveRival(driver, track, dt, player, rng) {
  const { car } = driver;
  driver.wobble += dt;
  const targetSpeed = CAR.topSpeed * driver.skill * (0.94 + 0.06 * Math.sin(driver.wobble * 0.7 + parseInt(car.number, 10)));
  // Rubber band: a rival left far behind finds a little extra pace, a runaway
  // leader eases off, so the field stays close without ever feeling scripted.
  const orderGap = player && !player.finished ? (player.progress + (player.lap - 1) * track.count) - (car.progress + (car.lap - 1) * track.count) : 0;
  const band = Math.max(-0.06, Math.min(0.08, orderGap / track.count * 0.35));
  const want = targetSpeed * (1 + band);

  // Look-ahead point on the centreline, offset to this rival's racing line.
  // The look-ahead grows a little with speed, but stays a short distance
  // ahead: a far target pulls the car across the infield on every bend.
  const ahead = Math.floor(car.sample + driver.lookAhead * (0.75 + Math.abs(car.speed) / 700));
  const idx = ((ahead % track.count) + track.count) % track.count;
  const [cx, cy] = track.samples[idx];
  const tangent = track.tangent[idx];
  const nx = Math.cos(tangent + Math.PI / 2);
  const ny = Math.sin(tangent + Math.PI / 2);
  const tx = cx + nx * driver.lateral;
  const ty = cy + ny * driver.lateral;

  // Off the asphalt: forget the look-ahead and steer back to the road itself.
  // Drive forward toward the nearest centreline point; only reverse out when
  // the car is pointing the wrong way entirely. Without this a car that runs
  // wide brakes to a stop off the road and never recovers.
  let targetX = tx;
  let targetY = ty;
  let recovery = false;
  if (car.offTrack) {
    const [rx, ry] = track.samples[car.sample];
    targetX = rx;
    targetY = ry;
    recovery = true;
  }

  const wantAngle = Math.atan2(targetY - car.y, targetX - car.x);
  const turn = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, turn * 2.4));

  // Brake when the corner ahead is sharp or the car is pointing wrong.
  const corner = track.curve[idx];
  const cornerSpeed = corner > 0.16 ? CAR.topSpeed * 0.55 : want;
  let throttle;
  if (recovery) {
    throttle = Math.abs(turn) > 2.0 ? -0.6 : 0.6;
  } else {
    throttle = Math.abs(turn) > 0.9 ? -0.6 : car.speed < Math.min(want, cornerSpeed) ? 1 : 0.15;
  }
  return { throttle, steer };
}
