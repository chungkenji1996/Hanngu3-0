import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  clampStat,
  createInitialTeacherState,
  TEACHER_BY_ID,
} from "../data/hskTeachers";
import type {
  QuickReplyOption,
  TeacherChatMessage,
  TeacherCurriculumLesson,
  TeacherCurriculumSnapshot,
  TeacherEndSessionMemory,
  TeacherEvolutionEvent,
  TeacherExampleSentence,
  TeacherLearnerProfile,
  TeacherLessonStage,
  TeacherPersonaId,
  TeacherPersonalityStats,
  TeacherPrivateLessonMemory,
  TeacherProfile,
  TeacherReportCard,
  TeacherRunMode,
  TeacherSessionArchive,
  TeacherStudentState,
} from "../types/hsk";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";

const STORAGE_TEACHER_STATES_KEY = "hanngu_hsk30_teacher_states_v1";
const STORAGE_TEACHER_PRIVATE_MEMORY_KEY = "hanngu_hsk30_teacher_private_mem_v1";
const STORAGE_TEACHER_SESSIONS_KEY = "hanngu_hsk30_teacher_sessions_v1";
const MAX_PRIVATE_MEMORY_ENTRIES = 30;
const MAX_SESSION_ARCHIVES = 60;

export function isVietnameseRequiredForHsk(
  estimatedHsk?: string | null,
  fallbackLevel?: number
): boolean {
  const s = String(estimatedHsk || "").trim();
  if (/\bHSK\s*[4-9]\b/i.test(s)) return false;
  if (/\bHSK\s*[1-3]\b/i.test(s)) return true;
  if (/mất\s*gốc|chưa\s*(rõ|chẩn\s*đoán)|cơ\s*bản/i.test(s)) return true;
  if (!s) return typeof fallbackLevel === "number" ? fallbackLevel <= 3 : true;
  return true;
}

export const DEFAULT_LEARNER_PROFILE: TeacherLearnerProfile = {
  estimated_hsk: "",
  mastered_vocab: [],
  weak_vocab: [],
  recurring_errors: [],
  teaching_adjustment: "",
  interests: "",
  available_minutes: 20,
};

const VALID_RUN_MODES = new Set<TeacherRunMode>([
  "ONBOARDING",
  "LESSON",
  "PRONUNCIATION",
  "QA",
  "END_SESSION",
]);

function sanitizeLearnerProfile(raw: unknown): TeacherLearnerProfile {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_LEARNER_PROFILE };
  const o = raw as Record<string, unknown>;
  const mins = Number(o.available_minutes);
  return {
    estimated_hsk: capStr(o.estimated_hsk, 40),
    mastered_vocab: capStringList(o.mastered_vocab, 40, 80),
    weak_vocab: capStringList(o.weak_vocab, 40, 80),
    recurring_errors: capStringList(o.recurring_errors, 20, 220),
    teaching_adjustment: capStr(o.teaching_adjustment, 420),
    interests: capStr(o.interests, 240),
    available_minutes:
      Number.isFinite(mins) && mins >= 5 && mins <= 240 ? Math.round(mins) : 20,
  };
}

const VALID_FOCUS_SKILLS = new Set<TeacherCurriculumLesson["focusSkill"]>([
  "Ngữ âm",
  "Từ vựng",
  "Chữ Hán",
  "Ngữ pháp",
  "Giao tiếp",
  "Đọc hiểu",
  "Nghe hiểu",
  "Viết luận",
]);

function capStr(val: unknown, maxLen: number, fallback = ""): string {
  const s = typeof val === "string" ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function capInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function capStringList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === "string") {
      const trimmed = item.trim().slice(0, maxItemLen);
      if (trimmed) out.push(trimmed);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

function sanitizeStats(
  raw: unknown,
  fallback: TeacherPersonalityStats
): TeacherPersonalityStats {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    strictness: clampStat(
      Number.isFinite(Number(obj.strictness)) ? Number(obj.strictness) : fallback.strictness
    ),
    warmth: clampStat(
      Number.isFinite(Number(obj.warmth)) ? Number(obj.warmth) : fallback.warmth
    ),
    humor: clampStat(
      Number.isFinite(Number(obj.humor)) ? Number(obj.humor) : fallback.humor
    ),
    creativity: clampStat(
      Number.isFinite(Number(obj.creativity)) ? Number(obj.creativity) : fallback.creativity
    ),
    depth: clampStat(
      Number.isFinite(Number(obj.depth)) ? Number(obj.depth) : fallback.depth
    ),
    pacing: clampStat(
      Number.isFinite(Number(obj.pacing)) ? Number(obj.pacing) : fallback.pacing
    ),
  };
}

function sanitizeLessons(
  raw: unknown,
  fallback: TeacherCurriculumLesson[]
): TeacherCurriculumLesson[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return fallback.slice(0, 6).map((l) => ({ ...l }));
  }
  const out: TeacherCurriculumLesson[] = [];
  for (let i = 0; i < Math.min(6, raw.length); i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const rawSkill = capStr(o.focusSkill, 40) as TeacherCurriculumLesson["focusSkill"];
    const focusSkill = VALID_FOCUS_SKILLS.has(rawSkill)
      ? rawSkill
      : fallback[i]?.focusSkill || "Giao tiếp";
    const title = capStr(o.title, 120) || fallback[i]?.title || `Bài học ${i + 1}`;
    out.push({
      id: capStr(o.id, 64, `lesson-${i + 1}`) || `lesson-${i + 1}`,
      order: capInt(o.order, 1, 20, i + 1),
      title,
      objectiveVi: capStr(o.objectiveVi, 300),
      focusSkill,
      sampleHanzi: capStr(o.sampleHanzi, 260),
      samplePinyin: capStr(o.samplePinyin, 320),
      sampleMeaningVi: capStr(o.sampleMeaningVi, 320),
      exercisePromptVi: capStr(o.exercisePromptVi, 360),
      teacherTipVi: capStr(o.teacherTipVi, 360),
    });
  }
  return out.length > 0 ? out : fallback.slice(0, 6).map((l) => ({ ...l }));
}

function sanitizeCurriculum(
  raw: unknown,
  fallback: TeacherCurriculumSnapshot
): TeacherCurriculumSnapshot {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const nextFocusTitle =
    capStr(o.nextFocusTitle, 160, fallback.nextFocusTitle) || fallback.nextFocusTitle;
  return {
    version: capInt(o.version, 1, 10000, fallback.version),
    updatedAt: capStr(o.updatedAt, 64, fallback.updatedAt) || new Date().toISOString(),
    nextFocusTitle,
    nextFocusSummaryVi: capStr(o.nextFocusSummaryVi, 800, fallback.nextFocusSummaryVi),
    teacherSelfStudyNotesVi: capStr(
      o.teacherSelfStudyNotesVi,
      1600,
      fallback.teacherSelfStudyNotesVi
    ),
    studentStrengthsVi: (() => {
      const list = capStringList(o.studentStrengthsVi, 10, 220);
      return list.length > 0 ? list : fallback.studentStrengthsVi.slice(0, 10);
    })(),
    studentWeaknessesVi: (() => {
      const list = capStringList(o.studentWeaknessesVi, 10, 220);
      return list.length > 0 ? list : fallback.studentWeaknessesVi.slice(0, 10);
    })(),
    teachingStrategyAdjustmentVi: capStr(
      o.teachingStrategyAdjustmentVi,
      800,
      fallback.teachingStrategyAdjustmentVi
    ),
    lessons: sanitizeLessons(o.lessons, fallback.lessons),
  };
}

function sanitizeMessages(raw: unknown): TeacherChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const sliced = raw.slice(-50);
  const out: TeacherChatMessage[] = [];
  for (let i = 0; i < sliced.length; i++) {
    const m = sliced[i];
    if (!m || typeof m !== "object") continue;
    const o = m as Record<string, unknown>;
    const role = o.role === "student" ? "student" : "teacher";
    const hanzi = capStr(o.hanzi, 1200);
    if (!hanzi) continue;
    const msg: TeacherChatMessage = {
      id: capStr(o.id, 80, `msg-${Date.now()}-${i}`) || `msg-${i}`,
      role,
      hanzi,
      createdAt: capStr(o.createdAt, 64, new Date().toISOString()),
    };
    const pinyin = capStr(o.pinyin, 1400);
    if (pinyin) msg.pinyin = pinyin;
    const meaningVi = capStr(o.meaningVi, 1200);
    if (meaningVi) msg.meaningVi = meaningVi;
    const spokenReply = capStr(o.spokenReply, 1000);
    if (spokenReply) msg.spokenReply = spokenReply;
    const coachingNoteVi = capStr(o.coachingNoteVi, 600);
    if (coachingNoteVi) msg.coachingNoteVi = coachingNoteVi;
    const lessonTitle = capStr(o.lessonTitle, 140);
    if (lessonTitle) msg.lessonTitle = lessonTitle;
    const rawStage = capStr(o.stage, 24);
    if (
      rawStage === "diagnosis" ||
      rawStage === "warmup" ||
      rawStage === "new_knowledge" ||
      rawStage === "guided_practice" ||
      rawStage === "roleplay" ||
      rawStage === "summary" ||
      rawStage === "greeting" ||
      rawStage === "vocab" ||
      rawStage === "writing" ||
      rawStage === "reading" ||
      rawStage === "matching" ||
      rawStage === "dialogue"
    ) {
      msg.stage = rawStage;
    }
    const curriculumPlanNoteVi = capStr(o.curriculumPlanNoteVi, 300);
    if (curriculumPlanNoteVi) msg.curriculumPlanNoteVi = curriculumPlanNoteVi;
    const estimatedHskLevel = capStr(o.estimatedHskLevel, 40);
    if (estimatedHskLevel) msg.estimatedHskLevel = estimatedHskLevel;
    if (o.exampleSentence && typeof o.exampleSentence === "object") {
      const ex = o.exampleSentence as Record<string, unknown>;
      const exHanzi = capStr(ex.hanzi, 360);
      if (exHanzi) {
        const cleanedEx: TeacherExampleSentence = {
          hanzi: exHanzi,
          pinyin: capStr(ex.pinyin, 420),
          meaningVi: capStr(ex.meaningVi, 420),
        };
        const usageNoteVi = capStr(ex.usageNoteVi, 360);
        if (usageNoteVi) cleanedEx.usageNoteVi = usageNoteVi;
        msg.exampleSentence = cleanedEx;
      }
    }
    if (typeof o.runMode === "string" && VALID_RUN_MODES.has(o.runMode as TeacherRunMode)) {
      msg.runMode = o.runMode as TeacherRunMode;
    }
    if (o.reportCard && typeof o.reportCard === "object") {
      const rc = o.reportCard as Record<string, unknown>;
      const learnedSummaryVi = capStr(rc.learnedSummaryVi, 600);
      if (learnedSummaryVi) {
        msg.reportCard = {
          learnedSummaryVi,
          mistakesToWatchVi: capStringList(rc.mistakesToWatchVi, 6, 200),
          estimatedHskLevel: capStr(rc.estimatedHskLevel, 40, "Đang đánh giá"),
          homeworkVi: capStr(rc.homeworkVi, 400),
        };
      }
    }
    if (Array.isArray(o.quickReplies) && o.quickReplies.length > 0) {
      const qr: QuickReplyOption[] = [];
      for (const q of o.quickReplies.slice(0, 4)) {
        if (!q || typeof q !== "object") continue;
        const qo = q as Record<string, unknown>;
        const qh = capStr(qo.hanzi, 240);
        if (!qh) continue;
        qr.push({
          hanzi: qh,
          pinyin: capStr(qo.pinyin, 320),
          meaning: capStr(qo.meaning, 260),
        });
      }
      if (qr.length > 0) msg.quickReplies = qr;
    }
    out.push(msg);
  }
  return out;
}

function sanitizeEvolutionHistory(raw: unknown): TeacherEvolutionEvent[] {
  if (!Array.isArray(raw)) return [];
  const sliced = raw.slice(0, 25);
  const out: TeacherEvolutionEvent[] = [];
  for (let i = 0; i < sliced.length; i++) {
    const ev = sliced[i];
    if (!ev || typeof ev !== "object") continue;
    const o = ev as Record<string, unknown>;
    const deltasRaw =
      o.traitDeltas && typeof o.traitDeltas === "object"
        ? (o.traitDeltas as Record<string, unknown>)
        : {};
    const traitDeltas: Partial<TeacherPersonalityStats> = {};
    const keys: Array<keyof TeacherPersonalityStats> = [
      "strictness",
      "warmth",
      "humor",
      "creativity",
      "depth",
      "pacing",
    ];
    for (const k of keys) {
      const n = Number(deltasRaw[k]);
      if (Number.isFinite(n) && Math.round(n) !== 0) {
        traitDeltas[k] = Math.max(-8, Math.min(8, Math.round(n)));
      }
    }
    out.push({
      id: capStr(o.id, 80, `evo-${Date.now()}-${i}`) || `evo-${i}`,
      version: capInt(o.version, 1, 10000, 1),
      createdAt: capStr(o.createdAt, 64, new Date().toISOString()),
      sessionSummaryVi: capStr(o.sessionSummaryVi, 600),
      teacherReflectionVi: capStr(o.teacherReflectionVi, 800),
      curriculumChangeVi: capStr(o.curriculumChangeVi, 600),
      traitDeltas,
    });
  }
  return out;
}

export function sanitizeTeacherState(
  teacherId: string,
  raw: unknown
): TeacherStudentState | null {
  const teacher = TEACHER_BY_ID[teacherId];
  if (!teacher) return null;
  const base = createInitialTeacherState(teacher);
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  const messages = sanitizeMessages(o.messages);
  const curriculum = sanitizeCurriculum(o.curriculum, base.curriculum);
  return {
    teacherId: teacher.id,
    sessionsCount: capInt(o.sessionsCount, 0, 100000, 0),
    curriculumVersion: capInt(o.curriculumVersion, 1, 10000, curriculum.version),
    selfStudyCount: capInt(o.selfStudyCount, 0, 100000, 0),
    lastSessionAt: capStr(o.lastSessionAt, 64, ""),
    adaptedStats: sanitizeStats(o.adaptedStats, teacher.stats),
    curriculum,
    learnerProfile: sanitizeLearnerProfile(o.learnerProfile),
    messages: messages.length > 0 ? messages : base.messages,
    evolutionHistory: sanitizeEvolutionHistory(o.evolutionHistory),
  };
}

export function loadLocalTeacherStates(
  uid?: string | null
): Record<string, TeacherStudentState> {
  try {
    const raw = getUserStorageItem(STORAGE_TEACHER_STATES_KEY, uid);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, TeacherStudentState> = {};
    for (const [id, val] of Object.entries(parsed)) {
      const clean = sanitizeTeacherState(id, val);
      if (clean) out[id] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLocalTeacherStates(
  states: Record<string, TeacherStudentState>,
  uid?: string | null
): void {
  try {
    setUserStorageItem(STORAGE_TEACHER_STATES_KEY, JSON.stringify(states), uid);
  } catch {
    // Ignore localStorage quota issues
  }
}

export function getLocalCalendarDateKey(dateInput?: string | Date | number): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function hasPriorDayLessonMessages(
  messages: TeacherChatMessage[],
  todayKey = getLocalCalendarDateKey()
): boolean {
  if (!Array.isArray(messages) || messages.length === 0) return false;
  const hasStudentOrLessonMsg = messages.some(
    (m) => m.role === "student" || (m.stage && m.stage !== "greeting")
  );
  if (!hasStudentOrLessonMsg) return false;
  return messages.some((m) => {
    const key = getLocalCalendarDateKey(m.createdAt);
    return key < todayKey;
  });
}

function loadAllPrivateTeacherMemories(
  uid?: string | null
): Record<string, TeacherPrivateLessonMemory[]> {
  try {
    const raw = getUserStorageItem(STORAGE_TEACHER_PRIVATE_MEMORY_KEY, uid);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, TeacherPrivateLessonMemory[]> = {};
    for (const [tId, arr] of Object.entries(parsed)) {
      if (!Array.isArray(arr)) continue;
      out[tId] = arr
        .filter((item): item is TeacherPrivateLessonMemory => Boolean(item && typeof item === "object"))
        .slice(0, MAX_PRIVATE_MEMORY_ENTRIES);
    }
    return out;
  } catch {
    return {};
  }
}

export function loadPrivateTeacherMemory(
  uid: string | null | undefined,
  teacherId: string
): TeacherPrivateLessonMemory[] {
  return loadAllPrivateTeacherMemories(uid)[teacherId] || [];
}

function savePrivateTeacherMemoryEntries(
  uid: string | null | undefined,
  teacherId: string,
  entries: TeacherPrivateLessonMemory[]
): void {
  try {
    const all = loadAllPrivateTeacherMemories(uid);
    all[teacherId] = entries.slice(0, MAX_PRIVATE_MEMORY_ENTRIES);
    setUserStorageItem(STORAGE_TEACHER_PRIVATE_MEMORY_KEY, JSON.stringify(all), uid);
  } catch {
    // Ignore storage quota errors
  }
}

export function buildPrivateTeacherMemoryBrief(
  uid: string | null | undefined,
  teacherId: string,
  fallbackNotesVi?: string
): string {
  const entries = loadPrivateTeacherMemory(uid, teacherId).slice(0, 7);
  const lines: string[] = [];
  for (const e of entries) {
    const topics = e.coveredItems.length > 0 ? e.coveredItems.join(", ") : "giao tiếp mở đầu";
    lines.push(
      `- [${e.dateKey}] Đã dạy đến bước "${e.lastStage}" (${e.turnsCount} lượt). Nội dung chính: ${topics}. ${e.summaryNote} Hướng tiếp theo: ${e.nextStepHint}`
    );
  }
  const cleanFallback = String(fallbackNotesVi || "").trim().slice(0, 600);
  if (lines.length === 0 && cleanFallback) {
    return cleanFallback;
  }
  if (cleanFallback && !lines.join("\n").includes(cleanFallback.slice(0, 40))) {
    lines.push(`- [Ghi nhớ tổng hợp]: ${cleanFallback}`);
  }
  return lines.join("\n").slice(0, 1500);
}

const NEXT_STAGE_MAP: Record<TeacherLessonStage, string> = {
  diagnosis: "bắt đầu Phần 1 Khởi động (10%) hoặc lên lộ trình buổi 1",
  warmup: "chuyển sang Phần 2 Nạp kiến thức mới (30%)",
  new_knowledge: "chuyển sang Phần 3 Thực hành có hướng dẫn (30%)",
  guided_practice: "chuyển sang Phần 4 Đóng vai thực chiến (30%)",
  roleplay: "kiểm tra bài cũ rồi mở chủ đề tiếp theo",
  summary: "ôn ngắn điểm yếu trong Sổ liên lạc buổi trước rồi dạy bài mới",
  greeting: "chẩn đoán nhanh rồi vào Khởi động (10%)",
  vocab: "chuyển sang Thực hành có hướng dẫn (30%)",
  reading: "chuyển sang Thực hành có hướng dẫn (30%)",
  writing: "chuyển sang Thực hành có hướng dẫn (30%)",
  matching: "chuyển sang Đóng vai thực chiến (30%)",
  dialogue: "mở chủ đề mới tiếp theo theo lộ trình",
};

/**
 * Quietly archives a completed session or prior-day chat into the teacher's hidden private memory
 * and resets the visible chat screen to a fresh slate for the next day.
 */
export function archiveMessagesAndRolloverState(
  uid: string | null | undefined,
  teacher: TeacherProfile,
  state: TeacherStudentState,
  customSummaryNote?: string
): TeacherStudentState {
  const nowIso = new Date().toISOString();
  const lessonMsgs = state.messages.filter(
    (m) => m.role === "student" || (m.stage && m.stage !== "greeting")
  );

  if (lessonMsgs.length > 0) {
    const lastDatedMsg = lessonMsgs[lessonMsgs.length - 1];
    const dateKey = getLocalCalendarDateKey(lastDatedMsg?.createdAt || nowIso);
    const lastTeacherWithStage = [...lessonMsgs]
      .reverse()
      .find((m) => m.role === "teacher" && m.stage);
    const lastStage: TeacherLessonStage = lastTeacherWithStage?.stage || "vocab";

    const coveredSet = new Set<string>();
    for (const m of lessonMsgs) {
      if (m.lessonTitle) coveredSet.add(m.lessonTitle.trim().slice(0, 40));
      if (m.role === "teacher" && m.hanzi) {
        const snippet = m.hanzi.replace(/\s+/g, " ").trim().slice(0, 28);
        if (snippet) coveredSet.add(snippet);
      }
      if (coveredSet.size >= 8) break;
    }

    const coveredItems = Array.from(coveredSet).slice(0, 8);
    const nextStepHint = NEXT_STAGE_MAP[lastStage] || NEXT_STAGE_MAP.vocab;
    const summaryNote = (
      customSummaryNote ||
      `Đã hoàn thành buổi học ngày ${dateKey} với ${lessonMsgs.filter((m) => m.role === "student").length} lượt tương tác.`
    )
      .trim()
      .slice(0, 260);

    const newEntry: TeacherPrivateLessonMemory = {
      dateKey,
      savedAt: nowIso,
      lastStage,
      coveredItems,
      summaryNote,
      nextStepHint,
      turnsCount: lessonMsgs.filter((m) => m.role === "student").length,
    };

    const existingEntries = loadPrivateTeacherMemory(uid, teacher.id);
    const deduped = [
      newEntry,
      ...existingEntries.filter((e) => e.dateKey !== dateKey || e.summaryNote !== summaryNote),
    ].slice(0, MAX_PRIVATE_MEMORY_ENTRIES);
    savePrivateTeacherMemoryEntries(uid, teacher.id, deduped);

    const compressedNotes = deduped
      .slice(0, 4)
      .map(
        (e) =>
          `[${e.dateKey}] Bước:${e.lastStage} | Đã dạy:${e.coveredItems.slice(0, 4).join(", ")} | Tiếp:${e.nextStepHint}`
      )
      .join(" || ")
      .slice(0, 1550);

    const freshBase = createInitialTeacherState(teacher);
    const freshMessages = freshBase.messages.map((m) => ({
      ...m,
      id: `${m.id}-${Date.now()}`,
      createdAt: nowIso,
    }));

    return {
      ...state,
      lastSessionAt: nowIso,
      curriculum: {
        ...state.curriculum,
        teacherSelfStudyNotesVi: compressedNotes || state.curriculum.teacherSelfStudyNotesVi,
      },
      messages: freshMessages,
    };
  }

  return state;
}

function isTimestampLike(val: unknown): boolean {
  return Boolean(val && typeof val === "object" && ("toDate" in val || "seconds" in val));
}

export async function loadFirestoreTeacherStates(
  uid: string
): Promise<Record<string, TeacherStudentState>> {
  const path = `users/${uid}/teacherStates`;
  try {
    const q = query(
      collection(db, "users", uid, "teacherStates"),
      where("uid", "==", uid)
    );
    const snap = await getDocs(q);
    const out: Record<string, TeacherStudentState> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const tId = typeof data.teacherId === "string" ? data.teacherId : docSnap.id;
      const clean = sanitizeTeacherState(tId, data);
      if (clean) out[clean.teacherId] = clean;
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreTeacherState(
  uid: string,
  state: TeacherStudentState
): Promise<void> {
  const clean = sanitizeTeacherState(state.teacherId, state);
  if (!clean) return;
  const path = `users/${uid}/teacherStates/${clean.teacherId}`;
  const ref = doc(db, "users", uid, "teacherStates", clean.teacherId);
  const fields = {
    sessionsCount: clean.sessionsCount,
    curriculumVersion: clean.curriculumVersion,
    selfStudyCount: clean.selfStudyCount,
    lastSessionAt: clean.lastSessionAt,
    adaptedStats: clean.adaptedStats,
    curriculum: clean.curriculum,
    learnerProfile: clean.learnerProfile ?? DEFAULT_LEARNER_PROFILE,
    messages: clean.messages,
    evolutionHistory: clean.evolutionHistory,
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const validCore =
        existingData.uid === uid &&
        existingData.teacherId === clean.teacherId &&
        isTimestampLike(existingData.createdAt);
      if (validCore) {
        await updateDoc(ref, {
          ...fields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(ref);
        await setDoc(ref, {
          uid,
          teacherId: clean.teacherId,
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        uid,
        teacherId: clean.teacherId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface TeacherChatResponse {
  studentTranscript?: string;
  noSpeech?: boolean;
  hanzi: string;
  pinyin: string;
  meaningVi: string;
  spokenReply?: string;
  coachingNoteVi: string;
  stage?: TeacherLessonStage;
  runMode?: TeacherRunMode;
  curriculumPlanNoteVi?: string;
  estimatedHskLevel?: string;
  exampleSentence?: TeacherExampleSentence;
  reportCard?: TeacherReportCard;
  endSessionMemory?: TeacherEndSessionMemory;
  quickReplies: QuickReplyOption[];
}

export async function sendTeacherChatApi(payload: {
  teacherId: string;
  persona?: TeacherPersonaId;
  studentName: string;
  message?: string;
  audioBase64?: string;
  mimeType?: string;
  sidecarTranscript?: string;
  requestSummary?: boolean;
  runMode?: TeacherRunMode;
  learnerProfile?: TeacherLearnerProfile;
  pronunciationPair?: { targetText: string; spokenText?: string };
  estimatedHskLevel?: string;
  history: Array<{ role: "teacher" | "student"; hanzi: string; meaningVi?: string }>;
  curriculum: TeacherCurriculumSnapshot;
  privateMemoryBrief?: string;
  adaptedStats: TeacherPersonalityStats;
  activeLessonTitle?: string;
  lessonStage?: TeacherLessonStage;
  turnsInStage?: number;
  studentProgressSummary: string;
  authToken?: string | null;
}): Promise<{ ok: true; data: TeacherChatResponse } | { ok: false; error: string }> {
  const { authToken, ...bodyPayload } = payload;
  const serializedBody = JSON.stringify(bodyPayload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 28000);
    try {
      const res = await fetch("/api/teachers/chat", {
        method: "POST",
        headers,
        body: serializedBody,
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => ({}))) as Partial<TeacherChatResponse> & {
        error?: string;
      };
      if (!res.ok) {
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 200));
          continue;
        }
        return {
          ok: false,
          error: body.error || `Không thể kết nối giáo viên AI (HTTP ${res.status}).`,
        };
      }
    if (body.noSpeech) {
      return {
        ok: true,
        data: {
          noSpeech: true,
          studentTranscript: "",
          hanzi: "",
          pinyin: "",
          meaningVi: "",
          coachingNoteVi: "",
          quickReplies: [],
        },
      };
    }
    if (!body.hanzi && !body.meaningVi && !body.reportCard && !body.endSessionMemory) {
      return {
        ok: false,
        error: "Giáo viên AI chưa trả về nội dung phản hồi. Vui lòng thử lại.",
      };
    }
    const rawEx = body.exampleSentence;
    const exampleSentence: TeacherExampleSentence | undefined =
      rawEx && typeof rawEx === "object" && String(rawEx.hanzi || "").trim()
        ? {
            hanzi: String(rawEx.hanzi).trim(),
            pinyin: String(rawEx.pinyin || "").trim(),
            meaningVi: String(rawEx.meaningVi || "").trim(),
            ...(rawEx.usageNoteVi ? { usageNoteVi: String(rawEx.usageNoteVi).trim() } : {}),
          }
        : undefined;
    const rawEndMem = body.endSessionMemory;
    const endSessionMemory: TeacherEndSessionMemory | undefined =
      rawEndMem && typeof rawEndMem === "object" && String(rawEndMem.student_summary || "").trim()
        ? {
            estimated_hsk: capStr(rawEndMem.estimated_hsk, 40, "Đang đánh giá"),
            mastered_vocab: capStringList(rawEndMem.mastered_vocab, 40, 80),
            weak_vocab: capStringList(rawEndMem.weak_vocab, 40, 80),
            recurring_errors: capStringList(rawEndMem.recurring_errors, 20, 220),
            teaching_adjustment: capStr(rawEndMem.teaching_adjustment, 420),
            student_summary: capStr(rawEndMem.student_summary, 1200),
          }
        : undefined;
    const rawRc = body.reportCard;
    const reportCard: TeacherReportCard | undefined =
      rawRc && typeof rawRc === "object" && String(rawRc.learnedSummaryVi || "").trim()
        ? {
            learnedSummaryVi: String(rawRc.learnedSummaryVi).trim(),
            mistakesToWatchVi: Array.isArray(rawRc.mistakesToWatchVi)
              ? rawRc.mistakesToWatchVi.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 6)
              : [],
            estimatedHskLevel: String(rawRc.estimatedHskLevel || "").trim() || "Đang đánh giá",
            homeworkVi: String(rawRc.homeworkVi || "").trim(),
          }
        : endSessionMemory
          ? {
              learnedSummaryVi: endSessionMemory.student_summary,
              mistakesToWatchVi: endSessionMemory.recurring_errors.slice(0, 4),
              estimatedHskLevel: endSessionMemory.estimated_hsk,
              homeworkVi: endSessionMemory.weak_vocab.length
                ? `Ôn lại các từ còn yếu: ${endSessionMemory.weak_vocab.slice(0, 5).join(", ")}.`
                : "Luyện đọc lại các câu đã học hôm nay 3 lần nhé!",
            }
          : undefined;
    const stage: TeacherLessonStage | undefined =
      body.stage === "diagnosis" ||
      body.stage === "warmup" ||
      body.stage === "new_knowledge" ||
      body.stage === "guided_practice" ||
      body.stage === "roleplay" ||
      body.stage === "summary" ||
      body.stage === "greeting" ||
      body.stage === "vocab" ||
      body.stage === "reading" ||
      body.stage === "writing" ||
      body.stage === "matching" ||
      body.stage === "dialogue"
        ? body.stage
        : undefined;
    const runMode: TeacherRunMode | undefined =
      typeof body.runMode === "string" && VALID_RUN_MODES.has(body.runMode as TeacherRunMode)
        ? (body.runMode as TeacherRunMode)
        : undefined;
    const curriculumPlanNoteVi =
      typeof body.curriculumPlanNoteVi === "string"
        ? body.curriculumPlanNoteVi.trim()
        : undefined;
    const estimatedHskLevel =
      typeof body.estimatedHskLevel === "string" && body.estimatedHskLevel.trim()
        ? body.estimatedHskLevel.trim()
        : endSessionMemory?.estimated_hsk || undefined;
    return {
      ok: true,
      data: {
        ...(typeof body.studentTranscript === "string"
          ? { studentTranscript: body.studentTranscript.trim() }
          : {}),
        hanzi: String(body.hanzi || ""),
        pinyin: String(body.pinyin || ""),
        meaningVi: String(body.meaningVi || ""),
        ...(typeof body.spokenReply === "string" && body.spokenReply.trim()
          ? { spokenReply: body.spokenReply.trim() }
          : {}),
        coachingNoteVi: String(body.coachingNoteVi || ""),
        ...(stage ? { stage } : {}),
        ...(runMode ? { runMode } : {}),
        ...(curriculumPlanNoteVi ? { curriculumPlanNoteVi } : {}),
        ...(estimatedHskLevel ? { estimatedHskLevel } : {}),
        ...(exampleSentence ? { exampleSentence } : {}),
        ...(reportCard ? { reportCard } : {}),
        ...(endSessionMemory ? { endSessionMemory } : {}),
        quickReplies: Array.isArray(body.quickReplies) ? body.quickReplies : [],
      },
    };
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      return {
        ok: false,
        error: "Mất kết nối tới máy chủ. Vui lòng kiểm tra mạng rồi gửi lại.",
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return {
    ok: false,
    error: "Không thể kết nối giáo viên AI lúc này. Vui lòng thử gửi lại.",
  };
}

export interface TeacherEvolveResponse {
  version: number;
  updatedAt: string;
  curriculum: TeacherCurriculumSnapshot;
  evolutionEvent: TeacherEvolutionEvent;
}

export async function evolveTeacherCurriculumApi(payload: {
  teacherId: string;
  mode: "end_session" | "self_study";
  studentName: string;
  curriculumVersion: number;
  sessionsCount: number;
  adaptedStats: TeacherPersonalityStats;
  previousCurriculum: TeacherCurriculumSnapshot;
  privateMemoryBrief?: string;
  studentProgressSummary: string;
  weakWords: string[];
  messages: Array<{ role: "teacher" | "student"; hanzi: string; meaningVi?: string }>;
}): Promise<{ ok: true; data: TeacherEvolveResponse } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/teachers/evolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as Partial<TeacherEvolveResponse> & {
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: body.error || `Không thể cập nhật giáo trình (HTTP ${res.status}).`,
      };
    }
    if (!body.curriculum || !body.evolutionEvent) {
      return {
        ok: false,
        error: "Phản hồi tiến hóa giáo trình chưa đầy đủ. Vui lòng thử lại.",
      };
    }
    return {
      ok: true,
      data: {
        version: Number(body.version) || payload.curriculumVersion + 1,
        updatedAt: String(body.updatedAt || new Date().toISOString()),
        curriculum: body.curriculum,
        evolutionEvent: body.evolutionEvent,
      },
    };
  } catch {
    return {
      ok: false,
      error: "Mất kết nối tới máy chủ khi giáo viên tự học. Vui lòng thử lại.",
    };
  }
}

export function sanitizeSessionArchive(
  raw: unknown,
  fallbackUid = ""
): TeacherSessionArchive | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = capStr(o.id, 80).replace(/[^a-zA-Z0-9_-]/g, "");
  const teacherId = capStr(o.teacherId, 64).replace(/[^a-zA-Z0-9_-]/g, "");
  const uid = (capStr(o.uid, 128) || fallbackUid).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!id || !teacherId || !uid) return null;
  const nowIso = new Date().toISOString();
  const savedAt = capStr(o.savedAt, 64, nowIso) || nowIso;
  const dateKey = capStr(o.dateKey, 16, getLocalCalendarDateKey(savedAt)) || getLocalCalendarDateKey(savedAt);
  const messages = sanitizeMessages(o.messages);
  return {
    id,
    uid,
    teacherId,
    teacherNameVi: capStr(o.teacherNameVi, 80, "Giáo viên"),
    title: capStr(o.title, 160, `Buổi học ${dateKey}`) || `Buổi học ${dateKey}`,
    dateKey,
    savedAt,
    estimatedHsk: capStr(o.estimatedHsk, 40, "Đang đánh giá") || "Đang đánh giá",
    turnsCount: capInt(o.turnsCount, 0, 10000, messages.filter((m) => m.role === "student").length),
    summaryVi: capStr(o.summaryVi, 1200, ""),
    homeworkVi: capStr(o.homeworkVi, 500, ""),
    mistakesToWatchVi: capStringList(o.mistakesToWatchVi, 10, 220),
    masteredVocab: capStringList(o.masteredVocab, 40, 80),
    weakVocab: capStringList(o.weakVocab, 40, 80),
    messages,
  };
}

export function buildSessionArchiveRecord(params: {
  uid: string;
  teacher: TeacherProfile;
  messages: TeacherChatMessage[];
  estimatedHsk?: string;
  summaryVi?: string;
  homeworkVi?: string;
  mistakesToWatchVi?: string[];
  masteredVocab?: string[];
  weakVocab?: string[];
  sessionNumber?: number;
}): TeacherSessionArchive {
  const now = new Date();
  const savedAt = now.toISOString();
  const dateKey = getLocalCalendarDateKey(now);
  const cleanMessages = sanitizeMessages(params.messages);
  const turnsCount = cleanMessages.filter((m) => m.role === "student").length;
  const labelNum = params.sessionNumber && params.sessionNumber > 0 ? ` #${params.sessionNumber}` : "";
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const title = `Buổi học${labelNum} · ${dateKey} ${timeStr}`;
  const safeTeacherId = params.teacher.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  const id = `ses-${safeTeacherId}-${now.getTime()}`;

  return {
    id,
    uid: params.uid,
    teacherId: params.teacher.id,
    teacherNameVi: capStr(params.teacher.nameVi, 80, "Giáo viên"),
    title: capStr(title, 160, title),
    dateKey,
    savedAt,
    estimatedHsk: capStr(params.estimatedHsk, 40, "Đang đánh giá") || "Đang đánh giá",
    turnsCount,
    summaryVi: capStr(
      params.summaryVi ||
        `Đã lưu ${cleanMessages.length} tin nhắn (${turnsCount} lượt trao đổi) cùng ${params.teacher.nameVi}.`,
      1200
    ),
    homeworkVi: capStr(params.homeworkVi, 500, ""),
    mistakesToWatchVi: capStringList(params.mistakesToWatchVi, 10, 220),
    masteredVocab: capStringList(params.masteredVocab, 40, 80),
    weakVocab: capStringList(params.weakVocab, 40, 80),
    messages: cleanMessages,
  };
}

export function loadLocalTeacherSessions(uid?: string | null): TeacherSessionArchive[] {
  try {
    const raw = getUserStorageItem(STORAGE_TEACHER_SESSIONS_KEY, uid);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: TeacherSessionArchive[] = [];
    for (const item of parsed) {
      const clean = sanitizeSessionArchive(item, uid || "local");
      if (clean) out.push(clean);
      if (out.length >= MAX_SESSION_ARCHIVES) break;
    }
    return out.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  } catch {
    return [];
  }
}

export function saveLocalTeacherSessions(
  sessions: TeacherSessionArchive[],
  uid?: string | null
): void {
  try {
    const sorted = [...sessions]
      .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
      .slice(0, MAX_SESSION_ARCHIVES);
    setUserStorageItem(STORAGE_TEACHER_SESSIONS_KEY, JSON.stringify(sorted), uid);
  } catch {
    // Ignore localStorage quota issues
  }
}

export async function loadFirestoreTeacherSessions(
  uid: string
): Promise<TeacherSessionArchive[]> {
  const path = `users/${uid}/teacherSessions`;
  try {
    const q = query(
      collection(db, "users", uid, "teacherSessions"),
      where("uid", "==", uid),
      limit(MAX_SESSION_ARCHIVES)
    );
    const snap = await getDocs(q);
    const out: TeacherSessionArchive[] = [];
    snap.forEach((docSnap) => {
      const clean = sanitizeSessionArchive({ ...docSnap.data(), id: docSnap.id }, uid);
      if (clean) out.push(clean);
    });
    return out.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreTeacherSession(
  uid: string,
  session: TeacherSessionArchive
): Promise<void> {
  const clean = sanitizeSessionArchive(session, uid);
  if (!clean) return;
  const path = `users/${uid}/teacherSessions/${clean.id}`;
  const ref = doc(db, "users", uid, "teacherSessions", clean.id);
  try {
    await setDoc(ref, {
      uid,
      id: clean.id,
      teacherId: clean.teacherId,
      teacherNameVi: clean.teacherNameVi,
      title: clean.title,
      dateKey: clean.dateKey,
      savedAt: clean.savedAt,
      estimatedHsk: clean.estimatedHsk,
      turnsCount: clean.turnsCount,
      summaryVi: clean.summaryVi,
      homeworkVi: clean.homeworkVi,
      mistakesToWatchVi: clean.mistakesToWatchVi,
      masteredVocab: clean.masteredVocab,
      weakVocab: clean.weakVocab,
      messages: clean.messages,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreTeacherSession(
  uid: string,
  sessionId: string
): Promise<void> {
  const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) return;
  const path = `users/${uid}/teacherSessions/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "teacherSessions", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

