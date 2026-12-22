import type { ExamPartId, HSKLevel, LearningProgress } from "../types/hsk";

export interface UserLevelSummary {
  level: number;
  title: string;
  stars: number;
  totalXp: number;
  currentLevelMinXp: number;
  nextLevelXp: number;
  progressPct: number;
  xpToNext: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  masteredCount: number;
  xpFromTime: number;
  xpFromExercises: number;
  xpFromExams: number;
}

export interface HskXpRequirement {
  level: HSKLevel;
  targetXp: number;
  stepXp: number;
}

export interface HskXpProgression {
  level: HSKLevel;
  prevTargetXp: number;
  targetXp: number;
  stepXp: number;
  gainedInStage: number;
  remainingXp: number;
  progressPct: number;
  xpReached: boolean;
}

export interface LevelUpUnlockBlocker {
  type: "xp_required" | "remedial_required" | "exam_required" | "completed";
  levelToTest: HSKLevel;
  nextLevel?: HSKLevel;
  remedialLevel?: HSKLevel;
  pendingParts?: ExamPartId[];
  remainingXp?: number;
  targetXp?: number;
}

export const LEVEL_UP_PASS_RATIO = 0.85;
export const LEVEL_UP_PASS_PERCENT = 85;
export const REMEDIAL_PASS_RATIO = 1.0;
export const REMEDIAL_PASS_PERCENT = 100;

export const ALL_EXAM_PARTS: ExamPartId[] = [
  "vocab",
  "translate",
  "write_hanzi",
  "dialogue",
  "reading",
  "listening_dialogue",
];

// Progressive XP targets scaling steeply across HSK 1–9
export const HSK_XP_REQUIREMENTS: Record<HSKLevel, HskXpRequirement> = {
  1: { level: 1, targetXp: 1000, stepXp: 1000 },
  2: { level: 2, targetXp: 2500, stepXp: 1500 },
  3: { level: 3, targetXp: 5000, stepXp: 2500 },
  4: { level: 4, targetXp: 8500, stepXp: 3500 },
  5: { level: 5, targetXp: 13000, stepXp: 4500 },
  6: { level: 6, targetXp: 19000, stepXp: 6000 },
  7: { level: 7, targetXp: 27000, stepXp: 8000 },
  8: { level: 8, targetXp: 37000, stepXp: 10000 },
  9: { level: 9, targetXp: 50000, stepXp: 13000 },
};

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  if (safeLevel <= 1) return 0;
  return 200 * safeLevel * (safeLevel - 1) + 100 * (safeLevel - 1);
}

export function getLevelTitle(level: number): string {
  if (level >= 43) return "Thái đấu Hán ngữ";
  if (level >= 35) return "Trạng nguyên HSK";
  if (level >= 27) return "Tông sư Hán học";
  if (level >= 20) return "Học thần HSK";
  if (level >= 15) return "Học bá";
  if (level >= 10) return "Học giả";
  if (level >= 6) return "Tài tử Hán ngữ";
  if (level >= 3) return "Môn sinh";
  return "Tân sinh";
}

export function getLevelUpExamId(level: HSKLevel): string {
  return `levelup-hsk${level}`;
}

export function getRemedialExamId(level: HSKLevel): string {
  return `remedial-hsk${level}`;
}

export function isLevelUpExamPassed(
  level: HSKLevel,
  progress?: Partial<LearningProgress> | null
): boolean {
  const attempt = progress?.examAttempts?.[getLevelUpExamId(level)];
  if (!attempt || typeof attempt !== "object") return false;
  const total = Number(attempt.totalQuestions || 0);
  const best = Number(attempt.bestScore || 0);
  if (total <= 0) return false;
  return best / total >= LEVEL_UP_PASS_RATIO;
}

/**
 * After passing HSK L at >= 85%, returns the list of parts in HSK L
 * that were not yet passed at 100% (either in the level-up exam or in remedial-hskL).
 */
export function getPendingRemedialParts(
  level: HSKLevel,
  progress?: Partial<LearningProgress> | null
): ExamPartId[] {
  if (!isLevelUpExamPassed(level, progress)) return [];
  const luAttempt = progress?.examAttempts?.[getLevelUpExamId(level)];
  if (!luAttempt) return [];

  if (
    luAttempt.totalQuestions > 0 &&
    luAttempt.bestScore >= luAttempt.totalQuestions
  ) {
    return [];
  }

  const remAttempt = progress?.examAttempts?.[getRemedialExamId(level)];
  if (
    remAttempt &&
    remAttempt.totalQuestions > 0 &&
    remAttempt.bestScore >= remAttempt.totalQuestions
  ) {
    return [];
  }

  const hasStructuredPartScores = Boolean(
    luAttempt.partScores && Object.keys(luAttempt.partScores).length > 0
  );
  const pending: ExamPartId[] = [];
  for (const part of ALL_EXAM_PARTS) {
    const luPart = luAttempt.partScores?.[part];
    // Preserve backward compatibility for earlier 5-part level-up exams that didn't test newly added parts
    if (hasStructuredPartScores && (!luPart || luPart.total <= 0)) {
      continue;
    }
    const remPart = remAttempt?.partScores?.[part];
    const clearedByLu = Boolean(
      luPart && luPart.total > 0 && luPart.correct >= luPart.total
    );
    const clearedByRem = Boolean(
      remPart && remPart.total > 0 && remPart.correct >= remPart.total
    );
    if (!clearedByLu && !clearedByRem) {
      pending.push(part);
    }
  }

  // Fallback if partScores missing on legacy attempt but score < 100%
  if (pending.length === 0 && !hasStructuredPartScores && luAttempt.bestScore < luAttempt.totalQuestions) {
    return [...ALL_EXAM_PARTS];
  }

  return pending;
}

export function getMaxUnlockedHskLevel(
  progress?: Partial<LearningProgress> | null
): HSKLevel {
  let maxLevel: HSKLevel = 1;
  for (let lvl = 1; lvl <= 8; lvl++) {
    const passedCurrent = isLevelUpExamPassed(lvl as HSKLevel, progress);
    const prevLevelClear =
      lvl === 1 ||
      getPendingRemedialParts((lvl - 1) as HSKLevel, progress).length === 0;
    if (passedCurrent && prevLevelClear) {
      maxLevel = (lvl + 1) as HSKLevel;
    } else {
      break;
    }
  }
  return maxLevel;
}

export function isHskLevelUnlocked(
  level: HSKLevel,
  progress?: Partial<LearningProgress> | null
): boolean {
  if (level <= 1) return true;
  return level <= getMaxUnlockedHskLevel(progress);
}

export function computeHskXpProgression(
  totalXp: number,
  level: HSKLevel
): HskXpProgression {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const req = HSK_XP_REQUIREMENTS[level];
  const prevTargetXp =
    level === 1 ? 0 : HSK_XP_REQUIREMENTS[(level - 1) as HSKLevel].targetXp;
  const gainedInStage = Math.max(0, safeXp - prevTargetXp);
  const progressPct = Math.min(
    100,
    Math.round((gainedInStage / Math.max(1, req.stepXp)) * 100)
  );
  const remainingXp = Math.max(0, req.targetXp - safeXp);

  return {
    level,
    prevTargetXp,
    targetXp: req.targetXp,
    stepXp: req.stepXp,
    gainedInStage,
    remainingXp,
    progressPct,
    xpReached: safeXp >= req.targetXp,
  };
}

export function getUnlockBlockerForNextLevel(
  progress: Partial<LearningProgress> | null | undefined,
  totalXp: number
): LevelUpUnlockBlocker {
  const maxUnlocked = getMaxUnlockedHskLevel(progress);
  if (maxUnlocked >= 9 && isLevelUpExamPassed(9, progress)) {
    const pending9 = getPendingRemedialParts(9, progress);
    if (pending9.length > 0) {
      return {
        type: "remedial_required",
        levelToTest: 9,
        remedialLevel: 9,
        pendingParts: pending9,
      };
    }
    return { type: "completed", levelToTest: 9 };
  }

  // Check if current maxUnlocked passed >= 85%, meaning previous level remedial parts block nextLevel!
  if (maxUnlocked > 1 && maxUnlocked < 9 && isLevelUpExamPassed(maxUnlocked, progress)) {
    const prevLvl = (maxUnlocked - 1) as HSKLevel;
    const pendingPrev = getPendingRemedialParts(prevLvl, progress);
    if (pendingPrev.length > 0) {
      return {
        type: "remedial_required",
        levelToTest: maxUnlocked,
        nextLevel: (maxUnlocked + 1) as HSKLevel,
        remedialLevel: prevLvl,
        pendingParts: pendingPrev,
      };
    }
  }

  const xpProg = computeHskXpProgression(totalXp, maxUnlocked);
  if (!xpProg.xpReached) {
    return {
      type: "xp_required",
      levelToTest: maxUnlocked,
      nextLevel: maxUnlocked < 9 ? ((maxUnlocked + 1) as HSKLevel) : undefined,
      remainingXp: xpProg.remainingXp,
      targetXp: xpProg.targetXp,
    };
  }

  return {
    type: "exam_required",
    levelToTest: maxUnlocked,
    nextLevel: maxUnlocked < 9 ? ((maxUnlocked + 1) as HSKLevel) : undefined,
  };
}

export function computeUserLevelSummary(
  progress: Partial<LearningProgress> | undefined
): UserLevelSummary {
  const p = progress || {};
  const studySeconds = Math.max(0, Math.floor(Number(p.studySeconds || 0)));
  const studyMinutes = Math.floor(studySeconds / 60);

  const drillTotal = Math.max(0, Math.floor(Number(p.drillTotal || 0)));
  const drillCorrect = Math.max(
    0,
    Math.min(drillTotal, Math.floor(Number(p.drillCorrect || 0)))
  );
  const masteredCount = Array.isArray(p.masteredWordIds)
    ? p.masteredWordIds.length
    : 0;
  const writtenCount = Array.isArray(p.writtenChars) ? p.writtenChars.length : 0;
  const spokenCount = Array.isArray(p.spokenItemIds) ? p.spokenItemIds.length : 0;
  const listenedCount = Array.isArray(p.listenedTrackIds)
    ? p.listenedTrackIds.length
    : 0;
  const dialogueCount = Array.isArray(p.dialogueCompletedIds)
    ? p.dialogueCompletedIds.length
    : 0;

  const examEntries =
    p.examAttempts && typeof p.examAttempts === "object"
      ? Object.values(p.examAttempts)
      : [];
  const examsCount = examEntries.length;
  const examBestScoresSum = examEntries.reduce((acc, item) => {
    const score =
      item && typeof item === "object" && "bestScore" in item
        ? Math.max(0, Math.floor(Number((item as { bestScore?: unknown }).bestScore || 0)))
        : 0;
    return acc + score;
  }, 0);

  const exercisesCount =
    drillTotal + writtenCount + spokenCount + listenedCount + dialogueCount;

  // XP is calculated strictly from completed lessons, exercises, vocabulary & exams (NOT online minutes)
  const xpFromTime = 0;
  const xpFromExercises =
    drillTotal * 2 +
    drillCorrect * 5 +
    masteredCount * 8 +
    writtenCount * 6 +
    spokenCount * 10 +
    listenedCount * 25 +
    dialogueCount * 30;
  const xpFromExams = examsCount * 50 + examBestScoresSum * 2;
  const totalXp = Math.max(0, xpFromExercises + xpFromExams);

  let level = 1;
  while (level < 50 && totalXp >= xpRequiredForLevel(level + 1)) {
    level += 1;
  }

  const currentLevelMinXp = xpRequiredForLevel(level);
  const nextLevelXp = xpRequiredForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelMinXp);
  const gainedInLevel = Math.max(0, totalXp - currentLevelMinXp);
  const progressPct =
    level >= 50 ? 100 : Math.min(100, Math.round((gainedInLevel / span) * 100));
  const xpToNext = level >= 50 ? 0 : Math.max(0, nextLevelXp - totalXp);

  return {
    level,
    title: getLevelTitle(level),
    stars: Math.min(5, Math.max(1, Math.ceil(level / 4))),
    totalXp,
    currentLevelMinXp,
    nextLevelXp,
    progressPct,
    xpToNext,
    studyMinutes,
    exercisesCount,
    examsCount,
    masteredCount,
    xpFromTime,
    xpFromExercises,
    xpFromExams,
  };
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
