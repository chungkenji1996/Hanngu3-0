import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Play,
  RotateCcw,
  Square,
  Volume2,
  Wrench,
  XCircle,
} from "lucide-react";
import { SpeakingEvaluation } from "../types/hsk";
import { playRecordedAudio, resetAiTtsCooldown, speakChinese } from "../utils/chineseHelpers";

interface PronunciationCorrectionPanelProps {
  targetHanzi: string;
  targetPinyin: string;
  evaluation: SpeakingEvaluation;
  onRetry: () => void;
  onNext?: () => void;
  nextLabel?: string;
}

export default function PronunciationCorrectionPanel({
  targetHanzi,
  targetPinyin,
  evaluation,
  onRetry,
  onNext,
  nextLabel = "Câu tiếp theo",
}: PronunciationCorrectionPanelProps) {
  const [playingSelfRate, setPlayingSelfRate] = useState<number | null>(null);
  const [selfAudioError, setSelfAudioError] = useState<string | null>(null);
  const stopSelfAudioRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setSelfAudioError(null);
    return () => {
      if (stopSelfAudioRef.current) {
        stopSelfAudioRef.current();
        stopSelfAudioRef.current = null;
      }
    };
  }, [evaluation.userAudioDataUrl]);

  const handleToggleSelfAudio = (rate: number) => {
    const audioUrl = evaluation.userAudioDataUrl;
    if (!audioUrl) return;
    setSelfAudioError(null);
    if (playingSelfRate === rate && stopSelfAudioRef.current) {
      stopSelfAudioRef.current();
      stopSelfAudioRef.current = null;
      setPlayingSelfRate(null);
      return;
    }
    stopSelfAudioRef.current = playRecordedAudio(
      audioUrl,
      rate,
      (playing) => {
        setPlayingSelfRate(playing ? rate : null);
        if (!playing) {
          stopSelfAudioRef.current = null;
        }
      },
      (errMsg) => {
        setSelfAudioError(errMsg);
      }
    );
  };

  const charComparisons = Array.isArray(evaluation?.charComparisons)
    ? evaluation.charComparisons
    : [];
  const wrongCharsFromComparison = charComparisons.filter(
    (c) => c && c.status !== "match"
  );
  const charCorrections = Array.isArray(evaluation?.charCorrections)
    ? evaluation.charCorrections
    : [];
  const toneTips = Array.isArray(evaluation?.toneTips)
    ? evaluation.toneTips
    : [];
  const safeScore = Number.isFinite(Number(evaluation?.accuracyScore))
    ? Math.max(0, Math.min(100, Math.round(Number(evaluation.accuracyScore))))
    : 0;
  const hasErrors =
    evaluation.status !== "excellent" ||
    wrongCharsFromComparison.length > 0 ||
    charCorrections.length > 0 ||
    safeScore < 85;

  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
        evaluation.status === "excellent"
          ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100"
          : evaluation.status === "good"
            ? "bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100"
            : "bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800 text-red-950 dark:text-red-100"
      }`}
    >
      {/* Status Header & Retry */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {evaluation.status === "excellent" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          ) : evaluation.status === "good" ? (
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
          ) : (
            <XCircle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0" />
          )}
          <div>
            <p className="text-sm font-bold">
              {evaluation.status === "excellent"
                ? "Phát âm chuẩn xác!"
                : evaluation.status === "good"
                  ? "Khá tốt — Có thể tinh chỉnh nhẹ thanh điệu / âm vị"
                  : "Chưa chuẩn — Xem mục sửa phát âm bên dưới"}
            </p>
            <p className="text-xs opacity-80">
              {evaluation.evaluationSource === "browser_asr"
                ? "Chế độ ngoại tuyến · Nhận diện giọng trình duyệt (khi hết hạn mức AI miễn phí)"
                : evaluation.evaluationSource === "offline_dsp"
                  ? "Chế độ ngoại tuyến · Phân tích sóng âm & nhịp thanh điệu trên thiết bị"
                  : "Đánh giá trực tiếp thanh mẫu, vận mẫu & thanh điệu tiếng Trung Phổ Thông"}
            </p>
            {(evaluation.evaluationSource === "browser_asr" ||
              evaluation.evaluationSource === "offline_dsp") && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  Hoạt động miễn phí không cần hạn mức AI
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetAiTtsCooldown();
                    onRetry();
                  }}
                  className="text-[10px] font-semibold underline text-amber-800 dark:text-amber-300 hover:opacity-80 cursor-pointer"
                >
                  Thử lại AI
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <span className="text-2xl font-bold font-mono-tabular">
            {safeScore}%
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3.5 py-2 sm:py-1.5 text-xs font-semibold bg-white/95 dark:bg-slate-900 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-black/10 dark:border-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Nói lại
          </button>
        </div>
      </div>

      {/* Side-by-side Spoken vs Target */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white/95 dark:bg-slate-900 border border-black/10 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Hệ thống nghe được bạn đọc:
            </span>
            {evaluation.userAudioDataUrl && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleSelfAudio(1.0)}
                  className={`min-h-[34px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] font-medium rounded-md sm:rounded cursor-pointer transition-colors ${
                    playingSelfRate === 1.0
                      ? "bg-red-700 text-white"
                      : "text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400"
                  }`}
                  title="Nghe lại giọng bạn vừa phát âm"
                >
                  {playingSelfRate === 1.0 ? (
                    <Square className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Play className="w-2.5 h-2.5 fill-current" />
                  )}
                  {playingSelfRate === 1.0 ? "Đang phát" : "Nghe giọng mình"}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleSelfAudio(0.75)}
                  className={`min-h-[34px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] font-medium rounded-md sm:rounded cursor-pointer transition-colors ${
                    playingSelfRate === 0.75
                      ? "bg-red-700 text-white"
                      : "text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                  title="Nghe chậm giọng bạn vừa phát âm (0.75x)"
                >
                  0.75x
                </button>
              </div>
            )}
          </div>
          <p className="font-hanzi text-lg font-semibold text-slate-900 dark:text-white">
            {evaluation.spokenHanzi}
          </p>
          {evaluation.spokenPinyin && (
            <p className="text-xs font-medium text-red-700 dark:text-red-400">
              {evaluation.spokenPinyin}
            </p>
          )}
          {selfAudioError && (
            <p className="text-[11px] font-medium text-red-700 dark:text-red-400">
              {selfAudioError}
            </p>
          )}
        </div>

        <div className="bg-white/95 dark:bg-slate-900 border border-black/10 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Mẫu chuẩn cần đọc:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => speakChinese(targetHanzi, 0.88)}
                className="min-h-[34px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 rounded-md sm:rounded cursor-pointer"
              >
                <Volume2 className="w-3 h-3" />
                Nghe chuẩn
              </button>
              <button
                type="button"
                onClick={() => speakChinese(targetHanzi, 0.62)}
                className="min-h-[34px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md sm:rounded cursor-pointer"
              >
                0.6x
              </button>
            </div>
          </div>
          <p className="font-hanzi text-lg font-semibold text-slate-900 dark:text-white">
            {targetHanzi}
          </p>
          {targetPinyin && (
            <p className="text-xs font-medium text-red-700 dark:text-red-400">
              {targetPinyin}
            </p>
          )}
        </div>
      </div>

      {/* Clickable Character-by-character Comparison */}
      {charComparisons.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold">
              Đối chiếu từng chữ Hán:
            </p>
            <span className="text-[11px] opacity-75">
              Bấm vào từng chữ để nghe phát âm chậm
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {charComparisons.map((c, idx) => (
              <button
                key={`${c.char}-${idx}`}
                type="button"
                onClick={() => speakChinese(c.char, 0.72)}
                title={`Nghe cách đọc chữ ${c.char}`}
                className={`px-2.5 py-1.5 rounded-lg border text-center min-w-[54px] transition-colors cursor-pointer hover:shadow-xs ${
                  c.status === "match"
                    ? "bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    : c.status === "mismatch"
                      ? "bg-white dark:bg-slate-900 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                      : "bg-white dark:bg-slate-900 border-red-400 dark:border-red-700 text-red-950 dark:text-red-200 hover:bg-red-50 dark:hover:bg-red-950/40"
                }`}
              >
                <span className="font-hanzi text-base font-bold block">
                  {c.char}
                </span>
                {c.expectedPinyin && (
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block">
                    {c.expectedPinyin}
                  </span>
                )}
                <span className="text-[10px] font-semibold block">
                  {c.status === "match"
                    ? "Đúng"
                    : c.status === "mismatch"
                      ? c.heardPinyin && c.heardPinyin !== c.expectedPinyin
                        ? `Nghe: ${c.heardPinyin}`
                        : "Lệch"
                      : "Thiếu"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dedicated Pronunciation Correction Section when errors exist */}
      {hasErrors ? (
        <div className="bg-white/95 dark:bg-slate-900 border border-black/10 dark:border-slate-800 rounded-xl p-4 space-y-3 text-slate-900 dark:text-slate-100">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-red-800 dark:text-red-400">
            <Wrench className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            <span>Mục sửa phát âm chi tiết</span>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {evaluation.feedbackVi}
          </p>

          {charCorrections.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {charCorrections.map((item, idx) => (
                <div key={`${item.char}-${idx}`} className="py-2.5 last:pb-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-hanzi text-xl font-bold text-slate-900 dark:text-white">
                        {item.char}
                      </span>
                      <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                        {item.expectedPinyin}
                      </span>
                      <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                        {item.issueVi}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(item.char, 0.7)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 rounded-md cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3 h-3" />
                      Nghe chữ này
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong className="text-slate-800 dark:text-slate-200">Cách sửa:</strong>{" "}
                    {item.fixTipVi}
                  </p>
                </div>
              ))}
            </div>
          ) : wrongCharsFromComparison.length > 0 ? (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Các chữ cần nghe lại và đọc chậm:
              </p>
              <div className="flex flex-wrap gap-2">
                {wrongCharsFromComparison.map((wc, idx) => (
                  <button
                    key={`${wc.char}-${idx}`}
                    type="button"
                    onClick={() => speakChinese(wc.char, 0.7)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 rounded-md cursor-pointer"
                  >
                    <span className="font-hanzi text-base font-bold">{wc.char}</span>
                    <Volume2 className="w-3 h-3" />
                    <span>{wc.status === "missing" ? "Đọc thiếu" : "Đọc lệch"}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {toneTips.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Mẹo chỉnh thanh điệu &amp; ngắt nhịp:
              </p>
              <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                {toneTips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs leading-relaxed">{evaluation.feedbackVi}</p>
      )}

      {onNext && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-red-700 hover:bg-slate-800 dark:hover:bg-red-800 text-white rounded-lg cursor-pointer whitespace-nowrap"
          >
            {nextLabel}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
