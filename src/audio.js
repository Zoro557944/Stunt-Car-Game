// Son moteur synthétisé (Web Audio) + crissement de pneus + vent.
export class CarAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.5;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);

    // Moteur : 2 oscillateurs + filtre
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 1200;
    this.engFilter.Q.value = 2;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0.0;
    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    this.osc3 = ctx.createOscillator();
    this.osc3.type = 'sawtooth';
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    const g3 = ctx.createGain();
    g3.gain.value = 0.25;
    this.osc1.connect(this.engFilter);
    this.osc2.connect(g2).connect(this.engFilter);
    this.osc3.connect(g3).connect(this.engFilter);
    this.engFilter.connect(this.engGain).connect(this.master);
    this.osc1.start();
    this.osc2.start();
    this.osc3.start();

    // Bruit (pneus + vent)
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const mkNoise = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      return g;
    };
    this.skidGain = mkNoise('bandpass', 1800, 6);
    this.windGain = mkNoise('lowpass', 500, 0.5);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  update(car, skidding, airborne) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = car.rpm;
    const f = 28 + (rpm / 8500) * 190;
    this.osc1.frequency.setTargetAtTime(f, t, 0.03);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    this.osc3.frequency.setTargetAtTime(f * 1.01 * 2, t, 0.03);
    this.engFilter.frequency.setTargetAtTime(500 + (car.throttle ? 2200 : 700) * (rpm / 8500), t, 0.05);
    this.engGain.gain.setTargetAtTime((car.throttle ? 0.22 : 0.12) + (car.nitroActive ? 0.06 : 0), t, 0.05);
    this.skidGain.gain.setTargetAtTime(skidding ? 0.25 : 0, t, 0.05);
    const sp = Math.abs(car.speed);
    this.windGain.gain.setTargetAtTime(Math.min(0.35, sp / 300) + (airborne ? 0.08 : 0), t, 0.1);
  }

  mute(m) {
    if (!this.ctx) return;
    this.master.gain.value = m ? 0 : this.volume;
  }
}
