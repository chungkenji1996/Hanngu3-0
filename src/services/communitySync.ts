import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { isValidAvatarValue } from "../utils/avatar";
import { computeUserLevelSummary } from "../utils/levelSystem";
import type {
  HSKLevel,
  InvitePreview,
  LeaderboardEntry,
  LearningProgress,
} from "../types/hsk";

const PENDING_INVITE_STORAGE_KEY = "hsk30_pending_invite_code";
const PENDING_INVITER_NAME_STORAGE_KEY = "hsk30_pending_inviter_name";
let memoryPendingInvite: string | null = null;
let memoryPendingInviterName: string | null = null;

export const ONLINE_TTL_MS = 90_000;

export function computeEntryOnlineStatus(entry: {
  isSelf?: boolean;
  isOnline?: boolean;
  lastActiveAt?: string;
  updatedAt?: string;
}): boolean {
  if (entry.isSelf) return true;
  if (entry.isOnline === false) return false;
  const refIso = entry.lastActiveAt || entry.updatedAt;
  const ts = refIso ? Date.parse(refIso) : 0;
  return Number.isFinite(ts) && ts > 0 && Date.now() - ts <= ONLINE_TTL_MS;
}

export interface PublicShareConfig {
  shareBaseUrl: string;
  publicCandidateUrl?: string;
  shareUrlReachable: boolean;
  shareStatusCode: number;
  isDevPreview: boolean;
  customShareConfigured?: boolean;
  customShareUrl?: string;
}

let cachedPublicShareConfig: PublicShareConfig | null = null;
let publicShareConfigPromise: Promise<PublicShareConfig | null> | null = null;

export function normalizePublicShareOrigin(rawOrigin: string): string {
  const trimmed = String(rawOrigin || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const cleanPath =
      parsed.pathname && parsed.pathname !== "/"
        ? parsed.pathname.replace(/\/+$/, "")
        : "";
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return trimmed;
  }
}

export function isValidPublicMasterShareUrl(rawUrl: string): boolean {
  const normalized = normalizePublicShareOrigin(rawUrl);
  if (!normalized || !normalized.startsWith("https://")) return false;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    return !(
      host.startsWith("ais-dev-") ||
      host === "localhost" ||
      host.startsWith("127.") ||
      host === "0.0.0.0"
    );
  } catch {
    return false;
  }
}

export async function fetchFirestorePublicShareUrl(): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, "appConfig", "publicShare"));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const raw = String(data.masterShareBaseUrl || "").trim();
    if (!isValidPublicMasterShareUrl(raw)) return null;
    return normalizePublicShareOrigin(raw);
  } catch {
    return null;
  }
}

export async function syncFirestorePublicShareUrl(params: {
  masterShareBaseUrl: string;
  uid: string;
  userEmail?: string | null;
  emailVerified?: boolean;
}): Promise<void> {
  const cleanUrl = normalizePublicShareOrigin(params.masterShareBaseUrl);
  const uid = String(params.uid || "").trim();
  if (!uid || !/^[a-zA-Z0-9_\-]+$/.test(uid)) return;
  if (!isValidPublicMasterShareUrl(cleanUrl) || cleanUrl.length < 10 || cleanUrl.length > 512) {
    return;
  }

  const ref = doc(db, "appConfig", "publicShare");
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        docId: "publicShare",
        masterShareBaseUrl: cleanUrl,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = snap.data() as Record<string, unknown>;
    const existingUrl = normalizePublicShareOrigin(String(existing.masterShareBaseUrl || ""));
    if (existingUrl === cleanUrl) return;

    // Updates are restricted by firestore.rules to the verified admin account
    if (
      String(params.userEmail || "").toLowerCase() === "chungpv1@fih-foxconn.com" &&
      params.emailVerified === true
    ) {
      await updateDoc(ref, {
        masterShareBaseUrl: cleanUrl,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("Firestore public share config sync skipped:", err);
  }
}

export async function loadPublicShareConfig(
  forceFresh = false
): Promise<PublicShareConfig | null> {
  if (!forceFresh && cachedPublicShareConfig) {
    return cachedPublicShareConfig;
  }
  if (forceFresh) {
    publicShareConfigPromise = null;
  }
  if (!publicShareConfigPromise) {
    const endpoint = forceFresh ? "/api/public-config?fresh=1" : "/api/public-config";
    publicShareConfigPromise = fetch(endpoint)
      .then(async (res) => {
        if (!res.ok) {
          publicShareConfigPromise = null;
          return null;
        }
        const data = (await res.json().catch(() => null)) as {
          shareBaseUrl?: string;
          publicCandidateUrl?: string;
          shareUrlReachable?: boolean;
          shareStatusCode?: number;
          isDevPreview?: boolean;
          customShareConfigured?: boolean;
          customShareUrl?: string;
        } | null;
        const fallbackOrigin =
          typeof window !== "undefined"
            ? normalizePublicShareOrigin(window.location.origin)
            : "";
        let shareUrlReachable = Boolean(data?.shareUrlReachable);
        let shareBaseUrl =
          normalizePublicShareOrigin(data?.shareBaseUrl || "") ||
          (shareUrlReachable ? fallbackOrigin : "");

        if (!shareBaseUrl) {
          const fsMaster = await fetchFirestorePublicShareUrl();
          if (fsMaster) {
            shareBaseUrl = fsMaster;
            shareUrlReachable = true;
          }
        }

        const config: PublicShareConfig = {
          shareBaseUrl,
          publicCandidateUrl:
            normalizePublicShareOrigin(data?.publicCandidateUrl || "") || shareBaseUrl,
          shareUrlReachable,
          shareStatusCode: Number(data?.shareStatusCode || (shareUrlReachable ? 200 : 0)),
          isDevPreview: Boolean(data?.isDevPreview),
          customShareConfigured: Boolean(data?.customShareConfigured),
          customShareUrl: normalizePublicShareOrigin(data?.customShareUrl || ""),
        };
        cachedPublicShareConfig = config;
        return config;
      })
      .catch(() => {
        publicShareConfigPromise = null;
        return null;
      });
  }
  return publicShareConfigPromise;
}

export async function saveCustomPublicShareUrl(
  token: string,
  shareUrl: string
): Promise<
  | { ok: true; config: PublicShareConfig }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch("/api/public-config/custom-url", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ shareUrl }),
    });
    const raw = (await res.json().catch(() => null)) as {
      ok?: boolean;
      config?: PublicShareConfig;
      error?: string;
    } | null;
    if (!res.ok || !raw?.config) {
      return {
        ok: false,
        error:
          raw?.error ||
          "Không thể lưu hoặc xác minh đường dẫn chia sẻ công khai này.",
      };
    }
    const normalizedConfig: PublicShareConfig = {
      shareBaseUrl: normalizePublicShareOrigin(raw.config.shareBaseUrl || ""),
      publicCandidateUrl: normalizePublicShareOrigin(raw.config.publicCandidateUrl || ""),
      shareUrlReachable: Boolean(raw.config.shareUrlReachable),
      shareStatusCode: Number(raw.config.shareStatusCode || 0),
      isDevPreview: Boolean(raw.config.isDevPreview),
      customShareConfigured: Boolean(raw.config.customShareConfigured),
      customShareUrl: normalizePublicShareOrigin(raw.config.customShareUrl || ""),
    };
    cachedPublicShareConfig = normalizedConfig;
    publicShareConfigPromise = Promise.resolve(normalizedConfig);
    return { ok: true, config: normalizedConfig };
  } catch {
    return {
      ok: false,
      error: "Không thể kết nối máy chủ để kiểm tra liên kết chia sẻ.",
    };
  }
}

export async function loadPublicShareBaseUrl(): Promise<string | null> {
  const cfg = await loadPublicShareConfig();
  return cfg?.shareBaseUrl || null;
}

function sanitizeInviteCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20);
}

function persistStorageValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage restrictions inside embedded webviews
  }
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // ignore storage restrictions inside embedded webviews
  }
}

function readStorageValue(key: string): string | null {
  try {
    const ls = localStorage.getItem(key);
    if (ls) return ls;
  } catch {
    // ignore
  }
  try {
    const ss = sessionStorage.getItem(key);
    if (ss) return ss;
  } catch {
    // ignore
  }
  return null;
}

function removeStorageValue(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function parseUrlInviteInfo(): { code: string | null; inviterName: string | null } {
  if (typeof window === "undefined") {
    return { code: memoryPendingInvite, inviterName: memoryPendingInviterName };
  }
  try {
    const url = new URL(window.location.href);
    let rawCode = url.searchParams.get("invite") || url.searchParams.get("ref") || "";
    let rawBy = url.searchParams.get("by") || url.searchParams.get("from") || "";

    if (!rawCode && url.hash) {
      const hashQueryIdx = url.hash.indexOf("?");
      const hashQuery =
        hashQueryIdx >= 0
          ? url.hash.slice(hashQueryIdx + 1)
          : url.hash.replace(/^#/, "");
      if (hashQuery.includes("=")) {
        const hashParams = new URLSearchParams(hashQuery);
        rawCode = hashParams.get("invite") || hashParams.get("ref") || "";
        if (!rawBy) {
          rawBy = hashParams.get("by") || hashParams.get("from") || "";
        }
      }
    }

    if (!rawCode) {
      const pathMatch = url.pathname.match(/\/invite\/([A-Za-z0-9-]{3,20})\/?$/i);
      if (pathMatch?.[1]) {
        rawCode = pathMatch[1];
      }
    }

    const normalizedCode = sanitizeInviteCode(rawCode);
    const normalizedBy = rawBy.trim().slice(0, 80);

    return {
      code: normalizedCode || null,
      inviterName: normalizedBy || null,
    };
  } catch {
    return { code: memoryPendingInvite, inviterName: memoryPendingInviterName };
  }
}

export function extractInviteCodeFromUrl(): string | null {
  if (typeof window === "undefined") return memoryPendingInvite;
  const { code, inviterName } = parseUrlInviteInfo();
  if (inviterName) {
    memoryPendingInviterName = inviterName;
    persistStorageValue(PENDING_INVITER_NAME_STORAGE_KEY, inviterName);
  }
  if (code) {
    memoryPendingInvite = code;
    persistStorageValue(PENDING_INVITE_STORAGE_KEY, code);
    return code;
  }
  const stored = readStorageValue(PENDING_INVITE_STORAGE_KEY);
  if (stored) {
    const clean = sanitizeInviteCode(stored);
    if (clean) {
      memoryPendingInvite = clean;
      return clean;
    }
  }
  return memoryPendingInvite;
}

export function extractInviterNameFromUrl(): string | null {
  if (typeof window === "undefined") return memoryPendingInviterName;
  const { inviterName } = parseUrlInviteInfo();
  if (inviterName) {
    memoryPendingInviterName = inviterName;
    persistStorageValue(PENDING_INVITER_NAME_STORAGE_KEY, inviterName);
    return inviterName;
  }
  const stored = readStorageValue(PENDING_INVITER_NAME_STORAGE_KEY);
  if (stored) {
    memoryPendingInviterName = stored;
    return stored;
  }
  return memoryPendingInviterName;
}

export function getStoredPendingInvite(): string | null {
  return extractInviteCodeFromUrl() || memoryPendingInvite;
}

export function getStoredPendingInviterName(): string | null {
  return extractInviterNameFromUrl() || memoryPendingInviterName;
}

export function clearStoredPendingInvite(): void {
  memoryPendingInvite = null;
  memoryPendingInviterName = null;
  if (typeof window === "undefined") return;
  removeStorageValue(PENDING_INVITE_STORAGE_KEY);
  removeStorageValue(PENDING_INVITER_NAME_STORAGE_KEY);
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const param of ["invite", "ref", "by", "from"]) {
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore history replace errors
  }
}

export function buildInviteShareUrl(
  inviteCode: string,
  inviterName?: string,
  overrideOrigin?: string
): string {
  if (typeof window === "undefined") return "";
  const baseOrigin =
    normalizePublicShareOrigin(overrideOrigin || "") ||
    cachedPublicShareConfig?.shareBaseUrl ||
    cachedPublicShareConfig?.publicCandidateUrl ||
    normalizePublicShareOrigin(window.location.origin);
  const parsed = new URL(baseOrigin || window.location.origin);
  const url = new URL("/", parsed.origin);
  url.searchParams.set("invite", inviteCode);
  const cleanName = String(inviterName || "").trim().slice(0, 60);
  if (cleanName) {
    url.searchParams.set("by", cleanName);
  }
  return url.toString();
}

export interface LeaderboardResponse {
  me: LeaderboardEntry | null;
  entries: LeaderboardEntry[];
  friends: LeaderboardEntry[];
}

export async function fetchInvitePreview(
  code: string
): Promise<InvitePreview | null> {
  const clean = sanitizeInviteCode(code);
  if (!clean) return null;

  try {
    const res = await fetch(`/api/community/invite/${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { invite?: InvitePreview };
    return data.invite || null;
  } catch {
    return null;
  }
}

export interface CommunitySyncResult {
  member: LeaderboardEntry;
  connectedInviter: {
    uid: string;
    displayName: string;
    inviteCode: string;
  } | null;
}

export async function syncCommunityMemberApi(
  token: string,
  payload: {
    displayName: string;
    photoURL?: string | null;
    preferredLevel: number;
    progress: LearningProgress;
    applyInviteCode?: string | null;
  }
): Promise<CommunitySyncResult | null> {
  const res = await fetch("/api/community/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      displayName: payload.displayName,
      photoURL: payload.photoURL || "",
      preferredLevel: payload.preferredLevel,
      progress: payload.progress,
      ...(payload.applyInviteCode ? { applyInviteCode: payload.applyInviteCode } : {}),
    }),
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as {
    member?: LeaderboardEntry;
    connectedInviter?: {
      uid: string;
      displayName: string;
      inviteCode: string;
    } | null;
  };
  if (!data.member) return null;
  return {
    member: data.member,
    connectedInviter: data.connectedInviter || null,
  };
}

export async function fetchLeaderboardApi(
  token: string
): Promise<LeaderboardResponse | null> {
  const res = await fetch("/api/community/leaderboard", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) return null;
  return (await res.json()) as LeaderboardResponse;
}

export async function sendCommunityPresenceApi(
  token: string,
  online: boolean,
  keepalive = false
): Promise<void> {
  if (!token) return;
  try {
    await fetch("/api/community/presence", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ online }),
      keepalive,
    });
  } catch {
    // non-fatal background presence ping
  }
}

export async function connectByInviteOrUidApi(
  token: string,
  params: { inviteCode?: string; targetUid?: string }
): Promise<
  | { ok: true; data: LeaderboardResponse & { connectedUser: LeaderboardEntry } }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch("/api/community/connect", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error:
          (raw as { error?: string }).error ||
          "Không thể kết nối bạn bè với mã mời này.",
      };
    }
    return {
      ok: true,
      data: raw as LeaderboardResponse & { connectedUser: LeaderboardEntry },
    };
  } catch {
    return {
      ok: false,
      error: "Không thể kết nối máy chủ để thêm bạn bè.",
    };
  }
}

export async function disconnectCommunityApi(
  token: string,
  targetUid: string
): Promise<LeaderboardResponse | null> {
  const res = await fetch(
    `/api/community/connect/${encodeURIComponent(targetUid)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!res.ok) return null;
  return (await res.json()) as LeaderboardResponse;
}

export async function generateClientInviteCode(uid: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`hsk-invite:${uid}`)
      );
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
        .slice(0, 6);
      return `HSK-${hex}`;
    }
  } catch {
    // fallback below
  }
  let hash = 2166136261;
  const input = `hsk-invite:${uid}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
  return `HSK-${code}`;
}

function isFirestoreTimestampLike(val: unknown): boolean {
  return Boolean(
    val &&
      typeof val === "object" &&
      ("toDate" in val || "seconds" in val)
  );
}

export async function syncFirestoreCommunityMember(params: {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  preferredLevel: number;
  progress: LearningProgress;
  inviteCode?: string;
  minTotalXp?: number;
}): Promise<void> {
  const uid = String(params.uid || "").trim();
  if (!uid || !/^[a-zA-Z0-9_\-]+$/.test(uid)) return;
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;

  const stats = computeUserLevelSummary(
    (params.progress || {}) as unknown as Record<string, unknown>
  );
  const inviteCode =
    sanitizeInviteCode(
      params.inviteCode || (await generateClientInviteCode(uid))
    ) || "HSK-USER01";
  const cleanName =
    String(params.displayName || "").trim().slice(0, 120) || "Học viên HSK";
  const rawPhoto = String(params.photoURL || "").trim();
  const cleanPhoto =
    rawPhoto && rawPhoto.length <= 65536 && isValidAvatarValue(rawPhoto)
      ? rawPhoto
      : "";
  const preferredLevel = Math.max(
    1,
    Math.min(9, Math.floor(Number(params.preferredLevel || 1)))
  );
  const userLevel = Math.max(1, Math.min(99, Math.floor(stats.level || 1)));
  const levelTitle =
    String(stats.title || "").trim().slice(0, 80) || "Nhập môn";
  const totalXp = Math.max(
    0,
    Math.min(
      100000000,
      Math.max(Math.floor(stats.totalXp || 0), Math.floor(params.minTotalXp || 0))
    )
  );
  const studyMinutes = Math.max(
    0,
    Math.min(10000000, Math.floor(stats.studyMinutes || 0))
  );
  const exercisesCount = Math.max(
    0,
    Math.min(10000000, Math.floor(stats.exercisesCount || 0))
  );
  const examsCount = Math.max(
    0,
    Math.min(1000000, Math.floor(stats.examsCount || 0))
  );

  const updatableFields = {
    displayName: cleanName,
    photoURL: cleanPhoto,
    inviteCode,
    preferredLevel,
    userLevel,
    levelTitle,
    totalXp,
    studyMinutes,
    exercisesCount,
    examsCount,
    isOnline: true,
    lastActiveAt: serverTimestamp(),
  };

  const memberRef = doc(db, "communityMembers", uid);
  try {
    const existingSnap = await getDoc(memberRef);
    if (!existingSnap.exists()) {
      await setDoc(memberRef, {
        uid,
        ...updatableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existingData = existingSnap.data() as Record<string, unknown>;
    const validCore =
      existingData.uid === uid && isFirestoreTimestampLike(existingData.createdAt);
    if (!validCore) {
      await deleteDoc(memberRef);
      await setDoc(memberRef, {
        uid,
        ...updatableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(memberRef, {
      ...updatableFields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communityMembers/${uid}`);
  }
}

export async function syncFirestoreCommunityPresence(
  uid: string,
  online: boolean
): Promise<void> {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid || !/^[a-zA-Z0-9_\-]+$/.test(cleanUid)) return;
  if (!auth.currentUser || auth.currentUser.uid !== cleanUid) return;
  try {
    await updateDoc(doc(db, "communityMembers", cleanUid), {
      isOnline: Boolean(online),
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal if member doc not yet created or user offline
  }
}

function mapFirestoreMemberDoc(
  d: QueryDocumentSnapshot<DocumentData, DocumentData>,
  viewerUid: string
): LeaderboardEntry | null {
  const data = d.data() as Record<string, unknown>;
  const uid = String(data.uid || d.id || "").trim();
  if (!uid) return null;
  let updatedAt = new Date(0).toISOString();
  const rawUpdated = data.updatedAt as { toDate?: () => Date } | undefined;
  if (rawUpdated && typeof rawUpdated.toDate === "function") {
    updatedAt = rawUpdated.toDate().toISOString();
  }
  let lastActiveAt = updatedAt;
  const rawLastActive = data.lastActiveAt as { toDate?: () => Date } | undefined;
  if (rawLastActive && typeof rawLastActive.toDate === "function") {
    lastActiveAt = rawLastActive.toDate().toISOString();
  }
  const isSelf = uid === viewerUid;
  const rawIsOnline = typeof data.isOnline === "boolean" ? data.isOnline : undefined;
  return {
    uid,
    displayName: String(data.displayName || "Học viên HSK"),
    photoURL: String(data.photoURL || ""),
    inviteCode: String(data.inviteCode || ""),
    preferredLevel: Math.max(
      1,
      Math.min(9, Math.floor(Number(data.preferredLevel || 1)))
    ) as HSKLevel,
    userLevel: Number(data.userLevel || 1),
    levelTitle: String(data.levelTitle || "Nhập môn"),
    totalXp: Number(data.totalXp || 0),
    studyMinutes: Number(data.studyMinutes || 0),
    exercisesCount: Number(data.exercisesCount || 0),
    examsCount: Number(data.examsCount || 0),
    isConnected: uid !== viewerUid,
    isSelf,
    isOnline: computeEntryOnlineStatus({
      isSelf,
      isOnline: rawIsOnline,
      lastActiveAt,
      updatedAt,
    }),
    lastActiveAt,
    updatedAt,
  };
}

export async function fetchFirestoreCommunityMembers(
  viewerUid: string
): Promise<LeaderboardEntry[]> {
  if (!auth.currentUser || auth.currentUser.uid !== viewerUid) {
    return [];
  }
  try {
    const q = query(
      collection(db, "communityMembers"),
      where("uid", ">", ""),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapFirestoreMemberDoc(d, viewerUid))
      .filter((item): item is LeaderboardEntry => item !== null);
  } catch (err) {
    console.warn("Firestore community list fetch skipped:", err);
    return [];
  }
}

export function subscribeFirestoreCommunityMembers(
  viewerUid: string,
  onUpdate: (entries: LeaderboardEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!auth.currentUser || auth.currentUser.uid !== viewerUid) {
    return () => {};
  }
  const q = query(
    collection(db, "communityMembers"),
    where("uid", ">", ""),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const entries = snap.docs
        .map((d) => mapFirestoreMemberDoc(d, viewerUid))
        .filter((item): item is LeaderboardEntry => item !== null);
      onUpdate(entries);
    },
    (err) => {
      if (!auth.currentUser || auth.currentUser.uid !== viewerUid) {
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, "communityMembers");
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
