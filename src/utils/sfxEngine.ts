import { SceneId, SfxId } from '../types';

const RAIN_SCENES = new Set<SceneId>(['rain_sad', 'monsoon_storm']);
const NIGHT_SCENES = new Set<SceneId>(['night_sky', 'campfire', 'lanterns']);
const NATURE_SCENES = new Set<SceneId>([
  'river',
  'paddy',
  'sunrise',
  'garden_flowers',
  'mountain_peak',
  'ocean_beach',
  'forest_birds',
  'village_hut',
  'flying_birds',
  'rainbow_meadow',
  'livestock_farm',
]);

/**
 * 100% browser-native procedural Web Audio Atmosphere & SFX engine.
 * Synthesizes gentle, copyright-free rain, night crickets, morning birds/breeze,
 * soft scene-change whoosh, thunder rumble, heartbeat lub-dub, celebration sparkle,
 * reveal chime, science lab blip, and dreamy flashback shimmer — zero external files!
 */
export class ProceduralSfxEngine {
  private ctx: AudioContext;
  private outGain: GainNode;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private breezeNode: AudioBufferSourceNode | null = null;
  private breezeGain: GainNode | null = null;
  private lastSfxKey = '';
  private lastSceneKey = '';
  private lastHeartbeatAt = 0;
  private lastAmbientChirpAt = 0;
  private lastCricketAt = 0;
  private volume = 0.55;

  constructor(ctx: AudioContext, destination: AudioNode, initialVolume = 0.55) {
    this.ctx = ctx;
    this.volume = Math.max(0, Math.min(1, initialVolume));
    this.outGain = ctx.createGain();
    this.outGain.gain.value = this.volume;
    this.outGain.connect(destination);
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx.state === 'running') {
      this.outGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.12);
    } else {
      this.outGain.gain.value = this.volume;
    }
  }

  private createNoiseBuffer(durationSec: number, softPink = false): AudioBuffer {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    if (!softPink) {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buffer;
    }
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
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
          src.buffer = this.createNoiseBuffer(3.0, true);
          src.loop = true;

          const filter = this.ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 1250;
          filter.Q.value = 0.6;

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
      this.rainGain?.gain.setTargetAtTime(0.11, now, 0.45);
    } else if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(0.0001, now, 0.4);
    }
  }

  public setBreezeActive(active: boolean) {
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (active) {
      if (!this.breezeNode) {
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = this.createNoiseBuffer(3.5, true);
          src.loop = true;

          const filter = this.ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 460;
          filter.Q.value = 0.7;

          const gain = this.ctx.createGain();
          gain.gain.value = 0.0001;

          src.connect(filter);
          filter.connect(gain);
          gain.connect(this.outGain);
          src.start(now);

          this.breezeNode = src;
          this.breezeGain = gain;
        } catch {
          return;
        }
      }
      this.breezeGain?.gain.setTargetAtTime(0.045, now, 0.7);
    } else if (this.breezeGain) {
      this.breezeGain.gain.setTargetAtTime(0.0001, now, 0.5);
    }
  }

  public silenceAtmosphere() {
    this.setRainActive(false);
    this.setBreezeActive(false);
  }

  public triggerForScene(
    lineKey: string,
    sfx: SfxId | undefined,
    isVoiceActive: boolean,
    sceneId?: SceneId
  ) {
    const mode = sfx ?? 'none';
    const wantRain =
      mode === 'rain' || mode === 'thunder' || (sceneId ? RAIN_SCENES.has(sceneId) : false);
    const wantNature = !wantRain && sceneId ? NATURE_SCENES.has(sceneId) : false;
    const wantNight = !wantRain && sceneId ? NIGHT_SCENES.has(sceneId) : false;

    this.setRainActive(wantRain);
    this.setBreezeActive(wantNature || wantNight);

    // Subtle transition whoosh on scene changes (gentle so voice always leads)
    if (this.lastSceneKey && this.lastSceneKey !== lineKey && this.ctx.state === 'running') {
      this.playSoftWhoosh(isVoiceActive ? 0.032 : 0.06);
    }
    this.lastSceneKey = lineKey;

    const nowMs = performance.now();
    // Delicate ambient birds for daylight nature scenes
    if (wantNature && !isVoiceActive && this.ctx.state === 'running' && nowMs - this.lastAmbientChirpAt > 3600) {
      this.lastAmbientChirpAt = nowMs;
      this.playBirdChirp(0.048);
    }
    // Delicate night cricket shimmer for night/lantern/campfire scenes
    if (wantNight && this.ctx.state === 'running' && nowMs - this.lastCricketAt > 2400) {
      this.lastCricketAt = nowMs;
      this.playCricketPulse(isVoiceActive ? 0.014 : 0.032);
    }

    if (mode === 'heartbeat' && this.ctx.state === 'running') {
      if (nowMs - this.lastHeartbeatAt > 950) {
        this.lastHeartbeatAt = nowMs;
        this.playHeartbeat(isVoiceActive ? 0.13 : 0.24);
      }
      return;
    }

    const token = `${lineKey}:${mode}`;
    if (token === this.lastSfxKey) return;
    this.lastSfxKey = token;

    if (this.ctx.state !== 'running') return;
    const volMult = isVoiceActive ? 0.58 : 1.0;

    switch (mode) {
      case 'thunder':
        this.playThunder(0.2 * volMult);
        break;
      case 'celebration':
        this.playCelebration(0.16 * volMult);
        break;
      case 'reveal':
        this.playReveal(0.17 * volMult);
        break;
      case 'science_blip':
        this.playScienceBlip(0.13 * volMult);
        break;
      case 'flashback':
        this.playFlashbackShimmer(0.15 * volMult);
        break;
      default:
        break;
    }
  }

  public playSoftWhoosh(peak = 0.05) {
    if (this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(0.45, true);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(280, now);
      bp.frequency.exponentialRampToValueAtTime(1450, now + 0.18);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.42);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.outGain);
      src.start(now);
      src.stop(now + 0.45);
    } catch {
      // Ignore
    }
  }

  private playBirdChirp(peak: number) {
    try {
      const baseFreq = 1950 + Math.random() * 550;
      const now = this.ctx.currentTime;
      [0, 0.14].forEach((delay, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * (idx === 0 ? 1 : 1.12), now + delay);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * (idx === 0 ? 1.24 : 0.94), now + delay + 0.09);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(peak, now + delay + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.11);
        osc.connect(g);
        g.connect(this.outGain);
        osc.start(now + delay);
        osc.stop(now + delay + 0.13);
      });
    } catch {
      // Ignore
    }
  }

  private playCricketPulse(peak: number) {
    try {
      const now = this.ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const delay = i * 0.055;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3850, now + delay);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(peak, now + delay + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.045);
        osc.connect(g);
        g.connect(this.outGain);
        osc.start(now + delay);
        osc.stop(now + delay + 0.055);
      }
    } catch {
      // Ignore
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
      src.buffer = this.createNoiseBuffer(1.8, true);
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
      if (this.breezeNode) {
        this.breezeNode.stop();
        this.breezeNode.disconnect();
        this.breezeNode = null;
      }
      this.breezeGain?.disconnect();
      this.breezeGain = null;
      this.outGain.disconnect();
    } catch {
      // Already closed
    }
  }
}
