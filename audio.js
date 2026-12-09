/**
 * audio.js — Synthèse audio 100 % procédurale via Web Audio API
 * Compatible Safari iOS (déblocage propre au premier toucher).
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.pinkNoiseBuffer = null;
    this.unlocked = false;
    this.loops = null;
    this._crackleTimer = 0;
  }

  unlock() {
    if (this.unlocked && this.ctx && this.ctx.state === 'running') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.65;
      this.master.connect(this.ctx.destination);

      this.noiseBuffer = this._createNoiseBuffer(2.0, false);
      this.pinkNoiseBuffer = this._createNoiseBuffer(2.5, true);
      this._initContinuousLoops();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Buffer silencieux pour débloquer Safari iOS de manière fiable
    try {
      const silent = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
      this.unlocked = true;
    } catch {
      // Ignore si bloqué
    }
  }

  _createNoiseBuffer(seconds, pink) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (!pink) {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  _initContinuousLoops() {
    const ctx = this.ctx;

    // 1. Bourdonnement léger des néons (100 Hz)
    const neonOsc = ctx.createOscillator();
    neonOsc.type = 'sawtooth';
    neonOsc.frequency.value = 100;
    const neonFilter = ctx.createBiquadFilter();
    neonFilter.type = 'lowpass';
    neonFilter.frequency.value = 260;
    const neonGain = ctx.createGain();
    neonGain.gain.value = 0;
    neonOsc.connect(neonFilter).connect(neonGain).connect(this.master);
    neonOsc.start();

    // 2. Crépitement d'huile de friteuse
    const fryerSrc = ctx.createBufferSource();
    fryerSrc.buffer = this.pinkNoiseBuffer;
    fryerSrc.loop = true;
    const fryerFilter = ctx.createBiquadFilter();
    fryerFilter.type = 'bandpass';
    fryerFilter.frequency.value = 1850;
    fryerFilter.Q.value = 0.8;
    const fryerGain = ctx.createGain();
    fryerGain.gain.value = 0;
    fryerSrc.connect(fryerFilter).connect(fryerGain).connect(this.master);
    fryerSrc.start();

    // 3. Grésillement de plancha
    const planchaSrc = ctx.createBufferSource();
    planchaSrc.buffer = this.noiseBuffer;
    planchaSrc.loop = true;
    const planchaFilter = ctx.createBiquadFilter();
    planchaFilter.type = 'highpass';
    planchaFilter.frequency.value = 2400;
    const planchaGain = ctx.createGain();
    planchaGain.gain.value = 0;
    planchaSrc.connect(planchaFilter).connect(planchaGain).connect(this.master);
    planchaSrc.start();

    // 4. Grésillement presse panini
    const paniniSrc = ctx.createBufferSource();
    paniniSrc.buffer = this.noiseBuffer;
    paniniSrc.loop = true;
    const paniniFilter = ctx.createBiquadFilter();
    paniniFilter.type = 'bandpass';
    paniniFilter.frequency.value = 3100;
    paniniFilter.Q.value = 1.2;
    const paniniGain = ctx.createGain();
    paniniGain.gain.value = 0;
    paniniSrc.connect(paniniFilter).connect(paniniGain).connect(this.master);
    paniniSrc.start();

    // 5. Ronflement électrique de surcharge disjoncteur
    const buzzOsc = ctx.createOscillator();
    buzzOsc.type = 'square';
    buzzOsc.frequency.value = 50;
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 180;
    buzzFilter.Q.value = 2.0;
    const buzzGain = ctx.createGain();
    buzzGain.gain.value = 0;
    buzzOsc.connect(buzzFilter).connect(buzzGain).connect(this.master);
    buzzOsc.start();

    this.loops = {
      neonGain,
      fryerGain,
      fryerFilter,
      planchaGain,
      paniniGain,
      buzzGain,
    };
  }

  updateLoops(dt, state) {
    if (!this.ctx || !this.loops || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const smooth = 0.08;

    const neonTarget = state.neonOn ? 0.012 : 0;
    this.loops.neonGain.gain.setTargetAtTime(neonTarget, now, smooth);

    const fryerTarget = state.fryerActive ? (state.fryerFrying ? 0.14 : 0.032) : 0;
    this.loops.fryerGain.gain.setTargetAtTime(fryerTarget, now, smooth);
    this.loops.fryerFilter.frequency.setTargetAtTime(
      state.fryerFrying ? 2300 : 1400,
      now,
      0.12
    );

    const planchaTarget = state.planchaSizzle > 0 ? Math.min(0.11, 0.045 + state.planchaSizzle * 0.022) : 0;
    this.loops.planchaGain.gain.setTargetAtTime(planchaTarget, now, smooth);

    const paniniTarget = state.paniniSizzle ? 0.075 : 0;
    this.loops.paniniGain.gain.setTargetAtTime(paniniTarget, now, smooth);

    const buzzTarget = state.overloadWarning ? 0.065 : 0;
    this.loops.buzzGain.gain.setTargetAtTime(buzzTarget, now, 0.05);

    // Petits crépitements aléatoires d'huile chaude
    if (state.fryerFrying || state.planchaSizzle > 0) {
      this._crackleTimer -= dt;
      if (this._crackleTimer <= 0) {
        this._crackleTimer = 0.06 + Math.random() * 0.14;
        this._playOilPop(state.fryerFrying ? 0.07 : 0.04);
      }
    }
  }

  _playOilPop(volume) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + Math.random() * 2800;
    filter.Q.value = 4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 1.5, 0.03);
  }

  playSwitchClick(isOn = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOn ? 1100 : 760, now);
    osc.frequency.exponentialRampToValueAtTime(isOn ? 240 : 170, now + 0.032);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isOn ? 2600 : 1900;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    noise.connect(bp).connect(nGain).connect(this.master);
    noise.start(now, 0, 0.025);
  }

  playKnobClick(step = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 + step * 110, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.035);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playBreakerTrip() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Gros CLAC mécanique du disjoncteur
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.17);

    // Impact sec
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.38, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(lp).connect(nGain).connect(this.master);
    noise.start(now, 0, 0.07);
  }

  playBreakerReset() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSwitchClick(true);

    // Claquement lourd + amorçage ballast néon
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now + 0.02);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.master);
    osc.start(now + 0.02);
    osc.stop(now + 0.2);
  }

  playServiceBell() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [2093, 4186, 5680, 7420];
    const amps = [0.22, 0.13, 0.08, 0.04];

    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(amps[idx], now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + (1.1 - idx * 0.2));
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 1.15);
    });
  }

  playRegisterBeep() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, now);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 4200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.setValueAtTime(0.12, now + 0.065);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(filter).connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playPrinterFeed() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Bruit moteur thermique pas-à-pas + découpe papier
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(360 + (i % 2) * 70, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.06);
    }

    const tearTime = now + 0.42;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2800;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.14, tearTime);
    nGain.gain.exponentialRampToValueAtTime(0.001, tearTime + 0.11);
    noise.connect(hp).connect(nGain).connect(this.master);
    noise.start(tearTime, 0.2, 0.12);
  }

  playCashChing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Ouverture tiroir mécanique
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 850;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(bp).connect(nGain).connect(this.master);
    noise.start(now, 0, 0.13);

    // Double tintement caisse
    const notes = [
      { t: 0.04, f: 1760 },
      { t: 0.11, f: 2637 },
      { t: 0.16, f: 3520 },
    ];
    notes.forEach(({ t, f }) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now + t);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + t + 0.45);
      osc.connect(gain).connect(this.master);
      osc.start(now + t);
      osc.stop(now + t + 0.48);
    });
  }

  playPaniniDing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [1568, 3136, 4698];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.35 - idx * 0.25);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 1.4);
    });
  }

  playPaniniHiss() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    noise.connect(bp).connect(gain).connect(this.master);
    noise.start(now, 0, 0.4);
  }

  playFryerSplash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(2800, now + 0.24);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    noise.connect(bp).connect(gain).connect(this.master);
    noise.start(now, 0, 0.36);
  }

  playChop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260 - i * 15, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.055);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.065);

      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.14, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      noise.connect(bp).connect(nGain).connect(this.master);
      noise.start(t, Math.random(), 0.035);
    }
  }

  playSauceSquirt() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(750, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(bp).connect(gain).connect(this.master);
    noise.start(now, 0, 0.2);
  }

  playScoop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(bp).connect(gain).connect(this.master);
    noise.start(now, 0, 0.18);
  }

  playFold() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.linearRampToValueAtTime(900, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(bp).connect(gain).connect(this.master);
    noise.start(now, 0, 0.2);
  }

  playPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(490, now + 0.055);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playPlace() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.06);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playTrash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playOrderFail() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [320, 240].forEach((f, idx) => {
      const t = now + idx * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 800;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(lp).connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }
}
