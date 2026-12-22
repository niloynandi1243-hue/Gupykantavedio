import { CharacterConfig, ThemeConfig, ThemeId } from '../types';

export const THEMES: ThemeConfig[] = [
  {
    id: 'provat',
    name: 'প্রভাত',
    subtitle: 'ভোরের সোনালি আলো',
    uiPrimary: '#d97706',
    uiPrimaryHover: '#b45309',
    uiAccentSoft: '#fef3c7',
    uiAccentText: '#92400e',
    uiBorder: '#fcd34d',
    uiBg: '#fffaf2',
    uiGradientFrom: '#f59e0b',
    uiGradientTo: '#ea580c',
    skyTop: '#6ec6ff',
    skyBottom: '#fff3c4',
    sun: '#ffd54f',
    hillFar: '#7cc6a4',
    hillNear: '#4da874',
    grass: '#68c357',
    grassDark: '#3f913d',
    water: '#2b9cd8',
    waterLight: '#7ce0ff',
    accent: '#ff8a3d',
    accentAlt: '#ffd54f',
    subtitleFill: '#ffd54f',
    progressBar: '#ffb300',
    outline: '#1e2433',
  },
  {
    id: 'sandhya',
    name: 'সন্ধ্যা',
    subtitle: 'আবির রাঙা আকাশ',
    uiPrimary: '#e11d48',
    uiPrimaryHover: '#be123c',
    uiAccentSoft: '#ffe4e6',
    uiAccentText: '#9f1239',
    uiBorder: '#fda4af',
    uiBg: '#fff5f7',
    uiGradientFrom: '#f43f5e',
    uiGradientTo: '#f97316',
    skyTop: '#6a4c93',
    skyBottom: '#ff9e7d',
    sun: '#ffcb69',
    hillFar: '#8e5a7f',
    hillNear: '#5e4369',
    grass: '#589e64',
    grassDark: '#3b744c',
    water: '#3d7fa8',
    waterLight: '#ffb599',
    accent: '#ff6b6b',
    accentAlt: '#ffd166',
    subtitleFill: '#ffd166',
    progressBar: '#ff6b6b',
    outline: '#1c1829',
  },
  {
    id: 'bangla',
    name: 'সবুজ বাংলা',
    subtitle: 'পল্লী প্রকৃতির রঙ',
    uiPrimary: '#059669',
    uiPrimaryHover: '#047857',
    uiAccentSoft: '#d1fae5',
    uiAccentText: '#065f46',
    uiBorder: '#6ee7b7',
    uiBg: '#f2fbf7',
    uiGradientFrom: '#10b981',
    uiGradientTo: '#0d9488',
    skyTop: '#4fc3f7',
    skyBottom: '#e0f7fa',
    sun: '#ffe066',
    hillFar: '#5ec18f',
    hillNear: '#309c69',
    grass: '#55be4e',
    grassDark: '#2f8a36',
    water: '#1e96b8',
    waterLight: '#8be9f5',
    accent: '#e85d3f',
    accentAlt: '#ffda47',
    subtitleFill: '#ffe066',
    progressBar: '#34d399',
    outline: '#162822',
  },
  {
    id: 'akash',
    name: 'নীল আকাশ',
    subtitle: 'উজ্জ্বল দিনের ছবি',
    uiPrimary: '#2563eb',
    uiPrimaryHover: '#1d4ed8',
    uiAccentSoft: '#dbeafe',
    uiAccentText: '#1e40af',
    uiBorder: '#93c5fd',
    uiBg: '#f4f8ff',
    uiGradientFrom: '#3b82f6',
    uiGradientTo: '#0284c7',
    skyTop: '#3898ff',
    skyBottom: '#c9ecff',
    sun: '#ffe45e',
    hillFar: '#6ea8dc',
    hillNear: '#4786be',
    grass: '#69c964',
    grassDark: '#3f9940',
    water: '#1d82d2',
    waterLight: '#8cd5ff',
    accent: '#ff7043',
    accentAlt: '#ffe052',
    subtitleFill: '#ffe052',
    progressBar: '#60a5fa',
    outline: '#162138',
  },
];

export const THEME_MAP: Record<ThemeId, ThemeConfig> = THEMES.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<ThemeId, ThemeConfig>
);

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'rafi',
    name: 'রাফি',
    role: 'তরুণ বন্ধু',
    skin: '#f5be95',
    hair: '#222634',
    outfit: '#3b82f6',
    outfitAlt: '#1d4ed8',
    pants: '#1e293b',
    accent: '#facc15',
  },
  {
    id: 'mina',
    name: 'মিনা',
    role: 'স্বপ্নবাজ মেয়ে',
    skin: '#f3bb91',
    hair: '#1f1b24',
    outfit: '#e11d48',
    outfitAlt: '#be123c',
    pants: '#fde68a',
    accent: '#fef08a',
    hasScarf: true,
  },
  {
    id: 'dadu',
    name: 'দাদু',
    role: 'জ্ঞানী প্রবীণ',
    skin: '#ebae84',
    hair: '#e5e7eb',
    outfit: '#f8fafc',
    outfitAlt: '#cbd5e1',
    pants: '#475569',
    accent: '#d97706',
    hasGlasses: true,
    hasMustache: true,
    isElder: true,
  },
  {
    id: 'vet',
    name: 'ডাঃ কান্ত',
    role: 'DVM ও বিজ্ঞান শিক্ষক',
    skin: '#f2b88f',
    hair: '#1e293b',
    outfit: '#ffffff',
    outfitAlt: '#cbd5e1',
    pants: '#0f172a',
    accent: '#0d9488',
    hasGlasses: true,
    isVet: true,
  },
];

export const CHARACTER_MAP = CHARACTERS.reduce(
  (acc, char) => {
    acc[char.id] = char;
    return acc;
  },
  {} as Record<CharacterConfig['id'], CharacterConfig>
);

export const SAMPLE_STORY = `ভোরের সূর্য উঠছে আমাদের ছোট্ট গ্রামের আকাশে।
সবুজ ধানের মাঠে কৃষকের মুখে উজ্জ্বল হাসি।
পাশের শান্ত নদীতে পাল তোলা নৌকা ভেসে চলেছে।
রাফি প্রতিদিন বই হাতে মন দিয়ে পড়াশোনা করে।
তার চোখে মেডিকেল বিশ্ববিদ্যালয়ে পড়ার বড় স্বপ্ন।
মাঝে মাঝে কঠিন সময়ে সে কান্না করে আর কষ্ট পায়।
কিন্তু বন্ধুদের ভালোবাসা আর দাদুর আশায় সে আবার হাঁটে।
রাতের চাঁদ ও তারার নিচে সে ভবিষ্যতের গান লেখে।
অবশেষে কঠোর পরিশ্রমে খুলে যায় সফলতার দরজা।
আজ সবার আনন্দ আর অভিনন্দনে ভরে উঠেছে বাংলাদেশ।`;
