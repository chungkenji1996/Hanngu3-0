import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { computeUserLevelSummary, getLevelTitle } from "../utils/levelSystem";
import type {
  AdminAuditLogEntry,
  AdminMemberControl,
  AdminMemberHistoryResponse,
  AdminOverviewResponse,
  LearningProgress,
  MemberRole,
  UnifiedUserDbRecord,
  UsersDatabaseSnapshotResponse,
  VipTier,
} from "../types/hsk";

export const OWNER_ADMIN_EMAIL = "phamvanchung811996@gmail.com";

export function isVerifiedOwnerAdmin(
  user: { email?: string | null; emailVerified?: boolean | null } | null | undefined
): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export interface AdminControlPatchPayload {
  displayName?: string;
  preferredLevel?: number;
  role?: MemberRole;
  vipTier?: VipTier;
  vipExpiresAt?: string;
  balanceVnd?: number;
  balanceDelta?: number;
  isSuspended?: boolean;
  canUseAi?: boolean;
  canChatTeachers?: boolean;
  adminNote?: string;
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data?.error || fallbackMsg);
  }
  return data;
}

export async function fetchAdminOverviewApi(token: string): Promise<AdminOverviewResponse> {
  const res = await fetch("/api/admin/overview", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonOrThrow<AdminOverviewResponse>(
    res,
    "Không thể tải danh sách học viên quản trị."
  );
}

export async function fetchAdminMemberHistoryApi(
  token: string,
  uid: string
): Promise<AdminMemberHistoryResponse> {
  const res = await fetch(`/api/admin/members/${encodeURIComponent(uid)}/history`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonOrThrow<AdminMemberHistoryResponse>(
    res,
    "Không thể tải lịch sử học tập của học viên này."
  );
}

export async function updateAdminMemberControlsApi(
  token: string,
  uid: string,
  patch: AdminControlPatchPayload
): Promise<{
  ok: true;
  control: AdminMemberControl;
  auditLog: AdminAuditLogEntry | null;
  changedFields: string[];
}> {
  const res = await fetch(`/api/admin/members/${encodeURIComponent(uid)}/controls`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res, "Không thể lưu thay đổi quyền hạn học viên.");
}

export async function resetAdminMemberPasswordApi(
  token: string,
  uid: string,
  payload: { newPassword: string; email?: string; displayName?: string }
): Promise<{
  ok: true;
  passwordUpdatedAt: string;
  createdLocalMirror: boolean;
  auditLog: AdminAuditLogEntry;
}> {
  const res = await fetch(`/api/admin/members/${encodeURIComponent(uid)}/password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể đặt lại mật khẩu cho học viên này.");
}

export interface UsersDbUserMutationPayload {
  uid?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  preferredLevel?: number;
  password?: string;
  newPassword?: string;
  role?: MemberRole;
  vipTier?: VipTier;
  vipExpiresAt?: string;
  trialExpiresAt?: string;
  balanceVnd?: number;
  isSuspended?: boolean;
  canUseAi?: boolean;
  canChatTeachers?: boolean;
  adminNote?: string;
  isGoogleLinked?: boolean;
  isQuickGuest?: boolean;
}

export async function fetchUsersDbApi(
  token: string
): Promise<UsersDatabaseSnapshotResponse> {
  const res = await fetch("/api/admin/users-db", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<UsersDatabaseSnapshotResponse>(
    res,
    "Không thể tải cơ sở dữ liệu người dùng."
  );
}

export async function syncUsersDbApi(
  token: string
): Promise<UsersDatabaseSnapshotResponse> {
  const res = await fetch("/api/admin/users-db/sync", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<UsersDatabaseSnapshotResponse>(
    res,
    "Không thể đồng bộ cơ sở dữ liệu người dùng."
  );
}

export async function createUsersDbUserApi(
  token: string,
  payload: UsersDbUserMutationPayload
): Promise<{
  ok: true;
  user: UnifiedUserDbRecord | null;
  snapshotMeta: { filePath: string; updatedAt: string; totalUsers: number };
  auditLog: AdminAuditLogEntry;
}> {
  const res = await fetch("/api/admin/users-db/users", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể tạo tài khoản mới trong cơ sở dữ liệu.");
}

export async function updateUsersDbUserApi(
  token: string,
  uid: string,
  payload: UsersDbUserMutationPayload
): Promise<{
  ok: true;
  user: UnifiedUserDbRecord | null;
  changedFields: string[];
  snapshotMeta: { filePath: string; updatedAt: string; totalUsers: number };
  auditLog: AdminAuditLogEntry | null;
}> {
  const res = await fetch(`/api/admin/users-db/users/${encodeURIComponent(uid)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể lưu thay đổi bản ghi người dùng.");
}

export async function deleteUsersDbUserApi(
  token: string,
  uid: string
): Promise<{
  ok: true;
  deletedUid: string;
  snapshotMeta: { filePath: string; updatedAt: string; totalUsers: number };
  auditLog: AdminAuditLogEntry;
}> {
  const res = await fetch(`/api/admin/users-db/users/${encodeURIComponent(uid)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow(res, "Không thể xóa người dùng khỏi cơ sở dữ liệu.");
}

export async function exportUsersDbFileApi(
  token: string,
  format: "json" | "csv"
): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(`/api/admin/users-db/export?format=${format}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData?.error || "Không thể xuất tệp cơ sở dữ liệu.");
  }
  const dateStamp = new Date().toISOString().slice(0, 10);
  const blob = await res.blob();
  return { blob, filename: `users_database_${dateStamp}.${format}` };
}

export async function importUsersDbApi(
  token: string,
  payload: unknown
): Promise<{
  ok: true;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  snapshot: UsersDatabaseSnapshotResponse;
  auditLog: AdminAuditLogEntry;
}> {
  const res = await fetch("/api/admin/users-db/import", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể nhập tệp JSON vào cơ sở dữ liệu.");
}

function isValidFirestoreId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export async function loadFirestoreAdminControls(): Promise<
  Record<string, AdminMemberControl>
> {
  const path = "adminMemberControls";
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocs(q);
    const map: Record<string, AdminMemberControl> = {};
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const uid = String(d.uid || docSnap.id);
      if (!uid) return;
      map[uid] = {
        uid,
        role: (d.role || "student") as MemberRole,
        vipTier: (d.vipTier || "free") as VipTier,
        ...(typeof d.vipExpiresAt === "string" && d.vipExpiresAt
          ? { vipExpiresAt: d.vipExpiresAt }
          : {}),
        balanceVnd: Math.max(0, Math.floor(Number(d.balanceVnd || 0))),
        isSuspended: Boolean(d.isSuspended),
        canUseAi: d.canUseAi !== false,
        canChatTeachers: d.canChatTeachers !== false,
        ...(typeof d.adminNote === "string" && d.adminNote ? { adminNote: d.adminNote } : {}),
        updatedAt:
          d.updatedAt?.toDate?.()?.toISOString?.() ||
          (typeof d.updatedAt === "string" ? d.updatedAt : ""),
        updatedBy: String(d.updatedBy || OWNER_ADMIN_EMAIL),
      };
    });
    return map;
  } catch (err) {
    console.warn("Admin Firestore controls load warning:", err);
    return {};
  }
}

export async function loadFirestoreAdminUsers(): Promise<
  Array<{
    uid: string;
    displayName: string;
    photoURL?: string;
    preferredLevel?: number;
    updatedAt?: string;
  }>
> {
  try {
    const q = query(collection(db, "users"), limit(500));
    const snap = await getDocs(q);
    const list: Array<{
      uid: string;
      displayName: string;
      photoURL?: string;
      preferredLevel?: number;
      updatedAt?: string;
    }> = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const uid = String(d.uid || docSnap.id);
      if (!uid) return;
      list.push({
        uid,
        displayName: String(d.displayName || `Học viên ${uid.slice(0, 6)}`),
        ...(typeof d.photoURL === "string" && d.photoURL ? { photoURL: d.photoURL } : {}),
        ...(typeof d.preferredLevel === "number" ? { preferredLevel: d.preferredLevel } : {}),
        updatedAt:
          d.updatedAt?.toDate?.()?.toISOString?.() ||
          (typeof d.updatedAt === "string" ? d.updatedAt : ""),
      });
    });
    return list;
  } catch (err) {
    console.warn("Admin Firestore users load warning:", err);
    return [];
  }
}

export interface FirestoreCommunityMemberAdmin {
  uid: string;
  displayName: string;
  photoURL?: string;
  preferredLevel: number;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  isOnline: boolean;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

export async function loadFirestoreCommunityMembersForAdmin(): Promise<
  FirestoreCommunityMemberAdmin[]
> {
  try {
    const q = query(collection(db, "communityMembers"), limit(500));
    const snap = await getDocs(q);
    const now = Date.now();
    const list: FirestoreCommunityMemberAdmin[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const uid = String(d.uid || docSnap.id).trim();
      if (!uid) return;
      const updatedIso =
        d.updatedAt?.toDate?.()?.toISOString?.() ||
        (typeof d.updatedAt === "string" ? d.updatedAt : "");
      const createdIso =
        d.createdAt?.toDate?.()?.toISOString?.() ||
        (typeof d.createdAt === "string" ? d.createdAt : updatedIso);
      const lastActiveIso =
        (typeof d.lastActiveAt === "string" && d.lastActiveAt) || updatedIso;
      const activeTs = lastActiveIso ? Date.parse(lastActiveIso) : 0;
      const userLevel = Math.max(1, Math.min(99, Number(d.userLevel) || 1));
      const computedOnline =
        d.isOnline !== false &&
        Number.isFinite(activeTs) &&
        activeTs > 0 &&
        now - activeTs <= 90_000;
      list.push({
        uid,
        displayName: String(d.displayName || `Học viên ${uid.slice(0, 6)}`).slice(0, 120),
        ...(typeof d.photoURL === "string" && d.photoURL ? { photoURL: d.photoURL } : {}),
        preferredLevel: Math.max(1, Math.min(9, Number(d.preferredLevel) || 1)),
        userLevel,
        levelTitle: String(d.levelTitle || getLevelTitle(userLevel)).slice(0, 80),
        totalXp: Math.max(0, Math.floor(Number(d.totalXp) || 0)),
        studyMinutes: Math.max(0, Math.floor(Number(d.studyMinutes) || 0)),
        exercisesCount: Math.max(0, Math.floor(Number(d.exercisesCount) || 0)),
        examsCount: Math.max(0, Math.floor(Number(d.examsCount) || 0)),
        isOnline: computedOnline,
        lastActiveAt: lastActiveIso,
        createdAt: createdIso,
        updatedAt: updatedIso,
      });
    });
    return list;
  } catch (err) {
    console.warn("Admin Firestore communityMembers load warning:", err);
    return [];
  }
}

export interface AdminDirectoryRecord {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  photoURL?: string;
  originHost?: string;
  authSource: "google" | "password" | "guest" | "community";
  isQuickGuest: boolean;
  isGoogleLinked: boolean;
  hasLocalPassword: boolean;
  preferredLevel: number;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  masteredWordsCount: number;
  writtenCharsCount: number;
  spokenCount: number;
  listenedCount: number;
  dialoguesCount: number;
  customWordsCount: number;
  drillCorrect: number;
  drillTotal: number;
  isOnline: boolean;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

export async function loadFirestoreAdminDirectory(): Promise<AdminDirectoryRecord[]> {
  try {
    const q = query(collection(db, "adminDirectory"), limit(500));
    const snap = await getDocs(q);
    const now = Date.now();
    const list: AdminDirectoryRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const uid = String(d.uid || docSnap.id).trim();
      if (!uid) return;
      const updatedIso =
        d.updatedAt?.toDate?.()?.toISOString?.() ||
        (typeof d.updatedAt === "string" ? d.updatedAt : "");
      const createdIso =
        (typeof d.createdAt === "string" && d.createdAt) || updatedIso;
      const lastActiveIso =
        (typeof d.lastActiveAt === "string" && d.lastActiveAt) || updatedIso;
      const activeTs = lastActiveIso ? Date.parse(lastActiveIso) : 0;
      const userLevel = Math.max(1, Math.min(99, Number(d.userLevel) || 1));
      const rawAuth = String(d.authSource || "community");
      const authSource: AdminDirectoryRecord["authSource"] =
        rawAuth === "google" || rawAuth === "password" || rawAuth === "guest"
          ? rawAuth
          : "community";
      const computedOnline =
        d.isOnline !== false &&
        Number.isFinite(activeTs) &&
        activeTs > 0 &&
        now - activeTs <= 90_000;
      list.push({
        uid,
        displayName: String(d.displayName || `Học viên ${uid.slice(0, 6)}`).slice(0, 120),
        email: typeof d.email === "string" ? d.email : "",
        ...(typeof d.phone === "string" && d.phone ? { phone: d.phone } : {}),
        ...(typeof d.photoURL === "string" && d.photoURL ? { photoURL: d.photoURL } : {}),
        ...(typeof d.originHost === "string" && d.originHost ? { originHost: d.originHost } : {}),
        authSource,
        isQuickGuest: Boolean(d.isQuickGuest),
        isGoogleLinked: Boolean(d.isGoogleLinked),
        hasLocalPassword: Boolean(d.hasLocalPassword),
        preferredLevel: Math.max(1, Math.min(9, Number(d.preferredLevel) || 1)),
        userLevel,
        levelTitle: String(d.levelTitle || getLevelTitle(userLevel)).slice(0, 80),
        totalXp: Math.max(0, Math.floor(Number(d.totalXp) || 0)),
        studyMinutes: Math.max(0, Math.floor(Number(d.studyMinutes) || 0)),
        exercisesCount: Math.max(0, Math.floor(Number(d.exercisesCount) || 0)),
        examsCount: Math.max(0, Math.floor(Number(d.examsCount) || 0)),
        masteredWordsCount: Math.max(0, Math.floor(Number(d.masteredWordsCount) || 0)),
        writtenCharsCount: Math.max(0, Math.floor(Number(d.writtenCharsCount) || 0)),
        spokenCount: Math.max(0, Math.floor(Number(d.spokenCount) || 0)),
        listenedCount: Math.max(0, Math.floor(Number(d.listenedCount) || 0)),
        dialoguesCount: Math.max(0, Math.floor(Number(d.dialoguesCount) || 0)),
        customWordsCount: Math.max(0, Math.floor(Number(d.customWordsCount) || 0)),
        drillCorrect: Math.max(0, Math.floor(Number(d.drillCorrect) || 0)),
        drillTotal: Math.max(0, Math.floor(Number(d.drillTotal) || 0)),
        isOnline: computedOnline,
        lastActiveAt: lastActiveIso,
        createdAt: createdIso,
        updatedAt: updatedIso,
      });
    });
    return list;
  } catch (err) {
    console.warn("Admin Firestore directory load warning:", err);
    return [];
  }
}

function sanitizeSafePhotoUrlForDirectory(raw?: string): string | undefined {
  const s = String(raw || "").trim();
  if (!s || s.length > 2048) return undefined;
  if (s.startsWith("https://") || s.startsWith("http://") || s.startsWith("preset:")) {
    return s;
  }
  return undefined;
}

const lastDirectorySyncAtMap = new Map<string, number>();

export async function syncLearnerToAdminDirectory(params: {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  photoURL?: string;
  authSource: "google" | "password" | "guest" | "community";
  isQuickGuest?: boolean;
  isGoogleLinked?: boolean;
  hasLocalPassword?: boolean;
  preferredLevel?: number;
  progress?: Partial<LearningProgress> | null;
  customWordsCount?: number;
  createdAt?: string;
  isOnline?: boolean;
  force?: boolean;
}): Promise<void> {
  const uid = String(params.uid || "").trim();
  if (!isValidFirestoreId(uid)) return;

  const nowMs = Date.now();
  const prevMs = lastDirectorySyncAtMap.get(uid) || 0;
  if (!params.force && nowMs - prevMs < 20_000) return;
  lastDirectorySyncAtMap.set(uid, nowMs);

  const prog = params.progress || {};
  const lvlSummary = computeUserLevelSummary(prog);
  const safeLevel = Math.max(1, Math.min(9, Math.floor(Number(params.preferredLevel) || 1)));
  const safeUserLevel = Math.max(1, Math.min(99, Math.floor(lvlSummary.level || 1)));
  const safeDisplayName =
    String(params.displayName || "").trim().slice(0, 120) ||
    `Học viên ${uid.slice(0, 6)}`;
  const safePhoto = sanitizeSafePhotoUrlForDirectory(params.photoURL);
  const originHost =
    typeof window !== "undefined" ? String(window.location.host || "").slice(0, 160) : "";
  const nowIso = new Date().toISOString();
  const createdStorageKey = `hsk30_dir_created_${uid}`;
  let createdAt =
    typeof params.createdAt === "string" && params.createdAt.trim()
      ? params.createdAt.trim().slice(0, 64)
      : "";
  if (typeof window !== "undefined") {
    try {
      const storedCreatedAt = window.localStorage.getItem(createdStorageKey)?.trim() || "";
      if (createdAt && !storedCreatedAt) {
        window.localStorage.setItem(createdStorageKey, createdAt);
      } else if (!createdAt && storedCreatedAt) {
        createdAt = storedCreatedAt.slice(0, 64);
      } else if (!createdAt) {
        createdAt = nowIso;
        window.localStorage.setItem(createdStorageKey, createdAt);
      }
    } catch {
      if (!createdAt) createdAt = nowIso;
    }
  } else if (!createdAt) {
    createdAt = nowIso;
  }

  const payload: Record<string, unknown> = {
    uid,
    displayName: safeDisplayName,
    authSource: params.authSource,
    isQuickGuest: Boolean(params.isQuickGuest),
    isGoogleLinked: Boolean(params.isGoogleLinked),
    hasLocalPassword: Boolean(params.hasLocalPassword),
    preferredLevel: safeLevel,
    userLevel: safeUserLevel,
    levelTitle: String(lvlSummary.title || getLevelTitle(safeUserLevel)).slice(0, 80),
    totalXp: Math.max(0, Math.min(10_000_000, Math.floor(lvlSummary.totalXp || 0))),
    studyMinutes: Math.max(0, Math.min(5_000_000, Math.floor(lvlSummary.studyMinutes || 0))),
    exercisesCount: Math.max(0, Math.min(1_000_000, Math.floor(lvlSummary.exercisesCount || 0))),
    examsCount: Math.max(0, Math.min(50_000, Math.floor(lvlSummary.examsCount || 0))),
    masteredWordsCount: Array.isArray(prog.masteredWordIds) ? prog.masteredWordIds.length : 0,
    writtenCharsCount: Array.isArray(prog.writtenChars) ? prog.writtenChars.length : 0,
    spokenCount: Array.isArray(prog.spokenItemIds) ? prog.spokenItemIds.length : 0,
    listenedCount: Array.isArray(prog.listenedTrackIds) ? prog.listenedTrackIds.length : 0,
    dialoguesCount: Array.isArray(prog.dialogueCompletedIds) ? prog.dialogueCompletedIds.length : 0,
    customWordsCount: Math.max(0, Math.floor(Number(params.customWordsCount) || 0)),
    drillCorrect: Math.max(0, Math.floor(Number(prog.drillCorrect) || 0)),
    drillTotal: Math.max(0, Math.floor(Number(prog.drillTotal) || 0)),
    isOnline: params.isOnline !== false,
    lastActiveAt: nowIso,
    createdAt,
    updatedAt: serverTimestamp(),
  };

  if (params.email && params.email.trim()) {
    payload.email = params.email.trim().toLowerCase().slice(0, 254);
  }
  if (params.phone && params.phone.trim()) {
    payload.phone = params.phone.trim().slice(0, 40);
  }
  if (safePhoto) {
    payload.photoURL = safePhoto;
  }
  if (originHost) {
    payload.originHost = originHost;
  }

  // Note: adminDirectory is write-only for non-admins (cannot getDoc), so use setDoc directly with merge=false?
  // Because update rule checks createdAt == existing().createdAt and totalXp >= existing().totalXp,
  // try setDoc directly (creates new doc); if doc exists Firestore evaluates update rules!
  try {
    await setDoc(doc(db, "adminDirectory", uid), payload);
  } catch {
    // Soft fallback if doc already existed with a different createdAt or slightly higher XP:
    // ignore cleanly so learner UX is never interrupted.
  }
}

export const MAX_ACCOUNTS_PER_DEVICE_30D = 3;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const LOCAL_DEVICE_REG_KEY = "hsk30_device_reg_timestamps_v1";

export async function sha256HexClient(input: string): Promise<string> {
  const clean = input.trim();
  if (!clean) return "";
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clean));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // fallback below
  }
  return "";
}

function pruneRecent30d(list: unknown): string[] {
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

export async function checkDeviceRegistrationLimitClient(deviceSecret: string): Promise<{
  allowed: boolean;
  recentCount: number;
  deviceHash: string;
  timestamps: string[];
}> {
  let localTimestamps: string[] = [];
  try {
    const raw = window.localStorage.getItem(LOCAL_DEVICE_REG_KEY);
    if (raw) localTimestamps = pruneRecent30d(JSON.parse(raw));
  } catch {
    localTimestamps = [];
  }

  const deviceHash = await sha256HexClient(`hsk30_dev:${deviceSecret}`);
  let fsTimestamps: string[] = [];
  if (deviceHash && /^[a-f0-9]{64}$/.test(deviceHash)) {
    try {
      const snap = await getDoc(doc(db, "deviceRegistrations", deviceHash));
      if (snap.exists()) {
        fsTimestamps = pruneRecent30d(snap.data()?.timestamps);
      }
    } catch {
      // ignore read errors, rely on server + local check
    }
  }

  const mergedSet = new Set<string>([...localTimestamps, ...fsTimestamps]);
  const merged = pruneRecent30d(Array.from(mergedSet)).sort();
  return {
    allowed: merged.length < MAX_ACCOUNTS_PER_DEVICE_30D,
    recentCount: merged.length,
    deviceHash,
    timestamps: merged,
  };
}

export async function recordDeviceRegistrationClient(deviceSecret: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const status = await checkDeviceRegistrationLimitClient(deviceSecret);
  const nextTimestamps = pruneRecent30d([...status.timestamps, nowIso]);
  try {
    window.localStorage.setItem(LOCAL_DEVICE_REG_KEY, JSON.stringify(nextTimestamps));
  } catch {
    // ignore
  }
  if (!status.deviceHash || !/^[a-f0-9]{64}$/.test(status.deviceHash)) return;
  const originHost =
    typeof window !== "undefined" ? String(window.location.host || "").slice(0, 160) : "";
  try {
    const ref = doc(db, "deviceRegistrations", status.deviceHash);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        timestamps: nextTimestamps,
        count: nextTimestamps.length,
        ...(originHost ? { originHost } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        deviceHash: status.deviceHash,
        timestamps: nextTimestamps,
        count: nextTimestamps.length,
        ...(originHost ? { originHost } : {}),
        createdAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // non-fatal, server side also enforces limit
  }
}

export async function loadFirestoreMemberProgress(
  uid: string
): Promise<Record<string, unknown> | null> {
  if (!isValidFirestoreId(uid)) return null;
  try {
    const ref = doc(db, "users", uid, "progress", "main");
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function loadFirestoreAdminAuditLogs(): Promise<AdminAuditLogEntry[]> {
  try {
    const q = query(collection(db, "adminAuditLogs"), limit(300));
    const snap = await getDocs(q);
    const logs: AdminAuditLogEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      logs.push({
        id: String(d.id || docSnap.id),
        targetUid: String(d.targetUid || ""),
        targetName: String(d.targetName || "Học viên"),
        action: (d.action || "update_controls") as AdminAuditLogEntry["action"],
        summaryVi: String(d.summaryVi || ""),
        actorEmail: String(d.actorEmail || OWNER_ADMIN_EMAIL),
        createdAt:
          d.createdAt?.toDate?.()?.toISOString?.() ||
          (typeof d.createdAt === "string" ? d.createdAt : ""),
      });
    });
    return logs.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch (err) {
    console.warn("Admin Firestore audit load warning:", err);
    return [];
  }
}

export async function syncAdminControlToFirestore(
  control: AdminMemberControl,
  actorEmail: string
): Promise<void> {
  if (!isValidFirestoreId(control.uid)) return;
  const path = `adminMemberControls/${control.uid}`;
  const ref = doc(db, "adminMemberControls", control.uid);
  const cleanEmail = actorEmail.trim().toLowerCase().slice(0, 254);

  const mutablePayload: Record<string, unknown> = {
    role: control.role,
    vipTier: control.vipTier,
    balanceVnd: Math.max(0, Math.min(1_000_000_000, Math.floor(control.balanceVnd || 0))),
    isSuspended: Boolean(control.isSuspended),
    canUseAi: control.canUseAi !== false,
    canChatTeachers: control.canChatTeachers !== false,
    updatedBy: cleanEmail,
    updatedAt: serverTimestamp(),
  };

  if (control.vipExpiresAt) {
    mutablePayload.vipExpiresAt = control.vipExpiresAt.slice(0, 64);
  }
  if (control.adminNote) {
    mutablePayload.adminNote = control.adminNote.slice(0, 500);
  }

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = { ...mutablePayload };
      if (!control.vipExpiresAt && existing.data()?.vipExpiresAt !== undefined) {
        updatePayload.vipExpiresAt = deleteField();
      }
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, {
        uid: control.uid,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existingErrorOp(err), path);
  }
}

function existingErrorOp(_err: unknown): OperationType {
  return OperationType.WRITE;
}

export async function appendAdminAuditToFirestore(
  entry: AdminAuditLogEntry,
  actorEmail: string
): Promise<void> {
  if (!isValidFirestoreId(entry.id) || !isValidFirestoreId(entry.targetUid)) return;
  const path = `adminAuditLogs/${entry.id}`;
  const ref = doc(db, "adminAuditLogs", entry.id);
  try {
    await setDoc(ref, {
      id: entry.id,
      targetUid: entry.targetUid,
      targetName: (entry.targetName || "Học viên").trim().slice(0, 120) || "Học viên",
      action: entry.action,
      summaryVi: (entry.summaryVi || "Cập nhật quản trị").trim().slice(0, 320),
      actorEmail: actorEmail.trim().toLowerCase().slice(0, 254),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
