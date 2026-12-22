import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  Flag,
  Headphones,
  Loader2,
  Lock,
  Mic,
  RotateCcw,
  Square,
  Timer,
  Volume2,
  XCircle,
} from "lucide-react";
import {
  EXAM_PARTS_META,
  EXAMS_PER_LEVEL,
  generateExamPaper,
  generateLevelUpExamPaper,
  generateMockExamPaper,
  generateRemedialExamPaper,
  getRecommendedMockMinutes,
  QUESTIONS_PER_EXAM,
} from "../data/examGenerator";
import { useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import {
  ExamAttemptRecord,
  ExamPaper,
  ExamPartId,
  ExamQuestion,
  HSKLevel,
  SpeakingEvaluation,
  VocabWord,
} from "../types/hsk";
import {
  buildAudioDataUrl,
  checkLocalMeaningMatch,
  extractHanziChars,
  normalizeHanzi,
  normalizeVietnamese,
  playChineseSentenceAsync,
  speakChinese,
  stopChineseSpeech,
} from "../utils/chineseHelpers";
import { evaluateSpeakingWithRetry } from "../utils/speakingApi";
import {
  computeHskXpProgression,
  getPendingRemedialParts,
  LEVEL_UP_PASS_PERCENT,
  LEVEL_UP_PASS_RATIO,
  REMEDIAL_PASS_PERCENT,
  REMEDIAL_PASS_RATIO,
} from "../utils/levelSystem";
import LockedPreviewBanner from "./LockedPreviewBanner";
import MicErrorBanner from "./MicErrorBanner";
import PronunciationCorrectionPanel from "./PronunciationCorrectionPanel";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

interface ExamModuleProps {
  selectedLevel: HSKLevel;
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  totalXp?: number;
  onOpenLevelUpExam?: (level: HSKLevel, mode?: "levelup" | "remedial") => void;
  words: VocabWord[];
  examAttempts: Record<string, ExamAttemptRecord>;
  onSaveExamAttempt: (attempt: ExamAttemptRecord) => void;
  onAdvanceToLevel?: (level: HSKLevel) => void;
  openLevelUpRequest?: {
    level: HSKLevel;
    mode?: "levelup" | "remedial";
    nonce: number;
  } | null;
}

function checkVietnameseTranslationMatch(
  userInput: string,
  expectedMeaning: string,
  acceptable: string[] = []
): boolean {
  const userNorm = normalizeVietnamese(userInput);
  if (!userNorm || userNorm.length < 2) return false;

  const targets = [expectedMeaning, ...acceptable].filter(Boolean);
  for (const target of targets) {
    if (checkLocalMeaningMatch(userInput, target)) {
      return true;
    }
    const targetTokens = normalizeVietnamese(target)
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const userTokens = new Set(userNorm.split(/\s+/).filter((t) => t.length >= 2));
    if (targetTokens.length > 0) {
      let hit = 0;
      for (const tok of targetTokens) {
        if (userTokens.has(tok)) hit++;
      }
      if (hit / targetTokens.length >= 0.55) {
        return true;
      }
    }
  }
  return false;
}

function makeAttemptSeed(): number {
  return ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1;
}

export default function ExamModule({
  selectedLevel,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  totalXp = 0,
  onOpenLevelUpExam,
  words,
  examAttempts,
  onSaveExamAttempt,
  onAdvanceToLevel,
  openLevelUpRequest,
}: ExamModuleProps) {
  const theme = useActiveAchievementTheme();
  const [activeExamSelection, setActiveExamSelection] = useState<
    number | "levelup" | "remedial" | "mock" | null
  >(null);
  const [activePaperState, setActivePaperState] = useState<ExamPaper | null>(null);
  const [activePart, setActivePart] = useState<ExamPartId>("vocab");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [speakingEvals, setSpeakingEvals] = useState<
    Record<string, SpeakingEvaluation>
  >({});
  const [speakingScores, setSpeakingScores] = useState<Record<string, number>>({});
  const [showPassagePinyin, setShowPassagePinyin] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [onlyShowWrong, setOnlyShowWrong] = useState(false);
  const [selectedMockMinutes, setSelectedMockMinutes] = useState<number>(() =>
    getRecommendedMockMinutes(selectedLevel)
  );
  const [mockDurationSeconds, setMockDurationSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [autoSubmittedByTimeout, setAutoSubmittedByTimeout] = useState(false);
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<Record<string, boolean>>({});
  const [playingDialogueId, setPlayingDialogueId] = useState<string | null>(null);
  const [mp3Progress, setMp3Progress] = useState<number>(0);
  const mp3AudioRef = useRef<HTMLAudioElement | null>(null);
  const mp3ActiveUrlRef = useRef<string | null>(null);
  const mp3ClipBoundsRef = useRef<{ start: number; end: number; ownerId: string } | null>(null);
  const mp3StopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialogueAbortRef = useRef<{ aborted: boolean; stopCurrent?: () => void } | null>(null);
  const lastHandledNonceRef = useRef<number | null>(null);
  const handleSubmitExamRef = useRef<(timedOut?: boolean) => void>(() => {});

  const stopMp3Segment = () => {
    if (mp3StopTimerRef.current) {
      clearTimeout(mp3StopTimerRef.current);
      mp3StopTimerRef.current = null;
    }
    mp3ClipBoundsRef.current = null;
    const audio = mp3AudioRef.current;
    if (audio) {
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
      } catch {
        // ignore
      }
    }
    setMp3Progress(0);
  };

  const stopDialoguePlayback = () => {
    stopMp3Segment();
    if (dialogueAbortRef.current) {
      dialogueAbortRef.current.aborted = true;
      dialogueAbortRef.current.stopCurrent?.();
      dialogueAbortRef.current = null;
    }
    stopChineseSpeech();
    setPlayingDialogueId(null);
  };

  useEffect(() => {
    return () => {
      if (mp3StopTimerRef.current) {
        clearTimeout(mp3StopTimerRef.current);
        mp3StopTimerRef.current = null;
      }
      if (mp3AudioRef.current) {
        try {
          mp3AudioRef.current.pause();
        } catch {
          // ignore
        }
        mp3AudioRef.current = null;
      }
      if (dialogueAbortRef.current) {
        dialogueAbortRef.current.aborted = true;
        dialogueAbortRef.current.stopCurrent?.();
      }
    };
  }, []);

  const playMp3Segment = (params: {
    ownerId: string;
    url: string;
    startSec: number;
    endSec: number;
    rate?: number;
    onFallback?: () => void;
  }): boolean => {
    const { ownerId, url, startSec, endSec, rate = 0.95, onFallback } = params;
    if (typeof window === "undefined" || !url || !(endSec > startSec)) return false;

    stopDialoguePlayback();

    const safeRate = Math.min(1.2, Math.max(0.65, rate));
    const safeStart = Math.max(0, startSec);
    const safeEnd = Math.max(safeStart + 0.5, endSec);
    const durationSec = safeEnd - safeStart;

    let audio = mp3AudioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.preload = "auto";
      mp3AudioRef.current = audio;
    }

    const applyPreservePitch = (el: HTMLAudioElement) => {
      const ext = el as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      ext.preservesPitch = true;
      ext.mozPreservesPitch = true;
      ext.webkitPreservesPitch = true;
    };

    const finishClip = () => {
      if (mp3ClipBoundsRef.current?.ownerId === ownerId) {
        stopMp3Segment();
        setPlayingDialogueId((prev) => (prev === ownerId ? null : prev));
      }
    };

    mp3ClipBoundsRef.current = { start: safeStart, end: safeEnd, ownerId };
    setPlayingDialogueId(ownerId);
    setMp3Progress(0);

    let failed = false;
    const handleFailure = () => {
      if (failed) return;
      failed = true;
      stopMp3Segment();
      setPlayingDialogueId((prev) => (prev === ownerId ? null : prev));
      onFallback?.();
    };

    audio.onerror = handleFailure;
    audio.onended = finishClip;
    audio.ontimeupdate = () => {
      const bounds = mp3ClipBoundsRef.current;
      if (!bounds || bounds.ownerId !== ownerId || !audio) return;
      const cur = audio.currentTime;
      const pct = Math.min(100, Math.max(0, ((cur - bounds.start) / Math.max(0.1, bounds.end - bounds.start)) * 100));
      setMp3Progress(pct);
      if (cur >= bounds.end - 0.04) {
        finishClip();
      }
    };

    const beginAtStart = () => {
      if (!audio || mp3ClipBoundsRef.current?.ownerId !== ownerId) return;
      try {
        applyPreservePitch(audio);
        audio.playbackRate = safeRate;
        audio.currentTime = safeStart;
      } catch {
        // Retry once metadata finishes loading
      }
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        void p.catch(() => handleFailure());
      }
      if (mp3StopTimerRef.current) clearTimeout(mp3StopTimerRef.current);
      mp3StopTimerRef.current = setTimeout(
        finishClip,
        Math.ceil((durationSec / safeRate) * 1000) + 1600
      );
    };

    if (mp3ActiveUrlRef.current !== url || audio.readyState < 1) {
      mp3ActiveUrlRef.current = url;
      audio.src = url;
      audio.load();
      audio.onloadedmetadata = () => {
        audio!.onloadedmetadata = null;
        beginAtStart();
      };
    } else {
      beginAtStart();
    }
    return true;
  };

  const playQuestionDialogue = async (q: ExamQuestion, rate = 0.92, forceTts = false) => {
    if (playingDialogueId === q.id && rate === 0.92 && !forceTts) {
      stopDialoguePlayback();
      return;
    }

    // Prefer authentic native MP3 slice when available
    if (
      !forceTts &&
      q.audioUrl &&
      typeof q.audioStartSec === "number" &&
      typeof q.audioEndSec === "number" &&
      q.audioEndSec > q.audioStartSec
    ) {
      const mp3Rate = rate <= 0.78 ? 0.78 : rate >= 0.95 ? 1.0 : 0.92;
      const started = playMp3Segment({
        ownerId: q.id,
        url: q.audioUrl,
        startSec: q.audioStartSec,
        endSec: q.audioEndSec,
        rate: mp3Rate,
        onFallback: () => {
          void playQuestionDialogue(q, Math.min(rate, 0.85), true);
        },
      });
      if (started) return;
    }

    stopDialoguePlayback();

    const linesToPlay =
      q.audioReplayScript && q.audioReplayScript.length > 0 && q.audioText?.includes(" ")
        ? q.audioReplayScript
        : [{ speaker: q.audioSpeakerLabel || "Người nói", hanzi: q.audioText || q.promptHanzi || "", pinyin: "", meaning: "" }];

    const validLines = linesToPlay.filter((l) => l.hanzi.trim().length > 0);
    if (validLines.length === 0) return;

    const token = { aborted: false, stopCurrent: undefined as (() => void) | undefined };
    dialogueAbortRef.current = token;
    setPlayingDialogueId(q.id);

    try {
      for (let i = 0; i < validLines.length; i++) {
        if (token.aborted) break;
        const line = validLines[i];
        const voiceId = validLines.length > 1
          ? i % 2 === 0
            ? "female_gentle"
            : "male_warm"
          : undefined;
        const ctrl = playChineseSentenceAsync({
          text: line.hanzi,
          rate: Math.min(rate, 0.9),
          voiceId,
        });
        token.stopCurrent = ctrl.stop;
        await ctrl.finished;
        if (token.aborted) break;
        if (i < validLines.length - 1) {
          await new Promise((r) => setTimeout(r, 420));
        }
      }
    } finally {
      if (dialogueAbortRef.current === token) {
        dialogueAbortRef.current = null;
        setPlayingDialogueId(null);
      }
    }
  };

  const hskXp = useMemo(
    () => computeHskXpProgression(totalXp, selectedLevel),
    [totalXp, selectedLevel]
  );

  const pendingRemedialSelected = useMemo(
    () => getPendingRemedialParts(selectedLevel, { examAttempts }),
    [selectedLevel, examAttempts]
  );

  const prevPendingRemedial = useMemo(
    () =>
      selectedLevel > 1
        ? getPendingRemedialParts((selectedLevel - 1) as HSKLevel, { examAttempts })
        : [],
    [selectedLevel, examAttempts]
  );

  // Elapsed timer in seconds while exam is open
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    if (activeExamSelection === null || submitted) return;
    const id = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [activeExamSelection, submitted]);

  // Real-time countdown timer in Mock Exam Mode
  const isMockExamActive = Boolean(activePaperState?.isMockExam);
  useEffect(() => {
    if (activeExamSelection === null || !isMockExamActive || submitted) return;
    const id = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [activeExamSelection, isMockExamActive, submitted]);

  // Automatically submit and grade when Mock Exam countdown hits 0
  useEffect(() => {
    if (
      activeExamSelection !== null &&
      isMockExamActive &&
      !submitted &&
      mockDurationSeconds > 0 &&
      remainingSeconds === 0
    ) {
      handleSubmitExamRef.current(true);
    }
  }, [
    activeExamSelection,
    isMockExamActive,
    submitted,
    mockDurationSeconds,
    remainingSeconds,
  ]);

  // Reset open exam when user switches HSK level
  useEffect(() => {
    setActiveExamSelection(null);
    setActivePaperState(null);
    setSubmitted(false);
    setAnswers({});
    setSpeakingEvals({});
    setSpeakingScores({});
    setShowPassagePinyin(selectedLevel <= 3);
    setOnlyShowWrong(false);
    setElapsedSeconds(0);
    setSelectedMockMinutes(getRecommendedMockMinutes(selectedLevel));
    setMockDurationSeconds(0);
    setRemainingSeconds(0);
    setAutoSubmittedByTimeout(false);
    setFlaggedQuestionIds({});
  }, [selectedLevel]);

  const examList = useMemo(() => {
    return Array.from({ length: EXAMS_PER_LEVEL }, (_, idx) =>
      generateExamPaper(selectedLevel, idx + 1, words)
    );
  }, [selectedLevel, words]);

  const levelUpPaper = useMemo(
    () => generateLevelUpExamPaper(selectedLevel, words),
    [selectedLevel, words]
  );

  const remedialPaper = useMemo(() => {
    if (pendingRemedialSelected.length === 0) return null;
    return generateRemedialExamPaper(
      selectedLevel,
      pendingRemedialSelected,
      words
    );
  }, [selectedLevel, pendingRemedialSelected, words]);

  // Auto-open promotion or remedial test when requested from LevelSelectorBar / Profile / HskPracticeHub
  useEffect(() => {
    if (
      !isLevelLocked &&
      openLevelUpRequest &&
      openLevelUpRequest.level === selectedLevel &&
      openLevelUpRequest.nonce !== lastHandledNonceRef.current
    ) {
      lastHandledNonceRef.current = openLevelUpRequest.nonce;
      const attemptSeed = makeAttemptSeed();
      if (openLevelUpRequest.mode === "remedial") {
        if (pendingRemedialSelected.length === 0) return;
        const freshRemedial = generateRemedialExamPaper(
          selectedLevel,
          pendingRemedialSelected,
          words,
          attemptSeed
        );
        setActivePaperState(freshRemedial);
        setActiveExamSelection("remedial");
        setActivePart(freshRemedial.questions[0]?.part || "vocab");
      } else {
        if (!hskXp.xpReached) return;
        const freshLevelUp = generateLevelUpExamPaper(
          selectedLevel,
          words,
          attemptSeed
        );
        setActivePaperState(freshLevelUp);
        setActiveExamSelection("levelup");
        setActivePart("vocab");
      }
      setAnswers({});
      setSpeakingEvals({});
      setSpeakingScores({});
      setShowPassagePinyin(selectedLevel <= 3);
      setSubmitted(false);
      setOnlyShowWrong(false);
      setElapsedSeconds(0);
      setMockDurationSeconds(0);
      setRemainingSeconds(0);
      setAutoSubmittedByTimeout(false);
      setFlaggedQuestionIds({});
    }
  }, [
    openLevelUpRequest,
    selectedLevel,
    isLevelLocked,
    pendingRemedialSelected,
    words,
    hskXp.xpReached,
  ]);

  const activePaper: ExamPaper | null = activePaperState;

  // Mic target tracking (supports both reading aloud Q47-50 AND dictating input for translate/hanzi Qs)
  const [micTargetQuestionId, setMicTargetQuestionId] = useState<string | null>(null);
  const [lastMicQuestionId, setLastMicQuestionId] = useState<string | null>(null);
  const [speakingEvaluatingId, setSpeakingEvaluatingId] = useState<string | null>(null);
  const [micLocalError, setMicLocalError] = useState<string | null>(null);

  const micTargetRef = useRef<{
    question: ExamQuestion | null;
    paper: ExamPaper | null;
  }>({ question: null, paper: null });

  const currentMicQuestion = useMemo(() => {
    if (!activePaper || !micTargetQuestionId) return null;
    return activePaper.questions.find((q) => q.id === micTargetQuestionId) || null;
  }, [activePaper, micTargetQuestionId]);

  micTargetRef.current = {
    question: currentMicQuestion,
    paper: activePaper,
  };

  const handleMicResult = async (payload: {
    transcript: string;
    audioBase64?: string;
    mimeType?: string;
  }) => {
    const { question, paper } = micTargetRef.current;
    if (!question || !paper) return;
    const text = payload.transcript.trim();

    // Case 1: Dictating answer for hanzi_input or translate_input
    if (question.kind === "hanzi_input" || question.kind === "translate_input") {
      if (text) {
        setAnswers((prev) => ({ ...prev, [question.id]: text }));
      }
      setMicTargetQuestionId(null);
      return;
    }

    // Case 2: Speaking_read evaluation (Q47-50)
    const targetHanzi = question.promptHanzi || question.correctAnswer;
    const targetPinyin = question.expectedPinyin || question.promptPinyin || "";
    const userAudioDataUrl = buildAudioDataUrl(payload.audioBase64, payload.mimeType);

    if (!payload.audioBase64 && text && normalizeHanzi(text) === normalizeHanzi(targetHanzi)) {
      const textOnlyEval: SpeakingEvaluation = {
        accuracyScore: 88,
        status: "good",
        spokenHanzi: text,
        spokenPinyin: targetPinyin,
        feedbackVi: "Phát âm khớp tốt qua nhận diện văn bản (chưa kiểm tra thanh điệu qua âm thanh gốc).",
        toneTips: [],
        charComparisons: extractHanziChars(targetHanzi).map((ch) => ({
          char: ch,
          status: "match" as const,
        })),
        userAudioDataUrl,
      };
      setSpeakingEvals((prev) => ({ ...prev, [question.id]: textOnlyEval }));
      setSpeakingScores((prev) => ({ ...prev, [question.id]: 88 }));
      setAnswers((prev) => ({ ...prev, [question.id]: text }));
      setMicTargetQuestionId(null);
      return;
    }

    setSpeakingEvaluatingId(question.id);
    setMicLocalError(null);
    try {
      const ev = await evaluateSpeakingWithRetry({
        level: paper.level,
        targetHanzi,
        targetPinyin,
        targetMeaning: question.contextVi || "",
        spokenText: text,
        audioBase64: payload.audioBase64 || "",
        mimeType: payload.mimeType || "audio/wav",
        userAudioDataUrl,
      });
      setSpeakingEvals((prev) => ({ ...prev, [question.id]: ev }));
      setSpeakingScores((prev) => ({ ...prev, [question.id]: ev.accuracyScore }));
      setAnswers((prev) => ({
        ...prev,
        [question.id]: ev.spokenHanzi || text || "Đã đọc",
      }));
    } catch (err) {
      setMicLocalError(
        err instanceof Error ? err.message : "Lỗi chấm phát âm Micro."
      );
    } finally {
      setSpeakingEvaluatingId(null);
      setMicTargetQuestionId(null);
    }
  };

  const mic = useChineseSpeechInput({
    lang: "zh-CN",
    autoTranscribeOnStop: true,
    onTranscript: (res) => {
      void handleMicResult({
        transcript: res.transcript,
        audioBase64: res.audioBase64,
        mimeType: res.mimeType,
      });
    },
    onEmptyOrError: () => {
      setMicTargetQuestionId(null);
    },
  });

  useEffect(() => {
    if (isLevelLocked) {
      mic.cancel();
      setActiveExamSelection(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLevelLocked]);

  const isQuestionCorrect = (q: ExamQuestion): boolean => {
    if (q.kind === "speaking_read") {
      return (speakingScores[q.id] || 0) >= 75;
    }
    const userVal = (answers[q.id] || "").trim();
    if (!userVal) return false;
    if (q.kind === "mcq") {
      return userVal === q.correctAnswer;
    }
    if (q.kind === "hanzi_input") {
      return normalizeHanzi(userVal) === normalizeHanzi(q.correctAnswer);
    }
    if (q.kind === "translate_input") {
      return checkVietnameseTranslationMatch(
        userVal,
        q.correctAnswer,
        q.acceptableAnswers
      );
    }
    return false;
  };

  const isQuestionAnswered = (q: ExamQuestion): boolean => {
    if (q.kind === "speaking_read") {
      return speakingScores[q.id] !== undefined;
    }
    return Boolean((answers[q.id] || "").trim());
  };

  const startExam = (
    selection: number | "levelup" | "remedial" | "mock",
    overrideMockMinutes?: number
  ) => {
    if (isLevelLocked) return;
    if (selection === "levelup" && !hskXp.xpReached) return;

    const attemptSeed = makeAttemptSeed();
    const mockMinutes = overrideMockMinutes ?? selectedMockMinutes;
    let freshPaper: ExamPaper;
    if (selection === "mock") {
      freshPaper = generateMockExamPaper(
        selectedLevel,
        words,
        mockMinutes,
        attemptSeed
      );
    } else if (selection === "remedial") {
      const targetParts =
        pendingRemedialSelected.length > 0
          ? pendingRemedialSelected
          : activePaperState?.targetParts || [];
      if (targetParts.length === 0) return;
      freshPaper = generateRemedialExamPaper(
        selectedLevel,
        targetParts,
        words,
        attemptSeed
      );
    } else if (selection === "levelup") {
      freshPaper = generateLevelUpExamPaper(selectedLevel, words, attemptSeed);
    } else {
      freshPaper = generateExamPaper(selectedLevel, selection, words, attemptSeed);
    }

    mic.cancel();
    stopDialoguePlayback();
    setMicTargetQuestionId(null);
    setMicLocalError(null);
    setActivePaperState(freshPaper);
    setActiveExamSelection(selection);
    setActivePart(freshPaper.questions[0]?.part || "vocab");
    setAnswers({});
    setSpeakingEvals({});
    setSpeakingScores({});
    setShowPassagePinyin(freshPaper.level <= 3);
    setSubmitted(false);
    setOnlyShowWrong(false);
    setElapsedSeconds(0);
    setAutoSubmittedByTimeout(false);
    setFlaggedQuestionIds({});
    if (selection === "mock") {
      const totalSecs = mockMinutes * 60;
      setMockDurationSeconds(totalSecs);
      setRemainingSeconds(totalSecs);
    } else {
      setMockDurationSeconds(0);
      setRemainingSeconds(0);
    }
  };

  const handleSubmitExam = (timedOut = false) => {
    if (!activePaper || isLevelLocked || submitted) return;
    mic.cancel();
    stopDialoguePlayback();
    setAutoSubmittedByTimeout(timedOut);
    setSubmitted(true);

    const partScores: Record<ExamPartId, { correct: number; total: number }> = {
      vocab: { correct: 0, total: 0 },
      translate: { correct: 0, total: 0 },
      write_hanzi: { correct: 0, total: 0 },
      dialogue: { correct: 0, total: 0 },
      reading: { correct: 0, total: 0 },
      listening_dialogue: { correct: 0, total: 0 },
    };

    let totalCorrect = 0;
    for (const q of activePaper.questions) {
      partScores[q.part].total += 1;
      if (isQuestionCorrect(q)) {
        partScores[q.part].correct += 1;
        totalCorrect += 1;
      }
    }

    const existing = examAttempts[activePaper.id];
    const mergedPartScores: Record<ExamPartId, { correct: number; total: number }> = {
      vocab: { correct: 0, total: 0 },
      translate: { correct: 0, total: 0 },
      write_hanzi: { correct: 0, total: 0 },
      dialogue: { correct: 0, total: 0 },
      reading: { correct: 0, total: 0 },
      listening_dialogue: { correct: 0, total: 0 },
    };

    if (activePaper.isRemedialExam || activePaper.isLevelUpExam) {
      const partIds: ExamPartId[] = [
        "vocab",
        "translate",
        "write_hanzi",
        "dialogue",
        "reading",
        "listening_dialogue",
      ];
      for (const p of partIds) {
        const curr = partScores[p];
        const prev = existing?.partScores?.[p];
        if (prev && prev.total > 0 && prev.correct >= prev.total) {
          mergedPartScores[p] = prev;
        } else if (curr.total > 0) {
          const prevRatio = prev && prev.total > 0 ? prev.correct / prev.total : -1;
          const currRatio = curr.correct / curr.total;
          mergedPartScores[p] = currRatio >= prevRatio ? curr : prev!;
        } else if (prev) {
          mergedPartScores[p] = prev;
        }
      }
    } else {
      Object.assign(mergedPartScores, partScores);
    }

    onSaveExamAttempt({
      examId: activePaper.id,
      level: activePaper.level,
      examNumber: activePaper.examNumber,
      bestScore: activePaper.isRemedialExam
        ? totalCorrect
        : Math.max(existing?.bestScore || 0, totalCorrect),
      totalQuestions: activePaper.questions.length,
      lastAttemptAt: new Date().toISOString(),
      partScores: mergedPartScores,
    });
  };
  handleSubmitExamRef.current = handleSubmitExam;

  const toggleFlagQuestion = (questionId: string) => {
    setFlaggedQuestionIds((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const jumpToQuestion = (q: ExamQuestion) => {
    setActivePart(q.part);
    requestAnimationFrame(() => {
      document
        .getElementById(`exam-q-${q.number}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const formatDuration = (secs: number) => {
    const safeSecs = Math.max(0, Math.floor(secs));
    const mins = Math.floor(safeSecs / 60);
    const rem = safeSecs % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  // =========================================================
  // LOBBY VIEW: LEVEL-UP GATE EXAM + 10 EXAMS FOR SELECTED HSK
  // =========================================================
  if (!activePaper) {
    const completedCount = examList.filter((ex) => Boolean(examAttempts[ex.id])).length;
    const levelUpRecord = examAttempts[levelUpPaper.id];
    const levelUpBestPct =
      levelUpRecord && levelUpRecord.totalQuestions > 0
        ? Math.round((levelUpRecord.bestScore / levelUpRecord.totalQuestions) * 100)
        : null;
    const levelUpPassed = Boolean(
      levelUpRecord &&
        levelUpRecord.totalQuestions > 0 &&
        levelUpRecord.bestScore / levelUpRecord.totalQuestions >= LEVEL_UP_PASS_RATIO
    );
    const levelUpRequiredScore = Math.ceil(
      levelUpPaper.questions.length * LEVEL_UP_PASS_RATIO
    );
    const standardMockMinutes = getRecommendedMockMinutes(selectedLevel);
    const mockDurationPresets = [standardMockMinutes, 30, 15];
    const mockRecord = examAttempts[`mock-hsk${selectedLevel}`];
    const mockBest300 =
      mockRecord && mockRecord.totalQuestions > 0
        ? Math.round((mockRecord.bestScore / mockRecord.totalQuestions) * 300)
        : null;
    const mockBestPassed = mockBest300 !== null && mockBest300 >= 180;

    return (
      <div className="space-y-4 sm:space-y-6">
        {isLevelLocked && (
          <LockedPreviewBanner
            lockedLevel={selectedLevel}
            maxUnlockedLevel={maxUnlockedLevel}
            featureDescription="làm bài kiểm tra hay thi lên cấp"
            onOpenLevelUpExam={onOpenLevelUpExam}
          />
        )}

        {/* Alert if previous level remedial parts block HSK L+1 */}
        {!isLevelLocked && prevPendingRemedial.length > 0 && onOpenLevelUpExam && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm">
                <p className="font-bold text-amber-950 dark:text-amber-200">
                  Cần hoàn tất 100% mục thi bổ sung của HSK {selectedLevel - 1} để mở khóa HSK {Math.min(9, selectedLevel + 1)}
                </p>
                <p className="text-amber-900 dark:text-amber-300">
                  Mục chưa đạt 100% ở HSK {selectedLevel - 1}:{" "}
                  <strong>
                    {prevPendingRemedial
                      .map((p) => EXAM_PARTS_META.find((m) => m.id === p)?.shortLabel || p)
                      .join(", ")}
                  </strong>
                  .
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenLevelUpExam((selectedLevel - 1) as HSKLevel, "remedial")}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Thi bổ sung HSK {selectedLevel - 1}</span>
            </button>
          </div>
        )}

        {/* Remedial Exam Card if current level has unpassed parts (< 100%) */}
        {!isLevelLocked && remedialPaper && pendingRemedialSelected.length > 0 && (
          <section
            aria-label="Bài thi bổ sung HSK"
            className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-gradient-to-br from-amber-50 via-white to-orange-50/50 dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900 p-4 sm:p-6 space-y-3"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4" />
                    Thi bổ sung các mục chưa đạt 100%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                    {remedialPaper.questions.length} câu (
                    {pendingRemedialSelected.length} mục)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                    Bắt buộc đạt {REMEDIAL_PASS_PERCENT}% ({remedialPaper.questions.length}/
                    {remedialPaper.questions.length})
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {remedialPaper.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {remedialPaper.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => startExam("remedial")}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>Làm bài thi bổ sung (100%)</span>
              </button>
            </div>
          </section>
        )}

        {/* Featured Promotion Gate Exam Card */}
        <section
          aria-label="Bài test lên cấp HSK"
          className={`rounded-2xl border p-4 sm:p-6 space-y-4 ${
            levelUpPassed
              ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70"
              : "bg-gradient-to-br from-violet-50 via-white to-red-50/40 dark:from-violet-950/40 dark:via-slate-900 dark:to-slate-900 border-violet-200 dark:border-violet-800/60"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-[#5B35F5] dark:text-violet-400">
                  <Award className="w-4 h-4" />
                  Bài test bắt buộc để lên cấp
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                  {levelUpPaper.questions.length} câu ({EXAM_PARTS_META.length} kỹ năng)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                  Đạt ≥ {LEVEL_UP_PASS_PERCENT}% ({levelUpRequiredScore}/
                  {levelUpPaper.questions.length} câu)
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {levelUpPaper.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                {levelUpPaper.description}
              </p>

              {!isLevelLocked && !hskXp.xpReached && (
                <div className="mt-2 pt-2 space-y-1.5 max-w-md">
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span className="text-slate-600 dark:text-slate-300">
                      Điều kiện mở bài thi: Đủ {hskXp.targetXp.toLocaleString("vi-VN")} XP
                    </span>
                    <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                      {totalXp.toLocaleString("vi-VN")} / {hskXp.targetXp.toLocaleString("vi-VN")} XP ({hskXp.progressPct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#5B35F5] to-red-600 rounded-full transition-all duration-300"
                      style={{ width: `${hskXp.progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!isLevelLocked &&
                levelUpPassed &&
                selectedLevel < 9 &&
                selectedLevel + 1 <= maxUnlockedLevel &&
                onAdvanceToLevel && (
                <button
                    type="button"
                    onClick={() => onAdvanceToLevel((selectedLevel + 1) as HSKLevel)}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Chuyển sang HSK {selectedLevel + 1}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              <button
                type="button"
                disabled={isLevelLocked || !hskXp.xpReached}
                onClick={() => startExam("levelup")}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {isLevelLocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Cần qua HSK {Math.max(1, selectedLevel - 1)}</span>
                  </>
                ) : !hskXp.xpReached ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>
                      Thiếu {hskXp.remainingXp.toLocaleString("vi-VN")} XP để mở thi
                    </span>
                  </>
                ) : (
                  <>
                    <FileCheck2 className="w-4 h-4" />
                    <span>
                      {levelUpRecord
                        ? levelUpPassed
                          ? "Thi lại bài lên cấp"
                          : "Thử lại bài lên cấp"
                        : "Làm bài test lên cấp"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Cấu trúc {levelUpPaper.questions.length} câu: Từ vựng (4) · Dịch nghĩa (4) · Viết chữ Hán (4) · Giao tiếp (4) · Đọc &amp; Micro (4) · Nghe thoại (4)
            </span>
            {levelUpRecord ? (
              <span
                className={`inline-flex items-center gap-1.5 font-semibold font-mono-tabular ${
                  levelUpPassed
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {levelUpPassed ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  Cao nhất: {levelUpRecord.bestScore}/{levelUpRecord.totalQuestions} (
                  {levelUpBestPct}%) ·{" "}
                  {levelUpPassed
                    ? selectedLevel < 9
                      ? pendingRemedialSelected.length > 0
                        ? `Đã đạt ≥ ${LEVEL_UP_PASS_PERCENT}% (còn ${pendingRemedialSelected.length} mục thi bổ sung để giữ đà lên HSK ${Math.min(9, selectedLevel + 2)})`
                        : `Đã mở khóa HSK ${selectedLevel + 1}`
                      : "Đã hoàn tất HSK 9"
                    : `Cần thêm để đạt ≥ ${LEVEL_UP_PASS_PERCENT}%`}
                </span>
              </span>
            ) : (
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {hskXp.xpReached
                  ? `Đã đủ XP — sẵn sàng thi lên cấp HSK ${selectedLevel}`
                  : `Cần đạt đủ ${hskXp.targetXp.toLocaleString("vi-VN")} XP để mở bài test`}
              </span>
            )}
          </div>
        </section>

        {/* Mock Exam Mode Card (Chế độ thi thử mô phỏng HSK thật) */}
        <section
          aria-label="Chế độ thi thử chuẩn HSK"
          className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900 p-4 sm:p-6 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-400">
                  <Timer className="w-4 h-4" />
                  Chế độ thi thử (Mock Exam)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                  {QUESTIONS_PER_EXAM} câu chuẩn HSK {selectedLevel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-indigo-300">
                  Thang điểm 300 (Đạt ≥ 180)
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Thi thử chuẩn HSK {selectedLevel} có đếm ngược thời gian thực
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                Mô phỏng đầy đủ 3 khối năng lực HSK thật (Nghe hiểu 100đ · Đọc hiểu &amp; Từ vựng 100đ · Viết &amp; Diễn đạt 100đ). Hệ thống tự động thu bài khi hết giờ và mở đáp án kèm giải thích chi tiết ngay sau khi kết thúc.
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
              <div className="inline-flex flex-wrap items-center gap-1.5 bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
                {mockDurationPresets.map((mins, idx) => {
                  const isActivePreset = selectedMockMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSelectedMockMinutes(mins)}
                      className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold font-mono-tabular rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isActivePreset
                          ? "bg-indigo-700 text-white"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {idx === 0 ? `Chuẩn ${mins}p` : `${mins} phút`}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={isLevelLocked}
                onClick={() => startExam("mock", selectedMockMinutes)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {isLevelLocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Cần qua HSK {Math.max(1, selectedLevel - 1)}</span>
                  </>
                ) : (
                  <>
                    <Timer className="w-4 h-4" />
                    <span>Bắt đầu thi thử ({selectedMockMinutes} phút)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-indigo-200/70 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Cấu trúc 60 câu · Tự động thu bài khi 00:00 · Hỗ trợ đánh dấu câu cần xem lại
            </span>
            {mockRecord && mockBest300 !== null ? (
              <span
                className={`inline-flex items-center gap-1.5 font-semibold font-mono-tabular ${
                  mockBestPassed
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {mockBestPassed ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0" />
                )}
                <span>
                  Cao nhất: {mockBest300}/300 điểm ({mockRecord.bestScore}/
                  {mockRecord.totalQuestions} câu)
                </span>
              </span>
            ) : (
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Chưa có lượt thi thử HSK {selectedLevel}
              </span>
            )}
          </div>
        </section>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Bộ 10 đề kiểm tra tổng hợp HSK {selectedLevel} (Mỗi đề {QUESTIONS_PER_EXAM} câu)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Mỗi lần bấm vào đề, hệ thống sẽ tạo tổ hợp câu hỏi &amp; bài đọc ngẫu nhiên mới. Cấu trúc {EXAM_PARTS_META.length} phần: Từ vựng (10) · Dịch nghĩa (10) · Viết chữ Hán (10) · Giao tiếp (10) · Đọc hiểu &amp; Đọc câu (10) · Nghe câu thoại chọn câu đúng (10).
            </p>
          </div>
          <div className="text-xs font-mono-tabular text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 shrink-0 self-start sm:self-auto">
            Đã hoàn thành:{" "}
            <strong className="text-red-700 dark:text-red-400">
              {completedCount}/{EXAMS_PER_LEVEL}
            </strong>{" "}
            đề HSK {selectedLevel}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {examList.map((paper) => {
            const record = examAttempts[paper.id];
            const bestPct = record
              ? Math.round((record.bestScore / record.totalQuestions) * 100)
              : null;

            return (
              <div
                key={paper.id}
                className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 ${theme.hoverBorderClass} transition-colors`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                        HSK {paper.level}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {QUESTIONS_PER_EXAM} câu hỏi
                      </span>
                    </div>
                    {record ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Cao nhất: {record.bestScore}/{record.totalQuestions} ({bestPct}%)
                      </span>
                    ) : (
                      <span>Chưa làm</span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {paper.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Đề thi trộn câu hỏi ngẫu nhiên mỗi lượt làm bài (Từ vựng, Dịch nghĩa, Viết chữ Hán, Giao tiếp, Đọc hiểu &amp; Nghe câu thoại).
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Từ vựng · Dịch · Viết · Giao tiếp · Đọc · Nghe thoại
                  </span>
                  <button
                    type="button"
                    disabled={isLevelLocked}
                    onClick={() => startExam(paper.examNumber)}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-red-700 hover:bg-red-700 dark:hover:bg-red-800 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isLevelLocked ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Cần qua HSK {Math.max(1, selectedLevel - 1)}</span>
                      </>
                    ) : (
                      <>
                        {record ? "Làm lại đề này" : "Bắt đầu làm bài"}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================
  // ACTIVE EXAM VIEW
  // =========================================================
  const safeQuestions = Array.isArray(activePaper?.questions)
    ? activePaper.questions
    : [];
  const visibleParts = EXAM_PARTS_META.filter((pm) =>
    safeQuestions.some((q) => q.part === pm.id)
  );
  const totalPaperQuestions = safeQuestions.length;
  const answeredCount = safeQuestions.filter(isQuestionAnswered).length;
  const activePartAllQuestions = safeQuestions.filter(
    (q) => q.part === activePart
  );
  const partQuestions = activePartAllQuestions.filter((q) => {
    if (submitted && onlyShowWrong) {
      return !isQuestionCorrect(q);
    }
    return true;
  });

  const activePartIdx = visibleParts.findIndex((p) => p.id === activePart);
  const activePartMeta =
    visibleParts[activePartIdx] ||
    EXAM_PARTS_META.find((p) => p.id === activePart) ||
    EXAM_PARTS_META[0];

  const totalCorrect = submitted
    ? safeQuestions.filter(isQuestionCorrect).length
    : 0;
  const scorePercent =
    totalPaperQuestions > 0
      ? Math.round((totalCorrect / totalPaperQuestions) * 100)
      : 0;
  const passThreshold =
    activePaper.passPercentage ||
    (activePaper.isRemedialExam ? REMEDIAL_PASS_PERCENT : LEVEL_UP_PASS_PERCENT);
  const passedLevelUpExam = Boolean(
    submitted &&
      activePaper.isLevelUpExam &&
      totalPaperQuestions > 0 &&
      totalCorrect / totalPaperQuestions >= LEVEL_UP_PASS_RATIO
  );
  const passedRemedialExam = Boolean(
    submitted &&
      activePaper.isRemedialExam &&
      totalPaperQuestions > 0 &&
      totalCorrect / totalPaperQuestions >= REMEDIAL_PASS_RATIO
  );

  // Simulated official HSK 300-point scale (100 Listening + 100 Reading/Vocab + 100 Writing/Expression)
  const computeSectionBand = (partIds: ExamPartId[]) => {
    const sectionQs = safeQuestions.filter((q) => partIds.includes(q.part));
    const right = submitted ? sectionQs.filter(isQuestionCorrect).length : 0;
    const score =
      sectionQs.length > 0 ? Math.round((right / sectionQs.length) * 100) : 0;
    return { correct: right, total: sectionQs.length, score };
  };
  const mockListeningBand = computeSectionBand(["listening_dialogue"]);
  const mockReadingBand = computeSectionBand(["reading", "vocab"]);
  const mockWritingBand = computeSectionBand(["write_hanzi", "translate", "dialogue"]);
  const mockHsk300Total =
    mockListeningBand.score + mockReadingBand.score + mockWritingBand.score;
  const passedMockExam = Boolean(activePaper.isMockExam && submitted && mockHsk300Total >= 180);

  const firstUnansweredQuestion = submitted
    ? null
    : safeQuestions.find((q) => !isQuestionAnswered(q)) || null;

  const flaggedCount = Object.values(flaggedQuestionIds).filter(Boolean).length;
  const isMockUrgent = Boolean(
    activePaper.isMockExam && !submitted && remainingSeconds <= 60
  );
  const isMockWarning = Boolean(
    activePaper.isMockExam && !submitted && remainingSeconds > 60 && remainingSeconds <= 300
  );

  const readingMcqNumbers = safeQuestions
    .filter((q) => q.part === "reading" && q.kind === "mcq")
    .map((q) => q.number);
  const readingRangeLabel =
    readingMcqNumbers.length > 0
      ? `Câu ${readingMcqNumbers[0]}–${readingMcqNumbers[readingMcqNumbers.length - 1]}`
      : "Phần đọc hiểu";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Exam Control Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            type="button"
            onClick={() => {
              mic.cancel();
              setActiveExamSelection(null);
              setActivePaperState(null);
            }}
            className="min-h-[42px] sm:min-h-0 self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Danh sách đề HSK {activePaper.level}
          </button>
          <div>
            <h2 className="text-sm sm:text-lg font-bold text-slate-900 dark:text-white">
              {activePaper.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              HSK {activePaper.level} · Đã trả lời{" "}
              <strong className="font-mono-tabular text-slate-800 dark:text-slate-200">
                {answeredCount}/{totalPaperQuestions}
              </strong>{" "}
              câu
              {activePaper.isMockExam
                ? ` · Thi thử ${activePaper.mockDurationMinutes || selectedMockMinutes} phút (Đạt ≥ 180/300)`
                : activePaper.isRemedialExam
                  ? ` · Cần đạt ${passThreshold}% các mục thi bổ sung`
                  : activePaper.isLevelUpExam
                    ? ` · Cần đạt ≥ ${passThreshold}% để lên cấp`
                    : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activePaper.isMockExam && !submitted ? (
            <div
              role="timer"
              aria-live="polite"
              className={`min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono-tabular font-semibold rounded-lg border ${
                isMockUrgent
                  ? "bg-red-50 dark:bg-red-950/50 border-red-400 dark:border-red-700 text-red-800 dark:text-red-300"
                  : isMockWarning
                    ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300"
                    : "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-700 text-indigo-800 dark:text-indigo-300"
              }`}
            >
              {isMockUrgent ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Timer className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {isMockUrgent
                  ? `Sắp hết giờ · ${formatDuration(remainingSeconds)}`
                  : isMockWarning
                    ? `Còn ít phút · ${formatDuration(remainingSeconds)}`
                    : `Còn lại · ${formatDuration(remainingSeconds)}`}
              </span>
            </div>
          ) : (
            <div className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono-tabular text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
              <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{formatDuration(elapsedSeconds)}</span>
            </div>
          )}

          {!submitted && firstUnansweredQuestion && (
            <button
              type="button"
              onClick={() => jumpToQuestion(firstUnansweredQuestion)}
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <span>Câu {firstUnansweredQuestion.number} chưa làm</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}

          {submitted ? (
            <>
              <button
                type="button"
                onClick={() => setOnlyShowWrong((v) => !v)}
                className={`min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                  onlyShowWrong
                    ? theme.activeTabClass
                    : `bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                }`}
              >
                {onlyShowWrong ? "Đang lọc câu sai" : "Chỉ xem câu sai"}
              </button>
              {(!activePaper.isRemedialExam || !passedRemedialExam) && (
                <button
                  type="button"
                  onClick={() =>
                    startExam(
                      activePaper.isMockExam
                        ? "mock"
                        : activePaper.isRemedialExam
                          ? "remedial"
                          : activePaper.isLevelUpExam
                            ? "levelup"
                            : activePaper.examNumber
                    )
                  }
                  className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {activePaper.isMockExam ? "Thi thử lượt mới" : "Làm lại đề này"}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleSubmitExam(false)}
              className="min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4" />
              Nộp bài &amp; Chấm điểm
            </button>
          )}
        </div>
      </div>

      {/* Submitted Score Breakdown Banner */}
      {submitted && (
        <div
          className={`border rounded-xl p-4 sm:p-5 space-y-4 ${
            activePaper.isMockExam
              ? passedMockExam
                ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
              : activePaper.isRemedialExam
                ? passedRemedialExam
                  ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                  : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
                : activePaper.isLevelUpExam
                  ? passedLevelUpExam
                    ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                    : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
          }`}
        >
          {activePaper.isMockExam && autoSubmittedByTimeout && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                Đã hết thời gian thi thử ({activePaper.mockDurationMinutes || selectedMockMinutes} phút) — hệ thống đã tự động thu bài và chấm điểm.
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                {activePaper.isMockExam
                  ? `Phiếu điểm Thi thử chuẩn HSK ${activePaper.level} · Thang 300 điểm`
                  : activePaper.isRemedialExam
                    ? `Kết quả Thi bổ sung · HSK ${activePaper.level}`
                    : activePaper.isLevelUpExam
                      ? `Kết quả Bài test lên cấp · HSK ${activePaper.level}`
                      : `Kết quả bài kiểm tra · HSK ${activePaper.level}`}
              </p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 font-mono-tabular">
                {activePaper.isMockExam ? (
                  <>
                    {mockHsk300Total}/300 điểm · Đúng {totalCorrect}/{totalPaperQuestions} câu ({scorePercent}%)
                  </>
                ) : (
                  <>
                    Đạt {totalCorrect}/{totalPaperQuestions} câu ({scorePercent}%)
                  </>
                )}
              </h3>
            </div>
            <div className="flex flex-col sm:items-end gap-2">
              {activePaper.isMockExam ? (
                <p
                  className={`text-xs font-semibold sm:text-right max-w-md ${
                    passedMockExam
                      ? "text-emerald-800 dark:text-emerald-300"
                      : "text-amber-900 dark:text-amber-300"
                  }`}
                >
                  {passedMockExam
                    ? `Đạt chuẩn HSK ${activePaper.level} (${mockHsk300Total}/300 ≥ 180 điểm) trong ${formatDuration(elapsedSeconds)}. Xem lại đáp án và giải thích chi tiết từng câu bên dưới.`
                    : `Chưa đạt ngưỡng 180/300 điểm (${mockHsk300Total}/300 · thời gian làm ${formatDuration(elapsedSeconds)}). Bấm “Chỉ xem câu sai” để ôn tập giải thích chi tiết từng câu.`}
                </p>
              ) : activePaper.isRemedialExam ? (
                passedRemedialExam ? (
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 sm:text-right max-w-md">
                    Xuất sắc! Bạn đã hoàn tất 100% toàn bộ mục thi bổ sung của HSK {activePaper.level}. Điều kiện mở bậc HSK tiếp theo đã thông suốt!
                  </p>
                ) : (
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-300 sm:text-right max-w-md">
                    Thi bổ sung yêu cầu đạt 100% ({totalPaperQuestions}/{totalPaperQuestions} câu). Hãy kiểm tra lại câu sai và bấm “Làm lại đề này”.
                  </p>
                )
              ) : activePaper.isLevelUpExam ? (
                passedLevelUpExam ? (
                  <>
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 sm:text-right max-w-md">
                      Chúc mừng! Bạn đã vượt ngưỡng {passThreshold}% và{" "}
                      {activePaper.level < 9
                        ? `chính thức mở khóa HSK ${activePaper.level + 1}!`
                        : "hoàn tất xuất sắc bài kiểm tra HSK 9!"}
                      {totalCorrect < totalPaperQuestions &&
                        activePaper.level < 8 &&
                        ` Lưu ý: Các phần chưa đạt 100% cần thi bổ sung đạt 100% trước khi mở khóa HSK ${activePaper.level + 2}.`}
                    </p>
                    {activePaper.level < 9 &&
                      activePaper.level + 1 <= maxUnlockedLevel &&
                      onAdvanceToLevel && (
                        <button
                          type="button"
                          onClick={() =>
                            onAdvanceToLevel((activePaper.level + 1) as HSKLevel)
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <span>Mở khóa &amp; Chuyển sang HSK {activePaper.level + 1}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </>
                ) : (
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-300 sm:text-right max-w-md">
                    Chưa đạt ngưỡng {passThreshold}% (cần ít nhất{" "}
                    {Math.ceil(totalPaperQuestions * LEVEL_UP_PASS_RATIO)}/
                    {totalPaperQuestions} câu). Hãy xem lại các câu sai và thi lại để mở khóa{" "}
                    {activePaper.level < 9 ? `HSK ${activePaper.level + 1}` : "HSK 9"}.
                  </p>
                )
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md">
                  {scorePercent >= 80
                    ? "Xuất sắc! Bạn đã nắm vững toàn diện các kỹ năng của cấp độ này."
                    : scorePercent >= 60
                      ? "Khá tốt! Hãy xem lại các câu sai bên dưới để củng cố chắc hơn."
                      : "Cần ôn tập thêm từ vựng và mẫu câu. Bấm vào từng câu sai ở bảng bên phải để xem đáp án chuẩn."}
                </p>
              )}
            </div>
          </div>

          {activePaper.isMockExam && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {[
                {
                  label: "Khối Nghe hiểu (Phần 6)",
                  band: mockListeningBand,
                  targetPart: "listening_dialogue" as ExamPartId,
                },
                {
                  label: "Khối Đọc hiểu & Từ vựng (Phần 1 & 5)",
                  band: mockReadingBand,
                  targetPart: "reading" as ExamPartId,
                },
                {
                  label: "Khối Viết & Diễn đạt (Phần 2, 3 & 4)",
                  band: mockWritingBand,
                  targetPart: "write_hanzi" as ExamPartId,
                },
              ].map((block) => (
                <button
                  key={block.label}
                  type="button"
                  onClick={() => setActivePart(block.targetPart)}
                  className="p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-white/90 dark:bg-slate-900/70 hover:border-indigo-400 text-left transition-colors cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {block.label}
                  </p>
                  <div className="flex items-baseline justify-between gap-2 mt-1">
                    <span className="text-lg font-bold font-mono-tabular text-indigo-700 dark:text-indigo-300">
                      {block.band.score}/100
                    </span>
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {block.band.correct}/{block.band.total} câu
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div
            className={`grid gap-2.5 sm:gap-3 ${
              visibleParts.length <= 2
                ? "grid-cols-2"
                : visibleParts.length <= 4
                  ? "grid-cols-2 sm:grid-cols-4"
                  : visibleParts.length === 5
                    ? "grid-cols-2 sm:grid-cols-5"
                    : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
            }`}
          >
            {visibleParts.map((pm) => {
              const pQs = safeQuestions.filter((q) => q.part === pm.id);
              const pRight = pQs.filter(isQuestionCorrect).length;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setActivePart(pm.id)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    activePart === pm.id
                      ? theme.activeSoftClass
                      : `bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                  }`}
                >
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {pm.shortLabel}
                  </p>
                  <p className="text-lg font-bold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                    {pRight}/{pQs.length}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Part Navigation Tabs */}
      <div
        className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex overflow-x-auto no-scrollbar sm:grid gap-1.5 ${
          visibleParts.length === 1
            ? "sm:grid-cols-1"
            : visibleParts.length === 2
              ? "sm:grid-cols-2"
              : visibleParts.length === 3
                ? "sm:grid-cols-3"
                : visibleParts.length === 4
                  ? "sm:grid-cols-4"
                  : visibleParts.length === 5
                    ? "sm:grid-cols-5"
                    : "sm:grid-cols-3 lg:grid-cols-6"
        }`}
      >
        {visibleParts.map((pm) => {
          const isActive = activePart === pm.id;
          const pQs = safeQuestions.filter((q) => q.part === pm.id);
          const pAnswered = pQs.filter(isQuestionAnswered).length;
          return (
            <button
              key={pm.id}
              type="button"
              onClick={() => setActivePart(pm.id)}
              className={`min-h-[42px] sm:min-h-0 py-2 px-3 sm:px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-1.5 shrink-0 ${
                isActive
                  ? theme.activeSolidClass
                  : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
              }`}
            >
              <span className="truncate">{pm.shortLabel}</span>
              <span
                className={`font-mono-tabular text-[11px] shrink-0 ${
                  isActive ? theme.activeSolidSubtextClass : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {pAnswered}/{pQs.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Exam Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Active Part Questions */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {activePartMeta.label}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activePartMeta.desc}
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
              {activePartAllQuestions.length} câu
            </span>
          </div>

          {/* Reading Passage Card (Shown on Part 5) */}
          {activePart === "reading" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                    Đoạn văn đọc hiểu (Dùng cho {readingRangeLabel})
                  </span>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {activePaper.readingPassage.title}
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => speakChinese(activePaper.readingPassage.hanzi, 0.88)}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe đoạn văn
                  </button>
                  <button
                    type="button"
                    onClick={() => speakChinese(activePaper.readingPassage.hanzi, 0.65)}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    0.6x
                  </button>
                  {(submitted || activePaper.level <= 3) && (
                    <button
                      type="button"
                      onClick={() => setShowPassagePinyin((v) => !v)}
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {showPassagePinyin ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {showPassagePinyin ? "Ẩn Pinyin" : "Hiện Pinyin"}
                    </button>
                  )}
                </div>
              </div>

              <p className="font-hanzi text-lg text-slate-900 dark:text-slate-100 leading-loose whitespace-pre-line">
                {activePaper.readingPassage.hanzi}
              </p>

              {(submitted || activePaper.level <= 3) && showPassagePinyin && (
                <p className="text-xs sm:text-sm text-red-700 dark:text-red-400 leading-relaxed whitespace-pre-line">
                  {activePaper.readingPassage.pinyin}
                </p>
              )}

              {submitted && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Bản dịch tham khảo đoạn văn:
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                    {activePaper.readingPassage.meaning}
                  </p>
                </div>
              )}
            </div>
          )}

          {partQuestions.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-emerald-700 dark:text-emerald-400 font-medium">
              Bạn đã làm đúng toàn bộ các câu trong phần này!
            </div>
          ) : (
            partQuestions.map((q) => {
              const userVal = answers[q.id] || "";
              const isCorrect = submitted ? isQuestionCorrect(q) : false;
              const isMicActiveOnThis = micTargetQuestionId === q.id && mic.isListening;
              const isMicBusyOnThis =
                (micTargetQuestionId === q.id && mic.isTranscribing) ||
                speakingEvaluatingId === q.id;
              const qSpeakEval = speakingEvals[q.id];
              const qSpeakScore = speakingScores[q.id];

              return (
                <div
                  key={q.id}
                  id={`exam-q-${q.number}`}
                  className={`bg-white dark:bg-slate-900 border rounded-xl p-4 sm:p-5 space-y-3.5 sm:space-y-4 ${
                    submitted
                      ? isCorrect
                        ? "border-emerald-300 dark:border-emerald-700"
                        : "border-red-300 dark:border-red-700"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {/* Question Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-tabular font-bold text-red-700 dark:text-red-400">
                          Câu {q.number}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.partLabel}</span>
                        {submitted && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                isCorrect
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-red-700 dark:text-red-400"
                              }`}
                            >
                              {isCorrect ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Đúng
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5" />
                                  Sai / Chưa đạt
                                </>
                              )}
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                        {q.promptVi}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {activePaper.isMockExam && !submitted && (
                        <button
                          type="button"
                          onClick={() => toggleFlagQuestion(q.id)}
                          aria-pressed={Boolean(flaggedQuestionIds[q.id])}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                            flaggedQuestionIds[q.id]
                              ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300"
                              : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                          }`}
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>{flaggedQuestionIds[q.id] ? "Đã đánh dấu" : "Đánh dấu"}</span>
                        </button>
                      )}
                      {q.audioText && !q.hidePromptUntilSubmit && (
                        <button
                          type="button"
                          onClick={() => speakChinese(q.audioText!, 0.85)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Nghe
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Audio-First Listening Dialogue Player (Part 6) */}
                  {q.hidePromptUntilSubmit && (() => {
                    const hasNativeMp3 = Boolean(
                      q.audioUrl &&
                        typeof q.audioStartSec === "number" &&
                        typeof q.audioEndSec === "number" &&
                        q.audioEndSec > q.audioStartSec
                    );
                    const isPlayingThis = playingDialogueId === q.id;
                    return (
                      <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/30 p-3.5 sm:p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 text-xs text-teal-950 dark:text-teal-100 font-semibold min-w-0">
                            <Headphones className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                            <span className="truncate">
                              {q.audioSpeakerLabel || "Câu thoại hội thoại"}
                            </span>
                            {hasNativeMp3 && (
                              <span className="text-[10.5px] font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
                                · MP3 bản ngữ
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void playQuestionDialogue(q, hasNativeMp3 ? 1.0 : 0.85)}
                              className={`min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                                isPlayingThis
                                  ? "bg-red-700 text-white"
                                  : "bg-teal-700 hover:bg-teal-800 text-white"
                              }`}
                            >
                              {isPlayingThis ? (
                                <>
                                  <Square className="w-3 h-3 fill-current" />
                                  <span>Dừng nghe</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>{hasNativeMp3 ? "Nghe MP3 gốc" : "Nghe câu thoại"}</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void playQuestionDialogue(q, hasNativeMp3 ? 0.78 : 0.72)}
                              className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              <span>{hasNativeMp3 ? "0.8x Chậm" : "0.7x Chậm"}</span>
                            </button>
                          </div>
                        </div>

                        {hasNativeMp3 && isPlayingThis && (
                          <div className="w-full h-1.5 rounded-full bg-teal-200/70 dark:bg-teal-900/70 overflow-hidden">
                            <div
                              className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-150"
                              style={{ width: `${Math.round(mp3Progress)}%` }}
                            />
                          </div>
                        )}

                        {!submitted ? (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {hasNativeMp3 ? (
                              <>
                                Đang phát <strong>đoạn ghi âm MP3 người thật</strong> ({q.audioSourceLabel || "bản ngữ"}). Bấm <strong>Nghe MP3 gốc</strong> hoặc <strong>0.8x Chậm</strong> để nghe rõ ngữ điệu tự nhiên.
                              </>
                            ) : (
                              <>
                                Bấm <strong>Nghe câu thoại</strong> để nghe lời thoại tiếng Trung và chọn câu trả lời đúng bên dưới. Nội dung chữ Hán &amp; Pinyin sẽ hiển thị sau khi nộp bài.
                              </>
                            )}
                          </p>
                        ) : (
                          <div className="pt-2.5 border-t border-teal-200/70 dark:border-teal-800/60 space-y-2">
                            <p className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                              Nội dung câu thoại đã nghe:
                            </p>
                            {(q.audioReplayScript && q.audioReplayScript.length > 0
                              ? q.audioReplayScript
                              : [
                                  {
                                    speaker: q.audioSpeakerLabel || "Câu thoại",
                                    hanzi: q.promptHanzi || q.audioText || "",
                                    pinyin: q.promptPinyin || "",
                                    meaning: "",
                                    audioUrl: q.audioUrl,
                                    audioStartSec: q.audioStartSec,
                                    audioEndSec: q.audioEndSec,
                                  },
                                ]
                            ).map((line, lineIdx) => {
                              const lineOwnerId = `${q.id}-script-${lineIdx}`;
                              const lineHasMp3 = Boolean(
                                line.audioUrl &&
                                  typeof line.audioStartSec === "number" &&
                                  typeof line.audioEndSec === "number" &&
                                  line.audioEndSec > line.audioStartSec
                              );
                              const isLinePlaying = playingDialogueId === lineOwnerId;
                              return (
                                <div
                                  key={lineOwnerId}
                                  className="rounded-lg bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2 text-xs space-y-0.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                      {line.speaker}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isLinePlaying) {
                                          stopDialoguePlayback();
                                          return;
                                        }
                                        if (lineHasMp3) {
                                          playMp3Segment({
                                            ownerId: lineOwnerId,
                                            url: line.audioUrl!,
                                            startSec: line.audioStartSec!,
                                            endSec: line.audioEndSec!,
                                            rate: 0.96,
                                            onFallback: () => speakChinese(line.hanzi, 0.84),
                                          });
                                        } else {
                                          speakChinese(line.hanzi, 0.84);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                                    >
                                      {isLinePlaying ? (
                                        <Square className="w-3 h-3 fill-current" />
                                      ) : (
                                        <Volume2 className="w-3 h-3" />
                                      )}
                                      {isLinePlaying
                                        ? "Dừng"
                                        : lineHasMp3
                                          ? "Nghe MP3 câu này"
                                          : "Nghe câu này"}
                                    </button>
                                  </div>
                                  <p className="font-hanzi text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    {line.hanzi}
                                  </p>
                                  {line.pinyin && (
                                    <p className="text-red-700 dark:text-red-400">
                                      {line.pinyin}
                                    </p>
                                  )}
                                  {line.meaning && (
                                    <p className="text-slate-600 dark:text-slate-300">
                                      {line.meaning}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Chinese Prompt Display */}
                  {q.promptHanzi && !q.hidePromptUntilSubmit && (
                    <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <p className="font-hanzi text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white leading-relaxed min-w-0 flex-1">
                          {q.promptHanzi}
                        </p>
                        {q.kind === "speaking_read" && (
                          <div className="inline-flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => speakChinese(q.audioText || q.promptHanzi!, 0.85)}
                              aria-label="Nghe câu mẫu"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>Nghe</span>
                            </button>
                            {mic.supported && (
                              <button
                                type="button"
                                disabled={isMicBusyOnThis}
                                onClick={() => {
                                  if (isMicActiveOnThis) {
                                    mic.stop();
                                  } else {
                                    setMicLocalError(null);
                                    setMicTargetQuestionId(q.id);
                                    mic.start("zh-CN");
                                  }
                                }}
                                aria-label="Đọc câu này qua micro"
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 ${
                                  isMicActiveOnThis
                                    ? "bg-red-700 text-white ring-2 ring-red-200"
                                    : "bg-slate-900 hover:bg-slate-800 text-white"
                                }`}
                              >
                                {isMicBusyOnThis ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isMicActiveOnThis ? (
                                  <Square className="w-3 h-3 fill-current" />
                                ) : (
                                  <Mic className="w-3.5 h-3.5" />
                                )}
                                <span>{isMicActiveOnThis ? "Dừng" : "Nói"}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {(submitted || activePaper.level <= 3) && q.promptPinyin && (
                        <p className="text-xs sm:text-sm font-medium text-red-700 dark:text-red-400">
                          {q.promptPinyin}
                        </p>
                      )}
                    </div>
                  )}

                  {q.contextVi && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {q.contextVi}
                    </p>
                  )}

                  {/* KIND 1: MCQ OPTIONS */}
                  {q.kind === "mcq" && q.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, idx) => {
                        const letter = ["A", "B", "C", "D"][idx] || "";
                        const isSelected = userVal === opt;
                        const isRightOpt = opt === q.correctAnswer;

                        let btnClass =
                          `bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`;
                        if (submitted) {
                          if (isRightOpt) {
                            btnClass =
                              "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-950 dark:text-emerald-200 font-semibold";
                          } else if (isSelected && !isRightOpt) {
                            btnClass =
                              "bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-700 text-red-950 dark:text-red-200";
                          }
                        } else if (isSelected) {
                          btnClass = `${theme.activeSoftClass} font-semibold`;
                        }

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                            className={`min-h-[44px] sm:min-h-0 px-3.5 py-3 sm:py-2.5 rounded-xl border text-left text-xs sm:text-sm transition-colors flex items-start gap-2.5 cursor-pointer disabled:cursor-default ${btnClass}`}
                          >
                            <span className="font-mono-tabular font-bold shrink-0">
                              {letter}.
                            </span>
                            <span className="min-w-0 leading-snug">
                              <span className="block">{opt}</span>
                              {(submitted || activePaper.level <= 3) && q.optionPinyins?.[opt] && (
                                <span className="block text-[11px] font-medium text-red-700 dark:text-red-400 mt-0.5">
                                  {q.optionPinyins[opt]}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* KIND 2: TRANSLATE INPUT (Vietnamese) */}
                  {q.kind === "translate_input" && (
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          disabled={submitted}
                          value={userVal}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Nhập bản dịch tiếng Việt của bạn..."
                          className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-75"
                        />
                        {mic.supported && !submitted && (
                          <button
                            type="button"
                            disabled={isMicBusyOnThis}
                            onClick={() => {
                              if (isMicActiveOnThis) {
                                mic.stop();
                              } else {
                                setMicLocalError(null);
                                setMicTargetQuestionId(q.id);
                                setLastMicQuestionId(q.id);
                                mic.start("vi-VN");
                              }
                            }}
                            className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0 ${
                              isMicActiveOnThis
                                ? "bg-red-700 text-white"
                                : "bg-slate-900 hover:bg-slate-800 text-white"
                            }`}
                          >
                            {isMicBusyOnThis ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isMicActiveOnThis ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Mic className="w-3.5 h-3.5" />
                            )}
                            {isMicActiveOnThis ? "Dừng" : "Nói tiếng Việt"}
                          </button>
                        )}
                      </div>
                      {(micTargetQuestionId === q.id || lastMicQuestionId === q.id) && (
                        <MicErrorBanner
                          error={mic.error}
                          disabled={isMicBusyOnThis}
                          onRetry={() => {
                            setMicLocalError(null);
                            setMicTargetQuestionId(q.id);
                            setLastMicQuestionId(q.id);
                            mic.start("vi-VN");
                          }}
                          onDismiss={mic.clearError}
                        />
                      )}
                    </div>
                  )}

                  {/* KIND 3: NHÌN NGHĨA VIẾT CHỮ HÁN */}
                  {q.kind === "hanzi_input" && (
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          disabled={submitted}
                          value={userVal}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Gõ chữ Hán giản thể (vd: 你好)..."
                          className="flex-1 px-3.5 py-2.5 font-hanzi text-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-75"
                        />
                        {mic.supported && !submitted && (
                          <button
                            type="button"
                            disabled={isMicBusyOnThis}
                            onClick={() => {
                              if (isMicActiveOnThis) {
                                mic.stop();
                              } else {
                                setMicLocalError(null);
                                setMicTargetQuestionId(q.id);
                                setLastMicQuestionId(q.id);
                                mic.start("zh-CN");
                              }
                            }}
                            className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0 ${
                              isMicActiveOnThis
                                ? "bg-red-700 text-white"
                                : "bg-slate-900 hover:bg-slate-800 text-white"
                            }`}
                          >
                            {isMicBusyOnThis ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isMicActiveOnThis ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Mic className="w-3.5 h-3.5" />
                            )}
                            {isMicActiveOnThis ? "Dừng" : "Đọc ra chữ Hán"}
                          </button>
                        )}
                      </div>
                      {(micTargetQuestionId === q.id || lastMicQuestionId === q.id) && (
                        <MicErrorBanner
                          error={mic.error}
                          disabled={isMicBusyOnThis}
                          onRetry={() => {
                            setMicLocalError(null);
                            setMicTargetQuestionId(q.id);
                            setLastMicQuestionId(q.id);
                            mic.start("zh-CN");
                          }}
                          onDismiss={mic.clearError}
                        />
                      )}
                    </div>
                  )}

                  {/* KIND 4: ĐỌC THÀNH TIẾNG BẰNG MICRO (Q47-50) */}
                  {q.kind === "speaking_read" && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {mic.supported ? (
                          <button
                            type="button"
                            disabled={isMicBusyOnThis}
                            onClick={() => {
                              if (isMicActiveOnThis) {
                                mic.stop();
                              } else {
                                setMicLocalError(null);
                                setMicTargetQuestionId(q.id);
                                setLastMicQuestionId(q.id);
                                mic.start("zh-CN", { preferRecorder: true, autoTranscribeOnStop: false });
                              }
                            }}
                            className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              isMicActiveOnThis
                                ? "bg-red-700 text-white ring-4 ring-red-100"
                                : "bg-slate-900 hover:bg-slate-800 text-white"
                            }`}
                          >
                            {isMicBusyOnThis ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Đang chấm phát âm...</span>
                              </>
                            ) : isMicActiveOnThis ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                <span>Đang nghe... Bấm để dừng</span>
                              </>
                            ) : (
                              <>
                                <Mic className="w-4 h-4" />
                                <span>
                                  {qSpeakScore !== undefined
                                    ? "Đọc lại bằng Micro"
                                    : "Bấm Micro để đọc câu này"}
                                </span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-red-700">
                            Trình duyệt không hỗ trợ Micro.
                          </span>
                        )}

                        {qSpeakScore !== undefined && (
                          <span
                            className={`text-xs font-mono-tabular font-bold ${
                              qSpeakScore >= 75 ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            Điểm phát âm: {qSpeakScore}% (
                            {qSpeakScore >= 75 ? "Đạt" : "Cần đọc lại ≥ 75%"})
                          </span>
                        )}
                      </div>

                      {isMicActiveOnThis && mic.interimText && (
                        <p className="text-xs text-slate-600">
                          Đang nhận:{" "}
                          <span className="font-hanzi text-base text-slate-900 font-semibold">
                            {mic.interimText}
                          </span>
                        </p>
                      )}

                      {micLocalError && (
                        <p className="text-xs text-red-700">{micLocalError}</p>
                      )}

                      {(micTargetQuestionId === q.id || lastMicQuestionId === q.id) && (
                        <MicErrorBanner
                          error={mic.error}
                          disabled={isMicBusyOnThis}
                          onRetry={() => {
                            setMicLocalError(null);
                            setMicTargetQuestionId(q.id);
                            setLastMicQuestionId(q.id);
                            mic.start("zh-CN", { preferRecorder: true, autoTranscribeOnStop: false });
                          }}
                          onDismiss={mic.clearError}
                        />
                      )}

                      {qSpeakEval && (
                        <PronunciationCorrectionPanel
                          targetHanzi={q.promptHanzi || q.correctAnswer}
                          targetPinyin={q.expectedPinyin || q.promptPinyin || ""}
                          evaluation={qSpeakEval}
                          onRetry={() => {
                            setMicTargetQuestionId(q.id);
                            setLastMicQuestionId(q.id);
                            mic.start("zh-CN", { preferRecorder: true, autoTranscribeOnStop: false });
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* Post-submit Explanation */}
                  {submitted && (
                    <div
                      className={`rounded-xl px-4 py-3 text-xs leading-relaxed border ${
                        isCorrect
                          ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200"
                          : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {!isCorrect && (
                        <p className="font-semibold text-red-800 dark:text-red-400 mb-1">
                          Đáp án chuẩn: {q.correctAnswer}
                        </p>
                      )}
                      <p>{q.explanationVi}</p>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Bottom Part Switcher */}
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={activePartIdx <= 0}
              onClick={() =>
                activePartIdx > 0 && setActivePart(visibleParts[activePartIdx - 1].id)
              }
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Phần trước
            </button>

            {activePartIdx >= 0 && activePartIdx < visibleParts.length - 1 ? (
              <button
                type="button"
                onClick={() => setActivePart(visibleParts[activePartIdx + 1].id)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg cursor-pointer"
              >
                Phần tiếp theo
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : !submitted ? (
              <button
                type="button"
                onClick={() => handleSubmitExam(false)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
              >
                <FileCheck2 className="w-4 h-4" />
                Nộp bài &amp; Chấm điểm
              </button>
            ) : null}
          </div>
        </div>

        {/* Right: Dynamic Question Navigator Grid */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Bảng {totalPaperQuestions} câu hỏi
            </h3>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {answeredCount}/{totalPaperQuestions} đã làm
              {activePaper.isMockExam && flaggedCount > 0 ? ` · ${flaggedCount} đánh dấu` : ""}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {activePaper.questions.map((q) => {
              const answered = isQuestionAnswered(q);
              const correct = submitted ? isQuestionCorrect(q) : false;
              const isInActivePart = q.part === activePart;
              const isFlagged = Boolean(flaggedQuestionIds[q.id]);

              let cellStyle =
                "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700";
              if (submitted) {
                cellStyle = correct
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-bold"
                  : "bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-700 text-red-800 dark:text-red-300 font-bold";
              } else if (isFlagged && !answered) {
                cellStyle =
                  "bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-semibold";
              } else if (answered) {
                cellStyle = isFlagged
                  ? "bg-slate-900 dark:bg-slate-100 border-amber-500 text-white dark:text-slate-900 font-semibold ring-1 ring-amber-400"
                  : "bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900 font-semibold";
              } else if (isInActivePart) {
                cellStyle =
                  "bg-red-50/70 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-800 dark:text-red-300 font-semibold";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => jumpToQuestion(q)}
                  className={`relative min-h-[42px] sm:min-h-0 py-2 rounded-lg border text-xs font-mono-tabular transition-colors cursor-pointer ${cellStyle}`}
                >
                  {q.number}
                  {isFlagged && (
                    <Flag
                      aria-hidden="true"
                      className="w-2.5 h-2.5 text-amber-500 absolute top-1 right-1"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            {visibleParts.map((pm) => {
              const qs = safeQuestions.filter((q) => q.part === pm.id);
              if (qs.length === 0) return null;
              return (
                <p key={pm.id}>
                  Câu {qs[0].number}–{qs[qs.length - 1].number}: {pm.shortLabel}
                </p>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
