import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Code2,
  Crown,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  HardDrive,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  createUsersDbUserApi,
  deleteUsersDbUserApi,
  exportUsersDbFileApi,
  fetchUsersDbApi,
  importUsersDbApi,
  loadFirestoreAdminControls,
  loadFirestoreAdminDirectory,
  loadFirestoreAdminUsers,
  loadFirestoreCommunityMembersForAdmin,
  OWNER_ADMIN_EMAIL,
  syncUsersDbApi,
  updateUsersDbUserApi,
  type UsersDbUserMutationPayload,
} from "../services/adminSync";
import type {
  MemberRole,
  UnifiedUserDbRecord,
  UsersDatabaseSnapshotResponse,
  VipTier,
} from "../types/hsk";
import {
  getShortStudentCode,
  resolveClearStudentName,
} from "../utils/studentDisplay";
import {
  formatExpiryDateVi,
  getRemainingDaysCount,
} from "../utils/vipPlans";

interface AdminUsersDatabasePanelProps {
  getAdminToken: (forceRefresh?: boolean) => Promise<string | null>;
  onToast: (message: string, tone?: "success" | "error") => void;
  onChanged?: () => void;
}

type DbSourceFilter = "all" | "google" | "password" | "guest" | "community";
type DbVipFilter = "all" | "vip" | "free" | "suspended";

const ROLE_LABELS: Record<MemberRole, string> = {
  student: "Học viên",
  vip: "VIP",
  moderator: "Điều phối",
  admin: "Quản trị",
};

const VIP_LABELS: Record<VipTier, string> = {
  free: "Miễn phí",
  vip1: "VIP 1",
  vip2: "VIP 2",
  vip3: "VIP 3",
  vip_month: "VIP Tháng",
  vip_year: "VIP Năm",
  vip_lifetime: "VIP Vĩnh viễn",
};

const AUTH_LABELS: Record<UnifiedUserDbRecord["authSource"], string> = {
  google: "Google",
  password: "Mật khẩu",
  guest: "Khách",
  community: "Cộng đồng",
};

function formatVnd(amount: number): string {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")}₫`;
}

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Date(ts).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toDateInputValue(iso?: string): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(0, 10);
}

interface EditorFormState {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  birthDate: string;
  address: string;
  preferredLevel: number;
  role: MemberRole;
  vipTier: VipTier;
  vipExpiresAt: string;
  trialExpiresAt: string;
  balanceVnd: string;
  isSuspended: boolean;
  canUseAi: boolean;
  canChatTeachers: boolean;
  adminNote: string;
  passwordInput: string;
}

const EMPTY_FORM: EditorFormState = {
  uid: "",
  displayName: "",
  email: "",
  phone: "",
  birthDate: "",
  address: "",
  preferredLevel: 1,
  role: "student",
  vipTier: "free",
  vipExpiresAt: "",
  trialExpiresAt: "",
  balanceVnd: "0",
  isSuspended: false,
  canUseAi: true,
  canChatTeachers: true,
  adminNote: "",
  passwordInput: "",
};

function recordToForm(u: UnifiedUserDbRecord): EditorFormState {
  return {
    uid: u.uid,
    displayName: u.displayName || "",
    email: u.email || "",
    phone: u.phone || "",
    birthDate: u.birthDate || "",
    address: u.address || "",
    preferredLevel: Math.max(1, Math.min(9, u.preferredLevel || 1)),
    role: u.role,
    vipTier: u.vipTier,
    vipExpiresAt: toDateInputValue(u.vipExpiresAt),
    trialExpiresAt: toDateInputValue(u.trialExpiresAt),
    balanceVnd: String(Math.max(0, Math.floor(u.balanceVnd || 0))),
    isSuspended: Boolean(u.isSuspended),
    canUseAi: u.canUseAi !== false,
    canChatTeachers: u.canChatTeachers !== false,
    adminNote: u.adminNote || "",
    passwordInput: "",
  };
}

export default function AdminUsersDatabasePanel({
  getAdminToken,
  onToast,
  onChanged,
}: AdminUsersDatabasePanelProps) {
  const [snapshot, setSnapshot] = useState<UsersDatabaseSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState<"json" | "csv" | null>(null);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<DbSourceFilter>("all");
  const [vipFilter, setVipFilter] = useState<DbVipFilter>("all");

  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [editingRecord, setEditingRecord] = useState<UnifiedUserDbRecord | null>(null);
  const [editorTab, setEditorTab] = useState<"fields" | "json">("fields");
  const [form, setForm] = useState<EditorFormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<UnifiedUserDbRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const getAdminTokenRef = useRef(getAdminToken);
  const onToastRef = useRef(onToast);
  const onChangedRef = useRef(onChanged);
  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    getAdminTokenRef.current = getAdminToken;
    onToastRef.current = onToast;
    onChangedRef.current = onChanged;
  }, [getAdminToken, onToast, onChanged]);

  const loadDb = useCallback(async (isManualSync = false) => {
    if (isManualSync || hasLoadedOnceRef.current) setSyncing(true);
    else setLoading(true);
    setErrorMsg("");
    try {
      const token = await getAdminTokenRef.current(isManualSync);
      if (!token) {
        throw new Error("Phiên đăng nhập quản trị đã hết hạn. Vui lòng đăng nhập lại.");
      }
      const [serverSnap, fsControls, fsUsers, fsCommunity, fsDirectory] = await Promise.all([
        (isManualSync ? syncUsersDbApi(token) : fetchUsersDbApi(token)).catch((err) => {
          console.warn("Users DB server fetch warning:", err);
          return null;
        }),
        loadFirestoreAdminControls(),
        loadFirestoreAdminUsers(),
        loadFirestoreCommunityMembersForAdmin(),
        loadFirestoreAdminDirectory(),
      ]);

      const mergedByUid = new Map<string, UnifiedUserDbRecord>();
      const fsCommunityMap = new Map(fsCommunity.map((c) => [c.uid, c]));
      const fsDirectoryMap = new Map(fsDirectory.map((d) => [d.uid, d]));
      const fsUsersMap = new Map(fsUsers.map((u) => [u.uid, u]));

      for (const u of serverSnap?.users || []) {
        const fsCtrl = fsControls[u.uid];
        const comm = fsCommunityMap.get(u.uid);
        const dir = fsDirectoryMap.get(u.uid);
        mergedByUid.set(u.uid, {
          ...u,
          displayName: u.displayName || dir?.displayName || comm?.displayName || u.uid,
          email: u.email || dir?.email || "",
          phone: u.phone || dir?.phone || "",
          photoURL: u.photoURL || comm?.photoURL || dir?.photoURL || "",
          preferredLevel: Math.max(
            1,
            Math.min(
              9,
              Math.max(u.preferredLevel || 1, comm?.preferredLevel || 1, dir?.preferredLevel || 1)
            )
          ),
          totalXp: Math.max(u.totalXp || 0, comm?.totalXp || 0, dir?.totalXp || 0),
          userLevel: Math.max(u.userLevel || 1, comm?.userLevel || 1, dir?.userLevel || 1),
          studyMinutes: Math.max(
            u.studyMinutes || 0,
            comm?.studyMinutes || 0,
            dir?.studyMinutes || 0
          ),
          exercisesCount: Math.max(
            u.exercisesCount || 0,
            comm?.exercisesCount || 0,
            dir?.exercisesCount || 0
          ),
          examsCount: Math.max(u.examsCount || 0, comm?.examsCount || 0, dir?.examsCount || 0),
          isOnline: Boolean(u.isOnline || comm?.isOnline || dir?.isOnline),
          lastActiveAt:
            [u.lastActiveAt, comm?.lastActiveAt, dir?.lastActiveAt]
              .filter(Boolean)
              .sort()
              .pop() || "",
          ...(fsCtrl && fsCtrl.updatedAt && fsCtrl.updatedAt > (u.updatedAt || "")
            ? {
                role: fsCtrl.role,
                vipTier: fsCtrl.vipTier,
                vipExpiresAt: fsCtrl.vipExpiresAt || "",
                balanceVnd: fsCtrl.balanceVnd,
                isSuspended: fsCtrl.isSuspended,
                canUseAi: fsCtrl.canUseAi,
                canChatTeachers: fsCtrl.canChatTeachers,
                adminNote: fsCtrl.adminNote || "",
              }
            : {}),
        });
      }

      const extraUids = new Set<string>([
        ...fsDirectoryMap.keys(),
        ...fsCommunityMap.keys(),
        ...fsUsersMap.keys(),
        ...Object.keys(fsControls),
      ]);

      for (const uid of extraUids) {
        if (mergedByUid.has(uid)) continue;
        const dir = fsDirectoryMap.get(uid);
        const comm = fsCommunityMap.get(uid);
        const fsUser = fsUsersMap.get(uid);
        const fsCtrl = fsControls[uid];
        const createdAt =
          dir?.createdAt || comm?.createdAt || fsUser?.updatedAt || fsCtrl?.updatedAt || "";
        const updatedAt =
          [dir?.updatedAt, comm?.updatedAt, fsUser?.updatedAt, fsCtrl?.updatedAt]
            .filter((x): x is string => Boolean(x))
            .sort()
            .pop() || "";
        const lastActiveAt =
          [dir?.lastActiveAt, comm?.lastActiveAt, fsUser?.updatedAt, fsCtrl?.updatedAt]
            .filter((x): x is string => Boolean(x))
            .sort()
            .pop() || "";
        const authSource: UnifiedUserDbRecord["authSource"] = dir?.authSource || "community";
        const displayName =
          dir?.displayName ||
          comm?.displayName ||
          fsUser?.displayName ||
          `Học viên ${uid.slice(0, 6)}`;

        mergedByUid.set(uid, {
          uid,
          displayName,
          email: dir?.email || "",
          phone: dir?.phone || "",
          birthDate: "",
          address: "",
          photoURL: dir?.photoURL || comm?.photoURL || fsUser?.photoURL || "",
          preferredLevel: Math.max(
            1,
            Math.min(
              9,
              dir?.preferredLevel || comm?.preferredLevel || fsUser?.preferredLevel || 1
            )
          ),
          authSource,
          isGoogleLinked: Boolean(dir?.isGoogleLinked),
          isQuickGuest: Boolean(dir?.isQuickGuest),
          hasLocalPassword: Boolean(dir?.hasLocalPassword),
          passwordUpdatedAt: "",
          role: fsCtrl?.role || "student",
          vipTier: fsCtrl?.vipTier || "free",
          vipExpiresAt: fsCtrl?.vipExpiresAt || "",
          trialStartedAt: "",
          trialExpiresAt: "",
          balanceVnd: fsCtrl?.balanceVnd || 0,
          totalDepositedVnd: 0,
          topUpsCount: 0,
          approvedTopUpsCount: 0,
          pendingTopUpsCount: 0,
          isSuspended: Boolean(fsCtrl?.isSuspended),
          canUseAi: fsCtrl?.canUseAi !== false,
          canChatTeachers: fsCtrl?.canChatTeachers !== false,
          adminNote: fsCtrl?.adminNote || "",
          userLevel: Math.max(dir?.userLevel || 1, comm?.userLevel || 1),
          levelTitle: dir?.levelTitle || comm?.levelTitle || "Tân sinh",
          totalXp: Math.max(dir?.totalXp || 0, comm?.totalXp || 0),
          studyMinutes: Math.max(dir?.studyMinutes || 0, comm?.studyMinutes || 0),
          exercisesCount: Math.max(dir?.exercisesCount || 0, comm?.exercisesCount || 0),
          examsCount: Math.max(dir?.examsCount || 0, comm?.examsCount || 0),
          masteredWordsCount: dir?.masteredWordsCount || 0,
          writtenCharsCount: dir?.writtenCharsCount || 0,
          spokenCount: dir?.spokenCount || 0,
          listenedCount: dir?.listenedCount || 0,
          dialoguesCount: dir?.dialoguesCount || 0,
          customWordsCount: dir?.customWordsCount || 0,
          drillCorrect: dir?.drillCorrect || 0,
          drillTotal: dir?.drillTotal || 0,
          isOnline: Boolean(dir?.isOnline || comm?.isOnline),
          lastActiveAt,
          createdAt,
          updatedAt,
          sources: ["firestore"],
        });
      }

      const mergedUsers = Array.from(mergedByUid.values()).sort((a, b) =>
        (b.lastActiveAt || b.updatedAt || "").localeCompare(a.lastActiveAt || a.updatedAt || "")
      );

      const finalSnapshot: UsersDatabaseSnapshotResponse = {
        schemaVersion: serverSnap?.schemaVersion || 1,
        filePath: serverSnap?.filePath || ".data/users_database.json + Firestore",
        updatedAt: serverSnap?.updatedAt || new Date().toISOString(),
        totalUsers: mergedUsers.length,
        storageFiles: serverSnap?.storageFiles || ["firestore:adminDirectory", "firestore:communityMembers"],
        users: mergedUsers,
      };
      setSnapshot(finalSnapshot);
      hasLoadedOnceRef.current = true;
      if (isManualSync) {
        onToastRef.current(
          `Đã đồng bộ ${finalSnapshot.totalUsers} tài khoản từ máy chủ và Firestore`,
          "success"
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể tải cơ sở dữ liệu người dùng."
      );
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadDb(false);
  }, [loadDb]);

  const filteredUsers = useMemo(() => {
    const list = snapshot?.users || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((u) => {
      if (sourceFilter !== "all" && u.authSource !== sourceFilter) return false;
      if (vipFilter === "vip" && u.vipTier === "free") return false;
      if (vipFilter === "free" && u.vipTier !== "free") return false;
      if (vipFilter === "suspended" && !u.isSuspended) return false;
      if (!q) return true;
      return (
        u.uid.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.adminNote.toLowerCase().includes(q)
      );
    });
  }, [snapshot?.users, searchQuery, sourceFilter, vipFilter]);

  const dbSummary = useMemo(() => {
    const list = snapshot?.users || [];
    let totalBal = 0;
    let totalDep = 0;
    let vipCount = 0;
    let localPwCount = 0;
    for (const u of list) {
      totalBal += u.balanceVnd || 0;
      totalDep += u.totalDepositedVnd || 0;
      if (u.vipTier !== "free") vipCount += 1;
      if (u.hasLocalPassword) localPwCount += 1;
    }
    return { totalBal, totalDep, vipCount, localPwCount };
  }, [snapshot?.users]);

  const openCreateModal = () => {
    setEditorMode("create");
    setEditingRecord(null);
    setEditorTab("fields");
    setForm(EMPTY_FORM);
    setFormError("");
    setShowPassword(false);
  };

  const openEditModal = (record: UnifiedUserDbRecord) => {
    setEditorMode("edit");
    setEditingRecord(record);
    setEditorTab("fields");
    setForm(recordToForm(record));
    setFormError("");
    setShowPassword(false);
  };

  const closeEditor = () => {
    setEditorMode(null);
    setEditingRecord(null);
    setFormError("");
  };

  const handleSaveEditor = async () => {
    setFormError("");
    const parsedBalance = Number(String(form.balanceVnd || "0").replace(/[^\d]/g, ""));
    if (!Number.isFinite(parsedBalance) || parsedBalance < 0 || parsedBalance > 1_000_000_000) {
      setFormError("Số dư phải từ 0 đến 1.000.000.000₫.");
      return;
    }
    if (!form.displayName.trim()) {
      setFormError("Vui lòng nhập họ tên hiển thị.");
      return;
    }
    if (editorMode === "create" && !form.email.trim()) {
      setFormError("Vui lòng nhập email hợp lệ để tạo user mới.");
      return;
    }
    if (form.passwordInput && (form.passwordInput.length < 6 || form.passwordInput.length > 128)) {
      setFormError("Mật khẩu phải từ 6 đến 128 ký tự.");
      return;
    }

    setSaving(true);
    try {
      const token = await getAdminToken(true);
      if (!token) throw new Error("Phiên đăng nhập quản trị đã hết hạn.");

      const payload: UsersDbUserMutationPayload = {
        displayName: form.displayName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        birthDate: form.birthDate.trim(),
        address: form.address.trim(),
        preferredLevel: Math.max(1, Math.min(9, Number(form.preferredLevel) || 1)),
        role: form.role,
        vipTier: form.vipTier,
        vipExpiresAt: form.vipExpiresAt,
        trialExpiresAt: form.trialExpiresAt,
        balanceVnd: Math.floor(parsedBalance),
        isSuspended: form.isSuspended,
        canUseAi: form.canUseAi,
        canChatTeachers: form.canChatTeachers,
        adminNote: form.adminNote.trim(),
      };

      if (editorMode === "create") {
        if (form.uid.trim()) payload.uid = form.uid.trim();
        if (form.passwordInput) payload.password = form.passwordInput;
        const res = await createUsersDbUserApi(token, payload);
        onToast(`Đã thêm user ${res.user?.displayName || form.displayName} vào cơ sở dữ liệu`, "success");
      } else if (editingRecord) {
        if (form.passwordInput) payload.newPassword = form.passwordInput;
        await updateUsersDbUserApi(token, editingRecord.uid, payload);
        onToast(`Đã lưu thay đổi cho ${form.displayName}`, "success");
      }

      closeEditor();
      await loadDb(false);
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Không thể lưu dữ liệu.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const token = await getAdminToken(true);
      if (!token) throw new Error("Phiên đăng nhập quản trị đã hết hạn.");
      await deleteUsersDbUserApi(token, deleteTarget.uid);
      onToast(`Đã xóa bản ghi ${deleteTarget.displayName}`, "success");
      setDeleteTarget(null);
      await loadDb(false);
      onChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Không thể xóa bản ghi này.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: "json" | "csv") => {
    setExporting(format);
    try {
      const token = await getAdminToken(false);
      if (!token) throw new Error("Phiên đăng nhập quản trị đã hết hạn.");
      const { blob, filename } = await exportUsersDbFileApi(token, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Đã tải xuống ${filename}`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Không thể xuất tệp dữ liệu.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      onToast("Tệp JSON quá lớn (giới hạn 8 MB).", "error");
      return;
    }

    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const token = await getAdminToken(true);
      if (!token) throw new Error("Phiên đăng nhập quản trị đã hết hạn.");
      const res = await importUsersDbApi(token, parsed);
      setSnapshot(res.snapshot);
      onToast(
        `Đã nhập JSON: tạo ${res.createdCount}, cập nhật ${res.updatedCount}, bỏ qua ${res.skippedCount}`,
        "success"
      );
      onChanged?.();
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Tệp JSON không hợp lệ hoặc không thể nhập.",
        "error"
      );
    } finally {
      setImporting(false);
    }
  };

  const previewJsonString = useMemo(() => {
    if (!editingRecord) return "";
    return JSON.stringify(editingRecord, null, 2);
  }, [editingRecord]);

  return (
    <div className="space-y-4">
      {/* Database File Status & Actions Header */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                <Database className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  Cơ sở dữ liệu người dùng hợp nhất
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                  <span className="inline-flex items-center gap-1 font-mono text-stone-700 dark:text-stone-300">
                    <HardDrive className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    {snapshot?.filePath || ".data/users_database.json"}
                  </span>
                  <span>·</span>
                  <span>
                    Đồng bộ lần cuối:{" "}
                    <strong className="font-mono text-stone-700 dark:text-stone-200">
                      {formatDateTime(snapshot?.updatedAt)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
            <p className="max-w-3xl text-xs leading-relaxed text-stone-500 dark:text-stone-400">
              Tệp lưu trữ toàn bộ thông tin tài khoản, hồ sơ cá nhân, gói VIP, dùng thử, số dư ví và tiến độ học. Hệ thống tự động loại bỏ mật khẩu dạng rõ và khóa bảo mật khỏi tệp này; mọi chỉnh sửa sẽ được ghi đồng thời về các kho lưu trữ gốc.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDb(true)}
              disabled={syncing || loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-xs font-semibold text-stone-700 dark:text-stone-200 transition hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              Đồng bộ lại
            </button>

            <button
              type="button"
              onClick={() => void handleExport("json")}
              disabled={exporting !== null || loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 text-xs font-semibold text-stone-700 dark:text-stone-200 transition hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
            >
              {exporting === "json" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileJson className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              )}
              Xuất JSON
            </button>

            <button
              type="button"
              onClick={() => void handleExport("csv")}
              disabled={exporting !== null || loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 text-xs font-semibold text-stone-700 dark:text-stone-200 transition hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
            >
              {exporting === "csv" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              Xuất CSV
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing || loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 text-xs font-semibold text-stone-700 dark:text-stone-200 transition hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              )}
              Nhập JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleImportFile(e)}
            />

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm user
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-200 dark:border-stone-800 pt-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Tổng bản ghi
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
              {snapshot?.totalUsers ?? 0}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Tài khoản VIP
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {dbSummary.vipCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Tổng số dư ví
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatVnd(dbSummary.totalBal)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Có mật khẩu nội bộ
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
              {dbSummary.localPwCount}
            </div>
          </div>
        </div>

        {/* Linked Storage Files Footer */}
        {snapshot?.storageFiles && snapshot.storageFiles.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 dark:border-stone-800/80 pt-3 text-[11px] text-stone-500 dark:text-stone-400">
            <span className="inline-flex items-center gap-1 font-medium text-stone-600 dark:text-stone-300">
              <FolderOpen className="h-3.5 w-3.5" />
              Kho liên kết:
            </span>
            {snapshot.storageFiles.map((file) => (
              <code
                key={file}
                className="rounded-md border border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-950 px-1.5 py-0.5 font-mono text-[10px] text-stone-600 dark:text-stone-300"
              >
                {file}
              </code>
            ))}
          </div>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo UID, tên, email, SĐT hoặc ghi chú..."
            className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as DbSourceFilter)}
            className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-800 dark:text-stone-200 outline-none focus:border-amber-500"
          >
            <option value="all">Mọi nguồn tạo</option>
            <option value="google">Google</option>
            <option value="password">Email / Mật khẩu</option>
            <option value="guest">Khách nhanh</option>
            <option value="community">Cộng đồng</option>
          </select>

          <select
            value={vipFilter}
            onChange={(e) => setVipFilter(e.target.value as DbVipFilter)}
            className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-800 dark:text-stone-200 outline-none focus:border-amber-500"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="vip">Đang có VIP</option>
            <option value="free">Miễn phí</option>
            <option value="suspended">Bị tạm khóa</option>
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Records Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-14 text-stone-500">
            <Loader2 className="mb-2.5 h-6 w-6 animate-spin text-amber-600" />
            <p className="text-sm">Đang đọc dữ liệu từ tệp users_database.json...</p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-14 text-center text-sm text-stone-500 dark:text-stone-400">
            Không tìm thấy bản ghi người dùng nào phù hợp bộ lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  <th className="px-4 py-3">User / UID</th>
                  <th className="px-3 py-3">Liên hệ</th>
                  <th className="px-3 py-3">Nguồn & Vai trò</th>
                  <th className="px-3 py-3">VIP & Dùng thử</th>
                  <th className="px-3 py-3 text-right">Số dư / Đã nạp</th>
                  <th className="px-3 py-3">Tiến độ</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
                {filteredUsers.map((u) => {
                  const isOwner =
                    u.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
                  const clearName = resolveClearStudentName({
                    uid: u.uid,
                    displayName: u.displayName,
                    email: u.email,
                    phone: u.phone,
                    isQuickGuest: u.isQuickGuest,
                    authSource: u.authSource,
                  });
                  const shortCode = getShortStudentCode(u.uid);
                  const isUnnamedGuest = u.authSource === "guest" && !u.email && !u.phone;
                  return (
                    <tr
                      key={u.uid}
                      className="transition hover:bg-stone-50/80 dark:hover:bg-stone-800/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-bold text-stone-900 dark:text-stone-50">
                            {clearName}
                          </span>
                          <span className="rounded-md border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 dark:text-stone-300">
                            #{shortCode}
                          </span>
                          {isOwner && (
                            <span className="rounded-md border border-amber-400/50 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              Chủ sở hữu
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-stone-500 dark:text-stone-400">
                          <span className="truncate max-w-[200px]" title={u.uid}>
                            {u.uid}
                          </span>
                          {isUnnamedGuest && (
                            <span className="font-sans text-[10px] font-medium text-amber-700 dark:text-amber-400">
                              · Khách chưa đặt tên
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-stone-800 dark:text-stone-200">
                          {u.email || "—"}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-stone-400">
                          {u.phone || "Chưa có SĐT"}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-stone-800 dark:text-stone-200">
                          {AUTH_LABELS[u.authSource]}
                        </div>
                        <div className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                          {ROLE_LABELS[u.role]} · HSK {u.preferredLevel}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                          {u.vipTier !== "free" && <Crown className="h-3 w-3" />}
                          {VIP_LABELS[u.vipTier]}
                        </div>
                        {u.vipTier === "vip_lifetime" ? (
                          <div className="mt-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Không giới hạn (Trọn đời)
                          </div>
                        ) : u.vipExpiresAt ? (() => {
                          const daysLeft = getRemainingDaysCount(u.vipExpiresAt);
                          const isExpired = daysLeft !== null && daysLeft <= 0;
                          const isSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 7;
                          return (
                            <div
                              className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                isExpired
                                  ? "font-semibold text-rose-600 dark:text-rose-400"
                                  : isSoon
                                    ? "font-semibold text-amber-700 dark:text-amber-400"
                                    : "text-stone-500 dark:text-stone-400"
                              }`}
                            >
                              {formatExpiryDateVi(u.vipExpiresAt)}
                              {daysLeft !== null
                                ? isExpired
                                  ? " · Hết hạn"
                                  : ` · Còn ${daysLeft}n`
                                : ""}
                            </div>
                          );
                        })() : u.trialExpiresAt ? (() => {
                          const trialDays = getRemainingDaysCount(u.trialExpiresAt);
                          return (
                            <div className="mt-0.5 font-mono text-[10px] text-stone-500 dark:text-stone-400">
                              Thử đến {toDateInputValue(u.trialExpiresAt)}
                              {trialDays !== null
                                ? trialDays <= 0
                                  ? " · Hết hạn"
                                  : ` · ${trialDays}n`
                                : ""}
                            </div>
                          );
                        })() : (
                          <div className="mt-0.5 font-mono text-[10px] text-stone-500 dark:text-stone-400">
                            Không có hạn
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatVnd(u.balanceVnd)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                          Nạp: {formatVnd(u.totalDepositedVnd)}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums text-[11px] text-stone-700 dark:text-stone-300">
                        <div>
                          Lv.{u.userLevel} · {u.totalXp} XP
                        </div>
                        <div className="mt-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                          {u.masteredWordsCount} từ · {u.studyMinutes}p · {u.examsCount} đề
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {u.isSuspended ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                            <Ban className="h-3 w-3" />
                            Tạm khóa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Hoạt động
                          </span>
                        )}
                        <div className="mt-1 text-[10px] text-stone-400">
                          {formatDateTime(u.lastActiveAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 text-[11px] font-semibold text-stone-800 dark:text-stone-100 transition hover:bg-amber-50 hover:border-amber-400 dark:hover:bg-amber-950/40"
                          >
                            <Edit3 className="h-3 w-3" />
                            Sửa
                          </button>
                          {!isOwner && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              title="Xóa bản ghi"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-950/70"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Full User Record Modal */}
      {editorMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  {editorMode === "create"
                    ? "Thêm user mới vào cơ sở dữ liệu"
                    : `Chỉnh sửa toàn bộ bản ghi: ${editingRecord?.displayName || ""}`}
                </h3>
                {editorMode === "edit" && editingRecord && (
                  <p className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    UID: {editingRecord.uid}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editorMode === "edit" && (
              <div className="flex items-center gap-2 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 px-5 py-2">
                <button
                  type="button"
                  onClick={() => setEditorTab("fields")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    editorTab === "fields"
                      ? "bg-white dark:bg-stone-800 text-amber-700 dark:text-amber-400 shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Biểu mẫu chỉnh sửa
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab("json")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    editorTab === "json"
                      ? "bg-white dark:bg-stone-800 text-amber-700 dark:text-amber-400 shadow-sm"
                      : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Xem JSON bản ghi
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5">
              {editorTab === "json" && editorMode === "edit" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                    <span>Dữ liệu gốc đang lưu trong .data/users_database.json (đã ẩn mã băm mật khẩu)</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(previewJsonString);
                        onToast("Đã sao chép JSON bản ghi", "success");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      <Download className="h-3 w-3" />
                      Sao chép JSON
                    </button>
                  </div>
                  <pre className="max-h-[420px] overflow-auto rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
                    {previewJsonString}
                  </pre>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {editorMode === "create" && (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                        UID tùy chọn (để trống hệ thống tự sinh)
                      </label>
                      <input
                        type="text"
                        value={form.uid}
                        onChange={(e) => setForm((p) => ({ ...p, uid: e.target.value }))}
                        placeholder="Ví dụ: usr_vip_001"
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 font-mono text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Họ tên hiển thị *
                    </label>
                    <input
                      type="text"
                      value={form.displayName}
                      onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Email {editorMode === "create" ? "*" : ""}
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Số điện thoại
                    </label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Ngày sinh
                    </label>
                    <input
                      type="text"
                      value={form.birthDate}
                      onChange={(e) => setForm((p) => ({ ...p, birthDate: e.target.value }))}
                      placeholder="YYYY-MM-DD"
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Địa chỉ
                    </label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Cấp độ HSK mục tiêu
                    </label>
                    <select
                      value={form.preferredLevel}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, preferredLevel: Number(e.target.value) || 1 }))
                      }
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => (
                        <option key={lvl} value={lvl}>
                          HSK {lvl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Vai trò / Quyền hạn
                    </label>
                    <select
                      value={form.role}
                      onChange={(e) => setForm((p) => ({ ...p, role: e.target.value as MemberRole }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    >
                      <option value="student">Học viên</option>
                      <option value="vip">Thành viên VIP</option>
                      <option value="moderator">Điều phối viên</option>
                      <option value="admin">Quản trị viên</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Gói VIP
                    </label>
                    <select
                      value={form.vipTier}
                      onChange={(e) => {
                        const nextTier = e.target.value as VipTier;
                        setForm((p) => ({
                          ...p,
                          vipTier: nextTier,
                          vipExpiresAt:
                            nextTier === "free" || nextTier === "vip_lifetime"
                              ? ""
                              : p.vipExpiresAt,
                        }));
                      }}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    >
                      <option value="free">Miễn phí</option>
                      <option value="vip1">VIP 1 (59.000₫/1t · 149.000₫/3t)</option>
                      <option value="vip2">VIP 2 (129.000₫/1t · 329.000₫/3t)</option>
                      <option value="vip3">VIP 3 (199.000₫/1t · 489.000₫/3t)</option>
                      <option value="vip_lifetime">VIP Vĩnh viễn (999.000₫ · Trọn đời)</option>
                      <option value="vip_month">VIP Tháng (cũ)</option>
                      <option value="vip_year">VIP Năm (cũ)</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Số dư ví (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1_000_000_000}
                      step={1000}
                      value={form.balanceVnd}
                      onChange={(e) => setForm((p) => ({ ...p, balanceVnd: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 font-mono text-sm tabular-nums text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Ngày hết hạn VIP
                    </label>
                    <input
                      type="date"
                      value={form.vipTier === "vip_lifetime" || form.vipTier === "free" ? "" : form.vipExpiresAt}
                      disabled={form.vipTier === "vip_lifetime" || form.vipTier === "free"}
                      onChange={(e) => setForm((p) => ({ ...p, vipExpiresAt: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 font-mono text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500 disabled:opacity-50"
                    />
                    {form.vipTier === "vip_lifetime" && (
                      <p className="mt-1 text-[10.5px] text-emerald-700 dark:text-emerald-400">
                        Gói vĩnh viễn không cần ngày hết hạn.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Ngày hết hạn dùng thử (3 ngày)
                    </label>
                    <input
                      type="date"
                      value={form.trialExpiresAt}
                      onChange={(e) => setForm((p) => ({ ...p, trialExpiresAt: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 font-mono text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      {editorMode === "create"
                        ? "Mật khẩu đăng nhập khởi tạo (tùy chọn, >= 6 ký tự)"
                        : "Đặt lại mật khẩu mới (để trống nếu giữ nguyên)"}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={form.passwordInput}
                        onChange={(e) => setForm((p) => ({ ...p, passwordInput: e.target.value }))}
                        placeholder="Nhập tối thiểu 6 ký tự..."
                        autoComplete="new-password"
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-3 pr-10 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-300">
                      <input
                        type="checkbox"
                        checked={form.canUseAi}
                        onChange={(e) => setForm((p) => ({ ...p, canUseAi: e.target.checked }))}
                        className="h-4 w-4 rounded accent-amber-600"
                      />
                      Cho phép dùng AI
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-300">
                      <input
                        type="checkbox"
                        checked={form.canChatTeachers}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, canChatTeachers: e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-amber-600"
                      />
                      Cho phép Giáo viên AI
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                      <input
                        type="checkbox"
                        checked={form.isSuspended}
                        onChange={(e) => setForm((p) => ({ ...p, isSuspended: e.target.checked }))}
                        className="h-4 w-4 rounded accent-rose-600"
                      />
                      Tạm khóa tài khoản
                    </label>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Ghi chú quản trị
                    </label>
                    <textarea
                      rows={2}
                      value={form.adminNote}
                      onChange={(e) => setForm((p) => ({ ...p, adminNote: e.target.value }))}
                      placeholder="Ghi chú nội bộ chỉ mình quản trị viên xem được..."
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              )}

              {formError && (
                <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                  {formError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 px-5 py-3.5">
              <button
                type="button"
                onClick={closeEditor}
                className="h-9 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-4 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Đóng
              </button>
              {editorTab === "fields" && (
                <button
                  type="button"
                  onClick={() => void handleSaveEditor()}
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {editorMode === "create" ? "Tạo user & Lưu DB" : "Lưu thay đổi"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Safe In-App Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-stone-900 p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-50">
                  Xác nhận xóa bản ghi người dùng
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                  Bạn sắp xóa <strong className="text-stone-900 dark:text-stone-100">{deleteTarget.displayName}</strong> ({deleteTarget.email || deleteTarget.uid}) khỏi toàn bộ kho lưu trữ nội bộ và tệp <code className="font-mono">users_database.json</code>. Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-9 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-4 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
