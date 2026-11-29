// RuntuhWorks — synthesized sound.
// One job: make every sound with WebAudio oscillators and noise, no audio files.
// The context is created lazily on the first user gesture (browsers require it).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.lastThud = 0;
  }

  /** Call from any user gesture; safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** A short oscillator blip with a pitch slide. */
  blip(freqA, freqB, duration, type = 'sine', gain = 0.5) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + duration);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /** Filtered noise burst (impacts, crunches, explosions). */
  noise(duration, filterFreq, gain = 0.6) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  /** A dull thud when something heavy lands; rate-limited so chaos stays quiet. */
  thud(strength = 1) {
    const now = performance.now();
    if (now - this.lastThud < 70) return;
    this.lastThud = now;
    this.noise(0.12, 320, 0.35 * Math.min(1, strength));
    this.blip(120, 55, 0.12, 'sine', 0.4 * Math.min(1, strength));
  }

  click() {
    this.blip(660, 520, 0.06, 'triangle', 0.25);
  }

  spawn() {
    this.blip(320, 640, 0.1, 'triangle', 0.3);
  }

  spring() {
    this.blip(180, 520, 0.18, 'sine', 0.3);
  }

  explosion() {
    this.noise(0.7, 900, 0.9);
    this.blip(160, 28, 0.6, 'sawtooth', 0.5);
  }

  win() {
    // A little rising arpeggio: C – E – G – C.
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.blip(f, f, 0.22, 'triangle', 0.4), i * 110);
    });
  }
}
