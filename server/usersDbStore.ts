import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  readAllAccountsForAdmin,
  readAllExtendedProfilesForAdmin,
} from "./authStore.ts";
import { readAllCommunityMembersForAdmin } from "./communityStore.ts";
import {
  ALLOWED_MEMBER_ROLES,
  ALLOWED_VIP_TIERS,
  defaultMemberControl,
  getAdminControlsMap,
  getTotalDepositedByUserMap,
  listTopUpRequests,
} from "./adminStore.ts";
import {
  computeUserLevelSummary,
  getLevelTitle,
} from "../src/utils/levelSystem.ts";
import { resolveClearStudentName } from "../src/utils/studentDisplay.ts";
import type {
  LearningProgress,
  MemberRole,
  UnifiedUserDbRecord,
  UsersDatabaseSnapshotResponse,
  VipTier,
} from "../src/types/hsk.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", ".data");
const USERS_DB_PATH = path.resolve(DATA_DIR, "users_database.json");
const SCHEMA_VERSION = 1;
const MAX_IMPORT_RECORDS = 1000;
const MAX_BALANCE_VND = 1_000_000_000;

export const USERS_DB_RELATIVE_PATH = ".data/users_database.json";

export const USERS_DB_STORAGE_FILES = [
  ".data/users_database.json",
  ".data/accounts.json",
  ".data/extended_profiles.json",
  ".data/admin_controls.json",
  ".data/community.json",
  ".data/topup_requests.json",
];

function ensureSafeDbPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Đường dẫn tệp cơ sở dữ liệu nằm ngoài thư mục cho phép.");
  }
  return resolved;
}

function writeSnapshotAtomic(snapshot: UsersDatabaseSnapshotResponse): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const safePath = ensureSafeDbPath(USERS_DB_PATH);
  const tmpPath = ensureSafeDbPath(`${USERS_DB_PATH}.tmp`);
  const payload = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(tmpPath, payload, { encoding: "utf-8", mode: 0o600 });
  fs.renameSync(tmpPath, safePath);
}

export function buildUsersDatabaseSnapshot(): UsersDatabaseSnapshotResponse {
  const accounts = readAllAccountsForAdmin();
  const extProfiles = readAllExtendedProfilesForAdmin();
  const communityMembers = readAllCommunityMembersForAdmin();
  const controlsMap = getAdminControlsMap();
  const depositedByUser = getTotalDepositedByUserMap();
  const allTopUps = listTopUpRequests(500);

  const topUpsByUid = new Map<
    string,
    { total: number; approved: number; pending: number }
  >();
  for (const t of allTopUps) {
    const prev = topUpsByUid.get(t.uid) || { total: 0, approved: 0, pending: 0 };
    prev.total += 1;
    if (t.status === "approved") prev.approved += 1;
    else if (t.status === "pending") prev.pending += 1;
    topUpsByUid.set(t.uid, prev);
  }

  const accountMap = new Map(accounts.map((a) => [a.uid, a]));
  const communityMap = new Map(communityMembers.map((c) => [c.uid, c]));
  const allUids = new Set<string>([
    ...accountMap.keys(),
    ...Object.keys(extProfiles),
    ...communityMap.keys(),
    ...Object.keys(controlsMap),
  ]);

  const users: UnifiedUserDbRecord[] = [];

  for (const uid of allUids) {
    const cleanUid = String(uid || "").trim();
    if (!cleanUid) continue;

    const acc = accountMap.get(cleanUid);
    const ext = extProfiles[cleanUid];
    const comm = communityMap.get(cleanUid);
    const ctrl = controlsMap[cleanUid] || defaultMemberControl(cleanUid);
    const topUpStats = topUpsByUid.get(cleanUid) || {
      total: 0,
      approved: 0,
      pending: 0,
    };

    const sources: string[] = [];
    if (acc) sources.push("accounts.json");
    if (ext) sources.push("extended_profiles.json");
    if (controlsMap[cleanUid]) sources.push("admin_controls.json");
    if (comm) sources.push("community.json");
    if (topUpStats.total > 0) sources.push("topup_requests.json");

    const prog = acc?.progress;
    const lvlSummary = prog
      ? computeUserLevelSummary(prog as unknown as Partial<LearningProgress>)
      : null;

    const userLevel = Math.max(lvlSummary?.level || 1, comm?.userLevel || 1);
    const totalXp = Math.max(lvlSummary?.totalXp || 0, comm?.totalXp || 0);
    const studyMinutes = Math.max(
      lvlSummary?.studyMinutes || 0,
      comm?.studyMinutes || 0
    );
    const exercisesCount = Math.max(
      lvlSummary?.exercisesCount || 0,
      comm?.exercisesCount || 0
    );
    const examsCount = Math.max(
      lvlSummary?.examsCount || 0,
      comm?.examsCount || 0
    );

    const authSource: UnifiedUserDbRecord["authSource"] = acc
      ? acc.isGoogleLinked
        ? "google"
        : acc.isQuickGuest
          ? "guest"
          : "password"
      : "community";

    const resolvedEmail = acc?.email || ext?.contactEmail || "";
    const resolvedPhone = acc?.phone || ext?.phone || "";
    const displayName = resolveClearStudentName({
      uid: cleanUid,
      displayName: acc?.displayName || comm?.displayName || "",
      email: resolvedEmail,
      phone: resolvedPhone,
      isQuickGuest: acc?.isQuickGuest,
      authSource,
    });

    const createdAt =
      acc?.createdAt || comm?.updatedAt || ext?.updatedAt || ctrl.updatedAt || "";
    const lastActiveAt =
      comm?.lastActiveAt ||
      comm?.updatedAt ||
      acc?.updatedAt ||
      ext?.updatedAt ||
      ctrl.updatedAt ||
      "";
    const updatedAt =
      [acc?.updatedAt || "", ext?.updatedAt || "", comm?.updatedAt || "", ctrl.updatedAt || ""]
        .filter(Boolean)
        .sort()
        .pop() || "";

    users.push({
      uid: cleanUid,
      displayName,
      email: resolvedEmail,
      phone: resolvedPhone,
      birthDate: acc?.birthDate || ext?.birthDate || "",
      address: acc?.address || ext?.address || "",
      photoURL: acc?.photoURL || comm?.photoURL || "",
      preferredLevel: Math.max(
        1,
        Math.min(9, acc?.preferredLevel || comm?.preferredLevel || 1)
      ),
      authSource,
      hasLocalPassword: Boolean(acc?.hasLocalPassword),
      isGoogleLinked: Boolean(acc?.isGoogleLinked),
      isQuickGuest: Boolean(acc?.isQuickGuest),
      passwordUpdatedAt: acc?.passwordUpdatedAt || "",
      role: ctrl.role,
      vipTier: ctrl.vipTier,
      vipExpiresAt: ctrl.vipExpiresAt || "",
      trialStartedAt: ctrl.trialStartedAt || "",
      trialExpiresAt: ctrl.trialExpiresAt || "",
      balanceVnd: Math.max(0, Math.floor(Number(ctrl.balanceVnd || 0))),
      totalDepositedVnd: Math.max(
        0,
        Math.floor(Number(depositedByUser[cleanUid] || ctrl.totalDepositedVnd || 0))
      ),
      topUpsCount: topUpStats.total,
      approvedTopUpsCount: topUpStats.approved,
      pendingTopUpsCount: topUpStats.pending,
      isSuspended: Boolean(ctrl.isSuspended),
      canUseAi: ctrl.canUseAi !== false,
      canChatTeachers: ctrl.canChatTeachers !== false,
      adminNote: ctrl.adminNote || "",
      userLevel,
      levelTitle: getLevelTitle(userLevel),
      totalXp,
      studyMinutes,
      exercisesCount,
      examsCount,
      masteredWordsCount: Array.isArray(prog?.masteredWordIds)
        ? prog.masteredWordIds.length
        : 0,
      writtenCharsCount: Array.isArray(prog?.writtenChars)
        ? prog.writtenChars.length
        : 0,
      spokenCount: Array.isArray(prog?.spokenItemIds)
        ? prog.spokenItemIds.length
        : 0,
      listenedCount: Array.isArray(prog?.listenedTrackIds)
        ? prog.listenedTrackIds.length
        : 0,
      dialoguesCount: Array.isArray(prog?.dialogueCompletedIds)
        ? prog.dialogueCompletedIds.length
        : 0,
      customWordsCount: acc?.customWordsCount || 0,
      drillCorrect: Math.max(0, Number(prog?.drillCorrect || 0)),
      drillTotal: Math.max(0, Number(prog?.drillTotal || 0)),
      isOnline: Boolean(comm?.computedOnline),
      createdAt,
      updatedAt,
      lastActiveAt,
      sources,
    });
  }

  users.sort((a, b) => {
    if (b.lastActiveAt !== a.lastActiveAt) {
      return (b.lastActiveAt || "").localeCompare(a.lastActiveAt || "");
    }
    return (a.displayName || "").localeCompare(b.displayName || "", "vi");
  });

  return {
    filePath: USERS_DB_RELATIVE_PATH,
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    totalUsers: users.length,
    storageFiles: USERS_DB_STORAGE_FILES,
    users,
  };
}

export function syncUsersDatabaseSnapshot(): UsersDatabaseSnapshotResponse {
  const snapshot = buildUsersDatabaseSnapshot();
  writeSnapshotAtomic(snapshot);
  return snapshot;
}

export function safeSyncUsersDatabaseSnapshot(): void {
  try {
    syncUsersDatabaseSnapshot();
  } catch (err) {
    console.warn("Users database snapshot sync warning:", err);
  }
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formula injection when opened in Excel / Google Sheets
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function serializeUsersDbToCsv(users: UnifiedUserDbRecord[]): string {
  const headers: Array<[string, (u: UnifiedUserDbRecord) => unknown]> = [
    ["UID", (u) => u.uid],
    ["Họ tên", (u) => u.displayName],
    ["Email", (u) => u.email],
    ["Số điện thoại", (u) => u.phone],
    ["Ngày sinh", (u) => u.birthDate],
    ["Địa chỉ", (u) => u.address],
    ["HSK mục tiêu", (u) => u.preferredLevel],
    ["Nguồn đăng nhập", (u) => u.authSource],
    ["Có mật khẩu nội bộ", (u) => (u.hasLocalPassword ? "Có" : "Không")],
    ["Vai trò", (u) => u.role],
    ["Gói VIP", (u) => u.vipTier],
    ["Hết hạn VIP", (u) => u.vipExpiresAt],
    ["Hết hạn dùng thử", (u) => u.trialExpiresAt],
    ["Số dư (VNĐ)", (u) => u.balanceVnd],
    ["Tổng đã nạp (VNĐ)", (u) => u.totalDepositedVnd],
    ["Số lần nạp", (u) => u.topUpsCount],
    ["Tạm khóa", (u) => (u.isSuspended ? "Có" : "Không")],
    ["Quyền AI", (u) => (u.canUseAi ? "Bật" : "Tắt")],
    ["Quyền Giáo viên AI", (u) => (u.canChatTeachers ? "Bật" : "Tắt")],
    ["Cấp độ", (u) => u.userLevel],
    ["XP", (u) => u.totalXp],
    ["Phút học", (u) => u.studyMinutes],
    ["Bài tập", (u) => u.exercisesCount],
    ["Đề thi", (u) => u.examsCount],
    ["Từ đã thuộc", (u) => u.masteredWordsCount],
    ["Chữ đã viết", (u) => u.writtenCharsCount],
    ["Ghi chú quản trị", (u) => u.adminNote],
    ["Ngày tạo", (u) => u.createdAt],
    ["Hoạt động cuối", (u) => u.lastActiveAt],
  ];

  const headerLine = headers.map(([label]) => escapeCsvCell(label)).join(",");
  const rows = users.map((u) =>
    headers.map(([, getter]) => escapeCsvCell(getter(u))).join(",")
  );
  // Add UTF-8 BOM for clean Vietnamese display in Excel
  return `\uFEFF${[headerLine, ...rows].join("\r\n")}`;
}

export interface ValidatedUserImportItem {
  uid: string;
  displayName?: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  preferredLevel?: number;
  role?: MemberRole;
  vipTier?: VipTier;
  vipExpiresAt?: string;
  trialExpiresAt?: string;
  balanceVnd?: number;
  isSuspended?: boolean;
  canUseAi?: boolean;
  canChatTeachers?: boolean;
  adminNote?: string;
}

export function parseAndValidateUsersDbImport(
  payload: unknown
): { items: ValidatedUserImportItem[] } | { error: string; status: number } {
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as { users?: unknown }).users)
      ? (payload as { users: unknown[] }).users
      : null;

  if (!rawList) {
    return {
      error: "Tệp JSON nhập vào không đúng định dạng (cần mảng `users`).",
      status: 400,
    };
  }
  if (rawList.length === 0) {
    return { error: "Danh sách user cần nhập đang trống.", status: 400 };
  }
  if (rawList.length > MAX_IMPORT_RECORDS) {
    return {
      error: `Chỉ hỗ trợ nhập tối đa ${MAX_IMPORT_RECORDS} bản ghi mỗi lần.`,
      status: 400,
    };
  }

  const items: ValidatedUserImportItem[] = [];
  const seenUids = new Set<string>();

  for (let i = 0; i < rawList.length; i += 1) {
    const raw = rawList[i];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { error: `Bản ghi thứ ${i + 1} không hợp lệ.`, status: 400 };
    }
    const obj = raw as Record<string, unknown>;
    const uid = String(obj.uid || "").trim();
    if (!/^[A-Za-z0-9_:-]{1,128}$/.test(uid)) {
      return { error: `Bản ghi thứ ${i + 1} có UID không hợp lệ.`, status: 400 };
    }
    if (seenUids.has(uid)) continue;
    seenUids.add(uid);

    const item: ValidatedUserImportItem = { uid };

    if (typeof obj.displayName === "string") {
      item.displayName = obj.displayName.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    }
    if (typeof obj.email === "string") {
      const email = obj.email.trim().toLowerCase().slice(0, 254);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { error: `Email ở bản ghi "${uid}" không hợp lệ.`, status: 400 };
      }
      item.email = email;
    }
    if (typeof obj.phone === "string") {
      item.phone = obj.phone.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 40);
    }
    if (typeof obj.birthDate === "string") {
      item.birthDate = obj.birthDate.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 32);
    }
    if (typeof obj.address === "string") {
      item.address = obj.address.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 240);
    }
    if (typeof obj.photoURL === "string") {
      const photo = obj.photoURL.trim().slice(0, 500);
      if (!photo || photo.startsWith("https://") || photo.startsWith("http://") || photo.startsWith("/")) {
        item.photoURL = photo;
      }
    }
    if (obj.preferredLevel !== undefined) {
      const lvl = Number(obj.preferredLevel);
      if (Number.isFinite(lvl) && lvl >= 1 && lvl <= 9) {
        item.preferredLevel = Math.floor(lvl);
      }
    }
    if (obj.role !== undefined) {
      const roleVal = String(obj.role) as MemberRole;
      if (!ALLOWED_MEMBER_ROLES.has(roleVal)) {
        return { error: `Vai trò ở bản ghi "${uid}" không hợp lệ.`, status: 400 };
      }
      item.role = roleVal;
    }
    if (obj.vipTier !== undefined) {
      const vipVal = String(obj.vipTier) as VipTier;
      if (!ALLOWED_VIP_TIERS.has(vipVal)) {
        return { error: `Gói VIP ở bản ghi "${uid}" không hợp lệ.`, status: 400 };
      }
      item.vipTier = vipVal;
    }
    if (typeof obj.vipExpiresAt === "string") {
      item.vipExpiresAt = obj.vipExpiresAt.trim().slice(0, 64);
    }
    if (typeof obj.trialExpiresAt === "string") {
      item.trialExpiresAt = obj.trialExpiresAt.trim().slice(0, 64);
    }
    if (obj.balanceVnd !== undefined) {
      const bal = Number(obj.balanceVnd);
      if (!Number.isFinite(bal) || bal < 0 || bal > MAX_BALANCE_VND) {
        return { error: `Số dư VNĐ ở bản ghi "${uid}" không hợp lệ.`, status: 400 };
      }
      item.balanceVnd = Math.floor(bal);
    }
    if (typeof obj.isSuspended === "boolean") item.isSuspended = obj.isSuspended;
    if (typeof obj.canUseAi === "boolean") item.canUseAi = obj.canUseAi;
    if (typeof obj.canChatTeachers === "boolean") item.canChatTeachers = obj.canChatTeachers;
    if (typeof obj.adminNote === "string") {
      item.adminNote = obj.adminNote.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, 500);
    }

    items.push(item);
  }

  return { items };
}
