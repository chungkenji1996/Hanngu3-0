import { useEffect, useMemo, useRef, useState } from "react";
import { Volume2, CheckCircle2, Circle, Search, PenTool, Plus, Loader2, BookOpen, ChevronLeft, ChevronRight, Mic, Square, Lock } from "lucide-react";
import { useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import {
  DrillWordStat,
  HSKLevel,
  SpeakingEvaluation,
  VocabWord,
} from "../types/hsk";
import {
  buildAudioDataUrl,
  extractHanziChars,
  normalizeHanzi,
  prefetchChineseTts,
  speakChinese,
} from "../utils/chineseHelpers";
import { evaluateSpeakingWithRetry } from "../utils/speakingApi";
import {
  isQuotaExhaustedHttpResponse,
  markGeminiQuotaExhausted,
} from "../utils/geminiQuotaState";
import LockedPreviewBanner from "./LockedPreviewBanner";
import MicErrorBanner from "./MicErrorBanner";
import PronunciationCorrectionPanel from "./PronunciationCorrectionPanel";
import StrokeOrderCanvas from "./StrokeOrderCanvas";
import { useActiveAchievementTheme } from "../utils/achievementThemes";
import { getVocabIconUrl } from "../data/vocabIconMap";

interface VocabularyModuleProps {
  selectedLevel: HSKLevel;
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  words: VocabWord[];
  masteredIds: string[];
  drillCorrect: number;
  drillTotal: number;
  drillWordStats: Record<string, DrillWordStat>;
  onToggleMastered: (wordId: string) => void;
  onPracticeWriting: (word: VocabWord) => void;
  onAddWords: (newWords: VocabWord[]) => void;
}

export default function VocabularyModule({
  selectedLevel,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  onOpenLevelUpExam,
  words,
  masteredIds,
  drillCorrect: _drillCorrect,
  drillTotal: _drillTotal,
  drillWordStats: _drillWordStats,
  onToggleMastered,
  onPracticeWriting,
  onAddWords,
}: VocabularyModuleProps) {
  const theme = useActiveAchievementTheme();
  const safeWords = useMemo(() => (Array.isArray(words) ? words : []), [words]);
  const safeMasteredIds = useMemo(
    () => (Array.isArray(masteredIds) ? masteredIds : []),
    [masteredIds]
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "unmastered" | "mastered">("all");
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [page, setPage] = useState(1);

  const ITEMS_PER_PAGE = 50;

  useEffect(() => {
    setPage(1);
  }, [selectedLevel, filterMode, searchQuery]);

  // AI expansion state
  const [topicInput, setTopicInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  type VocabMicTarget = "search" | "topic" | "word" | "example" | null;
  const [micTarget, setMicTarget] = useState<VocabMicTarget>(null);
  const micTargetRef = useRef<VocabMicTarget>(null);
  micTargetRef.current = micTarget;

  const [voiceEvals, setVoiceEvals] = useState<Record<string, SpeakingEvaluation>>({});
  const [evaluatingVoiceTarget, setEvaluatingVoiceTarget] = useState<{
    wordId: string;
    targetType: "word" | "example";
  } | null>(null);
  const [voiceEvalError, setVoiceEvalError] = useState<string | null>(null);
  const evalRequestIdRef = useRef(0);
  const detailCardRef = useRef<HTMLDivElement | null>(null);

  const levelWords = useMemo(() => {
    return safeWords.filter((w) => {
      if (w.level !== selectedLevel) return false;
      const isMastered = safeMasteredIds.includes(w.id);
      if (filterMode === "mastered" && !isMastered) return false;
      if (filterMode === "unmastered" && isMastered) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        w.hanzi.includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
      );
    });
  }, [safeWords, selectedLevel, filterMode, searchQuery, safeMasteredIds]);

  const totalPages = Math.max(1, Math.ceil(levelWords.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedWords = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return levelWords.slice(start, start + ITEMS_PER_PAGE);
  }, [levelWords, safePage]);

  const activeWord = useMemo(() => {
    if (levelWords.length === 0) return null;
    return levelWords.find((w) => w.id === selectedWordId) || paginatedWords[0] || levelWords[0];
  }, [levelWords, paginatedWords, selectedWordId]);

  const activeWordRef = useRef<VocabWord | null>(activeWord);
  activeWordRef.current = activeWord;

  useEffect(() => {
    if (isLevelLocked || !activeWord) return;
    prefetchChineseTts([activeWord.hanzi, activeWord.exampleHanzi]);
  }, [activeWord, isLevelLocked]);

  const activeChars = useMemo(() => {
    if (!activeWord) return [];
    return extractHanziChars(activeWord.hanzi);
  }, [activeWord]);

  const activeChar = activeChars[activeCharIdx] || activeChars[0] || "";

  const evaluateVocabVoice = async (
    w: VocabWord,
    targetType: "word" | "example",
    spokenText: string,
    audioBase64?: string,
    mimeType?: string
  ) => {
    const targetHanzi = targetType === "word" ? w.hanzi : w.exampleHanzi;
    const targetPinyin = targetType === "word" ? w.pinyin : w.examplePinyin;
    const targetMeaning = targetType === "word" ? w.meaning : w.exampleMeaning;
    const evalKey = `${w.id}:${targetType}`;

    setVoiceEvalError(null);

    const userAudioDataUrl = buildAudioDataUrl(audioBase64, mimeType);

    // Only shortcut when there is no recorded audio (e.g. text-only SpeechRecognition fallback)
    if (
      !audioBase64 &&
      spokenText &&
      normalizeHanzi(spokenText) === normalizeHanzi(targetHanzi)
    ) {
      const chars = extractHanziChars(targetHanzi).map((ch) => ({
        char: ch,
        status: "match" as const,
      }));
      setVoiceEvals((prev) => ({
        ...prev,
        [evalKey]: {
          accuracyScore: 88,
          status: "good",
          spokenHanzi: spokenText,
          spokenPinyin: targetPinyin,
          feedbackVi:
            targetType === "word"
              ? "Phát âm khớp tốt qua nhận diện văn bản! Bật ghi âm AI để hệ thống chấm chi tiết thanh điệu đến 100%."
              : "Khớp tốt câu ví dụ qua nhận diện văn bản (chưa kiểm tra thanh điệu qua âm thanh gốc).",
          toneTips: [],
          charComparisons: chars,
          charCorrections: [],
          userAudioDataUrl,
        },
      }));
      return;
    }

    const requestId = ++evalRequestIdRef.current;
    setEvaluatingVoiceTarget({ wordId: w.id, targetType });
    try {
      const evalResult = await evaluateSpeakingWithRetry(
        {
          level: w.level,
          targetHanzi,
          targetPinyin,
          targetMeaning,
          spokenText,
          audioBase64: audioBase64 || "",
          mimeType: mimeType || "audio/wav",
          userAudioDataUrl,
        },
        "Không thể phân tích lỗi phát âm lúc này. Vui lòng thử lại."
      );
      if (evalRequestIdRef.current !== requestId) return;
      setVoiceEvals((prev) => ({
        ...prev,
        [evalKey]: evalResult,
      }));
    } catch (err) {
      if (evalRequestIdRef.current !== requestId) return;
      setVoiceEvalError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi phân tích phát âm."
      );
    } finally {
      if (evalRequestIdRef.current === requestId) {
        setEvaluatingVoiceTarget(null);
      }
    }
  };

  const micLang =
    micTarget === "search"
      ? "auto"
      : micTarget === "topic"
        ? "vi-VN"
        : "zh-CN";

  const mic = useChineseSpeechInput({
    lang: micLang,
    onEmptyOrError: () => setMicTarget(null),
    onTranscript: ({ transcript, audioBase64, mimeType }) => {
      const target = micTargetRef.current;
      const clean = transcript.trim();
      setMicTarget(null);
      if (!target) return;

      if (target === "search") {
        if (clean) setSearchQuery(clean);
      } else if (target === "topic") {
        if (clean) setTopicInput(clean);
      } else if (
        (target === "word" || target === "example") &&
        activeWordRef.current
      ) {
        if (!clean && !audioBase64) return;
        void evaluateVocabVoice(
          activeWordRef.current,
          target,
          clean,
          audioBase64,
          mimeType
        );
      }
    },
  });

  const handleToggleMic = (target: Exclude<VocabMicTarget, null>) => {
    if (isLevelLocked) return;
    if (mic.isListening && micTarget === target) {
      mic.stop();
      return;
    }
    if (mic.isListening || mic.isTranscribing || evaluatingVoiceTarget) {
      mic.cancel();
    }
    mic.clearError();
    setVoiceEvalError(null);
    setMicTarget(target);
    micTargetRef.current = target;
    const nextLang =
      target === "search" ? "auto" : target === "topic" ? "vi-VN" : "zh-CN";
    const isPronunciationCheck = target === "word" || target === "example";
    mic.start(nextLang, {
      preferRecorder: isPronunciationCheck,
      autoTranscribeOnStop: !isPronunciationCheck,
    });
  };

  const handleRowWordMic = (word: VocabWord) => {
    if (isLevelLocked) return;
    const isSameWordActive =
      mic.isListening && micTarget === "word" && activeWord?.id === word.id;
    if (isSameWordActive) {
      mic.stop();
      return;
    }
    if (mic.isListening || mic.isTranscribing || evaluatingVoiceTarget) {
      mic.cancel();
    }
    mic.clearError();
    setVoiceEvalError(null);
    setSelectedWordId(word.id);
    setActiveCharIdx(0);
    activeWordRef.current = word;
    setMicTarget("word");
    micTargetRef.current = "word";
    mic.start("zh-CN", {
      preferRecorder: true,
      autoTranscribeOnStop: false,
    });
  };

  const handleSelectWord = (word: VocabWord) => {
    mic.cancel();
    setMicTarget(null);
    setVoiceEvalError(null);
    setSelectedWordId(word.id);
    setActiveCharIdx(0);
  };

  useEffect(() => {
    if (isLevelLocked) {
      mic.cancel();
      setMicTarget(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLevelLocked]);

  const handleGenerateMore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLevelLocked) return;
    setGenerating(true);
    setGenError(null);
    const topic = topicInput.trim() || "Giao tiếp & đời sống thực tế";
    try {
      const existingWords = safeWords
        .filter((w) => w.level === selectedLevel)
        .map((w) => w.hanzi);
      const res = await fetch("/api/vocabulary/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: selectedLevel,
          topic,
          existingWords,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        retryAfterSeconds?: number;
        words?: Omit<VocabWord, "id" | "level">[];
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          const topicMatched = safeWords.find(
            (w) =>
              w.level === selectedLevel &&
              topic &&
              (w.meaning.toLowerCase().includes(topic.toLowerCase()) ||
                w.hanzi.includes(topic) ||
                w.partOfSpeech.toLowerCase().includes(topic.toLowerCase()))
          );
          if (topicMatched) {
            setSelectedWordId(topicMatched.id);
            setActiveCharIdx(0);
          }
          throw new Error(
            `Hạn mức tạo từ AI miễn phí tạm hết — toàn bộ ${safeWords.filter((w) => w.level === selectedLevel).length} từ chuẩn HSK ${selectedLevel} có sẵn bên dưới vẫn học, nghe và chấm đọc bình thường.`
          );
        }
        throw new Error(data.error || "Không thể tạo thêm từ vựng.");
      }
      const created: VocabWord[] = (data.words || []).map(
        (item: Omit<VocabWord, "id" | "level">, idx: number) => ({
          ...item,
          id: `ai-h${selectedLevel}-${Date.now()}-${idx}`,
          level: selectedLevel,
          isAiGenerated: true,
        })
      );
      if (created.length > 0) {
        onAddWords(created);
        setSelectedWordId(created[0].id);
        setActiveCharIdx(0);
        setTopicInput("");
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setGenerating(false);
    }
  };

  const totalInLevel = safeWords.filter((w) => w.level === selectedLevel).length;
  const masteredInLevel = safeWords.filter(
    (w) => w.level === selectedLevel && safeMasteredIds.includes(w.id)
  ).length;

  return (
    <div className="space-y-3.5 sm:space-y-6">
      {isLevelLocked && (
        <LockedPreviewBanner
          lockedLevel={selectedLevel}
          maxUnlockedLevel={maxUnlockedLevel}
          featureDescription="học thuộc, nghe phát âm, luyện đọc hay thêm từ"
          onOpenLevelUpExam={onOpenLevelUpExam}
        />
      )}

      {/* Top toolbar: search, filter, and AI curriculum expansion */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          <div className="relative flex-1 w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={
                mic.isListening && micTarget === "search" && mic.interimText
                  ? mic.interimText
                  : searchQuery
              }
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Tìm từ vựng HSK ${selectedLevel} (Hán, Pinyin, Nghĩa)...`}
              className="w-full min-h-[42px] sm:min-h-0 pl-9 pr-11 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700"
            />
            {mic.supported && (
              <button
                type="button"
                disabled={isLevelLocked || (mic.isTranscribing && micTarget === "search")}
                onClick={() => handleToggleMic("search")}
                aria-label="Tìm từ vựng bằng giọng nói"
                title={isLevelLocked ? "Cần mở khóa cấp độ để dùng micro" : "Nói tiếng Trung hoặc tiếng Việt để tìm từ"}
                className={`absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  mic.isListening && micTarget === "search"
                    ? "bg-red-700 text-white"
                    : "text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                }`}
              >
                {mic.isTranscribing && micTarget === "search" ? (
                  <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                ) : mic.isListening && micTarget === "search" ? (
                  <Square className="w-3.5 h-3.5 sm:w-3 sm:h-3 fill-current" />
                ) : (
                  <Mic className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start max-w-full overflow-x-auto no-scrollbar">
            {(
              [
                { id: "all", label: `Tất cả (${totalInLevel})` },
                { id: "unmastered", label: "Chưa thuộc" },
                { id: "mastered", label: `Đã thuộc (${masteredInLevel})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap font-mono-tabular border ${
                  filterMode === tab.id
                    ? theme.activeTabClass
                    : `border-transparent text-slate-600 dark:text-slate-400 ${theme.hoverBorderClass}`
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* AI Topic Expansion Form */}
        <form onSubmit={handleGenerateMore} className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 min-w-0 sm:flex-initial">
            <input
              type="text"
              disabled={isLevelLocked}
              value={
                mic.isListening && micTarget === "topic" && mic.interimText
                  ? mic.interimText
                  : topicInput
              }
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder={isLevelLocked ? `HSK ${selectedLevel} đang khóa` : `Chủ đề mở rộng HSK ${selectedLevel}...`}
              className="w-full sm:w-56 min-h-[42px] sm:min-h-0 pl-3 pr-10 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
            />
            {mic.supported && (
              <button
                type="button"
                disabled={isLevelLocked || (mic.isTranscribing && micTarget === "topic")}
                onClick={() => handleToggleMic("topic")}
                aria-label="Nói chủ đề tiếng Việt"
                title={isLevelLocked ? "Cần mở khóa cấp độ để dùng micro" : "Nói chủ đề bằng giọng nói"}
                className={`absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  mic.isListening && micTarget === "topic"
                    ? "bg-red-700 text-white"
                    : "text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                }`}
              >
                {mic.isTranscribing && micTarget === "topic" ? (
                  <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                ) : mic.isListening && micTarget === "topic" ? (
                  <Square className="w-3.5 h-3.5 sm:w-3 sm:h-3 fill-current" />
                ) : (
                  <Mic className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                )}
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isLevelLocked || generating}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isLevelLocked ? (
              <Lock className="w-3.5 h-3.5" />
            ) : generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {isLevelLocked ? "Đang khóa" : generating ? "Đang tạo..." : "Thêm 6 từ AI"}
          </button>
        </form>
      </div>

      {genError && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200 text-xs px-4 py-3 rounded-lg">
          {genError}
        </div>
      )}

      {(mic.isListening || mic.isTranscribing) && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {mic.isTranscribing ? (
              <Loader2 className="w-4 h-4 text-red-700 dark:text-red-400 animate-spin shrink-0" />
            ) : (
              <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                {[0.08, 0.2, 0.35, 0.52, 0.72].map((threshold, idx) => {
                  const active = mic.audioLevel >= threshold;
                  const heightCls =
                    idx === 0
                      ? "h-1.5"
                      : idx === 1
                        ? "h-2.5"
                        : idx === 2
                          ? "h-3.5"
                          : idx === 3
                            ? "h-4"
                            : "h-3";
                  return (
                    <span
                      key={threshold}
                      className={`w-1 rounded-full transition-colors ${heightCls} ${
                        active ? "bg-red-700 dark:bg-red-500" : "bg-red-200 dark:bg-red-900"
                      }`}
                    />
                  );
                })}
              </div>
            )}
            <div className="text-xs text-red-900 dark:text-red-200 min-w-0">
              <span className="font-semibold">
                {mic.isTranscribing
                  ? "Đang nhận diện giọng nói..."
                  : micTarget === "search"
                    ? "Đang nghe từ tìm kiếm — hãy nói rõ rồi bấm Dừng"
                    : micTarget === "topic"
                      ? "Đang nghe chủ đề tiếng Việt — hãy nói rõ rồi bấm Dừng"
                      : micTarget === "example"
                        ? "Đang thu câu ví dụ — hãy đọc rõ rồi bấm Dừng"
                        : `Đang thu phát âm${activeWord ? ` (${activeWord.hanzi})` : ""} — hãy nói rõ rồi bấm Dừng`}
              </span>
            </div>
          </div>

          {mic.isListening && (
            <button
              type="button"
              onClick={mic.stop}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3 fill-current" />
              {micTarget === "word" || micTarget === "example"
                ? "Dừng & chấm phát âm"
                : "Dừng & nhận diện"}
            </button>
          )}
        </div>
      )}

      <MicErrorBanner
        error={mic.error}
        disabled={mic.isTranscribing}
        onRetry={() => handleToggleMic(micTarget || "word")}
        onDismiss={mic.clearError}
      />

      {/* Main 2-column vocabulary workspace (word list first on mobile with compact height so both list and active card stay visible) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left on Desktop / Top on Mobile: Word index list */}
        <div className="order-1 lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              Danh sách từ vựng HSK {selectedLevel}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              {levelWords.length} mục
            </span>
          </div>

          {levelWords.length === 0 ? (
            <div className="p-6 sm:p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Không tìm thấy từ vựng phù hợp bộ lọc hiện tại.
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[210px] sm:max-h-[280px] lg:max-h-[600px] overflow-y-auto">
                {paginatedWords.map((word) => {
                  const isSelected = activeWord?.id === word.id;
                  const isMastered = masteredIds.includes(word.id);
                  const isRowListening =
                    mic.isListening && micTarget === "word" && isSelected;
                  const isRowBusy =
                    (mic.isTranscribing && micTarget === "word" && isSelected) ||
                    (evaluatingVoiceTarget?.wordId === word.id &&
                      evaluatingVoiceTarget.targetType === "word");
                  const rowEval = voiceEvals[`${word.id}:word`] || null;

                  return (
                    <div
                      key={word.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectWord(word)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectWord(word);
                        }
                      }}
                      className={`w-full text-left px-3.5 sm:px-4 py-2 sm:py-3 border flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? `${theme.activeSoftClass} ring-inset rounded-lg`
                          : `border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 ${theme.hoverBorderClass}`
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {getVocabIconUrl(word.hanzi) && (
                            <img
                              src={getVocabIconUrl(word.hanzi)}
                              alt={word.meaning}
                              loading="lazy"
                              className="w-8 h-8 rounded-lg object-contain bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-0.5 shrink-0"
                            />
                          )}
                          <span className="font-hanzi text-xl font-semibold text-slate-900 dark:text-slate-100">
                            {word.hanzi}
                          </span>
                          <div className="inline-flex items-center gap-1.5 sm:gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isLevelLocked}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isLevelLocked) speakChinese(word.hanzi);
                              }}
                              aria-label={`Nghe phát âm ${word.hanzi}`}
                              title={isLevelLocked ? "Cần mở khóa HSK để nghe" : `Nghe ${word.hanzi}`}
                              className="min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 rounded-lg sm:rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            {mic.supported && (
                              <button
                                type="button"
                                disabled={isLevelLocked || isRowBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRowWordMic(word);
                                }}
                                aria-label={`Luyện đọc ${word.hanzi}`}
                                title={isLevelLocked ? "Cần mở khóa HSK để luyện đọc" : `Đọc ${word.hanzi} qua micro`}
                                className={`min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 rounded-lg sm:rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  isRowListening
                                    ? "bg-red-700 text-white ring-2 ring-red-200 dark:ring-red-900"
                                    : "bg-slate-100 dark:bg-slate-800 hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400"
                                }`}
                              >
                                {isRowBusy ? (
                                  <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                                ) : isRowListening ? (
                                  <Square className="w-3.5 h-3.5 fill-current" />
                                ) : (
                                  <Mic className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                          <span className="text-xs font-medium text-red-700 dark:text-red-400">
                            {word.pinyin}
                          </span>
                          {isRowListening && (
                            <span className="text-[11px] font-medium text-red-700 dark:text-red-400">
                              Đang nghe...
                            </span>
                          )}
                          {rowEval && typeof rowEval.accuracyScore === "number" && (
                            <span
                              className={`text-[11px] font-mono-tabular font-semibold ${
                                rowEval.accuracyScore >= 85
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : rowEval.accuracyScore >= 70
                                    ? "text-amber-700 dark:text-amber-400"
                                    : "text-red-700 dark:text-red-400"
                              }`}
                            >
                              {rowEval.accuracyScore}%
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {word.meaning}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {word.partOfSpeech}
                        </span>
                        <button
                          type="button"
                          disabled={isLevelLocked}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isLevelLocked) onToggleMastered(word.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.stopPropagation();
                            }
                          }}
                          aria-label={
                            isMastered
                              ? `Bỏ đánh dấu đã đọc ${word.hanzi}`
                              : `Đánh dấu đã đọc ${word.hanzi}`
                          }
                          title={
                            isLevelLocked
                              ? "Cần mở khóa HSK để đánh dấu"
                              : isMastered
                                ? "Đã đọc / thuộc (bấm để bỏ đánh dấu)"
                                : "Đánh dấu đã đọc / thuộc"
                          }
                          className="min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] flex items-center justify-center rounded-full hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {isMastered ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 hover:text-emerald-600 dark:hover:text-emerald-400" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {(safePage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(safePage * ITEMS_PER_PAGE, levelWords.length)} / {levelWords.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 sm:py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Trước
                    </button>
                    <span className="px-2 font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                      {safePage}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1.5 sm:py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      Sau
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right on Desktop / Second on Mobile: Detailed Card Stage with Stroke Preview & Example Sentence */}
        <div ref={detailCardRef} className="order-2 lg:col-span-7">
          {activeWord ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6">
              {/* Word Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span>HSK {activeWord.level}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeWord.partOfSpeech}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{activeWord.strokesCount} nét</span>
                    {activeWord.isAiGenerated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-indigo-700 dark:text-indigo-400 font-medium">Mở rộng AI</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {getVocabIconUrl(activeWord.hanzi) && (
                      <img
                        src={getVocabIconUrl(activeWord.hanzi)}
                        alt={activeWord.meaning}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain bg-white dark:bg-slate-800 border border-emerald-200/80 dark:border-emerald-800/60 p-1 shadow-xs shrink-0"
                      />
                    )}
                    <h3 className="font-hanzi text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-100 tracking-wide">
                      {activeWord.hanzi}
                    </h3>
                    <button
                      type="button"
                      disabled={isLevelLocked}
                      onClick={() => {
                        if (!isLevelLocked) speakChinese(activeWord.hanzi);
                      }}
                      aria-label={`Nghe phát âm ${activeWord.hanzi}`}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                    {mic.supported && (
                      <button
                        type="button"
                        disabled={
                          isLevelLocked ||
                          (mic.isTranscribing && micTarget === "word") ||
                          (evaluatingVoiceTarget?.wordId === activeWord.id &&
                            evaluatingVoiceTarget.targetType === "word")
                        }
                        onClick={() => handleToggleMic("word")}
                        className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          mic.isListening && micTarget === "word"
                            ? "bg-red-700 text-white ring-2 ring-red-200 dark:ring-red-900"
                            : "bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400"
                        }`}
                      >
                        {(mic.isTranscribing && micTarget === "word") ||
                        (evaluatingVoiceTarget?.wordId === activeWord.id &&
                          evaluatingVoiceTarget.targetType === "word") ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : mic.isListening && micTarget === "word" ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                        {(mic.isTranscribing && micTarget === "word") ||
                        (evaluatingVoiceTarget?.wordId === activeWord.id &&
                          evaluatingVoiceTarget.targetType === "word")
                          ? "Đang chấm..."
                          : mic.isListening && micTarget === "word"
                            ? "Dừng nói"
                            : "Đọc từ này"}
                      </button>
                    )}
                  </div>

                  {evaluatingVoiceTarget?.wordId === activeWord.id &&
                    evaluatingVoiceTarget.targetType === "word" && (
                      <div className="mt-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                        <Loader2 className="w-4 h-4 animate-spin text-red-700 dark:text-red-400" />
                        <span>Đang nghe phân tích thanh điệu &amp; độ chuẩn xác phát âm...</span>
                      </div>
                    )}

                  {voiceEvalError && !evaluatingVoiceTarget && (
                    <div className="mt-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200 text-xs px-3 py-2 rounded-lg">
                      {voiceEvalError}
                    </div>
                  )}

                  {voiceEvals[`${activeWord.id}:word`] && (
                    <div className="mt-3">
                      <PronunciationCorrectionPanel
                        targetHanzi={activeWord.hanzi}
                        targetPinyin={activeWord.pinyin}
                        evaluation={voiceEvals[`${activeWord.id}:word`]}
                        onRetry={() => handleToggleMic("word")}
                      />
                    </div>
                  )}

                  <p className="text-lg font-semibold text-red-700 dark:text-red-400 mt-2">
                    {activeWord.pinyin}
                  </p>
                  <p className="text-base text-slate-800 dark:text-slate-200 font-medium mt-1">
                    {activeWord.meaning}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-col items-stretch gap-2 shrink-0 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={isLevelLocked}
                    onClick={() => onToggleMastered(activeWord.id)}
                    className={`min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                      masteredIds.includes(activeWord.id)
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300"
                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                    }`}
                  >
                    {isLevelLocked ? (
                      <>
                        <Lock className="w-4 h-4 text-slate-400" />
                        Đang khóa HSK {selectedLevel}
                      </>
                    ) : masteredIds.includes(activeWord.id) ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Đã thuộc từ này
                      </>
                    ) : (
                      <>
                        <Circle className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                        Đánh dấu đã thuộc
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isLevelLocked}
                    onClick={() => onPracticeWriting(activeWord)}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isLevelLocked ? <Lock className="w-3.5 h-3.5" /> : <PenTool className="w-3.5 h-3.5" />}
                    Luyện viết chi tiết
                  </button>
                </div>
              </div>

              {/* Writing & Radical Section right inside Vocabulary */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pb-5 border-b border-slate-100 dark:border-slate-800">
                <div className="md:col-span-5 flex flex-col items-center">
                  {activeChars.length > 1 && (
                    <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-3">
                      {activeChars.map((ch, idx) => (
                        <button
                          key={`${ch}-${idx}`}
                          type="button"
                          onClick={() => setActiveCharIdx(idx)}
                          className={`min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 px-3 py-1 font-hanzi text-base font-semibold rounded-md transition-colors cursor-pointer ${
                            activeCharIdx === idx
                              ? "bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-xs"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                          }`}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  )}

                  {activeChar && (
                    <StrokeOrderCanvas
                      char={activeChar}
                      size={172}
                      compact
                      locked={isLevelLocked}
                      lockedReason={`Cần qua HSK ${Math.max(1, selectedLevel - 1)} để viết`}
                    />
                  )}
                </div>

                <div className="md:col-span-7 space-y-3">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Cấu tạo & Bộ thủ
                    </h4>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {activeWord.radicalNote}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Cách viết & Bút thuận
                    </h4>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeWord.writingTip}
                    </p>
                  </div>
                </div>
              </div>

              {/* Example Sentence */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <BookOpen className="w-4 h-4 text-red-700 dark:text-red-400" />
                  <span>Câu ví dụ thực tế</span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-xl p-3.5 sm:p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <p className="font-hanzi text-xl text-slate-900 dark:text-slate-100 leading-relaxed">
                      {activeWord.exampleHanzi}
                    </p>
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isLevelLocked}
                        onClick={() => {
                          if (!isLevelLocked) speakChinese(activeWord.exampleHanzi, 0.85);
                        }}
                        aria-label="Nghe câu ví dụ"
                        className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 sm:px-2.5 py-2 sm:py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe</span>
                      </button>
                      {mic.supported && (
                        <button
                          type="button"
                          disabled={
                            isLevelLocked ||
                            (mic.isTranscribing && micTarget === "example") ||
                            (evaluatingVoiceTarget?.wordId === activeWord.id &&
                              evaluatingVoiceTarget.targetType === "example")
                          }
                          onClick={() => handleToggleMic("example")}
                          aria-label="Đọc câu ví dụ bằng micro"
                          className={`min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 sm:px-2.5 py-2 sm:py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            mic.isListening && micTarget === "example"
                              ? "bg-red-700 text-white ring-2 ring-red-200 dark:ring-red-900"
                              : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400"
                          }`}
                        >
                          {(mic.isTranscribing && micTarget === "example") ||
                          (evaluatingVoiceTarget?.wordId === activeWord.id &&
                            evaluatingVoiceTarget.targetType === "example") ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : mic.isListening && micTarget === "example" ? (
                            <Square className="w-3 h-3 fill-current" />
                          ) : (
                            <Mic className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {(mic.isTranscribing && micTarget === "example") ||
                            (evaluatingVoiceTarget?.wordId === activeWord.id &&
                              evaluatingVoiceTarget.targetType === "example")
                              ? "Đang chấm..."
                              : mic.isListening && micTarget === "example"
                                ? "Dừng"
                                : "Nói"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-red-700 dark:text-red-400 font-medium">
                    {activeWord.examplePinyin}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {activeWord.exampleMeaning}
                  </p>
                </div>

                {evaluatingVoiceTarget?.wordId === activeWord.id &&
                  evaluatingVoiceTarget.targetType === "example" && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
                      <Loader2 className="w-4 h-4 animate-spin text-red-700 dark:text-red-400" />
                      <span>Đang nghe phân tích phát âm câu ví dụ...</span>
                    </div>
                  )}

                {voiceEvals[`${activeWord.id}:example`] && (
                  <PronunciationCorrectionPanel
                    targetHanzi={activeWord.exampleHanzi}
                    targetPinyin={activeWord.examplePinyin}
                    evaluation={voiceEvals[`${activeWord.id}:example`]}
                    onRetry={() => handleToggleMic("example")}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 sm:p-12 text-center text-slate-500 dark:text-slate-400 text-sm">
              Chọn một từ vựng ở danh sách bên trái để xem chi tiết cách viết, phiên âm và ví dụ.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
