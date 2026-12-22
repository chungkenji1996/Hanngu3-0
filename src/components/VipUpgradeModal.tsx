import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import QRCode from "qrcode";
import {
  Check,
  Clock,
  Copy,
  Crown,
  ImagePlus,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import type {
  BankTransferConfig,
  StudentVipStatusResponse,
  TopUpRequest,
} from "../types/hsk";
import {
  LIFETIME_VIP_PLAN,
  TRIAL_DURATION_DAYS,
  TRIAL_LIMITS,
  VIP_PLANS,
  VIP_TIER_LABELS,
  computeVipPlanOriginalPrice,
  computeVipPlanPrice,
  formatDailyRateVnd,
  formatDurationLabel,
  formatRemainingTimeVi,
  formatVnd,
  getDefaultDurationForPlan,
  getDurationOptionsForPlan,
  getPlanDailyEquivalent,
  getPlanDiscountPercent,
  getPlanMonthlyEquivalent,
  getVipAccessRank,
  isTrialCurrentlyActive,
  normalizeDurationDays,
  type VipDurationDays,
  type VipPlanId,
} from "../utils/vipPlans";
import {
  compressBillImageFile,
  createTopUpRequestApi,
  purchaseVipWithBalanceApi,
  uploadTopUpBillApi,
} from "../services/vipAndChatSync";
import { saveStudentTopUpToFirestore } from "../services/firestorePersistence";
import { getShortStudentCode } from "../utils/studentDisplay";
import {
  DEFAULT_OWNER_BANK_CONFIG,
  OWNER_DEFAULT_VIETQR_IMAGE,
  buildVietQrPayload,
  generateMemberTransferCode,
  isOwnerDefaultVietcombank,
} from "../utils/vietQr";

interface VipUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  isOwnerAdmin: boolean;
  vipStatus: StudentVipStatusResponse | null;
  getAuthToken: () => Promise<string | null>;
  onRefreshStatus: () => Promise<void>;
  defaultPlanId?: VipPlanId;
}

function formatViDate(iso?: string | null): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function VipUpgradeModal({
  open,
  onClose,
  isOwnerAdmin,
  vipStatus,
  getAuthToken,
  onRefreshStatus,
  defaultPlanId,
}: VipUpgradeModalProps) {
  const initialPlan: VipPlanId = defaultPlanId || "vip2";
  const [selectedPlan, setSelectedPlan] = useState<VipPlanId>(initialPlan);
  const [selectedDuration, setSelectedDuration] = useState<VipDurationDays>(
    getDefaultDurationForPlan(initialPlan)
  );
  const [amountInput, setAmountInput] = useState<string>(
    String(computeVipPlanPrice(initialPlan, getDefaultDurationForPlan(initialPlan)))
  );
  const [transferNote, setTransferNote] = useState("");
  const [billPreview, setBillPreview] = useState<{ dataUrl: string; fileName: string } | null>(
    null
  );
  const [compressingBill, setCompressingBill] = useState(false);
  const [uploadingReqId, setUploadingReqId] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<VipPlanId | null>(null);
  const [submittingTopUp, setSubmittingTopUp] = useState(false);
  const [createdRequest, setCreatedRequest] = useState<TopUpRequest | null>(null);
  const [orderDraft, setOrderDraft] = useState<{
    planId: VipPlanId;
    durationDays?: VipDurationDays;
    amountVnd: number;
    transferCode: string;
    createdAt: string;
  } | null>(null);
  const [autoTransferCode, setAutoTransferCode] = useState<string>("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [previewBillUrl, setPreviewBillUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const checkoutRef = useRef<HTMLDivElement | null>(null);

  const memberUid = vipStatus?.uid || "";
  const memberShortCode = getShortStudentCode(memberUid);
  const bankConfig: BankTransferConfig =
    vipStatus?.bankConfig &&
    vipStatus.bankConfig.accountNumber &&
    vipStatus.bankConfig.accountNumber !== "—" &&
    vipStatus.bankConfig.bankName !== "Chưa cấu hình ngân hàng"
      ? vipStatus.bankConfig
      : { ...DEFAULT_OWNER_BANK_CONFIG };

  useEffect(() => {
    if (!open) return;
    const plan: VipPlanId = defaultPlanId || selectedPlan;
    const dur = normalizeDurationDays(
      defaultPlanId ? getDefaultDurationForPlan(defaultPlanId) : selectedDuration,
      plan
    );
    if (defaultPlanId) {
      setSelectedPlan(defaultPlanId);
    }
    setSelectedDuration(dur);
    setAmountInput(String(computeVipPlanPrice(plan, dur)));
    setCreatedRequest(null);
    setOrderDraft(null);
    setBillPreview(null);
    setAutoTransferCode(
      generateMemberTransferCode(memberUid, bankConfig.transferNotePrefix || "HSK")
    );
    setNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultPlanId]);

  useEffect(() => {
    if (!open || !memberUid) return;
    setAutoTransferCode((prev) =>
      prev && prev.includes(memberShortCode)
        ? prev
        : generateMemberTransferCode(memberUid, bankConfig.transferNotePrefix || "HSK")
    );
  }, [open, memberUid, memberShortCode, bankConfig.transferNotePrefix]);

  const parsedQrAmount = useMemo(() => {
    if (orderDraft) return orderDraft.amountVnd;
    if (createdRequest) return createdRequest.amountVnd;
    const raw = Math.floor(Number(amountInput.replace(/[^\d]/g, "")));
    if (Number.isFinite(raw) && raw >= 1000) return raw;
    return computeVipPlanPrice(
      selectedPlan,
      normalizeDurationDays(selectedDuration, selectedPlan)
    );
  }, [orderDraft, createdRequest, amountInput, selectedPlan, selectedDuration]);

  const displayedTransferCode = useMemo(() => {
    if (orderDraft?.transferCode) return orderDraft.transferCode;
    if (createdRequest?.transferCode) return createdRequest.transferCode;
    return autoTransferCode || generateMemberTransferCode(memberUid, bankConfig.transferNotePrefix || "HSK");
  }, [orderDraft, createdRequest, autoTransferCode, memberUid, bankConfig.transferNotePrefix]);

  // Only generate VietQR payload AFTER the student clicks "Tạo đơn yêu cầu nạp tiền"
  const vietQrPayload = useMemo(() => {
    if (!open || !orderDraft) return null;
    return buildVietQrPayload({
      bankName: bankConfig.bankName,
      bankBin: bankConfig.bankBin,
      accountNumber: bankConfig.accountNumber,
      amountVnd: orderDraft.amountVnd,
      transferContent: orderDraft.transferCode,
    });
  }, [open, orderDraft, bankConfig.bankName, bankConfig.bankBin, bankConfig.accountNumber]);

  const isDefaultOwnerVcb = isOwnerDefaultVietcombank(
    bankConfig.bankName,
    bankConfig.accountNumber
  );

  useEffect(() => {
    let cancelled = false;
    if (!open || !orderDraft || !vietQrPayload) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(vietQrPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, orderDraft, vietQrPayload]);

  const activeQrImageSrc = orderDraft
    ? qrDataUrl || (isDefaultOwnerVcb ? OWNER_DEFAULT_VIETQR_IMAGE : null)
    : null;

  if (!open) return null;

  const balanceVnd = vipStatus?.balanceVnd || 0;
  const currentRank = getVipAccessRank(
    vipStatus?.vipTier,
    vipStatus?.vipExpiresAt,
    isOwnerAdmin
  );
  const trialActive = isTrialCurrentlyActive(
    vipStatus?.trialExpiresAt,
    vipStatus?.vipTier,
    vipStatus?.vipExpiresAt,
    isOwnerAdmin
  );
  const activeExpiryIso =
    currentRank > 0
      ? vipStatus?.vipExpiresAt
      : trialActive
        ? vipStatus?.trialExpiresAt
        : undefined;
  const remainingLabel = isOwnerAdmin
    ? "Không giới hạn"
    : activeExpiryIso
      ? formatRemainingTimeVi(activeExpiryIso)
      : vipStatus?.trialExpired
        ? "Đã hết hạn dùng thử"
        : "Chưa kích hoạt";

  const activeDurationOptions = getDurationOptionsForPlan(selectedPlan);
  const normalizedDuration = normalizeDurationDays(selectedDuration, selectedPlan);
  const selectedPlanPrice = computeVipPlanPrice(selectedPlan, normalizedDuration);
  const selectedPlanOriginalPrice = computeVipPlanOriginalPrice(selectedPlan, normalizedDuration);
  const selectedPlanDiscount = getPlanDiscountPercent(selectedPlan, normalizedDuration);
  const selectedSavings = Math.max(0, selectedPlanOriginalPrice - selectedPlanPrice);
  const selectedMonthlyEq = getPlanMonthlyEquivalent(selectedPlan, normalizedDuration);
  const selectedDailyEq = getPlanDailyEquivalent(selectedPlan, normalizedDuration);

  const handleRegenerateQrCode = () => {
    const nextCode = generateMemberTransferCode(memberUid, bankConfig.transferNotePrefix || "HSK");
    setAutoTransferCode(nextCode);
    setCreatedRequest(null);
    if (orderDraft) {
      setOrderDraft({ ...orderDraft, transferCode: nextCode });
    }
    setNotice(null);
  };

  const handleSelectPlan = (planId: VipPlanId) => {
    const nextDuration = normalizeDurationDays(
      planId === selectedPlan ? selectedDuration : getDefaultDurationForPlan(planId),
      planId
    );
    setSelectedPlan(planId);
    setSelectedDuration(nextDuration);
    setAmountInput(String(computeVipPlanPrice(planId, nextDuration)));
    setOrderDraft(null);
    setBillPreview(null);
    setCreatedRequest(null);
    setNotice(null);
  };

  const handleSelectDuration = (days: VipDurationDays) => {
    const valid = normalizeDurationDays(days, selectedPlan);
    setSelectedDuration(valid);
    setAmountInput(String(computeVipPlanPrice(selectedPlan, valid)));
    setOrderDraft(null);
    setBillPreview(null);
    setCreatedRequest(null);
    setNotice(null);
  };

  const handleCreateOrderDraft = () => {
    const parsedAmount = Math.floor(Number(amountInput.replace(/[^\d]/g, "")));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 10000 || parsedAmount > 100000000) {
      setNotice({ kind: "err", text: "Số tiền nạp phải từ 10.000₫ đến 100.000.000₫." });
      return;
    }
    if (!memberUid) {
      setNotice({ kind: "err", text: "Vui lòng đăng nhập để tạo đơn yêu cầu nạp tiền." });
      return;
    }
    const freshCode = generateMemberTransferCode(
      memberUid,
      bankConfig.transferNotePrefix || "HSK"
    );
    setAutoTransferCode(freshCode);
    setCreatedRequest(null);
    setBillPreview(null);
    setOrderDraft({
      planId: selectedPlan,
      ...(selectedPlan === "vip_lifetime" ? {} : { durationDays: normalizedDuration }),
      amountVnd: parsedAmount,
      transferCode: freshCode,
      createdAt: new Date().toISOString(),
    });
    setNotice({
      kind: "ok",
      text: `Đã tạo đơn yêu cầu ${freshCode}. Vui lòng quét mã VietQR để chuyển khoản, sau đó tải ảnh bill và bấm "Xác nhận đã nạp tiền" để gửi đơn tới quản trị viên.`,
    });
    window.setTimeout(() => {
      checkoutRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 80);
  };

  const handleCancelOrderDraft = () => {
    setOrderDraft(null);
    setBillPreview(null);
    setNotice(null);
  };

  const handleCopy = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handlePickBillFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCompressingBill(true);
    setNotice(null);
    try {
      const compressed = await compressBillImageFile(file);
      setBillPreview(compressed);
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Không thể xử lý ảnh chuyển tiền.",
      });
    } finally {
      setCompressingBill(false);
    }
  };

  const handleAttachBillToExisting = async (requestId: string, file: File) => {
    const token = await getAuthToken();
    if (!token) {
      setNotice({ kind: "err", text: "Vui lòng đăng nhập lại để gửi ảnh chuyển tiền." });
      return;
    }
    setUploadingReqId(requestId);
    setNotice(null);
    try {
      const compressed = await compressBillImageFile(file);
      const res = await uploadTopUpBillApi(token, requestId, {
        billImageDataUrl: compressed.dataUrl,
        billFileName: compressed.fileName,
      });
      if (createdRequest?.id === requestId) {
        setCreatedRequest(res.request);
      }
      await onRefreshStatus();
      setNotice({
        kind: "ok",
        text: `Đã gửi ảnh chuyển tiền cho mã ${res.request.transferCode}. Quản trị viên sẽ kiểm tra và kích hoạt gói cho bạn.`,
      });
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Không thể gửi ảnh chuyển tiền.",
      });
    } finally {
      setUploadingReqId(null);
    }
  };

  const handlePurchase = async (planId: VipPlanId, durationOverride?: VipDurationDays) => {
    const token = await getAuthToken();
    if (!token) {
      setNotice({ kind: "err", text: "Vui lòng đăng nhập để nâng cấp VIP." });
      return;
    }
    const isLifetime = planId === "vip_lifetime";
    const dur = normalizeDurationDays(
      durationOverride ?? (planId === selectedPlan ? selectedDuration : getDefaultDurationForPlan(planId)),
      planId
    );
    setBusyPlan(planId);
    setNotice(null);
    try {
      const res = await purchaseVipWithBalanceApi(token, planId, isLifetime ? 0 : dur);
      await onRefreshStatus();
      setNotice({
        kind: "ok",
        text: isLifetime
          ? `Đã nâng cấp thành công ${LIFETIME_VIP_PLAN.name} · sử dụng trọn đời không giới hạn!`
          : `Đã kích hoạt/gia hạn thành công ${res.plan?.name || VIP_TIER_LABELS[planId]} · ${formatDurationLabel(res.durationDays || dur)}!`,
      });
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Không thể kích hoạt gói VIP.",
      });
    } finally {
      setBusyPlan(null);
    }
  };

  const handleSubmitTopUp = async () => {
    if (!orderDraft) {
      setNotice({
        kind: "err",
        text: "Vui lòng bấm \"Tạo đơn yêu cầu nạp tiền\" trước để hiển thị mã VietQR.",
      });
      return;
    }
    if (!billPreview?.dataUrl) {
      setNotice({
        kind: "err",
        text: "Bắt buộc tải ảnh chụp bill chuyển khoản mới có thể gửi đơn nạp tới quản trị viên.",
      });
      return;
    }
    const token = await getAuthToken();
    if (!token) {
      setNotice({ kind: "err", text: "Vui lòng đăng nhập để gửi đơn nạp tiền." });
      return;
    }
    const isLifetimeSelected = orderDraft.planId === "vip_lifetime";
    setSubmittingTopUp(true);
    setNotice(null);
    try {
      const res = await createTopUpRequestApi(token, {
        amountVnd: orderDraft.amountVnd,
        targetVipTier: orderDraft.planId,
        ...(isLifetimeSelected ? {} : { durationDays: orderDraft.durationDays || 30 }),
        transferCode: orderDraft.transferCode,
        note: transferNote.trim() || undefined,
        billImageDataUrl: billPreview.dataUrl,
        billFileName: billPreview.fileName,
      });
      setCreatedRequest(res.request);
      setOrderDraft(null);
      setAutoTransferCode(res.request.transferCode);
      setTransferNote("");
      setBillPreview(null);
      await saveStudentTopUpToFirestore(res.request).catch(() => false);
      await onRefreshStatus();
      const planLabel = isLifetimeSelected
        ? `${VIP_TIER_LABELS.vip_lifetime} (Trọn đời)`
        : `${VIP_TIER_LABELS[orderDraft.planId]} · ${formatDurationLabel(orderDraft.durationDays || 30)}`;
      setNotice({
        kind: "ok",
        text: `Đã gửi đơn nạp ${planLabel} kèm ảnh bill tới quản trị viên (Mã CK: ${res.request.transferCode}). Vui lòng chờ quản trị viên đối chiếu và kích hoạt.`,
      });
    } catch (err) {
      setNotice({
        kind: "err",
        text: err instanceof Error ? err.message : "Không thể gửi yêu cầu nạp tiền.",
      });
    } finally {
      setSubmittingTopUp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Nâng cấp gói học VIP"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[93vh] overflow-y-auto rounded-[28px] bg-[#FAF8F4] dark:bg-stone-950 border border-stone-200/90 dark:border-stone-800 shadow-2xl">
        {/* Obsidian Academic Luxury Hero Header */}
        <div className="sticky top-0 z-20 bg-stone-950 text-stone-50 px-5 sm:px-7 py-4 sm:py-5 border-b border-stone-800/90">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 text-amber-300 text-[11px] font-semibold uppercase tracking-[0.14em]">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>Học viện HSK 3.0 · Thẻ thành viên</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
                Đầu tư đúng lộ trình, vững chắc từng cấp HSK
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-300">
                <span>
                  Gói hiện tại:{" "}
                  <strong className="text-white">
                    {isOwnerAdmin
                      ? "Chủ sở hữu"
                      : currentRank > 0
                        ? VIP_TIER_LABELS[vipStatus?.vipTier || "vip1"]
                        : trialActive
                          ? `Dùng thử ${TRIAL_DURATION_DAYS} ngày`
                          : "Miễn phí"}
                  </strong>
                </span>
                <span className="text-stone-600 hidden sm:inline">|</span>
                <span>
                  Thời hạn:{" "}
                  <strong className="text-amber-300 font-mono-tabular">{remainingLabel}</strong>
                </span>
                <span className="text-stone-600 hidden sm:inline">|</span>
                <span>
                  Số dư ví:{" "}
                  <strong className="text-emerald-300 font-mono-tabular">
                    {formatVnd(balanceVnd)}
                  </strong>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng gói VIP"
              className="w-9 h-9 rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-7 space-y-6">
          {/* Trial Status Note */}
          {!isOwnerAdmin && currentRank === 0 && (
            <div
              className={`rounded-2xl px-4 py-3 border flex items-start gap-3 text-xs ${
                trialActive
                  ? "bg-white dark:bg-stone-900 border-amber-200/90 dark:border-amber-800/70 text-stone-700 dark:text-stone-200"
                  : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200"
              }`}
            >
              <Sparkles
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  trialActive ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400"
                }`}
              />
              <div className="space-y-0.5 leading-relaxed">
                <p className="font-semibold text-stone-900 dark:text-stone-50">
                  {trialActive
                    ? `Tài khoản dùng thử ${TRIAL_DURATION_DAYS} ngày · ${remainingLabel}`
                    : `Đã kết thúc ${TRIAL_DURATION_DAYS} ngày dùng thử`}
                </p>
                <p className="text-[11.5px] text-stone-600 dark:text-stone-400">
                  {trialActive
                    ? `Gói thử chỉ mở ~${TRIAL_LIMITS.percentCap}% nội dung cơ bản HSK 1–2 (Pinyin, Từ vựng, Luyện viết, Tự điền, Luyện nói). Các mục Nghe sâu, Tập đọc, Giao tiếp, Đề thi và Lớp học Giáo viên 1-1 sẽ mở theo gói VIP bên dưới.`
                    : "Chọn gói học phù hợp bên dưới để mở khóa toàn bộ kho bài học, đề thi và giáo viên kèm riêng."}
                </p>
              </div>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className={`rounded-xl px-4 py-3 text-xs font-medium border ${
                notice.kind === "ok"
                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                  : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* 3-Column Tier Comparison Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {VIP_PLANS.map((plan) => {
              const planRank = getVipAccessRank(plan.id, null, false);
              const isSameActive = currentRank === planRank && vipStatus?.vipTier === plan.id;
              const isHigherActive = currentRank > planRank;
              const isSelected = selectedPlan === plan.id;
              const displayDays = isSelected
                ? normalizedDuration
                : getDefaultDurationForPlan(plan.id);
              const displayPrice = computeVipPlanPrice(plan.id, displayDays);
              const displayMonthly = getPlanMonthlyEquivalent(plan.id, displayDays);
              const displayDaily = getPlanDailyEquivalent(plan.id, displayDays);
              const displayDiscount = getPlanDiscountPercent(plan.id, displayDays);
              const canAfford = balanceVnd >= displayPrice;
              const isFlagship = plan.id === "vip3";
              const isRecommended = Boolean(plan.recommended);

              return (
                <div
                  key={plan.id}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`relative rounded-2xl p-5 border flex flex-col justify-between gap-5 transition-all cursor-pointer ${
                    isFlagship
                      ? isSelected
                        ? "bg-stone-950 text-stone-50 border-amber-400 shadow-lg"
                        : "bg-stone-900 text-stone-50 border-stone-700 hover:border-amber-400/70"
                      : isSelected
                        ? "bg-white dark:bg-stone-900 border-amber-500 shadow-md"
                        : "bg-white dark:bg-stone-900/70 border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p
                          className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${
                            isFlagship
                              ? "text-amber-300"
                              : isRecommended
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {isRecommended
                            ? "Lựa chọn tối ưu"
                            : isFlagship
                              ? "Trải nghiệm trọn bộ"
                              : "Khởi đầu vững chắc"}
                        </p>
                        <h3
                          className={`text-lg font-bold tracking-tight mt-0.5 ${
                            isFlagship ? "text-white" : "text-stone-900 dark:text-stone-50"
                          }`}
                        >
                          {plan.name}
                        </h3>
                      </div>

                      {displayDiscount > 0 ? (
                        <span className="text-[11px] font-bold font-mono-tabular px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          -{displayDiscount}%
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-medium ${
                            isFlagship ? "text-stone-400" : "text-stone-500 dark:text-stone-400"
                          }`}
                        >
                          HSK 1–{plan.maxHskLevel}
                        </span>
                      )}
                    </div>

                    <div
                      className={`pb-4 border-b ${
                        isFlagship
                          ? "border-stone-800"
                          : "border-stone-100 dark:border-stone-800"
                      }`}
                    >
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span
                          className={`text-2xl sm:text-[28px] font-bold font-mono-tabular tracking-tight ${
                            isFlagship
                              ? "text-amber-300"
                              : "text-stone-900 dark:text-stone-50"
                          }`}
                        >
                          {formatVnd(displayPrice)}
                        </span>
                        <span
                          className={`text-xs ${
                            isFlagship ? "text-stone-400" : "text-stone-500 dark:text-stone-400"
                          }`}
                        >
                          / {displayDays === 30 ? "30 ngày" : `${displayDays / 30} tháng`}
                        </span>
                      </div>
                      <p
                        className={`text-[11.5px] mt-1 font-mono-tabular ${
                          isFlagship ? "text-amber-200/90" : "text-emerald-700 dark:text-emerald-400"
                        } font-semibold`}
                      >
                        Chỉ {formatDailyRateVnd(displayDaily)} · ~{formatVnd(displayMonthly)}/tháng
                      </p>
                    </div>

                    <p
                      className={`text-xs leading-relaxed ${
                        isFlagship ? "text-stone-300" : "text-stone-600 dark:text-stone-300"
                      }`}
                    >
                      {plan.tagline}
                    </p>

                    <ul className="space-y-2">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className={`flex items-start gap-2.5 text-xs leading-snug ${
                            isFlagship
                              ? "text-stone-200"
                              : "text-stone-700 dark:text-stone-200"
                          }`}
                        >
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              isFlagship
                                ? "text-amber-300"
                                : isRecommended
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isHigherActive || busyPlan !== null}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canAfford && !isHigherActive) {
                        void handlePurchase(plan.id, displayDays);
                      } else {
                        handleSelectPlan(plan.id);
                      }
                    }}
                    className={`w-full min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                      isHigherActive
                        ? isFlagship
                          ? "bg-stone-800 text-stone-400 cursor-default"
                          : "bg-stone-100 dark:bg-stone-800 text-stone-400 cursor-default"
                        : isFlagship
                          ? isSelected
                            ? "bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold"
                            : "bg-stone-800 hover:bg-stone-700 text-amber-200 border border-stone-700"
                          : isSelected
                            ? "bg-amber-600 hover:bg-amber-700 text-white"
                            : "bg-stone-900 hover:bg-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700 text-white"
                    }`}
                  >
                    {busyPlan === plan.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isHigherActive
                        ? "Đã có gói cao hơn"
                        : canAfford
                          ? isSameActive
                            ? `Gia hạn thêm (${formatVnd(displayPrice)})`
                            : `Kích hoạt từ ví (${formatVnd(displayPrice)})`
                          : isSelected
                            ? `Đang chọn ${plan.shortLabel}`
                            : `Chọn ${plan.name}`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Lifetime VIP Deal Card (1,459,000 VND one-time) */}
          {(() => {
            const isSelected = selectedPlan === "vip_lifetime";
            const alreadyLifetime = vipStatus?.vipTier === "vip_lifetime";
            const canAffordLifetime = balanceVnd >= LIFETIME_VIP_PLAN.priceVnd;
            return (
              <div
                onClick={() => handleSelectPlan("vip_lifetime")}
                className={`rounded-2xl p-5 border-2 transition-all cursor-pointer bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950/70 text-stone-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  isSelected
                    ? "border-amber-400 shadow-lg ring-2 ring-amber-400/25"
                    : "border-amber-500/40 hover:border-amber-400"
                }`}
              >
                <div className="space-y-2.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 text-stone-950 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider">
                      <Crown className="w-3 h-3" />
                      Trọn đời · Thanh toán 1 lần
                    </span>
                    <span className="text-[11px] font-semibold text-amber-300">
                      Không bao giờ hết hạn
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      {LIFETIME_VIP_PLAN.name}
                    </h3>
                    <span className="text-2xl sm:text-3xl font-bold font-mono-tabular text-amber-300">
                      {formatVnd(LIFETIME_VIP_PLAN.priceVnd)}
                    </span>
                    <span className="text-xs text-stone-300">
                      (bằng ~6 tháng VIP 3 · dùng mãi mãi)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                    {LIFETIME_VIP_PLAN.features.map((feat) => (
                      <div key={feat} className="flex items-start gap-2 text-xs text-stone-200">
                        <Check className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="shrink-0 lg:w-56">
                  <button
                    type="button"
                    disabled={alreadyLifetime || busyPlan !== null}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canAffordLifetime && !alreadyLifetime) {
                        void handlePurchase("vip_lifetime");
                      } else {
                        handleSelectPlan("vip_lifetime");
                      }
                    }}
                    className={`w-full min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                      alreadyLifetime
                        ? "bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default"
                        : isSelected
                          ? "bg-amber-400 hover:bg-amber-300 text-stone-950"
                          : "bg-amber-500 hover:bg-amber-400 text-stone-950"
                    }`}
                  >
                    {busyPlan === "vip_lifetime" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {alreadyLifetime
                        ? "Đã sở hữu Vĩnh viễn"
                        : canAffordLifetime
                          ? `Mua ngay (${formatVnd(LIFETIME_VIP_PLAN.priceVnd)})`
                          : isSelected
                            ? "Đang chọn Vĩnh viễn"
                            : "Chọn gói Vĩnh viễn"}
                    </span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Progressive Multi-Month Discount Selector for Selected Plan */}
          {selectedPlan === "vip_lifetime" ? (
            <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-800/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Gói VIP Vĩnh Viễn: trả 1 lần {formatVnd(LIFETIME_VIP_PLAN.priceVnd)}, không cần chọn kỳ hạn gia hạn.</span>
              </div>
              <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                Thời hạn: Không giới hạn
              </span>
            </div>
          ) : (
          <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-50">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>
                  Chọn kỳ hạn {VIP_TIER_LABELS[selectedPlan]} (nạp dài hơn giảm giá tăng dần)
                </span>
              </div>
              {selectedSavings > 0 && (
                <span className="text-xs font-semibold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                  Tiết kiệm ngay {formatVnd(selectedSavings)} ({selectedPlanDiscount}%)
                </span>
              )}
            </div>

            <div
              className={`grid gap-2.5 ${
                activeDurationOptions.length === 4
                  ? "grid-cols-2 sm:grid-cols-4"
                  : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
              }`}
            >
              {activeDurationOptions.map((opt) => {
                const active = normalizedDuration === opt.days;
                const price = computeVipPlanPrice(selectedPlan, opt.days);
                const monthly = getPlanMonthlyEquivalent(selectedPlan, opt.days);
                const daily = getPlanDailyEquivalent(selectedPlan, opt.days);
                return (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => handleSelectDuration(opt.days)}
                    className={`rounded-xl px-3 py-3 border text-left transition-all cursor-pointer ${
                      active
                        ? "bg-stone-950 dark:bg-amber-500 border-stone-950 dark:border-amber-400 text-white dark:text-stone-950 shadow-xs"
                        : "bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100 hover:border-amber-500/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold">{opt.shortLabel}</span>
                      {opt.discountBadge && (
                        <span
                          className={`text-[10px] font-bold font-mono-tabular px-1.5 py-0.5 rounded ${
                            active
                              ? "bg-amber-400/20 text-amber-300 dark:bg-stone-950/15 dark:text-stone-900"
                              : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {opt.discountBadge}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-sm font-bold font-mono-tabular mt-1.5 ${
                        active ? "text-amber-300 dark:text-stone-950" : "text-stone-900 dark:text-stone-50"
                      }`}
                    >
                      {formatVnd(price)}
                    </p>
                    <p
                      className={`text-[10.5px] font-mono-tabular mt-0.5 font-semibold ${
                        active ? "text-emerald-300 dark:text-stone-900" : "text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      {formatDailyRateVnd(daily)}
                    </p>
                    <p
                      className={`text-[10px] font-mono-tabular mt-0.5 ${
                        active ? "text-stone-300 dark:text-stone-800" : "text-stone-500 dark:text-stone-400"
                      }`}
                    >
                      ~{formatVnd(monthly)}/tháng
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* 3-Step Bank Transfer Checkout & Mandatory Bill Verification */}
          <div ref={checkoutRef} className="space-y-3 pt-1">
            {/* 3-step visual progress bar */}
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              {[
                {
                  num: "1",
                  label: "Chọn gói & Tạo đơn",
                  done: Boolean(orderDraft || createdRequest),
                  active: !orderDraft && !createdRequest,
                },
                {
                  num: "2",
                  label: "Quét mã VietQR",
                  done: Boolean(createdRequest || (orderDraft && billPreview)),
                  active: Boolean(orderDraft && !billPreview),
                },
                {
                  num: "3",
                  label: "Gửi bill & Xác nhận",
                  done: Boolean(createdRequest),
                  active: Boolean(orderDraft && billPreview),
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className={`rounded-xl px-3 py-2 border flex items-center gap-2 font-semibold transition-colors ${
                    step.done
                      ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
                      : step.active
                        ? "bg-amber-50 dark:bg-amber-950/35 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200"
                        : "bg-stone-100/80 dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-400"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[10.5px] font-bold flex items-center justify-center shrink-0 ${
                      step.done
                        ? "bg-emerald-600 text-white"
                        : step.active
                          ? "bg-amber-500 text-stone-950"
                          : "bg-stone-300 dark:bg-stone-700 text-stone-600 dark:text-stone-300"
                    }`}
                  >
                    {step.done ? <Check className="w-3 h-3" /> : step.num}
                  </span>
                  <span className="truncate">{step.label}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Step 1 (Create Draft Order) -> Step 3 (Upload Bill & Confirm) -> Submitted Confirmation */}
              <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-stone-800">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50">
                      {createdRequest
                        ? "Đã gửi đơn nạp tới quản trị viên"
                        : orderDraft
                          ? "Bước 3: Tải ảnh bill & xác nhận đã nạp tiền"
                          : "Bước 1: Tạo đơn yêu cầu nạp tiền"}
                    </h3>
                  </div>
                  <span className="text-xs font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                    {formatVnd(orderDraft ? orderDraft.amountVnd : createdRequest ? createdRequest.amountVnd : selectedPlanPrice)}
                  </span>
                </div>

                {createdRequest ? (
                  <div className="space-y-4">
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 flex items-start gap-3">
                      {createdRequest.billImageDataUrl && (
                        <img
                          src={createdRequest.billImageDataUrl}
                          alt={`Ảnh bill ${createdRequest.transferCode}`}
                          onClick={() => setPreviewBillUrl(createdRequest.billImageDataUrl || null)}
                          className="w-16 h-16 rounded-lg object-cover border border-emerald-300 dark:border-emerald-700 cursor-zoom-in shrink-0"
                        />
                      )}
                      <div className="space-y-1 text-xs min-w-0">
                        <p className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">
                          Đơn nạp đã gửi thành công · Đang chờ duyệt
                        </p>
                        <p className="text-emerald-800 dark:text-emerald-300">
                          Mã CK: <strong className="font-mono-tabular">{createdRequest.transferCode}</strong> · Số tiền:{" "}
                          <strong className="font-mono-tabular">{formatVnd(createdRequest.amountVnd)}</strong>
                        </p>
                        <p className="text-[11.5px] text-emerald-700 dark:text-emerald-400">
                          Quản trị viên sẽ đối chiếu ảnh bill bạn đã gửi và kích hoạt gói VIP cho tài khoản của bạn sớm nhất.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setCreatedRequest(null);
                        setOrderDraft(null);
                        setBillPreview(null);
                        setNotice(null);
                      }}
                      className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Tạo một đơn nạp mới khác
                    </button>
                  </div>
                ) : !orderDraft ? (
                  <div className="space-y-4">
                    <div className="rounded-xl bg-[#FAF8F4] dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-stone-700 dark:text-stone-200">
                        Gói đang chọn:{" "}
                        <strong className="text-stone-900 dark:text-white">
                          {selectedPlan === "vip_lifetime"
                            ? `${VIP_TIER_LABELS.vip_lifetime} · Trọn đời`
                            : `${VIP_TIER_LABELS[selectedPlan]} · ${formatDurationLabel(normalizedDuration)}`}
                        </strong>{" "}
                        {selectedPlan !== "vip_lifetime" && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono-tabular">
                            ({formatDailyRateVnd(selectedDailyEq)} · ~{formatVnd(selectedMonthlyEq)}/tháng)
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2 font-mono-tabular">
                        {selectedPlanDiscount > 0 && (
                          <span className="line-through text-stone-400 text-[11px]">
                            {formatVnd(selectedPlanOriginalPrice)}
                          </span>
                        )}
                        <strong className="text-stone-900 dark:text-amber-300 text-sm">
                          {formatVnd(selectedPlanPrice)}
                        </strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Số tiền cần nạp (VNĐ)
                        </span>
                        <input
                          type="number"
                          min={10000}
                          step={1000}
                          value={amountInput}
                          onChange={(e) => setAmountInput(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-700 text-xs font-mono-tabular font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Lời nhắn thêm cho Admin (không bắt buộc)
                        </span>
                        <input
                          type="text"
                          value={transferNote}
                          onChange={(e) => setTransferNote(e.target.value)}
                          placeholder="VD: Chuyển từ tài khoản MB..."
                          className="w-full h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                        />
                      </label>
                    </div>

                    <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 px-3.5 py-2.5 text-[11.5px] text-amber-900 dark:text-amber-200 leading-relaxed">
                      <strong>Quy trình chống spam:</strong> Bấm nút bên dưới để mở mã VietQR riêng cho đơn của bạn. Sau khi chuyển khoản, bạn cần tải <strong>ảnh chụp bill</strong> và bấm xác nhận thì đơn mới được gửi tới quản trị viên.
                    </div>

                    <button
                      type="button"
                      onClick={handleCreateOrderDraft}
                      className="w-full min-h-[46px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>
                        Tạo đơn yêu cầu nạp tiền ({selectedPlan === "vip_lifetime" ? "VIP Vĩnh Viễn" : `${VIP_TIER_LABELS[selectedPlan]} · ${normalizedDuration} ngày`})
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Locked Order Summary + Transfer Code */}
                    <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 block">
                          Đơn đang tạo ·{" "}
                          <strong>
                            {orderDraft.planId === "vip_lifetime"
                              ? `${VIP_TIER_LABELS.vip_lifetime} · Trọn đời`
                              : `${VIP_TIER_LABELS[orderDraft.planId]} · ${formatDurationLabel(orderDraft.durationDays || 30)}`}
                          </strong>{" "}
                          ({formatVnd(orderDraft.amountVnd)})
                        </span>
                        <strong className="font-mono-tabular text-sm text-stone-900 dark:text-white tracking-wide">
                          Mã CK: {orderDraft.transferCode}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy("auto-code", orderDraft.transferCode)}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {copiedKey === "auto-code" ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === "auto-code" ? "Đã chép" : "Chép"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelOrderDraft}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <span>Đổi gói</span>
                        </button>
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                        Lời nhắn thêm cho Admin (không bắt buộc)
                      </span>
                      <input
                        type="text"
                        value={transferNote}
                        onChange={(e) => setTransferNote(e.target.value)}
                        placeholder="VD: Đã CK từ app MB..."
                        className="w-full h-10 px-3 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                      />
                    </label>

                    {/* Mandatory Bill Upload */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                        <span>Ảnh chụp bill chuyển khoản</span>
                        <span className="text-rose-600 dark:text-rose-400 font-bold">* Bắt buộc</span>
                      </span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void handlePickBillFile(e)}
                      />

                      {billPreview ? (
                        <div className="flex items-center gap-3 p-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/20">
                          <img
                            src={billPreview.dataUrl}
                            alt="Xem trước ảnh chuyển tiền"
                            onClick={() => setPreviewBillUrl(billPreview.dataUrl)}
                            className="w-16 h-16 rounded-lg object-cover border border-stone-200 dark:border-stone-700 cursor-zoom-in shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-semibold text-stone-800 dark:text-stone-100 truncate">
                              {billPreview.fileName}
                            </p>
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                              Đã đính kèm bill — sẵn sàng gửi tới quản trị viên.
                            </p>
                            <div className="flex flex-wrap gap-3">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                              >
                                Đổi ảnh khác
                              </button>
                              <button
                                type="button"
                                onClick={() => setBillPreview(null)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Gỡ ảnh</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={compressingBill}
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full min-h-[60px] px-3 py-3 rounded-xl border-2 border-dashed border-amber-400 dark:border-amber-600/80 bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/35 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {compressingBill ? (
                            <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                          ) : (
                            <ImagePlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          )}
                          <span>
                            {compressingBill
                              ? "Đang nén ảnh bill..."
                              : "Tải ảnh chụp bill chuyển khoản (JPG / PNG / WebP)"}
                          </span>
                        </button>
                      )}
                    </div>

                    {!billPreview && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Cần tải ảnh bill lên trước thì nút xác nhận gửi đơn mới được mở khóa.</span>
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={!billPreview || submittingTopUp || compressingBill}
                      onClick={() => void handleSubmitTopUp()}
                      className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 dark:disabled:bg-stone-800 disabled:text-stone-500 dark:disabled:text-stone-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      {submittingTopUp ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : !billPreview ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>
                        {submittingTopUp
                          ? "Đang gửi đơn kèm ảnh bill..."
                          : !billPreview
                            ? "Tải ảnh bill để mở khóa xác nhận"
                            : "Xác nhận đã nạp tiền & gửi đơn tới Admin"}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Right: VietQR Code (strictly locked until draft order is created!) */}
              <div className="lg:col-span-5 rounded-2xl bg-stone-950 text-stone-50 border border-stone-800 p-4 sm:p-5 flex flex-col justify-between gap-4">
                {!orderDraft ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 space-y-3.5">
                    <div className="w-16 h-16 rounded-2xl bg-stone-900 border border-stone-700 flex items-center justify-center text-amber-300">
                      <Lock className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-sm font-bold text-white">
                        Mã VietQR đang chờ tạo đơn
                      </p>
                      <p className="text-xs text-stone-400 leading-relaxed max-w-[260px] mx-auto">
                        Chọn gói học phù hợp rồi bấm <strong className="text-amber-300">&quot;Tạo đơn yêu cầu nạp tiền&quot;</strong> bên cạnh để hệ thống sinh mã QR kèm đúng số tiền và nội dung chuyển khoản.
                      </p>
                    </div>
                    <div className="rounded-xl bg-stone-900/90 border border-stone-800 px-3.5 py-2 text-[11px] text-stone-300 space-y-1 text-left w-full max-w-[280px]">
                      <p className="font-semibold text-amber-300">Lưu ý bảo vệ chống spam:</p>
                      <p>• Tạo đơn nháp chưa gửi tới quản trị viên.</p>
                      <p>• Chỉ gửi đơn khi có ảnh bill chuyển khoản.</p>
                      <p>• Không chấp nhận gửi trùng một ảnh bill cũ.</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                          <QrCode className="w-4 h-4 shrink-0" />
                          <span>Bước 2: Quét VietQR tự động điền</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRegenerateQrCode}
                          title="Đổi mã nội dung ngẫu nhiên mới"
                          className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-stone-300 hover:text-amber-300 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Mã mới</span>
                        </button>
                      </div>

                      {/* Live Dynamic QR Card */}
                      <div className="rounded-2xl bg-white p-3.5 text-center shadow-sm">
                        {activeQrImageSrc ? (
                          <button
                            type="button"
                            onClick={() => setPreviewBillUrl(activeQrImageSrc)}
                            title="Bấm để phóng to mã VietQR"
                            className="mx-auto block cursor-zoom-in rounded-xl overflow-hidden"
                          >
                            <img
                              src={activeQrImageSrc}
                              alt={`Mã VietQR ${bankConfig.bankName} ${bankConfig.accountNumber} - ${orderDraft.transferCode}`}
                              className="w-48 h-48 sm:w-52 sm:h-52 mx-auto object-contain"
                            />
                          </button>
                        ) : (
                          <div className="w-48 h-48 mx-auto rounded-xl border border-dashed border-stone-300 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs px-3">
                            <QrCode className="w-8 h-8 text-stone-400" />
                            <span>Đang tạo mã VietQR...</span>
                          </div>
                        )}
                        <div className="mt-2 pt-2 border-t border-stone-100 space-y-0.5">
                          <p className="text-[11px] font-bold text-stone-900 uppercase tracking-wide">
                            {bankConfig.accountHolder}
                          </p>
                          <p className="text-[11px] font-mono-tabular font-semibold text-stone-700">
                            {bankConfig.bankName} · {bankConfig.accountNumber}
                          </p>
                          {bankConfig.branch && (
                            <p className="text-[10px] text-stone-500">{bankConfig.branch}</p>
                          )}
                          <p className="text-[10.5px] text-emerald-700 font-semibold pt-0.5">
                            Đã điền sẵn {formatVnd(orderDraft.amountVnd)} · {orderDraft.transferCode}
                          </p>
                        </div>
                      </div>

                      {/* Copyable Bank Info Summary */}
                      <div className="space-y-2 text-xs bg-stone-900 rounded-xl p-3 border border-stone-800">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-stone-400 block text-[10px]">Số tài khoản</span>
                            <strong className="font-mono-tabular text-amber-300 text-sm tracking-wide">
                              {bankConfig.accountNumber}
                            </strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy("acct", bankConfig.accountNumber)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            {copiedKey === "acct" ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === "acct" ? "Đã chép" : "Chép"}</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-800">
                          <div>
                            <span className="text-stone-400 block text-[10px]">Số tiền</span>
                            <strong className="font-mono-tabular text-white text-sm">
                              {formatVnd(orderDraft.amountVnd)}
                            </strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy("amount", String(orderDraft.amountVnd))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            {copiedKey === "amount" ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === "amount" ? "Đã chép" : "Chép"}</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-800">
                          <div className="min-w-0">
                            <span className="text-stone-400 block text-[10px]">
                              Nội dung CK (mã HV #{memberShortCode})
                            </span>
                            <strong className="font-mono-tabular text-emerald-300 text-sm break-all">
                              {orderDraft.transferCode}
                            </strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy("code", orderDraft.transferCode)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            {copiedKey === "code" ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedKey === "code" ? "Đã chép" : "Chép"}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-stone-800 space-y-1 text-[11px] text-stone-400">
                      <p>Chuyển khoản xong, hãy chụp màn hình giao dịch thành công và tải lên ở bước bên cạnh.</p>
                      {vipStatus?.vipExpiresAt && currentRank > 0 && (
                        <p className="text-emerald-300 font-medium">
                          Gói hiện tại hết hạn {formatViDate(vipStatus.vipExpiresAt)} — gia hạn cùng gói sẽ cộng dồn tự động.
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* History */}
          {(vipStatus?.topUpRequests?.length || 0) > 0 && (
            <div className="space-y-2.5 pt-1">
              <h3 className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Lịch sử nạp tiền &amp; kích hoạt gói
              </h3>
              <div className="divide-y divide-stone-100 dark:divide-stone-800 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden bg-white dark:bg-stone-900">
                {vipStatus!.topUpRequests.slice(0, 8).map((req) => (
                  <div
                    key={req.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {req.billImageDataUrl && (
                        <img
                          src={req.billImageDataUrl}
                          alt={`Ảnh bill ${req.transferCode}`}
                          onClick={() => setPreviewBillUrl(req.billImageDataUrl || null)}
                          className="w-10 h-10 rounded-lg object-cover border border-stone-200 dark:border-stone-700 cursor-zoom-in shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold font-mono-tabular text-stone-900 dark:text-stone-50">
                            {formatVnd(req.amountVnd)}
                          </span>
                          <span className="font-mono-tabular text-stone-500 dark:text-stone-400">
                            {req.transferCode}
                          </span>
                          {req.targetVipTier && (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              {VIP_TIER_LABELS[req.targetVipTier]}
                              {req.targetVipTier === "vip_lifetime"
                                ? " · Trọn đời"
                                : req.durationDays
                                  ? ` · ${req.durationDays} ngày`
                                  : ""}
                            </span>
                          )}
                        </div>
                        {req.activatedVipTier && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                            Đã mở: {VIP_TIER_LABELS[req.activatedVipTier]}
                            {req.activatedVipTier === "vip_lifetime"
                              ? " (Trọn đời)"
                              : req.activatedDurationDays
                                ? ` (${req.activatedDurationDays} ngày)`
                                : ""}
                          </p>
                        )}
                        {req.adminNote && (
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                            Phản hồi Admin: {req.adminNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {req.status === "pending" && (
                        <label className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/40">
                          {uploadingReqId === req.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>{req.billImageDataUrl ? "Đổi ảnh" : "Gửi bill"}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploadingReqId === req.id}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) void handleAttachBillToExisting(req.id, file);
                            }}
                          />
                        </label>
                      )}
                      <span
                        className={`text-[11px] font-semibold ${
                          req.status === "approved"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : req.status === "rejected"
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {req.status === "approved"
                          ? "Đã xác nhận"
                          : req.status === "rejected"
                            ? "Từ chối"
                            : "Chờ duyệt"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-size Bill Preview Lightbox */}
      {previewBillUrl && (
        <div
          className="fixed inset-0 z-[140] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewBillUrl(null)}
        >
          <div
            className="relative max-w-2xl max-h-[90vh] bg-white dark:bg-stone-900 rounded-2xl p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewBillUrl(null)}
              aria-label="Đóng ảnh bill"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewBillUrl}
              alt="Ảnh chuyển tiền phóng to"
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
