import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Compass,
  Crown,
  GraduationCap,
  Headphones,
  History,
  Home,
  Languages,
  LayoutGrid,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  Minimize2,
  Moon,
  PenTool,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  UserCircle,
  Volume2,
  X,
} from "lucide-react";
import { AppSection } from "../types/hsk";
import {
  ACHIEVEMENT_MILESTONE_THEMES,
  type AchievementMilestoneTheme,
} from "../utils/achievementThemes";
import { resolveAvatarUrl } from "../utils/avatar";
import { useAppTheme } from "../utils/theme";
import GuzhengMusicControl from "./GuzhengMusicControl";

interface HeaderUserInfo {
  displayName: string;
  email: string;
  photoURL?: string | null;
}

interface HeaderProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  user: HeaderUserInfo;
  userLevel: number;
  totalXp: number;
  onSearchJump: (query: string) => void;
  onOpenDailyRecap?: () => void;
  onOpenPreviousDayReview?: () => void;
  todayActionsCount?: number;
  activeTheme?: AchievementMilestoneTheme;
  authBusy: boolean;
  isOwnerAdmin?: boolean;
  vipTierLabel?: string;
  vipUrgent?: boolean;
  balanceVnd?: number;
  onOpenVipModal?: () => void;
  supportUnreadCount?: number;
  isSupportChatOpen?: boolean;
  supportAdminOnline?: boolean;
  onToggleSupportChat?: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
}

export const SIDEBAR_NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  mobileLabel: string;
  iconBg: string;
  iconText: string;
  restButtonClass: string;
  activeButtonClass: string;
  activeIconClass: string;
  hoverClass: string;
  mobileActiveTextClass: string;
}> = [
  {
    id: "home",
    label: "Trang chủ",
    mobileLabel: "Trang chủ",
    iconBg: "bg-emerald-100/80 dark:bg-emerald-950/60",
    iconText: "text-emerald-700 dark:text-emerald-300",
    restButtonClass:
      "bg-white dark:bg-[#13221C] border-[#DCECE3] dark:border-[#234136] text-[#1F2C26] dark:text-slate-200",
    activeButtonClass:
      "bg-[#3B8B6E] dark:bg-emerald-600 border-emerald-600 text-white shadow-[0_4px_12px_-4px_rgba(59,139,110,0.45)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-emerald-50/75 dark:hover:bg-emerald-950/35 hover:border-emerald-300",
    mobileActiveTextClass: "text-[#2F7D61] dark:text-emerald-400",
  },
  {
    id: "roadmap",
    label: "Lộ trình",
    mobileLabel: "Lộ trình",
    iconBg: "bg-teal-100/80 dark:bg-teal-900/60",
    iconText: "text-teal-700 dark:text-teal-300",
    restButtonClass:
      "bg-white dark:bg-[#13221C] border-[#DCECE3] dark:border-[#234136] text-[#1F2C26] dark:text-slate-200",
    activeButtonClass:
      "bg-[#3B8B6E] dark:bg-emerald-600 border-emerald-600 text-white shadow-[0_4px_12px_-4px_rgba(59,139,110,0.45)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-emerald-50/75 dark:hover:bg-emerald-950/35 hover:border-emerald-300",
    mobileActiveTextClass: "text-[#2F7D61] dark:text-emerald-400",
  },
  {
    id: "practice",
    label: "Luyện tập",
    mobileLabel: "Luyện tập",
    iconBg: "bg-green-100/80 dark:bg-green-900/60",
    iconText: "text-green-700 dark:text-green-300",
    restButtonClass:
      "bg-white dark:bg-[#13221C] border-[#DCECE3] dark:border-[#234136] text-[#1F2C26] dark:text-slate-200",
    activeButtonClass:
      "bg-[#3B8B6E] dark:bg-emerald-600 border-emerald-600 text-white shadow-[0_4px_12px_-4px_rgba(59,139,110,0.45)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-emerald-50/75 dark:hover:bg-emerald-950/35 hover:border-emerald-300",
    mobileActiveTextClass: "text-[#2F7D61] dark:text-emerald-400",
  },
  {
    id: "profile",
    label: "Tài khoản",
    mobileLabel: "Tài khoản",
    iconBg: "bg-emerald-100/80 dark:bg-emerald-900/70",
    iconText: "text-emerald-800 dark:text-emerald-200",
    restButtonClass:
      "bg-white dark:bg-[#13221C] border-[#DCECE3] dark:border-[#234136] text-[#1F2C26] dark:text-slate-200",
    activeButtonClass:
      "bg-[#3B8B6E] dark:bg-emerald-600 border-emerald-600 text-white shadow-[0_4px_12px_-4px_rgba(59,139,110,0.45)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-emerald-50/75 dark:hover:bg-emerald-950/35 hover:border-emerald-300",
    mobileActiveTextClass: "text-[#2F7D61] dark:text-emerald-400",
  },
  {
    id: "pinyin",
    label: "Pinyin",
    mobileLabel: "Pinyin",
    iconBg: "bg-cyan-200/80 dark:bg-cyan-900/70",
    iconText: "text-cyan-800 dark:text-cyan-200",
    restButtonClass:
      "bg-cyan-100/75 dark:bg-cyan-950/55 border-cyan-300/85 dark:border-cyan-800/75 text-cyan-950 dark:text-cyan-200",
    activeButtonClass:
      "bg-cyan-700 dark:bg-cyan-600 border-cyan-800 dark:border-cyan-500 text-white shadow-[0_6px_16px_-4px_rgba(14,116,144,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-cyan-200/75 dark:hover:bg-cyan-900/60 hover:border-cyan-400",
    mobileActiveTextClass: "text-cyan-700 dark:text-cyan-400",
  },
  {
    id: "vocabulary",
    label: "1. Từ vựng & Viết",
    mobileLabel: "Từ & Viết",
    iconBg: "bg-rose-200/80 dark:bg-rose-900/70",
    iconText: "text-rose-800 dark:text-rose-200",
    restButtonClass:
      "bg-rose-100/75 dark:bg-rose-950/55 border-rose-300/85 dark:border-rose-800/75 text-rose-950 dark:text-rose-200",
    activeButtonClass:
      "bg-rose-700 dark:bg-rose-600 border-rose-800 dark:border-rose-500 text-white shadow-[0_6px_16px_-4px_rgba(190,18,60,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-rose-200/75 dark:hover:bg-rose-900/60 hover:border-rose-400",
    mobileActiveTextClass: "text-rose-700 dark:text-rose-400",
  },
  {
    id: "drills",
    label: "2. Tự điền",
    mobileLabel: "Tự điền",
    iconBg: "bg-indigo-200/80 dark:bg-indigo-900/70",
    iconText: "text-indigo-800 dark:text-indigo-200",
    restButtonClass:
      "bg-indigo-100/75 dark:bg-indigo-950/55 border-indigo-300/85 dark:border-indigo-800/75 text-indigo-950 dark:text-indigo-200",
    activeButtonClass:
      "bg-indigo-700 dark:bg-indigo-600 border-indigo-800 dark:border-indigo-500 text-white shadow-[0_6px_16px_-4px_rgba(67,56,202,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-indigo-200/75 dark:hover:bg-indigo-900/60 hover:border-indigo-400",
    mobileActiveTextClass: "text-indigo-700 dark:text-indigo-400",
  },
  {
    id: "speaking",
    label: "3. Tập nói",
    mobileLabel: "Tập nói",
    iconBg: "bg-emerald-200/80 dark:bg-emerald-900/70",
    iconText: "text-emerald-800 dark:text-emerald-200",
    restButtonClass:
      "bg-emerald-100/80 dark:bg-emerald-950/55 border-emerald-300/90 dark:border-emerald-800/75 text-emerald-950 dark:text-emerald-200",
    activeButtonClass:
      "bg-emerald-700 dark:bg-emerald-600 border-emerald-800 dark:border-emerald-500 text-white shadow-[0_6px_16px_-4px_rgba(4,120,87,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-emerald-200/75 dark:hover:bg-emerald-900/60 hover:border-emerald-400",
    mobileActiveTextClass: "text-emerald-700 dark:text-emerald-400",
  },
  {
    id: "listening",
    label: "4. Luyện nghe",
    mobileLabel: "Luyện nghe",
    iconBg: "bg-red-200/80 dark:bg-red-900/70",
    iconText: "text-red-800 dark:text-red-200",
    restButtonClass:
      "bg-red-100/75 dark:bg-red-950/55 border-red-300/85 dark:border-red-800/75 text-red-950 dark:text-red-200",
    activeButtonClass:
      "bg-red-700 dark:bg-red-600 border-red-800 dark:border-red-500 text-white shadow-[0_6px_16px_-4px_rgba(185,28,28,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-red-200/75 dark:hover:bg-red-900/60 hover:border-red-400",
    mobileActiveTextClass: "text-red-700 dark:text-red-400",
  },
  {
    id: "dialogue",
    label: "5. Giao tiếp",
    mobileLabel: "Giao tiếp",
    iconBg: "bg-teal-200/80 dark:bg-teal-900/70",
    iconText: "text-teal-800 dark:text-teal-200",
    restButtonClass:
      "bg-teal-100/75 dark:bg-teal-950/55 border-teal-300/85 dark:border-teal-800/75 text-teal-950 dark:text-teal-200",
    activeButtonClass:
      "bg-teal-700 dark:bg-teal-600 border-teal-800 dark:border-teal-500 text-white shadow-[0_6px_16px_-4px_rgba(15,118,110,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-teal-200/75 dark:hover:bg-teal-900/60 hover:border-teal-400",
    mobileActiveTextClass: "text-teal-700 dark:text-teal-400",
  },
  {
    id: "teachers",
    label: "Lớp học",
    mobileLabel: "Lớp học",
    iconBg: "bg-fuchsia-200/75 dark:bg-fuchsia-900/70",
    iconText: "text-fuchsia-800 dark:text-fuchsia-200",
    restButtonClass:
      "bg-fuchsia-100/70 dark:bg-fuchsia-950/55 border-fuchsia-300/85 dark:border-fuchsia-800/75 text-fuchsia-950 dark:text-fuchsia-200",
    activeButtonClass:
      "bg-fuchsia-700 dark:bg-fuchsia-600 border-fuchsia-800 dark:border-fuchsia-500 text-white shadow-[0_6px_16px_-4px_rgba(162,28,175,0.45)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-fuchsia-200/75 dark:hover:bg-fuchsia-900/60 hover:border-fuchsia-400",
    mobileActiveTextClass: "text-fuchsia-700 dark:text-fuchsia-400",
  },
  {
    id: "lookup",
    label: "6. Tra & Dịch",
    mobileLabel: "Tra & Dịch",
    iconBg: "bg-sky-200/80 dark:bg-sky-900/70",
    iconText: "text-sky-800 dark:text-sky-200",
    restButtonClass:
      "bg-sky-100/75 dark:bg-sky-950/55 border-sky-300/85 dark:border-sky-800/75 text-sky-950 dark:text-sky-200",
    activeButtonClass:
      "bg-sky-700 dark:bg-sky-600 border-sky-800 dark:border-sky-500 text-white shadow-[0_6px_16px_-4px_rgba(3,105,161,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-sky-200/75 dark:hover:bg-sky-900/60 hover:border-sky-400",
    mobileActiveTextClass: "text-sky-700 dark:text-sky-400",
  },
  {
    id: "exam",
    label: "7. Kiểm tra",
    mobileLabel: "Kiểm tra",
    iconBg: "bg-violet-200/80 dark:bg-violet-900/70",
    iconText: "text-violet-800 dark:text-violet-200",
    restButtonClass:
      "bg-violet-100/75 dark:bg-violet-950/55 border-violet-300/85 dark:border-violet-800/75 text-violet-950 dark:text-violet-200",
    activeButtonClass:
      "bg-violet-700 dark:bg-violet-600 border-violet-800 dark:border-violet-500 text-white shadow-[0_6px_16px_-4px_rgba(109,40,217,0.5)]",
    activeIconClass: "bg-white/20 text-white",
    hoverClass:
      "hover:bg-violet-200/75 dark:hover:bg-violet-900/60 hover:border-violet-400",
    mobileActiveTextClass: "text-violet-700 dark:text-violet-400",
  },
];

const MOBILE_PRIMARY_TABS: Array<{
  id: AppSection;
  label: string;
  Icon: typeof BookOpen;
}> = [
  { id: "home", label: "Trang chủ", Icon: Home },
  { id: "roadmap", label: "Lộ trình", Icon: Compass },
  { id: "practice", label: "Luyện tập", Icon: RefreshCw },
  { id: "profile", label: "Tài khoản", Icon: UserCircle },
  { id: "teachers", label: "Lớp học", Icon: GraduationCap },
];

const ADMIN_NAV_ITEM: (typeof SIDEBAR_NAV_ITEMS)[number] = {
  id: "admin",
  label: "Quản trị",
  mobileLabel: "Quản trị",
  iconBg: "bg-stone-200 dark:bg-stone-800",
  iconText: "text-amber-700 dark:text-amber-400",
  restButtonClass:
    "bg-stone-100/90 dark:bg-stone-900 border-amber-400/70 dark:border-amber-700/70 text-stone-900 dark:text-amber-200",
  activeButtonClass:
    "bg-stone-900 dark:bg-amber-600 border-stone-950 dark:border-amber-500 text-white shadow-[0_6px_16px_-4px_rgba(28,25,23,0.45)]",
  activeIconClass: "bg-white/20 text-white",
  hoverClass:
    "hover:bg-amber-100/80 dark:hover:bg-stone-800 hover:border-amber-500",
  mobileActiveTextClass: "text-amber-700 dark:text-amber-400",
};

const SECTION_ICON_MAP: Record<AppSection, typeof BookOpen> = {
  home: Home,
  profile: UserCircle,
  roadmap: Compass,
  practice: RefreshCw,
  pinyin: Volume2,
  vocabulary: BookOpen,
  writing: PenTool,
  drills: Sparkles,
  speaking: Mic,
  listening: Headphones,
  dialogue: MessageSquare,
  teachers: GraduationCap,
  lookup: Languages,
  exam: ClipboardCheck,
  admin: ShieldCheck,
};

const SECTION_ANIMATION_MAP: Record<AppSection, string> = {
  home: "icon-fun-float",
  profile: "icon-fun-float",
  roadmap: "icon-fun-compass",
  practice: "icon-fun-bounce",
  pinyin: "icon-fun-pulse",
  vocabulary: "icon-fun-wiggle",
  writing: "icon-fun-write",
  drills: "icon-fun-sparkle",
  speaking: "icon-fun-bounce",
  listening: "icon-fun-float",
  dialogue: "icon-fun-wiggle",
  teachers: "icon-fun-bounce",
  lookup: "icon-fun-pulse",
  exam: "icon-fun-sparkle",
  admin: "icon-fun-float",
};

function UserAvatar({
  displayName,
  photoURL,
  sizeClass = "w-7 h-7",
}: {
  displayName: string;
  photoURL?: string | null;
  sizeClass?: string;
}) {
  const resolvedUrl = resolveAvatarUrl(photoURL);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const initial = (displayName.trim().charAt(0) || "H").toUpperCase();

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        src={resolvedUrl}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full bg-slate-900 dark:bg-rose-600 text-white text-xs font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </span>
  );
}

export default function Header({
  activeSection,
  onSelectSection,
  user,
  userLevel,
  totalXp,
  onSearchJump,
  onOpenDailyRecap,
  onOpenPreviousDayReview,
  todayActionsCount = 0,
  activeTheme,
  authBusy,
  isOwnerAdmin = false,
  vipTierLabel,
  vipUrgent = false,
  balanceVnd,
  onOpenVipModal,
  supportUnreadCount = 0,
  onToggleSupportChat,
  onSwitchAccount,
  onSignOut,
}: HeaderProps) {
  const [theme, , toggleTheme] = useAppTheme();
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const resolvedTheme = activeTheme || ACHIEVEMENT_MILESTONE_THEMES[0];
  const visibleNavItems = isOwnerAdmin
    ? [...SIDEBAR_NAV_ITEMS, ADMIN_NAV_ITEM]
    : SIDEBAR_NAV_ITEMS;

  useEffect(() => {
    const syncFullscreenState = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const nativeActive = Boolean(
        doc.fullscreenElement || doc.webkitFullscreenElement
      );
      const immersiveActive =
        document.documentElement.classList.contains(
          "mobile-immersive-fullscreen"
        );
      setIsFullscreen(nativeActive || immersiveActive);
    };

    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("webkitfullscreenchange", syncFullscreenState);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener("webkitfullscreenchange", syncFullscreenState);
    };
  }, []);

  const toggleMobileFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    const nativeActive = Boolean(
      doc.fullscreenElement || doc.webkitFullscreenElement
    );
    const immersiveActive = root.classList.contains(
      "mobile-immersive-fullscreen"
    );

    if (nativeActive || immersiveActive) {
      root.classList.remove("mobile-immersive-fullscreen");
      try {
        if (doc.fullscreenElement && doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // ignore exit errors
      }
      setIsFullscreen(false);
      return;
    }

    let enteredNative = false;
    try {
      if (root.requestFullscreen) {
        await root.requestFullscreen();
        enteredNative = Boolean(
          doc.fullscreenElement || doc.webkitFullscreenElement
        );
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
        enteredNative = Boolean(
          doc.fullscreenElement || doc.webkitFullscreenElement
        );
      }
    } catch {
      enteredNative = false;
    }

    if (!enteredNative) {
      root.classList.add("mobile-immersive-fullscreen");
    }
    setIsFullscreen(true);
  };

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [accountMenuOpen]);

  const normalizedActiveSection: AppSection =
    activeSection === "writing" ? "vocabulary" : activeSection;

  const isPrimaryMobileTab = MOBILE_PRIMARY_TABS.some(
    (t) => t.id === normalizedActiveSection
  );

  const handleMobileSelect = (section: AppSection) => {
    onSelectSection(section);
    setMoreSheetOpen(false);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    onSearchJump(searchQuery.trim());
    setSearchQuery("");
  };

  return (
    <>
      <header className={`sticky top-0 z-30 backdrop-blur-md transition-colors ${resolvedTheme.headerBgClass}`}>
        {/* Top Row: Brand Wordmark + Search + Primary Controls */}
        <div className="max-w-[1280px] mx-auto px-2.5 sm:px-6 h-14 sm:h-15 flex items-center justify-between gap-1.5 sm:gap-4">
          <button
            type="button"
            onClick={() => onSelectSection("home")}
            className="flex items-center gap-1.5 sm:gap-2 text-left min-w-0 shrink sm:shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-full py-1 pr-1"
          >
            <span className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl font-hanzi font-bold text-sm sm:text-base flex items-center justify-center shrink-0 transition-all ${resolvedTheme.brandSealClass}`}>
              汉
            </span>
            <span className="text-[13px] sm:text-base font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap truncate">
              Hán Ngữ HSK 3.0
            </span>
          </button>

          {/* Compact Search Bar on Desktop */}
          <form
            onSubmit={handleSearchSubmit}
            className={`hidden lg:flex items-center flex-1 max-w-sm bg-white/85 dark:bg-stone-800/90 border border-slate-200/80 dark:border-stone-700/80 rounded-full pl-4 pr-1 py-1 focus-within:bg-white dark:focus-within:bg-stone-800 transition-all ${resolvedTheme.hoverBorderClass}`}
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm chữ Hán, bài nghe, kiểm tra..."
              className="flex-1 min-w-0 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 bg-transparent focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Tìm kiếm"
              className="w-7 h-7 rounded-full bg-[#3B8B6E] hover:bg-[#2F7259] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <GuzhengMusicControl activeTheme={resolvedTheme} />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"}
              title={theme === "dark" ? "Chế độ Tối (bấm để chuyển Sáng)" : "Chế độ Sáng (bấm để chuyển Tối)"}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-full bg-[#F4F6FB] dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/75 dark:border-slate-700 text-slate-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              <span className="hidden xl:inline text-slate-700 dark:text-slate-200">
                {theme === "dark" ? "Tối" : "Sáng"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void toggleMobileFullscreen()}
              aria-label={
                isFullscreen
                  ? "Thoát chế độ toàn màn hình"
                  : "Mở toàn màn hình trên điện thoại"
              }
              title={
                isFullscreen
                  ? "Thoát toàn màn hình"
                  : "Toàn màn hình trên điện thoại"
              }
              className={`md:hidden inline-flex items-center justify-center w-9 h-9 min-h-[36px] min-w-[36px] rounded-full border transition-colors cursor-pointer shrink-0 ${
                isFullscreen
                  ? resolvedTheme.activeTabClass
                  : "bg-white/90 dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {onOpenPreviousDayReview && (
              <button
                type="button"
                onClick={onOpenPreviousDayReview}
                title="Luyện lại bài tập ngày hôm trước & Nghe câu thoại chọn câu đúng"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-300/80 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:border-indigo-500 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>Ôn bài hôm trước</span>
              </button>
            )}

            {onOpenDailyRecap && (
              <button
                type="button"
                onClick={onOpenDailyRecap}
                title="Tổng kết buổi học hôm nay & làm bài kiểm tra cuối buổi"
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 min-h-[36px] rounded-full bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/50 border border-emerald-400/80 dark:border-emerald-600/80 text-emerald-700 dark:text-emerald-300 hover:border-emerald-500 hover:shadow-xs text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Tổng kết buổi học</span>
                <span className="hidden min-[460px]:inline sm:hidden">Tổng kết</span>
                {todayActionsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-mono-tabular font-bold">
                    {todayActionsCount}
                  </span>
                )}
              </button>
            )}

            {onOpenVipModal && (
              <button
                type="button"
                onClick={onOpenVipModal}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs ${
                  vipUrgent
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
                title="Nạp tiền, xem thời hạn & Mở khóa VIP HSK"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline font-mono-tabular">
                  {isOwnerAdmin
                    ? "VIP 3"
                    : vipTierLabel
                      ? vipTierLabel
                      : "Nạp VIP"}
                  {!isOwnerAdmin && typeof balanceVnd === "number" && balanceVnd > 0
                    ? ` · ${Math.round(balanceVnd / 1000)}k`
                    : ""}
                </span>
                <span className="sm:hidden">VIP</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectSection("profile")}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-mono-tabular">
                Cấp {userLevel} · {totalXp.toLocaleString("vi-VN")} XP
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection("teachers")}
              className={`hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs ${
                activeSection === "teachers"
                  ? "bg-fuchsia-700 dark:bg-fuchsia-600 border-fuchsia-800 dark:border-fuchsia-500 text-white"
                  : "bg-fuchsia-100/90 dark:bg-fuchsia-950/60 border-fuchsia-300 dark:border-fuchsia-700 text-fuchsia-900 dark:text-fuchsia-200 hover:bg-fuchsia-200/80 dark:hover:bg-fuchsia-900/60"
              }`}
              title="Vào Lớp học 1-1 cùng Giáo viên AI"
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span>Lớp học</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection("profile")}
              className={`hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === "profile"
                  ? resolvedTheme.activeTabClass
                  : `bg-white/90 dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 ${resolvedTheme.hoverBorderClass}`
              }`}
            >
              <UserCircle className="w-3.5 h-3.5" />
              <span>Hồ sơ</span>
            </button>

            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-label="Tài khoản người dùng"
                className="flex items-center gap-1 sm:gap-2 pl-1 pr-1.5 sm:pl-1.5 sm:pr-3 py-1 min-h-[36px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <UserAvatar
                  displayName={user.displayName}
                  photoURL={user.photoURL}
                  sizeClass="w-6 h-6"
                />
                <span className="hidden sm:inline text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[110px] truncate whitespace-nowrap">
                  {user.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-[min(calc(100vw-1.5rem),16rem)] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-3xl shadow-xl py-2 z-50"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onSelectSection("profile");
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <UserAvatar
                      displayName={user.displayName}
                      photoURL={user.photoURL}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {user.displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </p>
                    </div>
                  </button>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSelectSection("profile");
                      }}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer ${
                        activeSection === "profile"
                          ? "text-emerald-700 dark:text-emerald-400 font-semibold bg-emerald-50/80 dark:bg-emerald-950/40"
                          : "text-slate-700 dark:text-slate-200 hover:text-emerald-700 active:text-emerald-600 dark:hover:text-emerald-400"
                      }`}
                    >
                      <UserCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Hồ sơ cá nhân</span>
                    </button>

                    {onOpenVipModal && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenVipModal();
                        }}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Crown className="w-4 h-4" />
                        <span>Nạp tiền &amp; Gói VIP</span>
                      </button>
                    )}

                    {onToggleSupportChat && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onToggleSupportChat();
                        }}
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2.5 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <MessageSquare className="w-4 h-4" />
                          <span>{isOwnerAdmin ? "Chat trực tiếp học viên" : "Chat hỗ trợ Admin"}</span>
                        </span>
                        {supportUnreadCount > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                            {supportUnreadCount > 99 ? "99+" : supportUnreadCount}
                          </span>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => toggleTheme()}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        {theme === "dark" ? (
                          <Sun className="w-4 h-4 text-amber-400" />
                        ) : (
                          <Moon className="w-4 h-4 text-slate-500" />
                        )}
                        <span>Giao diện: {theme === "dark" ? "Tối" : "Sáng"}</span>
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        Đổi
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      disabled={authBusy}
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSwitchAccount();
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      <span>Đổi tài khoản</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      disabled={authBusy}
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-red-600 dark:text-red-400" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Second Row (Desktop & Tablet): Classical Calligraphy Color-Coded Toolbar */}
        <div className={`hidden md:block transition-colors ${resolvedTheme.toolbarStripClass}`}>
          <nav
            aria-label="Điều hướng học phần HSK 3.0"
            className="max-w-[1280px] mx-auto px-3.5 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            {visibleNavItems.map((item) => {
              const Icon = SECTION_ICON_MAP[item.id];
              const isActive = normalizedActiveSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`group inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? item.activeButtonClass
                      : `${item.restButtonClass} ${item.hoverClass} shadow-[0_2px_6px_-2px_rgba(68,51,34,0.08)]`
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? item.activeIconClass
                        : `${item.iconBg} ${item.iconText}`
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        isActive ? SECTION_ANIMATION_MAP[item.id] : "group-hover:scale-110 transition-transform"
                      }`}
                    />
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile & Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng di động và máy tính bảng"
        className={`bottom-toolbar-visible fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md border-t pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(45,35,20,0.08)] transition-colors ${resolvedTheme.headerBgClass}`}
      >
        <div className="max-w-2xl mx-auto grid grid-cols-6 items-center h-[60px] md:h-[62px]">
          {MOBILE_PRIMARY_TABS.map(({ id, label, Icon }) => {
            const isActive = normalizedActiveSection === id && !moreSheetOpen;
            const navMeta = SIDEBAR_NAV_ITEMS.find((n) => n.id === id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleMobileSelect(id)}
                className={`min-w-0 flex flex-col items-center justify-center h-full px-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? navMeta?.mobileActiveTextClass || "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon
                  className={`w-[19px] h-[19px] sm:w-5 sm:h-5 ${
                    isActive
                      ? `stroke-[2.3] ${SECTION_ANIMATION_MAP[id]}`
                      : "stroke-[1.8]"
                  }`}
                />
                <span
                  className={`text-[10px] sm:text-[10.5px] mt-0.5 tracking-tighter sm:tracking-tight whitespace-nowrap truncate max-w-full ${
                    isActive ? "font-bold" : "font-medium"
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreSheetOpen((v) => !v)}
            aria-expanded={moreSheetOpen}
            aria-label="Mở tất cả chức năng học tập"
            className={`min-w-0 flex flex-col items-center justify-center h-full px-0.5 transition-colors cursor-pointer ${
              moreSheetOpen || !isPrimaryMobileTab
                ? visibleNavItems.find((n) => n.id === activeSection)?.mobileActiveTextClass ||
                  "text-emerald-600 dark:text-emerald-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <LayoutGrid
              className={`w-[19px] h-[19px] sm:w-5 sm:h-5 ${
                moreSheetOpen || !isPrimaryMobileTab ? "stroke-[2.3]" : "stroke-[1.8]"
              }`}
            />
            <span
              className={`text-[10px] sm:text-[10.5px] mt-0.5 tracking-tighter sm:tracking-tight whitespace-nowrap truncate max-w-full ${
                moreSheetOpen || !isPrimaryMobileTab ? "font-bold" : "font-medium"
              }`}
            >
              {!isPrimaryMobileTab
                ? visibleNavItems.find((n) => n.id === activeSection)?.mobileLabel ||
                  "Thêm"
                : "Tất cả"}
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile & Tablet "All Modules" Bottom Sheet */}
      {moreSheetOpen && (
        <div
          className="bottom-toolbar-sheet fixed inset-0 z-50 items-end justify-center bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setMoreSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Tất cả học phần HSK 3.0"
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3.5 shadow-2xl max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-1" />

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Chọn học phần HSK 3.0
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void toggleMobileFullscreen()}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    isFullscreen
                      ? resolvedTheme.activeTabClass
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-amber-300 cursor-pointer"
                >
                  {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{theme === "dark" ? "Tối" : "Sáng"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  aria-label="Đóng bảng chọn"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {visibleNavItems.map((item) => {
                const Icon = SECTION_ICON_MAP[item.id];
                const isActive = normalizedActiveSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileSelect(item.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 min-h-[68px] p-2 rounded-2xl border text-center transition-colors cursor-pointer ${
                      isActive
                        ? item.activeButtonClass
                        : `${item.restButtonClass} ${item.hoverClass}`
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${SECTION_ANIMATION_MAP[item.id]}`} />
                    <span className="text-[11px] font-semibold leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {(onOpenDailyRecap || onOpenPreviousDayReview) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onOpenDailyRecap && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      onOpenDailyRecap();
                    }}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/40 border border-emerald-400/80 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Tổng kết hôm nay</span>
                  </button>
                )}
                {onOpenPreviousDayReview && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      onOpenPreviousDayReview();
                    }}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/55 border border-indigo-400/80 dark:border-indigo-700 text-indigo-800 dark:text-indigo-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <History className="w-4 h-4 shrink-0" />
                    <span>Luyện lại hôm trước</span>
                  </button>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSwitchAccount();
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Đổi tài khoản
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onSignOut();
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
