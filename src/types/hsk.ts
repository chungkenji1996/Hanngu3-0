export type HSKLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type HSKStage = "Sơ cấp" | "Trung cấp" | "Cao cấp";

export interface HSKLevelMeta {
  level: HSKLevel;
  stage: HSKStage;
  title: string;
  wordTarget: number;
  charTarget: number;
  description: string;
}

export interface VocabWord {
  id: string;
  level: HSKLevel;
  hanzi: string;
  pinyin: string;
  meaning: string;
  partOfSpeech: string;
  radicalNote: string;
  strokesCount: number;
  writingTip: string;
  exampleHanzi: string;
  examplePinyin: string;
  exampleMeaning: string;
  isAiGenerated?: boolean;
}

export type DrillMode =
  | "meaning_to_hanzi"
  | "meaning_to_pinyin"
  | "pinyin_to_hanzi"
  | "hanzi_to_meaning"
  | "mixed";

export interface DialogueTurn {
  id: string;
  speaker: "A" | "B";
  speakerName: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  isBlank?: boolean;
  blankPrompt?: string;
}

export interface DialogueScenario {
  id: string;
  level: HSKLevel;
  title: string;
  context: string;
  turns: DialogueTurn[];
}

export interface DialogueEvaluation {
  status: "perfect" | "acceptable_needs_polish" | "incorrect";
  isCorrect: boolean;
  correctedHanzi: string;
  correctedPinyin: string;
  vietnameseMeaning: string;
  errorAnalysis: string[];
  explanation: string;
  naturalAlternatives: Array<{
    hanzi: string;
    pinyin: string;
    meaning: string;
  }>;
  isOfflineFallback?: boolean;
}

export interface QuickReplyOption {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface RoleplayMessage {
  id: string;
  speaker: "AI" | "USER";
  hanzi: string;
  pinyin?: string;
  meaning?: string;
  pending?: boolean;
  quickReplies?: QuickReplyOption[];
  feedback?: {
    status: "perfect" | "acceptable_needs_polish" | "incorrect";
    correctedHanzi: string;
    correctedPinyin: string;
    noteVi: string;
    isOfflineFallback?: boolean;
  };
}

export interface HanziCharacterBreakdown {
  char: string;
  pinyin: string;
  sinoVietnamese: string;
  meaning: string;
  radical: string;
  strokesCount: number;
  writingTip: string;
}

export interface HanziAnalysisResult {
  hanzi: string;
  pinyin: string;
  sinoVietnamese: string;
  meaning: string;
  partOfSpeech: string;
  hskLevelEstimate: string;
  writingGuide: string;
  example: {
    hanzi: string;
    pinyin: string;
    meaning: string;
  };
  characters: HanziCharacterBreakdown[];
  isOfflineFallback?: boolean;
}

export interface SpeakingCharComparison {
  char: string;
  status: "match" | "mismatch" | "missing";
  expectedPinyin?: string;
  heardPinyin?: string;
}

export interface SpeakingCharCorrection {
  char: string;
  expectedPinyin: string;
  issueVi: string;
  fixTipVi: string;
}

export interface SpeakingEvaluation {
  accuracyScore: number;
  status: "excellent" | "good" | "needs_practice";
  spokenHanzi: string;
  spokenPinyin: string;
  feedbackVi: string;
  toneTips: string[];
  charComparisons: SpeakingCharComparison[];
  charCorrections?: SpeakingCharCorrection[];
  userAudioDataUrl?: string;
  evaluationSource?: "ai" | "browser_asr" | "offline_dsp";
}

export interface ParagraphSentenceBreakdown {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface ParagraphKeyVocab {
  hanzi: string;
  pinyin: string;
  sinoVietnamese: string;
  meaning: string;
  hskLevel: string;
}

export interface ParagraphTranslationResult {
  direction: "zh_to_vi" | "vi_to_zh";
  sourceText: string;
  translatedText: string;
  fullPinyin: string;
  summaryVi: string;
  sentences: ParagraphSentenceBreakdown[];
  keyVocabulary: ParagraphKeyVocab[];
  isOfflineFallback?: boolean;
}

export interface ReadingPassage {
  id: string;
  level: HSKLevel;
  kind?: "passage" | "sentence";
  title: string;
  topic: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  sentences: ParagraphSentenceBreakdown[];
  keyVocabulary: ParagraphKeyVocab[];
  isAiGenerated?: boolean;
}

export interface PassageTranslationEval {
  accuracyScore: number;
  status: "excellent" | "good" | "needs_practice";
  feedbackVi: string;
  missedPoints: string[];
  improvedTranslationVi: string;
  isOfflineFallback?: boolean;
}

export interface PassageHanziWriteEval {
  accuracyScore: number;
  status: "excellent" | "good" | "needs_practice";
  feedbackVi: string;
  errorDetails: string[];
  correctedHanzi: string;
  correctedPinyin: string;
  isOfflineFallback?: boolean;
}

export type VoiceProfileId =
  | "girl_cute"
  | "female_gentle"
  | "male_warm"
  | "male_youth"
  | "male_deep";

export interface VoiceProfile {
  id: VoiceProfileId;
  label: string;
  description: string;
  prebuiltVoiceName: string;
  stylePrompt: string;
  fallbackPitch: number;
}

export type ExamPartId =
  | "vocab"
  | "translate"
  | "write_hanzi"
  | "dialogue"
  | "reading"
  | "listening_dialogue";

export type ExamQuestionKind =
  | "mcq"
  | "translate_input"
  | "hanzi_input"
  | "speaking_read";

export interface ExamDialogueScriptLine {
  speaker: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  audioUrl?: string;
  audioStartSec?: number;
  audioEndSec?: number;
}

export interface ExamQuestion {
  id: string;
  number: number; // 1..60
  part: ExamPartId;
  partLabel: string;
  kind: ExamQuestionKind;
  promptVi: string;
  promptHanzi?: string;
  promptPinyin?: string;
  contextVi?: string;
  audioText?: string;
  audioUrl?: string;
  audioStartSec?: number;
  audioEndSec?: number;
  audioSourceLabel?: string;
  hidePromptUntilSubmit?: boolean;
  audioSpeakerLabel?: string;
  audioReplayScript?: ExamDialogueScriptLine[];
  options?: string[];
  optionPinyins?: Record<string, string>;
  correctAnswer: string;
  acceptableAnswers?: string[];
  explanationVi: string;
  expectedPinyin?: string;
  passageId?: string;
}

export interface ExamPassageContext {
  id: string;
  title: string;
  topic: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface ExamPaper {
  id: string;
  level: HSKLevel;
  examNumber: number; // 1..10 for practice exams, 0 for HSK level-up promotion exam, -1 for remedial exam, 99 for mock exam
  title: string;
  description: string;
  readingPassage: ExamPassageContext;
  questions: ExamQuestion[];
  isLevelUpExam?: boolean;
  isRemedialExam?: boolean;
  isMockExam?: boolean;
  mockDurationMinutes?: number;
  targetParts?: ExamPartId[];
  passPercentage?: number;
}

export interface ExamAttemptRecord {
  examId: string;
  level: HSKLevel;
  examNumber: number;
  bestScore: number;
  totalQuestions: number;
  lastAttemptAt: string;
  partScores: Record<ExamPartId, { correct: number; total: number }>;
}

export type ListeningFormat = "monologue" | "dialogue";

export interface ListeningSentence {
  id: string;
  speaker?: string;
  speakerGender?: "female" | "male";
  hanzi: string;
  pinyin: string;
  meaning: string;
  startSec?: number;
  endSec?: number;
}

export interface ListeningQuestion {
  id: string;
  questionVi: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
  relatedSentenceIndex: number;
}

export interface ListeningPassage {
  id: string;
  level: HSKLevel;
  format: ListeningFormat;
  title: string;
  topic: string;
  summaryVi: string;
  sentences: ListeningSentence[];
  keyVocabulary: ParagraphKeyVocab[];
  questions: ListeningQuestion[];
  isAiGenerated?: boolean;
  audioUrl?: string;
  audioStartSec?: number;
  audioEndSec?: number;
  audioDurationSec?: number;
  audioSourceLabel?: string;
}

export interface DrillWordStat {
  correct: number;
  total: number;
  lastWrongAt?: string;
  modesWrong?: string[];
}

export interface SmartReviewItem {
  wordId: string;
  priorityRank: number;
  reasonVi: string;
  studyTipVi: string;
}

export interface SmartReviewResult {
  level: HSKLevel;
  drillCorrect: number;
  drillTotal: number;
  summaryVi: string;
  items: SmartReviewItem[];
  generatedAt: string;
}

export interface DailyActivityEntry {
  minutes: number;
  exercises: number;
  exams: number;
}

export interface LearningProgress {
  masteredWordIds: string[];
  writtenChars: string[];
  drillCorrect: number;
  drillTotal: number;
  drillWordStats?: Record<string, DrillWordStat>;
  dialogueCompletedIds: string[];
  spokenItemIds?: string[];
  listenedTrackIds?: string[];
  examAttempts?: Record<string, ExamAttemptRecord>;
  studySeconds?: number;
  dailyActivity?: Record<string, DailyActivityEntry>;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL?: string;
  inviteCode: string;
  preferredLevel: HSKLevel;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  isConnected: boolean;
  isSelf: boolean;
  isOnline?: boolean;
  lastActiveAt?: string;
  updatedAt: string;
}

export interface InvitePreview {
  inviteCode: string;
  displayName: string;
  photoURL?: string;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
}

export type TeacherGender = "female" | "male";

export type TeacherPortraitKey =
  | "f_warm"
  | "f_lively"
  | "f_poetic"
  | "m_warm"
  | "m_youth"
  | "m_calm";

export interface TeacherPersonalityStats {
  strictness: number; // 0-100: Nghiêm khắc
  warmth: number;     // 0-100: Ấm áp
  humor: number;      // 0-100: Hài hước
  creativity: number; // 0-100: Sáng tạo
  depth: number;      // 0-100: Chiều sâu học thuật
  pacing: number;     // 0-100: Nhịp độ giảng dạy
}

export interface TeacherVoiceConfig {
  voiceKey: string; // unique per teacher, e.g. teacher_hsk1_f
  label: string;
  description: string;
  prebuiltVoiceName: "Zephyr" | "Kore" | "Charon" | "Puck" | "Fenrir";
  stylePrompt: string;
  sampleZh: string;
  samplePinyin: string;
  sampleVi: string;
  speechRate: number; // 0.80 - 1.15
  fallbackPitch: number; // 0.72 - 1.32
}

export interface TeacherCurriculumLesson {
  id: string;
  order: number;
  title: string;
  objectiveVi: string;
  focusSkill: "Ngữ âm" | "Từ vựng" | "Chữ Hán" | "Ngữ pháp" | "Giao tiếp" | "Đọc hiểu" | "Nghe hiểu" | "Viết luận";
  sampleHanzi: string;
  samplePinyin: string;
  sampleMeaningVi: string;
  exercisePromptVi: string;
  teacherTipVi: string;
}

export interface TeacherCurriculumSnapshot {
  version: number;
  updatedAt: string;
  nextFocusTitle: string;
  nextFocusSummaryVi: string;
  teacherSelfStudyNotesVi: string;
  studentStrengthsVi: string[];
  studentWeaknessesVi: string[];
  teachingStrategyAdjustmentVi: string;
  lessons: TeacherCurriculumLesson[];
}

export interface TeacherEvolutionEvent {
  id: string;
  version: number;
  createdAt: string;
  sessionSummaryVi: string;
  teacherReflectionVi: string;
  curriculumChangeVi: string;
  traitDeltas: Partial<TeacherPersonalityStats>;
}

export interface TeacherPrivateLessonMemory {
  dateKey: string;
  savedAt: string;
  lastStage: TeacherLessonStage;
  coveredItems: string[];
  summaryNote: string;
  nextStepHint: string;
  turnsCount: number;
}

export type TeacherPersonaId = "mai" | "minh";

export type TeacherRunMode =
  | "ONBOARDING"
  | "LESSON"
  | "PRONUNCIATION"
  | "QA"
  | "END_SESSION";

export interface TeacherLearnerProfile {
  estimated_hsk: string;
  mastered_vocab: string[];
  weak_vocab: string[];
  recurring_errors: string[];
  teaching_adjustment: string;
  interests: string;
  available_minutes: number;
}

export interface TeacherEndSessionMemory {
  estimated_hsk: string;
  mastered_vocab: string[];
  weak_vocab: string[];
  recurring_errors: string[];
  teaching_adjustment: string;
  student_summary: string;
}

export interface TeacherReportCard {
  learnedSummaryVi: string;
  mistakesToWatchVi: string[];
  estimatedHskLevel: string;
  homeworkVi: string;
}

export type TeacherLessonStage =
  | "diagnosis"
  | "warmup"
  | "new_knowledge"
  | "guided_practice"
  | "roleplay"
  | "summary"
  | "greeting"
  | "vocab"
  | "reading"
  | "writing"
  | "matching"
  | "dialogue";

export interface TeacherExampleSentence {
  hanzi: string;
  pinyin: string;
  meaningVi: string;
  usageNoteVi?: string;
}

export interface TeacherChatMessage {
  id: string;
  role: "teacher" | "student";
  hanzi: string;
  pinyin?: string;
  meaningVi?: string;
  spokenReply?: string;
  coachingNoteVi?: string;
  stage?: TeacherLessonStage;
  runMode?: TeacherRunMode;
  curriculumPlanNoteVi?: string;
  estimatedHskLevel?: string;
  exampleSentence?: TeacherExampleSentence;
  reportCard?: TeacherReportCard;
  quickReplies?: QuickReplyOption[];
  createdAt: string;
  lessonTitle?: string;
}

export interface TeacherProfile {
  id: string;
  level: HSKLevel;
  gender: TeacherGender;
  nameVi: string;
  nameZh: string;
  surnameSeal: string;
  titleVi: string;
  originCity: string;
  portraitKey: TeacherPortraitKey;
  accentHex: string;
  accentBgClass: string;
  accentTextClass: string;
  accentBarClass: string;
  intelligenceDomain: string;
  intelligenceSummaryVi: string;
  personalitySummaryVi: string;
  teachingPhilosophyVi: string;
  catchphraseZh: string;
  catchphrasePinyin: string;
  catchphraseVi: string;
  stats: TeacherPersonalityStats;
  voice: TeacherVoiceConfig;
  starterGreeting: {
    hanzi: string;
    pinyin: string;
    meaningVi: string;
    coachingNoteVi: string;
    quickReplies: QuickReplyOption[];
  };
  defaultCurriculum: TeacherCurriculumSnapshot;
}

export interface TeacherStudentState {
  teacherId: string;
  sessionsCount: number;
  curriculumVersion: number;
  lastSessionAt: string;
  adaptedStats: TeacherPersonalityStats;
  curriculum: TeacherCurriculumSnapshot;
  learnerProfile?: TeacherLearnerProfile;
  messages: TeacherChatMessage[];
  evolutionHistory: TeacherEvolutionEvent[];
  selfStudyCount: number;
}

export interface TeacherSessionArchive {
  id: string;
  uid: string;
  teacherId: string;
  teacherNameVi: string;
  title: string;
  dateKey: string;
  savedAt: string;
  estimatedHsk: string;
  turnsCount: number;
  summaryVi: string;
  homeworkVi: string;
  mistakesToWatchVi: string[];
  masteredVocab: string[];
  weakVocab: string[];
  messages: TeacherChatMessage[];
}

export type MemberRole = "student" | "vip" | "moderator" | "admin";

export type VipTier =
  | "free"
  | "vip1"
  | "vip2"
  | "vip3"
  | "vip_month"
  | "vip_year"
  | "vip_lifetime";

export type TopUpStatus = "pending" | "approved" | "rejected";

export interface TopUpRequest {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  amountVnd: number;
  targetVipTier?: "vip1" | "vip2" | "vip3" | "vip_lifetime";
  durationDays?: number;
  activatedVipTier?: "vip1" | "vip2" | "vip3" | "vip_lifetime";
  activatedDurationDays?: number;
  transferCode: string;
  note?: string;
  billImageDataUrl?: string;
  billFileName?: string;
  billUploadedAt?: string;
  billHash?: string;
  status: TopUpStatus;
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BankTransferConfig {
  bankName: string;
  bankBin?: string;
  accountNumber: string;
  accountHolder: string;
  branch?: string;
  transferNotePrefix: string;
  supportNote?: string;
  updatedAt?: string;
}

export interface SupportChatMessage {
  id: string;
  studentUid: string;
  senderRole: "student" | "admin";
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportChatThread {
  studentUid: string;
  studentName: string;
  studentEmail: string;
  studentPhotoURL?: string;
  lastMessageText: string;
  lastSenderRole: "student" | "admin";
  lastMessageAt: string;
  unreadForAdmin: number;
  unreadForStudent: number;
}

export interface TrialLimitsSummary {
  percentCap?: number;
  allowedMaxHskLevel?: number;
  lessonsPerLevel: number;
  listeningsPerLevel: number;
  examsPerLevel: number;
  teacherTurnsPerDay: number;
  teacherTurnsUsedToday: number;
}

export interface StudentVipStatusResponse {
  uid: string;
  role: MemberRole;
  vipTier: VipTier;
  vipExpiresAt?: string;
  trialStartedAt?: string;
  trialExpiresAt?: string;
  trialActive?: boolean;
  trialExpired?: boolean;
  trialLimits?: TrialLimitsSummary;
  balanceVnd: number;
  totalDepositedVnd: number;
  isSuspended: boolean;
  canUseAi: boolean;
  canChatTeachers: boolean;
  bankConfig: BankTransferConfig;
  topUpRequests: TopUpRequest[];
}

export interface AdminMemberControl {
  uid: string;
  role: MemberRole;
  vipTier: VipTier;
  vipExpiresAt?: string;
  trialStartedAt?: string;
  trialExpiresAt?: string;
  teacherTrialDate?: string;
  teacherTrialCount?: number;
  balanceVnd: number;
  totalDepositedVnd?: number;
  isSuspended: boolean;
  canUseAi: boolean;
  canChatTeachers: boolean;
  adminNote?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminStudentSummary {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  preferredLevel: number;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  masteredWordsCount: number;
  writtenCharsCount: number;
  spokenCount: number;
  listenedCount: number;
  dialoguesCount: number;
  customWordsCount: number;
  drillCorrect: number;
  drillTotal: number;
  authSource: "google" | "password" | "guest" | "community";
  hasLocalPassword: boolean;
  isGoogleLinked: boolean;
  isOnline: boolean;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
  role: MemberRole;
  vipTier: VipTier;
  vipExpiresAt?: string;
  trialExpiresAt?: string;
  balanceVnd: number;
  totalDepositedVnd: number;
  isSuspended: boolean;
  canUseAi: boolean;
  canChatTeachers: boolean;
  adminNote?: string;
}

export interface AdminAuditLogEntry {
  id: string;
  targetUid: string;
  targetName: string;
  action:
    | "update_controls"
    | "reset_password"
    | "adjust_balance"
    | "update_profile"
    | "approve_topup"
    | "reject_topup"
    | "purchase_vip"
    | "create_user"
    | "delete_user"
    | "import_users_db";
  summaryVi: string;
  actorEmail: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalStudents: number;
  onlineCount: number;
  vipCount: number;
  vip1Count: number;
  vip2Count: number;
  vip3Count: number;
  suspendedCount: number;
  googleCount: number;
  passwordCount: number;
  guestCount: number;
  totalBalanceVnd: number;
  totalDepositedVnd: number;
  pendingTopUpsCount: number;
  pendingTopUpsAmountVnd: number;
  unreadSupportChatsCount: number;
  totalStudyMinutes: number;
  totalExercises: number;
  totalExams: number;
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats;
  members: AdminStudentSummary[];
  auditLogs: AdminAuditLogEntry[];
  syncedAt: string;
}

export interface AdminMemberHistoryResponse {
  uid: string;
  displayName: string;
  dailyActivity: Record<string, { minutes: number; exercises: number; exams: number }>;
  examAttempts: Record<string, unknown>;
  drillCorrect: number;
  drillTotal: number;
  masteredWordsCount: number;
  writtenCharsCount: number;
  spokenCount: number;
  listenedCount: number;
  dialoguesCount: number;
  customWordsCount: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  auditLogs: AdminAuditLogEntry[];
}

export interface UnifiedUserDbRecord {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  birthDate: string;
  address: string;
  photoURL: string;
  preferredLevel: number;
  authSource: "google" | "password" | "guest" | "community";
  hasLocalPassword: boolean;
  isGoogleLinked: boolean;
  isQuickGuest: boolean;
  passwordUpdatedAt: string;
  role: MemberRole;
  vipTier: VipTier;
  vipExpiresAt: string;
  trialStartedAt: string;
  trialExpiresAt: string;
  balanceVnd: number;
  totalDepositedVnd: number;
  topUpsCount: number;
  approvedTopUpsCount: number;
  pendingTopUpsCount: number;
  isSuspended: boolean;
  canUseAi: boolean;
  canChatTeachers: boolean;
  adminNote: string;
  userLevel: number;
  levelTitle: string;
  totalXp: number;
  studyMinutes: number;
  exercisesCount: number;
  examsCount: number;
  masteredWordsCount: number;
  writtenCharsCount: number;
  spokenCount: number;
  listenedCount: number;
  dialoguesCount: number;
  customWordsCount: number;
  drillCorrect: number;
  drillTotal: number;
  isOnline: boolean;
  createdAt: string;
  updatedAt: string;
  lastActiveAt: string;
  sources: string[];
}

export interface UsersDatabaseSnapshotResponse {
  filePath: string;
  schemaVersion: number;
  updatedAt: string;
  totalUsers: number;
  storageFiles: string[];
  users: UnifiedUserDbRecord[];
}

export type AppSection =
  | "home"
  | "roadmap"
  | "practice"
  | "pinyin"
  | "vocabulary"
  | "writing"
  | "drills"
  | "speaking"
  | "listening"
  | "dialogue"
  | "teachers"
  | "lookup"
  | "exam"
  | "profile"
  | "admin";
