import { useMemo } from "react";
import {
  ArrowRight,
  BookMarked,
  Clock,
  Crown,
  Headphones,
  Lock,
  Search,
  Sparkles,
  Trophy,
} from "lucide-react";
import pigletAvatarImg from "../assets/images/piglet_avatar_mascot_1797945463812.jpg";
import pigletWritingImg from "../assets/images/piglet_writing_hanzi_1797945465139.jpg";
import pigletListeningImg from "../assets/images/piglet_listening_audio_1797945465358.jpg";
import pigletGrammarImg from "../assets/images/piglet_grammar_laptop_1797945465360.jpg";
import pigletSpeakingImg from "../assets/images/piglet_speaking_study_1797945465459.jpg";
import kidSunnyImg from "../assets/images/kid_sunny_listening_1797945465836.jpg";
import { HSK_LEVELS_META, INITIAL_VOCABULARY } from "../data/hskCurriculum";
import { LISTENING_PASSAGES } from "../data/listening";
import type { RoadmapTrackId } from "../data/roadmapDecks";
import type { LeaderboardResponse } from "../services/communitySync";
import type {
  AppSection,
  HSKLevel,
  LearningProgress,
  StudentVipStatusResponse,
} from "../types/hsk";
import ResilientImage from "./ResilientImage";
import { TrackStationeryThumb } from "./TrackStationeryIcon";

interface HomeDashboardModuleProps {
  displayName: string;
  selectedLevel: HSKLevel;
  maxUnlockedLevel: HSKLevel;
  progress: LearningProgress;
  totalXp: number;
  userLevel: number;
  studyMinutes: number;
  isOwnerAdmin: boolean;
  vipStatus: StudentVipStatusResponse | null;
  vipTierLabel?: string;
  communityData: LeaderboardResponse | null;
  onSelectLevel: (level: HSKLevel) => void;
  onNavigateSection: (section: AppSection, levelOverride?: HSKLevel) => void;
  onOpenRoadmapTrack?: (track: RoadmapTrackId, levelOverride?: HSKLevel) => void;
  onOpenVipModal: () => void;
}

const DAILY_QUOTES = [
  { zh: "每次复习，都是在对抗遗忘。", vi: "Mỗi lần ôn tập, là một lần bạn chiến thắng sự lãng quên." },
  { zh: "千里之行，始于足下。", vi: "Hành trình vạn dặm, bắt đầu từ bước chân đầu tiên." },
  { zh: "天天学习，天天进步。", vi: "Mỗi ngày học một chút, mỗi ngày tiến bộ hơn một chút." },
];

export default function HomeDashboardModule({
  displayName,
  selectedLevel,
  maxUnlockedLevel,
  progress,
  totalXp,
  studyMinutes,
  isOwnerAdmin,
  vipStatus,
  vipTierLabel,
  communityData,
  onSelectLevel,
  onNavigateSection,
  onOpenRoadmapTrack,
  onOpenVipModal,
}: HomeDashboardModuleProps) {
  const quote = useMemo(() => {
    const dayIdx = Math.floor(Date.now() / (24 * 60 * 60 * 1000)) % DAILY_QUOTES.length;
    return DAILY_QUOTES[dayIdx];
  }, []);

  const masteredSet = useMemo(() => new Set(progress.masteredWordIds || []), [progress.masteredWordIds]);
  const writtenSet = useMemo(() => new Set(progress.writtenChars || []), [progress.writtenChars]);
  const listenedSet = useMemo(() => new Set(progress.listenedTrackIds || []), [progress.listenedTrackIds]);

  const currentLvlVocab = useMemo(
    () => INITIAL_VOCABULARY.filter((w) => w.level === selectedLevel),
    [selectedLevel]
  );
  const currentLvlVocabDone = useMemo(
    () => currentLvlVocab.filter((w) => masteredSet.has(w.id)).length,
    [currentLvlVocab, masteredSet]
  );
  const currentLvlPct =
    currentLvlVocab.length > 0
      ? Math.min(100, Math.round((currentLvlVocabDone / currentLvlVocab.length) * 100))
      : 0;

  const totalVocabCount = INITIAL_VOCABULARY.length;
  const totalListeningCount = LISTENING_PASSAGES.length;

  const topLeaderboard = useMemo(() => {
    const rows = communityData?.entries || [];
    if (rows.length > 0) {
      return rows
        .slice()
        .sort((a, b) => b.totalXp - a.totalXp)
        .slice(0, 10);
    }
    return [
      {
        uid: "self",
        displayName,
        inviteCode: "",
        preferredLevel: selectedLevel,
        userLevel: 1,
        levelTitle: "",
        totalXp,
        studyMinutes,
        exercisesCount: 0,
        examsCount: 0,
        isConnected: false,
        isSelf: true,
        updatedAt: "",
      },
    ];
  }, [communityData?.entries, displayName, selectedLevel, totalXp, studyMinutes]);

  const openLevelVocab = (lvl: HSKLevel) => {
    onSelectLevel(lvl);
    if (onOpenRoadmapTrack) {
      onOpenRoadmapTrack("hskWords", lvl);
    } else {
      onNavigateSection("roadmap", lvl);
    }
  };

  const openTrack = (track: RoadmapTrackId) => {
    if (onOpenRoadmapTrack) {
      onOpenRoadmapTrack(track);
    } else {
      onNavigateSection("roadmap");
    }
  };

  const isPaidVip =
    isOwnerAdmin ||
    (vipStatus?.vipTier && vipStatus.vipTier !== "free");

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-7 pb-4">
      {/* Top Greeting Header matching byehsk.org/home */}
      <section className="flex items-start justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border border-[#ECEFF3] dark:border-[#2B3642] bg-[#FFF8F0] shadow-xs shrink-0">
            <ResilientImage
              src={pigletAvatarImg}
              alt="Linh vật Heo Nhỏ học tiếng Trung"
              className="w-full h-full object-cover"
              fallbackTitle="Xin chào"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wider uppercase text-[#EA580C] dark:text-[#FB923C]">
              Xin chào
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2429] dark:text-white tracking-tight truncate">
              {displayName || "Học viên"}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection("profile")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#182028] border border-[#ECEFF3] dark:border-[#29333E] text-xs font-bold text-[#1F2429] dark:text-slate-100 shadow-2xs shrink-0 cursor-pointer hover:border-orange-300 transition-colors"
          title="Xem thành tích & thời gian học"
        >
          <Clock className="w-3.5 h-3.5 text-[#F97316]" />
          <span className="font-mono-tabular">{studyMinutes} phút</span>
        </button>
      </section>

      {/* Motivational Quote */}
      <section className="space-y-0.5 px-0.5">
        <p className="font-hanzi text-lg sm:text-[21px] font-bold text-[#1F2429] dark:text-amber-100 leading-snug">
          {quote.zh}
        </p>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {quote.vi}
        </p>
      </section>

      {/* Continue Learning Card */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1F2429] dark:text-slate-100">
          <BookMarked className="w-4 h-4 text-[#0D9488] dark:text-teal-400" />
          <span>Học tiếp</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection("vocabulary", selectedLevel)}
          className="bye-card w-full rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
        >
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="text-[#2563EB] dark:text-sky-400 font-bold">
                HSK {selectedLevel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {currentLvlVocabDone}/{currentLvlVocab.length} từ vựng
              </span>
            </div>
            <p className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white truncate">
              Từ vựng &amp; Viết chữ Hán HSK {selectedLevel}
            </p>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-700/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3B82F6] dark:bg-sky-400 transition-all duration-300"
                  style={{ width: `${Math.max(currentLvlPct, 6)}%` }}
                />
              </div>
              <span className="text-xs font-bold text-[#2563EB] dark:text-sky-400 font-mono-tabular shrink-0">
                {currentLvlPct}%
              </span>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>
      </section>

      {/* Dark Charcoal Premium / VIP Banner matching byehsk.org */}
      <section className="jade-poster-hero rounded-2xl p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_12px_28px_-14px_rgba(15,23,42,0.55)]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Crown className="w-4 h-4 text-[#F5B841] shrink-0" />
            <span className="text-sm sm:text-base font-extrabold text-[#FCD34D]">
              {isPaidVip
                ? isOwnerAdmin
                  ? "Tài khoản Quản trị · Mở toàn bộ"
                  : `Đang dùng ${vipTierLabel || "VIP"}`
                : "Mở khóa trọn bộ HSK 1–9 VIP"}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {totalVocabCount.toLocaleString("vi-VN")}+ từ vựng · {totalListeningCount} bài nghe · 90 đề thi thử &amp; Lớp học 1-1 cùng Giáo viên AI.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenVipModal}
          className="coral-gold-cta min-h-[42px] px-6 py-2 rounded-xl text-white text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-transform active:scale-[0.98]"
        >
          {isPaidVip ? "Xem quyền lợi" : "Xem gói"}
        </button>
      </section>

      {/* Section: Học tăng tốc HSK (matches video 100%) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white tracking-tight">
            Học tăng tốc HSK
          </h2>
          <button
            type="button"
            onClick={() => onNavigateSection("roadmap")}
            className="text-xs font-bold text-[#2F7D61] dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Xem lộ trình
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => openTrack("sounds52")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Học 52 âm cơ bản</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Thanh mẫu, vận mẫu và thanh điệu qua hình ảnh dễ nhớ.
              </p>
            </div>
            <TrackStationeryThumb trackId="sounds52" alt="Học 52 âm cơ bản Pinyin" />
          </button>

          <button
            type="button"
            onClick={() => openTrack("journey500")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Học 500+ HSK</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Ghi nhớ nhanh 500+ từ vựng thông qua hình ảnh sinh động.
              </p>
            </div>
            <TrackStationeryThumb trackId="journey500" alt="Học 500+ từ vựng HSK qua hình ảnh" />
          </button>

          <button
            type="button"
            onClick={() => openTrack("radicals214")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Học 214 Bộ Thủ</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Chinh phục chữ Hán qua 214 bộ thủ Khang Hy bằng Flashcard.
              </p>
            </div>
            <TrackStationeryThumb trackId="radicals214" alt="Học 214 Bộ Thủ Khang Hy" />
          </button>

          <button
            type="button"
            onClick={() => openTrack("idioms200")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Học 200+ Thành Ngữ</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Thành ngữ thông dụng nhất qua nét vẽ minh họa sinh động.
              </p>
            </div>
            <TrackStationeryThumb trackId="idioms200" alt="Học 200+ Thành Ngữ tiếng Trung" />
          </button>

          <button
            type="button"
            onClick={() => openTrack("wordFamilies")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Từ vựng mở rộng</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Học từ theo nhóm chữ Hán gốc và sơ đồ từ mở rộng liên quan.
              </p>
            </div>
            <TrackStationeryThumb trackId="wordFamilies" alt="Từ vựng mở rộng theo sơ đồ chữ Hán" />
          </button>

          <button
            type="button"
            onClick={() => openTrack("confusingPairs")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>100 cặp nhầm lẫn HSK</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Các cặp nhầm lẫn hay gặp trong đề thi HSK, phân biệt siêu nhanh.
              </p>
            </div>
            <TrackStationeryThumb trackId="confusingPairs" alt="100 cặp nhầm lẫn HSK" />
          </button>
        </div>
      </section>

      {/* Section: Từ vựng HSK 1-9 Grid matching byehsk.org H1-H6 */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white tracking-tight">
            Từ vựng HSK 1–9
          </h2>
          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Chuẩn HSK 3.0 · Chạm để mở
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {HSK_LEVELS_META.map((meta) => {
            const unlocked = meta.level <= maxUnlockedLevel;
            const lvlWords = INITIAL_VOCABULARY.filter((w) => w.level === meta.level);
            const lvlDone = lvlWords.filter((w) => masteredSet.has(w.id)).length;
            return (
              <button
                key={meta.level}
                type="button"
                onClick={() => openLevelVocab(meta.level)}
                className="bye-card rounded-2xl p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-lg sm:text-xl font-extrabold text-[#1F2429] dark:text-white font-mono-tabular leading-tight">
                      H{meta.level}
                    </span>
                    {!unlocked && (
                      <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                    HSK {meta.level} · {lvlDone}/{lvlWords.length}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-[#F97316] group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Section: Tra cứu & Ôn tập */}
      <section className="space-y-3">
        <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white tracking-tight">
          Tra cứu &amp; Ôn tập
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigateSection("lookup")}
            className="bye-card rounded-2xl p-4 flex items-center gap-3.5 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#2F7D61] dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Tra chữ Hán &amp; Dịch đoạn văn</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F97316] shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tra nghĩa từng chữ, bộ thủ, phiên âm và dịch câu Việt–Trung.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection("drills")}
            className="bye-card rounded-2xl p-4 flex items-center gap-3.5 text-left hover:border-emerald-300 dark:hover:border-emerald-500/60 transition-all cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#059669] dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white flex items-center gap-1.5">
                <span>Tự điền &amp; Phản xạ 4 chiều</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ôn tập sâu theo HSK {selectedLevel} với chế độ gõ Pinyin, Hán tự và nghĩa.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Section: Kỹ năng Thực chiến theo HSK (Iconic big watercolor piglet cards!) */}
      <section className="space-y-3">
        <h2 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white tracking-tight">
          Kỹ năng Thực chiến theo HSK
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigateSection("writing")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-4 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-[#FFF9F0] border border-[#F0EAE0] dark:border-[#2C3742] shrink-0">
              <ResilientImage
                src={pigletWritingImg}
                alt="Heo Nhỏ luyện viết Hán tự"
                className="w-full h-full object-cover"
                fallbackTitle="Viết Hán tự"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1F2429] dark:text-white flex items-center justify-between gap-2">
                <span>Luyện viết Hán tự</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F97316] shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Xem thứ tự nét, tô theo và tự viết theo chuẩn HSK 1–9.
              </p>
              <p className="text-[11px] font-bold text-[#2563EB] dark:text-sky-400 font-mono-tabular pt-1">
                Đã viết: {writtenSet.size} chữ
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection("listening")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-4 text-left hover:border-teal-300 dark:hover:border-teal-500/60 transition-all cursor-pointer group"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-[#F0FAF7] border border-[#E1F0EC] dark:border-[#2C3742] shrink-0">
              <ResilientImage
                src={pigletListeningImg}
                alt="Heo Nhỏ đeo tai nghe luyện nghe viết"
                className="w-full h-full object-cover"
                fallbackTitle="Luyện nghe"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1F2429] dark:text-white flex items-center justify-between gap-2">
                <span>Luyện nghe viết &amp; Audio</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Nghe hội thoại dài ≥ 2 phút kèm trắc nghiệm và chép chính tả.
              </p>
              <p className="text-[11px] font-bold text-[#0D9488] dark:text-teal-400 font-mono-tabular pt-1">
                Đã nghe: {listenedSet.size}/{totalListeningCount} bài
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection("vocabulary")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-4 text-left hover:border-amber-300 dark:hover:border-amber-500/60 transition-all cursor-pointer group"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-[#FFF8F2] border border-[#F0E6DC] dark:border-[#2C3742] shrink-0">
              <ResilientImage
                src={pigletGrammarImg}
                alt="Heo Nhỏ học từ vựng và ngữ pháp trên bàn"
                className="w-full h-full object-cover"
                fallbackTitle="Từ vựng & Ngữ pháp"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1F2429] dark:text-white flex items-center justify-between gap-2">
                <span>Từ vựng &amp; Ngữ pháp HSK 3.0</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Học từ kèm ví dụ, bộ thủ, phiên âm và bảng luyện viết song song.
              </p>
              <p className="text-[11px] font-bold text-[#D97706] dark:text-amber-400 font-mono-tabular pt-1">
                Đã thuộc: {masteredSet.size}/{totalVocabCount} từ
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection("speaking")}
            className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-4 text-left hover:border-sky-300 dark:hover:border-sky-500/60 transition-all cursor-pointer group"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-[#F0F7FD] border border-[#DCEAF7] dark:border-[#2C3742] shrink-0">
              <ResilientImage
                src={pigletSpeakingImg}
                alt="Heo Nhỏ tập nói và shadowing giao tiếp"
                className="w-full h-full object-cover"
                fallbackTitle="Tập nói"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1F2429] dark:text-white flex items-center justify-between gap-2">
                <span>Shadowing &amp; Tập nói</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 shrink-0" />
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Nghe, nhại lại và đọc vào micro để được chấm chuẩn 4 thanh điệu.
              </p>
              <p className="text-[11px] font-bold text-[#2563EB] dark:text-sky-400 font-mono-tabular pt-1">
                Đã nói: {(progress.spokenItemIds || []).length} lượt
              </p>
            </div>
          </button>
        </div>

        {/* Featured Listening Story Card using sunny watercolor illustration */}
        <button
          type="button"
          onClick={() => onNavigateSection("listening")}
          className="bye-card w-full rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-4 text-left hover:border-orange-300 dark:hover:border-orange-500/60 transition-all cursor-pointer group"
        >
          <div className="w-full sm:w-44 h-32 sm:h-28 rounded-2xl overflow-hidden bg-[#FBF9F2] border border-[#ECE7DA] dark:border-[#2C3742] shrink-0">
            <ResilientImage
              src={kidSunnyImg}
              alt="Bé gái vui vẻ dưới nắng vàng luyện nghe tiếng Trung hằng ngày"
              className="w-full h-full object-cover"
              fallbackTitle="Nghe giao tiếp hằng ngày"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#0D9488] dark:text-teal-400">
              <Headphones className="w-3.5 h-3.5 shrink-0" />
              <span>Chuyên mục Luyện Nghe HSK 1–9</span>
            </div>
            <h3 className="text-base font-extrabold text-[#1F2429] dark:text-white flex items-center justify-between gap-2">
              <span>Giao tiếp đời sống qua tranh minh họa</span>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F97316] shrink-0" />
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Chạm nghe tốc độ chậm 0.75x, chuẩn 1x, bật/tắt Pinyin &amp; nghĩa tiếng Việt linh hoạt.
            </p>
          </div>
        </button>
      </section>

      {/* Section: Bảng xếp hạng Top 10 (Real community data!) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-extrabold text-[#1F2429] dark:text-white flex items-center gap-2 tracking-wide">
            <Trophy className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
            <span>Bảng xếp hạng Top 10</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigateSection("profile")}
            className="text-xs font-semibold text-[#2F7D61] dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>

        <div className="bye-card rounded-2xl overflow-hidden divide-y divide-[#F0F2F5] dark:divide-[#26303B]">
          {topLeaderboard.map((entry, idx) => {
            const rank = idx + 1;
            const rankBg =
              rank === 1
                ? "bg-[#F59E0B] text-white"
                : rank === 2
                  ? "bg-[#94A3B8] text-white"
                  : rank === 3
                    ? "bg-[#D97706]/85 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300";
            return (
              <div
                key={entry.uid || `rank-${rank}`}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  entry.isSelf ? "bg-emerald-50/65 dark:bg-emerald-950/25" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-extrabold font-mono-tabular flex items-center justify-center shrink-0 ${rankBg}`}
                  >
                    {rank}
                  </span>
                  <span className="text-sm font-bold text-[#1F2429] dark:text-slate-100 truncate">
                    {entry.displayName}
                    {entry.isSelf ? " (Bạn)" : ""}
                  </span>
                </div>
                <span className="text-xs font-bold font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                  {entry.totalXp.toLocaleString("vi-VN")} <span className="text-[10px] font-medium">XP</span>
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
