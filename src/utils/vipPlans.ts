import type { AppSection, HSKLevel, VipTier } from "../types/hsk";

export type VipPlanId = "vip1" | "vip2" | "vip3" | "vip_lifetime";
export type VipDurationDays = 30 | 90 | 180 | 365 | 730;

export const LIFETIME_VIP_PRICE_VND = 999_000;

export interface VipDurationOption {
  days: VipDurationDays;
  months: number;
  label: string;
  shortLabel: string;
  discountPercent: number;
  discountBadge?: string;
  exactPriceVnd?: number;
}

const PLAN_DURATION_CONFIG: Record<VipPlanId, VipDurationOption[]> = {
  vip_lifetime: [
    {
      days: 30,
      months: 1,
      label: "Vĩnh viễn (Trọn đời)",
      shortLabel: "Vĩnh viễn",
      discountPercent: 0,
      exactPriceVnd: LIFETIME_VIP_PRICE_VND,
    },
  ],
  vip1: [
    { days: 30, months: 1, label: "1 tháng (30 ngày)", shortLabel: "1 tháng", discountPercent: 0, exactPriceVnd: 59_000 },
    {
      days: 90,
      months: 3,
      label: "3 tháng (90 ngày)",
      shortLabel: "3 tháng",
      discountPercent: 16,
      discountBadge: "-16%",
      exactPriceVnd: 149_000,
    },
    {
      days: 180,
      months: 6,
      label: "6 tháng (180 ngày)",
      shortLabel: "6 tháng",
      discountPercent: 20,
      discountBadge: "-20%",
    },
    {
      days: 365,
      months: 12,
      label: "12 tháng (365 ngày)",
      shortLabel: "12 tháng",
      discountPercent: 25,
      discountBadge: "-25%",
    },
    {
      days: 730,
      months: 24,
      label: "24 tháng (730 ngày)",
      shortLabel: "24 tháng",
      discountPercent: 30,
      discountBadge: "-30%",
    },
  ],
  vip2: [
    { days: 30, months: 1, label: "1 tháng (30 ngày)", shortLabel: "1 tháng", discountPercent: 0, exactPriceVnd: 129_000 },
    {
      days: 90,
      months: 3,
      label: "3 tháng (90 ngày)",
      shortLabel: "3 tháng",
      discountPercent: 15,
      discountBadge: "-15%",
      exactPriceVnd: 329_000,
    },
    {
      days: 180,
      months: 6,
      label: "6 tháng (180 ngày)",
      shortLabel: "6 tháng",
      discountPercent: 22,
      discountBadge: "-22%",
    },
    {
      days: 365,
      months: 12,
      label: "12 tháng (365 ngày)",
      shortLabel: "12 tháng",
      discountPercent: 27,
      discountBadge: "-27%",
    },
    {
      days: 730,
      months: 24,
      label: "24 tháng (730 ngày)",
      shortLabel: "24 tháng",
      discountPercent: 32,
      discountBadge: "-32%",
    },
  ],
  vip3: [
    { days: 30, months: 1, label: "1 tháng (30 ngày)", shortLabel: "1 tháng", discountPercent: 0, exactPriceVnd: 199_000 },
    {
      days: 90,
      months: 3,
      label: "3 tháng (90 ngày)",
      shortLabel: "3 tháng",
      discountPercent: 18,
      discountBadge: "-18%",
      exactPriceVnd: 489_000,
    },
    {
      days: 180,
      months: 6,
      label: "6 tháng (180 ngày)",
      shortLabel: "6 tháng",
      discountPercent: 24,
      discountBadge: "-24%",
    },
    {
      days: 365,
      months: 12,
      label: "12 tháng (365 ngày)",
      shortLabel: "12 tháng",
      discountPercent: 29,
      discountBadge: "-29%",
    },
    {
      days: 730,
      months: 24,
      label: "24 tháng (730 ngày)",
      shortLabel: "24 tháng",
      discountPercent: 34,
      discountBadge: "-34%",
    },
  ],
};

// Backwards-compatible master option list (used where no specific plan is selected yet)
export const VIP_DURATION_OPTIONS: VipDurationOption[] = PLAN_DURATION_CONFIG.vip1;

export const ALLOWED_VIP_DURATIONS: ReadonlySet<number> = new Set([30, 90, 180, 365, 730]);

export const TRIAL_DURATION_DAYS = 3;

export const TRIAL_LIMITS = {
  percentCap: 10,
  lessonsPerLevel: 3,
  listeningsPerLevel: 0,
  examsPerLevel: 0,
  teacherTurnsPerDay: 0,
  allowedMaxHskLevel: 2 as HSKLevel,
} as const;

export const TRIAL_ALLOWED_SECTIONS: ReadonlySet<AppSection> = new Set([
  "roadmap",
  "pinyin",
  "vocabulary",
  "writing",
  "drills",
  "speaking",
  "profile",
  "admin",
]);

export interface VipPlanDefinition {
  id: VipPlanId;
  name: string;
  shortLabel: string;
  priceVnd: number; // Base price for baseDurationDays
  baseDurationDays: 30 | 90;
  baseDurationLabel: string;
  tagline: string;
  maxHskLevel: HSKLevel;
  lessonsPerLevel: number | "unlimited";
  unlocksListening: boolean;
  unlocksReading: boolean;
  unlocksAllFeatures: boolean;
  isLifetime?: boolean;
  features: string[];
  accentClass: string;
  badgeClass: string;
  recommended?: boolean;
}

export const VIP_PLANS: VipPlanDefinition[] = [
  {
    id: "vip1",
    name: "Gói VIP 1",
    shortLabel: "VIP 1",
    priceVnd: 59_000,
    baseDurationDays: 30,
    baseDurationLabel: "1 tháng",
    tagline: "Khởi động vững chắc HSK 1 & HSK 2 · chỉ ~2.000₫/ngày",
    maxHskLevel: 2,
    lessonsPerLevel: 15,
    unlocksListening: false,
    unlocksReading: false,
    unlocksAllFeatures: false,
    features: [
      "Mở khóa trọn bộ HSK 1 & HSK 2",
      "15 bài học & từ vựng chọn lọc mỗi cấp",
      "Luyện viết chữ Hán, Pinyin, Tự điền & Luyện nói cơ bản",
      "1 tháng 59.000₫ (~1.967₫/ngày) · 3 tháng 149.000₫ (~1.656₫/ngày)",
    ],
    accentClass: "border-emerald-500/60 dark:border-emerald-500/50",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    id: "vip2",
    name: "Gói VIP 2",
    shortLabel: "VIP 2",
    priceVnd: 129_000,
    baseDurationDays: 30,
    baseDurationLabel: "1 tháng",
    tagline: "Mở khóa HSK 1–4 đủ Nghe, Đọc, Giao tiếp & Thi",
    maxHskLevel: 4,
    lessonsPerLevel: 30,
    unlocksListening: true,
    unlocksReading: true,
    unlocksAllFeatures: false,
    recommended: true,
    features: [
      "Mở khóa HSK 1 đến HSK 4 (30 bài/cấp)",
      "Luyện nghe chuyên sâu & Tập đọc / Dịch đoạn",
      "Giao tiếp đối thoại & Bộ đề Kiểm tra HSK 1–4",
      "1 tháng 129.000₫ (~4.300₫/ngày) · 3 tháng 329.000₫ (~3.656₫/ngày)",
    ],
    accentClass: "border-amber-500/80 dark:border-amber-500/70",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  {
    id: "vip3",
    name: "Gói VIP 3",
    shortLabel: "VIP 3",
    priceVnd: 199_000,
    baseDurationDays: 30,
    baseDurationLabel: "1 tháng",
    tagline: "Toàn quyền HSK 1–9 & Giáo viên 1-1 tự động",
    maxHskLevel: 9,
    lessonsPerLevel: "unlimited",
    unlocksListening: true,
    unlocksReading: true,
    unlocksAllFeatures: true,
    features: [
      "Mở khóa toàn bộ HSK 1 đến HSK 9 không giới hạn",
      "Giáo viên 1-1 tự chào, nghe rảnh tay & tự lên giáo trình",
      "Không giới hạn bài nghe, đọc, viết, nối từ & 10 đề thi/cấp",
      "1 tháng 199.000₫ (~6.633₫/ngày) · 3 tháng 489.000₫ (~5.433₫/ngày)",
    ],
    accentClass: "border-stone-900/80 dark:border-amber-400/70",
    badgeClass:
      "bg-stone-900 text-amber-300 border-stone-800 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40",
  },
];

export const LIFETIME_VIP_PLAN: VipPlanDefinition = {
  id: "vip_lifetime",
  name: "Gói VIP Vĩnh Viễn",
  shortLabel: "Vĩnh viễn",
  priceVnd: LIFETIME_VIP_PRICE_VND,
  baseDurationDays: 30,
  baseDurationLabel: "Trọn đời",
  tagline: "Thanh toán 1 lần duy nhất · mở toàn bộ HSK 1–9 & Giáo viên 1-1 mãi mãi",
  maxHskLevel: 9,
  lessonsPerLevel: "unlimited",
  unlocksListening: true,
  unlocksReading: true,
  unlocksAllFeatures: true,
  isLifetime: true,
  features: [
    "Mở khóa vĩnh viễn toàn bộ HSK 1 đến HSK 9 không giới hạn",
    "Trọn quyền Lớp học Giáo viên 1-1, Nghe chuyên sâu, Tập đọc, Giao tiếp & Đề thi",
    "Không bao giờ hết hạn · không cần gia hạn hàng tháng/năm",
    "Hưởng trọn các bản cập nhật bài học & tính năng mới trong tương lai",
  ],
  accentClass: "border-amber-400/90 dark:border-amber-400/80",
  badgeClass:
    "bg-amber-400 text-stone-950 border-amber-300 dark:bg-amber-400 dark:text-stone-950 dark:border-amber-300",
};

export const VIP_PLAN_BY_ID: Record<VipPlanId, VipPlanDefinition> = {
  vip1: VIP_PLANS[0],
  vip2: VIP_PLANS[1],
  vip3: VIP_PLANS[2],
  vip_lifetime: LIFETIME_VIP_PLAN,
};

export const VIP_TIER_LABELS: Record<VipTier, string> = {
  free: "Miễn phí",
  vip1: "VIP 1",
  vip2: "VIP 2",
  vip3: "VIP 3",
  vip_month: "VIP Tháng",
  vip_year: "VIP Năm",
  vip_lifetime: "VIP Vĩnh viễn",
};

export function getDurationOptionsForPlan(planId: VipPlanId): VipDurationOption[] {
  return PLAN_DURATION_CONFIG[planId] || PLAN_DURATION_CONFIG.vip1;
}

export function getDefaultDurationForPlan(_planId: VipPlanId): VipDurationDays {
  return 30;
}

export function normalizeDurationDays(
  raw?: number | null,
  _planId?: VipPlanId
): VipDurationDays {
  const n = Math.floor(Number(raw));
  if (n === 90 || n === 180 || n === 365 || n === 730) return n;
  return 30;
}

export function isValidDurationForPlan(planId: VipPlanId, days: number): boolean {
  return getDurationOptionsForPlan(planId).some((opt) => opt.days === Math.floor(days));
}

export function formatDurationLabel(days?: number | null): string {
  const n = Math.floor(Number(days || 30));
  if (n === 30) return "1 tháng (30 ngày)";
  if (n === 90) return "3 tháng (90 ngày)";
  if (n === 180) return "6 tháng (180 ngày)";
  if (n === 365) return "12 tháng (365 ngày)";
  if (n === 730) return "24 tháng (730 ngày)";
  return `${Math.max(1, n)} ngày`;
}

export function getPlanDiscountPercent(planId: VipPlanId, durationDays?: number | null): number {
  if (planId === "vip_lifetime") return 0;
  const options = getDurationOptionsForPlan(planId);
  const days = normalizeDurationDays(durationDays, planId);
  return options.find((o) => o.days === days)?.discountPercent || 0;
}

export function computeVipPlanPrice(planId: VipPlanId, durationDays?: number | null): number {
  if (planId === "vip_lifetime") return LIFETIME_VIP_PRICE_VND;
  const plan = VIP_PLAN_BY_ID[planId];
  if (!plan) return 0;
  const options = getDurationOptionsForPlan(planId);
  const days = normalizeDurationDays(durationDays, planId);
  const opt = options.find((o) => o.days === days) || options[0];
  if (opt.exactPriceVnd !== undefined) return opt.exactPriceVnd;
  const baseMonths = plan.baseDurationDays / 30;
  const units = opt.months / baseMonths;
  const rawPrice = plan.priceVnd * units * (1 - opt.discountPercent / 100);
  return Math.round(rawPrice / 1000) * 1000;
}

export function computeVipPlanOriginalPrice(
  planId: VipPlanId,
  durationDays?: number | null
): number {
  if (planId === "vip_lifetime") return LIFETIME_VIP_PRICE_VND;
  const plan = VIP_PLAN_BY_ID[planId];
  if (!plan) return 0;
  const options = getDurationOptionsForPlan(planId);
  const days = normalizeDurationDays(durationDays, planId);
  const opt = options.find((o) => o.days === days) || options[0];
  const baseMonths = plan.baseDurationDays / 30;
  const units = opt.months / baseMonths;
  return Math.round((plan.priceVnd * units) / 1000) * 1000;
}

export function getPlanMonthlyEquivalent(
  planId: VipPlanId,
  durationDays?: number | null
): number {
  if (planId === "vip_lifetime") return LIFETIME_VIP_PRICE_VND;
  const options = getDurationOptionsForPlan(planId);
  const days = normalizeDurationDays(durationDays, planId);
  const opt = options.find((o) => o.days === days) || options[0];
  const total = computeVipPlanPrice(planId, opt.days);
  return Math.round(total / opt.months / 1000) * 1000;
}

export function getPlanDailyEquivalent(
  planId: VipPlanId,
  durationDays?: number | null
): number {
  if (planId === "vip_lifetime") return Math.round(LIFETIME_VIP_PRICE_VND / 365);
  const options = getDurationOptionsForPlan(planId);
  const days = normalizeDurationDays(durationDays, planId);
  const opt = options.find((o) => o.days === days) || options[0];
  const total = computeVipPlanPrice(planId, opt.days);
  return Math.round(total / opt.days);
}

export function formatVnd(amount: number): string {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")}₫`;
}

export function formatDailyRateVnd(dailyAmount: number): string {
  return `~${formatVnd(dailyAmount)}/ngày`;
}

export function formatPlanBasePriceLabel(plan: VipPlanDefinition): string {
  const daily = Math.round(plan.priceVnd / plan.baseDurationDays);
  return `${formatVnd(plan.priceVnd)} / ${plan.baseDurationLabel} (${formatDailyRateVnd(daily)})`;
}

export function getRemainingDaysCount(expiresAtIso?: string | null): number | null {
  if (!expiresAtIso) return null;
  const exp = Date.parse(expiresAtIso);
  if (!Number.isFinite(exp)) return null;
  const diffMs = exp - Date.now();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 86_400_000);
}

export function formatExpiryDateVi(expiresAtIso?: string | null): string | null {
  if (!expiresAtIso) return null;
  const exp = Date.parse(expiresAtIso);
  if (!Number.isFinite(exp)) return null;
  return new Date(exp).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatRemainingTimeVi(expiresAtIso?: string | null): string {
  if (!expiresAtIso) return "Không giới hạn";
  const exp = Date.parse(expiresAtIso);
  if (!Number.isFinite(exp)) return "—";
  const diffMs = exp - Date.now();
  if (diffMs <= 0) return "Đã hết hạn";

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `Còn ${days} ngày ${hours} giờ` : `Còn ${days} ngày`;
  }
  if (hours > 0) {
    return mins > 0 ? `Còn ${hours} giờ ${mins} phút` : `Còn ${hours} giờ`;
  }
  return `Còn ${Math.max(1, mins)} phút`;
}

export function getRemainingDaysPercent(
  expiresAtIso?: string | null,
  startedAtIso?: string | null,
  fallbackWindowDays = 30
): number {
  if (!expiresAtIso) return 100;
  const exp = Date.parse(expiresAtIso);
  if (!Number.isFinite(exp)) return 0;
  const now = Date.now();
  if (exp <= now) return 0;
  const start = startedAtIso ? Date.parse(startedAtIso) : exp - fallbackWindowDays * 86_400_000;
  const total = Math.max(
    86_400_000,
    exp - (Number.isFinite(start) ? start : now - fallbackWindowDays * 86_400_000)
  );
  return Math.max(3, Math.min(100, Math.round(((exp - now) / total) * 100)));
}

/**
 * Returns paid VIP access rank (0 if free or expired).
 */
export function getVipAccessRank(
  vipTier?: VipTier | null,
  vipExpiresAt?: string | null,
  isOwnerAdmin = false
): 0 | 1 | 2 | 3 {
  if (isOwnerAdmin) return 3;
  if (!vipTier || vipTier === "free") return 0;

  if (vipExpiresAt && vipTier !== "vip_lifetime") {
    const exp = Date.parse(vipExpiresAt);
    if (Number.isFinite(exp) && exp < Date.now()) {
      return 0;
    }
  }

  switch (vipTier) {
    case "vip3":
    case "vip_lifetime":
      return 3;
    case "vip2":
    case "vip_year":
      return 2;
    case "vip1":
    case "vip_month":
      return 1;
    default:
      return 0;
  }
}

export function isTrialCurrentlyActive(
  trialExpiresAt?: string | null,
  vipTier?: VipTier | null,
  vipExpiresAt?: string | null,
  isOwnerAdmin = false
): boolean {
  if (isOwnerAdmin) return false;
  if (getVipAccessRank(vipTier, vipExpiresAt, false) > 0) return false;
  if (!trialExpiresAt) return false;
  const exp = Date.parse(trialExpiresAt);
  return Number.isFinite(exp) && exp > Date.now();
}

export function getVipEntitlements(
  vipTier?: VipTier | null,
  vipExpiresAt?: string | null,
  isOwnerAdmin = false,
  trialExpiresAt?: string | null
) {
  const rank = getVipAccessRank(vipTier, vipExpiresAt, isOwnerAdmin);
  if (rank === 3) {
    return {
      rank: 3 as const,
      isTrial: false,
      maxHskLevel: 9 as HSKLevel,
      lessonsLimit: Infinity,
      canAccessListening: true,
      canAccessReading: true,
      canAccessDialogue: true,
      canAccessTeachers: true,
      canAccessExam: true,
      label: isOwnerAdmin
        ? "Chủ sở hữu · Toàn quyền"
        : vipTier === "vip_lifetime"
          ? "VIP Vĩnh viễn · Trọn đời"
          : "VIP 3 · Toàn quyền",
    };
  }
  if (rank === 2) {
    return {
      rank: 2 as const,
      isTrial: false,
      maxHskLevel: 4 as HSKLevel,
      lessonsLimit: 30,
      canAccessListening: true,
      canAccessReading: true,
      canAccessDialogue: true,
      canAccessTeachers: false,
      canAccessExam: true,
      label: "VIP 2 · HSK 1–4 + Nghe & Đọc",
    };
  }
  if (rank === 1) {
    return {
      rank: 1 as const,
      isTrial: false,
      maxHskLevel: 2 as HSKLevel,
      lessonsLimit: 15,
      canAccessListening: false,
      canAccessReading: false,
      canAccessDialogue: false,
      canAccessTeachers: false,
      canAccessExam: false,
      label: "VIP 1 · HSK 1–2",
    };
  }

  // Selective 3-day limited trial (~5-10% of basic modules, HSK 1-2 only)
  if (isTrialCurrentlyActive(trialExpiresAt, vipTier, vipExpiresAt, isOwnerAdmin)) {
    return {
      rank: 0 as const,
      isTrial: true,
      maxHskLevel: TRIAL_LIMITS.allowedMaxHskLevel,
      lessonsLimit: TRIAL_LIMITS.lessonsPerLevel,
      canAccessListening: false,
      canAccessReading: false,
      canAccessDialogue: false,
      canAccessTeachers: false,
      canAccessExam: false,
      label: `Dùng thử ${TRIAL_DURATION_DAYS} ngày (Giới hạn ~${TRIAL_LIMITS.percentCap}%)`,
    };
  }

  return {
    rank: 0 as const,
    isTrial: false,
    maxHskLevel: 1 as HSKLevel,
    lessonsLimit: 3,
    canAccessListening: false,
    canAccessReading: false,
    canAccessDialogue: false,
    canAccessTeachers: false,
    canAccessExam: false,
    label: "Miễn phí · Hết hạn dùng thử",
  };
}

export function getRequiredPlanForSection(
  section: AppSection,
  selectedLevel: HSKLevel
): VipPlanDefinition | null {
  if (
    section === "profile" ||
    section === "admin" ||
    section === "pinyin" ||
    section === "roadmap"
  ) {
    return null;
  }
  if (selectedLevel >= 5) return VIP_PLAN_BY_ID.vip3;
  if (section === "teachers") return VIP_PLAN_BY_ID.vip3;
  if (
    section === "listening" ||
    section === "lookup" ||
    section === "dialogue" ||
    section === "exam"
  ) {
    return VIP_PLAN_BY_ID.vip2;
  }
  if (selectedLevel >= 3) return VIP_PLAN_BY_ID.vip2;
  if (selectedLevel === 2) return VIP_PLAN_BY_ID.vip1;
  return null;
}

export function isSectionUnlockedForVip(
  section: AppSection,
  selectedLevel: HSKLevel,
  vipTier?: VipTier | null,
  vipExpiresAt?: string | null,
  isOwnerAdmin = false,
  trialExpiresAt?: string | null
): {
  unlocked: boolean;
  requiredPlan: VipPlanDefinition | null;
  reasonVi?: string;
  isTrialAccess?: boolean;
  trialLessonsLimit?: number;
  trialPercentCap?: number;
} {
  const ent = getVipEntitlements(vipTier, vipExpiresAt, isOwnerAdmin, trialExpiresAt);
  if (
    ent.rank === 3 ||
    section === "profile" ||
    section === "admin" ||
    section === "pinyin" ||
    section === "roadmap"
  ) {
    return { unlocked: true, requiredPlan: null };
  }

  // Selective 3-day limited trial: only basic modules (HSK 1-2, ~5-10% cap)
  if (ent.isTrial) {
    if (section === "teachers") {
      return {
        unlocked: false,
        requiredPlan: VIP_PLAN_BY_ID.vip3,
        reasonVi:
          "Lớp học 1-1 với Giáo viên không nằm trong gói dùng thử 3 ngày. Mở khóa trọn bộ từ Gói VIP 3 (199.000₫ / 1 tháng · ~6.633₫/ngày).",
      };
    }
    if (section === "listening") {
      return {
        unlocked: false,
        requiredPlan: VIP_PLAN_BY_ID.vip2,
        reasonVi:
          "Luyện nghe chuyên sâu không mở trong gói dùng thử 3 ngày. Nâng cấp Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày) để mở khóa.",
      };
    }
    if (section === "lookup") {
      return {
        unlocked: false,
        requiredPlan: VIP_PLAN_BY_ID.vip2,
        reasonVi:
          "Tập đọc, Dịch đoạn văn & Tra cứu nâng cao mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày).",
      };
    }
    if (section === "dialogue") {
      return {
        unlocked: false,
        requiredPlan: VIP_PLAN_BY_ID.vip2,
        reasonVi:
          "Hội thoại giao tiếp theo tình huống mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày).",
      };
    }
    if (section === "exam") {
      return {
        unlocked: false,
        requiredPlan: VIP_PLAN_BY_ID.vip2,
        reasonVi:
          "Bộ đề Kiểm tra HSK đầy đủ mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày).",
      };
    }
    if (selectedLevel > TRIAL_LIMITS.allowedMaxHskLevel) {
      const plan = selectedLevel >= 5 ? VIP_PLAN_BY_ID.vip3 : VIP_PLAN_BY_ID.vip2;
      return {
        unlocked: false,
        requiredPlan: plan,
        reasonVi: `Gói dùng thử 3 ngày chỉ mở thử ~${TRIAL_LIMITS.percentCap}% nội dung HSK 1–2. Cấp HSK ${selectedLevel} cần ${plan.name} (${formatPlanBasePriceLabel(plan)}).`,
      };
    }
    return {
      unlocked: true,
      requiredPlan: null,
      isTrialAccess: true,
      trialLessonsLimit: TRIAL_LIMITS.lessonsPerLevel,
      trialPercentCap: TRIAL_LIMITS.percentCap,
    };
  }

  if (selectedLevel > ent.maxHskLevel) {
    const plan =
      selectedLevel >= 5
        ? VIP_PLAN_BY_ID.vip3
        : selectedLevel >= 3
          ? VIP_PLAN_BY_ID.vip2
          : VIP_PLAN_BY_ID.vip1;
    return {
      unlocked: false,
      requiredPlan: plan,
      reasonVi: `Cấp độ HSK ${selectedLevel} cần nâng cấp ${plan.name} (${formatPlanBasePriceLabel(plan)}) để mở khóa.`,
    };
  }

  if (section === "listening" && !ent.canAccessListening) {
    return {
      unlocked: false,
      requiredPlan: VIP_PLAN_BY_ID.vip2,
      reasonVi: "Tính năng Luyện nghe chuyên sâu mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày) trở lên.",
    };
  }

  if (section === "lookup" && !ent.canAccessReading) {
    return {
      unlocked: false,
      requiredPlan: VIP_PLAN_BY_ID.vip2,
      reasonVi:
        "Tính năng Tập đọc, Dịch đoạn văn & Tra cứu nâng cao mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày) trở lên.",
    };
  }

  if (section === "dialogue" && !ent.canAccessDialogue) {
    return {
      unlocked: false,
      requiredPlan: VIP_PLAN_BY_ID.vip2,
      reasonVi: "Tính năng Giao tiếp đối thoại mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày) trở lên.",
    };
  }

  if (section === "exam" && !ent.canAccessExam) {
    return {
      unlocked: false,
      requiredPlan: VIP_PLAN_BY_ID.vip2,
      reasonVi: "Bộ đề Kiểm tra HSK mở từ Gói VIP 2 (129.000₫ / 1 tháng · ~4.300₫/ngày) trở lên.",
    };
  }

  if (section === "teachers" && !ent.canAccessTeachers) {
    return {
      unlocked: false,
      requiredPlan: VIP_PLAN_BY_ID.vip3,
      reasonVi:
        "Phòng học 1-1 với Giáo viên đàm thoại trực tiếp mở ở Gói VIP 3 (199.000₫ / 1 tháng · ~6.633₫/ngày).",
    };
  }

  return { unlocked: true, requiredPlan: null };
}
