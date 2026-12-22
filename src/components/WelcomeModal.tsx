import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Compass,
  GraduationCap,
  Mic,
  PenTool,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import type { AppSection } from "../types/hsk";
import pigletAvatarImg from "../assets/images/piglet_avatar_mascot_1797945463812.jpg";
import { speakChinese, stopChineseSpeech, unlockChineseAudio } from "../utils/chineseHelpers";

interface WelcomeModalProps {
  open: boolean;
  userName?: string | null;
  onStart: () => void;
  onClose: () => void;
  onNavigateSection?: (section: AppSection) => void;
}

interface RoadmapStage {
  id: string;
  step: string;
  title: string;
  teaser: string;
  curiositySecret: string;
  actionLabel: string;
  section: AppSection;
  accentClass: string;
  badgeBgClass: string;
  icon: typeof Volume2;
}

const ROADMAP_STAGES: RoadmapStage[] = [
  {
    id: "writing",
    step: "Màn hình chính",
    title: "Luyện viết chữ Hán",
    teaser: "Tự tay viết từng nét chuẩn như thầy đồ",
    curiositySecret:
      "Bí mật nhớ lâu gấp 5 lần: khi tay bạn viết theo đúng thứ tự nét, não sẽ tự chụp hình chữ Hán thay vì học vẹt!",
    actionLabel: "Mở bảng luyện viết",
    section: "writing",
    accentClass: "text-rose-600 dark:text-rose-400",
    badgeBgClass: "bg-rose-100 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/70",
    icon: PenTool,
  },
  {
    id: "vocab",
    step: "Chặng 2",
    title: "Phép màu Chiết tự",
    teaser: "Nhớ chữ Hán bằng chuyện vui, không chép phạt",
    curiositySecret:
      "Thử nghĩ xem: chữ 休 là ‘người dựa gốc cây nghỉ ngơi’, chữ 好 là ‘mẹ có con là tốt đẹp’ — nhìn một lần là nhớ cả đời!",
    actionLabel: "Khám phá từ vựng",
    section: "vocabulary",
    accentClass: "text-amber-700 dark:text-amber-400",
    badgeBgClass: "bg-amber-100 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/70",
    icon: BookOpen,
  },
  {
    id: "speak",
    step: "Chặng 3",
    title: "Thử thách Micro",
    teaser: "Đọc 1 câu là biết ngay thanh điệu chuẩn cỡ nào",
    curiositySecret:
      "Đố bạn đọc thử câu tiếng Trung đầu tiên vào micro — xem giọng bạn giống người bản xứ đến đâu!",
    actionLabel: "Thử giọng ngay",
    section: "speaking",
    accentClass: "text-emerald-700 dark:text-emerald-400",
    badgeBgClass: "bg-emerald-100 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70",
    icon: Mic,
  },
  {
    id: "class",
    step: "Chặng 4",
    title: "Lớp học thực chiến 1-1",
    teaser: "Trò chuyện tự nhiên, vui như ngồi với bạn bè",
    curiositySecret:
      "Bắt đầu từ tiếng Việt vẫn trò chuyện được ngay — kết thúc mỗi buổi tự lưu sổ tay để buổi sau học tiếp liền mạch!",
    actionLabel: "Vào lớp xem thử",
    section: "teachers",
    accentClass: "text-indigo-700 dark:text-indigo-400",
    badgeBgClass: "bg-indigo-100 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/70",
    icon: GraduationCap,
  },
];

const WELCOME_GREETING_TEXT = "你好，欢迎你来学中文！";

export default function WelcomeModal({
  open,
  userName,
  onStart,
  onClose,
  onNavigateSection,
}: WelcomeModalProps) {
  const [visible, setVisible] = useState(false);
  const [activeStageId, setActiveStageId] = useState<string>("writing");
  const [heardSample, setHeardSample] = useState(false);
  const hasAutoPlayedRef = useRef(false);
  const userTriggeredPlayRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      hasAutoPlayedRef.current = false;
      userTriggeredPlayRef.current = false;
      return;
    }

    const raf = window.requestAnimationFrame(() => setVisible(true));

    // Attempt automatic greeting playback as soon as the welcome modal opens
    let playTimer: number | null = null;
    if (!hasAutoPlayedRef.current) {
      hasAutoPlayedRef.current = true;
      playTimer = window.setTimeout(() => {
        setHeardSample(true);
        speakChinese(WELCOME_GREETING_TEXT, 0.92);
      }, 220);
    }

    // If browser autoplay policy blocked the ungesture playback, replay once on the first interaction inside the modal
    let gestureRetryDone = false;
    const handleFirstGesture = () => {
      if (gestureRetryDone || userTriggeredPlayRef.current) return;
      gestureRetryDone = true;
      unlockChineseAudio();
      setHeardSample(true);
      speakChinese(WELCOME_GREETING_TEXT, 0.92);
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
    window.addEventListener("pointerdown", handleFirstGesture, { once: true });
    window.addEventListener("keydown", handleFirstGesture, { once: true });

    return () => {
      window.cancelAnimationFrame(raf);
      if (playTimer !== null) window.clearTimeout(playTimer);
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
  }, [open]);

  if (!open) return null;

  const trimmedName = (userName || "").trim();
  const displayName =
    trimmedName && !/@/.test(trimmedName) ? trimmedName.split(/\s+/).slice(-1)[0] : "";

  const activeStage =
    ROADMAP_STAGES.find((s) => s.id === activeStageId) || ROADMAP_STAGES[0];

  const handlePlaySample = () => {
    userTriggeredPlayRef.current = true;
    setHeardSample(true);
    unlockChineseAudio();
    speakChinese(WELCOME_GREETING_TEXT, 0.92);
  };

  const handleCloseModal = () => {
    stopChineseSpeech();
    onClose();
  };

  const handleJump = (section: AppSection) => {
    if (onNavigateSection) {
      onNavigateSection(section);
      onClose();
    } else {
      onStart();
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-stone-950/65 backdrop-blur-xs transition-opacity duration-200 overflow-y-auto ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      onClick={handleCloseModal}
    >
      <div
        className={`relative w-full max-w-[580px] my-auto rounded-[28px] border border-[#ECEFF3] dark:border-slate-700/80 bg-[#FFFFFF] dark:bg-[#182028] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden transition-all duration-300 ${
          visible ? "scale-100 translate-y-0" : "scale-95 translate-y-3"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle warm paper watercolor aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -left-16 w-52 h-52 rounded-full bg-orange-200/40 dark:bg-orange-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -right-16 w-52 h-52 rounded-full bg-amber-200/35 dark:bg-amber-500/10 blur-3xl"
        />

        {/* Close */}
        <button
          type="button"
          onClick={handleCloseModal}
          aria-label="Đóng tổng quan lộ trình"
          className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#ECEFF3] dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative px-5 sm:px-7 pt-6 pb-6 space-y-4">
          {/* Header greeting + Piglet Mascot */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 pr-6">
            <div className="relative w-18 h-18 shrink-0 mx-auto sm:mx-0">
              <Sparkles
                aria-hidden="true"
                className="absolute -top-1 -right-1 z-10 w-4 h-4 text-orange-500 animate-bounce"
              />
              <img
                src={pigletAvatarImg}
                alt="Bạn heo học tiếng Trung"
                className="w-18 h-18 rounded-2xl object-cover border-2 border-orange-200 dark:border-orange-500/40 shadow-sm bg-orange-50"
              />
            </div>

            <div className="space-y-1 text-center sm:text-left min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-orange-600 dark:text-orange-400">
                <Compass className="w-3.5 h-3.5 icon-fun-compass" />
                <span>Chào mừng đến lớp học vui</span>
              </div>
              <h2
                id="welcome-modal-title"
                className="text-lg sm:text-[21px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug"
              >
                {displayName
                  ? `Chào ${displayName} đến với Hán Ngữ HSK 3.0!`
                  : "Chào bạn đến với Hán Ngữ HSK 3.0!"}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Chọn thử từng chặng bên dưới để khám phá từ cơ bản đến khi nói tiếng Trung tự nhiên mỗi ngày.
              </p>
            </div>
          </div>

          {/* Interactive 4-stage curiosity roadmap */}
          <div className="grid grid-cols-2 gap-2.5">
            {ROADMAP_STAGES.map((stage) => {
              const Icon = stage.icon;
              const isSelected = stage.id === activeStage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveStageId(stage.id)}
                  className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                    isSelected
                      ? "border-orange-400 bg-orange-50/75 dark:bg-orange-500/12 shadow-sm ring-2 ring-orange-200/70 dark:ring-orange-500/30"
                      : "border-[#ECEFF3] dark:border-slate-700/80 bg-[#F7F8FA] dark:bg-slate-800/50 hover:border-orange-300 dark:hover:border-orange-500/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-xl border ${stage.badgeBgClass} ${stage.accentClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {stage.step}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white leading-tight">
                    {stage.title}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug line-clamp-2">
                    {stage.teaser}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active stage curiosity teaser box */}
          <div className="rounded-2xl border border-[#F2E0A8] dark:border-amber-500/25 bg-[#FFF9E6] dark:bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-1 min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                {activeStage.step} · {activeStage.title}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeStage.curiositySecret}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleJump(activeStage.section)}
              className="min-h-[34px] px-3.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-[11.5px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>{activeStage.actionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Playable 1-tap voice curiosity teaser */}
          <div className="rounded-2xl border border-[#ECEFF3] dark:border-slate-700 bg-[#F7F8FA] dark:bg-slate-800/60 px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                Lời chào mở đầu (tự phát khi mở ứng dụng):
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                你好，欢迎你来学中文！{" "}
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  (Nǐ hǎo, huānyíng!)
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={handlePlaySample}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                heardSample
                  ? "bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/35"
                  : "bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/35"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 icon-fun-pulse" />
              <span>{heardSample ? "Nghe lại" : "Nghe thử"}</span>
            </button>
          </div>

          {/* Primary CTA straight into Trang chủ + quick link to Bài học */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onStart}
              className="flex-1 min-h-[46px] rounded-full coral-gold-cta text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98]"
            >
              <span>Vào Trang chủ học ngay!</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleJump("roadmap")}
              className="min-h-[46px] px-4 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#ECEFF3] dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-orange-500 icon-fun-compass" />
              <span>Xem Lộ trình</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
