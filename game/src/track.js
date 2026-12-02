// Monsoon Circuit — the track. A closed Catmull-Rom loop through TRACK_POINTS,
// sampled into a dense centreline. Everything else (physics, rivals, rendering,
// lap counting) asks this module where the road is.
import { TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the centreline: one point per sample, each with its tangent angle and
// the distance travelled along the loop up to it.
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < TRACK.samplesPerSegment; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / TRACK.samplesPerSegment));
    }
  }
  const count = samples.length;
  const tangent = new Float32Array(count);
  const dist = new Float32Array(count + 1);
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    tangent[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    total += Math.hypot(dx, dy);
    dist[i + 1] = total;
  }
  // Curvature per sample (0 = straight): the render pass paints red/white
  // kerbs where the road bends hardest.
  const curve = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    let d = tangent[(i + 4) % count] - tangent[(i - 4 + count) % count];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve[i] = Math.abs(d);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of samples) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return {
    samples,
    tangent,
    curve,
    dist,
    count,
    length: total,
    bounds: { minX, minY, maxX, maxY },
    gateIndex: TRACK.gates.map((g) => Math.floor(g * count) % count),
  };
}

// Nearest centreline sample to (x, y). Brute force over ~670 samples is cheap
// (4 cars a frame) and never misses a corner the way a coarse grid would.
export function nearestSample(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const dx = track.samples[i][0] - x;
    const dy = track.samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed progress of an index step: +1 forward around the loop, -1 back.
export function indexDelta(track, from, to) {
  let d = to - from;
  const half = track.count / 2;
  if (d > half) d -= track.count;
  if (d < -half) d += track.count;
  return d;
}
