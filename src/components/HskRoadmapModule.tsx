import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Crown,
  Lock,
  Sparkles,
  Volume2,
} from "lucide-react";
import pigletAvatarImg from "../assets/images/piglet_avatar_mascot_1797945463812.jpg";
import { HSK_LEVELS_META, INITIAL_VOCABULARY } from "../data/hskCurriculum";
import {
  buildConfusingPairsPacks,
  buildHskWordPacks,
  buildIdiomPacks,
  buildJourney500Packs,
  buildRadicals214Packs,
  buildSounds52Packs,
  buildWordFamilyPacks,
  getFreeLessonsCountForHskLevel,
  isUserPaidVip,
  type RoadmapLessonPack,
  type RoadmapTrackId,
} from "../data/roadmapDecks";
import type {
  AppSection,
  HSKLevel,
  LearningProgress,
  StudentVipStatusResponse,
} from "../types/hsk";
import { speakChinese } from "../utils/chineseHelpers";
import ResilientImage from "./ResilientImage";
import RoadmapDeckPlayer from "./RoadmapDeckPlayer";
import { PolkaWashiTape, TrackStationeryThumb } from "./TrackStationeryIcon";

interface HskRoadmapModuleProps {
  userUid: string;
  selectedLevel: HSKLevel;
  maxUnlockedLevel: HSKLevel;
  progress: LearningProgress;
  totalXp: number;
  userLevel: number;
  isOwnerAdmin: boolean;
  vipStatus: StudentVipStatusResponse | null;
  initialTrack?: RoadmapTrackId | null;
  onClearInitialTrack?: () => void;
  onSelectLevel: (level: HSKLevel) => void;
  onNavigateSection: (section: AppSection, levelOverride?: HSKLevel) => void;
  onOpenLevelUpExam: (level: HSKLevel) => void;
  onToggleMasteredWord?: (wordId: string) => void;
  onOpenVipModal: () => void;
}

const COVER_BADGE: Record<string, string> = {
  yellow: "bg-[#FFF3BF] text-[#3B2F0B] border border-[#E7C46B]/80 dark:bg-[#4F4019] dark:text-amber-100 dark:border-[#7B6223]",
  blue: "bg-[#E0F2FE] text-[#12334D] border border-[#7AB3E0]/80 dark:bg-[#1E3A5F] dark:text-sky-100 dark:border-[#33608E]",
  peach: "bg-[#FFE7DC] text-[#4C1F14] border border-[#EFA08F]/80 dark:bg-[#4C2D18] dark:text-orange-100 dark:border-[#7A442C]",
  mint: "bg-[#DCFCE7] text-[#123B2A] border border-[#74B898]/80 dark:bg-[#174337] dark:text-teal-100 dark:border-[#2B6651]",
  rose: "bg-[#EFEAFF] text-[#2F1E5C] border border-[#A896E6]/80 dark:bg-[#3A285C] dark:text-violet-100 dark:border-[#604592]",
};

const COVER_WASHI_COLOR: Record<string, "pink" | "peach" | "mint" | "yellow" | "violet" | "blue"> = {
  yellow: "pink",
  blue: "yellow",
  peach: "mint",
  mint: "peach",
  rose: "peach",
};

const COVER_FRAME_BORDER: Record<string, string> = {
  yellow: "border-[#E7C46B]/70 dark:border-[#6B5620]",
  blue: "border-[#72A9DD]/70 dark:border-[#2E597E]",
  peach: "border-[#EFA08F]/70 dark:border-[#704136]",
  mint: "border-[#74B898]/70 dark:border-[#2D5D48]",
  rose: "border-[#9D8ADD]/70 dark:border-[#4F417C]",
};

interface PictureWordChip {
  id: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  emoji: string;
  speakText: string;
}

const QUICK_PICTURE_WORDS: PictureWordChip[] = [
  { id: "baby", hanzi: "宝宝", pinyin: "bǎobǎo", meaning: "Em bé", emoji: "👶", speakText: "宝宝，小宝宝" },
  { id: "horse", hanzi: "马", pinyin: "mǎ", meaning: "Con ngựa", emoji: "🐴", speakText: "马，一匹马" },
  { id: "cat", hanzi: "猫", pinyin: "māo", meaning: "Con mèo", emoji: "🐱", speakText: "猫，小猫" },
  { id: "dog", hanzi: "狗", pinyin: "gǒu", meaning: "Con chó", emoji: "🐶", speakText: "狗，小狗" },
  { id: "fish", hanzi: "鱼", pinyin: "yú", meaning: "Con cá", emoji: "🐟", speakText: "鱼，小鱼" },
  { id: "bird", hanzi: "鸟", pinyin: "niǎo", meaning: "Con chim", emoji: "🐦", speakText: "鸟，小鸟" },
  { id: "sun", hanzi: "太阳", pinyin: "tàiyáng", meaning: "Mặt trời", emoji: "☀️", speakText: "太阳" },
  { id: "moon", hanzi: "月亮", pinyin: "yuèliang", meaning: "Mặt trăng", emoji: "🌙", speakText: "月亮" },
  { id: "apple", hanzi: "苹果", pinyin: "píngguǒ", meaning: "Quả táo", emoji: "🍎", speakText: "苹果" },
  { id: "noodle", hanzi: "面条", pinyin: "miàntiáo", meaning: "Mì sợi", emoji: "🍜", speakText: "面条" },
  { id: "home", hanzi: "家", pinyin: "jiā", meaning: "Ngôi nhà", emoji: "🏠", speakText: "家，回家" },
  { id: "book", hanzi: "书", pinyin: "shū", meaning: "Quyển sách", emoji: "📚", speakText: "书，看书" },
];

interface SavedDeckProgress {
  seenByPack: Record<string, string[]>;
  bookmarkedIds: string[];
}

function loadDeckProgress(uid: string): SavedDeckProgress {
  try {
    const raw = window.localStorage.getItem(`hnnghsk_roadmap_decks_${uid}`);
    if (!raw) return { seenByPack: {}, bookmarkedIds: [] };
    const parsed = JSON.parse(raw) as Partial<SavedDeckProgress>;
    return {
      seenByPack: parsed.seenByPack && typeof parsed.seenByPack === "object" ? parsed.seenByPack : {},
      bookmarkedIds: Array.isArray(parsed.bookmarkedIds) ? parsed.bookmarkedIds : [],
    };
  } catch {
    return { seenByPack: {}, bookmarkedIds: [] };
  }
}

function saveDeckProgress(uid: string, state: SavedDeckProgress): void {
  try {
    window.localStorage.setItem(`hnnghsk_roadmap_decks_${uid}`, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

interface TrackMeta {
  id: RoadmapTrackId;
  title: string;
  subtitle: string;
  bannerHeader: string;
  bannerSub: string;
  trialNotice: string;
  glyph: string;
  sublabel: string;
  tint: "yellow" | "blue" | "peach" | "mint" | "rose";
  quizLabel?: string;
  quizSection?: AppSection;
  freeTag: string;
}

const TRACK_METAS: TrackMeta[] = [
  {
    id: "sounds52",
    title: "52 Âm Cơ Bản",
    subtitle: "Thanh mẫu, vận mẫu và thanh điệu qua hình ảnh dễ nhớ.",
    bannerHeader: "52 Âm Cơ Bản",
    bannerSub: "THANH MẪU, VẬN MẪU VÀ THANH ĐIỆU",
    trialNotice: "",
    glyph: "b",
    sublabel: "/b/ · thanh mẫu",
    tint: "yellow",
    quizLabel: "Quiz 52 Âm",
    quizSection: "pinyin",
    freeTag: "Miễn phí",
  },
  {
    id: "journey500",
    title: "Hành trình HSK",
    subtitle: "Ghi nhớ nhanh 500+ từ vựng thông qua hình ảnh sinh động.",
    bannerHeader: "Hành trình HSK",
    bannerSub: "CHINH PHỤC TỪ VỰNG QUA HÌNH ẢNH",
    trialNotice: "Học thử 2 bài đầu. VIP mở toàn bộ lộ trình, học tiếp không ngắt quãng.",
    glyph: "人",
    sublabel: "/rén/ · người",
    tint: "mint",
    quizLabel: "Luyện tập",
    quizSection: "vocabulary",
    freeTag: "Miễn phí 2 bài",
  },
  {
    id: "radicals214",
    title: "214 Bộ Thủ",
    subtitle: "Chinh phục chữ Hán qua 214 bộ thủ Khang Hy bằng Flashcard.",
    bannerHeader: "214 Bộ Thủ",
    bannerSub: "CHINH PHỤC CHỮ HÁN",
    trialNotice: "Học thử nhóm đầu (1 nét). VIP mở trọn bộ 214 bộ thủ liền mạch.",
    glyph: "水",
    sublabel: "/shuǐ/ · nước",
    tint: "blue",
    quizLabel: "Thử thách Bộ thủ",
    quizSection: "writing",
    freeTag: "Miễn phí nhóm đầu",
  },
  {
    id: "idioms200",
    title: "Học 200+ Thành Ngữ",
    subtitle: "Thành ngữ thông dụng nhất qua nét vẽ minh họa sinh động.",
    bannerHeader: "200+ Thành Ngữ",
    bannerSub: "HỌC QUA CÂU CHUYỆN NGẮN",
    trialNotice: "Học thử Bài 1. Nâng cấp VIP để mở toàn bộ kho thành ngữ HSK.",
    glyph: "一举两得",
    sublabel: "một công đôi việc",
    tint: "peach",
    quizLabel: "Luyện tập",
    quizSection: "drills",
    freeTag: "Miễn phí Bài 1",
  },
  {
    id: "wordFamilies",
    title: "Từ vựng mở rộng",
    subtitle: "Học từ theo nhóm chữ Hán gốc và sơ đồ tư duy liên quan.",
    bannerHeader: "Từ vựng mở rộng",
    bannerSub: "HỌC TỪ THEO NHÓM CHỮ HÁN",
    trialNotice: "Học thử Bài 01. VIP mở toàn bộ sơ đồ nhóm từ liên quan.",
    glyph: "乐",
    sublabel: "快乐 · 音乐 · 可乐",
    tint: "yellow",
    quizLabel: "Luyện tập",
    quizSection: "vocabulary",
    freeTag: "Miễn phí Bài 01",
  },
  {
    id: "confusingPairs",
    title: "100 cặp nhầm lẫn HSK",
    subtitle: "Các cặp âm và từ dễ nhầm lẫn hay xuất hiện trong đề thi.",
    bannerHeader: "100 cặp nhầm lẫn HSK",
    bannerSub: "PHÂN BIỆT NHANH TRONG 5 GIÂY",
    trialNotice: "Học thử Phần 1. VIP mở trọn bộ các cặp từ dễ nhầm trong đề HSK.",
    glyph: "二/两",
    sublabel: "hay có trong đề",
    tint: "rose",
    quizLabel: "Thi thử HSK",
    quizSection: "exam",
    freeTag: "Miễn phí Phần 1",
  },
];

export default function HskRoadmapModule({
  userUid,
  selectedLevel,
  progress,
  isOwnerAdmin,
  vipStatus,
  initialTrack,
  onClearInitialTrack,
  onSelectLevel,
  onNavigateSection,
  onToggleMasteredWord,
  onOpenVipModal,
}: HskRoadmapModuleProps) {
  const paidVip = useMemo(
    () => isUserPaidVip(isOwnerAdmin, vipStatus),
    [isOwnerAdmin, vipStatus]
  );

  const [activeTrack, setActiveTrack] = useState<RoadmapTrackId | null>(
    initialTrack ?? null
  );
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [savedState, setSavedState] = useState<SavedDeckProgress>(() =>
    loadDeckProgress(userUid)
  );
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(false);

  useEffect(() => {
    setSavedState(loadDeckProgress(userUid));
  }, [userUid]);

  useEffect(() => {
    if (initialTrack) {
      setActiveTrack(initialTrack);
      setActivePackId(null);
      setShowBookmarksOnly(false);
      onClearInitialTrack?.();
    }
  }, [initialTrack, onClearInitialTrack]);

  const masteredSet = useMemo(
    () => new Set(progress.masteredWordIds || []),
    [progress.masteredWordIds]
  );
  const bookmarkedSet = useMemo(
    () => new Set(savedState.bookmarkedIds),
    [savedState.bookmarkedIds]
  );

  const updateSaved = (fn: (prev: SavedDeckProgress) => SavedDeckProgress) => {
    setSavedState((prev) => {
      const next = fn(prev);
      saveDeckProgress(userUid, next);
      return next;
    });
  };

  const handleMarkSeen = (packId: string, cardId: string) => {
    updateSaved((prev) => {
      const existing = prev.seenByPack[packId] || [];
      if (existing.includes(cardId)) return prev;
      return {
        ...prev,
        seenByPack: { ...prev.seenByPack, [packId]: [...existing, cardId] },
      };
    });
  };

  const handleToggleBookmark = (cardId: string) => {
    updateSaved((prev) => {
      const exists = prev.bookmarkedIds.includes(cardId);
      return {
        ...prev,
        bookmarkedIds: exists
          ? prev.bookmarkedIds.filter((x) => x !== cardId)
          : [...prev.bookmarkedIds, cardId],
      };
    });
  };

  const packsForActiveTrack = useMemo<RoadmapLessonPack[]>(() => {
    switch (activeTrack) {
      case "sounds52":
        return buildSounds52Packs();
      case "journey500":
        return buildJourney500Packs(paidVip);
      case "radicals214":
        return buildRadicals214Packs(paidVip);
      case "idioms200":
        return buildIdiomPacks(paidVip);
      case "wordFamilies":
        return buildWordFamilyPacks(paidVip);
      case "confusingPairs":
        return buildConfusingPairsPacks(paidVip);
      case "hskWords":
        return buildHskWordPacks(selectedLevel, paidVip);
      default:
        return [];
    }
  }, [activeTrack, selectedLevel, paidVip]);

  const activePack = useMemo(
    () => packsForActiveTrack.find((p) => p.id === activePackId) || null,
    [packsForActiveTrack, activePackId]
  );

  const activePackIndex = useMemo(
    () => packsForActiveTrack.findIndex((p) => p.id === activePackId),
    [packsForActiveTrack, activePackId]
  );

  const nextPack =
    activePackIndex >= 0 && activePackIndex + 1 < packsForActiveTrack.length
      ? packsForActiveTrack[activePackIndex + 1]
      : null;

  const hskStats = useMemo(() => {
    const words = INITIAL_VOCABULARY.filter((w) => w.level === selectedLevel);
    const done = words.filter((w) => masteredSet.has(w.id)).length;
    return { total: words.length, done, left: Math.max(0, words.length - done) };
  }, [selectedLevel, masteredSet]);

  const getPackSeenCount = (pack: RoadmapLessonPack): number => {
    if (pack.trackId === "hskWords") {
      return pack.cards.filter((c) => c.wordId && masteredSet.has(c.wordId)).length;
    }
    const seen = savedState.seenByPack[pack.id] || [];
    const seenSet = new Set(seen);
    return pack.cards.filter((c) => seenSet.has(c.id)).length;
  };

  const trackBookmarkedCount = useMemo(() => {
    return packsForActiveTrack.reduce(
      (sum, p) => sum + p.cards.filter((c) => bookmarkedSet.has(c.id)).length,
      0
    );
  }, [packsForActiveTrack, bookmarkedSet]);

  // 1) Active Flashcard / Deck Player view
  if (activePack) {
    return (
      <RoadmapDeckPlayer
        pack={activePack}
        nextPack={nextPack}
        masteredWordIds={masteredSet}
        bookmarkedIds={bookmarkedSet}
        initialSeenIds={new Set(savedState.seenByPack[activePack.id] || [])}
        onMarkSeen={handleMarkSeen}
        onToggleBookmark={handleToggleBookmark}
        onToggleMasteredWord={onToggleMasteredWord}
        onOpenPack={(p) => setActivePackId(p.id)}
        onRequestVipUpgrade={onOpenVipModal}
        onQuickQuiz={
          activeTrack === "hskWords"
            ? () => onNavigateSection("exam", selectedLevel)
            : undefined
        }
        onBack={() => setActivePackId(null)}
      />
    );
  }

  // 2) Active Track Lesson Grid view (matches video 100%)
  if (activeTrack) {
    const isHskWords = activeTrack === "hskWords";
    const meta = TRACK_METAS.find((m) => m.id === activeTrack);
    const freeHskCount = getFreeLessonsCountForHskLevel(selectedLevel);
    const showTrialBanner =
      !paidVip && (isHskWords ? true : Boolean(meta?.trialNotice));

    const displayedPacks = showBookmarksOnly
      ? packsForActiveTrack.filter((p) => p.cards.some((c) => bookmarkedSet.has(c.id)))
      : packsForActiveTrack;

    return (
      <div className="space-y-4 sm:space-y-5 pb-6">
        {/* Track Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveTrack(null);
                setShowBookmarksOnly(false);
              }}
              aria-label="Quay lại Lộ trình"
              className="w-10 h-10 rounded-full bye-card flex items-center justify-center text-[#1F2429] dark:text-slate-100 hover:border-orange-300 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-black text-[#1F2429] dark:text-white tracking-tight truncate">
                {isHskWords ? `Lộ trình HSK ${selectedLevel}` : meta?.bannerHeader}
              </h1>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                {isHskWords
                  ? `TỔNG: ${hskStats.total} · ĐÃ THUỘC: ${hskStats.done} · CHƯA THUỘC: ${hskStats.left}`
                  : meta?.bannerSub}
              </p>
            </div>
          </div>

          {isHskWords && (
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 font-mono-tabular">
                Tổng: {hskStats.total}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/50 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 font-mono-tabular">
                Đã thuộc: {hskStats.done}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#FFF7ED] dark:bg-orange-950/50 text-[11px] font-bold text-orange-700 dark:text-orange-300 font-mono-tabular">
                Chưa thuộc: {hskStats.left}
              </span>
            </div>
          )}
        </div>

        {/* HSK Level Quick Switcher inside HSK Words Track */}
        {isHskWords && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {HSK_LEVELS_META.map((lvlMeta) => {
              const active = lvlMeta.level === selectedLevel;
              const lockedLevel = !paidVip && lvlMeta.level >= 3;
              return (
                <button
                  key={lvlMeta.level}
                  type="button"
                  onClick={() => onSelectLevel(lvlMeta.level)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    active
                      ? "bg-[#F97316] border-[#EA580C] text-white shadow-xs"
                      : "bye-card text-slate-700 dark:text-slate-200 hover:border-orange-300"
                  }`}
                >
                  <span>HSK {lvlMeta.level}</span>
                  {lockedLevel && (
                    <Lock className={`w-3 h-3 ${active ? "text-amber-100" : "text-amber-500"}`} />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Trial / Upgrade VIP Banner matching video */}
        {showTrialBanner && (
          <div className="rounded-3xl bg-[#FFF6E5] dark:bg-[#2C2415] border border-[#F3D8A4] dark:border-[#554221] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#B45309] dark:text-amber-300 inline-flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                <span>
                  {isHskWords && freeHskCount === 0
                    ? `HSK ${selectedLevel} dành cho thành viên VIP`
                    : "Đang học thử miễn phí"}
                </span>
              </p>
              <p className="text-sm font-bold text-[#1F2429] dark:text-white leading-snug">
                {isHskWords
                  ? freeHskCount > 0
                    ? `Học thử ${freeHskCount} bài đầu HSK ${selectedLevel}. Nâng cấp VIP để mở toàn bộ các bài tiếp theo!`
                    : `Mở khóa VIP để học trọn bộ từ vựng, nghe, nói và thi thử HSK ${selectedLevel}.`
                  : meta?.trialNotice}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenVipModal}
              className="px-4 py-2.5 rounded-full bg-[#1F2429] hover:bg-[#333A42] dark:bg-[#F97316] dark:hover:bg-[#EA580C] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>Nâng cấp</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Action Pills: Sổ tay ôn tập + Quiz */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setShowBookmarksOnly((v) => !v)}
            className={`rounded-2xl border p-3.5 text-left flex items-center gap-3 cursor-pointer transition-all ${
              showBookmarksOnly
                ? "bg-[#EFF6FF] border-sky-400 dark:bg-sky-950/50 dark:border-sky-700"
                : "bye-card hover:border-sky-300"
            }`}
          >
            <span className="w-9 h-9 rounded-xl bg-[#E0F2FE] dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 truncate">
                {trackBookmarkedCount} mục đã lưu
              </p>
              <p className="text-xs sm:text-sm font-extrabold text-[#1F2429] dark:text-white truncate">
                Sổ tay ôn tập
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateSection(
                isHskWords ? "exam" : meta?.quizSection || "practice",
                selectedLevel
              )
            }
            className="bye-card rounded-2xl p-3.5 text-left flex items-center gap-3 hover:border-orange-300 cursor-pointer transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] dark:bg-purple-950/60 text-[#7C3AED] dark:text-purple-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 truncate">
                Luyện tập
              </p>
              <p className="text-xs sm:text-sm font-extrabold text-[#1F2429] dark:text-white truncate">
                {isHskWords ? `Quiz HSK ${selectedLevel}` : meta?.quizLabel || "Thực hành"}
              </p>
            </div>
          </button>
        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="text-sm font-extrabold text-[#1F2429] dark:text-white">
            {isHskWords ? "Lộ trình học tập" : "Danh sách bài học"}
          </h2>
          {showBookmarksOnly && (
            <button
              type="button"
              onClick={() => setShowBookmarksOnly(false)}
              className="text-xs font-bold text-[#EA580C] hover:underline cursor-pointer"
            >
              Hiện tất cả
            </button>
          )}
        </div>

        {displayedPacks.length === 0 ? (
          <div className="bye-card rounded-3xl p-8 text-center space-y-2">
            <p className="text-sm font-bold text-[#1F2429] dark:text-white">
              Chưa có thẻ nào trong Sổ tay ôn tập
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nhấn nút &ldquo;Lưu lại&rdquo; khi học flashcard để ôn tập nhanh tại đây.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {displayedPacks.map((pack) => {
              const seenCount = getPackSeenCount(pack);
              const totalCount = pack.cards.length;
              const pct = totalCount > 0 ? Math.round((seenCount / totalCount) * 100) : 0;
              const done = totalCount > 0 && seenCount >= totalCount;
              const locked = !pack.isFreePack;

              const handleCardClick = () => {
                if (locked) {
                  onOpenVipModal();
                  return;
                }
                setActivePackId(pack.id);
              };

              if (isHskWords) {
                /* Compact square-numbered lesson cards matching video's /words/hsk1 */
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={handleCardClick}
                    className={`relative rounded-2xl p-4 text-left transition-all cursor-pointer border overflow-hidden ${
                      locked
                        ? "bg-[#E9ECEF] dark:bg-[#1E242B] border-[#DDE2E7] dark:border-[#2C353F] opacity-90 hover:border-amber-400"
                        : done
                          ? "bg-[#ECFDF5] dark:bg-[#152923] border-emerald-300 dark:border-emerald-700/70"
                          : "bg-white dark:bg-[#182028] border-[#ECEFF3] dark:border-[#29333E] hover:border-[#10B981]"
                    }`}
                  >
                    <div className="flex flex-col items-center justify-center gap-3">
                      <span
                        className={`w-12 h-12 rounded-2xl font-black text-xl font-mono-tabular flex items-center justify-center ${
                          locked
                            ? "bg-slate-200/80 dark:bg-slate-700/60 text-slate-400"
                            : "bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-300"
                        }`}
                      >
                        {pack.code}
                      </span>
                      <div className="w-full space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          <span>Tiến độ</span>
                          <span className="font-mono-tabular">
                            {seenCount}/{totalCount}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#10B981] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {locked && (
                      <div className="absolute inset-0 bg-slate-200/45 dark:bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center">
                        <span className="w-10 h-10 rounded-full bg-[#FDE68A] border-2 border-white shadow-md flex items-center justify-center text-[#B45309]">
                          <Lock className="w-4 h-4" />
                        </span>
                      </div>
                    )}
                    {done && !locked && (
                      <CheckCircle2 className="absolute top-2.5 right-2.5 w-4 h-4 text-emerald-500" />
                    )}
                  </button>
                );
              }

              /* Illustrated Sticky-Note Lesson Cards matching video's /am-co-ban, /hsk-images, /bo-thu */
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={handleCardClick}
                  className={`relative rounded-3xl overflow-hidden border text-left transition-all cursor-pointer flex flex-col ${
                    locked
                      ? "bg-[#E9ECEF] dark:bg-[#1E242B] border-[#DDE2E7] dark:border-[#2C353F] hover:border-amber-400"
                      : "bye-card hover:border-orange-300 active:scale-[0.98]"
                  }`}
                >
                  <div
                    className={`relative p-3.5 sm:p-4 min-h-[128px] flex flex-col justify-between border-b-2 border-dashed stationery-paper ${
                      COVER_FRAME_BORDER[pack.coverTint] || COVER_FRAME_BORDER.yellow
                    } ${locked ? "opacity-55 grayscale-[30%]" : ""}`}
                  >
                    <PolkaWashiTape
                      color={COVER_WASHI_COLOR[pack.coverTint] || "pink"}
                      className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-14 h-3 -rotate-1"
                    />
                    <div className="flex items-start justify-between gap-2 pt-1.5">
                      <span
                        className={`px-2.5 py-1.5 rounded-xl font-hanzi font-black leading-none shadow-sm -rotate-2 ${
                          COVER_BADGE[pack.coverTint] || COVER_BADGE.yellow
                        } ${
                          pack.coverGlyph.length >= 4
                            ? "text-base"
                            : pack.coverGlyph.length >= 2
                              ? "text-2xl"
                              : "text-3xl"
                        }`}
                      >
                        {pack.coverGlyph}
                      </span>
                      {pack.coverImage ? (
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#EAE2D3] dark:border-slate-700 bg-[#FFFDF8] shadow-xs shrink-0 rotate-2">
                          <ResilientImage
                            src={pack.coverImage}
                            alt={pack.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : pack.coverEmoji ? (
                        <span className="text-2xl leading-none drop-shadow-2xs">{pack.coverEmoji}</span>
                      ) : null}
                    </div>
                    <div className="pt-2">
                      <p className="text-[11px] font-bold text-[#1F2429] dark:text-slate-100 truncate">
                        {pack.coverSublabel}
                      </p>
                      <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                        {pack.coverNote}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wide text-[#1F2429] dark:text-white truncate">
                        {pack.code}
                      </span>
                      <span className="text-[10.5px] font-bold font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                        {seenCount}/{totalCount}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#ECEFF3] dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          done ? "bg-[#10B981]" : "bg-[#F97316]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {locked && (
                    <div className="absolute inset-0 bg-slate-200/35 dark:bg-slate-950/45 flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-[#FDE68A] border-2 border-white shadow-md flex items-center justify-center text-[#B45309]">
                        <Lock className="w-5 h-5" />
                      </span>
                    </div>
                  )}

                  {done && !locked && (
                    <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-white dark:bg-slate-900 shadow-xs flex items-center justify-center text-emerald-500">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 3) Main Lộ trình Hub view (shows ALL tracks prominently!)
  return (
    <div className="space-y-5 sm:space-y-6 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-orange-200 dark:border-orange-500/40 bg-orange-50 shrink-0 shadow-xs">
            <ResilientImage
              src={pigletAvatarImg}
              alt="Bạn heo học tiếng Trung"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-[#1F2429] dark:text-white tracking-tight">
              Lộ trình học tập
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Học theo từng bài ngắn — đạt mốc nâng cao mở khóa VIP để tiếp tục.
            </p>
          </div>
        </div>
        {!paidVip && (
          <button
            type="button"
            onClick={onOpenVipModal}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1F2429] hover:bg-[#333A42] dark:bg-[#F97316] dark:hover:bg-[#EA580C] text-amber-300 dark:text-white text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Mở khóa VIP</span>
          </button>
        )}
      </div>

      {/* VIP Status Strip (compact on mobile) */}
      {!paidVip && (
        <div className="sm:hidden rounded-2xl bg-[#1F2429] p-3.5 flex items-center justify-between gap-3 text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-amber-300 inline-flex items-center gap-1">
              <Crown className="w-3.5 h-3.5" />
              <span>Học thử miễn phí các bài đầu</span>
            </p>
            <p className="text-[11px] text-slate-300 truncate">
              Nâng cấp VIP mở khóa toàn bộ lộ trình
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVipModal}
            className="px-3.5 py-2 rounded-full bg-[#F97316] text-white text-xs font-extrabold shrink-0 cursor-pointer"
          >
            Xem gói
          </button>
        </div>
      )}

      {/* Main Accelerated Tracks (exact video order!) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white">
            Lộ trình tăng tốc HSK
          </h2>
          <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400">
            6 chặng chính
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {TRACK_METAS.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => setActiveTrack(track.id)}
              className="bye-card rounded-3xl p-4 flex items-center justify-between gap-3.5 text-left hover:border-orange-300 active:scale-[0.99] transition-all cursor-pointer group"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-base font-extrabold text-[#1F2429] dark:text-white">
                    {track.title}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {track.subtitle}
                </p>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    track.id === "sounds52" || paidVip
                      ? "bg-[#ECFDF5] text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "bg-[#FFF7ED] text-orange-700 dark:bg-orange-950/50 dark:text-orange-300"
                  }`}
                >
                  {track.id !== "sounds52" && !paidVip && <Lock className="w-2.5 h-2.5" />}
                  <span>{paidVip ? "Đã mở toàn bộ" : track.freeTag}</span>
                </span>
              </div>

              <TrackStationeryThumb
                trackId={track.id}
                alt={track.title}
                sizeClass="w-[88px] h-[88px] sm:w-[96px] sm:h-[96px]"
              />
            </button>
          ))}
        </div>
      </section>

      {/* Lộ trình Từ vựng HSK 1-9 Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white">
              Lộ trình từ vựng HSK 1–9
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {paidVip
                ? "Tài khoản VIP đã mở khóa toàn bộ HSK 1–9."
                : "Miễn phí 4 bài đầu HSK 1 & 2 bài đầu HSK 2 · Các bài sau mở bằng VIP."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {HSK_LEVELS_META.map((lvlMeta) => {
            const words = INITIAL_VOCABULARY.filter((w) => w.level === lvlMeta.level);
            const done = words.filter((w) => masteredSet.has(w.id)).length;
            const pct = words.length > 0 ? Math.round((done / words.length) * 100) : 0;
            const lockedLvl = !paidVip && lvlMeta.level >= 3;
            return (
              <button
                key={lvlMeta.level}
                type="button"
                onClick={() => {
                  onSelectLevel(lvlMeta.level);
                  setActiveTrack("hskWords");
                }}
                className="bye-card rounded-2xl p-3.5 text-left hover:border-orange-300 transition-all cursor-pointer flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-lg font-black text-[#1F2429] dark:text-white block leading-none">
                      H{lvlMeta.level}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 mt-0.5 block">
                      HSK {lvlMeta.level}
                    </span>
                  </div>
                  {lockedLvl ? (
                    <span className="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
                  )}
                </div>
                <div className="space-y-1">
                  <div className="h-1.5 rounded-full bg-[#ECEFF3] dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#10B981]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[10.5px] font-bold font-mono-tabular text-slate-500 dark:text-slate-400">
                    {done}/{words.length} từ
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Playful Picture Words mini shelf (preserving previous user request!) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white">
            Chạm nghe nhanh hình vui
          </h2>
          <span className="text-[11px] font-semibold text-slate-400">
            Chạm vào thẻ để phát âm
          </span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {QUICK_PICTURE_WORDS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => speakChinese(item.speakText, 0.92)}
              className="bye-card rounded-2xl p-2.5 flex flex-col items-center text-center gap-0.5 hover:border-orange-300 active:scale-[0.96] transition-all cursor-pointer"
            >
              <span className="text-2xl leading-none mb-0.5">{item.emoji}</span>
              <span className="font-hanzi text-base font-extrabold text-[#1F2429] dark:text-white leading-tight">
                {item.hanzi}
              </span>
              <span className="text-[10px] font-bold text-[#EA580C] dark:text-orange-400 leading-tight">
                {item.pinyin}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight flex items-center gap-0.5">
                {item.meaning}
                <Volume2 className="w-2.5 h-2.5 text-orange-400 shrink-0" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
