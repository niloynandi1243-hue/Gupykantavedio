import { ActionId, CharacterConfig, SceneId, SceneMeta, ThemeConfig } from '../types';
import { CHARACTER_MAP } from '../data/themes';
import {
  drawBird,
  drawBoat,
  drawCharacter,
  drawCloud,
  drawCrescentMoon,
  drawFlower,
  drawHeart,
  drawHills,
  drawPalmTree,
  drawStar,
  drawSunWithRays,
  drawTree,
  drawVillageHut,
  fillSky,
  getOutlineWidth,
  getScale,
} from './drawHelpers';

export const SCENE_CATALOG: SceneMeta[] = [
  {
    id: 'sunrise',
    name: 'ভোরের সূর্য',
    keywords: ['সূর্য', 'সকাল', 'ভোর', 'উষা', 'রোদ', 'প্রভাত', 'রোদ্দুর', 'কিরণ', 'সূর্যোদয়', 'ভোরবেলা', 'সকালবেলা'],
    hasCharacter: false,
    mood: 'peaceful',
  },
  {
    id: 'river',
    name: 'নদী ও নৌকা',
    keywords: ['নদী', 'জল', 'পানি', 'নৌকা', 'খেয়া', 'পাল', 'ঘাট', 'পুকুর', 'মাঝি', 'খাল', 'বিল', 'হাওর', 'ঝরনা', 'তীর', 'স্রোত', 'বৈঠা', 'সাঁতার'],
    hasCharacter: false,
    mood: 'peaceful',
  },
  {
    id: 'paddy',
    name: 'ধানের মাঠ',
    keywords: ['মাঠ', 'ধান', 'কৃষক', 'ফসল', 'খেত', 'চাষ', 'সোনালি', 'লাঙল', 'বীজ', 'জমি', 'ধানখেত', 'গ্রামবাংলা'],
    hasCharacter: true,
    mood: 'peaceful',
  },
  {
    id: 'night_sky',
    name: 'চাঁদ ও তারা',
    keywords: ['রাত', 'রাত্রি', 'চাঁদ', 'তারা', 'জ্যোৎস্না', 'অন্ধকার', 'নিশি', 'নক্ষত্র', 'জোনাকি', 'পূর্ণিমা', 'আঁধার', 'ঘুম', 'রাতে', 'অমাবস্যা'],
    hasCharacter: false,
    mood: 'dreamy',
  },
  {
    id: 'rain_sad',
    name: 'বৃষ্টি ও মনখারাপ',
    keywords: ['কান্না', 'কাঁদ', 'কষ্ট', 'দুঃখ', 'ব্যথা', 'অশ্রু', 'একাকী', 'একা', 'মনখারাপ', 'মন খারাপ', 'চোখের জল', 'হারিয়ে', 'ভাঙা', 'হতাশ', 'ব্যর্থ', 'অসহায়', 'বিপদ', 'অসুস্থ', 'মৃত্যু', 'মারা', 'নীরব', 'শূন্য', 'বেদনা', 'কঠিন'],
    hasCharacter: true,
    mood: 'emotional',
  },
  {
    id: 'celebration',
    name: 'আনন্দ ও উৎসব',
    keywords: ['আনন্দ', 'হাসি', 'হেসে', 'অভিনন্দন', 'উৎসব', 'খুশি', 'উল্লাস', 'জয়', 'বাজি', 'উপহার', 'মিষ্টি', 'নাচ', 'হাততালি', 'চ্যাম্পিয়ন', 'ঈদ', 'পূজা', 'পহেলা', 'ধন্যবাদ', 'মজা'],
    hasCharacter: true,
    mood: 'happy',
  },
  {
    id: 'lanterns',
    name: 'স্বপ্ন ও ফানুস',
    keywords: ['স্বপ্ন', 'আশা', 'ভবিষ্যৎ', 'ভবিষ্যত', 'ফানুস', 'কামনা', 'ইচ্ছা', 'বিশ্বাস', 'লক্ষ্য', 'প্রার্থনা', 'দোয়া', 'পরিশ্রম', 'চেষ্টা', 'প্রচেষ্টা', 'দৃঢ়', 'উদ্দেশ্য'],
    hasCharacter: true,
    mood: 'dreamy',
  },
  {
    id: 'road_walk',
    name: 'পথে যাত্রা',
    keywords: ['পথ', 'যাত্রা', 'গন্তব্য', 'হাঁট', 'রাস্তা', 'এগিয়ে', 'দূরে', 'চলা', 'রওনা', 'ফিরে', 'পৌঁছ', 'পাড়ি', 'দৌড়', 'হাঁটা', 'বেরিয়ে', 'চলল', 'চলে'],
    hasCharacter: true,
    mood: 'peaceful',
  },
  {
    id: 'study_desk',
    name: 'পড়াশোনা ও বই',
    keywords: ['বই', 'পড়া', 'পরীক্ষা', 'মেডিকেল', 'বিশ্ববিদ্যালয়', 'পড়াশোনা', 'পড়ালেখা', 'কলম', 'খাতা', 'লেখাপড়া', 'ডাক্তার', 'ইঞ্জিনিয়ার', 'ফলাফল', 'রেজাল্ট', 'সার্টিফিকেট', 'পাস', 'স্কলারশিপ', 'লাইব্রেরি', 'নোট'],
    hasCharacter: true,
    mood: 'dreamy',
  },
  {
    id: 'hearts',
    name: 'ভালোবাসা',
    keywords: ['হৃদয়', 'ভালোবাসা', 'ভালোবাসে', 'ভালবাসা', 'প্রেম', 'মায়া', 'স্নেহ', 'আদর', 'মন', 'মমতা', 'দয়া', 'শ্রদ্ধা', 'জড়িয়ে', 'আলিঙ্গন', 'বুক', 'ভালোবাসি'],
    hasCharacter: true,
    mood: 'emotional',
  },
  {
    id: 'flag',
    name: 'দেশের পতাকা',
    keywords: ['পতাকা', 'দেশ', 'বাংলাদেশ', 'স্বাধীনতা', 'মুক্তিযুদ্ধ', 'শহীদ', 'মাতৃভূমি', 'স্বদেশ', 'জাতীয়'],
    hasCharacter: false,
    mood: 'happy',
  },
  {
    id: 'village_hut',
    name: 'গ্রামের বাড়ি',
    keywords: ['গ্রাম', 'বাড়ি', 'ঘর', 'কুটির', 'কুঁড়েঘর', 'উঠান', 'পল্লী', 'ভিটা', 'দাওয়া', 'চালা', 'বসতি', 'জন্মভূমি', 'নিজের বাড়ি'],
    hasCharacter: true,
    mood: 'peaceful',
  },
  {
    id: 'success_door',
    name: 'সফলতার দরজা',
    keywords: ['দরজা', 'সফলতা', 'সাফল্য', 'সুযোগ', 'সফল', 'প্রবেশ', 'বিজয়ী', 'অর্জন', 'জিত', 'পুরস্কার', 'গর্ব', 'সম্মান', 'সেরা', 'মুক্তি', 'নতুন শুরু'],
    hasCharacter: true,
    mood: 'happy',
  },
  {
    id: 'friends',
    name: 'বন্ধুত্ব ও একতা',
    keywords: ['বন্ধু', 'আমরা', 'সবাই', 'একসাথে', 'সবাই মিলে', 'হাত ধরে', 'সাথী', 'সঙ্গী', 'সহপাঠী', 'পরিবার', 'মানুষ', 'দল', 'পাড়াপড়শি', 'বাবা-মা', 'মা-বাবা'],
    hasCharacter: true,
    mood: 'happy',
  },
  {
    id: 'monsoon_storm',
    name: 'বর্ষার মেঘ',
    keywords: ['বৃষ্টি', 'মেঘ', 'ঝড়', 'বর্ষা', 'বজ্র', 'বাদল', 'শ্রাবণ', 'তুফান', 'বন্যা', 'কালবৈশাখী', 'আষাঢ়', 'ঝোড়ো', 'বজ্রপাত'],
    hasCharacter: false,
    mood: 'emotional',
  },
  {
    id: 'garden_flowers',
    name: 'ফুলের বাগান',
    keywords: ['ফুল', 'বাগান', 'প্রজাপতি', 'গোলাপ', 'শাপলা', 'বসন্ত', 'সৌরভ', 'পাপড়ি', 'শিউলি', 'কদম', 'মালতি', 'ফুটে', 'লতা'],
    hasCharacter: true,
    mood: 'happy',
  },
  {
    id: 'mountain_peak',
    name: 'পাহাড়ের চূড়া',
    keywords: ['পাহাড়', 'পর্বত', 'চূড়া', 'শিখর', 'টিলা', 'হিমালয়', 'উঁচু', 'পাহাড়ি'],
    hasCharacter: true,
    mood: 'happy',
  },
  {
    id: 'city_street',
    name: 'শহরের রাস্তা',
    keywords: ['শহর', 'গাড়ি', 'অফিস', 'দালান', 'ঢাকা', 'নগর', 'বাতি', 'চাকরি', 'হাসপাতাল', 'বিল্ডিং', 'ফুটপাত', 'যানজট', 'ট্রাফিক'],
    hasCharacter: false,
    mood: 'peaceful',
  },
  {
    id: 'ocean_beach',
    name: 'সমুদ্র সৈকত',
    keywords: ['সমুদ্র', 'সাগর', 'সৈকত', 'ঢেউ', 'বালু', 'কক্সবাজার', 'মহাসাগর', 'বেলাভূমি'],
    hasCharacter: true,
    mood: 'peaceful',
  },
  {
    id: 'forest_birds',
    name: 'সবুজ বন',
    keywords: ['বন', 'গাছ', 'গাছপালা', 'অরণ্য', 'ছায়া', 'প্রকৃতি', 'জঙ্গল', 'সবুজ', 'পাতা', 'বটগাছ', 'বাঁশঝাড়'],
    hasCharacter: false,
    mood: 'peaceful',
  },
  {
    id: 'classroom',
    name: 'বিদ্যালয় ও ক্লাস',
    keywords: ['স্কুল', 'কলেজ', 'শিক্ষক', 'মাস্টার', 'স্যার', 'ছাত্র', 'ছাত্রী', 'ক্লাস', 'বিদ্যালয়', 'পাঠশালা', 'ব্ল্যাকবোর্ড', 'টিফিন', 'হোমওয়ার্ক'],
    hasCharacter: true,
    mood: 'happy',
  },
  {
    id: 'train_journey',
    name: 'রেল ভ্রমণ',
    keywords: ['ট্রেন', 'রেল', 'স্টেশন', 'ভ্রমণ', 'বাস', 'টিকিট', 'প্ল্যাটফর্ম', 'প্লেন', 'সফর', 'দূরের'],
    hasCharacter: false,
    mood: 'happy',
  },
  {
    id: 'tea_stall',
    name: 'সন্ধ্যার চায়ের আড্ডা',
    keywords: ['চা', 'চায়ের', 'কফি', 'সন্ধ্যা', 'সাঁঝ', 'গোধূলি', 'আড্ডা', 'বিকেল', 'বিকাল', 'দোকান', 'বাজার', 'টং', 'কাপ', 'গল্প'],
    hasCharacter: true,
    mood: 'dreamy',
  },
  {
    id: 'village_fair',
    name: 'বৈশাখী মেলা',
    keywords: ['মেলা', 'খেলা', 'ঘুড়ি', 'নাগরদোলা', 'বৈশাখ', 'অনুষ্ঠান', 'গান', 'বাঁশি', 'বেলুন', 'পুতুল', 'বইমেলা', 'সুর'],
    hasCharacter: false,
    mood: 'happy',
  },
  {
    id: 'campfire',
    name: 'আলো ও সাহস',
    keywords: ['আগুন', 'মশাল', 'প্রদীপ', 'মোমবাতি', 'শক্তি', 'সাহস', 'ক্যাম্প', 'তাঁবু', 'তাপ', 'উষ্ণ', 'অদম্য', 'হিম্মত'],
    hasCharacter: true,
    mood: 'dreamy',
  },
  {
    id: 'clock_time',
    name: 'সময়ের ঘড়ি',
    keywords: ['ঘড়ি', 'সময়', 'বছর', 'মাস', 'সপ্তাহ', 'দিনকাল', 'অপেক্ষা', 'মুহূর্ত', 'দিনরাত', 'অতীত', 'স্মৃতি', 'শৈশব', 'ইতিহাস', 'কাল'],
    hasCharacter: false,
    mood: 'emotional',
  },
  {
    id: 'flying_birds',
    name: 'উড়ন্ত পাখি',
    keywords: ['পাখি', 'আকাশ', 'ডানা', 'উড়ে', 'মুক্ত', 'বাতাস', 'কোকিল', 'টিয়া', 'চড়ুই', 'শালিক', 'মেঘলা', 'স্বাধীন'],
    hasCharacter: false,
    mood: 'dreamy',
  },
  {
    id: 'rainbow_meadow',
    name: 'রংধনুর দেশ',
    keywords: ['রংধনু', 'রঙিন', 'পৃথিবী', 'সুন্দর', 'আলোয়', 'জগত', 'চমৎকার', 'আলো'],
    hasCharacter: false,
    mood: 'happy',
  },
  // --- 10 Science & Veterinary (DVM / GAU) Explainer Scenes ---
  {
    id: 'vet_clinic',
    name: 'পশু হাসপাতাল (DVM)',
    keywords: ['ভেটেরিনারি', 'dvm', 'পশু ডাক্তার', 'পশু হাসপাতাল', 'চিকিৎসা', 'ক্লিনিক', 'রোগী', 'স্টেথোস্কোপ', 'অপারেশন', 'প্রেসক্রিপশন', 'ওষুধ', 'ইনজেকশন', 'গাজীপুর', 'কৃষি বিশ্ববিদ্যালয়', 'প্রাণী চিকিৎসক'],
    hasCharacter: true,
    mood: 'peaceful',
    isScience: true,
  },
  {
    id: 'microscope_cell',
    name: 'কোষ ও মাইক্রোস্কোপ',
    keywords: ['কোষ', 'মাইক্রোস্কোপ', 'অণুবীক্ষণ', 'নিউক্লিয়াস', 'মাইটোকন্ড্রিয়া', 'সাইটোপ্লাজম', 'অঙ্গাণু', 'টিস্যু', 'কলা', 'ঝিল্লি', 'প্রোটিন', 'অণু', 'পরমাণু'],
    hasCharacter: false,
    mood: 'dreamy',
    isScience: true,
  },
  {
    id: 'bacteria_virus',
    name: 'জীবাণু ও ভাইরাস',
    keywords: ['ব্যাকটেরিয়া', 'ভাইরাস', 'জীবাণু', 'সংক্রমণ', 'রোগ', 'জ্বর', 'প্যারাসাইট', 'পরজীবী', 'ফাঙ্গাস', 'ছত্রাক', 'ইনফেকশন', 'মহামারী', 'খুরা রোগ', 'ফ্লু', 'পোকামাকড়'],
    hasCharacter: false,
    mood: 'emotional',
    isScience: true,
  },
  {
    id: 'vaccine_immune',
    name: 'ভ্যাকসিন ও রোগপ্রতিরোধ',
    keywords: ['ভ্যাকসিন', 'টিকা', 'অ্যান্টিবডি', 'রোগপ্রতিরোধ', 'ইমিউনিটি', 'অ্যান্টিবায়োটিক', 'প্রতিরোধ', 'সুরক্ষা', 'ভ্যাকসিনেশন', 'ইমিউন', 'রক্তকণিকা'],
    hasCharacter: true,
    mood: 'happy',
    isScience: true,
  },
  {
    id: 'animal_anatomy',
    name: 'প্রাণীর শরীর ও হৃৎপিণ্ড',
    keywords: ['হৃৎপিণ্ড', 'হৃদপিণ্ড', 'রক্ত', 'ফুসফুস', 'পাকস্থলী', 'পরিপাক', 'রুমেন', 'হজম', 'অঙ্গ', 'অ্যানাটমি', 'ফিজিওলজি', 'শ্বাস', 'অক্সিজেন', 'হরমোন', 'স্নায়ু', 'মস্তিষ্ক', 'কিডনি', 'লিভার'],
    hasCharacter: false,
    mood: 'peaceful',
    isScience: true,
  },
  {
    id: 'livestock_farm',
    name: 'গরুর খামার ও পুষ্টি',
    keywords: ['গরু', 'গবাদিপশু', 'খামার', 'দুধ', 'গাভী', 'বাছুর', 'ছাগল', 'মহিষ', 'ভেড়া', 'পুষ্টি', 'গোখাদ্য', 'ঘাস', 'খাদ্য', 'ডেইরি', 'পালন', 'কৃষি'],
    hasCharacter: true,
    mood: 'happy',
    isScience: true,
  },
  {
    id: 'poultry_farm',
    name: 'পোল্ট্রি ও ডিম',
    keywords: ['মুরগি', 'পোল্ট্রি', 'ডিম', 'হাঁস', 'ব্রয়লার', 'লেয়ার', 'বাচ্চা মুরগি', 'বায়োসিকিউরিটি', 'পোল্ট্রি খামার', 'ফিড'],
    hasCharacter: true,
    mood: 'happy',
    isScience: true,
  },
  {
    id: 'dna_genetics',
    name: 'ডিএনএ ও জিনতত্ত্ব',
    keywords: ['ডিএনএ', 'dna', 'rna', 'জিন', 'জিনতত্ত্ব', 'ক্রোমোজোম', 'বংশগতি', 'জেনেটিক্স', 'বিবর্তন', 'প্রজাতি', 'বৈশিষ্ট্য'],
    hasCharacter: false,
    mood: 'dreamy',
    isScience: true,
  },
  {
    id: 'science_lab',
    name: 'ল্যাবরেটরি ও গবেষণা',
    keywords: ['বিজ্ঞান', 'ল্যাব', 'ল্যাবরেটরি', 'পরীক্ষাগার', 'গবেষণা', 'রাসায়নিক', 'বিক্রিয়া', 'দ্রবণ', 'টেস্টটিউব', 'বিকার', 'নমুনা', 'পরীক্ষণ', 'আবিষ্কার', 'প্রযুক্তি'],
    hasCharacter: true,
    mood: 'dreamy',
    isScience: true,
  },
  {
    id: 'diagram_board',
    name: 'সায়েন্স বোর্ড (সহজ ব্যাখ্যা)',
    keywords: ['কারণ', 'ধাপ', 'নিয়ম', 'সূত্র', 'পার্থক্য', 'উদাহরণ', 'ব্যাখ্যা', 'তত্ত্ব', 'লক্ষণ', 'সমাধান', 'পদ্ধতি', 'কীভাবে', 'কেন'],
    hasCharacter: true,
    mood: 'peaceful',
    isScience: true,
  },
];

export const SCENE_META_MAP: Record<SceneId, SceneMeta> = SCENE_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SceneId, SceneMeta>
);

const ROTATION_ORDER: SceneId[] = [
  'sunrise',
  'village_hut',
  'paddy',
  'river',
  'road_walk',
  'garden_flowers',
  'flying_birds',
  'study_desk',
  'tea_stall',
  'rainbow_meadow',
  'ocean_beach',
  'forest_birds',
  'mountain_peak',
  'village_fair',
  'train_journey',
  'city_street',
  'lanterns',
  'night_sky',
  'campfire',
  'clock_time',
  'classroom',
  'hearts',
  'friends',
  'success_door',
  'flag',
  'celebration',
  'monsoon_storm',
  'rain_sad',
];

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
  'টির',
  'টার',
  'রা',
  'দের',
  'দেরকে',
  'গুলো',
  'গুলোর',
  'খানি',
  'খানা',
  'ই',
  'ও',
  'তেই',
  'েই',
  'েরই',
  'কার',
  'হীন',
  'পাড়',
  'পাড়ে',
  'তীর',
  'তীরে',
  'পাশে',
  'তলা',
  'তলায়',
  'বেলা',
  'ল',
  'লো',
  'লুম',
  'লাম',
  'ছে',
  'ছেন',
  'ছি',
  'ছিল',
  'ছিলেন',
  'বে',
  'বেন',
  'ব',
  'তেছে',
  'েছে',
  'েছিল',
]);

/**
 * Matches Bengali keywords on word boundaries (plus common natural case/verb suffixes)
 * and supports multi-word Bengali phrases like "মন খারাপ" or "চোখের জল" accurately.
 */
function matchesBengaliKeyword(text: string, keyword: string): boolean {
  if (keyword.includes(' ')) {
    return text.replace(/\s+/g, ' ').includes(keyword);
  }
  const words = text.split(BN_WORD_SPLIT).filter(Boolean);
  for (const word of words) {
    if (word === keyword) return true;
    if (word.startsWith(keyword)) {
      const suffix = word.slice(keyword.length);
      if (BN_ALLOWED_SUFFIXES.has(suffix)) return true;
    }
  }
  return false;
}

/**
 * Matches Bengali keywords per line accurately:
 * - Prefers a different matching scene when multiple keywords match so adjacent frames feel varied.
 * - Keeps a direct explicit keyword match (never swapping "নদী" for an unrelated fallback scene!)
 *   when that is the only keyword matching the line.
 * - Rotates cleanly only when a line has no explicit keyword match.
 */
export function assignScenesToLines(
  lines: string[]
): Array<{ sceneId: SceneId; matchedKeyword?: string }> {
  const results: Array<{ sceneId: SceneId; matchedKeyword?: string }> = [];
  let rotationIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const prevScene = i > 0 ? results[i - 1].sceneId : null;

    // Gather all keyword matches ranked by specificity (longer phrase/word first)
    const matches: Array<{ sceneId: SceneId; keyword: string }> = [];
    for (const scene of SCENE_CATALOG) {
      for (const kw of scene.keywords) {
        if (matchesBengaliKeyword(text, kw)) {
          matches.push({ sceneId: scene.id, keyword: kw });
        }
      }
    }
    matches.sort((a, b) => b.keyword.length - a.keyword.length);

    let chosen: { sceneId: SceneId; matchedKeyword?: string } | null = null;
    for (const m of matches) {
      if (m.sceneId !== prevScene) {
        chosen = { sceneId: m.sceneId, matchedKeyword: m.keyword };
        break;
      }
    }

    // If the line explicitly matches ONLY the previous scene, keep the TRUE matching scene
    // instead of showing a completely unrelated scene!
    if (!chosen && matches.length > 0) {
      chosen = { sceneId: matches[0].sceneId, matchedKeyword: matches[0].keyword };
    }

    if (!chosen) {
      let attempts = 0;
      let candidate = ROTATION_ORDER[rotationIdx % ROTATION_ORDER.length];
      while (candidate === prevScene && attempts < ROTATION_ORDER.length) {
        rotationIdx++;
        attempts++;
        candidate = ROTATION_ORDER[rotationIdx % ROTATION_ORDER.length];
      }
      rotationIdx++;
      chosen = { sceneId: candidate };
    }

    results.push(chosen);
  }

  return results;
}

/** Deterministic pseudo-random helper for particle layouts */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Main scene dispatcher — draws a complete animated cartoon scene onto Canvas 2D.
 */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  sceneId: SceneId,
  w: number,
  h: number,
  t: number,
  theme: ThemeConfig,
  character: CharacterConfig,
  talkAmount = 0,
  emotion?: string,
  keyTerm?: string,
  action?: ActionId
) {
  const s = getScale(w, h);
  const lw = getOutlineWidth(w, h);
  const o = theme.outline;
  const isPortrait = h > w;
  const horizonY = isPortrait ? h * 0.56 : h * 0.62;

  const drawActor: typeof drawCharacter = (
    c,
    x,
    y,
    size,
    char,
    pose,
    time,
    out,
    width,
    flip = false,
    overrideOutfit,
    localTalk,
    localEmo,
    localAction
  ) =>
    drawCharacter(
      c,
      x,
      y,
      size,
      char,
      pose,
      time,
      out,
      width,
      flip,
      overrideOutfit,
      localTalk ?? talkAmount,
      localEmo ?? emotion,
      localAction ?? action
    );

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (sceneId) {
    case 'sunrise': {
      fillSky(ctx, w, h, '#ff9a76', '#ffe699');
      const rise = Math.sin(t * 0.5) * 18 * s;
      drawSunWithRays(
        ctx,
        w * 0.5,
        horizonY - 60 * s - rise,
        78 * s,
        t,
        '#ffd43b',
        o,
        lw,
        14,
        'rgba(255, 224, 102, 0.28)'
      );
      drawCloud(ctx, ((w * 0.15 + t * 22) % (w + 220)) - 110, h * 0.16, 48 * s, '#fff7e6', o, lw);
      drawCloud(ctx, ((w * 0.72 + t * 15) % (w + 220)) - 110, h * 0.24, 38 * s, '#fff7e6', o, lw);
      for (let i = 0; i < 4; i++) {
        drawBird(
          ctx,
          ((w * 0.2 + i * 75 * s + t * (45 + i * 8)) % (w + 100)) - 50,
          h * 0.22 + Math.sin(t * 2 + i) * 16 * s,
          14 * s,
          t,
          i,
          o,
          lw
        );
      }
      drawHills(ctx, w, h, horizonY + 12 * s, 32 * s, 0.005, 0.5, '#7bc47f', o, lw);
      drawHills(ctx, w, h, horizonY + 56 * s, 26 * s, 0.007, 2.2, '#4ea854', o, lw);
      drawHills(ctx, w, h, horizonY + 108 * s, 16 * s, 0.009, 4.1, theme.grassDark, o, lw);
      drawTree(ctx, w * 0.18, horizonY + 86 * s, 72 * s, Math.sin(t * 1.5) * 0.06, '#37b24d', '#69db7c', '#7f4f24', o, lw);
      drawTree(ctx, w * 0.82, horizonY + 92 * s, 68 * s, Math.sin(t * 1.7 + 1) * 0.06, '#2f9e44', '#69db7c', '#7f4f24', o, lw);
      break;
    }

    case 'river': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.78, h * 0.18, 48 * s, t, theme.sun, o, lw, 10);
      drawCloud(ctx, ((w * 0.2 + t * 20) % (w + 200)) - 100, h * 0.16, 46 * s, '#ffffff', o, lw);
      drawCloud(ctx, ((w * 0.65 + t * 14) % (w + 200)) - 100, h * 0.26, 36 * s, '#ffffff', o, lw);
      for (let i = 0; i < 3; i++) {
        drawBird(
          ctx,
          ((w * 0.1 + i * 95 * s + t * 42) % (w + 100)) - 50,
          h * 0.24 + Math.sin(t * 3 + i) * 10 * s,
          13 * s,
          t,
          i * 1.5,
          o,
          lw
        );
      }
      drawHills(ctx, w, h, horizonY - 40 * s, 26 * s, 0.0055, 1.2, theme.hillFar, o, lw);
      drawTree(ctx, w * 0.14, horizonY - 22 * s, 52 * s, Math.sin(t * 1.6) * 0.05, '#2f9e44', '#69db7c', '#7f4f24', o, lw);
      drawTree(ctx, w * 0.88, horizonY - 24 * s, 56 * s, Math.sin(t * 1.4 + 1) * 0.05, '#40c057', '#8ce99a', '#7f4f24', o, lw);
      drawVillageHut(ctx, w * 0.27, horizonY - 18 * s, 34 * s, theme, lw * 0.85);

      // River water
      ctx.fillStyle = theme.water;
      ctx.fillRect(0, horizonY - 15 * s, w, h - horizonY + 25 * s);
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, horizonY - 15 * s);
      ctx.lineTo(w, horizonY - 15 * s);
      ctx.stroke();

      // Animated wave ripples
      ctx.strokeStyle = theme.waterLight;
      ctx.lineWidth = lw * 1.05;
      for (let row = 0; row < 5; row++) {
        const wy = horizonY + (22 + row * 48) * s;
        ctx.beginPath();
        for (let x = -20; x <= w + 20; x += 24) {
          const y = wy + Math.sin(x * 0.02 + t * 2.8 + row * 1.3) * 7 * s;
          if (x === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Two sailing boats gliding smoothly
      const boatX1 = ((w * 0.2 + t * 38) % (w + 260)) - 130;
      const boatY1 = horizonY + 62 * s + Math.sin(t * 2.6) * 7 * s;
      drawBoat(ctx, boatX1, boatY1, 64 * s, Math.sin(t * 2.4) * 0.08, '#ffffff', o, lw);

      const boatX2 = w - (((w * 0.1 + t * 25) % (w + 240)) - 120);
      const boatY2 = horizonY + 12 * s + Math.sin(t * 2.2 + 2) * 4 * s;
      drawBoat(ctx, boatX2, boatY2, 38 * s, Math.sin(t * 2.2 + 1) * 0.07, '#ffe066', o, lw * 0.85);
      break;
    }

    case 'paddy': {
      fillSky(ctx, w, h, theme.skyTop, '#fff4cc');
      drawSunWithRays(ctx, w * 0.22, h * 0.2, 52 * s, t, '#ffd43b', o, lw, 12);
      drawCloud(ctx, ((w * 0.5 + t * 18) % (w + 200)) - 100, h * 0.17, 46 * s, '#fff', o, lw);
      drawCloud(ctx, ((w * 0.85 + t * 12) % (w + 200)) - 100, h * 0.27, 36 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY - 24 * s, 20 * s, 0.006, 0.6, '#8ce99a', o, lw);
      drawPalmTree(ctx, w * 0.84, horizonY - 8 * s, 72 * s, -1, t, o, lw);
      drawVillageHut(ctx, w * 0.18, horizonY - 6 * s, 38 * s, theme, lw * 0.9);

      // Golden paddy field ground
      ctx.fillStyle = '#fcc419';
      ctx.fillRect(0, horizonY - 6 * s, w, h);
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, horizonY - 6 * s);
      ctx.lineTo(w, horizonY - 6 * s);
      ctx.stroke();

      // Swaying paddy rows
      const cols = Math.ceil(w / (32 * s)) + 1;
      for (let r = 0; r < 3; r++) {
        const baseY = horizonY + (28 + r * 58) * s;
        for (let i = 0; i < cols; i++) {
          const px = i * 32 * s + (r % 2) * 14 * s;
          const sway = Math.sin(t * 2.5 + i * 0.4 + r) * 9 * s;
          ctx.strokeStyle = r === 0 ? '#74b816' : r === 1 ? '#d99900' : '#f08c00';
          ctx.lineWidth = 4 * s;
          ctx.beginPath();
          ctx.moveTo(px, baseY);
          ctx.quadraticCurveTo(px + sway * 0.5, baseY - 28 * s, px + sway, baseY - 46 * s);
          ctx.stroke();

          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          ctx.ellipse(px + sway, baseY - 48 * s, 5 * s, 10 * s, sway * 0.03, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Character standing proudly in field
      drawActor(ctx, w * 0.48, horizonY + 128 * s, 118 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'night_sky': {
      fillSky(ctx, w, h, '#0f172a', '#312e81');
      // Twinkling stars
      for (let i = 0; i < 38; i++) {
        const sx = hash(i * 3.1) * w;
        const sy = hash(i * 7.3) * (horizonY - 20 * s);
        const sr = (3 + hash(i * 11.7) * 8) * s * (0.65 + 0.35 * Math.sin(t * 3 + i));
        drawStar(ctx, sx, sy, sr, i % 3 === 0 ? '#fde047' : '#ffffff', t * 0.4 + i);
      }
      // Shooting star
      const shootPhase = (t * 0.35) % 1;
      if (shootPhase < 0.35) {
        const p = shootPhase / 0.35;
        const sx = w * 0.2 + p * w * 0.55;
        const sy = h * 0.1 + p * h * 0.25;
        const grad = ctx.createLinearGradient(sx, sy, sx - 90 * s, sy - 42 * s);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(1, 'rgba(254,240,138,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4 * s;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 90 * s, sy - 42 * s);
        ctx.stroke();
      }
      drawCrescentMoon(ctx, w * 0.75, h * 0.2, 56 * s, '#fef08a', '#1b224f', o, lw);
      drawHills(ctx, w, h, horizonY, 34 * s, 0.005, 0.4, '#1e293b', '#090d1a', lw);
      drawHills(ctx, w, h, horizonY + 58 * s, 24 * s, 0.007, 2.1, '#0f172a', '#090d1a', lw);
      drawTree(ctx, w * 0.2, horizonY + 46 * s, 64 * s, Math.sin(t * 1.2) * 0.04, '#1e3a5f', '#2c5282', '#0b0f1a', '#05080f', lw);
      // Fireflies floating near ground
      for (let i = 0; i < 16; i++) {
        const fx = hash(i * 5.2) * w + Math.sin(t * 1.5 + i) * 28 * s;
        const fy = horizonY + hash(i * 8.9) * (h * 0.28) + Math.cos(t * 2 + i) * 18 * s;
        const alpha = 0.45 + 0.55 * Math.sin(t * 4 + i * 2);
        ctx.fillStyle = `rgba(253, 224, 71, ${alpha})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'rain_sad': {
      fillSky(ctx, w, h, '#475569', '#94a3b8');
      drawHills(ctx, w, h, horizonY + 10 * s, 24 * s, 0.006, 0.8, '#334155', o, lw);
      // Puddle ground
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, horizonY + 52 * s, w, h);

      // Rippling puddle
      ctx.fillStyle = '#60a5fa';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw * 0.8;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, horizonY + 125 * s, 120 * s, 22 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const rip = ((t * 1.6) % 1);
      ctx.strokeStyle = `rgba(255,255,255,${1 - rip})`;
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, horizonY + 125 * s, (18 + rip * 70) * s, (4 + rip * 14) * s, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Sad character
      drawActor(ctx, w * 0.5, horizonY + 118 * s, 126 * s, character, 'sad', t, o, lw);

      // Heavy grey clouds
      drawCloud(ctx, w * 0.3 + Math.sin(t * 0.6) * 18 * s, h * 0.16, 72 * s, '#64748b', o, lw);
      drawCloud(ctx, w * 0.68 + Math.sin(t * 0.5 + 1) * 18 * s, h * 0.19, 68 * s, '#475569', o, lw);

      // Falling rain streaks
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
      ctx.lineWidth = 2.5 * s;
      for (let i = 0; i < 42; i++) {
        const rx = ((hash(i * 4.7) * w + t * 80) % (w + 40)) - 20;
        const ry = ((hash(i * 9.3) * h + t * 520) % (h + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8 * s, ry + 26 * s);
        ctx.stroke();
      }
      break;
    }

    case 'celebration': {
      fillSky(ctx, w, h, '#2e1065', '#db2777');
      // Fireworks bursts
      const colors = ['#fde047', '#38bdf8', '#4ade80', '#fb7185', '#fef08a'];
      for (let b = 0; b < 3; b++) {
        const phase = (t * 0.65 + b * 0.34) % 1;
        const bx = w * (0.22 + b * 0.28);
        const by = h * (0.22 + (b % 2) * 0.08);
        const rad = phase * 95 * s;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - phase * 1.15);
        for (let k = 0; k < 12; k++) {
          const ang = (k * Math.PI * 2) / 12;
          ctx.fillStyle = colors[(k + b) % colors.length];
          ctx.beginPath();
          ctx.arc(bx + Math.cos(ang) * rad, by + Math.sin(ang) * rad, 6.5 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      // Bunting flags across top
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.08);
      ctx.quadraticCurveTo(w * 0.5, h * 0.16, w, h * 0.08);
      ctx.stroke();
      for (let i = 1; i < 10; i++) {
        const u = i / 10;
        const fx = u * w;
        const fy = (1 - u) * (1 - u) * (h * 0.08) + 2 * (1 - u) * u * (h * 0.16) + u * u * (h * 0.08);
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath();
        ctx.moveTo(fx - 18 * s, fy);
        ctx.lineTo(fx + 18 * s, fy);
        ctx.lineTo(fx, fy + 32 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      drawHills(ctx, w, h, horizonY + 55 * s, 18 * s, 0.006, 0.5, '#10b981', o, lw);
      drawActor(ctx, w * 0.5, horizonY + 115 * s, 128 * s, character, 'cheer', t, o, lw);
      // Falling confetti
      for (let i = 0; i < 36; i++) {
        const cx = hash(i * 6.3) * w + Math.sin(t * 2.5 + i) * 24 * s;
        const cy = ((hash(i * 2.9) * h + t * (95 + (i % 5) * 22)) % (h + 40)) - 20;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 3 + i);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(-6 * s, -3.5 * s, 12 * s, 7 * s);
        ctx.restore();
      }
      break;
    }

    case 'lanterns': {
      fillSky(ctx, w, h, '#0f172a', '#4c1d95');
      for (let i = 0; i < 28; i++) {
        drawStar(
          ctx,
          hash(i * 4.1) * w,
          hash(i * 8.2) * h * 0.72,
          (3 + hash(i * 5) * 6) * s * (0.6 + 0.4 * Math.sin(t * 3 + i)),
          '#fef08a',
          t * 0.3
        );
      }
      // Rising glowing sky lanterns (Fanush)
      for (let i = 0; i < 11; i++) {
        const lx = hash(i * 9.1) * w * 0.9 + w * 0.05 + Math.sin(t * 1.1 + i) * 18 * s;
        const ly = h - ((hash(i * 3.7) * h + t * (48 + (i % 3) * 18)) % (h + 120));
        const ls = (18 + (i % 3) * 9) * s;
        ctx.fillStyle = 'rgba(255, 196, 61, 0.22)';
        ctx.beginPath();
        ctx.arc(lx, ly, ls * 1.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#facc15';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw * 0.75;
        ctx.beginPath();
        ctx.roundRect(lx - ls * 0.55, ly - ls * 0.7, ls * 1.1, ls * 1.3, [ls * 0.45, ls * 0.45, ls * 0.12, ls * 0.12]);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff9db';
        ctx.beginPath();
        ctx.arc(lx, ly + ls * 0.25, ls * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      drawHills(ctx, w, h, horizonY + 55 * s, 26 * s, 0.006, 0.9, '#1e1b4b', o, lw);
      drawActor(ctx, w * 0.5, horizonY + 115 * s, 110 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'road_walk': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.8, h * 0.18, 46 * s, t, theme.sun, o, lw, 10);
      drawCloud(ctx, ((w * 0.2 - t * 25 + w + 300) % (w + 220)) - 110, h * 0.18, 44 * s, '#fff', o, lw);
      drawCloud(ctx, ((w * 0.75 - t * 18 + w + 300) % (w + 220)) - 110, h * 0.25, 36 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY - 22 * s, 26 * s, 0.005, t * 0.25, theme.hillFar, o, lw);
      // Scrolling trees
      for (let i = 0; i < 4; i++) {
        const tx = (((i * (w / 3) - t * 90) % (w + 180)) + w + 180) % (w + 180) - 90;
        drawTree(ctx, tx, horizonY + 16 * s, 60 * s, Math.sin(t * 2 + i) * 0.05, '#2f9e44', '#69db7c', '#7f4f24', o, lw);
      }
      // Meadow & Road
      ctx.fillStyle = theme.grass;
      ctx.fillRect(0, horizonY + 12 * s, w, h);
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, horizonY + 58 * s, w, 120 * s);
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 58 * s);
      ctx.lineTo(w, horizonY + 58 * s);
      ctx.moveTo(0, horizonY + 178 * s);
      ctx.lineTo(w, horizonY + 178 * s);
      ctx.stroke();

      // Animated dashed road lines
      ctx.fillStyle = '#fde047';
      const dashSpacing = 90 * s;
      const offset = (t * 150) % dashSpacing;
      for (let dx = -dashSpacing; dx < w + dashSpacing; dx += dashSpacing) {
        ctx.fillRect(dx - offset, horizonY + 114 * s, 46 * s, 10 * s);
      }

      drawActor(ctx, w * 0.45, horizonY + 135 * s, 126 * s, character, 'walk', t, o, lw);
      break;
    }

    case 'study_desk': {
      // Cozy warm study room
      fillSky(ctx, w, h, '#fff3bf', '#ffec99');
      // Wall window showing sunny sky / night stars
      const winX = w * 0.14;
      const winY = h * 0.12;
      const winW = 160 * s;
      const winH = 140 * s;
      ctx.fillStyle = '#74c0fc';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(winX, winY, winW, winH, 12 * s);
      ctx.fill();
      ctx.stroke();
      drawCloud(ctx, winX + 60 * s + Math.sin(t) * 14 * s, winY + 55 * s, 26 * s, '#fff', o, lw * 0.7);
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.5, winY);
      ctx.lineTo(winX + winW * 0.5, winY + winH);
      ctx.moveTo(winX, winY + winH * 0.5);
      ctx.lineTo(winX + winW, winY + winH * 0.5);
      ctx.stroke();

      // Bookshelf on right
      const shX = w * 0.72;
      const shY = h * 0.14;
      ctx.fillStyle = '#a47148';
      ctx.beginPath();
      ctx.roundRect(shX, shY, 150 * s, 190 * s, 8 * s);
      ctx.fill();
      ctx.stroke();
      const bookCols = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed'];
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = '#6f4518';
        ctx.fillRect(shX + 8 * s, shY + (80 + row * 85) * s, 134 * s, 12 * s);
        for (let b = 0; b < 5; b++) {
          ctx.fillStyle = bookCols[(b + row * 2) % bookCols.length];
          ctx.beginPath();
          ctx.rect(shX + (14 + b * 24) * s, shY + (24 + row * 85) * s, 20 * s, 56 * s);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Character studying at desk
      drawActor(ctx, w * 0.5, horizonY + 86 * s, 128 * s, character, 'read', t, o, lw);

      // Study Desk
      ctx.fillStyle = '#bc6c25';
      ctx.beginPath();
      ctx.roundRect(w * 0.18, horizonY + 28 * s, w * 0.64, 34 * s, 8 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7f4f24';
      ctx.fillRect(w * 0.22, horizonY + 62 * s, 22 * s, 120 * s);
      ctx.fillRect(w * 0.78 - 22 * s, horizonY + 62 * s, 22 * s, 120 * s);

      // Glowing desk lamp
      const lx = w * 0.3;
      const ly = horizonY + 28 * s;
      ctx.fillStyle = `rgba(255, 224, 102, ${0.24 + Math.sin(t * 2.5) * 0.06})`;
      ctx.beginPath();
      ctx.moveTo(lx + 15 * s, ly - 95 * s);
      ctx.lineTo(lx - 45 * s, ly);
      ctx.lineTo(lx + 115 * s, ly);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.fillStyle = '#475569';
      ctx.fillRect(lx - 22 * s, ly - 10 * s, 44 * s, 10 * s);
      ctx.strokeRect(lx - 22 * s, ly - 10 * s, 44 * s, 10 * s);
      ctx.beginPath();
      ctx.moveTo(lx, ly - 10 * s);
      ctx.lineTo(lx - 14 * s, ly - 65 * s);
      ctx.lineTo(lx + 16 * s, ly - 98 * s);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(lx + 18 * s, ly - 96 * s, 22 * s, Math.PI * 0.9, Math.PI * 1.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Open book on desk
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(w * 0.43, horizonY + 6 * s, 96 * s, 24 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(w * 0.43, horizonY + 24 * s, 96 * s, 6 * s);

      // Floating glowing idea stars / lightbulb above head
      for (let i = 0; i < 4; i++) {
        const ang = t * 1.5 + (i * Math.PI) / 2;
        drawStar(
          ctx,
          w * 0.5 + Math.cos(ang) * 90 * s,
          horizonY - 95 * s + Math.sin(ang) * 28 * s,
          10 * s,
          '#f59e0b',
          t
        );
      }
      break;
    }

    case 'hearts': {
      fillSky(ctx, w, h, '#ffe4e6', '#fecdd3');
      // Soft concentric circles
      ctx.fillStyle = 'rgba(251, 113, 133, 0.16)';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.42, (160 + Math.sin(t * 2.2) * 18) * s, 0, Math.PI * 2);
      ctx.fill();

      // Floating hearts
      for (let i = 0; i < 14; i++) {
        const hx = hash(i * 5.7) * w + Math.sin(t * 1.8 + i) * 24 * s;
        const hy = h - ((hash(i * 3.3) * h + t * (55 + (i % 4) * 14)) % (h + 80));
        const hs = (16 + (i % 3) * 10) * s;
        drawHeart(
          ctx,
          hx,
          hy,
          hs,
          i % 3 === 0 ? '#e11d48' : i % 3 === 1 ? '#fb7185' : '#f43f5e',
          o,
          lw * 0.75
        );
      }
      drawHills(ctx, w, h, horizonY + 60 * s, 20 * s, 0.006, 0.4, '#fda4af', o, lw);
      drawActor(ctx, w * 0.5, horizonY + 118 * s, 126 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'flag': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.18, h * 0.18, 48 * s, t, theme.sun, o, lw, 10);
      drawCloud(ctx, ((w * 0.55 + t * 20) % (w + 200)) - 100, h * 0.16, 46 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY + 25 * s, 24 * s, 0.005, 1.1, theme.grass, o, lw);
      drawHills(ctx, w, h, horizonY + 75 * s, 16 * s, 0.007, 2.3, theme.grassDark, o, lw);

      // Flagpole
      const poleX = w * 0.34;
      const poleTop = h * 0.18;
      const poleBot = horizonY + 95 * s;
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.fillRect(poleX - 7 * s, poleTop, 14 * s, poleBot - poleTop);
      ctx.strokeRect(poleX - 7 * s, poleTop, 14 * s, poleBot - poleTop);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(poleX, poleTop, 14 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Waving Bangladesh Flag
      const fw = 240 * s;
      const fh = 144 * s;
      const segs = 16;
      ctx.fillStyle = '#006a4e';
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = poleX + 7 * s + u * fw;
        const y = poleTop + 12 * s + Math.sin(t * 4.2 - u * 4.5) * 12 * s * u;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const u = i / segs;
        const x = poleX + 7 * s + u * fw;
        const y = poleTop + 12 * s + fh + Math.sin(t * 4.2 - u * 4.5) * 12 * s * u;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Red circle waving with flag
      const cu = 0.45;
      const cx = poleX + 7 * s + cu * fw;
      const cy = poleTop + 12 * s + fh * 0.5 + Math.sin(t * 4.2 - cu * 4.5) * 12 * s * cu;
      ctx.fillStyle = '#f42a41';
      ctx.beginPath();
      ctx.arc(cx, cy, fh * 0.31, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'village_hut': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.8, h * 0.18, 46 * s, t, theme.sun, o, lw, 10);
      drawCloud(ctx, ((w * 0.25 + t * 18) % (w + 220)) - 110, h * 0.15, 44 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY - 10 * s, 22 * s, 0.005, 0.4, theme.hillFar, o, lw);
      ctx.fillStyle = theme.grass;
      ctx.fillRect(0, horizonY, w, h);
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();

      drawPalmTree(ctx, w * 0.18, horizonY + 55 * s, 72 * s, 1, t, o, lw);
      drawTree(ctx, w * 0.82, horizonY + 62 * s, 76 * s, Math.sin(t * 1.6) * 0.05, '#2f9e44', '#69db7c', '#7f4f24', o, lw);
      drawVillageHut(ctx, w * 0.5, horizonY + 68 * s, 92 * s, theme, lw);

      // Gentle courtyard path
      ctx.fillStyle = '#e6ccb2';
      ctx.beginPath();
      ctx.moveTo(w * 0.46, horizonY + 68 * s);
      ctx.lineTo(w * 0.54, horizonY + 68 * s);
      ctx.lineTo(w * 0.65, h);
      ctx.lineTo(w * 0.35, h);
      ctx.closePath();
      ctx.fill();

      drawActor(ctx, w * 0.33, horizonY + 122 * s, 98 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'success_door': {
      fillSky(ctx, w, h, '#1e1b4b', '#312e81');
      // Rotating golden rays beaming from open door
      const doorX = w * 0.5;
      const doorBot = horizonY + 86 * s;
      const doorW = 154 * s;
      const doorH = 240 * s;

      ctx.save();
      ctx.translate(doorX, doorBot - doorH * 0.5);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.18)';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate(t * 0.25 + (i * Math.PI) / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-32 * s, -360 * s);
        ctx.lineTo(32 * s, -360 * s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Floor
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, doorBot, w, h);
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, doorBot);
      ctx.lineTo(w, doorBot);
      ctx.stroke();

      // Bright doorway glow
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.roundRect(doorX - doorW * 0.5, doorBot - doorH, doorW, doorH, [18 * s, 18 * s, 0, 0]);
      ctx.fill();
      ctx.stroke();

      // Swinging wooden door panel
      const swing = 0.58 + Math.sin(t * 1.4) * 0.08;
      ctx.fillStyle = '#9c6644';
      ctx.beginPath();
      ctx.moveTo(doorX - doorW * 0.5, doorBot - doorH);
      ctx.lineTo(doorX - doorW * 0.5 + doorW * swing * 0.55, doorBot - doorH + 22 * s);
      ctx.lineTo(doorX - doorW * 0.5 + doorW * swing * 0.55, doorBot + 24 * s);
      ctx.lineTo(doorX - doorW * 0.5, doorBot);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sparkles floating out
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI * 2) / 8 + t * 0.7;
        drawStar(
          ctx,
          doorX + Math.cos(ang) * 115 * s,
          doorBot - doorH * 0.5 + Math.sin(ang) * 115 * s,
          12 * s,
          '#facc15',
          t
        );
      }
      drawActor(ctx, w * 0.52, doorBot + 52 * s, 118 * s, character, 'cheer', t, o, lw);
      break;
    }

    case 'friends': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.5, h * 0.19, 50 * s, t, theme.sun, o, lw, 12);
      drawCloud(ctx, ((w * 0.18 + t * 18) % (w + 200)) - 100, h * 0.17, 42 * s, '#fff', o, lw);
      drawCloud(ctx, ((w * 0.8 + t * 14) % (w + 200)) - 100, h * 0.22, 42 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY + 12 * s, 26 * s, 0.005, 0.4, theme.hillFar, o, lw);
      drawHills(ctx, w, h, horizonY + 62 * s, 18 * s, 0.006, 2.0, theme.grass, o, lw);

      const baseY = horizonY + 115 * s;
      // Show all 3 distinct cartoon friends (Mina, Rafi, Dadu) holding hands together!
      const others = (['rafi', 'mina', 'dadu'] as const).filter((id) => id !== character.id);
      drawActor(ctx, w * 0.3, baseY, 108 * s, CHARACTER_MAP[others[0]], 'hold', t + 0.4, o, lw);
      drawActor(ctx, w * 0.5, baseY + 6 * s, 118 * s, character, 'hold', t, o, lw);
      drawActor(ctx, w * 0.7, baseY, 108 * s, CHARACTER_MAP[others[1]], 'hold', t + 0.8, o, lw);

      // Hearts popping overhead
      for (let i = 0; i < 3; i++) {
        drawHeart(
          ctx,
          w * (0.36 + i * 0.14),
          baseY - 170 * s - Math.sin(t * 2.5 + i) * 14 * s,
          14 * s,
          i === 1 ? '#e11d48' : '#fb7185',
          o,
          lw * 0.65
        );
      }
      break;
    }

    case 'monsoon_storm': {
      fillSky(ctx, w, h, '#334155', '#64748b');
      const flash = Math.sin(t * 4.5) > 0.94;
      if (flash) {
        ctx.fillStyle = 'rgba(255, 255, 224, 0.28)';
        ctx.fillRect(0, 0, w, h);
      }
      // Lightning bolt on flash
      if (flash) {
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw * 0.7;
        ctx.beginPath();
        ctx.moveTo(w * 0.52, h * 0.22);
        ctx.lineTo(w * 0.46, h * 0.36);
        ctx.lineTo(w * 0.51, h * 0.36);
        ctx.lineTo(w * 0.45, h * 0.52);
        ctx.lineTo(w * 0.56, h * 0.32);
        ctx.lineTo(w * 0.51, h * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      drawHills(ctx, w, h, horizonY + 12 * s, 28 * s, 0.0055, 1.3, '#1e3a3a', o, lw);
      drawPalmTree(ctx, w * 0.22, horizonY + 46 * s, 72 * s, 1, t * 2.2, o, lw);
      drawCloud(ctx, w * 0.32 + Math.sin(t) * 18 * s, h * 0.16, 78 * s, '#475569', o, lw);
      drawCloud(ctx, w * 0.64 + Math.cos(t) * 18 * s, h * 0.18, 82 * s, '#334155', o, lw);
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2.6 * s;
      for (let i = 0; i < 48; i++) {
        const rx = ((hash(i * 3.1) * w + t * 140) % (w + 60)) - 30;
        const ry = ((hash(i * 7.7) * h + t * 620) % (h + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 14 * s, ry + 32 * s);
        ctx.stroke();
      }
      break;
    }

    case 'garden_flowers': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.82, h * 0.18, 46 * s, t, theme.sun, o, lw, 10);
      drawHills(ctx, w, h, horizonY + 18 * s, 24 * s, 0.005, 0.3, theme.grass, o, lw);
      drawHills(ctx, w, h, horizonY + 62 * s, 16 * s, 0.006, 2.2, theme.grassDark, o, lw);

      const petals = ['#f43f5e', '#fb923c', '#a855f7', '#facc15', '#ec4899'];
      const count = isPortrait ? 6 : 9;
      for (let i = 0; i < count; i++) {
        const fx = (w / (count + 1)) * (i + 1);
        drawFlower(
          ctx,
          fx,
          horizonY + 115 * s + (i % 2) * 18 * s,
          (28 + (i % 3) * 8) * s,
          Math.sin(t * 2 + i) * 0.12,
          petals[i % petals.length],
          '#fde047',
          o,
          lw
        );
      }
      // Butterflies fluttering
      for (let b = 0; b < 3; b++) {
        const bx = w * 0.25 + ((t * (55 + b * 14) + b * 190) % (w * 0.6));
        const by = horizonY - 45 * s + Math.sin(t * 4 + b * 2) * 32 * s;
        const wing = Math.abs(Math.sin(t * 14 + b)) * 12 * s;
        ctx.fillStyle = petals[(b + 2) % petals.length];
        ctx.strokeStyle = o;
        ctx.lineWidth = lw * 0.6;
        ctx.beginPath();
        ctx.ellipse(bx - 6 * s, by, 10 * s, wing + 4 * s, -0.4, 0, Math.PI * 2);
        ctx.ellipse(bx + 6 * s, by, 10 * s, wing + 4 * s, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawActor(ctx, w * 0.5, horizonY + 102 * s, 108 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'mountain_peak': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.22, h * 0.2, 48 * s, t, theme.sun, o, lw, 12);
      drawCloud(ctx, ((w * 0.6 + t * 18) % (w + 220)) - 110, h * 0.22, 52 * s, '#fff', o, lw);

      // Far snowy peaks
      const peaks = [
        { x: w * 0.2, h: h * 0.3, c: theme.hillFar },
        { x: w * 0.78, h: h * 0.32, c: theme.hillFar },
        { x: w * 0.5, h: h * 0.38, c: theme.hillNear },
      ];
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      peaks.forEach((p) => {
        const topY = horizonY + 80 * s - p.h;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.moveTo(p.x - 240 * s, horizonY + 150 * s);
        ctx.lineTo(p.x, topY);
        ctx.lineTo(p.x + 240 * s, horizonY + 150 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Snow cap
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(p.x, topY);
        ctx.lineTo(p.x - 68 * s, topY + 82 * s);
        ctx.lineTo(p.x - 24 * s, topY + 62 * s);
        ctx.lineTo(p.x, topY + 84 * s);
        ctx.lineTo(p.x + 28 * s, topY + 62 * s);
        ctx.lineTo(p.x + 68 * s, topY + 82 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      drawActor(ctx, w * 0.5, horizonY + 98 * s - h * 0.34, 78 * s, character, 'cheer', t, o, lw * 0.85);
      break;
    }

    case 'city_street': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawCloud(ctx, ((w * 0.3 + t * 22) % (w + 220)) - 110, h * 0.14, 46 * s, '#fff', o, lw);
      const buildings = [
        { x: 0.08, bw: 0.14, bh: 0.4, c: '#f97316' },
        { x: 0.24, bw: 0.16, bh: 0.52, c: '#3b82f6' },
        { x: 0.42, bw: 0.15, bh: 0.46, c: '#eab308' },
        { x: 0.59, bw: 0.17, bh: 0.58, c: '#ec4899' },
        { x: 0.78, bw: 0.16, bh: 0.42, c: '#14b8a6' },
      ];
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      buildings.forEach((b, idx) => {
        const bx = w * b.x;
        const bw = w * b.bw;
        const bh = h * b.bh;
        const by = horizonY + 60 * s - bh;
        ctx.fillStyle = b.c;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
        // Windows
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 2; c++) {
            const lit = (r + c + idx + Math.floor(t)) % 3 !== 0;
            ctx.fillStyle = lit ? '#fef08a' : '#1e293b';
            ctx.fillRect(bx + bw * (0.2 + c * 0.38), by + (22 + r * 36) * s, bw * 0.24, 22 * s);
          }
        }
      });
      // Road
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, horizonY + 58 * s, w, h);
      // Moving cartoon car
      const carX = ((t * 170) % (w + 220)) - 110;
      const carY = horizonY + 110 * s;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(carX - 52 * s, carY - 34 * s, 104 * s, 32 * s, 10 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.roundRect(carX - 30 * s, carY - 60 * s, 60 * s, 28 * s, 8 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(carX - 28 * s, carY, 15 * s, 0, Math.PI * 2);
      ctx.arc(carX + 28 * s, carY, 15 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'ocean_beach': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.5, horizonY - 45 * s, 64 * s, t, theme.sun, o, lw, 12);
      drawCloud(ctx, ((w * 0.2 + t * 20) % (w + 220)) - 110, h * 0.16, 44 * s, '#fff', o, lw);
      // Ocean
      ctx.fillStyle = theme.water;
      ctx.fillRect(0, horizonY - 12 * s, w, 120 * s);
      ctx.strokeStyle = theme.waterLight;
      ctx.lineWidth = lw;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const wy = horizonY + (16 + i * 32) * s;
        for (let x = 0; x <= w; x += 28) {
          const y = wy + Math.sin(x * 0.025 + t * 3 + i) * 6 * s;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Sandy beach
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(0, horizonY + 90 * s, w, h);
      drawPalmTree(ctx, w * 0.16, horizonY + 115 * s, 76 * s, 1, t, o, lw);
      drawActor(ctx, w * 0.62, horizonY + 126 * s, 108 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'forest_birds': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawHills(ctx, w, h, horizonY, 32 * s, 0.005, 0.5, theme.hillNear, o, lw);
      drawHills(ctx, w, h, horizonY + 58 * s, 22 * s, 0.007, 1.9, theme.grassDark, o, lw);
      for (let i = 0; i < 5; i++) {
        drawTree(
          ctx,
          w * (0.12 + i * 0.19),
          horizonY + (i % 2 === 0 ? 74 : 42) * s,
          (86 - (i % 2) * 14) * s,
          Math.sin(t * 1.5 + i) * 0.05,
          i % 2 === 0 ? '#16a34a' : '#2f9e44',
          '#86efac',
          '#7f4f24',
          o,
          lw
        );
      }
      for (let b = 0; b < 5; b++) {
        drawBird(
          ctx,
          ((w * 0.1 + b * 110 * s + t * (50 + b * 8)) % (w + 100)) - 50,
          h * (0.16 + (b % 3) * 0.08) + Math.sin(t * 3 + b) * 14 * s,
          14 * s,
          t,
          b,
          o,
          lw
        );
      }
      break;
    }

    case 'classroom': {
      fillSky(ctx, w, h, '#fef3c7', '#fde68a');
      // Green chalkboard
      const bx = w * 0.16;
      const by = h * 0.12;
      const bw = w * 0.68;
      const bh = h * 0.38;
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = lw * 3;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 12 * s);
      ctx.fill();
      ctx.stroke();

      // Animated chalk writing on board
      ctx.fillStyle = '#ecfdf5';
      ctx.font = `700 ${Math.round(42 * s)}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('অ আ ক খ — শিক্ষা', bx + bw * 0.5, by + bh * 0.38);
      ctx.font = `600 ${Math.round(28 * s)}px "Noto Sans Bengali", sans-serif`;
      ctx.fillText('স্বপ্ন + পরিশ্রম = সাফল্য', bx + bw * 0.5, by + bh * 0.68);

      // Character teacher/student
      drawActor(ctx, w * 0.3, horizonY + 122 * s, 118 * s, character, 'wave', t, o, lw);
      // Stack of books
      const books = ['#e11d48', '#2563eb', '#f59e0b'];
      books.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.strokeStyle = o;
        ctx.lineWidth = lw;
        ctx.fillRect(w * 0.68, horizonY + (88 - i * 24) * s, 96 * s, 24 * s);
        ctx.strokeRect(w * 0.68, horizonY + (88 - i * 24) * s, 96 * s, 24 * s);
      });
      break;
    }

    case 'train_journey': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.78, h * 0.18, 44 * s, t, theme.sun, o, lw, 10);
      drawCloud(ctx, ((w * 0.25 - t * 20 + w + 260) % (w + 220)) - 110, h * 0.16, 44 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY - 12 * s, 26 * s, 0.005, t * 0.5, theme.hillFar, o, lw);
      ctx.fillStyle = theme.grass;
      ctx.fillRect(0, horizonY, w, h);

      // Railway track
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, horizonY + 86 * s, w, 14 * s);
      // Animated train moving across
      const trainX = ((t * 165) % (w + 460)) - 230;
      const ty = horizonY + 86 * s;
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      // Engine + 2 carriages
      const cars = [
        { dx: 110, c: '#ef4444' },
        { dx: 0, c: '#3b82f6' },
        { dx: -110, c: '#f59e0b' },
      ];
      cars.forEach((car) => {
        const cx = trainX + car.dx * s;
        ctx.fillStyle = car.c;
        ctx.beginPath();
        ctx.roundRect(cx - 48 * s, ty - 68 * s, 96 * s, 56 * s, 8 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(cx - 34 * s, ty - 54 * s, 24 * s, 22 * s);
        ctx.fillRect(cx + 10 * s, ty - 54 * s, 24 * s, 22 * s);
        // Wheels
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(cx - 26 * s, ty - 10 * s, 12 * s, 0, Math.PI * 2);
        ctx.arc(cx + 26 * s, ty - 10 * s, 12 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      // Puffs of smoke from engine
      for (let i = 0; i < 4; i++) {
        const p = (t * 1.4 + i * 0.25) % 1;
        ctx.fillStyle = `rgba(255,255,255,${1 - p})`;
        ctx.beginPath();
        ctx.arc(trainX + 135 * s - p * 95 * s, ty - 88 * s - p * 65 * s, (12 + p * 22) * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'tea_stall': {
      fillSky(ctx, w, h, '#7c3aed', '#fb923c');
      drawSunWithRays(ctx, w * 0.5, horizonY - 20 * s, 60 * s, t, '#fde047', o, lw, 12);
      drawHills(ctx, w, h, horizonY + 12 * s, 20 * s, 0.005, 0.8, '#4c1d95', o, lw);
      ctx.fillStyle = '#581c87';
      ctx.fillRect(0, horizonY + 55 * s, w, h);

      // Giant cheerful steaming tea cup centerpiece
      const cx = w * 0.62;
      const cy = horizonY + 56 * s;
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      // Steam curls
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5 * s;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        const sx = cx + i * 24 * s;
        ctx.moveTo(sx, cy - 68 * s);
        ctx.quadraticCurveTo(sx + Math.sin(t * 3 + i) * 16 * s, cy - 102 * s, sx - Math.sin(t * 3 + i) * 12 * s, cy - 134 * s);
        ctx.stroke();
      }
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      // Saucer
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12 * s, 72 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Handle
      ctx.beginPath();
      ctx.arc(cx + 50 * s, cy - 26 * s, 20 * s, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      // Cup
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(cx - 50 * s, cy - 58 * s, 100 * s, 68 * s, [6 * s, 6 * s, 32 * s, 32 * s]);
      ctx.fill();
      ctx.stroke();
      // Tea top
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 56 * s, 44 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      drawActor(ctx, w * 0.34, horizonY + 115 * s, 118 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'village_fair': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      // Ferris wheel spinning!
      const fx = w * 0.5;
      const fy = h * 0.38;
      const fr = 128 * s;
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - 76 * s, horizonY + 95 * s);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 76 * s, horizonY + 95 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.stroke();
      const gColors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#ec4899', '#f97316', '#8b5cf6', '#14b8a6'];
      for (let i = 0; i < 8; i++) {
        const ang = t * 0.65 + (i * Math.PI * 2) / 8;
        const gx = fx + Math.cos(ang) * fr;
        const gy = fy + Math.sin(ang) * fr;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(gx, gy);
        ctx.stroke();
        ctx.fillStyle = gColors[i];
        ctx.beginPath();
        ctx.roundRect(gx - 18 * s, gy - 8 * s, 36 * s, 26 * s, 6 * s);
        ctx.fill();
        ctx.stroke();
      }
      // Rising colorful kite
      const kx = w * 0.2 + Math.sin(t * 2) * 28 * s;
      const ky = h * 0.2 + Math.cos(t * 1.5) * 18 * s;
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.moveTo(kx, ky - 26 * s);
      ctx.lineTo(kx + 22 * s, ky);
      ctx.lineTo(kx, ky + 26 * s);
      ctx.lineTo(kx - 22 * s, ky);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawHills(ctx, w, h, horizonY + 55 * s, 18 * s, 0.006, 0.6, theme.grass, o, lw);
      break;
    }

    case 'campfire': {
      fillSky(ctx, w, h, '#0f172a', '#7c2d12');
      for (let i = 0; i < 20; i++) {
        drawStar(ctx, hash(i * 6.1) * w, hash(i * 3.7) * h * 0.45, 5 * s, '#fef08a', t * 0.3);
      }
      drawHills(ctx, w, h, horizonY + 42 * s, 22 * s, 0.006, 1.0, '#1c1917', o, lw);

      // Warm flickering fire glow
      const cx = w * 0.56;
      const cy = horizonY + 95 * s;
      ctx.fillStyle = `rgba(251, 146, 60, ${0.22 + Math.sin(t * 8) * 0.06})`;
      ctx.beginPath();
      ctx.arc(cx, cy - 30 * s, 150 * s, 0, Math.PI * 2);
      ctx.fill();

      // Logs
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.fillRect(cx - 48 * s, cy, 96 * s, 18 * s);
      ctx.strokeRect(cx - 48 * s, cy, 96 * s, 18 * s);

      // Animated flame layers
      const flick = Math.sin(t * 11) * 10 * s;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(cx - 38 * s, cy);
      ctx.quadraticCurveTo(cx - 42 * s, cy - 58 * s, cx + flick, cy - 110 * s);
      ctx.quadraticCurveTo(cx + 42 * s, cy - 58 * s, cx + 38 * s, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx - 22 * s, cy);
      ctx.quadraticCurveTo(cx - 22 * s, cy - 38 * s, cx - flick * 0.6, cy - 72 * s);
      ctx.quadraticCurveTo(cx + 22 * s, cy - 38 * s, cx + 22 * s, cy);
      ctx.closePath();
      ctx.fill();

      // Rising sparks
      for (let i = 0; i < 8; i++) {
        const sp = (t * 0.9 + i * 0.14) % 1;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(cx + Math.sin(t * 4 + i * 2) * 32 * s, cy - 60 * s - sp * 140 * s, 4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      drawActor(ctx, w * 0.34, horizonY + 115 * s, 114 * s, character, 'idle', t, o, lw);
      break;
    }

    case 'clock_time': {
      fillSky(ctx, w, h, '#e0e7ff', '#c7d2fe');
      const cx = w * 0.5;
      const cy = h * 0.42;
      const r = 132 * s;
      // Floating gentle gears behind
      for (let i = 0; i < 4; i++) {
        const gx = cx + (i % 2 === 0 ? -190 : 190) * s;
        const gy = cy + (i < 2 ? -95 : 85) * s;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(t * (i % 2 === 0 ? 0.5 : -0.5));
        ctx.fillStyle = '#a5b4fc';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(0, 0, 38 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Main cartoon clock face
      ctx.fillStyle = '#4f46e5';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 18 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        ctx.strokeStyle = o;
        ctx.lineWidth = i % 3 === 0 ? lw * 1.4 : lw * 0.7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 22 * s), cy + Math.sin(a) * (r - 22 * s));
        ctx.lineTo(cx + Math.cos(a) * (r - 8 * s), cy + Math.sin(a) * (r - 8 * s));
        ctx.stroke();
      }
      // Hour & Minute spinning hands
      ctx.lineCap = 'round';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw * 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(t * 0.3 - Math.PI / 2) * r * 0.52, cy + Math.sin(t * 0.3 - Math.PI / 2) * r * 0.52);
      ctx.stroke();

      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(t * 2.2 - Math.PI / 2) * r * 0.76, cy + Math.sin(t * 2.2 - Math.PI / 2) * r * 0.76);
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, 11 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'flying_birds': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.5, h * 0.28, 56 * s, t, theme.sun, o, lw, 12);
      drawCloud(ctx, ((w * 0.15 + t * 26) % (w + 220)) - 110, h * 0.2, 52 * s, '#fff', o, lw);
      drawCloud(ctx, ((w * 0.78 + t * 20) % (w + 220)) - 110, h * 0.32, 46 * s, '#fff', o, lw);
      drawCloud(ctx, ((w * 0.45 + t * 14) % (w + 220)) - 110, h * 0.48, 62 * s, '#fff', o, lw);
      for (let i = 0; i < 8; i++) {
        const bx = ((w * 0.05 + i * 115 * s + t * (68 + (i % 3) * 18)) % (w + 140)) - 70;
        const by = h * (0.14 + (i % 4) * 0.11) + Math.sin(t * 3 + i * 1.4) * 20 * s;
        drawBird(ctx, bx, by, (18 + (i % 2) * 8) * s, t, i * 1.1, o, lw);
      }
      drawHills(ctx, w, h, horizonY + 55 * s, 28 * s, 0.005, 0.4, theme.grass, o, lw);
      break;
    }

    case 'rainbow_meadow': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      // Big vibrant cartoon rainbow arc
      const rainbowColors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'];
      const rcx = w * 0.5;
      const rcy = horizonY + 45 * s;
      rainbowColors.forEach((c, i) => {
        ctx.strokeStyle = c;
        ctx.lineWidth = 20 * s;
        ctx.beginPath();
        ctx.arc(rcx, rcy, (240 - i * 20 + Math.sin(t * 2 + i) * 3) * s, Math.PI, Math.PI * 2);
        ctx.stroke();
      });
      drawCloud(ctx, w * 0.2 + Math.sin(t * 0.8) * 14 * s, horizonY + 35 * s, 54 * s, '#fff', o, lw);
      drawCloud(ctx, w * 0.8 + Math.cos(t * 0.8) * 14 * s, horizonY + 35 * s, 54 * s, '#fff', o, lw);
      drawHills(ctx, w, h, horizonY + 52 * s, 22 * s, 0.005, 1.4, '#4ade80', o, lw);
      const count = isPortrait ? 5 : 8;
      for (let i = 0; i < count; i++) {
        drawFlower(
          ctx,
          (w / (count + 1)) * (i + 1),
          horizonY + 112 * s,
          24 * s,
          Math.sin(t * 2.2 + i) * 0.12,
          rainbowColors[i % rainbowColors.length],
          '#fef08a',
          o,
          lw * 0.8
        );
      }
      break;
    }

    // =========================================================================
    // 10 SCIENCE & VETERINARY (DVM / GAU) EXPLAINER SCENES
    // =========================================================================

    case 'vet_clinic': {
      fillSky(ctx, w, h, '#e0f2fe', '#f0fdfa');
      // Clean clinic wall stripe & floor
      ctx.fillStyle = '#0d9488';
      ctx.fillRect(0, horizonY + 12 * s, w, 12 * s);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, horizonY + 24 * s, w, h);

      // Medical cross emblem on wall
      const mx = isPortrait ? w * 0.5 : w * 0.68;
      const my = h * 0.24;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(mx, my, 46 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.fillRect(mx - 10 * s, my - 26 * s, 20 * s, 52 * s);
      ctx.fillRect(mx - 26 * s, my - 10 * s, 52 * s, 20 * s);

      // Live animated ECG Heartbeat Monitor!
      const ex = isPortrait ? w * 0.14 : w * 0.42;
      const ey = h * 0.14;
      const ew = (isPortrait ? 240 : 210) * s;
      const eh = 86 * s;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(ex, ey, ew, eh, 12 * s);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const px = ex + 10 * s + ((i / 40) * (ew - 20 * s));
        const phase = ((i / 40) + t * 0.6) % 1;
        let spike = 0;
        if (phase > 0.42 && phase < 0.48) spike = -26 * s;
        else if (phase >= 0.48 && phase < 0.53) spike = 22 * s;
        else if (phase >= 0.53 && phase < 0.58) spike = -10 * s;
        const py = ey + eh * 0.52 + spike;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Exam table + happy spotted cow/calf cartoon
      const tx = isPortrait ? w * 0.62 : w * 0.68;
      const ty = horizonY + 56 * s;
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(tx - 108 * s, ty, 216 * s, 22 * s, 8 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(tx - 80 * s, ty + 22 * s, 18 * s, 90 * s);
      ctx.strokeRect(tx - 80 * s, ty + 22 * s, 18 * s, 90 * s);
      ctx.fillRect(tx + 62 * s, ty + 22 * s, 18 * s, 90 * s);
      ctx.strokeRect(tx + 62 * s, ty + 22 * s, 18 * s, 90 * s);

      // Cute calf body breathing gently
      const br = Math.sin(t * 2.5) * 3 * s;
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.ellipse(tx, ty - 42 * s - br, 62 * s, 40 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(tx - 18 * s, ty - 46 * s - br, 16 * s, 12 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Calf head
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.arc(tx + 54 * s, ty - 62 * s - br, 28 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.ellipse(tx + 68 * s, ty - 54 * s - br, 13 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(tx + 50 * s, ty - 68 * s - br, 4 * s, 0, Math.PI * 2);
      ctx.fill();

      drawActor(ctx, isPortrait ? w * 0.25 : w * 0.28, horizonY + 122 * s, 126 * s, CHARACTER_MAP.vet ?? character, 'point', t, o, lw);
      break;
    }

    case 'microscope_cell': {
      fillSky(ctx, w, h, '#082f49', '#0e7490');
      // Floating background microscopic dots
      for (let i = 0; i < 18; i++) {
        const dx = ((hash(i * 4.3) * w + Math.sin(t * 0.7 + i) * 28) + w) % w;
        const dy = ((hash(i * 8.1) * h + Math.cos(t * 0.6 + i) * 24) + h) % h;
        ctx.fillStyle = 'rgba(125,211,252,0.18)';
        ctx.beginPath();
        ctx.arc(dx, dy, (6 + (i % 4) * 4) * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Giant animal cell cross-section pulsing gently
      const cx = w * 0.5;
      const cy = h * 0.44;
      const pulse = 1 + Math.sin(t * 2) * 0.025;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);

      // Cell membrane glow
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, 178 * s, 0, Math.PI * 2);
      ctx.fill();

      // Cytoplasm
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = lw * 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 152 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Mitochondria orbiting gently
      for (let i = 0; i < 3; i++) {
        const a = t * 0.35 + (i * Math.PI * 2) / 3;
        ctx.save();
        ctx.translate(Math.cos(a) * 98 * s, Math.sin(a) * 90 * s);
        ctx.rotate(a + 0.6);
        ctx.fillStyle = '#fb923c';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw * 0.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 26 * s, 13 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Nucleus core
      ctx.fillStyle = '#7c3aed';
      ctx.strokeStyle = '#ddd6fe';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, 56 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#c4b5fd';
      ctx.beginPath();
      ctx.arc(-8 * s, -8 * s, 20 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Clean Bengali scientific labels
      ctx.font = `700 ${Math.round(22 * s)}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('নিউক্লিয়াস', cx, cy + 4 * s);
      ctx.fillText('মাইটোকন্ড্রিয়া', cx + (isPortrait ? 130 : 210) * s, cy - 68 * s);
      ctx.fillText('কোষঝিল্লি', cx - (isPortrait ? 120 : 210) * s, cy + 88 * s);
      break;
    }

    case 'bacteria_virus': {
      fillSky(ctx, w, h, '#3b0764', '#881337');
      // Animated spiky virus particles drifting
      const viruses = [
        { x: 0.25, y: 0.3, r: 44, col: '#f43f5e' },
        { x: 0.72, y: 0.26, r: 34, col: '#fb7185' },
        { x: 0.56, y: 0.54, r: 52, col: '#e11d48' },
      ];
      viruses.forEach((v, idx) => {
        const vx = w * v.x + Math.sin(t * 1.4 + idx * 2) * 26 * s;
        const vy = h * v.y + Math.cos(t * 1.1 + idx * 1.7) * 20 * s;
        ctx.save();
        ctx.translate(vx, vy);
        ctx.rotate(t * (idx % 2 === 0 ? 0.5 : -0.4));
        const r = v.r * s;
        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = lw;
        for (let sp = 0; sp < 10; sp++) {
          const a = (sp * Math.PI * 2) / 10;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
          ctx.lineTo(Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32);
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 1.34, Math.sin(a) * r * 1.34, 5.5 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = v.col;
        ctx.strokeStyle = o;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Mischievous cartoon eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.1, r * 0.18, 0, Math.PI * 2);
        ctx.arc(r * 0.28, -r * 0.1, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.1, r * 0.08, 0, Math.PI * 2);
        ctx.arc(r * 0.3, -r * 0.1, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Wiggling green rod bacteria
      for (let b = 0; b < 3; b++) {
        const bx = w * (0.18 + b * 0.32) + Math.cos(t * 2 + b) * 18 * s;
        const by = h * 0.62 + Math.sin(t * 2.5 + b) * 14 * s;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.sin(t * 2 + b) * 0.35);
        ctx.fillStyle = '#84cc16';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.roundRect(-34 * s, -14 * s, 68 * s, 28 * s, 14 * s);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'vaccine_immune': {
      fillSky(ctx, w, h, '#064e3b', '#047857');
      // Radiant protective shield in center!
      const sx = w * 0.54;
      const sy = h * 0.42;
      const glow = 1 + Math.sin(t * 3.5) * 0.05;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(glow, glow);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 142 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = lw * 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -108 * s);
      ctx.lineTo(86 * s, -68 * s);
      ctx.quadraticCurveTo(86 * s, 52 * s, 0, 114 * s);
      ctx.quadraticCurveTo(-86 * s, 52 * s, -86 * s, -68 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // White checkmark inside shield
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 14 * s;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-34 * s, 4 * s);
      ctx.lineTo(-8 * s, 32 * s);
      ctx.lineTo(40 * s, -26 * s);
      ctx.stroke();
      ctx.restore();

      // Y-shaped antibodies orbiting the shield
      for (let i = 0; i < 6; i++) {
        const a = t * 0.9 + (i * Math.PI * 2) / 6;
        const ax = sx + Math.cos(a) * 162 * s;
        const ay = sy + Math.sin(a) * 145 * s;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(a + Math.PI * 0.5);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 5 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 14 * s);
        ctx.lineTo(0, -2 * s);
        ctx.lineTo(-12 * s, -14 * s);
        ctx.moveTo(0, -2 * s);
        ctx.lineTo(12 * s, -14 * s);
        ctx.stroke();
        ctx.restore();
      }
      drawActor(ctx, isPortrait ? w * 0.24 : w * 0.22, horizonY + 122 * s, 118 * s, CHARACTER_MAP.vet ?? character, 'present', t, o, lw);
      break;
    }

    case 'animal_anatomy': {
      fillSky(ctx, w, h, '#1e1b4b', '#312e81');
      const cx = w * 0.5;
      const cy = h * 0.44;
      // Clean translucent animal body outline
      ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(cx - 190 * s, cy - 86 * s, 360 * s, 172 * s, 68 * s);
      ctx.fill();
      ctx.stroke();

      // Breathing Lungs (light cyan)
      const lungScale = 1 + Math.sin(t * 2.4) * 0.1;
      ctx.save();
      ctx.translate(cx - 56 * s, cy - 12 * s);
      ctx.scale(lungScale, lungScale);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.ellipse(-20 * s, 0, 26 * s, 44 * s, -0.15, 0, Math.PI * 2);
      ctx.ellipse(20 * s, 0, 26 * s, 44 * s, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Beating Heart (lub-dub!)
      const beatPhase = (t * 1.4) % 1;
      const beat = beatPhase < 0.14 ? 1.18 : beatPhase < 0.26 ? 1.09 : 1.0;
      ctx.save();
      ctx.translate(cx + 22 * s, cy + 4 * s);
      ctx.scale(beat, beat);
      drawHeart(ctx, 0, 0, 48 * s, '#f43f5e', '#fecdd3', lw * 0.9);
      ctx.restore();

      // Digestive rumen / stomach glow
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(cx + 104 * s, cy + 16 * s, 42 * s, 32 * s, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Labels
      ctx.font = `700 ${Math.round(21 * s)}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('ফুসফুস', cx - 56 * s, cy + 68 * s);
      ctx.fillText('হৃৎপিণ্ড', cx + 22 * s, cy + 72 * s);
      ctx.fillText('পাকস্থলী', cx + 104 * s, cy + 72 * s);
      break;
    }

    case 'livestock_farm': {
      fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
      drawSunWithRays(ctx, w * 0.8, h * 0.18, 46 * s, t, theme.sun, o, lw, 10);
      drawCloud(ctx, ((w * 0.2 + t * 18) % (w + 220)) - 110, h * 0.2, 48 * s, '#ffffff', o, lw);
      drawHills(ctx, w, h, horizonY + 30 * s, 22 * s, 0.005, 0.8, theme.grass, o, lw);

      // Cute red dairy barn
      const bx = isPortrait ? w * 0.7 : w * 0.74;
      const by = horizonY + 46 * s;
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = o;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.rect(bx - 88 * s, by - 92 * s, 176 * s, 92 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(bx - 102 * s, by - 90 * s);
      ctx.lineTo(bx, by - 148 * s);
      ctx.lineTo(bx + 102 * s, by - 90 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 30 * s, by - 58 * s, 60 * s, 58 * s);
      ctx.strokeRect(bx - 30 * s, by - 58 * s, 60 * s, 58 * s);

      // Happy Holstein cow munching
      const cowX = isPortrait ? w * 0.42 : w * 0.46;
      const cowY = horizonY + 78 * s;
      const munch = Math.sin(t * 4) * 4 * s;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cowX, cowY - 38 * s, 56 * s, 36 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cowX - 18 * s, cowY - 42 * s, 14 * s, 0, Math.PI * 2);
      ctx.arc(cowX + 16 * s, cowY - 32 * s, 11 * s, 0, Math.PI * 2);
      ctx.fill();
      // Legs
      ctx.fillStyle = '#ffffff';
      [-34, -14, 14, 34].forEach((lx) => {
        ctx.fillRect(cowX + lx * s - 5 * s, cowY - 12 * s, 10 * s, 38 * s);
        ctx.strokeRect(cowX + lx * s - 5 * s, cowY - 12 * s, 10 * s, 38 * s);
      });
      // Head
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cowX + 54 * s, cowY - 52 * s + munch, 24 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.ellipse(cowX + 66 * s, cowY - 44 * s + munch, 12 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawActor(ctx, isPortrait ? w * 0.2 : w * 0.22, horizonY + 122 * s, 114 * s, character, 'wave', t, o, lw);
      break;
    }

    case 'poultry_farm': {
      fillSky(ctx, w, h, '#fef9c3', '#fde68a');
      drawHills(ctx, w, h, horizonY + 34 * s, 16 * s, 0.006, 0.4, '#84cc16', o, lw);
      // 3 Cute animated hens & golden eggs!
      const count = isPortrait ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const hx = w * (isPortrait ? 0.48 + i * 0.24 : 0.4 + i * 0.18);
        const hy = horizonY + 74 * s;
        const peck = Math.abs(Math.sin(t * 5 + i * 1.4)) * 10 * s;
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#fef3c7';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.ellipse(hx, hy, 32 * s, 26 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Comb
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(hx + 22 * s, hy - 28 * s + peck, 9 * s, 0, Math.PI * 2);
        ctx.fill();
        // Beak
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(hx + 30 * s, hy - 14 * s + peck);
        ctx.lineTo(hx + 46 * s, hy - 8 * s + peck);
        ctx.lineTo(hx + 30 * s, hy - 2 * s + peck);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Egg beside hen
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.ellipse(hx - 40 * s, hy + 18 * s, 11 * s, 14 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawActor(ctx, isPortrait ? w * 0.22 : w * 0.2, horizonY + 120 * s, 114 * s, character, 'present', t, o, lw);
      break;
    }

    case 'dna_genetics': {
      fillSky(ctx, w, h, '#0f172a', '#312e81');
      // Rotating glowing 3D double helix!
      const cx = w * 0.5;
      const topY = h * 0.16;
      const botY = h * 0.72;
      const steps = 18;
      const colors = ['#f43f5e', '#38bdf8', '#facc15', '#34d399'];
      for (let i = 0; i < steps; i++) {
        const p = i / (steps - 1);
        const y = topY + p * (botY - topY);
        const angle = t * 2.1 + p * Math.PI * 3.2;
        const dx = Math.sin(angle) * (isPortrait ? 95 : 135) * s;
        const x1 = cx + dx;
        const x2 = cx - dx;

        // Base pair rung
        ctx.strokeStyle = colors[i % colors.length];
        ctx.lineWidth = 6 * s;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();

        // Backbone nodes
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.arc(x1, y, 10 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(x2, y, 10 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.font = `800 ${Math.round(28 * s)}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('DNA ও জিনতত্ত্ব', cx, h * 0.1);
      break;
    }

    case 'science_lab': {
      fillSky(ctx, w, h, '#e0f2fe', '#dbeafe');
      // Lab bench
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, horizonY + 34 * s, w, h);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, horizonY + 24 * s, w, 14 * s);

      // Bubbling Erlenmeyer Flasks!
      const flasks = [
        { x: 0.44, col: '#10b981' },
        { x: 0.62, col: '#f59e0b' },
        { x: 0.78, col: '#8b5cf6' },
      ];
      flasks.forEach((f, idx) => {
        const fx = w * f.x;
        const fy = horizonY + 26 * s;
        // Rising bubbles
        for (let b = 0; b < 4; b++) {
          const bp = (t * 0.9 + idx * 0.3 + b * 0.25) % 1;
          ctx.fillStyle = f.col;
          ctx.globalAlpha = 1 - bp;
          ctx.beginPath();
          ctx.arc(fx + Math.sin(t * 4 + b) * 12 * s, fy - 96 * s - bp * 78 * s, (6 + b * 2) * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        // Flask outline
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = o;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(fx - 16 * s, fy - 96 * s);
        ctx.lineTo(fx - 16 * s, fy - 58 * s);
        ctx.lineTo(fx - 46 * s, fy);
        ctx.lineTo(fx + 46 * s, fy);
        ctx.lineTo(fx + 16 * s, fy - 58 * s);
        ctx.lineTo(fx + 16 * s, fy - 96 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Colored liquid inside
        ctx.fillStyle = f.col;
        ctx.beginPath();
        ctx.moveTo(fx - 26 * s, fy - 38 * s);
        ctx.lineTo(fx - 42 * s, fy - 4 * s);
        ctx.lineTo(fx + 42 * s, fy - 4 * s);
        ctx.lineTo(fx + 26 * s, fy - 38 * s);
        ctx.closePath();
        ctx.fill();
      });

      drawActor(ctx, isPortrait ? w * 0.2 : w * 0.22, horizonY + 122 * s, 118 * s, CHARACTER_MAP.vet ?? character, 'point', t, o, lw);
      break;
    }

    case 'diagram_board': {
      fillSky(ctx, w, h, '#f8fafc', '#e2e8f0');
      // Big green/teal chalkboard centerpiece!
      const bw = isPortrait ? w * 0.86 : w * 0.58;
      const bh = isPortrait ? h * 0.34 : h * 0.52;
      const bx = isPortrait ? (w - bw) * 0.5 : w * 0.36;
      const by = isPortrait ? h * 0.14 : h * 0.16;

      ctx.fillStyle = '#0f766e';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = lw * 3;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 18 * s);
      ctx.fill();
      ctx.stroke();

      // Inner crisp border
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.roundRect(bx + 12 * s, by + 12 * s, bw - 24 * s, bh - 24 * s, 10 * s);
      ctx.stroke();

      // Animated key term header + 3 pulsing concept flow nodes
      ctx.font = `800 ${Math.round(28 * s)}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(keyTerm?.trim() || 'সহজ বৈজ্ঞানিক ব্যাখ্যা', bx + bw * 0.5, by + 56 * s);

      const nodeY = by + bh * 0.58;
      const steps = ['কারণ', 'প্রক্রিয়া', 'ফলাফল'];
      const nodeColors = ['#38bdf8', '#fb923c', '#34d399'];
      steps.forEach((label, idx) => {
        const nx = bx + bw * (0.22 + idx * 0.28);
        const pop = 1 + Math.max(0, Math.sin(t * 2.5 - idx * 1.1)) * 0.1;
        ctx.save();
        ctx.translate(nx, nodeY);
        ctx.scale(pop, pop);
        ctx.fillStyle = nodeColors[idx];
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 * s;
        ctx.beginPath();
        ctx.arc(0, 0, 38 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = `700 ${Math.round(18 * s)}px "Noto Sans Bengali", sans-serif`;
        ctx.fillStyle = '#0f172a';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 2 * s);
        ctx.restore();
        if (idx < 2) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 4 * s;
          ctx.beginPath();
          ctx.moveTo(nx + 44 * s, nodeY);
          ctx.lineTo(nx + bw * 0.28 - 44 * s, nodeY);
          ctx.stroke();
        }
      });

      drawActor(
        ctx,
        isPortrait ? w * 0.24 : w * 0.2,
        horizonY + 122 * s,
        122 * s,
        CHARACTER_MAP.vet ?? character,
        'point',
        t,
        o,
        lw
      );
      break;
    }
  }

  ctx.restore();
}
