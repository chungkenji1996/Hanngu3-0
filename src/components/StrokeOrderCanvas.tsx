import { useEffect, useRef, useState } from "react";
import HanziWriter from "hanzi-writer";
import { Play, RotateCcw, Eye, EyeOff, PenTool, StepForward, CheckCircle2, AlertCircle, Lock } from "lucide-react";
import { useAppTheme } from "../utils/theme";

import {
  type CharacterStrokeData,
  fetchHanziStrokeData,
} from "../utils/hanziStrokeData";

interface StrokeOrderCanvasProps {
  char: string;
  size?: number;
  compact?: boolean;
  initialMode?: "demo" | "quiz";
  locked?: boolean;
  lockedReason?: string;
  onQuizComplete?: (char: string, mistakes: number) => void;
  onStrokeInfoLoaded?: (totalStrokes: number) => void;
}

export default function StrokeOrderCanvas({
  char,
  size = 280,
  compact = false,
  initialMode = "demo",
  locked = false,
  lockedReason,
  onQuizComplete,
  onStrokeInfoLoaded,
}: StrokeOrderCanvasProps) {
  const [theme] = useAppTheme();
  const isDark = theme === "dark";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);

  const [mode, setMode] = useState<"demo" | "quiz">(initialMode);
  const [speed, setSpeed] = useState<number>(1);
  const [showOutline, setShowOutline] = useState<boolean>(true);
  const [strokeData, setStrokeData] = useState<CharacterStrokeData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState<number | null>(null);
  const [quizStatus, setQuizStatus] = useState<{
    currentStroke: number;
    totalStrokes: number;
    mistakes: number;
    completed: boolean;
    hint: string;
  }>({
    currentStroke: 0,
    totalStrokes: 0,
    mistakes: 0,
    completed: false,
    hint: "Vẽ từng nét trực tiếp vào ô theo đúng thứ tự.",
  });

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const effectiveSize =
    viewportWidth < 640
      ? Math.min(size, compact ? 156 : 220, Math.max(compact ? 140 : 184, viewportWidth - 96))
      : viewportWidth < size + 76
        ? Math.max(compact ? 150 : 220, viewportWidth - (compact ? 64 : 76))
        : size;

  useEffect(() => {
    setMode(locked ? "demo" : initialMode);
  }, [initialMode, char, locked]);

  useEffect(() => {
    let cancelled = false;
    const targetEl = containerRef.current;
    if (!targetEl || !char) return;

    setLoading(true);
    setErrorMsg(null);
    setActiveStepIdx(null);
    targetEl.innerHTML = "";

    fetchHanziStrokeData(char)
      .then((data) => {
        if (cancelled || !containerRef.current) return;
        setStrokeData(data);
        setLoading(false);
        onStrokeInfoLoaded?.(data.strokes.length);

        const writer = HanziWriter.create(containerRef.current, char, {
          width: effectiveSize,
          height: effectiveSize,
          padding: compact ? 12 : 18,
          showOutline,
          showCharacter: locked || mode === "demo",
          strokeAnimationSpeed: speed,
          delayBetweenStrokes: 240,
          strokeColor: isDark ? "#f1f5f9" : "#0f172a",
          radicalColor: isDark ? "#f87171" : "#b91c1c",
          outlineColor: isDark ? "#475569" : "#cbd5e1",
          highlightColor: isDark ? "#f87171" : "#b91c1c",
          drawingColor: isDark ? "#f1f5f9" : "#0f172a",
          drawingWidth: compact ? 16 : 22,
          showHintAfterMisses: 2,
          charDataLoader: (_ch, onLoad) => {
            onLoad(data as unknown as Parameters<typeof onLoad>[0]);
          },
        });

        writerRef.current = writer;

        if (locked) {
          return;
        }

        if (mode === "quiz") {
          setQuizStatus({
            currentStroke: 0,
            totalStrokes: data.strokes.length,
            mistakes: 0,
            completed: false,
            hint: `Hãy vẽ nét 1 / ${data.strokes.length}`,
          });
          writer.quiz({
            onMistake: (strokeInfo) => {
              setQuizStatus((prev) => ({
                ...prev,
                currentStroke: strokeInfo.strokeNum,
                mistakes: strokeInfo.totalMistakes,
                hint: `Sai hướng hoặc sai thứ tự nét ${strokeInfo.strokeNum + 1}. Xem gợi ý nét nhấp nháy!`,
              }));
            },
            onCorrectStroke: (strokeInfo) => {
              const nextNum = strokeInfo.strokeNum + 1;
              setActiveStepIdx(strokeInfo.strokeNum);
              setQuizStatus((prev) => ({
                ...prev,
                currentStroke: nextNum,
                mistakes: strokeInfo.totalMistakes,
                hint:
                  nextNum < data.strokes.length
                    ? `Chuẩn xác! Tiếp tục nét ${nextNum + 1} / ${data.strokes.length}`
                    : "Hoàn thành!",
              }));
            },
            onComplete: (summary) => {
              setQuizStatus((prev) => ({
                ...prev,
                currentStroke: data.strokes.length,
                mistakes: summary.totalMistakes,
                completed: true,
                hint: `Hoàn thành chữ "${char}" với ${summary.totalMistakes} lần nhầm nét.`,
              }));
              onQuizComplete?.(char, summary.totalMistakes);
            },
          });
        } else {
          writer.animateCharacter();
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(err.message || "Không thể tải dữ liệu chữ Hán.");
        }
      });

    return () => {
      cancelled = true;
      writerRef.current = null;
    };
  }, [char, effectiveSize, mode, compact, speed, locked, isDark]);

  // Sync outline toggle without recreating instance
  useEffect(() => {
    const writer = writerRef.current;
    if (!writer) return;
    if (showOutline) {
      writer.showOutline();
    } else {
      writer.hideOutline();
    }
  }, [showOutline]);

  const handleReplay = () => {
    if (locked) return;
    const writer = writerRef.current;
    if (!writer) return;
    if (mode === "quiz") {
      setMode("demo");
      return;
    }
    setActiveStepIdx(null);
    writer.animateCharacter();
  };

  const handleStepNext = () => {
    if (locked) return;
    const writer = writerRef.current;
    if (!writer || !strokeData) return;
    if (mode === "quiz") {
      setMode("demo");
      return;
    }
    const nextIdx = activeStepIdx === null ? 0 : (activeStepIdx + 1) % strokeData.strokes.length;
    setActiveStepIdx(nextIdx);
    writer.animateStroke(nextIdx);
  };

  const handleResetQuiz = () => {
    if (locked) return;
    if (!strokeData || !writerRef.current) return;
    setMode("quiz");
    setActiveStepIdx(null);
    setQuizStatus({
      currentStroke: 0,
      totalStrokes: strokeData.strokes.length,
      mistakes: 0,
      completed: false,
      hint: `Hãy vẽ nét 1 / ${strokeData.strokes.length}`,
    });
    writerRef.current.quiz({
      onMistake: (strokeInfo) => {
        setQuizStatus((prev) => ({
          ...prev,
          currentStroke: strokeInfo.strokeNum,
          mistakes: strokeInfo.totalMistakes,
          hint: `Sai hướng hoặc sai thứ tự nét ${strokeInfo.strokeNum + 1}. Xem gợi ý nét nhấp nháy!`,
        }));
      },
      onCorrectStroke: (strokeInfo) => {
        const nextNum = strokeInfo.strokeNum + 1;
        setActiveStepIdx(strokeInfo.strokeNum);
        setQuizStatus((prev) => ({
          ...prev,
          currentStroke: nextNum,
          mistakes: strokeInfo.totalMistakes,
          hint:
            nextNum < strokeData.strokes.length
              ? `Chuẩn xác! Tiếp tục nét ${nextNum + 1} / ${strokeData.strokes.length}`
              : "Hoàn thành!",
        }));
      },
      onComplete: (summary) => {
        setQuizStatus((prev) => ({
          ...prev,
          currentStroke: strokeData.strokes.length,
          mistakes: summary.totalMistakes,
          completed: true,
          hint: `Hoàn thành chữ "${char}" với ${summary.totalMistakes} lần nhầm nét.`,
        }));
        onQuizComplete?.(char, summary.totalMistakes);
      },
    });
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Mode switcher */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 w-full">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              disabled={locked}
              onClick={() => setMode("demo")}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === "demo"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Xem mẫu bút thuận
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={() => setMode("quiz")}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                locked
                  ? "text-slate-400 cursor-not-allowed opacity-60"
                  : mode === "quiz"
                    ? "bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-xs cursor-pointer"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Tự luyện viết
            </button>
          </div>

          <div className="flex items-center gap-2">
            {mode === "demo" && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {[0.6, 1, 1.5].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      setSpeed(spd);
                      if (writerRef.current) {
                        writerRef.current.cancelQuiz();
                      }
                    }}
                    className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-2 py-1 text-xs font-mono-tabular rounded disabled:opacity-50 disabled:cursor-not-allowed ${
                      speed === spd
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold cursor-pointer"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={locked}
              onClick={() => setShowOutline((v) => !v)}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {showOutline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {showOutline ? "Ẩn nét mờ" : "Hiện nét mờ"}
            </button>
          </div>
        </div>
      )}

      {/* Calligraphy Mi-zi-ge Canvas Stage */}
      <div className="relative flex flex-col items-center">
        <div
          style={{ width: effectiveSize, height: effectiveSize }}
          className={`mizige-grid relative rounded-xl border-2 shadow-xs overflow-hidden select-none touch-none ${
            locked
              ? "border-amber-200 dark:border-amber-800 bg-slate-50/60 dark:bg-slate-900/60"
              : "border-red-200 dark:border-red-800/70"
          }`}
        >
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-slate-900/80 text-xs text-slate-500 dark:text-slate-400">
              Đang tải dữ liệu nét chữ...
            </div>
          )}
          {errorMsg && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-white dark:bg-slate-900">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mb-1" />
              <p className="text-xs text-slate-600 dark:text-slate-400">{errorMsg}</p>
            </div>
          )}
          <div
            ref={containerRef}
            className={`w-full h-full ${locked ? "pointer-events-none opacity-85" : ""}`}
          />
          {locked && (
            <div className="absolute bottom-2 inset-x-2 flex justify-center pointer-events-none">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-950/80 text-amber-50 text-[11px] font-medium backdrop-blur-xs">
                <Lock className="w-3 h-3 shrink-0" />
                <span>{lockedReason || "Chỉ xem · Cần mở khóa HSK"}</span>
              </span>
            </div>
          )}
        </div>

        {/* Action controls under canvas */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={locked}
            onClick={handleReplay}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {compact ? "Xem viết nét" : "Chạy lại toàn bộ"}
          </button>

          {!compact && mode === "demo" && (
            <button
              type="button"
              disabled={locked}
              onClick={handleStepNext}
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <StepForward className="w-3.5 h-3.5" />
              Viết từng nét
            </button>
          )}

          {!compact && mode === "quiz" && (
            <button
              type="button"
              disabled={locked}
              onClick={handleResetQuiz}
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Viết lại từ đầu
            </button>
          )}
        </div>
      </div>

      {/* Live Quiz Status Banner */}
      {!compact && mode === "quiz" && (
        <div
          className={`w-full rounded-lg border px-4 py-3 flex items-center justify-between gap-3 text-xs ${
            quizStatus.completed
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
              : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {quizStatus.completed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <PenTool className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            )}
            <span className="font-medium">{quizStatus.hint}</span>
          </div>
          <span className="font-mono-tabular font-semibold shrink-0">
            Nét {quizStatus.currentStroke}/{quizStatus.totalStrokes} · Lỗi {quizStatus.mistakes}
          </span>
        </div>
      )}

      {/* Step-by-step Stroke Order Breakdown Strip */}
      {!compact && strokeData && (
        <div className="w-full pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Trình tự viết từng nét ({strokeData.strokes.length} nét{locked ? " · Chế độ chỉ xem" : " · Bấm vào ô để xem nét"})
            </h4>
            {activeStepIdx !== null && (
              <span className="text-xs font-mono-tabular text-red-700 dark:text-red-400 font-semibold">
                Đang xem nét {activeStepIdx + 1}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 gap-2">
            {strokeData.strokes.map((_, idx) => {
              const isCurrent = activeStepIdx === idx;
              const medianStart = strokeData.medians?.[idx]?.[0];
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    if (locked) return;
                    setActiveStepIdx(idx);
                    if (mode === "demo" && writerRef.current) {
                      writerRef.current.animateStroke(idx);
                    }
                  }}
                  className={`flex flex-col items-center p-1.5 rounded-lg border transition-colors ${
                    locked
                      ? "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-80"
                      : isCurrent
                        ? "bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 cursor-pointer"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer"
                  }`}
                >
                  <svg viewBox="0 0 1024 1024" className="w-12 h-12">
                    <line
                      x1="512"
                      y1="0"
                      x2="512"
                      y2="1024"
                      stroke={isDark ? "#334155" : "#f1f5f9"}
                      strokeWidth="18"
                    />
                    <line
                      x1="0"
                      y1="512"
                      x2="1024"
                      y2="512"
                      stroke={isDark ? "#334155" : "#f1f5f9"}
                      strokeWidth="18"
                    />
                    <g transform="translate(0, 900) scale(1, -1)">
                      {strokeData.strokes.slice(0, idx + 1).map((pathD, sIdx) => (
                        <path
                          key={sIdx}
                          d={pathD}
                          fill={
                            sIdx === idx
                              ? isDark
                                ? "#f87171"
                                : "#b91c1c"
                              : isDark
                                ? "#94a3b8"
                                : "#64748b"
                          }
                        />
                      ))}
                      {medianStart && (
                        <circle
                          cx={medianStart[0]}
                          cy={medianStart[1]}
                          r="36"
                          fill="#f59e0b"
                        />
                      )}
                    </g>
                  </svg>
                  <span className="text-[11px] font-mono-tabular font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                    Nét {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
