import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { canonicalizeEmailKey } from "../src/utils/emailCanonical.ts";
import {
  canonicalizePhoneKey,
  isValidCanonicalPhone,
} from "../src/utils/phoneCanonical.ts";

export { canonicalizeEmailKey, canonicalizePhoneKey };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", ".data");
const STORE_PATH = path.resolve(DATA_DIR, "accounts.json");
const EXTENDED_PROFILE_PATH = path.resolve(DATA_DIR, "extended_profiles.json");
const EMAIL_REGISTRY_PATH = path.resolve(DATA_DIR, "email_registry.json");
const PHONE_REGISTRY_PATH = path.resolve(DATA_DIR, "phone_registry.json");
const DEVICE_REG_PATH = path.resolve(DATA_DIR, "device_registrations.json");

export const MAX_ACCOUNTS_PER_DEVICE_30D = 3;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
export const DEVICE_LIMIT_ERROR_VI =
  "Thiết bị này đã tạo tối đa 3 tài khoản trong vòng 30 ngày. Vui lòng đăng nhập tài khoản đã có hoặc thử lại sau.";

// Read SESSION_SECRET from env or persist a stable local secret inside .data/.session_secret
const SESSION_SECRET_PATH = path.resolve(DATA_DIR, ".session_secret");
function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  try {
    if (fs.existsSync(SESSION_SECRET_PATH)) {
      const saved = fs.readFileSync(SESSION_SECRET_PATH, "utf-8").trim();
      if (saved.length >= 32) {
        return saved;
      }
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SESSION_SECRET_PATH, generated, { encoding: "utf-8", mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString("hex");
  }
}
const SESSION_SECRET = resolveSessionSecret();

const TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days (plus sliding refresh on session check)
const MAX_RESET_FAILURES = 5;
const RESET_LOCKOUT_MS = 10 * 60 * 1000; // 10 minutes
const resetAttemptTracker = new Map<string, { failures: number; lockedUntil: number }>();

export type ContactChannel = "email" | "phone";

export interface StoredProgress {
  masteredWordIds: string[];
  writtenChars: string[];
  drillCorrect: number;
  drillTotal: number;
  drillWordStats: Record<string, unknown>;
  dialogueCompletedIds: string[];
  spokenItemIds: string[];
  listenedTrackIds: string[];
  examAttempts: Record<string, unknown>;
  studySeconds?: number;
  dailyActivity?: Record<string, { minutes: number; exercises: number; exams: number }>;
}

export interface StoredVocabWord {
  id: string;
  level: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  partOfSpeech: string;
  radicalNote: string;
  strokesCount: number;
  writingTip: string;
  exampleHanzi: string;
  examplePinyin: string;
  exampleMeaning: string;
  isAiGenerated?: boolean;
}

export interface StoredUserRecord {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  passwordSalt: string;
  passwordHash: string;
  passwordUpdatedAt?: string;
  recoverySalt?: string;
  recoveryHash?: string;
  recoveryUpdatedAt?: string;
  deviceTokenHashes?: string[];
  preferredLevel: number;
  progress: StoredProgress;
  customWords: StoredVocabWord[];
  writingBoards?: unknown[];
  isQuickGuest?: boolean;
  isGoogleLinked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExtendedProfileRecord {
  contactEmail?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  updatedAt: string;
}

export type PublicUserRecord = Omit<
  StoredUserRecord,
  "passwordSalt" | "passwordHash" | "recoverySalt" | "recoveryHash" | "deviceTokenHashes"
> & {
  hasRecoveryCode: boolean;
  hasLinkedPassword: boolean;
};

export interface ExportedVaultSnapshot extends StoredUserRecord {
  version: 2;
}

interface AccountsStoreFile {
  users: Record<string, StoredUserRecord>;
}

export const DEFAULT_SERVER_PROGRESS: StoredProgress = {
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

export function normalizePhone(raw: string): string {
  return canonicalizePhoneKey(raw);
}

export function normalizeContact(
  channel: ContactChannel,
  raw: string
): { valid: true; normalized: string } | { valid: false; error: string } {
  if (channel === "email") {
    const email = raw.trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        valid: false,
        error: "Địa chỉ Email / Gmail không đúng định dạng.",
      };
    }
    return { valid: true, normalized: email };
  }

  const phone = normalizePhone(raw);
  if (!isValidCanonicalPhone(phone)) {
    return {
      valid: false,
      error: "Số điện thoại chưa hợp lệ (ví dụ: 0912345678 hoặc +84912345678).",
    };
  }
  return { valid: true, normalized: phone };
}

const ALLOWED_PHOTO_PRESETS = new Set([
  "preset:scholar",
  "preset:tea",
  "preset:lantern",
  "preset:plum",
]);

export function sanitizePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const val = raw.trim();
  if (!val) return "";
  if (val.length > 65536) return null;
  if (ALLOWED_PHOTO_PRESETS.has(val)) return val;
  if (val.length <= 1024 && /^https:\/\/[^\s]+$/i.test(val)) return val;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) {
    return val;
  }
  return null;
}

export function sanitizeBirthDate(raw: unknown): string | null {
  if (raw === null || raw === "") return "";
  if (typeof raw !== "string") return null;
  const val = raw.trim();
  if (!val) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return null;
  const [yStr, mStr, dStr] = val.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  if (dt.getTime() > Date.now()) {
    return null;
  }
  return val;
}

export function sanitizeAddress(raw: unknown): string | null {
  if (raw === null || raw === "") return "";
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (cleaned.length > 200) return null;
  return cleaned;
}

function sanitizeWritingBoards(raw: unknown): unknown[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const bounded = raw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object" && !Array.isArray(item))
    )
    .slice(0, 20);
  if (bounded.length === 0) return undefined;
  try {
    const serialized = JSON.stringify(bounded);
    if (serialized.length > 350_000) {
      return bounded.slice(0, 5);
    }
    return JSON.parse(serialized) as unknown[];
  } catch {
    return undefined;
  }
}

function mergeWritingBoards(
  existingRaw: unknown[] | undefined,
  incomingRaw: unknown[] | undefined
): unknown[] | undefined {
  const existing = Array.isArray(existingRaw) ? existingRaw : [];
  const incoming = Array.isArray(incomingRaw) ? incomingRaw : [];
  if (existing.length === 0) return incoming.length > 0 ? incoming : undefined;
  if (incoming.length === 0) return existing;

  const byId = new Map<string, Record<string, unknown>>();
  for (const item of existing) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" && obj.id ? obj.id : `sheet_${byId.size}`;
    byId.set(id, obj);
  }
  for (const item of incoming) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" && obj.id ? obj.id : `sheet_${byId.size}`;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, obj);
      continue;
    }
    const prevEntries = Array.isArray(prev.entries) ? prev.entries.length : 0;
    const incEntries = Array.isArray(obj.entries) ? obj.entries.length : 0;
    const prevUpdated = Number(prev.updatedAt || 0);
    const incUpdated = Number(obj.updatedAt || 0);
    if (prevEntries > 0 && incEntries === 0) {
      continue;
    }
    if (incUpdated > prevUpdated || (incEntries > prevEntries && incUpdated >= prevUpdated)) {
      byId.set(id, obj);
    }
  }
  return Array.from(byId.values()).slice(0, 20);
}

function toPublicUser(user: StoredUserRecord): PublicUserRecord {
  const {
    passwordSalt: _ps,
    passwordHash: _ph,
    recoverySalt: _rs,
    recoveryHash: _rh,
    deviceTokenHashes: _dh,
    ...publicUser
  } = user;
  return {
    ...publicUser,
    hasRecoveryCode: Boolean(user.recoverySalt && user.recoveryHash),
    hasLinkedPassword: Boolean(user.passwordHash && !user.isQuickGuest),
    isGoogleLinked: Boolean(user.isGoogleLinked),
  };
}

export function exportAccountVaultPayload(uid: string): ExportedVaultSnapshot | null {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) return null;
  return {
    version: 2,
    ...user,
  };
}

function ensureStoreLoaded(): AccountsStoreFile {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial: AccountsStoreFile = { users: {} };
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as AccountsStoreFile;
    if (parsed && typeof parsed === "object" && parsed.users) {
      return parsed;
    }
  } catch (err) {
    console.error("Failed to read accounts store:", err);
  }
  return { users: {} };
}

function writeStore(store: AccountsStoreFile): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf-8");
  fs.renameSync(tmpPath, STORE_PATH);
}

function ensureExtendedStoreLoaded(): Record<string, ExtendedProfileRecord> {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(EXTENDED_PROFILE_PATH)) {
      return {};
    }
    const raw = fs.readFileSync(EXTENDED_PROFILE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Record<string, ExtendedProfileRecord>;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.error("Failed to read extended profiles store:", err);
  }
  return {};
}

function writeExtendedStore(data: Record<string, ExtendedProfileRecord>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${EXTENDED_PROFILE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmpPath, EXTENDED_PROFILE_PATH);
}

interface EmailRegistryEntry {
  emailHash: string;
  ownerUid: string;
  provider: "password" | "google";
  updatedAt: string;
}

export function computeServerEmailHashHex(emailRaw: string): string {
  const canonical = canonicalizeEmailKey(emailRaw);
  return crypto
    .createHash("sha256")
    .update(`hsk30:email:${canonical}`, "utf-8")
    .digest("hex");
}

function ensureEmailRegistryLoaded(): Record<string, EmailRegistryEntry> {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(EMAIL_REGISTRY_PATH)) {
      return {};
    }
    const raw = fs.readFileSync(EMAIL_REGISTRY_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Record<string, EmailRegistryEntry>;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.error("Failed to read email registry store:", err);
  }
  return {};
}

function writeEmailRegistry(data: Record<string, EmailRegistryEntry>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${EMAIL_REGISTRY_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmpPath, EMAIL_REGISTRY_PATH);
}

function syncUserEmailInRegistry(
  uid: string,
  nextEmailRaw: string,
  provider: "password" | "google",
  forceClaim = false
): void {
  const registry = ensureEmailRegistryLoaded();
  const nextCanonical = nextEmailRaw.trim() ? canonicalizeEmailKey(nextEmailRaw) : "";
  const nextHash = nextCanonical ? computeServerEmailHashHex(nextCanonical) : "";
  let changed = false;

  for (const [hashKey, entry] of Object.entries(registry)) {
    if (entry?.ownerUid === uid && hashKey !== nextHash) {
      delete registry[hashKey];
      changed = true;
    }
  }

  if (nextHash) {
    const existing = registry[nextHash];
    if (!existing || existing.ownerUid === uid || forceClaim) {
      registry[nextHash] = {
        emailHash: nextHash,
        ownerUid: uid,
        provider,
        updatedAt: new Date().toISOString(),
      };
      changed = true;
    }
  }

  if (changed) {
    writeEmailRegistry(registry);
  }
}

export function findEmailOwnerOnServer(
  emailRaw: string,
  excludeUid?: string
): { uid: string; source: "accounts" | "extended" | "registry" } | null {
  const canonical = canonicalizeEmailKey(emailRaw);
  if (!canonical || !canonical.includes("@")) return null;

  const store = ensureStoreLoaded();
  const matchedUser = Object.values(store.users).find(
    (u) =>
      u.uid !== excludeUid &&
      Boolean(u.email) &&
      canonicalizeEmailKey(u.email) === canonical
  );
  if (matchedUser) {
    return { uid: matchedUser.uid, source: "accounts" };
  }

  const extStore = ensureExtendedStoreLoaded();
  for (const [extUid, ext] of Object.entries(extStore)) {
    if (
      extUid !== excludeUid &&
      ext?.contactEmail &&
      canonicalizeEmailKey(ext.contactEmail) === canonical
    ) {
      return { uid: extUid, source: "extended" };
    }
  }

  const registry = ensureEmailRegistryLoaded();
  const emailHash = computeServerEmailHashHex(canonical);
  const regEntry = registry[emailHash];
  if (regEntry && regEntry.ownerUid && regEntry.ownerUid !== excludeUid) {
    if (store.users[regEntry.ownerUid] || extStore[regEntry.ownerUid]) {
      return { uid: regEntry.ownerUid, source: "registry" };
    }
    // Prune orphaned local registry entry whose owner account no longer exists
    delete registry[emailHash];
    writeEmailRegistry(registry);
  }

  return null;
}

export function checkServerEmailAvailability(
  emailRaw: string,
  excludeUid?: string
): { available: boolean; ownerUid?: string; authProvider?: "google" | "password" } {
  const owner = findEmailOwnerOnServer(emailRaw, excludeUid);
  if (!owner) return { available: true };
  const store = ensureStoreLoaded();
  const u = store.users[owner.uid];
  const authProvider: "google" | "password" =
    u?.isGoogleLinked ? "google" : "password";
  return { available: false, ownerUid: owner.uid, authProvider };
}

interface PhoneRegistryEntry {
  phoneHash: string;
  ownerUid: string;
  provider: "password" | "google";
  updatedAt: string;
}

export function computeServerPhoneHashHex(phoneRaw: string): string {
  const canonical = canonicalizePhoneKey(phoneRaw);
  return crypto
    .createHash("sha256")
    .update(`hsk30:phone:${canonical}`, "utf-8")
    .digest("hex");
}

function ensurePhoneRegistryLoaded(): Record<string, PhoneRegistryEntry> {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(PHONE_REGISTRY_PATH)) {
      return {};
    }
    const raw = fs.readFileSync(PHONE_REGISTRY_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Record<string, PhoneRegistryEntry>;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.error("Failed to read phone registry store:", err);
  }
  return {};
}

function writePhoneRegistry(data: Record<string, PhoneRegistryEntry>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${PHONE_REGISTRY_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmpPath, PHONE_REGISTRY_PATH);
}

function syncUserPhoneInRegistry(
  uid: string,
  nextPhoneRaw: string,
  provider: "password" | "google"
): void {
  const registry = ensurePhoneRegistryLoaded();
  const nextCanonical = nextPhoneRaw.trim() ? canonicalizePhoneKey(nextPhoneRaw) : "";
  const nextHash =
    nextCanonical && isValidCanonicalPhone(nextCanonical)
      ? computeServerPhoneHashHex(nextCanonical)
      : "";
  let changed = false;

  for (const [hashKey, entry] of Object.entries(registry)) {
    if (entry?.ownerUid === uid && hashKey !== nextHash) {
      delete registry[hashKey];
      changed = true;
    }
  }

  if (nextHash) {
    const existing = registry[nextHash];
    if (!existing || existing.ownerUid === uid) {
      registry[nextHash] = {
        phoneHash: nextHash,
        ownerUid: uid,
        provider,
        updatedAt: new Date().toISOString(),
      };
      changed = true;
    }
  }

  if (changed) {
    writePhoneRegistry(registry);
  }
}

export function findPhoneOwnerOnServer(
  phoneRaw: string,
  excludeUid?: string
): { uid: string; source: "accounts" | "extended" | "registry" } | null {
  const canonical = canonicalizePhoneKey(phoneRaw);
  if (!isValidCanonicalPhone(canonical)) return null;

  const store = ensureStoreLoaded();
  const matchedUser = Object.values(store.users).find(
    (u) =>
      u.uid !== excludeUid &&
      Boolean(u.phone) &&
      canonicalizePhoneKey(u.phone!) === canonical
  );
  if (matchedUser) {
    return { uid: matchedUser.uid, source: "accounts" };
  }

  const extStore = ensureExtendedStoreLoaded();
  for (const [extUid, ext] of Object.entries(extStore)) {
    if (
      extUid !== excludeUid &&
      ext?.phone &&
      canonicalizePhoneKey(ext.phone) === canonical
    ) {
      return { uid: extUid, source: "extended" };
    }
  }

  const registry = ensurePhoneRegistryLoaded();
  const phoneHash = computeServerPhoneHashHex(canonical);
  const regEntry = registry[phoneHash];
  if (regEntry && regEntry.ownerUid && regEntry.ownerUid !== excludeUid) {
    if (store.users[regEntry.ownerUid] || extStore[regEntry.ownerUid]) {
      return { uid: regEntry.ownerUid, source: "registry" };
    }
    // Prune orphaned local registry entry whose owner account no longer exists
    delete registry[phoneHash];
    writePhoneRegistry(registry);
  }

  return null;
}

export function checkServerPhoneAvailability(
  phoneRaw: string,
  excludeUid?: string
): { available: boolean; ownerUid?: string } {
  const owner = findPhoneOwnerOnServer(phoneRaw, excludeUid);
  return owner ? { available: false, ownerUid: owner.uid } : { available: true };
}

function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 64).toString("hex");
}

function verifySecret(secret: string, salt: string, expectedHash: string): boolean {
  if (!secret || !salt || !expectedHash || !/^[a-f0-9]+$/i.test(expectedHash)) {
    return false;
  }
  const actualBuf = Buffer.from(hashSecret(secret, salt), "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length === 0 || actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function hashDeviceSecret(deviceSecret: unknown): string | null {
  if (typeof deviceSecret !== "string") return null;
  const trimmed = deviceSecret.trim();
  if (trimmed.length < 32 || trimmed.length > 256) return null;
  return crypto.createHash("sha256").update(trimmed, "utf-8").digest("hex");
}

function verifyDeviceHashTimingSafe(
  candidateHash: string,
  storedHashes?: string[]
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(candidateHash) || !Array.isArray(storedHashes)) {
    return false;
  }
  const candidateBuf = Buffer.from(candidateHash.toLowerCase(), "hex");
  for (const h of storedHashes) {
    if (typeof h !== "string" || !/^[a-f0-9]{64}$/i.test(h)) continue;
    const storedBuf = Buffer.from(h.toLowerCase(), "hex");
    if (
      candidateBuf.length === storedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, storedBuf)
    ) {
      return true;
    }
  }
  return false;
}

function appendDeviceTokenHash(
  existing: string[] | undefined,
  deviceSecret: unknown
): string[] | undefined {
  const hash = hashDeviceSecret(deviceSecret);
  const cleanExisting = Array.isArray(existing)
    ? existing.filter((h) => typeof h === "string" && /^[a-f0-9]{64}$/i.test(h))
    : [];
  if (!hash) {
    return cleanExisting.length > 0 ? cleanExisting.slice(-12) : undefined;
  }
  const deduped = cleanExisting.filter((h) => h.toLowerCase() !== hash.toLowerCase());
  deduped.push(hash);
  return deduped.slice(-12);
}

export function issueSessionToken(uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + TOKEN_TTL_MS }),
    "utf-8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payloadB64)
    .digest("base64url");
  const actualBuf = Buffer.from(sigB64, "utf-8");
  const expectedBuf = Buffer.from(expectedSig, "utf-8");
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as { uid?: unknown; exp?: unknown };
    if (
      typeof parsed.uid !== "string" ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

export function sanitizeProgressPayload(input: unknown): StoredProgress {
  const obj =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};

  const toStringList = (val: unknown, max: number): string[] => {
    if (!Array.isArray(val)) return [];
    const seen = new Set<string>();
    for (const item of val) {
      if (typeof item === "string" && item.length > 0 && item.length <= 200) {
        seen.add(item);
        if (seen.size >= max) break;
      }
    }
    return Array.from(seen);
  };

  const toMap = (val: unknown, max: number): Record<string, unknown> => {
    if (!val || typeof val !== "object" || Array.isArray(val)) return {};
    return Object.fromEntries(Object.entries(val).slice(0, max));
  };

  const drillTotal =
    typeof obj.drillTotal === "number" && Number.isFinite(obj.drillTotal)
      ? Math.max(0, Math.min(1000000, Math.floor(obj.drillTotal)))
      : 0;
  const drillCorrect =
    typeof obj.drillCorrect === "number" && Number.isFinite(obj.drillCorrect)
      ? Math.max(0, Math.min(drillTotal, Math.floor(obj.drillCorrect)))
      : 0;

  const studySeconds =
    typeof obj.studySeconds === "number" && Number.isFinite(obj.studySeconds)
      ? Math.max(0, Math.min(100000000, Math.floor(obj.studySeconds)))
      : 0;

  const sanitizeDailyActivity = (
    val: unknown
  ): Record<string, { minutes: number; exercises: number; exams: number }> => {
    if (!val || typeof val !== "object" || Array.isArray(val)) return {};
    const out: Record<string, { minutes: number; exercises: number; exams: number }> = {};
    for (const [dateKey, entry] of Object.entries(val).slice(-365)) {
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
    masteredWordIds: toStringList(obj.masteredWordIds, 5000),
    writtenChars: toStringList(obj.writtenChars, 5000),
    drillCorrect,
    drillTotal,
    drillWordStats: toMap(obj.drillWordStats, 5000),
    dialogueCompletedIds: toStringList(obj.dialogueCompletedIds, 500),
    spokenItemIds: toStringList(obj.spokenItemIds, 5000),
    listenedTrackIds: toStringList(obj.listenedTrackIds, 1000),
    examAttempts: toMap(obj.examAttempts, 200),
    studySeconds,
    dailyActivity: sanitizeDailyActivity(obj.dailyActivity),
  };
}

export function mergeStoredProgress(
  existingRaw: StoredProgress | undefined,
  incomingRaw: StoredProgress | undefined
): StoredProgress {
  const a = sanitizeProgressPayload(existingRaw || DEFAULT_SERVER_PROGRESS);
  const b = sanitizeProgressPayload(incomingRaw || DEFAULT_SERVER_PROGRESS);

  const unionList = (x: string[], y: string[], max: number) =>
    Array.from(new Set([...x, ...y])).slice(0, max);

  const drillTotal = Math.max(a.drillTotal, b.drillTotal);
  const drillCorrect = Math.min(drillTotal, Math.max(a.drillCorrect, b.drillCorrect));
  const studySeconds = Math.max(a.studySeconds || 0, b.studySeconds || 0);

  const mergedWordStats: Record<string, unknown> = { ...a.drillWordStats };
  for (const [k, rawStatB] of Object.entries(b.drillWordStats)) {
    const statB = rawStatB as Record<string, unknown> | undefined;
    const statA = mergedWordStats[k] as Record<string, unknown> | undefined;
    if (!statB || typeof statB !== "object") continue;
    if (!statA || typeof statA !== "object") {
      mergedWordStats[k] = statB;
      continue;
    }
    const total = Math.max(Number(statA.total) || 0, Number(statB.total) || 0);
    const correct = Math.min(
      total,
      Math.max(Number(statA.correct) || 0, Number(statB.correct) || 0)
    );
    const modesWrong = Array.from(
      new Set([
        ...(Array.isArray(statA.modesWrong) ? statA.modesWrong : []),
        ...(Array.isArray(statB.modesWrong) ? statB.modesWrong : []),
      ])
    ).slice(0, 20);
    const lastWrongAt =
      String(statA.lastWrongAt || "") >= String(statB.lastWrongAt || "")
        ? statA.lastWrongAt
        : statB.lastWrongAt;
    mergedWordStats[k] = {
      correct,
      total,
      ...(lastWrongAt ? { lastWrongAt } : {}),
      ...(modesWrong.length > 0 ? { modesWrong } : {}),
    };
  }

  const mergedExams: Record<string, unknown> = { ...a.examAttempts };
  for (const [examId, rawExamB] of Object.entries(b.examAttempts)) {
    const recB = rawExamB as Record<string, unknown> | undefined;
    const recA = mergedExams[examId] as Record<string, unknown> | undefined;
    if (!recB || typeof recB !== "object") continue;
    if (!recA || typeof recA !== "object") {
      mergedExams[examId] = recB;
      continue;
    }
    const bestA = Number(recA.bestScore) || 0;
    const bestB = Number(recB.bestScore) || 0;
    const chosen =
      bestB > bestA ||
      (bestB === bestA &&
        String(recB.lastAttemptAt || "") > String(recA.lastAttemptAt || ""))
        ? recB
        : recA;
    mergedExams[examId] = {
      ...chosen,
      bestScore: Math.max(bestA, bestB),
      totalQuestions: Math.max(
        Number(recA.totalQuestions) || 0,
        Number(recB.totalQuestions) || 0
      ),
      lastAttemptAt:
        String(recA.lastAttemptAt || "") >= String(recB.lastAttemptAt || "")
          ? recA.lastAttemptAt
          : recB.lastAttemptAt,
    };
  }

  const mergedDaily: Record<string, { minutes: number; exercises: number; exams: number }> = {
    ...(a.dailyActivity || {}),
  };
  for (const [dayKey, entryB] of Object.entries(b.dailyActivity || {})) {
    const entryA = mergedDaily[dayKey];
    if (!entryA) {
      mergedDaily[dayKey] = entryB;
    } else {
      mergedDaily[dayKey] = {
        minutes: Math.max(entryA.minutes, entryB.minutes),
        exercises: Math.max(entryA.exercises, entryB.exercises),
        exams: Math.max(entryA.exams, entryB.exams),
      };
    }
  }

  return {
    masteredWordIds: unionList(a.masteredWordIds, b.masteredWordIds, 5000),
    writtenChars: unionList(a.writtenChars, b.writtenChars, 5000),
    drillCorrect,
    drillTotal,
    drillWordStats: Object.fromEntries(Object.entries(mergedWordStats).slice(0, 5000)),
    dialogueCompletedIds: unionList(a.dialogueCompletedIds, b.dialogueCompletedIds, 500),
    spokenItemIds: unionList(a.spokenItemIds, b.spokenItemIds, 5000),
    listenedTrackIds: unionList(a.listenedTrackIds, b.listenedTrackIds, 1000),
    examAttempts: Object.fromEntries(Object.entries(mergedExams).slice(0, 200)),
    studySeconds,
    dailyActivity: mergedDaily,
  };
}

function sanitizeCustomWordList(rawWords: unknown): StoredVocabWord[] {
  if (!Array.isArray(rawWords)) return [];
  const existingKeys = new Set<string>();
  const clean: StoredVocabWord[] = [];
  for (const item of rawWords.slice(0, 1000)) {
    if (!item || typeof item !== "object") continue;
    const w = item as Record<string, unknown>;
    const level = Math.max(1, Math.min(9, Math.floor(Number(w.level) || 1)));
    const hanzi = String(w.hanzi || "").trim().slice(0, 40);
    const pinyin = String(w.pinyin || "").trim().slice(0, 120);
    const meaning = String(w.meaning || "").trim().slice(0, 300);
    if (!hanzi || !pinyin || !meaning) continue;
    const key = `${level}:${hanzi}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const id = String(w.id || `ai-h${level}-${Date.now()}`)
      .replace(/[^a-zA-Z0-9_\-]/g, "-")
      .slice(0, 128);
    clean.push({
      id,
      level,
      hanzi,
      pinyin,
      meaning,
      partOfSpeech: String(w.partOfSpeech || "").slice(0, 80),
      radicalNote: String(w.radicalNote || "").slice(0, 300),
      strokesCount: Math.max(0, Math.min(100, Math.floor(Number(w.strokesCount) || 0))),
      writingTip: String(w.writingTip || "").slice(0, 500),
      exampleHanzi: String(w.exampleHanzi || "").slice(0, 300),
      examplePinyin: String(w.examplePinyin || "").slice(0, 400),
      exampleMeaning: String(w.exampleMeaning || "").slice(0, 400),
      isAiGenerated: Boolean(w.isAiGenerated ?? true),
    });
  }
  return clean;
}

function mergeStoredCustomWords(
  existing: StoredVocabWord[],
  incoming: StoredVocabWord[]
): StoredVocabWord[] {
  const seen = new Set<string>();
  const out: StoredVocabWord[] = [];
  for (const w of [...incoming, ...existing]) {
    const key = `${w.level}:${w.hanzi}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
    if (out.length >= 1000) break;
  }
  return out;
}

export function readAllAccountsForCommunity(): Array<{
  uid: string;
  displayName: string;
  photoURL?: string;
  preferredLevel: number;
  progress: StoredProgress;
  updatedAt: string;
}> {
  const store = ensureStoreLoaded();
  return Object.values(store.users).map((u) => ({
    uid: u.uid,
    displayName: u.displayName,
    photoURL: u.photoURL,
    preferredLevel: u.preferredLevel,
    progress: u.progress,
    updatedAt: u.updatedAt,
  }));
}

function computeDeterministicUid(channel: ContactChannel, normalizedContact: string): string {
  const key =
    channel === "email" ? canonicalizeEmailKey(normalizedContact) : normalizedContact;
  const digest = crypto
    .createHash("sha256")
    .update(`hsk30:${channel}:${key}`, "utf-8")
    .digest("hex")
    .slice(0, 28);
  return `acc_${digest}`;
}

export function registerAccount(params: {
  displayName: string;
  channel: ContactChannel;
  contact: string;
  password: string;
  recoveryCode: string;
  preferredUid?: string;
  deviceSecret?: string;
}):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number } {
  const displayName = params.displayName.trim().slice(0, 120);
  if (!displayName) {
    return { error: "Vui lòng nhập họ và tên hiển thị.", status: 400 };
  }

  const normRes = normalizeContact(params.channel, params.contact);
  if (!normRes.valid) {
    return { error: normRes.error, status: 400 };
  }

  if (params.password.length < 6 || params.password.length > 128) {
    return {
      error: "Mật khẩu phải có độ dài từ 6 đến 128 ký tự.",
      status: 400,
    };
  }

  const cleanRecovery = params.recoveryCode.trim();
  if (cleanRecovery.length < 4 || cleanRecovery.length > 64) {
    return {
      error: "Mã bảo mật khôi phục mật khẩu cần từ 4 đến 64 ký tự.",
      status: 400,
    };
  }

  const store = ensureStoreLoaded();
  if (params.channel === "email") {
    const existingOwner = findEmailOwnerOnServer(normRes.normalized);
    if (existingOwner) {
      return {
        error:
          "Email / Gmail này đã được đăng ký tài khoản. Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
        status: 409,
      };
    }
  } else {
    const existingPhoneOwner = findPhoneOwnerOnServer(normRes.normalized);
    if (existingPhoneOwner) {
      return {
        error:
          "Số điện thoại này đã được đăng ký tài khoản. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
        status: 409,
      };
    }
  }

  const deterministicUid = computeDeterministicUid(params.channel, normRes.normalized);
  const uid =
    params.preferredUid &&
    /^[a-zA-Z0-9_\-]{6,128}$/.test(params.preferredUid) &&
    !store.users[params.preferredUid]
      ? params.preferredUid
      : !store.users[deterministicUid]
        ? deterministicUid
        : `acc_${crypto.randomUUID().replace(/-/g, "")}`;
  const passwordSalt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashSecret(params.password, passwordSalt);
  const recoverySalt = crypto.randomBytes(16).toString("hex");
  const recoveryHash = hashSecret(cleanRecovery, recoverySalt);
  const deviceTokenHashes = appendDeviceTokenHash(undefined, params.deviceSecret);
  const now = new Date().toISOString();

  const record: StoredUserRecord = {
    uid,
    displayName,
    email: params.channel === "email" ? normRes.normalized : "",
    ...(params.channel === "phone" ? { phone: normRes.normalized } : {}),
    passwordSalt,
    passwordHash,
    passwordUpdatedAt: now,
    recoverySalt,
    recoveryHash,
    recoveryUpdatedAt: now,
    ...(deviceTokenHashes ? { deviceTokenHashes } : {}),
    preferredLevel: 1,
    progress: { ...DEFAULT_SERVER_PROGRESS },
    customWords: [],
    createdAt: now,
    updatedAt: now,
  };

  store.users[uid] = record;
  writeStore(store);
  if (params.channel === "email") {
    syncUserEmailInRegistry(uid, normRes.normalized, "password");
  } else {
    syncUserPhoneInRegistry(uid, normRes.normalized, "password");
  }

  return {
    user: toPublicUser(record),
    token: issueSessionToken(uid),
    vault: { version: 2, ...record },
  };
}

export function createQuickGuestAccount(
  displayNameRaw?: string,
  deviceSecret?: string
): {
  user: PublicUserRecord;
  token: string;
  vault: ExportedVaultSnapshot;
} {
  const uid = `acc_${crypto.randomUUID().replace(/-/g, "")}`;
  const shortCode = uid.replace(/^acc_/, "").slice(0, 4).toUpperCase();
  const cleanName =
    String(displayNameRaw || "")
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .trim()
      .slice(0, 80) || `Khách #${shortCode}`;

  const randomSecret = crypto.randomBytes(24).toString("hex");
  const passwordSalt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashSecret(randomSecret, passwordSalt);
  const deviceTokenHashes = appendDeviceTokenHash(undefined, deviceSecret);
  const now = new Date().toISOString();

  const store = ensureStoreLoaded();
  const record: StoredUserRecord = {
    uid,
    displayName: cleanName,
    email: "",
    passwordSalt,
    passwordHash,
    ...(deviceTokenHashes ? { deviceTokenHashes } : {}),
    preferredLevel: 1,
    progress: { ...DEFAULT_SERVER_PROGRESS },
    customWords: [],
    isQuickGuest: true,
    createdAt: now,
    updatedAt: now,
  };

  store.users[uid] = record;
  writeStore(store);

  return {
    user: toPublicUser(record),
    token: issueSessionToken(uid),
    vault: { version: 2, ...record },
  };
}

export function authenticateAccount(
  identifierRaw: string,
  password: string,
  deviceSecret?: string
):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number; code?: string } {
  const trimmed = identifierRaw.trim();
  if (!trimmed || !password) {
    return {
      error: "Vui lòng nhập đầy đủ Email / SĐT và mật khẩu.",
      status: 400,
      code: "MISSING_FIELDS",
    };
  }

  const store = ensureStoreLoaded();
  let user: StoredUserRecord | undefined;

  if (trimmed.includes("@")) {
    const emailCanon = canonicalizeEmailKey(trimmed);
    user = Object.values(store.users).find(
      (u) => Boolean(u.email) && canonicalizeEmailKey(u.email) === emailCanon
    );
  } else {
    const phoneNorm = normalizePhone(trimmed);
    user = Object.values(store.users).find(
      (u) => Boolean(u.phone && normalizePhone(u.phone) === phoneNorm)
    );
  }

  if (!user) {
    return {
      error: "Email / SĐT hoặc mật khẩu chưa chính xác.",
      status: 404,
      code: "ACCOUNT_NOT_FOUND",
    };
  }

  if (!verifySecret(password, user.passwordSalt, user.passwordHash)) {
    return {
      error: "Email / SĐT hoặc mật khẩu chưa chính xác.",
      status: 401,
      code: "INVALID_CREDENTIALS",
    };
  }

  const nextDeviceHashes = appendDeviceTokenHash(user.deviceTokenHashes, deviceSecret);
  if (
    nextDeviceHashes &&
    JSON.stringify(nextDeviceHashes) !== JSON.stringify(user.deviceTokenHashes)
  ) {
    user.deviceTokenHashes = nextDeviceHashes;
    user.updatedAt = new Date().toISOString();
    writeStore(store);
  }

  return {
    user: toPublicUser(user),
    token: issueSessionToken(user.uid),
    vault: { version: 2, ...user },
  };
}

export function resetAccountPassword(params: {
  channel: ContactChannel;
  contact: string;
  recoveryCode: string;
  newPassword: string;
  deviceSecret?: string;
}):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number; code?: string } {
  const normRes = normalizeContact(params.channel, params.contact);
  if (!normRes.valid) {
    return { error: normRes.error, status: 400 };
  }

  if (params.newPassword.length < 6 || params.newPassword.length > 128) {
    return {
      error: "Mật khẩu mới phải có độ dài từ 6 đến 128 ký tự.",
      status: 400,
    };
  }

  const cleanRecovery = String(params.recoveryCode || "").trim();
  if (!cleanRecovery) {
    return {
      error: "Vui lòng nhập mã bảo mật khôi phục.",
      status: 400,
    };
  }

  const trackerKey = `${params.channel}:${
    params.channel === "email"
      ? canonicalizeEmailKey(normRes.normalized)
      : normRes.normalized
  }`;
  const nowMs = Date.now();
  const tracker = resetAttemptTracker.get(trackerKey);
  if (tracker && tracker.lockedUntil > nowMs) {
    const waitMin = Math.ceil((tracker.lockedUntil - nowMs) / 60000);
    return {
      error: `Nhập sai mã khôi phục quá nhiều lần. Vui lòng thử lại sau khoảng ${waitMin} phút.`,
      status: 429,
    };
  }

  const store = ensureStoreLoaded();
  const targetEmailCanon =
    params.channel === "email" ? canonicalizeEmailKey(normRes.normalized) : "";
  const user = Object.values(store.users).find((u) =>
    params.channel === "email"
      ? Boolean(u.email) && canonicalizeEmailKey(u.email) === targetEmailCanon
      : Boolean(u.phone && normalizePhone(u.phone) === normRes.normalized)
  );

  if (!user) {
    return {
      error:
        params.channel === "email"
          ? "Không tìm thấy tài khoản nào đăng ký với Email / Gmail này."
          : "Không tìm thấy tài khoản nào đăng ký với số điện thoại này.",
      status: 404,
      code: "ACCOUNT_NOT_FOUND",
    };
  }

  if (!user.recoverySalt || !user.recoveryHash) {
    return {
      error:
        "Tài khoản này chưa thiết lập mã bảo mật khôi phục. Nếu đăng ký bằng Email trên đám mây, hãy dùng nút Gửi email đặt lại mật khẩu.",
      status: 400,
    };
  }

  if (!verifySecret(cleanRecovery, user.recoverySalt, user.recoveryHash)) {
    const nextFailures = (tracker?.failures || 0) + 1;
    if (nextFailures >= MAX_RESET_FAILURES) {
      resetAttemptTracker.set(trackerKey, {
        failures: 0,
        lockedUntil: nowMs + RESET_LOCKOUT_MS,
      });
      return {
        error: "Mã bảo mật khôi phục không đúng. Tạm khóa khôi phục trong 10 phút.",
        status: 429,
      };
    }
    resetAttemptTracker.set(trackerKey, {
      failures: nextFailures,
      lockedUntil: 0,
    });
    return {
      error: `Mã bảo mật khôi phục chưa chính xác (còn ${MAX_RESET_FAILURES - nextFailures} lần thử).`,
      status: 401,
    };
  }

  resetAttemptTracker.delete(trackerKey);
  const nowIso = new Date().toISOString();
  const nextSalt = crypto.randomBytes(16).toString("hex");
  const nextHash = hashSecret(params.newPassword, nextSalt);

  user.passwordSalt = nextSalt;
  user.passwordHash = nextHash;
  user.passwordUpdatedAt = nowIso;
  const nextHashes = appendDeviceTokenHash(user.deviceTokenHashes, params.deviceSecret);
  if (nextHashes) user.deviceTokenHashes = nextHashes;
  user.updatedAt = nowIso;
  writeStore(store);

  return {
    user: toPublicUser(user),
    token: issueSessionToken(user.uid),
    vault: { version: 2, ...user },
  };
}

function sanitizeIncomingVaultRecord(rawVault: unknown): StoredUserRecord | null {
  if (!rawVault || typeof rawVault !== "object" || Array.isArray(rawVault)) {
    return null;
  }
  const v = rawVault as Record<string, unknown>;
  const uid = typeof v.uid === "string" ? v.uid.trim() : "";
  if (!/^[a-zA-Z0-9_\-]{6,128}$/.test(uid)) return null;

  const displayName = String(v.displayName || "").trim().slice(0, 120);
  if (!displayName) return null;

  let email = "";
  if (typeof v.email === "string" && v.email.trim()) {
    const normEmail = normalizeContact("email", v.email);
    if (!normEmail.valid) return null;
    email = normEmail.normalized;
  }

  let phone: string | undefined;
  if (typeof v.phone === "string" && v.phone.trim()) {
    const normPhone = normalizeContact("phone", v.phone);
    if (!normPhone.valid) return null;
    phone = normPhone.normalized;
  }

  const isQuickGuest = Boolean(v.isQuickGuest);
  if (!isQuickGuest && !email && !phone) return null;

  const passwordSalt = typeof v.passwordSalt === "string" ? v.passwordSalt.trim() : "";
  const passwordHash = typeof v.passwordHash === "string" ? v.passwordHash.trim() : "";
  if (!/^[a-f0-9]{16,128}$/i.test(passwordSalt) || !/^[a-f0-9]{64,256}$/i.test(passwordHash)) {
    return null;
  }

  const recoverySalt =
    typeof v.recoverySalt === "string" && /^[a-f0-9]{16,128}$/i.test(v.recoverySalt.trim())
      ? v.recoverySalt.trim()
      : undefined;
  const recoveryHash =
    typeof v.recoveryHash === "string" && /^[a-f0-9]{64,256}$/i.test(v.recoveryHash.trim())
      ? v.recoveryHash.trim()
      : undefined;

  const deviceTokenHashes = Array.isArray(v.deviceTokenHashes)
    ? v.deviceTokenHashes
        .filter((h): h is string => typeof h === "string" && /^[a-f0-9]{64}$/i.test(h.trim()))
        .map((h) => h.trim().toLowerCase())
        .slice(-12)
    : undefined;

  const birthDate = v.birthDate !== undefined ? sanitizeBirthDate(v.birthDate) || "" : undefined;
  const address = v.address !== undefined ? sanitizeAddress(v.address) || "" : undefined;
  const photoURL = v.photoURL !== undefined ? sanitizePhotoUrl(v.photoURL) || "" : undefined;
  const preferredLevel = Math.max(1, Math.min(9, Math.floor(Number(v.preferredLevel) || 1)));
  const nowIso = new Date().toISOString();

  const writingBoards = sanitizeWritingBoards(v.writingBoards);

  return {
    uid,
    displayName,
    email,
    ...(phone ? { phone } : {}),
    ...(birthDate ? { birthDate } : {}),
    ...(address ? { address } : {}),
    ...(photoURL ? { photoURL } : {}),
    passwordSalt,
    passwordHash,
    ...(typeof v.passwordUpdatedAt === "string" && v.passwordUpdatedAt
      ? { passwordUpdatedAt: v.passwordUpdatedAt }
      : {}),
    ...(recoverySalt && recoveryHash ? { recoverySalt, recoveryHash } : {}),
    ...(typeof v.recoveryUpdatedAt === "string" ? { recoveryUpdatedAt: v.recoveryUpdatedAt } : {}),
    ...(deviceTokenHashes && deviceTokenHashes.length > 0 ? { deviceTokenHashes } : {}),
    preferredLevel,
    progress: sanitizeProgressPayload(v.progress),
    customWords: sanitizeCustomWordList(v.customWords),
    ...(writingBoards ? { writingBoards } : {}),
    ...(isQuickGuest ? { isQuickGuest: true } : {}),
    ...(v.isGoogleLinked ? { isGoogleLinked: true } : {}),
    createdAt: typeof v.createdAt === "string" && v.createdAt ? v.createdAt : nowIso,
    updatedAt: typeof v.updatedAt === "string" && v.updatedAt ? v.updatedAt : nowIso,
  };
}

export function restoreSessionFromVaultOrDevice(params: {
  uid: string;
  deviceSecret: string;
  vault?: unknown;
  localProgress?: unknown;
  localCustomWords?: unknown;
  preferredLevel?: number;
}):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number } {
  const uid = String(params.uid || "").trim();
  if (!/^[a-zA-Z0-9_\-]{6,128}$/.test(uid)) {
    return { error: "Mã phiên người dùng không hợp lệ.", status: 400 };
  }
  const deviceHash = hashDeviceSecret(params.deviceSecret);
  if (!deviceHash) {
    return { error: "Thiếu khóa xác thực thiết bị hợp lệ.", status: 400 };
  }

  const store = ensureStoreLoaded();
  const existingUser = store.users[uid];
  const localProgClean = params.localProgress
    ? sanitizeProgressPayload(params.localProgress)
    : null;
  const localWordsClean = sanitizeCustomWordList(params.localCustomWords);

  if (existingUser) {
    if (!verifyDeviceHashTimingSafe(deviceHash, existingUser.deviceTokenHashes)) {
      return {
        error: "Phiên thiết bị cần xác nhận lại mật khẩu để đảm bảo an toàn.",
        status: 401,
      };
    }

    const cleanVault = sanitizeIncomingVaultRecord(params.vault);
    if (cleanVault && cleanVault.uid === uid) {
      existingUser.progress = mergeStoredProgress(existingUser.progress, cleanVault.progress);
      existingUser.customWords = mergeStoredCustomWords(
        existingUser.customWords,
        cleanVault.customWords
      );
      existingUser.preferredLevel = Math.max(
        existingUser.preferredLevel,
        cleanVault.preferredLevel
      );
    }
    if (localProgClean) {
      existingUser.progress = mergeStoredProgress(existingUser.progress, localProgClean);
    }
    if (localWordsClean.length > 0) {
      existingUser.customWords = mergeStoredCustomWords(
        existingUser.customWords,
        localWordsClean
      );
    }
    if (typeof params.preferredLevel === "number" && Number.isFinite(params.preferredLevel)) {
      const lvl = Math.max(1, Math.min(9, Math.floor(params.preferredLevel)));
      existingUser.preferredLevel = Math.max(existingUser.preferredLevel, lvl);
    }
    existingUser.updatedAt = new Date().toISOString();
    writeStore(store);

    return {
      user: toPublicUser(existingUser),
      token: issueSessionToken(uid),
      vault: { version: 2, ...existingUser },
    };
  }

  // Account missing from server store (e.g. after server update / restart) -> verify vault + deviceSecret
  const cleanVault = sanitizeIncomingVaultRecord(params.vault);
  if (!cleanVault || cleanVault.uid !== uid) {
    return { error: "Không tìm thấy bản sao lưu tài khoản hợp lệ.", status: 404 };
  }

  if (!verifyDeviceHashTimingSafe(deviceHash, cleanVault.deviceTokenHashes)) {
    return {
      error: "Không thể tự động khôi phục phiên vì thiết bị chưa được xác thực.",
      status: 401,
    };
  }

  const emailConflict = cleanVault.email
    ? findEmailOwnerOnServer(cleanVault.email, uid)
    : null;
  const phoneConflict = cleanVault.phone
    ? findPhoneOwnerOnServer(cleanVault.phone, uid)
    : null;
  if (emailConflict || phoneConflict) {
    return {
      error: "Email hoặc Số điện thoại này đã được liên kết với một tài khoản khác.",
      status: 409,
    };
  }

  if (localProgClean) {
    cleanVault.progress = mergeStoredProgress(cleanVault.progress, localProgClean);
  }
  if (localWordsClean.length > 0) {
    cleanVault.customWords = mergeStoredCustomWords(cleanVault.customWords, localWordsClean);
  }
  if (typeof params.preferredLevel === "number" && Number.isFinite(params.preferredLevel)) {
    cleanVault.preferredLevel = Math.max(
      cleanVault.preferredLevel,
      Math.max(1, Math.min(9, Math.floor(params.preferredLevel)))
    );
  }
  cleanVault.updatedAt = new Date().toISOString();
  store.users[uid] = cleanVault;
  writeStore(store);
  if (cleanVault.email) {
    syncUserEmailInRegistry(uid, cleanVault.email, "password");
  }
  if (cleanVault.phone) {
    syncUserPhoneInRegistry(uid, cleanVault.phone, "password");
  }

  return {
    user: toPublicUser(cleanVault),
    token: issueSessionToken(uid),
    vault: { version: 2, ...cleanVault },
  };
}

export function restoreAndAuthenticateAccount(params: {
  identifier: string;
  password: string;
  deviceSecret?: string;
  vault: unknown;
}):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number; code?: string } {
  const direct = authenticateAccount(
    params.identifier,
    params.password,
    params.deviceSecret
  );
  if (!("error" in direct)) {
    const cleanVault = sanitizeIncomingVaultRecord(params.vault);
    if (cleanVault && cleanVault.uid === direct.user.uid) {
      const store = ensureStoreLoaded();
      const user = store.users[direct.user.uid];
      if (user) {
        user.progress = mergeStoredProgress(user.progress, cleanVault.progress);
        user.customWords = mergeStoredCustomWords(user.customWords, cleanVault.customWords);
        user.preferredLevel = Math.max(user.preferredLevel, cleanVault.preferredLevel);
        user.updatedAt = new Date().toISOString();
        writeStore(store);
        return {
          user: toPublicUser(user),
          token: issueSessionToken(user.uid),
          vault: { version: 2, ...user },
        };
      }
    }
    return direct;
  }

  if (direct.status !== 404) {
    return direct;
  }

  const trimmed = params.identifier.trim();
  const cleanVault = sanitizeIncomingVaultRecord(params.vault);
  if (!cleanVault) {
    return direct;
  }

  const matchesIdentifier = trimmed.includes("@")
    ? Boolean(cleanVault.email) &&
      canonicalizeEmailKey(cleanVault.email) === canonicalizeEmailKey(trimmed)
    : Boolean(cleanVault.phone && normalizePhone(cleanVault.phone) === normalizePhone(trimmed));

  if (!matchesIdentifier) {
    return direct;
  }

  const trackerKey = `restore-login:${
    trimmed.includes("@") ? canonicalizeEmailKey(trimmed) : normalizePhone(trimmed)
  }`;
  const nowMs = Date.now();
  const tracker = resetAttemptTracker.get(trackerKey);
  if (tracker && tracker.lockedUntil > nowMs) {
    const waitMin = Math.ceil((tracker.lockedUntil - nowMs) / 60000);
    return {
      error: `Nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau khoảng ${waitMin} phút.`,
      status: 429,
      code: "LOCKED",
    };
  }

  if (!verifySecret(params.password, cleanVault.passwordSalt, cleanVault.passwordHash)) {
    const nextFailures = (tracker?.failures || 0) + 1;
    if (nextFailures >= MAX_RESET_FAILURES) {
      resetAttemptTracker.set(trackerKey, {
        failures: 0,
        lockedUntil: nowMs + RESET_LOCKOUT_MS,
      });
      return {
        error: "Nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau 10 phút.",
        status: 429,
        code: "LOCKED",
      };
    }
    resetAttemptTracker.set(trackerKey, { failures: nextFailures, lockedUntil: 0 });
    return {
      error: "Email / SĐT hoặc mật khẩu chưa chính xác.",
      status: 401,
      code: "INVALID_CREDENTIALS",
    };
  }

  if (cleanVault.email && findEmailOwnerOnServer(cleanVault.email, cleanVault.uid)) {
    return {
      error: "Email này đã thuộc về một tài khoản khác trên hệ thống.",
      status: 409,
      code: "EMAIL_CONFLICT",
    };
  }
  if (cleanVault.phone && findPhoneOwnerOnServer(cleanVault.phone, cleanVault.uid)) {
    return {
      error: "Số điện thoại này đã thuộc về một tài khoản khác trên hệ thống.",
      status: 409,
      code: "PHONE_CONFLICT",
    };
  }

  resetAttemptTracker.delete(trackerKey);
  const store = ensureStoreLoaded();
  cleanVault.deviceTokenHashes = appendDeviceTokenHash(
    cleanVault.deviceTokenHashes,
    params.deviceSecret
  );
  cleanVault.updatedAt = new Date().toISOString();
  store.users[cleanVault.uid] = cleanVault;
  writeStore(store);
  if (cleanVault.email) {
    syncUserEmailInRegistry(cleanVault.uid, cleanVault.email, "password");
  }
  if (cleanVault.phone) {
    syncUserPhoneInRegistry(cleanVault.uid, cleanVault.phone, "password");
  }

  return {
    user: toPublicUser(cleanVault),
    token: issueSessionToken(cleanVault.uid),
    vault: { version: 2, ...cleanVault },
  };
}

export function restoreAndResetPassword(params: {
  channel: ContactChannel;
  contact: string;
  recoveryCode: string;
  newPassword: string;
  deviceSecret?: string;
  vault: unknown;
}):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number } {
  const direct = resetAccountPassword({
    channel: params.channel,
    contact: params.contact,
    recoveryCode: params.recoveryCode,
    newPassword: params.newPassword,
    deviceSecret: params.deviceSecret,
  });
  if (!("error" in direct) || direct.status !== 404) {
    return direct;
  }

  const normRes = normalizeContact(params.channel, params.contact);
  if (!normRes.valid) {
    return { error: normRes.error, status: 400 };
  }
  const cleanVault = sanitizeIncomingVaultRecord(params.vault);
  if (!cleanVault) {
    return direct;
  }

  const matchesContact =
    params.channel === "email"
      ? Boolean(cleanVault.email) &&
        canonicalizeEmailKey(cleanVault.email) === canonicalizeEmailKey(normRes.normalized)
      : Boolean(cleanVault.phone && normalizePhone(cleanVault.phone) === normRes.normalized);
  if (!matchesContact) {
    return direct;
  }

  if (!cleanVault.recoverySalt || !cleanVault.recoveryHash) {
    return {
      error: "Tài khoản này chưa thiết lập mã bảo mật khôi phục.",
      status: 400,
    };
  }

  const trackerKey = `${params.channel}:${
    params.channel === "email"
      ? canonicalizeEmailKey(normRes.normalized)
      : normRes.normalized
  }`;
  const nowMs = Date.now();
  const tracker = resetAttemptTracker.get(trackerKey);
  if (tracker && tracker.lockedUntil > nowMs) {
    const waitMin = Math.ceil((tracker.lockedUntil - nowMs) / 60000);
    return {
      error: `Nhập sai mã khôi phục quá nhiều lần. Vui lòng thử lại sau khoảng ${waitMin} phút.`,
      status: 429,
    };
  }

  if (!verifySecret(params.recoveryCode.trim(), cleanVault.recoverySalt, cleanVault.recoveryHash)) {
    const nextFailures = (tracker?.failures || 0) + 1;
    if (nextFailures >= MAX_RESET_FAILURES) {
      resetAttemptTracker.set(trackerKey, {
        failures: 0,
        lockedUntil: nowMs + RESET_LOCKOUT_MS,
      });
      return {
        error: "Mã bảo mật khôi phục không đúng. Tạm khóa khôi phục trong 10 phút.",
        status: 429,
      };
    }
    resetAttemptTracker.set(trackerKey, { failures: nextFailures, lockedUntil: 0 });
    return {
      error: `Mã bảo mật khôi phục chưa chính xác (còn ${MAX_RESET_FAILURES - nextFailures} lần thử).`,
      status: 401,
    };
  }

  if (cleanVault.email && findEmailOwnerOnServer(cleanVault.email, cleanVault.uid)) {
    return {
      error: "Email này đã thuộc về một tài khoản khác trên hệ thống.",
      status: 409,
    };
  }
  if (cleanVault.phone && findPhoneOwnerOnServer(cleanVault.phone, cleanVault.uid)) {
    return {
      error: "Số điện thoại này đã thuộc về một tài khoản khác trên hệ thống.",
      status: 409,
    };
  }

  resetAttemptTracker.delete(trackerKey);
  const nowIso = new Date().toISOString();
  const nextSalt = crypto.randomBytes(16).toString("hex");
  cleanVault.passwordSalt = nextSalt;
  cleanVault.passwordHash = hashSecret(params.newPassword, nextSalt);
  cleanVault.passwordUpdatedAt = nowIso;
  cleanVault.deviceTokenHashes = appendDeviceTokenHash(
    cleanVault.deviceTokenHashes,
    params.deviceSecret
  );
  cleanVault.updatedAt = nowIso;

  const store = ensureStoreLoaded();
  store.users[cleanVault.uid] = cleanVault;
  writeStore(store);
  if (cleanVault.email) {
    syncUserEmailInRegistry(cleanVault.uid, cleanVault.email, "password");
  }
  if (cleanVault.phone) {
    syncUserPhoneInRegistry(cleanVault.uid, cleanVault.phone, "password");
  }

  return {
    user: toPublicUser(cleanVault),
    token: issueSessionToken(cleanVault.uid),
    vault: { version: 2, ...cleanVault },
  };
}

export function getAccountData(uid: string): PublicUserRecord | null {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) return null;
  return toPublicUser(user);
}

export function updateAccountProfile(
  uid: string,
  params: {
    displayName?: unknown;
    photoURL?: unknown;
    email?: unknown;
    phone?: unknown;
    birthDate?: unknown;
    address?: unknown;
  }
): { user: PublicUserRecord } | { error: string; status: number } {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) {
    return { error: "Không tìm thấy tài khoản.", status: 404 };
  }

  let changed = false;
  let nextEmail = user.email || "";
  let nextPhone = user.phone || "";

  if (params.displayName !== undefined) {
    const cleanName = String(params.displayName || "").trim().slice(0, 120);
    if (!cleanName) {
      return { error: "Họ và tên hiển thị không được để trống.", status: 400 };
    }
    user.displayName = cleanName;
    changed = true;
  }

  if (params.photoURL !== undefined) {
    const cleanPhoto =
      params.photoURL === null ? "" : sanitizePhotoUrl(params.photoURL);
    if (cleanPhoto === null) {
      return {
        error: "Ảnh đại diện không hợp lệ hoặc vượt quá kích thước cho phép.",
        status: 400,
      };
    }
    user.photoURL = cleanPhoto;
    changed = true;
  }

  if (params.email !== undefined) {
    const rawEmail = String(params.email || "").trim();
    if (!rawEmail) {
      nextEmail = "";
    } else {
      const norm = normalizeContact("email", rawEmail);
      if (!norm.valid) {
        return { error: norm.error, status: 400 };
      }
      const existingOwner = findEmailOwnerOnServer(norm.normalized, uid);
      if (existingOwner) {
        return {
          error:
            "Email / Gmail này đã được tài khoản khác sử dụng. Mỗi email chỉ liên kết được 1 tài khoản.",
          status: 409,
        };
      }
      nextEmail = norm.normalized;
    }
    changed = true;
  }

  if (params.phone !== undefined) {
    const rawPhone = String(params.phone || "").trim();
    if (!rawPhone) {
      nextPhone = "";
    } else {
      const norm = normalizeContact("phone", rawPhone);
      if (!norm.valid) {
        return { error: norm.error, status: 400 };
      }
      const existingPhoneOwner = findPhoneOwnerOnServer(norm.normalized, uid);
      if (existingPhoneOwner) {
        return {
          error:
            "Số điện thoại này đã được tài khoản khác sử dụng. Mỗi số điện thoại chỉ liên kết được 1 tài khoản.",
          status: 409,
        };
      }
      nextPhone = norm.normalized;
    }
    changed = true;
  }

  if (!user.isQuickGuest && !nextEmail && !nextPhone) {
    return {
      error: "Cần giữ lại ít nhất Email / Gmail hoặc Số điện thoại để đăng nhập tài khoản.",
      status: 400,
    };
  }
  user.email = nextEmail;
  if (nextPhone) {
    user.phone = nextPhone;
  } else {
    delete user.phone;
  }
  if (user.isQuickGuest && (nextEmail || nextPhone)) {
    user.isQuickGuest = false;
  }

  if (params.birthDate !== undefined) {
    const cleanBirth = sanitizeBirthDate(params.birthDate);
    if (cleanBirth === null) {
      return {
        error: "Ngày tháng năm sinh không hợp lệ (định dạng YYYY-MM-DD).",
        status: 400,
      };
    }
    user.birthDate = cleanBirth;
    changed = true;
  }

  if (params.address !== undefined) {
    const cleanAddr = sanitizeAddress(params.address);
    if (cleanAddr === null) {
      return {
        error: "Địa chỉ nơi ở không hợp lệ hoặc vượt quá 200 ký tự.",
        status: 400,
      };
    }
    user.address = cleanAddr;
    changed = true;
  }

  if (changed) {
    user.updatedAt = new Date().toISOString();
    writeStore(store);
    if (params.email !== undefined) {
      syncUserEmailInRegistry(uid, nextEmail, "password");
    }
    if (params.phone !== undefined) {
      syncUserPhoneInRegistry(uid, nextPhone, "password");
    }
  }

  return { user: toPublicUser(user) };
}

export function changeAccountPassword(
  uid: string,
  params: { currentPassword: string; newPassword: string; deviceSecret?: string }
):
  | { user: PublicUserRecord; token: string; vault: ExportedVaultSnapshot }
  | { error: string; status: number } {
  const trackerKey = `pw-change:${uid}`;
  const nowMs = Date.now();
  const tracker = resetAttemptTracker.get(trackerKey);
  if (tracker && tracker.lockedUntil > nowMs) {
    const waitMin = Math.ceil((tracker.lockedUntil - nowMs) / 60000);
    return {
      error: `Nhập sai mật khẩu hiện tại quá nhiều lần. Vui lòng thử lại sau ${waitMin} phút.`,
      status: 429,
    };
  }

  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) {
    return { error: "Không tìm thấy tài khoản.", status: 404 };
  }

  if (!params.currentPassword) {
    return { error: "Vui lòng nhập mật khẩu hiện tại.", status: 400 };
  }

  if (!verifySecret(params.currentPassword, user.passwordSalt, user.passwordHash)) {
    const nextFailures = (tracker?.failures || 0) + 1;
    if (nextFailures >= MAX_RESET_FAILURES) {
      resetAttemptTracker.set(trackerKey, {
        failures: 0,
        lockedUntil: nowMs + RESET_LOCKOUT_MS,
      });
      return {
        error: "Mật khẩu hiện tại không đúng. Tạm khóa đổi mật khẩu trong 10 phút.",
        status: 429,
      };
    }
    resetAttemptTracker.set(trackerKey, {
      failures: nextFailures,
      lockedUntil: 0,
    });
    return {
      error: `Mật khẩu hiện tại chưa chính xác (còn ${MAX_RESET_FAILURES - nextFailures} lần thử).`,
      status: 401,
    };
  }

  if (params.newPassword.length < 6 || params.newPassword.length > 128) {
    return {
      error: "Mật khẩu mới phải có độ dài từ 6 đến 128 ký tự.",
      status: 400,
    };
  }

  if (verifySecret(params.newPassword, user.passwordSalt, user.passwordHash)) {
    return {
      error: "Mật khẩu mới cần khác mật khẩu hiện tại.",
      status: 400,
    };
  }

  resetAttemptTracker.delete(trackerKey);
  const nowIso = new Date().toISOString();
  const nextSalt = crypto.randomBytes(16).toString("hex");
  user.passwordSalt = nextSalt;
  user.passwordHash = hashSecret(params.newPassword, nextSalt);
  user.passwordUpdatedAt = nowIso;
  const nextHashes = appendDeviceTokenHash(user.deviceTokenHashes, params.deviceSecret);
  if (nextHashes) user.deviceTokenHashes = nextHashes;
  user.updatedAt = nowIso;
  writeStore(store);

  return {
    user: toPublicUser(user),
    token: issueSessionToken(uid),
    vault: { version: 2, ...user },
  };
}

export function getExtendedProfile(uid: string): ExtendedProfileRecord {
  const store = ensureExtendedStoreLoaded();
  return (
    store[uid] || {
      contactEmail: "",
      phone: "",
      birthDate: "",
      address: "",
      updatedAt: "",
    }
  );
}

export function updateExtendedProfile(
  uid: string,
  params: {
    contactEmail?: unknown;
    phone?: unknown;
    birthDate?: unknown;
    address?: unknown;
  }
): { profile: ExtendedProfileRecord } | { error: string; status: number } {
  const store = ensureExtendedStoreLoaded();
  const current: ExtendedProfileRecord = store[uid] || {
    contactEmail: "",
    phone: "",
    birthDate: "",
    address: "",
    updatedAt: "",
  };

  if (params.contactEmail !== undefined) {
    const rawEmail = String(params.contactEmail || "").trim();
    if (!rawEmail) {
      current.contactEmail = "";
    } else {
      const norm = normalizeContact("email", rawEmail);
      if (!norm.valid) {
        return { error: norm.error, status: 400 };
      }
      const existingOwner = findEmailOwnerOnServer(norm.normalized, uid);
      if (existingOwner) {
        return {
          error:
            "Email / Gmail này đã được tài khoản khác sử dụng. Mỗi email chỉ liên kết được 1 tài khoản.",
          status: 409,
        };
      }
      current.contactEmail = norm.normalized;
    }
  }

  if (params.phone !== undefined) {
    const rawPhone = String(params.phone || "").trim();
    if (!rawPhone) {
      current.phone = "";
    } else {
      const norm = normalizeContact("phone", rawPhone);
      if (!norm.valid) {
        return { error: norm.error, status: 400 };
      }
      const existingPhoneOwner = findPhoneOwnerOnServer(norm.normalized, uid);
      if (existingPhoneOwner) {
        return {
          error:
            "Số điện thoại này đã được tài khoản khác sử dụng. Mỗi số điện thoại chỉ liên kết được 1 tài khoản.",
          status: 409,
        };
      }
      current.phone = norm.normalized;
    }
  }

  if (params.birthDate !== undefined) {
    const cleanBirth = sanitizeBirthDate(params.birthDate);
    if (cleanBirth === null) {
      return {
        error: "Ngày tháng năm sinh không hợp lệ (định dạng YYYY-MM-DD).",
        status: 400,
      };
    }
    current.birthDate = cleanBirth;
  }

  if (params.address !== undefined) {
    const cleanAddr = sanitizeAddress(params.address);
    if (cleanAddr === null) {
      return {
        error: "Địa chỉ nơi ở không hợp lệ hoặc vượt quá 200 ký tự.",
        status: 400,
      };
    }
    current.address = cleanAddr;
  }

  current.updatedAt = new Date().toISOString();
  store[uid] = current;
  writeExtendedStore(store);
  if (params.contactEmail !== undefined) {
    syncUserEmailInRegistry(uid, current.contactEmail || "", "google");
  }
  if (params.phone !== undefined) {
    syncUserPhoneInRegistry(uid, current.phone || "", "google");
  }

  return { profile: current };
}

export function updateAccountRecoveryCode(
  uid: string,
  params: { currentPassword: string; newRecoveryCode: string }
): { user: PublicUserRecord } | { error: string; status: number } {
  const trackerKey = `recovery-update:${uid}`;
  const nowMs = Date.now();
  const tracker = resetAttemptTracker.get(trackerKey);
  if (tracker && tracker.lockedUntil > nowMs) {
    const waitMin = Math.ceil((tracker.lockedUntil - nowMs) / 60000);
    return {
      error: `Nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau ${waitMin} phút.`,
      status: 429,
    };
  }

  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) {
    return { error: "Không tìm thấy tài khoản.", status: 404 };
  }

  if (!params.currentPassword) {
    return { error: "Vui lòng nhập mật khẩu hiện tại để xác nhận.", status: 400 };
  }

  if (!verifySecret(params.currentPassword, user.passwordSalt, user.passwordHash)) {
    const nextFailures = (tracker?.failures || 0) + 1;
    if (nextFailures >= MAX_RESET_FAILURES) {
      resetAttemptTracker.set(trackerKey, {
        failures: 0,
        lockedUntil: nowMs + RESET_LOCKOUT_MS,
      });
      return {
        error: "Mật khẩu hiện tại không đúng. Tạm khóa thay đổi mã bảo mật trong 10 phút.",
        status: 429,
      };
    }
    resetAttemptTracker.set(trackerKey, {
      failures: nextFailures,
      lockedUntil: 0,
    });
    return {
      error: `Mật khẩu hiện tại chưa chính xác (còn ${MAX_RESET_FAILURES - nextFailures} lần thử).`,
      status: 401,
    };
  }

  const cleanRecovery = params.newRecoveryCode.trim();
  if (cleanRecovery.length < 4 || cleanRecovery.length > 64) {
    return {
      error: "Mã bảo mật khôi phục mật khẩu cần từ 4 đến 64 ký tự.",
      status: 400,
    };
  }

  resetAttemptTracker.delete(trackerKey);
  if (user.email) {
    resetAttemptTracker.delete(`email:${user.email.toLowerCase()}`);
  }
  if (user.phone) {
    resetAttemptTracker.delete(`phone:${normalizePhone(user.phone)}`);
  }

  const nowIso = new Date().toISOString();
  const nextRecoverySalt = crypto.randomBytes(16).toString("hex");
  user.recoverySalt = nextRecoverySalt;
  user.recoveryHash = hashSecret(cleanRecovery, nextRecoverySalt);
  user.recoveryUpdatedAt = nowIso;
  user.updatedAt = nowIso;
  writeStore(store);

  return { user: toPublicUser(user) };
}

export function verifyAccountRecoveryCode(
  uid: string,
  recoveryCode: string
): { valid: boolean; message: string } | { error: string; status: number } {
  const trackerKey = `recovery-verify:${uid}`;
  const nowMs = Date.now();
  const tracker = resetAttemptTracker.get(trackerKey);
  if (tracker && tracker.lockedUntil > nowMs) {
    const waitMin = Math.ceil((tracker.lockedUntil - nowMs) / 60000);
    return {
      error: `Kiểm tra sai quá nhiều lần. Vui lòng thử lại sau ${waitMin} phút.`,
      status: 429,
    };
  }

  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) {
    return { error: "Không tìm thấy tài khoản.", status: 404 };
  }

  if (!user.recoverySalt || !user.recoveryHash) {
    return {
      error: "Tài khoản chưa thiết lập mã bảo mật khôi phục.",
      status: 400,
    };
  }

  const cleanCode = recoveryCode.trim();
  if (!cleanCode) {
    return { error: "Vui lòng nhập mã bảo mật cần kiểm tra.", status: 400 };
  }

  const isMatch = verifySecret(cleanCode, user.recoverySalt, user.recoveryHash);
  if (!isMatch) {
    const nextFailures = (tracker?.failures || 0) + 1;
    if (nextFailures >= MAX_RESET_FAILURES) {
      resetAttemptTracker.set(trackerKey, {
        failures: 0,
        lockedUntil: nowMs + RESET_LOCKOUT_MS,
      });
      return {
        error: "Nhập sai quá nhiều lần. Tạm khóa kiểm tra mã trong 10 phút.",
        status: 429,
      };
    }
    resetAttemptTracker.set(trackerKey, {
      failures: nextFailures,
      lockedUntil: 0,
    });
    return {
      valid: false,
      message: `Mã chưa khớp với mã đã lưu (còn ${MAX_RESET_FAILURES - nextFailures} lần thử).`,
    };
  }

  resetAttemptTracker.delete(trackerKey);
  return {
    valid: true,
    message: "Mã bảo mật chính xác! Bạn có thể dùng mã này khi quên mật khẩu.",
  };
}

export function updateAccountProgress(
  uid: string,
  rawProgress: unknown,
  options?: { replace?: boolean }
): StoredProgress | null {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) return null;
  const cleanIncoming = sanitizeProgressPayload(rawProgress);
  const nextProgress = options?.replace
    ? cleanIncoming
    : mergeStoredProgress(user.progress, cleanIncoming);
  user.progress = nextProgress;
  user.updatedAt = new Date().toISOString();
  writeStore(store);
  return nextProgress;
}

export function updateAccountPreferredLevel(uid: string, level: number): number | null {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) return null;
  const cleanLevel = Math.max(1, Math.min(9, Math.floor(Number(level) || 1)));
  user.preferredLevel = cleanLevel;
  user.updatedAt = new Date().toISOString();
  writeStore(store);
  return cleanLevel;
}

export function addAccountCustomWords(uid: string, rawWords: unknown[]): StoredVocabWord[] | null {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) return null;

  const existingKeys = new Set(
    user.customWords.map((w) => `${w.level}:${w.hanzi}`)
  );
  const additions: StoredVocabWord[] = [];
  for (const item of rawWords.slice(0, 50)) {
    if (!item || typeof item !== "object") continue;
    const w = item as Record<string, unknown>;
    const level = Math.max(1, Math.min(9, Math.floor(Number(w.level) || 1)));
    const hanzi = String(w.hanzi || "").trim().slice(0, 40);
    const pinyin = String(w.pinyin || "").trim().slice(0, 120);
    const meaning = String(w.meaning || "").trim().slice(0, 300);
    if (!hanzi || !pinyin || !meaning) continue;
    const key = `${level}:${hanzi}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const id = String(w.id || `ai-h${level}-${Date.now()}`)
      .replace(/[^a-zA-Z0-9_\-]/g, "-")
      .slice(0, 128);
    additions.push({
      id,
      level,
      hanzi,
      pinyin,
      meaning,
      partOfSpeech: String(w.partOfSpeech || "").slice(0, 80),
      radicalNote: String(w.radicalNote || "").slice(0, 300),
      strokesCount: Math.max(0, Math.min(100, Math.floor(Number(w.strokesCount) || 0))),
      writingTip: String(w.writingTip || "").slice(0, 500),
      exampleHanzi: String(w.exampleHanzi || "").slice(0, 300),
      examplePinyin: String(w.examplePinyin || "").slice(0, 400),
      exampleMeaning: String(w.exampleMeaning || "").slice(0, 400),
      isAiGenerated: Boolean(w.isAiGenerated ?? true),
    });
  }

  if (additions.length > 0) {
    user.customWords = [...additions, ...user.customWords].slice(0, 1000);
    user.updatedAt = new Date().toISOString();
    writeStore(store);
  }
  return user.customWords;
}

export function updateAccountWritingBoards(uid: string, rawBoards: unknown): boolean {
  const store = ensureStoreLoaded();
  const user = store.users[uid];
  if (!user) return false;
  const cleanBoards = sanitizeWritingBoards(rawBoards);
  if (!cleanBoards) return true;
  user.writingBoards = cleanBoards;
  user.updatedAt = new Date().toISOString();
  writeStore(store);
  return true;
}

export function linkGoogleAccountPassword(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  preferredLevel?: number;
  progress?: unknown;
  customWords?: unknown;
  writingBoards?: unknown;
  currentPassword?: string;
  newPassword: string;
  recoveryCode?: string;
  deviceSecret?: string;
}):
  | { user: PublicUserRecord; vault: ExportedVaultSnapshot; migratedFromUid?: string }
  | { error: string; status: number } {
  const uid = String(params.uid || "").trim();
  if (!/^[a-zA-Z0-9_\-]{6,128}$/.test(uid)) {
    return { error: "Mã tài khoản Google không hợp lệ.", status: 400 };
  }
  const normEmail = normalizeContact("email", params.email || "");
  if (!normEmail.valid) {
    return { error: normEmail.error, status: 400 };
  }
  if (typeof params.newPassword !== "string" || params.newPassword.length < 6 || params.newPassword.length > 128) {
    return { error: "Mật khẩu phải có độ dài từ 6 đến 128 ký tự.", status: 400 };
  }

  const store = ensureStoreLoaded();
  const existing = store.users[uid];

  // If this Google account already linked a password previously, verify currentPassword when changing it
  if (existing?.isGoogleLinked && existing.passwordHash) {
    const curr = String(params.currentPassword || "");
    if (!curr) {
      return { error: "Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu mới.", status: 400 };
    }
    if (!verifySecret(curr, existing.passwordSalt, existing.passwordHash)) {
      return { error: "Mật khẩu hiện tại chưa chính xác.", status: 401 };
    }
  }

  const emailCanon = canonicalizeEmailKey(normEmail.normalized);
  // If an earlier standalone password account exists with the exact same verified email, merge it into this Google UID
  const duplicateEntry = Object.values(store.users).find(
    (u) => u.uid !== uid && Boolean(u.email) && canonicalizeEmailKey(u.email) === emailCanon
  );

  const extStore = ensureExtendedStoreLoaded();
  const extProfile = extStore[uid];

  const incomingProg = params.progress
    ? sanitizeProgressPayload(params.progress)
    : undefined;
  let mergedProgress = mergeStoredProgress(existing?.progress, incomingProg);
  if (duplicateEntry) {
    mergedProgress = mergeStoredProgress(mergedProgress, duplicateEntry.progress);
  }

  const incomingWords = sanitizeCustomWordList(params.customWords);
  let mergedWords = mergeStoredCustomWords(existing?.customWords || [], incomingWords);
  if (duplicateEntry) {
    mergedWords = mergeStoredCustomWords(mergedWords, duplicateEntry.customWords);
  }

  const incomingBoards = sanitizeWritingBoards(params.writingBoards);
  const mergedBoards = mergeWritingBoards(
    mergeWritingBoards(duplicateEntry?.writingBoards, existing?.writingBoards),
    incomingBoards
  );

  const cleanLevel = Math.max(
    existing?.preferredLevel || 1,
    duplicateEntry?.preferredLevel || 1,
    Math.max(1, Math.min(9, Math.floor(Number(params.preferredLevel || 1))))
  );

  const cleanName =
    duplicateEntry?.displayName ||
    existing?.displayName ||
    String(params.displayName || "").trim().slice(0, 120) ||
    normEmail.normalized.split("@")[0] ||
    "Học viên HSK";
  const cleanPhoto =
    duplicateEntry?.photoURL ??
    existing?.photoURL ??
    sanitizePhotoUrl(params.photoURL || "") ??
    "";
  const cleanPhone =
    duplicateEntry?.phone ||
    existing?.phone ||
    (params.phone && normalizeContact("phone", params.phone).valid
      ? normalizePhone(params.phone)
      : undefined) ||
    (extProfile?.phone ? normalizePhone(extProfile.phone) : undefined);
  const cleanBirthDate =
    duplicateEntry?.birthDate ??
    existing?.birthDate ??
    (params.birthDate !== undefined ? sanitizeBirthDate(params.birthDate) : null) ??
    extProfile?.birthDate;
  const cleanAddress =
    duplicateEntry?.address ??
    existing?.address ??
    (params.address !== undefined ? sanitizeAddress(params.address) : null) ??
    extProfile?.address;

  const nowIso = new Date().toISOString();
  const nextSalt = crypto.randomBytes(16).toString("hex");
  const nextHash = hashSecret(params.newPassword, nextSalt);

  let recoverySalt = existing?.recoverySalt || duplicateEntry?.recoverySalt;
  let recoveryHash = existing?.recoveryHash || duplicateEntry?.recoveryHash;
  let recoveryUpdatedAt = existing?.recoveryUpdatedAt || duplicateEntry?.recoveryUpdatedAt;
  const cleanRecovery = String(params.recoveryCode || "").trim();
  if (cleanRecovery) {
    if (cleanRecovery.length < 4 || cleanRecovery.length > 64) {
      return {
        error: "Mã bảo mật khôi phục cần từ 4 đến 64 ký tự.",
        status: 400,
      };
    }
    recoverySalt = crypto.randomBytes(16).toString("hex");
    recoveryHash = hashSecret(cleanRecovery, recoverySalt);
    recoveryUpdatedAt = nowIso;
  }

  const deviceTokenHashes = appendDeviceTokenHash(
    existing?.deviceTokenHashes || duplicateEntry?.deviceTokenHashes,
    params.deviceSecret
  );

  const record: StoredUserRecord = {
    uid,
    displayName: cleanName,
    email: normEmail.normalized,
    ...(cleanPhone ? { phone: cleanPhone } : {}),
    ...(cleanBirthDate ? { birthDate: cleanBirthDate } : {}),
    ...(cleanAddress ? { address: cleanAddress } : {}),
    ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
    passwordSalt: nextSalt,
    passwordHash: nextHash,
    passwordUpdatedAt: nowIso,
    ...(recoverySalt && recoveryHash ? { recoverySalt, recoveryHash } : {}),
    ...(recoveryUpdatedAt ? { recoveryUpdatedAt } : {}),
    ...(deviceTokenHashes ? { deviceTokenHashes } : {}),
    preferredLevel: cleanLevel,
    progress: mergedProgress,
    customWords: mergedWords,
    ...(mergedBoards ? { writingBoards: mergedBoards } : {}),
    isGoogleLinked: true,
    createdAt: existing?.createdAt || duplicateEntry?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (duplicateEntry) {
    delete store.users[duplicateEntry.uid];
  }
  store.users[uid] = record;
  writeStore(store);
  syncUserEmailInRegistry(uid, normEmail.normalized, "google", true);
  if (cleanPhone) {
    syncUserPhoneInRegistry(uid, cleanPhone, "google");
  }
  if (cleanPhone || cleanBirthDate || cleanAddress) {
    extStore[uid] = {
      contactEmail: normEmail.normalized,
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanBirthDate ? { birthDate: cleanBirthDate } : {}),
      ...(cleanAddress ? { address: cleanAddress } : {}),
      updatedAt: nowIso,
    };
    writeExtendedStore(extStore);
  }

  return {
    user: toPublicUser(record),
    vault: { version: 2, ...record },
    ...(duplicateEntry ? { migratedFromUid: duplicateEntry.uid } : {}),
  };
}

function mergeRecordsForGoogleSync(
  base: StoredUserRecord | undefined,
  incoming: StoredUserRecord,
  targetUid: string
): StoredUserRecord {
  if (!base) {
    return {
      ...incoming,
      uid: targetUid,
      isGoogleLinked: true,
    };
  }

  const basePwTime = base.passwordUpdatedAt || base.createdAt || "";
  const incPwTime = incoming.passwordUpdatedAt || incoming.createdAt || "";
  const baseHasPw = Boolean(base.passwordHash && !base.isQuickGuest);
  const incHasPw = Boolean(incoming.passwordHash && !incoming.isQuickGuest);

  const pickIncomingPassword =
    (!baseHasPw && incHasPw) ||
    (baseHasPw && incHasPw && incPwTime > basePwTime);

  const passwordSalt = pickIncomingPassword ? incoming.passwordSalt : base.passwordSalt;
  const passwordHash = pickIncomingPassword ? incoming.passwordHash : base.passwordHash;
  const passwordUpdatedAt = pickIncomingPassword
    ? incoming.passwordUpdatedAt || base.passwordUpdatedAt
    : base.passwordUpdatedAt || incoming.passwordUpdatedAt;

  const baseHasRec = Boolean(base.recoverySalt && base.recoveryHash);
  const incHasRec = Boolean(incoming.recoverySalt && incoming.recoveryHash);
  const pickIncomingRec =
    (!baseHasRec && incHasRec) ||
    (baseHasRec &&
      incHasRec &&
      (incoming.recoveryUpdatedAt || "") > (base.recoveryUpdatedAt || ""));

  const recoverySalt = pickIncomingRec ? incoming.recoverySalt : base.recoverySalt;
  const recoveryHash = pickIncomingRec ? incoming.recoveryHash : base.recoveryHash;
  const recoveryUpdatedAt = pickIncomingRec
    ? incoming.recoveryUpdatedAt || base.recoveryUpdatedAt
    : base.recoveryUpdatedAt || incoming.recoveryUpdatedAt;

  const mergedDeviceHashes = Array.from(
    new Set([
      ...(Array.isArray(base.deviceTokenHashes) ? base.deviceTokenHashes : []),
      ...(Array.isArray(incoming.deviceTokenHashes) ? incoming.deviceTokenHashes : []),
    ])
  ).slice(-12);

  return {
    ...incoming,
    ...base,
    uid: targetUid,
    email: base.email || incoming.email,
    displayName: base.displayName || incoming.displayName,
    photoURL: base.photoURL || incoming.photoURL,
    phone: base.phone || incoming.phone,
    birthDate: base.birthDate || incoming.birthDate,
    address: base.address || incoming.address,
    passwordSalt,
    passwordHash,
    ...(passwordUpdatedAt ? { passwordUpdatedAt } : {}),
    ...(recoverySalt && recoveryHash ? { recoverySalt, recoveryHash } : {}),
    ...(recoveryUpdatedAt ? { recoveryUpdatedAt } : {}),
    ...(mergedDeviceHashes.length > 0 ? { deviceTokenHashes: mergedDeviceHashes } : {}),
    preferredLevel: Math.max(base.preferredLevel || 1, incoming.preferredLevel || 1),
    progress: mergeStoredProgress(base.progress, incoming.progress),
    customWords: mergeStoredCustomWords(base.customWords, incoming.customWords),
    writingBoards: mergeWritingBoards(base.writingBoards, incoming.writingBoards),
    isGoogleLinked: true,
    createdAt:
      base.createdAt && incoming.createdAt
        ? base.createdAt <= incoming.createdAt
          ? base.createdAt
          : incoming.createdAt
        : base.createdAt || incoming.createdAt,
  };
}

export function syncGoogleAccountMirror(params: {
  uid: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  preferredLevel?: number;
  progress?: unknown;
  customWords?: unknown;
  writingBoards?: unknown;
  explicitWritingBoards?: boolean;
  preferIncomingProfile?: boolean;
  deviceSecret?: string;
  cloudVault?: unknown;
  localMatchingVault?: unknown;
}): {
  hasLinkedPassword: boolean;
  user?: PublicUserRecord;
  vault?: ExportedVaultSnapshot;
  migratedFromUid?: string;
} {
  const uid = String(params.uid || "").trim();
  if (!uid) return { hasLinkedPassword: false };

  const verifiedEmailNorm =
    params.email && params.email.includes("@")
      ? normalizeContact("email", params.email)
      : null;
  const verifiedEmail =
    verifiedEmailNorm && verifiedEmailNorm.valid ? verifiedEmailNorm.normalized : undefined;
  const verifiedEmailCanon = verifiedEmail
    ? canonicalizeEmailKey(verifiedEmail)
    : undefined;

  if (verifiedEmail) {
    syncUserEmailInRegistry(uid, verifiedEmail, "google", false);
  }

  const store = ensureStoreLoaded();
  let record = store.users[uid];
  let migratedFromUid: string | undefined;
  let mutated = false;

  // 1. Hydrate from owner's Firestore private vault if provided (recovers across containers/devices)
  const cleanCloudVault = sanitizeIncomingVaultRecord(params.cloudVault);
  if (
    cleanCloudVault &&
    cleanCloudVault.uid === uid &&
    !cleanCloudVault.isQuickGuest &&
    (!verifiedEmailCanon ||
      !cleanCloudVault.email ||
      canonicalizeEmailKey(cleanCloudVault.email) === verifiedEmailCanon)
  ) {
    const cloudRecord: StoredUserRecord = {
      ...cleanCloudVault,
      ...(verifiedEmail ? { email: verifiedEmail } : {}),
    };
    record = mergeRecordsForGoogleSync(record, cloudRecord, uid);
    mutated = true;
  }

  // 2. Merge any standalone Email+Password account on server with the same verified Gmail
  if (verifiedEmailCanon) {
    const matching = Object.values(store.users).find(
      (u) =>
        u.uid !== uid &&
        Boolean(u.email) &&
        canonicalizeEmailKey(u.email) === verifiedEmailCanon
    );
    if (matching) {
      migratedFromUid = matching.uid;
      record = mergeRecordsForGoogleSync(record, matching, uid);
      delete store.users[matching.uid];
      mutated = true;
    }
  }

  // 3. Rescue any browser-local matching vault for the same verified Gmail (when user registered on another container before signing in via Google)
  const cleanLocalVault = sanitizeIncomingVaultRecord(params.localMatchingVault);
  if (
    cleanLocalVault &&
    !cleanLocalVault.isQuickGuest &&
    verifiedEmailCanon &&
    cleanLocalVault.email &&
    canonicalizeEmailKey(cleanLocalVault.email) === verifiedEmailCanon
  ) {
    if (cleanLocalVault.uid !== uid && !migratedFromUid) {
      migratedFromUid = cleanLocalVault.uid;
    }
    record = mergeRecordsForGoogleSync(record, cleanLocalVault, uid);
    mutated = true;
  }

  if (!record || !record.passwordHash || record.isQuickGuest) {
    return { hasLinkedPassword: false };
  }

  if (verifiedEmail && (!record.email || canonicalizeEmailKey(record.email) !== verifiedEmailCanon)) {
    record.email = verifiedEmail;
    mutated = true;
  }

  if (!record.isGoogleLinked) {
    record.isGoogleLinked = true;
    mutated = true;
  }

  if (mutated) {
    store.users[uid] = record;
    syncUserEmailInRegistry(uid, record.email || verifiedEmail || "", "google", true);
    if (record.phone) {
      syncUserPhoneInRegistry(uid, record.phone, "google");
    }
    writeStore(store);
  }

  const incomingProg = params.progress
    ? sanitizeProgressPayload(params.progress)
    : undefined;
  if (incomingProg) {
    const nextProg = mergeStoredProgress(record.progress, incomingProg);
    if (JSON.stringify(nextProg) !== JSON.stringify(record.progress)) {
      record.progress = nextProg;
      mutated = true;
    }
  }

  const incomingWords = sanitizeCustomWordList(params.customWords);
  if (incomingWords.length > 0) {
    const nextWords = mergeStoredCustomWords(record.customWords, incomingWords);
    if (nextWords.length !== record.customWords.length) {
      record.customWords = nextWords;
      mutated = true;
    }
  }

  const incomingBoards = sanitizeWritingBoards(params.writingBoards);
  if (params.explicitWritingBoards && incomingBoards) {
    if (JSON.stringify(incomingBoards) !== JSON.stringify(record.writingBoards || [])) {
      record.writingBoards = incomingBoards;
      mutated = true;
    }
  } else if (incomingBoards && incomingBoards.length > 0) {
    const mergedBoards = mergeWritingBoards(record.writingBoards, incomingBoards);
    if (mergedBoards && JSON.stringify(mergedBoards) !== JSON.stringify(record.writingBoards || [])) {
      record.writingBoards = mergedBoards;
      mutated = true;
    }
  }

  if (typeof params.preferredLevel === "number" && Number.isFinite(params.preferredLevel)) {
    const nextLvl = Math.max(
      record.preferredLevel,
      Math.max(1, Math.min(9, Math.floor(params.preferredLevel)))
    );
    if (nextLvl !== record.preferredLevel) {
      record.preferredLevel = nextLvl;
      mutated = true;
    }
  }

  const cleanName = String(params.displayName || "").trim().slice(0, 120);
  if (cleanName && (params.preferIncomingProfile || !record.displayName) && cleanName !== record.displayName) {
    record.displayName = cleanName;
    mutated = true;
  }

  if (params.photoURL !== undefined) {
    const cleanPhoto = sanitizePhotoUrl(params.photoURL);
    if (cleanPhoto !== null && (params.preferIncomingProfile || !record.photoURL) && cleanPhoto !== (record.photoURL || "")) {
      record.photoURL = cleanPhoto;
      mutated = true;
    }
  }

  if (params.phone !== undefined) {
    const trimmedPhone = params.phone.trim();
    if (trimmedPhone && normalizeContact("phone", trimmedPhone).valid) {
      const normPhone = normalizePhone(trimmedPhone);
      if ((params.preferIncomingProfile || !record.phone) && normPhone !== record.phone) {
        record.phone = normPhone;
        syncUserPhoneInRegistry(uid, normPhone, "google");
        mutated = true;
      }
    } else if (params.preferIncomingProfile && trimmedPhone === "" && record.phone) {
      delete record.phone;
      mutated = true;
    }
  }

  if (params.birthDate !== undefined) {
    const cleanBirth = sanitizeBirthDate(params.birthDate);
    if (cleanBirth !== null && (params.preferIncomingProfile || !record.birthDate) && cleanBirth !== (record.birthDate || "")) {
      record.birthDate = cleanBirth;
      mutated = true;
    }
  }

  if (params.address !== undefined) {
    const cleanAddr = sanitizeAddress(params.address);
    if (cleanAddr !== null && (params.preferIncomingProfile || !record.address) && cleanAddr !== (record.address || "")) {
      record.address = cleanAddr;
      mutated = true;
    }
  }

  const nextDeviceHashes = appendDeviceTokenHash(
    record.deviceTokenHashes,
    params.deviceSecret
  );
  if (
    nextDeviceHashes &&
    JSON.stringify(nextDeviceHashes) !== JSON.stringify(record.deviceTokenHashes)
  ) {
    record.deviceTokenHashes = nextDeviceHashes;
    mutated = true;
  }

  if (mutated) {
    record.updatedAt = new Date().toISOString();
    store.users[uid] = record;
    writeStore(store);
    const extStore = ensureExtendedStoreLoaded();
    extStore[uid] = {
      contactEmail: record.email || extStore[uid]?.contactEmail,
      ...(record.phone ? { phone: record.phone } : {}),
      ...(record.birthDate ? { birthDate: record.birthDate } : {}),
      ...(record.address ? { address: record.address } : {}),
      updatedAt: record.updatedAt,
    };
    writeExtendedStore(extStore);
  }

  return {
    hasLinkedPassword: true,
    user: toPublicUser(record),
    vault: { version: 2, ...record },
    ...(migratedFromUid ? { migratedFromUid } : {}),
  };
}

export interface AdminSafeAccountRecord {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  preferredLevel: number;
  progress: StoredProgress;
  customWordsCount: number;
  hasLocalPassword: boolean;
  isGoogleLinked: boolean;
  isQuickGuest: boolean;
  passwordUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

function toAdminSafeAccount(u: StoredUserRecord): AdminSafeAccountRecord {
  return {
    uid: u.uid,
    displayName: u.displayName,
    email: u.email,
    ...(u.phone ? { phone: u.phone } : {}),
    ...(u.birthDate ? { birthDate: u.birthDate } : {}),
    ...(u.address ? { address: u.address } : {}),
    ...(u.photoURL ? { photoURL: u.photoURL } : {}),
    preferredLevel: Math.max(1, Math.min(9, Number(u.preferredLevel) || 1)),
    progress: u.progress || DEFAULT_SERVER_PROGRESS,
    customWordsCount: Array.isArray(u.customWords) ? u.customWords.length : 0,
    hasLocalPassword: Boolean(u.passwordHash && !u.isQuickGuest),
    isGoogleLinked: Boolean(u.isGoogleLinked),
    isQuickGuest: Boolean(u.isQuickGuest),
    ...(u.passwordUpdatedAt ? { passwordUpdatedAt: u.passwordUpdatedAt } : {}),
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

export function readAllAccountsForAdmin(): AdminSafeAccountRecord[] {
  const store = ensureStoreLoaded();
  return Object.values(store.users).map(toAdminSafeAccount);
}

export function readAllExtendedProfilesForAdmin(): Record<string, ExtendedProfileRecord> {
  return { ...ensureExtendedStoreLoaded() };
}

export function getAccountForAdmin(uid: string): AdminSafeAccountRecord | null {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return null;
  const store = ensureStoreLoaded();
  const user = store.users[cleanUid];
  return user ? toAdminSafeAccount(user) : null;
}

export function adminSetAccountPassword(
  uid: string,
  newPassword: string,
  fallbackMeta?: { displayName?: string; email?: string; photoURL?: string }
): { ok: true; passwordUpdatedAt: string; createdLocalMirror: boolean } | { error: string; status: number } {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) {
    return { error: "Thiếu mã định danh học viên.", status: 400 };
  }
  const pw = String(newPassword || "");
  if (pw.length < 6 || pw.length > 128) {
    return { error: "Mật khẩu mới phải từ 6 đến 128 ký tự.", status: 400 };
  }

  const store = ensureStoreLoaded();
  const nowIso = new Date().toISOString();
  const nextSalt = crypto.randomBytes(16).toString("hex");
  const nextHash = hashSecret(pw, nextSalt);
  const existing = store.users[cleanUid];

  if (existing) {
    existing.passwordSalt = nextSalt;
    existing.passwordHash = nextHash;
    existing.passwordUpdatedAt = nowIso;
    existing.isQuickGuest = false;
    // Invalidate silent device-token auto-restore on previously trusted devices
    existing.deviceTokenHashes = [];
    existing.updatedAt = nowIso;
    store.users[cleanUid] = existing;
    writeStore(store);
    return { ok: true, passwordUpdatedAt: nowIso, createdLocalMirror: false };
  }

  // Create a local password record if the member existed only in community/Firebase
  const safeName = String(fallbackMeta?.displayName || "Học viên").trim().slice(0, 120) || "Học viên";
  const safeEmail = String(fallbackMeta?.email || "").trim().toLowerCase().slice(0, 254);
  if (!safeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
    return {
      error: "Học viên này chưa có tài khoản mật khẩu hoặc email hợp lệ trên máy chủ để đặt mật khẩu.",
      status: 404,
    };
  }

  store.users[cleanUid] = {
    uid: cleanUid,
    displayName: safeName,
    email: safeEmail,
    ...(fallbackMeta?.photoURL ? { photoURL: fallbackMeta.photoURL } : {}),
    passwordSalt: nextSalt,
    passwordHash: nextHash,
    passwordUpdatedAt: nowIso,
    deviceTokenHashes: [],
    preferredLevel: 1,
    progress: { ...DEFAULT_SERVER_PROGRESS },
    customWords: [],
    isQuickGuest: false,
    isGoogleLinked: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  writeStore(store);
  return { ok: true, passwordUpdatedAt: nowIso, createdLocalMirror: true };
}

export function adminUpdateAccountBasic(
  uid: string,
  patch: { displayName?: string; preferredLevel?: number }
): { updated: boolean; displayName?: string; preferredLevel?: number } {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return { updated: false };
  const store = ensureStoreLoaded();
  const record = store.users[cleanUid];
  if (!record) return { updated: false };

  let changed = false;
  if (typeof patch.displayName === "string") {
    const cleanName = patch.displayName.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    if (cleanName && cleanName !== record.displayName) {
      record.displayName = cleanName;
      changed = true;
    }
  }
  if (typeof patch.preferredLevel === "number" && Number.isFinite(patch.preferredLevel)) {
    const cleanLevel = Math.max(1, Math.min(9, Math.floor(patch.preferredLevel)));
    if (cleanLevel !== record.preferredLevel) {
      record.preferredLevel = cleanLevel;
      changed = true;
    }
  }

  if (changed) {
    record.updatedAt = new Date().toISOString();
    store.users[cleanUid] = record;
    writeStore(store);
  }
  return {
    updated: changed,
    displayName: record.displayName,
    preferredLevel: record.preferredLevel,
  };
}

function cleanAdminText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, maxLen);
}

function cleanAdminEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().toLowerCase().slice(0, 254);
  if (!cleaned) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return null;
  return cleaned;
}

export interface AdminFullProfilePatch {
  displayName?: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  preferredLevel?: number;
}

export function adminUpsertFullProfile(
  uid: string,
  patch: AdminFullProfilePatch
): { ok: true; changedFields: string[]; accountExists: boolean } | { error: string; status: number } {
  const cleanUid = String(uid || "").trim();
  if (!/^[A-Za-z0-9_:-]{1,128}$/.test(cleanUid)) {
    return { error: "Mã định danh học viên không hợp lệ.", status: 400 };
  }

  let normalizedEmail: string | undefined;
  if (patch.email !== undefined) {
    const emailRes = cleanAdminEmail(patch.email);
    if (emailRes === null) {
      return { error: "Địa chỉ email không hợp lệ.", status: 400 };
    }
    normalizedEmail = emailRes;
  }

  const normalizedPhone = patch.phone !== undefined ? cleanAdminText(patch.phone, 40) : undefined;
  const normalizedBirthDate =
    patch.birthDate !== undefined ? cleanAdminText(patch.birthDate, 32) : undefined;
  const normalizedAddress =
    patch.address !== undefined ? cleanAdminText(patch.address, 240) : undefined;
  const normalizedName =
    patch.displayName !== undefined ? cleanAdminText(patch.displayName, 120) : undefined;
  const normalizedPhoto =
    patch.photoURL !== undefined ? cleanAdminText(patch.photoURL, 500) : undefined;
  const safePhoto =
    normalizedPhoto !== undefined &&
    (normalizedPhoto === "" ||
      normalizedPhoto.startsWith("https://") ||
      normalizedPhoto.startsWith("http://") ||
      normalizedPhoto.startsWith("/"))
      ? normalizedPhoto
      : undefined;

  if (normalizedPhoto && safePhoto === undefined) {
    return { error: "Đường dẫn ảnh đại diện không hợp lệ.", status: 400 };
  }

  let cleanLevel: number | undefined;
  if (patch.preferredLevel !== undefined) {
    const num = Number(patch.preferredLevel);
    if (!Number.isFinite(num) || num < 1 || num > 9) {
      return { error: "Cấp độ HSK phải từ 1 đến 9.", status: 400 };
    }
    cleanLevel = Math.floor(num);
  }

  const nowIso = new Date().toISOString();
  const changedFields: string[] = [];

  const store = ensureStoreLoaded();
  const record = store.users[cleanUid];
  if (record) {
    let accChanged = false;
    if (normalizedName && normalizedName !== record.displayName) {
      record.displayName = normalizedName;
      accChanged = true;
      changedFields.push("displayName");
    }
    if (normalizedEmail !== undefined && normalizedEmail && normalizedEmail !== record.email) {
      record.email = normalizedEmail;
      syncUserEmailInRegistry(cleanUid, normalizedEmail, record.isGoogleLinked ? "google" : "password", true);
      accChanged = true;
      changedFields.push("email");
    }
    if (normalizedPhone !== undefined && normalizedPhone !== (record.phone || "")) {
      if (normalizedPhone) record.phone = normalizedPhone;
      else delete record.phone;
      syncUserPhoneInRegistry(cleanUid, normalizedPhone, record.isGoogleLinked ? "google" : "password");
      accChanged = true;
      changedFields.push("phone");
    }
    if (normalizedBirthDate !== undefined && normalizedBirthDate !== (record.birthDate || "")) {
      if (normalizedBirthDate) record.birthDate = normalizedBirthDate;
      else delete record.birthDate;
      accChanged = true;
      changedFields.push("birthDate");
    }
    if (normalizedAddress !== undefined && normalizedAddress !== (record.address || "")) {
      if (normalizedAddress) record.address = normalizedAddress;
      else delete record.address;
      accChanged = true;
      changedFields.push("address");
    }
    if (safePhoto !== undefined && safePhoto !== (record.photoURL || "")) {
      if (safePhoto) record.photoURL = safePhoto;
      else delete record.photoURL;
      accChanged = true;
      changedFields.push("photoURL");
    }
    if (cleanLevel !== undefined && cleanLevel !== record.preferredLevel) {
      record.preferredLevel = cleanLevel;
      accChanged = true;
      changedFields.push("preferredLevel");
    }
    if (accChanged) {
      record.updatedAt = nowIso;
      store.users[cleanUid] = record;
      writeStore(store);
    }
  }

  // Always keep extended_profiles.json aligned for members that live primarily in community/Firebase
  const extStore = ensureExtendedStoreLoaded();
  const prevExt: ExtendedProfileRecord = extStore[cleanUid] || { updatedAt: nowIso };
  const nextExt: ExtendedProfileRecord = { ...prevExt };
  let extChanged = false;

  if (normalizedEmail !== undefined && normalizedEmail !== (prevExt.contactEmail || "")) {
    if (normalizedEmail) nextExt.contactEmail = normalizedEmail;
    else delete nextExt.contactEmail;
    extChanged = true;
    if (!changedFields.includes("email")) changedFields.push("email");
  }
  if (normalizedPhone !== undefined && normalizedPhone !== (prevExt.phone || "")) {
    if (normalizedPhone) nextExt.phone = normalizedPhone;
    else delete nextExt.phone;
    extChanged = true;
    if (!changedFields.includes("phone")) changedFields.push("phone");
  }
  if (normalizedBirthDate !== undefined && normalizedBirthDate !== (prevExt.birthDate || "")) {
    if (normalizedBirthDate) nextExt.birthDate = normalizedBirthDate;
    else delete nextExt.birthDate;
    extChanged = true;
    if (!changedFields.includes("birthDate")) changedFields.push("birthDate");
  }
  if (normalizedAddress !== undefined && normalizedAddress !== (prevExt.address || "")) {
    if (normalizedAddress) nextExt.address = normalizedAddress;
    else delete nextExt.address;
    extChanged = true;
    if (!changedFields.includes("address")) changedFields.push("address");
  }

  if (extChanged) {
    nextExt.updatedAt = nowIso;
    extStore[cleanUid] = nextExt;
    writeExtendedStore(extStore);
  }

  if (!record) {
    if (normalizedName && !changedFields.includes("displayName")) changedFields.push("displayName");
    if (cleanLevel !== undefined && !changedFields.includes("preferredLevel")) {
      changedFields.push("preferredLevel");
    }
  }

  return { ok: true, changedFields, accountExists: Boolean(record) };
}

export function adminCreateUserAccount(input: {
  uid?: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  preferredLevel?: number;
  password?: string;
  isGoogleLinked?: boolean;
  isQuickGuest?: boolean;
}): { ok: true; account: AdminSafeAccountRecord } | { error: string; status: number } {
  const displayName = cleanAdminText(input.displayName, 120);
  if (!displayName) {
    return { error: "Vui lòng nhập họ tên hiển thị của học viên.", status: 400 };
  }
  const emailRes = cleanAdminEmail(input.email);
  if (emailRes === null || !emailRes) {
    return { error: "Địa chỉ email không hợp lệ.", status: 400 };
  }

  const rawUid = input.uid ? String(input.uid).trim() : "";
  const cleanUid = rawUid
    ? rawUid
    : `usr_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  if (!/^[A-Za-z0-9_:-]{1,128}$/.test(cleanUid)) {
    return { error: "UID chỉ được chứa chữ, số, dấu gạch dưới, hai chấm hoặc gạch ngang.", status: 400 };
  }

  const store = ensureStoreLoaded();
  if (store.users[cleanUid]) {
    return { error: "UID này đã tồn tại trong cơ sở dữ liệu.", status: 409 };
  }
  const duplicateEmail = findEmailOwnerOnServer(emailRes, cleanUid);
  if (duplicateEmail) {
    return { error: "Email này đã thuộc về một tài khoản khác.", status: 409 };
  }

  const rawPassword = typeof input.password === "string" ? input.password : "";
  if (rawPassword && (rawPassword.length < 6 || rawPassword.length > 128)) {
    return { error: "Mật khẩu khởi tạo phải từ 6 đến 128 ký tự.", status: 400 };
  }

  const nowIso = new Date().toISOString();
  const phone = cleanAdminText(input.phone, 40);
  const birthDate = cleanAdminText(input.birthDate, 32);
  const address = cleanAdminText(input.address, 240);
  const preferredLevel = Math.max(1, Math.min(9, Math.floor(Number(input.preferredLevel || 1) || 1)));

  const salt = rawPassword ? crypto.randomBytes(16).toString("hex") : "";
  const hash = rawPassword ? hashSecret(rawPassword, salt) : "";

  const newRecord: StoredUserRecord = {
    uid: cleanUid,
    displayName,
    email: emailRes,
    ...(phone ? { phone } : {}),
    ...(birthDate ? { birthDate } : {}),
    ...(address ? { address } : {}),
    passwordSalt: salt,
    passwordHash: hash,
    ...(rawPassword ? { passwordUpdatedAt: nowIso } : {}),
    deviceTokenHashes: [],
    preferredLevel,
    progress: { ...DEFAULT_SERVER_PROGRESS },
    customWords: [],
    isQuickGuest: Boolean(input.isQuickGuest && !rawPassword),
    isGoogleLinked: Boolean(input.isGoogleLinked),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.users[cleanUid] = newRecord;
  writeStore(store);

  syncUserEmailInRegistry(cleanUid, emailRes, newRecord.isGoogleLinked ? "google" : "password", true);
  if (phone) {
    syncUserPhoneInRegistry(cleanUid, phone, newRecord.isGoogleLinked ? "google" : "password");
  }

  const extStore = ensureExtendedStoreLoaded();
  extStore[cleanUid] = {
    contactEmail: emailRes,
    ...(phone ? { phone } : {}),
    ...(birthDate ? { birthDate } : {}),
    ...(address ? { address } : {}),
    updatedAt: nowIso,
  };
  writeExtendedStore(extStore);

  return { ok: true, account: toAdminSafeAccount(newRecord) };
}

export function adminDeleteAccountRecord(uid: string): { deletedAccount: boolean; deletedExtended: boolean } {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return { deletedAccount: false, deletedExtended: false };

  let deletedAccount = false;
  const store = ensureStoreLoaded();
  if (store.users[cleanUid]) {
    delete store.users[cleanUid];
    writeStore(store);
    deletedAccount = true;
  }

  let deletedExtended = false;
  const extStore = ensureExtendedStoreLoaded();
  if (extStore[cleanUid]) {
    delete extStore[cleanUid];
    writeExtendedStore(extStore);
    deletedExtended = true;
  }

  const emailReg = ensureEmailRegistryLoaded();
  let emailChanged = false;
  for (const [k, v] of Object.entries(emailReg)) {
    if (v?.ownerUid === cleanUid) {
      delete emailReg[k];
      emailChanged = true;
    }
  }
  if (emailChanged) writeEmailRegistry(emailReg);

  const phoneReg = ensurePhoneRegistryLoaded();
  let phoneChanged = false;
  for (const [k, v] of Object.entries(phoneReg)) {
    if (v?.ownerUid === cleanUid) {
      delete phoneReg[k];
      phoneChanged = true;
    }
  }
  if (phoneChanged) writePhoneRegistry(phoneReg);

  return { deletedAccount, deletedExtended };
}

type DeviceRegistrationMap = Record<string, string[]>;
let deviceRegCache: DeviceRegistrationMap | null = null;

function ensureDeviceRegLoaded(): DeviceRegistrationMap {
  if (deviceRegCache) return deviceRegCache;
  try {
    if (fs.existsSync(DEVICE_REG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DEVICE_REG_PATH, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        deviceRegCache = parsed as DeviceRegistrationMap;
        return deviceRegCache;
      }
    }
  } catch {
    // ignore corrupt file
  }
  deviceRegCache = {};
  return deviceRegCache;
}

function writeDeviceReg(map: DeviceRegistrationMap): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DEVICE_REG_PATH, JSON.stringify(map, null, 2), {
      encoding: "utf-8",
      mode: 0o600,
    });
  } catch {
    // ignore write failure
  }
}

function pruneTimestamps30d(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const cutoff = Date.now() - THIRTY_DAYS_MS;
  return list
    .filter((x): x is string => typeof x === "string" && x.length > 0)
    .filter((iso) => {
      const ts = Date.parse(iso);
      return Number.isFinite(ts) && ts >= cutoff;
    })
    .slice(-20);
}

export function computeDeviceQuotaKey(deviceSecret?: string, fallbackSignature?: string): string {
  const cleanSecret = String(deviceSecret || "").trim();
  const base = cleanSecret.length >= 16 ? `hsk30_dev:${cleanSecret}` : `hsk30_fp:${String(fallbackSignature || "unknown").trim()}`;
  return crypto.createHash("sha256").update(base).digest("hex");
}

export function checkDeviceRegistrationQuota(
  deviceKey: string
): { allowed: boolean; recentCount: number; retryAfterDays: number } {
  const store = ensureDeviceRegLoaded();
  const active = pruneTimestamps30d(store[deviceKey]);
  if (active.length < MAX_ACCOUNTS_PER_DEVICE_30D) {
    return { allowed: true, recentCount: active.length, retryAfterDays: 0 };
  }
  const sorted = [...active].sort();
  const oldestTs = Date.parse(sorted[0]);
  const unlockAt = Number.isFinite(oldestTs) ? oldestTs + THIRTY_DAYS_MS : Date.now() + THIRTY_DAYS_MS;
  const retryAfterDays = Math.max(1, Math.ceil((unlockAt - Date.now()) / (24 * 60 * 60 * 1000)));
  return { allowed: false, recentCount: active.length, retryAfterDays };
}

export function recordDeviceRegistration(deviceKey: string): string[] {
  const store = ensureDeviceRegLoaded();
  const nowIso = new Date().toISOString();
  const next = pruneTimestamps30d([...(store[deviceKey] || []), nowIso]);
  store[deviceKey] = next;
  writeDeviceReg(store);
  return next;
}


