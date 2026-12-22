import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  Moon,
  PenTool,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  User as UserIcon,
} from "lucide-react";
import { type ContactChannel, useAuth } from "../contexts/AuthContext";
import { type ServerUserPayload } from "../services/accountSync";
import { type PortableVaultRecord } from "../utils/accountVault";
import {
  extractInviteCodeFromUrl,
  extractInviterNameFromUrl,
  fetchInvitePreview,
} from "../services/communitySync";
import { type InvitePreview } from "../types/hsk";
import { resolveAvatarUrl } from "../utils/avatar";
import { useAppTheme } from "../utils/theme";
import ResilientImage from "./ResilientImage";
import heroBannerImg from "../assets/images/auth_hero_banner_1795416898868.jpg";
import foundationArtImg from "../assets/images/hsk_foundation_art_1795416898088.jpg";
import conversationArtImg from "../assets/images/hsk_conversation_art_1795416898101.jpg";

type AuthMode = "register" | "login" | "forgot";

export default function AuthScreen({
  initialResetOobCode = null,
  onClearResetOobCode,
}: {
  initialResetOobCode?: string | null;
  onClearResetOobCode?: () => void;
}) {
  const [theme, , toggleTheme] = useAppTheme();
  const {
    authBusy,
    authError,
    authErrorMeta,
    signInWithGoogle,
    quickJoinWorkspace,
    registerWithContact,
    sendFirebasePasswordResetEmail,
    verifyFirebaseResetCode,
    confirmFirebasePasswordReset,
    resetPasswordWithRecovery,
    completeServerRecoverySession,
    restoreFromBackupFile,
    signInWithEmail,
    clearAuthError,
    firebaseEmailPasswordEnabled,
    firebaseProjectId,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(() =>
    initialResetOobCode ? "forgot" : "register"
  );
  const [channel, setChannel] = useState<ContactChannel>("email");

  const [displayName, setDisplayName] = useState("");
  const [quickName, setQuickName] = useState("");
  const [contact, setContact] = useState("");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [forgotVerifyMethod, setForgotVerifyMethod] = useState<"email-link" | "recovery">("email-link");
  const [userToggledForgotMethod, setUserToggledForgotMethod] = useState(false);
  const [resetEmailSending, setResetEmailSending] = useState(false);
  const [resetEmailCooldown, setResetEmailCooldown] = useState(0);
  const [resetEmailMessage, setResetEmailMessage] = useState<string | null>(null);
  const [inAppResetCode, setInAppResetCode] = useState<string | null>(
    initialResetOobCode || null
  );
  const [inAppResetEmail, setInAppResetEmail] = useState<string | null>(null);
  const [inAppResetVerifying, setInAppResetVerifying] = useState(
    Boolean(initialResetOobCode)
  );
  const [showPasteLinkBox, setShowPasteLinkBox] = useState(false);
  const [pastedResetLink, setPastedResetLink] = useState("");
  const [recoveredCredentials, setRecoveredCredentials] = useState<{
    identifier: string;
    password: string;
    methodLabel: string;
    serverSession?: {
      token: string;
      user: ServerUserPayload;
      vault?: PortableVaultRecord | null;
    };
  } | null>(null);
  const [showRecoveredPassword, setShowRecoveredPassword] = useState(true);
  const [copiedRecoveredPassword, setCopiedRecoveredPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showBackupRestore, setShowBackupRestore] = useState(false);
  const [backupFileName, setBackupFileName] = useState("");
  const [backupRawJson, setBackupRawJson] = useState("");
  const [backupPassword, setBackupPassword] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    extractInviteCodeFromUrl()
  );
  const [pendingInviterName, setPendingInviterName] = useState<string | null>(() =>
    extractInviterNameFromUrl()
  );
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(null);

  useEffect(() => {
    const code = extractInviteCodeFromUrl();
    const inviterName = extractInviterNameFromUrl();
    if (inviterName) {
      setPendingInviterName(inviterName);
    }
    if (!code) return;
    setPendingInviteCode(code);
    let active = true;
    void fetchInvitePreview(code).then((preview) => {
      if (active && preview) {
        setInvitePreview(preview);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resetEmailCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetEmailCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetEmailCooldown]);

  useEffect(() => {
    if (!initialResetOobCode) return;
    let active = true;
    setMode("forgot");
    setChannel("email");
    setForgotVerifyMethod("email-link");
    setInAppResetCode(initialResetOobCode);
    setInAppResetEmail(null);
    setInAppResetVerifying(true);
    setLocalError(null);
    clearAuthError();

    void verifyFirebaseResetCode(initialResetOobCode).then((res) => {
      if (!active) return;
      setInAppResetVerifying(false);
      if (!res.ok) {
        setInAppResetCode(null);
        setInAppResetEmail(null);
        setLocalError(res.error);
        onClearResetOobCode?.();
        return;
      }
      setInAppResetEmail(res.email);
      setContact(res.email);
    });

    return () => {
      active = false;
    };
  }, [clearAuthError, initialResetOobCode, onClearResetOobCode, verifyFirebaseResetCode]);

  useEffect(() => {
    if (
      mode === "forgot" &&
      channel === "email" &&
      firebaseEmailPasswordEnabled === false &&
      !inAppResetCode &&
      !initialResetOobCode &&
      !userToggledForgotMethod &&
      forgotVerifyMethod === "email-link"
    ) {
      setForgotVerifyMethod("recovery");
    }
  }, [
    channel,
    firebaseEmailPasswordEnabled,
    forgotVerifyMethod,
    inAppResetCode,
    initialResetOobCode,
    mode,
    userToggledForgotMethod,
  ]);

  const handleQuickEnter = async () => {
    setLocalError(null);
    clearAuthError();
    await quickJoinWorkspace(quickName.trim() || displayName.trim());
  };

  const activeError = localError || authError;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setResetEmailMessage(null);
    setInAppResetCode(null);
    setInAppResetEmail(null);
    setInAppResetVerifying(false);
    setShowPasteLinkBox(false);
    setPastedResetLink("");
    setRecoveredCredentials(null);
    setCopiedRecoveredPassword(false);
    if (initialResetOobCode) {
      onClearResetOobCode?.();
    }
    clearAuthError();
    setPassword("");
    setConfirmPassword("");
    if (nextMode === "forgot") {
      setNewPassword("");
      setConfirmNewPassword("");
      setUserToggledForgotMethod(false);
      setForgotVerifyMethod(
        channel === "email" && firebaseEmailPasswordEnabled !== false
          ? "email-link"
          : "recovery"
      );
    }
  };

  const switchChannel = (nextChannel: ContactChannel) => {
    setChannel(nextChannel);
    setContact("");
    setResetEmailMessage(null);
    setInAppResetCode(null);
    setInAppResetEmail(null);
    setInAppResetVerifying(false);
    setShowPasteLinkBox(false);
    setPastedResetLink("");
    setRecoveredCredentials(null);
    setCopiedRecoveredPassword(false);
    setUserToggledForgotMethod(false);
    setForgotVerifyMethod(
      nextChannel === "email" && firebaseEmailPasswordEnabled !== false
        ? "email-link"
        : "recovery"
    );
    setLocalError(null);
    clearAuthError();
  };

  const handleSendResetEmail = async () => {
    setLocalError(null);
    setResetEmailMessage(null);
    setRecoveredCredentials(null);
    clearAuthError();
    const targetEmail = contact.trim();
    if (!targetEmail) {
      setLocalError("Vui lòng nhập địa chỉ Email / Gmail đã đăng ký.");
      return;
    }
    setResetEmailSending(true);
    try {
      const res = await sendFirebasePasswordResetEmail(targetEmail);
      if (!res.ok) {
        setLocalError(res.error);
        return;
      }
      setResetEmailMessage(res.message);
      setResetEmailCooldown(res.cooldownSeconds);
    } finally {
      setResetEmailSending(false);
    }
  };

  const handleVerifyPastedResetLink = async () => {
    setLocalError(null);
    clearAuthError();
    const raw = pastedResetLink.trim();
    if (!raw) {
      setLocalError("Vui lòng dán đường link đặt lại mật khẩu nhận được trong Gmail.");
      return;
    }

    let extractedCode = raw;
    if (raw.includes("oobCode=")) {
      try {
        const parsed = new URL(raw);
        extractedCode = parsed.searchParams.get("oobCode")?.trim() || "";
      } catch {
        const match = raw.match(/[?&]oobCode=([^&#\s]+)/i);
        extractedCode = match ? decodeURIComponent(match[1]) : "";
      }
    }

    if (!extractedCode) {
      setLocalError("Không tìm thấy mã xác thực (oobCode) trong đường link bạn vừa dán.");
      return;
    }

    setInAppResetVerifying(true);
    try {
      const res = await verifyFirebaseResetCode(extractedCode);
      if (!res.ok) {
        setLocalError(res.error);
        return;
      }
      setInAppResetCode(extractedCode);
      setInAppResetEmail(res.email);
      setContact(res.email);
      setShowPasteLinkBox(false);
      setPastedResetLink("");
      setResetEmailMessage(null);
    } finally {
      setInAppResetVerifying(false);
    }
  };

  const handleLoginWithRecovered = async () => {
    if (!recoveredCredentials) return;
    setLocalError(null);
    clearAuthError();
    if (recoveredCredentials.serverSession) {
      await completeServerRecoverySession(
        recoveredCredentials.serverSession.token,
        recoveredCredentials.serverSession.user,
        recoveredCredentials.serverSession.vault
      );
      return;
    }
    await signInWithEmail(
      recoveredCredentials.identifier,
      recoveredCredentials.password
    );
  };

  const handleSelectBackupFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setLocalError(null);
    clearAuthError();
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setBackupFileName(file.name);
      setBackupRawJson(text);
    } catch {
      setLocalError("Không thể đọc tệp sao lưu đã chọn.");
    }
  };

  const handleRestoreBackupSubmit = async () => {
    setLocalError(null);
    clearAuthError();
    if (!backupRawJson.trim()) {
      setLocalError(
        "Vui lòng chọn tệp sao lưu (.json) hoặc dán Mã sao lưu (HSK30-BK2:...) trước."
      );
      return;
    }
    if (!backupPassword) {
      setLocalError("Vui lòng nhập mật khẩu của tài khoản trong bản sao lưu.");
      return;
    }
    setBackupBusy(true);
    try {
      const res = await restoreFromBackupFile(backupRawJson, backupPassword);
      if (!res.ok) {
        setLocalError(res.error);
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handleGoToPrefilledLogin = () => {
    if (!recoveredCredentials) return;
    const savedId = recoveredCredentials.identifier;
    const savedPw = recoveredCredentials.password;
    switchMode("login");
    setLoginIdentifier(savedId);
    setPassword(savedPw);
    setShowPassword(true);
  };

  const handleCopyRecoveredPassword = async () => {
    if (!recoveredCredentials) return;
    try {
      await navigator.clipboard.writeText(recoveredCredentials.password);
      setCopiedRecoveredPassword(true);
      window.setTimeout(() => setCopiedRecoveredPassword(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (mode === "register") {
      if (!displayName.trim()) {
        setLocalError("Vui lòng nhập họ và tên hiển thị.");
        return;
      }
      if (!contact.trim()) {
        setLocalError(
          channel === "email"
            ? "Vui lòng nhập địa chỉ Email / Gmail."
            : "Vui lòng nhập số điện thoại."
        );
        return;
      }
      if (password.length < 6) {
        setLocalError("Mật khẩu cần tối thiểu 6 ký tự.");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("Mật khẩu xác nhận không khớp.");
        return;
      }
      if (recoveryCode.trim().length < 4) {
        setLocalError(
          "Vui lòng nhập mã bảo mật khôi phục tối thiểu 4 ký tự (dùng khi quên mật khẩu)."
        );
        return;
      }

      await registerWithContact({
        displayName,
        channel,
        contact,
        password,
        recoveryCode,
      });
      return;
    }

    if (mode === "forgot") {
      if (recoveredCredentials) {
        await handleLoginWithRecovered();
        return;
      }

      if (inAppResetCode && inAppResetEmail) {
        if (newPassword.length < 6) {
          setLocalError("Mật khẩu mới cần tối thiểu 6 ký tự.");
          return;
        }
        if (newPassword !== confirmNewPassword) {
          setLocalError("Mật khẩu mới xác nhận không khớp.");
          return;
        }
        const res = await confirmFirebasePasswordReset(
          inAppResetCode,
          newPassword,
          inAppResetEmail
        );
        if (!res.ok) {
          setLocalError(res.error);
          if (res.error.includes("hết hạn")) {
            setInAppResetCode(null);
            setInAppResetEmail(null);
            onClearResetOobCode?.();
          }
          return;
        }
        setRecoveredCredentials({
          identifier: res.email || inAppResetEmail,
          password: newPassword,
          methodLabel: "Email khôi phục Firebase",
        });
        setShowRecoveredPassword(true);
        setCopiedRecoveredPassword(false);
        setNewPassword("");
        setConfirmNewPassword("");
        setInAppResetCode(null);
        setInAppResetEmail(null);
        onClearResetOobCode?.();
        return;
      }

      if (!contact.trim()) {
        setLocalError(
          channel === "email"
            ? "Vui lòng nhập Email / Gmail đã đăng ký."
            : "Vui lòng nhập số điện thoại đã đăng ký."
        );
        return;
      }

      const usingFirebaseEmail = channel === "email" && forgotVerifyMethod === "email-link";
      if (usingFirebaseEmail) {
        await handleSendResetEmail();
        return;
      }

      const cleanRecovery = recoveryCode.trim();
      if (!cleanRecovery) {
        setLocalError("Vui lòng nhập mã bảo mật khôi phục bạn đã tạo khi đăng ký.");
        return;
      }

      if (newPassword.length < 6) {
        setLocalError("Mật khẩu mới cần tối thiểu 6 ký tự.");
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setLocalError("Mật khẩu mới xác nhận không khớp.");
        return;
      }

      const recoveryRes = await resetPasswordWithRecovery({
        channel,
        contact,
        recoveryCode: cleanRecovery,
        newPassword,
      });
      if (recoveryRes.ok) {
        setRecoveredCredentials({
          identifier:
            recoveryRes.user.email || recoveryRes.user.phone || contact.trim(),
          password: newPassword,
          methodLabel: "Mã bảo mật khôi phục",
          serverSession: {
            token: recoveryRes.token,
            user: recoveryRes.user,
            vault: recoveryRes.vault,
          },
        });
        setShowRecoveredPassword(true);
        setCopiedRecoveredPassword(false);
        setNewPassword("");
        setConfirmNewPassword("");
        setRecoveryCode("");
      }
      return;
    }

    if (!loginIdentifier.trim() || !password) {
      setLocalError("Vui lòng nhập đầy đủ Email / SĐT và mật khẩu.");
      return;
    }
    await signInWithEmail(loginIdentifier, password);
  };

  const softInputClass =
    "w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-[#F2F8F4] hover:bg-[#E9F4ED] dark:bg-slate-800/85 dark:hover:bg-slate-800 border border-emerald-200/70 dark:border-slate-700/80 rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-emerald-400/80 dark:focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/30 transition-all";

  const renderChannelToggle = () => (
    <div className="space-y-1">
      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
        {mode === "register" ? "Đăng ký bằng" : "Khôi phục bằng"}
      </span>
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1F7F3] dark:bg-slate-800/90 rounded-full border border-emerald-200/60 dark:border-slate-700/70">
        <button
          type="button"
          onClick={() => switchChannel("email")}
          className={`min-h-[34px] px-3 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap border ${
            channel === "email"
              ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-400/35 shadow-xs"
              : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Email / Gmail</span>
        </button>
        <button
          type="button"
          onClick={() => switchChannel("phone")}
          className={`min-h-[34px] px-3 text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap border ${
            channel === "phone"
              ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-400/35 shadow-xs"
              : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Số điện thoại</span>
        </button>
      </div>
    </div>
  );

  const renderContactInput = (inputId: string) => (
    <div className="space-y-1">
      <label htmlFor={inputId} className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
        {channel === "email" ? "Địa chỉ Email / Gmail" : "Số điện thoại"}
      </label>
      <div className="relative">
        {channel === "email" ? (
          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        ) : (
          <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          id={inputId}
          type={channel === "email" ? "email" : "tel"}
          inputMode={channel === "email" ? "email" : "tel"}
          autoComplete={channel === "email" ? "email" : "tel"}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder={
            channel === "email" ? "hocvien@gmail.com" : "0912 345 678"
          }
          maxLength={254}
          className={softInputClass}
        />
      </div>
    </div>
  );

  const inviterAvatar = invitePreview ? resolveAvatarUrl(invitePreview.photoURL) : null;

  return (
    <div className="min-h-screen bg-[#F6FBF8] dark:bg-slate-950 bg-[radial-gradient(circle_at_top_left,_rgba(110,231,183,0.14),_transparent_45%),radial-gradient(circle_at_bottom_right,_rgba(167,243,208,0.10),_transparent_45%)] text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <header className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-emerald-100/90 dark:border-slate-800/80">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-300 to-teal-400 text-emerald-950 font-hanzi font-bold text-base flex items-center justify-center shadow-[0_6px_14px_-4px_rgba(16,185,129,0.28)]">
              学
            </span>
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Hán Ngữ HSK 3.0
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-xs sm:text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Lộ trình 9 cấp · Thi lên cấp &amp; XP
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F1F7F3] dark:bg-slate-800 hover:bg-[#E4F1E9] dark:hover:bg-slate-700 border border-emerald-200/60 dark:border-slate-700 text-emerald-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline text-slate-700 dark:text-slate-200">
                {theme === "dark" ? "Tối" : "Sáng"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-3.5 sm:px-6 py-4 sm:py-6">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
          {/* Left Visual Showcase Column */}
          <section className="lg:col-span-7 hidden sm:flex flex-col justify-between gap-4">
            <div className="relative rounded-[28px] overflow-hidden border border-emerald-100/90 dark:border-slate-800 bg-slate-900 aspect-[16/10] min-h-[220px] max-h-[410px] shadow-[0_18px_42px_-16px_rgba(15,23,42,0.16)]">
              <ResilientImage
                src={heroBannerImg}
                alt="Không gian học thư pháp và tiếng Trung HSK 3.0"
                className="w-full h-full object-cover"
                fallbackTitle="Hán Ngữ HSK 3.0 · Lộ trình 3 bậc 9 cấp"
                fallbackIcon={<BookOpen className="w-8 h-8 text-emerald-400" />}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7 text-white space-y-1.5">
                <p className="font-hanzi text-sm sm:text-base text-emerald-200 tracking-wide">
                  学而时习之 · 不亦说乎
                </p>
                <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight leading-snug text-balance">
                  Chinh phục tiếng Trung HSK 1–9 theo lộ trình thi lên cấp
                </h1>
                <p className="text-xs sm:text-sm text-slate-200/90 max-w-xl leading-relaxed">
                  Tích lũy điểm kinh nghiệm qua từ vựng, luyện viết bút thuận, nghe video minh họa và vượt qua bài test từng cấp để mở khóa HSK 1 đến HSK 9.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white/95 dark:bg-slate-900/95 border border-emerald-100/90 dark:border-slate-800 rounded-[24px] overflow-hidden flex items-stretch shadow-[0_12px_30px_-14px_rgba(15,23,42,0.08)] transition-all duration-200 hover:-translate-y-0.5">
                <div className="w-24 sm:w-28 shrink-0 bg-slate-100 dark:bg-slate-800">
                  <ResilientImage
                    src={foundationArtImg}
                    alt="Luyện viết chữ Hán theo đúng thứ tự nét bút thuận"
                    className="w-full h-full object-cover"
                    fallbackTitle="Bút thuận"
                    fallbackIcon={<PenTool className="w-5 h-5 text-emerald-500" />}
                  />
                </div>
                <div className="p-3.5 sm:p-4 flex flex-col justify-center space-y-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Từ vựng &amp; Cấp độ XP
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Thẻ từ HSK 1–9, bút thuận tương tác và biểu đồ tiến độ hàng tuần.
                  </p>
                </div>
              </div>

              <div className="bg-white/95 dark:bg-slate-900/95 border border-emerald-100/90 dark:border-slate-800 rounded-[24px] overflow-hidden flex items-stretch shadow-[0_12px_30px_-14px_rgba(15,23,42,0.08)] transition-all duration-200 hover:-translate-y-0.5">
                <div className="w-24 sm:w-28 shrink-0 bg-slate-100 dark:bg-slate-800">
                  <ResilientImage
                    src={conversationArtImg}
                    alt="Luyện nghe, tập nói và giao tiếp đối thoại AI"
                    className="w-full h-full object-cover"
                    fallbackTitle="Nghe nói AI"
                    fallbackIcon={<Headphones className="w-5 h-5 text-emerald-500" />}
                  />
                </div>
                <div className="p-3.5 sm:p-4 flex flex-col justify-center space-y-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    90 Đề thi &amp; Test lên cấp
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Hoàn thành bài kiểm tra từng bậc HSK để mở khóa cấp độ tiếp theo.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Right Auth Card */}
          <section className="lg:col-span-5 flex flex-col justify-center">
            <div className="w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-emerald-100/90 dark:border-slate-800 rounded-[28px] overflow-hidden shadow-[0_20px_48px_-16px_rgba(16,185,129,0.10)] p-5 sm:p-6 space-y-3.5 sm:space-y-4">
              {/* Heading */}
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300 leading-tight">
                  {mode === "login" ? (
                    <>
                      Xin chào,
                      <br />
                      Chào mừng trở lại.
                    </>
                  ) : mode === "forgot" ? (
                    <>
                      Khôi phục mật khẩu,
                      <br />
                      Tiếp tục hành trình.
                    </>
                  ) : (
                    <>
                      Bắt đầu học ngay,
                      <br />
                      Tạo hồ sơ HSK 3.0.
                    </>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {mode === "register"
                    ? "Đăng ký bằng Email/Gmail hoặc Số điện thoại kèm mã bảo mật."
                    : mode === "forgot"
                      ? channel === "email" && forgotVerifyMethod === "email-link"
                        ? "Nhập Gmail đã đăng ký để nhận email đặt lại mật khẩu tự động từ hệ thống."
                        : "Nhập Email/SĐT cùng mã bảo mật đã thiết lập để đặt lại mật khẩu."
                      : "Đăng nhập để đồng bộ tiến độ, điểm kinh nghiệm XP và cấp độ HSK."}
                </p>
              </div>

              {(invitePreview || pendingInviteCode) && (
                <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/85 dark:border-emerald-500/35 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    {inviterAvatar ? (
                      <img
                        src={inviterAvatar}
                        alt={invitePreview?.displayName || "Người mời"}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover shrink-0 border border-emerald-200 dark:border-emerald-500/40"
                      />
                    ) : (
                      <span className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-emerald-950 dark:text-slate-100 truncate">
                        {invitePreview
                          ? `Lời mời từ ${invitePreview.displayName}`
                          : pendingInviterName
                            ? `Lời mời từ ${pendingInviterName} · Mã ${pendingInviteCode}`
                            : `Lời mời học HSK 3.0 · Mã ${pendingInviteCode}`}
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
                        {invitePreview
                          ? `Cấp ${invitePreview.userLevel} · ${invitePreview.levelTitle} · Kết nối & nhận +50 XP`
                          : "Vào trực tiếp ứng dụng để kết nối bạn bè & nhận +50 XP"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      placeholder="Tên của bạn (tùy chọn)"
                      maxLength={80}
                      className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs bg-white/95 dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-700/60 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleQuickEnter()}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#86E6BD] to-[#67D5A7] hover:from-[#72DDB0] hover:to-[#56C898] disabled:opacity-60 text-emerald-950 font-bold text-xs whitespace-nowrap cursor-pointer shadow-xs transition-all"
                    >
                      {authBusy ? "Đang vào..." : "Vào học ngay →"}
                    </button>
                  </div>
                </div>
              )}

              {mode !== "forgot" ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1F7F3] dark:bg-slate-800/90 rounded-full border border-emerald-200/60 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className={`min-h-[36px] text-xs sm:text-sm font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap border ${
                      mode === "register"
                        ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-400/35 shadow-xs"
                        : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Đăng ký
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`min-h-[36px] text-xs sm:text-sm font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap border ${
                      mode === "login"
                        ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-400/35 shadow-xs"
                        : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Đăng nhập
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại đăng nhập</span>
                </button>
              )}

              {activeError && (
                <div
                  role="alert"
                  className="bg-red-50/90 dark:bg-red-950/40 border border-red-200/80 dark:border-red-800 rounded-2xl p-3 space-y-2 text-xs text-red-900 dark:text-red-200"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed flex-1">{activeError}</p>
                  </div>
                  {mode === "register" &&
                    /(đã được đăng ký|chuyển sang tab đăng nhập|mỗi email chỉ|mỗi số điện thoại chỉ)/i.test(
                      activeError
                    ) && (
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={() => {
                            const prefill = contact.trim();
                            switchMode("login");
                            if (prefill) {
                              setLoginIdentifier(prefill);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-100/90 hover:bg-red-200/90 dark:bg-red-900/60 dark:hover:bg-red-900 text-red-900 dark:text-red-100 font-semibold text-[11px] transition-colors cursor-pointer"
                        >
                          <span>Chuyển sang Đăng nhập với tài khoản này →</span>
                        </button>
                      </div>
                    )}
                  {mode === "login" &&
                    authErrorMeta &&
                    (authErrorMeta.code === "EMAIL_GOOGLE_NO_PASSWORD" ||
                      authErrorMeta.code === "ACCOUNT_NOT_FOUND") && (
                      <div className="pl-6 flex flex-wrap items-center gap-2 pt-0.5">
                        {(Boolean(authErrorMeta.email) ||
                          loginIdentifier.includes("@")) && (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void signInWithGoogle()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-[11px] transition-colors cursor-pointer"
                          >
                            <span>Tiếp tục nhanh bằng Google</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowBackupRestore(true);
                            setLocalError(null);
                            clearAuthError();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800/80 hover:bg-red-50 dark:hover:bg-red-950/60 text-red-900 dark:text-red-100 font-semibold text-[11px] transition-colors cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Khôi phục từ tệp / Mã sao lưu</span>
                        </button>
                        {authErrorMeta.code === "ACCOUNT_NOT_FOUND" && (
                          <button
                            type="button"
                            onClick={() => {
                              const prefill =
                                authErrorMeta.email ||
                                authErrorMeta.phone ||
                                loginIdentifier.trim();
                              const isPhone =
                                Boolean(authErrorMeta.phone) ||
                                (Boolean(prefill) &&
                                  !prefill.includes("@") &&
                                  /^\+?\d[\d\s.\-()]{5,}$/.test(prefill));
                              switchMode("register");
                              setChannel(isPhone ? "phone" : "email");
                              if (prefill) {
                                setContact(prefill);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-100/90 hover:bg-red-200/90 dark:bg-red-900/60 dark:hover:bg-red-900 text-red-900 dark:text-red-100 font-semibold text-[11px] transition-colors cursor-pointer"
                          >
                            <span>Đăng ký tài khoản mới →</span>
                          </button>
                        )}
                      </div>
                    )}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5 sm:space-y-3">
                {mode === "register" && (
                  <>
                    <div className="space-y-1">
                      <label
                        htmlFor="auth-display-name"
                        className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Họ và tên hiển thị
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-display-name"
                          type="text"
                          autoComplete="name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Ví dụ: Phạm Văn Chung"
                          maxLength={120}
                          className={softInputClass}
                        />
                      </div>
                    </div>

                    {renderChannelToggle()}
                    {renderContactInput("register-contact")}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="register-password"
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Mật khẩu
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="register-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Từ 6 ký tự"
                            className={`${softInputClass} pr-9`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="register-confirm-password"
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Xác nhận mật khẩu
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="register-confirm-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Nhập lại"
                            className={softInputClass}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="register-recovery-code"
                        className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Mã bảo mật khôi phục (dùng khi quên mật khẩu)
                      </label>
                      <div className="relative">
                        <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="register-recovery-code"
                          type="text"
                          autoComplete="off"
                          value={recoveryCode}
                          onChange={(e) => setRecoveryCode(e.target.value)}
                          placeholder="Ví dụ: PIN 4-6 số hoặc từ khóa bí mật"
                          maxLength={64}
                          className={softInputClass}
                        />
                      </div>
                    </div>
                  </>
                )}

                {mode === "login" && (
                  <>
                    <div className="space-y-1">
                      <label
                        htmlFor="login-identifier"
                        className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Email / Gmail hoặc Số điện thoại
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-identifier"
                          type="text"
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="hocvien@gmail.com hoặc 0912 345 678"
                          maxLength={254}
                          className={softInputClass}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Mật khẩu
                        </label>
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                        >
                          Quên mật khẩu?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Nhập mật khẩu của bạn"
                          className={`${softInputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {mode === "forgot" && (
                  <>
                    {recoveredCredentials ? (
                      <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/90 dark:border-emerald-700/70 rounded-2xl p-4 space-y-3 text-xs">
                        <div className="flex items-start gap-2.5">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <div className="space-y-0.5 flex-1">
                            <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                              Khôi phục mật khẩu thành công!
                            </p>
                            <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300 leading-relaxed">
                              Mật khẩu mới của bạn đã được cập nhật qua {recoveredCredentials.methodLabel}. Hãy lưu lại thông tin bên dưới để đăng nhập.
                            </p>
                          </div>
                        </div>

                        <div className="bg-white/95 dark:bg-slate-900/90 border border-emerald-200/80 dark:border-slate-700 rounded-xl p-3 space-y-2.5">
                          <div>
                            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Tài khoản đăng nhập
                            </span>
                            <p className="font-semibold text-slate-900 dark:text-slate-100 break-all mt-0.5">
                              {recoveredCredentials.identifier}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Mật khẩu mới đã khôi phục
                            </span>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <code className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-200/70 dark:border-emerald-800/70 break-all select-all">
                                {showRecoveredPassword
                                  ? recoveredCredentials.password
                                  : "•".repeat(Math.max(8, recoveredCredentials.password.length))}
                              </code>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setShowRecoveredPassword((v) => !v)}
                                  aria-label={showRecoveredPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
                                >
                                  {showRecoveredPassword ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyRecoveredPassword()}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/60 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-semibold text-[11px] cursor-pointer transition-colors"
                                >
                                  {copiedRecoveredPassword ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Đã chép</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Sao chép</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleGoToPrefilledLogin}
                          className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-emerald-200/80 dark:border-slate-700 text-emerald-700 dark:text-emerald-300 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Về màn hình đăng nhập (điền sẵn tài khoản &amp; mật khẩu)
                        </button>
                      </div>
                    ) : inAppResetVerifying ? (
                      <div className="bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800 rounded-2xl p-4 flex items-center gap-3 text-xs text-emerald-900 dark:text-emerald-200">
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-300 shrink-0" />
                        <span>Đang xác minh liên kết đặt lại mật khẩu...</span>
                      </div>
                    ) : inAppResetCode && inAppResetEmail ? (
                      <>
                        <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/85 dark:border-emerald-800 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <p className="leading-relaxed flex-1">
                            Đặt lại mật khẩu mới cho tài khoản{" "}
                            <span className="font-bold">{inAppResetEmail}</span>. Sau khi lưu, mật khẩu mới sẽ được hiển thị lại để bạn xác nhận trước khi vào học.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label
                              htmlFor="inapp-reset-new-password"
                              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                            >
                              Mật khẩu mới
                            </label>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                id="inapp-reset-new-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Từ 6 ký tự"
                                className={`${softInputClass} pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="inapp-reset-confirm-password"
                              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                            >
                              Xác nhận mật khẩu
                            </label>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                id="inapp-reset-confirm-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                value={confirmNewPassword}
                                onChange={(e) => setConfirmNewPassword(e.target.value)}
                                placeholder="Nhập lại"
                                className={softInputClass}
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {renderChannelToggle()}

                        {channel === "email" ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor="forgot-contact"
                                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                              >
                                Gmail / Email đã đăng ký
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  setUserToggledForgotMethod(true);
                                  setForgotVerifyMethod((prev) =>
                                    prev === "email-link" ? "recovery" : "email-link"
                                  );
                                  setResetEmailMessage(null);
                                  setShowPasteLinkBox(false);
                                  setLocalError(null);
                                  clearAuthError();
                                }}
                                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                              >
                                {forgotVerifyMethod === "email-link"
                                  ? "Dùng mã bảo mật thay thế"
                                  : "Gửi email khôi phục tự động"}
                              </button>
                            </div>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                id="forgot-contact"
                                type="email"
                                inputMode="email"
                                autoComplete="email"
                                value={contact}
                                onChange={(e) => {
                                  setContact(e.target.value);
                                  setResetEmailMessage(null);
                                }}
                                placeholder="hocvien@gmail.com"
                                maxLength={254}
                                className={softInputClass}
                              />
                            </div>
                            {forgotVerifyMethod === "email-link" ? (
                              <div className="space-y-1.5 pt-0.5">
                                {firebaseEmailPasswordEnabled === false && (
                                  <div className="bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/85 dark:border-amber-800/70 rounded-2xl p-2.5 space-y-1.5 text-[11px] text-amber-950 dark:text-amber-200">
                                    <p className="leading-relaxed">
                                      Dự án Firebase ({firebaseProjectId || "ecstatic-display-t4cnq"}) hiện mới bật đăng nhập Google, chưa bật Email/Mật khẩu nên không thể gửi link đặt lại mật khẩu cho các tài khoản đăng ký bằng Email trên ứng dụng.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setUserToggledForgotMethod(true);
                                        setForgotVerifyMethod("recovery");
                                        setResetEmailMessage(null);
                                        setShowPasteLinkBox(false);
                                        setLocalError(null);
                                        clearAuthError();
                                      }}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/60 dark:hover:bg-amber-900 text-amber-900 dark:text-amber-100 font-semibold transition-colors cursor-pointer"
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      <span>Chuyển sang Mã bảo mật khôi phục</span>
                                    </button>
                                  </div>
                                )}
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                  Chỉ bấm gửi 1 lần và mở link trong email mới nhất (dưới cùng chuỗi Gmail); gửi lần mới sẽ hủy link cũ.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setShowPasteLinkBox((v) => !v)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                >
                                  <Link2 className="w-3 h-3" />
                                  <span>
                                    {showPasteLinkBox
                                      ? "Ẩn ô dán link từ Gmail"
                                      : "Đã nhận link Gmail? Dán link để đổi & xem mật khẩu ngay trong app"}
                                  </span>
                                </button>
                              </div>
                            ) : (
                              firebaseEmailPasswordEnabled === false && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
                                  Tài khoản đăng ký bằng Email + mật khẩu sử dụng{" "}
                                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                                    Mã bảo mật khôi phục
                                  </span>{" "}
                                  (đã tạo lúc đăng ký) để đổi &amp; xem ngay mật khẩu mới. Nếu trước đây bạn vào bằng Google, hãy bấm nút{" "}
                                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                                    Tiếp tục nhanh bằng Google
                                  </span>{" "}
                                  bên dưới.
                                </p>
                              )
                            )}
                          </div>
                        ) : (
                          renderContactInput("forgot-contact")
                        )}

                        {channel === "email" &&
                          forgotVerifyMethod === "email-link" &&
                          showPasteLinkBox && (
                            <div className="bg-[#F2F8F4] dark:bg-slate-800/80 border border-emerald-200/80 dark:border-slate-700 rounded-2xl p-3 space-y-2">
                              <label
                                htmlFor="paste-reset-link"
                                className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                              >
                                Dán đường link đặt lại mật khẩu từ thư Gmail mới nhất
                              </label>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  id="paste-reset-link"
                                  type="text"
                                  value={pastedResetLink}
                                  onChange={(e) => setPastedResetLink(e.target.value)}
                                  placeholder="https://ecstatic-display-t4cnq.firebaseapp.com/__/auth/action?..."
                                  className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleVerifyPastedResetLink()}
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  Mở form đổi mật khẩu
                                </button>
                              </div>
                            </div>
                          )}

                        {resetEmailMessage && (
                          <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/85 dark:border-emerald-800 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <p className="leading-relaxed flex-1">{resetEmailMessage}</p>
                          </div>
                        )}

                        {(channel !== "email" || forgotVerifyMethod === "recovery") && (
                          <>
                            <div className="space-y-1.5">
                              <label
                                htmlFor="forgot-recovery-code"
                                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                              >
                                Mã bảo mật khôi phục
                              </label>
                              <div className="relative">
                                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  id="forgot-recovery-code"
                                  type="text"
                                  autoComplete="off"
                                  value={recoveryCode}
                                  onChange={(e) => setRecoveryCode(e.target.value)}
                                  placeholder="Nhập mã bảo mật đã lưu khi đăng ký"
                                  maxLength={64}
                                  className={softInputClass}
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="space-y-1">
                                <label
                                  htmlFor="forgot-new-password"
                                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  Mật khẩu mới
                                </label>
                                <div className="relative">
                                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    id="forgot-new-password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Từ 6 ký tự"
                                    className={`${softInputClass} pr-9`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                  >
                                    {showPassword ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <label
                                  htmlFor="forgot-confirm-new-password"
                                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  Xác nhận mật khẩu
                                </label>
                                <div className="relative">
                                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    id="forgot-confirm-new-password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    value={confirmNewPassword}
                                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                                    placeholder="Nhập lại"
                                    className={softInputClass}
                                  />
                                </div>
                              </div>
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}

                <button
                  type="submit"
                  disabled={
                    authBusy ||
                    resetEmailSending ||
                    inAppResetVerifying ||
                    (mode === "forgot" &&
                      !recoveredCredentials &&
                      !inAppResetCode &&
                      channel === "email" &&
                      forgotVerifyMethod === "email-link" &&
                      resetEmailCooldown > 0)
                  }
                  className="w-full min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-[#86E6BD] to-[#67D5A7] hover:from-[#72DDB0] hover:to-[#56C898] disabled:opacity-60 text-emerald-950 rounded-full font-bold text-sm flex items-center justify-center gap-2 shadow-[0_8px_20px_-8px_rgba(110,231,183,0.55)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2"
                >
                  {authBusy || resetEmailSending || inAppResetVerifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : mode === "register" ? (
                    <span>Tạo tài khoản &amp; Bắt đầu học</span>
                  ) : mode === "forgot" ? (
                    recoveredCredentials ? (
                      <span>Đăng nhập ngay với mật khẩu này</span>
                    ) : inAppResetCode && inAppResetEmail ? (
                      <span>Xác nhận đổi mật khẩu mới</span>
                    ) : channel === "email" && forgotVerifyMethod === "email-link" ? (
                      resetEmailCooldown > 0 ? (
                        <span>Gửi lại email khôi phục ({resetEmailCooldown}s)</span>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Gửi email đặt lại mật khẩu</span>
                        </>
                      )
                    ) : (
                      <span>Khôi phục mật khẩu mới</span>
                    )
                  ) : (
                    <span>Đăng nhập</span>
                  )}
                </button>
              </form>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200/80 dark:border-slate-700" />
                <span className="shrink-0 mx-3 text-xs text-slate-400">hoặc</span>
                <div className="flex-grow border-t border-slate-200/80 dark:border-slate-700" />
              </div>

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                className="w-full min-h-[42px] px-4 py-2 bg-[#F1F7F3] dark:bg-slate-800 hover:bg-[#E4F1E9] dark:hover:bg-slate-700 border border-emerald-200/65 dark:border-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 rounded-full font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M21.8 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.47Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M6.28 13.74a6 6 0 0 1 0-3.48V7.62H2.87a10 10 0 0 0 0 8.76l3.41-2.64Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2A10 10 0 0 0 2.87 7.62l3.41 2.64C7.09 7.85 9.34 6.05 12 6.05Z"
                  />
                </svg>
                <span>Tiếp tục nhanh bằng Google</span>
              </button>

              {!(invitePreview || pendingInviteCode) && (
                <button
                  type="button"
                  onClick={() => void handleQuickEnter()}
                  disabled={authBusy}
                  className="w-full min-h-[38px] px-4 py-1.5 bg-transparent hover:bg-[#F1F7F3] dark:hover:bg-slate-800/70 border border-emerald-200/60 dark:border-slate-700/80 disabled:opacity-60 text-emerald-700 dark:text-emerald-300 rounded-full font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Vào học ngay (Không cần đăng ký)</span>
                </button>
              )}

              {(mode === "login" || mode === "forgot") && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowBackupRestore((v) => !v);
                      setLocalError(null);
                      clearAuthError();
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {showBackupRestore
                        ? "Ẩn khôi phục bản sao lưu"
                        : "Chuyển thiết bị? Khôi phục từ tệp hoặc mã sao lưu"}
                    </span>
                  </button>

                  {showBackupRestore && (
                    <div className="mt-2.5 text-left bg-[#F2F8F4] dark:bg-slate-800/85 border border-emerald-200/80 dark:border-slate-700 rounded-2xl p-3 space-y-2.5 text-xs">
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        Chọn tệp sao lưu (<span className="font-mono">.json</span>) hoặc dán trực tiếp <strong>Mã sao lưu</strong> (<span className="font-mono">HSK30-BK2:...</span>), sau đó nhập mật khẩu tài khoản để khôi phục nguyên vẹn dữ liệu sang máy mới.
                      </p>
                      <label className="w-full min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700 rounded-xl flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer hover:border-emerald-400">
                        <span className="truncate">
                          {backupFileName || "Chọn tệp sao lưu (.json)..."}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                          Duyệt tệp
                        </span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={(e) => void handleSelectBackupFile(e)}
                          className="sr-only"
                        />
                      </label>

                      <textarea
                        rows={2}
                        value={backupRawJson}
                        onChange={(e) => {
                          setBackupFileName("");
                          setBackupRawJson(e.target.value);
                        }}
                        placeholder="Hoặc dán Mã sao lưu (HSK30-BK2:...) / nội dung JSON vào đây"
                        className="w-full px-3 py-2 text-[11px] font-mono bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                      />

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          value={backupPassword}
                          onChange={(e) => setBackupPassword(e.target.value)}
                          placeholder="Mật khẩu tài khoản sao lưu"
                          className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                        />
                        <button
                          type="button"
                          disabled={authBusy || backupBusy}
                          onClick={() => void handleRestoreBackupSubmit()}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-xs whitespace-nowrap cursor-pointer transition-colors"
                        >
                          {backupBusy ? "Đang khôi phục..." : "Khôi phục ngay"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-emerald-100/90 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
          <span>Hán Ngữ HSK 3.0 · Lộ trình 3 bậc 9 cấp (HSK 1 – HSK 9)</span>
          <span>Hệ thống tài khoản, Kinh nghiệm XP &amp; Thi lên cấp HSK 1–9</span>
        </div>
      </footer>
    </div>
  );
}
