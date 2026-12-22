import { ResolvedBgmMood } from '../types';

// Musical frequencies (Hz) for warm, pleasant Bengali-storyteller moods
const MOOD_SCALES: Record<ResolvedBgmMood, number[]> = {
  peaceful: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33], // C major pentatonic
  happy: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25], // D major bright
  emotional: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25], // A minor tender
  dreamy: [246.94, 293.66, 369.99, 440.0, 493.88, 587.33, 739.99], // B minor / D maj7 ethereal
};

const MOOD_PATTERNS: Record<ResolvedBgmMood, number[]> = {
  peaceful: [0, 2, 3, 4, 3, 2, 5, 3, 1, 2, 4, 2, 0, 3, 2, 1],
  happy: [0, 2, 4, 5, 4, 6, 5, 3, 2, 4, 5, 4, 3, 5, 4, 2],
  emotional: [0, 1, 2, 4, 3, 2, 1, 0, 0, 2, 5, 4, 2, 3, 1, 0],
  dreamy: [0, 4, 2, 5, 3, 6, 4, 2, 1, 4, 3, 6, 5, 3, 2, 1],
};

const MOOD_TEMPO_SEC: Record<ResolvedBgmMood, number> = {
  peaceful: 0.62,
  happy: 0.42,
  emotional: 0.85,
  dreamy: 0.78,
};

/**
 * 100% browser-native procedural Web Audio background music synthesizer.
 * Zero external MP3 assets, zero API calls, supports real-time mood switching
 * and smooth automatic voice-ducking!
 */
export class ProceduralBgmEngine {
  private ctx: AudioContext;
  private masterGain: GainNode;
  private filter: BiquadFilterNode;
  private timerId: number | null = null;
  private step = 0;
  private currentMood: ResolvedBgmMood = 'peaceful';
  private baseVolume = 0.25;
  private isRunning = false;
  private padOsc: OscillatorNode | null = null;
  private padGain: GainNode | null = null;

  constructor(ctx: AudioContext, destination: AudioNode, initialVolume = 0.25) {
    this.ctx = ctx;
    this.baseVolume = Math.max(0, Math.min(1, initialVolume));

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1400;
    this.filter.Q.value = 0.8;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0001;

    this.filter.connect(this.masterGain);
    this.masterGain.connect(destination);
  }

  public start(mood: ResolvedBgmMood, volume: number) {
    this.currentMood = mood;
    this.baseVolume = Math.max(0, Math.min(1, volume));
    if (this.isRunning) return;
    this.isRunning = true;
    this.step = 0;

    // Gentle warm ambient drone pad
    try {
      const padOsc = this.ctx.createOscillator();
      const padGain = this.ctx.createGain();
      padOsc.type = 'sine';
      padOsc.frequency.value = MOOD_SCALES[mood][0] * 0.5;
      padGain.gain.value = 0.08;
      padOsc.connect(padGain);
      padGain.connect(this.filter);
      padOsc.start();
      this.padOsc = padOsc;
      this.padGain = padGain;
    } catch {
      // Non-fatal
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.baseVolume * 0.45, now, 0.25);

    this.scheduleNext();
  }

  public update(mood: ResolvedBgmMood, isVoiceActive: boolean, volume: number) {
    this.baseVolume = Math.max(0, Math.min(1, volume));
    if (mood !== this.currentMood) {
      this.currentMood = mood;
      if (this.padOsc) {
        const baseFreq = MOOD_SCALES[mood][0] * 0.5;
        this.padOsc.frequency.setTargetAtTime(baseFreq, this.ctx.currentTime, 0.4);
      }
      this.filter.frequency.setTargetAtTime(
        mood === 'happy' ? 2100 : mood === 'emotional' ? 950 : mood === 'dreamy' ? 1600 : 1350,
        this.ctx.currentTime,
        0.35
      );
    }

    // Auto Voice-Ducking: drop smoothly to ~32% while narrator is speaking
    const duckFactor = isVoiceActive ? 0.32 : 1.0;
    const targetGain = this.baseVolume * 0.45 * duckFactor;
    this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, isVoiceActive ? 0.12 : 0.35);
  }

  private scheduleNext() {
    if (!this.isRunning) return;
    const mood = this.currentMood;
    const scale = MOOD_SCALES[mood];
    const pattern = MOOD_PATTERNS[mood];
    const noteDur = MOOD_TEMPO_SEC[mood];

    const degree = pattern[this.step % pattern.length];
    const freq = scale[degree % scale.length];

    this.playSoftNote(freq, noteDur * 1.4, mood === 'dreamy' ? 0.22 : 0.28, mood === 'happy' ? 'triangle' : 'sine');

    // Add gentle soft harmony fifth every 4 steps
    if (this.step % 4 === 0) {
      this.playSoftNote(scale[0] * 0.5, noteDur * 3.2, 0.2, 'triangle');
    }

    this.step++;
    this.timerId = window.setTimeout(() => this.scheduleNext(), Math.round(noteDur * 1000));
  }

  private playSoftNote(
    freq: number,
    duration: number,
    peakGain: number,
    oscType: OscillatorType
  ) {
    if (!this.isRunning || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(env);
      env.connect(this.filter);

      osc.start(now);
      osc.stop(now + duration + 0.04);
    } catch {
      // Ignore stopped context
    }
  }

  public playTransitionChime(mood: ResolvedBgmMood) {
    if (!this.isRunning || this.ctx.state !== 'running') return;
    const scale = MOOD_SCALES[mood];
    const peak = Math.min(0.11, this.baseVolume * 0.24);
    if (peak <= 0.005) return;
    this.playSoftNote(scale[4], 0.55, peak, 'sine');
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(scale[6] * 2, now + 0.04);
      env.gain.setValueAtTime(0.0001, now + 0.04);
      env.gain.linearRampToValueAtTime(peak * 0.45, now + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(env);
      env.connect(this.filter);
      osc.start(now + 0.04);
      osc.stop(now + 0.58);
    } catch {
      // Ignore stopped context
    }
  }

  public stop() {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    try {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.padOsc) {
        this.padOsc.stop(now + 0.12);
        this.padOsc.disconnect();
        this.padOsc = null;
      }
      this.padGain?.disconnect();
      this.padGain = null;
      this.filter.disconnect();
      this.masterGain.disconnect();
    } catch {
      // Already closed
    }
  }
}
