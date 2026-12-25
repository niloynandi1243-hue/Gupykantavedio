import {
  AspectRatio,
  CharacterConfig,
  PostSettings,
  ResolvedBgmMood,
  StoryLine,
  ThemeConfig,
} from '../types';
import { getTimelineOffsets, renderVideoFrame } from '../canvas/frameRenderer';
import { SCENE_META_MAP } from '../canvas/scenes';
import { sampleSpeechLevel } from './storyParser';
import { ProceduralBgmEngine } from './bgmEngine';
import { ProceduralSfxEngine } from './sfxEngine';

export interface ExportResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  hasAudio: boolean;
  hasVoice: boolean;
  hasBgm: boolean;
  audioTrackCount: number;
  segmentLabel?: string;
}

export interface ExportOptions {
  aspectRatio: AspectRatio;
  lines: StoryLine[];
  storyDuration: number;
  theme: ThemeConfig;
  defaultCharacter: CharacterConfig;
  postSettings: PostSettings;
  audioBuffer: AudioBuffer | null;
  speechEnvelope?: number[];
  customImages?: Record<string, HTMLImageElement | null>;
  segmentStart?: number;
  segmentEnd?: number;
  segmentLabel?: string;
  onProgress: (progress: number, currentTime: number) => void;
  signal: AbortSignal;
}

function pickSupportedMimeType(hasAudio: boolean): { mimeType: string; extension: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'আপনার ব্রাউজারে ভিডিও রেকর্ডিং সুবিধা সমর্থিত নয়। অনুগ্রহ করে Chrome বা আধুনিক ব্রাউজার ব্যবহার করুন।'
    );
  }

  const audioVideoCandidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.4D401E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=h264,opus', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  const videoOnlyCandidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  const candidates = hasAudio ? audioVideoCandidates : videoOnlyCandidates;

  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // Ignore probe error
    }
  }

  return { mimeType: '', extension: 'webm' };
}

/**
 * Adaptive video bitrate keeps 20-minute videos crisp yet safe for mobile RAM.
 */
function pickAdaptiveBitrate(durationSec: number): number {
  if (durationSec > 600) return 1_500_000; // 10–20 min: ~11 MB/min
  if (durationSec > 180) return 2_200_000; // 3–10 min: ~16 MB/min
  return 3_200_000; // <= 3 min: crisp full quality
}

async function acquireWakeLock(): Promise<WakeLockSentinel | null> {
  try {
    if ('wakeLock' in navigator && navigator.wakeLock) {
      return await navigator.wakeLock.request('screen');
    }
  } catch {
    // Non-fatal
  }
  return null;
}

/**
 * Creates a Web Worker interval ticker so video frame rendering keeps running at ~30fps
 * even when the browser throttles requestAnimationFrame in background tabs!
 */
function createBackgroundTicker(intervalMs: number, onTick: () => void): () => void {
  try {
    const workerCode = `
      let timer = null;
      self.onmessage = (e) => {
        if (e.data === 'start') {
          if (timer) clearInterval(timer);
          timer = setInterval(() => self.postMessage(1), ${intervalMs});
        } else if (e.data === 'stop') {
          if (timer) clearInterval(timer);
          timer = null;
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = () => onTick();
    worker.postMessage('start');
    return () => {
      try {
        worker.postMessage('stop');
        worker.terminate();
      } catch {
        // ignore
      }
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = window.setInterval(onTick, intervalMs);
    return () => window.clearInterval(id);
  }
}

function setExportMediaSession(active: boolean, title?: string) {
  try {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (active) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title ? `ভিডিও তৈরি হচ্ছে: ${title}` : 'ভিডিও তৈরি হচ্ছে...',
        artist: 'গল্প থেকে ভিডিও',
        album: 'কার্টুন স্টুডিও',
      });
      navigator.mediaSession.playbackState = 'playing';
    } else {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
    }
  } catch {
    // Non-fatal
  }
}

function resolveMoodAt(
  timelineT: number,
  introDur: number,
  lines: StoryLine[],
  postSettings: PostSettings
): ResolvedBgmMood {
  if (postSettings.bgmMood !== 'auto') return postSettings.bgmMood;
  const storyT = timelineT - introDur;
  if (storyT < 0) return 'happy';
  const active = lines.find((l) => storyT >= l.start && storyT < l.end);
  if (!active) return 'peaceful';
  if (active.emotion === 'sad' || active.emotion === 'regret') return 'emotional';
  if (active.emotion === 'happy' || active.emotion === 'excited' || active.emotion === 'inspire') {
    return 'happy';
  }
  if (active.emotion === 'love' || active.emotion === 'suspense') return 'dreamy';
  return SCENE_META_MAP[active.sceneId]?.mood ?? 'peaceful';
}

export async function exportStoryVideo(options: ExportOptions): Promise<ExportResult> {
  const {
    aspectRatio,
    lines,
    storyDuration,
    theme,
    defaultCharacter,
    postSettings,
    audioBuffer,
    speechEnvelope,
    segmentStart = 0,
    segmentEnd,
    segmentLabel,
    onProgress,
    signal,
  } = options;

  const { introDur, totalDuration } = getTimelineOffsets(postSettings, storyDuration);
  const startT = Math.max(0, Math.min(totalDuration, segmentStart));
  const endT =
    segmentEnd !== undefined
      ? Math.max(startT + 0.5, Math.min(totalDuration, segmentEnd))
      : totalDuration;
  const exportDur = Math.max(0.5, endT - startT);

  if (lines.length === 0 || storyDuration <= 0) {
    throw new Error('ভিডিও তৈরি করতে প্রথমে একটি বাংলা গল্প লিখুন।');
  }

  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'আপনার ব্রাউজারে ভিডিও রেকর্ডিং সুবিধা সমর্থিত নয়। অনুগ্রহ করে Chrome বা আধুনিক ব্রাউজার ব্যবহার করুন।'
    );
  }

  const hasVoice = Boolean(audioBuffer);
  const hasBgm = postSettings.bgmEnabled && postSettings.bgmVolume > 0.01;
  const hasSfx = postSettings.sfxEnabled !== false;
  const needsAudioCtx = hasVoice || hasBgm || hasSfx;

  // Create & resume AudioContext synchronously inside user click flow (crucial for mobile!)
  let audioCtx: AudioContext | null = null;
  let audioResumePromise: Promise<void> | null = null;

  if (needsAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('অডিও মিক্স করার জন্য Web Audio API পাওয়া যায়নি।');
    }
    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioResumePromise = audioCtx.resume().catch(() => {});
    }
  }

  const width = aspectRatio === '16:9' ? 1280 : 720;
  const height = aspectRatio === '16:9' ? 720 : 1280;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    audioCtx?.close().catch(() => {});
    throw new Error('ক্যানভাস চালু করা যায়নি।');
  }

  if (typeof canvas.captureStream !== 'function') {
    audioCtx?.close().catch(() => {});
    throw new Error(
      'আপনার ব্রাউজারে ভিডিও এক্সপোর্ট সুবিধা নেই। অনুগ্রহ করে Chrome বা অন্য আধুনিক ব্রাউজার ব্যবহার করুন।'
    );
  }

  let [wakeLock] = await Promise.all([
    acquireWakeLock(),
    audioResumePromise ?? Promise.resolve(),
    document.fonts?.ready?.catch(() => {}) ?? Promise.resolve(),
  ]);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      acquireWakeLock()
        .then((nextLock) => {
          if (nextLock) wakeLock = nextLock;
        })
        .catch(() => {});
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  setExportMediaSession(true, postSettings.title);

  if (signal.aborted) {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    setExportMediaSession(false);
    wakeLock?.release().catch(() => {});
    audioCtx?.close().catch(() => {});
    throw new Error('ভিডিও তৈরি বাতিল করা হয়েছে।');
  }

  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  renderVideoFrame({
    ctx,
    w: width,
    h: height,
    currentTime: startT,
    storyDuration,
    lines,
    theme,
    defaultCharacter,
    postSettings,
    speechEnvelope,
    customImages: options.customImages,
  });

  const videoStream = canvas.captureStream(30);
  let audioSource: AudioBufferSourceNode | null = null;
  let audioGain: GainNode | null = null;
  let keepAliveGain: GainNode | null = null;
  let bgmEngine: ProceduralBgmEngine | null = null;
  let sfxEngine: ProceduralSfxEngine | null = null;
  let combinedStream: MediaStream;
  let audioTrackCount = 0;

  if (needsAudioCtx && audioCtx) {
    const destination = audioCtx.createMediaStreamDestination();

    // Mix node
    const mixBus = audioCtx.createGain();
    mixBus.gain.value = 1.0;
    mixBus.connect(destination);

    // Silent keep-alive to audioCtx.destination so WebKit/Safari pulls audio frames continuously
    keepAliveGain = audioCtx.createGain();
    keepAliveGain.gain.value = 0.00001;
    mixBus.connect(keepAliveGain);
    keepAliveGain.connect(audioCtx.destination);

    // Voice source (offset properly for introDur and episode segment start!)
    if (audioBuffer) {
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = audioBuffer;
      audioGain = audioCtx.createGain();
      audioGain.gain.value = 1.0;
      audioSource.connect(audioGain);
      audioGain.connect(mixBus);
    }

    // Procedural auto-mood BGM source
    if (hasBgm) {
      bgmEngine = new ProceduralBgmEngine(audioCtx, mixBus, postSettings.bgmVolume);
    }

    // Procedural real-world Atmosphere & Sound Effects (rain, crickets, birds, whoosh, heartbeat, etc.)
    if (hasSfx) {
      sfxEngine = new ProceduralSfxEngine(audioCtx, mixBus, postSettings.sfxVolume ?? 0.55);
    }

    const audioTracks = destination.stream.getAudioTracks();
    audioTracks.forEach((tr) => {
      tr.enabled = true;
    });
    audioTrackCount = audioTracks.length;

    combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...audioTracks,
    ]);
  } else {
    combinedStream = videoStream;
  }

  const { mimeType, extension } = pickSupportedMimeType(audioTrackCount > 0);
  const videoBitsPerSecond = pickAdaptiveBitrate(exportDur);

  let recorder: MediaRecorder;
  try {
    const opts: MediaRecorderOptions = { videoBitsPerSecond };
    if (audioTrackCount > 0) opts.audioBitsPerSecond = 192_000;
    if (mimeType) opts.mimeType = mimeType;
    recorder = new MediaRecorder(combinedStream, opts);
  } catch {
    try {
      recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType })
        : new MediaRecorder(combinedStream);
    } catch {
      wakeLock?.release().catch(() => {});
      bgmEngine?.stop();
      sfxEngine?.stop();
      audioCtx?.close().catch(() => {});
      videoStream.getTracks().forEach((tr) => tr.stop());
      throw new Error(
        'আপনার ব্রাউজারে এই ফরম্যাটে ভিডিও তৈরি করা যাচ্ছে না। অনুগ্রহ করে Chrome ব্রাউজার চেষ্টা করুন।'
      );
    }
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return new Promise<ExportResult>((resolve, reject) => {
    let stopTicker: (() => void) | null = null;
    let finished = false;
    let aborted = false;

    const cleanup = () => {
      stopTicker?.();
      stopTicker = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      setExportMediaSession(false);
      bgmEngine?.stop();
      sfxEngine?.stop();
      try {
        if (audioSource) {
          audioSource.stop();
          audioSource.disconnect();
        }
        audioGain?.disconnect();
        keepAliveGain?.disconnect();
      } catch {
        // Ignore already stopped
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      videoStream.getTracks().forEach((tr) => tr.stop());
      combinedStream.getTracks().forEach((tr) => tr.stop());
      wakeLock?.release().catch(() => {});
      signal.removeEventListener('abort', handleAbort);
    };

    const handleAbort = () => {
      if (finished) return;
      aborted = true;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      cleanup();
      reject(new Error('ভিডিও তৈরি বাতিল করা হয়েছে।'));
    };

    signal.addEventListener('abort', handleAbort);

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('ভিডিও রেকর্ড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'));
    };

    recorder.onstop = () => {
      if (aborted || finished) return;
      finished = true;
      cleanup();

      const finalMime =
        recorder.mimeType || mimeType || (extension === 'mp4' ? 'video/mp4' : 'video/webm');
      const finalExt: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: finalMime });

      if (blob.size === 0) {
        reject(new Error('ভিডিও ফাইল তৈরি হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'));
        return;
      }

      const url = URL.createObjectURL(blob);
      onProgress(100, exportDur);
      resolve({
        blob,
        url,
        mimeType: finalMime,
        extension: finalExt,
        hasAudio: needsAudioCtx && audioTrackCount > 0,
        hasVoice: hasVoice && audioTrackCount > 0,
        hasBgm: hasBgm && audioTrackCount > 0,
        audioTrackCount,
        segmentLabel,
      });
    };

    recorder.start(1000);
    const startAudioTime = audioCtx ? audioCtx.currentTime : 0;
    const startPerfTime = performance.now();

    // Schedule voice playback precisely relative to introDur and segmentStart!
    if (audioSource && audioCtx && audioBuffer) {
      const voiceDelay = Math.max(0, introDur - startT);
      const voiceOffset = Math.max(0, startT - introDur);
      if (voiceOffset < audioBuffer.duration) {
        const remainingVoice = Math.min(
          audioBuffer.duration - voiceOffset,
          Math.max(0, exportDur - voiceDelay)
        );
        if (remainingVoice > 0.05) {
          audioSource.start(startAudioTime + voiceDelay, voiceOffset, remainingVoice);
        }
      }
    }

    if (bgmEngine) {
      bgmEngine.start(resolveMoodAt(startT, introDur, lines, postSettings), postSettings.bgmVolume);
    }

    let lastSceneIdx = -2;
    const tick = () => {
      if (aborted || finished) return;

      const elapsed =
        audioCtx && audioCtx.state === 'running'
          ? Math.max(0, audioCtx.currentTime - startAudioTime)
          : (performance.now() - startPerfTime) / 1000;

      const timelineT = Math.min(endT, startT + elapsed);
      const curMood = resolveMoodAt(timelineT, introDur, lines, postSettings);
      const storyT = timelineT - introDur;
      const speech =
        hasVoice && storyT >= 0 && storyT <= storyDuration
          ? sampleSpeechLevel(speechEnvelope, storyT)
          : 0;

      // Update auto BGM mood & voice-ducking smoothly
      if (bgmEngine) {
        bgmEngine.update(curMood, speech > 0.12, postSettings.bgmVolume);
      }

      const activeSceneIdx = renderVideoFrame({
        ctx,
        w: width,
        h: height,
        currentTime: timelineT,
        storyDuration,
        lines,
        theme,
        defaultCharacter,
        postSettings,
        speechEnvelope,
        customImages: options.customImages,
      });

      if (sfxEngine) {
        if (storyT < 0 || storyT >= storyDuration || activeSceneIdx < 0) {
          sfxEngine.silenceAtmosphere();
        } else {
          const line = lines[activeSceneIdx];
          if (line) {
            sfxEngine.triggerForScene(line.overrideKey, line.sfx, speech > 0.12, line.sceneId);
          }
        }
      }

      if (bgmEngine && lastSceneIdx !== -2 && activeSceneIdx !== lastSceneIdx && activeSceneIdx >= 0) {
        bgmEngine.playTransitionChime(curMood);
      }
      lastSceneIdx = activeSceneIdx;

      onProgress(Math.min(99, (elapsed / exportDur) * 100), Math.min(exportDur, elapsed));

      if (elapsed >= exportDur + 0.12) {
        renderVideoFrame({
          ctx,
          w: width,
          h: height,
          currentTime: endT,
          storyDuration,
          lines,
          theme,
          defaultCharacter,
          postSettings,
          speechEnvelope,
          customImages: options.customImages,
        });
        stopTicker?.();
        stopTicker = null;
        setTimeout(() => {
          if (!aborted && !finished && recorder.state !== 'inactive') {
            try {
              recorder.requestData();
            } catch {
              // ignore
            }
            recorder.stop();
          }
        }, 160);
        return;
      }
    };

    // Drive rendering from a Web Worker 30fps clock so background tabs don't freeze export!
    stopTicker = createBackgroundTicker(33, tick);
  });
}
