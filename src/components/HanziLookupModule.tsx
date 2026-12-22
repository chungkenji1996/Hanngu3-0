import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Volume2,
  Loader2,
  BookOpen,
  PenTool,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Languages,
  FileText,
  Eye,
  EyeOff,
  Sparkles,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowRightLeft,
  Award,
  Mic,
  Square,
  Lock,
} from "lucide-react";
import { SpeechInputLang, useChineseSpeechInput } from "../hooks/useChineseSpeechInput";
import {
  HanziAnalysisResult,
  HSKLevel,
  ParagraphTranslationResult,
  PassageHanziWriteEval,
  PassageTranslationEval,
  ReadingPassage,
  VocabWord,
} from "../types/hsk";
import { READING_PASSAGES } from "../data/readingPassages";
import { TRANSLATION_SENTENCES } from "../data/translationSentences";
import { extractHanziChars, speakChinese, STROKE_RULES_VI } from "../utils/chineseHelpers";
import {
  isGeminiQuotaExhausted,
  isQuotaExhaustedHttpResponse,
  markGeminiQuotaExhausted,
} from "../utils/geminiQuotaState";
import {
  analyzeHanziOffline,
  evaluateReadingHanziOffline,
  evaluateReadingTranslationOffline,
  translateParagraphOffline,
} from "../utils/offlineFallback";
import LockedPreviewBanner from "./LockedPreviewBanner";
import MicErrorBanner from "./MicErrorBanner";
import StrokeOrderCanvas from "./StrokeOrderCanvas";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

interface HanziLookupModuleProps {
  selectedLevel: HSKLevel;
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  onOpenLevelUpExam?: (level: HSKLevel) => void;
  words: VocabWord[];
  writtenChars: string[];
  onCharWritten: (char: string) => void;
}

type LookupSubTab = "word" | "paragraph" | "passages";

const STORAGE_LOOKUP_HISTORY_KEY = "hanngu_hsk30_lookup_history_v1";
const STORAGE_AI_PASSAGES_KEY = "hanngu_hsk30_ai_passages_v1";
const STORAGE_PASSAGE_SCORES_KEY = "hanngu_hsk30_passage_scores_v1";

const SAMPLE_QUERIES = ["爱", "谢谢", "学习", "图书馆", "加油", "一帆风顺"];

const SAMPLE_PARAGRAPHS_ZH = [
  {
    label: "HSK 1–2 · Đời sống",
    text: "今天周末，天气非常舒服。早上我和朋友一起去公园散步，然后去咖啡店聊天。下午我回家休息，晚上准备下周的汉语课。虽然有点累，但是我心里特别高兴。",
  },
  {
    label: "HSK 4–5 · Học tập & Công việc",
    text: "在学习语言的过程中，每天坚持阅读短文比死记硬背更加有效。通过上下文理解新词的用法，不仅能提高语感，还能帮助我们在实际交流中表达得更加自然地道。",
  },
  {
    label: "HSK 7–9 · Xã hội & Công nghệ",
    text: "随着人工智能技术的飞速发展，传统行业正在经历前所未有的数字化转型。然而，真正决定技术价值的并非算法本身，而是人们如何以审慎而富有远见的方式将其融入日常社会。",
  },
];

const SAMPLE_PARAGRAPHS_VI = [
  {
    label: "Mẫu Việt → Trung",
    text: "Hôm nay thời tiết rất mát mẻ. Buổi sáng tôi cùng bạn đến thư viện ôn tập tiếng Trung chuẩn bị cho kỳ thi HSK sắp tới. Buổi tối chúng tôi dự định đi ăn lẩu cùng nhau.",
  },
];

export default function HanziLookupModule({
  selectedLevel,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  onOpenLevelUpExam,
  words,
  writtenChars,
  onCharWritten,
}: HanziLookupModuleProps) {
  const theme = useActiveAchievementTheme();
  const [subTab, setSubTab] = useState<LookupSubTab>("word");

  // ================= TAB 1: SINGLE WORD LOOKUP & STROKE ORDER =================
  const [inputText, setInputText] = useState("学习");
  const [activeQuery, setActiveQuery] = useState("学习");
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [strokeCountForChar, setStrokeCountForChar] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<HanziAnalysisResult | null>(null);

  const clientCacheRef = useRef<Map<string, HanziAnalysisResult>>(new Map());

  const [history, setHistory] = useState<string[]>(() => {
    try {
      const saved = getUserStorageItem(STORAGE_LOOKUP_HISTORY_KEY);
      if (!saved) return ["学习", "图书馆", "谢谢"];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : ["学习", "图书馆", "谢谢"];
    } catch {
      return ["学习", "图书馆", "谢谢"];
    }
  });

  useEffect(() => {
    setUserStorageItem(STORAGE_LOOKUP_HISTORY_KEY, JSON.stringify(history));
  }, [history]);

  const chars = useMemo(() => extractHanziChars(activeQuery), [activeQuery]);
  const activeChar = chars[activeCharIdx] || chars[0] || "学";

  const localMatch = useMemo(() => {
    const clean = activeQuery.trim();
    return words.find((w) => w.hanzi === clean) || null;
  }, [words, activeQuery]);

  const runAnalysis = async (queryText: string) => {
    const extracted = extractHanziChars(queryText);
    if (extracted.length === 0) {
      setErrorMsg("Vui lòng nhập ít nhất 1 chữ Hán (ví dụ: 爱, 学习, 图书馆).");
      return;
    }

    const normalized = queryText.trim();
    setActiveQuery(normalized);
    setActiveCharIdx(0);
    setErrorMsg(null);

    setHistory((prev) => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const next = [normalized, ...safePrev.filter((item) => item !== normalized)].slice(0, 12);
      return next;
    });

    if (clientCacheRef.current.has(normalized)) {
      setAnalysis(clientCacheRef.current.get(normalized)!);
      return;
    }

    if (isGeminiQuotaExhausted()) {
      const offline = analyzeHanziOffline(normalized, words);
      setAnalysis(offline);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/hanzi/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: normalized }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<HanziAnalysisResult> & {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          const offline = analyzeHanziOffline(normalized, words);
          setAnalysis(offline);
          return;
        }
        throw new Error(data.error || "Không thể tra cứu từ Hán này.");
      }
      if (!data.hanzi) {
        throw new Error(data.error || "Dữ liệu tra cứu từ Hán chưa hợp lệ.");
      }
      const result = data as HanziAnalysisResult;
      clientCacheRef.current.set(normalized, result);
      setAnalysis(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Đã xảy ra lỗi tra cứu.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runAnalysis("学习");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAnalysis(inputText);
  };

  const handleQuickSelect = (term: string) => {
    setInputText(term);
    runAnalysis(term);
  };

  const jumpToWordLookup = (hanzi: string) => {
    const clean = hanzi.trim();
    if (!clean) return;
    setSubTab("word");
    setInputText(clean);
    void runAnalysis(clean);
  };

  const activeCharDetail = useMemo(() => {
    if (!analysis?.characters) return null;
    return (
      analysis.characters.find((c) => c.char === activeChar) ||
      analysis.characters[activeCharIdx] ||
      null
    );
  }, [analysis, activeChar, activeCharIdx]);

  const displayPinyin = analysis?.pinyin || localMatch?.pinyin || "";
  const displayMeaning = analysis?.meaning || localMatch?.meaning || "";
  const displayWritingGuide = analysis?.writingGuide || localMatch?.writingTip || "";

  // ================= TAB 2: FULL PARAGRAPH TRANSLATION =================
  const [paraDirection, setParaDirection] = useState<"zh_to_vi" | "vi_to_zh">("zh_to_vi");
  const [paraInput, setParaInput] = useState(SAMPLE_PARAGRAPHS_ZH[0].text);
  const [paraLoading, setParaLoading] = useState(false);
  const [paraError, setParaError] = useState<string | null>(null);
  const [paraResult, setParaResult] = useState<ParagraphTranslationResult | null>(null);
  const [showParaPinyin, setShowParaPinyin] = useState(true);
  const [copiedPara, setCopiedPara] = useState(false);

  const handleTranslateParagraph = async (overrideText?: string, overrideDir?: "zh_to_vi" | "vi_to_zh") => {
    const targetText = (overrideText ?? paraInput).trim();
    const targetDir = overrideDir ?? paraDirection;

    if (!targetText) {
      setParaError("Vui lòng nhập hoặc dán đoạn văn cần dịch.");
      return;
    }

    if (isGeminiQuotaExhausted()) {
      setParaResult(translateParagraphOffline(targetText, targetDir, words));
      return;
    }

    setParaLoading(true);
    setParaError(null);
    try {
      const res = await fetch("/api/translate/paragraph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: targetText, direction: targetDir }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ParagraphTranslationResult> & {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          setParaResult(translateParagraphOffline(targetText, targetDir, words));
          return;
        }
        throw new Error(data.error || "Không thể dịch đoạn văn lúc này.");
      }
      if (!data.translatedText) {
        throw new Error(data.error || "Kết quả dịch đoạn văn chưa hợp lệ.");
      }
      setParaResult(data as ParagraphTranslationResult);
    } catch (err) {
      setParaError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi dịch đoạn văn.");
    } finally {
      setParaLoading(false);
    }
  };

  const handleSwitchDirection = (dir: "zh_to_vi" | "vi_to_zh") => {
    setParaDirection(dir);
    setParaError(null);
    setParaResult(null);
    if (dir === "vi_to_zh" && /[\u4e00-\u9fff]/.test(paraInput)) {
      setParaInput(SAMPLE_PARAGRAPHS_VI[0].text);
    } else if (dir === "zh_to_vi" && !/[\u4e00-\u9fff]/.test(paraInput)) {
      setParaInput(SAMPLE_PARAGRAPHS_ZH[0].text);
    }
  };

  const handleCopyParagraphTranslation = async () => {
    if (!paraResult?.translatedText) return;
    try {
      await navigator.clipboard.writeText(paraResult.translatedText);
      setCopiedPara(true);
      setTimeout(() => setCopiedPara(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  // ================= TAB 3: HSK 1-9 READING PASSAGES + TRANSLATION PRACTICE =================
  const [customPassages, setCustomPassages] = useState<ReadingPassage[]>(() => {
    try {
      const saved = getUserStorageItem(STORAGE_AI_PASSAGES_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed)
        ? parsed.filter((p): p is ReadingPassage => Boolean(p && typeof p === "object" && p.id))
        : [];
    } catch {
      return [];
    }
  });

  const [passageScores, setPassageScores] = useState<Record<string, number>>(() => {
    try {
      const saved = getUserStorageItem(STORAGE_PASSAGE_SCORES_KEY);
      return saved ? (JSON.parse(saved) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    setUserStorageItem(STORAGE_AI_PASSAGES_KEY, JSON.stringify(customPassages));
  }, [customPassages]);

  useEffect(() => {
    setUserStorageItem(STORAGE_PASSAGE_SCORES_KEY, JSON.stringify(passageScores));
  }, [passageScores]);

  const allPassages = useMemo(
    () => [...customPassages, ...READING_PASSAGES, ...TRANSLATION_SENTENCES],
    [customPassages]
  );

  const [passageLevelFilter, setPassageLevelFilter] = useState<HSKLevel | "all">(selectedLevel);
  const [passageKindFilter, setPassageKindFilter] = useState<"all" | "passage" | "sentence">("all");
  const [passageSearch, setPassageSearch] = useState("");
  const [selectedPassageId, setSelectedPassageId] = useState<string>(() => {
    const first = READING_PASSAGES.find((p) => p.level === selectedLevel) || READING_PASSAGES[0];
    return first.id;
  });

  // Sync with top global HSK selector bar
  useEffect(() => {
    setPassageLevelFilter(selectedLevel);
    const match = allPassages.find((p) => p.level === selectedLevel);
    if (match) {
      setSelectedPassageId(match.id);
      setShowPassageMeaning(false);
      setUserPassageTranslation("");
      setPassageEval(null);
      setPassageEvalError(null);
      setUserPassageHanzi("");
      setHanziEval(null);
      setHanziEvalError(null);
      setShowHanziHint(false);
      setShowStrokePad(false);
      setStrokePadCharIdx(0);
    }
  }, [selectedLevel]); // eslint-disable-line react-hooks/exhaustive-deps

  const levelScopedPassages = useMemo(() => {
    return allPassages.filter((p) =>
      passageLevelFilter === "all" ? true : p.level === passageLevelFilter
    );
  }, [allPassages, passageLevelFilter]);

  const passageKindCounts = useMemo(() => {
    let passagesCount = 0;
    let sentencesCount = 0;
    for (const p of levelScopedPassages) {
      if (p.kind === "sentence") sentencesCount += 1;
      else passagesCount += 1;
    }
    return {
      all: levelScopedPassages.length,
      passage: passagesCount,
      sentence: sentencesCount,
    };
  }, [levelScopedPassages]);

  const filteredPassages = useMemo(() => {
    const q = passageSearch.trim().toLowerCase();
    return levelScopedPassages.filter((p) => {
      const itemKind = p.kind === "sentence" ? "sentence" : "passage";
      if (passageKindFilter !== "all" && itemKind !== passageKindFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q) ||
        p.hanzi.includes(q) ||
        p.meaning.toLowerCase().includes(q)
      );
    });
  }, [levelScopedPassages, passageKindFilter, passageSearch]);

  const activePassage = useMemo(() => {
    return (
      filteredPassages.find((p) => p.id === selectedPassageId) ||
      filteredPassages[0] ||
      allPassages[0]
    );
  }, [filteredPassages, selectedPassageId, allPassages]);

  const activePassageIdx = useMemo(
    () => filteredPassages.findIndex((p) => p.id === activePassage?.id),
    [filteredPassages, activePassage]
  );

  const [passagePracticeMode, setPassagePracticeMode] = useState<"zh_to_vi" | "vi_to_hanzi">("zh_to_vi");
  const [showPassagePinyin, setShowPassagePinyin] = useState(true);
  const [showPassageMeaning, setShowPassageMeaning] = useState(false);
  const [userPassageTranslation, setUserPassageTranslation] = useState("");
  const [passageEvalLoading, setPassageEvalLoading] = useState(false);
  const [passageEvalError, setPassageEvalError] = useState<string | null>(null);
  const [passageEval, setPassageEval] = useState<PassageTranslationEval | null>(null);

  const [userPassageHanzi, setUserPassageHanzi] = useState("");
  const [hanziEvalLoading, setHanziEvalLoading] = useState(false);
  const [hanziEvalError, setHanziEvalError] = useState<string | null>(null);
  const [hanziEval, setHanziEval] = useState<PassageHanziWriteEval | null>(null);
  const [showHanziHint, setShowHanziHint] = useState(false);
  const [showStrokePad, setShowStrokePad] = useState(false);
  const [strokePadCharIdx, setStrokePadCharIdx] = useState(0);

  const [genTopic, setGenTopic] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const passageUniqueChars = useMemo(() => {
    if (!activePassage?.hanzi) return [];
    return Array.from(new Set(extractHanziChars(activePassage.hanzi)));
  }, [activePassage?.hanzi]);

  const handleSelectPassage = (passage: ReadingPassage) => {
    setSelectedPassageId(passage.id);
    setShowPassageMeaning(false);
    setUserPassageTranslation("");
    setPassageEval(null);
    setPassageEvalError(null);
    setUserPassageHanzi("");
    setHanziEval(null);
    setHanziEvalError(null);
    setShowHanziHint(false);
    setShowStrokePad(false);
    setStrokePadCharIdx(0);
  };

  const isPassageLocked = Boolean(
    activePassage && activePassage.level > maxUnlockedLevel
  );
  const targetGenLevel: HSKLevel =
    passageLevelFilter === "all" ? selectedLevel : passageLevelFilter;
  const isGenLevelLocked = targetGenLevel > maxUnlockedLevel;

  const handleEvaluatePassageTranslation = async () => {
    if (!activePassage || isPassageLocked) return;
    if (!userPassageTranslation.trim()) {
      setPassageEvalError("Hãy nhập bản dịch tiếng Việt của bạn trước khi nhờ AI chấm.");
      return;
    }

    if (isGeminiQuotaExhausted()) {
      const offlineEval = evaluateReadingTranslationOffline({
        referenceMeaning: activePassage.meaning,
        userTranslationVi: userPassageTranslation.trim(),
      });
      setPassageEval(offlineEval);
      setShowPassageMeaning(true);
      setPassageScores((prev) => ({
        ...prev,
        [activePassage.id]: Math.max(prev[activePassage.id] || 0, offlineEval.accuracyScore),
      }));
      return;
    }

    setPassageEvalLoading(true);
    setPassageEvalError(null);
    try {
      const res = await fetch("/api/reading/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: activePassage.level,
          sourceHanzi: activePassage.hanzi,
          referenceMeaning: activePassage.meaning,
          userTranslationVi: userPassageTranslation.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<PassageTranslationEval> & {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          const offlineEval = evaluateReadingTranslationOffline({
            referenceMeaning: activePassage.meaning,
            userTranslationVi: userPassageTranslation.trim(),
          });
          setPassageEval(offlineEval);
          setShowPassageMeaning(true);
          setPassageScores((prev) => ({
            ...prev,
            [activePassage.id]: Math.max(prev[activePassage.id] || 0, offlineEval.accuracyScore),
          }));
          return;
        }
        throw new Error(data.error || "Không thể chấm bản dịch lúc này.");
      }
      if (typeof data.accuracyScore !== "number") {
        throw new Error(data.error || "Kết quả chấm bản dịch chưa hợp lệ.");
      }
      const evalResult = data as PassageTranslationEval;
      setPassageEval(evalResult);
      setShowPassageMeaning(true);
      setPassageScores((prev) => ({
        ...prev,
        [activePassage.id]: Math.max(prev[activePassage.id] || 0, evalResult.accuracyScore),
      }));
    } catch (err) {
      setPassageEvalError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi chấm bản dịch.");
    } finally {
      setPassageEvalLoading(false);
    }
  };

  const handleEvaluatePassageHanzi = async () => {
    if (!activePassage || isPassageLocked) return;
    if (!userPassageHanzi.trim()) {
      setHanziEvalError("Hãy nhập đoạn chữ Hán của bạn trước khi nhờ AI chấm.");
      return;
    }

    if (isGeminiQuotaExhausted()) {
      const offlineEval = evaluateReadingHanziOffline({
        referenceHanzi: activePassage.hanzi,
        referencePinyin: activePassage.pinyin,
        userHanzi: userPassageHanzi.trim(),
      });
      setHanziEval(offlineEval);
      setShowPassageMeaning(true);
      setPassageScores((prev) => ({
        ...prev,
        [activePassage.id]: Math.max(prev[activePassage.id] || 0, offlineEval.accuracyScore),
      }));
      return;
    }

    setHanziEvalLoading(true);
    setHanziEvalError(null);
    try {
      const res = await fetch("/api/reading/evaluate-hanzi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: activePassage.level,
          sourceMeaningVi: activePassage.meaning,
          referenceHanzi: activePassage.hanzi,
          userHanzi: userPassageHanzi.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<PassageHanziWriteEval> & {
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          markGeminiQuotaExhausted(Number(data?.retryAfterSeconds || 300));
          const offlineEval = evaluateReadingHanziOffline({
            referenceHanzi: activePassage.hanzi,
            referencePinyin: activePassage.pinyin,
            userHanzi: userPassageHanzi.trim(),
          });
          setHanziEval(offlineEval);
          setShowPassageMeaning(true);
          setPassageScores((prev) => ({
            ...prev,
            [activePassage.id]: Math.max(prev[activePassage.id] || 0, offlineEval.accuracyScore),
          }));
          return;
        }
        throw new Error(data.error || "Không thể chấm phần viết chữ Hán lúc này.");
      }
      if (typeof data.accuracyScore !== "number") {
        throw new Error(data.error || "Kết quả chấm chữ Hán chưa hợp lệ.");
      }
      const evalResult = data as PassageHanziWriteEval;
      setHanziEval(evalResult);
      setShowPassageMeaning(true);
      setPassageScores((prev) => ({
        ...prev,
        [activePassage.id]: Math.max(prev[activePassage.id] || 0, evalResult.accuracyScore),
      }));
    } catch (err) {
      setHanziEvalError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi chấm chữ Hán.");
    } finally {
      setHanziEvalLoading(false);
    }
  };

  const handleGeneratePassage = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetLevel: HSKLevel =
      passageLevelFilter === "all" ? selectedLevel : passageLevelFilter;
    if (targetLevel > maxUnlockedLevel) return;
    const topicText = genTopic.trim() || "Đời sống & văn hóa Trung Quốc";

    setGenLoading(true);
    setGenError(null);
    try {
      const res = await fetch("/api/reading/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: targetLevel, topic: topicText }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        passage?: Omit<ReadingPassage, "id" | "level">;
      };
      if (!res.ok || !data.passage) {
        throw new Error(data.error || "Không thể tạo đoạn văn mới lúc này.");
      }
      const p = data.passage;
      const created: ReadingPassage = {
        id: `rp-ai-h${targetLevel}-${Date.now()}`,
        level: targetLevel,
        title: p.title,
        topic: p.topic || topicText,
        hanzi: p.hanzi,
        pinyin: p.pinyin,
        meaning: p.meaning,
        sentences: p.sentences || [],
        keyVocabulary: p.keyVocabulary || [],
        isAiGenerated: true,
      };
      setCustomPassages((prev) => [created, ...prev]);
      setPassageLevelFilter(targetLevel);
      handleSelectPassage(created);
      setGenTopic("");
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Không thể tạo đoạn văn mới.");
    } finally {
      setGenLoading(false);
    }
  };

  const handleSendToParagraphTranslator = () => {
    if (!activePassage) return;
    setParaDirection("zh_to_vi");
    setParaInput(activePassage.hanzi);
    setSubTab("paragraph");
    void handleTranslateParagraph(activePassage.hanzi, "zh_to_vi");
  };

  // ================= VOICE MICROPHONE INPUT ACROSS ALL 3 TABS =================
  type LookupMicTarget =
    | "word_search"
    | "paragraph_input"
    | "passage_search"
    | "passage_translate"
    | "passage_write_hanzi"
    | null;

  const [micTarget, setMicTarget] = useState<LookupMicTarget>(null);
  const micTargetRef = useRef<LookupMicTarget>(null);
  micTargetRef.current = micTarget;

  const micLang: SpeechInputLang =
    micTarget === "passage_translate"
      ? "vi-VN"
      : micTarget === "paragraph_input"
        ? paraDirection === "vi_to_zh"
          ? "vi-VN"
          : "zh-CN"
        : micTarget === "passage_search"
          ? "auto"
          : "zh-CN";

  const mic = useChineseSpeechInput({
    lang: micLang,
    onEmptyOrError: () => setMicTarget(null),
    onTranscript: ({ transcript }) => {
      const target = micTargetRef.current;
      const clean = transcript.trim();
      setMicTarget(null);
      if (!clean || !target) return;

      if (target === "word_search") {
        setInputText(clean);
        void runAnalysis(clean);
      } else if (target === "paragraph_input") {
        setParaInput((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
      } else if (target === "passage_search") {
        setPassageSearch(clean);
      } else if (target === "passage_translate") {
        setUserPassageTranslation((prev) =>
          prev.trim() ? `${prev.trim()} ${clean}` : clean
        );
      } else if (target === "passage_write_hanzi") {
        setUserPassageHanzi((prev) =>
          prev.trim() ? `${prev.trim()}${clean}` : clean
        );
      }
    },
  });

  const handleToggleMic = (target: Exclude<LookupMicTarget, null>) => {
    if (
      (target === "passage_translate" || target === "passage_write_hanzi") &&
      isPassageLocked
    ) {
      return;
    }
    if (mic.isListening && micTarget === target) {
      mic.stop();
      return;
    }
    if (mic.isListening || mic.isTranscribing) {
      mic.cancel();
    }
    mic.clearError();
    setMicTarget(target);
    micTargetRef.current = target;
    const nextLang: SpeechInputLang =
      target === "passage_translate"
        ? "vi-VN"
        : target === "paragraph_input"
          ? paraDirection === "vi_to_zh"
            ? "vi-VN"
            : "zh-CN"
          : target === "passage_search"
            ? "auto"
            : "zh-CN";
    mic.start(nextLang);
  };

  useEffect(() => {
    mic.cancel();
    setMicTarget(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab]);

  useEffect(() => {
    if (subTab === "passages" && isPassageLocked) {
      mic.cancel();
      setMicTarget(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, isPassageLocked]);

  const HSK_LEVELS: HSKLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Sub-module Mode Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex sm:inline-flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
        <button
          type="button"
          onClick={() => setSubTab("word")}
          className={`min-h-[42px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            subTab === "word"
              ? theme.activeTabClass
              : `border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
          }`}
        >
          <Search className="w-4 h-4" />
          Tra chữ &amp; Cách viết
        </button>
        <button
          type="button"
          onClick={() => setSubTab("paragraph")}
          className={`min-h-[42px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            subTab === "paragraph"
              ? theme.activeTabClass
              : `border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
          }`}
        >
          <Languages className="w-4 h-4" />
          Dịch cả đoạn văn
        </button>
        <button
          type="button"
          onClick={() => setSubTab("passages")}
          className={`min-h-[42px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            subTab === "passages"
              ? theme.activeTabClass
              : `border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
          }`}
        >
          <FileText className="w-4 h-4" />
          Đoạn văn &amp; Luyện dịch
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SINGLE WORD / PHRASE LOOKUP & STROKE ORDER                     */}
      {/* ===================================================================== */}
      {subTab === "word" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Tra từ Hán: Dịch nghĩa, Phiên âm Pinyin &amp; Hướng dẫn cách viết
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Nhập bất kỳ chữ Hán hoặc cụm từ tiếng Trung nào để xem nghĩa tiếng Việt, Pinyin, âm Hán Việt và luyện viết từng nét.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full lg:w-auto">
                <div className="relative flex-1 min-w-0 lg:w-72">
                  <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={
                      mic.isListening && micTarget === "word_search" && mic.interimText
                        ? mic.interimText
                        : inputText
                    }
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Nhập hoặc nói chữ Hán (vd: 爱, 图书馆)..."
                    className="w-full min-h-[44px] sm:min-h-0 pl-9 pr-14 py-2.5 font-hanzi text-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 dark:focus:border-red-500"
                  />
                  {inputText && (
                    <button
                      type="button"
                      onClick={() => setInputText("")}
                      aria-label="Xóa nội dung"
                      className="min-w-[28px] min-h-[28px] flex items-center justify-center absolute right-9 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {mic.supported && (
                    <button
                      type="button"
                      disabled={mic.isTranscribing && micTarget === "word_search"}
                      onClick={() => handleToggleMic("word_search")}
                      aria-label="Nói chữ Hán qua micro"
                      title="Nói tiếng Trung để tra chữ & cách viết"
                      className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md transition-colors cursor-pointer ${
                        mic.isListening && micTarget === "word_search"
                          ? "bg-red-700 text-white"
                          : "text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                      }`}
                    >
                      {mic.isTranscribing && micTarget === "word_search" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : mic.isListening && micTarget === "word_search" ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Mic className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={loading || !inputText.trim()}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 sm:px-4 py-2.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span className="sm:hidden">Tra cứu</span>
                  <span className="hidden sm:inline">Dịch &amp; Xem cách viết</span>
                </button>
              </form>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 font-medium mr-1">Thử nhanh:</span>
                {SAMPLE_QUERIES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleQuickSelect(sample)}
                    className={`min-h-[38px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 font-hanzi text-sm rounded-md border transition-colors cursor-pointer ${
                      activeQuery === sample
                        ? theme.activeTabClass
                        : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                    }`}
                  >
                    {sample}
                  </button>
                ))}
              </div>

              {history.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 mr-1">
                    <Clock className="w-3.5 h-3.5" />
                    Đã tra:
                  </span>
                  {history.slice(0, 6).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleQuickSelect(item)}
                      className="px-2 py-0.5 font-hanzi text-sm text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:underline underline-offset-2 cursor-pointer"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {(errorMsg || (mic.error && subTab === "word")) && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-red-800 dark:text-red-200 text-xs px-4 py-3 rounded-lg flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{mic.error || errorMsg}</span>
              </div>
              {mic.error && (
                <button type="button" onClick={mic.clearError} className="underline font-semibold cursor-pointer">
                  Đóng
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Chọn chữ để xem cách viết:</span>
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {chars.map((ch, idx) => {
                      const isActive = idx === activeCharIdx;
                      const isDone = writtenChars.includes(ch);
                      return (
                        <button
                          key={`${ch}-${idx}`}
                          type="button"
                          onClick={() => setActiveCharIdx(idx)}
                          className={`min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 px-3 py-1.5 font-hanzi text-lg font-semibold rounded-md border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                            isActive
                              ? theme.activeTabClass
                              : `border-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                          }`}
                        >
                          <span>{ch}</span>
                          {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  {strokeCountForChar !== null && (
                    <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                      {strokeCountForChar} nét
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => speakChinese(activeChar)}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Đọc chữ này
                  </button>
                </div>
              </div>

              <StrokeOrderCanvas
                char={activeChar}
                size={300}
                onStrokeInfoLoaded={(count) => setStrokeCountForChar(count)}
                onQuizComplete={(completedChar) => {
                  if (!isLevelLocked) onCharWritten(completedChar);
                }}
              />
            </div>

            <div className="lg:col-span-5 space-y-4 sm:space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="font-hanzi text-4xl font-bold text-slate-900 dark:text-slate-100">
                        {analysis?.hanzi || activeQuery}
                      </span>
                      {displayPinyin && (
                        <span className="text-lg font-semibold text-red-700 dark:text-red-400">
                          {displayPinyin}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      {analysis?.sinoVietnamese && (
                        <>
                          <span>
                            Hán Việt: <strong className="text-slate-700 dark:text-slate-200">{analysis.sinoVietnamese}</strong>
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      {(analysis?.partOfSpeech || localMatch?.partOfSpeech) && (
                        <>
                          <span>{analysis?.partOfSpeech || localMatch?.partOfSpeech}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        {analysis?.hskLevelEstimate ||
                          (localMatch ? `HSK ${localMatch.level}` : "Tra cứu mở rộng")}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => speakChinese(analysis?.hanzi || activeQuery)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe cả từ
                  </button>
                </div>

                {loading && !displayMeaning ? (
                  <div className="py-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-red-700 dark:text-red-400" />
                    Đang dịch nghĩa, Pinyin và phân tích cách viết...
                  </div>
                ) : (
                  <>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Nghĩa tiếng Việt</p>
                      <p className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {displayMeaning || "Chưa có dữ liệu nghĩa."}
                      </p>
                    </div>

                    {displayWritingGuide && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <PenTool className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                          Hướng dẫn cách viết
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {displayWritingGuide}
                        </p>
                      </div>
                    )}

                    {(analysis?.example || localMatch?.exampleHanzi) && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                            Câu ví dụ
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              speakChinese(
                                analysis?.example?.hanzi || localMatch?.exampleHanzi || ""
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            Nghe ví dụ
                          </button>
                        </div>
                        <p className="font-hanzi text-base text-slate-900 dark:text-slate-100">
                          {analysis?.example?.hanzi || localMatch?.exampleHanzi}
                        </p>
                        <p className="text-xs font-medium text-red-700 dark:text-red-400">
                          {analysis?.example?.pinyin || localMatch?.examplePinyin}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {analysis?.example?.meaning || localMatch?.exampleMeaning}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {analysis?.characters && analysis.characters.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Chi tiết từng chữ Hán ({analysis.characters.length} chữ)
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bấm vào chữ để xem nét viết
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analysis.characters.map((item, idx) => {
                      const charMatchIdx = chars.findIndex((c) => c === item.char);
                      const isSelected = item.char === activeChar;
                      return (
                        <button
                          key={`${item.char}-${idx}`}
                          type="button"
                          onClick={() => {
                            if (charMatchIdx >= 0) setActiveCharIdx(charMatchIdx);
                          }}
                          className={`w-full text-left py-3 first:pt-1 last:pb-1 px-2 rounded-lg border transition-colors cursor-pointer ${
                            isSelected
                              ? `${theme.activeSoftClass} ring-inset`
                              : `border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 ${theme.hoverBorderClass}`
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-2.5">
                              <span className="font-hanzi text-2xl font-bold text-slate-900 dark:text-slate-100">
                                {item.char}
                              </span>
                              <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                                {item.pinyin}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                [{item.sinoVietnamese}]
                              </span>
                            </div>
                            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                              {item.strokesCount} nét
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1">
                            {item.meaning} ·{" "}
                            <span className="text-slate-500 dark:text-slate-400 font-normal">
                              Bộ thủ: {item.radical}
                            </span>
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                            {item.writingTip}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {activeCharDetail && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Đang hiển thị ô luyện nét cho chữ{" "}
                      <strong className="font-hanzi text-slate-800 dark:text-slate-200">
                        {activeCharDetail.char}
                      </strong>{" "}
                      ({activeCharDetail.pinyin}).
                    </p>
                  )}
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Nguyên tắc bút thuận cần nhớ
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {STROKE_RULES_VI.slice(0, 4).map((rule) => (
                    <div key={rule.name}>
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{rule.name}</p>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-snug">{rule.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: FULL PARAGRAPH TRANSLATION (CHINESE <-> VIETNAMESE)            */}
      {/* ===================================================================== */}
      {subTab === "paragraph" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Dịch cả nguyên đoạn văn (Kèm Pinyin, Tách từng câu &amp; Từ vựng)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Dán hoặc nhập toàn bộ đoạn văn để dịch mạch lạc theo ngữ cảnh, tách câu song ngữ và nghe phát âm cả đoạn.
                </p>
              </div>

              <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => handleSwitchDirection("zh_to_vi")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    paraDirection === "zh_to_vi"
                      ? theme.activeTabClass
                      : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                  }`}
                >
                  Trung <ArrowRightLeft className="w-3 h-3" /> Việt
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchDirection("vi_to_zh")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    paraDirection === "vi_to_zh"
                      ? theme.activeTabClass
                      : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                  }`}
                >
                  Việt <ArrowRightLeft className="w-3 h-3" /> Trung
                </button>
              </div>
            </div>

            {/* Quick sample paragraphs */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Đoạn mẫu thử nhanh:</span>
              {(paraDirection === "zh_to_vi"
                ? SAMPLE_PARAGRAPHS_ZH
                : SAMPLE_PARAGRAPHS_VI
              ).map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setParaInput(sample.text);
                    setParaError(null);
                  }}
                  className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                    paraInput === sample.text
                      ? "bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 font-semibold"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700"
                  }`}
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <textarea
                rows={5}
                value={
                  mic.isListening && micTarget === "paragraph_input" && mic.interimText
                    ? `${paraInput ? `${paraInput} ` : ""}${mic.interimText}`
                    : paraInput
                }
                onChange={(e) => setParaInput(e.target.value)}
                placeholder={
                  paraDirection === "zh_to_vi"
                    ? "Nhập, dán hoặc bấm Nói đoạn văn tiếng Trung vào đây (tối đa 2000 ký tự)..."
                    : "Nhập, dán hoặc bấm Nói đoạn văn tiếng Việt để dịch sang tiếng Trung..."
                }
                className={`w-full p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 dark:focus:border-red-500 leading-relaxed ${
                  paraDirection === "zh_to_vi" ? "font-hanzi text-lg" : "text-sm"
                }`}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular">{paraInput.length} / 2000 ký tự</span>
                  {paraInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setParaInput("");
                        setParaResult(null);
                        setParaError(null);
                      }}
                      className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Xóa đoạn văn
                    </button>
                  )}
                  {paraDirection === "zh_to_vi" && paraInput.trim() && (
                    <button
                      type="button"
                      onClick={() => speakChinese(paraInput)}
                      className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 font-medium cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Nghe đoạn gốc
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {mic.supported && (
                    <button
                      type="button"
                      disabled={paraLoading || (mic.isTranscribing && micTarget === "paragraph_input")}
                      onClick={() => handleToggleMic("paragraph_input")}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                        mic.isListening && micTarget === "paragraph_input"
                          ? "bg-red-700 text-white ring-4 ring-red-100 dark:ring-red-900/50"
                          : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                      } disabled:opacity-50`}
                    >
                      {mic.isTranscribing && micTarget === "paragraph_input" ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : mic.isListening && micTarget === "paragraph_input" ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                      {mic.isTranscribing && micTarget === "paragraph_input"
                        ? "Đang nhận..."
                        : mic.isListening && micTarget === "paragraph_input"
                          ? "Dừng nói"
                          : paraDirection === "zh_to_vi"
                            ? "Nói tiếng Trung"
                            : "Nói tiếng Việt"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleTranslateParagraph()}
                    disabled={paraLoading || !paraInput.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {paraLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Languages className="w-4 h-4" />
                    )}
                    {paraLoading ? "Đang dịch cả đoạn văn..." : "Dịch cả đoạn văn"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {(paraError || (mic.error && subTab === "paragraph")) && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-red-800 dark:text-red-200 text-xs px-4 py-3 rounded-lg flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{mic.error || paraError}</span>
              </div>
              {mic.error && (
                <button type="button" onClick={mic.clearError} className="underline font-semibold cursor-pointer">
                  Đóng
                </button>
              )}
            </div>
          )}

          {paraResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
              {/* Left: Full Paragraph Translation + Sentence-by-sentence */}
              <div className="lg:col-span-8 space-y-4 sm:space-y-5">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {paraResult.direction === "zh_to_vi"
                        ? "Bản dịch trọn vẹn sang tiếng Việt"
                        : "Bản dịch trọn vẹn sang tiếng Trung"}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowParaPinyin((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                      >
                        {showParaPinyin ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        {showParaPinyin ? "Ẩn Pinyin" : "Hiện Pinyin"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakChinese(
                            paraResult.direction === "zh_to_vi"
                              ? paraResult.sourceText
                              : paraResult.translatedText
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Nghe cả đoạn
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakChinese(
                            paraResult.direction === "zh_to_vi"
                              ? paraResult.sourceText
                              : paraResult.translatedText,
                            0.65
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Nghe chậm
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyParagraphTranslation()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                      >
                        {copiedPara ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedPara ? "Đã chép" : "Sao chép"}
                      </button>
                    </div>
                  </div>

                  <p
                    className={`leading-relaxed text-slate-900 dark:text-slate-100 ${
                      paraResult.direction === "vi_to_zh"
                        ? "font-hanzi text-xl sm:text-2xl"
                        : "text-base sm:text-lg font-medium"
                    }`}
                  >
                    {paraResult.translatedText}
                  </p>

                  {showParaPinyin && paraResult.fullPinyin && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1">
                        Phiên âm Pinyin toàn đoạn
                      </p>
                      <p className="text-xs sm:text-sm text-red-700 dark:text-red-400 leading-relaxed">
                        {paraResult.fullPinyin}
                      </p>
                    </div>
                  )}

                  {paraResult.summaryVi && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Tóm tắt nội dung &amp; ngữ cảnh
                      </p>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {paraResult.summaryVi}
                      </p>
                    </div>
                  )}
                </div>

                {/* Sentence-by-sentence breakdown */}
                {paraResult.sentences && paraResult.sentences.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Phân tích từng câu trong đoạn ({paraResult.sentences.length} câu)
                    </h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paraResult.sentences.map((sent, idx) => (
                        <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-baseline gap-2.5">
                              <span className="text-xs font-mono-tabular font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                                {idx + 1}.
                              </span>
                              <p className="font-hanzi text-lg text-slate-900 dark:text-slate-100 leading-relaxed">
                                {sent.hanzi}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakChinese(sent.hanzi)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer shrink-0"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              Nghe
                            </button>
                          </div>
                          {showParaPinyin && (
                            <p className="text-xs font-medium text-red-700 dark:text-red-400 pl-6">
                              {sent.pinyin}
                            </p>
                          )}
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 pl-6 leading-relaxed">
                            {sent.meaning}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Key Vocabulary extracted from paragraph */}
              <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Từ vựng trọng tâm trong đoạn
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bấm vào từ bất kỳ để tra chi tiết &amp; xem nét viết.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paraResult.keyVocabulary.map((vocab, idx) => (
                    <div key={`${vocab.hanzi}-${idx}`} className="py-3 first:pt-1 last:pb-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="font-hanzi text-xl font-bold text-slate-900 dark:text-slate-100">
                            {vocab.hanzi}
                          </span>
                          <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                            {vocab.pinyin}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => speakChinese(vocab.hanzi)}
                            aria-label={`Nghe từ ${vocab.hanzi}`}
                            className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => jumpToWordLookup(vocab.hanzi)}
                            className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            Nét viết
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Hán Việt: <strong className="text-slate-700 dark:text-slate-200">{vocab.sinoVietnamese}</strong> ·{" "}
                        {vocab.hskLevel}
                      </p>
                      <p className="text-xs text-slate-800 dark:text-slate-200 font-medium">{vocab.meaning}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: HSK 1–9 READING PASSAGES + TRANSLATION PRACTICE                */}
      {/* ===================================================================== */}
      {subTab === "passages" && activePassage && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left on Desktop / Second on Mobile: HSK 1-9 Filter, Search, AI Generator & Passage List */}
          <div className="order-2 lg:order-1 lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Kho đoạn văn &amp; Câu dịch HSK 1–9
                </h2>
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  {filteredPassages.length} bài luyện
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={
                    mic.isListening && micTarget === "passage_search" && mic.interimText
                      ? mic.interimText
                      : passageSearch
                  }
                  onChange={(e) => setPassageSearch(e.target.value)}
                  placeholder="Tìm tiêu đề, chủ đề, chữ Hán..."
                  className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 dark:focus:border-red-500"
                />
                {mic.supported && (
                  <button
                    type="button"
                    disabled={mic.isTranscribing && micTarget === "passage_search"}
                    onClick={() => handleToggleMic("passage_search")}
                    aria-label="Tìm đoạn văn bằng giọng nói"
                    title="Nói tiếng Trung hoặc tiếng Việt để tìm bài đọc"
                    className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md transition-colors cursor-pointer ${
                      mic.isListening && micTarget === "passage_search"
                        ? "bg-red-700 text-white"
                        : "text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    }`}
                  >
                    {mic.isTranscribing && micTarget === "passage_search" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : mic.isListening && micTarget === "passage_search" ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {/* HSK Level Filter Row */}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setPassageLevelFilter("all")}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    passageLevelFilter === "all"
                      ? theme.activeSolidClass
                      : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                  }`}
                >
                  Tất cả
                </button>
                {HSK_LEVELS.map((lvl) => {
                  const unlocked = lvl <= maxUnlockedLevel;
                  const isSelected = passageLevelFilter === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setPassageLevelFilter(lvl)}
                      className={`px-2 py-1 text-xs font-mono-tabular font-semibold rounded-md border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        isSelected
                          ? theme.activeSolidClass
                          : unlocked
                            ? `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                            : `bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:bg-white dark:hover:bg-slate-800 ${theme.hoverBorderClass}`
                      }`}
                    >
                      {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
                      <span>{lvl}</span>
                    </button>
                  );
                })}
              </div>

              {/* Kind Filter Row: All / Passages / Sentences */}
              <div className="grid grid-cols-3 gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPassageKindFilter("all")}
                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer truncate ${
                    passageKindFilter === "all"
                      ? theme.activeSolidClass
                      : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                  }`}
                >
                  Tất cả ({passageKindCounts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setPassageKindFilter("passage")}
                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer truncate ${
                    passageKindFilter === "passage"
                      ? theme.activeSolidClass
                      : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                  }`}
                >
                  Đoạn văn ({passageKindCounts.passage})
                </button>
                <button
                  type="button"
                  onClick={() => setPassageKindFilter("sentence")}
                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer truncate ${
                    passageKindFilter === "sentence"
                      ? theme.activeSolidClass
                      : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                  }`}
                >
                  Câu dịch ({passageKindCounts.sentence})
                </button>
              </div>

              {/* Scrollable Passage List */}
              <div className="max-h-[340px] lg:max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
                {filteredPassages.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Không tìm thấy đoạn văn hoặc câu luyện dịch phù hợp.
                  </p>
                ) : (
                  filteredPassages.map((p, idx) => {
                    const isSelected = p.id === activePassage.id;
                    const bestScore = passageScores[p.id];
                    return (
                      <div
                        key={p.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectPassage(p)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectPassage(p);
                          }
                        }}
                        className={`w-full text-left py-3 px-2.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                          isSelected
                            ? `${theme.activeSoftClass} ring-inset`
                            : `border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 ${theme.hoverBorderClass}`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold truncate inline-flex items-center gap-1 ${theme.accentTextClass}`}>
                            {p.level > maxUnlockedLevel && <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />}
                            <span>
                              #{idx + 1} · HSK {p.level} ·{" "}
                              <span className="text-slate-600 dark:text-slate-300 font-medium">
                                {p.kind === "sentence" ? "Câu dịch" : "Đoạn văn"}
                              </span>{" "}
                              · <span className="text-slate-500 dark:text-slate-400 font-normal">{p.topic}</span>
                            </span>
                          </span>
                          {bestScore !== undefined && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold font-mono-tabular">
                              <CheckCircle2 className="w-3 h-3" />
                              {bestScore}%
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs font-semibold leading-snug ${
                            isSelected ? theme.accentTextClass : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {p.title}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-hanzi text-xs text-slate-500 dark:text-slate-400 line-clamp-1 min-w-0 flex-1">
                            {p.hanzi}
                          </p>
                          <button
                            type="button"
                            disabled={p.level > maxUnlockedLevel}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (p.level <= maxUnlockedLevel) {
                                speakChinese(p.hanzi, 0.88);
                              }
                            }}
                            aria-label={`Nghe ${p.title}`}
                            className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1 rounded-lg sm:rounded bg-slate-100 dark:bg-slate-800 hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Generate New AI Reading Passage Card */}
            <form
              onSubmit={handleGeneratePassage}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                <Sparkles className="w-4 h-4 text-red-700 dark:text-red-400" />
                Tạo đoạn văn luyện dịch mới (HSK {targetGenLevel})
              </div>
              <input
                type="text"
                disabled={isGenLevelLocked}
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                placeholder={
                  isGenLevelLocked
                    ? `Cần mở khóa HSK ${targetGenLevel} để tạo bài`
                    : "Nhập chủ đề (vd: Du lịch Bắc Kinh, Khởi nghiệp)..."
                }
                className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 dark:focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed"
              />
              {genError && (
                <p className="text-xs text-red-700 dark:text-red-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {genError}
                </p>
              )}
              <button
                type="submit"
                disabled={isGenLevelLocked || genLoading}
                className="w-full min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3 py-2.5 sm:py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer"
              >
                {isGenLevelLocked ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : genLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {isGenLevelLocked
                  ? `Cần mở khóa HSK ${targetGenLevel}`
                  : genLoading
                    ? "Đang biên soạn đoạn văn..."
                    : `Tạo bài đọc HSK ${targetGenLevel}`}
              </button>
            </form>
          </div>

          {/* Right on Desktop / First on Mobile: Passage Reading, Self-Translation Practice & Full Meaning Breakdown */}
          <div className="order-1 lg:order-2 lg:col-span-8 space-y-4 sm:space-y-5">
            {isPassageLocked && (
              <LockedPreviewBanner
                compact
                lockedLevel={activePassage.level}
                maxUnlockedLevel={maxUnlockedLevel}
                featureDescription="nghe đọc, luyện dịch, viết chữ hay chấm AI"
                onOpenLevelUpExam={onOpenLevelUpExam}
              />
            )}

            {/* Passage Text Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-red-700 dark:text-red-400">HSK {activePassage.level}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {activePassage.kind === "sentence" ? "Câu luyện dịch" : "Đoạn văn đọc hiểu"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activePassage.topic}</span>
                    {activePassage.isAiGenerated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">AI biên soạn</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                    {activePassage.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {passagePracticeMode === "zh_to_vi" ? (
                    <button
                      type="button"
                      onClick={() => setShowPassagePinyin((v) => !v)}
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                    >
                      {showPassagePinyin ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {showPassagePinyin ? "Ẩn Pinyin" : "Hiện Pinyin"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowHanziHint((v) => !v)}
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                    >
                      {showHanziHint ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {showHanziHint ? "Ẩn gợi ý Pinyin" : "Hiện gợi ý Pinyin"}
                    </button>
                  )}

                  {filteredPassages.length > 1 && (
                    <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        disabled={activePassageIdx <= 0}
                        onClick={() => {
                          if (activePassageIdx > 0) {
                            handleSelectPassage(filteredPassages[activePassageIdx - 1]);
                          }
                        }}
                        aria-label="Bài trước"
                        className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2.5 sm:px-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300 border-x border-slate-200 dark:border-slate-700">
                        {activePassageIdx + 1}/{filteredPassages.length}
                      </span>
                      <button
                        type="button"
                        disabled={activePassageIdx >= filteredPassages.length - 1}
                        onClick={() => {
                          if (activePassageIdx < filteredPassages.length - 1) {
                            handleSelectPassage(filteredPassages[activePassageIdx + 1]);
                          }
                        }}
                        aria-label="Bài tiếp theo"
                        className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Practice Direction Switcher + Audio Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg max-w-full overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      setPassagePracticeMode("zh_to_vi");
                      setShowPassageMeaning(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                      passagePracticeMode === "zh_to_vi"
                        ? theme.activeTabClass
                        : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Đọc Hán → Dịch Việt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPassagePracticeMode("vi_to_hanzi");
                      setShowPassageMeaning(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                      passagePracticeMode === "vi_to_hanzi"
                        ? theme.activeTabClass
                        : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Nhìn Việt → Viết chữ Hán
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isPassageLocked}
                    onClick={() => {
                      if (!isPassageLocked) speakChinese(activePassage.hanzi);
                    }}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Volume2 className="w-4 h-4" />
                    Nghe cả đoạn
                  </button>
                  <button
                    type="button"
                    disabled={isPassageLocked}
                    onClick={() => {
                      if (!isPassageLocked) speakChinese(activePassage.hanzi, 0.65);
                    }}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe chậm (0.6x)
                  </button>
                  <button
                    type="button"
                    disabled={isPassageLocked}
                    onClick={handleSendToParagraphTranslator}
                    className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Languages className="w-3.5 h-3.5" />
                    Mở trong Dịch đoạn văn
                  </button>
                </div>
              </div>

              {/* Passage Prompt Box: Hanzi in zh_to_vi mode OR Vietnamese in vi_to_hanzi mode */}
              {passagePracticeMode === "zh_to_vi" ? (
                <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-hanzi text-xl sm:text-2xl leading-loose text-slate-900 dark:text-slate-100 tracking-wide min-w-0 flex-1">
                      {activePassage.hanzi}
                    </p>
                    <button
                      type="button"
                      disabled={isPassageLocked}
                      onClick={() => {
                        if (!isPassageLocked) speakChinese(activePassage.hanzi);
                      }}
                      aria-label="Nghe đọc chữ Hán"
                      className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  {showPassagePinyin && (
                    <p className="text-xs sm:text-sm text-red-700 dark:text-red-400 leading-relaxed pt-3 border-t border-slate-200/80 dark:border-slate-700">
                      {activePassage.pinyin}
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Đoạn tiếng Việt tương ứng — Hãy viết lại bằng chữ Hán
                  </p>
                  <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    {activePassage.meaning}
                  </p>
                  {showHanziHint && (
                    <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700 space-y-1">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Gợi ý Pinyin:</p>
                      <p className="text-xs sm:text-sm text-red-700 dark:text-red-400 leading-relaxed">
                        {activePassage.pinyin}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Practice Box: Either Vietnamese Translation OR Hanzi Writing */}
            {passagePracticeMode === "zh_to_vi" ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Tự dịch nghĩa đoạn văn sang tiếng Việt
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Đọc đoạn văn trên và thử tự dịch theo cách hiểu của bạn, hoặc bấm xem bản dịch chuẩn ngay bên cạnh.
                    </p>
                  </div>
                </div>

                <textarea
                  rows={4}
                  disabled={isPassageLocked}
                  value={
                    mic.isListening && micTarget === "passage_translate" && mic.interimText
                      ? `${userPassageTranslation ? `${userPassageTranslation} ` : ""}${mic.interimText}`
                      : userPassageTranslation
                  }
                  onChange={(e) => setUserPassageTranslation(e.target.value)}
                  placeholder={
                    isPassageLocked
                      ? `Cần qua HSK ${Math.max(1, activePassage.level - 1)} để luyện dịch và chấm điểm`
                      : "Nhập hoặc nói bản dịch tiếng Việt của bạn cho đoạn văn trên..."
                  }
                  className="w-full p-3.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 dark:focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed leading-relaxed"
                />

                {passageEvalError && (
                  <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-red-800 dark:text-red-200 text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{passageEvalError}</span>
                  </div>
                )}

                {subTab === "passages" && (
                  <MicErrorBanner
                    error={mic.error}
                    disabled={isPassageLocked || passageEvalLoading || mic.isTranscribing}
                    onRetry={() => handleToggleMic("passage_translate")}
                    onDismiss={mic.clearError}
                  />
                )}

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {mic.supported && (
                      <button
                        type="button"
                        disabled={
                          isPassageLocked ||
                          passageEvalLoading ||
                          (mic.isTranscribing && micTarget === "passage_translate")
                        }
                        onClick={() => handleToggleMic("passage_translate")}
                        className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                          mic.isListening && micTarget === "passage_translate"
                            ? "bg-red-700 text-white ring-4 ring-red-100 dark:ring-red-900/50"
                            : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {mic.isTranscribing && micTarget === "passage_translate" ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : mic.isListening && micTarget === "passage_translate" ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                        {mic.isTranscribing && micTarget === "passage_translate"
                          ? "Đang nhận..."
                          : mic.isListening && micTarget === "passage_translate"
                            ? "Dừng nói"
                            : "Nói bản dịch"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleEvaluatePassageTranslation()}
                      disabled={isPassageLocked || passageEvalLoading || !userPassageTranslation.trim()}
                      className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                    >
                      {isPassageLocked ? (
                        <Lock className="w-4 h-4" />
                      ) : passageEvalLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Award className="w-4 h-4" />
                      )}
                      {isPassageLocked
                        ? "Đang khóa"
                        : passageEvalLoading
                          ? "AI đang chấm bản dịch..."
                          : "Chấm & Sửa bản dịch AI"}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPassageMeaning((v) => !v)}
                    className="min-h-[44px] sm:min-h-0 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {showPassageMeaning ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                    {showPassageMeaning
                      ? "Ẩn bản dịch nghĩa & Phân tích"
                      : "Xem bản dịch nghĩa & Phân tích"}
                  </button>
                </div>

                {/* AI Evaluation Feedback */}
                {passageEval && (
                  <div
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      passageEval.status === "excellent"
                        ? "bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/80"
                        : passageEval.status === "good"
                          ? "bg-amber-50/70 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/80"
                          : "bg-red-50/70 dark:bg-red-950/35 border-red-200 dark:border-red-800/80"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        {passageEval.status === "excellent" ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            <span className="text-emerald-900 dark:text-emerald-200">Bản dịch xuất sắc</span>
                          </>
                        ) : passageEval.status === "good" ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                            <span className="text-amber-900 dark:text-amber-200">Khá tốt · Cần chỉnh vài ý</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4 text-red-700 dark:text-red-400" />
                            <span className="text-red-900 dark:text-red-200">Cần đối chiếu lại nghĩa</span>
                          </>
                        )}
                      </div>
                      <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                        Độ chính xác: {passageEval.accuracyScore}%
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {passageEval.feedbackVi}
                    </p>

                    {passageEval.missedPoints && passageEval.missedPoints.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {passageEval.missedPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    )}

                    {passageEval.improvedTranslationVi && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                          Bản dịch gợi ý trau chuốt
                        </p>
                        <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                          {passageEval.improvedTranslationVi}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Viết chữ Hán tương ứng với tiếng Việt
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Nhìn đoạn tiếng Việt ở trên và viết lại bằng chữ Hán giản thể, hoặc mở bảng luyện nét từng chữ nếu cần ôn bút thuận.
                    </p>
                  </div>
                  {passageUniqueChars.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowStrokePad((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        showStrokePad
                          ? theme.activeTabClass
                          : `bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      {showStrokePad ? "Ẩn bảng luyện nét" : "Luyện viết nét từng chữ"}
                    </button>
                  )}
                </div>

                {showStrokePad && passageUniqueChars.length > 0 && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Chọn chữ Hán trong bài để luyện viết đúng thứ tự nét:
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {passageUniqueChars.length} chữ trong bài
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1">
                      {passageUniqueChars.map((ch, idx) => {
                        const isActive = idx === strokePadCharIdx;
                        const isDone = writtenChars.includes(ch);
                        return (
                          <button
                            key={`${ch}-${idx}`}
                            type="button"
                            onClick={() => setStrokePadCharIdx(idx)}
                            className={`min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 px-2.5 py-1 font-hanzi text-base rounded-md border transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                              isActive
                                ? theme.activeSolidClass
                                : `bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 ${theme.hoverBorderClass}`
                            }`}
                          >
                            <span>{ch}</span>
                            {isDone && (
                              <CheckCircle2
                                className={`w-3 h-3 ${isActive ? "text-white" : "text-emerald-600 dark:text-emerald-400"}`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-center">
                      <StrokeOrderCanvas
                        char={passageUniqueChars[strokePadCharIdx] || passageUniqueChars[0]}
                        size={240}
                        initialMode="quiz"
                        locked={isPassageLocked}
                        lockedReason={`Cần qua HSK ${Math.max(1, activePassage.level - 1)} để viết`}
                        onQuizComplete={(completedChar) => {
                          if (!isPassageLocked) onCharWritten(completedChar);
                        }}
                      />
                    </div>
                  </div>
                )}

                <textarea
                  rows={4}
                  disabled={isPassageLocked}
                  value={
                    mic.isListening && micTarget === "passage_write_hanzi" && mic.interimText
                      ? `${userPassageHanzi ? `${userPassageHanzi}` : ""}${mic.interimText}`
                      : userPassageHanzi
                  }
                  onChange={(e) => setUserPassageHanzi(e.target.value)}
                  placeholder={
                    isPassageLocked
                      ? `Cần qua HSK ${Math.max(1, activePassage.level - 1)} để luyện viết chữ Hán`
                      : "Nhập hoặc nói đoạn chữ Hán giản thể tương ứng với đoạn tiếng Việt ở trên..."
                  }
                  className="w-full p-3.5 font-hanzi text-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 dark:focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed leading-relaxed"
                />

                {hanziEvalError && (
                  <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-red-800 dark:text-red-200 text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{hanziEvalError}</span>
                  </div>
                )}

                {subTab === "passages" && (
                  <MicErrorBanner
                    error={mic.error}
                    disabled={isPassageLocked || hanziEvalLoading || mic.isTranscribing}
                    onRetry={() => handleToggleMic("passage_write_hanzi")}
                    onDismiss={mic.clearError}
                  />
                )}

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {mic.supported && (
                      <button
                        type="button"
                        disabled={
                          isPassageLocked ||
                          hanziEvalLoading ||
                          (mic.isTranscribing && micTarget === "passage_write_hanzi")
                        }
                        onClick={() => handleToggleMic("passage_write_hanzi")}
                        className={`min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                          mic.isListening && micTarget === "passage_write_hanzi"
                            ? "bg-red-700 text-white ring-4 ring-red-100 dark:ring-red-900/50"
                            : "bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white"
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {mic.isTranscribing && micTarget === "passage_write_hanzi" ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : mic.isListening && micTarget === "passage_write_hanzi" ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                        {mic.isTranscribing && micTarget === "passage_write_hanzi"
                          ? "Đang nhận..."
                          : mic.isListening && micTarget === "passage_write_hanzi"
                            ? "Dừng nói"
                            : "Nói chữ Hán"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleEvaluatePassageHanzi()}
                      disabled={isPassageLocked || hanziEvalLoading || !userPassageHanzi.trim()}
                      className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                    >
                      {isPassageLocked ? (
                        <Lock className="w-4 h-4" />
                      ) : hanziEvalLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Award className="w-4 h-4" />
                      )}
                      {isPassageLocked
                        ? "Đang khóa"
                        : hanziEvalLoading
                          ? "AI đang chấm chữ Hán..."
                          : "Chấm & Sửa chữ Hán AI"}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPassageMeaning((v) => !v)}
                    className="min-h-[44px] sm:min-h-0 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {showPassageMeaning ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                    {showPassageMeaning
                      ? "Ẩn đáp án chữ Hán & Phân tích"
                      : "Xem đáp án chữ Hán & Phân tích"}
                  </button>
                </div>

                {/* AI Evaluation Feedback for Hanzi Writing */}
                {hanziEval && (
                  <div
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      hanziEval.status === "excellent"
                        ? "bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/80"
                        : hanziEval.status === "good"
                          ? "bg-amber-50/70 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/80"
                          : "bg-red-50/70 dark:bg-red-950/35 border-red-200 dark:border-red-800/80"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        {hanziEval.status === "excellent" ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            <span className="text-emerald-900 dark:text-emerald-200">Viết chữ Hán xuất sắc</span>
                          </>
                        ) : hanziEval.status === "good" ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                            <span className="text-amber-900 dark:text-amber-200">Khá tốt · Cần chỉnh vài chỗ</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4 text-red-700 dark:text-red-400" />
                            <span className="text-red-900 dark:text-red-200">Cần đối chiếu lại chữ Hán</span>
                          </>
                        )}
                      </div>
                      <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                        Độ chính xác: {hanziEval.accuracyScore}%
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {hanziEval.feedbackVi}
                    </p>

                    {hanziEval.errorDetails && hanziEval.errorDetails.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {hanziEval.errorDetails.map((errItem, i) => (
                          <li key={i}>{errItem}</li>
                        ))}
                      </ul>
                    )}

                    {hanziEval.correctedHanzi && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Đoạn chữ Hán chuẩn đề xuất
                          </p>
                          <button
                            type="button"
                            onClick={() => speakChinese(hanziEval.correctedHanzi)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            Nghe
                          </button>
                        </div>
                        <p className="font-hanzi text-base sm:text-lg text-slate-900 dark:text-slate-100 leading-relaxed">
                          {hanziEval.correctedHanzi}
                        </p>
                        {hanziEval.correctedPinyin && (
                          <p className="text-xs text-red-700 dark:text-red-400 leading-relaxed">
                            {hanziEval.correctedPinyin}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Revealed Full Meaning / Reference Hanzi, Sentence Breakdown & Key Vocabulary */}
            {showPassageMeaning && (
              <div className="space-y-4 sm:space-y-5">
                {passagePracticeMode === "zh_to_vi" ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-2.5">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-red-700 dark:text-red-400" />
                      Dịch nghĩa toàn đoạn văn
                    </h4>
                    <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-relaxed font-medium">
                      {activePassage.meaning}
                    </p>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <PenTool className="w-4 h-4 text-red-700 dark:text-red-400" />
                        Đoạn chữ Hán chuẩn đối chiếu
                      </h4>
                      <button
                        type="button"
                        disabled={isPassageLocked}
                        onClick={() => {
                          if (!isPassageLocked) speakChinese(activePassage.hanzi);
                        }}
                        title={isPassageLocked ? "Cần mở khóa HSK để nghe" : "Nghe cả đoạn"}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Nghe
                      </button>
                    </div>
                    <p className="font-hanzi text-xl sm:text-2xl text-slate-900 dark:text-slate-100 leading-loose">
                      {activePassage.hanzi}
                    </p>
                    <p className="text-xs sm:text-sm text-red-700 dark:text-red-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                      {activePassage.pinyin}
                    </p>
                  </div>
                )}

                {/* Sentence-by-sentence Bilingual Breakdown */}
                {activePassage.sentences && activePassage.sentences.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Chi tiết từng câu ({activePassage.sentences.length} câu)
                    </h4>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activePassage.sentences.map((sent, idx) => (
                        <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-baseline gap-2.5">
                              <span className="text-xs font-mono-tabular font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                                {idx + 1}.
                              </span>
                              <p className="font-hanzi text-lg text-slate-900 dark:text-slate-100 leading-relaxed">
                                {sent.hanzi}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={isPassageLocked}
                              onClick={() => {
                                if (!isPassageLocked) speakChinese(sent.hanzi);
                              }}
                              title={isPassageLocked ? "Cần mở khóa HSK để nghe" : "Nghe câu này"}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              Nghe
                            </button>
                          </div>
                          {showPassagePinyin && (
                            <p className="text-xs font-medium text-red-700 dark:text-red-400 pl-6">
                              {sent.pinyin}
                            </p>
                          )}
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 pl-6 leading-relaxed">
                            {sent.meaning}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Key Vocabulary from the Passage */}
                {activePassage.keyVocabulary && activePassage.keyVocabulary.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Từ vựng trọng tâm trong bài đọc
                      </h4>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Bấm &ldquo;Xem nét viết&rdquo; để luyện viết từng chữ
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activePassage.keyVocabulary.map((vocab, idx) => (
                        <div
                          key={`${vocab.hanzi}-${idx}`}
                          className="p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-2">
                              <span className="font-hanzi text-lg font-bold text-slate-900 dark:text-slate-100">
                                {vocab.hanzi}
                              </span>
                              <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                                {vocab.pinyin}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isPassageLocked}
                                onClick={() => {
                                  if (!isPassageLocked) speakChinese(vocab.hanzi);
                                }}
                                aria-label={`Nghe từ ${vocab.hanzi}`}
                                title={isPassageLocked ? "Cần mở khóa HSK để nghe" : `Nghe từ ${vocab.hanzi}`}
                                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => jumpToWordLookup(vocab.hanzi)}
                                className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                              >
                                Xem nét viết
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Hán Việt:{" "}
                            <strong className="text-slate-700 dark:text-slate-200">{vocab.sinoVietnamese}</strong> ·{" "}
                            {vocab.hskLevel}
                          </p>
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{vocab.meaning}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
