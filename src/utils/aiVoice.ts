import { ChunkAnchor, EmotionId, LineDirection, QuizData, SpeakerId, VoicePace } from '../types';
import { parseScriptLine } from './storyParser';

export type AiVoicePresetId =
  | 'auto'
  | 'Kore'
  | 'Puck'
  | 'Charon'
  | 'Zephyr'
  | 'Fenrir'
  | 'story_sad'
  | 'story_news'
  | 'story_kids'
  | 'dr_kanto'
  | 'robin_thriller'
  | 'sakib_energy'
  | 'kobir_calm'
  | 'sabina_teacher'
  | 'nadia_soft'
  | 'farhan_doc';

export interface AiVoicePreset {
  id: AiVoicePresetId;
  apiVoice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  label: string;
  desc: string;
  style: string;
  expressive?: boolean;
  isAutoCast?: boolean;
}

export const AI_VOICE_PRESETS: AiVoicePreset[] = [
  {
    id: 'auto',
    apiVoice: 'Kore',
    label: 'গল্প অনুযায়ী অটো',
    desc: 'চরিত্র ও আবেগ ভেদে একাধিক কণ্ঠ',
    style:
      'Expressive Bangladeshi Bengali multi-character storytelling adapting tone, emotion, sighs, joy, and pauses naturally.',
    expressive: true,
    isAutoCast: true,
  },
  {
    id: 'Kore',
    apiVoice: 'Kore',
    label: 'সুমাইয়া',
    desc: 'নারী · উষ্ণ গল্পকথক',
    style:
      'Warm, expressive, heartfelt Bangladeshi Bengali female storyteller speaking clearly with natural emotional cadence.',
    expressive: true,
  },
  {
    id: 'Puck',
    apiVoice: 'Puck',
    label: 'আরিফ',
    desc: 'পুরুষ · স্পষ্ট ও প্রাণবন্ত',
    style:
      'Clear, engaging, lively Bangladeshi Bengali male narrator reading smoothly with vivid expression and pauses.',
    expressive: true,
  },
  {
    id: 'Charon',
    apiVoice: 'Charon',
    label: 'দাদু',
    desc: 'পুরুষ · গম্ভীর ও প্রবীণ',
    style:
      'Calm, deep, wise older Bangladeshi Bengali grandfather voice telling a nostalgic story warmly and gently.',
    expressive: true,
  },
  {
    id: 'Zephyr',
    apiVoice: 'Zephyr',
    label: 'মিথিলা',
    desc: 'নারী · মিষ্টি ও তরুণী',
    style:
      'Bright, sweet, youthful Bangladeshi Bengali female voice reading with warmth, wonder, and expressive rhythm.',
    expressive: true,
  },
  {
    id: 'Fenrir',
    apiVoice: 'Fenrir',
    label: 'রাহুল',
    desc: 'পুরুষ · নাটকীয় ও গভীর',
    style:
      'Deep, dramatic Bangladeshi Bengali male voice actor with strong emotional depth for suspense, grief, and triumph.',
    expressive: true,
  },
  {
    id: 'story_sad',
    apiVoice: 'Kore',
    label: 'অদিতি',
    desc: 'নারী · করুণ ও আবেগঘন',
    style:
      'Tender, soulful, softly emotional Bangladeshi Bengali female voice with gentle sighing pauses for touching stories.',
    expressive: true,
  },
  {
    id: 'story_news',
    apiVoice: 'Puck',
    label: 'তানভীর',
    desc: 'পুরুষ · ভরাট উপস্থাপক',
    style:
      'Crisp, confident, broadcast-quality Bangladeshi Bengali male presenter with clean diction and measured pacing.',
    expressive: false,
  },
  {
    id: 'story_kids',
    apiVoice: 'Zephyr',
    label: 'টুটুল',
    desc: 'শিশুতোষ ও চঞ্চল কণ্ঠ',
    style:
      'Playful, cheerful, animated Bangladeshi Bengali storyteller perfect for children fables and bright cartoon adventures.',
    expressive: true,
  },
  {
    id: 'dr_kanto',
    apiVoice: 'Fenrir',
    label: 'ডাঃ কান্ত',
    desc: 'পুরুষ · বিজ্ঞান/DVM শিক্ষক',
    style:
      'Confident, warm, reassuring Bangladeshi Bengali veterinary professor explaining science simply to students and farmers.',
    expressive: true,
  },
  {
    id: 'sabina_teacher',
    apiVoice: 'Kore',
    label: 'সাবিনা',
    desc: 'নারী · স্পষ্ট শিক্ষিকা',
    style:
      'Clear, friendly, articulate Bangladeshi Bengali female teacher explaining lessons patiently step by step.',
    expressive: true,
  },
  {
    id: 'robin_thriller',
    apiVoice: 'Fenrir',
    label: 'রবিন',
    desc: 'পুরুষ · রহস্য ও থ্রিলার',
    style:
      'Husky, suspenseful, gripping Bangladeshi Bengali thriller narrator with tense dramatic timing and low resonance.',
    expressive: true,
  },
  {
    id: 'sakib_energy',
    apiVoice: 'Puck',
    label: 'সাকিব',
    desc: 'পুরুষ · উত্তেজিত ও রিলস',
    style:
      'High-energy, punchy, enthusiastic Bangladeshi Bengali Reels and YouTube Shorts creator voice with crisp hooks.',
    expressive: true,
  },
  {
    id: 'kobir_calm',
    apiVoice: 'Charon',
    label: 'কবির',
    desc: 'পুরুষ · শান্ত ও দার্শনিক',
    style:
      'Calm, soothing, reflective Bangladeshi Bengali male voice ideal for life lessons, quotes, and calm motivation.',
    expressive: true,
  },
  {
    id: 'nadia_soft',
    apiVoice: 'Zephyr',
    label: 'নাদিয়া',
    desc: 'নারী · কোমল ও রোমান্টিক',
    style:
      'Soft, melodic, deeply affectionate Bangladeshi Bengali female voice full of grace and gentle warmth.',
    expressive: true,
  },
  {
    id: 'farhan_doc',
    apiVoice: 'Charon',
    label: 'ফারহান',
    desc: 'পুরুষ · ডকুমেন্টারি কণ্ঠ',
    style:
      'Authoritative, steady, cinematic Bangladeshi Bengali documentary narrator with crystal-clear pronunciation.',
    expressive: false,
  },
];

export const VOICE_PACE_OPTIONS: Array<{ id: VoicePace; label: string; style: string }> = [
  { id: 'slow', label: 'ধীর', style: 'slow, measured pace with clear natural pauses' },
  { id: 'normal', label: 'স্বাভাবিক', style: 'natural conversational storytelling pace' },
  { id: 'fast', label: 'দ্রুত', style: 'lively, brisk, energetic Reels pace' },
];

export const EMOTION_LABELS_BN: Record<EmotionId, string> = {
  calm: 'শান্ত',
  happy: 'আনন্দ',
  sad: 'দুঃখ',
  regret: 'আক্ষেপ',
  excited: 'উত্তেজনা',
  love: 'ভালোবাসা',
  suspense: 'রহস্য',
  inspire: 'অনুপ্রেরণা',
};

export const SPEAKER_LABELS_BN: Record<SpeakerId, string> = {
  narrator: 'বর্ণনাকারী',
  rafi: 'রাফি',
  mina: 'মিনা',
  dadu: 'দাদু',
  vet: 'ডাঃ কান্ত',
};

const EMOTION_STYLE_MAP: Record<EmotionId, string> = {
  calm: 'gentle, warm, steady Bangladeshi Bengali storytelling pace with soft natural pauses',
  happy: 'smiling, joyful, upbeat Bangladeshi Bengali voice radiating happiness and warmth',
  sad: 'soft, heartbroken, sorrowful Bangladeshi Bengali voice speaking slowly with tender grief',
  regret: 'deeply wistful, sighing, regretful Bangladeshi Bengali delivery conveying longing and remorse',
  excited: 'energetic, amazed, lively Bangladeshi Bengali voice with bright anticipation and punch',
  love: 'affectionate, tender, intimate Bangladeshi Bengali voice full of care and softness',
  suspense: 'hushed, tense, mysterious Bangladeshi Bengali pacing building quiet anticipation',
  inspire: 'proud, resolute, uplifting Bangladeshi Bengali delivery filled with courage and hope',
};

/**
 * Lightweight local Bengali emotion detector used when AI direction hasn't been fetched yet.
 */
export function detectEmotionLocal(text: string): { emotion: EmotionId; style: string } {
  const t = text;
  if (/আফসোস|আক্ষেপ|হায়|যদি আগে|ভুল করেছিলাম|অনুতাপ|পারলাম না|হারিয়ে ফেললাম|কেমন করে/.test(t)) {
    return { emotion: 'regret', style: EMOTION_STYLE_MAP.regret };
  }
  if (/কান্না|কাঁদ|দুঃখ|কষ্ট|অশ্রু|মারা|মৃত্যু|ব্যথা|একা|অসহায়|হতাশ|মন খারাপ|মনখারাপ|ভাঙা/.test(t)) {
    return { emotion: 'sad', style: EMOTION_STYLE_MAP.sad };
  }
  if (/ভালোবাস|মায়া|স্নেহ|আদর|হৃদয়|মমতা|জড়িয়ে|আলিঙ্গন|বুক/.test(t)) {
    return { emotion: 'love', style: EMOTION_STYLE_MAP.love };
  }
  if (/অবাক|হঠাৎ|অবিশ্বাস্য|দারুণ|ওয়াও|চমৎকার|উত্তেজ|!/.test(t)) {
    return { emotion: 'excited', style: EMOTION_STYLE_MAP.excited };
  }
  if (/খুশি|আনন্দ|হাসি|হেসে|উৎসব|অভিনন্দন|ঈদ|পূজা|মজা|জিত/.test(t)) {
    return { emotion: 'happy', style: EMOTION_STYLE_MAP.happy };
  }
  if (/স্বপ্ন|সাহস|সফল|বিজয়|জয়|গর্ব|অর্জন|বিশ্বাস|আশা|লক্ষ্য|পরিশ্রম/.test(t)) {
    return { emotion: 'inspire', style: EMOTION_STYLE_MAP.inspire };
  }
  if (/ভয়|অন্ধকার|রহস্য|চুপ|হুশিয়ার|সাবধান|শব্দ|ছায়া|বিপদ|ঝড়/.test(t)) {
    return { emotion: 'suspense', style: EMOTION_STYLE_MAP.suspense };
  }
  return { emotion: 'calm', style: EMOTION_STYLE_MAP.calm };
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Calls server-side /api/analyze-story in batches of 45 lines to produce
 * intelligent scene, character, speaker, and emotion/regret directions for every line!
 */
export async function analyzeStoryWithAI(
  lines: string[],
  signal?: AbortSignal,
  explainerMode = false
): Promise<{ directions: LineDirection[]; hookText: string; quiz?: QuizData }> {
  const batchSize = 45;
  const allDirections: LineDirection[] = [];
  let hookText = '';
  let quiz: QuizData | undefined;

  for (let offset = 0; offset < lines.length; offset += batchSize) {
    if (signal?.aborted) {
      throw new Error('বিশ্লেষণ বাতিল করা হয়েছে।');
    }
    const batch = lines.slice(offset, offset + batchSize);
    const response = await fetch('/api/analyze-story', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: batch, explainerMode }),
      signal,
    });

    let payload: {
      hookText?: string;
      quiz?: QuizData;
      directions?: LineDirection[];
      error?: string;
    } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      // Non-JSON error
    }

    if (!response.ok || !Array.isArray(payload.directions)) {
      throw new Error(
        payload.error || 'গল্প বিশ্লেষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    }

    if (offset === 0 && typeof payload.hookText === 'string' && payload.hookText.trim()) {
      hookText = payload.hookText.trim();
    }
    if (offset === 0 && payload.quiz?.question && Array.isArray(payload.quiz.options)) {
      quiz = payload.quiz;
    }

    for (const d of payload.directions) {
      allDirections.push({
        ...d,
        index: offset + d.index,
      });
    }
  }

  return { directions: allDirections, hookText, quiz };
}

export interface TtsChunkPlan {
  lineStart: number;
  lineEnd: number; // Exclusive
  lines: Array<{
    text: string;
    speaker: SpeakerId;
    emotion: EmotionId;
    style: string;
  }>;
}

/**
 * Packs split story lines into tight TTS batches so scenes NEVER drift from speech!
 * - For stories <= 15 lines: 1 line = 1 TTS request (100% exact millisecond line sync!)
 * - For longer stories (> 15 lines): tight batches of max 3 lines / ~220 chars.
 * Strips inline `[...]` / `(...)` directions & speaker prefixes from spoken text and
 * forwards them as English acting style instructions!
 */
export function buildTtsChunkPlan(
  rawLines: string[],
  lineMeta?: Array<{ speaker?: SpeakerId; emotion?: EmotionId; style?: string }>,
  maxChars = 220
): TtsChunkPlan[] {
  const nonEmptyCount = rawLines.filter((l) => l.trim().length > 0).length;
  const exactPerLine = nonEmptyCount <= 15;
  const maxLinesPerChunk = exactPerLine ? 1 : 3;

  const plans: TtsChunkPlan[] = [];
  let batch: TtsChunkPlan['lines'] = [];
  let batchStart = 0;
  let batchLen = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i].replace(/\s+/g, ' ').trim();
    if (!raw) continue;

    const parsed = parseScriptLine(raw);
    const spoken = parsed.spokenText.trim();
    if (!spoken) continue;

    const local = detectEmotionLocal(spoken);
    const meta = lineMeta?.[i];
    const combinedStyle = [parsed.styleHint, meta?.style || local.style]
      .filter(Boolean)
      .join('. ');

    const item = {
      text: spoken,
      speaker: parsed.speaker ?? meta?.speaker ?? ('narrator' as SpeakerId),
      emotion: parsed.emotion ?? meta?.emotion ?? local.emotion,
      style: combinedStyle || local.style,
    };

    if (
      batch.length > 0 &&
      (exactPerLine || batchLen + spoken.length + 2 > maxChars || batch.length >= maxLinesPerChunk)
    ) {
      plans.push({
        lineStart: batchStart,
        lineEnd: i,
        lines: batch,
      });
      batch = [item];
      batchStart = i;
      batchLen = spoken.length;
    } else {
      if (batch.length === 0) batchStart = i;
      batch.push(item);
      batchLen += spoken.length + (batch.length > 1 ? 2 : 0);
    }
  }

  if (batch.length > 0) {
    plans.push({
      lineStart: batchStart,
      lineEnd: rawLines.length,
      lines: batch,
    });
  }

  return plans;
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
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

function mixDownToMono(buffer: AudioBuffer): Float32Array {
  const len = buffer.length;
  const channels = buffer.numberOfChannels;
  if (channels === 1) return new Float32Array(buffer.getChannelData(0));
  const out = new Float32Array(len);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) out[i] += data[i];
  }
  for (let i = 0; i < len; i++) out[i] /= channels;
  return out;
}

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(input.length - 1, idx + 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

function summarizeChunkStyle(
  items: TtsChunkPlan['lines'],
  baseStyle: string,
  paceStyle: string
): string {
  const counts = new Map<EmotionId, number>();
  for (const it of items) {
    counts.set(it.emotion, (counts.get(it.emotion) ?? 0) + 1);
  }
  let top: EmotionId = 'calm';
  let maxC = 0;
  for (const [emo, c] of counts.entries()) {
    if (c > maxC) {
      maxC = c;
      top = emo;
    }
  }
  const emoStyle = items.length === 1 && items[0].style ? items[0].style : EMOTION_STYLE_MAP[top];
  return `${baseStyle} ${paceStyle}. Delivery: ${emoStyle}`.slice(0, 400);
}

export interface GenerateAiVoiceOptions {
  lines: string[];
  lineMeta?: Array<{ speaker?: SpeakerId; emotion?: EmotionId; style?: string }>;
  voiceId: AiVoicePresetId;
  voicePace?: VoicePace;
  signal: AbortSignal;
  onProgress: (completedChunks: number, totalChunks: number) => void;
}

/**
 * Generates expressive Bengali narration (single-voice OR multi-character auto cast!)
 * with emotion, sadness, regret, joy, inline script cues, and exact chunk anchors!
 */
export async function generateStoryAiVoice(opts: GenerateAiVoiceOptions): Promise<{
  blob: Blob;
  voiceLabel: string;
  chunkAnchors: ChunkAnchor[];
}> {
  const { lines, lineMeta, voiceId, voicePace = 'normal', signal, onProgress } = opts;
  const paceStyle =
    VOICE_PACE_OPTIONS.find((p) => p.id === voicePace)?.style ?? VOICE_PACE_OPTIONS[1].style;
  const plans = buildTtsChunkPlan(lines, lineMeta, 220);
  if (plans.length === 0) {
    throw new Error('ভয়েস তৈরির জন্য আগে একটি বাংলা গল্প লিখুন।');
  }

  const preset = AI_VOICE_PRESETS.find((p) => p.id === voiceId) ?? AI_VOICE_PRESETS[0];

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('আপনার ব্রাউজারে অডিও প্রসেসিং সুবিধা নেই।');
  }

  const ctx = new AudioCtx();
  const decodedSegments: Float32Array[] = [];
  let targetSampleRate = 24000;

  try {
    onProgress(0, plans.length);

    for (let i = 0; i < plans.length; i++) {
      if (signal.aborted) {
        throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
      }

      const plan = plans[i];
      const useMulti = Boolean(preset.isAutoCast);

      const bodyPayload = useMulti
        ? {
            mode: 'multi',
            segments: plan.lines.map((l) => ({
              speaker: l.speaker,
              text: l.text,
              style: `${paceStyle}. ${l.style}`.slice(0, 380),
            })),
            speakerVoices: {
              narrator: 'Kore',
              rafi: 'Puck',
              mina: 'Zephyr',
              dadu: 'Charon',
              vet: 'Fenrir',
            },
          }
        : {
            mode: 'single',
            text: plan.lines.map((l) => l.text).join('\n\n'),
            voice: preset.apiVoice,
            expressive: Boolean(preset.expressive),
            style: summarizeChunkStyle(plan.lines, preset.style, paceStyle),
          };

      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal,
      });

      let payload: { audioBase64?: string; mimeType?: string; error?: string } = {};
      try {
        payload = (await response.json()) as typeof payload;
      } catch {
        // Non-JSON upstream error
      }

      if (!response.ok || !payload.audioBase64) {
        throw new Error(
          payload.error || 'বাংলা AI ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
        );
      }

      const wavBytes = base64ToArrayBuffer(payload.audioBase64);
      const decoded = await ctx.decodeAudioData(wavBytes.slice(0));
      if (i === 0) targetSampleRate = decoded.sampleRate;

      const mono = mixDownToMono(decoded);
      decodedSegments.push(resampleLinear(mono, decoded.sampleRate, targetSampleRate));
      onProgress(i + 1, plans.length);
    }

    // Dramatic breath gaps: slightly longer pause before suspense/regret emotional beats
    const gapSampleCounts = plans.slice(0, -1).map((p, idx) => {
      const nextFirstEmo = plans[idx + 1]?.lines[0]?.emotion ?? p.lines[0]?.emotion;
      const sec = nextFirstEmo === 'suspense' || nextFirstEmo === 'regret' || nextFirstEmo === 'sad' ? 0.65 : 0.36;
      return Math.floor(targetSampleRate * sec);
    });
    const totalLength =
      decodedSegments.reduce((sum, seg) => sum + seg.length, 0) +
      gapSampleCounts.reduce((sum, g) => sum + g, 0);

    const merged = new Float32Array(totalLength);
    const chunkAnchors: ChunkAnchor[] = [];
    let cursor = 0;

    for (let i = 0; i < decodedSegments.length; i++) {
      const seg = decodedSegments[i];
      merged.set(seg, cursor);
      cursor += seg.length;
      const isLast = i === decodedSegments.length - 1;
      const thisGap = isLast ? 0 : gapSampleCounts[i];
      const endSec = (cursor + thisGap * 0.5) / targetSampleRate;

      chunkAnchors.push({
        lineStart: plans[i].lineStart,
        lineEnd: plans[i].lineEnd,
        startSec: i === 0 ? 0 : chunkAnchors[i - 1].endSec,
        endSec: isLast ? totalLength / targetSampleRate : endSec,
      });

      if (!isLast) cursor += thisGap;
    }

    const blob = encodeMonoWav(merged, targetSampleRate);
    return {
      blob,
      voiceLabel: `এআই-ভয়েস-${preset.label}.wav`,
      chunkAnchors,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
    }
    throw err;
  } finally {
    await ctx.close().catch(() => {});
  }
}
