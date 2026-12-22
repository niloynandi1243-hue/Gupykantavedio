import {
  AudioAnalysis,
  CharacterId,
  ChunkAnchor,
  ExportSegment,
  PauseSegment,
  StoryLine,
} from '../types';
import { assignScenesToLines } from '../canvas/scenes';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/** Maximum supported video duration: 20 minutes (1200 seconds) */
export const MAX_VIDEO_DURATION_SEC = 1200;

export function toBnDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBnTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '০:০০';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${toBnDigits(mins)}:${toBnDigits(secs.toString().padStart(2, '0'))}`;
}

/**
 * Generates a stable unique key per line using the full normalized text + length
 * so lines sharing the same first 48 characters never overwrite each other's overrides.
 */
export function makeLineOverrideKey(text: string): string {
  const normalized = text.trim().replace(/\s+/g, ' ');
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `l_${normalized.length.toString(36)}_${(h >>> 0).toString(36)}`;
}

/**
 * Splits a Bengali story into readable subtitle lines:
 * 1) Split at "।", "?", "!", ellipsis ("..." / "…"), standalone English ".", and newlines.
 * 2) Preserves decimal numbers like "৩.৫" or "3.5" intact.
 * 3) If a line is longer than ~60 characters, split it again at commas.
 */
export function splitStoryIntoLines(story: string): string[] {
  const normalized = story.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const rawSegments = normalized
    .split(/\n+/)
    .flatMap((paragraph) => {
      const cleanedPara = paragraph.replace(/\s+/g, ' ').trim();
      if (!cleanedPara) return [];

      // Split after Bengali danda, ?, !, ellipsis, or English period followed by whitespace/end
      const parts: string[] = [];
      let start = 0;
      const len = cleanedPara.length;

      for (let i = 0; i < len; i++) {
        const ch = cleanedPara[i];
        const isHardEnd = ch === '।' || ch === '?' || ch === '!' || ch === '…';
        const isAsciiEllipsis = ch === '.' && cleanedPara[i + 1] === '.';
        const prevCh = i > 0 ? cleanedPara[i - 1] : '';
        const nextCh = i + 1 < len ? cleanedPara[i + 1] : '';
        const isDecimalDot =
          ch === '.' && /[\d০-৯]/.test(prevCh) && /[\d০-৯]/.test(nextCh);
        const isSentenceDot =
          ch === '.' &&
          !isAsciiEllipsis &&
          !isDecimalDot &&
          (nextCh === '' || /\s/.test(nextCh));

        if (isHardEnd || isSentenceDot) {
          // Consume trailing repeated punctuation like "?!", "।।"
          let endIdx = i + 1;
          while (endIdx < len && /[।?!….]/.test(cleanedPara[endIdx])) {
            endIdx++;
          }
          const piece = cleanedPara.slice(start, endIdx).trim();
          if (piece && !/^[।?!.,،;…\s—–-]+$/.test(piece)) {
            parts.push(piece);
          }
          start = endIdx;
          i = endIdx - 1;
        } else if (isAsciiEllipsis) {
          let endIdx = i + 1;
          while (endIdx < len && cleanedPara[endIdx] === '.') {
            endIdx++;
          }
          const piece = cleanedPara.slice(start, endIdx).trim();
          if (piece && !/^[।?!.,،;…\s—–-]+$/.test(piece)) {
            parts.push(piece);
          }
          start = endIdx;
          i = endIdx - 1;
        }
      }

      if (start < len) {
        const tail = cleanedPara.slice(start).trim();
        if (tail && !/^[।?!.,،;…\s—–-]+$/.test(tail)) {
          parts.push(tail);
        }
      }
      return parts;
    });

  const result: string[] = [];

  for (const segment of rawSegments) {
    if (segment.length <= 62) {
      result.push(segment);
      continue;
    }

    const commaParts = segment
      .split(/([,،;])/)
      .reduce<string[]>((acc, token, idx) => {
        if (idx % 2 === 1 && acc.length > 0) {
          acc[acc.length - 1] += token;
        } else if (token.trim()) {
          acc.push(token.trim());
        }
        return acc;
      }, []);

    if (commaParts.length <= 1) {
      if (segment.length > 95) {
        const mid = Math.floor(segment.length / 2);
        const spaceAfter = segment.indexOf(' ', mid);
        const spaceBefore = segment.lastIndexOf(' ', mid);
        const splitAt =
          spaceAfter !== -1 && (spaceBefore === -1 || spaceAfter - mid < mid - spaceBefore)
            ? spaceAfter
            : spaceBefore;
        if (splitAt > 15 && splitAt < segment.length - 10) {
          result.push(segment.slice(0, splitAt).trim());
          result.push(segment.slice(splitAt + 1).trim());
          continue;
        }
      }
      result.push(segment);
      continue;
    }

    let current = '';
    for (const part of commaParts) {
      const candidate = current ? `${current} ${part}` : part;
      if (current && candidate.length > 60) {
        result.push(current.trim());
        current = part;
      } else {
        current = candidate;
      }
    }
    if (current.trim()) {
      result.push(current.trim());
    }
  }

  return result;
}

const BN_WORD_SPLIT = /[\s।,?!;:'"“”‘’()[\]{}—–-]+/;
const BN_ALLOWED_SUFFIXES = new Set([
  '',
  'ে',
  'ের',
  'কে',
  'তে',
  'য়',
  'য়ে',
  'য়ের',
  'র',
  'টা',
  'টি',
  'রা',
  'দের',
  'ই',
  'ও',
]);

const CHAR_KEYWORDS: Record<CharacterId, string[]> = {
  mina: [
    'মিনা',
    'মেয়ে',
    'মা',
    'আম্মা',
    'বোন',
    'আপু',
    'দিদি',
    'নারী',
    'রানী',
    'খালা',
    'ফুফু',
    'দাদি',
    'নানি',
    'ছাত্রী',
    'মহিলা',
  ],
  dadu: [
    'দাদু',
    'নানা',
    'বাবা',
    'আব্বা',
    'বৃদ্ধ',
    'শিক্ষক',
    'স্যার',
    'চাচা',
    'মামা',
    'পিতা',
    'কৃষক',
    'মুরুব্বি',
  ],
  vet: [
    'ডাক্তার',
    'ভেটেরিনারি',
    'dvm',
    'DVM',
    'চিকিৎসক',
    'বিজ্ঞানী',
    'গবেষক',
    'ডাঃ',
    'অধ্যাপক',
  ],
  rafi: ['রাফি', 'ছেলে', 'ভাই', 'ছাত্র', 'তরুণ', 'যুবক', 'খোকা'],
};

function matchesWord(words: string[], keyword: string): boolean {
  for (const w of words) {
    if (w === keyword) return true;
    if (w.startsWith(keyword) && BN_ALLOWED_SUFFIXES.has(w.slice(keyword.length))) {
      return true;
    }
  }
  return false;
}

/**
 * Picks the most relevant cartoon character for a line based on Bengali names/roles.
 */
export function detectCharacterForLine(text: string, fallback: CharacterId): CharacterId {
  const words = text.split(BN_WORD_SPLIT).filter(Boolean);
  for (const id of ['vet', 'mina', 'dadu', 'rafi'] as CharacterId[]) {
    for (const kw of CHAR_KEYWORDS[id]) {
      if (matchesWord(words, kw)) {
        return id;
      }
    }
  }
  return fallback;
}

/**
 * Detects quoted dialogue inside a story line for cartoon speech bubbles.
 * Handles long quotes (up to 260 chars) cleanly by trimming at a word boundary when needed.
 */
export function extractDialogue(text: string): string | null {
  const match = text.match(/[“"‘]([^”"’]{3,260})[”"’]/);
  if (!match || !match[1]) return null;
  const raw = match[1].replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  if (raw.length <= 82) return raw;

  // Prefer the first sentence inside a very long quote
  const firstClause = raw.split(/[।?!]/)[0]?.trim();
  if (firstClause && firstClause.length >= 10 && firstClause.length <= 82) {
    return `${firstClause}…`;
  }
  const cut = raw.slice(0, 78);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 25 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/**
 * Decodes uploaded/recorded audio using Web Audio API, computes RMS every 20ms,
 * uses fast subsampling so even 20-minute MP3s analyze cleanly without freezing phones,
 * and produces a 10Hz loudness envelope for lip-sync & auto BGM voice-ducking!
 */
export async function analyzeAudioFile(
  file: Blob | File,
  chunkAnchors?: ChunkAnchor[]
): Promise<{
  buffer: AudioBuffer;
  analysis: AudioAnalysis;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('আপনার ব্রাউজারে অডিও বিশ্লেষণ সুবিধা নেই।');
  }

  const ctx = new AudioCtx();
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    throw new Error('অডিও ফাইলটি পড়া যায়নি। অনুগ্রহ করে একটি সঠিক MP3 বা অডিও ফাইল আপলোড করুন।');
  } finally {
    await ctx.close().catch(() => {});
  }

  const duration = buffer.duration;
  if (duration > MAX_VIDEO_DURATION_SEC + 2) {
    throw new Error(
      `অডিওটির দৈর্ঘ্য ${formatBnTime(duration)} — সর্বোচ্চ ২০ মিনিট (২০:০০) পর্যন্ত ভিডিও তৈরি করা যায়। অনুগ্রহ করে ছোট অডিও দিন।`
    );
  }

  const sampleRate = buffer.sampleRate;
  const totalSamples = buffer.length;
  const windowSamples = Math.max(1, Math.floor(sampleRate * 0.02)); // 20ms windows
  const numWindows = Math.max(1, Math.floor(totalSamples / windowSamples));
  const channels = buffer.numberOfChannels;

  const rmsValues = new Float32Array(numWindows);
  const channelData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) {
    channelData.push(buffer.getChannelData(c));
  }

  // Stride slightly inside very long (>8 min) files to keep analysis snappy on low-end phones
  const sampleStride = duration > 480 ? 4 : duration > 180 ? 2 : 1;

  for (let w = 0; w < numWindows; w++) {
    const startSample = w * windowSamples;
    const endSample = Math.min(totalSamples, startSample + windowSamples);
    let sumSq = 0;
    let count = 0;
    for (let s = startSample; s < endSample; s += sampleStride) {
      let sample = 0;
      for (let c = 0; c < channels; c++) {
        sample += channelData[c][s];
      }
      sample /= channels;
      sumSq += sample * sample;
      count++;
    }
    rmsValues[w] = Math.sqrt(sumSq / Math.max(1, count));
  }

  // Fast subsampled percentile calculation (max 1500 samples — instant even on 20-min audio!)
  const maxSamples = 1500;
  const pickStep = Math.max(1, Math.floor(numWindows / maxSamples));
  const sampled: number[] = [];
  for (let w = 0; w < numWindows; w += pickStep) {
    sampled.push(rmsValues[w]);
  }
  sampled.sort((a, b) => a - b);

  const noiseFloor = sampled[Math.floor(sampled.length * 0.1)] ?? 0;
  const speechLevel = sampled[Math.floor(sampled.length * 0.8)] ?? 0.05;
  const dynamicRange = Math.max(0.01, speechLevel - noiseFloor);
  const threshold = Math.max(0.005, Math.min(0.09, noiseFloor + dynamicRange * 0.16));

  // Find pauses >= 0.14s (7 consecutive 20ms windows) to catch crisp Bengali sentence breaths
  const minPauseWindows = 7;
  const pauses: PauseSegment[] = [];
  let inSilence = false;
  let silenceStartWin = 0;

  for (let w = 0; w < numWindows; w++) {
    const isSilent = rmsValues[w] < threshold;
    if (isSilent && !inSilence) {
      inSilence = true;
      silenceStartWin = w;
    } else if (!isSilent && inSilence) {
      inSilence = false;
      const winLen = w - silenceStartWin;
      if (winLen >= minPauseWindows) {
        const start = silenceStartWin * 0.02;
        const end = w * 0.02;
        if (start > 0.12 && end < duration - 0.12) {
          pauses.push({
            start,
            end,
            mid: (start + end) * 0.5,
            duration: end - start,
          });
        }
      }
    }
  }

  // Compact waveform bars (80 bars)
  const bars = 80;
  const waveform: number[] = [];
  const step = Math.max(1, Math.floor(numWindows / bars));
  let maxPeak = 0.001;
  for (let i = 0; i < bars; i++) {
    const from = i * step;
    const to = Math.min(numWindows, from + step);
    let peak = 0;
    for (let w = from; w < to; w++) {
      if (rmsValues[w] > peak) peak = rmsValues[w];
    }
    if (peak > maxPeak) maxPeak = peak;
    waveform.push(peak);
  }
  const normalizedWave = waveform.map((p) => Math.max(0.08, p / maxPeak));

  // 10Hz loudness envelope (every 5 x 20ms windows = 100ms) for lip-sync & BGM voice-ducking
  const envStep = 5;
  const envLen = Math.max(1, Math.ceil(numWindows / envStep));
  const envelope: number[] = new Array(envLen);
  const refSpeech = Math.max(0.02, speechLevel * 1.15);
  for (let i = 0; i < envLen; i++) {
    const from = i * envStep;
    const to = Math.min(numWindows, from + envStep);
    let sum = 0;
    for (let w = from; w < to; w++) sum += rmsValues[w];
    const avg = sum / Math.max(1, to - from);
    envelope[i] = avg < threshold * 0.9 ? 0 : Math.min(1, avg / refSpeech);
  }

  return {
    buffer,
    analysis: {
      duration,
      pauses,
      sampleRate,
      waveform: normalizedWave,
      envelope,
      chunkAnchors,
    },
  };
}

/**
 * Estimates spoken duration weight for a Bengali line (ignoring quotes/decorative marks
 * and giving natural breath credit to sentence-ending punctuation and commas).
 */
function charWeight(line: string): number {
  const spoken = line.replace(/[\s“”"‘’()[\]{}—–-]/g, '');
  const base = Math.max(4, spoken.length);
  const commaCount = (line.match(/[,،;]/g) ?? []).length;
  const endBonus = /[।?!…]$/.test(line.trim()) ? 3.5 : 0;
  return base + commaCount * 1.4 + endBonus;
}

interface CandidateCut {
  time: number;
  duration: number;
  isVirtual: boolean;
}

/**
 * Global monotonic Dynamic Programming aligner: matches every line boundary inside
 * `[rangeStart, rangeEnd]` to the best spoken pause simultaneously (zero cumulative drift!).
 */
function alignRangeBoundariesDP(
  sliceLines: string[],
  rangeStart: number,
  rangeEnd: number,
  allPauses: PauseSegment[]
): number[] {
  const count = sliceLines.length;
  if (count <= 1) return [];

  const totalDur = Math.max(0.2, rangeEnd - rangeStart);
  const weights = sliceLines.map(charWeight);
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const numBounds = count - 1;

  const expected: number[] = [];
  const expectedLineDur: number[] = weights.map((w) => (w / totalW) * totalDur);
  let cumW = 0;
  for (let b = 0; b < numBounds; b++) {
    cumW += weights[b];
    expected.push(rangeStart + (cumW / totalW) * totalDur);
  }

  // Keep pauses strictly inside this chunk window
  let rangePauses = allPauses.filter((p) => p.mid > rangeStart + 0.14 && p.mid < rangeEnd - 0.14);
  if (rangePauses.length === 0) {
    return expected;
  }
  if (rangePauses.length > 320) {
    rangePauses = [...rangePauses]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 320)
      .sort((a, b) => a.mid - b.mid);
  }

  const maxSearchDist = Math.max(2.6, Math.min(8.5, totalDur * 0.28));
  const minLineDur = Math.min(0.45, totalDur / (count * 2.4));

  // Build compact candidate lists around each expected boundary (+ 1 virtual fallback cut)
  const candidatesPerBound: CandidateCut[][] = [];
  for (let b = 0; b < numBounds; b++) {
    const target = expected[b];
    const nearby = rangePauses
      .filter((p) => Math.abs(p.mid - target) <= maxSearchDist)
      .sort((x, y) => Math.abs(x.mid - target) - Math.abs(y.mid - target))
      .slice(0, 14)
      .map<CandidateCut>((p) => ({ time: p.mid, duration: p.duration, isVirtual: false }));

    nearby.push({ time: target, duration: 0, isVirtual: true });
    candidatesPerBound.push(nearby);
  }

  const dp: number[][] = Array.from({ length: numBounds }, (_, b) =>
    new Array(candidatesPerBound[b].length).fill(Infinity)
  );
  const parent: number[][] = Array.from({ length: numBounds }, (_, b) =>
    new Array(candidatesPerBound[b].length).fill(-1)
  );

  const scoreCut = (b: number, cand: CandidateCut, prevTime: number): number => {
    const lineEndsSentence = /[।?!…]$/.test(sliceLines[b].trim());
    const driftErr = Math.abs(cand.time - expected[b]) * 1.1;
    const localDurErr = Math.abs(cand.time - prevTime - expectedLineDur[b]) * 0.55;
    if (cand.isVirtual) {
      return driftErr + localDurErr + 1.45;
    }
    const pauseBonus = Math.min(1.25, cand.duration * (lineEndsSentence ? 2.1 : 0.95));
    return driftErr + localDurErr - pauseBonus;
  };

  // Initialize boundary 0
  for (let j = 0; j < candidatesPerBound[0].length; j++) {
    const cand = candidatesPerBound[0][j];
    if (cand.time >= rangeStart + minLineDur) {
      dp[0][j] = scoreCut(0, cand, rangeStart);
    }
  }

  // Forward DP pass
  for (let b = 1; b < numBounds; b++) {
    const prevCands = candidatesPerBound[b - 1];
    const curCands = candidatesPerBound[b];
    for (let j = 0; j < curCands.length; j++) {
      const cand = curCands[j];
      for (let i = 0; i < prevCands.length; i++) {
        if (!Number.isFinite(dp[b - 1][i])) continue;
        const prev = prevCands[i];
        if (cand.time < prev.time + minLineDur) continue;
        const totalCost = dp[b - 1][i] + scoreCut(b, cand, prev.time);
        if (totalCost < dp[b][j]) {
          dp[b][j] = totalCost;
          parent[b][j] = i;
        }
      }
    }
  }

  // Backtrack best terminal state (also penalize last line duration error lightly)
  let bestLast = -1;
  let bestScore = Infinity;
  const lastIdx = numBounds - 1;
  for (let j = 0; j < candidatesPerBound[lastIdx].length; j++) {
    if (!Number.isFinite(dp[lastIdx][j])) continue;
    const lastTime = candidatesPerBound[lastIdx][j].time;
    if (rangeEnd - lastTime < minLineDur) continue;
    const tailErr = Math.abs(rangeEnd - lastTime - expectedLineDur[count - 1]) * 0.55;
    if (dp[lastIdx][j] + tailErr < bestScore) {
      bestScore = dp[lastIdx][j] + tailErr;
      bestLast = j;
    }
  }

  if (bestLast === -1) return expected;

  const result = new Array<number>(numBounds);
  let cur = bestLast;
  for (let b = lastIdx; b >= 0; b--) {
    result[b] = candidatesPerBound[b][cur].time;
    cur = parent[b][cur];
    if (b > 0 && cur === -1) return expected;
  }
  return result;
}

/**
 * Aligns lines to audio duration using detected pauses near cumulative char predictions.
 * Falls back to ~14 characters per second when no audio is provided.
 * Supports stable text-keyed scene & character overrides!
 */
export function buildStoryTimeline(
  lines: string[],
  audioAnalysis: AudioAnalysis | null,
  defaultCharacterId: CharacterId,
  sceneOverrides?: Record<string, StoryLine['sceneId']>,
  characterOverrides?: Record<string, CharacterId>,
  aiDirections?: Record<string, {
    sceneId: StoryLine['sceneId'];
    characterId: CharacterId;
    speaker: NonNullable<StoryLine['speaker']>;
    emotion: NonNullable<StoryLine['emotion']>;
    style: string;
    shot?: StoryLine['shot'];
    sfx?: StoryLine['sfx'];
    keyTerm?: string;
  }>
): StoryLine[] {
  if (lines.length === 0) return [];

  let boundaries: number[];

  if (!audioAnalysis || audioAnalysis.duration <= 0) {
    const cps = 12.5;
    boundaries = [0];
    let cursor = 0;
    for (const line of lines) {
      const charCount = line.replace(/\s+/g, '').length;
      const commaPause = (line.match(/[,،;]/g) ?? []).length * 0.18;
      const endPause = /[।?!…]$/.test(line.trim()) ? 0.35 : 0.12;
      const lineDur = Math.max(1.8, charCount / cps + commaPause + endPause);
      cursor += lineDur;
      boundaries.push(cursor);
    }
  } else {
    const duration = audioAnalysis.duration;
    boundaries = new Array(lines.length + 1).fill(0);
    boundaries[0] = 0;
    boundaries[lines.length] = duration;

    // Check whether exact AI chunk anchors match current lines (stops drift permanently!)
    const anchors = audioAnalysis.chunkAnchors;
    const anchorsMatch =
      anchors &&
      anchors.length > 0 &&
      anchors[0].lineStart === 0 &&
      anchors[anchors.length - 1].lineEnd === lines.length;

    if (anchorsMatch && anchors) {
      for (let a = 0; a < anchors.length; a++) {
        const anchor = anchors[a];
        boundaries[anchor.lineStart] = anchor.startSec;
        boundaries[anchor.lineEnd] = anchor.endSec;

        const slice = lines.slice(anchor.lineStart, anchor.lineEnd);
        const internalBounds = alignRangeBoundariesDP(
          slice,
          anchor.startSec,
          anchor.endSec,
          audioAnalysis.pauses
        );
        for (let b = 0; b < internalBounds.length; b++) {
          boundaries[anchor.lineStart + b + 1] = internalBounds[b];
        }
      }
      boundaries[0] = 0;
      boundaries[lines.length] = duration;
    } else {
      const internalBounds = alignRangeBoundariesDP(
        lines,
        0,
        duration,
        audioAnalysis.pauses
      );
      for (let b = 0; b < internalBounds.length; b++) {
        boundaries[b + 1] = internalBounds[b];
      }
    }
  }

  const assigned = assignScenesToLines(lines);
  const keyCounts = new Map<string, number>();

  const inferSfx = (sceneId: StoryLine['sceneId']): NonNullable<StoryLine['sfx']> => {
    if (sceneId === 'rain_sad') return 'rain';
    if (sceneId === 'monsoon_storm') return 'thunder';
    if (sceneId === 'celebration') return 'celebration';
    if (sceneId === 'success_door') return 'reveal';
    if (sceneId === 'animal_anatomy' || sceneId === 'vet_clinic') return 'heartbeat';
    if (sceneId === 'microscope_cell' || sceneId === 'dna_genetics' || sceneId === 'science_lab' || sceneId === 'vaccine_immune' || sceneId === 'diagram_board') {
      return 'science_blip';
    }
    if (sceneId === 'clock_time' || sceneId === 'lanterns') return 'flashback';
    return 'none';
  };

  return lines.map((text, idx) => {
    const baseKey = makeLineOverrideKey(text);
    const occ = keyCounts.get(baseKey) ?? 0;
    keyCounts.set(baseKey, occ + 1);
    const key = occ === 0 ? baseKey : `${baseKey}_${occ}`;
    const dialogueText = extractDialogue(text);
    const aiDir = aiDirections?.[key];
    const overrideScene = sceneOverrides?.[key] ?? sceneOverrides?.[String(idx)];
    const overrideChar = characterOverrides?.[key] ?? characterOverrides?.[String(idx)];
    const resolvedScene = overrideScene ?? aiDir?.sceneId ?? assigned[idx].sceneId;
    const inferredShot: StoryLine['shot'] =
      aiDir?.shot ??
      (dialogueText
        ? 'closeup'
        : idx % 3 === 0
        ? 'wide'
        : idx % 3 === 1
        ? 'medium'
        : 'closeup');

    return {
      id: idx,
      overrideKey: key,
      text,
      start: boundaries[idx],
      end: boundaries[idx + 1],
      sceneId: resolvedScene,
      characterId: overrideChar ?? aiDir?.characterId ?? detectCharacterForLine(text, defaultCharacterId),
      matchedKeyword: overrideScene || aiDir ? undefined : assigned[idx].matchedKeyword,
      hasDialogue: Boolean(dialogueText),
      dialogueText: dialogueText ?? undefined,
      emotion: aiDir?.emotion,
      speaker: aiDir?.speaker,
      voiceStyle: aiDir?.style,
      shot: inferredShot,
      sfx: aiDir?.sfx && aiDir.sfx !== 'none' ? aiDir.sfx : inferSfx(resolvedScene),
      keyTerm: aiDir?.keyTerm || undefined,
    };
  });
}

/**
 * Splits long videos (> 4 min) into safe ~4–5 minute export segments to prevent mobile RAM crashes.
 */
export function buildExportSegments(totalDuration: number): ExportSegment[] {
  if (totalDuration <= 0) return [];
  const segments: ExportSegment[] = [
    {
      id: 'full',
      label: `পূর্ণ ভিডিও (${formatBnTime(totalDuration)})`,
      start: 0,
      end: totalDuration,
    },
  ];

  if (totalDuration > 45) {
    segments.push({
      id: 'highlight-30s',
      label: `হাইলাইট শর্ট (প্রথম ৩০ সেকেন্ড)`,
      start: 0,
      end: Math.min(totalDuration, 30),
    });
  }

  if (totalDuration > 240) {
    const chunkSec = 300; // 5-minute safe chunks
    const count = Math.ceil(totalDuration / chunkSec);
    for (let i = 0; i < count; i++) {
      const start = i * chunkSec;
      const end = Math.min(totalDuration, (i + 1) * chunkSec);
      segments.push({
        id: `part-${i + 1}`,
        label: `পর্ব ${toBnDigits(i + 1)} (${formatBnTime(start)}–${formatBnTime(end)})`,
        start,
        end,
      });
    }
  }

  return segments;
}

/**
 * Computes instantaneous speech loudness (0..1) for lip-sync & voice-ducking.
 */
export function sampleSpeechLevel(
  envelope: number[] | undefined,
  timeInAudio: number
): number {
  if (!envelope || envelope.length === 0 || timeInAudio < 0) return 0;
  const idx = Math.floor(timeInAudio * 10); // 10Hz envelope
  if (idx < 0 || idx >= envelope.length) return 0;
  return envelope[idx] ?? 0;
}
