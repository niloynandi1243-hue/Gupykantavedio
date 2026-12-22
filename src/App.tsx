import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  MonitorPlay,
  Music,
  Play,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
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
  VoicePace,
} from './types';
import { CHARACTER_MAP, CHARACTERS, SAMPLE_STORY, THEME_MAP, THEMES } from './data/themes';
import {
  analyzeAudioFile,
  buildExportSegments,
  buildStoryTimeline,
  formatBnTime,
  makeLineOverrideKey,
  MAX_VIDEO_DURATION_SEC,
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
  detectEmotionLocal,
  EMOTION_LABELS_BN,
  generateStoryAiVoice,
  SPEAKER_LABELS_BN,
  speakBengaliBrowser,
  stopBrowserSpeech,
  VOICE_PACE_OPTIONS,
} from './utils/aiVoice';
import { StudioPreview } from './components/StudioPreview';
import { CharacterThumbnail } from './components/CharacterThumbnail';
import { MicRecorder } from './components/MicRecorder';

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
  subtitleStyle: 'viral_pop',
  explainerMode: false,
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
    typeof initialDraft.storyText === 'string' ? initialDraft.storyText : SAMPLE_STORY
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
  const [voiceProviderLabel, setVoiceProviderLabel] = useState<string | null>(null);
  const [downloadingVoiceId, setDownloadingVoiceId] = useState<AiVoicePresetId | 'all' | null>(null);
  const [quickDlVoiceId, setQuickDlVoiceId] = useState<AiVoicePresetId>('Kore');

  // Standalone offline BGM WAV download state
  const [bgmDownloadDur, setBgmDownloadDur] = useState<number>(180);
  const [isRenderingBgm, setIsRenderingBgm] = useState<boolean>(false);

  // Mobile-safe persistent standalone download card (never revokes Blob URL after 4s)
  const [savedDownload, setSavedDownload] = useState<SavedDownload | null>(null);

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
  const audioUrlRef = useRef<string | null>(null);
  const exportUrlRef = useRef<string | null>(null);
  const savedDownloadUrlRef = useRef<string | null>(null);

  audioUrlRef.current = audioUrl;
  exportUrlRef.current = exportResult?.url ?? null;
  savedDownloadUrlRef.current = savedDownload?.url ?? null;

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
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [storyText, aspectRatio, characterId, themeId, sceneOverrides, characterOverrides, postSettings]);

  // Clean up blob URLs strictly on unmount
  useEffect(() => {
    return () => {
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

  // Editing story preserves stable text-keyed manual overrides!
  const handleStoryChange = (value: string) => {
    setStoryText(value);
    invalidateExport();
    setErrorMsg(null);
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
    invalidateExport();
    setErrorMsg(null);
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

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadAudioBlob(file, file.name);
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
      const { directions, hookText, quiz } = await analyzeStoryWithAI(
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

  const handleGenerateAiVoice = async () => {
    if (splitLines.length === 0) {
      setErrorMsg('অটো ভয়েস তৈরি করার আগে অনুগ্রহ করে একটি বাংলা গল্প লিখুন।');
      return;
    }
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
      const { blob, voiceLabel, chunkAnchors, voiceProvider } = await generateStoryAiVoice({
        lines: splitLines,
        lineMeta,
        voiceId: aiVoiceId,
        voicePace,
        signal: controller.signal,
        onProgress: (done, total) => setVoiceProgress({ done, total }),
      });
      setVoiceProviderLabel(
        voiceProvider === 'gemini'
          ? 'Gemini AI আবেগঘন কণ্ঠ'
          : voiceProvider === 'neural_free'
          ? 'ফ্রি Neural বাংলা কণ্ঠ (সীমাহীন ব্যাকআপ)'
          : 'ফ্রি বাংলা ব্যাকআপ কণ্ঠ (সীমাহীন)'
      );
      await loadAudioBlob(blob, voiceLabel, chunkAnchors, snapshot);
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
      const { blob, voiceProvider } = await generateStoryAiVoice({
        lines: splitLines,
        lineMeta,
        voiceId: targetVoiceId,
        voicePace,
        signal: controller.signal,
        onProgress: (done, total) => setVoiceProgress({ done, total }),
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
          signal: controller.signal,
          onProgress: () => {},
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

  return (
    <div
      className="min-h-screen text-slate-900 transition-colors duration-300"
      style={{ backgroundColor: activeTheme.uiBg }}
    >
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 sm:text-xl"
            style={{ color: activeTheme.uiPrimary }}
          >
            গল্প থেকে ভিডিও
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#story-editor" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              ১. গল্প
            </a>
            <a href="#post-studio" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              ২. মিউজিক ও পোস্ট
            </a>
            <a href="#scene-list" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              ৩. দৃশ্য ও কাজ
            </a>
          </nav>

          <button
            type="button"
            onClick={handlePreviewClick}
            disabled={isExporting}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition-transform active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0"
            style={{ backgroundColor: activeTheme.uiPrimary }}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>প্রিভিউ</span>
          </button>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-4 pb-16 pt-5 sm:px-6 sm:pt-7">
        <section className="mb-6 flex flex-col gap-1.5">
          <h1
            className="text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            বাংলা গল্প পেস্ট করলেই পোস্ট-রেডি কার্টুন ভিডিও
          </h1>
          <p className="text-sm text-slate-600 sm:text-base">
            ৩৩+ বাস্তব কাজ · ৩৮টি দৃশ্য · ১৬টি কণ্ঠ · আনলিমিটেড মিউজিক ডাউনলোড · সর্বোচ্চ ২০ মিনিট
          </p>
        </section>

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="বার্তা বন্ধ করুন"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-700 hover:bg-rose-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN */}
          <div className="flex flex-col gap-5 lg:col-span-6">
            {/* Step 1: Story Textarea */}
            <section
              id="story-editor"
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                  ১. আপনার গল্প লিখুন বা পেস্ট করুন
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors hover:bg-slate-100 whitespace-nowrap"
                    style={{ color: activeTheme.uiPrimary }}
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
                    className="min-h-[36px] rounded-lg bg-teal-50 px-2.5 text-xs font-bold text-teal-800 transition-colors hover:bg-teal-100 whitespace-nowrap"
                  >
                    বিজ্ঞান / DVM নমুনা
                  </button>
                  {storyText && (
                    <button
                      type="button"
                      onClick={handleClearStory}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-rose-600 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>মুছুন</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Optional Visual Mode Switch: Free Browser Cartoon vs Custom/AI Photo */}
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVisualMode('cartoon')}
                    className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition-all ${
                      visualMode === 'cartoon'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ব্রাউজার কার্টুন (ফ্রি · ৩৩+ কাজ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisualMode('custom_photo')}
                    className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition-all ${
                      visualMode === 'custom_photo'
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    নিজের ছবি আপলোড (ফ্রি)
                  </button>
                </div>
                {visualMode === 'custom_photo' && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
                    <p className="text-[11px] leading-relaxed text-teal-900">
                      প্রতিটি লাইনের পাশে ছবির আইকন দিয়ে নিজের বা যেকোনো তৈরি ছবি বসাতে পারবেন (১০০% ফ্রি)। বিল্ট-ইন সার্ভার AI ইমেজ জেনারেশন চালু করতে পেইড API কী লাগে।
                    </p>
                    <a
                      href="#scene-list"
                      className="shrink-0 rounded-lg bg-teal-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-teal-800"
                    >
                      নিচে ছবি বসান ↓
                    </a>
                  </div>
                )}
              </div>

              {/* 1-tap Science / DVM Explainer Mode toggle */}
              <label className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/75 px-3 py-2.5">
                <div>
                  <p className="text-xs font-bold text-teal-950">
                    বিজ্ঞান / DVM সহজ ব্যাখ্যা মোড (GAU)
                  </p>
                  <p className="text-[11px] text-teal-800">
                    ডাঃ কান্ত, কোষ/ভ্যাকসিন/অ্যানাটমি দৃশ্য ও মূল পয়েন্ট ব্যাজ অটো চালু হবে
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
                  className="h-5 w-5 rounded accent-teal-600"
                />
              </label>

              <textarea
                ref={storyTextareaRef}
                value={storyText}
                onChange={(e) => handleStoryChange(e.target.value)}
                rows={7}
                placeholder="উদাহরণ: রাফি (কান্নাভেজা কণ্ঠে): আমি আর পারছি না... অথবা [ধীরে ও স্পষ্ট] ভ্যাকসিন শরীরে রোগপ্রতিরোধ তৈরি করে।"
                className="w-full resize-y rounded-xl border border-slate-300 bg-slate-50/70 p-3.5 text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-200"
              />

              {/* 1-tap inline acting-direction & speaker helper chips */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  '(হেসে)',
                  '(কান্নাভেজা কণ্ঠে)',
                  '(ফিসফিস করে)',
                  '(রাগান্বিত হয়ে)',
                  '(অবাক হয়ে)',
                  '(আক্ষেপ করে)',
                  '[ধীরে ও স্পষ্ট]',
                  '[ব্যাখ্যা করে]',
                  '[বিরতি]',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      const el = storyTextareaRef.current;
                      const start = el?.selectionStart ?? storyText.length;
                      const end = el?.selectionEnd ?? storyText.length;
                      const prefix = start > 0 && !/[\s\n]/.test(storyText[start - 1]) ? ' ' : '';
                      const suffix = end < storyText.length && !/[\s\n]/.test(storyText[end]) ? ' ' : ' ';
                      const next =
                        storyText.slice(0, start) + prefix + chip + suffix + storyText.slice(end);
                      handleStoryChange(next);
                      requestAnimationFrame(() => {
                        if (el) {
                          const pos = start + prefix.length + chip.length + suffix.length;
                          el.focus();
                          el.setSelectionRange(pos, pos);
                        }
                      });
                    }}
                    className="rounded-lg border border-indigo-200 bg-indigo-50/80 px-2 py-1 text-[11px] font-bold text-indigo-800 transition-colors hover:bg-indigo-100 active:scale-[0.97]"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                টিপস: <span className="font-semibold text-slate-700">রাফি (কান্নাভেজা কণ্ঠে): আমি আর পারছি না...</span> — ব্র্যাকেটের নির্দেশনা কণ্ঠে পড়া হবে না, অভিনয় ও আবেগে রূপ নেবে!
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                <span className={isOverMaxDuration ? 'font-bold text-rose-600' : ''}>
                  {toBnDigits(timelineLines.length)}টি দৃশ্য · মোট সময়{' '}
                  {formatBnTime(totalDuration)} / ২০:০০
                </span>
                <span>{toBnDigits(storyText.length)} অক্ষর</span>
              </div>

              <button
                type="button"
                onClick={handleAnalyzeStory}
                disabled={splitLines.length === 0 || isAnalyzingStory || isGeneratingVoice || isExporting}
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 px-3 text-xs font-bold transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 sm:text-sm"
                style={{
                  borderColor: `${activeTheme.uiPrimary}66`,
                  color: activeTheme.uiPrimary,
                  backgroundColor: `${activeTheme.uiAccentSoft}`,
                }}
              >
                {isAnalyzingStory ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>গল্প বুঝে দৃশ্য, চরিত্র ও আবেগ সাজানো হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>গল্প বুঝে অটো দৃশ্য, চরিত্র ও আবেগ সাজাও</span>
                  </>
                )}
              </button>
              {aiDirectionsSnapshot === storyText.trim() && Object.keys(aiDirections).length > 0 && (
                <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5">
                  <p className="flex items-center justify-center gap-1 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      AI অনুযায়ী {toBnDigits(Object.keys(aiDirections).length)}টি লাইনের দৃশ্য, চরিত্র ও কাজ সাজানো হয়েছে! (ক্লিক করে দেখুন)
                    </span>
                  </p>
                  <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                    {timelineLines.slice(0, 6).map((line, i) => {
                      const charName = CHARACTER_MAP[line.characterId]?.name ?? line.characterId;
                      const sceneName = SCENE_META_MAP[line.sceneId]?.name ?? line.sceneId;
                      const actLabel = line.action && line.action !== 'none' ? ACTION_LABELS_BN[line.action] : '';
                      return (
                        <button
                          key={line.overrideKey}
                          type="button"
                          onClick={() => {
                            setActiveLineJump({ lineIndex: i, nonce: Date.now(), autoPlay: true });
                            previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }}
                          className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-800 transition-colors hover:bg-emerald-100"
                        >
                          {toBnDigits(i + 1)}. {charName} · {sceneName}
                          {actLabel ? ` · ${actLabel}` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Step 2: Auto Bengali AI Voice, MP3 Upload OR In-App Mic Recorder */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                  ২. কণ্ঠস্বর (অটো বাংলা AI ভয়েস / MP3 / রেকর্ড)
                </h2>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                onChange={handleAudioUpload}
                className="hidden"
                id="audio-upload-input"
              />

              {!audioFileName ? (
                <div className="flex flex-col gap-3">
                  {/* 1-click AI Bengali Voice Generator (baked into downloaded MP4/WebM!) */}
                  <div
                    className="flex flex-col gap-3 rounded-xl border-2 p-3.5"
                    style={{
                      borderColor: `${activeTheme.uiPrimary}55`,
                      backgroundColor: activeTheme.uiAccentSoft,
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <Sparkles
                        className="mt-0.5 h-5 w-5 shrink-0"
                        style={{ color: activeTheme.uiPrimary }}
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          গল্প থেকে অটো বাংলা ভয়েস (ডাউনলোড ভিডিওতে থাকবে)
                        </p>
                        <p className="text-xs text-slate-600">
                          এক ক্লিকে পুরো গল্পের স্বাভাবিক বাংলা কণ্ঠ তৈরি হয়ে দৃশ্য, ঠোঁট নড়াচড়া ও ভিডিওর সাথে নিজেই মিলে যাবে
                        </p>
                      </div>
                    </div>

                    {/* Voice Pace Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2">
                      <span className="text-xs font-bold text-slate-700">কথার গতি:</span>
                      <div className="flex items-center gap-1.5">
                        {VOICE_PACE_OPTIONS.map((opt) => {
                          const active = voicePace === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isGeneratingVoice || isAnalyzingStory || isExporting}
                              onClick={() => setVoicePace(opt.id)}
                              className={`min-h-[32px] rounded-lg px-3 text-xs font-bold transition-all active:scale-[0.97] ${
                                active
                                  ? 'text-white shadow-sm'
                                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                              style={active ? { backgroundColor: activeTheme.uiPrimary } : undefined}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid max-h-[300px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
                      {AI_VOICE_PRESETS.map((preset) => {
                        const selected = preset.id === aiVoiceId;
                        const spanFull = Boolean(preset.isAutoCast);
                        const isThisDl = downloadingVoiceId === preset.id;
                        return (
                          <div
                            key={preset.id}
                            className={`flex min-h-[50px] items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 transition-all ${
                              spanFull ? 'col-span-2 border-2' : ''
                            } ${
                              selected
                                ? 'bg-white shadow-sm'
                                : 'border-slate-200/90 bg-white/65 hover:bg-white'
                            }`}
                            style={
                              selected ? { borderColor: activeTheme.uiPrimary } : undefined
                            }
                          >
                            <button
                              type="button"
                              disabled={isGeneratingVoice || isAnalyzingStory || isExporting}
                              onClick={() => setAiVoiceId(preset.id)}
                              className="flex min-w-0 flex-1 flex-col items-start justify-center text-left disabled:opacity-55"
                            >
                              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                {spanFull && (
                                  <Sparkles
                                    className="h-3.5 w-3.5 shrink-0"
                                    style={{ color: activeTheme.uiPrimary }}
                                  />
                                )}
                                <span className="truncate">{preset.label}</span>
                              </span>
                              <span className="truncate text-[10.5px] text-slate-600">{preset.desc}</span>
                            </button>
                            <button
                              type="button"
                              title={`${preset.label} কণ্ঠে সরাসরি WAV ডাউনলোড (ভিডিও ছাড়া)`}
                              aria-label={`${preset.label} ডাউনলোড`}
                              disabled={
                                splitLines.length === 0 ||
                                isGeneratingVoice ||
                                isAnalyzingStory ||
                                isExporting
                              }
                              onClick={() => handleDownloadVoiceOnly(preset.id)}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-45"
                            >
                              {isThisDl ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {!isGeneratingVoice ? (
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={handleGenerateAiVoice}
                          disabled={
                            splitLines.length === 0 ||
                            isAnalyzingAudio ||
                            isAnalyzingStory ||
                            isExporting
                          }
                          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-sm transition-transform active:scale-[0.98] disabled:opacity-50"
                          style={{ backgroundColor: activeTheme.uiPrimary }}
                        >
                          <Sparkles className="h-4.5 w-4.5 shrink-0" />
                          <span>
                            {aiVoiceId === 'auto'
                              ? 'ভয়েস তৈরি করুন (অটো চরিত্র · ভিডিওসহ)'
                              : 'ভয়েস তৈরি করুন (ভিডিওতে ব্যবহার করুন)'}
                          </span>
                        </button>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadVoiceOnly(aiVoiceId)}
                            disabled={
                              splitLines.length === 0 ||
                              isAnalyzingAudio ||
                              isAnalyzingStory ||
                              isExporting
                            }
                            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3 text-xs font-bold text-emerald-900 shadow-sm transition-colors hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                            <span>সরাসরি ভয়েস ডাউনলোড (WAV)</span>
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
                            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3 text-xs font-bold text-indigo-900 shadow-sm transition-colors hover:bg-indigo-100 disabled:opacity-50"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                            <span>সব {toBnDigits(AI_VOICE_PRESETS.length)}টি কণ্ঠ ডাউনলোড (ZIP)</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-xl bg-white/90 p-3">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                          <span className="flex items-center gap-1.5">
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            <span>
                              {voiceStatusLabel ||
                                `ভয়েস তৈরি হচ্ছে (${toBnDigits(voiceProgress.done)}/${toBnDigits(
                                  Math.max(1, voiceProgress.total)
                                )} অংশ)...`}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={handleCancelAiVoice}
                            className="font-semibold text-rose-600 hover:underline"
                          >
                            বাতিল
                          </button>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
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

                    {/* Always-Free Unlimited In-Browser Bengali Voice Preview */}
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
                            setErrorMsg('আপনার ব্রাউজারে বাংলা ভয়েস রিডার চালু নেই। মাইক রেকর্ড বা MP3 আপলোড ব্যবহার করুন।');
                          }
                        }
                      }}
                      className={`flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                        isBrowserSpeaking
                          ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Volume2 className="h-4 w-4 shrink-0" />
                      <span>
                        {isBrowserSpeaking
                          ? 'ফ্রি ব্রাউজার কণ্ঠ থামান'
                          : 'ফ্রি বাংলা কণ্ঠে শুনুন (সীমাহীন · অফলাইন)'}
                      </span>
                    </button>

                    <p className="text-[11px] leading-relaxed text-emerald-800 font-medium">
                      ✓ অটো ব্যাকআপ চালু: Gemini-এর দৈনিক সীমা শেষ হলেও অটোমেটিক <strong>ফ্রি Neural বাংলা কণ্ঠ (সীমাহীন)</strong> দিয়ে ভিডিও ও WAV ভয়েস তৈরি হবে!
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>অথবা নিজের অডিও ব্যবহার করুন</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>

                  <label
                    htmlFor="audio-upload-input"
                    className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80 px-4 py-3.5 text-center transition-colors hover:border-slate-400 hover:bg-slate-50"
                  >
                    {isAnalyzingAudio ? (
                      <>
                        <RefreshCw className="h-5 w-5 animate-spin text-slate-600" />
                        <span className="text-sm font-semibold text-slate-700">
                          অডিও বিশ্লেষণ করা হচ্ছে...
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-5 w-5" style={{ color: activeTheme.uiPrimary }} />
                        <span className="text-sm font-semibold text-slate-800">
                          MP3 বা অডিও ফাইল আপলোড করুন (সর্বোচ্চ ২০ মিনিট)
                        </span>
                      </>
                    )}
                  </label>

                  <MicRecorder
                    accentColor={activeTheme.uiPrimary}
                    scriptLines={splitLines}
                    disabled={isAnalyzingAudio || isGeneratingVoice || isExporting}
                    onRecorded={(blob, name) => loadAudioBlob(blob, name)}
                    onError={(msg) => setErrorMsg(msg)}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Volume2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {audioFileName}
                        </p>
                        <p className="text-xs text-emerald-800 tabular-nums">
                          দৈর্ঘ্য: {formatBnTime(audioAnalysis?.duration ?? 0)} ·{' '}
                          {toBnDigits(audioAnalysis?.pauses.length ?? 0)}টি বিরতি শনাক্ত
                          {voiceProviderLabel ? ` · ${voiceProviderLabel}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveAudio}
                      className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <X className="h-4 w-4" />
                      <span>সরান</span>
                    </button>
                  </div>

                  {audioAnalysis && audioAnalysis.waveform.length > 0 && (
                    <div
                      className="flex h-10 items-center gap-[2px] overflow-hidden rounded-lg bg-white/80 px-2"
                      aria-hidden="true"
                    >
                      {audioAnalysis.waveform.map((peak, i) => (
                        <div
                          key={i}
                          className="flex-1 rounded-full"
                          style={{
                            height: `${Math.max(12, Math.round(peak * 100))}%`,
                            backgroundColor: activeTheme.uiPrimary,
                            opacity: 0.72,
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {audioStorySnapshot !== null && audioStorySnapshot !== storyText.trim() && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        গল্পের লেখা পরিবর্তন করেছেন — সঠিক লাইন ও দৃশ্য সিঙ্ক পেতে অডিওটি সরিয়ে নতুন করে ভয়েস তৈরি করুন বা আপলোড করুন।
                      </span>
                    </div>
                  )}

                  {audioUrl && (
                    <audio
                      controls
                      preload="metadata"
                      src={audioUrl}
                      className="h-10 w-full rounded-lg"
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {audioUrl && (
                      <a
                        href={audioUrl}
                        download={`golpo-voice-${VOICE_ASCII_SLUGS[aiVoiceId] ?? 'audio'}.wav`}
                        className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 active:scale-[0.98]"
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
                          className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-500 bg-white px-3.5 text-xs font-bold text-emerald-900 shadow-sm transition-colors hover:bg-emerald-50"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>শেয়ার / ফোনে সেভ</span>
                        </button>
                      )}
                    {audioBuffer && (
                      <button
                        type="button"
                        onClick={handleDownloadVoiceWithBgm}
                        disabled={isRenderingBgm}
                        className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-400 bg-white px-3.5 text-xs font-bold text-emerald-900 shadow-sm transition-colors hover:bg-emerald-50 disabled:opacity-50"
                      >
                        {isRenderingBgm ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Music className="h-3.5 w-3.5" />
                        )}
                        <span>ভয়েস + মিউজিক (WAV)</span>
                      </button>
                    )}
                    <label
                      htmlFor="audio-upload-input"
                      className="cursor-pointer px-2 text-xs font-semibold underline decoration-emerald-500/60 underline-offset-4 text-emerald-800"
                    >
                      অন্য অডিও ফাইল দিন
                    </label>
                  </div>

                  {/* Download ANY other Bengali voice or ALL 16 voices as ZIP without removing loaded audio */}
                  <div className="flex flex-col gap-2 rounded-xl border border-indigo-200 bg-white/85 p-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <select
                        aria-label="অন্য বাংলা কণ্ঠ বেছে নিন"
                        value={quickDlVoiceId}
                        onChange={(e) => setQuickDlVoiceId(e.target.value as AiVoicePresetId)}
                        disabled={isGeneratingVoice}
                        className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 focus:outline-none"
                      >
                        {AI_VOICE_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} ({p.desc})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isGeneratingVoice || splitLines.length === 0}
                        onClick={() => handleDownloadVoiceOnly(quickDlVoiceId)}
                        className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>ডাউনলোড</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isGeneratingVoice || splitLines.length === 0}
                      onClick={handleDownloadAllVoicesZip}
                      className="flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-lg bg-indigo-700 px-2.5 text-[11px] font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>সব {toBnDigits(AI_VOICE_PRESETS.length)}টি (ZIP)</span>
                    </button>
                  </div>

                  {isGeneratingVoice && (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white/95 px-3 py-2 text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          {voiceStatusLabel ||
                            `তৈরি হচ্ছে (${toBnDigits(voiceProgress.done)}/${toBnDigits(
                              Math.max(1, voiceProgress.total)
                            )})...`}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelAiVoice}
                        className="text-rose-600 hover:underline"
                      >
                        বাতিল
                      </button>
                    </div>
                  )}
                </div>
              )}

              {savedDownload && (
                <div
                  ref={savedDownloadCardRef}
                  className="mt-3 flex flex-col gap-2.5 rounded-xl border-2 border-emerald-400 bg-emerald-50 p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>ফোনে সেভ করার জন্য প্রস্তুত!</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs font-semibold text-emerald-900">
                        {savedDownload.label} · {formatFileSizeBn(savedDownload.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDismissSavedDownload}
                      aria-label="বন্ধ করুন"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-100"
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
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-800 active:scale-[0.98]"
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
                        className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-600 bg-white px-4 text-xs font-extrabold text-emerald-900 shadow-sm transition-colors hover:bg-emerald-100 active:scale-[0.98]"
                      >
                        <Share2 className="h-4 w-4 shrink-0" />
                        <span>শেয়ার / ফোনে সেভ</span>
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] leading-relaxed text-emerald-900">
                    ডাউনলোড শুরু না হলে <strong>শেয়ার / ফোনে সেভ</strong> চাপুন (Drive/Files-এ সেভ করুন) অথবা উপরের প্লেয়ারের (⋮) থেকে Download দিন।
                  </p>
                </div>
              )}

              {!audioFileName && (
                <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-slate-600">
                  <VolumeX className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>
                    ভয়েসসহ ভিডিও ডাউনলোড করতে উপরের <strong>অটো বাংলা ভয়েস</strong> বাটনে চাপুন (অথবা MP3/রেকর্ড দিন)।
                  </span>
                </p>
              )}
            </section>

            {/* Step 3: Auto Background Music & Post-Ready Settings */}
            <section
              id="post-studio"
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                  <Music className="h-5 w-5" style={{ color: activeTheme.uiPrimary }} />
                  <span>৩. অটো আবহসংগীত ও পোস্ট সেটিংস</span>
                </h2>
              </div>

              {/* BGM Controls */}
              <div className="mb-5 flex flex-col gap-3 rounded-xl bg-slate-50/90 p-3.5">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      স্বয়ংক্রিয় আবহসংগীত (BGM)
                    </p>
                    <p className="text-xs text-slate-500">
                      কণ্ঠস্বর এলে মিউজিক নিজেই আস্তে হয়ে যাবে
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={postSettings.bgmEnabled}
                    onChange={(e) => updatePostSettings({ bgmEnabled: e.target.checked })}
                    className="h-5 w-5 rounded accent-amber-600"
                    style={{ accentColor: activeTheme.uiPrimary }}
                  />
                </label>

                {postSettings.bgmEnabled && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        মিউজিকের ধরন
                      </label>
                      <select
                        value={postSettings.bgmMood}
                        onChange={(e) =>
                          updatePostSettings({ bgmMood: e.target.value as BgmMood })
                        }
                        className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
                      >
                        {BGM_MOOD_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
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
                        className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200"
                        style={{ accentColor: activeTheme.uiPrimary }}
                      />
                    </div>
                  </div>
                )}

                {/* Standalone Unlimited-Length Offline Background Music Downloader */}
                <div className="mt-1 flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-indigo-950">
                      আলাদা ব্যাকগ্রাউন্ড মিউজিক ডাউনলোড (WAV · অফলাইন)
                    </p>
                    <p className="text-[11px] text-indigo-800">
                      যেকোনো দৈর্ঘ্যের মিউজিক ব্রাউজারেই তৈরি হবে — ইন্টারনেট বা সার্ভার ছাড়াই!
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label="মিউজিকের দৈর্ঘ্য"
                      value={bgmDownloadDur}
                      onChange={(e) => setBgmDownloadDur(Number(e.target.value))}
                      className="min-h-[38px] rounded-lg border border-indigo-200 bg-white px-2 text-xs font-bold text-slate-800 focus:outline-none"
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
                      className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      {isRenderingBgm ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>মিউজিক ডাউনলোড</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Intro / Viral Hook / SFX / Subtitle Style / Outro / Watermark */}
              <div className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl bg-slate-50/90 p-3.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold text-slate-800">
                  <span>বাস্তব সাউন্ড ইফেক্ট (SFX)</span>
                  <input
                    type="checkbox"
                    checked={postSettings.sfxEnabled}
                    onChange={(e) => updatePostSettings({ sfxEnabled: e.target.checked })}
                    className="h-4.5 w-4.5 rounded"
                    style={{ accentColor: activeTheme.uiPrimary }}
                  />
                </label>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">সাবটাইটেল স্টাইল</span>
                  <select
                    value={postSettings.subtitleStyle}
                    onChange={(e) =>
                      updatePostSettings({
                        subtitleStyle: e.target.value as PostSettings['subtitleStyle'],
                      })
                    }
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value="viral_pop">ভাইরাল পপ-আপ শব্দ</option>
                    <option value="classic">ক্লাসিক কারাওকে</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-3.5">
                <div>
                  <label htmlFor="hook-input" className="mb-1.5 block text-xs font-bold text-slate-800">
                    প্রথম ৩ সেকেন্ডের হুক লাইন (Facebook / YouTube Reels)
                  </label>
                  <input
                    id="hook-input"
                    type="text"
                    value={postSettings.hookText}
                    onChange={(e) => updatePostSettings({ hookText: e.target.value })}
                    placeholder="যেমন: জানেন কি ভ্যাকসিন শরীরে কীভাবে কাজ করে?"
                    className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="story-title-input" className="text-xs font-bold text-slate-800">
                      গল্পের শিরোনাম (ইন্ট্রো কার্ড ও থাম্বনেইল)
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={postSettings.showIntro}
                        onChange={(e) => updatePostSettings({ showIntro: e.target.checked })}
                        style={{ accentColor: activeTheme.uiPrimary }}
                      />
                      <span>ইন্ট্রো দেখাও</span>
                    </label>
                  </div>
                  <input
                    id="story-title-input"
                    type="text"
                    value={postSettings.title}
                    onChange={(e) => updatePostSettings({ title: e.target.value })}
                    placeholder="যেমন: গ্রামের ছোট্ট স্বপ্ন"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="outro-text-input" className="text-xs font-bold text-slate-800">
                      সমাপ্তি বার্তা (আউটরো কার্ড)
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={postSettings.showOutro}
                        onChange={(e) => updatePostSettings({ showOutro: e.target.checked })}
                        style={{ accentColor: activeTheme.uiPrimary }}
                      />
                      <span>আউটরো দেখাও</span>
                    </label>
                  </div>
                  <input
                    id="outro-text-input"
                    type="text"
                    value={postSettings.outroText}
                    onChange={(e) => updatePostSettings({ outroText: e.target.value })}
                    placeholder="ভালো লাগলে লাইক, শেয়ার ও ফলো করুন!"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="channel-input" className="mb-1.5 block text-xs font-bold text-slate-800">
                    চ্যানেল বা পেজের নাম (ওয়াটারমার্ক — ঐচ্ছিক)
                  </label>
                  <input
                    id="channel-input"
                    type="text"
                    value={postSettings.channelName}
                    onChange={(e) => updatePostSettings({ channelName: e.target.value })}
                    placeholder="যেমন: বাংলা গল্পঘর"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Optional Interactive 1-Question Quiz End-Card */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-900">
                      শেষে ১-প্রশ্নের কুইজ কার্ড (কমেন্ট বাড়াতে)
                    </span>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-amber-900">
                      <input
                        type="checkbox"
                        checked={Boolean(postSettings.showQuiz)}
                        onChange={(e) => updatePostSettings({ showQuiz: e.target.checked })}
                        style={{ accentColor: activeTheme.uiPrimary }}
                      />
                      <span>কুইজ দেখাও</span>
                    </label>
                  </div>
                  {postSettings.showQuiz && (
                    <div className="mt-2.5 space-y-2">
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
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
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
                              style={{ accentColor: '#16a34a' }}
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
                              className="min-h-[36px] w-full rounded-lg border border-amber-200 bg-white px-2.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Step 4: Size, Default Character & Color Theme */}
            <section
              id="style-picker"
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="mb-5">
                <h2 className="mb-2.5 text-base font-bold text-slate-900 sm:text-lg">
                  ৪. ভিডিওর মাপ, চরিত্র ও থিম
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleAspectRatioChange('16:9')}
                    className={`flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-all active:scale-[0.98] ${
                      aspectRatio === '16:9'
                        ? 'text-slate-900 shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                    style={
                      aspectRatio === '16:9'
                        ? {
                            borderColor: activeTheme.uiPrimary,
                            backgroundColor: activeTheme.uiAccentSoft,
                          }
                        : undefined
                    }
                  >
                    <MonitorPlay className="h-5 w-5 shrink-0" />
                    <div className="text-left leading-tight">
                      <div className="whitespace-nowrap">১৬:৯</div>
                      <div className="text-[11px] font-medium opacity-75 tabular-nums">
                        ১২৮০×৭২০
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAspectRatioChange('9:16')}
                    className={`flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-all active:scale-[0.98] ${
                      aspectRatio === '9:16'
                        ? 'text-slate-900 shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                    style={
                      aspectRatio === '9:16'
                        ? {
                            borderColor: activeTheme.uiPrimary,
                            backgroundColor: activeTheme.uiAccentSoft,
                          }
                        : undefined
                    }
                  >
                    <Smartphone className="h-5 w-5 shrink-0" />
                    <div className="text-left leading-tight">
                      <div className="whitespace-nowrap">৯:১৬</div>
                      <div className="text-[11px] font-medium opacity-75 tabular-nums">
                        ৭২০×১২৮০
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="mb-5">
                <h3 className="mb-1 text-sm font-bold text-slate-800">
                  মূল চরিত্র বাছাই করুন
                </h3>
                <p className="mb-2.5 text-xs text-slate-500">
                  গল্প অনুযায়ী মিনা, দাদু, রাফি বা ডাঃ কান্ত (DVM) নিজেই বদলে যাবে
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {CHARACTERS.map((char) => {
                    const isSelected = char.id === characterId;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => handleCharacterChange(char.id)}
                        className={`flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 text-center transition-all active:scale-[0.97] ${
                          isSelected
                            ? 'shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                        style={
                          isSelected
                            ? {
                                borderColor: activeTheme.uiPrimary,
                                backgroundColor: activeTheme.uiAccentSoft,
                              }
                            : undefined
                        }
                      >
                        <CharacterThumbnail
                          character={char}
                          bgColor={isSelected ? '#ffffff' : activeTheme.uiBg}
                          outlineColor={activeTheme.outline}
                          selected={isSelected}
                        />
                        <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                          {char.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="mb-2.5 text-sm font-bold text-slate-800">
                  রঙের থিম বেছে নিন
                </h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {THEMES.map((th) => {
                    const isSelected = th.id === themeId;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => handleThemeChange(th.id)}
                        className={`flex min-h-[64px] flex-col items-start justify-between rounded-xl border-2 p-2.5 text-left transition-all active:scale-[0.97] ${
                          isSelected
                            ? 'shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                        style={
                          isSelected
                            ? { borderColor: th.uiPrimary, backgroundColor: th.uiAccentSoft }
                            : undefined
                        }
                      >
                        <div className="flex w-full gap-1 overflow-hidden rounded-md">
                          <span className="h-3.5 flex-1" style={{ backgroundColor: th.skyTop }} />
                          <span className="h-3.5 flex-1" style={{ backgroundColor: th.sun }} />
                          <span className="h-3.5 flex-1" style={{ backgroundColor: th.grass }} />
                          <span className="h-3.5 flex-1" style={{ backgroundColor: th.uiPrimary }} />
                        </div>
                        <span className="mt-1.5 text-xs font-bold text-slate-900 whitespace-nowrap">
                          {th.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Preview, Export & Extras */}
          <div className="flex flex-col gap-5 lg:sticky lg:top-20 lg:col-span-6">
            <section
              ref={previewSectionRef}
              className="scroll-mt-20 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                  লাইভ প্রিভিউ
                </h2>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {aspectRatio === '16:9' ? '১২৮০×৭২০' : '৭২০×১২৮০'} · {toBnDigits(30)} এফপিএস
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
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <label
                    htmlFor="segment-select"
                    className="mb-1.5 block text-xs font-bold text-slate-800"
                  >
                    বড় ভিডিওর জন্য পর্ব বেছে নিন (ফোনে নিরাপদ এক্সপোর্ট)
                  </label>
                  <select
                    id="segment-select"
                    value={selectedSegmentId}
                    onChange={(e) => {
                      setSelectedSegmentId(e.target.value);
                      invalidateExport();
                    }}
                    disabled={isExporting}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    {exportSegments.map((seg) => (
                      <option key={seg.id} value={seg.id}>
                        {seg.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Primary Actions */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handlePreviewClick}
                  disabled={timelineLines.length === 0 || isExporting}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-45 whitespace-nowrap"
                >
                  <Play className="h-4.5 w-4.5 fill-current" />
                  <span>প্রিভিউ</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportClick}
                  disabled={timelineLines.length === 0 || isExporting}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-md transition-all active:scale-[0.98] disabled:opacity-55 whitespace-nowrap"
                  style={{
                    background: `linear-gradient(135deg, ${activeTheme.uiGradientFrom}, ${activeTheme.uiGradientTo})`,
                  }}
                >
                  <Film className="h-4.5 w-4.5 shrink-0" />
                  <span>ভিডিও তৈরি ও ডাউনলোড</span>
                </button>
              </div>

              {/* 1-Click Post Extras: Thumbnail PNG & SRT Subtitle */}
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleThumbnailDownload}
                  disabled={timelineLines.length === 0 || isExporting}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-45"
                >
                  <ImageIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">থাম্বনেইল (PNG)</span>
                </button>

                <button
                  type="button"
                  onClick={handleSrtDownload}
                  disabled={timelineLines.length === 0 || isExporting}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-45"
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">সাবটাইটেল (SRT)</span>
                </button>
              </div>

              {/* Background-Resilient Export Notice */}
              <div
                className={`mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold leading-relaxed sm:text-[13px] ${
                  isExporting
                    ? 'border border-amber-300 bg-amber-100 text-amber-950'
                    : 'bg-sky-50 text-sky-900'
                }`}
              >
                <AlertTriangle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isExporting ? 'text-amber-600' : 'text-sky-600'
                  }`}
                />
                <span>
                  ব্যাকগ্রাউন্ড সুরক্ষা চালু আছে — অন্য ট্যাবে গেলেও বা স্ক্রিন লক হলে বেশিরভাগ ফোনে কাজ চলবে (তবে দীর্ঘ ভিডিওতে iOS Safari স্ক্রিন বন্ধ করলে থেমে যেতে পারে)।
                </span>
              </div>

              {/* Real-time Export Progress Bar */}
              {isExporting && (
                <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-2 text-sm font-bold text-slate-900">
                    <span>ভিডিও তৈরি হচ্ছে...</span>
                    <span className="tabular-nums">
                      {toBnDigits(Math.round(exportProgress))}%
                    </span>
                  </div>

                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${Math.min(100, Math.max(2, exportProgress))}%`,
                        backgroundColor: activeTheme.uiPrimary,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>
                      {formatBnTime(exportElapsed)} / {formatBnTime(exportTargetDuration)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelExport}
                      className="min-h-[36px] rounded-lg px-2.5 font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      বাতিল করুন
                    </button>
                  </div>
                </div>
              )}

              {/* Finished Export Preview & Download */}
              {exportResult && !isExporting && (
                <div
                  ref={exportResultRef}
                  className="mt-5 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    <span>
                      {exportResult.hasVoice
                        ? 'কণ্ঠস্বরসহ ভিডিও তৈরি সম্পন্ন হয়েছে!'
                        : exportResult.hasBgm
                        ? 'আবহসংগীতসহ ভিডিও তৈরি সম্পন্ন হয়েছে!'
                        : 'আপনার ভিডিও তৈরি সম্পন্ন হয়েছে!'}
                    </span>
                  </div>

                  {!exportResult.hasAudio && (
                    <p className="text-xs font-medium text-amber-800">
                      {audioBuffer
                        ? 'সতর্কতা: আপনার ব্রাউজার অডিও ট্র্যাক রেকর্ড করতে পারেনি। অনুগ্রহ করে Google Chrome ব্যবহার করে আবার চেষ্টা করুন।'
                        : 'দ্রষ্টব্য: কোনো কণ্ঠস্বর বা আবহসংগীত চালু ছিল না, তাই এটি নীরব ভিডিও হিসেবে তৈরি হয়েছে।'}
                    </p>
                  )}

                  <div
                    className={`mx-auto w-full overflow-hidden rounded-xl bg-black ${
                      aspectRatio === '9:16' ? 'max-w-[260px]' : ''
                    }`}
                  >
                    <video
                      src={exportResult.url}
                      controls
                      playsInline
                      className="h-auto w-full"
                    />
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <a
                      href={exportResult.url}
                      download={downloadFileName}
                      className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition-transform hover:bg-emerald-700 active:scale-[0.98]"
                    >
                      <Download className="h-5 w-5" />
                      <span>
                        ডাউনলোড ({exportResult.extension === 'mp4' ? 'এমপি৪' : 'ওয়েবএম'})
                      </span>
                    </a>
                    {canShareVideo && (
                      <button
                        type="button"
                        onClick={handleShareVideo}
                        className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-50 active:scale-[0.98]"
                      >
                        <Share2 className="h-4.5 w-4.5" />
                        <span>শেয়ার</span>
                      </button>
                    )}
                  </div>
                  <span className="text-center text-xs text-slate-600 tabular-nums sm:text-left">
                    আকার: {toBnDigits((exportResult.blob.size / (1024 * 1024)).toFixed(1))} মেগাবাইট
                    {exportResult.hasVoice ? ' · কণ্ঠস্বর' : ''}
                    {exportResult.hasBgm ? ' · আবহসংগীত' : ''}
                    {!exportResult.hasAudio ? ' · নীরব ভিডিও' : ''}
                    {exportResult.segmentLabel ? ` · ${exportResult.segmentLabel}` : ''}
                  </span>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Scene-by-Scene Timeline with Per-Line Scene AND Character Selectors */}
        {timelineLines.length > 0 && (
          <section
            id="scene-list"
            className="mt-8 scroll-mt-20 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                দৃশ্য ও চরিত্র তালিকা ({toBnDigits(timelineLines.length)}টি লাইন)
              </h2>
              <p className="text-xs text-slate-500">
                প্রতিটি লাইনে আলাদা দৃশ্য ও আলাদা চরিত্র নিজেই বসে গেছে · চাইলে যেকোনোটি বদলান
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {timelineLines.map((line, idx) => (
                <div
                  key={`${line.overrideKey}-${idx}`}
                  className="flex flex-col gap-3 py-3.5 md:flex-row md:items-center md:justify-between"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveLineJump({ lineIndex: idx, nonce: Date.now() });
                      previewSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                    }}
                    className="flex flex-1 items-start gap-3 text-left transition-opacity hover:opacity-80"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white tabular-nums"
                      style={{ backgroundColor: activeTheme.uiPrimary }}
                    >
                      {toBnDigits(idx + 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-relaxed text-slate-900">
                        {line.text}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span>
                          {formatBnTime(line.start)} – {formatBnTime(line.end)} ·{' '}
                          {SCENE_META_MAP[line.sceneId]?.name} ·{' '}
                          {CHARACTER_MAP[line.characterId]?.name}
                        </span>
                        {line.emotion && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                              EMOTION_BADGE_CLASS[line.emotion]
                            }`}
                          >
                            {EMOTION_LABELS_BN[line.emotion]}
                          </span>
                        )}
                        {line.scriptCue && (
                          <span className="rounded-md bg-fuchsia-50 px-1.5 py-0.5 text-[11px] font-bold text-fuchsia-800">
                            নির্দেশনা: {line.scriptCue}
                          </span>
                        )}
                        {line.speaker && line.speaker !== 'narrator' && (
                          <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                            কণ্ঠ: {SPEAKER_LABELS_BN[line.speaker]}
                          </span>
                        )}
                        {line.stepLabel && (
                          <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-bold text-orange-800">
                            {line.stepLabel}
                          </span>
                        )}
                        {line.action && line.action !== 'none' && ACTION_LABELS_BN[line.action] && (
                          <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            কাজ: {ACTION_LABELS_BN[line.action]}
                          </span>
                        )}
                        {line.coCharacterId && CHARACTER_MAP[line.coCharacterId] && (
                          <span className="rounded-md bg-purple-50 px-1.5 py-0.5 text-[11px] font-bold text-purple-800">
                            সহকারী: {CHARACTER_MAP[line.coCharacterId].name} (
                            {CO_ROLE_LABELS_BN[line.coCharacterRole ?? 'listen']})
                          </span>
                        )}
                        {line.keyTerm && (
                          <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-800">
                            মূল পয়েন্ট: {line.keyTerm}
                          </span>
                        )}
                        {line.sfx && line.sfx !== 'none' && SFX_LABELS_BN[line.sfx] && (
                          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            SFX: {SFX_LABELS_BN[line.sfx]}
                          </span>
                        )}
                        {line.compare && (
                          <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-bold text-rose-800">
                            তুলনা কার্ড
                          </span>
                        )}
                        {line.flowSteps && line.flowSteps.length >= 2 && (
                          <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-bold text-sky-800">
                            ফ্লো-চার্ট
                          </span>
                        )}
                        {customImages[line.overrideKey] && (
                          <span className="rounded-md bg-green-100 px-1.5 py-0.5 text-[11px] font-bold text-green-800">
                            বাস্তব ছবি
                          </span>
                        )}
                        {line.matchedKeyword ? <span>· শব্দ: “{line.matchedKeyword}”</span> : null}
                        {line.hasDialogue ? <span>· সংলাপ বাবল</span> : null}
                      </div>
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-2 md:grid-cols-2 md:w-[22rem] md:shrink-0">
                    <select
                      aria-label={`দৃশ্য ${toBnDigits(idx + 1)} পরিবর্তন করুন`}
                      value={line.sceneId}
                      onChange={(e) =>
                        handleSceneOverride(line.overrideKey, idx, e.target.value as SceneId)
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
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
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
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
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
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
                        value={coCharOverrides[line.overrideKey] ?? line.coCharacterId ?? 'none'}
                        onChange={(e) => {
                          setCoCharOverrides((prev) => ({
                            ...prev,
                            [line.overrideKey]: e.target.value as CharacterId | 'none',
                          }));
                          invalidateExport();
                        }}
                        className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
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
                          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      ) : (
                        <label
                          title="নিজের বাস্তব ছবি যোগ করুন"
                          className="flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                        >
                          <ImageIcon className="h-4 w-4" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              handleCustomPhotoUpload(line.overrideKey, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white/70 py-6 text-center text-xs text-slate-500">
        <p>গল্প থেকে ভিডিও · সম্পূর্ণ ব্রাউজার-ভিত্তিক বাংলা কার্টুন স্টুডিও</p>
      </footer>
    </div>
  );
}
