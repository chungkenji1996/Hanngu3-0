import type {
  AdminAuditLogEntry,
  AdminMemberControl,
  BankTransferConfig,
  StudentVipStatusResponse,
  SupportChatMessage,
  SupportChatThread,
  TopUpRequest,
} from "../types/hsk";
import type { VipPlanDefinition } from "../utils/vipPlans";

export type VipPlanId = "vip1" | "vip2" | "vip3" | "vip_lifetime";

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const rawText = await res.text().catch(() => "");
  let data = {} as { error?: string } & T;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as { error?: string } & T;
    } catch {
      if (!res.ok) {
        throw new Error(`${fallbackMsg} (HTTP ${res.status})`);
      }
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return data;
}

export async function fetchVipStatusApi(token: string): Promise<StudentVipStatusResponse> {
  const res = await fetch("/api/vip/status", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<StudentVipStatusResponse>(
    res,
    "Không thể tải thông tin gói VIP và số dư."
  );
}

export async function createTopUpRequestApi(
  token: string,
  payload: {
    amountVnd: number;
    targetVipTier?: VipPlanId;
    durationDays?: number;
    note?: string;
    transferCode?: string;
    billImageDataUrl?: string;
    billFileName?: string;
  }
): Promise<{ ok: true; request: TopUpRequest; bankConfig: BankTransferConfig }> {
  const res = await fetch("/api/vip/topup-request", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể tạo yêu cầu nạp tiền.");
}

export async function uploadTopUpBillApi(
  token: string,
  requestId: string,
  payload: { billImageDataUrl: string; billFileName?: string }
): Promise<{ ok: true; request: TopUpRequest }> {
  const res = await fetch(`/api/vip/topup-request/${encodeURIComponent(requestId)}/bill`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, "Không thể tải lên ảnh bill chuyển khoản.");
}

export async function purchaseVipWithBalanceApi(
  token: string,
  planId: VipPlanId,
  durationDays = 30
): Promise<{
  ok: true;
  control: AdminMemberControl;
  plan?: VipPlanDefinition;
  durationDays?: number;
  priceVnd?: number;
  auditLog?: AdminAuditLogEntry | null;
}> {
  const res = await fetch("/api/vip/purchase", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planId, durationDays }),
  });
  return parseJsonOrThrow(res, "Không thể kích hoạt gói VIP lúc này.");
}

export interface AdminTopUpsListResponse {
  requests: TopUpRequest[];
  totalApprovedVnd: number;
  pendingCount: number;
  pendingAmountVnd: number;
  bankConfig: BankTransferConfig;
}

export async function fetchAdminTopUpsApi(token: string): Promise<AdminTopUpsListResponse> {
  const res = await fetch("/api/admin/topups", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<AdminTopUpsListResponse>(
    res,
    "Không thể tải danh sách nạp tiền."
  );
}

export async function approveAdminTopUpApi(
  token: string,
  requestId: string,
  options?: {
    autoActivateTargetVip?: boolean;
    confirmPackageDirectly?: boolean;
    overrideVipTier?: VipPlanId;
    overrideDurationDays?: number;
    adminNote?: string;
  }
): Promise<{
  ok: true;
  request: TopUpRequest;
  control: AdminMemberControl;
  auditLog: AdminAuditLogEntry;
}> {
  const res = await fetch(`/api/admin/topups/${encodeURIComponent(requestId)}/approve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(options || {}),
  });
  return parseJsonOrThrow(res, "Không thể duyệt yêu cầu nạp tiền.");
}

export async function rejectAdminTopUpApi(
  token: string,
  requestId: string,
  adminNote?: string
): Promise<{
  ok: true;
  request: TopUpRequest;
  auditLog: AdminAuditLogEntry;
}> {
  const res = await fetch(`/api/admin/topups/${encodeURIComponent(requestId)}/reject`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ adminNote }),
  });
  return parseJsonOrThrow(res, "Không thể từ chối yêu cầu nạp tiền.");
}

export async function updateAdminBankConfigApi(
  token: string,
  patch: Partial<
    Pick<
      BankTransferConfig,
      "bankName" | "bankBin" | "accountNumber" | "accountHolder" | "branch" | "transferNotePrefix" | "supportNote"
    >
  >
): Promise<{ ok: true; bankConfig: BankTransferConfig }> {
  const res = await fetch("/api/admin/bank-config", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res, "Không thể lưu thông tin ngân hàng.");
}

export async function fetchSupportThreadsApi(
  token: string
): Promise<{
  threads: SupportChatThread[];
  unreadTotal: number;
  adminOnline?: boolean;
  onlineStudentUids?: string[];
}> {
  const res = await fetch("/api/support-chat/threads", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow(res, "Không thể tải danh sách cuộc trò chuyện.");
}

export async function fetchSupportThreadApi(
  token: string,
  studentUid?: string
): Promise<{
  studentUid: string;
  thread: SupportChatThread | null;
  messages: SupportChatMessage[];
  unreadCount: number;
  adminOnline?: boolean;
  studentOnline?: boolean;
}> {
  const qs = studentUid ? `?studentUid=${encodeURIComponent(studentUid)}` : "";
  const res = await fetch(`/api/support-chat/thread${qs}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow(res, "Không thể tải tin nhắn hỗ trợ.");
}

export async function sendSupportMessageApi(
  token: string,
  text: string,
  studentUid?: string
): Promise<{
  ok: true;
  thread: SupportChatThread;
  message: SupportChatMessage;
}> {
  const res = await fetch("/api/support-chat/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text, ...(studentUid ? { studentUid } : {}) }),
  });
  return parseJsonOrThrow(res, "Không thể gửi tin nhắn.");
}

export async function markSupportThreadReadApi(
  token: string,
  studentUid?: string
): Promise<{ ok: true }> {
  const res = await fetch("/api/support-chat/mark-read", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(studentUid ? { studentUid } : {}),
  });
  return parseJsonOrThrow(res, "Không thể cập nhật trạng thái đã đọc.");
}

export type SupportWsEvent =
  | { type: "ready"; uid: string; isAdmin: boolean; adminOnline: boolean; onlineStudentUids?: string[] }
  | { type: "presence"; adminOnline: boolean; onlineStudentUids?: string[] }
  | { type: "support_message"; thread: SupportChatThread; message: SupportChatMessage }
  | { type: "support_read"; studentUid: string; role: "admin" | "student" }
  | { type: "topup_updated"; request: TopUpRequest }
  | { type: "error"; error: string };

export interface SupportWsHandle {
  sendMessage: (text: string, studentUid?: string) => boolean;
  markRead: (studentUid?: string) => void;
  close: () => void;
}

/**
 * Opens an authenticated real-time WebSocket connection to /ws/support-chat
 * with first-frame bearer token auth, keepalive ping, and exponential reconnect.
 */
export function connectSupportChatWs(
  getAuthToken: () => Promise<string | null>,
  onEvent: (event: SupportWsEvent) => void,
  onConnectionChange?: (connected: boolean) => void
): SupportWsHandle {
  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let pingTimer: number | null = null;
  let attempts = 0;

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    const delay = Math.min(12000, 1200 * Math.pow(1.6, Math.min(attempts, 5)));
    attempts += 1;
    reconnectTimer = window.setTimeout(() => {
      void open();
    }, delay);
  };

  const open = async () => {
    if (disposed) return;
    const token = await getAuthToken().catch(() => null);
    if (disposed || !token) {
      scheduleReconnect();
      return;
    }

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/support-chat`;

    try {
      ws = new WebSocket(url);
    } catch {
      onConnectionChange?.(false);
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      if (disposed || !ws) return;
      ws.send(JSON.stringify({ type: "auth", token }));
    };

    ws.onmessage = (ev) => {
      try {
        const raw = JSON.parse(String(ev.data || "{}")) as
          | SupportWsEvent
          | { type: "pong" }
          | null;
        if (!raw || !raw.type || raw.type === "pong") return;
        const data = raw as SupportWsEvent;
        if (data.type === "ready") {
          attempts = 0;
          onConnectionChange?.(true);
          if (pingTimer !== null) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "ping" }));
            }
          }, 25000);
        }
        onEvent(data);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      onConnectionChange?.(false);
    };

    ws.onclose = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      onConnectionChange?.(false);
      ws = null;
      scheduleReconnect();
    };
  };

  void open();

  return {
    sendMessage: (text: string, studentUid?: string) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(
        JSON.stringify({
          type: "send_message",
          text,
          ...(studentUid ? { studentUid } : {}),
        })
      );
      return true;
    },
    markRead: (studentUid?: string) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          type: "mark_read",
          ...(studentUid ? { studentUid } : {}),
        })
      );
    },
    close: () => {
      disposed = true;
      clearTimers();
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
    },
  };
}

/**
 * Compresses an uploaded image file to a lightweight JPEG/WebP data URL
 * strictly bounded below the server bill upload limit.
 */
export async function compressBillImageFile(file: File): Promise<{
  dataUrl: string;
  fileName: string;
}> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Vui lòng chọn tệp hình ảnh (JPG, PNG hoặc WebP).");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Ảnh quá lớn (tối đa 15MB trước khi nén).");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh đã chọn."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Không thể mở ảnh bill. Vui lòng thử ảnh khác."));
    el.src = rawDataUrl;
  });

  const maxDim = 1080;
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;
  if (targetW > maxDim || targetH > maxDim) {
    const ratio = Math.min(maxDim / targetW, maxDim / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL("image/jpeg", 0.78);
  if (dataUrl.length > 900_000) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.62);
  }
  if (dataUrl.length > 940_000) {
    const shrink = 0.7;
    const c2 = document.createElement("canvas");
    c2.width = Math.max(1, Math.round(targetW * shrink));
    c2.height = Math.max(1, Math.round(targetH * shrink));
    const ctx2 = c2.getContext("2d");
    if (ctx2) {
      ctx2.fillStyle = "#ffffff";
      ctx2.fillRect(0, 0, c2.width, c2.height);
      ctx2.drawImage(img, 0, 0, c2.width, c2.height);
      dataUrl = c2.toDataURL("image/jpeg", 0.6);
    }
  }
  if (dataUrl.length > 940_000) {
    throw new Error("Ảnh quá chi tiết để tải lên. Vui lòng chụp màn hình nhẹ hơn.");
  }

  const safeName = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(0, 120) || "bill.jpg";
  return { dataUrl, fileName: safeName };
}
