import { Award, Lock } from "lucide-react";
import { HSKLevel } from "../types/hsk";
import { LEVEL_UP_PASS_PERCENT } from "../utils/levelSystem";

interface LockedPreviewBannerProps {
  lockedLevel: HSKLevel;
  maxUnlockedLevel: HSKLevel;
  featureDescription?: string;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  compact?: boolean;
}

export default function LockedPreviewBanner({
  lockedLevel,
  maxUnlockedLevel,
  featureDescription = "học và luyện tập",
  onOpenLevelUpExam,
  compact = false,
}: LockedPreviewBannerProps) {
  return (
    <div
      role="status"
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/70 text-amber-950 dark:text-amber-200 shadow-xs ${
        compact ? "px-3.5 py-2.5 text-[11px]" : "px-4 py-3 text-xs"
      }`}
    >
      <div className="flex items-start sm:items-center gap-2 min-w-0">
        <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
        <span className="leading-relaxed">
          <strong>Chế độ chỉ xem trước (HSK {lockedLevel} đang khóa).</strong> Bạn
          có thể xem nội dung, nhưng chưa thể {featureDescription} khi chưa vượt
          qua{" "}
          <strong>
            Bài test lên cấp HSK {maxUnlockedLevel} (≥ {LEVEL_UP_PASS_PERCENT}%)
          </strong>
          .
        </span>
      </div>

      {onOpenLevelUpExam && (
        <button
          type="button"
          onClick={() => onOpenLevelUpExam(maxUnlockedLevel)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
        >
          <Award className="w-3.5 h-3.5" />
          <span>Thi lên cấp HSK {maxUnlockedLevel}</span>
        </button>
      )}
    </div>
  );
}
