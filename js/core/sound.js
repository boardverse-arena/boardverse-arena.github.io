/**
 * Web Audio API sound synthesizer with game-specific effects and persistent mute toggle.
 */
class SoundManager {
  constructor() {
    this.enabled = localStorage.getItem('bv_sound') !== 'off';
    this.ctx = null;
  }

  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem('bv_sound', this.enabled ? 'on' : 'off');
    if (this.enabled) this.play('tap');
    return this.enabled;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(kind = 'tap') {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    try {
      switch (kind) {
        case 'dice':
          for (let i = 0; i < 6; i++) {
            this._tone(ctx, now + i * 0.055, 220 + (i % 3) * 90, 0.04, 'triangle', 0.07);
          }
          break;
        case 'card':
          this._tone(ctx, now, 520, 0.05, 'sine', 0.05, 260);
          break;
        case 'chips':
          this._tone(ctx, now, 1320, 0.05, 'sine', 0.05);
          this._tone(ctx, now + 0.04, 1760, 0.06, 'sine', 0.045);
          break;
        case 'chess':
          this._tone(ctx, now, 190, 0.08, 'triangle', 0.09, 85);
          break;
        case 'capture':
          this._tone(ctx, now, 340, 0.09, 'sawtooth', 0.06, 120);
          break;
        case 'check':
          this._tone(ctx, now, 880, 0.1, 'sine', 0.06);
          this._tone(ctx, now + 0.08, 660, 0.12, 'sine', 0.05);
          break;
        case 'win':
          this._tone(ctx, now, 523.25, 0.12, 'triangle', 0.07);
          this._tone(ctx, now + 0.1, 659.25, 0.12, 'triangle', 0.07);
          this._tone(ctx, now + 0.2, 783.99, 0.22, 'triangle', 0.08);
          break;
        default:
          this._tone(ctx, now, 440, 0.06, 'sine', 0.05);
      }
    } catch {}
  }

  _tone(ctx, start, freq, dur, type, vol, endFreq = null) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur);
  }
}

export const sound = new SoundManager();
