// Monsoon Circuit — sound. Everything is synthesized with WebAudio: an engine
// hum that follows speed and a filtered-noise skid while drifting. No audio
// files, no network. Sound is created only after the player's first gesture
// (browsers demand it) and any failure leaves the game silent, never broken.
export function makeAudio() {
  const audio = {
    ctx: null,
    engine: null,
    engineGain: null,
    skid: null,
    skidGain: null,
    muted: false,
    enabled: false,
  };

  audio.unlock = function unlock() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audio.ctx = ctx;
      const engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;
      engine.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      // Skid: looped white noise through a band-pass, gain follows slide.
      const len = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const skid = ctx.createBufferSource();
      skid.buffer = buffer;
      skid.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 0.8;
      const skidGain = ctx.createGain();
      skidGain.gain.value = 0.0;
      skid.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skid.start();
      audio.engine = engine;
      audio.engineGain = engineGain;
      audio.skid = skid;
      audio.skidGain = skidGain;
      audio.enabled = true;
    } catch {
      audio.ctx = null;
      audio.enabled = false;
    }
  };

  // Called every frame with the player's speed and slide; silent when muted
  // or before the first gesture.
  audio.update = function update(speed, slide, racing) {
    if (!audio.enabled || !audio.ctx || audio.muted) {
      if (audio.engineGain) audio.engineGain.gain.value = 0;
      if (audio.skidGain) audio.skidGain.gain.value = 0;
      return;
    }
    const t = audio.ctx.currentTime;
    const rev = 55 + Math.abs(speed) * 0.42;
    audio.engine.frequency.setTargetAtTime(rev, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(racing ? 0.045 + Math.abs(speed) / 9000 : 0.0, t, 0.1);
    const skidAmount = Math.abs(slide) > 0.16 && Math.abs(speed) > 150 ? Math.min(0.09, (Math.abs(slide) - 0.16) * 0.35) : 0;
    audio.skidGain.gain.setTargetAtTime(skidAmount, t, 0.06);
  };

  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    return audio.muted;
  };

  // Short two-note chime for a finished lap.
  audio.lapChime = function lapChime() {
    if (!audio.enabled || !audio.ctx || audio.muted) return;
    try {
      const t = audio.ctx.currentTime;
      [660, 880].forEach((freq, i) => {
        const osc = audio.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const gain = audio.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.08, t + i * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.22);
        osc.connect(gain);
        gain.connect(audio.ctx.destination);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 0.25);
      });
    } catch {
      // A missed chime is never worth breaking the race over.
    }
  };

  return audio;
}
