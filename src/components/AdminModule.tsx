import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Ban,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Database,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import AdminTopUpsPanel from "./AdminTopUpsPanel";
import AdminSupportInboxPanel from "./AdminSupportInboxPanel";
import AdminUsersDatabasePanel from "./AdminUsersDatabasePanel";
import type { User } from "../firebase";
import {
  appendAdminAuditToFirestore,
  fetchAdminMemberHistoryApi,
  fetchAdminOverviewApi,
  isVerifiedOwnerAdmin,
  loadFirestoreAdminAuditLogs,
  loadFirestoreAdminControls,
  loadFirestoreAdminDirectory,
  loadFirestoreAdminUsers,
  loadFirestoreCommunityMembersForAdmin,
  loadFirestoreMemberProgress,
  OWNER_ADMIN_EMAIL,
  resetAdminMemberPasswordApi,
  syncAdminControlToFirestore,
  updateAdminMemberControlsApi,
} from "../services/adminSync";
import type {
  AdminAuditLogEntry,
  AdminMemberHistoryResponse,
  AdminOverviewStats,
  AdminStudentSummary,
  MemberRole,
  VipTier,
} from "../types/hsk";
import { resolveAvatarUrl } from "../utils/avatar";
import {
  formatStudentIdentityMeta,
  getShortStudentCode,
  resolveClearStudentName,
} from "../utils/studentDisplay";
import {
  formatExpiryDateVi,
  getRemainingDaysCount,
} from "../utils/vipPlans";

interface AdminModuleProps {
  firebaseUser: User | null;
}

type AdminSubTab = "students" | "database" | "topups" | "inbox" | "editor" | "audit";
type MemberFilter = "all" | "vip" | "free" | "suspended" | "google" | "password";
type MemberSort = "lastActiveAt" | "totalXp" | "balanceVnd" | "createdAt";

const ROLE_LABELS: Record<MemberRole, string> = {
  student: "Học viên",
  vip: "Thành viên VIP",
  moderator: "Điều phối viên",
  admin: "Quản trị viên",
};

const VIP_LABELS: Record<VipTier, string> = {
  free: "Miễn phí",
  vip1: "VIP 1 (59k/1t · 149k/3t)",
  vip2: "VIP 2 (169k/1t · 419k/3t)",
  vip3: "VIP 3 (229k/1t · 559k/3t)",
  vip_month: "VIP Tháng (cũ)",
  vip_year: "VIP Năm (cũ)",
  vip_lifetime: "VIP Vĩnh viễn (1.459k)",
};

const ACTION_LABELS: Record<AdminAuditLogEntry["action"], string> = {
  update_controls: "Quyền & VIP",
  adjust_balance: "Điều chỉnh số dư",
  reset_password: "Đặt lại mật khẩu",
  update_profile: "Hồ sơ học viên",
  approve_topup: "Duyệt nạp tiền",
  reject_topup: "Từ chối nạp tiền",
  purchase_vip: "Mua gói VIP",
  create_user: "Tạo user DB",
  delete_user: "Xóa user DB",
  import_users_db: "Nhập JSON DB",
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

function formatDateShort(iso?: string): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(0, 10);
}

function addDaysToIsoDate(days: number): string {
  const dt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return dt.toISOString().slice(0, 10);
}

function authSourceLabel(source: AdminStudentSummary["authSource"]): string {
  switch (source) {
    case "google":
      return "Google";
    case "password":
      return "Email / Mật khẩu";
    case "guest":
      return "Khách nhanh";
    default:
      return "Cộng đồng";
  }
}

export default function AdminModule({ firebaseUser }: AdminModuleProps) {
  const isAdmin = isVerifiedOwnerAdmin(firebaseUser);
  const [subTab, setSubTab] = useState<AdminSubTab>("students");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [stats, setStats] = useState<AdminOverviewStats>({
    totalStudents: 0,
    onlineCount: 0,
    vipCount: 0,
    vip1Count: 0,
    vip2Count: 0,
    vip3Count: 0,
    suspendedCount: 0,
    googleCount: 0,
    passwordCount: 0,
    guestCount: 0,
    totalBalanceVnd: 0,
    totalDepositedVnd: 0,
    pendingTopUpsCount: 0,
    pendingTopUpsAmountVnd: 0,
    unreadSupportChatsCount: 0,
    totalStudyMinutes: 0,
    totalExercises: 0,
    totalExams: 0,
  });
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const [members, setMembers] = useState<AdminStudentSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
  const [syncedAt, setSyncedAt] = useState<string>("");

  // Filters & search
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<MemberFilter>("all");
  const [sortBy, setSortBy] = useState<MemberSort>("lastActiveAt");

  // History modal
  const [historyMember, setHistoryMember] = useState<AdminStudentSummary | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<AdminMemberHistoryResponse | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Direct editor state
  const [selectedUid, setSelectedUid] = useState<string>("");
  const [formDisplayName, setFormDisplayName] = useState("");
  const [formPreferredLevel, setFormPreferredLevel] = useState<number>(1);
  const [formRole, setFormRole] = useState<MemberRole>("student");
  const [formVipTier, setFormVipTier] = useState<VipTier>("free");
  const [formVipExpiresAt, setFormVipExpiresAt] = useState("");
  const [formBalanceVnd, setFormBalanceVnd] = useState<string>("0");
  const [formIsSuspended, setFormIsSuspended] = useState(false);
  const [formCanUseAi, setFormCanUseAi] = useState(true);
  const [formCanChatTeachers, setFormCanChatTeachers] = useState(true);
  const [formAdminNote, setFormAdminNote] = useState("");
  const [savingControls, setSavingControls] = useState(false);

  // Password reset state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const firebaseUserRef = useRef<User | null>(firebaseUser);
  const hasLoadedOnceRef = useRef(false);
  const populateEditorRef = useRef<((member: AdminStudentSummary) => void) | null>(null);

  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
  }, [firebaseUser]);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.text === text ? null : prev));
    }, 4500);
  }, []);

  const populateEditorFromMember = useCallback((member: AdminStudentSummary) => {
    setSelectedUid(member.uid);
    setFormDisplayName(member.displayName);
    setFormPreferredLevel(member.preferredLevel || 1);
    setFormRole(member.role);
    setFormVipTier(member.vipTier);
    setFormVipExpiresAt(formatDateShort(member.vipExpiresAt));
    setFormBalanceVnd(String(member.balanceVnd || 0));
    setFormIsSuspended(Boolean(member.isSuspended));
    setFormCanUseAi(member.canUseAi !== false);
    setFormCanChatTeachers(member.canChatTeachers !== false);
    setFormAdminNote(member.adminNote || "");
    setNewPassword("");
    setConfirmPassword("");
  }, []);

  useEffect(() => {
    populateEditorRef.current = populateEditorFromMember;
  }, [populateEditorFromMember]);

  const getAdminToken = useCallback(async (forceRefresh?: boolean): Promise<string | null> => {
    const user = firebaseUserRef.current;
    return user ? user.getIdToken(Boolean(forceRefresh)).catch(() => null) : null;
  }, []);

  const handleDbToast = useCallback(
    (message: string, tone?: "success" | "error") => {
      showToast(tone === "error" ? "err" : "ok", message);
    },
    [showToast]
  );

  const handleUnreadInboxChange = useCallback((count: number) => {
    setUnreadInboxCount(count);
  }, []);

  const loadOverview = useCallback(
    async (isManual = false) => {
      const activeUser = firebaseUserRef.current;
      if (!activeUser || !isAdmin) {
        setLoading(false);
        return;
      }
      if (isManual || hasLoadedOnceRef.current) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const token = await activeUser.getIdToken();
        const [apiData, fsControls, fsUsers, fsCommunity, fsDirectory, fsLogs] =
          await Promise.all([
            fetchAdminOverviewApi(token).catch((err) => {
              console.warn("Admin server overview warning:", err);
              return null;
            }),
            loadFirestoreAdminControls(),
            loadFirestoreAdminUsers(),
            loadFirestoreCommunityMembersForAdmin(),
            loadFirestoreAdminDirectory(),
            loadFirestoreAdminAuditLogs(),
          ]);

        const mergedMap = new Map<string, AdminStudentSummary>();
        const fsCommunityMap = new Map(fsCommunity.map((c) => [c.uid, c]));
        const fsDirectoryMap = new Map(fsDirectory.map((d) => [d.uid, d]));
        const fsUsersMap = new Map(fsUsers.map((u) => [u.uid, u]));

        if (apiData?.members) {
          for (const m of apiData.members) {
            const fsCtrl = fsControls[m.uid];
            const comm = fsCommunityMap.get(m.uid);
            const dir = fsDirectoryMap.get(m.uid);
            const useFsCtrl =
              fsCtrl && fsCtrl.updatedAt && fsCtrl.updatedAt > (m.updatedAt || "");
            const totalXp = Math.max(m.totalXp || 0, comm?.totalXp || 0, dir?.totalXp || 0);
            const userLevel = Math.max(
              m.userLevel || 1,
              comm?.userLevel || 1,
              dir?.userLevel || 1
            );
            const studyMinutes = Math.max(
              m.studyMinutes || 0,
              comm?.studyMinutes || 0,
              dir?.studyMinutes || 0
            );
            const exercisesCount = Math.max(
              m.exercisesCount || 0,
              comm?.exercisesCount || 0,
              dir?.exercisesCount || 0
            );
            const examsCount = Math.max(
              m.examsCount || 0,
              comm?.examsCount || 0,
              dir?.examsCount || 0
            );
            const lastActiveAt =
              [m.lastActiveAt, comm?.lastActiveAt, dir?.lastActiveAt]
                .filter((x): x is string => Boolean(x))
                .sort()
                .pop() || "";

            mergedMap.set(m.uid, {
              ...m,
              displayName: m.displayName || dir?.displayName || comm?.displayName || m.uid,
              email: m.email || dir?.email || "",
              phone: m.phone || dir?.phone,
              photoURL: m.photoURL || comm?.photoURL || dir?.photoURL,
              preferredLevel: Math.max(
                1,
                Math.min(
                  9,
                  Math.max(m.preferredLevel || 1, comm?.preferredLevel || 1, dir?.preferredLevel || 1)
                )
              ),
              userLevel,
              levelTitle: dir?.levelTitle || comm?.levelTitle || m.levelTitle,
              totalXp,
              studyMinutes,
              exercisesCount,
              examsCount,
              masteredWordsCount: Math.max(
                m.masteredWordsCount || 0,
                dir?.masteredWordsCount || 0
              ),
              writtenCharsCount: Math.max(
                m.writtenCharsCount || 0,
                dir?.writtenCharsCount || 0
              ),
              spokenCount: Math.max(m.spokenCount || 0, dir?.spokenCount || 0),
              listenedCount: Math.max(m.listenedCount || 0, dir?.listenedCount || 0),
              dialoguesCount: Math.max(m.dialoguesCount || 0, dir?.dialoguesCount || 0),
              customWordsCount: Math.max(m.customWordsCount || 0, dir?.customWordsCount || 0),
              drillCorrect: Math.max(m.drillCorrect || 0, dir?.drillCorrect || 0),
              drillTotal: Math.max(m.drillTotal || 0, dir?.drillTotal || 0),
              isOnline: Boolean(m.isOnline || comm?.isOnline || dir?.isOnline),
              lastActiveAt,
              authSource:
                m.authSource !== "community"
                  ? m.authSource
                  : dir?.authSource || "community",
              hasLocalPassword: Boolean(m.hasLocalPassword || dir?.hasLocalPassword),
              isGoogleLinked: Boolean(m.isGoogleLinked || dir?.isGoogleLinked),
              ...(useFsCtrl
                ? {
                    role: fsCtrl.role,
                    vipTier: fsCtrl.vipTier,
                    vipExpiresAt: fsCtrl.vipExpiresAt,
                    balanceVnd: fsCtrl.balanceVnd,
                    isSuspended: fsCtrl.isSuspended,
                    canUseAi: fsCtrl.canUseAi,
                    canChatTeachers: fsCtrl.canChatTeachers,
                    adminNote: fsCtrl.adminNote,
                  }
                : {}),
            });
          }
        }

        // Add any learners found across Firestore communityMembers, adminDirectory, users, or controls
        const allExtraUids = new Set<string>([
          ...fsDirectoryMap.keys(),
          ...fsCommunityMap.keys(),
          ...fsUsersMap.keys(),
          ...Object.keys(fsControls),
        ]);

        for (const uid of allExtraUids) {
          if (mergedMap.has(uid)) continue;
          const dir = fsDirectoryMap.get(uid);
          const comm = fsCommunityMap.get(uid);
          const u = fsUsersMap.get(uid);
          const fsCtrl = fsControls[uid];
          const userLevel = Math.max(comm?.userLevel || 1, dir?.userLevel || 1);
          const lastActiveAt =
            [dir?.lastActiveAt, comm?.lastActiveAt, u?.updatedAt, fsCtrl?.updatedAt]
              .filter((x): x is string => Boolean(x))
              .sort()
              .pop() || "";
          const createdAt =
            dir?.createdAt || comm?.createdAt || u?.updatedAt || fsCtrl?.updatedAt || "";
          const updatedAt =
            [dir?.updatedAt, comm?.updatedAt, u?.updatedAt, fsCtrl?.updatedAt]
              .filter((x): x is string => Boolean(x))
              .sort()
              .pop() || "";

          mergedMap.set(uid, {
            uid,
            displayName:
              dir?.displayName ||
              comm?.displayName ||
              u?.displayName ||
              `Học viên ${uid.slice(0, 6)}`,
            email: dir?.email || "",
            ...(dir?.phone ? { phone: dir.phone } : {}),
            photoURL: dir?.photoURL || comm?.photoURL || u?.photoURL,
            preferredLevel: Math.max(
              1,
              Math.min(
                9,
                dir?.preferredLevel || comm?.preferredLevel || u?.preferredLevel || 1
              )
            ),
            userLevel,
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
            authSource: dir?.authSource || "community",
            hasLocalPassword: Boolean(dir?.hasLocalPassword),
            isGoogleLinked: Boolean(dir?.isGoogleLinked),
            isOnline: Boolean(dir?.isOnline || comm?.isOnline),
            lastActiveAt,
            createdAt,
            updatedAt,
            role: fsCtrl?.role || "student",
            vipTier: fsCtrl?.vipTier || "free",
            vipExpiresAt: fsCtrl?.vipExpiresAt,
            balanceVnd: fsCtrl?.balanceVnd || 0,
            totalDepositedVnd: 0,
            isSuspended: Boolean(fsCtrl?.isSuspended),
            canUseAi: fsCtrl?.canUseAi !== false,
            canChatTeachers: fsCtrl?.canChatTeachers !== false,
            adminNote: fsCtrl?.adminNote,
          });
        }

        const mergedList = Array.from(mergedMap.values());
        const nextStats = mergedList.reduce<AdminOverviewStats>(
          (acc, m) => {
            acc.totalStudents += 1;
            if (m.isOnline) acc.onlineCount += 1;
            if (m.vipTier !== "free" || m.role === "vip") acc.vipCount += 1;
            if (m.vipTier === "vip1") acc.vip1Count += 1;
            else if (m.vipTier === "vip2") acc.vip2Count += 1;
            else if (m.vipTier === "vip3" || m.vipTier === "vip_lifetime") acc.vip3Count += 1;
            if (m.isSuspended) acc.suspendedCount += 1;
            if (m.authSource === "google" || m.isGoogleLinked) acc.googleCount += 1;
            else if (m.authSource === "password") acc.passwordCount += 1;
            else if (m.authSource === "guest") acc.guestCount += 1;
            acc.totalBalanceVnd += m.balanceVnd;
            acc.totalDepositedVnd += m.totalDepositedVnd || 0;
            acc.totalStudyMinutes += m.studyMinutes;
            acc.totalExercises += m.exercisesCount;
            acc.totalExams += m.examsCount;
            return acc;
          },
          {
            totalStudents: 0,
            onlineCount: 0,
            vipCount: 0,
            vip1Count: 0,
            vip2Count: 0,
            vip3Count: 0,
            suspendedCount: 0,
            googleCount: 0,
            passwordCount: 0,
            guestCount: 0,
            totalBalanceVnd: 0,
            totalDepositedVnd: 0,
            pendingTopUpsCount: apiData?.stats.pendingTopUpsCount || 0,
            pendingTopUpsAmountVnd: apiData?.stats.pendingTopUpsAmountVnd || 0,
            unreadSupportChatsCount: apiData?.stats.unreadSupportChatsCount || 0,
            totalStudyMinutes: 0,
            totalExercises: 0,
            totalExams: 0,
          }
        );

        const logMap = new Map<string, AdminAuditLogEntry>();
        for (const l of apiData?.auditLogs || []) logMap.set(l.id, l);
        for (const l of fsLogs) if (!logMap.has(l.id)) logMap.set(l.id, l);
        const mergedLogs = Array.from(logMap.values()).sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
        );

        setMembers(mergedList);
        setStats(nextStats);
        if (apiData) {
          setUnreadInboxCount(apiData.stats.unreadSupportChatsCount || 0);
        }
        setAuditLogs(mergedLogs);
        setSyncedAt(apiData?.syncedAt || new Date().toISOString());
        hasLoadedOnceRef.current = true;

        setSelectedUid((prevUid) => {
          const target =
            mergedList.find((m) => m.uid === prevUid) || mergedList[0] || null;
          if (target && !prevUid) {
            populateEditorRef.current?.(target);
          }
          return target ? target.uid : "";
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Không thể tải dữ liệu bảng quản trị."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin]
  );

  const handleChildChanged = useCallback(() => {
    void loadOverview(true);
  }, [loadOverview]);

  const adminUid = firebaseUser?.uid || "";
  useEffect(() => {
    if (!adminUid || !isAdmin) {
      setLoading(false);
      return;
    }
    void loadOverview(false);
  }, [adminUid, isAdmin, loadOverview]);

  const selectedMember = useMemo(
    () => members.find((m) => m.uid === selectedUid) || null,
    [members, selectedUid]
  );

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members
      .filter((m) => {
        if (filterMode === "vip" && m.vipTier === "free" && m.role !== "vip") {
          return false;
        }
        if (filterMode === "free" && (m.vipTier !== "free" || m.role === "vip")) {
          return false;
        }
        if (filterMode === "suspended" && !m.isSuspended) return false;
        if (filterMode === "google" && m.authSource !== "google" && !m.isGoogleLinked) {
          return false;
        }
        if (filterMode === "password" && m.authSource !== "password") return false;
        if (!q) return true;
        return (
          m.displayName.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.phone || "").toLowerCase().includes(q) ||
          m.uid.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "totalXp") return b.totalXp - a.totalXp;
        if (sortBy === "balanceVnd") return b.balanceVnd - a.balanceVnd;
        if (sortBy === "createdAt") {
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        }
        return (b.lastActiveAt || "").localeCompare(a.lastActiveAt || "");
      });
  }, [members, searchQuery, filterMode, sortBy]);

  const handleOpenHistory = async (member: AdminStudentSummary) => {
    setHistoryMember(member);
    setHistoryData(null);
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      const token = await firebaseUser?.getIdToken();
      if (!token) throw new Error("Cần xác thực lại tài khoản chủ sở hữu.");
      const [apiHist, fsProg] = await Promise.all([
        fetchAdminMemberHistoryApi(token, member.uid).catch(() => null),
        loadFirestoreMemberProgress(member.uid),
      ]);

      const baseDaily =
        (apiHist?.dailyActivity as Record<
          string,
          { minutes: number; exercises: number; exams: number }
        >) ||
        (fsProg?.dailyActivity as Record<
          string,
          { minutes: number; exercises: number; exams: number }
        >) ||
        {};
      const baseExams =
        (apiHist?.examAttempts as Record<string, unknown>) ||
        (fsProg?.examAttempts as Record<string, unknown>) ||
        {};

      setHistoryData({
        uid: member.uid,
        displayName: apiHist?.displayName || member.displayName,
        dailyActivity: baseDaily,
        examAttempts: baseExams,
        drillCorrect: Math.max(
          apiHist?.drillCorrect || 0,
          Number(fsProg?.drillCorrect || 0)
        ),
        drillTotal: Math.max(
          apiHist?.drillTotal || 0,
          Number(fsProg?.drillTotal || 0)
        ),
        masteredWordsCount: Math.max(
          apiHist?.masteredWordsCount || 0,
          Array.isArray(fsProg?.masteredWordIds) ? fsProg.masteredWordIds.length : 0
        ),
        writtenCharsCount: Math.max(
          apiHist?.writtenCharsCount || 0,
          Array.isArray(fsProg?.writtenChars) ? fsProg.writtenChars.length : 0
        ),
        spokenCount: Math.max(
          apiHist?.spokenCount || 0,
          Array.isArray(fsProg?.spokenItemIds) ? fsProg.spokenItemIds.length : 0
        ),
        listenedCount: Math.max(
          apiHist?.listenedCount || 0,
          Array.isArray(fsProg?.listenedTrackIds) ? fsProg.listenedTrackIds.length : 0
        ),
        dialoguesCount: Math.max(
          apiHist?.dialoguesCount || 0,
          Array.isArray(fsProg?.dialogueCompletedIds)
            ? fsProg.dialogueCompletedIds.length
            : 0
        ),
        customWordsCount: apiHist?.customWordsCount || member.customWordsCount || 0,
        studyMinutes: apiHist?.studyMinutes || member.studyMinutes || 0,
        exercisesCount: apiHist?.exercisesCount || member.exercisesCount || 0,
        examsCount: apiHist?.examsCount || member.examsCount || 0,
        auditLogs:
          apiHist?.auditLogs ||
          auditLogs.filter((entry) => entry.targetUid === member.uid),
      });
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : "Không thể tải lịch sử học tập của học viên."
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleOpenEditor = (member: AdminStudentSummary) => {
    populateEditorFromMember(member);
    setSubTab("editor");
  };

  const handleAdjustBalanceQuick = (delta: number) => {
    const current = Math.max(0, Math.floor(Number(formBalanceVnd || 0)));
    const next = Math.max(0, Math.min(1_000_000_000, current + delta));
    setFormBalanceVnd(String(next));
  };

  const handleSaveControls = async () => {
    if (!firebaseUser || !selectedMember) return;
    const parsedBalance = Math.floor(Number(formBalanceVnd));
    if (!Number.isFinite(parsedBalance) || parsedBalance < 0 || parsedBalance > 1_000_000_000) {
      showToast("err", "Số dư VNĐ phải nằm trong khoảng 0 đến 1.000.000.000₫.");
      return;
    }

    setSavingControls(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await updateAdminMemberControlsApi(token, selectedMember.uid, {
        displayName: formDisplayName.trim() || selectedMember.displayName,
        preferredLevel: formPreferredLevel,
        role: formRole,
        vipTier: formVipTier,
        vipExpiresAt: formVipTier === "free" || formVipTier === "vip_lifetime" ? "" : formVipExpiresAt,
        balanceVnd: parsedBalance,
        isSuspended: formIsSuspended,
        canUseAi: formCanUseAi,
        canChatTeachers: formCanChatTeachers,
        adminNote: formAdminNote.trim(),
      });

      const actorEmail = firebaseUser.email || OWNER_ADMIN_EMAIL;
      try {
        await syncAdminControlToFirestore(res.control, actorEmail);
        if (res.auditLog) {
          await appendAdminAuditToFirestore(res.auditLog, actorEmail);
        }
      } catch (fsErr) {
        console.warn("Firestore admin mirror warning:", fsErr);
      }

      setMembers((prev) =>
        prev.map((m) =>
          m.uid === selectedMember.uid
            ? {
                ...m,
                displayName: formDisplayName.trim() || m.displayName,
                preferredLevel: formPreferredLevel,
                role: res.control.role,
                vipTier: res.control.vipTier,
                vipExpiresAt: res.control.vipExpiresAt,
                balanceVnd: res.control.balanceVnd,
                isSuspended: res.control.isSuspended,
                canUseAi: res.control.canUseAi,
                canChatTeachers: res.control.canChatTeachers,
                adminNote: res.control.adminNote,
                updatedAt: res.control.updatedAt || new Date().toISOString(),
              }
            : m
        )
      );

      if (res.auditLog) {
        setAuditLogs((prev) => [res.auditLog!, ...prev.filter((l) => l.id !== res.auditLog!.id)]);
      }
      showToast("ok", `Đã lưu cập nhật quyền hạn, VIP & số dư cho ${formDisplayName || selectedMember.displayName}.`);
      void loadOverview(true);
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Không thể lưu thay đổi lúc này."
      );
    } finally {
      setSavingControls(false);
    }
  };

  const handleResetPassword = async () => {
    if (!firebaseUser || !selectedMember) return;
    if (newPassword.length < 6 || newPassword.length > 128) {
      showToast("err", "Mật khẩu mới phải từ 6 đến 128 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("err", "Hai lần nhập mật khẩu mới không khớp nhau.");
      return;
    }

    setSavingPassword(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await resetAdminMemberPasswordApi(token, selectedMember.uid, {
        newPassword,
        email: selectedMember.email || undefined,
        displayName: selectedMember.displayName,
      });

      const actorEmail = firebaseUser.email || OWNER_ADMIN_EMAIL;
      try {
        await appendAdminAuditToFirestore(res.auditLog, actorEmail);
      } catch (fsErr) {
        console.warn("Firestore audit mirror warning:", fsErr);
      }

      setAuditLogs((prev) => [res.auditLog, ...prev.filter((l) => l.id !== res.auditLog.id)]);
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === selectedMember.uid ? { ...m, hasLocalPassword: true } : m
        )
      );
      setNewPassword("");
      setConfirmPassword("");
      showToast(
        "ok",
        res.createdLocalMirror
          ? "Đã tạo và đặt mật khẩu đăng nhập nội bộ mới cho học viên."
          : "Đã đặt lại mật khẩu mới và thu hồi các phiên thiết bị cũ."
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Không thể đặt lại mật khẩu lúc này."
      );
    } finally {
      setSavingPassword(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center">
        <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-rose-600 dark:text-rose-400" />
        <h2 className="text-xl font-semibold text-stone-900 dark:text-stone-100">
          Khu vực riêng tư của chủ sở hữu
        </h2>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          Chỉ tài khoản quản trị viên đã xác thực mới có quyền truy cập trang này.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 border-b border-stone-200/90 dark:border-stone-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs font-medium tracking-wider uppercase text-amber-700 dark:text-amber-400">
            <ShieldCheck className="h-4 w-4" />
            <span>Bảng điều khiển chủ sở hữu</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-50 sm:text-3xl">
            Quản trị học viên & phân quyền
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Theo dõi số lượng học viên, hồ sơ, lịch sử học tập và điều chỉnh trực tiếp mật khẩu, số dư, gói VIP, quyền hạn.
            {syncedAt ? ` · Cập nhật lúc ${formatDateTime(syncedAt)}` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview(true)}
          disabled={refreshing}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-4 text-sm font-medium text-stone-800 dark:text-stone-200 transition hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Users className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Tổng học viên</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
            {stats.totalStudents}
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {stats.googleCount} Google · {stats.passwordCount} MK
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Đang trực tuyến</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.onlineCount}
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Hoạt động gần đây
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Crown className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Thành viên VIP</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {stats.vipCount}
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {stats.totalStudents - stats.vipCount} miễn phí
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Ban className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
            <span>Đang tạm khóa</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400">
            {stats.suspendedCount}
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Hạn chế truy cập
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Wallet className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            <span>Tổng tiền nạp</span>
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
            {formatVnd(stats.totalDepositedVnd)}
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-stone-400 truncate">
            Ví: {formatVnd(stats.totalBalanceVnd)}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>Tổng học tập</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
            {stats.totalStudyMinutes.toLocaleString("vi-VN")}p
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {stats.totalExercises} bài · {stats.totalExams} đề
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
        {[
          { id: "students" as const, label: "Học viên & Lịch sử", icon: Users },
          { id: "database" as const, label: "Cơ sở dữ liệu (Users)", icon: Database },
          {
            id: "topups" as const,
            label:
              stats.pendingTopUpsCount > 0
                ? `Nạp tiền & Doanh thu (${stats.pendingTopUpsCount})`
                : "Nạp tiền & Doanh thu",
            icon: Coins,
          },
          {
            id: "inbox" as const,
            label:
              unreadInboxCount > 0
                ? `Tin nhắn học viên (${unreadInboxCount})`
                : "Tin nhắn học viên",
            icon: MessageCircle,
          },
          { id: "editor" as const, label: "Quyền hạn, Tiền, VIP & Mật khẩu", icon: KeyRound },
          { id: "audit" as const, label: `Nhật ký quản trị (${auditLogs.length})`, icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition ${
                active
                  ? "border-amber-700 bg-amber-600 text-white shadow-sm dark:border-amber-500 dark:bg-amber-600"
                  : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 py-16 text-stone-500">
          <Loader2 className="mb-3 h-7 w-7 animate-spin text-amber-600" />
          <p className="text-sm">Đang đồng bộ danh sách học viên...</p>
        </div>
      ) : subTab === "students" ? (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên, email, số điện thoại hoặc UID..."
                className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as MemberFilter)}
                className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-800 dark:text-stone-200 outline-none focus:border-amber-500"
              >
                <option value="all">Tất cả học viên</option>
                <option value="vip">Thành viên VIP</option>
                <option value="free">Tài khoản miễn phí</option>
                <option value="suspended">Đang tạm khóa</option>
                <option value="google">Đăng nhập Google</option>
                <option value="password">Đăng nhập Mật khẩu</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as MemberSort)}
                className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-800 dark:text-stone-200 outline-none focus:border-amber-500"
              >
                <option value="lastActiveAt">Hoạt động mới nhất</option>
                <option value="totalXp">XP cao nhất</option>
                <option value="balanceVnd">Số dư ví cao nhất</option>
                <option value="createdAt">Ngày tạo mới nhất</option>
              </select>
            </div>
          </div>

          {/* Student List */}
          <div className="overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-950/60 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    <th className="px-4 py-3">Học viên</th>
                    <th className="px-4 py-3">Liên hệ & Nguồn</th>
                    <th className="px-4 py-3">Trình độ & Tiến độ</th>
                    <th className="px-4 py-3">Quyền & VIP</th>
                    <th className="px-4 py-3 text-right">Số dư VNĐ</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-stone-500">
                        Không tìm thấy học viên phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const avatarUrl = resolveAvatarUrl(m.photoURL);
                      const isVip = m.vipTier !== "free" || m.role === "vip";
                      const clearName = resolveClearStudentName({
                        uid: m.uid,
                        displayName: m.displayName,
                        email: m.email,
                        phone: m.phone,
                        authSource: m.authSource,
                      });
                      const shortCode = getShortStudentCode(m.uid);
                      return (
                        <tr
                          key={m.uid}
                          className="transition hover:bg-stone-50/90 dark:hover:bg-stone-800/40"
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-start gap-3">
                              {avatarUrl ? (
                                <img
                                  src={avatarUrl}
                                  alt={clearName}
                                  className="h-10 w-10 shrink-0 rounded-full border border-stone-200 dark:border-stone-700 object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                                  {(clearName || "H").slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-bold text-stone-900 dark:text-stone-50">
                                  <span>{clearName}</span>
                                  <span className="rounded border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 dark:text-stone-300">
                                    #{shortCode}
                                  </span>
                                  {m.isSuspended && (
                                    <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                                      · Đã khóa
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-stone-400 truncate max-w-[210px]" title={m.uid}>
                                  {m.email || m.phone || m.uid}
                                </div>
                                <div className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                                  {m.isOnline ? "Đang hoạt động" : formatDateTime(m.lastActiveAt)}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs text-stone-700 dark:text-stone-300">
                            <div className="flex items-center gap-1.5">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                              <span className="truncate max-w-[200px]">
                                {m.email || "Chưa có email"}
                              </span>
                            </div>
                            {m.phone && (
                              <div className="mt-1 flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                                <Phone className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                                <span className="font-mono tabular-nums">{m.phone}</span>
                              </div>
                            )}
                            <div className="mt-1 text-stone-500 dark:text-stone-400">
                              {authSourceLabel(m.authSource)}
                              {m.hasLocalPassword ? " · Có MK nội bộ" : ""}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs">
                            <div className="font-semibold text-stone-900 dark:text-stone-100">
                              HSK {m.preferredLevel} · Cấp {m.userLevel}
                            </div>
                            <div className="mt-0.5 font-mono tabular-nums text-stone-600 dark:text-stone-400">
                              {m.totalXp.toLocaleString("vi-VN")} XP · {m.studyMinutes}p
                            </div>
                            <div className="mt-0.5 text-stone-500 dark:text-stone-400">
                              {m.exercisesCount} bài · {m.examsCount} đề · {m.masteredWordsCount} từ
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs">
                            <div className="font-medium text-stone-900 dark:text-stone-100">
                              {ROLE_LABELS[m.role]}
                            </div>
                            <div
                              className={`mt-0.5 font-medium ${
                                isVip
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-stone-500 dark:text-stone-400"
                              }`}
                            >
                              {VIP_LABELS[m.vipTier]}
                            </div>
                            {m.vipTier === "vip_lifetime" ? (
                              <div className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Không giới hạn thời hạn
                              </div>
                            ) : m.vipExpiresAt ? (() => {
                              const daysLeft = getRemainingDaysCount(m.vipExpiresAt);
                              const dateText = formatExpiryDateVi(m.vipExpiresAt);
                              if (daysLeft === null) return null;
                              const isExpired = daysLeft <= 0;
                              const isSoon = daysLeft > 0 && daysLeft <= 7;
                              return (
                                <div
                                  className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                                    isExpired
                                      ? "font-semibold text-rose-600 dark:text-rose-400"
                                      : isSoon
                                        ? "font-semibold text-amber-700 dark:text-amber-400"
                                        : "text-stone-600 dark:text-stone-400"
                                  }`}
                                >
                                  Hết hạn: {dateText} ·{" "}
                                  {isExpired
                                    ? "Đã hết hạn"
                                    : isSoon
                                      ? `Còn ${daysLeft} ngày (sắp hết)`
                                      : `Còn ${daysLeft} ngày`}
                                </div>
                              );
                            })() : m.trialExpiresAt ? (() => {
                              const trialDays = getRemainingDaysCount(m.trialExpiresAt);
                              return (
                                <div className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                                  Dùng thử đến {formatExpiryDateVi(m.trialExpiresAt)}
                                  {trialDays !== null
                                    ? trialDays <= 0
                                      ? " (hết hạn)"
                                      : ` (còn ${trialDays}n)`
                                    : ""}
                                </div>
                              );
                            })() : null}
                            <div className="mt-0.5 text-stone-500 dark:text-stone-400">
                              AI: {m.canUseAi ? "Bật" : "Tắt"} · GV: {m.canChatTeachers ? "Bật" : "Tắt"}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-right font-mono text-xs tabular-nums">
                            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                              {formatVnd(m.balanceVnd)}
                            </div>
                            {(m.totalDepositedVnd || 0) > 0 && (
                              <div className="mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                Đã nạp: {formatVnd(m.totalDepositedVnd)}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleOpenHistory(m)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                              >
                                <History className="h-3.5 w-3.5" />
                                <span>Lịch sử</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditor(m)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600/80 bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>Quản lý</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : subTab === "editor" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Member Picker Column */}
          <div className="lg:col-span-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Chọn thành viên cần chỉnh sửa
            </h2>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Lọc nhanh tên / email..."
                className="h-9 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div className="mt-3 max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
              {filteredMembers.map((m) => {
                const isSelected = m.uid === selectedUid;
                return (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => populateEditorFromMember(m)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-amber-600 bg-amber-50/90 dark:border-amber-500 dark:bg-amber-950/40"
                        : "border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0 text-sm font-bold text-stone-900 dark:text-stone-50">
                        <span className="truncate">
                          {resolveClearStudentName({
                            uid: m.uid,
                            displayName: m.displayName,
                            email: m.email,
                            phone: m.phone,
                            authSource: m.authSource,
                          })}
                        </span>
                        <span className="shrink-0 rounded border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1 py-0.5 font-mono text-[9px] font-semibold text-stone-600 dark:text-stone-300">
                          #{getShortStudentCode(m.uid)}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-amber-700 dark:text-amber-400">
                        {formatVnd(m.balanceVnd)}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                      {formatStudentIdentityMeta({
                        uid: m.uid,
                        email: m.email,
                        phone: m.phone,
                        authSource: m.authSource,
                      })}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-stone-600 dark:text-stone-400">
                      <span>{ROLE_LABELS[m.role]}</span>
                      <span>·</span>
                      <span>{VIP_LABELS[m.vipTier]}</span>
                      {m.isSuspended && (
                        <>
                          <span>·</span>
                          <span className="text-rose-600 dark:text-rose-400">Đã khóa</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Edit Column */}
          <div className="lg:col-span-8 space-y-5">
            {!selectedMember ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-10 text-center text-sm text-stone-500">
                Chọn một học viên bên trái để chỉnh sửa trực tiếp quyền hạn, số dư, gói VIP và mật khẩu.
              </div>
            ) : (
              <>
                {/* Controls & Wallet & VIP Card */}
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
                    <div>
                      <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-stone-900 dark:text-stone-50">
                        <span>
                          {resolveClearStudentName({
                            uid: selectedMember.uid,
                            displayName: selectedMember.displayName,
                            email: selectedMember.email,
                            phone: selectedMember.phone,
                            authSource: selectedMember.authSource,
                          })}
                        </span>
                        <span className="rounded-md border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-xs font-semibold text-stone-600 dark:text-stone-300">
                          #{getShortStudentCode(selectedMember.uid)}
                        </span>
                      </h2>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                        {selectedMember.email || "Chưa liên kết email"} · UID:{" "}
                        <span className="font-mono">{selectedMember.uid}</span> · Nguồn:{" "}
                        {authSourceLabel(selectedMember.authSource)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleOpenHistory(selectedMember)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Xem lịch sử học tập</span>
                    </button>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Tên hiển thị
                      </label>
                      <input
                        type="text"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                        maxLength={120}
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Cấp độ HSK mục tiêu
                      </label>
                      <select
                        value={formPreferredLevel}
                        onChange={(e) => setFormPreferredLevel(Number(e.target.value))}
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
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Quyền hạn (Vai trò)
                      </label>
                      <select
                        value={formRole}
                        onChange={(e) => setFormRole(e.target.value as MemberRole)}
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      >
                        <option value="student">Học viên</option>
                        <option value="vip">Thành viên VIP</option>
                        <option value="moderator">Điều phối viên</option>
                        <option value="admin">Quản trị viên</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Gói VIP
                      </label>
                      <select
                        value={formVipTier}
                        onChange={(e) => {
                          const nextTier = e.target.value as VipTier;
                          setFormVipTier(nextTier);
                          if (
                            (nextTier === "vip1" ||
                              nextTier === "vip2" ||
                              nextTier === "vip3" ||
                              nextTier === "vip_month") &&
                            !formVipExpiresAt
                          ) {
                            setFormVipExpiresAt(addDaysToIsoDate(30));
                          } else if (nextTier === "vip_year" && !formVipExpiresAt) {
                            setFormVipExpiresAt(addDaysToIsoDate(365));
                          } else if (nextTier === "free" || nextTier === "vip_lifetime") {
                            setFormVipExpiresAt("");
                          }
                        }}
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      >
                        <option value="free">Miễn phí</option>
                        <option value="vip1">VIP 1 (59.000₫/1t · 149.000₫/3t · HSK 1–2)</option>
                        <option value="vip2">VIP 2 (129.000₫/1t · 329.000₫/3t · HSK 1–4 + Nghe &amp; Đọc)</option>
                        <option value="vip3">VIP 3 (199.000₫/1t · 489.000₫/3t · Mở toàn bộ HSK 1–9)</option>
                        <option value="vip_lifetime">VIP Vĩnh viễn (999.000₫ · Trọn đời)</option>
                        <option value="vip_month">VIP Tháng (cũ)</option>
                        <option value="vip_year">VIP Năm (cũ)</option>
                      </select>
                    </div>

                    {formVipTier === "vip_lifetime" && (
                      <div className="sm:col-span-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                        Gói VIP Vĩnh viễn không có ngày hết hạn (sử dụng trọn đời HSK 1–9 &amp; Lớp học Giáo viên 1-1).
                      </div>
                    )}

                    {formVipTier !== "free" && formVipTier !== "vip_lifetime" && (
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                          Ngày hết hạn VIP
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 min-w-[180px]">
                            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                            <input
                              type="date"
                              value={formVipExpiresAt}
                              onChange={(e) => setFormVipExpiresAt(e.target.value)}
                              className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setFormVipExpiresAt(addDaysToIsoDate(30))}
                            className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 px-3 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            +30 ngày
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormVipExpiresAt(addDaysToIsoDate(90))}
                            className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 px-3 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            +90 ngày
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormVipExpiresAt(addDaysToIsoDate(365))}
                            className="h-10 rounded-xl border border-stone-300 dark:border-stone-700 px-3 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            +1 năm
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Balance / Wallet Section */}
                    <div className="sm:col-span-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300">
                          <Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <span>Số dư ví (VNĐ)</span>
                        </label>
                        <span className="font-mono text-sm font-bold tabular-nums text-amber-700 dark:text-amber-400">
                          {formatVnd(Number(formBalanceVnd || 0))}
                        </span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={1000000000}
                        step={1000}
                        value={formBalanceVnd}
                        onChange={(e) => setFormBalanceVnd(e.target.value)}
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 font-mono text-sm tabular-nums text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      />
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {[50000, 100000, 500000, -50000].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() => handleAdjustBalanceQuick(delta)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                              delta > 0
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
                            }`}
                          >
                            {delta > 0 ? `+${formatVnd(delta)}` : formatVnd(delta)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Permission Toggles */}
                    <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                        <span className="flex items-center gap-2 text-xs font-medium text-stone-800 dark:text-stone-200">
                          <Ban className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                          <span>Tạm khóa TK</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={formIsSuspended}
                          onChange={(e) => setFormIsSuspended(e.target.checked)}
                          className="h-4 w-4 accent-rose-600"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                        <span className="flex items-center gap-2 text-xs font-medium text-stone-800 dark:text-stone-200">
                          <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <span>Dùng tính năng AI</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={formCanUseAi}
                          onChange={(e) => setFormCanUseAi(e.target.checked)}
                          className="h-4 w-4 accent-amber-600"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                        <span className="flex items-center gap-2 text-xs font-medium text-stone-800 dark:text-stone-200">
                          <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                          <span>Chat Giáo viên AI</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={formCanChatTeachers}
                          onChange={(e) => setFormCanChatTeachers(e.target.checked)}
                          className="h-4 w-4 accent-teal-600"
                        />
                      </label>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Ghi chú quản trị nội bộ (tối đa 500 ký tự)
                      </label>
                      <textarea
                        value={formAdminNote}
                        onChange={(e) => setFormAdminNote(e.target.value)}
                        rows={2}
                        maxLength={500}
                        placeholder="Ví dụ: Đã xác nhận chuyển khoản VIP năm ngày..."
                        className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveControls()}
                      disabled={savingControls}
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber-600 px-5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                    >
                      {savingControls ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>Lưu thay đổi quyền hạn, VIP & số dư</span>
                    </button>
                  </div>
                </div>

                {/* Password Reset Card */}
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-base font-bold text-stone-900 dark:text-stone-50">
                      Đặt lại mật khẩu thành viên
                    </h3>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    Mật khẩu mới được mã hóa an toàn trên máy chủ và không lưu dưới dạng văn bản thuần. Các phiên đăng nhập tự động trên thiết bị cũ sẽ bị thu hồi.
                    {selectedMember.authSource === "google" && (
                      <span className="mt-1 block text-amber-800 dark:text-amber-300">
                        Lưu ý: Với tài khoản đăng nhập bằng Google, thao tác này chỉ đặt/đổi mật khẩu đăng nhập nội bộ của ứng dụng, không thay đổi mật khẩu tài khoản Google của người dùng.
                      </span>
                    )}
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Mật khẩu mới (6–128 ký tự)
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Nhập mật khẩu mới..."
                          className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-3 pr-10 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                          aria-label="Hiện/ẩn mật khẩu"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
                        Xác nhận mật khẩu mới
                      </label>
                      <input
                        type={showPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        placeholder="Nhập lại mật khẩu mới..."
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleResetPassword()}
                      disabled={savingPassword || newPassword.length < 6}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-800 bg-stone-900 px-5 text-sm font-semibold text-white transition hover:bg-stone-800 dark:border-stone-600 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white disabled:opacity-50"
                    >
                      {savingPassword ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      <span>Cập nhật mật khẩu</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : subTab === "database" ? (
        <AdminUsersDatabasePanel
          getAdminToken={getAdminToken}
          onToast={handleDbToast}
          onChanged={handleChildChanged}
        />
      ) : subTab === "topups" ? (
        <AdminTopUpsPanel
          getAdminToken={getAdminToken}
          onToast={showToast}
          onChanged={handleChildChanged}
        />
      ) : subTab === "inbox" ? (
        <AdminSupportInboxPanel
          getAdminToken={getAdminToken}
          onUnreadChange={handleUnreadInboxChange}
        />
      ) : (
        /* Audit Log Sub-tab */
        <div className="overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
          <div className="border-b border-stone-200 dark:border-stone-800 px-5 py-4">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">
              Nhật ký thay đổi quản trị (không thể chỉnh sửa)
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Ghi lại toàn bộ thay đổi về quyền hạn, gói VIP, số dư ví và thao tác đặt lại mật khẩu.
            </p>
          </div>
          <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
            {auditLogs.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-stone-500">
                Chưa có bản ghi nhật ký quản trị nào.
              </div>
            ) : (
              auditLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-stone-900 dark:text-stone-100">
                        {entry.targetName}
                      </span>
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        · {ACTION_LABELS[entry.action]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-300">
                      {entry.summaryVi}
                    </p>
                  </div>
                  <div className="shrink-0 text-xs text-stone-500 dark:text-stone-400 sm:text-right">
                    <div className="font-mono tabular-nums">{formatDateTime(entry.createdAt)}</div>
                    <div className="truncate max-w-[200px]">{entry.actorEmail}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Learning History Modal */}
      {historyMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setHistoryMember(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Lịch sử học tập chi tiết</span>
                </div>
                <h3 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold text-stone-900 dark:text-stone-50">
                  <span>
                    {resolveClearStudentName({
                      uid: historyMember.uid,
                      displayName: historyMember.displayName,
                      email: historyMember.email,
                      phone: historyMember.phone,
                      authSource: historyMember.authSource,
                    })}
                  </span>
                  <span className="rounded-md border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-xs font-semibold text-stone-600 dark:text-stone-300">
                    #{getShortStudentCode(historyMember.uid)}
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                  {historyMember.email || historyMember.uid} · HSK {historyMember.preferredLevel} · Cấp {historyMember.userLevel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryMember(null)}
                className="rounded-lg border border-stone-200 dark:border-stone-700 p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                aria-label="Đóng lịch sử"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {historyLoading ? (
              <div className="flex items-center justify-center py-12 text-sm text-stone-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
                <span>Đang tải lịch sử học tập...</span>
              </div>
            ) : historyError ? (
              <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                {historyError}
              </div>
            ) : historyData ? (
              <div className="mt-5 space-y-6">
                {/* Summary Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: "Phút học", value: `${historyData.studyMinutes}p` },
                    { label: "Bài tập", value: historyData.exercisesCount },
                    { label: "Bài thi", value: historyData.examsCount },
                    {
                      label: "Tỉ lệ điền từ",
                      value:
                        historyData.drillTotal > 0
                          ? `${Math.round((historyData.drillCorrect / historyData.drillTotal) * 100)}%`
                          : "—",
                    },
                    { label: "Từ đã thuộc", value: historyData.masteredWordsCount },
                    { label: "Chữ đã viết", value: historyData.writtenCharsCount },
                    { label: "Nghe / Nói", value: `${historyData.listenedCount} / ${historyData.spokenCount}` },
                    { label: "Hội thoại / Tự tạo", value: `${historyData.dialoguesCount} / ${historyData.customWordsCount}` },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3"
                    >
                      <div className="text-[11px] text-stone-500 dark:text-stone-400">
                        {item.label}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold tabular-nums text-stone-900 dark:text-stone-100">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Daily Activity */}
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Hoạt động theo ngày (gần nhất)
                  </h4>
                  {Object.keys(historyData.dailyActivity).length === 0 ? (
                    <p className="text-xs text-stone-500">Chưa có dữ liệu hoạt động theo ngày.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 text-stone-500">
                            <th className="px-3 py-2">Ngày</th>
                            <th className="px-3 py-2 text-right">Phút học</th>
                            <th className="px-3 py-2 text-right">Bài tập</th>
                            <th className="px-3 py-2 text-right">Bài thi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                          {Object.entries(historyData.dailyActivity)
                            .sort((a, b) => b[0].localeCompare(a[0]))
                            .slice(0, 14)
                            .map(([day, row]) => (
                              <tr key={day}>
                                <td className="px-3 py-2 font-mono">{day}</td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {row?.minutes || 0}p
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {row?.exercises || 0}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {row?.exams || 0}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Exam Attempts */}
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Kết quả các kỳ thi / bài kiểm tra
                  </h4>
                  {Object.keys(historyData.examAttempts).length === 0 ? (
                    <p className="text-xs text-stone-500">Chưa có bài thi nào được ghi nhận.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {Object.entries(historyData.examAttempts).map(([examId, raw]) => {
                        const obj = (raw && typeof raw === "object" ? raw : {}) as {
                          bestScore?: number;
                          totalQuestions?: number;
                          attemptsCount?: number;
                        };
                        return (
                          <div
                            key={examId}
                            className="flex items-center justify-between rounded-xl border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-stone-800 dark:text-stone-200 truncate">
                              {examId}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                              {obj.bestScore ?? 0}/{obj.totalQuestions ?? "?"}
                              {obj.attemptsCount ? ` (${obj.attemptsCount} lượt)` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Member Audit Logs */}
                {historyData.auditLogs.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                      Lịch sử chỉnh sửa quản trị của học viên này
                    </h4>
                    <div className="space-y-1.5">
                      {historyData.auditLogs.slice(0, 10).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs"
                        >
                          <span className="text-stone-700 dark:text-stone-300">
                            {log.summaryVi}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-stone-500">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
