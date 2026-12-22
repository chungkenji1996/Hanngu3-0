import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Undo2,
} from "lucide-react";
import {
  type CharacterStrokeData,
  evaluateFreeTraceCoverage,
  evaluateTracedStroke,
  fetchHanziStrokeData,
  type NormPoint,
  TRACE_PAD_RATIO,
} from "../utils/hanziStrokeData";
import { useAppTheme } from "../utils/theme";

type TraceMode = "guided" | "free";
type DynamicAnimMode = "sequence" | "current";
type OpacityLevel = "light" | "medium" | "strong";
type BrushInkId = "ink" | "vermilion" | "indigo";
type BrushWidthId = "medium" | "bold";

interface TracedStroke {
  points: Array<{ x: number; y: number; w: number }>;
  inkId: BrushInkId;
  widthId: BrushWidthId;
}

interface TemplateTracingCanvasProps {
  char: string;
  size?: number;
  locked?: boolean;
  lockedReason?: string;
  hasNextChar?: boolean;
  onCharComplete?: (char: string, accuracy: number) => void;
  onNextChar?: () => void;
  onStrokeInfoLoaded?: (totalStrokes: number) => void;
}

const OPACITY_PRESETS: Record<
  OpacityLevel,
  { label: string; ghostAlpha: number; dynamicAlpha: number }
> = {
  light: { label: "Nhạt", ghostAlpha: 0.08, dynamicAlpha: 0.28 },
  medium: { label: "Vừa", ghostAlpha: 0.14, dynamicAlpha: 0.42 },
  strong: { label: "Rõ", ghostAlpha: 0.22, dynamicAlpha: 0.56 },
};

const BRUSH_INKS: Array<{
  id: BrushInkId;
  label: string;
  lightHex: string;
  darkHex: string;
  swatchClass: string;
}> = [
  {
    id: "ink",
    label: "Mực đen",
    lightHex: "#1c1917",
    darkHex: "#f5f0e6",
    swatchClass: "bg-stone-900 dark:bg-stone-100",
  },
  {
    id: "vermilion",
    label: "Chu sa đỏ",
    lightHex: "#b91c1c",
    darkHex: "#f87171",
    swatchClass: "bg-red-700 dark:bg-red-400",
  },
  {
    id: "indigo",
    label: "Xanh chàm",
    lightHex: "#1d4ed8",
    darkHex: "#60a5fa",
    swatchClass: "bg-blue-700 dark:bg-blue-400",
  },
];

function computeMedianArcLengths(median: number[][]): {
  cumLens: number[];
  totalLen: number;
} {
  if (!median || median.length === 0) return { cumLens: [0], totalLen: 0 };
  const cumLens: number[] = [0];
  let total = 0;
  for (let i = 1; i < median.length; i++) {
    const dx = median[i][0] - median[i - 1][0];
    const dy = median[i][1] - median[i - 1][1];
    total += Math.hypot(dx, dy);
    cumLens.push(total);
  }
  return { cumLens, totalLen: total };
}

function buildPartialMedianSlice(
  median: number[][],
  progress: number
): { pathD: string; tip: [number, number] | null } {
  if (!median || median.length === 0) return { pathD: "", tip: null };
  if (median.length === 1) {
    const p = median[0];
    return {
      pathD: `M ${p[0]} ${p[1]} L ${p[0]} ${p[1]}`,
      tip: [p[0], p[1]],
    };
  }
  const clamped = Math.min(1, Math.max(0, progress));
  const { cumLens, totalLen } = computeMedianArcLengths(median);
  if (totalLen <= 0 || clamped <= 0) {
    const p = median[0];
    return { pathD: `M ${p[0]} ${p[1]}`, tip: [p[0], p[1]] };
  }
  if (clamped >= 1) {
    const d = median.map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt[0]} ${pt[1]}`).join(" ");
    const last = median[median.length - 1];
    return { pathD: d, tip: [last[0], last[1]] };
  }

  const target = totalLen * clamped;
  const parts: string[] = [`M ${median[0][0]} ${median[0][1]}`];
  let tip: [number, number] = [median[0][0], median[0][1]];

  for (let i = 1; i < median.length; i++) {
    if (cumLens[i] <= target) {
      parts.push(`L ${median[i][0]} ${median[i][1]}`);
      tip = [median[i][0], median[i][1]];
    } else {
      const prevLen = cumLens[i - 1];
      const segLen = Math.max(1e-6, cumLens[i] - prevLen);
      const t = (target - prevLen) / segLen;
      const x = median[i - 1][0] + (median[i][0] - median[i - 1][0]) * t;
      const y = median[i - 1][1] + (median[i][1] - median[i - 1][1]) * t;
      parts.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
      tip = [x, y];
      break;
    }
  }
  return { pathD: parts.join(" "), tip };
}

function drawCalligraphyStroke(
  ctx: CanvasRenderingContext2D,
  stroke: TracedStroke,
  size: number,
  isDark: boolean
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const inkMeta = BRUSH_INKS.find((c) => c.id === stroke.inkId) || BRUSH_INKS[0];
  const color = isDark ? inkMeta.darkHex : inkMeta.lightHex;
  const baseWidth = Math.max(
    4,
    size * (stroke.widthId === "bold" ? 0.056 : 0.042)
  );

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    const p = pts[0];
    ctx.beginPath();
    ctx.arc(p.x * size, p.y * size, (baseWidth * p.w) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const prevX = prev.x * size;
    const prevY = prev.y * size;
    const currX = curr.x * size;
    const currY = curr.y * size;

    const startX = i === 1 ? prevX : (prevX + currX) / 2;
    const startY = i === 1 ? prevY : (prevY + currY) / 2;
    const endX = next ? (currX + next.x * size) / 2 : currX;
    const endY = next ? (currY + next.y * size) / 2 : currY;

    ctx.lineWidth = Math.max(2.5, baseWidth * ((prev.w + curr.w) / 2));
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(currX, currY, endX, endY);
    ctx.stroke();
  }

  ctx.restore();
}

export default function TemplateTracingCanvas({
  char,
  size = 310,
  locked = false,
  lockedReason,
  hasNextChar = false,
  onCharComplete,
  onNextChar,
  onStrokeInfoLoaded,
}: TemplateTracingCanvasProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [theme] = useAppTheme();
  const isDark = theme === "dark";

  const [strokeData, setStrokeData] = useState<CharacterStrokeData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Settings
  const [traceMode, setTraceMode] = useState<TraceMode>("guided");
  const [animMode, setAnimMode] = useState<DynamicAnimMode>("sequence");
  const [animPlaying, setAnimPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [opacityLevel, setOpacityLevel] = useState<OpacityLevel>("medium");
  const [showGhostOutline, setShowGhostOutline] = useState<boolean>(true);
  const [inkId, setInkId] = useState<BrushInkId>("ink");
  const [widthId, setWidthId] = useState<BrushWidthId>("medium");

  // User tracing state
  const [tracedStrokes, setTracedStrokes] = useState<TracedStroke[]>([]);
  const [currentStrokeIdx, setCurrentStrokeIdx] = useState<number>(0);
  const [strokeScores, setStrokeScores] = useState<number[]>([]);
  const [completedAccuracy, setCompletedAccuracy] = useState<number | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    kind: "info" | "success" | "warn";
    text: string;
  }>({
    kind: "info",
    text: "Đè theo nét động nền mờ từ số 1 để luyện đúng thứ tự bút thuận.",
  });

  // Dynamic stroke-order animation progress state
  const [focusedStrokeIdx, setFocusedStrokeIdx] = useState<number | null>(null);
  const [animState, setAnimState] = useState<{
    activeIdx: number;
    progress: number;
    cycleDone: boolean;
  }>({ activeIdx: 0, progress: 0, cycleDone: false });

  // Responsive square sizing
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const canvasSize = useMemo(() => {
    if (viewportWidth < 640) {
      return Math.min(size, Math.max(220, viewportWidth - 64));
    }
    return size;
  }, [size, viewportWidth]);

  const onStrokeInfoLoadedRef = useRef(onStrokeInfoLoaded);
  const onCharCompleteRef = useRef(onCharComplete);
  useEffect(() => {
    onStrokeInfoLoadedRef.current = onStrokeInfoLoaded;
  }, [onStrokeInfoLoaded]);
  useEffect(() => {
    onCharCompleteRef.current = onCharComplete;
  }, [onCharComplete]);

  // Load stroke data whenever character changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setTracedStrokes([]);
    setCurrentStrokeIdx(0);
    setFocusedStrokeIdx(null);
    setStrokeScores([]);
    setCompletedAccuracy(null);
    setAnimState({ activeIdx: 0, progress: 0, cycleDone: false });
    setStatusBanner({
      kind: "info",
      text: `Đè theo nét động nền mờ để viết chữ "${char}".`,
    });

    fetchHanziStrokeData(char)
      .then((data) => {
        if (cancelled) return;
        setStrokeData(data);
        setLoading(false);
        onStrokeInfoLoadedRef.current?.(data.strokes.length);
        setStatusBanner({
          kind: "info",
          text:
            data.strokes.length > 0
              ? `Nét 1 / ${data.strokes.length}: đặt bút tại chấm cam và kéo theo chiều nét động.`
              : "Chữ sẵn sàng để luyện viết.",
        });
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(err.message || `Không thể tải dữ liệu nét cho "${char}".`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [char]);

  // Continuous dynamic stroke-order animation loop for the faint underlay
  useEffect(() => {
    if (!strokeData || strokeData.strokes.length === 0 || !animPlaying) return;

    const total = strokeData.strokes.length;
    const strokeDurationMs = 880 / speed;
    const holdPauseMs = 520 / speed;
    let rafId = 0;
    let phaseStart = performance.now();
    const targetSingle = Math.min(
      focusedStrokeIdx !== null ? focusedStrokeIdx : currentStrokeIdx,
      total - 1
    );
    let idx = animMode === "current" ? targetSingle : 0;
    let inPause = false;

    const tick = (now: number) => {
      const elapsed = now - phaseStart;

      if (animMode === "current") {
        if (!inPause) {
          const p = Math.min(1, elapsed / strokeDurationMs);
          setAnimState({ activeIdx: targetSingle, progress: p, cycleDone: p >= 1 });
          if (p >= 1) {
            inPause = true;
            phaseStart = now;
          }
        } else if (elapsed >= holdPauseMs) {
          inPause = false;
          phaseStart = now;
          setAnimState({ activeIdx: targetSingle, progress: 0, cycleDone: false });
        }
      } else {
        // Sequence mode: animate 0 -> total - 1 smoothly on repeat
        if (!inPause) {
          const p = Math.min(1, elapsed / strokeDurationMs);
          setAnimState({ activeIdx: idx, progress: p, cycleDone: false });
          if (p >= 1) {
            if (idx < total - 1) {
              idx += 1;
              phaseStart = now;
            } else {
              inPause = true;
              phaseStart = now;
              setAnimState({ activeIdx: total - 1, progress: 1, cycleDone: true });
            }
          }
        } else if (elapsed >= holdPauseMs * 1.35) {
          inPause = false;
          idx = 0;
          phaseStart = now;
          setAnimState({ activeIdx: 0, progress: 0, cycleDone: false });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [strokeData, animPlaying, animMode, speed, currentStrokeIdx, focusedStrokeIdx]);

  // Canvas drawing refs & native touch scroll guard
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<TracedStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastSampleMetaRef = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const preventTouch = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    canvas.addEventListener("touchstart", preventTouch, { passive: false });
    canvas.addEventListener("touchmove", preventTouch, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", preventTouch);
      canvas.removeEventListener("touchmove", preventTouch);
    };
  }, []);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;
    const targetPx = Math.round(canvasSize * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, canvasSize, canvasSize);

    for (const s of tracedStrokes) {
      drawCalligraphyStroke(ctx, s, canvasSize, isDark);
    }
    if (activeStrokeRef.current) {
      drawCalligraphyStroke(ctx, activeStrokeRef.current, canvasSize, isDark);
    }
    ctx.restore();
  }, [canvasSize, tracedStrokes, isDark]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  const getPointerPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number; w: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const now = performance.now();

    let weight = 1;
    if (e.pointerType === "pen" && e.pressure > 0 && e.pressure <= 1) {
      weight = 0.72 + e.pressure * 0.65;
    } else if (lastSampleMetaRef.current) {
      const dx = (nx - lastSampleMetaRef.current.x) * rect.width;
      const dy = (ny - lastSampleMetaRef.current.y) * rect.height;
      const dt = Math.max(4, now - lastSampleMetaRef.current.t);
      const velocity = Math.hypot(dx, dy) / dt;
      weight = Math.max(0.74, Math.min(1.18, 1.12 - velocity * 0.18));
    }
    lastSampleMetaRef.current = { x: nx, y: ny, t: now };
    return { x: nx, y: ny, w: weight };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (locked || loading || !strokeData) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();

    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    activePointerIdRef.current = e.pointerId;
    lastSampleMetaRef.current = null;

    const pt = getPointerPoint(e);
    if (!pt) return;

    activeStrokeRef.current = {
      points: [pt],
      inkId,
      widthId,
    };
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();
    const pt = getPointerPoint(e);
    if (!pt) return;

    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev) {
      const dist = Math.hypot((pt.x - prev.x) * canvasSize, (pt.y - prev.y) * canvasSize);
      if (dist < 1.5) return;
    }
    pts.push(pt);
    redrawCanvas();
  };

  const finishActiveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    lastSampleMetaRef.current = null;

    if (!strokeData || finished.points.length < 2) {
      redrawCanvas();
      return;
    }

    if (traceMode === "free") {
      setTracedStrokes((prev) => [...prev, finished]);
      setStatusBanner({
        kind: "info",
        text: `Đã vẽ ${tracedStrokes.length + 1} nét · Tiếp tục tô đè theo mẫu động hoặc bấm "Chấm điểm" khi xong.`,
      });
      return;
    }

    // Guided trace mode: check current expected stroke
    const total = strokeData.strokes.length;
    if (currentStrokeIdx >= total) {
      redrawCanvas();
      return;
    }

    const normPoints: NormPoint[] = finished.points.map((p) => ({ x: p.x, y: p.y }));
    const targetMedian = strokeData.medians?.[currentStrokeIdx] || [];
    const evalRes = evaluateTracedStroke(normPoints, targetMedian);

    if (evalRes.matched) {
      const nextIdx = currentStrokeIdx + 1;
      const nextScores = [...strokeScores, evalRes.score];
      setTracedStrokes((prev) => [...prev, finished]);
      setStrokeScores(nextScores);
      setCurrentStrokeIdx(nextIdx);
      setFocusedStrokeIdx(null);

      if (nextIdx >= total) {
        const avgAcc = Math.round(
          nextScores.reduce((sum, s) => sum + s, 0) / Math.max(1, nextScores.length)
        );
        setCompletedAccuracy(avgAcc);
        setStatusBanner({
          kind: "success",
          text: `Hoàn thành chữ "${char}"! Độ khớp theo nét mẫu: ${avgAcc}%.`,
        });
        onCharCompleteRef.current?.(char, avgAcc);
      } else {
        setStatusBanner({
          kind: "info",
          text: `Chuẩn nét ${currentStrokeIdx + 1}/${total} (${evalRes.score}%) · Tiếp tục nét ${nextIdx + 1}/${total}.`,
        });
      }
    } else {
      redrawCanvas();
      const reasonMsg =
        evalRes.reason === "wrong-direction"
          ? `Sai chiều nét ${currentStrokeIdx + 1}: hãy bắt đầu từ chấm cam và kéo đúng theo hướng nét động nền mờ.`
          : evalRes.reason === "too-short"
            ? `Nét quá ngắn — hãy kéo hết chiều dài nét ${currentStrokeIdx + 1} theo nền mờ.`
            : `Chưa khớp vị trí nét ${currentStrokeIdx + 1}/${total}: tô đè sát lên nét động màu đỏ cam.`;
      setStatusBanner({
        kind: "warn",
        text: reasonMsg,
      });
    }
  };

  const handleReset = useCallback(() => {
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setTracedStrokes([]);
    setCurrentStrokeIdx(0);
    setStrokeScores([]);
    setCompletedAccuracy(null);
    const total = strokeData?.strokes.length || 0;
    setStatusBanner({
      kind: "info",
      text:
        total > 0
          ? `Nét 1 / ${total}: đặt bút tại chấm cam và đè theo nét động.`
          : "Sẵn sàng tô đè theo mẫu.",
    });
  }, [strokeData]);

  const handleUndo = () => {
    if (tracedStrokes.length === 0) return;
    setTracedStrokes((prev) => prev.slice(0, -1));
    if (traceMode === "guided") {
      setStrokeScores((prev) => prev.slice(0, -1));
      setCurrentStrokeIdx((prev) => Math.max(0, prev - 1));
      setCompletedAccuracy(null);
    }
  };

  const handleSkipStroke = () => {
    if (!strokeData || traceMode !== "guided") return;
    const total = strokeData.strokes.length;
    if (currentStrokeIdx >= total) return;
    const nextIdx = currentStrokeIdx + 1;
    const nextScores = [...strokeScores, 70];
    setStrokeScores(nextScores);
    setCurrentStrokeIdx(nextIdx);
    setFocusedStrokeIdx(null);
    if (nextIdx >= total) {
      const avgAcc = Math.round(
        nextScores.reduce((sum, s) => sum + s, 0) / Math.max(1, nextScores.length)
      );
      setCompletedAccuracy(avgAcc);
      setStatusBanner({
        kind: "success",
        text: `Đã hoàn thành chữ "${char}" (${avgAcc}%).`,
      });
      onCharCompleteRef.current?.(char, avgAcc);
    } else {
      setStatusBanner({
        kind: "info",
        text: `Đã chuyển sang nét ${nextIdx + 1}/${total}.`,
      });
    }
  };

  const handleGradeFreeTrace = () => {
    if (!strokeData || tracedStrokes.length === 0) return;
    const res = evaluateFreeTraceCoverage(
      tracedStrokes.map((s) => s.points.map((p) => ({ x: p.x, y: p.y }))),
      strokeData.medians
    );
    setCompletedAccuracy(res.score);
    setStatusBanner({
      kind: "success",
      text: `Đã hoàn thành "${char}": khớp ${res.coveredStrokes}/${res.totalStrokes} nét (${res.score}%).`,
    });
    onCharCompleteRef.current?.(char, res.score);
  };

  const handleSwitchTraceMode = (next: TraceMode) => {
    setTraceMode(next);
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setTracedStrokes([]);
    setCurrentStrokeIdx(0);
    setStrokeScores([]);
    setCompletedAccuracy(null);
    setStatusBanner({
      kind: "info",
      text:
        next === "guided"
          ? "Chế độ đè theo thứ tự: vẽ từng nét trùng với nét động nền mờ."
          : "Chế độ đè tự do: nền thứ tự nét động chạy liên tục để bạn tô đè thoải mái.",
    });
  };

  const padPx = TRACE_PAD_RATIO * 1024;
  const innerScale = 1 - 2 * TRACE_PAD_RATIO;
  const opacityCfg = OPACITY_PRESETS[opacityLevel];
  const totalStrokes = strokeData?.strokes.length || 0;

  return (
    <div className="flex flex-col items-center gap-3.5 w-full">
      {/* Top Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 w-full">
        {/* Guided vs Free tracing */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            disabled={locked}
            onClick={() => handleSwitchTraceMode("guided")}
            className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
              traceMode === "guided"
                ? "bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Đè theo thứ tự
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => handleSwitchTraceMode("free")}
            className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
              traceMode === "free"
                ? "bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Tô đè tự do
          </button>
        </div>

        {/* Speed & Underlay Opacity */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[0.5, 1, 1.5].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeed(spd)}
                className={`px-2 py-1 text-[11px] font-mono-tabular rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  speed === spd
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(["light", "medium", "strong"] as OpacityLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setOpacityLevel(lvl)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  opacityLevel === lvl
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {OPACITY_PRESETS[lvl].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Dynamic Animation Pattern & Brush Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 w-full text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setFocusedStrokeIdx(null);
              setAnimMode((prev) => (prev === "sequence" ? "current" : "sequence"));
            }}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
            <span>
              {animMode === "sequence" ? "Nền: Lặp toàn bộ 1→N" : "Nền: Lặp nét hiện tại"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowGhostOutline((v) => !v)}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-medium cursor-pointer whitespace-nowrap"
          >
            {showGhostOutline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{showGhostOutline ? "Nền bóng mờ" : "Chỉ nét động"}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Ink swatches */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {BRUSH_INKS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setInkId(c.id)}
                title={c.label}
                aria-label={c.label}
                className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                  inkId === c.id
                    ? "bg-white dark:bg-slate-900 ring-2 ring-red-700 dark:ring-red-400"
                    : ""
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded-full border border-black/15 ${c.swatchClass}`} />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setWidthId((w) => (w === "medium" ? "bold" : "medium"))}
            className="min-h-[34px] px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-medium cursor-pointer whitespace-nowrap"
          >
            {widthId === "bold" ? "Nét đậm" : "Nét vừa"}
          </button>
        </div>
      </div>

      {/* Main Two-Layer Tracing Stage */}
      <div className="relative flex flex-col items-center">
        <div
          style={{
            width: canvasSize,
            height: canvasSize,
            touchAction: "none",
            overscrollBehavior: "contain",
          }}
          className={`mizige-grid relative rounded-xl border-2 shadow-xs overflow-hidden select-none touch-none ${
            locked
              ? "border-amber-200 dark:border-amber-800 opacity-85"
              : completedAccuracy !== null
                ? "border-emerald-500 dark:border-emerald-400"
                : "border-red-200 dark:border-red-800/70"
          }`}
        >
          {/* LAYER 1: Dynamic Faint Stroke-Order SVG Underlay */}
          {strokeData && (
            <svg
              viewBox="0 0 1024 1024"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <g transform={`translate(${padPx}, ${padPx}) scale(${innerScale})`}>
                <g transform="translate(0, 900) scale(1, -1)">
                  {/* 1A. Faint static whole-character silhouette */}
                  {showGhostOutline &&
                    strokeData.strokes.map((pathD, i) => {
                      const isDoneInGuided =
                        traceMode === "guided" && i < currentStrokeIdx;
                      return (
                        <path
                          key={`ghost-${i}`}
                          d={pathD}
                          fill={
                            isDoneInGuided
                              ? isDark
                                ? "rgba(52, 211, 153, 0.14)"
                                : "rgba(5, 150, 105, 0.10)"
                              : isDark
                                ? `rgba(248, 250, 252, ${opacityCfg.ghostAlpha})`
                                : `rgba(28, 25, 23, ${opacityCfg.ghostAlpha})`
                          }
                        />
                      );
                    })}

                  {/* 1B. Completed/already-swept strokes in sequence animation */}
                  {strokeData.strokes.map((pathD, i) => {
                    const median = strokeData.medians?.[i] || [];
                    const isAnimatingThis = i === animState.activeIdx;
                    const isPreviouslySwept =
                      animMode === "sequence" && i < animState.activeIdx;
                    const isGuidedTarget =
                      traceMode === "guided" && i === currentStrokeIdx;

                    if (!isAnimatingThis && !isPreviouslySwept && !isGuidedTarget) {
                      return null;
                    }

                    const maskId = `trace-mask-${reactId}-${i}`;

                    if (isAnimatingThis) {
                      const slice = buildPartialMedianSlice(median, animState.progress);
                      return (
                        <g key={`anim-${i}`}>
                          <defs>
                            <mask
                              id={maskId}
                              maskUnits="userSpaceOnUse"
                              x="-100"
                              y="-200"
                              width="1224"
                              height="1224"
                            >
                              <rect
                                x="-100"
                                y="-200"
                                width="1224"
                                height="1224"
                                fill="black"
                              />
                              {slice.pathD && (
                                <path
                                  d={slice.pathD}
                                  fill="none"
                                  stroke="white"
                                  strokeWidth="230"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}
                            </mask>
                          </defs>
                          <path
                            d={pathD}
                            mask={`url(#${maskId})`}
                            fill={
                              isDark
                                ? `rgba(248, 113, 113, ${opacityCfg.dynamicAlpha})`
                                : `rgba(185, 28, 28, ${opacityCfg.dynamicAlpha})`
                            }
                          />
                          {/* Moving directional brush tip */}
                          {slice.tip && (
                            <circle
                              cx={slice.tip[0]}
                              cy={slice.tip[1]}
                              r="26"
                              fill={isDark ? "#fbbf24" : "#f59e0b"}
                              fillOpacity="0.88"
                            />
                          )}
                        </g>
                      );
                    }

                    if (isPreviouslySwept) {
                      return (
                        <path
                          key={`swept-${i}`}
                          d={pathD}
                          fill={
                            isDark
                              ? `rgba(248, 113, 113, ${opacityCfg.dynamicAlpha * 0.45})`
                              : `rgba(185, 28, 28, ${opacityCfg.dynamicAlpha * 0.4})`
                          }
                        />
                      );
                    }

                    return null;
                  })}

                  {/* 1C. Stroke start indicator & order number for current target stroke */}
                  {(() => {
                    const badgeIdx =
                      traceMode === "guided" && currentStrokeIdx < totalStrokes
                        ? currentStrokeIdx
                        : animState.activeIdx;
                    const startPt = strokeData.medians?.[badgeIdx]?.[0];
                    if (!startPt) return null;
                    return (
                      <g transform={`translate(${startPt[0]}, ${startPt[1]}) scale(1, -1)`}>
                        <circle
                          cx="0"
                          cy="0"
                          r="36"
                          fill={isDark ? "#f59e0b" : "#ea580c"}
                          fillOpacity="0.86"
                        />
                        <text
                          x="0"
                          y="10"
                          textAnchor="middle"
                          fontSize="36"
                          fontWeight="700"
                          fill="#ffffff"
                        >
                          {badgeIdx + 1}
                        </text>
                      </g>
                    );
                  })()}
                </g>
              </g>
            </svg>
          )}

          {/* LAYER 2: Interactive User Calligraphy Tracing Canvas */}
          <canvas
            ref={canvasRef}
            style={{
              width: canvasSize,
              height: canvasSize,
              touchAction: "none",
              overscrollBehavior: "contain",
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishActiveStroke}
            onPointerCancel={finishActiveStroke}
            onContextMenu={(e) => e.preventDefault()}
            className={`relative z-10 block w-full h-full touch-none select-none ${
              locked ? "pointer-events-none" : "cursor-crosshair"
            }`}
          />

          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80 dark:bg-slate-900/80 text-xs text-slate-500 dark:text-slate-400">
              Đang tải thứ tự nét chữ &ldquo;{char}&rdquo;...
            </div>
          )}

          {errorMsg && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center bg-white/95 dark:bg-slate-900/95">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mb-1" />
              <p className="text-xs text-slate-600 dark:text-slate-400">{errorMsg}</p>
            </div>
          )}

          {locked && (
            <div className="absolute bottom-2 inset-x-2 z-20 flex justify-center pointer-events-none">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-950/85 text-amber-50 text-[11px] font-medium">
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
            onClick={() => setAnimPlaying((p) => !p)}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {animPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{animPlaying ? "Tạm dừng nét động" : "Chạy nét động"}</span>
          </button>

          <button
            type="button"
            disabled={locked || tracedStrokes.length === 0}
            onClick={handleUndo}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Lùi nét</span>
          </button>

          <button
            type="button"
            disabled={locked}
            onClick={handleReset}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Viết lại</span>
          </button>

          {traceMode === "guided" && currentStrokeIdx < totalStrokes && (
            <button
              type="button"
              disabled={locked}
              onClick={handleSkipStroke}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Bỏ qua nét</span>
            </button>
          )}

          {traceMode === "free" && (
            <button
              type="button"
              disabled={locked || tracedStrokes.length === 0}
              onClick={handleGradeFreeTrace}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Chấm điểm chữ này</span>
            </button>
          )}

          {completedAccuracy !== null && hasNextChar && onNextChar && (
            <button
              type="button"
              onClick={onNextChar}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Chữ tiếp theo →</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Tracing Feedback Bar */}
      <div
        className={`w-full rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs ${
          statusBanner.kind === "success"
            ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
            : statusBanner.kind === "warn"
              ? "bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
              : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {statusBanner.kind === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : statusBanner.kind === "warn" ? (
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
          )}
          <span className="font-medium leading-snug">{statusBanner.text}</span>
        </div>

        {totalStrokes > 0 && (
          <span className="font-mono-tabular font-semibold shrink-0">
            {traceMode === "guided"
              ? `${Math.min(currentStrokeIdx, totalStrokes)}/${totalStrokes} nét`
              : `${tracedStrokes.length} nét`}
          </span>
        )}
      </div>

      {/* Clickable Stroke-Order Strip for Jumping/Focusing Any Stroke */}
      {strokeData && strokeData.strokes.length > 0 && (
        <div className="w-full pt-2.5 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Thứ tự {strokeData.strokes.length} nét (bấm để xem nét động tương ứng)
            </span>
            <span className="text-[11px] font-mono-tabular text-red-700 dark:text-red-400 font-semibold">
              Đang chạy nét {animState.activeIdx + 1}/{strokeData.strokes.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {strokeData.strokes.map((_, idx) => {
              const isCompleted = traceMode === "guided" && idx < currentStrokeIdx;
              const isCurrentAnim = animState.activeIdx === idx;
              const startPt = strokeData.medians?.[idx]?.[0];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setFocusedStrokeIdx(idx);
                    setAnimMode("current");
                    setAnimPlaying(true);
                    setAnimState({ activeIdx: idx, progress: 0, cycleDone: false });
                  }}
                  className={`shrink-0 flex flex-col items-center p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isCompleted
                      ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700"
                      : isCurrentAnim
                        ? "bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-600"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
                >
                  <svg viewBox="0 0 1024 1024" className="w-10 h-10">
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
                      {startPt && (
                        <circle cx={startPt[0]} cy={startPt[1]} r="38" fill="#f59e0b" />
                      )}
                    </g>
                  </svg>
                  <span className="text-[10px] font-mono-tabular font-semibold text-slate-600 dark:text-slate-300">
                    {idx + 1}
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
