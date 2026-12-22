import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Lock, Sparkles } from "lucide-react";
import {
  DIALOGUE_SCENARIOS,
  HSK_LEVELS_META,
  INITIAL_VOCABULARY,
} from "../data/hskCurriculum";
import { COMMUNICATION_PHRASES } from "../data/dialogues/phrases";
import { LISTENING_PASSAGES } from "../data/listening";
import {
  HSKLevel,
  ListeningFormat,
  ListeningPassage,
  VocabWord,
} from "../types/hsk";
import SpeakingPracticeModule, {
  SpeakingItem,
  SpeakingSourceFilter,
} from "./SpeakingPracticeModule";
import ListeningPracticeModule, {
  ListeningFormatFilter,
} from "./ListeningPracticeModule";
import LockedPreviewBanner from "./LockedPreviewBanner";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

export type HskExerciseTab = "speaking" | "listening";

const STORAGE_CUSTOM_SPEAKING_KEY = "hanngu_hsk30_custom_speaking_v1";
const STORAGE_CUSTOM_LISTENING_KEY = "hanngu_hsk30_custom_listening_v1";

interface HskPracticeHubProps {
  mode: HskExerciseTab;
  selectedLevel: HSKLevel;
  onSelectLevel: (level: HSKLevel) => void;
  maxUnlockedLevel?: HSKLevel;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  words: VocabWord[];
  spokenItemIds: string[];
  onItemSpoken: (itemId: string) => void;
  listenedTrackIds: string[];
  onTrackListened: (trackId: string) => void;
}

const ALL_LEVELS: HSKLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export default function HskPracticeHub({
  mode,
  selectedLevel,
  onSelectLevel,
  maxUnlockedLevel = 9,
  onOpenLevelUpExam,
  words,
  spokenItemIds,
  onItemSpoken,
  listenedTrackIds,
  onTrackListened,
}: HskPracticeHubProps) {
  const theme = useActiveAchievementTheme();
  const [levelFilter, setLevelFilter] = useState<HSKLevel | "all">(selectedLevel);

  // Speaking filters & AI custom sentences
  const [speakingSourceFilter, setSpeakingSourceFilter] =
    useState<SpeakingSourceFilter>("all");
  const [speakingAiTopic, setSpeakingAiTopic] = useState("");
  const [speakingAiLoading, setSpeakingAiLoading] = useState(false);
  const [speakingAiError, setSpeakingAiError] = useState<string | null>(null);
  const [latestAiSpeakingId, setLatestAiSpeakingId] = useState<string | undefined>(
    undefined
  );
  const [customSpeakingItems, setCustomSpeakingItems] = useState<SpeakingItem[]>(
    () => {
      try {
        const raw = getUserStorageItem(STORAGE_CUSTOM_SPEAKING_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
          ? parsed.filter(
              (item): item is SpeakingItem =>
                Boolean(item && typeof item === "object" && typeof item.hanzi === "string")
            )
          : [];
      } catch {
        return [];
      }
    }
  );

  // Listening filters & AI custom passages
  const [listeningFormatFilter, setListeningFormatFilter] =
    useState<ListeningFormatFilter>("all");
  const [listeningAiTopic, setListeningAiTopic] = useState("");
  const [listeningAiFormat, setListeningAiFormat] =
    useState<ListeningFormat>("monologue");
  const [listeningAiLoading, setListeningAiLoading] = useState(false);
  const [listeningAiError, setListeningAiError] = useState<string | null>(null);
  const [latestAiListeningId, setLatestAiListeningId] = useState<
    string | undefined
  >(undefined);
  const [customListeningPassages, setCustomListeningPassages] = useState<
    ListeningPassage[]
  >(() => {
    try {
      const raw = getUserStorageItem(STORAGE_CUSTOM_LISTENING_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed
            .filter(
              (p): p is ListeningPassage =>
                Boolean(
                  p &&
                    typeof p === "object" &&
                    Array.isArray(p.sentences) &&
                    Array.isArray(p.questions)
                )
            )
            .map((p) => ({
              ...p,
              keyVocabulary: Array.isArray(p.keyVocabulary) ? p.keyVocabulary : [],
            }))
        : [];
    } catch {
      return [];
    }
  });

  // Sync whenever user selects a level from the global LevelSelectorBar
  useEffect(() => {
    setLevelFilter(selectedLevel);
  }, [selectedLevel]);

  useEffect(() => {
    setUserStorageItem(
      STORAGE_CUSTOM_SPEAKING_KEY,
      JSON.stringify(customSpeakingItems)
    );
  }, [customSpeakingItems]);

  useEffect(() => {
    setUserStorageItem(
      STORAGE_CUSTOM_LISTENING_KEY,
      JSON.stringify(customListeningPassages)
    );
  }, [customListeningPassages]);

  const levelStats = useMemo(() => {
    const sourceWords = words.length > 0 ? words : INITIAL_VOCABULARY;
    const spokenSet = new Set(spokenItemIds);
    const listenedSet = new Set(listenedTrackIds);

    const map: Record<
      HSKLevel,
      {
        speakingTotal: number;
        speakingDone: number;
        listeningTotal: number;
        listeningDone: number;
      }
    > = {
      1: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      2: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      3: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      4: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      5: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      6: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      7: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      8: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
      9: { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 },
    };

    for (const item of customSpeakingItems) {
      map[item.level].speakingTotal += 1;
      if (spokenSet.has(item.id)) map[item.level].speakingDone += 1;
    }

    for (const p of COMMUNICATION_PHRASES) {
      map[p.level].speakingTotal += 1;
      if (spokenSet.has(`spk-${p.id}`)) map[p.level].speakingDone += 1;
    }

    for (const w of sourceWords) {
      map[w.level].speakingTotal += 1;
      if (spokenSet.has(`spk-v-${w.id}`)) map[w.level].speakingDone += 1;
    }

    for (const scen of DIALOGUE_SCENARIOS) {
      for (const turn of scen.turns) {
        map[scen.level].speakingTotal += 1;
        if (spokenSet.has(`spk-d-${scen.id}-${turn.id}`)) {
          map[scen.level].speakingDone += 1;
        }
      }
    }

    for (const lp of [...customListeningPassages, ...LISTENING_PASSAGES]) {
      map[lp.level].listeningTotal += 1;
      if (listenedSet.has(lp.id)) map[lp.level].listeningDone += 1;
    }

    return map;
  }, [
    words,
    spokenItemIds,
    listenedTrackIds,
    customSpeakingItems,
    customListeningPassages,
  ]);

  const currentStats = useMemo(() => {
    if (levelFilter !== "all") {
      return levelStats[levelFilter];
    }
    return ALL_LEVELS.filter((lvl) => lvl <= maxUnlockedLevel).reduce(
      (acc, lvl) => ({
        speakingTotal: acc.speakingTotal + levelStats[lvl].speakingTotal,
        speakingDone: acc.speakingDone + levelStats[lvl].speakingDone,
        listeningTotal: acc.listeningTotal + levelStats[lvl].listeningTotal,
        listeningDone: acc.listeningDone + levelStats[lvl].listeningDone,
      }),
      { speakingTotal: 0, speakingDone: 0, listeningTotal: 0, listeningDone: 0 }
    );
  }, [levelFilter, levelStats, maxUnlockedLevel]);

  const targetLevelForAi: HSKLevel =
    levelFilter === "all" ? selectedLevel : levelFilter;
  const currentMeta =
    HSK_LEVELS_META.find((m) => m.level === targetLevelForAi) ||
    HSK_LEVELS_META[0];

  const isSelectedFilterLocked =
    typeof levelFilter === "number" && levelFilter > maxUnlockedLevel;
  const isAiTargetLocked = targetLevelForAi > maxUnlockedLevel;

  const handleGenerateAiSentences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (speakingAiLoading || isAiTargetLocked) return;
    const topic = speakingAiTopic.trim() || "Giao tiếp tự nhiên theo cấp độ";

    setSpeakingAiLoading(true);
    setSpeakingAiError(null);
    try {
      const res = await fetch("/api/speaking/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: targetLevelForAi, topic }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        items?: Array<{
          hanzi: string;
          pinyin: string;
          meaning: string;
          speakingTip?: string;
        }>;
      };
      if (!res.ok) {
        throw new Error(data.error || "Không thể tạo câu tập nói mới.");
      }
      const generated: SpeakingItem[] = (
        Array.isArray(data.items) ? data.items : []
      ).map(
        (
          it: {
            hanzi: string;
            pinyin: string;
            meaning: string;
            speakingTip?: string;
          },
          i: number
        ) => ({
          id: `spk-ai-${Date.now()}-${i}`,
          level: targetLevelForAi,
          source: "ai" as const,
          categoryLabel: "Câu AI tạo riêng",
          topic,
          hanzi: it.hanzi,
          pinyin: it.pinyin,
          meaning: it.meaning,
          tip: it.speakingTip,
        })
      );
      if (generated.length > 0) {
        setCustomSpeakingItems((prev) => [...generated, ...prev]);
        setLatestAiSpeakingId(generated[0].id);
        setSpeakingAiTopic("");
      }
    } catch (err) {
      setSpeakingAiError(
        err instanceof Error ? err.message : "Lỗi tạo câu tập nói."
      );
    } finally {
      setSpeakingAiLoading(false);
    }
  };

  const handleGenerateAiPassage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (listeningAiLoading || isAiTargetLocked) return;
    const topic = listeningAiTopic.trim() || "Đời sống & văn hóa hiện đại";

    setListeningAiLoading(true);
    setListeningAiError(null);
    try {
      const res = await fetch("/api/listening/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: targetLevelForAi,
          topic,
          format: listeningAiFormat,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        passage?: unknown;
      };
      if (!res.ok || !data.passage) {
        throw new Error(data.error || "Không thể tạo bài nghe mới.");
      }

      const raw = data.passage as {
        title: string;
        topic: string;
        summaryVi: string;
        sentences: Array<{
          speaker?: string;
          speakerGender?: "female" | "male";
          hanzi: string;
          pinyin: string;
          meaning: string;
        }>;
        keyVocabulary: ListeningPassage["keyVocabulary"];
        questions: Array<{
          questionVi: string;
          options: string[];
          correctIndex: number;
          explanationVi: string;
          relatedSentenceIndex: number;
        }>;
      };

      const idBase = `lis-ai-${Date.now()}`;
      const created: ListeningPassage = {
        id: idBase,
        level: targetLevelForAi,
        format: listeningAiFormat,
        title: raw.title,
        topic: raw.topic || topic,
        summaryVi: raw.summaryVi,
        sentences: (raw.sentences || []).map((s, idx) => ({
          id: `${idBase}-s${idx + 1}`,
          speaker: s.speaker,
          speakerGender:
            s.speakerGender === "male" || s.speakerGender === "female"
              ? s.speakerGender
              : undefined,
          hanzi: s.hanzi,
          pinyin: s.pinyin,
          meaning: s.meaning,
        })),
        keyVocabulary: raw.keyVocabulary || [],
        questions: (raw.questions || []).map((q, idx) => ({
          id: `${idBase}-q${idx + 1}`,
          questionVi: q.questionVi,
          options: q.options,
          correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex || 0))),
          explanationVi: q.explanationVi,
          relatedSentenceIndex: Math.max(
            0,
            Math.min(
              (raw.sentences?.length || 1) - 1,
              Number(q.relatedSentenceIndex || 0)
            )
          ),
        })),
        isAiGenerated: true,
      };

      setCustomListeningPassages((prev) => [created, ...prev]);
      setLatestAiListeningId(created.id);
      setListeningAiTopic("");
    } catch (err) {
      setListeningAiError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo bài nghe."
      );
    } finally {
      setListeningAiLoading(false);
    }
  };

  const levelBadgeLabel =
    levelFilter === "all"
      ? `Các cấp đã mở (HSK 1–${maxUnlockedLevel})`
      : `HSK ${levelFilter}`;
  const activeDoneCount =
    mode === "speaking" ? currentStats.speakingDone : currentStats.listeningDone;
  const activeTotalCount =
    mode === "speaking"
      ? currentStats.speakingTotal
      : currentStats.listeningTotal;
  const activeUnitLabel = mode === "speaking" ? "câu" : "bài";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Unified HSK Level, Filter & AI Generator Panel for the Active Skill */}
      <section
        aria-label={
          mode === "speaking"
            ? "Chọn cấp độ, bộ lọc và tạo câu tập nói"
            : "Chọn cấp độ, bộ lọc và tạo bài luyện nghe"
        }
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5 sm:space-y-3"
      >
        {/* Top Row: Active Level Metadata + Progress Count + "All Unlocked" Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold text-red-700 dark:text-red-400 tabular-nums">
              {levelBadgeLabel}
            </span>
            <span aria-hidden="true">·</span>
            {levelFilter === "all" ? (
              <span>
                {mode === "speaking"
                  ? "Tổng hợp câu tập nói đã mở khóa"
                  : "Tổng hợp bài luyện nghe đã mở khóa"}
              </span>
            ) : (
              <span>
                {currentMeta.stage} ·{" "}
                {currentMeta.wordTarget.toLocaleString("vi-VN")} từ chuẩn
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {activeDoneCount > 0 && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              {activeDoneCount}/{activeTotalCount} {activeUnitLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              setLevelFilter((prev) => (prev === "all" ? selectedLevel : "all"))
            }
            aria-pressed={levelFilter === "all"}
            className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              levelFilter === "all"
                ? theme.activeSolidClass
                : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
            }`}
          >
            {maxUnlockedLevel > 1 ? `Tất cả (1–${maxUnlockedLevel})` : "Tất cả đã mở"}
          </button>
        </div>

        {/* HSK 1-9 Compact Level Grid */}
        <div
          className="grid grid-cols-3 lg:grid-cols-9 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
          role="tablist"
          aria-label="Chọn cấp độ bài tập HSK 1 đến 9"
        >
          {ALL_LEVELS.map((lvl) => {
            const isSelected = levelFilter === lvl;
            const unlocked = lvl <= maxUnlockedLevel;
            const st = levelStats[lvl];
            const lvlTotal =
              mode === "speaking" ? st.speakingTotal : st.listeningTotal;
            const lvlDone =
              mode === "speaking" ? st.speakingDone : st.listeningDone;

            return (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setLevelFilter(lvl);
                  onSelectLevel(lvl);
                }}
                className={`min-w-0 min-h-[48px] sm:min-h-0 flex flex-col items-center justify-center py-2 sm:py-1.5 px-1.5 rounded-lg text-center transition-colors cursor-pointer border ${
                  isSelected
                    ? theme.activeTabClass
                    : unlocked
                      ? `border-transparent bg-white/75 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                      : `border-transparent bg-slate-200/70 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-slate-700/70 ${theme.hoverBorderClass}`
                }`}
              >
                <span className="text-[11px] sm:text-xs font-bold leading-tight tabular-nums whitespace-nowrap inline-flex items-center gap-1">
                  {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
                  <span>HSK {lvl}</span>
                </span>
                <span
                  className={`text-[10px] leading-tight tabular-nums tracking-tight whitespace-nowrap truncate max-w-full mt-0.5 ${
                    isSelected
                      ? theme.accentTextClass
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {unlocked
                    ? lvlDone > 0
                      ? `${lvlDone}/${lvlTotal} ${activeUnitLabel}`
                      : `${lvlTotal} ${activeUnitLabel}`
                    : `${lvlTotal} ${activeUnitLabel} (Khóa)`}
                </span>
              </button>
            );
          })}
        </div>

        {isSelectedFilterLocked && typeof levelFilter === "number" && (
          <LockedPreviewBanner
            compact
            lockedLevel={levelFilter}
            maxUnlockedLevel={maxUnlockedLevel}
            featureDescription={
              mode === "speaking"
                ? "nghe mẫu, luyện nói hay tạo câu AI"
                : "phát bài nghe, làm bài tập hay tạo bài nghe"
            }
            onOpenLevelUpExam={onOpenLevelUpExam}
          />
        )}

        {/* Integrated Category Filter + AI Generator Bar */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
          {mode === "speaking" ? (
            <div className="space-y-2">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                {/* Speaking Source Filter Tabs */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg lg:w-auto lg:min-w-[340px]"
                  role="tablist"
                  aria-label="Lọc nguồn câu tập nói"
                >
                  {(
                    [
                      { id: "all", label: "Tất cả" },
                      { id: "phrases", label: "Mẫu câu" },
                      { id: "dialogues", label: "Hội thoại" },
                      { id: "vocab", label: "Từ vựng" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={speakingSourceFilter === tab.id}
                      onClick={() => setSpeakingSourceFilter(tab.id)}
                      className={`min-h-[40px] sm:min-h-0 py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate border ${
                        speakingSourceFilter === tab.id
                          ? theme.activeTabClass
                          : `border-transparent text-slate-600 dark:text-slate-300 ${theme.hoverBorderClass}`
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Speaking AI Sentence Generator */}
                <form
                  onSubmit={handleGenerateAiSentences}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-1.5 flex-1 lg:max-w-md"
                >
                  <input
                    type="text"
                    disabled={isAiTargetLocked}
                    value={speakingAiTopic}
                    onChange={(e) => setSpeakingAiTopic(e.target.value)}
                    placeholder={isAiTargetLocked ? `HSK ${targetLevelForAi} đang khóa` : `Tạo câu mới HSK ${targetLevelForAi} theo chủ đề...`}
                    className="flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <button
                    type="submit"
                    disabled={isAiTargetLocked || speakingAiLoading}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-red-700 hover:bg-slate-800 dark:hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isAiTargetLocked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : speakingAiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {isAiTargetLocked ? "Đang khóa" : "Tạo câu"}
                  </button>
                </form>
              </div>
              {speakingAiError && (
                <p className="text-xs text-red-700 dark:text-red-400">{speakingAiError}</p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                {/* Listening Format Filter Tabs */}
                <div
                  className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg lg:w-auto lg:min-w-[290px]"
                  role="tablist"
                  aria-label="Lọc định dạng bài nghe"
                >
                  {(
                    [
                      { id: "all", label: "Tất cả" },
                      { id: "monologue", label: "Độc thoại" },
                      { id: "dialogue", label: "Đối thoại" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={listeningFormatFilter === tab.id}
                      onClick={() => setListeningFormatFilter(tab.id)}
                      className={`min-h-[40px] sm:min-h-0 py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate border ${
                        listeningFormatFilter === tab.id
                          ? theme.activeTabClass
                          : `border-transparent text-slate-600 dark:text-slate-300 ${theme.hoverBorderClass}`
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Listening AI 2+ min Generator */}
                <form
                  onSubmit={handleGenerateAiPassage}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-1.5 flex-1 lg:max-w-xl"
                >
                  <div className="grid grid-cols-2 sm:inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
                    <button
                      type="button"
                      disabled={isAiTargetLocked}
                      onClick={() => setListeningAiFormat("monologue")}
                      className={`min-h-[38px] sm:min-h-0 px-2.5 sm:px-2 py-1 rounded-md text-[11px] border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors ${
                        listeningAiFormat === "monologue"
                          ? theme.activeSolidClass
                          : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      Độc thoại
                    </button>
                    <button
                      type="button"
                      disabled={isAiTargetLocked}
                      onClick={() => setListeningAiFormat("dialogue")}
                      className={`min-h-[38px] sm:min-h-0 px-2.5 sm:px-2 py-1 rounded-md text-[11px] border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors ${
                        listeningAiFormat === "dialogue"
                          ? theme.activeSolidClass
                          : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      Đối thoại
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      disabled={isAiTargetLocked}
                      value={listeningAiTopic}
                      onChange={(e) => setListeningAiTopic(e.target.value)}
                      placeholder={isAiTargetLocked ? `HSK ${targetLevelForAi} đang khóa` : `Tạo bài nghe ≥ 2 phút HSK ${targetLevelForAi}...`}
                      className="flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    <button
                      type="submit"
                      disabled={isAiTargetLocked || listeningAiLoading}
                      className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-red-700 hover:bg-slate-800 dark:hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isAiTargetLocked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : listeningAiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {isAiTargetLocked ? "Đang khóa" : "Tạo bài"}
                    </button>
                  </div>
                </form>
              </div>
              {listeningAiError && (
                <p className="text-xs text-red-700 dark:text-red-400">{listeningAiError}</p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Dedicated Exercise Content */}
      {mode === "speaking" ? (
        <SpeakingPracticeModule
          levelFilter={levelFilter}
          isLevelLocked={isSelectedFilterLocked}
          maxUnlockedLevel={maxUnlockedLevel}
          sourceFilter={speakingSourceFilter}
          customItems={customSpeakingItems}
          latestAiItemId={latestAiSpeakingId}
          words={words}
          spokenItemIds={spokenItemIds}
          onItemSpoken={onItemSpoken}
        />
      ) : (
        <ListeningPracticeModule
          levelFilter={levelFilter}
          isLevelLocked={isSelectedFilterLocked}
          maxUnlockedLevel={maxUnlockedLevel}
          formatFilter={listeningFormatFilter}
          customPassages={customListeningPassages}
          latestAiPassageId={latestAiListeningId}
          listenedTrackIds={listenedTrackIds}
          onTrackListened={onTrackListened}
        />
      )}
    </div>
  );
}
