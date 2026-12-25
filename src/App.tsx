import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  MonitorPlay,
  Music,
  Palette,
  Play,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  ActionId,
  AspectRatio,
  AudioAnalysis,
  BgmMood,
  CoCharacterRole,
  CharacterId,
  ChunkAnchor,
  EmotionId,
  LineDirection,
  PostSettings,
  ResolvedBgmMood,
  SceneId,
  SpeakerId,
  ThemeId,
  TtsQuotaStatus,
  VoiceEngineMode,
  VoicePace,
  VoiceTonePreset,
} from './types';
import { CHARACTER_MAP, CHARACTERS, SAMPLE_STORY, THEME_MAP, THEMES } from './data/themes';
import {
  analyzeAudioFile,
  buildExportSegments,
  buildStoryTimeline,
  formatBnTime,
  makeLineOverrideKey,
  MAX_VIDEO_DURATION_SEC,
  normalizePureBengali,
  parseScriptLine,
  splitStoryIntoLines,
  toBnDigits,
} from './utils/storyParser';
import { SCENE_CATALOG, SCENE_META_MAP } from './canvas/scenes';
import { ExportResult, exportStoryVideo } from './utils/videoExporter';
import { getTimelineOffsets } from './canvas/frameRenderer';
import { downloadSrtFile, downloadThumbnailPng } from './utils/exportExtras';
import { mixVoiceAndBgmWavBlob, renderBgmWavBlob } from './utils/bgmEngine';
import { createZipBlob } from './utils/zipBuilder';
import {
  AI_VOICE_PRESETS,
  AiVoicePresetId,
  analyzeStoryWithAI,
  auditionVoiceSample,
  detectEmotionLocal,
  EMOTION_LABELS_BN,
  enhanceAudioBlobToStudioWav,
  generateStoryAiVoice,
  polishBengaliScript,
  SPEAKER_LABELS_BN,
  speakBengaliBrowser,
  stopBrowserSpeech,
  VOICE_PACE_OPTIONS,
} from './utils/aiVoice';
import { StudioPreview } from './components/StudioPreview';
import { CharacterThumbnail } from './components/CharacterThumbnail';
import { MicRecorder } from './components/MicRecorder';
import {
  clearVoiceMemory,
  findMatchingSavedVoice,
  getAskReuseVoicePref,
  getSavedVoiceProfile,
  listSavedVoices,
  SavedVoiceEntry,
  SavedVoiceProfile,
  saveStoryVoiceEntry,
  saveVoiceProfile,
  setAskReuseVoicePref,
} from './utils/voiceMemory';

const STORAGE_KEY = 'golpo_video_draft_v2';

const SAMPLE_DVM_STORY = `গাজীপুর কৃষি বিশ্ববিদ্যালয়ের পশু হাসপাতালে আজ একটি জরুরি প্রশ্ন এসেছে!
জানেন কি একটি ভ্যাকসিন গরুর শরীরে গিয়ে কীভাবে ভাইরাস ও ব্যাকটেরিয়ার সাথে লড়ে?
ভ্যাকসিন আসলে দুর্বল বা মৃত জীবাণুর একটি নিরাপদ নমুনা।
এটি শরীরে প্রবেশ করলে কোষ ও অ্যান্টিবডি তৈরি হয়ে শক্তিশালী রোগপ্রতিরোধ গড়ে তোলে।
তাই আসল রোগ আক্রমণ করলে হৃৎপিণ্ড ও ফুসফুস সুস্থ থাকে আর শরীর সহজেই জিতে যায়।
গরুর খামার ও পোল্ট্রি খামারে নিয়মিত টিকা দিলে বড় ক্ষতি এড়ানো যায়!`;

const DEFAULT_POST_SETTINGS: PostSettings = {
  title: 'গ্রামের ছোট্ট স্বপ্ন',
  hookText: '',
  showIntro: true,
  showOutro: true,
  outroText: 'ভালো লাগলে লাইক, শেয়ার ও ফলো করুন!',
  channelName: '',
  bgmEnabled: true,
  bgmMood: 'auto',
  bgmVolume: 0.28,
  sfxEnabled: true,
  sfxVolume: 0.55,
  voiceTonePreset: 'natural',
  voiceBassBoost: 0,
  voiceClarityBoost: 0,
  subtitleStyle: 'viral_pop',
  explainerMode: false,
  motionGraphics: true,
  showQuiz: false,
  quiz: {
    question: '',
    options: ['', '', ''],
    correctIndex: 0,
  },
};

const BGM_MOOD_OPTIONS: Array<{ id: BgmMood; label: string }> = [
  { id: 'auto', label: 'স্বয়ংক্রিয় (দৃশ্য অনুযায়ী)' },
  { id: 'peaceful', label: 'শান্ত ও গ্রামীণ' },
  { id: 'happy', label: 'আনন্দময়' },
  { id: 'emotional', label: 'আবেগঘন' },
  { id: 'dreamy', label: 'স্বপ্নময় ও রাতের' },
];

const SFX_LABELS_BN: Record<string, string> = {
  rain: 'বৃষ্টি',
  thunder: 'বজ্রপাত',
  heartbeat: 'হার্টবিট',
  celebration: 'উৎসব',
  reveal: 'রিভিল',
  science_blip: 'ল্যাব SFX',
  flashback: 'স্মৃতি',
};

const ACTION_LABELS_BN: Record<ActionId, string> = {
  none: '',
  explain: 'ব্যাখ্যা করছে',
  vaccinate: 'টিকা দিচ্ছে',
  inspect: 'পরীক্ষা করছে',
  study: 'বই পড়ছে',
  checkup: 'চেকআপ করছে',
  walk: 'হাঁটছে',
  cry: 'কাঁদছে',
  celebrate: 'উৎসব করছে',
  think: 'ভাবছে / প্রশ্ন',
  care: 'যত্ন নিচ্ছে',
  call: 'ফোনে বলছে',
  teach: 'বোর্ডে বোঝাচ্ছে',
  water_plant: 'জল ঢালছে',
  plant_tree: 'গাছ লাগাচ্ছে',
  cook: 'রান্না করছে',
  eat: 'ভাত খাচ্ছে',
  drink: 'পানি পান করছে',
  sleep: 'ঘুমাচ্ছে',
  clean: 'ঝাড়ু/পরিষ্কার করছে',
  harvest: 'ধান কাটছে',
  feed_animal: 'পশুকে খাওয়াচ্ছে',
  milk_cow: 'দুধ দোহাচ্ছে',
  give_medicine: 'ওষুধ খাওয়াচ্ছে',
  write: 'লিখছে',
  fish: 'মাছ ধরছে',
  swim: 'সাঁতার কাটছে',
  play_sport: 'খেলাধুলা করছে',
  pray: 'দোয়া করছে',
  gift: 'উপহার দিচ্ছে',
  drive: 'গাড়ি চালাচ্ছে',
  build: 'নির্মাণ/মেরামত করছে',
  sing: 'গান গাইছে',
  shop: 'বাজার করছে',
};

const CO_ROLE_LABELS_BN: Record<CoCharacterRole, string> = {
  explain: 'বোঝাচ্ছেন',
  listen: 'শুনছেন',
  ask: 'প্রশ্ন করছেন',
};

const VOICE_ASCII_SLUGS: Record<AiVoicePresetId, string> = {
  auto: 'auto',
  bd_nabanita: 'nabanita-bd',
  bd_pradeep: 'pradeep-bd',
  Kore: 'sumaiya',
  Puck: 'arif',
  Charon: 'dadu',
  Zephyr: 'mithila',
  Fenrir: 'rahul',
  story_sad: 'aditi',
  story_news: 'tanvir',
  story_kids: 'tutul',
  dr_kanto: 'dr-kanto',
  robin_thriller: 'robin',
  sakib_energy: 'sakib',
  kobir_calm: 'kobir',
  sabina_teacher: 'sabina',
  nadia_soft: 'nadia',
  farhan_doc: 'farhan',
};

interface SavedDownload {
  url: string;
  blob: Blob;
  fileName: string;
  label: string;
  mimeType: string;
  isAudio: boolean;
  sizeBytes: number;
}

function formatFileSizeBn(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${toBnDigits((bytes / (1024 * 1024)).toFixed(1))} MB`;
  }
  return `${toBnDigits(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

function isWebShareFilesSupported(fileName: string, mimeType: string, blob?: Blob): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (!blob) return false;
  try {
    const testFile = new File([blob], fileName, { type: mimeType || 'application/octet-stream' });
    return !navigator.canShare || navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

type AiDirectionEntry = {
  sceneId: SceneId;
  characterId: CharacterId;
  speaker: SpeakerId;
  emotion: EmotionId;
  style: string;
  shot?: LineDirection['shot'];
  sfx?: LineDirection['sfx'];
  keyTerm?: string;
  action?: ActionId;
  coCharacterId?: CharacterId | 'none';
  coCharacterRole?: CoCharacterRole;
  stepLabel?: string;
  compare?: LineDirection['compare'];
  flowSteps?: string[];
};

type AiDirectionMap = Record<string, AiDirectionEntry>;

function computeLineKeys(lines: string[]): string[] {
  const counts = new Map<string, number>();
  return lines.map((text) => {
    const baseKey = makeLineOverrideKey(text);
    const occ = counts.get(baseKey) ?? 0;
    counts.set(baseKey, occ + 1);
    return occ === 0 ? baseKey : `${baseKey}_${occ}`;
  });
}

function mapDirectionsByKey(lines: string[], directions: LineDirection[]): AiDirectionMap {
  const keys = computeLineKeys(lines);
  const out: AiDirectionMap = {};
  for (const d of directions) {
    const k = keys[d.index];
    if (!k) continue;
    out[k] = {
      sceneId: d.sceneId,
      characterId: d.characterId,
      speaker: d.speaker,
      emotion: d.emotion,
      style: d.style,
      shot: d.shot,
      sfx: d.sfx,
      keyTerm: d.keyTerm,
      action: d.action,
      coCharacterId: d.coCharacterId,
      coCharacterRole: d.coCharacterRole,
      stepLabel: d.stepLabel,
      compare: d.compare,
      flowSteps: d.flowSteps,
    };
  }
  return out;
}

const EMOTION_BADGE_CLASS: Record<EmotionId, string> = {
  calm: 'bg-slate-100 text-slate-700',
  happy: 'bg-amber-100 text-amber-800',
  sad: 'bg-sky-100 text-sky-800',
  regret: 'bg-violet-100 text-violet-800',
  excited: 'bg-orange-100 text-orange-800',
  love: 'bg-rose-100 text-rose-800',
  suspense: 'bg-red-100 text-red-800',
  inspire: 'bg-emerald-100 text-emerald-800',
};

interface SavedDraft {
  storyText?: string;
  aspectRatio?: AspectRatio;
  characterId?: CharacterId;
  themeId?: ThemeId;
  sceneOverrides?: Record<string, SceneId>;
  characterOverrides?: Record<string, CharacterId>;
  postSettings?: Partial<PostSettings>;
  voiceEngineMode?: VoiceEngineMode;
}

function loadSavedDraft(): SavedDraft {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedDraft;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  const initialDraft = useMemo(() => loadSavedDraft(), []);

  const [storyText, setStoryText] = useState<string>(
    typeof initialDraft.storyText === 'string'
      ? normalizePureBengali(initialDraft.storyText)
      : SAMPLE_STORY
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(
    initialDraft.aspectRatio === '9:16' ? '9:16' : '16:9'
  );
  const [characterId, setCharacterId] = useState<CharacterId>(
    initialDraft.characterId && CHARACTER_MAP[initialDraft.characterId]
      ? initialDraft.characterId
      : 'rafi'
  );
  const [themeId, setThemeId] = useState<ThemeId>(
    initialDraft.themeId && THEME_MAP[initialDraft.themeId]
      ? initialDraft.themeId
      : 'provat'
  );
  const [sceneOverrides, setSceneOverrides] = useState<Record<string, SceneId>>(
    initialDraft.sceneOverrides && typeof initialDraft.sceneOverrides === 'object'
      ? initialDraft.sceneOverrides
      : {}
  );
  const [characterOverrides, setCharacterOverrides] = useState<Record<string, CharacterId>>(
    initialDraft.characterOverrides && typeof initialDraft.characterOverrides === 'object'
      ? initialDraft.characterOverrides
      : {}
  );
  const [actionOverrides, setActionOverrides] = useState<Record<string, ActionId>>({});
  const [coCharOverrides, setCoCharOverrides] = useState<Record<string, CharacterId | 'none'>>({});
  const [customImages, setCustomImages] = useState<Record<string, HTMLImageElement | null>>({});
  const customImageUrlsRef = useRef<Record<string, string>>({});
  const [postSettings, setPostSettings] = useState<PostSettings>({
    ...DEFAULT_POST_SETTINGS,
    ...(initialDraft.postSettings ?? {}),
  });

  // Audio state
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [audioAnalysis, setAudioAnalysis] = useState<AudioAnalysis | null>(null);
  const [audioStorySnapshot, setAudioStorySnapshot] = useState<string | null>(null);
  const [isAnalyzingAudio, setIsAnalyzingAudio] = useState(false);

  // Server-side Bengali AI Voice & Smart Story Director state
  const [aiVoiceId, setAiVoiceId] = useState<AiVoicePresetId>('auto');
  const [voicePace, setVoicePace] = useState<VoicePace>('normal');
  const [voiceEngineMode, setVoiceEngineMode] = useState<VoiceEngineMode>(
    initialDraft.voiceEngineMode === 'gemini_only' || initialDraft.voiceEngineMode === 'free_only'
      ? initialDraft.voiceEngineMode
      : 'auto'
  );
  const [showMoreVoices, setShowMoreVoices] = useState<boolean>(false);
  const storyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [aiDirections, setAiDirections] = useState<AiDirectionMap>({});
  const [aiDirectionsSnapshot, setAiDirectionsSnapshot] = useState<string | null>(null);
  const [isAnalyzingStory, setIsAnalyzingStory] = useState(false);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [voiceProgress, setVoiceProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [voiceStatusLabel, setVoiceStatusLabel] = useState<string>('');
  const voiceAbortRef = useRef<AbortController | null>(null);

  // Preview & jump state
  const [playTrigger, setPlayTrigger] = useState(0);
  const [activeLineJump, setActiveLineJump] = useState<{
    lineIndex: number;
    nonce: number;
    autoPlay?: boolean;
  } | null>(null);

  // Visual mode (browser cartoon by default vs optional custom/AI photo)
  const [visualMode, setVisualMode] = useState<'cartoon' | 'custom_photo'>('cartoon');

  // Free unlimited in-browser Bengali speech preview state
  const [isBrowserSpeaking, setIsBrowserSpeaking] = useState<boolean>(false);
  const [isAuditioning, setIsAuditioning] = useState<boolean>(false);
  const auditionAbortRef = useRef<AbortController | null>(null);
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);
  const [polishNotice, setPolishNotice] = useState<string | null>(null);
  const polishTimerRef = useRef<number | null>(null);
  const [autoEnhanceUpload, setAutoEnhanceUpload] = useState<boolean>(true);
  const [isEnhancingAudio, setIsEnhancingAudio] = useState<boolean>(false);
  const [voiceProviderLabel, setVoiceProviderLabel] = useState<string | null>(null);
  const [savedVoiceProfile, setSavedVoiceProfile] = useState<SavedVoiceProfile | null>(() =>
    getSavedVoiceProfile()
  );
  const [savedVoicesCount, setSavedVoicesCount] = useState<number>(0);
  const [askReuseVoice, setAskReuseVoice] = useState<boolean>(() => getAskReuseVoicePref());
  const [voiceReusePrompt, setVoiceReusePrompt] = useState<{
    exactMatch: SavedVoiceEntry | null;
    savedProfile: SavedVoiceProfile | null;
  } | null>(null);
  const [downloadingVoiceId, setDownloadingVoiceId] = useState<AiVoicePresetId | 'all' | null>(null);
  const [quickDlVoiceId, setQuickDlVoiceId] = useState<AiVoicePresetId>('Kore');

  // Standalone offline BGM WAV download state
  const [bgmDownloadDur, setBgmDownloadDur] = useState<number>(180);
  const [isRenderingBgm, setIsRenderingBgm] = useState<boolean>(false);

  // Mobile-safe persistent standalone download card (never revokes Blob URL after 4s)
  const [savedDownload, setSavedDownload] = useState<SavedDownload | null>(null);

  // Clean workspace navigation state
  const [activeTab, setActiveTab] = useState<'story' | 'voice' | 'style' | 'scenes'>('story');
  const [voiceSourceTab, setVoiceSourceTab] = useState<'ai' | 'upload' | 'mic'>('ai');
  const [showAllCues, setShowAllCues] = useState<boolean>(false);
  const [aiDirectionSource, setAiDirectionSource] = useState<'ai' | 'local' | null>(null);
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);
  const [quotaStatus, setQuotaStatus] = useState<TtsQuotaStatus | null>(null);
  const [quotaTick, setQuotaTick] = useState<number>(0);

  const checkApiHealth = useCallback(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    setApiAvailable(null);
    fetch('/api/health', { signal: ctrl.signal })
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          setApiAvailable(false);
          return;
        }
        const data = (await res.json()) as { ok?: boolean; quota?: TtsQuotaStatus };
        setApiAvailable(Boolean(data?.ok));
        if (data?.quota) setQuotaStatus(data.quota);
      })
      .catch(() => {
        setApiAvailable(false);
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  // Live 30s tick so reset countdown stays accurate without extra network requests
  useEffect(() => {
    if (!quotaStatus?.nextResetAtMs) return;
    const id = window.setInterval(() => setQuotaTick((t) => t + 1), 30000);
    return () => window.clearInterval(id);
  }, [quotaStatus?.nextResetAtMs]);

  const formatCountdownBn = (targetMs: number | null | undefined, fallback: string) => {
    void quotaTick;
    if (!targetMs) return fallback;
    const diff = targetMs - Date.now();
    if (diff <= 0) return 'এখনই তৈরি করতে পারবেন';
    const totalMin = Math.max(1, Math.ceil(diff / 60000));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0 && m > 0) return `${toBnDigits(h)} ঘণ্টা ${toBnDigits(m)} মিনিট পর`;
    if (h > 0) return `${toBnDigits(h)} ঘণ্টা পর`;
    return `${toBnDigits(m)} মিনিট পর`;
  };

  // Quietly detect if backend server routes (/api/tts, /api/analyze-story) are present
  useEffect(() => checkApiHealth(), [checkApiHealth]);

  // Export state
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('full');
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportElapsed, setExportElapsed] = useState(0);
  const [exportTargetDuration, setExportTargetDuration] = useState(0);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewSectionRef = useRef<HTMLElement | null>(null);
  const exportResultRef = useRef<HTMLDivElement | null>(null);
  const savedDownloadCardRef = useRef<HTMLDivElement | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const exportUrlRef = useRef<string | null>(null);
  const savedDownloadUrlRef = useRef<string | null>(null);

  audioUrlRef.current = audioUrl;
  exportUrlRef.current = exportResult?.url ?? null;
  savedDownloadUrlRef.current = savedDownload?.url ?? null;

  useEffect(() => {
    if (errorMsg) {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [errorMsg]);

  const activeTheme = THEME_MAP[themeId];
  const activeCharacter = CHARACTER_MAP[characterId];

  // Auto-save draft to localStorage
  useEffect(() => {
    try {
      const payload: SavedDraft = {
        storyText,
        aspectRatio,
        characterId,
        themeId,
        sceneOverrides,
        characterOverrides,
        postSettings,
        voiceEngineMode,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [
    storyText,
    aspectRatio,
    characterId,
    themeId,
    sceneOverrides,
    characterOverrides,
    postSettings,
    voiceEngineMode,
  ]);

  // Clean up blob URLs and audition playback strictly on unmount
  useEffect(() => {
    return () => {
      auditionAbortRef.current?.abort();
      if (auditionAudioRef.current) {
        auditionAudioRef.current.pause();
        auditionAudioRef.current = null;
      }
      if (polishTimerRef.current !== null) {
        window.clearTimeout(polishTimerRef.current);
      }
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
      if (savedDownloadUrlRef.current) URL.revokeObjectURL(savedDownloadUrlRef.current);
    };
  }, []);

  const invalidateExport = useCallback(() => {
    setExportResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  // Split lines & compute synchronized timeline with auto per-line characters
  const splitLines = useMemo(() => splitStoryIntoLines(storyText), [storyText]);

  const timelineLines = useMemo(
    () =>
      buildStoryTimeline(
        splitLines,
        audioAnalysis,
        characterId,
        sceneOverrides,
        characterOverrides,
        aiDirections,
        actionOverrides,
        coCharOverrides
      ),
    [
      splitLines,
      audioAnalysis,
      characterId,
      sceneOverrides,
      characterOverrides,
      aiDirections,
      actionOverrides,
      coCharOverrides,
    ]
  );

  // Clean up any custom uploaded photo object URLs on unmount
  useEffect(() => {
    const urlMap = customImageUrlsRef.current;
    return () => {
      Object.values(urlMap).forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
    };
  }, []);

  const handleCustomPhotoUpload = (key: string, file: File | undefined) => {
    if (!file) return;
    const prevUrl = customImageUrlsRef.current[key];
    if (prevUrl) {
      try {
        URL.revokeObjectURL(prevUrl);
      } catch {
        // ignore
      }
    }
    const url = URL.createObjectURL(file);
    customImageUrlsRef.current[key] = url;
    const img = new Image();
    img.onload = () => {
      setCustomImages((prev) => ({ ...prev, [key]: img }));
      invalidateExport();
    };
    img.onerror = () => {
      setErrorMsg('ছবিটি পড়া যায়নি। অনুগ্রহ করে JPG বা PNG ছবি বেছে নিন।');
    };
    img.src = url;
  };

  const handleRemoveCustomPhoto = (key: string) => {
    const prevUrl = customImageUrlsRef.current[key];
    if (prevUrl) {
      try {
        URL.revokeObjectURL(prevUrl);
      } catch {
        // ignore
      }
      delete customImageUrlsRef.current[key];
    }
    setCustomImages((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    invalidateExport();
  };

  const storyDuration = useMemo(() => {
    if (audioAnalysis && audioAnalysis.duration > 0) {
      return audioAnalysis.duration;
    }
    if (timelineLines.length === 0) return 0;
    return timelineLines[timelineLines.length - 1].end;
  }, [audioAnalysis, timelineLines]);

  const { totalDuration } = useMemo(
    () => getTimelineOffsets(postSettings, storyDuration),
    [postSettings, storyDuration]
  );

  const isOverMaxDuration = totalDuration > MAX_VIDEO_DURATION_SEC + 1;

  const exportSegments = useMemo(
    () => buildExportSegments(totalDuration),
    [totalDuration]
  );

  const activeSegment = useMemo(() => {
    return (
      exportSegments.find((s) => s.id === selectedSegmentId) ??
      exportSegments[0] ?? {
        id: 'full',
        label: 'পূর্ণ ভিডিও',
        start: 0,
        end: totalDuration,
      }
    );
  }, [exportSegments, selectedSegmentId, totalDuration]);

  useEffect(() => {
    if (!exportSegments.some((s) => s.id === selectedSegmentId)) {
      setSelectedSegmentId('full');
    }
  }, [exportSegments, selectedSegmentId]);

  const updatePostSettings = (patch: Partial<PostSettings>) => {
    setPostSettings((prev) => ({ ...prev, ...patch }));
    invalidateExport();
  };

  // Leave live typing untouched so Bengali IME keyboards (Avro/Ridmik/Gboard) never glitch mid-conjunct!
  const handleStoryChange = (value: string) => {
    setStoryText(value);
    invalidateExport();
    setErrorMsg(null);
  };

  // On paste, fix broken/decomposed Bengali matras (PDF/Facebook/Word) while keeping ZWJ/ZWNJ & pure Bengali 100% intact
  const handleStoryPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text/plain');
    if (!pasted) return;
    const normalized = normalizePureBengali(pasted);
    if (normalized === pasted) return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? storyText.length;
    const end = el.selectionEnd ?? storyText.length;
    const next = storyText.slice(0, start) + normalized + storyText.slice(end);
    handleStoryChange(next);
    window.requestAnimationFrame(() => {
      try {
        const caret = start + normalized.length;
        el.selectionStart = caret;
        el.selectionEnd = caret;
      } catch {
        // ignore selection errors
      }
    });
  };

  const handleLoadSample = () => {
    setStoryText(SAMPLE_STORY);
    setSceneOverrides({});
    setCharacterOverrides({});
    setAiDirections({});
    setAiDirectionsSnapshot(null);
    invalidateExport();
    setErrorMsg(null);
  };

  const handleClearStory = () => {
    setStoryText('');
    setSceneOverrides({});
    setCharacterOverrides({});
    setAiDirections({});
    setAiDirectionsSnapshot(null);
    setPolishNotice(null);
    invalidateExport();
    setErrorMsg(null);
  };

  const handlePolishStory = () => {
    if (!storyText.trim()) return;
    const cleaned = polishBengaliScript(storyText);
    const changed = cleaned !== storyText;
    handleStoryChange(cleaned);
    setPolishNotice(
      changed
        ? 'ভাঙা কার-চিহ্ন, অতিরিক্ত ফাঁকা জায়গা ও ডবল যতিচিহ্ন পরিষ্কার করা হয়েছে'
        : 'গল্পটি আগে থেকেই পিওর বাংলায় পরিষ্কার আছে'
    );
    if (polishTimerRef.current !== null) window.clearTimeout(polishTimerRef.current);
    polishTimerRef.current = window.setTimeout(() => setPolishNotice(null), 3200);
  };

  const stopAuditionPlayback = useCallback(() => {
    auditionAbortRef.current?.abort();
    auditionAbortRef.current = null;
    if (auditionAudioRef.current) {
      auditionAudioRef.current.pause();
      auditionAudioRef.current.currentTime = 0;
      auditionAudioRef.current = null;
    }
    setIsAuditioning(false);
  }, []);

  const handleAuditionVoice = async () => {
    if (isAuditioning) {
      stopAuditionPlayback();
      return;
    }
    stopBrowserSpeech();
    setIsBrowserSpeaking(false);
    setErrorMsg(null);
    if (apiAvailable === false) {
      setErrorMsg(
        'এই লিংকে ব্যাকএন্ড সার্ভার চালু নেই, তাই কণ্ঠের নমুনা শোনা যাচ্ছে না। নিচের "ফ্রি শুনে দেখুন" ব্যবহার করুন।'
      );
      return;
    }
    const ctrl = new AbortController();
    auditionAbortRef.current = ctrl;
    setIsAuditioning(true);
    try {
      const { url } = await auditionVoiceSample(
        aiVoiceId,
        voicePace,
        ctrl.signal,
        voiceEngineMode
      );
      if (ctrl.signal.aborted) return;
      const audio = new Audio(url);
      auditionAudioRef.current = audio;
      audio.onended = () => {
        auditionAudioRef.current = null;
        auditionAbortRef.current = null;
        setIsAuditioning(false);
      };
      audio.onerror = () => {
        auditionAudioRef.current = null;
        auditionAbortRef.current = null;
        setIsAuditioning(false);
        setErrorMsg('কণ্ঠের নমুনা চালানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      };
      await audio.play();
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setIsAuditioning(false);
      auditionAbortRef.current = null;
      const msg =
        err instanceof Error ? err.message : 'কণ্ঠের নমুনা তৈরি করা যায়নি। আবার চেষ্টা করুন।';
      if (msg !== 'ভয়েস তৈরি বাতিল করা হয়েছে।') {
        setErrorMsg(msg);
      }
    }
  };

  const loadAudioBlob = async (
    blob: Blob,
    displayName: string,
    chunkAnchors?: ChunkAnchor[],
    storySnapshot?: string
  ) => {
    setErrorMsg(null);
    setIsAnalyzingAudio(true);
    try {
      const { buffer, analysis } = await analyzeAudioFile(blob, chunkAnchors);
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      const nextUrl = URL.createObjectURL(blob);
      setAudioUrl(nextUrl);
      setAudioBlob(blob);
      setAudioBuffer(buffer);
      setAudioAnalysis(analysis);
      setAudioFileName(displayName);
      setAudioStorySnapshot(storySnapshot ?? storyText.trim());
      invalidateExport();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'অডিও ফাইলটি লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে সঠিক MP3 ফাইল দিন।'
      );
    } finally {
      setIsAnalyzingAudio(false);
    }
  };

  const loadExternalVoiceBlob = async (
    blob: Blob,
    displayName: string,
    shouldEnhance: boolean
  ) => {
    setErrorMsg(null);
    if (shouldEnhance) {
      setIsEnhancingAudio(true);
      try {
        const enhanced = await enhanceAudioBlobToStudioWav(blob, {
          tonePreset: postSettings.voiceTonePreset ?? 'natural',
          bassBoost: postSettings.voiceBassBoost ?? 0,
          clarityBoost: postSettings.voiceClarityBoost ?? 0,
        });
        const cleanName = displayName.replace(/\.[^.]+$/, '') + ' (স্টুডিও).wav';
        setVoiceProviderLabel('স্টুডিও ক্লিয়ারিটি চালু');
        await loadAudioBlob(enhanced, cleanName);
      } catch {
        // Fallback gracefully to original audio if browser cannot re-encode
        await loadAudioBlob(blob, displayName);
      } finally {
        setIsEnhancingAudio(false);
      }
      return;
    }
    setVoiceProviderLabel(null);
    await loadAudioBlob(blob, displayName);
  };

  const handleEnhanceLoadedAudio = async () => {
    if (!audioBlob || isEnhancingAudio || isAnalyzingAudio) return;
    setErrorMsg(null);
    setIsEnhancingAudio(true);
    try {
      const enhanced = await enhanceAudioBlobToStudioWav(audioBlob, {
        tonePreset: postSettings.voiceTonePreset ?? 'natural',
        bassBoost: postSettings.voiceBassBoost ?? 0,
        clarityBoost: postSettings.voiceClarityBoost ?? 0,
      });
      const baseName = (audioFileName || 'voice').replace(/\s*\(স্টুডিও\)\.wav$/i, '').replace(/\.[^.]+$/, '');
      setVoiceProviderLabel('স্টুডিও ক্লিয়ারিটি চালু');
      await loadAudioBlob(
        enhanced,
        `${baseName} (স্টুডিও).wav`,
        undefined,
        audioStorySnapshot ?? storyText.trim()
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'অডিও পরিষ্কার করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsEnhancingAudio(false);
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadExternalVoiceBlob(file, file.name, autoEnhanceUpload);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveAudio = () => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    setAudioUrl(null);
    setAudioBlob(null);
    setAudioBuffer(null);
    setAudioAnalysis(null);
    setAudioFileName(null);
    setAudioStorySnapshot(null);
    setVoiceProviderLabel(null);
    invalidateExport();
    setErrorMsg(null);
  };

  const handleAnalyzeStory = async (): Promise<AiDirectionMap | null> => {
    if (splitLines.length === 0) {
      setErrorMsg('দৃশ্য, চরিত্র ও আবেগ সাজানোর আগে একটি বাংলা গল্প লিখুন।');
      return null;
    }
    const snapshot = storyText.trim();
    setErrorMsg(null);
    setIsAnalyzingStory(true);
    try {
      const { directions, hookText, quiz, source } = await analyzeStoryWithAI(
        splitLines,
        undefined,
        postSettings.explainerMode
      );
      const nextMap = mapDirectionsByKey(splitLines, directions);
      // Clear stale manual overrides so EVERY fresh AI scene/character/action applies immediately!
      setSceneOverrides({});
      setCharacterOverrides({});
      setActionOverrides({});
      setCoCharOverrides({});
      setAiDirections(nextMap);
      setAiDirectionsSnapshot(snapshot);
      setAiDirectionSource(source);
      const nextPatch: Partial<PostSettings> = {};
      if (hookText) {
        nextPatch.hookText = hookText;
      }
      if (quiz?.question) {
        nextPatch.quiz = quiz;
        nextPatch.showQuiz = true;
      }
      if (Object.keys(nextPatch).length > 0) {
        updatePostSettings(nextPatch);
      }
      invalidateExport();
      // Jump straight to Scene 1 (past the intro card) and auto-play so AI changes appear instantly!
      window.setTimeout(() => {
        setActiveLineJump({ lineIndex: 0, nonce: Date.now(), autoPlay: true });
        previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 80);
      return nextMap;
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'গল্প বিশ্লেষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
      return null;
    } finally {
      setIsAnalyzingStory(false);
    }
  };

  useEffect(() => {
    let active = true;
    listSavedVoices().then((rows) => {
      if (active) setSavedVoicesCount(rows.length);
    });
    return () => {
      active = false;
    };
  }, []);

  const executeGenerateAiVoice = async (override?: {
    voiceId?: AiVoicePresetId;
    voicePace?: VoicePace;
    engineMode?: VoiceEngineMode;
  }) => {
    if (splitLines.length === 0) {
      setErrorMsg('অটো ভয়েস তৈরি করার আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
    const targetVoiceId = override?.voiceId ?? aiVoiceId;
    const targetPace = override?.voicePace ?? voicePace;
    const targetEngineMode = override?.engineMode ?? voiceEngineMode;
    const targetPreset = AI_VOICE_PRESETS.find((p) => p.id === targetVoiceId) ?? AI_VOICE_PRESETS[0];
    const snapshot = storyText.trim();
    setErrorMsg(null);
    setIsGeneratingVoice(true);
    setVoiceProgress({ done: 0, total: 1 });
    const controller = new AbortController();
    voiceAbortRef.current = controller;

    try {
      let activeDirections = aiDirections;
      const needsAnalysis =
        aiDirectionsSnapshot !== snapshot || Object.keys(activeDirections).length === 0;

      if (needsAnalysis) {
        setVoiceStatusLabel('গল্প বুঝে চরিত্র, দৃশ্য, আবেগ ও হুক নির্ধারণ হচ্ছে...');
        try {
          const { directions, hookText, quiz } = await analyzeStoryWithAI(
            splitLines,
            controller.signal,
            postSettings.explainerMode
          );
          activeDirections = mapDirectionsByKey(splitLines, directions);
          setAiDirections(activeDirections);
          setAiDirectionsSnapshot(snapshot);
          const nextPatch: Partial<PostSettings> = {};
          if (hookText && !postSettings.hookText.trim()) {
            nextPatch.hookText = hookText;
          }
          if (quiz?.question && !postSettings.quiz?.question?.trim()) {
            nextPatch.quiz = quiz;
            nextPatch.showQuiz = true;
          }
          if (Object.keys(nextPatch).length > 0) {
            updatePostSettings(nextPatch);
          }
        } catch (analyzeErr) {
          if (controller.signal.aborted) {
            throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
          }
          // Non-fatal fallback: continue with local Bengali emotion detection
          console.warn('Story analysis fallback to local emotion detector:', analyzeErr);
        }
      }

      const lineKeys = computeLineKeys(splitLines);
      const lineMeta = splitLines.map((lineText, idx) => {
        const parsed = parseScriptLine(lineText);
        const dir = activeDirections[lineKeys[idx]];
        const local = detectEmotionLocal(parsed.spokenText);
        return {
          speaker: parsed.speaker ?? dir?.speaker ?? ('narrator' as SpeakerId),
          emotion: parsed.emotion ?? dir?.emotion ?? local.emotion,
          style: [parsed.styleHint, dir?.style || local.style].filter(Boolean).join('. '),
        };
      });

      setVoiceStatusLabel('');
      const studioOptions = {
        tonePreset: postSettings.voiceTonePreset ?? 'natural',
        bassBoost: postSettings.voiceBassBoost ?? 0,
        clarityBoost: postSettings.voiceClarityBoost ?? 0,
      };
      const { blob, voiceLabel, chunkAnchors, voiceProvider } = await generateStoryAiVoice({
        lines: splitLines,
        lineMeta,
        voiceId: targetVoiceId,
        voicePace: targetPace,
        engineMode: targetEngineMode,
        studioOptions,
        signal: controller.signal,
        onProgress: (done, total) => setVoiceProgress({ done, total }),
        onQuotaUpdate: (q) => setQuotaStatus(q),
      });
      setVoiceProviderLabel(
        voiceProvider === 'gemini'
          ? 'Gemini AI আবেগঘন কণ্ঠ'
          : voiceProvider === 'neural_free'
          ? targetEngineMode === 'free_only'
            ? 'ফ্রি সার্ভার Neural বাংলা কণ্ঠ (ক্রেডিট বাঁচানো)'
            : 'ফ্রি Neural বাংলা কণ্ঠ (অটো ব্যাকআপ)'
          : 'ফ্রি বাংলা ব্যাকআপ কণ্ঠ (সীমাহীন)'
      );
      await loadAudioBlob(blob, voiceLabel, chunkAnchors, snapshot);

      // Permanently remember this voice profile & full story audio locally (100% free!)
      const nextProfile: SavedVoiceProfile = {
        voiceId: targetVoiceId,
        voiceLabel: targetPreset.label,
        voicePace: targetPace,
        tonePreset: studioOptions.tonePreset,
        bassBoost: studioOptions.bassBoost,
        clarityBoost: studioOptions.clarityBoost,
        provider: voiceProvider,
        savedAt: Date.now(),
      };
      saveVoiceProfile(nextProfile);
      setSavedVoiceProfile(nextProfile);
      await saveStoryVoiceEntry({
        storyText: snapshot,
        voiceId: targetVoiceId,
        voiceLabel: targetPreset.label,
        voicePace: targetPace,
        tonePreset: studioOptions.tonePreset,
        bassBoost: studioOptions.bassBoost,
        clarityBoost: studioOptions.clarityBoost,
        voiceProvider,
        chunkAnchors,
        blob,
      });
      const updatedRows = await listSavedVoices();
      setSavedVoicesCount(updatedRows.length);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'বাংলা AI ভয়েস তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
      if (msg !== 'ভয়েস তৈরি বাতিল করা হয়েছে।') {
        setErrorMsg(msg);
      }
    } finally {
      setIsGeneratingVoice(false);
      setVoiceStatusLabel('');
      voiceAbortRef.current = null;
    }
  };

  const handleGenerateAiVoice = async () => {
    if (splitLines.length === 0) {
      setErrorMsg('অটো ভয়েস তৈরি করার আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
    if (askReuseVoice) {
      const exactMatch = await findMatchingSavedVoice(storyText.trim());
      const savedProfile = getSavedVoiceProfile();
      const shouldOfferProfile =
        Boolean(savedProfile) &&
        (voiceEngineMode !== 'free_only' || savedProfile?.voiceId !== aiVoiceId);
      if (exactMatch || shouldOfferProfile) {
        setVoiceReusePrompt({ exactMatch, savedProfile });
        return;
      }
    }
    await executeGenerateAiVoice();
  };

  const handleUseSavedExactVoice = async () => {
    const exact = voiceReusePrompt?.exactMatch;
    setVoiceReusePrompt(null);
    if (!exact) return;
    setVoiceProviderLabel(`সংরক্ষিত ভয়েস (০ খরচ): ${exact.voiceLabel}`);
    await loadAudioBlob(
      exact.blob,
      `সংরক্ষিত-${exact.voiceLabel}.wav`,
      exact.chunkAnchors,
      storyText.trim()
    );
  };

  const handleUseSavedProfileFree = async () => {
    const prof = voiceReusePrompt?.savedProfile;
    setVoiceReusePrompt(null);
    if (!prof) {
      await executeGenerateAiVoice();
      return;
    }
    setAiVoiceId(prof.voiceId);
    setVoicePace(prof.voicePace);
    await executeGenerateAiVoice({
      voiceId: prof.voiceId,
      voicePace: prof.voicePace,
      engineMode: 'free_only',
    });
  };

  const handleDeclineReuseGenerateNormal = async () => {
    setVoiceReusePrompt(null);
    await executeGenerateAiVoice();
  };

  const handleClearSavedVoices = async () => {
    await clearVoiceMemory();
    setSavedVoiceProfile(null);
    setSavedVoicesCount(0);
  };

  const handleToggleAskReuse = (checked: boolean) => {
    setAskReuseVoice(checked);
    setAskReuseVoicePref(checked);
  };

  const handleCancelAiVoice = () => {
    voiceAbortRef.current?.abort();
  };

  const buildLocalLineMeta = (directionsMap: AiDirectionMap) => {
    const lineKeys = computeLineKeys(splitLines);
    return splitLines.map((lineText, idx) => {
      const parsed = parseScriptLine(lineText);
      const dir = directionsMap[lineKeys[idx]];
      const local = detectEmotionLocal(parsed.spokenText);
      return {
        speaker: parsed.speaker ?? dir?.speaker ?? ('narrator' as SpeakerId),
        emotion: parsed.emotion ?? dir?.emotion ?? local.emotion,
        style: [parsed.styleHint, dir?.style || local.style].filter(Boolean).join('. '),
      };
    });
  };

  const handleDownloadVoiceOnly = async (targetVoiceId: AiVoicePresetId) => {
    if (splitLines.length === 0) {
      setErrorMsg('ভয়েস ডাউনলোড করার আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
    if (isGeneratingVoice || isExporting) return;
    const preset = AI_VOICE_PRESETS.find((p) => p.id === targetVoiceId) ?? AI_VOICE_PRESETS[0];
    setErrorMsg(null);
    setDownloadingVoiceId(targetVoiceId);
    setIsGeneratingVoice(true);
    setVoiceProgress({ done: 0, total: 1 });
    setVoiceStatusLabel(`${preset.label} কণ্ঠে ভয়েস তৈরি হচ্ছে...`);
    const controller = new AbortController();
    voiceAbortRef.current = controller;

    try {
      const lineMeta = buildLocalLineMeta(aiDirections);
      const studioOptions = {
        tonePreset: postSettings.voiceTonePreset ?? 'natural',
        bassBoost: postSettings.voiceBassBoost ?? 0,
        clarityBoost: postSettings.voiceClarityBoost ?? 0,
      };
      const { blob, voiceProvider } = await generateStoryAiVoice({
        lines: splitLines,
        lineMeta,
        voiceId: targetVoiceId,
        voicePace,
        engineMode: voiceEngineMode,
        studioOptions,
        signal: controller.signal,
        onProgress: (done, total) => setVoiceProgress({ done, total }),
        onQuotaUpdate: (q) => setQuotaStatus(q),
      });
      const slug = VOICE_ASCII_SLUGS[targetVoiceId] ?? 'voice';
      const providerTag =
        voiceProvider === 'gemini'
          ? 'Gemini AI কণ্ঠ'
          : voiceProvider === 'neural_free'
          ? 'ফ্রি Neural বাংলা কণ্ঠ'
          : 'ফ্রি বাংলা কণ্ঠ';
      triggerBlobDownload(blob, `golpo-free-voice-${slug}.wav`, {
        label: `${preset.label} · ${providerTag} (WAV)`,
        isAudio: true,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ভয়েস ডাউনলোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
      if (msg !== 'ভয়েস তৈরি বাতিল করা হয়েছে।') {
        setErrorMsg(msg);
      }
    } finally {
      setIsGeneratingVoice(false);
      setDownloadingVoiceId(null);
      setVoiceStatusLabel('');
      voiceAbortRef.current = null;
    }
  };

  const handleDownloadAllVoicesZip = async () => {
    if (splitLines.length === 0) {
      setErrorMsg('সব কণ্ঠে ডাউনলোডের আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
    if (isGeneratingVoice || isExporting) return;
    setErrorMsg(null);
    setDownloadingVoiceId('all');
    setIsGeneratingVoice(true);
    const totalVoices = AI_VOICE_PRESETS.length;
    setVoiceProgress({ done: 0, total: totalVoices });
    const controller = new AbortController();
    voiceAbortRef.current = controller;

    try {
      const lineMeta = buildLocalLineMeta(aiDirections);
      const zipEntries: Array<{ name: string; blob: Blob }> = [];
      for (let i = 0; i < totalVoices; i++) {
        if (controller.signal.aborted) {
          throw new Error('ভয়েস তৈরি বাতিল করা হয়েছে।');
        }
        const preset = AI_VOICE_PRESETS[i];
        setVoiceStatusLabel(
          `সব কণ্ঠ তৈরি হচ্ছে (${toBnDigits(i + 1)}/${toBnDigits(totalVoices)}): ${preset.label}...`
        );
        const { blob } = await generateStoryAiVoice({
          lines: splitLines,
          lineMeta,
          voiceId: preset.id,
          voicePace,
          engineMode: voiceEngineMode,
          studioOptions: {
            tonePreset: postSettings.voiceTonePreset ?? 'natural',
            bassBoost: postSettings.voiceBassBoost ?? 0,
            clarityBoost: postSettings.voiceClarityBoost ?? 0,
          },
          signal: controller.signal,
          onProgress: () => {},
          onQuotaUpdate: (q) => setQuotaStatus(q),
        });
        const idxLabel = String(i + 1).padStart(2, '0');
        const slug = VOICE_ASCII_SLUGS[preset.id] ?? `voice-${idxLabel}`;
        zipEntries.push({
          name: `${idxLabel}-${slug}.wav`,
          blob,
        });
        setVoiceProgress({ done: i + 1, total: totalVoices });
      }
      setVoiceStatusLabel('সব ভয়েস ZIP ফাইল তৈরি হচ্ছে...');
      const zipBlob = await createZipBlob(zipEntries);
      triggerBlobDownload(zipBlob, `golpo-all-${totalVoices}-voices.zip`, {
        label: `সব ${toBnDigits(totalVoices)}টি বাংলা কণ্ঠ একসাথে (ZIP)`,
        isAudio: false,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'সব ভয়েস একসাথে তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
      if (msg !== 'ভয়েস তৈরি বাতিল করা হয়েছে।') {
        setErrorMsg(msg);
      }
    } finally {
      setIsGeneratingVoice(false);
      setDownloadingVoiceId(null);
      setVoiceStatusLabel('');
      voiceAbortRef.current = null;
    }
  };

  const handleSceneOverride = (overrideKey: string, lineId: number, sceneId: SceneId) => {
    setSceneOverrides((prev) => ({ ...prev, [overrideKey]: sceneId }));
    invalidateExport();
    setActiveLineJump({ lineIndex: lineId, nonce: Date.now() });
  };

  const handleLineCharacterOverride = (
    overrideKey: string,
    lineId: number,
    nextCharId: CharacterId
  ) => {
    setCharacterOverrides((prev) => ({ ...prev, [overrideKey]: nextCharId }));
    invalidateExport();
    setActiveLineJump({ lineIndex: lineId, nonce: Date.now() });
  };

  const handleAspectRatioChange = (next: AspectRatio) => {
    if (next !== aspectRatio) {
      setAspectRatio(next);
      invalidateExport();
    }
  };

  const handleCharacterChange = (next: CharacterId) => {
    if (next !== characterId) {
      setCharacterId(next);
      invalidateExport();
    }
  };

  const handleThemeChange = (next: ThemeId) => {
    if (next !== themeId) {
      setThemeId(next);
      invalidateExport();
    }
  };

  const handlePreviewClick = useCallback(() => {
    if (timelineLines.length === 0) {
      setErrorMsg('প্রিভিউ দেখার আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
    setErrorMsg(null);
    setPlayTrigger((n) => n + 1);
    previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [timelineLines.length]);

  const handleExportClick = async () => {
    if (timelineLines.length === 0) {
      setErrorMsg('ভিডিও তৈরি করার আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
    if (isOverMaxDuration && activeSegment.id === 'full') {
      setErrorMsg(
        `মোট ভিডিওর দৈর্ঘ্য ${formatBnTime(totalDuration)} — সর্বোচ্চ ২০ মিনিট পর্যন্ত বানানো যায়। গল্পটি ছোট করুন অথবা নিচ থেকে পর্ব আকারে তৈরি করুন।`
      );
      return;
    }

    setErrorMsg(null);
    invalidateExport();

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const segDur = Math.max(0.5, activeSegment.end - activeSegment.start);
    setIsExporting(true);
    setExportProgress(0);
    setExportElapsed(0);
    setExportTargetDuration(segDur);

    try {
      const result = await exportStoryVideo({
        aspectRatio,
        lines: timelineLines,
        storyDuration,
        theme: activeTheme,
        defaultCharacter: activeCharacter,
        postSettings,
        audioBuffer,
        speechEnvelope: audioAnalysis?.envelope,
        customImages,
        segmentStart: activeSegment.start,
        segmentEnd: activeSegment.end,
        segmentLabel: activeSegment.id === 'full' ? undefined : activeSegment.label,
        onProgress: (p, currentTime) => {
          setExportProgress(p);
          setExportElapsed(currentTime);
        },
        signal: controller.signal,
      });
      setExportResult(result);
      setTimeout(() => {
        exportResultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ভিডিও তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
      if (msg !== 'ভিডিও তৈরি বাতিল করা হয়েছে।') {
        setErrorMsg(msg);
      }
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
  };

  const handleThumbnailDownload = async () => {
    if (timelineLines.length === 0) {
      setErrorMsg('থাম্বনেইল বানানোর আগে একটি বাংলা গল্প লিখুন।');
      return;
    }
    setErrorMsg(null);
    await downloadThumbnailPng({
      aspectRatio,
      title: postSettings.title,
      hookText: postSettings.hookText,
      isExplainer: postSettings.explainerMode,
      lines: timelineLines,
      theme: activeTheme,
      character: activeCharacter,
      channelName: postSettings.channelName,
    });
  };

  const handleSrtDownload = () => {
    if (timelineLines.length === 0) {
      setErrorMsg('সাবটাইটেল ডাউনলোডের আগে একটি বাংলা গল্প লিখুন।');
      return;
    }
    setErrorMsg(null);
    downloadSrtFile(timelineLines, storyDuration, postSettings);
  };

  const handleDismissSavedDownload = () => {
    setSavedDownload((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const handleShareFile = async (
    blob: Blob,
    fileName: string,
    title: string,
    mimeType: string
  ) => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      setErrorMsg('এই ব্রাউজারে সরাসরি শেয়ার অপশন নেই — উপরের "ফোনে ডাউনলোড করুন" বাটন ব্যবহার করুন।');
      return;
    }
    try {
      const file = new File([blob], fileName, { type: mimeType || 'application/octet-stream' });
      await navigator.share({
        title,
        files: [file],
      });
    } catch (err) {
      // Ignore user cancellation
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg('সরাসরি শেয়ার করা যায়নি — উপরের "ফোনে ডাউনলোড করুন" বা প্লেয়ারের (⋮) থেকে Download দিন।');
    }
  };

  const triggerBlobDownload = (
    blob: Blob,
    fileName: string,
    options?: { label?: string; isAudio?: boolean }
  ) => {
    const url = URL.createObjectURL(blob);
    const mimeType = blob.type || (options?.isAudio ? 'audio/wav' : 'application/octet-stream');
    // Keep Blob URL alive until replaced or unmounted so slow mobile downloads never fail
    setSavedDownload((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return {
        url,
        blob,
        fileName,
        label: options?.label ?? fileName,
        mimeType,
        isAudio: Boolean(options?.isAudio),
        sizeBytes: blob.size,
      };
    });
    // Still attempt instant download for desktop / permissive mobile browsers (do NOT revoke early)
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // Fallback card stays visible for direct user tap / share
    }
    window.setTimeout(() => {
      savedDownloadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };

  const resolveDownloadBgmMood = (): ResolvedBgmMood =>
    postSettings.bgmMood === 'auto' ? 'peaceful' : postSettings.bgmMood;

  const handleDownloadBgm = (requestedSec: number) => {
    if (isRenderingBgm) return;
    setErrorMsg(null);
    setIsRenderingBgm(true);
    const targetSec =
      requestedSec > 0 ? requestedSec : Math.max(10, Math.round(totalDuration || 60));
    const mood = resolveDownloadBgmMood();
    const vol = Math.max(0.45, postSettings.bgmVolume);
    // Defer synthesis briefly so the spinner paints smoothly before heavy loop math
    window.setTimeout(() => {
      try {
        const blob = renderBgmWavBlob(mood, targetSec, vol);
        const minsLabel = Math.max(1, Math.round(targetSec / 60));
        triggerBlobDownload(blob, `golpo-bgm-${mood}-${minsLabel}min.wav`, {
          label: `ব্যাকগ্রাউন্ড মিউজিক · ${toBnDigits(minsLabel)} মিনিট (WAV)`,
          isAudio: true,
        });
      } catch {
        setErrorMsg('মিউজিক তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      } finally {
        setIsRenderingBgm(false);
      }
    }, 30);
  };

  const handleDownloadVoiceWithBgm = () => {
    if (!audioBuffer || isRenderingBgm) return;
    setErrorMsg(null);
    setIsRenderingBgm(true);
    const mood = resolveDownloadBgmMood();
    window.setTimeout(() => {
      try {
        const blob = mixVoiceAndBgmWavBlob(
          audioBuffer,
          mood,
          postSettings.bgmVolume,
          audioAnalysis?.envelope
        );
        triggerBlobDownload(blob, `golpo-voice-plus-bgm-${mood}.wav`, {
          label: 'ভয়েস + ব্যাকগ্রাউন্ড মিউজিক (WAV)',
          isAudio: true,
        });
      } catch {
        setErrorMsg('ভয়েস ও মিউজিক মিশিয়ে ডাউনলোড করতে সমস্যা হয়েছে।');
      } finally {
        setIsRenderingBgm(false);
      }
    }, 30);
  };

  const downloadFileName = `golpo-video-${
    aspectRatio === '16:9' ? 'landscape' : 'shorts'
  }${activeSegment.id !== 'full' ? `-${activeSegment.id}` : ''}.${
    exportResult?.extension ?? 'mp4'
  }`;

  const canShareVideo = useMemo(() => {
    if (!exportResult || typeof navigator === 'undefined' || !navigator.share) return false;
    try {
      const testFile = new File([exportResult.blob], downloadFileName, {
        type: exportResult.mimeType || 'video/mp4',
      });
      return !navigator.canShare || navigator.canShare({ files: [testFile] });
    } catch {
      return false;
    }
  }, [exportResult, downloadFileName]);

  const handleShareVideo = async () => {
    if (!exportResult || !navigator.share) return;
    try {
      const file = new File([exportResult.blob], downloadFileName, {
        type: exportResult.mimeType || 'video/mp4',
      });
      await navigator.share({
        title: postSettings.title || 'গল্প থেকে ভিডিও',
        files: [file],
      });
    } catch {
      // Cancelled by user
    }
  };

  const navTabs: Array<{ id: 'story' | 'voice' | 'style' | 'scenes'; label: string }> = [
    { id: 'story', label: 'গল্প' },
    { id: 'voice', label: 'কণ্ঠস্বর' },
    { id: 'style', label: 'সাজসজ্জা' },
    { id: 'scenes', label: 'দৃশ্য তালিকা' },
  ];

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('story');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            গল্প থেকে ভিডিও
          </a>

          <nav className="hidden items-center gap-7 md:flex" aria-label="মূল মেনু">
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex h-14 items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {isActive && (
                    <span
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-t"
                      style={{ backgroundColor: activeTheme.uiPrimary }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleExportClick}
            disabled={timelineLines.length === 0 || isExporting}
            className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 active:scale-[0.99] disabled:opacity-45 sm:text-sm whitespace-nowrap shrink-0"
          >
            <Film className="h-4 w-4 shrink-0" />
            <span>ভিডিও তৈরি করুন</span>
          </button>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1360px] px-4 pb-16 pt-5 sm:px-6 sm:pt-6">
        {/* Quiet Workspace Header Row */}
        <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h1
            className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            style={{ textWrap: 'balance' }}
          >
            {postSettings.title.trim() || 'নতুন বাংলা গল্প ভিডিও'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums sm:text-[13px]">
            <span>{toBnDigits(timelineLines.length)}টি দৃশ্য</span>
            <span aria-hidden="true">·</span>
            <span className={isOverMaxDuration ? 'font-semibold text-rose-600' : ''}>
              {formatBnTime(totalDuration)} / ২০:০০
            </span>
            <span aria-hidden="true">·</span>
            <span>{audioFileName ? 'অডিও যুক্ত' : 'অডিও বাকি'}</span>
            <span aria-hidden="true">·</span>
            <span>{aspectRatio === '16:9' ? '১৬:৯ YouTube' : '৯:১৬ Reels'}</span>
          </div>
        </div>

        {/* Clean Error Banner */}
        {errorMsg && (
          <div
            ref={errorBannerRef}
            role="alert"
            className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="বার্তা বন্ধ করুন"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-rose-700 hover:bg-rose-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Global Mobile-Safe Ready Download Bar (visible from ANY tab!) */}
        {savedDownload && (
          <div
            ref={savedDownloadCardRef}
            className="mb-5 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>ফোনে সেভ করার জন্য প্রস্তুত</span>
                </p>
                <p className="mt-0.5 truncate text-xs text-emerald-800 tabular-nums">
                  {savedDownload.label} · {formatFileSizeBn(savedDownload.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismissSavedDownload}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-emerald-800 hover:bg-emerald-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {savedDownload.isAudio && (
              <audio
                controls
                preload="metadata"
                src={savedDownload.url}
                className="h-10 w-full rounded-lg"
              />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={savedDownload.url}
                download={savedDownload.fileName}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 active:scale-[0.99] sm:text-sm"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>ফোনে ডাউনলোড করুন</span>
              </a>
              {isWebShareFilesSupported(
                savedDownload.fileName,
                savedDownload.mimeType,
                savedDownload.blob
              ) && (
                <button
                  type="button"
                  onClick={() =>
                    handleShareFile(
                      savedDownload.blob,
                      savedDownload.fileName,
                      savedDownload.label,
                      savedDownload.mimeType
                    )
                  }
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-4 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-50 active:scale-[0.99] sm:text-sm"
                >
                  <Share2 className="h-4 w-4 shrink-0" />
                  <span>শেয়ার / ফোনে সেভ</span>
                </button>
              )}
              <span className="text-[11px] text-emerald-900">
                ডাউনলোড না হলে শেয়ার / ফোনে সেভ অথবা প্লেয়ারের (⋮) থেকে Download দিন।
              </span>
            </div>
          </div>
        )}

        {/* Hidden Audio File Input (always available across tabs) */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg"
          onChange={handleAudioUpload}
          className="hidden"
          id="audio-upload-input"
        />

        {/* Balanced 2-Column Creator Studio */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Clean Tabbed Workspace Panel */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-6">
            {/* Segmented Step Bar */}
            <div
              role="tablist"
              aria-label="স্টুডিও ধাপ"
              className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-2.5 py-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'story'}
                onClick={() => setActiveTab('story')}
                className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-[13px] ${
                  activeTab === 'story'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>গল্প</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'voice'}
                onClick={() => setActiveTab('voice')}
                className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-[13px] ${
                  activeTab === 'voice'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5 shrink-0" />
                <span>কণ্ঠস্বর</span>
                {audioFileName && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'style'}
                onClick={() => setActiveTab('style')}
                className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-[13px] ${
                  activeTab === 'style'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <Palette className="h-3.5 w-3.5 shrink-0" />
                <span>সাজসজ্জা</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'scenes'}
                onClick={() => setActiveTab('scenes')}
                className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums sm:text-[13px] ${
                  activeTab === 'scenes'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span>দৃশ্য ({toBnDigits(timelineLines.length)})</span>
              </button>
            </div>

            {/* ============ TAB 1: STORY SCRIPT ============ */}
            {activeTab === 'story' && (
              <div id="story-editor" className="flex flex-col gap-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="story-script-textarea"
                    className="text-sm font-semibold text-slate-900"
                  >
                    গল্পের স্ক্রিপ্ট
                  </label>
                  <div className="flex items-center gap-3 text-xs font-medium">
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="text-slate-600 underline-offset-4 transition-colors hover:text-slate-900 hover:underline whitespace-nowrap"
                    >
                      নমুনা গল্প
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStoryText(SAMPLE_DVM_STORY);
                        setCharacterId('vet');
                        updatePostSettings({
                          explainerMode: true,
                          title: 'ভ্যাকসিন কীভাবে কাজ করে?',
                          hookText: 'জানেন কি ভ্যাকসিন শরীরে কীভাবে লড়ে?',
                          subtitleStyle: 'viral_pop',
                        });
                        setSceneOverrides({});
                        setCharacterOverrides({});
                        setAiDirections({});
                        setAiDirectionsSnapshot(null);
                        setErrorMsg(null);
                      }}
                      className="text-slate-600 underline-offset-4 transition-colors hover:text-slate-900 hover:underline whitespace-nowrap"
                    >
                      বিজ্ঞান নমুনা
                    </button>
                    {storyText && (
                      <button
                        type="button"
                        onClick={handlePolishStory}
                        title="মূল বাংলা শব্দ ও যুক্তাক্ষর অক্ষুণ্ণ রেখে অতিরিক্ত ফাঁকা জায়গা, ভাঙা কার-চিহ্ন ও ডবল যতিচিহ্ন ঠিক করুন"
                        className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>গল্প পরিষ্কার</span>
                      </button>
                    )}
                    {storyText && (
                      <button
                        type="button"
                        onClick={handleClearStory}
                        className="flex items-center gap-1 text-slate-400 transition-colors hover:text-rose-600 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>মুছুন</span>
                      </button>
                    )}
                  </div>
                </div>
                {polishNotice && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{polishNotice}</span>
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  <textarea
                    id="story-script-textarea"
                    ref={storyTextareaRef}
                    lang="bn"
                    spellCheck={false}
                    value={storyText}
                    onChange={(e) => handleStoryChange(e.target.value)}
                    onPaste={handleStoryPaste}
                    rows={8}
                    placeholder="আপনার বাংলা গল্প লিখুন বা পেস্ট করুন। উদাহরণ: রাফি (কান্নাভেজা কণ্ঠে): আমি আর পারছি না..."
                    className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="tabular-nums">
                      {toBnDigits(storyText.length)} অক্ষর · {toBnDigits(timelineLines.length)}টি লাইন
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllCues((v) => !v)}
                      className="flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
                    >
                      <span>অভিনয় নির্দেশনা</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          showAllCues ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {showAllCues && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          '(দীর্ঘশ্বাস)',
                          '(যন্ত্রণায়)',
                          '(কান্নাভেজা কণ্ঠে)',
                          '(ভয়ে)',
                          '(অস্বস্তিতে)',
                          '(অশান্তিতে)',
                          '(রাগান্বিত হয়ে)',
                          '(ফিসফিস করে)',
                          '(হেসে)',
                          '(অবাক হয়ে)',
                          '(আক্ষেপ করে)',
                          '(স্বস্তিতে)',
                          '(মিনতি করে)',
                          '(কৃতজ্ঞতায়)',
                          '(বৃষ্টির আবহে)',
                          '(রোদের উষ্ণতায়)',
                          '(শান্ত ছায়ায়)',
                          '(ঝড়ের উত্তেজনায়)',
                          '[ধীরে ও স্পষ্ট]',
                          '[বিরতি]',
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => {
                              const el = storyTextareaRef.current;
                              const start = el?.selectionStart ?? storyText.length;
                              const end = el?.selectionEnd ?? storyText.length;
                              const prefix =
                                start > 0 && !/[\s\n]/.test(storyText[start - 1]) ? ' ' : '';
                              const suffix =
                                end < storyText.length && !/[\s\n]/.test(storyText[end])
                                  ? ' '
                                  : ' ';
                              const next =
                                storyText.slice(0, start) +
                                prefix +
                                chip +
                                suffix +
                                storyText.slice(end);
                              handleStoryChange(next);
                              requestAnimationFrame(() => {
                                if (el) {
                                  const pos =
                                    start + prefix.length + chip.length + suffix.length;
                                  el.focus();
                                  el.setSelectionRange(pos, pos);
                                }
                              });
                            }}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-slate-500">
                        ব্র্যাকেটের নির্দেশনা কণ্ঠে পড়া হবে না, অভিনয় ও আবেগে রূপ নেবে।
                      </p>
                    </div>
                  )}
                </div>

                {/* Primary AI Director Action + Next Step */}
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleAnalyzeStory}
                    disabled={
                      splitLines.length === 0 ||
                      isAnalyzingStory ||
                      isGeneratingVoice ||
                      isExporting
                    }
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-colors hover:opacity-95 active:scale-[0.99] disabled:opacity-45"
                    style={{ backgroundColor: activeTheme.uiPrimary }}
                  >
                    {isAnalyzingStory ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>বিশ্লেষণ হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 shrink-0" />
                        <span>AI দিয়ে দৃশ্য ও আবেগ সাজান</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('voice')}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <span>পরবর্তী: কণ্ঠস্বর</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                </div>

                {/* AI Summary List (clean editorial rows, zero pill spam) */}
                {aiDirectionsSnapshot === storyText.trim() &&
                  Object.keys(aiDirections).length > 0 && (
                    <div className="border-t border-slate-100 pt-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {aiDirectionSource === 'local'
                              ? `লোকাল বাংলা বিশ্লেষক দিয়ে ${toBnDigits(Object.keys(aiDirections).length)}টি দৃশ্য সাজানো হয়েছে`
                              : `AI অনুযায়ী ${toBnDigits(Object.keys(aiDirections).length)}টি দৃশ্য সাজানো হয়েছে`}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('scenes')}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          সব দেখুন
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {timelineLines.slice(0, 5).map((line, i) => {
                          const charName = CHARACTER_MAP[line.characterId]?.name ?? line.characterId;
                          const sceneName = SCENE_META_MAP[line.sceneId]?.name ?? line.sceneId;
                          const actLabel =
                            line.action && line.action !== 'none'
                              ? ACTION_LABELS_BN[line.action]
                              : '';
                          return (
                            <button
                              key={line.overrideKey}
                              type="button"
                              onClick={() => {
                                setActiveLineJump({
                                  lineIndex: i,
                                  nonce: Date.now(),
                                  autoPlay: true,
                                });
                                previewSectionRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'nearest',
                                });
                              }}
                              className="flex w-full items-center justify-between gap-2 py-2 text-left text-xs text-slate-700 transition-colors hover:text-slate-950"
                            >
                              <span className="truncate tabular-nums">
                                {toBnDigits(i + 1)}. {charName} · {sceneName}
                                {actLabel ? ` · ${actLabel}` : ''}
                              </span>
                              <Play className="h-3 w-3 shrink-0 text-slate-400" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Quiet Mode Settings */}
                <div className="flex flex-col gap-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-700">দৃশ্যের ধরন</span>
                    <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setVisualMode('cartoon')}
                        className={`min-h-[30px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                          visualMode === 'cartoon'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        কার্টুন অ্যানিমেশন
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisualMode('custom_photo')}
                        className={`min-h-[30px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                          visualMode === 'custom_photo'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        নিজের ছবি আপলোড
                      </button>
                    </div>
                  </div>
                  {visualMode === 'custom_photo' && (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span>প্রতিটি দৃশ্যের পাশে ছবির আইকন দিয়ে নিজের ছবি বসাতে পারবেন।</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('scenes')}
                        className="shrink-0 font-semibold text-slate-900 underline underline-offset-4"
                      >
                        দৃশ্য তালিকায় যান
                      </button>
                    </div>
                  )}

                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-slate-800">
                        বিজ্ঞান / DVM সহজ ব্যাখ্যা মোড
                      </p>
                      <p className="text-[11px] text-slate-500">
                        ডাঃ কান্ত ও বিজ্ঞানভিত্তিক দৃশ্য নিজে থেকেই বেছে নেবে
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={postSettings.explainerMode}
                      onChange={(e) => {
                        const on = e.target.checked;
                        updatePostSettings({ explainerMode: on });
                        if (on) setCharacterId('vet');
                      }}
                      className="h-4 w-4 rounded accent-slate-900"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* ============ TAB 2: VOICE & AUDIO ============ */}
            {activeTab === 'voice' && (
              <div className="flex flex-col gap-5 p-4 sm:p-6">
                {/* Loaded Audio Summary (clean, compact) */}
                {audioFileName && (
                  <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {audioFileName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                          {formatBnTime(audioAnalysis?.duration ?? 0)} ·{' '}
                          {toBnDigits(audioAnalysis?.pauses.length ?? 0)}টি বিরতি
                          {voiceProviderLabel ? ` · ${voiceProviderLabel}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveAudio}
                        className="flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>সরান</span>
                      </button>
                    </div>

                    {audioAnalysis && audioAnalysis.waveform.length > 0 && (
                      <div
                        className="flex h-8 items-center gap-[2px] overflow-hidden rounded-lg bg-white px-2"
                        aria-hidden="true"
                      >
                        {audioAnalysis.waveform.map((peak, i) => (
                          <div
                            key={i}
                            className="flex-1 rounded-full"
                            style={{
                              height: `${Math.max(12, Math.round(peak * 100))}%`,
                              backgroundColor: activeTheme.uiPrimary,
                              opacity: 0.65,
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {audioStorySnapshot !== null && audioStorySnapshot !== storyText.trim() && (
                      <p className="flex items-start gap-1.5 text-xs text-amber-800">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>গল্প বদলেছে — সঠিক সিঙ্কের জন্য ভয়েসটি নতুন করে তৈরি করুন।</span>
                      </p>
                    )}

                    {audioUrl && (
                      <audio
                        controls
                        preload="metadata"
                        src={audioUrl}
                        className="h-9 w-full rounded-lg"
                      />
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {audioUrl && (
                        <a
                          href={audioUrl}
                          download={`golpo-voice-${VOICE_ASCII_SLUGS[aiVoiceId] ?? 'audio'}.wav`}
                          className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>ফোনে ডাউনলোড (WAV)</span>
                        </a>
                      )}
                      {audioBlob &&
                        isWebShareFilesSupported(
                          `golpo-voice-${VOICE_ASCII_SLUGS[aiVoiceId] ?? 'audio'}.wav`,
                          audioBlob.type || 'audio/wav',
                          audioBlob
                        ) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleShareFile(
                                audioBlob,
                                `golpo-voice-${VOICE_ASCII_SLUGS[aiVoiceId] ?? 'audio'}.wav`,
                                audioFileName || 'বাংলা ভয়েস',
                                audioBlob.type || 'audio/wav'
                              )
                            }
                            className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-400 bg-white px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>শেয়ার / সেভ</span>
                          </button>
                        )}
                      {audioBuffer && (
                        <button
                          type="button"
                          onClick={handleDownloadVoiceWithBgm}
                          disabled={isRenderingBgm || isEnhancingAudio}
                          className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {isRenderingBgm ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Music className="h-3.5 w-3.5" />
                          )}
                          <span>ভয়েস + মিউজিক</span>
                        </button>
                      )}
                      {audioBlob && (
                        <button
                          type="button"
                          onClick={handleEnhanceLoadedAudio}
                          disabled={isEnhancingAudio || isAnalyzingAudio}
                          title="নয়েজ কমিয়ে বাংলা উচ্চারণ ও ভলিউম স্টুডিও লেভেলে স্পষ্ট করুন"
                          className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {isEnhancingAudio ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5" />
                          )}
                          <span>{isEnhancingAudio ? 'পরিষ্কার হচ্ছে...' : 'স্টুডিও ক্লিয়ারিটি'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* 3-Way Voice Source Switch */}
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setVoiceSourceTab('ai')}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      voiceSourceTab === 'ai'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>AI / ফ্রি কণ্ঠ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceSourceTab('upload')}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      voiceSourceTab === 'upload'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span>MP3 আপলোড</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceSourceTab('mic')}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      voiceSourceTab === 'mic'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5 shrink-0" />
                    <span>মাইক রেকর্ড</span>
                  </button>
                </div>

                {/* Source: AI / Unlimited Free Neural Bengali */}
                {voiceSourceTab === 'ai' && (
                  <div className="flex flex-col gap-4">
                    {/* Voice Engine Mode Selector */}
                    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          ভয়েস ইঞ্জিন নির্বাচন
                        </span>
                        <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                          {(
                            [
                              { id: 'auto', label: 'অটো (AI→ফ্রি)' },
                              { id: 'gemini_only', label: 'শুধু AI' },
                              { id: 'free_only', label: 'শুধু ফ্রি সার্ভার' },
                            ] as Array<{ id: VoiceEngineMode; label: string }>
                          ).map((mode) => {
                            const active = voiceEngineMode === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                disabled={isGeneratingVoice || isAnalyzingStory || isExporting}
                                onClick={() => setVoiceEngineMode(mode.id)}
                                className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-45 ${
                                  active
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-600">
                        {voiceEngineMode === 'auto'
                          ? 'ক্রেডিট থাকা পর্যন্ত Gemini AI চলবে; শেষ হলে সাথে সাথে ফ্রি সার্ভার বাংলা কণ্ঠে অটো চলে যাবে।'
                          : voiceEngineMode === 'gemini_only'
                          ? 'শুধু Gemini AI কণ্ঠ ব্যবহার হবে (ক্রেডিট শেষ হলে ফ্রি সার্ভারে যাবে না, বার্তা দেখাবে)।'
                          : '১০০% ফ্রি ও সীমাহীন সার্ভার Neural বাংলা কণ্ঠ চলবে — Gemini ক্রেডিট একদম খরচ হবে না।'}
                      </p>

                      {quotaStatus && (
                        <div className="flex flex-col gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-800">
                              আজকের AI রিকোয়েস্ট বাকি:{' '}
                              <span
                                className={
                                  quotaStatus.totalRemaining > 5
                                    ? 'text-emerald-700'
                                    : quotaStatus.totalRemaining > 0
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                                }
                              >
                                {toBnDigits(quotaStatus.totalRemaining)} /{' '}
                                {toBnDigits(quotaStatus.totalLimit)}টি
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => checkApiHealth()}
                              className="flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="লাইভ লিমিট আবার যাচাই করুন"
                            >
                              <RefreshCw className="h-3 w-3 shrink-0" />
                              <span>রিফ্রেশ</span>
                            </button>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full transition-all ${
                                quotaStatus.totalRemaining > 5
                                  ? 'bg-emerald-600'
                                  : quotaStatus.totalRemaining > 0
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{
                                width: `${Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    (quotaStatus.totalRemaining /
                                      Math.max(1, quotaStatus.totalLimit)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10.5px] text-slate-600">
                            <span>
                              আবেগঘন Flash: {toBnDigits(quotaStatus.flash.remaining)}/
                              {toBnDigits(quotaStatus.flash.limit)}
                              {!quotaStatus.flash.ready && quotaStatus.flash.blockedReason !== 'none'
                                ? ` (${
                                    quotaStatus.flash.blockedReason === 'no_key'
                                      ? 'চালু নেই'
                                      : formatCountdownBn(
                                          quotaStatus.flash.resetAtMs,
                                          quotaStatus.flash.resetInLabelBn
                                        )
                                  })`
                                : ''}
                            </span>
                            <span>
                              দ্রুত Lite: {toBnDigits(quotaStatus.lite.remaining)}/
                              {toBnDigits(quotaStatus.lite.limit)}
                              {!quotaStatus.lite.ready && quotaStatus.lite.blockedReason !== 'none'
                                ? ` (${
                                    quotaStatus.lite.blockedReason === 'no_key'
                                      ? 'চালু নেই'
                                      : formatCountdownBn(
                                          quotaStatus.lite.resetAtMs,
                                          quotaStatus.lite.resetInLabelBn
                                        )
                                  })`
                                : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-slate-100 pt-1 text-[10.5px]">
                            <span className="font-medium text-slate-700">
                              পরবর্তী রিসেট / সময়:{' '}
                              {quotaStatus.nextResetAtMs
                                ? formatCountdownBn(
                                    quotaStatus.nextResetAtMs,
                                    quotaStatus.nextResetInLabelBn
                                  )
                                : quotaStatus.nextResetInLabelBn}
                            </span>
                            <span className="font-semibold text-emerald-700">
                              ফ্রি সার্ভার কণ্ঠ: সীমাহীন
                            </span>
                          </div>
                        </div>
                      )}

                      {quotaStatus && (
                        <div className="flex flex-col gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-800">
                              আজকের AI রিকোয়েস্ট বাকি:{' '}
                              <span
                                className={
                                  quotaStatus.totalRemaining > 5
                                    ? 'text-emerald-700'
                                    : quotaStatus.totalRemaining > 0
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                                }
                              >
                                {toBnDigits(quotaStatus.totalRemaining)} /{' '}
                                {toBnDigits(quotaStatus.totalLimit)}টি
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => checkApiHealth()}
                              className="flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="লাইভ লিমিট আবার যাচাই করুন"
                            >
                              <RefreshCw className="h-3 w-3 shrink-0" />
                              <span>রিফ্রেশ</span>
                            </button>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full transition-all ${
                                quotaStatus.totalRemaining > 5
                                  ? 'bg-emerald-600'
                                  : quotaStatus.totalRemaining > 0
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{
                                width: `${Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    (quotaStatus.totalRemaining /
                                      Math.max(1, quotaStatus.totalLimit)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10.5px] text-slate-600">
                            <span>
                              আবেগঘন Flash: {toBnDigits(quotaStatus.flash.remaining)}/
                              {toBnDigits(quotaStatus.flash.limit)}
                              {!quotaStatus.flash.ready && quotaStatus.flash.blockedReason !== 'none'
                                ? ` (${
                                    quotaStatus.flash.blockedReason === 'no_key'
                                      ? 'চালু নেই'
                                      : formatCountdownBn(
                                          quotaStatus.flash.resetAtMs,
                                          quotaStatus.flash.resetInLabelBn
                                        )
                                  })`
                                : ''}
                            </span>
                            <span>
                              দ্রুত Lite: {toBnDigits(quotaStatus.lite.remaining)}/
                              {toBnDigits(quotaStatus.lite.limit)}
                              {!quotaStatus.lite.ready && quotaStatus.lite.blockedReason !== 'none'
                                ? ` (${
                                    quotaStatus.lite.blockedReason === 'no_key'
                                      ? 'চালু নেই'
                                      : formatCountdownBn(
                                          quotaStatus.lite.resetAtMs,
                                          quotaStatus.lite.resetInLabelBn
                                        )
                                  })`
                                : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-slate-100 pt-1 text-[10.5px]">
                            <span className="font-medium text-slate-700">
                              পরবর্তী রিসেট / সময়:{' '}
                              {quotaStatus.nextResetAtMs
                                ? formatCountdownBn(
                                    quotaStatus.nextResetAtMs,
                                    quotaStatus.nextResetInLabelBn
                                  )
                                : quotaStatus.nextResetInLabelBn}
                            </span>
                            <span className="font-semibold text-emerald-700">
                              ফ্রি সার্ভার কণ্ঠ: সীমাহীন
                            </span>
                          </div>
                        </div>
                      )}
                      {savedVoiceProfile && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-700">
                            <Bookmark className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            <span className="truncate font-semibold">
                              সংরক্ষিত কণ্ঠ: {savedVoiceProfile.voiceLabel}
                            </span>
                            {savedVoicesCount > 0 && (
                              <span className="shrink-0 text-slate-500">
                                ({toBnDigits(savedVoicesCount)}টি গল্প সেভ)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-600">
                              <input
                                type="checkbox"
                                checked={askReuseVoice}
                                onChange={(e) => handleToggleAskReuse(e.target.checked)}
                                className="h-3.5 w-3.5 accent-slate-900"
                              />
                              <span>অনুমতি চাইবে</span>
                            </label>
                            <button
                              type="button"
                              onClick={handleClearSavedVoices}
                              className="flex min-h-[24px] items-center gap-1 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:border-rose-300 hover:text-rose-700"
                              title="সংরক্ষিত কণ্ঠ ও অডিও মুছে ফেলুন"
                            >
                              <Trash2 className="h-3 w-3 shrink-0" />
                              <span>মুছুন</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">
                          কণ্ঠ ও গতি
                        </span>
                        <button
                          type="button"
                          disabled={isGeneratingVoice || isAnalyzingStory || isExporting}
                          onClick={handleAuditionVoice}
                          title="নির্বাচিত ইঞ্জিন অনুযায়ী এই ভয়েসের ১ লাইন নমুনা শুনুন"
                          className={`flex min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap ${
                            isAuditioning
                              ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900'
                          }`}
                        >
                          {isAuditioning ? (
                            <>
                              <Square className="h-3 w-3 shrink-0 fill-current" />
                              <span>থামান</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3 shrink-0 fill-current" />
                              <span>নমুনা শুনুন</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        {VOICE_PACE_OPTIONS.map((opt) => {
                          const active = voicePace === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isGeneratingVoice || isAnalyzingStory || isExporting}
                              onClick={() => {
                                stopAuditionPlayback();
                                setVoicePace(opt.id);
                              }}
                              className={`min-h-[28px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                active
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {(() => {
                      const autoPreset = AI_VOICE_PRESETS.find((p) => p.id === 'auto');
                      const coreIds: AiVoicePresetId[] = ['bd_nabanita', 'bd_pradeep', 'Puck'];
                      const corePresets = coreIds
                        .map((id) => AI_VOICE_PRESETS.find((p) => p.id === id))
                        .filter((p): p is NonNullable<typeof p> => Boolean(p));
                      const extraPresets = AI_VOICE_PRESETS.filter(
                        (p) => p.id !== 'auto' && !coreIds.includes(p.id)
                      );
                      const extraSelected = extraPresets.some((p) => p.id === aiVoiceId);

                      const renderPresetCard = (
                        preset: (typeof AI_VOICE_PRESETS)[number],
                        fullWidth = false,
                        badge?: string
                      ) => {
                        const selected = preset.id === aiVoiceId;
                        const isThisDl = downloadingVoiceId === preset.id;
                        return (
                          <div
                            key={preset.id}
                            className={`flex min-h-[50px] items-center justify-between gap-2 rounded-lg border px-3 py-1.5 transition-colors ${
                              fullWidth ? 'sm:col-span-3' : ''
                            } ${
                              selected
                                ? 'border-slate-900 bg-slate-50'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={isGeneratingVoice || isAnalyzingStory || isExporting}
                              onClick={() => {
                                stopAuditionPlayback();
                                setAiVoiceId(preset.id);
                              }}
                              className="flex min-w-0 flex-1 flex-col items-start text-left disabled:opacity-50"
                            >
                              <div className="flex max-w-full items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-slate-900">
                                  {preset.label}
                                </span>
                                {badge && (
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                    {badge}
                                  </span>
                                )}
                              </div>
                              <span className="truncate text-[11px] text-slate-500">
                                {preset.desc}
                              </span>
                            </button>
                            <button
                              type="button"
                              title={`${preset.label} কণ্ঠ আলাদা WAV ডাউনলোড`}
                              aria-label={`${preset.label} ডাউনলোড`}
                              disabled={
                                splitLines.length === 0 ||
                                isGeneratingVoice ||
                                isAnalyzingStory ||
                                isExporting
                              }
                              onClick={() => handleDownloadVoiceOnly(preset.id)}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:opacity-40"
                            >
                              {isThisDl ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      };

                      const coreBadges: Record<string, string> = {
                        bd_nabanita: 'বাংলাদেশি নারী',
                        bd_pradeep: 'বাংলাদেশি পুরুষ',
                        Puck: 'স্বাভাবিক পুরুষ',
                      };

                      return (
                        <div className="flex flex-col gap-2.5">
                          {autoPreset &&
                            renderPresetCard(
                              autoPreset,
                              false,
                              '৩ কণ্ঠে নাটক'
                            )}

                          <div className="flex flex-col gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-600">
                              সেরা ৩টি স্বাভাবিক মানুষের বাংলা কণ্ঠ
                            </span>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                              {corePresets.map((preset) =>
                                renderPresetCard(preset, false, coreBadges[preset.id])
                              )}
                            </div>
                          </div>

                          <div className="rounded-lg border border-slate-200 bg-white">
                            <button
                              type="button"
                              onClick={() => setShowMoreVoices((prev) => !prev)}
                              className="flex min-h-[36px] w-full items-center justify-between gap-2 px-3 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <span>
                                আরো চরিত্রভিত্তিক স্টাইল ({toBnDigits(extraPresets.length)}টি)
                                {extraSelected && !showMoreVoices
                                  ? ` · নির্বাচিত: ${
                                      extraPresets.find((p) => p.id === aiVoiceId)?.label ?? ''
                                    }`
                                  : ''}
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                                  showMoreVoices ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {showMoreVoices && (
                              <div className="studio-scroll grid max-h-[210px] grid-cols-1 gap-1.5 overflow-y-auto border-t border-slate-100 p-2 sm:grid-cols-2">
                                {extraPresets.map((preset) => renderPresetCard(preset))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Radio-Studio Sound Mixer */}
                    <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          রেডিও-স্টুডিও সাউন্ড
                        </span>
                        <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                          {(
                            [
                              { id: 'natural', label: 'সাধারণ' },
                              { id: 'radio', label: 'গভীর রেডিও' },
                              { id: 'cinema', label: 'সিনেমাটিক হল' },
                            ] as Array<{ id: VoiceTonePreset; label: string }>
                          ).map((tone) => {
                            const active = (postSettings.voiceTonePreset ?? 'natural') === tone.id;
                            return (
                              <button
                                key={tone.id}
                                type="button"
                                disabled={isGeneratingVoice || isExporting}
                                onClick={() => updatePostSettings({ voiceTonePreset: tone.id })}
                                className={`min-h-[26px] rounded-md px-2 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-45 ${
                                  active
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {tone.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="flex items-center gap-2">
                          <span className="w-20 shrink-0 text-[11px] font-medium text-slate-700">
                            গভীরতা (Bass)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={4}
                            step={0.5}
                            value={postSettings.voiceBassBoost ?? 0}
                            onChange={(e) =>
                              updatePostSettings({ voiceBassBoost: Number(e.target.value) })
                            }
                            className="h-1.5 flex-1 cursor-pointer accent-slate-900"
                          />
                          <span className="w-7 text-right text-[11px] tabular-nums text-slate-600">
                            +{toBnDigits(postSettings.voiceBassBoost ?? 0)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-20 shrink-0 text-[11px] font-medium text-slate-700">
                            স্পষ্টতা (Clarity)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={4}
                            step={0.5}
                            value={postSettings.voiceClarityBoost ?? 0}
                            onChange={(e) =>
                              updatePostSettings({ voiceClarityBoost: Number(e.target.value) })
                            }
                            className="h-1.5 flex-1 cursor-pointer accent-slate-900"
                          />
                          <span className="w-7 text-right text-[11px] tabular-nums text-slate-600">
                            +{toBnDigits(postSettings.voiceClarityBoost ?? 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {!isGeneratingVoice ? (
                      <div className="flex flex-col gap-2.5">
                        <button
                          type="button"
                          onClick={handleGenerateAiVoice}
                          disabled={
                            splitLines.length === 0 ||
                            isAnalyzingAudio ||
                            isAnalyzingStory ||
                            isExporting
                          }
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-colors hover:opacity-95 active:scale-[0.99] disabled:opacity-45"
                          style={{ backgroundColor: activeTheme.uiPrimary }}
                        >
                          <Sparkles className="h-4 w-4 shrink-0" />
                          <span>
                            {aiVoiceId === 'auto'
                              ? 'ভয়েস তৈরি করুন (৩ কণ্ঠে অটো নাটক)'
                              : 'ভয়েস তৈরি করুন (ভিডিওতে যুক্ত হবে)'}
                          </span>
                        </button>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <button
                            type="button"
                            onClick={() => handleDownloadVoiceOnly(aiVoiceId)}
                            disabled={
                              splitLines.length === 0 ||
                              isAnalyzingAudio ||
                              isAnalyzingStory ||
                              isExporting
                            }
                            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            <span>শুধু ভয়েস WAV</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleDownloadAllVoicesZip}
                            disabled={
                              splitLines.length === 0 ||
                              isAnalyzingAudio ||
                              isAnalyzingStory ||
                              isExporting
                            }
                            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            <span>সব {toBnDigits(AI_VOICE_PRESETS.length)}টি (ZIP)</span>
                          </button>

                          <button
                            type="button"
                            disabled={splitLines.length === 0}
                            onClick={() => {
                              if (isBrowserSpeaking) {
                                stopBrowserSpeech();
                                setIsBrowserSpeaking(false);
                              } else {
                                setErrorMsg(null);
                                const ok = speakBengaliBrowser(splitLines, voicePace, () =>
                                  setIsBrowserSpeaking(false)
                                );
                                if (ok) {
                                  setIsBrowserSpeaking(true);
                                } else {
                                  setErrorMsg(
                                    'আপনার ব্রাউজারে বাংলা ভয়েস রিডার চালু নেই। উপরের ভয়েস বাটন বা MP3 ব্যবহার করুন।'
                                  );
                                }
                              }
                            }}
                            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap ${
                              isBrowserSpeaking
                                ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5 shrink-0" />
                            <span>{isBrowserSpeaking ? 'থামান' : 'ফ্রি শুনে দেখুন'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                          <span className="flex items-center gap-1.5 truncate">
                            <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            <span className="truncate">
                              {voiceStatusLabel ||
                                `তৈরি হচ্ছে (${toBnDigits(voiceProgress.done)}/${toBnDigits(
                                  Math.max(1, voiceProgress.total)
                                )})`}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={handleCancelAiVoice}
                            className="shrink-0 font-semibold text-rose-600 hover:underline"
                          >
                            বাতিল
                          </button>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(
                                8,
                                Math.round(
                                  (voiceProgress.done / Math.max(1, voiceProgress.total)) * 100
                                )
                              )}%`,
                              backgroundColor: activeTheme.uiPrimary,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-800"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {apiAvailable === false ? (
                      <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
                        <p>
                          এই লিংকে ব্যাকএন্ড সার্ভার চালু নেই (যেমন GitHub Pages), তাই অটো ভয়েস তৈরি ও WAV ডাউনলোড হবে না। এখানে <strong>ফ্রি শুনে দেখুন</strong>, <strong>MP3 আপলোড</strong>, <strong>মাইক রেকর্ড</strong>, <strong>অফলাইন মিউজিক</strong> ও <strong>ভিডিও ডাউনলোড</strong> পুরোপুরি কাজ করবে। সার্ভার ভয়েসের জন্য পাবলিশ করা অ্যাপের লিংক ব্যবহার করুন।
                        </p>
                        <button
                          type="button"
                          onClick={() => checkApiHealth()}
                          className="inline-flex w-fit items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>সার্ভার পুনরায় যাচাই করুন</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] leading-relaxed text-slate-500">
                        প্রথমে Gemini-এর দুটি ফ্রি মডেল (সীমা থাকা পর্যন্ত রিয়েল মানুষের মতো আবেগঘন কণ্ঠ) ব্যবহার হয়; সীমা শেষ হলে স্বয়ংক্রিয়ভাবে আপগ্রেডেড ৯৬kbps ফ্রি Neural বাংলা কণ্ঠ (আবেগ, বিরতি ও মৃদু দীর্ঘশ্বাসসহ) যুক্ত হবে।
                      </p>
                    )}
                  </div>
                )}

                {/* Source: Upload MP3 / External Free AI Voice Clone */}
                {voiceSourceTab === 'upload' && (
                  <div className="flex flex-col gap-3">
                    <label
                      htmlFor="audio-upload-input"
                      className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-slate-400 hover:bg-slate-50"
                    >
                      {isAnalyzingAudio || isEnhancingAudio ? (
                        <>
                          <RefreshCw className="h-5 w-5 animate-spin text-slate-600" />
                          <span className="text-sm font-semibold text-slate-700">
                            {isEnhancingAudio
                              ? 'স্টুডিও ক্লিয়ারিটি দেওয়া হচ্ছে...'
                              : 'অডিও বিশ্লেষণ করা হচ্ছে...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-6 w-6 text-slate-500" />
                          <span className="text-sm font-semibold text-slate-800">
                            MP3, WAV বা M4A ফাইল নির্বাচন করুন
                          </span>
                          <span className="text-xs text-slate-500">
                            সর্বোচ্চ ২০ মিনিট · দৃশ্য ও ঠোঁট নড়াচড়া নিজেই মিলে যাবে
                          </span>
                        </>
                      )}
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 px-1 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={autoEnhanceUpload}
                        onChange={(e) => setAutoEnhanceUpload(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                      />
                      <span>আপলোডের পর অটো স্টুডিও ক্লিয়ারিটি দিন (নয়েজ কমানো ও স্পষ্ট সাউন্ড)</span>
                    </label>
                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
                      নিজের রেকর্ডিং অথবা বাইরের ফ্রি AI / ভয়েস ক্লোন অডিও এখানে আপলোড করুন—সম্পূর্ণ অফলাইনে নয়েজ কমিয়ে স্টুডিও মানের ভয়েস তৈরি হবে এবং ব্যাকগ্রাউন্ড মিউজিক কথার সময় নিজেই নরম হয়ে যাবে।
                    </p>
                  </div>
                )}

                {/* Source: In-App Mic Recorder */}
                {voiceSourceTab === 'mic' && (
                  <MicRecorder
                    accentColor={activeTheme.uiPrimary}
                    scriptLines={splitLines}
                    disabled={isAnalyzingAudio || isEnhancingAudio || isGeneratingVoice || isExporting}
                    onRecorded={(blob, name, autoEnhance) =>
                      loadExternalVoiceBlob(blob, name, autoEnhance)
                    }
                    onError={(msg) => setErrorMsg(msg)}
                  />
                )}

                {/* Footer Step Links */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setActiveTab('story')}
                    className="flex items-center gap-1 text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>গল্প</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('style')}
                    className="flex items-center gap-1 text-slate-900 hover:underline"
                  >
                    <span>পরবর্তী: সাজসজ্জা</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* ============ TAB 3: STYLE, MUSIC & POST ============ */}
            {activeTab === 'style' && (
              <div id="style-picker" className="flex flex-col divide-y divide-slate-100">
                {/* Video Aspect Ratio, Default Character & Theme */}
                <div className="flex flex-col gap-5 p-4 sm:p-6">
                  <div>
                    <h2 className="mb-2.5 text-sm font-semibold text-slate-900">ভিডিওর মাপ</h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleAspectRatioChange('16:9')}
                        className={`flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl border px-3 transition-colors ${
                          aspectRatio === '16:9'
                            ? 'border-slate-900 bg-slate-50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <MonitorPlay className="h-4.5 w-4.5 shrink-0" />
                        <div className="text-left leading-tight">
                          <div className="text-xs font-semibold">১৬:৯ YouTube</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">১২৮০×৭২০</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAspectRatioChange('9:16')}
                        className={`flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl border px-3 transition-colors ${
                          aspectRatio === '9:16'
                            ? 'border-slate-900 bg-slate-50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Smartphone className="h-4.5 w-4.5 shrink-0" />
                        <div className="text-left leading-tight">
                          <div className="text-xs font-semibold">৯:১৬ Reels</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">৭২০×১২৮০</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div>
                    <h2 className="mb-2 text-sm font-semibold text-slate-900">মূল চরিত্র</h2>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {CHARACTERS.map((char) => {
                        const isSelected = char.id === characterId;
                        return (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => handleCharacterChange(char.id)}
                            className={`flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center transition-colors ${
                              isSelected
                                ? 'border-slate-900 bg-slate-50'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <CharacterThumbnail
                              character={char}
                              bgColor={isSelected ? '#ffffff' : activeTheme.uiBg}
                              outlineColor={activeTheme.outline}
                              selected={isSelected}
                            />
                            <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {char.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h2 className="mb-2 text-sm font-semibold text-slate-900">রঙের থিম</h2>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {THEMES.map((th) => {
                        const isSelected = th.id === themeId;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => handleThemeChange(th.id)}
                            className={`flex min-h-[58px] flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors ${
                              isSelected
                                ? 'border-slate-900 bg-slate-50'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex w-full gap-1 overflow-hidden rounded-sm">
                              <span className="h-3 flex-1" style={{ backgroundColor: th.skyTop }} />
                              <span className="h-3 flex-1" style={{ backgroundColor: th.sun }} />
                              <span className="h-3 flex-1" style={{ backgroundColor: th.grass }} />
                              <span
                                className="h-3 flex-1"
                                style={{ backgroundColor: th.uiPrimary }}
                              />
                            </div>
                            <span className="mt-1.5 text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {th.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Audio, BGM, SFX & Offline Music Download */}
                <div id="post-studio" className="flex flex-col gap-4 p-4 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">আবহসংগীত (BGM)</h2>
                      <p className="text-xs text-slate-500">কণ্ঠস্বর এলে মিউজিক নিজেই কমে যাবে</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={postSettings.bgmEnabled}
                      onChange={(e) => updatePostSettings({ bgmEnabled: e.target.checked })}
                      className="h-4.5 w-4.5 rounded accent-slate-900"
                    />
                  </div>

                  {postSettings.bgmEnabled && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600">
                          মিউজিকের ধরন
                        </label>
                        <select
                          value={postSettings.bgmMood}
                          onChange={(e) =>
                            updatePostSettings({ bgmMood: e.target.value as BgmMood })
                          }
                          className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none"
                        >
                          {BGM_MOOD_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600">
                          <span>ভলিউম</span>
                          <span className="tabular-nums">
                            {toBnDigits(Math.round(postSettings.bgmVolume * 100))}%
                          </span>
                        </label>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={postSettings.bgmVolume}
                          onChange={(e) =>
                            updatePostSettings({ bgmVolume: Number(e.target.value) })
                          }
                          className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  {/* Clean Offline BGM WAV Downloader Row */}
                  <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800">
                        আলাদা মিউজিক ডাউনলোড (WAV · অফলাইন)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        সীমাহীন দৈর্ঘ্য · ইন্টারনেট ছাড়াই ব্রাউজারে তৈরি হয়
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        aria-label="মিউজিকের দৈর্ঘ্য"
                        value={bgmDownloadDur}
                        onChange={(e) => setBgmDownloadDur(Number(e.target.value))}
                        className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 focus:outline-none"
                      >
                        <option value={60}>১ মিনিট</option>
                        <option value={180}>৩ মিনিট</option>
                        <option value={300}>৫ মিনিট</option>
                        <option value={600}>১০ মিনিট</option>
                        <option value={1200}>২০ মিনিট</option>
                        <option value={0}>ভিডিওর সমান</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDownloadBgm(bgmDownloadDur)}
                        disabled={isRenderingBgm}
                        className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        {isRenderingBgm ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>ডাউনলোড</span>
                      </button>
                    </div>
                  </div>

                  {/* SFX & Subtitle Style */}
                  <div className="flex flex-col gap-3 pt-1">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-800">
                        <span>পরিবেশ ও সাউন্ড ইফেক্ট (SFX)</span>
                        <input
                          type="checkbox"
                          checked={postSettings.sfxEnabled}
                          onChange={(e) => updatePostSettings({ sfxEnabled: e.target.checked })}
                          className="h-4 w-4 rounded accent-slate-900"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-800">
                        <span>মোশন গ্রাফিক্স (স্প্রিং, গ্রেইন ও ভিনিয়েট)</span>
                        <input
                          type="checkbox"
                          checked={postSettings.motionGraphics !== false}
                          onChange={(e) => updatePostSettings({ motionGraphics: e.target.checked })}
                          className="h-4 w-4 rounded accent-slate-900"
                        />
                      </label>
                    </div>

                    {postSettings.sfxEnabled && (
                      <div className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 text-[11px] font-medium text-slate-700">
                            পরিবেশ ও SFX ভলিউম
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={postSettings.sfxVolume ?? 0.55}
                            onChange={(e) =>
                              updatePostSettings({ sfxVolume: Number(e.target.value) })
                            }
                            className="h-1.5 flex-1 cursor-pointer accent-slate-900"
                          />
                          <span className="w-9 text-right text-[11px] tabular-nums text-slate-600">
                            {toBnDigits(Math.round((postSettings.sfxVolume ?? 0.55) * 100))}%
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500">
                          বৃষ্টি, রাতের ঝিঁঝিঁ, সকালের পাখি ও দৃশ্য বদলের সফট হুশ (প্রিভিউ ও ভিডিও দুটোতেই)।
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-800">সাবটাইটেল</span>
                      <select
                        value={postSettings.subtitleStyle}
                        onChange={(e) =>
                          updatePostSettings({
                            subtitleStyle: e.target.value as PostSettings['subtitleStyle'],
                          })
                        }
                        className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 focus:outline-none"
                      >
                        <option value="viral_pop">ভাইরাল পপ-আপ</option>
                        <option value="classic">ক্লাসিক কারাওকে</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Collapsible Post Text, Cards & Quiz */}
                <details className="group p-4 sm:p-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900">
                    <span>পোস্ট কার্ড ও লেখা (শিরোনাম, হুক, আউটরো, কুইজ)</span>
                    <ChevronDown className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" />
                  </summary>

                  <div className="mt-4 flex flex-col gap-3.5">
                    <div>
                      <label
                        htmlFor="hook-input"
                        className="mb-1 block text-xs font-medium text-slate-700"
                      >
                        প্রথম ৩ সেকেন্ডের হুক লাইন
                      </label>
                      <input
                        id="hook-input"
                        type="text"
                        value={postSettings.hookText}
                        onChange={(e) => updatePostSettings({ hookText: e.target.value })}
                        placeholder="যেমন: জানেন কি ভ্যাকসিন শরীরে কীভাবে কাজ করে?"
                        className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label
                          htmlFor="story-title-input"
                          className="text-xs font-medium text-slate-700"
                        >
                          গল্পের শিরোনাম (ইন্ট্রো ও থাম্বনেইল)
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={postSettings.showIntro}
                            onChange={(e) => updatePostSettings({ showIntro: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-slate-900"
                          />
                          <span>ইন্ট্রো</span>
                        </label>
                      </div>
                      <input
                        id="story-title-input"
                        type="text"
                        value={postSettings.title}
                        onChange={(e) => updatePostSettings({ title: e.target.value })}
                        placeholder="যেমন: গ্রামের ছোট্ট স্বপ্ন"
                        className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label
                          htmlFor="outro-text-input"
                          className="text-xs font-medium text-slate-700"
                        >
                          সমাপ্তি বার্তা (আউটরো)
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={postSettings.showOutro}
                            onChange={(e) => updatePostSettings({ showOutro: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-slate-900"
                          />
                          <span>আউটরো</span>
                        </label>
                      </div>
                      <input
                        id="outro-text-input"
                        type="text"
                        value={postSettings.outroText}
                        onChange={(e) => updatePostSettings({ outroText: e.target.value })}
                        placeholder="ভালো লাগলে লাইক, শেয়ার ও ফলো করুন!"
                        className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="channel-input"
                        className="mb-1 block text-xs font-medium text-slate-700"
                      >
                        চ্যানেল বা পেজের নাম (ওয়াটারমার্ক)
                      </label>
                      <input
                        id="channel-input"
                        type="text"
                        value={postSettings.channelName}
                        onChange={(e) => updatePostSettings({ channelName: e.target.value })}
                        placeholder="যেমন: বাংলা গল্পঘর"
                        className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-800">
                        <span>শেষে ১-প্রশ্নের কুইজ কার্ড দেখাও</span>
                        <input
                          type="checkbox"
                          checked={Boolean(postSettings.showQuiz)}
                          onChange={(e) => updatePostSettings({ showQuiz: e.target.checked })}
                          className="h-4 w-4 rounded accent-slate-900"
                        />
                      </label>
                      {postSettings.showQuiz && (
                        <div className="mt-2.5 flex flex-col gap-2">
                          <input
                            type="text"
                            value={postSettings.quiz?.question ?? ''}
                            onChange={(e) =>
                              updatePostSettings({
                                quiz: {
                                  question: e.target.value,
                                  options: postSettings.quiz?.options ?? ['', '', ''],
                                  correctIndex: postSettings.quiz?.correctIndex ?? 0,
                                },
                              })
                            }
                            placeholder="প্রশ্ন: যেমন ভ্যাকসিন শরীরে কী তৈরি করে?"
                            className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                          />
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                            {[0, 1, 2].map((oi) => (
                              <div key={oi} className="flex items-center gap-1.5">
                                <input
                                  type="radio"
                                  name="quiz-correct"
                                  checked={(postSettings.quiz?.correctIndex ?? 0) === oi}
                                  onChange={() =>
                                    updatePostSettings({
                                      quiz: {
                                        question: postSettings.quiz?.question ?? '',
                                        options: postSettings.quiz?.options ?? ['', '', ''],
                                        correctIndex: oi,
                                      },
                                    })
                                  }
                                  title="সঠিক উত্তর"
                                  className="accent-emerald-700"
                                />
                                <input
                                  type="text"
                                  value={postSettings.quiz?.options?.[oi] ?? ''}
                                  onChange={(e) => {
                                    const nextOpts = [
                                      ...(postSettings.quiz?.options ?? ['', '', '']),
                                    ];
                                    nextOpts[oi] = e.target.value;
                                    updatePostSettings({
                                      quiz: {
                                        question: postSettings.quiz?.question ?? '',
                                        options: nextOpts,
                                        correctIndex: postSettings.quiz?.correctIndex ?? 0,
                                      },
                                    });
                                  }}
                                  placeholder={`অপশন ${toBnDigits(oi + 1)}`}
                                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </details>

                <div className="flex items-center justify-between px-4 py-4 text-xs font-semibold sm:px-6">
                  <button
                    type="button"
                    onClick={() => setActiveTab('voice')}
                    className="flex items-center gap-1 text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>কণ্ঠস্বর</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('scenes')}
                    className="flex items-center gap-1 text-slate-900 hover:underline"
                  >
                    <span>পরবর্তী: দৃশ্য তালিকা</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* ============ TAB 4: SCENE-BY-SCENE TIMELINE ============ */}
            {activeTab === 'scenes' && (
              <div id="scene-list" className="flex flex-col p-4 sm:p-6">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    দৃশ্য ও চরিত্র তালিকা ({toBnDigits(timelineLines.length)})
                  </h2>
                  <span className="text-xs text-slate-500">
                    লাইনে ক্লিক করে প্রিভিউ দেখুন বা বদলান
                  </span>
                </div>

                {timelineLines.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 py-12 text-center">
                    <p className="text-sm text-slate-500">এখনো কোনো গল্প লেখা হয়নি।</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('story')}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      গল্প লিখতে ফিরে যান
                    </button>
                  </div>
                ) : (
                  <div className="studio-scroll max-h-[560px] divide-y divide-slate-100 overflow-y-auto pr-1">
                    {timelineLines.map((line, idx) => {
                      const metaParts = [
                        `${formatBnTime(line.start)}–${formatBnTime(line.end)}`,
                        SCENE_META_MAP[line.sceneId]?.name,
                        CHARACTER_MAP[line.characterId]?.name,
                        line.action && line.action !== 'none'
                          ? ACTION_LABELS_BN[line.action]
                          : '',
                        line.emotion ? EMOTION_LABELS_BN[line.emotion] : '',
                        line.speaker && line.speaker !== 'narrator'
                          ? `কণ্ঠ: ${SPEAKER_LABELS_BN[line.speaker]}`
                          : '',
                        line.coCharacterId && CHARACTER_MAP[line.coCharacterId]
                          ? `সহ: ${CHARACTER_MAP[line.coCharacterId].name} (${
                              CO_ROLE_LABELS_BN[line.coCharacterRole ?? 'listen']
                            })`
                          : '',
                        line.scriptCue ? `নির্দেশনা: ${line.scriptCue}` : '',
                        line.stepLabel || '',
                        line.keyTerm ? `পয়েন্ট: ${line.keyTerm}` : '',
                        line.sfx && line.sfx !== 'none' && SFX_LABELS_BN[line.sfx]
                          ? `SFX: ${SFX_LABELS_BN[line.sfx]}`
                          : '',
                        line.compare ? 'তুলনা কার্ড' : '',
                        line.flowSteps && line.flowSteps.length >= 2 ? 'ফ্লো-চার্ট' : '',
                        customImages[line.overrideKey] ? 'বাস্তব ছবি' : '',
                        line.hasDialogue ? 'সংলাপ' : '',
                      ].filter(Boolean);

                      return (
                        <div key={`${line.overrideKey}-${idx}`} className="flex flex-col gap-2.5 py-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveLineJump({ lineIndex: idx, nonce: Date.now() });
                              previewSectionRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'nearest',
                              });
                            }}
                            className="flex items-start gap-2.5 text-left transition-opacity hover:opacity-80"
                          >
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-[11px] font-semibold text-white tabular-nums">
                              {toBnDigits(idx + 1)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium leading-relaxed text-slate-900">
                                {line.text}
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-slate-500 tabular-nums">
                                {metaParts.join(' · ')}
                              </p>
                            </div>
                          </button>

                          <div className="grid grid-cols-2 gap-1.5 pl-8">
                            <select
                              aria-label={`দৃশ্য ${toBnDigits(idx + 1)} পরিবর্তন করুন`}
                              value={line.sceneId}
                              onChange={(e) =>
                                handleSceneOverride(
                                  line.overrideKey,
                                  idx,
                                  e.target.value as SceneId
                                )
                              }
                              className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none"
                            >
                              {SCENE_CATALOG.map((scene) => (
                                <option key={scene.id} value={scene.id}>
                                  {scene.name}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label={`চরিত্র ${toBnDigits(idx + 1)} পরিবর্তন করুন`}
                              value={line.characterId}
                              onChange={(e) =>
                                handleLineCharacterOverride(
                                  line.overrideKey,
                                  idx,
                                  e.target.value as CharacterId
                                )
                              }
                              className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none"
                            >
                              {CHARACTERS.map((char) => (
                                <option key={char.id} value={char.id}>
                                  {char.name}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label={`কাজ ${toBnDigits(idx + 1)} পরিবর্তন করুন`}
                              value={actionOverrides[line.overrideKey] ?? line.action ?? 'none'}
                              onChange={(e) => {
                                setActionOverrides((prev) => ({
                                  ...prev,
                                  [line.overrideKey]: e.target.value as ActionId,
                                }));
                                invalidateExport();
                              }}
                              className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none"
                            >
                              <option value="none">কাজ: স্বাভাবিক</option>
                              {(Object.keys(ACTION_LABELS_BN) as ActionId[])
                                .filter((id) => id !== 'none')
                                .map((id) => (
                                  <option key={id} value={id}>
                                    কাজ: {ACTION_LABELS_BN[id]}
                                  </option>
                                ))}
                            </select>

                            <div className="flex items-center gap-1.5">
                              <select
                                aria-label={`সহকারী ${toBnDigits(idx + 1)} পরিবর্তন করুন`}
                                value={
                                  coCharOverrides[line.overrideKey] ?? line.coCharacterId ?? 'none'
                                }
                                onChange={(e) => {
                                  setCoCharOverrides((prev) => ({
                                    ...prev,
                                    [line.overrideKey]: e.target.value as CharacterId | 'none',
                                  }));
                                  invalidateExport();
                                }}
                                className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none"
                              >
                                <option value="none">সহকারী: নেই</option>
                                {CHARACTERS.filter((c) => c.id !== line.characterId).map((char) => (
                                  <option key={char.id} value={char.id}>
                                    সহ: {char.name}
                                  </option>
                                ))}
                              </select>

                              {customImages[line.overrideKey] ? (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCustomPhoto(line.overrideKey)}
                                  title="ছবি সরান"
                                  className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <label
                                  title="নিজের ছবি যোগ করুন"
                                  className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      handleCustomPhotoUpload(
                                        line.overrideKey,
                                        e.target.files?.[0]
                                      );
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setActiveTab('style')}
                    className="flex items-center gap-1 text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>সাজসজ্জা</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportClick}
                    disabled={timelineLines.length === 0 || isExporting}
                    className="flex items-center gap-1 text-slate-900 hover:underline disabled:opacity-45"
                  >
                    <span>ভিডিও তৈরি করুন</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* RIGHT: Sticky Live Monitor & Export Dock */}
          <aside className="lg:sticky lg:top-[76px] lg:col-span-6">
            <section
              ref={previewSectionRef}
              className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">লাইভ প্রিভিউ</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {aspectRatio === '16:9' ? '১২৮০×৭২০' : '৭২০×১২৮০'} · ৩০ এফপিএস
                </span>
              </div>

              <StudioPreview
                aspectRatio={aspectRatio}
                lines={timelineLines}
                storyDuration={storyDuration}
                theme={activeTheme}
                defaultCharacter={activeCharacter}
                postSettings={postSettings}
                audioUrl={audioUrl}
                speechEnvelope={audioAnalysis?.envelope}
                customImages={customImages}
                playTrigger={playTrigger}
                activeLineJump={activeLineJump}
                isExporting={isExporting}
              />

              {/* Smart Episode Picker for long videos (> 4 min) */}
              {exportSegments.length > 1 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <label
                    htmlFor="segment-select"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    দীর্ঘ ভিডিওর জন্য পর্ব বেছে নিন
                  </label>
                  <select
                    id="segment-select"
                    value={selectedSegmentId}
                    onChange={(e) => {
                      setSelectedSegmentId(e.target.value);
                      invalidateExport();
                    }}
                    disabled={isExporting}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    {exportSegments.map((seg) => (
                      <option key={seg.id} value={seg.id}>
                        {seg.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Export Actions */}
              <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleExportClick}
                    disabled={timelineLines.length === 0 || isExporting}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-colors hover:opacity-95 active:scale-[0.99] disabled:opacity-45 whitespace-nowrap sm:col-span-2"
                    style={{ backgroundColor: activeTheme.uiPrimary }}
                  >
                    <Film className="h-4 w-4 shrink-0" />
                    <span>ভিডিও তৈরি ও ডাউনলোড</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleThumbnailDownload}
                    disabled={timelineLines.length === 0 || isExporting}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45"
                  >
                    <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>থাম্বনেইল (PNG)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSrtDownload}
                    disabled={timelineLines.length === 0 || isExporting}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>সাবটাইটেল (SRT)</span>
                  </button>
                </div>

                {isExporting ? (
                  <div className="mt-1 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-950">
                      <span>ভিডিও তৈরি হচ্ছে... (ট্যাব বন্ধ করবেন না)</span>
                      <span className="tabular-nums">
                        {toBnDigits(Math.round(exportProgress))}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-amber-200/70">
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{
                          width: `${Math.min(100, Math.max(2, exportProgress))}%`,
                          backgroundColor: activeTheme.uiPrimary,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-amber-900 tabular-nums">
                      <span>
                        {formatBnTime(exportElapsed)} / {formatBnTime(exportTargetDuration)}
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelExport}
                        className="font-semibold text-rose-700 hover:underline"
                      >
                        বাতিল
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="pt-1 text-center text-[11px] text-slate-500">
                    ব্যাকগ্রাউন্ড সুরক্ষা চালু আছে · দীর্ঘ ভিডিওতে স্ক্রিন চালু রাখলে দ্রুত সম্পন্ন হবে।
                  </p>
                )}
              </div>

              {/* Finished Export Video & Download */}
              {exportResult && !isExporting && (
                <div
                  ref={exportResultRef}
                  className="mt-4 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>
                      {exportResult.hasVoice
                        ? 'কণ্ঠস্বরসহ ভিডিও তৈরি সম্পন্ন'
                        : exportResult.hasBgm
                        ? 'আবহসংগীতসহ ভিডিও তৈরি সম্পন্ন'
                        : 'ভিডিও তৈরি সম্পন্ন'}
                    </span>
                  </div>

                  {!exportResult.hasAudio && (
                    <p className="text-xs text-amber-800">
                      {audioBuffer
                        ? 'অডিও ট্র্যাক যুক্ত করা যায়নি — Google Chrome ব্যবহার করে আবার চেষ্টা করুন।'
                        : 'কণ্ঠস্বর বা আবহসংগীত চালু ছিল না, তাই এটি নীরব ভিডিও হিসেবে তৈরি হয়েছে।'}
                    </p>
                  )}

                  <div
                    className={`mx-auto w-full overflow-hidden rounded-lg bg-black ${
                      aspectRatio === '9:16' ? 'max-w-[240px]' : ''
                    }`}
                  >
                    <video
                      src={exportResult.url}
                      controls
                      playsInline
                      className="h-auto w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <a
                      href={exportResult.url}
                      download={downloadFileName}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 active:scale-[0.99]"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span>
                        ডাউনলোড ({exportResult.extension === 'mp4' ? 'MP4' : 'WebM'})
                      </span>
                    </a>
                    {canShareVideo && (
                      <button
                        type="button"
                        onClick={handleShareVideo}
                        className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-400 bg-white px-4 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-50"
                      >
                        <Share2 className="h-4 w-4 shrink-0" />
                        <span>শেয়ার</span>
                      </button>
                    )}
                  </div>

                  <p className="text-center text-xs text-slate-600 tabular-nums sm:text-left">
                    {toBnDigits((exportResult.blob.size / (1024 * 1024)).toFixed(1))} MB
                    {exportResult.hasVoice ? ' · কণ্ঠস্বর' : ''}
                    {exportResult.hasBgm ? ' · আবহসংগীত' : ''}
                    {!exportResult.hasAudio ? ' · নীরব ভিডিও' : ''}
                    {exportResult.segmentLabel ? ` · ${exportResult.segmentLabel}` : ''}
                  </p>
                </div>
              )}
            </section>
          </aside>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <p>গল্প থেকে ভিডিও · বাংলা কার্টুন ভিডিও স্টুডিও</p>
      </footer>

      {voiceReusePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-reuse-title"
          onClick={() => setVoiceReusePrompt(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Bookmark className="h-4 w-4" />
                </span>
                <h2 id="voice-reuse-title" className="text-sm font-bold text-slate-900">
                  {voiceReusePrompt.exactMatch
                    ? 'আগের সংরক্ষিত ভয়েস পাওয়া গেছে!'
                    : 'আগের কণ্ঠ দিয়ে ফ্রিতে বানাবেন?'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setVoiceReusePrompt(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {voiceReusePrompt.exactMatch ? (
              <p className="mb-4 text-xs leading-relaxed text-slate-600">
                এই গল্পের জন্য আগে তৈরি করা{' '}
                <strong className="text-slate-900">
                  “{voiceReusePrompt.exactMatch.voiceLabel}”
                </strong>{' '}
                ভয়েসটি আপনার ব্রাউজারে বিনা খরচে সংরক্ষিত আছে। অনুমতি দিলে ০ খরচে সাথে সাথে সেটিই ব্যবহার হবে; না দিলে স্বাভাবিকভাবে নতুন করে তৈরি হবে।
              </p>
            ) : (
              <p className="mb-4 text-xs leading-relaxed text-slate-600">
                আপনার আগে ব্যবহার করা{' '}
                <strong className="text-slate-900">
                  “{voiceReusePrompt.savedProfile?.voiceLabel}”
                </strong>{' '}
                কণ্ঠস্বরটি মনে রাখা হয়েছে। অনুমতি দিলে ওই কণ্ঠেই সম্পূর্ণ ফ্রিতে (০ ক্রেডিট) তৈরি হবে; না দিলে এখনকার সেটিং অনুযায়ী স্বাভাবিকভাবে তৈরি হবে।
              </p>
            )}

            <div className="flex flex-col gap-2">
              {voiceReusePrompt.exactMatch ? (
                <button
                  type="button"
                  onClick={handleUseSavedExactVoice}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  <span>হ্যাঁ, আগের ভয়েসটিই ব্যবহার করুন (০ খরচ)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleUseSavedProfileFree}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  <span>
                    হ্যাঁ, আগের “{voiceReusePrompt.savedProfile?.voiceLabel}” কণ্ঠে ফ্রিতে বানান
                  </span>
                </button>
              )}

              {voiceReusePrompt.exactMatch && voiceReusePrompt.savedProfile && (
                <button
                  type="button"
                  onClick={handleUseSavedProfileFree}
                  className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
                >
                  <span>
                    আগের “{voiceReusePrompt.savedProfile.voiceLabel}” কণ্ঠে নতুন করে ফ্রিতে বানান
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDeclineReuseGenerateNormal}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>না, স্বাভাবিকভাবে নতুন তৈরি করুন</span>
              </button>
            </div>

            <label className="mt-3 flex cursor-pointer items-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
              <input
                type="checkbox"
                checked={askReuseVoice}
                onChange={(e) => handleToggleAskReuse(e.target.checked)}
                className="h-3.5 w-3.5 accent-slate-900"
              />
              <span>পরবর্তীতে ভয়েস বানানোর আগেও এভাবে অনুমতি চাইবেন</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
