import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare, RefreshCw, Send, Wifi, WifiOff } from "lucide-react";
import type { SupportChatMessage, SupportChatThread } from "../types/hsk";
import {
  connectSupportChatWs,
  fetchSupportThreadApi,
  fetchSupportThreadsApi,
  markSupportThreadReadApi,
  sendSupportMessageApi,
  type SupportWsEvent,
  type SupportWsHandle,
} from "../services/vipAndChatSync";
import {
  loadSupportMessagesFromFirestore,
  loadSupportThreadsFromFirestore,
  markSupportThreadReadInFirestore,
  mergeSupportMessages,
  mergeSupportThreads,
  saveSupportMessageToFirestore,
} from "../services/firestorePersistence";
import {
  formatStudentIdentityMeta,
  getShortStudentCode,
  resolveClearStudentName,
} from "../utils/studentDisplay";

interface AdminSupportInboxPanelProps {
  getAdminToken: () => Promise<string | null>;
  onUnreadChange?: (count: number) => void;
}

function formatTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

export default function AdminSupportInboxPanel({
  getAdminToken,
  onUnreadChange,
}: AdminSupportInboxPanelProps) {
  const [threads, setThreads] = useState<SupportChatThread[]>([]);
  const [selectedUid, setSelectedUid] = useState<string>("");
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [onlineStudentUids, setOnlineStudentUids] = useState<string[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [draft, setDraft] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<SupportWsHandle | null>(null);
  const selectedUidRef = useRef<string>(selectedUid);
  const onUnreadChangeRef = useRef(onUnreadChange);
  const getAdminTokenRef = useRef(getAdminToken);

  useEffect(() => {
    selectedUidRef.current = selectedUid;
  }, [selectedUid]);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
  }, [onUnreadChange]);

  useEffect(() => {
    getAdminTokenRef.current = getAdminToken;
  }, [getAdminToken]);

  const stableGetAdminToken = useCallback(async () => getAdminTokenRef.current(), []);

  const loadThreads = useCallback(async (silent = false) => {
    const token = await getAdminTokenRef.current();
    if (!token) return;
    if (!silent) setLoadingThreads(true);
    try {
      const [res, fsThreads] = await Promise.all([
        fetchSupportThreadsApi(token),
        loadSupportThreadsFromFirestore(),
      ]);
      const mergedThreads = mergeSupportThreads(res.threads || [], fsThreads);
      const unreadTotal = mergedThreads.reduce((s, t) => s + (t.unreadForAdmin || 0), 0);
      setThreads(mergedThreads);
      if (Array.isArray(res.onlineStudentUids)) {
        setOnlineStudentUids(res.onlineStudentUids);
      }
      onUnreadChangeRef.current?.(unreadTotal);
      setSelectedUid((prev) => prev || mergedThreads[0]?.studentUid || "");
      setError(null);
    } catch (err) {
      const fsThreads = await loadSupportThreadsFromFirestore();
      if (fsThreads.length > 0) {
        setThreads(fsThreads);
        onUnreadChangeRef.current?.(
          fsThreads.reduce((s, t) => s + (t.unreadForAdmin || 0), 0)
        );
        setSelectedUid((prev) => prev || fsThreads[0]?.studentUid || "");
      } else if (!silent) {
        setError(err instanceof Error ? err.message : "Không thể tải hộp thư.");
      }
    } finally {
      if (!silent) setLoadingThreads(false);
    }
  }, []);

  const loadMessages = useCallback(
    async (studentUid: string, silent = false) => {
      if (!studentUid) {
        setMessages([]);
        return;
      }
      const token = await getAdminTokenRef.current();
      if (!token) return;
      if (!silent) setLoadingMsgs(true);
      try {
        const [res, fsMsgs] = await Promise.all([
          fetchSupportThreadApi(token, studentUid),
          loadSupportMessagesFromFirestore(studentUid),
        ]);
        setMessages(mergeSupportMessages(res.messages || [], fsMsgs));
        if (res.unreadCount > 0) {
          wsRef.current?.markRead(studentUid);
          await markSupportThreadReadApi(token, studentUid).catch(() => {});
          void markSupportThreadReadInFirestore(studentUid, "admin");
          setThreads((prev) => {
            const updated = prev.map((t) =>
              t.studentUid === studentUid ? { ...t, unreadForAdmin: 0 } : t
            );
            const nextTotal = updated.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
            onUnreadChangeRef.current?.(nextTotal);
            return updated;
          });
        }
      } catch (err) {
        const fsMsgs = await loadSupportMessagesFromFirestore(studentUid);
        if (fsMsgs.length > 0) {
          setMessages(fsMsgs);
        } else if (!silent) {
          setError(err instanceof Error ? err.message : "Không thể tải hội thoại.");
        }
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    []
  );

  // Real-time WebSocket direct chat for Owner Admin inbox
  useEffect(() => {
    void loadThreads(false);

    const handleEvent = (ev: SupportWsEvent) => {
      if (ev.type === "ready" || ev.type === "presence") {
        if (Array.isArray(ev.onlineStudentUids)) {
          setOnlineStudentUids(ev.onlineStudentUids);
        }
        return;
      }

      if (ev.type === "support_read" && ev.role === "admin") {
        setThreads((prev) => {
          const updated = prev.map((t) =>
            t.studentUid === ev.studentUid ? { ...t, unreadForAdmin: 0 } : t
          );
          const nextTotal = updated.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
          onUnreadChangeRef.current?.(nextTotal);
          return updated;
        });
        return;
      }

      if (ev.type === "support_message") {
        const { thread, message } = ev;
        if (message.senderRole === "admin") {
          void saveSupportMessageToFirestore(thread, message);
        }
        const isViewing = selectedUidRef.current === thread.studentUid;
        const nextThread: SupportChatThread = isViewing
          ? { ...thread, unreadForAdmin: 0 }
          : thread;

        setThreads((prev) => {
          const others = prev.filter((t) => t.studentUid !== thread.studentUid);
          const merged = [nextThread, ...others].sort((a, b) =>
            (b.lastMessageAt || "").localeCompare(a.lastMessageAt || "")
          );
          const nextTotal = merged.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
          onUnreadChangeRef.current?.(nextTotal);
          return merged;
        });

        setSelectedUid((prev) => prev || thread.studentUid);

        if (isViewing) {
          setMessages((prev) =>
            prev.some((m) => m.id === message.id) ? prev : [...prev, message]
          );
          if (message.senderRole === "student") {
            wsRef.current?.markRead(thread.studentUid);
            void markSupportThreadReadInFirestore(thread.studentUid, "admin");
          }
        }
        return;
      }

      if (ev.type === "error") {
        setError(ev.error || "Có lỗi kết nối chat trực tuyến.");
      }
    };

    const handle = connectSupportChatWs(stableGetAdminToken, handleEvent, setWsConnected);
    wsRef.current = handle;

    return () => {
      handle.close();
      wsRef.current = null;
      setWsConnected(false);
    };
  }, [stableGetAdminToken, loadThreads]);

  // Light REST fallback only if WS disconnects temporarily
  useEffect(() => {
    if (wsConnected) return;
    const timer = window.setInterval(() => {
      void loadThreads(true);
      if (selectedUidRef.current) void loadMessages(selectedUidRef.current, true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [wsConnected, loadThreads, loadMessages]);

  useEffect(() => {
    if (selectedUid) void loadMessages(selectedUid, false);
  }, [selectedUid, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean || !selectedUid || sending) return;
    setSending(true);
    setError(null);

    const sentViaWs = wsRef.current?.sendMessage(clean, selectedUid) ?? false;
    if (sentViaWs) {
      setDraft("");
      setSending(false);
      return;
    }

    try {
      const token = await getAdminToken();
      if (!token) return;
      const res = await sendSupportMessageApi(token, clean, selectedUid);
      setDraft("");
      void saveSupportMessageToFirestore(res.thread, res.message);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setThreads((prev) => {
        const others = prev.filter((t) => t.studentUid !== res.thread.studentUid);
        return [res.thread, ...others];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi tin nhắn.");
    } finally {
      setSending(false);
    }
  };

  const activeThread = threads.find((t) => t.studentUid === selectedUid) || null;
  const activeOnline = selectedUid ? onlineStudentUids.includes(selectedUid) : false;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[500px]">
      {/* Thread List */}
      <div className="lg:col-span-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col max-h-[560px]">
        <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50 truncate">
              Chat học viên ({threads.length})
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono-tabular">
                {onlineStudentUids.length}
              </span>{" "}
              đang trực tuyến
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              title={wsConnected ? "Kết nối trực tuyến thời gian thực" : "Đang kết nối lại..."}
              className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                wsConnected
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
              }`}
            >
              {wsConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            </span>
            <button
              type="button"
              onClick={() => void loadThreads(false)}
              aria-label="Làm mới hộp thư"
              className="w-8 h-8 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center text-stone-600 dark:text-stone-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingThreads ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
          {!loadingThreads && threads.length === 0 && (
            <p className="p-6 text-center text-xs text-stone-500">
              Chưa có học viên nào nhắn tin hỗ trợ.
            </p>
          )}
          {threads.map((t) => {
            const active = t.studentUid === selectedUid;
            const isOnline = onlineStudentUids.includes(t.studentUid);
            return (
              <button
                key={t.studentUid}
                type="button"
                onClick={() => setSelectedUid(t.studentUid)}
                className={`w-full px-4 py-3 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? "bg-amber-50 dark:bg-amber-950/30"
                    : "hover:bg-stone-50 dark:hover:bg-stone-800/50"
                }`}
              >
                <div className="min-w-0 flex-1 flex items-start gap-2">
                  <span
                    className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                      isOnline ? "bg-emerald-500" : "bg-stone-300 dark:bg-stone-600"
                    }`}
                    title={isOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-stone-900 dark:text-stone-50 truncate">
                        {resolveClearStudentName({
                          uid: t.studentUid,
                          displayName: t.studentName,
                          email: t.studentEmail,
                        })}
                      </p>
                      <span className="shrink-0 rounded border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1 py-0.5 font-mono text-[9px] font-semibold text-stone-600 dark:text-stone-300">
                        #{getShortStudentCode(t.studentUid)}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                      {t.lastSenderRole === "admin" ? "Bạn: " : ""}
                      {t.lastMessageText}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-[10px] text-stone-400 font-mono-tabular">
                    {formatTime(t.lastMessageAt)}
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
      </div>

      {/* Conversation Pane */}
      <div className="lg:col-span-8 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col max-h-[560px]">
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-stone-500 gap-2">
            <MessageSquare className="w-6 h-6" />
            <p className="text-xs">Chọn một học viên bên trái để chat trực tiếp.</p>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      activeOnline ? "bg-emerald-500" : "bg-stone-300 dark:bg-stone-600"
                    }`}
                  />
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-50 truncate">
                    {resolveClearStudentName({
                      uid: activeThread.studentUid,
                      displayName: activeThread.studentName,
                      email: activeThread.studentEmail,
                    })}
                  </p>
                  <span className="shrink-0 rounded border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 dark:text-stone-300">
                    #{getShortStudentCode(activeThread.studentUid)}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      activeOnline
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-stone-400"
                    }`}
                  >
                    {activeOnline ? "Trực tuyến" : "Ngoại tuyến"}
                  </span>
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
                  {formatStudentIdentityMeta({
                    uid: activeThread.studentUid,
                    email: activeThread.studentEmail,
                  })}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-stone-50/70 dark:bg-stone-950/50">
              {loadingMsgs && (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-stone-500">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                  <span>Đang tải tin nhắn...</span>
                </div>
              )}
              {messages.map((m) => {
                const isMine = m.senderRole === "admin";
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                        isMine
                          ? "bg-amber-600 text-white rounded-br-sm"
                          : "bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-bl-sm"
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="text-[10px] text-stone-400 mt-0.5 font-mono-tabular">
                      {isMine ? "Bạn (Admin)" : m.senderName} · {formatTime(m.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {error && (
              <p className="px-4 py-1.5 text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30">
                {error}
              </p>
            )}

            <div className="p-3 border-t border-stone-200 dark:border-stone-800 flex items-center gap-2">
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
                placeholder="Trả lời trực tiếp học viên..."
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
              <button
                type="button"
                disabled={!draft.trim() || sending}
                onClick={() => void handleSend()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Gửi</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
