import { SpeakingEvaluation } from "../types/hsk";
import {
  isGeminiQuotaExhausted,
  isQuotaExhaustedHttpResponse,
  markGeminiQuotaExhausted,
} from "./geminiQuotaState";
import { evaluateSpeakingOffline } from "./offlineFallback";

export interface EvaluateSpeakingPayload {
  level: number;
  targetHanzi: string;
  targetPinyin: string;
  targetMeaning: string;
  spokenText: string;
  audioBase64?: string;
  mimeType?: string;
  userAudioDataUrl?: string;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function evaluateSpeakingWithRetry(
  payload: EvaluateSpeakingPayload,
  defaultErrorVi = "Không thể chấm điểm phát âm lúc này. Vui lòng thử lại."
): Promise<SpeakingEvaluation> {
  // If Gemini Free Tier quota is already known exhausted in this session,
  // run browser ASR + Web Audio DSP evaluation immediately with zero wait.
  if (isGeminiQuotaExhausted()) {
    return evaluateSpeakingOffline({
      targetHanzi: payload.targetHanzi,
      targetPinyin: payload.targetPinyin,
      spokenText: payload.spokenText,
      audioBase64: payload.audioBase64,
      userAudioDataUrl: payload.userAudioDataUrl,
    });
  }

  const maxAttempts = 2;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 18000);
    try {
      const res = await fetch("/api/speaking/evaluate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          level: payload.level,
          targetHanzi: payload.targetHanzi,
          targetPinyin: payload.targetPinyin,
          targetMeaning: payload.targetMeaning,
          spokenText: payload.spokenText,
          audioBase64: payload.audioBase64 || "",
          mimeType: payload.mimeType || "audio/wav",
        }),
        signal: controller.signal,
      });

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const rawText = await res.text();
      const looksLikeHtml =
        contentType.includes("text/html") ||
        /^\s*<!doctype|^\s*<html/i.test(rawText);

      let data: Record<string, unknown> = {};
      if (!looksLikeHtml && rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          data = {};
        }
      }

      if (!res.ok) {
        // When Gemini Free Tier quota is exhausted or API key unavailable, seamlessly evaluate
        // locally using browser transcript & Web Audio DSP so learning never stops.
        if (isQuotaExhaustedHttpResponse(res.status, data)) {
          const retrySec = Number(
            data.retryAfterSeconds || res.headers.get("Retry-After") || 300
          );
          markGeminiQuotaExhausted(retrySec);
          return evaluateSpeakingOffline({
            targetHanzi: payload.targetHanzi,
            targetPinyin: payload.targetPinyin,
            spokenText: payload.spokenText,
            audioBase64: payload.audioBase64,
            userAudioDataUrl: payload.userAudioDataUrl,
          });
        }

        const msg =
          typeof data.error === "string" && data.error
            ? data.error
            : looksLikeHtml
              ? "Kết nối máy chủ vừa bị gián đoạn tạm thời. Vui lòng thử lại sau vài giây."
              : defaultErrorVi;
        const err = new Error(msg);
        // Retry once on transient 502 gateway hiccup (avoid doubling wait on 504 timeout)
        if (attempt < maxAttempts && res.status === 502) {
          lastError = err;
          await waitMs(250);
          continue;
        }
        throw err;
      }

      if (looksLikeHtml || !rawText.trim()) {
        const proxyErr = new Error(
          "Máy chủ đang làm mới hoặc phản hồi bị gián đoạn. Vui lòng bấm Nói lại sau vài giây."
        );
        if (attempt < maxAttempts) {
          lastError = proxyErr;
          await waitMs(250);
          continue;
        }
        throw proxyErr;
      }

      if (
        typeof data.accuracyScore !== "number" ||
        !Number.isFinite(data.accuracyScore)
      ) {
        throw new Error(
          typeof data.error === "string" && data.error
            ? data.error
            : "Phản hồi chấm phát âm chưa đúng định dạng. Vui lòng bấm Nói lại."
        );
      }

      return {
        ...(data as unknown as SpeakingEvaluation),
        userAudioDataUrl: payload.userAudioDataUrl,
        evaluationSource: "ai",
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error("Phân tích âm thanh phản hồi quá lâu do mạng chậm. Vui lòng bấm Nói lại.");
      }
      lastError =
        err instanceof Error ? err : new Error(defaultErrorVi);
      const isNetworkError =
        lastError instanceof TypeError ||
        /network|failed to fetch|load failed/i.test(lastError.message);
      if (attempt < maxAttempts && isNetworkError) {
        await waitMs(250);
        continue;
      }
      if (attempt >= maxAttempts || !/gián đoạn|làm mới/i.test(lastError.message)) {
        throw lastError;
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw lastError || new Error(defaultErrorVi);
}
