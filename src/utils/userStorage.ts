import { LearningProgress, VocabWord } from "../types/hsk";

export const LEGACY_PROGRESS_KEY = "hanngu_hsk30_progress_v1";
export const LEGACY_CUSTOM_WORDS_KEY = "hanngu_hsk30_ai_words_v1";

let activeUserId: string | null = null;

export function setActiveStorageUser(uid: string | null): void {
  activeUserId = uid;
}

export function getActiveStorageUser(): string | null {
  return activeUserId;
}

function resolveScopedKey(baseKey: string, uid?: string | null): string {
  const resolvedUid = uid ?? activeUserId;
  if (!resolvedUid) return `${baseKey}__guest`;
  return `${baseKey}__uid_${resolvedUid}`;
}

export function getUserStorageItem(baseKey: string, uid?: string | null): string | null {
  try {
    return localStorage.getItem(resolveScopedKey(baseKey, uid));
  } catch {
    return null;
  }
}

export function setUserStorageItem(
  baseKey: string,
  value: string,
  uid?: string | null
): void {
  try {
    localStorage.setItem(resolveScopedKey(baseKey, uid), value);
  } catch {
    // Ignore storage quota errors
  }
}

export function hasLegacyLocalData(): boolean {
  try {
    const prog = localStorage.getItem(LEGACY_PROGRESS_KEY);
    const words = localStorage.getItem(LEGACY_CUSTOM_WORDS_KEY);
    return Boolean(prog || words);
  } catch {
    return false;
  }
}

export function readLegacyLocalData(): {
  progress: Partial<LearningProgress> | null;
  customWords: VocabWord[];
} {
  let progress: Partial<LearningProgress> | null = null;
  let customWords: VocabWord[] = [];
  try {
    const progRaw = localStorage.getItem(LEGACY_PROGRESS_KEY);
    if (progRaw) {
      progress = JSON.parse(progRaw) as Partial<LearningProgress>;
    }
  } catch {
    progress = null;
  }
  try {
    const wordsRaw = localStorage.getItem(LEGACY_CUSTOM_WORDS_KEY);
    if (wordsRaw) {
      const parsed = JSON.parse(wordsRaw);
      if (Array.isArray(parsed)) {
        customWords = parsed as VocabWord[];
      }
    }
  } catch {
    customWords = [];
  }
  return { progress, customWords };
}

export function clearLegacyLocalData(): void {
  try {
    localStorage.removeItem(LEGACY_PROGRESS_KEY);
    localStorage.removeItem(LEGACY_CUSTOM_WORDS_KEY);
  } catch {
    // Ignore
  }
}
