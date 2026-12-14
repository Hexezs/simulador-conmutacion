/**
 * Synthesized minimalist sound engine using Web Audio API.
 * Zero external audio files — works offline and directly on GitHub Pages.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.masterGain = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.48;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.48 : 0, this.ctx.currentTime, 0.02);
    }
  }

  _tone({ freq = 440, endFreq = null, duration = 0.14, type = 'sine', gain = 0.5, delay = 0 }) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this._tone({ freq: 620, endFreq: 520, duration: 0.045, type: 'triangle', gain: 0.25 });
  }

  playSetup() {
    // Soft ascending fifth for circuit / virtual circuit establishment
    this._tone({ freq: 392, duration: 0.16, type: 'sine', gain: 0.35, delay: 0 });
    this._tone({ freq: 587.33, duration: 0.22, type: 'sine', gain: 0.38, delay: 0.09 });
  }

  playTeardown() {
    // Gentle descending cadence for circuit release
    this._tone({ freq: 523.25, duration: 0.16, type: 'sine', gain: 0.32, delay: 0 });
    this._tone({ freq: 349.23, duration: 0.24, type: 'sine', gain: 0.28, delay: 0.1 });
  }

  playDataPulse() {
    this._tone({ freq: 440, endFreq: 494, duration: 0.09, type: 'sine', gain: 0.18 });
  }

  playStore() {
    // Soft wooden pop when buffering full frame/packet in a node
    this._tone({ freq: 310, endFreq: 250, duration: 0.11, type: 'triangle', gain: 0.42 });
  }

  playForward() {
    // Bright subtle chime when forwarding to next hop
    this._tone({ freq: 540, endFreq: 660, duration: 0.1, type: 'sine', gain: 0.32 });
  }

  playAck() {
    // Crisp high ping for X.25 hop-by-hop ACK
    this._tone({ freq: 880, duration: 0.075, type: 'sine', gain: 0.28, delay: 0 });
    this._tone({ freq: 1174.66, duration: 0.09, type: 'sine', gain: 0.22, delay: 0.05 });
  }

  playError() {
    // Muted double low tone for corruption / frame drop
    this._tone({ freq: 195, endFreq: 145, duration: 0.16, type: 'sawtooth', gain: 0.22, delay: 0 });
    this._tone({ freq: 155, endFreq: 115, duration: 0.2, type: 'triangle', gain: 0.28, delay: 0.12 });
  }

  playCell(index = 0) {
    // Clean, light rhythmic pluck for 53-byte fixed ATM cells
    const scale = [587.33, 659.25, 783.99, 880];
    const freq = scale[index % scale.length];
    this._tone({ freq, endFreq: freq * 1.03, duration: 0.055, type: 'sine', gain: 0.2 });
  }

  playComplete() {
    // Pleasant major triad resolution
    this._tone({ freq: 523.25, duration: 0.18, type: 'sine', gain: 0.3, delay: 0 });
    this._tone({ freq: 659.25, duration: 0.2, type: 'sine', gain: 0.3, delay: 0.08 });
    this._tone({ freq: 783.99, duration: 0.32, type: 'sine', gain: 0.34, delay: 0.16 });
  }

  playPowerOff() {
    // Clean, gentle mechanical/electronic switch-off (idle node)
    this._tone({ freq: 420, endFreq: 220, duration: 0.14, type: 'triangle', gain: 0.32, delay: 0 });
    this._tone({ freq: 220, endFreq: 140, duration: 0.12, type: 'sine', gain: 0.22, delay: 0.06 });
  }

  playPowerOn() {
    // Crisp, gentle power-up chime
    this._tone({ freq: 280, endFreq: 480, duration: 0.12, type: 'triangle', gain: 0.28, delay: 0 });
    this._tone({ freq: 587.33, duration: 0.14, type: 'sine', gain: 0.26, delay: 0.07 });
  }

  playNodeCrash() {
    // Dramatic but clean power-down failure + alert when turning off an active node
    this._tone({ freq: 340, endFreq: 72, duration: 0.38, type: 'sawtooth', gain: 0.34, delay: 0 });
    this._tone({ freq: 210, endFreq: 85, duration: 0.32, type: 'square', gain: 0.18, delay: 0.05 });
    this._tone({ freq: 165, endFreq: 110, duration: 0.22, type: 'triangle', gain: 0.36, delay: 0.24 });
  }

  // --- RTPC Real Telephone Tones (ITU-T / Dual-Tone) ---
  playDialTone() {
    // 350 Hz + 440 Hz soft line dial tone
    this._tone({ freq: 350, duration: 0.44, type: 'sine', gain: 0.22, delay: 0 });
    this._tone({ freq: 440, duration: 0.44, type: 'sine', gain: 0.22, delay: 0 });
  }

  playDTMFSequence() {
    // Authentic dual-tone DTMF digits: 1, 5, 8, 0
    const digits = [
      [697, 1209],
      [770, 1336],
      [852, 1336],
      [941, 1336],
    ];
    digits.forEach(([f1, f2], i) => {
      const d = i * 0.11;
      this._tone({ freq: f1, duration: 0.075, type: 'sine', gain: 0.2, delay: d });
      this._tone({ freq: f2, duration: 0.075, type: 'sine', gain: 0.2, delay: d });
    });
  }

  playRingback() {
    // 440 Hz + 480 Hz soft telephone ringing tone (two brief rings)
    [0, 0.42].forEach((offset) => {
      this._tone({ freq: 440, duration: 0.28, type: 'sine', gain: 0.22, delay: offset });
      this._tone({ freq: 480, duration: 0.28, type: 'sine', gain: 0.22, delay: offset });
    });
  }

  playBusyTone() {
    // 480 Hz + 620 Hz repeating busy/congestion signal
    [0, 0.28, 0.56].forEach((offset) => {
      this._tone({ freq: 480, duration: 0.17, type: 'sine', gain: 0.24, delay: offset });
      this._tone({ freq: 620, duration: 0.17, type: 'sine', gain: 0.24, delay: offset });
    });
  }

  playVoicePulse(isReturn = false) {
    // Warm alternating harmonic pulses for bidirectional A <-> B voice
    this._tone({
      freq: isReturn ? 523.25 : 440,
      endFreq: isReturn ? 587.33 : 493.88,
      duration: 0.085,
      type: 'sine',
      gain: 0.16,
    });
  }

  playHangup() {
    // Crisp hook click + gentle release cadence
    this._tone({ freq: 520, endFreq: 260, duration: 0.07, type: 'triangle', gain: 0.26, delay: 0 });
    this._tone({ freq: 392, duration: 0.18, type: 'sine', gain: 0.22, delay: 0.08 });
    this._tone({ freq: 293.66, duration: 0.24, type: 'sine', gain: 0.2, delay: 0.18 });
  }
}
