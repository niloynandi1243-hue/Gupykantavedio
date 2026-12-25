import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import os from 'node:os';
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

const MAX_CHUNK_CHARS = 2800;
const MAX_MULTI_SEGMENTS = 36;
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

// Persistent daily quota tracker (survives server restarts, syncs immediately on upstream 429)
const GEMINI_FLASH_DAILY_LIMIT = 10;
const GEMINI_LITE_DAILY_LIMIT = 10;
const QUOTA_FILE_PATH = path.join(os.tmpdir(), 'golpo_tts_quota_v1.json');

interface PersistedQuotaModel {
  used: number;
  exhaustedUntil: number;
  blockedReason: 'none' | 'daily' | 'cooldown';
}

interface PersistedQuotaState {
  dayKey: string;
  flash: PersistedQuotaModel;
  lite: PersistedQuotaModel;
}

function getUtcDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getNextUtcMidnightMs(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

function formatDurationBnFromMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'এখনই';
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const bn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  if (h > 0 && m > 0) return `${bn(h)} ঘণ্টা ${bn(m)} মিনিট`;
  if (h > 0) return `${bn(h)} ঘণ্টা`;
  return `${bn(m)} মিনিট`;
}

function createFreshQuotaState(dayKey = getUtcDayKey()): PersistedQuotaState {
  return {
    dayKey,
    flash: { used: 0, exhaustedUntil: 0, blockedReason: 'none' },
    lite: { used: 0, exhaustedUntil: 0, blockedReason: 'none' },
  };
}

function loadQuotaState(): PersistedQuotaState {
  const today = getUtcDayKey();
  try {
    if (fs.existsSync(QUOTA_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE_PATH, 'utf8')) as Partial<PersistedQuotaState>;
      if (parsed?.dayKey === today && parsed.flash && parsed.lite) {
        return {
          dayKey: today,
          flash: {
            used: Math.max(0, Number(parsed.flash.used) || 0),
            exhaustedUntil: Math.max(0, Number(parsed.flash.exhaustedUntil) || 0),
            blockedReason:
              parsed.flash.blockedReason === 'daily' || parsed.flash.blockedReason === 'cooldown'
                ? parsed.flash.blockedReason
                : 'none',
          },
          lite: {
            used: Math.max(0, Number(parsed.lite.used) || 0),
            exhaustedUntil: Math.max(0, Number(parsed.lite.exhaustedUntil) || 0),
            blockedReason:
              parsed.lite.blockedReason === 'daily' || parsed.lite.blockedReason === 'cooldown'
                ? parsed.lite.blockedReason
                : 'none',
          },
        };
      }
    }
  } catch {
    // ignore corrupt temp cache
  }
  return createFreshQuotaState(today);
}

let quotaState: PersistedQuotaState = loadQuotaState();

function persistQuotaState(): void {
  try {
    fs.writeFileSync(QUOTA_FILE_PATH, JSON.stringify(quotaState), 'utf8');
  } catch {
    // ignore write failures
  }
}

function syncQuotaDay(): void {
  const today = getUtcDayKey();
  if (quotaState.dayKey !== today) {
    quotaState = createFreshQuotaState(today);
    persistQuotaState();
  }
  const now = Date.now();
  if (quotaState.flash.exhaustedUntil > 0 && now >= quotaState.flash.exhaustedUntil) {
    quotaState.flash.exhaustedUntil = 0;
    quotaState.flash.blockedReason = 'none';
  }
  if (quotaState.lite.exhaustedUntil > 0 && now >= quotaState.lite.exhaustedUntil) {
    quotaState.lite.exhaustedUntil = 0;
    quotaState.lite.blockedReason = 'none';
  }
}

function recordModelSuccess(model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts'): void {
  syncQuotaDay();
  const key = model === 'gemini-3.8-flash-tts' ? 'flash' : 'lite';
  const limit = key === 'flash' ? GEMINI_FLASH_DAILY_LIMIT : GEMINI_LITE_DAILY_LIMIT;
  quotaState[key].used = Math.min(limit, quotaState[key].used + 1);
  persistQuotaState();
}

function recordModelBlocked(
  model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts',
  untilMs: number,
  reason: 'daily' | 'cooldown'
): void {
  syncQuotaDay();
  const key = model === 'gemini-3.8-flash-tts' ? 'flash' : 'lite';
  const limit = key === 'flash' ? GEMINI_FLASH_DAILY_LIMIT : GEMINI_LITE_DAILY_LIMIT;
  quotaState[key].exhaustedUntil = Math.max(quotaState[key].exhaustedUntil, untilMs);
  quotaState[key].blockedReason = reason;
  if (reason === 'daily') {
    quotaState[key].used = limit;
  }
  persistQuotaState();
}

function buildQuotaStatus() {
  syncQuotaDay();
  const now = Date.now();
  const hasKey = Boolean(process.env.GEMINI_API_KEY);
  const buildEntry = (
    key: 'flash' | 'lite',
    limit: number,
    modelName: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts'
  ) => {
    const slot = quotaState[key];
    const cachedBlock = modelExhaustedUntil[modelName];
    const cooldownBlock = key === 'flash' && now < flashTtsCooldownUntil ? flashTtsCooldownUntil : 0;
    const effectiveUntil = Math.max(
      slot.exhaustedUntil > now ? slot.exhaustedUntil : 0,
      cachedBlock && cachedBlock.until > now ? cachedBlock.until : 0,
      cooldownBlock
    );
    const blocked = !hasKey || effectiveUntil > now;
    const blockedReason: 'none' | 'daily' | 'cooldown' | 'no_key' = !hasKey
      ? 'no_key'
      : effectiveUntil > now
      ? slot.blockedReason === 'daily' || (cachedBlock && cachedBlock.until > now && slot.used >= limit)
        ? 'daily'
        : 'cooldown'
      : 'none';
    const remaining = !hasKey
      ? 0
      : blockedReason === 'daily'
      ? 0
      : Math.max(0, limit - slot.used);
    const resetAtMs = !hasKey
      ? null
      : effectiveUntil > now
      ? effectiveUntil
      : slot.used > 0
      ? getNextUtcMidnightMs(now)
      : null;
    const resetInLabelBn = !hasKey
      ? 'API কী সেট নেই'
      : effectiveUntil > now
      ? formatDurationBnFromMs(effectiveUntil - now)
      : 'এখনই';
    return {
      used: Math.min(limit, slot.used),
      limit,
      remaining,
      ready: hasKey && !blocked && remaining > 0,
      blockedReason,
      resetAtMs,
      resetInLabelBn,
    };
  };

  const flash = buildEntry('flash', GEMINI_FLASH_DAILY_LIMIT, 'gemini-3.8-flash-tts');
  const lite = buildEntry('lite', GEMINI_LITE_DAILY_LIMIT, 'gemini-3.8-flash-lite-tts');
  const totalLimit = flash.limit + lite.limit;
  const totalUsed = flash.used + lite.used;
  const totalRemaining = flash.remaining + lite.remaining;
  const candidates = [flash.resetAtMs, lite.resetAtMs].filter((x): x is number => typeof x === 'number' && x > now);
  const nextResetAtMs =
    flash.ready || lite.ready ? null : candidates.length > 0 ? Math.min(...candidates) : getNextUtcMidnightMs(now);
  const nextResetInLabelBn =
    flash.ready || lite.ready
      ? 'এখনই তৈরি করতে পারবেন'
      : !hasKey
      ? 'API কী সেট নেই'
      : formatDurationBnFromMs((nextResetAtMs ?? getNextUtcMidnightMs(now)) - now);

  return {
    flash,
    lite,
    totalUsed,
    totalLimit,
    totalRemaining,
    nextResetAtMs,
    nextResetInLabelBn,
    freeUnlimited: true,
    dayKey: quotaState.dayKey,
  };
}

// Persistent daily quota tracker (survives server restarts, syncs immediately on upstream 429)
const GEMINI_FLASH_DAILY_LIMIT = 10;
const GEMINI_LITE_DAILY_LIMIT = 10;
const QUOTA_FILE_PATH = path.join(os.tmpdir(), 'golpo_tts_quota_v1.json');

interface PersistedQuotaModel {
  used: number;
  exhaustedUntil: number;
  blockedReason: 'none' | 'daily' | 'cooldown';
}

interface PersistedQuotaState {
  dayKey: string;
  flash: PersistedQuotaModel;
  lite: PersistedQuotaModel;
}

function getUtcDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getNextUtcMidnightMs(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

function formatDurationBnFromMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'এখনই';
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const bn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  if (h > 0 && m > 0) return `${bn(h)} ঘণ্টা ${bn(m)} মিনিট`;
  if (h > 0) return `${bn(h)} ঘণ্টা`;
  return `${bn(m)} মিনিট`;
}

function createFreshQuotaState(dayKey = getUtcDayKey()): PersistedQuotaState {
  return {
    dayKey,
    flash: { used: 0, exhaustedUntil: 0, blockedReason: 'none' },
    lite: { used: 0, exhaustedUntil: 0, blockedReason: 'none' },
  };
}

function loadQuotaState(): PersistedQuotaState {
  const today = getUtcDayKey();
  try {
    if (fs.existsSync(QUOTA_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE_PATH, 'utf8')) as Partial<PersistedQuotaState>;
      if (parsed?.dayKey === today && parsed.flash && parsed.lite) {
        return {
          dayKey: today,
          flash: {
            used: Math.max(0, Number(parsed.flash.used) || 0),
            exhaustedUntil: Math.max(0, Number(parsed.flash.exhaustedUntil) || 0),
            blockedReason:
              parsed.flash.blockedReason === 'daily' || parsed.flash.blockedReason === 'cooldown'
                ? parsed.flash.blockedReason
                : 'none',
          },
          lite: {
            used: Math.max(0, Number(parsed.lite.used) || 0),
            exhaustedUntil: Math.max(0, Number(parsed.lite.exhaustedUntil) || 0),
            blockedReason:
              parsed.lite.blockedReason === 'daily' || parsed.lite.blockedReason === 'cooldown'
                ? parsed.lite.blockedReason
                : 'none',
          },
        };
      }
    }
  } catch {
    // ignore corrupt temp cache
  }
  return createFreshQuotaState(today);
}

let quotaState: PersistedQuotaState = loadQuotaState();

function persistQuotaState(): void {
  try {
    fs.writeFileSync(QUOTA_FILE_PATH, JSON.stringify(quotaState), 'utf8');
  } catch {
    // ignore write failures
  }
}

function syncQuotaDay(): void {
  const today = getUtcDayKey();
  if (quotaState.dayKey !== today) {
    quotaState = createFreshQuotaState(today);
    persistQuotaState();
  }
  const now = Date.now();
  if (quotaState.flash.exhaustedUntil > 0 && now >= quotaState.flash.exhaustedUntil) {
    quotaState.flash.exhaustedUntil = 0;
    quotaState.flash.blockedReason = 'none';
  }
  if (quotaState.lite.exhaustedUntil > 0 && now >= quotaState.lite.exhaustedUntil) {
    quotaState.lite.exhaustedUntil = 0;
    quotaState.lite.blockedReason = 'none';
  }
}

function recordModelSuccess(model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts'): void {
  syncQuotaDay();
  const key = model === 'gemini-3.8-flash-tts' ? 'flash' : 'lite';
  const limit = key === 'flash' ? GEMINI_FLASH_DAILY_LIMIT : GEMINI_LITE_DAILY_LIMIT;
  quotaState[key].used = Math.min(limit, quotaState[key].used + 1);
  persistQuotaState();
}

function recordModelBlocked(
  model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts',
  untilMs: number,
  reason: 'daily' | 'cooldown'
): void {
  syncQuotaDay();
  const key = model === 'gemini-3.8-flash-tts' ? 'flash' : 'lite';
  const limit = key === 'flash' ? GEMINI_FLASH_DAILY_LIMIT : GEMINI_LITE_DAILY_LIMIT;
  quotaState[key].exhaustedUntil = Math.max(quotaState[key].exhaustedUntil, untilMs);
  quotaState[key].blockedReason = reason;
  if (reason === 'daily') {
    quotaState[key].used = limit;
  }
  persistQuotaState();
}

function buildQuotaStatus() {
  syncQuotaDay();
  const now = Date.now();
  const hasKey = Boolean(process.env.GEMINI_API_KEY);
  const buildEntry = (
    key: 'flash' | 'lite',
    limit: number,
    modelName: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts'
  ) => {
    const slot = quotaState[key];
    const cachedBlock = modelExhaustedUntil[modelName];
    const cooldownBlock = key === 'flash' && now < flashTtsCooldownUntil ? flashTtsCooldownUntil : 0;
    const effectiveUntil = Math.max(
      slot.exhaustedUntil > now ? slot.exhaustedUntil : 0,
      cachedBlock && cachedBlock.until > now ? cachedBlock.until : 0,
      cooldownBlock
    );
    const blocked = !hasKey || effectiveUntil > now;
    const blockedReason: 'none' | 'daily' | 'cooldown' | 'no_key' = !hasKey
      ? 'no_key'
      : effectiveUntil > now
      ? slot.blockedReason === 'daily' || (cachedBlock && cachedBlock.until > now && slot.used >= limit)
        ? 'daily'
        : 'cooldown'
      : 'none';
    const remaining = !hasKey
      ? 0
      : blockedReason === 'daily'
      ? 0
      : Math.max(0, limit - slot.used);
    const resetAtMs = !hasKey
      ? null
      : effectiveUntil > now
      ? effectiveUntil
      : slot.used > 0
      ? getNextUtcMidnightMs(now)
      : null;
    const resetInLabelBn = !hasKey
      ? 'API কী সেট নেই'
      : effectiveUntil > now
      ? formatDurationBnFromMs(effectiveUntil - now)
      : 'এখনই';
    return {
      used: Math.min(limit, slot.used),
      limit,
      remaining,
      ready: hasKey && !blocked && remaining > 0,
      blockedReason,
      resetAtMs,
      resetInLabelBn,
    };
  };

  const flash = buildEntry('flash', GEMINI_FLASH_DAILY_LIMIT, 'gemini-3.8-flash-tts');
  const lite = buildEntry('lite', GEMINI_LITE_DAILY_LIMIT, 'gemini-3.8-flash-lite-tts');
  const totalLimit = flash.limit + lite.limit;
  const totalUsed = flash.used + lite.used;
  const totalRemaining = flash.remaining + lite.remaining;
  const candidates = [flash.resetAtMs, lite.resetAtMs].filter((x): x is number => typeof x === 'number' && x > now);
  const nextResetAtMs =
    flash.ready || lite.ready ? null : candidates.length > 0 ? Math.min(...candidates) : getNextUtcMidnightMs(now);
  const nextResetInLabelBn =
    flash.ready || lite.ready
      ? 'এখনই তৈরি করতে পারবেন'
      : !hasKey
      ? 'API কী সেট নেই'
      : formatDurationBnFromMs((nextResetAtMs ?? getNextUtcMidnightMs(now)) - now);

  return {
    flash,
    lite,
    totalUsed,
    totalLimit,
    totalRemaining,
    nextResetAtMs,
    nextResetInLabelBn,
    freeUnlimited: true,
    dayKey: quotaState.dayKey,
  };
}

// Per-model daily quota cache so once a Free Tier daily cap (10 req/day) hits,
// subsequent requests return an honest Bengali message in <5ms instead of stalling 32-99s!
const modelExhaustedUntil: Record<string, { until: number; waitLabel: string }> = {};
// Enable BOTH gemini-3.8-flash-tts (most expressive, sighs/emotion) AND flash-lite-tts
// so users automatically get two independent free daily quota buckets before falling back
// to the upgraded unlimited 96kbps Free Neural Bengali engine!
let flashTtsCooldownUntil = 0;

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
  const gapFrames = Math.floor((sampleRate * gapMs) / 1000);
  const gapBuf = Buffer.allocUnsafe(gapFrames * 2);
  // Subtle -62dB organic studio room-tone (avoids dead digital cut-paste silence!)
  let roomLp = 0;
  let seed = 0x9e3779b9;
  for (let i = 0; i < gapFrames; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    roomLp += (white - roomLp) * 0.08;
    const sample = Math.round(roomLp * 0.0008 * 32767);
    gapBuf.writeInt16LE(Math.max(-32768, Math.min(32767, sample)), i * 2);
  }

  // Smoothly resample (linear interpolation) if a later chunk has a different rate & fade edges 16ms
  const fadeFrames = Math.floor(sampleRate * 0.016);
  const normalized = parsed.map((item) => {
    const inFrames = Math.floor(item.pcm.length / 2);
    let out: Buffer;
    if (item.sampleRate === sampleRate) {
      out = Buffer.from(item.pcm);
    } else {
      const ratio = item.sampleRate / sampleRate;
      const outFrames = Math.max(1, Math.round(inFrames / ratio));
      out = Buffer.allocUnsafe(outFrames * 2);
      for (let i = 0; i < outFrames; i++) {
        const pos = i * ratio;
        const idx0 = Math.min(inFrames - 1, Math.floor(pos));
        const idx1 = Math.min(inFrames - 1, idx0 + 1);
        const frac = pos - idx0;
        const s0 = item.pcm.readInt16LE(idx0 * 2);
        const s1 = item.pcm.readInt16LE(idx1 * 2);
        out.writeInt16LE(Math.round(s0 + (s1 - s0) * frac), i * 2);
      }
    }
    const frames = Math.floor(out.length / 2);
    const f = Math.min(fadeFrames, Math.floor(frames / 4));
    for (let k = 0; k < f; k++) {
      const w = 0.5 * (1 - Math.cos((Math.PI * k) / Math.max(1, f)));
      const sIn = out.readInt16LE(k * 2);
      const sOut = out.readInt16LE((frames - 1 - k) * 2);
      out.writeInt16LE(Math.round(sIn * w), k * 2);
      out.writeInt16LE(Math.round(sOut * w), (frames - 1 - k) * 2);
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
    // Only flagship gemini-3.8-flash-tts supports native vocal bursts (<sigh>, <gasp>, <breath>, <laugh>)
    const isFlagship = model === 'gemini-3.8-flash-tts';
    const preparedText = isFlagship
      ? enrichTextForGeminiFlashTts(text)
      : stripVocalTags(text);
    const preparedStyle = isFlagship
      ? buildRealLifeActingStyle(stripVocalTags(text), style)
      : stripVocalTags(style);

    const interaction = await withTimeout(
      audioAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text: preparedText,
            annotations: [
              {
                type: 'speech_metadata',
                style: preparedStyle,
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
      isFlagship ? 26000 : 18000,
      'GEMINI_TTS'
    );

    const audio = interaction.output_audio;
    if (!audio?.data) throw new Error('EMPTY_AUDIO');
    recordModelSuccess(model);
    return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
  } catch (err) {
    if (isDailyQuotaError(err)) {
      const waitMs = parseRetryWaitMs(err);
      const until = Date.now() + waitMs;
      modelExhaustedUntil[model] = {
        until,
        waitLabel: formatRetryWaitBn(err),
      };
      recordModelBlocked(model, until, 'daily');
    } else if (err instanceof Error && err.message === 'GEMINI_TTS_TIMEOUT') {
      // Short 10-minute cooldown when Gemini hangs (almost always upstream 429 retry loop)
      const until = Date.now() + 10 * 60 * 1000;
      modelExhaustedUntil[model] = {
        until,
        waitLabel: '১০ মিনিট',
      };
      recordModelBlocked(model, until, 'cooldown');
    }
    throw err;
  }
}

async function synthesizeSingleSpeaker(text: string, voice: string, style: string, expressive: boolean) {
  // Prefer the most human-like expressive model (gemini-3.8-flash-tts) when its free quota is active;
  // automatically fall back to gemini-3.8-flash-lite-tts (separate free daily quota bucket!),
  // and if both are exhausted the caller switches immediately to the upgraded 96kbps Free Neural voice.
  const flashBlocked =
    Date.now() < flashTtsCooldownUntil ||
    (modelExhaustedUntil['gemini-3.8-flash-tts'] &&
      Date.now() < modelExhaustedUntil['gemini-3.8-flash-tts'].until);
  if (expressive && !flashBlocked) {
    try {
      return await callSingleTtsModel('gemini-3.8-flash-tts', text, voice, style);
    } catch (err) {
      const status = extractStatusCode(err);
      if (isDailyQuotaError(err)) {
        flashTtsCooldownUntil = Date.now() + parseRetryWaitMs(err);
      } else if (status === 429 || status === 503 || status === 500 || status === 502) {
        flashTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
        console.warn('[TTS] flash-tts rate-limited/unavailable, switching to flash-lite-tts');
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
    const interaction = await withTimeout(
      audioAi.interactions.create({
        model,
        input: segments.map((seg) => ({
          type: 'text' as const,
          text: `${seg.speaker}: ${enrichTextForGeminiFlashTts(seg.text)}`,
          annotations: [
            {
              type: 'speech_metadata' as const,
              speaker: seg.speaker,
              style: buildRealLifeActingStyle(seg.text, seg.style),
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
      }),
      28000,
      'GEMINI_TTS'
    );

    const audio = interaction.output_audio;
    if (!audio?.data) throw new Error('EMPTY_AUDIO');
    recordModelSuccess(model);
    return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
  } catch (err) {
    if (isDailyQuotaError(err)) {
      const until = Date.now() + parseRetryWaitMs(err);
      modelExhaustedUntil[model] = {
        until,
        waitLabel: formatRetryWaitBn(err),
      };
      recordModelBlocked(model, until, 'daily');
    } else if (err instanceof Error && err.message === 'GEMINI_TTS_TIMEOUT') {
      const until = Date.now() + 10 * 60 * 1000;
      modelExhaustedUntil[model] = {
        until,
        waitLabel: '১০ মিনিট',
      };
      recordModelBlocked(model, until, 'cooldown');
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
  plainOnly?: boolean;
}

const NEURAL_SPEAKER_MAP: Record<string, NeuralVoiceConfig> = {
  // Authentic Bangladeshi-first 3-voice radio drama cast (ZERO pitch distortion = real human timbre!)
  narrator: {
    voice: 'bn-BD-PradeepNeural',
    locale: 'bn-BD',
    fallbackVoice: 'bn-IN-BashkarNeural',
    fallbackLocale: 'bn-IN',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
  rafi: {
    voice: 'bn-IN-BashkarNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-PradeepNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
  mina: {
    voice: 'bn-BD-NabanitaNeural',
    locale: 'bn-BD',
    fallbackVoice: 'bn-IN-TanishaaNeural',
    fallbackLocale: 'bn-IN',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
  dadu: {
    voice: 'bn-IN-BashkarNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-PradeepNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
  vet: {
    voice: 'bn-BD-PradeepNeural',
    locale: 'bn-BD',
    fallbackVoice: 'bn-IN-BashkarNeural',
    fallbackLocale: 'bn-IN',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
};

const NEURAL_API_VOICE_MAP: Record<string, NeuralVoiceConfig> = {
  Kore: {
    voice: 'bn-IN-TanishaaNeural',
    locale: 'bn-IN',
    fallbackVoice: 'bn-BD-NabanitaNeural',
    fallbackLocale: 'bn-BD',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
  Zephyr: {
    voice: 'bn-BD-NabanitaNeural',
    locale: 'bn-BD',
    fallbackVoice: 'bn-IN-TanishaaNeural',
    fallbackLocale: 'bn-IN',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
  Puck: NEURAL_SPEAKER_MAP.rafi,
  Charon: NEURAL_SPEAKER_MAP.dadu,
  Fenrir: {
    voice: 'bn-BD-PradeepNeural',
    locale: 'bn-BD',
    fallbackVoice: 'bn-IN-BashkarNeural',
    fallbackLocale: 'bn-IN',
    baseRate: 0,
    basePitch: 0,
    plainOnly: true,
  },
};

// Pure untouched human vocal timbre (NO pitch warping = zero metallic/robotic shimmer!)
const NEURAL_PRESET_MAP: Record<string, NeuralVoiceConfig> = {
  bd_nabanita: { voice: 'bn-BD-NabanitaNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-TanishaaNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  bd_pradeep: { voice: 'bn-BD-PradeepNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-BashkarNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  Kore: { voice: 'bn-IN-TanishaaNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-NabanitaNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  Puck: { voice: 'bn-IN-BashkarNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-PradeepNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  Charon: { voice: 'bn-IN-BashkarNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-PradeepNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  Zephyr: { voice: 'bn-BD-NabanitaNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-TanishaaNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  Fenrir: { voice: 'bn-BD-PradeepNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-BashkarNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  story_sad: { voice: 'bn-BD-NabanitaNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-TanishaaNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  story_news: { voice: 'bn-BD-PradeepNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-BashkarNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  story_kids: { voice: 'bn-IN-TanishaaNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-NabanitaNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  dr_kanto: { voice: 'bn-BD-PradeepNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-BashkarNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  sabina_teacher: { voice: 'bn-BD-NabanitaNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-TanishaaNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  robin_thriller: { voice: 'bn-IN-BashkarNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-PradeepNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  sakib_energy: { voice: 'bn-IN-BashkarNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-PradeepNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  kobir_calm: { voice: 'bn-BD-PradeepNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-BashkarNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
  nadia_soft: { voice: 'bn-IN-TanishaaNeural', locale: 'bn-IN', fallbackVoice: 'bn-BD-NabanitaNeural', fallbackLocale: 'bn-BD', baseRate: 0, basePitch: 0, plainOnly: true },
  farhan_doc: { voice: 'bn-BD-PradeepNeural', locale: 'bn-BD', fallbackVoice: 'bn-IN-BashkarNeural', fallbackLocale: 'bn-IN', baseRate: 0, basePitch: 0, plainOnly: true },
};

function styleToProsodyOffset(style: string): { rateDelta: number; pitchDelta: number } {
  const s = style.toLowerCase();
  let rateDelta = 0;
  let pitchDelta = 0;
  if (/slow|measured|gentle|soft|sad|sorrow|grief|regret|wistful|heartbroken|tender/.test(s)) rateDelta -= 5;
  if (/brisk|fast|energetic|lively|excited|punchy|playful|reels/.test(s)) rateDelta += 5;
  if (/deep|husky|authoritative|wise|older|grandfather|grave|dramatic/.test(s)) pitchDelta -= 2;
  if (/bright|sweet|youthful|young|children|cheerful|smiling/.test(s)) pitchDelta += 2;
  if (/sad|sorrow|regret|whisper|hushed/.test(s)) pitchDelta -= 1;
  return { rateDelta, pitchDelta };
}

interface ExpressivePhrase {
  text: string;
  rateDelta: number;
  pitchDelta: number;
  pauseMs: number;
  hasSigh: boolean;
}

/**
 * Cleans Bengali text for proper, fluent, uninterrupted TTS pronunciation:
 * converts stray symbols, emojis, units, and common abbreviations into natural Bengali speech.
 */
function smartJoinBengaliLines(raw: string): string {
  return raw
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => (/[।?!…,:;]$/.test(line) ? line : `${line}।`))
    .join(' ');
}

function normalizeBengaliForNaturalSpeech(raw: string): string {
  let s = raw
    .normalize('NFC')
    // Recombine common split Bengali vowel signs so TTS reads every conjunct accurately
    .replace(/\u09C7\u09BE/g, '\u09CB')
    .replace(/\u09C7\u09D7/g, '\u09CC')
    .replace(/\u0985\u09BE/g, '\u0986')
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD')
    // Strip ONLY ZWSP/BOM & NBSP — ALWAYS preserve U+200C (ZWNJ) & U+200D (ZWJ) for pure Bengali shaping!
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ' ')
    // Strip decorative markdown/bullets/brackets AND inline Bengali acting cues so TTS never reads them aloud
    .replace(/[*_~`#•▪▸►✓✔✕✖→←↑↓|]/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^()]{0,40}(?:দীর্ঘশ্বাস|যন্ত্রণা|ব্যথা|কান্না|কাঁদ|ভয়|অস্বস্তি|অশান্তি|রাগ|ফিসফিস|হাস|অবাক|আক্ষেপ|স্বস্তি|ঈর্ষা|প্রতারণা|মিনতি|কৃতজ্ঞ|একাকী|বৃষ্টি|রোদ|ছায়া|ঝড়|বিরতি|ধীরে|দ্রুত|শ্বাস|কণ্ঠ|সুর|আবহ)[^()]{0,40}\)/g, ' ')
    // Normalize connectors & symbols into clear Bengali words
    .replace(/&/g, ' এবং ')
    .replace(/\+/g, ' প্লাস ')
    .replace(/([\u0980-\u09FF])\s*\/\s*([\u0980-\u09FF])/g, '$1 বা $2')
    // Normalize ellipsis & repeated punctuation into clean gentle pauses
    .replace(/\.{3,}|…+/g, '… ')
    .replace(/।{2,}/g, '। ')
    .replace(/!{2,}/g, '! ')
    .replace(/\?{2,}/g, '? ')
    .replace(/([?!])।/g, '$1')
    .replace(/—|–/g, ', ')
    // Preserve natural dialogue pause before quoted speech instead of deleting quotes flat
    .replace(/([:ঃ]|\s)[“"‘](?=[^\s”"’])/g, ', ')
    .replace(/[”"’](?=[।?!,;:…])/g, '')
    .replace(/[”"’](?=\s|$)/g, '')
    .replace(/[""“”'‘’]/g, '')
    // Natural Bengali pronunciation for currency, temperatures & attached/spaced units (e.g., 5kg AND 5 kg!)
    .replace(/৳\s*(\d[\d০-৯.,]*)/g, '$1 টাকা')
    .replace(/(\d[\d০-৯.,]*)\s*৳/g, '$1 টাকা')
    .replace(/(\d[\d০-৯.,]*)\s*(?:Tk\.?|BDT)\b/gi, '$1 টাকা')
    .replace(/(\d[\d০-৯.,]*)\s*°\s*C/gi, '$1 ডিগ্রি সেলসিয়াস')
    .replace(/(\d[\d০-৯.,]*)\s*°\s*F/gi, '$1 ডিগ্রি ফারেনহাইট')
    .replace(/(\d[\d০-৯.,]*)\s*%/g, '$1 শতাংশ')
    .replace(/(\d[\d০-৯.,]*)\s*kg\b/gi, '$1 কেজি')
    .replace(/(\d[\d০-৯.,]*)\s*mg\b/gi, '$1 মিলিগ্রাম')
    .replace(/(\d[\d০-৯.,]*)\s*gm?\b/gi, '$1 গ্রাম')
    .replace(/(\d[\d০-৯.,]*)\s*ml\b/gi, '$1 মিলিলিটার')
    .replace(/(\d[\d০-৯.,]*)\s*km\b/gi, '$1 কিলোমিটার')
    .replace(/(\d[\d০-৯.,]*)\s*cm\b/gi, '$1 সেন্টিমিটার')
    .replace(/(\d[\d০-৯.,]*)\s*mm\b/gi, '$1 মিলিমিটার')
    .replace(/(\d[\d০-৯.,]*)\s*(?:ltr|litre|liter)s?\b/gi, '$1 লিটার')
    .replace(/(\d[\d০-৯.,]*)\s*ft\b/gi, '$1 ফুট')
    .replace(/(\d[\d০-৯.,]*)\s*hr?s?\b/gi, '$1 ঘণ্টা')
    .replace(/(\d[\d০-৯.,]*)\s*mins?\b/gi, '$1 মিনিট')
    .replace(/(\d[\d০-৯.,]*)\s*secs?\b/gi, '$1 সেকেন্ড')
    // Titles & common abbreviations/acronyms
    .replace(/\bDr\./gi, 'ডাক্তার ')
    .replace(/\bProf\./gi, 'প্রফেসর ')
    .replace(/\bMr\./gi, 'জনাব ')
    .replace(/\bMrs\./gi, 'মিসেস ')
    .replace(/\bvs\.?\b/gi, 'বনাম')
    .replace(/\bDVM\b/g, 'ডি ভি এম')
    .replace(/\bGAU\b/g, 'জি এ ইউ')
    .replace(/\bDNA\b/g, 'ডি এন এ')
    .replace(/\bRNA\b/g, 'আর এন এ')
    .replace(/\bFMD\b/g, 'এফ এম ডি')
    .replace(/\bPPR\b/g, 'পি পি আর')
    .replace(/\bLSD\b/g, 'এল এস ডি')
    .replace(/\bRBC\b/g, 'আর বি সি')
    .replace(/\bWBC\b/g, 'ডব্লিউ বি সি')
    .replace(/\bCBC\b/g, 'সি বি সি')
    .replace(/\bECG\b/g, 'ই সি জি')
    .replace(/\bICU\b/g, 'আই সি ইউ')
    .replace(/\bOPD\b/g, 'ও পি ডি')
    .replace(/\bWHO\b/g, 'হু')
    .replace(/\bpH\b/g, 'পি এইচ')
    .replace(/\bAI\b/g, 'এ আই')
    .replace(/\bBD\b/g, 'বিডি')
    .replace(/\bVIP\b/g, 'ভি আই পি')
    .replace(/\bGPS\b/g, 'জি পি এস')
    .replace(/\bCCTV\b/g, 'সি সি টিভি')
    .replace(/\bHD\b/g, 'এইচ ডি')
    .replace(/\bMP3\b/gi, 'এমপি থ্রি')
    .replace(/\bMP4\b/gi, 'এমপি ফোর')
    .replace(/\bPDF\b/gi, 'পিডিএফ')
    .replace(/\bOK\b/gi, 'ওকে')
    .replace(/\bYouTube\b/gi, 'ইউটিউব')
    .replace(/\bFacebook\b/gi, 'ফেসবুক')
    .replace(/\bInstagram\b/gi, 'ইনস্টাগ্রাম')
    .replace(/\bTikTok\b/gi, 'টিকটক')
    .replace(/\bShorts\b/gi, 'শর্টস')
    .replace(/\bReels\b/gi, 'রিলস')
    .replace(/\bVitamin\s+([A-E])\b/gi, 'ভিটামিন $1')
    .replace(/\bkg\b/gi, 'কেজি')
    .replace(/\bmg\b/gi, 'মিলিগ্রাম')
    .replace(/\bgm\b/gi, 'গ্রাম')
    .replace(/\bml\b/gi, 'মিলিলিটার')
    .replace(/\bkm\b/gi, 'কিলোমিটার')
    .replace(/\s+([।,?!;:])/g, '$1')
    // Add space after punctuation EXCEPT colons/commas inside numbers/times like ১২:৩০ or 12:30
    .replace(/([।?!;])([^\s])/g, '$1 $2')
    .replace(/([,:])([^\s\d০-৯])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  // Replace ASCII digits with Bengali digits for consistent native Bengali number reading
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  s = s.replace(/\d/g, (d) => bnDigits[Number(d)]);
  return s;
}

type RealLifeMood =
  | 'agony'
  | 'crying'
  | 'sigh_exhaust'
  | 'regret'
  | 'fear'
  | 'anger'
  | 'discomfort'
  | 'restless'
  | 'shock'
  | 'whisper'
  | 'sad'
  | 'love'
  | 'laugh'
  | 'nostalgia'
  | 'relief'
  | 'sarcasm'
  | 'inspire'
  | 'happy'
  | 'jealousy'
  | 'betrayal'
  | 'determination'
  | 'gratitude'
  | 'loneliness'
  | 'pleading'
  | 'pride'
  | 'boredom'
  | 'wonder'
  | 'rain_mood'
  | 'sun_warmth'
  | 'shade_calm'
  | 'storm_drama'
  | 'calm';

function stripVocalTags(raw: string): string {
  return raw
    .replace(/<(?:sigh|gasp|breath|laugh|chuckle|cry|sob|whisper|cough|groan)>/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function detectDominantMood(raw: string): RealLifeMood {
  if (/যন্ত্রণা|তীব্র ব্যথা|ছটফট|আর্তনাদ|জ্বালা|মরে যাচ্ছি|বুক ফেটে|অসহ্য ব্যথা|শরীর ভেঙে|ব্যথায়/.test(raw)) {
    return 'agony';
  }
  if (/কান্না|কাঁদ|অশ্রু|ফুঁপিয়ে|চোখ ভিজে|চোখের জল|চোখে পানি|হাউমাউ/.test(raw)) {
    return 'crying';
  }
  if (/দীর্ঘশ্বাস|হায়রে|হায়|আহারে|উফ|ক্লান্ত|হাঁপিয়ে|পারছি না আর|হাল ছেড়ে|নিঃশেষ|থেকে লাভ কী/.test(raw)) {
    return 'sigh_exhaust';
  }
  if (/বিশ্বাসঘাতক|প্রতারণা|ধোঁকা|বেঈমান|পিঠে ছুরি|মিথ্যা আশ্বাস/.test(raw)) {
    return 'betrayal';
  }
  if (/ঈর্ষা|হিংসা|জ্বলে পুড়ে|সহ্য হয় না|অন্যের ভালো/.test(raw)) {
    return 'jealousy';
  }
  if (/মিনতি|আকুতি|অনুনয়|হাত জোড়|দয়া করে|ক্ষমা করে দাও|ভিক্ষা|ফিরে এসো/.test(raw)) {
    return 'pleading';
  }
  if (/ভুল করেছি|ভুল করেছিলাম|আক্ষেপ|আফসোস|অনুতাপ|ক্ষমা|হারিয়ে ফেললাম|যদি আগে|ইশ|কেন যে/.test(raw)) {
    return 'regret';
  }
  if (/ঝড়|বজ্রপাত|বিদ্যুৎ|তুফান|কালো মেঘ|প্রচণ্ড বাতাস|ঘূর্ণিঝড়|বাজ পড়ল/.test(raw)) {
    return 'storm_drama';
  }
  if (/ভয়|আতঙ্ক|শিউরে|আঁতকে|কাঁপছি|কাঁপছে|ভীত|ভূত|বিপদ|সর্বনাশ|অজানা|অন্ধকার/.test(raw)) {
    return 'fear';
  }
  if (/রাগ|ক্রোধ|ক্ষোভ|রেগে|চিৎকার|ধমক|বদমাশ|অন্যায়|সহ্য করব না|থামো|বের হও|বিরক্ত/.test(raw)) {
    return 'anger';
  }
  if (/অস্বস্তি|লজ্জা|দ্বিধা|ইতস্তত|সংকোচ|ঘৃণা|বিবমিষা|ভালো লাগছে না|কেমন যেন লাগছে/.test(raw)) {
    return 'discomfort';
  }
  if (/অশান্তি|অস্থির|উদ্বেগ|টেনশন|দুশ্চিন্তা|ঘুম আসে না|পাগল হয়ে|কী হবে|মনে শান্তি নেই|ছটফটানি/.test(raw)) {
    return 'restless';
  }
  if (/একাকী|নিঃসঙ্গ|নির্জন|কেউ নেই|ফাঁকা বাড়ি|নিঃশব্দে বসে/.test(raw)) {
    return 'loneliness';
  }
  if (/হঠাৎ|চমক|অবিশ্বাস্য|কী হলো|সত্যি নাকি|ওহ|আরে|অবাক|বিস্মিত/.test(raw)) {
    return 'shock';
  }
  if (/ফিসফিস|চুপিচুপি|গোপন|কেউ শুনবে|আস্তে বলো|চুপ করো/.test(raw)) {
    return 'whisper';
  }
  if (/দুঃখ|কষ্ট|ব্যথা|একা|মন খারাপ|মনখারাপ|হতাশ|ভেঙে|শূন্য|বিদায়|মিস করছি|চলে গেল/.test(raw)) {
    return 'sad';
  }
  if (/বৃষ্টি|বর্ষা|টাপুরটুপুর|মেঘলা|শ্রাবণ|বাদল|ভিজছি|ঝমঝম/.test(raw)) {
    return 'rain_mood';
  }
  if (/ছায়া|বটতলা|ঠান্ডা হাওয়া|শীতল বাতাস|সন্ধ্যা|বিকেল|নদীর ধারে|শান্ত ছায়া/.test(raw)) {
    return 'shade_calm';
  }
  if (/রোদ|রৌদ্র|সকালের আলো|ভোরের আলো|সূর্যোদয়|ভোর|মিষ্টি রোদ|সোনালী আলো/.test(raw)) {
    return 'sun_warmth';
  }
  if (/কৃতজ্ঞ|শুকরিয়া|ধন্যবাদ|দোয়া করি|আশীর্বাদ|ঋণী/.test(raw)) {
    return 'gratitude';
  }
  if (/স্বস্তি|আলহামদুলিল্লাহ|বাঁচলাম|অবশেষে|শান্তি পেলাম|ঠিক হয়ে গেল|নিশ্চিন্ত/.test(raw)) {
    return 'relief';
  }
  if (/স্মৃতি|পুরনো|ছোটবেলা|আগের দিন|মনে পড়ে|কত বছর|সেই দিনগুলো/.test(raw)) {
    return 'nostalgia';
  }
  if (/মুগ্ধ|অপূর্ব দৃশ্য|স্বপ্নের মতো|বিস্ময়|তাকিয়ে রইলাম|অদ্ভুত সুন্দর/.test(raw)) {
    return 'wonder';
  }
  if (/আচ্ছা তাই নাকি|বাহ কী কাণ্ড|তামাশা|বাহানা|ঢং|মশকরা/.test(raw)) {
    return 'sarcasm';
  }
  if (/বিরক্তি|একঘেয়ে|ভালো লাগেনা|বিরক্তিকর|আবার সেই/.test(raw)) {
    return 'boredom';
  }
  if (/ভালোবাস|মায়া|আদর|হৃদয়|প্রিয়|কোমল|স্নেহ|মমতা|জড়িয়ে/.test(raw)) {
    return 'love';
  }
  if (/খিলখিল|হাস|হেসে|কৌতুক|মজা করে|ঠাট্টা/.test(raw)) {
    return 'laugh';
  }
  if (/দৃঢ় সংকল্প|জেদ|প্রতিজ্ঞা|হার মানব না|অবশ্যই পারব|করেই ছাড়ব/.test(raw)) {
    return 'determination';
  }
  if (/গর্ব|অহংকার|মাথা উঁচু|সফলতা|সম্মান/.test(raw)) {
    return 'pride';
  }
  if (/আনন্দ|খুশি|বাহ|অপূর্ব|অসাধারণ|দারুণ|জিত|সফল|উৎসব/.test(raw)) {
    return 'happy';
  }
  if (/সাবাশ|শাবাশ|চলো|উঠে দাঁড়াও|বিশ্বাস|হিম্মত|শক্তি|জয়|এগিয়ে যাও|স্বপ্ন/.test(raw)) {
    return 'inspire';
  }
  return 'calm';
}

const REAL_LIFE_ACTING_PROFILES: Record<RealLifeMood, string> = {
  agony: 'Voice tight with real physical or emotional pain and agony, slow strained trembling breath, raw heartfelt suffering, heavy organic pauses.',
  crying: 'Voice choked with quiet tears and heartbreak, fragile trembling cadence, soft breathy inhale between phrases, deeply vulnerable and genuine.',
  sigh_exhaust: 'Heavy, weary, exhausted real human tone with a natural deep sigh, slow unhurried weight, quiet resignation.',
  regret: 'Deeply wistful and remorseful voice carrying honest human regret, gentle sighing weight, lingering pauses on painful words.',
  fear: 'Tense, hushed, shaken voice full of real fear and dread, slightly unsteady breath, nervous quiet urgency.',
  anger: 'Sharp, tight, genuinely angry human tone with controlled fury, firm forceful consonant punch, charged breathing.',
  discomfort: 'Slightly hesitant, awkward, uneasy voice with realistic micro-pauses, guarded muted tone conveying discomfort and embarrassment.',
  restless: 'Anxious, unsettled, restless pacing with slightly hurried uneven breath, worried tension underneath every word.',
  shock: 'Genuine startled gasp and sudden drop in breath, amazed disbelief, crisp human reaction before continuing.',
  whisper: 'Intimate, quiet, breathy close-mic whisper keeping a real secret, soft air around every syllable.',
  sad: 'Quiet, heavy, tender sorrowful voice with genuine human ache, soft trailing endings and unhurried pauses.',
  love: 'Warm, close, affectionate, tender human voice smiling softly with heartfelt care and gentleness.',
  laugh: 'Warm, playful, genuinely amused human voice with a light natural chuckle and bright relaxed smile.',
  nostalgia: 'Soft, warm, reflective nostalgic tone recalling cherished past memories with gentle bittersweet affection.',
  relief: 'Soft relaxed exhale of real relief, shoulders dropping, warm reassuring calm returning to the voice.',
  sarcasm: 'Subtle wry conversational tone with playful raised-eyebrow dryness, completely natural everyday speech.',
  inspire: 'Grounded, heartfelt, proud human conviction filled with steady courage and warm quiet strength.',
  happy: 'Bright, smiling, genuinely joyful everyday voice full of warmth and natural lively energy.',
  jealousy: 'Tight, guarded, subtly bitter human tone holding back envy and simmering resentment.',
  betrayal: 'Stunned, shattered, bitterly hurt human voice trembling with disbelief at a painful betrayal.',
  determination: 'Firm, steady, deeply determined voice full of unshakable resolve and quiet grit.',
  gratitude: 'Warm, humble, deeply thankful voice glowing with genuine heartfelt gratitude and blessing.',
  loneliness: 'Quiet, spacious, softly aching lonely voice fading gently into stillness.',
  pleading: 'Fragile, earnest, trembling voice pleading softly from the heart with hopeful vulnerability.',
  pride: 'Chest-up, dignified, warmly proud human tone speaking with calm hard-earned confidence.',
  boredom: 'Slightly flat, unhurried, mildly weary everyday tone conveying quiet boredom and monotony.',
  wonder: 'Soft breathy tone of childlike wonder and quiet amazement soaking in something breathtaking.',
  rain_mood: 'Cozy, gentle, slightly wistful rainy-day tone speaking softly as if watching monsoon raindrops outside the window.',
  sun_warmth: 'Bright, airy, fresh sunlit morning voice radiating open warmth, clarity, and gentle optimism.',
  shade_calm: 'Cool, restful, peaceful shaded-afternoon voice with unhurried breezy calm and serenity.',
  storm_drama: 'Gripping, tense, dramatic storm-night voice echoing sudden thunderous urgency and electric suspense.',
  calm: 'Warm, relaxed, natural everyday Bangladeshi storytelling voice talking softly to a close friend.',
};

const REAL_LIFE_HUMAN_CORE =
  'Speak like an ordinary, real-life Bangladeshi person sharing a deeply personal story with a close friend — NEVER like a newsreader, radio announcer, narrator robot, or AI voice. Use natural human micro-breaths, subtle organic pauses between thoughts, authentic Dhaka Bengali cadence, and genuine raw emotion.';

function buildRealLifeActingStyle(text: string, incomingStyle: string): string {
  const mood = detectDominantMood(text);
  const moodProfile = REAL_LIFE_ACTING_PROFILES[mood];
  const cleanIncoming = stripVocalTags(incomingStyle);
  const parts = [REAL_LIFE_HUMAN_CORE, moodProfile];
  if (cleanIncoming && !/newsreader/i.test(cleanIncoming)) {
    parts.push(cleanIncoming);
  }
  return parts.join(' ').slice(0, 480);
}

function enrichTextForGeminiFlashTts(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  // Respect user-supplied vocal tags if they already wrote any
  if (/<(?:sigh|gasp|breath|laugh)>/i.test(clean)) return clean;

  const sentences = clean
    .split(/(?<=[।?!…\n])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  let tagsUsed = 0;
  const maxTags = Math.min(5, Math.max(1, Math.ceil(sentences.length / 2)));

  return sentences
    .map((sent, idx) => {
      if (tagsUsed >= maxTags) return sent;
      const mood = detectDominantMood(sent);
      if (
        (mood === 'agony' ||
          mood === 'crying' ||
          mood === 'sigh_exhaust' ||
          mood === 'regret' ||
          mood === 'sad' ||
          mood === 'relief' ||
          mood === 'loneliness' ||
          mood === 'betrayal' ||
          mood === 'pleading') &&
        (idx === 0 || sent.length >= 16)
      ) {
        tagsUsed++;
        return `<sigh> ${sent}`;
      }
      if ((mood === 'fear' || mood === 'shock' || mood === 'storm_drama') && (idx === 0 || sent.length >= 12)) {
        tagsUsed++;
        return `<gasp> ${sent}`;
      }
      if (mood === 'laugh' && /হাস|খিলখিল|মজা|কৌতুক/.test(sent)) {
        tagsUsed++;
        return `<laugh> ${sent}`;
      }
      if (
        (mood === 'anger' ||
          mood === 'restless' ||
          mood === 'discomfort' ||
          mood === 'jealousy' ||
          mood === 'determination') &&
        idx > 0 &&
        idx % 2 === 1
      ) {
        tagsUsed++;
        return `<breath> ${sent}`;
      }
      if (
        (mood === 'rain_mood' || mood === 'shade_calm' || mood === 'wonder') &&
        idx > 0 &&
        sent.length >= 30
      ) {
        tagsUsed++;
        return `<breath> ${sent}`;
      }
      if (idx > 0 && sent.length >= 55 && tagsUsed < maxTags && idx % 3 === 0) {
        tagsUsed++;
        return `<breath> ${sent}`;
      }
      return sent;
    })
    .join(' ');
}

function moodToProsody(mood: RealLifeMood): {
  rateDelta: number;
  pitchDelta: number;
  pauseMs: number;
  hasSigh: boolean;
} {
  switch (mood) {
    case 'agony':
      return { rateDelta: -9, pitchDelta: 0, pauseMs: 560, hasSigh: true };
    case 'crying':
      return { rateDelta: -10, pitchDelta: 0, pauseMs: 620, hasSigh: true };
    case 'sigh_exhaust':
      return { rateDelta: -8, pitchDelta: 0, pauseMs: 580, hasSigh: true };
    case 'loneliness':
      return { rateDelta: -8, pitchDelta: 0, pauseMs: 580, hasSigh: true };
    case 'betrayal':
      return { rateDelta: -6, pitchDelta: 0, pauseMs: 500, hasSigh: true };
    case 'pleading':
      return { rateDelta: -7, pitchDelta: 0, pauseMs: 460, hasSigh: true };
    case 'regret':
      return { rateDelta: -7, pitchDelta: 0, pauseMs: 520, hasSigh: true };
    case 'sad':
      return { rateDelta: -6, pitchDelta: 0, pauseMs: 460, hasSigh: true };
    case 'rain_mood':
      return { rateDelta: -5, pitchDelta: 0, pauseMs: 450, hasSigh: false };
    case 'shade_calm':
      return { rateDelta: -4, pitchDelta: 0, pauseMs: 400, hasSigh: false };
    case 'sun_warmth':
      return { rateDelta: 1, pitchDelta: 0, pauseMs: 280, hasSigh: false };
    case 'storm_drama':
      return { rateDelta: 3, pitchDelta: 0, pauseMs: 360, hasSigh: false };
    case 'fear':
      return { rateDelta: -5, pitchDelta: 0, pauseMs: 480, hasSigh: false };
    case 'anger':
      return { rateDelta: 5, pitchDelta: 0, pauseMs: 260, hasSigh: false };
    case 'jealousy':
      return { rateDelta: -2, pitchDelta: 0, pauseMs: 380, hasSigh: false };
    case 'determination':
      return { rateDelta: 2, pitchDelta: 0, pauseMs: 300, hasSigh: false };
    case 'gratitude':
      return { rateDelta: -3, pitchDelta: 0, pauseMs: 360, hasSigh: false };
    case 'pride':
      return { rateDelta: 0, pitchDelta: 0, pauseMs: 340, hasSigh: false };
    case 'boredom':
      return { rateDelta: -4, pitchDelta: 0, pauseMs: 420, hasSigh: false };
    case 'wonder':
      return { rateDelta: -3, pitchDelta: 0, pauseMs: 400, hasSigh: false };
    case 'discomfort':
      return { rateDelta: -4, pitchDelta: 0, pauseMs: 420, hasSigh: false };
    case 'restless':
      return { rateDelta: 4, pitchDelta: 0, pauseMs: 320, hasSigh: false };
    case 'shock':
      return { rateDelta: 2, pitchDelta: 0, pauseMs: 460, hasSigh: false };
    case 'whisper':
      return { rateDelta: -6, pitchDelta: 0, pauseMs: 440, hasSigh: false };
    case 'relief':
      return { rateDelta: -4, pitchDelta: 0, pauseMs: 480, hasSigh: true };
    case 'nostalgia':
      return { rateDelta: -5, pitchDelta: 0, pauseMs: 420, hasSigh: false };
    case 'sarcasm':
      return { rateDelta: -2, pitchDelta: 0, pauseMs: 320, hasSigh: false };
    case 'love':
      return { rateDelta: -4, pitchDelta: 0, pauseMs: 340, hasSigh: false };
    case 'laugh':
    case 'happy':
      return { rateDelta: 3, pitchDelta: 0, pauseMs: 250, hasSigh: false };
    case 'inspire':
      return { rateDelta: 1, pitchDelta: 0, pauseMs: 320, hasSigh: false };
    default:
      return { rateDelta: 0, pitchDelta: 0, pauseMs: 280, hasSigh: false };
  }
}

/**
 * Story-aware emotional phrase grouper for free unlimited Neural Bengali voices:
 * Keeps flowing sentences continuous (zero choppiness!) while inserting genuine
 * human breathing pauses strictly when the story shifts emotion (pain, sigh, fear, anger, joy).
 */
function splitIntoExpressivePhrases(text: string): ExpressivePhrase[] {
  const normalized = normalizeBengaliForNaturalSpeech(stripVocalTags(smartJoinBengaliLines(text)));
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[।?!…])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (sentences.length === 0) return [];

  const chunks: Array<{ text: string; mood: RealLifeMood }> = [];
  for (const sent of sentences) {
    const mood = detectDominantMood(sent);
    const prev = chunks[chunks.length - 1];
    // Split on meaningful emotional shift so pain/sigh/fear/anger gets its own breathing pause & cadence
    const strongMoodShift =
      prev &&
      prev.mood !== mood &&
      !(prev.mood === 'calm' && mood === 'calm') &&
      prev.text.length >= 45;
    if (prev && !strongMoodShift && prev.text.length + sent.length + 1 <= 780) {
      prev.text = `${prev.text} ${sent}`;
      if (prev.mood === 'calm' && mood !== 'calm') prev.mood = mood;
    } else if (sent.length > 780) {
      const subParts = splitForFreeTts(sent, 700);
      for (const sp of subParts) {
        chunks.push({ text: sp, mood });
      }
    } else {
      chunks.push({ text: sent, mood });
    }
  }

  return chunks.map((ch) => {
    const pros = moodToProsody(ch.mood);
    return {
      text: ch.text,
      rateDelta: pros.rateDelta,
      pitchDelta: 0,
      pauseMs: pros.pauseMs,
      hasSigh: pros.hasSigh,
    };
  });
}

async function runEdgeTtsOnce(
  text: string,
  voice: string,
  locale: string,
  rateStr?: string,
  outputFormat: OUTPUT_FORMAT = OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3,
  skipNormalize = false
): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, outputFormat, {
      voiceLocale: locale,
    });
    const safeText = escapeXml(skipNormalize ? text : normalizeBengaliForNaturalSpeech(text));
    // Never pass pitch shift — untouched 0Hz native voice eliminates metallic/robotic shimmer!
    const { audioStream } = rateStr
      ? tts.toStream(safeText, { rate: rateStr })
      : tts.toStream(safeText);
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('EDGE_TTS_TIMEOUT')), 24000);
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

async function synthesizeGoogleTranslateFallback(text: string): Promise<Buffer[]> {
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
  return mp3Parts;
}

async function synthesizeFreeNeuralBengali(
  text: string,
  cfg: NeuralVoiceConfig,
  style: string,
  pace: string = 'normal'
): Promise<{
  data: string;
  parts: string[];
  pausesMs: number[];
  sighs: boolean[];
  mimeType: string;
  provider: 'neural_free' | 'gtts_free';
}> {
  const { rateDelta: globalRateDelta } = styleToProsodyOffset(style);
  const paceOffset = pace === 'slow' ? -10 : pace === 'fast' ? 11 : 0;
  const phrases = splitIntoExpressivePhrases(text);
  const audioParts: Buffer[] = [];
  const pausesMs: number[] = [];
  const sighs: boolean[] = [];

  try {
    for (const phrase of phrases) {
      const ratePct = Math.max(
        -14,
        Math.min(12, cfg.baseRate + paceOffset + Math.round(globalRateDelta * 0.25) + Math.round(phrase.rateDelta * 0.35))
      );
      // Only send rate SSML when clearly shifted (slow/fast); plain untouched synthesis sounds most human!
      const useRate = Math.abs(ratePct) >= 5 ? `${ratePct >= 0 ? '+' : ''}${ratePct}%` : undefined;
      const fmt96 = OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3;
      const fmt48 = OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3;

      let buf: Buffer | null = null;
      const attempts: Array<() => Promise<Buffer>> = cfg.plainOnly
        ? [
            () => runEdgeTtsOnce(phrase.text, cfg.voice, cfg.locale, undefined, fmt96, true),
            () => runEdgeTtsOnce(phrase.text, cfg.voice, cfg.locale, undefined, fmt96, true),
            () => runEdgeTtsOnce(phrase.text, cfg.fallbackVoice, cfg.fallbackLocale, undefined, fmt96, true),
            () => runEdgeTtsOnce(phrase.text, cfg.voice, cfg.locale, undefined, fmt48, true),
          ]
        : [
            () => runEdgeTtsOnce(phrase.text, cfg.voice, cfg.locale, useRate, fmt96, true),
            () => runEdgeTtsOnce(phrase.text, cfg.voice, cfg.locale, undefined, fmt96, true),
            () => runEdgeTtsOnce(phrase.text, cfg.fallbackVoice, cfg.fallbackLocale, undefined, fmt96, true),
            () => runEdgeTtsOnce(phrase.text, cfg.fallbackVoice, cfg.fallbackLocale, undefined, fmt48, true),
          ];
      let lastErr: unknown;
      for (let ai = 0; ai < attempts.length; ai++) {
        try {
          if (ai > 0) await new Promise((r) => setTimeout(r, 260));
          buf = await attempts[ai]();
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!buf) throw lastErr ?? new Error('EDGE_ALL_FAILED');
      audioParts.push(buf);
      pausesMs.push(phrase.pauseMs);
      sighs.push(phrase.hasSigh);
    }
    return {
      data: Buffer.concat(audioParts).toString('base64'),
      parts: audioParts.map((b) => b.toString('base64')),
      pausesMs,
      sighs,
      mimeType: 'audio/mpeg',
      provider: 'neural_free',
    };
  } catch (edgeErr) {
    console.warn('[Free Neural TTS fallback -> gTTS]', edgeErr instanceof Error ? edgeErr.message : String(edgeErr));
    const gttsParts = await synthesizeGoogleTranslateFallback(text);
    return {
      data: Buffer.concat(gttsParts).toString('base64'),
      parts: gttsParts.map((b) => b.toString('base64')),
      pausesMs: gttsParts.map(() => 280),
      sighs: gttsParts.map(() => false),
      mimeType: 'audio/mpeg',
      provider: 'gtts_free',
    };
  }
}

async function synthesizeFreeMultiSpeaker(
  segments: MultiSegmentInput[],
  pace: string = 'normal'
): Promise<{
  data: string;
  parts: string[];
  pausesMs: number[];
  sighs: boolean[];
  mimeType: string;
  provider: 'neural_free' | 'gtts_free';
}> {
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

  const rawParts: Buffer[] = [];
  const base64Parts: string[] = [];
  const pausesMs: number[] = [];
  const sighs: boolean[] = [];
  let usedProvider: 'neural_free' | 'gtts_free' = 'neural_free';
  for (const grp of grouped) {
    const cfg = NEURAL_SPEAKER_MAP[grp.speaker] ?? NEURAL_SPEAKER_MAP.narrator;
    const res = await synthesizeFreeNeuralBengali(grp.text, cfg, grp.style, pace);
    if (res.provider === 'gtts_free') usedProvider = 'gtts_free';
    for (let i = 0; i < res.parts.length; i++) {
      const p = res.parts[i];
      base64Parts.push(p);
      rawParts.push(Buffer.from(p, 'base64'));
      pausesMs.push(res.pausesMs[i] ?? 260);
      sighs.push(Boolean(res.sighs[i]));
    }
  }
  return {
    data: Buffer.concat(rawParts).toString('base64'),
    parts: base64Parts,
    pausesMs,
    sighs,
    mimeType: 'audio/mpeg',
    provider: usedProvider,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const quota = buildQuotaStatus();
    res.json({
      ok: true,
      ttsConfigured: Boolean(process.env.GEMINI_API_KEY),
      geminiActive: Boolean(quota.flash.ready || quota.lite.ready),
      geminiFlashReady: quota.flash.ready,
      geminiLiteReady: quota.lite.ready,
      quota,
    });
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
- style: vivid 12-22 word ENGLISH real-life voice-acting direction describing EXACT raw human feeling (agony/pain, choked crying, weary deep sigh, regret/remorse, terror/fear, furious anger, awkward discomfort/shame, anxious restlessness, startled shock, intimate whisper, nostalgic warmth, relief, wry sarcasm, laughter, love, pride, or friendly everyday Bangladeshi conversation). Tell the actor to sound like an ordinary real human, NEVER a newsreader or announcer.`;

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
    const rawEngine = typeof req.body?.engineMode === 'string' ? req.body.engineMode : '';
    const engineMode: 'auto' | 'gemini_only' | 'free_only' =
      rawEngine === 'gemini_only' || rawEngine === 'free_only'
        ? rawEngine
        : req.body?.preferFreeNeural
        ? 'free_only'
        : 'auto';
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY) && engineMode !== 'free_only';

    if (engineMode === 'gemini_only' && !process.env.GEMINI_API_KEY) {
      res.status(429).json({
        error:
          'এই সার্ভারে Gemini AI কী চালু নেই। "শুধু ফ্রি সার্ভার" অথবা "অটো" মোড ব্যবহার করুন।',
      });
      return;
    }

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
        narrator: 'Fenrir',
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
              `${segments[0].style} Leave a clear natural human pause at every paragraph break.`,
              true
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
            quota: buildQuotaStatus(),
          });
          return;
        } catch (gemErr) {
          const gemMsg = gemErr instanceof Error ? gemErr.message : String(gemErr);
          if (engineMode === 'gemini_only') {
            res.status(429).json({
              error:
                'Gemini AI ক্রেডিট / দৈনিক সীমা এখন শেষ হয়ে গেছে। "অটো" অথবা "শুধু ফ্রি সার্ভার" মোড বেছে নিলে সীমাহীন ফ্রি ভয়েস তৈরি হবে।',
              quota: buildQuotaStatus(),
            });
            return;
          }
          console.warn('[TTS multi -> free Neural backup]', gemMsg);
        }
      }

      try {
        const reqPace = typeof req.body?.pace === 'string' ? req.body.pace : 'normal';
        const backup = await synthesizeFreeMultiSpeaker(segments, reqPace);
        res.json({
          audioBase64: backup.data,
          audioPartsBase64: backup.parts,
          partPausesMs: backup.pausesMs,
          partSighs: backup.sighs,
          mimeType: backup.mimeType,
          provider: backup.provider,
          quota: buildQuotaStatus(),
        });
        return;
      } catch (err) {
        console.error('[TTS backup error]', err instanceof Error ? err.message : String(err));
        res.status(502).json({
          error: 'ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন অথবা মাইক/MP3 ব্যবহার করুন।',
          quota: buildQuotaStatus(),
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
    // Prefer expressive Gemini 3.8 Flash TTS by default so AI voices sound genuinely human
    const expressive = req.body?.expressive !== false;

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
          quota: buildQuotaStatus(),
        });
        return;
      } catch (gemErr) {
        const gemMsg = gemErr instanceof Error ? gemErr.message : String(gemErr);
        if (engineMode === 'gemini_only') {
          res.status(429).json({
            error:
              'Gemini AI ক্রেডিট / দৈনিক সীমা এখন শেষ হয়ে গেছে। "অটো" অথবা "শুধু ফ্রি সার্ভার" মোড বেছে নিলে সীমাহীন ফ্রি ভয়েস তৈরি হবে।',
            quota: buildQuotaStatus(),
          });
          return;
        }
        console.warn('[TTS single -> free Neural backup]', gemMsg);
      }
    }

    try {
      const reqPresetId = typeof req.body?.presetId === 'string' ? req.body.presetId : '';
      const reqPace = typeof req.body?.pace === 'string' ? req.body.pace : 'normal';
      const cfg =
        NEURAL_PRESET_MAP[reqPresetId] ??
        NEURAL_API_VOICE_MAP[voice] ??
        NEURAL_SPEAKER_MAP.narrator;
      const backup = await synthesizeFreeNeuralBengali(text, cfg, style, reqPace);
      res.json({
        audioBase64: backup.data,
        audioPartsBase64: backup.parts,
        partPausesMs: backup.pausesMs,
        partSighs: backup.sighs,
        mimeType: backup.mimeType,
        provider: backup.provider,
        quota: buildQuotaStatus(),
      });
    } catch (err) {
      console.error('[TTS backup error]', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন অথবা মাইক/MP3 ব্যবহার করুন।',
        quota: buildQuotaStatus(),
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
