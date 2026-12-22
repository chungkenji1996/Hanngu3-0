import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type {
  AdminAuditLogEntry,
  AdminMemberControl,
  BankTransferConfig,
  MemberRole,
  SupportChatMessage,
  SupportChatThread,
  TopUpRequest,
  VipTier,
} from "../src/types/hsk.ts";
import {
  ALLOWED_VIP_DURATIONS,
  TRIAL_DURATION_DAYS,
  TRIAL_LIMITS,
  VIP_PLAN_BY_ID,
  computeVipPlanPrice,
  formatDurationLabel,
  getDefaultDurationForPlan,
  getVipAccessRank,
  isValidDurationForPlan,
  normalizeDurationDays,
} from "../src/utils/vipPlans.ts";
import {
  DEFAULT_OWNER_BANK_CONFIG,
  generateMemberTransferCode,
  isValidMemberTransferCode,
  resolveBankBin,
  sanitizeTransferText,
} from "../src/utils/vietQr.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", ".data");
const CONTROLS_PATH = path.resolve(DATA_DIR, "admin_controls.json");
const AUDIT_PATH = path.resolve(DATA_DIR, "admin_audit.json");
const TOPUPS_PATH = path.resolve(DATA_DIR, "topup_requests.json");
const BANK_CONFIG_PATH = path.resolve(DATA_DIR, "bank_config.json");
const SUPPORT_CHATS_PATH = path.resolve(DATA_DIR, "support_chats.json");

export const OWNER_ADMIN_EMAIL = "phamvanchung811996@gmail.com";

export const ALLOWED_MEMBER_ROLES: ReadonlySet<MemberRole> = new Set([
  "student",
  "vip",
  "moderator",
  "admin",
]);

export const ALLOWED_VIP_TIERS: ReadonlySet<VipTier> = new Set([
  "free",
  "vip1",
  "vip2",
  "vip3",
  "vip_month",
  "vip_year",
  "vip_lifetime",
]);

const MAX_BALANCE_VND = 1_000_000_000;
const MAX_ADMIN_NOTE_LEN = 500;
const MAX_AUDIT_LOGS = 500;
const MAX_TOPUPS = 500;
const MAX_MESSAGES_PER_THREAD = 120;

interface StoredSupportThread extends SupportChatThread {
  messages: SupportChatMessage[];
}

let controlsCache: Record<string, AdminMemberControl> | null = null;
let auditCache: AdminAuditLogEntry[] | null = null;
let topUpsCache: TopUpRequest[] | null = null;
let bankConfigCache: BankTransferConfig | null = null;
let supportChatsCache: Record<string, StoredSupportThread> | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadControlsMap(): Record<string, AdminMemberControl> {
  if (controlsCache) return controlsCache;
  ensureDataDir();
  try {
    if (fs.existsSync(CONTROLS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONTROLS_PATH, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        controlsCache = parsed as Record<string, AdminMemberControl>;
        return controlsCache;
      }
    }
  } catch {
    // ignore corrupt cache and start clean
  }
  controlsCache = {};
  return controlsCache;
}

function saveControlsMap(map: Record<string, AdminMemberControl>): void {
  ensureDataDir();
  controlsCache = map;
  fs.writeFileSync(CONTROLS_PATH, JSON.stringify(map, null, 2), {
    encoding: "utf-8",
    mode: 0o600,
  });
}

function loadAuditLogs(): AdminAuditLogEntry[] {
  if (auditCache) return auditCache;
  ensureDataDir();
  try {
    if (fs.existsSync(AUDIT_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(AUDIT_PATH, "utf-8"));
      if (Array.isArray(parsed)) {
        auditCache = parsed as AdminAuditLogEntry[];
        return auditCache;
      }
    }
  } catch {
    // ignore
  }
  auditCache = [];
  return auditCache;
}

function saveAuditLogs(logs: AdminAuditLogEntry[]): void {
  ensureDataDir();
  const bounded = logs.slice(0, MAX_AUDIT_LOGS);
  auditCache = bounded;
  fs.writeFileSync(AUDIT_PATH, JSON.stringify(bounded, null, 2), {
    encoding: "utf-8",
    mode: 0o600,
  });
}

export function isOwnerAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!emailVerified || typeof email !== "string") return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export function defaultMemberControl(uid: string): AdminMemberControl {
  return {
    uid,
    role: "student",
    vipTier: "free",
    balanceVnd: 0,
    isSuspended: false,
    canUseAi: true,
    canChatTeachers: true,
    updatedAt: "",
    updatedBy: "",
  };
}

export function getAdminControlsMap(): Record<string, AdminMemberControl> {
  return { ...loadControlsMap() };
}

export function getMemberControl(uid: string): AdminMemberControl {
  const map = loadControlsMap();
  const found = map[uid];
  if (!found) return defaultMemberControl(uid);
  return {
    ...defaultMemberControl(uid),
    ...found,
    uid,
  };
}

/**
 * Ensures a student receives a one-time 3-day limited free trial starting from account registration
 * (or first server check). Existing un-upgraded trials longer than 3 days are clamped to 3 days.
 */
export function ensureMemberTrial(uid: string, accountCreatedAtIso?: string): AdminMemberControl {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid || cleanUid.length > 128) return defaultMemberControl(cleanUid);

  const map = loadControlsMap();
  const existing = map[cleanUid];
  const trialMaxWindowMs = TRIAL_DURATION_DAYS * 86_400_000;
  if (existing?.trialStartedAt && existing?.trialExpiresAt) {
    const startedMs = Date.parse(existing.trialStartedAt);
    const currentExpMs = Date.parse(existing.trialExpiresAt);
    if (Number.isFinite(startedMs) && Number.isFinite(currentExpMs)) {
      const cappedExpMs = Math.min(currentExpMs, startedMs + trialMaxWindowMs);
      if (cappedExpMs !== currentExpMs) {
        const clamped: AdminMemberControl = {
          ...defaultMemberControl(cleanUid),
          ...existing,
          uid: cleanUid,
          trialExpiresAt: new Date(cappedExpMs).toISOString(),
          updatedAt: new Date().toISOString(),
        };
        map[cleanUid] = clamped;
        saveControlsMap(map);
        return clamped;
      }
    }
    return {
      ...defaultMemberControl(cleanUid),
      ...existing,
      uid: cleanUid,
    };
  }

  const parsedCreated = accountCreatedAtIso ? Date.parse(accountCreatedAtIso) : NaN;
  const nowMs = Date.now();
  const startMs =
    Number.isFinite(parsedCreated) && parsedCreated > 0 && parsedCreated <= nowMs
      ? parsedCreated
      : nowMs;
  const trialStartedAt = new Date(startMs).toISOString();
  const trialExpiresAt = new Date(startMs + trialMaxWindowMs).toISOString();

  const merged: AdminMemberControl = {
    ...defaultMemberControl(cleanUid),
    ...(existing || {}),
    uid: cleanUid,
    trialStartedAt,
    trialExpiresAt,
    updatedAt: existing?.updatedAt || new Date().toISOString(),
    updatedBy: existing?.updatedBy || "system:trial_init",
  };
  map[cleanUid] = merged;
  saveControlsMap(map);
  return merged;
}

export function getTodayUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Enforces server-side access for 1-1 AI teachers.
 * Only paid VIP 3 and Owner Admin can enter AI teacher conversations (locked during 3-day limited trial).
 */
export function consumeTeacherTrialTurn(
  uid: string,
  accountCreatedAtIso?: string,
  isOwnerAdmin = false
): { allowed: true; used: number; limit: number | null } | { allowed: false; error: string; status: number } {
  if (isOwnerAdmin) return { allowed: true, used: 0, limit: null };

  const ctrl = ensureMemberTrial(uid, accountCreatedAtIso);
  const rank = getVipAccessRank(ctrl.vipTier, ctrl.vipExpiresAt, false);
  if (rank >= 3) return { allowed: true, used: 0, limit: null };

  return {
    allowed: false,
    error: `Phòng học 1-1 với Giáo viên không mở trong gói dùng thử ${TRIAL_DURATION_DAYS} ngày (chỉ mở ~${TRIAL_LIMITS.percentCap}% mục cơ bản HSK 1–2). Vui lòng nâng cấp Gói VIP 3 (199.000₫ / 1 tháng · ~6.633₫/ngày) để sử dụng toàn quyền.`,
    status: 403,
  };
}

function sanitizeIsoDateOptional(raw: unknown): string | undefined | null {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return "";
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Support YYYY-MM-DD or full ISO string
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? Date.parse(`${trimmed}T23:59:59.999Z`)
    : Date.parse(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return new Date(parsed).toISOString();
}

function sanitizeAdminNote(raw: unknown): string | undefined | null {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return "";
  if (typeof raw !== "string") return null;
  return raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, MAX_ADMIN_NOTE_LEN);
}

export function appendAuditLog(params: {
  targetUid: string;
  targetName: string;
  action: AdminAuditLogEntry["action"];
  summaryVi: string;
  actorEmail: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}): AdminAuditLogEntry {
  const entry: AdminAuditLogEntry = {
    id: `aud_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    targetUid: String(params.targetUid || "").slice(0, 128),
    targetName: String(params.targetName || "Học viên").trim().slice(0, 120) || "Học viên",
    action: params.action,
    summaryVi: String(params.summaryVi || "").trim().slice(0, 320),
    actorEmail: String(params.actorEmail || OWNER_ADMIN_EMAIL).trim().toLowerCase().slice(0, 254),
    ...(params.before ? { before: params.before } : {}),
    ...(params.after ? { after: params.after } : {}),
    createdAt: new Date().toISOString(),
  };

  const logs = loadAuditLogs();
  logs.unshift(entry);
  saveAuditLogs(logs);
  return entry;
}

export function getAuditLogs(limit = 150): AdminAuditLogEntry[] {
  const safeLimit = Math.max(1, Math.min(MAX_AUDIT_LOGS, Math.floor(limit || 150)));
  return loadAuditLogs().slice(0, safeLimit);
}

export function getAuditLogsForMember(uid: string, limit = 80): AdminAuditLogEntry[] {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return [];
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit || 80)));
  return loadAuditLogs()
    .filter((entry) => entry.targetUid === cleanUid)
    .slice(0, safeLimit);
}

export function formatVndServer(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

export function updateMemberControl(
  uid: string,
  patch: {
    role?: unknown;
    vipTier?: unknown;
    vipExpiresAt?: unknown;
    trialExpiresAt?: unknown;
    balanceVnd?: unknown;
    balanceDelta?: unknown;
    isSuspended?: unknown;
    canUseAi?: unknown;
    canChatTeachers?: unknown;
    adminNote?: unknown;
  },
  actorEmail: string,
  targetName: string
):
  | { control: AdminMemberControl; auditLog: AdminAuditLogEntry | null; changedFields: string[] }
  | { error: string; status: number } {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid || cleanUid.length > 128) {
    return { error: "Mã định danh học viên không hợp lệ.", status: 400 };
  }

  const map = loadControlsMap();
  const prev = getMemberControl(cleanUid);
  const next: AdminMemberControl = { ...prev, uid: cleanUid };
  const changedFields: string[] = [];
  const summaryParts: string[] = [];
  const beforeSnap: Record<string, unknown> = {};
  const afterSnap: Record<string, unknown> = {};

  if (patch.role !== undefined) {
    const roleVal = String(patch.role) as MemberRole;
    if (!ALLOWED_MEMBER_ROLES.has(roleVal)) {
      return { error: "Quyền hạn (vai trò) không hợp lệ.", status: 400 };
    }
    if (roleVal !== prev.role) {
      beforeSnap.role = prev.role;
      afterSnap.role = roleVal;
      next.role = roleVal;
      changedFields.push("role");
      summaryParts.push(`Quyền: ${prev.role} → ${roleVal}`);
    }
  }

  if (patch.vipTier !== undefined) {
    const vipVal = String(patch.vipTier) as VipTier;
    if (!ALLOWED_VIP_TIERS.has(vipVal)) {
      return { error: "Gói VIP không hợp lệ.", status: 400 };
    }
    if (vipVal !== prev.vipTier) {
      beforeSnap.vipTier = prev.vipTier;
      afterSnap.vipTier = vipVal;
      next.vipTier = vipVal;
      changedFields.push("vipTier");
      summaryParts.push(`VIP: ${prev.vipTier} → ${vipVal}`);
      if (vipVal === "free" && patch.vipExpiresAt === undefined) {
        delete next.vipExpiresAt;
      }
    }
  }

  if (patch.vipExpiresAt !== undefined) {
    const isoVal = sanitizeIsoDateOptional(patch.vipExpiresAt);
    if (isoVal === null) {
      return { error: "Ngày hết hạn VIP không hợp lệ.", status: 400 };
    }
    const prevExp = prev.vipExpiresAt || "";
    if (isoVal !== prevExp) {
      beforeSnap.vipExpiresAt = prevExp || null;
      afterSnap.vipExpiresAt = isoVal || null;
      if (isoVal) {
        next.vipExpiresAt = isoVal;
      } else {
        delete next.vipExpiresAt;
      }
      changedFields.push("vipExpiresAt");
      summaryParts.push(
        isoVal ? `Hạn VIP: ${isoVal.slice(0, 10)}` : "Gỡ hạn VIP"
      );
    }
  }

  if (patch.trialExpiresAt !== undefined) {
    const isoTrial = sanitizeIsoDateOptional(patch.trialExpiresAt);
    if (isoTrial === null) {
      return { error: "Ngày hết hạn dùng thử không hợp lệ.", status: 400 };
    }
    const prevTrial = prev.trialExpiresAt || "";
    if (isoTrial !== prevTrial) {
      beforeSnap.trialExpiresAt = prevTrial || null;
      afterSnap.trialExpiresAt = isoTrial || null;
      if (isoTrial) {
        next.trialExpiresAt = isoTrial;
        if (!next.trialStartedAt) {
          next.trialStartedAt = new Date().toISOString();
        }
      } else {
        delete next.trialExpiresAt;
      }
      changedFields.push("trialExpiresAt");
      summaryParts.push(
        isoTrial ? `Hạn dùng thử: ${isoTrial.slice(0, 10)}` : "Gỡ hạn dùng thử"
      );
    }
  }

  if (patch.balanceDelta !== undefined && patch.balanceDelta !== null && patch.balanceDelta !== 0) {
    const delta = Number(patch.balanceDelta);
    if (!Number.isFinite(delta) || !Number.isInteger(delta) || Math.abs(delta) > MAX_BALANCE_VND) {
      return { error: "Số tiền điều chỉnh không hợp lệ.", status: 400 };
    }
    const computed = prev.balanceVnd + delta;
    if (computed < 0 || computed > MAX_BALANCE_VND) {
      return { error: "Số dư sau khi điều chỉnh phải từ 0₫ đến 1.000.000.000₫.", status: 400 };
    }
    beforeSnap.balanceVnd = prev.balanceVnd;
    afterSnap.balanceVnd = computed;
    next.balanceVnd = computed;
    changedFields.push("balanceVnd");
    summaryParts.push(
      `Số dư: ${formatVndServer(prev.balanceVnd)} → ${formatVndServer(computed)} (${delta > 0 ? "+" : ""}${formatVndServer(delta)})`
    );
  } else if (patch.balanceVnd !== undefined) {
    const bal = Number(patch.balanceVnd);
    if (!Number.isFinite(bal) || !Number.isInteger(bal) || bal < 0 || bal > MAX_BALANCE_VND) {
      return { error: "Số dư VNĐ phải là số nguyên từ 0 đến 1.000.000.000.", status: 400 };
    }
    if (bal !== prev.balanceVnd) {
      beforeSnap.balanceVnd = prev.balanceVnd;
      afterSnap.balanceVnd = bal;
      next.balanceVnd = bal;
      changedFields.push("balanceVnd");
      summaryParts.push(
        `Số dư: ${formatVndServer(prev.balanceVnd)} → ${formatVndServer(bal)}`
      );
    }
  }

  if (patch.isSuspended !== undefined) {
    if (typeof patch.isSuspended !== "boolean") {
      return { error: "Trạng thái khóa tài khoản không hợp lệ.", status: 400 };
    }
    if (patch.isSuspended !== prev.isSuspended) {
      beforeSnap.isSuspended = prev.isSuspended;
      afterSnap.isSuspended = patch.isSuspended;
      next.isSuspended = patch.isSuspended;
      changedFields.push("isSuspended");
      summaryParts.push(patch.isSuspended ? "Tạm khóa tài khoản" : "Mở khóa tài khoản");
    }
  }

  if (patch.canUseAi !== undefined) {
    if (typeof patch.canUseAi !== "boolean") {
      return { error: "Quyền sử dụng AI không hợp lệ.", status: 400 };
    }
    if (patch.canUseAi !== prev.canUseAi) {
      beforeSnap.canUseAi = prev.canUseAi;
      afterSnap.canUseAi = patch.canUseAi;
      next.canUseAi = patch.canUseAi;
      changedFields.push("canUseAi");
      summaryParts.push(patch.canUseAi ? "Bật quyền AI" : "Tắt quyền AI");
    }
  }

  if (patch.canChatTeachers !== undefined) {
    if (typeof patch.canChatTeachers !== "boolean") {
      return { error: "Quyền trò chuyện giáo viên AI không hợp lệ.", status: 400 };
    }
    if (patch.canChatTeachers !== prev.canChatTeachers) {
      beforeSnap.canChatTeachers = prev.canChatTeachers;
      afterSnap.canChatTeachers = patch.canChatTeachers;
      next.canChatTeachers = patch.canChatTeachers;
      changedFields.push("canChatTeachers");
      summaryParts.push(
        patch.canChatTeachers ? "Bật quyền Giáo viên AI" : "Tắt quyền Giáo viên AI"
      );
    }
  }

  if (patch.adminNote !== undefined) {
    const cleanNote = sanitizeAdminNote(patch.adminNote);
    if (cleanNote === null) {
      return { error: "Ghi chú quản trị không hợp lệ.", status: 400 };
    }
    const prevNote = prev.adminNote || "";
    if (cleanNote !== prevNote) {
      beforeSnap.adminNote = prevNote;
      afterSnap.adminNote = cleanNote;
      if (cleanNote) {
        next.adminNote = cleanNote;
      } else {
        delete next.adminNote;
      }
      changedFields.push("adminNote");
      summaryParts.push(cleanNote ? "Cập nhật ghi chú quản trị" : "Xóa ghi chú quản trị");
    }
  }

  if (changedFields.length === 0) {
    return { control: next, auditLog: null, changedFields: [] };
  }

  next.updatedAt = new Date().toISOString();
  next.updatedBy = actorEmail.trim().toLowerCase();
  map[cleanUid] = next;
  saveControlsMap(map);

  const action: AdminAuditLogEntry["action"] =
    changedFields.length === 1 && changedFields[0] === "balanceVnd"
      ? "adjust_balance"
      : "update_controls";

  const auditLog = appendAuditLog({
    targetUid: cleanUid,
    targetName,
    action,
    summaryVi: summaryParts.join(" · "),
    actorEmail,
    before: beforeSnap,
    after: afterSnap,
  });

  return { control: next, auditLog, changedFields };
}

export function deleteMemberControl(uid: string): boolean {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return false;
  const map = loadControlsMap();
  if (!map[cleanUid]) return false;
  delete map[cleanUid];
  saveControlsMap(map);
  return true;
}

// ==================== BANK TRANSFER CONFIG ====================
const DEFAULT_BANK_CONFIG: BankTransferConfig = {
  bankName: DEFAULT_OWNER_BANK_CONFIG.bankName,
  bankBin: DEFAULT_OWNER_BANK_CONFIG.bankBin,
  accountNumber: DEFAULT_OWNER_BANK_CONFIG.accountNumber,
  accountHolder: DEFAULT_OWNER_BANK_CONFIG.accountHolder,
  branch: DEFAULT_OWNER_BANK_CONFIG.branch,
  transferNotePrefix: DEFAULT_OWNER_BANK_CONFIG.transferNotePrefix,
  supportNote: DEFAULT_OWNER_BANK_CONFIG.supportNote,
};

export function getBankConfig(): BankTransferConfig {
  if (bankConfigCache) return bankConfigCache;
  ensureDataDir();
  try {
    if (fs.existsSync(BANK_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(BANK_CONFIG_PATH, "utf-8"));
      if (parsed && typeof parsed === "object") {
        const acct = String(parsed.accountNumber || "").trim();
        const bank = String(parsed.bankName || "").trim();
        if (!acct || acct === "—" || bank === "Chưa cấu hình ngân hàng") {
          bankConfigCache = { ...DEFAULT_BANK_CONFIG };
          return bankConfigCache;
        }
        const loaded: BankTransferConfig = {
          ...DEFAULT_BANK_CONFIG,
          ...parsed,
          bankBin: resolveBankBin(bank, parsed.bankBin) || DEFAULT_BANK_CONFIG.bankBin,
        };
        bankConfigCache = loaded;
        return loaded;
      }
    }
  } catch {
    // fallback default
  }
  bankConfigCache = { ...DEFAULT_BANK_CONFIG };
  return bankConfigCache;
}

export function updateBankConfig(
  patch: Partial<BankTransferConfig>
): { bankConfig: BankTransferConfig } | { error: string; status: number } {
  const prev = getBankConfig();
  const sanitize = (v: unknown, max: number) =>
    typeof v === "string"
      ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
      : undefined;

  const nextBankName = sanitize(patch.bankName, 80) ?? prev.bankName;
  const nextAccountNumber = sanitize(patch.accountNumber, 40) ?? prev.accountNumber;
  const nextAccountHolder = sanitize(patch.accountHolder, 120) ?? prev.accountHolder;
  const nextBranch =
    patch.branch !== undefined ? sanitize(patch.branch, 120) ?? "" : prev.branch || "";
  const bankChanged = nextBankName.toLowerCase() !== prev.bankName.toLowerCase();
  const explicitBin = sanitize(patch.bankBin, 12);
  const nextBankBin =
    resolveBankBin(nextBankName, explicitBin !== undefined ? explicitBin : bankChanged ? undefined : prev.bankBin) ||
    "";
  const rawPrefix = sanitize(patch.transferNotePrefix, 20);
  const nextPrefix = (rawPrefix !== undefined ? rawPrefix : prev.transferNotePrefix)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
  const nextSupportNote =
    patch.supportNote !== undefined
      ? sanitize(patch.supportNote, 320) ?? ""
      : prev.supportNote;

  if (!nextBankName || nextBankName.length < 2) {
    return { error: "Vui lòng nhập tên ngân hàng nhận tiền (tối thiểu 2 ký tự).", status: 400 };
  }
  if (!nextAccountNumber || nextAccountNumber === "—" || nextAccountNumber.length < 4) {
    return { error: "Vui lòng nhập số tài khoản hợp lệ (tối thiểu 4 ký tự).", status: 400 };
  }
  if (!nextAccountHolder || nextAccountHolder.length < 2) {
    return { error: "Vui lòng nhập tên chủ tài khoản nhận tiền.", status: 400 };
  }

  const next: BankTransferConfig = {
    bankName: nextBankName,
    ...(nextBankBin ? { bankBin: nextBankBin } : {}),
    accountNumber: nextAccountNumber,
    accountHolder: nextAccountHolder,
    ...(nextBranch ? { branch: nextBranch } : {}),
    transferNotePrefix: nextPrefix || "HSK",
    supportNote: nextSupportNote,
    updatedAt: new Date().toISOString(),
  };

  try {
    ensureDataDir();
    fs.writeFileSync(BANK_CONFIG_PATH, JSON.stringify(next, null, 2), {
      encoding: "utf-8",
      mode: 0o600,
    });
    bankConfigCache = next;
    return { bankConfig: next };
  } catch (err) {
    console.error("[adminStore] Failed to write bank_config.json:", err);
    return {
      error: "Máy chủ chưa ghi được cấu hình tài khoản ngân hàng. Vui lòng thử lại sau.",
      status: 500,
    };
  }
}

// ==================== TOP-UP REQUESTS ====================
function loadTopUps(): TopUpRequest[] {
  if (topUpsCache) return topUpsCache;
  ensureDataDir();
  try {
    if (fs.existsSync(TOPUPS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TOPUPS_PATH, "utf-8"));
      if (Array.isArray(parsed)) {
        topUpsCache = parsed as TopUpRequest[];
        return topUpsCache;
      }
    }
  } catch {
    // ignore
  }
  topUpsCache = [];
  return topUpsCache;
}

function saveTopUps(list: TopUpRequest[]): void {
  ensureDataDir();
  const bounded = list.slice(0, MAX_TOPUPS);
  topUpsCache = bounded;
  fs.writeFileSync(TOPUPS_PATH, JSON.stringify(bounded, null, 2), {
    encoding: "utf-8",
    mode: 0o600,
  });
}

export function listTopUpRequests(limit = 300): TopUpRequest[] {
  return loadTopUps().slice(0, Math.max(1, Math.min(MAX_TOPUPS, Math.floor(limit))));
}

export function listTopUpRequestsForUser(uid: string, limit = 50): TopUpRequest[] {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return [];
  return loadTopUps()
    .filter((r) => r.uid === cleanUid)
    .slice(0, limit);
}

export function getTotalDepositedByUserMap(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const req of loadTopUps()) {
    if (req.status === "approved") {
      map[req.uid] = (map[req.uid] || 0) + Math.max(0, Math.floor(req.amountVnd || 0));
    }
  }
  return map;
}

const MAX_BILL_DATA_URL_LEN = 950_000;
const BILL_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_PENDING_TOPUPS_PER_USER = 3;
const TOPUP_SUBMIT_COOLDOWN_MS = 15_000;
const DUPLICATE_BILL_WINDOW_MS = 7 * 86_400_000;

function computeBillHash(dataUrl: string): string {
  const base64Part = dataUrl.includes(",") ? dataUrl.split(",", 2)[1] : dataUrl;
  return crypto.createHash("sha256").update(base64Part).digest("hex");
}

function sanitizeBillImageDataUrl(raw: unknown): { dataUrl?: string; error?: string } {
  if (raw === undefined || raw === null || raw === "") return {};
  if (typeof raw !== "string") {
    return { error: "Định dạng ảnh bill không hợp lệ." };
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_BILL_DATA_URL_LEN) {
    return { error: "Ảnh bill quá lớn. Vui lòng chọn ảnh nhẹ hơn hoặc chụp màn hình rõ hơn." };
  }
  if (!BILL_DATA_URL_REGEX.test(trimmed)) {
    return { error: "Chỉ hỗ trợ ảnh chuyển khoản định dạng JPG, PNG hoặc WebP." };
  }
  return { dataUrl: trimmed };
}

function sanitizeBillFileName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(0, 120);
  return cleaned || undefined;
}

export function createTopUpRequest(params: {
  uid: string;
  displayName: string;
  email: string;
  amountVnd: unknown;
  targetVipTier?: unknown;
  durationDays?: unknown;
  note?: unknown;
  transferCode?: unknown;
  billImageDataUrl?: unknown;
  billFileName?: unknown;
}): { request: TopUpRequest } | { error: string; status: number } {
  const cleanUid = String(params.uid || "").trim();
  if (!cleanUid || cleanUid.length > 128) {
    return { error: "Mã học viên không hợp lệ.", status: 400 };
  }
  const amount = Math.floor(Number(params.amountVnd));
  if (!Number.isFinite(amount) || amount < 10_000 || amount > 100_000_000) {
    return { error: "Số tiền nạp phải từ 10.000₫ đến 100.000.000₫.", status: 400 };
  }

  let targetVipTier: "vip1" | "vip2" | "vip3" | "vip_lifetime" | undefined;
  if (
    params.targetVipTier === "vip1" ||
    params.targetVipTier === "vip2" ||
    params.targetVipTier === "vip3" ||
    params.targetVipTier === "vip_lifetime"
  ) {
    targetVipTier = params.targetVipTier;
  }

  let durationDays: number | undefined;
  if (targetVipTier === "vip_lifetime") {
    durationDays = undefined;
  } else if (params.durationDays !== undefined && params.durationDays !== null && params.durationDays !== "") {
    const d = Math.floor(Number(params.durationDays));
    if (!ALLOWED_VIP_DURATIONS.has(d)) {
      return { error: "Thời hạn gói chỉ hỗ trợ 30, 90, 180, 365 hoặc 730 ngày.", status: 400 };
    }
    if (targetVipTier && !isValidDurationForPlan(targetVipTier, d)) {
      return {
        error:
          targetVipTier === "vip2" || targetVipTier === "vip3"
            ? `Gói ${targetVipTier === "vip3" ? "VIP 3" : "VIP 2"} bắt đầu từ 3 tháng (90 ngày). Vui lòng chọn 90, 180, 365 hoặc 730 ngày.`
            : "Thời hạn không hợp lệ với gói đã chọn.",
        status: 400,
      };
    }
    durationDays = d;
  } else if (targetVipTier) {
    durationDays = getDefaultDurationForPlan(targetVipTier);
  }

  const note =
    typeof params.note === "string"
      ? params.note.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 240)
      : "";

  const billCheck = sanitizeBillImageDataUrl(params.billImageDataUrl);
  if (billCheck.error) {
    return { error: billCheck.error, status: 400 };
  }
  if (!billCheck.dataUrl) {
    return {
      error: "Bắt buộc phải tải ảnh chụp bill chuyển khoản mới có thể gửi đơn nạp tới quản trị viên.",
      status: 400,
    };
  }
  const billHash = computeBillHash(billCheck.dataUrl);
  const billFileName = sanitizeBillFileName(params.billFileName) || "bill.jpg";

  const bank = getBankConfig();
  const list = loadTopUps();
  const nowMs = Date.now();

  // Anti-spam guards: pending cap, short cooldown, and duplicate bill rejection
  const userOrders = list.filter((r) => r.uid === cleanUid);
  const pendingCount = userOrders.filter((r) => r.status === "pending").length;
  if (pendingCount >= MAX_PENDING_TOPUPS_PER_USER) {
    return {
      error: `Bạn đang có ${pendingCount} đơn nạp chờ duyệt. Vui lòng đợi quản trị viên xử lý trước khi gửi thêm đơn mới.`,
      status: 429,
    };
  }

  const latestCreatedMs = userOrders.reduce((max, r) => {
    const t = Date.parse(r.createdAt || "");
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  if (latestCreatedMs > 0 && nowMs - latestCreatedMs < TOPUP_SUBMIT_COOLDOWN_MS) {
    const waitSec = Math.max(1, Math.ceil((TOPUP_SUBMIT_COOLDOWN_MS - (nowMs - latestCreatedMs)) / 1000));
    return {
      error: `Bạn vừa gửi một đơn nạp. Vui lòng đợi ${waitSec} giây trước khi gửi tiếp.`,
      status: 429,
    };
  }

  const duplicateBill = list.find((r) => {
    if (r.status === "rejected") return false;
    const createdMs = Date.parse(r.createdAt || "");
    if (Number.isFinite(createdMs) && nowMs - createdMs > DUPLICATE_BILL_WINDOW_MS) return false;
    const existingHash = r.billHash || (r.billImageDataUrl ? computeBillHash(r.billImageDataUrl) : "");
    return existingHash === billHash;
  });
  if (duplicateBill) {
    return {
      error: "Ảnh bill này đã được gửi cho một đơn nạp khác trước đó. Vui lòng tải ảnh giao dịch mới đúng với lần chuyển khoản này.",
      status: 409,
    };
  }

  const existingCodes = new Set(list.map((r) => String(r.transferCode || "").toUpperCase()));
  const candidateCode = sanitizeTransferText(
    typeof params.transferCode === "string" ? params.transferCode : "",
    25
  );
  let transferCode = "";
  if (isValidMemberTransferCode(candidateCode, cleanUid) && !existingCodes.has(candidateCode)) {
    transferCode = candidateCode;
  } else {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const nextCode = generateMemberTransferCode(cleanUid, bank.transferNotePrefix || "HSK");
      if (!existingCodes.has(nextCode)) {
        transferCode = nextCode;
        break;
      }
    }
    if (!transferCode) {
      transferCode = generateMemberTransferCode(cleanUid, bank.transferNotePrefix || "HSK");
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  const request: TopUpRequest = {
    id: `top_${nowMs}_${crypto.randomBytes(3).toString("hex")}`,
    uid: cleanUid,
    displayName: String(params.displayName || "Học viên").trim().slice(0, 120) || "Học viên",
    email: String(params.email || "").trim().toLowerCase().slice(0, 254),
    amountVnd: amount,
    ...(targetVipTier ? { targetVipTier } : {}),
    ...(durationDays ? { durationDays } : {}),
    transferCode,
    ...(note ? { note } : {}),
    billImageDataUrl: billCheck.dataUrl,
    billFileName,
    billUploadedAt: nowIso,
    billHash,
    status: "pending",
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  list.unshift(request);
  saveTopUps(list);
  return { request };
}

export function attachTopUpBillImage(params: {
  requestId: string;
  callerUid: string;
  billImageDataUrl: unknown;
  billFileName?: unknown;
}): { request: TopUpRequest } | { error: string; status: number } {
  const billCheck = sanitizeBillImageDataUrl(params.billImageDataUrl);
  if (billCheck.error || !billCheck.dataUrl) {
    return { error: billCheck.error || "Vui lòng chọn ảnh bill chuyển khoản.", status: 400 };
  }
  const billHash = computeBillHash(billCheck.dataUrl);
  const list = loadTopUps();
  const idx = list.findIndex((r) => r.id === params.requestId);
  if (idx === -1) {
    return { error: "Không tìm thấy yêu cầu nạp tiền này.", status: 404 };
  }
  const existing = list[idx];
  if (existing.uid !== params.callerUid) {
    return { error: "Bạn chỉ có thể tải ảnh bill cho yêu cầu nạp tiền của chính mình.", status: 403 };
  }
  if (existing.status !== "pending") {
    return { error: "Yêu cầu nạp tiền này đã được xử lý, không thể đổi ảnh bill.", status: 409 };
  }
  const nowMs = Date.now();
  const duplicateBill = list.find((r) => {
    if (r.id === existing.id || r.status === "rejected") return false;
    const createdMs = Date.parse(r.createdAt || "");
    if (Number.isFinite(createdMs) && nowMs - createdMs > DUPLICATE_BILL_WINDOW_MS) return false;
    const existingHash = r.billHash || (r.billImageDataUrl ? computeBillHash(r.billImageDataUrl) : "");
    return existingHash === billHash;
  });
  if (duplicateBill) {
    return {
      error: "Ảnh bill này đã được sử dụng cho một đơn nạp khác.",
      status: 409,
    };
  }
  const nowIso = new Date(nowMs).toISOString();
  const billFileName = sanitizeBillFileName(params.billFileName) || "bill.jpg";
  const updated: TopUpRequest = {
    ...existing,
    billImageDataUrl: billCheck.dataUrl,
    billFileName,
    billUploadedAt: nowIso,
    billHash,
    updatedAt: nowIso,
  };
  list[idx] = updated;
  saveTopUps(list);
  return { request: updated };
}

export function approveTopUpRequest(
  requestId: string,
  actorEmail: string,
  options?: {
    adminNote?: string;
    autoActivateTargetVip?: boolean;
    confirmPackageDirectly?: boolean;
    overrideVipTier?: "vip1" | "vip2" | "vip3" | "vip_lifetime";
    overrideDurationDays?: number;
  }
):
  | { request: TopUpRequest; control: AdminMemberControl; auditLog: AdminAuditLogEntry }
  | { error: string; status: number } {
  const list = loadTopUps();
  const idx = list.findIndex((r) => r.id === requestId);
  if (idx === -1) {
    return { error: "Không tìm thấy yêu cầu nạp tiền này.", status: 404 };
  }
  const req = list[idx];
  if (req.status !== "pending") {
    return { error: "Yêu cầu nạp tiền này đã được xử lý trước đó.", status: 409 };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanAdminNote =
    typeof options?.adminNote === "string"
      ? options.adminNote.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 300)
      : "";

  const prevCtrl = getMemberControl(req.uid);
  const prevTotalDeposited = Math.max(0, Math.floor(prevCtrl.totalDepositedVnd || 0));

  let nextVipTier: VipTier = prevCtrl.vipTier;
  let nextVipExpiresAt: string | undefined = prevCtrl.vipExpiresAt;
  let nextRole: MemberRole = prevCtrl.role;
  let finalBalance = Math.min(MAX_BALANCE_VND, prevCtrl.balanceVnd + req.amountVnd);
  let activatedVipTier: "vip1" | "vip2" | "vip3" | "vip_lifetime" | undefined;
  let activatedDurationDays: number | undefined;

  const noteParts: string[] = [`Duyệt bill ${formatVndServer(req.amountVnd)} (${req.transferCode})`];

  const desiredTierRaw = options?.overrideVipTier || req.targetVipTier;
  const desiredTier =
    desiredTierRaw === "vip1" ||
    desiredTierRaw === "vip2" ||
    desiredTierRaw === "vip3" ||
    desiredTierRaw === "vip_lifetime"
      ? desiredTierRaw
      : undefined;
  const shouldActivate = Boolean(options?.confirmPackageDirectly || options?.autoActivateTargetVip);

  if (shouldActivate && desiredTier) {
    const plan = VIP_PLAN_BY_ID[desiredTier];
    const isLifetime = desiredTier === "vip_lifetime";
    const days = isLifetime
      ? undefined
      : normalizeDurationDays(
          options?.overrideDurationDays ?? req.durationDays ?? getDefaultDurationForPlan(desiredTier),
          desiredTier
        );
    const planPrice = computeVipPlanPrice(desiredTier, days);
    const prevExpMs = prevCtrl.vipExpiresAt ? Date.parse(prevCtrl.vipExpiresAt) : NaN;
    const isSameActive =
      !isLifetime &&
      prevCtrl.vipTier === desiredTier &&
      Number.isFinite(prevExpMs) &&
      prevExpMs > nowMs;
    const baseMs = isSameActive ? prevExpMs : nowMs;
    const computedExpiry = isLifetime
      ? undefined
      : new Date(baseMs + (days || 30) * 86_400_000).toISOString();

    if (options?.confirmPackageDirectly) {
      // Admin directly verified transfer receipt for this package + duration
      finalBalance = prevCtrl.balanceVnd;
      nextVipTier = desiredTier;
      nextVipExpiresAt = computedExpiry;
      if (nextRole === "student") nextRole = "vip";
      activatedVipTier = desiredTier;
      activatedDurationDays = days;
      noteParts.push(
        isLifetime
          ? `Xác nhận ${plan.name} (Trọn đời)`
          : `Xác nhận gói ${plan.name} · ${formatDurationLabel(days)}`
      );
    } else if (finalBalance >= planPrice) {
      finalBalance -= planPrice;
      nextVipTier = desiredTier;
      nextVipExpiresAt = computedExpiry;
      if (nextRole === "student") nextRole = "vip";
      activatedVipTier = desiredTier;
      activatedDurationDays = days;
      noteParts.push(
        isLifetime
          ? `Kích hoạt ${plan.name} (-${formatVndServer(planPrice)})`
          : `Kích hoạt ${plan.name} · ${formatDurationLabel(days)} (-${formatVndServer(planPrice)})`
      );
    }
  }

  const controlsMap = loadControlsMap();
  const updatedCtrl: AdminMemberControl = {
    ...prevCtrl,
    uid: req.uid,
    role: nextRole,
    vipTier: nextVipTier,
    ...(nextVipExpiresAt ? { vipExpiresAt: nextVipExpiresAt } : {}),
    balanceVnd: finalBalance,
    totalDepositedVnd: prevTotalDeposited + req.amountVnd,
    updatedAt: nowIso,
    updatedBy: actorEmail.trim().toLowerCase(),
  };
  if (!nextVipExpiresAt) {
    delete updatedCtrl.vipExpiresAt;
  }
  controlsMap[req.uid] = updatedCtrl;
  saveControlsMap(controlsMap);

  const updatedReq: TopUpRequest = {
    ...req,
    status: "approved",
    ...(activatedVipTier ? { activatedVipTier } : {}),
    ...(activatedDurationDays ? { activatedDurationDays } : {}),
    ...(cleanAdminNote ? { adminNote: cleanAdminNote } : {}),
    reviewedBy: actorEmail.trim().toLowerCase(),
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  list[idx] = updatedReq;
  saveTopUps(list);

  const auditLog = appendAuditLog({
    targetUid: req.uid,
    targetName: req.displayName,
    action: "approve_topup",
    summaryVi: noteParts.join(" · "),
    actorEmail,
    before: {
      balanceVnd: prevCtrl.balanceVnd,
      vipTier: prevCtrl.vipTier,
      vipExpiresAt: prevCtrl.vipExpiresAt || null,
    },
    after: {
      balanceVnd: finalBalance,
      vipTier: nextVipTier,
      vipExpiresAt: nextVipExpiresAt || null,
    },
  });

  return { request: updatedReq, control: updatedCtrl, auditLog };
}

export function rejectTopUpRequest(
  requestId: string,
  actorEmail: string,
  adminNote?: string
):
  | { request: TopUpRequest; auditLog: AdminAuditLogEntry }
  | { error: string; status: number } {
  const list = loadTopUps();
  const idx = list.findIndex((r) => r.id === requestId);
  if (idx === -1) {
    return { error: "Không tìm thấy yêu cầu nạp tiền này.", status: 404 };
  }
  const req = list[idx];
  if (req.status !== "pending") {
    return { error: "Yêu cầu nạp tiền này đã được xử lý trước đó.", status: 409 };
  }
  const nowIso = new Date().toISOString();
  const cleanNote =
    typeof adminNote === "string"
      ? adminNote.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 300)
      : "";
  const updatedReq: TopUpRequest = {
    ...req,
    status: "rejected",
    ...(cleanNote ? { adminNote: cleanNote } : {}),
    reviewedBy: actorEmail.trim().toLowerCase(),
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  list[idx] = updatedReq;
  saveTopUps(list);

  const auditLog = appendAuditLog({
    targetUid: req.uid,
    targetName: req.displayName,
    action: "reject_topup",
    summaryVi: `Từ chối nạp ${formatVndServer(req.amountVnd)} (${req.transferCode})${cleanNote ? `: ${cleanNote}` : ""}`,
    actorEmail,
  });

  return { request: updatedReq, auditLog };
}

// ==================== SERVER-AUTHORITATIVE VIP PURCHASE ====================
export function purchaseVipWithBalance(
  uid: string,
  planIdRaw: unknown,
  studentName: string,
  durationDaysRaw: unknown = 30
):
  | { control: AdminMemberControl; auditLog: AdminAuditLogEntry; durationDays: number; priceVnd: number }
  | { error: string; status: number } {
  const planId = String(planIdRaw || "") as "vip1" | "vip2" | "vip3" | "vip_lifetime";
  const plan = VIP_PLAN_BY_ID[planId];
  if (!plan) {
    return { error: "Gói VIP được chọn không hợp lệ.", status: 400 };
  }

  const isLifetime = planId === "vip_lifetime";
  let durationDays = 0;
  if (!isLifetime) {
    const defaultDays = getDefaultDurationForPlan(planId);
    const parsedDays = Math.floor(Number(durationDaysRaw || defaultDays));
    if (!ALLOWED_VIP_DURATIONS.has(parsedDays) || !isValidDurationForPlan(planId, parsedDays)) {
      return {
        error: "Thời hạn gói chỉ hỗ trợ 30, 90, 180, 365 hoặc 730 ngày.",
        status: 400,
      };
    }
    durationDays = normalizeDurationDays(parsedDays, planId);
  }
  const priceVnd = computeVipPlanPrice(planId, isLifetime ? undefined : durationDays);

  const prev = getMemberControl(uid);
  const nowMs = Date.now();
  const prevRank = getVipAccessRank(prev.vipTier, prev.vipExpiresAt, false);
  const targetRank = isLifetime || planId === "vip3" ? 3 : planId === "vip2" ? 2 : 1;

  if (prev.vipTier === "vip_lifetime") {
    return {
      error: "Tài khoản của bạn đã sở hữu Gói VIP Vĩnh Viễn trọn đời.",
      status: 400,
    };
  }
  if (!isLifetime && prevRank > targetRank) {
    return {
      error: `Tài khoản của bạn đang sử dụng gói cao hơn ${plan.name}.`,
      status: 400,
    };
  }

  if (prev.balanceVnd < priceVnd) {
    const label = isLifetime ? plan.name : `${plan.name} · ${formatDurationLabel(durationDays)}`;
    return {
      error: `Số dư ví hiện tại (${formatVndServer(prev.balanceVnd)}) chưa đủ để kích hoạt ${label} (${formatVndServer(priceVnd)}). Vui lòng nạp thêm ${formatVndServer(priceVnd - prev.balanceVnd)}.`,
      status: 400,
    };
  }

  const prevExpMs = prev.vipExpiresAt ? Date.parse(prev.vipExpiresAt) : NaN;
  const isExtendingSame =
    !isLifetime && prev.vipTier === planId && Number.isFinite(prevExpMs) && prevExpMs > nowMs;
  const baseMs = isExtendingSame ? prevExpMs : nowMs;
  const nextExpiresAt = isLifetime
    ? undefined
    : new Date(baseMs + durationDays * 86_400_000).toISOString();

  const nowIso = new Date(nowMs).toISOString();
  const nextBalance = prev.balanceVnd - priceVnd;
  const nextRole: MemberRole = prev.role === "student" ? "vip" : prev.role;

  const map = loadControlsMap();
  const nextCtrl: AdminMemberControl = {
    ...prev,
    uid,
    role: nextRole,
    vipTier: plan.id,
    ...(nextExpiresAt ? { vipExpiresAt: nextExpiresAt } : {}),
    balanceVnd: nextBalance,
    updatedAt: nowIso,
    updatedBy: "system:vip_purchase",
  };
  if (isLifetime) {
    delete nextCtrl.vipExpiresAt;
  }
  map[uid] = nextCtrl;
  saveControlsMap(map);

  const actionLabel = isLifetime ? "Nâng cấp" : isExtendingSame ? "Gia hạn" : "Mua";
  const auditLog = appendAuditLog({
    targetUid: uid,
    targetName: studentName || "Học viên",
    action: "purchase_vip",
    summaryVi: isLifetime
      ? `${actionLabel} ${plan.name} (-${formatVndServer(priceVnd)}) · Không giới hạn thời gian`
      : `${actionLabel} ${plan.name} · ${formatDurationLabel(durationDays)} (-${formatVndServer(priceVnd)}) · Hạn mới: ${nextExpiresAt!.slice(0, 10)}`,
    actorEmail: "system:vip_purchase",
    before: {
      vipTier: prev.vipTier,
      vipExpiresAt: prev.vipExpiresAt || null,
      balanceVnd: prev.balanceVnd,
    },
    after: {
      vipTier: plan.id,
      vipExpiresAt: nextExpiresAt || null,
      balanceVnd: nextBalance,
    },
  });

  return { control: nextCtrl, auditLog, durationDays, priceVnd };
}

// ==================== SUPPORT CHAT (STUDENT <-> ADMIN) ====================
function loadSupportChats(): Record<string, StoredSupportThread> {
  if (supportChatsCache) return supportChatsCache;
  ensureDataDir();
  try {
    if (fs.existsSync(SUPPORT_CHATS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SUPPORT_CHATS_PATH, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        supportChatsCache = parsed as Record<string, StoredSupportThread>;
        return supportChatsCache;
      }
    }
  } catch {
    // ignore
  }
  supportChatsCache = {};
  return supportChatsCache;
}

function saveSupportChats(map: Record<string, StoredSupportThread>): void {
  ensureDataDir();
  supportChatsCache = map;
  fs.writeFileSync(SUPPORT_CHATS_PATH, JSON.stringify(map, null, 2), {
    encoding: "utf-8",
    mode: 0o600,
  });
}

export function listSupportThreads(): SupportChatThread[] {
  const map = loadSupportChats();
  return Object.values(map)
    .map(({ messages: _msgs, ...thread }) => thread)
    .sort((a, b) => (b.lastMessageAt || "").localeCompare(a.lastMessageAt || ""));
}

export function getUnreadSupportChatsCount(): number {
  return Object.values(loadSupportChats()).reduce(
    (sum, t) => sum + Math.max(0, Number(t.unreadForAdmin || 0)),
    0
  );
}

export function getSupportThreadWithMessages(
  studentUid: string
): { thread: SupportChatThread | null; messages: SupportChatMessage[] } {
  const cleanUid = String(studentUid || "").trim();
  if (!cleanUid) return { thread: null, messages: [] };
  const stored = loadSupportChats()[cleanUid];
  if (!stored) return { thread: null, messages: [] };
  const { messages, ...thread } = stored;
  return { thread, messages: Array.isArray(messages) ? messages : [] };
}

export function sendSupportMessage(params: {
  studentUid: string;
  studentName: string;
  studentEmail?: string;
  studentPhotoURL?: string;
  senderRole: "student" | "admin";
  senderName: string;
  text: string;
}): { thread: SupportChatThread; message: SupportChatMessage } | { error: string; status: number } {
  const cleanUid = String(params.studentUid || "").trim();
  if (!cleanUid || cleanUid.length > 128) {
    return { error: "Mã học viên không hợp lệ.", status: 400 };
  }
  const cleanText = String(params.text || "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, 1000);
  if (!cleanText) {
    return { error: "Vui lòng nhập nội dung tin nhắn.", status: 400 };
  }

  const nowIso = new Date().toISOString();
  const msg: SupportChatMessage = {
    id: `msg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    studentUid: cleanUid,
    senderRole: params.senderRole,
    senderName: String(params.senderName || (params.senderRole === "admin" ? "Quản trị viên" : "Học viên")).trim().slice(0, 120),
    text: cleanText,
    createdAt: nowIso,
  };

  const map = loadSupportChats();
  const existing = map[cleanUid];
  const prevMsgs = existing?.messages || [];
  const nextMsgs = [...prevMsgs, msg].slice(-MAX_MESSAGES_PER_THREAD);

  const updated: StoredSupportThread = {
    studentUid: cleanUid,
    studentName: String(params.studentName || existing?.studentName || "Học viên").trim().slice(0, 120),
    studentEmail: String(params.studentEmail || existing?.studentEmail || "").trim().toLowerCase().slice(0, 254),
    studentPhotoURL: params.studentPhotoURL ?? existing?.studentPhotoURL ?? "",
    lastMessageText: cleanText.slice(0, 200),
    lastSenderRole: params.senderRole,
    lastMessageAt: nowIso,
    unreadForAdmin:
      params.senderRole === "student" ? (existing?.unreadForAdmin || 0) + 1 : 0,
    unreadForStudent:
      params.senderRole === "admin" ? (existing?.unreadForStudent || 0) + 1 : 0,
    messages: nextMsgs,
  };

  map[cleanUid] = updated;
  saveSupportChats(map);
  const { messages: _msgs, ...threadOnly } = updated;
  return { thread: threadOnly, message: msg };
}

export function markSupportThreadRead(studentUid: string, readerRole: "student" | "admin"): boolean {
  const cleanUid = String(studentUid || "").trim();
  const map = loadSupportChats();
  const existing = map[cleanUid];
  if (!existing) return false;
  if (readerRole === "admin" && existing.unreadForAdmin > 0) {
    existing.unreadForAdmin = 0;
    saveSupportChats(map);
    return true;
  }
  if (readerRole === "student" && existing.unreadForStudent > 0) {
    existing.unreadForStudent = 0;
    saveSupportChats(map);
    return true;
  }
  return false;
}

