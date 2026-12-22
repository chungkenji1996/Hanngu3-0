import { useEffect, useMemo, useState } from "react";
import {
  Volume2,
  CheckCircle2,
  Info,
  Search,
  ChevronLeft,
  ChevronRight,
  Layers,
  BookOpen,
  PenTool,
  Sparkles,
  X,
} from "lucide-react";
import {
  findWordsWithRadical,
  getRadicalById,
  KANGXI_RADICALS,
  lookupCharacterRadical,
  type KangxiRadical,
} from "../data/radicals";
import { HSKLevel, VocabWord } from "../types/hsk";
import {
  canonicalizePinyin,
  extractHanziChars,
  speakChinese,
  STROKE_RULES_VI,
} from "../utils/chineseHelpers";
import LockedPreviewBanner from "./LockedPreviewBanner";
import StrokeOrderCanvas from "./StrokeOrderCanvas";
import FreehandWritingBoard from "./FreehandWritingBoard";
import TemplateTracingCanvas from "./TemplateTracingCanvas";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

interface WritingPracticeModuleProps {
  selectedLevel: HSKLevel;
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  words: VocabWord[];
  initialWord: VocabWord | null;
  writtenChars: string[];
  onCharWritten: (char: string) => void;
}

type QuickPickTab = "vocab" | "radicals";
type RadicalStrokeFilter = "all" | "1-2" | "3-4" | "5-6" | "7+";

function normalizeFold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export default function WritingPracticeModule({
  selectedLevel,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  onOpenLevelUpExam,
  words,
  initialWord,
  writtenChars,
  onCharWritten,
}: WritingPracticeModuleProps) {
  const theme = useActiveAchievementTheme();
  const levelWords = useMemo(
    () => words.filter((w) => w.level === selectedLevel),
    [words, selectedLevel]
  );

  const [selectedWord, setSelectedWord] = useState<VocabWord | null>(
    initialWord || levelWords[0] || null
  );
  const [customInput, setCustomInput] = useState("");
  const [customHanziText, setCustomHanziText] = useState<string | null>(null);
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [strokeCountForChar, setStrokeCountForChar] = useState<number | null>(null);
  const [quickSearch, setQuickSearch] = useState("");
  const [quickPage, setQuickPage] = useState(1);

  // Workspace mode: guided stroke-order vs animated template tracing vs freehand board
  const [workspaceMode, setWorkspaceMode] = useState<"stroke" | "trace" | "board">("stroke");
  const [tracedAccuracies, setTracedAccuracies] = useState<Record<string, number>>({});

  // Radicals browser state
  const [pickerTab, setPickerTab] = useState<QuickPickTab>("vocab");
  const [radicalSearch, setRadicalSearch] = useState("");
  const [radicalStrokeFilter, setRadicalStrokeFilter] =
    useState<RadicalStrokeFilter>("all");
  const [selectedRadicalId, setSelectedRadicalId] = useState<number | null>(null);

  const QUICK_PAGE_SIZE = 30;

  useEffect(() => {
    setQuickPage(1);
  }, [selectedLevel, quickSearch]);

  const filteredQuickWords = useMemo(() => {
    const q = quickSearch.toLowerCase().trim();
    if (!q) return levelWords;
    return levelWords.filter(
      (w) =>
        w.hanzi.includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
    );
  }, [levelWords, quickSearch]);

  const quickTotalPages = Math.max(
    1,
    Math.ceil(filteredQuickWords.length / QUICK_PAGE_SIZE)
  );
  const safeQuickPage = Math.min(quickPage, quickTotalPages);
  const paginatedQuickWords = useMemo(() => {
    const start = (safeQuickPage - 1) * QUICK_PAGE_SIZE;
    return filteredQuickWords.slice(start, start + QUICK_PAGE_SIZE);
  }, [filteredQuickWords, safeQuickPage]);

  // Filter 214 Kangxi Radicals
  const filteredRadicals = useMemo(() => {
    const rawQ = radicalSearch.trim();
    const foldQ = normalizeFold(rawQ);
    const pinyinQ = canonicalizePinyin(rawQ).toneLess;

    return KANGXI_RADICALS.filter((rad) => {
      if (radicalStrokeFilter === "1-2" && rad.strokes > 2) return false;
      if (radicalStrokeFilter === "3-4" && (rad.strokes < 3 || rad.strokes > 4)) {
        return false;
      }
      if (radicalStrokeFilter === "5-6" && (rad.strokes < 5 || rad.strokes > 6)) {
        return false;
      }
      if (radicalStrokeFilter === "7+" && rad.strokes < 7) return false;

      if (!rawQ) return true;
      if (
        rad.char.includes(rawQ) ||
        rad.practiceChar?.includes(rawQ) ||
        rad.displayForms.some((f) => f.includes(rawQ))
      ) {
        return true;
      }
      if (String(rad.id) === rawQ.replace(/^#/, "")) return true;
      if (normalizeFold(rad.nameVi).includes(foldQ)) return true;
      if (normalizeFold(rad.meaning).includes(foldQ)) return true;
      if (pinyinQ && canonicalizePinyin(rad.pinyin).toneLess.includes(pinyinQ)) {
        return true;
      }
      return false;
    });
  }, [radicalSearch, radicalStrokeFilter]);

  const selectedRadical = useMemo(
    () => (selectedRadicalId ? getRadicalById(selectedRadicalId) || null : null),
    [selectedRadicalId]
  );

  const wordsForSelectedRadical = useMemo(() => {
    if (!selectedRadical) return [];
    const currentLevelMatches = findWordsWithRadical(
      selectedRadical,
      levelWords,
      12
    );
    if (currentLevelMatches.length >= 6) {
      return currentLevelMatches;
    }
    const existingIds = new Set(currentLevelMatches.map((w) => w.id));
    const extraMatches = findWordsWithRadical(selectedRadical, words, 12).filter(
      (w) => !existingIds.has(w.id)
    );
    return [...currentLevelMatches, ...extraMatches].slice(0, 12);
  }, [selectedRadical, levelWords, words]);

  // Sync if level changes and current selectedWord doesn't match level (unless custom text is active)
  const effectiveWord = useMemo(() => {
    if (customHanziText) return null;
    if (
      initialWord &&
      initialWord.level === selectedLevel &&
      selectedWord?.id === initialWord.id
    ) {
      return initialWord;
    }
    if (selectedWord && selectedWord.level === selectedLevel) {
      return selectedWord;
    }
    return levelWords[0] || null;
  }, [customHanziText, initialWord, selectedLevel, selectedWord, levelWords]);

  const targetText = customHanziText || effectiveWord?.hanzi || "你好";
  const chars = useMemo(() => extractHanziChars(targetText), [targetText]);
  const activeChar = chars[activeCharIdx] || chars[0] || "你";

  const activeCharRadical = useMemo(
    () => lookupCharacterRadical(activeChar, words),
    [activeChar, words]
  );

  const wordRadicalsBreakdown = useMemo(() => {
    return chars.map((ch) => ({
      char: ch,
      info: lookupCharacterRadical(ch, words),
    }));
  }, [chars, words]);

  const activePracticingRadical = useMemo(() => {
    if (!customHanziText || chars.length !== 1) return null;
    if (
      selectedRadical &&
      (selectedRadical.practiceChar || selectedRadical.char) === chars[0]
    ) {
      return selectedRadical;
    }
    return (
      KANGXI_RADICALS.find(
        (r) =>
          (r.practiceChar || r.char) === chars[0] ||
          r.displayForms.includes(chars[0])
      ) || null
    );
  }, [customHanziText, chars, selectedRadical]);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLevelLocked) return;
    const extracted = extractHanziChars(customInput);
    if (extracted.length === 0) return;
    setCustomHanziText(extracted.join(""));
    setSelectedRadicalId(null);
    setActiveCharIdx(0);
  };

  const handleSelectPresetWord = (word: VocabWord) => {
    setCustomHanziText(null);
    setSelectedWord(word);
    setActiveCharIdx(0);
  };

  const handlePracticeRadical = (rad: KangxiRadical) => {
    const writableChar = rad.practiceChar || rad.char;
    setSelectedRadicalId(rad.id);
    setCustomHanziText(writableChar);
    setActiveCharIdx(0);
  };

  const handleInspectRadicalInTab = (rad: KangxiRadical) => {
    setSelectedRadicalId(rad.id);
    setPickerTab("radicals");
    setRadicalSearch("");
    setRadicalStrokeFilter("all");
  };

  const wordHasCuratedRadicalNote = Boolean(
    effectiveWord?.radicalNote &&
      !effectiveWord.radicalNote.startsWith("Từ gồm ")
  );

  return (
    <div className="space-y-3.5 sm:space-y-6">
      {isLevelLocked && (
        <LockedPreviewBanner
          lockedLevel={selectedLevel}
          maxUnlockedLevel={maxUnlockedLevel}
          featureDescription="luyện viết hay nghe phát âm"
          onOpenLevelUpExam={onOpenLevelUpExam}
        />
      )}

      {/* Mode switcher + custom Hanzi bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setWorkspaceMode("stroke")}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  workspaceMode === "stroke"
                    ? theme.activeTabClass
                    : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Bút thuận &amp; Bộ thủ</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode("trace")}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  workspaceMode === "trace"
                    ? theme.activeTabClass
                    : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Luyện viết theo mẫu</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode("board")}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  workspaceMode === "board"
                    ? theme.activeTabClass
                    : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Bảng viết tự do</span>
              </button>
            </div>

            <div className="hidden xl:block">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {workspaceMode === "trace"
                  ? "Chọn từ vựng để hiển thị thứ tự nét động làm nền mờ và tô đè theo từng nét."
                  : workspaceMode === "board"
                    ? "Chạm viết từng chữ trên màn hình, hoàn thành sẽ thu nhỏ nguyên nét chữ của bạn vào bảng ghép câu."
                    : "Xem trình tự từng nét chuẩn xác, phân tích bộ thủ, hoặc luyện viết 214 bộ thủ Khang Hy."}
              </p>
            </div>
          </div>

          {(workspaceMode === "stroke" || workspaceMode === "trace") && (
            <form onSubmit={handleApplyCustom} className="flex items-center gap-2 w-full lg:w-auto">
              <input
                type="text"
                value={customInput}
                disabled={isLevelLocked}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder={
                  isLevelLocked
                    ? `HSK ${selectedLevel} đang khóa · Chỉ xem mẫu`
                    : "Nhập chữ Hán bất kỳ (vd: 爱, 谢谢)..."
                }
                className="flex-1 min-w-0 w-full sm:w-64 min-h-[42px] sm:min-h-0 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={isLevelLocked}
                className="min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Luyện chữ này
              </button>
            </form>
          )}
        </div>
      </div>

      {workspaceMode === "trace" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left: Guided Template Tracing Stage */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
            {/* Active word banner */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
                <span className="font-hanzi text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                  {targetText}
                </span>
                {effectiveWord ? (
                  <>
                    <span className="text-sm font-semibold text-red-700 dark:text-red-400">
                      {effectiveWord.pinyin}
                    </span>
                    <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      — {effectiveWord.meaning}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Từ luyện đè tùy chọn
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {customHanziText && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomHanziText(null);
                      setSelectedRadicalId(null);
                      setActiveCharIdx(0);
                    }}
                    className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Về từ HSK {selectedLevel}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isLevelLocked}
                  onClick={() => {
                    if (!isLevelLocked) speakChinese(targetText);
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Đọc từ</span>
                </button>
              </div>
            </div>

            {/* Character selector inside active word */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Chọn chữ để đè theo:
                </span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {chars.map((ch, idx) => {
                    const isDone = writtenChars.includes(ch);
                    const acc = tracedAccuracies[ch];
                    const isActive = idx === activeCharIdx;
                    return (
                      <button
                        key={`${ch}-${idx}`}
                        type="button"
                        onClick={() => setActiveCharIdx(idx)}
                        className={`min-w-[42px] min-h-[40px] sm:min-h-0 px-3 py-1.5 font-hanzi text-lg font-semibold rounded-md border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          isActive
                            ? theme.activeTabClass
                            : `border-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 ${theme.hoverBorderClass}`
                        }`}
                      >
                        <span>{ch}</span>
                        {acc !== undefined ? (
                          <span className="text-[10px] font-sans font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
                            {acc}%
                          </span>
                        ) : (
                          isDone && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          )
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                {strokeCountForChar !== null && (
                  <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                    {strokeCountForChar} nét
                  </span>
                )}
                <button
                  type="button"
                  disabled={isLevelLocked}
                  onClick={() => {
                    if (!isLevelLocked) speakChinese(activeChar);
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Đọc âm</span>
                </button>
              </div>
            </div>

            <TemplateTracingCanvas
              char={activeChar}
              size={320}
              locked={isLevelLocked}
              lockedReason={`Cần qua HSK ${Math.max(1, selectedLevel - 1)} để luyện viết`}
              hasNextChar={activeCharIdx < chars.length - 1}
              onNextChar={() =>
                setActiveCharIdx((idx) => Math.min(chars.length - 1, idx + 1))
              }
              onStrokeInfoLoaded={(count) => setStrokeCountForChar(count)}
              onCharComplete={(completedChar, accuracy) => {
                setTracedAccuracies((prev) => ({
                  ...prev,
                  [completedChar]: Math.max(prev[completedChar] || 0, accuracy),
                }));
                if (!isLevelLocked) onCharWritten(completedChar);
              }}
            />

            {activeCharRadical && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-hanzi text-lg font-bold text-red-700 dark:text-red-400 shrink-0">
                    {activeCharRadical.radical.char}
                  </div>
                  <div className="min-w-0 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        Bộ {activeCharRadical.radical.nameVi}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        ({activeCharRadical.radical.displayForms.join(" / ")}) ·{" "}
                        {activeCharRadical.radical.pinyin}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                      {activeCharRadical.structNote}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Vocabulary Selection & Guided Tracing Notes */}
          <div className="lg:col-span-5 space-y-4 sm:space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-red-700 dark:text-red-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Chọn từ vựng HSK {selectedLevel} ({filteredQuickWords.length})
                  </h3>
                </div>
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  Đã viết {writtenChars.length} chữ
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={`Tìm trong ${levelWords.length} từ theo chữ, pinyin hoặc nghĩa...`}
                  className="w-full min-h-[42px] sm:min-h-0 pl-8 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700"
                />
                {quickSearch && (
                  <button
                    type="button"
                    onClick={() => setQuickSearch("")}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {paginatedQuickWords.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
                  Không tìm thấy từ vựng phù hợp với &ldquo;{quickSearch}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                  {paginatedQuickWords.map((w) => {
                    const active = !customHanziText && effectiveWord?.id === w.id;
                    const allWritten = extractHanziChars(w.hanzi).every((c) =>
                      writtenChars.includes(c)
                    );
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handleSelectPresetWord(w)}
                        className={`min-h-[54px] px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? `${theme.activeSoftClass} ring-inset`
                            : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-hanzi text-base font-semibold text-slate-900 dark:text-slate-100">
                            {w.hanzi}
                          </span>
                          {allWritten && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] text-red-700 dark:text-red-400 font-medium truncate">
                          {w.pinyin}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {w.meaning}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {quickTotalPages > 1 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {(safeQuickPage - 1) * QUICK_PAGE_SIZE + 1}–
                    {Math.min(
                      safeQuickPage * QUICK_PAGE_SIZE,
                      filteredQuickWords.length
                    )}{" "}
                    / {filteredQuickWords.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeQuickPage <= 1}
                      onClick={() => setQuickPage((p) => Math.max(1, p - 1))}
                      className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 sm:p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg sm:rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Trang trước"
                    >
                      <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                    <span className="px-1.5 font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                      {safeQuickPage}/{quickTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeQuickPage >= quickTotalPages}
                      onClick={() =>
                        setQuickPage((p) => Math.min(quickTotalPages, p + 1))
                      }
                      className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 sm:p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg sm:rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Trang sau"
                    >
                      <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Active word writing guide + template tracing tips */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Info className="w-4 h-4 text-red-700 dark:text-red-400" />
                <span>Hướng dẫn luyện viết theo mẫu</span>
              </div>

              {effectiveWord?.writingTip && (
                <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 rounded-lg p-3 leading-relaxed">
                  <strong className="text-slate-900 dark:text-slate-100">
                    Mẹo nhớ chữ {effectiveWord.hanzi}:
                  </strong>{" "}
                  {effectiveWord.writingTip}
                </p>
              )}

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">
                    1. Bám sát nét động nền mờ:
                  </strong>{" "}
                  Hệ thống lặp lại thứ tự nét 1→N làm nền mờ ngay dưới mặt giấy để bạn nhìn hướng kéo và tô đè trực tiếp.
                </p>
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">
                    2. Điều chỉnh tốc độ &amp; độ đậm:
                  </strong>{" "}
                  Giảm tốc độ về 0.5x khi gặp chữ nhiều nét, hoặc tăng độ đậm nền (Nhạt / Vừa / Rõ) theo nhu cầu.
                </p>
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">
                    3. Lặp riêng từng nét khó:
                  </strong>{" "}
                  Bấm vào bất kỳ ô nét nào ở dải bên dưới khung viết để nền mờ chỉ lặp lại đúng nét đó.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : workspaceMode === "board" ? (
        <div className="space-y-4 sm:space-y-5">
          <FreehandWritingBoard
            targetPhrase={targetText}
            targetPinyin={effectiveWord?.pinyin}
            targetMeaning={effectiveWord?.meaning}
            onCharWritten={(ch) => {
              if (!isLevelLocked) onCharWritten(ch);
            }}
            onApplyCustomPhrase={(phrase) => {
              setCustomHanziText(phrase);
              setSelectedRadicalId(null);
              setActiveCharIdx(0);
            }}
          />

          {/* Compact HSK Vocab Quick Selector for Practice Prompts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Chọn nhanh từ HSK {selectedLevel} làm mẫu luyện viết lên bảng
              </span>
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={`Tìm trong ${levelWords.length} từ...`}
                  className="w-full min-h-[36px] pl-8 pr-3 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-red-700"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
              {paginatedQuickWords.map((w) => {
                const active = !customHanziText && effectiveWord?.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleSelectPresetWord(w)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer inline-flex items-baseline gap-1.5 ${
                      active
                        ? theme.activeSoftClass
                        : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="font-hanzi text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {w.hanzi}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[110px] truncate">
                      {w.meaning}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Two-zone Educational Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_auto_1fr] gap-4 sm:gap-6 items-start">
        {/* Quick Pick: Vocab HSK Level OR 214 Radicals Browser */}
        <div className="order-1 lg:order-none lg:col-start-8 lg:col-span-5 lg:row-start-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
          {/* Switch between HSK Vocab and 214 Radicals */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPickerTab("vocab")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  pickerTab === "vocab"
                    ? theme.activeTabClass
                    : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Từ HSK {selectedLevel} ({filteredQuickWords.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setPickerTab("radicals")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  pickerTab === "radicals"
                    ? theme.activeTabClass
                    : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>214 Bộ thủ</span>
              </button>
            </div>

            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              Đã viết {writtenChars.length} chữ
            </span>
          </div>

          {pickerTab === "vocab" ? (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={`Lọc nhanh trong ${levelWords.length} từ...`}
                  className="w-full min-h-[42px] sm:min-h-0 pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[168px] sm:max-h-56 overflow-y-auto pr-1">
                {paginatedQuickWords.map((w) => {
                  const active = !customHanziText && effectiveWord?.id === w.id;
                  const allWritten = extractHanziChars(w.hanzi).every((c) =>
                    writtenChars.includes(c)
                  );
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleSelectPresetWord(w)}
                      className={`min-h-[48px] sm:min-h-0 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? `${theme.activeSoftClass} ring-inset`
                          : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-hanzi text-base font-semibold text-slate-900 dark:text-slate-100">
                          {w.hanzi}
                        </span>
                        {allWritten && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {w.meaning}
                      </p>
                    </button>
                  );
                })}
              </div>

              {quickTotalPages > 1 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {(safeQuickPage - 1) * QUICK_PAGE_SIZE + 1}–
                    {Math.min(
                      safeQuickPage * QUICK_PAGE_SIZE,
                      filteredQuickWords.length
                    )}{" "}
                    / {filteredQuickWords.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeQuickPage <= 1}
                      onClick={() => setQuickPage((p) => Math.max(1, p - 1))}
                      className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 sm:p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg sm:rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Trang trước"
                    >
                      <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                    <span className="px-1.5 font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                      {safeQuickPage}/{quickTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeQuickPage >= quickTotalPages}
                      onClick={() =>
                        setQuickPage((p) => Math.min(quickTotalPages, p + 1))
                      }
                      className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 sm:p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg sm:rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Trang sau"
                    >
                      <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={radicalSearch}
                  onChange={(e) => setRadicalSearch(e.target.value)}
                  placeholder="Tìm bộ thủ: Nhân, Thủy, 氵, 艹, nước..."
                  className="w-full min-h-[42px] sm:min-h-0 pl-8 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700"
                />
                {radicalSearch && (
                  <button
                    type="button"
                    onClick={() => setRadicalSearch("")}
                    aria-label="Xóa tìm kiếm bộ thủ"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Stroke filter bar */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: "all", label: `Tất cả (${KANGXI_RADICALS.length})` },
                    { id: "1-2", label: "1–2 nét" },
                    { id: "3-4", label: "3–4 nét" },
                    { id: "5-6", label: "5–6 nét" },
                    { id: "7+", label: "7+ nét" },
                  ] as Array<{ id: RadicalStrokeFilter; label: string }>
                ).map((item) => {
                  const active = radicalStrokeFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRadicalStrokeFilter(item.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                        active
                          ? theme.activeTabClass
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Radicals Grid */}
              {filteredRadicals.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
                  Không tìm thấy bộ thủ nào khớp với &ldquo;{radicalSearch}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-[210px] sm:max-h-60 overflow-y-auto pr-1">
                  {filteredRadicals.map((rad) => {
                    const writable = rad.practiceChar || rad.char;
                    const isSelected =
                      selectedRadical?.id === rad.id ||
                      (customHanziText === writable && activeChar === writable);
                    const isWritten = writtenChars.includes(writable);
                    return (
                      <button
                        key={rad.id}
                        type="button"
                        onClick={() => handlePracticeRadical(rad)}
                        title={`Bộ ${rad.nameVi} (${rad.pinyin}) — ${rad.meaning}`}
                        className={`min-h-[56px] px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? `${theme.activeSoftClass} ring-inset`
                            : `bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-hanzi text-lg font-bold text-slate-900 dark:text-slate-100 leading-none">
                            {rad.displayForms[0]}
                          </span>
                          <div className="flex items-center gap-0.5">
                            {isWritten && (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            <span className="text-[10px] font-mono-tabular text-slate-400 dark:text-slate-500">
                              {rad.strokes}n
                            </span>
                          </div>
                        </div>
                        <div className="mt-1">
                          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate leading-tight">
                            {rad.nameVi}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                            {rad.meaning}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Selected Radical Details + Matching HSK Words */}
              {selectedRadical && (
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        Bộ #{selectedRadical.id} {selectedRadical.nameVi}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                        ({selectedRadical.displayForms.join(" / ")}) · {selectedRadical.pinyin}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRadicalId(null)}
                      className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      Đóng
                    </button>
                  </div>

                  {wordsForSelectedRadical.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Từ vựng HSK chứa bộ {selectedRadical.nameVi} (bấm để luyện viết):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {wordsForSelectedRadical.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => handleSelectPresetWord(w)}
                            className="px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-red-700/60 text-left transition-colors cursor-pointer inline-flex items-baseline gap-1.5"
                          >
                            <span className="font-hanzi text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {w.hanzi}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[110px]">
                              {w.meaning}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nghĩa gốc: {selectedRadical.meaning}. Bấm vào ô lưới bên phải để luyện viết trực tiếp nét chữ của bộ này.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Left on Desktop / Second on Mobile: Interactive Writing Stage */}
        <div className="order-2 lg:order-none lg:col-start-1 lg:col-span-7 lg:row-start-1 lg:row-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
          {/* Compact mobile active word summary */}
          {effectiveWord && (
            <div className="lg:hidden flex flex-wrap items-baseline justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                <span className="font-hanzi text-xl font-bold text-slate-900 dark:text-slate-100">
                  {effectiveWord.hanzi}
                </span>
                <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                  {effectiveWord.pinyin}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                  — {effectiveWord.meaning}
                </span>
              </div>
            </div>
          )}

          {/* Character selector for multi-character words */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Chọn chữ để viết:
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {chars.map((ch, idx) => {
                  const isDone = writtenChars.includes(ch);
                  const isActive = idx === activeCharIdx;
                  return (
                    <button
                      key={`${ch}-${idx}`}
                      type="button"
                      onClick={() => setActiveCharIdx(idx)}
                      className={`relative min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 px-3 py-1.5 font-hanzi text-lg font-semibold rounded-md border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                        isActive
                          ? theme.activeTabClass
                          : `border-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 ${theme.hoverBorderClass}`
                      }`}
                    >
                      <span>{ch}</span>
                      {isDone && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              {strokeCountForChar !== null && (
                <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                  {strokeCountForChar} nét
                </span>
              )}
              <button
                type="button"
                disabled={isLevelLocked}
                onClick={() => {
                  if (!isLevelLocked) speakChinese(activeChar);
                }}
                className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Đọc âm
              </button>
            </div>
          </div>

          <StrokeOrderCanvas
            char={activeChar}
            size={300}
            locked={isLevelLocked}
            lockedReason={`Cần qua HSK ${Math.max(1, selectedLevel - 1)} để luyện viết`}
            onStrokeInfoLoaded={(count) => setStrokeCountForChar(count)}
            onQuizComplete={(completedChar) => {
              if (!isLevelLocked) onCharWritten(completedChar);
            }}
          />

          {/* Per-character Radical Highlight Strip directly below canvas */}
          {activeCharRadical && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-hanzi text-xl font-bold text-red-700 dark:text-red-400 shrink-0">
                  {activeCharRadical.radical.char}
                </div>
                <div className="min-w-0 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      Bộ {activeCharRadical.radical.nameVi}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      ({activeCharRadical.radical.displayForms.join(" / ")}) ·{" "}
                      {activeCharRadical.radical.pinyin} ·{" "}
                      {activeCharRadical.radical.strokes} nét
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                    {activeCharRadical.structNote}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(activeCharRadical.radical.practiceChar ||
                  activeCharRadical.radical.char) !== activeChar && (
                  <button
                    type="button"
                    onClick={() => handlePracticeRadical(activeCharRadical.radical)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-red-700/70 text-slate-800 dark:text-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <PenTool className="w-3 h-3 text-red-700 dark:text-red-400" />
                    <span>
                      Viết bộ{" "}
                      {activeCharRadical.radical.practiceChar ||
                        activeCharRadical.radical.char}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleInspectRadicalInTab(activeCharRadical.radical)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  <span>Xem từ cùng bộ</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Active Word / Radical Info Card */}
        <div className="order-3 lg:order-none lg:col-start-8 lg:col-span-5 lg:row-start-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          {effectiveWord ? (
            <>
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-hanzi text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {effectiveWord.hanzi}
                  </span>
                  <span className="text-sm font-semibold text-red-700 dark:text-red-400">
                    {effectiveWord.pinyin}
                  </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  HSK {effectiveWord.level}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {effectiveWord.meaning}
              </p>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <div className="space-y-1.5">
                  <strong className="text-slate-800 dark:text-slate-200 block">
                    Phân tích bộ thủ:
                  </strong>
                  {wordHasCuratedRadicalNote && (
                    <p className="text-slate-700 dark:text-slate-300">
                      {effectiveWord.radicalNote}
                    </p>
                  )}
                  <div className="space-y-1">
                    {wordRadicalsBreakdown.map(({ char: ch, info }, idx) => (
                      <div
                        key={`${ch}-${idx}`}
                        className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg"
                      >
                        <div className="min-w-0">
                          <span className="font-hanzi font-bold text-sm text-slate-900 dark:text-slate-100 mr-1.5">
                            {ch}
                          </span>
                          {info ? (
                            <span className="text-slate-600 dark:text-slate-300">
                              Bộ <strong>{info.radical.nameVi}</strong> ({info.radical.char}) ·{" "}
                              {info.structNote}
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              Bấm vào chữ ở khung viết để xem thứ tự nét chi tiết
                            </span>
                          )}
                        </div>
                        {info && (
                          <button
                            type="button"
                            onClick={() => handlePracticeRadical(info.radical)}
                            className="text-[10px] font-semibold text-red-700 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
                          >
                            Viết bộ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">
                    Quy tắc viết:
                  </strong>{" "}
                  {effectiveWord.writingTip}
                </p>
              </div>
            </>
          ) : activePracticingRadical ? (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-hanzi text-3xl font-bold text-red-700 dark:text-red-400">
                    {activePracticingRadical.char}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Bộ {activePracticingRadical.nameVi} (#{activePracticingRadical.id})
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pinyin: <strong>{activePracticingRadical.pinyin}</strong> ·{" "}
                      {activePracticingRadical.strokes} nét Khang Hy
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCustomHanziText(null);
                    setSelectedRadicalId(null);
                    setActiveCharIdx(0);
                  }}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 cursor-pointer shrink-0"
                >
                  Về từ HSK {selectedLevel}
                </button>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">
                    Ý nghĩa:
                  </strong>{" "}
                  {activePracticingRadical.meaning}
                </p>
                <p>
                  <strong className="text-slate-800 dark:text-slate-200">
                    Các dạng chữ:
                  </strong>{" "}
                  <span className="font-hanzi text-sm text-slate-900 dark:text-slate-100">
                    {activePracticingRadical.displayForms.join("  ·  ")}
                  </span>
                </p>
                {activePracticingRadical.variantNote && (
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">
                      Ghi chú biến thể:
                    </strong>{" "}
                    {activePracticingRadical.variantNote}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Chế độ luyện chữ tùy chọn:{" "}
                  <span className="font-hanzi text-xl text-red-700 dark:text-red-400 ml-1">
                    {targetText}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCustomHanziText(null);
                    setActiveCharIdx(0);
                  }}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 cursor-pointer shrink-0"
                >
                  Về từ HSK {selectedLevel}
                </button>
              </div>
              <div className="space-y-1">
                {wordRadicalsBreakdown.map(({ char: ch, info }, idx) => (
                  <div
                    key={`${ch}-${idx}`}
                    className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg"
                  >
                    <div className="min-w-0">
                      <span className="font-hanzi font-bold text-sm text-slate-900 dark:text-slate-100 mr-1.5">
                        {ch}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {info
                          ? `Bộ ${info.radical.nameVi} (${info.radical.char}) · ${info.structNote}`
                          : "Hiển thị thứ tự nét chuẩn trên ô Mễ Tự"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 6 Fundamental Chinese Stroke Order Rules */}
        <div className="order-4 lg:order-none lg:col-start-8 lg:col-span-5 lg:row-start-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Info className="w-4 h-4 text-red-700 dark:text-red-400" />
            <span>6 Quy tắc bút thuận cơ bản cần nhớ</span>
          </div>
          <div className="space-y-2.5">
            {STROKE_RULES_VI.map((rule) => (
              <div key={rule.name} className="text-xs">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {rule.name}
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {rule.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
