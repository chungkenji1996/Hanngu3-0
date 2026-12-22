import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  computeUserLevelSummary,
  getLevelTitle,
} from "../src/utils/levelSystem.ts";
import { readAllAccountsForCommunity, sanitizePhotoUrl } from "./authStore.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", ".data");
const COMMUNITY_PATH = path.resolve(DATA_DIR, "community.json");
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, "..", "firebase-applet-config.json");

export interface CommunityMemberRecord {
  uid: string;
  displayName: string;
  photoURL: string;
  inviteCode: string;
  preferredLevel: number;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
  bonusXp: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  connectedUids: string[];
  disconnectedUids?: string[];
  invitedByUid?: string;
  pendingInviteFromCode?: string;
  isOnline?: boolean;
  lastActiveAt?: string;
  updatedAt: string;
}

export const ONLINE_TTL_MS = 90_000;

function isRecordOnline(m: CommunityMemberRecord, isSelf: boolean): boolean {
  if (isSelf) return true;
  if (m.isOnline === false) return false;
  const refIso = m.lastActiveAt || m.updatedAt;
  const ts = refIso ? Date.parse(refIso) : 0;
  return Number.isFinite(ts) && ts > 0 && Date.now() - ts <= ONLINE_TTL_MS;
}

interface CommunityStoreFile {
  members: Record<string, CommunityMemberRecord>;
  customShareBaseUrl?: string;
  canonicalShareBaseUrl?: string;
}

interface FirebaseClientConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

let cachedFirebaseConfig: FirebaseClientConfig | null | undefined = undefined;
function getFirebaseClientConfig(): FirebaseClientConfig | null {
  if (cachedFirebaseConfig !== undefined) return cachedFirebaseConfig;
  try {
    if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, "utf-8")) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      if (
        cfg.projectId &&
        typeof cfg.projectId === "string" &&
        cfg.apiKey &&
        typeof cfg.apiKey === "string"
      ) {
        cachedFirebaseConfig = {
          projectId: cfg.projectId,
          firestoreDatabaseId:
            typeof cfg.firestoreDatabaseId === "string" && cfg.firestoreDatabaseId
              ? cfg.firestoreDatabaseId
              : "(default)",
          apiKey: cfg.apiKey,
        };
        return cachedFirebaseConfig;
      }
    }
  } catch {
    // ignore
  }
  cachedFirebaseConfig = null;
  return null;
}

function getFirebaseProjectId(): string | null {
  return getFirebaseClientConfig()?.projectId || null;
}

let certCache: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }

  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!res.ok) {
    throw new Error("Unable to fetch Firebase public keys");
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get("cache-control") || "";
  const match = cc.match(/max-age=(\d+)/);
  const maxAgeSec = match ? Math.max(60, Number(match[1])) : 3600;
  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<{
  uid: string;
  name?: string;
  picture?: string;
  email?: string;
  emailVerified?: boolean;
} | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(
      Buffer.from(headerB64, "base64url").toString("utf-8")
    ) as { alg?: string; kid?: string };
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      name?: string;
      picture?: string;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== "RS256" || !header.kid) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.sub !== "string" || payload.sub.length > 128) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;

    const certs = await fetchGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signature = Buffer.from(sigB64, "base64url");
    if (!verifier.verify(pem, signature)) return null;

    return {
      uid: payload.sub,
      name: typeof payload.name === "string" ? payload.name : undefined,
      picture: typeof payload.picture === "string" ? payload.picture : undefined,
      email: typeof payload.email === "string" ? payload.email : undefined,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

export function generateInviteCodeFromUid(uid: string): string {
  const hash = crypto
    .createHash("sha256")
    .update(`hsk-invite:${uid}`)
    .digest("hex")
    .toUpperCase()
    .slice(0, 6);
  return `HSK-${hash}`;
}

function ensureCommunityLoaded(): CommunityStoreFile {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(COMMUNITY_PATH)) {
      const initial: CommunityStoreFile = { members: {} };
      fs.writeFileSync(COMMUNITY_PATH, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(COMMUNITY_PATH, "utf-8");
    const parsed = JSON.parse(raw) as CommunityStoreFile;
    if (parsed && typeof parsed === "object" && parsed.members) {
      return {
        members: parsed.members,
        customShareBaseUrl:
          typeof parsed.customShareBaseUrl === "string" ? parsed.customShareBaseUrl : "",
        canonicalShareBaseUrl:
          typeof parsed.canonicalShareBaseUrl === "string"
            ? parsed.canonicalShareBaseUrl
            : "",
      };
    }
  } catch (err) {
    console.error("Failed to read community store:", err);
  }
  return { members: {}, customShareBaseUrl: "", canonicalShareBaseUrl: "" };
}

export function getCustomShareBaseUrl(): string {
  const store = ensureCommunityLoaded();
  return typeof store.customShareBaseUrl === "string"
    ? store.customShareBaseUrl.trim()
    : "";
}

export function setCustomShareBaseUrl(nextUrl: string): string {
  const store = ensureCommunityLoaded();
  const clean = String(nextUrl || "").trim();
  store.customShareBaseUrl = clean;
  writeCommunity(store);
  return clean;
}

export function getCanonicalShareBaseUrl(): string {
  const store = ensureCommunityLoaded();
  return typeof store.canonicalShareBaseUrl === "string"
    ? store.canonicalShareBaseUrl.trim()
    : "";
}

export function setCanonicalShareBaseUrl(nextUrl: string): string {
  const store = ensureCommunityLoaded();
  const clean = String(nextUrl || "").trim();
  if (store.canonicalShareBaseUrl !== clean) {
    store.canonicalShareBaseUrl = clean;
    writeCommunity(store);
  }
  return clean;
}

function writeCommunity(store: CommunityStoreFile): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${COMMUNITY_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf-8");
  fs.renameSync(tmpPath, COMMUNITY_PATH);
}

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string | number;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  updateTime?: string;
}

function readFsString(fields: Record<string, FirestoreRestValue>, key: string): string {
  const v = fields[key];
  if (!v) return "";
  if (typeof v.stringValue === "string") return v.stringValue;
  if (typeof v.timestampValue === "string") return v.timestampValue;
  return "";
}

function readFsInt(fields: Record<string, FirestoreRestValue>, key: string): number {
  const v = fields[key];
  if (!v) return 0;
  if (v.integerValue !== undefined) {
    const n = Number(v.integerValue);
    return Number.isFinite(n) ? Math.floor(n) : 0;
  }
  if (typeof v.doubleValue === "number" && Number.isFinite(v.doubleValue)) {
    return Math.floor(v.doubleValue);
  }
  return 0;
}

function readFsBool(
  fields: Record<string, FirestoreRestValue>,
  key: string
): boolean | undefined {
  const v = fields[key];
  if (!v || typeof v.booleanValue !== "boolean") return undefined;
  return v.booleanValue;
}

function isValidPublicMasterUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed || !trimmed.startsWith("https://")) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host.startsWith("ais-dev-") ||
      host === "localhost" ||
      host.startsWith("127.") ||
      host === "0.0.0.0"
    ) {
      return "";
    }
    const cleanPath =
      parsed.pathname && parsed.pathname !== "/"
        ? parsed.pathname.replace(/\/+$/, "")
        : "";
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return "";
  }
}

let lastPublicShareFetchAt = 0;

export async function fetchFirestorePublicShareUrl(force = false): Promise<string> {
  const now = Date.now();
  const cachedCanonical = getCanonicalShareBaseUrl();
  if (!force && cachedCanonical && now - lastPublicShareFetchAt < 30_000) {
    return cachedCanonical;
  }
  if (!force && now - lastPublicShareFetchAt < 10_000) {
    return cachedCanonical;
  }

  const cfg = getFirebaseClientConfig();
  if (!cfg) return cachedCanonical;
  lastPublicShareFetchAt = now;

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/appConfig/publicShare?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return cachedCanonical;
    const docData = (await resp.json().catch(() => null)) as FirestoreRestDocument | null;
    const rawMaster = docData?.fields
      ? readFsString(docData.fields, "masterShareBaseUrl")
      : "";
    const cleanMaster = isValidPublicMasterUrl(rawMaster);
    if (cleanMaster) {
      setCanonicalShareBaseUrl(cleanMaster);
      return cleanMaster;
    }
  } catch {
    // ignore transient Firestore REST fetch failures
  }
  return cachedCanonical;
}

export async function lookupFirestoreEmailRegistry(
  emailHash: string
): Promise<{ exists: boolean; ownerUid?: string; authProvider?: "google" | "password" }> {
  const cleanHash = String(emailHash || "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanHash)) {
    return { exists: false };
  }
  const cfg = getFirebaseClientConfig();
  if (!cfg) return { exists: false };

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/emailRegistry/${encodeURIComponent(cleanHash)}?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      return { exists: false };
    }
    const docData = (await resp.json().catch(() => null)) as FirestoreRestDocument | null;
    if (!docData?.fields) {
      return { exists: false };
    }
    const ownerUid = readFsString(docData.fields, "ownerUid").trim();
    const rawProvider = readFsString(docData.fields, "authProvider").trim();
    const authProvider =
      rawProvider === "google" || rawProvider === "password"
        ? rawProvider
        : undefined;
    return {
      exists: true,
      ...(ownerUid ? { ownerUid } : {}),
      ...(authProvider ? { authProvider } : {}),
    };
  } catch {
    return { exists: false };
  }
}

export async function lookupFirestorePhoneRegistry(
  phoneHash: string
): Promise<{ exists: boolean; ownerUid?: string; authProvider?: "google" | "password" }> {
  const cleanHash = String(phoneHash || "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanHash)) {
    return { exists: false };
  }
  const cfg = getFirebaseClientConfig();
  if (!cfg) return { exists: false };

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/phoneRegistry/${encodeURIComponent(cleanHash)}?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      return { exists: false };
    }
    const docData = (await resp.json().catch(() => null)) as FirestoreRestDocument | null;
    if (!docData?.fields) {
      return { exists: false };
    }
    const ownerUid = readFsString(docData.fields, "ownerUid").trim();
    const rawProvider = readFsString(docData.fields, "authProvider").trim();
    const authProvider =
      rawProvider === "google" || rawProvider === "password"
        ? rawProvider
        : undefined;
    return {
      exists: true,
      ...(ownerUid ? { ownerUid } : {}),
      ...(authProvider ? { authProvider } : {}),
    };
  } catch {
    return { exists: false };
  }
}

let lastFirestoreHydrateAt = 0;
let inflightFirestoreHydrate: Promise<void> | null = null;

export async function hydrateCommunityFromFirestore(options?: {
  force?: boolean;
  authToken?: string;
}): Promise<void> {
  const force = Boolean(options?.force);
  const authToken = String(options?.authToken || "").trim();
  const now = Date.now();
  if (!force && now - lastFirestoreHydrateAt < 10_000) {
    return;
  }
  if (inflightFirestoreHydrate) {
    return inflightFirestoreHydrate;
  }

  inflightFirestoreHydrate = (async () => {
    const cfg = getFirebaseClientConfig();
    if (!cfg) return;

    try {
      const allDocs: FirestoreRestDocument[] = [];
      let anyPageOk = false;
      let pageToken = "";
      for (let page = 0; page < 5; page++) {
        const qs = new URLSearchParams({
          pageSize: "500",
          key: cfg.apiKey,
        });
        if (pageToken) {
          qs.set("pageToken", pageToken);
        }
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/communityMembers?${qs.toString()}`;
        const resp = await fetch(url, {
          method: "GET",
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) break;
        anyPageOk = true;
        const payload = (await resp.json().catch(() => null)) as {
          documents?: FirestoreRestDocument[];
          nextPageToken?: string;
        } | null;
        if (Array.isArray(payload?.documents)) {
          allDocs.push(...payload.documents);
        }
        if (!payload?.nextPageToken) break;
        pageToken = payload.nextPageToken;
      }

      if (anyPageOk) {
        lastFirestoreHydrateAt = Date.now();
      }
      if (allDocs.length === 0) return;

      const store = ensureCommunityLoaded();
      let mutated = false;

      for (const fsDoc of allDocs) {
        const fields = fsDoc.fields;
        if (!fields) continue;
        const docIdFromName = fsDoc.name ? fsDoc.name.split("/").pop() || "" : "";
        const uid = (readFsString(fields, "uid") || docIdFromName).trim();
        if (!uid || !/^[a-zA-Z0-9_\-]+$/.test(uid)) continue;

        const fsDisplayName =
          readFsString(fields, "displayName").trim().slice(0, 120) || "Học viên HSK";
        const fsPhoto = sanitizePhotoUrl(readFsString(fields, "photoURL")) ?? "";
        const fsInviteCode =
          normalizeInviteCode(readFsString(fields, "inviteCode")) ||
          generateInviteCodeFromUid(uid);
        const fsPreferredLevel = Math.max(
          1,
          Math.min(9, readFsInt(fields, "preferredLevel") || 1)
        );
        const fsUserLevel = Math.max(1, Math.min(99, readFsInt(fields, "userLevel") || 1));
        const fsLevelTitle =
          readFsString(fields, "levelTitle").trim().slice(0, 80) ||
          getLevelTitle(fsUserLevel);
        const fsTotalXp = Math.max(0, readFsInt(fields, "totalXp"));
        const fsStudyMinutes = Math.max(0, readFsInt(fields, "studyMinutes"));
        const fsExercisesCount = Math.max(0, readFsInt(fields, "exercisesCount"));
        const fsExamsCount = Math.max(0, readFsInt(fields, "examsCount"));
        const fsUpdatedAt =
          readFsString(fields, "updatedAt") ||
          fsDoc.updateTime ||
          new Date(0).toISOString();
        const fsLastActiveAt = readFsString(fields, "lastActiveAt") || fsUpdatedAt;
        const fsIsOnline = readFsBool(fields, "isOnline");

        const existing = store.members[uid];
        if (!existing) {
          store.members[uid] = {
            uid,
            displayName: fsDisplayName,
            photoURL: fsPhoto,
            inviteCode: fsInviteCode,
            preferredLevel: fsPreferredLevel,
            userLevel: fsUserLevel,
            levelTitle: fsLevelTitle,
            totalXp: fsTotalXp,
            bonusXp: 0,
            studyMinutes: fsStudyMinutes,
            exercisesCount: fsExercisesCount,
            examsCount: fsExamsCount,
            connectedUids: [],
            disconnectedUids: [],
            isOnline: fsIsOnline,
            lastActiveAt: fsLastActiveAt,
            updatedAt: fsUpdatedAt,
          };
          mutated = true;
        } else {
          const preferFs =
            fsTotalXp > existing.totalXp ||
            (fsTotalXp === existing.totalXp && fsUpdatedAt > existing.updatedAt);
          const mergedTotalXp = Math.max(existing.totalXp, fsTotalXp);
          const mergedStudyMinutes = Math.max(existing.studyMinutes, fsStudyMinutes);
          const mergedExercises = Math.max(existing.exercisesCount, fsExercisesCount);
          const mergedExams = Math.max(existing.examsCount, fsExamsCount);
          const mergedLevel = Math.max(existing.userLevel, fsUserLevel);
          const nextName =
            (preferFs ? fsDisplayName : existing.displayName) ||
            existing.displayName ||
            fsDisplayName;
          const nextPhoto =
            (preferFs && fsPhoto ? fsPhoto : existing.photoURL) || fsPhoto || "";
          const nextUpdatedAt =
            fsUpdatedAt > existing.updatedAt ? fsUpdatedAt : existing.updatedAt;
          const existingActive = existing.lastActiveAt || existing.updatedAt || "";
          const fsActiveNewer = fsLastActiveAt > existingActive;
          const nextLastActiveAt = fsActiveNewer ? fsLastActiveAt : existingActive;
          const nextIsOnline = fsActiveNewer
            ? (fsIsOnline ?? existing.isOnline)
            : (existing.isOnline ?? fsIsOnline);

          if (
            mergedTotalXp !== existing.totalXp ||
            mergedStudyMinutes !== existing.studyMinutes ||
            mergedExercises !== existing.exercisesCount ||
            mergedExams !== existing.examsCount ||
            mergedLevel !== existing.userLevel ||
            nextName !== existing.displayName ||
            nextPhoto !== existing.photoURL ||
            nextUpdatedAt !== existing.updatedAt ||
            nextLastActiveAt !== existing.lastActiveAt ||
            nextIsOnline !== existing.isOnline
          ) {
            store.members[uid] = {
              ...existing,
              displayName: nextName,
              photoURL: nextPhoto,
              inviteCode: existing.inviteCode || fsInviteCode,
              preferredLevel: preferFs ? fsPreferredLevel : existing.preferredLevel,
              userLevel: mergedLevel,
              levelTitle: getLevelTitle(mergedLevel),
              totalXp: mergedTotalXp,
              studyMinutes: mergedStudyMinutes,
              exercisesCount: mergedExercises,
              examsCount: mergedExams,
              isOnline: nextIsOnline,
              lastActiveAt: nextLastActiveAt,
              updatedAt: nextUpdatedAt,
            };
            mutated = true;
          }
        }
      }

      // Resolve any pending invites targeting newly hydrated Firestore members
      for (const member of Object.values(store.members)) {
        if (member.pendingInviteFromCode) {
          const inviter = findMemberByInviteCode(store, member.pendingInviteFromCode);
          if (inviter && inviter.uid !== member.uid) {
            if (linkMembersMutually(store, member.uid, inviter.uid, true)) {
              mutated = true;
            }
            delete member.pendingInviteFromCode;
            mutated = true;
          }
        }
      }

      if (mutated) {
        writeCommunity(store);
      }
    } catch {
      // ignore transient hydration errors
    } finally {
      inflightFirestoreHydrate = null;
    }
  })();

  return inflightFirestoreHydrate;
}

function syncRegisteredPasswordAccountsIntoStore(store: CommunityStoreFile): boolean {
  const accounts = readAllAccountsForCommunity();
  let mutated = false;
  for (const acc of accounts) {
    const existing = store.members[acc.uid];
    const bonusXp = existing?.bonusXp || 0;
    const stats = computeUserLevelSummary(
      acc.progress as unknown as Record<string, unknown>
    );
    const inviteCode = existing?.inviteCode || generateInviteCodeFromUid(acc.uid);
    const nextPhoto = sanitizePhotoUrl(acc.photoURL || "") ?? "";

    const totalXpWithBonus = stats.totalXp + bonusXp;

    if (
      !existing ||
      existing.displayName !== acc.displayName ||
      existing.photoURL !== nextPhoto ||
      existing.preferredLevel !== acc.preferredLevel ||
      existing.userLevel !== stats.level ||
      existing.levelTitle !== stats.title ||
      existing.totalXp !== totalXpWithBonus ||
      existing.studyMinutes !== stats.studyMinutes ||
      existing.exercisesCount !== stats.exercisesCount ||
      existing.examsCount !== stats.examsCount
    ) {
      store.members[acc.uid] = {
        uid: acc.uid,
        displayName: acc.displayName,
        photoURL: nextPhoto,
        inviteCode,
        preferredLevel: acc.preferredLevel,
        userLevel: stats.level,
        levelTitle: stats.title,
        totalXp: totalXpWithBonus,
        bonusXp,
        studyMinutes: stats.studyMinutes,
        exercisesCount: stats.exercisesCount,
        examsCount: stats.examsCount,
        connectedUids: existing?.connectedUids || [],
        disconnectedUids: existing?.disconnectedUids || [],
        invitedByUid: existing?.invitedByUid,
        pendingInviteFromCode: existing?.pendingInviteFromCode,
        isOnline: existing?.isOnline,
        lastActiveAt: existing?.lastActiveAt,
        updatedAt: acc.updatedAt || new Date().toISOString(),
      };
      mutated = true;
    }
  }
  return mutated;
}

function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, "").slice(0, 20);
}

function findMemberByInviteCode(
  store: CommunityStoreFile,
  codeRaw: string
): CommunityMemberRecord | null {
  const code = normalizeInviteCode(codeRaw);
  if (!code) return null;
  return (
    Object.values(store.members).find((m) => m.inviteCode.toUpperCase() === code) ||
    null
  );
}

function linkMembersMutually(
  store: CommunityStoreFile,
  uidA: string,
  uidB: string,
  markInvitedBy?: boolean
): boolean {
  if (uidA === uidB) return false;
  const a = store.members[uidA];
  const b = store.members[uidB];
  if (!a || !b) return false;

  let changed = false;
  if (a.disconnectedUids?.includes(uidB)) {
    a.disconnectedUids = a.disconnectedUids.filter((id) => id !== uidB);
    changed = true;
  }
  if (b.disconnectedUids?.includes(uidA)) {
    b.disconnectedUids = b.disconnectedUids.filter((id) => id !== uidA);
    changed = true;
  }

  const alreadyConnected = a.connectedUids.includes(uidB);
  if (!alreadyConnected) {
    a.connectedUids = Array.from(new Set([...a.connectedUids, uidB])).slice(0, 2000);
    b.connectedUids = Array.from(new Set([...b.connectedUids, uidA])).slice(0, 2000);
    changed = true;

    // Award one-time connection bonus (+50 XP) when connecting via invite
    if (markInvitedBy && !a.invitedByUid) {
      a.invitedByUid = uidB;
      a.bonusXp = Math.min(2000, (a.bonusXp || 0) + 50);
      a.totalXp += 50;
      b.bonusXp = Math.min(2000, (b.bonusXp || 0) + 50);
      b.totalXp += 50;
    }
  }
  return changed;
}

export function getInvitePreview(codeRaw: string) {
  const store = ensureCommunityLoaded();
  if (syncRegisteredPasswordAccountsIntoStore(store)) {
    writeCommunity(store);
  }
  const target = findMemberByInviteCode(store, codeRaw);
  if (!target) return null;
  return {
    inviteCode: target.inviteCode,
    displayName: target.displayName,
    photoURL: target.photoURL || "",
    userLevel: target.userLevel,
    levelTitle: getLevelTitle(target.userLevel),
    totalXp: target.totalXp,
  };
}

export function syncCommunityMember(params: {
  uid: string;
  displayName: string;
  photoURL?: string;
  preferredLevel?: number;
  progress?: unknown;
  applyInviteCode?: string;
}): { member: CommunityMemberRecord; connectedInviter: CommunityMemberRecord | null } {
  const store = ensureCommunityLoaded();
  syncRegisteredPasswordAccountsIntoStore(store);

  const existing = store.members[params.uid];
  const bonusXp = existing?.bonusXp || 0;
  const stats = computeUserLevelSummary(
    (params.progress || {}) as Record<string, unknown>
  );

  const cleanName =
    String(params.displayName || "").trim().slice(0, 120) ||
    existing?.displayName ||
    "Học viên HSK";
  const cleanPhoto =
    params.photoURL !== undefined
      ? (sanitizePhotoUrl(params.photoURL) ?? existing?.photoURL ?? "")
      : existing?.photoURL || "";
  const cleanLevel = Math.max(
    1,
    Math.min(9, Math.floor(Number(params.preferredLevel || existing?.preferredLevel || 1)))
  );
  const inviteCode = existing?.inviteCode || generateInviteCodeFromUid(params.uid);

  const nowIso = new Date().toISOString();
  store.members[params.uid] = {
    uid: params.uid,
    displayName: cleanName,
    photoURL: cleanPhoto,
    inviteCode,
    preferredLevel: cleanLevel,
    userLevel: stats.level,
    levelTitle: stats.title,
    totalXp: stats.totalXp + bonusXp,
    bonusXp,
    studyMinutes: stats.studyMinutes,
    exercisesCount: stats.exercisesCount,
    examsCount: stats.examsCount,
    connectedUids: existing?.connectedUids || [],
    disconnectedUids: existing?.disconnectedUids || [],
    invitedByUid: existing?.invitedByUid,
    pendingInviteFromCode: existing?.pendingInviteFromCode,
    isOnline: true,
    lastActiveAt: nowIso,
    updatedAt: nowIso,
  };

  let connectedInviter: CommunityMemberRecord | null = null;
  const codeToApply = normalizeInviteCode(
    params.applyInviteCode || store.members[params.uid].pendingInviteFromCode || ""
  );
  if (codeToApply && codeToApply !== inviteCode) {
    const inviter = findMemberByInviteCode(store, codeToApply);
    if (inviter && inviter.uid !== params.uid) {
      const linkedNow = linkMembersMutually(store, params.uid, inviter.uid, true);
      delete store.members[params.uid].pendingInviteFromCode;
      if (linkedNow) {
        connectedInviter = inviter;
      }
    } else if (!store.members[params.uid].invitedByUid) {
      store.members[params.uid].pendingInviteFromCode = codeToApply;
    }
  }

  // Resolve any other members who previously joined using this member's inviteCode
  for (const other of Object.values(store.members)) {
    if (other.uid !== params.uid && other.pendingInviteFromCode === inviteCode) {
      linkMembersMutually(store, other.uid, params.uid, true);
      delete other.pendingInviteFromCode;
    }
  }

  writeCommunity(store);
  return {
    member: store.members[params.uid],
    connectedInviter,
  };
}

export function updateCommunityPresence(
  uid: string,
  online: boolean
): { ok: boolean; lastActiveAt: string; isOnline: boolean } {
  const store = ensureCommunityLoaded();
  const existing = store.members[uid];
  const nowIso = new Date().toISOString();
  if (!existing) {
    return { ok: false, lastActiveAt: nowIso, isOnline: online };
  }
  existing.isOnline = online;
  existing.lastActiveAt = nowIso;
  writeCommunity(store);
  return { ok: true, lastActiveAt: nowIso, isOnline: online };
}

export function getLeaderboardForUser(viewerUid: string) {
  const store = ensureCommunityLoaded();
  if (syncRegisteredPasswordAccountsIntoStore(store)) {
    writeCommunity(store);
  }

  const viewer = store.members[viewerUid] || null;
  const disconnectedSet = new Set(viewer?.disconnectedUids || []);

  const entries = Object.values(store.members)
    .map((m) => {
      const isSelf = m.uid === viewerUid;
      return {
        uid: m.uid,
        displayName: m.displayName,
        photoURL: m.photoURL || "",
        inviteCode: m.inviteCode,
        preferredLevel: m.preferredLevel,
        userLevel: m.userLevel,
        levelTitle: getLevelTitle(m.userLevel),
        totalXp: m.totalXp,
        studyMinutes: m.studyMinutes,
        exercisesCount: m.exercisesCount,
        examsCount: m.examsCount,
        isConnected: !isSelf && !disconnectedSet.has(m.uid),
        isSelf,
        isOnline: isRecordOnline(m, isSelf),
        lastActiveAt: m.lastActiveAt || m.updatedAt,
        updatedAt: m.updatedAt,
      };
    })
    .sort((a, b) => {
      if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
      if (b.userLevel !== a.userLevel) return b.userLevel - a.userLevel;
      return b.studyMinutes - a.studyMinutes;
    });

  return {
    me: entries.find((e) => e.isSelf) || null,
    entries,
    friends: entries.filter((e) => e.isConnected),
  };
}

export function connectUsersByInviteOrUid(
  callerUid: string,
  params: { inviteCode?: string; targetUid?: string }
):
  | { connectedUser: CommunityMemberRecord }
  | { error: string; status: number } {
  const store = ensureCommunityLoaded();
  if (syncRegisteredPasswordAccountsIntoStore(store)) {
    writeCommunity(store);
  }

  if (!store.members[callerUid]) {
    return {
      error: "Hồ sơ của bạn chưa sẵn sàng trên bảng xếp hạng.",
      status: 400,
    };
  }

  let target: CommunityMemberRecord | null = null;
  if (params.inviteCode) {
    target = findMemberByInviteCode(store, params.inviteCode);
    if (!target) {
      return {
        error: "Không tìm thấy học viên nào với mã mời này.",
        status: 404,
      };
    }
  } else if (params.targetUid) {
    target = store.members[String(params.targetUid).trim()] || null;
    if (!target) {
      return { error: "Không tìm thấy học viên muốn kết nối.", status: 404 };
    }
  } else {
    return { error: "Vui lòng nhập mã mời bạn bè.", status: 400 };
  }

  if (target.uid === callerUid) {
    return {
      error: "Đây là mã mời của chính bạn. Hãy chia sẻ mã này cho bạn bè!",
      status: 400,
    };
  }

  const changed = linkMembersMutually(store, callerUid, target.uid, Boolean(params.inviteCode));
  if (changed) {
    writeCommunity(store);
  }

  return { connectedUser: target };
}

export function disconnectCommunityUsers(callerUid: string, targetUid: string): boolean {
  const store = ensureCommunityLoaded();
  const a = store.members[callerUid];
  const b = store.members[targetUid];
  if (!a) return false;
  a.connectedUids = a.connectedUids.filter((id) => id !== targetUid);
  a.disconnectedUids = Array.from(new Set([...(a.disconnectedUids || []), targetUid])).slice(0, 1000);
  if (b) {
    b.connectedUids = b.connectedUids.filter((id) => id !== callerUid);
  }
  writeCommunity(store);
  return true;
}

export function migrateCommunityMemberUid(fromUid: string, toUid: string): boolean {
  if (!fromUid || !toUid || fromUid === toUid) return false;
  const store = ensureCommunityLoaded();
  const oldMember = store.members[fromUid];
  if (!oldMember) return false;

  const existingTarget = store.members[toUid];
  const mergedConnected = Array.from(
    new Set([
      ...(existingTarget?.connectedUids || []),
      ...(oldMember.connectedUids || []),
    ])
  ).filter((id) => id && id !== toUid && id !== fromUid);

  const mergedDisconnected = Array.from(
    new Set([
      ...(existingTarget?.disconnectedUids || []),
      ...(oldMember.disconnectedUids || []),
    ])
  ).filter((id) => id && id !== toUid && id !== fromUid);

  const mergedLevel = Math.max(existingTarget?.userLevel || 1, oldMember.userLevel || 1);
  store.members[toUid] = {
    uid: toUid,
    displayName: existingTarget?.displayName || oldMember.displayName,
    photoURL: existingTarget?.photoURL || oldMember.photoURL || "",
    inviteCode: existingTarget?.inviteCode || generateInviteCodeFromUid(toUid),
    preferredLevel: Math.max(existingTarget?.preferredLevel || 1, oldMember.preferredLevel || 1),
    userLevel: mergedLevel,
    levelTitle: getLevelTitle(mergedLevel),
    totalXp: Math.max(existingTarget?.totalXp || 0, oldMember.totalXp || 0),
    bonusXp: Math.max(existingTarget?.bonusXp || 0, oldMember.bonusXp || 0),
    studyMinutes: Math.max(existingTarget?.studyMinutes || 0, oldMember.studyMinutes || 0),
    exercisesCount: Math.max(existingTarget?.exercisesCount || 0, oldMember.exercisesCount || 0),
    examsCount: Math.max(existingTarget?.examsCount || 0, oldMember.examsCount || 0),
    connectedUids: mergedConnected,
    ...(mergedDisconnected.length > 0 ? { disconnectedUids: mergedDisconnected } : {}),
    ...(existingTarget?.invitedByUid || oldMember.invitedByUid
      ? { invitedByUid: existingTarget?.invitedByUid || oldMember.invitedByUid }
      : {}),
    isOnline: existingTarget?.isOnline ?? oldMember.isOnline,
    lastActiveAt:
      (existingTarget?.lastActiveAt || "") > (oldMember.lastActiveAt || "")
        ? existingTarget?.lastActiveAt
        : oldMember.lastActiveAt,
    updatedAt: new Date().toISOString(),
  };

  for (const member of Object.values(store.members)) {
    if (member.uid === fromUid) continue;
    if (Array.isArray(member.connectedUids) && member.connectedUids.includes(fromUid)) {
      member.connectedUids = Array.from(
        new Set(member.connectedUids.map((id) => (id === fromUid ? toUid : id)))
      ).filter((id) => id !== member.uid);
    }
    if (Array.isArray(member.disconnectedUids) && member.disconnectedUids.includes(fromUid)) {
      member.disconnectedUids = Array.from(
        new Set(member.disconnectedUids.map((id) => (id === fromUid ? toUid : id)))
      ).filter((id) => id !== member.uid);
    }
    if (member.invitedByUid === fromUid) {
      member.invitedByUid = toUid;
    }
  }

  delete store.members[fromUid];
  writeCommunity(store);
  return true;
}

export function readAllCommunityMembersForAdmin(): Array<
  CommunityMemberRecord & { computedOnline: boolean }
> {
  const store = ensureCommunityLoaded();
  if (syncRegisteredPasswordAccountsIntoStore(store)) {
    writeCommunity(store);
  }
  return Object.values(store.members).map((m) => ({
    ...m,
    computedOnline: isRecordOnline(m, false),
  }));
}

export function adminUpdateCommunityMemberBasic(
  uid: string,
  patch: { displayName?: string; preferredLevel?: number }
): boolean {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return false;
  const store = ensureCommunityLoaded();
  const member = store.members[cleanUid];
  if (!member) return false;

  let changed = false;
  if (typeof patch.displayName === "string") {
    const cleanName = patch.displayName.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    if (cleanName && cleanName !== member.displayName) {
      member.displayName = cleanName;
      changed = true;
    }
  }
  if (typeof patch.preferredLevel === "number" && Number.isFinite(patch.preferredLevel)) {
    const cleanLevel = Math.max(1, Math.min(9, Math.floor(patch.preferredLevel)));
    if (cleanLevel !== member.preferredLevel) {
      member.preferredLevel = cleanLevel;
      changed = true;
    }
  }
  if (changed) {
    member.updatedAt = new Date().toISOString();
    store.members[cleanUid] = member;
    writeCommunity(store);
  }
  return changed;
}

export function adminDeleteCommunityMember(uid: string): boolean {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return false;
  const store = ensureCommunityLoaded();
  let changed = false;
  if (store.members[cleanUid]) {
    delete store.members[cleanUid];
    changed = true;
  }
  for (const member of Object.values(store.members)) {
    if (Array.isArray(member.connectedUids) && member.connectedUids.includes(cleanUid)) {
      member.connectedUids = member.connectedUids.filter((id) => id !== cleanUid);
      changed = true;
    }
    if (Array.isArray(member.disconnectedUids) && member.disconnectedUids.includes(cleanUid)) {
      member.disconnectedUids = member.disconnectedUids.filter((id) => id !== cleanUid);
      changed = true;
    }
    if (member.invitedByUid === cleanUid) {
      delete member.invitedByUid;
      changed = true;
    }
  }
  if (changed) {
    writeCommunity(store);
  }
  return changed;
}

