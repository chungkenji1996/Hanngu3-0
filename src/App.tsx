import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, BookOpen, CheckCircle2, Clock, Columns2, Crown, Eye, EyeOff, KeyRound, Loader2, Lock, PenTool, X } from "lucide-react";
import Header from "./components/Header";
import LevelSelectorBar from "./components/LevelSelectorBar";
import VocabularyModule from "./components/VocabularyModule";
import WritingPracticeModule from "./components/WritingPracticeModule";
import FillDrillModule from "./components/FillDrillModule";
import DialogueModule from "./components/DialogueModule";
import HskPracticeHub from "./components/HskPracticeHub";
import HanziLookupModule from "./components/HanziLookupModule";
import PinyinModule from "./components/PinyinModule";
import HskRoadmapModule from "./components/HskRoadmapModule";
import HomeDashboardModule from "./components/HomeDashboardModule";
import PracticeHubModule from "./components/PracticeHubModule";
import type { RoadmapTrackId } from "./data/roadmapDecks";
import ExamModule from "./components/ExamModule";
import ProfileModule from "./components/ProfileModule";
import TeachersModule from "./components/TeachersModule";
import AdminModule from "./components/AdminModule";
import SupportChatWidget from "./components/SupportChatWidget";
import VipUpgradeModal from "./components/VipUpgradeModal";
import WelcomeModal from "./components/WelcomeModal";
import { isVerifiedOwnerAdmin, syncLearnerToAdminDirectory } from "./services/adminSync";
import { fetchVipStatusApi, type VipPlanId } from "./services/vipAndChatSync";
import {
  loadBankConfigFromFirestore,
  loadOwnAdminControlFromFirestore,
  loadOwnTopUpsFromFirestore,
  mergeTopUpLists,
} from "./services/firestorePersistence";
import {
  VIP_TIER_LABELS,
  formatExpiryDateVi,
  formatVnd,
  getRemainingDaysCount,
  getVipEntitlements,
  isSectionUnlockedForVip,
} from "./utils/vipPlans";
import AuthScreen from "./components/AuthScreen";
import DailySessionRecapModal from "./components/DailySessionRecapModal";
import ResilientImage from "./components/ResilientImage";
import heroBannerImg from "./assets/images/auth_hero_banner_1795416898868.jpg";
import foundationArtImg from "./assets/images/hsk_foundation_art_1795416898088.jpg";
import conversationArtImg from "./assets/images/hsk_conversation_art_1795416898101.jpg";
import {
  type AppUser,
  type InitialUserSnapshot,
  useAuth,
} from "./contexts/AuthContext";
import {
  DIALOGUE_SCENARIOS,
  HSK_LEVELS_META,
  INITIAL_VOCABULARY,
} from "./data/hskCurriculum";
import { COMMUNICATION_PHRASES } from "./data/dialogues/phrases";
import { LISTENING_PASSAGES } from "./data/listening";
import {
  flushPasswordProgressKeepalive,
  isRecoverableAccountSyncError,
  savePasswordCustomWords,
  savePasswordUserLevel,
  savePasswordUserProgress,
  savePasswordWritingBoards,
} from "./services/accountSync";
import { updateVaultProgress } from "./utils/accountVault";
import {
  areProgressSnapshotsEquivalent,
  mergeLearningProgress,
  mergeVocabWords,
} from "./utils/progressMerge";
import {
  clearStoredPendingInvite,
  computeEntryOnlineStatus,
  connectByInviteOrUidApi,
  disconnectCommunityApi,
  extractInviteCodeFromUrl,
  fetchFirestoreCommunityMembers,
  fetchLeaderboardApi,
  getStoredPendingInvite,
  isValidPublicMasterShareUrl,
  loadPublicShareBaseUrl,
  loadPublicShareConfig,
  saveCustomPublicShareUrl,
  sendCommunityPresenceApi,
  subscribeFirestoreCommunityMembers,
  syncCommunityMemberApi,
  syncFirestoreCommunityMember,
  syncFirestoreCommunityPresence,
  syncFirestorePublicShareUrl,
  type LeaderboardResponse,
  type PublicShareConfig,
} from "./services/communitySync";
import {
  DEFAULT_PROGRESS,
  sanitizeLearningProgress,
  saveCustomWords,
  saveUserProgress,
  subscribeCustomWords,
  subscribeUserProgress,
  updatePreferredLevel,
} from "./services/userSync";
import {
  AppSection,
  DailyActivityEntry,
  ExamAttemptRecord,
  HSKLevel,
  LeaderboardEntry,
  LearningProgress,
  StudentVipStatusResponse,
  VocabWord,
} from "./types/hsk";
import {
  computeUserLevelSummary,
  getLocalDateKey,
  getMaxUnlockedHskLevel,
  isHskLevelUnlocked,
  LEVEL_UP_PASS_PERCENT,
} from "./utils/levelSystem";
import {
  clearLegacyLocalData,
  getUserStorageItem,
  hasLegacyLocalData,
  readLegacyLocalData,
  setUserStorageItem,
} from "./utils/userStorage";
import {
  checkShouldAutoOpenPreviousDayReview,
  createEmptyDailySession,
  getDailySessionTotalActions,
  getPreviousDateKey,
  loadDailySession,
  markPreviousDayReviewPromptedToday,
  mutateDailySession,
  type DailySessionLog,
} from "./utils/dailySession";
import { useAppTheme } from "./utils/theme";
import {
  ACHIEVEMENT_MILESTONE_THEMES,
  computeAchievementMilestone,
  getStoredAchievementThemeTier,
  MilestoneThemeProvider,
  setStoredAchievementThemeTier,
} from "./utils/achievementThemes";
import {
  buildThemeFromProfileFrame,
  getProfileFrameForLevel,
} from "./utils/profileFrames";

const STORAGE_PROGRESS_KEY = "hanngu_hsk30_progress_v1";
const STORAGE_CUSTOM_WORDS_KEY = "hanngu_hsk30_ai_words_v1";
const STORAGE_DISCONNECTED_FRIENDS_KEY = "hanngu_hsk30_disconnected_friends_v1";

function readDisconnectedFriends(uid: string): string[] {
  try {
    const raw = getUserStorageItem(STORAGE_DISCONNECTED_FRIENDS_KEY, uid);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

function writeDisconnectedFriends(uid: string, list: string[]): void {
  try {
    setUserStorageItem(
      STORAGE_DISCONNECTED_FRIENDS_KEY,
      JSON.stringify(Array.from(new Set(list)).slice(0, 500)),
      uid
    );
  } catch {
    // ignore storage failures
  }
}

function mergeLeaderboardSources(
  viewerUid: string,
  apiBoard: LeaderboardResponse | null,
  firestoreEntries: LeaderboardEntry[],
  disconnectedUids: Set<string>
): LeaderboardResponse | null {
  if (!apiBoard && firestoreEntries.length === 0) return null;

  const byUid = new Map<string, LeaderboardEntry>();
  const apiStatusByUid = new Map<string, boolean>();

  for (const entry of apiBoard?.entries || []) {
    apiStatusByUid.set(entry.uid, Boolean(entry.isConnected));
    byUid.set(entry.uid, entry);
  }

  for (const fsEntry of firestoreEntries) {
    const existing = byUid.get(fsEntry.uid);
    if (!existing) {
      byUid.set(fsEntry.uid, fsEntry);
    } else {
      const preferFs =
        fsEntry.totalXp > existing.totalXp ||
        (fsEntry.totalXp === existing.totalXp &&
          fsEntry.updatedAt > existing.updatedAt);
      const existingPresenceIso = existing.lastActiveAt || existing.updatedAt || "";
      const fsPresenceIso = fsEntry.lastActiveAt || fsEntry.updatedAt || "";
      const fsPresenceNewer = fsPresenceIso > existingPresenceIso;
      const mergedLastActiveAt = fsPresenceNewer ? fsPresenceIso : existingPresenceIso;
      const mergedIsOnline = fsPresenceNewer ? fsEntry.isOnline : existing.isOnline;
      byUid.set(fsEntry.uid, {
        ...(preferFs ? fsEntry : existing),
        displayName:
          (preferFs ? fsEntry.displayName : existing.displayName) ||
          existing.displayName ||
          fsEntry.displayName,
        photoURL: existing.photoURL || fsEntry.photoURL || "",
        inviteCode: existing.inviteCode || fsEntry.inviteCode || "",
        lastActiveAt: mergedLastActiveAt,
        isOnline: mergedIsOnline,
        isSelf: fsEntry.uid === viewerUid,
      });
    }
  }

  const entries = Array.from(byUid.values())
    .map((entry) => {
      const isSelf = entry.uid === viewerUid;
      const apiConnected = apiStatusByUid.has(entry.uid)
        ? apiStatusByUid.get(entry.uid)!
        : true;
      return {
        ...entry,
        isSelf,
        isConnected: !isSelf && apiConnected && !disconnectedUids.has(entry.uid),
        isOnline: computeEntryOnlineStatus({
          isSelf,
          isOnline: entry.isOnline,
          lastActiveAt: entry.lastActiveAt,
          updatedAt: entry.updatedAt,
        }),
      };
    })
    .sort((a, b) => {
      if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
      if (b.userLevel !== a.userLevel) return b.userLevel - a.userLevel;
      return b.studyMinutes - a.studyMinutes;
    });

  return {
    me: entries.find((e) => e.isSelf) || apiBoard?.me || null,
    entries,
    friends: entries.filter((e) => e.isConnected),
  };
}

function isFatalFirestoreSyncError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || "");
  const lower = raw.toLowerCase();
  if (
    lower.includes("permission") ||
    lower.includes("unauthenticated") ||
    lower.includes("insufficient") ||
    lower.includes("quota") ||
    lower.includes("resource-exhausted")
  ) {
    return true;
  }
  return false;
}

function bumpDailyActivity(
  dailyActivity: Record<string, DailyActivityEntry> | undefined,
  deltas: { minutes?: number; exercises?: number; exams?: number }
): Record<string, DailyActivityEntry> {
  const key = getLocalDateKey(new Date());
  const prevMap = dailyActivity ? { ...dailyActivity } : {};
  const existing = prevMap[key] || { minutes: 0, exercises: 0, exams: 0 };
  prevMap[key] = {
    minutes: Math.max(0, existing.minutes + (deltas.minutes || 0)),
    exercises: Math.max(0, existing.exercises + (deltas.exercises || 0)),
    exams: Math.max(0, existing.exams + (deltas.exams || 0)),
  };
  return prevMap;
}

function AuthenticatedWorkspace({
  user,
  serverToken,
  initialPasswordSnapshot,
  profileReady,
  initialPreferredLevel,
}: {
  user: AppUser;
  serverToken: string | null;
  initialPasswordSnapshot: InitialUserSnapshot | null;
  profileReady: boolean;
  initialPreferredLevel: HSKLevel | null;
}) {
  const {
    firebaseUser,
    authBusy,
    firebaseEmailPasswordEnabled,
    googleMirrorSnapshot,
    getAuthBearerToken,
    switchAccount,
    signOutUser,
    updateProfile,
    changePassword,
    updateRecoveryCode,
    verifyRecoveryCode,
    linkPasswordToGoogleAccount,
    syncGoogleMirrorSnapshot,
    refreshGoogleMirrorSnapshot,
    buildPortableBackupBundle,
  } = useAuth();
  const [activeSection, setActiveSection] = useState<AppSection>("home");
  const [roadmapInitialTrack, setRoadmapInitialTrack] =
    useState<RoadmapTrackId | null>(null);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(`hnnghsk_welcome_seen_${user.uid}`) !== "1";
    } catch {
      return true;
    }
  });
  const handleDismissWelcome = useCallback(() => {
    setWelcomeModalOpen(false);
    try {
      window.sessionStorage.setItem(`hnnghsk_welcome_seen_${user.uid}`, "1");
    } catch {
      // ignore storage errors
    }
  }, [user.uid]);
  const isOwnerAdmin = isVerifiedOwnerAdmin(firebaseUser);
  const [vipStatus, setVipStatus] = useState<StudentVipStatusResponse | null>(null);
  const isAdminFullAccess = isOwnerAdmin || vipStatus?.role === "admin";
  const isAdminFullAccessRef = useRef(isAdminFullAccess);
  isAdminFullAccessRef.current = isAdminFullAccess;
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [vipDefaultPlanId, setVipDefaultPlanId] = useState<VipPlanId>("vip1");
  const [supportChatOpen, setSupportChatOpen] = useState(false);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);
  const [supportAdminOnline, setSupportAdminOnline] = useState(false);

  const getAnyAuthToken = useCallback(async (): Promise<string | null> => {
    try {
      if (firebaseUser) {
        const t = await firebaseUser.getIdToken();
        if (t) return t;
      }
    } catch {
      // fall through to custom session token
    }
    return serverToken || null;
  }, [firebaseUser, serverToken]);

  const refreshVipStatus = useCallback(async () => {
    const token = await getAnyAuthToken();
    if (!token && !firebaseUser) return;

    const uid = firebaseUser?.uid || user.uid;
    const [apiResult, fsCtrl, fsBank, fsTopUps] = await Promise.all([
      token ? fetchVipStatusApi(token).catch(() => null) : Promise.resolve(null),
      firebaseUser ? loadOwnAdminControlFromFirestore(uid) : Promise.resolve(null),
      firebaseUser ? loadBankConfigFromFirestore() : Promise.resolve(null),
      firebaseUser ? loadOwnTopUpsFromFirestore(uid) : Promise.resolve([]),
    ]);

    if (!apiResult && !fsCtrl && !fsBank && fsTopUps.length === 0) return;

    const baseData: StudentVipStatusResponse = apiResult || {
      uid,
      role: fsCtrl?.role || "student",
      vipTier: fsCtrl?.vipTier || "free",
      ...(fsCtrl?.vipExpiresAt ? { vipExpiresAt: fsCtrl.vipExpiresAt } : {}),
      balanceVnd: fsCtrl?.balanceVnd || 0,
      totalDepositedVnd: fsTopUps
        .filter((r) => r.status === "approved")
        .reduce((sum, r) => sum + (r.amountVnd || 0), 0),
      isSuspended: Boolean(fsCtrl?.isSuspended),
      canUseAi: fsCtrl ? fsCtrl.canUseAi !== false : true,
      canChatTeachers: fsCtrl ? fsCtrl.canChatTeachers !== false : true,
      bankConfig: fsBank || {
        bankName: "",
        accountNumber: "",
        accountHolder: "",
        transferNotePrefix: "HSK",
      },
      topUpRequests: fsTopUps,
    };

    const mergedTopUps = mergeTopUpLists(baseData.topUpRequests || [], fsTopUps);
    const totalApprovedFromMerged = mergedTopUps
      .filter((r) => r.status === "approved")
      .reduce((sum, r) => sum + (r.amountVnd || 0), 0);

    // Prefer Firestore admin control if server data was wiped or Firestore is newer
    const useFsCtrl =
      Boolean(fsCtrl) &&
      (!apiResult ||
        (baseData.vipTier === "free" &&
          fsCtrl!.vipTier !== "free") ||
        (baseData.balanceVnd === 0 && (fsCtrl!.balanceVnd || 0) > 0) ||
        (fsCtrl!.updatedAt &&
          fsCtrl!.updatedAt > ((baseData as { updatedAt?: string }).updatedAt || "")));

    // Prefer Firestore bankConfig when present and server config is missing or older
    const apiBankMissing =
      !baseData.bankConfig?.accountNumber ||
      baseData.bankConfig.accountNumber === "—" ||
      baseData.bankConfig.bankName === "Chưa cấu hình ngân hàng";
    const useFsBank =
      Boolean(fsBank) &&
      (apiBankMissing ||
        (fsBank!.updatedAt || "") >= (baseData.bankConfig?.updatedAt || ""));

    setVipStatus({
      ...baseData,
      ...(useFsCtrl && fsCtrl
        ? {
            role: fsCtrl.role,
            vipTier: fsCtrl.vipTier,
            ...(fsCtrl.vipExpiresAt ? { vipExpiresAt: fsCtrl.vipExpiresAt } : {}),
            balanceVnd: fsCtrl.balanceVnd,
            isSuspended: fsCtrl.isSuspended,
            canUseAi: fsCtrl.canUseAi,
            canChatTeachers: fsCtrl.canChatTeachers,
          }
        : {}),
      ...(useFsBank && fsBank ? { bankConfig: fsBank } : {}),
      topUpRequests: mergedTopUps,
      totalDepositedVnd: Math.max(baseData.totalDepositedVnd || 0, totalApprovedFromMerged),
    });
  }, [getAnyAuthToken, firebaseUser, user.uid]);

  useEffect(() => {
    void refreshVipStatus();
  }, [refreshVipStatus]);

  const vipEntitlements = useMemo(
    () =>
      getVipEntitlements(
        isOwnerAdmin ? "vip3" : vipStatus?.vipTier,
        vipStatus?.vipExpiresAt,
        isOwnerAdmin,
        vipStatus?.trialExpiresAt
      ),
    [vipStatus, isOwnerAdmin]
  );

  const openVipUpgrade = useCallback((planId: VipPlanId = "vip1") => {
    setVipDefaultPlanId(planId);
    setVipModalOpen(true);
    void refreshVipStatus();
  }, [refreshVipStatus]);

  useEffect(() => {
    if (!isOwnerAdmin && activeSection === "admin") {
      setActiveSection("home");
    }
  }, [isOwnerAdmin, activeSection]);
  const [selectedLevel, setSelectedLevel] = useState<HSKLevel>(
    initialPreferredLevel ?? initialPasswordSnapshot?.preferredLevel ?? 1
  );
  const [levelUpRequest, setLevelUpRequest] = useState<{
    level: HSKLevel;
    mode?: "levelup" | "remedial";
    nonce: number;
  } | null>(null);
  const [writingTargetWord, setWritingTargetWord] = useState<VocabWord | null>(null);
  const [vocabWritingTab, setVocabWritingTab] = useState<"vocab" | "writing" | "split">("writing");

  useEffect(() => {
    if (activeSection === "writing") {
      setVocabWritingTab("writing");
    }
  }, [activeSection]);
  const [legacyAvailable, setLegacyAvailable] = useState<boolean>(() =>
    hasLegacyLocalData()
  );
  const [syncError, setSyncError] = useState<Error | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [recapModalOpen, setRecapModalOpen] = useState(false);
  const [recapInitialTab, setRecapInitialTab] = useState<"today" | "previous">("today");
  const [autoOpenedPrevReview, setAutoOpenedPrevReview] = useState(false);
  const [dailySession, setDailySession] = useState<DailySessionLog>(() =>
    loadDailySession(user.uid)
  );
  const [selectedThemeTier, setSelectedThemeTier] = useState<number | null>(() =>
    getStoredAchievementThemeTier(user.uid)
  );
  const [communityData, setCommunityData] = useState<LeaderboardResponse | null>(null);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [googlePwBannerDismissed, setGooglePwBannerDismissed] = useState(false);
  const [vipExpiryBannerDismissed, setVipExpiryBannerDismissed] = useState(false);
  const [googlePwBannerOpen, setGooglePwBannerOpen] = useState(false);
  const [googlePwInput, setGooglePwInput] = useState("");
  const [googlePwConfirm, setGooglePwConfirm] = useState("");
  const [googlePwShow, setGooglePwShow] = useState(false);
  const [googlePwSaving, setGooglePwSaving] = useState(false);
  const [googlePwError, setGooglePwError] = useState<string | null>(null);

  const isCloudSync = Boolean(user.hasCloudSync || user.provider === "google");
  const [remoteProgressReady, setRemoteProgressReady] = useState<boolean>(!isCloudSync);

  const [customWords, setCustomWords] = useState<VocabWord[]>(() => {
    let localWords: VocabWord[] = [];
    try {
      const saved = getUserStorageItem(STORAGE_CUSTOM_WORDS_KEY, user.uid);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) localWords = parsed as VocabWord[];
      }
    } catch {
      localWords = [];
    }
    if (!isCloudSync && initialPasswordSnapshot) {
      return mergeVocabWords(initialPasswordSnapshot.customWords, localWords);
    }
    return localWords;
  });

  const [progress, setProgress] = useState<LearningProgress>(() => {
    let localProg: LearningProgress = DEFAULT_PROGRESS;
    try {
      const saved = getUserStorageItem(STORAGE_PROGRESS_KEY, user.uid);
      if (saved) {
        localProg = sanitizeLearningProgress(JSON.parse(saved) as Partial<LearningProgress>);
      }
    } catch {
      localProg = DEFAULT_PROGRESS;
    }
    if (!isCloudSync && initialPasswordSnapshot) {
      return mergeLearningProgress(
        sanitizeLearningProgress(initialPasswordSnapshot.progress),
        localProg
      );
    }
    return localProg;
  });

  const progressRef = useRef<LearningProgress>(progress);
  progressRef.current = progress;
  const progressDocExistsRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingProgressSaveRef = useRef(false);
  const apiBoardRef = useRef<LeaderboardResponse | null>(null);
  const fsCommunityEntriesRef = useRef<LeaderboardEntry[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    if (initialPreferredLevel) {
      setSelectedLevel(initialPreferredLevel);
    }
  }, [initialPreferredLevel]);

  // Reload today's session if uid or local day changes
  useEffect(() => {
    setDailySession(loadDailySession(user.uid));
  }, [user.uid]);

  const updateDailyLog = useCallback(
    (updater: (prev: DailySessionLog) => DailySessionLog) => {
      const next = mutateDailySession(user.uid, updater);
      setDailySession(next);
    },
    [user.uid]
  );

  // Cache scoped copy per uid for instant local startup
  useEffect(() => {
    setUserStorageItem(STORAGE_PROGRESS_KEY, JSON.stringify(progress), user.uid);
  }, [progress, user.uid]);

  useEffect(() => {
    setUserStorageItem(
      STORAGE_CUSTOM_WORDS_KEY,
      JSON.stringify(customWords),
      user.uid
    );
  }, [customWords, user.uid]);

  // Real-time Firestore listeners (for cloud-synced Firebase authenticated users)
  useEffect(() => {
    if (!isCloudSync || !profileReady) return;

    let unsubProgress: (() => void) | undefined;
    let unsubWords: (() => void) | undefined;
    const fallbackTimer = setTimeout(() => {
      setRemoteProgressReady(true);
    }, 1500);

    try {
      const handleListenerError = (err: Error) => {
        setRemoteProgressReady(true);
        if (isFatalFirestoreSyncError(err)) {
          setSyncError(err);
        } else {
          console.warn("Transient Firestore listener error:", err);
          showToast("Kết nối đồng bộ tạm gián đoạn — dữ liệu đang lưu trên thiết bị.");
        }
      };

      unsubProgress = subscribeUserProgress(
        user.uid,
        (remoteProgress, docExists) => {
          progressDocExistsRef.current = docExists;
          const merged = mergeLearningProgress(progressRef.current, remoteProgress);
          progressRef.current = merged;
          setProgress(merged);
          setRemoteProgressReady(true);
          if (!areProgressSnapshotsEquivalent(merged, remoteProgress)) {
            void saveUserProgress(user.uid, merged, docExists).catch(() => null);
          }
        },
        handleListenerError
      );

      unsubWords = subscribeCustomWords(
        user.uid,
        (remoteWords) => {
          setCustomWords((prev) => mergeVocabWords(remoteWords, prev));
        },
        handleListenerError
      );
    } catch (err) {
      setRemoteProgressReady(true);
      const normalized = err instanceof Error ? err : new Error(String(err));
      if (isFatalFirestoreSyncError(normalized)) {
        setSyncError(normalized);
      } else {
        console.warn("Transient Firestore listener setup error:", normalized);
      }
    }

    return () => {
      clearTimeout(fallbackTimer);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      unsubProgress?.();
      unsubWords?.();
    };
  }, [user.uid, isCloudSync, profileReady, showToast]);

  // Flush any buffered password-account progress synchronously before tab close / navigation
  useEffect(() => {
    if (isCloudSync || !serverToken || !profileReady) return;
    const flushNow = () => {
      if (!pendingProgressSaveRef.current) return;
      pendingProgressSaveRef.current = false;
      flushPasswordProgressKeepalive(serverToken, progressRef.current, user.uid);
    };
    window.addEventListener("pagehide", flushNow);
    window.addEventListener("beforeunload", flushNow);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      window.removeEventListener("beforeunload", flushNow);
      flushNow();
    };
  }, [isCloudSync, serverToken, profileReady, user.uid]);

  // Merge server mirror snapshot back into Google Firestore session (for progress learned via password login)
  const lastMergedMirrorUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isCloudSync || !profileReady || !googleMirrorSnapshot) {
      if (!googleMirrorSnapshot) {
        lastMergedMirrorUidRef.current = null;
      }
      return;
    }
    const mirrorSig = `${user.uid}:${googleMirrorSnapshot.preferredLevel}:${JSON.stringify(googleMirrorSnapshot.progress)}:${googleMirrorSnapshot.customWords.length}`;
    if (lastMergedMirrorUidRef.current === mirrorSig) return;
    lastMergedMirrorUidRef.current = mirrorSig;

    if (googleMirrorSnapshot.preferredLevel > selectedLevel) {
      setSelectedLevel(googleMirrorSnapshot.preferredLevel);
      void updatePreferredLevel(user.uid, googleMirrorSnapshot.preferredLevel).catch(
        () => null
      );
    }

    const mergedMirrorProg = mergeLearningProgress(
      progressRef.current,
      googleMirrorSnapshot.progress
    );
    if (!areProgressSnapshotsEquivalent(progressRef.current, mergedMirrorProg)) {
      progressRef.current = mergedMirrorProg;
      setProgress(mergedMirrorProg);
      void saveUserProgress(
        user.uid,
        mergedMirrorProg,
        progressDocExistsRef.current
      ).catch(() => null);
    }

    if (googleMirrorSnapshot.customWords.length > 0) {
      setCustomWords((prev) => {
        const prevList = Array.isArray(prev) ? prev : [];
        const existingKeys = new Set(
          prevList.map((w) => `${w.level}:${w.hanzi}`)
        );
        const missingFromFirestore = googleMirrorSnapshot.customWords.filter(
          (w) => w && !existingKeys.has(`${w.level}:${w.hanzi}`)
        );
        if (missingFromFirestore.length > 0) {
          void saveCustomWords(user.uid, missingFromFirestore).catch(() => null);
        }
        return mergeVocabWords(prevList, googleMirrorSnapshot.customWords);
      });
    }
  }, [googleMirrorSnapshot, isCloudSync, profileReady, selectedLevel, user.uid]);

  // Mirror Google cloud progress & custom words to server when password login is linked
  useEffect(() => {
    if (
      !isCloudSync ||
      !profileReady ||
      !remoteProgressReady ||
      !user.hasLinkedPassword
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncGoogleMirrorSnapshot({
        preferredLevel: selectedLevel,
        progress,
        customWords,
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    customWords,
    isCloudSync,
    profileReady,
    progress,
    remoteProgressReady,
    selectedLevel,
    syncGoogleMirrorSnapshot,
    user.hasLinkedPassword,
  ]);

  // Pull server mirror snapshot on window focus / visibility so Google session stays live-synced with Email+Password sessions
  const lastMirrorRefreshAtRef = useRef(0);
  useEffect(() => {
    if (!isCloudSync || !profileReady || user.provider !== "google") return;
    const triggerRefresh = () => {
      if (document.visibilityState && document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastMirrorRefreshAtRef.current < 15_000) return;
      lastMirrorRefreshAtRef.current = now;
      void refreshGoogleMirrorSnapshot();
    };
    window.addEventListener("focus", triggerRefresh);
    document.addEventListener("visibilitychange", triggerRefresh);
    return () => {
      window.removeEventListener("focus", triggerRefresh);
      document.removeEventListener("visibilitychange", triggerRefresh);
    };
  }, [isCloudSync, profileReady, refreshGoogleMirrorSnapshot, user.provider]);

  // Sync writing boards updates for Email/Phone accounts and linked Google accounts
  useEffect(() => {
    if (!profileReady) return;
    let timer: number | null = null;
    const handleBoardsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<unknown[]>).detail;
      if (!Array.isArray(detail)) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!isCloudSync && serverToken) {
          void savePasswordWritingBoards(serverToken, detail).catch(() => null);
        } else if (isCloudSync && user.hasLinkedPassword) {
          void syncGoogleMirrorSnapshot({
            preferredLevel: selectedLevel,
            progress: progressRef.current,
            customWords,
            explicitWritingBoards: true,
          });
        }
      }, 900);
    };
    window.addEventListener("hsk30-writing-boards-updated", handleBoardsUpdated);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener(
        "hsk30-writing-boards-updated",
        handleBoardsUpdated
      );
    };
  }, [
    customWords,
    isCloudSync,
    profileReady,
    selectedLevel,
    serverToken,
    syncGoogleMirrorSnapshot,
    user.hasLinkedPassword,
  ]);

  const prevDayAutoPromptCheckedRef = useRef(false);
  useEffect(() => {
    if (!profileReady || !remoteProgressReady || prevDayAutoPromptCheckedRef.current) {
      return;
    }
    prevDayAutoPromptCheckedRef.current = true;
    const todayKey = getLocalDateKey();
    const check = checkShouldAutoOpenPreviousDayReview({
      uid: user.uid,
      progress: progressRef.current,
      todayKey,
    });
    if (!check.shouldPrompt) return;
    markPreviousDayReviewPromptedToday(user.uid, todayKey);
    const openTimer = setTimeout(() => {
      setAutoOpenedPrevReview(true);
      setRecapInitialTab("previous");
      setRecapModalOpen(true);
    }, 350);
    return () => clearTimeout(openTimer);
  }, [profileReady, remoteProgressReady, user.uid]);

  if (syncError) {
    throw syncError;
  }

  const persistProgressUpdate = useCallback(
    (nextProgress: LearningProgress, options?: { replace?: boolean }) => {
      if (!profileReady) return;
      if (!isCloudSync) {
        updateVaultProgress(user.uid, nextProgress, {
          replaceProgress: Boolean(options?.replace),
        });
      }
      pendingProgressSaveRef.current = true;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        pendingProgressSaveRef.current = false;
        if (isCloudSync) {
          void saveUserProgress(
            user.uid,
            nextProgress,
            progressDocExistsRef.current
          ).catch((err) => {
            const normalized = err instanceof Error ? err : new Error(String(err));
            if (isFatalFirestoreSyncError(normalized)) {
              setSyncError(normalized);
            } else {
              console.warn("Transient progress sync failure:", normalized);
              showToast("Mạng tạm gián đoạn — tiến độ vẫn được lưu trên thiết bị.");
            }
          });
        } else if (serverToken) {
          void savePasswordUserProgress(serverToken, nextProgress, {
            replace: Boolean(options?.replace),
            uid: user.uid,
          }).catch((err) => {
            if (isRecoverableAccountSyncError(err)) {
              console.warn("Transient server progress sync failure:", err);
            } else {
              console.error("Failed to save user progress:", err);
            }
          });
        }
      }, 150);
    },
    [profileReady, isCloudSync, user.uid, serverToken, showToast]
  );

  const mutateProgress = useCallback(
    (
      updater: (prev: LearningProgress) => LearningProgress,
      options?: { replace?: boolean }
    ) => {
      const next = updater(progressRef.current);
      if (next === progressRef.current) return;
      progressRef.current = next;
      setProgress(next);
      persistProgressUpdate(next, options);
    },
    [persistProgressUpdate]
  );

  // Active Study Time Heartbeat (ticks every 30s when tab is visible)
  useEffect(() => {
    if (!profileReady) return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      mutateProgress((prev) => {
        const prevSec = Math.max(0, Math.floor(Number(prev.studySeconds || 0)));
        const nextSec = prevSec + 30;
        const gainedMinutes = Math.floor(nextSec / 60) - Math.floor(prevSec / 60);
        return {
          ...prev,
          studySeconds: nextSec,
          dailyActivity:
            gainedMinutes > 0
              ? bumpDailyActivity(prev.dailyActivity, { minutes: gainedMinutes })
              : prev.dailyActivity || {},
        };
      });
    }, 30000);

    return () => clearInterval(interval);
  }, [profileReady, mutateProgress]);

  // Compute live level, XP summary & max unlocked HSK level
  const levelSummary = useMemo(
    () => computeUserLevelSummary(progress),
    [progress]
  );

  const maxUnlockedLevel = useMemo<HSKLevel>(
    () => (isAdminFullAccess ? 9 : getMaxUnlockedHskLevel(progress)),
    [isAdminFullAccess, progress]
  );
  const isViewingLockedLevel = selectedLevel > maxUnlockedLevel;

  const totalAccumulatedUnits = useMemo(
    () =>
      (Array.isArray(progress.masteredWordIds) ? progress.masteredWordIds.length : 0) +
      (Array.isArray(progress.writtenChars) ? progress.writtenChars.length : 0) +
      (Array.isArray(progress.spokenItemIds) ? progress.spokenItemIds.length : 0) +
      (Array.isArray(progress.listenedTrackIds) ? progress.listenedTrackIds.length : 0) +
      (Array.isArray(progress.dialogueCompletedIds) ? progress.dialogueCompletedIds.length : 0) +
      Object.keys(progress.examAttempts || {}).length,
    [progress]
  );

  const milestoneState = useMemo(
    () =>
      computeAchievementMilestone({
        totalXp: levelSummary.totalXp,
        totalUnits: totalAccumulatedUnits,
        maxUnlockedLevel,
      }),
    [levelSummary.totalXp, totalAccumulatedUnits, maxUnlockedLevel]
  );

  const prevUnlockedTierRef = useRef<number>(milestoneState.unlockedTier);

  useEffect(() => {
    setSelectedThemeTier(getStoredAchievementThemeTier(user.uid));
  }, [user.uid]);

  useEffect(() => {
    if (milestoneState.unlockedTier > prevUnlockedTierRef.current) {
      const upgradedTier = milestoneState.unlockedTier;
      prevUnlockedTierRef.current = upgradedTier;
      const unlockedTheme = ACHIEVEMENT_MILESTONE_THEMES[upgradedTier];
      if (unlockedTheme) {
        showToast(
          `Chúc mừng! Bạn đã mở khóa giao diện "${unlockedTheme.name}".`
        );
      }
    } else if (milestoneState.unlockedTier < prevUnlockedTierRef.current) {
      prevUnlockedTierRef.current = milestoneState.unlockedTier;
    }
  }, [milestoneState.unlockedTier, showToast]);

  const effectiveThemeTier =
    selectedThemeTier !== null &&
    selectedThemeTier >= 0 &&
    selectedThemeTier <= milestoneState.unlockedTier
      ? selectedThemeTier
      : milestoneState.unlockedTier;

  const activeAchievementTheme =
    ACHIEVEMENT_MILESTONE_THEMES[effectiveThemeTier] ||
    ACHIEVEMENT_MILESTONE_THEMES[0];

  const activeProfileFrame = useMemo(
    () => getProfileFrameForLevel(levelSummary.level).current,
    [levelSummary.level]
  );

  const isFrameSyncedTheme = selectedThemeTier === null;

  const workspaceTheme = useMemo(
    () =>
      buildThemeFromProfileFrame(
        activeProfileFrame,
        activeAchievementTheme,
        isFrameSyncedTheme
      ),
    [activeProfileFrame, activeAchievementTheme, isFrameSyncedTheme]
  );

  const handleSelectThemeTier = useCallback(
    (tier: number | null) => {
      if (tier === null) {
        setSelectedThemeTier(null);
        setStoredAchievementThemeTier(user.uid, null);
        showToast(
          `Đã đồng bộ màu nền toàn trang theo ${activeProfileFrame.frameName}.`
        );
        return;
      }
      if (tier < 0 || tier > milestoneState.unlockedTier) {
        return;
      }
      setSelectedThemeTier(tier);
      setStoredAchievementThemeTier(user.uid, tier);
      const chosen = ACHIEVEMENT_MILESTONE_THEMES[tier];
      if (chosen) {
        showToast(
          `Đã chọn bộ "${chosen.name}" (màu nền trang vẫn theo ${activeProfileFrame.frameName}).`
        );
      }
    },
    [milestoneState.unlockedTier, user.uid, showToast, activeProfileFrame.frameName]
  );

  const syncAndRefreshCommunity = useCallback(async () => {
    if (!profileReady) return;
    setCommunityLoading(true);
    try {
      const token = await getAuthBearerToken();
      const pendingInvite = getStoredPendingInvite();
      const synced = token
        ? await syncCommunityMemberApi(token, {
            displayName: user.displayName,
            photoURL: user.photoURL,
            preferredLevel: selectedLevel,
            progress: progressRef.current,
            applyInviteCode: pendingInvite,
          }).catch(() => null)
        : null;

      if (synced?.connectedInviter) {
        clearStoredPendingInvite();
        showToast(
          `Đã kết nối bạn bè với ${synced.connectedInviter.displayName} (+50 XP)!`
        );
      }

      if (isCloudSync) {
        await syncFirestoreCommunityMember({
          uid: user.uid,
          displayName: user.displayName,
          photoURL: user.photoURL,
          preferredLevel: selectedLevel,
          progress: progressRef.current,
          inviteCode: synced?.member?.inviteCode,
          minTotalXp: synced?.member?.totalXp,
        }).catch((err) => {
          const normalized = err instanceof Error ? err : new Error(String(err));
          if (isFatalFirestoreSyncError(normalized)) {
            console.warn("Firestore community write restricted:", normalized.message);
          } else {
            console.warn("Transient Firestore community sync failure:", normalized);
          }
        });
      }

      void syncLearnerToAdminDirectory({
        uid: user.uid,
        displayName: user.displayName,
        email: firebaseUser?.email || user.email || undefined,
        phone: user.phone || undefined,
        photoURL: user.photoURL || undefined,
        authSource: isCloudSync
          ? "google"
          : user.isQuickGuest
            ? "guest"
            : "password",
        isQuickGuest: Boolean(user.isQuickGuest),
        isGoogleLinked: Boolean(isCloudSync),
        hasLocalPassword: Boolean(!isCloudSync && !user.isQuickGuest),
        preferredLevel: selectedLevel,
        progress: progressRef.current,
        customWordsCount: customWords.length,
        createdAt:
          user.createdAt ||
          (firebaseUser?.metadata?.creationTime
            ? new Date(firebaseUser.metadata.creationTime).toISOString()
            : undefined),
        isOnline: true,
      });

      const [shareCfg, initialApiBoard, fsEntries] = await Promise.all([
        loadPublicShareConfig(false).catch(() => null),
        token ? fetchLeaderboardApi(token).catch(() => null) : Promise.resolve(null),
        isCloudSync && firebaseUser
          ? fetchFirestoreCommunityMembers(user.uid)
          : Promise.resolve([]),
      ]);

      if (
        isCloudSync &&
        shareCfg?.shareBaseUrl &&
        isValidPublicMasterShareUrl(shareCfg.shareBaseUrl)
      ) {
        void syncFirestorePublicShareUrl({
          masterShareBaseUrl: shareCfg.shareBaseUrl,
          uid: user.uid,
          userEmail: firebaseUser?.email || user.email,
          emailVerified: firebaseUser?.emailVerified,
        });
      }

      let apiBoard = initialApiBoard;

      if (pendingInvite && !synced?.connectedInviter) {
        const isSelfCode =
          Boolean(synced?.member?.inviteCode) &&
          pendingInvite.toUpperCase() === synced!.member.inviteCode.toUpperCase();
        const alreadyInFriends = Boolean(
          apiBoard?.friends?.some(
            (f) => f.inviteCode?.toUpperCase() === pendingInvite.toUpperCase()
          )
        );
        if (isSelfCode || alreadyInFriends) {
          clearStoredPendingInvite();
        } else if (token) {
          const fsInviter = fsEntries.find(
            (e) =>
              e.uid !== user.uid &&
              e.inviteCode?.toUpperCase() === pendingInvite.toUpperCase()
          );
          if (fsInviter) {
            const connRes = await connectByInviteOrUidApi(token, {
              inviteCode: pendingInvite,
            }).catch(() => null);
            if (connRes?.ok) {
              apiBoard = connRes.data;
              clearStoredPendingInvite();
              showToast(
                `Đã kết nối bạn bè với ${connRes.data.connectedUser.displayName} (+50 XP)!`
              );
            }
          } else if (synced?.member) {
            clearStoredPendingInvite();
          }
        }
      }

      apiBoardRef.current = apiBoard;
      fsCommunityEntriesRef.current = fsEntries;

      const disconnectedSet = new Set(readDisconnectedFriends(user.uid));
      const merged = mergeLeaderboardSources(
        user.uid,
        apiBoard,
        fsEntries,
        disconnectedSet
      );
      if (merged) {
        setCommunityData(merged);
      }
    } catch {
      // ignore transient community sync errors
    } finally {
      setCommunityLoading(false);
    }
  }, [
    profileReady,
    getAuthBearerToken,
    user.uid,
    user.displayName,
    user.photoURL,
    user.email,
    firebaseUser,
    isCloudSync,
    selectedLevel,
    showToast,
  ]);

  // Real-time Firestore listener so newly invited/joined app users appear immediately
  useEffect(() => {
    if (!profileReady || !isCloudSync || !firebaseUser) return;
    let unsub: (() => void) | undefined;
    try {
      unsub = subscribeFirestoreCommunityMembers(
        user.uid,
        (fsEntries) => {
          fsCommunityEntriesRef.current = fsEntries;
          const merged = mergeLeaderboardSources(
            user.uid,
            apiBoardRef.current,
            fsEntries,
            new Set(readDisconnectedFriends(user.uid))
          );
          if (merged) {
            setCommunityData(merged);
          }
        },
        (err) => {
          console.warn("Transient Firestore community snapshot error:", err.message);
        }
      );
    } catch {
      // ignore snapshot setup failures
    }
    return () => {
      unsub?.();
    };
  }, [profileReady, isCloudSync, firebaseUser, user.uid]);

  // Periodic background refresh & TTL re-evaluation when viewing Profile/Community
  useEffect(() => {
    if (!profileReady || activeSection !== "profile") return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void syncAndRefreshCommunity();
    }, 12000);
    const presenceExpiryInterval = setInterval(() => {
      setCommunityData((prev) => {
        if (!prev) return prev;
        const nextEntries = prev.entries.map((entry) => ({
          ...entry,
          isOnline: computeEntryOnlineStatus(entry),
        }));
        return {
          me: prev.me ? { ...prev.me, isOnline: true } : null,
          entries: nextEntries,
          friends: nextEntries.filter((entry) => entry.isConnected),
        };
      });
    }, 15000);
    return () => {
      clearInterval(interval);
      clearInterval(presenceExpiryInterval);
    };
  }, [profileReady, activeSection, syncAndRefreshCommunity]);

  const latestPresenceTokenRef = useRef<string | null>(serverToken);
  useEffect(() => {
    if (serverToken) {
      latestPresenceTokenRef.current = serverToken;
    }
  }, [serverToken]);

  // Live Online / Offline Presence Heartbeat (across Google, Email/Phone & Quick-Join)
  useEffect(() => {
    if (!profileReady) return;
    let disposed = false;

    const sendHeartbeat = async (online: boolean) => {
      const token = await getAuthBearerToken().catch(() => latestPresenceTokenRef.current);
      if (token) {
        latestPresenceTokenRef.current = token;
      }
      if (disposed && online) return;
      if (token) {
        void sendCommunityPresenceApi(token, online);
      }
      if (isCloudSync) {
        void syncFirestoreCommunityPresence(user.uid, online);
      }
    };

    void sendHeartbeat(true);

    const heartbeatTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void sendHeartbeat(true);
    }, 35000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat(true);
      }
    };

    const handlePageHide = () => {
      const cachedToken = latestPresenceTokenRef.current;
      if (cachedToken) {
        void sendCommunityPresenceApi(cachedToken, false, true);
      }
      if (isCloudSync) {
        void syncFirestoreCommunityPresence(user.uid, false);
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", handlePageHide);
      window.addEventListener("beforeunload", handlePageHide);
    }

    return () => {
      disposed = true;
      clearInterval(heartbeatTimer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("pagehide", handlePageHide);
        window.removeEventListener("beforeunload", handlePageHide);
      }
    };
  }, [profileReady, user.uid, isCloudSync, getAuthBearerToken]);

  const handleSignOutWithPresence = useCallback(async () => {
    const token = await getAuthBearerToken().catch(() => latestPresenceTokenRef.current);
    const ops: Promise<unknown>[] = [];
    if (token) {
      ops.push(sendCommunityPresenceApi(token, false, true));
    }
    if (isCloudSync) {
      ops.push(syncFirestoreCommunityPresence(user.uid, false));
    }
    await Promise.race([
      Promise.allSettled(ops),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
    await signOutUser();
  }, [getAuthBearerToken, isCloudSync, user.uid, signOutUser]);

  const handleSwitchAccountWithPresence = useCallback(async () => {
    const token = await getAuthBearerToken().catch(() => latestPresenceTokenRef.current);
    const ops: Promise<unknown>[] = [];
    if (token) {
      ops.push(sendCommunityPresenceApi(token, false, true));
    }
    if (isCloudSync) {
      ops.push(syncFirestoreCommunityPresence(user.uid, false));
    }
    await Promise.race([
      Promise.allSettled(ops),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
    await switchAccount();
  }, [getAuthBearerToken, isCloudSync, user.uid, switchAccount]);

  useEffect(() => {
    if (!profileReady) return;
    const delay = activeSection === "profile" ? 250 : 1400;
    const timer = setTimeout(() => {
      void syncAndRefreshCommunity();
    }, delay);
    return () => clearTimeout(timer);
  }, [
    profileReady,
    activeSection,
    levelSummary.totalXp,
    levelSummary.exercisesCount,
    levelSummary.examsCount,
    levelSummary.studyMinutes,
    syncAndRefreshCommunity,
  ]);

  const handleConnectFriend = useCallback(
    async (params: {
      inviteCode?: string;
      targetUid?: string;
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      const token = await getAuthBearerToken();
      if (!token) {
        return { ok: false, error: "Phiên đăng nhập chưa sẵn sàng." };
      }
      if (!communityData?.me) {
        await syncAndRefreshCommunity();
      }
      if (params.targetUid) {
        const nextDisconnected = readDisconnectedFriends(user.uid).filter(
          (id) => id !== params.targetUid
        );
        writeDisconnectedFriends(user.uid, nextDisconnected);
      }
      const res = await connectByInviteOrUidApi(token, params);
      if (!res.ok) {
        // Fallback if target user exists only in Firestore cloud communityMembers
        if (params.targetUid) {
          const fsTarget = communityData?.entries.find(
            (e) => e.uid === params.targetUid
          );
          if (fsTarget) {
            await syncAndRefreshCommunity();
            showToast(`Đã kết bạn với ${fsTarget.displayName}.`);
            return { ok: true };
          }
        }
        return { ok: false, error: res.error };
      }
      const nextDisconnected = readDisconnectedFriends(user.uid).filter(
        (id) => id !== res.data.connectedUser.uid
      );
      writeDisconnectedFriends(user.uid, nextDisconnected);
      await syncAndRefreshCommunity();
      showToast(`Đã kết bạn với ${res.data.connectedUser.displayName}.`);
      return { ok: true };
    },
    [
      getAuthBearerToken,
      communityData?.me,
      communityData?.entries,
      user.uid,
      syncAndRefreshCommunity,
      showToast,
    ]
  );

  const handleDisconnectFriend = useCallback(
    async (targetUid: string) => {
      const nextDisconnected = Array.from(
        new Set([...readDisconnectedFriends(user.uid), targetUid])
      );
      writeDisconnectedFriends(user.uid, nextDisconnected);
      const token = await getAuthBearerToken();
      if (token) {
        await disconnectCommunityApi(token, targetUid).catch(() => null);
      }
      setCommunityData((prev) => {
        if (!prev) return prev;
        const nextEntries = prev.entries.map((entry) =>
          entry.uid === targetUid ? { ...entry, isConnected: false } : entry
        );
        return {
          me: prev.me,
          entries: nextEntries,
          friends: nextEntries.filter((entry) => entry.isConnected),
        };
      });
      showToast("Đã hủy kết nối bạn bè.");
    },
    [getAuthBearerToken, user.uid, showToast]
  );

  const handleSaveCustomShareUrl = useCallback(
    async (
      shareUrl: string
    ): Promise<
      { ok: true; config: PublicShareConfig } | { ok: false; error: string }
    > => {
      const token = await getAuthBearerToken();
      if (!token) {
        return { ok: false, error: "Phiên đăng nhập chưa sẵn sàng." };
      }
      const res = await saveCustomPublicShareUrl(token, shareUrl);
      if (
        res.ok &&
        isCloudSync &&
        res.config.shareBaseUrl &&
        isValidPublicMasterShareUrl(res.config.shareBaseUrl)
      ) {
        void syncFirestorePublicShareUrl({
          masterShareBaseUrl: res.config.shareBaseUrl,
          uid: user.uid,
          userEmail: firebaseUser?.email || user.email,
          emailVerified: firebaseUser?.emailVerified,
        });
      }
      return res;
    },
    [getAuthBearerToken, isCloudSync, user.uid, user.email, firebaseUser?.email, firebaseUser?.emailVerified]
  );

  const handleSearchJump = (query: string) => {
    const q = query.toLowerCase();
    if (isOwnerAdmin && (q.includes("quản trị") || q.includes("admin"))) {
      setActiveSection("admin");
      return;
    }
    if (q.includes("hồ sơ") || q.includes("tiến độ") || q.includes("cấp")) {
      setActiveSection("profile");
      return;
    }
    if (q.includes("viết") || q.includes("bút thuận")) {
      setActiveSection("writing");
      return;
    }
    if (q.includes("nghe")) {
      setActiveSection("listening");
      return;
    }
    if (q.includes("nói")) {
      setActiveSection("speaking");
      return;
    }
    if (q.includes("thi") || q.includes("kiểm tra")) {
      setActiveSection("exam");
      return;
    }
    if (q.includes("trang chủ") || q.includes("trang chu") || q.includes("home")) {
      setActiveSection("home");
      return;
    }
    if (q.includes("luyện tập") || q.includes("luyen tap") || q.includes("quiz")) {
      setActiveSection("practice");
      return;
    }
    if (q.includes("lộ trình") || q.includes("lo trinh") || q.includes("bài học") || q.includes("roadmap")) {
      setActiveSection("roadmap");
      return;
    }
    if (q.includes("pinyin")) {
      setActiveSection("pinyin");
      return;
    }
    if (q.includes("giao tiếp") || q.includes("hội thoại")) {
      setActiveSection("dialogue");
      return;
    }
    if (q.includes("giáo viên") || q.includes("thầy") || q.includes("cô giáo")) {
      setActiveSection("teachers");
      return;
    }
    if (/[\u4e00-\u9fff]/.test(query)) {
      setActiveSection("lookup");
      return;
    }
    setActiveSection("vocabulary");
  };

  const allWords = [
    ...INITIAL_VOCABULARY,
    ...(Array.isArray(customWords) ? customWords : []),
  ];
  const levelMeta =
    HSK_LEVELS_META.find((m) => m.level === selectedLevel) || HSK_LEVELS_META[0];

  const persistSelectedLevel = useCallback(
    (lvl: HSKLevel) => {
      if (!profileReady) return;
      if (isCloudSync) {
        void updatePreferredLevel(user.uid, lvl).catch((err) => {
          const normalized = err instanceof Error ? err : new Error(String(err));
          if (isFatalFirestoreSyncError(normalized)) {
            setSyncError(normalized);
          } else {
            console.warn("Transient preferred level sync failure:", normalized);
          }
        });
      } else if (serverToken) {
        void savePasswordUserLevel(serverToken, lvl, user.uid).catch((err) => {
          console.error("Failed to update preferred level:", err);
        });
      }
    },
    [profileReady, isCloudSync, user.uid, serverToken]
  );

  const getEffectiveMaxUnlockedLevel = useCallback(
    (): HSKLevel =>
      isAdminFullAccessRef.current ? 9 : getMaxUnlockedHskLevel(progressRef.current),
    []
  );

  const isEffectiveLevelUnlocked = useCallback(
    (lvl: HSKLevel): boolean =>
      isAdminFullAccessRef.current || isHskLevelUnlocked(lvl, progressRef.current),
    []
  );

  const handleSelectLevel = (lvl: HSKLevel) => {
    setSelectedLevel(lvl);
    setWritingTargetWord(null);
    if (isEffectiveLevelUnlocked(lvl)) {
      persistSelectedLevel(lvl);
    }
  };

  const handleOpenLevelUpExam = (
    targetLevel?: HSKLevel,
    mode: "levelup" | "remedial" = "levelup"
  ) => {
    const currentMax = getEffectiveMaxUnlockedLevel();
    const fallbackLevel = selectedLevel <= currentMax ? selectedLevel : currentMax;
    const examLevel =
      targetLevel && targetLevel <= currentMax ? targetLevel : fallbackLevel;
    setSelectedLevel(examLevel);
    setWritingTargetWord(null);
    persistSelectedLevel(examLevel);
    setLevelUpRequest({ level: examLevel, mode, nonce: Date.now() });
    setActiveSection("exam");
  };

  const handleAdvanceToLevel = (nextLevel: HSKLevel) => {
    if (!isEffectiveLevelUnlocked(nextLevel)) {
      const currentMax = getEffectiveMaxUnlockedLevel();
      showToast(
        `Hãy vượt qua Bài test lên cấp HSK ${currentMax} (≥ ${LEVEL_UP_PASS_PERCENT}%) trước khi chuyển sang HSK ${nextLevel}.`
      );
      return;
    }
    setSelectedLevel(nextLevel);
    setWritingTargetWord(null);
    persistSelectedLevel(nextLevel);
    setActiveSection("vocabulary");
    showToast(`Chúc mừng! Đã mở khóa và chuyển sang HSK ${nextLevel}.`);
  };

  const warnLockedStudy = useCallback(
    (targetLvl?: HSKLevel) => {
      const currentMax = getEffectiveMaxUnlockedLevel();
      const lvlToReport = targetLvl ?? selectedLevel;
      showToast(
        `HSK ${lvlToReport} đang ở chế độ chỉ xem. Cần vượt qua Bài test HSK ${currentMax} (≥ ${LEVEL_UP_PASS_PERCENT}%) để học tập.`
      );
    },
    [selectedLevel, showToast, getEffectiveMaxUnlockedLevel]
  );

  const handleToggleMastered = (wordId: string) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    const currentMasteredList = Array.isArray(progressRef.current.masteredWordIds)
      ? progressRef.current.masteredWordIds
      : [];
    const wasMastered = currentMasteredList.includes(wordId);
    mutateProgress((prev) => {
      const prevMastered = Array.isArray(prev.masteredWordIds) ? prev.masteredWordIds : [];
      const exists = prevMastered.includes(wordId);
      return {
        ...prev,
        masteredWordIds: exists
          ? prevMastered.filter((id) => id !== wordId)
          : [...prevMastered, wordId],
        dailyActivity: !exists
          ? bumpDailyActivity(prev.dailyActivity, { exercises: 1 })
          : prev.dailyActivity || {},
      };
    });
    if (!wasMastered) {
      const wordObj = allWords.find((w) => w.id === wordId);
      if (wordObj) {
        updateDailyLog((prev) => {
          if (prev.wordsMastered.some((w) => w.id === wordId)) return prev;
          return {
            ...prev,
            wordsMastered: [
              {
                id: wordObj.id,
                hanzi: wordObj.hanzi,
                pinyin: wordObj.pinyin,
                meaning: wordObj.meaning,
                level: wordObj.level,
                at: new Date().toISOString(),
              },
              ...prev.wordsMastered,
            ],
          };
        });
      }
    }
  };

  const handleCharWritten = (char: string) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    mutateProgress((prev) => {
      const prevWritten = Array.isArray(prev.writtenChars) ? prev.writtenChars : [];
      const nextWritten = prevWritten.includes(char)
        ? prevWritten
        : [...prevWritten, char];
      return {
        ...prev,
        writtenChars: nextWritten,
        dailyActivity: bumpDailyActivity(prev.dailyActivity, { exercises: 1 }),
      };
    });
    updateDailyLog((prev) => {
      if (prev.charsWritten.some((c) => c.char === char)) return prev;
      return {
        ...prev,
        charsWritten: [
          { char, at: new Date().toISOString() },
          ...prev.charsWritten,
        ],
      };
    });
  };

  const handleRecordDrillResult = (
    isCorrect: boolean,
    word?: VocabWord,
    mode?: string
  ) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    mutateProgress((prev) => {
      const nextWordStats = { ...(prev.drillWordStats || {}) };
      if (word) {
        const existing = nextWordStats[word.id] || {
          correct: 0,
          total: 0,
          modesWrong: [],
        };
        const existingModes = existing.modesWrong || [];
        const updatedModes =
          !isCorrect && mode && !existingModes.includes(mode)
            ? [...existingModes, mode]
            : existingModes;
        nextWordStats[word.id] = {
          correct: existing.correct + (isCorrect ? 1 : 0),
          total: existing.total + 1,
          lastWrongAt: !isCorrect ? new Date().toISOString() : existing.lastWrongAt,
          modesWrong: updatedModes,
        };
      }
      return {
        ...prev,
        drillCorrect: prev.drillCorrect + (isCorrect ? 1 : 0),
        drillTotal: prev.drillTotal + 1,
        drillWordStats: nextWordStats,
        dailyActivity: bumpDailyActivity(prev.dailyActivity, { exercises: 1 }),
      };
    });
    updateDailyLog((prev) => ({
      ...prev,
      drills: [
        {
          wordId: word?.id,
          hanzi: word?.hanzi,
          pinyin: word?.pinyin,
          meaning: word?.meaning,
          isCorrect,
          mode,
          at: new Date().toISOString(),
        },
        ...prev.drills,
      ].slice(0, 120),
    }));
  };

  const handleScenarioComplete = (scenarioId: string) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    mutateProgress((prev) => {
      const prevDialogues = Array.isArray(prev.dialogueCompletedIds)
        ? prev.dialogueCompletedIds
        : [];
      const nextIds = prevDialogues.includes(scenarioId)
        ? prevDialogues
        : [...prevDialogues, scenarioId];
      return {
        ...prev,
        dialogueCompletedIds: nextIds,
        dailyActivity: bumpDailyActivity(prev.dailyActivity, { exercises: 1 }),
      };
    });
    const scenarioTitle = DIALOGUE_SCENARIOS.find((s) => s.id === scenarioId)?.title;
    updateDailyLog((prev) => {
      if (prev.dialogues.some((d) => d.id === scenarioId)) return prev;
      return {
        ...prev,
        dialogues: [
          { id: scenarioId, label: scenarioTitle, at: new Date().toISOString() },
          ...prev.dialogues,
        ],
      };
    });
  };

  const handleItemSpoken = (itemId: string) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    mutateProgress((prev) => {
      const current = prev.spokenItemIds || [];
      const nextSpoken = current.includes(itemId) ? current : [...current, itemId];
      return {
        ...prev,
        spokenItemIds: nextSpoken,
        dailyActivity: bumpDailyActivity(prev.dailyActivity, { exercises: 1 }),
      };
    });
    let spokenLabel: string | undefined;
    if (itemId.startsWith("spk-v-")) {
      const wId = itemId.slice("spk-v-".length);
      const foundWord = allWords.find((w) => w.id === wId);
      if (foundWord) spokenLabel = `${foundWord.hanzi} (${foundWord.meaning})`;
    } else if (itemId.startsWith("spk-d-")) {
      const rest = itemId.slice("spk-d-".length);
      const foundScenario = DIALOGUE_SCENARIOS.find((s) =>
        rest.startsWith(`${s.id}-`)
      );
      if (foundScenario) spokenLabel = foundScenario.title;
    } else if (itemId.startsWith("spk-")) {
      const pId = itemId.slice("spk-".length);
      const foundPhrase = COMMUNICATION_PHRASES.find((p) => p.id === pId);
      if (foundPhrase) spokenLabel = `${foundPhrase.hanzi} (${foundPhrase.meaning})`;
    }
    updateDailyLog((prev) => {
      if (prev.spokenItems.some((s) => s.id === itemId)) return prev;
      return {
        ...prev,
        spokenItems: [
          { id: itemId, label: spokenLabel, at: new Date().toISOString() },
          ...prev.spokenItems,
        ],
      };
    });
  };

  const handleTrackListened = (trackId: string) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    mutateProgress((prev) => {
      const current = prev.listenedTrackIds || [];
      const nextListened = current.includes(trackId)
        ? current
        : [...current, trackId];
      return {
        ...prev,
        listenedTrackIds: nextListened,
        dailyActivity: bumpDailyActivity(prev.dailyActivity, { exercises: 1 }),
      };
    });
    const trackTitle = LISTENING_PASSAGES.find((p) => p.id === trackId)?.title;
    updateDailyLog((prev) => {
      if (prev.listenedTracks.some((t) => t.id === trackId)) return prev;
      return {
        ...prev,
        listenedTracks: [
          { id: trackId, label: trackTitle, at: new Date().toISOString() },
          ...prev.listenedTracks,
        ],
      };
    });
  };

  const handleSaveExamAttempt = (attempt: ExamAttemptRecord) => {
    if (attempt.level > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy(attempt.level);
      return;
    }
    mutateProgress((prev) => ({
      ...prev,
      examAttempts: {
        ...(prev.examAttempts || {}),
        [attempt.examId]: attempt,
      },
      dailyActivity: bumpDailyActivity(prev.dailyActivity, { exams: 1 }),
    }));
    updateDailyLog((prev) => ({
      ...prev,
      exams: [
        {
          examId: attempt.examId,
          level: attempt.level,
          score: attempt.bestScore,
          total: attempt.totalQuestions,
          at: new Date().toISOString(),
        },
        ...prev.exams,
      ],
    }));
  };

  const handleCompleteSessionQuiz = useCallback(
    (result: {
      score: number;
      total: number;
      level: HSKLevel;
      quizType?: "today" | "yesterday_review";
    }) => {
      const entry = {
        completedAt: new Date().toISOString(),
        score: result.score,
        total: result.total,
        level: result.level,
      };
      updateDailyLog((prev) =>
        result.quizType === "yesterday_review"
          ? {
              ...prev,
              yesterdayReviewQuizzes: [
                entry,
                ...(prev.yesterdayReviewQuizzes || []),
              ],
            }
          : {
              ...prev,
              sessionQuizzes: [entry, ...prev.sessionQuizzes],
            }
      );
      mutateProgress((prev) => ({
        ...prev,
        drillCorrect: prev.drillCorrect + result.score,
        drillTotal: prev.drillTotal + result.total,
        dailyActivity: bumpDailyActivity(prev.dailyActivity, { exercises: 1 }),
      }));
      showToast(
        result.quizType === "yesterday_review"
          ? `Đã hoàn thành luyện lại bài hôm trước (${result.score}/${result.total} câu đúng).`
          : `Đã hoàn thành bài kiểm tra cuối buổi (${result.score}/${result.total} câu đúng).`
      );
    },
    [updateDailyLog, mutateProgress, showToast]
  );

  const openRecapModal = useCallback((tab: "today" | "previous" = "today") => {
    setAutoOpenedPrevReview(false);
    setRecapInitialTab(tab);
    setRecapModalOpen(true);
  }, []);

  const handlePracticeWritingFromVocab = (word: VocabWord) => {
    if (word.level > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy(word.level);
      return;
    }
    setWritingTargetWord(word);
    setVocabWritingTab("writing");
    setActiveSection("vocabulary");
  };

  const handleAddAiWords = (newWords: VocabWord[]) => {
    if (selectedLevel > getEffectiveMaxUnlockedLevel()) {
      warnLockedStudy();
      return;
    }
    if (!Array.isArray(newWords) || newWords.length === 0) return;
    const safeCustom = Array.isArray(customWords) ? customWords : [];
    const existingHanzi = new Set(
      [...INITIAL_VOCABULARY, ...safeCustom].map((w) => `${w.level}:${w.hanzi}`)
    );
    const uniqueNew = newWords.filter(
      (w) => w && !existingHanzi.has(`${w.level}:${w.hanzi}`)
    );
    if (uniqueNew.length === 0) return;

    setCustomWords((prev) => [...uniqueNew, ...(Array.isArray(prev) ? prev : [])]);
    if (!profileReady) return;
    if (isCloudSync) {
      void saveCustomWords(user.uid, uniqueNew).catch((err) => {
        const normalized = err instanceof Error ? err : new Error(String(err));
        if (isFatalFirestoreSyncError(normalized)) {
          setSyncError(normalized);
        } else {
          console.warn("Transient custom word sync failure:", normalized);
          showToast("Mạng tạm gián đoạn — từ vựng mới vẫn được lưu trên thiết bị.");
        }
      });
    } else if (serverToken) {
      void savePasswordCustomWords(serverToken, uniqueNew, user.uid).catch((err) => {
        console.error("Failed to save custom words:", err);
      });
    }
  };

  const handleResetProgress = () => {
    mutateProgress(() => DEFAULT_PROGRESS, { replace: true });
    updateDailyLog(() => createEmptyDailySession());
    setSelectedThemeTier(0);
    setStoredAchievementThemeTier(user.uid, 0);
    showToast("Đã đặt lại toàn bộ tiến độ học tập.");
  };

  const handleImportLegacyData = () => {
    const { progress: legacyProg, customWords: legacyWords } = readLegacyLocalData();
    if (legacyProg) {
      mutateProgress((prev) => {
        const mergedMastered = Array.from(
          new Set([...prev.masteredWordIds, ...(legacyProg.masteredWordIds || [])])
        );
        const mergedWritten = Array.from(
          new Set([...prev.writtenChars, ...(legacyProg.writtenChars || [])])
        );
        const mergedDialogues = Array.from(
          new Set([
            ...prev.dialogueCompletedIds,
            ...(legacyProg.dialogueCompletedIds || []),
          ])
        );
        const mergedSpoken = Array.from(
          new Set([...(prev.spokenItemIds || []), ...(legacyProg.spokenItemIds || [])])
        );
        const mergedListened = Array.from(
          new Set([
            ...(prev.listenedTrackIds || []),
            ...(legacyProg.listenedTrackIds || []),
          ])
        );
        const mergedStats = {
          ...(legacyProg.drillWordStats || {}),
          ...(prev.drillWordStats || {}),
        };
        const mergedExams = {
          ...(legacyProg.examAttempts || {}),
          ...(prev.examAttempts || {}),
        };
        return {
          masteredWordIds: mergedMastered,
          writtenChars: mergedWritten,
          drillCorrect: prev.drillCorrect + (legacyProg.drillCorrect || 0),
          drillTotal: prev.drillTotal + (legacyProg.drillTotal || 0),
          drillWordStats: mergedStats,
          dialogueCompletedIds: mergedDialogues,
          spokenItemIds: mergedSpoken,
          listenedTrackIds: mergedListened,
          examAttempts: mergedExams,
          studySeconds: (prev.studySeconds || 0) + (legacyProg.studySeconds || 0),
          dailyActivity: {
            ...(legacyProg.dailyActivity || {}),
            ...(prev.dailyActivity || {}),
          },
        };
      });
    }

    if (legacyWords.length > 0) {
      handleAddAiWords(legacyWords);
    }

    clearLegacyLocalData();
    setLegacyAvailable(false);
    showToast("Đã nhập dữ liệu học trước đây vào hồ sơ tài khoản.");
  };

  const todayActionsCount = useMemo(
    () => getDailySessionTotalActions(dailySession),
    [dailySession]
  );

  const yesterdayActionsCount = useMemo(() => {
    const yesterdayLog = loadDailySession(user.uid, getPreviousDateKey(1));
    return getDailySessionTotalActions(yesterdayLog);
  }, [user.uid, dailySession]);

  const vipExpiryInfo = useMemo(() => {
    if (isOwnerAdmin || !vipStatus) {
      return {
        headerLabel: undefined as string | undefined,
        urgent: false,
        bannerKind: null as "expired" | "soon" | "trial" | null,
        bannerMessage: "",
        ctaLabel: "Gia hạn ngay",
      };
    }

    const tier = vipStatus.vipTier;
    if (tier === "vip_lifetime") {
      return {
        headerLabel: "Vĩnh viễn",
        urgent: false,
        bannerKind: null,
        bannerMessage: "",
        ctaLabel: "",
      };
    }

    if (tier && tier !== "free") {
      const shortTier = VIP_TIER_LABELS[tier];
      const daysLeft = getRemainingDaysCount(vipStatus.vipExpiresAt);
      const dateText = formatExpiryDateVi(vipStatus.vipExpiresAt);
      if (daysLeft === null) {
        return {
          headerLabel: shortTier,
          urgent: false,
          bannerKind: null,
          bannerMessage: "",
          ctaLabel: "Xem gói",
        };
      }
      if (daysLeft <= 0) {
        return {
          headerLabel: `${shortTier} · hết hạn`,
          urgent: true,
          bannerKind: "expired" as const,
          bannerMessage: `Gói ${shortTier} của bạn đã hết hạn ngày ${dateText}. Hãy gia hạn để tiếp tục học không gián đoạn.`,
          ctaLabel: "Gia hạn ngay",
        };
      }
      if (daysLeft <= 7) {
        return {
          headerLabel: `${shortTier} · còn ${daysLeft}n`,
          urgent: true,
          bannerKind: "soon" as const,
          bannerMessage: `Gói ${shortTier} của bạn chỉ còn ${daysLeft} ngày (hết hạn ngày ${dateText}). Gia hạn sớm để không bị gián đoạn lộ trình học.`,
          ctaLabel: "Gia hạn ngay",
        };
      }
      return {
        headerLabel: `${shortTier} · còn ${daysLeft}n`,
        urgent: false,
        bannerKind: null,
        bannerMessage: "",
        ctaLabel: "Gia hạn",
      };
    }

    if (vipStatus.trialActive) {
      const trialDays = getRemainingDaysCount(vipStatus.trialExpiresAt);
      const trialDate = formatExpiryDateVi(vipStatus.trialExpiresAt);
      const daysSuffix = trialDays !== null && trialDays > 0 ? ` · còn ${trialDays}n` : "";
      return {
        headerLabel: `Dùng thử${daysSuffix}`,
        urgent: trialDays !== null && trialDays <= 1,
        bannerKind: "trial" as const,
        bannerMessage:
          trialDays !== null && trialDays > 0
            ? `Bạn đang dùng thử miễn phí · còn ${trialDays} ngày${trialDate ? ` (hết hạn ${trialDate})` : ""}. Nâng cấp VIP để mở khóa toàn bộ bài học.`
            : "Bạn đang dùng thử miễn phí. Nâng cấp VIP để mở khóa toàn bộ bài học.",
        ctaLabel: "Nâng cấp VIP",
      };
    }

    return {
      headerLabel: undefined,
      urgent: false,
      bannerKind: null,
      bannerMessage: "",
      ctaLabel: "Nâng cấp VIP",
    };
  }, [isOwnerAdmin, vipStatus]);

  return (
    <MilestoneThemeProvider value={workspaceTheme}>
      <div
        className={`min-h-screen flex flex-col text-stone-900 dark:text-stone-100 transition-colors duration-300 ${workspaceTheme.pageBgClass}`}
      >
      <Header
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        user={{
          displayName: user.displayName,
          email: user.email || user.phone || "",
          photoURL: user.photoURL,
        }}
        userLevel={levelSummary.level}
        totalXp={levelSummary.totalXp}
        onSearchJump={handleSearchJump}
        onOpenDailyRecap={() => openRecapModal("today")}
        onOpenPreviousDayReview={() => openRecapModal("previous")}
        todayActionsCount={todayActionsCount}
        authBusy={authBusy}
        isOwnerAdmin={isOwnerAdmin}
        vipTierLabel={vipExpiryInfo.headerLabel}
        vipUrgent={vipExpiryInfo.urgent}
        balanceVnd={vipStatus?.balanceVnd}
        onOpenVipModal={() => openVipUpgrade("vip1")}
        supportUnreadCount={supportUnreadCount}
        isSupportChatOpen={supportChatOpen}
        supportAdminOnline={supportAdminOnline}
        onToggleSupportChat={() => setSupportChatOpen((v) => !v)}
        onSwitchAccount={() => void handleSwitchAccountWithPresence()}
        onSignOut={() => void handleSignOutWithPresence()}
        activeTheme={workspaceTheme}
      />

      {activeSection !== "profile" &&
        activeSection !== "admin" &&
        activeSection !== "home" &&
        activeSection !== "practice" &&
        activeSection !== "roadmap" && (
        <LevelSelectorBar
          selectedLevel={selectedLevel}
          onSelectLevel={handleSelectLevel}
          maxUnlockedLevel={maxUnlockedLevel}
          totalXp={levelSummary.totalXp}
          examAttempts={progress.examAttempts || {}}
          onOpenLevelUpExam={handleOpenLevelUpExam}
          activeTheme={workspaceTheme}
        />
      )}

      {toastNotice && (
        <div className="max-w-[1280px] w-full mx-auto px-3 sm:px-6 pt-2.5">
          <div className="bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-full px-4 py-2.5 text-xs font-medium shadow-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastNotice}</span>
          </div>
        </div>
      )}

      <div className="flex-1 max-w-[1280px] w-full mx-auto px-3 sm:px-6 py-3.5 sm:py-6">
        <main className="w-full min-w-0 space-y-3.5 sm:space-y-6">
          {!vipExpiryBannerDismissed &&
            vipExpiryInfo.bannerKind &&
            activeSection !== "admin" && (
              <section
                className={`rounded-2xl border px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs ${
                  vipExpiryInfo.bannerKind === "expired"
                    ? "border-rose-300 dark:border-rose-800/80 bg-rose-50/95 dark:bg-rose-950/40"
                    : vipExpiryInfo.bannerKind === "soon"
                      ? "border-amber-300 dark:border-amber-800/80 bg-amber-50/95 dark:bg-amber-950/40"
                      : "border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-stone-900/80"
                }`}
              >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      vipExpiryInfo.bannerKind === "expired"
                        ? "bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300"
                        : vipExpiryInfo.bannerKind === "soon"
                          ? "bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300"
                          : "bg-stone-100 dark:bg-stone-800 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-medium text-stone-800 dark:text-stone-100 leading-relaxed">
                    {vipExpiryInfo.bannerMessage}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      openVipUpgrade(
                        vipStatus?.vipTier === "vip1" ||
                          vipStatus?.vipTier === "vip2" ||
                          vipStatus?.vipTier === "vip3"
                          ? vipStatus.vipTier
                          : "vip1"
                      )
                    }
                    className={`min-h-[32px] px-3.5 py-1 rounded-full text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      vipExpiryInfo.bannerKind === "expired"
                        ? "bg-rose-600 hover:bg-rose-700"
                        : "bg-amber-600 hover:bg-amber-700"
                    }`}
                  >
                    {vipExpiryInfo.ctaLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVipExpiryBannerDismissed(true)}
                    aria-label="Đóng thông báo thời hạn VIP"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </section>
            )}

          {profileReady &&
            user.provider === "google" &&
            !user.hasLinkedPassword &&
            activeSection !== "profile" &&
            !googlePwBannerDismissed && (
              <section className="rounded-2xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-3 space-y-2.5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 text-xs">
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        Thêm mật khẩu dự phòng cho {user.email || "tài khoản Google"}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        Đặt mật khẩu để lúc không bấm được nút Google vẫn đăng nhập bằng Email + Mật khẩu được (dùng chung 1 dữ liệu).
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setGooglePwBannerOpen((v) => !v);
                        setGooglePwError(null);
                      }}
                      className="min-h-[34px] px-3.5 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {googlePwBannerOpen ? "Thu gọn" : "Thêm mật khẩu ngay"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection("profile")}
                      className="min-h-[34px] px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 text-xs font-semibold hover:bg-amber-100/70 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                    >
                      Đi tới Hồ sơ
                    </button>
                    <button
                      type="button"
                      onClick={() => setGooglePwBannerDismissed(true)}
                      className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 px-1.5 cursor-pointer"
                    >
                      Để sau
                    </button>
                  </div>
                </div>

                {googlePwBannerOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setGooglePwError(null);
                      if (googlePwInput.length < 6) {
                        setGooglePwError("Mật khẩu cần tối thiểu 6 ký tự.");
                        return;
                      }
                      if (googlePwInput !== googlePwConfirm) {
                        setGooglePwError("Mật khẩu xác nhận không khớp.");
                        return;
                      }
                      setGooglePwSaving(true);
                      try {
                        const res = await linkPasswordToGoogleAccount({
                          newPassword: googlePwInput,
                          snapshot: {
                            preferredLevel: selectedLevel,
                            progress: progressRef.current,
                            customWords,
                          },
                        });
                        if (!res.ok) {
                          setGooglePwError(res.error);
                          return;
                        }
                        setGooglePwInput("");
                        setGooglePwConfirm("");
                        setGooglePwBannerOpen(false);
                        showToast(
                          "Đã thêm mật khẩu thành công! Bạn có thể đăng nhập bằng Google hoặc Email + Mật khẩu."
                        );
                      } finally {
                        setGooglePwSaving(false);
                      }
                    }}
                    className="pt-2 border-t border-amber-200/70 dark:border-amber-800/50 space-y-2"
                  >
                    {googlePwError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2 flex items-center gap-2 text-xs text-red-900 dark:text-red-100"
                      >
                        <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                        <span>{googlePwError}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-5 relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={googlePwShow ? "text" : "password"}
                          autoComplete="new-password"
                          value={googlePwInput}
                          onChange={(e) => setGooglePwInput(e.target.value)}
                          placeholder="Mật khẩu mới (6–128 ký tự)"
                          maxLength={128}
                          className="w-full min-h-[36px] pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-amber-800/70 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => setGooglePwShow((v) => !v)}
                          aria-label={googlePwShow ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {googlePwShow ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type={googlePwShow ? "text" : "password"}
                          autoComplete="new-password"
                          value={googlePwConfirm}
                          onChange={(e) => setGooglePwConfirm(e.target.value)}
                          placeholder="Nhập lại mật khẩu"
                          maxLength={128}
                          className="w-full min-h-[36px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-amber-800/70 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={googlePwSaving}
                          className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {googlePwSaving ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Đang lưu...</span>
                            </>
                          ) : (
                            <span>Lưu mật khẩu</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </section>
            )}
          {activeSection === "admin" && isOwnerAdmin ? (
            <AdminModule firebaseUser={firebaseUser} />
          ) : activeSection === "profile" ? (
            <ProfileModule
              user={user}
              selectedLevel={selectedLevel}
              progress={progress}
              words={allWords}
              customWords={customWords}
              authBusy={authBusy}
              hasLegacyData={legacyAvailable}
              onImportLegacyData={handleImportLegacyData}
              onSelectLevel={handleSelectLevel}
              onNavigateSection={setActiveSection}
              onOpenLevelUpExam={handleOpenLevelUpExam}
              onResetProgress={handleResetProgress}
              onSwitchAccount={() => void handleSwitchAccountWithPresence()}
              onSignOut={() => void handleSignOutWithPresence()}
              onUpdateProfile={updateProfile}
              onChangePassword={changePassword}
              onUpdateRecoveryCode={updateRecoveryCode}
              onVerifyRecoveryCode={verifyRecoveryCode}
              onLinkGooglePassword={(params) =>
                linkPasswordToGoogleAccount({
                  ...params,
                  snapshot: {
                    preferredLevel: selectedLevel,
                    progress: progressRef.current,
                    customWords,
                  },
                })
              }
              onBuildBackupBundle={() =>
                buildPortableBackupBundle(
                  progressRef.current,
                  customWords,
                  selectedLevel
                )
              }
              communityData={communityData}
              communityLoading={communityLoading}
              onRefreshCommunity={syncAndRefreshCommunity}
              onConnectFriend={handleConnectFriend}
              onDisconnectFriend={handleDisconnectFriend}
              onSaveCustomShareUrl={handleSaveCustomShareUrl}
              vipStatus={vipStatus}
              isOwnerAdmin={isOwnerAdmin}
              isAdminUnlockAll={isAdminFullAccess}
              maxUnlockedLevelOverride={maxUnlockedLevel}
              onOpenVipModal={() => openVipUpgrade("vip1")}
              onShowToast={showToast}
              dailySession={dailySession}
              yesterdayActionsCount={yesterdayActionsCount}
              onOpenDailyRecap={() => openRecapModal("today")}
              onOpenPreviousDayReview={() => openRecapModal("previous")}
              activeTheme={workspaceTheme}
              isFrameSyncedTheme={isFrameSyncedTheme}
              onSelectThemeTier={handleSelectThemeTier}
              firebaseEmailPasswordEnabled={firebaseEmailPasswordEnabled}
            />
          ) : activeSection === "roadmap" ||
            activeSection === "home" ||
            activeSection === "practice" ? null : (
            <div
              className={`rounded-3xl overflow-hidden flex flex-col sm:flex-row items-stretch justify-between transition-colors ${workspaceTheme.moduleHeroClass}`}
            >
              <div className="p-4 sm:p-6 flex flex-col justify-center gap-1 flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
                  <span className={`font-bold ${workspaceTheme.accentTextClass}`}>
                    HSK {selectedLevel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{levelMeta.stage}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {levelMeta.wordTarget} từ mục tiêu
                  </span>
                </div>
                <h1 className="text-base sm:text-2xl font-bold text-slate-900 dark:text-slate-50 tracking-tight text-balance">
                  {activeSection === "pinyin" && "Bảng Pinyin chuẩn: Thanh mẫu, Vận mẫu & Thanh điệu"}
                  {(activeSection === "vocabulary" || activeSection === "writing") &&
                    `Từ vựng & Luyện viết chữ Hán HSK ${selectedLevel}`}
                  {activeSection === "drills" && `Tự điền chữ Hán, Pinyin & Nghĩa`}
                  {activeSection === "speaking" && `Bài tập Nói HSK ${selectedLevel}`}
                  {activeSection === "listening" && `Bài tập Nghe HSK ${selectedLevel} (≥ 2 phút/bài)`}
                  {activeSection === "dialogue" && `Giao tiếp đối thoại & Chỉnh sửa lỗi AI`}
                  {activeSection === "teachers" && `Lớp học Giáo viên AI HSK ${selectedLevel} (1 Cô · 1 Thầy)`}
                  {activeSection === "lookup" && `Tra chữ Hán, Dịch đoạn văn & Đọc hiểu (HSK 1–9)`}
                  {activeSection === "exam" && `Kiểm tra năng lực HSK ${selectedLevel} (10 Đề · 60 Câu/Đề)`}
                </h1>
                <p className="hidden sm:block text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
                  {activeSection === "pinyin"
                    ? "Học đầy đủ 23 thanh mẫu, 36 vận mẫu, 5 thanh điệu và biến điệu kèm hướng dẫn khẩu hình chi tiết, ví dụ thực tế và luyện đọc trực tiếp bằng Micro."
                    : activeSection === "vocabulary" || activeSection === "writing"
                      ? "Học từ vựng chuẩn HSK kết hợp trực tiếp bảng luyện viết bút thuận chữ Hán ngay trong cùng một không gian. Chuyển đổi linh hoạt hoặc mở song song hai bên."
                      : activeSection === "teachers"
                        ? "Lớp học kèm 1-1 theo cấp HSK 1–9: dạy từ nền tảng (Từ vựng → Luyện viết → Luyện đọc) kèm ví dụ thực tế và luyện phản xạ giao tiếp đúng trình độ."
                        : activeSection === "lookup"
                          ? "Tra nghĩa từng từ kèm nét viết, dịch cả nguyên đoạn văn và luyện đọc đoạn văn cùng 50 câu luyện dịch cho mỗi cấp HSK 1–9."
                          : activeSection === "speaking"
                            ? "Nghe phát âm bản ngữ, bấm Micro đọc theo mẫu câu giao tiếp, hội thoại và từ vựng chuẩn HSK 1–9 có AI chấm điểm và chỉnh thanh điệu."
                            : activeSection === "listening"
                              ? "Luyện nghe bài đọc dài ≥ 2 phút chuẩn HSK 1–9 (độc thoại & đối thoại hai giọng), làm trắc nghiệm 5 câu và chép chính tả từng câu."
                              : activeSection === "exam"
                                ? "Làm trọn bộ 10 đề kiểm tra chuẩn cho mỗi cấp độ HSK 1–9, gồm đủ 6 kỹ năng: Từ vựng, Dịch nghĩa, Nhìn nghĩa viết chữ Hán, Giao tiếp, Đọc và Nghe câu thoại chọn câu đúng."
                                : levelMeta.description}
                </p>
              </div>
              <div className="hidden sm:block relative sm:w-64 md:w-72 shrink-0 bg-slate-100 dark:bg-slate-800 overflow-hidden sm:border-l border-slate-200 dark:border-slate-800">
                <ResilientImage
                  src={
                    activeSection === "speaking" ||
                    activeSection === "listening" ||
                    activeSection === "dialogue"
                      ? conversationArtImg
                      : activeSection === "exam"
                        ? heroBannerImg
                        : foundationArtImg
                  }
                  alt={`Minh họa học phần HSK ${selectedLevel}`}
                  className="w-full h-full object-cover"
                  fallbackTitle={`HSK ${selectedLevel} · ${levelMeta.stage}`}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent"
                />
                <span className="absolute bottom-2.5 right-3 text-[11px] font-medium text-white/95 tracking-wide">
                  HSK {selectedLevel} · {levelMeta.stage}
                </span>
              </div>
            </div>
          )}

          {activeSection === "home" && (
            <HomeDashboardModule
              displayName={user.displayName || user.email || "bạn"}
              selectedLevel={selectedLevel}
              maxUnlockedLevel={maxUnlockedLevel}
              progress={progress}
              totalXp={levelSummary.totalXp}
              userLevel={levelSummary.level}
              studyMinutes={levelSummary.studyMinutes}
              isOwnerAdmin={isOwnerAdmin}
              vipStatus={vipStatus}
              vipTierLabel={vipExpiryInfo.headerLabel}
              communityData={communityData}
              onSelectLevel={handleSelectLevel}
              onNavigateSection={(section, levelOverride) => {
                if (levelOverride && levelOverride <= maxUnlockedLevel) {
                  handleSelectLevel(levelOverride);
                }
                if (section === "writing") {
                  setVocabWritingTab("writing");
                }
                setActiveSection(section);
              }}
              onOpenRoadmapTrack={(track, levelOverride) => {
                if (levelOverride) {
                  handleSelectLevel(levelOverride);
                }
                setRoadmapInitialTrack(track);
                setActiveSection("roadmap");
              }}
              onOpenVipModal={() => openVipUpgrade("vip1")}
            />
          )}

          {activeSection === "practice" && (
            <PracticeHubModule
              selectedLevel={selectedLevel}
              progress={progress}
              onNavigateSection={(section, levelOverride) => {
                if (levelOverride && levelOverride <= maxUnlockedLevel) {
                  handleSelectLevel(levelOverride);
                }
                if (section === "writing") {
                  setVocabWritingTab("writing");
                }
                setActiveSection(section);
              }}
            />
          )}

          {activeSection === "roadmap" && (
            <HskRoadmapModule
              userUid={user.uid}
              selectedLevel={selectedLevel}
              maxUnlockedLevel={maxUnlockedLevel}
              progress={progress}
              totalXp={levelSummary.totalXp}
              userLevel={levelSummary.level}
              isOwnerAdmin={isOwnerAdmin}
              vipStatus={vipStatus}
              initialTrack={roadmapInitialTrack}
              onClearInitialTrack={() => setRoadmapInitialTrack(null)}
              onSelectLevel={handleSelectLevel}
              onNavigateSection={(section, levelOverride) => {
                if (levelOverride && levelOverride <= maxUnlockedLevel) {
                  handleSelectLevel(levelOverride);
                }
                if (section === "writing") {
                  setVocabWritingTab("writing");
                }
                setActiveSection(section);
              }}
              onOpenLevelUpExam={(lvl) => handleOpenLevelUpExam(lvl)}
              onToggleMasteredWord={handleToggleMastered}
              onOpenVipModal={() => openVipUpgrade("vip1")}
            />
          )}

          {activeSection === "pinyin" && <PinyinModule />}

          {(activeSection === "vocabulary" || activeSection === "writing") && (() => {
            const vwVipCheck = isSectionUnlockedForVip(
              activeSection,
              selectedLevel,
              vipStatus?.vipTier,
              vipStatus?.vipExpiresAt,
              isOwnerAdmin,
              vipStatus?.trialExpiresAt
            );
            if (!vwVipCheck.unlocked && vwVipCheck.requiredPlan) {
              const reqPlan = vwVipCheck.requiredPlan;
              return (
                <div className="rounded-3xl bg-stone-950 text-stone-50 border border-stone-800 p-6 sm:p-10 text-center space-y-5 shadow-xl">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 mx-auto flex items-center justify-center">
                    <Crown className="w-6 h-6" />
                  </div>
                  <div className="space-y-2 max-w-xl mx-auto">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                      Nội dung dành cho thành viên {reqPlan.shortLabel}
                    </p>
                    <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                      {vwVipCheck.reasonVi || `Tính năng này yêu cầu ${reqPlan.name}`}
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                      {reqPlan.tagline}. Giá từ{" "}
                      <strong className="text-amber-300 font-mono-tabular">
                        {formatVnd(reqPlan.priceVnd)} / {reqPlan.baseDurationLabel}
                      </strong>
                      .
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openVipUpgrade(reqPlan.id)}
                    className="inline-flex items-center gap-2 px-6 min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-sm font-bold cursor-pointer transition-colors"
                  >
                    <Crown className="w-4 h-4" />
                    <span>
                      Mở khóa {reqPlan.name} ({formatVnd(reqPlan.priceVnd)} / {reqPlan.baseDurationLabel})
                    </span>
                  </button>
                </div>
              );
            }
            const levelWordsForTrial = allWords.filter((w) => w.level === selectedLevel);
            const trialCapCount = Math.max(5, Math.min(15, Math.ceil(levelWordsForTrial.length * 0.1)));
            const scopedWords = vwVipCheck.isTrialAccess
              ? allWords.filter((w) => w.level !== selectedLevel).concat(levelWordsForTrial.slice(0, trialCapCount))
              : allWords;
            return (
              <div className="space-y-4">
                {vwVipCheck.isTrialAccess && (
                  <div className="rounded-2xl bg-stone-950 text-stone-100 border border-stone-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      <strong className="text-amber-300">Dùng thử 3 ngày</strong> · Đang mở ~10% kho từ vựng &amp; luyện viết HSK {selectedLevel} ({Math.min(trialCapCount, levelWordsForTrial.length)}/{levelWordsForTrial.length} từ mẫu)
                    </span>
                    <button
                      type="button"
                      onClick={() => openVipUpgrade("vip1")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold cursor-pointer shrink-0 transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Mở khóa toàn bộ</span>
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 p-2 sm:p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Chế độ Từ vựng và Luyện viết">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vocabWritingTab === "vocab"}
                      onClick={() => {
                        setVocabWritingTab("vocab");
                        if (activeSection === "writing") setActiveSection("vocabulary");
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        vocabWritingTab === "vocab"
                          ? "bg-rose-700 text-white shadow-xs"
                          : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700"
                      }`}
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>Từ vựng</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={vocabWritingTab === "writing"}
                      onClick={() => setVocabWritingTab("writing")}
                      className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        vocabWritingTab === "writing"
                          ? "bg-[#3B8B6E] text-white shadow-xs"
                          : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700"
                      }`}
                    >
                      <PenTool className="w-4 h-4 shrink-0" />
                      <span>Luyện viết chữ Hán</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={vocabWritingTab === "split"}
                      onClick={() => setVocabWritingTab("split")}
                      className={`hidden xl:inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        vocabWritingTab === "split"
                          ? "bg-stone-900 dark:bg-amber-600 text-white shadow-xs"
                          : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700"
                      }`}
                    >
                      <Columns2 className="w-4 h-4 shrink-0" />
                      <span>Học song song</span>
                    </button>
                  </div>

                  {writingTargetWord && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 px-2">
                      Đang chọn viết:{" "}
                      <span className="font-hanzi font-bold text-stone-900 dark:text-stone-100">
                        {writingTargetWord.hanzi}
                      </span>
                    </p>
                  )}
                </div>

                {vocabWritingTab === "split" ? (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                    <div className="min-w-0">
                      <VocabularyModule
                        selectedLevel={selectedLevel}
                        isLevelLocked={isViewingLockedLevel}
                        maxUnlockedLevel={maxUnlockedLevel}
                        onOpenLevelUpExam={handleOpenLevelUpExam}
                        words={scopedWords}
                        masteredIds={progress.masteredWordIds}
                        drillCorrect={progress.drillCorrect}
                        drillTotal={progress.drillTotal}
                        drillWordStats={progress.drillWordStats || {}}
                        onToggleMastered={handleToggleMastered}
                        onPracticeWriting={(word) => {
                          setWritingTargetWord(word);
                        }}
                        onAddWords={handleAddAiWords}
                      />
                    </div>
                    <div className="min-w-0">
                      <WritingPracticeModule
                        selectedLevel={selectedLevel}
                        isLevelLocked={isViewingLockedLevel}
                        maxUnlockedLevel={maxUnlockedLevel}
                        onOpenLevelUpExam={handleOpenLevelUpExam}
                        words={scopedWords}
                        initialWord={writingTargetWord}
                        writtenChars={progress.writtenChars}
                        onCharWritten={handleCharWritten}
                      />
                    </div>
                  </div>
                ) : vocabWritingTab === "writing" ? (
                  <WritingPracticeModule
                    selectedLevel={selectedLevel}
                    isLevelLocked={isViewingLockedLevel}
                    maxUnlockedLevel={maxUnlockedLevel}
                    onOpenLevelUpExam={handleOpenLevelUpExam}
                    words={scopedWords}
                    initialWord={writingTargetWord}
                    writtenChars={progress.writtenChars}
                    onCharWritten={handleCharWritten}
                  />
                ) : (
                  <VocabularyModule
                    selectedLevel={selectedLevel}
                    isLevelLocked={isViewingLockedLevel}
                    maxUnlockedLevel={maxUnlockedLevel}
                    onOpenLevelUpExam={handleOpenLevelUpExam}
                    words={scopedWords}
                    masteredIds={progress.masteredWordIds}
                    drillCorrect={progress.drillCorrect}
                    drillTotal={progress.drillTotal}
                    drillWordStats={progress.drillWordStats || {}}
                    onToggleMastered={handleToggleMastered}
                    onPracticeWriting={handlePracticeWritingFromVocab}
                    onAddWords={handleAddAiWords}
                  />
                )}
              </div>
            );
          })()}

          {activeSection === "drills" && (() => {
            const drVipCheck = isSectionUnlockedForVip(
              "drills",
              selectedLevel,
              vipStatus?.vipTier,
              vipStatus?.vipExpiresAt,
              isOwnerAdmin,
              vipStatus?.trialExpiresAt
            );
            if (!drVipCheck.unlocked && drVipCheck.requiredPlan) {
              const reqPlan = drVipCheck.requiredPlan;
              return (
                <div className="rounded-3xl bg-stone-950 text-stone-50 border border-stone-800 p-6 sm:p-10 text-center space-y-5 shadow-xl">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 mx-auto flex items-center justify-center">
                    <Crown className="w-6 h-6" />
                  </div>
                  <div className="space-y-2 max-w-xl mx-auto">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                      Nội dung dành cho thành viên {reqPlan.shortLabel}
                    </p>
                    <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                      {drVipCheck.reasonVi || `Tính năng này yêu cầu ${reqPlan.name}`}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => openVipUpgrade(reqPlan.id)}
                    className="inline-flex items-center gap-2 px-6 min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-sm font-bold cursor-pointer transition-colors"
                  >
                    <Crown className="w-4 h-4" />
                    <span>
                      Mở khóa {reqPlan.name} ({formatVnd(reqPlan.priceVnd)} / {reqPlan.baseDurationLabel})
                    </span>
                  </button>
                </div>
              );
            }
            const levelWordsForTrial = allWords.filter((w) => w.level === selectedLevel);
            const trialCapCount = Math.max(5, Math.min(15, Math.ceil(levelWordsForTrial.length * 0.1)));
            const scopedWords = drVipCheck.isTrialAccess
              ? allWords.filter((w) => w.level !== selectedLevel).concat(levelWordsForTrial.slice(0, trialCapCount))
              : allWords;
            return (
              <div className="space-y-3">
                {drVipCheck.isTrialAccess && (
                  <div className="rounded-2xl bg-stone-950 text-stone-100 border border-stone-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      <strong className="text-amber-300">Dùng thử 3 ngày</strong> · Bài tập tự điền giới hạn ~10% HSK {selectedLevel} ({Math.min(trialCapCount, levelWordsForTrial.length)} từ mẫu)
                    </span>
                    <button
                      type="button"
                      onClick={() => openVipUpgrade("vip1")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold cursor-pointer shrink-0 transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Mở khóa toàn bộ</span>
                    </button>
                  </div>
                )}
                <FillDrillModule
                  selectedLevel={selectedLevel}
                  isLevelLocked={isViewingLockedLevel}
                  maxUnlockedLevel={maxUnlockedLevel}
                  onOpenLevelUpExam={handleOpenLevelUpExam}
                  words={scopedWords}
                  onRecordResult={handleRecordDrillResult}
                />
              </div>
            );
          })()}

          {(() => {
            const vipCheck = isSectionUnlockedForVip(
              activeSection,
              selectedLevel,
              vipStatus?.vipTier,
              vipStatus?.vipExpiresAt,
              isOwnerAdmin,
              vipStatus?.trialExpiresAt
            );

            if (!vipCheck.unlocked && vipCheck.requiredPlan) {
              const requiredPlan = vipCheck.requiredPlan;
              return (
                <div className="rounded-3xl bg-stone-950 text-stone-50 border border-stone-800 p-6 sm:p-10 text-center space-y-5 shadow-xl">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 mx-auto flex items-center justify-center">
                    <Crown className="w-6 h-6" />
                  </div>
                  <div className="space-y-2 max-w-xl mx-auto">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                      Nội dung dành cho thành viên {requiredPlan.shortLabel}
                    </p>
                    <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                      {vipCheck.reasonVi || `Tính năng này yêu cầu ${requiredPlan.name}`}
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                      {requiredPlan.tagline}. Giá từ{" "}
                      <strong className="text-amber-300 font-mono-tabular">
                        {formatVnd(requiredPlan.priceVnd)} / {requiredPlan.baseDurationLabel}
                      </strong>{" "}
                      — nạp nhiều tháng giảm giá tăng dần tới 25%.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto text-left pt-1">
                    {requiredPlan.features.slice(0, 4).map((feat) => (
                      <div
                        key={feat}
                        className="rounded-xl bg-stone-900 border border-stone-800 px-3 py-2 text-[11.5px] text-stone-200 flex items-start gap-2"
                      >
                        <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openVipUpgrade(requiredPlan.id)}
                      className="inline-flex items-center gap-2 px-6 min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-sm font-bold cursor-pointer transition-colors"
                    >
                      <Crown className="w-4 h-4" />
                      <span>
                        Mở khóa {requiredPlan.name} ({formatVnd(requiredPlan.priceVnd)} / {requiredPlan.baseDurationLabel})
                      </span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <>
                {vipCheck.isTrialAccess && (
                  <div className="mb-3 rounded-2xl bg-stone-950 text-stone-100 border border-stone-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      <strong className="text-amber-300">Dùng thử 3 ngày</strong> · Mở ~{vipCheck.trialPercentCap || 10}% mục cơ bản HSK 1–2 ({vipCheck.trialLessonsLimit || 3} bài mẫu/mục)
                    </span>
                    <button
                      type="button"
                      onClick={() => openVipUpgrade("vip2")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold cursor-pointer shrink-0 transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Nâng cấp VIP</span>
                    </button>
                  </div>
                )}
                {activeSection === "speaking" || activeSection === "listening" ? (
                  <HskPracticeHub
                    mode={activeSection}
                    selectedLevel={selectedLevel}
                    onSelectLevel={handleSelectLevel}
                    maxUnlockedLevel={maxUnlockedLevel}
                    onOpenLevelUpExam={handleOpenLevelUpExam}
                    words={allWords}
                    spokenItemIds={progress.spokenItemIds || []}
                    onItemSpoken={handleItemSpoken}
                    listenedTrackIds={progress.listenedTrackIds || []}
                    onTrackListened={handleTrackListened}
                  />
                ) : null}

                {activeSection === "dialogue" && (
                  <DialogueModule
                    selectedLevel={selectedLevel}
                    maxUnlockedLevel={maxUnlockedLevel}
                    onOpenLevelUpExam={handleOpenLevelUpExam}
                    completedScenarioIds={progress.dialogueCompletedIds}
                    onScenarioComplete={handleScenarioComplete}
                  />
                )}

                {activeSection === "teachers" && (
                  <TeachersModule
                    selectedLevel={selectedLevel}
                    user={{ uid: user.uid, displayName: user.displayName }}
                    progress={progress}
                    words={allWords}
                    isCloudSync={isCloudSync}
                    onShowToast={showToast}
                    onSelectLevel={handleSelectLevel}
                    getAuthToken={getAnyAuthToken}
                    onTrialTurnConsumed={() => {
                      void refreshVipStatus();
                    }}
                  />
                )}

                {activeSection === "lookup" && (
                  <HanziLookupModule
                    selectedLevel={selectedLevel}
                    isLevelLocked={isViewingLockedLevel}
                    maxUnlockedLevel={maxUnlockedLevel}
                    onOpenLevelUpExam={handleOpenLevelUpExam}
                    words={allWords}
                    writtenChars={progress.writtenChars}
                    onCharWritten={handleCharWritten}
                  />
                )}

                {activeSection === "exam" && (
                  <ExamModule
                    selectedLevel={selectedLevel}
                    isLevelLocked={isViewingLockedLevel}
                    maxUnlockedLevel={maxUnlockedLevel}
                    totalXp={levelSummary.totalXp}
                    onOpenLevelUpExam={handleOpenLevelUpExam}
                    words={allWords}
                    examAttempts={progress.examAttempts || {}}
                    onSaveExamAttempt={handleSaveExamAttempt}
                    onAdvanceToLevel={handleAdvanceToLevel}
                    openLevelUpRequest={levelUpRequest}
                  />
                )}
              </>
            );
          })()}
        </main>
      </div>

      <DailySessionRecapModal
        open={recapModalOpen}
        onClose={() => {
          setAutoOpenedPrevReview(false);
          setRecapModalOpen(false);
        }}
        userId={user.uid}
        session={dailySession}
        progress={progress}
        todayActivity={progress.dailyActivity?.[getLocalDateKey(new Date())]}
        allWords={allWords}
        selectedLevel={selectedLevel}
        initialTab={recapInitialTab}
        autoOpenedPreviousReview={autoOpenedPrevReview}
        onNavigateSection={setActiveSection}
        onCompleteSessionQuiz={handleCompleteSessionQuiz}
      />

      <VipUpgradeModal
        open={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        isOwnerAdmin={isOwnerAdmin}
        vipStatus={vipStatus}
        getAuthToken={getAnyAuthToken}
        onRefreshStatus={refreshVipStatus}
        defaultPlanId={vipDefaultPlanId}
      />

      <SupportChatWidget
        open={supportChatOpen}
        onClose={() => setSupportChatOpen(false)}
        onToggle={() => setSupportChatOpen((v) => !v)}
        isOwnerAdmin={isOwnerAdmin}
        getAuthToken={getAnyAuthToken}
        userName={user.displayName || "Học viên"}
        onUnreadChange={setSupportUnreadCount}
        onAdminOnlineChange={setSupportAdminOnline}
        onTopUpUpdated={() => {
          void refreshVipStatus();
        }}
      />

      <WelcomeModal
        open={welcomeModalOpen}
        userName={user.displayName}
        onStart={() => {
          setActiveSection("home");
          handleDismissWelcome();
        }}
        onClose={handleDismissWelcome}
        onNavigateSection={(section) => {
          if (section === "writing") {
            setVocabWritingTab("writing");
          }
          setActiveSection(section);
        }}
      />

      <div className="bottom-toolbar-footer-pad" aria-hidden="true" />
      </div>
    </MilestoneThemeProvider>
  );
}

function readPasswordResetCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "resetPassword") {
      const code = params.get("oobCode")?.trim();
      return code || null;
    }
  } catch {
    // ignore URL parse error
  }
  return null;
}

function clearPasswordResetParamsFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    ["mode", "oobCode", "apiKey", "continueUrl", "lang"].forEach((key) =>
      url.searchParams.delete(key)
    );
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  } catch {
    // ignore history errors
  }
}

export default function App() {
  useAppTheme();
  const {
    user,
    serverToken,
    initialPasswordSnapshot,
    authReady,
    profileReady,
    preferredLevel,
  } = useAuth();
  const [pendingResetOobCode, setPendingResetOobCode] = useState<string | null>(() =>
    readPasswordResetCodeFromUrl()
  );

  useEffect(() => {
    extractInviteCodeFromUrl();
    void loadPublicShareBaseUrl();
  }, []);

  const handleClearResetOobCode = useCallback(() => {
    clearPasswordResetParamsFromUrl();
    setPendingResetOobCode(null);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#11161C] flex flex-col items-center justify-center gap-3 p-4 text-slate-700 dark:text-slate-300">
        <Loader2 className="w-6 h-6 animate-spin text-[#3B8B6E] dark:text-emerald-400" />
        <p className="text-sm font-medium">Đang tải phiên học tập...</p>
      </div>
    );
  }

  if (!user || pendingResetOobCode) {
    return (
      <AuthScreen
        initialResetOobCode={pendingResetOobCode}
        onClearResetOobCode={handleClearResetOobCode}
      />
    );
  }

  return (
    <AuthenticatedWorkspace
      key={user.uid}
      user={user}
      serverToken={serverToken}
      initialPasswordSnapshot={initialPasswordSnapshot}
      profileReady={profileReady}
      initialPreferredLevel={preferredLevel}
    />
  );
}
