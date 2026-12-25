import {
  ActionId,
  AudioAnalysis,
  CharacterId,
  ChunkAnchor,
  CoCharacterRole,
  CompareData,
  EmotionId,
  ExportSegment,
  PauseSegment,
  SpeakerId,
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
 * Keeps pasted Bengali text 100% pure & intact:
 * - Normalizes decomposed Unicode (e.g. NFD "ে+া" -> "ো", "য+়" -> "য়", "ড+়" -> "ড়", "ঢ+়" -> "ঢ়")
 * - Preserves U+200C (ZWNJ) and U+200D (ZWJ), which are mandatory for pure Bengali conjuncts like "র‍্য", "ব‍্য", "র‍্যাব"!
 * - Removes only invisible junk (ZWSP U+200B, BOM U+FEFF, control chars) and turns NBSP into regular spaces.
 */
export function normalizePureBengali(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    // Recombine common split Bengali vowel signs copied from PDF/Facebook/Word
    .replace(/\u09C7\u09BE/g, '\u09CB') // ে + া -> ো
    .replace(/\u09C7\u09D7/g, '\u09CC') // ে + ৗ -> ৌ
    .replace(/\u0985\u09BE/g, '\u0986') // অ + া -> আ
    .replace(/\u09AF\u09BC/g, '\u09DF') // য + ় -> য়
    .replace(/\u09A1\u09BC/g, '\u09DC') // ড + ় -> ড়
    .replace(/\u09A2\u09BC/g, '\u09DD') // ঢ + ় -> ঢ়
    .normalize('NFC');
}

/**
 * Splits a Bengali story into readable subtitle lines:
 * 1) Split at "।", "?", "!", ellipsis ("..." / "…"), standalone English ".", and newlines.
 * 2) Preserves decimal numbers like "৩.৫" or "3.5" intact.
 * 3) If a line is longer than ~60 characters, split it again at commas.
 */
export function splitStoryIntoLines(story: string): string[] {
  const normalized = normalizePureBengali(story).trim();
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
  // Never slice mid-word or mid-Bengali conjunct — always break at a word boundary!
  const words = raw.split(/\s+/);
  let out = '';
  for (const w of words) {
    const candidate = out ? `${out} ${w}` : w;
    if (out && candidate.length > 78) break;
    out = candidate;
  }
  return `${(out || words[0] || raw).trim()}…`;
}

export interface ParsedScriptLine {
  spokenText: string;
  speaker?: SpeakerId;
  characterId?: CharacterId;
  emotion?: EmotionId;
  action?: ActionId;
  styleHint?: string;
  rawDirections: string[];
}

const SPEAKER_PREFIX_MAP: Array<{ re: RegExp; speaker: SpeakerId; characterId?: CharacterId }> = [
  { re: /^(?:ডাঃ\s*কান্ত|ডাক্তার\s*কান্ত|ডাক্তার|ডাঃ|ভেটেরিনারি|চিকিৎসক|dr\.?\s*kanto|doctor|vet)/i, speaker: 'vet', characterId: 'vet' },
  { re: /^(?:মিনা|মেয়ে|মা|আম্মা|বোন|আপু|দিদি|ছাত্রী|mina)/i, speaker: 'mina', characterId: 'mina' },
  { re: /^(?:দাদু|নানা|বাবা|আব্বা|বৃদ্ধ|শিক্ষক|স্যার|কৃষক|dadu|teacher)/i, speaker: 'dadu', characterId: 'dadu' },
  { re: /^(?:রাফি|ছেলে|ভাই|ছাত্র|rafi)/i, speaker: 'rafi', characterId: 'rafi' },
  { re: /^(?:বর্ণনাকারী|কথক|narrator)/i, speaker: 'narrator' },
];

const CUE_RULES: Array<{
  re: RegExp;
  style: string;
  emotion?: EmotionId;
  action?: ActionId;
}> = [
  { re: /কান্না|কাঁদ|অশ্রু|ক্রন্দন|ভেজা\s*কণ্ঠ|cry|tear|sob/i, style: 'tearful, trembling, choked-up voice on the verge of crying', emotion: 'sad', action: 'cry' },
  { re: /ফিসফিস|চুপচাপ|গোপনে|মৃদু\s*স্বর|whisper/i, style: 'hushed, intimate whisper with quiet tension', emotion: 'suspense' },
  { re: /যন্ত্রণা|ব্যথা|ছটফট|আর্তনাদ|pain|agony/i, style: 'raw physical or emotional pain and agony, tight trembling breath, heavy pauses', emotion: 'sad' },
  { re: /অস্বস্তি|লজ্জা|দ্বিধা|ইতস্তত|সংকোচ|discomfort|awkward/i, style: 'hesitant, awkward, uneasy human voice with subtle micro-pauses', emotion: 'suspense' },
  { re: /অশান্তি|অস্থির|উদ্বেগ|টেনশন|দুশ্চিন্তা|anxious|restless/i, style: 'anxious, restless, unsettled cadence with uneven hurried breath', emotion: 'suspense' },
  { re: /স্বস্তি|বাঁচলাম|নিশ্চিন্ত|relief/i, style: 'soft relaxed exhale of genuine relief, warm calm returning', emotion: 'calm' },
  { re: /ঈর্ষা|হিংসা|জ্বলে\s*পুড়ে|jealous|envy/i, style: 'tense, guarded, slightly bitter jealous tone', emotion: 'suspense' },
  { re: /বিশ্বাসঘাতক|প্রতারণা|ধোঁকা|বেঈমান|betray/i, style: 'stunned, bitterly hurt and betrayed voice trembling quietly', emotion: 'sad' },
  { re: /সংকল্প|জেদ|প্রতিজ্ঞা|পারেই\s*ছাড়ব|অবশ্যই\s*পারব|determin/i, style: 'fierce, grounded, resolute voice full of unshakable determination', emotion: 'inspire' },
  { re: /কৃতজ্ঞ|ধন্যবাদ|দোয়া\s*করি|শুকরিয়া|gratitud|thankful/i, style: 'warm, humble, deeply grateful and heartfelt tone', emotion: 'love' },
  { re: /একাকী|নিঃসঙ্গ|নির্জন|lonely|alone/i, style: 'quiet, distant, deeply lonely voice with lingering soft silence', emotion: 'sad' },
  { re: /মিনতি|আকুতি|অনুনয়|দয়া\s*করে|হাত\s*জোড়|plead|beg/i, style: 'fragile, trembling, earnestly pleading human tone', emotion: 'regret' },
  { re: /বিস্মিত|মুগ্ধ|অপূর্ব\s*দৃশ্য|wonder|awe/i, style: 'soft breathy awe and heartfelt wonder', emotion: 'happy' },
  { re: /বৃষ্টি|বর্ষা|মেঘলা|টাপুর\s*টুপুর|শ্রাবণ|rain|monsoon/i, style: 'soft, cozy, wistful rainy-day storytelling tone with gentle unhurried flow', emotion: 'calm' },
  { re: /রোদ|রৌদ্র|সকালের\s*আলো|ভোর|সূর্য|sun|morning|warmth/i, style: 'bright, airy, sunlit morning voice radiating fresh warmth and hope', emotion: 'happy' },
  { re: /ছায়া|বটতলা|ঠান্ডা\s*হাওয়া|সন্ধ্যা|বিকেল|shade|breeze|evening/i, style: 'cool, serene, shaded-afternoon calm tone speaking softly and peacefully', emotion: 'calm' },
  { re: /ঝড়|বজ্রপাত|বিদ্যুৎ|তুফান|কালো\s*রাত|storm|thunder/i, style: 'tense, dramatic, urgent storm-night voice rising and falling like thunder', emotion: 'suspense' },
  { re: /আক্ষেপ|আফসোস|অনুতাপ|দীর্ঘশ্বাস|হায়|regret|sigh/i, style: 'deeply wistful, sighing, regretful tone with lingering pauses', emotion: 'regret' },
  { re: /দুঃখ|কষ্ট|বেদনা|হতাশ|মন\s*খারাপ|sad|sorrow/i, style: 'soft, sorrowful, heartbroken tone spoken slowly', emotion: 'sad' },
  { re: /হাস|হেসে|খুশি|আনন্দ|প্রফুল্ল|smile|laugh|happy|joy/i, style: 'warm smiling voice with genuine cheerful laughter in tone', emotion: 'happy' },
  { re: /উত্তেজিত|জোর|চিৎকার|উচ্ছ্বসিত|উল্লাস|excited|shout|cheer/i, style: 'energetic, thrilled, punchy high-energy delivery', emotion: 'excited', action: 'celebrate' },
  { re: /রাগ|ক্রোধ|ঝাঁঝ|ক্ষোভ|গম্ভীর\s*রাগ|angry|furious/i, style: 'firm, sharp, visibly angry and intense delivery', emotion: 'suspense' },
  { re: /অবাক|বিস্ময়|আশ্চর্য|চমক|surpris|shock|amaze/i, style: 'wide-eyed amazed and astonished tone with raised inflection', emotion: 'excited', action: 'think' },
  { re: /ভয়|আতঙ্ক|কাঁপ|রহস্য|সতর্ক|fear|scared|tense|suspense/i, style: 'nervous, hushed, suspenseful voice full of caution', emotion: 'suspense' },
  { re: /ভালোবাস|আদর|স্নেহ|মমতা|কোমল|মায়া|love|tender|gentle/i, style: 'tender, affectionate, deeply caring soft voice', emotion: 'love', action: 'care' },
  { re: /গর্ব|সাহস|অনুপ্রেরণা|দৃঢ়|আত্মবিশ্বাস|proud|inspir|bold/i, style: 'proud, bold, inspiring and resolute delivery', emotion: 'inspire' },
  { re: /ব্যাখ্যা|বুঝা|বোঝা|শিক্ষা|স্পষ্ট|শেখা|explain|teach|clear/i, style: 'clear, patient, friendly teacher explaining step by step', action: 'teach' },
  { re: /প্রশ্ন|কৌতূহল|জিজ্ঞাসা|ভাব|চিন্তা|question|curious|think/i, style: 'curious, thoughtful questioning tone', action: 'think' },
  { re: /টিকা|ভ্যাকসিন|ইনজেকশন|vaccin/i, style: 'calm, reassuring clinical tone', action: 'vaccinate' },
  { re: /ওষুধ|সিরাপ|ট্যাবলেট|medicine/i, style: 'caring, reassuring tone', action: 'give_medicine' },
  { re: /পরীক্ষা|মাইক্রোস্কোপ|চেকআপ|inspect|checkup/i, style: 'focused, attentive scientist tone', action: 'inspect' },
  { re: /জল\s*ঢাল|পানি\s*ঢাল|পানি\s*দি|water/i, style: 'gentle, nurturing tone', action: 'water_plant' },
  { re: /গাছ\s*লাগ|চারা\s*রোপণ|চারা\s*লাগ|বপন|plant/i, style: 'hopeful, caring tone', action: 'plant_tree' },
  { re: /রান্না|ভাত\s*রান্না|তরকারি|cook/i, style: 'warm, homely storytelling tone', action: 'cook' },
  { re: /খাওয়|ভাত\s*খা|খাবার\s*খা|নাস্তা|eat/i, style: 'pleasant, warm everyday tone', action: 'eat' },
  { re: /পানি\s*পান|দুধ\s*পান|চা\s*খা|drink/i, style: 'relaxed, natural tone', action: 'drink' },
  { re: /ঘুম|শুয়ে|বিছানা|sleep/i, style: 'soft, sleepy, peaceful tone', emotion: 'calm', action: 'sleep' },
  { re: /ঝাড়ু|পরিষ্কার|মুছ|clean|sweep/i, style: 'active, cheerful tone', action: 'clean' },
  { re: /ধান\s*কাট|ফসল\s*কাট|মাড়াই|harvest/i, style: 'proud, energetic rural tone', action: 'harvest' },
  { re: /দুধ\s*দোহা|দোহন|milk/i, style: 'warm rural storytelling tone', action: 'milk_cow' },
  { re: /মাছ\s*ধর|বড়শি|জাল|fish/i, style: 'patient, relaxed riverside tone', action: 'fish' },
  { re: /সাঁতার|swim/i, style: 'lively, energetic tone', action: 'swim' },
  { re: /খেল|ফুটবল|ক্রিকেট|play/i, style: 'playful, excited tone', action: 'play_sport' },
  { re: /দোয়া|প্রার্থনা|মোনাজাত|নামাজ|pray/i, style: 'humble, reverent, peaceful tone', emotion: 'calm', action: 'pray' },
  { re: /উপহার|gift/i, style: 'joyful, warm tone', emotion: 'happy', action: 'gift' },
  { re: /গান|গাই|সংগীত|sing/i, style: 'melodic, cheerful tone', action: 'sing' },
  { re: /বাজার|কেনাকাটা|shop/i, style: 'lively everyday tone', action: 'shop' },
  { re: /ফোন|কল|call/i, style: 'natural conversational phone-call voice', action: 'call' },
  { re: /ধীরে|আস্তে|থাম|বিরতি|গভীর\s*শ্বাস|slow|pause|breath/i, style: 'slow, measured pace with deliberate dramatic pauses' },
  { re: /দ্রুত|তাড়াতাড়ি|চটজলদি|fast|quick/i, style: 'lively, brisk, energetic speaking pace' },
  { re: /শান্ত|সাবলীল|স্বাভাবিক|calm|soft/i, style: 'calm, warm, steady conversational tone', emotion: 'calm' },
];

/**
 * Parses inline Bengali/English speaker tags & bracketed acting directions from a script line:
 * Examples:
 *  - `রাফি (কান্নাভেজা কণ্ঠে): আমি আর পারছি না...`
 *  - `[ধীরে ও স্পষ্ট] ভ্যাকসিন শরীরে প্রবেশ করে।`
 *  - `ডাঃ কান্ত [ব্যাখ্যা করে]: প্রথমে নমুনা পরীক্ষা করি।`
 * Strips directions & speaker prefix from `spokenText` so TTS NEVER reads them aloud
 * and subtitles stay clean while emotions, actions, and voice style obey the cue!
 */
export function parseScriptLine(raw: string): ParsedScriptLine {
  let working = raw.replace(/\s+/g, ' ').trim();
  const rawDirections: string[] = [];
  let speaker: SpeakerId | undefined;
  let characterId: CharacterId | undefined;

  // 1) Extract optional leading speaker prefix (with optional inline cue before colon)
  // e.g. "রাফি (কান্নাভেজা কণ্ঠে): ..." or "ডাঃ কান্ত: ..."
  const prefixMatch = working.match(/^([^:ঃ\[\]()]{1,28}?)\s*(?:[\[(]([^\]()]{1,60})[\])]\s*)?[:ঃ]\s*(.+)$/);
  if (prefixMatch) {
    const labelCandidate = prefixMatch[1].trim();
    const matchedSpeaker = SPEAKER_PREFIX_MAP.find((m) => m.re.test(labelCandidate));
    if (matchedSpeaker) {
      speaker = matchedSpeaker.speaker;
      characterId = matchedSpeaker.characterId;
      if (prefixMatch[2]?.trim()) {
        rawDirections.push(prefixMatch[2].trim());
      }
      working = prefixMatch[3].trim();
    }
  }

  // 2) Extract inline (...) and [...] stage directions ONLY when they are real acting cues
  // Ordinary Bengali parenthetical phrases like "(তার বয়স ১০ বছর)" remain 100% intact!
  const cueRegex = /\[([^\]\n]{1,70})\]|\(([^()\n]{1,70})\)/g;
  const stripped = working
    .replace(cueRegex, (full, br: string | undefined, par: string | undefined) => {
      const inside = (br ?? par ?? '').trim();
      if (!inside) return '';
      const isBracketed = br !== undefined;
      const isKnownCue = CUE_RULES.some((r) => r.re.test(inside));
      if (!isKnownCue && !isBracketed) {
        return full;
      }
      // Keep plain numeric/unit or acronym brackets spoken unless clearly a cue
      const looksNumericUnit = /^[\d০-৯.,\s%°+–-]+(মি\.?লি\.?|কেজি|গ্রাম|°C|C|F|দিন|মাস|বছর|ঘণ্টা|টাকা|%)?$/i.test(inside);
      if (looksNumericUnit && !isKnownCue) {
        return full;
      }
      if (/^[A-Z]{2,6}$/.test(inside) && !isKnownCue) {
        return full;
      }
      rawDirections.push(inside);
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .replace(/^\s*[,;—–-]+\s*/, '')
    .trim();

  let emotion: EmotionId | undefined;
  let action: ActionId | undefined;
  const styleHints: string[] = [];

  for (const cue of rawDirections) {
    let matchedAny = false;
    for (const rule of CUE_RULES) {
      if (rule.re.test(cue)) {
        matchedAny = true;
        if (!styleHints.includes(rule.style)) styleHints.push(rule.style);
        if (!emotion && rule.emotion) emotion = rule.emotion;
        if (!action && rule.action) action = rule.action;
      }
    }
    if (!matchedAny && cue.length >= 2) {
      styleHints.push(`perform with this acting direction: ${cue}`);
    }
  }

  return {
    spokenText: stripped || working,
    speaker,
    characterId,
    emotion,
    action,
    styleHint: styleHints.length > 0 ? styleHints.join(', ') : undefined,
    rawDirections,
  };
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
  const clean = parseScriptLine(line).spokenText;
  const spoken = clean.replace(/[\s“”"‘’()[\]{}—–-]/g, '');
  const base = Math.max(4, spoken.length);
  const commaCount = (clean.match(/[,،;]/g) ?? []).length;
  const endBonus = /[।?!…]$/.test(clean.trim()) ? 3.5 : 0;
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
    action?: ActionId;
    coCharacterId?: CharacterId | 'none';
    coCharacterRole?: CoCharacterRole;
    stepLabel?: string;
    compare?: CompareData;
    flowSteps?: string[];
  }>,
  actionOverrides?: Record<string, ActionId>,
  coCharOverrides?: Record<string, CharacterId | 'none'>
): StoryLine[] {
  if (lines.length === 0) return [];

  let boundaries: number[];

  if (!audioAnalysis || audioAnalysis.duration <= 0) {
    const cps = 12.5;
    boundaries = [0];
    let cursor = 0;
    for (const line of lines) {
      const clean = parseScriptLine(line).spokenText;
      const charCount = clean.replace(/\s+/g, '').length;
      const commaPause = (clean.match(/[,،;]/g) ?? []).length * 0.18;
      const endPause = /[।?!…]$/.test(clean.trim()) ? 0.35 : 0.12;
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

  const parsedLines = lines.map((raw) => parseScriptLine(raw));
  const cleanedTexts = parsedLines.map((p) => p.spokenText);
  const assigned = assignScenesToLines(cleanedTexts);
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

  const inferActionLocal = (text: string, sceneId: StoryLine['sceneId']): ActionId => {
    if (/জল\s*ঢাল|পানি\s*ঢাল|পানি\s*দি|সেচ|গাছে\s*পানি/.test(text)) return 'water_plant';
    if (/গাছ\s*লাগ|চারা\s*লাগ|চারা\s*রোপণ|বপন|বীজ\s*বুন/.test(text)) return 'plant_tree';
    if (/দুধ\s*দোহা|দোহন/.test(text)) return 'milk_cow';
    if (/গরুকে\s*খাওয়া|বাছুরকে\s*খাওয়া|মুরগিকে\s*খাওয়া|খাবার\s*দে|ঘাস\s*দে|পশুকে/.test(text)) return 'feed_animal';
    if (/ওষুধ|সিরাপ|ট্যাবলেট|বড়ি\s*খাওয়া|চিকিৎসা\s*ওষুধ/.test(text)) return 'give_medicine';
    if (/টিকা|ভ্যাকসিন|ইনজেকশন|সুই|ইমিউন/.test(text)) return 'vaccinate';
    if (/ধান\s*কাট|ফসল\s*কাট|কাস্তে|মাড়াই/.test(text)) return 'harvest';
    if (/রান্না|চুলা|হাঁড়ি|তরকারি|ভাত\s*রাঁধ/.test(text)) return 'cook';
    if (/ভাত\s*খা|খাবার\s*খা|খাচ্ছে|খাচ্ছি|নাস্তা|খেয়ে|খাই/.test(text)) return 'eat';
    if (/পানি\s*খা|পানি\s*পান|দুধ\s*খা|দুধ\s*পান|চা\s*খা|শরবত/.test(text)) return 'drink';
    if (/ঘুম|ঘুমা|শুয়ে|বিছানা|স্বপ্ন\s*দেখ/.test(text)) return 'sleep';
    if (/ঝাড়ু|পরিষ্কার|মুছ|ধুয়ে/.test(text)) return 'clean';
    if (/লিখ|খাতায়|নোট\s*কর|হিসাব\s*কর/.test(text)) return 'write';
    if (/মাছ\s*ধর|বড়শি|জেলে/.test(text)) return 'fish';
    if (/সাঁতার|সাঁতরা/.test(text)) return 'swim';
    if (/ফুটবল|ক্রিকেট|বল\s*খেল|খেলছে|খেলাধুলা/.test(text)) return 'play_sport';
    if (/দোয়া|প্রার্থনা|মোনাজাত|নামাজ|আরাধনা/.test(text)) return 'pray';
    if (/উপহার|বক্স|গিফট/.test(text)) return 'gift';
    if (/গাড়ি\s*চালা|সাইকেল\s*চালা|মোটরসাইকেল|রাইড|ড্রাইভ/.test(text)) return 'drive';
    if (/হাতুড়ি|তৈরি\s*কর|মেরামত|নির্মাণ|বাড়ি\s*বানা/.test(text)) return 'build';
    if (/গান\s*গাই|গান\s*কর|সুর|মাইক/.test(text)) return 'sing';
    if (/বাজার|কেনাকাটা|দোকান|কিনছে|সবজি/.test(text)) return 'shop';
    if (/মাইক্রোস্কোপ|অণুবীক্ষণ|ল্যাব|পরীক্ষা|জীবাণু|ভাইরাস|ব্যাকটেরিয়া|কোষ|ডিএনএ|DNA|নমুনা|খুঁজে|দেখছে|পর্যবেক্ষণ/.test(text)) {
      return 'inspect';
    }
    if (/স্টেথোস্কোপ|চেকআপ|চিকিৎসা|রোগ নির্ণয়|তাপমাত্রা|জ্বর|চিকিৎসক|পশু হাসপাতাল|হৃৎপিণ্ড|অসুস্থ/.test(text)) {
      return 'checkup';
    }
    if (/বই|পড়া|পড়ছে|পাঠ্য|শিখছে/.test(text)) return 'study';
    if (/বোর্ড|বুঝা|বোঝা|শেখা|শিক্ষক|পয়েন্ট|ধাপ|ব্যাখ্যা|নিয়ম|জেনে রাখো|উপায়|করণীয়/.test(text)) return 'teach';
    if (/ফোন|কল|মেসেজ|ভিডিও কল|খবর|ডাক/.test(text)) return 'call';
    if (/কান্না|কাঁদ|অশ্রু|চোখের জল|দুঃখ|হতাশ|কষ্ট|ভয়|আতঙ্ক/.test(text)) return 'cry';
    if (/জয়|সফল|উল্লাস|অভিনন্দন|পুরস্কার|উৎসব|খুশি|নাচ|হাস|জিত/.test(text)) return 'celebrate';
    if (/ভালোবাস|আদর|যত্ন|স্নেহ|মায়া|জড়িয়ে|সেবা/.test(text)) return 'care';
    if (/কেন|কীভাবে|কিভাবে|জানেন কি|\?|ভাবছে|চিন্তা|প্রশ্ন|সমস্যা|অবাক/.test(text)) return 'think';
    if (/হাঁট|দৌড়|যাচ্ছে|যাত্রা|বেরিয়ে|এগিয়ে|ফিরে|ঘুর|ভ্রমণ/.test(text)) return 'walk';
    if (sceneId === 'vaccine_immune') return 'vaccinate';
    if (sceneId === 'microscope_cell' || sceneId === 'bacteria_virus' || sceneId === 'dna_genetics' || sceneId === 'science_lab') {
      return 'inspect';
    }
    if (sceneId === 'vet_clinic' || sceneId === 'animal_anatomy') return 'checkup';
    if (sceneId === 'diagram_board' || sceneId === 'classroom') return 'teach';
    if (sceneId === 'study_desk') return 'study';
    if (sceneId === 'rain_sad') return 'cry';
    if (sceneId === 'celebration' || sceneId === 'success_door') return 'celebrate';
    if (sceneId === 'hearts') return 'care';
    if (sceneId === 'road_walk') return 'walk';
    return 'none';
  };

  const inferStepLabelLocal = (text: string): string | undefined => {
    if (/^(প্রথমে|প্রথমত|ধাপ ১|শুরুতে)/.test(text.trim())) return 'ধাপ ১';
    if (/^(তারপর|এরপর|দ্বিতীয়ত|ধাপ ২)/.test(text.trim())) return 'ধাপ ২';
    if (/^(তৃতীয়ত|ধাপ ৩|শেষে|অবশেষে)/.test(text.trim())) return 'ধাপ ৩';
    if (/কারণ/.test(text)) return 'কারণ';
    if (/তাই|ফলে|ফলাফল/.test(text)) return 'ফলাফল';
    if (/সাবধান|সতর্ক|কখনোই/.test(text)) return 'সতর্কতা';
    if (/সমাধান|উপায়|করণীয়/.test(text)) return 'সমাধান';
    return undefined;
  };

  const inferCoCharacterLocal = (
    text: string,
    sceneId: StoryLine['sceneId'],
    primaryChar: CharacterId
  ): { coCharacterId?: CharacterId; coCharacterRole?: CoCharacterRole } => {
    const isScienceOrVet =
      sceneId === 'vet_clinic' ||
      sceneId === 'microscope_cell' ||
      sceneId === 'bacteria_virus' ||
      sceneId === 'vaccine_immune' ||
      sceneId === 'animal_anatomy' ||
      sceneId === 'livestock_farm' ||
      sceneId === 'poultry_farm' ||
      sceneId === 'dna_genetics' ||
      sceneId === 'science_lab' ||
      sceneId === 'diagram_board' ||
      /টিকা|ভ্যাকসিন|ভাইরাস|ব্যাকটেরিয়া|কোষ|অ্যান্টিবডি|রোগ|চিকিৎসা|DVM|dvm|বিজ্ঞান|পুষ্টি/.test(text);

    // If a science/DVM/health line doesn't feature Dr. Kanto yet, auto-summon Dr. Kanto to explain!
    if (isScienceOrVet && primaryChar !== 'vet') {
      return { coCharacterId: 'vet', coCharacterRole: 'explain' };
    }
    // If Dr. Kanto is explaining a concept/question, bring in Rafi or Dadu as curious listener/asker
    if (isScienceOrVet && primaryChar === 'vet' && /\?|কেন|কীভাবে|কিভাবে|বুঝ/.test(text)) {
      return {
        coCharacterId: /কৃষক|গরু|খামার|বাছুর|মুরগি/.test(text) ? 'dadu' : 'rafi',
        coCharacterRole: 'ask',
      };
    }
    // If another named character appears alongside the primary speaker, auto-add them to react!
    const words = text.split(BN_WORD_SPLIT).filter(Boolean);
    const mentions: CharacterId[] = [];
    for (const cid of ['vet', 'mina', 'dadu', 'rafi'] as CharacterId[]) {
      if (cid === primaryChar) continue;
      if (CHAR_KEYWORDS[cid].some((kw) => matchesWord(words, kw))) {
        mentions.push(cid);
      }
    }
    if (mentions.length > 0) {
      const other = mentions[0];
      const role: CoCharacterRole =
        other === 'vet' ? 'explain' : /\?|জিজ্ঞাসা|বলল/.test(text) ? 'ask' : 'listen';
      return { coCharacterId: other, coCharacterRole: role };
    }
    return {};
  };

  const inferFlowStepsLocal = (text: string): string[] | undefined => {
    if (text.includes('→') || text.includes('->')) {
      const parts = text
        .split(/→|->/)
        .map((p) => p.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 4);
      if (parts.length >= 2) return parts;
    }
    return undefined;
  };

  const inferCompareLocal = (text: string): CompareData | undefined => {
    if (/বনাম|VS|vs/.test(text)) {
      const parts = text.split(/বনাম|VS|vs/).map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        return {
          leftTitle: 'তুলনা ১',
          leftText: parts[0].slice(0, 56),
          rightTitle: 'তুলনা ২',
          rightText: parts[1].slice(0, 56),
        };
      }
    }
    return undefined;
  };

  return lines.map((rawText, idx) => {
    const parsed = parsedLines[idx];
    const text = parsed.spokenText;
    const baseKey = makeLineOverrideKey(rawText);
    const occ = keyCounts.get(baseKey) ?? 0;
    keyCounts.set(baseKey, occ + 1);
    const key = occ === 0 ? baseKey : `${baseKey}_${occ}`;
    const dialogueText = extractDialogue(text);
    const aiDir = aiDirections?.[key];
    const overrideScene = sceneOverrides?.[key] ?? sceneOverrides?.[String(idx)];
    const overrideChar = characterOverrides?.[key] ?? characterOverrides?.[String(idx)];
    const overrideAction = actionOverrides?.[key];
    const overrideCoChar = coCharOverrides?.[key];
    const resolvedScene = overrideScene ?? aiDir?.sceneId ?? assigned[idx].sceneId;

    // Explicit script speaker > AI speaker > AI char > local keyword detect
    const aiSpeakerIsChar =
      aiDir?.speaker && aiDir.speaker !== 'narrator' ? (aiDir.speaker as CharacterId) : undefined;
    const resolvedChar: CharacterId =
      overrideChar ??
      parsed.characterId ??
      aiSpeakerIsChar ??
      aiDir?.characterId ??
      detectCharacterForLine(text, defaultCharacterId);

    const resolvedSpeaker =
      parsed.speaker ?? aiDir?.speaker;

    const inferredShot: StoryLine['shot'] =
      aiDir?.shot ??
      (dialogueText
        ? 'closeup'
        : idx % 3 === 0
        ? 'wide'
        : idx % 3 === 1
        ? 'medium'
        : 'closeup');
    const resolvedAction: ActionId =
      overrideAction !== undefined
        ? overrideAction
        : parsed.action
        ? parsed.action
        : aiDir?.action && aiDir.action !== 'none'
        ? aiDir.action
        : inferActionLocal(text, resolvedScene);
    const localCo = inferCoCharacterLocal(text, resolvedScene, resolvedChar);
    const resolvedCoChar: CharacterId | undefined =
      overrideCoChar !== undefined
        ? overrideCoChar !== 'none' && overrideCoChar !== resolvedChar
          ? overrideCoChar
          : undefined
        : aiDir?.coCharacterId !== undefined
        ? aiDir.coCharacterId !== 'none' && aiDir.coCharacterId !== resolvedChar
          ? aiDir.coCharacterId
          : undefined
        : localCo.coCharacterId;
    const resolvedCoRole: CoCharacterRole | undefined = resolvedCoChar
      ? aiDir?.coCharacterRole ??
        localCo.coCharacterRole ??
        (resolvedCoChar === 'vet' ? 'explain' : 'listen')
      : undefined;

    const mergedStyle = [parsed.styleHint, aiDir?.style].filter(Boolean).join('. ') || undefined;

    return {
      id: idx,
      overrideKey: key,
      text,
      start: boundaries[idx],
      end: boundaries[idx + 1],
      sceneId: resolvedScene,
      characterId: resolvedChar,
      matchedKeyword: overrideScene || aiDir ? undefined : assigned[idx].matchedKeyword,
      hasDialogue: Boolean(dialogueText) || Boolean(parsed.speaker && parsed.speaker !== 'narrator' && text.length <= 82),
      dialogueText: dialogueText ?? undefined,
      emotion: parsed.emotion ?? aiDir?.emotion,
      speaker: resolvedSpeaker,
      voiceStyle: mergedStyle,
      scriptCue: parsed.rawDirections.length > 0 ? parsed.rawDirections.join(' · ') : undefined,
      shot: inferredShot,
      sfx: aiDir?.sfx && aiDir.sfx !== 'none' ? aiDir.sfx : inferSfx(resolvedScene),
      keyTerm: aiDir?.keyTerm || undefined,
      action: resolvedAction,
      coCharacterId: resolvedCoChar,
      coCharacterRole: resolvedCoRole,
      stepLabel: aiDir?.stepLabel || inferStepLabelLocal(text),
      compare: aiDir?.compare ?? inferCompareLocal(text),
      flowSteps: aiDir?.flowSteps ?? inferFlowStepsLocal(text),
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
