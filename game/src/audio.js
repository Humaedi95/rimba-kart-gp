// All sound is synthesised with WebAudio — no audio files, works offline.
// Engine hum follows the player's speed; jingles mark race events; a light
// marimba-ish loop plays under the race. M toggles mute.

export class SoundBank {
  constructor() {
    this.ctx = null; this.muted = false; this.engine = null; this.musicTimer = 0; this.note = 0;
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned saws through a lowpass make a puttering kart engine.
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator(); this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
  }
  setEngine(speedRatio, boosting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedRatio * 165 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(320 + speedRatio * 900, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.05 + speedRatio * 0.035, t, 0.09);
  }
  tone(freq, dur = 0.16, type = 'triangle', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  noise(dur = 0.25, vol = 0.18, freq = 900) {
    if (!this.ctx || this.muted) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
  }
  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.2, 'square', 0.16); }
  pickup() { this.tone(660, 0.1, 'triangle', 0.2); this.tone(990, 0.14, 'triangle', 0.2, null, 0.08); }
  boost() { this.noise(0.45, 0.16, 1400); this.tone(300, 0.45, 'sawtooth', 0.1, 900); }
  throwItem() { this.tone(700, 0.18, 'sine', 0.18, 240); }
  hit() { this.noise(0.3, 0.24, 500); this.tone(220, 0.35, 'square', 0.14, 90); }
  blocked() { this.tone(1180, 0.16, 'sine', 0.2, 1560); }
  lap() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.2, null, i * 0.11)); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.26, 'triangle', 0.22, null, i * 0.16)); }
  click() { this.tone(740, 0.07, 'triangle', 0.14); }
  // Gentle pentatonic loop, one note every other beat, only while racing.
  updateMusic(dt, racing) {
    if (!this.ctx || this.muted || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.42;
    const scale = [262, 294, 330, 392, 440, 523, 587, 659];
    const pattern = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 7, 5, 4, 2, 1];
    const idx = pattern[this.note++ % pattern.length];
    this.tone(scale[idx], 0.34, 'sine', 0.055);
    if (this.note % 4 === 0) this.tone(scale[idx] / 2, 0.5, 'triangle', 0.05);
  }
}
