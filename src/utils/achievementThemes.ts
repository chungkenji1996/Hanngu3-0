import { createContext, useContext } from "react";
import type { HSKLevel } from "../types/hsk";
import { getUserStorageItem, setUserStorageItem } from "./userStorage";

export interface AchievementMilestoneTheme {
  id: string;
  tier: number; // 0..5
  name: string;
  calligraphyTitle: string;
  subtitle: string;
  sealChar: string;
  requirementLabel: string;
  minXp: number;
  minUnits: number;
  minHskLevel: HSKLevel;
  // Global app transformation tokens (Page, Header, Toolbar, LevelBar, Modules)
  pageBgClass: string;
  headerBgClass: string;
  toolbarStripClass: string;
  levelBarBgClass: string;
  brandSealClass: string;
  moduleHeroClass: string;
  swatchBgClass: string;
  // Active / Selected interactive item border & highlight tokens ("viền này")
  activeBorderClass: string;
  activeSoftClass: string;
  activeSolidClass: string;
  activeSolidSubtextClass: string;
  activeTabClass: string;
  hoverBorderClass: string;
  // Shared visual tokens for Overview, Progress/Achievements & Sub-sections
  bannerClass: string;
  cardSurfaceClass: string;
  cardHighlightClass: string;
  badgeClass: string;
  accentTextClass: string;
  progressBarClass: string;
  chartBarActiveClass: string;
  chartBarDefaultClass: string;
  skillTileClass: string;
  kpiCardClasses: [string, string, string];
  glowDotClass: string;
}

export const ACHIEVEMENT_MILESTONE_THEMES: AchievementMilestoneTheme[] = [
  {
    id: "starter",
    tier: 0,
    name: "Xanh Thanh Nhẹ",
    calligraphyTitle: "清风淡绿 · Xanh Thanh Nhẹ",
    subtitle: "Tông xanh ngọc bích nhạt dịu mắt, thoáng nhẹ và thư thái khi học",
    sealChar: "汉",
    requirementLabel: "Mở sẵn từ đầu (0 XP)",
    minXp: 0,
    minUnits: 0,
    minHskLevel: 1,
    pageBgClass: "bg-[#F3F8F5] dark:bg-[#0D1713]",
    headerBgClass:
      "bg-[#F9FCFA]/95 dark:bg-[#111E19]/95 border-b border-[#D7EAE0] dark:border-[#213B31]",
    toolbarStripClass:
      "border-t border-[#E1F0E8] dark:border-[#1E352C] bg-[#EDF6F1]/95 dark:bg-[#0F1B16]/95",
    levelBarBgClass:
      "bg-[#F6FBF8]/95 dark:bg-[#111E19]/95 border-b border-[#D7EAE0] dark:border-[#213B31]",
    brandSealClass:
      "bg-gradient-to-br from-[#34D399] to-[#059669] text-white border border-emerald-200/70 shadow-[0_6px_14px_-4px_rgba(16,185,129,0.34)]",
    moduleHeroClass:
      "bg-white dark:bg-[#13221C] border border-[#D7EAE0] dark:border-[#233E33] shadow-[0_6px_24px_-12px_rgba(20,83,45,0.08)]",
    swatchBgClass:
      "bg-gradient-to-r from-[#EBF7F0] via-[#6EE7B7] to-[#10B981]",
    activeBorderClass:
      "bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-500 ring-2 ring-emerald-200/90 dark:ring-emerald-500/40 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.28)]",
    activeSoftClass:
      "bg-emerald-50/85 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-500 ring-2 ring-emerald-200/80 dark:ring-emerald-500/35",
    activeSolidClass:
      "bg-[#10B981] dark:bg-[#059669] border-emerald-400 dark:border-emerald-500 ring-2 ring-emerald-200/80 text-white shadow-sm",
    activeSolidSubtextClass: "text-emerald-50",
    activeTabClass:
      "bg-emerald-50 dark:bg-emerald-950/45 border-emerald-400 dark:border-emerald-500 ring-1 ring-emerald-300/70 text-emerald-800 dark:text-emerald-200 font-semibold shadow-2xs",
    hoverBorderClass: "hover:border-emerald-300 dark:hover:border-emerald-500/80",
    bannerClass:
      "bg-gradient-to-r from-[#EFFAF3] via-white to-[#ECFAF7] dark:from-[#14251E] dark:via-[#12201A] dark:to-[#132624] border border-[#D4E8DC] dark:border-[#244136] shadow-[0_8px_24px_-14px_rgba(20,83,45,0.1)]",
    cardSurfaceClass:
      "bg-white dark:bg-[#13221C] border border-[#D5E8DD] dark:border-[#233E33] shadow-[0_4px_18px_-8px_rgba(20,83,45,0.08)]",
    cardHighlightClass:
      "bg-[#F3FAF6] dark:bg-[#15261F] border border-[#D8EBE0] dark:border-[#254236]",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60",
    accentTextClass: "text-[#059669] dark:text-[#6EE7B7]",
    progressBarClass: "bg-gradient-to-r from-[#6EE7B7] via-[#10B981] to-[#14B8A6]",
    chartBarActiveClass: "bg-[#10B981] dark:bg-[#34D399]",
    chartBarDefaultClass: "bg-emerald-300/80 dark:bg-emerald-700/70 group-hover:bg-[#10B981]",
    skillTileClass:
      "bg-white dark:bg-[#13221C] hover:bg-emerald-50/50 dark:hover:bg-[#192D25] border border-[#D7EAE0] dark:border-[#233E33] hover:border-emerald-300",
    kpiCardClasses: [
      "bg-[#F0FAF4] dark:bg-[#14271F] border border-[#CBE8D7] dark:border-emerald-800/50",
      "bg-[#ECFAF7] dark:bg-[#122624] border border-[#C1E9E1] dark:border-teal-800/50",
      "bg-[#F5FBF0] dark:bg-[#1B2616] border border-[#D6EAC7] dark:border-lime-800/40",
    ],
    glowDotClass: "from-emerald-300/25 to-teal-300/15",
  },
  {
    id: "jade",
    tier: 1,
    name: "Thanh Ngọc Bích",
    calligraphyTitle: "青玉翠华 · Ngọc Bích",
    subtitle: "Men ngọc Thanh Tứ cổ điển thanh nhã & thư thái",
    sealChar: "玉",
    requirementLabel: "Đạt ≥ 100 XP hoặc ≥ 5 bài học",
    minXp: 100,
    minUnits: 5,
    minHskLevel: 1,
    pageBgClass: "bg-[#F1F7F4] dark:bg-[#0D1613]",
    headerBgClass:
      "bg-[#F8FCFA]/95 dark:bg-[#111D19]/95 border-b border-emerald-200/85 dark:border-emerald-900/60",
    toolbarStripClass:
      "border-t border-emerald-200/70 dark:border-emerald-900/50 bg-[#E8F3EE]/85 dark:bg-[#0F1915]/90",
    levelBarBgClass:
      "bg-[#F6FBF8]/95 dark:bg-[#111D19]/95 border-b border-emerald-200/85 dark:border-emerald-900/60",
    brandSealClass:
      "bg-gradient-to-br from-emerald-700 to-teal-800 text-emerald-50 border border-emerald-900/30 shadow-[0_6px_14px_-4px_rgba(15,118,110,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#F9FDFA] via-white to-[#ECF7F2] dark:from-[#12201B] dark:via-[#111A17] dark:to-[#13221D] border border-emerald-300/75 dark:border-emerald-800/70 shadow-[0_16px_38px_-18px_rgba(16,185,129,0.22)]",
    swatchBgClass:
      "bg-gradient-to-r from-[#E6F4EE] via-teal-400 to-emerald-700",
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
      "bg-gradient-to-r from-emerald-50 via-[#F4FBF8] to-amber-50/55 dark:from-emerald-950/60 dark:via-[#111C18] dark:to-teal-950/45 border border-emerald-300/90 dark:border-emerald-700/75 shadow-[0_14px_34px_-16px_rgba(16,185,129,0.28)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-emerald-100/65 via-[#F3FBF7] to-teal-50/90 dark:from-emerald-950/45 dark:via-[#101C18] dark:to-teal-950/35 border-2 border-emerald-400/80 dark:border-emerald-700/75 shadow-[0_16px_38px_-18px_rgba(16,185,129,0.24)]",
    cardHighlightClass:
      "bg-gradient-to-br from-emerald-50/90 to-teal-50/55 dark:from-emerald-950/50 dark:to-[#121D19] border border-emerald-300/75 dark:border-emerald-700/65",
    badgeClass:
      "bg-emerald-100 dark:bg-emerald-900/65 text-emerald-800 dark:text-emerald-200 border-emerald-400/80 dark:border-emerald-600",
    accentTextClass: "text-emerald-700 dark:text-emerald-400",
    progressBarClass: "bg-gradient-to-r from-emerald-600 via-teal-500 to-amber-400",
    chartBarActiveClass: "bg-emerald-600 dark:bg-emerald-400",
    chartBarDefaultClass: "bg-teal-800/75 dark:bg-emerald-700/75 group-hover:bg-emerald-600",
    skillTileClass:
      "bg-emerald-50/65 dark:bg-emerald-950/35 hover:bg-white dark:hover:bg-emerald-950/60 border border-emerald-200/85 dark:border-emerald-800/65 hover:border-emerald-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-emerald-50/55 dark:from-amber-950/45 dark:to-emerald-950/30 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-emerald-50/95 to-teal-50/65 dark:from-emerald-950/50 dark:to-teal-950/35 border border-emerald-300/90 dark:border-emerald-700/70",
      "bg-gradient-to-br from-teal-50/95 to-cyan-50/60 dark:from-teal-950/50 dark:to-cyan-950/30 border border-teal-300/80 dark:border-teal-700/65",
    ],
    glowDotClass: "from-emerald-400/25 to-teal-400/15",
  },
  {
    id: "azure",
    tier: 2,
    name: "Thanh Hoa Sứ",
    calligraphyTitle: "青花瓷韵 · Gốm Thanh Hoa",
    subtitle: "Lam sứ Cảnh Đức Trấn kết hợp mực chàm thanh thoát",
    sealChar: "蓝",
    requirementLabel: "Đạt ≥ 500 XP hoặc ≥ 20 bài học",
    minXp: 500,
    minUnits: 20,
    minHskLevel: 1,
    pageBgClass: "bg-[#F0F5FA] dark:bg-[#0C131C]",
    headerBgClass:
      "bg-[#F8FBFE]/95 dark:bg-[#101925]/95 border-b border-sky-200/85 dark:border-sky-900/60",
    toolbarStripClass:
      "border-t border-sky-200/70 dark:border-sky-900/50 bg-[#E7F0F9]/85 dark:bg-[#0E1620]/90",
    levelBarBgClass:
      "bg-[#F5F9FD]/95 dark:bg-[#101925]/95 border-b border-sky-200/85 dark:border-sky-900/60",
    brandSealClass:
      "bg-gradient-to-br from-sky-700 to-indigo-800 text-sky-50 border border-sky-900/30 shadow-[0_6px_14px_-4px_rgba(3,105,161,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#F7FBFF] via-white to-[#EAF2FA] dark:from-[#101B29] dark:via-[#101620] dark:to-[#111E2D] border border-sky-300/80 dark:border-sky-800/75 shadow-[0_18px_40px_-18px_rgba(2,132,199,0.25)]",
    swatchBgClass:
      "bg-gradient-to-r from-[#EBF3FA] via-sky-500 to-indigo-800",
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
      "bg-gradient-to-r from-sky-50 via-[#F7FAFE] to-indigo-50/75 dark:from-sky-950/65 dark:via-[#101824] dark:to-indigo-950/50 border border-sky-300/90 dark:border-sky-700/75 shadow-[0_14px_34px_-16px_rgba(14,165,233,0.3)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-sky-100/70 via-[#F2F8FE] to-indigo-50/80 dark:from-sky-950/45 dark:via-[#101824] dark:to-indigo-950/40 border-2 border-sky-400/85 dark:border-sky-700/75 shadow-[0_18px_40px_-18px_rgba(2,132,199,0.26)]",
    cardHighlightClass:
      "bg-gradient-to-br from-sky-50/90 to-indigo-50/55 dark:from-sky-950/50 dark:to-indigo-950/35 border border-sky-300/80 dark:border-sky-700/70",
    badgeClass:
      "bg-sky-100 dark:bg-sky-900/65 text-sky-800 dark:text-sky-200 border-sky-400 dark:border-sky-600",
    accentTextClass: "text-sky-700 dark:text-sky-400",
    progressBarClass: "bg-gradient-to-r from-sky-600 via-cyan-500 to-indigo-600",
    chartBarActiveClass: "bg-sky-600 dark:bg-sky-400",
    chartBarDefaultClass: "bg-sky-800/75 dark:bg-sky-600/75 group-hover:bg-sky-600",
    skillTileClass:
      "bg-sky-50/65 dark:bg-sky-950/35 hover:bg-white dark:hover:bg-sky-950/60 border border-sky-200/85 dark:border-sky-800/65 hover:border-sky-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-sky-50/50 dark:from-amber-950/45 dark:to-sky-950/30 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-sky-50/95 to-indigo-50/60 dark:from-sky-950/50 dark:to-indigo-950/35 border border-sky-300/90 dark:border-sky-700/75",
      "bg-gradient-to-br from-cyan-50/95 to-teal-50/60 dark:from-cyan-950/50 dark:to-teal-950/35 border border-cyan-300/85 dark:border-cyan-700/70",
    ],
    glowDotClass: "from-sky-400/30 to-indigo-400/15",
  },
  {
    id: "amethyst",
    tier: 3,
    name: "Tử Đằng Thư Các",
    calligraphyTitle: "紫藤书阁 · Tử Đằng",
    subtitle: "Ánh tím hoàng hôn thư viện cổ & mực huyền",
    sealChar: "阁",
    requirementLabel: "Đạt ≥ 1.500 XP hoặc mở HSK 2",
    minXp: 1500,
    minUnits: 50,
    minHskLevel: 2,
    pageBgClass: "bg-[#F5F1FA] dark:bg-[#130F1B]",
    headerBgClass:
      "bg-[#FAF7FD]/95 dark:bg-[#181322]/95 border-b border-violet-200/85 dark:border-violet-900/60",
    toolbarStripClass:
      "border-t border-violet-200/70 dark:border-violet-900/50 bg-[#EEE7F7]/85 dark:bg-[#15101F]/90",
    levelBarBgClass:
      "bg-[#F8F5FC]/95 dark:bg-[#181322]/95 border-b border-violet-200/85 dark:border-violet-900/60",
    brandSealClass:
      "bg-gradient-to-br from-violet-700 to-indigo-800 text-violet-50 border border-violet-900/30 shadow-[0_6px_14px_-4px_rgba(109,40,217,0.45)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FAF7FE] via-white to-[#EFEAF9] dark:from-[#1B1528] dark:via-[#161220] dark:to-[#1A1426] border border-violet-300/85 dark:border-violet-700/75 shadow-[0_18px_42px_-18px_rgba(124,58,237,0.28)]",
    swatchBgClass:
      "bg-gradient-to-r from-[#F3ECF9] via-violet-500 to-indigo-800",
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
      "bg-gradient-to-r from-violet-50 via-[#FAF7FE] to-fuchsia-50/65 dark:from-violet-950/65 dark:via-[#171222] dark:to-indigo-950/55 border border-violet-300/90 dark:border-violet-600/80 shadow-[0_14px_34px_-16px_rgba(124,58,237,0.34)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-violet-100/70 via-[#F7F3FE] to-indigo-50/80 dark:from-violet-950/45 dark:via-[#161221] dark:to-indigo-950/45 border-2 border-violet-400/85 dark:border-violet-700/75 shadow-[0_18px_42px_-18px_rgba(124,58,237,0.28)]",
    cardHighlightClass:
      "bg-gradient-to-br from-violet-50/90 to-fuchsia-50/50 dark:from-violet-950/55 dark:to-indigo-950/45 border border-violet-300/85 dark:border-violet-700/75",
    badgeClass:
      "bg-violet-100 dark:bg-violet-900/65 text-violet-800 dark:text-violet-200 border-violet-400 dark:border-violet-600",
    accentTextClass: "text-violet-700 dark:text-violet-400",
    progressBarClass: "bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500",
    chartBarActiveClass: "bg-violet-600 dark:bg-violet-400",
    chartBarDefaultClass: "bg-violet-800/75 dark:bg-violet-600/75 group-hover:bg-violet-600",
    skillTileClass:
      "bg-violet-50/65 dark:bg-violet-950/35 hover:bg-white dark:hover:bg-violet-950/60 border border-violet-200/85 dark:border-violet-800/65 hover:border-violet-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-violet-50/50 dark:from-amber-950/45 dark:to-violet-950/35 border border-amber-300/80 dark:border-amber-700/65",
      "bg-gradient-to-br from-violet-50/95 to-fuchsia-50/60 dark:from-violet-950/50 dark:to-fuchsia-950/35 border border-violet-300/90 dark:border-violet-700/75",
      "bg-gradient-to-br from-indigo-50/95 to-sky-50/60 dark:from-indigo-950/50 dark:to-sky-950/35 border border-indigo-300/85 dark:border-indigo-700/70",
    ],
    glowDotClass: "from-violet-400/30 to-fuchsia-400/15",
  },
  {
    id: "cinnabar",
    tier: 4,
    name: "Chu Sa Sơn Son",
    calligraphyTitle: "朱砂御印 · Ấn Chu Sa",
    subtitle: "Sắc đỏ chu sa triện cổ & đồng vàng trang trọng",
    sealChar: "印",
    requirementLabel: "Đạt ≥ 5.000 XP hoặc mở HSK 3",
    minXp: 5000,
    minUnits: 120,
    minHskLevel: 3,
    pageBgClass: "bg-[#FCF3EE] dark:bg-[#190F0E]",
    headerBgClass:
      "bg-[#FFF9F6]/95 dark:bg-[#201413]/95 border-b border-rose-200/90 dark:border-rose-900/65",
    toolbarStripClass:
      "border-t border-rose-200/75 dark:border-rose-900/50 bg-[#F8E9E3]/85 dark:bg-[#1B1110]/90",
    levelBarBgClass:
      "bg-[#FDF6F2]/95 dark:bg-[#201413]/95 border-b border-rose-200/90 dark:border-rose-900/65",
    brandSealClass:
      "bg-gradient-to-br from-red-700 to-rose-900 text-amber-100 border border-amber-400/40 shadow-[0_6px_16px_-4px_rgba(185,28,28,0.5)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FFF9F6] via-[#FFFDFB] to-[#FAEDE6] dark:from-[#241514] dark:via-[#1C1211] dark:to-[#241712] border border-rose-300/85 dark:border-rose-700/75 shadow-[0_20px_46px_-18px_rgba(225,29,72,0.3)]",
    swatchBgClass:
      "bg-gradient-to-r from-[#FCECE4] via-rose-600 to-amber-600",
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
      "bg-gradient-to-r from-rose-50 via-[#FFF9F4] to-amber-50/75 dark:from-rose-950/65 dark:via-[#1F1413] dark:to-amber-950/45 border border-rose-300/95 dark:border-rose-600/80 shadow-[0_16px_38px_-16px_rgba(225,29,72,0.34)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-rose-100/75 via-[#FFF4F2] to-amber-50/80 dark:from-rose-950/45 dark:via-[#1E1312] dark:to-amber-950/35 border-2 border-rose-400/85 dark:border-rose-700/75 shadow-[0_20px_46px_-18px_rgba(225,29,72,0.3)]",
    cardHighlightClass:
      "bg-gradient-to-br from-rose-50/90 to-amber-50/60 dark:from-rose-950/50 dark:to-amber-950/35 border border-rose-300/85 dark:border-rose-700/75",
    badgeClass:
      "bg-rose-100 dark:bg-rose-900/65 text-rose-800 dark:text-rose-200 border-rose-400 dark:border-rose-600",
    accentTextClass: "text-rose-700 dark:text-rose-400",
    progressBarClass: "bg-gradient-to-r from-red-700 via-rose-600 to-amber-500",
    chartBarActiveClass: "bg-red-700 dark:bg-rose-400",
    chartBarDefaultClass: "bg-rose-800/75 dark:bg-rose-600/75 group-hover:bg-red-700",
    skillTileClass:
      "bg-rose-50/65 dark:bg-rose-950/35 hover:bg-white dark:hover:bg-rose-950/60 border border-rose-200/85 dark:border-rose-800/65 hover:border-rose-400",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-50/95 to-orange-50/65 dark:from-amber-950/45 dark:to-orange-950/30 border border-amber-300/85 dark:border-amber-700/70",
      "bg-gradient-to-br from-rose-50/95 to-pink-50/65 dark:from-rose-950/50 dark:to-pink-950/35 border border-rose-300/90 dark:border-rose-700/75",
      "bg-gradient-to-br from-orange-50/95 to-amber-50/65 dark:from-orange-950/45 dark:to-amber-950/30 border border-orange-300/85 dark:border-orange-700/70",
    ],
    glowDotClass: "from-rose-400/30 to-amber-400/20",
  },
  {
    id: "imperial",
    tier: 5,
    name: "Hoàng Kim Ngự Thư",
    calligraphyTitle: "黄金御书 · Hoàng Kim Chí Tôn",
    subtitle: "Kim văn hoàng gia, ngọc bích & ấn triện đế vương",
    sealChar: "尊",
    requirementLabel: "Đạt ≥ 12.000 XP hoặc mở HSK 5",
    minXp: 12000,
    minUnits: 250,
    minHskLevel: 5,
    pageBgClass: "bg-[#FBF5E6] dark:bg-[#18130A]",
    headerBgClass:
      "bg-[#FFFBF0]/95 dark:bg-[#1F180D]/95 border-b border-amber-300/85 dark:border-amber-700/70",
    toolbarStripClass:
      "border-t border-amber-300/65 dark:border-amber-800/50 bg-[#F6ECD2]/85 dark:bg-[#1A140B]/90",
    levelBarBgClass:
      "bg-[#FDF8EA]/95 dark:bg-[#1F180D]/95 border-b border-amber-300/85 dark:border-amber-700/70",
    brandSealClass:
      "bg-gradient-to-br from-amber-500 via-yellow-600 to-red-700 text-amber-50 border border-amber-300/60 shadow-[0_8px_18px_-4px_rgba(217,119,6,0.55)]",
    moduleHeroClass:
      "bg-gradient-to-br from-[#FFF9E8] via-[#FFFDF7] to-[#EFF7F1] dark:from-[#241B0E] dark:via-[#1A150D] dark:to-[#121D18] border-2 border-amber-400/90 dark:border-amber-500/75 shadow-[0_22px_52px_-18px_rgba(245,158,11,0.36)]",
    swatchBgClass:
      "bg-gradient-to-r from-[#FDF1CE] via-amber-500 to-red-700",
    activeBorderClass:
      "bg-amber-50/90 dark:bg-amber-950/50 border-yellow-500 dark:border-yellow-300 ring-2 ring-yellow-400/85 dark:ring-yellow-300/85 shadow-[0_8px_22px_-6px_rgba(234,179,8,0.55)]",
    activeSoftClass:
      "bg-amber-50/95 dark:bg-amber-950/50 border-yellow-500 dark:border-yellow-300 ring-2 ring-yellow-400/70 dark:ring-yellow-300/75",
    activeSolidClass:
      "bg-gradient-to-r from-amber-600 to-yellow-600 border-yellow-400 dark:border-yellow-300 ring-2 ring-yellow-400/85 dark:ring-yellow-300/85 text-white shadow-sm",
    activeSolidSubtextClass: "text-amber-100",
    activeTabClass:
      "bg-amber-50 dark:bg-amber-950/60 border-yellow-500 dark:border-yellow-300 ring-1 ring-yellow-400/75 text-amber-950 dark:text-yellow-200 font-semibold shadow-xs",
    hoverBorderClass: "hover:border-yellow-500 dark:hover:border-yellow-300",
    bannerClass:
      "bg-gradient-to-r from-amber-100/90 via-[#FFFBF0] to-emerald-50/80 dark:from-amber-950/70 dark:via-[#1D170E] dark:to-emerald-950/55 border-2 border-amber-400 dark:border-amber-500/85 shadow-[0_18px_44px_-16px_rgba(245,158,11,0.42)]",
    cardSurfaceClass:
      "bg-gradient-to-br from-amber-100/80 via-[#FFF8E6] to-emerald-50/75 dark:from-amber-950/50 dark:via-[#1C160D] dark:to-emerald-950/40 border-2 border-amber-400/90 dark:border-amber-500/75 shadow-[0_22px_52px_-18px_rgba(245,158,11,0.36)]",
    cardHighlightClass:
      "bg-gradient-to-br from-amber-50 via-yellow-50/65 to-emerald-50/60 dark:from-amber-950/55 dark:to-emerald-950/35 border border-amber-400/85 dark:border-amber-500/70",
    badgeClass:
      "bg-gradient-to-r from-amber-100 to-yellow-100 dark:from-amber-900/75 dark:to-yellow-900/55 text-amber-900 dark:text-amber-200 border-amber-500 dark:border-amber-400",
    accentTextClass: "text-amber-700 dark:text-amber-400",
    progressBarClass: "bg-gradient-to-r from-red-700 via-amber-500 to-emerald-500",
    chartBarActiveClass: "bg-amber-600 dark:bg-amber-400",
    chartBarDefaultClass: "bg-amber-700/80 dark:bg-amber-500/75 group-hover:bg-amber-600",
    skillTileClass:
      "bg-gradient-to-br from-amber-50/70 to-emerald-50/45 dark:from-amber-950/35 dark:to-emerald-950/30 hover:from-white hover:to-amber-50 dark:hover:from-amber-950/55 border border-amber-300/85 dark:border-amber-700/70 hover:border-amber-500",
    kpiCardClasses: [
      "bg-gradient-to-br from-amber-100/85 to-yellow-50/80 dark:from-amber-950/55 dark:to-yellow-950/30 border border-amber-400/85 dark:border-amber-600/75",
      "bg-gradient-to-br from-emerald-50/95 to-amber-50/75 dark:from-emerald-950/50 dark:to-amber-950/35 border border-emerald-400/80 dark:border-emerald-600/70",
      "bg-gradient-to-br from-rose-50/90 to-amber-50/75 dark:from-rose-950/45 dark:to-amber-950/30 border border-amber-300/85 dark:border-amber-600/70",
    ],
    glowDotClass: "from-amber-400/35 to-emerald-400/20",
  },
];

export interface AchievementMilestoneState {
  current: AchievementMilestoneTheme;
  next: AchievementMilestoneTheme | null;
  unlockedTier: number;
  progressToNextPct: number;
  totalUnits: number;
}

export function computeAchievementMilestone(params: {
  totalXp: number;
  totalUnits: number;
  maxUnlockedLevel: HSKLevel;
}): AchievementMilestoneState {
  const { totalXp, totalUnits, maxUnlockedLevel } = params;

  let unlockedTier = 0;
  for (const theme of ACHIEVEMENT_MILESTONE_THEMES) {
    if (
      totalXp >= theme.minXp ||
      totalUnits >= theme.minUnits ||
      (maxUnlockedLevel >= theme.minHskLevel && theme.minHskLevel > 1)
    ) {
      unlockedTier = Math.max(unlockedTier, theme.tier);
    }
  }

  const current = ACHIEVEMENT_MILESTONE_THEMES[unlockedTier];
  const next =
    unlockedTier < ACHIEVEMENT_MILESTONE_THEMES.length - 1
      ? ACHIEVEMENT_MILESTONE_THEMES[unlockedTier + 1]
      : null;

  let progressToNextPct = 100;
  if (next) {
    const xpRatio = next.minXp > 0 ? Math.min(1, totalXp / next.minXp) : 1;
    const unitRatio = next.minUnits > 0 ? Math.min(1, totalUnits / next.minUnits) : 1;
    progressToNextPct = Math.min(99, Math.round(Math.max(xpRatio, unitRatio) * 100));
  }

  return {
    current,
    next,
    unlockedTier,
    progressToNextPct,
    totalUnits,
  };
}

const SELECTED_MILESTONE_THEME_KEY = "hanngu_hsk30_milestone_theme_v1";

export function getStoredAchievementThemeTier(uid: string): number | null {
  try {
    const raw = getUserStorageItem(SELECTED_MILESTONE_THEME_KEY, uid);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (
      Number.isInteger(parsed) &&
      parsed >= 0 &&
      parsed < ACHIEVEMENT_MILESTONE_THEMES.length
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredAchievementThemeTier(uid: string, tier: number | null): void {
  try {
    setUserStorageItem(
      SELECTED_MILESTONE_THEME_KEY,
      tier === null ? "frame" : String(tier),
      uid
    );
  } catch {
    // ignore storage errors
  }
}

const MilestoneThemeContext = createContext<AchievementMilestoneTheme>(
  ACHIEVEMENT_MILESTONE_THEMES[0]
);

export const MilestoneThemeProvider = MilestoneThemeContext.Provider;

export function useActiveAchievementTheme(): AchievementMilestoneTheme {
  return useContext(MilestoneThemeContext);
}
