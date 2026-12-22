import { X, RotateCcw, Upload, UserCircle } from "lucide-react";
import { DIALOGUE_SCENARIOS, HSK_LEVELS_META } from "../data/hskCurriculum";
import { LISTENING_PASSAGES } from "../data/listening";
import { LearningProgress, VocabWord } from "../types/hsk";

interface ProgressModalProps {
  open: boolean;
  onClose: () => void;
  progress: LearningProgress;
  words: VocabWord[];
  onResetProgress: () => void;
  userLabel?: string;
  hasLegacyData?: boolean;
  onImportLegacyData?: () => void;
  onOpenProfile?: () => void;
}

export default function ProgressModal({
  open,
  onClose,
  progress,
  words,
  onResetProgress,
  userLabel,
  hasLegacyData,
  onImportLegacyData,
  onOpenProfile,
}: ProgressModalProps) {
  if (!open) return null;

  const accuracy =
    progress.drillTotal > 0
      ? Math.round((progress.drillCorrect / progress.drillTotal) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 dark:bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-modal-title"
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-3xl w-full px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 space-y-4 sm:space-y-6 shadow-xl max-h-[88vh] overflow-y-auto transition-colors"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-1" />
        <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 id="progress-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Tiến độ học tập HSK 3.0
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {userLabel
                ? `Hồ sơ tài khoản: ${userLabel} · Đồng bộ đám mây`
                : "Tổng hợp kết quả học từ vựng, luyện viết chữ Hán, tự điền, tập nói, luyện nghe và đối thoại."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hasLegacyData && onImportLegacyData && (
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Phát hiện dữ liệu học cũ trên trình duyệt này
              </p>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Bạn có thể gộp tiến độ học trước khi đăng nhập vào tài khoản hiện tại.
              </p>
            </div>
            <button
              type="button"
              onClick={onImportLegacyData}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Nhập vào tài khoản này
            </button>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Từ đã thuộc</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {progress.masteredWordIds.length}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/{words.length}</span>
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Chữ Hán đã viết</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-red-700 dark:text-red-400 mt-1">
              {progress.writtenChars.length}
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Độ chính xác tự điền</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
              {accuracy}%
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Câu đã tập nói</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {(progress.spokenItemIds || []).length}
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Bài nghe đã xong</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {(progress.listenedTrackIds || []).length}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/{LISTENING_PASSAGES.length}</span>
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Hội thoại đã luyện</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {progress.dialogueCompletedIds.length}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/{DIALOGUE_SCENARIOS.length}</span>
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Đề kiểm tra đã làm</p>
            <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-red-700 dark:text-red-400 mt-1">
              {Object.keys(progress.examAttempts || {}).length}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/90</span>
            </p>
          </div>
        </div>

        {/* Breakdown across HSK 1-9 */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Phân bố từ vựng theo 9 cấp độ HSK 3.0
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {HSK_LEVELS_META.map((meta) => {
              const lvlWords = words.filter((w) => w.level === meta.level);
              const mastered = lvlWords.filter((w) =>
                progress.masteredWordIds.includes(w.id)
              ).length;
              const pct = lvlWords.length > 0 ? Math.round((mastered / lvlWords.length) * 100) : 0;

              return (
                <div
                  key={meta.level}
                  className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3 sm:gap-4 text-xs bg-white dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      HSK {meta.level}
                    </span>
                    <span className="text-slate-400 dark:text-slate-600 mx-1.5">·</span>
                    <span className="text-slate-600 dark:text-slate-400">{meta.stage}</span>
                  </div>
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    <div className="w-20 sm:w-28 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-700 dark:bg-red-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300 w-16 text-right">
                      {mastered}/{lvlWords.length} từ
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onResetProgress}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại tiến độ
          </button>
          <div className="flex items-center gap-2">
            {onOpenProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-lg cursor-pointer"
              >
                <UserCircle className="w-3.5 h-3.5" />
                Hồ sơ cá nhân
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
