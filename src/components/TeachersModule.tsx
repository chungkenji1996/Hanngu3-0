import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FolderOpen,
  History,
  Lightbulb,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  PanelRight,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  applyStatDeltas,
  createInitialTeacherState,
  getAdaptiveTeacherWithPersona,
  getTeachersForLevel,
  HSK_TEACHERS,
  PRIMARY_TEACHER_ID,
  TEACHER_BY_ID,
  TEACHER_STAT_LABELS,
} from "../data/hskTeachers";
import { useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import {
  archiveMessagesAndRolloverState,
  buildPrivateTeacherMemoryBrief,
  buildSessionArchiveRecord,
  DEFAULT_LEARNER_PROFILE,
  deleteFirestoreTeacherSession,
  evolveTeacherCurriculumApi,
  hasPriorDayLessonMessages,
  isVietnameseRequiredForHsk,
  loadFirestoreTeacherSessions,
  loadFirestoreTeacherStates,
  loadLocalTeacherSessions,
  loadLocalTeacherStates,
  saveFirestoreTeacherSession,
  saveFirestoreTeacherState,
  saveLocalTeacherSessions,
  saveLocalTeacherStates,
  sendTeacherChatApi,
} from "../services/teacherSync";
import type {
  HSKLevel,
  LearningProgress,
  TeacherChatMessage,
  TeacherCurriculumLesson,
  TeacherLearnerProfile,
  TeacherLessonStage,
  TeacherPersonaId,
  TeacherPersonalityStats,
  TeacherProfile,
  TeacherRunMode,
  TeacherSessionArchive,
  TeacherStudentState,
  VocabWord,
} from "../types/hsk";
import {
  normalizeHanzi,
  speakTeacherBilingual,
  speakTeacherVoice,
  stopChineseSpeech,
  unlockChineseAudio,
} from "../utils/chineseHelpers";
import { TEACHER_PORTRAITS } from "../utils/teacherPortraits";
import ResilientImage from "./ResilientImage";

interface TeachersModuleProps {
  selectedLevel: HSKLevel;
  user: {
    uid: string;
    displayName: string;
  };
  progress: LearningProgress;
  words: VocabWord[];
  isCloudSync: boolean;
  onShowToast?: (msg: string) => void;
  onSelectLevel?: (level: HSKLevel) => void;
  getAuthToken?: () => Promise<string | null>;
  onTrialTurnConsumed?: () => void;
}

type SideDeckTab = "personality" | "curriculum" | "folder" | "history";

const STAT_KEYS: Array<keyof TeacherPersonalityStats> = [
  "strictness",
  "warmth",
  "humor",
  "creativity",
  "depth",
  "pacing",
];

const LESSON_STAGE_ORDER: TeacherLessonStage[] = [
  "diagnosis",
  "warmup",
  "new_knowledge",
  "guided_practice",
  "roleplay",
  "summary",
];

const STAGE_BADGE_MAP: Record<TeacherLessonStage, string> = {
  diagnosis: "Chẩn đoán",
  warmup: "Khởi động 10%",
  new_knowledge: "Kiến thức 30%",
  guided_practice: "Thực hành 30%",
  roleplay: "Đóng vai 30%",
  summary: "Sổ liên lạc",
  greeting: "Chẩn đoán",
  vocab: "Kiến thức 30%",
  reading: "Thực hành 30%",
  writing: "Thực hành 30%",
  matching: "Thực hành 30%",
  dialogue: "Đóng vai 30%",
};

const PERSONA_STORAGE_KEY = "hanngu_adaptive_teacher_persona_v1";

function loadSavedPersona(): TeacherPersonaId {
  try {
    return window.localStorage.getItem(PERSONA_STORAGE_KEY) === "minh" ? "minh" : "mai";
  } catch {
    return "mai";
  }
}

/**
 * Safely renders inline teacher text with clean bold emphasis for legacy **bold** markdown
 * and zero literal asterisks or raw HTML injection.
 */
function renderRichTeacherText(raw?: string): ReactNode {
  if (!raw) return null;
  const cleaned = raw.replace(/`([^`]+)`/g, "$1").replace(/__([^_]+)__/g, "**$1**");
  const segments = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={`b-${i}`}
          className="font-semibold text-stone-950 dark:text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part.replace(/\*\*/g, "").replace(/__/g, "");
  });
}

function stripRawMarkdownInline(raw?: string): string {
  return String(raw || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .trim();
}

function TeacherRadarChart({
  baseStats,
  adaptedStats,
  accentHex,
}: {
  baseStats: TeacherPersonalityStats;
  adaptedStats: TeacherPersonalityStats;
  accentHex: string;
}) {
  const size = 250;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 78;

  const angleFor = (index: number) =>
    (Math.PI * 2 * index) / STAT_KEYS.length - Math.PI / 2;

  const pointFor = (index: number, value: number) => {
    const r = (Math.max(0, Math.min(100, value)) / 100) * maxR;
    const angle = angleFor(index);
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };

  const polygonPath = (stats: TeacherPersonalityStats) =>
    STAT_KEYS.map((key, idx) => {
      const [x, y] = pointFor(idx, stats[key]);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");

  const rings = [25, 50, 75, 100];

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[260px] h-auto select-none"
        role="img"
        aria-label="Biểu đồ 6 chỉ số cá tính giáo viên"
      >
        {rings.map((level) => (
          <polygon
            key={level}
            points={STAT_KEYS.map((_, idx) => {
              const [x, y] = pointFor(idx, level);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            }).join(" ")}
            fill="none"
            className="stroke-stone-200 dark:stroke-stone-700"
            strokeWidth={level === 100 ? 1.2 : 0.8}
          />
        ))}

        {STAT_KEYS.map((_, idx) => {
          const [x, y] = pointFor(idx, 100);
          return (
            <line
              key={idx}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              className="stroke-stone-200 dark:stroke-stone-700"
              strokeWidth={0.8}
            />
          );
        })}

        {/* Base stats outline */}
        <polygon
          points={polygonPath(baseStats)}
          fill="none"
          className="stroke-stone-400 dark:stroke-stone-500"
          strokeWidth={1.4}
          strokeDasharray="4 3"
        />

        {/* Adapted stats polygon */}
        <polygon
          points={polygonPath(adaptedStats)}
          fill={accentHex}
          fillOpacity={0.2}
          stroke={accentHex}
          strokeWidth={2}
        />

        {STAT_KEYS.map((key, idx) => {
          const [x, y] = pointFor(idx, adaptedStats[key]);
          return (
            <circle
              key={`dot-${key}`}
              cx={x}
              cy={y}
              r={3.2}
              fill={accentHex}
              className="stroke-white dark:stroke-stone-900"
              strokeWidth={1.2}
            />
          );
        })}

        {TEACHER_STAT_LABELS.map((item, idx) => {
          const [lx, ly] = pointFor(idx, 127);
          const val = adaptedStats[item.key];
          return (
            <g key={`lbl-${item.key}`}>
              <text
                x={lx}
                y={ly - 4}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-stone-700 dark:fill-stone-200 text-[10.5px] font-semibold"
              >
                {item.labelVi}
              </text>
              <text
                x={lx}
                y={ly + 8}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-stone-500 dark:fill-stone-400 text-[9.5px] font-mono"
              >
                {val}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex items-center gap-4 text-[11px] text-stone-500 dark:text-stone-400 mt-1">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-0.5 inline-block"
            style={{ backgroundColor: accentHex }}
          />
          <span>Hiện tại (đã thích ứng)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 border-t border-dashed border-stone-400 dark:border-stone-500 inline-block" />
          <span>Gốc ban đầu</span>
        </span>
      </div>
    </div>
  );
}

function formatShortDate(iso: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default function TeachersModule({
  selectedLevel,
  user,
  progress,
  words,
  isCloudSync,
  onShowToast,
  onSelectLevel,
  getAuthToken,
  onTrialTurnConsumed,
}: TeachersModuleProps) {
  const [teacherStates, setTeacherStates] = useState<
    Record<string, TeacherStudentState>
  >(() => loadLocalTeacherStates(user.uid));
  const [sessionArchives, setSessionArchives] = useState<TeacherSessionArchive[]>(() =>
    loadLocalTeacherSessions(user.uid)
  );
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(false);
  const [browseScope, setBrowseScope] = useState<"level" | "all">("level");
  const [allFilterLevel, setAllFilterLevel] = useState<HSKLevel | 0>(0);
  const [persona, setPersona] = useState<TeacherPersonaId>(() => loadSavedPersona());
  const personaRef = useRef<TeacherPersonaId>(persona);
  personaRef.current = persona;
  const [activeTeacherId, setActiveTeacherId] = useState<string | null>(PRIMARY_TEACHER_ID);
  const [sideTab, setSideTab] = useState<SideDeckTab>("curriculum");
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const [inputText, setInputText] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [evolveBusy, setEvolveBusy] = useState<"end_session" | "self_study" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState<TeacherCurriculumLesson | null>(null);
  const [lessonStage, setLessonStage] = useState<TeacherLessonStage>("diagnosis");
  const [runModeOverride, setRunModeOverride] = useState<"AUTO" | Exclude<TeacherRunMode, "END_SESSION">>("AUTO");
  const [pronunciationTarget, setPronunciationTarget] = useState<{
    hanzi: string;
    pinyin?: string;
  } | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [voiceRateMultiplier, setVoiceRateMultiplier] = useState<0.85 | 1.0 | 1.15 | 1.25>(1.0);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState<boolean>(true);
  const [liveVoiceMode, setLiveVoiceMode] = useState<boolean>(true);
  const [handsFreeNotice, setHandsFreeNotice] = useState<string | null>(null);
  const [failedVoiceTurn, setFailedVoiceTurn] = useState<{
    audioBase64: string;
    mimeType: string;
    sidecarTranscript?: string;
  } | null>(null);
  const [lastVoiceSource, setLastVoiceSource] = useState<"ai" | "browser" | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const classroomRootRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  isNearBottomRef.current = isNearBottom;
  const statesRef = useRef<Record<string, TeacherStudentState>>(teacherStates);
  statesRef.current = teacherStates;
  const liveVoiceModeRef = useRef(liveVoiceMode);
  liveVoiceModeRef.current = liveVoiceMode;
  const autoSpeakEnabledRef = useRef(autoSpeakEnabled);
  autoSpeakEnabledRef.current = autoSpeakEnabled;
  const chatBusyRef = useRef(chatBusy);
  chatBusyRef.current = chatBusy;
  const evolveBusyRef = useRef(evolveBusy);
  evolveBusyRef.current = evolveBusy;
  const activeTeacherIdRef = useRef<string | null>(activeTeacherId);
  activeTeacherIdRef.current = activeTeacherId;
  const handsFreeMutedRef = useRef(false);
  const lastAutoGreetedKeyRef = useRef<string | null>(null);
  const sendMessageRef = useRef<
    (
      rawOverride?: string,
      lessonTitleOverride?: string,
      requestSummaryOverride?: boolean
    ) => Promise<void>
  >(async () => {});
  const sendVoiceTurnRef = useRef<
    (audioBase64: string, mimeType: string, sidecarTranscript?: string) => Promise<void>
  >(async () => {});

  // Load persisted teacher states (localStorage immediately, Firestore merged if cloud sync)
  // Quietly archive any prior-day lesson chat into hidden private teacher memory and start today fresh
  useEffect(() => {
    const rolloverMap = (map: Record<string, TeacherStudentState>) => {
      let changed = false;
      const out: Record<string, TeacherStudentState> = { ...map };
      for (const [tId, st] of Object.entries(map)) {
        const teacher = TEACHER_BY_ID[tId];
        if (!teacher) continue;
        if (hasPriorDayLessonMessages(st.messages)) {
          out[tId] = archiveMessagesAndRolloverState(user.uid, teacher, st);
          changed = true;
        }
      }
      return { out, changed };
    };

    const localRaw = loadLocalTeacherStates(user.uid);
    const localRolled = rolloverMap(localRaw);
    if (localRolled.changed) {
      saveLocalTeacherStates(localRolled.out, user.uid);
    }
    setTeacherStates(localRolled.out);
    setSessionArchives(loadLocalTeacherSessions(user.uid));
    if (!isCloudSync) return;

    let cancelled = false;
    setLoadingCloud(true);
    void loadFirestoreTeacherSessions(user.uid)
      .then((remoteSessions) => {
        if (cancelled) return;
        setSessionArchives((prev) => {
          const byId = new Map<string, TeacherSessionArchive>();
          for (const s of prev) byId.set(s.id, s);
          for (const s of remoteSessions) byId.set(s.id, s);
          const merged = Array.from(byId.values())
            .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
            .slice(0, 60);
          saveLocalTeacherSessions(merged, user.uid);
          return merged;
        });
      })
      .catch(() => {
        // Keep local folder mirror usable
      });
    void loadFirestoreTeacherStates(user.uid)
      .then((remote) => {
        if (cancelled) return;
        setTeacherStates((prev) => {
          const merged: Record<string, TeacherStudentState> = { ...prev };
          for (const [tId, rState] of Object.entries(remote)) {
            const lState = prev[tId];
            if (!lState) {
              merged[tId] = rState;
            } else {
              const preferRemote =
                rState.curriculumVersion > lState.curriculumVersion ||
                (rState.curriculumVersion === lState.curriculumVersion &&
                  (rState.sessionsCount > lState.sessionsCount ||
                    rState.messages.length >= lState.messages.length));
              merged[tId] = preferRemote ? rState : lState;
            }
          }
          const rolled = rolloverMap(merged);
          saveLocalTeacherStates(rolled.out, user.uid);
          if (rolled.changed) {
            for (const [tId, nextSt] of Object.entries(rolled.out)) {
              if (nextSt !== merged[tId]) {
                void saveFirestoreTeacherState(user.uid, nextSt).catch(() => {});
              }
            }
          }
          return rolled.out;
        });
      })
      .catch(() => {
        // Non-fatal on initial load; local mirror remains usable
      })
      .finally(() => {
        if (!cancelled) setLoadingCloud(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user.uid, isCloudSync]);

  // Unmount cleanup is installed after shutdownClassroomFeatures ref is defined below

  // Scroll chat to newest message smoothly
  const activeTeacher = useMemo(() => {
    if (!activeTeacherId) return getAdaptiveTeacherWithPersona(persona);
    if (activeTeacherId === PRIMARY_TEACHER_ID) {
      return getAdaptiveTeacherWithPersona(persona);
    }
    return TEACHER_BY_ID[activeTeacherId] || getAdaptiveTeacherWithPersona(persona);
  }, [activeTeacherId, persona]);

  const getStateForTeacher = useCallback(
    (teacher: TeacherProfile): TeacherStudentState => {
      return teacherStates[teacher.id] || createInitialTeacherState(teacher, persona);
    },
    [teacherStates, persona]
  );

  const activeState = getStateForTeacher(activeTeacher);
  const latestEstimatedHsk = useMemo(() => {
    if (activeState.learnerProfile?.estimated_hsk) {
      return activeState.learnerProfile.estimated_hsk;
    }
    for (let i = activeState.messages.length - 1; i >= 0; i -= 1) {
      const m = activeState.messages[i];
      if (m.reportCard?.estimatedHskLevel) return m.reportCard.estimatedHskLevel;
      if (m.estimatedHskLevel) return m.estimatedHskLevel;
    }
    return "";
  }, [activeState.learnerProfile?.estimated_hsk, activeState.messages]);
  const activeLearnerProfile: TeacherLearnerProfile = useMemo(
    () => ({
      ...DEFAULT_LEARNER_PROFILE,
      ...(activeState.learnerProfile || {}),
      estimated_hsk:
        activeState.learnerProfile?.estimated_hsk || latestEstimatedHsk || "",
    }),
    [activeState.learnerProfile, latestEstimatedHsk]
  );
  const mustUseVietnamese = useMemo(
    () => isVietnameseRequiredForHsk(activeLearnerProfile.estimated_hsk, activeTeacher.level),
    [activeLearnerProfile.estimated_hsk, activeTeacher.level]
  );
  const mustUseVietnameseRef = useRef<boolean>(mustUseVietnamese);
  mustUseVietnameseRef.current = mustUseVietnamese;
  const effectiveRunMode: TeacherRunMode = useMemo(() => {
    if (pronunciationTarget) return "PRONUNCIATION";
    if (runModeOverride !== "AUTO") return runModeOverride;
    if (!activeLearnerProfile.estimated_hsk || activeLearnerProfile.estimated_hsk === "Chưa rõ") {
      return "ONBOARDING";
    }
    return "LESSON";
  }, [pronunciationTarget, runModeOverride, activeLearnerProfile.estimated_hsk]);
  const latestMsg =
    activeState && activeState.messages.length > 0
      ? activeState.messages[activeState.messages.length - 1]
      : null;

  const scrollChatToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    window.requestAnimationFrame(() => {
      const el = chatScrollRef.current;
      if (el) {
        if (behavior === "smooth") {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        } else {
          el.scrollTop = el.scrollHeight;
        }
        setIsNearBottom(true);
        isNearBottomRef.current = true;
      } else {
        chatEndRef.current?.scrollIntoView({ behavior, block: "end" });
      }
    });
  }, []);

  const handleChatScroll = useCallback(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = dist < 88;
    if (near !== isNearBottomRef.current) {
      isNearBottomRef.current = near;
      setIsNearBottom(near);
    }
  }, []);

  // Fullscreen management (native Fullscreen API + immersive CSS viewport fallback for iPad/tablets & iframes)
  const exitClassroomFullscreen = useCallback(() => {
    setIsFullscreen(false);
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (doc.fullscreenElement && typeof doc.exitFullscreen === "function") {
        void doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === "function") {
        void doc.webkitExitFullscreen();
      }
    } catch {
      // CSS fallback already cleared
    }
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      try {
        const doc = document as Document & {
          webkitFullscreenElement?: Element | null;
          webkitExitFullscreen?: () => Promise<void> | void;
        };
        const target = (classroomRootRef.current || document.documentElement) as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (next) {
          if (typeof target.requestFullscreen === "function") {
            void target.requestFullscreen().catch(() => {});
          } else if (typeof target.webkitRequestFullscreen === "function") {
            void target.webkitRequestFullscreen();
          }
        } else {
          if (doc.fullscreenElement && typeof doc.exitFullscreen === "function") {
            void doc.exitFullscreen().catch(() => {});
          } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === "function") {
            void doc.webkitExitFullscreen();
          }
        }
      } catch {
        // Immersive fixed CSS fullscreen remains active on tablets/iframes
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        exitClassroomFullscreen();
      }
    };
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      // Only sync-close if native fullscreen was actively entered and exited
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        // Keep CSS fullscreen if user tapped button inside an iframe where native fullscreen wasn't granted
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [exitClassroomFullscreen, isFullscreen]);

  // Keep latest message always visible on open, new message, fullscreen toggle, or viewport/keyboard resize
  useEffect(() => {
    if (!activeTeacherId) return;
    scrollChatToBottom(activeState && activeState.messages.length > 1 ? "smooth" : "auto");
  }, [
    activeTeacherId,
    activeState?.messages.length,
    latestMsg?.hanzi,
    latestMsg?.meaningVi,
    chatBusy,
    isFullscreen,
    sidePanelOpen,
    scrollChatToBottom,
  ]);

  useEffect(() => {
    if (!activeTeacherId) return;
    const el = chatScrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (isNearBottomRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeTeacherId, isFullscreen]);

  const persistState = useCallback(
    (nextState: TeacherStudentState) => {
      setTeacherStates((prev) => {
        const updated = { ...prev, [nextState.teacherId]: nextState };
        saveLocalTeacherStates(updated, user.uid);
        return updated;
      });
      if (isCloudSync) {
        void saveFirestoreTeacherState(user.uid, nextState).catch(() => {
          onShowToast?.("Đã lưu trên máy. Chưa đồng bộ được lên đám mây.");
        });
      }
    },
    [user.uid, isCloudSync, onShowToast]
  );

  const saveSessionToFolder = useCallback(
    (archive: TeacherSessionArchive) => {
      setSessionArchives((prev) => {
        const merged = [archive, ...prev.filter((s) => s.id !== archive.id)].slice(0, 60);
        saveLocalTeacherSessions(merged, user.uid);
        return merged;
      });
      setExpandedSessionId(archive.id);
      if (isCloudSync) {
        void saveFirestoreTeacherSession(user.uid, archive).catch(() => {
          onShowToast?.("Đã lưu buổi học vào thư mục trên máy.");
        });
      }
    },
    [user.uid, isCloudSync, onShowToast]
  );

  const handleDeleteSessionArchive = useCallback(
    (sessionId: string) => {
      setSessionArchives((prev) => {
        const next = prev.filter((s) => s.id !== sessionId);
        saveLocalTeacherSessions(next, user.uid);
        return next;
      });
      setExpandedSessionId((prev) => (prev === sessionId ? null : prev));
      if (isCloudSync) {
        void deleteFirestoreTeacherSession(user.uid, sessionId).catch(() => {});
      }
      onShowToast?.("Đã xóa buổi học khỏi thư mục.");
    },
    [user.uid, isCloudSync, onShowToast]
  );

  // Build real student progress context & weak words for Gemini prompts
  const studentContext = useMemo(() => {
    const levelWords = words.filter((w) => w.level === selectedLevel);
    const masteredSet = new Set(progress.masteredWordIds || []);
    const masteredLevelCount = levelWords.filter((w) => masteredSet.has(w.id)).length;
    const drillTotal = progress.drillTotal || 0;
    const drillCorrect = progress.drillCorrect || 0;
    const drillAccuracy =
      drillTotal > 0 ? Math.round((drillCorrect / drillTotal) * 100) : 0;
    const writtenCount = (progress.writtenChars || []).length;
    const spokenCount = (progress.spokenItemIds || []).length;
    const listenedCount = (progress.listenedTrackIds || []).length;
    const examEntries = Object.values(progress.examAttempts || {});
    const bestLevelExam = examEntries
      .filter((e) => e.level === selectedLevel)
      .reduce<number>(
        (best, e) =>
          Math.max(
            best,
            e.totalQuestions > 0 ? Math.round((e.bestScore / e.totalQuestions) * 100) : 0
          ),
        0
      );

    const summary = [
      `Học viên đang xem HSK ${selectedLevel}`,
      `đã thuộc ${masteredLevelCount}/${levelWords.length || 0} từ cấp này (tổng ${masteredSet.size} từ)`,
      `viết ${writtenCount} chữ Hán`,
      `tự điền đúng ${drillAccuracy}% (${drillCorrect}/${drillTotal})`,
      `luyện nói ${spokenCount} lượt`,
      `luyện nghe ${listenedCount} bài`,
      bestLevelExam > 0 ? `điểm thi HSK ${selectedLevel} cao nhất ${bestLevelExam}%` : "chưa có điểm thi cấp này",
    ].join(", ");

    const statsEntries = Object.entries(progress.drillWordStats || {});
    const weakWords = statsEntries
      .filter(([, st]) => st.total > 0 && st.correct / st.total < 0.75)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)
      .slice(0, 10)
      .map(([wId]) => {
        const w = words.find((item) => item.id === wId);
        return w ? `${w.hanzi} (${w.pinyin}: ${w.meaning})` : "";
      })
      .filter(Boolean);

    return { summary, weakWords };
  }, [progress, words, selectedLevel]);

  // Speech input hook for hands-free live voice exchange in the classroom
  // HSK 1–3 learners may speak Vietnamese or Mandarin, so use "auto" transcription
  const isMountedRef = useRef(true);
  const silentRetryCountRef = useRef(0);
  const autoListenTimerRef = useRef<number | null>(null);
  const speakStartWatchdogRef = useRef<number | null>(null);
  const speakMaxWatchdogRef = useRef<number | null>(null);
  const activeMicLang = "auto";
  const scheduleHandsFreeListenRef = useRef<(langOverride: "auto" | "zh-CN", delayMs?: number) => void>(() => {});

  const mic = useChineseSpeechInput({
    lang: activeMicLang,
    autoStopOnSilence: true,
    silenceStopMs: 1300,
    maxUtteranceMs: 18000,
    contextHint: activeTeacher
      ? `Học viên Việt Nam đang đối thoại trực tiếp với ${activeTeacher.nameVi}. Học viên có thể nói tiếng Việt, tiếng Trung hoặc xen kẽ cả hai (hỏi đáp từ vựng, ngữ pháp, luyện phát âm).`
      : "",
    onTranscript: (res) => {
      const spoken = res.transcript.trim();
      silentRetryCountRef.current = 0;
      setHandsFreeNotice(null);
      if (
        res.audioBase64 &&
        (liveVoiceModeRef.current || !spoken) &&
        !chatBusyRef.current &&
        !evolveBusyRef.current
      ) {
        // Single-hop fast voice turn: send audio directly to /api/teachers/chat (skips separate transcribe call!)
        void sendVoiceTurnRef.current(
          res.audioBase64,
          res.mimeType || "audio/webm",
          spoken
        );
        return;
      }
      if (!spoken) return;
      if (liveVoiceModeRef.current && !chatBusyRef.current && !evolveBusyRef.current) {
        void sendMessageRef.current(spoken);
      } else {
        setInputText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      }
    },
    onEmptyOrError: (code) => {
      if (!liveVoiceModeRef.current || !activeTeacherIdRef.current || handsFreeMutedRef.current) {
        return;
      }
      if (code === "not_allowed" || code === "not_found" || code === "not_readable") {
        setHandsFreeNotice(
          "Micro đang bị chặn hoặc chưa mở quyền. Trên Chrome Android: bấm biểu tượng ổ khóa > Quyền > Micro: Cho phép (nếu mở trong khung xem trước AI Studio, hãy mở trang ở tab Chrome riêng)."
        );
        return;
      }
      if (code === "no_speech") {
        setHandsFreeNotice("Chưa nghe thấy giọng nói — bấm vào nút Micro khi bạn sẵn sàng nói.");
        return;
      }
      setHandsFreeNotice("Chưa nghe rõ giọng bạn — hãy nói gần micro hơn rồi bấm Micro để nói lại.");
    },
  });

  const micRef = useRef(mic);
  micRef.current = mic;

  const scheduleHandsFreeListen = useCallback((langOverride: "auto" | "zh-CN", delayMs = 110) => {
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    autoListenTimerRef.current = window.setTimeout(() => {
      autoListenTimerRef.current = null;
      if (
        !activeTeacherIdRef.current ||
        !liveVoiceModeRef.current ||
        handsFreeMutedRef.current ||
        chatBusyRef.current ||
        evolveBusyRef.current
      ) {
        return;
      }
      if (micRef.current.isListening || micRef.current.isTranscribing) return;
      micRef.current.clearError();
      setHandsFreeNotice(null);
      try {
        // Direct single-hop voice mode skips the slow separate /api/speech/transcribe call
        micRef.current.start(langOverride, { autoTranscribeOnStop: false });
      } catch {
        // Silently retry on next user touch/click inside the classroom
        setHandsFreeNotice("Chạm nhẹ màn hình 1 lần để mở micro đối thoại tự động.");
      }
    }, delayMs);
  }, []);
  scheduleHandsFreeListenRef.current = scheduleHandsFreeListen;

  const buildGreetingSpeech = useCallback(
    (teacher: TeacherProfile) => {
      const studentShort = (user.displayName || "em").trim();
      const pronoun = teacher.gender === "male" ? "Thầy" : "Cô";
      const pronounLower = teacher.gender === "male" ? "thầy" : "cô";
      return {
        viText: `Chào ${studentShort}! ${pronoun} là ${teacher.nameVi}. Hôm nay ${pronounLower} trò chuyện và xem nhanh trình độ của em để lên lộ trình riêng nhé. Em học để giao tiếp, thi HSK hay đi làm?`,
        zhText: `你好！我是${teacher.nameZh}。`,
      };
    },
    [user.displayName]
  );

  const clearSpeakWatchdogs = useCallback(() => {
    if (speakStartWatchdogRef.current !== null) {
      window.clearTimeout(speakStartWatchdogRef.current);
      speakStartWatchdogRef.current = null;
    }
    if (speakMaxWatchdogRef.current !== null) {
      window.clearTimeout(speakMaxWatchdogRef.current);
      speakMaxWatchdogRef.current = null;
    }
  }, []);

  const shutdownClassroomFeatures = useCallback(
    (options?: {
      exitFullscreen?: boolean;
      notice?: string | null;
      disableAutoSpeak?: boolean;
      silentState?: boolean;
    }) => {
      handsFreeMutedRef.current = true;
      liveVoiceModeRef.current = false;
      if (options?.disableAutoSpeak) {
        autoSpeakEnabledRef.current = false;
      }
      if (autoListenTimerRef.current !== null) {
        window.clearTimeout(autoListenTimerRef.current);
        autoListenTimerRef.current = null;
      }
      clearSpeakWatchdogs();
      micRef.current.cancel();
      stopChineseSpeech();
      if (options?.exitFullscreen && typeof document !== "undefined" && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      if (!options?.silentState && isMountedRef.current) {
        setLiveVoiceMode(false);
        if (options?.disableAutoSpeak) {
          setAutoSpeakEnabled(false);
        }
        setSpeakingKey(null);
        setPronunciationTarget(null);
        setRunModeOverride("AUTO");
        if (options?.exitFullscreen) {
          setIsFullscreen(false);
        }
        if (options?.notice !== undefined) {
          setHandsFreeNotice(options.notice);
        }
      }
    },
    [clearSpeakWatchdogs]
  );

  // Stop all active classroom audio/mic/timers when leaving Lớp học or hiding the tab/page
  useEffect(() => {
    isMountedRef.current = true;
    const handleLeaveOrHide = () => {
      shutdownClassroomFeatures({ exitFullscreen: false, notice: null });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        handleLeaveOrHide();
      }
    };
    window.addEventListener("pagehide", handleLeaveOrHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener("pagehide", handleLeaveOrHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      shutdownClassroomFeatures({ exitFullscreen: true, silentState: true });
    };
  }, [shutdownClassroomFeatures]);

  const speakTeacherAndAutoListen = useCallback(
    (
      teacher: TeacherProfile,
      key: string,
      viText: string,
      zhText: string,
      options?: { spokenScript?: string; autoListenAfter?: boolean }
    ) => {
      clearSpeakWatchdogs();
      if (!autoSpeakEnabledRef.current) {
        return;
      }

      // Allow enough time for seamless AI bilingual WAV synthesis before watchdog clears playing state
      speakStartWatchdogRef.current = window.setTimeout(() => {
        speakStartWatchdogRef.current = null;
        if (isMountedRef.current && activeTeacherIdRef.current === teacher.id) {
          setSpeakingKey((prev) => (prev === key ? null : prev));
        }
      }, 13500);

      const opts = {
        rateMultiplier: voiceRateMultiplier,
        spokenScript: options?.spokenScript,
        onStart: () => {
          if (speakStartWatchdogRef.current !== null) {
            window.clearTimeout(speakStartWatchdogRef.current);
            speakStartWatchdogRef.current = null;
          }
          if (!isMountedRef.current) {
            stopChineseSpeech();
            return;
          }
          setSpeakingKey(key);
          // Safety cap so longer warm explanations never get cut off prematurely
          if (speakMaxWatchdogRef.current !== null) {
            window.clearTimeout(speakMaxWatchdogRef.current);
          }
          speakMaxWatchdogRef.current = window.setTimeout(() => {
            speakMaxWatchdogRef.current = null;
            if (!isMountedRef.current) return;
            setSpeakingKey((prev) => (prev === key ? null : prev));
          }, 36000);
        },
        onEnd: () => {
          clearSpeakWatchdogs();
          if (!isMountedRef.current) return;
          setSpeakingKey((prev) => (prev === key ? null : prev));
          // Seamless continuous dialogue: automatically re-open mic when user enabled live voice conversation
          if (
            options?.autoListenAfter &&
            liveVoiceModeRef.current &&
            !handsFreeMutedRef.current &&
            activeTeacherIdRef.current === teacher.id &&
            !chatBusyRef.current &&
            !evolveBusyRef.current
          ) {
            scheduleHandsFreeListenRef.current("auto", 280);
          }
        },
        onSource: (src: "ai" | "browser") => {
          if (isMountedRef.current) setLastVoiceSource(src);
        },
      };
      setLastVoiceSource(null);
      if (mustUseVietnameseRef.current && viText.trim()) {
        speakTeacherBilingual(viText, zhText, teacher.voice, teacher.gender, opts);
      } else {
        speakTeacherVoice(zhText, teacher.voice, teacher.gender, opts);
      }
    },
    [clearSpeakWatchdogs, voiceRateMultiplier]
  );

  const speakGreetingAndListen = useCallback(
    (teacher: TeacherProfile, key: string) => {
      const greeting = buildGreetingSpeech(teacher);
      speakTeacherAndAutoListen(teacher, key, greeting.viText, greeting.zhText);
    },
    [buildGreetingSpeech, speakTeacherAndAutoListen]
  );

  // Trigger warm auto-greeting when opening a classroom; microphone stays OFF until student clicks it.
  useEffect(() => {
    if (!activeTeacherId) {
      lastAutoGreetedKeyRef.current = null;
      return;
    }
    if (lastAutoGreetedKeyRef.current === activeTeacherId) return;
    const teacher = TEACHER_BY_ID[activeTeacherId];
    if (!teacher) return;
    lastAutoGreetedKeyRef.current = activeTeacherId;
    handsFreeMutedRef.current = true;
    liveVoiceModeRef.current = false;
    setLiveVoiceMode(false);
    setAutoSpeakEnabled(true);
    setHandsFreeNotice("Bấm vào biểu tượng Micro khi em muốn nói chuyện với thầy/cô.");

    const existing = statesRef.current[teacher.id];
    if (existing && hasPriorDayLessonMessages(existing.messages)) {
      const rolled = archiveMessagesAndRolloverState(user.uid, teacher, existing);
      persistState(rolled);
      setLessonStage("greeting");
    }

    const t = window.setTimeout(() => {
      if (activeTeacherIdRef.current === teacher.id) {
        speakGreetingAndListen(teacher, `auto-greet-${teacher.id}`);
      }
    }, 180);

    return () => {
      window.clearTimeout(t);
      if (autoListenTimerRef.current !== null) {
        window.clearTimeout(autoListenTimerRef.current);
        autoListenTimerRef.current = null;
      }
    };
  }, [activeTeacherId, persistState, speakGreetingAndListen, user.uid]);

  const handlePlayVoice = useCallback(
    (
      key: string,
      text: string,
      teacher: TeacherProfile,
      rateOverride?: number,
      vietnameseExplanation?: string,
      spokenScript?: string
    ) => {
      if (speakingKey === key) {
        stopChineseSpeech();
        setSpeakingKey(null);
        return;
      }
      setLastVoiceSource(null);
      const opts = {
        rateMultiplier: rateOverride ?? voiceRateMultiplier,
        spokenScript,
        onStart: () => setSpeakingKey(key),
        onEnd: () => {
          setSpeakingKey((prev) => (prev === key ? null : prev));
        },
        onSource: (src: "ai" | "browser") => setLastVoiceSource(src),
      };
      if (
        (mustUseVietnameseRef.current || teacher.level <= 3) &&
        vietnameseExplanation &&
        vietnameseExplanation.trim()
      ) {
        speakTeacherBilingual(vietnameseExplanation, text, teacher.voice, teacher.gender, opts);
      } else {
        speakTeacherVoice(text, teacher.voice, teacher.gender, opts);
      }
    },
    [speakingKey, voiceRateMultiplier]
  );

  const handleToggleLiveVoice = () => {
    if (!activeTeacher) return;
    if (mic.isListening) {
      handsFreeMutedRef.current = true;
      mic.stop();
      return;
    }
    if (liveVoiceMode && !mic.error && !handsFreeNotice) {
      shutdownClassroomFeatures({ notice: null });
      return;
    }
    handsFreeMutedRef.current = false;
    liveVoiceModeRef.current = true;
    autoSpeakEnabledRef.current = true;
    setHandsFreeNotice(null);
    stopChineseSpeech();
    setSpeakingKey(null);
    mic.clearError();
    setAutoSpeakEnabled(true);
    setLiveVoiceMode(true);
    mic.start(activeMicLang, { autoTranscribeOnStop: false });
  };

  const handleOpenClassroom = (teacher: TeacherProfile) => {
    // Synchronously unlock audio playback inside the real user tap gesture so Android Chrome allows auto-greeting
    unlockChineseAudio();
    mic.cancel();
    stopChineseSpeech();
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    silentRetryCountRef.current = 0;
    handsFreeMutedRef.current = true;
    liveVoiceModeRef.current = false;
    setHandsFreeNotice("Bấm vào biểu tượng Micro khi em muốn nói chuyện với thầy/cô.");
    setSpeakingKey(null);
    setActionError(null);
    setActiveLesson(null);
    setLessonStage("greeting");
    setLiveVoiceMode(false);
    setAutoSpeakEnabled(true);
    setConfirmResetOpen(false);
    lastAutoGreetedKeyRef.current = null;
    const existing = statesRef.current[teacher.id];
    if (existing && hasPriorDayLessonMessages(existing.messages)) {
      persistState(archiveMessagesAndRolloverState(user.uid, teacher, existing));
    }
    setActiveTeacherId(teacher.id);
    setSideTab("personality");
    if (onSelectLevel && teacher.level !== selectedLevel) {
      onSelectLevel(teacher.level);
    }
  };

  const handleTogglePersona = () => {
    const next: TeacherPersonaId = persona === "mai" ? "minh" : "mai";
    setPersona(next);
    try {
      window.localStorage.setItem(PERSONA_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    stopChineseSpeech();
    setSpeakingKey(null);
    onShowToast?.(
      next === "mai"
        ? "Đã chuyển sang Cô Mai — giữ nguyên tiến trình & Sổ liên lạc của em!"
        : "Đã chuyển sang Thầy Minh — giữ nguyên tiến trình & Sổ liên lạc của em!"
    );
  };

  const handleSendMessage = async (
    rawOverride?: string,
    lessonTitleOverride?: string,
    requestSummary?: boolean
  ) => {
    if (!activeTeacher || !activeState || chatBusy || evolveBusy) return;
    const text = (rawOverride ?? inputText).trim();
    if (!text) return;

    setActionError(null);
    setLastFailedMessage(null);
    if (!rawOverride) setInputText("");

    // Derive current teacher-owned stage & consecutive turns from message history
    const lastTeacherWithStage = [...activeState.messages]
      .reverse()
      .find((m) => m.role === "teacher" && m.stage);
    const currentStage: TeacherLessonStage = lastTeacherWithStage?.stage || lessonStage;
    let turnsInStage = 0;
    for (let i = activeState.messages.length - 1; i >= 0; i -= 1) {
      const m = activeState.messages[i];
      if (m.role === "teacher" && m.stage) {
        if (m.stage === currentStage) {
          turnsInStage += 1;
        } else {
          break;
        }
      }
    }

    const resolvedLessonTitle = lessonTitleOverride ?? activeLesson?.title;

    const studentMsg: TeacherChatMessage = {
      id: `stu-${Date.now()}`,
      role: "student",
      hanzi: text,
      createdAt: new Date().toISOString(),
      ...(resolvedLessonTitle ? { lessonTitle: resolvedLessonTitle } : {}),
    };

    const nextMessages = [...activeState.messages, studentMsg].slice(-50);
    const optimisticState: TeacherStudentState = {
      ...activeState,
      messages: nextMessages,
    };
    persistState(optimisticState);
    setChatBusy(true);

    const historyForApi = nextMessages.slice(-8).map((m) => ({
      role: m.role,
      hanzi: m.hanzi,
      meaningVi: m.meaningVi,
    }));

    const authToken = getAuthToken ? await getAuthToken().catch(() => null) : null;
    const privateMemoryBrief = buildPrivateTeacherMemoryBrief(
      user.uid,
      activeTeacher.id,
      activeState.curriculum.teacherSelfStudyNotesVi
    );
    const turnRunMode: TeacherRunMode = requestSummary ? "END_SESSION" : effectiveRunMode;
    const activePronTarget = requestSummary ? null : pronunciationTarget;
    const result = await sendTeacherChatApi({
      teacherId: activeTeacher.id,
      persona: personaRef.current,
      studentName: user.displayName || "Học viên",
      message: text,
      runMode: turnRunMode,
      learnerProfile: activeLearnerProfile,
      ...(activePronTarget
        ? {
            pronunciationPair: {
              targetText: activePronTarget.hanzi,
              spokenText: text,
            },
          }
        : {}),
      ...(requestSummary ? { requestSummary: true } : {}),
      ...(latestEstimatedHsk ? { estimatedHskLevel: latestEstimatedHsk } : {}),
      history: historyForApi,
      curriculum: activeState.curriculum,
      privateMemoryBrief,
      adaptedStats: activeState.adaptedStats,
      activeLessonTitle: resolvedLessonTitle,
      lessonStage: currentStage,
      turnsInStage,
      studentProgressSummary: studentContext.summary,
      authToken,
    });

    setChatBusy(false);

    if (!result.ok) {
      setActionError(result.error);
      setLastFailedMessage(text);
      return;
    }

    setLastFailedMessage(null);
    onTrialTurnConsumed?.();

    const nextStage: TeacherLessonStage = result.data.stage || currentStage;
    setLessonStage(nextStage);
    if (activePronTarget) {
      setPronunciationTarget(null);
      if (runModeOverride === "PRONUNCIATION") setRunModeOverride("AUTO");
    }

    const teacherReply: TeacherChatMessage = {
      id: `tch-${Date.now()}`,
      role: "teacher",
      hanzi: result.data.hanzi,
      pinyin: result.data.pinyin,
      meaningVi: result.data.meaningVi,
      ...(result.data.spokenReply ? { spokenReply: result.data.spokenReply } : {}),
      coachingNoteVi: result.data.coachingNoteVi,
      stage: nextStage,
      runMode: result.data.runMode || turnRunMode,
      ...(result.data.curriculumPlanNoteVi
        ? { curriculumPlanNoteVi: result.data.curriculumPlanNoteVi }
        : {}),
      ...(result.data.estimatedHskLevel
        ? { estimatedHskLevel: result.data.estimatedHskLevel }
        : {}),
      ...(result.data.exampleSentence
        ? { exampleSentence: result.data.exampleSentence }
        : {}),
      ...(result.data.reportCard ? { reportCard: result.data.reportCard } : {}),
      quickReplies: result.data.quickReplies,
      createdAt: new Date().toISOString(),
      ...(resolvedLessonTitle ? { lessonTitle: resolvedLessonTitle } : {}),
    };

    const latest = statesRef.current[activeTeacher.id] || optimisticState;
    const endMem = result.data.endSessionMemory;
    const nextProfile: TeacherLearnerProfile = endMem
      ? {
          ...(latest.learnerProfile || DEFAULT_LEARNER_PROFILE),
          estimated_hsk: endMem.estimated_hsk || latest.learnerProfile?.estimated_hsk || "",
          mastered_vocab: endMem.mastered_vocab,
          weak_vocab: endMem.weak_vocab,
          recurring_errors: endMem.recurring_errors,
          teaching_adjustment: endMem.teaching_adjustment,
        }
      : result.data.estimatedHskLevel && result.data.estimatedHskLevel !== "Chưa rõ"
        ? {
            ...(latest.learnerProfile || DEFAULT_LEARNER_PROFILE),
            estimated_hsk: result.data.estimatedHskLevel,
          }
        : latest.learnerProfile || DEFAULT_LEARNER_PROFILE;
    const finalState: TeacherStudentState = {
      ...latest,
      learnerProfile: nextProfile,
      messages: [...latest.messages, teacherReply].slice(-50),
    };
    persistState(finalState);

    const isSessionEnded =
      requestSummary ||
      result.data.runMode === "END_SESSION" ||
      Boolean(result.data.endSessionMemory);

    if (isSessionEnded) {
      const nextSessionsCount = latest.sessionsCount + 1;
      const summaryVi =
        result.data.endSessionMemory?.student_summary ||
        result.data.reportCard?.learnedSummaryVi ||
        result.data.meaningVi ||
        "";
      const archiveRecord = buildSessionArchiveRecord({
        uid: user.uid,
        teacher: activeTeacher,
        messages: finalState.messages,
        estimatedHsk:
          nextProfile.estimated_hsk || result.data.reportCard?.estimatedHskLevel || "Đang đánh giá",
        summaryVi,
        homeworkVi: result.data.reportCard?.homeworkVi || "",
        mistakesToWatchVi:
          result.data.reportCard?.mistakesToWatchVi ||
          result.data.endSessionMemory?.recurring_errors ||
          [],
        masteredVocab: result.data.endSessionMemory?.mastered_vocab || nextProfile.mastered_vocab,
        weakVocab: result.data.endSessionMemory?.weak_vocab || nextProfile.weak_vocab,
        sessionNumber: nextSessionsCount,
      });
      saveSessionToFolder(archiveRecord);

      const rolled = archiveMessagesAndRolloverState(
        user.uid,
        activeTeacher,
        {
          ...finalState,
          sessionsCount: nextSessionsCount,
          lastSessionAt: archiveRecord.savedAt,
        },
        summaryVi
      );
      persistState(rolled);
      setActiveLesson(null);
      setLessonStage(nextProfile.estimated_hsk ? "warmup" : "diagnosis");
      setSideTab("folder");
      setSidePanelOpen(true);

      if (!isMountedRef.current) return;
      shutdownClassroomFeatures({
        disableAutoSpeak: true,
        notice:
          "Buổi học đã kết thúc & được lưu vào Thư mục. Khung trò chuyện đã được làm mới, micro và giọng đọc đã tắt.",
      });
      onShowToast?.(
        `Đã lưu "${archiveRecord.title}" vào Thư mục và làm mới khung trò chuyện!`
      );
      return;
    }

    if (!isMountedRef.current) return;

    // Auto-speak the teacher's reply seamlessly in one continuous voice stream, then re-open listening if live mode is ON
    silentRetryCountRef.current = 0;
    speakTeacherAndAutoListen(
      activeTeacher,
      teacherReply.id,
      teacherReply.meaningVi || "",
      teacherReply.hanzi,
      {
        spokenScript: teacherReply.spokenReply,
        autoListenAfter: liveVoiceModeRef.current && !handsFreeMutedRef.current,
      }
    );
  };
  sendMessageRef.current = handleSendMessage;

  // Single-hop direct audio turn: uploads compressed voice directly to /api/teachers/chat
  // so transcription AND teacher response finish together in one fast round-trip.
  const handleSendVoiceTurn = async (
    audioBase64: string,
    mimeType: string,
    sidecarTranscript?: string
  ) => {
    if (!activeTeacher || !activeState || chatBusy || evolveBusy) return;
    if (!audioBase64) return;

    setActionError(null);
    setHandsFreeNotice(null);
    setFailedVoiceTurn(null);

    const lastTeacherWithStage = [...activeState.messages]
      .reverse()
      .find((m) => m.role === "teacher" && m.stage);
    const currentStage: TeacherLessonStage = lastTeacherWithStage?.stage || lessonStage;
    let turnsInStage = 0;
    for (let i = activeState.messages.length - 1; i >= 0; i -= 1) {
      const m = activeState.messages[i];
      if (m.role === "teacher" && m.stage) {
        if (m.stage === currentStage) {
          turnsInStage += 1;
        } else {
          break;
        }
      }
    }

    const tempStuId = `stu-v-${Date.now()}`;
    const placeholderText = "🎙 Đang nghe & nhận diện chính xác lời bạn nói...";
    const optimisticStudentMsg: TeacherChatMessage = {
      id: tempStuId,
      role: "student",
      hanzi: placeholderText,
      createdAt: new Date().toISOString(),
      ...(activeLesson?.title ? { lessonTitle: activeLesson.title } : {}),
    };

    const nextMessages = [...activeState.messages, optimisticStudentMsg].slice(-50);
    const optimisticState: TeacherStudentState = {
      ...activeState,
      messages: nextMessages,
    };
    persistState(optimisticState);
    setChatBusy(true);
    scrollChatToBottom("smooth");

    const historyForApi = activeState.messages.slice(-8).map((m) => ({
      role: m.role,
      hanzi: m.hanzi,
      meaningVi: m.meaningVi,
    }));

    const authToken = getAuthToken ? await getAuthToken().catch(() => null) : null;
    const privateMemoryBrief = buildPrivateTeacherMemoryBrief(
      user.uid,
      activeTeacher.id,
      activeState.curriculum.teacherSelfStudyNotesVi
    );

    const voiceRunMode: TeacherRunMode = effectiveRunMode;
    const voicePronTarget = pronunciationTarget;
    const result = await sendTeacherChatApi({
      teacherId: activeTeacher.id,
      persona: personaRef.current,
      studentName: user.displayName || "Học viên",
      audioBase64,
      mimeType,
      runMode: voiceRunMode,
      learnerProfile: activeLearnerProfile,
      ...(voicePronTarget
        ? {
            pronunciationPair: {
              targetText: voicePronTarget.hanzi,
              ...(sidecarTranscript ? { spokenText: sidecarTranscript } : {}),
            },
          }
        : {}),
      ...(sidecarTranscript ? { sidecarTranscript } : {}),
      ...(latestEstimatedHsk ? { estimatedHskLevel: latestEstimatedHsk } : {}),
      history: historyForApi,
      curriculum: activeState.curriculum,
      privateMemoryBrief,
      adaptedStats: activeState.adaptedStats,
      activeLessonTitle: activeLesson?.title,
      lessonStage: currentStage,
      turnsInStage,
      studentProgressSummary: studentContext.summary,
      authToken,
    });

    setChatBusy(false);

    if (!result.ok) {
      // Keep the recorded audio so the student can resend with 1 tap without speaking again
      const cur = statesRef.current[activeTeacher.id] || optimisticState;
      persistState({
        ...cur,
        messages: cur.messages.filter((m) => m.id !== tempStuId),
      });
      setFailedVoiceTurn({ audioBase64, mimeType, sidecarTranscript });
      setActionError(null);
      setHandsFreeNotice(result.error || "Chưa gửi được giọng nói — bấm Gửi lại hoặc bật Micro nhé.");
      return;
    }

    if (result.data.noSpeech) {
      // Silent or unclear capture — drop placeholder and prompt student cleanly (manual mic only!)
      const cur = statesRef.current[activeTeacher.id] || optimisticState;
      persistState({
        ...cur,
        messages: cur.messages.filter((m) => m.id !== tempStuId),
      });
      setHandsFreeNotice("Chưa nghe rõ giọng em — hãy nói gần micro hơn rồi bấm vào Micro để nói lại nhé.");
      return;
    }

    onTrialTurnConsumed?.();

    const finalTranscript = (result.data.studentTranscript || sidecarTranscript || "").trim();
    const nextStage: TeacherLessonStage = result.data.stage || currentStage;
    setLessonStage(nextStage);
    if (voicePronTarget) {
      setPronunciationTarget(null);
      if (runModeOverride === "PRONUNCIATION") setRunModeOverride("AUTO");
    }

    const teacherReply: TeacherChatMessage = {
      id: `tch-${Date.now()}`,
      role: "teacher",
      hanzi: result.data.hanzi,
      pinyin: result.data.pinyin,
      meaningVi: result.data.meaningVi,
      ...(result.data.spokenReply ? { spokenReply: result.data.spokenReply } : {}),
      coachingNoteVi: result.data.coachingNoteVi,
      stage: nextStage,
      runMode: result.data.runMode || voiceRunMode,
      ...(result.data.curriculumPlanNoteVi
        ? { curriculumPlanNoteVi: result.data.curriculumPlanNoteVi }
        : {}),
      ...(result.data.estimatedHskLevel
        ? { estimatedHskLevel: result.data.estimatedHskLevel }
        : {}),
      ...(result.data.exampleSentence
        ? { exampleSentence: result.data.exampleSentence }
        : {}),
      ...(result.data.reportCard ? { reportCard: result.data.reportCard } : {}),
      quickReplies: result.data.quickReplies,
      createdAt: new Date().toISOString(),
      ...(activeLesson?.title ? { lessonTitle: activeLesson.title } : {}),
    };

    const latest = statesRef.current[activeTeacher.id] || optimisticState;
    const endMem = result.data.endSessionMemory;
    const nextProfile: TeacherLearnerProfile = endMem
      ? {
          ...(latest.learnerProfile || DEFAULT_LEARNER_PROFILE),
          estimated_hsk: endMem.estimated_hsk || latest.learnerProfile?.estimated_hsk || "",
          mastered_vocab: endMem.mastered_vocab,
          weak_vocab: endMem.weak_vocab,
          recurring_errors: endMem.recurring_errors,
          teaching_adjustment: endMem.teaching_adjustment,
        }
      : result.data.estimatedHskLevel && result.data.estimatedHskLevel !== "Chưa rõ"
        ? {
            ...(latest.learnerProfile || DEFAULT_LEARNER_PROFILE),
            estimated_hsk: result.data.estimatedHskLevel,
          }
        : latest.learnerProfile || DEFAULT_LEARNER_PROFILE;
    const updatedMessages = latest.messages
      .map((m) =>
        m.id === tempStuId
          ? { ...m, hanzi: finalTranscript || "🎤 (Giọng nói)" }
          : m
      )
      .concat(teacherReply)
      .slice(-50);

    persistState({
      ...latest,
      learnerProfile: nextProfile,
      messages: updatedMessages,
    });

    const voiceSessionEnded =
      result.data.runMode === "END_SESSION" || Boolean(result.data.endSessionMemory);

    if (voiceSessionEnded) {
      const nextSessionsCount = latest.sessionsCount + 1;
      const summaryVi =
        result.data.endSessionMemory?.student_summary ||
        result.data.reportCard?.learnedSummaryVi ||
        result.data.meaningVi ||
        "";
      const archiveRecord = buildSessionArchiveRecord({
        uid: user.uid,
        teacher: activeTeacher,
        messages: updatedMessages,
        estimatedHsk:
          nextProfile.estimated_hsk || result.data.reportCard?.estimatedHskLevel || "Đang đánh giá",
        summaryVi,
        homeworkVi: result.data.reportCard?.homeworkVi || "",
        mistakesToWatchVi:
          result.data.reportCard?.mistakesToWatchVi ||
          result.data.endSessionMemory?.recurring_errors ||
          [],
        masteredVocab: result.data.endSessionMemory?.mastered_vocab || nextProfile.mastered_vocab,
        weakVocab: result.data.endSessionMemory?.weak_vocab || nextProfile.weak_vocab,
        sessionNumber: nextSessionsCount,
      });
      saveSessionToFolder(archiveRecord);

      const rolled = archiveMessagesAndRolloverState(
        user.uid,
        activeTeacher,
        {
          ...latest,
          sessionsCount: nextSessionsCount,
          lastSessionAt: archiveRecord.savedAt,
          learnerProfile: nextProfile,
          messages: updatedMessages,
        },
        summaryVi
      );
      persistState(rolled);
      setActiveLesson(null);
      setLessonStage(nextProfile.estimated_hsk ? "warmup" : "diagnosis");
      setSideTab("folder");
      setSidePanelOpen(true);

      if (!isMountedRef.current) return;
      shutdownClassroomFeatures({
        disableAutoSpeak: true,
        notice:
          "Buổi học đã kết thúc & được lưu vào Thư mục. Khung trò chuyện đã được làm mới, micro và giọng đọc đã tắt.",
      });
      onShowToast?.(
        `Đã lưu "${archiveRecord.title}" vào Thư mục và làm mới khung trò chuyện!`
      );
      return;
    }

    if (!isMountedRef.current) return;

    silentRetryCountRef.current = 0;
    speakTeacherAndAutoListen(
      activeTeacher,
      teacherReply.id,
      teacherReply.meaningVi || "",
      teacherReply.hanzi,
      {
        spokenScript: teacherReply.spokenReply,
        autoListenAfter: true,
      }
    );
  };
  sendVoiceTurnRef.current = handleSendVoiceTurn;

  const handleEvolve = async (mode: "end_session" | "self_study") => {
    if (!activeTeacher || !activeState || evolveBusy || chatBusy) return;
    setActionError(null);
    if (mode === "end_session") {
      shutdownClassroomFeatures({
        disableAutoSpeak: true,
        notice:
          "Buổi học đã kết thúc — micro và giọng đọc đã tắt. Bấm nút Micro khi muốn nói tiếp.",
      });
    }
    setEvolveBusy(mode);

    const privateMemoryBrief = buildPrivateTeacherMemoryBrief(
      user.uid,
      activeTeacher.id,
      activeState.curriculum.teacherSelfStudyNotesVi
    );
    const res = await evolveTeacherCurriculumApi({
      teacherId: activeTeacher.id,
      mode,
      studentName: user.displayName || "Học viên",
      curriculumVersion: activeState.curriculumVersion,
      sessionsCount: activeState.sessionsCount,
      adaptedStats: activeState.adaptedStats,
      previousCurriculum: activeState.curriculum,
      privateMemoryBrief,
      studentProgressSummary: studentContext.summary,
      weakWords: studentContext.weakWords,
      messages: activeState.messages.slice(-18).map((m) => ({
        role: m.role,
        hanzi: m.hanzi,
        meaningVi: m.meaningVi,
      })),
    });

    setEvolveBusy(null);

    if (!res.ok) {
      setActionError(res.error);
      return;
    }

    const { version, updatedAt, curriculum, evolutionEvent } = res.data;
    const latest = statesRef.current[activeTeacher.id] || activeState;
    const nextStats = applyStatDeltas(latest.adaptedStats, evolutionEvent.traitDeltas);
    const nextSessionsCount =
      mode === "end_session" ? latest.sessionsCount + 1 : latest.sessionsCount;
    const nextSelfStudyCount =
      mode === "self_study" ? latest.selfStudyCount + 1 : latest.selfStudyCount;

    let updatedState: TeacherStudentState = {
      ...latest,
      sessionsCount: nextSessionsCount,
      selfStudyCount: nextSelfStudyCount,
      curriculumVersion: version,
      lastSessionAt: mode === "end_session" ? updatedAt : latest.lastSessionAt,
      adaptedStats: nextStats,
      curriculum: {
        ...curriculum,
        version,
        updatedAt,
      },
      evolutionHistory: [
        {
          ...evolutionEvent,
          version,
          createdAt: evolutionEvent.createdAt || updatedAt,
        },
        ...latest.evolutionHistory,
      ].slice(0, 25),
    };

    // When ending today's lesson, save full transcript + summary into the Folder and reset visible chat
    if (mode === "end_session") {
      const archiveRecord = buildSessionArchiveRecord({
        uid: user.uid,
        teacher: activeTeacher,
        messages: latest.messages,
        estimatedHsk: latest.learnerProfile?.estimated_hsk || "Đang đánh giá",
        summaryVi: evolutionEvent.sessionSummaryVi,
        homeworkVi: "",
        mistakesToWatchVi: latest.learnerProfile?.recurring_errors || [],
        masteredVocab: latest.learnerProfile?.mastered_vocab || [],
        weakVocab: latest.learnerProfile?.weak_vocab || [],
        sessionNumber: nextSessionsCount,
      });
      saveSessionToFolder(archiveRecord);

      updatedState = archiveMessagesAndRolloverState(
        user.uid,
        activeTeacher,
        updatedState,
        evolutionEvent.sessionSummaryVi
      );
      setActiveLesson(null);
      setLessonStage(latest.learnerProfile?.estimated_hsk ? "warmup" : "diagnosis");
      setSideTab("folder");
      setSidePanelOpen(true);
    }

    persistState(updatedState);
    if (mode !== "end_session") {
      setSideTab("curriculum");
    }
    onShowToast?.(
      mode === "end_session"
        ? `Đã lưu buổi học #${nextSessionsCount} vào Thư mục, làm mới khung chat và nâng cấp lộ trình (v${version}).`
        : `${activeTeacher.nameVi} đã cập nhật lộ trình tiếp theo lên v${version}.`
    );
  };

  const handleApplyLesson = (lesson: TeacherCurriculumLesson) => {
    if (!activeTeacher) return;
    setActiveLesson(lesson);
    const prompt = `老师，请教我这节课：“${lesson.title}”。${lesson.sampleHanzi}`;
    void handleSendMessage(prompt, lesson.title);
  };

  const handleResetChat = () => {
    if (!activeTeacher || !activeState) return;
    mic.cancel();
    stopChineseSpeech();
    // Preserve lesson progress quietly inside teacher's hidden memory before clearing visible chat
    const rolledState = archiveMessagesAndRolloverState(user.uid, activeTeacher, activeState);
    persistState(rolledState);
    setActiveLesson(null);
    setLessonStage("diagnosis");
    setActionError(null);
    setHandsFreeNotice(null);
    handsFreeMutedRef.current = false;
    setLiveVoiceMode(true);
    setConfirmResetOpen(false);
    onShowToast?.("Đã mở buổi học mới. Giáo viên vẫn nhớ Sổ liên lạc trước để dạy nối tiếp!");
    window.setTimeout(() => {
      speakGreetingAndListen(activeTeacher, `auto-greet-reset-${Date.now()}`);
    }, 200);
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const visibleTeachers = useMemo(() => {
    if (browseScope === "level") {
      return getTeachersForLevel(selectedLevel);
    }
    if (allFilterLevel === 0) return HSK_TEACHERS;
    return getTeachersForLevel(allFilterLevel);
  }, [browseScope, selectedLevel, allFilterLevel]);

  const siblingTeacher = useMemo(() => {
    if (!activeTeacher) return null;
    return (
      getTeachersForLevel(activeTeacher.level).find((t) => t.id !== activeTeacher.id) ||
      null
    );
  }, [activeTeacher]);

  // ==================== CLASSROOM VIEW ====================
  if (activeTeacher && activeState) {
    const lastTeacherMsgIndex = [...activeState.messages]
      .map((m, i) => ({ role: m.role, i }))
      .filter((x) => x.role === "teacher")
      .pop()?.i;

    return (
      <div
        ref={classroomRootRef}
        className={
          isFullscreen
            ? "fixed inset-0 z-[70] bg-stone-50 dark:bg-stone-950 p-1.5 sm:p-2.5 flex flex-col gap-2 h-[100dvh] w-screen overflow-hidden"
            : "space-y-2"
        }
      >
        {/* Ultra-Compact Single-Row Classroom Header */}
        <div className="shrink-0 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 px-2 py-1.5 sm:px-3 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-700 shrink-0 bg-stone-100 dark:bg-stone-800">
              <ResilientImage
                src={TEACHER_PORTRAITS[activeTeacher.portraitKey]}
                alt={activeTeacher.nameVi}
                className="w-full h-full object-cover object-top"
                fallbackTitle={activeTeacher.nameZh}
              />
              <span
                className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-tl font-hanzi text-[8px] font-bold flex items-center justify-center text-white"
                style={{ backgroundColor: activeTeacher.accentHex }}
              >
                {activeTeacher.surnameSeal}
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <h2 className="text-xs sm:text-[13px] font-bold text-stone-900 dark:text-stone-50 truncate leading-tight">
                  {activeTeacher.nameVi}
                </h2>
                <span className="hidden sm:inline font-hanzi text-[11px] text-stone-400 shrink-0">
                  {activeTeacher.nameZh}
                </span>
              </div>
              <p className="text-[10px] text-stone-500 dark:text-stone-400 truncate leading-tight">
                {latestEstimatedHsk ? `Ước lượng: ${latestEstimatedHsk}` : "HSK 1–6+"} · v{activeState.curriculumVersion} · {activeState.sessionsCount}b
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAutoSpeakEnabled((prev) => {
                  const next = !prev;
                  if (!next) {
                    stopChineseSpeech();
                    setSpeakingKey(null);
                  }
                  return next;
                });
              }}
              aria-label={autoSpeakEnabled ? "Tắt tự đọc" : "Bật tự đọc"}
              title={autoSpeakEnabled ? "Tự đọc: Bật" : "Tự đọc: Tắt"}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                autoSpeakEnabled
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700"
              }`}
            >
              <Volume2 className="w-3 h-3" />
              <span className="hidden sm:inline">{autoSpeakEnabled ? "Đọc" : "Im"}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleLiveVoice}
              disabled={mic.isTranscribing || Boolean(evolveBusy)}
              title="Bấm để nói chuyện trực tiếp bằng micro"
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                mic.isListening
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : liveVoiceMode
                    ? "bg-amber-600 text-white hover:bg-amber-700"
                    : "bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700"
              }`}
            >
              {mic.isTranscribing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : mic.isListening ? (
                <Square className="w-2.5 h-2.5 fill-current" />
              ) : (
                <Mic className="w-3 h-3" />
              )}
              <span>
                {mic.isTranscribing ? "Xử lý" : mic.isListening ? "Đang nghe" : "Nói"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handlePlayVoice(
                  `header-sample-${activeTeacher.id}`,
                  activeTeacher.voice.sampleZh,
                  activeTeacher
                )
              }
              aria-label="Nghe thử giọng"
              title="Nghe thử giọng giáo viên"
              className="w-7 h-7 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {speakingKey === `header-sample-${activeTeacher.id}` ? (
                <Square className="w-2.5 h-2.5 fill-current" />
              ) : (
                <Play className="w-3 h-3 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={handleTogglePersona}
              title={`Đổi xưng hô & giọng sang ${persona === "mai" ? "Thầy Minh" : "Cô Mai"} (giữ nguyên tiến trình học)`}
              className="inline-flex items-center gap-1 px-1.5 h-7 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 text-[10.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span className="hidden md:inline">
                {persona === "mai" ? "Thầy Minh" : "Cô Mai"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
              title={isFullscreen ? "Thu gọn khỏi toàn màn hình" : "Mở toàn màn hình (tối ưu cho máy tính bảng)"}
              className={`inline-flex items-center justify-center gap-1 h-7 rounded-lg shrink-0 transition-colors cursor-pointer border px-1.5 sm:px-2 text-[10.5px] font-semibold whitespace-nowrap ${
                isFullscreen
                  ? "bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900"
                  : "bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">
                {isFullscreen ? "Thu gọn" : "Toàn màn hình"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSideTab("folder");
                setSidePanelOpen((v) => (sideTab === "folder" ? !v : true));
              }}
              aria-label="Mở thư mục các buổi học đã lưu"
              title="Thư mục lưu lịch sử các buổi học"
              className={`inline-flex items-center justify-center gap-1 h-7 rounded-lg shrink-0 transition-colors cursor-pointer border px-1.5 sm:px-2 text-[10.5px] font-semibold whitespace-nowrap ${
                sidePanelOpen && sideTab === "folder"
                  ? "bg-amber-600 text-white border-amber-600"
                  : "bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Thư mục</span>
              <span className="font-mono-tabular text-[10px]">({sessionArchives.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSidePanelOpen((v) => !v)}
              aria-label="Mở hoặc ẩn hồ sơ và giáo trình"
              title={sidePanelOpen ? "Thu gọn hồ sơ/giáo trình" : "Mở hồ sơ & giáo trình"}
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer border ${
                sidePanelOpen
                  ? "bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900"
                  : "bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700"
              }`}
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Studio Workspace — Prioritizes Large 1-on-1 Chat Area */}
        <div
          className={`grid grid-cols-1 xl:grid-cols-12 gap-2.5 ${
            isFullscreen ? "flex-1 min-h-0 items-stretch" : "items-start"
          }`}
        >
          <section
            className={`${
              sidePanelOpen ? "xl:col-span-9" : "xl:col-span-12"
            } rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex flex-col overflow-hidden ${
              isFullscreen
                ? "h-full min-h-0"
                : "h-[calc(100dvh-160px)] min-h-[480px] max-h-[88vh]"
            }`}
          >
            {/* Merged Ultra-Slim Stage & Speed Strip */}
            {(() => {
              const latestTeacher = [...activeState.messages]
                .reverse()
                .find((m) => m.role === "teacher" && m.stage);
              const activeStage = latestTeacher?.stage || lessonStage;
              const activeStageIdx = LESSON_STAGE_ORDER.indexOf(activeStage);
              const planNote =
                latestTeacher?.curriculumPlanNoteVi ||
                activeState.curriculum.nextFocusSummaryVi;
              const hasStudentTurns = activeState.messages.some((m) => m.role === "student");
              return (
                <div
                  className="px-2.5 sm:px-3.5 py-1.5 border-b border-stone-100 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900 flex items-center justify-between gap-2"
                  title={planNote || undefined}
                >
                  <div className="flex items-center gap-1.5 min-w-0 text-[10.5px]">
                    <span
                      className="font-bold shrink-0"
                      style={{ color: activeTeacher.accentHex }}
                    >
                      {STAGE_BADGE_MAP[activeStage]}
                    </span>
                    <div
                      className="inline-flex items-center gap-0.5 shrink-0"
                      aria-label={`Tiến trình bài giảng ${activeStageIdx + 1}/${LESSON_STAGE_ORDER.length}`}
                    >
                      {LESSON_STAGE_ORDER.map((sId, sIdx) => (
                        <span
                          key={sId}
                          title={STAGE_BADGE_MAP[sId]}
                          className={`h-1 rounded-full transition-all ${
                            sIdx === activeStageIdx
                              ? "w-3.5"
                              : "w-1.5 bg-stone-200 dark:bg-stone-700"
                          }`}
                          style={
                            sIdx <= activeStageIdx
                              ? { backgroundColor: activeTeacher.accentHex }
                              : undefined
                          }
                        />
                      ))}
                    </div>
                    {planNote && (
                      <span className="hidden md:inline text-stone-400 dark:text-stone-500 truncate ml-1">
                        · {planNote}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div
                      role="group"
                      aria-label="Chế độ lượt học"
                      className="hidden sm:inline-flex items-center rounded-md bg-stone-200/70 dark:bg-stone-800 p-0.5 gap-0.5"
                    >
                      {(
                        [
                          { id: "ONBOARDING", label: "Đánh giá" },
                          { id: "LESSON", label: "Bài học" },
                          { id: "PRONUNCIATION", label: "Phát âm" },
                          { id: "QA", label: "Hỏi đáp" },
                        ] as const
                      ).map((m) => {
                        const active = effectiveRunMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setRunModeOverride(m.id);
                              if (m.id !== "PRONUNCIATION") setPronunciationTarget(null);
                            }}
                            className={`px-1.5 h-5 rounded text-[9.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                                : "text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                            }`}
                            style={active ? { color: activeTeacher.accentHex } : undefined}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>

                    {(activeStage === "diagnosis" || activeStage === "greeting" || !hasStudentTurns) && !chatBusy && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleSendMessage(
                            "Em sẵn sàng bắt đầu buổi 1 rồi ạ! Hãy chẩn đoán nhanh và dạy theo kịch bản 4 phần cho em nhé."
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 h-6 rounded-lg text-white text-[10.5px] font-semibold shrink-0 hover:opacity-90 cursor-pointer whitespace-nowrap"
                        style={{ backgroundColor: activeTeacher.accentHex }}
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Bắt đầu</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setVoiceRateMultiplier((r) =>
                          r === 0.85 ? 1.0 : r === 1.0 ? 1.15 : r === 1.15 ? 1.25 : 0.85
                        )
                      }
                      className="px-1.5 h-6 rounded-md bg-stone-200/70 dark:bg-stone-800 text-[10px] font-mono-tabular font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-300/70 dark:hover:bg-stone-700 whitespace-nowrap shrink-0 cursor-pointer"
                      title="Chỉnh tốc độ đọc của giáo viên (0.85x chậm rõ · 1.0x tự nhiên · 1.15x / 1.25x nhanh)"
                    >
                      {voiceRateMultiplier === 1.0
                        ? "1.0×"
                        : `${voiceRateMultiplier.toFixed(2)}×`}
                    </button>
                  </div>
                </div>
              );
            })()}

            {activeLesson && (
              <div className="px-2.5 sm:px-3.5 py-1 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10.5px] text-amber-900 dark:text-amber-200 min-w-0">
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span className="truncate font-medium">{activeLesson.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveLesson(null)}
                  aria-label="Bỏ chọn bài học"
                  className="p-0.5 rounded text-amber-700 dark:text-amber-300 hover:bg-amber-200/60 dark:hover:bg-amber-900/60 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Expanded, Dense Message Thread */}
            <div
              ref={chatScrollRef}
              onScroll={handleChatScroll}
              className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 sm:px-4 sm:py-3 space-y-2.5"
            >
              {activeState.messages.map((msg, idx) => {
                const isTeacher = msg.role === "teacher";
                const msgSpeakKey = `msg-${msg.id}`;
                const isPlaying = speakingKey === msgSpeakKey;

                if (!isTeacher) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[88%] sm:max-w-[78%] rounded-xl rounded-br-sm bg-stone-900 dark:bg-stone-100 text-stone-50 dark:text-stone-900 px-3 py-1.5 space-y-0.5">
                        <p className="font-hanzi text-[12.5px] sm:text-[13px] leading-snug whitespace-pre-wrap">
                          {msg.hanzi}
                        </p>
                        {msg.lessonTitle && (
                          <p className="text-[9.5px] opacity-70 leading-tight">
                            Bài: {msg.lessonTitle}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2">
                    <div className="w-6 h-6 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-700 shrink-0 mt-0.5 bg-stone-100 dark:bg-stone-800">
                      <ResilientImage
                        src={TEACHER_PORTRAITS[activeTeacher.portraitKey]}
                        alt={activeTeacher.nameVi}
                        className="w-full h-full object-cover object-top"
                        fallbackTitle={activeTeacher.surnameSeal}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="max-w-[97%] sm:max-w-[92%] rounded-xl rounded-tl-sm bg-stone-50 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700/80 px-3 py-2 space-y-1.5">
                        {msg.stage && (
                          <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wide leading-none">
                            <span style={{ color: activeTeacher.accentHex }}>
                              {STAGE_BADGE_MAP[msg.stage]}
                            </span>
                          </div>
                        )}
                        {activeTeacher.level <= 3 && msg.meaningVi ? (
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[12px] sm:text-[13px] text-stone-900 dark:text-stone-50 leading-snug whitespace-pre-wrap">
                                {renderRichTeacherText(msg.meaningVi)}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  handlePlayVoice(
                                    msgSpeakKey,
                                    msg.hanzi,
                                    activeTeacher,
                                    undefined,
                                    msg.meaningVi,
                                    msg.spokenReply
                                  )
                                }
                                aria-label={isPlaying ? "Dừng phát" : "Nghe giáo viên giảng"}
                                title="Nghe giảng tiếng Việt + phát âm tiếng Trung"
                                className="w-6 h-6 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                              >
                                {isPlaying ? (
                                  <Square className="w-2.5 h-2.5 fill-current" />
                                ) : (
                                  <Volume2 className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {msg.hanzi && (
                              <div className="rounded-lg bg-white dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-700/80 px-2.5 py-1.5 flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-hanzi text-[14px] sm:text-[15px] font-semibold text-stone-900 dark:text-stone-50 leading-snug">
                                    {msg.hanzi}
                                  </p>
                                  {msg.pinyin && (
                                    <p className="text-[10.5px] font-medium text-red-700 dark:text-red-400 leading-tight">
                                      {msg.pinyin}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePlayVoice(`${msgSpeakKey}-zh`, msg.hanzi, activeTeacher)
                                  }
                                  aria-label="Nghe phát âm tiếng Trung"
                                  title="Nghe phát âm chữ Hán"
                                  className="w-6 h-6 rounded-md bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                  {speakingKey === `${msgSpeakKey}-zh` ? (
                                    <Square className="w-2.5 h-2.5 fill-current" />
                                  ) : (
                                    <Volume2 className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-hanzi text-[14px] sm:text-[15px] text-stone-900 dark:text-stone-50 leading-snug whitespace-pre-wrap">
                                {msg.hanzi}
                              </p>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPronunciationTarget({
                                      hanzi: msg.hanzi,
                                      ...(msg.pinyin ? { pinyin: msg.pinyin } : {}),
                                    });
                                    setRunModeOverride("PRONUNCIATION");
                                    onShowToast?.(
                                      `Đã chọn câu mẫu luyện phát âm: ${msg.hanzi}`
                                    );
                                  }}
                                  aria-label="Luyện phát âm câu này"
                                  title="Đối chiếu phát âm câu này với giáo viên"
                                  className="px-1.5 h-6 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-stone-600 dark:text-stone-300 flex items-center gap-0.5 text-[9.5px] font-semibold shrink-0 transition-colors cursor-pointer"
                                >
                                  <Mic className="w-2.5 h-2.5" />
                                  <span className="hidden sm:inline">Luyện âm</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePlayVoice(msgSpeakKey, msg.hanzi, activeTeacher)
                                  }
                                  aria-label={isPlaying ? "Dừng phát" : "Nghe giáo viên đọc"}
                                  className="w-6 h-6 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                >
                                  {isPlaying ? (
                                    <Square className="w-2.5 h-2.5 fill-current" />
                                  ) : (
                                    <Volume2 className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {msg.pinyin && (
                              <p className="text-[10.5px] text-stone-500 dark:text-stone-400 leading-tight">
                                {msg.pinyin}
                              </p>
                            )}
                            {msg.meaningVi && (
                              <p className="text-[12px] text-stone-700 dark:text-stone-200 leading-snug">
                                {renderRichTeacherText(msg.meaningVi)}
                              </p>
                            )}
                          </>
                        )}

                        {msg.exampleSentence &&
                          msg.exampleSentence.hanzi &&
                          normalizeHanzi(msg.exampleSentence.hanzi) !== normalizeHanzi(msg.hanzi) && (
                          <div className="rounded-lg bg-white dark:bg-stone-900/90 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-1.5 space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-[9.5px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 mr-1.5">
                                  Ví dụ
                                </span>
                                <span className="font-hanzi text-[12.5px] sm:text-[13px] font-medium text-stone-900 dark:text-stone-50 leading-snug">
                                  {msg.exampleSentence.hanzi}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handlePlayVoice(
                                    `${msgSpeakKey}-ex`,
                                    msg.exampleSentence!.hanzi,
                                    activeTeacher
                                  )
                                }
                                aria-label="Nghe câu ví dụ"
                                className="w-5 h-5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer"
                              >
                                {speakingKey === `${msgSpeakKey}-ex` ? (
                                  <Square className="w-2 h-2 fill-current" />
                                ) : (
                                  <Volume2 className="w-2.5 h-2.5" />
                                )}
                              </button>
                            </div>
                            {msg.exampleSentence.pinyin && (
                              <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-tight">
                                {msg.exampleSentence.pinyin}
                              </p>
                            )}
                            {msg.exampleSentence.meaningVi && (
                              <p className="text-[11px] text-stone-700 dark:text-stone-200 leading-snug">
                                {msg.exampleSentence.meaningVi}
                              </p>
                            )}
                            {msg.exampleSentence.usageNoteVi && (
                              <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-snug">
                                <span className="font-semibold text-amber-700 dark:text-amber-400">
                                  Ghép:
                                </span>{" "}
                                {renderRichTeacherText(msg.exampleSentence.usageNoteVi)}
                              </p>
                            )}
                          </div>
                        )}

                        {msg.reportCard && (
                          <div className="rounded-xl bg-white dark:bg-stone-900 border border-teal-200/90 dark:border-teal-800/70 p-2.5 space-y-1.5 text-[11px] leading-snug">
                            <div className="flex items-center justify-between gap-2 pb-1 border-b border-stone-100 dark:border-stone-800">
                              <span
                                className="font-bold text-[10.5px] uppercase tracking-wide"
                                style={{ color: activeTeacher.accentHex }}
                              >
                                Sổ liên lạc buổi học
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 text-[9.5px] font-bold">
                                {msg.reportCard.estimatedHskLevel}
                              </span>
                            </div>
                            <p className="text-stone-700 dark:text-stone-200">
                              <span className="font-semibold text-stone-900 dark:text-stone-50">
                                Đã học:
                              </span>{" "}
                              {renderRichTeacherText(msg.reportCard.learnedSummaryVi)}
                            </p>
                            {msg.reportCard.mistakesToWatchVi.length > 0 && (
                              <div className="text-stone-700 dark:text-stone-200">
                                <span className="font-semibold text-amber-700 dark:text-amber-400">
                                  Lỗi cần lưu ý:
                                </span>
                                <ul className="mt-0.5 list-disc list-inside space-y-0.5 text-[10.5px]">
                                  {msg.reportCard.mistakesToWatchVi.map((errItem, eIdx) => (
                                    <li key={`rc-err-${eIdx}`}>{renderRichTeacherText(errItem)}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {msg.reportCard.homeworkVi && (
                              <p className="text-stone-700 dark:text-stone-200">
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  Bài tập về nhà:
                                </span>{" "}
                                {renderRichTeacherText(msg.reportCard.homeworkVi)}
                              </p>
                            )}
                          </div>
                        )}

                        {msg.coachingNoteVi && (
                          <div className="pt-1 border-t border-stone-200/70 dark:border-stone-700/70 flex items-start gap-1.5 text-[10.5px] sm:text-[11px] text-stone-600 dark:text-stone-300 leading-snug">
                            <Lightbulb
                              className="w-3 h-3 shrink-0 mt-0.5"
                              style={{ color: activeTeacher.accentHex }}
                            />
                            <span>{renderRichTeacherText(msg.coachingNoteVi)}</span>
                          </div>
                        )}
                      </div>

                      {/* Compact Quick Replies */}
                      {idx === lastTeacherMsgIndex &&
                        msg.quickReplies &&
                        msg.quickReplies.length > 0 &&
                        !chatBusy &&
                        !evolveBusy && (
                          <div className="flex flex-wrap items-center gap-1">
                            {msg.quickReplies.map((qr, qIdx) => (
                              <button
                                key={qIdx}
                                type="button"
                                onClick={() => void handleSendMessage(qr.hanzi)}
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 hover:border-stone-400 dark:hover:border-stone-500 text-left transition-colors cursor-pointer"
                              >
                                <span className="font-hanzi text-[11px] font-medium text-stone-900 dark:text-stone-100 leading-tight">
                                  {qr.hanzi}
                                </span>
                                {qr.meaning && (
                                  <span className="text-[9.5px] text-stone-500 dark:text-stone-400 ml-1">
                                    · {qr.meaning}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                );
              })}

              {chatBusy && (
                <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 pl-8">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: activeTeacher.accentHex }} />
                  <span>{activeTeacher.nameVi} đang trả lời...</span>
                </div>
              )}

              {evolveBusy && (
                <div className="rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 px-3 py-2 flex items-center gap-2 text-[11px] text-stone-700 dark:text-stone-200">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color: activeTeacher.accentHex }} />
                  <span>
                    {evolveBusy === "end_session"
                      ? `${activeTeacher.nameVi} đang lưu bài học hôm nay và cập nhật lộ trình mới...`
                      : `${activeTeacher.nameVi} đang nâng cấp giáo trình...`}
                  </span>
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-3 py-2 flex items-center gap-2 text-[11px] text-red-800 dark:text-red-200"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="flex-1 leading-snug">{actionError}</span>
                  {lastFailedMessage && !chatBusy && (
                    <button
                      type="button"
                      onClick={() => void handleSendMessage(lastFailedMessage)}
                      className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-[10px] font-semibold whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Thử lại
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setLastFailedMessage(null);
                    }}
                    aria-label="Đóng thông báo lỗi"
                    className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Pinned Latest Communication Strip (always visible when scrolled up) */}
            {!isNearBottom && latestMsg && (
              <div className="shrink-0 px-2.5 sm:px-3 py-1.5 border-t border-stone-200/80 dark:border-stone-800 bg-amber-50/95 dark:bg-stone-800/95 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => scrollChatToBottom("smooth")}
                  className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                >
                  <span
                    className="text-[9.5px] font-bold uppercase tracking-wide shrink-0 px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    style={
                      latestMsg.role === "teacher"
                        ? { color: activeTeacher.accentHex }
                        : undefined
                    }
                  >
                    {latestMsg.role === "teacher" ? "Gần nhất" : "Bạn"}
                  </span>
                  <span className="text-[11.5px] text-stone-800 dark:text-stone-100 truncate">
                    {latestMsg.role === "teacher" && activeTeacher.level <= 3 && latestMsg.meaningVi
                      ? stripRawMarkdownInline(latestMsg.meaningVi)
                      : latestMsg.hanzi}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  {latestMsg.role === "teacher" && (
                    <button
                      type="button"
                      onClick={() =>
                        handlePlayVoice(
                          `pinned-${latestMsg.id}`,
                          latestMsg.hanzi,
                          activeTeacher,
                          undefined,
                          latestMsg.meaningVi,
                          latestMsg.spokenReply
                        )
                      }
                      aria-label="Nghe câu gần nhất"
                      className="w-6 h-6 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => scrollChatToBottom("smooth")}
                    aria-label="Xuống câu gần nhất"
                    className="inline-flex items-center gap-0.5 px-2 h-6 rounded-md text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: activeTeacher.accentHex }}
                  >
                    <ArrowDown className="w-3 h-3" />
                    <span className="hidden sm:inline">Xuống</span>
                  </button>
                </div>
              </div>
            )}

            {/* Compact Composer & Minimal Utility Bar */}
            <div className="shrink-0 px-2.5 py-2 sm:px-3 border-t border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900 space-y-1.5">
              {mic.isListening && (
                <div
                  role="status"
                  className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse shrink-0" />
                    <p className="text-[11px] text-red-800 dark:text-red-200 truncate">
                      {mic.interimText
                        ? mic.interimText
                        : activeTeacher.level <= 3
                          ? "Đang nghe (Việt/Trung) — nói thoải mái hoặc bấm Gửi..."
                          : "Đang nghe tiếng Trung — nói thoải mái hoặc bấm Gửi..."}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <div
                      aria-hidden="true"
                      className="w-8 h-1.5 rounded-full bg-red-200 dark:bg-red-900/60 overflow-hidden"
                    >
                      <div
                        className="h-full bg-red-600 transition-all duration-75"
                        style={{ width: `${Math.max(8, Math.round(mic.audioLevel * 100))}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => mic.cancel()}
                      className="px-1.5 h-6 rounded-md bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => mic.stop()}
                      className="px-2 h-6 rounded-md bg-red-600 hover:bg-red-700 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Gửi
                    </button>
                  </div>
                </div>
              )}

              {mic.isTranscribing && !mic.isListening && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1 flex items-center gap-1.5 text-[10.5px] text-amber-800 dark:text-amber-200">
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  <span>Đang nhận diện giọng nói...</span>
                </div>
              )}

              {handsFreeNotice && !mic.isListening && !mic.error && (
                <div
                  role="status"
                  className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] text-amber-900 dark:text-amber-200"
                >
                  <span className="min-w-0 leading-snug">{handsFreeNotice}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {failedVoiceTurn && !chatBusy && (
                      <button
                        type="button"
                        onClick={() => {
                          const retryTurn = failedVoiceTurn;
                          setFailedVoiceTurn(null);
                          setHandsFreeNotice(null);
                          void sendVoiceTurnRef.current(
                            retryTurn.audioBase64,
                            retryTurn.mimeType,
                            retryTurn.sidecarTranscript
                          );
                        }}
                        className="px-2 h-6 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Gửi lại
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActionError(null);
                        setHandsFreeNotice(null);
                        setFailedVoiceTurn(null);
                        handleToggleLiveVoice();
                      }}
                      className="px-2 h-6 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Bật mic
                    </button>
                  </div>
                </div>
              )}

              {mic.error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-2.5 py-1.5 flex items-start justify-between gap-2 text-[10.5px] text-red-700 dark:text-red-300"
                >
                  <span className="leading-snug">{mic.error}</span>
                  <button
                    type="button"
                    onClick={() => mic.clearError()}
                    aria-label="Đóng lỗi micro"
                    className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {pronunciationTarget && (
                <div className="rounded-xl bg-teal-50/90 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px]">
                  <div className="min-w-0 truncate text-teal-900 dark:text-teal-200">
                    <span className="font-bold mr-1">Luyện phát âm:</span>
                    <span className="font-hanzi font-medium">{pronunciationTarget.hanzi}</span>
                    {pronunciationTarget.pinyin && (
                      <span className="text-teal-700/80 dark:text-teal-300/80 ml-1">
                        ({pronunciationTarget.pinyin})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPronunciationTarget(null);
                      if (runModeOverride === "PRONUNCIATION") setRunModeOverride("AUTO");
                    }}
                    aria-label="Hủy đối chiếu phát âm"
                    className="p-0.5 rounded hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <div
                role="group"
                aria-label="Chế độ lượt học"
                className="sm:hidden grid grid-cols-4 rounded-lg bg-stone-200/70 dark:bg-stone-800 p-0.5 gap-0.5"
              >
                {(
                  [
                    { id: "ONBOARDING", label: "Đánh giá" },
                    { id: "LESSON", label: "Bài học" },
                    { id: "PRONUNCIATION", label: "Phát âm" },
                    { id: "QA", label: "Hỏi đáp" },
                  ] as const
                ).map((m) => {
                  const active = effectiveRunMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setRunModeOverride(m.id);
                        if (m.id !== "PRONUNCIATION") setPronunciationTarget(null);
                      }}
                      className={`h-6 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                          : "text-stone-500 dark:text-stone-400"
                      }`}
                      style={active ? { color: activeTeacher.accentHex } : undefined}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  rows={1}
                  disabled={chatBusy || Boolean(evolveBusy)}
                  placeholder={`Nhắn hoặc nói với ${activeTeacher.nameVi}...`}
                  className="flex-1 min-w-0 resize-none rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-stone-400 dark:focus:border-stone-500 px-3 py-1.5 min-h-[34px] max-h-[68px] text-[12.5px] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none disabled:opacity-60"
                />

                <button
                  type="button"
                  onClick={() => {
                    if (mic.isListening) {
                      mic.stop();
                    } else {
                      stopChineseSpeech();
                      setSpeakingKey(null);
                      handsFreeMutedRef.current = false;
                      liveVoiceModeRef.current = true;
                      setLiveVoiceMode(true);
                      setActionError(null);
                      setHandsFreeNotice(null);
                      setFailedVoiceTurn(null);
                      mic.clearError();
                      mic.start(activeMicLang, {
                        autoTranscribeOnStop: false,
                      });
                    }
                  }}
                  disabled={mic.isTranscribing || Boolean(evolveBusy)}
                  aria-label={mic.isListening ? "Dừng ghi âm" : "Nói bằng micro"}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    mic.isListening
                      ? "bg-red-600 text-white"
                      : "bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
                  }`}
                >
                  {mic.isTranscribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : mic.isListening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  disabled={!inputText.trim() || chatBusy || Boolean(evolveBusy)}
                  aria-label="Gửi tin nhắn"
                  className="w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0 disabled:opacity-40 transition-opacity cursor-pointer"
                  style={{ backgroundColor: activeTeacher.accentHex }}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Whisper-small secondary utility row */}
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSendMessage(
                        "Hãy tổng kết buổi học hôm nay và xuất Sổ liên lạc cho em nhé.",
                        undefined,
                        true
                      )
                    }
                    disabled={Boolean(evolveBusy) || chatBusy}
                    className="inline-flex items-center gap-1 px-2 h-6 rounded-md text-white text-[10px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 transition-opacity cursor-pointer"
                    style={{ backgroundColor: activeTeacher.accentHex }}
                  >
                    <BookOpen className="w-2.5 h-2.5" />
                    <span>Sổ liên lạc</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleEvolve("end_session")}
                    disabled={Boolean(evolveBusy) || chatBusy}
                    className="inline-flex items-center gap-1 px-2 h-6 rounded-md bg-stone-200/80 dark:bg-stone-800 hover:bg-stone-300/80 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-[10px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors cursor-pointer"
                    title="Lưu kín buổi học vào trí nhớ giáo viên và nâng cấp giáo trình"
                  >
                    {evolveBusy === "end_session" ? (
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-2.5 h-2.5" />
                    )}
                    <span className="hidden sm:inline">Lưu buổi</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {confirmResetOpen ? (
                    <div className="flex items-center gap-1">
                      <span className="text-stone-500">Làm mới?</span>
                      <button
                        type="button"
                        onClick={handleResetChat}
                        className="px-1.5 h-5 rounded bg-red-600 text-white font-semibold cursor-pointer"
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetOpen(false)}
                        className="px-1.5 h-5 rounded bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-200 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(true)}
                      disabled={chatBusy || Boolean(evolveBusy)}
                      className="inline-flex items-center gap-1 px-1.5 h-6 rounded-md text-stone-500 dark:text-stone-400 hover:bg-stone-200/70 dark:hover:bg-stone-800 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>Mới</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSideTab("curriculum");
                      setSidePanelOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 px-1.5 h-6 rounded-md text-stone-500 dark:text-stone-400 hover:bg-stone-200/70 dark:hover:bg-stone-800 whitespace-nowrap cursor-pointer"
                  >
                    <Compass className="w-2.5 h-2.5" />
                    <span>{sidePanelOpen ? "Ẩn hồ sơ" : "Hồ sơ"}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Compact Collapsible Side Deck (hidden by default so chat dominates the screen) */}
          {sidePanelOpen && (
          <aside
            className={`xl:col-span-3 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 overflow-hidden flex flex-col ${
              isFullscreen ? "h-full min-h-0" : "max-h-[82vh]"
            }`}
          >
            <div
              role="tablist"
              aria-label="Hồ sơ giáo viên"
              className="grid grid-cols-4 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900"
            >
              {(
                [
                  { id: "personality", label: "Cá tính", Icon: Brain },
                  { id: "curriculum", label: `v${activeState.curriculumVersion}`, Icon: Compass },
                  { id: "folder", label: `Lưu (${sessionArchives.length})`, Icon: FolderOpen },
                  { id: "history", label: `(${activeState.evolutionHistory.length})`, Icon: History },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = sideTab === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setSideTab(id)}
                    className={`flex items-center justify-center gap-1 px-1.5 py-2 text-[10.5px] font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? "text-stone-900 dark:text-stone-50 bg-white dark:bg-stone-900"
                        : "border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                    }`}
                    style={active ? { borderBottomColor: activeTeacher.accentHex } : undefined}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[11px]">
              {/* TAB: PERSONALITY & LEARNER PROFILE */}
              {sideTab === "personality" && (
                <>
                  <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold text-stone-800 dark:text-stone-100">
                        Hồ sơ mục tiêu
                      </span>
                      <span
                        className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                        style={{ color: activeTeacher.accentHex }}
                      >
                        {activeLearnerProfile.estimated_hsk || "Chưa chẩn đoán"}
                      </span>
                    </div>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-stone-500 dark:text-stone-400">
                        Mục tiêu & sở thích
                      </span>
                      <input
                        type="text"
                        value={activeLearnerProfile.interests}
                        onChange={(e) =>
                          persistState({
                            ...activeState,
                            learnerProfile: {
                              ...activeLearnerProfile,
                              interests: e.target.value,
                            },
                          })
                        }
                        placeholder="Vd: giao tiếp đi làm, du lịch, thi HSK 3..."
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-stone-400"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-stone-500 dark:text-stone-400">
                        Thời gian mỗi ngày
                      </span>
                      <select
                        value={activeLearnerProfile.available_minutes}
                        onChange={(e) =>
                          persistState({
                            ...activeState,
                            learnerProfile: {
                              ...activeLearnerProfile,
                              available_minutes: Number(e.target.value) || 20,
                            },
                          })
                        }
                        className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[11px] text-stone-900 dark:text-stone-100 focus:outline-none"
                      >
                        <option value={10}>10 phút</option>
                        <option value={15}>15 phút</option>
                        <option value={20}>20 phút</option>
                        <option value={30}>30 phút</option>
                        <option value={45}>45 phút</option>
                        <option value={60}>60 phút</option>
                      </select>
                    </label>
                    <p className="text-[9.5px] text-stone-400 dark:text-stone-500 leading-tight">
                      Trí nhớ giáo viên đã lưu: {activeLearnerProfile.mastered_vocab.length} từ vững tốt ·{" "}
                      {activeLearnerProfile.weak_vocab.length} từ cần ôn ·{" "}
                      {activeLearnerProfile.recurring_errors.length} lỗi lưu ý.
                    </p>
                  </div>

                  <TeacherRadarChart
                    baseStats={activeTeacher.stats}
                    adaptedStats={activeState.adaptedStats}
                    accentHex={activeTeacher.accentHex}
                  />

                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    {TEACHER_STAT_LABELS.map(({ key, labelVi }) => {
                      const val = activeState.adaptedStats[key];
                      const delta = val - activeTeacher.stats[key];
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-stone-600 dark:text-stone-300 font-medium">
                              {labelVi}
                            </span>
                            <span className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                              {val}
                              {delta !== 0 && (
                                <span
                                  className={`ml-1 text-[10.5px] ${
                                    delta > 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-amber-600 dark:text-amber-400"
                                  }`}
                                >
                                  {delta > 0 ? `+${delta}` : delta}
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${val}%`,
                                backgroundColor: activeTeacher.accentHex,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-4 border-t border-stone-100 dark:border-stone-800 space-y-3 text-xs leading-relaxed">
                    <div>
                      <p className="font-bold text-stone-900 dark:text-stone-100">
                        Trí tuệ chuyên biệt · {activeTeacher.intelligenceDomain}
                      </p>
                      <p className="text-stone-600 dark:text-stone-300 mt-0.5">
                        {activeTeacher.intelligenceSummaryVi}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-stone-900 dark:text-stone-100">
                        Tính cách giảng dạy
                      </p>
                      <p className="text-stone-600 dark:text-stone-300 mt-0.5">
                        {activeTeacher.personalitySummaryVi}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-stone-900 dark:text-stone-100">
                        Triết lý
                      </p>
                      <p className="text-stone-600 dark:text-stone-300 mt-0.5 italic">
                        “{activeTeacher.teachingPhilosophyVi}”
                      </p>
                    </div>
                  </div>

                  {/* Voice Profile Block */}
                  <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700/80 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                          Giọng nói riêng · {activeTeacher.voice.label}
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                          {activeTeacher.voice.description}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 shrink-0">
                        {activeTeacher.voice.speechRate.toFixed(2)}×
                      </span>
                    </div>

                    <div className="space-y-0.5 text-xs">
                      <p className="font-hanzi text-stone-900 dark:text-stone-50">
                        {activeTeacher.voice.sampleZh}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {activeTeacher.voice.samplePinyin}
                      </p>
                      <p className="text-[11px] text-stone-600 dark:text-stone-300">
                        {activeTeacher.voice.sampleVi}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handlePlayVoice(
                            `voice-panel-${activeTeacher.id}`,
                            activeTeacher.voice.sampleZh,
                            activeTeacher,
                            voiceRateMultiplier
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        style={{ backgroundColor: activeTeacher.accentHex }}
                      >
                        {speakingKey === `voice-panel-${activeTeacher.id}` ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>
                          {speakingKey === `voice-panel-${activeTeacher.id}`
                            ? "Dừng phát"
                            : "Nghe thử giọng"}
                        </span>
                      </button>

                      {lastVoiceSource && (
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          Nguồn: {lastVoiceSource === "ai" ? "Giọng AI riêng" : "Giọng thiết bị"}
                        </span>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* TAB: EVOLVING CURRICULUM */}
              {sideTab === "curriculum" && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                          Giáo trình phiên bản <span className="font-mono-tabular font-semibold">v{activeState.curriculum.version}</span>
                          {formatShortDate(activeState.curriculum.updatedAt) && (
                            <> · {formatShortDate(activeState.curriculum.updatedAt)}</>
                          )}
                        </p>
                        <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-50 mt-0.5">
                          {activeState.curriculum.nextFocusTitle}
                        </h3>
                      </div>
                    </div>

                    <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                      {activeState.curriculum.nextFocusSummaryVi}
                    </p>

                    <button
                      type="button"
                      onClick={() => void handleEvolve("self_study")}
                      disabled={Boolean(evolveBusy) || chatBusy}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {evolveBusy === "self_study" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Brain className="w-3.5 h-3.5" style={{ color: activeTeacher.accentHex }} />
                      )}
                      <span>Giáo viên tự học &amp; Nâng cấp giáo trình ngay</span>
                    </button>
                  </div>

                  {/* Internal teacher memory is intentionally kept hidden from student view */}
                  <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700/80 p-3.5 space-y-2.5 text-xs leading-relaxed">
                    <div>
                      <p className="font-bold text-stone-900 dark:text-stone-100">
                        Lộ trình riêng do {activeTeacher.gender === "female" ? "cô" : "thầy"} quản lý
                      </p>
                      <p className="text-stone-600 dark:text-stone-300 mt-0.5">
                        Tiến trình các buổi học trước được lưu kín trong trí nhớ của {activeTeacher.nameVi} để tự động dạy tiếp phần tiếp theo vào buổi hôm sau mà không hiển thị lại bài cũ.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-200/70 dark:border-stone-700/70">
                      <div>
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Điểm mạnh của bạn
                        </p>
                        <ul className="mt-1 space-y-1 text-stone-600 dark:text-stone-300">
                          {activeState.curriculum.studentStrengthsVi.map((s, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                              <span>{s}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-amber-700 dark:text-amber-400">
                          Cần rèn thêm
                        </p>
                        <ul className="mt-1 space-y-1 text-stone-600 dark:text-stone-300">
                          {activeState.curriculum.studentWeaknessesVi.map((w, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <Compass className="w-3 h-3 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                              <span>{w}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-stone-200/70 dark:border-stone-700/70">
                      <p className="font-semibold text-stone-900 dark:text-stone-100">
                        Điều chỉnh phương pháp
                      </p>
                      <p className="text-stone-600 dark:text-stone-300 mt-0.5">
                        {activeState.curriculum.teachingStrategyAdjustmentVi}
                      </p>
                    </div>
                  </div>

                  {/* Lessons */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                      3 bài học thiết kế riêng cho bạn
                    </h4>
                    {activeState.curriculum.lessons.map((lesson) => {
                      const lessonSpeakKey = `lesson-${lesson.id}`;
                      return (
                        <div
                          key={lesson.id}
                          className="rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                                Bài {lesson.order} · {lesson.focusSkill}
                              </p>
                              <h5 className="text-sm font-bold text-stone-900 dark:text-stone-50">
                                {lesson.title}
                              </h5>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handlePlayVoice(
                                  lessonSpeakKey,
                                  lesson.sampleHanzi,
                                  activeTeacher
                                )
                              }
                              aria-label="Nghe câu mẫu"
                              className="min-w-[32px] min-h-[32px] rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              {speakingKey === lessonSpeakKey ? (
                                <Square className="w-3 h-3 fill-current" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          <p className="text-xs text-stone-600 dark:text-stone-300">
                            {lesson.objectiveVi}
                          </p>

                          <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 px-3 py-2 space-y-0.5">
                            <p className="font-hanzi text-sm text-stone-900 dark:text-stone-50">
                              {lesson.sampleHanzi}
                            </p>
                            <p className="text-[11px] text-stone-500 dark:text-stone-400">
                              {lesson.samplePinyin}
                            </p>
                            <p className="text-[11px] text-stone-700 dark:text-stone-200">
                              {lesson.sampleMeaningVi}
                            </p>
                          </div>

                          <p className="text-[11px] text-stone-600 dark:text-stone-300">
                            <span className="font-semibold text-stone-800 dark:text-stone-100">
                              Bài tập:
                            </span>{" "}
                            {lesson.exercisePromptVi}
                          </p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 italic">
                            Mẹo: {lesson.teacherTipVi}
                          </p>

                          <button
                            type="button"
                            onClick={() => handleApplyLesson(lesson)}
                            disabled={chatBusy || Boolean(evolveBusy)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer disabled:opacity-50 pt-0.5"
                            style={{ color: activeTeacher.accentHex }}
                          >
                            <span>Dạy bài này trong lớp</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* TAB: ARCHIVED SESSIONS FOLDER */}
              {sideTab === "folder" && (
                <div className="space-y-2.5">
                  <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 p-2.5 text-[10.5px] text-amber-950 dark:text-amber-100 leading-relaxed">
                    Mỗi khi kết thúc buổi học, khung trò chuyện sẽ tự làm mới và toàn bộ nội dung buổi học sẽ được lưu lại tại đây.
                  </div>
                  {sessionArchives.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <FolderOpen className="w-8 h-8 mx-auto text-stone-300 dark:text-stone-600" />
                      <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
                        Thư mục đang trống
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-xs mx-auto leading-relaxed">
                        Bấm “Sổ liên lạc” hoặc “Lưu buổi” khi kết thúc buổi học để lưu lại toàn bộ hội thoại vào thư mục này.
                      </p>
                    </div>
                  ) : (
                    sessionArchives.map((ses) => {
                      const isExpanded = expandedSessionId === ses.id;
                      return (
                        <div
                          key={ses.id}
                          className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-800/40 overflow-hidden"
                        >
                          <div className="p-2.5 flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSessionId((prev) => (prev === ses.id ? null : ses.id))
                              }
                              className="flex-1 min-w-0 text-left space-y-0.5 cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <FolderOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                <p className="text-[11px] font-bold text-stone-900 dark:text-stone-50 truncate">
                                  {ses.title}
                                </p>
                              </div>
                              <p className="text-[10px] text-stone-500 dark:text-stone-400">
                                {ses.teacherNameVi} · {ses.estimatedHsk} · {ses.turnsCount} lượt nói
                              </p>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSessionId((prev) => (prev === ses.id ? null : ses.id))
                                }
                                aria-label={isExpanded ? "Thu gọn" : "Xem chi tiết"}
                                className="w-6 h-6 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSessionArchive(ses.id)}
                                aria-label="Xóa buổi học"
                                title="Xóa buổi học khỏi thư mục"
                                className="w-6 h-6 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:text-red-600 flex items-center justify-center text-stone-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="px-2.5 pb-2.5 pt-2 border-t border-stone-200/80 dark:border-stone-700/70 space-y-2 text-[10.5px] leading-relaxed">
                              {ses.summaryVi && (
                                <p className="text-stone-700 dark:text-stone-200 whitespace-pre-wrap">
                                  <span className="font-semibold">Tổng kết:</span> {ses.summaryVi}
                                </p>
                              )}
                              {ses.homeworkVi && (
                                <p className="text-stone-600 dark:text-stone-300">
                                  <span className="font-semibold">Bài tập:</span> {ses.homeworkVi}
                                </p>
                              )}
                              {ses.mistakesToWatchVi.length > 0 && (
                                <div>
                                  <p className="font-semibold text-amber-700 dark:text-amber-400">
                                    Lỗi cần chú ý:
                                  </p>
                                  <ul className="list-disc list-inside text-stone-600 dark:text-stone-300 space-y-0.5">
                                    {ses.mistakesToWatchVi.map((m, idx) => (
                                      <li key={idx}>{m}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {ses.messages.length > 0 && (
                                <div className="space-y-1.5 pt-1.5 border-t border-stone-200/70 dark:border-stone-700/70">
                                  <p className="font-semibold text-stone-500 dark:text-stone-400">
                                    Nội dung hội thoại ({ses.messages.length} tin nhắn)
                                  </p>
                                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                                    {ses.messages.map((m) => (
                                      <div
                                        key={m.id}
                                        className={`rounded-lg px-2 py-1.5 text-[10px] ${
                                          m.role === "student"
                                            ? "bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                                            : "bg-stone-200/50 dark:bg-stone-900/70"
                                        }`}
                                      >
                                        <p className="font-semibold text-stone-500 dark:text-stone-400 mb-0.5">
                                          {m.role === "student" ? "Học viên" : ses.teacherNameVi}
                                        </p>
                                        {m.hanzi && (
                                          <p className="font-hanzi text-stone-900 dark:text-stone-100">
                                            {m.hanzi}
                                          </p>
                                        )}
                                        {m.meaningVi && (
                                          <p className="text-stone-600 dark:text-stone-300 mt-0.5">
                                            {m.meaningVi}
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB: EVOLUTION HISTORY */}
              {sideTab === "history" && (
                <div className="space-y-3">
                  {activeState.evolutionHistory.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <History className="w-8 h-8 mx-auto text-stone-300 dark:text-stone-600" />
                      <p className="text-sm font-semibold text-stone-700 dark:text-stone-200">
                        Chưa có bản tiến hóa nào
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs mx-auto leading-relaxed">
                        Trò chuyện cùng {activeTeacher.nameVi} rồi bấm “Kết thúc buổi học” hoặc “Tự học” để giáo viên tự nâng cấp giáo trình riêng cho bạn.
                      </p>
                    </div>
                  ) : (
                    activeState.evolutionHistory.map((ev) => {
                      const deltaItems = TEACHER_STAT_LABELS.map((l) => ({
                        label: l.labelVi,
                        val: ev.traitDeltas[l.key] || 0,
                      })).filter((d) => d.val !== 0);

                      return (
                        <div
                          key={ev.id}
                          className="rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 space-y-2 text-xs leading-relaxed"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="font-mono-tabular font-bold"
                              style={{ color: activeTeacher.accentHex }}
                            >
                              Giáo trình v{ev.version}
                            </span>
                            <span className="text-[11px] text-stone-400">
                              {formatShortDate(ev.createdAt)}
                            </span>
                          </div>
                          {ev.curriculumChangeVi && (
                            <p className="text-stone-600 dark:text-stone-300">
                              <span className="font-semibold text-stone-800 dark:text-stone-100">
                                Định hướng mới:
                              </span>{" "}
                              {ev.curriculumChangeVi}
                            </p>
                          )}
                          {deltaItems.length > 0 && (
                            <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 pt-1">
                              {deltaItems
                                .map((d) => `${d.label} ${d.val > 0 ? `+${d.val}` : d.val}`)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </aside>
          )}
        </div>
      </div>
    );
  }

  // ==================== ROSTER VIEW ====================
  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-50">
            {browseScope === "level"
              ? `Giáo viên · HSK ${selectedLevel}`
              : "Chọn giáo viên theo cấp HSK 1–9"}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            Học kèm 1-1 theo lộ trình riêng, bấm vào micro để nói chuyện trực tiếp cùng thầy/cô
            {loadingCloud ? " · Đang đồng bộ..." : ""}
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl bg-stone-100 dark:bg-stone-800/80 p-1 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setBrowseScope("level")}
            className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              browseScope === "level"
                ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-50 shadow-xs"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
            }`}
          >
            HSK {selectedLevel}
          </button>
          <button
            type="button"
            onClick={() => setBrowseScope("all")}
            className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              browseScope === "all"
                ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-50 shadow-xs"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
            }`}
          >
            Tất cả HSK 1–9
          </button>
        </div>
      </div>

      {/* HSK 1-9 quick filter when browsing all */}
      {browseScope === "all" && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setAllFilterLevel(0)}
            className={`px-3 min-h-[34px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              allFilterLevel === 0
                ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900"
                : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700"
            }`}
          >
            Tất cả
          </button>
          {([1, 2, 3, 4, 5, 6, 7, 8, 9] as HSKLevel[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setAllFilterLevel(lvl)}
              className={`px-3 min-h-[34px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                allFilterLevel === lvl
                  ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900"
                  : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700"
              }`}
            >
              HSK {lvl}
            </button>
          ))}
        </div>
      )}

      {/* Teacher Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleTeachers.map((teacher) => {
          const st = getStateForTeacher(teacher);
          const previewKey = `roster-${teacher.id}`;
          const isSpeaking = speakingKey === previewKey;

          return (
            <article
              key={teacher.id}
              className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 p-4 sm:p-5 flex flex-col gap-4 transition-colors hover:border-stone-300 dark:hover:border-stone-700"
            >
              {/* Header: Portrait + Identity */}
              <div className="flex items-start gap-3.5 sm:gap-4">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-700 shrink-0 bg-stone-100 dark:bg-stone-800">
                  <ResilientImage
                    src={TEACHER_PORTRAITS[teacher.portraitKey]}
                    alt={teacher.nameVi}
                    className="w-full h-full object-cover object-top"
                    fallbackTitle={teacher.nameZh}
                    loading="lazy"
                    decoding="async"
                  />
                  <span
                    className="absolute bottom-1 right-1 w-6 h-6 rounded-lg font-hanzi text-xs font-bold flex items-center justify-center text-white shadow-xs"
                    style={{ backgroundColor: teacher.accentHex }}
                  >
                    {teacher.surnameSeal}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                    HSK {teacher.level} · {teacher.gender === "female" ? "Cô giáo" : "Thầy giáo"} · {teacher.originCity}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-50">
                      {teacher.nameVi}
                    </h3>
                    <span className="font-hanzi text-sm text-stone-500 dark:text-stone-400">
                      {teacher.nameZh}
                    </span>
                  </div>
                  <p className="text-xs font-semibold" style={{ color: teacher.accentHex }}>
                    {teacher.intelligenceDomain}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-2">
                    {teacher.personalitySummaryVi}
                  </p>
                </div>
              </div>

              {/* Catchphrase */}
              <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 px-3.5 py-2.5 space-y-0.5">
                <p className="font-hanzi text-sm text-stone-900 dark:text-stone-50">
                  “{teacher.catchphraseZh}”
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  {teacher.catchphrasePinyin} · {teacher.catchphraseVi}
                </p>
              </div>

              {/* Personality Stats (6 compact bars) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
                {TEACHER_STAT_LABELS.map(({ key, labelVi }) => {
                  const val = st.adaptedStats[key];
                  const delta = val - teacher.stats[key];
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-stone-500 dark:text-stone-400">
                          {labelVi}
                        </span>
                        <span className="font-mono-tabular font-semibold text-stone-800 dark:text-stone-100">
                          {val}
                          {delta !== 0 && (
                            <span
                              className={`ml-0.5 text-[10px] ${
                                delta > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${val}%`,
                            backgroundColor: teacher.accentHex,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Voice & Footer Actions */}
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2.5 mt-auto">
                <div className="text-[11px] text-stone-500 dark:text-stone-400 min-w-0">
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    {teacher.voice.label}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono-tabular">v{st.curriculumVersion}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono-tabular">{st.sessionsCount}</span> buổi
                  {st.selfStudyCount > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-tabular">{st.selfStudyCount}</span> tự học
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayVoice(previewKey, teacher.voice.sampleZh, teacher)
                    }
                    className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {isSpeaking ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isSpeaking ? "Dừng" : "Nghe giọng"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenClassroom(teacher)}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: teacher.accentHex }}
                  >
                    <span>Vào lớp học</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
