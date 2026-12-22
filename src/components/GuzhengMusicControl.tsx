import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { AchievementMilestoneTheme } from "../utils/achievementThemes";
import {
  formatTrackDuration,
  GUZHENG_TRACKS,
  guzhengPlayer,
  useGuzhengPlayer,
  type MusicCategory,
} from "../utils/guzhengMusic";

interface GuzhengMusicControlProps {
  activeTheme: AchievementMilestoneTheme;
}

const CATEGORY_LABELS: Record<MusicCategory, string> = {
  vocal: "Nhạc Hát MP3",
};

const COMPACT_LED_SPECS = [
  { colorClass: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]", delayMs: 0, durMs: 560 },
  { colorClass: "bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]", delayMs: 140, durMs: 680 },
  { colorClass: "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]", delayMs: 70, durMs: 510 },
  { colorClass: "bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.9)]", delayMs: 210, durMs: 630 },
  { colorClass: "bg-violet-400 shadow-[0_0_6px_rgba(167,139,250,0.9)]", delayMs: 110, durMs: 590 },
];

const STAGE_LED_COLORS = [
  "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]",
  "bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.85)]",
  "bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]",
  "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]",
  "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]",
  "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.85)]",
  "bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.85)]",
  "bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.85)]",
];

function LedEqualizer({
  playing,
  variant = "compact",
}: {
  playing: boolean;
  variant?: "compact" | "stage";
}) {
  if (variant === "compact") {
    return (
      <span
        aria-hidden="true"
        className="inline-flex items-end gap-[2px] h-3.5 px-0.5 shrink-0"
      >
        {COMPACT_LED_SPECS.map((bar, idx) => (
          <span
            key={idx}
            className={`w-[2.5px] rounded-full transition-opacity ${
              playing
                ? `h-3.5 music-led-bar ${bar.colorClass}`
                : "h-1.5 bg-current opacity-35"
            }`}
            style={
              playing
                ? {
                    animationDelay: `${bar.delayMs}ms`,
                    animationDuration: `${bar.durMs}ms`,
                  }
                : undefined
            }
          />
        ))}
      </span>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/90 dark:bg-black/65 border border-slate-800/80 px-2.5 py-1.5"
    >
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={`w-2 h-2 rounded-full transition-colors ${
            playing
              ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)] music-led-beacon"
              : "bg-slate-600"
          }`}
        />
        <span className="text-[9.5px] font-mono-tabular font-bold tracking-wider uppercase text-slate-300">
          {playing ? "LED LIVE" : "LED OFF"}
        </span>
      </div>

      <div className="flex-1 flex items-end justify-end gap-[3px] h-4 overflow-hidden">
        {Array.from({ length: 16 }).map((_, idx) => {
          const colorCls = STAGE_LED_COLORS[idx % STAGE_LED_COLORS.length];
          const delayMs = ((idx * 95) % 480);
          const durMs = 460 + ((idx * 67) % 340);
          return (
            <span
              key={idx}
              className={`w-[3px] rounded-full transition-all ${
                playing
                  ? `h-4 music-led-bar ${colorCls}`
                  : "h-1.5 bg-slate-700 opacity-50"
              }`}
              style={
                playing
                  ? {
                      animationDelay: `${delayMs}ms`,
                      animationDuration: `${durMs}ms`,
                    }
                  : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}

export default function GuzhengMusicControl({
  activeTheme,
}: GuzhengMusicControlProps) {
  const player = useGuzhengPlayer();
  const [panelOpen, setPanelOpen] = useState(false);
  const [trackQuery, setTrackQuery] = useState("");
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 639px)").matches
      : false
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Music must stay off until the user explicitly enables it.

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!panelOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inSheet = sheetRef.current?.contains(target);
      if (!inTrigger && !inSheet) {
        setPanelOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPanelOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen || !isMobile) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [panelOpen, isMobile]);

  const filteredTracks = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    return GUZHENG_TRACKS.map((track, idx) => ({ track, idx })).filter(
      ({ track }) => {
        if (!q) return true;
        return (
          track.titleVi.toLowerCase().includes(q) ||
          track.titleHanzi.includes(trackQuery.trim()) ||
          track.mood.toLowerCase().includes(q) ||
          String(track.number) === q
        );
      }
    );
  }, [trackQuery]);

  if (!player.supported) {
    return null;
  }

  const volumePct = Math.round(player.volume * 100);

  const panelBody = (
    <>
      {/* Mobile Sheet Drag Handle */}
      <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-0.5 sm:hidden shrink-0" />

      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-8 h-8 rounded-2xl flex items-center justify-center shrink-0 ${activeTheme.badgeClass} border`}
          >
            <ListMusic className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
              Nhạc Nền · MP3 Hoa Ngữ
            </p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
              {GUZHENG_TRACKS.length} ca khúc MP3 gốc chọn lọc
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => guzhengPlayer.toggle()}
            className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
              player.isPlaying
                ? activeTheme.activeSolidClass
                : `bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 ${activeTheme.hoverBorderClass}`
            }`}
          >
            {player.isPlaying ? "Đang bật" : "Đang tắt"}
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Đóng trình phát nhạc"
            className="sm:hidden w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Current Track Transport Box */}
      <div className={`rounded-2xl p-3 space-y-2.5 shrink-0 ${activeTheme.cardHighlightClass}`}>
        <LedEqualizer playing={player.isPlaying} variant="stage" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded-full border ${activeTheme.badgeClass}`}
              >
                Bài {player.currentTrack.number}/{GUZHENG_TRACKS.length}
              </span>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {CATEGORY_LABELS[player.currentTrack.category]}
              </span>
              <span className="text-xs font-hanzi font-bold text-slate-700 dark:text-slate-200">
                {player.currentTrack.titleHanzi}
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5 truncate">
              {player.currentTrack.titleVi}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
              {player.currentTrack.mood}
            </p>
          </div>
          <span className="text-[10.5px] font-mono-tabular font-semibold text-slate-500 dark:text-slate-400 shrink-0">
            MP3 Gốc
          </span>
        </div>

        {/* Live Track Duration Progress Bar (Seekable for MP3 tracks) */}
        <div className="space-y-1">
          <input
            type="range"
            min={0}
            max={Math.max(1, player.durationSec)}
            step={1}
            value={Math.min(player.elapsedSec, player.durationSec)}
            aria-label="Tua thời gian bài nhạc MP3"
            onChange={(e) => guzhengPlayer.seekTo(Number(e.target.value))}
            className="w-full h-1.5 accent-emerald-600 cursor-pointer block"
          />
          <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400">
            <span>{formatTrackDuration(player.elapsedSec)}</span>
            <span>{formatTrackDuration(player.durationSec)}</span>
          </div>
          {player.audioError && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded-lg px-2.5 py-1.5">
              {player.audioError}
            </p>
          )}
        </div>

        {/* Prev / Play-Pause / Next + Auto-Advance */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => guzhengPlayer.prevTrack()}
              aria-label="Bài trước"
              title="Chuyển bài trước"
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer transition-colors"
            >
              <SkipBack className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => guzhengPlayer.toggle()}
              aria-label={player.isPlaying ? "Tạm dừng nhạc" : "Phát nhạc"}
              className={`h-10 sm:h-8 px-4 sm:px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-95 border whitespace-nowrap ${activeTheme.activeSolidClass}`}
            >
              {player.isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Tắt nhạc</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Phát nhạc</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => guzhengPlayer.nextTrack()}
              aria-label="Bài tiếp theo"
              title="Chuyển bài tiếp theo"
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer transition-colors"
            >
              <SkipForward className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              guzhengPlayer.setAutoAdvance(!player.autoAdvance)
            }
            title={
              player.autoAdvance
                ? `Đang bật tự động chuyển qua ${GUZHENG_TRACKS.length} bài`
                : "Đang lặp lại 1 bài hiện tại"
            }
            className={`min-h-[38px] sm:min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              player.autoAdvance
                ? activeTheme.activeTabClass
                : "bg-white/85 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
            }`}
          >
            <Repeat className="w-3 h-3" />
            <span>{player.autoAdvance ? "Tự chuyển" : "Lặp bài"}</span>
          </button>
        </div>
      </div>

      {/* Gentle Volume Slider */}
      <div className="flex items-center gap-2.5 px-1 shrink-0">
        <button
          type="button"
          onClick={() =>
            guzhengPlayer.setVolume(player.volume > 0 ? 0 : 0.35)
          }
          aria-label={
            player.volume > 0 ? "Tắt tiếng nhạc nền" : "Bật lại âm lượng"
          }
          className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer shrink-0"
        >
          {player.volume === 0 ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={volumePct}
          aria-label="Âm lượng nhạc nền MP3"
          onChange={(e) =>
            guzhengPlayer.setVolume(Number(e.target.value) / 100)
          }
          className="flex-1 accent-emerald-600 cursor-pointer h-2 sm:h-1.5"
        />
        <span className="w-9 text-right text-[11px] font-mono-tabular font-semibold text-slate-600 dark:text-slate-300 shrink-0">
          {volumePct}%
        </span>
      </div>

      {/* Quick Search */}
      <div className="shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={trackQuery}
            onChange={(e) => setTrackQuery(e.target.value)}
            placeholder={`Tìm trong ${GUZHENG_TRACKS.length} bài MP3 (vd: Giày Cao Gót Đỏ, Từng Chữ)...`}
            className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
          />
          {trackQuery && (
            <button
              type="button"
              onClick={() => setTrackQuery("")}
              aria-label="Xóa từ khóa tìm bài nhạc"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable List of MP3 Tracks */}
      <div className="space-y-1.5 flex-1 min-h-0 sm:flex-none sm:max-h-56 overflow-y-auto pr-0.5">
        {filteredTracks.length === 0 ? (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-4">
            Không tìm thấy bản nhạc phù hợp.
          </p>
        ) : (
          filteredTracks.map(({ track, idx }) => {
            const isCurrent = idx === player.trackIndex;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => guzhengPlayer.selectTrack(idx, true)}
                className={`w-full min-h-[48px] text-left px-3 py-2 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  isCurrent
                    ? activeTheme.activeBorderClass
                    : `bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 ${activeTheme.hoverBorderClass}`
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 sm:w-6 sm:h-6 rounded-lg font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      isCurrent
                        ? activeTheme.activeSolidClass
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {isCurrent && player.isPlaying ? (
                      <LedEqualizer playing variant="compact" />
                    ) : (
                      track.number
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {track.titleVi}
                      </p>
                      <span className="text-[10.5px] font-hanzi text-slate-500 dark:text-slate-400 shrink-0">
                        {track.titleHanzi}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {track.mood}
                    </p>
                  </div>
                </div>

                <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                  {formatTrackDuration(track.durationSec)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div className="relative shrink-0" ref={containerRef} data-music-control="true">
      {/* Compact Split Pill in Header: Direct Prev / Play-Pause / Next + Flashing LED Equalizer + Open Selector */}
      <div
        className={`inline-flex items-center rounded-full border transition-all min-h-[36px] ${
          player.isPlaying
            ? `${activeTheme.activeTabClass} music-led-pill-glow`
            : `bg-white/90 dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 ${activeTheme.hoverBorderClass}`
        }`}
      >
        <button
          type="button"
          onClick={() => guzhengPlayer.prevTrack()}
          aria-label="Bài nhạc trước"
          title="Chuyển bài trước"
          className="inline-flex items-center justify-center pl-2 pr-1 py-1.5 rounded-l-full cursor-pointer hover:opacity-80 active:scale-95 transition-all"
        >
          <SkipBack className="w-3 h-3 fill-current" />
        </button>

        <button
          type="button"
          onClick={() => guzhengPlayer.toggle()}
          aria-label={
            player.isPlaying
              ? "Tắt nhạc nền MP3"
              : "Bật nhạc nền MP3"
          }
          title={
            player.isPlaying
              ? `Đang phát: ${player.currentTrack.titleVi} — Bấm để tắt`
              : `Bật nhạc nền (${player.currentTrack.titleVi})`
          }
          className="inline-flex items-center justify-center px-1 sm:px-1.5 py-1.5 cursor-pointer hover:opacity-80 active:scale-95 transition-all"
        >
          {player.isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={() => guzhengPlayer.nextTrack()}
          aria-label="Bài nhạc tiếp theo"
          title="Chuyển bài tiếp theo"
          className="inline-flex items-center justify-center px-1 sm:px-1.5 py-1.5 cursor-pointer hover:opacity-80 active:scale-95 transition-all"
        >
          <SkipForward className="w-3 h-3 fill-current" />
        </button>

        <span
          aria-hidden="true"
          className="w-px h-4 bg-current/20 mx-0.5 shrink-0"
        />

        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          aria-haspopup="dialog"
          aria-label="Mở danh sách bài nhạc nền MP3"
          title={`Mở danh sách ${GUZHENG_TRACKS.length} ca khúc MP3`}
          className="inline-flex items-center gap-1 sm:gap-1.5 pr-2 sm:pr-2.5 pl-1 py-1.5 text-xs font-semibold rounded-r-full cursor-pointer whitespace-nowrap"
        >
          {player.isPlaying ? (
            <LedEqualizer playing variant="compact" />
          ) : (
            <Music className="w-3.5 h-3.5 shrink-0 opacity-85" />
          )}
          <span className="hidden xl:inline max-w-[120px] truncate">
            {player.isPlaying ? player.currentTrack.titleVi : "Nhạc Nền"}
          </span>
          <span className="text-[10px] font-mono-tabular opacity-85">
            {player.currentTrack.number}/{GUZHENG_TRACKS.length}
          </span>
          <ChevronDown
            className={`w-3 h-3 opacity-70 transition-transform ${
              panelOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {/* Responsive Player: Portaled Full-viewport Bottom Sheet on Mobile (< 640px), Right-aligned Popover on Desktop (>= 640px) */}
      {panelOpen &&
        isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={sheetRef}
            data-music-control="true"
            className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setPanelOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Trình phát nhạc nền MP3 Hoa Ngữ"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[88dvh] flex flex-col rounded-t-3xl border-t border-x border-slate-200/90 dark:border-slate-700 shadow-2xl px-4 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3 bg-white dark:bg-slate-900"
            >
              {panelBody}
            </div>
          </div>,
          document.body
        )}

      {panelOpen && !isMobile && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Trình phát nhạc nền MP3 Hoa Ngữ"
          className="w-[24.5rem] absolute right-0 mt-2 rounded-3xl border border-slate-200/90 dark:border-slate-700 shadow-2xl p-4 space-y-3 bg-white/98 dark:bg-slate-900/98 backdrop-blur-md z-50"
        >
          {panelBody}
        </div>
      )}
    </div>
  );
}
