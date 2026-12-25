import { useEffect, useRef, useState } from 'react';
import { Mic, Music, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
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
import { formatBnTime, sampleSpeechLevel, toBnDigits } from '../utils/storyParser';
import { ProceduralBgmEngine } from '../utils/bgmEngine';
import { ProceduralSfxEngine } from '../utils/sfxEngine';
import { CHARACTER_MAP } from '../data/themes';

interface StudioPreviewProps {
  aspectRatio: AspectRatio;
  lines: StoryLine[];
  storyDuration: number;
  theme: ThemeConfig;
  defaultCharacter: CharacterConfig;
  postSettings: PostSettings;
  audioUrl: string | null;
  speechEnvelope?: number[];
  customImages?: Record<string, HTMLImageElement | null>;
  playTrigger: number;
  activeLineJump: { lineIndex: number; nonce: number; autoPlay?: boolean } | null;
  isExporting: boolean;
}

function getMoodAt(
  timelineT: number,
  introDur: number,
  lines: StoryLine[],
  postSettings: PostSettings
): ResolvedBgmMood {
  if (postSettings.bgmMood !== 'auto') return postSettings.bgmMood;
  const storyT = timelineT - introDur;
  if (storyT < 0) return 'happy';
  const active = lines.find((l) => storyT >= l.start && storyT < l.end);
  return active ? SCENE_META_MAP[active.sceneId]?.mood ?? 'peaceful' : 'peaceful';
}

interface TtsPhase {
  key: string;
  start: number;
  end: number;
  done: boolean;
  finishedAt: number | null;
}

const TTS_RATE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0.82, label: 'ধীর' },
  { value: 0.92, label: 'স্বাভাবিক' },
  { value: 1.05, label: 'দ্রুত' },
];

function scoreBengaliVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase();
  if (!lang.startsWith('bn')) return -1;
  let score = 50;
  if (lang.startsWith('bn-bd')) score += 45;
  else if (lang.startsWith('bn-in')) score += 30;
  const name = v.name.toLowerCase();
  if (/google|natural|neural|wavenet|enhanced|premium/.test(name)) score += 30;
  if (!v.localService) score += 12;
  if (v.default) score += 5;
  return score;
}

function cleanForSpeech(text: string): string {
  return text
    .replace(/[“”"‘’]/g, ' ')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/\.{2,}|…/g, ', ')
    .replace(/([।?!,،;])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits overly long sentences at natural clause boundaries so Chrome's ~15s TTS limit never cuts them off.
 */
function splitIntoSpeechChunks(rawText: string, maxLen = 105): string[] {
  const cleaned = cleanForSpeech(rawText);
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const tokens = cleaned
    .split(/([,،;।?!—–])/)
    .reduce<string[]>((acc, tok, i) => {
      if (i % 2 === 1 && acc.length > 0) {
        acc[acc.length - 1] += tok;
      } else if (tok.trim()) {
        acc.push(tok.trim());
      }
      return acc;
    }, []);

  const chunks: string[] = [];
  let buf = '';
  for (const part of tokens) {
    const candidate = buf ? `${buf} ${part}` : part;
    if (buf && candidate.length > maxLen) {
      chunks.push(buf.trim());
      buf = part;
    } else {
      buf = candidate;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());

  // Final hard split on spaces if a single unbroken chunk exceeds maxLen
  return chunks.flatMap((chunk) => {
    if (chunk.length <= maxLen + 25) return [chunk];
    const words = chunk.split(/\s+/);
    const out: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && next.length > maxLen) {
        out.push(cur);
        cur = w;
      } else {
        cur = next;
      }
    }
    if (cur) out.push(cur);
    return out;
  });
}

export function StudioPreview({
  aspectRatio,
  lines,
  storyDuration,
  theme,
  defaultCharacter,
  postSettings,
  audioUrl,
  speechEnvelope,
  customImages,
  playTrigger,
  activeLineJump,
  isExporting,
}: StudioPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartPerfRef = useRef<number>(0);
  const playStartTimelineRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const audioStartedForPlayRef = useRef<boolean>(false);

  // Live BGM & Atmosphere SFX preview engines
  const bgmCtxRef = useRef<AudioContext | null>(null);
  const bgmEngineRef = useRef<ProceduralBgmEngine | null>(null);
  const sfxEngineRef = useRef<ProceduralSfxEngine | null>(null);

  // Live Bengali TTS (speechSynthesis) refs — strictly preview-only, voice-paced so sentences never cut off
  const ttsPhaseRef = useRef<TtsPhase | null>(null);
  const ttsQueueRef = useRef<string[]>([]);
  const ttsSessionRef = useRef<number>(0);
  const ttsTimerRef = useRef<number | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const bnVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const ttsEnabledRef = useRef<boolean>(true);
  const ttsRateRef = useRef<number>(0.92);
  const ttsSpeakingRef = useRef<boolean>(false);

  const linesRef = useRef(lines);
  const audioUrlRef = useRef(audioUrl);
  const isPlayingRef = useRef(false);
  const lastJumpNonceRef = useRef<number | null>(null);
  const postSettingsRef = useRef(postSettings);
  const storyDurationRef = useRef(storyDuration);
  const envelopeRef = useRef(speechEnvelope);
  const customImagesRef = useRef(customImages);

  linesRef.current = lines;
  audioUrlRef.current = audioUrl;
  postSettingsRef.current = postSettings;
  storyDurationRef.current = storyDuration;
  envelopeRef.current = speechEnvelope;
  customImagesRef.current = customImages;

  const { introDur, totalDuration } = getTimelineOffsets(postSettings, storyDuration);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [ttsSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(true);
  const [ttsRate, setTtsRate] = useState<number>(0.92);
  const [hasBengaliVoice, setHasBengaliVoice] = useState<boolean | null>(null);
  const [ttsError, setTtsError] = useState<boolean>(false);

  isPlayingRef.current = isPlaying;
  ttsEnabledRef.current = ttsEnabled;
  ttsRateRef.current = ttsRate;

  const width = aspectRatio === '16:9' ? 1280 : 720;
  const height = aspectRatio === '16:9' ? 720 : 1280;

  const stopBgm = () => {
    bgmEngineRef.current?.stop();
    bgmEngineRef.current = null;
    sfxEngineRef.current?.stop();
    sfxEngineRef.current = null;
    if (bgmCtxRef.current) {
      bgmCtxRef.current.close().catch(() => {});
      bgmCtxRef.current = null;
    }
  };

  const startBgmIfNeeded = (timelineT: number) => {
    stopBgm();
    const ps = postSettingsRef.current;
    const wantBgm = ps.bgmEnabled && ps.bgmVolume > 0.01;
    const wantSfx = ps.sfxEnabled !== false && (ps.sfxVolume ?? 0.55) > 0.01;
    if (!wantBgm && !wantSfx) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (wantBgm) {
        const engine = new ProceduralBgmEngine(ctx, ctx.destination, ps.bgmVolume);
        const { introDur: idur } = getTimelineOffsets(ps, storyDurationRef.current);
        engine.start(getMoodAt(timelineT, idur, linesRef.current, ps), ps.bgmVolume);
        bgmEngineRef.current = engine;
      }
      if (wantSfx) {
        sfxEngineRef.current = new ProceduralSfxEngine(
          ctx,
          ctx.destination,
          ps.sfxVolume ?? 0.55
        );
      }
      bgmCtxRef.current = ctx;
    } catch {
      // Non-fatal
    }
  };

  const clearSpeechTimer = () => {
    if (ttsTimerRef.current !== null) {
      window.clearTimeout(ttsTimerRef.current);
      ttsTimerRef.current = null;
    }
  };

  const stopTts = () => {
    ttsSessionRef.current += 1;
    clearSpeechTimer();
    ttsQueueRef.current = [];
    ttsPhaseRef.current = null;
    activeUtteranceRef.current = null;
    ttsSpeakingRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser quirks
      }
    }
  };

  const pumpSpeechQueue = (sessionId: number) => {
    if (sessionId !== ttsSessionRef.current) return;
    const phase = ttsPhaseRef.current;
    if (!phase) return;

    const nextChunk = ttsQueueRef.current.shift();
    if (!nextChunk) {
      clearSpeechTimer();
      activeUtteranceRef.current = null;
      ttsSpeakingRef.current = false;
      phase.done = true;
      phase.finishedAt = performance.now();
      return;
    }

    try {
      const synth = window.speechSynthesis;
      if (synth.paused) {
        synth.resume();
      }
      const utter = new SpeechSynthesisUtterance(nextChunk);
      if (bnVoiceRef.current) {
        utter.voice = bnVoiceRef.current;
        utter.lang = bnVoiceRef.current.lang;
      } else {
        utter.lang = 'bn-BD';
      }
      utter.rate = ttsRateRef.current;
      utter.pitch = 1.0;

      // Retain strong ref so Chrome GC cannot drop the utterance mid-sentence
      activeUtteranceRef.current = utter;

      let settled = false;
      const finishChunk = () => {
        if (settled || sessionId !== ttsSessionRef.current) return;
        settled = true;
        clearSpeechTimer();
        pumpSpeechQueue(sessionId);
      };

      utter.onstart = () => {
        if (sessionId !== ttsSessionRef.current) return;
        ttsSpeakingRef.current = true;
        setTtsError(false);
      };
      utter.onend = finishChunk;
      utter.onerror = (ev) => {
        if (sessionId !== ttsSessionRef.current) return;
        if (ev.error !== 'canceled' && ev.error !== 'interrupted') {
          setTtsError(true);
        }
        finishChunk();
      };

      // Generous safety timeout so a buggy WebView that drops onend never hangs forever
      const maxWaitMs = Math.max(4500, Math.round((nextChunk.length * 420) / ttsRateRef.current));
      clearSpeechTimer();
      ttsTimerRef.current = window.setTimeout(finishChunk, maxWaitMs);

      synth.speak(utter);
    } catch {
      ttsSpeakingRef.current = false;
      setTtsError(true);
      phase.done = true;
      phase.finishedAt = performance.now();
    }
  };

  const startTtsPhase = (text: string, key: string, start: number, end: number) => {
    if (!ttsSupported || !ttsEnabledRef.current || audioUrlRef.current) return;
    if (ttsPhaseRef.current?.key === key) return;

    const chunks = splitIntoSpeechChunks(text);
    stopTts();

    if (chunks.length === 0) {
      ttsPhaseRef.current = { key, start, end, done: true, finishedAt: performance.now() };
      return;
    }

    ttsPhaseRef.current = { key, start, end, done: false, finishedAt: null };
    ttsQueueRef.current = chunks;
    pumpSpeechQueue(ttsSessionRef.current);
  };

  useEffect(() => {
    if (!ttsSupported) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;
      let bestVoice: SpeechSynthesisVoice | null = null;
      let bestScore = -1;
      for (const v of voices) {
        const score = scoreBengaliVoice(v);
        if (score > bestScore) {
          bestScore = score;
          bestVoice = v;
        }
      }
      bnVoiceRef.current = bestVoice;
      setHasBengaliVoice(Boolean(bestVoice));
    };
    pickVoice();
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', pickVoice);
    };
  }, [ttsSupported]);

  // Cancel TTS immediately if an audio file is loaded or TTS is turned off
  useEffect(() => {
    if (audioUrl || !ttsEnabled) {
      stopTts();
    }
  }, [audioUrl, ttsEnabled]);

  useEffect(() => {
    return () => {
      stopBgm();
      stopTts();
    };
  }, []);

  // Clamp currentTime if totalDuration shrinks
  useEffect(() => {
    if (currentTimeRef.current > totalDuration) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
      setActiveIndex(-1);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    }
  }, [totalDuration]);

  // Render static frame while paused
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!isPlaying) {
      const idx = renderVideoFrame({
        ctx,
        w: width,
        h: height,
        currentTime: currentTimeRef.current,
        storyDuration,
        lines,
        theme,
        defaultCharacter,
        postSettings,
        speechEnvelope,
        customImages,
      });
      setActiveIndex(idx);
    }
  }, [
    width,
    height,
    lines,
    theme,
    defaultCharacter,
    postSettings,
    speechEnvelope,
    customImages,
    storyDuration,
    isPlaying,
    currentTime,
  ]);

  // Pause preview if export starts
  useEffect(() => {
    if (isExporting && isPlaying) {
      setIsPlaying(false);
      stopBgm();
      stopTts();
      if (audioRef.current) audioRef.current.pause();
    }
  }, [isExporting, isPlaying]);

  const beginPlaybackFrom = (startTimelineT: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, startTimelineT));
    currentTimeRef.current = clamped;
    playStartTimelineRef.current = clamped;
    playStartPerfRef.current = performance.now();
    audioStartedForPlayRef.current = false;
    stopTts();
    setCurrentTime(clamped);

    const ps = postSettingsRef.current;
    const sDur = storyDurationRef.current;
    const { introDur: curIntro, totalDuration: curTotal } = getTimelineOffsets(ps, sDur);
    if (audioRef.current && audioUrlRef.current) {
      if (clamped >= curIntro && clamped - curIntro < sDur) {
        audioRef.current.currentTime = clamped - curIntro;
        audioRef.current.play().catch(() => {});
        audioStartedForPlayRef.current = true;
      } else {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    } else if (ttsEnabledRef.current) {
      // Trigger initial utterance synchronously inside user gesture for mobile autoplay policy
      if (curIntro > 0 && clamped < curIntro && ps.title.trim()) {
        startTtsPhase(ps.title, 'intro', 0, curIntro);
      } else if (ps.showOutro && clamped >= curIntro + sDur && ps.outroText.trim()) {
        startTtsPhase(ps.outroText, 'outro', curIntro + sDur, curTotal);
      } else {
        const storyT = Math.max(0, clamped - curIntro);
        const startIdx = linesRef.current.findIndex((l) => storyT >= l.start && storyT < l.end);
        const line = startIdx >= 0 ? linesRef.current[startIdx] : undefined;
        if (line) {
          startTtsPhase(line.text, `line-${startIdx}`, curIntro + line.start, curIntro + line.end);
        }
      }
    }

    startBgmIfNeeded(clamped);
    setIsPlaying(true);
  };

  // External "প্রিভিউ" trigger
  useEffect(() => {
    if (playTrigger === 0 || linesRef.current.length === 0 || totalDuration <= 0) return;
    beginPlaybackFrom(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playTrigger]);

  // Jump strictly once per activeLineJump nonce — pausing never jumps back
  useEffect(() => {
    if (!activeLineJump || activeLineJump.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = activeLineJump.nonce;

    const target = linesRef.current[activeLineJump.lineIndex];
    if (!target) return;
    const { introDur: curIntro } = getTimelineOffsets(postSettingsRef.current, storyDurationRef.current);
    const targetTimelineT = curIntro + target.start + 0.05;
    currentTimeRef.current = targetTimelineT;
    setCurrentTime(targetTimelineT);
    setActiveIndex(activeLineJump.lineIndex);

    if (activeLineJump.autoPlay && !isPlayingRef.current) {
      beginPlaybackFrom(targetTimelineT);
      return;
    }

    if (isPlayingRef.current) {
      playStartTimelineRef.current = targetTimelineT;
      playStartPerfRef.current = performance.now();
      if (audioRef.current && audioUrlRef.current) {
        audioRef.current.currentTime = target.start + 0.05;
        audioStartedForPlayRef.current = true;
        audioRef.current.play().catch(() => {});
      } else {
        stopTts();
        startTtsPhase(
          target.text,
          `line-${activeLineJump.lineIndex}`,
          curIntro + target.start,
          curIntro + target.end
        );
      }
    } else if (audioRef.current && audioUrlRef.current) {
      audioRef.current.currentTime = target.start + 0.05;
    } else {
      stopTts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLineJump]);

  // Live animation & audio sync loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const loop = () => {
      const ps = postSettingsRef.current;
      const sDur = storyDurationRef.current;
      const { introDur: curIntro, totalDuration: curTotal } = getTimelineOffsets(ps, sDur);

      let nextTime =
        playStartTimelineRef.current + (performance.now() - playStartPerfRef.current) / 1000;

      // Sync voice element precisely when story begins after intro
      if (audioRef.current && audioUrlRef.current) {
        if (nextTime >= curIntro && nextTime < curIntro + sDur) {
          if (!audioStartedForPlayRef.current) {
            const voiceOffset = Math.max(0, nextTime - curIntro);
            audioRef.current.currentTime = voiceOffset;
            audioRef.current.play().catch(() => {});
            audioStartedForPlayRef.current = true;
          } else if (!audioRef.current.ended && !audioRef.current.paused) {
            nextTime = curIntro + audioRef.current.currentTime;
          }
        } else if (nextTime >= curIntro + sDur && !audioRef.current.paused) {
          audioRef.current.pause();
        }
      } else if (ttsEnabledRef.current && ttsSupported && ttsPhaseRef.current) {
        // Smart voice-driven pacing: hold at the end of current card/line until FULL sentence finishes!
        const phase = ttsPhaseRef.current;
        if (!phase.done) {
          if (nextTime >= phase.end - 0.05) {
            nextTime = Math.max(phase.start, phase.end - 0.05);
            playStartTimelineRef.current = nextTime;
            playStartPerfRef.current = performance.now();
          }
        } else if (phase.finishedAt !== null) {
          const pauseMs = performance.now() - phase.finishedAt;
          if (pauseMs >= 260) {
            // Sentence finished naturally (+ brief 0.26s breath) — advance cleanly to next phase
            nextTime = phase.end + 0.01;
            playStartTimelineRef.current = nextTime;
            playStartPerfRef.current = performance.now();
            ttsPhaseRef.current = null;
          } else if (nextTime >= phase.end - 0.05) {
            nextTime = Math.max(phase.start, phase.end - 0.05);
            playStartTimelineRef.current = nextTime;
            playStartPerfRef.current = performance.now();
          }
        }
      }

      if (nextTime >= curTotal) {
        currentTimeRef.current = curTotal;
        setCurrentTime(curTotal);
        renderVideoFrame({
          ctx,
          w: width,
          h: height,
          currentTime: curTotal,
          storyDuration: sDur,
          lines: linesRef.current,
          theme,
          defaultCharacter,
          postSettings: ps,
          speechEnvelope: envelopeRef.current,
          customImages: customImagesRef.current,
        });
        stopBgm();
        stopTts();
        audioRef.current?.pause();
        setIsPlaying(false);
        return;
      }

      const storyT = nextTime - curIntro;
      const speech =
        audioUrlRef.current && storyT >= 0 && storyT <= sDur
          ? sampleSpeechLevel(envelopeRef.current, storyT)
          : ttsSpeakingRef.current
          ? 0.45
          : 0;

      // Live BGM mood & auto voice-ducking
      if (bgmEngineRef.current) {
        bgmEngineRef.current.update(
          getMoodAt(nextTime, curIntro, linesRef.current, ps),
          speech > 0.12,
          ps.bgmVolume
        );
      }

      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);
      const idx = renderVideoFrame({
        ctx,
        w: width,
        h: height,
        currentTime: nextTime,
        storyDuration: sDur,
        lines: linesRef.current,
        theme,
        defaultCharacter,
        postSettings: ps,
        speechEnvelope: envelopeRef.current,
        customImages: customImagesRef.current,
      });

      // Live copyright-free scene atmosphere & SFX (rain, night crickets, birds, whoosh)
      if (sfxEngineRef.current) {
        if (ps.sfxEnabled === false || storyT < 0 || storyT >= sDur || idx < 0) {
          sfxEngineRef.current.silenceAtmosphere();
        } else {
          const line = linesRef.current[idx];
          sfxEngineRef.current.setVolume(ps.sfxVolume ?? 0.55);
          if (line) {
            sfxEngineRef.current.triggerForScene(
              line.overrideKey,
              line.sfx,
              speech > 0.12,
              line.sceneId
            );
          }
        }
      }
      setActiveIndex(idx);

      // Start speaking the next phase ONLY after the previous phase finishes cleanly
      if (!audioUrlRef.current && ttsEnabledRef.current && ttsSupported && !ttsPhaseRef.current) {
        const { quizDur: curQuiz } = getTimelineOffsets(ps, sDur);
        if (curIntro > 0 && nextTime < curIntro && ps.title.trim()) {
          startTtsPhase(ps.title, 'intro', 0, curIntro);
        } else if (curQuiz > 0 && nextTime >= curIntro + sDur && nextTime < curIntro + sDur + curQuiz && ps.quiz?.question) {
          startTtsPhase(ps.quiz.question, 'quiz', curIntro + sDur, curIntro + sDur + curQuiz);
        } else if (ps.showOutro && nextTime >= curIntro + sDur + curQuiz && ps.outroText.trim()) {
          startTtsPhase(ps.outroText, 'outro', curIntro + sDur + curQuiz, curTotal);
        } else if (idx >= 0 && linesRef.current[idx]) {
          const ln = linesRef.current[idx];
          startTtsPhase(ln.text, `line-${idx}`, curIntro + ln.start, curIntro + ln.end);
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, width, height, theme, defaultCharacter]);

  // Live toggle update if user changes BGM/SFX switches while playing
  useEffect(() => {
    if (!isPlaying) return;
    const wantBgm = postSettings.bgmEnabled && postSettings.bgmVolume > 0.01;
    const wantSfx = postSettings.sfxEnabled !== false && (postSettings.sfxVolume ?? 0.55) > 0.01;
    if (!wantBgm && !wantSfx) {
      stopBgm();
    } else if ((wantBgm && !bgmEngineRef.current) || (wantSfx && !sfxEngineRef.current)) {
      startBgmIfNeeded(currentTimeRef.current);
    } else if (sfxEngineRef.current && !wantSfx) {
      sfxEngineRef.current.silenceAtmosphere();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postSettings.bgmEnabled, postSettings.sfxEnabled]);

  const togglePlay = () => {
    if (lines.length === 0 || totalDuration <= 0 || isExporting) return;
    if (isPlaying) {
      if (audioRef.current) audioRef.current.pause();
      stopBgm();
      stopTts();
      setIsPlaying(false);
    } else {
      const startFrom =
        currentTimeRef.current >= totalDuration - 0.1 ? 0 : currentTimeRef.current;
      beginPlaybackFrom(startFrom);
    }
  };

  const toggleTts = () => {
    if (!ttsSupported || audioUrl) return;
    const next = !ttsEnabled;
    setTtsEnabled(next);
    ttsEnabledRef.current = next;
    if (!next) {
      stopTts();
    } else if (isPlayingRef.current) {
      stopTts();
      const ps = postSettingsRef.current;
      const sDur = storyDurationRef.current;
      const { introDur: curIntro, totalDuration: curTotal } = getTimelineOffsets(ps, sDur);
      const nowT = currentTimeRef.current;
      if (curIntro > 0 && nowT < curIntro && ps.title.trim()) {
        startTtsPhase(ps.title, 'intro', 0, curIntro);
      } else if (ps.showOutro && nowT >= curIntro + sDur && ps.outroText.trim()) {
        startTtsPhase(ps.outroText, 'outro', curIntro + sDur, curTotal);
      } else {
        const storyT = Math.max(0, nowT - curIntro);
        const idx = linesRef.current.findIndex((l) => storyT >= l.start && storyT < l.end);
        const ln = idx >= 0 ? linesRef.current[idx] : undefined;
        if (ln) startTtsPhase(ln.text, `line-${idx}`, curIntro + ln.start, curIntro + ln.end);
      }
    }
  };

  const handleRestart = () => {
    if (lines.length === 0 || isExporting) return;
    beginPlaybackFrom(0);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    currentTimeRef.current = val;
    setCurrentTime(val);
    if (isPlaying) {
      playStartTimelineRef.current = val;
      playStartPerfRef.current = performance.now();
    }
    if (audioRef.current && audioUrl) {
      if (val >= introDur && val < introDur + storyDuration) {
        audioRef.current.currentTime = val - introDur;
        if (isPlaying) {
          audioStartedForPlayRef.current = true;
          audioRef.current.play().catch(() => {});
        }
      } else {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioStartedForPlayRef.current = false;
      }
    } else {
      stopTts();
    }
  };

  const currentLine = activeIndex >= 0 ? lines[activeIndex] : undefined;
  const isIntro = introDur > 0 && currentTime < introDur;
  const isOutro = postSettings.showOutro && currentTime >= introDur + storyDuration;
  const currentSceneName = isIntro
    ? 'শিরোনাম কার্ড (ইন্ট্রো)'
    : isOutro
    ? 'সমাপ্তি কার্ড (আউটরো)'
    : currentLine
    ? SCENE_META_MAP[currentLine.sceneId]?.name
    : 'প্রস্তুত';
  const currentCharName = currentLine ? CHARACTER_MAP[currentLine.characterId]?.name : null;

  return (
    <div className="flex flex-col gap-3">
      {audioUrl && (
        <audio ref={audioRef} src={audioUrl} preload="auto" playsInline className="hidden" />
      )}

      <div
        className={`relative mx-auto w-full overflow-hidden rounded-xl bg-slate-950 ring-1 ring-slate-200 ${
          aspectRatio === '9:16' ? 'max-w-[290px] sm:max-w-[310px]' : 'max-w-full'
        }`}
        style={{
          aspectRatio: aspectRatio === '16:9' ? '16 / 9' : '9 / 16',
        }}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          onClick={togglePlay}
          className="h-full w-full cursor-pointer object-contain"
        />

        {!isPlaying && lines.length > 0 && !isExporting && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="প্রিভিউ চালান"
            className="absolute inset-0 flex items-center justify-center bg-slate-950/15 transition-colors hover:bg-slate-950/25"
          >
            <span
              className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
              style={{ backgroundColor: theme.uiPrimary }}
            >
              <Play className="ml-0.5 h-6 w-6 fill-current" />
            </span>
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <input
          type="range"
          min={0}
          max={Math.max(0.1, totalDuration)}
          step={0.05}
          value={Math.min(currentTime, totalDuration)}
          onChange={handleSeek}
          disabled={lines.length === 0 || isExporting}
          aria-label="ভিডিও সময় পরিবর্তন করুন"
          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ accentColor: theme.uiPrimary }}
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              disabled={lines.length === 0 || isExporting}
              className="flex min-h-[40px] items-center justify-center rounded-lg px-3.5 text-sm font-semibold text-white transition-colors hover:opacity-95 active:scale-[0.99] disabled:opacity-45 whitespace-nowrap shrink-0"
              style={{ backgroundColor: '#0f172a' }}
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
              <span className="ml-1.5">
                {isPlaying ? 'থামান' : 'চালান'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              disabled={lines.length === 0 || isExporting}
              aria-label="শুরু থেকে চালান"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-600 tabular-nums">
            {postSettings.bgmEnabled && (
              <Music className="h-3.5 w-3.5 text-slate-500" aria-label="আবহসংগীত চালু" />
            )}
            {audioUrl ? (
              <Volume2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : ttsSupported && ttsEnabled ? (
              <Mic className="h-4 w-4 text-slate-600" aria-label="প্রিভিউতে অটো ভয়েস চালু" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
            )}
            <span>
              {formatBnTime(currentTime)} / {formatBnTime(totalDuration)}
            </span>
          </div>
        </div>

        {/* Clean single-line current scene metadata */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-slate-100 pt-2 text-xs text-slate-600">
          {isIntro || isOutro ? (
            <span className="font-semibold text-slate-800">{currentSceneName}</span>
          ) : (
            currentLine && (
              <>
                <span className="font-semibold text-slate-900 tabular-nums">
                  দৃশ্য {toBnDigits(activeIndex + 1)}/{toBnDigits(lines.length)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{currentSceneName}</span>
                {currentCharName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentCharName}</span>
                  </>
                )}
              </>
            )
          )}
        </div>

        {/* Live Bengali narration toggle & speed picker (subtle neutral strip when no audio uploaded) */}
        {!audioUrl && ttsSupported && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={ttsEnabled}
                  onChange={toggleTts}
                  className="h-4 w-4 rounded accent-slate-900"
                />
                <span>প্রিভিউতে পড়ে শোনাও</span>
              </label>

              {ttsEnabled && (
                <div
                  className="flex items-center gap-0.5 rounded-md border border-slate-200 bg-white p-0.5"
                  role="group"
                  aria-label="পড়ার গতি"
                >
                  {TTS_RATE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setTtsRate(opt.value);
                        ttsRateRef.current = opt.value;
                      }}
                      className={`min-h-[26px] rounded px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        ttsRate === opt.value
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(hasBengaliVoice === false || ttsError) && (
              <span className="text-[11px] text-amber-800">
                এই ব্রাউজারে বাংলা রিডার নেই — কণ্ঠস্বর ট্যাব থেকে ভয়েস তৈরি বা MP3 যোগ করুন।
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
