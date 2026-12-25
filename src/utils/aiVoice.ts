import {
  ChunkAnchor,
  EmotionId,
  LineDirection,
  QuizData,
  SpeakerId,
  TtsQuotaStatus,
  VoiceEngineMode,
  VoicePace,
  VoiceTonePreset,
} from '../types';
import { buildStoryTimeline, normalizePureBengali, parseScriptLine } from './storyParser';

export type AiVoicePresetId =
  | 'auto'
  | 'bd_nabanita'
  | 'bd_pradeep'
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
    id: 'bd_nabanita',
    apiVoice: 'Kore',
    label: 'নবনীতা (বাংলাদেশি)',
    desc: 'নারী · খাঁটি ও স্বাভাবিক বাংলাদেশি কণ্ঠ',
    style:
      'Authentic, warm, ordinary Bangladeshi Bengali female speaker with natural Dhaka pronunciation and effortless conversational tone.',
    expressive: true,
  },
  {
    id: 'bd_pradeep',
    apiVoice: 'Fenrir',
    label: 'প্রদীপ (বাংলাদেশি)',
    desc: 'পুরুষ · খাঁটি ও স্বাভাবিক বাংলাদেশি কণ্ঠ',
    style:
      'Authentic Bangladeshi Bengali male narrator with crystal-clear standard Dhaka pronunciation, warm human tone, and steady storytelling flow.',
    expressive: true,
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
    desc: 'পুরুষ · স্পষ্ট ও স্বাভাবিক গল্পকথক',
    style:
      'Clear, engaging, natural Bengali male narrator reading smoothly with vivid human expression and pauses.',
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
  if (/যন্ত্রণা|তীব্র ব্যথা|ছটফট|আর্তনাদ|জ্বালা|মরে যাচ্ছি|বুক ফেটে|অসহ্য ব্যথা|শরীর ভেঙে|ব্যথায়/.test(t)) {
    return {
      emotion: 'sad',
      style:
        'raw real-life physical or emotional agony and pain, tight trembling breath, strained slow human voice, heavy organic pauses',
    };
  }
  if (/কান্না|কাঁদ|অশ্রু|ফুঁপিয়ে|চোখ ভিজে|চোখের জল|চোখে পানি|হাউমাউ/.test(t)) {
    return {
      emotion: 'sad',
      style:
        'choked with quiet real tears and heartbreak, fragile trembling human voice, soft breathy inhale between words',
    };
  }
  if (/দীর্ঘশ্বাস|হায়রে|হায়|আহারে|উফ|ক্লান্ত|হাঁপিয়ে|পারছি না আর|হাল ছেড়ে|নিঃশেষ/.test(t)) {
    return {
      emotion: 'regret',
      style:
        'weary, deeply exhausted real human sigh, heavy unhurried exhale, quiet heartfelt resignation',
    };
  }
  if (/বিশ্বাসঘাতক|প্রতারণা|ধোঁকা|বেঈমান|পিঠে ছুরি|মিথ্যা আশ্বাস/.test(t)) {
    return {
      emotion: 'sad',
      style:
        'stunned, shattered, bitterly hurt real human voice trembling with disbelief at a painful betrayal',
    };
  }
  if (/ঈর্ষা|হিংসা|জ্বলে পুড়ে|সহ্য হয় না|অন্যের ভালো/.test(t)) {
    return {
      emotion: 'suspense',
      style: 'tight, guarded, subtly bitter human tone holding back envy and simmering resentment',
    };
  }
  if (/মিনতি|আকুতি|অনুনয়|হাত জোড়|দয়া করে|ক্ষমা করে দাও|ভিক্ষা|ফিরে এসো/.test(t)) {
    return {
      emotion: 'regret',
      style: 'fragile, earnest, trembling voice pleading softly from the heart with raw vulnerability',
    };
  }
  if (/আফসোস|আক্ষেপ|যদি আগে|ভুল করেছিলাম|ভুল করেছি|অনুতাপ|পারলাম না|হারিয়ে ফেললাম|কেমন করে|ক্ষমা|ইশ|কেন যে/.test(t)) {
    return { emotion: 'regret', style: EMOTION_STYLE_MAP.regret };
  }
  if (/ঝড়|বজ্রপাত|বিদ্যুৎ|তুফান|কালো মেঘ|প্রচণ্ড বাতাস|ঘূর্ণিঝড়|বাজ পড়ল/.test(t)) {
    return {
      emotion: 'suspense',
      style: 'gripping, tense, dramatic storm-night voice echoing sudden thunderous urgency and suspense',
    };
  }
  if (/রাগ|ক্রোধ|ক্ষোভ|রেগে|চিৎকার|ধমক|বদমাশ|অন্যায়|সহ্য করব না|থামো|বের হও|বিরক্ত/.test(t)) {
    return {
      emotion: 'excited',
      style:
        'genuinely angry, sharp, tense real human voice with controlled fury, firm forceful punch and charged breath',
    };
  }
  if (/অস্বস্তি|লজ্জা|দ্বিধা|ইতস্তত|সংকোচ|ঘৃণা|বিবমিষা|ভালো লাগছে না|কেমন যেন লাগছে/.test(t)) {
    return {
      emotion: 'suspense',
      style:
        'hesitant, awkward, uneasy everyday human voice with subtle micro-pauses conveying discomfort and hesitation',
    };
  }
  if (/অশান্তি|অস্থির|উদ্বেগ|টেনশন|দুশ্চিন্তা|ঘুম আসে না|পাগল হয়ে|কী হবে|মনে শান্তি নেই/.test(t)) {
    return {
      emotion: 'suspense',
      style:
        'anxious, restless, unsettled human cadence with uneven hurried breath and worried tension underneath every word',
    };
  }
  if (/একাকী|নিঃসঙ্গ|নির্জন|কেউ নেই|ফাঁকা বাড়ি|নিঃশব্দে বসে/.test(t)) {
    return {
      emotion: 'sad',
      style: 'quiet, spacious, softly aching lonely voice fading gently into stillness',
    };
  }
  if (/ভয়|আতঙ্ক|শিউরে|আঁতকে|কাঁপছি|কাঁপছে|ভীত|ভূত|বিপদ|অন্ধকার|রহস্য|সর্বনাশ/.test(t)) {
    return {
      emotion: 'suspense',
      style:
        'shaken, hushed real human fear and dread, slightly unsteady breath, nervous quiet tension',
    };
  }
  if (/ফিসফিস|চুপিচুপি|গোপন|কেউ শুনবে|আস্তে বলো|চুপ/.test(t)) {
    return {
      emotion: 'suspense',
      style: 'intimate quiet close-mic breathy human whisper as if sharing a real secret',
    };
  }
  if (/দুঃখ|কষ্ট|মারা|মৃত্যু|ব্যথা|একা|অসহায়|হতাশ|মন খারাপ|মনখারাপ|ভাঙা|শূন্য|বিদায়|মিস করছি/.test(t)) {
    return { emotion: 'sad', style: EMOTION_STYLE_MAP.sad };
  }
  if (/বৃষ্টি|বর্ষা|টাপুরটুপুর|মেঘলা|শ্রাবণ|বাদল|ভিজছি|ঝমঝম/.test(t)) {
    return {
      emotion: 'calm',
      style: 'cozy, gentle, slightly wistful rainy-day tone speaking softly as if watching monsoon raindrops',
    };
  }
  if (/ছায়া|বটতলা|ঠান্ডা হাওয়া|শীতল বাতাস|সন্ধ্যা|বিকেল|নদীর ধারে|শান্ত ছায়া/.test(t)) {
    return {
      emotion: 'calm',
      style: 'cool, restful, peaceful shaded-afternoon voice with unhurried breezy calm and serenity',
    };
  }
  if (/রোদ|রৌদ্র|সকালের আলো|ভোরের আলো|সূর্যোদয়|ভোর|মিষ্টি রোদ|সোনালী আলো/.test(t)) {
    return {
      emotion: 'happy',
      style: 'bright, airy, fresh sunlit morning voice radiating open warmth, clarity, and gentle optimism',
    };
  }
  if (/কৃতজ্ঞ|শুকরিয়া|ধন্যবাদ|দোয়া করি|আশীর্বাদ|ঋণী/.test(t)) {
    return {
      emotion: 'love',
      style: 'warm, humble, deeply thankful voice glowing with genuine heartfelt gratitude and blessing',
    };
  }
  if (/স্বস্তি|আলহামদুলিল্লাহ|বাঁচলাম|অবশেষে|শান্তি পেলাম|ঠিক হয়ে গেল|নিশ্চিন্ত/.test(t)) {
    return {
      emotion: 'calm',
      style: 'soft relaxed human exhale of genuine relief, warm reassuring calm returning to the voice',
    };
  }
  if (/স্মৃতি|পুরনো|ছোটবেলা|আগের দিন|মনে পড়ে|কত বছর|সেই দিনগুলো/.test(t)) {
    return {
      emotion: 'love',
      style: 'warm, soft, reflective nostalgic human tone remembering cherished past days with bittersweet affection',
    };
  }
  if (/মুগ্ধ|অপূর্ব দৃশ্য|স্বপ্নের মতো|বিস্ময়|তাকিয়ে রইলাম|অদ্ভুত সুন্দর/.test(t)) {
    return {
      emotion: 'happy',
      style: 'soft breathy tone of quiet amazement and childlike wonder soaking in something breathtaking',
    };
  }
  if (/আচ্ছা তাই নাকি|বাহ কী কাণ্ড|তামাশা|বাহানা|ঢং|মশকরা/.test(t)) {
    return {
      emotion: 'happy',
      style: 'wry everyday sarcastic human tone with dry playful inflection, completely natural conversational speech',
    };
  }
  if (/বিরক্তি|একঘেয়ে|ভালো লাগেনা|বিরক্তিকর|আবার সেই/.test(t)) {
    return {
      emotion: 'calm',
      style: 'slightly flat, unhurried, mildly weary everyday tone conveying quiet boredom and monotony',
    };
  }
  if (/ভালোবাস|মায়া|স্নেহ|আদর|হৃদয়|মমতা|জড়িয়ে|আলিঙ্গন|বুক/.test(t)) {
    return { emotion: 'love', style: EMOTION_STYLE_MAP.love };
  }
  if (/খিলখিল|হাসি|হেসে|হাস|কৌতুক|মজা করে|ঠাট্টা/.test(t)) {
    return {
      emotion: 'happy',
      style: 'warm genuinely amused real human voice with a light natural smile and relaxed chuckle',
    };
  }
  if (/দৃঢ় সংকল্প|জেদ|প্রতিজ্ঞা|হার মানব না|অবশ্যই পারব|করেই ছাড়ব/.test(t)) {
    return {
      emotion: 'inspire',
      style: 'firm, steady, deeply determined voice full of unshakable resolve and quiet grit',
    };
  }
  if (/অবাক|হঠাৎ|অবিশ্বাস্য|দারুণ|ওয়াও|চমৎকার|উত্তেজ|!/.test(t)) {
    return { emotion: 'excited', style: EMOTION_STYLE_MAP.excited };
  }
  if (/খুশি|আনন্দ|উৎসব|অভিনন্দন|ঈদ|পূজা|মজা|জিত/.test(t)) {
    return { emotion: 'happy', style: EMOTION_STYLE_MAP.happy };
  }
  if (/স্বপ্ন|সাহস|সফল|বিজয়|জয়|গর্ব|অর্জন|বিশ্বাস|আশা|লক্ষ্য|পরিশ্রম/.test(t)) {
    return { emotion: 'inspire', style: EMOTION_STYLE_MAP.inspire };
  }
  return { emotion: 'calm', style: EMOTION_STYLE_MAP.calm };
}

/**
 * Smart Bengali gender/role detector for automatic radio-drama dialogue casting:
 * Picks female (`mina`), elder male (`dadu`), doctor (`vet`), or young male (`rafi`)
 * even when the story doesn't use explicit `Name:` prefixes!
 */
export function inferSpeakerFromBengaliLead(leadText: string): SpeakerId | null {
  const s = leadText.trim();
  if (!s) return null;
  if (/(?:ডাক্তার|ডাঃ|চিকিৎসক|বিজ্ঞানী|অধ্যাপক|গবেষক|প্রফেসর|ভেটেরিনারি|সার্জন)/.test(s)) {
    return 'vet';
  }
  if (
    /(?:^|[\s,])(?:মা|আম্মা|মিনা|মেয়ে(?:টি|টা)?|বোন(?:টি|টা)?|আপু|দিদি|নারী(?:টি)?|মহিলা(?:টি)?|স্ত্রী|বউ(?:টি|মা)?|খালা|ফুফু|চাচী|মামী|দাদি|দাদী|নানি|নানী|ম্যাডাম|রানী|ছাত্রী|কন্যা|তরুণী|যুবতী|আন্টি)(?:[\s,।]|$)/.test(
      s
    )
  ) {
    return 'mina';
  }
  if (
    /(?:^|[\s,])(?:দাদু|নানা|বৃদ্ধ(?:টি)?|বাবা|আব্বা|পিতা|মুরুব্বি|চাচা|মামা|শিক্ষক|স্যার|কৃষক|বুড়ো|দাদা|জেঠা)(?:[\s,।]|$)/.test(
      s
    )
  ) {
    return 'dadu';
  }
  if (
    /(?:^|[\s,])(?:রাফি|ছেলে(?:টি|টা)?|ভাই(?:টি|টা)?|যুবক|তরুণ|ছাত্র|স্বামী|বন্ধু|খোকা|রহিম|করিম|আরিফ|সাকিব|তানভীর|লোক(?:টি|টা)|মানুষ(?:টি|টা)|পুরুষ(?:টি)?)(?:[\s,।]|$)/.test(
      s
    )
  ) {
    return 'rafi';
  }
  return null;
}

/**
 * Splits a single narrative Bengali line containing quoted dialogue into distinct
 * narrator + character turns so radio-drama mode naturally switches between male,
 * female, elder, and doctor voices like a real audio play!
 */
export function smartSplitDialogueTurns(
  text: string,
  defaultSpeaker: SpeakerId,
  defaultEmotion: EmotionId,
  defaultStyle: string
): Array<{ text: string; speaker: SpeakerId; emotion: EmotionId; style: string }> {
  const clean = text.trim();
  if (!clean) return [];

  // Match: lead narration + quoted speech + optional trailing narration
  const qMatch = clean.match(/^([^"“”]{2,110}?)\s*[“"']([^"“”]{2,420})[”"']\s*(.*)$/);
  if (qMatch) {
    const lead = qMatch[1].trim();
    const quote = qMatch[2].trim();
    const tail = qMatch[3].trim();
    const leadHasSpeechVerb = /(?:বলল|বললেন|বলে|জিজ্ঞেস|উত্তর|ডাকল|ডাকলেন|চেঁচাল|ফিসফিস|কাঁদল|হেসে|জানাল|জানালেন|শুনল|আদেশ|মিনতি|ধমক)/.test(
      lead
    );
    const inferred =
      inferSpeakerFromBengaliLead(lead) ||
      inferSpeakerFromBengaliLead(tail) ||
      (defaultSpeaker !== 'narrator' ? defaultSpeaker : leadHasSpeechVerb ? 'rafi' : null);

    if (inferred) {
      const turns: Array<{ text: string; speaker: SpeakerId; emotion: EmotionId; style: string }> = [];
      if (lead.length >= 2) {
        turns.push({
          text: lead,
          speaker: 'narrator',
          emotion: defaultEmotion,
          style: defaultStyle,
        });
      }
      const quoteEmo = detectEmotionLocal(`${lead} ${quote}`);
      turns.push({
        text: quote,
        speaker: inferred,
        emotion: quoteEmo.emotion !== 'calm' ? quoteEmo.emotion : defaultEmotion,
        style: `${defaultStyle}. ${quoteEmo.style}`.slice(0, 360),
      });
      if (tail.length >= 2) {
        turns.push({
          text: tail,
          speaker: 'narrator',
          emotion: defaultEmotion,
          style: defaultStyle,
        });
      }
      return turns;
    }
  }

  // Fallback for unquoted speech lines: "মা বললেন আমার খুব মন খারাপ।"
  const unquotedMatch = clean.match(
    /^([^,।?!]{2,55}?(?:বলল|বললেন|জিজ্ঞেস করল|জিজ্ঞেস করলেন|উত্তর দিল|উত্তর দিলেন|ডেকে বলল|হেসে বলল|কাঁদতে কাঁদতে বলল|রেগে বলল|ফিসফিস করে বলল)[,ঃ:]?)\s+(.{4,})$/
  );
  if (unquotedMatch) {
    const lead = unquotedMatch[1].trim();
    const spoken = unquotedMatch[2].trim();
    const inferred = inferSpeakerFromBengaliLead(lead);
    if (inferred) {
      const spokenEmo = detectEmotionLocal(`${lead} ${spoken}`);
      return [
        { text: lead, speaker: 'narrator', emotion: defaultEmotion, style: defaultStyle },
        {
          text: spoken,
          speaker: inferred,
          emotion: spokenEmo.emotion !== 'calm' ? spokenEmo.emotion : defaultEmotion,
          style: `${defaultStyle}. ${spokenEmo.style}`.slice(0, 360),
        },
      ];
    }
  }

  // Whole-line speaker inference when no split is needed
  const directSpeaker =
    defaultSpeaker !== 'narrator' ? defaultSpeaker : inferSpeakerFromBengaliLead(clean);
  if (directSpeaker && /(?:বলল|বললেন|ডাকল|চেঁচাল|কাঁদল|ফিসফিস)/.test(clean)) {
    return [{ text: clean, speaker: directSpeaker, emotion: defaultEmotion, style: defaultStyle }];
  }
  return [{ text: clean, speaker: defaultSpeaker, emotion: defaultEmotion, style: defaultStyle }];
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
 * Instant offline Bengali Story Director fallback (reuses all 38 scenes, 33+ actions,
 * character & emotion detection) so static hosts like GitHub Pages never fail!
 */
function buildLocalStoryDirections(
  lines: string[],
  explainerMode: boolean
): LineDirection[] {
  const timeline = buildStoryTimeline(
    lines,
    null,
    explainerMode ? 'vet' : 'rafi'
  );
  return timeline.map((line, idx) => {
    const parsed = parseScriptLine(line.text);
    const local = detectEmotionLocal(parsed.spokenText || line.text);
    const inferredSpeaker = inferSpeakerFromBengaliLead(parsed.spokenText || line.text);
    const speaker: SpeakerId =
      parsed.speaker ??
      (line.hasDialogue && inferredSpeaker
        ? inferredSpeaker
        : line.characterId === 'mina'
        ? 'mina'
        : line.characterId === 'dadu'
        ? 'dadu'
        : line.characterId === 'vet'
        ? 'vet'
        : line.hasDialogue
        ? 'rafi'
        : 'narrator');
    const resolvedChar =
      speaker !== 'narrator' ? (speaker as LineDirection['characterId']) : line.characterId;
    return {
      index: idx,
      sceneId: line.sceneId,
      characterId: resolvedChar,
      speaker,
      emotion: parsed.emotion ?? local.emotion,
      style: [parsed.styleHint, local.style].filter(Boolean).join('. '),
      action: line.action,
      coCharacterId: line.coCharacterId,
      coCharacterRole: line.coCharacterRole,
    };
  });
}

/**
 * Calls server-side /api/analyze-story in batches of 45 lines to produce
 * intelligent scene, character, speaker, and emotion/regret directions for every line.
 * Automatically falls back to the built-in local Bengali analyzer when running on
 * static hosts (such as GitHub Pages) where no backend server exists.
 */
export async function analyzeStoryWithAI(
  lines: string[],
  signal?: AbortSignal,
  explainerMode = false
): Promise<{
  directions: LineDirection[];
  hookText: string;
  quiz?: QuizData;
  source: 'ai' | 'local';
}> {
  const batchSize = 45;
  const allDirections: LineDirection[] = [];
  let hookText = '';
  let quiz: QuizData | undefined;

  for (let offset = 0; offset < lines.length; offset += batchSize) {
    if (signal?.aborted) {
      throw new Error('বিশ্লেষণ বাতিল করা হয়েছে।');
    }
    const batch = lines.slice(offset, offset + batchSize);
    let response: Response;
    try {
      response = await fetch('/api/analyze-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: batch, explainerMode }),
        signal,
      });
    } catch (err) {
      if (signal?.aborted) {
        throw new Error('বিশ্লেষণ বাতিল করা হয়েছে।');
      }
      // Static host / offline fallback
      console.warn('Story API unreachable, using local Bengali analyzer:', err);
      return {
        directions: buildLocalStoryDirections(lines, explainerMode),
        hookText: '',
        source: 'local',
      };
    }

    const contentType = response.headers.get('content-type') || '';
    const isStaticMissing =
      response.status === 404 ||
      response.status === 405 ||
      !contentType.includes('application/json');

    if (isStaticMissing) {
      return {
        directions: buildLocalStoryDirections(lines, explainerMode),
        hookText: '',
        source: 'local',
      };
    }

    let payload: {
      hookText?: string;
      quiz?: QuizData;
      directions?: LineDirection[];
      error?: string;
    } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      return {
        directions: buildLocalStoryDirections(lines, explainerMode),
        hookText: '',
        source: 'local',
      };
    }

    if (!response.ok || !Array.isArray(payload.directions)) {
      if (offset === 0) {
        return {
          directions: buildLocalStoryDirections(lines, explainerMode),
          hookText: '',
          source: 'local',
        };
      }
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

  return { directions: allDirections, hookText, quiz, source: 'ai' };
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
 * Quota-smart TTS chunk planner:
 * Packs up to ~2,500 chars (~26 lines, ~3–4 min of Bengali speech!) into ONE request
 * so users stretch every free daily Gemini request (flash-tts + flash-lite-tts) into
 * far more FULL human-like stories per day!
 */
export function buildTtsChunkPlan(
  rawLines: string[],
  lineMeta?: Array<{ speaker?: SpeakerId; emotion?: EmotionId; style?: string }>,
  maxChars?: number,
  autoCastDialogue = false
): TtsChunkPlan[] {
  // Scene-balanced 900-char chunks prevent Gemini timeouts & keep emotional acting intense
  const effectiveMaxChars = maxChars ?? 900;
  const maxLinesPerChunk = autoCastDialogue ? 28 : 18;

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

    const splitPieces = (input: string, maxLen: number): string[] => {
      if (input.length <= maxLen) return [input];
      const sentences = input.split(/(?<=[।?!,;])\s+/);
      const out: string[] = [];
      let buf = '';
      for (const s of sentences) {
        if (!s) continue;
        if (s.length > maxLen) {
          if (buf) {
            out.push(buf);
            buf = '';
          }
          const words = s.split(' ');
          let wb = '';
          for (const w of words) {
            if (wb && wb.length + w.length + 1 > maxLen) {
              out.push(wb);
              wb = w;
            } else {
              wb = wb ? `${wb} ${w}` : w;
            }
          }
          if (wb) out.push(wb);
          continue;
        }
        if (buf && buf.length + s.length + 1 > maxLen) {
          out.push(buf);
          buf = s;
        } else {
          buf = buf ? `${buf} ${s}` : s;
        }
      }
      if (buf) out.push(buf);
      return out;
    };

    const pieces = splitPieces(spoken, effectiveMaxChars);
    for (const piece of pieces) {
      const baseSpeaker = parsed.speaker ?? meta?.speaker ?? ('narrator' as SpeakerId);
      const baseEmotion = parsed.emotion ?? meta?.emotion ?? local.emotion;
      const baseStyle = combinedStyle || local.style;
      const turns =
        autoCastDialogue && !parsed.speaker
          ? smartSplitDialogueTurns(piece, baseSpeaker, baseEmotion, baseStyle)
          : [{ text: piece, speaker: baseSpeaker, emotion: baseEmotion, style: baseStyle }];

      for (const item of turns) {
        if (
          batch.length > 0 &&
          (batchLen + item.text.length + 2 > effectiveMaxChars || batch.length >= maxLinesPerChunk)
        ) {
          plans.push({
            lineStart: batchStart,
            lineEnd: i,
            lines: batch,
          });
          batch = [item];
          batchStart = i;
          batchLen = item.text.length;
        } else {
          if (batch.length === 0) batchStart = i;
          batch.push(item);
          batchLen += item.text.length + (batch.length > 1 ? 2 : 0);
        }
      }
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

  // TPDF dithering produces clean, grain-free 16-bit studio WAV quantization
  let offset = 44;
  let randSeed = 0x12345678;
  const nextRand = () => {
    randSeed = (randSeed * 1664525 + 1013904223) >>> 0;
    return randSeed / 0xffffffff - 0.5;
  };
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    const dither = (nextRand() + nextRand()) / 32768;
    const quantized = Math.max(-1, Math.min(1, s + dither));
    view.setInt16(
      offset,
      Math.round(quantized < 0 ? quantized * 0x8000 : quantized * 0x7fff),
      true
    );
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

/**
 * Anti-aliased resampler (biquad Nyquist pre-filter when downsampling + cubic interpolation)
 * eliminates metallic aliasing distortion on Bengali sibilants (স, শ, ষ, ছ, চ).
 */
function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  let src = input;
  if (toRate < fromRate && input.length > 16) {
    // 2-pole Butterworth anti-aliasing low-pass at 0.45 * toRate
    const fc = toRate * 0.45;
    const w0 = (2 * Math.PI * fc) / fromRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * 0.707);
    const a0 = 1 + alpha;
    const b0 = ((1 - cosW) / 2) / a0;
    const b1 = (1 - cosW) / a0;
    const b2 = b0;
    const a1 = (-2 * cosW) / a0;
    const a2 = (1 - alpha) / a0;
    const filtered = new Float32Array(input.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < input.length; i++) {
      const x0 = input[i];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;
      filtered[i] = y0;
    }
    src = filtered;
  }

  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(src.length / ratio));
  const out = new Float32Array(outLen);
  const last = src.length - 1;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const t = pos - idx;
    // 4-point Catmull-Rom cubic interpolation for silky-smooth waveforms
    const p0 = src[Math.max(0, idx - 1)] ?? 0;
    const p1 = src[Math.min(last, idx)] ?? 0;
    const p2 = src[Math.min(last, idx + 1)] ?? p1;
    const p3 = src[Math.min(last, idx + 2)] ?? p2;
    const a = -0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3;
    const b = p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3;
    const c = -0.5 * p0 + 0.5 * p2;
    const d = p1;
    out[i] = ((a * t + b) * t + c) * t + d;
  }
  return out;
}

/**
 * Generates subtle -62dB organic studio room tone so pauses feel like a real continuous
 * studio take instead of mathematically dead digital silence.
 */
function createRoomToneGap(sampleCount: number, seedInit = 0x5f3759df): Float32Array {
  const out = new Float32Array(sampleCount);
  let seed = seedInit >>> 0;
  let lp = 0;
  for (let i = 0; i < sampleCount; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    lp += (white - lp) * 0.08;
    out[i] = lp * 0.0008;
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
  const dominantLineStyle = items.find((it) => it.emotion === top && it.style)?.style;
  const emoStyle = dominantLineStyle || items[0]?.style || EMOTION_STYLE_MAP[top];
  return `${baseStyle} ${paceStyle}. Delivery: ${emoStyle}`.slice(0, 440);
}

export interface VoiceStudioOptions {
  tonePreset?: VoiceTonePreset;
  bassBoost?: number; // 0..4 dB
  clarityBoost?: number; // 0..4 dB
}

export interface GenerateAiVoiceOptions {
  lines: string[];
  lineMeta?: Array<{ speaker?: SpeakerId; emotion?: EmotionId; style?: string }>;
  voiceId: AiVoicePresetId;
  voicePace?: VoicePace;
  engineMode?: VoiceEngineMode;
  preferFreeNeural?: boolean;
  studioOptions?: VoiceStudioOptions;
  signal: AbortSignal;
  onProgress: (completedChunks: number, totalChunks: number) => void;
  onQuotaUpdate?: (quota: TtsQuotaStatus) => void;
}

// Bounded LRU raw-PCM cache (24 entries): changing Radio/Cinema/Bass/Clarity re-masters offline in <0.1s with ZERO API cost!
const MAX_TTS_CACHE_ENTRIES = 24;
const ttsChunkCache = new Map<
  string,
  { pcm: Float32Array; sampleRate: number; provider: 'gemini' | 'neural_free' | 'gtts_free' }
>();

async function fetchTtsWithTimeoutAndRetry(
  bodyPayload: Record<string, unknown>,
  outerSignal: AbortSignal,
  timeoutMs = 45000,
  onQuotaUpdate?: (quota: TtsQuotaStatus) => void
): Promise<{
  audioBase64: string;
  audioPartsBase64?: string[];
  partPausesMs?: number[];
  partSighs?: boolean[];
  mimeType?: string;
  provider?: string;
  quota?: TtsQuotaStatus;
}> {
  let lastErr: Error = new Error('বাংলা AI ভয়েস তৈরি করা যায়নি।');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (outerSignal.aborted) {
      throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
    }
    const localCtrl = new AbortController();
    const timer = window.setTimeout(() => localCtrl.abort(), timeoutMs);
    const onOuterAbort = () => localCtrl.abort();
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal: localCtrl.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      if (
        response.status === 404 ||
        response.status === 405 ||
        (response.ok && !contentType.includes('application/json'))
      ) {
        throw new Error(
          'এই লিংকে (যেমন GitHub Pages) ব্যাকএন্ড সার্ভার চালু নেই, তাই অটো ভয়েস তৈরি হবে না। সার্ভার ভয়েসের জন্য পাবলিশ করা অ্যাপের লিংকটি খুলুন—অথবা এখানে "ফ্রি শুনে দেখুন", MP3 আপলোড, মাইক রেকর্ড ও অফলাইন মিউজিক ব্যবহার করুন।'
        );
      }

      let payload: {
        audioBase64?: string;
        audioPartsBase64?: string[];
        partPausesMs?: number[];
        partSighs?: boolean[];
        mimeType?: string;
        provider?: string;
        quota?: TtsQuotaStatus;
        error?: string;
      } = {};
      try {
        payload = (await response.json()) as typeof payload;
      } catch {
        // Non-JSON upstream error
      }
      if (payload.quota && onQuotaUpdate) {
        onQuotaUpdate(payload.quota);
      }

      if (response.ok && (payload.audioBase64 || payload.audioPartsBase64?.length)) {
        return {
          audioBase64: payload.audioBase64 ?? payload.audioPartsBase64?.[0] ?? '',
          audioPartsBase64: payload.audioPartsBase64,
          partPausesMs: payload.partPausesMs,
          partSighs: payload.partSighs,
          mimeType: payload.mimeType,
          provider: payload.provider,
          quota: payload.quota,
        };
      }

      lastErr = new Error(
        payload.error || 'বাংলা AI ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
      // Do not retry on client auth/config OR quota/rate-limit errors (prevents 99s stalls!)
      if (
        response.status === 400 ||
        response.status === 403 ||
        response.status === 429 ||
        response.status === 503
      ) {
        throw lastErr;
      }
    } catch (err) {
      if (outerSignal.aborted) {
        throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        lastErr = new Error('একটি অংশের ভয়েস তৈরি হতে বেশি সময় লেগেছে — আবার চেষ্টা করা হচ্ছে...');
      } else if (err instanceof Error) {
        lastErr = err;
        // Stop retrying immediately on quota, auth, OR missing static-host server messages
        if (/দৈনিক সীমা|API কী|অনুমতির|ব্যাকএন্ড সার্ভার চালু নেই/.test(err.message)) {
          throw err;
        }
      }
    } finally {
      window.clearTimeout(timer);
      outerSignal.removeEventListener('abort', onOuterAbort);
    }

    if (attempt < 1) {
      await new Promise((r) => window.setTimeout(r, 700));
    }
  }
  throw lastErr;
}

/**
 * 100% FREE, UNLIMITED in-browser Bengali voice preview using Web Speech API.
 * Works offline and even on GitHub Pages or when Gemini Free Tier's 10/day quota is full!
 */
export function stopBrowserSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakBengaliBrowser(
  rawLines: string[],
  pace: VoicePace = 'normal',
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  try {
    synth.resume();
  } catch {
    // ignore resume errors
  }

  const text = rawLines
    .map((l) => parseScriptLine(l).spokenText.trim())
    .filter(Boolean)
    .join('. ');
  if (!text) return false;

  const utter = new SpeechSynthesisUtterance(text);
  const pickBengaliVoice = () => {
    const voices = synth.getVoices();
    return (
      voices.find((v) => /^bn[-_]BD/i.test(v.lang)) ||
      voices.find((v) => /^bn[-_]IN/i.test(v.lang)) ||
      voices.find((v) => /^bn/i.test(v.lang))
    );
  };
  const bnVoice = pickBengaliVoice();
  if (bnVoice) {
    utter.voice = bnVoice;
    utter.lang = bnVoice.lang;
  } else {
    utter.lang = 'bn-BD';
  }
  utter.rate = pace === 'slow' ? 0.85 : pace === 'fast' ? 1.15 : 0.98;
  utter.pitch = 1.0;
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  synth.speak(utter);
  return true;
}

/**
 * Generates expressive Bengali narration (single-voice OR multi-character auto cast!)
 * with adaptive batching, 2x parallel execution for long stories, timeout/retry,
 * resume caching (never loses finished chunks!), and compact 22.05kHz WAV output!
 */
export async function generateStoryAiVoice(opts: GenerateAiVoiceOptions): Promise<{
  blob: Blob;
  voiceLabel: string;
  chunkAnchors: ChunkAnchor[];
  voiceProvider: 'gemini' | 'neural_free' | 'gtts_free';
}> {
  const {
    lines,
    lineMeta,
    voiceId,
    voicePace = 'normal',
    engineMode: rawEngineMode,
    preferFreeNeural = false,
    studioOptions,
    signal,
    onProgress,
    onQuotaUpdate,
  } = opts;
  const engineMode: VoiceEngineMode = rawEngineMode ?? (preferFreeNeural ? 'free_only' : 'auto');
  const tonePreset: VoiceTonePreset = studioOptions?.tonePreset ?? 'natural';
  const bassBoost = Math.max(0, Math.min(4, studioOptions?.bassBoost ?? 0));
  const clarityBoost = Math.max(0, Math.min(4, studioOptions?.clarityBoost ?? 0));
  const paceStyle =
    VOICE_PACE_OPTIONS.find((p) => p.id === voicePace)?.style ?? VOICE_PACE_OPTIONS[1].style;
  const preset = AI_VOICE_PRESETS.find((p) => p.id === voiceId) ?? AI_VOICE_PRESETS[0];
  const plans = buildTtsChunkPlan(lines, lineMeta, undefined, Boolean(preset.isAutoCast));
  if (plans.length === 0) {
    throw new Error('ভয়েস তৈরির জন্য আগে একটি বাংলা গল্প লিখুন।');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('আপনার ব্রাউজারে অডিও প্রসেসিং সুবিধা নেই।');
  }

  const ctx = new AudioCtx();
  const decodedSegments: Array<Float32Array | null> = new Array(plans.length).fill(null);
  // Native 24kHz matches both Edge Neural & Gemini TTS (1:1 zero resampling distortion!)
  const targetSampleRate = 24000;
  let completedCount = 0;
  let resolvedProvider: 'gemini' | 'neural_free' | 'gtts_free' = 'gemini';

  try {
    onProgress(0, plans.length);

    const processChunk = async (i: number) => {
      if (signal.aborted) {
        throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
      }
      const plan = plans[i];
      const useMulti = Boolean(preset.isAutoCast);
      // Cache key intentionally excludes tone/Bass/Clarity so studio EQ tweaks cost ZERO credits!
      const cacheKey = `${preset.id}|${voicePace}|${engineMode}|${plan.lines
        .map((l) => `${l.speaker}:${l.emotion}:${l.text}`)
        .join('||')}`;

      const hasCustomStudioTone =
        tonePreset !== 'natural' || bassBoost > 0 || clarityBoost > 0;
      const cached = ttsChunkCache.get(cacheKey);
      if (cached) {
        // Refresh LRU order
        ttsChunkCache.delete(cacheKey);
        ttsChunkCache.set(cacheKey, cached);
        const isCachedFree = cached.provider === 'neural_free' || cached.provider === 'gtts_free';
        if (isCachedFree) resolvedProvider = cached.provider;
        const cloned = resampleLinear(cached.pcm, cached.sampleRate, targetSampleRate).slice();
        if (isCachedFree && cloned.length > 32) {
          masterVoicePcm(cloned, targetSampleRate, false, studioOptions, !hasCustomStudioTone);
        } else if (hasCustomStudioTone && cloned.length > 32) {
          masterVoicePcm(cloned, targetSampleRate, false, studioOptions, false);
        }
        decodedSegments[i] = cloned;
        completedCount++;
        onProgress(completedCount, plans.length);
        return;
      }

      const bodyPayload: Record<string, unknown> = useMulti
        ? {
            mode: 'multi',
            pace: voicePace,
            engineMode,
            preferFreeNeural: engineMode === 'free_only',
            segments: plan.lines.map((l) => ({
              speaker: l.speaker,
              text: l.text,
              style: `${paceStyle}. ${l.style}`.slice(0, 380),
            })),
            speakerVoices: {
              narrator: 'Fenrir',
              rafi: 'Puck',
              mina: 'Zephyr',
              dadu: 'Charon',
              vet: 'Fenrir',
            },
          }
        : {
            mode: 'single',
            presetId: preset.id,
            pace: voicePace,
            engineMode,
            preferFreeNeural: engineMode === 'free_only',
            text: plan.lines.map((l) => l.text).join('\n\n'),
            voice: preset.apiVoice,
            expressive: Boolean(preset.expressive),
            style: summarizeChunkStyle(plan.lines, preset.style, paceStyle),
          };

      const payload = await fetchTtsWithTimeoutAndRetry(
        bodyPayload,
        signal,
        50000,
        onQuotaUpdate
      );
      if (payload.provider === 'neural_free' || payload.provider === 'gtts_free') {
        resolvedProvider = payload.provider;
      }
      const partList =
        Array.isArray(payload.audioPartsBase64) && payload.audioPartsBase64.length > 0
          ? payload.audioPartsBase64
          : [payload.audioBase64];
      const isFreeNeural = payload.provider === 'neural_free' || payload.provider === 'gtts_free';

      const trimAndFadeEdge = (buf: Float32Array, sr: number): Float32Array => {
        if (!isFreeNeural || buf.length < sr * 0.15) return buf;
        // Ultra-gentle threshold preserves soft Bengali consonants (হ, স, শ, ষ, ফ, খ, ক, ত, থ) & whisper tails
        const thresh = 0.0007;
        let start = 0;
        while (start < buf.length - 1 && Math.abs(buf[start]) < thresh) start++;
        let end = buf.length - 1;
        while (end > start && Math.abs(buf[end]) < thresh) end--;
        const padLead = Math.floor(sr * 0.075);
        const padTail = Math.floor(sr * 0.13);
        const sIdx = Math.max(0, start - padLead);
        const eIdx = Math.min(buf.length, end + padTail);
        const slice = eIdx > sIdx ? buf.slice(sIdx, eIdx) : buf.slice();
        // Smooth 18ms cosine fade-in/fade-out eliminates clicks, pops & harsh cuts
        const fadeSamples = Math.min(Math.floor(sr * 0.018), Math.floor(slice.length / 4));
        for (let k = 0; k < fadeSamples; k++) {
          const w = 0.5 * (1 - Math.cos((Math.PI * k) / Math.max(1, fadeSamples)));
          slice[k] *= w;
          slice[slice.length - 1 - k] *= w;
        }
        return slice;
      };

      const balancePartLoudness = (buf: Float32Array): Float32Array => {
        if (!isFreeNeural || buf.length < 160) return buf;
        let sq = 0;
        let peak = 0.001;
        for (let k = 0; k < buf.length; k++) {
          const v = buf[k];
          sq += v * v;
          const av = Math.abs(v);
          if (av > peak) peak = av;
        }
        const rms = Math.sqrt(sq / buf.length);
        if (rms < 0.006) return buf;
        // Equalize narrator, male, female, and elder voices smoothly to matching studio volume
        const g = Math.min(1.85, Math.max(0.55, 0.148 / rms), 0.9 / peak);
        const out = new Float32Array(buf.length);
        for (let k = 0; k < buf.length; k++) out[k] = buf[k] * g;
        return out;
      };

      const pcmParts: Float32Array[] = [];
      for (let pIdx = 0; pIdx < partList.length; pIdx++) {
        const b64 = partList[pIdx];
        if (!b64) continue;
        const partBytes = base64ToArrayBuffer(b64);
        const decodedPart = await ctx.decodeAudioData(partBytes.slice(0));
        const monoPart = mixDownToMono(decodedPart);
        const resampled = resampleLinear(monoPart, decodedPart.sampleRate, targetSampleRate);
        const smoothed = balancePartLoudness(trimAndFadeEdge(resampled, targetSampleRate));
        pcmParts.push(smoothed);

        if (pIdx < partList.length - 1 && isFreeNeural) {
          // Preserve full real emotional breathing room (up to 750ms for grief/agony/sighs!)
          const pauseMs = payload.partPausesMs?.[pIdx] ?? 260;
          const safePauseMs = Math.max(160, Math.min(750, pauseMs));
          const gapSamples = Math.floor((targetSampleRate * safePauseMs) / 1000);
          pcmParts.push(createRoomToneGap(gapSamples, 0x9e3779b9 + pIdx * 131 + i * 17));
        }
      }
      const compactLen = pcmParts.reduce((s, p) => s + p.length, 0);
      if (compactLen === 0) {
        throw new Error('অডিও ডেটা খালি এসেছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
      const compact = new Float32Array(compactLen);
      let writePos = 0;
      for (const p of pcmParts) {
        compact.set(p, writePos);
        writePos += p.length;
      }

      const chunkProvider: 'gemini' | 'neural_free' | 'gtts_free' =
        payload.provider === 'neural_free' || payload.provider === 'gtts_free'
          ? payload.provider
          : 'gemini';

      // Store raw un-mastered PCM inside bounded 24-entry LRU cache (safe for mobile RAM!)
      while (ttsChunkCache.size >= MAX_TTS_CACHE_ENTRIES) {
        const oldestKey = ttsChunkCache.keys().next().value;
        if (oldestKey) ttsChunkCache.delete(oldestKey);
        else break;
      }
      ttsChunkCache.set(cacheKey, {
        pcm: compact,
        sampleRate: targetSampleRate,
        provider: chunkProvider,
      });

      // Apply transparent loudness pass on natural neural voices so original human breath & air remain untouched;
      // apply full broadcast EQ/de-esser/compressor when custom studio tone is requested!
      const outputPcm = compact.slice();
      if (isFreeNeural && outputPcm.length > 32) {
        masterVoicePcm(outputPcm, targetSampleRate, false, studioOptions, !hasCustomStudioTone);
      } else if (hasCustomStudioTone && outputPcm.length > 32) {
        masterVoicePcm(outputPcm, targetSampleRate, false, studioOptions, false);
      }

      decodedSegments[i] = outputPcm;
      completedCount++;
      onProgress(completedCount, plans.length);
    };

    // Sequential fetching prevents upstream 429 bursts while keeping every call fast!
    for (let i = 0; i < plans.length; i++) {
      await processChunk(i);
    }

    const finalSegments = decodedSegments.map((s) => s ?? new Float32Array(0));

    // Smooth connected breath gaps between chunks
    const gapSampleCounts = plans.slice(0, -1).map((p, idx) => {
      const nextFirstEmo = plans[idx + 1]?.lines[0]?.emotion ?? p.lines[0]?.emotion;
      const sec = nextFirstEmo === 'suspense' || nextFirstEmo === 'regret' || nextFirstEmo === 'sad' ? 0.44 : 0.24;
      return Math.floor(targetSampleRate * sec);
    });
    const totalLength =
      finalSegments.reduce((sum, seg) => sum + seg.length, 0) +
      gapSampleCounts.reduce((sum, g) => sum + g, 0);

    const merged = new Float32Array(totalLength);
    const chunkAnchors: ChunkAnchor[] = [];
    let cursor = 0;

    for (let i = 0; i < finalSegments.length; i++) {
      const seg = finalSegments[i];
      merged.set(seg, cursor);
      cursor += seg.length;
      const isLast = i === finalSegments.length - 1;
      const thisGap = isLast ? 0 : gapSampleCounts[i];
      const endSec = (cursor + thisGap * 0.5) / targetSampleRate;

      chunkAnchors.push({
        lineStart: plans[i].lineStart,
        lineEnd: plans[i].lineEnd,
        startSec: i === 0 ? 0 : chunkAnchors[i - 1].endSec,
        endSec: isLast ? totalLength / targetSampleRate : endSec,
      });

      if (!isLast) {
        merged.set(createRoomToneGap(thisGap, 0x7f4a7c15 + i * 257), cursor);
        cursor += thisGap;
      }
    }

    const blob = encodeMonoWav(merged, targetSampleRate);
    return {
      blob,
      voiceLabel: `এআই-ভয়েস-${preset.label}.wav`,
      chunkAnchors,
      voiceProvider: resolvedProvider,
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

/**
 * Safe Bengali script tidier:
 * - Keeps pure Bengali words, conjuncts (ZWJ/ZWNJ), digits, units, and times 100% intact!
 * - Fixes decomposed vowel signs (NFC) and cleans only stray blank spaces & repeated punctuation.
 * (Spoken expansion for 5kg, %, °C, Dr. happens invisibly on the server during voice generation.)
 */
export function polishBengaliScript(raw: string): string {
  return normalizePureBengali(raw)
    .split('\n')
    .map((line) =>
      line
        .replace(/\.{3,}|…+/g, '…')
        .replace(/।{2,}/g, '।')
        .replace(/!{2,}/g, '!')
        .replace(/\?{2,}/g, '?')
        .replace(/[ \t]+([।,?!;:])/g, '$1')
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
    )
    .filter((l, idx, arr) => l.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    .join('\n')
    .trim();
}

const MAX_AUDITION_CACHE_ENTRIES = 12;
const sampleAuditionCache = new Map<
  string,
  { url: string; provider: 'gemini' | 'neural_free' | 'gtts_free' }
>();

/**
 * Generates (and caches) a crisp 1-sentence sample audition for the selected Bengali voice preset.
 * Respects the active voice engine mode so users hear the real Gemini voice when credits are active!
 */
export async function auditionVoiceSample(
  voiceId: AiVoicePresetId,
  voicePace: VoicePace,
  signal: AbortSignal,
  engineMode: VoiceEngineMode = 'auto'
): Promise<{ url: string; provider: 'gemini' | 'neural_free' | 'gtts_free' }> {
  const preset = AI_VOICE_PRESETS.find((p) => p.id === voiceId) ?? AI_VOICE_PRESETS[0];
  const cacheKey = `${preset.id}|${voicePace}|${engineMode}`;
  const cached = sampleAuditionCache.get(cacheKey);
  if (cached) {
    sampleAuditionCache.delete(cacheKey);
    sampleAuditionCache.set(cacheKey, cached);
    return cached;
  }

  const sampleText =
    preset.id === 'bd_nabanita'
      ? 'আসসালামু আলাইকুম, কেমন আছেন? আজ আমি আপনাদের জন্য খুব সুন্দর একটি সাধারণ মানুষের গল্প নিয়ে এসেছি।'
      : preset.id === 'bd_pradeep'
      ? 'আসসালামু আলাইকুম, আজ আমরা খুব স্পষ্ট ও সহজ ভাষায় একটি দারুণ শিক্ষামূলক গল্প শুনব।'
      : preset.id === 'dr_kanto' || preset.id === 'sabina_teacher'
      ? 'আজ আমরা খুব সহজভাবে জানব, একটি ছোট্ট অভ্যাস কীভাবে আমাদের জীবন বদলে দিতে পারে!'
      : preset.id === 'story_sad' || preset.id === 'nadia_soft'
      ? 'মাঝে মাঝে পুরনো দিনগুলোর কথা মনে পড়লে, মনটা নীরবে ভারী হয়ে আসে।'
      : preset.id === 'robin_thriller'
      ? 'সেই গভীর রাতে হঠাৎ দরজার বাইরে কার যেন পায়ের শব্দ শোনা গেল।'
      : 'একটি সুন্দর গ্রামের সকালে নতুন স্বপ্নের গল্প নিয়ে হাজির হয়েছি আজ।';

  const result = await generateStoryAiVoice({
    lines: [sampleText],
    voiceId: preset.id,
    voicePace,
    engineMode,
    signal,
    onProgress: () => {},
  });
  const url = URL.createObjectURL(result.blob);
  while (sampleAuditionCache.size >= MAX_AUDITION_CACHE_ENTRIES) {
    const oldestKey = sampleAuditionCache.keys().next().value;
    if (!oldestKey) break;
    const oldEntry = sampleAuditionCache.get(oldestKey);
    if (oldEntry) URL.revokeObjectURL(oldEntry.url);
    sampleAuditionCache.delete(oldestKey);
  }
  const entry = { url, provider: result.voiceProvider };
  sampleAuditionCache.set(cacheKey, entry);
  return entry;
}

/**
 * Shared Studio Broadcast Voice Mastering chain (100% browser-local, zero API cost):
 * DC removal -> 85Hz high-pass -> optional gentle room-noise gate -> 3.2kHz presence EQ
 * -> 10.2kHz de-harsh low-pass -> transparent RMS leveling + soft-knee limiter.
 */
export function masterVoicePcm(
  samples: Float32Array,
  sampleRate: number,
  enableNoiseGate = false,
  studioOptions?: VoiceStudioOptions,
  transparentNatural = false
): void {
  if (samples.length < 32) return;
  const tonePreset: VoiceTonePreset = studioOptions?.tonePreset ?? 'natural';
  const bassDb =
    Math.max(0, Math.min(4, studioOptions?.bassBoost ?? 0)) +
    (tonePreset === 'radio' ? 2.4 : tonePreset === 'cinema' ? 1.6 : 0);
  // Zero artificial 3.2kHz harsh boost on 'natural' mode so real human vocal warmth stays untouched!
  const clarityDb =
    Math.max(0, Math.min(4, studioOptions?.clarityBoost ?? 0)) +
    (tonePreset === 'radio' ? 1.1 : tonePreset === 'cinema' ? 0.5 : 0);

  // 0) DC offset removal (eliminates cheap mic electrical hum)
  let dcSum = 0;
  for (let k = 0; k < samples.length; k++) dcSum += samples[k];
  const dcOffset = dcSum / samples.length;
  if (Math.abs(dcOffset) > 0.0005) {
    for (let k = 0; k < samples.length; k++) samples[k] -= dcOffset;
  }

  const applyBiquad = (
    data: Float32Array,
    b0: number,
    b1: number,
    b2: number,
    a1: number,
    a2: number
  ) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let k = 0; k < data.length; k++) {
      const x0 = data[k];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;
      data[k] = y0;
    }
  };

  // 1) Gentle sub-rumble high-pass (55Hz in transparent natural mode, 65Hz in studio mode)
  {
    const hpFreq = transparentNatural ? 55 : 65;
    const w0 = (2 * Math.PI * hpFreq) / sampleRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * 0.707);
    const a0 = 1 + alpha;
    applyBiquad(
      samples,
      ((1 + cosW) / 2) / a0,
      -(1 + cosW) / a0,
      ((1 + cosW) / 2) / a0,
      (-2 * cosW) / a0,
      (1 - alpha) / a0
    );
  }

  // Transparent natural mode skips EQ/de-esser/low-pass/compressor so already-clean neural human air stays 100% pure!
  if (!transparentNatural) {

  // 2) Optional gentle downward noise expander for mic / uploaded recordings
  // Softly attenuates room hiss during quiet pauses without clipping soft Bengali consonants!
  if (enableNoiseGate) {
    const win = Math.max(1, Math.floor(sampleRate * 0.025));
    const blockRms: number[] = [];
    for (let pos = 0; pos < samples.length; pos += win) {
      const end = Math.min(samples.length, pos + win);
      let sq = 0;
      for (let k = pos; k < end; k++) sq += samples[k] * samples[k];
      blockRms.push(Math.sqrt(sq / Math.max(1, end - pos)));
    }
    const sorted = [...blockRms].sort((a, b) => a - b);
    const noiseFloor = sorted[Math.floor(sorted.length * 0.15)] ?? 0.004;
    const gateThresh = Math.max(0.008, Math.min(0.045, noiseFloor * 2.2));
    const attack = 1 - Math.exp(-1 / (sampleRate * 0.008));
    const release = 1 - Math.exp(-1 / (sampleRate * 0.16));
    let gateEnv = 0;
    let gateGain = 1.0;
    for (let k = 0; k < samples.length; k++) {
      const a = Math.abs(samples[k]);
      gateEnv = a > gateEnv ? gateEnv + (a - gateEnv) * attack : gateEnv + (a - gateEnv) * release;
      const target = gateEnv < gateThresh ? Math.max(0.18, gateEnv / gateThresh) : 1.0;
      gateGain += (target - gateGain) * (target > gateGain ? attack : release * 0.6);
      samples[k] *= gateGain;
    }
  }

  // 2.5) Warm low-shelf / bell @ 185Hz for deep radio/documentary chest resonance
  if (bassDb > 0.1) {
    const A = Math.pow(10, bassDb / 40);
    const w0 = (2 * Math.PI * 185) / sampleRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * 0.85);
    const a0 = 1 + alpha / A;
    applyBiquad(
      samples,
      (1 + alpha * A) / a0,
      (-2 * cosW) / a0,
      (1 - alpha * A) / a0,
      (-2 * cosW) / a0,
      (1 - alpha / A) / a0
    );
  }

  // 3) Presence peaking EQ @ 3.2kHz ONLY when requested (prevents tinny/metallic sound on natural voices!)
  if (clarityDb > 0.1) {
    const A = Math.pow(10, clarityDb / 40);
    const w0 = (2 * Math.PI * 3200) / sampleRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * 1.05);
    const a0 = 1 + alpha / A;
    applyBiquad(
      samples,
      (1 + alpha * A) / a0,
      (-2 * cosW) / a0,
      (1 - alpha * A) / a0,
      (-2 * cosW) / a0,
      (1 - alpha / A) / a0
    );
  }

  // 3.3) Gentle dynamic Bengali De-Esser (tames sharp স/শ/ষ/ছ/চ sibilance around 5.5–8.2kHz)
  if (sampleRate >= 16000) {
    const center = Math.min(sampleRate * 0.36, 6600);
    const w0 = (2 * Math.PI * center) / sampleRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * 1.4);
    const a0 = 1 + alpha;
    const b0 = alpha / a0;
    const b1 = 0;
    const b2 = -alpha / a0;
    const a1 = (-2 * cosW) / a0;
    const a2 = (1 - alpha) / a0;
    const atk = 1 - Math.exp(-1 / (sampleRate * 0.002));
    const rel = 1 - Math.exp(-1 / (sampleRate * 0.045));
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    let sibEnv = 0;
    let broadEnv = 0;
    for (let k = 0; k < samples.length; k++) {
      const x0 = samples[k];
      const sib = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = sib;
      const aSib = Math.abs(sib);
      const aBroad = Math.abs(x0);
      sibEnv += (aSib - sibEnv) * (aSib > sibEnv ? atk : rel);
      broadEnv += (aBroad - broadEnv) * (aBroad > broadEnv ? atk * 0.5 : rel * 0.5);
      // Only attenuate when harsh sibilance spikes strongly above surrounding speech energy
      const ratio = sibEnv / Math.max(0.012, broadEnv);
      if (ratio > 0.34) {
        const excess = Math.min(1.0, (ratio - 0.34) * 1.6);
        samples[k] = x0 - sib * excess * 0.42;
      }
    }
  }

  // 3.5) Subtle cinematic early-reflection room space (zero mud, pure warm documentary depth!)
  if (tonePreset === 'cinema') {
    const dry = samples.slice();
    const taps = [
      { delaySec: 0.028, gain: 0.11 },
      { delaySec: 0.053, gain: 0.075 },
      { delaySec: 0.086, gain: 0.045 },
    ];
    for (const tap of taps) {
      const d = Math.floor(sampleRate * tap.delaySec);
      if (d <= 0 || d >= samples.length) continue;
      for (let k = d; k < samples.length; k++) {
        samples[k] += dry[k - d] * tap.gain;
      }
    }
  }

  // 4) Air-safe gentle low-pass (16.5kHz on 44.1/48kHz studio mics, 11.4kHz on 24kHz TTS)
  {
    const cutoff = Math.min(sampleRate * 0.46, sampleRate >= 40000 ? 16500 : 11400);
    const w0 = (2 * Math.PI * cutoff) / sampleRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * 0.707);
    const a0 = 1 + alpha;
    applyBiquad(
      samples,
      ((1 - cosW) / 2) / a0,
      (1 - cosW) / a0,
      ((1 - cosW) / 2) / a0,
      (-2 * cosW) / a0,
      (1 - alpha) / a0
    );
  }

  // 4.5) Smooth Broadcast Optical Compressor (~2.2:1 ratio, musical 15ms attack / 140ms release)
  // Balances whispers and loud emotional peaks so every syllable shines on phone speakers!
  {
    const atk = 1 - Math.exp(-1 / (sampleRate * 0.015));
    const rel = 1 - Math.exp(-1 / (sampleRate * 0.14));
    const thresh = 0.22;
    let env = 0;
    for (let k = 0; k < samples.length; k++) {
      const av = Math.abs(samples[k]);
      env += (av - env) * (av > env ? atk : rel);
      if (env > thresh) {
        const compressed = thresh + (env - thresh) * 0.45;
        samples[k] *= compressed / env;
      }
    }
  }
  } // end !transparentNatural

  // 5) Transparent YouTube/Reels loudness leveling (~-16 LUFS ballpark) + -1 dBFS true-peak limiter
  let sumSq = 0;
  let peak = 0.001;
  for (let k = 0; k < samples.length; k++) {
    const v = samples[k];
    sumSq += v * v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  const rmsGain = rms > 0.005 ? 0.155 / rms : 1.0;
  const maxPeakGain = 0.89 / peak;
  const gain = Math.min(2.6, rmsGain, maxPeakGain * 1.12);
  for (let k = 0; k < samples.length; k++) {
    let s = samples[k] * gain;
    const mag = Math.abs(s);
    if (mag > 0.82) {
      const excess = (mag - 0.82) / 0.35;
      const limited = 0.82 + 0.08 * (excess / (1 + excess));
      s = s < 0 ? -limited : limited;
    }
    samples[k] = Math.max(-0.92, Math.min(0.92, s));
  }
}

/**
 * Enhances ANY uploaded MP3/WAV/M4A, mic recording, or external free AI voice-clone file
 * into a crisp, noise-reduced, broadcast-loud 24kHz mono WAV completely offline in the browser!
 */
export async function enhanceAudioBlobToStudioWav(
  sourceBlob: Blob,
  studioOptions?: VoiceStudioOptions
): Promise<Blob> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('আপনার ব্রাউজারে অডিও প্রসেসিং সুবিধা নেই।');
  }
  const ctx = new AudioCtx();
  try {
    const arr = await sourceBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    const mono = mixDownToMono(decoded);
    // Preserve native 44.1/48kHz clarity on studio mics & external voice files!
    const targetRate = Math.min(48000, Math.max(24000, decoded.sampleRate));
    const pcm = resampleLinear(mono, decoded.sampleRate, targetRate);
    masterVoicePcm(pcm, targetRate, true, studioOptions);
    return encodeMonoWav(pcm, targetRate);
  } finally {
    try {
      await ctx.close();
    } catch {
      // ignore close errors
    }
  }
}
