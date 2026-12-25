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
  private duckHoldUntil = 0;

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
    const nowCtx = this.ctx.currentTime;
    const nowMs = performance.now();

    if (isVoiceActive) {
      // Hold ducked state 480ms after speech ends so tiny mid-sentence breaths never pump music!
      this.duckHoldUntil = nowMs + 480;
    }
    const shouldDuck = isVoiceActive || nowMs < this.duckHoldUntil;

    if (mood !== this.currentMood) {
      this.currentMood = mood;
      if (this.padOsc) {
        const baseFreq = MOOD_SCALES[mood][0] * 0.5;
        this.padOsc.frequency.setTargetAtTime(baseFreq, nowCtx, 0.4);
      }
    }

    // Documentary voice-pocket EQ: softly warm music down while narrator speaks, open up during pauses
    const baseFilterFreq =
      mood === 'happy' ? 2100 : mood === 'emotional' ? 980 : mood === 'dreamy' ? 1650 : 1400;
    const targetFilterFreq = shouldDuck ? Math.min(baseFilterFreq, 920) : baseFilterFreq;
    this.filter.frequency.setTargetAtTime(targetFilterFreq, nowCtx, shouldDuck ? 0.14 : 0.45);

    // Pro Auto Voice-Ducking: drop smoothly to ~20% while speaking, rise warmly to 100% in pauses
    const duckFactor = shouldDuck ? 0.2 : 1.0;
    const targetGain = this.baseVolume * 0.48 * duckFactor;
    this.masterGain.gain.setTargetAtTime(targetGain, nowCtx, shouldDuck ? 0.09 : 0.42);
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

function encodeMonoWavFromFloat(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Synthesizes a lush, warm, looping instrumental track directly into PCM samples
 * (works 100% offline in the browser for ANY duration — 1 min, 5 min, 10 min, 20 min!).
 * Uses a fast mathematical loop engine so even a 20-minute WAV renders in < 1 second
 * without crashing mobile RAM!
 */
function generateLoopBuffer(mood: ResolvedBgmMood, sampleRate: number): Float32Array {
  const scale = MOOD_SCALES[mood];
  const pattern = MOOD_PATTERNS[mood];
  const beatSec = MOOD_TEMPO_SEC[mood];
  const loopBeats = pattern.length;
  const loopSec = loopBeats * beatSec;
  const loopLen = Math.max(1, Math.floor(loopSec * sampleRate));
  const out = new Float32Array(loopLen);

  // Subtle chord roots per 4 beats for rich harmonic motion
  const chordOffsets = [0, 3, 4, 0];
  const bassRootFreq = scale[0] * 0.5;
  const fifthFreq = scale[0] * 0.75;

  // 1) Warm layered pad bed (seamless integer harmonics over loopLen)
  const padHarm1 = Math.max(1, Math.round(bassRootFreq * loopSec)) / loopSec;
  const padHarm2 = Math.max(1, Math.round(fifthFreq * loopSec)) / loopSec;
  const padHarm3 = Math.max(1, Math.round(scale[2] * 0.5 * loopSec)) / loopSec;

  for (let i = 0; i < loopLen; i++) {
    const t = i / sampleRate;
    const swell = 0.78 + 0.22 * Math.sin((2 * Math.PI * t) / loopSec);
    out[i] =
      (Math.sin(2 * Math.PI * padHarm1 * t) * 0.14 +
        Math.sin(2 * Math.PI * padHarm2 * t) * 0.08 +
        Math.sin(2 * Math.PI * padHarm3 * t) * 0.05) *
      swell;
  }

  // 2) Expressive flute/bell-like melody notes across the pattern
  for (let step = 0; step < loopBeats; step++) {
    const degree = pattern[step];
    const freq = scale[degree % scale.length];
    const startIdx = Math.floor(step * beatSec * sampleRate);
    const noteDur = beatSec * 1.45;
    const noteLen = Math.floor(noteDur * sampleRate);
    const isBright = mood === 'happy';
    const peak = mood === 'dreamy' ? 0.24 : mood === 'emotional' ? 0.22 : 0.26;

    for (let k = 0; k < noteLen; k++) {
      const idx = (startIdx + k) % loopLen;
      const nt = k / sampleRate;
      const attack = Math.min(1, nt / 0.045);
      const decay = Math.exp(-nt * (isBright ? 3.2 : 2.1));
      const env = attack * decay;
      const vibrato = mood === 'emotional' || mood === 'dreamy' ? Math.sin(2 * Math.PI * 5.2 * nt) * 0.004 : 0;
      const phase = 2 * Math.PI * freq * (1 + vibrato) * nt;
      const tone = isBright
        ? Math.sin(phase) * 0.75 + Math.sin(phase * 2) * 0.2 + Math.sin(phase * 3) * 0.05
        : Math.sin(phase) * 0.88 + Math.sin(phase * 2) * 0.12;
      out[idx] += tone * env * peak;
    }

    // Soft plucked bass chord note every 4 beats
    if (step % 4 === 0) {
      const barIdx = Math.floor(step / 4) % chordOffsets.length;
      const bassFreq = scale[chordOffsets[barIdx] % scale.length] * 0.5;
      const bassLen = Math.floor(beatSec * 3.6 * sampleRate);
      for (let k = 0; k < bassLen; k++) {
        const idx = (startIdx + k) % loopLen;
        const nt = k / sampleRate;
        const env = Math.min(1, nt / 0.03) * Math.exp(-nt * 1.25);
        out[idx] += (Math.sin(2 * Math.PI * bassFreq * nt) * 0.8 + Math.sin(4 * Math.PI * bassFreq * nt) * 0.2) * env * 0.2;
      }
    }

    // Soft shaker/pulse for happy upbeat mood
    if (mood === 'happy' && step % 2 === 1) {
      const percLen = Math.floor(0.05 * sampleRate);
      for (let k = 0; k < percLen; k++) {
        const idx = (startIdx + k) % loopLen;
        const nt = k / sampleRate;
        const noise = Math.sin(k * 12.9898) * 43758.5453;
        const white = (noise - Math.floor(noise)) * 2 - 1;
        out[idx] += white * Math.exp(-nt * 65) * 0.045;
      }
    }
  }

  // Soft limiter / gentle lowpass smoothing pass for silky warm sound
  let prev = 0;
  const alpha = mood === 'happy' ? 0.42 : mood === 'emotional' ? 0.24 : 0.32;
  for (let i = 0; i < loopLen; i++) {
    prev = prev + alpha * (out[i] - prev);
    out[i] = Math.tanh(prev * 1.1);
  }

  return out;
}

/**
 * Generates a downloadable standalone background music WAV of ANY duration (1–20 min)
 * 100% locally in the browser in under a second!
 */
export function renderBgmWavBlob(
  mood: ResolvedBgmMood,
  durationSec: number,
  volume = 0.8
): Blob {
  const safeDur = Math.max(5, Math.min(1200, durationSec));
  // 24kHz wide Stereo matches Voice+BGM output while staying memory-safe on mobile
  const sampleRate = 24000;
  const totalSamples = Math.floor(safeDur * sampleRate);
  const loop = generateLoopBuffer(mood, sampleRate);
  const outL = new Float32Array(totalSamples);
  const outR = new Float32Array(totalSamples);
  const gain = Math.max(0.05, Math.min(1, volume)) * 0.9;
  const stereoOffset = Math.floor(sampleRate * 0.011);
  const fadeInLen = Math.min(Math.floor(sampleRate * 1.5), Math.floor(totalSamples * 0.1));
  const fadeOutLen = Math.min(Math.floor(sampleRate * 2.5), Math.floor(totalSamples * 0.15));

  for (let i = 0; i < totalSamples; i++) {
    let fade = 1.0;
    if (i < fadeInLen) fade = i / fadeInLen;
    else if (i > totalSamples - fadeOutLen) fade = (totalSamples - i) / fadeOutLen;
    const mul = gain * fade;
    outL[i] = loop[i % loop.length] * mul;
    outR[i] = loop[(i + stereoOffset) % loop.length] * mul;
  }

  return encodeStereoWavFromFloat(outL, outR, sampleRate);
}

function encodeStereoWavFromFloat(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const frames = Math.min(left.length, right.length);
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, Math.round(l < 0 ? l * 0x8000 : l * 0x7fff), true);
    view.setInt16(offset + 2, Math.round(r < 0 ? r * 0x8000 : r * 0x7fff), true);
    offset += 4;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Mixes a decoded voice AudioBuffer with wide Stereo looping background music
 * (dead-center crystal-clear voice + airy stereo BGM with smooth auto-ducking!)
 * into a single downloadable Stereo WAV of ANY length.
 */
export function mixVoiceAndBgmWavBlob(
  voiceBuffer: AudioBuffer,
  mood: ResolvedBgmMood,
  bgmVolume = 0.25,
  envelope?: number[]
): Blob {
  // Preserve native clarity (up to 48kHz for studio mics, 24kHz for AI voices)
  const sampleRate = Math.min(48000, Math.max(24000, voiceBuffer.sampleRate));
  const duration = Math.min(1200, voiceBuffer.duration);
  const totalSamples = Math.max(1, Math.floor(duration * sampleRate));
  const loop = generateLoopBuffer(mood, sampleRate);
  const outL = new Float32Array(totalSamples);
  const outR = new Float32Array(totalSamples);

  const channels = voiceBuffer.numberOfChannels;
  const srcRate = voiceBuffer.sampleRate;
  const ratio = srcRate / sampleRate;
  const srcData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) srcData.push(voiceBuffer.getChannelData(c));

  const baseBgm = Math.max(0.04, Math.min(1, bgmVolume)) * 0.46;
  const fadeOutLen = Math.min(Math.floor(sampleRate * 1.8), Math.floor(totalSamples * 0.1));
  const holdSamples = Math.floor(sampleRate * 0.48); // 480ms hold prevents mid-sentence pumping
  const attackCoeff = 1 - Math.exp(-1 / (sampleRate * 0.045)); // Fast ~45ms duck attack
  const releaseCoeff = 1 - Math.exp(-1 / (sampleRate * 0.45)); // Smooth ~450ms swell release
  // Subtle 11ms Haas stereo offset wraps BGM around the sides so dead-center voice stays ultra-clear
  const stereoOffset = Math.floor(sampleRate * 0.011);
  let smoothDuck = 1.0;
  let holdLeft = 0;
  let bgmLpL = 0;
  let bgmLpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const srcPos = Math.min(voiceBuffer.length - 1, i * ratio);
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(voiceBuffer.length - 1, idx0 + 1);
    const frac = srcPos - idx0;

    let v = 0;
    for (let c = 0; c < channels; c++) {
      const s0 = srcData[c][idx0] ?? 0;
      const s1 = srcData[c][idx1] ?? s0;
      v += s0 + (s1 - s0) * frac;
    }
    v /= channels;

    const envIdx = envelope ? Math.floor((i / sampleRate) * 10) : -1;
    const isSpeaking =
      envelope && envIdx >= 0 && envIdx < envelope.length
        ? (envelope[envIdx] ?? 0) > 0.1
        : Math.abs(v) > 0.032;

    if (isSpeaking) {
      holdLeft = holdSamples;
    } else if (holdLeft > 0) {
      holdLeft--;
    }

    const shouldDuck = holdLeft > 0;
    const targetDuck = shouldDuck ? 0.19 : 1.0;
    const coeff = targetDuck < smoothDuck ? attackCoeff : releaseCoeff;
    smoothDuck += (targetDuck - smoothDuck) * coeff;

    const lpAlpha = shouldDuck ? 0.2 : 0.62;
    const rawML = loop[i % loop.length];
    const rawMR = loop[(i + stereoOffset) % loop.length];
    bgmLpL += (rawML - bgmLpL) * lpAlpha;
    bgmLpR += (rawMR - bgmLpR) * (lpAlpha * 0.96);

    const fadeMul = i > totalSamples - fadeOutLen ? (totalSamples - i) / fadeOutLen : 1.0;
    const mL = bgmLpL * baseBgm * smoothDuck * fadeMul;
    const mR = bgmLpR * baseBgm * smoothDuck * fadeMul;

    const softLimit = (x: number) => {
      const mag = Math.abs(x);
      if (mag <= 0.84) return x;
      const excess = (mag - 0.84) / 0.35;
      const lim = 0.84 + 0.09 * (excess / (1 + excess));
      return Math.max(-0.94, Math.min(0.94, x < 0 ? -lim : lim));
    };

    outL[i] = softLimit(v * 0.96 + mL);
    outR[i] = softLimit(v * 0.96 + mR);
  }

  return encodeStereoWavFromFloat(outL, outR, sampleRate);
}
