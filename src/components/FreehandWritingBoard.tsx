import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CornerDownLeft,
  Delete,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  Grid2X2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Space,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
} from "lucide-react";
import { useActiveAchievementTheme } from "../utils/achievementThemes";
import { extractHanziChars, speakChinese } from "../utils/chineseHelpers";
import { useAppTheme } from "../utils/theme";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";

export interface StrokePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized width multiplier ~0.55..1.45
}

export interface HandwrittenStroke {
  points: StrokePoint[];
  colorId: InkColorId;
  sizeId: BrushSizeId;
}

export type InkColorId = "ink" | "vermilion" | "indigo";
export type BrushSizeId = "thin" | "medium" | "bold";
export type BoardGridStyle = "mizige" | "tianzi" | "blank";
export type TileScaleId = "sm" | "md" | "lg";

export interface BoardEntry {
  id: string;
  kind: "char" | "space" | "newline";
  strokes: HandwrittenStroke[];
  referenceChar?: string;
  createdAt: number;
}

export interface WritingSheet {
  id: string;
  title: string;
  entries: BoardEntry[];
  updatedAt: number;
}

interface FreehandWritingBoardProps {
  targetPhrase?: string;
  targetMeaning?: string;
  targetPinyin?: string;
  onCharWritten?: (char: string) => void;
  onApplyCustomPhrase?: (phrase: string) => void;
}

const STORAGE_BOARDS_KEY = "hanngu_hsk30_writing_boards_v1";

const INK_COLORS: Array<{
  id: InkColorId;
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

const BRUSH_SIZES: Array<{
  id: BrushSizeId;
  label: string;
  baseRatio: number; // fraction of canvas dimension
}> = [
  { id: "thin", label: "Mảnh", baseRatio: 0.022 },
  { id: "medium", label: "Vừa", baseRatio: 0.036 },
  { id: "bold", label: "Đậm", baseRatio: 0.052 },
];

const TILE_SCALES: Array<{
  id: TileScaleId;
  label: string;
  px: number;
}> = [
  { id: "sm", label: "Nhỏ", px: 46 },
  { id: "md", label: "Vừa", px: 62 },
  { id: "lg", label: "Lớn", px: 82 },
];

const AUTO_COMMIT_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: "Tắt" },
  { value: 1100, label: "1.1s" },
  { value: 1600, label: "1.6s" },
  { value: 2200, label: "2.2s" },
];

function resolveInkHex(colorId: InkColorId, isDark: boolean): string {
  const found = INK_COLORS.find((c) => c.id === colorId) || INK_COLORS[0];
  return isDark ? found.darkHex : found.lightHex;
}

function resolveBrushRatio(sizeId: BrushSizeId): number {
  const found = BRUSH_SIZES.find((b) => b.id === sizeId) || BRUSH_SIZES[1];
  return found.baseRatio;
}

function createDefaultSheet(index = 1): WritingSheet {
  return {
    id: `sheet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `Bảng viết ${index}`,
    entries: [],
    updatedAt: Date.now(),
  };
}

function loadSavedSheets(): WritingSheet[] {
  try {
    const raw = getUserStorageItem(STORAGE_BOARDS_KEY);
    if (!raw) return [createDefaultSheet(1)];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createDefaultSheet(1)];
    }
    const sanitized = parsed
      .filter((s): s is WritingSheet => Boolean(s && typeof s.id === "string" && Array.isArray(s.entries)))
      .slice(0, 20);
    return sanitized.length > 0 ? sanitized : [createDefaultSheet(1)];
  } catch {
    return [createDefaultSheet(1)];
  }
}

function drawGridLines(
  ctx: CanvasRenderingContext2D,
  size: number,
  gridStyle: BoardGridStyle,
  isDark: boolean,
  isMiniature: boolean
): void {
  if (gridStyle === "blank") return;
  const lineAlpha = isMiniature ? (isDark ? 0.16 : 0.14) : isDark ? 0.28 : 0.22;
  const diagAlpha = isMiniature ? (isDark ? 0.08 : 0.07) : isDark ? 0.14 : 0.11;
  const strokeRgb = isDark ? "248, 113, 113" : "185, 28, 28";

  ctx.save();
  ctx.lineWidth = Math.max(0.75, size * 0.003);
  ctx.setLineDash(isMiniature ? [2, 2] : [4, 4]);
  ctx.strokeStyle = `rgba(${strokeRgb}, ${lineAlpha})`;

  const half = size / 2;
  ctx.beginPath();
  ctx.moveTo(half, 0);
  ctx.lineTo(half, size);
  ctx.moveTo(0, half);
  ctx.lineTo(size, half);
  ctx.stroke();

  if (gridStyle === "mizige") {
    ctx.strokeStyle = `rgba(${strokeRgb}, ${diagAlpha})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.moveTo(size, 0);
    ctx.lineTo(0, size);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHandwrittenStroke(
  ctx: CanvasRenderingContext2D,
  stroke: HandwrittenStroke,
  canvasSize: number,
  isDark: boolean,
  maxPoints?: number
): void {
  const pts = maxPoints !== undefined ? stroke.points.slice(0, maxPoints) : stroke.points;
  if (pts.length === 0) return;

  const color = resolveInkHex(stroke.colorId, isDark);
  const baseWidth = Math.max(1.2, canvasSize * resolveBrushRatio(stroke.sizeId));

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    const p = pts[0];
    ctx.beginPath();
    ctx.arc(p.x * canvasSize, p.y * canvasSize, Math.max(0.8, (baseWidth * p.w) / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const prevX = prev.x * canvasSize;
    const prevY = prev.y * canvasSize;
    const currX = curr.x * canvasSize;
    const currY = curr.y * canvasSize;

    const startX = i === 1 ? prevX : (prevX + currX) / 2;
    const startY = i === 1 ? prevY : (prevY + currY) / 2;
    const endX = next ? (currX + next.x * canvasSize) / 2 : currX;
    const endY = next ? (currY + next.y * canvasSize) / 2 : currY;

    ctx.lineWidth = Math.max(1, baseWidth * ((prev.w + curr.w) / 2));
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(currX, currY, endX, endY);
    ctx.stroke();
  }
  ctx.restore();
}

function renderStrokesToCanvas(
  canvas: HTMLCanvasElement,
  strokes: HandwrittenStroke[],
  size: number,
  gridStyle: BoardGridStyle,
  isDark: boolean,
  options?: {
    isMiniature?: boolean;
    ghostChar?: string;
    activeStroke?: HandwrittenStroke | null;
    maxPointProgress?: { strokeIdx: number; pointCount: number } | null;
  }
): void {
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;
  const targetPx = Math.round(size * dpr);
  if (canvas.width !== targetPx || canvas.height !== targetPx) {
    canvas.width = targetPx;
    canvas.height = targetPx;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, size, size);

  drawGridLines(ctx, size, gridStyle, isDark, Boolean(options?.isMiniature));

  if (options?.ghostChar) {
    ctx.save();
    ctx.font = `600 ${Math.round(size * 0.72)}px "Noto Serif SC", "Noto Sans SC", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isDark ? "rgba(248, 250, 252, 0.13)" : "rgba(28, 25, 23, 0.11)";
    ctx.fillText(options.ghostChar, size / 2, size * 0.525);
    ctx.restore();
  }

  const limit = options?.maxPointProgress;
  for (let sIdx = 0; sIdx < strokes.length; sIdx++) {
    if (limit) {
      if (sIdx > limit.strokeIdx) break;
      if (sIdx === limit.strokeIdx) {
        drawHandwrittenStroke(ctx, strokes[sIdx], size, isDark, limit.pointCount);
        break;
      }
    }
    drawHandwrittenStroke(ctx, strokes[sIdx], size, isDark);
  }

  if (options?.activeStroke) {
    drawHandwrittenStroke(ctx, options.activeStroke, size, isDark);
  }

  ctx.restore();
}

function MiniatureWrittenTile({
  entry,
  sizePx,
  gridStyle,
  isDark,
  isSelected,
  isReplaying,
  onSelect,
}: {
  entry: BoardEntry;
  sizePx: number;
  gridStyle: BoardGridStyle;
  isDark: boolean;
  isSelected: boolean;
  isReplaying: boolean;
  onSelect: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!isReplaying || entry.strokes.length === 0) {
      renderStrokesToCanvas(canvas, entry.strokes, sizePx, gridStyle, isDark, {
        isMiniature: true,
      });
      return;
    }

    let rafId = 0;
    let strokeIdx = 0;
    let pointCount = 1;
    let lastTick = 0;

    const step = (ts: number) => {
      if (!canvasRef.current) return;
      if (ts - lastTick >= 18) {
        lastTick = ts;
        renderStrokesToCanvas(canvasRef.current, entry.strokes, sizePx, gridStyle, isDark, {
          isMiniature: true,
          maxPointProgress: { strokeIdx, pointCount },
        });
        const currentPts = entry.strokes[strokeIdx]?.points.length || 1;
        pointCount += Math.max(1, Math.ceil(currentPts / 12));
        if (pointCount > currentPts) {
          strokeIdx += 1;
          pointCount = 1;
        }
      }
      if (strokeIdx < entry.strokes.length) {
        rafId = requestAnimationFrame(step);
      } else {
        renderStrokesToCanvas(canvasRef.current, entry.strokes, sizePx, gridStyle, isDark, {
          isMiniature: true,
        });
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [entry.strokes, sizePx, gridStyle, isDark, isReplaying]);

  return (
    <button
      type="button"
      onClick={onSelect}
      style={{ width: sizePx, height: sizePx }}
      title={
        entry.referenceChar
          ? `Chữ đã viết (${entry.referenceChar}) — bấm để xem hoặc sửa`
          : "Chữ đã viết — bấm để xem lại hoặc sửa"
      }
      className={`relative shrink-0 rounded-lg border transition-all cursor-pointer overflow-hidden bg-[#fffdf7] dark:bg-[#181411] ${
        isSelected
          ? "border-red-700 dark:border-red-400 ring-2 ring-red-700/25 dark:ring-red-400/25 shadow-sm"
          : "border-stone-200 dark:border-stone-700 hover:border-red-400 dark:hover:border-red-500"
      }`}
    >
      <canvas
        ref={canvasRef}
        style={{ width: sizePx, height: sizePx }}
        className="block"
      />
      {entry.referenceChar && sizePx >= 56 && (
        <span className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-hanzi text-stone-400 dark:text-stone-500 leading-none">
          {entry.referenceChar}
        </span>
      )}
    </button>
  );
}

export default function FreehandWritingBoard({
  targetPhrase = "",
  targetMeaning = "",
  targetPinyin = "",
  onCharWritten,
  onApplyCustomPhrase,
}: FreehandWritingBoardProps) {
  const [appTheme] = useAppTheme();
  const isDark = appTheme === "dark";
  const theme = useActiveAchievementTheme();

  const [sheets, setSheets] = useState<WritingSheet[]>(() => loadSavedSheets());
  const [activeSheetId, setActiveSheetId] = useState<string>("");

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) || sheets[0] || createDefaultSheet(1),
    [sheets, activeSheetId]
  );

  // Pad settings
  const [inkColor, setInkColor] = useState<InkColorId>("ink");
  const [brushSize, setBrushSize] = useState<BrushSizeId>("medium");
  const [gridStyle, setGridStyle] = useState<BoardGridStyle>("mizige");
  const [tileScale, setTileScale] = useState<TileScaleId>("md");
  const [autoCommitMs, setAutoCommitMs] = useState<number>(1600);
  const [showGhostGuide, setShowGhostGuide] = useState<boolean>(false);
  const [guideCharIdx, setGuideCharIdx] = useState<number>(0);
  const [customPhraseInput, setCustomPhraseInput] = useState<string>("");

  // Active pad strokes
  const [strokes, setStrokes] = useState<HandwrittenStroke[]>([]);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [replayingTileId, setReplayingTileId] = useState<string | null>(null);
  const [isShrinking, setIsShrinking] = useState<boolean>(false);
  const [shrinkPreviewUrl, setShrinkPreviewUrl] = useState<string | null>(null);
  const [autoCommitProgress, setAutoCommitProgress] = useState<number>(0);

  // Pad canvas size responsive (constraints keep pad + saved sheet simultaneously visible on mobile)
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() =>
    typeof window !== "undefined"
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1024, height: 768 }
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () =>
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const isMobileViewport = viewportSize.width < 640;
  const padSize = useMemo(() => {
    if (viewportSize.width < 640) {
      return Math.max(
        180,
        Math.min(
          220,
          Math.round(viewportSize.height * 0.27),
          viewportSize.width - 56
        )
      );
    }
    if (viewportSize.width < 1024) return 350;
    return 370;
  }, [viewportSize]);

  // Persist sheets per user
  useEffect(() => {
    setUserStorageItem(STORAGE_BOARDS_KEY, JSON.stringify(sheets));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("hsk30-writing-boards-updated", { detail: sheets })
      );
    }
  }, [sheets]);

  const targetChars = useMemo(() => extractHanziChars(targetPhrase), [targetPhrase]);
  useEffect(() => {
    setGuideCharIdx(0);
  }, [targetPhrase]);

  const activeGhostChar =
    showGhostGuide && targetChars.length > 0
      ? targetChars[guideCharIdx] || targetChars[0]
      : undefined;

  const padCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const prevEntryCountRef = useRef<number>(activeSheet.entries.length);
  const activeStrokeRef = useRef<HandwrittenStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastSampleMetaRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const autoCommitTimerRef = useRef<number | null>(null);
  const autoProgressRafRef = useRef<number | null>(null);

  // Prevent touch scrolling/rubber-band on the drawing pad canvas while keeping the sheet below steady
  useEffect(() => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const preventTouchScroll = (ev: TouchEvent) => {
      if (ev.cancelable) {
        ev.preventDefault();
      }
    };
    canvas.addEventListener("touchstart", preventTouchScroll, { passive: false });
    canvas.addEventListener("touchmove", preventTouchScroll, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", preventTouchScroll);
      canvas.removeEventListener("touchmove", preventTouchScroll);
    };
  }, []);

  // Auto-scroll the miniature sheet to reveal newly shrunken characters immediately
  useEffect(() => {
    const count = activeSheet.entries.length;
    if (count > prevEntryCountRef.current && sheetScrollRef.current) {
      sheetScrollRef.current.scrollTop = sheetScrollRef.current.scrollHeight;
    }
    prevEntryCountRef.current = count;
  }, [activeSheet.entries.length]);

  const cancelAutoCommit = useCallback(() => {
    if (autoCommitTimerRef.current !== null) {
      window.clearTimeout(autoCommitTimerRef.current);
      autoCommitTimerRef.current = null;
    }
    if (autoProgressRafRef.current !== null) {
      cancelAnimationFrame(autoProgressRafRef.current);
      autoProgressRafRef.current = null;
    }
    setAutoCommitProgress(0);
  }, []);

  const redrawPad = useCallback(() => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    renderStrokesToCanvas(canvas, strokes, padSize, gridStyle, isDark, {
      ghostChar: activeGhostChar,
      activeStroke: activeStrokeRef.current,
    });
  }, [strokes, padSize, gridStyle, isDark, activeGhostChar]);

  useEffect(() => {
    redrawPad();
  }, [redrawPad]);

  const updateActiveSheetEntries = useCallback(
    (updater: (prev: BoardEntry[]) => BoardEntry[]) => {
      setSheets((prevSheets) =>
        prevSheets.map((s) =>
          s.id === activeSheet.id
            ? { ...s, entries: updater(s.entries), updatedAt: Date.now() }
            : s
        )
      );
    },
    [activeSheet.id]
  );

  const commitCurrentChar = useCallback(
    (strokesOverride?: HandwrittenStroke[]) => {
      cancelAutoCommit();
      const toCommit = strokesOverride ?? strokes;
      if (toCommit.length === 0) return;

      const snapshotCanvas = padCanvasRef.current;
      let previewDataUrl: string | null = null;
      if (snapshotCanvas) {
        try {
          previewDataUrl = snapshotCanvas.toDataURL("image/png");
        } catch {
          previewDataUrl = null;
        }
      }

      const refChar =
        showGhostGuide && targetChars.length > 0
          ? targetChars[guideCharIdx] || targetChars[0]
          : undefined;

      if (editingEntryId) {
        updateActiveSheetEntries((prev) =>
          prev.map((e) =>
            e.id === editingEntryId
              ? { ...e, strokes: toCommit, referenceChar: refChar ?? e.referenceChar }
              : e
          )
        );
        setSelectedTileId(editingEntryId);
        setEditingEntryId(null);
      } else {
        const newEntry: BoardEntry = {
          id: `char_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: "char",
          strokes: toCommit,
          referenceChar: refChar,
          createdAt: Date.now(),
        };
        updateActiveSheetEntries((prev) => [...prev, newEntry]);
        setSelectedTileId(newEntry.id);
      }

      if (refChar) {
        onCharWritten?.(refChar);
        if (targetChars.length > 1) {
          setGuideCharIdx((prev) => (prev + 1) % targetChars.length);
        }
      }

      if (previewDataUrl) {
        setShrinkPreviewUrl(previewDataUrl);
        setIsShrinking(true);
        window.setTimeout(() => {
          setIsShrinking(false);
          setShrinkPreviewUrl(null);
        }, 210);
      }

      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      setStrokes([]);
    },
    [
      cancelAutoCommit,
      strokes,
      showGhostGuide,
      targetChars,
      guideCharIdx,
      editingEntryId,
      updateActiveSheetEntries,
      onCharWritten,
    ]
  );

  // Keep a ref to latest commitCurrentChar so the auto-commit timer never calls a stale closure
  const commitRef = useRef(commitCurrentChar);
  useEffect(() => {
    commitRef.current = commitCurrentChar;
  }, [commitCurrentChar]);

  const scheduleAutoCommit = useCallback(() => {
    cancelAutoCommit();
    if (autoCommitMs <= 0) return;

    const startTs = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTs;
      const pct = Math.min(1, elapsed / autoCommitMs);
      setAutoCommitProgress(pct);
      if (pct < 1) {
        autoProgressRafRef.current = requestAnimationFrame(tick);
      }
    };
    autoProgressRafRef.current = requestAnimationFrame(tick);

    autoCommitTimerRef.current = window.setTimeout(() => {
      cancelAutoCommit();
      commitRef.current();
    }, autoCommitMs);
  }, [autoCommitMs, cancelAutoCommit]);

  useEffect(() => {
    return () => cancelAutoCommit();
  }, [cancelAutoCommit]);

  // Pointer drawing handlers
  const getNormalizedPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): StrokePoint | null => {
    const canvas = padCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const now = performance.now();

    let weight = 1;
    if (e.pointerType === "pen" && e.pressure > 0 && e.pressure <= 1) {
      weight = 0.65 + e.pressure * 0.75;
    } else if (lastSampleMetaRef.current) {
      const dx = (nx - lastSampleMetaRef.current.x) * rect.width;
      const dy = (ny - lastSampleMetaRef.current.y) * rect.height;
      const dt = Math.max(4, now - lastSampleMetaRef.current.t);
      const velocity = Math.hypot(dx, dy) / dt; // px per ms
      // Fast flicks taper slightly thinner; deliberate pauses press slightly thicker
      weight = Math.max(0.68, Math.min(1.22, 1.15 - velocity * 0.22));
    }
    lastSampleMetaRef.current = { x: nx, y: ny, t: now };
    return { x: nx, y: ny, w: weight };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    cancelAutoCommit();

    const canvas = padCanvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
    }
    activePointerIdRef.current = e.pointerId;
    lastSampleMetaRef.current = null;

    const pt = getNormalizedPoint(e);
    if (!pt) return;

    activeStrokeRef.current = {
      points: [pt],
      colorId: inkColor,
      sizeId: brushSize,
    };
    setIsDrawing(true);
    redrawPad();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      return;
    }
    e.preventDefault();
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev) {
      const dist = Math.hypot((pt.x - prev.x) * padSize, (pt.y - prev.y) * padSize);
      if (dist < 1.4) return;
    }
    pts.push(pt);
    redrawPad();
  };

  const finishActiveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
      return;
    }
    const canvas = padCanvasRef.current;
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
    setIsDrawing(false);

    if (finished.points.length > 0) {
      setStrokes((prev) => [...prev, finished]);
      if (autoCommitMs > 0) {
        scheduleAutoCommit();
      }
    }
  };

  const handleUndoStroke = () => {
    cancelAutoCommit();
    setStrokes((prev) => {
      const next = prev.slice(0, -1);
      if (next.length > 0 && autoCommitMs > 0) {
        scheduleAutoCommit();
      }
      return next;
    });
  };

  const handleClearPad = () => {
    cancelAutoCommit();
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setStrokes([]);
    setEditingEntryId(null);
  };

  const handleInsertSpace = () => {
    cancelAutoCommit();
    if (strokes.length > 0) {
      commitCurrentChar();
    }
    const entry: BoardEntry = {
      id: `space_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "space",
      strokes: [],
      createdAt: Date.now(),
    };
    updateActiveSheetEntries((prev) => [...prev, entry]);
  };

  const handleInsertNewline = () => {
    cancelAutoCommit();
    if (strokes.length > 0) {
      commitCurrentChar();
    }
    const entry: BoardEntry = {
      id: `nl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: "newline",
      strokes: [],
      createdAt: Date.now(),
    };
    updateActiveSheetEntries((prev) => [...prev, entry]);
  };

  const handleBackspaceTile = () => {
    updateActiveSheetEntries((prev) => prev.slice(0, -1));
    setSelectedTileId(null);
  };

  const handleDeleteTile = (tileId: string) => {
    updateActiveSheetEntries((prev) => prev.filter((e) => e.id !== tileId));
    if (selectedTileId === tileId) setSelectedTileId(null);
    if (editingEntryId === tileId) {
      setEditingEntryId(null);
      setStrokes([]);
    }
  };

  const handleLoadTileToPad = (entry: BoardEntry) => {
    if (entry.kind !== "char") return;
    cancelAutoCommit();
    setEditingEntryId(entry.id);
    setStrokes(entry.strokes.map((s) => ({ ...s, points: [...s.points] })));
  };

  const handleReplayTile = (tileId: string) => {
    setReplayingTileId(null);
    window.setTimeout(() => setReplayingTileId(tileId), 20);
  };

  const handleCreateSheet = () => {
    const newSheet = createDefaultSheet(sheets.length + 1);
    setSheets((prev) => [...prev, newSheet]);
    setActiveSheetId(newSheet.id);
    setSelectedTileId(null);
    handleClearPad();
  };

  const handleClearSheet = () => {
    updateActiveSheetEntries(() => []);
    setSelectedTileId(null);
    setEditingEntryId(null);
  };

  const handleDeleteSheet = (sheetId: string) => {
    if (sheets.length <= 1) {
      handleClearSheet();
      return;
    }
    const remaining = sheets.filter((s) => s.id !== sheetId);
    setSheets(remaining);
    if (activeSheetId === sheetId) {
      setActiveSheetId(remaining[0].id);
      setSelectedTileId(null);
      setEditingEntryId(null);
    }
  };

  const handleApplyPhraseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractHanziChars(customPhraseInput);
    if (extracted.length === 0) return;
    onApplyCustomPhrase?.(extracted.join(""));
    setShowGhostGuide(true);
    setGuideCharIdx(0);
    setCustomPhraseInput("");
  };

  const handleExportPng = () => {
    const entries = activeSheet.entries;
    if (entries.length === 0) return;

    const tilePx = 104;
    const gap = 10;
    const padX = 28;
    const headerH = 54;
    const maxCols = 8;

    // Lay out rows respecting manual newlines and wrapping at maxCols
    const rows: BoardEntry[][] = [[]];
    for (const item of entries) {
      if (item.kind === "newline") {
        if (rows[rows.length - 1].length > 0) {
          rows.push([]);
        }
        continue;
      }
      if (rows[rows.length - 1].length >= maxCols) {
        rows.push([]);
      }
      rows[rows.length - 1].push(item);
    }

    const rowCount = Math.max(1, rows.length);
    const colCount = Math.max(
      4,
      Math.min(maxCols, Math.max(...rows.map((r) => r.length), 1))
    );
    const width = padX * 2 + colCount * tilePx + (colCount - 1) * gap;
    const height = headerH + padX + rowCount * tilePx + (rowCount - 1) * gap + 24;

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = width * 2;
    exportCanvas.height = height * 2;
    const ctx = exportCanvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(2, 2);
    ctx.fillStyle = isDark ? "#14110f" : "#fbf7ee";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = isDark ? "#f5f0e6" : "#1c1917";
    ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      targetPhrase ? `${activeSheet.title} — ${targetPhrase}` : activeSheet.title,
      padX,
      34
    );

    rows.forEach((row, rIdx) => {
      const y = headerH + rIdx * (tilePx + gap);
      row.forEach((item, cIdx) => {
        const x = padX + cIdx * (tilePx + gap);
        if (item.kind === "space") {
          return;
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = isDark ? "#181411" : "#fffdf7";
        ctx.strokeStyle = isDark ? "#44403c" : "#d6d3d1";
        ctx.lineWidth = 1;
        ctx.fillRect(0, 0, tilePx, tilePx);
        ctx.strokeRect(0, 0, tilePx, tilePx);
        drawGridLines(ctx, tilePx, gridStyle, isDark, true);
        for (const s of item.strokes) {
          drawHandwrittenStroke(ctx, s, tilePx, isDark);
        }
        ctx.restore();
      });
    });

    const link = document.createElement("a");
    link.download = `${activeSheet.title.replace(/\s+/g, "_")}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
  };

  const activeTileScalePx =
    TILE_SCALES.find((t) => t.id === tileScale)?.px || 62;
  const effectiveTilePx = isMobileViewport
    ? Math.min(activeTileScalePx, 46)
    : activeTileScalePx;
  const charCount = activeSheet.entries.filter((e) => e.kind === "char").length;
  const selectedEntry = useMemo(
    () => activeSheet.entries.find((e) => e.id === selectedTileId) || null,
    [activeSheet.entries, selectedTileId]
  );

  return (
    <div className="space-y-2.5 sm:space-y-5">
      {/* Compact Target Phrase / Practice Guide Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                Bảng viết tay chữ Hán
              </span>
              {targetPhrase && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span className="font-hanzi text-sm sm:text-base font-bold text-red-700 dark:text-red-400">
                    {targetPhrase}
                  </span>
                  {targetPinyin && (
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {targetPinyin}
                    </span>
                  )}
                  {targetMeaning && (
                    <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                      — {targetMeaning}
                    </span>
                  )}
                </>
              )}
            </div>
            <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Chạm vào ô lớn để viết từng chữ; khi hoàn thành chữ sẽ thu nhỏ và lưu y nguyên nét tay của bạn vào bảng bên cạnh.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleApplyPhraseSubmit}
          className="flex items-center gap-1.5 sm:gap-2 w-full lg:w-auto shrink-0"
        >
          <input
            type="text"
            value={customPhraseInput}
            onChange={(e) => setCustomPhraseInput(e.target.value)}
            placeholder="Nhập chữ / cụm chữ muốn luyện (vd: 我爱你)..."
            className="flex-1 min-w-0 sm:w-64 min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-red-700"
          />
          <button
            type="submit"
            className="min-h-[38px] sm:min-h-[40px] px-3 py-1 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Đặt mẫu
          </button>
          {targetPhrase && (
            <button
              type="button"
              onClick={() => speakChinese(targetPhrase)}
              title="Nghe phát âm cụm chữ"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center px-2 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>

      {/* Main Two-Zone Split: Writing Pad on Top (Mobile) / Left (Desktop), Saved Sheet Directly Below (Mobile) / Right (Desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-5 items-start">
        {/* TOP / LEFT ZONE: Interactive Touch Writing Pad */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-5 space-y-2.5 sm:space-y-4">
          {/* Pen, Color, Grid & Ghost Guide Controls */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pb-2 sm:pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Ink Swatches */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {INK_COLORS.map((c) => {
                  const active = inkColor === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setInkColor(c.id)}
                      title={c.label}
                      aria-label={c.label}
                      className={`w-7 h-7 rounded-md flex items-center justify-center transition-transform cursor-pointer ${
                        active
                          ? "bg-white dark:bg-slate-900 ring-2 ring-red-700 dark:ring-red-400 scale-105"
                          : "hover:scale-105"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border border-black/15 dark:border-white/20 ${c.swatchClass}`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Brush Width */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {BRUSH_SIZES.map((b) => {
                  const active = brushSize === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBrushSize(b.id)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Grid Style */}
              <button
                type="button"
                onClick={() =>
                  setGridStyle((g) =>
                    g === "mizige" ? "tianzi" : g === "tianzi" ? "blank" : "mizige"
                  )
                }
                className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Grid2X2 className="w-3.5 h-3.5" />
                <span>
                  {gridStyle === "mizige"
                    ? "Ô Mễ tự"
                    : gridStyle === "tianzi"
                      ? "Ô Điền tự"
                      : "Nền trơn"}
                </span>
              </button>

              {/* Ghost character guide toggle */}
              {targetChars.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowGhostGuide((v) => !v)}
                  className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    showGhostGuide
                      ? theme.activeTabClass
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {showGhostGuide ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  <span>{showGhostGuide ? "Có nét mờ" : "Viết tự do"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Character progress strip when ghost guide is active */}
          {showGhostGuide && targetChars.length > 0 && (
            <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 rounded-lg px-3 py-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Đang luyện:
                </span>
                {targetChars.map((ch, idx) => (
                  <button
                    key={`${ch}-${idx}`}
                    type="button"
                    onClick={() => setGuideCharIdx(idx)}
                    className={`w-8 h-8 rounded-md font-hanzi text-base font-bold border transition-colors cursor-pointer ${
                      idx === guideCharIdx
                        ? theme.activeTabClass
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => speakChinese(activeGhostChar || targetPhrase)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 cursor-pointer shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Đọc</span>
              </button>
            </div>
          )}

          {/* Main Touch Canvas (isolated from page scroll & miniature sheet below) */}
          <div className="flex flex-col items-center">
            <div
              style={{
                width: padSize,
                height: padSize,
                touchAction: "none",
                overscrollBehavior: "contain",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
              }}
              className={`relative rounded-xl border-2 overflow-hidden select-none touch-none bg-[#fffdf7] dark:bg-[#181411] transition-colors ${
                editingEntryId
                  ? "border-amber-500 dark:border-amber-400 shadow-sm"
                  : "border-red-200 dark:border-red-800/70 shadow-xs"
              }`}
            >
              <canvas
                ref={padCanvasRef}
                style={{
                  width: padSize,
                  height: padSize,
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
                className="block w-full h-full cursor-crosshair touch-none select-none"
              />

              {/* Empty state hint inside canvas */}
              {strokes.length === 0 && !isDrawing && !isShrinking && (
                <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
                  <span className="text-[11px] font-medium text-stone-400 dark:text-stone-500 text-center">
                    {activeGhostChar
                      ? `Tô hoặc tự viết chữ "${activeGhostChar}" lên màn hình`
                      : "Chạm và viết 1 chữ lên đây"}
                  </span>
                </div>
              )}

              {/* Shrink-to-board visual settling overlay */}
              {isShrinking && shrinkPreviewUrl && (
                <img
                  src={shrinkPreviewUrl}
                  alt="Chữ đang thu nhỏ vào bảng"
                  className="board-shrink-fade pointer-events-none absolute inset-0 w-full h-full object-contain"
                />
              )}

              {/* Auto-commit subtle progress strip */}
              {autoCommitMs > 0 && autoCommitProgress > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 inset-x-0 h-1 bg-stone-200/70 dark:bg-stone-700/70"
                >
                  <div
                    style={{
                      transform: `scaleX(${autoCommitProgress})`,
                      transformOrigin: "left center",
                    }}
                    className="h-full bg-red-600 dark:bg-red-400"
                  />
                </div>
              )}
            </div>

            {editingEntryId && (
              <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                Đang chỉnh sửa một ô chữ từ bảng · Bấm &ldquo;Cập nhật vào bảng&rdquo; khi xong.
              </p>
            )}

            {/* Primary Pad Action Bar */}
            <div className="mt-2.5 sm:mt-3.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 w-full">
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={handleUndoStroke}
                className="min-h-[40px] sm:min-h-[42px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Lùi nét</span>
              </button>

              <button
                type="button"
                disabled={strokes.length === 0 && !editingEntryId}
                onClick={handleClearPad}
                className="min-h-[40px] sm:min-h-[42px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Xóa ô</span>
              </button>

              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => commitCurrentChar()}
                className="min-h-[40px] sm:min-h-[42px] inline-flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>
                  {editingEntryId ? "Cập nhật vào bảng" : "Xong chữ → Thu nhỏ"}
                </span>
              </button>
            </div>

            {/* Auto-shrink timing selector */}
            <div className="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 dark:border-slate-800 w-full flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
              <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-red-700 dark:text-red-400 shrink-0" />
                <span className="font-medium">Tự thu nhỏ:</span>
              </div>
              <div className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {AUTO_COMMIT_OPTIONS.map((opt) => {
                  const active = autoCommitMs === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        cancelAutoCommit();
                        setAutoCommitMs(opt.value);
                      }}
                      className={`px-2 sm:px-2.5 py-1 text-[11px] font-mono-tabular font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM (MOBILE) / RIGHT (DESKTOP) ZONE: Saved Miniature Handwriting Sheet */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-5 space-y-2.5 sm:space-y-4">
          {/* Sheet Tabs & New Sheet */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pb-2 sm:pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              {sheets.map((sheet) => {
                const active = sheet.id === activeSheet.id;
                const count = sheet.entries.filter((e) => e.kind === "char").length;
                return (
                  <button
                    key={sheet.id}
                    type="button"
                    onClick={() => {
                      setActiveSheetId(sheet.id);
                      setSelectedTileId(null);
                    }}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? theme.activeTabClass
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span>{sheet.title}</span>
                    <span className="font-mono-tabular opacity-75">({count})</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleCreateSheet}
                title="Tạo bảng viết mới"
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Trang mới</span>
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
              {TILE_SCALES.map((sc) => {
                const active = tileScale === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setTileScale(sc.id)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sheet Header Metadata + Phrase Tools */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Bảng chữ đã viết
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{charCount} chữ</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleInsertSpace}
                title="Thêm khoảng cách giữa các từ"
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Space className="w-3.5 h-3.5" />
                <span>Cách</span>
              </button>
              <button
                type="button"
                onClick={handleInsertNewline}
                title="Xuống dòng mới trên bảng"
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <CornerDownLeft className="w-3.5 h-3.5" />
                <span>Xuống dòng</span>
              </button>
              <button
                type="button"
                disabled={activeSheet.entries.length === 0}
                onClick={handleBackspaceTile}
                title="Xóa ô cuối cùng"
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Delete className="w-3.5 h-3.5" />
                <span>Lùi ô</span>
              </button>
            </div>
          </div>

          {/* Miniature Handwritten Sheet Surface */}
          <div
            ref={sheetScrollRef}
            className="min-h-[104px] max-h-[152px] sm:min-h-[260px] sm:max-h-[420px] overflow-y-auto overscroll-contain rounded-xl border border-stone-200 dark:border-stone-700 bg-[#fbf7ee] dark:bg-[#14110f] p-2 sm:p-4"
          >
            {activeSheet.entries.length === 0 ? (
              <div className="h-[88px] sm:h-[220px] flex flex-row sm:flex-col items-center justify-center text-left sm:text-center gap-3 sm:gap-0 px-2 sm:px-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-xl mizige-grid border border-red-200 dark:border-red-800/70 flex items-center justify-center font-hanzi text-xl sm:text-2xl text-red-700/70 dark:text-red-400/70 sm:mb-2.5">
                  字
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-200">
                    Bảng viết chưa có chữ nào
                  </p>
                  <p className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 mt-0.5 sm:mt-1 max-w-xs leading-snug sm:leading-relaxed">
                    Viết chữ vào ô phía trên; khi xong, chữ sẽ thu nhỏ nguyên nét vào đây để bạn nhìn thấy ngay.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {activeSheet.entries.map((entry) => {
                  if (entry.kind === "newline") {
                    return (
                      <div
                        key={entry.id}
                        className="basis-full h-1.5 flex items-center group"
                      >
                        <button
                          type="button"
                          onClick={() => handleDeleteTile(entry.id)}
                          title="Xóa ngắt dòng"
                          className="ml-auto opacity-0 group-hover:opacity-100 focus:opacity-100 text-[10px] text-stone-400 hover:text-red-600 px-1.5 cursor-pointer"
                        >
                          × Xóa dòng
                        </button>
                      </div>
                    );
                  }

                  if (entry.kind === "space") {
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleDeleteTile(entry.id)}
                        title="Khoảng cách (bấm để xóa)"
                        style={{
                          width: Math.max(12, Math.round(effectiveTilePx * 0.34)),
                          height: effectiveTilePx,
                        }}
                        className="shrink-0 rounded-md border border-dashed border-stone-300/70 dark:border-stone-700/80 hover:border-red-400 flex items-center justify-center text-[10px] text-stone-400 cursor-pointer"
                      >
                        ·
                      </button>
                    );
                  }

                  return (
                    <MiniatureWrittenTile
                      key={entry.id}
                      entry={entry}
                      sizePx={effectiveTilePx}
                      gridStyle={gridStyle}
                      isDark={isDark}
                      isSelected={selectedTileId === entry.id}
                      isReplaying={replayingTileId === entry.id}
                      onSelect={() =>
                        setSelectedTileId((prev) =>
                          prev === entry.id ? null : entry.id
                        )
                      }
                    />
                  );
                })}

                {/* Quick inline "+ Lưu" phantom cell */}
                {strokes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => commitCurrentChar()}
                    style={{ width: effectiveTilePx, height: effectiveTilePx }}
                    title="Lưu chữ đang viết vào ô này"
                    className="shrink-0 rounded-lg border border-dashed border-red-400 dark:border-red-500 bg-red-50/60 dark:bg-red-950/30 text-red-700 dark:text-red-300 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer hover:bg-red-100/70 dark:hover:bg-red-950/50 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Lưu</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Selected Tile Inspector Bar */}
          {selectedEntry && selectedEntry.kind === "char" && (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Đang chọn ô chữ ({selectedEntry.strokes.length} nét
                {selectedEntry.referenceChar
                  ? ` · mẫu "${selectedEntry.referenceChar}"`
                  : ""}
                )
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleReplayTile(selectedEntry.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-red-600 text-slate-700 dark:text-slate-200 rounded-md font-semibold cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Xem nét viết</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadTileToPad(selectedEntry)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-amber-600 text-slate-700 dark:text-slate-200 rounded-md font-semibold cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Sửa lại</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteTile(selectedEntry.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-md font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Xóa ô</span>
                </button>
              </div>
            </div>
          )}

          {/* Footer Sheet Actions: Export PNG / Clear Sheet / Delete Sheet */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activeSheet.entries.length === 0}
                onClick={handleClearSheet}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa bảng này</span>
              </button>
              {sheets.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteSheet(activeSheet.id)}
                  className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa trang</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={charCount === 0}
              onClick={handleExportPng}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải ảnh bảng viết</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
