import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, CheckCircle2, Copy, ImageIcon, Loader2, QrCode, RefreshCw, Save, Webhook, X, XCircle } from "lucide-react";
import type { BankTransferConfig, TopUpRequest } from "../types/hsk";
import {
  approveAdminTopUpApi,
  fetchAdminTopUpsApi,
  rejectAdminTopUpApi,
  updateAdminBankConfigApi,
  type VipPlanId,
} from "../services/vipAndChatSync";
import { auth } from "../firebase";
import {
  OWNER_ADMIN_EMAIL,
  appendAdminAuditToFirestore,
  syncAdminControlToFirestore,
} from "../services/adminSync";
import {
  loadAllTopUpsFromFirestore,
  loadBankConfigFromFirestore,
  mergeTopUpLists,
  saveBankConfigToFirestore,
  syncAdminTopUpStatusToFirestore,
} from "../services/firestorePersistence";
import {
  LIFETIME_VIP_PLAN,
  VIP_PLANS,
  VIP_TIER_LABELS,
  formatDurationLabel,
  formatVnd,
  getDefaultDurationForPlan,
  getDurationOptionsForPlan,
  normalizeDurationDays,
} from "../utils/vipPlans";
import {
  getShortStudentCode,
  resolveClearStudentName,
} from "../utils/studentDisplay";
import {
  DEFAULT_OWNER_BANK_CONFIG,
  OWNER_DEFAULT_VIETQR_IMAGE,
  buildVietQrPayload,
  isOwnerDefaultVietcombank,
  resolveBankBin,
} from "../utils/vietQr";

interface AdminTopUpsPanelProps {
  getAdminToken: (forceRefresh?: boolean) => Promise<string | null>;
  onToast: (type: "ok" | "err", text: string) => void;
  onChanged: () => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Date(ts).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminTopUpsPanel({
  getAdminToken,
  onToast,
  onChanged,
}: AdminTopUpsPanelProps) {
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<TopUpRequest[]>([]);
  const [totalApprovedVnd, setTotalApprovedVnd] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingAmountVnd, setPendingAmountVnd] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [confirmPlans, setConfirmPlans] = useState<Record<string, VipPlanId>>({});
  const [confirmDurations, setConfirmDurations] = useState<Record<string, number>>({});
  const [lightboxReq, setLightboxReq] = useState<TopUpRequest | null>(null);

  const [bankForm, setBankForm] = useState<BankTransferConfig>({
    ...DEFAULT_OWNER_BANK_CONFIG,
  });
  const [bankQrPreviewUrl, setBankQrPreviewUrl] = useState<string | null>(null);
  const [savingBank, setSavingBank] = useState(false);
  const [bankStatusMsg, setBankStatusMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );

  // Non-secret SePay webhook draft settings stored locally for later activation
  const SEPAY_DRAFT_STORAGE_KEY = "hnnghsk_sepay_webhook_draft_v1";
  const DEFAULT_SEPAY_WEBHOOK_URL =
    "https://ais-pre-qlerdnmqcef5i6yqckvg46-243292565407.asia-northeast1.run.app/api/webhooks/sepay";
  const [sepayDraft, setSepayDraft] = useState<{
    webhookName: string;
    webhookUrl: string;
    transferPrefix: string;
    retryOnError: boolean;
    note: string;
    savedAt?: string;
  }>(() => {
    try {
      const raw = window.localStorage.getItem(SEPAY_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          webhookName: string;
          webhookUrl: string;
          transferPrefix: string;
          retryOnError: boolean;
          note: string;
          savedAt?: string;
        }>;
        return {
          webhookName: parsed.webhookName || "App học",
          webhookUrl: parsed.webhookUrl || DEFAULT_SEPAY_WEBHOOK_URL,
          transferPrefix: parsed.transferPrefix || "HSK",
          retryOnError: parsed.retryOnError !== false,
          note:
            parsed.note ||
            "Đang tạm lưu chờ gắn SEPAY_API_KEY và endpoint /api/webhooks/sepay sau.",
          savedAt: parsed.savedAt,
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      webhookName: "App học",
      webhookUrl: DEFAULT_SEPAY_WEBHOOK_URL,
      transferPrefix: "HSK",
      retryOnError: true,
      note: "Đang tạm lưu chờ gắn SEPAY_API_KEY và endpoint /api/webhooks/sepay sau.",
    };
  });
  const [sepayCopied, setSepayCopied] = useState(false);

  const handleSaveSepayDraft = () => {
    const next = {
      ...sepayDraft,
      webhookName: sepayDraft.webhookName.trim() || "App học",
      webhookUrl: sepayDraft.webhookUrl.trim() || DEFAULT_SEPAY_WEBHOOK_URL,
      transferPrefix: sepayDraft.transferPrefix.trim().toUpperCase() || "HSK",
      note: sepayDraft.note.trim(),
      savedAt: new Date().toISOString(),
    };
    setSepayDraft(next);
    try {
      window.localStorage.setItem(SEPAY_DRAFT_STORAGE_KEY, JSON.stringify(next));
      onToast("ok", "Đã tạm lưu cấu hình nháp Webhook SePay trên trình duyệt này.");
    } catch {
      onToast("err", "Không thể lưu tạm cấu hình SePay vào trình duyệt.");
    }
  };

  const handleCopySepayUrl = () => {
    const url = sepayDraft.webhookUrl.trim() || DEFAULT_SEPAY_WEBHOOK_URL;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(() => {
        setSepayCopied(true);
        window.setTimeout(() => setSepayCopied(false), 1800);
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    const payload = buildVietQrPayload({
      bankName: bankForm.bankName,
      bankBin: resolveBankBin(bankForm.bankName, bankForm.bankBin),
      accountNumber: bankForm.accountNumber,
      amountVnd: 129000,
      transferContent: `${(bankForm.transferNotePrefix || "HSK").toUpperCase().slice(0, 8)} D58A 7K4P`,
    });
    if (!payload) {
      setBankQrPreviewUrl(null);
      return;
    }
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setBankQrPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) setBankQrPreviewUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [bankForm.bankName, bankForm.bankBin, bankForm.accountNumber, bankForm.transferNotePrefix]);

  const getAdminTokenRef = useRef(getAdminToken);
  const onToastRef = useRef(onToast);
  const onChangedRef = useRef(onChanged);
  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    getAdminTokenRef.current = getAdminToken;
    onToastRef.current = onToast;
    onChangedRef.current = onChanged;
  }, [getAdminToken, onToast, onChanged]);

  const loadData = useCallback(async () => {
    const token = await getAdminTokenRef.current();
    if (!token) return;
    if (!hasLoadedOnceRef.current) setLoading(true);
    try {
      const [res, fsTopUps, fsBank] = await Promise.all([
        fetchAdminTopUpsApi(token),
        loadAllTopUpsFromFirestore(),
        loadBankConfigFromFirestore(),
      ]);
      const mergedRequests = mergeTopUpLists(res.requests || [], fsTopUps);
      const pendingItems = mergedRequests.filter((r) => r.status === "pending");
      const approvedSum = mergedRequests
        .filter((r) => r.status === "approved")
        .reduce((sum, r) => sum + (r.amountVnd || 0), 0);
      const pendingSum = pendingItems.reduce((sum, r) => sum + (r.amountVnd || 0), 0);

      setRequests(mergedRequests);
      setTotalApprovedVnd(approvedSum);
      setPendingCount(pendingItems.length);
      setPendingAmountVnd(pendingSum);

      const useFsBank =
        Boolean(fsBank) &&
        (!res.bankConfig?.accountNumber ||
          res.bankConfig.accountNumber === "—" ||
          (fsBank!.updatedAt || "") >= (res.bankConfig?.updatedAt || ""));
      setBankForm(useFsBank && fsBank ? fsBank : res.bankConfig);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      const fsTopUps = await loadAllTopUpsFromFirestore();
      const fsBank = await loadBankConfigFromFirestore();
      if (fsTopUps.length > 0 || fsBank) {
        const pendingItems = fsTopUps.filter((r) => r.status === "pending");
        setRequests(fsTopUps);
        setTotalApprovedVnd(
          fsTopUps
            .filter((r) => r.status === "approved")
            .reduce((sum, r) => sum + (r.amountVnd || 0), 0)
        );
        setPendingCount(pendingItems.length);
        setPendingAmountVnd(pendingItems.reduce((sum, r) => sum + (r.amountVnd || 0), 0));
        if (fsBank) setBankForm(fsBank);
        hasLoadedOnceRef.current = true;
      } else {
        onToastRef.current("err", err instanceof Error ? err.message : "Không thể tải dữ liệu nạp tiền.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const getSelectedTier = (r: TopUpRequest): VipPlanId =>
    confirmPlans[r.id] || r.targetVipTier || "vip1";

  const getSelectedDays = (r: TopUpRequest): number => {
    const tier = getSelectedTier(r);
    const chosen = confirmDurations[r.id] ?? r.durationDays ?? getDefaultDurationForPlan(tier);
    return normalizeDurationDays(chosen, tier);
  };

  const handleConfirmPackage = async (req: TopUpRequest) => {
    const token = await getAdminToken();
    if (!token) return;
    const tier = getSelectedTier(req);
    const isLifetime = tier === "vip_lifetime";
    const days = isLifetime ? undefined : getSelectedDays(req);
    setBusyId(req.id);
    try {
      const note = adminNotes[req.id]?.trim() || undefined;
      const res = await approveAdminTopUpApi(token, req.id, {
        confirmPackageDirectly: true,
        overrideVipTier: tier,
        ...(isLifetime ? {} : { overrideDurationDays: days }),
        adminNote: note,
      });
      const actorEmail = auth.currentUser?.email || OWNER_ADMIN_EMAIL;
      await Promise.allSettled([
        syncAdminTopUpStatusToFirestore(res.request, actorEmail),
        syncAdminControlToFirestore(res.control, actorEmail),
        appendAdminAuditToFirestore(res.auditLog, actorEmail),
      ]);
      onToast(
        "ok",
        isLifetime
          ? `Đã xác nhận ảnh bill & kích hoạt ${VIP_TIER_LABELS.vip_lifetime} (Trọn đời) cho ${req.displayName}.`
          : `Đã xác nhận ảnh bill & kích hoạt ${VIP_TIER_LABELS[tier]} (${formatDurationLabel(days)}) cho ${req.displayName}.`
      );
      setLightboxReq((prev) => (prev?.id === req.id ? null : prev));
      await loadData();
      onChanged();
    } catch (err) {
      onToast("err", err instanceof Error ? err.message : "Không thể xác nhận gói.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreditWalletOnly = async (req: TopUpRequest) => {
    const token = await getAdminToken();
    if (!token) return;
    setBusyId(req.id);
    try {
      const note = adminNotes[req.id]?.trim() || undefined;
      const res = await approveAdminTopUpApi(token, req.id, {
        autoActivateTargetVip: false,
        adminNote: note,
      });
      const actorEmail = auth.currentUser?.email || OWNER_ADMIN_EMAIL;
      await Promise.allSettled([
        syncAdminTopUpStatusToFirestore(res.request, actorEmail),
        syncAdminControlToFirestore(res.control, actorEmail),
        appendAdminAuditToFirestore(res.auditLog, actorEmail),
      ]);
      onToast("ok", `Đã duyệt nạp ${formatVnd(req.amountVnd)} vào ví của ${req.displayName}.`);
      setLightboxReq((prev) => (prev?.id === req.id ? null : prev));
      await loadData();
      onChanged();
    } catch (err) {
      onToast("err", err instanceof Error ? err.message : "Không thể duyệt yêu cầu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req: TopUpRequest) => {
    const token = await getAdminToken();
    if (!token) return;
    setBusyId(req.id);
    try {
      const note =
        adminNotes[req.id]?.trim() ||
        "Chưa nhận được chuyển khoản hoặc ảnh chuyển tiền chưa khớp thông tin.";
      const res = await rejectAdminTopUpApi(token, req.id, note);
      const actorEmail = auth.currentUser?.email || OWNER_ADMIN_EMAIL;
      await Promise.allSettled([
        syncAdminTopUpStatusToFirestore(res.request, actorEmail),
        appendAdminAuditToFirestore(res.auditLog, actorEmail),
      ]);
      onToast("ok", `Đã từ chối yêu cầu ${req.transferCode}.`);
      setLightboxReq((prev) => (prev?.id === req.id ? null : prev));
      await loadData();
      onChanged();
    } catch (err) {
      onToast("err", err instanceof Error ? err.message : "Không thể từ chối yêu cầu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBank = async () => {
    setBankStatusMsg(null);
    const trimmedBank = bankForm.bankName.trim();
    const trimmedAcct = bankForm.accountNumber.trim();
    const trimmedHolder = bankForm.accountHolder.trim();
    if (trimmedBank.length < 2) {
      const msg = "Vui lòng nhập tên ngân hàng nhận tiền (tối thiểu 2 ký tự).";
      setBankStatusMsg({ kind: "err", text: msg });
      onToast("err", msg);
      return;
    }
    if (trimmedAcct.length < 4 || trimmedAcct === "—") {
      const msg = "Vui lòng nhập số tài khoản ngân hàng hợp lệ (tối thiểu 4 ký tự).";
      setBankStatusMsg({ kind: "err", text: msg });
      onToast("err", msg);
      return;
    }
    if (trimmedHolder.length < 2) {
      const msg = "Vui lòng nhập tên chủ tài khoản nhận tiền.";
      setBankStatusMsg({ kind: "err", text: msg });
      onToast("err", msg);
      return;
    }

    setSavingBank(true);
    try {
      let token = await getAdminToken(false);
      if (!token) {
        token = await getAdminToken(true);
      }
      if (!token) {
        const msg = "Phiên đăng nhập quản trị đã hết hạn. Vui lòng đăng nhập lại rồi thử lưu.";
        setBankStatusMsg({ kind: "err", text: msg });
        onToast("err", msg);
        return;
      }

      const payload = {
        bankName: trimmedBank,
        bankBin: resolveBankBin(trimmedBank) || undefined,
        accountNumber: trimmedAcct,
        accountHolder: trimmedHolder,
        branch: (bankForm.branch || "").trim(),
        transferNotePrefix: bankForm.transferNotePrefix.trim().toUpperCase() || "HSK",
        supportNote: (bankForm.supportNote || "").trim(),
      };

      let res: { ok: true; bankConfig: BankTransferConfig };
      try {
        res = await updateAdminBankConfigApi(token, payload);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : "";
        if (msg.includes("401") || msg.toLowerCase().includes("hết hạn")) {
          const freshToken = await getAdminToken(true);
          if (!freshToken) throw firstErr;
          res = await updateAdminBankConfigApi(freshToken, payload);
        } else {
          throw firstErr;
        }
      }

      setBankForm(res.bankConfig);
      const actorEmail = auth.currentUser?.email || OWNER_ADMIN_EMAIL;
      const savedFs = await saveBankConfigToFirestore(res.bankConfig, actorEmail);
      const timeLabel = new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const okMsg = `Đã lưu tài khoản nhận tiền (${res.bankConfig.bankName} · ${res.bankConfig.accountNumber})${savedFs ? " lên Firestore" : ""} lúc ${timeLabel}.`;
      setBankStatusMsg({ kind: "ok", text: okMsg });
      onToast("ok", "Đã lưu thông tin ngân hàng nhận chuyển khoản.");
      onChanged();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Không thể lưu thông tin ngân hàng.";
      setBankStatusMsg({ kind: "err", text: errMsg });
      onToast("err", errMsg);
    } finally {
      setSavingBank(false);
    }
  };

  const pendingList = requests.filter((r) => r.status === "pending");

  return (
    <div className="space-y-5">
      {/* Revenue KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Tổng tiền học viên đã xác nhận
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatVnd(totalApprovedVnd)}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Đơn chờ xác nhận gói / bill
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {pendingCount} đơn
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Tổng giá trị chờ duyệt
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-stone-900 dark:text-stone-50">
            {formatVnd(pendingAmountVnd)}
          </p>
        </div>
      </div>

      {/* Bank Config Editor */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50">
              Cấu hình tài khoản nhận tiền chuyển khoản
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Thông tin này hiển thị trực tiếp cho học viên khi nạp tiền và gửi ảnh chuyển khoản.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Tải lại</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-9 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Ngân hàng
                </span>
                <input
                  type="text"
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                  placeholder="VD: VietinBank"
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Số tài khoản
                </span>
                <input
                  type="text"
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                  placeholder="VD: 109889139861"
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-mono text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Chủ tài khoản
                </span>
                <input
                  type="text"
                  value={bankForm.accountHolder}
                  onChange={(e) => setBankForm((p) => ({ ...p, accountHolder: e.target.value }))}
                  placeholder="VD: PHAM VAN CHUNG"
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Chi nhánh
                </span>
                <input
                  type="text"
                  value={bankForm.branch || ""}
                  onChange={(e) => setBankForm((p) => ({ ...p, branch: e.target.value }))}
                  placeholder="VD: CN KCN TIEN SON - PGD KCN VSIP BAC NINH"
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Tiền tố nội dung CK
                </span>
                <input
                  type="text"
                  value={bankForm.transferNotePrefix}
                  onChange={(e) => setBankForm((p) => ({ ...p, transferNotePrefix: e.target.value }))}
                  placeholder="HSK"
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-mono uppercase text-stone-900 dark:text-stone-100"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={savingBank}
                  onClick={() => void handleSaveBank()}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingBank ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Lưu ngân hàng</span>
                </button>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                Ghi chú hướng dẫn học viên
              </span>
              <input
                type="text"
                value={bankForm.supportNote || ""}
                onChange={(e) => setBankForm((p) => ({ ...p, supportNote: e.target.value }))}
                className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
              />
            </label>
          </div>

          <div className="lg:col-span-3 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white p-3 text-center space-y-1.5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
              <QrCode className="w-3 h-3 text-amber-600" />
              <span>Xem trước VietQR</span>
            </div>
            {bankQrPreviewUrl || isOwnerDefaultVietcombank(bankForm.bankName, bankForm.accountNumber) ? (
              <img
                src={bankQrPreviewUrl || OWNER_DEFAULT_VIETQR_IMAGE}
                alt={`Xem trước mã QR ${bankForm.bankName} ${bankForm.accountNumber}`}
                className="w-32 h-32 mx-auto object-contain rounded-lg"
              />
            ) : (
              <div className="w-32 h-32 mx-auto rounded-lg border border-dashed border-stone-300 flex items-center justify-center text-[10px] text-stone-400 px-2">
                Nhập ngân hàng & STK để xem trước QR
              </div>
            )}
            <p className="text-[11px] font-bold text-stone-900 uppercase leading-tight">
              {bankForm.accountHolder || "—"}
            </p>
            <p className="text-[10.5px] font-mono text-stone-600 leading-tight">
              {bankForm.bankName} · {bankForm.accountNumber}
            </p>
            {bankForm.branch && (
              <p className="text-[10px] text-stone-500 leading-tight">{bankForm.branch}</p>
            )}
          </div>
        </div>

        {bankStatusMsg && (
          <div
            role="status"
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              bankStatusMsg.kind === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/30 dark:text-rose-300"
            }`}
          >
            {bankStatusMsg.text}
          </div>
        )}
      </div>

      {/* SePay Auto-Approval Webhook Draft Card (Saved for later activation; no secrets stored here) */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50 flex items-center gap-2">
              <Webhook className="w-4 h-4 text-amber-600" />
              <span>Tự động duyệt nạp tiền · Webhook SePay (Tạm lưu)</span>
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              Lưu sẵn thông tin để bạn cập nhật sau. Khóa bí mật <span className="font-mono">SEPAY_API_KEY</span> luôn đặt trong biến môi trường server, không lưu ở đây.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 whitespace-nowrap">
            Chờ kích hoạt sau
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
              Tên webhook trên SePay
            </span>
            <input
              type="text"
              value={sepayDraft.webhookName}
              onChange={(e) => setSepayDraft((p) => ({ ...p, webhookName: e.target.value }))}
              placeholder="App học"
              className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
            />
          </label>

          <label className="block space-y-1 sm:col-span-2">
            <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
              URL nhận webhook (Bước 1 SePay)
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="url"
                value={sepayDraft.webhookUrl}
                onChange={(e) => setSepayDraft((p) => ({ ...p, webhookUrl: e.target.value }))}
                className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 font-mono text-[11px] text-stone-900 dark:text-stone-100"
              />
              <button
                type="button"
                onClick={handleCopySepayUrl}
                className="h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {sepayCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{sepayCopied ? "Đã chép" : "Chép"}</span>
              </button>
            </div>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
              Tiền tố nội dung CK
            </span>
            <input
              type="text"
              value={sepayDraft.transferPrefix}
              onChange={(e) => setSepayDraft((p) => ({ ...p, transferPrefix: e.target.value }))}
              placeholder="HSK"
              className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 font-mono text-xs uppercase text-stone-900 dark:text-stone-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-stone-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Tài khoản: <strong className="text-stone-900 dark:text-stone-100">{bankForm.bankName} · {bankForm.accountNumber}</strong></span>
            <span>· Loại: <strong>Tiền vào</strong></span>
            <span>· Định dạng: <strong>JSON</strong></span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sepayDraft.retryOnError}
                onChange={(e) => setSepayDraft((p) => ({ ...p, retryOnError: e.target.checked }))}
                className="rounded border-stone-300 accent-amber-600"
              />
              <span>Tự gửi lại khi lỗi (tối đa 7 lần)</span>
            </label>
          </div>
          {sepayDraft.savedAt && (
            <span className="text-[10.5px] text-stone-400">
              Đã lưu lúc {formatDateTime(sepayDraft.savedAt)}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={sepayDraft.note}
            onChange={(e) => setSepayDraft((p) => ({ ...p, note: e.target.value }))}
            placeholder="Ghi chú tạm (ví dụ: đã tạo xong bước 1-4 trên my.sepay.vn...)"
            className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
          />
          <button
            type="button"
            onClick={handleSaveSepayDraft}
            className="h-9 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Lưu tạm SePay</span>
          </button>
        </div>
      </div>

      {/* Pending Requests with Bill + Package/Duration Confirmation */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50">
            Đơn nạp kèm ảnh bill chờ xác nhận ({pendingList.length})
          </h3>
          {bankForm.accountHolder && (
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Chủ TK nhận:{" "}
              <strong className="text-amber-700 dark:text-amber-400 uppercase">
                {bankForm.accountHolder}
              </strong>
            </span>
          )}
        </div>
        {loading ? (
          <div className="p-8 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
            <span>Đang tải danh sách yêu cầu nạp tiền...</span>
          </div>
        ) : pendingList.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500 dark:text-stone-400">
            Hiện không có đơn nạp tiền hoặc ảnh chuyển khoản nào đang chờ xác nhận.
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {pendingList.map((r) => {
              const selTier = getSelectedTier(r);
              const selDays = getSelectedDays(r);
              return (
                <div key={r.id} className="p-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {r.billImageDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxReq(r)}
                          title="Bấm để phóng to ảnh bill và đối chiếu"
                          className="relative w-20 h-20 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 shrink-0 cursor-zoom-in"
                        >
                          <img
                            src={r.billImageDataUrl}
                            alt={`Bill ${r.transferCode}`}
                            className="w-full h-full object-cover"
                          />
                          <span className="inset-x-0 bottom-0 absolute bg-black/60 text-white text-[10px] py-0.5 text-center font-semibold">
                            Xem bill
                          </span>
                        </button>
                      ) : (
                        <div className="w-20 h-20 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/50 flex flex-col items-center justify-center text-stone-400 shrink-0 text-[10px] text-center px-1">
                          <ImageIcon className="w-4 h-4 mb-1" />
                          <span>Chưa có bill</span>
                        </div>
                      )}

                      <div className="min-w-0 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-stone-900 dark:text-stone-50">
                            {resolveClearStudentName({
                              uid: r.uid,
                              displayName: r.displayName,
                              email: r.email,
                            })}
                          </span>
                          <span className="rounded border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 dark:text-stone-300">
                            #{getShortStudentCode(r.uid)}
                          </span>
                          <span className="font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            {formatVnd(r.amountVnd)}
                          </span>
                          <span className="font-mono text-stone-600 dark:text-stone-300">
                            · Nội dung CK: <strong>{r.transferCode}</strong>
                          </span>
                        </div>
                        <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Học viên đăng ký:{" "}
                          {r.targetVipTier === "vip_lifetime"
                            ? `${VIP_TIER_LABELS.vip_lifetime} · Trọn đời`
                            : r.targetVipTier
                              ? `${VIP_TIER_LABELS[r.targetVipTier]} · ${formatDurationLabel(r.durationDays || 30)}`
                              : "Nạp vào ví"}
                        </p>
                        <p className="text-stone-500 dark:text-stone-400">
                          {r.email || r.uid} · {formatDateTime(r.createdAt)}
                          {r.note ? ` · Ghi chú HV: "${r.note}"` : ""}
                        </p>
                      </div>
                    </div>

                    {/* Package & Duration confirmation controls */}
                    <div className="flex flex-col gap-2 shrink-0 lg:min-w-[310px]">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Chọn gói VIP xác nhận"
                          value={selTier}
                          onChange={(e) => {
                            const nextTier = e.target.value as VipPlanId;
                            setConfirmPlans((prev) => ({
                              ...prev,
                              [r.id]: nextTier,
                            }));
                            if (nextTier !== "vip_lifetime") {
                              setConfirmDurations((prev) => ({
                                ...prev,
                                [r.id]: normalizeDurationDays(
                                  prev[r.id] ?? r.durationDays ?? getDefaultDurationForPlan(nextTier),
                                  nextTier
                                ),
                              }));
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-semibold text-stone-900 dark:text-stone-100"
                        >
                          {VIP_PLANS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                          <option value={LIFETIME_VIP_PLAN.id}>
                            {LIFETIME_VIP_PLAN.name} (1.459k)
                          </option>
                        </select>
                        {selTier === "vip_lifetime" ? (
                          <div className="h-8 px-2.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-center">
                            Trọn đời
                          </div>
                        ) : (
                          <select
                            aria-label="Chọn thời hạn xác nhận"
                            value={selDays}
                            onChange={(e) =>
                              setConfirmDurations((prev) => ({
                                ...prev,
                                [r.id]: Number(e.target.value),
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-semibold text-stone-900 dark:text-stone-100"
                          >
                            {getDurationOptionsForPlan(selTier).map((opt) => (
                              <option key={opt.days} value={opt.days}>
                                {opt.shortLabel} ({opt.days}n)
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void handleConfirmPackage(r)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {selTier === "vip_lifetime"
                              ? `Xác nhận ${VIP_TIER_LABELS.vip_lifetime}`
                              : `Xác nhận ${VIP_TIER_LABELS[selTier]} · ${selDays}n`}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void handleCreditWalletOnly(r)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <span>+Ví</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void handleReject(r)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={adminNotes[r.id] || ""}
                    onChange={(e) =>
                      setAdminNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    placeholder="Ghi chú xác nhận / lý do từ chối gửi lại học viên (tùy chọn)..."
                    className="w-full h-8 px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-[11px] text-stone-800 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-amber-500"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full History */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800">
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50">
            Lịch sử toàn bộ giao dịch &amp; xác nhận gói ({requests.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 text-stone-500 dark:text-stone-400">
                <th className="px-4 py-2.5">Học viên</th>
                <th className="px-4 py-2.5">Ảnh bill</th>
                <th className="px-4 py-2.5">Mã CK</th>
                <th className="px-4 py-2.5 text-right">Số tiền</th>
                <th className="px-4 py-2.5">Gói &amp; Thời hạn</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                    Chưa có giao dịch nạp tiền nào.
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-50">
                        <span>
                          {resolveClearStudentName({
                            uid: r.uid,
                            displayName: r.displayName,
                            email: r.email,
                          })}
                        </span>
                        <span className="rounded border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1 py-0.5 font-mono text-[9px] font-semibold text-stone-600 dark:text-stone-300">
                          #{getShortStudentCode(r.uid)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                        {r.email || "Tài khoản khách"}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.billImageDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxReq(r)}
                          className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 hover:underline font-semibold cursor-pointer"
                        >
                          <img
                            src={r.billImageDataUrl}
                            alt={`Bill ${r.transferCode}`}
                            className="w-8 h-8 rounded object-cover border border-stone-200 dark:border-stone-700"
                          />
                          <span>Xem</span>
                        </button>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-stone-500 dark:text-stone-400">
                      {r.transferCode}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-stone-900 dark:text-stone-100">
                      {formatVnd(r.amountVnd)}
                    </td>
                    <td className="px-4 py-2.5 text-stone-700 dark:text-stone-200">
                      {r.activatedVipTier === "vip_lifetime"
                        ? `${VIP_TIER_LABELS.vip_lifetime} (Trọn đời)`
                        : r.activatedVipTier
                          ? `${VIP_TIER_LABELS[r.activatedVipTier]} (${r.activatedDurationDays || 30} ngày)`
                          : r.targetVipTier === "vip_lifetime"
                            ? `${VIP_TIER_LABELS.vip_lifetime} (Trọn đời)`
                            : r.targetVipTier
                              ? `${VIP_TIER_LABELS[r.targetVipTier]} (${r.durationDays || 30} ngày)`
                              : "Nạp ví"}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">
                      <span
                        className={
                          r.status === "approved"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : r.status === "rejected"
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-amber-700 dark:text-amber-400"
                        }
                      >
                        {r.status === "approved"
                          ? "Đã xác nhận"
                          : r.status === "rejected"
                            ? "Từ chối"
                            : "Chờ duyệt"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-stone-500">
                      {formatDateTime(r.reviewedAt || r.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bill Verification & Package Confirmation Lightbox */}
      {lightboxReq && lightboxReq.billImageDataUrl && (
        <div
          className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Đối chiếu ảnh chuyển tiền và xác nhận gói"
          onClick={() => setLightboxReq(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-2xl grid grid-cols-1 md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:col-span-7 bg-stone-950 flex items-center justify-center p-3 rounded-t-3xl md:rounded-l-3xl md:rounded-tr-none">
              <img
                src={lightboxReq.billImageDataUrl}
                alt={`Bill ${lightboxReq.transferCode}`}
                className="max-h-[78vh] w-auto object-contain rounded-xl"
              />
            </div>

            <div className="md:col-span-5 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-base font-bold text-stone-900 dark:text-stone-50">
                      Đối chiếu bill &amp; xác nhận gói
                    </h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Kiểm tra số tiền, mã CK và chủ TK nhận trước khi kích hoạt.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxReq(null)}
                    aria-label="Đóng"
                    className="w-8 h-8 rounded-lg bg-stone-100 dark:bg-stone-800 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2 text-xs rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3.5">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span>Học viên:</span>
                    <strong className="text-stone-900 dark:text-stone-50">
                      {resolveClearStudentName({
                        uid: lightboxReq.uid,
                        displayName: lightboxReq.displayName,
                        email: lightboxReq.email,
                      })}
                    </strong>
                    <span className="rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 dark:text-stone-300">
                      #{getShortStudentCode(lightboxReq.uid)}
                    </span>
                  </p>
                  <p className="text-stone-600 dark:text-stone-300 break-all">
                    Email: {lightboxReq.email || lightboxReq.uid}
                  </p>
                  <p>
                    Số tiền:{" "}
                    <strong className="text-amber-700 dark:text-amber-400 font-mono text-sm">
                      {formatVnd(lightboxReq.amountVnd)}
                    </strong>
                  </p>
                  <p>
                    Nội dung CK:{" "}
                    <strong className="font-mono text-stone-900 dark:text-stone-50">
                      {lightboxReq.transferCode}
                    </strong>
                  </p>
                  {lightboxReq.note && <p>Ghi chú HV: &ldquo;{lightboxReq.note}&rdquo;</p>}
                  <div className="pt-2 border-t border-stone-200 dark:border-stone-700">
                    <p>
                      Chủ TK nhận của Admin:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-400 uppercase">
                        {bankForm.accountHolder || "Chưa cấu hình"}
                      </strong>
                    </p>
                    <p className="text-stone-500 dark:text-stone-400">
                      {bankForm.bankName} · {bankForm.accountNumber}
                    </p>
                  </div>
                </div>

                {lightboxReq.status === "pending" && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Gói kích hoạt"
                        value={getSelectedTier(lightboxReq)}
                        onChange={(e) => {
                          const nextTier = e.target.value as VipPlanId;
                          setConfirmPlans((prev) => ({
                            ...prev,
                            [lightboxReq.id]: nextTier,
                          }));
                          if (nextTier !== "vip_lifetime") {
                            setConfirmDurations((prev) => ({
                              ...prev,
                              [lightboxReq.id]: normalizeDurationDays(
                                prev[lightboxReq.id] ??
                                  lightboxReq.durationDays ??
                                  getDefaultDurationForPlan(nextTier),
                                nextTier
                              ),
                            }));
                          }
                        }}
                        className="h-9 px-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-xs font-semibold"
                      >
                        {VIP_PLANS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                        <option value={LIFETIME_VIP_PLAN.id}>
                          {LIFETIME_VIP_PLAN.name} (1.459k)
                        </option>
                      </select>
                      {getSelectedTier(lightboxReq) === "vip_lifetime" ? (
                        <div className="h-9 px-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-center">
                          Trọn đời
                        </div>
                      ) : (
                        <select
                          aria-label="Thời hạn kích hoạt"
                          value={getSelectedDays(lightboxReq)}
                          onChange={(e) =>
                            setConfirmDurations((prev) => ({
                              ...prev,
                              [lightboxReq.id]: Number(e.target.value),
                            }))
                          }
                          className="h-9 px-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-xs font-semibold"
                        >
                          {getDurationOptionsForPlan(getSelectedTier(lightboxReq)).map((opt) => (
                            <option key={opt.days} value={opt.days}>
                              {opt.shortLabel} ({opt.days}n)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <input
                      type="text"
                      value={adminNotes[lightboxReq.id] || ""}
                      onChange={(e) =>
                        setAdminNotes((prev) => ({
                          ...prev,
                          [lightboxReq.id]: e.target.value,
                        }))
                      }
                      placeholder="Ghi chú xác nhận / lý do từ chối..."
                      className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-xs"
                    />
                  </div>
                )}
              </div>

              {lightboxReq.status === "pending" && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={busyId === lightboxReq.id}
                    onClick={() => void handleConfirmPackage(lightboxReq)}
                    className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {getSelectedTier(lightboxReq) === "vip_lifetime"
                        ? `Xác nhận bill & Mở ${VIP_TIER_LABELS.vip_lifetime}`
                        : `Xác nhận bill & Mở ${VIP_TIER_LABELS[getSelectedTier(lightboxReq)]} · ${getSelectedDays(lightboxReq)} ngày`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === lightboxReq.id}
                    onClick={() => void handleCreditWalletOnly(lightboxReq)}
                    className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Chỉ cộng tiền vào ví học viên</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === lightboxReq.id}
                    onClick={() => void handleReject(lightboxReq)}
                    className="w-full h-9 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Từ chối (Bill chưa khớp)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
