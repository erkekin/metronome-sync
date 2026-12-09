/**
 * Mechanical Metronome Sound Engine (Web Audio API)
 * Synthesizes crisp wooden/mechanical escapement ticks with stereo panning
 * and dynamic master compression so 2 to 32 simultaneous ticks lock into a
 * clean, punchy unified click without clipping.
 */

export class MetronomeAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.enabled = false;
    this.volume = 0.7;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.001, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.06, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate a short white-noise buffer for the mechanical click transient
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.025);
      this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        // Exponentially tapered burst
        const env = Math.exp(-i / (sampleRate * 0.004));
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    // Unlock Web Audio playback on iOS Safari via a silent 1-sample buffer
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch (_) {
      // Ignore if already unlocked
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      this.ensureContext();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  /**
   * Play a single mechanical metronome tick.
   * @param {number} index Metronome index (adds subtle individual timber character)
   * @param {number} direction +1 (tick) or -1 (tock)
   * @param {number} pan Stereo pan in [-1, 1]
   * @param {number} totalCount Number of active metronomes (for gain scaling)
   */
  playTick(index, direction, pan = 0, totalCount = 5) {
    if (!this.enabled) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const gainScale = 0.55 / Math.pow(Math.max(1, totalCount), 0.52);

    // Subtle per-metronome pitch variation so individual units feel physical
    const unitDetune = 1 + (((index * 37) % 11) - 5) * 0.008;
    const baseFreq = (direction > 0 ? 1180 : 940) * unitDetune;

    // 1. Woody resonant body tap
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.35, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.018);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(gainScale * 0.85, now + 0.0012);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

    // 2. Crisp escapement transient (bandpass-filtered noise)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq * 2.1, now);
    filter.Q.setValueAtTime(3.2, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(gainScale * 0.65, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    // Stereo positioning
    let outputNode = this.compressor;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan * 0.75)), now);
      panner.connect(this.compressor);
      outputNode = panner;
    }

    osc.connect(oscGain);
    oscGain.connect(outputNode);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(outputNode);

    osc.start(now);
    osc.stop(now + 0.028);

    noise.start(now);
    noise.stop(now + 0.02);
  }
}
