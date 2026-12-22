import { DIALOGUE_SCENARIOS } from "../data/hskCurriculum";
import { LISTENING_PASSAGES } from "../data/listening";
import type { HSKLevel, LearningProgress, VocabWord } from "../types/hsk";
import { getLocalDateKey } from "./levelSystem";
import { getUserStorageItem, setUserStorageItem } from "./userStorage";

export interface DailyWordLog {
  id: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  level: HSKLevel;
  at: string;
}

export interface DailyCharLog {
  char: string;
  at: string;
}

export interface DailyDrillLog {
  wordId?: string;
  hanzi?: string;
  pinyin?: string;
  meaning?: string;
  isCorrect: boolean;
  mode?: string;
  at: string;
}

export interface DailyItemLog {
  id: string;
  label?: string;
  at: string;
}

export interface DailyExamLog {
  examId: string;
  level: HSKLevel;
  score: number;
  total: number;
  at: string;
}

export interface DailySessionQuizResult {
  completedAt: string;
  score: number;
  total: number;
  level: HSKLevel;
}

export interface DailySessionLog {
  dateKey: string;
  wordsMastered: DailyWordLog[];
  charsWritten: DailyCharLog[];
  drills: DailyDrillLog[];
  spokenItems: DailyItemLog[];
  listenedTracks: DailyItemLog[];
  dialogues: DailyItemLog[];
  exams: DailyExamLog[];
  sessionQuizzes: DailySessionQuizResult[];
  yesterdayReviewQuizzes?: DailySessionQuizResult[];
}

export interface DailyDialogueLine {
  speaker: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface DailyAudioSegment {
  text: string;
  gender?: "female" | "male";
}

export interface DailyRecapQuestion {
  id: string;
  questionType?: "vocab" | "listening_dialogue";
  sourceLabel: string;
  promptVi: string;
  promptSub?: string;
  hidePromptUntilAnswer?: boolean;
  speakerLabel?: string;
  audioText?: string;
  audioLines?: DailyAudioSegment[];
  dialogueLines?: DailyDialogueLine[];
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

const DAILY_SESSION_KEY = "hanngu_hsk30_daily_session_v1";

export function getPreviousDateKey(daysAgo = 1, baseDate = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() - Math.max(0, Math.floor(daysAgo)));
  return getLocalDateKey(d);
}

export function formatDateKeyVi(dateKey: string): string {
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }
  const [y, m, day] = parts;
  const dateObj = new Date(y, m - 1, day);
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dateObj);
}

export function createEmptyDailySession(dateKey = getLocalDateKey()): DailySessionLog {
  return {
    dateKey,
    wordsMastered: [],
    charsWritten: [],
    drills: [],
    spokenItems: [],
    listenedTracks: [],
    dialogues: [],
    exams: [],
    sessionQuizzes: [],
    yesterdayReviewQuizzes: [],
  };
}

export function loadDailySession(uid: string, dateKey = getLocalDateKey()): DailySessionLog {
  try {
    const raw = getUserStorageItem(`${DAILY_SESSION_KEY}:${dateKey}`, uid);
    if (!raw) return createEmptyDailySession(dateKey);
    const parsed = JSON.parse(raw) as Partial<DailySessionLog>;
    return {
      dateKey,
      wordsMastered: Array.isArray(parsed.wordsMastered) ? parsed.wordsMastered : [],
      charsWritten: Array.isArray(parsed.charsWritten) ? parsed.charsWritten : [],
      drills: Array.isArray(parsed.drills) ? parsed.drills : [],
      spokenItems: Array.isArray(parsed.spokenItems) ? parsed.spokenItems : [],
      listenedTracks: Array.isArray(parsed.listenedTracks) ? parsed.listenedTracks : [],
      dialogues: Array.isArray(parsed.dialogues) ? parsed.dialogues : [],
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      sessionQuizzes: Array.isArray(parsed.sessionQuizzes) ? parsed.sessionQuizzes : [],
      yesterdayReviewQuizzes: Array.isArray(parsed.yesterdayReviewQuizzes)
        ? parsed.yesterdayReviewQuizzes
        : [],
    };
  } catch {
    return createEmptyDailySession(dateKey);
  }
}

export function saveDailySession(uid: string, log: DailySessionLog): void {
  try {
    setUserStorageItem(
      `${DAILY_SESSION_KEY}:${log.dateKey}`,
      JSON.stringify(log),
      uid
    );
  } catch {
    // ignore storage quota failures
  }
}

export function mutateDailySession(
  uid: string,
  updater: (prev: DailySessionLog) => DailySessionLog,
  dateKey = getLocalDateKey()
): DailySessionLog {
  const prev = loadDailySession(uid, dateKey);
  const next = updater(prev);
  saveDailySession(uid, next);
  return next;
}

export function getDailySessionTotalActions(log: DailySessionLog): number {
  return (
    log.wordsMastered.length +
    log.charsWritten.length +
    log.drills.length +
    log.spokenItems.length +
    log.listenedTracks.length +
    log.dialogues.length +
    log.exams.length
  );
}

const PREV_DAY_REVIEW_PROMPT_KEY = "hanngu_hsk30_prev_review_prompted_date_v1";

export function hasPromptedPreviousDayReviewToday(
  uid: string,
  todayKey = getLocalDateKey()
): boolean {
  try {
    return getUserStorageItem(PREV_DAY_REVIEW_PROMPT_KEY, uid) === todayKey;
  } catch {
    return false;
  }
}

export function markPreviousDayReviewPromptedToday(
  uid: string,
  todayKey = getLocalDateKey()
): void {
  try {
    setUserStorageItem(PREV_DAY_REVIEW_PROMPT_KEY, todayKey, uid);
  } catch {
    // ignore storage failures
  }
}

export function checkShouldAutoOpenPreviousDayReview(params: {
  uid: string;
  progress?: Partial<LearningProgress> | null;
  todayKey?: string;
}): {
  shouldPrompt: boolean;
  hasDetailedLog: boolean;
  hasProgressBeforeToday: boolean;
  latestPastDateKey: string | null;
} {
  const { uid, progress, todayKey = getLocalDateKey() } = params;
  const recentPastLogs = loadRecentDailySessions(uid, 14);
  const hasDetailedLog = recentPastLogs.length > 0;

  const pastActivityDates = Object.entries(progress?.dailyActivity || {})
    .filter(
      ([dateKey, entry]) =>
        dateKey < todayKey &&
        entry &&
        ((entry.exercises || 0) > 0 ||
          (entry.exams || 0) > 0 ||
          (entry.minutes || 0) > 0)
    )
    .map(([dateKey]) => dateKey)
    .sort((a, b) => (a > b ? -1 : 1));

  const hasProgressBeforeToday = pastActivityDates.length > 0;
  const alreadyPromptedToday = hasPromptedPreviousDayReviewToday(uid, todayKey);
  const todayLog = loadDailySession(uid, todayKey);
  const alreadyReviewedToday = (todayLog.yesterdayReviewQuizzes || []).length > 0;

  const latestPastDateKey =
    recentPastLogs[0]?.dateKey ?? pastActivityDates[0] ?? null;

  return {
    shouldPrompt:
      !alreadyPromptedToday &&
      !alreadyReviewedToday &&
      (hasDetailedLog || hasProgressBeforeToday),
    hasDetailedLog,
    hasProgressBeforeToday,
    latestPastDateKey,
  };
}

export function loadRecentDailySessions(
  uid: string,
  lookbackDays = 14
): DailySessionLog[] {
  const results: DailySessionLog[] = [];
  const baseDate = new Date();
  for (let daysAgo = 1; daysAgo <= lookbackDays; daysAgo++) {
    const key = getPreviousDateKey(daysAgo, baseDate);
    const log = loadDailySession(uid, key);
    if (getDailySessionTotalActions(log) > 0) {
      results.push(log);
    }
  }
  return results;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function stripTrailingPunctuation(text: string): string {
  return text.trim().replace(/[。？！.?!]+$/, "");
}

export function buildListeningDialogueReviewQuestions(params: {
  session?: DailySessionLog | null;
  progress?: LearningProgress;
  selectedLevel: HSKLevel;
  count: number;
  sourcePrefix?: string;
}): DailyRecapQuestion[] {
  const {
    session,
    progress,
    selectedLevel,
    count,
    sourcePrefix = "Nghe câu thoại",
  } = params;
  if (count <= 0) return [];

  const sessionDialogueIds = new Set((session?.dialogues || []).map((d) => d.id));
  for (const spk of session?.spokenItems || []) {
    if (spk.id.startsWith("spk-d-")) {
      const rest = spk.id.slice("spk-d-".length);
      const matchedScenario = DIALOGUE_SCENARIOS.find((s) =>
        rest.startsWith(`${s.id}-`)
      );
      if (matchedScenario) {
        sessionDialogueIds.add(matchedScenario.id);
      }
    }
  }
  const sessionTrackIds = new Set((session?.listenedTracks || []).map((t) => t.id));
  if (sessionDialogueIds.size === 0 && progress?.dialogueCompletedIds?.length) {
    for (const id of progress.dialogueCompletedIds.slice(-10)) {
      sessionDialogueIds.add(id);
    }
  }
  if (sessionTrackIds.size === 0 && progress?.listenedTrackIds?.length) {
    for (const id of progress.listenedTrackIds.slice(-10)) {
      sessionTrackIds.add(id);
    }
  }

  // Build reply distractor pool across level (and nearby levels if needed)
  const levelScenarios = DIALOGUE_SCENARIOS.filter((s) => s.level === selectedLevel);
  const fallbackScenarios = DIALOGUE_SCENARIOS.filter(
    (s) => Math.abs(s.level - selectedLevel) <= 1
  );
  const replyDistractorScenarios =
    levelScenarios.length >= 6 ? levelScenarios : fallbackScenarios;

  const allReplyTurns = replyDistractorScenarios.flatMap((s) => s.turns);

  // Order candidate scenarios: practiced in session first, then selectedLevel
  const prioritizedScenarios = [
    ...shuffleArray(DIALOGUE_SCENARIOS.filter((s) => sessionDialogueIds.has(s.id))),
    ...shuffleArray(
      levelScenarios.filter((s) => !sessionDialogueIds.has(s.id))
    ),
  ];

  // Order candidate listening passages: listened in session first, then selectedLevel dialogue passages
  const levelDialoguePassages = LISTENING_PASSAGES.filter(
    (p) => p.level === selectedLevel && p.format === "dialogue"
  );
  const fallbackPassages = LISTENING_PASSAGES.filter(
    (p) => p.level === selectedLevel
  );
  const prioritizedPassages = [
    ...shuffleArray(LISTENING_PASSAGES.filter((p) => sessionTrackIds.has(p.id))),
    ...shuffleArray(
      (levelDialoguePassages.length > 0 ? levelDialoguePassages : fallbackPassages).filter(
        (p) => !sessionTrackIds.has(p.id)
      )
    ),
  ];

  const replyQuestions: DailyRecapQuestion[] = [];
  const seenKeys = new Set<string>();

  for (const scenario of prioritizedScenarios) {
    if (replyQuestions.length >= count + 2) break;
    const isFromSession = sessionDialogueIds.has(scenario.id);
    const turnPairs: Array<{ prevIdx: number; currIdx: number }> = [];
    for (let tIdx = 1; tIdx < scenario.turns.length; tIdx++) {
      const prev = scenario.turns[tIdx - 1];
      const curr = scenario.turns[tIdx];
      if (prev.speaker !== curr.speaker && prev.hanzi.trim() && curr.hanzi.trim()) {
        turnPairs.push({ prevIdx: tIdx - 1, currIdx: tIdx });
      }
    }
    for (const pair of shuffleArray(turnPairs).slice(0, 2)) {
      const prev = scenario.turns[pair.prevIdx];
      const curr = scenario.turns[pair.currIdx];
      const dedupeKey = `${scenario.id}-${pair.prevIdx}`;
      if (seenKeys.has(dedupeKey)) continue;

      const distractors = shuffleArray(
        allReplyTurns.filter(
          (t) =>
            t.hanzi !== curr.hanzi &&
            t.hanzi !== prev.hanzi &&
            stripTrailingPunctuation(t.hanzi) !== stripTrailingPunctuation(curr.hanzi) &&
            t.meaning !== curr.meaning
        )
      )
        .filter((t, idx, arr) => arr.findIndex((x) => x.hanzi === t.hanzi) === idx)
        .slice(0, 3);

      if (distractors.length < 3) continue;
      seenKeys.add(dedupeKey);

      const options = shuffleArray([
        curr.hanzi,
        ...distractors.map((d) => d.hanzi),
      ]);
      const correctIndex = options.indexOf(curr.hanzi);
      if (correctIndex < 0) continue;

      replyQuestions.push({
        id: `ld-reply-${scenario.id}-${pair.currIdx}-${Math.random().toString(36).slice(2, 6)}`,
        questionType: "listening_dialogue",
        sourceLabel: isFromSession
          ? `${sourcePrefix} · Tình huống đã học`
          : `${sourcePrefix} · HSK ${scenario.level}`,
        promptVi: `Nghe câu thoại của ${prev.speakerName} (${scenario.title}) và chọn câu trả lời đúng nhất:`,
        promptSub: prev.hanzi,
        hidePromptUntilAnswer: true,
        speakerLabel: `${prev.speakerName} hỏi / nói`,
        audioText: prev.hanzi,
        audioLines: [
          {
            text: prev.hanzi,
            gender: prev.speaker === "B" ? "male" : "female",
          },
        ],
        dialogueLines: [
          {
            speaker: prev.speakerName,
            hanzi: prev.hanzi,
            pinyin: prev.pinyin,
            meaning: prev.meaning,
          },
          {
            speaker: `${curr.speakerName} (Đáp án)`,
            hanzi: curr.hanzi,
            pinyin: curr.pinyin,
            meaning: curr.meaning,
          },
        ],
        options,
        correctIndex,
        explanationVi: `${prev.speakerName}: "${prev.hanzi}" (${prev.meaning}) → Đáp lại đúng: "${curr.hanzi}" (${curr.pinyin}) — ${curr.meaning}.`,
      });
    }
  }

  const comprehensionQuestions: DailyRecapQuestion[] = [];
  for (const passage of prioritizedPassages) {
    if (comprehensionQuestions.length >= count) break;
    const isFromSession = sessionTrackIds.has(passage.id);
    for (const q of shuffleArray(passage.questions)) {
      if (comprehensionQuestions.length >= count) break;
      const startIdx = Math.max(0, Math.min(q.relatedSentenceIndex, passage.sentences.length - 1));
      const clipEndIdx = Math.min(passage.sentences.length, startIdx + 2);
      const clipSentences = passage.sentences.slice(startIdx, clipEndIdx);
      if (clipSentences.length === 0 || q.options.length < 2) continue;

      const correctText = q.options[q.correctIndex];
      if (!correctText) continue;

      const dedupeKey = `${passage.id}-${q.id}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const paddedOptions = shuffleArray(q.options);
      const nextCorrectIdx = paddedOptions.indexOf(correctText);
      if (nextCorrectIdx < 0) continue;

      comprehensionQuestions.push({
        id: `ld-comp-${passage.id}-${q.id}-${Math.random().toString(36).slice(2, 6)}`,
        questionType: "listening_dialogue",
        sourceLabel: isFromSession
          ? `${sourcePrefix} · Bài nghe đã luyện`
          : `${sourcePrefix} · ${passage.title}`,
        promptVi: `Nghe đoạn thoại (${passage.title}) và chọn câu đúng: ${q.questionVi}`,
        promptSub: clipSentences.map((s) => s.hanzi).join(" "),
        hidePromptUntilAnswer: true,
        speakerLabel: clipSentences
          .map((s) => s.speaker || "Người nói")
          .filter((v, i, a) => a.indexOf(v) === i)
          .join(" & "),
        audioText: clipSentences.map((s) => s.hanzi).join(" "),
        audioLines: clipSentences.map((s, idx) => ({
          text: s.hanzi,
          gender: s.speakerGender || (idx % 2 === 0 ? "female" : "male"),
        })),
        dialogueLines: clipSentences.map((s, idx) => ({
          speaker: s.speaker || `Người ${idx + 1}`,
          hanzi: s.hanzi,
          pinyin: s.pinyin,
          meaning: s.meaning,
        })),
        options: paddedOptions,
        correctIndex: nextCorrectIdx,
        explanationVi: `${q.explanationVi} (Câu thoại: ${clipSentences
          .map((s) => `${s.hanzi} — ${s.meaning}`)
          .join(" / ")})`,
      });
    }
  }

  // Mix reply + comprehension questions alternately
  const combined: DailyRecapQuestion[] = [];
  const maxLen = Math.max(replyQuestions.length, comprehensionQuestions.length);
  for (let i = 0; i < maxLen && combined.length < count; i++) {
    if (i < replyQuestions.length && combined.length < count) {
      combined.push(replyQuestions[i]);
    }
    if (i < comprehensionQuestions.length && combined.length < count) {
      combined.push(comprehensionQuestions[i]);
    }
  }
  return combined.slice(0, count);
}

function buildVocabRecapQuestions(params: {
  targets: VocabWord[];
  distractorSource: VocabWord[];
  wrongWordIds: Set<string>;
  priorityWordIds: Set<string>;
  writtenCharSet: Set<string>;
  selectedLevel: HSKLevel;
  contextDayLabel: "hôm nay" | "hôm trước";
  idPrefix: string;
}): DailyRecapQuestion[] {
  const {
    targets,
    distractorSource,
    wrongWordIds,
    priorityWordIds,
    writtenCharSet,
    selectedLevel,
    contextDayLabel,
    idPrefix,
  } = params;

  return targets.map((target, index) => {
    const isWrong = wrongWordIds.has(target.id);
    const isStudied = priorityWordIds.has(target.id);
    const isWrittenChar = Array.from(target.hanzi).some((ch) => writtenCharSet.has(ch));

    const sourceLabel = isWrong
      ? `Ôn lại từ từng sai ${contextDayLabel}`
      : isStudied
        ? `Bài học ${contextDayLabel}`
        : isWrittenChar
          ? `Chữ Hán viết ${contextDayLabel}`
          : `Củng cố HSK ${selectedLevel}`;

    const variant = index % 4;
    const distractors = shuffleArray(
      distractorSource.filter(
        (d) =>
          d.id !== target.id &&
          d.hanzi !== target.hanzi &&
          d.meaning !== target.meaning &&
          d.pinyin !== target.pinyin
      )
    ).slice(0, 3);

    if (variant === 0) {
      const rawOptions = [target.meaning, ...distractors.map((d) => d.meaning)];
      const shuffled = shuffleArray(rawOptions);
      return {
        id: `${idPrefix}-${index}-${target.id}`,
        questionType: "vocab",
        sourceLabel,
        promptVi: `Nghĩa tiếng Việt của từ "${target.hanzi}" là gì?`,
        promptSub: `${target.hanzi} (${target.pinyin})`,
        audioText: target.hanzi,
        options: shuffled,
        correctIndex: shuffled.indexOf(target.meaning),
        explanationVi: `${target.hanzi} (${target.pinyin}) có nghĩa là "${target.meaning}". Ví dụ: ${target.exampleHanzi} — ${target.exampleMeaning}`,
      };
    }

    if (variant === 1) {
      const rawOptions = [target.hanzi, ...distractors.map((d) => d.hanzi)];
      const shuffled = shuffleArray(rawOptions);
      return {
        id: `${idPrefix}-${index}-${target.id}`,
        questionType: "vocab",
        sourceLabel,
        promptVi: `Chọn chữ Hán đúng cho nghĩa: "${target.meaning}"`,
        promptSub: `Gợi ý Pinyin: ${target.pinyin}`,
        options: shuffled,
        correctIndex: shuffled.indexOf(target.hanzi),
        explanationVi: `"${target.meaning}" viết là ${target.hanzi} (${target.pinyin}). ${target.writingTip || ""}`,
      };
    }

    if (variant === 2) {
      const rawOptions = [target.pinyin, ...distractors.map((d) => d.pinyin)];
      const shuffled = shuffleArray(rawOptions);
      return {
        id: `${idPrefix}-${index}-${target.id}`,
        questionType: "vocab",
        sourceLabel,
        promptVi: `Phiên âm Pinyin chuẩn của từ "${target.hanzi}" là gì?`,
        promptSub: target.hanzi,
        audioText: target.hanzi,
        options: shuffled,
        correctIndex: shuffled.indexOf(target.pinyin),
        explanationVi: `${target.hanzi} đọc là "${target.pinyin}", nghĩa là "${target.meaning}".`,
      };
    }

    const rawOptions = [target.meaning, ...distractors.map((d) => d.meaning)];
    const shuffled = shuffleArray(rawOptions);
    return {
      id: `${idPrefix}-${index}-${target.id}`,
      questionType: "vocab",
      sourceLabel,
      promptVi: `Nghe và nhìn ví dụ, từ "${target.hanzi}" trong câu mang nghĩa nào?`,
      promptSub: target.exampleHanzi || target.hanzi,
      audioText: target.exampleHanzi || target.hanzi,
      options: shuffled,
      correctIndex: shuffled.indexOf(target.meaning),
      explanationVi: `Trong câu "${target.exampleHanzi}" (${target.examplePinyin}), "${target.hanzi}" nghĩa là "${target.meaning}".`,
    };
  });
}

function pickOrderedTargetWords(params: {
  session?: DailySessionLog | null;
  progress?: LearningProgress;
  allWords: VocabWord[];
  selectedLevel: HSKLevel;
  count: number;
}): {
  targets: VocabWord[];
  distractorSource: VocabWord[];
  wrongWordIds: Set<string>;
  priorityWordIds: Set<string>;
  writtenCharSet: Set<string>;
} {
  const { session, progress, allWords, selectedLevel, count } = params;
  const levelWords = allWords.filter((w) => w.level === selectedLevel);
  const fallbackPool = levelWords.length >= 12 ? levelWords : allWords;

  const priorityWordIds = new Set<string>();
  const wrongWordIds = new Set<string>();

  for (const d of session?.drills || []) {
    if (d.wordId) {
      priorityWordIds.add(d.wordId);
      if (!d.isCorrect) wrongWordIds.add(d.wordId);
    }
  }
  for (const w of session?.wordsMastered || []) {
    priorityWordIds.add(w.id);
  }
  for (const spk of session?.spokenItems || []) {
    if (spk.id.startsWith("spk-v-")) {
      priorityWordIds.add(spk.id.slice("spk-v-".length));
    }
  }

  // If previous session has sparse logs, supplement with historical drillWordStats & recent mastered words
  if (priorityWordIds.size < count && progress?.drillWordStats) {
    const statEntries = Object.entries(progress.drillWordStats).sort((a, b) => {
      const aWrong = a[1].total - a[1].correct;
      const bWrong = b[1].total - b[1].correct;
      return bWrong - aWrong;
    });
    for (const [id, stat] of statEntries) {
      priorityWordIds.add(id);
      if (stat.total > stat.correct) wrongWordIds.add(id);
      if (priorityWordIds.size >= count * 2) break;
    }
  }
  if (priorityWordIds.size < count && progress?.masteredWordIds?.length) {
    for (const id of progress.masteredWordIds.slice(-count * 2)) {
      priorityWordIds.add(id);
    }
  }

  const wordById = new Map<string, VocabWord>();
  for (const w of allWords) {
    wordById.set(w.id, w);
  }

  const wrongWords: VocabWord[] = [];
  const studiedWords: VocabWord[] = [];
  for (const id of priorityWordIds) {
    const found = wordById.get(id);
    if (!found) continue;
    if (wrongWordIds.has(id)) {
      wrongWords.push(found);
    } else {
      studiedWords.push(found);
    }
  }

  const writtenCharSet = new Set((session?.charsWritten || []).map((c) => c.char));
  if (writtenCharSet.size === 0 && progress?.writtenChars?.length) {
    for (const ch of progress.writtenChars.slice(-12)) {
      writtenCharSet.add(ch);
    }
  }
  const charMatchedWords =
    writtenCharSet.size > 0
      ? fallbackPool.filter(
          (w) =>
            !priorityWordIds.has(w.id) &&
            Array.from(w.hanzi).some((ch) => writtenCharSet.has(ch))
        )
      : [];

  const remainingPool = shuffleArray(
    fallbackPool.filter(
      (w) =>
        !priorityWordIds.has(w.id) &&
        !charMatchedWords.some((cw) => cw.id === w.id)
    )
  );

  const orderedTargets = [
    ...shuffleArray(wrongWords),
    ...shuffleArray(studiedWords),
    ...shuffleArray(charMatchedWords),
    ...remainingPool,
  ];

  const uniqueTargets: VocabWord[] = [];
  const seenHanzi = new Set<string>();
  for (const w of orderedTargets) {
    if (seenHanzi.has(w.hanzi)) continue;
    seenHanzi.add(w.hanzi);
    uniqueTargets.push(w);
    if (uniqueTargets.length >= count) break;
  }

  const distractorSource = fallbackPool.length >= 6 ? fallbackPool : allWords;
  return {
    targets: uniqueTargets,
    distractorSource,
    wrongWordIds,
    priorityWordIds,
    writtenCharSet,
  };
}

export function buildDailyRecapQuiz(params: {
  session: DailySessionLog;
  allWords: VocabWord[];
  selectedLevel: HSKLevel;
  count?: number;
}): DailyRecapQuestion[] {
  const { session, allWords, selectedLevel, count = 10 } = params;
  const listeningCount = Math.min(2, Math.max(0, Math.floor(count / 4)));
  const vocabCount = Math.max(1, count - listeningCount);

  const {
    targets,
    distractorSource,
    wrongWordIds,
    priorityWordIds,
    writtenCharSet,
  } = pickOrderedTargetWords({
    session,
    allWords,
    selectedLevel,
    count: vocabCount,
  });

  const vocabQs = buildVocabRecapQuestions({
    targets,
    distractorSource,
    wrongWordIds,
    priorityWordIds,
    writtenCharSet,
    selectedLevel,
    contextDayLabel: "hôm nay",
    idPrefix: "recap-q",
  });

  const listeningQs = buildListeningDialogueReviewQuestions({
    session,
    selectedLevel,
    count: listeningCount,
    sourcePrefix: "Nghe câu thoại hôm nay",
  });

  // Interleave listening questions smoothly around positions 4 and 8
  const merged: DailyRecapQuestion[] = [];
  let lIdx = 0;
  for (let i = 0; i < vocabQs.length; i++) {
    merged.push(vocabQs[i]);
    if ((i === 2 || i === 5) && lIdx < listeningQs.length) {
      merged.push(listeningQs[lIdx++]);
    }
  }
  while (lIdx < listeningQs.length) {
    merged.push(listeningQs[lIdx++]);
  }
  return merged.slice(0, count);
}

export function buildPreviousDayReviewQuiz(params: {
  previousSession?: DailySessionLog | null;
  progress?: LearningProgress;
  allWords: VocabWord[];
  selectedLevel: HSKLevel;
  count?: number;
  listeningOnly?: boolean;
}): DailyRecapQuestion[] {
  const {
    previousSession,
    progress,
    allWords,
    selectedLevel,
    count = 12,
    listeningOnly = false,
  } = params;

  if (listeningOnly) {
    return buildListeningDialogueReviewQuestions({
      session: previousSession,
      progress,
      selectedLevel,
      count,
      sourcePrefix: "Luyện Nghe câu thoại",
    });
  }

  const listeningCount = Math.min(4, Math.max(2, Math.round(count / 3)));
  const vocabCount = Math.max(1, count - listeningCount);

  const {
    targets,
    distractorSource,
    wrongWordIds,
    priorityWordIds,
    writtenCharSet,
  } = pickOrderedTargetWords({
    session: previousSession,
    progress,
    allWords,
    selectedLevel,
    count: vocabCount,
  });

  const vocabQs = buildVocabRecapQuestions({
    targets,
    distractorSource,
    wrongWordIds,
    priorityWordIds,
    writtenCharSet,
    selectedLevel,
    contextDayLabel: "hôm trước",
    idPrefix: "prev-q",
  });

  const listeningQs = buildListeningDialogueReviewQuestions({
    session: previousSession,
    progress,
    selectedLevel,
    count: listeningCount,
    sourcePrefix: "Nghe câu thoại · Hôm trước",
  });

  // Interleave every ~2 vocab questions with 1 listening-dialogue question
  const combined: DailyRecapQuestion[] = [];
  let vIdx = 0;
  let lIdx = 0;
  while (vIdx < vocabQs.length || lIdx < listeningQs.length) {
    for (let k = 0; k < 2 && vIdx < vocabQs.length; k++) {
      combined.push(vocabQs[vIdx++]);
    }
    if (lIdx < listeningQs.length) {
      combined.push(listeningQs[lIdx++]);
    }
  }
  return combined.slice(0, count);
}
