import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Headphones,
  History,
  MessageSquare,
  Mic,
  PenTool,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import type {
  AppSection,
  DailyActivityEntry,
  HSKLevel,
  LearningProgress,
  VocabWord,
} from "../types/hsk";
import {
  playChineseSentenceAsync,
  speakChinese,
  stopChineseSpeech,
} from "../utils/chineseHelpers";
import {
  buildDailyRecapQuiz,
  buildPreviousDayReviewQuiz,
  formatDateKeyVi,
  getDailySessionTotalActions,
  getPreviousDateKey,
  loadDailySession,
  loadRecentDailySessions,
  type DailyRecapQuestion,
  type DailySessionLog,
} from "../utils/dailySession";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

interface DailySessionRecapModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  session: DailySessionLog;
  progress?: LearningProgress;
  todayActivity?: DailyActivityEntry;
  selectedLevel: HSKLevel;
  allWords: VocabWord[];
  initialTab?: "today" | "previous";
  autoOpenedPreviousReview?: boolean;
  onNavigateSection: (section: AppSection) => void;
  onCompleteSessionQuiz: (result: {
    score: number;
    total: number;
    level: HSKLevel;
    quizType?: "today" | "yesterday_review";
  }) => void;
}

type ModalStep = "summary" | "quiz" | "result";
type ModalTab = "today" | "previous";

export default function DailySessionRecapModal({
  open,
  onClose,
  userId,
  session,
  progress,
  todayActivity,
  selectedLevel,
  allWords,
  initialTab = "today",
  autoOpenedPreviousReview = false,
  onNavigateSection,
  onCompleteSessionQuiz,
}: DailySessionRecapModalProps) {
  const theme = useActiveAchievementTheme();
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [step, setStep] = useState<ModalStep>("summary");
  const [questions, setQuestions] = useState<DailyRecapQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmittedForCurrent, setQuizSubmittedForCurrent] = useState(false);
  const [quizListeningOnly, setQuizListeningOnly] = useState(false);
  const [revealHiddenScript, setRevealHiddenScript] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [selectedPastDateKey, setSelectedPastDateKey] = useState<string>(() =>
    getPreviousDateKey(1)
  );

  const audioAbortRef = useRef<{ aborted: boolean; stopCurrent?: () => void } | null>(
    null
  );

  const stopAudioPlayback = () => {
    if (audioAbortRef.current) {
      audioAbortRef.current.aborted = true;
      audioAbortRef.current.stopCurrent?.();
      audioAbortRef.current = null;
    }
    stopChineseSpeech();
    setIsPlayingAudio(false);
  };

  useEffect(() => {
    return () => {
      if (audioAbortRef.current) {
        audioAbortRef.current.aborted = true;
        audioAbortRef.current.stopCurrent?.();
        audioAbortRef.current = null;
      }
      stopChineseSpeech();
    };
  }, []);

  const recentPastLogs = useMemo(() => {
    if (!open || !userId) return [];
    return loadRecentDailySessions(userId, 14);
  }, [open, userId]);

  const yesterdayKey = useMemo(() => getPreviousDateKey(1), []);

  useEffect(() => {
    if (!open) {
      stopAudioPlayback();
      return;
    }
    setActiveTab(initialTab);
    setStep("summary");
    setRevealHiddenScript(false);
    setQuizSubmittedForCurrent(false);
    const hasYesterday = recentPastLogs.some((l) => l.dateKey === yesterdayKey);
    if (hasYesterday) {
      setSelectedPastDateKey(yesterdayKey);
    } else if (recentPastLogs.length > 0) {
      setSelectedPastDateKey(recentPastLogs[0].dateKey);
    } else {
      setSelectedPastDateKey(yesterdayKey);
    }
  }, [open, initialTab, yesterdayKey, recentPastLogs]);

  const activePastLog = useMemo(() => {
    if (!open || !userId) return null;
    const found = recentPastLogs.find((l) => l.dateKey === selectedPastDateKey);
    if (found) return found;
    return loadDailySession(userId, selectedPastDateKey);
  }, [open, userId, recentPastLogs, selectedPastDateKey]);

  const viewingSession = activeTab === "today" ? session : activePastLog || session;

  const totalActionsForTab = useMemo(
    () => getDailySessionTotalActions(viewingSession),
    [viewingSession]
  );

  const drillStatsForTab = useMemo(() => {
    const drills = Array.isArray(viewingSession?.drills) ? viewingSession.drills : [];
    const total = drills.length;
    const correct = drills.filter((d) => d.isCorrect).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const wrongWordsMap = new Map<
      string,
      { hanzi: string; pinyin: string; meaning: string }
    >();
    for (const d of drills) {
      if (!d.isCorrect && d.hanzi) {
        wrongWordsMap.set(d.hanzi, {
          hanzi: d.hanzi,
          pinyin: d.pinyin || "",
          meaning: d.meaning || "",
        });
      }
    }
    return {
      total,
      correct,
      pct,
      wrongWords: Array.from(wrongWordsMap.values()),
    };
  }, [viewingSession?.drills]);

  const fallbackProgressSummary = useMemo(() => {
    if (!progress) {
      return {
        hasHistory: false,
        masteredWords: [] as VocabWord[],
        writtenChars: [] as string[],
        wrongDrillWords: [] as VocabWord[],
        spokenCount: 0,
        listenedCount: 0,
        dialogueCount: 0,
      };
    }
    const wordMap = new Map<string, VocabWord>();
    for (const w of allWords) wordMap.set(w.id, w);

    const masteredIds = (progress.masteredWordIds || []).slice(-10).reverse();
    const masteredWords = masteredIds
      .map((id) => wordMap.get(id))
      .filter((w): w is VocabWord => Boolean(w));

    const writtenChars = (progress.writtenChars || []).slice(-12);

    const wrongDrillIds = Object.entries(progress.drillWordStats || {})
      .filter(([, s]) => s.total > s.correct)
      .sort((a, b) => (b[1].total - b[1].correct) - (a[1].total - a[1].correct))
      .slice(0, 8)
      .map(([id]) => id);
    const wrongDrillWords = wrongDrillIds
      .map((id) => wordMap.get(id))
      .filter((w): w is VocabWord => Boolean(w));

    const spokenCount = progress.spokenItemIds?.length || 0;
    const listenedCount = progress.listenedTrackIds?.length || 0;
    const dialogueCount = progress.dialogueCompletedIds?.length || 0;

    return {
      hasHistory:
        masteredWords.length > 0 ||
        writtenChars.length > 0 ||
        wrongDrillWords.length > 0 ||
        spokenCount > 0 ||
        listenedCount > 0 ||
        dialogueCount > 0,
      masteredWords,
      writtenChars,
      wrongDrillWords,
      spokenCount,
      listenedCount,
      dialogueCount,
    };
  }, [progress, allWords]);

  if (!open) return null;

  const todayMinutes = Math.max(0, Math.round(todayActivity?.minutes || 0));
  const todayExercises = Math.max(0, Math.round(todayActivity?.exercises || 0));
  const yesterdayReviewQuizzes = session.yesterdayReviewQuizzes || [];

  const playQuestionAudio = async (q: DailyRecapQuestion, rate = 0.92) => {
    stopAudioPlayback();
    const ctrl = { aborted: false, stopCurrent: undefined as (() => void) | undefined };
    audioAbortRef.current = ctrl;
    setIsPlayingAudio(true);

    try {
      if (q.audioLines && q.audioLines.length > 0) {
        for (let i = 0; i < q.audioLines.length; i++) {
          if (ctrl.aborted) break;
          const seg = q.audioLines[i];
          const voiceId =
            seg.gender === "male"
              ? "male_warm"
              : seg.gender === "female"
                ? "female_gentle"
                : i % 2 === 0
                  ? "female_gentle"
                  : "male_warm";
          const handle = playChineseSentenceAsync({
            text: seg.text,
            rate,
            voiceId,
          });
          ctrl.stopCurrent = handle.stop;
          await handle.finished;
          if (ctrl.aborted) break;
          if (i < q.audioLines.length - 1) {
            await new Promise((res) => setTimeout(res, 380));
          }
        }
      } else if (q.audioText) {
        const handle = playChineseSentenceAsync({
          text: q.audioText,
          rate,
          voiceId: "female_gentle",
        });
        ctrl.stopCurrent = handle.stop;
        await handle.finished;
      }
    } finally {
      if (audioAbortRef.current === ctrl) {
        audioAbortRef.current = null;
        setIsPlayingAudio(false);
      }
    }
  };

  const startTodayQuiz = () => {
    stopAudioPlayback();
    const generated = buildDailyRecapQuiz({
      session,
      allWords,
      selectedLevel,
      count: 10,
    });
    setQuestions(generated);
    setQuizListeningOnly(false);
    setCurrentIdx(0);
    setSelectedAnswers({});
    setQuizSubmittedForCurrent(false);
    setRevealHiddenScript(false);
    setStep("quiz");
  };

  const startPreviousQuiz = (listeningOnly = false) => {
    stopAudioPlayback();
    const generated = buildPreviousDayReviewQuiz({
      previousSession: activePastLog,
      progress,
      allWords,
      selectedLevel,
      count: listeningOnly ? 8 : 12,
      listeningOnly,
    });
    setQuestions(generated);
    setQuizListeningOnly(listeningOnly);
    setCurrentIdx(0);
    setSelectedAnswers({});
    setQuizSubmittedForCurrent(false);
    setRevealHiddenScript(false);
    setStep("quiz");
  };

  const handleRestartCurrentQuiz = () => {
    if (activeTab === "previous") {
      startPreviousQuiz(quizListeningOnly);
    } else {
      startTodayQuiz();
    }
  };

  const currentQuestion = questions[currentIdx];
  const chosenOption = selectedAnswers[currentIdx];
  const hasChosen = typeof chosenOption === "number";

  const handleChooseOption = (optIndex: number) => {
    if (quizSubmittedForCurrent) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentIdx]: optIndex }));
    setQuizSubmittedForCurrent(true);
  };

  const handleNextQuestion = () => {
    stopAudioPlayback();
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
      setQuizSubmittedForCurrent(false);
      setRevealHiddenScript(false);
      return;
    }
    const score = questions.reduce((acc, q, idx) => {
      return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
    }, 0);
    onCompleteSessionQuiz({
      score,
      total: questions.length,
      level: selectedLevel,
      quizType: activeTab === "previous" ? "yesterday_review" : "today",
    });
    setStep("result");
  };

  const quizScore = questions.reduce((acc, q, idx) => {
    return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
  }, 0);
  const quizPct =
    questions.length > 0 ? Math.round((quizScore / questions.length) * 100) : 0;

  const formattedDate = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  const isSelectedYesterday = selectedPastDateKey === yesterdayKey;
  const pastDayHeading = isSelectedYesterday
    ? `Hôm qua (${formatDateKeyVi(yesterdayKey)})`
    : formatDateKeyVi(selectedPastDateKey);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Tổng kết buổi học hôm nay và luyện lại bài tập hôm trước"
      onClick={() => {
        stopAudioPlayback();
        onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] sm:max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Drag Handle */}
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2 mb-0.5 sm:hidden shrink-0" />

        {/* Top Modal Header + Mode Switcher */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-sky-50/70 dark:from-emerald-950/50 dark:via-slate-900 dark:to-sky-950/40 border-b border-slate-200/80 dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {activeTab === "previous" ? (
                  <History className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="capitalize truncate">
                  {activeTab === "previous" ? pastDayHeading : formattedDate}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate mt-0.5">
                {step === "summary" &&
                  (activeTab === "today"
                    ? "Tổng kết các bài học hôm nay"
                    : "Luyện lại bài tập ngày hôm trước")}
                {step === "quiz" &&
                  (activeTab === "previous"
                    ? quizListeningOnly
                      ? `Luyện Nghe câu thoại chọn câu đúng · HSK ${selectedLevel}`
                      : `Luyện lại bài hôm trước · HSK ${selectedLevel}`
                    : `Kiểm tra tổng kết · HSK ${selectedLevel}`)}
                {step === "result" &&
                  (activeTab === "previous"
                    ? "Kết quả ôn tập bài hôm trước"
                    : "Kết quả bài kiểm tra cuối buổi")}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                stopAudioPlayback();
                onClose();
              }}
              aria-label="Đóng cửa sổ tổng kết"
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Tab Switcher: Hôm nay vs Luyện lại hôm trước */}
          {step === "summary" && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/80 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  stopAudioPlayback();
                  setActiveTab("today");
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "today"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Hôm nay ({getDailySessionTotalActions(session)})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAudioPlayback();
                  setActiveTab("previous");
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "previous"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Luyện lại hôm trước (
                  {recentPastLogs.length > 0
                    ? getDailySessionTotalActions(activePastLog || recentPastLogs[0])
                    : 0}
                  )
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-5">
          {step === "summary" && (
            <>
              {/* Morning Auto-Open Welcome Notice */}
              {activeTab === "previous" && autoOpenedPreviousReview && (
                <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-700/70 bg-gradient-to-r from-emerald-50 to-teal-50/70 dark:from-emerald-950/50 dark:to-teal-950/35 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <p className="leading-relaxed">
                    <strong>Chào ngày mới!</strong> Đây là phần ôn tập tự động cho lần đăng nhập đầu tiên hôm nay để bạn củng cố lại kiến thức đã học hôm trước (bao gồm Nghe câu thoại chọn câu đúng).
                  </p>
                </div>
              )}

              {/* Previous Day Selector if user has multiple past active days */}
              {activeTab === "previous" && recentPastLogs.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/25 px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>Chọn ngày trước muốn ôn tập:</span>
                  </div>
                  <select
                    aria-label="Chọn ngày học trước đó"
                    value={selectedPastDateKey}
                    onChange={(e) => setSelectedPastDateKey(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    {!recentPastLogs.some((l) => l.dateKey === yesterdayKey) && (
                      <option value={yesterdayKey}>
                        Hôm qua · {formatDateKeyVi(yesterdayKey)} (0 hoạt động)
                      </option>
                    )}
                    {recentPastLogs.map((log) => (
                      <option key={log.dateKey} value={log.dateKey}>
                        {log.dateKey === yesterdayKey ? "Hôm qua · " : ""}
                        {formatDateKeyVi(log.dateKey)} ({getDailySessionTotalActions(log)} hoạt động)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Quick Overview Metrics */}
              {activeTab === "today" ? (
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <div className="rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-br from-emerald-50 to-teal-50/60 dark:from-emerald-950/40 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/60">
                    <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      <span className="truncate">Hôm nay</span>
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p className="text-lg sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50 mt-1">
                      {Math.max(totalActionsForTab, todayExercises)}
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-emerald-700/80 dark:text-emerald-400/80 truncate">
                      hoạt động
                    </p>
                  </div>

                  <div className="rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-br from-sky-50 to-cyan-50/60 dark:from-sky-950/40 dark:to-slate-900 border border-sky-200/80 dark:border-sky-800/60">
                    <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                      <span className="truncate">Thời gian</span>
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p className="text-lg sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50 mt-1">
                      {todayMinutes} <span className="text-xs sm:text-base font-semibold">phút</span>
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-sky-700/80 dark:text-sky-400/80 truncate">
                      phiên hôm nay
                    </p>
                  </div>

                  <div className="rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-br from-amber-50 to-orange-50/60 dark:from-amber-950/40 dark:to-slate-900 border border-amber-200/80 dark:border-amber-800/60">
                    <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <span className="truncate">Kiểm tra</span>
                      <Award className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p className="text-lg sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50 mt-1">
                      {session.sessionQuizzes.length}{" "}
                      <span className="text-xs sm:text-base font-semibold">lần</span>
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-amber-700/80 dark:text-amber-400/80 truncate">
                      {session.sessionQuizzes.length > 0
                        ? `Mới nhất: ${session.sessionQuizzes[session.sessionQuizzes.length - 1].score}/${session.sessionQuizzes[session.sessionQuizzes.length - 1].total}`
                        : "Chưa làm"}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <div className="rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-br from-indigo-50 to-blue-50/60 dark:from-indigo-950/40 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-800/60">
                    <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] font-semibold text-indigo-800 dark:text-indigo-300">
                      <span className="truncate">Ngày đã chọn</span>
                      <History className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p className="text-lg sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50 mt-1">
                      {totalActionsForTab}
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-indigo-700/80 dark:text-indigo-400/80 truncate">
                      bài &amp; mục đã học
                    </p>
                  </div>

                  <div className="rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-br from-amber-50 to-orange-50/60 dark:from-amber-950/40 dark:to-slate-900 border border-amber-200/80 dark:border-amber-800/60">
                    <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <span className="truncate">Cần ôn kỹ</span>
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p className="text-lg sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50 mt-1">
                      {drillStatsForTab.wrongWords.length}
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-amber-700/80 dark:text-amber-400/80 truncate">
                      từ từng sai
                    </p>
                  </div>

                  <div className="rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-br from-emerald-50 to-teal-50/60 dark:from-emerald-950/40 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/60">
                    <div className="flex items-center justify-between text-[10.5px] sm:text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      <span className="truncate">Ôn hôm nay</span>
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <p className="text-lg sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50 mt-1">
                      {yesterdayReviewQuizzes.length}{" "}
                      <span className="text-xs sm:text-base font-semibold">lượt</span>
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-emerald-700/80 dark:text-emerald-400/80 truncate">
                      {yesterdayReviewQuizzes.length > 0
                        ? `Mới nhất: ${yesterdayReviewQuizzes[0].score}/${yesterdayReviewQuizzes[0].total}`
                        : "Có Nghe câu thoại"}
                    </p>
                  </div>
                </div>
              )}

              {/* Detailed Recap Sections */}
              {totalActionsForTab === 0 &&
              activeTab === "previous" &&
              fallbackProgressSummary.hasHistory ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-r from-indigo-50/80 via-sky-50/70 to-emerald-50/60 dark:from-indigo-950/40 dark:via-slate-900 dark:to-emerald-950/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Headphones className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50">
                          Tổng hợp kiến thức đã học từ hồ sơ của bạn
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          Dữ liệu chi tiết ngày hôm qua chưa có trên thiết bị này — hệ thống đã đồng bộ từ hồ sơ để bạn ôn tập từ vựng, chữ Hán, câu từng sai và Nghe câu thoại chọn câu đúng.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startPreviousQuiz(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>Chỉ Nghe câu thoại (8 câu)</span>
                    </button>
                  </div>

                  {fallbackProgressSummary.masteredWords.length > 0 && (
                    <div className="rounded-2xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20 p-4 space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-300">
                        <BookOpen className="w-4 h-4" />
                        <span>Từ vựng đã học gần đây ({fallbackProgressSummary.masteredWords.length} từ)</span>
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {fallbackProgressSummary.masteredWords.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => speakChinese(w.hanzi, 0.9)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-800/60 text-xs hover:border-rose-400 cursor-pointer"
                          >
                            <span className="font-hanzi font-bold text-slate-900 dark:text-slate-100">{w.hanzi}</span>
                            <span className="text-slate-500 dark:text-slate-400">{w.pinyin}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-700 dark:text-slate-300 max-w-[140px] truncate">{w.meaning}</span>
                            <Volume2 className="w-3 h-3 text-rose-500 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {fallbackProgressSummary.writtenChars.length > 0 && (
                    <div className="rounded-2xl border border-orange-200/80 dark:border-orange-800/60 bg-orange-50/40 dark:bg-orange-950/20 p-4 space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 dark:text-orange-300">
                        <PenTool className="w-4 h-4" />
                        <span>Chữ Hán đã luyện viết gần đây ({fallbackProgressSummary.writtenChars.length} chữ)</span>
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {fallbackProgressSummary.writtenChars.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => speakChinese(ch, 0.85)}
                            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-orange-200/80 dark:border-orange-800/60 font-hanzi text-lg font-bold text-slate-900 dark:text-slate-100 hover:border-orange-400 flex items-center justify-center cursor-pointer"
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {fallbackProgressSummary.wrongDrillWords.length > 0 && (
                    <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <Sparkles className="w-4 h-4" />
                        <span>Từ từng làm sai — ưu tiên ôn lại</span>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {fallbackProgressSummary.wrongDrillWords.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => speakChinese(w.hanzi, 0.9)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300/70 dark:border-amber-700/60 text-xs cursor-pointer"
                          >
                            <strong className="font-hanzi">{w.hanzi}</strong>{" "}
                            <span className="text-slate-500">({w.pinyin})</span> · {w.meaning}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : totalActionsForTab === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 p-5 text-center space-y-3">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {activeTab === "previous"
                      ? `Chưa có nhật ký chi tiết cho ${pastDayHeading}`
                      : "Hôm nay bạn chưa hoàn thành bài học chi tiết nào"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                    {activeTab === "previous"
                      ? `Bạn vẫn có thể luyện ngay đề ôn tập HSK ${selectedLevel} (từ vựng, tự điền đã từng sai và Nghe câu thoại trả lời, chọn câu đúng) bằng nút bên dưới.`
                      : "Khi bạn học từ vựng, luyện viết chữ Hán, làm tự điền, tập nói hoặc luyện nghe, hệ thống sẽ tự động tổng hợp từng mục vào đây và tạo bài kiểm tra bám sát những gì bạn đã học hôm nay."}
                  </p>
                  {activeTab === "today" ? (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateSection("vocabulary");
                        }}
                        className="px-3.5 py-2 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-rose-400 hover:text-rose-700 cursor-pointer"
                      >
                        Mở 1. Từ vựng &amp; Viết
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateSection("drills");
                        }}
                        className="px-3.5 py-2 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400 hover:text-indigo-700 cursor-pointer"
                      >
                        Làm 3. Tự điền
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => startPreviousQuiz(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>Luyện Nghe câu thoại (8 câu)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startPreviousQuiz(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-400 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Luyện tổng hợp HSK {selectedLevel} (12 câu)</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Previous-day highlighted listening callout */}
                  {activeTab === "previous" && (
                    <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-r from-indigo-50/80 via-sky-50/70 to-emerald-50/60 dark:from-indigo-950/40 dark:via-slate-900 dark:to-emerald-950/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                          <Headphones className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50">
                            Luyện lại bài hôm trước + Nghe câu thoại chọn câu đúng
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                            Hệ thống lấy lại từ vựng, chữ Hán, câu tự điền sai, tình huống giao tiếp &amp; bài nghe ngày {formatDateKeyVi(selectedPastDateKey)} kết hợp bài nghe thoại phản xạ.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => startPreviousQuiz(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>Chỉ Nghe câu thoại (8 câu)</span>
                      </button>
                    </div>
                  )}

                  {/* Vocab learned */}
                  {viewingSession.wordsMastered.length > 0 && (
                    <div className="rounded-2xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-300">
                          <BookOpen className="w-4 h-4" />
                          <span>
                            {activeTab === "previous"
                              ? `Từ vựng đã học ngày hôm trước (${viewingSession.wordsMastered.length} từ)`
                              : `Từ vựng đã thuộc hôm nay (${viewingSession.wordsMastered.length} từ)`}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Bấm vào từ để nghe lại
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {viewingSession.wordsMastered.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => speakChinese(w.hanzi, 0.9)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-800/60 text-xs hover:border-rose-400 transition-colors cursor-pointer"
                          >
                            <span className="font-hanzi font-bold text-slate-900 dark:text-slate-100">
                              {w.hanzi}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {w.pinyin}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-700 dark:text-slate-300 max-w-[140px] truncate">
                              {w.meaning}
                            </span>
                            <Volume2 className="w-3 h-3 text-rose-500 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Chars written */}
                  {viewingSession.charsWritten.length > 0 && (
                    <div className="rounded-2xl border border-orange-200/80 dark:border-orange-800/60 bg-orange-50/40 dark:bg-orange-950/20 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 dark:text-orange-300">
                          <PenTool className="w-4 h-4" />
                          <span>
                            {activeTab === "previous"
                              ? `Chữ Hán đã luyện viết hôm trước (${viewingSession.charsWritten.length} chữ)`
                              : `Chữ Hán đã luyện viết hôm nay (${viewingSession.charsWritten.length} chữ)`}
                          </span>
                        </span>
                        {activeTab === "previous" && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onNavigateSection("writing");
                            }}
                            className="text-[11px] font-semibold text-orange-700 dark:text-orange-300 hover:underline cursor-pointer"
                          >
                            Mở Từ vựng &amp; Viết
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {viewingSession.charsWritten.map((c) => (
                          <button
                            key={c.char}
                            type="button"
                            onClick={() => speakChinese(c.char, 0.85)}
                            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-orange-200/80 dark:border-orange-800/60 font-hanzi text-lg font-bold text-slate-900 dark:text-slate-100 hover:border-orange-400 flex items-center justify-center cursor-pointer"
                            title={`Nghe âm đọc chữ ${c.char}`}
                          >
                            {c.char}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Drills */}
                  {drillStatsForTab.total > 0 && (
                    <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-300">
                          <Sparkles className="w-4 h-4" />
                          <span>
                            Tự điền {activeTab === "previous" ? "hôm trước" : "hôm nay"}:{" "}
                            {drillStatsForTab.correct}/{drillStatsForTab.total} câu đúng (
                            {drillStatsForTab.pct}%)
                          </span>
                        </span>
                      </div>
                      {drillStatsForTab.wrongWords.length > 0 && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-1">
                          <p className="font-semibold text-amber-700 dark:text-amber-400">
                            Từ cần lưu ý (đã sai trong lúc luyện — ưu tiên đưa vào bài kiểm tra):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {drillStatsForTab.wrongWords.map((w) => (
                              <button
                                key={w.hanzi}
                                type="button"
                                onClick={() => speakChinese(w.hanzi, 0.9)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300/70 dark:border-amber-700/60 text-xs hover:border-amber-500 cursor-pointer"
                              >
                                <strong className="font-hanzi">{w.hanzi}</strong>{" "}
                                <span className="text-slate-500">({w.pinyin})</span> ·{" "}
                                {w.meaning}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Speaking / Listening / Dialogue / Exam summary */}
                  {(viewingSession.spokenItems.length > 0 ||
                    viewingSession.listenedTracks.length > 0 ||
                    viewingSession.dialogues.length > 0 ||
                    viewingSession.exams.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {viewingSession.spokenItems.length > 0 && (
                        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 flex items-start gap-2.5 text-xs">
                          <Mic className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              Tập nói: {viewingSession.spokenItems.length} mẫu câu đã đọc
                            </p>
                            {viewingSession.spokenItems.some((s) => s.label) && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {viewingSession.spokenItems
                                  .map((s) => s.label)
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                      {viewingSession.listenedTracks.length > 0 && (
                        <div className="rounded-xl border border-red-200/80 dark:border-red-800/60 bg-red-50/40 dark:bg-red-950/20 p-3 flex items-start gap-2.5 text-xs">
                          <Headphones className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              Luyện nghe: {viewingSession.listenedTracks.length} bài hoàn thành
                            </p>
                            {viewingSession.listenedTracks.some((t) => t.label) && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {viewingSession.listenedTracks
                                  .map((t) => t.label)
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                      {viewingSession.dialogues.length > 0 && (
                        <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/40 dark:bg-teal-950/20 p-3 flex items-start gap-2.5 text-xs">
                          <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              Giao tiếp: {viewingSession.dialogues.length} tình huống hoàn thành
                            </p>
                            {viewingSession.dialogues.some((d) => d.label) && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {viewingSession.dialogues
                                  .map((d) => d.label)
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                      {viewingSession.exams.length > 0 && (
                        <div className="rounded-xl border border-violet-200/80 dark:border-violet-800/60 bg-violet-50/40 dark:bg-violet-950/20 p-3 flex items-center gap-2.5 text-xs">
                          <ClipboardCheck className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            Kiểm tra: {viewingSession.exams.length} đề đã nộp
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {step === "quiz" && currentQuestion && (
            <div className="space-y-4">
              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                    Câu {currentIdx + 1} / {questions.length}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold truncate">
                    {currentQuestion.sourceLabel}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      activeTab === "previous"
                        ? "bg-gradient-to-r from-indigo-500 to-emerald-500"
                        : "bg-gradient-to-r from-emerald-500 to-teal-400"
                    }`}
                    style={{
                      width: `${Math.round(((currentIdx + 1) / questions.length) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Question Card */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                      {currentQuestion.promptVi}
                    </p>
                    {currentQuestion.speakerLabel && currentQuestion.hidePromptUntilAnswer && (
                      <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                        Nhân vật: {currentQuestion.speakerLabel}
                      </p>
                    )}
                    {currentQuestion.promptSub &&
                      (!currentQuestion.hidePromptUntilAnswer ||
                        quizSubmittedForCurrent ||
                        revealHiddenScript) && (
                        <p className="text-base sm:text-xl font-hanzi font-semibold text-emerald-700 dark:text-emerald-400 pt-0.5">
                          {currentQuestion.promptSub}
                        </p>
                      )}
                  </div>

                  {(currentQuestion.audioText ||
                    (currentQuestion.audioLines && currentQuestion.audioLines.length > 0)) && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (isPlayingAudio) {
                            stopAudioPlayback();
                          } else {
                            void playQuestionAudio(currentQuestion, 0.92);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                          isPlayingAudio
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-700"
                        }`}
                      >
                        {isPlayingAudio ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Dừng</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              {currentQuestion.hidePromptUntilAnswer
                                ? "Nghe câu thoại"
                                : "Nghe"}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void playQuestionAudio(currentQuestion, 0.7)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-700 cursor-pointer"
                        title="Nghe tốc độ chậm 0.7x"
                      >
                        <Headphones className="w-3 h-3 text-indigo-500" />
                        <span>0.7x Chậm</span>
                      </button>

                      {currentQuestion.hidePromptUntilAnswer && !quizSubmittedForCurrent && (
                        <button
                          type="button"
                          onClick={() => setRevealHiddenScript((v) => !v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                        >
                          {revealHiddenScript ? (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Ẩn chữ</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>Hiện gợi ý</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const isSelected = chosenOption === optIdx;
                    const isCorrectOpt = optIdx === currentQuestion.correctIndex;
                    let optionClass =
                      `bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`;
                    if (quizSubmittedForCurrent) {
                      if (isCorrectOpt) {
                        optionClass =
                          "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-semibold";
                      } else if (isSelected && !isCorrectOpt) {
                        optionClass =
                          "bg-red-50 dark:bg-red-950/50 border-red-500 text-red-800 dark:text-red-300";
                      } else {
                        optionClass =
                          "bg-white/60 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-500";
                      }
                    }

                    return (
                      <button
                        key={`${currentQuestion.id}-opt-${optIdx}`}
                        type="button"
                        disabled={quizSubmittedForCurrent}
                        onClick={() => handleChooseOption(optIdx)}
                        className={`p-3.5 rounded-xl border text-left text-xs sm:text-sm transition-all flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${optionClass}`}
                      >
                        <span className="font-medium leading-snug">{opt}</span>
                        {quizSubmittedForCurrent && isCorrectOpt && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {quizSubmittedForCurrent && isSelected && !isCorrectOpt && (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Revealed dialogue script lines after answering */}
                {quizSubmittedForCurrent &&
                  currentQuestion.dialogueLines &&
                  currentQuestion.dialogueLines.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 p-3 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Nội dung câu thoại &amp; phiên âm
                      </p>
                      <div className="space-y-1.5">
                        {currentQuestion.dialogueLines.map((line, lIdx) => (
                          <div
                            key={`${currentQuestion.id}-line-${lIdx}`}
                            className="flex items-start justify-between gap-2 text-xs pb-1.5 last:pb-0 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                                {line.speaker}:
                              </span>{" "}
                              <span className="font-hanzi text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {line.hanzi}
                              </span>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {line.pinyin} · {line.meaning}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakChinese(line.hanzi, 0.9)}
                              aria-label={`Nghe câu thoại ${line.hanzi}`}
                              className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600 cursor-pointer shrink-0"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Explanation */}
                {quizSubmittedForCurrent && hasChosen && (
                  <div
                    className={`rounded-xl border p-3 text-xs leading-relaxed ${
                      chosenOption === currentQuestion.correctIndex
                        ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                        : "bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100"
                    }`}
                  >
                    <strong>
                      {chosenOption === currentQuestion.correctIndex
                        ? "Chính xác!"
                        : "Chưa đúng:"}
                    </strong>{" "}
                    {currentQuestion.explanationVi}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === "result" && (
            <div className="space-y-4">
              <div className="rounded-3xl p-5 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-amber-50/50 dark:from-emerald-950/50 dark:via-slate-900 dark:to-amber-950/30 border border-emerald-300/80 dark:border-emerald-700/70 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-md">
                  <Award className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {activeTab === "previous"
                    ? "Hoàn thành luyện lại bài hôm trước"
                    : "Hoàn thành kiểm tra cuối buổi"}
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
                  {quizScore} / {questions.length}{" "}
                  <span className="text-lg text-emerald-700 dark:text-emerald-400">
                    ({quizPct}%)
                  </span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  {quizPct >= 80
                    ? activeTab === "previous"
                      ? "Tuyệt vời! Bạn nhớ rất chắc bài học ngày hôm trước và phản xạ nghe câu thoại rất tốt."
                      : "Xuất sắc! Bạn đã nắm vững kiến thức của buổi học hôm nay và được cộng điểm vào tiến độ học tập."
                    : "Đã lưu kết quả ôn tập! Hãy xem lại các câu chưa đúng bên dưới hoặc bấm làm đề mới để ghi nhớ chắc hơn."}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Chi tiết {questions.length} câu {activeTab === "previous" ? "ôn tập" : "kiểm tra"}
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                  {questions.map((q, idx) => {
                    const isRight = selectedAnswers[idx] === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        className="p-3 bg-white dark:bg-slate-900 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {idx + 1}. {q.promptVi}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            Đáp án đúng:{" "}
                            <strong className="text-emerald-700 dark:text-emerald-400">
                              {q.options[q.correctIndex]}
                            </strong>
                            {!isRight && typeof selectedAnswers[idx] === "number" && (
                              <span className="text-red-600 dark:text-red-400">
                                {" "}
                                (Bạn chọn: {q.options[selectedAnswers[idx]]})
                              </span>
                            )}
                          </p>
                        </div>
                        {isRight ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-4 sm:px-6 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {step === "summary" && activeTab === "today" && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                Để sau
              </button>
              <button
                type="button"
                onClick={startTodayQuiz}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-[0_8px_20px_-6px_rgba(16,185,129,0.5)] cursor-pointer transition-all whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Kiểm tra tổng kết (10 câu)</span>
                <span className="hidden sm:inline">Làm bài kiểm tra tổng kết (10 câu)</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </>
          )}

          {step === "summary" && activeTab === "previous" && (
            <>
              <button
                type="button"
                onClick={() => startPreviousQuiz(true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700 hover:bg-indigo-100 cursor-pointer shrink-0"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Nghe câu thoại (8 câu)</span>
              </button>
              <button
                type="button"
                onClick={() => startPreviousQuiz(false)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 shadow-[0_8px_20px_-6px_rgba(79,70,229,0.45)] cursor-pointer transition-all whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Luyện lại bài hôm trước (12 câu)</span>
                <span className="hidden sm:inline">
                  Luyện lại toàn bộ bài hôm trước (12 câu)
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </>
          )}

          {step === "quiz" && (
            <>
              <button
                type="button"
                onClick={() => {
                  stopAudioPlayback();
                  setStep("summary");
                }}
                className="min-h-[42px] px-4 py-2 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
              >
                Về tổng kết
              </button>
              <button
                type="button"
                disabled={!quizSubmittedForCurrent}
                onClick={handleNextQuestion}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap"
              >
                <span>
                  {currentIdx < questions.length - 1
                    ? "Câu tiếp theo"
                    : "Xem kết quả"}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {step === "result" && (
            <>
              <button
                type="button"
                onClick={handleRestartCurrentQuiz}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm đề mới</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAudioPlayback();
                  setStep("summary");
                  onClose();
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Hoàn tất</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
