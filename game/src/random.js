// Seeded random numbers for Monsoon Circuit.
// Every deterministic scene (screenshots, autopilot) runs from one seed, so the
// same seed always deals the same race. The live game seeds from the clock.
export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    // mulberry32: small, fast, good enough for rain and rival jitter.
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickRng(rng, low, high) {
  return low + rng() * (high - low);
}
