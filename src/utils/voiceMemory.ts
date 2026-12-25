import { ChunkAnchor, VoicePace, VoiceTonePreset } from '../types';
import type { AiVoicePresetId } from './aiVoice';

const PROFILE_STORAGE_KEY = 'golpo_saved_voice_profile_v1';
const ASK_REUSE_KEY = 'golpo_ask_reuse_voice_v1';
const IDB_NAME = 'golpo_voice_memory_db';
const IDB_VERSION = 1;
const IDB_STORE = 'saved_voices';
const MAX_SAVED_VOICES = 8;

export interface SavedVoiceProfile {
  voiceId: AiVoicePresetId;
  voiceLabel: string;
  voicePace: VoicePace;
  tonePreset: VoiceTonePreset;
  bassBoost: number;
  clarityBoost: number;
  provider: 'gemini' | 'neural_free' | 'gtts_free';
  savedAt: number;
}

export interface SavedVoiceEntry {
  id: string;
  storyHash: string;
  storyPreview: string;
  voiceId: AiVoicePresetId;
  voiceLabel: string;
  voicePace: VoicePace;
  tonePreset: VoiceTonePreset;
  bassBoost: number;
  clarityBoost: number;
  voiceProvider: 'gemini' | 'neural_free' | 'gtts_free';
  chunkAnchors: ChunkAnchor[];
  blob: Blob;
  sizeBytes: number;
  createdAt: number;
}

export function computeStoryHash(rawText: string): string {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  let h1 = 0xdeadbeef ^ normalized.length;
  let h2 = 0x41c6ce57 ^ normalized.length;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16)}_${(h1 >>> 0).toString(16)}_${normalized.length}`;
}

export function getSavedVoiceProfile(): SavedVoiceProfile | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedVoiceProfile>;
    if (!parsed || typeof parsed.voiceId !== 'string' || typeof parsed.voiceLabel !== 'string') {
      return null;
    }
    return {
      voiceId: parsed.voiceId as AiVoicePresetId,
      voiceLabel: parsed.voiceLabel,
      voicePace:
        parsed.voicePace === 'slow' || parsed.voicePace === 'fast' ? parsed.voicePace : 'normal',
      tonePreset:
        parsed.tonePreset === 'radio' || parsed.tonePreset === 'cinema'
          ? parsed.tonePreset
          : 'natural',
      bassBoost: typeof parsed.bassBoost === 'number' ? parsed.bassBoost : 0,
      clarityBoost: typeof parsed.clarityBoost === 'number' ? parsed.clarityBoost : 0,
      provider:
        parsed.provider === 'gemini' ||
        parsed.provider === 'neural_free' ||
        parsed.provider === 'gtts_free'
          ? parsed.provider
          : 'neural_free',
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveVoiceProfile(profile: SavedVoiceProfile): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function getAskReuseVoicePref(): boolean {
  try {
    const raw = window.localStorage.getItem(ASK_REUSE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setAskReuseVoicePref(enabled: boolean): void {
  try {
    window.localStorage.setItem(ASK_REUSE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function openVoiceDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: 'id' });
          store.createIndex('storyHash', 'storyHash', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listSavedVoices(): Promise<SavedVoiceEntry[]> {
  const db = await openVoiceDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : []) as SavedVoiceEntry[];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function findMatchingSavedVoice(storyText: string): Promise<SavedVoiceEntry | null> {
  const hash = computeStoryHash(storyText);
  const all = await listSavedVoices();
  return all.find((item) => item.storyHash === hash && item.blob instanceof Blob && item.blob.size > 0) ?? null;
}

export async function saveStoryVoiceEntry(input: {
  storyText: string;
  voiceId: AiVoicePresetId;
  voiceLabel: string;
  voicePace: VoicePace;
  tonePreset: VoiceTonePreset;
  bassBoost: number;
  clarityBoost: number;
  voiceProvider: 'gemini' | 'neural_free' | 'gtts_free';
  chunkAnchors: ChunkAnchor[];
  blob: Blob;
}): Promise<void> {
  const db = await openVoiceDb();
  if (!db) return;
  const storyHash = computeStoryHash(input.storyText);
  const preview = input.storyText.replace(/\s+/g, ' ').trim().slice(0, 60);
  const id = `${storyHash}__${input.voiceId}__${input.voicePace}`;
  const entry: SavedVoiceEntry = {
    id,
    storyHash,
    storyPreview: preview,
    voiceId: input.voiceId,
    voiceLabel: input.voiceLabel,
    voicePace: input.voicePace,
    tonePreset: input.tonePreset,
    bassBoost: input.bassBoost,
    clarityBoost: input.clarityBoost,
    voiceProvider: input.voiceProvider,
    chunkAnchors: input.chunkAnchors,
    blob: input.blob,
    sizeBytes: input.blob.size,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(entry);

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const rows = (Array.isArray(getAllReq.result) ? getAllReq.result : []) as SavedVoiceEntry[];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        for (const extra of rows.slice(MAX_SAVED_VOICES)) {
          store.delete(extra.id);
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearVoiceMemory(): Promise<void> {
  try {
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // ignore
  }
  const db = await openVoiceDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
