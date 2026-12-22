import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared module-scope Gemini text client for Story Director (auto scene, character & emotion analysis)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated module-scope audio client (Gemini TTS requires v1beta)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const ALLOWED_SCENES = new Set([
  'river',
  'paddy',
  'sunrise',
  'night_sky',
  'rain_sad',
  'celebration',
  'lanterns',
  'road_walk',
  'study_desk',
  'hearts',
  'flag',
  'village_hut',
  'success_door',
  'friends',
  'monsoon_storm',
  'garden_flowers',
  'mountain_peak',
  'city_street',
  'ocean_beach',
  'forest_birds',
  'classroom',
  'train_journey',
  'tea_stall',
  'village_fair',
  'campfire',
  'clock_time',
  'flying_birds',
  'rainbow_meadow',
  'vet_clinic',
  'microscope_cell',
  'bacteria_virus',
  'vaccine_immune',
  'animal_anatomy',
  'livestock_farm',
  'poultry_farm',
  'dna_genetics',
  'science_lab',
  'diagram_board',
]);
const ALLOWED_CHARS = new Set(['rafi', 'mina', 'dadu', 'vet']);
const ALLOWED_SPEAKERS = new Set(['narrator', 'rafi', 'mina', 'dadu', 'vet']);
const ALLOWED_SHOTS = new Set(['wide', 'medium', 'closeup']);
const ALLOWED_SFX = new Set([
  'none',
  'rain',
  'thunder',
  'heartbeat',
  'celebration',
  'reveal',
  'science_blip',
  'flashback',
]);
const ALLOWED_EMOTIONS = new Set([
  'calm',
  'happy',
  'sad',
  'regret',
  'excited',
  'love',
  'suspense',
  'inspire',
]);
const ALLOWED_ACTIONS = new Set([
  'none',
  'explain',
  'vaccinate',
  'inspect',
  'study',
  'checkup',
  'walk',
  'cry',
  'celebrate',
  'think',
  'care',
  'call',
  'teach',
  'water_plant',
  'plant_tree',
  'cook',
  'eat',
  'drink',
  'sleep',
  'clean',
  'harvest',
  'feed_animal',
  'milk_cow',
  'give_medicine',
  'write',
  'fish',
  'swim',
  'play_sport',
  'pray',
  'gift',
  'drive',
  'build',
  'sing',
  'shop',
]);
const ALLOWED_CO_ROLES = new Set(['explain', 'listen', 'ask']);

const MAX_CHUNK_CHARS = 1800;
const MAX_MULTI_SEGMENTS = 24;
const MAX_ANALYZE_LINES = 60;

// Lightweight per-IP rate limit (allows long 20-minute stories while blocking abuse)
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQ = 200;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX_REQ) return false;
  bucket.count += 1;
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (now >= v.resetAt) rateBuckets.delete(k);
  }
}, RATE_WINDOW_MS).unref?.();

function sanitizeText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeMultilineText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractStatusCode(err: unknown): number {
  if (!err || typeof err !== 'object') return 500;
  const e = err as { status?: number; code?: number; message?: string };
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 600) return e.status;
  if (typeof e.code === 'number' && e.code >= 400 && e.code < 600) return e.code;
  const msg = String(e.message ?? '');
  if (/403|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/429|RESOURCE_EXHAUSTED/i.test(msg)) return 429;
  if (/400|INVALID_ARGUMENT|API_KEY_INVALID/i.test(msg)) return 400;
  if (/404|NOT_FOUND/i.test(msg)) return 404;
  return 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /per day|daily|limit:\s*\d+/i.test(msg);
}

function parseRetryWaitMs(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const h = msg.match(/(\d+)\s*h/i);
  const m = msg.match(/(\d+)\s*m/i);
  const s = msg.match(/(\d+)\s*s/i);
  const totalMs =
    (h ? Number(h[1]) * 3600000 : 0) +
    (m ? Number(m[1]) * 60000 : 0) +
    (s ? Number(s[1]) * 1000 : 0);
  if (totalMs > 0 && totalMs <= 48 * 3600000) return totalMs;
  return 60 * 60 * 1000;
}

function formatRetryWaitBn(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const h = msg.match(/(\d+)\s*h/i)?.[1];
  const m = msg.match(/(\d+)\s*m/i)?.[1];
  const bn = (n: string) => n.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  if (h && m) return `${bn(h)} ঘণ্টা ${bn(m)} মিনিট`;
  if (h) return `${bn(h)} ঘণ্টা`;
  if (m) return `${bn(m)} মিনিট`;
  return 'কিছু ঘণ্টা';
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = extractStatusCode(err);
      // Never retry daily quota exhaustion — failing immediately avoids 30-99s browser stalls!
      if (status === 429 || isDailyQuotaError(err)) throw err;
      const retryable = status === 500 || status === 502 || status === 503;
      if (!retryable || attempt === 1) throw err;
      await sleep(600 * (attempt + 1));
    }
  }
  throw lastErr;
}

interface MultiSegmentInput {
  speaker: string;
  text: string;
  style: string;
}

// Per-model daily quota cache so once a Free Tier daily cap (10 req/day) hits,
// subsequent requests return an honest Bengali message in <5ms instead of stalling 32-99s!
const modelExhaustedUntil: Record<string, { until: number; waitLabel: string }> = {};
let flashTtsCooldownUntil = process.env.ENABLE_FLASH_TTS === 'true' ? 0 : Number.MAX_SAFE_INTEGER;

function parseWavPcm(base64: string): { sampleRate: number; pcm: Buffer } | null {
  try {
    const buf = Buffer.from(base64, 'base64');
    if (buf.length < 44) return null;
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
      return null;
    }
    let offset = 12;
    let sampleRate = 24000;
    let channels = 1;
    let bitsPerSample = 16;
    let dataStart = -1;
    let dataSize = 0;
    while (offset + 8 <= buf.length) {
      const id = buf.toString('ascii', offset, offset + 4);
      const size = buf.readUInt32LE(offset + 4);
      const bodyStart = offset + 8;
      if (id === 'fmt ' && size >= 16 && bodyStart + 16 <= buf.length) {
        channels = buf.readUInt16LE(bodyStart + 2);
        sampleRate = buf.readUInt32LE(bodyStart + 4);
        bitsPerSample = buf.readUInt16LE(bodyStart + 14);
      } else if (id === 'data') {
        dataStart = bodyStart;
        dataSize = Math.min(size, buf.length - bodyStart);
        break;
      }
      offset = bodyStart + size + (size % 2);
    }
    if (dataStart < 0 || dataSize <= 0 || bitsPerSample !== 16) return null;
    let pcm = buf.subarray(dataStart, dataStart + dataSize);
    if (channels === 2) {
      const frames = Math.floor(pcm.length / 4);
      const mono = Buffer.allocUnsafe(frames * 2);
      for (let i = 0; i < frames; i++) {
        const l = pcm.readInt16LE(i * 4);
        const r = pcm.readInt16LE(i * 4 + 2);
        mono.writeInt16LE(Math.round((l + r) / 2), i * 2);
      }
      pcm = mono;
    }
    return { sampleRate, pcm };
  } catch {
    return null;
  }
}

function concatWavBase64(chunks: string[], gapMs = 260): { data: string; mimeType: string } {
  const parsed = chunks.map(parseWavPcm).filter((p): p is { sampleRate: number; pcm: Buffer } => Boolean(p));
  if (parsed.length === 0) throw new Error('EMPTY_AUDIO');
  if (parsed.length === 1) return { data: chunks[0], mimeType: 'audio/wav' };

  const sampleRate = parsed[0].sampleRate;
  const gapBytes = Math.floor((sampleRate * gapMs) / 1000) * 2;
  const gapBuf = Buffer.alloc(gapBytes);

  // Resample linearly if a later chunk has a different rate
  const normalized = parsed.map((item) => {
    if (item.sampleRate === sampleRate) return item.pcm;
    const inFrames = Math.floor(item.pcm.length / 2);
    const ratio = item.sampleRate / sampleRate;
    const outFrames = Math.max(1, Math.round(inFrames / ratio));
    const out = Buffer.allocUnsafe(outFrames * 2);
    for (let i = 0; i < outFrames; i++) {
      const idx = Math.min(inFrames - 1, Math.floor(i * ratio));
      out.writeInt16LE(item.pcm.readInt16LE(idx * 2), i * 2);
    }
    return out;
  });

  let totalDataBytes = 0;
  for (let i = 0; i < normalized.length; i++) {
    totalDataBytes += normalized[i].length;
    if (i < normalized.length - 1) totalDataBytes += gapBuf.length;
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + totalDataBytes, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(totalDataBytes, 40);

  const parts: Buffer[] = [header];
  for (let i = 0; i < normalized.length; i++) {
    parts.push(normalized[i]);
    if (i < normalized.length - 1) parts.push(gapBuf);
  }
  return { data: Buffer.concat(parts).toString('base64'), mimeType: 'audio/wav' };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label}_TIMEOUT`) as Error & { status?: number };
      err.status = 503;
      reject(err);
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

async function callSingleTtsModel(
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
  text: string,
  voice: string,
  style: string
) {
  const cachedLimit = modelExhaustedUntil[model];
  if (cachedLimit && Date.now() < cachedLimit.until) {
    const err = new Error(
      `429 Rate limit exceeded for model ${model} (limit: 10 requests per day on Free Tier). Retry in ${cachedLimit.waitLabel}.`
    ) as Error & { status?: number };
    err.status = 429;
    throw err;
  }

  try {
    const interaction = await withTimeout(
      audioAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'bn-BD',
              voice,
            },
          ],
        },
        store: false,
      }),
      12000,
      'GEMINI_TTS'
    );

    const audio = interaction.output_audio;
    if (!audio?.data) throw new Error('EMPTY_AUDIO');
    return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
  } catch (err) {
    if (isDailyQuotaError(err)) {
      modelExhaustedUntil[model] = {
        until: Date.now() + parseRetryWaitMs(err),
        waitLabel: formatRetryWaitBn(err),
      };
    } else if (err instanceof Error && err.message === 'GEMINI_TTS_TIMEOUT') {
      // Short 10-minute cooldown when Gemini hangs (almost always upstream 429 retry loop)
      modelExhaustedUntil[model] = {
        until: Date.now() + 10 * 60 * 1000,
        waitLabel: '১০ মিনিট',
      };
    }
    throw err;
  }
}

async function synthesizeSingleSpeaker(text: string, voice: string, style: string, expressive: boolean) {
  // Prefer fast, reliable gemini-3.8-flash-lite-tts so Bengali audio completes in ~2s!
  // Only try gemini-3.8-flash-tts if explicitly expressive AND not in rate-limit cooldown,
  // with instant fallback to flash-lite-tts on any 429/5xx error (never stalls 100s!).
  if (expressive && Date.now() >= flashTtsCooldownUntil) {
    try {
      return await callSingleTtsModel('gemini-3.8-flash-tts', text, voice, style);
    } catch (err) {
      const status = extractStatusCode(err);
      if (status === 429 || status === 503 || status === 500 || status === 502) {
        flashTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
        console.warn('[TTS] flash-tts rate-limited/unavailable, switching to flash-lite-tts for 10m');
      } else {
        throw err;
      }
    }
  }
  return await withRetry(() =>
    callSingleTtsModel('gemini-3.8-flash-lite-tts', text, voice, style)
  );
}

async function synthesizeMultiSpeakerLite(
  segments: MultiSegmentInput[],
  speakerVoiceMap: Record<string, string>
) {
  // Group consecutive segments belonging to the same speaker to minimize calls & preserve flow
  const grouped: Array<{ speaker: string; text: string; style: string }> = [];
  for (const seg of segments) {
    const prev = grouped[grouped.length - 1];
    if (prev && prev.speaker === seg.speaker && prev.text.length + seg.text.length < 700) {
      prev.text = `${prev.text}\n\n${seg.text}`;
    } else {
      grouped.push({ ...seg });
    }
  }

  const audioChunks: string[] = [];
  for (const grp of grouped) {
    const voice = speakerVoiceMap[grp.speaker] ?? 'Kore';
    const res = await withRetry(() =>
      callSingleTtsModel('gemini-3.8-flash-lite-tts', grp.text, voice, grp.style)
    );
    audioChunks.push(res.data);
  }
  return concatWavBase64(audioChunks, 260);
}

async function synthesizeMultiSpeaker(
  segments: MultiSegmentInput[],
  speakers: Array<{ speaker: string; voice: string }>
) {
  const model = 'gemini-3.8-flash-tts';
  const cachedLimit = modelExhaustedUntil[model];
  if (cachedLimit && Date.now() < cachedLimit.until) {
    const err = new Error(
      `429 Rate limit exceeded for model ${model} (limit: 10 requests per day on Free Tier). Retry in ${cachedLimit.waitLabel}.`
    ) as Error & { status?: number };
    err.status = 429;
    throw err;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model,
      input: segments.map((seg) => ({
        type: 'text' as const,
        text: `${seg.speaker}: ${seg.text}`,
        annotations: [
          {
            type: 'speech_metadata' as const,
            speaker: seg.speaker,
            style: seg.style,
          },
        ],
      })),
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: {
          speakers: speakers.map((sp) => ({
            speaker: sp.speaker,
            voice: sp.voice,
          })),
        },
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) throw new Error('EMPTY_AUDIO');
    return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
  } catch (err) {
    if (isDailyQuotaError(err)) {
      modelExhaustedUntil[model] = {
        until: Date.now() + parseRetryWaitMs(err),
        waitLabel: formatRetryWaitBn(err),
      };
    }
    throw err;
  }
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface NeuralVoiceConfig {
  voice: string;
  locale: string;
  fallbackVoice: string;
  fallbackLocale: string;
  baseRate: number;
  basePitch: number;
}

const NEURAL_SPEAKER_MAP: Record<string, NeuralVoiceConfig> = {
  narrator: {
    voice: 'bn-IN-TanishaaNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-NabanitaNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 0,
    basePitch: 0,
  },
  rafi: {
    voice: 'bn-IN-BashkarNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-PradeepNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 4,
    basePitch: 4,
  },
  mina: {
    voice: 'bn-IN-TanishaaNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-NabanitaNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 2,
    basePitch: 4,
  },
  dadu: {
    voice: 'bn-IN-BashkarNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-PradeepNeural',
    fallbackLocale: 'bn-BD',
    baseRate: -8,
    basePitch: -8,
  },
  vet: {
    voice: 'bn-IN-BashkarNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-PradeepNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 0,
    basePitch: -2,
  },
};

const NEURAL_API_VOICE_MAP: Record<string, NeuralVoiceConfig> = {
  Kore: NEURAL_SPEAKER_MAP.narrator,
  Zephyr: {
    voice: 'bn-IN-TanishaaNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-NabanitaNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 4,
    basePitch: 6,
  },
  Puck: NEURAL_SPEAKER_MAP.rafi,
  Charon: NEURAL_SPEAKER_MAP.dadu,
  Fenrir: {
    voice: 'bn-IN-BashkarNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-PradeepNeural',
    fallbackLocale: 'bn-BD',
    baseRate: -2,
    basePitch: -6,
  },
};

function styleToProsodyOffset(style: string): { rateDelta: number; pitchDelta: number } {
  const s = style.toLowerCase();
  let rateDelta = 0;
  let pitchDelta = 0;
  if (/slow|measured|gentle|soft|sad|sorrow|grief|regret|wistful|heartbroken/.test(s)) rateDelta -= 8;
  if (/brisk|fast|energetic|lively|excited|punchy|playful/.test(s)) rateDelta += 8;
  if (/deep|husky|authoritative|wise|older|grandfather|grave/.test(s)) pitchDelta -= 5;
  if (/bright|sweet|youthful|young|children|cheerful|smiling/.test(s)) pitchDelta += 4;
  if (/sad|sorrow|regret|whisper|hushed/.test(s)) pitchDelta -= 3;
  return { rateDelta, pitchDelta };
}

async function runEdgeTtsOnce(
  text: string,
  voice: string,
  locale: string,
  rateStr?: string,
  pitchStr?: string
): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
      voiceLocale: locale,
    });
    const safeText = escapeXml(text.replace(/\s+/g, ' ').trim());
    const opts = rateStr && pitchStr ? { rate: rateStr, pitch: pitchStr } : undefined;
    const { audioStream } = opts ? tts.toStream(safeText, opts) : tts.toStream(safeText);
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('EDGE_TTS_TIMEOUT')), 20000);
      audioStream.on('data', (d: Buffer) => chunks.push(d));
      audioStream.on('end', () => {
        clearTimeout(timer);
        resolve();
      });
      audioStream.on('error', (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    const out = Buffer.concat(chunks);
    if (out.length < 400) throw new Error('EDGE_TTS_EMPTY');
    return out;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

function splitForFreeTts(text: string, maxLen = 175): string[] {
  const normalized = text.replace(/\n+/g, '। ').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];
  const sentences = normalized.split(/(?<=[।?!.,;])\s+/);
  const out: string[] = [];
  let cur = '';
  for (const part of sentences) {
    if (!part) continue;
    if (cur && cur.length + part.length + 1 > maxLen) {
      out.push(cur.trim());
      cur = part;
    } else {
      cur = cur ? `${cur} ${part}` : part;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.flatMap((seg) => {
    if (seg.length <= maxLen) return [seg];
    const words = seg.split(' ');
    const sub: string[] = [];
    let buf = '';
    for (const w of words) {
      if (buf && buf.length + w.length + 1 > maxLen) {
        sub.push(buf);
        buf = w;
      } else {
        buf = buf ? `${buf} ${w}` : w;
      }
    }
    if (buf) sub.push(buf);
    return sub;
  });
}

async function synthesizeGoogleTranslateFallback(text: string): Promise<Buffer> {
  const chunks = splitForFreeTts(text, 175);
  const mp3Parts: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=bn&client=tw-ob&q=${encodeURIComponent(
      chunk
    )}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      },
    });
    if (!resp.ok) throw new Error(`GTTS_HTTP_${resp.status}`);
    const arr = Buffer.from(await resp.arrayBuffer());
    if (arr.length < 200) throw new Error('GTTS_EMPTY');
    mp3Parts.push(arr);
  }
  return Buffer.concat(mp3Parts);
}

async function synthesizeFreeNeuralBengali(
  text: string,
  cfg: NeuralVoiceConfig,
  style: string
): Promise<{ data: string; mimeType: string; provider: 'neural_free' | 'gtts_free' }> {
  const { rateDelta, pitchDelta } = styleToProsodyOffset(style);
  const ratePct = Math.max(-22, Math.min(22, cfg.baseRate + rateDelta));
  const pitchHz = Math.max(-14, Math.min(12, cfg.basePitch + pitchDelta));
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${pitchHz}Hz`;

  // Split very long passages into ~450-char slices for stable WebSocket synthesis
  const slices = splitForFreeTts(text, 450);
  const audioParts: Buffer[] = [];

  try {
    for (const slice of slices) {
      let buf: Buffer | null = null;
      const attempts: Array<() => Promise<Buffer>> = [
        () => runEdgeTtsOnce(slice, cfg.voice, cfg.locale, rateStr, pitchStr),
        () => runEdgeTtsOnce(slice, cfg.voice, cfg.locale),
        () => runEdgeTtsOnce(slice, cfg.fallbackVoice, cfg.fallbackLocale),
      ];
      let lastErr: unknown;
      for (const fn of attempts) {
        try {
          buf = await fn();
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!buf) throw lastErr ?? new Error('EDGE_ALL_FAILED');
      audioParts.push(buf);
    }
    return {
      data: Buffer.concat(audioParts).toString('base64'),
      mimeType: 'audio/mpeg',
      provider: 'neural_free',
    };
  } catch (edgeErr) {
    console.warn('[Free Neural TTS fallback -> gTTS]', edgeErr instanceof Error ? edgeErr.message : String(edgeErr));
    const gttsBuf = await synthesizeGoogleTranslateFallback(text);
    return {
      data: gttsBuf.toString('base64'),
      mimeType: 'audio/mpeg',
      provider: 'gtts_free',
    };
  }
}

async function synthesizeFreeMultiSpeaker(
  segments: MultiSegmentInput[]
): Promise<{ data: string; mimeType: string; provider: 'neural_free' | 'gtts_free' }> {
  // Group consecutive same-speaker turns so conversation stays smooth and fast
  const grouped: Array<{ speaker: string; text: string; style: string }> = [];
  for (const seg of segments) {
    const prev = grouped[grouped.length - 1];
    if (prev && prev.speaker === seg.speaker && prev.text.length + seg.text.length < 480) {
      prev.text = `${prev.text} ${seg.text}`;
    } else {
      grouped.push({ ...seg });
    }
  }

  const parts: Buffer[] = [];
  let usedProvider: 'neural_free' | 'gtts_free' = 'neural_free';
  for (const grp of grouped) {
    const cfg = NEURAL_SPEAKER_MAP[grp.speaker] ?? NEURAL_SPEAKER_MAP.narrator;
    const res = await synthesizeFreeNeuralBengali(grp.text, cfg, grp.style);
    if (res.provider === 'gtts_free') usedProvider = 'gtts_free';
    parts.push(Buffer.from(res.data, 'base64'));
  }
  return {
    data: Buffer.concat(parts).toString('base64'),
    mimeType: 'audio/mpeg',
    provider: usedProvider,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, ttsConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  /**
   * AI Story Director: reads Bengali story lines and returns exact sceneId,
   * characterId, speaking role, emotion (joy/sadness/regret/love/excitement/suspense/inspire/calm),
   * and expressive voice-acting direction for every single line!
   */
  app.post('/api/analyze-story', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'সার্ভারে AI API কী সেট করা নেই। Settings > Secrets প্যানেল যাচাই করুন।',
      });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'অনেকগুলো অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
      });
      return;
    }

    const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    const lines = rawLines
      .slice(0, MAX_ANALYZE_LINES)
      .map((item: unknown) => (typeof item === 'string' ? sanitizeText(item).slice(0, 260) : ''))
      .filter((s: string) => s.length > 0);

    if (lines.length === 0) {
      res.status(400).json({ error: 'বিশ্লেষণের জন্য বাংলা গল্পের লাইন দিন।' });
      return;
    }

    const explainerMode = Boolean(req.body?.explainerMode);
    const numbered = lines.map((line: string, i: number) => `${i}: ${line}`).join('\n');

    const systemInstruction = `You are a master Bangladeshi Bengali animated story director, science/veterinary (DVM) visual educator, and voice-acting coach.
${explainerMode ? 'EXPLAINER MODE IS ON: Make complex science, biology, agriculture, and veterinary medicine (DVM) topics crystal clear and easy for everyone to understand. Prefer the "vet" character (Dr. Kanto, a DVM doctor in a white lab coat), educational science scenes (vet_clinic, microscope_cell, bacteria_virus, vaccine_immune, animal_anatomy, livestock_farm, poultry_farm, dna_genetics, science_lab, diagram_board), crisp friendly teacher voice-acting, and short Bengali keyTerm callouts!' : ''}
First create "hookText": a short, gripping 5-9 word Bengali curiosity hook question/line for the first 3 seconds of Facebook/YouTube Reels (e.g., "জানেন কি ভ্যাকসিন শরীরে কীভাবে কাজ করে?").
Also create "quiz": a fun, simple 1-question Bengali quiz based on the story/science lesson with:
- question: short Bengali question
- options: array of EXACTLY 3 short Bengali choices
- correctIndex: 0, 1, or 2
Then for each numbered line return an item in "directions" with:
- index: line number (0..N-1)
- sceneId: best scene ID from: river, paddy, sunrise, night_sky, rain_sad, celebration, lanterns, road_walk, study_desk, hearts, flag, village_hut, success_door, friends, monsoon_storm, garden_flowers, mountain_peak, city_street, ocean_beach, forest_birds, classroom, train_journey, tea_stall, village_fair, campfire, clock_time, flying_birds, rainbow_meadow, vet_clinic, microscope_cell, bacteria_virus, vaccine_immune, animal_anatomy, livestock_farm, poultry_farm, dna_genetics, science_lab, diagram_board
- characterId: rafi (young boy/student), mina (girl/woman/mother), dadu (elder/farmer/grandfather), or vet (DVM doctor/science teacher with white coat & stethoscope). CRITICAL: if "speaker" is a character (not "narrator"), characterId MUST equal speaker so THAT exact character speaks and acts on screen!
- speaker: narrator, rafi, mina, dadu, or vet
- emotion: calm, happy, sad, regret, excited, love, suspense, or inspire
- shot: camera framing — wide (landscapes/establishing), medium (general action/science), or closeup (emotional lines, twists, quotes)
- sfx: best sound effect — none, rain, thunder, heartbeat, celebration, reveal, science_blip, or flashback
- action: EXACT literal physical action matching what is spoken in this line — none, explain, vaccinate, inspect, study, checkup, walk, cry, celebrate, think, care, call, teach, water_plant (pouring water on plant), plant_tree (planting sapling), cook (cooking pot over fire), eat (eating rice/food), drink (drinking water/milk), sleep (sleeping Zzz), clean (sweeping/cleaning), harvest (cutting paddy/crops), feed_animal (feeding cow/animal), milk_cow (milking cow), give_medicine (giving syrup/medicine), write (writing notebook), fish (fishing rod), swim (swimming), play_sport (playing football/sports), pray (praying), gift (giving gift), drive (driving), build (hammering/building), sing (singing mic), or shop (market shopping).
- coCharacterId: auto-add a second helper/companion character when it makes the story or explanation clearer (MUST differ from characterId, or "none"): rafi, mina, dadu, vet, or none. Example: if a farmer/boy has a question or a science/health/DVM scene has no vet yet, set coCharacterId="vet" and coCharacterRole="explain"! If two characters interact, set the second character as "listen" or "ask".
- coCharacterRole: explain, listen, or ask
- stepLabel: optional 1-2 word Bengali flow marker if the line is part of an explanation or sequence (e.g., "ধাপ ১", "ধাপ ২", "কারণ", "ফলাফল", "সতর্কতা", "সমাধান"). Empty string otherwise.
- keyTerm: if the line teaches a science/veterinary/important concept, write a short 2-5 word Bengali takeaway badge (e.g., "অ্যান্টিবডি = শরীরের সৈনিক" or "কোষ = জীবের একক"). Empty string otherwise.
- compareLeftTitle / compareLeftText / compareRightTitle / compareRightText: ONLY fill these when the line contrasts two things (e.g., before vs after, without vaccine vs with vaccine, sick vs healthy); leave empty strings otherwise.
- flowSteps: optional array of 2-4 very short Bengali words/phrases when the line explains a step-by-step chain (e.g., ["ভাইরাস প্রবেশ", "জ্বর", "পরীক্ষা", "টিকা"]). Empty array otherwise.
- style: concise 8-16 word ENGLISH voice-acting direction describing pacing, breath, warmth, sighs, regret (আক্ষেপ), sorrow, joy, suspense whisper, or clear teacher emphasis.`;

    try {
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `Analyze these Bengali lines and return the JSON object with hookText and directions:\n\n${numbered}`,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                hookText: { type: 'string' },
                quiz: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                  },
                },
                directions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      index: { type: 'integer' },
                      sceneId: { type: 'string' },
                      characterId: { type: 'string' },
                      speaker: { type: 'string' },
                      emotion: { type: 'string' },
                      shot: { type: 'string' },
                      sfx: { type: 'string' },
                      action: { type: 'string' },
                      coCharacterId: { type: 'string' },
                      coCharacterRole: { type: 'string' },
                      stepLabel: { type: 'string' },
                      keyTerm: { type: 'string' },
                      compareLeftTitle: { type: 'string' },
                      compareLeftText: { type: 'string' },
                      compareRightTitle: { type: 'string' },
                      compareRightText: { type: 'string' },
                      flowSteps: { type: 'array', items: { type: 'string' } },
                      style: { type: 'string' },
                    },
                    required: [
                      'index',
                      'sceneId',
                      'characterId',
                      'speaker',
                      'emotion',
                      'shot',
                      'sfx',
                      'action',
                      'coCharacterId',
                      'style',
                    ],
                  },
                },
              },
              required: ['hookText', 'directions'],
            },
          },
          store: false,
        })
      );

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson) as Record<string, unknown> | unknown[];
      const hookText =
        parsed && !Array.isArray(parsed) && typeof parsed.hookText === 'string'
          ? sanitizeText(parsed.hookText).slice(0, 90)
          : '';
      const rawQuiz =
        parsed && !Array.isArray(parsed) && parsed.quiz && typeof parsed.quiz === 'object'
          ? (parsed.quiz as Record<string, unknown>)
          : null;
      const quizOptions =
        rawQuiz && Array.isArray(rawQuiz.options)
          ? rawQuiz.options
              .map((o) => (typeof o === 'string' ? sanitizeText(o).slice(0, 64) : ''))
              .filter(Boolean)
              .slice(0, 3)
          : [];
      const quiz =
        rawQuiz && typeof rawQuiz.question === 'string' && quizOptions.length >= 2
          ? {
              question: sanitizeText(rawQuiz.question).slice(0, 120),
              options: quizOptions,
              correctIndex:
                typeof rawQuiz.correctIndex === 'number' &&
                rawQuiz.correctIndex >= 0 &&
                rawQuiz.correctIndex < quizOptions.length
                  ? Math.floor(rawQuiz.correctIndex)
                  : 0,
            }
          : undefined;

      const arr = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.directions)
        ? parsed.directions
        : [];

      const directions = arr
        .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
        .map((d, fallbackIdx) => {
          const idx =
            typeof d.index === 'number' && d.index >= 0 && d.index < lines.length
              ? Math.floor(d.index)
              : fallbackIdx;
          const sceneId =
            typeof d.sceneId === 'string' && ALLOWED_SCENES.has(d.sceneId)
              ? d.sceneId
              : explainerMode
              ? 'diagram_board'
              : 'sunrise';
          const speaker =
            typeof d.speaker === 'string' && ALLOWED_SPEAKERS.has(d.speaker)
              ? d.speaker
              : 'narrator';
          const rawChar =
            typeof d.characterId === 'string' && ALLOWED_CHARS.has(d.characterId)
              ? d.characterId
              : explainerMode
              ? 'vet'
              : 'rafi';
          // Strict speaker-to-character alignment when a character speaks!
          const characterId = speaker !== 'narrator' && ALLOWED_CHARS.has(speaker) ? speaker : rawChar;
          const emotion =
            typeof d.emotion === 'string' && ALLOWED_EMOTIONS.has(d.emotion) ? d.emotion : 'calm';
          const shot =
            typeof d.shot === 'string' && ALLOWED_SHOTS.has(d.shot) ? d.shot : 'medium';
          const sfx =
            typeof d.sfx === 'string' && ALLOWED_SFX.has(d.sfx) ? d.sfx : 'none';
          const keyTerm =
            typeof d.keyTerm === 'string' ? sanitizeText(d.keyTerm).slice(0, 56) : '';
          const action =
            typeof d.action === 'string' && ALLOWED_ACTIONS.has(d.action) ? d.action : 'none';
          const rawCoChar =
            typeof d.coCharacterId === 'string' &&
            (d.coCharacterId === 'none' || ALLOWED_CHARS.has(d.coCharacterId))
              ? d.coCharacterId
              : 'none';
          const coCharacterId = rawCoChar === characterId ? 'none' : rawCoChar;
          const coCharacterRole =
            typeof d.coCharacterRole === 'string' && ALLOWED_CO_ROLES.has(d.coCharacterRole)
              ? d.coCharacterRole
              : coCharacterId === 'vet'
              ? 'explain'
              : 'listen';
          const stepLabel =
            typeof d.stepLabel === 'string' ? sanitizeText(d.stepLabel).slice(0, 28) : '';
          const leftText =
            typeof d.compareLeftText === 'string' ? sanitizeText(d.compareLeftText).slice(0, 64) : '';
          const rightText =
            typeof d.compareRightText === 'string' ? sanitizeText(d.compareRightText).slice(0, 64) : '';
          const compare =
            leftText && rightText
              ? {
                  leftTitle:
                    typeof d.compareLeftTitle === 'string' && d.compareLeftTitle.trim()
                      ? sanitizeText(d.compareLeftTitle).slice(0, 28)
                      : 'আগে / ছাড়া',
                  leftText,
                  rightTitle:
                    typeof d.compareRightTitle === 'string' && d.compareRightTitle.trim()
                      ? sanitizeText(d.compareRightTitle).slice(0, 28)
                      : 'পরে / সমাধান',
                  rightText,
                }
              : undefined;
          const flowSteps = Array.isArray(d.flowSteps)
            ? d.flowSteps
                .map((s) => (typeof s === 'string' ? sanitizeText(s).slice(0, 24) : ''))
                .filter(Boolean)
                .slice(0, 4)
            : [];
          const style =
            typeof d.style === 'string' && d.style.trim().length > 0
              ? sanitizeText(d.style).slice(0, 160)
              : 'Warm, expressive Bangladeshi Bengali storyteller with clear natural pauses.';
          return {
            index: idx,
            sceneId,
            characterId,
            speaker,
            emotion,
            shot,
            sfx,
            action,
            coCharacterId,
            coCharacterRole,
            stepLabel,
            keyTerm,
            compare,
            flowSteps: flowSteps.length >= 2 ? flowSteps : undefined,
            style,
          };
        })
        .slice(0, lines.length);

      res.json({ hookText, quiz, directions });
    } catch (err) {
      const status = extractStatusCode(err);
      console.error('[Analyze error]', err instanceof Error ? err.message : String(err));
      if (status === 403 || status === 400) {
        res.status(status).json({
          error: 'AI গল্প বিশ্লেষণে API কী বা অনুমতির সমস্যা হয়েছে। Settings > Secrets প্যানেল যাচাই করুন।',
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error: 'AI সার্ভিসের সীমা সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
        });
        return;
      }
      res.status(502).json({
        error: 'গল্প বিশ্লেষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }
  });

  /**
   * Expressive Bengali TTS:
   * - Single-speaker mode (default fast `gemini-3.8-flash-lite-tts` or expressive `gemini-3.8-flash-tts`)
   * - Multi-speaker mode (`gemini-3.8-flash-tts` where narrator, Rafi, Mina, and Dadu speak with distinct voices & emotions!)
   */
  app.post('/api/tts', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'অনেকগুলো ভয়েস অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
      });
      return;
    }

    const mode = req.body?.mode === 'multi' ? 'multi' : 'single';
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);

    if (mode === 'multi') {
      const rawSegments = Array.isArray(req.body?.segments) ? req.body.segments : [];
      const segments: MultiSegmentInput[] = rawSegments
        .slice(0, MAX_MULTI_SEGMENTS)
        .map((s: unknown) => {
          const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
          const speaker =
            typeof obj.speaker === 'string' && ALLOWED_SPEAKERS.has(obj.speaker)
              ? obj.speaker
              : 'narrator';
          const text = typeof obj.text === 'string' ? sanitizeText(obj.text) : '';
          const style =
            typeof obj.style === 'string' && obj.style.trim()
              ? sanitizeText(obj.style).slice(0, 420)
              : 'Warm, expressive Bangladeshi Bengali storytelling with natural emotion.';
          return { speaker, text, style };
        })
        .filter((s: MultiSegmentInput) => s.text.length > 0);

      if (segments.length === 0) {
        res.status(400).json({ error: 'ভয়েস তৈরির জন্য বাংলা লেখা দিন।' });
        return;
      }
      const totalChars = segments.reduce((sum, s) => sum + s.text.length, 0);
      if (totalChars > MAX_CHUNK_CHARS) {
        res.status(400).json({ error: `একটি অংশে সর্বোচ্চ ${MAX_CHUNK_CHARS} অক্ষর পাঠানো যায়।` });
        return;
      }

      const speakerVoiceMap: Record<string, string> = {
        narrator: 'Kore',
        rafi: 'Puck',
        mina: 'Zephyr',
        dadu: 'Charon',
        vet: 'Fenrir',
      };
      if (req.body?.speakerVoices && typeof req.body.speakerVoices === 'object') {
        const custom = req.body.speakerVoices as Record<string, unknown>;
        for (const sp of Object.keys(speakerVoiceMap)) {
          const v = custom[sp];
          if (typeof v === 'string' && ALLOWED_VOICES.has(v)) {
            speakerVoiceMap[sp] = v;
          }
        }
      }

      const uniqueSpeakerIds = Array.from(new Set(segments.map((s) => s.speaker)));

      // Try Gemini first when key is set and quota is available; auto-fallback to FREE unlimited Neural Bengali!
      if (hasGeminiKey) {
        try {
          let result: { data: string; mimeType: string };
          if (uniqueSpeakerIds.length === 1) {
            result = await synthesizeSingleSpeaker(
              segments.map((s) => s.text).join('\n\n'),
              speakerVoiceMap[uniqueSpeakerIds[0]] ?? 'Kore',
              `${segments[0].style} Leave a clear natural pause at every paragraph break.`,
              false
            );
          } else {
            try {
              if (Date.now() < flashTtsCooldownUntil) {
                throw Object.assign(new Error('COOLDOWN'), { status: 429 });
              }
              result = await synthesizeMultiSpeaker(
                segments,
                uniqueSpeakerIds.map((sp) => ({
                  speaker: sp,
                  voice: speakerVoiceMap[sp] ?? 'Kore',
                }))
              );
            } catch (multiErr) {
              const st = extractStatusCode(multiErr);
              if (st === 429 || st === 503 || st === 500 || st === 502) {
                flashTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
              }
              result = await synthesizeMultiSpeakerLite(segments, speakerVoiceMap);
            }
          }
          res.json({
            audioBase64: result.data,
            mimeType: result.mimeType,
            provider: 'gemini',
          });
          return;
        } catch (gemErr) {
          console.warn('[TTS multi -> free Neural backup]', gemErr instanceof Error ? gemErr.message : String(gemErr));
        }
      }

      try {
        const backup = await synthesizeFreeMultiSpeaker(segments);
        res.json({
          audioBase64: backup.data,
          mimeType: backup.mimeType,
          provider: backup.provider,
        });
        return;
      } catch (err) {
        console.error('[TTS backup error]', err instanceof Error ? err.message : String(err));
        res.status(502).json({
          error: 'ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন অথবা মাইক/MP3 ব্যবহার করুন।',
        });
        return;
      }
    }

    // Single-speaker mode
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = sanitizeMultilineText(rawText);
    if (!text) {
      res.status(400).json({ error: 'ভয়েস তৈরির জন্য বাংলা লেখা দিন।' });
      return;
    }
    if (text.length > MAX_CHUNK_CHARS) {
      res.status(400).json({
        error: `একটি অংশে সর্বোচ্চ ${MAX_CHUNK_CHARS} অক্ষর পাঠানো যায়।`,
      });
      return;
    }

    const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';
    const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Kore';
    const expressive = Boolean(req.body?.expressive);

    const rawStyle = typeof req.body?.style === 'string' ? req.body.style.trim() : '';
    const style =
      rawStyle.length > 0 && rawStyle.length <= 420
        ? sanitizeText(rawStyle)
        : rawStyle.length > 420
        ? sanitizeText(rawStyle).slice(0, 420)
        : 'Warm, natural, expressive Bangladeshi Bengali storyteller speaking clearly at a gentle, engaging pace.';

    if (hasGeminiKey) {
      try {
        const result = await synthesizeSingleSpeaker(text, voice, style, expressive);
        res.json({
          audioBase64: result.data,
          mimeType: result.mimeType,
          provider: 'gemini',
        });
        return;
      } catch (gemErr) {
        console.warn('[TTS single -> free Neural backup]', gemErr instanceof Error ? gemErr.message : String(gemErr));
      }
    }

    try {
      const cfg = NEURAL_API_VOICE_MAP[voice] ?? NEURAL_SPEAKER_MAP.narrator;
      const backup = await synthesizeFreeNeuralBengali(text, cfg, style);
      res.json({
        audioBase64: backup.data,
        mimeType: backup.mimeType,
        provider: backup.provider,
      });
    } catch (err) {
      console.error('[TTS backup error]', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন অথবা মাইক/MP3 ব্যবহার করুন।',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API রুট পাওয়া যায়নি।' });
          return;
        }
        res.sendFile(indexHtml);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`গল্প থেকে ভিডিও সার্ভার চালু হয়েছে: http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
