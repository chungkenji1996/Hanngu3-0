import { COMMUNICATION_PHRASES } from "../data/dialogues/phrases";
import { DIALOGUE_SCENARIOS, INITIAL_VOCABULARY } from "../data/hskCurriculum";
import { lookupCharacterRadical } from "../data/radicals";
import { READING_PASSAGES } from "../data/readingPassages";
import { TRANSLATION_SENTENCES } from "../data/translationSentences";
import {
  DialogueEvaluation,
  DialogueScenario,
  HanziAnalysisResult,
  HanziCharacterBreakdown,
  ParagraphKeyVocab,
  ParagraphSentenceBreakdown,
  ParagraphTranslationResult,
  PassageHanziWriteEval,
  PassageTranslationEval,
  QuickReplyOption,
  RoleplayMessage,
  SpeakingCharComparison,
  SpeakingCharCorrection,
  SpeakingEvaluation,
  VocabWord,
} from "../types/hsk";
import {
  canonicalizePinyin,
  extractHanziChars,
  normalizeHanzi,
  normalizeVietnamese,
} from "./chineseHelpers";

// ================= SHARED DICTIONARY & SENTENCE CORPUS INDEX =================

interface LexiconIndex {
  wordMap: Map<string, VocabWord>;
  charPinyinMap: Map<string, string>;
  charMeaningMap: Map<string, string>;
  maxWordLen: number;
  sentenceMap: Map<string, { hanzi: string; pinyin: string; meaning: string }>;
  viToZhList: Array<{ viNorm: string; hanzi: string; pinyin: string; meaning: string }>;
}

let cachedLexicon: LexiconIndex | null = null;
let cachedExtraCount = -1;

const TONE_VOWELS: Record<string, number> = {
  ā: 1, á: 2, ǎ: 3, à: 4,
  ē: 1, é: 2, ě: 3, è: 4,
  ī: 1, í: 2, ǐ: 3, ì: 4,
  ō: 1, ó: 2, ǒ: 3, ò: 4,
  ū: 1, ú: 2, ǔ: 3, ù: 4,
  ǖ: 1, ǘ: 2, ǚ: 3, ǜ: 4,
};

function splitPinyinSyllables(pinyin: string, expectedCount?: number): string[] {
  const cleaned = String(pinyin || "")
    .replace(/[，。！？、；：“”‘’（）().,!?;:'"…—]/g, " ")
    .trim();
  if (!cleaned) return [];
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  if (!expectedCount || rawTokens.length === expectedCount) {
    return rawTokens;
  }
  // If joined multi-syllable Pinyin tokens exist (e.g. "péngyou"), attempt gentle vowel-cluster split
  if (rawTokens.length < expectedCount) {
    const expanded: string[] = [];
    for (const tok of rawTokens) {
      const sub = tok.match(/[^aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]*(?:[aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+[ng]*)/gi);
      if (sub && sub.length > 1 && expanded.length + sub.length <= expectedCount + 2) {
        expanded.push(...sub);
      } else {
        expanded.push(tok);
      }
    }
    return expanded;
  }
  return rawTokens;
}

function getToneNumber(syllable: string): 0 | 1 | 2 | 3 | 4 {
  for (const ch of syllable.toLowerCase()) {
    const t = TONE_VOWELS[ch];
    if (t === 1 || t === 2 || t === 3 || t === 4) return t;
  }
  const numMatch = syllable.match(/([1-4])$/);
  if (numMatch) {
    return Number(numMatch[1]) as 1 | 2 | 3 | 4;
  }
  return 0;
}

function buildLexiconIndex(extraWords?: VocabWord[]): LexiconIndex {
  const extraLen = Array.isArray(extraWords) ? extraWords.length : 0;
  if (cachedLexicon && cachedExtraCount === extraLen) {
    return cachedLexicon;
  }

  const wordMap = new Map<string, VocabWord>();
  const charPinyinMap = new Map<string, string>();
  const charMeaningMap = new Map<string, string>();
  const sentenceMap = new Map<string, { hanzi: string; pinyin: string; meaning: string }>();
  const viToZhList: Array<{ viNorm: string; hanzi: string; pinyin: string; meaning: string }> = [];
  let maxWordLen = 1;

  const addVocab = (w: VocabWord) => {
    const h = w.hanzi.trim();
    if (!h) return;
    if (!wordMap.has(h) || w.level < (wordMap.get(h)?.level ?? 99)) {
      wordMap.set(h, w);
    }
    const hanziLen = Array.from(h).length;
    if (hanziLen > maxWordLen) maxWordLen = Math.min(8, hanziLen);

    const chars = extractHanziChars(h);
    if (chars.length === 1) {
      if (!charPinyinMap.has(chars[0]) && w.pinyin) {
        charPinyinMap.set(chars[0], w.pinyin.trim());
      }
      if (!charMeaningMap.has(chars[0]) && w.meaning) {
        charMeaningMap.set(chars[0], w.meaning.trim());
      }
    } else if (chars.length > 1) {
      const syls = splitPinyinSyllables(w.pinyin, chars.length);
      if (syls.length === chars.length) {
        chars.forEach((ch, idx) => {
          if (!charPinyinMap.has(ch) && syls[idx]) {
            charPinyinMap.set(ch, syls[idx]);
          }
        });
      }
    }

    const viNorm = normalizeVietnamese(w.meaning);
    if (viNorm && viNorm.length >= 2) {
      viToZhList.push({ viNorm, hanzi: h, pinyin: w.pinyin, meaning: w.meaning });
    }
    if (w.exampleHanzi && w.exampleMeaning) {
      const key = normalizeHanzi(w.exampleHanzi);
      if (key && !sentenceMap.has(key)) {
        sentenceMap.set(key, {
          hanzi: w.exampleHanzi,
          pinyin: w.examplePinyin,
          meaning: w.exampleMeaning,
        });
      }
    }
  };

  for (const w of INITIAL_VOCABULARY) addVocab(w);
  if (Array.isArray(extraWords)) {
    for (const w of extraWords) addVocab(w);
  }

  for (const p of COMMUNICATION_PHRASES) {
    const key = normalizeHanzi(p.hanzi);
    if (key && !sentenceMap.has(key)) {
      sentenceMap.set(key, { hanzi: p.hanzi, pinyin: p.pinyin, meaning: p.meaning });
    }
    const viNorm = normalizeVietnamese(p.meaning);
    if (viNorm) {
      viToZhList.push({ viNorm, hanzi: p.hanzi, pinyin: p.pinyin, meaning: p.meaning });
    }
  }

  for (const sc of DIALOGUE_SCENARIOS) {
    for (const t of sc.turns) {
      const key = normalizeHanzi(t.hanzi);
      if (key && !sentenceMap.has(key)) {
        sentenceMap.set(key, { hanzi: t.hanzi, pinyin: t.pinyin, meaning: t.meaning });
      }
    }
  }

  for (const rp of [...READING_PASSAGES, ...TRANSLATION_SENTENCES]) {
    const fullKey = normalizeHanzi(rp.hanzi);
    if (fullKey && !sentenceMap.has(fullKey)) {
      sentenceMap.set(fullKey, { hanzi: rp.hanzi, pinyin: rp.pinyin, meaning: rp.meaning });
    }
    for (const s of rp.sentences || []) {
      const sk = normalizeHanzi(s.hanzi);
      if (sk && !sentenceMap.has(sk)) {
        sentenceMap.set(sk, { hanzi: s.hanzi, pinyin: s.pinyin, meaning: s.meaning });
      }
    }
  }

  cachedLexicon = {
    wordMap,
    charPinyinMap,
    charMeaningMap,
    maxWordLen,
    sentenceMap,
    viToZhList,
  };
  cachedExtraCount = extraLen;
  return cachedLexicon;
}

function getTonePracticeTip(tone: 0 | 1 | 2 | 3 | 4, syllable: string): string {
  switch (tone) {
    case 1:
      return `Thanh 1 (${syllable}): giữ cao độ đều, ngân ngang như nốt cao không đi xuống.`;
    case 2:
      return `Thanh 2 (${syllable}): đọc dứt khoát từ trung bình vuốt lên cao như dấu hỏi/sắc nhẹ.`;
    case 3:
      return `Thanh 3 (${syllable}): hạ xuống thấp trước rồi mới nhấc nhẹ cuối âm (giữ rõ phần trầm).`;
    case 4:
      return `Thanh 4 (${syllable}): nhấn mạnh từ đỉnh cao rồi rơi nhanh xuống thấp, dứt khoát.`;
    default:
      return `Thanh nhẹ (${syllable}): đọc ngắn, nhẹ và lướt nối sau âm tiết đứng trước.`;
  }
}

function getInitialTip(syllable: string): string | null {
  const s = syllable.toLowerCase();
  if (/^(zh|ch|sh|r)/.test(s)) {
    return "Uốn nhẹ đầu lưỡi lên vòm miệng (âm quặt lưỡi zh/ch/sh/r).";
  }
  if (/^(j|q|x)/.test(s)) {
    return "Dàn phẳng mặt lưỡi sát lợi trên, khép nhẹ môi (tránh tròn môi như u).";
  }
  if (/^(z|c|s)/.test(s)) {
    return "Đặt đầu lưỡi sát mặt sau răng trên (âm đầu lưỡi trước, không uốn lưỡi).";
  }
  if (/^[ptkq]|^ch/.test(s)) {
    return "Đây là âm bật hơi — đẩy luồng hơi rõ ra khỏi miệng khi bật âm đầu.";
  }
  return null;
}

// ================= SPEAKING EVALUATION: TRANSCRIPT + WEB AUDIO DSP =================

function lcsMatchIndices(target: string[], spoken: string[]): Set<number> {
  const n = target.length;
  const m = spoken.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (target[i] === spoken[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }
  const matched = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (target[i] === spoken[j]) {
      matched.add(i);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return matched;
}

export function evaluateSpeakingFromTranscriptOffline(params: {
  targetHanzi: string;
  targetPinyin: string;
  spokenText: string;
  userAudioDataUrl?: string;
}): SpeakingEvaluation {
  const { targetHanzi, targetPinyin, spokenText, userAudioDataUrl } = params;
  const lex = buildLexiconIndex();
  const targetChars = extractHanziChars(targetHanzi);
  const spokenChars = extractHanziChars(spokenText);
  const targetSyllables = splitPinyinSyllables(targetPinyin, targetChars.length);

  if (targetChars.length === 0) {
    return {
      accuracyScore: 0,
      status: "needs_practice",
      spokenHanzi: spokenText || "(Chưa nghe rõ)",
      spokenPinyin: "",
      feedbackVi: "Không xác định được câu mẫu hợp lệ.",
      toneTips: [],
      charComparisons: [],
      charCorrections: [],
      userAudioDataUrl,
      evaluationSource: "browser_asr",
    };
  }

  if (spokenChars.length === 0) {
    return {
      accuracyScore: 0,
      status: "needs_practice",
      spokenHanzi: "(Chưa nghe rõ tiếng Trung)",
      spokenPinyin: "",
      feedbackVi:
        "[Chế độ trình duyệt — hết hạn mức AI] Chưa thu được tiếng Trung rõ ràng từ bộ nhận diện trình duyệt. Hãy bấm Nói lại và đọc rõ hơn vào Micro.",
      toneTips: [],
      charComparisons: targetChars.map((ch, idx) => ({
        char: ch,
        status: "missing",
        expectedPinyin: targetSyllables[idx] || lex.charPinyinMap.get(ch) || "",
        heardPinyin: "",
      })),
      charCorrections: [],
      userAudioDataUrl,
      evaluationSource: "browser_asr",
    };
  }

  const exactMatchedIdx = lcsMatchIndices(targetChars, spokenChars);
  const spokenPinyins = spokenChars.map((ch) => lex.charPinyinMap.get(ch) || "");
  const charComparisons: SpeakingCharComparison[] = [];
  const charCorrections: SpeakingCharCorrection[] = [];
  const toneTipsSet = new Set<string>();

  let scoreUnits = 0;

  targetChars.forEach((ch, idx) => {
    const expPin = targetSyllables[idx] || lex.charPinyinMap.get(ch) || "";
    const expCanon = canonicalizePinyin(expPin);

    if (exactMatchedIdx.has(idx)) {
      scoreUnits += 1.0;
      charComparisons.push({
        char: ch,
        status: "match",
        expectedPinyin: expPin,
        heardPinyin: expPin,
      });
      return;
    }

    // Check positional or nearby spoken char for homophone (same Pinyin / base syllable)
    const nearbyIndices = [idx, idx - 1, idx + 1].filter((k) => k >= 0 && k < spokenChars.length);
    let homophoneScore = 0;
    let heardPin = "";

    for (const sIdx of nearbyIndices) {
      const candidatePin = spokenPinyins[sIdx] || "";
      if (!candidatePin || !expCanon.toneLess) continue;
      const candCanon = canonicalizePinyin(candidatePin);
      if (candCanon.withTones === expCanon.withTones) {
        homophoneScore = Math.max(homophoneScore, 0.85);
        heardPin = candidatePin;
      } else if (candCanon.toneLess === expCanon.toneLess) {
        homophoneScore = Math.max(homophoneScore, 0.65);
        heardPin = candidatePin;
      }
    }

    if (homophoneScore >= 0.85) {
      scoreUnits += 0.9;
      charComparisons.push({
        char: ch,
        status: "match",
        expectedPinyin: expPin,
        heardPinyin: heardPin || expPin,
      });
    } else if (homophoneScore >= 0.6) {
      scoreUnits += 0.62;
      charComparisons.push({
        char: ch,
        status: "mismatch",
        expectedPinyin: expPin,
        heardPinyin: heardPin,
      });
      const toneNum = getToneNumber(expPin);
      const tip = getTonePracticeTip(toneNum, expPin);
      toneTipsSet.add(tip);
      charCorrections.push({
        char: ch,
        expectedPinyin: expPin,
        issueVi: `Nhận diện nghe gần âm (${heardPin}) — cần chỉnh rõ thanh điệu`,
        fixTipVi: `${tip} ${getInitialTip(expPin) || ""}`.trim(),
      });
    } else if (spokenChars.length > idx) {
      const heardCh = spokenChars[idx];
      const fallbackHeardPin = spokenPinyins[idx] || heardCh;
      charComparisons.push({
        char: ch,
        status: "mismatch",
        expectedPinyin: expPin,
        heardPinyin: fallbackHeardPin,
      });
      const toneNum = getToneNumber(expPin);
      const tip = getTonePracticeTip(toneNum, expPin);
      toneTipsSet.add(tip);
      charCorrections.push({
        char: ch,
        expectedPinyin: expPin,
        issueVi: `Trình duyệt nghe thành "${heardCh}" thay vì "${ch}"`,
        fixTipVi: `${tip} ${getInitialTip(expPin) || ""}`.trim(),
      });
    } else {
      charComparisons.push({
        char: ch,
        status: "missing",
        expectedPinyin: expPin,
        heardPinyin: "",
      });
      charCorrections.push({
        char: ch,
        expectedPinyin: expPin,
        issueVi: "Âm tiết này chưa nghe rõ trong đoạn nói",
        fixTipVi: getTonePracticeTip(getToneNumber(expPin), expPin),
      });
    }
  });

  const recall = scoreUnits / targetChars.length;
  const precision =
    spokenChars.length > 0 ? Math.min(1, scoreUnits / spokenChars.length) : 0;
  const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;

  // Penalize non-Chinese words mixed into transcript (e.g. Vietnamese / English)
  const nonChineseTokens = spokenText
    .replace(/[\u4e00-\u9fff\u3400-\u4dbf，。！？、；：“”‘’（）().,!?;:'"…—\s0-9]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const nonChinesePenalty = Math.min(35, nonChineseTokens.length * 14);

  // Browser ASR cannot verify Mandarin tones reliably, so cap at 85% when characters match
  const rawScore = Math.round(f1 * 85 - nonChinesePenalty);
  const accuracyScore = Math.max(0, Math.min(85, rawScore));
  const allMatched =
    charComparisons.every((c) => c.status === "match") &&
    spokenChars.length === targetChars.length &&
    nonChineseTokens.length === 0;
  const status: "excellent" | "good" | "needs_practice" =
    allMatched && accuracyScore >= 85
      ? "good"
      : accuracyScore >= 68
        ? "good"
        : "needs_practice";

  const spokenPinyinFull = spokenChars
    .map((ch, idx) => lex.charPinyinMap.get(ch) || (exactMatchedIdx.has(idx) ? targetSyllables[idx] : ""))
    .filter(Boolean)
    .join(" ");

  return {
    accuracyScore,
    status,
    spokenHanzi: spokenText,
    spokenPinyin: spokenPinyinFull,
    feedbackVi:
      allMatched
        ? "[Nhận diện trình duyệt · Ngoại tuyến] Khớp chữ Hán qua nhận diện trình duyệt (chế độ ngoại tuyến chưa kiểm tra chính xác thanh điệu — hãy bấm Nghe giọng mình để đối chiếu thêm)."
        : status === "good"
          ? "[Nhận diện trình duyệt · Ngoại tuyến] Khá khớp, nhưng có vài chữ chưa đúng hoặc bị dư/thiếu. Hãy nghe mẫu chuẩn và đọc chậm lại."
          : "[Nhận diện trình duyệt · Ngoại tuyến] Nội dung đọc chưa khớp với câu mẫu — hãy nghe mẫu chuẩn 0.6x rồi đọc chậm rõ từng chữ.",
    toneTips: Array.from(toneTipsSet).slice(0, 3),
    charComparisons,
    charCorrections: charCorrections.slice(0, 5),
    userAudioDataUrl,
    evaluationSource: "browser_asr",
  };
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.replace(/^data:[^;]+;base64,/i, "").replace(/\s+/g, "");
  const binStr = atob(clean);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes.buffer;
}

async function decodeAudioBufferFromBase64(audioBase64: string): Promise<AudioBuffer | null> {
  if (typeof window === "undefined" || !audioBase64) return null;
  try {
    const ab = base64ToArrayBuffer(audioBase64);
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    if (OfflineCtx) {
      try {
        const offline = new OfflineCtx(1, 1, 16000);
        return await offline.decodeAudioData(ab.slice(0));
      } catch {
        // Fallback below
      }
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    try {
      return await ctx.decodeAudioData(ab);
    } finally {
      ctx.close().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

function estimateFramePitchHz(frame: Float32Array, sampleRate: number): number | null {
  const minLag = Math.max(20, Math.floor(sampleRate / 380));
  const maxLag = Math.min(frame.length - 2, Math.floor(sampleRate / 80));
  if (maxLag <= minLag) return null;

  let energy = 0;
  for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
  if (energy < 1e-6) return null;

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let e1 = 0;
    let e2 = 0;
    const limit = frame.length - lag;
    for (let i = 0; i < limit; i++) {
      const a = frame[i];
      const b = frame[i + lag];
      cross += a * b;
      e1 += a * a;
      e2 += b * b;
    }
    const denom = Math.sqrt(e1 * e2);
    if (denom > 0) {
      const normCorr = cross / denom;
      if (normCorr > bestCorr) {
        bestCorr = normCorr;
        bestLag = lag;
      }
    }
  }

  if (bestLag > 0 && bestCorr >= 0.42) {
    return sampleRate / bestLag;
  }
  return null;
}

export async function analyzeRecordedSpeechAcousticsOffline(params: {
  targetHanzi: string;
  targetPinyin: string;
  audioBase64: string;
  userAudioDataUrl?: string;
}): Promise<SpeakingEvaluation> {
  const { targetHanzi, targetPinyin, audioBase64, userAudioDataUrl } = params;
  const lex = buildLexiconIndex();
  const targetChars = extractHanziChars(targetHanzi);
  const targetSyllables = splitPinyinSyllables(targetPinyin, targetChars.length);

  const audioBuf = await decodeAudioBufferFromBase64(audioBase64);
  if (!audioBuf || audioBuf.length === 0) {
    return {
      accuracyScore: 0,
      status: "needs_practice",
      spokenHanzi: "(Chưa xác minh được nội dung giọng nói)",
      spokenPinyin: "",
      feedbackVi:
        "[Phân tích ngoại tuyến — hết hạn mức AI] Trình duyệt không giải mã được âm thanh và chưa có dữ liệu nhận diện chữ. Hãy bấm \"Nghe giọng mình\" để tự kiểm tra hoặc bấm \"Thử lại AI\".",
      toneTips: targetSyllables
        .slice(0, 3)
        .map((s) => getTonePracticeTip(getToneNumber(s), s)),
      charComparisons: targetChars.map((ch, idx) => ({
        char: ch,
        status: "missing" as const,
        expectedPinyin: targetSyllables[idx] || lex.charPinyinMap.get(ch) || "",
      })),
      charCorrections: [],
      userAudioDataUrl,
      evaluationSource: "offline_dsp",
    };
  }

  const sr = audioBuf.sampleRate || 16000;
  const samples = audioBuf.getChannelData(0);
  const frameLen = Math.max(160, Math.floor(sr * 0.025)); // 25ms
  const hopLen = Math.max(80, Math.floor(sr * 0.012)); // 12ms
  const frameRms: number[] = [];
  const framePitch: Array<number | null> = [];

  for (let start = 0; start + frameLen <= samples.length; start += hopLen) {
    const slice = samples.subarray(start, start + frameLen);
    let sumSq = 0;
    for (let i = 0; i < slice.length; i++) sumSq += slice[i] * slice[i];
    const rms = Math.sqrt(sumSq / slice.length);
    frameRms.push(rms);
    framePitch.push(rms > 0.008 ? estimateFramePitchHz(slice, sr) : null);
  }

  const maxRms = frameRms.reduce((m, v) => (v > m ? v : m), 0);
  if (maxRms < 0.003 || frameRms.length === 0) {
    return {
      accuracyScore: 0,
      status: "needs_practice",
      spokenHanzi: "(Chưa nghe rõ tiếng nói)",
      spokenPinyin: "",
      feedbackVi:
        "[Phân tích sóng âm ngoại tuyến] Chưa thu được tín hiệu giọng nói rõ trong micro. Hãy giữ micro gần hơn và nói to rõ 1–2 giây.",
      toneTips: [],
      charComparisons: targetChars.map((ch, idx) => ({
        char: ch,
        status: "missing" as const,
        expectedPinyin: targetSyllables[idx] || lex.charPinyinMap.get(ch) || "",
      })),
      charCorrections: [],
      userAudioDataUrl,
      evaluationSource: "offline_dsp",
    };
  }

  // Smooth RMS envelope & detect active syllable segments
  const sortedRms = [...frameRms].sort((a, b) => a - b);
  const noiseFloor = sortedRms[Math.floor(sortedRms.length * 0.15)] || 0.001;
  const activeThresh = Math.max(0.006, noiseFloor * 2.4, maxRms * 0.14);

  let activeFrames = 0;
  let inSyllable = false;
  let silenceGapFrames = 0;
  const segments: Array<{ startFrame: number; endFrame: number }> = [];
  let segStart = 0;

  for (let i = 0; i < frameRms.length; i++) {
    const isActive = frameRms[i] >= activeThresh;
    if (isActive) {
      activeFrames += 1;
      silenceGapFrames = 0;
      if (!inSyllable) {
        inSyllable = true;
        segStart = i;
      }
    } else if (inSyllable) {
      silenceGapFrames += 1;
      // ~60ms dip separates syllables inside a phrase
      if (silenceGapFrames >= 5) {
        if (i - silenceGapFrames - segStart >= 3) {
          segments.push({ startFrame: segStart, endFrame: i - silenceGapFrames });
        }
        inSyllable = false;
      }
    }
  }
  if (inSyllable && frameRms.length - segStart >= 3) {
    segments.push({ startFrame: segStart, endFrame: frameRms.length - 1 });
  }

  const expectedCount = Math.max(1, targetChars.length);
  const activeSpeechSec = (activeFrames * hopLen) / sr;
  const expectedMinSec = expectedCount * 0.14;
  const detectedSyllables = Math.max(segments.length, activeSpeechSec >= 0.18 ? 1 : 0);

  // Measure contour agreement if segments align loosely with expected syllables
  const charComparisons: SpeakingCharComparison[] = [];
  const charCorrections: SpeakingCharCorrection[] = [];
  const toneTips: string[] = [];

  let cadencePoints = 0;
  for (let idx = 0; idx < targetChars.length; idx++) {
    const ch = targetChars[idx];
    const expPin = targetSyllables[idx] || lex.charPinyinMap.get(ch) || "";
    const toneNum = getToneNumber(expPin);

    // Inspect pitch slope on mapped proportional window inside voiced frames
    const segIdx = Math.min(segments.length - 1, Math.floor((idx / expectedCount) * Math.max(1, segments.length)));
    const seg = segments[segIdx];
    let contourMatch = true;
    if (seg && toneNum !== 0) {
      const pitches: number[] = [];
      for (let f = seg.startFrame; f <= seg.endFrame; f++) {
        const p = framePitch[f];
        if (p) pitches.push(p);
      }
      if (pitches.length >= 4) {
        const firstHalf = pitches.slice(0, Math.floor(pitches.length / 2));
        const secondHalf = pitches.slice(Math.floor(pitches.length / 2));
        const avg1 = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
        const avg2 = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
        const semitones = 12 * Math.log2(avg2 / avg1);

        if (toneNum === 2 && semitones < -1.5) contourMatch = false;
        if (toneNum === 4 && semitones > 1.5) contourMatch = false;
        if (toneNum === 1 && Math.abs(semitones) > 4.2) contourMatch = false;
      }
    }

    const coveredByDuration = activeSpeechSec >= ((idx + 0.5) / expectedCount) * expectedMinSec;
    if (!coveredByDuration && detectedSyllables < expectedCount && idx >= detectedSyllables) {
      charComparisons.push({
        char: ch,
        status: "missing",
        expectedPinyin: expPin,
        heardPinyin: "",
      });
      charCorrections.push({
        char: ch,
        expectedPinyin: expPin,
        issueVi: "Âm tiết này còn hơi ngắn hoặc lướt nhanh",
        fixTipVi: getTonePracticeTip(toneNum, expPin),
      });
    } else if (!contourMatch) {
      cadencePoints += 0.68;
      charComparisons.push({
        char: ch,
        status: "mismatch",
        expectedPinyin: expPin,
        heardPinyin: `Thanh ${toneNum} chưa rõ`,
      });
      const tip = getTonePracticeTip(toneNum, expPin);
      toneTips.push(tip);
      charCorrections.push({
        char: ch,
        expectedPinyin: expPin,
        issueVi: `Độ dốc cao độ chưa rõ thanh ${toneNum}`,
        fixTipVi: `${tip} ${getInitialTip(expPin) || ""}`.trim(),
      });
    } else {
      cadencePoints += 1.0;
      charComparisons.push({
        char: ch,
        status: "mismatch",
        expectedPinyin: expPin,
        heardPinyin: "Chưa xác minh chữ",
      });
    }
  }

  const coverageRatio = Math.min(1, activeSpeechSec / Math.max(0.32, expectedCount * 0.24));
  const contourRatio = cadencePoints / expectedCount;
  const snrRatio = Math.min(1, maxRms / Math.max(0.015, noiseFloor * 6));
  const rawScore = 24 * contourRatio + 22 * coverageRatio + 14 * snrRatio;
  // Without AI or browser ASR transcript, acoustic DSP cannot verify words/consonants/vowels,
  // so never report a false 85-95% pass.
  const accuracyScore = Math.max(15, Math.min(60, Math.round(rawScore)));
  const status: "excellent" | "good" | "needs_practice" = "needs_practice";

  if (toneTips.length === 0) {
    targetSyllables.slice(0, 2).forEach((syl) => {
      const tip = getTonePracticeTip(getToneNumber(syl), syl);
      if (!toneTips.includes(tip)) toneTips.push(tip);
    });
  }

  return {
    accuracyScore,
    status,
    spokenHanzi: "(Đã ghi nhận âm thanh · chưa đối chiếu được chữ Hán do hết hạn mức AI)",
    spokenPinyin: `Nhịp ghi âm: ~${detectedSyllables}/${expectedCount} âm tiết · ${activeSpeechSec.toFixed(1)}s`,
    feedbackVi:
      `[Phân tích sóng âm ngoại tuyến — hết hạn mức AI] Đã thu được giọng nói (${activeSpeechSec.toFixed(1)}s), nhưng chế độ ngoại tuyến chỉ đo được âm lượng/nhịp chứ chưa nhận diện được đúng hay sai chữ. Hãy bấm "Nghe giọng mình" so với "Nghe chuẩn" hoặc bấm "Thử lại AI".`,
    toneTips: toneTips.slice(0, 3),
    charComparisons,
    charCorrections: charCorrections.slice(0, 4),
    userAudioDataUrl,
    evaluationSource: "offline_dsp",
  };
}

export async function evaluateSpeakingOffline(params: {
  targetHanzi: string;
  targetPinyin: string;
  spokenText?: string;
  audioBase64?: string;
  userAudioDataUrl?: string;
}): Promise<SpeakingEvaluation> {
  const spoken = String(params.spokenText || "").trim();
  if (spoken) {
    return evaluateSpeakingFromTranscriptOffline({
      targetHanzi: params.targetHanzi,
      targetPinyin: params.targetPinyin,
      spokenText: spoken,
      userAudioDataUrl: params.userAudioDataUrl,
    });
  }
  return analyzeRecordedSpeechAcousticsOffline({
    targetHanzi: params.targetHanzi,
    targetPinyin: params.targetPinyin,
    audioBase64: params.audioBase64 || "",
    userAudioDataUrl: params.userAudioDataUrl,
  });
}

// ================= HANZI DICTIONARY & SEGMENTATION FALLBACK =================

function segmentTextWithLexicon(
  text: string,
  lex: LexiconIndex
): Array<{ hanzi: string; word?: VocabWord; pinyin: string; meaning: string }> {
  const chars = Array.from(text);
  const result: Array<{ hanzi: string; word?: VocabWord; pinyin: string; meaning: string }> = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!/[\u4e00-\u9fff\u3400-\u4dbf]/.test(ch)) {
      i++;
      continue;
    }
    let matchedWord: VocabWord | undefined;
    let matchedLen = 1;
    const maxTry = Math.min(lex.maxWordLen, chars.length - i);
    for (let len = maxTry; len >= 1; len--) {
      const sub = chars.slice(i, i + len).join("");
      const found = lex.wordMap.get(sub);
      if (found) {
        matchedWord = found;
        matchedLen = len;
        break;
      }
    }
    const token = chars.slice(i, i + matchedLen).join("");
    result.push({
      hanzi: token,
      word: matchedWord,
      pinyin: matchedWord?.pinyin || lex.charPinyinMap.get(token) || "",
      meaning: matchedWord?.meaning || lex.charMeaningMap.get(token) || "(Chưa có trong từ điển tích hợp)",
    });
    i += matchedLen;
  }
  return result;
}

export function analyzeHanziOffline(
  rawText: string,
  extraWords?: VocabWord[]
): HanziAnalysisResult {
  const clean = rawText.trim();
  const lex = buildLexiconIndex(extraWords);
  const exact = lex.wordMap.get(clean);
  const chars = extractHanziChars(clean);
  const segments = segmentTextWithLexicon(clean, lex);

  const charDetails: HanziCharacterBreakdown[] = chars.map((ch, idx) => {
    const singleWord = lex.wordMap.get(ch);
    const parentSeg = segments.find((s) => s.hanzi.includes(ch));
    const segChars = parentSeg ? extractHanziChars(parentSeg.hanzi) : [];
    const segSyls = parentSeg?.pinyin ? splitPinyinSyllables(parentSeg.pinyin, segChars.length) : [];
    const charPosInSeg = segChars.indexOf(ch);
    const inferredPinyin =
      singleWord?.pinyin ||
      lex.charPinyinMap.get(ch) ||
      (charPosInSeg >= 0 ? segSyls[charPosInSeg] : "") ||
      (exact ? splitPinyinSyllables(exact.pinyin, chars.length)[idx] : "") ||
      "—";

    const radInfo = lookupCharacterRadical(ch, extraWords);
    const curatedRadNote =
      singleWord?.radicalNote && !singleWord.radicalNote.startsWith("Từ gồm ")
        ? singleWord.radicalNote
        : exact?.radicalNote && !exact.radicalNote.startsWith("Từ gồm ")
          ? exact.radicalNote
          : undefined;

    return {
      char: ch,
      pinyin: inferredPinyin,
      sinoVietnamese: "(Xem bảng nét & bộ thủ bên trái)",
      meaning: singleWord?.meaning || lex.charMeaningMap.get(ch) || (parentSeg?.meaning || "Từ ghép"),
      radical: radInfo
        ? `Bộ ${radInfo.radical.nameVi} (${radInfo.radical.displayForms.join(" / ")}) · ${radInfo.radical.meaning}`
        : curatedRadNote || "Theo chuẩn nét Khang Hy",
      strokesCount: singleWord?.strokesCount || (chars.length === 1 && exact ? exact.strokesCount : 0),
      writingTip:
        singleWord?.writingTip ||
        exact?.writingTip ||
        "Viết theo thứ tự ngang trước sổ sau, trên trước dưới sau, trái trước phải sau (bấm Xem viết nét để xem trực quan).",
    };
  });

  if (exact) {
    return {
      hanzi: exact.hanzi,
      pinyin: exact.pinyin,
      sinoVietnamese: `Từ vựng chuẩn HSK ${exact.level}`,
      meaning: exact.meaning,
      partOfSpeech: exact.partOfSpeech,
      hskLevelEstimate: `HSK ${exact.level}`,
      writingGuide: exact.writingTip,
      example: {
        hanzi: exact.exampleHanzi,
        pinyin: exact.examplePinyin,
        meaning: exact.exampleMeaning,
      },
      characters: charDetails,
      isOfflineFallback: true,
    };
  }

  const combinedPinyin =
    segments
      .map((s) => s.pinyin || s.hanzi)
      .filter(Boolean)
      .join(" ") || "—";
  const combinedMeaning =
    segments
      .filter((s) => s.word || lex.charMeaningMap.has(s.hanzi))
      .map((s) => `${s.hanzi} (${s.meaning})`)
      .join(" · ") || "Chưa có mục từ ghép chính xác trong từ điển ngoại tuyến (xem phân tích từng chữ & nét viết bên dưới).";

  const matchedExampleWord = segments.find((s) => s.word?.exampleHanzi)?.word;

  return {
    hanzi: clean,
    pinyin: combinedPinyin,
    sinoVietnamese: "Tra cứu từ điển HSK tích hợp",
    meaning: combinedMeaning,
    partOfSpeech: chars.length > 1 ? "Cụm từ / Từ ghép" : "Chữ Hán đơn",
    hskLevelEstimate:
      segments[0]?.word ? `HSK ${segments[0].word.level}` : "Từ điển HSK",
    writingGuide:
      "Chạm từng ô chữ Hán ở trên để xem thứ tự từng nét viết chính xác từ dữ liệu nét chuẩn.",
    example: matchedExampleWord
      ? {
          hanzi: matchedExampleWord.exampleHanzi,
          pinyin: matchedExampleWord.examplePinyin,
          meaning: matchedExampleWord.exampleMeaning,
        }
      : {
          hanzi: clean,
          pinyin: combinedPinyin,
          meaning: combinedMeaning,
        },
    characters: charDetails,
    isOfflineFallback: true,
  };
}

// ================= PARAGRAPH TRANSLATION FALLBACK =================

export function translateParagraphOffline(
  rawText: string,
  direction: "zh_to_vi" | "vi_to_zh",
  extraWords?: VocabWord[]
): ParagraphTranslationResult {
  const clean = rawText.trim();
  const lex = buildLexiconIndex(extraWords);

  if (direction === "zh_to_vi") {
    const fullKey = normalizeHanzi(clean);
    const fullCorpusHit = lex.sentenceMap.get(fullKey);
    const splitSentences = clean
      .split(/(?<=[。！？.!?\n])/)
      .map((s) => s.trim())
      .filter(Boolean);
    const rawLines = splitSentences.length > 0 ? splitSentences : [clean];

    const sentences: ParagraphSentenceBreakdown[] = [];
    const vocabSeen = new Set<string>();
    const keyVocabulary: ParagraphKeyVocab[] = [];

    for (const line of rawLines) {
      const hit = lex.sentenceMap.get(normalizeHanzi(line));
      if (hit) {
        sentences.push({
          hanzi: line,
          pinyin: hit.pinyin,
          meaning: hit.meaning,
        });
      }
      const segs = segmentTextWithLexicon(line, lex);
      for (const s of segs) {
        if (s.word && !vocabSeen.has(s.hanzi) && keyVocabulary.length < 10) {
          vocabSeen.add(s.hanzi);
          keyVocabulary.push({
            hanzi: s.hanzi,
            pinyin: s.word.pinyin,
            sinoVietnamese: `HSK ${s.word.level}`,
            meaning: s.word.meaning,
            hskLevel: `HSK ${s.word.level}`,
          });
        }
      }
      if (!hit) {
        const linePinyin = segs.map((s) => s.pinyin || s.hanzi).join(" ");
        const glossParts = segs
          .filter((s) => s.word || lex.charMeaningMap.has(s.hanzi))
          .map((s) => `${s.hanzi}: ${s.meaning}`);
        sentences.push({
          hanzi: line,
          pinyin: linePinyin || line,
          meaning:
            glossParts.length > 0
              ? `[Đối chiếu từ điển] ${glossParts.join(" · ")}`
              : "Chưa có câu khớp trong thư viện mẫu ngoại tuyến.",
        });
      }
    }

    return {
      direction: "zh_to_vi",
      sourceText: clean,
      translatedText:
        fullCorpusHit?.meaning || sentences.map((s) => s.meaning).join(" "),
      fullPinyin:
        fullCorpusHit?.pinyin || sentences.map((s) => s.pinyin).join(" "),
      summaryVi:
        "Đang chạy chế độ đối chiếu từ điển HSK ngoại tuyến (do tạm hết hạn mức AI miễn phí).",
      sentences,
      keyVocabulary,
      isOfflineFallback: true,
    };
  }

  // Vietnamese -> Chinese offline corpus & keyword match
  const rawClauses = clean
    .split(/(?<=[.!?\n])/)
    .map((s) => s.trim())
    .filter(Boolean);
  const clauses = rawClauses.length > 0 ? rawClauses : [clean];

  const sentences: ParagraphSentenceBreakdown[] = [];
  const keyVocabulary: ParagraphKeyVocab[] = [];
  const seenHanzi = new Set<string>();

  for (const clause of clauses) {
    const cNorm = normalizeVietnamese(clause);
    // Score matching dictionary entries
    const matches: Array<{ hanzi: string; pinyin: string; meaning: string; score: number }> = [];
    for (const item of lex.viToZhList) {
      if (item.viNorm.length >= 2 && cNorm.includes(item.viNorm)) {
        matches.push({ ...item, score: item.viNorm.length });
      }
    }
    matches.sort((a, b) => b.score - a.score);
    const topMatches: typeof matches = [];
    const usedSubstrings: string[] = [];
    for (const m of matches) {
      const mNorm = normalizeVietnamese(m.meaning);
      if (usedSubstrings.some((u) => u.includes(mNorm))) continue;
      usedSubstrings.push(mNorm);
      topMatches.push(m);
      if (!seenHanzi.has(m.hanzi) && keyVocabulary.length < 10) {
        seenHanzi.add(m.hanzi);
        const w = lex.wordMap.get(m.hanzi);
        keyVocabulary.push({
          hanzi: m.hanzi,
          pinyin: m.pinyin,
          sinoVietnamese: w ? `HSK ${w.level}` : "Mẫu câu",
          meaning: m.meaning,
          hskLevel: w ? `HSK ${w.level}` : "Giao tiếp",
        });
      }
      if (topMatches.length >= 6) break;
    }

    if (topMatches.length > 0) {
      sentences.push({
        hanzi: topMatches.map((m) => m.hanzi).join(" "),
        pinyin: topMatches.map((m) => m.pinyin).join(" · "),
        meaning: clause,
      });
    } else {
      sentences.push({
        hanzi: "（Chưa khớp từ điển ngoại tuyến）",
        pinyin: "—",
        meaning: clause,
      });
    }
  }

  return {
    direction: "vi_to_zh",
    sourceText: clean,
    translatedText: sentences.map((s) => s.hanzi).join(" "),
    fullPinyin: sentences.map((s) => s.pinyin).join(" "),
    summaryVi:
      "Đang gợi ý cụm từ & mẫu câu tiếng Trung từ từ điển HSK tích hợp (do tạm hết hạn mức AI miễn phí).",
    sentences,
    keyVocabulary,
    isOfflineFallback: true,
  };
}

// ================= READING TRANSLATION & HANZI WRITE FALLBACK =================

const VI_STOP_WORDS = new Set([
  "là", "và", "của", "các", "những", "cái", "chiếc", "một", "trong", "cho",
  "với", "để", "thì", "mà", "này", "kia", "đó", "tôi", "bạn", "chúng",
  "rất", "quá", "lắm", "được", "bị", "đã", "đang", "sẽ", "ở", "tại", "khi",
]);

function tokenizeViKeywords(text: string): string[] {
  return normalizeVietnamese(text)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !VI_STOP_WORDS.has(w));
}

export function evaluateReadingTranslationOffline(params: {
  referenceMeaning: string;
  userTranslationVi: string;
}): PassageTranslationEval {
  const userNorm = normalizeVietnamese(params.userTranslationVi);
  const refNorm = normalizeVietnamese(params.referenceMeaning);

  if (!userNorm) {
    return {
      accuracyScore: 0,
      status: "needs_practice",
      feedbackVi: "Vui lòng nhập bản dịch tiếng Việt.",
      missedPoints: [],
      improvedTranslationVi: params.referenceMeaning,
      isOfflineFallback: true,
    };
  }

  const refWords = tokenizeViKeywords(refNorm);
  const userWordsSet = new Set(tokenizeViKeywords(userNorm));
  const refUnique = Array.from(new Set(refWords));

  let matched = 0;
  const missing: string[] = [];
  for (const w of refUnique) {
    if (userWordsSet.has(w) || userNorm.includes(w)) {
      matched += 1;
    } else if (missing.length < 3) {
      missing.push(`Thiếu ý / từ khóa "${w}" so với bản mẫu`);
    }
  }

  const recall = refUnique.length > 0 ? matched / refUnique.length : 0.7;
  const userAll = normalizeVietnamese(params.userTranslationVi).split(/\s+/).filter(Boolean);
  const refAll = new Set(refNorm.split(/\s+/).filter(Boolean));
  const precision =
    userAll.length > 0
      ? userAll.filter((w) => refAll.has(w)).length / userAll.length
      : 0;
  const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;
  const accuracyScore =
    userNorm === refNorm
      ? 100
      : Math.max(15, Math.min(96, Math.round(f1 * 72 + recall * 30)));
  const status: "excellent" | "good" | "needs_practice" =
    accuracyScore >= 82 ? "excellent" : accuracyScore >= 58 ? "good" : "needs_practice";

  return {
    accuracyScore,
    status,
    feedbackVi:
      status === "excellent"
        ? "[Chấm đối chiếu ngoại tuyến] Bản dịch của bạn bám rất sát ý chính của đoạn văn mẫu!"
        : status === "good"
          ? "[Chấm đối chiếu ngoại tuyến] Bạn đã nắm được phần lớn ý chính, xem thêm bản dịch chuẩn để trau chuốt câu chữ."
          : "[Chấm đối chiếu ngoại tuyến] Còn thiếu một số từ khóa quan trọng — hãy đối chiếu trực tiếp với bản dịch tham khảo bên dưới.",
    missedPoints: missing,
    improvedTranslationVi: params.referenceMeaning,
    isOfflineFallback: true,
  };
}

export function evaluateReadingHanziOffline(params: {
  referenceHanzi: string;
  referencePinyin?: string;
  userHanzi: string;
}): PassageHanziWriteEval {
  const refChars = extractHanziChars(params.referenceHanzi);
  const userChars = extractHanziChars(params.userHanzi);

  if (userChars.length === 0) {
    return {
      accuracyScore: 0,
      status: "needs_practice",
      feedbackVi: "Vui lòng nhập đoạn chữ Hán hợp lệ.",
      errorDetails: ["Chưa phát hiện chữ Hán nào trong bài làm."],
      correctedHanzi: params.referenceHanzi,
      correctedPinyin: params.referencePinyin || "",
      isOfflineFallback: true,
    };
  }

  const lcsMatched = lcsMatchIndices(refChars, userChars);
  const recall = refChars.length > 0 ? lcsMatched.size / refChars.length : 0;
  const precision = userChars.length > 0 ? lcsMatched.size / userChars.length : 0;
  const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;
  const exactNorm = normalizeHanzi(params.userHanzi) === normalizeHanzi(params.referenceHanzi);
  const accuracyScore = exactNorm ? 100 : Math.max(10, Math.min(98, Math.round(f1 * 100)));
  const status: "excellent" | "good" | "needs_practice" =
    accuracyScore >= 85 ? "excellent" : accuracyScore >= 60 ? "good" : "needs_practice";

  const missedChars = refChars.filter((_, idx) => !lcsMatched.has(idx));
  const errorDetails: string[] = [];
  if (missedChars.length > 0) {
    errorDetails.push(
      `Khác hoặc thiếu ${missedChars.length} chữ so với câu mẫu: ${Array.from(new Set(missedChars))
        .slice(0, 8)
        .join("、")}`
    );
  }
  if (userChars.length > refChars.length + 3) {
    errorDetails.push(`Viết dư ${userChars.length - refChars.length} chữ so với bản tham khảo.`);
  }

  return {
    accuracyScore,
    status,
    feedbackVi:
      status === "excellent"
        ? "[Chấm đối chiếu ngoại tuyến] Chữ Hán viết rất chuẩn và khớp sát bản mẫu!"
        : status === "good"
          ? "[Chấm đối chiếu ngoại tuyến] Đúng ý cơ bản nhưng vẫn còn một vài chữ khác bản chuẩn."
          : "[Chấm đối chiếu ngoại tuyến] Chữ Hán còn lệch nhiều so với đáp án mẫu, hãy xem câu chuẩn bên dưới.",
    errorDetails: errorDetails.slice(0, 4),
    correctedHanzi: params.referenceHanzi,
    correctedPinyin: params.referencePinyin || "",
    isOfflineFallback: true,
  };
}

// ================= DIALOGUE TURN & ROLEPLAY FALLBACK =================

export function evaluateDialogueTurnOffline(params: {
  expectedHanzi: string;
  expectedPinyin: string;
  expectedMeaning: string;
  userHanzi: string;
}): DialogueEvaluation {
  const refChars = extractHanziChars(params.expectedHanzi);
  const userChars = extractHanziChars(params.userHanzi);
  const matched = lcsMatchIndices(refChars, userChars);
  const ratio = refChars.length > 0 ? matched.size / refChars.length : 0;
  const precision = userChars.length > 0 ? matched.size / userChars.length : 0;
  const f1 = ratio + precision > 0 ? (2 * ratio * precision) / (ratio + precision) : 0;

  const status: "perfect" | "acceptable_needs_polish" | "incorrect" =
    f1 >= 0.9 ? "perfect" : f1 >= 0.55 ? "acceptable_needs_polish" : "incorrect";

  const missed = Array.from(new Set(refChars.filter((_, i) => !matched.has(i))));
  const errorAnalysis =
    status === "perfect"
      ? []
      : missed.length > 0
        ? [`Còn thiếu hoặc khác các chữ so với mẫu chuẩn: ${missed.slice(0, 8).join("、")}`]
        : ["Câu hơi khác cấu trúc câu chuẩn trong tình huống."];

  return {
    status,
    isCorrect: status === "perfect",
    correctedHanzi: params.expectedHanzi,
    correctedPinyin: params.expectedPinyin,
    vietnameseMeaning: params.expectedMeaning,
    errorAnalysis,
    explanation:
      status === "perfect"
        ? "[Đối chiếu mẫu ngoại tuyến] Câu của bạn khớp chuẩn xác với tình huống!"
        : status === "acceptable_needs_polish"
          ? "[Đối chiếu mẫu ngoại tuyến] Ý gần đúng rồi, xem câu chuẩn đề xuất để tự nhiên hơn."
          : "[Đối chiếu mẫu ngoại tuyến] Bạn có thể tham khảo câu mẫu chuẩn ở dưới để luyện theo ngữ cảnh này.",
    naturalAlternatives: [],
    isOfflineFallback: true,
  };
}

export function generateDialogueRoleplayOffline(params: {
  scenario: DialogueScenario;
  history: RoleplayMessage[];
  userHanzi: string;
}): {
  userFeedback: NonNullable<RoleplayMessage["feedback"]>;
  replyHanzi: string;
  replyPinyin: string;
  replyMeaning: string;
  nextHintVi: string;
  quickReplies: QuickReplyOption[];
} {
  const { scenario, history, userHanzi } = params;
  const aTurns = scenario.turns.filter((t) => t.speaker === "A");
  const bTurns = scenario.turns.filter((t) => t.speaker === "B");

  const aiCount = history.filter((m) => m.speaker === "AI").length;
  const expectedB = bTurns[Math.min(Math.max(0, aiCount - 1), Math.max(0, bTurns.length - 1))];
  const nextA = aTurns[Math.min(aiCount, Math.max(0, aTurns.length - 1))] || scenario.turns[0];
  const nextB = bTurns[Math.min(aiCount, Math.max(0, bTurns.length - 1))];

  let fbStatus: "perfect" | "acceptable_needs_polish" | "incorrect" = "acceptable_needs_polish";
  let noteVi = "[Kịch bản ngoại tuyến — hết hạn mức AI] Đã ghi nhận câu trả lời của bạn.";
  if (expectedB) {
    const refChars = extractHanziChars(expectedB.hanzi);
    const usrChars = extractHanziChars(userHanzi);
    const matched = lcsMatchIndices(refChars, usrChars);
    const sim = refChars.length > 0 ? matched.size / refChars.length : 0.5;
    if (sim >= 0.85) {
      fbStatus = "perfect";
      noteVi = "[Kịch bản ngoại tuyến] Rất tự nhiên và sát ngữ cảnh!";
    } else if (sim < 0.35 && usrChars.length < 2) {
      fbStatus = "incorrect";
      noteVi = "[Kịch bản ngoại tuyến] Câu hơi ngắn — bạn có thể tham khảo câu gợi ý chuẩn ở trên.";
    }
  }

  const quickReplies: QuickReplyOption[] = [];
  if (nextB) {
    quickReplies.push({
      hanzi: nextB.hanzi,
      pinyin: nextB.pinyin,
      meaning: nextB.meaning,
    });
  }
  const altB = bTurns.find((t) => t.id !== nextB?.id);
  if (altB) {
    quickReplies.push({
      hanzi: altB.hanzi,
      pinyin: altB.pinyin,
      meaning: altB.meaning,
    });
  }

  return {
    userFeedback: {
      status: fbStatus,
      correctedHanzi: expectedB?.hanzi || userHanzi,
      correctedPinyin: expectedB?.pinyin || "",
      noteVi,
      isOfflineFallback: true,
    },
    replyHanzi: nextA?.hanzi || "好的，我们继续聊聊吧！",
    replyPinyin: nextA?.pinyin || "Hǎo de, wǒ men jì xù liáo liao ba!",
    replyMeaning: nextA?.meaning || "Được rồi, chúng ta tiếp tục trò chuyện nhé!",
    nextHintVi:
      nextB?.blankPrompt ||
      "AI tạm hết hạn mức nên hệ thống đang chuyển sang kịch bản hội thoại chuẩn ngoại tuyến để bạn luyện tiếp.",
    quickReplies,
  };
}
