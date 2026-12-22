import {
  ExamDialogueScriptLine,
  ExamPaper,
  ExamPartId,
  ExamPassageContext,
  ExamQuestion,
  HSKLevel,
  VocabWord,
} from "../types/hsk";
import { DIALOGUE_SCENARIOS, INITIAL_VOCABULARY } from "./hskCurriculum";
import { COMMUNICATION_PHRASES } from "./dialogues/phrases";
import { LISTENING_PASSAGES } from "./listening";
import { READING_PASSAGES } from "./readingPassages";
import { LEVEL_UP_PASS_PERCENT, LEVEL_UP_PASS_RATIO } from "../utils/levelSystem";

export const EXAMS_PER_LEVEL = 10;
export const QUESTIONS_PER_EXAM = 60;

export const EXAM_PARTS_META: Array<{
  id: ExamPartId;
  label: string;
  shortLabel: string;
  count: number;
  desc: string;
}> = [
  {
    id: "vocab",
    label: "Phần 1 · Từ vựng",
    shortLabel: "Từ vựng",
    count: 10,
    desc: "Chọn nghĩa từ, phiên âm Pinyin chuẩn và điền từ vào ngữ cảnh câu.",
  },
  {
    id: "translate",
    label: "Phần 2 · Dịch nghĩa",
    shortLabel: "Dịch nghĩa",
    count: 10,
    desc: "Đọc/nghe câu tiếng Trung và dịch hoặc chọn bản dịch tiếng Việt chính xác.",
  },
  {
    id: "write_hanzi",
    label: "Phần 3 · Nhìn nghĩa viết chữ Hán",
    shortLabel: "Viết chữ Hán",
    count: 10,
    desc: "Nhìn nghĩa tiếng Việt để gõ (hoặc đọc qua Micro) đúng chữ Hán giản thể.",
  },
  {
    id: "dialogue",
    label: "Phần 4 · Câu giao tiếp",
    shortLabel: "Giao tiếp",
    count: 10,
    desc: "Đọc/nghe lời thoại tình huống thực tế và chọn câu đáp tự nhiên nhất.",
  },
  {
    id: "reading",
    label: "Phần 5 · Đọc hiểu & Đọc câu",
    shortLabel: "Đọc",
    count: 10,
    desc: "Đọc hiểu đoạn văn chuẩn HSK (6 câu) và luyện đọc thành tiếng bằng Micro (4 câu).",
  },
  {
    id: "listening_dialogue",
    label: "Phần 6 · Nghe câu thoại chọn câu đúng",
    shortLabel: "Nghe thoại",
    count: 10,
    desc: "Nghe câu thoại tiếng Trung (có tốc độ chậm 0.7x) và chọn câu trả lời hoặc nội dung đúng nhất.",
  },
];

// Deterministic PRNG so every exam paper (level + examNumber) has reproducible, consistent questions
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildUniqueOptions(
  correct: string,
  candidates: string[],
  rng: () => number,
  fallbackPool: string[]
): string[] {
  const set = new Set<string>([correct]);
  const shuffledCandidates = shuffleWithRng(candidates, rng);
  for (const c of shuffledCandidates) {
    const trimmed = c.trim();
    if (trimmed && !set.has(trimmed)) {
      set.add(trimmed);
      if (set.size === 4) break;
    }
  }
  if (set.size < 4) {
    for (const f of shuffleWithRng(fallbackPool, rng)) {
      const trimmed = f.trim();
      if (trimmed && !set.has(trimmed)) {
        set.add(trimmed);
        if (set.size === 4) break;
      }
    }
  }
  return shuffleWithRng(Array.from(set), rng);
}

function buildOptionPinyins(
  options: string[],
  lookup: Map<string, string>
): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  let count = 0;
  for (const opt of options) {
    const py = lookup.get(opt);
    if (py) {
      out[opt] = py;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

function makeFakePinyinVariants(pinyin: string, rng: () => number): string[] {
  const swapGroups: Record<string, string[]> = {
    ā: ["á", "ǎ", "à"],
    á: ["ā", "ǎ", "à"],
    ǎ: ["ā", "á", "à"],
    à: ["ā", "á", "ǎ"],
    ē: ["é", "ě", "è"],
    é: ["ē", "ě", "è"],
    ě: ["ē", "é", "è"],
    è: ["ē", "é", "ě"],
    ī: ["í", "ǐ", "ì"],
    í: ["ī", "ǐ", "ì"],
    ǐ: ["ī", "í", "ì"],
    ì: ["ī", "í", "ǐ"],
    ō: ["ó", "ǒ", "ò"],
    ó: ["ō", "ǒ", "ò"],
    ǒ: ["ō", "ó", "ò"],
    ò: ["ō", "ó", "ǒ"],
    ū: ["ú", "ǔ", "ù"],
    ú: ["ū", "ǔ", "ù"],
    ǔ: ["ū", "ú", "ù"],
    ù: ["ū", "ú", "ǔ"],
    ǖ: ["ǘ", "ǚ", "ǜ"],
    ǘ: ["ǖ", "ǚ", "ǜ"],
    ǚ: ["ǖ", "ǘ", "ǜ"],
    ǜ: ["ǖ", "ǘ", "ǚ"],
  };

  const variants: string[] = [];
  const chars = Array.from(pinyin);
  const tonedIndices = chars
    .map((ch, idx) => (swapGroups[ch] ? idx : -1))
    .filter((idx) => idx >= 0);

  if (tonedIndices.length > 0) {
    const targetIdx = tonedIndices[0];
    const alts = swapGroups[chars[targetIdx]] || [];
    for (const alt of alts) {
      const copy = [...chars];
      copy[targetIdx] = alt;
      const candidate = copy.join("");
      if (candidate !== pinyin) {
        variants.push(candidate);
      }
    }
  }

  // Also add initial confusion variants if needed
  const confused = pinyin
    .replace(/\bzh/g, "z")
    .replace(/\bch/g, "c")
    .replace(/\bsh/g, "s")
    .replace(/\bj/g, "q");
  if (confused !== pinyin) variants.push(confused);

  return shuffleWithRng(variants, rng);
}

const EXAM_THEMES_VI = [
  "Tổng hợp nền tảng",
  "Giao tiếp đời sống",
  "Học tập & Công việc",
  "Đọc hiểu & Ngữ cảnh",
  "Phản xạ hội thoại",
  "Từ vựng trọng tâm",
  "Biểu đạt tự nhiên",
  "Ngữ pháp & Dịch câu",
  "Thực hành tổng quát",
  "Thi thử chuẩn HSK 3.0",
];

const cachedPapers = new Map<string, ExamPaper>();

function buildListeningDialogueQuestions(params: {
  level: HSKLevel;
  count: number;
  idPrefix: string;
  startNumber: number;
  rng: () => number;
  isRandomized: boolean;
  offsetSeed?: number;
}): ExamQuestion[] {
  const {
    level,
    count,
    idPrefix,
    startNumber,
    rng,
    isRandomized,
    offsetSeed = 0,
  } = params;

  const levelScenarios = DIALOGUE_SCENARIOS.filter((s) => s.level === level);
  const allScenarios = levelScenarios.length > 0 ? levelScenarios : DIALOGUE_SCENARIOS;

  const hasMp3Timestamps = (p: (typeof LISTENING_PASSAGES)[number]) =>
    Boolean(
      p.audioUrl &&
        p.sentences.some(
          (s) =>
            typeof s.startSec === "number" &&
            typeof s.endSec === "number" &&
            s.endSec > s.startSec
        )
    );

  // Prefer native MP3 dialogue passages matching this level; if a level lacks its own MP3,
  // borrow real MP3 dialogues close to that level (HSK 1 Mike for HSK 1-2, HSK 3 Panda Studio for HSK 3+)
  // so exam listening sections use real human Mandarin voices instead of stiff AI TTS.
  const exactLevelMp3 = LISTENING_PASSAGES.filter(
    (p) => p.level === level && p.format === "dialogue" && hasMp3Timestamps(p)
  );
  const fallbackMp3 =
    exactLevelMp3.length > 0
      ? exactLevelMp3
      : LISTENING_PASSAGES.filter(
          (p) => p.format === "dialogue" && hasMp3Timestamps(p)
        ).sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level));

  // Keep HSK 1-3 heavily grounded in native MP3 clips (up to 100% real audio);
  // HSK 4+ blends matched-level dialogues with native MP3 clips to cut AI TTS stiffness.
  const levelLisDialogues = [
    ...exactLevelMp3,
    ...LISTENING_PASSAGES.filter(
      (p) => p.level === level && p.format === "dialogue" && !hasMp3Timestamps(p)
    ),
  ];

  interface ReplyPair {
    scenarioTitle: string;
    promptLine: ExamDialogueScriptLine;
    replyLine: ExamDialogueScriptLine;
    audioUrl?: string;
    audioStartSec?: number;
    audioEndSec?: number;
    audioSourceLabel?: string;
  }

  // Real MP3 speaker turn pairs (highest priority — authentic human audio!)
  const mp3ReplyPairs: ReplyPair[] = [];
  for (const passage of exactLevelMp3.length > 0 ? exactLevelMp3 : fallbackMp3) {
    for (let t = 1; t < passage.sentences.length; t++) {
      const prev = passage.sentences[t - 1];
      const curr = passage.sentences[t];
      if (
        !prev ||
        !curr ||
        typeof prev.startSec !== "number" ||
        typeof prev.endSec !== "number" ||
        prev.endSec <= prev.startSec ||
        prev.hanzi.trim().length < 2 ||
        curr.hanzi.trim().length < 2
      ) {
        continue;
      }
      if (prev.speaker && curr.speaker && prev.speaker === curr.speaker) {
        continue;
      }
      const prevStart = Math.max(0, Number((prev.startSec - 0.12).toFixed(2)));
      const prevEnd = Number((prev.endSec + 0.2).toFixed(2));
      const currHasAudio =
        typeof curr.startSec === "number" &&
        typeof curr.endSec === "number" &&
        curr.endSec > curr.startSec;
      mp3ReplyPairs.push({
        scenarioTitle: passage.title,
        audioUrl: passage.audioUrl,
        audioStartSec: prevStart,
        audioEndSec: prevEnd,
        audioSourceLabel: passage.audioSourceLabel || "MP3 bản ngữ",
        promptLine: {
          speaker: prev.speaker || "Người nói A",
          hanzi: prev.hanzi,
          pinyin: prev.pinyin,
          meaning: prev.meaning,
          audioUrl: passage.audioUrl,
          audioStartSec: prevStart,
          audioEndSec: prevEnd,
        },
        replyLine: {
          speaker: curr.speaker || "Người nói B",
          hanzi: curr.hanzi,
          pinyin: curr.pinyin,
          meaning: curr.meaning,
          ...(currHasAudio
            ? {
                audioUrl: passage.audioUrl,
                audioStartSec: Math.max(0, Number((curr.startSec! - 0.12).toFixed(2))),
                audioEndSec: Number((curr.endSec! + 0.2).toFixed(2)),
              }
            : {}),
        },
      });
    }
  }

  const textReplyPairs: ReplyPair[] = [];
  for (const scen of allScenarios) {
    for (let t = 1; t < scen.turns.length; t++) {
      const prev = scen.turns[t - 1];
      const curr = scen.turns[t];
      textReplyPairs.push({
        scenarioTitle: scen.title,
        promptLine: {
          speaker: prev.speakerName,
          hanzi: prev.hanzi,
          pinyin: prev.pinyin,
          meaning: prev.meaning,
        },
        replyLine: {
          speaker: curr.speakerName,
          hanzi: curr.hanzi,
          pinyin: curr.pinyin,
          meaning: curr.meaning,
        },
      });
    }
  }

  // Prefer native MP3 reply pairs on HSK 1-3 (100% real MP3) and mix generously on higher levels
  const useAllMp3Replies = level <= 3 && mp3ReplyPairs.length >= Math.ceil(count / 2);
  const replyPairs: ReplyPair[] = useAllMp3Replies
    ? mp3ReplyPairs
    : [...mp3ReplyPairs, ...textReplyPairs];

  interface ComprehensionItem {
    speakerLabel: string;
    questionVi: string;
    audioText: string;
    audioUrl?: string;
    audioStartSec?: number;
    audioEndSec?: number;
    audioSourceLabel?: string;
    options: string[];
    correctAnswer: string;
    script: ExamDialogueScriptLine[];
    explanationVi: string;
  }

  const mp3CompItems: ComprehensionItem[] = [];
  const textCompItems: ComprehensionItem[] = [];

  const pushPassageCompItems = (
    passage: (typeof LISTENING_PASSAGES)[number],
    targetList: ComprehensionItem[]
  ) => {
    const passageHasMp3 = hasMp3Timestamps(passage);
    for (const q of passage.questions) {
      const idx = Math.min(
        Math.max(0, q.relatedSentenceIndex),
        Math.max(0, passage.sentences.length - 1)
      );
      const primary = passage.sentences[idx];
      if (!primary) continue;
      // Include a concise natural 2-3 line window around the answer sentence for full context
      const startIdx = Math.max(0, idx - (idx > 0 ? 1 : 0));
      const endIdx = Math.min(passage.sentences.length - 1, idx + 1);
      const orderedSentences = passage.sentences.slice(startIdx, endIdx + 1);
      if (orderedSentences.length === 0) continue;

      const script: ExamDialogueScriptLine[] = orderedSentences.map((s, sIdx) => {
        const lineHasAudio =
          passageHasMp3 &&
          typeof s.startSec === "number" &&
          typeof s.endSec === "number" &&
          s.endSec > s.startSec;
        return {
          speaker: s.speaker || `Người nói ${sIdx === 0 ? "A" : "B"}`,
          hanzi: s.hanzi,
          pinyin: s.pinyin,
          meaning: s.meaning,
          ...(lineHasAudio
            ? {
                audioUrl: passage.audioUrl,
                audioStartSec: Math.max(0, Number((s.startSec! - 0.12).toFixed(2))),
                audioEndSec: Number((s.endSec! + 0.22).toFixed(2)),
              }
            : {}),
        };
      });

      const timedLines = orderedSentences.filter(
        (s) =>
          typeof s.startSec === "number" &&
          typeof s.endSec === "number" &&
          s.endSec > s.startSec
      );
      const clipStart =
        passageHasMp3 && timedLines.length > 0
          ? Math.max(0, Number((Math.min(...timedLines.map((s) => s.startSec!)) - 0.15).toFixed(2)))
          : undefined;
      const clipEnd =
        passageHasMp3 && timedLines.length > 0
          ? Number((Math.max(...timedLines.map((s) => s.endSec!)) + 0.28).toFixed(2))
          : undefined;

      const correctOpt = q.options[q.correctIndex] || q.options[0] || "";
      if (!correctOpt || q.options.length < 2) continue;

      targetList.push({
        speakerLabel: `Hội thoại · ${passage.title}`,
        questionVi: `Nghe đoạn hội thoại và chọn câu trả lời đúng: ${q.questionVi}`,
        audioText: script.map((s) => s.hanzi).join(" "),
        ...(passageHasMp3 && clipStart !== undefined && clipEnd !== undefined && clipEnd > clipStart
          ? {
              audioUrl: passage.audioUrl,
              audioStartSec: clipStart,
              audioEndSec: clipEnd,
              audioSourceLabel: passage.audioSourceLabel || "MP3 bản ngữ",
            }
          : {}),
        options: shuffleWithRng(q.options, rng),
        correctAnswer: correctOpt,
        script,
        explanationVi: q.explanationVi,
      });
    }
  };

  for (const passage of exactLevelMp3.length > 0 ? exactLevelMp3 : fallbackMp3) {
    pushPassageCompItems(passage, mp3CompItems);
  }
  for (const passage of levelLisDialogues) {
    if (!hasMp3Timestamps(passage)) {
      pushPassageCompItems(passage, textCompItems);
    }
  }

  // Also add meaning comprehension questions backed by real MP3 pairs
  const allMp3TurnMeanings = mp3ReplyPairs.map((p) => p.replyLine.meaning);
  for (const pair of mp3ReplyPairs) {
    if (mp3CompItems.length >= 48) break;
    const meaningOptions = buildUniqueOptions(
      pair.replyLine.meaning,
      mp3ReplyPairs
        .filter((p) => p.replyLine.meaning !== pair.replyLine.meaning)
        .map((p) => p.replyLine.meaning),
      rng,
      allMp3TurnMeanings
    );
    const clipStart = pair.promptLine.audioStartSec;
    const clipEnd = pair.replyLine.audioEndSec ?? pair.promptLine.audioEndSec;
    if (
      meaningOptions.length >= 4 &&
      pair.audioUrl &&
      clipStart !== undefined &&
      clipEnd !== undefined &&
      clipEnd > clipStart
    ) {
      mp3CompItems.push({
        speakerLabel: `Hội thoại · ${pair.scenarioTitle}`,
        questionVi:
          "Nghe đoạn thoại MP3 bản ngữ và chọn đúng ý nghĩa câu phản hồi:",
        audioText: `${pair.promptLine.hanzi} ${pair.replyLine.hanzi}`,
        audioUrl: pair.audioUrl,
        audioStartSec: clipStart,
        audioEndSec: clipEnd,
        audioSourceLabel: pair.audioSourceLabel || "MP3 bản ngữ",
        options: meaningOptions,
        correctAnswer: pair.replyLine.meaning,
        script: [pair.promptLine, pair.replyLine],
        explanationVi: `Câu 1 (${pair.promptLine.speaker}): "${pair.promptLine.hanzi}" (${pair.promptLine.meaning}). Câu 2 (${pair.replyLine.speaker}): "${pair.replyLine.hanzi}" — "${pair.replyLine.meaning}".`,
      });
    }
  }

  const allTurnMeanings = replyPairs.map((p) => p.replyLine.meaning);
  if (level >= 4) {
    for (const pair of textReplyPairs) {
      const meaningOptions = buildUniqueOptions(
        pair.replyLine.meaning,
        textReplyPairs
          .filter((p) => p.replyLine.meaning !== pair.replyLine.meaning)
          .map((p) => p.replyLine.meaning),
        rng,
        allTurnMeanings
      );
      if (meaningOptions.length >= 4) {
        textCompItems.push({
          speakerLabel: `Tình huống · ${pair.scenarioTitle}`,
          questionVi:
            "Nghe đoạn câu thoại sau và chọn câu đúng nhất nêu nội dung phản hồi:",
          audioText: `${pair.promptLine.hanzi} ${pair.replyLine.hanzi}`,
          options: meaningOptions,
          correctAnswer: pair.replyLine.meaning,
          script: [pair.promptLine, pair.replyLine],
          explanationVi: `Câu 1 (${pair.promptLine.speaker}): "${pair.promptLine.hanzi}" (${pair.promptLine.meaning}). Câu 2 (${pair.replyLine.speaker}): "${pair.replyLine.hanzi}" — "${pair.replyLine.meaning}".`,
        });
      }
    }
  }

  const orderedMp3Replies = isRandomized ? shuffleWithRng(mp3ReplyPairs, rng) : mp3ReplyPairs;
  const orderedFallbackReplies = isRandomized ? shuffleWithRng(textReplyPairs, rng) : textReplyPairs;
  const orderedMp3Comp = isRandomized ? shuffleWithRng(mp3CompItems, rng) : mp3CompItems;
  const orderedTextComp = isRandomized ? shuffleWithRng(textCompItems, rng) : textCompItems;

  const replyPoolForOptions = useAllMp3Replies ? mp3ReplyPairs : replyPairs;
  const allReplyHanzi = replyPoolForOptions.map((p) => p.replyLine.hanzi);
  const replyPinyinMap = new Map<string, string>();
  for (const p of replyPoolForOptions) {
    if (p.replyLine.hanzi && p.replyLine.pinyin) {
      replyPinyinMap.set(p.replyLine.hanzi, p.replyLine.pinyin);
    }
  }

  // On HSK 1-3, keep MP3 real audio for every listening question;
  // on HSK 4+, ensure at least half of Part 6 uses real MP3 recordings to minimize robotic TTS.
  const out: ExamQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const qNumber = startNumber + i;
    const useReplyMode = i % 2 === 0;
    const preferMp3Slot = level <= 3 || i < Math.ceil(count * 0.6);

    const pickedReply =
      preferMp3Slot && orderedMp3Replies.length > 0
        ? orderedMp3Replies[(offsetSeed + Math.floor(i / 2)) % orderedMp3Replies.length]
        : orderedFallbackReplies.length > 0
          ? orderedFallbackReplies[(offsetSeed + Math.floor(i / 2)) % orderedFallbackReplies.length]
          : orderedMp3Replies.length > 0
            ? orderedMp3Replies[(offsetSeed + Math.floor(i / 2)) % orderedMp3Replies.length]
            : null;

    const pickedComp =
      preferMp3Slot && orderedMp3Comp.length > 0
        ? orderedMp3Comp[(offsetSeed + Math.floor(i / 2)) % orderedMp3Comp.length]
        : orderedTextComp.length > 0
          ? orderedTextComp[(offsetSeed + Math.floor(i / 2)) % orderedTextComp.length]
          : orderedMp3Comp.length > 0
            ? orderedMp3Comp[(offsetSeed + Math.floor(i / 2)) % orderedMp3Comp.length]
            : null;

    if (useReplyMode && pickedReply) {
      const options = buildUniqueOptions(
        pickedReply.replyLine.hanzi,
        replyPoolForOptions
          .filter((p) => p.replyLine.hanzi !== pickedReply.replyLine.hanzi)
          .map((p) => p.replyLine.hanzi),
        rng,
        allReplyHanzi
      );
      out.push({
        id: `${idPrefix}-q${qNumber}`,
        number: qNumber,
        part: "listening_dialogue",
        partLabel: "Phần 6 · Nghe câu thoại chọn câu đúng",
        kind: "mcq",
        promptVi: pickedReply.audioUrl
          ? "Nghe câu thoại MP3 bản ngữ và chọn câu trả lời đúng nhất:"
          : "Nghe câu thoại dưới đây và chọn câu trả lời đúng nhất:",
        promptHanzi: pickedReply.promptLine.hanzi,
        promptPinyin: pickedReply.promptLine.pinyin,
        audioText: pickedReply.promptLine.hanzi,
        ...(pickedReply.audioUrl
          ? {
              audioUrl: pickedReply.audioUrl,
              audioStartSec: pickedReply.audioStartSec,
              audioEndSec: pickedReply.audioEndSec,
              audioSourceLabel: pickedReply.audioSourceLabel,
            }
          : {}),
        hidePromptUntilSubmit: true,
        audioSpeakerLabel: `${pickedReply.promptLine.speaker} · ${pickedReply.scenarioTitle}`,
        audioReplayScript: [pickedReply.promptLine, pickedReply.replyLine],
        options,
        optionPinyins: buildOptionPinyins(options, replyPinyinMap),
        correctAnswer: pickedReply.replyLine.hanzi,
        explanationVi: `Lời thoại đã nghe: "${pickedReply.promptLine.hanzi}" (${pickedReply.promptLine.pinyin} — "${pickedReply.promptLine.meaning}"). Câu đáp đúng: "${pickedReply.replyLine.hanzi}" (${pickedReply.replyLine.pinyin}) — "${pickedReply.replyLine.meaning}".`,
      });
    } else if (pickedComp) {
      out.push({
        id: `${idPrefix}-q${qNumber}`,
        number: qNumber,
        part: "listening_dialogue",
        partLabel: "Phần 6 · Nghe câu thoại chọn câu đúng",
        kind: "mcq",
        promptVi: pickedComp.questionVi,
        promptHanzi: pickedComp.script.map((s) => `${s.speaker}: ${s.hanzi}`).join("\n"),
        promptPinyin: pickedComp.script.map((s) => `${s.speaker}: ${s.pinyin}`).join("\n"),
        audioText: pickedComp.audioText,
        ...(pickedComp.audioUrl
          ? {
              audioUrl: pickedComp.audioUrl,
              audioStartSec: pickedComp.audioStartSec,
              audioEndSec: pickedComp.audioEndSec,
              audioSourceLabel: pickedComp.audioSourceLabel,
            }
          : {}),
        hidePromptUntilSubmit: true,
        audioSpeakerLabel: pickedComp.speakerLabel,
        audioReplayScript: pickedComp.script,
        options: pickedComp.options,
        correctAnswer: pickedComp.correctAnswer,
        explanationVi: pickedComp.explanationVi,
      });
    }
  }

  return out;
}

export function generateExamPaper(
  level: HSKLevel,
  examNumber: number,
  extraWords: VocabWord[] = [],
  seed?: number
): ExamPaper {
  const safeExamNum = Math.min(EXAMS_PER_LEVEL, Math.max(1, examNumber));
  const isRandomized = seed !== undefined;
  const cacheKey = `${level}-${safeExamNum}-${extraWords.length}`;
  if (!isRandomized && cachedPapers.has(cacheKey)) {
    return cachedPapers.get(cacheKey)!;
  }

  const rng = createRng(
    isRandomized
      ? seed >>> 0
      : level * 10007 + safeExamNum * 7919 + 42
  );
  const levelWords = [...INITIAL_VOCABULARY, ...extraWords].filter(
    (w) => w.level === level
  );
  const allLevelMeanings = levelWords.map((w) => w.meaning);
  const allLevelHanzi = levelWords.map((w) => w.hanzi);
  const allLevelPinyins = levelWords.map((w) => w.pinyin);

  // Partition 500 words across 10 exams cleanly (or shuffle full level pool per randomized attempt)
  const workingWords = isRandomized ? shuffleWithRng(levelWords, rng) : levelWords;
  const examOffset = isRandomized ? 0 : (safeExamNum - 1) * 30;
  const pickWord = (idx: number): VocabWord =>
    workingWords[(examOffset + idx) % workingWords.length];

  const questions: ExamQuestion[] = [];
  let qNum = 1;

  // =========================================================
  // PART 1: TỪ VỰNG (10 câu: 1..10)
  // =========================================================
  const part1SubTypes = isRandomized
    ? shuffleWithRng([0, 1, 2, 0, 1, 2, 0, 1, 2, Math.floor(rng() * 3)], rng)
    : Array.from({ length: 10 }, (_, idx) => idx % 3);

  for (let i = 0; i < 10; i++) {
    const word = pickWord(i);
    const subType = part1SubTypes[i];

    if (subType === 0) {
      // Hanzi -> choose Vietnamese meaning
      const options = buildUniqueOptions(
        word.meaning,
        levelWords.filter((w) => w.id !== word.id).map((w) => w.meaning),
        rng,
        allLevelMeanings
      );
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "vocab",
        partLabel: "Phần 1 · Từ vựng",
        kind: "mcq",
        promptVi: `Chọn nghĩa tiếng Việt đúng của từ 「${word.hanzi}」:`,
        promptHanzi: word.hanzi,
        promptPinyin: word.pinyin,
        audioText: word.hanzi,
        options,
        correctAnswer: word.meaning,
        explanationVi: `${word.hanzi} (${word.pinyin}) — ${word.partOfSpeech}: có nghĩa là "${word.meaning}". Ví dụ: ${word.exampleHanzi} (${word.exampleMeaning}).`,
      });
    } else if (subType === 1) {
      // Hanzi -> choose exact Pinyin with tones
      const toneVariants = makeFakePinyinVariants(word.pinyin, rng);
      const options = buildUniqueOptions(
        word.pinyin,
        [...toneVariants, ...levelWords.filter((w) => w.id !== word.id).map((w) => w.pinyin)],
        rng,
        allLevelPinyins
      );
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "vocab",
        partLabel: "Phần 1 · Từ vựng",
        kind: "mcq",
        promptVi: `Chọn phiên âm Pinyin chuẩn xác cho từ 「${word.hanzi}」:`,
        promptHanzi: word.hanzi,
        options,
        correctAnswer: word.pinyin,
        explanationVi: `Chữ "${word.hanzi}" đọc chuẩn là "${word.pinyin}", nghĩa là "${word.meaning}".`,
      });
    } else {
      // Sentence context blank -> choose right Hanzi word
      let clozeWord = word;
      if (!clozeWord.exampleHanzi || !clozeWord.exampleHanzi.includes(clozeWord.hanzi)) {
        const replacement =
          workingWords.find(
            (w, idx) =>
              idx >= (examOffset + i) % workingWords.length &&
              w.exampleHanzi &&
              w.exampleHanzi.includes(w.hanzi)
          ) || workingWords.find((w) => w.exampleHanzi && w.exampleHanzi.includes(w.hanzi));
        if (replacement) clozeWord = replacement;
      }
      const hasWordInExample =
        clozeWord.exampleHanzi && clozeWord.exampleHanzi.includes(clozeWord.hanzi);
      const maskedSentence = hasWordInExample
        ? clozeWord.exampleHanzi.replace(clozeWord.hanzi, " ______ ")
        : "______";
      const options = buildUniqueOptions(
        clozeWord.hanzi,
        levelWords.filter((w) => w.id !== clozeWord.id).map((w) => w.hanzi),
        rng,
        allLevelHanzi
      );
      const clozePinyinMap = new Map<string, string>();
      for (const w of levelWords) {
        if (w.hanzi && w.pinyin) clozePinyinMap.set(w.hanzi, w.pinyin);
      }
      const maskedPinyin =
        clozeWord.examplePinyin && clozeWord.pinyin
          ? clozeWord.examplePinyin.replace(clozeWord.pinyin, " ______ ")
          : undefined;
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "vocab",
        partLabel: "Phần 1 · Từ vựng",
        kind: "mcq",
        promptVi: "Chọn từ chữ Hán thích hợp điền vào chỗ trống:",
        promptHanzi: maskedSentence,
        promptPinyin: maskedPinyin && maskedPinyin !== clozeWord.examplePinyin ? maskedPinyin : undefined,
        options,
        optionPinyins: buildOptionPinyins(options, clozePinyinMap),
        correctAnswer: clozeWord.hanzi,
        explanationVi: `Đáp án đúng là ${clozeWord.hanzi} (${clozeWord.pinyin} — ${clozeWord.meaning}). Câu hoàn chỉnh: ${clozeWord.exampleHanzi} (${clozeWord.exampleMeaning}).`,
      });
    }
  }

  // =========================================================
  // PART 2: DỊCH NGHĨA (10 câu: 11..20)
  // 5 câu trắc nghiệm dịch câu + 5 câu tự gõ dịch nghĩa tiếng Việt
  // =========================================================
  const allExampleMeanings = levelWords.map((w) => w.exampleMeaning || w.meaning);
  const part2IsMcq = isRandomized
    ? shuffleWithRng([true, false, true, false, true, false, true, false, true, false], rng)
    : Array.from({ length: 10 }, (_, idx) => idx % 2 === 0);

  for (let i = 0; i < 10; i++) {
    const word = pickWord(10 + i);
    const sentenceHanzi = word.exampleHanzi || word.hanzi;
    const sentencePinyin = word.examplePinyin || word.pinyin;
    const sentenceMeaning = word.exampleMeaning || word.meaning;

    if (part2IsMcq[i]) {
      // Multiple choice sentence translation
      const options = buildUniqueOptions(
        sentenceMeaning,
        levelWords
          .filter((w) => w.id !== word.id && w.exampleMeaning)
          .map((w) => w.exampleMeaning),
        rng,
        allExampleMeanings
      );
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "translate",
        partLabel: "Phần 2 · Dịch nghĩa",
        kind: "mcq",
        promptVi: "Chọn bản dịch tiếng Việt chính xác nhất cho câu sau:",
        promptHanzi: sentenceHanzi,
        promptPinyin: sentencePinyin,
        audioText: sentenceHanzi,
        options,
        correctAnswer: sentenceMeaning,
        explanationVi: `Câu "${sentenceHanzi}" (${sentencePinyin}) nghĩa là: "${sentenceMeaning}". Từ khóa: ${word.hanzi} (${word.meaning}).`,
      });
    } else {
      // Free-type Vietnamese translation
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "translate",
        partLabel: "Phần 2 · Dịch nghĩa",
        kind: "translate_input",
        promptVi: "Nhập bản dịch tiếng Việt cho câu/từ tiếng Trung sau:",
        promptHanzi: sentenceHanzi,
        promptPinyin: sentencePinyin,
        audioText: sentenceHanzi,
        correctAnswer: sentenceMeaning,
        acceptableAnswers: [sentenceMeaning, word.meaning],
        explanationVi: `Bản dịch chuẩn: "${sentenceMeaning}" (Từ trọng tâm ${word.hanzi}: ${word.meaning}).`,
      });
    }
  }

  // =========================================================
  // PART 3: NHÌN NGHĨA VIẾT CHỮ HÁN (10 câu: 21..30)
  // =========================================================
  for (let i = 0; i < 10; i++) {
    const word = pickWord(20 + i);
    questions.push({
      id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
      number: qNum++,
      part: "write_hanzi",
      partLabel: "Phần 3 · Nhìn nghĩa viết chữ Hán",
      kind: "hanzi_input",
      promptVi: `Viết chữ Hán giản thể cho nghĩa: "${word.meaning}"`,
      expectedPinyin: word.pinyin,
      correctAnswer: word.hanzi,
      explanationVi: `Chữ Hán đúng là 「${word.hanzi}」 (${word.pinyin}) — ${word.meaning}. Mẹo viết: ${word.writingTip}`,
    });
  }

  // =========================================================
  // PART 4: CÂU GIAO TIẾP (10 câu: 31..40)
  // =========================================================
  const levelScenarios = DIALOGUE_SCENARIOS.filter((s) => s.level === level);
  const levelPhrases = COMMUNICATION_PHRASES.filter((p) => p.level === level);

  // Gather candidate conversational items (turns that have a meaningful predecessor + phrases)
  interface ConvPrompt {
    contextVi: string;
    partnerHanzi: string;
    partnerPinyin: string;
    replyHanzi: string;
    replyPinyin: string;
    replyMeaning: string;
  }

  const convPool: ConvPrompt[] = [];
  for (const scen of levelScenarios) {
    for (let t = 1; t < scen.turns.length; t++) {
      const prev = scen.turns[t - 1];
      const curr = scen.turns[t];
      convPool.push({
        contextVi: "",
        partnerHanzi: prev.hanzi,
        partnerPinyin: prev.pinyin,
        replyHanzi: curr.hanzi,
        replyPinyin: curr.pinyin,
        replyMeaning: curr.meaning,
      });
    }
  }
  for (const ph of levelPhrases) {
    convPool.push({
      contextVi: `Chủ đề ${ph.topic}: Bạn muốn diễn đạt ý "${ph.meaning}"`,
      partnerHanzi: "",
      partnerPinyin: "",
      replyHanzi: ph.hanzi,
      replyPinyin: ph.pinyin,
      replyMeaning: ph.meaning,
    });
  }

  const orderedConvPool = isRandomized ? shuffleWithRng(convPool, rng) : convPool;
  const allConvReplies = convPool.map((c) => c.replyHanzi);
  const convStart = isRandomized
    ? 0
    : ((safeExamNum - 1) * 10) % Math.max(1, orderedConvPool.length);

  for (let i = 0; i < 10; i++) {
    const item = orderedConvPool[(convStart + i) % orderedConvPool.length];
    const correctOption = item.replyHanzi;
    const distractorCandidates = convPool
      .filter((c) => c.replyHanzi !== item.replyHanzi)
      .map((c) => c.replyHanzi);
    const options = buildUniqueOptions(
      correctOption,
      distractorCandidates,
      rng,
      allConvReplies
    );

    const convPinyinMap = new Map<string, string>();
    for (const c of convPool) {
      if (c.replyHanzi && c.replyPinyin) convPinyinMap.set(c.replyHanzi, c.replyPinyin);
    }
    questions.push({
      id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
      number: qNum++,
      part: "dialogue",
      partLabel: "Phần 4 · Câu giao tiếp",
      kind: "mcq",
      promptVi: item.partnerHanzi
        ? "Nghe/đọc lời thoại của đối phương và chọn câu phản hồi phù hợp nhất:"
        : "Chọn câu giao tiếp tiếng Trung tự nhiên và chính xác nhất cho tình huống:",
      promptHanzi: item.partnerHanzi || undefined,
      promptPinyin: item.partnerPinyin || undefined,
      contextVi: item.contextVi || undefined,
      audioText: item.partnerHanzi || undefined,
      options,
      optionPinyins: buildOptionPinyins(options, convPinyinMap),
      correctAnswer: correctOption,
      explanationVi: `Câu giao tiếp chuẩn là: ${item.replyHanzi} (${item.replyPinyin}) — "${item.replyMeaning}".`,
    });
  }

  // =========================================================
  // PART 5: ĐỌC HIỂU ĐOẠN VĂN (41..46) & ĐỌC THÀNH TIẾNG (47..50)
  // =========================================================
  const levelPassages = READING_PASSAGES.filter((p) => p.level === level);

  // Build 10 distinct reading passages per HSK level:
  // Exams 1-3 use curated READING_PASSAGES; Exams 4-10 convert distinct DIALOGUE_SCENARIOS into narrative reading texts
  let readingPassage: ExamPassageContext;
  let passageSentences: Array<{ hanzi: string; pinyin: string; meaning: string }>;
  let passageVocab: Array<{ hanzi: string; pinyin: string; meaning: string }>;

  const totalReadingSources = levelPassages.length + levelScenarios.length;
  const chosenReadingIdx = isRandomized
    ? Math.floor(rng() * Math.max(1, totalReadingSources))
    : safeExamNum - 1;

  if (chosenReadingIdx < levelPassages.length) {
    const rp = levelPassages[chosenReadingIdx];
    readingPassage = {
      id: rp.id,
      title: rp.title,
      topic: rp.topic,
      hanzi: rp.hanzi,
      pinyin: rp.pinyin,
      meaning: rp.meaning,
    };
    passageSentences = rp.sentences;
    passageVocab = rp.keyVocabulary.map((kv) => ({
      hanzi: kv.hanzi,
      pinyin: kv.pinyin,
      meaning: kv.meaning,
    }));
  } else {
    const scenIdx =
      (chosenReadingIdx - levelPassages.length) % Math.max(1, levelScenarios.length);
    const scen = levelScenarios[scenIdx];
    readingPassage = {
      id: `rp-scen-h${level}-${safeExamNum}`,
      title: scen.title,
      topic: "Đoạn hội thoại đọc hiểu",
      hanzi: scen.turns.map((t) => `${t.speakerName}: ${t.hanzi}`).join("\n"),
      pinyin: scen.turns.map((t) => `${t.speakerName}: ${t.pinyin}`).join("\n"),
      meaning: scen.turns.map((t) => `${t.speakerName}: ${t.meaning}`).join("\n"),
    };
    passageSentences = scen.turns.map((t) => ({
      hanzi: t.hanzi,
      pinyin: t.pinyin,
      meaning: t.meaning,
    }));
    // Extract 3 relevant vocab words from this level to accompany comprehension
    passageVocab = [0, 1, 2].map((k) => {
      const w = pickWord(15 + k);
      return { hanzi: w.hanzi, pinyin: w.pinyin, meaning: w.meaning };
    });
  }

  // Generate 6 reading comprehension questions (41..46)
  // Q41: Main topic / summary question
  const allTopics = [
    readingPassage.title,
    ...levelPassages.map((p) => p.title),
    ...levelScenarios.map((s) => s.title),
  ];
  const topicOptions = buildUniqueOptions(
    readingPassage.title,
    allTopics.filter((t) => t !== readingPassage.title),
    rng,
    allTopics
  );
  questions.push({
    id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
    number: qNum++,
    part: "reading",
    partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
    kind: "mcq",
    passageId: readingPassage.id,
    promptVi: "Chủ đề chính của bài đọc trên là gì?",
    options: topicOptions,
    correctAnswer: readingPassage.title,
    explanationVi: `Nội dung bài đọc xoay quanh chủ đề "${readingPassage.title}".`,
  });

  // Q42..44: Sentence comprehension questions from the passage
  const orderedSentences = isRandomized
    ? shuffleWithRng(passageSentences, rng)
    : passageSentences;
  for (let s = 0; s < 3; s++) {
    const sent = orderedSentences[s % orderedSentences.length];
    const distractors = [
      ...passageSentences
        .filter((x) => x.hanzi !== sent.hanzi)
        .map((x) => x.meaning),
      ...allExampleMeanings,
    ];
    const options = buildUniqueOptions(
      sent.meaning,
      distractors,
      rng,
      allExampleMeanings
    );
    questions.push({
      id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
      number: qNum++,
      part: "reading",
      partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
      kind: "mcq",
      passageId: readingPassage.id,
      promptVi: `Theo bài đọc, câu 「${sent.hanzi}」 có nghĩa là gì?`,
      promptHanzi: sent.hanzi,
      promptPinyin: sent.pinyin,
      audioText: sent.hanzi,
      options,
      correctAnswer: sent.meaning,
      explanationVi: `"${sent.hanzi}" (${sent.pinyin}) mang nghĩa: "${sent.meaning}".`,
    });
  }

  // Q45..46: Vocabulary/detail comprehension from the passage
  const orderedPassageVocab = isRandomized
    ? shuffleWithRng(passageVocab, rng)
    : passageVocab;
  for (let k = 0; k < 2; k++) {
    const kv = orderedPassageVocab[k % orderedPassageVocab.length];
    if (k === 0) {
      const options = buildUniqueOptions(
        kv.meaning,
        levelWords.filter((w) => w.hanzi !== kv.hanzi).map((w) => w.meaning),
        rng,
        allLevelMeanings
      );
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "reading",
        partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
        kind: "mcq",
        passageId: readingPassage.id,
        promptVi: `Trong bài đọc, từ/cụm 「${kv.hanzi}」 có nghĩa là gì?`,
        promptHanzi: kv.hanzi,
        promptPinyin: kv.pinyin,
        audioText: kv.hanzi,
        options,
        correctAnswer: kv.meaning,
        explanationVi: `Từ "${kv.hanzi}" (${kv.pinyin}) có nghĩa là "${kv.meaning}".`,
      });
    } else {
      const options = buildUniqueOptions(
        kv.pinyin,
        [...makeFakePinyinVariants(kv.pinyin, rng), ...allLevelPinyins],
        rng,
        allLevelPinyins
      );
      questions.push({
        id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
        number: qNum++,
        part: "reading",
        partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
        kind: "mcq",
        passageId: readingPassage.id,
        promptVi: `Chọn phiên âm Pinyin đúng cho từ trọng tâm 「${kv.hanzi}」 trong bài:`,
        promptHanzi: kv.hanzi,
        options,
        correctAnswer: kv.pinyin,
        explanationVi: `Phiên âm chuẩn của "${kv.hanzi}" là "${kv.pinyin}" (${kv.meaning}).`,
      });
    }
  }

  // Q47..50: Đọc thành tiếng bằng Micro (4 câu)
  const speakPool: Array<{ hanzi: string; pinyin: string; meaning: string }> = [
    ...levelPhrases.map((p) => ({
      hanzi: p.hanzi,
      pinyin: p.pinyin,
      meaning: p.meaning,
    })),
    ...workingWords.slice(0, 20).map((w) => ({
      hanzi: w.exampleHanzi || w.hanzi,
      pinyin: w.examplePinyin || w.pinyin,
      meaning: w.exampleMeaning || w.meaning,
    })),
  ];
  const orderedSpeakPool = isRandomized ? shuffleWithRng(speakPool, rng) : speakPool;
  const speakStart = isRandomized
    ? 0
    : ((safeExamNum - 1) * 4) % Math.max(1, orderedSpeakPool.length);
  for (let i = 0; i < 4; i++) {
    const item = orderedSpeakPool[(speakStart + i) % orderedSpeakPool.length];
    questions.push({
      id: `ex-h${level}-e${safeExamNum}-q${qNum}`,
      number: qNum++,
      part: "reading",
      partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
      kind: "speaking_read",
      promptVi: "Bấm Micro và đọc to rõ câu tiếng Trung sau:",
      promptHanzi: item.hanzi,
      promptPinyin: item.pinyin,
      audioText: item.hanzi,
      correctAnswer: item.hanzi,
      expectedPinyin: item.pinyin,
      explanationVi: `Câu đọc mẫu: "${item.hanzi}" (${item.pinyin}) — ${item.meaning}.`,
    });
  }

  // =========================================================
  // PART 6: NGHE CÂU THOẠI TRẢ LỜI, CHỌN CÂU ĐÚNG (51..60)
  // =========================================================
  const part6Questions = buildListeningDialogueQuestions({
    level,
    count: 10,
    idPrefix: `ex-h${level}-e${safeExamNum}`,
    startNumber: qNum,
    rng,
    isRandomized,
    offsetSeed: (safeExamNum - 1) * 5,
  });
  questions.push(...part6Questions);
  qNum += part6Questions.length;

  const paper: ExamPaper = {
    id: `exam-hsk${level}-no${safeExamNum}`,
    level,
    examNumber: safeExamNum,
    title: `Đề số ${safeExamNum} · ${EXAM_THEMES_VI[(safeExamNum - 1) % EXAM_THEMES_VI.length]}`,
    description: `Bài kiểm tra tổng hợp ${questions.length} câu chuẩn HSK ${level}: Từ vựng, Dịch nghĩa, Nhìn nghĩa viết chữ Hán, Giao tiếp, Đọc hiểu/Đọc câu và Nghe câu thoại chọn câu đúng.`,
    readingPassage,
    questions,
  };

  if (!isRandomized) {
    cachedPapers.set(cacheKey, paper);
  }
  return paper;
}

export const LEVEL_UP_QUESTIONS_PER_EXAM = 24;

export function generateLevelUpExamPaper(
  level: HSKLevel,
  extraWords: VocabWord[] = [],
  seed?: number
): ExamPaper {
  const isRandomized = seed !== undefined;
  const cacheKey = `levelup-${level}-${extraWords.length}`;
  if (!isRandomized && cachedPapers.has(cacheKey)) {
    return cachedPapers.get(cacheKey)!;
  }

  const rng = createRng(isRandomized ? seed >>> 0 : level * 99991 + 777);
  const levelWords = [...INITIAL_VOCABULARY, ...extraWords].filter(
    (w) => w.level === level
  );
  const allLevelMeanings = levelWords.map((w) => w.meaning);
  const allLevelHanzi = levelWords.map((w) => w.hanzi);
  const allLevelPinyins = levelWords.map((w) => w.pinyin);
  const shuffledWords = shuffleWithRng(levelWords, rng);
  const pickWord = (idx: number): VocabWord =>
    shuffledWords[idx % shuffledWords.length] || levelWords[idx % levelWords.length];

  const questions: ExamQuestion[] = [];
  let qNum = 1;

  // PART 1: TỪ VỰNG (4 câu)
  const luSubTypes = isRandomized
    ? shuffleWithRng([0, 1, 2, Math.floor(rng() * 3)], rng)
    : [0, 1, 2, 0];
  for (let i = 0; i < 4; i++) {
    const word = pickWord(i);
    const subType = luSubTypes[i];
    if (subType === 0) {
      const options = buildUniqueOptions(
        word.meaning,
        levelWords.filter((w) => w.id !== word.id).map((w) => w.meaning),
        rng,
        allLevelMeanings
      );
      questions.push({
        id: `lu-h${level}-q${qNum}`,
        number: qNum++,
        part: "vocab",
        partLabel: "Phần 1 · Từ vựng",
        kind: "mcq",
        promptVi: `Chọn nghĩa tiếng Việt đúng của từ 「${word.hanzi}」:`,
        promptHanzi: word.hanzi,
        promptPinyin: word.pinyin,
        audioText: word.hanzi,
        options,
        correctAnswer: word.meaning,
        explanationVi: `${word.hanzi} (${word.pinyin}) có nghĩa là "${word.meaning}". Ví dụ: ${word.exampleHanzi} (${word.exampleMeaning}).`,
      });
    } else if (subType === 1) {
      const toneVariants = makeFakePinyinVariants(word.pinyin, rng);
      const options = buildUniqueOptions(
        word.pinyin,
        [...toneVariants, ...levelWords.filter((w) => w.id !== word.id).map((w) => w.pinyin)],
        rng,
        allLevelPinyins
      );
      questions.push({
        id: `lu-h${level}-q${qNum}`,
        number: qNum++,
        part: "vocab",
        partLabel: "Phần 1 · Từ vựng",
        kind: "mcq",
        promptVi: `Chọn phiên âm Pinyin chuẩn xác cho từ 「${word.hanzi}」:`,
        promptHanzi: word.hanzi,
        options,
        correctAnswer: word.pinyin,
        explanationVi: `Chữ "${word.hanzi}" đọc chuẩn là "${word.pinyin}", nghĩa là "${word.meaning}".`,
      });
    } else {
      let clozeWord = word;
      if (!clozeWord.exampleHanzi || !clozeWord.exampleHanzi.includes(clozeWord.hanzi)) {
        const replacement = shuffledWords.find(
          (w) => w.exampleHanzi && w.exampleHanzi.includes(w.hanzi)
        );
        if (replacement) clozeWord = replacement;
      }
      const hasWord = clozeWord.exampleHanzi && clozeWord.exampleHanzi.includes(clozeWord.hanzi);
      const maskedSentence = hasWord
        ? clozeWord.exampleHanzi.replace(clozeWord.hanzi, " ______ ")
        : "______";
      const options = buildUniqueOptions(
        clozeWord.hanzi,
        levelWords.filter((w) => w.id !== clozeWord.id).map((w) => w.hanzi),
        rng,
        allLevelHanzi
      );
      const clozePinyinMap = new Map<string, string>();
      for (const w of levelWords) {
        if (w.hanzi && w.pinyin) clozePinyinMap.set(w.hanzi, w.pinyin);
      }
      const maskedPinyin =
        clozeWord.examplePinyin && clozeWord.pinyin
          ? clozeWord.examplePinyin.replace(clozeWord.pinyin, " ______ ")
          : undefined;
      questions.push({
        id: `lu-h${level}-q${qNum}`,
        number: qNum++,
        part: "vocab",
        partLabel: "Phần 1 · Từ vựng",
        kind: "mcq",
        promptVi: "Chọn từ chữ Hán thích hợp điền vào chỗ trống:",
        promptHanzi: maskedSentence,
        promptPinyin: maskedPinyin && maskedPinyin !== clozeWord.examplePinyin ? maskedPinyin : undefined,
        options,
        optionPinyins: buildOptionPinyins(options, clozePinyinMap),
        correctAnswer: clozeWord.hanzi,
        explanationVi: `Đáp án đúng là ${clozeWord.hanzi} (${clozeWord.pinyin} — ${clozeWord.meaning}). Câu hoàn chỉnh: ${clozeWord.exampleHanzi}.`,
      });
    }
  }

  // PART 2: DỊCH NGHĨA (4 câu: 2 MCQ + 2 tự gõ)
  const allExampleMeanings = levelWords.map((w) => w.exampleMeaning || w.meaning);
  const luTranslateMcq = isRandomized
    ? shuffleWithRng([true, true, false, false], rng)
    : [true, true, false, false];
  for (let i = 0; i < 4; i++) {
    const word = pickWord(4 + i);
    const sentenceHanzi = word.exampleHanzi || word.hanzi;
    const sentencePinyin = word.examplePinyin || word.pinyin;
    const sentenceMeaning = word.exampleMeaning || word.meaning;

    if (luTranslateMcq[i]) {
      const options = buildUniqueOptions(
        sentenceMeaning,
        levelWords
          .filter((w) => w.id !== word.id && w.exampleMeaning)
          .map((w) => w.exampleMeaning),
        rng,
        allExampleMeanings
      );
      questions.push({
        id: `lu-h${level}-q${qNum}`,
        number: qNum++,
        part: "translate",
        partLabel: "Phần 2 · Dịch nghĩa",
        kind: "mcq",
        promptVi: "Chọn bản dịch tiếng Việt chính xác nhất cho câu sau:",
        promptHanzi: sentenceHanzi,
        promptPinyin: sentencePinyin,
        audioText: sentenceHanzi,
        options,
        correctAnswer: sentenceMeaning,
        explanationVi: `Câu "${sentenceHanzi}" (${sentencePinyin}) nghĩa là: "${sentenceMeaning}".`,
      });
    } else {
      questions.push({
        id: `lu-h${level}-q${qNum}`,
        number: qNum++,
        part: "translate",
        partLabel: "Phần 2 · Dịch nghĩa",
        kind: "translate_input",
        promptVi: "Nhập bản dịch tiếng Việt cho câu/từ tiếng Trung sau:",
        promptHanzi: sentenceHanzi,
        promptPinyin: sentencePinyin,
        audioText: sentenceHanzi,
        correctAnswer: sentenceMeaning,
        acceptableAnswers: [sentenceMeaning, word.meaning],
        explanationVi: `Bản dịch chuẩn: "${sentenceMeaning}".`,
      });
    }
  }

  // PART 3: NHÌN NGHĨA VIẾT CHỮ HÁN (4 câu)
  for (let i = 0; i < 4; i++) {
    const word = pickWord(8 + i);
    questions.push({
      id: `lu-h${level}-q${qNum}`,
      number: qNum++,
      part: "write_hanzi",
      partLabel: "Phần 3 · Nhìn nghĩa viết chữ Hán",
      kind: "hanzi_input",
      promptVi: `Viết chữ Hán giản thể cho nghĩa: "${word.meaning}"`,
      expectedPinyin: word.pinyin,
      correctAnswer: word.hanzi,
      explanationVi: `Chữ Hán đúng là 「${word.hanzi}」 (${word.pinyin}) — ${word.meaning}.`,
    });
  }

  // PART 4: CÂU GIAO TIẾP (4 câu)
  const levelScenarios = DIALOGUE_SCENARIOS.filter((s) => s.level === level);
  const levelPhrases = COMMUNICATION_PHRASES.filter((p) => p.level === level);
  const convPool: Array<{
    contextVi: string;
    partnerHanzi: string;
    partnerPinyin: string;
    replyHanzi: string;
    replyPinyin: string;
    replyMeaning: string;
  }> = [];
  for (const scen of levelScenarios) {
    for (let t = 1; t < scen.turns.length; t++) {
      const prev = scen.turns[t - 1];
      const curr = scen.turns[t];
      convPool.push({
        contextVi: "",
        partnerHanzi: prev.hanzi,
        partnerPinyin: prev.pinyin,
        replyHanzi: curr.hanzi,
        replyPinyin: curr.pinyin,
        replyMeaning: curr.meaning,
      });
    }
  }
  for (const ph of levelPhrases) {
    convPool.push({
      contextVi: `Chủ đề ${ph.topic}: Bạn muốn diễn đạt ý "${ph.meaning}"`,
      partnerHanzi: "",
      partnerPinyin: "",
      replyHanzi: ph.hanzi,
      replyPinyin: ph.pinyin,
      replyMeaning: ph.meaning,
    });
  }
  const shuffledConv = shuffleWithRng(convPool, rng);
  const allConvReplies = convPool.map((c) => c.replyHanzi);
  for (let i = 0; i < 4; i++) {
    const item = shuffledConv[i % shuffledConv.length];
    const options = buildUniqueOptions(
      item.replyHanzi,
      convPool.filter((c) => c.replyHanzi !== item.replyHanzi).map((c) => c.replyHanzi),
      rng,
      allConvReplies
    );
    const convPinyinMap = new Map<string, string>();
    for (const c of convPool) {
      if (c.replyHanzi && c.replyPinyin) convPinyinMap.set(c.replyHanzi, c.replyPinyin);
    }
    questions.push({
      id: `lu-h${level}-q${qNum}`,
      number: qNum++,
      part: "dialogue",
      partLabel: "Phần 4 · Câu giao tiếp",
      kind: "mcq",
      promptVi: item.partnerHanzi
        ? "Nghe/đọc lời thoại của đối phương và chọn câu phản hồi phù hợp nhất:"
        : "Chọn câu giao tiếp tiếng Trung tự nhiên nhất cho tình huống:",
      promptHanzi: item.partnerHanzi || undefined,
      promptPinyin: item.partnerPinyin || undefined,
      contextVi: item.contextVi || undefined,
      audioText: item.partnerHanzi || undefined,
      options,
      optionPinyins: buildOptionPinyins(options, convPinyinMap),
      correctAnswer: item.replyHanzi,
      explanationVi: `Câu giao tiếp chuẩn là: ${item.replyHanzi} (${item.replyPinyin}) — "${item.replyMeaning}".`,
    });
  }

  // PART 5: ĐỌC HIỂU & ĐỌC THÀNH TIẾNG (4 câu: 2 đọc hiểu + 2 đọc Micro)
  const levelPassages = READING_PASSAGES.filter((p) => p.level === level);
  const rp = isRandomized
    ? levelPassages[Math.floor(rng() * Math.max(1, levelPassages.length))]
    : levelPassages[levelPassages.length - 1] || levelPassages[0];
  let readingPassage: ExamPassageContext;
  let passageSentences: Array<{ hanzi: string; pinyin: string; meaning: string }>;

  if (rp) {
    readingPassage = {
      id: rp.id,
      title: rp.title,
      topic: rp.topic,
      hanzi: rp.hanzi,
      pinyin: rp.pinyin,
      meaning: rp.meaning,
    };
    passageSentences = rp.sentences;
  } else {
    const scen = isRandomized
      ? levelScenarios[Math.floor(rng() * Math.max(1, levelScenarios.length))]
      : levelScenarios[0];
    readingPassage = {
      id: `lu-scen-h${level}`,
      title: scen.title,
      topic: "Đoạn hội thoại đọc hiểu",
      hanzi: scen.turns.map((t) => `${t.speakerName}: ${t.hanzi}`).join("\n"),
      pinyin: scen.turns.map((t) => `${t.speakerName}: ${t.pinyin}`).join("\n"),
      meaning: scen.turns.map((t) => `${t.speakerName}: ${t.meaning}`).join("\n"),
    };
    passageSentences = scen.turns.map((t) => ({
      hanzi: t.hanzi,
      pinyin: t.pinyin,
      meaning: t.meaning,
    }));
  }

  const allTopics = [
    readingPassage.title,
    ...levelPassages.map((p) => p.title),
    ...levelScenarios.map((s) => s.title),
  ];
  questions.push({
    id: `lu-h${level}-q${qNum}`,
    number: qNum++,
    part: "reading",
    partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
    kind: "mcq",
    passageId: readingPassage.id,
    promptVi: "Chủ đề chính của bài đọc trên là gì?",
    options: buildUniqueOptions(
      readingPassage.title,
      allTopics.filter((t) => t !== readingPassage.title),
      rng,
      allTopics
    ),
    correctAnswer: readingPassage.title,
    explanationVi: `Nội dung bài đọc xoay quanh chủ đề "${readingPassage.title}".`,
  });

  const sent0 = isRandomized
    ? passageSentences[Math.floor(rng() * Math.max(1, passageSentences.length))]
    : passageSentences[0];
  const distractors0 = [
    ...passageSentences.filter((x) => x.hanzi !== sent0.hanzi).map((x) => x.meaning),
    ...allExampleMeanings,
  ];
  questions.push({
    id: `lu-h${level}-q${qNum}`,
    number: qNum++,
    part: "reading",
    partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
    kind: "mcq",
    passageId: readingPassage.id,
    promptVi: `Theo bài đọc, câu 「${sent0.hanzi}」 có nghĩa là gì?`,
    promptHanzi: sent0.hanzi,
    promptPinyin: sent0.pinyin,
    audioText: sent0.hanzi,
    options: buildUniqueOptions(sent0.meaning, distractors0, rng, allExampleMeanings),
    correctAnswer: sent0.meaning,
    explanationVi: `"${sent0.hanzi}" (${sent0.pinyin}) mang nghĩa: "${sent0.meaning}".`,
  });

  const speakPool = [
    ...levelPhrases.map((p) => ({
      hanzi: p.hanzi,
      pinyin: p.pinyin,
      meaning: p.meaning,
    })),
    ...shuffledWords.slice(0, 10).map((w) => ({
      hanzi: w.exampleHanzi || w.hanzi,
      pinyin: w.examplePinyin || w.pinyin,
      meaning: w.exampleMeaning || w.meaning,
    })),
  ];
  const shuffledSpeak = shuffleWithRng(speakPool, rng);
  for (let i = 0; i < 2; i++) {
    const item = shuffledSpeak[i % shuffledSpeak.length];
    questions.push({
      id: `lu-h${level}-q${qNum}`,
      number: qNum++,
      part: "reading",
      partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
      kind: "speaking_read",
      promptVi: "Bấm Micro và đọc to rõ câu tiếng Trung sau:",
      promptHanzi: item.hanzi,
      promptPinyin: item.pinyin,
      audioText: item.hanzi,
      correctAnswer: item.hanzi,
      expectedPinyin: item.pinyin,
      explanationVi: `Câu đọc mẫu: "${item.hanzi}" (${item.pinyin}) — ${item.meaning}.`,
    });
  }

  // PART 6: NGHE CÂU THOẠI CHỌN CÂU ĐÚNG (4 câu)
  const luListeningQuestions = buildListeningDialogueQuestions({
    level,
    count: 4,
    idPrefix: `lu-h${level}`,
    startNumber: qNum,
    rng,
    isRandomized,
    offsetSeed: 2,
  });
  questions.push(...luListeningQuestions);
  qNum += luListeningQuestions.length;

  const nextLabel =
    level < 9
      ? `Bài test lên cấp HSK ${level} → HSK ${level + 1}`
      : "Bài test hoàn thành cấp bậc HSK 9";
  const requiredCount = Math.ceil(questions.length * LEVEL_UP_PASS_RATIO);
  const paper: ExamPaper = {
    id: `levelup-hsk${level}`,
    level,
    examNumber: 0,
    title: nextLabel,
    description:
      level < 9
        ? `Đạt tối thiểu ${LEVEL_UP_PASS_PERCENT}% (${requiredCount}/${questions.length} câu) để mở khóa HSK ${level + 1}. Các mục chưa đạt 100% cần thi bổ sung sau đó để mở cấp tiếp nữa.`
        : `Đạt tối thiểu ${LEVEL_UP_PASS_PERCENT}% (${requiredCount}/${questions.length} câu) để hoàn tất cấp bậc HSK 9.`,
    readingPassage,
    questions,
    isLevelUpExam: true,
    passPercentage: LEVEL_UP_PASS_PERCENT,
  };

  if (!isRandomized) {
    cachedPapers.set(cacheKey, paper);
  }
  return paper;
}

export function generateRemedialExamPaper(
  level: HSKLevel,
  pendingParts: ExamPartId[],
  extraWords: VocabWord[] = [],
  seed?: number
): ExamPaper {
  const isRandomized = seed !== undefined;
  const partsToTest: ExamPartId[] =
    pendingParts.length > 0
      ? pendingParts
      : ["vocab", "translate", "write_hanzi", "dialogue", "reading", "listening_dialogue"];
  const cacheKey = `remedial-${level}-${partsToTest.join(",")}-${extraWords.length}`;
  if (!isRandomized && cachedPapers.has(cacheKey)) {
    return cachedPapers.get(cacheKey)!;
  }

  const rng = createRng(isRandomized ? seed >>> 0 : level * 55553 + 313);
  const levelWords = [...INITIAL_VOCABULARY, ...extraWords].filter(
    (w) => w.level === level
  );
  const allLevelMeanings = levelWords.map((w) => w.meaning);
  const allLevelHanzi = levelWords.map((w) => w.hanzi);
  const allLevelPinyins = levelWords.map((w) => w.pinyin);
  const shuffledWords = shuffleWithRng(levelWords, rng);
  const pickWord = (idx: number): VocabWord =>
    shuffledWords[(isRandomized ? idx : idx + 17) % shuffledWords.length] ||
    levelWords[idx % levelWords.length];

  const questions: ExamQuestion[] = [];
  let qNum = 1;

  if (partsToTest.includes("vocab")) {
    const remSubTypes = isRandomized
      ? shuffleWithRng([0, 1, 2, Math.floor(rng() * 3)], rng)
      : [0, 1, 2, 0];
    for (let i = 0; i < 4; i++) {
      const word = pickWord(i);
      const subType = remSubTypes[i];
      if (subType === 0) {
        questions.push({
          id: `rem-h${level}-q${qNum}`,
          number: qNum++,
          part: "vocab",
          partLabel: "Phần 1 · Từ vựng",
          kind: "mcq",
          promptVi: `Chọn nghĩa tiếng Việt đúng của từ 「${word.hanzi}」:`,
          promptHanzi: word.hanzi,
          promptPinyin: word.pinyin,
          audioText: word.hanzi,
          options: buildUniqueOptions(
            word.meaning,
            levelWords.filter((w) => w.id !== word.id).map((w) => w.meaning),
            rng,
            allLevelMeanings
          ),
          correctAnswer: word.meaning,
          explanationVi: `${word.hanzi} (${word.pinyin}) có nghĩa là "${word.meaning}".`,
        });
      } else if (subType === 1) {
        const toneVariants = makeFakePinyinVariants(word.pinyin, rng);
        questions.push({
          id: `rem-h${level}-q${qNum}`,
          number: qNum++,
          part: "vocab",
          partLabel: "Phần 1 · Từ vựng",
          kind: "mcq",
          promptVi: `Chọn phiên âm Pinyin chuẩn xác cho từ 「${word.hanzi}」:`,
          promptHanzi: word.hanzi,
          options: buildUniqueOptions(
            word.pinyin,
            [...toneVariants, ...levelWords.filter((w) => w.id !== word.id).map((w) => w.pinyin)],
            rng,
            allLevelPinyins
          ),
          correctAnswer: word.pinyin,
          explanationVi: `Chữ "${word.hanzi}" đọc chuẩn là "${word.pinyin}", nghĩa là "${word.meaning}".`,
        });
      } else {
        let clozeWord = word;
        if (!clozeWord.exampleHanzi || !clozeWord.exampleHanzi.includes(clozeWord.hanzi)) {
          const replacement = shuffledWords.find(
            (w) => w.exampleHanzi && w.exampleHanzi.includes(w.hanzi)
          );
          if (replacement) clozeWord = replacement;
        }
        const hasWord = clozeWord.exampleHanzi && clozeWord.exampleHanzi.includes(clozeWord.hanzi);
        const maskedSentence = hasWord
          ? clozeWord.exampleHanzi.replace(clozeWord.hanzi, " ______ ")
          : "______";
        const clozeOpts = buildUniqueOptions(
          clozeWord.hanzi,
          levelWords.filter((w) => w.id !== clozeWord.id).map((w) => w.hanzi),
          rng,
          allLevelHanzi
        );
        const clozePinyinMap = new Map<string, string>();
        for (const w of levelWords) {
          if (w.hanzi && w.pinyin) clozePinyinMap.set(w.hanzi, w.pinyin);
        }
        const maskedPinyin =
          clozeWord.examplePinyin && clozeWord.pinyin
            ? clozeWord.examplePinyin.replace(clozeWord.pinyin, " ______ ")
            : undefined;
        questions.push({
          id: `rem-h${level}-q${qNum}`,
          number: qNum++,
          part: "vocab",
          partLabel: "Phần 1 · Từ vựng",
          kind: "mcq",
          promptVi: "Chọn từ chữ Hán thích hợp điền vào chỗ trống:",
          promptHanzi: maskedSentence,
          promptPinyin: maskedPinyin && maskedPinyin !== clozeWord.examplePinyin ? maskedPinyin : undefined,
          options: clozeOpts,
          optionPinyins: buildOptionPinyins(clozeOpts, clozePinyinMap),
          correctAnswer: clozeWord.hanzi,
          explanationVi: `Đáp án đúng là ${clozeWord.hanzi} (${clozeWord.pinyin} — ${clozeWord.meaning}).`,
        });
      }
    }
  }

  const allExampleMeanings = levelWords.map((w) => w.exampleMeaning || w.meaning);
  if (partsToTest.includes("translate")) {
    for (let i = 0; i < 4; i++) {
      const word = pickWord(4 + i);
      const sentenceHanzi = word.exampleHanzi || word.hanzi;
      const sentencePinyin = word.examplePinyin || word.pinyin;
      const sentenceMeaning = word.exampleMeaning || word.meaning;
      if (i < 2) {
        questions.push({
          id: `rem-h${level}-q${qNum}`,
          number: qNum++,
          part: "translate",
          partLabel: "Phần 2 · Dịch nghĩa",
          kind: "mcq",
          promptVi: "Chọn bản dịch tiếng Việt chính xác nhất cho câu sau:",
          promptHanzi: sentenceHanzi,
          promptPinyin: sentencePinyin,
          audioText: sentenceHanzi,
          options: buildUniqueOptions(
            sentenceMeaning,
            levelWords
              .filter((w) => w.id !== word.id && w.exampleMeaning)
              .map((w) => w.exampleMeaning),
            rng,
            allExampleMeanings
          ),
          correctAnswer: sentenceMeaning,
          explanationVi: `Câu "${sentenceHanzi}" (${sentencePinyin}) nghĩa là: "${sentenceMeaning}".`,
        });
      } else {
        questions.push({
          id: `rem-h${level}-q${qNum}`,
          number: qNum++,
          part: "translate",
          partLabel: "Phần 2 · Dịch nghĩa",
          kind: "translate_input",
          promptVi: "Nhập bản dịch tiếng Việt cho câu/từ tiếng Trung sau:",
          promptHanzi: sentenceHanzi,
          promptPinyin: sentencePinyin,
          audioText: sentenceHanzi,
          correctAnswer: sentenceMeaning,
          acceptableAnswers: [sentenceMeaning, word.meaning],
          explanationVi: `Bản dịch chuẩn: "${sentenceMeaning}".`,
        });
      }
    }
  }

  if (partsToTest.includes("write_hanzi")) {
    for (let i = 0; i < 4; i++) {
      const word = pickWord(8 + i);
      questions.push({
        id: `rem-h${level}-q${qNum}`,
        number: qNum++,
        part: "write_hanzi",
        partLabel: "Phần 3 · Nhìn nghĩa viết chữ Hán",
        kind: "hanzi_input",
        promptVi: `Viết chữ Hán giản thể cho nghĩa: "${word.meaning}"`,
        expectedPinyin: word.pinyin,
        correctAnswer: word.hanzi,
        explanationVi: `Chữ Hán đúng là 「${word.hanzi}」 (${word.pinyin}) — ${word.meaning}.`,
      });
    }
  }

  const levelScenarios = DIALOGUE_SCENARIOS.filter((s) => s.level === level);
  const levelPhrases = COMMUNICATION_PHRASES.filter((p) => p.level === level);
  if (partsToTest.includes("dialogue")) {
    const convPool: Array<{
      contextVi: string;
      partnerHanzi: string;
      partnerPinyin: string;
      replyHanzi: string;
      replyPinyin: string;
      replyMeaning: string;
    }> = [];
    for (const scen of levelScenarios) {
      for (let t = 1; t < scen.turns.length; t++) {
        const prev = scen.turns[t - 1];
        const curr = scen.turns[t];
        convPool.push({
          contextVi: "",
          partnerHanzi: prev.hanzi,
          partnerPinyin: prev.pinyin,
          replyHanzi: curr.hanzi,
          replyPinyin: curr.pinyin,
          replyMeaning: curr.meaning,
        });
      }
    }
    for (const ph of levelPhrases) {
      convPool.push({
        contextVi: `Chủ đề ${ph.topic}: Bạn muốn diễn đạt ý "${ph.meaning}"`,
        partnerHanzi: "",
        partnerPinyin: "",
        replyHanzi: ph.hanzi,
        replyPinyin: ph.pinyin,
        replyMeaning: ph.meaning,
      });
    }
    const shuffledConv = shuffleWithRng(convPool, rng);
    const allConvReplies = convPool.map((c) => c.replyHanzi);
    for (let i = 0; i < 4; i++) {
      const item = shuffledConv[(i + 5) % shuffledConv.length];
      const convOpts = buildUniqueOptions(
        item.replyHanzi,
        convPool.filter((c) => c.replyHanzi !== item.replyHanzi).map((c) => c.replyHanzi),
        rng,
        allConvReplies
      );
      const convPinyinMap = new Map<string, string>();
      for (const c of convPool) {
        if (c.replyHanzi && c.replyPinyin) convPinyinMap.set(c.replyHanzi, c.replyPinyin);
      }
      questions.push({
        id: `rem-h${level}-q${qNum}`,
        number: qNum++,
        part: "dialogue",
        partLabel: "Phần 4 · Câu giao tiếp",
        kind: "mcq",
        promptVi: item.partnerHanzi
          ? "Nghe/đọc lời thoại của đối phương và chọn câu phản hồi phù hợp nhất:"
          : "Chọn câu giao tiếp tiếng Trung tự nhiên nhất cho tình huống:",
        promptHanzi: item.partnerHanzi || undefined,
        promptPinyin: item.partnerPinyin || undefined,
        contextVi: item.contextVi || undefined,
        audioText: item.partnerHanzi || undefined,
        options: convOpts,
        optionPinyins: buildOptionPinyins(convOpts, convPinyinMap),
        correctAnswer: item.replyHanzi,
        explanationVi: `Câu giao tiếp chuẩn là: ${item.replyHanzi} (${item.replyPinyin}) — "${item.replyMeaning}".`,
      });
    }
  }

  const levelPassages = READING_PASSAGES.filter((p) => p.level === level);
  const rp = isRandomized
    ? levelPassages[Math.floor(rng() * Math.max(1, levelPassages.length))]
    : levelPassages[0];
  let readingPassage: ExamPassageContext;
  let passageSentences: Array<{ hanzi: string; pinyin: string; meaning: string }>;

  if (rp) {
    readingPassage = {
      id: rp.id,
      title: rp.title,
      topic: rp.topic,
      hanzi: rp.hanzi,
      pinyin: rp.pinyin,
      meaning: rp.meaning,
    };
    passageSentences = rp.sentences;
  } else {
    const scen = isRandomized
      ? levelScenarios[Math.floor(rng() * Math.max(1, levelScenarios.length))]
      : levelScenarios[0];
    readingPassage = {
      id: `rem-scen-h${level}`,
      title: scen.title,
      topic: "Đoạn hội thoại đọc hiểu",
      hanzi: scen.turns.map((t) => `${t.speakerName}: ${t.hanzi}`).join("\n"),
      pinyin: scen.turns.map((t) => `${t.speakerName}: ${t.pinyin}`).join("\n"),
      meaning: scen.turns.map((t) => `${t.speakerName}: ${t.meaning}`).join("\n"),
    };
    passageSentences = scen.turns.map((t) => ({
      hanzi: t.hanzi,
      pinyin: t.pinyin,
      meaning: t.meaning,
    }));
  }

  if (partsToTest.includes("reading")) {
    const allTopics = [
      readingPassage.title,
      ...levelPassages.map((p) => p.title),
      ...levelScenarios.map((s) => s.title),
    ];
    questions.push({
      id: `rem-h${level}-q${qNum}`,
      number: qNum++,
      part: "reading",
      partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
      kind: "mcq",
      passageId: readingPassage.id,
      promptVi: "Chủ đề chính của bài đọc trên là gì?",
      options: buildUniqueOptions(
        readingPassage.title,
        allTopics.filter((t) => t !== readingPassage.title),
        rng,
        allTopics
      ),
      correctAnswer: readingPassage.title,
      explanationVi: `Nội dung bài đọc xoay quanh chủ đề "${readingPassage.title}".`,
    });

    const sent = isRandomized
      ? passageSentences[Math.floor(rng() * Math.max(1, passageSentences.length))]
      : passageSentences[Math.min(1, passageSentences.length - 1)];
    const distractors = [
      ...passageSentences.filter((x) => x.hanzi !== sent.hanzi).map((x) => x.meaning),
      ...allExampleMeanings,
    ];
    questions.push({
      id: `rem-h${level}-q${qNum}`,
      number: qNum++,
      part: "reading",
      partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
      kind: "mcq",
      passageId: readingPassage.id,
      promptVi: `Theo bài đọc, câu 「${sent.hanzi}」 có nghĩa là gì?`,
      promptHanzi: sent.hanzi,
      promptPinyin: sent.pinyin,
      audioText: sent.hanzi,
      options: buildUniqueOptions(sent.meaning, distractors, rng, allExampleMeanings),
      correctAnswer: sent.meaning,
      explanationVi: `"${sent.hanzi}" (${sent.pinyin}) mang nghĩa: "${sent.meaning}".`,
    });

    const speakPool = [
      ...levelPhrases.map((p) => ({
        hanzi: p.hanzi,
        pinyin: p.pinyin,
        meaning: p.meaning,
      })),
      ...shuffledWords.slice(0, 10).map((w) => ({
        hanzi: w.exampleHanzi || w.hanzi,
        pinyin: w.examplePinyin || w.pinyin,
        meaning: w.exampleMeaning || w.meaning,
      })),
    ];
    const shuffledSpeak = shuffleWithRng(speakPool, rng);
    for (let i = 0; i < 2; i++) {
      const item = shuffledSpeak[(i + 3) % shuffledSpeak.length];
      questions.push({
        id: `rem-h${level}-q${qNum}`,
        number: qNum++,
        part: "reading",
        partLabel: "Phần 5 · Đọc hiểu & Đọc câu",
        kind: "speaking_read",
        promptVi: "Bấm Micro và đọc to rõ câu tiếng Trung sau:",
        promptHanzi: item.hanzi,
        promptPinyin: item.pinyin,
        audioText: item.hanzi,
        correctAnswer: item.hanzi,
        expectedPinyin: item.pinyin,
        explanationVi: `Câu đọc mẫu: "${item.hanzi}" (${item.pinyin}) — ${item.meaning}.`,
      });
    }
  }

  if (partsToTest.includes("listening_dialogue")) {
    const remListeningQuestions = buildListeningDialogueQuestions({
      level,
      count: 4,
      idPrefix: `rem-h${level}`,
      startNumber: qNum,
      rng,
      isRandomized,
      offsetSeed: 4,
    });
    questions.push(...remListeningQuestions);
    qNum += remListeningQuestions.length;
  }

  const partLabels = EXAM_PARTS_META.filter((m) => partsToTest.includes(m.id))
    .map((m) => m.shortLabel)
    .join(", ");

  const paper: ExamPaper = {
    id: `remedial-hsk${level}`,
    level,
    examNumber: -1,
    title: `Thi bổ sung HSK ${level} (Mục chưa đạt 100%)`,
    description: `Thi lại các hạng mục còn thiếu của HSK ${level}: ${partLabels}. Cần đạt 100% (${questions.length}/${questions.length} câu) để đủ điều kiện mở HSK ${Math.min(9, level + 2)}.`,
    readingPassage,
    questions,
    isRemedialExam: true,
    targetParts: partsToTest,
    passPercentage: 100,
  };

  if (!isRandomized) {
    cachedPapers.set(cacheKey, paper);
  }
  return paper;
}

export function getRecommendedMockMinutes(level: HSKLevel): number {
  if (level <= 2) return 45;
  if (level <= 4) return 65;
  if (level <= 6) return 85;
  return 105;
}

export function generateMockExamPaper(
  level: HSKLevel,
  extraWords: VocabWord[] = [],
  durationMinutes = getRecommendedMockMinutes(level),
  seed?: number
): ExamPaper {
  const baseSeed = seed ?? (level * 88801 + 2026);
  const basePaper = generateExamPaper(level, 10, extraWords, baseSeed);
  return {
    ...basePaper,
    id: `mock-hsk${level}`,
    examNumber: 99,
    title: `Đề thi thử chuẩn HSK ${level} (Mock Exam)`,
    description: `Mô phỏng bài thi HSK ${level} chuẩn 60 câu (6 kỹ năng: Từ vựng, Dịch nghĩa, Viết chữ Hán, Giao tiếp, Đọc hiểu & Nghe câu thoại) quy đổi thang 300 điểm trong ${durationMinutes} phút.`,
    isMockExam: true,
    mockDurationMinutes: durationMinutes,
    passPercentage: 60,
  };
}

