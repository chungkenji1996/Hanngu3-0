import { AlertCircle, ExternalLink, RotateCcw, X } from "lucide-react";

interface MicErrorBannerProps {
  error: string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
  disabled?: boolean;
  className?: string;
}

export default function MicErrorBanner({
  error,
  onRetry,
  onDismiss,
  disabled = false,
  className = "",
}: MicErrorBannerProps) {
  if (!error) return null;

  const showOpenTabLink =
    typeof window !== "undefined" &&
    error.includes("tab mới");

  return (
    <div
      className={`bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/70 text-red-900 dark:text-red-200 text-xs px-3.5 py-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left ${className}`}
    >
      <div className="flex items-start gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
        <span className="leading-relaxed">{error}</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {showOpenTabLink && (
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md"
          >
            <ExternalLink className="w-3 h-3" />
            Mở ở tab mới
          </a>
        )}

        {onRetry && (
          <button
            type="button"
            disabled={disabled}
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 hover:bg-red-100/60 dark:hover:bg-red-950/50 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3 h-3" />
            Thử lại
          </button>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo lỗi micro"
            className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white hover:bg-red-100/60 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Đóng</span>
          </button>
        )}
      </div>
    </div>
  );
}
