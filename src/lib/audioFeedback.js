/**
 * Web Audio API synthesizer for blink alerts
 * Generates crisp, pleasant musical notifications without external audio assets.
 */

class AudioFeedback {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.keepAliveOsc = null;
    this.keepAliveGain = null;
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
  }

  /**
   * Keep AudioContext gently active at an inaudible gain so Chromium/mobile browsers
   * do not freeze background timers/workers when the window is minimized or switched away.
   */
  startKeepAlive() {
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.keepAliveOsc) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.00001, this.ctx.currentTime);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.keepAliveOsc = osc;
      this.keepAliveGain = gain;
    } catch {
      // Ignore autoplay restriction until first user gesture
    }
  }

  stopKeepAlive() {
    try {
      if (this.keepAliveOsc) {
        this.keepAliveOsc.stop();
        this.keepAliveOsc.disconnect();
        this.keepAliveOsc = null;
      }
      if (this.keepAliveGain) {
        this.keepAliveGain.disconnect();
        this.keepAliveGain = null;
      }
    } catch {
      // Ignore stop errors
    }
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
  }

  playBlinkChime() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      // Crisp 880Hz (A5) to 1174Hz (D6) pleasant confirmation chime
      const now = this.ctx.currentTime;
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // Audio autoplay policy fallback
    }
  }

  /**
   * Extended 2-phrase clinical warning chime (~2.25s, 6 sustained pulses)
   * when 1-minute blink count is below standard.
   */
  playAlertTone() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }

      const now = this.ctx.currentTime;
      const playPulse = (startOffset, freq, duration = 0.28, peakGain = 0.24) => {
        const osc = this.ctx.createOscillator();
        const harmonic = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        harmonic.type = 'sine';
        harmonic.frequency.setValueAtTime(freq * 2, now + startOffset);

        const harmonicGain = this.ctx.createGain();
        harmonicGain.gain.setValueAtTime(0.22, now + startOffset);

        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.025);
        gain.gain.setValueAtTime(peakGain * 0.85, now + startOffset + duration * 0.6);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

        osc.connect(gain);
        harmonic.connect(harmonicGain);
        harmonicGain.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + startOffset);
        harmonic.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
        harmonic.stop(now + startOffset + duration + 0.02);
      };

      // Phrase 1 (attention)
      playPulse(0.00, 783.99, 0.28, 0.23); // G5
      playPulse(0.30, 659.25, 0.28, 0.23); // E5
      playPulse(0.60, 783.99, 0.36, 0.25); // G5

      // Phrase 2 (sustained follow-up)
      playPulse(1.06, 783.99, 0.28, 0.23); // G5
      playPulse(1.36, 659.25, 0.28, 0.23); // E5
      playPulse(1.66, 523.25, 0.56, 0.26); // C5 (long tail)
    } catch {
      // Audio autoplay policy fallback
    }
  }

  /**
   * Manual audio test chime triggered from Settings
   */
  playTestSound() {
    const prev = this.enabled;
    this.enabled = true;
    this.playAlertTone();
    this.enabled = prev;
  }
}

export const audioFeedback = new AudioFeedback();
