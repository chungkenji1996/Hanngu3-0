import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Lock,
  PartyPopper,
  RotateCcw,
  Volume2,
} from "lucide-react";
import type { RoadmapDeckCard, RoadmapLessonPack } from "../data/roadmapDecks";
import { speakChinese } from "../utils/chineseHelpers";
import { getVocabIconUrl } from "../data/vocabIconMap";
import ResilientImage from "./ResilientImage";
import { PolkaWashiTape, StationeryDoodleCorners } from "./TrackStationeryIcon";

interface RoadmapDeckPlayerProps {
  pack: RoadmapLessonPack;
  nextPack?: RoadmapLessonPack | null;
  masteredWordIds: Set<string>;
  bookmarkedIds: Set<string>;
  initialSeenIds: Set<string>;
  onMarkSeen: (packId: string, cardId: string) => void;
  onToggleBookmark: (cardId: string) => void;
  onToggleMasteredWord?: (wordId: string) => void;
  onOpenPack: (pack: RoadmapLessonPack) => void;
  onRequestVipUpgrade: () => void;
  onQuickQuiz?: () => void;
  onBack: () => void;
}

const NOTE_HEADER_BG: Record<string, string> = {
  yellow: "bg-[#FFF1B8] border-[#E7C46B]/80 dark:bg-[#4A3F1A] dark:border-[#7A6325]",
  blue: "bg-[#DCF0FF] border-[#72A9DD]/80 dark:bg-[#1B3247] dark:border-[#345F89]",
  peach: "bg-[#FFE5D8] border-[#EFA08F]/80 dark:bg-[#472B1B] dark:border-[#7A442C]",
  mint: "bg-[#DDF7EA] border-[#74B898]/80 dark:bg-[#173B30] dark:border-[#2C6450]",
  rose: "bg-[#EFEAFF] border-[#A594E5]/80 dark:bg-[#3A285C] dark:border-[#5D4691]",
};

const NOTE_FRAME_CLASS: Record<string, string> = {
  yellow: "stationery-paper stationery-frame-yellow",
  blue: "stationery-paper stationery-frame-blue",
  peach: "stationery-paper stationery-frame-peach",
  mint: "stationery-paper stationery-frame-mint",
  rose: "stationery-paper stationery-frame-rose",
};

const NOTE_WASHI: Record<string, "pink" | "peach" | "mint" | "yellow" | "violet" | "blue"> = {
  yellow: "pink",
  blue: "yellow",
  peach: "mint",
  mint: "peach",
  rose: "peach",
};

const DOODLE_COLORS: Record<string, { accent: string; secondary: string }> = {
  yellow: { accent: "#F59E0B", secondary: "#F472B6" },
  blue: { accent: "#38BDF8", secondary: "#FB923C" },
  peach: { accent: "#FB7185", secondary: "#F59E0B" },
  mint: { accent: "#34D399", secondary: "#60A5FA" },
  rose: { accent: "#A78BFA", secondary: "#F472B6" },
};

const EXAMPLE_BORDER_CYCLE = [
  "border-[#74B898]/80 bg-[#F9FEFB] dark:bg-[#172822] dark:border-[#2F634D]",
  "border-[#EFA08F]/80 bg-[#FFFAF7] dark:bg-[#271F1D] dark:border-[#6E443A]",
  "border-[#72A9DD]/80 bg-[#F6FBFF] dark:bg-[#182532] dark:border-[#2F5B84]",
  "border-[#E7C46B]/80 bg-[#FFFCF3] dark:bg-[#292417] dark:border-[#6B5724]",
  "border-[#A594E5]/80 bg-[#FAF8FF] dark:bg-[#211D30] dark:border-[#554488]",
];

function ToneContourSvg({ points }: { points: number[] }) {
  const path = points
    .map((pt, i) => {
      const x = 12 + (i / Math.max(1, points.length - 1)) * 96;
      const y = 52 - ((pt - 1) / 4) * 38;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 120 62" className="w-full h-14">
      <line x1="10" y1="14" x2="110" y2="14" stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
      <line x1="10" y1="33" x2="110" y2="33" stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
      <line x1="10" y1="52" x2="110" y2="52" stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
      <path d={path} fill="none" stroke="#F97316" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((pt, i) => {
        const x = 12 + (i / Math.max(1, points.length - 1)) * 96;
        const y = 52 - ((pt - 1) / 4) * 38;
        return <circle key={i} cx={x} cy={y} r="3.5" fill="#EA580C" />;
      })}
    </svg>
  );
}

function StickyNoteVisual({
  card,
  onSpeak,
}: {
  card: RoadmapDeckCard;
  onSpeak: (text: string) => void;
}) {
  const tint = card.noteTint || "yellow";
  const headerBg = NOTE_HEADER_BG[tint] || NOTE_HEADER_BG.yellow;
  const frameClass = NOTE_FRAME_CLASS[tint] || NOTE_FRAME_CLASS.yellow;
  const washiColor = NOTE_WASHI[tint] || "pink";
  const doodleColors = DOODLE_COLORS[tint] || DOODLE_COLORS.yellow;

  // Exact illustrated note card (Pinyin sounds, Tones, and Word Families)
  if (card.fullCardImage) {
    return (
      <div className="relative rounded-3xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-[#13221C] p-2.5 sm:p-3.5 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => onSpeak(card.speakText)}
          title={`Bấm để nghe phát âm ${card.title}`}
          className="w-full block rounded-2xl overflow-hidden cursor-pointer hover:opacity-95 active:scale-[0.995] transition-all bg-[#fdfbf6]"
        >
          <img
            src={card.fullCardImage}
            alt={`Thẻ ${card.title}`}
            className="w-full h-auto block object-contain rounded-2xl"
          />
        </button>

        <div className="mt-2.5 px-1.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white">
              {card.pinyin}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 truncate">
              {card.badgeLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSpeak(card.speakText)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Nghe phát âm
          </button>
        </div>
      </div>
    );
  }

  // Mind-map card for Word Families (Từ vựng mở rộng) — crayon doodle boxes matching le_1.jpg
  if (card.kind === "family") {
    return (
      <div className={`relative rounded-[28px] p-4 sm:p-5 ${frameClass} overflow-hidden`}>
        <StationeryDoodleCorners accent={doodleColors.accent} secondary={doodleColors.secondary} />
        <div className="flex flex-col items-center gap-3.5 pt-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full">
            {card.examples.slice(0, 3).map((ex, i) => (
              <button
                key={ex.hanzi}
                type="button"
                onClick={() => onSpeak(ex.hanzi)}
                className={`rounded-2xl border-2 border-dashed p-2.5 text-left hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer ${EXAMPLE_BORDER_CYCLE[i % EXAMPLE_BORDER_CYCLE.length]}`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {getVocabIconUrl(ex.hanzi) && (
                      <img
                        src={getVocabIconUrl(ex.hanzi)}
                        alt={ex.meaning}
                        loading="lazy"
                        className="w-9 h-9 rounded-xl object-contain bg-white dark:bg-slate-800 border border-emerald-200/70 dark:border-slate-700 p-0.5 shrink-0"
                      />
                    )}
                    <span className="font-hanzi text-lg font-extrabold text-[#1F2429] dark:text-white truncate">
                      {ex.hanzi}
                    </span>
                  </div>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>
                <p className="text-[11px] font-bold text-[#1D7A56] dark:text-emerald-300">
                  {ex.pinyin}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-tight mt-0.5">
                  {ex.meaning}
                </p>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onSpeak(card.speakText)}
            className={`relative px-8 py-4 rounded-xl ${headerBg} border-2 shadow-md -rotate-1 flex flex-col items-center gap-0.5 cursor-pointer hover:scale-[1.03] hover:rotate-0 active:scale-[0.97] transition-transform`}
          >
            <PolkaWashiTape
              color={washiColor}
              className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-20 h-4 rotate-1"
            />
            <span className="font-hanzi text-5xl font-black text-[#1F2429] dark:text-amber-50 leading-none pt-1">
              {card.glyph}
            </span>
            <span className="text-xs font-extrabold text-[#1D7A56] dark:text-emerald-200 mt-1">
              {card.pinyin}
            </span>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {card.meaning}
            </span>
          </button>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full">
            {card.examples.slice(3).map((ex, i) => (
              <button
                key={ex.hanzi}
                type="button"
                onClick={() => onSpeak(ex.hanzi)}
                className={`rounded-2xl border-2 border-dashed p-2.5 text-left hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer ${EXAMPLE_BORDER_CYCLE[(i + 3) % EXAMPLE_BORDER_CYCLE.length]}`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {getVocabIconUrl(ex.hanzi) && (
                      <img
                        src={getVocabIconUrl(ex.hanzi)}
                        alt={ex.meaning}
                        loading="lazy"
                        className="w-9 h-9 rounded-xl object-contain bg-white dark:bg-slate-800 border border-emerald-200/70 dark:border-slate-700 p-0.5 shrink-0"
                      />
                    )}
                    <span className="font-hanzi text-lg font-extrabold text-[#1F2429] dark:text-white truncate">
                      {ex.hanzi}
                    </span>
                  </div>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>
                <p className="text-[11px] font-bold text-[#1D7A56] dark:text-emerald-300">
                  {ex.pinyin}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-tight mt-0.5">
                  {ex.meaning}
                </p>
              </button>
            ))}
          </div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Nhấn vào từng từ xung quanh để nghe phát âm
          </p>
        </div>
      </div>
    );
  }

  // Side-by-side comparison card for Confusing Pairs — warm crayon stationery style
  if (card.kind === "pair" && card.compareGlyph) {
    return (
      <div className={`relative rounded-[28px] p-4 sm:p-5 ${frameClass} overflow-hidden`}>
        <StationeryDoodleCorners accent="#FBBF24" secondary="#EC4899" />
        <div className="flex flex-col gap-3.5 pt-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
            <div className={`relative rounded-xl ${headerBg} border-2 p-3.5 text-center shadow-sm -rotate-1`}>
              <PolkaWashiTape color="peach" className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-14 h-3.5 rotate-2" />
              <span className="font-hanzi text-4xl font-black text-[#1F2429] dark:text-white block leading-none pt-1">
                {card.glyph}
              </span>
              <span className="text-xs font-extrabold text-[#6D28D9] dark:text-violet-200 mt-1.5 block">
                {card.pinyin}
              </span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                {card.meaning}
              </span>
            </div>
            <span className="w-8 h-8 rounded-full bg-[#EC6B5E] text-white text-xs font-black flex items-center justify-center shadow-sm border-2 border-[#FFFDF8] dark:border-[#14231D]">
              ≠
            </span>
            <div className="relative rounded-xl bg-[#E0F2FE] dark:bg-[#1D3045] border-2 border-[#72A9DD]/80 dark:border-sky-500/40 p-3.5 text-center shadow-sm rotate-1">
              <PolkaWashiTape color="mint" className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-14 h-3.5 -rotate-2" />
              <span className="font-hanzi text-4xl font-black text-[#1F2429] dark:text-white block leading-none pt-1">
                {card.compareGlyph}
              </span>
              <span className="text-xs font-extrabold text-[#1D4ED8] dark:text-sky-200 mt-1.5 block">
                {card.comparePinyin}
              </span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                {card.compareMeaning}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl border-2 border-dashed border-[#74B898]/80 dark:border-[#2F634D] bg-[#F7FDF9] dark:bg-[#162720] p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F766E] dark:text-teal-300 mb-1">
                {card.leftBoxTitle}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {card.leftBoxText}
              </p>
            </div>
            <div className="rounded-2xl border-2 border-dashed border-[#E7C46B]/85 dark:border-[#6B5620] bg-[#FFFDF2] dark:bg-[#282315] p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#B45309] dark:text-amber-300 mb-1">
                {card.rightBoxTitle}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {card.rightBoxText}
              </p>
            </div>
          </div>

          {card.cautionText && (
            <div className="rounded-xl border border-dashed border-[#EFA08F] dark:border-amber-700/60 bg-[#FFF6F2] dark:bg-amber-900/30 px-3 py-2 text-[11.5px] font-semibold text-[#8A2E1D] dark:text-amber-200">
              Lưu ý dễ nhầm: {card.cautionText}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Standard pastel sticky-note card (Hành trình HSK / 214 Bộ thủ / Thành ngữ) — crayon stationery style
  return (
    <div className={`relative rounded-[28px] p-4 sm:p-5 ${frameClass} overflow-hidden`}>
      <StationeryDoodleCorners accent={doodleColors.accent} secondary={doodleColors.secondary} />

      {/* Top row: Tilted sticky note glyph with polka-dot washi tape + Pinyin/Meaning */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-3">
        <button
          type="button"
          onClick={() => onSpeak(card.speakText)}
          className={`relative shrink-0 mx-auto sm:mx-0 min-w-[122px] px-4 py-5 rounded-xl ${headerBg} border-2 shadow-md -rotate-2 flex flex-col items-center justify-center cursor-pointer hover:scale-[1.04] hover:rotate-0 active:scale-[0.97] transition-transform`}
        >
          <PolkaWashiTape
            color={washiColor}
            className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-20 h-4 rotate-2"
          />
          <span
            className={`font-hanzi font-black text-[#1F2429] dark:text-white leading-none pt-1 ${
              card.glyph.length >= 4
                ? "text-2xl sm:text-3xl"
                : card.glyph.length >= 2
                  ? "text-4xl sm:text-5xl"
                  : "text-5xl sm:text-6xl"
            }`}
          >
            {card.glyph}
          </span>
        </button>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap text-sm">
            <span className="text-xl sm:text-2xl font-extrabold text-[#1F2429] dark:text-white">
              {card.pinyin}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="text-xs font-bold text-[#0F766E] dark:text-teal-300">
              {card.badgeLabel}
            </span>
          </div>
          <p className="text-base sm:text-lg font-extrabold text-[#2F7D61] dark:text-emerald-300">
            {card.meaning}
          </p>
          {card.pitchPoints && card.pitchPoints.length > 0 && (
            <div className="max-w-[180px] mx-auto sm:mx-0 pt-1">
              <ToneContourSvg points={card.pitchPoints} />
            </div>
          )}
        </div>

        {(card.image || getVocabIconUrl(card.glyph) || card.emoji) && (
          <div className="shrink-0 mx-auto sm:mx-0">
            {card.image || getVocabIconUrl(card.glyph) ? (
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-2 border-[#EAE2D3] dark:border-slate-700 shadow-sm bg-white p-1 rotate-1">
                <ResilientImage
                  src={card.image || getVocabIconUrl(card.glyph)!}
                  alt={card.meaning}
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-[#FFFDF8] dark:bg-slate-800/80 border-2 border-dashed border-[#D6D3C9] dark:border-slate-600 flex items-center justify-center text-4xl shadow-xs rotate-2">
                {card.emoji}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom 2 dashed crayon boxes: Cách đọc/Cấu tạo & Ghi nhớ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
        <div className="rounded-2xl border-2 border-dashed border-[#74B898]/80 dark:border-[#2F634D] bg-[#F7FDF9] dark:bg-[#162720] p-3">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F766E] dark:text-teal-300 mb-1">
            {card.leftBoxTitle}
          </p>
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
            {card.leftBoxText}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-dashed border-[#E7C46B]/85 dark:border-[#6B5620] bg-[#FFFDF2] dark:bg-[#282315] p-3">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#B45309] dark:text-amber-300 mb-1">
            {card.rightBoxTitle}
          </p>
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
            {card.rightBoxText}
          </p>
        </div>
      </div>

      {card.cautionText && (
        <div className="mt-3 rounded-xl border border-dashed border-[#EFA08F] dark:border-amber-700/60 bg-[#FFF6F2] dark:bg-amber-900/30 px-3 py-2 text-[11.5px] font-semibold text-[#8A2E1D] dark:text-amber-200">
          Dễ nhầm: {card.cautionText}
        </div>
      )}
    </div>
  );
}

export default function RoadmapDeckPlayer({
  pack,
  nextPack,
  masteredWordIds,
  bookmarkedIds,
  initialSeenIds,
  onMarkSeen,
  onToggleBookmark,
  onToggleMasteredWord,
  onOpenPack,
  onRequestVipUpgrade,
  onQuickQuiz,
  onBack,
}: RoadmapDeckPlayerProps) {
  const [index, setIndex] = useState(0);
  const [viewMode, setViewMode] = useState<"card" | "list">("card");
  const [revealed, setRevealed] = useState(false);
  const [speedMode, setSpeedMode] = useState<"slow" | "normal">("normal");
  const [completed, setCompleted] = useState(false);
  const [heardCount, setHeardCount] = useState(0);

  const cards = pack.cards;
  const current = cards[index] || cards[0];
  const isWordDeck = current?.kind === "word";
  const isSoundDeck = current?.kind === "sound";

  useEffect(() => {
    setIndex(0);
    setViewMode("card");
    setRevealed(false);
    setCompleted(false);
    setHeardCount(0);
  }, [pack.id]);

  useEffect(() => {
    if (current) {
      onMarkSeen(pack.id, current.id);
    }
    setRevealed(false);
    // Auto-pronounce card cleanly when changing slides
    if (current && !completed) {
      const rate = speedMode === "slow" ? 0.68 : 0.94;
      const t = window.setTimeout(() => {
        speakChinese(current.speakText, rate);
        setHeardCount((c) => c + 1);
      }, 120);
      return () => window.clearTimeout(t);
    }
  }, [index, pack.id, completed]); // eslint-disable-line react-hooks/exhaustive-deps

  const progressPct = useMemo(() => {
    if (cards.length === 0) return 0;
    return Math.round(((index + 1) / cards.length) * 100);
  }, [index, cards.length]);

  const handleSpeak = (text: string) => {
    const rate = speedMode === "slow" ? 0.68 : 0.94;
    speakChinese(text, rate);
    setHeardCount((c) => c + 1);
  };

  const handlePrev = () => {
    if (index > 0) setIndex((i) => i - 1);
  };

  const handleNext = () => {
    if (index + 1 < cards.length) {
      setIndex((i) => i + 1);
    } else {
      setCompleted(true);
    }
  };

  if (completed) {
    const reviewCount = cards.filter((c) => bookmarkedIds.has(c.id)).length;
    return (
      <div className="max-w-lg mx-auto py-4">
        <div className="relative overflow-hidden bye-card rounded-3xl p-6 sm:p-8 text-center space-y-5">
          {/* Pure CSS confetti dots */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {[
              "left-[12%] top-[14%] bg-orange-400",
              "left-[24%] top-[8%] bg-emerald-400",
              "left-[38%] top-[18%] bg-amber-400",
              "left-[62%] top-[12%] bg-sky-400",
              "left-[75%] top-[20%] bg-rose-400",
              "left-[86%] top-[10%] bg-teal-400",
              "left-[18%] top-[34%] bg-amber-300",
              "left-[82%] top-[36%] bg-orange-300",
            ].map((cls, i) => (
              <span
                key={i}
                className={`absolute w-2.5 h-2.5 rounded-sm rotate-12 opacity-80 animate-bounce ${cls}`}
                style={{ animationDelay: `${i * 0.1}s`, animationDuration: `${1.4 + (i % 3) * 0.3}s` }}
              />
            ))}
          </div>

          <div className="relative flex flex-col items-center gap-2">
            <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-200 dark:border-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-500" />
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              <PartyPopper className="w-4 h-4" />
              <span>Chúc mừng</span>
            </div>
            <h2 className="text-2xl font-black text-[#1F2429] dark:text-white">
              Hoàn thành bài học!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Bạn vừa hoàn tất <strong>{pack.title}</strong> ({cards.length} thẻ học).
            </p>
          </div>

          <div className="relative grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 p-3">
              <span className="text-xl font-black font-mono-tabular text-emerald-700 dark:text-emerald-300 block">
                {cards.length}
              </span>
              <span className="text-[11px] font-semibold text-emerald-800/80 dark:text-emerald-200/80">
                Thẻ đã học
              </span>
            </div>
            <div className="rounded-2xl bg-[#F0F9FF] dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/60 p-3">
              <span className="text-xl font-black font-mono-tabular text-sky-700 dark:text-sky-300 block">
                {Math.max(heardCount, cards.length)}
              </span>
              <span className="text-[11px] font-semibold text-sky-800/80 dark:text-sky-200/80">
                Lượt đã nghe
              </span>
            </div>
            <div className="rounded-2xl bg-[#FFF7ED] dark:bg-orange-950/40 border border-orange-200/70 dark:border-orange-800/60 p-3">
              <span className="text-xl font-black font-mono-tabular text-orange-700 dark:text-orange-300 block">
                {reviewCount}
              </span>
              <span className="text-[11px] font-semibold text-orange-800/80 dark:text-orange-200/80">
                Cần xem lại
              </span>
            </div>
          </div>

          <div className="relative flex flex-col gap-2.5 pt-1">
            {onQuickQuiz && (
              <button
                type="button"
                onClick={onQuickQuiz}
                className="w-full min-h-[46px] rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Kiểm tra nhanh {pack.title}</span>
              </button>
            )}
            {nextPack && (
              <button
                type="button"
                onClick={() => {
                  if (nextPack.isFreePack) {
                    onOpenPack(nextPack);
                  } else {
                    onRequestVipUpgrade();
                  }
                }}
                className={`w-full min-h-[46px] rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  nextPack.isFreePack
                    ? "bg-[#F97316] hover:bg-[#EA580C] text-white"
                    : "bg-[#1F2429] hover:bg-[#333A42] text-amber-300"
                }`}
              >
                {!nextPack.isFreePack && <Lock className="w-4 h-4" />}
                <span>
                  {nextPack.isFreePack
                    ? `Học bài tiếp theo: ${nextPack.title}`
                    : `Mở VIP để học ${nextPack.title}`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setIndex(0);
                  setCompleted(false);
                }}
                className="flex-1 min-h-[42px] rounded-2xl border border-[#ECEFF3] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Học lại</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="flex-1 min-h-[42px] rounded-2xl border border-[#ECEFF3] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Về danh sách</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isBookmarked = bookmarkedIds.has(current.id);
  const isMastered = Boolean(current.wordId && masteredWordIds.has(current.wordId));

  return (
    <div className="max-w-2xl mx-auto space-y-3.5 sm:space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bye-card text-xs font-bold text-[#1F2429] dark:text-slate-100 hover:border-orange-300 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="truncate max-w-[140px] sm:max-w-none">{pack.title}</span>
        </button>

        <div className="flex items-center gap-2">
          {isWordDeck ? (
            <div className="inline-flex rounded-full bg-white dark:bg-[#182028] border border-[#ECEFF3] dark:border-[#29333E] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setSpeedMode("slow")}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                  speedMode === "slow"
                    ? "bg-[#F97316] text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                Chậm
              </button>
              <button
                type="button"
                onClick={() => setSpeedMode("normal")}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                  speedMode === "normal"
                    ? "bg-[#0D9488] text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                Nhanh
              </button>
            </div>
          ) : (
            <div className="inline-flex rounded-full bg-white dark:bg-[#182028] border border-[#ECEFF3] dark:border-[#29333E] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setViewMode("card")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                  viewMode === "card"
                    ? "bg-[#2563EB] text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span className="hidden sm:inline">Flashcard</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                  viewMode === "list"
                    ? "bg-[#2563EB] text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <List className="w-3 h-3" />
                <span className="hidden sm:inline">Danh sách</span>
              </button>
            </div>
          )}

          <span className="text-xs font-extrabold font-mono-tabular text-slate-600 dark:text-slate-300">
            {index + 1}/{cards.length}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="flex items-center gap-2.5">
        <div className="flex-1 h-2 rounded-full bg-[#E8ECF2] dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isWordDeck ? "bg-[#F97316]" : "bg-[#2563EB]"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <span className="text-[11px] font-bold font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
          {progressPct}%
        </span>
      </div>

      {viewMode === "list" ? (
        <div className="bye-card rounded-3xl divide-y divide-[#F0F2F5] dark:divide-[#26303B] overflow-hidden">
          {cards.map((c, idx) => {
            const seen = initialSeenIds.has(c.id);
            return (
              <div
                key={c.id}
                onClick={() => {
                  setIndex(idx);
                  setViewMode("card");
                }}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-orange-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[#FFF6E5] dark:bg-amber-950/45 border border-amber-200/70 dark:border-amber-800/60 font-hanzi font-extrabold text-base text-[#1F2429] dark:text-amber-200 flex items-center justify-center shrink-0">
                    {c.glyph}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#1F2429] dark:text-white">
                        {c.pinyin}
                      </span>
                      {seen && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {c.meaning}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSpeak(c.speakText);
                  }}
                  aria-label={`Nghe ${c.glyph}`}
                  className="w-8 h-8 rounded-full bg-orange-50 dark:bg-orange-950/45 text-[#EA580C] dark:text-orange-300 flex items-center justify-center shrink-0 cursor-pointer hover:bg-orange-100"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      ) : isWordDeck ? (
        /* HSK 1-9 word flashcard matching video 100% */
        <div
          onClick={() => setRevealed((v) => !v)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setRevealed((v) => !v);
            }
          }}
          className="bye-card rounded-3xl p-6 sm:p-8 min-h-[340px] flex flex-col items-center justify-center text-center gap-3 cursor-pointer select-none hover:border-orange-300 transition-all"
        >
          {current.image && (
            <div className="w-32 h-32 rounded-3xl overflow-hidden border border-[#d9ebe1] dark:border-[#233e33] bg-white dark:bg-slate-800 p-2 shadow-xs mb-1">
              <ResilientImage
                src={current.image}
                alt={current.meaning}
                className="w-full h-full object-contain rounded-2xl"
              />
            </div>
          )}

          <div className="flex items-center gap-3">
            <span className="font-hanzi text-5xl sm:text-6xl font-black text-[#1F2429] dark:text-white tracking-tight">
              {current.glyph}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSpeak(current.speakText);
              }}
              aria-label={`Nghe ${current.glyph}`}
              className="w-10 h-10 rounded-full bg-slate-100 hover:bg-orange-100 dark:bg-slate-800 dark:hover:bg-orange-950/50 text-slate-600 hover:text-orange-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Volume2 className="w-5 h-5" />
            </button>
          </div>

          <span className="px-4 py-1.5 rounded-xl bg-[#E6F8F3] dark:bg-teal-950/55 border border-[#BCE9DC] dark:border-teal-800/60 text-[#0F766E] dark:text-teal-300 text-base font-extrabold">
            {current.pinyin}
          </span>

          {revealed ? (
            <div className="w-full max-w-md pt-3 border-t border-dashed border-[#E2E8F0] dark:border-slate-700 space-y-2">
              <p className="text-xl font-extrabold text-[#EA580C] dark:text-orange-400">
                {current.meaning}
              </p>
              {current.partOfSpeech && (
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {current.partOfSpeech}
                </p>
              )}
              {current.examples[0] && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSpeak(current.examples[0].hanzi);
                  }}
                  className="w-full rounded-2xl bg-[#F7F8FA] dark:bg-slate-800/60 border border-[#ECEFF3] dark:border-slate-700 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer hover:border-orange-300"
                >
                  <div className="min-w-0">
                    <p className="font-hanzi text-sm font-bold text-[#1F2429] dark:text-white">
                      {current.examples[0].hanzi}
                    </p>
                    <p className="text-[11px] text-orange-600 dark:text-orange-400">
                      {current.examples[0].pinyin}
                    </p>
                    <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
                      {current.examples[0].meaning}
                    </p>
                  </div>
                  <Volume2 className="w-4 h-4 text-orange-500 shrink-0" />
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs font-medium text-slate-400 dark:text-slate-500 mt-2">
              Chạm vào thẻ để xem nghĩa
            </p>
          )}
        </div>
      ) : (
        <StickyNoteVisual card={current} onSpeak={handleSpeak} />
      )}

      {/* Navigation bar */}
      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={handlePrev}
          disabled={index === 0}
          aria-label="Thẻ trước"
          className="min-h-[46px] px-4 rounded-2xl bye-card text-sm font-bold text-[#1F2429] dark:text-slate-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer hover:border-orange-300"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Lùi</span>
        </button>

        {isWordDeck && current.wordId && onToggleMasteredWord ? (
          <button
            type="button"
            onClick={() => onToggleMasteredWord(current.wordId!)}
            className={`flex-1 max-w-[220px] min-h-[46px] rounded-2xl border font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              isMastered
                ? "bg-[#ECFDF5] border-emerald-300 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-300"
                : "bye-card text-[#1F2429] dark:text-slate-100 hover:border-emerald-300"
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{isMastered ? "Đã thuộc từ" : "Thuộc từ"}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onToggleBookmark(current.id)}
            className={`flex-1 max-w-[200px] min-h-[46px] rounded-2xl border font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              isBookmarked
                ? "bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/45 dark:border-amber-700 dark:text-amber-300"
                : "bye-card text-slate-600 dark:text-slate-300 hover:border-amber-300"
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
            <span>{isBookmarked ? "Đã lưu" : "Lưu lại"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleNext}
          className={`min-h-[46px] px-5 rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            index + 1 >= cards.length
              ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
              : "bg-[#F97316] hover:bg-[#EA580C] text-white"
          }`}
        >
          <span>{index + 1 >= cards.length ? "Xong" : "Tiếp"}</span>
          {index + 1 < cards.length && <ChevronRight className="w-4 h-4" />}
        </button>
      </div>

      {/* Sound deck extras: Examples + Quick Selector Grid (matches video 100%) */}
      {viewMode === "card" && !isWordDeck && isSoundDeck && (
        <>
          <div className="bye-card rounded-3xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
                  {pack.title}
                </p>
                <p className="text-2xl font-black text-[#1F2429] dark:text-white">
                  {current.title}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSpeak(current.speakText)}
                  aria-label={`Nghe ${current.title}`}
                  className="w-10 h-10 rounded-full bg-[#FFF2E6] dark:bg-orange-950/50 text-[#F97316] flex items-center justify-center cursor-pointer hover:bg-orange-100"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleBookmark(current.id)}
                  aria-label="Lưu thẻ"
                  className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer ${
                    isBookmarked
                      ? "bg-amber-50 border-amber-300 text-amber-600"
                      : "border-[#ECEFF3] dark:border-slate-700 text-slate-400"
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
                </button>
              </div>
            </div>

            {current.examples.length > 0 && (
              <div className="pt-2 border-t border-[#F0F2F5] dark:border-[#26303B] space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Ví dụ
                </p>
                {current.examples.map((ex) => (
                  <button
                    key={ex.hanzi}
                    type="button"
                    onClick={() => handleSpeak(ex.hanzi)}
                    className="w-full py-2 px-2.5 rounded-xl hover:bg-[#FFF6EE] dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="font-hanzi text-lg font-extrabold text-[#1F2429] dark:text-white shrink-0">
                        {ex.hanzi}
                      </span>
                      <span className="text-xs font-bold text-[#EA580C] dark:text-orange-400 shrink-0">
                        {ex.pinyin}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        · {ex.meaning}
                      </span>
                    </div>
                    <Volume2 className="w-4 h-4 text-orange-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bye-card rounded-3xl p-4 space-y-2.5">
            <p className="text-xs font-extrabold text-[#1F2429] dark:text-white">
              {pack.title} · {cards.length} âm
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {cards.map((c, idx) => {
                const active = idx === index;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setIndex(idx)}
                    className={`rounded-2xl py-3 px-2 border text-center transition-all cursor-pointer ${
                      active
                        ? "bg-[#F97316] border-[#EA580C] text-white shadow-sm"
                        : "bg-[#F7F8FA] dark:bg-[#1E2730] border-[#ECEFF3] dark:border-[#2B3642] text-[#1F2429] dark:text-slate-100 hover:border-orange-300"
                    }`}
                  >
                    <span className="font-extrabold text-lg block leading-none">
                      {c.glyph}
                    </span>
                    <span
                      className={`text-[10px] mt-1 block truncate ${
                        active ? "text-orange-100" : "text-slate-400"
                      }`}
                    >
                      {c.badgeLabel.split(" · ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
