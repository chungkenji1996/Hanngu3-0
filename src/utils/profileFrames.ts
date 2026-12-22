import type { AchievementMilestoneTheme } from "./achievementThemes";

export interface ProfileFrameTier {
  tier: number;
  minLevel: number;
  maxLevel: number;
  title: string;
  frameName: string;
  sealChar: string;
  description: string;
  cardClass: string;
  topAccentBarClass: string;
  cornerBorderClass: string;
  avatarFrameClass: string;
  sealBadgeClass: string;
  tierPillClass: string;
  levelTextClass: string;
  xpBarClass: string;
  ornamentStyle: "minimal" | "bamboo" | "porcelain" | "imperial";
}

export const PROFILE_FRAME_TIERS: ProfileFrameTier[] = [
  {
    tier: 1,
    minLevel: 1,
    maxLevel: 2,
    title: "Tân sinh",
    frameName: "Khung Thanh Trúc",
    sealChar: "初",
    description: "Khung trúc thanh nhã với nền nhạt dịu mắt dành cho học viên mới.",
    cardClass:
      "bg-gradient-to-br from-[#EAF6F2] via-[#F3FAF7] to-[#E2F2EC] dark:from-[#0F201B] dark:via-[#0D1815] dark:to-[#13251F] border-2 border-teal-500/75 dark:border-teal-500/70 shadow-[0_14px_34px_-16px_rgba(20,184,166,0.22)]",
    topAccentBarClass:
      "bg-gradient-to-r from-teal-400 via-emerald-500 to-teal-400 dark:from-teal-600 dark:via-emerald-500 dark:to-teal-600",
    cornerBorderClass: "border-teal-500/70 dark:border-teal-400/70",
    avatarFrameClass:
      "border-2 border-teal-500 dark:border-teal-400 ring-2 ring-teal-200/80 dark:ring-teal-800/70 ring-offset-2 ring-offset-[#F3FAF7] dark:ring-offset-[#0D1815]",
    sealBadgeClass:
      "bg-teal-700 dark:bg-teal-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-teal-100/90 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 border-teal-400/80 dark:border-teal-600",
    levelTextClass: "text-teal-800 dark:text-teal-300",
    xpBarClass: "bg-gradient-to-r from-teal-600 to-emerald-500",
    ornamentStyle: "minimal",
  },
  {
    tier: 2,
    minLevel: 3,
    maxLevel: 5,
    title: "Môn sinh",
    frameName: "Khung Thanh Ngọc",
    sealChar: "学",
    description: "Khung nền ngọc nhạt cùng viền ngọc bích khi đạt Cấp 3 trở lên.",
    cardClass:
      "bg-gradient-to-br from-emerald-100/75 via-emerald-50/95 to-teal-100/70 dark:from-emerald-950/55 dark:via-[#0F1E18] dark:to-teal-950/45 border-2 border-emerald-500/85 dark:border-emerald-400/80 shadow-[0_14px_36px_-16px_rgba(16,185,129,0.26)]",
    topAccentBarClass: "bg-gradient-to-r from-emerald-400 via-teal-500 to-emerald-400",
    cornerBorderClass: "border-emerald-500/80 dark:border-emerald-400/75",
    avatarFrameClass:
      "border-2 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-200 dark:ring-emerald-800/70 ring-offset-2 ring-offset-emerald-50 dark:ring-offset-[#0F1E18]",
    sealBadgeClass:
      "bg-emerald-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 border-emerald-400 dark:border-emerald-600",
    levelTextClass: "text-emerald-700 dark:text-emerald-400",
    xpBarClass: "bg-gradient-to-r from-emerald-500 to-emerald-400",
    ornamentStyle: "bamboo",
  },
  {
    tier: 3,
    minLevel: 6,
    maxLevel: 9,
    title: "Tài tử Hán ngữ",
    frameName: "Khung Thanh Hoa",
    sealChar: "才",
    description: "Khung nền lam nhạt & gốm Thanh Hoa tinh tế từ Cấp 6.",
    cardClass:
      "bg-gradient-to-br from-sky-100/75 via-sky-50/95 to-cyan-100/70 dark:from-sky-950/55 dark:via-[#0F1A24] dark:to-cyan-950/45 border-2 border-sky-500/85 dark:border-sky-400/80 shadow-[0_14px_36px_-16px_rgba(2,132,199,0.26)]",
    topAccentBarClass: "bg-gradient-to-r from-sky-400 via-cyan-500 to-blue-500",
    cornerBorderClass: "border-sky-500/85 dark:border-sky-400/80",
    avatarFrameClass:
      "border-2 border-sky-500 dark:border-sky-400 ring-2 ring-sky-200 dark:ring-sky-800/70 ring-offset-2 ring-offset-sky-50 dark:ring-offset-[#0F1A24]",
    sealBadgeClass:
      "bg-sky-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-sky-100/90 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200 border-sky-400 dark:border-sky-600",
    levelTextClass: "text-sky-700 dark:text-sky-400",
    xpBarClass: "bg-gradient-to-r from-sky-500 to-cyan-500",
    ornamentStyle: "bamboo",
  },
  {
    tier: 4,
    minLevel: 10,
    maxLevel: 14,
    title: "Học giả",
    frameName: "Khung Mặc Lam",
    sealChar: "儒",
    description: "Khung nền chàm nhạt & viền Mặc Lam sang trọng ở Cấp 10.",
    cardClass:
      "bg-gradient-to-br from-indigo-100/75 via-indigo-50/95 to-blue-100/70 dark:from-indigo-950/55 dark:via-[#121629] dark:to-blue-950/45 border-2 border-indigo-500/85 dark:border-indigo-400/80 shadow-[0_16px_38px_-16px_rgba(79,70,229,0.26)]",
    topAccentBarClass: "bg-gradient-to-r from-indigo-500 via-blue-600 to-indigo-500",
    cornerBorderClass: "border-indigo-500 dark:border-indigo-400",
    avatarFrameClass:
      "border-2 border-indigo-500 dark:border-indigo-400 ring-3 ring-indigo-200 dark:ring-indigo-800/70 ring-offset-2 ring-offset-indigo-50 dark:ring-offset-[#121629]",
    sealBadgeClass:
      "bg-indigo-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-indigo-100/90 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border-indigo-400 dark:border-indigo-600",
    levelTextClass: "text-indigo-700 dark:text-indigo-300",
    xpBarClass: "bg-gradient-to-r from-indigo-600 to-sky-500",
    ornamentStyle: "porcelain",
  },
  {
    tier: 5,
    minLevel: 15,
    maxLevel: 19,
    title: "Học bá",
    frameName: "Khung Tử Đằng",
    sealChar: "霸",
    description: "Khung nền tím nhạt & viền kép Tử Đằng dành cho Cấp 15.",
    cardClass:
      "bg-gradient-to-br from-violet-100/80 via-violet-50/95 to-fuchsia-100/70 dark:from-violet-950/55 dark:via-[#171226] dark:to-fuchsia-950/45 border-2 border-violet-500/90 dark:border-violet-400/85 shadow-[0_16px_40px_-16px_rgba(124,58,237,0.28)]",
    topAccentBarClass: "bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500",
    cornerBorderClass: "border-violet-500 dark:border-violet-400",
    avatarFrameClass:
      "border-2 border-violet-500 dark:border-violet-400 ring-3 ring-violet-200 dark:ring-violet-800/70 ring-offset-2 ring-offset-violet-50 dark:ring-offset-[#171226]",
    sealBadgeClass:
      "bg-violet-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-violet-100/90 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200 border-violet-400 dark:border-violet-600",
    levelTextClass: "text-violet-700 dark:text-violet-300",
    xpBarClass: "bg-gradient-to-r from-violet-600 to-fuchsia-500",
    ornamentStyle: "porcelain",
  },
  {
    tier: 6,
    minLevel: 20,
    maxLevel: 26,
    title: "Học thần HSK",
    frameName: "Khung Chu Sa",
    sealChar: "神",
    description: "Khung nền hồng chu sa nhạt & viền sơn son từ Cấp 20.",
    cardClass:
      "bg-gradient-to-br from-rose-100/80 via-rose-50/95 to-amber-100/65 dark:from-rose-950/55 dark:via-[#221114] dark:to-amber-950/40 border-2 border-rose-500/90 dark:border-rose-400/85 shadow-[0_16px_42px_-16px_rgba(225,29,72,0.3)]",
    topAccentBarClass: "bg-gradient-to-r from-rose-500 via-red-600 to-amber-500",
    cornerBorderClass: "border-rose-500 dark:border-rose-400",
    avatarFrameClass:
      "border-2 border-rose-500 dark:border-rose-400 ring-3 ring-rose-200 dark:ring-rose-800/70 ring-offset-2 ring-offset-rose-50 dark:ring-offset-[#221114]",
    sealBadgeClass:
      "bg-rose-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-rose-100/90 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border-rose-400 dark:border-rose-600",
    levelTextClass: "text-rose-700 dark:text-rose-400",
    xpBarClass: "bg-gradient-to-r from-rose-600 to-amber-500",
    ornamentStyle: "porcelain",
  },
  {
    tier: 7,
    minLevel: 27,
    maxLevel: 34,
    title: "Tông sư Hán học",
    frameName: "Khung Hổ Phách",
    sealChar: "宗",
    description: "Khung nền hổ phách nhạt & viền đồng cổ từ Cấp 27.",
    cardClass:
      "bg-gradient-to-br from-amber-100/85 via-amber-50/95 to-orange-100/70 dark:from-amber-950/55 dark:via-[#21180D] dark:to-orange-950/45 border-2 border-amber-500/95 dark:border-amber-400/85 shadow-[0_18px_44px_-16px_rgba(217,119,6,0.3)]",
    topAccentBarClass: "bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-500",
    cornerBorderClass: "border-amber-500 dark:border-amber-400",
    avatarFrameClass:
      "border-2 border-amber-500 dark:border-amber-400 ring-3 ring-amber-200 dark:ring-amber-800/70 ring-offset-2 ring-offset-amber-50 dark:ring-offset-[#21180D]",
    sealBadgeClass:
      "bg-amber-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-amber-100/90 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border-amber-400 dark:border-amber-600",
    levelTextClass: "text-amber-800 dark:text-amber-400",
    xpBarClass: "bg-gradient-to-r from-amber-600 to-yellow-500",
    ornamentStyle: "imperial",
  },
  {
    tier: 8,
    minLevel: 35,
    maxLevel: 42,
    title: "Trạng nguyên HSK",
    frameName: "Khung Kim Ngọc",
    sealChar: "魁",
    description: "Khung nền kim ngọc song sắc & viền vàng ngọc từ Cấp 35.",
    cardClass:
      "bg-gradient-to-br from-amber-100/85 via-[#FFF8E6] to-emerald-100/75 dark:from-amber-950/55 dark:via-[#1C190F] dark:to-emerald-950/45 border-2 border-amber-500 dark:border-amber-400 shadow-[0_20px_48px_-16px_rgba(217,119,6,0.36)]",
    topAccentBarClass: "bg-gradient-to-r from-emerald-500 via-amber-400 to-emerald-500",
    cornerBorderClass: "border-amber-500 dark:border-amber-400",
    avatarFrameClass:
      "border-2 border-amber-500 dark:border-amber-400 ring-3 ring-emerald-400/70 dark:ring-emerald-500/60 ring-offset-2 ring-offset-amber-50 dark:ring-offset-[#1C190F]",
    sealBadgeClass:
      "bg-gradient-to-br from-amber-500 to-emerald-600 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-gradient-to-r from-amber-100 to-emerald-100 dark:from-amber-950/70 dark:to-emerald-950/70 text-amber-900 dark:text-amber-200 border-amber-400 dark:border-amber-500",
    levelTextClass: "text-amber-800 dark:text-amber-300",
    xpBarClass: "bg-gradient-to-r from-emerald-500 via-amber-500 to-yellow-400",
    ornamentStyle: "imperial",
  },
  {
    tier: 9,
    minLevel: 43,
    maxLevel: 50,
    title: "Thái đấu Hán ngữ",
    frameName: "Khung Chí Tôn",
    sealChar: "尊",
    description: "Khung nền hoàng kim ấm & viền Chí Tôn từ Cấp 43 đến Cấp 50.",
    cardClass:
      "bg-gradient-to-br from-rose-100/80 via-amber-50/95 to-yellow-100/85 dark:from-rose-950/55 dark:via-[#20160E] dark:to-amber-950/55 border-2 border-amber-500 dark:border-yellow-400 shadow-[0_22px_52px_-16px_rgba(245,158,11,0.42)]",
    topAccentBarClass: "bg-gradient-to-r from-rose-600 via-amber-400 to-rose-600",
    cornerBorderClass: "border-amber-500 dark:border-yellow-300",
    avatarFrameClass:
      "border-2 border-amber-500 dark:border-yellow-300 ring-4 ring-rose-400/75 dark:ring-rose-500/70 ring-offset-2 ring-offset-amber-50 dark:ring-offset-[#20160E]",
    sealBadgeClass:
      "bg-gradient-to-br from-rose-600 to-amber-500 text-white border-white dark:border-slate-900",
    tierPillClass:
      "bg-gradient-to-r from-rose-100 to-amber-100 dark:from-rose-950/70 dark:to-amber-950/70 text-rose-800 dark:text-amber-200 border-amber-400 dark:border-yellow-500",
    levelTextClass: "text-rose-700 dark:text-yellow-300",
    xpBarClass: "bg-gradient-to-r from-rose-600 via-amber-500 to-yellow-400",
    ornamentStyle: "imperial",
  },
];

export function getProfileFrameForLevel(level: number): {
  current: ProfileFrameTier;
  next: ProfileFrameTier | null;
} {
  const safeLevel = Math.max(1, Math.floor(level));
  let idx = 0;
  for (let i = 0; i < PROFILE_FRAME_TIERS.length; i++) {
    if (safeLevel >= PROFILE_FRAME_TIERS[i].minLevel) {
      idx = i;
    }
  }
  return {
    current: PROFILE_FRAME_TIERS[idx],
    next:
      idx < PROFILE_FRAME_TIERS.length - 1
        ? PROFILE_FRAME_TIERS[idx + 1]
        : null,
  };
}

type FrameSurfacePalette = Pick<
  AchievementMilestoneTheme,
  | "pageBgClass"
  | "headerBgClass"
  | "toolbarStripClass"
  | "levelBarBgClass"
  | "brandSealClass"
  | "moduleHeroClass"
  | "swatchBgClass"
  | "activeBorderClass"
  | "activeSoftClass"
  | "activeSolidClass"
  | "activeSolidSubtextClass"
  | "activeTabClass"
  | "hoverBorderClass"
  | "bannerClass"
  | "cardSurfaceClass"
  | "cardHighlightClass"
  | "badgeClass"
  | "accentTextClass"
  | "progressBarClass"
  | "chartBarActiveClass"
  | "chartBarDefaultClass"
  | "skillTileClass"
  | "kpiCardClasses"
  | "glowDotClass"
>;

const FRAME_SURFACE_PALETTES: Record<number, FrameSurfacePalette> = {
  1: {
    // Khung Ngọc Bích Thanh Nhẹ (Soft Fresh Sage & Jade Green)
    pageBgClass: "bg-[#F1F8F4] dark:bg-[#0D1A15]",
    headerBgClass:
      "bg-[#F7FCF9]/95 dark:bg-[#11221C]/95 border-b border-[#CBE5D7] dark:border-[#224438]",
    toolbarStripClass:
      "border-t border-[#D3EADC] dark:border-[#1E3D32] bg-[#E8F4ED]/90 dark:bg-[#0F1E19]/95",
    levelBarBgClass:
      "bg-[#F4FAF7]/95 dark:bg-[#11221C]/95 border-b border-[#CBE5D7] dark:border-[#224438]",
    brandSealClass:
      "bg-gradient-to-br from-[#34D399] to-[#059669] text-white border border-emerald-200/70 shadow-[0_6px_14px_-4px_rgba(16,185,129,0.36)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#F8FCFA] via-white to-[#E9F5EE] dark:from-[#13261F] dark:via-[#11201A] dark:to-[#152B23] border border-[#C7E3D4] dark:border-[#24493C] shadow-[0_16px_36px_-18px_rgba(16,185,129,0.2)]",
    swatchBgClass: "bg-gradient-to-r from-[#E6F5EC] via-[#34D399] to-[#0D9488]",
    activeBorderClass:
      "bg-emerald-50/90 dark:bg-[#153027] border-emerald-400 dark:border-emerald-400 ring-2 ring-emerald-200/90 dark:ring-emerald-400/50 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.32)]",
    activeSoftClass:
      "bg-teal-50/90 dark:bg-[#132C28] border-teal-400 dark:border-teal-400 ring-2 ring-teal-200/70 dark:ring-teal-400/45",
    activeSolidClass:
      "bg-[#10B981] dark:bg-[#059669] border-emerald-400 dark:border-emerald-400 ring-2 ring-emerald-200/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-emerald-50",
    activeTabClass:
      "bg-emerald-50 dark:bg-[#163329] border-emerald-400 dark:border-emerald-400 ring-1 ring-emerald-300/70 text-emerald-900 dark:text-emerald-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-emerald-400 dark:hover:border-emerald-400",
    bannerClass:
      "bg-gradient-to-r from-[#ECF8F1] via-[#F9FDFB] to-[#EAF9F6] dark:from-[#12251E] dark:via-[#10201A] dark:to-[#122926] border border-[#C7E3D4] dark:border-[#24493C] shadow-[0_14px_34px_-18px_rgba(16,185,129,0.18)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-[#F4FBF7]/95 via-white to-[#EDF9F5]/80 dark:from-[#13261F]/95 dark:via-[#10211B]/95 dark:to-[#122823]/95 border-2 border-emerald-300/70 dark:border-[#275142] shadow-[0_14px_34px_-18px_rgba(16,185,129,0.18)]",
    cardHighlightClass:
      "bg-gradient-to-br from-[#EFF9F3] via-white to-[#E7F5EE] dark:from-[#142922] dark:via-[#11221C] dark:to-[#152B24] border border-[#CBE5D7] dark:border-[#24493C]",
    badgeClass:
      "bg-emerald-100/85 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300/80 dark:border-emerald-400/40",
    accentTextClass: "text-emerald-700 dark:text-emerald-300",
    progressBarClass: "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-600",
    chartBarActiveClass: "bg-emerald-500 dark:bg-emerald-400",
    chartBarDefaultClass: "bg-teal-400/70 dark:bg-teal-600/65 group-hover:bg-emerald-500",
    skillTileClass:
      "bg-[#F3FAF6]/90 dark:bg-[#12241E]/90 hover:bg-white dark:hover:bg-[#183128] border border-[#CEE6D9] dark:border-[#224438] hover:border-emerald-400/70",
    kpiCardClasses: [
      "bg-gradient-to-br from-emerald-50/95 to-[#E3F3EA]/80 dark:from-[#132E24] dark:to-[#0F241D] border border-emerald-200/80 dark:border-emerald-500/30",
      "bg-gradient-to-br from-teal-50/95 to-[#E0F2EE]/80 dark:from-[#102E2C] dark:to-[#0D2322] border border-teal-200/80 dark:border-teal-500/30",
      "bg-gradient-to-br from-green-50/90 to-[#E8F4EA]/75 dark:from-[#163022] dark:to-[#10241A] border border-green-200/75 dark:border-green-500/25",
    ],
    glowDotClass: "from-emerald-300/25 to-teal-300/20",
  },
  2: {
    // Khung Thanh Ngọc (Emerald / Jade)
    pageBgClass: "bg-[#ECF9F2] dark:bg-[#0B1813]",
    headerBgClass:
      "bg-[#F6FCF9]/95 dark:bg-[#0F1F18]/95 border-b border-emerald-200/85 dark:border-emerald-900/60",
    toolbarStripClass:
      "border-t border-emerald-200/70 dark:border-emerald-900/50 bg-[#E4F5EC]/85 dark:bg-[#0E1B15]/90",
    levelBarBgClass:
      "bg-[#F3FBF7]/95 dark:bg-[#0F1F18]/95 border-b border-emerald-200/85 dark:border-emerald-900/60",
    brandSealClass:
      "bg-gradient-to-br from-emerald-600 to-teal-700 text-emerald-50 border border-emerald-900/30 shadow-[0_6px_14px_-4px_rgba(16,185,129,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#F6FDF9] via-white to-[#E6F8EE] dark:from-[#11221B] dark:via-[#0F1A16] dark:to-[#13261E] border border-emerald-300/80 dark:border-emerald-800/70 shadow-[0_16px_38px_-18px_rgba(16,185,129,0.22)]",
    swatchBgClass: "bg-gradient-to-r from-[#E6F7EE] via-emerald-400 to-teal-600",
    activeBorderClass:
      "bg-emerald-50/85 dark:bg-emerald-950/45 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-400/75 dark:ring-emerald-400/80 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.45)]",
    activeSoftClass:
      "bg-emerald-50/90 dark:bg-emerald-950/45 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-400/60 dark:ring-emerald-400/70",
    activeSolidClass:
      "bg-emerald-700 dark:bg-emerald-600 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-400/75 dark:ring-emerald-300/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-emerald-100",
    activeTabClass:
      "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-400 ring-1 ring-emerald-400/70 text-emerald-900 dark:text-emerald-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-emerald-400 dark:hover:border-emerald-500",
    bannerClass:
      "bg-gradient-to-r from-emerald-50 via-[#F4FBF8] to-teal-50/80 dark:from-emerald-950/60 dark:via-[#111C18] dark:to-teal-950/45 border border-emerald-300/90 dark:border-emerald-700/75 shadow-[0_14px_34px_-16px_rgba(16,185,129,0.26)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-emerald-100/65 via-[#F3FBF7] to-teal-50/90 dark:from-emerald-950/45 dark:via-[#101C18] dark:to-teal-950/35 border-2 border-emerald-400/80 dark:border-emerald-700/75 shadow-[0_16px_38px_-18px_rgba(16,185,129,0.24)]",
    cardHighlightClass:
      "bg-gradient-to-br from-emerald-50/95 via-[#F7FCFA] to-teal-50/75 dark:from-emerald-950/50 dark:via-[#121E19] dark:to-teal-950/35 border border-emerald-300/80 dark:border-emerald-700/65",
    badgeClass:
      "bg-emerald-100 dark:bg-emerald-900/65 text-emerald-800 dark:text-emerald-200 border-emerald-400/80 dark:border-emerald-600",
    accentTextClass: "text-emerald-700 dark:text-emerald-400",
    progressBarClass: "bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-400",
    chartBarActiveClass: "bg-emerald-600 dark:bg-emerald-400",
    chartBarDefaultClass: "bg-emerald-800/75 dark:bg-emerald-700/75 group-hover:bg-emerald-600",
    skillTileClass:
      "bg-emerald-50/65 dark:bg-emerald-950/35 hover:bg-white dark:hover:bg-emerald-950/60 border border-emerald-200/85 dark:border-emerald-800/65 hover:border-emerald-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-emerald-50/55 dark:from-amber-950/45 dark:to-emerald-950/30 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-emerald-50/95 to-teal-50/65 dark:from-emerald-950/50 dark:to-teal-950/35 border border-emerald-300/90 dark:border-emerald-700/70",
      "bg-gradient-to-br from-teal-50/95 to-cyan-50/60 dark:from-teal-950/50 dark:to-cyan-950/30 border border-teal-300/80 dark:border-teal-700/65",
    ],
    glowDotClass: "from-emerald-400/25 to-teal-400/15",
  },
  3: {
    // Khung Thanh Hoa (Sky / Cyan)
    pageBgClass: "bg-[#EDF6FC] dark:bg-[#0B141E]",
    headerBgClass:
      "bg-[#F6FAFE]/95 dark:bg-[#0F1925]/95 border-b border-sky-200/85 dark:border-sky-900/60",
    toolbarStripClass:
      "border-t border-sky-200/70 dark:border-sky-900/50 bg-[#E4F0FA]/85 dark:bg-[#0D1621]/90",
    levelBarBgClass:
      "bg-[#F3F9FD]/95 dark:bg-[#0F1925]/95 border-b border-sky-200/85 dark:border-sky-900/60",
    brandSealClass:
      "bg-gradient-to-br from-sky-600 to-cyan-700 text-sky-50 border border-sky-900/30 shadow-[0_6px_14px_-4px_rgba(2,132,199,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#F7FBFF] via-white to-[#E8F3FC] dark:from-[#101C29] dark:via-[#0F1721] dark:to-[#11202F] border border-sky-300/80 dark:border-sky-800/75 shadow-[0_18px_40px_-18px_rgba(2,132,199,0.24)]",
    swatchBgClass: "bg-gradient-to-r from-[#EBF4FC] via-sky-400 to-cyan-600",
    activeBorderClass:
      "bg-sky-50/85 dark:bg-sky-950/45 border-sky-500 dark:border-sky-400 ring-2 ring-sky-400/75 dark:ring-sky-400/80 shadow-[0_6px_18px_-6px_rgba(14,165,233,0.45)]",
    activeSoftClass:
      "bg-sky-50/90 dark:bg-sky-950/45 border-sky-500 dark:border-sky-400 ring-2 ring-sky-400/60 dark:ring-sky-400/70",
    activeSolidClass:
      "bg-sky-700 dark:bg-sky-600 border-sky-500 dark:border-sky-400 ring-2 ring-sky-400/75 dark:ring-sky-300/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-sky-100",
    activeTabClass:
      "bg-sky-50 dark:bg-sky-950/60 border-sky-500 dark:border-sky-400 ring-1 ring-sky-400/70 text-sky-900 dark:text-sky-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-sky-400 dark:hover:border-sky-500",
    bannerClass:
      "bg-gradient-to-r from-sky-50 via-[#F7FAFE] to-cyan-50/80 dark:from-sky-950/65 dark:via-[#101824] dark:to-cyan-950/45 border border-sky-300/90 dark:border-sky-700/75 shadow-[0_14px_34px_-16px_rgba(14,165,233,0.28)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-sky-100/70 via-[#F2F8FE] to-cyan-50/80 dark:from-sky-950/45 dark:via-[#101824] dark:to-cyan-950/40 border-2 border-sky-400/85 dark:border-sky-700/75 shadow-[0_18px_40px_-18px_rgba(2,132,199,0.26)]",
    cardHighlightClass:
      "bg-gradient-to-br from-sky-50/95 via-[#F7FBFF] to-cyan-50/70 dark:from-sky-950/50 dark:to-cyan-950/35 border border-sky-300/80 dark:border-sky-700/70",
    badgeClass:
      "bg-sky-100 dark:bg-sky-900/65 text-sky-800 dark:text-sky-200 border-sky-400 dark:border-sky-600",
    accentTextClass: "text-sky-700 dark:text-sky-400",
    progressBarClass: "bg-gradient-to-r from-sky-500 via-cyan-500 to-blue-500",
    chartBarActiveClass: "bg-sky-600 dark:bg-sky-400",
    chartBarDefaultClass: "bg-sky-800/75 dark:bg-sky-600/75 group-hover:bg-sky-600",
    skillTileClass:
      "bg-sky-50/65 dark:bg-sky-950/35 hover:bg-white dark:hover:bg-sky-950/60 border border-sky-200/85 dark:border-sky-800/65 hover:border-sky-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-sky-50/50 dark:from-amber-950/45 dark:to-sky-950/30 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-sky-50/95 to-cyan-50/65 dark:from-sky-950/50 dark:to-cyan-950/35 border border-sky-300/90 dark:border-sky-700/75",
      "bg-gradient-to-br from-cyan-50/95 to-teal-50/60 dark:from-cyan-950/50 dark:to-teal-950/35 border border-cyan-300/85 dark:border-cyan-700/70",
    ],
    glowDotClass: "from-sky-400/30 to-cyan-400/15",
  },
  4: {
    // Khung Mặc Lam (Indigo / Blue)
    pageBgClass: "bg-[#EFF2FC] dark:bg-[#0E1222]",
    headerBgClass:
      "bg-[#F7F9FE]/95 dark:bg-[#13172B]/95 border-b border-indigo-200/85 dark:border-indigo-900/60",
    toolbarStripClass:
      "border-t border-indigo-200/70 dark:border-indigo-900/50 bg-[#E6EBF9]/85 dark:bg-[#111526]/90",
    levelBarBgClass:
      "bg-[#F4F6FD]/95 dark:bg-[#13172B]/95 border-b border-indigo-200/85 dark:border-indigo-900/60",
    brandSealClass:
      "bg-gradient-to-br from-indigo-600 to-blue-700 text-indigo-50 border border-indigo-900/30 shadow-[0_6px_14px_-4px_rgba(79,70,229,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#F7F8FF] via-white to-[#EAEFFD] dark:from-[#141930] dark:via-[#111526] dark:to-[#131A31] border border-indigo-300/80 dark:border-indigo-800/75 shadow-[0_18px_40px_-18px_rgba(79,70,229,0.24)]",
    swatchBgClass: "bg-gradient-to-r from-[#ECEFFD] via-indigo-500 to-blue-700",
    activeBorderClass:
      "bg-indigo-50/85 dark:bg-indigo-950/45 border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-400/75 dark:ring-indigo-400/80 shadow-[0_6px_18px_-6px_rgba(99,102,241,0.45)]",
    activeSoftClass:
      "bg-indigo-50/90 dark:bg-indigo-950/45 border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-400/60 dark:ring-indigo-400/70",
    activeSolidClass:
      "bg-indigo-700 dark:bg-indigo-600 border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-400/75 dark:ring-indigo-300/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-indigo-100",
    activeTabClass:
      "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 dark:border-indigo-400 ring-1 ring-indigo-400/70 text-indigo-900 dark:text-indigo-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-indigo-400 dark:hover:border-indigo-500",
    bannerClass:
      "bg-gradient-to-r from-indigo-50 via-[#F7F9FE] to-blue-50/80 dark:from-indigo-950/65 dark:via-[#131728] dark:to-blue-950/45 border border-indigo-300/90 dark:border-indigo-700/75 shadow-[0_14px_34px_-16px_rgba(79,70,229,0.28)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-indigo-100/70 via-[#F3F5FE] to-blue-50/80 dark:from-indigo-950/45 dark:via-[#121629] dark:to-blue-950/40 border-2 border-indigo-400/85 dark:border-indigo-700/75 shadow-[0_18px_40px_-18px_rgba(79,70,229,0.26)]",
    cardHighlightClass:
      "bg-gradient-to-br from-indigo-50/95 via-[#F7F8FE] to-blue-50/70 dark:from-indigo-950/50 dark:to-blue-950/35 border border-indigo-300/80 dark:border-indigo-700/70",
    badgeClass:
      "bg-indigo-100 dark:bg-indigo-900/65 text-indigo-800 dark:text-indigo-200 border-indigo-400 dark:border-indigo-600",
    accentTextClass: "text-indigo-700 dark:text-indigo-300",
    progressBarClass: "bg-gradient-to-r from-indigo-600 via-blue-500 to-sky-500",
    chartBarActiveClass: "bg-indigo-600 dark:bg-indigo-400",
    chartBarDefaultClass: "bg-indigo-800/75 dark:bg-indigo-600/75 group-hover:bg-indigo-600",
    skillTileClass:
      "bg-indigo-50/65 dark:bg-indigo-950/35 hover:bg-white dark:hover:bg-indigo-950/60 border border-indigo-200/85 dark:border-indigo-800/65 hover:border-indigo-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-indigo-50/50 dark:from-amber-950/45 dark:to-indigo-950/30 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-indigo-50/95 to-blue-50/65 dark:from-indigo-950/50 dark:to-blue-950/35 border border-indigo-300/90 dark:border-indigo-700/75",
      "bg-gradient-to-br from-sky-50/95 to-indigo-50/60 dark:from-sky-950/50 dark:to-indigo-950/35 border border-sky-300/85 dark:border-sky-700/70",
    ],
    glowDotClass: "from-indigo-400/30 to-blue-400/15",
  },
  5: {
    // Khung Tử Đằng (Violet / Fuchsia)
    pageBgClass: "bg-[#F5EFFC] dark:bg-[#140E1E]",
    headerBgClass:
      "bg-[#FAF7FE]/95 dark:bg-[#191326]/95 border-b border-violet-200/85 dark:border-violet-900/60",
    toolbarStripClass:
      "border-t border-violet-200/70 dark:border-violet-900/50 bg-[#EEE6F8]/85 dark:bg-[#161022]/90",
    levelBarBgClass:
      "bg-[#F8F4FD]/95 dark:bg-[#191326]/95 border-b border-violet-200/85 dark:border-violet-900/60",
    brandSealClass:
      "bg-gradient-to-br from-violet-600 to-fuchsia-700 text-violet-50 border border-violet-900/30 shadow-[0_6px_14px_-4px_rgba(124,58,237,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FAF7FE] via-white to-[#EFEAF9] dark:from-[#1B1528] dark:via-[#161220] dark:to-[#1C1429] border border-violet-300/85 dark:border-violet-700/75 shadow-[0_18px_42px_-18px_rgba(124,58,237,0.28)]",
    swatchBgClass: "bg-gradient-to-r from-[#F3ECF9] via-violet-500 to-fuchsia-600",
    activeBorderClass:
      "bg-violet-50/85 dark:bg-violet-950/45 border-violet-500 dark:border-violet-400 ring-2 ring-violet-400/75 dark:ring-violet-400/80 shadow-[0_6px_18px_-6px_rgba(139,92,246,0.45)]",
    activeSoftClass:
      "bg-violet-50/90 dark:bg-violet-950/45 border-violet-500 dark:border-violet-400 ring-2 ring-violet-400/60 dark:ring-violet-400/70",
    activeSolidClass:
      "bg-violet-700 dark:bg-violet-600 border-violet-500 dark:border-violet-400 ring-2 ring-violet-400/75 dark:ring-violet-300/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-violet-100",
    activeTabClass:
      "bg-violet-50 dark:bg-violet-950/60 border-violet-500 dark:border-violet-400 ring-1 ring-violet-400/70 text-violet-900 dark:text-violet-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-violet-400 dark:hover:border-violet-500",
    bannerClass:
      "bg-gradient-to-r from-violet-50 via-[#FAF7FE] to-fuchsia-50/75 dark:from-violet-950/65 dark:via-[#171222] dark:to-fuchsia-950/45 border border-violet-300/90 dark:border-violet-600/80 shadow-[0_14px_34px_-16px_rgba(124,58,237,0.32)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-violet-100/75 via-[#F7F3FE] to-fuchsia-50/75 dark:from-violet-950/45 dark:via-[#171226] dark:to-fuchsia-950/40 border-2 border-violet-400/85 dark:border-violet-700/75 shadow-[0_18px_42px_-18px_rgba(124,58,237,0.28)]",
    cardHighlightClass:
      "bg-gradient-to-br from-violet-50/95 via-[#FAF7FE] to-fuchsia-50/60 dark:from-violet-950/55 dark:to-fuchsia-950/35 border border-violet-300/85 dark:border-violet-700/75",
    badgeClass:
      "bg-violet-100 dark:bg-violet-900/65 text-violet-800 dark:text-violet-200 border-violet-400 dark:border-violet-600",
    accentTextClass: "text-violet-700 dark:text-violet-300",
    progressBarClass: "bg-gradient-to-r from-violet-600 via-purple-500 to-fuchsia-500",
    chartBarActiveClass: "bg-violet-600 dark:bg-violet-400",
    chartBarDefaultClass: "bg-violet-800/75 dark:bg-violet-600/75 group-hover:bg-violet-600",
    skillTileClass:
      "bg-violet-50/65 dark:bg-violet-950/35 hover:bg-white dark:hover:bg-violet-950/60 border border-violet-200/85 dark:border-violet-800/65 hover:border-violet-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-violet-50/50 dark:from-amber-950/45 dark:to-violet-950/35 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-violet-50/95 to-fuchsia-50/60 dark:from-violet-950/50 dark:to-fuchsia-950/35 border border-violet-300/90 dark:border-violet-700/75",
      "bg-gradient-to-br from-indigo-50/95 to-violet-50/60 dark:from-indigo-950/50 dark:to-violet-950/35 border border-indigo-300/85 dark:border-indigo-700/70",
    ],
    glowDotClass: "from-violet-400/30 to-fuchsia-400/15",
  },
  6: {
    // Khung Chu Sa (Rose / Cinnabar)
    pageBgClass: "bg-[#FDF1F3] dark:bg-[#1C0E11]",
    headerBgClass:
      "bg-[#FFF8F9]/95 dark:bg-[#221215]/95 border-b border-rose-200/90 dark:border-rose-900/65",
    toolbarStripClass:
      "border-t border-rose-200/75 dark:border-rose-900/50 bg-[#F9E7EA]/85 dark:bg-[#1D1013]/90",
    levelBarBgClass:
      "bg-[#FEF5F6]/95 dark:bg-[#221215]/95 border-b border-rose-200/90 dark:border-rose-900/65",
    brandSealClass:
      "bg-gradient-to-br from-rose-600 to-red-700 text-rose-50 border border-rose-900/30 shadow-[0_6px_16px_-4px_rgba(225,29,72,0.48)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FFF8F9] via-white to-[#FBEBEE] dark:from-[#241216] dark:via-[#1B1012] dark:to-[#241614] border border-rose-300/85 dark:border-rose-700/75 shadow-[0_20px_46px_-18px_rgba(225,29,72,0.28)]",
    swatchBgClass: "bg-gradient-to-r from-[#FBE9EC] via-rose-500 to-amber-500",
    activeBorderClass:
      "bg-rose-50/85 dark:bg-rose-950/45 border-rose-500 dark:border-rose-400 ring-2 ring-rose-400/75 dark:ring-rose-400/80 shadow-[0_6px_18px_-6px_rgba(244,63,94,0.45)]",
    activeSoftClass:
      "bg-rose-50/90 dark:bg-rose-950/45 border-rose-500 dark:border-rose-400 ring-2 ring-rose-400/60 dark:ring-rose-400/70",
    activeSolidClass:
      "bg-rose-700 dark:bg-rose-600 border-rose-500 dark:border-rose-400 ring-2 ring-rose-400/75 dark:ring-rose-300/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-rose-100",
    activeTabClass:
      "bg-rose-50 dark:bg-rose-950/60 border-rose-500 dark:border-rose-400 ring-1 ring-rose-400/70 text-rose-900 dark:text-rose-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-rose-400 dark:hover:border-rose-500",
    bannerClass:
      "bg-gradient-to-r from-rose-50 via-[#FFF8F9] to-amber-50/75 dark:from-rose-950/65 dark:via-[#201215] dark:to-amber-950/40 border border-rose-300/95 dark:border-rose-600/80 shadow-[0_16px_38px_-16px_rgba(225,29,72,0.32)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-rose-100/75 via-[#FFF4F6] to-amber-50/70 dark:from-rose-950/45 dark:via-[#221114] dark:to-amber-950/35 border-2 border-rose-400/85 dark:border-rose-700/75 shadow-[0_20px_46px_-18px_rgba(225,29,72,0.3)]",
    cardHighlightClass:
      "bg-gradient-to-br from-rose-50/95 via-[#FFF7F8] to-amber-50/60 dark:from-rose-950/50 dark:to-amber-950/35 border border-rose-300/85 dark:border-rose-700/75",
    badgeClass:
      "bg-rose-100 dark:bg-rose-900/65 text-rose-800 dark:text-rose-200 border-rose-400 dark:border-rose-600",
    accentTextClass: "text-rose-700 dark:text-rose-400",
    progressBarClass: "bg-gradient-to-r from-rose-600 via-red-500 to-amber-500",
    chartBarActiveClass: "bg-rose-600 dark:bg-rose-400",
    chartBarDefaultClass: "bg-rose-800/75 dark:bg-rose-600/75 group-hover:bg-rose-600",
    skillTileClass:
      "bg-rose-50/65 dark:bg-rose-950/35 hover:bg-white dark:hover:bg-rose-950/60 border border-rose-200/85 dark:border-rose-800/65 hover:border-rose-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-orange-50/65 dark:from-amber-950/45 dark:to-orange-950/30 border border-amber-300/85 dark:border-amber-700/70",
      "bg-gradient-to-br from-rose-50/95 to-pink-50/65 dark:from-rose-950/50 dark:to-pink-950/35 border border-rose-300/90 dark:border-rose-700/75",
      "bg-gradient-to-br from-orange-50/95 to-rose-50/65 dark:from-orange-950/45 dark:to-rose-950/30 border border-orange-300/85 dark:border-orange-700/70",
    ],
    glowDotClass: "from-rose-400/30 to-amber-400/20",
  },
  7: {
    // Khung Hổ Phách (Amber / Bronze)
    pageBgClass: "bg-[#FDF5EA] dark:bg-[#1B140B]",
    headerBgClass:
      "bg-[#FFFBF4]/95 dark:bg-[#22190E]/95 border-b border-amber-200/90 dark:border-amber-800/65",
    toolbarStripClass:
      "border-t border-amber-200/75 dark:border-amber-800/50 bg-[#F9ECD9]/85 dark:bg-[#1D150B]/90",
    levelBarBgClass:
      "bg-[#FEF8EE]/95 dark:bg-[#22190E]/95 border-b border-amber-200/90 dark:border-amber-800/65",
    brandSealClass:
      "bg-gradient-to-br from-amber-600 to-orange-700 text-amber-50 border border-amber-900/30 shadow-[0_6px_16px_-4px_rgba(217,119,6,0.48)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FFFAF0] via-white to-[#FAEDD8] dark:from-[#241A0E] dark:via-[#1A140C] dark:to-[#24180D] border border-amber-300/85 dark:border-amber-700/75 shadow-[0_20px_46px_-18px_rgba(217,119,6,0.28)]",
    swatchBgClass: "bg-gradient-to-r from-[#FBEED9] via-amber-500 to-orange-600",
    activeBorderClass:
      "bg-amber-50/85 dark:bg-amber-950/45 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/75 dark:ring-amber-400/80 shadow-[0_6px_18px_-6px_rgba(245,158,11,0.45)]",
    activeSoftClass:
      "bg-amber-50/90 dark:bg-amber-950/45 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/60 dark:ring-amber-400/70",
    activeSolidClass:
      "bg-amber-700 dark:bg-amber-600 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/75 dark:ring-amber-300/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-amber-100",
    activeTabClass:
      "bg-amber-50 dark:bg-amber-950/60 border-amber-500 dark:border-amber-400 ring-1 ring-amber-400/70 text-amber-900 dark:text-amber-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-amber-400 dark:hover:border-amber-500",
    bannerClass:
      "bg-gradient-to-r from-amber-50 via-[#FFFAF0] to-orange-50/75 dark:from-amber-950/65 dark:via-[#1F170D] dark:to-orange-950/45 border border-amber-300/95 dark:border-amber-600/80 shadow-[0_16px_38px_-16px_rgba(217,119,6,0.32)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-amber-100/80 via-[#FFF8EC] to-orange-50/75 dark:from-amber-950/50 dark:via-[#21180D] dark:to-orange-950/40 border-2 border-amber-400/90 dark:border-amber-700/75 shadow-[0_18px_44px_-16px_rgba(217,119,6,0.3)]",
    cardHighlightClass:
      "bg-gradient-to-br from-amber-50/95 via-[#FFF9EE] to-orange-50/65 dark:from-amber-950/55 dark:to-orange-950/35 border border-amber-300/85 dark:border-amber-700/75",
    badgeClass:
      "bg-amber-100 dark:bg-amber-900/65 text-amber-900 dark:text-amber-200 border-amber-400 dark:border-amber-600",
    accentTextClass: "text-amber-800 dark:text-amber-400",
    progressBarClass: "bg-gradient-to-r from-amber-600 via-orange-500 to-yellow-500",
    chartBarActiveClass: "bg-amber-600 dark:bg-amber-400",
    chartBarDefaultClass: "bg-amber-800/75 dark:bg-amber-600/75 group-hover:bg-amber-600",
    skillTileClass:
      "bg-amber-50/65 dark:bg-amber-950/35 hover:bg-white dark:hover:bg-amber-950/60 border border-amber-200/85 dark:border-amber-800/65 hover:border-amber-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-100/85 to-yellow-50/75 dark:from-amber-950/50 dark:to-yellow-950/30 border border-amber-300/85 dark:border-amber-700/70",
      "bg-gradient-to-br from-orange-50/95 to-amber-50/75 dark:from-orange-950/50 dark:to-amber-950/35 border border-orange-300/85 dark:border-orange-700/70",
      "bg-gradient-to-br from-yellow-50/95 to-amber-50/75 dark:from-yellow-950/45 dark:to-amber-950/30 border border-yellow-300/85 dark:border-yellow-700/70",
    ],
    glowDotClass: "from-amber-400/30 to-orange-400/20",
  },
  8: {
    // Khung Kim Ngọc (Gold & Jade)
    pageBgClass: "bg-[#FBF8EC] dark:bg-[#17150B]",
    headerBgClass:
      "bg-[#FFFDF5]/95 dark:bg-[#1E1A0E]/95 border-b border-amber-300/85 dark:border-amber-700/70",
    toolbarStripClass:
      "border-t border-amber-200/80 dark:border-amber-800/50 bg-[#F5EED8]/85 dark:bg-[#1A170C]/90",
    levelBarBgClass:
      "bg-[#FDF9ED]/95 dark:bg-[#1E1A0E]/95 border-b border-amber-300/85 dark:border-amber-700/70",
    brandSealClass:
      "bg-gradient-to-br from-amber-500 to-emerald-600 text-amber-50 border border-amber-300/60 shadow-[0_8px_18px_-4px_rgba(217,119,6,0.5)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FFF9E6] via-white to-[#ECF8F1] dark:from-[#211D10] dark:via-[#18160D] dark:to-[#121E18] border-2 border-amber-400/85 dark:border-amber-500/75 shadow-[0_20px_48px_-18px_rgba(217,119,6,0.34)]",
    swatchBgClass: "bg-gradient-to-r from-[#FDF2D0] via-amber-400 to-emerald-500",
    activeBorderClass:
      "bg-amber-50/90 dark:bg-amber-950/50 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/80 dark:ring-amber-300/80 shadow-[0_8px_20px_-6px_rgba(245,158,11,0.5)]",
    activeSoftClass:
      "bg-amber-50/95 dark:bg-amber-950/50 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/70 dark:ring-amber-300/75",
    activeSolidClass:
      "bg-gradient-to-r from-amber-600 to-emerald-600 border-amber-400 dark:border-amber-300 ring-2 ring-amber-400/80 dark:ring-amber-300/85 text-white shadow-sm",
    activeSolidSubtextClass: "text-amber-100",
    activeTabClass:
      "bg-amber-50 dark:bg-amber-950/60 border-amber-500 dark:border-amber-300 ring-1 ring-amber-400/75 text-amber-950 dark:text-amber-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-amber-500 dark:hover:border-amber-300",
    bannerClass:
      "bg-gradient-to-r from-amber-100/85 via-[#FFFBF0] to-emerald-50/80 dark:from-amber-950/65 dark:via-[#1C190E] dark:to-emerald-950/50 border-2 border-amber-400 dark:border-amber-500/80 shadow-[0_18px_42px_-16px_rgba(217,119,6,0.38)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-amber-100/80 via-[#FFF8E6] to-emerald-100/70 dark:from-amber-950/50 dark:via-[#1C190F] dark:to-emerald-950/40 border-2 border-amber-400/90 dark:border-amber-500/75 shadow-[0_20px_48px_-16px_rgba(217,119,6,0.36)]",
    cardHighlightClass:
      "bg-gradient-to-br from-amber-50 via-[#FFFBF0] to-emerald-50/70 dark:from-amber-950/55 dark:to-emerald-950/35 border border-amber-400/85 dark:border-amber-500/70",
    badgeClass:
      "bg-gradient-to-r from-amber-100 to-emerald-100 dark:from-amber-900/75 dark:to-emerald-900/55 text-amber-900 dark:text-amber-200 border-amber-400 dark:border-amber-500",
    accentTextClass: "text-amber-800 dark:text-amber-300",
    progressBarClass: "bg-gradient-to-r from-emerald-500 via-amber-500 to-yellow-400",
    chartBarActiveClass: "bg-amber-600 dark:bg-amber-400",
    chartBarDefaultClass: "bg-amber-700/80 dark:bg-amber-500/75 group-hover:bg-amber-600",
    skillTileClass:
      "bg-gradient-to-br from-amber-50/70 to-emerald-50/50 dark:from-amber-950/35 dark:to-emerald-950/30 hover:from-white hover:to-amber-50 dark:hover:from-amber-950/55 border border-amber-300/85 dark:border-amber-700/70 hover:border-amber-500",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-100/85 to-yellow-50/80 dark:from-amber-950/55 dark:to-yellow-950/30 border border-amber-400/85 dark:border-amber-600/75",
      "bg-gradient-to-br from-emerald-50/95 to-amber-50/75 dark:from-emerald-950/50 dark:to-amber-950/35 border border-emerald-400/80 dark:border-emerald-600/70",
      "bg-gradient-to-br from-teal-50/90 to-amber-50/75 dark:from-teal-950/45 dark:to-amber-950/30 border border-amber-300/85 dark:border-amber-600/70",
    ],
    glowDotClass: "from-amber-400/35 to-emerald-400/20",
  },
  9: {
    // Khung Chí Tôn (Imperial Rose & Gold)
    pageBgClass: "bg-[#FCF3EC] dark:bg-[#1A110C]",
    headerBgClass:
      "bg-[#FFF9F4]/95 dark:bg-[#221610]/95 border-b border-amber-300/90 dark:border-yellow-700/70",
    toolbarStripClass:
      "border-t border-amber-300/70 dark:border-amber-800/50 bg-[#F7E9DB]/85 dark:bg-[#1C120D]/90",
    levelBarBgClass:
      "bg-[#FEF6EE]/95 dark:bg-[#221610]/95 border-b border-amber-300/90 dark:border-yellow-700/70",
    brandSealClass:
      "bg-gradient-to-br from-rose-600 via-amber-500 to-yellow-500 text-amber-50 border border-amber-300/60 shadow-[0_8px_18px_-4px_rgba(245,158,11,0.55)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FFF6F0] via-[#FFFDF7] to-[#FEF5DC] dark:from-[#251610] dark:via-[#1C140E] dark:to-[#241B0E] border-2 border-amber-400/95 dark:border-yellow-500/80 shadow-[0_22px_52px_-18px_rgba(245,158,11,0.4)]",
    swatchBgClass: "bg-gradient-to-r from-[#FCE8E0] via-rose-500 to-amber-500",
    activeBorderClass:
      "bg-amber-50/90 dark:bg-amber-950/50 border-yellow-500 dark:border-yellow-300 ring-2 ring-yellow-400/85 dark:ring-yellow-300/85 shadow-[0_8px_22px_-6px_rgba(234,179,8,0.55)]",
    activeSoftClass:
      "bg-amber-50/95 dark:bg-amber-950/50 border-yellow-500 dark:border-yellow-300 ring-2 ring-yellow-400/70 dark:ring-yellow-300/75",
    activeSolidClass:
      "bg-gradient-to-r from-rose-600 to-amber-500 border-yellow-400 dark:border-yellow-300 ring-2 ring-yellow-400/85 dark:ring-yellow-300/85 text-white shadow-sm",
    activeSolidSubtextClass: "text-amber-100",
    activeTabClass:
      "bg-amber-50 dark:bg-amber-950/60 border-yellow-500 dark:border-yellow-300 ring-1 ring-yellow-400/75 text-rose-900 dark:text-yellow-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-yellow-500 dark:hover:border-yellow-300",
    bannerClass:
      "bg-gradient-to-r from-rose-100/75 via-[#FFFBF0] to-amber-100/80 dark:from-rose-950/60 dark:via-[#1F150E] dark:to-amber-950/55 border-2 border-amber-400 dark:border-yellow-500/85 shadow-[0_18px_44px_-16px_rgba(245,158,11,0.42)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-rose-100/80 via-amber-50/95 to-yellow-100/80 dark:from-rose-950/50 dark:via-[#20160E] dark:to-amber-950/50 border-2 border-amber-500/90 dark:border-yellow-400/80 shadow-[0_22px_52px_-16px_rgba(245,158,11,0.42)]",
    cardHighlightClass:
      "bg-gradient-to-br from-rose-50/85 via-amber-50/95 to-yellow-50/85 dark:from-rose-950/50 dark:to-amber-950/45 border border-amber-400/90 dark:border-yellow-500/75",
    badgeClass:
      "bg-gradient-to-r from-rose-100 to-amber-100 dark:from-rose-950/75 dark:to-amber-950/75 text-rose-800 dark:text-amber-200 border-amber-400 dark:border-yellow-500",
    accentTextClass: "text-rose-700 dark:text-yellow-300",
    progressBarClass: "bg-gradient-to-r from-rose-600 via-amber-500 to-yellow-400",
    chartBarActiveClass: "bg-rose-600 dark:bg-yellow-400",
    chartBarDefaultClass: "bg-amber-700/80 dark:bg-amber-500/75 group-hover:bg-rose-600",
    skillTileClass:
      "bg-gradient-to-br from-rose-50/70 to-amber-50/65 dark:from-rose-950/35 dark:to-amber-950/35 hover:from-white hover:to-amber-50 dark:hover:from-amber-950/55 border border-amber-300/85 dark:border-amber-700/70 hover:border-amber-500",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-100/85 to-yellow-50/80 dark:from-amber-950/55 dark:to-yellow-950/30 border border-amber-400/85 dark:border-amber-600/75",
      "bg-gradient-to-br from-rose-100/80 to-amber-50/80 dark:from-rose-950/50 dark:to-amber-950/35 border border-rose-300/85 dark:border-rose-600/70",
      "bg-gradient-to-br from-yellow-50/95 to-amber-50/80 dark:from-yellow-950/45 dark:to-amber-950/30 border border-amber-300/85 dark:border-amber-600/70",
    ],
    glowDotClass: "from-rose-400/30 to-amber-400/25",
  },
};

export function buildThemeFromProfileFrame(
  frame: ProfileFrameTier,
  milestoneTheme: AchievementMilestoneTheme,
  useFrameColors: boolean
): AchievementMilestoneTheme {
  const framePalette =
    FRAME_SURFACE_PALETTES[frame.tier] || FRAME_SURFACE_PALETTES[1];

  if (useFrameColors) {
    return {
      ...milestoneTheme,
      ...framePalette,
    };
  }

  // Even when a custom milestone calligraphy theme is chosen, keep page & card backgrounds
  // synchronized with the active Profile Frame as requested.
  return {
    ...milestoneTheme,
    pageBgClass: framePalette.pageBgClass,
    headerBgClass: framePalette.headerBgClass,
    toolbarStripClass: framePalette.toolbarStripClass,
    levelBarBgClass: framePalette.levelBarBgClass,
    moduleHeroClass: framePalette.moduleHeroClass,
    cardSurfaceClass: framePalette.cardSurfaceClass,
    cardHighlightClass: framePalette.cardHighlightClass,
    bannerClass: framePalette.bannerClass,
  };
}
