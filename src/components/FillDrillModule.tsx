import { useEffect, useMemo, useRef, useState } from "react";
import { Volume2, CheckCircle2, XCircle, ArrowRight, RotateCcw, HelpCircle, Loader2, Keyboard, Mic, Square, Lock } from "lucide-react";
import { SpeechInputLang, useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import { DrillMode, HSKLevel, VocabWord } from "../types/hsk";
import {
  checkLocalMeaningMatch,
  checkPinyinMatch,
  extractHanziChars,
  normalizeHanzi,
  PINYIN_TONE_BAR,
  speakChinese,
} from "../utils/chineseHelpers";
import LockedPreviewBanner from "./LockedPreviewBanner";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

interface FillDrillModuleProps {
  selectedLevel: HSKLevel;
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  words: VocabWord[];
  onRecordResult: (isCorrect: boolean, word?: VocabWord, mode?: ConcreteMode) => void;
}

type ConcreteMode = Exclude<DrillMode, "mixed">;

interface DrillQuestion {
  word: VocabWord;
  mode: ConcreteMode;
}

const MODE_LABELS: Record<DrillMode, string> = {
  meaning_to_hanzi: "Nghĩa → Chữ Hán",
  meaning_to_pinyin: "Nghĩa → Phiên âm",
  pinyin_to_hanzi: "Phiên âm → Chữ Hán",
  hanzi_to_meaning: "Chữ Hán → Nghĩa",
  mixed: "Tổng hợp 4 chiều",
};

const CONCRETE_MODES: ConcreteMode[] = [
  "meaning_to_hanzi",
  "meaning_to_pinyin",
  "pinyin_to_hanzi",
  "hanzi_to_meaning",
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function FillDrillModule({
  selectedLevel,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  onOpenLevelUpExam,
  words,
  onRecordResult,
}: FillDrillModuleProps) {
  const theme = useActiveAchievementTheme();
  const [drillMode, setDrillMode] = useState<DrillMode>("meaning_to_hanzi");
  const [scope, setScope] = useState<"single" | "cumulative">("single");
  const [sessionId, setSessionId] = useState(1);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [userInput, setUserInput] = useState("");
  const [showCharBank, setShowCharBank] = useState(true);
  const [showHint, setShowHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{
    status: "correct" | "partial" | "wrong";
    title: string;
    detail: string;
  } | null>(null);
  const [sessionScore, setSessionScore] = useState({ correct: 0, total: 0 });

  const inputRef = useRef<HTMLInputElement | null>(null);

  const pool = useMemo(() => {
    return words.filter((w) =>
      scope === "single" ? w.level === selectedLevel : w.level <= selectedLevel
    );
  }, [words, selectedLevel, scope]);

  const questions: DrillQuestion[] = useMemo(() => {
    const picked = shuffleArray(pool).slice(0, Math.min(10, pool.length));
    return picked.map((word, idx) => ({
      word,
      mode:
        drillMode === "mixed"
          ? CONCRETE_MODES[idx % CONCRETE_MODES.length]
          : drillMode,
    }));
  }, [pool, drillMode, sessionId]);

  useEffect(() => {
    setCurrentIdx(0);
    setUserInput("");
    setFeedback(null);
    setShowHint(false);
    setSessionScore({ correct: 0, total: 0 });
  }, [selectedLevel, drillMode, scope, sessionId]);

  const activeQ = questions[currentIdx] || null;
  const isFinished = questions.length > 0 && currentIdx >= questions.length;

  const micLang: SpeechInputLang = !activeQ
    ? "zh-CN"
    : activeQ.mode === "hanzi_to_meaning"
      ? "vi-VN"
      : activeQ.mode === "meaning_to_pinyin"
        ? "pinyin"
        : "zh-CN";

  const mic = useChineseSpeechInput({
    lang: micLang,
    onTranscript: ({ transcript }) => {
      const clean = transcript.trim();
      if (!clean) return;
      setUserInput(clean);
      setTimeout(() => inputRef.current?.focus(), 30);
    },
  });

  useEffect(() => {
    mic.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLevel, drillMode, scope, sessionId, isLevelLocked]);

  // Build scrambled character bank for Hanzi input questions (target chars + distractors from same level)
  const charBank = useMemo(() => {
    if (!activeQ || (activeQ.mode !== "meaning_to_hanzi" && activeQ.mode !== "pinyin_to_hanzi")) {
      return [];
    }
    const targetChars = extractHanziChars(activeQ.word.hanzi);
    const otherChars = shuffleArray(
      pool
        .filter((w) => w.id !== activeQ.word.id)
        .flatMap((w) => extractHanziChars(w.hanzi))
    ).slice(0, Math.max(4, 10 - targetChars.length));

    return shuffleArray([...targetChars, ...otherChars]);
  }, [activeQ, pool]);

  const insertToken = (tok: string) => {
    if (isLevelLocked) return;
    setUserInput((prev) => prev + tok);
    inputRef.current?.focus();
  };

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLevelLocked || !activeQ || feedback || !userInput.trim()) return;

    const { word, mode } = activeQ;

    if (mode === "meaning_to_hanzi" || mode === "pinyin_to_hanzi") {
      const isOk = normalizeHanzi(userInput) === normalizeHanzi(word.hanzi);
      setFeedback({
        status: isOk ? "correct" : "wrong",
        title: isOk ? "Chính xác!" : "Chưa đúng chữ Hán",
        detail: isOk
          ? `Tuyệt vời! "${word.hanzi}" (${word.pinyin}) nghĩa là "${word.meaning}".`
          : `Đáp án chuẩn là "${word.hanzi}" (${word.pinyin}).`,
      });
      setSessionScore((s) => ({ correct: s.correct + (isOk ? 1 : 0), total: s.total + 1 }));
      onRecordResult(isOk, word, mode);
      return;
    }

    if (mode === "meaning_to_pinyin") {
      const match = checkPinyinMatch(userInput, word.pinyin);
      if (match === "exact") {
        setFeedback({
          status: "correct",
          title: "Chính xác tuyệt đối!",
          detail: `Đúng cả âm tiết và thanh điệu: ${word.pinyin} (${word.hanzi}).`,
        });
        setSessionScore((s) => ({ correct: s.correct + 1, total: s.total + 1 }));
        onRecordResult(true, word, mode);
      } else if (match === "tone_mismatch") {
        setFeedback({
          status: "partial",
          title: "Đúng âm tiết, sai thanh điệu",
          detail: `Bạn gõ đúng chữ cái Pinyin, nhưng thanh điệu chuẩn là "${word.pinyin}" (${word.hanzi}).`,
        });
        setSessionScore((s) => ({ correct: s.correct, total: s.total + 1 }));
        onRecordResult(false, word, mode);
      } else {
        setFeedback({
          status: "wrong",
          title: "Chưa đúng phiên âm Pinyin",
          detail: `Phiên âm đúng của "${word.hanzi}" (${word.meaning}) là "${word.pinyin}".`,
        });
        setSessionScore((s) => ({ correct: s.correct, total: s.total + 1 }));
        onRecordResult(false, word, mode);
      }
      return;
    }

    if (mode === "hanzi_to_meaning") {
      if (checkLocalMeaningMatch(userInput, word.meaning)) {
        setFeedback({
          status: "correct",
          title: "Chính xác!",
          detail: `"${word.hanzi}" (${word.pinyin}) nghĩa là "${word.meaning}".`,
        });
        setSessionScore((s) => ({ correct: s.correct + 1, total: s.total + 1 }));
        onRecordResult(true, word, mode);
        return;
      }

      // Try AI semantic synonym verification for Vietnamese answers
      setChecking(true);
      try {
        const res = await fetch("/api/quiz/verify-meaning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hanzi: word.hanzi,
            expectedMeaning: word.meaning,
            userMeaning: userInput,
          }),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            isCorrect?: boolean;
            feedbackVi?: string;
          } | null;
          if (data) {
            const isOk = Boolean(data.isCorrect);
            setFeedback({
              status: isOk ? "correct" : "wrong",
              title: isOk ? "Chính xác (đồng nghĩa hợp lệ)!" : "Chưa khớp nghĩa",
              detail:
                data.feedbackVi ||
                `Nghĩa chuẩn của "${word.hanzi}" (${word.pinyin}) là "${word.meaning}".`,
            });
            setSessionScore((s) => ({ correct: s.correct + (isOk ? 1 : 0), total: s.total + 1 }));
            onRecordResult(isOk, word, mode);
            setChecking(false);
            return;
          }
        }
      } catch {
        // Fallback to local answer below
      }
      setChecking(false);
      setFeedback({
        status: "wrong",
        title: "Chưa khớp nghĩa chuẩn",
        detail: `"${word.hanzi}" (${word.pinyin}) có nghĩa là "${word.meaning}".`,
      });
      setSessionScore((s) => ({ correct: s.correct, total: s.total + 1 }));
      onRecordResult(false, word, mode);
    }
  };

  const handleNext = () => {
    mic.cancel();
    setCurrentIdx((i) => i + 1);
    setUserInput("");
    setFeedback(null);
    setShowHint(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {isLevelLocked && (
        <LockedPreviewBanner
          lockedLevel={selectedLevel}
          maxUnlockedLevel={maxUnlockedLevel}
          featureDescription="trả lời, nghe phát âm hay làm bài tập"
          onOpenLevelUpExam={onOpenLevelUpExam}
        />
      )}

      {/* Mode & Scope Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(Object.keys(MODE_LABELS) as DrillMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setDrillMode(m)}
              className={`min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer truncate ${
                drillMode === m
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 ${theme.hoverBorderClass}`
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 self-start lg:self-auto w-full lg:w-auto">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setScope("single")}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                scope === "single"
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-400 ${theme.hoverBorderClass}`
              }`}
            >
              Chỉ HSK {selectedLevel}
            </button>
            <button
              type="button"
              onClick={() => setScope("cumulative")}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                scope === "cumulative"
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-400 ${theme.hoverBorderClass}`
              }`}
            >
              Cộng dồn HSK 1–{selectedLevel}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSessionId((n) => n + 1)}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Bộ câu mới
          </button>
        </div>
      </div>

      {/* Main Drill Card */}
      <div className="max-w-3xl mx-auto">
        {isFinished ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 text-center space-y-5">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Hoàn thành lượt luyện tập!
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Chế độ: {MODE_LABELS[drillMode]} · Cấp độ HSK {selectedLevel}
              </p>
            </div>
            <div className="inline-flex items-center gap-6 px-6 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Số câu đúng</p>
                <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                  {sessionScore.correct} / {sessionScore.total}
                </p>
              </div>
              <div className="w-px h-8 bg-slate-200 dark:bg-slate-700" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Độ chính xác</p>
                <p className="text-2xl font-bold font-mono-tabular text-red-700 dark:text-red-400">
                  {sessionScore.total > 0
                    ? Math.round((sessionScore.correct / sessionScore.total) * 100)
                    : 0}
                  %
                </p>
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setSessionId((n) => n + 1)}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer"
              >
                Luyện bộ câu mới
              </button>
            </div>
          </div>
        ) : activeQ ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-8 space-y-5 sm:space-y-6">
            {/* Progress & Question Type Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pb-3.5 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {MODE_LABELS[activeQ.mode]}
                </span>
                <span aria-hidden="true">·</span>
                <span>HSK {activeQ.word.level}</span>
                <span aria-hidden="true">·</span>
                <span>{activeQ.word.partOfSpeech}</span>
              </div>
              <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                Câu {currentIdx + 1} / {questions.length} · Đúng {sessionScore.correct}
              </span>
            </div>

            {/* Prompt Display */}
            <div className="text-center py-2.5 sm:py-4 space-y-2.5 sm:space-y-3">
              {activeQ.mode === "meaning_to_hanzi" && (
                <>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Điền chữ Hán tương ứng với nghĩa tiếng Việt:
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 text-balance">
                    {activeQ.word.meaning}
                  </p>
                  {showHint && (
                    <p className="text-sm font-medium text-red-700 dark:text-red-400">
                      Gợi ý Pinyin: {activeQ.word.pinyin}
                    </p>
                  )}
                </>
              )}

              {activeQ.mode === "meaning_to_pinyin" && (
                <>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Điền phiên âm Pinyin tương ứng với nghĩa tiếng Việt:
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 text-balance">
                    {activeQ.word.meaning}
                  </p>
                  <p className="font-hanzi text-2xl text-slate-400 dark:text-slate-500">
                    ({activeQ.word.hanzi})
                  </p>
                </>
              )}

              {activeQ.mode === "pinyin_to_hanzi" && (
                <>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Điền chữ Hán tương ứng với phiên âm:
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <p className="text-2xl sm:text-3xl font-bold text-red-700 dark:text-red-400">
                      {activeQ.word.pinyin}
                    </p>
                    <button
                      type="button"
                      disabled={isLevelLocked}
                      onClick={() => {
                        if (!isLevelLocked) speakChinese(activeQ.word.hanzi);
                      }}
                      aria-label="Nghe phát âm"
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  </div>
                  {showHint && (
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Gợi ý nghĩa: {activeQ.word.meaning}
                    </p>
                  )}
                </>
              )}

              {activeQ.mode === "hanzi_to_meaning" && (
                <>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Điền nghĩa tiếng Việt tương ứng với chữ Hán:
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <p className="font-hanzi text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-100">
                      {activeQ.word.hanzi}
                    </p>
                    <button
                      type="button"
                      disabled={isLevelLocked}
                      onClick={() => {
                        if (!isLevelLocked) speakChinese(activeQ.word.hanzi);
                      }}
                      aria-label="Nghe phát âm"
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  </div>
                  {showHint && (
                    <p className="text-sm font-medium text-red-700 dark:text-red-400">
                      Gợi ý Pinyin: {activeQ.word.pinyin}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Answer Form */}
            <form onSubmit={handleCheck} className="space-y-3.5 sm:space-y-4">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  ref={inputRef}
                  type="text"
                  value={
                    mic.isListening && mic.interimText ? mic.interimText : userInput
                  }
                  disabled={isLevelLocked || Boolean(feedback) || checking}
                  onChange={(e) => setUserInput(e.target.value)}
                  placeholder={
                    isLevelLocked
                      ? `HSK ${selectedLevel} đang khóa — Chỉ xem câu hỏi mẫu`
                      : activeQ.mode === "meaning_to_hanzi" || activeQ.mode === "pinyin_to_hanzi"
                        ? "Nói Micro hoặc nhập chữ Hán..."
                        : activeQ.mode === "meaning_to_pinyin"
                          ? "Nói tiếng Trung hoặc nhập Pinyin (vd: nǐ hǎo)..."
                          : "Nói tiếng Việt hoặc nhập nghĩa..."
                  }
                  className={`flex-1 px-4 py-3 text-base bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:outline-none focus:border-red-700 disabled:bg-slate-50 dark:disabled:bg-slate-800/60 disabled:cursor-not-allowed ${
                    activeQ.mode === "meaning_to_hanzi" || activeQ.mode === "pinyin_to_hanzi"
                      ? "font-hanzi text-xl"
                      : ""
                  }`}
                />

                {!feedback && mic.supported && (
                  <button
                    type="button"
                    disabled={isLevelLocked || checking || mic.isTranscribing}
                    onClick={() => {
                      if (isLevelLocked) return;
                      if (mic.isListening) {
                        mic.stop();
                      } else {
                        mic.clearError();
                        mic.start(micLang);
                      }
                    }}
                    className={`min-h-[44px] px-4 py-3 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 ${
                      mic.isListening
                        ? "bg-red-700 text-white ring-4 ring-red-100 dark:ring-red-950"
                        : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {mic.isTranscribing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : mic.isListening ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                    <span>
                      {mic.isTranscribing
                        ? "Đang nhận..."
                        : mic.isListening
                          ? "Dừng nói"
                          : "Nói Micro"}
                    </span>
                  </button>
                )}

                {!feedback ? (
                  <button
                    type="submit"
                    disabled={isLevelLocked || !userInput.trim() || checking}
                    className="min-h-[44px] px-6 py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
                  >
                    {isLevelLocked ? (
                      <>
                        <Lock className="w-4 h-4" />
                        Đang khóa
                      </>
                    ) : (
                      <>
                        {checking && <Loader2 className="w-4 h-4 animate-spin" />}
                        Kiểm tra
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="min-h-[44px] px-6 py-3 text-sm font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
                  >
                    Câu tiếp theo
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {mic.isListening && (
                <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2 text-xs text-red-900 dark:text-red-200">
                  <span>
                    {micLang === "vi-VN"
                      ? "Đang nghe nghĩa tiếng Việt... Hãy nói rồi bấm Dừng nói."
                      : micLang === "pinyin"
                        ? "Đang nghe tiếng Trung để chuyển sang Pinyin..."
                        : "Đang nghe tiếng Trung để điền chữ Hán..."}
                  </span>
                  <button
                    type="button"
                    onClick={mic.stop}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-red-700 text-white rounded-md cursor-pointer shrink-0"
                  >
                    Dừng nói
                  </button>
                </div>
              )}

              {mic.error && (
                <div className="flex items-center justify-between gap-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-200 text-xs px-3.5 py-2 rounded-xl">
                  <span>{mic.error}</span>
                  <button
                    type="button"
                    onClick={mic.clearError}
                    className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* Input helpers: Tone bar for Pinyin, or Character picker for Hanzi */}
              {!feedback && activeQ.mode === "meaning_to_pinyin" && (
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Chèn nhanh dấu thanh Pinyin (hoặc gõ số 1–4 sau âm tiết, vd: xué → xue2):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:gap-1">
                    {PINYIN_TONE_BAR.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        disabled={isLevelLocked}
                        onClick={() => insertToken(ch)}
                        className={`w-10 h-10 sm:w-8 sm:h-8 text-base sm:text-sm font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 ${theme.hoverBorderClass} disabled:opacity-40 disabled:cursor-not-allowed rounded-md cursor-pointer transition-colors`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!feedback &&
                (activeQ.mode === "meaning_to_hanzi" || activeQ.mode === "pinyin_to_hanzi") && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setShowCharBank((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                        {showCharBank ? "Ẩn bảng chữ Hán chọn nhanh" : "Hiện bảng chữ Hán chọn nhanh"}
                      </button>

                      <button
                        type="button"
                        disabled={isLevelLocked}
                        onClick={() => setShowHint((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        {showHint ? "Ẩn gợi ý" : "Xem gợi ý"}
                      </button>
                    </div>

                    {showCharBank && (
                      <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 sm:p-3 flex flex-wrap gap-1.5 sm:gap-2">
                        {charBank.map((ch, idx) => (
                          <button
                            key={`${ch}-${idx}`}
                            type="button"
                            disabled={isLevelLocked}
                            onClick={() => insertToken(ch)}
                            className={`w-11 h-11 font-hanzi text-xl font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 ${theme.hoverBorderClass} disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer`}
                          >
                            {ch}
                          </button>
                        ))}
                        {userInput.length > 0 && !isLevelLocked && (
                          <button
                            type="button"
                            onClick={() => setUserInput((prev) => prev.slice(0, -1))}
                            className="px-3.5 h-11 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
                          >
                            Xóa 1 chữ
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

              {!feedback && activeQ.mode === "hanzi_to_meaning" && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isLevelLocked}
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    {showHint ? "Ẩn gợi ý Pinyin" : "Xem gợi ý Pinyin"}
                  </button>
                </div>
              )}
            </form>

            {/* Feedback Banner */}
            {feedback && (
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  feedback.status === "correct"
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-950 dark:text-emerald-200"
                    : feedback.status === "partial"
                      ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-950 dark:text-amber-200"
                      : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-950 dark:text-red-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    {feedback.status === "correct" ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle
                        className={`w-5 h-5 shrink-0 ${
                          feedback.status === "partial"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      />
                    )}
                    <span>{feedback.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakChinese(activeQ.word.hanzi)}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 rounded-md border border-black/10 dark:border-white/10 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe lại
                  </button>
                </div>
                <p className="text-sm leading-relaxed">{feedback.detail}</p>
                <div className="pt-2 border-t border-black/10 dark:border-white/10 text-xs space-y-0.5">
                  <p className="font-hanzi text-sm font-medium">{activeQ.word.exampleHanzi}</p>
                  <p className="opacity-80">{activeQ.word.exampleMeaning}</p>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
