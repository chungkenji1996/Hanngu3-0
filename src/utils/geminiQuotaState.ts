// Shared client-side Gemini API quota tracker so every feature can seamlessly switch
// to local browser / DSP / dictionary engines when Free Tier quota (429) runs out.

const listeners = new Set<() => void>();
let quotaExhaustedUntilMs = 0;

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
}

export function markGeminiQuotaExhausted(retryAfterSeconds?: number): void {
  const rawSec = Number(retryAfterSeconds || 0);
  // Cap automatic client skip window at 10 minutes (user can always force retry with "Thử lại AI")
  const cooldownSec = Number.isFinite(rawSec) && rawSec > 0 ? Math.min(Math.max(rawSec, 30), 600) : 300;
  const nextUntil = Date.now() + cooldownSec * 1000;
  if (nextUntil > quotaExhaustedUntilMs) {
    quotaExhaustedUntilMs = nextUntil;
    notifyListeners();
  }
}

export function clearGeminiQuotaExhausted(): void {
  if (quotaExhaustedUntilMs !== 0) {
    quotaExhaustedUntilMs = 0;
    notifyListeners();
  }
}

export function isGeminiQuotaExhausted(): boolean {
  if (quotaExhaustedUntilMs <= 0) return false;
  if (Date.now() >= quotaExhaustedUntilMs) {
    quotaExhaustedUntilMs = 0;
    notifyListeners();
    return false;
  }
  return true;
}

export function getGeminiQuotaRemainingSec(): number {
  if (!isGeminiQuotaExhausted()) return 0;
  return Math.max(1, Math.ceil((quotaExhaustedUntilMs - Date.now()) / 1000));
}

export function subscribeGeminiQuota(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isQuotaExhaustedHttpResponse(
  status: number,
  data?: { code?: unknown; error?: unknown }
): boolean {
  if (status === 429 || status === 503) return true;
  const code = String(data?.code || "").toUpperCase();
  if (code === "QUOTA_EXHAUSTED" || code === "API_KEY_ERROR") return true;
  const errStr = String(data?.error || "").toLowerCase();
  return (
    errStr.includes("hạn mức") ||
    errStr.includes("quota") ||
    errStr.includes("resource_exhausted") ||
    errStr.includes("chưa cấu hình gemini_api_key")
  );
}
