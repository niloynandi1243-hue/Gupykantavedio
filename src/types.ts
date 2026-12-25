export type AspectRatio = '16:9' | '9:16';

export type CharacterId = 'rafi' | 'mina' | 'dadu' | 'vet';

export type ThemeId = 'provat' | 'sandhya' | 'bangla' | 'akash';

export type BgmMood = 'auto' | 'peaceful' | 'happy' | 'emotional' | 'dreamy';

export type ResolvedBgmMood = Exclude<BgmMood, 'auto'>;

export type ShotAngle = 'wide' | 'medium' | 'closeup';

export type SfxId =
  | 'none'
  | 'rain'
  | 'thunder'
  | 'heartbeat'
  | 'celebration'
  | 'reveal'
  | 'science_blip'
  | 'flashback';

export type SubtitleStyle = 'viral_pop' | 'classic';

export type SceneId =
  | 'river'
  | 'paddy'
  | 'sunrise'
  | 'night_sky'
  | 'rain_sad'
  | 'celebration'
  | 'lanterns'
  | 'road_walk'
  | 'study_desk'
  | 'hearts'
  | 'flag'
  | 'village_hut'
  | 'success_door'
  | 'friends'
  | 'monsoon_storm'
  | 'garden_flowers'
  | 'mountain_peak'
  | 'city_street'
  | 'ocean_beach'
  | 'forest_birds'
  | 'classroom'
  | 'train_journey'
  | 'tea_stall'
  | 'village_fair'
  | 'campfire'
  | 'clock_time'
  | 'flying_birds'
  | 'rainbow_meadow'
  // 10 Science & Veterinary (DVM / GAU) Explainer Scenes
  | 'vet_clinic'
  | 'microscope_cell'
  | 'bacteria_virus'
  | 'vaccine_immune'
  | 'animal_anatomy'
  | 'livestock_farm'
  | 'poultry_farm'
  | 'dna_genetics'
  | 'science_lab'
  | 'diagram_board';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  subtitle: string;
  uiPrimary: string;
  uiPrimaryHover: string;
  uiAccentSoft: string;
  uiAccentText: string;
  uiBorder: string;
  uiBg: string;
  uiGradientFrom: string;
  uiGradientTo: string;
  skyTop: string;
  skyBottom: string;
  sun: string;
  hillFar: string;
  hillNear: string;
  grass: string;
  grassDark: string;
  water: string;
  waterLight: string;
  accent: string;
  accentAlt: string;
  subtitleFill: string;
  progressBar: string;
  outline: string;
}

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  role: string;
  skin: string;
  hair: string;
  outfit: string;
  outfitAlt: string;
  pants: string;
  accent: string;
  hasGlasses?: boolean;
  hasMustache?: boolean;
  hasScarf?: boolean;
  isElder?: boolean;
  isVet?: boolean;
}

export interface SceneMeta {
  id: SceneId;
  name: string;
  keywords: string[];
  hasCharacter: boolean;
  mood: ResolvedBgmMood;
  isScience?: boolean;
}

export type EmotionId =
  | 'calm'
  | 'happy'
  | 'sad'
  | 'regret'
  | 'excited'
  | 'love'
  | 'suspense'
  | 'inspire';

export type SpeakerId = 'narrator' | 'rafi' | 'mina' | 'dadu' | 'vet';

export type ActionId =
  | 'none'
  | 'explain'
  | 'vaccinate'
  | 'inspect'
  | 'study'
  | 'checkup'
  | 'walk'
  | 'cry'
  | 'celebrate'
  | 'think'
  | 'care'
  | 'call'
  | 'teach'
  // 21 Real-World Daily, Village, Farming & Home Physical Actions
  | 'water_plant'
  | 'plant_tree'
  | 'cook'
  | 'eat'
  | 'drink'
  | 'sleep'
  | 'clean'
  | 'harvest'
  | 'feed_animal'
  | 'milk_cow'
  | 'give_medicine'
  | 'write'
  | 'fish'
  | 'swim'
  | 'play_sport'
  | 'pray'
  | 'gift'
  | 'drive'
  | 'build'
  | 'sing'
  | 'shop';

export type CoCharacterRole = 'explain' | 'listen' | 'ask';

export interface CompareData {
  leftTitle: string;
  leftText: string;
  rightTitle: string;
  rightText: string;
}

export interface QuizData {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface LineDirection {
  index: number;
  sceneId: SceneId;
  characterId: CharacterId;
  speaker: SpeakerId;
  emotion: EmotionId;
  style: string;
  shot?: ShotAngle;
  sfx?: SfxId;
  keyTerm?: string;
  action?: ActionId;
  coCharacterId?: CharacterId | 'none';
  coCharacterRole?: CoCharacterRole;
  stepLabel?: string;
  compare?: CompareData;
  flowSteps?: string[];
}

export type VoicePace = 'slow' | 'normal' | 'fast';

export type VoiceEngineMode = 'auto' | 'gemini_only' | 'free_only';

export type VoiceTonePreset = 'natural' | 'radio' | 'cinema';

export interface StoryLine {
  id: number;
  overrideKey: string;
  text: string;
  start: number;
  end: number;
  sceneId: SceneId;
  characterId: CharacterId;
  matchedKeyword?: string;
  hasDialogue?: boolean;
  dialogueText?: string;
  emotion?: EmotionId;
  speaker?: SpeakerId;
  voiceStyle?: string;
  scriptCue?: string;
  shot?: ShotAngle;
  sfx?: SfxId;
  keyTerm?: string;
  action?: ActionId;
  coCharacterId?: CharacterId;
  coCharacterRole?: CoCharacterRole;
  stepLabel?: string;
  compare?: CompareData;
  flowSteps?: string[];
}

export interface PauseSegment {
  start: number;
  end: number;
  mid: number;
  duration: number;
}

export interface ChunkAnchor {
  lineStart: number; // Inclusive line index
  lineEnd: number;   // Exclusive line index
  startSec: number;  // Exact start second in merged audio
  endSec: number;    // Exact end second in merged audio
}

export interface AudioAnalysis {
  duration: number;
  pauses: PauseSegment[];
  sampleRate: number;
  waveform: number[]; // Normalized peaks for compact timeline visual
  envelope: number[]; // 10Hz normalized speech loudness envelope (0..1) for lip-sync & BGM ducking
  chunkAnchors?: ChunkAnchor[]; // Exact per-chunk timing anchors from AI voice generation
}

export interface PostSettings {
  title: string;
  hookText: string;
  showIntro: boolean;
  showOutro: boolean;
  outroText: string;
  channelName: string;
  bgmEnabled: boolean;
  bgmMood: BgmMood;
  bgmVolume: number; // 0..1
  sfxEnabled: boolean;
  sfxVolume?: number; // 0..1
  voiceTonePreset?: VoiceTonePreset;
  voiceBassBoost?: number; // 0..4
  voiceClarityBoost?: number; // 0..4
  subtitleStyle: SubtitleStyle;
  explainerMode: boolean;
  motionGraphics?: boolean;
  showQuiz?: boolean;
  quiz?: QuizData;
}

export interface ExportSegment {
  id: string;
  label: string;
  start: number; // In final timeline (including intro/outro)
  end: number;
}

export interface TtsModelQuota {
  used: number;
  limit: number;
  remaining: number;
  ready: boolean;
  blockedReason: 'none' | 'daily' | 'cooldown' | 'no_key';
  resetAtMs: number | null;
  resetInLabelBn: string;
}

export interface TtsQuotaStatus {
  flash: TtsModelQuota;
  lite: TtsModelQuota;
  totalUsed: number;
  totalLimit: number;
  totalRemaining: number;
  nextResetAtMs: number | null;
  nextResetInLabelBn: string;
  freeUnlimited: boolean;
  dayKey: string;
}

export interface TtsModelQuota {
  used: number;
  limit: number;
  remaining: number;
  ready: boolean;
  blockedReason: 'none' | 'daily' | 'cooldown' | 'no_key';
  resetAtMs: number | null;
  resetInLabelBn: string;
}

export interface TtsQuotaStatus {
  flash: TtsModelQuota;
  lite: TtsModelQuota;
  totalUsed: number;
  totalLimit: number;
  totalRemaining: number;
  nextResetAtMs: number | null;
  nextResetInLabelBn: string;
  freeUnlimited: boolean;
  dayKey: string;
}
