import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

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

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = extractStatusCode(err);
      const retryable = status === 429 || status === 500 || status === 502 || status === 503;
      if (!retryable || attempt === 2) throw err;
      await sleep(750 * (attempt + 1));
    }
  }
  throw lastErr;
}

interface MultiSegmentInput {
  speaker: string;
  text: string;
  style: string;
}

async function synthesizeSingleSpeaker(text: string, voice: string, style: string, expressive: boolean) {
  const model = expressive ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
  const interaction = await audioAi.interactions.create({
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
  });

  const audio = interaction.output_audio;
  if (!audio?.data) throw new Error('EMPTY_AUDIO');
  return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
}

async function synthesizeMultiSpeaker(
  segments: MultiSegmentInput[],
  speakers: Array<{ speaker: string; voice: string }>
) {
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-tts',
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
          language: 'bn-BD',
        })),
      },
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) throw new Error('EMPTY_AUDIO');
  return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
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
          generation_config: { thinking_level: 'low' },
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
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'সার্ভারে ভয়েস API কী সেট করা নেই। Settings > Secrets প্যানেলে GEMINI_API_KEY যাচাই করুন।',
      });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'অনেকগুলো ভয়েস অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
      });
      return;
    }

    const mode = req.body?.mode === 'multi' ? 'multi' : 'single';

    try {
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
        const result =
          uniqueSpeakerIds.length === 1
            ? await withRetry(() =>
                synthesizeSingleSpeaker(
                  segments.map((s) => s.text).join('\n\n'),
                  speakerVoiceMap[uniqueSpeakerIds[0]] ?? 'Kore',
                  `${segments[0].style} Leave a clear natural pause at every paragraph break.`,
                  true
                )
              )
            : await withRetry(() =>
                synthesizeMultiSpeaker(
                  segments,
                  uniqueSpeakerIds.map((sp) => ({
                    speaker: sp,
                    voice: speakerVoiceMap[sp] ?? 'Kore',
                  }))
                )
              );

        res.json({
          audioBase64: result.data,
          mimeType: result.mimeType,
        });
        return;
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

      const result = await withRetry(() => synthesizeSingleSpeaker(text, voice, style, expressive));
      res.json({
        audioBase64: result.data,
        mimeType: result.mimeType,
      });
    } catch (err) {
      const status = extractStatusCode(err);
      if (status === 403 || status === 400) {
        res.status(status).json({
          error:
            'ভয়েস তৈরিতে API কী বা অনুমতির সমস্যা হয়েছে। Settings > Secrets প্যানেল যাচাই করুন।',
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error:
            'ভয়েস সার্ভিসের সীমা সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
        });
        return;
      }
      console.error('[TTS error]', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'বাংলা AI ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।',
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
