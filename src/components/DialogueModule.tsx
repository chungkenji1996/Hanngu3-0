import { useEffect, useMemo, useRef, useState } from "react";
import { Volume2, Send, CheckCircle2, AlertTriangle, XCircle, Eye, EyeOff, Loader2, MessageSquare, RotateCcw, Search, ChevronLeft, ChevronRight, Zap, BookOpen, Mic, Square, Lock } from "lucide-react";
import { DIALOGUE_SCENARIOS } from "../data/hskCurriculum";
import { COMMUNICATION_PHRASES, CommunicationPhrase } from "../data/dialogues/phrases";
import { useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import { DialogueEvaluation, DialogueScenario, HSKLevel, QuickReplyOption, RoleplayMessage } from "../types/hsk";
import { normalizeHanzi, speakChinese } from "../utils/chineseHelpers";
import {
  isGeminiQuotaExhausted,
  isQuotaExhaustedHttpResponse,
  markGeminiQuotaExhausted,
} from "../utils/geminiQuotaState";
import {
  evaluateDialogueTurnOffline,
  generateDialogueRoleplayOffline,
} from "../utils/offlineFallback";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";
import LockedPreviewBanner from "./LockedPreviewBanner";
import MicErrorBanner from "./MicErrorBanner";
import { useActiveAchievementTheme } from "../utils/achievementThemes";
import { getVocabIconUrl } from "../data/vocabIconMap";

const STORAGE_DIALOGUE_STATE_KEY = "hanngu_hsk30_dialogue_state_v1";
const STORAGE_ROLEPLAY_SESSIONS_KEY = "hanngu_hsk30_roleplay_sessions_v1";

interface SavedRoleplaySession {
  history: RoleplayMessage[];
  hint: string;
  quickReplies: QuickReplyOption[];
  updatedAt: number;
}

interface PersistedDialogueState {
  selectedScenarioId?: string;
  subMode?: "fill" | "roleplay" | "phrases";
  showPinyin?: boolean;
  answers?: Record<string, string>;
  evaluations?: Record<string, DialogueEvaluation>;
  revealedSampleIds?: Record<string, boolean>;
  phraseInputs?: Record<string, string>;
  phraseResults?: Record<string, "correct" | "wrong">;
}

function buildInitialRoleplaySession(scen: DialogueScenario): SavedRoleplaySession {
  const firstTurn = scen.turns[0];
  const secondTurn = scen.turns[1];
  const initialQuickReplies: QuickReplyOption[] =
    secondTurn && secondTurn.hanzi
      ? [
          {
            hanzi: secondTurn.hanzi,
            pinyin: secondTurn.pinyin,
            meaning: secondTurn.meaning,
          },
        ]
      : [];
  return {
    history: [
      {
        id: `init-ai-${scen.id}`,
        speaker: "AI",
        hanzi: firstTurn.hanzi,
        pinyin: firstTurn.pinyin,
        meaning: firstTurn.meaning,
        quickReplies: initialQuickReplies,
      },
    ],
    hint: secondTurn?.blankPrompt || "Hãy trả lời câu hỏi trên bằng chữ Hán.",
    quickReplies: initialQuickReplies,
    updatedAt: Date.now(),
  };
}

function readPersistedDialogueState(): PersistedDialogueState {
  try {
    const raw = getUserStorageItem(STORAGE_DIALOGUE_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as PersistedDialogueState)
      : {};
  } catch {
    return {};
  }
}

function readPersistedRoleplaySessions(): Record<string, SavedRoleplaySession> {
  try {
    const raw = getUserStorageItem(STORAGE_ROLEPLAY_SESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const safeSessions: Record<string, SavedRoleplaySession> = {};
    for (const [key, sess] of Object.entries(parsed as Record<string, unknown>)) {
      if (sess && typeof sess === "object" && !Array.isArray(sess)) {
        const s = sess as Partial<SavedRoleplaySession>;
        safeSessions[key] = {
          history: Array.isArray(s.history) ? s.history : [],
          hint: typeof s.hint === "string" ? s.hint : "",
          quickReplies: Array.isArray(s.quickReplies) ? s.quickReplies : [],
          updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : Date.now(),
        };
      }
    }
    return safeSessions;
  } catch {
    return {};
  }
}

interface DialogueModuleProps {
  selectedLevel: HSKLevel;
  maxUnlockedLevel?: HSKLevel;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  completedScenarioIds: string[];
  onScenarioComplete: (scenarioId: string) => void;
}

export default function DialogueModule({
  selectedLevel,
  maxUnlockedLevel = 9,
  onOpenLevelUpExam,
  completedScenarioIds,
  onScenarioComplete,
}: DialogueModuleProps) {
  const theme = useActiveAchievementTheme();
  const [levelFilter, setLevelFilter] = useState<HSKLevel | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  // Prioritize scenarios matching/near selectedLevel while supporting explicit level filter & search
  const filteredScenarios = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return [...DIALOGUE_SCENARIOS]
      .filter((s) => {
        if (levelFilter !== "all" && s.level !== levelFilter) return false;
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.context.toLowerCase().includes(q) ||
          `hsk ${s.level}`.includes(q)
        );
      })
      .sort((a, b) => {
        const diffA = Math.abs(a.level - selectedLevel);
        const diffB = Math.abs(b.level - selectedLevel);
        if (diffA !== diffB) return diffA - diffB;
        return a.level - b.level;
      });
  }, [selectedLevel, levelFilter, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [levelFilter, searchQuery, selectedLevel]);

  const totalPages = Math.max(1, Math.ceil(filteredScenarios.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedScenarios = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredScenarios.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredScenarios, safePage]);

  const initialSavedState = useMemo(() => readPersistedDialogueState(), []);

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    initialSavedState.selectedScenarioId || filteredScenarios[0]?.id || DIALOGUE_SCENARIOS[0].id
  );
  const [subMode, setSubMode] = useState<"fill" | "roleplay" | "phrases">(
    initialSavedState.subMode || "fill"
  );
  const [showPinyin, setShowPinyin] = useState(
    initialSavedState.showPinyin !== undefined ? initialSavedState.showPinyin : true
  );

  // Phrasebook practice states
  const [phraseSearch, setPhraseSearch] = useState("");
  const [phraseInputs, setPhraseInputs] = useState<Record<string, string>>(
    () => initialSavedState.phraseInputs || {}
  );
  const [phraseResults, setPhraseResults] = useState<Record<string, "correct" | "wrong">>(
    () => initialSavedState.phraseResults || {}
  );
  const [phrasePage, setPhrasePage] = useState(1);
  const PHRASE_PAGE_SIZE = 15;

  const filteredPhrases = useMemo(() => {
    const q = phraseSearch.toLowerCase().trim();
    return COMMUNICATION_PHRASES.filter((p) => {
      if (levelFilter !== "all" && p.level !== levelFilter) return false;
      if (!q) return true;
      return (
        p.hanzi.includes(q) ||
        p.pinyin.toLowerCase().includes(q) ||
        p.meaning.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q)
      );
    });
  }, [levelFilter, phraseSearch]);

  useEffect(() => {
    setPhrasePage(1);
  }, [levelFilter, phraseSearch]);

  const phraseTotalPages = Math.max(1, Math.ceil(filteredPhrases.length / PHRASE_PAGE_SIZE));
  const safePhrasePage = Math.min(phrasePage, phraseTotalPages);
  const paginatedPhrases = useMemo(() => {
    const start = (safePhrasePage - 1) * PHRASE_PAGE_SIZE;
    return filteredPhrases.slice(start, start + PHRASE_PAGE_SIZE);
  }, [filteredPhrases, safePhrasePage]);

  const handleCheckPhrase = (phrase: CommunicationPhrase) => {
    if (phrase.level > maxUnlockedLevel) return;
    const input = (phraseInputs[phrase.id] || "").trim();
    if (!input) return;
    const isOk = normalizeHanzi(input) === normalizeHanzi(phrase.hanzi);
    setPhraseResults((prev) => ({ ...prev, [phrase.id]: isOk ? "correct" : "wrong" }));
  };

  // Fill-in-the-blank dialogue states keyed by turn ID (persisted)
  const [answers, setAnswers] = useState<Record<string, string>>(
    () => initialSavedState.answers || {}
  );
  const [evaluations, setEvaluations] = useState<Record<string, DialogueEvaluation>>(
    () => initialSavedState.evaluations || {}
  );
  const [evaluatingTurnId, setEvaluatingTurnId] = useState<string | null>(null);
  const [revealedSampleIds, setRevealedSampleIds] = useState<Record<string, boolean>>(
    () => initialSavedState.revealedSampleIds || {}
  );
  const [evalError, setEvalError] = useState<string | null>(null);

  // Free-form AI Roleplay states (persisted per scenarioId)
  const [roleplayInput, setRoleplayInput] = useState("");
  const [roleplayLoading, setRoleplayLoading] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(true);
  const [autoSpeakAi, setAutoSpeakAi] = useState(true);
  const [roleplaySessions, setRoleplaySessions] = useState<Record<string, SavedRoleplaySession>>(
    () => readPersistedRoleplaySessions()
  );
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  type MicTarget =
    | { type: "roleplay" }
    | { type: "fill"; turnId: string }
    | { type: "phrase"; phraseId: string }
    | null;

  const [micTarget, setMicTarget] = useState<MicTarget>(null);
  const micTargetRef = useRef<MicTarget>(null);
  micTargetRef.current = micTarget;
  const autoSendVoiceRef = useRef(autoSendVoice);
  autoSendVoiceRef.current = autoSendVoice;
  const autoSpeakAiRef = useRef(autoSpeakAi);
  autoSpeakAiRef.current = autoSpeakAi;
  const submitRoleplayRef = useRef<(text: string) => Promise<void>>(async () => {});

  const mic = useChineseSpeechInput({
    contextHint: activeScenarioTitleHint(DIALOGUE_SCENARIOS, selectedScenarioId),
    onEmptyOrError: () => {
      setMicTarget(null);
    },
    onTranscript: ({ transcript }) => {
      const target = micTargetRef.current;
      const clean = transcript.trim();
      setMicTarget(null);
      if (!clean || !target) return;

      if (target.type === "roleplay") {
        if (autoSendVoiceRef.current) {
          void submitRoleplayRef.current(clean);
        } else {
          setRoleplayInput((prev) => (prev ? `${prev} ${clean}` : clean));
        }
      } else if (target.type === "fill") {
        setAnswers((prev) => ({ ...prev, [target.turnId]: clean }));
      } else if (target.type === "phrase") {
        setPhraseInputs((prev) => ({ ...prev, [target.phraseId]: clean }));
        const matchedPhrase = COMMUNICATION_PHRASES.find((p) => p.id === target.phraseId);
        if (matchedPhrase) {
          const isOk = normalizeHanzi(clean) === normalizeHanzi(matchedPhrase.hanzi);
          setPhraseResults((prev) => ({
            ...prev,
            [target.phraseId]: isOk ? "correct" : "wrong",
          }));
        }
      }
    },
  });

  const activeScenario = useMemo(
    () =>
      DIALOGUE_SCENARIOS.find((s) => s.id === selectedScenarioId) ||
      filteredScenarios[0] ||
      DIALOGUE_SCENARIOS[0],
    [selectedScenarioId, filteredScenarios]
  );

  const isScenarioLocked = activeScenario.level > maxUnlockedLevel;
  const isPhraseFilterLocked =
    typeof levelFilter === "number" && levelFilter > maxUnlockedLevel;

  useEffect(() => {
    if (
      (subMode !== "phrases" && isScenarioLocked) ||
      (subMode === "phrases" && isPhraseFilterLocked)
    ) {
      mic.cancel();
      setMicTarget(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScenarioLocked, isPhraseFilterLocked, subMode]);

  const handleToggleMic = (nextTarget: Exclude<MicTarget, null>) => {
    if (nextTarget.type === "phrase") {
      const targetPhrase = COMMUNICATION_PHRASES.find((p) => p.id === nextTarget.phraseId);
      if (targetPhrase && targetPhrase.level > maxUnlockedLevel) return;
    } else if (isScenarioLocked) {
      return;
    }

    const isSame =
      micTarget &&
      micTarget.type === nextTarget.type &&
      (nextTarget.type !== "fill" ||
        (micTarget.type === "fill" && micTarget.turnId === nextTarget.turnId)) &&
      (nextTarget.type !== "phrase" ||
        (micTarget.type === "phrase" && micTarget.phraseId === nextTarget.phraseId));

    if (mic.isListening && isSame) {
      mic.stop();
      return;
    }

    if (mic.isListening || mic.isTranscribing) {
      mic.cancel();
    }

    mic.clearError();
    setMicTarget(nextTarget);
    mic.start();
  };

  // Persist dialogue state per user
  useEffect(() => {
    const payload: PersistedDialogueState = {
      selectedScenarioId,
      subMode,
      showPinyin,
      answers,
      evaluations,
      revealedSampleIds,
      phraseInputs,
      phraseResults,
    };
    setUserStorageItem(STORAGE_DIALOGUE_STATE_KEY, JSON.stringify(payload));
  }, [
    selectedScenarioId,
    subMode,
    showPinyin,
    answers,
    evaluations,
    revealedSampleIds,
    phraseInputs,
    phraseResults,
  ]);

  // Persist roleplay sessions per user (strip transient pending flag)
  useEffect(() => {
    const cleanSessions: Record<string, SavedRoleplaySession> = {};
    for (const [key, sess] of Object.entries(roleplaySessions || {})) {
      if (!sess || typeof sess !== "object") continue;
      const historyArr = Array.isArray(sess.history) ? sess.history : [];
      cleanSessions[key] = {
        ...sess,
        history: historyArr.filter((m) => m && !m.pending),
      };
    }
    setUserStorageItem(STORAGE_ROLEPLAY_SESSIONS_KEY, JSON.stringify(cleanSessions));
  }, [roleplaySessions]);

  const activeRoleplaySession = useMemo(() => {
    const saved = roleplaySessions[activeScenario.id];
    if (saved && Array.isArray(saved.history) && saved.history.length > 0) {
      return saved;
    }
    return buildInitialRoleplaySession(activeScenario);
  }, [roleplaySessions, activeScenario]);

  const effectiveRoleplayHistory = activeRoleplaySession.history;
  const roleplayHint = activeRoleplaySession.hint;
  const quickReplies = activeRoleplaySession.quickReplies || [];

  // Auto-scroll chat to bottom on new messages
  useEffect(() => {
    if (subMode === "roleplay" && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [effectiveRoleplayHistory.length, roleplayLoading, subMode]);

  const handleSelectScenario = (id: string) => {
    setSelectedScenarioId(id);
    setEvalError(null);
  };

  const handleResetRoleplay = () => {
    if (isScenarioLocked) return;
    setEvalError(null);
    const fresh = buildInitialRoleplaySession(activeScenario);
    setRoleplaySessions((prev) => ({
      ...prev,
      [activeScenario.id]: fresh,
    }));
  };

  const handleEvaluateTurn = async (turnId: string) => {
    if (isScenarioLocked) return;
    const userHanzi = (answers[turnId] || "").trim();
    if (!userHanzi) return;

    const turnIdx = activeScenario.turns.findIndex((t) => t.id === turnId);
    const targetTurn = activeScenario.turns[turnIdx];
    const prevTurn = turnIdx > 0 ? activeScenario.turns[turnIdx - 1] : null;

    // Instant client-side check when input matches the standard Hanzi answer (< 1ms)
    if (targetTurn && normalizeHanzi(userHanzi) === normalizeHanzi(targetTurn.hanzi)) {
      setEvalError(null);
      setEvaluations((prev) => ({
        ...prev,
        [turnId]: {
          status: "perfect",
          isCorrect: true,
          correctedHanzi: targetTurn.hanzi,
          correctedPinyin: targetTurn.pinyin,
          vietnameseMeaning: targetTurn.meaning,
          errorAnalysis: [],
          explanation: "Chính xác tuyệt đối! Câu chữ Hán của bạn khớp hoàn toàn với câu chuẩn trong ngữ cảnh hội thoại này.",
          naturalAlternatives: [],
        },
      }));
      onScenarioComplete(activeScenario.id);
      return;
    }

    if (isGeminiQuotaExhausted()) {
      const offlineEval = evaluateDialogueTurnOffline({
        expectedHanzi: targetTurn?.hanzi || "",
        expectedPinyin: targetTurn?.pinyin || "",
        expectedMeaning: targetTurn?.meaning || "",
        userHanzi,
      });
      setEvaluations((prev) => ({ ...prev, [turnId]: offlineEval }));
      onScenarioComplete(activeScenario.id);
      return;
    }

    setEvaluatingTurnId(turnId);
    setEvalError(null);

    try {
      const res = await fetch("/api/dialogue/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: activeScenario.level,
          scenarioTitle: activeScenario.title,
          previousLineHanzi: prevTurn?.hanzi || "",
          previousLineMeaning: prevTurn?.meaning || "",
          taskPrompt: targetTurn?.blankPrompt || "",
          expectedHanzi: targetTurn?.hanzi || "",
          userHanzi,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<DialogueEvaluation> & {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          const offlineEval = evaluateDialogueTurnOffline({
            expectedHanzi: targetTurn?.hanzi || "",
            expectedPinyin: targetTurn?.pinyin || "",
            expectedMeaning: targetTurn?.meaning || "",
            userHanzi,
          });
          setEvaluations((prev) => ({ ...prev, [turnId]: offlineEval }));
          onScenarioComplete(activeScenario.id);
          return;
        }
        throw new Error(data.error || "Không thể chấm câu đối thoại.");
      }

      if (typeof data.isCorrect !== "boolean") {
        throw new Error(data.error || "Phản hồi chấm đối thoại chưa hợp lệ.");
      }

      const evalData = data as DialogueEvaluation;
      setEvaluations((prev) => ({ ...prev, [turnId]: evalData }));
      onScenarioComplete(activeScenario.id);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setEvaluatingTurnId(null);
    }
  };

  const submitRoleplayText = async (rawText: string) => {
    if (isScenarioLocked) return;
    const userHanzi = rawText.trim();
    if (!userHanzi || roleplayLoading) return;

    const scenarioId = activeScenario.id;
    const baseSession = roleplaySessions[scenarioId] || buildInitialRoleplaySession(activeScenario);
    const prevHistory = (Array.isArray(baseSession.history) ? baseSession.history : []).filter((m) => m && !m.pending);
    const pendingId = `u-${Date.now()}`;

    const optimisticUserMsg: RoleplayMessage = {
      id: pendingId,
      speaker: "USER",
      hanzi: userHanzi,
      pending: true,
    };

    // Instant optimistic update + clear input immediately for fast feel
    setRoleplayInput("");
    setRoleplayLoading(true);
    setEvalError(null);
    setRoleplaySessions((prev) => ({
      ...prev,
      [scenarioId]: {
        ...baseSession,
        history: [...prevHistory, optimisticUserMsg],
        updatedAt: Date.now(),
      },
    }));

    const applyRoleplayPayload = (data: {
      userFeedback?: RoleplayMessage["feedback"];
      replyHanzi: string;
      replyPinyin?: string;
      replyMeaning?: string;
      nextHintVi?: string;
      quickReplies?: QuickReplyOption[];
    }) => {
      const confirmedUserMsg: RoleplayMessage = {
        id: pendingId,
        speaker: "USER",
        hanzi: userHanzi,
        feedback: data.userFeedback,
      };
      const aiMsg: RoleplayMessage = {
        id: `ai-${Date.now() + 1}`,
        speaker: "AI",
        hanzi: data.replyHanzi,
        pinyin: data.replyPinyin,
        meaning: data.replyMeaning,
        quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : [],
      };

      setRoleplaySessions((prev) => ({
        ...prev,
        [scenarioId]: {
          history: [...prevHistory, confirmedUserMsg, aiMsg],
          hint: data.nextHintVi || "",
          quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : [],
          updatedAt: Date.now(),
        },
      }));
      if (autoSpeakAiRef.current && data.replyHanzi) {
        speakChinese(String(data.replyHanzi), 0.88);
      }
      onScenarioComplete(scenarioId);
    };

    if (isGeminiQuotaExhausted()) {
      const offlineReply = generateDialogueRoleplayOffline({
        scenario: activeScenario,
        history: prevHistory,
        userHanzi,
      });
      applyRoleplayPayload(offlineReply);
      setRoleplayLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/dialogue/roleplay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: activeScenario.level,
          scenarioTitle: activeScenario.title,
          history: prevHistory.map((m) => ({
            speaker: m.speaker,
            hanzi: m.hanzi,
          })),
          userHanzi,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        retryAfterSeconds?: number;
        userFeedback?: RoleplayMessage["feedback"];
        replyHanzi?: string;
        replyPinyin?: string;
        replyMeaning?: string;
        nextHintVi?: string;
        quickReplies?: QuickReplyOption[];
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          const offlineReply = generateDialogueRoleplayOffline({
            scenario: activeScenario,
            history: prevHistory,
            userHanzi,
          });
          applyRoleplayPayload(offlineReply);
          return;
        }
        throw new Error(data.error || "Không thể gửi tin nhắn đối thoại.");
      }

      if (!data.replyHanzi) {
        throw new Error(data.error || "Phản hồi đối thoại chưa đầy đủ. Vui lòng thử lại.");
      }

      applyRoleplayPayload({
        ...data,
        replyHanzi: data.replyHanzi,
      });
    } catch (err) {
      // Restore draft input & revert pending message if request fails
      setRoleplayInput(userHanzi);
      setRoleplaySessions((prev) => ({
        ...prev,
        [scenarioId]: {
          ...baseSession,
          history: prevHistory,
        },
      }));
      setEvalError(err instanceof Error ? err.message : "Lỗi kết nối gia sư AI.");
    } finally {
      setRoleplayLoading(false);
    }
  };

  submitRoleplayRef.current = submitRoleplayText;

  const handleSendRoleplay = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRoleplayText(roleplayInput);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
      {/* Left on Desktop / Second on Mobile: Scenario List */}
      <div className="order-2 lg:order-1 lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors">
        <div className="px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tình huống giao tiếp (HSK 1–9)
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {filteredScenarios.length} chủ đề
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tự điền chữ Hán vào hội thoại để được sửa lỗi chữ viết và ngữ pháp.
          </p>

          {/* Search & Level Filter */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm chủ đề hội thoại..."
              className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-red-700 dark:focus:border-red-500"
            />
          </div>

          <div className="flex items-center sm:flex-wrap gap-1 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setLevelFilter("all")}
              className={`min-h-[34px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                levelFilter === "all"
                  ? theme.activeSolidClass
                  : `border-transparent bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
              }`}
            >
              Tất cả
            </button>
            {([1, 2, 3, 4, 5, 6, 7, 8, 9] as HSKLevel[]).map((lvl) => {
              const unlocked = lvl <= maxUnlockedLevel;
              const isSelected = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`min-h-[34px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-mono-tabular font-medium rounded-md border cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                    isSelected
                      ? theme.activeSolidClass
                      : unlocked
                        ? `border-transparent bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                        : `border-transparent bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
                  }`}
                >
                  {!unlocked && <Lock className="w-2.5 h-2.5 shrink-0" />}
                  <span>{lvl}</span>
                </button>
              );
            })}
          </div>
        </div>

        {paginatedScenarios.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Không tìm thấy tình huống phù hợp bộ lọc.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[360px] lg:max-h-[540px] overflow-y-auto">
            {paginatedScenarios.map((scen) => {
              const active = scen.id === activeScenario.id;
              const done = completedScenarioIds.includes(scen.id);
              const savedChatCount = (roleplaySessions[scen.id]?.history.length || 1) - 1;
              return (
                <button
                  key={scen.id}
                  type="button"
                  onClick={() => handleSelectScenario(scen.id)}
                  className={`w-full text-left px-3.5 sm:px-4 py-2.5 sm:py-3 border transition-colors cursor-pointer ${
                    active
                      ? `${theme.activeSoftClass} ring-inset rounded-lg`
                      : `border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 ${theme.hoverBorderClass}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className={`font-mono-tabular font-semibold inline-flex items-center gap-1 ${theme.accentTextClass}`}>
                        {scen.level > maxUnlockedLevel && <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                        HSK {scen.level}
                      </span>
                      {savedChatCount > 0 && (
                        <>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono-tabular">
                            Đã lưu {savedChatCount} tin
                          </span>
                        </>
                      )}
                    </div>
                    {done && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã luyện
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{scen.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">{scen.context}</p>
                </button>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
              {(safePage - 1) * ITEMS_PER_PAGE + 1}–
              {Math.min(safePage * ITEMS_PER_PAGE, filteredScenarios.length)} / {filteredScenarios.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2 py-1.5 sm:py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Trước
              </button>
              <span className="px-1.5 font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                {safePage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2 py-1.5 sm:py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right on Desktop / First on Mobile: Interactive Dialogue Workspace */}
      <div className="order-1 lg:order-2 lg:col-span-8 space-y-4">
        {/* Scenario Header & Sub-mode Switcher */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>HSK {activeScenario.level}</span>
                <span aria-hidden="true"> · </span>
                <span>Thực hành câu giao tiếp</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{activeScenario.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{activeScenario.context}</p>
            </div>

            <button
              type="button"
              onClick={() => setShowPinyin((v) => !v)}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer self-start shrink-0"
            >
              {showPinyin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPinyin ? "Ẩn Pinyin" : "Hiện Pinyin"}
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-full sm:w-fit overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSubMode("fill")}
              className={`min-h-[42px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subMode === "fill"
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
              }`}
            >
              Điền chữ Hán ({activeScenario.turns.length} lượt)
            </button>
            <button
              type="button"
              onClick={() => setSubMode("phrases")}
              className={`min-h-[42px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subMode === "phrases"
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Kho câu giao tiếp ({COMMUNICATION_PHRASES.length} câu)
            </button>
            <button
              type="button"
              onClick={() => setSubMode("roleplay")}
              className={`min-h-[42px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subMode === "roleplay"
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Đối thoại tự do AI
            </button>
          </div>
        </div>

        {((subMode !== "phrases" && isScenarioLocked) ||
          (subMode === "phrases" && isPhraseFilterLocked)) && (
          <LockedPreviewBanner
            compact
            lockedLevel={
              subMode === "phrases" && typeof levelFilter === "number"
                ? levelFilter
                : activeScenario.level
            }
            maxUnlockedLevel={maxUnlockedLevel}
            featureDescription="nghe phát âm, điền câu, dùng micro hay đối thoại AI"
            onOpenLevelUpExam={onOpenLevelUpExam}
          />
        )}

        {evalError && (
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-red-800 dark:text-red-300 text-xs px-4 py-3 rounded-lg">
            {evalError}
          </div>
        )}

        {subMode !== "roleplay" && (
          <MicErrorBanner
            error={mic.error}
            disabled={mic.isTranscribing}
            onRetry={() => {
              if (micTarget) {
                handleToggleMic(micTarget);
              } else if (subMode === "phrases" && paginatedPhrases[0]) {
                handleToggleMic({ type: "phrase", phraseId: paginatedPhrases[0].id });
              }
            }}
            onDismiss={mic.clearError}
          />
        )}

        {/* Sub-mode 3: Quick Common Communication Phrases */}
        {subMode === "phrases" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-red-700 dark:text-red-400" />
                  Mẫu câu giao tiếp thông dụng &amp; Kiểm tra tức thì
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Nghe phát âm bản ngữ và nói hoặc gõ lại chữ Hán ngay bên cạnh mỗi câu.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={phraseSearch}
                  onChange={(e) => setPhraseSearch(e.target.value)}
                  placeholder="Tìm mẫu câu giao tiếp..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-red-700 dark:focus:border-red-500"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginatedPhrases.map((phrase) => {
                const phraseLocked = phrase.level > maxUnlockedLevel;
                const resStatus = phraseResults[phrase.id];
                const isPhraseListening =
                  mic.isListening &&
                  micTarget?.type === "phrase" &&
                  micTarget.phraseId === phrase.id;
                const isPhraseBusy =
                  mic.isTranscribing &&
                  micTarget?.type === "phrase" &&
                  micTarget.phraseId === phrase.id;
                return (
                  <div key={phrase.id} className="py-3.5 sm:py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400 inline-flex items-center gap-1">
                          {phraseLocked && <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                          HSK {phrase.level}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{phrase.topic}</span>
                        {phraseLocked && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">Chỉ xem</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {getVocabIconUrl(phrase.hanzi) && (
                            <img
                              src={getVocabIconUrl(phrase.hanzi)}
                              alt={phrase.meaning}
                              loading="lazy"
                              className="w-10 h-10 rounded-xl object-contain bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-0.5 shrink-0"
                            />
                          )}
                          <p className="font-hanzi text-lg font-semibold text-slate-900 dark:text-slate-100 min-w-0 flex-1">
                            {phrase.hanzi}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={phraseLocked}
                            onClick={() => {
                              if (!phraseLocked) speakChinese(phrase.hanzi, 0.88);
                            }}
                            aria-label={`Nghe câu ${phrase.hanzi}`}
                            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Nghe</span>
                          </button>
                          {mic.supported && (
                            <button
                              type="button"
                              disabled={phraseLocked || isPhraseBusy}
                              onClick={() => handleToggleMic({ type: "phrase", phraseId: phrase.id })}
                              aria-label="Nói tiếng Trung qua micro"
                              className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                                isPhraseListening
                                  ? "bg-red-700 text-white ring-2 ring-red-200 dark:ring-red-900"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-400"
                              }`}
                            >
                              {isPhraseBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isPhraseListening ? (
                                <Square className="w-3 h-3 fill-current" />
                              ) : (
                                <Mic className="w-3.5 h-3.5" />
                              )}
                              <span>{isPhraseListening ? "Dừng" : "Nói"}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {showPinyin && (
                        <p className="text-xs font-medium text-red-700 dark:text-red-400">{phrase.pinyin}</p>
                      )}
                      <p className="text-sm text-slate-600 dark:text-slate-300">{phrase.meaning}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={phraseLocked}
                        value={
                          isPhraseListening && mic.interimText
                            ? mic.interimText
                            : phraseInputs[phrase.id] || ""
                        }
                        onChange={(e) => {
                          setPhraseInputs((prev) => ({ ...prev, [phrase.id]: e.target.value }));
                          if (phraseResults[phrase.id]) {
                            setPhraseResults((prev) => {
                              const next = { ...prev };
                              delete next[phrase.id];
                              return next;
                            });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCheckPhrase(phrase);
                          }
                        }}
                        placeholder={
                          phraseLocked
                            ? `Cần qua HSK ${Math.max(1, phrase.level - 1)} để luyện tập câu này`
                            : "Gõ hoặc bấm Nói bên trên để điền chữ Hán..."
                        }
                        className="flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-1.5 font-hanzi text-base bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-red-700 dark:focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        disabled={phraseLocked || !(phraseInputs[phrase.id] || "").trim()}
                        onClick={() => handleCheckPhrase(phrase)}
                        className="min-h-[42px] sm:min-h-0 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Kiểm tra
                      </button>
                    </div>

                    {resStatus === "correct" && (
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Chính xác hoàn toàn!
                      </p>
                    )}
                    {resStatus === "wrong" && (
                      <p className="text-xs font-medium text-red-700 dark:text-red-400 flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" />
                        Chưa khớp hoàn toàn. Câu chuẩn: <span className="font-hanzi text-sm ml-1">{phrase.hanzi}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {phraseTotalPages > 1 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                  {(safePhrasePage - 1) * PHRASE_PAGE_SIZE + 1}–
                  {Math.min(safePhrasePage * PHRASE_PAGE_SIZE, filteredPhrases.length)} / {filteredPhrases.length} câu
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePhrasePage <= 1}
                    onClick={() => setPhrasePage((p) => Math.max(1, p - 1))}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 sm:py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Trước
                  </button>
                  <span className="px-1.5 font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                    {safePhrasePage}/{phraseTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePhrasePage >= phraseTotalPages}
                    onClick={() => setPhrasePage((p) => Math.min(phraseTotalPages, p + 1))}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 sm:py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sub-mode 1: Guided Fill-in Dialogue Turns with AI Correction */}
        {subMode === "fill" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6 transition-colors">
            {activeScenario.turns.map((turn) => {
              const evalResult = evaluations[turn.id];
              const isChecking = evaluatingTurnId === turn.id;
              const isRevealed = Boolean(revealedSampleIds[turn.id]);

              if (!turn.isBlank) {
                return (
                  <div key={turn.id} className="flex flex-col gap-1.5 pb-4 sm:pb-5 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {turn.speakerName}
                    </span>
                    <div className="flex items-start justify-between gap-2.5">
                      <p className="font-hanzi text-xl text-slate-900 dark:text-slate-100 leading-relaxed min-w-0 flex-1">
                        {turn.hanzi}
                      </p>
                      <button
                        type="button"
                        disabled={isScenarioLocked}
                        onClick={() => {
                          if (!isScenarioLocked) speakChinese(turn.hanzi, 0.88);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe</span>
                      </button>
                    </div>
                    {showPinyin && (
                      <p className="text-xs font-medium text-red-700 dark:text-red-400">{turn.pinyin}</p>
                    )}
                    <p className="text-sm text-slate-600 dark:text-slate-300">{turn.meaning}</p>
                  </div>
                );
              }

              return (
                <div
                  key={turn.id}
                  className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                        Lượt của bạn · {turn.speakerName}
                      </span>
                      <p className="text-sm text-slate-800 dark:text-slate-100 font-medium mt-0.5">
                        {turn.blankPrompt}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setRevealedSampleIds((prev) => ({
                          ...prev,
                          [turn.id]: !prev[turn.id],
                        }))
                      }
                      className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 underline underline-offset-2 self-start cursor-pointer shrink-0"
                    >
                      {isRevealed ? "Ẩn câu mẫu" : "Xem câu mẫu tham khảo"}
                    </button>
                  </div>

                  {isRevealed && (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-xs space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Câu mẫu chuẩn:</span>
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-hanzi text-base text-slate-900 dark:text-slate-100 min-w-0 flex-1">{turn.hanzi}</p>
                        <button
                          type="button"
                          disabled={isScenarioLocked}
                          onClick={() => {
                            if (!isScenarioLocked) speakChinese(turn.hanzi);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 disabled:opacity-40 disabled:cursor-not-allowed rounded-md cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Nghe mẫu
                        </button>
                      </div>
                      <p className="text-red-700 dark:text-red-400">{turn.pinyin}</p>
                      <p className="text-slate-600 dark:text-slate-300">{turn.meaning}</p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <input
                        type="text"
                        disabled={isScenarioLocked}
                        value={
                          mic.isListening &&
                          micTarget?.type === "fill" &&
                          micTarget.turnId === turn.id &&
                          mic.interimText
                            ? mic.interimText
                            : answers[turn.id] || ""
                        }
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [turn.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (
                            !isScenarioLocked &&
                            e.key === "Enter" &&
                            !isChecking &&
                            (answers[turn.id] || "").trim()
                          ) {
                            e.preventDefault();
                            handleEvaluateTurn(turn.id);
                          }
                        }}
                        placeholder={
                          isScenarioLocked
                            ? `Cần qua HSK ${Math.max(1, activeScenario.level - 1)} để điền câu`
                            : "Nhập hoặc bấm Micro để nói câu trả lời..."
                        }
                        className="flex-1 min-w-0 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 font-hanzi text-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-red-700 dark:focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                      {mic.supported && (
                        <button
                          type="button"
                          disabled={
                            isScenarioLocked ||
                            isChecking ||
                            (mic.isTranscribing &&
                              micTarget?.type === "fill" &&
                              micTarget.turnId === turn.id)
                          }
                          onClick={() => handleToggleMic({ type: "fill", turnId: turn.id })}
                          aria-label="Nói câu trả lời bằng micro"
                          className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                            mic.isListening &&
                            micTarget?.type === "fill" &&
                            micTarget.turnId === turn.id
                              ? "bg-red-700 text-white ring-2 ring-red-200 dark:ring-red-900"
                              : "bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800"
                          }`}
                        >
                          {mic.isTranscribing &&
                          micTarget?.type === "fill" &&
                          micTarget.turnId === turn.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : mic.isListening &&
                            micTarget?.type === "fill" &&
                            micTarget.turnId === turn.id ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Mic className="w-4 h-4" />
                          )}
                          <span>
                            {mic.isTranscribing &&
                            micTarget?.type === "fill" &&
                            micTarget.turnId === turn.id
                              ? "Đang nhận..."
                              : mic.isListening &&
                                  micTarget?.type === "fill" &&
                                  micTarget.turnId === turn.id
                                ? "Dừng"
                                : "Nói"}
                          </span>
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isScenarioLocked || isChecking || !(answers[turn.id] || "").trim()}
                      onClick={() => handleEvaluateTurn(turn.id)}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isScenarioLocked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : isChecking ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {isScenarioLocked
                        ? "Đang khóa"
                        : isChecking
                          ? "Đang chấm nhanh..."
                          : "Kiểm tra & Sửa lỗi"}
                    </button>
                  </div>

                  {/* Detailed AI Correction Panel */}
                  {evalResult && (
                    <div
                      className={`rounded-xl border p-4 space-y-3 ${
                        evalResult.status === "perfect"
                          ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/70 text-emerald-950 dark:text-emerald-100"
                          : evalResult.status === "acceptable_needs_polish"
                            ? "bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/70 text-amber-950 dark:text-amber-100"
                            : "bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/70 text-red-950 dark:text-red-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 text-sm font-bold">
                          {evalResult.status === "perfect" ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : evalResult.status === "acceptable_needs_polish" ? (
                            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                          )}
                          <span>
                            {evalResult.status === "perfect"
                              ? "Chữ Hán và cách diễn đạt hoàn toàn chuẩn xác!"
                              : evalResult.status === "acceptable_needs_polish"
                                ? "Đúng ý nhưng cần chỉnh lại cho chuẩn bản ngữ"
                                : "Phát hiện lỗi chữ Hán hoặc ngữ pháp — Đã chỉnh sửa"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakChinese(evalResult.correctedHanzi)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-md border border-black/10 dark:border-white/10 cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Nghe câu chuẩn
                        </button>
                      </div>

                      <div className="bg-white/90 dark:bg-slate-900/85 rounded-lg p-3 border border-black/10 dark:border-white/10 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Câu chữ Hán chuẩn đề xuất:
                        </p>
                        <p className="font-hanzi text-lg font-semibold text-slate-900 dark:text-slate-100">
                          {evalResult.correctedHanzi}
                        </p>
                        <p className="text-xs font-medium text-red-700 dark:text-red-400">
                          {evalResult.correctedPinyin}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {evalResult.vietnameseMeaning}
                        </p>
                      </div>

                      {evalResult.errorAnalysis.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-xs font-semibold">Điểm cần sửa:</p>
                          <ul className="list-disc list-inside text-xs space-y-0.5">
                            {evalResult.errorAnalysis.map((errItem, idx) => (
                              <li key={idx}>{errItem}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <p className="text-xs leading-relaxed">{evalResult.explanation}</p>

                      {evalResult.naturalAlternatives.length > 0 && (
                        <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                          <p className="text-xs font-semibold">Cách nói tự nhiên khác:</p>
                          {evalResult.naturalAlternatives.map((alt, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 text-xs bg-white/70 dark:bg-slate-900/75 rounded-md px-2.5 py-1.5"
                            >
                              <div>
                                <span className="font-hanzi text-sm font-medium text-slate-900 dark:text-slate-100 mr-2">
                                  {alt.hanzi}
                                </span>
                                <span className="text-red-700 dark:text-red-400 mr-2">{alt.pinyin}</span>
                                <span className="text-slate-600 dark:text-slate-300">— {alt.meaning}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakChinese(alt.hanzi)}
                                aria-label="Nghe câu thay thế"
                                className="p-1 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 cursor-pointer shrink-0"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Sub-mode 2: Free-form AI Roleplay with Instant Grammar/Hanzi Correction & Auto-save */}
        {subMode === "roleplay" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Nói trực tiếp qua Micro, gõ chữ Hán hoặc chọn gợi ý bên dưới. Hội thoại được tự động lưu lại.
                </p>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] text-slate-600 dark:text-slate-300">
                  <label className={`inline-flex items-center gap-1.5 select-none ${isScenarioLocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      disabled={isScenarioLocked}
                      checked={autoSendVoice}
                      onChange={(e) => setAutoSendVoice(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-red-700 focus:ring-red-700 disabled:cursor-not-allowed"
                    />
                    <span>Tự gửi câu khi nói xong</span>
                  </label>
                  <label className={`inline-flex items-center gap-1.5 select-none ${isScenarioLocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      disabled={isScenarioLocked}
                      checked={autoSpeakAi}
                      onChange={(e) => setAutoSpeakAi(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-red-700 focus:ring-red-700 disabled:cursor-not-allowed"
                    />
                    <span>Tự đọc câu trả lời của AI</span>
                  </label>
                </div>
              </div>
              <button
                type="button"
                disabled={isScenarioLocked}
                onClick={handleResetRoleplay}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Bắt đầu lại
              </button>
            </div>

            <div ref={chatScrollRef} className="space-y-4 max-h-[52dvh] sm:max-h-[420px] overflow-y-auto pr-1 scroll-smooth">
              {effectiveRoleplayHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.speaker === "USER" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[88%] rounded-xl px-3.5 sm:px-4 py-3 space-y-1.5 ${
                      msg.speaker === "USER"
                        ? "bg-slate-900 dark:bg-red-800 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    <span className="text-[11px] opacity-75 font-medium block">
                      {msg.speaker === "USER" ? "Bạn" : "Đối tác bản ngữ"}
                    </span>
                    <div className="flex items-start justify-between gap-2.5">
                      <p className="font-hanzi text-lg leading-relaxed min-w-0 flex-1">{msg.hanzi}</p>
                      <button
                        type="button"
                        disabled={isScenarioLocked}
                        onClick={() => {
                          if (!isScenarioLocked) speakChinese(msg.hanzi);
                        }}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
                          msg.speaker === "USER"
                            ? "bg-white/10 hover:bg-white/20 text-white"
                            : "bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400"
                        }`}
                        aria-label="Nghe câu này"
                        title={isScenarioLocked ? "Cần mở khóa HSK để nghe" : "Nghe phát âm"}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {showPinyin && msg.pinyin && (
                      <p className={`text-xs font-medium ${msg.speaker === "USER" ? "text-red-200" : "text-red-700 dark:text-red-400"}`}>
                        {msg.pinyin}
                      </p>
                    )}
                    {msg.meaning && (
                      <p className={`text-xs ${msg.speaker === "USER" ? "text-slate-200" : "text-slate-600 dark:text-slate-300"}`}>
                        {msg.meaning}
                      </p>
                    )}
                  </div>

                  {msg.speaker === "USER" && msg.pending && (
                    <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700 dark:text-red-400" />
                      <span>Đang chấm câu và phản hồi...</span>
                    </div>
                  )}

                  {/* Inline correction under user's bubble */}
                  {msg.speaker === "USER" && !msg.pending && msg.feedback && (
                    <div
                      className={`mt-1.5 max-w-[88%] rounded-lg border px-3 py-2 text-xs space-y-1 ${
                        msg.feedback.status === "perfect"
                          ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/70 text-emerald-900 dark:text-emerald-200"
                          : "bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/70 text-amber-950 dark:text-amber-200"
                      }`}
                    >
                      <p className="font-semibold">
                        {msg.feedback.status === "perfect"
                          ? "Chuẩn xác"
                          : `Chỉnh sửa gợi ý: ${msg.feedback.correctedHanzi} (${msg.feedback.correctedPinyin})`}
                      </p>
                      <p>{msg.feedback.noteVi}</p>
                    </div>
                  )}
                </div>
              ))}

              {roleplayLoading && (
                <div className="flex items-start">
                  <div className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700 dark:text-red-400" />
                    <span>Đối tác bản ngữ đang trả lời...</span>
                  </div>
                </div>
              )}
            </div>

            {roleplayHint && (
              <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
                <strong className="text-slate-700 dark:text-slate-200">Gợi ý phản hồi:</strong> {roleplayHint}
              </p>
            )}

            {/* 1-click quick reply chips for faster sending */}
            {quickReplies.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-red-700 dark:text-red-400" />
                  Bấm để gửi nhanh gợi ý:
                </span>
                <div className="flex flex-wrap gap-2">
                  {quickReplies.map((qr, idx) => (
                    <button
                      key={`${qr.hanzi}-${idx}`}
                      type="button"
                      disabled={isScenarioLocked || roleplayLoading}
                      onClick={() => submitRoleplayText(qr.hanzi)}
                      className="min-h-[44px] sm:min-h-0 text-left px-3 py-2 sm:py-1.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-red-50 dark:hover:bg-red-950/35 border border-slate-200 dark:border-slate-700 hover:border-red-300 dark:hover:border-red-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span className="font-hanzi text-sm font-semibold text-slate-900 dark:text-slate-100 block">
                        {qr.hanzi}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        {showPinyin ? `${qr.pinyin} · ` : ""}
                        {qr.meaning}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mic.isListening && micTarget?.type === "roleplay" && (
              <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl px-3.5 py-2.5 text-xs text-red-900 dark:text-red-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mic className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                  {mic.activeMode === "ai_recorder" && (
                    <div className="flex items-center gap-0.5 h-4 shrink-0" aria-hidden="true">
                      {[0.35, 0.7, 1, 0.65, 0.4].map((factor, i) => (
                        <span
                          key={i}
                          className="w-1 bg-red-600 dark:bg-red-400 rounded-full transition-all duration-75"
                          style={{
                            height: `${Math.max(25, Math.round(mic.audioLevel * factor * 100))}%`,
                          }}
                        />
                      ))}
                    </div>
                  )}
                  <span className="truncate">
                    {mic.interimText ? (
                      <span className="font-hanzi text-base font-medium text-slate-900 dark:text-slate-100">
                        {mic.interimText}
                      </span>
                    ) : (
                      "Đang nghe tiếng Trung... Hãy nói vào micro và bấm Dừng nói khi xong."
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={mic.stop}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-red-700 text-white rounded-md cursor-pointer shrink-0"
                >
                  Dừng nói
                </button>
              </div>
            )}

            {mic.isTranscribing && micTarget?.type === "roleplay" && (
              <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-red-700 dark:text-red-400 shrink-0" />
                <span>Đang nhận diện giọng nói tiếng Trung...</span>
              </div>
            )}

            <MicErrorBanner
              error={mic.error}
              disabled={roleplayLoading || mic.isTranscribing}
              onRetry={() => handleToggleMic({ type: "roleplay" })}
              onDismiss={mic.clearError}
            />

            <form onSubmit={handleSendRoleplay} className="flex flex-col sm:flex-row gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <input
                  type="text"
                  disabled={isScenarioLocked}
                  value={
                    mic.isListening && micTarget?.type === "roleplay" && mic.interimText
                      ? mic.interimText
                      : roleplayInput
                  }
                  onChange={(e) => setRoleplayInput(e.target.value)}
                  placeholder={
                    isScenarioLocked
                      ? `Cần qua HSK ${Math.max(1, activeScenario.level - 1)} để đối thoại AI`
                      : "Nói qua Micro hoặc nhập câu tiếng Trung..."
                  }
                  className="flex-1 min-w-0 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 font-hanzi text-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-red-700 dark:focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed"
                />
                {mic.supported && (
                  <button
                    type="button"
                    disabled={
                      isScenarioLocked ||
                      roleplayLoading ||
                      (mic.isTranscribing && micTarget?.type === "roleplay")
                    }
                    onClick={() => handleToggleMic({ type: "roleplay" })}
                    aria-label="Nói tiếng Trung qua Micro"
                    className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                      mic.isListening && micTarget?.type === "roleplay"
                        ? "bg-red-700 text-white ring-4 ring-red-100 dark:ring-red-950"
                        : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                    }`}
                  >
                    {mic.isTranscribing && micTarget?.type === "roleplay" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : mic.isListening && micTarget?.type === "roleplay" ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                    <span>
                      {mic.isTranscribing && micTarget?.type === "roleplay"
                        ? "Đang nhận..."
                        : mic.isListening && micTarget?.type === "roleplay"
                          ? "Dừng"
                          : "Micro"}
                    </span>
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isScenarioLocked || roleplayLoading || !roleplayInput.trim()}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isScenarioLocked ? (
                  <Lock className="w-4 h-4" />
                ) : roleplayLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {isScenarioLocked ? "Đang khóa" : "Gửi câu"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function activeScenarioTitleHint(scenarios: DialogueScenario[], id: string): string {
  const found = scenarios.find((s) => s.id === id);
  return found ? `${found.title} (${found.context})` : "";
}
