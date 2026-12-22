import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  Bluetooth,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  Lock,
  Mic,
  RefreshCw,
  SlidersHorizontal,
  Sprout,
  Volume2,
  X,
} from "lucide-react";
import { HSK_LEVELS_META } from "../data/hskCurriculum";
import { ExamAttemptRecord, HSKLevel, VoiceProfileId } from "../types/hsk";
import {
  AudioInputDeviceInfo,
  getSelectedMicDeviceId,
  listAudioInputDevices,
  probeAndListAudioInputDevices,
  setSelectedMicDeviceId,
  subscribeMicDeviceChange,
  subscribeMicDevicesUpdated,
} from "../utils/audioDevices";
import {
  dismissTtsNotice,
  getSelectedVoiceId,
  getTtsNotice,
  resetAiTtsCooldown,
  setSelectedVoiceId,
  speakChinese,
  subscribeTtsNotice,
  subscribeVoiceChange,
  VOICE_PROFILES,
} from "../utils/chineseHelpers";
import {
  computeHskXpProgression,
  getPendingRemedialParts,
  getUnlockBlockerForNextLevel,
  isLevelUpExamPassed,
  LEVEL_UP_PASS_PERCENT,
} from "../utils/levelSystem";
import {
  ACHIEVEMENT_MILESTONE_THEMES,
  type AchievementMilestoneTheme,
} from "../utils/achievementThemes";

interface LevelSelectorBarProps {
  selectedLevel: HSKLevel;
  onSelectLevel: (level: HSKLevel) => void;
  maxUnlockedLevel?: HSKLevel;
  totalXp?: number;
  examAttempts?: Record<string, ExamAttemptRecord>;
  onOpenLevelUpExam?: (level: HSKLevel, mode?: "levelup" | "remedial") => void;
  activeTheme?: AchievementMilestoneTheme;
}

const STAGES: Array<{
  label: string;
  levels: HSKLevel[];
  capsuleClass: string;
  labelClass: string;
  activeUnlockedClass: string;
  Icon: typeof Sprout;
}> = [
  {
    label: "Sơ cấp",
    levels: [1, 2, 3],
    capsuleClass:
      "bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60",
    labelClass: "text-emerald-700 dark:text-emerald-300",
    activeUnlockedClass:
      "bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-500 text-emerald-700 dark:text-emerald-400 shadow-xs",
    Icon: Sprout,
  },
  {
    label: "Trung cấp",
    levels: [4, 5, 6],
    capsuleClass:
      "bg-sky-50/75 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-800/60",
    labelClass: "text-sky-700 dark:text-sky-300",
    activeUnlockedClass:
      "bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-500 text-emerald-700 dark:text-emerald-400 shadow-xs",
    Icon: Flame,
  },
  {
    label: "Cao cấp",
    levels: [7, 8, 9],
    capsuleClass:
      "bg-rose-50/75 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60",
    labelClass: "text-rose-700 dark:text-rose-300",
    activeUnlockedClass:
      "bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-500 text-emerald-700 dark:text-emerald-400 shadow-xs",
    Icon: Crown,
  },
];

const ALL_LEVELS: HSKLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export default function LevelSelectorBar({
  selectedLevel,
  onSelectLevel,
  maxUnlockedLevel = 9,
  totalXp = 0,
  examAttempts,
  onOpenLevelUpExam,
  activeTheme,
}: LevelSelectorBarProps) {
  const resolvedTheme = activeTheme || ACHIEVEMENT_MILESTONE_THEMES[0];
  const activeMeta =
    HSK_LEVELS_META.find((m) => m.level === selectedLevel) || HSK_LEVELS_META[0];

  const [voiceId, setVoiceId] = useState<VoiceProfileId>(() => getSelectedVoiceId());
  const [ttsNotice, setTtsNotice] = useState<string | null>(() => getTtsNotice());
  const [micDeviceId, setMicDeviceId] = useState<string>(() => getSelectedMicDeviceId());
  const [micDevices, setMicDevices] = useState<AudioInputDeviceInfo[]>([]);
  const [isRefreshingMic, setIsRefreshingMic] = useState(false);
  const [micProbeHint, setMicProbeHint] = useState<string | null>(null);
  const [mobileAudioOpen, setMobileAudioOpen] = useState(false);

  const refreshMicDevices = useCallback(async () => {
    const list = await listAudioInputDevices();
    setMicDevices(list);
  }, []);

  useEffect(() => {
    const unsubVoice = subscribeVoiceChange((next) => setVoiceId(next));
    const unsubNotice = subscribeTtsNotice((notice) => setTtsNotice(notice));
    const unsubMicId = subscribeMicDeviceChange((next) => setMicDeviceId(next));
    const unsubMicList = subscribeMicDevicesUpdated(() => {
      void refreshMicDevices();
    });
    void refreshMicDevices();

    return () => {
      unsubVoice();
      unsubNotice();
      unsubMicId();
      unsubMicList();
    };
  }, [refreshMicDevices]);

  const handleLevelClick = (lvl: HSKLevel) => {
    onSelectLevel(lvl);
  };

  const handleVoiceChange = (nextId: VoiceProfileId) => {
    setVoiceId(nextId);
    setSelectedVoiceId(nextId);
    speakChinese("你好，欢迎一起学习汉语！", 0.9, nextId);
  };

  const handleMicChange = (nextDeviceId: string) => {
    setMicDeviceId(nextDeviceId);
    setSelectedMicDeviceId(nextDeviceId);
    setMicProbeHint(null);
  };

  const handleProbeMics = async () => {
    if (isRefreshingMic) return;
    setIsRefreshingMic(true);
    setMicProbeHint(null);
    try {
      const { devices, permissionDenied } = await probeAndListAudioInputDevices();
      setMicDevices(devices);
      if (permissionDenied) {
        setMicProbeHint("Hãy cấp quyền Micro để hiển thị tên tai nghe Bluetooth.");
      } else if (devices.some((d) => d.isBluetooth)) {
        const bt = devices.find((d) => d.isBluetooth);
        setMicProbeHint(
          bt ? `Đã phát hiện tai nghe không dây: ${bt.label}` : null
        );
      } else {
        setMicProbeHint("Đã làm mới danh sách micro.");
      }
    } finally {
      setIsRefreshingMic(false);
    }
  };

  const handleRetryAiTts = () => {
    resetAiTtsCooldown();
    speakChinese("你好，欢迎一起学习汉语！", 0.9, voiceId);
  };

  const selectableMicDevices = micDevices.filter((d) => Boolean(d.deviceId));
  const detectedBluetoothMic = selectableMicDevices.find((d) => d.isBluetooth);
  const selectedMicObj = selectableMicDevices.find((d) => d.deviceId === micDeviceId);
  const missingSelectedDevice =
    micDeviceId !== "auto" &&
    selectableMicDevices.length > 0 &&
    !selectedMicObj;
  const isBluetoothActive = Boolean(
    selectedMicObj?.isBluetooth || (micDeviceId === "auto" && detectedBluetoothMic)
  );

  const hskXp = computeHskXpProgression(totalXp, selectedLevel);
  const passedCurrentLevelTest = isLevelUpExamPassed(selectedLevel, {
    examAttempts,
  });
  const pendingRemedialSelected = getPendingRemedialParts(selectedLevel, {
    examAttempts,
  });
  const blocker = getUnlockBlockerForNextLevel({ examAttempts }, totalXp);

  return (
    <section
      aria-label="Chọn cấp độ HSK 3.0, thanh kinh nghiệm và âm thanh"
      className={`transition-colors ${resolvedTheme.levelBarBgClass}`}
    >
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2 md:py-3.5 space-y-2 md:space-y-3">
        {/* Mobile Compact Bar: Horizontal Swipeable HSK 1-9 + Collapsible Audio/Mic Settings */}
        <div className="md:hidden space-y-2">
          <div className="flex items-center gap-1.5">
            <div
              className="flex-1 min-w-0 flex items-center gap-1 p-1 bg-[#F2F4FA] dark:bg-slate-800 rounded-full overflow-x-auto no-scrollbar border border-slate-200/60 dark:border-slate-700"
              role="tablist"
              aria-label="Chọn cấp độ HSK"
            >
              {ALL_LEVELS.map((lvl) => {
                const active = selectedLevel === lvl;
                const unlocked = lvl <= maxUnlockedLevel;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleLevelClick(lvl)}
                    title={
                      unlocked
                        ? `Chọn HSK ${lvl}`
                        : `Xem trước HSK ${lvl} (Đang khóa — cần qua HSK ${maxUnlockedLevel})`
                    }
                    className={`min-h-[36px] px-3 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-tabular inline-flex items-center gap-1 border ${
                      active
                        ? resolvedTheme.activeTabClass
                        : unlocked
                          ? `border-transparent text-slate-600 dark:text-slate-200 ${resolvedTheme.hoverBorderClass}`
                          : `border-transparent text-slate-400 dark:text-slate-500 bg-white/50 dark:bg-slate-700/50 ${resolvedTheme.hoverBorderClass}`
                    }`}
                  >
                    {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
                    <span>HSK {lvl}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setMobileAudioOpen((v) => !v)}
              aria-expanded={mobileAudioOpen}
              aria-label="Cài đặt giọng đọc và micro"
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors shrink-0 cursor-pointer ${
                mobileAudioOpen
                  ? "bg-slate-900 dark:bg-rose-600 text-white border-slate-900 dark:border-rose-600"
                  : isBluetoothActive
                    ? "bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800"
                    : "bg-[#F4F6FB] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700"
              }`}
            >
              {isBluetoothActive ? (
                <Bluetooth className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Âm thanh</span>
              {mobileAudioOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {mobileAudioOpen && (
            <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="mobile-tts-voice-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0 w-16"
                >
                  Giọng đọc
                </label>
                <select
                  id="mobile-tts-voice-select"
                  value={voiceId}
                  onChange={(e) => handleVoiceChange(e.target.value as VoiceProfileId)}
                  className="flex-1 min-w-0 min-h-[42px] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-red-700"
                >
                  {VOICE_PROFILES.map((vp) => (
                    <option key={vp.id} value={vp.id}>
                      {vp.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => speakChinese("你好，欢迎一起学习汉语！", 0.9, voiceId)}
                  className="min-h-[42px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 active:bg-red-50 rounded-lg shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Thử
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="mobile-mic-device-select"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0 w-16"
                >
                  {isBluetoothActive ? (
                    <Bluetooth className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  Micro
                </label>
                <select
                  id="mobile-mic-device-select"
                  value={micDeviceId}
                  onChange={(e) => handleMicChange(e.target.value)}
                  className="flex-1 min-w-0 min-h-[42px] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-red-700 truncate"
                >
                  <option value="auto">Tự động (ưu tiên Bluetooth)</option>
                  {missingSelectedDevice && (
                    <option value={micDeviceId}>
                      Tai nghe đã chọn (chưa kết nối)
                    </option>
                  )}
                  {selectableMicDevices.map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.isBluetooth ? `Bluetooth · ${dev.label}` : dev.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleProbeMics()}
                  disabled={isRefreshingMic}
                  aria-label="Làm mới danh sách micro và tai nghe Bluetooth"
                  className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 active:bg-slate-100 rounded-lg shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isRefreshingMic ? "animate-spin" : ""}`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono-tabular">
                  {activeMeta.title} · {activeMeta.wordTarget.toLocaleString("vi-VN")} từ ·{" "}
                  {activeMeta.charTarget.toLocaleString("vi-VN")} chữ Hán
                </span>
                {(micProbeHint || detectedBluetoothMic) && (
                  <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium">
                    <Bluetooth className="w-3 h-3 shrink-0" />
                    {micProbeHint || `Tai nghe: ${detectedBluetoothMic?.label}`}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop & Tablet Full Bar */}
        <div className="hidden md:block space-y-2.5">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {STAGES.map((stage) => {
                const StageIcon = stage.Icon;
                return (
                  <div
                    key={stage.label}
                    className={`flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full border ${stage.capsuleClass}`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold mr-0.5 whitespace-nowrap ${stage.labelClass}`}
                    >
                      <StageIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{stage.label}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {stage.levels.map((lvl) => {
                        const active = selectedLevel === lvl;
                        const unlocked = lvl <= maxUnlockedLevel;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => handleLevelClick(lvl)}
                            title={
                              unlocked
                                ? `Chọn HSK ${lvl}`
                                : `Xem trước HSK ${lvl} (Đang khóa — cần qua HSK ${maxUnlockedLevel})`
                            }
                            className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer font-mono-tabular inline-flex items-center gap-1 border ${
                              active
                                ? resolvedTheme.activeTabClass
                                : unlocked
                                  ? `border-transparent text-slate-700 dark:text-slate-200 hover:bg-white/90 dark:hover:bg-slate-800/80 ${resolvedTheme.hoverBorderClass}`
                                  : `border-transparent text-slate-500/80 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800/50 ${resolvedTheme.hoverBorderClass}`
                            }`}
                          >
                            {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
                            <span>HSK {lvl}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Global Pronunciation Voice & Bluetooth/Wireless Mic Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 pl-3.5 pr-1 py-1 bg-[#FAFBFD] dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-full">
                <label
                  htmlFor="tts-voice-select"
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  Giọng đọc:
                </label>
                <select
                  id="tts-voice-select"
                  value={voiceId}
                  onChange={(e) => handleVoiceChange(e.target.value as VoiceProfileId)}
                  className="px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
                >
                  {VOICE_PROFILES.map((vp) => (
                    <option key={vp.id} value={vp.id} className="bg-white dark:bg-slate-900">
                      {vp.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => speakChinese("你好，欢迎一起学习汉语！", 0.9, voiceId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_6px_14px_-4px_rgba(225,29,72,0.45)]"
                  title="Nghe thử giọng đọc hiện tại"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Nghe thử</span>
                </button>
              </div>

              <div className="inline-flex items-center gap-1.5 pl-3 pr-1 py-1 bg-[#FAFBFD] dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-full">
                <label
                  htmlFor="mic-device-select"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  {isBluetoothActive ? (
                    <Bluetooth className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  )}
                </label>
                <select
                  id="mic-device-select"
                  value={micDeviceId}
                  onChange={(e) => handleMicChange(e.target.value)}
                  className="max-w-[155px] sm:max-w-[185px] px-1.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer truncate"
                  title="Chọn micro thiết bị hoặc tai nghe Bluetooth / không dây"
                >
                  <option value="auto" className="bg-white dark:bg-slate-900">
                    Micro tự động
                  </option>
                  {missingSelectedDevice && (
                    <option value={micDeviceId} className="bg-white dark:bg-slate-900">
                      Tai nghe đã chọn (chưa kết nối)
                    </option>
                  )}
                  {selectableMicDevices.map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId} className="bg-white dark:bg-slate-900">
                      {dev.isBluetooth ? `Bluetooth · ${dev.label}` : dev.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleProbeMics()}
                  disabled={isRefreshingMic}
                  title="Làm mới danh sách micro và tai nghe Bluetooth"
                  aria-label="Làm mới danh sách micro và tai nghe Bluetooth"
                  className="inline-flex items-center justify-center p-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 hover:text-slate-900 rounded-full transition-colors cursor-pointer disabled:opacity-50 shrink-0 shadow-2xs"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshingMic ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">{activeMeta.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                Chuẩn {activeMeta.wordTarget.toLocaleString("vi-VN")} từ
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {activeMeta.charTarget.toLocaleString("vi-VN")} chữ Hán
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{VOICE_PROFILES.find((v) => v.id === voiceId)?.description}</span>
              {(micProbeHint || detectedBluetoothMic) && (
                <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium">
                  <Bluetooth className="w-3 h-3 shrink-0" />
                  {micProbeHint || `Tai nghe: ${detectedBluetoothMic?.label}`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* HSK XP Progression Bar + Level-Up Exam Gate Status */}
        <div className={`rounded-2xl px-3.5 py-2.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${resolvedTheme.cardHighlightClass}`}>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-stone-800 dark:text-stone-200 truncate">
                Kinh nghiệm HSK {selectedLevel}{" "}
                <span className="hidden sm:inline text-stone-500 dark:text-stone-400 font-normal">
                  (+{hskXp.stepXp.toLocaleString("vi-VN")} XP bậc này)
                </span>
              </span>
              <span className={`font-mono-tabular font-bold shrink-0 ${resolvedTheme.accentTextClass}`}>
                {totalXp.toLocaleString("vi-VN")} /{" "}
                {hskXp.targetXp.toLocaleString("vi-VN")} XP ({hskXp.progressPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 sm:h-2 bg-stone-200/80 dark:bg-stone-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${resolvedTheme.progressBarClass}`}
                style={{
                  width: `${hskXp.progressPct > 0 ? Math.max(2, hskXp.progressPct) : 0}%`,
                }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
            {selectedLevel > maxUnlockedLevel ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Đang khóa · Chỉ xem</span>
                </span>
                {onOpenLevelUpExam && blocker.type === "remedial_required" && blocker.remedialLevel ? (
                  <button
                    type="button"
                    onClick={() => onOpenLevelUpExam(blocker.remedialLevel!, "remedial")}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Thi bổ sung HSK {blocker.remedialLevel} (100%)</span>
                  </button>
                ) : onOpenLevelUpExam && blocker.type === "exam_required" ? (
                  <button
                    type="button"
                    onClick={() => onOpenLevelUpExam(maxUnlockedLevel, "levelup")}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Thi lên cấp HSK {maxUnlockedLevel}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-700 rounded-full">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>
                      Đủ {blocker.targetXp?.toLocaleString("vi-VN") || hskXp.targetXp.toLocaleString("vi-VN")} XP mới thi
                    </span>
                  </span>
                )}
              </div>
            ) : pendingRemedialSelected.length > 0 && onOpenLevelUpExam ? (
              <button
                type="button"
                onClick={() => onOpenLevelUpExam(selectedLevel, "remedial")}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Thi bổ sung HSK {selectedLevel} ({pendingRemedialSelected.length} mục)</span>
              </button>
            ) : passedCurrentLevelTest ? (
              selectedLevel > 1 &&
              getPendingRemedialParts((selectedLevel - 1) as HSKLevel, { examAttempts }).length > 0 &&
              onOpenLevelUpExam ? (
                <button
                  type="button"
                  onClick={() => onOpenLevelUpExam((selectedLevel - 1) as HSKLevel, "remedial")}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Thi bổ sung HSK {selectedLevel - 1} để mở HSK {selectedLevel + 1}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {selectedLevel < 9
                      ? `Đã mở khóa HSK ${selectedLevel + 1}`
                      : "Đã hoàn tất test HSK 9"}
                  </span>
                </span>
              )
            ) : !hskXp.xpReached ? (
              <span
                title={`Hoàn thành bài tập, từ vựng và luyện nghe để đạt ${hskXp.targetXp.toLocaleString("vi-VN")} XP trước khi thi lên cấp`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-200/75 dark:bg-slate-700 rounded-full whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Còn {hskXp.remainingXp.toLocaleString("vi-VN")} XP để thi lên cấp
                </span>
              </span>
            ) : (
              onOpenLevelUpExam && (
                <button
                  type="button"
                  onClick={() => onOpenLevelUpExam(selectedLevel, "levelup")}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-slate-900 dark:bg-rose-600 hover:bg-rose-600 dark:hover:bg-rose-700 rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {selectedLevel < 9
                      ? `Thi lên cấp HSK ${selectedLevel + 1} (≥ ${LEVEL_UP_PASS_PERCENT}%)`
                      : `Thi hoàn tất HSK 9 (≥ ${LEVEL_UP_PASS_PERCENT}%)`}
                  </span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Persistent Read-Only Preview Notice when viewing a Locked HSK Level */}
        {selectedLevel > maxUnlockedLevel && (
          <div
            role="status"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 text-xs text-amber-950 dark:text-amber-100"
          >
            <div className="flex items-start sm:items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>Đang xem trước HSK {selectedLevel} (Chế độ chỉ xem).</strong>{" "}
                {blocker.type === "remedial_required" && blocker.remedialLevel ? (
                  <>
                    Bạn cần thi bổ sung đạt <strong>100%</strong> các mục còn thiếu của{" "}
                    <strong>HSK {blocker.remedialLevel}</strong> để mở cấp tiếp theo.
                  </>
                ) : blocker.type === "xp_required" ? (
                  <>
                    Cần tích lũy đủ{" "}
                    <strong>{blocker.targetXp?.toLocaleString("vi-VN")} XP</strong> từ bài học rồi vượt qua bài test{" "}
                    <strong>HSK {maxUnlockedLevel} (≥ {LEVEL_UP_PASS_PERCENT}%)</strong> để mở khóa.
                  </>
                ) : (
                  <>
                    Bạn vẫn có thể xem trước nội dung, nhưng cần vượt qua{" "}
                    <strong>
                      Bài test lên cấp HSK {maxUnlockedLevel} (≥ {LEVEL_UP_PASS_PERCENT}%)
                    </strong>{" "}
                    để học và làm bài.
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {onOpenLevelUpExam && blocker.type === "remedial_required" && blocker.remedialLevel && (
                <button
                  type="button"
                  onClick={() => onOpenLevelUpExam(blocker.remedialLevel!, "remedial")}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Thi bổ sung HSK {blocker.remedialLevel}</span>
                </button>
              )}
              {onOpenLevelUpExam && blocker.type === "exam_required" && (
                <button
                  type="button"
                  onClick={() => onOpenLevelUpExam(maxUnlockedLevel, "levelup")}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Thi lên cấp HSK {maxUnlockedLevel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectLevel(maxUnlockedLevel)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-amber-950 dark:text-amber-100 bg-white dark:bg-slate-800 border border-amber-300/80 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer whitespace-nowrap"
              >
                Về HSK {maxUnlockedLevel}
              </button>
            </div>
          </div>
        )}

        {ttsNotice && (
          <div
            role="alert"
            className="flex items-start sm:items-center justify-between gap-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-100"
          >
            <div className="flex items-start sm:items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>{ttsNotice}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRetryAiTts}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-100 bg-amber-100 dark:bg-amber-900/50 hover:bg-amber-200 rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                Thử lại AI
              </button>
              <button
                type="button"
                onClick={dismissTtsNotice}
                aria-label="Đóng thông báo giọng đọc"
                className="p-1.5 sm:p-1 text-amber-700 dark:text-amber-300 hover:text-amber-950 rounded transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
