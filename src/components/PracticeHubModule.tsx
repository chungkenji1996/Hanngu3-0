import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import pigletWritingImg from "../assets/images/piglet_writing_hanzi_1797945465139.jpg";
import pigletListeningImg from "../assets/images/piglet_listening_audio_1797945465358.jpg";
import pigletGrammarImg from "../assets/images/piglet_grammar_laptop_1797945465360.jpg";
import pigletSpeakingImg from "../assets/images/piglet_speaking_study_1797945465459.jpg";
import kidSunnyImg from "../assets/images/kid_sunny_listening_1797945465836.jpg";
import { EXAMS_PER_LEVEL } from "../data/examGenerator";
import { DIALOGUE_SCENARIOS, INITIAL_VOCABULARY } from "../data/hskCurriculum";
import { LISTENING_PASSAGES } from "../data/listening";
import type { AppSection, HSKLevel, LearningProgress } from "../types/hsk";
import ResilientImage from "./ResilientImage";

interface PracticeHubModuleProps {
  selectedLevel: HSKLevel;
  progress: LearningProgress;
  onNavigateSection: (section: AppSection, levelOverride?: HSKLevel) => void;
}

export default function PracticeHubModule({
  selectedLevel,
  progress,
  onNavigateSection,
}: PracticeHubModuleProps) {
  const stats = useMemo(() => {
    const attempts = Object.values(progress.examAttempts || {});
    let passedExams = 0;
    for (const a of attempts) {
      if (a.totalQuestions > 0 && Math.round((a.bestScore / a.totalQuestions) * 100) >= 60) {
        passedExams += 1;
      }
    }
    const drillTotal = progress.drillTotal || 0;
    const drillCorrect = progress.drillCorrect || 0;
    const drillPct = drillTotal > 0 ? Math.round((drillCorrect / drillTotal) * 100) : 0;
    return {
      passedExams,
      totalExams: EXAMS_PER_LEVEL * 9,
      drillCorrect,
      drillTotal,
      drillPct,
      spokenCount: (progress.spokenItemIds || []).length,
      listenedCount: (progress.listenedTrackIds || []).length,
      writtenCount: (progress.writtenChars || []).length,
      dialogueCount: (progress.dialogueCompletedIds || []).length,
    };
  }, [progress]);

  const specialties: Array<{
    id: string;
    hanzi: string;
    title: string;
    subtitle: string;
    metric: string;
    pct: number;
    accentBg: string;
    accentText: string;
    image?: string;
    imageAlt?: string;
    section: AppSection;
  }> = [
    {
      id: "writing",
      hanzi: "写",
      title: "Thử thách viết Hanzi",
      subtitle: "Nhớ mặt chữ và luyện viết bút thuận theo từng cấp độ HSK.",
      metric: `${stats.writtenCount} chữ đã viết`,
      pct: Math.min(100, Math.round((stats.writtenCount / 150) * 100)),
      accentBg: "bg-[#FFF7ED]",
      accentText: "text-[#EA580C]",
      image: pigletWritingImg,
      imageAlt: "Heo Nhỏ luyện viết chữ Hán",
      section: "writing",
    },
    {
      id: "listening",
      hanzi: "听",
      title: "Luyện nghe & Chép chính tả",
      subtitle: "Nghe hội thoại ≥ 2 phút, làm trắc nghiệm và gõ Pinyin.",
      metric: `${stats.listenedCount}/${LISTENING_PASSAGES.length} bài nghe`,
      pct: Math.min(100, Math.round((stats.listenedCount / Math.max(1, LISTENING_PASSAGES.length)) * 100)),
      accentBg: "bg-[#F0FAF7]",
      accentText: "text-[#0D9488]",
      image: pigletListeningImg,
      imageAlt: "Heo Nhỏ luyện nghe audio",
      section: "listening",
    },
    {
      id: "speaking",
      hanzi: "说",
      title: "Shadowing & Tập nói Micro",
      subtitle: "Đọc to từng câu mẫu để chấm điểm và sửa lỗi 4 thanh điệu.",
      metric: `${stats.spokenCount} lượt tập nói`,
      pct: Math.min(100, Math.round((stats.spokenCount / 50) * 100)),
      accentBg: "bg-[#F0F7FD]",
      accentText: "text-[#2563EB]",
      image: pigletSpeakingImg,
      imageAlt: "Heo Nhỏ tập nói và đọc flashcard",
      section: "speaking",
    },
    {
      id: "dialogue",
      hanzi: "对",
      title: "Giao tiếp & Đóng vai thực tế",
      subtitle: "Thực hành đối thoại tình huống và trò chuyện lớp 1-1.",
      metric: `${stats.dialogueCount}/${DIALOGUE_SCENARIOS.length} tình huống`,
      pct: Math.min(100, Math.round((stats.dialogueCount / Math.max(1, DIALOGUE_SCENARIOS.length)) * 100)),
      accentBg: "bg-[#FBF9F2]",
      accentText: "text-[#D97706]",
      image: kidSunnyImg,
      imageAlt: "Bé gái thực hành giao tiếp tiếng Trung",
      section: "dialogue",
    },
    {
      id: "vocab",
      hanzi: "词",
      title: "Ôn từ vựng & Ngữ pháp HSK 3.0",
      subtitle: "Lật thẻ, xem ví dụ thực tế và kiểm tra nhớ mặt chữ.",
      metric: `${(progress.masteredWordIds || []).length}/${INITIAL_VOCABULARY.length} từ`,
      pct: Math.min(
        100,
        Math.round(((progress.masteredWordIds || []).length / Math.max(1, INITIAL_VOCABULARY.length)) * 100)
      ),
      accentBg: "bg-[#FFF8F2]",
      accentText: "text-[#EA580C]",
      image: pigletGrammarImg,
      imageAlt: "Heo Nhỏ học từ vựng và ngữ pháp",
      section: "vocabulary",
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-4">
      <section className="pt-1 space-y-1">
        <h2 className="text-2xl sm:text-[28px] font-extrabold text-[#1F2429] dark:text-white tracking-tight">
          Lộ trình Quiz &amp; Luyện tập
        </h2>
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Chọn cấp độ và chinh phục từng bộ đề · Đang ở HSK {selectedLevel}
        </p>
      </section>

      {/* Main Quiz / Exam Modes matching byehsk.org/quiz */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateSection("exam", selectedLevel)}
          className="bye-card rounded-2xl p-4 sm:p-5 flex items-center gap-4 text-left hover:border-orange-300 transition-all cursor-pointer group"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#EEF4FB] dark:bg-[#192533] border border-[#D4E2F2] dark:border-[#2C3F54] flex items-center justify-center shrink-0">
            <span className="text-lg font-extrabold font-mono-tabular text-[#1D4ED8] dark:text-sky-300">
              HSK
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1F2429] dark:text-white">
                Bộ đề thi chuẩn HSK 1–9
              </h3>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F97316] shrink-0" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              9 cấp độ × 10 đề chuẩn 60 câu đủ 6 kỹ năng thực chiến.
            </p>
            <div className="flex items-center gap-2.5 pt-0.5">
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-700/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3B82F6]"
                  style={{
                    width: `${Math.max(
                      stats.passedExams > 0 ? 5 : 0,
                      Math.round((stats.passedExams / Math.max(1, stats.totalExams)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <span className="text-[11px] font-bold text-[#2563EB] dark:text-sky-400 font-mono-tabular shrink-0">
                {stats.passedExams}/{stats.totalExams} đề
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("drills", selectedLevel)}
          className="bye-card rounded-2xl p-4 sm:p-5 flex items-center gap-4 text-left hover:border-orange-300 transition-all cursor-pointer group"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#FFF8E6] dark:bg-[#2A2315] border border-[#F5E0A3] dark:border-amber-800/60 flex items-center justify-center shrink-0">
            <span className="text-lg font-extrabold font-mono-tabular text-[#D97706] dark:text-amber-300">
              4D
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1F2429] dark:text-white">
                Tự điền &amp; Phản xạ nhanh
              </h3>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F97316] shrink-0" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nhìn nghĩa gõ Hán tự, nghe Pinyin đoán nghĩa theo HSK {selectedLevel}.
            </p>
            <div className="flex items-center gap-2.5 pt-0.5">
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-700/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#F97316]"
                  style={{ width: `${stats.drillPct}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-[#EA580C] dark:text-orange-300 font-mono-tabular shrink-0">
                {stats.drillTotal > 0 ? `${stats.drillPct}%` : "Mới"}
              </span>
            </div>
          </div>
        </button>
      </section>

      {/* Specialty Practice Cards */}
      <section className="space-y-3">
        <h3 className="text-base sm:text-lg font-extrabold text-[#1F2429] dark:text-white">
          Chuyên đề luyện tập
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {specialties.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateSection(item.section, selectedLevel)}
              className="bye-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-4 text-left hover:border-orange-300 transition-all cursor-pointer group"
            >
              {item.image ? (
                <div
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-[#EAECEF] dark:border-[#2C3742] shrink-0 ${item.accentBg}`}
                >
                  <ResilientImage
                    src={item.image}
                    alt={item.imageAlt || item.title}
                    className="w-full h-full object-cover"
                    fallbackTitle={item.hanzi}
                  />
                </div>
              ) : (
                <div
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center shrink-0 ${item.accentBg}`}
                >
                  <span className={`font-hanzi text-3xl font-extrabold ${item.accentText}`}>
                    {item.hanzi}
                  </span>
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm sm:text-[15px] font-extrabold text-[#1F2429] dark:text-white">
                    {item.title}
                  </h4>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F97316] shrink-0 mt-0.5" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {item.subtitle}
                </p>
                <div className="pt-1 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700/70 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#3B82F6] transition-all duration-300"
                      style={{ width: `${Math.max(item.pct, item.pct > 0 ? 5 : 0)}%` }}
                    />
                  </div>
                  <p className="text-[10.5px] font-bold text-[#2563EB] dark:text-sky-400 font-mono-tabular">
                    {item.metric}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
