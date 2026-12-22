import {
  DailyActivityEntry,
  DrillWordStat,
  ExamAttemptRecord,
  ExamPartId,
  LearningProgress,
  VocabWord,
} from "../types/hsk";

const MAX_LIST_LEN = 5000;
const MAX_DIALOGUES_LEN = 500;
const MAX_LISTENED_LEN = 1000;
const MAX_DRILL_COUNT = 1000000;
const MAX_EXAMS = 200;

export const EMPTY_LEARNING_PROGRESS: LearningProgress = {
  masteredWordIds: [],
  writtenChars: [],
  drillCorrect: 0,
  drillTotal: 0,
  drillWordStats: {},
  dialogueCompletedIds: [],
  spokenItemIds: [],
  listenedTrackIds: [],
  examAttempts: {},
  studySeconds: 0,
  dailyActivity: {},
};

function unionStringArray(
  a: unknown,
  b: unknown,
  maxLen: number
): string[] {
  const seen = new Set<string>();
  const addList = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (typeof item === "string" && item.length > 0 && item.length <= 200) {
        seen.add(item);
        if (seen.size >= maxLen) return;
      }
    }
  };
  addList(a);
  addList(b);
  return Array.from(seen);
}

function mergeDrillWordStats(
  a?: Record<string, DrillWordStat>,
  b?: Record<string, DrillWordStat>
): Record<string, DrillWordStat> {
  const out: Record<string, DrillWordStat> = {};
  const allKeys = new Set([
    ...(a && typeof a === "object" ? Object.keys(a) : []),
    ...(b && typeof b === "object" ? Object.keys(b) : []),
  ]);

  for (const key of Array.from(allKeys).slice(0, MAX_LIST_LEN)) {
    const statA = a?.[key];
    const statB = b?.[key];
    if (!statA && !statB) continue;
    if (!statA) {
      out[key] = {
        correct: Math.max(0, Math.floor(Number(statB?.correct) || 0)),
        total: Math.max(0, Math.floor(Number(statB?.total) || 0)),
        ...(statB?.lastWrongAt ? { lastWrongAt: statB.lastWrongAt } : {}),
        ...(Array.isArray(statB?.modesWrong) ? { modesWrong: [...statB.modesWrong] } : {}),
      };
      continue;
    }
    if (!statB) {
      out[key] = {
        correct: Math.max(0, Math.floor(Number(statA.correct) || 0)),
        total: Math.max(0, Math.floor(Number(statA.total) || 0)),
        ...(statA.lastWrongAt ? { lastWrongAt: statA.lastWrongAt } : {}),
        ...(Array.isArray(statA.modesWrong) ? { modesWrong: [...statA.modesWrong] } : {}),
      };
      continue;
    }
    const total = Math.max(
      Math.max(0, Math.floor(Number(statA.total) || 0)),
      Math.max(0, Math.floor(Number(statB.total) || 0))
    );
    const correct = Math.min(
      total,
      Math.max(
        Math.max(0, Math.floor(Number(statA.correct) || 0)),
        Math.max(0, Math.floor(Number(statB.correct) || 0))
      )
    );
    const modesWrong = Array.from(
      new Set([
        ...(Array.isArray(statA.modesWrong) ? statA.modesWrong : []),
        ...(Array.isArray(statB.modesWrong) ? statB.modesWrong : []),
      ])
    ).slice(0, 20);
    const lastWrongAt =
      (statA.lastWrongAt || "") >= (statB.lastWrongAt || "")
        ? statA.lastWrongAt
        : statB.lastWrongAt;
    out[key] = {
      correct,
      total,
      ...(lastWrongAt ? { lastWrongAt } : {}),
      ...(modesWrong.length > 0 ? { modesWrong } : {}),
    };
  }
  return out;
}

const EXAM_PART_IDS: ExamPartId[] = [
  "vocab",
  "translate",
  "write_hanzi",
  "dialogue",
  "reading",
  "listening_dialogue",
];

function mergeExamAttempts(
  a?: Record<string, ExamAttemptRecord>,
  b?: Record<string, ExamAttemptRecord>
): Record<string, ExamAttemptRecord> {
  const out: Record<string, ExamAttemptRecord> = {};
  const allKeys = new Set([
    ...(a && typeof a === "object" ? Object.keys(a) : []),
    ...(b && typeof b === "object" ? Object.keys(b) : []),
  ]);

  for (const examId of Array.from(allKeys).slice(0, MAX_EXAMS)) {
    const recA = a?.[examId];
    const recB = b?.[examId];
    const chosen = recA && recB
      ? (recB.bestScore > recA.bestScore ||
        (recB.bestScore === recA.bestScore &&
          (recB.lastAttemptAt || "") > (recA.lastAttemptAt || ""))
          ? recB
          : recA)
      : recA || recB;
    if (!chosen) continue;

    if (recA && recB) {
      const mergedPartScores = { ...(recA.partScores || {}) } as Record<
        ExamPartId,
        { correct: number; total: number }
      >;
      for (const partId of EXAM_PART_IDS) {
        const pA = recA.partScores?.[partId];
        const pB = recB.partScores?.[partId];
        if (!pA && !pB) continue;
        mergedPartScores[partId] = {
          correct: Math.max(Number(pA?.correct) || 0, Number(pB?.correct) || 0),
          total: Math.max(Number(pA?.total) || 0, Number(pB?.total) || 0),
        };
      }
      out[examId] = {
        ...chosen,
        bestScore: Math.max(Number(recA.bestScore) || 0, Number(recB.bestScore) || 0),
        totalQuestions: Math.max(
          Number(recA.totalQuestions) || 0,
          Number(recB.totalQuestions) || 0
        ),
        lastAttemptAt:
          (recA.lastAttemptAt || "") >= (recB.lastAttemptAt || "")
            ? recA.lastAttemptAt
            : recB.lastAttemptAt,
        partScores: mergedPartScores,
      };
    } else {
      out[examId] = chosen;
    }
  }
  return out;
}

function mergeDailyActivity(
  a?: Record<string, DailyActivityEntry>,
  b?: Record<string, DailyActivityEntry>
): Record<string, DailyActivityEntry> {
  const out: Record<string, DailyActivityEntry> = {};
  const allKeys = new Set([
    ...(a && typeof a === "object" ? Object.keys(a) : []),
    ...(b && typeof b === "object" ? Object.keys(b) : []),
  ]);

  const sortedKeys = Array.from(allKeys)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()
    .slice(-365);

  for (const key of sortedKeys) {
    const eA = a?.[key];
    const eB = b?.[key];
    out[key] = {
      minutes: Math.max(
        0,
        Math.min(
          1440,
          Math.max(Math.floor(Number(eA?.minutes) || 0), Math.floor(Number(eB?.minutes) || 0))
        )
      ),
      exercises: Math.max(
        0,
        Math.min(
          5000,
          Math.max(Math.floor(Number(eA?.exercises) || 0), Math.floor(Number(eB?.exercises) || 0))
        )
      ),
      exams: Math.max(
        0,
        Math.min(
          100,
          Math.max(Math.floor(Number(eA?.exams) || 0), Math.floor(Number(eB?.exams) || 0))
        )
      ),
    };
  }
  return out;
}

/**
 * Monotonically merges two LearningProgress objects so accumulated progress
 * (mastered words, written chars, drills, exams, study time, daily activity)
 * is never silently wiped by a stale snapshot.
 */
export function mergeLearningProgress(
  a?: Partial<LearningProgress> | null,
  b?: Partial<LearningProgress> | null
): LearningProgress {
  const safeA: Partial<LearningProgress> =
    a && typeof a === "object" && !Array.isArray(a) ? a : {};
  const safeB: Partial<LearningProgress> =
    b && typeof b === "object" && !Array.isArray(b) ? b : {};

  const drillTotalA = Math.max(
    0,
    Math.min(MAX_DRILL_COUNT, Math.floor(Number(safeA.drillTotal) || 0))
  );
  const drillTotalB = Math.max(
    0,
    Math.min(MAX_DRILL_COUNT, Math.floor(Number(safeB.drillTotal) || 0))
  );
  const drillTotal = Math.max(drillTotalA, drillTotalB);

  const drillCorrectA = Math.max(
    0,
    Math.min(drillTotal, Math.floor(Number(safeA.drillCorrect) || 0))
  );
  const drillCorrectB = Math.max(
    0,
    Math.min(drillTotal, Math.floor(Number(safeB.drillCorrect) || 0))
  );
  const drillCorrect = Math.min(drillTotal, Math.max(drillCorrectA, drillCorrectB));

  const studySeconds = Math.max(
    0,
    Math.min(
      100000000,
      Math.max(
        Math.floor(Number(safeA.studySeconds) || 0),
        Math.floor(Number(safeB.studySeconds) || 0)
      )
    )
  );

  return {
    masteredWordIds: unionStringArray(
      safeA.masteredWordIds,
      safeB.masteredWordIds,
      MAX_LIST_LEN
    ),
    writtenChars: unionStringArray(safeA.writtenChars, safeB.writtenChars, MAX_LIST_LEN),
    drillCorrect,
    drillTotal,
    drillWordStats: mergeDrillWordStats(safeA.drillWordStats, safeB.drillWordStats),
    dialogueCompletedIds: unionStringArray(
      safeA.dialogueCompletedIds,
      safeB.dialogueCompletedIds,
      MAX_DIALOGUES_LEN
    ),
    spokenItemIds: unionStringArray(
      safeA.spokenItemIds,
      safeB.spokenItemIds,
      MAX_LIST_LEN
    ),
    listenedTrackIds: unionStringArray(
      safeA.listenedTrackIds,
      safeB.listenedTrackIds,
      MAX_LISTENED_LEN
    ),
    examAttempts: mergeExamAttempts(safeA.examAttempts, safeB.examAttempts),
    studySeconds,
    dailyActivity: mergeDailyActivity(safeA.dailyActivity, safeB.dailyActivity),
  };
}

export function mergeVocabWords(
  a?: VocabWord[] | null,
  b?: VocabWord[] | null
): VocabWord[] {
  const out: VocabWord[] = [];
  const seen = new Set<string>();
  const addList = (list?: VocabWord[] | null) => {
    if (!Array.isArray(list)) return;
    for (const w of list) {
      if (!w || typeof w !== "object" || !w.hanzi) continue;
      const key = `${w.level}:${w.hanzi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(w);
      if (out.length >= 1000) return;
    }
  };
  addList(a);
  addList(b);
  return out;
}

export function hasSubstantialProgress(p?: Partial<LearningProgress> | null): boolean {
  if (!p || typeof p !== "object") return false;
  if (Array.isArray(p.masteredWordIds) && p.masteredWordIds.length > 0) return true;
  if (Array.isArray(p.writtenChars) && p.writtenChars.length > 0) return true;
  if (Array.isArray(p.dialogueCompletedIds) && p.dialogueCompletedIds.length > 0) return true;
  if (Array.isArray(p.spokenItemIds) && p.spokenItemIds.length > 0) return true;
  if (Array.isArray(p.listenedTrackIds) && p.listenedTrackIds.length > 0) return true;
  if ((Number(p.drillTotal) || 0) > 0) return true;
  if ((Number(p.studySeconds) || 0) >= 60) return true;
  if (p.examAttempts && Object.keys(p.examAttempts).length > 0) return true;
  if (p.dailyActivity && Object.keys(p.dailyActivity).length > 0) return true;
  return false;
}

export function areProgressSnapshotsEquivalent(
  a: LearningProgress,
  b: LearningProgress
): boolean {
  return (
    a.drillCorrect === b.drillCorrect &&
    a.drillTotal === b.drillTotal &&
    (a.studySeconds || 0) === (b.studySeconds || 0) &&
    a.masteredWordIds.length === b.masteredWordIds.length &&
    a.writtenChars.length === b.writtenChars.length &&
    a.dialogueCompletedIds.length === b.dialogueCompletedIds.length &&
    (a.spokenItemIds?.length || 0) === (b.spokenItemIds?.length || 0) &&
    (a.listenedTrackIds?.length || 0) === (b.listenedTrackIds?.length || 0) &&
    Object.keys(a.examAttempts || {}).length === Object.keys(b.examAttempts || {}).length &&
    Object.keys(a.drillWordStats || {}).length === Object.keys(b.drillWordStats || {}).length &&
    Object.keys(a.dailyActivity || {}).length === Object.keys(b.dailyActivity || {}).length &&
    JSON.stringify(a) === JSON.stringify(b)
  );
}
