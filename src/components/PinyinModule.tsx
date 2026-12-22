import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Loader2,
  Mic,
  Search,
  Square,
  Volume2,
} from "lucide-react";
import {
  getPinyinCardImage,
  getToneCardImage,
  PINYIN_FINALS,
  PINYIN_INITIALS,
  PINYIN_MATRIX_CELLS,
  PINYIN_TONES,
  PinyinFinalItem,
  PinyinInitialItem,
  PinyinMatrixCell,
  PinyinToneItem,
  TONE_SANDHI_RULES,
} from "../data/pinyinData";
import { useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import { SpeakingEvaluation } from "../types/hsk";
import {
  buildAudioDataUrl,
  extractHanziChars,
  normalizeHanzi,
  speakChinese,
} from "../utils/chineseHelpers";
import { evaluateSpeakingWithRetry } from "../utils/speakingApi";
import MicErrorBanner from "./MicErrorBanner";
import PronunciationCorrectionPanel from "./PronunciationCorrectionPanel";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

type PinyinTab = "initials" | "finals" | "tones" | "matrix";

interface PracticeTarget {
  key: string;
  label: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
}

const STORAGE_PINYIN_PRACTICED_KEY = "hanngu_hsk30_pinyin_practiced_v1";

function ToneContourSvg({
  points,
  compact = false,
}: {
  points: number[];
  compact?: boolean;
}) {
  const width = compact ? 88 : 220;
  const height = compact ? 44 : 112;
  const padX = compact ? 10 : 28;
  const padY = compact ? 6 : 14;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = points.map((val, idx) => {
    const x =
      points.length === 1
        ? padX + innerW / 2
        : padX + (idx / (points.length - 1)) * innerW;
    // val is 1 (bottom) to 5 (top)
    const y = padY + ((5 - val) / 4) * innerH;
    return { x, y };
  });

  const pathD = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={compact ? "w-22 h-11" : "w-full max-w-[240px] h-28"}
      aria-hidden="true"
    >
      {/* 5 pitch reference lines (levels 5 down to 1) */}
      {[5, 4, 3, 2, 1].map((lvl) => {
        const y = padY + ((5 - lvl) / 4) * innerH;
        return (
          <g key={lvl}>
            <line
              x1={padX}
              y1={y}
              x2={width - (compact ? 6 : 10)}
              y2={y}
              className="stroke-slate-200 dark:stroke-slate-700"
              strokeWidth={1}
              strokeDasharray={lvl === 3 ? "2 2" : undefined}
            />
            {!compact && (
              <text
                x={8}
                y={y + 3.5}
                fontSize="10"
                className="fill-slate-500 dark:fill-slate-400"
                fontFamily="JetBrains Mono, monospace"
              >
                {lvl}
              </text>
            )}
          </g>
        );
      })}
      <path
        d={pathD}
        fill="none"
        className="stroke-emerald-600 dark:stroke-emerald-400"
        strokeWidth={compact ? 2.5 : 3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {coords.map((pt, idx) => (
        <circle
          key={idx}
          cx={pt.x}
          cy={pt.y}
          r={compact ? 2.2 : 3.5}
          className="fill-emerald-600 dark:fill-emerald-400"
        />
      ))}
    </svg>
  );
}

export default function PinyinModule() {
  const theme = useActiveAchievementTheme();
  const [activeTab, setActiveTab] = useState<PinyinTab>("initials");

  // Selection states per tab
  const [selectedInitialSymbol, setSelectedInitialSymbol] = useState<string>(
    PINYIN_INITIALS[0].symbol
  );
  const [selectedFinalSymbol, setSelectedFinalSymbol] = useState<string>(
    PINYIN_FINALS[0].symbol
  );
  const [selectedToneNum, setSelectedToneNum] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [selectedMatrixSyllable, setSelectedMatrixSyllable] = useState<string>(
    PINYIN_MATRIX_CELLS[0].syllable
  );
  const [matrixSearch, setMatrixSearch] = useState("");

  // Active target for Microphone Pronunciation Practice
  const [practiceTarget, setPracticeTarget] = useState<PracticeTarget>({
    key: `init-${PINYIN_INITIALS[0].symbol}`,
    label: `Thanh mẫu ${PINYIN_INITIALS[0].symbol}`,
    hanzi: PINYIN_INITIALS[0].carrierHanzi,
    pinyin: PINYIN_INITIALS[0].carrierPinyin,
    meaning: `Âm mẫu thanh mẫu ${PINYIN_INITIALS[0].symbol}`,
  });

  const [practicedKeys, setPracticedKeys] = useState<string[]>(() => {
    try {
      const raw = getUserStorageItem(STORAGE_PINYIN_PRACTICED_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setUserStorageItem(
      STORAGE_PINYIN_PRACTICED_KEY,
      JSON.stringify(practicedKeys)
    );
  }, [practicedKeys]);

  const [useAiAudioMode, setUseAiAudioMode] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evaluations, setEvaluations] = useState<
    Record<string, SpeakingEvaluation>
  >({});

  // Grouped Initials & Finals
  const groupedInitials = useMemo(() => {
    const groups: Array<{ name: string; items: PinyinInitialItem[] }> = [];
    for (const item of PINYIN_INITIALS) {
      const existing = groups.find((g) => g.name === item.group);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ name: item.group, items: [item] });
      }
    }
    return groups;
  }, []);

  const groupedFinals = useMemo(() => {
    const groups: Array<{ name: string; items: PinyinFinalItem[] }> = [];
    for (const item of PINYIN_FINALS) {
      const existing = groups.find((g) => g.name === item.group);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ name: item.group, items: [item] });
      }
    }
    return groups;
  }, []);

  const activeInitialIndex = useMemo(() => {
    const idx = PINYIN_INITIALS.findIndex((i) => i.symbol === selectedInitialSymbol);
    return idx >= 0 ? idx : 0;
  }, [selectedInitialSymbol]);

  const activeInitial = PINYIN_INITIALS[activeInitialIndex] || PINYIN_INITIALS[0];

  const activeFinalIndex = useMemo(() => {
    const idx = PINYIN_FINALS.findIndex((f) => f.symbol === selectedFinalSymbol);
    return idx >= 0 ? idx : 0;
  }, [selectedFinalSymbol]);

  const activeFinal = PINYIN_FINALS[activeFinalIndex] || PINYIN_FINALS[0];

  const activeTone = useMemo(
    () =>
      PINYIN_TONES.find((t) => t.tone === selectedToneNum) || PINYIN_TONES[0],
    [selectedToneNum]
  );

  const filteredMatrixCells = useMemo(() => {
    const q = matrixSearch.toLowerCase().trim();
    if (!q) return PINYIN_MATRIX_CELLS;
    return PINYIN_MATRIX_CELLS.filter(
      (cell) =>
        cell.syllable.toLowerCase().includes(q) ||
        cell.sampleHanzi.includes(q) ||
        cell.sampleMeaning.toLowerCase().includes(q) ||
        cell.toneVariants.some(
          (v) =>
            v.pinyin.toLowerCase().includes(q) ||
            v.hanzi.includes(q) ||
            v.meaning.toLowerCase().includes(q)
        )
    );
  }, [matrixSearch]);

  const activeMatrixCell: PinyinMatrixCell = useMemo(
    () =>
      PINYIN_MATRIX_CELLS.find((c) => c.syllable === selectedMatrixSyllable) ||
      PINYIN_MATRIX_CELLS[0],
    [selectedMatrixSyllable]
  );

  const selectTargetForMic = (next: PracticeTarget, autoPlay = false) => {
    mic.cancel();
    setEvalError(null);
    setPracticeTarget(next);
    if (autoPlay) {
      speakChinese(next.hanzi, 0.85);
    }
  };

  const handleStepInitial = (delta: number) => {
    const nextIdx =
      (activeInitialIndex + delta + PINYIN_INITIALS.length) %
      PINYIN_INITIALS.length;
    const item = PINYIN_INITIALS[nextIdx];
    setSelectedInitialSymbol(item.symbol);
    const ex = item.examples[0];
    selectTargetForMic(
      {
        key: `init-${item.symbol}`,
        label: `Thanh mẫu ${item.symbol}`,
        hanzi: ex ? ex.hanzi : item.carrierHanzi,
        pinyin: ex ? ex.pinyin : item.carrierPinyin,
        meaning: ex ? ex.meaning : `Âm mẫu ${item.symbol}`,
      },
      false
    );
    speakChinese(item.carrierHanzi, 0.85);
  };

  const handleStepFinal = (delta: number) => {
    const nextIdx =
      (activeFinalIndex + delta + PINYIN_FINALS.length) % PINYIN_FINALS.length;
    const item = PINYIN_FINALS[nextIdx];
    setSelectedFinalSymbol(item.symbol);
    const ex = item.examples[0];
    selectTargetForMic(
      {
        key: `fin-${item.symbol}`,
        label: `Vận mẫu ${item.symbol}`,
        hanzi: ex ? ex.hanzi : item.carrierHanzi,
        pinyin: ex ? ex.pinyin : item.carrierPinyin,
        meaning: ex ? ex.meaning : `Âm mẫu ${item.symbol}`,
      },
      false
    );
    speakChinese(item.carrierHanzi, 0.85);
  };

  // Keep practiceTarget synced when switching tabs or items
  const handleSelectTab = (tab: PinyinTab) => {
    mic.cancel();
    setEvalError(null);
    setActiveTab(tab);
    if (tab === "initials") {
      const firstExample = activeInitial.examples[0];
      setPracticeTarget({
        key: `init-${activeInitial.symbol}`,
        label: `Thanh mẫu ${activeInitial.symbol}`,
        hanzi: firstExample ? firstExample.hanzi : activeInitial.carrierHanzi,
        pinyin: firstExample ? firstExample.pinyin : activeInitial.carrierPinyin,
        meaning: firstExample
          ? firstExample.meaning
          : `Âm mẫu ${activeInitial.symbol}`,
      });
    } else if (tab === "finals") {
      const firstExample = activeFinal.examples[0];
      setPracticeTarget({
        key: `fin-${activeFinal.symbol}`,
        label: `Vận mẫu ${activeFinal.symbol}`,
        hanzi: firstExample ? firstExample.hanzi : activeFinal.carrierHanzi,
        pinyin: firstExample ? firstExample.pinyin : activeFinal.carrierPinyin,
        meaning: firstExample
          ? firstExample.meaning
          : `Âm mẫu ${activeFinal.symbol}`,
      });
    } else if (tab === "tones") {
      const ex = activeTone.minimalPair[0];
      setPracticeTarget({
        key: `tone-${activeTone.tone}-${ex.hanzi}`,
        label: activeTone.name,
        hanzi: ex.hanzi,
        pinyin: ex.pinyin,
        meaning: ex.meaning,
      });
    } else if (tab === "matrix") {
      const v = activeMatrixCell.toneVariants[0];
      setPracticeTarget({
        key: `matrix-${activeMatrixCell.syllable}-${v.tone}`,
        label: `Âm tiết ${v.pinyin}`,
        hanzi: v.hanzi,
        pinyin: v.pinyin,
        meaning: v.meaning,
      });
    }
  };

  const practiceTargetRef = useRef(practiceTarget);
  practiceTargetRef.current = practiceTarget;

  const evaluatePinyinSpeech = async (payload: {
    transcript: string;
    audioBase64?: string;
    mimeType?: string;
  }) => {
    const target = practiceTargetRef.current;
    if (!target) return;

    setEvalError(null);
    const spokenTrimmed = payload.transcript.trim();
    const userAudioDataUrl = buildAudioDataUrl(payload.audioBase64, payload.mimeType);

    if (
      !payload.audioBase64 &&
      spokenTrimmed &&
      normalizeHanzi(spokenTrimmed) === normalizeHanzi(target.hanzi)
    ) {
      const chars = extractHanziChars(target.hanzi).map((ch) => ({
        char: ch,
        status: "match" as const,
      }));
      const textOnlyEval: SpeakingEvaluation = {
        accuracyScore: 88,
        status: "good",
        spokenHanzi: spokenTrimmed,
        spokenPinyin: target.pinyin,
        feedbackVi: `Phát âm khớp tốt "${target.hanzi}" qua nhận diện văn bản! Bật ghi âm AI để kiểm tra chi tiết thanh điệu.`,
        toneTips: [],
        charComparisons: chars,
        userAudioDataUrl,
      };
      setEvaluations((prev) => ({ ...prev, [target.key]: textOnlyEval }));
      setPracticedKeys((prev) =>
        prev.includes(target.key) ? prev : [...prev, target.key]
      );
      return;
    }

    setEvaluating(true);
    try {
      const result = await evaluateSpeakingWithRetry({
        level: 1,
        targetHanzi: target.hanzi,
        targetPinyin: target.pinyin,
        targetMeaning: target.meaning,
        spokenText: spokenTrimmed,
        audioBase64: payload.audioBase64 || "",
        mimeType: payload.mimeType || "audio/wav",
        userAudioDataUrl,
      });
      setEvaluations((prev) => ({ ...prev, [target.key]: result }));
      if (result.accuracyScore >= 75) {
        setPracticedKeys((prev) =>
          prev.includes(target.key) ? prev : [...prev, target.key]
        );
      }
    } catch (err) {
      setEvalError(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi đánh giá phát âm Pinyin."
      );
    } finally {
      setEvaluating(false);
    }
  };

  const mic = useChineseSpeechInput({
    lang: "zh-CN",
    preferRecorder: useAiAudioMode,
    autoTranscribeOnStop: false,
    onTranscript: (res) => {
      void evaluatePinyinSpeech({
        transcript: res.transcript,
        audioBase64: res.audioBase64,
        mimeType: res.mimeType,
      });
    },
  });

  const activeEval = evaluations[practiceTarget.key];

  // Shared Reusable Mic Practice Box
  const renderMicStudio = () => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-emerald-100/80 dark:border-emerald-900/40">
        <div>
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Thực hành đọc bằng Micro &amp; AI sửa phát âm
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Đang chọn đọc: <strong className="text-slate-800 dark:text-slate-100">{practiceTarget.label}</strong>
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={useAiAudioMode}
            onChange={(e) => {
              mic.cancel();
              setUseAiAudioMode(e.target.checked);
            }}
            className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-emerald-600 focus:ring-emerald-600"
          />
          <span>Ghi âm phân tích giọng bằng AI</span>
        </label>
      </div>

      {/* Selected Target Preview */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F3FAF6] dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl px-3.5 sm:px-4 py-3">
        <div className="flex items-baseline gap-3 flex-wrap min-w-0">
          <span className="font-hanzi text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {practiceTarget.hanzi}
          </span>
          <span className="text-base sm:text-lg font-semibold text-emerald-700 dark:text-emerald-400">
            {practiceTarget.pinyin}
          </span>
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            · {practiceTarget.meaning}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => speakChinese(practiceTarget.hanzi, 0.85)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Nghe</span>
          </button>
          <button
            type="button"
            onClick={() => speakChinese(practiceTarget.hanzi, 0.6)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            0.6x
          </button>
          {mic.supported && (
            <button
              type="button"
              disabled={evaluating || mic.isTranscribing}
              onClick={() => {
                if (mic.isListening) {
                  mic.stop();
                } else {
                  setEvalError(null);
                  mic.clearError();
                  mic.start("zh-CN");
                }
              }}
              aria-label={`Đọc ${practiceTarget.hanzi} qua micro`}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                mic.isListening
                  ? "bg-emerald-600 text-white ring-2 ring-emerald-200 dark:ring-emerald-900"
                  : "bg-slate-900 dark:bg-emerald-800 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white"
              }`}
            >
              {evaluating || mic.isTranscribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : mic.isListening ? (
                <Square className="w-3 h-3 fill-current" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>
                {evaluating || mic.isTranscribing
                  ? "Đang chấm..."
                  : mic.isListening
                    ? "Dừng"
                    : "Nói"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Mic Button Stage */}
      <div className="flex flex-col items-center text-center gap-3 py-2">
        {!mic.supported ? (
          <p className="text-xs text-red-700 dark:text-red-400">
            Trình duyệt chưa hỗ trợ Micro. Vui lòng dùng Chrome, Edge hoặc Safari mới nhất.
          </p>
        ) : (
          <>
            <button
              type="button"
              disabled={evaluating || mic.isTranscribing}
              onClick={() => {
                if (mic.isListening) {
                  mic.stop();
                } else {
                  setEvalError(null);
                  mic.clearError();
                  mic.start("zh-CN");
                }
              }}
              className={`inline-flex items-center justify-center gap-2.5 px-5 sm:px-6 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                mic.isListening
                  ? "bg-emerald-600 text-white shadow-sm ring-4 ring-emerald-100 dark:ring-emerald-950"
                  : "bg-emerald-700 dark:bg-emerald-700 hover:bg-emerald-800 dark:hover:bg-emerald-600 text-white"
              }`}
            >
              {evaluating || mic.isTranscribing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang chấm phát âm...</span>
                </>
              ) : mic.isListening ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Đang nghe... Bấm để dừng &amp; chấm điểm</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Bấm Micro để đọc "{practiceTarget.pinyin}"</span>
                </>
              )}
            </button>

            {mic.isListening && (
              <div className="w-full max-w-sm space-y-1.5">
                {mic.activeMode === "ai_recorder" && (
                  <div className="flex items-center justify-center gap-1 h-5">
                    {[0.25, 0.55, 0.85, 1, 0.75, 0.45, 0.9, 0.6, 0.3].map(
                      (factor, idx) => {
                        const heightPct = Math.max(
                          20,
                          Math.round(mic.audioLevel * factor * 100)
                        );
                        return (
                          <span
                            key={idx}
                            className="w-1 bg-emerald-600 dark:bg-emerald-400 rounded-full transition-all duration-75"
                            style={{ height: `${heightPct}%` }}
                          />
                        );
                      }
                    )}
                  </div>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {mic.interimText ? (
                    <span className="font-hanzi text-base text-slate-900 dark:text-slate-100 font-medium">
                      {mic.interimText}
                    </span>
                  ) : (
                    `Đọc rõ âm "${practiceTarget.pinyin}" (${practiceTarget.hanzi}) vào micro...`
                  )}
                </p>
              </div>
            )}

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Mẹo: Nên bấm chọn các <strong>từ ví dụ</strong> (2 âm tiết) để micro nhận diện chính xác hơn so với đọc 1 âm đơn lẻ.
            </p>
          </>
        )}

        {evalError && !mic.error && (
          <div className="w-full bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-red-800 dark:text-red-300 text-xs px-3.5 py-2.5 rounded-lg text-left">
            {evalError}
          </div>
        )}

        <MicErrorBanner
          className="w-full"
          error={mic.error}
          disabled={evaluating || mic.isTranscribing}
          onRetry={() => {
            setEvalError(null);
            mic.clearError();
            mic.start("zh-CN");
          }}
          onDismiss={mic.clearError}
        />
      </div>

      {/* Detailed Pronunciation Correction Panel */}
      {activeEval && (
        <PronunciationCorrectionPanel
          targetHanzi={practiceTarget.hanzi}
          targetPinyin={practiceTarget.pinyin}
          evaluation={activeEval}
          onRetry={() => {
            setEvaluations((prev) => {
              const next = { ...prev };
              delete next[practiceTarget.key];
              return next;
            });
            mic.start("zh-CN");
          }}
        />
      )}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 transition-colors">
        {(
          [
            { id: "initials", label: "1. Thanh mẫu (23)" },
            { id: "finals", label: "2. Vận mẫu (36)" },
            { id: "tones", label: "3. Thanh điệu & Biến điệu" },
            { id: "matrix", label: "4. Bảng ghép âm Pinyin" },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`min-h-[44px] sm:min-h-0 py-2.5 px-3 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap truncate border ${
                isActive
                  ? theme.activeTabClass
                  : `border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: THANH MẪU (23 INITIALS) */}
      {activeTab === "initials" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left: Grouped 23 Initials Chart */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-5 transition-colors">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bảng 23 Thanh mẫu (Phụ âm đầu)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Bấm vào từng thanh mẫu để nghe và xem hướng dẫn khẩu hình
                </p>
              </div>
              <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                * = Bật hơi
              </span>
            </div>

            <div className="space-y-4">
              {groupedInitials.map((group) => (
                <div key={group.name} className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {group.name}
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {group.items.map((item) => {
                      const isSelected = activeInitial.symbol === item.symbol;
                      const isDone =
                        practicedKeys.includes(`init-${item.symbol}`) ||
                        item.examples.some((ex) =>
                          practicedKeys.includes(`init-${item.symbol}-${ex.hanzi}`)
                        );
                      return (
                        <button
                          key={item.symbol}
                          type="button"
                          onClick={() => {
                            setSelectedInitialSymbol(item.symbol);
                            const ex = item.examples[0];
                            selectTargetForMic(
                              {
                                key: `init-${item.symbol}`,
                                label: `Thanh mẫu ${item.symbol}`,
                                hanzi: ex ? ex.hanzi : item.carrierHanzi,
                                pinyin: ex ? ex.pinyin : item.carrierPinyin,
                                meaning: ex
                                  ? ex.meaning
                                  : `Âm mẫu ${item.symbol}`,
                              },
                              false
                            );
                            speakChinese(item.carrierHanzi, 0.85);
                          }}
                          className={`relative px-2 py-2.5 rounded-lg border text-center transition-colors cursor-pointer ${
                            isSelected
                              ? theme.activeSolidClass
                              : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 ${theme.hoverBorderClass}`
                          }`}
                        >
                          <div className="text-lg font-bold font-mono-tabular leading-tight">
                            {item.symbol}
                            {item.aspirated && (
                              <span
                                className={`ml-0.5 text-xs ${
                                  isSelected ? theme.activeSolidSubtextClass : "text-emerald-700 dark:text-emerald-400"
                                }`}
                                title="Âm bật hơi mạnh"
                              >
                                *
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              isSelected ? theme.activeSolidSubtextClass : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {item.carrierPinyin}
                          </div>
                          {isDone && (
                            <CheckCircle2
                              className={`w-3 h-3 absolute top-1.5 right-1.5 ${
                                isSelected ? "text-white" : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Initial Flashcard Hints + Examples + Mic Studio */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            <div className="bg-[#FAFDFB] dark:bg-[#11201B] border-2 border-dashed border-emerald-300/80 dark:border-emerald-700/60 rounded-2xl p-4 sm:p-6 space-y-5 shadow-[0_8px_24px_-16px_rgba(22,101,52,0.25)] transition-colors">
              {/* Exact Illustrated Pinyin Flashcard Image */}
              {getPinyinCardImage(activeInitial.symbol) && (
                <button
                  type="button"
                  onClick={() => speakChinese(activeInitial.carrierHanzi, 0.85)}
                  title={`Bấm để nghe âm ${activeInitial.symbol}`}
                  className="w-full block rounded-2xl overflow-hidden border border-emerald-200/80 dark:border-emerald-800/60 bg-[#fdfbf6] shadow-xs hover:opacity-95 active:scale-[0.995] transition-all cursor-pointer"
                >
                  <img
                    src={getPinyinCardImage(activeInitial.symbol)}
                    alt={`Thẻ thanh mẫu ${activeInitial.symbol}`}
                    className="w-full h-auto block object-contain"
                  />
                </button>
              )}

              {/* Flashcard Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-dashed border-emerald-200/80 dark:border-emerald-800/60">
                <div className="flex items-center gap-4">
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-2xl bg-[#EEF8F2] dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/70 flex flex-col items-center justify-center shadow-xs">
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-3 rounded-sm bg-emerald-200/80 dark:bg-emerald-700/60 border border-emerald-300/60 dark:border-emerald-600/40" />
                    <span className="text-4xl sm:text-5xl font-bold font-mono-tabular text-emerald-800 dark:text-emerald-300 leading-none">
                      {activeInitial.symbol}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700/90 dark:text-emerald-400 mt-1">
                      {activeInitial.carrierPinyin}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                        {activeInitial.categoryLabelVi || "Thanh mẫu"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          activeInitial.aspirated
                            ? "bg-amber-100/90 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {activeInitial.aspirated ? "Bật hơi mạnh" : "Không bật hơi"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span>Âm đọc mẫu:</span>
                      <span className="font-hanzi text-lg text-emerald-800 dark:text-emerald-300">
                        {activeInitial.carrierHanzi}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                        ({activeInitial.carrierPinyin})
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeInitial.group}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      speakChinese(activeInitial.carrierHanzi, 0.85)
                    }
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe âm chuẩn
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      speakChinese(activeInitial.carrierHanzi, 0.6)
                    }
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    Nghe chậm (0.6x)
                  </button>
                </div>
              </div>

              {/* Flashcard Hints Grid: Cách đọc + Ghi nhớ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white/90 dark:bg-slate-900/70 border border-dashed border-emerald-300 dark:border-emerald-700/70 rounded-xl p-3.5 space-y-2">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 underline decoration-emerald-400/70 underline-offset-4">
                    Cách đọc:
                  </p>
                  {activeInitial.howToReadShortVi && (
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {activeInitial.howToReadShortVi}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeInitial.mouthTipVi}
                  </p>
                  {activeInitial.confusableWith && (
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FBF4D9] dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-700/50 text-amber-900 dark:text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {activeInitial.noteLabelVi || "Dễ nhầm"}: {activeInitial.confusableWith}
                        </span>
                      </span>
                    </div>
                  )}
                </div>

                <div className="bg-[#FDF9E7] dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 rounded-xl p-3.5 space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 underline decoration-amber-400/80 underline-offset-4">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Ghi nhớ:</span>
                  </p>
                  {activeInitial.memoryTipVi && (
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {activeInitial.memoryTipVi}
                    </p>
                  )}
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeInitial.commonMistakeVi}
                  </p>
                </div>
              </div>

              {/* Extended Reading Guide */}
              <div className="bg-[#F2F9F5] dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-xl p-3.5 space-y-1">
                <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  Hướng dẫn chi tiết:
                </p>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeInitial.readingGuideVi}
                </p>
              </div>

              {/* Real Chinese Examples */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    Ví dụ (bấm Nghe hoặc Đọc Mic):
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      selectTargetForMic(
                        {
                          key: `init-${activeInitial.symbol}`,
                          label: `Âm mẫu ${activeInitial.symbol}`,
                          hanzi: activeInitial.carrierHanzi,
                          pinyin: activeInitial.carrierPinyin,
                          meaning: `Âm mẫu thanh mẫu ${activeInitial.symbol}`,
                        },
                        true
                      )
                    }
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Đọc âm đơn ({activeInitial.carrierPinyin})
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white/80 dark:bg-slate-900/60 border border-dashed border-emerald-300/80 dark:border-emerald-800/70 rounded-xl p-2.5">
                  {activeInitial.examples.map((ex) => {
                    const isSelectedTarget =
                      practiceTarget.hanzi === ex.hanzi &&
                      practiceTarget.pinyin === ex.pinyin;
                    return (
                      <div
                        key={`${ex.hanzi}-${ex.pinyin}`}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                          isSelectedTarget
                            ? `${theme.activeSoftClass} ring-inset`
                            : `bg-[#F7FCF9] dark:bg-slate-800/50 border-emerald-100 dark:border-slate-700 ${theme.hoverBorderClass}`
                        }`}
                      >
                        <div className="text-center">
                          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            {ex.pinyin}
                          </div>
                          <div className="font-hanzi text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                            {ex.hanzi}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {ex.meaning}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => speakChinese(ex.hanzi, 0.85)}
                            className="min-h-[38px] sm:min-h-0 flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-1 text-[11px] font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-100/70 dark:bg-emerald-950/60 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70 rounded-lg cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            Nghe
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              selectTargetForMic({
                                key: `init-${activeInitial.symbol}-${ex.hanzi}`,
                                label: `Ví dụ thanh mẫu ${activeInitial.symbol}`,
                                hanzi: ex.hanzi,
                                pinyin: ex.pinyin,
                                meaning: ex.meaning,
                              })
                            }
                            className={`min-h-[38px] sm:min-h-0 flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                              isSelectedTarget
                                ? theme.activeSolidClass
                                : "border-transparent bg-emerald-700 dark:bg-emerald-700 text-white hover:bg-emerald-800 dark:hover:bg-emerald-600"
                            }`}
                          >
                            <Mic className="w-3 h-3" />
                            Đọc
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Flashcard Prev / Next Navigation */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-dashed border-emerald-200/80 dark:border-emerald-800/60">
                <button
                  type="button"
                  onClick={() => handleStepInitial(-1)}
                  className="min-h-[40px] inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-xl cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Lùi
                </button>
                <span className="text-xs font-mono-tabular font-semibold text-emerald-800 dark:text-emerald-300">
                  {activeInitialIndex + 1} / {PINYIN_INITIALS.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleStepInitial(1)}
                  className="min-h-[40px] inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-xl cursor-pointer transition-colors"
                >
                  Tiếp
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {renderMicStudio()}
          </div>
        </div>
      )}

      {/* TAB 2: VẬN MẪU (36 FINALS) */}
      {activeTab === "finals" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left: Grouped 36 Finals */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-5 transition-colors">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Bảng 36 Vận mẫu (Nguyên âm &amp; Vần)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Bấm vào từng vận mẫu để nghe phát âm và xem quy tắc ghép chữ
              </p>
            </div>

            <div className="space-y-4 max-h-[300px] lg:max-h-[620px] overflow-y-auto pr-1">
              {groupedFinals.map((group) => (
                <div key={group.name} className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {group.name}
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {group.items.map((item) => {
                      const isSelected = activeFinal.symbol === item.symbol;
                      const isDone =
                        practicedKeys.includes(`fin-${item.symbol}`) ||
                        item.examples.some((ex) =>
                          practicedKeys.includes(`fin-${item.symbol}-${ex.hanzi}`)
                        );
                      return (
                        <button
                          key={item.symbol}
                          type="button"
                          onClick={() => {
                            setSelectedFinalSymbol(item.symbol);
                            const ex = item.examples[0];
                            selectTargetForMic({
                              key: `fin-${item.symbol}`,
                              label: `Vận mẫu ${item.symbol}`,
                              hanzi: ex ? ex.hanzi : item.carrierHanzi,
                              pinyin: ex ? ex.pinyin : item.carrierPinyin,
                              meaning: ex
                                ? ex.meaning
                                : `Âm mẫu ${item.symbol}`,
                            });
                            speakChinese(item.carrierHanzi, 0.85);
                          }}
                          className={`relative px-2 py-2.5 rounded-lg border text-center transition-colors cursor-pointer ${
                            isSelected
                              ? theme.activeSolidClass
                              : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 ${theme.hoverBorderClass}`
                          }`}
                        >
                          <div className="text-sm sm:text-base font-bold font-mono-tabular leading-tight">
                            {item.symbol}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              isSelected ? theme.activeSolidSubtextClass : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {item.carrierPinyin}
                          </div>
                          {isDone && (
                            <CheckCircle2
                              className={`w-3 h-3 absolute top-1.5 right-1.5 ${
                                isSelected ? "text-white" : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Final Flashcard Hints + Examples + Mic Studio */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            <div className="bg-[#FAFDFB] dark:bg-[#11201B] border-2 border-dashed border-emerald-300/80 dark:border-emerald-700/60 rounded-2xl p-4 sm:p-6 space-y-5 shadow-[0_8px_24px_-16px_rgba(22,101,52,0.25)] transition-colors">
              {/* Exact Illustrated Pinyin Flashcard Image */}
              {getPinyinCardImage(activeFinal.symbol) && (
                <button
                  type="button"
                  onClick={() => speakChinese(activeFinal.carrierHanzi, 0.85)}
                  title={`Bấm để nghe âm ${activeFinal.symbol}`}
                  className="w-full block rounded-2xl overflow-hidden border border-emerald-200/80 dark:border-emerald-800/60 bg-[#fdfbf6] shadow-xs hover:opacity-95 active:scale-[0.995] transition-all cursor-pointer"
                >
                  <img
                    src={getPinyinCardImage(activeFinal.symbol)}
                    alt={`Thẻ vận mẫu ${activeFinal.symbol}`}
                    className="w-full h-auto block object-contain"
                  />
                </button>
              )}

              {/* Flashcard Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-dashed border-emerald-200/80 dark:border-emerald-800/60">
                <div className="flex items-center gap-4">
                  <div className="relative min-w-[84px] sm:min-w-[96px] h-20 sm:h-24 px-3 shrink-0 rounded-2xl bg-[#EEF8F2] dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/70 flex flex-col items-center justify-center shadow-xs">
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-3 rounded-sm bg-emerald-200/80 dark:bg-emerald-700/60 border border-emerald-300/60 dark:border-emerald-600/40" />
                    <span className={`${activeFinal.symbol.length > 4 ? "text-xl sm:text-2xl" : "text-3xl sm:text-4xl"} font-bold font-mono-tabular text-emerald-800 dark:text-emerald-300 leading-none text-center`}>
                      {activeFinal.symbol}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700/90 dark:text-emerald-400 mt-1">
                      {activeFinal.carrierPinyin}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                      {activeFinal.categoryLabelVi || "Vận mẫu"}
                    </span>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span>Âm đọc mẫu:</span>
                      <span className="font-hanzi text-lg text-emerald-800 dark:text-emerald-300">
                        {activeFinal.carrierHanzi}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                        ({activeFinal.carrierPinyin})
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeFinal.group}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => speakChinese(activeFinal.carrierHanzi, 0.85)}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe âm chuẩn
                  </button>
                  <button
                    type="button"
                    onClick={() => speakChinese(activeFinal.carrierHanzi, 0.6)}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    Nghe chậm (0.6x)
                  </button>
                </div>
              </div>

              {/* Flashcard Hints Grid: Cách đọc + Ghi nhớ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white/90 dark:bg-slate-900/70 border border-dashed border-emerald-300 dark:border-emerald-700/70 rounded-xl p-3.5 space-y-2">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 underline decoration-emerald-400/70 underline-offset-4">
                    Cách đọc:
                  </p>
                  {activeFinal.howToReadShortVi && (
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {activeFinal.howToReadShortVi}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeFinal.readingGuideVi}
                  </p>
                  {activeFinal.confusableWith && (
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FBF4D9] dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-700/50 text-amber-900 dark:text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {activeFinal.noteLabelVi || "Dễ nhầm"}: {activeFinal.confusableWith}
                        </span>
                      </span>
                    </div>
                  )}
                </div>

                <div className="bg-[#FDF9E7] dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 rounded-xl p-3.5 space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 underline decoration-amber-400/80 underline-offset-4">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Ghi nhớ:</span>
                  </p>
                  {activeFinal.memoryTipVi && (
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {activeFinal.memoryTipVi}
                    </p>
                  )}
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeFinal.spellingRuleVi}
                  </p>
                </div>
              </div>

              {/* Examples */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    Ví dụ (bấm Nghe hoặc Đọc Mic):
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      selectTargetForMic(
                        {
                          key: `fin-${activeFinal.symbol}`,
                          label: `Âm mẫu ${activeFinal.symbol}`,
                          hanzi: activeFinal.carrierHanzi,
                          pinyin: activeFinal.carrierPinyin,
                          meaning: `Âm mẫu vận mẫu ${activeFinal.symbol}`,
                        },
                        true
                      )
                    }
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Đọc âm đơn ({activeFinal.carrierPinyin})
                  </button>
                </div>

                <div
                  className={`grid grid-cols-1 ${
                    activeFinal.examples.length >= 3
                      ? "sm:grid-cols-3"
                      : "sm:grid-cols-2"
                  } gap-2.5 bg-white/80 dark:bg-slate-900/60 border border-dashed border-emerald-300/80 dark:border-emerald-800/70 rounded-xl p-2.5`}
                >
                  {activeFinal.examples.map((ex) => {
                    const isSelectedTarget =
                      practiceTarget.hanzi === ex.hanzi &&
                      practiceTarget.pinyin === ex.pinyin;
                    return (
                      <div
                        key={`${ex.hanzi}-${ex.pinyin}`}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                          isSelectedTarget
                            ? `${theme.activeSoftClass} ring-inset`
                            : `bg-[#F7FCF9] dark:bg-slate-800/50 border-emerald-100 dark:border-slate-700 ${theme.hoverBorderClass}`
                        }`}
                      >
                        <div className="text-center">
                          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            {ex.pinyin}
                          </div>
                          <div className="font-hanzi text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
                            {ex.hanzi}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {ex.meaning}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => speakChinese(ex.hanzi, 0.85)}
                            className="min-h-[38px] sm:min-h-0 flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-1 text-[11px] font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-100/70 dark:bg-emerald-950/60 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70 rounded-lg cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            Nghe
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              selectTargetForMic({
                                key: `fin-${activeFinal.symbol}-${ex.hanzi}`,
                                label: `Ví dụ vận mẫu ${activeFinal.symbol}`,
                                hanzi: ex.hanzi,
                                pinyin: ex.pinyin,
                                meaning: ex.meaning,
                              })
                            }
                            className={`min-h-[38px] sm:min-h-0 flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                              isSelectedTarget
                                ? theme.activeSolidClass
                                : "border-transparent bg-emerald-700 dark:bg-emerald-700 text-white hover:bg-emerald-800 dark:hover:bg-emerald-600"
                            }`}
                          >
                            <Mic className="w-3 h-3" />
                            Đọc
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Flashcard Prev / Next Navigation */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-dashed border-emerald-200/80 dark:border-emerald-800/60">
                <button
                  type="button"
                  onClick={() => handleStepFinal(-1)}
                  className="min-h-[40px] inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-xl cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Lùi
                </button>
                <span className="text-xs font-mono-tabular font-semibold text-emerald-800 dark:text-emerald-300">
                  {activeFinalIndex + 1} / {PINYIN_FINALS.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleStepFinal(1)}
                  className="min-h-[40px] inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-xl cursor-pointer transition-colors"
                >
                  Tiếp
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {renderMicStudio()}
          </div>
        </div>
      )}

      {/* TAB 3: THANH ĐIỆU & BIẾN ĐIỆU */}
      {activeTab === "tones" && (
        <div className="space-y-4 sm:space-y-6">
          {/* 5 Tones Selector Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
            {PINYIN_TONES.map((t: PinyinToneItem) => {
              const isSelected = activeTone.tone === t.tone;
              return (
                <button
                  key={t.tone}
                  type="button"
                  onClick={() => {
                    setSelectedToneNum(t.tone);
                    const ex = t.minimalPair[0];
                    selectTargetForMic({
                      key: `tone-${t.tone}-${ex.hanzi}`,
                      label: t.name,
                      hanzi: ex.hanzi,
                      pinyin: ex.pinyin,
                      meaning: ex.meaning,
                    });
                    speakChinese(ex.hanzi, 0.8);
                  }}
                  className={`p-3 sm:p-3.5 rounded-xl border text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? theme.activeSoftClass
                      : `bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 ${theme.hoverBorderClass}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {t.tone === 5 ? "Thanh nhẹ" : `Thanh ${t.tone}`}
                    </span>
                    <span className="text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      {t.markExample}
                    </span>
                  </div>
                  <div className="flex justify-center py-1">
                    <ToneContourSvg points={t.pitchPoints} compact />
                  </div>
                  <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="font-hanzi text-lg font-bold text-slate-900 dark:text-slate-100">
                      {t.minimalPair[0].hanzi}
                    </span>
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 truncate">
                      {t.minimalPair[0].pinyin} · {t.minimalPair[0].meaning}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Left: Tone Detail + Sandhi Rules */}
            <div className="lg:col-span-6 space-y-4 sm:space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 transition-colors">
                {getToneCardImage(activeTone.tone) && (
                  <button
                    type="button"
                    onClick={() => speakChinese(activeTone.minimalPair[0]?.hanzi || "妈", 0.72)}
                    title={`Bấm để nghe ${activeTone.name}`}
                    className="w-full block rounded-2xl overflow-hidden border border-emerald-200/80 dark:border-emerald-800/60 bg-[#fdfbf6] shadow-xs hover:opacity-95 active:scale-[0.995] transition-all cursor-pointer"
                  >
                    <img
                      src={getToneCardImage(activeTone.tone)}
                      alt={`Thẻ ${activeTone.name}`}
                      className="w-full h-auto block object-contain"
                    />
                  </button>
                )}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {activeTone.name}
                    </h2>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                      Đường cao độ: {activeTone.pitchContour}
                    </p>
                  </div>
                  <span className="text-sm font-mono-tabular font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md">
                    {activeTone.markExample}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
                  <ToneContourSvg points={activeTone.pitchPoints} />
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeTone.readingGuideVi}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Từ ví dụ đối chiếu thanh điệu:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {activeTone.minimalPair.map((ex) => {
                      const isTarget =
                        practiceTarget.hanzi === ex.hanzi &&
                        practiceTarget.pinyin === ex.pinyin;
                      return (
                        <div
                          key={`${ex.hanzi}-${ex.pinyin}`}
                          className={`rounded-xl border p-3 space-y-2 ${
                            isTarget
                              ? `${theme.activeSoftClass} ring-inset`
                              : `bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 ${theme.hoverBorderClass}`
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-hanzi text-xl font-bold text-slate-900 dark:text-slate-100">
                              {ex.hanzi}
                            </span>
                            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              {ex.pinyin}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">{ex.meaning}</p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => speakChinese(ex.hanzi, 0.8)}
                              className="min-h-[38px] sm:min-h-0 flex-1 inline-flex items-center justify-center gap-1 py-1.5 sm:py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" />
                              Nghe
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                selectTargetForMic({
                                  key: `tone-${activeTone.tone}-${ex.hanzi}`,
                                  label: activeTone.name,
                                  hanzi: ex.hanzi,
                                  pinyin: ex.pinyin,
                                  meaning: ex.meaning,
                                })
                              }
                              className={`min-h-[38px] sm:min-h-0 flex-1 inline-flex items-center justify-center gap-1 py-1.5 sm:py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                                isTarget
                                  ? theme.activeSolidClass
                                  : "border-transparent bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600"
                              }`}
                            >
                              <Mic className="w-3 h-3" />
                              Đọc
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Tone Sandhi Rules */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 transition-colors">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Quy tắc Biến điệu (Đổi dấu khi nói thực tế)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bấm Nghe để phân biệt giữa Pinyin viết chuẩn và cách đọc thực tế
                  </p>
                </div>

                <div className="space-y-4">
                  {TONE_SANDHI_RULES.map((ruleBlock) => (
                    <div
                      key={ruleBlock.title}
                      className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-2.5"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {ruleBlock.title}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {ruleBlock.rule}
                      </p>

                      <div className="space-y-1.5 pt-1">
                        {ruleBlock.examples.map((ex) => {
                          const isTarget = practiceTarget.hanzi === ex.hanzi;
                          return (
                            <div
                              key={ex.hanzi}
                              className={`border rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                                isTarget
                                  ? `${theme.activeSoftClass} ring-inset`
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              <div className="flex items-baseline gap-2.5 flex-wrap">
                                <span className="font-hanzi text-base font-bold text-slate-900 dark:text-slate-100">
                                  {ex.hanzi}
                                </span>
                                <span className="text-xs text-slate-400 dark:text-slate-500 line-through">
                                  {ex.written}
                                </span>
                                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                  → Đọc: {ex.spoken}
                                </span>
                                <span className="text-xs text-slate-600 dark:text-slate-300">
                                  ({ex.meaning})
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => speakChinese(ex.hanzi, 0.8)}
                                  className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded cursor-pointer"
                                >
                                  <Volume2 className="w-3 h-3" />
                                  Nghe
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    selectTargetForMic({
                                      key: `sandhi-${ex.hanzi}`,
                                      label: `Biến điệu: ${ex.spoken}`,
                                      hanzi: ex.hanzi,
                                      pinyin: ex.spoken,
                                      meaning: ex.meaning,
                                    })
                                  }
                                  className={`min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                                    isTarget
                                      ? theme.activeSolidClass
                                      : "border-transparent bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600"
                                  }`}
                                >
                                  <Mic className="w-3 h-3" />
                                  Đọc Mic
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Mic Studio */}
            <div className="lg:col-span-6">{renderMicStudio()}</div>
          </div>
        </div>
      )}

      {/* TAB 4: BẢNG GHÉP ÂM PINYIN */}
      {activeTab === "matrix" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left: Searchable Pinyin Matrix */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 transition-colors">
            <div className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bảng ghép âm Pinyin cốt lõi
                </h2>
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  {filteredMatrixCells.length} âm tiết
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={matrixSearch}
                  onChange={(e) => setMatrixSearch(e.target.value)}
                  placeholder="Tìm âm tiết (vd: zhi, xue, nü, ba)..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-600 dark:focus:border-emerald-500"
                />
              </div>
            </div>

            {filteredMatrixCells.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                Không tìm thấy âm tiết Pinyin phù hợp.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[280px] lg:max-h-[540px] overflow-y-auto pr-1">
                {filteredMatrixCells.map((cell) => {
                  const isSelected = activeMatrixCell.syllable === cell.syllable;
                  return (
                    <button
                      key={cell.syllable}
                      type="button"
                      onClick={() => {
                        setSelectedMatrixSyllable(cell.syllable);
                        const firstVar = cell.toneVariants[0];
                        selectTargetForMic({
                          key: `matrix-${cell.syllable}-${firstVar.tone}`,
                          label: `Âm tiết ${firstVar.pinyin}`,
                          hanzi: firstVar.hanzi,
                          pinyin: firstVar.pinyin,
                          meaning: firstVar.meaning,
                        });
                        speakChinese(cell.sampleHanzi, 0.85);
                      }}
                      className={`p-2.5 rounded-xl border text-center transition-colors cursor-pointer ${
                        isSelected
                          ? theme.activeSolidClass
                          : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 ${theme.hoverBorderClass}`
                      }`}
                    >
                      <div className="text-sm font-bold font-mono-tabular">
                        {cell.syllable}
                      </div>
                      <div
                        className={`text-xs font-hanzi mt-0.5 ${
                          isSelected ? theme.activeSolidSubtextClass : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {cell.sampleHanzi} · {cell.samplePinyin}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: 4 Tone Variants + Mic Studio */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 transition-colors">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    4 Thanh điệu của âm "{activeMatrixCell.syllable}"
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bấm Nghe để phân biệt 4 thanh điệu hoặc chọn Đọc Mic để kiểm tra
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const text = activeMatrixCell.toneVariants
                      .map((v) => v.hanzi)
                      .join("，");
                    speakChinese(text, 0.78);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe cả 4 thanh
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {activeMatrixCell.toneVariants.map((variant) => {
                  const isTarget =
                    practiceTarget.key ===
                    `matrix-${activeMatrixCell.syllable}-${variant.tone}`;
                  const isDone = practicedKeys.includes(
                    `matrix-${activeMatrixCell.syllable}-${variant.tone}`
                  );
                  return (
                    <div
                      key={`${activeMatrixCell.syllable}-${variant.tone}`}
                      className={`rounded-xl border p-3 sm:p-3.5 flex flex-col justify-between gap-2.5 ${
                        isTarget
                          ? `${theme.activeSoftClass} ring-inset`
                          : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 ${theme.hoverBorderClass}`
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          Thanh {variant.tone}
                        </span>
                        {isDone && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </div>

                      <div className="text-center py-1">
                        <div className="font-hanzi text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {variant.hanzi}
                        </div>
                        <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                          {variant.pinyin}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          {variant.meaning}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakChinese(variant.hanzi, 0.82)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          Nghe
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            selectTargetForMic({
                              key: `matrix-${activeMatrixCell.syllable}-${variant.tone}`,
                              label: `Âm tiết ${variant.pinyin} (Thanh ${variant.tone})`,
                              hanzi: variant.hanzi,
                              pinyin: variant.pinyin,
                              meaning: variant.meaning,
                            })
                          }
                          className={`flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                            isTarget
                              ? theme.activeSolidClass
                              : "border-transparent bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600"
                          }`}
                        >
                          <Mic className="w-3 h-3" />
                          Đọc
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {renderMicStudio()}
          </div>
        </div>
      )}
    </div>
  );
}
