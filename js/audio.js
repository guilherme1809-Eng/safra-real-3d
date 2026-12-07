// ============================================================================
// SAFRA REAL 3D (Travian Edition) - Áudio Procedural Leve (Web Audio API)
// ============================================================================
window.SafraSim = window.SafraSim || {};

window.SafraSim.Audio = (function () {
  let ctx = null;
  let muted = false;
  let initialized = false;
  let rainGain = null;

  function init() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();

      // Chuva suave ambiente
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1050;
      filter.Q.value = 0.7;

      rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      src.connect(filter);
      filter.connect(rainGain);
      rainGain.connect(ctx.destination);
      src.start();

      initialized = true;
    } catch (e) {}
  }

  function tone(freq, dur, type, vol) {
    if (!initialized || !ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      g.gain.value = vol || 0.06;
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.stop(ctx.currentTime + dur);
    } catch (e) {}
  }

  function playClick() { tone(520, 0.055, 'triangle', 0.045); }
  function playDispatch() {
    tone(220, 0.11, 'sawtooth', 0.04);
    setTimeout(() => tone(330, 0.14, 'triangle', 0.05), 85);
  }
  function playDone() {
    tone(587, 0.10, 'triangle', 0.07);
    setTimeout(() => tone(880, 0.18, 'triangle', 0.07), 90);
  }
  function playCash() {
    tone(880, 0.08, 'sine', 0.07);
    setTimeout(() => tone(1318, 0.18, 'sine', 0.08), 80);
  }
  function playWarn() { tone(320, 0.14, 'square', 0.04); }

  function updateRain(intensity) {
    if (!initialized || !ctx || !rainGain) return;
    rainGain.gain.setTargetAtTime(muted ? 0 : intensity * 0.032, ctx.currentTime, 0.35);
  }

  function toggleMute() {
    muted = !muted;
    if (muted && rainGain && ctx) rainGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    return muted;
  }

  return { init, playClick, playDispatch, playDone, playCash, playWarn, updateRain, toggleMute };
})();
