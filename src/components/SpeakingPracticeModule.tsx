import { useEffect, useMemo, useRef, useState } from "react";
import {
  Mic,
  Square,
  Volume2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Lock,
} from "lucide-react";
import { DIALOGUE_SCENARIOS, INITIAL_VOCABULARY } from "../data/hskCurriculum";
import { COMMUNICATION_PHRASES } from "../data/dialogues/phrases";
import { HSK1_MP3_SPEAKING_ITEMS } from "../data/listening/hsk1_mp3_mike";
import { HSK1_ANKHAHY_MP3_SPEAKING_ITEMS } from "../data/listening/hsk1_mp3_ankhahy";
import { HSK2_MP3_SPEAKING_ITEMS } from "../data/listening/hsk2_mp3_hasu";
import { HSK3_MP3_SPEAKING_ITEMS } from "../data/listening/hsk3_mp3_friends";
import { HSK3_SUNNY_MP3_SPEAKING_ITEMS } from "../data/listening/hsk3_mp3_sunny";
import { useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import { HSKLevel, SpeakingEvaluation, VocabWord } from "../types/hsk";
import {
  buildAudioDataUrl,
  extractHanziChars,
  normalizeHanzi,
  prefetchChineseTts,
  speakChinese,
  stopChineseSpeech,
} from "../utils/chineseHelpers";
import { evaluateSpeakingWithRetry } from "../utils/speakingApi";
import MicErrorBanner from "./MicErrorBanner";
import PronunciationCorrectionPanel from "./PronunciationCorrectionPanel";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

export type SpeakingSourceFilter = "all" | "phrases" | "vocab" | "dialogues";

export interface SpeakingItem {
  id: string;
  level: HSKLevel;
  source: "phrases" | "vocab" | "dialogues" | "ai";
  categoryLabel: string;
  topic: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  tip?: string;
  audioUrl?: string;
  audioStartSec?: number;
  audioEndSec?: number;
}

const STORAGE_SPEAKING_SCORES_KEY = "hanngu_hsk30_speaking_scores_v1";

interface SpeakingPracticeModuleProps {
  levelFilter: HSKLevel | "all";
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  sourceFilter: SpeakingSourceFilter;
  customItems: SpeakingItem[];
  latestAiItemId?: string;
  words: VocabWord[];
  spokenItemIds: string[];
  onItemSpoken: (itemId: string) => void;
}

export default function SpeakingPracticeModule({
  levelFilter,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  sourceFilter,
  customItems,
  latestAiItemId,
  words,
  spokenItemIds,
  onItemSpoken,
}: SpeakingPracticeModuleProps) {
  const theme = useActiveAchievementTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  const [showPinyin, setShowPinyin] = useState(true);
  const [useAiAudioMode, setUseAiAudioMode] = useState(true);

  // Best scores per item persisted per user
  const [bestScores, setBestScores] = useState<Record<string, number>>(() => {
    try {
      const raw = getUserStorageItem(STORAGE_SPEAKING_SCORES_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const [evaluations, setEvaluations] = useState<Record<string, SpeakingEvaluation>>({});
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  useEffect(() => {
    setUserStorageItem(STORAGE_SPEAKING_SCORES_KEY, JSON.stringify(bestScores));
  }, [bestScores]);

  // Assemble full HSK 1-9 speaking curriculum across phrases, vocab examples, dialogues, and AI items
  const allSpeakingItems = useMemo<SpeakingItem[]>(() => {
    const phraseItems: SpeakingItem[] = COMMUNICATION_PHRASES.map((p) => ({
      id: `spk-${p.id}`,
      level: p.level,
      source: "phrases",
      categoryLabel: "Câu giao tiếp",
      topic: p.topic,
      hanzi: p.hanzi,
      pinyin: p.pinyin,
      meaning: p.meaning,
    }));

    const vocabItems: SpeakingItem[] = (words.length > 0 ? words : INITIAL_VOCABULARY).map(
      (w) => ({
        id: `spk-v-${w.id}`,
        level: w.level,
        source: "vocab",
        categoryLabel: "Câu ví dụ từ vựng",
        topic: `${w.hanzi} (${w.pinyin})`,
        hanzi: w.exampleHanzi || w.hanzi,
        pinyin: w.examplePinyin || w.pinyin,
        meaning: w.exampleMeaning || w.meaning,
        tip: `Từ trọng tâm: ${w.hanzi} (${w.pinyin}) — ${w.meaning}`,
      })
    );

    const dialogueItems: SpeakingItem[] = DIALOGUE_SCENARIOS.flatMap((scen) =>
      scen.turns.map((turn, idx) => ({
        id: `spk-d-${scen.id}-${turn.id}`,
        level: scen.level,
        source: "dialogues" as const,
        categoryLabel: "Câu thoại tình huống",
        topic: `${scen.title} (Lượt ${idx + 1})`,
        hanzi: turn.hanzi,
        pinyin: turn.pinyin,
        meaning: turn.meaning,
        tip: turn.blankPrompt || scen.context,
      }))
    );

    const nativeMp3Items: SpeakingItem[] = [
      ...HSK1_MP3_SPEAKING_ITEMS,
      ...HSK1_ANKHAHY_MP3_SPEAKING_ITEMS,
      ...HSK2_MP3_SPEAKING_ITEMS,
      ...HSK3_MP3_SPEAKING_ITEMS,
      ...HSK3_SUNNY_MP3_SPEAKING_ITEMS,
    ].map((entry) => ({
      id: entry.id,
      level: entry.level,
      source: "dialogues" as const,
      categoryLabel: "Hội thoại MP3 bản ngữ",
      topic: entry.topic,
      hanzi: entry.hanzi,
      pinyin: entry.pinyin,
      meaning: entry.meaning,
      tip: entry.tip,
      audioUrl: entry.audioUrl,
      audioStartSec: entry.audioStartSec,
      audioEndSec: entry.audioEndSec,
    }));

    return [...customItems, ...nativeMp3Items, ...phraseItems, ...dialogueItems, ...vocabItems];
  }, [words, customItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return allSpeakingItems.filter((item) => {
      if (levelFilter !== "all" && item.level !== levelFilter) return false;
      if (sourceFilter !== "all") {
        if (sourceFilter === "phrases" && item.source !== "phrases" && item.source !== "ai") {
          return false;
        }
        if (sourceFilter !== "phrases" && item.source !== sourceFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.hanzi.includes(q) ||
        item.pinyin.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q)
      );
    });
  }, [allSpeakingItems, levelFilter, sourceFilter, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [levelFilter, sourceFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredItems.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredItems, safePage]);

  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    if (latestAiItemId) {
      setSelectedId(latestAiItemId);
      setPage(1);
    }
  }, [latestAiItemId]);

  const activeItem = useMemo(() => {
    return (
      filteredItems.find((i) => i.id === selectedId) ||
      paginatedItems[0] ||
      filteredItems[0] ||
      allSpeakingItems[0]
    );
  }, [filteredItems, paginatedItems, selectedId, allSpeakingItems]);

  useEffect(() => {
    if (activeItem && activeItem.id !== selectedId) {
      setSelectedId(activeItem.id);
    }
  }, [activeItem, selectedId]);

  const activeItemRef = useRef<SpeakingItem | undefined>(activeItem);
  activeItemRef.current = activeItem;
  const studioRef = useRef<HTMLDivElement | null>(null);

  const activeLocked = Boolean(
    isLevelLocked || (activeItem && activeItem.level > maxUnlockedLevel)
  );

  const nativeAudioRef = useRef<HTMLAudioElement | null>(null);
  const nativeStopTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingMetadataHandlerRef = useRef<(() => void) | null>(null);
  const pendingSeekedHandlerRef = useRef<(() => void) | null>(null);
  const [playingNativeItemId, setPlayingNativeItemId] = useState<string | null>(null);

  const stopNativeAudio = () => {
    if (nativeStopTimerRef.current) {
      clearInterval(nativeStopTimerRef.current);
      nativeStopTimerRef.current = null;
    }
    if (nativeAudioRef.current) {
      if (pendingMetadataHandlerRef.current) {
        nativeAudioRef.current.removeEventListener(
          "loadedmetadata",
          pendingMetadataHandlerRef.current
        );
        pendingMetadataHandlerRef.current = null;
      }
      if (pendingSeekedHandlerRef.current) {
        nativeAudioRef.current.removeEventListener(
          "seeked",
          pendingSeekedHandlerRef.current
        );
        pendingSeekedHandlerRef.current = null;
      }
      nativeAudioRef.current.pause();
    }
    setPlayingNativeItemId(null);
  };

  const playNativeClip = (item: SpeakingItem, rate = 1.0) => {
    if (!item.audioUrl) return;
    const audio = nativeAudioRef.current;
    if (!audio) return;

    if (playingNativeItemId === item.id && rate === 1.0) {
      stopNativeAudio();
      return;
    }

    micRef.current.cancel();
    stopChineseSpeech();
    stopNativeAudio();

    const startSec = Math.max(0, item.audioStartSec ?? 0);
    const endSec = item.audioEndSec;

    if (audio.getAttribute("src") !== item.audioUrl) {
      audio.src = item.audioUrl;
    }
    audio.playbackRate = rate;

    const startPlaybackNow = () => {
      pendingSeekedHandlerRef.current = null;
      if (!isMountedRef.current) return;
      audio.playbackRate = rate;
      setPlayingNativeItemId(item.id);
      void audio.play().catch(() => {
        if (isMountedRef.current) setPlayingNativeItemId(null);
      });

      if (endSec !== undefined && endSec > startSec) {
        let hasEnteredRange = audio.currentTime <= endSec;
        nativeStopTimerRef.current = setInterval(() => {
          const el = nativeAudioRef.current;
          if (!el) {
            stopNativeAudio();
            return;
          }
          if (el.seeking) return;
          const t = el.currentTime;
          if (!hasEnteredRange) {
            if (t >= startSec - 0.5 && t < endSec) {
              hasEnteredRange = true;
            }
            return;
          }
          if (t >= endSec) {
            stopNativeAudio();
          }
        }, 60);
      }
    };

    const beginPlay = () => {
      pendingMetadataHandlerRef.current = null;
      if (!isMountedRef.current) return;
      const needsSeek = Math.abs(audio.currentTime - startSec) > 0.2;
      if (needsSeek) {
        pendingSeekedHandlerRef.current = startPlaybackNow;
        audio.addEventListener("seeked", startPlaybackNow, { once: true });
        audio.currentTime = startSec;
      } else {
        audio.currentTime = startSec;
        startPlaybackNow();
      }
    };

    if (audio.readyState >= 1) {
      beginPlay();
    } else {
      pendingMetadataHandlerRef.current = beginPlay;
      audio.addEventListener("loadedmetadata", beginPlay, { once: true });
      audio.load();
    }
  };

  useEffect(() => {
    if (activeLocked || !activeItem || activeItem.audioUrl) return;
    prefetchChineseTts([activeItem.hanzi]);
  }, [activeItem, activeLocked]);

  const evaluateSpokenInput = async (payload: {
    transcript: string;
    audioBase64?: string;
    mimeType?: string;
  }) => {
    const item = activeItemRef.current;
    if (!item || isLevelLocked || item.level > maxUnlockedLevel) return;

    setEvalError(null);
    const spokenTrimmed = payload.transcript.trim();
    const userAudioDataUrl = buildAudioDataUrl(payload.audioBase64, payload.mimeType);

    // Instant <1ms match only when using text-only SpeechRecognition (no recorded audio)
    if (
      !payload.audioBase64 &&
      spokenTrimmed &&
      normalizeHanzi(spokenTrimmed) === normalizeHanzi(item.hanzi)
    ) {
      const chars = extractHanziChars(item.hanzi).map((ch) => ({
        char: ch,
        status: "match" as const,
      }));
      const textOnlyEval: SpeakingEvaluation = {
        accuracyScore: 88,
        status: "good",
        spokenHanzi: spokenTrimmed,
        spokenPinyin: item.pinyin,
        feedbackVi:
          "Phát âm khớp tốt qua nhận diện văn bản! Bật chế độ ghi âm AI để kiểm tra chi tiết thanh điệu đến 100%.",
        toneTips: [],
        charComparisons: chars,
        userAudioDataUrl,
      };
      setEvaluations((prev) => ({ ...prev, [item.id]: textOnlyEval }));
      setBestScores((prev) => ({
        ...prev,
        [item.id]: Math.max(prev[item.id] || 0, 88),
      }));
      onItemSpoken(item.id);
      return;
    }

    setEvaluating(true);
    try {
      const result = await evaluateSpeakingWithRetry({
        level: item.level,
        targetHanzi: item.hanzi,
        targetPinyin: item.pinyin,
        targetMeaning: item.meaning,
        spokenText: spokenTrimmed,
        audioBase64: payload.audioBase64 || "",
        mimeType: payload.mimeType || "audio/wav",
        userAudioDataUrl,
      });
      if (!isMountedRef.current) return;
      setEvaluations((prev) => ({ ...prev, [item.id]: result }));
      setBestScores((prev) => ({
        ...prev,
        [item.id]: Math.max(prev[item.id] || 0, result.accuracyScore),
      }));
      if (result.accuracyScore >= 75) {
        onItemSpoken(item.id);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setEvalError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi đánh giá phát âm."
      );
    } finally {
      if (isMountedRef.current) {
        setEvaluating(false);
      }
    }
  };

  const mic = useChineseSpeechInput({
    preferRecorder: useAiAudioMode,
    autoTranscribeOnStop: false,
    onTranscript: (res) => {
      void evaluateSpokenInput({
        transcript: res.transcript,
        audioBase64: res.audioBase64,
        mimeType: res.mimeType,
      });
    },
  });

  const isMountedRef = useRef(true);
  const micRef = useRef(mic);
  micRef.current = mic;

  useEffect(() => {
    isMountedRef.current = true;
    const stopAllSpeakingFeatures = () => {
      micRef.current.cancel();
      stopNativeAudio();
      stopChineseSpeech();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopAllSpeakingFeatures();
      }
    };
    window.addEventListener("pagehide", stopAllSpeakingFeatures);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener("pagehide", stopAllSpeakingFeatures);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopAllSpeakingFeatures();
    };
  }, []);

  useEffect(() => {
    if (activeLocked) {
      mic.cancel();
      stopNativeAudio();
      stopChineseSpeech();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLocked]);

  const handleToggleActiveMic = () => {
    if (activeLocked) return;
    if (mic.isListening) {
      mic.stop();
    } else {
      stopNativeAudio();
      stopChineseSpeech();
      setEvalError(null);
      mic.clearError();
      mic.start();
    }
  };

  const handleRowMic = (item: SpeakingItem) => {
    if (isLevelLocked || item.level > maxUnlockedLevel) return;
    if (mic.isListening && activeItem?.id === item.id) {
      mic.stop();
      return;
    }
    if (mic.isListening || mic.isTranscribing) {
      mic.cancel();
    }
    stopNativeAudio();
    stopChineseSpeech();
    setEvalError(null);
    mic.clearError();
    setSelectedId(item.id);
    activeItemRef.current = item;
    mic.start();
  };

  const activeIndex = filteredItems.findIndex((i) => i.id === activeItem?.id);
  const handleSelectRelative = (delta: number) => {
    if (filteredItems.length === 0) return;
    const nextIdx = (activeIndex + delta + filteredItems.length) % filteredItems.length;
    const nextItem = filteredItems[nextIdx];
    if (nextItem) {
      mic.cancel();
      stopNativeAudio();
      setEvalError(null);
      setSelectedId(nextItem.id);
      const targetPage = Math.floor(nextIdx / ITEMS_PER_PAGE) + 1;
      setPage(targetPage);
    }
  };

  const activeEval = activeItem ? evaluations[activeItem.id] : undefined;
  const activeBestScore = activeItem ? bestScores[activeItem.id] : undefined;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
      <audio
        ref={nativeAudioRef}
        preload="none"
        className="hidden"
        onPause={() => setPlayingNativeItemId(null)}
        onEnded={() => stopNativeAudio()}
      />
      {/* Left on Desktop / First on Mobile: HSK 1-9 Speaking Library */}
      <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors">
        <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Danh sách câu tập nói
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {filteredItems.length} câu
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm chữ Hán, pinyin, nghĩa..."
              className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-red-700 dark:focus:border-red-500"
            />
          </div>
        </div>

        {/* Item List */}
        {paginatedItems.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Không tìm thấy câu tập nói phù hợp bộ lọc.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[290px] sm:max-h-[340px] lg:max-h-[540px] overflow-y-auto">
            {paginatedItems.map((item) => {
              const active = activeItem?.id === item.id;
              const isSpoken = spokenItemIds.includes(item.id);
              const score = bestScores[item.id];
              const rowLocked = Boolean(isLevelLocked || item.level > maxUnlockedLevel);
              const isRowListening = mic.isListening && active;
              const isRowBusy = (evaluating || mic.isTranscribing) && active;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    mic.cancel();
                    stopNativeAudio();
                    setEvalError(null);
                    setSelectedId(item.id);
                    if (typeof window !== "undefined" && window.innerWidth < 1024) {
                      studioRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "nearest",
                      });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      mic.cancel();
                      stopNativeAudio();
                      setEvalError(null);
                      setSelectedId(item.id);
                      if (typeof window !== "undefined" && window.innerWidth < 1024) {
                        studioRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }
                    }
                  }}
                  className={`w-full text-left px-3.5 sm:px-4 py-2.5 sm:py-3 border transition-colors cursor-pointer ${
                    active
                      ? `${theme.activeSoftClass} ring-inset rounded-lg`
                      : `border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 ${theme.hoverBorderClass}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
                      <span className={`font-mono-tabular font-semibold shrink-0 ${theme.accentTextClass}`}>
                        HSK {item.level}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.topic}</span>
                    </div>
                    {isSpoken ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="font-mono-tabular">
                          {score !== undefined ? `${score}%` : "Đạt"}
                        </span>
                      </span>
                    ) : score !== undefined ? (
                      <span className="font-mono-tabular text-amber-700 dark:text-amber-400 font-medium shrink-0">
                        {score}%
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-hanzi text-base font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 min-w-0 flex-1">
                      {item.hanzi}
                    </p>
                    <div className="inline-flex items-center gap-1.5 sm:gap-1 shrink-0 pt-0.5">
                      <button
                        type="button"
                        disabled={rowLocked}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (rowLocked) return;
                          if (item.audioUrl) {
                            playNativeClip(item, 1.0);
                          } else {
                            stopNativeAudio();
                            speakChinese(item.hanzi, 0.9);
                          }
                        }}
                        aria-label={`Nghe câu ${item.hanzi}`}
                        title={
                          rowLocked
                            ? "Cần mở khóa cấp độ để nghe"
                            : item.audioUrl
                              ? playingNativeItemId === item.id
                                ? "Dừng phát MP3 gốc"
                                : "Nghe đoạn MP3 gốc"
                              : "Nghe mẫu"
                        }
                        className={`min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 rounded-lg sm:rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          playingNativeItemId === item.id
                            ? "bg-emerald-700 text-white"
                            : "bg-slate-100 dark:bg-slate-800 hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400"
                        }`}
                      >
                        {playingNativeItemId === item.id ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        )}
                      </button>
                      {mic.supported && (
                        <button
                          type="button"
                          disabled={rowLocked || isRowBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRowMic(item);
                          }}
                          aria-label={`Đọc câu ${item.hanzi}`}
                          title={rowLocked ? "Cần mở khóa cấp độ để luyện nói" : isRowListening ? "Dừng ghi âm" : "Đọc câu này"}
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
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                    {item.meaning}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
              {(safePage - 1) * ITEMS_PER_PAGE + 1}–
              {Math.min(safePage * ITEMS_PER_PAGE, filteredItems.length)} /{" "}
              {filteredItems.length}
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

      {/* Right on Desktop / Second on Mobile: Interactive Speaking Studio */}
      {activeItem && (
        <div ref={studioRef} className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-7 space-y-4 sm:space-y-5 transition-colors">
            {/* Top bar metadata & controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                  HSK {activeItem.level}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeItem.categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-700 dark:text-slate-200 font-medium">{activeItem.topic}</span>
                {activeBestScore !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400 font-semibold">
                      Cao nhất: {activeBestScore}%
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPinyin((v) => !v)}
                  className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {showPinyin ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  {showPinyin ? "Ẩn Pinyin" : "Hiện Pinyin"}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectRelative(-1)}
                  aria-label="Câu trước"
                  className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectRelative(1)}
                  aria-label="Câu tiếp theo"
                  className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Target Sentence Display: stacked on mobile so Hanzi spans full width, side-by-side on desktop */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
              <div className="space-y-2 min-w-0 flex-1">
                <p className="font-hanzi text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 leading-relaxed tracking-wide">
                  {activeItem.hanzi}
                </p>
                {showPinyin && (
                  <p className="text-base font-medium text-red-700 dark:text-red-400 leading-relaxed">
                    {activeItem.pinyin}
                  </p>
                )}
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  {activeItem.meaning}
                </p>
                {activeItem.tip && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Gợi ý: </span>
                    {activeItem.tip}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto sm:inline-flex shrink-0 pt-0.5">
                <button
                  type="button"
                  disabled={activeLocked}
                  onClick={() => {
                    if (activeLocked) return;
                    if (activeItem.audioUrl) {
                      playNativeClip(activeItem, 1.0);
                    } else {
                      stopNativeAudio();
                      speakChinese(activeItem.hanzi, 0.9);
                    }
                  }}
                  aria-label="Nghe mẫu chuẩn"
                  className={`flex-1 sm:flex-initial min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    playingNativeItemId === activeItem.id
                      ? "bg-emerald-700 text-white"
                      : "text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400"
                  }`}
                >
                  {playingNativeItemId === activeItem.id ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Dừng</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>{activeItem.audioUrl ? "Nghe gốc" : "Nghe"}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={activeLocked}
                  onClick={() => {
                    if (activeLocked) return;
                    if (activeItem.audioUrl) {
                      playNativeClip(activeItem, 0.72);
                    } else {
                      stopNativeAudio();
                      speakChinese(activeItem.hanzi, 0.62);
                    }
                  }}
                  aria-label="Nghe chậm"
                  className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center px-3.5 sm:px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {activeItem.audioUrl ? "0.7x" : "0.6x"}
                </button>
                {mic.supported && (
                  <button
                    type="button"
                    disabled={activeLocked || evaluating || mic.isTranscribing}
                    onClick={handleToggleActiveMic}
                    aria-label={mic.isListening ? "Dừng ghi âm" : "Bấm Micro để đọc"}
                    className={`flex-1 sm:flex-initial min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                      mic.isListening
                        ? "bg-red-700 text-white ring-2 ring-red-200 dark:ring-red-900"
                        : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                    }`}
                  >
                    {evaluating || mic.isTranscribing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : mic.isListening ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Mic className="w-4 h-4" />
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

            {/* AI Audio Recording Option */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <label className={`inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 select-none ${activeLocked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  disabled={activeLocked}
                  checked={useAiAudioMode}
                  onChange={(e) => {
                    mic.cancel();
                    setUseAiAudioMode(e.target.checked);
                  }}
                  className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-red-700 focus:ring-red-700 disabled:cursor-not-allowed"
                />
                <span>Ghi âm phân tích giọng bằng AI (khuyên dùng nếu máy chặn nhận diện giọng trực tiếp)</span>
              </label>
            </div>

            {/* Interactive Microphone Stage */}
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 sm:p-5 flex flex-col items-center text-center gap-3.5">
              {!mic.supported ? (
                <p className="text-xs text-red-700 dark:text-red-400">
                  Trình duyệt của bạn chưa hỗ trợ Micro hoặc thu âm. Vui lòng dùng Chrome, Edge hoặc Safari phiên bản mới.
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={activeLocked || evaluating || mic.isTranscribing}
                    onClick={handleToggleActiveMic}
                    className={`w-full sm:w-auto min-h-[48px] sm:min-h-0 inline-flex items-center justify-center gap-2.5 sm:gap-3 px-4 sm:px-6 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                      mic.isListening
                        ? "bg-red-700 text-white shadow-sm ring-4 ring-red-100 dark:ring-red-950"
                        : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                    }`}
                  >
                    {activeLocked ? (
                      <>
                        <Lock className="w-5 h-5" />
                        <span>Cần qua HSK {Math.max(1, (activeItem?.level || 2) - 1)} để luyện nói</span>
                      </>
                    ) : evaluating || mic.isTranscribing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Đang chấm phát âm...</span>
                      </>
                    ) : mic.isListening ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        <span>Đang nghe... Bấm để dừng và chấm điểm</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" />
                        <span>Bấm Micro để đọc câu tiếng Trung</span>
                      </>
                    )}
                  </button>

                  {/* Live Audio Meter / Interim Transcript */}
                  {mic.isListening && (
                    <div className="w-full max-w-md space-y-2">
                      {mic.activeMode === "ai_recorder" ? (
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
                                  className="w-1 bg-red-600 dark:bg-red-400 rounded-full transition-all duration-75"
                                  style={{ height: `${heightPct}%` }}
                                />
                              );
                            }
                          )}
                        </div>
                      ) : null}
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {mic.interimText ? (
                          <span className="font-hanzi text-base text-slate-900 dark:text-slate-100 font-medium">
                            {mic.interimText}
                          </span>
                        ) : (
                          "Hãy đọc to và rõ từng chữ tiếng Trung vào micro..."
                        )}
                      </p>
                    </div>
                  )}

                  {!mic.isListening && !evaluating && !mic.isTranscribing && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nghe câu mẫu trước, sau đó bấm Micro ngay bên cạnh chữ hoặc bên trên để luyện nói.
                    </p>
                  )}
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
                onRetry={handleToggleActiveMic}
                onDismiss={mic.clearError}
              />
            </div>

            {/* Pronunciation Evaluation & Correction Panel */}
            {activeEval && (
              <PronunciationCorrectionPanel
                targetHanzi={activeItem.hanzi}
                targetPinyin={activeItem.pinyin}
                evaluation={activeEval}
                onRetry={() => {
                  setEvaluations((prev) => {
                    const next = { ...prev };
                    delete next[activeItem.id];
                    return next;
                  });
                  mic.start();
                }}
                onNext={() => handleSelectRelative(1)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
