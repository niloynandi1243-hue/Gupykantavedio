import { SfxId } from '../types';

/**
 * 100% browser-native procedural Web Audio Sound Effects (SFX) engine.
 * Synthesizes gentle, cinema-style rain, thunder rumble, heartbeat lub-dub,
 * celebration sparkle/pop, reveal chime, science lab blip, and dreamy flashback shimmer
 * with zero external audio files!
 */
export class ProceduralSfxEngine {
  private ctx: AudioContext;
  private outGain: GainNode;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private lastSfxKey = '';
  private lastHeartbeatAt = 0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.outGain = ctx.createGain();
    this.outGain.gain.value = 0.55;
    this.outGain.connect(destination);
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public setRainActive(active: boolean) {
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (active) {
      if (!this.rainNode) {
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = this.createNoiseBuffer(2.5);
          src.loop = true;

          const filter = this.ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 1150;
          filter.Q.value = 0.7;

          const gain = this.ctx.createGain();
          gain.gain.value = 0.0001;

          src.connect(filter);
          filter.connect(gain);
          gain.connect(this.outGain);
          src.start(now);

          this.rainNode = src;
          this.rainGain = gain;
        } catch {
          return;
        }
      }
      this.rainGain?.gain.setTargetAtTime(0.085, now, 0.4);
    } else if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(0.0001, now, 0.35);
    }
  }

  public triggerForScene(lineKey: string, sfx: SfxId | undefined, isVoiceActive: boolean) {
    const mode = sfx ?? 'none';
    this.setRainActive(mode === 'rain' || mode === 'thunder');

    if (mode === 'heartbeat' && this.ctx.state === 'running') {
      const nowMs = performance.now();
      if (nowMs - this.lastHeartbeatAt > 950) {
        this.lastHeartbeatAt = nowMs;
        this.playHeartbeat(isVoiceActive ? 0.14 : 0.24);
      }
      return;
    }

    const token = `${lineKey}:${mode}`;
    if (token === this.lastSfxKey) return;
    this.lastSfxKey = token;

    if (this.ctx.state !== 'running') return;
    const volMult = isVoiceActive ? 0.6 : 1.0;

    switch (mode) {
      case 'thunder':
        this.playThunder(0.2 * volMult);
        break;
      case 'celebration':
        this.playCelebration(0.18 * volMult);
        break;
      case 'reveal':
        this.playReveal(0.18 * volMult);
        break;
      case 'science_blip':
        this.playScienceBlip(0.14 * volMult);
        break;
      case 'flashback':
        this.playFlashbackShimmer(0.16 * volMult);
        break;
      default:
        break;
    }
  }

  private playHeartbeat(peak: number) {
    try {
      const now = this.ctx.currentTime;
      const thump = (delay: number, freq: number, gainVal: number) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(36, now + delay + 0.14);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(gainVal, now + delay + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.18);
        osc.connect(g);
        g.connect(this.outGain);
        osc.start(now + delay);
        osc.stop(now + delay + 0.2);
      };
      thump(0, 74, peak);
      thump(0.22, 62, peak * 0.72);
    } catch {
      // Ignore
    }
  }

  private playThunder(peak: number) {
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(1.8);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, now);
      lp.frequency.exponentialRampToValueAtTime(65, now + 1.5);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.outGain);
      src.start(now);
      src.stop(now + 1.75);
    } catch {
      // Ignore
    }
  }

  private playCelebration(peak: number) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      try {
        const now = this.ctx.currentTime + i * 0.065;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
        osc.connect(g);
        g.connect(this.outGain);
        osc.start(now);
        osc.stop(now + 0.4);
      } catch {
        // Ignore
      }
    });
  }

  private playReveal(peak: number) {
    const notes = [392.0, 587.33, 880.0];
    notes.forEach((freq, i) => {
      try {
        const now = this.ctx.currentTime + i * 0.08;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
        osc.connect(g);
        g.connect(this.outGain);
        osc.start(now);
        osc.stop(now + 0.76);
      } catch {
        // Ignore
      }
    });
  }

  private playScienceBlip(peak: number) {
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(g);
      g.connect(this.outGain);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore
    }
  }

  private playFlashbackShimmer(peak: number) {
    [740, 880, 1174.66].forEach((freq, i) => {
      try {
        const now = this.ctx.currentTime + i * 0.05;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.9);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak * 0.65, now + 0.09);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
        osc.connect(g);
        g.connect(this.outGain);
        osc.start(now);
        osc.stop(now + 1.0);
      } catch {
        // Ignore
      }
    });
  }

  public stop() {
    try {
      if (this.rainNode) {
        this.rainNode.stop();
        this.rainNode.disconnect();
        this.rainNode = null;
      }
      this.rainGain?.disconnect();
      this.rainGain = null;
      this.outGain.disconnect();
    } catch {
      // Already closed
    }
  }
}
