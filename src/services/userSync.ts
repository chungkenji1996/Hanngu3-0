import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType, type User } from "../firebase";
import { HSKLevel, LearningProgress, VocabWord } from "../types/hsk";

import { isValidAvatarValue } from "../utils/avatar";
import { parsePortableBackupBundle, type PortableVaultRecord } from "../utils/accountVault";
import {
  trimVaultForCloudSerialization,
  type PasswordVaultLinkPayload,
} from "../utils/cloudPasswordVault";
import { canonicalizeEmailKey, computeEmailHashHex } from "../utils/emailCanonical";
import {
  canonicalizePhoneKey,
  computePhoneHashHex,
  isValidCanonicalPhone,
} from "../utils/phoneCanonical";

// Synchronized constraints from firebase-blueprint.json
export const BLUEPRINT_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const BLUEPRINT_MAX_ID_LEN = 128;
export const BLUEPRINT_MAX_DISPLAY_NAME = 120;
export const BLUEPRINT_MAX_PHOTO_URL = 65536;
export const BLUEPRINT_MAX_EMAIL = 254;
export const BLUEPRINT_MAX_MASTERED = 5000;
export const BLUEPRINT_MAX_WRITTEN = 5000;
export const BLUEPRINT_MAX_DIALOGUES = 500;
export const BLUEPRINT_MAX_SPOKEN = 5000;
export const BLUEPRINT_MAX_LISTENED = 1000;
export const BLUEPRINT_MAX_DRILL_COUNT = 1000000;
export const BLUEPRINT_MAX_DRILL_STATS = 5000;
export const BLUEPRINT_MAX_EXAMS = 200;

export const DEFAULT_PROGRESS: LearningProgress = {
  masteredWordIds: [],
  writtenChars: [],
  drillCorrect: 0,
  drillTotal: 0,
  drillWordStats: {},
  dialogueCompletedIds: [],
  spokenItemIds: [],
  listenedTrackIds: [],
  examAttempts: {},
  studySeconds: 0,
  dailyActivity: {},
};

function sanitizeStringArray(arr: unknown, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  const unique = new Set<string>();
  for (const item of arr) {
    if (typeof item === "string" && item.length > 0) {
      unique.add(item);
      if (unique.size >= maxLen) break;
    }
  }
  return Array.from(unique);
}

function sanitizeRecord<T>(
  obj: unknown,
  maxEntries: number
): Record<string, T> {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const entries = Object.entries(obj as Record<string, T>).slice(0, maxEntries);
  return Object.fromEntries(entries);
}

export function sanitizeLearningProgress(
  input: Partial<LearningProgress> | null | undefined
): LearningProgress {
  const safeInput: Partial<LearningProgress> =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const drillTotalRaw =
    typeof safeInput.drillTotal === "number" && Number.isFinite(safeInput.drillTotal)
      ? Math.max(0, Math.min(BLUEPRINT_MAX_DRILL_COUNT, Math.floor(safeInput.drillTotal)))
      : 0;
  const drillCorrectRaw =
    typeof safeInput.drillCorrect === "number" && Number.isFinite(safeInput.drillCorrect)
      ? Math.max(0, Math.min(drillTotalRaw, Math.floor(safeInput.drillCorrect)))
      : 0;

  const studySecondsRaw =
    typeof safeInput.studySeconds === "number" && Number.isFinite(safeInput.studySeconds)
      ? Math.max(0, Math.min(100000000, Math.floor(safeInput.studySeconds)))
      : 0;

  const sanitizeDailyActivity = (
    raw: unknown
  ): Record<string, { minutes: number; exercises: number; exams: number }> => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, { minutes: number; exercises: number; exams: number }> = {};
    for (const [dateKey, entry] of Object.entries(raw).slice(-365)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry !== "object") {
        continue;
      }
      const e = entry as Record<string, unknown>;
      out[dateKey] = {
        minutes: Math.max(0, Math.min(1440, Math.floor(Number(e.minutes) || 0))),
        exercises: Math.max(0, Math.min(5000, Math.floor(Number(e.exercises) || 0))),
        exams: Math.max(0, Math.min(100, Math.floor(Number(e.exams) || 0))),
      };
    }
    return out;
  };

  return {
    masteredWordIds: sanitizeStringArray(safeInput.masteredWordIds, BLUEPRINT_MAX_MASTERED),
    writtenChars: sanitizeStringArray(safeInput.writtenChars, BLUEPRINT_MAX_WRITTEN),
    drillCorrect: drillCorrectRaw,
    drillTotal: drillTotalRaw,
    drillWordStats: sanitizeRecord(safeInput.drillWordStats, BLUEPRINT_MAX_DRILL_STATS),
    dialogueCompletedIds: sanitizeStringArray(
      safeInput.dialogueCompletedIds,
      BLUEPRINT_MAX_DIALOGUES
    ),
    spokenItemIds: sanitizeStringArray(safeInput.spokenItemIds, BLUEPRINT_MAX_SPOKEN),
    listenedTrackIds: sanitizeStringArray(safeInput.listenedTrackIds, BLUEPRINT_MAX_LISTENED),
    examAttempts: sanitizeRecord(safeInput.examAttempts, BLUEPRINT_MAX_EXAMS),
    studySeconds: studySecondsRaw,
    dailyActivity: sanitizeDailyActivity(safeInput.dailyActivity),
  };
}

function truncateStr(val: unknown, maxLen: number, fallback = ""): string {
  const str = typeof val === "string" ? val : fallback;
  return str.slice(0, maxLen);
}

function sanitizeCustomWordId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_\-]/g, "-").slice(0, BLUEPRINT_MAX_ID_LEN);
  if (cleaned.length > 0 && BLUEPRINT_ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `ai-word-${Date.now()}`;
}

export interface FirestoreProfileBoot {
  preferredLevel: HSKLevel | null;
  displayName: string;
  photoURL: string | null;
  createdAt: string | null;
}

function isFirestoreTimestampLike(val: unknown): boolean {
  return Boolean(
    val &&
      typeof val === "object" &&
      ("toDate" in val || "seconds" in val)
  );
}

const ALLOWED_USER_PROFILE_KEYS = new Set([
  "uid",
  "displayName",
  "photoURL",
  "preferredLevel",
  "createdAt",
  "updatedAt",
]);

function isExistingUserProfileValid(
  data: Record<string, unknown> | undefined,
  uid: string
): boolean {
  if (!data || typeof data !== "object") return false;
  if (data.uid !== uid) return false;
  if (
    typeof data.displayName !== "string" ||
    data.displayName.length < 1 ||
    data.displayName.length > BLUEPRINT_MAX_DISPLAY_NAME
  ) {
    return false;
  }
  if (!isFirestoreTimestampLike(data.createdAt) || !isFirestoreTimestampLike(data.updatedAt)) {
    return false;
  }
  for (const key of Object.keys(data)) {
    if (!ALLOWED_USER_PROFILE_KEYS.has(key)) return false;
  }
  if ("photoURL" in data && (typeof data.photoURL !== "string" || !isValidAvatarValue(data.photoURL))) {
    return false;
  }
  if (
    "preferredLevel" in data &&
    (typeof data.preferredLevel !== "number" ||
      !Number.isInteger(data.preferredLevel) ||
      data.preferredLevel < 1 ||
      data.preferredLevel > 9)
  ) {
    return false;
  }
  return true;
}

const ALLOWED_PRIVATE_ACCOUNT_KEYS = new Set([
  "uid",
  "email",
  "createdAt",
  "updatedAt",
]);

function isExistingPrivateAccountValid(
  data: Record<string, unknown> | undefined,
  uid: string
): boolean {
  if (!data || typeof data !== "object") return false;
  if (data.uid !== uid) return false;
  if (
    typeof data.email !== "string" ||
    data.email.length < 3 ||
    data.email.length > BLUEPRINT_MAX_EMAIL
  ) {
    return false;
  }
  if (!isFirestoreTimestampLike(data.createdAt) || !isFirestoreTimestampLike(data.updatedAt)) {
    return false;
  }
  return Object.keys(data).every((key) => ALLOWED_PRIVATE_ACCOUNT_KEYS.has(key));
}

const REQUIRED_PROGRESS_KEYS = [
  "uid",
  "masteredWordIds",
  "writtenChars",
  "drillCorrect",
  "drillTotal",
  "drillWordStats",
  "dialogueCompletedIds",
  "spokenItemIds",
  "listenedTrackIds",
  "examAttempts",
  "createdAt",
  "updatedAt",
];

const ALLOWED_PROGRESS_KEYS = new Set([
  ...REQUIRED_PROGRESS_KEYS,
  "studySeconds",
  "dailyActivity",
]);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

function isExistingLearningProgressValid(
  data: Record<string, unknown> | undefined,
  uid: string
): boolean {
  if (!data || typeof data !== "object") return false;
  if (data.uid !== uid) return false;
  for (const key of REQUIRED_PROGRESS_KEYS) {
    if (!(key in data)) return false;
  }
  for (const key of Object.keys(data)) {
    if (!ALLOWED_PROGRESS_KEYS.has(key)) return false;
  }
  if (!isFirestoreTimestampLike(data.createdAt) || !isFirestoreTimestampLike(data.updatedAt)) {
    return false;
  }
  if (
    !Array.isArray(data.masteredWordIds) ||
    !Array.isArray(data.writtenChars) ||
    !Array.isArray(data.dialogueCompletedIds) ||
    !Array.isArray(data.spokenItemIds) ||
    !Array.isArray(data.listenedTrackIds)
  ) {
    return false;
  }
  if (
    typeof data.drillCorrect !== "number" ||
    !Number.isInteger(data.drillCorrect) ||
    data.drillCorrect < 0 ||
    data.drillCorrect > BLUEPRINT_MAX_DRILL_COUNT
  ) {
    return false;
  }
  if (
    typeof data.drillTotal !== "number" ||
    !Number.isInteger(data.drillTotal) ||
    data.drillTotal < data.drillCorrect ||
    data.drillTotal > BLUEPRINT_MAX_DRILL_COUNT
  ) {
    return false;
  }
  if (!isPlainRecord(data.drillWordStats) || !isPlainRecord(data.examAttempts)) {
    return false;
  }
  if (
    "studySeconds" in data &&
    (typeof data.studySeconds !== "number" ||
      !Number.isInteger(data.studySeconds) ||
      data.studySeconds < 0 ||
      data.studySeconds > 100000000)
  ) {
    return false;
  }
  if ("dailyActivity" in data && !isPlainRecord(data.dailyActivity)) {
    return false;
  }
  return true;
}

export interface EnsureUserDocumentsOptions {
  displayNameOverride?: string;
  initialPreferredLevel?: HSKLevel;
  initialProgress?: LearningProgress;
  initialCustomWords?: VocabWord[];
}

export const AUTH_SESSION_CHANGED_ERROR = "AUTH_SESSION_CHANGED";

export function isAuthSessionChangedError(err: unknown): boolean {
  return err instanceof Error && err.message === AUTH_SESSION_CHANGED_ERROR;
}

function assertAuthSessionActive(uid: string): void {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error(AUTH_SESSION_CHANGED_ERROR);
  }
}

function handleEnsureDocError(
  uid: string,
  error: unknown,
  operationType: OperationType,
  path: string
): never {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error(AUTH_SESSION_CHANGED_ERROR);
  }
  handleFirestoreError(error, operationType, path);
}

function isSyntheticPhoneEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith("@phone.hsk30.local"));
}

export async function ensureUserDocuments(
  user: User,
  options?: EnsureUserDocumentsOptions
): Promise<FirestoreProfileBoot> {
  const uid = user.uid;
  assertAuthSessionActive(uid);
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, "users", uid);
  const overrideName = options?.displayNameOverride?.trim() || "";
  const emailPrefix =
    user.email && !isSyntheticPhoneEmail(user.email)
      ? user.email.split("@")[0]?.trim() || ""
      : "";
  const rawName = overrideName || user.displayName?.trim() || emailPrefix || "Học viên HSK";
  const fallbackDisplayName =
    truncateStr(rawName, BLUEPRINT_MAX_DISPLAY_NAME, "Học viên HSK") || "Học viên HSK";
  const rawPhoto = user.photoURL?.trim() || "";
  const fallbackPhotoURL =
    rawPhoto && isValidAvatarValue(rawPhoto)
      ? truncateStr(rawPhoto, BLUEPRINT_MAX_PHOTO_URL)
      : undefined;

  let preferredLevel: HSKLevel | null = null;
  let resolvedDisplayName = fallbackDisplayName;
  let resolvedPhotoURL: string | null = fallbackPhotoURL || null;
  let resolvedCreatedAt: string | null = null;

  let userSnap;
  try {
    assertAuthSessionActive(uid);
    userSnap = await getDoc(userRef);
  } catch (error) {
    if (isAuthSessionChangedError(error)) throw error;
    handleEnsureDocError(uid, error, OperationType.GET, userDocPath);
  }

  const seedLevel = options?.initialPreferredLevel
    ? (Math.max(1, Math.min(9, Math.floor(Number(options.initialPreferredLevel) || 1))) as HSKLevel)
    : 1;

  if (!userSnap.exists()) {
    try {
      assertAuthSessionActive(uid);
      await setDoc(userRef, {
        uid,
        displayName: fallbackDisplayName,
        ...(fallbackPhotoURL ? { photoURL: fallbackPhotoURL } : {}),
        preferredLevel: seedLevel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      preferredLevel = seedLevel;
      resolvedCreatedAt = new Date().toISOString();
    } catch (error) {
      if (isAuthSessionChangedError(error)) throw error;
      handleEnsureDocError(uid, error, OperationType.CREATE, userDocPath);
    }
  } else {
    const data = userSnap.data() as Record<string, unknown>;
    if (
      typeof data?.preferredLevel === "number" &&
      Number.isInteger(data.preferredLevel) &&
      data.preferredLevel >= 1 &&
      data.preferredLevel <= 9
    ) {
      preferredLevel = data.preferredLevel as HSKLevel;
    }

    if (overrideName) {
      resolvedDisplayName = fallbackDisplayName;
    } else if (typeof data?.displayName === "string" && data.displayName.trim()) {
      resolvedDisplayName = truncateStr(data.displayName.trim(), BLUEPRINT_MAX_DISPLAY_NAME);
    }

    if (typeof data?.photoURL === "string" && isValidAvatarValue(data.photoURL)) {
      resolvedPhotoURL = data.photoURL ? data.photoURL : null;
    } else if (fallbackPhotoURL) {
      resolvedPhotoURL = fallbackPhotoURL;
    }

    if (
      data?.createdAt &&
      typeof (data.createdAt as { toDate?: () => Date }).toDate === "function"
    ) {
      resolvedCreatedAt = (data.createdAt as { toDate: () => Date }).toDate().toISOString();
    }

    if (!isExistingUserProfileValid(data, uid)) {
      try {
        assertAuthSessionActive(uid);
        await deleteDoc(userRef);
        assertAuthSessionActive(uid);
        await setDoc(userRef, {
          uid,
          displayName: resolvedDisplayName,
          ...(resolvedPhotoURL ? { photoURL: resolvedPhotoURL } : {}),
          preferredLevel: preferredLevel ?? seedLevel,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (!preferredLevel) preferredLevel = seedLevel;
        if (!resolvedCreatedAt) resolvedCreatedAt = new Date().toISOString();
      } catch (error) {
        if (isAuthSessionChangedError(error)) throw error;
        handleEnsureDocError(uid, error, OperationType.WRITE, userDocPath);
      }
    } else if (!data?.displayName || (overrideName && data.displayName !== fallbackDisplayName)) {
      try {
        assertAuthSessionActive(uid);
        await updateDoc(userRef, {
          displayName: fallbackDisplayName,
          ...(typeof data?.photoURL !== "string" && fallbackPhotoURL
            ? { photoURL: fallbackPhotoURL }
            : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isAuthSessionChangedError(error)) throw error;
        handleEnsureDocError(uid, error, OperationType.UPDATE, userDocPath);
      }
    }
  }

  // Isolated PII document (/users/{uid}/private/info)
  const cleanUserEmail = user.email?.trim() || "";
  if (cleanUserEmail.length >= 3) {
    assertAuthSessionActive(uid);
    const privatePath = `users/${uid}/private/info`;
    const privateRef = doc(db, "users", uid, "private", "info");
    const email = truncateStr(cleanUserEmail, BLUEPRINT_MAX_EMAIL);
    let privateSnap;
    try {
      privateSnap = await getDoc(privateRef);
    } catch (error) {
      handleEnsureDocError(uid, error, OperationType.GET, privatePath);
    }
    if (!privateSnap.exists()) {
      try {
        assertAuthSessionActive(uid);
        await setDoc(privateRef, {
          uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isAuthSessionChangedError(error)) throw error;
        handleEnsureDocError(uid, error, OperationType.CREATE, privatePath);
      }
    } else {
      const privData = privateSnap.data() as Record<string, unknown>;
      if (!isExistingPrivateAccountValid(privData, uid)) {
        try {
          assertAuthSessionActive(uid);
          await deleteDoc(privateRef);
          assertAuthSessionActive(uid);
          await setDoc(privateRef, {
            uid,
            email,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isAuthSessionChangedError(error)) throw error;
          handleEnsureDocError(uid, error, OperationType.WRITE, privatePath);
        }
      } else if (privData.email !== email) {
        try {
          assertAuthSessionActive(uid);
          await updateDoc(privateRef, {
            email,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isAuthSessionChangedError(error)) throw error;
          handleEnsureDocError(uid, error, OperationType.UPDATE, privatePath);
        }
      }
    }
  }

  // Non-PII uniqueness index (/emailRegistry/{emailHash}) so one email can never register multiple accounts
  if (
    cleanUserEmail.length >= 3 &&
    !isSyntheticPhoneEmail(cleanUserEmail) &&
    user.emailVerified
  ) {
    try {
      assertAuthSessionActive(uid);
      const emailHash = await computeEmailHashHex(cleanUserEmail);
      const regRef = doc(db, "emailRegistry", emailHash);
      const regSnap = await getDoc(regRef);
      if (!regSnap.exists()) {
        const isGoogle = user.providerData?.some((p) => p.providerId === "google.com");
        await setDoc(regRef, {
          emailHash,
          ownerUid: uid,
          authProvider: isGoogle ? "google" : "password",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal: do not block authenticated login if registry entry already belongs to another check or network fails
    }
  }

  // Ensure main learning progress document exists & conforms to firestore.rules (/users/{uid}/progress/main)
  assertAuthSessionActive(uid);
  const progressPath = `users/${uid}/progress/main`;
  const progressRef = doc(db, "users", uid, "progress", "main");
  let progressSnap;
  try {
    progressSnap = await getDoc(progressRef);
  } catch (error) {
    handleEnsureDocError(uid, error, OperationType.GET, progressPath);
  }
  if (!progressSnap.exists()) {
    const initialProgress = options?.initialProgress
      ? sanitizeLearningProgress(options.initialProgress)
      : DEFAULT_PROGRESS;
    try {
      assertAuthSessionActive(uid);
      await setDoc(progressRef, {
        uid,
        ...initialProgress,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isAuthSessionChangedError(error)) throw error;
      handleEnsureDocError(uid, error, OperationType.CREATE, progressPath);
    }
  } else {
    const progressData = progressSnap.data() as Record<string, unknown>;
    if (!isExistingLearningProgressValid(progressData, uid)) {
      const repairedProgress = sanitizeLearningProgress(
        progressData as Partial<LearningProgress>
      );
      try {
        assertAuthSessionActive(uid);
        await deleteDoc(progressRef);
        assertAuthSessionActive(uid);
        await setDoc(progressRef, {
          uid,
          ...repairedProgress,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isAuthSessionChangedError(error)) throw error;
        handleEnsureDocError(uid, error, OperationType.WRITE, progressPath);
      }
    }
  }

  if (Array.isArray(options?.initialCustomWords) && options.initialCustomWords.length > 0) {
    await saveCustomWords(uid, options.initialCustomWords).catch(() => null);
  }

  return {
    preferredLevel,
    displayName: resolvedDisplayName,
    photoURL: resolvedPhotoURL,
    createdAt: resolvedCreatedAt,
  };
}

export interface CloudPrivateVaultSnapshot {
  vault: PortableVaultRecord;
  activeVaultKey?: string;
  wrappedSyncKey?: string;
}

export async function fetchUserPrivateVault(
  uid: string
): Promise<CloudPrivateVaultSnapshot | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, "users", uid, "private", "vault"));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (typeof data.vaultPayloadJson !== "string") return null;
    const parsed = parsePortableBackupBundle(data.vaultPayloadJson);
    if (!parsed) return null;

    const mergedVault: PortableVaultRecord = {
      ...parsed,
      uid,
      displayName:
        typeof data.displayName === "string" && data.displayName.trim()
          ? data.displayName.trim()
          : parsed.displayName,
      email:
        typeof data.email === "string" && data.email.trim()
          ? data.email.trim()
          : parsed.email,
      ...(typeof data.phone === "string" && data.phone
        ? { phone: data.phone }
        : parsed.phone
          ? { phone: parsed.phone }
          : {}),
      ...(typeof data.birthDate === "string" && data.birthDate
        ? { birthDate: data.birthDate }
        : parsed.birthDate
          ? { birthDate: parsed.birthDate }
          : {}),
      ...(typeof data.address === "string" && data.address
        ? { address: data.address }
        : parsed.address
          ? { address: parsed.address }
          : {}),
      ...(typeof data.photoURL === "string" && data.photoURL
        ? { photoURL: data.photoURL }
        : parsed.photoURL
          ? { photoURL: parsed.photoURL }
          : {}),
      preferredLevel:
        typeof data.preferredLevel === "number" && data.preferredLevel >= 1
          ? Math.max(parsed.preferredLevel || 1, data.preferredLevel)
          : parsed.preferredLevel,
      passwordSalt:
        typeof data.passwordSalt === "string" ? data.passwordSalt : parsed.passwordSalt,
      passwordHash:
        typeof data.passwordHash === "string" ? data.passwordHash : parsed.passwordHash,
      ...(typeof data.passwordUpdatedAt === "string"
        ? { passwordUpdatedAt: data.passwordUpdatedAt }
        : parsed.passwordUpdatedAt
          ? { passwordUpdatedAt: parsed.passwordUpdatedAt }
          : {}),
      ...(typeof data.recoverySalt === "string" && typeof data.recoveryHash === "string"
        ? {
            recoverySalt: data.recoverySalt,
            recoveryHash: data.recoveryHash,
          }
        : {}),
      ...(typeof data.recoveryUpdatedAt === "string"
        ? { recoveryUpdatedAt: data.recoveryUpdatedAt }
        : {}),
    };

    return {
      vault: mergedVault,
      ...(typeof data.activeVaultKey === "string" && /^[a-f0-9]{64}$/.test(data.activeVaultKey)
        ? { activeVaultKey: data.activeVaultKey }
        : {}),
      ...(typeof data.wrappedSyncKey === "string" && data.wrappedSyncKey
        ? { wrappedSyncKey: data.wrappedSyncKey }
        : {}),
    };
  } catch {
    return null;
  }
}

export async function saveUserPrivateVault(
  uid: string,
  vault: PortableVaultRecord,
  syncMeta?: {
    activeVaultKey?: string;
    wrappedSyncKey?: string;
  }
): Promise<boolean> {
  if (!uid || !vault.passwordSalt || !vault.passwordHash) return false;
  try {
    const ref = doc(db, "users", uid, "private", "vault");
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Record<string, unknown>)
      : null;

    const cleanPhoto =
      vault.photoURL && isValidAvatarValue(vault.photoURL)
        ? vault.photoURL.slice(0, BLUEPRINT_MAX_PHOTO_URL)
        : undefined;
    const { record: trimmedVault, json } = trimVaultForCloudSerialization({
      ...vault,
      uid,
    });

    const activeVaultKey =
      syncMeta?.activeVaultKey && /^[a-f0-9]{64}$/.test(syncMeta.activeVaultKey)
        ? syncMeta.activeVaultKey
        : typeof existingData?.activeVaultKey === "string" &&
            /^[a-f0-9]{64}$/.test(existingData.activeVaultKey)
          ? existingData.activeVaultKey
          : undefined;
    const wrappedSyncKey =
      syncMeta?.wrappedSyncKey ||
      (typeof existingData?.wrappedSyncKey === "string" && existingData.wrappedSyncKey
        ? existingData.wrappedSyncKey
        : undefined);

    const fields: Record<string, unknown> = {
      version: 2,
      displayName: truncateStr(trimmedVault.displayName, BLUEPRINT_MAX_DISPLAY_NAME, "Học viên HSK") || "Học viên HSK",
      email: truncateStr(trimmedVault.email || "", BLUEPRINT_MAX_EMAIL),
      ...(trimmedVault.phone ? { phone: trimmedVault.phone.slice(0, 32) } : {}),
      ...(trimmedVault.birthDate ? { birthDate: trimmedVault.birthDate.slice(0, 16) } : {}),
      ...(trimmedVault.address ? { address: trimmedVault.address.slice(0, 200) } : {}),
      ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
      preferredLevel: Math.max(1, Math.min(9, Math.floor(Number(trimmedVault.preferredLevel) || 1))),
      passwordSalt: trimmedVault.passwordSalt,
      passwordHash: trimmedVault.passwordHash,
      ...(trimmedVault.recoverySalt && trimmedVault.recoveryHash
        ? {
            recoverySalt: trimmedVault.recoverySalt,
            recoveryHash: trimmedVault.recoveryHash,
          }
        : {}),
      ...(trimmedVault.recoveryUpdatedAt
        ? { recoveryUpdatedAt: trimmedVault.recoveryUpdatedAt.slice(0, 64) }
        : {}),
      ...(trimmedVault.passwordUpdatedAt
        ? { passwordUpdatedAt: trimmedVault.passwordUpdatedAt.slice(0, 64) }
        : {}),
      ...(activeVaultKey ? { activeVaultKey } : {}),
      ...(wrappedSyncKey ? { wrappedSyncKey: wrappedSyncKey.slice(0, 256) } : {}),
      vaultPayloadJson: json,
      vaultCreatedAt: (trimmedVault.createdAt || new Date().toISOString()).slice(0, 64),
      vaultUpdatedAt: (trimmedVault.updatedAt || new Date().toISOString()).slice(0, 64),
    };

    const hasValidExisting =
      existingData &&
      existingData.uid === uid &&
      isFirestoreTimestampLike(existingData.createdAt);

    if (hasValidExisting) {
      await updateDoc(ref, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      if (existingSnap.exists()) {
        await deleteDoc(ref).catch(() => null);
      }
      await setDoc(ref, {
        uid,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchPasswordVaultLink(
  vaultKey: string
): Promise<(PasswordVaultLinkPayload & { exists: boolean }) | null> {
  if (!/^[a-f0-9]{64}$/.test(vaultKey)) return null;
  try {
    const snap = await getDoc(doc(db, "passwordVaultLinks", vaultKey));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (
      data.cipherVersion !== 2 ||
      typeof data.ownerUid !== "string" ||
      typeof data.encSalt !== "string" ||
      typeof data.wrapIv !== "string" ||
      typeof data.wrappedDek !== "string" ||
      typeof data.dataIv !== "string" ||
      typeof data.ciphertext !== "string"
    ) {
      return null;
    }
    return {
      exists: true,
      vaultKey,
      ownerUid: data.ownerUid,
      cipherVersion: 2,
      encSalt: data.encSalt,
      wrapIv: data.wrapIv,
      wrappedDek: data.wrappedDek,
      dataIv: data.dataIv,
      ciphertext: data.ciphertext,
    };
  } catch {
    return null;
  }
}

export async function savePasswordVaultLink(
  payload: PasswordVaultLinkPayload
): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(payload.vaultKey) || !payload.ownerUid) return false;
  try {
    const ref = doc(db, "passwordVaultLinks", payload.vaultKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (
        data.ownerUid === payload.ownerUid &&
        data.vaultKey === payload.vaultKey &&
        isFirestoreTimestampLike(data.createdAt)
      ) {
        await updateDoc(ref, {
          cipherVersion: 2,
          encSalt: payload.encSalt,
          wrapIv: payload.wrapIv,
          wrappedDek: payload.wrappedDek,
          dataIv: payload.dataIv,
          ciphertext: payload.ciphertext,
          updatedAt: serverTimestamp(),
        });
        return true;
      }
      if (data.ownerUid === payload.ownerUid) {
        await deleteDoc(ref).catch(() => null);
      } else {
        return false;
      }
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function updatePasswordVaultLinkCiphertext(
  ownerUid: string,
  update: { vaultKey: string; dataIv: string; ciphertext: string }
): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(update.vaultKey) || !ownerUid) return false;
  try {
    const ref = doc(db, "passwordVaultLinks", update.vaultKey);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const data = snap.data() as Record<string, unknown>;
    if (data.ownerUid !== ownerUid) return false;
    await updateDoc(ref, {
      dataIv: update.dataIv,
      ciphertext: update.ciphertext,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function deletePasswordVaultLink(
  ownerUid: string,
  vaultKey: string
): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(vaultKey) || !ownerUid) return;
  try {
    const ref = doc(db, "passwordVaultLinks", vaultKey);
    const snap = await getDoc(ref);
    if (snap.exists() && (snap.data() as { ownerUid?: unknown })?.ownerUid === ownerUid) {
      await deleteDoc(ref);
    }
  } catch {
    // Non-fatal cleanup
  }
}

export async function checkEmailRegisteredInFirestore(
  emailRaw: string
): Promise<{ exists: boolean; ownerUid?: string; authProvider?: "google" | "password" }> {
  const clean = canonicalizeEmailKey(emailRaw);
  if (!clean || !clean.includes("@")) {
    return { exists: false };
  }
  try {
    const emailHash = await computeEmailHashHex(clean);
    const regSnap = await getDoc(doc(db, "emailRegistry", emailHash));
    if (regSnap.exists()) {
      const data = regSnap.data() as { ownerUid?: unknown; authProvider?: unknown } | undefined;
      return {
        exists: true,
        ownerUid: typeof data?.ownerUid === "string" ? data.ownerUid : undefined,
        ...(data?.authProvider === "google" || data?.authProvider === "password"
          ? { authProvider: data.authProvider }
          : {}),
      };
    }
    return { exists: false };
  } catch {
    return { exists: false };
  }
}

export async function checkPhoneRegisteredInFirestore(
  phoneRaw: string
): Promise<{ exists: boolean; ownerUid?: string }> {
  const clean = canonicalizePhoneKey(phoneRaw);
  if (!isValidCanonicalPhone(clean)) {
    return { exists: false };
  }
  try {
    const phoneHash = await computePhoneHashHex(clean);
    const regSnap = await getDoc(doc(db, "phoneRegistry", phoneHash));
    if (regSnap.exists()) {
      const data = regSnap.data() as { ownerUid?: unknown } | undefined;
      return {
        exists: true,
        ownerUid: typeof data?.ownerUid === "string" ? data.ownerUid : undefined,
      };
    }
    return { exists: false };
  } catch {
    return { exists: false };
  }
}

export async function syncPhoneRegistryInFirestore(
  uid: string,
  nextPhoneRaw: string,
  authProvider: "google" | "password",
  previousPhoneRaw?: string
): Promise<void> {
  const nextClean = canonicalizePhoneKey(nextPhoneRaw);
  const prevClean = previousPhoneRaw ? canonicalizePhoneKey(previousPhoneRaw) : "";

  if (prevClean && isValidCanonicalPhone(prevClean) && prevClean !== nextClean) {
    try {
      const oldHash = await computePhoneHashHex(prevClean);
      const oldRef = doc(db, "phoneRegistry", oldHash);
      const oldSnap = await getDoc(oldRef);
      if (oldSnap.exists() && (oldSnap.data() as { ownerUid?: unknown })?.ownerUid === uid) {
        await deleteDoc(oldRef);
      }
    } catch {
      // Non-fatal cleanup error
    }
  }

  if (!isValidCanonicalPhone(nextClean)) {
    return;
  }

  try {
    const phoneHash = await computePhoneHashHex(nextClean);
    const regRef = doc(db, "phoneRegistry", phoneHash);
    const regSnap = await getDoc(regRef);
    if (!regSnap.exists()) {
      await setDoc(regRef, {
        phoneHash,
        ownerUid: uid,
        authProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal: do not interrupt signed-in session if registry already claimed or offline
  }
}

export async function updateUserProfileDoc(
  uid: string,
  updates: { displayName?: string; photoURL?: string | null }
): Promise<void> {
  const userDocPath = `users/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.displayName !== undefined) {
    const cleanName = truncateStr(updates.displayName.trim(), BLUEPRINT_MAX_DISPLAY_NAME);
    if (!cleanName) {
      throw new Error("Họ và tên hiển thị không được để trống.");
    }
    payload.displayName = cleanName;
  }

  if (updates.photoURL !== undefined) {
    const cleanPhoto = updates.photoURL ? updates.photoURL.trim() : "";
    if (!isValidAvatarValue(cleanPhoto)) {
      throw new Error("Ảnh đại diện không hợp lệ hoặc vượt quá kích thước cho phép.");
    }
    payload.photoURL = truncateStr(cleanPhoto, BLUEPRINT_MAX_PHOTO_URL);
  }

  try {
    await updateDoc(doc(db, "users", uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userDocPath);
  }
}

export async function updatePreferredLevel(
  uid: string,
  level: HSKLevel
): Promise<void> {
  const userDocPath = `users/${uid}`;
  const safeLevel = Math.max(1, Math.min(9, Math.floor(Number(level) || 1)));
  try {
    await updateDoc(doc(db, "users", uid), {
      preferredLevel: safeLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userDocPath);
  }
}

export function subscribeUserProgress(
  uid: string,
  onData: (progress: LearningProgress, docExists: boolean) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}/progress/main`;
  return onSnapshot(
    doc(db, "users", uid, "progress", "main"),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(DEFAULT_PROGRESS, false);
        return;
      }
      const raw = snapshot.data() as Partial<LearningProgress>;
      onData(sanitizeLearningProgress(raw), true);
    },
    (error) => {
      if (auth.currentUser?.uid !== uid) {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrappedErr) {
        if (onError) {
          onError(wrappedErr instanceof Error ? wrappedErr : new Error(String(wrappedErr)));
          return;
        }
        throw wrappedErr;
      }
    }
  );
}

export async function saveUserProgress(
  uid: string,
  progress: LearningProgress,
  docExists: boolean
): Promise<void> {
  const path = `users/${uid}/progress/main`;
  const ref = doc(db, "users", uid, "progress", "main");
  const clean = sanitizeLearningProgress(progress);
  try {
    let existsNow = docExists;
    if (!existsNow) {
      const snap = await getDoc(ref);
      existsNow = snap.exists();
    }
    if (existsNow) {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCustomWords(
  uid: string,
  onData: (words: VocabWord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}/customWords`;
  const q = query(
    collection(db, "users", uid, "customWords"),
    where("uid", "==", uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: VocabWord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          level: (Number(data.level) || 1) as HSKLevel,
          hanzi: String(data.hanzi || ""),
          pinyin: String(data.pinyin || ""),
          meaning: String(data.meaning || ""),
          partOfSpeech: String(data.partOfSpeech || ""),
          radicalNote: String(data.radicalNote || ""),
          strokesCount: Number(data.strokesCount) || 0,
          writingTip: String(data.writingTip || ""),
          exampleHanzi: String(data.exampleHanzi || ""),
          examplePinyin: String(data.examplePinyin || ""),
          exampleMeaning: String(data.exampleMeaning || ""),
          isAiGenerated: Boolean(data.isAiGenerated),
        };
      });
      onData(list);
    },
    (error) => {
      if (auth.currentUser?.uid !== uid) {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrappedErr) {
        if (onError) {
          onError(wrappedErr instanceof Error ? wrappedErr : new Error(String(wrappedErr)));
          return;
        }
        throw wrappedErr;
      }
    }
  );
}

export async function saveCustomWords(
  uid: string,
  words: VocabWord[]
): Promise<void> {
  for (const word of words) {
    const cleanId = sanitizeCustomWordId(word.id);
    const path = `users/${uid}/customWords/${cleanId}`;
    const wordRef = doc(db, "users", uid, "customWords", cleanId);
    const level = Math.max(1, Math.min(9, Math.floor(Number(word.level) || 1)));
    const strokesCount = Math.max(
      0,
      Math.min(100, Math.floor(Number(word.strokesCount) || 0))
    );
    const fields = {
      level,
      hanzi: truncateStr(word.hanzi, 40, "字") || "字",
      pinyin: truncateStr(word.pinyin, 120, "zì") || "zì",
      meaning: truncateStr(word.meaning, 300, "Từ vựng") || "Từ vựng",
      partOfSpeech: truncateStr(word.partOfSpeech, 80, ""),
      radicalNote: truncateStr(word.radicalNote, 300, ""),
      strokesCount,
      writingTip: truncateStr(word.writingTip, 500, ""),
      exampleHanzi: truncateStr(word.exampleHanzi, 300, ""),
      examplePinyin: truncateStr(word.examplePinyin, 400, ""),
      exampleMeaning: truncateStr(word.exampleMeaning, 400, ""),
      isAiGenerated: word.isAiGenerated ?? true,
    };
    try {
      const existingSnap = await getDoc(wordRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Record<string, unknown>;
        const hasValidCore =
          existingData.uid === uid &&
          existingData.id === cleanId &&
          isFirestoreTimestampLike(existingData.createdAt);
        if (hasValidCore) {
          await updateDoc(wordRef, {
            ...fields,
            updatedAt: serverTimestamp(),
          });
        } else {
          await deleteDoc(wordRef);
          await setDoc(wordRef, {
            uid,
            id: cleanId,
            ...fields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(wordRef, {
          uid,
          id: cleanId,
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}
