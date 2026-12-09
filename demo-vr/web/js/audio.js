// 100% offline audio: every sound is synthesized with the Web Audio API.
// No mp3/ogg files, no network requests. AudioContext is created lazily on
// the first user gesture (entry button / click) to satisfy browser policies.

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

export class DemoAudio {
  constructor({ volume = 0.16 } = {}) {
    this.ctx = null;
    this.master = null;
    this.volume = volume;
    this.muted = false;
  }

  ensure() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  get available() {
    return !!this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.ensure();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  tone(freq, { dur = 0.12, type = 'sine', gain = 0.5, slideTo = null, delay = 0 } = {}) {
    this.ensure();
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    }
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  hover() {
    this.tone(1240, { dur: 0.035, gain: 0.1, type: 'sine' });
  }

  click() {
    this.tone(720, { dur: 0.07, gain: 0.32, type: 'triangle', slideTo: 1040 });
  }

  pixelOn() {
    this.tone(620, { dur: 0.08, gain: 0.36, type: 'triangle', slideTo: 1240 });
  }

  pixelOff() {
    this.tone(520, { dur: 0.08, gain: 0.3, type: 'triangle', slideTo: 240 });
  }

  noise() {
    this.tone(180, { dur: 0.16, gain: 0.22, type: 'sawtooth', slideTo: 120 });
    this.tone(240, { dur: 0.2, gain: 0.12, type: 'square', slideTo: 90, delay: 0.02 });
  }

  stepDone() {
    [784, 988, 1175].forEach((freq, index) => {
      this.tone(freq, { dur: 0.26, gain: 0.28, delay: index * 0.06 });
    });
  }

  missionDone() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, index) => {
      this.tone(freq, { dur: 0.55, gain: 0.34, delay: index * 0.08 });
    });
  }

  // Clean chord when the network nails the prediction (> 90%).
  success() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
      this.tone(freq, { dur: 0.6, gain: 0.3, delay: index * 0.02 });
    });
  }

  error() {
    this.tone(210, { dur: 0.22, gain: 0.22, type: 'sawtooth', slideTo: 150 });
  }

  // Rising tone while the MSE drops during live training.
  trainTick(progress = 0.5) {
    this.tone(300 + 520 * clamp01(progress), { dur: 0.05, gain: 0.055, type: 'sine' });
  }

  reset() {
    this.tone(340, { dur: 0.18, gain: 0.24, type: 'sine', slideTo: 120 });
  }

  // X-ray inspection chirp when a hidden neuron enters focus.
  xray() {
    this.tone(1480, { dur: 0.06, gain: 0.16, type: 'sine', slideTo: 1980 });
    this.tone(980, { dur: 0.09, gain: 0.1, type: 'triangle', delay: 0.03 });
  }

  // Short electric zap for the VR laser / trigger pulse.
  laser() {
    this.tone(1700, { dur: 0.05, gain: 0.14, type: 'square', slideTo: 700 });
  }

  // Lesion surgery: descending electric discharge with crackle.
  lesion() {
    this.tone(420, { dur: 0.28, gain: 0.26, type: 'sawtooth', slideTo: 90 });
    this.tone(760, { dur: 0.16, gain: 0.14, type: 'square', slideTo: 210, delay: 0.02 });
    this.tone(130, { dur: 0.32, gain: 0.18, type: 'sawtooth', slideTo: 60, delay: 0.1 });
  }

  // Revive: warm ascending chime.
  heal() {
    [392, 523.25, 659.25, 783.99].forEach((freq, index) => {
      this.tone(freq, { dur: 0.24, gain: 0.2, delay: index * 0.055 });
    });
  }

  // Hologram grab: soft magnetic thud with rising pull.
  grab() {
    this.tone(140, { dur: 0.14, gain: 0.24, type: 'sine', slideTo: 240 });
    this.tone(480, { dur: 0.2, gain: 0.1, type: 'triangle', slideTo: 640, delay: 0.03 });
  }

  release() {
    this.tone(520, { dur: 0.12, gain: 0.12, type: 'sine', slideTo: 300 });
  }

  // Learning experiment start: three-note laboratory cue.
  experiment() {
    [330, 440, 554].forEach((freq, index) => {
      this.tone(freq, { dur: 0.16, gain: 0.18, type: 'triangle', delay: index * 0.07 });
    });
  }

  // Phase tick for manual forward/backprop stepping.
  phase() {
    this.tone(880, { dur: 0.05, gain: 0.12, type: 'sine' });
  }

  // Soft tactile tap for fingertip touches on cubes / 3D buttons.
  touchTap() {
    this.tone(840, { dur: 0.05, gain: 0.22, type: 'triangle', slideTo: 1180 });
    this.tone(1560, { dur: 0.03, gain: 0.07, type: 'sine', delay: 0.012 });
  }

  // Physical 3D button pressed: short sink + release pop.
  buttonPress() {
    this.tone(460, { dur: 0.05, gain: 0.24, type: 'triangle', slideTo: 300 });
    this.tone(920, { dur: 0.06, gain: 0.18, type: 'triangle', slideTo: 1240, delay: 0.045 });
  }

  // Smooth ascending sweep while a live training starts (ondas luminosas).
  trainSweep() {
    this.tone(220, { dur: 0.55, gain: 0.2, type: 'sine', slideTo: 880 });
    this.tone(330, { dur: 0.5, gain: 0.1, type: 'triangle', slideTo: 1320, delay: 0.08 });
  }

  // Short victory chord for each completed minigame round.
  roundWin() {
    [659.25, 783.99, 1046.5].forEach((freq, index) => {
      this.tone(freq, { dur: 0.34, gain: 0.3, delay: index * 0.05 });
    });
    this.tone(1318.5, { dur: 0.42, gain: 0.22, type: 'triangle', delay: 0.16 });
  }
}
