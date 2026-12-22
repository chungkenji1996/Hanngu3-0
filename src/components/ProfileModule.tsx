import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Headphones,
  History,
  KeyRound,
  Link as LinkIcon,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  Moon,
  Pencil,
  PenTool,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  Upload,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { type AppUser } from "../contexts/AuthContext";
import { DIALOGUE_SCENARIOS, HSK_LEVELS_META } from "../data/hskCurriculum";
import { LISTENING_PASSAGES } from "../data/listening";
import {
  buildInviteShareUrl,
  computeEntryOnlineStatus,
  loadPublicShareConfig,
  type LeaderboardResponse,
  type PublicShareConfig,
} from "../services/communitySync";
import {
  AppSection,
  HSKLevel,
  LeaderboardEntry,
  LearningProgress,
  StudentVipStatusResponse,
  VocabWord,
} from "../types/hsk";
import {
  AVATAR_PRESETS,
  compressAvatarFile,
  isValidAvatarValue,
  resolveAvatarUrl,
} from "../utils/avatar";
import {
  computeHskXpProgression,
  computeUserLevelSummary,
  getLocalDateKey,
  getMaxUnlockedHskLevel,
  getPendingRemedialParts,
  getUnlockBlockerForNextLevel,
  HSK_XP_REQUIREMENTS,
  isLevelUpExamPassed,
  LEVEL_UP_PASS_PERCENT,
} from "../utils/levelSystem";
import {
  getProfileFrameForLevel,
  PROFILE_FRAME_TIERS,
} from "../utils/profileFrames";
import {
  COVER_PRESETS,
  compressCoverFile,
  loadProfileCover,
  resolveProfileCover,
  saveProfileCover,
} from "../utils/profileCover";
import {
  ACHIEVEMENT_MILESTONE_THEMES,
  computeAchievementMilestone,
  type AchievementMilestoneTheme,
} from "../utils/achievementThemes";
import {
  getDailySessionTotalActions,
  type DailySessionLog,
} from "../utils/dailySession";
import {
  createPortableBackupBundle,
  encodePortableBackupCode,
  getLastBackupAt,
  markLastBackupAt,
  type PortableBackupBundle,
} from "../utils/accountVault";
import { useAppTheme } from "../utils/theme";
import {
  TRIAL_LIMITS,
  VIP_TIER_LABELS,
  formatRemainingTimeVi,
  formatVnd,
  getRemainingDaysCount,
  getRemainingDaysPercent,
  getVipAccessRank,
  isTrialCurrentlyActive,
} from "../utils/vipPlans";

interface ProfileModuleProps {
  user: AppUser;
  selectedLevel: HSKLevel;
  progress: LearningProgress;
  words: VocabWord[];
  customWords?: VocabWord[];
  authBusy: boolean;
  hasLegacyData?: boolean;
  onImportLegacyData?: () => void;
  onSelectLevel: (level: HSKLevel) => void;
  onNavigateSection: (section: AppSection) => void;
  onOpenLevelUpExam?: (level: HSKLevel, mode?: "levelup" | "remedial") => void;
  onResetProgress: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  onUpdateProfile: (updates: {
    displayName?: string;
    photoURL?: string | null;
    email?: string;
    phone?: string;
    birthDate?: string;
    address?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onUpdateRecoveryCode: (
    currentPassword: string,
    newRecoveryCode: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onVerifyRecoveryCode: (
    recoveryCode: string
  ) => Promise<{ ok: true; valid: boolean; message: string } | { ok: false; error: string }>;
  onLinkGooglePassword?: (params: {
    newPassword: string;
    currentPassword?: string;
    recoveryCode?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onBuildBackupBundle?: () => Promise<PortableBackupBundle | null>;
  communityData?: LeaderboardResponse | null;
  communityLoading?: boolean;
  onRefreshCommunity?: () => Promise<void> | void;
  onConnectFriend?: (params: {
    inviteCode?: string;
    targetUid?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDisconnectFriend?: (targetUid: string) => Promise<void> | void;
  onSaveCustomShareUrl?: (
    shareUrl: string
  ) => Promise<{ ok: true; config: PublicShareConfig } | { ok: false; error: string }>;
  onShowToast?: (message: string) => void;
  dailySession?: DailySessionLog;
  yesterdayActionsCount?: number;
  onOpenDailyRecap?: () => void;
  onOpenPreviousDayReview?: () => void;
  activeTheme?: AchievementMilestoneTheme;
  isFrameSyncedTheme?: boolean;
  onSelectThemeTier?: (tier: number | null) => void;
  firebaseEmailPasswordEnabled?: boolean | null;
  vipStatus?: StudentVipStatusResponse | null;
  isOwnerAdmin?: boolean;
  isAdminUnlockAll?: boolean;
  maxUnlockedLevelOverride?: HSKLevel;
  onOpenVipModal?: () => void;
}

type ProfileSectionFilter =
  | "overview"
  | "progress"
  | "roadmap"
  | "security"
  | "community";
type ChartMetricMode = "minutes" | "tasks";

const DAILY_MINUTE_GOAL = 15;
const DAILY_KNOWLEDGE_GOAL = 10;
const VI_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function formatViDate(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatPresenceLabel(entry: LeaderboardEntry): {
  isOnline: boolean;
  label: string;
} {
  const isOnline = computeEntryOnlineStatus(entry);
  if (isOnline) {
    return { isOnline: true, label: "Online" };
  }
  const refIso = entry.lastActiveAt || entry.updatedAt;
  const ts = refIso ? Date.parse(refIso) : 0;
  if (!Number.isFinite(ts) || ts <= 0) {
    return { isOnline: false, label: "Offline" };
  }
  const diffMs = Math.max(0, Date.now() - ts);
  if (diffMs < 3_600_000) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return { isOnline: false, label: `Offline · ${mins}p trước` };
  }
  if (diffMs < 86_400_000) {
    const hours = Math.floor(diffMs / 3_600_000);
    return { isOnline: false, label: `Offline · ${hours}g trước` };
  }
  if (diffMs < 2_592_000_000) {
    const days = Math.floor(diffMs / 86_400_000);
    return { isOnline: false, label: `Offline · ${days} ngày trước` };
  }
  return { isOnline: false, label: "Offline" };
}

function generateSuggestedRecoveryCode(): string {
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const a = letters[Math.floor(Math.random() * letters.length)];
  const b = letters[Math.floor(Math.random() * letters.length)];
  return `HSK-${digits}-${a}${b}`;
}

function computeStudyStreak(
  dailyActivity?: Record<string, { minutes: number; exercises: number; exams: number }>
): number {
  if (!dailyActivity) return 0;
  const hasDayActivity = (date: Date) => {
    const key = getLocalDateKey(date);
    const entry = dailyActivity[key];
    return Boolean(
      entry && (entry.minutes > 0 || entry.exercises > 0 || entry.exams > 0)
    );
  };

  const cursor = new Date();
  if (!hasDayActivity(cursor)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!hasDayActivity(cursor)) return 0;
  }

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    if (!hasDayActivity(cursor)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export default function ProfileModule({
  user,
  selectedLevel,
  progress,
  words,
  customWords,
  authBusy,
  hasLegacyData,
  onImportLegacyData,
  onSelectLevel,
  onNavigateSection,
  onOpenLevelUpExam,
  onResetProgress,
  onSwitchAccount,
  onSignOut,
  onUpdateProfile,
  onChangePassword,
  onUpdateRecoveryCode,
  onVerifyRecoveryCode,
  onLinkGooglePassword,
  onBuildBackupBundle,
  communityData,
  communityLoading,
  onRefreshCommunity,
  onConnectFriend,
  onDisconnectFriend,
  onSaveCustomShareUrl,
  onShowToast,
  dailySession,
  yesterdayActionsCount = 0,
  onOpenDailyRecap,
  onOpenPreviousDayReview,
  activeTheme,
  isFrameSyncedTheme = true,
  onSelectThemeTier,
  firebaseEmailPasswordEnabled = null,
  vipStatus = null,
  isOwnerAdmin = false,
  isAdminUnlockAll = false,
  maxUnlockedLevelOverride,
  onOpenVipModal,
}: ProfileModuleProps) {
  const [theme, , toggleTheme] = useAppTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [sectionFilter, setSectionFilter] = useState<ProfileSectionFilter>("overview");
  const [showFrameGallery, setShowFrameGallery] = useState(false);
  const [chartMetric, setChartMetric] = useState<ChartMetricMode>("minutes");

  // Community & Sharing state
  const [communityTab, setCommunityTab] = useState<"all" | "friends">("all");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectingUid, setConnectingUid] = useState<string | null>(null);
  const [connectFeedback, setConnectFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [copiedInviteCode, setCopiedInviteCode] = useState(false);
  const [shareConfig, setShareConfig] = useState<PublicShareConfig | null>(null);
  const [checkingShareUrl, setCheckingShareUrl] = useState(false);
  const [customShareUrlInput, setCustomShareUrlInput] = useState("");
  const [savingCustomShareUrl, setSavingCustomShareUrl] = useState(false);
  const [customShareError, setCustomShareError] = useState<string | null>(null);
  const [showCustomUrlForm, setShowCustomUrlForm] = useState(false);
  const [communitySearchQuery, setCommunitySearchQuery] = useState("");
  const refreshCommunityRef = useRef(onRefreshCommunity);
  refreshCommunityRef.current = onRefreshCommunity;

  useEffect(() => {
    let active = true;
    void loadPublicShareConfig().then((cfg) => {
      if (active && cfg) {
        setShareConfig(cfg);
        if (cfg.customShareUrl) {
          setCustomShareUrlInput(cfg.customShareUrl);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (sectionFilter === "community") {
      void refreshCommunityRef.current?.();
      void loadPublicShareConfig(true).then((cfg) => {
        if (cfg) {
          setShareConfig(cfg);
          if (cfg.customShareUrl) {
            setCustomShareUrlInput(cfg.customShareUrl);
          }
        }
      });
    }
  }, [sectionFilter]);

  const [displayNameInput, setDisplayNameInput] = useState(user.displayName);
  const [avatarValue, setAvatarValue] = useState<string>(user.photoURL || "");
  const [coverValue, setCoverValue] = useState<string>(() => loadProfileCover(user.uid));
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [coverProcessing, setCoverProcessing] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarProcessing, setAvatarProcessing] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const todayKey = getLocalDateKey(new Date());
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);

  // Contact & Personal info state
  const [emailInput, setEmailInput] = useState(user.email || "");
  const [phoneInput, setPhoneInput] = useState(user.phone || "");
  const [birthDateInput, setBirthDateInput] = useState(user.birthDate || "");
  const [addressInput, setAddressInput] = useState(user.address || "");
  const [contactSaving, setContactSaving] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Change password state
  const [pwCurrentInput, setPwCurrentInput] = useState("");
  const [pwNewInput, setPwNewInput] = useState("");
  const [pwConfirmInput, setPwConfirmInput] = useState("");
  const [showPwCurrent, setShowPwCurrent] = useState(false);
  const [showPwNew, setShowPwNew] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Recovery code state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newRecoveryCode, setNewRecoveryCode] = useState("");
  const [confirmRecoveryCode, setConfirmRecoveryCode] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewRecovery, setShowNewRecovery] = useState(false);
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [copiedSuggested, setCopiedSuggested] = useState(false);
  const [recoveryFeedback, setRecoveryFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [verifyCodeInput, setVerifyCodeInput] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    text: string;
  } | null>(null);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [backupExportBusy, setBackupExportBusy] = useState(false);
  const [backupCodeBusy, setBackupCodeBusy] = useState(false);
  const [copiedBackupCode, setCopiedBackupCode] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    getLastBackupAt(user.uid)
  );

  // Google account backup password setup state
  const [linkPwInput, setLinkPwInput] = useState("");
  const [linkPwConfirm, setLinkPwConfirm] = useState("");
  const [linkPwRecovery, setLinkPwRecovery] = useState("");
  const [showLinkPw, setShowLinkPw] = useState(false);
  const [linkPwSaving, setLinkPwSaving] = useState(false);
  const [linkPwFeedback, setLinkPwFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setLastBackupAt(getLastBackupAt(user.uid));
  }, [user.uid]);

  useEffect(() => {
    setDisplayNameInput(user.displayName);
    setAvatarValue(user.photoURL || "");
    setAvatarImgFailed(false);
  }, [user.displayName, user.photoURL]);

  useEffect(() => {
    setCoverValue(loadProfileCover(user.uid));
    setCoverImgFailed(false);
  }, [user.uid]);

  useEffect(() => {
    setEmailInput(user.email || "");
    setPhoneInput(user.phone || "");
    setBirthDateInput(user.birthDate || "");
    setAddressInput(user.address || "");
  }, [user.email, user.phone, user.birthDate, user.address]);

  const localLevelSummary = useMemo(
    () => computeUserLevelSummary(progress),
    [progress]
  );

  const profileFrameInfo = useMemo(
    () => getProfileFrameForLevel(localLevelSummary.level),
    [localLevelSummary.level]
  );
  const activeFrame = profileFrameInfo.current;
  const nextFrame = profileFrameInfo.next;

  const hasAdminUnlockAll = isOwnerAdmin || isAdminUnlockAll;

  const maxUnlockedLevel = useMemo<HSKLevel>(() => {
    if (maxUnlockedLevelOverride) return maxUnlockedLevelOverride;
    if (hasAdminUnlockAll) return 9;
    return getMaxUnlockedHskLevel(progress);
  }, [maxUnlockedLevelOverride, hasAdminUnlockAll, progress]);

  const activeHskXp = useMemo(
    () => computeHskXpProgression(localLevelSummary.totalXp, selectedLevel),
    [localLevelSummary.totalXp, selectedLevel]
  );

  const effectiveStudyLevel: HSKLevel =
    selectedLevel <= maxUnlockedLevel ? selectedLevel : maxUnlockedLevel;

  const blocker = useMemo(
    () => getUnlockBlockerForNextLevel(progress, localLevelSummary.totalXp),
    [progress, localLevelSummary.totalXp]
  );

  const streakDays = useMemo(
    () => computeStudyStreak(progress.dailyActivity),
    [progress.dailyActivity]
  );

  const weekDays = useMemo(() => {
    const now = new Date();
    const list: Array<{
      key: string;
      weekdayLabel: string;
      dayNum: number;
      monthNum: number;
      minutes: number;
      exercises: number;
      exams: number;
      tasks: number;
      xpScore: number;
      isToday: boolean;
    }> = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const key = getLocalDateKey(d);
      const act = progress.dailyActivity?.[key];
      const minutes = Math.max(0, Math.round(Number(act?.minutes || 0)));
      const exercises = Math.max(0, Math.round(Number(act?.exercises || 0)));
      const exams = Math.max(0, Math.round(Number(act?.exams || 0)));
      const tasks = exercises + exams;
      // XP strictly from exercises and exams, NOT minutes online
      const xpScore = exercises * 5 + exams * 50;
      list.push({
        key,
        weekdayLabel: VI_WEEKDAYS[d.getDay()],
        dayNum: d.getDate(),
        monthNum: d.getMonth() + 1,
        minutes,
        exercises,
        exams,
        tasks,
        xpScore,
        isToday: offset === 0,
      });
    }
    return list;
  }, [progress.dailyActivity]);

  const selectedDayInfo =
    weekDays.find((d) => d.key === selectedDayKey) || weekDays[weekDays.length - 1];
  const todayInfo = weekDays[weekDays.length - 1];
  const todayMinutes = todayInfo?.minutes || 0;
  const todayKnowledge = todayInfo?.tasks || 0;
  const timeGoalPct = Math.min(
    100,
    Math.round((todayMinutes / DAILY_MINUTE_GOAL) * 100)
  );
  const knowledgeGoalPct = Math.min(
    100,
    Math.round((todayKnowledge / DAILY_KNOWLEDGE_GOAL) * 100)
  );
  const dailyGoalPct = Math.round((timeGoalPct + knowledgeGoalPct) / 2);

  const maxChartValue = useMemo(() => {
    const values = weekDays.map((d) =>
      chartMetric === "minutes" ? d.minutes : d.tasks
    );
    return Math.max(chartMetric === "minutes" ? 15 : 5, ...values);
  }, [weekDays, chartMetric]);

  const resolvedAvatarSrc = resolveAvatarUrl(avatarValue);
  const userInitial = (
    displayNameInput.trim().charAt(0) ||
    user.displayName.charAt(0) ||
    "H"
  ).toUpperCase();

  const applyAvatarImmediately = async (nextAvatar: string, successLabel: string) => {
    setProfileFeedback(null);
    setAvatarImgFailed(false);
    setAvatarValue(nextAvatar);
    setProfileSaving(true);
    try {
      const res = await onUpdateProfile({ photoURL: nextAvatar });
      if (!res.ok) {
        setProfileFeedback({ type: "error", text: res.error });
        setAvatarValue(user.photoURL || "");
        return;
      }
      setProfileFeedback({ type: "success", text: successLabel });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setProfileFeedback(null);
    setAvatarProcessing(true);
    try {
      const compressedDataUrl = await compressAvatarFile(file);
      await applyAvatarImmediately(
        compressedDataUrl,
        "Đã cập nhật ảnh đại diện từ thiết bị của bạn."
      );
    } catch (err) {
      setProfileFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể xử lý tệp ảnh đã chọn.",
      });
    } finally {
      setAvatarProcessing(false);
    }
  };

  const applyCoverImmediately = (nextCover: string, successLabel: string) => {
    setProfileFeedback(null);
    setCoverImgFailed(false);
    setCoverValue(nextCover);
    saveProfileCover(user.uid, nextCover);
    setProfileFeedback({ type: "success", text: successLabel });
  };

  const handleCoverFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setProfileFeedback(null);
    setCoverProcessing(true);
    try {
      const compressedDataUrl = await compressCoverFile(file);
      applyCoverImmediately(
        compressedDataUrl,
        "Đã cập nhật hình nền đại diện từ thiết bị của bạn."
      );
    } catch (err) {
      setProfileFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể xử lý ảnh nền đã chọn.",
      });
    } finally {
      setCoverProcessing(false);
    }
  };

  const handleApplyCustomUrl = async () => {
    const clean = customUrlInput.trim();
    if (!clean.startsWith("https://") || !isValidAvatarValue(clean)) {
      setProfileFeedback({
        type: "error",
        text: "Vui lòng nhập đường dẫn ảnh bắt đầu bằng https:// và không chứa khoảng trắng.",
      });
      return;
    }
    await applyAvatarImmediately(clean, "Đã cập nhật ảnh đại diện theo liên kết.");
    setCustomUrlInput("");
    setShowUrlInput(false);
  };

  const handleSaveDisplayName = async (e: FormEvent) => {
    e.preventDefault();
    const clean = displayNameInput.trim();
    if (!clean) {
      setProfileFeedback({
        type: "error",
        text: "Họ và tên hiển thị không được để trống.",
      });
      return;
    }
    setProfileFeedback(null);
    setProfileSaving(true);
    try {
      const res = await onUpdateProfile({ displayName: clean });
      if (!res.ok) {
        setProfileFeedback({ type: "error", text: res.error });
        return;
      }
      setProfileFeedback({
        type: "success",
        text: "Đã lưu tên hiển thị mới vào hồ sơ.",
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSubmitRecoveryCode = async (e: FormEvent) => {
    e.preventDefault();
    setRecoveryFeedback(null);

    if (!currentPassword) {
      setRecoveryFeedback({
        type: "error",
        text: "Vui lòng nhập mật khẩu hiện tại để xác thực quyền thay đổi.",
      });
      return;
    }
    if (newRecoveryCode.trim().length < 4 || newRecoveryCode.trim().length > 64) {
      setRecoveryFeedback({
        type: "error",
        text: "Mã bảo mật khôi phục cần dài từ 4 đến 64 ký tự.",
      });
      return;
    }
    if (newRecoveryCode.trim() !== confirmRecoveryCode.trim()) {
      setRecoveryFeedback({
        type: "error",
        text: "Mã bảo mật xác nhận chưa trùng khớp.",
      });
      return;
    }

    setRecoverySaving(true);
    try {
      const res = await onUpdateRecoveryCode(currentPassword, newRecoveryCode.trim());
      if (!res.ok) {
        setRecoveryFeedback({ type: "error", text: res.error });
        return;
      }
      setCurrentPassword("");
      setNewRecoveryCode("");
      setConfirmRecoveryCode("");
      setVerifyResult(null);
      setRecoveryFeedback({
        type: "success",
        text: "Đã cập nhật Mã bảo mật khôi phục mới. Hãy lưu giữ mã này để dùng khi quên mật khẩu.",
      });
    } finally {
      setRecoverySaving(false);
    }
  };

  const handleSaveContactProfile = async (e: FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    const cleanEmail = emailInput.trim();
    const cleanPhone = phoneInput.trim();
    const cleanBirth = birthDateInput.trim();
    const cleanAddr = addressInput.trim();

    if (user.provider === "password" && !cleanEmail && !cleanPhone) {
      setContactFeedback({
        type: "error",
        text: "Cần giữ lại ít nhất Gmail / Email hoặc Số điện thoại để đăng nhập tài khoản.",
      });
      return;
    }

    setContactSaving(true);
    try {
      const res = await onUpdateProfile({
        email: cleanEmail,
        phone: cleanPhone,
        birthDate: cleanBirth,
        address: cleanAddr,
      });
      if (!res.ok) {
        setContactFeedback({ type: "error", text: res.error });
        return;
      }
      setContactFeedback({
        type: "success",
        text: "Đã lưu thông tin Gmail, số điện thoại, ngày sinh và nơi ở vào tài khoản.",
      });
    } finally {
      setContactSaving(false);
    }
  };

  const handleSubmitChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);

    if (!pwCurrentInput) {
      setPwFeedback({
        type: "error",
        text: "Vui lòng nhập mật khẩu hiện tại.",
      });
      return;
    }
    if (pwNewInput.length < 6 || pwNewInput.length > 128) {
      setPwFeedback({
        type: "error",
        text: "Mật khẩu mới cần dài từ 6 đến 128 ký tự.",
      });
      return;
    }
    if (pwNewInput !== pwConfirmInput) {
      setPwFeedback({
        type: "error",
        text: "Mật khẩu mới nhập lại chưa trùng khớp.",
      });
      return;
    }

    setPwSaving(true);
    try {
      const res = await onChangePassword(pwCurrentInput, pwNewInput);
      if (!res.ok) {
        setPwFeedback({ type: "error", text: res.error });
        return;
      }
      setPwCurrentInput("");
      setPwNewInput("");
      setPwConfirmInput("");
      setPwFeedback({
        type: "success",
        text: "Đã thay đổi mật khẩu thành công. Lần đăng nhập sau hãy sử dụng mật khẩu mới.",
      });
    } finally {
      setPwSaving(false);
    }
  };

  const handleVerifyCurrentCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyCodeInput.trim()) {
      setVerifyResult({
        valid: false,
        text: "Vui lòng nhập mã bảo mật bạn đang nhớ để kiểm tra.",
      });
      return;
    }
    setVerifyBusy(true);
    setVerifyResult(null);
    try {
      const res = await onVerifyRecoveryCode(verifyCodeInput.trim());
      if (!res.ok) {
        setVerifyResult({ valid: false, text: res.error });
        return;
      }
      setVerifyResult({ valid: res.valid, text: res.message });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCopySuggestedCode = async () => {
    const val = newRecoveryCode.trim();
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedSuggested(true);
      setTimeout(() => setCopiedSuggested(false), 1800);
    } catch {
      // ignore
    }
  };

  const resolveBackupBundle = async (): Promise<PortableBackupBundle | null> => {
    if (onBuildBackupBundle) {
      const built = await onBuildBackupBundle();
      if (built) return built;
    }
    return createPortableBackupBundle(
      user.uid,
      progress,
      customWords,
      selectedLevel
    );
  };

  const handleDownloadPortableBackup = async () => {
    const canExport = user.provider === "password" || Boolean(user.hasLinkedPassword);
    if (!canExport || backupExportBusy) return;
    setBackupExportBusy(true);
    try {
      const bundle = await resolveBackupBundle();
      if (!bundle) {
        onShowToast?.(
          "Không tìm thấy dữ liệu két an toàn trên thiết bị để sao lưu."
        );
        return;
      }
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName = (user.displayName || "hsk30")
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .slice(0, 32);
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `hsk30_backup_${safeName}_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const savedIso = markLastBackupAt(user.uid);
      setLastBackupAt(savedIso);
      onShowToast?.(
        "Đã tải tệp sao lưu tài khoản & tiến trình (.json) về thiết bị."
      );
    } catch {
      onShowToast?.("Không thể tạo tệp sao lưu lúc này.");
    } finally {
      setBackupExportBusy(false);
    }
  };

  const handleCopyPortableBackupCode = async () => {
    const canExport = user.provider === "password" || Boolean(user.hasLinkedPassword);
    if (!canExport || backupCodeBusy) return;
    setBackupCodeBusy(true);
    try {
      const bundle = await resolveBackupBundle();
      if (!bundle) {
        onShowToast?.(
          "Không tìm thấy dữ liệu tài khoản để tạo mã sao lưu."
        );
        return;
      }
      const code = encodePortableBackupCode(bundle);
      await navigator.clipboard.writeText(code);
      const savedIso = markLastBackupAt(user.uid);
      setLastBackupAt(savedIso);
      setCopiedBackupCode(true);
      window.setTimeout(() => setCopiedBackupCode(false), 2600);
      onShowToast?.(
        "Đã sao chép Mã sao lưu chuyển máy (HSK30-BK2). Hãy lưu vào ghi chú để khôi phục khi đổi thiết bị."
      );
    } catch {
      onShowToast?.("Không thể sao chép mã sao lưu — hãy dùng nút Tải tệp (.json).");
    } finally {
      setBackupCodeBusy(false);
    }
  };

  const handleLinkGooglePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onLinkGooglePassword || linkPwSaving) return;
    setLinkPwFeedback(null);

    if (linkPwInput.length < 6 || linkPwInput.length > 128) {
      setLinkPwFeedback({
        type: "error",
        text: "Mật khẩu dự phòng cần dài từ 6 đến 128 ký tự.",
      });
      return;
    }
    if (linkPwInput !== linkPwConfirm) {
      setLinkPwFeedback({
        type: "error",
        text: "Mật khẩu nhập lại chưa trùng khớp.",
      });
      return;
    }
    const cleanRecovery = linkPwRecovery.trim();
    if (cleanRecovery && (cleanRecovery.length < 4 || cleanRecovery.length > 64)) {
      setLinkPwFeedback({
        type: "error",
        text: "Mã bảo mật khôi phục (nếu nhập) cần dài từ 4 đến 64 ký tự.",
      });
      return;
    }

    setLinkPwSaving(true);
    try {
      const res = await onLinkGooglePassword({
        newPassword: linkPwInput,
        recoveryCode: cleanRecovery || undefined,
      });
      if (!res.ok) {
        setLinkPwFeedback({ type: "error", text: res.error });
        return;
      }
      setLinkPwInput("");
      setLinkPwConfirm("");
      setLinkPwRecovery("");
      setLinkPwFeedback({
        type: "success",
        text: `Đã lưu mật khẩu cho email ${user.email || "Google"}. Từ nay bạn có thể đăng nhập bằng Google hoặc Email + Mật khẩu với cùng 1 dữ liệu.`,
      });
      onShowToast?.(
        "Đã thêm mật khẩu đăng nhập dự phòng cho tài khoản Google của bạn."
      );
    } finally {
      setLinkPwSaving(false);
    }
  };

  const safeWords = Array.isArray(words) ? words : [];
  const safeMasteredIds = Array.isArray(progress?.masteredWordIds)
    ? progress.masteredWordIds
    : [];
  const safeWrittenChars = Array.isArray(progress?.writtenChars)
    ? progress.writtenChars
    : [];
  const safeDialogueCompletedIds = Array.isArray(progress?.dialogueCompletedIds)
    ? progress.dialogueCompletedIds
    : [];

  const drillAccuracy =
    progress.drillTotal > 0
      ? Math.round((progress.drillCorrect / progress.drillTotal) * 100)
      : 0;
  const totalMastered = safeMasteredIds.length;
  const totalVocabPct =
    safeWords.length > 0 ? Math.round((totalMastered / safeWords.length) * 100) : 0;
  const examAttemptsList = Object.values(progress.examAttempts || {});
  const passedExamsCount = examAttemptsList.filter(
    (ex) => ex && ex.totalQuestions > 0 && ex.bestScore / ex.totalQuestions >= 0.6
  ).length;

  const weakWords = Object.entries(progress.drillWordStats || {})
    .map(([wordId, stat]) => {
      const word = safeWords.find((w) => w.id === wordId);
      if (!word || !stat || stat.total <= 0) return null;
      const wrongCount = Math.max(0, stat.total - stat.correct);
      if (wrongCount <= 0) return null;
      const acc = Math.round((stat.correct / stat.total) * 100);
      return { word, stat, wrongCount, acc };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.wrongCount - a.wrongCount || a.acc - b.acc)
    .slice(0, 5);

  const createdDateStr = formatViDate(user.createdAt);
  const recoveryUpdatedStr = formatViDate(user.recoveryUpdatedAt);

  const totalAccumulatedUnits =
    totalMastered +
    safeWrittenChars.length +
    (progress.spokenItemIds || []).length +
    (progress.listenedTrackIds || []).length +
    safeDialogueCompletedIds.length +
    examAttemptsList.length;

  const milestoneState = useMemo(
    () =>
      computeAchievementMilestone({
        totalXp: localLevelSummary.totalXp,
        totalUnits: totalAccumulatedUnits,
        maxUnlockedLevel,
      }),
    [localLevelSummary.totalXp, totalAccumulatedUnits, maxUnlockedLevel]
  );

  const displayTheme = activeTheme || milestoneState.current;

  const todaySessionActions = dailySession
    ? getDailySessionTotalActions(dailySession)
    : todayKnowledge;
  const latestSessionQuiz =
    dailySession && dailySession.sessionQuizzes.length > 0
      ? dailySession.sessionQuizzes[0]
      : null;

  const showOverview = sectionFilter === "overview";
  const showProgress = sectionFilter === "progress";
  const showCommunity = sectionFilter === "community";
  const showRoadmap = sectionFilter === "roadmap";
  const showSecurity = sectionFilter === "security";

  const filterTabs: Array<{
    id: ProfileSectionFilter;
    label: string;
    activeClass: string;
    hoverClass: string;
  }> = [
    {
      id: "overview",
      label: "1. Tổng quan",
      activeClass:
        "bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-800 dark:text-amber-300 shadow-[0_6px_14px_-6px_rgba(245,158,11,0.45)]",
      hoverClass:
        "hover:border-amber-400/80 dark:hover:border-amber-600 hover:text-amber-700 dark:hover:text-amber-300",
    },
    {
      id: "progress",
      label: "2. Tiến độ & Thành tích",
      activeClass:
        "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-[0_6px_14px_-6px_rgba(16,185,129,0.45)]",
      hoverClass:
        "hover:border-emerald-400/80 dark:hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-300",
    },
    {
      id: "roadmap",
      label: "3. Lộ trình HSK 1–9",
      activeClass:
        "bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-700 dark:text-sky-300 shadow-[0_6px_14px_-6px_rgba(14,165,233,0.45)]",
      hoverClass:
        "hover:border-sky-400/80 dark:hover:border-sky-600 hover:text-sky-700 dark:hover:text-sky-300",
    },
    {
      id: "security",
      label: "4. Tài khoản & Bảo mật",
      activeClass:
        "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300 shadow-[0_6px_14px_-6px_rgba(99,102,241,0.45)]",
      hoverClass:
        "hover:border-indigo-400/80 dark:hover:border-indigo-600 hover:text-indigo-700 dark:hover:text-indigo-300",
    },
    {
      id: "community",
      label: "5. Chia sẻ & Bạn bè",
      activeClass:
        "bg-violet-50 dark:bg-violet-950/60 border-violet-500 text-violet-700 dark:text-violet-300 shadow-[0_6px_14px_-6px_rgba(139,92,246,0.45)]",
      hoverClass:
        "hover:border-violet-400/80 dark:hover:border-violet-600 hover:text-violet-700 dark:hover:text-violet-300",
    },
  ];

  const isShareConfigAdmin =
    String(user.email || "").trim().toLowerCase() === "chungpv1@fih-foxconn.com";
  const myInviteCode = communityData?.me?.inviteCode || "";
  const allCommunityEntries = communityData?.entries || [];
  const friendEntries = communityData?.friends || [];
  const onlineCount = allCommunityEntries.filter((e) =>
    computeEntryOnlineStatus(e)
  ).length;
  const displayedLeaderboard =
    communityTab === "friends" ? friendEntries : allCommunityEntries;
  const rankedLeaderboard = useMemo(() => {
    const withRank = displayedLeaderboard.map((entry, idx) => ({
      entry,
      rank: idx + 1,
    }));
    const q = communitySearchQuery.trim().toLowerCase();
    if (!q) return withRank;
    return withRank.filter(
      ({ entry }) =>
        entry.displayName.toLowerCase().includes(q) ||
        entry.inviteCode.toLowerCase().includes(q)
    );
  }, [displayedLeaderboard, communitySearchQuery]);

  const handleConnectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = inviteCodeInput.trim();
    if (!clean) {
      setConnectFeedback({
        type: "error",
        text: "Vui lòng nhập mã mời của bạn bè (vd: HSK-A1B2C3).",
      });
      return;
    }
    if (!onConnectFriend) return;
    setConnectFeedback(null);
    setConnectBusy(true);
    try {
      const res = await onConnectFriend({ inviteCode: clean });
      if (!res.ok) {
        setConnectFeedback({ type: "error", text: res.error });
        return;
      }
      setInviteCodeInput("");
      setConnectFeedback({
        type: "success",
        text: "Kết nối thành công! Hai bạn đã có mặt trong danh sách bạn bè.",
      });
    } finally {
      setConnectBusy(false);
    }
  };

  const handleQuickFriendToggle = async (targetUid: string, isConnected: boolean) => {
    if (isConnected) {
      if (!onDisconnectFriend) return;
      setConnectingUid(targetUid);
      try {
        await onDisconnectFriend(targetUid);
      } finally {
        setConnectingUid(null);
      }
      return;
    }
    if (!onConnectFriend) return;
    setConnectingUid(targetUid);
    try {
      const res = await onConnectFriend({ targetUid });
      if (!res.ok) {
        setConnectFeedback({ type: "error", text: res.error });
      }
    } finally {
      setConnectingUid(null);
    }
  };

  const isPublicShareReady = Boolean(shareConfig?.shareUrlReachable);
  const myShareUrl = useMemo(() => {
    if (!myInviteCode) return "";
    if (shareConfig && !shareConfig.shareUrlReachable) {
      return shareConfig.publicCandidateUrl
        ? buildInviteShareUrl(
            myInviteCode,
            user.displayName,
            shareConfig.publicCandidateUrl
          )
        : "";
    }
    return buildInviteShareUrl(
      myInviteCode,
      user.displayName,
      shareConfig?.shareBaseUrl
    );
  }, [myInviteCode, user.displayName, shareConfig]);

  const copyTextWithFallback = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to textarea copy fallback inside embedded iframes
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "0";
      textarea.style.left = "0";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const handleRecheckShareUrl = async () => {
    setCheckingShareUrl(true);
    setCustomShareError(null);
    try {
      const cfg = await loadPublicShareConfig(true);
      if (cfg) {
        setShareConfig(cfg);
        if (cfg.shareUrlReachable) {
          onShowToast?.("Liên kết chia sẻ công khai đang hoạt động bình thường!");
        } else {
          onShowToast?.(
            "Link công khai mặc định vẫn trả về HTTP 404. Hãy bấm Xuất bản ở thanh trên cùng AI Studio hoặc dán link công khai của bạn bên dưới."
          );
        }
      }
    } finally {
      setCheckingShareUrl(false);
    }
  };

  const handleSaveCustomShare = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveCustomShareUrl) return;
    const trimmed = customShareUrlInput.trim();
    if (!trimmed) {
      setCustomShareError("Vui lòng dán đường link công khai bắt đầu bằng https://.");
      return;
    }
    setCustomShareError(null);
    setSavingCustomShareUrl(true);
    try {
      const res = await onSaveCustomShareUrl(trimmed);
      if (!res.ok) {
        setCustomShareError(res.error);
        return;
      }
      setShareConfig(res.config);
      setCustomShareUrlInput(res.config.customShareUrl || trimmed);
      setShowCustomUrlForm(false);
      onShowToast?.("Đã xác minh và kích hoạt liên kết chia sẻ công khai!");
    } finally {
      setSavingCustomShareUrl(false);
    }
  };

  const handleClearCustomShare = async () => {
    if (!onSaveCustomShareUrl) return;
    setCustomShareError(null);
    setSavingCustomShareUrl(true);
    try {
      const res = await onSaveCustomShareUrl("");
      if (res.ok) {
        setShareConfig(res.config);
        setCustomShareUrlInput("");
        setShowCustomUrlForm(false);
        onShowToast?.("Đã quay lại kiểm tra liên kết mặc định.");
      } else {
        setCustomShareError(res.error);
      }
    } finally {
      setSavingCustomShareUrl(false);
    }
  };

  const handleCopyInviteCode = async () => {
    if (!myInviteCode) return;
    const ok = await copyTextWithFallback(myInviteCode);
    if (ok) {
      setCopiedInviteCode(true);
      onShowToast?.(`Đã sao chép mã mời ${myInviteCode}!`);
      setTimeout(() => setCopiedInviteCode(false), 2000);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!myInviteCode) return;
    if (shareConfig && !shareConfig.shareUrlReachable) {
      setConnectFeedback({
        type: "error",
        text: "Link công khai chưa được Xuất bản nên người khác bấm vào sẽ bị lỗi 404 / Page not found. Hãy bấm nút Xuất bản ở góc trên bên phải AI Studio trước, rồi bấm 'Kiểm tra lại link công khai'.",
      });
      return;
    }
    const shareUrl =
      myShareUrl ||
      buildInviteShareUrl(myInviteCode, user.displayName, shareConfig?.shareBaseUrl);
    const ok = await copyTextWithFallback(shareUrl);
    if (ok) {
      setCopiedInviteLink(true);
      onShowToast?.("Đã sao chép liên kết mời công khai HSK 3.0!");
      setTimeout(() => setCopiedInviteLink(false), 2200);
    } else {
      setConnectFeedback({
        type: "error",
        text: "Trình duyệt chưa hỗ trợ sao chép tự động. Bạn có thể chọn trực tiếp đường link bên dưới.",
      });
    }
  };

  const handleShareInviteLink = async () => {
    if (!myInviteCode) return;
    if (shareConfig && !shareConfig.shareUrlReachable) {
      await handleCopyInviteLink();
      return;
    }
    const shareUrl =
      myShareUrl ||
      buildInviteShareUrl(myInviteCode, user.displayName, shareConfig?.shareBaseUrl);
    const shareText = `Học tiếng Trung HSK 3.0 cùng mình nhé! Đăng ký bằng liên kết mời để kết nối & nhận +50 XP (Mã: ${myInviteCode})`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Cùng học Hán Ngữ HSK 3.0",
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }
    await handleCopyInviteLink();
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Header & Section Filter Tabs */}
      <div className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2429] dark:text-white tracking-tight truncate">
              Tài khoản &amp; Hồ sơ
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Quản lý tên hiển thị, ảnh đại diện, hình nền và tiến độ học tập của bạn.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bye-card hover:border-emerald-400 text-xs font-semibold text-[#1F2429] dark:text-amber-300 cursor-pointer transition-colors shrink-0"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5 text-[#2F7D61]" />}
            <span className="whitespace-nowrap">
              {theme === "dark" ? "Giao diện Tối" : "Giao diện Sáng"}
            </span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Lọc mục hồ sơ cá nhân"
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {filterTabs.map((tab) => {
            const active = sectionFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSectionFilter(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                  active
                    ? "bg-[#2F7D61] dark:bg-emerald-600 border-[#2F7D61] dark:border-emerald-500 text-white shadow-xs"
                    : "bye-card text-slate-700 dark:text-slate-200 hover:border-emerald-400"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: Hero Profile Summary Card (Dynamic Frame by Nick Level) */}
      {showOverview && (
        <div className="space-y-4">
        {/* Immediate Overview Card for Google users without backup password yet */}
        {user.provider === "google" && !user.hasLinkedPassword && onLinkGooglePassword && (
          <section className="rounded-3xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/85 dark:bg-amber-950/30 p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-2xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Thêm mật khẩu đăng nhập dự phòng ({user.email || "Google"})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    Phòng khi không bấm được nút Google: đặt mật khẩu cho cùng Email này để đăng nhập bằng mật khẩu bất cứ lúc nào. Cả 2 cách đăng nhập đều dùng chung 1 dữ liệu học tập.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSectionFilter("security")}
                className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline self-start sm:self-center shrink-0 cursor-pointer"
              >
                Mở mục Bảo mật
              </button>
            </div>

            {linkPwFeedback && (
              <div
                role="alert"
                className={`rounded-xl border p-2.5 flex items-start gap-2 text-xs ${
                  linkPwFeedback.type === "success"
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                    : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
                }`}
              >
                {linkPwFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <span>{linkPwFeedback.text}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleLinkGooglePasswordSubmit(e)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <div className="sm:col-span-4 relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showLinkPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={linkPwInput}
                  onChange={(e) => setLinkPwInput(e.target.value)}
                  placeholder="Mật khẩu mới (6–128 ký tự)"
                  maxLength={128}
                  className="w-full min-h-[38px] pl-9 pr-9 py-1.5 text-xs bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-amber-800/70 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowLinkPw((v) => !v)}
                  aria-label={showLinkPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showLinkPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="sm:col-span-3">
                <input
                  type={showLinkPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={linkPwConfirm}
                  onChange={(e) => setLinkPwConfirm(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  maxLength={128}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-amber-800/70 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  autoComplete="off"
                  value={linkPwRecovery}
                  onChange={(e) => setLinkPwRecovery(e.target.value)}
                  placeholder="Mã khôi phục (tùy chọn)"
                  maxLength={64}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-amber-800/70 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={linkPwSaving}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {linkPwSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <span>Lưu mật khẩu</span>
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="bye-card relative overflow-hidden rounded-3xl transition-all">
          {/* Customizable Profile Cover / Background Banner */}
          {(() => {
            const coverMeta = resolveProfileCover(coverValue);
            return (
              <div
                className={`relative h-32 sm:h-40 w-full overflow-hidden ${coverMeta.gradientClass}`}
              >
                {coverMeta.src && !coverImgFailed && (
                  <img
                    src={coverMeta.src}
                    alt="Hình nền đại diện"
                    referrerPolicy="no-referrer"
                    onError={() => setCoverImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
                {/* Measured readability scrim */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 ${
                    coverMeta.isLightGradient
                      ? "bg-gradient-to-t from-white/55 via-transparent to-transparent dark:from-black/45"
                      : "bg-gradient-to-t from-black/55 via-black/15 to-transparent"
                  }`}
                />

                {/* Top Level Badge & Cover Upload Actions */}
                <div className="absolute inset-x-0 top-0 p-3 sm:p-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 dark:bg-[#13221c]/90 text-[#1F2429] dark:text-emerald-200 backdrop-blur-sm shadow-xs">
                      <span className="font-hanzi">{activeFrame.sealChar}</span>
                      <span>{activeFrame.frameName}</span>
                      <span aria-hidden="true" className="opacity-50">·</span>
                      <span className="font-mono-tabular">Bậc {activeFrame.tier}/9</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={coverProcessing}
                      onClick={() => coverInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white dark:bg-[#13221c]/90 dark:hover:bg-[#13221c] text-[#1F2429] dark:text-white text-[11px] font-bold shadow-xs backdrop-blur-sm cursor-pointer transition-colors"
                    >
                      {coverProcessing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-[#2F7D61] dark:text-emerald-400" />
                      )}
                      <span>Đổi hình nền</span>
                    </button>
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => void handleCoverFileSelected(e)}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="px-4 sm:px-6 pb-5 sm:pb-6 space-y-4 sm:space-y-5">
            {/* Overlapping Identity Row + Primary Actions */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 -mt-9 sm:-mt-11 relative z-10">
              <div className="flex items-end gap-3.5 min-w-0 flex-1">
                {/* Soft Rounded Avatar overlapping the cover */}
                <div className="relative shrink-0">
                  <div
                    className={`w-20 h-20 sm:w-24 sm:h-24 rounded-3xl overflow-hidden bg-white dark:bg-[#1a2e26] ring-4 ring-white dark:ring-[#13221C] shadow-md transition-all ${activeFrame.avatarFrameClass}`}
                  >
                    {resolvedAvatarSrc && !avatarImgFailed ? (
                      <img
                        src={resolvedAvatarSrc}
                        alt={`Ảnh đại diện của ${user.displayName}`}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="w-full h-full bg-gradient-to-br from-[#2F7D61] to-[#163026] text-white text-2xl sm:text-3xl font-extrabold flex items-center justify-center select-none">
                        {userInitial}
                      </span>
                    )}
                  </div>
                  <span
                    title={`Huy hiệu ${activeFrame.frameName} (Cấp ${localLevelSummary.level})`}
                    className={`absolute -top-1 -left-1 w-6 h-6 rounded-full border-2 font-hanzi text-[11px] font-bold flex items-center justify-center shadow-xs select-none ${activeFrame.sealBadgeClass}`}
                  >
                    {activeFrame.sealChar}
                  </span>
                  <button
                    type="button"
                    disabled={profileSaving || avatarProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Đổi ảnh đại diện từ thiết bị"
                    className="absolute -bottom-1 -right-1 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#2F7D61] dark:bg-emerald-600 hover:bg-[#25664f] text-white border-2 border-white dark:border-[#13221C] flex items-center justify-center shadow-sm cursor-pointer transition-colors"
                  >
                    {avatarProcessing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => void handleFileSelected(e)}
                    className="hidden"
                  />
                </div>

                {/* Display Name & Quiet Metadata */}
                <div className="min-w-0 flex-1 pb-0.5 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-2xl font-extrabold text-[#1F2429] dark:text-white tracking-tight truncate">
                      {user.displayName}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditProfileOpen((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-full border border-[#d9ebe1] dark:border-[#2a4a3c] bg-[#F3F8F5] dark:bg-[#1a2f26] text-[#2F7D61] dark:text-emerald-300 hover:border-emerald-400 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{editProfileOpen ? "Đóng" : "Sửa tên & ảnh"}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Mục tiêu: <strong className="text-[#1F2429] dark:text-slate-200">HSK {selectedLevel}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {hasAdminUnlockAll
                        ? "Quản trị · Mở toàn bộ HSK 1–9"
                        : `Mở đến HSK ${maxUnlockedLevel}`}
                    </span>
                    {user.email && (
                      <>
                        <span aria-hidden="true" className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline truncate max-w-[200px]">{user.email}</span>
                      </>
                    )}
                    {createdDateStr && (
                      <>
                        <span aria-hidden="true" className="hidden md:inline">·</span>
                        <span className="hidden md:inline">Tham gia {createdDateStr}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Action Buttons */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen((v) => !v)}
                  className={`min-h-[42px] px-4 py-2 rounded-2xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    editProfileOpen
                      ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-[#2F7D61] dark:text-emerald-300"
                      : "bg-[#F3F8F5] dark:bg-[#1a2f26] border-[#d9ebe1] dark:border-[#2a4a3c] hover:border-emerald-400 text-[#1F2429] dark:text-slate-100"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#2F7D61] dark:text-emerald-400" />
                  <span>{editProfileOpen ? "Thu gọn" : "Tùy chỉnh hồ sơ"}</span>
                </button>

                {!hasAdminUnlockAll && onOpenLevelUpExam && blocker.type === "remedial_required" && blocker.remedialLevel ? (
                  <button
                    type="button"
                    onClick={() => onOpenLevelUpExam(blocker.remedialLevel!, "remedial")}
                    className="min-h-[42px] px-4 py-2 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Award className="w-4 h-4 shrink-0" />
                    <span>Thi bổ sung HSK {blocker.remedialLevel}</span>
                  </button>
                ) : !hasAdminUnlockAll && onOpenLevelUpExam && blocker.type === "exam_required" ? (
                  <button
                    type="button"
                    onClick={() => onOpenLevelUpExam(blocker.levelToTest, "levelup")}
                    className="coral-gold-cta min-h-[42px] px-4 py-2 rounded-2xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Award className="w-4 h-4 shrink-0" />
                    <span>Thi lên cấp HSK {blocker.nextLevel || blocker.levelToTest}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedLevel > maxUnlockedLevel) {
                        onSelectLevel(effectiveStudyLevel);
                      }
                      onNavigateSection("vocabulary");
                    }}
                    className="coral-gold-cta min-h-[42px] px-4 py-2 rounded-2xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>Học tiếp HSK {effectiveStudyLevel}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignOut}
                  title="Đăng xuất"
                  className="hidden sm:inline-flex min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#F3F8F5] dark:bg-[#1a2f26] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#d9ebe1] dark:border-[#2a4a3c] text-slate-700 dark:text-slate-200 text-xs font-bold items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>

            {/* Compact Account Level XP Bar + Frame Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#2F7D61] dark:text-emerald-300 truncate">
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Cấp {localLevelSummary.level} · {localLevelSummary.title}
                    </span>
                  </span>
                  <span className="font-mono-tabular text-slate-600 dark:text-slate-300 font-bold shrink-0">
                    {localLevelSummary.totalXp.toLocaleString("vi-VN")} /{" "}
                    {localLevelSummary.nextLevelXp.toLocaleString("vi-VN")} XP
                  </span>
                </div>
                <div className="w-full h-2 bg-[#E8F3EC] dark:bg-[#1c3329] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2F7D61] to-[#34D399] transition-all duration-500"
                    style={{
                      width: `${
                        localLevelSummary.progressPct > 0
                          ? Math.max(3, localLevelSummary.progressPct)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFrameGallery((v) => !v)}
                className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border border-[#d9ebe1] dark:border-[#2a4a3c] bg-[#F3F8F5] dark:bg-[#1a2f26] text-[#1F2429] dark:text-emerald-200 hover:border-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{showFrameGallery ? "Ẩn khung" : "9 khung cấp độ"}</span>
              </button>
            </div>

            {/* Feedback Message */}
            {profileFeedback && (
              <div
                role="status"
                className={`rounded-2xl border p-3 flex items-center gap-2 text-xs ${
                  profileFeedback.type === "success"
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                    : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
                }`}
              >
                {profileFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span>{profileFeedback.text}</span>
              </div>
            )}

            {/* Collapsible Unified Name, Avatar & Cover Studio */}
            {editProfileOpen && (
              <div className="pt-4 border-t border-[#E6F1EB] dark:border-[#233e33] space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={(e) => void handleSaveDisplayName(e)}
                    className="lg:col-span-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="profile-display-name"
                        className="text-xs font-extrabold text-[#1F2429] dark:text-white"
                      >
                        Đổi tên hiển thị
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditProfileOpen(false)}
                        aria-label="Đóng chỉnh sửa hồ sơ"
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="profile-display-name"
                          type="text"
                          value={displayNameInput}
                          onChange={(e) => setDisplayNameInput(e.target.value)}
                          maxLength={120}
                          placeholder="Nhập tên hiển thị mới"
                          className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs bg-[#F3F8F5] dark:bg-[#1a2f26] border border-[#d9ebe1] dark:border-[#2a4a3c] rounded-2xl text-[#1F2429] dark:text-white focus:bg-white dark:focus:bg-[#152820] focus:outline-none focus:border-[#2F7D61]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={
                          profileSaving ||
                          !displayNameInput.trim() ||
                          displayNameInput.trim() === user.displayName
                        }
                        className="min-h-[40px] px-4 py-1.5 text-xs font-bold text-white bg-[#2F7D61] hover:bg-[#25664f] disabled:opacity-45 rounded-2xl shrink-0 cursor-pointer transition-colors"
                      >
                        Lưu tên
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={profileSaving || avatarProcessing}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#2F7D61] hover:bg-[#25664f] rounded-xl cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Tải ảnh đại diện</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowUrlInput((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#1F2429] dark:text-slate-200 bg-[#F3F8F5] dark:bg-[#1a2f26] border border-[#d9ebe1] dark:border-[#2a4a3c] hover:border-emerald-400 rounded-xl cursor-pointer"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        <span>Link ảnh</span>
                      </button>
                      {avatarValue && (
                        <button
                          type="button"
                          disabled={profileSaving}
                          onClick={() =>
                            void applyAvatarImmediately(
                              "",
                              "Đã đặt lại ảnh đại diện mặc định."
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-red-600 bg-white dark:bg-[#1a2f26] border border-[#d9ebe1] dark:border-[#2a4a3c] rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Gỡ ảnh</span>
                        </button>
                      )}
                    </div>

                    {showUrlInput && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="url"
                          value={customUrlInput}
                          onChange={(e) => setCustomUrlInput(e.target.value)}
                          placeholder="https://example.com/avatar.jpg"
                          maxLength={1024}
                          className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs bg-[#F3F8F5] dark:bg-[#1a2f26] border border-[#d9ebe1] dark:border-[#2a4a3c] rounded-xl text-[#1F2429] dark:text-white focus:outline-none focus:border-[#2F7D61]"
                        />
                        <button
                          type="button"
                          disabled={profileSaving}
                          onClick={() => void handleApplyCustomUrl()}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-[#2F7D61] hover:bg-[#25664f] rounded-xl cursor-pointer shrink-0"
                        >
                          Áp dụng
                        </button>
                      </div>
                    )}
                  </form>

                  <div className="lg:col-span-7 space-y-2">
                    <p className="text-xs font-extrabold text-[#1F2429] dark:text-white">
                      Ảnh đại diện gợi ý
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {AVATAR_PRESETS.map((preset) => {
                        const isSelected = avatarValue === preset.key;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={profileSaving}
                            onClick={() =>
                              void applyAvatarImmediately(
                                preset.key,
                                `Đã đổi ảnh đại diện sang "${preset.label}".`
                              )
                            }
                            className={`flex flex-col items-center gap-2 p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                              isSelected
                                ? "bg-emerald-50 dark:bg-emerald-950/50 border-[#2F7D61] dark:border-emerald-500"
                                : "border-[#d9ebe1] dark:border-[#2a4a3c] bg-[#FAFDFB] dark:bg-[#182c24] hover:border-emerald-400"
                            }`}
                          >
                            <img
                              src={preset.src}
                              alt={preset.label}
                              className="w-12 h-12 rounded-xl object-cover"
                            />
                            <div className="min-w-0 w-full">
                              <p className="text-[11px] font-bold text-[#1F2429] dark:text-slate-100 truncate">
                                {preset.label}
                              </p>
                              {isSelected && (
                                <span className="text-[10px] font-bold text-[#2F7D61] dark:text-emerald-400 inline-flex items-center gap-0.5">
                                  <Check className="w-2.5 h-2.5" /> Đang dùng
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Profile Cover / Background Selector */}
                <div className="pt-3 border-t border-[#E6F1EB] dark:border-[#233e33] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#1F2429] dark:text-white">
                      Hình nền đại diện
                    </p>
                    <button
                      type="button"
                      disabled={coverProcessing}
                      onClick={() => coverInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#2F7D61] dark:text-emerald-300 bg-[#F3F8F5] dark:bg-[#1a2f26] border border-[#d9ebe1] dark:border-[#2a4a3c] hover:border-emerald-400 rounded-xl cursor-pointer transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Tải hình nền từ máy</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {COVER_PRESETS.map((preset) => {
                      const isSelected = coverValue === preset.key;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            applyCoverImmediately(
                              preset.key,
                              `Đã đổi hình nền đại diện sang "${preset.label}".`
                            )
                          }
                          className={`group rounded-2xl overflow-hidden border text-left transition-all cursor-pointer ${
                            isSelected
                              ? "border-[#2F7D61] ring-2 ring-emerald-400/40"
                              : "border-[#d9ebe1] dark:border-[#2a4a3c] hover:border-emerald-400"
                          }`}
                        >
                          <div className={`h-11 w-full relative overflow-hidden ${preset.gradientClass || ""}`}>
                            {preset.src && (
                              <img
                                src={preset.src}
                                alt={preset.label}
                                className="w-full h-full object-cover"
                              />
                            )}
                            {isSelected && (
                              <span className="absolute top-1 right-1 w-4.5 h-4.5 rounded-full bg-[#2F7D61] text-white flex items-center justify-center shadow-xs">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <p className="px-2 py-1 text-[10.5px] font-bold text-[#1F2429] dark:text-slate-200 truncate bg-white dark:bg-[#152820]">
                            {preset.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* VIP Package, Remaining Time, Wallet Balance & Top-Up Card (matches Home jade-poster-hero!) */}
            {(onOpenVipModal || vipStatus) && (() => {
              const paidRank = getVipAccessRank(
                vipStatus?.vipTier,
                vipStatus?.vipExpiresAt,
                isOwnerAdmin
              );
              const trialActive = isTrialCurrentlyActive(
                vipStatus?.trialExpiresAt,
                vipStatus?.vipTier,
                vipStatus?.vipExpiresAt,
                isOwnerAdmin
              );
              const balanceVnd = vipStatus?.balanceVnd || 0;
              const totalDepositedVnd = vipStatus?.totalDepositedVnd || 0;
              const pendingCount =
                vipStatus?.topUpRequests?.filter((r) => r.status === "pending").length || 0;

              const isLifetime = !isOwnerAdmin && vipStatus?.vipTier === "vip_lifetime";
              const vipDaysLeft =
                !isOwnerAdmin && !isLifetime && vipStatus?.vipExpiresAt
                  ? getRemainingDaysCount(vipStatus.vipExpiresAt)
                  : null;
              const isVipExpired =
                !isOwnerAdmin &&
                !isLifetime &&
                vipStatus?.vipTier &&
                vipStatus.vipTier !== "free" &&
                vipDaysLeft !== null &&
                vipDaysLeft <= 0;
              const isVipExpiringSoon =
                !isOwnerAdmin &&
                !isLifetime &&
                paidRank > 0 &&
                vipDaysLeft !== null &&
                vipDaysLeft > 0 &&
                vipDaysLeft <= 7;

              const activeExpiryIso = isOwnerAdmin || isLifetime
                ? undefined
                : paidRank > 0
                  ? vipStatus?.vipExpiresAt
                  : isVipExpired
                    ? vipStatus?.vipExpiresAt
                    : trialActive
                      ? vipStatus?.trialExpiresAt
                      : undefined;

              const packageLabel = isOwnerAdmin
                ? "Chủ sở hữu · Toàn quyền"
                : isLifetime
                  ? "VIP Vĩnh viễn"
                  : paidRank > 0
                    ? VIP_TIER_LABELS[vipStatus?.vipTier || "vip1"]
                    : isVipExpired
                      ? `${VIP_TIER_LABELS[vipStatus?.vipTier || "vip1"]} (Đã hết hạn)`
                      : trialActive
                        ? "Dùng thử 3 ngày (Giới hạn ~10%)"
                        : vipStatus?.trialExpired
                          ? "Đã hết hạn dùng thử"
                          : "Miễn phí";

              const remainingText = isOwnerAdmin
                ? "Không giới hạn"
                : isLifetime
                  ? "Không bao giờ hết hạn"
                  : isVipExpired
                    ? "Đã hết hạn"
                    : activeExpiryIso
                      ? formatRemainingTimeVi(activeExpiryIso)
                      : paidRank > 0 && !vipStatus?.vipExpiresAt
                        ? "Không giới hạn"
                        : vipStatus?.trialExpired
                          ? "Đã hết hạn"
                          : "Chưa kích hoạt";

              const expiryDateText = activeExpiryIso ? formatViDate(activeExpiryIso) : null;
              const remainingPct = isOwnerAdmin || isLifetime
                ? 100
                : isVipExpired
                  ? 0
                  : activeExpiryIso
                    ? getRemainingDaysPercent(
                        activeExpiryIso,
                        trialActive ? vipStatus?.trialStartedAt : undefined,
                        trialActive ? 3 : 30
                      )
                    : paidRank > 0
                      ? 100
                      : 0;

              return (
                <div className="jade-poster-hero rounded-2xl p-4 sm:p-5 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_12px_28px_-14px_rgba(22,48,38,0.5)]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 min-w-0">
                    {/* Package status */}
                    <div className="space-y-1 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FCD34D]">
                        <Crown className="w-3.5 h-3.5 shrink-0" />
                        <span>Gói học hiện tại</span>
                      </span>
                      <p className="text-sm font-extrabold text-white truncate">
                        {packageLabel}
                      </p>
                      <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                        {isOwnerAdmin || paidRank === 3
                          ? "Không giới hạn HSK 1–9 & Lớp học Giáo viên 1-1"
                          : trialActive
                            ? `Mở ~${TRIAL_LIMITS.percentCap}% mục cơ bản HSK 1–2 (không gồm Nghe/Đọc/Thi/GV 1-1)`
                            : paidRank === 2
                              ? "HSK 1–4 · Nghe, Tập đọc, Giao tiếp & Thi"
                              : paidRank === 1
                                ? "HSK 1–2 · 15 bài/cấp"
                                : "VIP 1: 59k · VIP 2: 129k · VIP 3: 199k · Vĩnh viễn: 999k"}
                      </p>
                    </div>

                    {/* Remaining time */}
                    <div className="space-y-1.5 min-w-0 sm:border-l sm:border-white/15 sm:pl-4">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-100/85">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-[#FCD34D]" />
                        <span>Thời hạn còn lại</span>
                      </span>
                      <p
                        className={`text-sm font-extrabold font-mono-tabular truncate ${
                          isVipExpired
                            ? "text-rose-300"
                            : isVipExpiringSoon
                              ? "text-[#FCD34D]"
                              : isLifetime || isOwnerAdmin
                                ? "text-emerald-300"
                                : "text-[#FCD34D]"
                        }`}
                      >
                        {remainingText}
                      </p>
                      <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isVipExpired
                              ? "bg-rose-400"
                              : isVipExpiringSoon || trialActive
                                ? "bg-[#FCD34D]"
                                : paidRank > 0 || isOwnerAdmin
                                  ? "bg-emerald-300"
                                  : "bg-rose-400"
                          }`}
                          style={{ width: `${remainingPct}%` }}
                        />
                      </div>
                      {expiryDateText ? (
                        <p className={`text-[10.5px] ${isVipExpired ? "text-rose-200" : isVipExpiringSoon ? "text-amber-200" : "text-emerald-100/75"}`}>
                          {isVipExpired
                            ? `Đã hết hạn ngày ${expiryDateText}`
                            : isVipExpiringSoon
                              ? `Sắp hết hạn ngày ${expiryDateText} — hãy gia hạn sớm`
                              : `Hết hạn ngày ${expiryDateText}`}
                        </p>
                      ) : isLifetime ? (
                        <p className="text-[10.5px] text-emerald-300">
                          Kích hoạt trọn đời · Không cần gia hạn
                        </p>
                      ) : null}
                    </div>

                    {/* Wallet Balance */}
                    <div className="space-y-1 min-w-0 sm:border-l sm:border-white/15 sm:pl-4">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-100/85">
                        <Wallet className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                        <span>Số tiền trong ví</span>
                      </span>
                      <p className="text-base font-extrabold font-mono-tabular text-emerald-300 truncate">
                        {formatVnd(balanceVnd)}
                      </p>
                      <p className="text-[10.5px] text-emerald-100/75 font-mono-tabular">
                        Đã nạp: {formatVnd(totalDepositedVnd)}
                        {pendingCount > 0 ? ` · ${pendingCount} đơn chờ duyệt` : ""}
                      </p>
                    </div>
                  </div>

                  {onOpenVipModal && (
                    <button
                      type="button"
                      onClick={onOpenVipModal}
                      className="coral-gold-cta min-h-[42px] px-5 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap transition-transform active:scale-[0.98]"
                    >
                      <Crown className="w-4 h-4 shrink-0" />
                      <span>
                        {paidRank > 0 ? "Gia hạn / Nâng cấp" : "Xem gói & Nạp VIP"}
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        </section>

        {/* 3 Clean KPI Stat Cards matching HomeDashboardModule */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          <div className="bye-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Chuỗi ngày học liên tiếp
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-[#1F2429] dark:text-white mt-0.5">
                {streakDays} ngày
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5 truncate">
                {streakDays > 0
                  ? "Duy trì thói quen học mỗi ngày"
                  : "Hoàn thành 1 bài học hôm nay"}
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
          </div>

          <div className="bye-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Tổng điểm kinh nghiệm
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-[#1F2429] dark:text-white mt-0.5">
                {localLevelSummary.totalXp.toLocaleString("vi-VN")} XP
              </p>
              <p className="text-[11px] text-[#2F7D61] dark:text-emerald-400 mt-0.5 truncate font-mono-tabular">
                HSK {selectedLevel}: {activeHskXp.progressPct}% · mốc{" "}
                {activeHskXp.targetXp.toLocaleString("vi-VN")} XP
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#2F7D61] dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
          </div>

          <div className="bye-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Thời gian học tập
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-[#1F2429] dark:text-white mt-0.5">
                {localLevelSummary.studyMinutes} phút
              </p>
              <p className="text-[11px] text-sky-700 dark:text-sky-300 mt-0.5 truncate font-mono-tabular">
                {localLevelSummary.exercisesCount + localLevelSummary.examsCount} bài hoàn thành (tính XP)
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Escalating HSK Level XP Bar */}
        <section className="bye-card rounded-2xl p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[#1F2429] dark:text-white">
              Thanh kinh nghiệm bậc HSK {selectedLevel} (yêu cầu{" "}
              {activeHskXp.targetXp.toLocaleString("vi-VN")} XP · bậc này +
              {activeHskXp.stepXp.toLocaleString("vi-VN")} XP)
            </span>
            <span className="font-mono-tabular font-bold text-[#2F7D61] dark:text-emerald-400">
              {localLevelSummary.totalXp.toLocaleString("vi-VN")} /{" "}
              {activeHskXp.targetXp.toLocaleString("vi-VN")} XP ({activeHskXp.progressPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 bg-[#E8F3EC] dark:bg-[#1c3329] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2F7D61] to-[#34D399] transition-all duration-500"
              style={{
                width: `${
                  activeHskXp.progressPct > 0
                    ? Math.max(2, activeHskXp.progressPct)
                    : 0
                }%`,
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              {activeHskXp.xpReached
                ? `Đã đạt đủ XP để thi lên cấp HSK ${selectedLevel}.`
                : `Cần thêm ${activeHskXp.remainingXp.toLocaleString("vi-VN")} XP để mở bài thi HSK ${selectedLevel}.`}{" "}
              Thi lên cấp cần ≥ {LEVEL_UP_PASS_PERCENT}% (mục chưa 100% cần thi bổ sung).
            </span>
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              +6~30 XP/bài, từ &amp; nghe · +50 XP/đề
            </span>
          </div>
        </section>

        {onOpenDailyRecap && (
          <section className="bye-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#2F7D61] dark:bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-[#1F2429] dark:text-white">
                    Tổng kết buổi học hôm nay &amp; Kiểm tra cuối buổi
                  </p>
                  {latestSessionQuiz && (
                    <span className="text-[11px] font-bold font-mono-tabular text-[#2F7D61] dark:text-emerald-400">
                      · Gần nhất: {latestSessionQuiz.score}/{latestSessionQuiz.total}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hôm nay bạn đã hoàn thành <strong className="font-mono-tabular text-[#1F2429] dark:text-white">{todaySessionActions}</strong> hoạt động ({todayMinutes} phút). Mở bảng tổng kết và làm bài kiểm tra 10 câu.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenPreviousDayReview && (
                <button
                  type="button"
                  onClick={onOpenPreviousDayReview}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-[#d9ebe1] dark:border-[#2a4a3c] bg-[#F3F8F5] dark:bg-[#1a2f26] text-[#1F2429] dark:text-slate-100 hover:border-emerald-400 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <History className="w-3.5 h-3.5 text-[#2F7D61] dark:text-emerald-400" />
                  <span>
                    Luyện lại hôm trước
                    {yesterdayActionsCount > 0 ? ` (${yesterdayActionsCount})` : ""}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenDailyRecap}
                className="coral-gold-cta inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tổng kết &amp; Kiểm tra</span>
              </button>
            </div>
          </section>
        )}

        {/* Overview Cross-Device Backup Card for Email / Phone accounts */}
        {user.provider === "password" && (
          <section className="bye-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-[#2F7D61] dark:text-emerald-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <h3 className="text-sm font-extrabold text-[#1F2429] dark:text-white">
                  Sao lưu chuyển thiết bị (Email / SĐT)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {user.isGoogleLinkedAccount
                    ? `Đã đồng bộ 2 chiều với đăng nhập Google (${user.email}) — đăng nhập trực tiếp bằng Gmail hay Email + Mật khẩu đều dùng chung 1 dữ liệu. Vẫn nên tải sao lưu định kỳ nếu đổi máy.`
                    : user.email
                      ? `Dữ liệu học, XP, lịch sử thi và bảng viết của bạn được lưu két an toàn và sẽ tự động đồng bộ chung 1 dữ liệu khi bạn đăng nhập trực tiếp bằng Google với Gmail ${user.email}.`
                      : "Dữ liệu học, XP, lịch sử thi và bảng viết của bạn được lưu két an toàn. Tải tệp hoặc sao chép Mã sao lưu để giữ nguyên 100% dữ liệu khi đổi sang máy khác."}
                </p>
                <p className="text-[11px] font-semibold text-[#2F7D61] dark:text-emerald-300">
                  {lastBackupAt
                    ? `Sao lưu gần nhất: ${formatViDate(lastBackupAt) || lastBackupAt}`
                    : "Chưa tạo bản sao lưu thủ công gần đây — hãy lưu 1 bản dự phòng ngay."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={backupExportBusy}
                onClick={() => void handleDownloadPortableBackup()}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F3F8F5] dark:bg-[#1a2f26] hover:border-emerald-400 border border-[#d9ebe1] dark:border-[#2a4a3c] text-[#1F2429] dark:text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 text-[#2F7D61] dark:text-emerald-400" />
                <span>{backupExportBusy ? "Đang tạo..." : "Tải tệp (.json)"}</span>
              </button>
              <button
                type="button"
                disabled={backupCodeBusy}
                onClick={() => void handleCopyPortableBackupCode()}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#2F7D61] hover:bg-[#25664f] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedBackupCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedBackupCode ? "Đã chép Mã!" : "Sao chép Mã sao lưu"}</span>
              </button>
            </div>
          </section>
        )}

        {/* 9-Tier Level Profile Frame Showcase */}
        {showFrameGallery && (
          <section className={`rounded-3xl p-4 sm:p-5 space-y-3.5 transition-all ${displayTheme.cardSurfaceClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Hệ thống 9 khung hồ sơ theo cấp độ tài khoản
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tích lũy XP từ từ vựng, viết chữ, bài nghe, tập nói và kiểm tra để lên cấp và tự động nâng cấp khung hồ sơ.
                </p>
              </div>
              <span className="text-xs font-semibold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                Hiện tại: Cấp {localLevelSummary.level} · Bậc {activeFrame.tier}/9
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PROFILE_FRAME_TIERS.map((tierItem) => {
                const isCurrent = tierItem.tier === activeFrame.tier;
                const isUnlocked = localLevelSummary.level >= tierItem.minLevel;
                return (
                  <div
                    key={tierItem.tier}
                    className={`relative overflow-hidden rounded-2xl p-3.5 space-y-2 transition-all ${tierItem.cardClass} ${
                      !isUnlocked ? "opacity-75" : ""
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute top-0 left-0 right-0 h-1 ${tierItem.topAccentBarClass}`}
                    />
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full border-2 font-hanzi text-xs font-bold flex items-center justify-center shrink-0 ${tierItem.sealBadgeClass}`}
                        >
                          {tierItem.sealChar}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {tierItem.frameName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            Cấp {tierItem.minLevel}–{tierItem.maxLevel} · {tierItem.title}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                          isCurrent
                            ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-400"
                            : isUnlocked
                              ? "bg-white/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                              : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {isCurrent ? "Đang dùng" : isUnlocked ? "Đã mở" : `Cấp ${tierItem.minLevel}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tierItem.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        </div>
      )}

      {/* SECTION 2: Tiến độ & Thành tích (Milestone-Evolving UI) */}
      {showProgress && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                2. Tiến độ &amp; Thành tích
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${displayTheme.badgeClass}`}
              >
                <span className="font-hanzi">{displayTheme.sealChar}</span>
                <span>{displayTheme.name}</span>
              </span>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {totalMastered}/{words.length} từ thuộc · {passedExamsCount}/{examAttemptsList.length} đề đạt
            </span>
          </div>

          {/* Milestone Evolution Banner & Locked-Progress 6-Theme Classical Gallery */}
          <section
            className={`relative overflow-hidden rounded-3xl p-4 sm:p-6 space-y-4 transition-all ${displayTheme.bannerClass}`}
          >
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-gradient-to-br blur-3xl opacity-75 ${displayTheme.glowDotClass}`}
            />

            {/* Classical Corner Ornaments */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-3 w-3.5 h-3.5 border-t-2 border-l-2 border-amber-600/40 dark:border-amber-400/35 rounded-tl-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 right-3 w-3.5 h-3.5 border-t-2 border-r-2 border-amber-600/40 dark:border-amber-400/35 rounded-tr-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 w-3.5 h-3.5 border-b-2 border-l-2 border-amber-600/40 dark:border-amber-400/35 rounded-bl-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 right-3 w-3.5 h-3.5 border-b-2 border-r-2 border-amber-600/40 dark:border-amber-400/35 rounded-br-sm"
            />

            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3.5">
                <div
                  className={`w-12 h-12 rounded-2xl border-2 font-hanzi text-xl font-bold flex items-center justify-center shrink-0 shadow-xs ${displayTheme.badgeClass}`}
                >
                  {displayTheme.sealChar}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-50">
                      Bậc {displayTheme.tier}/5 · {displayTheme.name}
                    </h3>
                    <span className="text-[11px] font-hanzi font-semibold px-2 py-0.5 rounded-full bg-white/75 dark:bg-stone-800/80 border border-stone-300/70 dark:border-stone-700 text-stone-700 dark:text-stone-200">
                      {displayTheme.calligraphyTitle}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                    {displayTheme.subtitle} ·{" "}
                    {milestoneState.next
                      ? `Mốc tiếp theo: ${milestoneState.next.name} (${milestoneState.next.requirementLabel}).`
                      : "Bạn đã mở khóa trọn bộ 6 giao diện thư pháp cổ điển!"}
                  </p>
                </div>
              </div>

              {(onOpenDailyRecap || onOpenPreviousDayReview) && (
                <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
                  {onOpenPreviousDayReview && (
                    <button
                      type="button"
                      onClick={onOpenPreviousDayReview}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Luyện lại bài hôm trước</span>
                    </button>
                  )}
                  {onOpenDailyRecap && (
                    <button
                      type="button"
                      onClick={onOpenDailyRecap}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Tổng kết &amp; Kiểm tra buổi học ({todaySessionActions})</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {milestoneState.next && (
              <div className="relative space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                  <span>Tiến độ mở khóa giao diện {milestoneState.next.name}</span>
                  <span className={`font-mono-tabular font-bold ${displayTheme.accentTextClass}`}>
                    {milestoneState.progressToNextPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-200/85 dark:bg-stone-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${displayTheme.progressBarClass}`}
                    style={{
                      width: `${
                        milestoneState.progressToNextPct > 0
                          ? Math.max(3, milestoneState.progressToNextPct)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 6 Classical Theme Selection Cards (Locked until progress unlocks them!) */}
            <div className="relative space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-stone-300">
                <span className="font-semibold">
                  Màu nền các trang đang tự động đồng bộ theo {activeFrame.frameName} (Bậc {activeFrame.tier}/9) · Bộ chữ &amp; điểm nhấn ({milestoneState.unlockedTier + 1}/6)
                </span>
                {onSelectThemeTier && (
                  <button
                    type="button"
                    onClick={() => onSelectThemeTier(null)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10.5px] font-semibold transition-all cursor-pointer ${
                      isFrameSyncedTheme
                        ? displayTheme.activeTabClass
                        : `bg-white/85 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 ${displayTheme.hoverBorderClass}`
                    }`}
                  >
                    <span className="font-hanzi font-bold">{activeFrame.sealChar}</span>
                    <span>
                      {isFrameSyncedTheme
                        ? `Đang đồng bộ theo ${activeFrame.frameName}`
                        : `Theo màu ${activeFrame.frameName}`}
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ACHIEVEMENT_MILESTONE_THEMES.map((tierTheme) => {
                  const isUnlocked = milestoneState.unlockedTier >= tierTheme.tier;
                  const isSelected = !isFrameSyncedTheme && displayTheme.tier === tierTheme.tier;
                  return (
                    <button
                      key={tierTheme.id}
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => {
                        if (!isUnlocked) return;
                        onSelectThemeTier?.(tierTheme.tier);
                      }}
                      aria-pressed={isSelected}
                      title={
                        isUnlocked
                          ? `Áp dụng giao diện ${tierTheme.name} cho toàn bộ ứng dụng`
                          : `Chưa mở khóa — ${tierTheme.requirementLabel}`
                      }
                      className={`group relative text-left rounded-2xl p-3 border transition-all flex flex-col justify-between gap-2.5 ${
                        isSelected
                          ? `${tierTheme.activeBorderClass} cursor-pointer`
                          : isUnlocked
                            ? `${tierTheme.skillTileClass} ${tierTheme.hoverBorderClass} hover:shadow-sm cursor-pointer`
                            : "bg-stone-100/85 dark:bg-stone-900/45 border-stone-200/80 dark:border-stone-800 opacity-75 cursor-not-allowed"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl border font-hanzi text-base font-bold flex items-center justify-center shrink-0 ${
                              isUnlocked
                                ? tierTheme.badgeClass
                                : "bg-stone-200/80 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400"
                            }`}
                          >
                            {tierTheme.sealChar}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                              {tierTheme.name}
                            </p>
                            <p className="text-[10.5px] font-hanzi text-stone-500 dark:text-stone-400 truncate">
                              {tierTheme.calligraphyTitle}
                            </p>
                          </div>
                        </div>

                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                            <Check className="w-2.5 h-2.5" />
                            Đang dùng
                          </span>
                        ) : isUnlocked ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-[10px] font-semibold shrink-0 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                            Chọn dùng
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-200/90 dark:bg-stone-800 text-stone-600 dark:text-stone-400 text-[10px] font-semibold shrink-0">
                            <Lock className="w-2.5 h-2.5" />
                            Khóa
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div
                          aria-hidden="true"
                          className={`h-2 w-full rounded-full border border-black/10 dark:border-white/10 ${
                            isUnlocked ? tierTheme.swatchBgClass : "bg-stone-300/70 dark:bg-stone-800"
                          }`}
                        />
                        <p className="text-[10.5px] text-stone-600 dark:text-stone-400 truncate">
                          {isUnlocked ? tierTheme.subtitle : tierTheme.requirementLabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {hasLegacyData && onImportLegacyData && (
            <div className="bg-white/95 dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="text-xs text-slate-700 dark:text-slate-200">
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  Phát hiện dữ liệu học cũ trên trình duyệt này
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Gộp tiến độ học trước đây vào hồ sơ tài khoản hiện tại của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={onImportLegacyData}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-rose-600 hover:bg-rose-600 rounded-full shrink-0 cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Nhập vào tài khoản</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
            {/* Left Card: Daily Goal (Online Time + Knowledge Learned) + 6 Skill Tiles */}
            <section className={`relative overflow-hidden rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4 sm:space-y-5 transition-all ${displayTheme.cardSurfaceClass}`}>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Mục tiêu học tập hàng ngày
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Tính theo <strong className="text-slate-700 dark:text-slate-200">thời gian online</strong> và{" "}
                      <strong className="text-slate-700 dark:text-slate-200">số kiến thức học được</strong> hôm nay
                    </p>
                  </div>
                  <span className={`text-sm font-bold font-mono-tabular shrink-0 ${displayTheme.accentTextClass}`}>
                    {dailyGoalPct}%
                  </span>
                </div>

                {/* Bar 1: Online Study Time */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      1. Thời gian online học tập
                    </span>
                    <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      {todayMinutes}/{DAILY_MINUTE_GOAL} phút ({timeGoalPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${displayTheme.progressBarClass}`}
                      style={{
                        width: `${timeGoalPct > 0 ? Math.max(2, timeGoalPct) : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Bar 2: Knowledge Items Learned */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      2. Số kiến thức học được hôm nay
                    </span>
                    <span className="font-mono-tabular font-semibold text-rose-700 dark:text-rose-400">
                      {todayKnowledge}/{DAILY_KNOWLEDGE_GOAL} đơn vị ({knowledgeGoalPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-amber-500 rounded-full transition-all duration-500"
                      style={{
                        width: `${knowledgeGoalPct > 0 ? Math.max(2, knowledgeGoalPct) : 0}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    Tổng kiến thức tích lũy:{" "}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {totalAccumulatedUnits}
                    </strong>{" "}
                    đơn vị
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateSection("vocabulary")}
                  className={`text-left rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer ${displayTheme.skillTileClass}`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Từ đã thuộc</span>
                    <BookOpen className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  </div>
                  <p className="text-base sm:text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                    {totalMastered}
                    <span className="text-xs font-normal text-slate-400">
                      /{words.length}
                    </span>
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSection("writing")}
                  className={`text-left rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer ${displayTheme.skillTileClass}`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Chữ Hán viết</span>
                    <PenTool className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  </div>
                  <p className="text-base sm:text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                    {progress.writtenChars.length}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSection("drills")}
                  className={`text-left rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer ${displayTheme.skillTileClass}`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Tự điền đúng</span>
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-base sm:text-lg font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
                    {drillAccuracy}%
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSection("speaking")}
                  className={`text-left rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer ${displayTheme.skillTileClass}`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Câu tập nói</span>
                    <Mic className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  </div>
                  <p className="text-base sm:text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                    {(progress.spokenItemIds || []).length}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSection("listening")}
                  className={`text-left rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer ${displayTheme.skillTileClass}`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Bài nghe xong</span>
                    <Headphones className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  </div>
                  <p className="text-base sm:text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                    {(progress.listenedTrackIds || []).length}
                    <span className="text-xs font-normal text-slate-400">
                      /{LISTENING_PASSAGES.length}
                    </span>
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSection("exam")}
                  className={`text-left rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer ${displayTheme.skillTileClass}`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Đề &amp; Thoại</span>
                    <ClipboardCheck className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  </div>
                  <p className="text-base sm:text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                    {examAttemptsList.length}
                    <span className="text-xs font-normal text-slate-400">
                      {" "}· {progress.dialogueCompletedIds.length}/{DIALOGUE_SCENARIOS.length}
                    </span>
                  </p>
                </button>
              </div>
            </section>

            {/* Right Card: 7-Day Activity Chart */}
            <section className={`relative overflow-hidden rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4 transition-all ${displayTheme.cardSurfaceClass}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <BarChart3 className={`w-4 h-4 ${displayTheme.accentTextClass}`} />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Biểu đồ hoạt động 7 ngày gần nhất
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                    {selectedDayInfo
                      ? `Ngày ${selectedDayInfo.dayNum}/${selectedDayInfo.monthNum}${selectedDayInfo.isToday ? " (Hôm nay)" : ""}: ${selectedDayInfo.minutes} phút · ${selectedDayInfo.tasks} bài/đề`
                      : "Chọn từng ngày để xem chi tiết"}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-[#F2F4FA] dark:bg-slate-800 rounded-full">
                  <button
                    type="button"
                    onClick={() => setChartMetric("minutes")}
                    className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer border ${
                      chartMetric === "minutes"
                        ? displayTheme.activeTabClass
                        : `border-transparent text-slate-600 dark:text-slate-300 ${displayTheme.hoverBorderClass}`
                    }`}
                  >
                    Phút học
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric("tasks")}
                    className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer border ${
                      chartMetric === "tasks"
                        ? displayTheme.activeTabClass
                        : `border-transparent text-slate-600 dark:text-slate-300 ${displayTheme.hoverBorderClass}`
                    }`}
                  >
                    Số bài
                  </button>
                </div>
              </div>

              {/* Clean 7-Column Bar Chart */}
              <div className="grid grid-cols-7 gap-2 items-end h-28 sm:h-32 pt-4 pb-1 px-1 border-b border-slate-100 dark:border-slate-800">
                {weekDays.map((day) => {
                  const val = chartMetric === "minutes" ? day.minutes : day.tasks;
                  const pct =
                    val > 0 ? Math.max(10, Math.round((val / maxChartValue) * 100)) : 4;
                  const isSelected = day.key === selectedDayKey;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setSelectedDayKey(day.key)}
                      className="flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
                    >
                      <span
                        className={`text-[10px] font-mono-tabular font-semibold ${
                          val > 0 ? "text-slate-700 dark:text-slate-200" : "text-slate-300 dark:text-slate-600"
                        }`}
                      >
                        {val}
                      </span>
                      <div className="w-full max-w-[28px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-lg transition-all duration-300 ${
                            val === 0
                              ? "bg-slate-100 dark:bg-slate-800 group-hover:bg-slate-200 dark:group-hover:bg-slate-700"
                              : isSelected
                                ? displayTheme.chartBarActiveClass
                                : displayTheme.chartBarDefaultClass
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 7-Day Selector Strip */}
              <div className="grid grid-cols-7 gap-1.5">
                {weekDays.map((day) => {
                  const isSelected = day.key === selectedDayKey;
                  const hasActivity = day.minutes > 0 || day.tasks > 0;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setSelectedDayKey(day.key)}
                      className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                        isSelected
                          ? displayTheme.activeSolidClass
                          : `border-transparent bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 ${displayTheme.hoverBorderClass}`
                      }`}
                    >
                      <span
                        className={`text-[10px] font-medium ${
                          isSelected ? displayTheme.activeSolidSubtextClass : "text-slate-400 dark:text-slate-400"
                        }`}
                      >
                        {day.weekdayLabel}
                      </span>
                      <span className="text-xs font-bold font-mono-tabular mt-0.5">
                        {day.dayNum}
                      </span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          hasActivity
                            ? isSelected
                              ? "bg-white"
                              : "bg-emerald-600 dark:bg-emerald-400"
                            : "bg-transparent"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 2B: Chia sẻ & Bảng xếp hạng Kết nối bạn bè */}
      {showCommunity && (
        <section className={`rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 transition-all ${displayTheme.cardSurfaceClass}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800/60 text-[#5B35F5] dark:text-violet-400 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 flex flex-wrap items-center gap-2">
                  <span>Bảng xếp hạng &amp; Kết nối bạn bè</span>
                  {allCommunityEntries.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>{onlineCount} đang online</span>
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  So tài cấp độ, thời gian học, theo dõi trạng thái online và mời thêm bạn mới.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F2F3FB] dark:bg-slate-800 rounded-full border border-slate-200/60 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setCommunityTab("all")}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap border ${
                    communityTab === "all"
                      ? displayTheme.activeTabClass
                      : `border-transparent text-slate-600 dark:text-slate-300 ${displayTheme.hoverBorderClass}`
                  }`}
                >
                  Tất cả ({allCommunityEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCommunityTab("friends")}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap border ${
                    communityTab === "friends"
                      ? displayTheme.activeTabClass
                      : `border-transparent text-slate-600 dark:text-slate-300 ${displayTheme.hoverBorderClass}`
                  }`}
                >
                  Bạn bè ({friendEntries.length})
                </button>
              </div>
              {onRefreshCommunity && (
                <button
                  type="button"
                  disabled={communityLoading}
                  onClick={() => void onRefreshCommunity()}
                  title="Làm mới bảng xếp hạng"
                  aria-label="Làm mới bảng xếp hạng"
                  className="w-8 h-8 rounded-full bg-[#F4F5FC] dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${communityLoading ? "animate-spin" : ""}`}
                  />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Left Box: Add Friend by Invite Code */}
            <form
              onSubmit={(e) => void handleConnectSubmit(e)}
              className="bg-[#F8F9FD] dark:bg-slate-800/60 border border-slate-200/75 dark:border-slate-700/80 rounded-2xl p-3.5 sm:p-4 space-y-2.5"
            >
              <label
                htmlFor="community-invite-code-input"
                className="block text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                Thêm bạn bằng Mã mời
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="community-invite-code-input"
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                  placeholder="Nhập mã vd: HSK-A1B2C3"
                  maxLength={20}
                  className="flex-1 min-w-0 min-h-[40px] px-3.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#6D4AFF] focus:ring-2 focus:ring-[#6D4AFF]/20 font-mono-tabular"
                />
                <button
                  type="submit"
                  disabled={connectBusy}
                  className="min-h-[40px] px-4 py-2 bg-[#5B35F5] hover:bg-[#4B27E0] disabled:opacity-60 text-white text-xs font-semibold rounded-xl shadow-[0_6px_16px_-6px_rgba(91,53,245,0.55)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {connectBusy ? "Đang nối..." : "Kết nối"}
                </button>
              </div>
            </form>

            {/* Right Box: Your Invite Code + Copy & Share */}
            <div className="bg-[#F8F9FD] dark:bg-slate-800/60 border border-slate-200/75 dark:border-slate-700/80 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-slate-700 dark:text-slate-200 font-semibold">
                    Mã mời của bạn:{" "}
                    <strong className="font-mono-tabular text-[#5B35F5] dark:text-violet-400">
                      {myInviteCode || "Đang tạo..."}
                    </strong>
                  </span>
                  {myInviteCode && (
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteCode()}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 hover:border-violet-300 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copiedInviteCode ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-600 dark:text-emerald-400">Đã chép mã</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Chép mã</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  +50 XP / bạn mời
                </span>
              </div>

              {myShareUrl && (
                <div className="space-y-1">
                  {shareConfig && !shareConfig.shareUrlReachable && (
                    <span className="block text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      Link công khai dự kiến (chỉ mở được sau khi Xuất bản):
                    </span>
                  )}
                  <input
                    type="text"
                    readOnly
                    value={myShareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Liên kết chia sẻ công khai"
                    className={`w-full px-3 py-1.5 text-[11px] font-mono-tabular bg-white/95 dark:bg-slate-900 border rounded-xl select-all focus:outline-none ${
                      shareConfig && !shareConfig.shareUrlReachable
                        ? "border-amber-200/90 dark:border-amber-700/60 text-slate-400 dark:text-slate-500"
                        : "border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 focus:border-violet-400"
                    }`}
                  />
                </div>
              )}

              {shareConfig && !shareConfig.shareUrlReachable && (
                <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-700/60 p-3 text-[11px] text-amber-900 dark:text-amber-100 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <p className="font-semibold">
                        Link công khai chưa bật ({shareConfig.shareStatusCode ? `HTTP ${shareConfig.shareStatusCode}` : "Chưa xuất bản"})
                      </p>
                      <p className="text-amber-800/95 dark:text-amber-200/95 leading-relaxed">
                        Ứng dụng không thể tự bấm Xuất bản thay cho tài khoản Google của bạn. Để người khác mở được link, hãy làm 1 trong 2 cách:
                      </p>
                      <ol className="list-decimal pl-4 space-y-1 text-amber-800/95 dark:text-amber-200/95 leading-relaxed">
                        <li>
                          Nhìn lên <strong>thanh trắng phía trên cùng của Google AI Studio</strong> (bên ngoài khung app này, cạnh nút <strong>Bản phối lại</strong>), bấm nút <strong>Xuất bản</strong> (hoặc <strong>Chia sẻ → Bất kỳ ai có đường liên kết</strong>).{" "}
                          <span className="opacity-85">Nếu bạn đang mở toàn màn hình, hãy thu nhỏ khung xem trước để thấy thanh này.</span>
                        </li>
                        <li>
                          Nếu bạn đã xuất bản sang một địa chỉ Cloud Run (<code className="font-mono-tabular">https://...run.app</code>) hoặc có link công khai, hãy dán vào ô bên dưới để tự kích hoạt ngay.
                        </li>
                      </ol>
                    </div>
                  </div>

                  {onSaveCustomShareUrl && (
                    <form
                      onSubmit={(e) => void handleSaveCustomShare(e)}
                      className="space-y-1.5 pt-1 border-t border-amber-200/70 dark:border-amber-800/60"
                    >
                      <label
                        htmlFor="custom-share-url-input"
                        className="block text-[11px] font-semibold text-amber-950 dark:text-amber-100"
                      >
                        Tự gắn &amp; kiểm tra link đã Xuất bản / Chia sẻ công khai:
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                        <input
                          id="custom-share-url-input"
                          type="url"
                          value={customShareUrlInput}
                          onChange={(e) => {
                            setCustomShareUrlInput(e.target.value);
                            setCustomShareError(null);
                          }}
                          placeholder="https://ten-app-cua-ban.run.app"
                          className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-[11px] font-mono-tabular bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="submit"
                          disabled={savingCustomShareUrl}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {savingCustomShareUrl ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Đang kiểm tra...</span>
                            </>
                          ) : (
                            <>
                              <LinkIcon className="w-3 h-3" />
                              <span>Kích hoạt link</span>
                            </>
                          )}
                        </button>
                      </div>
                      {customShareError && (
                        <p className="text-[11px] font-medium text-red-700 dark:text-red-300">
                          {customShareError}
                        </p>
                      )}
                    </form>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={checkingShareUrl}
                      onClick={() => void handleRecheckShareUrl()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300/90 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-semibold hover:bg-amber-100/60 dark:hover:bg-amber-900/40 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${checkingShareUrl ? "animate-spin" : ""}`} />
                      <span>{checkingShareUrl ? "Đang kiểm tra..." : "Kiểm tra lại tự động"}</span>
                    </button>
                    {shareConfig.customShareConfigured && onSaveCustomShareUrl && (
                      <button
                        type="button"
                        disabled={savingCustomShareUrl}
                        onClick={() => void handleClearCustomShare()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-amber-800 dark:text-amber-200 hover:underline font-medium cursor-pointer"
                      >
                        <span>Xóa link tùy chỉnh</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {shareConfig?.shareUrlReachable && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Đang dùng chung Link tổng — người mới vào qua link này đều tự động đồng bộ.</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {myShareUrl && (
                        <a
                          href={myShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-violet-300 font-semibold hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Mở thử</span>
                        </a>
                      )}
                      {onSaveCustomShareUrl && isShareConfigAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomShareError(null);
                            setShowCustomUrlForm((v) => !v);
                          }}
                          className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium cursor-pointer"
                        >
                          {showCustomUrlForm ? "Đóng" : "Đổi link"}
                        </button>
                      )}
                    </div>
                  </div>
                  {showCustomUrlForm && onSaveCustomShareUrl && (
                    <form
                      onSubmit={(e) => void handleSaveCustomShare(e)}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 pt-1"
                    >
                      <input
                        type="url"
                        value={customShareUrlInput}
                        onChange={(e) => {
                          setCustomShareUrlInput(e.target.value);
                          setCustomShareError(null);
                        }}
                        placeholder="https://ten-app-cua-ban.run.app"
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-[11px] font-mono-tabular bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-400"
                      />
                      <button
                        type="submit"
                        disabled={savingCustomShareUrl}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#5B35F5] hover:bg-[#4B27E0] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {savingCustomShareUrl ? "Đang lưu..." : "Lưu link"}
                      </button>
                      {shareConfig.customShareConfigured && (
                        <button
                          type="button"
                          disabled={savingCustomShareUrl}
                          onClick={() => void handleClearCustomShare()}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Mặc định
                        </button>
                      )}
                    </form>
                  )}
                  {customShareError && (
                    <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {customShareError}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!myInviteCode || (shareConfig !== null && !isPublicShareReady)}
                  onClick={() => void handleCopyInviteLink()}
                  className="min-h-[40px] px-3 py-2 bg-white dark:bg-slate-900 hover:bg-indigo-50/70 dark:hover:bg-slate-800 border border-indigo-200/90 dark:border-slate-700 text-[#5B35F5] dark:text-violet-300 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {copiedInviteLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-600 dark:text-emerald-400">Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{shareConfig && !isPublicShareReady ? "Cần Xuất bản trước" : "Sao chép link mời"}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={!myInviteCode || (shareConfig !== null && !isPublicShareReady)}
                  onClick={() => void handleShareInviteLink()}
                  className="min-h-[40px] px-3 py-2 bg-[#5B35F5] hover:bg-[#4B27E0] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-6px_rgba(91,53,245,0.55)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Chia sẻ</span>
                </button>
              </div>
            </div>
          </div>

          {connectFeedback && (
            <div
              role="status"
              className={`rounded-2xl border p-3 flex items-center gap-2 text-xs ${
                connectFeedback.type === "success"
                  ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                  : "bg-red-50/90 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
              }`}
            >
              {connectFeedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              )}
              <span>{connectFeedback.text}</span>
            </div>
          )}

          {!(user.hasCloudSync || user.provider === "google") ? (
            <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/75 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-[11px] text-amber-900 dark:text-amber-100">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Phiên lưu cục bộ trên máy chủ hiện tại:</strong> Tài khoản đăng nhập bằng Email / SĐT / Vào học ngay{" "}
                {firebaseEmailPasswordEnabled === false
                  ? "(khi Firebase chưa bật Email/Mật khẩu) "
                  : ""}
                chỉ lưu trong phạm vi phiên máy chủ này nên có thể không đồng bộ sang thiết bị hoặc bản chia sẻ khác. Để đồng bộ toàn cầu trên cùng bảng xếp hạng, hãy đăng nhập bằng <strong>Google</strong>.
              </p>
            </div>
          ) : firebaseEmailPasswordEnabled === false ? (
            <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/55 dark:bg-indigo-950/25 p-3 flex items-start gap-2.5 text-[11px] text-indigo-900 dark:text-indigo-200">
              <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Tài khoản <strong>Google</strong> của bạn đang đồng bộ toàn cầu qua Cloud Firestore. Lưu ý: người dùng khác nếu đăng nhập bằng Email / SĐT / Vào học ngay sẽ chỉ hiển thị trên phiên máy chủ mà họ kết nối cho tới khi bật Email/Password trong Firebase Auth.
              </p>
            </div>
          ) : null}

          {/* Leaderboard List */}
          <div className="space-y-2.5">
            {displayedLeaderboard.length > 6 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={communitySearchQuery}
                  onChange={(e) => setCommunitySearchQuery(e.target.value)}
                  placeholder={`Tìm trong ${displayedLeaderboard.length} học viên theo tên hoặc mã mời...`}
                  aria-label="Tìm kiếm học viên trong bảng xếp hạng"
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs bg-[#F8F9FD] dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#6D4AFF]"
                />
              </div>
            )}
            {rankedLeaderboard.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-[#FAFBFD] dark:bg-slate-800/40 p-6 text-center space-y-1.5">
                <Users className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {communitySearchQuery.trim()
                    ? "Không tìm thấy học viên nào khớp với từ khóa."
                    : communityTab === "friends"
                      ? "Bạn chưa kết nối với người bạn nào."
                      : communityLoading
                        ? "Đang tải bảng xếp hạng..."
                        : "Chưa có học viên nào trên bảng xếp hạng."}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chia sẻ liên kết mời ở trên hoặc bấm + Kết bạn để cùng thi đua XP mỗi ngày.
                </p>
              </div>
            ) : (
              <div className={rankedLeaderboard.length > 10 ? "max-h-[600px] overflow-y-auto space-y-2.5 pr-1" : "space-y-2.5"}>
                {rankedLeaderboard.map(({ entry, rank }) => {
                  const avatarSrc = resolveAvatarUrl(entry.photoURL);
                  const presence = formatPresenceLabel(entry);
                  return (
                    <div
                      key={entry.uid}
                    className={`rounded-2xl border px-3.5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors ${
                      entry.isSelf
                        ? "bg-indigo-50/55 dark:bg-indigo-950/25 border-indigo-200/80 dark:border-indigo-800/60"
                        : "bg-white dark:bg-slate-900/90 border-slate-200/75 dark:border-slate-800 hover:border-indigo-200/80 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          rank === 1
                            ? "bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300"
                            : rank === 2
                              ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                              : rank === 3
                                ? "bg-orange-100 dark:bg-orange-900/50 text-orange-600 dark:text-orange-300"
                                : "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {rank === 1 ? <Crown className="w-4 h-4" /> : `#${rank}`}
                      </span>

                      <div className="relative shrink-0">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={entry.displayName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                          />
                        ) : (
                          <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#7B5CFF] to-[#5B35F5] text-white text-sm font-bold flex items-center justify-center">
                            {(entry.displayName.trim().charAt(0) || "H").toUpperCase()}
                          </span>
                        )}
                        <span
                          title={presence.label}
                          aria-label={presence.label}
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                            presence.isOnline
                              ? "bg-emerald-500"
                              : "bg-slate-400 dark:bg-slate-600"
                          }`}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {entry.displayName}
                          </span>
                          {entry.isSelf && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#5B35F5]/10 text-[#5B35F5] dark:text-violet-300">
                              Bạn
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                              presence.isOnline
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                presence.isOnline
                                  ? "bg-emerald-500"
                                  : "bg-slate-400 dark:bg-slate-500"
                              }`}
                            />
                            <span>{presence.label}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Cấp {entry.userLevel} · {entry.levelTitle} · HSK {entry.preferredLevel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 ml-auto shrink-0">
                      <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        <span>{entry.studyMinutes}p</span>
                        <span>{entry.exercisesCount} BT</span>
                        <span>{entry.examsCount} đề</span>
                      </div>

                      <span className="text-xs sm:text-sm font-bold font-mono-tabular text-[#5B35F5] dark:text-violet-400 whitespace-nowrap">
                        {entry.totalXp.toLocaleString("vi-VN")} XP
                      </span>

                      {!entry.isSelf && (
                        <button
                          type="button"
                          disabled={connectingUid === entry.uid}
                          onClick={() =>
                            void handleQuickFriendToggle(entry.uid, entry.isConnected)
                          }
                          title={
                            entry.isConnected
                              ? "Nhấn để hủy kết bạn"
                              : "Kết bạn ngay"
                          }
                          className={`min-h-[34px] px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            entry.isConnected
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                              : "bg-[#F4F5FC] dark:bg-slate-800 border border-indigo-200/80 dark:border-slate-700 text-[#5B35F5] dark:text-violet-300 hover:bg-indigo-100/70 dark:hover:bg-slate-700"
                          }`}
                        >
                          {entry.isConnected ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Đã kết bạn</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Kết bạn</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 3: Lộ trình 9 cấp độ HSK 3.0 & Từ hay nhầm */}
      {showRoadmap && (
        <section className={`rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 transition-all ${displayTheme.cardSurfaceClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                3. Lộ trình 9 cấp độ HSK 3.0 (Đạt ≥ {LEVEL_UP_PASS_PERCENT}% &amp; bổ sung 100%)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Đạt đủ thanh XP để thi lên cấp ≥ {LEVEL_UP_PASS_PERCENT}%. Các mục chưa tuyệt đối ở bậc trước cần thi bổ sung đạt 100% trước khi mở bậc kế tiếp nữa.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono-tabular">
              {hasAdminUnlockAll
                ? `Mở toàn bộ HSK 1–9 (Admin) · Từ vựng: ${totalVocabPct}%`
                : `Mở khóa đến HSK ${maxUnlockedLevel} · Từ vựng: ${totalVocabPct}%`}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {HSK_LEVELS_META.map((meta) => {
              const lvlWords = safeWords.filter((w) => w.level === meta.level);
              const mastered = lvlWords.filter((w) =>
                safeMasteredIds.includes(w.id)
              ).length;
              const pct =
                lvlWords.length > 0
                  ? Math.round((mastered / lvlWords.length) * 100)
                  : 0;
              const isCurrent = meta.level === selectedLevel;
              const unlocked = meta.level <= maxUnlockedLevel;
              const passedGate = isLevelUpExamPassed(meta.level, progress);
              const pendingParts = getPendingRemedialParts(meta.level, progress);
              const lvlXpProg = computeHskXpProgression(
                localLevelSummary.totalXp,
                meta.level
              );
              const xpTarget = HSK_XP_REQUIREMENTS[meta.level].targetXp;

              return (
                <div
                  key={meta.level}
                  className={`px-3.5 sm:px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 text-xs ${
                    isCurrent
                      ? `${displayTheme.activeSoftClass} ring-inset`
                      : unlocked
                        ? "bg-white dark:bg-slate-900"
                        : "bg-slate-50/70 dark:bg-slate-900/50"
                  }`}
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span
                      className={`font-bold ${
                        unlocked
                          ? "text-slate-900 dark:text-slate-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      HSK {meta.level}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-300 truncate">{meta.stage}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                      {xpTarget.toLocaleString("vi-VN")} XP
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 ml-auto flex-wrap justify-end">
                    <div className="hidden sm:block w-24 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          unlocked ? displayTheme.progressBarClass : "bg-slate-300 dark:bg-slate-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300 text-right">
                      {mastered}/{lvlWords.length} ({pct}%)
                    </span>
                    {unlocked ? (
                      <div className="flex items-center gap-2">
                        {pendingParts.length > 0 && onOpenLevelUpExam ? (
                          <button
                            type="button"
                            onClick={() => onOpenLevelUpExam(meta.level, "remedial")}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg whitespace-nowrap cursor-pointer"
                          >
                            Thi bổ sung ({pendingParts.length} mục)
                          </button>
                        ) : meta.level === maxUnlockedLevel &&
                          meta.level < 9 &&
                          !passedGate &&
                          onOpenLevelUpExam ? (
                          lvlXpProg.xpReached ? (
                            <button
                              type="button"
                              onClick={() => onOpenLevelUpExam(meta.level, "levelup")}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              Thi lên cấp
                            </button>
                          ) : (
                            <span className="px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded-lg whitespace-nowrap">
                              Còn {lvlXpProg.remainingXp.toLocaleString("vi-VN")} XP
                            </span>
                          )
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLevel(meta.level);
                            onNavigateSection("vocabulary");
                          }}
                          className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400 active:text-emerald-600 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Học cấp này
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLevel(meta.level);
                            onNavigateSection("vocabulary");
                          }}
                          className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:text-emerald-700 active:text-emerald-600 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Xem trước
                        </button>
                        {meta.level === maxUnlockedLevel + 1 && onOpenLevelUpExam ? (
                          blocker.type === "remedial_required" && blocker.remedialLevel ? (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLevelUpExam(blocker.remedialLevel!, "remedial")
                              }
                              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:text-emerald-700 active:text-emerald-600 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" />
                              <span>Thi bổ sung HSK {blocker.remedialLevel}</span>
                            </button>
                          ) : blocker.type === "exam_required" ? (
                            <button
                              type="button"
                              onClick={() => onOpenLevelUpExam(maxUnlockedLevel, "levelup")}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" />
                              <span>Thi HSK {maxUnlockedLevel} để mở</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              Cần đủ {HSK_XP_REQUIREMENTS[maxUnlockedLevel].targetXp.toLocaleString("vi-VN")} XP
                            </span>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400 whitespace-nowrap">
                            Cần qua HSK {meta.level - 1}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {(weakWords.length > 0 || examAttemptsList.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {weakWords.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/50">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Từ hay nhầm cần ôn lại
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigateSection("drills")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      <span>Luyện ngay</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <ul className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                    {weakWords.map(({ word, stat, acc }) => (
                      <li
                        key={word.id}
                        className="py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-hanzi font-semibold text-slate-900 dark:text-slate-100 mr-1.5">
                            {word.hanzi}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">{word.pinyin}</span>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-red-600 dark:text-red-400 shrink-0">
                          {stat.correct}/{stat.total} ({acc}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {examAttemptsList.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/50">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Thành tích kiểm tra ({passedExamsCount}/{examAttemptsList.length} đạt)
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigateSection("exam")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      <span>Làm đề thi</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <ul className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                    {examAttemptsList
                      .slice()
                      .sort((a, b) => b.lastAttemptAt.localeCompare(a.lastAttemptAt))
                      .slice(0, 4)
                      .map((ex) => (
                        <li
                          key={ex.examId}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-slate-700 dark:text-slate-300 truncate">
                            {ex.examNumber === 0
                              ? `HSK ${ex.level} · Thi lên cấp`
                              : ex.examNumber === -1
                                ? `HSK ${ex.level} · Thi bổ sung`
                                : `HSK ${ex.level} · Đề ${ex.examNumber}`}
                          </span>
                          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            {ex.bestScore}/{ex.totalQuestions} câu
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* SECTION 4: Tài khoản & Mã bảo mật khôi phục */}
      {showSecurity && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 5 cols: Account Controls & Quick Study Actions */}
          <section className={`lg:col-span-5 rounded-3xl p-4 sm:p-5 space-y-4 transition-all ${displayTheme.cardSurfaceClass}`}>
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <Calendar className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Quản lý phiên học &amp; Giao diện
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tùy chỉnh giao diện sáng/tối, chuyển tài khoản hoặc đặt lại dữ liệu học tập.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={authBusy}
                onClick={onSwitchAccount}
                className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 bg-[#F4F5FC] dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đổi tài khoản</span>
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignOut}
                className="min-h-[40px] px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-[#FAFBFD] dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 rounded-2xl flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                {theme === "dark" ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-600" />
                )}
                <span>Giao diện hiện tại: {theme === "dark" ? "Chế độ Tối" : "Chế độ Sáng"}</span>
              </span>
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                Đổi ngay
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection("dialogue")}
              className="w-full min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-[#FAFBFD] dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 rounded-2xl flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Thực hành giao tiếp đối thoại AI</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {(user.provider === "password" || user.hasLinkedPassword) && (
              <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                    Sao lưu &amp; Chuyển thiết bị
                  </span>
                  {lastBackupAt && (
                    <span className="text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                      Lần cuối: {formatViDate(lastBackupAt) || lastBackupAt}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={backupExportBusy}
                    onClick={() => void handleDownloadPortableBackup()}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-100 bg-white dark:bg-slate-900 hover:bg-emerald-100/70 dark:hover:bg-slate-800 border border-emerald-200 dark:border-emerald-700 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      {backupExportBusy ? "Đang tạo tệp..." : "Tải tệp (.json)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={backupCodeBusy}
                    onClick={() => void handleCopyPortableBackupCode()}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedBackupCode ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {copiedBackupCode ? "Đã sao chép Mã!" : "Sao chép Mã sao lưu"}
                    </span>
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800/90 dark:text-emerald-200/85 leading-relaxed">
                  Gói sao lưu lưu trọn vẹn tiến trình, XP, từ vựng riêng và bảng viết chữ Hán. Khi đổi sang thiết bị mới, ở màn hình Đăng nhập chọn <strong>Khôi phục từ tệp hoặc mã sao lưu</strong> để giữ nguyên 100% dữ liệu.
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              {!confirmResetOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Đặt lại toàn bộ tiến độ học tập</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-red-700 dark:text-red-400">
                    Xác nhận xóa tiến độ hiện tại?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmResetOpen(false);
                    }}
                    className="px-3.5 py-1.5 font-semibold text-white bg-red-600 hover:bg-red-700 rounded-full cursor-pointer"
                  >
                    Đồng ý đặt lại
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="px-3.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-full cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right 7 cols: Personal Contact Info (Gmail, Phone, BirthDate, Address) */}
          <section className={`lg:col-span-7 rounded-3xl p-4 sm:p-5 space-y-4 transition-all ${displayTheme.cardSurfaceClass}`}>
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-9 h-9 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800 flex items-center justify-center shrink-0">
                <UserIcon className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Thông tin cá nhân &amp; Liên hệ
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {user.provider === "password"
                    ? "Cập nhật Gmail, số điện thoại, ngày tháng năm sinh và nơi ở để đồng bộ hồ sơ & đăng nhập."
                    : "Bổ sung Gmail liên hệ, số điện thoại, ngày tháng năm sinh và nơi ở cho hồ sơ học tập của bạn."}
                </p>
              </div>
            </div>

            {contactFeedback && (
              <div
                role="alert"
                className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${
                  contactFeedback.type === "success"
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                    : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
                }`}
              >
                {contactFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <span>{contactFeedback.text}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSaveContactProfile(e)}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="profile-contact-email"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Gmail / Email
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-contact-email"
                      type="email"
                      autoComplete="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="tenban@gmail.com"
                      maxLength={254}
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="profile-contact-phone"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Số điện thoại
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-contact-phone"
                      type="tel"
                      autoComplete="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="0912 345 678"
                      maxLength={24}
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="profile-birth-date"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Ngày tháng năm sinh
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-birth-date"
                      type="date"
                      value={birthDateInput}
                      onChange={(e) => setBirthDateInput(e.target.value)}
                      max={todayKey}
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="profile-address"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Nơi ở hiện tại
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-address"
                      type="text"
                      autoComplete="street-address"
                      value={addressInput}
                      onChange={(e) => setAddressInput(e.target.value)}
                      placeholder="VD: Quận Cầu Giấy, Hà Nội"
                      maxLength={200}
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {user.provider === "password"
                    ? "Email & SĐT có thể dùng để đăng nhập lại."
                    : "Được lưu riêng tư theo tài khoản của bạn."}
                </p>
                <button
                  type="submit"
                  disabled={contactSaving}
                  className="min-h-[38px] px-4 py-2 bg-slate-900 dark:bg-rose-600 hover:bg-rose-600 disabled:opacity-60 text-white rounded-full font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {contactSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu thông tin cá nhân</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Bottom Left 6 cols: Change Password / Link Password for Google */}
          <section className={`lg:col-span-6 rounded-3xl p-4 sm:p-5 space-y-4 transition-all ${displayTheme.cardSurfaceClass}`}>
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-9 h-9 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 flex items-center justify-center shrink-0">
                <Lock className="w-4.5 h-4.5 text-amber-700 dark:text-amber-400" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {user.provider !== "password" && !user.hasLinkedPassword
                    ? "Thêm mật khẩu đăng nhập dự phòng"
                    : "Thay đổi mật khẩu"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {user.provider !== "password" && !user.hasLinkedPassword
                    ? "Đặt mật khẩu cho tài khoản Google này để đăng nhập bằng Email + Mật khẩu khi không kích được nút Google."
                    : "Đổi mật khẩu đăng nhập định kỳ để tăng cường an toàn cho tài khoản."}
                </p>
              </div>
            </div>

            {user.provider !== "password" && !user.hasLinkedPassword && onLinkGooglePassword ? (
              <form
                onSubmit={(e) => void handleLinkGooglePasswordSubmit(e)}
                className="space-y-3"
              >
                <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                  <p className="font-bold">
                    Tài khoản Google: {user.email || "Chưa có Email"}
                  </p>
                  <p className="text-[11px] leading-relaxed opacity-90">
                    Sau khi lưu mật khẩu, bạn có thể đăng nhập bằng <strong>Google</strong> hoặc bằng <strong>Email + Mật khẩu</strong> — cả 2 cách đều dùng chung 1 hồ sơ &amp; tiến trình.
                  </p>
                </div>

                {linkPwFeedback && (
                  <div
                    role="alert"
                    className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${
                      linkPwFeedback.type === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                        : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
                    }`}
                  >
                    {linkPwFeedback.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    )}
                    <span>{linkPwFeedback.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showLinkPw ? "text" : "password"}
                      autoComplete="new-password"
                      value={linkPwInput}
                      onChange={(e) => setLinkPwInput(e.target.value)}
                      placeholder="Mật khẩu mới (6–128 ký tự)"
                      maxLength={128}
                      className="w-full min-h-[38px] pl-9 pr-9 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLinkPw((v) => !v)}
                      aria-label={showLinkPw ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showLinkPw ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showLinkPw ? "text" : "password"}
                      autoComplete="new-password"
                      value={linkPwConfirm}
                      onChange={(e) => setLinkPwConfirm(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      maxLength={128}
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  autoComplete="off"
                  value={linkPwRecovery}
                  onChange={(e) => setLinkPwRecovery(e.target.value)}
                  placeholder="Mã bảo mật khôi phục (tùy chọn, 4–64 ký tự)"
                  maxLength={64}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={linkPwSaving}
                    className="min-h-[38px] px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-full font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {linkPwSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang lưu mật khẩu...</span>
                      </>
                    ) : (
                      <span>Lưu mật khẩu đăng nhập dự phòng</span>
                    )}
                  </button>
                </div>
              </form>
            ) : (user.provider === "password" || user.hasLinkedPassword) ? (
              <form
                onSubmit={(e) => void handleSubmitChangePassword(e)}
                className="space-y-3"
              >
                {(user.isGoogleLinkedAccount || user.hasLinkedPassword || Boolean(user.email)) && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/75 dark:bg-emerald-950/30 p-3 flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-100">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {user.isGoogleLinkedAccount || user.hasLinkedPassword
                          ? `Đã đồng bộ 2 chiều Gmail & Email/Mật khẩu (${user.email})`
                          : `Tự động đồng bộ với đăng nhập Gmail (${user.email})`}
                      </p>
                      <p className="text-[11px] opacity-90 mt-0.5">
                        {user.isGoogleLinkedAccount || user.hasLinkedPassword
                          ? "Đăng nhập trực tiếp bằng Google hay nhập Email + Mật khẩu đều dùng chung 1 tài khoản, tiến trình học, XP và bảng viết."
                          : "Khi bạn đăng nhập trực tiếp bằng nút Tiếp tục bằng Google với đúng địa chỉ Gmail này, hệ thống sẽ tự động gộp và đồng bộ chung tiến trình học, XP và bảng viết."}
                      </p>
                    </div>
                  </div>
                )}

                {pwFeedback && (
                  <div
                    role="alert"
                    className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${
                      pwFeedback.type === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                        : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
                    }`}
                  >
                    {pwFeedback.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    )}
                    <span>{pwFeedback.text}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="pw-change-current"
                      type={showPwCurrent ? "text" : "password"}
                      autoComplete="current-password"
                      value={pwCurrentInput}
                      onChange={(e) => setPwCurrentInput(e.target.value)}
                      placeholder="Mật khẩu hiện tại"
                      className="w-full min-h-[38px] pl-9 pr-9 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwCurrent((v) => !v)}
                      aria-label={showPwCurrent ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPwCurrent ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pw-change-new"
                        type={showPwNew ? "text" : "password"}
                        autoComplete="new-password"
                        value={pwNewInput}
                        onChange={(e) => setPwNewInput(e.target.value)}
                        placeholder="Mật khẩu mới (6–128 ký tự)"
                        maxLength={128}
                        className="w-full min-h-[38px] pl-9 pr-9 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwNew((v) => !v)}
                        aria-label={showPwNew ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPwNew ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pw-change-confirm"
                        type={showPwNew ? "text" : "password"}
                        autoComplete="new-password"
                        value={pwConfirmInput}
                        onChange={(e) => setPwConfirmInput(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới"
                        maxLength={128}
                        className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="min-h-[38px] px-4 py-2 bg-slate-900 dark:bg-rose-600 hover:bg-rose-600 disabled:opacity-60 text-white rounded-full font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {pwSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang cập nhật...</span>
                      </>
                    ) : (
                      <span>Cập nhật mật khẩu</span>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-[#FAFBFD] dark:bg-slate-800/70 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Đăng nhập bằng tài khoản Google</span>
                </div>
                <p className="leading-relaxed">
                  Mật khẩu đăng nhập của bạn được quản lý trực tiếp trong phần Bảo mật tài khoản Google.
                </p>
              </div>
            )}
          </section>

          {/* Bottom Right 6 cols: Security Recovery Code */}
          <section className={`lg:col-span-6 rounded-3xl p-4 sm:p-5 space-y-4 transition-all ${displayTheme.cardSurfaceClass}`}>
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="w-9 h-9 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800 flex items-center justify-center shrink-0">
                <KeyRound className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Mã bảo mật khôi phục
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Dùng khi quên mật khẩu để đặt lại tài khoản an toàn.
                </p>
              </div>
            </div>

            {user.provider === "password" ? (
              <div className="space-y-4">
                <div
                  className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
                    user.hasRecoveryCode
                      ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100"
                      : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100"
                  }`}
                >
                  {user.hasRecoveryCode ? (
                    <ShieldCheck className="w-4.5 h-4.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4.5 h-4.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="font-bold">
                      {user.hasRecoveryCode
                        ? "Đã thiết lập mã bảo mật"
                        : "Chưa thiết lập mã bảo mật"}
                    </p>
                    <p className="leading-relaxed opacity-90 text-[11px]">
                      {user.hasRecoveryCode
                        ? `Mã được mã hóa một chiều trên máy chủ.${
                            recoveryUpdatedStr ? ` Cập nhật: ${recoveryUpdatedStr}.` : ""
                          }`
                        : "Hãy tạo mã khôi phục bên dưới để tự lấy lại tài khoản khi cần."}
                    </p>
                  </div>
                </div>

                {user.hasRecoveryCode && (
                  <form
                    onSubmit={(e) => void handleVerifyCurrentCode(e)}
                    className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2"
                  >
                    <label
                      htmlFor="profile-verify-recovery"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Kiểm tra lại mã hiện tại
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="profile-verify-recovery"
                        type="text"
                        autoComplete="off"
                        value={verifyCodeInput}
                        onChange={(e) => setVerifyCodeInput(e.target.value)}
                        placeholder="Nhập thử mã khôi phục"
                        maxLength={64}
                        className="flex-1 min-w-0 min-h-[36px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-400"
                      />
                      <button
                        type="submit"
                        disabled={verifyBusy}
                        className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-red-700 hover:bg-slate-800 rounded-xl shrink-0 cursor-pointer"
                      >
                        {verifyBusy ? "..." : "Kiểm tra"}
                      </button>
                    </div>
                    {verifyResult && (
                      <p
                        className={`text-[11px] font-medium ${
                          verifyResult.valid
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {verifyResult.text}
                      </p>
                    )}
                  </form>
                )}

                <form
                  onSubmit={(e) => void handleSubmitRecoveryCode(e)}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {user.hasRecoveryCode
                        ? "Đổi mã bảo mật mới"
                        : "Thiết lập mã bảo mật"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const suggested = generateSuggestedRecoveryCode();
                        setNewRecoveryCode(suggested);
                        setConfirmRecoveryCode(suggested);
                        setShowNewRecovery(true);
                        setRecoveryFeedback(null);
                      }}
                      className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Tạo mã gợi ý
                    </button>
                  </div>

                  {recoveryFeedback && (
                    <div
                      role="alert"
                      className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${
                        recoveryFeedback.type === "success"
                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                          : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100"
                      }`}
                    >
                      {recoveryFeedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      )}
                      <span>{recoveryFeedback.text}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-current-pw"
                        type={showCurrentPw ? "text" : "password"}
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Mật khẩu hiện tại"
                        className="w-full min-h-[38px] pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        aria-label={showCurrentPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showCurrentPw ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="relative">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-new-code"
                        type={showNewRecovery ? "text" : "password"}
                        autoComplete="off"
                        value={newRecoveryCode}
                        onChange={(e) => setNewRecoveryCode(e.target.value)}
                        placeholder="Mã mới (4–64 ký tự)"
                        maxLength={64}
                        className="w-full min-h-[38px] pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewRecovery((v) => !v)}
                        aria-label={showNewRecovery ? "Ẩn mã bảo mật" : "Hiện mã bảo mật"}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showNewRecovery ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="relative">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-confirm-code"
                        type={showNewRecovery ? "text" : "password"}
                        autoComplete="off"
                        value={confirmRecoveryCode}
                        onChange={(e) => setConfirmRecoveryCode(e.target.value)}
                        placeholder="Nhập lại mã mới"
                        maxLength={64}
                        className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {newRecoveryCode.trim() ? (
                      <button
                        type="button"
                        onClick={() => void handleCopySuggestedCode()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-red-700 cursor-pointer"
                      >
                        {copiedSuggested ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-600">Đã sao chép mã</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép mã vừa tạo</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span />
                    )}

                    <button
                      type="submit"
                      disabled={recoverySaving}
                      className="min-h-[38px] px-4 py-2 bg-slate-900 dark:bg-rose-600 hover:bg-rose-600 disabled:opacity-60 text-white rounded-full font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {recoverySaving ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang lưu mã...</span>
                        </>
                      ) : (
                        <span>Lưu mã bảo mật khôi phục</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Bảo vệ bởi Google Sign-In</span>
                </div>
                <p className="leading-relaxed">
                  Tài khoản Google ({user.email}) được Google quản lý bảo mật và khôi phục mật khẩu trực tiếp.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
