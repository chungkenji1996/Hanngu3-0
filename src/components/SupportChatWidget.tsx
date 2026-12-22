import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessageSquare, Send, Wifi, WifiOff, X } from "lucide-react";
import type { SupportChatMessage, SupportChatThread, TopUpRequest } from "../types/hsk";
import {
  connectSupportChatWs,
  fetchSupportThreadApi,
  fetchSupportThreadsApi,
  markSupportThreadReadApi,
  sendSupportMessageApi,
  type SupportWsEvent,
  type SupportWsHandle,
} from "../services/vipAndChatSync";
import { auth } from "../firebase";
import {
  loadSupportMessagesFromFirestore,
  loadSupportThreadsFromFirestore,
  markSupportThreadReadInFirestore,
  mergeSupportMessages,
  mergeSupportThreads,
  saveSupportMessageToFirestore,
} from "../services/firestorePersistence";

interface SupportChatWidgetProps {
  open: boolean;
  onClose: () => void;
  onToggle?: () => void;
  isOwnerAdmin: boolean;
  getAuthToken: () => Promise<string | null>;
  userName: string;
  onUnreadChange?: (count: number) => void;
  onAdminOnlineChange?: (online: boolean) => void;
  onTopUpUpdated?: (request: TopUpRequest) => void;
}

function formatTimeShort(iso: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function SupportChatWidget({
  open,
  onClose,
  onToggle,
  isOwnerAdmin,
  getAuthToken,
  userName,
  onUnreadChange,
  onAdminOnlineChange,
  onTopUpUpdated,
}: SupportChatWidgetProps) {
  const [threads, setThreads] = useState<SupportChatThread[]>([]);
  const [activeStudentUid, setActiveStudentUid] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [unreadBadge, setUnreadBadge] = useState(0);
  const [adminOnline, setAdminOnline] = useState(false);
  const [onlineStudentUids, setOnlineStudentUids] = useState<string[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<SupportWsHandle | null>(null);
  const openRef = useRef(open);
  const activeStudentUidRef = useRef<string | null>(activeStudentUid);
  const onUnreadChangeRef = useRef(onUnreadChange);
  const onAdminOnlineChangeRef = useRef(onAdminOnlineChange);
  const onTopUpUpdatedRef = useRef(onTopUpUpdated);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    activeStudentUidRef.current = activeStudentUid;
  }, [activeStudentUid]);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
  }, [onUnreadChange]);

  useEffect(() => {
    onAdminOnlineChangeRef.current = onAdminOnlineChange;
  }, [onAdminOnlineChange]);

  useEffect(() => {
    onTopUpUpdatedRef.current = onTopUpUpdated;
  }, [onTopUpUpdated]);

  const syncUnreadBadge = useCallback((next: number) => {
    const safe = Math.max(0, next);
    setUnreadBadge(safe);
    onUnreadChangeRef.current?.(safe);
  }, []);

  const syncAdminOnline = useCallback((online: boolean) => {
    setAdminOnline(online);
    onAdminOnlineChangeRef.current?.(online);
  }, []);

  const loadUnreadSummary = useCallback(async () => {
    const token = await getAuthToken();
    if (!token) return;
    try {
      if (isOwnerAdmin) {
        const res = await fetchSupportThreadsApi(token);
        setThreads(res.threads);
        syncUnreadBadge(res.unreadTotal);
        if (typeof res.adminOnline === "boolean") syncAdminOnline(res.adminOnline);
        if (Array.isArray(res.onlineStudentUids)) setOnlineStudentUids(res.onlineStudentUids);
      } else {
        const res = await fetchSupportThreadApi(token);
        syncUnreadBadge(res.unreadCount);
        if (typeof res.adminOnline === "boolean") syncAdminOnline(res.adminOnline);
      }
    } catch {
      // Quietly ignore transient background errors
    }
  }, [getAuthToken, isOwnerAdmin, syncUnreadBadge, syncAdminOnline]);

  const loadConversation = useCallback(
    async (studentUid?: string, silent = false) => {
      const token = await getAuthToken();
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        if (isOwnerAdmin && !studentUid) {
          const [res, fsThreads] = await Promise.all([
            fetchSupportThreadsApi(token),
            loadSupportThreadsFromFirestore(),
          ]);
          const mergedThreads = mergeSupportThreads(res.threads || [], fsThreads);
          const mergedUnread = mergedThreads.reduce((s, t) => s + (t.unreadForAdmin || 0), 0);
          setThreads(mergedThreads);
          syncUnreadBadge(mergedUnread);
          if (typeof res.adminOnline === "boolean") syncAdminOnline(res.adminOnline);
          if (Array.isArray(res.onlineStudentUids)) setOnlineStudentUids(res.onlineStudentUids);
          setError(null);
        } else {
          const targetUid = studentUid || auth.currentUser?.uid || "";
          const [res, fsMsgs] = await Promise.all([
            fetchSupportThreadApi(token, studentUid),
            targetUid ? loadSupportMessagesFromFirestore(targetUid) : Promise.resolve([]),
          ]);
          const mergedMsgs = mergeSupportMessages(res.messages || [], fsMsgs);
          setMessages(mergedMsgs);
          if (typeof res.adminOnline === "boolean") syncAdminOnline(res.adminOnline);
          setError(null);
          if (res.unreadCount > 0) {
            wsRef.current?.markRead(studentUid);
            await markSupportThreadReadApi(token, studentUid).catch(() => {});
            const readUid = studentUid || res.studentUid || auth.currentUser?.uid;
            if (readUid) {
              void markSupportThreadReadInFirestore(readUid, isOwnerAdmin ? "admin" : "student");
            }
            if (isOwnerAdmin && studentUid) {
              setThreads((prev) => {
                const updated = prev.map((t) =>
                  t.studentUid === studentUid ? { ...t, unreadForAdmin: 0 } : t
                );
                const nextTotal = updated.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
                syncUnreadBadge(nextTotal);
                return updated;
              });
            } else {
              syncUnreadBadge(0);
            }
          }
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Không thể tải tin nhắn.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [getAuthToken, isOwnerAdmin, syncUnreadBadge, syncAdminOnline]
  );

  // Real-time WebSocket connection (kept alive so Header badge & live top-up status always stay updated)
  useEffect(() => {
    const handleEvent = (ev: SupportWsEvent) => {
      if (ev.type === "ready" || ev.type === "presence") {
        syncAdminOnline(Boolean(ev.adminOnline));
        if (Array.isArray(ev.onlineStudentUids)) {
          setOnlineStudentUids(ev.onlineStudentUids);
        }
        return;
      }

      if (ev.type === "topup_updated") {
        onTopUpUpdatedRef.current?.(ev.request);
        return;
      }

      if (ev.type === "support_read") {
        if (isOwnerAdmin && ev.role === "admin") {
          setThreads((prev) => {
            const updated = prev.map((t) =>
              t.studentUid === ev.studentUid ? { ...t, unreadForAdmin: 0 } : t
            );
            const nextTotal = updated.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
            syncUnreadBadge(nextTotal);
            return updated;
          });
        } else if (!isOwnerAdmin && ev.role === "student") {
          syncUnreadBadge(0);
        }
        return;
      }

      if (ev.type === "support_message") {
        const { thread, message } = ev;
        const myRole = isOwnerAdmin ? "admin" : "student";
        if (message.senderRole === myRole) {
          void saveSupportMessageToFirestore(thread, message);
        }
        if (isOwnerAdmin) {
          const isViewingThread =
            openRef.current && activeStudentUidRef.current === thread.studentUid;
          const nextThread: SupportChatThread = isViewingThread
            ? { ...thread, unreadForAdmin: 0 }
            : thread;

          setThreads((prev) => {
            const others = prev.filter((t) => t.studentUid !== thread.studentUid);
            const merged = [nextThread, ...others].sort((a, b) =>
              (b.lastMessageAt || "").localeCompare(a.lastMessageAt || "")
            );
            const nextTotal = merged.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
            syncUnreadBadge(nextTotal);
            return merged;
          });

          if (isViewingThread) {
            setMessages((prev) =>
              prev.some((m) => m.id === message.id) ? prev : [...prev, message]
            );
            if (message.senderRole === "student") {
              wsRef.current?.markRead(thread.studentUid);
              void markSupportThreadReadInFirestore(thread.studentUid, "admin");
            }
          }
        } else {
          // Student side
          setMessages((prev) =>
            prev.some((m) => m.id === message.id) ? prev : [...prev, message]
          );
          if (openRef.current) {
            syncUnreadBadge(0);
            if (message.senderRole === "admin") {
              wsRef.current?.markRead();
              void markSupportThreadReadInFirestore(thread.studentUid, "student");
            }
          } else if (message.senderRole === "admin") {
            syncUnreadBadge(thread.unreadForStudent || 1);
          }
        }
        return;
      }

      if (ev.type === "error") {
        setError(ev.error || "Có lỗi kết nối chat trực tuyến.");
      }
    };

    const handle = connectSupportChatWs(getAuthToken, handleEvent, setWsConnected);
    wsRef.current = handle;

    void loadUnreadSummary();

    return () => {
      handle.close();
      wsRef.current = null;
      setWsConnected(false);
    };
  }, [getAuthToken, isOwnerAdmin, loadUnreadSummary, syncAdminOnline, syncUnreadBadge]);

  // Refresh conversation whenever drawer opens or switches thread
  useEffect(() => {
    if (!open) return;
    if (isOwnerAdmin) {
      void loadConversation(activeStudentUid || undefined, false);
    } else {
      void loadConversation(undefined, false);
    }
  }, [open, activeStudentUid, isOwnerAdmin, loadConversation]);

  // Light fallback sync when WS is temporarily offline while drawer is open
  useEffect(() => {
    if (!open || wsConnected) return;
    const interval = window.setInterval(() => {
      if (isOwnerAdmin) {
        void loadConversation(activeStudentUid || undefined, true);
      } else {
        void loadConversation(undefined, true);
      }
    }, 8000);
    return () => window.clearInterval(interval);
  }, [open, wsConnected, activeStudentUid, isOwnerAdmin, loadConversation]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open && endRef.current) {
      endRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open]);

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean || sending) return;
    if (isOwnerAdmin && !activeStudentUid) return;

    setSending(true);
    setError(null);
    const targetUid = isOwnerAdmin ? activeStudentUid || undefined : undefined;

    // Prefer real-time WebSocket delivery
    const sentViaWs = wsRef.current?.sendMessage(clean, targetUid) ?? false;
    if (sentViaWs) {
      setDraft("");
      setSending(false);
      return;
    }

    // Fallback to REST API when WS is momentarily disconnected
    try {
      const token = await getAuthToken();
      if (!token) {
        setError("Vui lòng đăng nhập lại để gửi tin nhắn.");
        return;
      }
      const res = await sendSupportMessageApi(token, clean, targetUid);
      setDraft("");
      void saveSupportMessageToFirestore(res.thread, res.message);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      if (isOwnerAdmin) {
        setThreads((prev) => {
          const others = prev.filter((t) => t.studentUid !== res.thread.studentUid);
          return [res.thread, ...others];
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi tin nhắn.");
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    if (!onToggle) return null;
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={isOwnerAdmin ? "Mở hộp thư chat trực tiếp với học viên" : "Mở tin nhắn hỗ trợ quản trị viên"}
        title={
          isOwnerAdmin
            ? "Tin nhắn học viên"
            : adminOnline
              ? "Quản trị viên đang trực tuyến — bấm để nhắn tin"
              : "Tin nhắn hỗ trợ quản trị viên"
        }
        className="support-chat-float-pos fixed z-[90] w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-lg ring-2 ring-white/90 dark:ring-stone-900 flex items-center justify-center transition-transform cursor-pointer"
      >
        <MessageSquare className="w-5 h-5" />
        {!isOwnerAdmin && adminOnline && (
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full bg-emerald-300 ring-2 ring-emerald-700 absolute bottom-0.5 right-0.5"
          />
        )}
        {unreadBadge > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular absolute -top-1 -right-1 ring-2 ring-white dark:ring-stone-900">
            {unreadBadge > 99 ? "99+" : unreadBadge}
          </span>
        )}
      </button>
    );
  }

  const activeThread = isOwnerAdmin
    ? threads.find((t) => t.studentUid === activeStudentUid) || null
    : null;
  const activeStudentOnline = activeStudentUid
    ? onlineStudentUids.includes(activeStudentUid)
    : false;

  return (
    <div
      className="support-chat-float-pos fixed z-[115] w-[calc(100vw-1.25rem)] max-w-[356px] h-[420px] max-h-[62vh] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="false"
      aria-label={isOwnerAdmin ? "Hộp thư chat học viên" : "Chat hỗ trợ trực tuyến"}
    >
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Compact Window Header */}
        <div className="px-4 py-3.5 bg-stone-900 dark:bg-stone-950 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isOwnerAdmin && activeStudentUid && (
              <button
                type="button"
                onClick={() => {
                  setActiveStudentUid(null);
                  setMessages([]);
                }}
                aria-label="Quay lại danh sách"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold truncate">
                  {isOwnerAdmin
                    ? activeThread
                      ? activeThread.studentName
                      : "Chat trực tiếp học viên"
                    : "Hỗ trợ quản trị viên"}
                </p>
                {isOwnerAdmin && !activeThread && unreadBadge > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                    {unreadBadge > 99 ? "99+" : unreadBadge}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-stone-300 mt-0.5">
                {isOwnerAdmin && activeThread ? (
                  <>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        activeStudentOnline ? "bg-emerald-400" : "bg-stone-500"
                      }`}
                    />
                    <span className="truncate">
                      {activeStudentOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
                      {activeThread.studentEmail ? ` · ${activeThread.studentEmail}` : ""}
                    </span>
                  </>
                ) : isOwnerAdmin ? (
                  <span>
                    {threads.length} hội thoại ·{" "}
                    <strong className="text-emerald-400 font-mono-tabular">
                      {onlineStudentUids.length}
                    </strong>{" "}
                    đang trực tuyến
                  </span>
                ) : (
                  <>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        adminOnline ? "bg-emerald-400" : "bg-stone-500"
                      }`}
                    />
                    <span className="truncate">
                      {adminOnline
                        ? "Quản trị viên đang trực tuyến"
                        : "Quản trị viên tạm ngoại tuyến · vẫn gửi tin được"}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              title={wsConnected ? "Đang kết nối trực tuyến thời gian thực" : "Đang kết nối lại..."}
              className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                wsConnected
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {wsConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ chat"
              className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {isOwnerAdmin && !activeStudentUid ? (
          <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
            {loading && (
              <div className="p-6 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang tải danh sách học viên...
              </div>
            )}
            {!loading && threads.length === 0 && (
              <div className="p-8 text-center text-xs text-stone-500 dark:text-stone-400">
                Chưa có học viên nào nhắn tin hỗ trợ.
              </div>
            )}
            {threads.map((t) => {
              const isOnline = onlineStudentUids.includes(t.studentUid);
              return (
                <button
                  key={t.studentUid}
                  type="button"
                  onClick={() => setActiveStudentUid(t.studentUid)}
                  className="w-full px-4 py-3.5 text-left hover:bg-stone-50 dark:hover:bg-stone-800/70 flex items-start justify-between gap-2.5 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1 flex items-start gap-2.5">
                    <span
                      className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                        isOnline ? "bg-emerald-500" : "bg-stone-300 dark:bg-stone-600"
                      }`}
                      title={isOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                        {t.studentName}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {t.lastSenderRole === "admin" ? "Bạn: " : ""}
                        {t.lastMessageText}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[10px] text-stone-400 font-mono-tabular">
                      {formatTimeShort(t.lastMessageAt)}
                    </span>
                    {t.unreadForAdmin > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                        {t.unreadForAdmin}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-stone-50/70 dark:bg-stone-950/50">
              {loading && (
                <div className="py-6 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải hội thoại...
                </div>
              )}
              {!loading && messages.length === 0 && (
                <div className="py-10 px-4 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">
                    Xin chào {userName}!
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                    Nhắn tin trực tuyến ngay tại đây nếu bạn cần hỗ trợ bài học, kiểm tra bill chuyển khoản hoặc mở khóa gói VIP.
                  </p>
                </div>
              )}
              {messages.map((m) => {
                const isMine = isOwnerAdmin
                  ? m.senderRole === "admin"
                  : m.senderRole === "student";
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                        isMine
                          ? "bg-amber-600 text-white rounded-br-sm"
                          : "bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-bl-sm"
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="text-[10px] text-stone-400 mt-0.5 px-1 font-mono-tabular">
                      {isMine ? "Bạn" : m.senderName} · {formatTimeShort(m.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {error && (
              <p className="px-4 py-2 text-[11px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border-t border-red-200 dark:border-red-900/50">
                {error}
              </p>
            )}

            <div className="p-3 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex items-center gap-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Nhập tin nhắn trực tuyến..."
                className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-transparent focus:border-amber-500 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={!draft.trim() || sending}
                aria-label="Gửi tin nhắn"
                className="w-10 h-10 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
