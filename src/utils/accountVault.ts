import { HSKLevel, LearningProgress, VocabWord } from "../types/hsk";
import { canonicalizeEmailKey } from "./emailCanonical";
import { canonicalizePhoneKey } from "./phoneCanonical";
import {
  EMPTY_LEARNING_PROGRESS,
  hasSubstantialProgress,
  mergeLearningProgress,
  mergeVocabWords,
} from "./progressMerge";

const DEVICE_SECRET_KEY = "hsk30_device_secret_v1";
const LAST_ACTIVE_UID_KEY = "hsk30_last_active_uid_v1";
const ACCOUNT_VAULT_KEY = "hsk30_account_vault_v2";
const WRITING_BOARDS_BASE_KEY = "hanngu_hsk30_writing_boards_v1";
const PROGRESS_BASE_KEY = "hanngu_hsk30_progress_v1";
const CUSTOM_WORDS_BASE_KEY = "hanngu_hsk30_ai_words_v1";

const IDB_NAME = "hsk30_durable_vault";
const IDB_VERSION = 1;
const IDB_STORE_ACCOUNTS = "accounts";
const IDB_STORE_META = "meta";

export interface PortableVaultRecord {
  version: 2;
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  isQuickGuest?: boolean;
  preferredLevel: number;
  passwordSalt: string;
  passwordHash: string;
  passwordUpdatedAt?: string;
  recoverySalt?: string;
  recoveryHash?: string;
  recoveryUpdatedAt?: string;
  deviceTokenHashes?: string[];
  progress: LearningProgress;
  customWords: VocabWord[];
  writingBoards?: unknown[];
  createdAt: string;
  updatedAt: string;
  vaultSavedAt?: string;
}

export interface PortableBackupBundle {
  format: "hsk30_account_backup_v2";
  exportedAt: string;
  vault: PortableVaultRecord;
}

export function normalizeVaultPhone(raw: string): string {
  return canonicalizePhoneKey(raw);
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_ACCOUNTS)) {
          db.createObjectStore(IDB_STORE_ACCOUNTS, { keyPath: "uid" });
        }
        if (!db.objectStoreNames.contains(IDB_STORE_META)) {
          db.createObjectStore(IDB_STORE_META, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetMeta(key: string): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_META, "readonly");
      const req = tx.objectStore(IDB_STORE_META).get(key);
      req.onsuccess = () => {
        const res = req.result as { value?: string } | undefined;
        resolve(typeof res?.value === "string" ? res.value : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSetMeta(key: string, value: string | null): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_META, "readwrite");
      const store = tx.objectStore(IDB_STORE_META);
      if (value === null) {
        store.delete(key);
      } else {
        store.put({ key, value });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readDurableMeta(key: string): Promise<string | null> {
  try {
    const local = localStorage.getItem(key);
    if (typeof local === "string" && local.length > 0) {
      return local;
    }
  } catch {
    // ignore storage read failures
  }
  const fromIdb = await idbGetMeta(key);
  if (fromIdb) {
    try {
      localStorage.setItem(key, fromIdb);
    } catch {
      // ignore
    }
  }
  return fromIdb;
}

export async function writeDurableMeta(
  key: string,
  value: string | null
): Promise<void> {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore quota errors
  }
  await idbSetMeta(key, value);
}

async function idbGetAllAccounts(): Promise<PortableVaultRecord[]> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_ACCOUNTS, "readonly");
      const req = tx.objectStore(IDB_STORE_ACCOUNTS).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        resolve(list.filter((r): r is PortableVaultRecord => Boolean(r && typeof r.uid === "string")));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPutAccount(record: PortableVaultRecord): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_ACCOUNTS, "readwrite");
      tx.objectStore(IDB_STORE_ACCOUNTS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteAccount(uid: string): Promise<void> {
  if (!uid) return;
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_ACCOUNTS, "readwrite");
      tx.objectStore(IDB_STORE_ACCOUNTS).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function generateRandomHex(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function getOrCreateDeviceSecret(): string {
  try {
    const existing = localStorage.getItem(DEVICE_SECRET_KEY)?.trim() || "";
    if (existing.length >= 32) {
      void idbSetMeta(DEVICE_SECRET_KEY, existing);
      return existing;
    }
    const created = generateRandomHex(32);
    localStorage.setItem(DEVICE_SECRET_KEY, created);
    void idbSetMeta(DEVICE_SECRET_KEY, created);
    return created;
  } catch {
    return generateRandomHex(32);
  }
}

export async function getDeviceSecretAsync(): Promise<string> {
  try {
    const local = localStorage.getItem(DEVICE_SECRET_KEY)?.trim() || "";
    if (local.length >= 32) return local;
  } catch {
    // fallback to IDB
  }
  const fromIdb = (await idbGetMeta(DEVICE_SECRET_KEY))?.trim() || "";
  if (fromIdb.length >= 32) {
    try {
      localStorage.setItem(DEVICE_SECRET_KEY, fromIdb);
    } catch {
      // ignore
    }
    return fromIdb;
  }
  return getOrCreateDeviceSecret();
}

export function getLastActiveUid(): string | null {
  try {
    const v = localStorage.getItem(LAST_ACTIVE_UID_KEY)?.trim() || "";
    return v || null;
  } catch {
    return null;
  }
}

export function setLastActiveUid(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(LAST_ACTIVE_UID_KEY, uid);
    } else {
      localStorage.removeItem(LAST_ACTIVE_UID_KEY);
    }
  } catch {
    // ignore
  }
  void idbSetMeta(LAST_ACTIVE_UID_KEY, uid);
}

export async function getLastActiveUidAsync(): Promise<string | null> {
  const local = getLastActiveUid();
  if (local) return local;
  const fromIdb = await idbGetMeta(LAST_ACTIVE_UID_KEY);
  if (fromIdb) {
    try {
      localStorage.setItem(LAST_ACTIVE_UID_KEY, fromIdb);
    } catch {
      // ignore
    }
    return fromIdb;
  }
  return null;
}

function readLocalVaultMap(): Record<string, PortableVaultRecord> {
  try {
    const raw = localStorage.getItem(ACCOUNT_VAULT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PortableVaultRecord>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeLocalVaultMap(map: Record<string, PortableVaultRecord>): void {
  try {
    localStorage.setItem(ACCOUNT_VAULT_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function readScopedWritingBoards(uid: string): unknown[] | undefined {
  try {
    const raw = localStorage.getItem(`${WRITING_BOARDS_BASE_KEY}__uid_${uid}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

interface WritingSheetLike {
  id?: unknown;
  entries?: unknown;
  updatedAt?: unknown;
  [key: string]: unknown;
}

export function mergeWritingBoardsLists(
  existingRaw?: unknown[],
  incomingRaw?: unknown[]
): unknown[] | undefined {
  const existing = Array.isArray(existingRaw) ? existingRaw : [];
  const incoming = Array.isArray(incomingRaw) ? incomingRaw : [];
  if (existing.length === 0 && incoming.length === 0) return undefined;
  if (existing.length === 0) return incoming;
  if (incoming.length === 0) return existing;

  const byId = new Map<string, WritingSheetLike>();
  const order: string[] = [];

  const upsertSheet = (raw: unknown, idx: number) => {
    if (!raw || typeof raw !== "object") return;
    const sheet = raw as WritingSheetLike;
    const id =
      typeof sheet.id === "string" && sheet.id.trim()
        ? sheet.id.trim()
        : `__idx_${idx}`;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, sheet);
      order.push(id);
      return;
    }
    const prevEntries = Array.isArray(prev.entries) ? prev.entries.length : 0;
    const nextEntries = Array.isArray(sheet.entries) ? sheet.entries.length : 0;
    const prevTime = typeof prev.updatedAt === "string" ? prev.updatedAt : "";
    const nextTime = typeof sheet.updatedAt === "string" ? sheet.updatedAt : "";

    if (nextEntries === 0 && prevEntries > 0) return;
    if (prevEntries === 0 && nextEntries > 0) {
      byId.set(id, sheet);
      return;
    }
    if (nextTime > prevTime || (nextTime === prevTime && nextEntries >= prevEntries)) {
      byId.set(id, sheet);
    }
  };

  existing.forEach(upsertSheet);
  incoming.forEach(upsertSheet);
  return order.map((id) => byId.get(id)!);
}

export function restoreScopedWritingBoardsIfEmpty(uid: string, boards?: unknown[]): void {
  if (!Array.isArray(boards) || boards.length === 0) return;
  try {
    const key = `${WRITING_BOARDS_BASE_KEY}__uid_${uid}`;
    const existingRaw = localStorage.getItem(key);
    let existingParsed: unknown[] | undefined;
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw);
      if (Array.isArray(parsed)) {
        existingParsed = parsed;
      }
    }
    const merged = mergeWritingBoardsLists(existingParsed, boards);
    if (merged && merged.length > 0) {
      localStorage.setItem(key, JSON.stringify(merged));
    }
  } catch {
    // ignore
  }
}

function mergeVaultRecords(
  existing: PortableVaultRecord | undefined,
  incoming: PortableVaultRecord,
  options?: { replaceProgress?: boolean }
): PortableVaultRecord {
  const mergedHashes = Array.from(
    new Set([
      ...(Array.isArray(existing?.deviceTokenHashes) ? existing.deviceTokenHashes : []),
      ...(Array.isArray(incoming.deviceTokenHashes) ? incoming.deviceTokenHashes : []),
    ])
  ).slice(-12);

  const boards = mergeWritingBoardsLists(
    existing?.writingBoards,
    incoming.writingBoards
  );

  const existingPwTime =
    typeof existing?.passwordUpdatedAt === "string" ? existing.passwordUpdatedAt : "";
  const incomingPwTime =
    typeof incoming.passwordUpdatedAt === "string" ? incoming.passwordUpdatedAt : "";
  const keepExistingPassword = Boolean(
    existing?.passwordSalt &&
      existing?.passwordHash &&
      existingPwTime &&
      incomingPwTime &&
      existingPwTime > incomingPwTime
  );
  const resolvedPasswordUpdatedAt = keepExistingPassword
    ? existingPwTime
    : incomingPwTime || existingPwTime || undefined;

  return {
    ...existing,
    ...incoming,
    ...(keepExistingPassword
      ? {
          passwordSalt: existing!.passwordSalt,
          passwordHash: existing!.passwordHash,
        }
      : {}),
    ...(resolvedPasswordUpdatedAt
      ? { passwordUpdatedAt: resolvedPasswordUpdatedAt }
      : {}),
    version: 2,
    deviceTokenHashes: mergedHashes,
    preferredLevel: Math.max(
      1,
      Math.min(
        9,
        Math.max(
          Number(existing?.preferredLevel || 1),
          Number(incoming.preferredLevel || 1)
        )
      )
    ),
    progress: options?.replaceProgress
      ? incoming.progress
      : mergeLearningProgress(existing?.progress, incoming.progress),
    customWords: mergeVocabWords(existing?.customWords, incoming.customWords),
    ...(boards && boards.length > 0 ? { writingBoards: boards } : {}),
    vaultSavedAt: new Date().toISOString(),
  };
}

export function saveVaultAccount(
  rawRecord: PortableVaultRecord,
  options?: { replaceProgress?: boolean }
): PortableVaultRecord {
  const map = readLocalVaultMap();
  const existing = map[rawRecord.uid];
  const boards = readScopedWritingBoards(rawRecord.uid);
  const candidate: PortableVaultRecord = {
    ...rawRecord,
    version: 2,
    ...(boards && boards.length > 0
      ? {
          writingBoards:
            mergeWritingBoardsLists(rawRecord.writingBoards, boards) || boards,
        }
      : {}),
  };
  const merged = mergeVaultRecords(existing, candidate, options);
  map[rawRecord.uid] = merged;
  writeLocalVaultMap(map);
  void idbPutAccount(merged);
  return merged;
}

export function removeVaultAccount(uid: string): void {
  if (!uid) return;
  const map = readLocalVaultMap();
  if (uid in map) {
    delete map[uid];
    writeLocalVaultMap(map);
  }
  void idbDeleteAccount(uid);
}

export async function removeVaultAccountsByEmail(
  email: string,
  keepUid?: string
): Promise<PortableVaultRecord | null> {
  const targetEmail = canonicalizeEmailKey(email);
  if (!targetEmail) return null;

  const localMap = readLocalVaultMap();
  const idbList = await idbGetAllAccounts();
  const toRemove: PortableVaultRecord[] = [];
  const uidsToDelete = new Set<string>();

  for (const r of [...Object.values(localMap), ...idbList]) {
    if (!r || !r.uid) continue;
    if (keepUid && r.uid === keepUid) continue;
    if (r.email && canonicalizeEmailKey(r.email) === targetEmail) {
      toRemove.push(r);
      uidsToDelete.add(r.uid);
    }
  }

  let localChanged = false;
  for (const uid of uidsToDelete) {
    if (uid in localMap) {
      delete localMap[uid];
      localChanged = true;
    }
    void idbDeleteAccount(uid);
  }
  if (localChanged) {
    writeLocalVaultMap(localMap);
  }

  if (toRemove.length === 0) return null;
  let merged = toRemove[0];
  for (let i = 1; i < toRemove.length; i++) {
    merged = mergeVaultRecords(merged, toRemove[i]);
  }
  return merged;
}

export function migrateLocalScopedDataBetweenUids(
  fromUid: string,
  toUid: string
): void {
  if (!fromUid || !toUid || fromUid === toUid) return;
  try {
    const fromSuffix = `__uid_${fromUid}`;
    const toSuffix = `__uid_${toUid}`;

    const keysToScan: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.endsWith(fromSuffix)) {
        keysToScan.push(k);
      }
    }

    for (const sourceKey of keysToScan) {
      const basePrefix = sourceKey.slice(0, sourceKey.length - fromSuffix.length);
      const targetKey = `${basePrefix}${toSuffix}`;
      const sourceRaw = localStorage.getItem(sourceKey);
      if (!sourceRaw) continue;
      const targetRaw = localStorage.getItem(targetKey);

      if (basePrefix === PROGRESS_BASE_KEY) {
        try {
          const sourceProg = JSON.parse(sourceRaw) as Partial<LearningProgress>;
          const targetProg = targetRaw
            ? (JSON.parse(targetRaw) as Partial<LearningProgress>)
            : EMPTY_LEARNING_PROGRESS;
          const merged = mergeLearningProgress(targetProg, sourceProg);
          localStorage.setItem(targetKey, JSON.stringify(merged));
        } catch {
          if (!targetRaw) localStorage.setItem(targetKey, sourceRaw);
        }
      } else if (basePrefix === CUSTOM_WORDS_BASE_KEY) {
        try {
          const sourceWords = JSON.parse(sourceRaw);
          const targetWords = targetRaw ? JSON.parse(targetRaw) : [];
          const merged = mergeVocabWords(
            Array.isArray(targetWords) ? targetWords : [],
            Array.isArray(sourceWords) ? sourceWords : []
          );
          localStorage.setItem(targetKey, JSON.stringify(merged));
        } catch {
          if (!targetRaw) localStorage.setItem(targetKey, sourceRaw);
        }
      } else if (basePrefix === WRITING_BOARDS_BASE_KEY) {
        try {
          const sourceBoards = JSON.parse(sourceRaw);
          const targetBoards = targetRaw ? JSON.parse(targetRaw) : undefined;
          const merged = mergeWritingBoardsLists(
            Array.isArray(targetBoards) ? targetBoards : undefined,
            Array.isArray(sourceBoards) ? sourceBoards : undefined
          );
          if (merged && merged.length > 0) {
            localStorage.setItem(targetKey, JSON.stringify(merged));
          }
        } catch {
          if (!targetRaw) localStorage.setItem(targetKey, sourceRaw);
        }
      } else if (!targetRaw) {
        localStorage.setItem(targetKey, sourceRaw);
      }
    }

    const fromBackupAt = localStorage.getItem(`${LAST_BACKUP_AT_KEY}__${fromUid}`);
    const toBackupAt = localStorage.getItem(`${LAST_BACKUP_AT_KEY}__${toUid}`);
    if (fromBackupAt && (!toBackupAt || fromBackupAt > toBackupAt)) {
      localStorage.setItem(`${LAST_BACKUP_AT_KEY}__${toUid}`, fromBackupAt);
    }
  } catch {
    // ignore storage errors
  }
}

export function updateVaultProgress(
  uid: string,
  progress: LearningProgress,
  extras?: {
    customWords?: VocabWord[];
    preferredLevel?: HSKLevel;
    replaceProgress?: boolean;
  }
): void {
  if (!uid) return;
  const map = readLocalVaultMap();
  const existing = map[uid];
  if (!existing) return;

  const boards = readScopedWritingBoards(uid);
  const next: PortableVaultRecord = {
    ...existing,
    progress: extras?.replaceProgress
      ? progress
      : mergeLearningProgress(existing.progress, progress),
    customWords: extras?.customWords
      ? mergeVocabWords(existing.customWords, extras.customWords)
      : existing.customWords,
    preferredLevel: extras?.preferredLevel
      ? Math.max(existing.preferredLevel || 1, extras.preferredLevel)
      : existing.preferredLevel,
    ...(boards && boards.length > 0 ? { writingBoards: boards } : {}),
    updatedAt: new Date().toISOString(),
    vaultSavedAt: new Date().toISOString(),
  };
  map[uid] = next;
  writeLocalVaultMap(map);
  void idbPutAccount(next);
}

export function getVaultAccountByUid(uid: string): PortableVaultRecord | null {
  const map = readLocalVaultMap();
  return map[uid] || null;
}

export async function getVaultAccountByUidAsync(
  uid: string
): Promise<PortableVaultRecord | null> {
  const local = getVaultAccountByUid(uid);
  const idbAll = await idbGetAllAccounts();
  const fromIdb = idbAll.find((r) => r.uid === uid) || null;
  if (local && fromIdb) {
    return mergeVaultRecords(fromIdb, local);
  }
  const chosen = local || fromIdb;
  if (chosen && !local) {
    const map = readLocalVaultMap();
    map[chosen.uid] = chosen;
    writeLocalVaultMap(map);
  }
  return chosen;
}

function matchRecordByIdentifier(
  record: PortableVaultRecord,
  identifier: string
): boolean {
  const trimmed = identifier.trim();
  if (!trimmed) return false;
  if (trimmed.includes("@")) {
    return Boolean(
      record.email &&
        canonicalizeEmailKey(record.email) === canonicalizeEmailKey(trimmed)
    );
  }
  const phoneNorm = normalizeVaultPhone(trimmed);
  return Boolean(
    phoneNorm && record.phone && normalizeVaultPhone(record.phone) === phoneNorm
  );
}

export function findVaultAccountByIdentifier(
  identifier: string
): PortableVaultRecord | null {
  const list = Object.values(readLocalVaultMap());
  return list.find((r) => matchRecordByIdentifier(r, identifier)) || null;
}

export async function findVaultAccountByIdentifierAsync(
  identifier: string
): Promise<PortableVaultRecord | null> {
  const localList = Object.values(readLocalVaultMap());
  const idbList = await idbGetAllAccounts();
  const byUid = new Map<string, PortableVaultRecord>();
  for (const r of [...idbList, ...localList]) {
    const prev = byUid.get(r.uid);
    byUid.set(r.uid, prev ? mergeVaultRecords(prev, r) : r);
  }
  const matched = Array.from(byUid.values())
    .filter((r) => matchRecordByIdentifier(r, identifier))
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  return matched[0] || null;
}

export async function findVaultAccountByChannelAsync(
  channel: "email" | "phone",
  contact: string
): Promise<PortableVaultRecord | null> {
  const normalized =
    channel === "email"
      ? canonicalizeEmailKey(contact)
      : normalizeVaultPhone(contact);
  if (!normalized) return null;
  return findVaultAccountByIdentifierAsync(normalized);
}

export function listVaultAccounts(): PortableVaultRecord[] {
  return Object.values(readLocalVaultMap()).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
}

export async function listVaultAccountsAsync(): Promise<PortableVaultRecord[]> {
  const localList = Object.values(readLocalVaultMap());
  const idbList = await idbGetAllAccounts();
  const byUid = new Map<string, PortableVaultRecord>();
  for (const r of [...idbList, ...localList]) {
    const prev = byUid.get(r.uid);
    byUid.set(r.uid, prev ? mergeVaultRecords(prev, r) : r);
  }
  return Array.from(byUid.values()).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
}

/**
 * Reads the UID encoded inside an existing hsk30_server_session_token payload
 * without needing the server signature secret (used only to rescue old local
 * progress when migrating from versions prior to accountVault).
 */
export function extractUidFromStoredToken(token: string | null): string | null {
  if (!token || !token.includes(".")) return null;
  try {
    const payloadB64 = token.split(".")[0];
    if (!payloadB64) return null;
    const base64 = payloadB64.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    const parsed = JSON.parse(json) as { uid?: unknown };
    return typeof parsed.uid === "string" && parsed.uid ? parsed.uid : null;
  } catch {
    return null;
  }
}

export function readLocalScopedSnapshotForUid(uid: string): {
  progress: LearningProgress | null;
  customWords: VocabWord[];
} {
  let progress: LearningProgress | null = null;
  let customWords: VocabWord[] = [];
  try {
    const progRaw = localStorage.getItem(`${PROGRESS_BASE_KEY}__uid_${uid}`);
    if (progRaw) {
      const parsed = JSON.parse(progRaw) as Partial<LearningProgress>;
      if (hasSubstantialProgress(parsed)) {
        progress = mergeLearningProgress(EMPTY_LEARNING_PROGRESS, parsed);
      }
    }
  } catch {
    progress = null;
  }
  try {
    const wordsRaw = localStorage.getItem(`${CUSTOM_WORDS_BASE_KEY}__uid_${uid}`);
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

export async function createPortableBackupBundle(
  uid: string,
  liveProgress?: LearningProgress,
  liveCustomWords?: VocabWord[],
  livePreferredLevel?: HSKLevel
): Promise<PortableBackupBundle | null> {
  const vault = await getVaultAccountByUidAsync(uid);
  if (!vault) return null;
  const boards = readScopedWritingBoards(uid);
  const finalVault: PortableVaultRecord = {
    ...vault,
    progress: liveProgress
      ? mergeLearningProgress(vault.progress, liveProgress)
      : vault.progress,
    customWords: liveCustomWords
      ? mergeVocabWords(vault.customWords, liveCustomWords)
      : vault.customWords,
    preferredLevel: livePreferredLevel
      ? Math.max(vault.preferredLevel || 1, livePreferredLevel)
      : vault.preferredLevel,
    ...(boards && boards.length > 0 ? { writingBoards: boards } : {}),
  };
  return {
    format: "hsk30_account_backup_v2",
    exportedAt: new Date().toISOString(),
    vault: finalVault,
  };
}

const BACKUP_CODE_PREFIX = "HSK30-BK2:";
const LAST_BACKUP_AT_KEY = "hsk30_last_backup_at_v1";

export function getLastBackupAt(uid: string): string | null {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${LAST_BACKUP_AT_KEY}__${uid}`);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function markLastBackupAt(uid: string, iso = new Date().toISOString()): string {
  if (uid) {
    try {
      localStorage.setItem(`${LAST_BACKUP_AT_KEY}__${uid}`, iso);
    } catch {
      // ignore
    }
  }
  return iso;
}

export function encodePortableBackupCode(bundle: PortableBackupBundle): string {
  const jsonStr = JSON.stringify(bundle);
  const bytes = new TextEncoder().encode(jsonStr);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `${BACKUP_CODE_PREFIX}${btoa(binary)}`;
}

function decodePortableBackupPayload(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(BACKUP_CODE_PREFIX)) {
    return trimmed;
  }
  const b64 = trimmed.slice(BACKUP_CODE_PREFIX.length).replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function parsePortableBackupBundle(rawText: string): PortableVaultRecord | null {
  try {
    const jsonText = decodePortableBackupPayload(rawText);
    const parsed = JSON.parse(jsonText) as
      | Partial<PortableBackupBundle>
      | Partial<PortableVaultRecord>;
    const candidate =
      parsed && typeof parsed === "object" && "vault" in parsed && parsed.vault
        ? parsed.vault
        : (parsed as Partial<PortableVaultRecord>);
    if (
      !candidate ||
      typeof candidate !== "object" ||
      typeof candidate.uid !== "string" ||
      typeof candidate.displayName !== "string" ||
      typeof candidate.passwordSalt !== "string" ||
      typeof candidate.passwordHash !== "string"
    ) {
      return null;
    }
    return {
      version: 2,
      uid: candidate.uid,
      displayName: candidate.displayName,
      email: typeof candidate.email === "string" ? candidate.email : "",
      ...(typeof candidate.phone === "string" && candidate.phone
        ? { phone: candidate.phone }
        : {}),
      ...(typeof candidate.birthDate === "string" ? { birthDate: candidate.birthDate } : {}),
      ...(typeof candidate.address === "string" ? { address: candidate.address } : {}),
      ...(typeof candidate.photoURL === "string" ? { photoURL: candidate.photoURL } : {}),
      ...(candidate.isQuickGuest ? { isQuickGuest: true } : {}),
      preferredLevel: Math.max(1, Math.min(9, Number(candidate.preferredLevel) || 1)),
      passwordSalt: candidate.passwordSalt,
      passwordHash: candidate.passwordHash,
      ...(typeof candidate.passwordUpdatedAt === "string"
        ? { passwordUpdatedAt: candidate.passwordUpdatedAt }
        : {}),
      ...(typeof candidate.recoverySalt === "string"
        ? { recoverySalt: candidate.recoverySalt }
        : {}),
      ...(typeof candidate.recoveryHash === "string"
        ? { recoveryHash: candidate.recoveryHash }
        : {}),
      ...(typeof candidate.recoveryUpdatedAt === "string"
        ? { recoveryUpdatedAt: candidate.recoveryUpdatedAt }
        : {}),
      deviceTokenHashes: Array.isArray(candidate.deviceTokenHashes)
        ? candidate.deviceTokenHashes.filter((h): h is string => typeof h === "string")
        : [],
      progress: mergeLearningProgress(EMPTY_LEARNING_PROGRESS, candidate.progress),
      customWords: Array.isArray(candidate.customWords) ? candidate.customWords : [],
      ...(Array.isArray(candidate.writingBoards)
        ? { writingBoards: candidate.writingBoards }
        : {}),
      createdAt:
        typeof candidate.createdAt === "string"
          ? candidate.createdAt
          : new Date().toISOString(),
      updatedAt:
        typeof candidate.updatedAt === "string"
          ? candidate.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
