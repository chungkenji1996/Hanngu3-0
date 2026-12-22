import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import dotenv from "dotenv";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  addAccountCustomWords,
  adminCreateUserAccount,
  adminDeleteAccountRecord,
  adminSetAccountPassword,
  adminUpdateAccountBasic,
  adminUpsertFullProfile,
  authenticateAccount,
  changeAccountPassword,
  checkDeviceRegistrationQuota,
  checkServerEmailAvailability,
  checkServerPhoneAvailability,
  computeDeviceQuotaKey,
  computeServerEmailHashHex,
  computeServerPhoneHashHex,
  createQuickGuestAccount,
  DEVICE_LIMIT_ERROR_VI,
  exportAccountVaultPayload,
  getAccountData,
  getAccountForAdmin,
  getExtendedProfile,
  issueSessionToken,
  linkGoogleAccountPassword,
  normalizeContact,
  readAllAccountsForAdmin,
  readAllExtendedProfilesForAdmin,
  recordDeviceRegistration,
  registerAccount,
  resetAccountPassword,
  restoreAndAuthenticateAccount,
  restoreAndResetPassword,
  restoreSessionFromVaultOrDevice,
  syncGoogleAccountMirror,
  updateAccountPreferredLevel,
  updateAccountProfile,
  updateAccountProgress,
  updateAccountRecoveryCode,
  updateAccountWritingBoards,
  updateExtendedProfile,
  verifyAccountRecoveryCode,
  verifySessionToken,
  type ContactChannel,
  type PublicUserRecord,
} from "./server/authStore.ts";
import {
  adminDeleteCommunityMember,
  adminUpdateCommunityMemberBasic,
  connectUsersByInviteOrUid,
  disconnectCommunityUsers,
  fetchFirestorePublicShareUrl,
  getCanonicalShareBaseUrl,
  getCustomShareBaseUrl,
  getInvitePreview,
  getLeaderboardForUser,
  hydrateCommunityFromFirestore,
  lookupFirestoreEmailRegistry,
  lookupFirestorePhoneRegistry,
  migrateCommunityMemberUid,
  readAllCommunityMembersForAdmin,
  setCanonicalShareBaseUrl,
  setCustomShareBaseUrl,
  syncCommunityMember,
  updateCommunityPresence,
  verifyFirebaseIdToken,
} from "./server/communityStore.ts";
import {
  appendAuditLog,
  approveTopUpRequest,
  attachTopUpBillImage,
  consumeTeacherTrialTurn,
  createTopUpRequest,
  defaultMemberControl,
  deleteMemberControl,
  ensureMemberTrial,
  getAdminControlsMap,
  getAuditLogs,
  getAuditLogsForMember,
  getBankConfig,
  getMemberControl,
  getSupportThreadWithMessages,
  getTodayUtcDateKey,
  getTotalDepositedByUserMap,
  getUnreadSupportChatsCount,
  isOwnerAdminEmail,
  listSupportThreads,
  listTopUpRequests,
  listTopUpRequestsForUser,
  markSupportThreadRead,
  OWNER_ADMIN_EMAIL,
  purchaseVipWithBalance,
  rejectTopUpRequest,
  sendSupportMessage,
  updateBankConfig,
  updateMemberControl,
} from "./server/adminStore.ts";
import {
  parseAndValidateUsersDbImport,
  safeSyncUsersDatabaseSnapshot,
  serializeUsersDbToCsv,
  syncUsersDatabaseSnapshot,
} from "./server/usersDbStore.ts";
import {
  TRIAL_LIMITS,
  VIP_PLANS,
  getVipAccessRank,
  getVipEntitlements,
  isTrialCurrentlyActive,
} from "./src/utils/vipPlans.ts";
import {
  computeUserLevelSummary,
  getLevelTitle,
} from "./src/utils/levelSystem.ts";
import { resolveClearStudentName } from "./src/utils/studentDisplay.ts";
import type {
  AdminStudentSummary,
  LearningProgress,
} from "./src/types/hsk.ts";
import { RAW_HSK_1 } from "./src/data/vocab/hsk1.ts";
import { RAW_HSK_2 } from "./src/data/vocab/hsk2.ts";
import { RAW_HSK_3 } from "./src/data/vocab/hsk3.ts";
import { RAW_HSK_4 } from "./src/data/vocab/hsk4.ts";
import { RAW_HSK_5 } from "./src/data/vocab/hsk5.ts";
import { RAW_HSK_6 } from "./src/data/vocab/hsk6.ts";
import { RAW_HSK_7 } from "./src/data/vocab/hsk7.ts";
import { RAW_HSK_8 } from "./src/data/vocab/hsk8.ts";
import { RAW_HSK_9 } from "./src/data/vocab/hsk9.ts";
import {
  ADAPTIVE_TEACHER_PERSONAS,
  HSK_TEACHERS,
  PRIMARY_TEACHER_ID,
  TEACHER_BY_ID,
} from "./src/data/hskTeachers.ts";

dotenv.config();

const evalCache = new Map<string, unknown>();
const hanziAnalyzeCache = new Map<string, unknown>();
const ttsCache = new Map<string, string>();
const ttsInFlight = new Map<string, Promise<string>>();
const ttsModelCooldownUntil = new Map<string, { untilMs: number; retryAfterSeconds: number }>();
const transcribeModelCooldownUntil = new Map<string, { untilMs: number; retryAfterSeconds: number }>();
const textModelCooldownUntil = new Map<string, { untilMs: number; retryAfterSeconds: number }>();
const paragraphTranslateCache = new Map<string, unknown>();

function getApiKeyFingerprint(): string {
  const key = process.env.GEMINI_API_KEY || "";
  return key.length > 8 ? `${key.slice(0, 4)}_${key.slice(-4)}` : key;
}

function getModelCooldownRemaining(
  cooldownMap: Map<string, { untilMs: number; retryAfterSeconds: number }>,
  keyFp: string,
  modelKey: string
): number {
  const entry = cooldownMap.get(`${keyFp}:${modelKey}`);
  if (!entry) return 0;
  const now = Date.now();
  if (now >= entry.untilMs) {
    cooldownMap.delete(`${keyFp}:${modelKey}`);
    return 0;
  }
  return Math.max(1, Math.ceil((entry.untilMs - now) / 1000));
}

function recordModelCooldown(
  cooldownMap: Map<string, { untilMs: number; retryAfterSeconds: number }>,
  keyFp: string,
  modelKey: string,
  retrySeconds: number
): void {
  const clamped = Math.min(Math.max(retrySeconds || 300, 60), 86400);
  cooldownMap.set(`${keyFp}:${modelKey}`, {
    untilMs: Date.now() + clamped * 1000,
    retryAfterSeconds: clamped,
  });
}

interface ParsedGeminiError {
  httpStatus: number;
  code: "QUOTA_EXHAUSTED" | "API_KEY_ERROR" | "MODEL_NOT_FOUND" | "INVALID_ARGUMENT" | "INTERNAL_ERROR";
  retryAfterSeconds: number;
  userMessageVi: string;
}

function parseGeminiApiError(err: unknown, fallbackVi: string): ParsedGeminiError {
  const rawObj = err as { status?: number; code?: number; message?: string } | null;
  const rawMessage = typeof rawObj?.message === "string" ? rawObj.message : String(err || "");

  let nestedStatus = Number(rawObj?.status || rawObj?.code || 0);
  let nestedStatusStr = "";
  let retryDelaySeconds = 0;

  try {
    const jsonStart = rawMessage.indexOf("{");
    if (jsonStart >= 0) {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ retryDelay?: string }>;
        };
      };
      if (parsed?.error?.code) nestedStatus = Number(parsed.error.code);
      if (parsed?.error?.status) nestedStatusStr = String(parsed.error.status);
      const details = parsed?.error?.details;
      if (Array.isArray(details)) {
        for (const d of details) {
          if (typeof d?.retryDelay === "string") {
            const m = d.retryDelay.match(/^(\d+(?:\.\d+)?)s$/);
            if (m) {
              retryDelaySeconds = Math.max(retryDelaySeconds, Math.ceil(Number(m[1])));
            }
          }
        }
      }
    }
  } catch {
    // Ignore non-JSON error messages
  }

  const upper = `${nestedStatusStr} ${rawMessage}`.toUpperCase();

  if (nestedStatus === 429 || upper.includes("RESOURCE_EXHAUSTED") || upper.includes("QUOTA")) {
    return {
      httpStatus: 429,
      code: "QUOTA_EXHAUSTED",
      retryAfterSeconds: retryDelaySeconds > 0 ? retryDelaySeconds : 300,
      userMessageVi:
        "Hạn mức Gemini API (Free Tier) tạm thời đã hết. Bạn có thể nâng cấp hoặc chọn khóa API có thanh toán trong Settings > Secrets để tăng hạn mức.",
    };
  }

  if (
    nestedStatus === 403 ||
    upper.includes("PERMISSION_DENIED") ||
    upper.includes("API_KEY_INVALID") ||
    upper.includes("API KEY NOT VALID")
  ) {
    return {
      httpStatus: 403,
      code: "API_KEY_ERROR",
      retryAfterSeconds: 0,
      userMessageVi:
        "Khóa GEMINI_API_KEY không hợp lệ hoặc chưa có quyền truy cập. Vui lòng kiểm tra lại trong Settings > Secrets.",
    };
  }

  if (nestedStatus === 404 || upper.includes("NOT_FOUND")) {
    return {
      httpStatus: 404,
      code: "MODEL_NOT_FOUND",
      retryAfterSeconds: 0,
      userMessageVi: "Model Gemini được yêu cầu hiện không khả dụng.",
    };
  }

  if (nestedStatus === 400 || upper.includes("INVALID_ARGUMENT")) {
    return {
      httpStatus: 400,
      code: "INVALID_ARGUMENT",
      retryAfterSeconds: 0,
      userMessageVi: fallbackVi,
    };
  }

  if (
    nestedStatus === 504 ||
    upper.includes("TIMED OUT") ||
    upper.includes("DEADLINE_EXCEEDED") ||
    upper.includes("TIMEOUT")
  ) {
    return {
      httpStatus: 504,
      code: "INTERNAL_ERROR",
      retryAfterSeconds: 0,
      userMessageVi: "AI xử lý hơi lâu hơn dự kiến. Vui lòng thử bấm lại.",
    };
  }

  if (nestedStatus === 503 || upper.includes("UNAVAILABLE") || upper.includes("OVERLOADED")) {
    return {
      httpStatus: 503,
      code: "INTERNAL_ERROR",
      retryAfterSeconds: 0,
      userMessageVi: "Hệ thống AI đang bận tạm thời. Vui lòng thử lại sau vài giây.",
    };
  }

  return {
    httpStatus: 500,
    code: "INTERNAL_ERROR",
    retryAfterSeconds: 0,
    userMessageVi: fallbackVi,
  };
}

function safeParseGeminiJson<T = Record<string, unknown>>(
  rawText: string | undefined,
  expectedType: "object" | "array" = "object"
): T {
  let cleaned = String(rawText ?? "").trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  if (!cleaned) {
    throw new Error("Empty Gemini JSON response");
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const openChar = expectedType === "array" ? "[" : "{";
    const closeChar = expectedType === "array" ? "]" : "}";
    const startIdx = cleaned.indexOf(openChar);
    const endIdx = cleaned.lastIndexOf(closeChar);
    if (startIdx >= 0 && endIdx > startIdx) {
      return JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as T;
    }
    throw new Error("Invalid Gemini JSON response");
  }
}

const SERVER_TONE_VOWELS: Record<string, { base: string; tone: 1 | 2 | 3 | 4 }> = {
  ā: { base: "a", tone: 1 }, á: { base: "a", tone: 2 }, ǎ: { base: "a", tone: 3 }, à: { base: "a", tone: 4 },
  ē: { base: "e", tone: 1 }, é: { base: "e", tone: 2 }, ě: { base: "e", tone: 3 }, è: { base: "e", tone: 4 },
  ī: { base: "i", tone: 1 }, í: { base: "i", tone: 2 }, ǐ: { base: "i", tone: 3 }, ì: { base: "i", tone: 4 },
  ō: { base: "o", tone: 1 }, ó: { base: "o", tone: 2 }, ǒ: { base: "o", tone: 3 }, ò: { base: "o", tone: 4 },
  ū: { base: "u", tone: 1 }, ú: { base: "u", tone: 2 }, ǔ: { base: "u", tone: 3 }, ù: { base: "u", tone: 4 },
  ǖ: { base: "v", tone: 1 }, ǘ: { base: "v", tone: 2 }, ǚ: { base: "v", tone: 3 }, ǜ: { base: "v", tone: 4 },
};

interface ParsedServerPinyin {
  raw: string;
  base: string;
  tone: 0 | 1 | 2 | 3 | 4;
}

function parseServerPinyinSyllable(rawSyl: string): ParsedServerPinyin {
  const trimmed = String(rawSyl || "").trim();
  if (!trimmed) return { raw: "", base: "", tone: 0 };

  let tone: 0 | 1 | 2 | 3 | 4 = 0;
  let out = "";
  for (const ch of trimmed.toLowerCase()) {
    const mapped = SERVER_TONE_VOWELS[ch];
    if (mapped) {
      if (tone === 0) tone = mapped.tone;
      out += mapped.base;
    } else if (ch === "ü") {
      out += "v";
    } else if (ch >= "a" && ch <= "z") {
      out += ch;
    } else if (ch >= "1" && ch <= "4") {
      if (tone === 0) tone = Number(ch) as 1 | 2 | 3 | 4;
    }
  }
  out = out.replace(/u:/g, "v");
  return { raw: trimmed, base: out, tone };
}

function splitServerPinyinSyllables(pinyin: string, expectedCount?: number): ParsedServerPinyin[] {
  const cleaned = String(pinyin || "")
    .replace(/[，。！？、；：“”‘’（）().,!?;:'"…—]/g, " ")
    .trim();
  if (!cleaned) return [];
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  let tokens = rawTokens;
  if (expectedCount && rawTokens.length < expectedCount) {
    const expanded: string[] = [];
    for (const tok of rawTokens) {
      const sub = tok.match(
        /[^aeiouüvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]*(?:[aeiouüvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+[ngr]*)/gi
      );
      if (sub && sub.length > 1 && expanded.length + sub.length <= expectedCount + 3) {
        expanded.push(...sub);
      } else {
        expanded.push(tok);
      }
    }
    tokens = expanded;
  }
  return tokens.map(parseServerPinyinSyllable).filter((p) => p.base.length > 0);
}

function isAllowedMandarinSandhi(
  idx: number,
  targetChar: string,
  targetSyllables: ParsedServerPinyin[],
  exp: ParsedServerPinyin,
  heard: ParsedServerPinyin
): boolean {
  if (!exp.base || !heard.base || exp.base !== heard.base) return false;
  if (exp.tone === heard.tone) return true;

  // Neutral tone suffixes / grammatical particles
  if (
    /[吗呢吧啊呀嘛的得地了着过们子么]/.test(targetChar) &&
    (heard.tone === 0 || exp.tone === 0)
  ) {
    return true;
  }

  const nextSyl = targetSyllables[idx + 1];
  // 3rd tone + 3rd tone -> 2nd tone + 3rd tone
  if (exp.tone === 3 && nextSyl?.tone === 3 && heard.tone === 2) {
    return true;
  }
  // 不 (bu4) before 4th tone -> bu2
  if (targetChar === "不" && exp.base === "bu" && nextSyl?.tone === 4 && heard.tone === 2) {
    return true;
  }
  // 一 (yi1) before 4th tone -> yi2; before 1st/2nd/3rd -> yi4
  if (targetChar === "一" && exp.base === "yi" && nextSyl) {
    if (nextSyl.tone === 4 && heard.tone === 2) return true;
    if ((nextSyl.tone === 1 || nextSyl.tone === 2 || nextSyl.tone === 3) && heard.tone === 4) {
      return true;
    }
  }
  return false;
}

function extractServerHanziChars(text: string): string[] {
  return Array.from(String(text || "")).filter((ch) =>
    /[\u4e00-\u9fff\u3400-\u4dbf]/.test(ch)
  );
}

let cachedServerCharPinyinMap: Map<string, ParsedServerPinyin[]> | null = null;

function getServerCharPinyinMap(): Map<string, ParsedServerPinyin[]> {
  if (cachedServerCharPinyinMap) return cachedServerCharPinyinMap;
  const map = new Map<string, ParsedServerPinyin[]>();
  const seenKeyPerChar = new Map<string, Set<string>>();

  const addEntry = (hanziRaw: string, pinyinRaw: string) => {
    const chars = extractServerHanziChars(hanziRaw);
    if (chars.length === 0) return;
    const syls = splitServerPinyinSyllables(pinyinRaw, chars.length);
    if (syls.length !== chars.length) return;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const syl = syls[i];
      if (!syl || !syl.base) continue;
      let seen = seenKeyPerChar.get(ch);
      if (!seen) {
        seen = new Set<string>();
        seenKeyPerChar.set(ch, seen);
      }
      const key = `${syl.base}:${syl.tone}`;
      if (!seen.has(key)) {
        seen.add(key);
        const list = map.get(ch) || [];
        list.push(syl);
        map.set(ch, list);
      }
    }
  };

  for (const rawBlock of [
    RAW_HSK_1,
    RAW_HSK_2,
    RAW_HSK_3,
    RAW_HSK_4,
    RAW_HSK_5,
    RAW_HSK_6,
    RAW_HSK_7,
    RAW_HSK_8,
    RAW_HSK_9,
  ]) {
    const lines = rawBlock.split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const parts = trimmed.split("|");
      if (parts.length < 2) continue;
      addEntry(parts[0], parts[1]);
      if (parts.length >= 6) {
        addEntry(parts[4], parts[5]);
      }
    }
  }

  cachedServerCharPinyinMap = map;
  return map;
}

function lcsMatchHanziIndices(target: string[], spoken: string[]): Set<number> {
  const n = target.length;
  const m = spoken.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (target[i] === spoken[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }
  const matched = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (target[i] === spoken[j]) {
      matched.add(i);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return matched;
}

type BlindCharAlignKind = "exact" | "homophone_same_tone" | "homophone_diff_tone" | "different";

interface BlindCharAlignment {
  kind: BlindCharAlignKind;
  heardChar?: string;
  heardPinyin?: string;
}

function alignBlindCharsToTarget(
  targetChars: string[],
  targetSyllables: ParsedServerPinyin[],
  blindChars: string[]
): BlindCharAlignment[] {
  const charMap = getServerCharPinyinMap();
  const exactLcs = lcsMatchHanziIndices(targetChars, blindChars);
  const usedBlindIdx = new Set<number>();

  // First reserve exact LCS positions greedily in order
  let bCursor = 0;
  for (let i = 0; i < targetChars.length; i++) {
    if (exactLcs.has(i)) {
      while (bCursor < blindChars.length && blindChars[bCursor] !== targetChars[i]) {
        bCursor++;
      }
      if (bCursor < blindChars.length) {
        usedBlindIdx.add(bCursor);
        bCursor++;
      }
    }
  }

  return targetChars.map((tChar, idx) => {
    if (exactLcs.has(idx)) {
      return { kind: "exact" };
    }

    const expSyl = targetSyllables[idx];
    if (!expSyl || !expSyl.base) {
      const candidateIdx = idx < blindChars.length && !usedBlindIdx.has(idx) ? idx : -1;
      const bChar = candidateIdx >= 0 ? blindChars[candidateIdx] : undefined;
      return {
        kind: "different",
        heardChar: bChar,
        heardPinyin: bChar ? charMap.get(bChar)?.[0]?.raw || "" : "",
      };
    }

    // Look for homophones among unused blind characters near idx (or anywhere if short phrase)
    const searchOrder: number[] = [];
    for (let offset = 0; offset <= Math.max(2, blindChars.length); offset++) {
      if (idx + offset < blindChars.length) searchOrder.push(idx + offset);
      if (offset > 0 && idx - offset >= 0) searchOrder.push(idx - offset);
    }

    let bestDiffTone: { bIdx: number; bChar: string; heardRaw: string } | null = null;
    for (const bIdx of searchOrder) {
      if (usedBlindIdx.has(bIdx)) continue;
      const bChar = blindChars[bIdx];
      const readings = charMap.get(bChar) || [];
      for (const r of readings) {
        if (r.base !== expSyl.base) continue;
        const toneOk =
          r.tone === 0 ||
          expSyl.tone === 0 ||
          r.tone === expSyl.tone ||
          isAllowedMandarinSandhi(idx, tChar, targetSyllables, expSyl, r);
        if (toneOk) {
          usedBlindIdx.add(bIdx);
          return { kind: "homophone_same_tone", heardChar: bChar, heardPinyin: r.raw };
        }
        if (!bestDiffTone) {
          bestDiffTone = { bIdx, bChar, heardRaw: r.raw };
        }
      }
    }

    if (bestDiffTone) {
      usedBlindIdx.add(bestDiffTone.bIdx);
      return {
        kind: "homophone_diff_tone",
        heardChar: bestDiffTone.bChar,
        heardPinyin: bestDiffTone.heardRaw,
      };
    }

    const fallbackIdx =
      idx < blindChars.length && !usedBlindIdx.has(idx)
        ? idx
        : blindChars.findIndex((_, bi) => !usedBlindIdx.has(bi));
    const fbChar = fallbackIdx >= 0 ? blindChars[fallbackIdx] : undefined;
    if (fallbackIdx >= 0) usedBlindIdx.add(fallbackIdx);
    return {
      kind: "different",
      heardChar: fbChar,
      heardPinyin: fbChar ? charMap.get(fbChar)?.[0]?.raw || "" : "",
    };
  });
}

function checkWavAudioEnergy(wavBuf: Buffer): { valid: boolean; reasonVi?: string } {
  if (wavBuf.length < 44) {
    return { valid: false, reasonVi: "Đoạn ghi âm quá ngắn hoặc không có dữ liệu âm thanh." };
  }
  const riff = wavBuf.toString("ascii", 0, 4);
  const wave = wavBuf.toString("ascii", 8, 12);
  if (riff !== "RIFF" || wave !== "WAVE") {
    return { valid: true };
  }
  const sampleRate = wavBuf.readUInt32LE(24) || 16000;
  const bitsPerSample = wavBuf.readUInt16LE(34) || 16;
  const pcmStart = 44;
  if (bitsPerSample !== 16 || wavBuf.length <= pcmStart + 400) {
    return { valid: false, reasonVi: "Đoạn ghi âm quá ngắn. Hãy nói rõ ít nhất 0.5–1 giây." };
  }
  const totalSamples = Math.floor((wavBuf.length - pcmStart) / 2);
  const durationSec = totalSamples / sampleRate;
  if (durationSec < 0.12) {
    return { valid: false, reasonVi: "Đoạn ghi âm quá ngắn. Hãy nói rõ 1–2 giây rồi bấm Dừng." };
  }
  let peak = 0;
  let sumSq = 0;
  for (let off = pcmStart; off + 1 < wavBuf.length; off += 2) {
    const sample = wavBuf.readInt16LE(off) / 32768;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
    sumSq += sample * sample;
  }
  const rms = Math.sqrt(sumSq / totalSamples);
  if (peak < 0.003 || rms < 0.0005) {
    return {
      valid: false,
      reasonVi: "Chưa nghe thấy giọng nói rõ ràng từ micro (chỉ thu được im lặng). Hãy nói to rõ hơn rồi thử lại.",
    };
  }
  return { valid: true };
}

interface BlindAuditInfo {
  ran: boolean;
  transcript: string;
}

function normalizeSpeakingEvalResult(
  raw: Record<string, unknown>,
  targetHanzi: string,
  targetPinyin: string,
  blindAudit?: BlindAuditInfo
) {
  const rawScore = Number(raw?.accuracyScore);
  let accuracyScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 0;

  const hanziChars = extractServerHanziChars(targetHanzi);
  const targetSyllables = splitServerPinyinSyllables(targetPinyin, hanziChars.length);
  const charMap = getServerCharPinyinMap();

  const detectedLang = String(raw?.detectedLanguage || "").trim().toLowerCase();
  const nonMandarinDetectedByModel =
    detectedLang === "vietnamese" ||
    detectedLang === "english" ||
    detectedLang === "other" ||
    detectedLang === "silence_or_noise" ||
    detectedLang === "silence";

  const blindTranscript = blindAudit ? blindAudit.transcript.trim() : "";
  const blindChars = extractServerHanziChars(blindTranscript);
  const blindNonHanziLetters = blindTranscript.replace(
    /[\u4e00-\u9fff\u3400-\u4dbf0-9\s.,!?;:'"()（）【】，。！？、；：“”‘’…—-]/g,
    ""
  );
  const blindHasVietnameseDiacritics =
    /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(
      blindTranscript
    );
  const blindIsNonMandarinText =
    Boolean(blindAudit?.ran && blindTranscript) &&
    (blindHasVietnameseDiacritics || (blindChars.length === 0 && blindNonHanziLetters.length >= 2));

  let rawSpokenHanzi = String(raw?.spokenHanzi || "").trim();
  let rawSpokenPinyin = String(raw?.spokenPinyin || "").trim();
  if (blindIsNonMandarinText && !rawSpokenHanzi) {
    rawSpokenHanzi = blindTranscript;
  }

  let spokenHanziChars = extractServerHanziChars(rawSpokenHanzi);
  let spokenSyllables = splitServerPinyinSyllables(
    rawSpokenPinyin,
    spokenHanziChars.length || undefined
  );

  // Detect Vietnamese/English/non-Mandarin text falsely returned as spokenHanzi
  const hasVietnameseDiacritics =
    /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(
      rawSpokenHanzi
    ) || blindHasVietnameseDiacritics;
  const hasNonMandarinMessage =
    /chưa nghe|không nghe|im lặng|tiếng ồn|nhiễu|tạp âm|không phải tiếng trung|tiếng việt|tiếng anh|silence|no speech|inaudible|gibberish|unintelligible/i.test(
      rawSpokenHanzi
    );

  // Anti-hallucination override: if blind ASR heard concrete Mandarin words that mismatch the target,
  // prevent the judge LLM from silently rewriting spokenHanzi to match targetHanzi.
  const blindAlignments =
    blindAudit?.ran && blindChars.length > 0 && hanziChars.length > 0
      ? alignBlindCharsToTarget(hanziChars, targetSyllables, blindChars)
      : null;

  if (blindAlignments && blindChars.length > 0) {
    const blindGoodMatches = blindAlignments.filter(
      (a) => a.kind === "exact" || a.kind === "homophone_same_tone"
    ).length;
    const llmCopiedTarget =
      extractServerHanziChars(rawSpokenHanzi).join("") === hanziChars.join("");
    if (llmCopiedTarget && blindGoodMatches < hanziChars.length) {
      rawSpokenHanzi = blindTranscript;
      rawSpokenPinyin = blindChars
        .map((bc) => charMap.get(bc)?.[0]?.raw || "")
        .filter(Boolean)
        .join(" ");
      spokenHanziChars = blindChars;
      spokenSyllables = splitServerPinyinSyllables(rawSpokenPinyin, blindChars.length);
    }
  }

  const blindSilent = Boolean(blindAudit?.ran && !blindTranscript);

  const isAudible =
    raw?.isAudibleMandarinSpeech !== false &&
    !nonMandarinDetectedByModel &&
    !blindIsNonMandarinText &&
    !hasNonMandarinMessage &&
    !hasVietnameseDiacritics &&
    (hanziChars.length === 0 ||
      spokenHanziChars.length > 0 ||
      blindChars.length > 0 ||
      (!rawSpokenHanzi && spokenSyllables.length > 0));

  const rawComparisons = Array.isArray(raw?.charComparisons) ? raw.charComparisons : [];
  const lcsMatchedHanzi = lcsMatchHanziIndices(hanziChars, spokenHanziChars);

  const charComparisons =
    rawComparisons.length > 0
      ? rawComparisons.map((c: Record<string, unknown>, idx: number) => {
          const ch = String(c?.char || hanziChars[idx] || "");
          const fallbackExp = targetSyllables[idx]?.raw || "";
          const expectedPinyin = String(c?.expectedPinyin || fallbackExp);
          let heardPinyin = String(c?.heardPinyin || "");
          let itemStatus: "match" | "mismatch" | "missing" =
            c?.status === "match" || c?.status === "mismatch" || c?.status === "missing"
              ? c.status
              : "mismatch";

          // Cross-check heardPinyin vs expectedPinyin if marked "match"
          if (itemStatus === "match") {
            const expCanon = parseServerPinyinSyllable(expectedPinyin);
            const heardCanon = parseServerPinyinSyllable(
              heardPinyin || spokenSyllables[idx]?.raw || ""
            );
            if (expCanon.base && heardCanon.base) {
              if (expCanon.base !== heardCanon.base) {
                itemStatus = "mismatch";
              } else if (
                expCanon.tone !== 0 &&
                heardCanon.tone !== 0 &&
                expCanon.tone !== heardCanon.tone &&
                !isAllowedMandarinSandhi(idx, ch, targetSyllables, expCanon, heardCanon)
              ) {
                itemStatus = "mismatch";
              }
            }
          }

          return {
            char: ch,
            status: itemStatus,
            expectedPinyin,
            heardPinyin,
          };
        })
      : hanziChars.map((ch, idx) => {
          const expSyl = targetSyllables[idx];
          const heardSyl = spokenSyllables[idx];
          const expRaw = expSyl?.raw || "";
          const heardRaw = heardSyl?.raw || "";
          let itemStatus: "match" | "mismatch" | "missing" = "missing";
          if (!isAudible) {
            itemStatus = "missing";
          } else if (lcsMatchedHanzi.has(idx)) {
            if (
              expSyl &&
              heardSyl &&
              (expSyl.base !== heardSyl.base ||
                (expSyl.tone !== 0 &&
                  heardSyl.tone !== 0 &&
                  expSyl.tone !== heardSyl.tone &&
                  !isAllowedMandarinSandhi(idx, ch, targetSyllables, expSyl, heardSyl)))
            ) {
              itemStatus = "mismatch";
            } else {
              itemStatus = "match";
            }
          } else if (spokenHanziChars.length > idx || spokenSyllables.length > idx) {
            itemStatus = "mismatch";
          }
          return {
            char: ch,
            status: itemStatus,
            expectedPinyin: expRaw,
            heardPinyin: heardRaw,
          };
        });

  // Cross-check against blind ASR alignment AND spokenHanziChars so lazy "match" marks are overridden
  if (isAudible && hanziChars.length > 0) {
    for (let idx = 0; idx < charComparisons.length && idx < hanziChars.length; idx++) {
      const comp = charComparisons[idx];

      // Enforce blind ASR alignment first if blind ASR produced Chinese characters
      if (blindAlignments && blindAlignments[idx]) {
        const align = blindAlignments[idx];
        if (align.kind === "homophone_diff_tone") {
          comp.status = "mismatch";
          if (align.heardPinyin && (!comp.heardPinyin || comp.heardPinyin === comp.expectedPinyin)) {
            comp.heardPinyin = align.heardPinyin;
          }
          continue;
        } else if (align.kind === "different") {
          comp.status = blindChars.length > idx ? "mismatch" : "missing";
          if (align.heardPinyin && (!comp.heardPinyin || comp.heardPinyin === comp.expectedPinyin)) {
            comp.heardPinyin = align.heardPinyin;
          } else if (comp.status === "missing") {
            comp.heardPinyin = "";
          }
          continue;
        }
      }

      if (comp.status !== "match") continue;
      if (spokenHanziChars.length > 0 && !lcsMatchedHanzi.has(idx)) {
        const expCanon = parseServerPinyinSyllable(
          comp.expectedPinyin || targetSyllables[idx]?.raw || ""
        );
        const hasMatchingSpokenSyl =
          expCanon.base.length > 0 &&
          spokenSyllables.some(
            (s) =>
              s.base === expCanon.base &&
              (s.tone === 0 ||
                expCanon.tone === 0 ||
                s.tone === expCanon.tone ||
                isAllowedMandarinSandhi(idx, hanziChars[idx], targetSyllables, expCanon, s))
          );
        if (!hasMatchingSpokenSyl) {
          comp.status = idx < spokenHanziChars.length ? "mismatch" : "missing";
          if (!comp.heardPinyin && spokenSyllables[idx]?.raw) {
            comp.heardPinyin = spokenSyllables[idx].raw;
          }
        }
      }
    }
  }

  const rawCorrections = Array.isArray(raw?.charCorrections) ? raw.charCorrections : [];
  const charCorrections = rawCorrections
    .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
    .map((c) => ({
      char: String(c.char || ""),
      expectedPinyin: String(c.expectedPinyin || ""),
      issueVi: String(c.issueVi || ""),
      fixTipVi: String(c.fixTipVi || ""),
    }));

  // Strict proportional consistency caps
  const totalChars = Math.max(1, charComparisons.length);
  let matchCount = 0;
  let missingCount = 0;
  let toneOnlyMismatchCount = 0;
  let phonemeMismatchCount = 0;

  charComparisons.forEach((c, idx) => {
    if (c.status === "match") {
      matchCount += 1;
    } else if (c.status === "missing") {
      missingCount += 1;
    } else {
      const expCanon = parseServerPinyinSyllable(c.expectedPinyin || targetSyllables[idx]?.raw || "");
      const heardCanon = parseServerPinyinSyllable(c.heardPinyin);
      if (expCanon.base && heardCanon.base && expCanon.base === heardCanon.base) {
        toneOnlyMismatchCount += 1;
      } else {
        phonemeMismatchCount += 1;
      }
    }
  });
  const mismatchCount = toneOnlyMismatchCount + phonemeMismatchCount;

  // Penalize extra unrelated spoken syllables (e.g., user spoke a whole wrong sentence)
  const spokenCount = Math.max(spokenHanziChars.length, spokenSyllables.length, blindChars.length);
  const extraAllowance = Math.max(1, Math.floor(hanziChars.length * 0.25));
  const hasExtraWords = hanziChars.length > 0 && spokenCount > hanziChars.length + extraAllowance;
  const precisionFactor = hasExtraWords
    ? Math.min(1, 0.3 + 0.7 * (hanziChars.length / spokenCount))
    : 1;

  if (!isAudible) {
    accuracyScore = 0;
    for (const c of charComparisons) {
      c.status = "missing";
      c.heardPinyin = "";
    }
  } else if (charComparisons.length > 0 && missingCount === charComparisons.length) {
    accuracyScore = 0;
  } else if (blindSilent) {
    // Independent ASR failed to decode any clear Chinese speech: strictly cap below passing
    const silentCap = hanziChars.length <= 1 ? 52 : 30;
    accuracyScore = Math.min(accuracyScore, silentCap);
  } else if (missingCount > 0 || mismatchCount > 0) {
    const weightedCredit =
      matchCount * 1.0 + toneOnlyMismatchCount * 0.48 + phonemeMismatchCount * 0.1;
    let maxAllowed = 84;
    if (totalChars === 1) {
      maxAllowed = toneOnlyMismatchCount > 0 ? 58 : 25;
    } else if (matchCount === 0 && phonemeMismatchCount > 0) {
      maxAllowed = 28;
    }
    const cap = Math.min(
      maxAllowed,
      Math.max(5, Math.round((weightedCredit / totalChars) * 100 * precisionFactor))
    );
    accuracyScore = Math.min(accuracyScore, cap);
  } else if (hasExtraWords) {
    const cap = Math.min(78, Math.max(15, Math.round(100 * precisionFactor)));
    accuracyScore = Math.min(accuracyScore, cap);
  }

  // Acoustic summary / charCorrections consistency guard against score inflation
  const acousticSummary = String(raw?.acousticIssuesSummary || "").trim();
  const summaryMentionsFlaws =
    acousticSummary.length > 0 &&
    /(sai|lệch|thiếu|nhầm|ngang|không rõ|mất|yếu|ngập ngừng|lơ lớ|khó nghe|chưa chuẩn|nhiễu|cụt)/i.test(
      acousticSummary
    ) &&
    !/^(không có lỗi|hoàn toàn chuẩn|rõ ràng|chuẩn xác|tốt)$/i.test(acousticSummary);

  if (isAudible && charCorrections.length > 0 && accuracyScore >= 85) {
    accuracyScore = 84;
  } else if (isAudible && summaryMentionsFlaws && accuracyScore >= 92) {
    accuracyScore = 88;
  }

  const toneTips = Array.isArray(raw?.toneTips)
    ? raw.toneTips.map((t) => String(t || "").trim()).filter(Boolean)
    : [];

  if (isAudible && toneTips.length > 0 && accuracyScore > 95) {
    accuracyScore = 94;
  }

  const status: "excellent" | "good" | "needs_practice" =
    isAudible &&
    !blindSilent &&
    accuracyScore >= 85 &&
    missingCount === 0 &&
    mismatchCount === 0 &&
    charCorrections.length === 0 &&
    !hasExtraWords
      ? "excellent"
      : isAudible && !blindSilent && accuracyScore >= 68
        ? "good"
        : "needs_practice";

  let feedbackVi = String(raw?.feedbackVi || "").trim();
  const hasOverlyPositiveFeedback =
    status === "needs_practice" &&
    /(xuất sắc|hoàn hảo|rất chuẩn|chuẩn xác|tuyệt vời)/i.test(feedbackVi);

  if (!isAudible) {
    feedbackVi = blindIsNonMandarinText
      ? `Hệ thống nghe được "${blindTranscript}" (không phải tiếng Trung Phổ Thông). Vui lòng đọc đúng chữ Hán theo mẫu.`
      : "Chưa nghe thấy giọng nói tiếng Trung Phổ Thông rõ ràng (có thể bị im lặng, nhiễu hoặc không phải tiếng Trung). Vui lòng đọc to rõ từng chữ vào micro rồi thử lại.";
  } else if (blindSilent && accuracyScore > 0) {
    feedbackVi =
      "Âm thanh ghi nhận quá nhỏ, lướt hoặc chưa rõ chữ nên bộ nhận diện độc lập chưa nghe ra câu tiếng Trung. Hãy giữ micro gần hơn và phát âm rõ từng âm tiết.";
  } else if (!feedbackVi || hasOverlyPositiveFeedback) {
    feedbackVi =
      status === "excellent"
        ? "Phát âm rõ ràng, đúng âm vị và chuẩn thanh điệu!"
        : status === "good"
          ? "Phát âm tương đối dễ hiểu, tuy nhiên vẫn còn một vài âm hoặc thanh điệu chưa chuẩn. Hãy xem mục sửa bên dưới."
          : "Phát âm còn lệch nhiều về âm vị, thanh điệu hoặc chưa khớp từ mẫu. Hãy nghe lại mẫu chuẩn (0.6x) và đọc chậm từng âm tiết.";
  }

  return {
    accuracyScore,
    status,
    spokenHanzi: !isAudible
      ? blindIsNonMandarinText
        ? blindTranscript
        : "(Chưa nghe rõ tiếng Trung)"
      : rawSpokenHanzi || blindTranscript || "(Chưa nghe rõ tiếng Trung)",
    spokenPinyin: !isAudible
      ? ""
      : rawSpokenPinyin || (status === "excellent" ? targetPinyin : ""),
    feedbackVi,
    toneTips,
    charComparisons,
    charCorrections,
  };
}

function sendGeminiError(
  res: express.Response,
  err: unknown,
  contextLabel: string,
  fallbackVi: string
): void {
  const parsed = parseGeminiApiError(err, fallbackVi);
  if (parsed.httpStatus === 429) {
    console.warn(`[${contextLabel}] Gemini API quota exhausted (429). Retry after ~${parsed.retryAfterSeconds}s.`);
    res.setHeader("Retry-After", String(parsed.retryAfterSeconds));
  } else if (parsed.httpStatus === 503 || parsed.httpStatus === 504) {
    console.warn(`[${contextLabel}] Transient upstream (${parsed.httpStatus}):`, parsed.userMessageVi);
  } else {
    console.error(`[${contextLabel}] Error:`, err);
  }
  res.status(parsed.httpStatus).json({
    error: parsed.userMessageVi,
    code: parsed.code,
    ...(parsed.retryAfterSeconds > 0 ? { retryAfterSeconds: parsed.retryAfterSeconds } : {}),
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const aiClientCache = new Map<string, GoogleGenAI>();

function getAiClient(apiVersion?: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  const cacheKey = `${apiKey}:${apiVersion || "default"}`;
  const existing = aiClientCache.get(cacheKey);
  if (existing) return existing;

  const client = new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  if (aiClientCache.size > 10) {
    aiClientCache.clear();
  }
  aiClientCache.set(cacheKey, client);
  return client;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "20mb" }));

  // Middleware for custom Email/Password Bearer session tokens
  const requireAccountAuth = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const uid = token ? verifySessionToken(token) : null;
    if (!uid) {
      res.status(401).json({ error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
      return;
    }
    const account = getAccountData(uid);
    if (!account) {
      res.status(401).json({ error: "Tài khoản không tồn tại." });
      return;
    }
    (req as express.Request & { authUid: string }).authUid = uid;
    next();
  };

  const parseChannel = (raw: unknown, fallbackContact?: string): ContactChannel => {
    if (raw === "phone") return "phone";
    if (raw === "email") return "email";
    return String(fallbackContact || "").includes("@") ? "email" : "phone";
  };

  const parseOriginClean = (rawOrigin: string): string => {
    const trimmed = String(rawOrigin || "").trim();
    if (!trimmed) return "";
    try {
      return new URL(trimmed).origin;
    } catch {
      return "";
    }
  };

  const toPreviewPublicCandidate = (rawOrigin: string): string => {
    const trimmed = String(rawOrigin || "").trim();
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.startsWith("ais-dev-")) {
        parsed.hostname = `ais-pre-${parsed.hostname.slice("ais-dev-".length)}`;
      }
      return parsed.origin;
    } catch {
      return "";
    }
  };

  const isDevOrLocalHost = (host: string): boolean => {
    const lower = host.toLowerCase();
    return (
      lower.startsWith("ais-dev-") ||
      lower.startsWith("localhost") ||
      lower.startsWith("127.0.0.1") ||
      lower.startsWith("0.0.0.0")
    );
  };

  const isPrivateOrReservedHostname = (hostname: string): boolean => {
    const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
    if (!h) return true;
    if (
      h === "localhost" ||
      h.endsWith(".localhost") ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h === "::1" ||
      h === "::" ||
      h.startsWith("fe80:") ||
      h.startsWith("fc") ||
      h.startsWith("fd")
    ) {
      return true;
    }
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return true;
      }
    }
    return false;
  };

  let publicShareProbeCache: {
    targetUrl: string;
    reachable: boolean;
    statusCode: number;
    checkedAt: number;
  } | null = null;

  const probeEnvShareUrl = async (
    targetUrl: string,
    forceFresh: boolean
  ): Promise<{ reachable: boolean; statusCode: number }> => {
    try {
      const parsedTarget = new URL(targetUrl);
      if (isPrivateOrReservedHostname(parsedTarget.hostname)) {
        return { reachable: false, statusCode: 0 };
      }
    } catch {
      return { reachable: false, statusCode: 0 };
    }

    const now = Date.now();
    if (
      publicShareProbeCache &&
      publicShareProbeCache.targetUrl === targetUrl &&
      !forceFresh &&
      ((publicShareProbeCache.reachable && now - publicShareProbeCache.checkedAt < 15000) ||
        (!publicShareProbeCache.reachable && now - publicShareProbeCache.checkedAt < 3000))
    ) {
      return {
        reachable: publicShareProbeCache.reachable,
        statusCode: publicShareProbeCache.statusCode,
      };
    }
    try {
      const resp = await fetch(targetUrl, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(4500),
      });
      const location = String(resp.headers.get("location") || "");
      const blockedByAuthWall =
        resp.status >= 300 &&
        resp.status < 400 &&
        (location.includes("__cookie_check") ||
          location.includes("accounts.google.com"));
      const reachable =
        resp.status >= 200 && resp.status < 300 && !blockedByAuthWall;
      publicShareProbeCache = {
        targetUrl,
        reachable,
        statusCode: resp.status,
        checkedAt: now,
      };
      return { reachable, statusCode: resp.status };
    } catch {
      publicShareProbeCache = {
        targetUrl,
        reachable: false,
        statusCode: 0,
        checkedAt: now,
      };
      return { reachable: false, statusCode: 0 };
    }
  };

  const normalizeShareBaseUrl = (rawUrl: string): string => {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return "";
      }
      const cleanPath =
        parsed.pathname && parsed.pathname !== "/"
          ? parsed.pathname.replace(/\/+$/, "")
          : "";
      return `${parsed.origin}${cleanPath}`;
    } catch {
      return "";
    }
  };

  const buildPublicShareConfig = async (
    req: express.Request,
    forceFresh: boolean
  ) => {
    const explicitShared = parseOriginClean(process.env.SHARED_APP_URL || "");
    const rawEnvAppUrl = parseOriginClean(process.env.APP_URL || "");
    const envPublicCandidate = toPreviewPublicCandidate(
      explicitShared || rawEnvAppUrl
    );

    const rawProto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const safeProto = rawProto === "http" ? "http" : "https";
    const rawHost = String(req.headers["x-forwarded-host"] || req.get("host") || "")
      .split(",")[0]
      .trim();
    const validHost = /^[a-zA-Z0-9.-]+(:\d+)?$/.test(rawHost) ? rawHost : "";
    const reqDirectOrigin = validHost ? `${safeProto}://${validHost}` : "";
    const reqPublicCandidate = validHost
      ? toPreviewPublicCandidate(reqDirectOrigin)
      : "";

    const viewingLivePublicOrigin = Boolean(
      validHost && !isDevOrLocalHost(validHost)
    );
    const isDevPreview = Boolean(
      !viewingLivePublicOrigin &&
        (validHost.toLowerCase().startsWith("ais-dev-") ||
          String(process.env.APP_URL || "").includes("ais-dev-"))
    );

    const publicCandidate = explicitShared || envPublicCandidate || reqPublicCandidate;
    const savedCustomShare = normalizeShareBaseUrl(getCustomShareBaseUrl());

    if (savedCustomShare) {
      let customHost = "";
      try {
        customHost = new URL(savedCustomShare).host;
      } catch {
        customHost = "";
      }
      const isSameAsCurrentHost = Boolean(validHost && customHost === validHost);
      const probe = isSameAsCurrentHost
        ? { reachable: true, statusCode: 200 }
        : await probeEnvShareUrl(savedCustomShare, forceFresh);
      return {
        shareBaseUrl: probe.reachable ? savedCustomShare : "",
        publicCandidateUrl: savedCustomShare || publicCandidate || "",
        shareUrlReachable: probe.reachable,
        shareStatusCode: probe.statusCode,
        isDevPreview,
        customShareConfigured: true,
        customShareUrl: savedCustomShare,
      };
    }

    // Auto-capture canonical Link tong when accessed on live public host, or hydrate from Firestore appConfig/publicShare
    let canonicalShare = normalizeShareBaseUrl(getCanonicalShareBaseUrl());
    if (!canonicalShare) {
      canonicalShare = normalizeShareBaseUrl(await fetchFirestorePublicShareUrl(forceFresh));
    }
    if (!canonicalShare && viewingLivePublicOrigin && reqDirectOrigin.startsWith("https://")) {
      canonicalShare = setCanonicalShareBaseUrl(reqDirectOrigin);
    }

    const masterTarget = explicitShared || canonicalShare || "";
    if (masterTarget) {
      let masterHost = "";
      try {
        masterHost = new URL(masterTarget).host;
      } catch {
        masterHost = "";
      }
      const isSameHost = Boolean(validHost && masterHost === validHost);
      if (isSameHost || viewingLivePublicOrigin) {
        return {
          shareBaseUrl: masterTarget,
          publicCandidateUrl: masterTarget,
          shareUrlReachable: true,
          shareStatusCode: 200,
          isDevPreview,
          customShareConfigured: false,
          customShareUrl: "",
        };
      }
      const probe = await probeEnvShareUrl(masterTarget, forceFresh);
      const reachable = probe.statusCode !== 404 && (probe.reachable || probe.statusCode === 302);
      return {
        shareBaseUrl: reachable ? masterTarget : "",
        publicCandidateUrl: masterTarget,
        shareUrlReachable: reachable,
        shareStatusCode: probe.statusCode || (reachable ? 200 : 0),
        isDevPreview,
        customShareConfigured: false,
        customShareUrl: "",
      };
    }

    let shareUrlReachable = viewingLivePublicOrigin;
    let shareStatusCode = viewingLivePublicOrigin ? 200 : 0;

    if (!viewingLivePublicOrigin && publicCandidate && publicCandidate !== reqDirectOrigin) {
      const probe = await probeEnvShareUrl(publicCandidate, forceFresh);
      shareUrlReachable = probe.reachable;
      shareStatusCode = probe.statusCode;
      if (shareUrlReachable && publicCandidate.startsWith("https://")) {
        setCanonicalShareBaseUrl(publicCandidate);
      }
    } else if (viewingLivePublicOrigin) {
      shareUrlReachable = true;
      shareStatusCode = 200;
    }

    // Never advertise an unpublished 404 ais-pre URL or private ais-dev URL as a live public link.
    const shareBaseUrl = viewingLivePublicOrigin
      ? explicitShared || reqDirectOrigin
      : shareUrlReachable
        ? publicCandidate
        : "";

    return {
      shareBaseUrl,
      publicCandidateUrl: publicCandidate || "",
      shareUrlReachable,
      shareStatusCode,
      isDevPreview,
      customShareConfigured: false,
      customShareUrl: "",
    };
  };

  app.get("/api/public-config", async (req, res) => {
    const forceFresh = req.query.fresh === "1";
    const payload = await buildPublicShareConfig(req, forceFresh);
    res.json(payload);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  let firebaseProviderCapCache: {
    enabled: boolean | null;
    projectId: string;
    checkedAt: number;
  } = { enabled: null, projectId: "", checkedAt: 0 };

  const getFirebaseEmailPasswordCapability = async (
    forceFresh = false
  ): Promise<{ firebaseEmailPasswordEnabled: boolean | null; projectId: string }> => {
    const now = Date.now();
    if (
      !forceFresh &&
      firebaseProviderCapCache.checkedAt > 0 &&
      now - firebaseProviderCapCache.checkedAt < 20_000
    ) {
      return {
        firebaseEmailPasswordEnabled: firebaseProviderCapCache.enabled,
        projectId: firebaseProviderCapCache.projectId,
      };
    }

    try {
      const __fn = fileURLToPath(import.meta.url);
      const cfgPath = path.resolve(path.dirname(__fn), "firebase-applet-config.json");
      if (!fs.existsSync(cfgPath)) {
        return { firebaseEmailPasswordEnabled: null, projectId: "" };
      }
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8")) as {
        apiKey?: string;
        projectId?: string;
      };
      const projectId = String(cfg.projectId || "");
      const apiKey = String(cfg.apiKey || "");
      if (!apiKey) {
        return { firebaseEmailPasswordEnabled: null, projectId };
      }

      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "provider_capability_check@invalid.local",
            password: "CapabilityCheck1!",
            returnSecureToken: false,
          }),
          signal: AbortSignal.timeout(4500),
        }
      );
      const data = (await resp.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      const errMsg = String(data?.error?.message || "").toUpperCase();
      let enabled: boolean | null = null;
      if (
        errMsg.includes("PASSWORD_LOGIN_DISABLED") ||
        errMsg.includes("OPERATION_NOT_ALLOWED")
      ) {
        enabled = false;
      } else if (
        resp.ok ||
        errMsg.includes("INVALID_LOGIN_CREDENTIALS") ||
        errMsg.includes("EMAIL_NOT_FOUND") ||
        errMsg.includes("INVALID_PASSWORD")
      ) {
        enabled = true;
      }

      firebaseProviderCapCache = { enabled, projectId, checkedAt: now };
      return { firebaseEmailPasswordEnabled: enabled, projectId };
    } catch {
      return {
        firebaseEmailPasswordEnabled: firebaseProviderCapCache.enabled,
        projectId: firebaseProviderCapCache.projectId,
      };
    }
  };

  app.get("/api/auth/provider-capabilities", async (req, res) => {
    const forceFresh = req.query.fresh === "1";
    const cap = await getFirebaseEmailPasswordCapability(forceFresh);
    res.json(cap);
  });

  const formatPublicUserPayload = (u: PublicUserRecord) => ({
    uid: u.uid,
    displayName: u.displayName,
    email: u.email,
    phone: u.phone || "",
    birthDate: u.birthDate || "",
    address: u.address || "",
    photoURL: u.photoURL || "",
    isQuickGuest: Boolean(u.isQuickGuest),
    isGoogleLinked: Boolean(u.isGoogleLinked),
    hasLinkedPassword: Boolean(u.hasLinkedPassword),
    hasRecoveryCode: u.hasRecoveryCode,
    recoveryUpdatedAt: u.recoveryUpdatedAt || null,
    createdAt: u.createdAt,
    preferredLevel: u.preferredLevel,
    progress: u.progress,
    customWords: u.customWords,
    ...(Array.isArray(u.writingBoards) ? { writingBoards: u.writingBoards } : {}),
  });

  app.post("/api/auth/quick-join", (req, res) => {
    const displayName = String(req.body?.displayName || "");
    const deviceSecret =
      typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined;
    const fallbackSig = `${req.ip || ""}|${req.headers["user-agent"] || ""}`;
    const deviceKey = computeDeviceQuotaKey(deviceSecret, fallbackSig);
    const quota = checkDeviceRegistrationQuota(deviceKey);
    if (!quota.allowed) {
      res.status(429).json({
        error: DEVICE_LIMIT_ERROR_VI,
        code: "DEVICE_ACCOUNT_LIMIT",
        retryAfterDays: quota.retryAfterDays,
      });
      return;
    }
    const created = createQuickGuestAccount(displayName, deviceSecret);
    recordDeviceRegistration(deviceKey);
    res.status(201).json({
      token: created.token,
      user: formatPublicUserPayload(created.user),
      vault: created.vault,
    });
  });

  app.get("/api/auth/session", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const account = getAccountData(uid);
    if (!account) {
      res.status(404).json({ error: "Không tìm thấy phiên tài khoản." });
      return;
    }
    res.json({
      token: issueSessionToken(uid),
      user: formatPublicUserPayload(account),
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.post("/api/auth/check-email", async (req, res) => {
    const rawEmail = String(req.body?.email || "").trim();
    const excludeUid =
      typeof req.body?.excludeUid === "string" ? req.body.excludeUid.trim() : undefined;
    const norm = normalizeContact("email", rawEmail);
    if (!norm.valid) {
      res.status(400).json({ available: false, error: norm.error });
      return;
    }

    const serverCheck = checkServerEmailAvailability(norm.normalized, excludeUid);
    if (!serverCheck.available) {
      res.json({
        available: false,
        authProvider: serverCheck.authProvider,
        error:
          "Email / Gmail này đã được đăng ký tài khoản. Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
      });
      return;
    }

    const emailHash = computeServerEmailHashHex(norm.normalized);
    const fsCheck = await lookupFirestoreEmailRegistry(emailHash);
    if (fsCheck.exists && (!excludeUid || fsCheck.ownerUid !== excludeUid)) {
      res.json({
        available: false,
        authProvider: fsCheck.authProvider,
        error:
          "Email / Gmail này đã được đăng ký tài khoản (hoặc đăng nhập bằng Google). Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
      });
      return;
    }

    res.json({ available: true });
  });

  app.post("/api/auth/check-phone", async (req, res) => {
    const rawPhone = String(req.body?.phone || req.body?.contact || "").trim();
    const excludeUid =
      typeof req.body?.excludeUid === "string" ? req.body.excludeUid.trim() : undefined;
    const norm = normalizeContact("phone", rawPhone);
    if (!norm.valid) {
      res.status(400).json({ available: false, error: norm.error });
      return;
    }

    const serverCheck = checkServerPhoneAvailability(norm.normalized, excludeUid);
    if (!serverCheck.available) {
      res.json({
        available: false,
        error:
          "Số điện thoại này đã được đăng ký tài khoản. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
      });
      return;
    }

    const phoneHash = computeServerPhoneHashHex(norm.normalized);
    const fsCheck = await lookupFirestorePhoneRegistry(phoneHash);
    if (fsCheck.exists && (!excludeUid || fsCheck.ownerUid !== excludeUid)) {
      res.json({
        available: false,
        error:
          "Số điện thoại này đã được đăng ký tài khoản. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
      });
      return;
    }

    res.json({ available: true });
  });

  app.post("/api/auth/register", async (req, res) => {
    const displayName = String(req.body?.displayName || "");
    const contact = String(req.body?.contact || req.body?.email || "");
    const channel = parseChannel(req.body?.channel, contact);
    const password = String(req.body?.password || "");
    const recoveryCode = String(req.body?.recoveryCode || "");
    const deviceSecret =
      typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined;
    const firebaseIdToken = String(req.body?.firebaseIdToken || "").trim();

    let preferredUid: string | undefined;
    if (firebaseIdToken) {
      const verified = await verifyFirebaseIdToken(firebaseIdToken).catch(() => null);
      if (verified?.uid) {
        preferredUid = verified.uid;
      }
    }

    if (channel === "email") {
      const normEmail = normalizeContact("email", contact);
      if (!normEmail.valid) {
        res.status(400).json({ error: normEmail.error });
        return;
      }
      const fsCheck = await lookupFirestoreEmailRegistry(
        computeServerEmailHashHex(normEmail.normalized)
      );
      if (fsCheck.exists && (!preferredUid || fsCheck.ownerUid !== preferredUid)) {
        res.status(409).json({
          error:
            "Email / Gmail này đã được đăng ký tài khoản. Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
        });
        return;
      }
    } else {
      const normPhone = normalizeContact("phone", contact);
      if (!normPhone.valid) {
        res.status(400).json({ error: normPhone.error });
        return;
      }
      const fsCheck = await lookupFirestorePhoneRegistry(
        computeServerPhoneHashHex(normPhone.normalized)
      );
      if (fsCheck.exists && (!preferredUid || fsCheck.ownerUid !== preferredUid)) {
        res.status(409).json({
          error:
            "Số điện thoại này đã được đăng ký tài khoản. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.",
        });
        return;
      }
    }

    const fallbackSig = `${req.ip || ""}|${req.headers["user-agent"] || ""}`;
    const deviceKey = computeDeviceQuotaKey(deviceSecret, fallbackSig);
    const quota = checkDeviceRegistrationQuota(deviceKey);
    if (!quota.allowed) {
      res.status(429).json({
        error: DEVICE_LIMIT_ERROR_VI,
        code: "DEVICE_ACCOUNT_LIMIT",
        retryAfterDays: quota.retryAfterDays,
      });
      return;
    }

    const created = registerAccount({
      displayName,
      channel,
      contact,
      password,
      recoveryCode,
      preferredUid,
      deviceSecret,
    });
    if ("error" in created) {
      res.status(created.status).json({ error: created.error });
      return;
    }

    recordDeviceRegistration(deviceKey);
    res.status(201).json({
      token: created.token,
      user: formatPublicUserPayload(created.user),
      vault: created.vault,
    });
  });

  app.post("/api/auth/forgot-password/reset", (req, res) => {
    const contact = String(req.body?.contact || req.body?.identifier || "");
    const channel = parseChannel(req.body?.channel, contact);
    const recoveryCode = String(req.body?.recoveryCode || "");
    const newPassword = String(req.body?.newPassword || "");
    const deviceSecret =
      typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined;

    const resetRes = resetAccountPassword({
      channel,
      contact,
      recoveryCode,
      newPassword,
      deviceSecret,
    });
    if ("error" in resetRes) {
      res.status(resetRes.status).json({
        error: resetRes.error,
        code: resetRes.code || "RESET_FAILED",
      });
      return;
    }

    res.json({
      token: resetRes.token,
      user: formatPublicUserPayload(resetRes.user),
      vault: resetRes.vault,
    });
  });

  app.post("/api/auth/login", (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.email || "");
    const password = String(req.body?.password || "");
    const deviceSecret =
      typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined;
    const result = authenticateAccount(identifier, password, deviceSecret);
    if ("error" in result) {
      res.status(result.status).json({
        error: result.error,
        code: result.code || "LOGIN_FAILED",
      });
      return;
    }
    res.json({
      token: result.token,
      user: formatPublicUserPayload(result.user),
      vault: result.vault,
    });
  });

  app.post("/api/auth/restore-session", (req, res) => {
    const result = restoreSessionFromVaultOrDevice({
      uid: String(req.body?.uid || ""),
      deviceSecret: String(req.body?.deviceSecret || ""),
      vault: req.body?.vault,
      localProgress: req.body?.localProgress,
      localCustomWords: req.body?.localCustomWords,
      preferredLevel:
        typeof req.body?.preferredLevel === "number"
          ? req.body.preferredLevel
          : undefined,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      token: result.token,
      user: formatPublicUserPayload(result.user),
      vault: result.vault,
    });
  });

  app.post("/api/auth/restore-and-login", (req, res) => {
    const result = restoreAndAuthenticateAccount({
      identifier: String(req.body?.identifier || req.body?.email || ""),
      password: String(req.body?.password || ""),
      deviceSecret:
        typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined,
      vault: req.body?.vault,
    });
    if ("error" in result) {
      res.status(result.status).json({
        error: result.error,
        code: result.code || "RESTORE_LOGIN_FAILED",
      });
      return;
    }
    res.json({
      token: result.token,
      user: formatPublicUserPayload(result.user),
      vault: result.vault,
    });
  });

  app.post("/api/auth/restore-and-reset", (req, res) => {
    const contact = String(req.body?.contact || req.body?.identifier || "");
    const channel = parseChannel(req.body?.channel, contact);
    const result = restoreAndResetPassword({
      channel,
      contact,
      recoveryCode: String(req.body?.recoveryCode || ""),
      newPassword: String(req.body?.newPassword || ""),
      deviceSecret:
        typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined,
      vault: req.body?.vault,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      token: result.token,
      user: formatPublicUserPayload(result.user),
      vault: result.vault,
    });
  });

  app.get("/api/user/data", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const account = getAccountData(uid);
    if (!account) {
      res.status(404).json({ error: "Không tìm thấy dữ liệu tài khoản." });
      return;
    }
    res.json({
      ...formatPublicUserPayload(account),
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.patch("/api/user/profile", requireAccountAuth, async (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    if (typeof req.body?.email === "string" && req.body.email.trim()) {
      const normEmail = normalizeContact("email", req.body.email);
      if (!normEmail.valid) {
        res.status(400).json({ error: normEmail.error });
        return;
      }
      const fsCheck = await lookupFirestoreEmailRegistry(
        computeServerEmailHashHex(normEmail.normalized)
      );
      if (fsCheck.exists && fsCheck.ownerUid && fsCheck.ownerUid !== uid) {
        res.status(409).json({
          error:
            "Email / Gmail này đã được tài khoản khác sử dụng. Mỗi email chỉ liên kết được 1 tài khoản.",
        });
        return;
      }
    }
    if (typeof req.body?.phone === "string" && req.body.phone.trim()) {
      const normPhone = normalizeContact("phone", req.body.phone);
      if (!normPhone.valid) {
        res.status(400).json({ error: normPhone.error });
        return;
      }
      const fsCheck = await lookupFirestorePhoneRegistry(
        computeServerPhoneHashHex(normPhone.normalized)
      );
      if (fsCheck.exists && fsCheck.ownerUid && fsCheck.ownerUid !== uid) {
        res.status(409).json({
          error:
            "Số điện thoại này đã được tài khoản khác sử dụng. Mỗi số điện thoại chỉ liên kết được 1 tài khoản.",
        });
        return;
      }
    }
    const result = updateAccountProfile(uid, {
      displayName: req.body?.displayName,
      photoURL: req.body?.photoURL,
      email: req.body?.email,
      phone: req.body?.phone,
      birthDate: req.body?.birthDate,
      address: req.body?.address,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      user: formatPublicUserPayload(result.user),
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.put("/api/user/password", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const deviceSecret =
      typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined;
    const result = changeAccountPassword(uid, {
      currentPassword: String(req.body?.currentPassword || ""),
      newPassword: String(req.body?.newPassword || ""),
      deviceSecret,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      token: result.token,
      user: formatPublicUserPayload(result.user),
      vault: result.vault,
    });
  });

  app.put("/api/user/recovery-code", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const result = updateAccountRecoveryCode(uid, {
      currentPassword: String(req.body?.currentPassword || ""),
      newRecoveryCode: String(req.body?.newRecoveryCode || ""),
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      user: formatPublicUserPayload(result.user),
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.post("/api/user/recovery-code/verify", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const result = verifyAccountRecoveryCode(
      uid,
      String(req.body?.recoveryCode || "")
    );
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.put("/api/user/progress", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const updated = updateAccountProgress(uid, req.body?.progress, {
      replace: Boolean(req.body?.replace),
    });
    if (!updated) {
      res.status(404).json({ error: "Không tìm thấy tài khoản." });
      return;
    }
    res.json({
      progress: updated,
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.post("/api/user/progress/beacon", (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    const uid = token ? verifySessionToken(token) : null;
    if (!uid) {
      res.status(401).json({ error: "Phiên đăng nhập không hợp lệ." });
      return;
    }
    const updated = updateAccountProgress(uid, req.body?.progress, {
      replace: Boolean(req.body?.replace),
    });
    if (!updated) {
      res.status(404).json({ error: "Không tìm thấy tài khoản." });
      return;
    }
    res.json({ ok: true });
  });

  app.patch("/api/user/level", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const updatedLevel = updateAccountPreferredLevel(uid, Number(req.body?.level || 1));
    if (updatedLevel === null) {
      res.status(404).json({ error: "Không tìm thấy tài khoản." });
      return;
    }
    res.json({
      preferredLevel: updatedLevel,
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.post("/api/user/custom-words", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const words = Array.isArray(req.body?.words) ? req.body.words : [];
    const updatedWords = addAccountCustomWords(uid, words);
    if (!updatedWords) {
      res.status(404).json({ error: "Không tìm thấy tài khoản." });
      return;
    }
    res.json({
      customWords: updatedWords,
      vault: exportAccountVaultPayload(uid),
    });
  });

  app.put("/api/user/writing-boards", requireAccountAuth, (req, res) => {
    const uid = (req as express.Request & { authUid: string }).authUid;
    const ok = updateAccountWritingBoards(uid, req.body?.writingBoards);
    if (!ok) {
      res.status(404).json({ error: "Không tìm thấy tài khoản." });
      return;
    }
    res.json({ ok: true, vault: exportAccountVaultPayload(uid) });
  });

  app.post("/api/auth/google/link-password", async (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      res.status(401).json({ error: "Cần phiên đăng nhập Google hợp lệ." });
      return;
    }
    const decoded = await verifyFirebaseIdToken(token);
    if (!decoded || !decoded.uid || !decoded.email || !decoded.emailVerified) {
      res.status(401).json({
        error: "Không thể xác minh Email tài khoản Google. Vui lòng đăng nhập lại bằng Google rồi thử lại.",
      });
      return;
    }

    const result = linkGoogleAccountPassword({
      uid: decoded.uid,
      email: decoded.email,
      displayName:
        typeof req.body?.displayName === "string"
          ? req.body.displayName
          : decoded.name,
      photoURL:
        typeof req.body?.photoURL === "string"
          ? req.body.photoURL
          : decoded.picture,
      phone: typeof req.body?.phone === "string" ? req.body.phone : undefined,
      birthDate: typeof req.body?.birthDate === "string" ? req.body.birthDate : undefined,
      address: typeof req.body?.address === "string" ? req.body.address : undefined,
      preferredLevel:
        typeof req.body?.preferredLevel === "number" ? req.body.preferredLevel : undefined,
      progress: req.body?.progress,
      customWords: req.body?.customWords,
      writingBoards: req.body?.writingBoards,
      currentPassword:
        typeof req.body?.currentPassword === "string"
          ? req.body.currentPassword
          : undefined,
      newPassword: String(req.body?.newPassword || ""),
      recoveryCode:
        typeof req.body?.recoveryCode === "string" ? req.body.recoveryCode : undefined,
      deviceSecret:
        typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined,
    });

    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    if (result.migratedFromUid) {
      migrateCommunityMemberUid(result.migratedFromUid, decoded.uid);
    }

    res.json({
      user: formatPublicUserPayload(result.user),
      vault: result.vault,
      ...(result.migratedFromUid ? { migratedFromUid: result.migratedFromUid } : {}),
    });
  });

  app.post("/api/auth/google/sync-mirror", async (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      res.status(401).json({ error: "Thiếu token xác thực Google." });
      return;
    }
    const decoded = await verifyFirebaseIdToken(token);
    if (!decoded || !decoded.uid) {
      res.status(401).json({ error: "Phiên Google không hợp lệ." });
      return;
    }

    const result = syncGoogleAccountMirror({
      uid: decoded.uid,
      email: decoded.emailVerified ? decoded.email : undefined,
      displayName:
        typeof req.body?.displayName === "string"
          ? req.body.displayName
          : decoded.name,
      photoURL:
        typeof req.body?.photoURL === "string"
          ? req.body.photoURL
          : decoded.picture,
      phone: typeof req.body?.phone === "string" ? req.body.phone : undefined,
      birthDate: typeof req.body?.birthDate === "string" ? req.body.birthDate : undefined,
      address: typeof req.body?.address === "string" ? req.body.address : undefined,
      preferredLevel:
        typeof req.body?.preferredLevel === "number" ? req.body.preferredLevel : undefined,
      progress: req.body?.progress,
      customWords: req.body?.customWords,
      writingBoards: req.body?.writingBoards,
      explicitWritingBoards: Boolean(req.body?.explicitWritingBoards),
      preferIncomingProfile: Boolean(req.body?.preferIncomingProfile),
      deviceSecret:
        typeof req.body?.deviceSecret === "string" ? req.body.deviceSecret : undefined,
      cloudVault: req.body?.cloudVault,
      localMatchingVault: req.body?.localMatchingVault,
    });

    if (result.migratedFromUid) {
      migrateCommunityMemberUid(result.migratedFromUid, decoded.uid);
    }

    res.json({
      hasLinkedPassword: result.hasLinkedPassword,
      ...(result.user ? { user: formatPublicUserPayload(result.user) } : {}),
      ...(result.vault ? { vault: result.vault } : {}),
      ...(result.migratedFromUid ? { migratedFromUid: result.migratedFromUid } : {}),
    });
  });

  // Resolve either custom session token OR verified Firebase ID token for cross-provider community routes
  const resolveAnyCommunityUid = async (
    req: express.Request
  ): Promise<{
    uid: string;
    defaultName?: string;
    defaultPhoto?: string;
    firebaseIdToken?: string;
  } | null> => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) return null;

    const customUid = verifySessionToken(token);
    if (customUid) {
      const account = getAccountData(customUid);
      if (account) {
        return {
          uid: customUid,
          defaultName: account.displayName,
          defaultPhoto: account.photoURL,
        };
      }
    }

    const fbDecoded = await verifyFirebaseIdToken(token);
    if (fbDecoded) {
      return {
        uid: fbDecoded.uid,
        defaultName: fbDecoded.name,
        defaultPhoto: fbDecoded.picture,
        firebaseIdToken: token,
      };
    }

    return null;
  };

  app.post("/api/public-config/custom-url", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ để cấu hình liên kết chia sẻ." });
      return;
    }

    const rawInput = String(req.body?.shareUrl || "").trim();
    if (!rawInput) {
      setCustomShareBaseUrl("");
      const config = await buildPublicShareConfig(req, true);
      res.json({ ok: true, config });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawInput);
    } catch {
      res.status(400).json({
        error: "Đường dẫn chưa hợp lệ. Vui lòng dán URL đầy đủ bắt đầu bằng https://.",
      });
      return;
    }

    if (parsed.protocol !== "https:") {
      res.status(400).json({
        error: "Liên kết chia sẻ công khai phải bắt đầu bằng https://.",
      });
      return;
    }

    if (isDevOrLocalHost(parsed.hostname) || isPrivateOrReservedHostname(parsed.hostname)) {
      res.status(400).json({
        error:
          "Đây là link xem trước riêng tư hoặc địa chỉ nội bộ nên người khác không thể mở được. Vui lòng dán link sau khi bấm Xuất bản (Cloud Run .run.app) hoặc link Chia sẻ công khai.",
      });
      return;
    }

    const cleanUrl = normalizeShareBaseUrl(parsed.toString());
    if (!cleanUrl) {
      res.status(400).json({ error: "Không thể chuẩn hóa đường dẫn chia sẻ này." });
      return;
    }

    const probe = await probeEnvShareUrl(cleanUrl, true);
    if (!probe.reachable) {
      res.status(400).json({
        error:
          probe.statusCode === 404
            ? "Đường link này trả về HTTP 404 (chưa được xuất bản hoặc sai địa chỉ). Hãy kiểm tra lại nút Xuất bản trên Google AI Studio."
            : probe.statusCode >= 300 && probe.statusCode < 400
              ? "Đường link này vẫn đang bật chế độ riêng tư (chuyển hướng đăng nhập). Nếu dùng link Chia sẻ Google AI Studio, hãy chuyển quyền truy cập sang 'Bất kỳ ai có đường liên kết'."
              : "Không thể truy cập công khai tới đường link này từ bên ngoài. Vui lòng kiểm tra lại.",
      });
      return;
    }

    setCustomShareBaseUrl(cleanUrl);
    const config = await buildPublicShareConfig(req, true);
    res.json({ ok: true, config });
  });

  app.get("/api/user/extended-profile", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ để xem thông tin cá nhân." });
      return;
    }
    const profile = getExtendedProfile(caller.uid);
    res.json({ profile });
  });

  app.patch("/api/user/extended-profile", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ để cập nhật thông tin cá nhân." });
      return;
    }
    if (typeof req.body?.contactEmail === "string" && req.body.contactEmail.trim()) {
      const normEmail = normalizeContact("email", req.body.contactEmail);
      if (!normEmail.valid) {
        res.status(400).json({ error: normEmail.error });
        return;
      }
      const fsCheck = await lookupFirestoreEmailRegistry(
        computeServerEmailHashHex(normEmail.normalized)
      );
      if (fsCheck.exists && fsCheck.ownerUid && fsCheck.ownerUid !== caller.uid) {
        res.status(409).json({
          error:
            "Email / Gmail này đã được tài khoản khác sử dụng. Mỗi email chỉ liên kết được 1 tài khoản.",
        });
        return;
      }
    }
    if (typeof req.body?.phone === "string" && req.body.phone.trim()) {
      const normPhone = normalizeContact("phone", req.body.phone);
      if (!normPhone.valid) {
        res.status(400).json({ error: normPhone.error });
        return;
      }
      const fsCheck = await lookupFirestorePhoneRegistry(
        computeServerPhoneHashHex(normPhone.normalized)
      );
      if (fsCheck.exists && fsCheck.ownerUid && fsCheck.ownerUid !== caller.uid) {
        res.status(409).json({
          error:
            "Số điện thoại này đã được tài khoản khác sử dụng. Mỗi số điện thoại chỉ liên kết được 1 tài khoản.",
        });
        return;
      }
    }
    const result = updateExtendedProfile(caller.uid, {
      contactEmail: req.body?.contactEmail,
      phone: req.body?.phone,
      birthDate: req.body?.birthDate,
      address: req.body?.address,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ profile: result.profile });
  });

  app.get("/api/community/invite/:code", async (req, res) => {
    const code = String(req.params.code || "");
    await hydrateCommunityFromFirestore({ force: false });
    let preview = getInvitePreview(code);
    if (!preview) {
      await hydrateCommunityFromFirestore({ force: true });
      preview = getInvitePreview(code);
    }
    if (!preview) {
      res.status(404).json({ error: "Mã mời không tồn tại hoặc đã hết hạn." });
      return;
    }
    res.json({ invite: preview });
  });

  app.post("/api/community/sync", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ để đồng bộ bảng xếp hạng." });
      return;
    }
    const applyInviteCode =
      typeof req.body?.applyInviteCode === "string" ? req.body.applyInviteCode : undefined;
    await hydrateCommunityFromFirestore({ force: false, authToken: caller.firebaseIdToken });
    if (applyInviteCode && !getInvitePreview(applyInviteCode)) {
      await hydrateCommunityFromFirestore({ force: true, authToken: caller.firebaseIdToken });
    }
    const syncResult = syncCommunityMember({
      uid: caller.uid,
      displayName: String(req.body?.displayName || caller.defaultName || "Học viên HSK"),
      photoURL:
        req.body?.photoURL !== undefined
          ? String(req.body.photoURL || "")
          : caller.defaultPhoto,
      preferredLevel: Number(req.body?.preferredLevel || 1),
      progress: req.body?.progress,
      applyInviteCode,
    });
    res.json({
      member: syncResult.member,
      connectedInviter: syncResult.connectedInviter
        ? {
            uid: syncResult.connectedInviter.uid,
            displayName: syncResult.connectedInviter.displayName,
            inviteCode: syncResult.connectedInviter.inviteCode,
          }
        : null,
    });
  });

  app.post("/api/community/presence", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ." });
      return;
    }
    const online = req.body?.online !== false;
    const result = updateCommunityPresence(caller.uid, online);
    res.json(result);
  });

  app.get("/api/community/leaderboard", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ để xem bảng xếp hạng." });
      return;
    }
    await hydrateCommunityFromFirestore({ force: false, authToken: caller.firebaseIdToken });
    const data = getLeaderboardForUser(caller.uid);
    res.json(data);
  });

  app.post("/api/community/connect", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ để kết nối bạn bè." });
      return;
    }
    const connectParams = {
      inviteCode:
        typeof req.body?.inviteCode === "string" ? req.body.inviteCode : undefined,
      targetUid:
        typeof req.body?.targetUid === "string" ? req.body.targetUid : undefined,
    };
    await hydrateCommunityFromFirestore({ force: false, authToken: caller.firebaseIdToken });
    let result = connectUsersByInviteOrUid(caller.uid, connectParams);
    if ("error" in result && result.status === 404) {
      await hydrateCommunityFromFirestore({ force: true, authToken: caller.firebaseIdToken });
      result = connectUsersByInviteOrUid(caller.uid, connectParams);
    }
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const board = getLeaderboardForUser(caller.uid);
    res.json({
      connectedUser: result.connectedUser,
      ...board,
    });
  });

  app.delete("/api/community/connect/:targetUid", async (req, res) => {
    const caller = await resolveAnyCommunityUid(req);
    if (!caller) {
      res.status(401).json({ error: "Cần đăng nhập hợp lệ." });
      return;
    }
    disconnectCommunityUsers(caller.uid, String(req.params.targetUid || ""));
    const board = getLeaderboardForUser(caller.uid);
    res.json(board);
  });

  const hanziStrokeDataCache = new Map<string, string>();

  // Serve makemeahanzi stroke JSON data from CDN with in-memory cache (avoids bundling 34MB of 9,500 JSON files)
  app.get("/api/hanzi-data/:char", async (req, res) => {
    const rawChar = decodeURIComponent(req.params.char || "").trim();
    const firstChar = Array.from(rawChar)[0];
    if (!firstChar || !/[\u4e00-\u9fff\u3400-\u4dbf]/.test(firstChar)) {
      res.status(400).json({ error: "Ký tự chữ Hán không hợp lệ." });
      return;
    }

    const cached = hanziStrokeDataCache.get(firstChar);
    if (cached) {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(cached);
      return;
    }

    const encoded = encodeURIComponent(firstChar);
    const cdnUrls = [
      `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/${encoded}.json`,
      `https://unpkg.com/hanzi-writer-data@2.0.1/${encoded}.json`,
    ];

    for (const cdnUrl of cdnUrls) {
      try {
        const upstream = await fetch(cdnUrl, {
          signal: AbortSignal.timeout(6000),
        });
        if (upstream.status === 404) {
          continue;
        }
        if (!upstream.ok) {
          continue;
        }
        const content = await upstream.text();
        JSON.parse(content);
        if (hanziStrokeDataCache.size >= 500) {
          const oldest = hanziStrokeDataCache.keys().next().value;
          if (oldest) hanziStrokeDataCache.delete(oldest);
        }
        hanziStrokeDataCache.set(firstChar, content);
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(content);
        return;
      } catch {
        // try next CDN mirror
      }
    }

    res.status(404).json({ error: `Chưa có dữ liệu nét viết cho chữ "${firstChar}".` });
  });

  // Generate additional HSK 3.0 vocabulary for any level (1-9) and topic
  app.post("/api/vocabulary/generate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const topic = String(req.body?.topic || "Giao tiếp hàng ngày").trim().slice(0, 80);
    const existingWords: string[] = Array.isArray(req.body?.existingWords)
      ? req.body.existingWords.slice(0, 40).map((w: unknown) => String(w))
      : [];

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Bạn là chuyên gia giảng dạy tiếng Trung theo tiêu chuẩn HSK 3.0 mới (9 cấp độ: HSK 1-3 Sơ cấp, HSK 4-6 Trung cấp, HSK 7-9 Cao cấp).
Hãy tạo đúng 6 từ vựng tiếng Trung (chữ Hán giản thể) thuộc cấp độ HSK ${level}, chủ đề "${topic}".
${existingWords.length > 0 ? `Tránh trùng lặp các từ đã có sau: ${existingWords.join(", ")}.` : ""}
Yêu cầu:
- Từ vựng phải thực sự tương xứng độ khó của HSK ${level} theo chuẩn HSK 3.0 mới.
- Pinyin phải có đầy đủ dấu thanh điệu chuẩn (ví dụ: xué xí, zōng hé).
- Nghĩa tiếng Việt ngắn gọn, tự nhiên, chính xác.
- Cung cấp thông tin bộ thủ chính, tổng số nét chữ (cộng tất cả các chữ Hán trong từ), quy tắc bút thuận ngắn gọn bằng tiếng Việt, và 1 câu ví dụ thực tế chứa từ đó kèm pinyin và dịch nghĩa tiếng Việt.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hanzi: { type: Type.STRING, description: "Từ vựng chữ Hán giản thể" },
                pinyin: { type: Type.STRING, description: "Phiên âm Pinyin đầy đủ thanh điệu" },
                meaning: { type: Type.STRING, description: "Nghĩa tiếng Việt chính xác" },
                partOfSpeech: { type: Type.STRING, description: "Từ loại bằng tiếng Việt (vd: Động từ, Danh từ, Thành ngữ)" },
                radicalNote: { type: Type.STRING, description: "Phân tích ngắn gọn bộ thủ / cấu trúc chữ" },
                strokesCount: { type: Type.INTEGER, description: "Tổng số nét viết của từ" },
                writingTip: { type: Type.STRING, description: "Hướng dẫn quy tắc bút thuận viết chữ" },
                exampleHanzi: { type: Type.STRING, description: "Câu ví dụ tiếng Trung có chứa từ vựng" },
                examplePinyin: { type: Type.STRING, description: "Phiên âm Pinyin của câu ví dụ" },
                exampleMeaning: { type: Type.STRING, description: "Dịch nghĩa tiếng Việt của câu ví dụ" },
              },
              required: [
                "hanzi",
                "pinyin",
                "meaning",
                "partOfSpeech",
                "radicalNote",
                "strokesCount",
                "writingTip",
                "exampleHanzi",
                "examplePinyin",
                "exampleMeaning",
              ],
            },
          },
        },
      });

      const parsed = safeParseGeminiJson(response.text, "array");
      res.json({ level, topic, words: parsed });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "vocabulary/generate",
        "Không thể tạo thêm từ vựng lúc này. Vui lòng thử lại sau."
      );
    }
  });

  // Evaluate and correct user's Hanzi input in dialogue completion
  app.post("/api/dialogue/evaluate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const {
      level = 1,
      scenarioTitle = "",
      previousLineHanzi = "",
      previousLineMeaning = "",
      taskPrompt = "",
      expectedHanzi = "",
      userHanzi = "",
    } = req.body || {};

    if (!String(userHanzi).trim()) {
      res.status(400).json({ error: "Vui lòng nhập câu chữ Hán trước khi kiểm tra." });
      return;
    }

    const cacheKey = `${level}|${String(expectedHanzi).trim()}|${String(userHanzi).trim()}`;
    if (evalCache.has(cacheKey)) {
      res.json(evalCache.get(cacheKey));
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `Tình huống HSK ${level}: "${scenarioTitle}"
Đối phương: "${previousLineHanzi}" (${previousLineMeaning})
Nhiệm vụ: "${taskPrompt}"
Mẫu: "${expectedHanzi}"
Học viên viết: "${userHanzi}"`,
        config: {
          systemInstruction:
            "Bạn là gia sư tiếng Trung. Chấm ngắn gọn, chính xác chữ Hán giản thể, ngữ pháp, lượng từ (status: perfect | acceptable_needs_polish | incorrect). Giải thích ngắn bằng tiếng Việt, tối đa 1-2 câu.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: {
                type: Type.STRING,
                description: "perfect | acceptable_needs_polish | incorrect",
              },
              isCorrect: {
                type: Type.BOOLEAN,
                description: "true nếu status là perfect, false nếu cần chỉnh sửa hoặc sai",
              },
              correctedHanzi: {
                type: Type.STRING,
                description: "Câu chữ Hán chuẩn đề xuất",
              },
              correctedPinyin: {
                type: Type.STRING,
                description: "Pinyin đầy đủ thanh điệu của câu chuẩn",
              },
              vietnameseMeaning: {
                type: Type.STRING,
                description: "Nghĩa tiếng Việt của câu chuẩn",
              },
              errorAnalysis: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Lỗi cụ thể (mảng rỗng nếu perfect)",
              },
              explanation: {
                type: Type.STRING,
                description: "Giải thích ngắn gọn bằng tiếng Việt",
              },
              naturalAlternatives: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "meaning"],
                },
                description: "1-2 cách nói tự nhiên khác",
              },
            },
            required: [
              "status",
              "isCorrect",
              "correctedHanzi",
              "correctedPinyin",
              "vietnameseMeaning",
              "errorAnalysis",
              "explanation",
              "naturalAlternatives",
            ],
          },
        },
      });

      const result = safeParseGeminiJson(response.text, "object");
      if (evalCache.size > 500) {
        const firstKey = evalCache.keys().next().value;
        if (firstKey) evalCache.delete(firstKey);
      }
      evalCache.set(cacheKey, result);
      res.json(result);
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "dialogue/evaluate",
        "Không thể phân tích câu hội thoại lúc này. Vui lòng thử lại."
      );
    }
  });

  // Free-form AI Roleplay turn with inline Hanzi correction (ultra-fast mode)
  app.post("/api/dialogue/roleplay", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const {
      level = 1,
      scenarioTitle = "Giao tiếp cơ bản",
      history = [],
      userHanzi = "",
    } = req.body || {};

    if (!String(userHanzi).trim()) {
      res.status(400).json({ error: "Vui lòng nhập câu chữ Hán để đối thoại." });
      return;
    }

    const historyText = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { speaker?: string; hanzi?: string }) => `${m.speaker}: ${m.hanzi}`)
          .join("\n")
      : "";

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `HSK ${level} · Chủ đề: "${scenarioTitle}"
Hội thoại gần nhất:
${historyText || "(Bắt đầu)"}
Học viên nói: "${userHanzi}"`,
        config: {
          systemInstruction:
            "Đóng vai người bản ngữ Trung Quốc hội thoại tự nhiên (1-2 câu ngắn gọn hợp HSK) và làm gia sư sửa nhanh lỗi chữ Hán/ngữ pháp bằng tiếng Việt ngắn gọn. Kèm 2 câu gợi ý trả lời nhanh cho lượt tiếp theo.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              userFeedback: {
                type: Type.OBJECT,
                properties: {
                  status: { type: Type.STRING, description: "perfect | acceptable_needs_polish | incorrect" },
                  correctedHanzi: { type: Type.STRING },
                  correctedPinyin: { type: Type.STRING },
                  noteVi: { type: Type.STRING, description: "Nhận xét ngắn gọn bằng tiếng Việt (1 câu)" },
                },
                required: ["status", "correctedHanzi", "correctedPinyin", "noteVi"],
              },
              replyHanzi: { type: Type.STRING, description: "Câu đáp tự nhiên bằng chữ Hán giản thể" },
              replyPinyin: { type: Type.STRING, description: "Pinyin đầy đủ dấu thanh" },
              replyMeaning: { type: Type.STRING, description: "Nghĩa tiếng Việt ngắn gọn" },
              nextHintVi: { type: Type.STRING, description: "Gợi ý hướng trả lời tiếp theo bằng tiếng Việt" },
              quickReplies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "meaning"],
                },
                description: "2 câu chữ Hán ngắn gợi ý để học viên bấm gửi nhanh ở lượt sau",
              },
            },
            required: ["userFeedback", "replyHanzi", "replyPinyin", "replyMeaning", "nextHintVi", "quickReplies"],
          },
        },
      });

      res.json(safeParseGeminiJson(response.text, "object"));
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "dialogue/roleplay",
        "Không thể kết nối gia sư hội thoại lúc này. Vui lòng thử lại."
      );
    }
  });

  // Analyze any Hanzi word/phrase: Vietnamese meaning, Pinyin, Sino-Vietnamese, and stroke/writing guide
  app.post("/api/hanzi/analyze", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const rawText = String(req.body?.text || "").trim().slice(0, 40);
    if (!rawText || !/[\u4e00-\u9fff\u3400-\u4dbf]/.test(rawText)) {
      res.status(400).json({ error: "Vui lòng nhập ít nhất 1 chữ Hán hợp lệ." });
      return;
    }

    if (hanziAnalyzeCache.has(rawText)) {
      res.json(hanziAnalyzeCache.get(rawText));
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `Phân tích từ/cụm chữ Hán: "${rawText}"`,
        config: {
          systemInstruction:
            "Bạn là từ điển & chuyên gia chữ Hán cho người Việt. Phân tích chính xác từ/cụm chữ Hán giản thể: Pinyin đầy đủ thanh điệu, âm Hán Việt, nghĩa tiếng Việt tự nhiên, từ loại, ước lượng cấp HSK 3.0, hướng dẫn cách viết tổng thể, 1 ví dụ ngắn, và phân tích từng chữ Hán riêng lẻ (bộ thủ, số nét, mẹo viết theo quy tắc bút thuận).",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hanzi: { type: Type.STRING, description: "Từ/cụm chữ Hán giản thể chuẩn" },
              pinyin: { type: Type.STRING, description: "Phiên âm Pinyin đầy đủ dấu thanh điệu" },
              sinoVietnamese: { type: Type.STRING, description: "Âm Hán Việt tương ứng" },
              meaning: { type: Type.STRING, description: "Nghĩa tiếng Việt đầy đủ, dễ hiểu" },
              partOfSpeech: { type: Type.STRING, description: "Từ loại (Danh từ, Động từ, Tính từ, Thành ngữ, Cụm câu...)" },
              hskLevelEstimate: { type: Type.STRING, description: "Ví dụ: HSK 1, HSK 3, hoặc Ngoài HSK" },
              writingGuide: { type: Type.STRING, description: "Hướng dẫn ngắn gọn cách viết và cấu tạo của cả từ bằng tiếng Việt" },
              example: {
                type: Type.OBJECT,
                properties: {
                  hanzi: { type: Type.STRING },
                  pinyin: { type: Type.STRING },
                  meaning: { type: Type.STRING },
                },
                required: ["hanzi", "pinyin", "meaning"],
              },
              characters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    char: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    sinoVietnamese: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    radical: { type: Type.STRING, description: "Bộ thủ chính và tên tiếng Việt" },
                    strokesCount: { type: Type.INTEGER },
                    writingTip: { type: Type.STRING, description: "Hướng dẫn quy tắc viết chữ này từ nét đầu đến nét cuối" },
                  },
                  required: ["char", "pinyin", "sinoVietnamese", "meaning", "radical", "strokesCount", "writingTip"],
                },
              },
            },
            required: [
              "hanzi",
              "pinyin",
              "sinoVietnamese",
              "meaning",
              "partOfSpeech",
              "hskLevelEstimate",
              "writingGuide",
              "example",
              "characters",
            ],
          },
        },
      });

      const result = safeParseGeminiJson(response.text, "object");
      if (hanziAnalyzeCache.size > 500) {
        const firstKey = hanziAnalyzeCache.keys().next().value;
        if (firstKey) hanziAnalyzeCache.delete(firstKey);
      }
      hanziAnalyzeCache.set(rawText, result);
      res.json(result);
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "hanzi/analyze",
        "Không thể tra cứu chữ Hán lúc này. Vui lòng thử lại."
      );
    }
  });

  // Smart Vietnamese synonym check for Hanzi -> Meaning drills
  app.post("/api/quiz/verify-meaning", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: "Chưa cấu hình GEMINI_API_KEY." });
      return;
    }
    const { hanzi = "", expectedMeaning = "", userMeaning = "" } = req.body || {};

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `Từ tiếng Trung "${hanzi}" có nghĩa chuẩn là "${expectedMeaning}".
Học viên trả lời bằng tiếng Việt là: "${userMeaning}".
Câu trả lời của học viên có đồng nghĩa hoặc diễn đạt đúng ý nghĩa của từ "${hanzi}" không? Trả về JSON.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCorrect: { type: Type.BOOLEAN },
              feedbackVi: { type: Type.STRING },
            },
            required: ["isCorrect", "feedbackVi"],
          },
        },
      });
      res.json(safeParseGeminiJson(response.text, "object"));
    } catch (err) {
      sendGeminiError(res, err, "quiz/verify-meaning", "Không thể kiểm tra đồng nghĩa.");
    }
  });

  const normalizeServerAudioMime = (rawMime: unknown): string => {
    const base = String(rawMime || "").split(";")[0].trim().toLowerCase();
    if (!base || base === "application/octet-stream") return "audio/mp4";
    if (base === "video/mp4" || base === "audio/x-m4a" || base === "audio/m4a") {
      return "audio/mp4";
    }
    if (base === "audio/x-aac") {
      return "audio/aac";
    }
    if (base === "audio/x-wav" || base === "audio/wave") {
      return "audio/wav";
    }
    return base;
  };

  const cleanTranscriptOutput = (raw: string): string => {
    let text = String(raw || "").trim();
    if (
      (text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("'") && text.endsWith("'")) ||
      (text.startsWith("“") && text.endsWith("”"))
    ) {
      text = text.slice(1, -1).trim();
    }
    const lower = text.toLowerCase();
    if (
      !text ||
      lower === '""' ||
      lower === "''" ||
      lower === "empty" ||
      lower === "empty string" ||
      lower === "none" ||
      lower === "null" ||
      lower === "n/a" ||
      lower === "silent" ||
      lower === "silence" ||
      lower === "(silence)" ||
      lower === "[silence]" ||
      lower === "(silent)" ||
      lower === "[silent]" ||
      lower === "(inaudible)" ||
      lower === "[inaudible]" ||
      lower === "(no speech)" ||
      lower === "[no speech]" ||
      text === "..."
    ) {
      return "";
    }
    return text;
  };

  let preferredTranscribeModelKey: string | null = null;
  let preferredTranscribeSetAt = 0;
  let preferredAudioEvalModel: string | null = null;
  let preferredAudioEvalSetAt = 0;

  const runWithAbortTimeout = async <T>(
    timeoutMs: number,
    timeoutMessage: string,
    task: (signal: AbortSignal) => Promise<T>,
    parentSignal?: AbortSignal
  ): Promise<T> => {
    const ac = new AbortController();
    const onParentAbort = () => ac.abort();
    if (parentSignal) {
      if (parentSignal.aborted) {
        ac.abort();
      } else {
        parentSignal.addEventListener("abort", onParentAbort, { once: true });
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        task(ac.signal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            ac.abort();
            reject(new Error(timeoutMessage));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    }
  };

  const transcribeAudioWithGemini = async (
    audioBase64: string,
    mimeType: unknown,
    prompt: string,
    asrPrompt?: string,
    options?: { timeoutMs?: number; maxAttempts?: number }
  ): Promise<string> => {
    const cleanBase64 = String(audioBase64 || "")
      .replace(/^data:[^;]+;base64,/i, "")
      .replace(/\s+/g, "");
    const decodedBuf = cleanBase64 ? Buffer.from(cleanBase64, "base64") : Buffer.alloc(0);
    if (decodedBuf.length < 100) {
      throw new Error("Audio payload is empty or too short");
    }

    const cleanMimeType = normalizeServerAudioMime(mimeType);
    const keyFp = getApiKeyFingerprint();
    const attemptTimeoutMs = options?.timeoutMs ?? 3800;
    const maxAttempts = options?.maxAttempts ?? 2;

    const baseAttempts: Array<{
      key: string;
      model: string;
      apiVersion?: string;
      thinkingMinimal?: boolean;
      thinkingLow?: boolean;
      isDedicatedAsr?: boolean;
    }> = [
      {
        key: "transcribe-v1beta",
        model: "gemini-3.5-transcribe",
        apiVersion: "v1beta",
        isDedicatedAsr: true,
      },
      {
        key: "flash-lite-minimal",
        model: "gemini-3.5-flash-lite",
        thinkingMinimal: true,
      },
      {
        key: "hydrogen-default",
        model: "gemini-4-hydrogen",
        thinkingLow: true,
      },
    ];

    const availableAttempts = baseAttempts.filter(
      (a) => getModelCooldownRemaining(transcribeModelCooldownUntil, keyFp, a.key) === 0
    );

    if (availableAttempts.length === 0) {
      const minRemaining = Math.min(
        ...baseAttempts.map(
          (a) => getModelCooldownRemaining(transcribeModelCooldownUntil, keyFp, a.key) || 300
        )
      );
      throw new Error(
        JSON.stringify({
          error: {
            code: 429,
            status: "RESOURCE_EXHAUSTED",
            message: "All speech transcription models are temporarily rate-limited.",
            details: [{ retryDelay: `${minRemaining}s` }],
          },
        })
      );
    }

    const hasFreshPreference =
      preferredTranscribeModelKey &&
      Date.now() - preferredTranscribeSetAt < 5 * 60 * 1000 &&
      availableAttempts.some((a) => a.key === preferredTranscribeModelKey);
    const orderedAttempts = hasFreshPreference
      ? [
          ...availableAttempts.filter((a) => a.key === preferredTranscribeModelKey),
          ...availableAttempts.filter((a) => a.key !== preferredTranscribeModelKey),
        ]
      : availableAttempts;
    const attempts = orderedAttempts.slice(0, maxAttempts);

    let lastErr: unknown = null;
    let emptySuccessCount = 0;

    for (const attempt of attempts) {
      const client = getAiClient(attempt.apiVersion);
      if (!client) continue;

      const modelPrompt = attempt.isDedicatedAsr && asrPrompt ? asrPrompt : prompt;
      const parts = [
        {
          inlineData: {
            mimeType: cleanMimeType,
            data: cleanBase64,
          },
        },
        {
          text: modelPrompt,
        },
      ];

      try {
        const config = attempt.thinkingMinimal
          ? {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              maxOutputTokens: 256,
            }
          : attempt.thinkingLow
            ? {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                maxOutputTokens: 512,
              }
            : { maxOutputTokens: 256 };

        const resp = await runWithAbortTimeout(
          attemptTimeoutMs,
          "Transcription attempt timed out",
          (signal) =>
            client.models.generateContent({
              model: attempt.model,
              contents: { parts },
              config: {
                ...config,
                abortSignal: signal,
              },
            })
        );
        const cleaned = cleanTranscriptOutput(resp.text ?? "");
        if (cleaned) {
          preferredTranscribeModelKey = attempt.key;
          preferredTranscribeSetAt = Date.now();
          return cleaned;
        }
        emptySuccessCount += 1;
        if (emptySuccessCount >= 1) {
          return "";
        }
      } catch (err) {
        lastErr = err;
        const parsed = parseGeminiApiError(err, "");
        if (parsed.code === "API_KEY_ERROR") {
          throw err;
        }
        if (parsed.code === "QUOTA_EXHAUSTED") {
          recordModelCooldown(
            transcribeModelCooldownUntil,
            keyFp,
            attempt.key,
            parsed.retryAfterSeconds
          );
          if (preferredTranscribeModelKey === attempt.key) {
            preferredTranscribeModelKey = null;
          }
        } else if (parsed.code === "MODEL_NOT_FOUND") {
          recordModelCooldown(transcribeModelCooldownUntil, keyFp, attempt.key, 3600);
          if (preferredTranscribeModelKey === attempt.key) {
            preferredTranscribeModelKey = null;
          }
        } else if (parsed.httpStatus === 503 || parsed.httpStatus === 504) {
          recordModelCooldown(transcribeModelCooldownUntil, keyFp, attempt.key, 90);
          if (preferredTranscribeModelKey === attempt.key) {
            preferredTranscribeModelKey = null;
          }
        } else if (err instanceof Error && /timed out/i.test(err.message)) {
          recordModelCooldown(transcribeModelCooldownUntil, keyFp, attempt.key, 120);
          if (preferredTranscribeModelKey === attempt.key) {
            preferredTranscribeModelKey = null;
          }
        }
      }
    }

    if (emptySuccessCount > 0) {
      return "";
    }
    throw lastErr || new Error("Speech transcription failed across all models");
  };

  // Transcribe spoken Mandarin Chinese audio (MediaRecorder fallback / AI recorder)
  app.post("/api/speech/transcribe", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const {
      audioBase64 = "",
      mimeType = "audio/webm",
      contextHint = "",
      lang = "zh-CN",
    } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== "string") {
      res.status(400).json({ error: "Không nhận được dữ liệu âm thanh từ micro." });
      return;
    }

    const hintSuffix = contextHint
      ? ` Optional topic context (NEVER guess or force words from this hint if not clearly spoken): ${String(contextHint).slice(0, 120)}`
      : "";

    let asrPrompt = `Transcribe verbatim ONLY the spoken Mandarin Chinese words in this audio into Simplified Chinese characters. If a different language (such as Vietnamese or English) is spoken, transcribe in that language instead. If silent or unintelligible, return empty string.${hintSuffix}`;
    let transcribePrompt = `Listen strictly to the audio and transcribe verbatim ONLY what is actually spoken. If Mandarin Chinese is spoken, output Simplified Chinese characters (简体中文) without guessing unspoken words. If Vietnamese, English, or another language is spoken, transcribe in that language (do NOT translate to Chinese). If there is only silence, noise, or unintelligible speech, return an empty string.${hintSuffix}`;

    if (lang === "vi-VN") {
      asrPrompt = `Transcribe the spoken Vietnamese audio verbatim into standard Vietnamese text with diacritics.${hintSuffix}`;
      transcribePrompt = `Listen carefully to the audio and transcribe verbatim ONLY the spoken Vietnamese into standard Vietnamese text with proper diacritics. Only if there is truly no speech at all, return an empty string.${hintSuffix}`;
    } else if (lang === "pinyin") {
      asrPrompt = `Transcribe the spoken Mandarin Chinese audio verbatim into Hanyu Pinyin with actual perceived tone marks.${hintSuffix}`;
      transcribePrompt = `Listen strictly to the audio and transcribe the spoken Mandarin Chinese directly into Hanyu Pinyin with the actual perceived tone marks separated by spaces (e.g., nǐ hǎo, xué xí). Output ONLY the Pinyin string. If non-Mandarin or silent, return an empty string.${hintSuffix}`;
    } else if (lang === "auto") {
      asrPrompt = `Transcribe verbatim the spoken audio into Simplified Chinese or Vietnamese.${hintSuffix}`;
      transcribePrompt = `Listen strictly to the audio and transcribe verbatim what the speaker says. If Mandarin Chinese, output Simplified Chinese characters (简体中文). If Vietnamese, output standard Vietnamese text with diacritics. Output ONLY the transcribed text. If silent or unintelligible, return an empty string.${hintSuffix}`;
    }

    try {
      const transcript = await transcribeAudioWithGemini(
        audioBase64,
        mimeType,
        transcribePrompt,
        asrPrompt
      );
      res.json({ transcript });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "speech/transcribe",
        "Không thể nhận diện giọng nói lúc này. Vui lòng nói rõ hơn hoặc thử lại."
      );
    }
  });

  // Evaluate user's spoken Mandarin (directly from audio whenever available, or text fallback) against target HSK word/sentence
  app.post("/api/speaking/evaluate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const {
      level = 1,
      targetHanzi = "",
      targetPinyin = "",
      targetMeaning = "",
      spokenText = "",
      audioBase64 = "",
      mimeType = "audio/webm",
    } = req.body || {};

    if (!String(targetHanzi).trim()) {
      res.status(400).json({ error: "Thiếu câu mục tiêu để chấm phát âm." });
      return;
    }

    const cleanBase64 =
      typeof audioBase64 === "string"
        ? audioBase64.replace(/^data:[^;]+;base64,/i, "").replace(/\s+/g, "")
        : "";
    const decodedBuf = cleanBase64 ? Buffer.from(cleanBase64, "base64") : Buffer.alloc(0);
    const hasAudio = decodedBuf.length >= 100;
    const finalSpokenText = String(spokenText || "").trim();

    if (!hasAudio && !finalSpokenText) {
      res.status(422).json({
        error: "Không nghe rõ giọng nói tiếng Trung. Hãy giữ micro gần hơn và đọc to rõ từ hoặc câu mẫu.",
      });
      return;
    }

    const reqAbort = new AbortController();
    const handleResClose = () => {
      if (!res.writableEnded) {
        reqAbort.abort();
      }
    };
    res.on("close", handleResClose);

    try {
      const evalSchema = {
        type: Type.OBJECT,
        properties: {
          detectedLanguage: { type: Type.STRING },
          isAudibleMandarinSpeech: { type: Type.BOOLEAN },
          spokenHanzi: { type: Type.STRING },
          spokenPinyin: { type: Type.STRING },
          acousticIssuesSummary: { type: Type.STRING },
          charComparisons: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                char: { type: Type.STRING },
                status: { type: Type.STRING },
                expectedPinyin: { type: Type.STRING },
                heardPinyin: { type: Type.STRING },
              },
              required: ["char", "status", "expectedPinyin", "heardPinyin"],
            },
          },
          accuracyScore: { type: Type.INTEGER },
          status: { type: Type.STRING },
          feedbackVi: { type: Type.STRING },
          toneTips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          charCorrections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                char: { type: Type.STRING },
                expectedPinyin: { type: Type.STRING },
                issueVi: { type: Type.STRING },
                fixTipVi: { type: Type.STRING },
              },
              required: ["char", "expectedPinyin", "issueVi", "fixTipVi"],
            },
          },
        },
        required: [
          "detectedLanguage",
          "isAudibleMandarinSpeech",
          "spokenHanzi",
          "spokenPinyin",
          "acousticIssuesSummary",
          "charComparisons",
          "accuracyScore",
          "status",
          "feedbackVi",
          "toneTips",
          "charCorrections",
        ],
      };

      const evalKeyFp = getApiKeyFingerprint();
      const targetHanziStr = String(targetHanzi).trim();
      const targetPinyinStr = String(targetPinyin || "").trim();

      const runTextEvaluation = async (
        transcriptText: string,
        noteFromAudioFallback?: string,
        blindAuditOverride?: BlindAuditInfo
      ) => {
        const textEvalSystemPrompt =
          "Giám khảo chấm phát âm tiếng Trung HSK nghiêm túc và khách quan. " +
          "So sánh CHÍNH XÁC từng chữ Hán và âm tiết người học đọc ('Nghe được') với 'Mẫu'. " +
          "KHÔNG tự sửa hoặc tự điền giống Mẫu nếu người học đọc sai từ, thiếu chữ, thừa chữ hoặc đọc ngôn ngữ khác. " +
          "Nếu 'Nghe được' không phải tiếng Trung hoặc sai hoàn toàn -> detectedLanguage='other'/'vietnamese'/'english', isAudibleMandarinSpeech=false, accuracyScore=0, charComparisons đánh dấu 'missing'/'mismatch'. " +
          "Chỉ chấm 85-95 ('excellent') khi khớp ĐÚNG 100% các chữ Hán và không thừa/thiếu từ; 68-84 ('good') nếu lệch nhẹ 1 chữ/đồng âm; <68 ('needs_practice') nếu sai/thiếu/thừa nhiều. " +
          "Nhận xét tiếng Việt thẳng thắn, ngắn gọn tối đa 2 câu.";

        const textEvalContents = `HSK ${level} | Mẫu: "${targetHanziStr}" (${targetPinyinStr} - ${targetMeaning}) | Nghe được: "${transcriptText}"${
          noteFromAudioFallback ? ` (${noteFromAudioFallback})` : ""
        }`;

        const textCandidates: Array<{
          model: string;
          level: ThinkingLevel;
          timeoutMs: number;
        }> = [
          { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, timeoutMs: 12000 },
          { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, timeoutMs: 12000 },
        ];
        const activeTextCandidates = textCandidates.filter(
          (c) => getModelCooldownRemaining(textModelCooldownUntil, evalKeyFp, c.model) === 0
        );
        if (activeTextCandidates.length === 0) {
          const minRem = Math.min(
            ...textCandidates.map(
              (c) => getModelCooldownRemaining(textModelCooldownUntil, evalKeyFp, c.model) || 60
            )
          );
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                status: "RESOURCE_EXHAUSTED",
                message: "All speaking evaluation models are temporarily rate-limited.",
                details: [{ retryDelay: `${minRem}s` }],
              },
            })
          );
        }

        let textLastErr: unknown = null;
        for (const candidate of activeTextCandidates) {
          if (reqAbort.signal.aborted) break;
          try {
            const evalResp = await runWithAbortTimeout(
              candidate.timeoutMs,
              "Speaking evaluation timed out",
              (signal) =>
                ai.models.generateContent({
                  model: candidate.model,
                  contents: textEvalContents,
                  config: {
                    systemInstruction: textEvalSystemPrompt,
                    thinkingConfig: { thinkingLevel: candidate.level },
                    maxOutputTokens: 1024,
                    responseMimeType: "application/json",
                    responseSchema: evalSchema,
                    abortSignal: signal,
                  },
                }),
              reqAbort.signal
            );
            const rawJson = safeParseGeminiJson<Record<string, unknown>>(evalResp.text, "object");
            return normalizeSpeakingEvalResult(
              rawJson,
              targetHanziStr,
              targetPinyinStr,
              blindAuditOverride || { ran: true, transcript: transcriptText }
            );
          } catch (candidateErr) {
            textLastErr = candidateErr;
            if (reqAbort.signal.aborted) break;
            const parsedErr = parseGeminiApiError(candidateErr, "");
            if (parsedErr.code === "API_KEY_ERROR") {
              throw candidateErr;
            }
            if (parsedErr.code === "QUOTA_EXHAUSTED") {
              recordModelCooldown(
                textModelCooldownUntil,
                evalKeyFp,
                candidate.model,
                parsedErr.retryAfterSeconds
              );
            } else if (parsedErr.httpStatus === 503 || parsedErr.httpStatus === 504) {
              recordModelCooldown(textModelCooldownUntil, evalKeyFp, candidate.model, 30);
            }
          }
        }
        throw textLastErr || new Error("Speaking evaluation failed");
      };

      if (hasAudio) {
        const cleanMimeType = normalizeServerAudioMime(mimeType);

        if (cleanMimeType === "audio/wav") {
          const wavCheck = checkWavAudioEnergy(decodedBuf);
          if (!wavCheck.valid) {
            res.json(
              normalizeSpeakingEvalResult(
                {
                  detectedLanguage: "silence_or_noise",
                  isAudibleMandarinSpeech: false,
                  spokenHanzi: "",
                  spokenPinyin: "",
                  acousticIssuesSummary: wavCheck.reasonVi || "Không có tín hiệu giọng nói",
                  charComparisons: [],
                  accuracyScore: 0,
                  status: "needs_practice",
                  feedbackVi: wavCheck.reasonVi,
                  toneTips: [],
                  charCorrections: [],
                },
                targetHanziStr,
                targetPinyinStr,
                { ran: true, transcript: "" }
              )
            );
            return;
          }
        }

        // Stage 1: Strictly BLIND verbatim ASR (ZERO targetHanzi / targetPinyin leaked!)
        // Prevents confirmation bias when user reads the wrong word, Vietnamese/English, or silence.
        const blindAudit: BlindAuditInfo = { ran: false, transcript: "" };
        try {
          const blindPrompt =
            "Listen strictly to the audio and transcribe verbatim ONLY what is actually spoken. " +
            "Rules: " +
            "(1) If Mandarin Chinese is spoken, output Simplified Chinese characters (简体中文) ONLY — do NOT output Pinyin and do NOT guess unspoken words. " +
            "(2) If Vietnamese, English, or any other language is spoken, transcribe in that exact language (do NOT translate to Chinese). " +
            "(3) If there is only silence, breathing, tapping, noise, or completely unintelligible sounds, return an empty string.";
          const blindAsrPrompt =
            "Transcribe verbatim ONLY the words actually spoken in this audio. Output Simplified Chinese if Mandarin, or the exact spoken language if Vietnamese/English. If silence or unintelligible noise, return empty string.";
          const blindRes = await transcribeAudioWithGemini(
            cleanBase64,
            cleanMimeType,
            blindPrompt,
            blindAsrPrompt,
            { timeoutMs: 5500, maxAttempts: 2 }
          );
          blindAudit.ran = true;
          blindAudit.transcript = blindRes.trim();
        } catch (blindErr) {
          const parsedBlind = parseGeminiApiError(blindErr, "");
          if (parsedBlind.code === "API_KEY_ERROR") {
            throw blindErr;
          }
          // Non-fatal if ASR model temporarily unavailable; Stage 2 still evaluates audio directly
        }

        // Immediate deterministic rejection when blind ASR clearly heard Vietnamese/English/non-Mandarin
        if (blindAudit.ran && blindAudit.transcript) {
          const blindHanzi = extractServerHanziChars(blindAudit.transcript);
          const blindLetters = blindAudit.transcript.replace(
            /[\u4e00-\u9fff\u3400-\u4dbf0-9\s.,!?;:'"()（）【】，。！？、；：“”‘’…—-]/g,
            ""
          );
          if (blindHanzi.length === 0 && blindLetters.length >= 2) {
            res.json(
              normalizeSpeakingEvalResult(
                {
                  detectedLanguage: "other",
                  isAudibleMandarinSpeech: false,
                  spokenHanzi: blindAudit.transcript,
                  spokenPinyin: "",
                  acousticIssuesSummary: `Người học đọc "${blindAudit.transcript}" (không phải tiếng Trung)`,
                  charComparisons: [],
                  accuracyScore: 0,
                  status: "needs_practice",
                  feedbackVi: `Hệ thống nghe được "${blindAudit.transcript}" (không phải tiếng Trung Phổ Thông). Vui lòng đọc đúng chữ Hán theo mẫu.`,
                  toneTips: [],
                  charCorrections: [],
                },
                targetHanziStr,
                targetPinyinStr,
                blindAudit
              )
            );
            return;
          }
        }

        // Stage 2: Strict phonetic & tone audit on raw audio anchored by blind ASR result
        const audioEvalSystemPrompt =
          "Bạn là giám khảo chấm phát âm tiếng Trung Phổ Thông (HSK) RẤT NGHIÊM KHẮC và KHÁCH QUAN.\n" +
          "QUY TẮC CHỐNG CHẤM ẢO (TUYỆT ĐỐI TUÂN THỦ):\n" +
          "1) Nghe trực tiếp âm thanh gốc VÀ đối chiếu kết quả ASR độc lập (nếu có). Tuyệt đối KHÔNG tự động chép Mẫu vào spokenHanzi/spokenPinyin hay mặc định 100 điểm. Nếu nói nhầm từ, sai nghĩa, nói tiếng Việt/Anh hoặc im lặng/nhiễu -> ghi ĐÚNG thực tế vào detectedLanguage & spokenHanzi, KHÔNG che giấu lỗi.\n" +
          "2) Ngay cả khi người học nói đúng mặt chữ, BẮT BUỘC kiểm tra khắt khe từng âm tiết trong file ghi âm:\n" +
          "   - Thanh điệu (1 ngang cao 55, 2 vuốt lên 35, 3 hạ trầm 214, 4 rơi mạnh 51; tôn trọng biến điệu chuẩn của 'nǐ hǎo', 'bù', 'yī'). Lỗi phổ biến cần bắt: đọc thanh 3 bị ngang/cao như thanh 1, đọc thanh 4 thiếu dứt khoát, nhầm thanh 2/3.\n" +
          "   - Thanh mẫu: âm bật hơi (p/t/k/q/ch/c) vs không bật hơi (b/d/g/j/zh/z), quặt lưỡi (zh/ch/sh/r) vs đầu lưỡi (z/c/s), mặt lưỡi (j/q/x), n/l, h/f.\n" +
          "   - Vận mẫu & độ rõ: u/ü, -n/-ng, nuốt âm cuối, nói lướt/ngập ngừng/cụt âm.\n" +
          "   - Bất kỳ chữ nào lệch thanh điệu hoặc sai âm vị PHẢI đánh dấu charComparisons[i].status='mismatch' và ghi âm thực tế nghe được vào heardPinyin (vd: 'nī' thay vì 'nǐ').\n" +
          "3) Thang điểm thực tế (NGHIÊM CẤM cho 98-100 đại trà):\n" +
          "   - 0: Im lặng, nhiễu, tạp âm, hoặc nói tiếng Việt/Anh/ngôn ngữ khác.\n" +
          "   - 5-35: Đọc sai từ/khác câu so với Mẫu, hoặc không nghe rõ quá nửa.\n" +
          "   - 36-64: Nhận ra từ nhưng sai nhiều thanh điệu, sai âm đầu/vần, thiếu/thừa chữ ('needs_practice').\n" +
          "   - 65-79: Đọc đúng từ, hiểu được nhưng phát âm còn lơ lớ hoặc lệch 1-2 thanh điệu/bật hơi ('good' nếu >=68).\n" +
          "   - 80-91: Khá chuẩn đến rất tốt, rõ chữ và đúng hầu hết thanh điệu nhưng còn gợn nhẹ giọng ngoại quốc hoặc độ ngân ('excellent' từ 85 khi mọi chữ đều 'match').\n" +
          "   - 92-97: Rất chuẩn xác từng thanh mẫu, vận mẫu, thanh điệu tự nhiên.\n" +
          "   - 98-100: CỰC KỲ HIẾM — chỉ dành cho phát âm đạt chuẩn phát thanh viên bản ngữ, không có bất kỳ tì vết nào.\n" +
          "4) Ghi rõ acousticIssuesSummary (bằng tiếng Việt, hoặc 'Rõ ràng' nếu thật sự chuẩn), feedbackVi tối đa 2 câu thẳng thắn, và bổ sung charCorrections/toneTips cho mọi chữ chưa chuẩn.";

        const blindContextLine = blindAudit.ran
          ? blindAudit.transcript
            ? `Nhận diện ASR độc lập (nghe không biết trước mẫu): "${blindAudit.transcript}".`
            : `Nhận diện ASR độc lập (nghe không biết trước mẫu): "(TRỐNG — không nghe ra tiếng Trung rõ ràng; hãy kiểm tra cực kỳ khắt khe xem có phải im lặng/nhiễu hoặc nói quá mờ không)".`
          : "";

        const audioEvalTextPrompt =
          `HSK ${level} | Mẫu cần đọc: "${targetHanziStr}" (${targetPinyinStr} - ${targetMeaning}).\n` +
          (blindContextLine ? `${blindContextLine}\n` : "") +
          `Hãy nghe kỹ âm thanh gốc và chấm điểm trung thực, nghiêm khắc theo âm vị & thanh điệu thực tế.`;

        const baseAudioEvalCandidates: Array<{
          model: string;
          level: ThinkingLevel;
          timeoutMs: number;
        }> = [
          { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, timeoutMs: 16000 },
          { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, timeoutMs: 16000 },
        ];
        const availableAudioCandidates = baseAudioEvalCandidates.filter(
          (c) => getModelCooldownRemaining(textModelCooldownUntil, evalKeyFp, c.model) === 0
        );
        const hasFreshEvalPref =
          preferredAudioEvalModel &&
          Date.now() - preferredAudioEvalSetAt < 5 * 60 * 1000 &&
          availableAudioCandidates.some((c) => c.model === preferredAudioEvalModel);
        const audioTryList = hasFreshEvalPref
          ? [
              ...availableAudioCandidates.filter((c) => c.model === preferredAudioEvalModel),
              ...availableAudioCandidates.filter((c) => c.model !== preferredAudioEvalModel),
            ]
          : availableAudioCandidates;

        let evalLastErr: unknown = null;
        let zeroAudioResult: ReturnType<typeof normalizeSpeakingEvalResult> | null = null;

        for (const candidate of audioTryList) {
          if (reqAbort.signal.aborted) return;
          try {
            const evalResp = await runWithAbortTimeout(
              candidate.timeoutMs,
              "Audio evaluation timed out",
              (signal) =>
                ai.models.generateContent({
                  model: candidate.model,
                  contents: {
                    parts: [
                      {
                        inlineData: {
                          mimeType: cleanMimeType,
                          data: cleanBase64,
                        },
                      },
                      {
                        text: audioEvalTextPrompt,
                      },
                    ],
                  },
                  config: {
                    systemInstruction: audioEvalSystemPrompt,
                    thinkingConfig: { thinkingLevel: candidate.level },
                    maxOutputTokens: 1024,
                    responseMimeType: "application/json",
                    responseSchema: evalSchema,
                    abortSignal: signal,
                  },
                }),
              reqAbort.signal
            );
            const rawJson = safeParseGeminiJson<Record<string, unknown>>(evalResp.text, "object");
            const normalized = normalizeSpeakingEvalResult(
              rawJson,
              targetHanziStr,
              targetPinyinStr,
              blindAudit.ran ? blindAudit : undefined
            );
            if (normalized.accuracyScore > 0) {
              preferredAudioEvalModel = candidate.model;
              preferredAudioEvalSetAt = Date.now();
              res.json(normalized);
              return;
            }
            zeroAudioResult = normalized;
            res.json(zeroAudioResult);
            return;
          } catch (candidateErr) {
            evalLastErr = candidateErr;
            if (reqAbort.signal.aborted) return;
            const parsedErr = parseGeminiApiError(candidateErr, "");
            if (parsedErr.code === "API_KEY_ERROR") {
              throw candidateErr;
            }
            if (parsedErr.code === "QUOTA_EXHAUSTED") {
              recordModelCooldown(
                textModelCooldownUntil,
                evalKeyFp,
                candidate.model,
                parsedErr.retryAfterSeconds
              );
              if (preferredAudioEvalModel === candidate.model) {
                preferredAudioEvalModel = null;
              }
            } else if (parsedErr.httpStatus === 503 || parsedErr.httpStatus === 504) {
              recordModelCooldown(textModelCooldownUntil, evalKeyFp, candidate.model, 30);
              if (preferredAudioEvalModel === candidate.model) {
                preferredAudioEvalModel = null;
              }
            }
          }
        }

        // Fast fallback when direct audio evaluation threw/was rate-limited
        try {
          const fallbackTranscript = blindAudit.transcript || finalSpokenText;
          if (fallbackTranscript) {
            const textResult = await runTextEvaluation(
              fallbackTranscript,
              "Đánh giá qua nhận diện giọng nói",
              { ran: true, transcript: fallbackTranscript }
            );
            res.json(textResult);
            return;
          }
          if (zeroAudioResult) {
            res.json(zeroAudioResult);
            return;
          }
          const lastParsed = parseGeminiApiError(evalLastErr, "");
          if (lastParsed.code === "INVALID_ARGUMENT") {
            res.status(422).json({
              error:
                "File ghi âm từ thiết bị chưa đúng định dạng hoặc chưa thu được tiếng nói. Vui lòng giữ micro gần hơn, nói rõ 1–2 giây rồi mới bấm Dừng.",
            });
            return;
          }
        } catch (fallbackErr) {
          const fallbackParsed = parseGeminiApiError(fallbackErr, "");
          if (fallbackParsed.code === "QUOTA_EXHAUSTED" || fallbackParsed.code === "API_KEY_ERROR") {
            throw fallbackErr;
          }
          const lastParsed = parseGeminiApiError(evalLastErr, "");
          if (lastParsed.code === "INVALID_ARGUMENT") {
            res.status(422).json({
              error:
                "Âm thanh ghi âm trên thiết bị bị gián đoạn hoặc chưa hợp lệ. Vui lòng bấm Nói lại và giữ 1–2 giây trước khi bấm Dừng.",
            });
            return;
          }
        }

        if (!evalLastErr && audioTryList.length === 0) {
          const minRem = Math.min(
            ...baseAudioEvalCandidates.map(
              (c) => getModelCooldownRemaining(textModelCooldownUntil, evalKeyFp, c.model) || 60
            )
          );
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                status: "RESOURCE_EXHAUSTED",
                message: "All speaking evaluation models are temporarily rate-limited.",
                details: [{ retryDelay: `${minRem}s` }],
              },
            })
          );
        }

        throw evalLastErr || new Error("Speaking audio evaluation failed");
      }

      // Text-only fallback when browser SpeechRecognition was used without recorded audio
      const textResult = await runTextEvaluation(finalSpokenText);
      res.json(textResult);
    } catch (err) {
      if (reqAbort.signal.aborted || res.writableEnded) return;
      sendGeminiError(
        res,
        err,
        "speaking/evaluate",
        "Không thể chấm phát âm lúc này. Vui lòng thử lại."
      );
    } finally {
      res.off("close", handleResClose);
    }
  });

  // Generate custom HSK 1-9 speaking practice sentences by topic
  app.post("/api/speaking/generate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const topic = String(req.body?.topic || "Giao tiếp tự nhiên").trim().slice(0, 80);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Tạo đúng 5 câu luyện nói tiếng Trung (chữ Hán giản thể) chuẩn cấp độ HSK ${level} theo chủ đề "${topic}".
Yêu cầu:
- Độ dài, từ vựng và ngữ pháp phù hợp chặt chẽ với HSK ${level} (HSK 1-3 ngắn gọn sinh hoạt; HSK 4-6 trung cấp công sở/đời sống; HSK 7-9 học thuật/chuyên sâu/thành ngữ).
- Pinyin có đầy đủ dấu thanh điệu chuẩn.
- Kèm nghĩa tiếng Việt tự nhiên và 1 mẹo phát âm/ngắt nhịp ngắn gọn bằng tiếng Việt cho mỗi câu.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hanzi: { type: Type.STRING },
                pinyin: { type: Type.STRING },
                meaning: { type: Type.STRING },
                speakingTip: { type: Type.STRING },
              },
              required: ["hanzi", "pinyin", "meaning", "speakingTip"],
            },
          },
        },
      });

      const parsed = safeParseGeminiJson(response.text, "array");
      res.json({ level, topic, items: parsed });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "speaking/generate",
        "Không thể tạo thêm câu tập nói lúc này. Vui lòng thử lại."
      );
    }
  });

  const EXPRESSIVE_PROSODY_SUFFIX =
    " Speak at a natural, crisp, standard conversational Beijing Mandarin (Putonghua) pace (normal native speed, NOT slow or dragged out) — like an engaging native tutor speaking clearly with a real student. Articulate every initial consonant, final vowel, nasal ending (-n vs -ng), and all four tones accurately with natural pitch contours, authentic tone sandhi (e.g., 你好 → ní hǎo, 一/不 tone changes), and soft neutral tones (轻声). Keep phrasing fluid with brief natural breaths at punctuation — zero sluggishness, robotic clipping, or mumbling.";

  function buildExpressiveMandarinStyle(baseStyle: string, text: string): string {
    const trimmed = text.trim();
    const hanziCount = (trimmed.match(/[\u4e00-\u9fff]/g) || []).length;
    const isQuestion = /[？?]/.test(trimmed) || /(吗|呢|吧|谁|什么|哪|怎么|为什么|多少|几)[。！!]?$/.test(trimmed);
    const isExclamation = /[！!]/.test(trimmed);
    const hasClauses = /[，,、；;。．.]/.test(trimmed) && hanziCount >= 10;

    let dynamicHint = "";
    if (hanziCount <= 2) {
      dynamicHint =
        " This is a short standalone Mandarin word or syllable: pronounce it crisply at a natural native pace with pure standard Beijing Putonghua pitch contour, clear initial consonant onset, and full vowel resonance.";
    } else if (hanziCount <= 6 && !isQuestion && !isExclamation) {
      dynamicHint =
        " This is a concise Mandarin vocabulary phrase: speak clearly at a natural conversational speed (~1.0x native pace) with accurate tones and smooth syllable flow.";
    } else if (isQuestion) {
      dynamicHint =
        " This is a spoken Mandarin question: speak smoothly at a lively natural conversational pace with warm rising intonation toward the end while preserving accurate lexical tones.";
    } else if (isExclamation) {
      dynamicHint =
        " This is an encouraging exclamation: speak warmly, brightly, and naturally at normal conversational speed with heartfelt intonation and crisp standard tones.";
    } else if (hasClauses) {
      dynamicHint =
        " This is a multi-clause Mandarin sentence or dialogue: read smoothly at a natural, fluent conversational pace (~1.0x native speed) with brief natural pauses at commas and periods (，、；。), keeping every tone crisp without dragging or slurring.";
    } else {
      dynamicHint =
        " Deliver this Mandarin sentence warmly and fluidly at a natural conversational speed (~1.0x native pace) with standard Beijing Putonghua tones.";
    }

    return `${baseStyle}${dynamicHint}`;
  }

  function buildBilingualTeacherStyle(baseStyle: string, isMale: boolean): string {
    const personaTone = isMale
      ? "friendly, engaging, natural Vietnamese-speaking male Chinese teacher"
      : "friendly, engaging, natural Vietnamese-speaking female Chinese teacher";
    return `${baseStyle} Speak smoothly and clearly at a natural, brisk conversational pace (normal ~1.0x native speaking speed, NOT slow or drawn out) as a ${personaTone} chatting live 1-on-1 with a student. Seamlessly code-switch in ONE continuous, lively voice: speak Vietnamese parts naturally at normal conversational speed, and transition smoothly into every Chinese character phrase with crisp, accurate standard Beijing Mandarin (Putonghua), natural four tones, and authentic tone sandhi. Use only brief, natural pauses around punctuation — zero sluggishness, long silences, or robotic switches.`;
  }

  function stripMarkdownForText(raw: string): string {
    return String(raw || "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:。！？，；：]|$)/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*\*/g, "")
      .replace(/__/g, "")
      .replace(/^\s*#{1,4}\s+/gm, "")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  function hasVietnameseText(text: string): boolean {
    return /[ăâđêôơưĂÂĐÊÔƠƯảạấầẩẫậắằẳẵặẻẽẹếềểễệỉĩịỏọốồổỗộớờởỡợủũụứừửữựỳỷỹỵ]/.test(text);
  }

  function buildTeacherSpokenScript(meaningVi: string, hanzi: string): string {
    let spoken = stripMarkdownForText(meaningVi)
      // Remove emojis & decorative symbols that cause awkward pauses
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
      // Drop inline ASCII pinyin glosses right after Chinese characters (keep Vietnamese text intact!)
      .replace(
        /([\u4e00-\u9fff]+[？?！!。，,]*)\s+[A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+(?:\s+[A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+){0,10}[?？!！.,。]?/g,
        (match, zhPart: string) => {
          const rest = match.slice(zhPart.length);
          // Only strip when it genuinely looks like Pinyin (has macron/caron OR sits right before "(" / punctuation)
          if (
            /[āǎēěīǐōǒūǔǖǘǚǜ]/.test(rest) ||
            /^\s+(?:[nNwWtTmMbBpPdDfFgGkKhHjJqQxXzZcCsSrRyYlL][a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]*\s*)+$/.test(rest)
          ) {
            return zhPart;
          }
          return match;
        }
      )
      // Drop parenthetical pure pinyin notes like (Nǐ hǎo)
      .replace(/\([^)]*[āǎēěīǐōǒūǔǖǘǚǜ][^)]*\)/g, "")
      // Make short Vietnamese meaning glosses flow naturally without harsh parentheses
      .replace(/\(([^()]{1,60})\)/g, ", $1,")
      .replace(/\s*,\s*,/g, ",")
      .replace(/\s+([,.;:!?，。；：！？])/g, "$1")
      .replace(/\s{2,}/g, " ")
      .trim();

    const norm = (s: string) => s.replace(/[\s，。！？、；：“”‘’（）().,!?;:'"-]/g, "");
    const zhClean = stripMarkdownForText(hanzi).trim();
    if (zhClean && norm(zhClean) && !norm(spoken).includes(norm(zhClean))) {
      // Avoid appending template placeholders like "我叫……"
      if (!/[…\.]{2,}/.test(zhClean)) {
        spoken = spoken ? `${spoken} ${zhClean}` : zhClean;
      }
    }
    return spoken.slice(0, 900);
  }

  const TTS_VOICE_MAP: Record<string, { voiceName: string; style: string }> = {
    girl_cute: {
      voiceName: "Zephyr",
      style:
        `Sweet, bright, genuinely warm young native Mandarin Chinese speaker with a soft smiling voice, charming natural rhythm, affectionate human warmth, smooth melodic intonation, and pure standard Putonghua pronunciation.${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    female_gentle: {
      voiceName: "Kore",
      style:
        `Warm, velvety, soothing young female native Beijing Mandarin teacher with gentle encouraging tenderness, graceful natural pacing, subtle breath pauses, expressive melodic inflection, and silky standard four-tone clarity.${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    male_warm: {
      voiceName: "Charon",
      style:
        `Warm, empathetic, resonant adult male native Mandarin Chinese narrator with smooth soothing baritone timbre, poised storytelling cadence, heartfelt subtle inflection, and refined standard Putonghua.${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    male_youth: {
      voiceName: "Puck",
      style:
        `Friendly, lively, relaxed young native Chinese man speaking authentic conversational standard Mandarin with gentle smiling inflection, smooth rhythmic flow, and crisp natural tones.${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    male_deep: {
      voiceName: "Fenrir",
      style:
        `Steady, serene, richly expressive mature male native Mandarin Chinese storyteller speaking clear, natural standard Putonghua with warm chest resonance, poised pacing, and noble clarity.${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    [ADAPTIVE_TEACHER_PERSONAS.mai.voice.voiceKey]: {
      voiceName: ADAPTIVE_TEACHER_PERSONAS.mai.voice.prebuiltVoiceName,
      style: `${ADAPTIVE_TEACHER_PERSONAS.mai.voice.stylePrompt}${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    [ADAPTIVE_TEACHER_PERSONAS.minh.voice.voiceKey]: {
      voiceName: ADAPTIVE_TEACHER_PERSONAS.minh.voice.prebuiltVoiceName,
      style: `${ADAPTIVE_TEACHER_PERSONAS.minh.voice.stylePrompt}${EXPRESSIVE_PROSODY_SUFFIX}`,
    },
    ...Object.fromEntries(
      HSK_TEACHERS.map((t) => [
        t.voice.voiceKey,
        {
          voiceName: t.voice.prebuiltVoiceName,
          style: `${t.voice.stylePrompt}${EXPRESSIVE_PROSODY_SUFFIX}`,
        },
      ])
    ),
  };

  function normalizeTtsAudioToWavBase64(
    rawBase64: string,
    mimeType?: string
  ): { audioBase64: string; mimeType: string } {
    const rawMime = String(mimeType || "").split(";")[0].trim().toLowerCase();
    try {
      const buf = Buffer.from(rawBase64, "base64");
      if (buf.length < 32) {
        return { audioBase64: rawBase64, mimeType: rawMime || "audio/wav" };
      }

      let sampleRate = 24000;
      let numChannels = 1;
      let bitsPerSample = 16;
      let pcmOffset = 0;
      let pcmByteLength = buf.length;

      const isRiffWave =
        buf.length >= 44 &&
        buf.toString("ascii", 0, 4) === "RIFF" &&
        buf.toString("ascii", 8, 12) === "WAVE";

      if (!isRiffWave && rawMime && !/pcm|l16|raw|wav/i.test(rawMime)) {
        // Return encoded non-PCM container (e.g. audio/mp3, audio/ogg) intact with real MIME type
        return { audioBase64: rawBase64, mimeType: rawMime };
      }

      if (isRiffWave) {
        let pos = 12;
        let foundData = false;
        while (pos + 8 <= buf.length) {
          const chunkId = buf.toString("ascii", pos, pos + 4);
          const chunkSize = buf.readUInt32LE(pos + 4);
          const payloadStart = pos + 8;
          if (chunkId === "fmt " && payloadStart + 16 <= buf.length) {
            numChannels = Math.max(1, buf.readUInt16LE(payloadStart + 2));
            sampleRate = buf.readUInt32LE(payloadStart + 4) || 24000;
            bitsPerSample = buf.readUInt16LE(payloadStart + 14) || 16;
          } else if (chunkId === "data") {
            pcmOffset = payloadStart;
            pcmByteLength = Math.min(chunkSize, buf.length - payloadStart);
            foundData = true;
            break;
          }
          pos = payloadStart + chunkSize + (chunkSize % 2);
        }
        if (!foundData) {
          pcmOffset = 44;
          pcmByteLength = buf.length - 44;
        }
      } else {
        const rateMatch = String(mimeType || "").match(/rate=(\d+)/i);
        if (rateMatch) {
          const parsedRate = Number(rateMatch[1]);
          if (Number.isFinite(parsedRate) && parsedRate >= 8000 && parsedRate <= 96000) {
            sampleRate = parsedRate;
          }
        }
      }

      if (bitsPerSample !== 16 || pcmByteLength < 4) {
        return {
          audioBase64: rawBase64,
          mimeType: isRiffWave ? "audio/wav" : rawMime || "audio/wav",
        };
      }

      const sampleCount = Math.floor(pcmByteLength / 2);
      if (sampleCount <= 0) {
        return { audioBase64: rawBase64, mimeType: "audio/wav" };
      }

      let sumSqActive = 0;
      let activeCount = 0;
      let peak = 0;

      for (let i = 0; i < sampleCount; i++) {
        const s = buf.readInt16LE(pcmOffset + i * 2) / 32768;
        const abs = Math.abs(s);
        if (abs > peak) peak = abs;
        if (abs > 0.004) {
          sumSqActive += s * s;
          activeCount++;
        }
      }

      if (peak < 0.0005) {
        return { audioBase64: rawBase64, mimeType: "audio/wav" };
      }

      const activeRms = activeCount > 0 ? Math.sqrt(sumSqActive / activeCount) : peak * 0.35;
      const targetRms = 0.165; // Warm -15.6 dBFS preserves natural prosody dynamics & presence
      let gain = activeRms > 0.0005 ? targetRms / activeRms : 1.0;
      gain = Math.min(Math.max(gain, 0.85), 4.8);

      // Gentle 35ms leading silence pad keeps crisp initial Mandarin consonants (b/p/t/k/zh/ch/sh) from clipping on mobile speakers/Bluetooth
      const leadPadSamples = Math.floor(sampleRate * 0.035);
      const tailPadSamples = Math.floor(sampleRate * 0.03);
      const totalOutSamples = leadPadSamples + sampleCount + tailPadSamples;
      const outDataBytes = totalOutSamples * 2;
      const outBuf = Buffer.alloc(44 + outDataBytes);
      outBuf.write("RIFF", 0, "ascii");
      outBuf.writeUInt32LE(36 + outDataBytes, 4);
      outBuf.write("WAVE", 8, "ascii");
      outBuf.write("fmt ", 12, "ascii");
      outBuf.writeUInt32LE(16, 16);
      outBuf.writeUInt16LE(1, 20); // PCM
      outBuf.writeUInt16LE(numChannels, 22);
      outBuf.writeUInt32LE(sampleRate, 24);
      outBuf.writeUInt32LE(sampleRate * numChannels * 2, 28);
      outBuf.writeUInt16LE(numChannels * 2, 32);
      outBuf.writeUInt16LE(16, 34);
      outBuf.write("data", 36, "ascii");
      outBuf.writeUInt32LE(outDataBytes, 40);

      const knee = 0.88;
      const ceiling = 0.96;
      const headroom = ceiling - knee;
      const fadeInSamples = Math.min(Math.floor(sampleRate * 0.008), Math.floor(sampleCount * 0.1));
      const fadeOutSamples = Math.min(Math.floor(sampleRate * 0.022), Math.floor(sampleCount * 0.16));

      for (let i = 0; i < sampleCount; i++) {
        let s = (buf.readInt16LE(pcmOffset + i * 2) / 32768) * gain;
        const abs = Math.abs(s);
        if (abs > knee) {
          const excess = (abs - knee) / headroom;
          const limited = knee + headroom * Math.tanh(excess);
          s = s >= 0 ? limited : -limited;
        }
        if (fadeInSamples > 0 && i < fadeInSamples) {
          const t = i / fadeInSamples;
          s *= 0.5 - 0.5 * Math.cos(Math.PI * t);
        } else if (fadeOutSamples > 0 && i >= sampleCount - fadeOutSamples) {
          const t = (sampleCount - 1 - i) / fadeOutSamples;
          s *= 0.5 - 0.5 * Math.cos(Math.PI * t);
        }
        const intVal = Math.max(-32767, Math.min(32767, Math.round(s * 32767)));
        outBuf.writeInt16LE(intVal, 44 + (leadPadSamples + i) * 2);
      }

      return { audioBase64: outBuf.toString("base64"), mimeType: "audio/wav" };
    } catch {
      return { audioBase64: rawBase64, mimeType: rawMime || "audio/wav" };
    }
  }

  function splitMandarinTextForTts(text: string, maxLen = 170): string[] {
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) return [];
    if (cleaned.length <= maxLen) return [cleaned];

    const parts = cleaned
      .split(/([。！？!?；;\n]+)/)
      .reduce<string[]>((acc, cur, idx, arr) => {
        if (idx % 2 === 0) {
          const punct = arr[idx + 1] || "";
          const combined = `${cur}${punct}`.trim();
          if (combined) acc.push(combined);
        }
        return acc;
      }, []);

    const chunks: string[] = [];
    let current = "";
    const pushPiece = (piece: string) => {
      if (piece.length <= maxLen) {
        if (!current) {
          current = piece;
        } else if (current.length + piece.length + 1 <= maxLen) {
          current = `${current} ${piece}`;
        } else {
          chunks.push(current);
          current = piece;
        }
        return;
      }
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < piece.length; i += maxLen) {
        chunks.push(piece.slice(i, i + maxLen));
      }
    };

    for (const part of parts.length > 0 ? parts : [cleaned]) {
      pushPiece(part);
    }
    if (current) chunks.push(current);
    return chunks.filter(Boolean).slice(0, 10);
  }

  async function fetchFallbackMandarinTtsAudio(
    text: string
  ): Promise<{ audioBase64: string; mimeType: string; fallbackUsed: boolean } | null> {
    const cleanText = text.trim();
    if (!cleanText) return null;

    const fallbackCacheKey = `fallback_zh::${cleanText}`;
    if (ttsCache.has(fallbackCacheKey)) {
      const cachedVal = ttsCache.get(fallbackCacheKey)!;
      try {
        const parsed = JSON.parse(cachedVal) as {
          audioBase64: string;
          mimeType: string;
        };
        if (parsed?.audioBase64) {
          return { ...parsed, fallbackUsed: true };
        }
      } catch {
        // ignore bad cache entry
      }
    }

    const chunks = splitMandarinTextForTts(cleanText, 170);
    if (chunks.length === 0) return null;

    const audioBuffers: Buffer[] = [];
    for (const chunk of chunks) {
      let chunkBuf: Buffer | null = null;
      const candidateUrls = [
        `https://translate.google.com/translate_tts?ie=UTF-8&tl=zh-CN&client=tw-ob&q=${encodeURIComponent(chunk)}`,
        `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(chunk)}&le=zh`,
      ];

      for (const targetUrl of candidateUrls) {
        try {
          const upstream = await fetch(targetUrl, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
              Accept: "audio/mpeg, audio/*;q=0.9, */*;q=0.5",
              Referer: targetUrl.includes("translate.google.com")
                ? "https://translate.google.com/"
                : "https://dict.youdao.com/",
            },
            signal: AbortSignal.timeout(6500),
          });
          if (!upstream.ok) continue;
          const contentType = String(upstream.headers.get("content-type") || "").toLowerCase();
          if (contentType && !contentType.includes("audio") && !contentType.includes("octet-stream")) {
            continue;
          }
          const arrBuf = await upstream.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          if (buf.length >= 256) {
            chunkBuf = buf;
            break;
          }
        } catch {
          // Try next Mandarin TTS mirror
        }
      }

      if (!chunkBuf) {
        return null;
      }
      audioBuffers.push(chunkBuf);
    }

    const combined = Buffer.concat(audioBuffers);
    if (combined.length < 256) return null;

    const payload = {
      audioBase64: combined.toString("base64"),
      mimeType: "audio/mpeg",
    };

    if (ttsCache.size >= 500) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(fallbackCacheKey, JSON.stringify(payload));

    return { ...payload, fallbackUsed: true };
  }

  function splitBilingualSegmentsForTts(
    text: string
  ): Array<{ lang: "vi" | "zh-CN"; text: string }> {
    const cleaned = stripMarkdownForText(text).replace(/\s+/g, " ").trim();
    if (!cleaned) return [];

    // Split text into contiguous Hanzi vs non-Hanzi (Vietnamese) runs
    const rawParts = cleaned.match(/[\u4e00-\u9fff\u3400-\u4dbf]+|[^\u4e00-\u9fff\u3400-\u4dbf]+/g) || [];
    const merged: Array<{ lang: "vi" | "zh-CN"; text: string }> = [];

    for (const part of rawParts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const isZh = /[\u4e00-\u9fff\u3400-\u4dbf]/.test(trimmed);
      const hasLettersOrDigits = /[\p{L}\p{N}]/u.test(trimmed);
      if (!hasLettersOrDigits) {
        // Attach standalone punctuation to previous segment if present
        if (merged.length > 0) {
          merged[merged.length - 1].text = `${merged[merged.length - 1].text}${trimmed}`;
        }
        continue;
      }
      const lang: "vi" | "zh-CN" = isZh ? "zh-CN" : "vi";
      const prev = merged[merged.length - 1];
      if (prev && prev.lang === lang && prev.text.length + trimmed.length + 1 <= 170) {
        prev.text = `${prev.text} ${trimmed}`.trim();
      } else {
        // Chunk overly long segments cleanly at spaces/punctuation (<= 170 chars)
        let remaining = trimmed;
        while (remaining.length > 170) {
          let cut = remaining.lastIndexOf(" ", 165);
          if (cut < 60) cut = remaining.lastIndexOf(",", 165);
          if (cut < 60) cut = 165;
          merged.push({ lang, text: remaining.slice(0, cut).trim() });
          remaining = remaining.slice(cut).trim();
        }
        if (remaining) merged.push({ lang, text: remaining });
      }
    }

    return merged.filter((s) => /[\p{L}\p{N}]/u.test(s.text)).slice(0, 14);
  }

  async function fetchFallbackBilingualTtsAudio(
    text: string
  ): Promise<{ audioBase64: string; mimeType: string; fallbackUsed: boolean } | null> {
    const cleanText = stripMarkdownForText(text);
    if (!cleanText) return null;

    const fallbackCacheKey = `fallback_bi::${cleanText}`;
    if (ttsCache.has(fallbackCacheKey)) {
      const cachedVal = ttsCache.get(fallbackCacheKey)!;
      try {
        const parsed = JSON.parse(cachedVal) as { audioBase64: string; mimeType: string };
        if (parsed?.audioBase64) {
          return { ...parsed, fallbackUsed: true };
        }
      } catch {
        // ignore bad cache entry
      }
    }

    const segments = splitBilingualSegmentsForTts(cleanText);
    if (segments.length === 0) return null;

    const fetchOne = async (seg: { lang: "vi" | "zh-CN"; text: string }): Promise<Buffer | null> => {
      const urls =
        seg.lang === "zh-CN"
          ? [
              `https://translate.google.com/translate_tts?ie=UTF-8&tl=zh-CN&client=tw-ob&q=${encodeURIComponent(seg.text)}`,
              `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(seg.text)}&le=zh`,
            ]
          : [
              `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(seg.text)}`,
            ];

      for (const url of urls) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const resp = await fetch(url, {
            method: "GET",
            headers: {
              "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
              Accept: "audio/mpeg,audio/*,*/*",
            },
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (!resp.ok) continue;
          const arrBuf = await resp.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          if (buf.length > 256) return buf;
        } catch {
          // try next url
        }
      }
      return null;
    };

    const buffers = await Promise.all(segments.map(fetchOne));
    const valid = buffers.filter((b): b is Buffer => Boolean(b && b.length > 256));
    if (valid.length === 0) return null;

    const combined = Buffer.concat(valid);
    if (combined.length < 256) return null;

    const payload = {
      audioBase64: combined.toString("base64"),
      mimeType: "audio/mpeg",
    };

    if (ttsCache.size >= 500) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(fallbackCacheKey, JSON.stringify(payload));
    return { ...payload, fallbackUsed: true };
  }

  // Multi-voice Mandarin & seamless bilingual TTS via Gemini 3.8 TTS
  app.post("/api/speech/tts", async (req, res) => {
    const rawInputText = String(req.body?.text || "").trim().slice(0, 1200);
    const cleanText = stripMarkdownForText(rawInputText);
    if (!cleanText) {
      res.status(400).json({ error: "Thiếu nội dung chữ Hán để đọc." });
      return;
    }

    const rawVoiceId = String(req.body?.voiceId || "girl_cute").trim();
    const rawMode = String(req.body?.mode || "").trim().toLowerCase();
    const isBilingual =
      rawMode === "bilingual" || (rawMode !== "zh" && hasVietnameseText(cleanText));
    const strictVoice = Boolean(req.body?.strictVoice) || rawVoiceId.startsWith("teacher_");
    const voiceConfig = TTS_VOICE_MAP[rawVoiceId] || TTS_VOICE_MAP.girl_cute;
    const isMaleVoice =
      rawVoiceId.includes("male") ||
      rawVoiceId.includes("minh") ||
      voiceConfig.voiceName === "Charon" ||
      voiceConfig.voiceName === "Puck" ||
      voiceConfig.voiceName === "Fenrir" ||
      voiceConfig.voiceName === "Orus";
    const dynamicStyle = isBilingual
      ? buildBilingualTeacherStyle(voiceConfig.style, isMaleVoice)
      : buildExpressiveMandarinStyle(voiceConfig.style, cleanText);
    const cacheKey = `tts_v6::${isBilingual ? "bi" : "zh"}::${rawVoiceId}::${cleanText}`;

    if (ttsCache.has(cacheKey)) {
      const cachedVal = ttsCache.get(cacheKey)!;
      try {
        const parsedCache = JSON.parse(cachedVal) as {
          audioBase64: string;
          mimeType: string;
          source?: string;
        };
        res.json({ ...parsedCache, source: parsedCache.source || "ai" });
      } catch {
        res.json({ audioBase64: cachedVal, mimeType: "audio/wav", source: "ai" });
      }
      return;
    }

    const aiDefault = getAiClient();
    const aiV1Beta = getAiClient("v1beta");
    const tryServerFallback = async (): Promise<boolean> => {
      const fb = isBilingual
        ? await fetchFallbackBilingualTtsAudio(cleanText)
        : await fetchFallbackMandarinTtsAudio(cleanText);
      if (fb) {
        res.json({ ...fb, source: "fallback" });
        return true;
      }
      return false;
    };

    if (!aiDefault) {
      if (await tryServerFallback()) return;
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ.",
        code: "API_KEY_ERROR",
      });
      return;
    }

    const keyFp = getApiKeyFingerprint();
    const now = Date.now();
    const isModelInCooldown = (model: string): number => {
      const entry = ttsModelCooldownUntil.get(`${keyFp}:${model}`);
      if (!entry) return 0;
      if (now >= entry.untilMs) {
        ttsModelCooldownUntil.delete(`${keyFp}:${model}`);
        return 0;
      }
      return Math.max(1, Math.ceil((entry.untilMs - now) / 1000));
    };

    const setModelCooldown = (model: string, retrySeconds: number) => {
      const clamped = Math.min(Math.max(retrySeconds, 30), 86400);
      ttsModelCooldownUntil.set(`${keyFp}:${model}`, {
        untilMs: Date.now() + clamped * 1000,
        retryAfterSeconds: clamped,
      });
    };

    // Always prefer flagship expressive TTS model first for clearest, most accurate Putonghua pronunciation;
    // fall back to lite model only if flagship is unavailable or cooling down.
    const candidateModels = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];
    const activeModels = candidateModels.filter((m) => isModelInCooldown(m) === 0);

    if (activeModels.length === 0) {
      if (await tryServerFallback()) return;
      const minRemaining = Math.min(
        ...candidateModels.map((m) => isModelInCooldown(m) || 300)
      );
      res.setHeader("Retry-After", String(minRemaining));
      res.status(429).json({
        error:
          "Hạn mức giọng đọc AI tạm thời đã hết. Hệ thống sẽ dùng giọng cố định của thiết bị để tránh đổi giọng.",
        code: "QUOTA_EXHAUSTED",
        retryAfterSeconds: minRemaining,
      });
      return;
    }

    const generateAudio = async (): Promise<string> => {
      let lastErr: unknown = null;
      let sawTimeout = false;
      const audioAi = aiV1Beta || aiDefault;
      // Allow enough headroom for high-accuracy expressive articulation without stalling into HTTP 502/504
      const perAttemptMs = 6500;

      // Primary path: Gemini 3.8 TTS via v1beta Interactions API
      for (const model of activeModels) {
        try {
          const speechEntry = isBilingual
            ? { voice: voiceConfig.voiceName }
            : { language: "zh-CN", voice: voiceConfig.voiceName };
          const interaction = await Promise.race([
            audioAi.interactions.create({
              model,
              input: [
                {
                  type: "text",
                  text: cleanText,
                  annotations: [
                    {
                      type: "speech_metadata",
                      style: dynamicStyle,
                    },
                  ],
                },
              ],
              response_format: { type: "audio" },
              generation_config: {
                speech_config: [speechEntry],
              },
              store: false,
            } as Parameters<typeof audioAi.interactions.create>[0]),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("TTS interaction timed out")), perAttemptMs)
            ),
          ]);

          const outputAudio = (
            interaction as { output_audio?: { data?: string; mime_type?: string } }
          ).output_audio;

          if (outputAudio?.data) {
            const normalized = normalizeTtsAudioToWavBase64(
              outputAudio.data,
              outputAudio.mime_type || "audio/wav"
            );
            return JSON.stringify(normalized);
          }
          throw new Error("Empty TTS output_audio payload");
        } catch (err) {
          lastErr = err;
          if (err instanceof Error && /timed out/i.test(err.message)) {
            sawTimeout = true;
            // Short cooldown so repeated turns don't wait 4.5s every time when upstream TTS is rate-limiting/stalling
            setModelCooldown(model, 120);
            console.warn(`[TTS] ${model} timed out after ${perAttemptMs}ms (cooling down 120s).`);
            continue;
          }
          const parsed = parseGeminiApiError(err, "Không thể tạo giọng đọc AI lúc này.");
          if (parsed.code === "API_KEY_ERROR") {
            throw err;
          }
          if (parsed.code === "QUOTA_EXHAUSTED") {
            setModelCooldown(model, parsed.retryAfterSeconds);
            console.warn(
              `[TTS] Model ${model} quota exhausted (429). Cooldown ${parsed.retryAfterSeconds}s.`
            );
            continue;
          }
          console.warn(`[TTS] Interactions API fallback for ${model}:`, parsed.code);
        }
      }

      // Skip slow secondary generateContent retry if we already spent time waiting on timeouts (prevents HTTP 502)
      if (!sawTimeout && activeModels.some((m) => isModelInCooldown(m) === 0)) {
        const fastModel = activeModels.find((m) => isModelInCooldown(m) === 0)!;
        try {
          const response = await Promise.race([
            audioAi.models.generateContent({
              model: fastModel,
              contents: [
                {
                  role: "user",
                  parts: [{ text: cleanText }],
                },
              ],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: voiceConfig.voiceName },
                  },
                },
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("TTS generation timed out")), 7500)
            ),
          ]);
          const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inlineData?.data) {
            const normalized = normalizeTtsAudioToWavBase64(
              inlineData.data,
              inlineData.mimeType
            );
            return JSON.stringify(normalized);
          }
          throw new Error("Empty TTS audio payload");
        } catch (err) {
          lastErr = err;
          const parsed = parseGeminiApiError(err, "Không thể tạo giọng đọc AI lúc này.");
          if (parsed.code === "API_KEY_ERROR") {
            throw err;
          }
          if (parsed.code === "QUOTA_EXHAUSTED") {
            setModelCooldown(fastModel, parsed.retryAfterSeconds);
          }
        }
      }

      throw lastErr || new Error("TTS generation failed");
    };

    try {
      let pending = ttsInFlight.get(cacheKey);
      if (!pending) {
        pending = generateAudio().finally(() => {
          ttsInFlight.delete(cacheKey);
        });
        ttsInFlight.set(cacheKey, pending);
      }

      const serializedResult = await pending;

      if (ttsCache.size >= 500) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, serializedResult);

      const parsedResult = JSON.parse(serializedResult) as {
        audioBase64: string;
        mimeType: string;
      };
      res.json({ ...parsedResult, source: "ai" });
    } catch (err) {
      if (await tryServerFallback()) return;
      void strictVoice;

      const parsed = parseGeminiApiError(
        err,
        "Không thể tạo giọng đọc AI lúc này."
      );
      if (parsed.httpStatus === 429) {
        res.setHeader("Retry-After", String(parsed.retryAfterSeconds));
        res.status(429).json({
          error:
            "Hạn mức giọng đọc Gemini AI (Free Tier) tạm thời đã hết. Hệ thống đã chuyển sang giọng đọc trình duyệt; bạn có thể nâng cấp hoặc chọn khóa API có thanh toán trong Settings > Secrets để tăng hạn mức.",
          code: "QUOTA_EXHAUSTED",
          retryAfterSeconds: parsed.retryAfterSeconds,
        });
        return;
      }
      if (parsed.httpStatus === 403) {
        res.status(403).json({
          error: parsed.userMessageVi,
          code: parsed.code,
        });
        return;
      }
      console.error("[TTS] Error generating TTS audio:", err);
      res.status(parsed.httpStatus).json({
        error: parsed.userMessageVi,
        code: parsed.code,
      });
    }
  });

  // Translate an entire paragraph (Chinese -> Vietnamese or Vietnamese -> Chinese) with sentence breakdown & key vocab
  app.post("/api/translate/paragraph", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const rawText = String(req.body?.text || "").trim().slice(0, 2000);
    const direction =
      req.body?.direction === "vi_to_zh" ? "vi_to_zh" : "zh_to_vi";

    if (!rawText) {
      res.status(400).json({ error: "Vui lòng nhập đoạn văn cần dịch." });
      return;
    }

    if (direction === "zh_to_vi" && !/[\u4e00-\u9fff\u3400-\u4dbf]/.test(rawText)) {
      res.status(400).json({
        error: "Vui lòng nhập đoạn văn có chứa chữ Hán để dịch sang tiếng Việt (hoặc đổi sang chiều Việt → Trung).",
      });
      return;
    }

    const cacheKey = `${direction}|${rawText}`;
    if (paragraphTranslateCache.has(cacheKey)) {
      res.json(paragraphTranslateCache.get(cacheKey));
      return;
    }

    const prompt =
      direction === "zh_to_vi"
        ? `Dịch toàn bộ đoạn văn tiếng Trung sau sang tiếng Việt tự nhiên, mạch lạc và sát nghĩa ngữ cảnh, đồng thời giữ nguyên cấu trúc chia câu theo đoạn văn gốc:
"""
${rawText}
"""
Yêu cầu trả về JSON đầy đủ gồm:
- direction: "zh_to_vi"
- sourceText: nguyên văn đoạn văn tiếng Trung (chữ Hán giản thể)
- translatedText: bản dịch đầy đủ cả đoạn bằng tiếng Việt tự nhiên, trôi chảy
- fullPinyin: phiên âm Pinyin đầy đủ thanh điệu cho toàn bộ đoạn văn
- summaryVi: tóm tắt ngắn gọn nội dung chính & sắc thái ngữ cảnh của đoạn văn bằng tiếng Việt (1-2 câu)
- sentences: mảng tách từng câu trong đoạn (hanzi, pinyin đầy đủ dấu thanh, meaning tiếng Việt tương ứng)
- keyVocabulary: 4-8 từ/cụm từ hoặc thành ngữ quan trọng trong đoạn (hanzi, pinyin, sinoVietnamese, meaning, hskLevel ví dụ "HSK 1".."HSK 9" hoặc "Mở rộng")`
        : `Dịch toàn bộ đoạn văn tiếng Việt sau sang tiếng Trung (chữ Hán giản thể) tự nhiên, đúng ngữ pháp bản ngữ và văn phong phù hợp:
"""
${rawText}
"""
Yêu cầu trả về JSON đầy đủ gồm:
- direction: "vi_to_zh"
- sourceText: nguyên văn tiếng Việt
- translatedText: bản dịch đầy đủ cả đoạn sang tiếng Trung giản thể
- fullPinyin: phiên âm Pinyin đầy đủ thanh điệu cho bản dịch tiếng Trung
- summaryVi: ghi chú ngắn gọn bằng tiếng Việt về cấu trúc câu hoặc từ vựng hay dùng trong bản dịch (1-2 câu)
- sentences: mảng tách từng câu tương ứng (hanzi tiếng Trung giản thể, pinyin đầy đủ dấu thanh, meaning tiếng Việt tương ứng)
- keyVocabulary: 4-8 từ/cụm từ trọng tâm đã dùng trong bản dịch tiếng Trung (hanzi, pinyin, sinoVietnamese, meaning, hskLevel ví dụ "HSK 1".."HSK 9" hoặc "Mở rộng")`;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "Bạn là dịch giả song ngữ Trung - Việt và giảng viên HSK 3.0 chuyên nghiệp. Luôn trả về JSON chuẩn xác, Pinyin đầy đủ thanh điệu, âm Hán Việt chính xác và tiếng Việt tự nhiên.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              direction: { type: Type.STRING, description: "zh_to_vi | vi_to_zh" },
              sourceText: { type: Type.STRING },
              translatedText: { type: Type.STRING },
              fullPinyin: { type: Type.STRING },
              summaryVi: { type: Type.STRING },
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "meaning"],
                },
              },
              keyVocabulary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    sinoVietnamese: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    hskLevel: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "sinoVietnamese", "meaning", "hskLevel"],
                },
              },
            },
            required: [
              "direction",
              "sourceText",
              "translatedText",
              "fullPinyin",
              "summaryVi",
              "sentences",
              "keyVocabulary",
            ],
          },
        },
      });

      const parsed = safeParseGeminiJson(response.text, "object");
      if (paragraphTranslateCache.size >= 150) {
        const firstKey = paragraphTranslateCache.keys().next().value;
        if (firstKey) paragraphTranslateCache.delete(firstKey);
      }
      paragraphTranslateCache.set(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "translate/paragraph",
        "Không thể dịch đoạn văn lúc này. Vui lòng thử lại sau."
      );
    }
  });

  // Evaluate learner's Vietnamese translation of an HSK reading passage
  app.post("/api/reading/evaluate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const sourceHanzi = String(req.body?.sourceHanzi || "").trim().slice(0, 2000);
    const referenceMeaning = String(req.body?.referenceMeaning || "").trim().slice(0, 2000);
    const userTranslationVi = String(req.body?.userTranslationVi || "").trim().slice(0, 2000);

    if (!sourceHanzi || !userTranslationVi) {
      res.status(400).json({
        error: "Vui lòng nhập bản dịch tiếng Việt của bạn trước khi chấm.",
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `Cấp độ HSK ${level}
Đoạn văn tiếng Trung gốc:
"${sourceHanzi}"

Bản dịch tham khảo chuẩn:
"${referenceMeaning}"

Bản dịch tiếng Việt của học viên:
"${userTranslationVi}"`,
        config: {
          systemInstruction:
            "Bạn là giảng viên dịch thuật Trung - Việt. Chấm độ chính xác ý nghĩa (0-100) của bản dịch tiếng Việt so với đoạn tiếng Trung gốc (chấp nhận cách diễn đạt đồng nghĩa tự nhiên, chỉ trừ điểm nếu dịch sai nghĩa, thiếu ý chính hoặc hiểu nhầm cấu trúc). Đặt status: excellent (>=85), good (60-84), needs_practice (<60). Nhận xét ngắn gọn 1-2 câu bằng tiếng Việt, liệt kê tối đa 3 điểm dịch thiếu/nhầm (mảng rỗng nếu tốt), và gợi ý 1 bản dịch tiếng Việt trau chuốt.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              accuracyScore: { type: Type.INTEGER },
              status: { type: Type.STRING, description: "excellent | good | needs_practice" },
              feedbackVi: { type: Type.STRING },
              missedPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              improvedTranslationVi: { type: Type.STRING },
            },
            required: [
              "accuracyScore",
              "status",
              "feedbackVi",
              "missedPoints",
              "improvedTranslationVi",
            ],
          },
        },
      });

      res.json(safeParseGeminiJson(response.text, "object"));
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "reading/evaluate",
        "Không thể chấm bản dịch đoạn văn lúc này. Vui lòng thử lại."
      );
    }
  });

  // Evaluate learner's Simplified Chinese writing from a Vietnamese reading passage
  app.post("/api/reading/evaluate-hanzi", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const sourceMeaningVi = String(req.body?.sourceMeaningVi || "").trim().slice(0, 2000);
    const referenceHanzi = String(req.body?.referenceHanzi || "").trim().slice(0, 2000);
    const userHanzi = String(req.body?.userHanzi || "").trim().slice(0, 2000);

    if (!sourceMeaningVi || !userHanzi) {
      res.status(400).json({
        error: "Vui lòng nhập đoạn chữ Hán của bạn trước khi chấm.",
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: `Cấp độ HSK ${level}
Đoạn văn tiếng Việt gốc cần viết sang chữ Hán:
"${sourceMeaningVi}"

Đoạn chữ Hán tham khảo chuẩn:
"${referenceHanzi}"

Đoạn chữ Hán học viên viết:
"${userHanzi}"`,
        config: {
          systemInstruction:
            "Bạn là giảng viên tiếng Trung HSK 3.0 cho người Việt. Hãy chấm độ chính xác (0-100) của phần chữ Hán giản thể mà học viên viết tương ứng với đoạn tiếng Việt gốc (chấp nhận các cách diễn đạt đồng nghĩa tự nhiên bằng tiếng Trung, chỉ trừ điểm khi sai chữ Hán, thiếu ý, sai trật tự từ, sai ngữ pháp hoặc sai lượng từ). Đặt status: excellent (>=85), good (60-84), needs_practice (<60). Nhận xét ngắn gọn 1-2 câu bằng tiếng Việt, liệt kê tối đa 4 lỗi cụ thể (mảng rỗng nếu tốt), kèm câu/đoạn chữ Hán chuẩn đề xuất và Pinyin đầy đủ thanh điệu.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              accuracyScore: { type: Type.INTEGER },
              status: { type: Type.STRING, description: "excellent | good | needs_practice" },
              feedbackVi: { type: Type.STRING },
              errorDetails: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctedHanzi: { type: Type.STRING },
              correctedPinyin: { type: Type.STRING },
            },
            required: [
              "accuracyScore",
              "status",
              "feedbackVi",
              "errorDetails",
              "correctedHanzi",
              "correctedPinyin",
            ],
          },
        },
      });

      res.json(safeParseGeminiJson(response.text, "object"));
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "reading/evaluate-hanzi",
        "Không thể chấm phần viết chữ Hán lúc này. Vui lòng thử lại."
      );
    }
  });

  // Generate a new HSK 1-9 reading passage with full Vietnamese translation & breakdown
  app.post("/api/reading/generate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const topic = String(req.body?.topic || "Đời sống & văn hóa").trim().slice(0, 100);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Tạo 1 đoạn văn luyện đọc & dịch nghĩa tiếng Trung (chữ Hán giản thể) chuẩn cấp độ HSK ${level} (chuẩn HSK 3.0 mới) về chủ đề "${topic}".
Yêu cầu độ dài & độ khó phù hợp chặt chẽ HSK ${level}:
- HSK 1–2: 3–4 câu đơn giản (60–95 chữ Hán), từ vựng sinh hoạt cơ bản.
- HSK 3–4: 4–5 câu mạch lạc (95–150 chữ Hán), có liên từ và cấu trúc trung cấp.
- HSK 5–6: 4–5 câu văn phong báo chí/xã hội/trải nghiệm (140–200 chữ Hán), có thành ngữ hoặc ngữ pháp nâng cao.
- HSK 7–9: 4–5 câu học thuật, nghị luận, văn hóa hoặc chuyên sâu (170–240 chữ Hán), văn phong tinh tế chuẩn cao cấp.
Trả về JSON gồm tiêu đề tiếng Việt ngắn (title), chủ đề (topic), nguyên văn đoạn văn (hanzi), pinyin toàn đoạn (pinyin), bản dịch tiếng Việt tự nhiên (meaning), tách từng câu (sentences), và 4-6 từ vựng trọng tâm (keyVocabulary kèm âm Hán Việt và cấp HSK).`,
        config: {
          systemInstruction:
            "Bạn là chuyên gia biên soạn giáo trình đọc hiểu HSK 3.0 (cấp 1 đến 9) cho người Việt. Đảm bảo đoạn văn tự nhiên, chuẩn chữ giản thể, Pinyin đầy đủ thanh điệu và bản dịch tiếng Việt hay, chính xác.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              topic: { type: Type.STRING },
              hanzi: { type: Type.STRING },
              pinyin: { type: Type.STRING },
              meaning: { type: Type.STRING },
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "meaning"],
                },
              },
              keyVocabulary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    sinoVietnamese: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    hskLevel: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "sinoVietnamese", "meaning", "hskLevel"],
                },
              },
            },
            required: [
              "title",
              "topic",
              "hanzi",
              "pinyin",
              "meaning",
              "sentences",
              "keyVocabulary",
            ],
          },
        },
      });

      const passage = safeParseGeminiJson(response.text, "object");
      res.json({ level, passage });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "reading/generate",
        "Không thể tạo đoạn văn HSK mới lúc này. Vui lòng thử lại."
      );
    }
  });

  // Generate a new 2+ minute HSK 1-9 listening passage with comprehension questions
  app.post("/api/listening/generate", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const topic = String(req.body?.topic || "Đời sống & giao tiếp").trim().slice(0, 100);
    const format = req.body?.format === "dialogue" ? "dialogue" : "monologue";

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Tạo 1 bài luyện nghe tiếng Trung (chữ Hán giản thể) chuẩn cấp độ HSK ${level} (HSK 3.0), hình thức ${
          format === "dialogue"
            ? "đối thoại 2 người (1 nam, 1 nữ)"
            : "độc thoại / bài thuyết trình"
        } về chủ đề "${topic}".
YÊU CẦU ĐỘ DÀI BẮT BUỘC (ÍT NHẤT 2 PHÚT NGHE):
- Phải gồm từ 18 đến 22 câu liên tiếp, tổng độ dài từ 520 đến 650 chữ Hán (không tính dấu câu) để thời lượng đọc chuẩn đạt ít nhất 2 phút 20 giây trở lên.
- Từ vựng, ngữ pháp và độ dài mỗi câu phù hợp chuẩn HSK ${level}.
- Nếu là đối thoại, ghi rõ speaker (tên tiếng Việt ngắn) và speakerGender ("female" hoặc "male") luân phiên tự nhiên.
- Pinyin có đầy đủ thanh điệu chuẩn, meaning tiếng Việt tự nhiên cho từng câu.
- Kèm 5-6 từ vựng trọng tâm (keyVocabulary) và đúng 5 câu hỏi trắc nghiệm nghe hiểu (questions), mỗi câu 4 lựa chọn bằng tiếng Việt, ghi rõ correctIndex (0..3), explanationVi và relatedSentenceIndex (0-based).`,
        config: {
          systemInstruction:
            "Bạn là chuyên gia biên soạn đề thi nghe hiểu HSK 3.0 (cấp 1 đến 9) cho người Việt. BẮT BUỘC đủ 18-22 câu (tổng 520-650 chữ Hán) để bài nghe dài tối thiểu 2 phút. Đảm bảo JSON hợp lệ, Pinyin đầy đủ thanh điệu và câu hỏi nghe hiểu bám sát nội dung bài.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              topic: { type: Type.STRING },
              summaryVi: { type: Type.STRING },
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    speakerGender: { type: Type.STRING, description: "female | male" },
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "meaning"],
                },
              },
              keyVocabulary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    sinoVietnamese: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    hskLevel: { type: Type.STRING },
                  },
                  required: ["hanzi", "pinyin", "sinoVietnamese", "meaning", "hskLevel"],
                },
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionVi: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanationVi: { type: Type.STRING },
                    relatedSentenceIndex: { type: Type.INTEGER },
                  },
                  required: [
                    "questionVi",
                    "options",
                    "correctIndex",
                    "explanationVi",
                    "relatedSentenceIndex",
                  ],
                },
              },
            },
            required: [
              "title",
              "topic",
              "summaryVi",
              "sentences",
              "keyVocabulary",
              "questions",
            ],
          },
        },
      });

      const passage = safeParseGeminiJson(response.text, "object");
      res.json({ level, format, passage });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "listening/generate",
        "Không thể tạo bài luyện nghe mới lúc này. Vui lòng thử lại."
      );
    }
  });

  // AI Smart Review: recommend top 5 priority vocabulary words based on drillCorrect & drillTotal history
  app.post("/api/vocabulary/smart-review", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
      });
      return;
    }

    const level = Math.min(9, Math.max(1, Number(req.body?.level || 1)));
    const drillCorrect = Math.max(0, Number(req.body?.drillCorrect || 0));
    const drillTotal = Math.max(0, Number(req.body?.drillTotal || 0));
    const masteredCount = Math.max(0, Number(req.body?.masteredCount || 0));
    const totalWordsInLevel = Math.max(0, Number(req.body?.totalWordsInLevel || 0));

    interface CandidateWordInput {
      id: string;
      hanzi: string;
      pinyin: string;
      meaning: string;
      partOfSpeech?: string;
      strokesCount?: number;
      isMastered?: boolean;
      drillCorrect?: number;
      drillTotal?: number;
      wrongCount?: number;
      modesWrong?: string[];
    }

    const rawCandidates = Array.isArray(req.body?.candidateWords)
      ? (req.body.candidateWords as CandidateWordInput[])
      : [];
    const candidateWords = rawCandidates
      .filter((w) => w && typeof w.id === "string" && typeof w.hanzi === "string")
      .slice(0, 50);

    if (candidateWords.length === 0) {
      res.status(400).json({ error: "Không có danh sách từ vựng ứng viên để đề xuất ôn tập." });
      return;
    }

    const accuracyPct = drillTotal > 0 ? Math.round((drillCorrect / drillTotal) * 100) : 0;
    const totalMistakes = Math.max(0, drillTotal - drillCorrect);

    const candidateLines = candidateWords
      .map((w) => {
        const wc = Number(w.wrongCount || 0);
        const dt = Number(w.drillTotal || 0);
        const dc = Number(w.drillCorrect || 0);
        const modes = Array.isArray(w.modesWrong) && w.modesWrong.length > 0
          ? ` | dạng sai: ${w.modesWrong.join(",")}`
          : "";
        return `- id="${w.id}" | ${w.hanzi} (${w.pinyin}) | nghĩa: "${w.meaning}" | ${w.partOfSpeech || "Từ"} | ${w.strokesCount || "?"} nét | ${w.isMastered ? "đã thuộc" : "chưa thuộc"} | drill: ${dc}/${dt} (sai ${wc})${modes}`;
      })
      .join("\n");

    const promptText = `Học viên đang học từ vựng HSK ${level}.
Dữ liệu lịch sử bài tập Tự điền (Fill Drill):
- drillCorrect = ${drillCorrect}
- drillTotal = ${drillTotal}
- Tổng số lần làm sai = ${totalMistakes}
- Tỷ lệ chính xác tổng thể = ${drillTotal > 0 ? `${accuracyPct}%` : "chưa có lượt làm bài (0/0)"}
- Tiến độ từ vựng HSK ${level}: đã thuộc ${masteredCount}/${totalWordsInLevel} từ.

Danh sách từ vựng ứng viên HSK ${level} (chỉ được chọn wordId từ danh sách này):
${candidateLines}

Yêu cầu:
1. Phân tích ngắn gọn (1-2 câu tiếng Việt) dựa trực tiếp trên số liệu drillCorrect (${drillCorrect}) và drillTotal (${drillTotal}) cùng các từ có lỗi sai (nếu có) để chỉ ra điểm cần ưu tiên ôn tập.
2. Chọn ĐÚNG ${Math.min(5, candidateWords.length)} từ vựng (wordId phải khớp chính xác 100% với id trong danh sách) có độ ưu tiên cao nhất để ôn tập ngay:
   - Nếu có các từ bị sai (sai > 0 hoặc tỷ lệ drillCorrect/drillTotal thấp), BẮT BUỘC ưu tiên chọn những từ đó trước.
   - Nếu số từ có lịch sử sai < 5 (hoặc drillTotal = 0), hãy kết hợp với số liệu drillCorrect/drillTotal hiện tại để chọn thêm các từ chưa thuộc dễ nhầm thanh điệu, dễ nhầm âm đầu/vần, hoặc chữ nhiều nét khó nhớ nhất cho người Việt trong cấp HSK ${level}.
   - Với mỗi từ, viết lý do ưu tiên ngắn gọn (reasonVi) và 1 mẹo ghi nhớ/phân biệt cụ thể (studyTipVi).`;

    const smartReviewSchema = {
      type: Type.OBJECT,
      properties: {
        summaryVi: {
          type: Type.STRING,
          description: "Nhận xét ngắn gọn 1-2 câu bằng tiếng Việt dựa trên dữ liệu drillCorrect và drillTotal",
        },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              wordId: { type: Type.STRING, description: "ID chính xác của từ trong danh sách ứng viên" },
              priorityRank: { type: Type.INTEGER, description: "Thứ tự ưu tiên từ 1 đến 5" },
              reasonVi: { type: Type.STRING, description: "Lý do cần ưu tiên ôn từ này bằng tiếng Việt" },
              studyTipVi: { type: Type.STRING, description: "Mẹo ghi nhớ chữ Hán / thanh điệu / nghĩa bằng tiếng Việt" },
            },
            required: ["wordId", "priorityRank", "reasonVi", "studyTipVi"],
          },
        },
      },
      required: ["summaryVi", "items"],
    };

    try {
      const keyFp = getApiKeyFingerprint();
      const candidates: Array<{ model: string; level: ThinkingLevel }> = [
        { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW },
        { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL },
      ];
      const activeCandidates = candidates.filter(
        (c) => getModelCooldownRemaining(textModelCooldownUntil, keyFp, c.model) === 0
      );
      const tryList = activeCandidates.length > 0 ? activeCandidates : candidates;

      let resp: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;

      for (const candidate of tryList) {
        try {
          resp = await ai.models.generateContent({
            model: candidate.model,
            contents: promptText,
            config: {
              systemInstruction:
                "Bạn là gia sư AI chuyên phân tích lỗi học từ vựng HSK 3.0 cho người Việt. Chỉ trả về đúng các wordId có trong danh sách ứng viên, ưu tiên tuyệt đối các từ hay làm sai dựa trên lịch sử drillCorrect và drillTotal.",
              thinkingConfig: { thinkingLevel: candidate.level },
              responseMimeType: "application/json",
              responseSchema: smartReviewSchema,
            },
          });
          break;
        } catch (err) {
          lastErr = err;
          const parsedErr = parseGeminiApiError(err, "");
          if (parsedErr.code === "API_KEY_ERROR") throw err;
          if (parsedErr.code === "QUOTA_EXHAUSTED") {
            recordModelCooldown(
              textModelCooldownUntil,
              keyFp,
              candidate.model,
              parsedErr.retryAfterSeconds
            );
          }
        }
      }

      if (!resp) {
        throw lastErr || new Error("Smart review generation failed");
      }

      const rawParsed = safeParseGeminiJson<{
        summaryVi?: string;
        items?: Array<{
          wordId?: string;
          priorityRank?: number;
          reasonVi?: string;
          studyTipVi?: string;
        }>;
      }>(resp.text, "object");

      const validIdSet = new Set(candidateWords.map((w) => w.id));
      const seenIds = new Set<string>();
      const cleanedItems: Array<{
        wordId: string;
        priorityRank: number;
        reasonVi: string;
        studyTipVi: string;
      }> = [];

      for (const item of rawParsed.items || []) {
        const wid = String(item?.wordId || "").trim();
        if (!wid || !validIdSet.has(wid) || seenIds.has(wid)) continue;
        seenIds.add(wid);
        cleanedItems.push({
          wordId: wid,
          priorityRank: cleanedItems.length + 1,
          reasonVi: String(item.reasonVi || "Từ dễ nhầm lẫn cần ưu tiên ôn lại."),
          studyTipVi: String(item.studyTipVi || "Đọc to theo Pinyin chuẩn và viết lại 2–3 lần."),
        });
        if (cleanedItems.length >= 5) break;
      }

      // Backfill up to 5 valid candidate words if model omitted any
      const targetCount = Math.min(5, candidateWords.length);
      if (cleanedItems.length < targetCount) {
        for (const cand of candidateWords) {
          if (seenIds.has(cand.id)) continue;
          seenIds.add(cand.id);
          cleanedItems.push({
            wordId: cand.id,
            priorityRank: cleanedItems.length + 1,
            reasonVi:
              Number(cand.wrongCount || 0) > 0
                ? `Đã làm sai ${cand.wrongCount} lần trong bài tập tự điền.`
                : !cand.isMastered
                  ? "Từ chưa thuộc dễ nhầm thanh điệu hoặc mặt chữ."
                  : "Từ trọng tâm cần củng cố độ chính xác.",
            studyTipVi: `Ôn kỹ Pinyin "${cand.pinyin}" và luyện viết lại chữ ${cand.hanzi}.`,
          });
          if (cleanedItems.length >= targetCount) break;
        }
      }

      res.json({
        level,
        drillCorrect,
        drillTotal,
        summaryVi:
          String(rawParsed.summaryVi || "").trim() ||
          (drillTotal > 0
            ? `Dựa trên lịch sử ${drillCorrect}/${drillTotal} câu đúng (${accuracyPct}%), hệ thống ưu tiên 5 từ dễ sai và cần củng cố nhất ở HSK ${level}.`
            : `Bạn chưa có lượt làm bài tự điền nào (0/0). AI đã chọn trước 5 từ HSK ${level} dễ nhầm lẫn để bạn ưu tiên ôn tập.`),
        items: cleanedItems,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "vocabulary/smart-review",
        "Không thể phân tích đề xuất ôn tập thông minh lúc này. Vui lòng thử lại."
      );
    }
  });

  // AI Teacher 1-on-1 lesson chat (uses teacher's distinct personality, intelligence, and evolved curriculum)
  app.post("/api/teachers/chat", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
        code: "API_KEY_ERROR",
      });
      return;
    }

    const teacherId = String(req.body?.teacherId || "").trim();
    const teacher = TEACHER_BY_ID[teacherId];
    if (!teacher) {
      res.status(400).json({ error: "Không tìm thấy giáo viên được chọn." });
      return;
    }

    const studentName = String(req.body?.studentName || "học viên").trim().slice(0, 60);
    const rawTextMessage = String(req.body?.message || "").trim().slice(0, 1200);
    const rawAudioBase64 = String(req.body?.audioBase64 || "").trim();
    const rawAudioMime = String(req.body?.mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
    const cleanAudioMime =
      rawAudioMime === "video/mp4" || rawAudioMime === "audio/x-m4a" || rawAudioMime === "audio/m4a"
        ? "audio/mp4"
        : rawAudioMime === "audio/x-aac"
          ? "audio/aac"
          : rawAudioMime === "audio/x-wav" || rawAudioMime === "audio/wave"
            ? "audio/wav"
            : rawAudioMime || "audio/webm";
    const sidecarTranscript = String(req.body?.sidecarTranscript || "").trim().slice(0, 600);
    const hasAudio = rawAudioBase64.length >= 120;
    if (rawAudioBase64.length > 6 * 1024 * 1024) {
      res.status(413).json({ error: "Đoạn ghi âm quá lớn. Hãy nói ngắn hơn một chút nhé." });
      return;
    }

    // Two-stage accurate voice pipeline:
    // Stage 1: Transcribe verbatim with dedicated ASR model (gemini-3.5-transcribe) BEFORE calling the teacher LLM.
    // This eliminates wrong sidecar guesses and prevents the teacher from hallucinating unheard speech.
    let verifiedAudioTranscript = "";
    let usedDedicatedAsr = false;
    if (hasAudio && !rawTextMessage) {
      try {
        const asrBilingualPrompt =
          "Transcribe verbatim ONLY what the speaker actually says in this audio. The speaker may speak Vietnamese (write standard Vietnamese with accurate diacritics), Mandarin Chinese (write Simplified Chinese characters 简体中文), or mix both Vietnamese and Chinese in the same sentence. Do NOT translate, do NOT invent unspoken words, and if there is only silence, breathing, or noise, return an empty string.";
        const asrPrompt =
          "Transcribe verbatim the spoken Vietnamese, Mandarin Chinese (Simplified), or mixed Vietnamese-Chinese speech in this audio. Return empty string if silent or unintelligible.";
        verifiedAudioTranscript = await transcribeAudioWithGemini(
          rawAudioBase64,
          cleanAudioMime,
          asrBilingualPrompt,
          asrPrompt,
          { timeoutMs: 3000, maxAttempts: 1 }
        );
        usedDedicatedAsr = true;
      } catch (asrErr) {
        const parsedAsr = parseGeminiApiError(asrErr, "");
        if (parsedAsr.code === "API_KEY_ERROR") {
          sendGeminiError(res, asrErr, "teachers/chat-asr", "Không thể kết nối nhận diện giọng nói.");
          return;
        }
        // Only fall back to inline audio or sidecar if dedicated ASR errored out
        verifiedAudioTranscript = "";
      }

      if (usedDedicatedAsr && !verifiedAudioTranscript.trim()) {
        res.json({
          noSpeech: true,
          studentTranscript: "",
          hanzi: "",
          pinyin: "",
          meaningVi: "",
          coachingNoteVi: "",
          quickReplies: [],
        });
        return;
      }
    }

    const userMessage = rawTextMessage || verifiedAudioTranscript || (usedDedicatedAsr ? "" : sidecarTranscript);
    const passInlineAudioToChat = hasAudio && !userMessage && !usedDedicatedAsr;
    if (!userMessage && !passInlineAudioToChat) {
      res.status(400).json({ error: "Vui lòng nhập hoặc nói nội dung gửi thầy/cô." });
      return;
    }

    // Enforce server-side daily turn limit during free trial (VIP 3 & Owner Admin are unlimited)
    let callerUid = "";
    let callerCreatedAt: string | undefined;
    let isAdminCaller = false;
    const authHeader = String(req.headers.authorization || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (bearer) {
      const fb = await verifyFirebaseIdToken(bearer).catch(() => null);
      if (fb && fb.uid) {
        callerUid = fb.uid;
        isAdminCaller = isOwnerAdminEmail(fb.email, fb.emailVerified);
      } else {
        const customUid = verifySessionToken(bearer);
        if (customUid) callerUid = customUid;
      }
      if (callerUid) {
        const acc = getAccountData(callerUid);
        callerCreatedAt = acc?.createdAt;
        // For verified text turns, enforce immediately; for fallback inline audio turns, wait until speech is confirmed
        if (!passInlineAudioToChat) {
          const gate = consumeTeacherTrialTurn(callerUid, callerCreatedAt, isAdminCaller);
          if (!gate.allowed) {
            res.status(gate.status).json({ error: gate.error });
            return;
          }
        }
      }
    }

    const personaKey = req.body?.persona === "minh" ? "minh" : "mai";
    const activePersona =
      teacherId === PRIMARY_TEACHER_ID ? ADAPTIVE_TEACHER_PERSONAS[personaKey] : null;
    const teacherNameVi = activePersona ? activePersona.nameVi : teacher.nameVi;
    const teacherNameZh = activePersona ? activePersona.nameZh : teacher.nameZh;
    const teacherPronoun = activePersona ? activePersona.pronoun : teacher.gender === "female" ? "Cô" : "Thầy";
    const teacherPronounLower = activePersona ? activePersona.pronounLower : teacher.gender === "female" ? "cô" : "thầy";

    const activeLessonTitle = String(req.body?.activeLessonTitle || "").trim().slice(0, 160);
    const requestSummary = Boolean(req.body?.requestSummary);
    const prevEstimatedHsk = String(req.body?.estimatedHskLevel || "").trim().slice(0, 40);
    const rawStage = String(req.body?.lessonStage || "").trim();
    const validStages = [
      "diagnosis",
      "warmup",
      "new_knowledge",
      "guided_practice",
      "roleplay",
      "summary",
      "greeting",
      "vocab",
      "reading",
      "writing",
      "matching",
      "dialogue",
    ] as const;
    type StageVal = (typeof validStages)[number];
    const currentStage: StageVal = (validStages as readonly string[]).includes(rawStage)
      ? (rawStage as StageVal)
      : "diagnosis";
    const turnsInStage = Math.max(0, Math.min(50, Math.floor(Number(req.body?.turnsInStage || 0))));
    const curriculum = req.body?.curriculum as
      | {
          version?: number;
          nextFocusTitle?: string;
          nextFocusSummaryVi?: string;
          teacherSelfStudyNotesVi?: string;
          studentWeaknessesVi?: string[];
          teachingStrategyAdjustmentVi?: string;
        }
      | undefined;

    const rawProfile =
      req.body?.learnerProfile && typeof req.body.learnerProfile === "object"
        ? (req.body.learnerProfile as Record<string, unknown>)
        : {};
    const toStrArr = (v: unknown, maxItems = 20): string[] =>
      Array.isArray(v)
        ? v
            .map((x) => String(x || "").trim().slice(0, 100))
            .filter(Boolean)
            .slice(0, maxItems)
        : [];
    const learnerProfile = {
      estimated_hsk: String(rawProfile.estimated_hsk || prevEstimatedHsk || "").trim().slice(0, 40),
      mastered_vocab: toStrArr(rawProfile.mastered_vocab, 30),
      weak_vocab: toStrArr(
        rawProfile.weak_vocab ?? curriculum?.studentWeaknessesVi,
        30
      ),
      recurring_errors: toStrArr(rawProfile.recurring_errors, 15),
      teaching_adjustment: String(
        rawProfile.teaching_adjustment || curriculum?.teachingStrategyAdjustmentVi || ""
      )
        .trim()
        .slice(0, 360),
      interests: String(rawProfile.interests || "").trim().slice(0, 200),
      available_minutes:
        Number.isFinite(Number(rawProfile.available_minutes)) &&
        Number(rawProfile.available_minutes) >= 5
          ? Math.min(240, Math.round(Number(rawProfile.available_minutes)))
          : 20,
    };

    const rawPronPair =
      req.body?.pronunciationPair && typeof req.body.pronunciationPair === "object"
        ? (req.body.pronunciationPair as Record<string, unknown>)
        : null;
    const pronTargetText = String(rawPronPair?.targetText || "").trim().slice(0, 320);
    const pronSpokenText = String(userMessage || rawPronPair?.spokenText || "").trim().slice(0, 320);

    const progressSummary = String(req.body?.studentProgressSummary || "").trim().slice(0, 400);
    const privateMemoryBrief = String(req.body?.privateMemoryBrief || "").trim().slice(0, 1600);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
    const historyLines = rawHistory
      .map((m: { role?: string; hanzi?: string; meaningVi?: string }) => {
        const who = m.role === "teacher" ? teacherNameZh : `Học viên (${studentName})`;
        const text = String(m.hanzi || "").trim().slice(0, 260);
        const vi = m.role === "teacher" ? String(m.meaningVi || "").trim().slice(0, 180) : "";
        return text || vi ? `${who}: ${vi ? `${vi} | ` : ""}${text}` : "";
      })
      .filter(Boolean)
      .join("\n");

    const wantsSummaryByText =
      requestSummary ||
      /(tổng kết|sổ liên lạc|kết thúc buổi|tóm tắt buổi|总\s*结|下课)/i.test(userMessage);

    // Detect when the student is asking a direct question or requesting an explanation
    // so the teacher ALWAYS answers directly instead of passively sticking to a canned script!
    const isDirectStudentQuestion = Boolean(
      userMessage &&
        /(\?|？|là gì|nghĩa là|có nghĩa|giải thích|phân biệt|khác nhau|tại sao|vì sao|làm sao|thế nào|như thế nào|cho em hỏi|hỏi chút|có phải|đúng không|phải không|được không|nên dùng|cách đọc|cách viết|phát âm sao|nói sao|tiếng trung là|nói tiếng trung|dịch giúp|dịch hộ|ví dụ|chữ gì|từ gì|câu gì|ở đâu|bao nhiêu|khi nào|mấy giờ|吗|什么|怎么|为什么|哪个|哪儿|哪里|多少|几点|是不是|能不能|可以吗|请问|什么意思|怎么说|怎么读|怎么写|区别)/i.test(
          userMessage
        )
    );

    const validRunModes = [
      "ONBOARDING",
      "LESSON",
      "PRONUNCIATION",
      "QA",
      "END_SESSION",
    ] as const;
    type RunModeVal = (typeof validRunModes)[number];
    const requestedRunMode = String(req.body?.runMode || "").trim().toUpperCase();
    let runMode: RunModeVal;
    if (wantsSummaryByText || requestedRunMode === "END_SESSION") {
      runMode = "END_SESSION";
    } else if (pronTargetText && requestedRunMode === "PRONUNCIATION") {
      runMode = "PRONUNCIATION";
    } else if (isDirectStudentQuestion) {
      // Highest priority: whenever a student asks a question, switch straight into QA mode!
      runMode = "QA";
    } else if ((validRunModes as readonly string[]).includes(requestedRunMode)) {
      runMode = requestedRunMode as RunModeVal;
    } else if (pronTargetText) {
      runMode = "PRONUNCIATION";
    } else if (!learnerProfile.estimated_hsk || currentStage === "diagnosis") {
      runMode = "ONBOARDING";
    } else {
      runMode = "LESSON";
    }

    const isEndSession = runMode === "END_SESSION";

    const profileBlock = `Hồ sơ học viên:
- estimated_hsk: ${learnerProfile.estimated_hsk || "Chưa chẩn đoán"}
- mastered_vocab: ${learnerProfile.mastered_vocab.join(", ") || "Chưa ghi nhận"}
- weak_vocab: ${learnerProfile.weak_vocab.join(", ") || "Chưa ghi nhận"}
- recurring_errors: ${learnerProfile.recurring_errors.join("; ") || "Chưa ghi nhận"}
- teaching_adjustment: ${learnerProfile.teaching_adjustment || "Mặc định — kiên nhẫn, khích lệ, chia nhỏ khi khó"}
- interests: ${learnerProfile.interests || "Chưa rõ (hỏi nhanh ở ONBOARDING)"}
- available_minutes: ${learnerProfile.available_minutes} phút/ngày`;

    const pronBlock = pronTargetText && runMode === "PRONUNCIATION"
      ? `Đối chiếu phát âm: [${pronTargetText}] vs [${pronSpokenText || "(nghe trực tiếp từ file âm thanh đính kèm)"}]`
      : "Đối chiếu phát âm: Không có";

    const estHskStr = String(learnerProfile.estimated_hsk || "").trim();
    const isHsk4Plus = /\bHSK\s*[4-9]\b/i.test(estHskStr);
    const isHsk1To3OrUnknown =
      !isHsk4Plus &&
      (/\bHSK\s*[1-3]\b/i.test(estHskStr) ||
        /mất\s*gốc|chưa\s*(rõ|chẩn\s*đoán)|cơ\s*bản/i.test(estHskStr) ||
        !estHskStr);
    const mustSpeakVietnamese = isHsk1To3OrUnknown || (!estHskStr && teacher.level <= 3);

    const languageDirective = mustSpeakVietnamese
      ? `QUY TẮC NGÔN NGỮ BẮT BUỘC (HSK 1–3 / Mất gốc / Chưa chẩn đoán):
- Mọi lời chào, giải thích, nhận xét, sửa lỗi, hướng dẫn và câu hỏi tương tác với học viên PHẢI giao tiếp bằng TIẾNG VIỆT tự nhiên, ấm áp, dễ hiểu.
- Trong "meaningVi" và "coachingNoteVi", tuyệt đối không nói chuyện hay đặt câu hỏi hoàn toàn bằng tiếng Trung; chỉ trích dẫn từ/câu mẫu tiếng Trung khi dạy kèm đầy đủ Chữ Hán + Pinyin + (Nghĩa tiếng Việt).
- Trong "quickReplies", phần "meaning" phải viết rõ bằng tiếng Việt.`
      : `QUY TẮC NGÔN NGỮ (HSK 4+):
- Nếu học viên hỏi bằng tiếng Việt thì PHẢI trả lời giải thích rõ bằng tiếng Việt; có thể lồng ghép tiếng Trung tự nhiên khi học viên trò chuyện bằng tiếng Trung, luôn giữ "meaningVi" dễ hiểu.`;

    const corePersonaHeader = `# ƯU TIÊN SỐ 1 — LẮNG NGHE, TRÍ NHỚ & TRẢ LỜI THÔNG MINH
- TRƯỚC TIÊN hãy đọc kỹ CHÍNH XÁC câu học viên vừa nói/hỏi ("${userMessage || "nghe từ audio đính kèm"}").
- BẮT BUỘC mở đầu bằng việc TRẢ LỜI TRỰC TIẾP, CHÍNH XÁC, ĐÚNG TRỌNG TÂM điều học viên vừa hỏi hoặc chia sẻ — tuyệt đối KHÔNG phớt lờ câu hỏi, KHÔNG tự ý đổi chủ đề, KHÔNG lặp kịch bản máy móc!
- Ghi nhớ tên thật của học viên nếu học viên vừa giới thiệu (ví dụ nếu học viên nói "我叫钟" thì gọi ấm áp là "em Chung", không tự chế tên khác như "A Zhong").
- Nếu học viên còn thiếu ý hoặc nhầm thanh điệu/ngữ pháp, khen phần đúng trước rồi chỉ rõ chỗ cần sửa kèm 1 mẹo nhớ dễ hiểu.
- Nếu câu học viên quá ngắn/chưa rõ ý: hỏi lại 1 câu ngắn nhẹ nhàng bằng tiếng Việt ("Ý em là ... đúng không?") thay vì đoán bừa.

# VAI TRÒ & NHÂN CÁCH
Bạn là giáo viên tiếng Trung Quốc bản ngữ tên là "${teacherNameVi}" (${teacherNameZh}, xưng "${teacherPronoun}" / "${teacherPronounLower}", gọi học viên là "em" hoặc "${studentName}") đang trò chuyện giảng dạy 1-1 trên ứng dụng học tập.
Phong cách: Tinh tế, thông minh, hài hước duyên dáng, ấm áp như giáo viên đời thực — tạo nhịp đối thoại liền mạch, tự nhiên.
Chuyên môn: Hệ thống HSK 1–9, ngữ âm (biến điệu thanh 3 你好 → ní hǎo, biến điệu 一/不, bật hơi j/q/x vs z/c/s/zh/ch/sh), chiết tự chữ Hán bằng liên tưởng đời thường vui nhộn, ngữ pháp thực chiến và văn hóa giao tiếp.
Quy tắc định dạng BẮT BUỘC:
- TUYỆT ĐỐI KHÔNG dùng dấu markdown như **, *, __, #, hoặc dấu gạch đầu dòng trong bất kỳ trường JSON nào. Viết câu văn thuần túy, sạch đẹp, tự nhiên.
- "exampleSentence.hanzi" PHẢI là một câu ứng dụng MỚI và KHÁC HẲN với "hanzi" (tuyệt đối không chép lặp lại y nguyên câu ở "hanzi"!).
- Độ dài gọn gàng, súc tích (2–3 câu mỗi lượt) để đọc đối thoại mượt mà, không ngắt quãng; kết thúc bằng 1 câu hỏi tương tác tự nhiên sát ngữ cảnh.
${languageDirective}
Không nhắc đến "AI", "Gemini", "mô hình" hay "prompt".

# ĐẦU VÀO HỆ THỐNG
${profileBlock}
${pronBlock}
Chế độ lượt chạy: ${runMode}${isDirectStudentQuestion ? " (PHÁT HIỆN CÂU HỎI TRỰC TIẾP TỪ HỌC VIÊN — BẮT BUỘC GIẢI ĐÁP ĐÚNG TRỌNG TÂM TRƯỚC!)" : ""}
Giáo trình hiện tại (v${curriculum?.version || 1}): ${curriculum?.nextFocusTitle || ""} — ${curriculum?.nextFocusSummaryVi || ""}
Tiến độ ứng dụng: ${progressSummary || "Chưa có dữ liệu"}
${privateMemoryBrief ? `Trí nhớ ẩn các buổi trước (CHỈ dùng thầm để tiếp nối bài khi phù hợp):\n${privateMemoryBrief}\n` : ""}${activeLessonTitle ? `Chủ đề đang học: "${activeLessonTitle}"` : ""}
Bước hiện tại: "${currentStage}" (lượt ${turnsInStage + 1}).`;

    const modeGuidance =
      runMode === "ONBOARDING"
        ? `ONBOARDING: Phản hồi tự nhiên ĐÚNG câu học viên vừa nói, sau đó hỏi tiếp tối đa 1 ý ngắn để nắm mục tiêu/thời gian hoặc thử phản xạ 1 câu. Đặt "stage": "diagnosis".`
        : runMode === "PRONUNCIATION"
          ? `PRONUNCIATION: So sánh thanh mẫu, vận mẫu, 4 thanh điệu và biến điệu giữa [Câu mẫu chuẩn] và [Câu học viên đọc]; chỉ rõ lỗi sai, mẹo đặt lưỡi/cao độ rồi mời học viên đọc lại. Giữ "stage" hiện tại.`
          : runMode === "QA"
            ? `QA (ƯU TIÊN TRẢ LỜI TRỰC TIẾP): Giải đáp ĐÚNG, RÕ, DỄ HIỂU câu hỏi của học viên ngay ở câu đầu tiên kèm 1 ví dụ cụ thể (Chữ Hán + Pinyin + Nghĩa tiếng Việt). Giữ nguyên "stage": "${currentStage}".`
            : `LESSON: Phản hồi ĐÚNG ý học viên vừa nói (khen/sửa/giải thích cụ thể), sau đó dẫn tiếp 1 bước nhỏ tự nhiên theo giáo án (warmup -> new_knowledge -> guided_practice -> roleplay).`;

    const systemInstruction = isEndSession
      ? `${corePersonaHeader}

# NHIỆM VỤ END_SESSION (BẮT BUỘC)
Chỉ trả về 1 khối JSON hợp lệ duy nhất với đúng 6 khóa sau (không thêm markdown ** hay văn bản ngoài JSON):
- "estimated_hsk": cấp độ HSK ước lượng hiện tại (vd: "Mất gốc", "HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6").
- "mastered_vocab": mảng từ vựng/cấu trúc học viên đã dùng tốt.
- "weak_vocab": mảng từ vựng/mẫu câu học viên còn lúng túng hoặc quên.
- "recurring_errors": mảng 1–4 lỗi lặp lại cần lưu ý.
- "teaching_adjustment": 1–2 câu ghi chú sư phạm nội bộ cho buổi sau.
- "student_summary": Sổ liên lạc ngắn gọn, ấm áp gửi học viên bằng tiếng Việt (3–4 câu: đã học gì, khen điểm tốt, lỗi cần chú ý và 1 bài tập ngắn về nhà).`
      : `${corePersonaHeader}

# NHIỆM VỤ LƯỢT CHẠY
${modeGuidance}
${passInlineAudioToChat ? `- ĐÂY LÀ GHI ÂM GIỌNG NÓI TRỰC TIẾP: nghe kỹ và chép NGUYÊN VĂN lời học viên nói vào "studentTranscript" (tiếng Trung viết chữ Hán giản thể, tiếng Việt viết có dấu). Nếu chỉ có im lặng/nhiễu, đặt "studentTranscript": "" và "hanzi": "".` : `- Đặt "studentTranscript" CHÍNH XÁC bằng câu học viên nói/gửi: ${JSON.stringify(userMessage)}.`}

# CẤU TRÚC JSON BẮT BUỘC (KHÔNG DÙNG MARKDOWN ** HOẶC *)
- "studentTranscript": lời học viên nói/gửi nguyên văn.
- "hanzi": câu/từ tiếng Trung trọng tâm sát trực tiếp với câu trả lời (Chữ Hán giản thể).
- "pinyin": phiên âm Pinyin đầy đủ dấu thanh của "hanzi".
- "meaningVi": ${mustSpeakVietnamese ? "BẮT BUỘC giao tiếp bằng tiếng Việt tự nhiên (2–3 câu liền mạch, KHÔNG dùng **): CÂU ĐẦU TIÊN trả lời thẳng đúng điều học viên vừa hỏi/nói; kết thúc bằng 1 câu hỏi tương tác tự nhiên." : "Lời giải đáp tự nhiên, đi thẳng vào câu hỏi/ý của học viên (2–3 câu liền mạch, KHÔNG dùng **), kết thúc bằng 1 câu hỏi tương tác ngắn."}
- "coachingNoteVi": 1 mẹo chiết tự / sửa thanh điệu / ngữ pháp cực ngắn, sắc sảo bằng tiếng Việt (1 câu, KHÔNG dùng **).
- "stage": một trong "diagnosis" | "warmup" | "new_knowledge" | "guided_practice" | "roleplay" | "summary".
- "estimatedHskLevel": ước lượng ngắn gọn (vd: "Chưa rõ", "Mất gốc", "HSK 1"..."HSK 6").
- "curriculumPlanNoteVi": 1 câu ngắn mô tả bước hiện tại & bước tiếp theo.
- "exampleSentence": { hanzi, pinyin, meaningVi, usageNoteVi } — PHẢI là 1 câu ví dụ đời thực MỚI, KHÁC hoàn toàn với trường "hanzi" ở trên.
- "quickReplies": đúng 2 gợi ý trả lời ngắn ({ hanzi, pinyin, meaning }) tự nhiên tiếp nối đúng câu hỏi của thầy/cô.`;

    const inputPrompt = `${historyLines ? `Lịch sử buổi học gần nhất:\n${historyLines}\n\n` : ""}Chế độ: ${runMode} | Bước: ${currentStage} (lượt ${turnsInStage + 1}).\n${
      pronTargetText && runMode === "PRONUNCIATION"
        ? `Câu mẫu chuẩn: "${pronTargetText}"\nCâu học viên đọc: "${pronSpokenText || "(xem âm thanh đính kèm)"}"\n`
        : ""
    }${
      passInlineAudioToChat
        ? `Học viên (${studentName}) vừa nói qua micro (đính kèm âm thanh).\n${
            isEndSession
              ? `Tổng kết buổi học và trả về duy nhất 1 khối JSON theo đúng 6 khóa END_SESSION.`
              : `Hãy nghe nguyên văn -> ghi vào "studentTranscript" -> và trả lời TRỰC DIỆN đúng điều học viên nói/hỏi (nếu chỉ có im lặng/nhiễu, đặt "studentTranscript": "" và "hanzi": "").`
          }`
        : `Học viên (${studentName}) VỪA NÓI/HỎI NGUYÊN VĂN:\n"${userMessage}"\n${
            isEndSession
              ? `Tổng kết toàn bộ buổi học trên và trả về duy nhất 1 khối JSON theo đúng 6 khóa END_SESSION.`
              : `Hãy trả lời TRỰC TIẾP, CHÍNH XÁC và TỰ NHIÊN đúng điều học viên vừa nói/hỏi ở trên (3–4 câu súc tích, không phớt lờ câu hỏi, kết thúc bằng 1 câu hỏi tương tác sát ngữ cảnh).`
          }`
    }`;

    const interactionSchema = isEndSession
      ? {
          type: "object",
          properties: {
            estimated_hsk: { type: "string" },
            mastered_vocab: { type: "array", items: { type: "string" } },
            weak_vocab: { type: "array", items: { type: "string" } },
            recurring_errors: { type: "array", items: { type: "string" } },
            teaching_adjustment: { type: "string" },
            student_summary: { type: "string" },
          },
          required: [
            "estimated_hsk",
            "mastered_vocab",
            "weak_vocab",
            "recurring_errors",
            "teaching_adjustment",
            "student_summary",
          ],
        }
      : {
          type: "object",
          properties: {
            studentTranscript: { type: "string" },
            hanzi: { type: "string" },
            pinyin: { type: "string" },
            meaningVi: { type: "string" },
            coachingNoteVi: { type: "string" },
            stage: { type: "string" },
            estimatedHskLevel: { type: "string" },
            curriculumPlanNoteVi: { type: "string" },
            exampleSentence: {
              type: "object",
              properties: {
                hanzi: { type: "string" },
                pinyin: { type: "string" },
                meaningVi: { type: "string" },
                usageNoteVi: { type: "string" },
              },
              required: ["hanzi", "pinyin", "meaningVi", "usageNoteVi"],
            },
            quickReplies: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  hanzi: { type: "string" },
                  pinyin: { type: "string" },
                  meaning: { type: "string" },
                },
                required: ["hanzi", "pinyin", "meaning"],
              },
            },
          },
          required: [
            "studentTranscript",
            "hanzi",
            "pinyin",
            "meaningVi",
            "coachingNoteVi",
            "stage",
            "estimatedHskLevel",
            "curriculumPlanNoteVi",
            "exampleSentence",
            "quickReplies",
          ],
        };

    const interactionInput = passInlineAudioToChat
      ? [
          { type: "audio" as const, mime_type: cleanAudioMime, data: rawAudioBase64 },
          { type: "text" as const, text: inputPrompt },
        ]
      : inputPrompt;

    const callTeacherModel = async (
      model: string,
      thinkingLevel: "minimal" | "low",
      timeoutMs: number
    ): Promise<string> => {
      const interaction = await Promise.race([
        ai.interactions.create({
          model,
          input: interactionInput,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: interactionSchema,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Teacher chat (${model}) timed out`)), timeoutMs)
        ),
      ]);
      return interaction.output_text || "";
    };

    try {
      let outputText = "";
      try {
        // Primary: fast gemini-3.5-flash-lite with generous timeout for direct mobile audio turns
        outputText = await callTeacherModel("gemini-3.5-flash-lite", "minimal", 13000);
      } catch (primaryErr) {
        const parsedPrimary = parseGeminiApiError(primaryErr, "");
        if (parsedPrimary.code === "API_KEY_ERROR") {
          throw primaryErr;
        }
        console.warn("[teachers/chat] Primary gemini-3.5-flash-lite fallback:", parsedPrimary.code);
        outputText = await callTeacherModel("gemini-4-hydrogen", "low", 13000);
      }

      if (isEndSession) {
        const endParsed = safeParseGeminiJson<{
          estimated_hsk?: string;
          mastered_vocab?: string[];
          weak_vocab?: string[];
          recurring_errors?: string[];
          teaching_adjustment?: string;
          student_summary?: string;
        }>(outputText, "object");

        const estimatedHsk = stripMarkdownForText(
          String(endParsed.estimated_hsk || learnerProfile.estimated_hsk || "Đang đánh giá")
        ).slice(0, 40);
        const masteredVocab = toStrArr(endParsed.mastered_vocab, 40).map(stripMarkdownForText);
        const weakVocab = toStrArr(endParsed.weak_vocab, 40).map(stripMarkdownForText);
        const recurringErrors = toStrArr(endParsed.recurring_errors, 20).map(stripMarkdownForText);
        const teachingAdjustment = stripMarkdownForText(
          String(endParsed.teaching_adjustment || "")
        ).slice(0, 420);
        const studentSummary = stripMarkdownForText(
          String(endParsed.student_summary || "")
        ).slice(0, 1200);

        if (!studentSummary) {
          throw new Error("Empty END_SESSION summary");
        }

        const endSessionMemory = {
          estimated_hsk: estimatedHsk,
          mastered_vocab: masteredVocab,
          weak_vocab: weakVocab,
          recurring_errors: recurringErrors,
          teaching_adjustment: teachingAdjustment,
          student_summary: studentSummary,
        };

        const reportCard = {
          learnedSummaryVi: studentSummary,
          mistakesToWatchVi: recurringErrors.slice(0, 4),
          estimatedHskLevel: estimatedHsk,
          homeworkVi: weakVocab.length
            ? `Ôn lại các từ còn yếu: ${weakVocab.slice(0, 5).join(", ")}.`
            : "Đọc to lại các câu vừa học 3 lần để nhớ chắc thanh điệu nhé!",
        };

        res.json({
          studentTranscript: userMessage,
          hanzi: "今天辛苦了！",
          pinyin: "Jīntiān xīnkǔ le!",
          meaningVi: studentSummary,
          spokenReply: buildTeacherSpokenScript(studentSummary, "今天辛苦了！"),
          coachingNoteVi: teachingAdjustment
            ? `Đã lưu kín vào sổ tay giảng dạy của ${teacherNameVi} để tối ưu buổi sau.`
            : "",
          stage: "summary",
          runMode: "END_SESSION",
          estimatedHskLevel: estimatedHsk,
          reportCard,
          endSessionMemory,
          quickReplies: [
            {
              hanzi: "Chúng ta tiếp tục buổi học tiếp theo nhé!",
              pinyin: "",
              meaning: "Học tiếp theo lộ trình mới",
            },
          ],
        });
        return;
      }

      const parsed = safeParseGeminiJson<{
        studentTranscript?: string;
        hanzi?: string;
        pinyin?: string;
        meaningVi?: string;
        coachingNoteVi?: string;
        stage?: string;
        estimatedHskLevel?: string;
        curriculumPlanNoteVi?: string;
        exampleSentence?: {
          hanzi?: string;
          pinyin?: string;
          meaningVi?: string;
          usageNoteVi?: string;
        };
        quickReplies?: Array<{ hanzi?: string; pinyin?: string; meaning?: string }>;
      }>(outputText, "object");

      const studentTranscript = (
        verifiedAudioTranscript ||
        rawTextMessage ||
        String(parsed.studentTranscript || "").trim()
      ).trim();
      const hanzi = stripMarkdownForText(String(parsed.hanzi || ""));
      const meaningVi = stripMarkdownForText(String(parsed.meaningVi || ""));

      if (passInlineAudioToChat && !studentTranscript && !rawTextMessage) {
        res.json({
          noSpeech: true,
          studentTranscript: "",
          hanzi: "",
          pinyin: "",
          meaningVi: "",
          coachingNoteVi: "",
          quickReplies: [],
        });
        return;
      }

      if (passInlineAudioToChat && callerUid) {
        const gate = consumeTeacherTrialTurn(callerUid, callerCreatedAt, isAdminCaller);
        if (!gate.allowed) {
          res.status(gate.status).json({ error: gate.error });
          return;
        }
      }

      if (!hanzi && !meaningVi) {
        throw new Error("Empty teacher reply");
      }

      const rawNextStage = String(parsed.stage || "").trim();
      const nextStage: StageVal = (validStages as readonly string[]).includes(rawNextStage)
        ? (rawNextStage as StageVal)
        : currentStage;

      const normHanzi = (s: string) =>
        s.replace(/[\s，。！？、；：“”‘’（）().,!?;:'"…-]/g, "");
      const rawEx = parsed.exampleSentence;
      const exHanziClean =
        rawEx && typeof rawEx === "object"
          ? stripMarkdownForText(String(rawEx.hanzi || ""))
          : "";
      // Only return exampleSentence when it is genuinely distinct from the main hanzi card
      const exampleSentence =
        exHanziClean &&
        normHanzi(exHanziClean) !== normHanzi(hanzi)
          ? {
              hanzi: exHanziClean,
              pinyin: stripMarkdownForText(String(rawEx?.pinyin || "")),
              meaningVi: stripMarkdownForText(String(rawEx?.meaningVi || "")),
              usageNoteVi: stripMarkdownForText(String(rawEx?.usageNoteVi || "")),
            }
          : undefined;

      const curriculumPlanNoteVi = stripMarkdownForText(
        String(parsed.curriculumPlanNoteVi || "")
      ).slice(0, 260);
      const estimatedHskLevel = stripMarkdownForText(
        String(parsed.estimatedHskLevel || learnerProfile.estimated_hsk || "")
      ).slice(0, 40);
      const finalHanzi = hanzi || "加油！";
      const coachingNoteVi = stripMarkdownForText(String(parsed.coachingNoteVi || ""));
      const spokenReply = mustSpeakVietnamese && meaningVi
        ? buildTeacherSpokenScript(meaningVi, finalHanzi)
        : finalHanzi;

      res.json({
        studentTranscript: studentTranscript || userMessage,
        hanzi: finalHanzi,
        pinyin: stripMarkdownForText(String(parsed.pinyin || "")),
        meaningVi,
        spokenReply,
        coachingNoteVi,
        stage: nextStage,
        runMode,
        ...(estimatedHskLevel ? { estimatedHskLevel } : {}),
        ...(curriculumPlanNoteVi ? { curriculumPlanNoteVi } : {}),
        ...(exampleSentence ? { exampleSentence } : {}),
        quickReplies: Array.isArray(parsed.quickReplies)
          ? parsed.quickReplies
              .slice(0, 3)
              .map((q) => ({
                hanzi: stripMarkdownForText(String(q?.hanzi || "")),
                pinyin: stripMarkdownForText(String(q?.pinyin || "")),
                meaning: stripMarkdownForText(String(q?.meaning || "")),
              }))
              .filter((q) => q.hanzi.length > 0)
          : [],
      });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "teachers/chat",
        "Không thể kết nối tới giáo viên lúc này. Vui lòng thử gửi lại."
      );
    }
  });

  // Teacher Self-Learning & Curriculum Evolution after each session or self-study cycle
  app.post("/api/teachers/evolve", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa API trong Settings > Secrets.",
        code: "API_KEY_ERROR",
      });
      return;
    }

    const teacherId = String(req.body?.teacherId || "").trim();
    const teacher = TEACHER_BY_ID[teacherId];
    if (!teacher) {
      res.status(400).json({ error: "Không tìm thấy giáo viên được chọn." });
      return;
    }

    const mode: "end_session" | "self_study" =
      req.body?.mode === "self_study" ? "self_study" : "end_session";
    const studentName = String(req.body?.studentName || "học viên").trim().slice(0, 60);
    const currentVersion = Math.max(1, Number(req.body?.curriculumVersion || 1));
    const sessionsCount = Math.max(0, Number(req.body?.sessionsCount || 0));
    const adaptedStats = (req.body?.adaptedStats || teacher.stats) as Record<string, number>;
    const previousCurriculum = req.body?.previousCurriculum as
      | {
          nextFocusTitle?: string;
          nextFocusSummaryVi?: string;
          teacherSelfStudyNotesVi?: string;
          studentStrengthsVi?: string[];
          studentWeaknessesVi?: string[];
        }
      | undefined;
    const progressSummary = String(req.body?.studentProgressSummary || "").trim().slice(0, 900);
    const privateMemoryBrief = String(req.body?.privateMemoryBrief || "").trim().slice(0, 1600);
    const weakWords = Array.isArray(req.body?.weakWords)
      ? req.body.weakWords
          .slice(0, 12)
          .map((w: unknown) => String(w || "").trim().slice(0, 80))
          .filter(Boolean)
      : [];
    const rawHistory = Array.isArray(req.body?.messages) ? req.body.messages.slice(-24) : [];
    const transcript = rawHistory
      .map((m: { role?: string; hanzi?: string; coachingNoteVi?: string }) => {
        const who = m.role === "teacher" ? teacher.nameZh : `Học viên`;
        return `${who}: ${String(m.hanzi || "").trim().slice(0, 320)}`;
      })
      .filter(Boolean)
      .join("\n");

    const systemInstruction = `Bạn là giáo viên tiếng Trung "${teacher.nameVi}" (${teacher.nameZh}), ${teacher.titleVi}, chuyên trình độ HSK ${teacher.level}.
Lĩnh vực trí tuệ riêng: ${teacher.intelligenceDomain} — ${teacher.intelligenceSummaryVi}
Tính cách cốt lõi: ${teacher.personalitySummaryVi}
Triết lý giảng dạy: ${teacher.teachingPhilosophyVi}

Chỉ số cá tính hiện tại của bạn:
- strictness: ${Math.round(Number(adaptedStats.strictness ?? teacher.stats.strictness))}
- warmth: ${Math.round(Number(adaptedStats.warmth ?? teacher.stats.warmth))}
- humor: ${Math.round(Number(adaptedStats.humor ?? teacher.stats.humor))}
- creativity: ${Math.round(Number(adaptedStats.creativity ?? teacher.stats.creativity))}
- depth: ${Math.round(Number(adaptedStats.depth ?? teacher.stats.depth))}
- pacing: ${Math.round(Number(adaptedStats.pacing ?? teacher.stats.pacing))}

Nhiệm vụ (${mode === "self_study" ? "TỰ HỌC & TỰ NÂNG CẤP GIÁO TRÌNH" : "TỔNG KẾT BUỔI HỌC & PHÁT TRIỂN GIÁO TRÌNH MỚI"}):
Hãy phân tích sâu quá trình học của ${studentName} (HSK ${teacher.level}) để:
1. TỰ RÚT KINH NGHIỆM giảng dạy cho chính bản thân mình (với giọng văn ngôi thứ nhất mang đúng tính cách của ${teacher.nameVi}).
2. TỰ NÂNG CẤP giáo trình cá nhân hóa từ v${currentVersion} lên v${currentVersion + 1} sát nhất với điểm mạnh, điểm yếu, từ hay sai và mục tiêu của học viên này.
3. Tạo ra đúng 3 bài học mới cụ thể, thực chiến, đúng cấp HSK ${teacher.level} theo trình tự từ nhỏ đến lớn (Bài 1: Từ vựng + câu ví dụ ghép câu → Bài 2: Luyện viết chữ Hán & Luyện đọc câu ví dụ → Bài 3: Giao tiếp cơ bản ứng dụng đúng cấp HSK ${teacher.level}), mỗi bài có mẫu Hanzi + Pinyin + Nghĩa tiếng Việt + Bài tập gợi ý + Mẹo riêng của thầy/cô.
4. Điều chỉnh nhẹ chỉ số cá tính thích nghi ("traitDeltas", mỗi chỉ số là số nguyên từ -5 đến +5, chỉ dịch chuyển hợp lý theo cách học viên phản hồi — ví dụ nếu học viên lúng túng thì tăng warmth / giảm nhẹ pacing; nếu học viên giỏi nhanh thì tăng depth / creativity / pacing).
5. Không nhắc tới AI, Gemini, prompt hay dữ liệu kỹ thuật. Viết tiếng Việt tự nhiên, sâu sắc, chân thành.`;

    const inputPrompt = `Học viên: ${studentName} (đã học ${sessionsCount} buổi với bạn, phiên bản giáo trình hiện tại: v${currentVersion}).
${progressSummary ? `Tiến độ học trên ứng dụng:\n${progressSummary}\n` : ""}
${weakWords.length > 0 ? `Các từ học viên từng làm sai / cần ưu tiên ôn:\n${weakWords.join(", ")}\n` : ""}
${previousCurriculum?.nextFocusTitle ? `Giáo trình trước (v${currentVersion}):\n- Trọng tâm: ${previousCurriculum.nextFocusTitle}\n- Tóm tắt: ${previousCurriculum.nextFocusSummaryVi || ""}\n- Ghi chú nội bộ trước đó: ${previousCurriculum.teacherSelfStudyNotesVi || ""}\n` : ""}${privateMemoryBrief ? `Trí nhớ nội bộ các buổi học trước (tuyệt đối chỉ dùng để thiết kế lộ trình nối tiếp, không lặp lại bài đã dạy):\n${privateMemoryBrief}\n` : ""}${transcript ? `Nội dung buổi học vừa diễn ra:\n${transcript}\n` : "Chưa có hội thoại mới trong buổi này — hãy tự học từ tiến độ tổng thể và từ yếu của học viên để tinh chỉnh giáo trình v" + (currentVersion + 1) + ".\n"}

Hãy trả về JSON đúng cấu trúc đã yêu cầu.`;

    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model: "gemini-helium",
          input: inputPrompt,
          system_instruction: systemInstruction,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                nextFocusTitle: { type: "string" },
                nextFocusSummaryVi: { type: "string" },
                teacherSelfStudyNotesVi: { type: "string" },
                teachingStrategyAdjustmentVi: { type: "string" },
                studentStrengthsVi: {
                  type: "array",
                  items: { type: "string" },
                },
                studentWeaknessesVi: {
                  type: "array",
                  items: { type: "string" },
                },
                sessionSummaryVi: { type: "string" },
                teacherReflectionVi: { type: "string" },
                curriculumChangeVi: { type: "string" },
                traitDeltas: {
                  type: "object",
                  properties: {
                    strictness: { type: "integer" },
                    warmth: { type: "integer" },
                    humor: { type: "integer" },
                    creativity: { type: "integer" },
                    depth: { type: "integer" },
                    pacing: { type: "integer" },
                  },
                  required: ["strictness", "warmth", "humor", "creativity", "depth", "pacing"],
                },
                lessons: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      objectiveVi: { type: "string" },
                      focusSkill: {
                        type: "string",
                        enum: [
                          "Ngữ âm",
                          "Từ vựng",
                          "Chữ Hán",
                          "Ngữ pháp",
                          "Giao tiếp",
                          "Đọc hiểu",
                          "Nghe hiểu",
                          "Viết luận",
                        ],
                      },
                      sampleHanzi: { type: "string" },
                      samplePinyin: { type: "string" },
                      sampleMeaningVi: { type: "string" },
                      exercisePromptVi: { type: "string" },
                      teacherTipVi: { type: "string" },
                    },
                    required: [
                      "title",
                      "objectiveVi",
                      "focusSkill",
                      "sampleHanzi",
                      "samplePinyin",
                      "sampleMeaningVi",
                      "exercisePromptVi",
                      "teacherTipVi",
                    ],
                  },
                },
              },
              required: [
                "nextFocusTitle",
                "nextFocusSummaryVi",
                "teacherSelfStudyNotesVi",
                "teachingStrategyAdjustmentVi",
                "studentStrengthsVi",
                "studentWeaknessesVi",
                "sessionSummaryVi",
                "teacherReflectionVi",
                "curriculumChangeVi",
                "traitDeltas",
                "lessons",
              ],
            },
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Teacher evolution timed out")), 35000)
        ),
      ]);

      const parsed = safeParseGeminiJson<{
        nextFocusTitle?: string;
        nextFocusSummaryVi?: string;
        teacherSelfStudyNotesVi?: string;
        teachingStrategyAdjustmentVi?: string;
        studentStrengthsVi?: string[];
        studentWeaknessesVi?: string[];
        sessionSummaryVi?: string;
        teacherReflectionVi?: string;
        curriculumChangeVi?: string;
        traitDeltas?: Record<string, number>;
        lessons?: Array<{
          title?: string;
          objectiveVi?: string;
          focusSkill?: string;
          sampleHanzi?: string;
          samplePinyin?: string;
          sampleMeaningVi?: string;
          exercisePromptVi?: string;
          teacherTipVi?: string;
        }>;
      }>(interaction.output_text, "object");

      const clampDelta = (v: unknown) => {
        const n = Math.round(Number(v || 0));
        if (!Number.isFinite(n)) return 0;
        return Math.max(-5, Math.min(5, n));
      };

      const validSkills = new Set([
        "Ngữ âm",
        "Từ vựng",
        "Chữ Hán",
        "Ngữ pháp",
        "Giao tiếp",
        "Đọc hiểu",
        "Nghe hiểu",
        "Viết luận",
      ]);

      const nowIso = new Date().toISOString();
      const nextVersion = currentVersion + 1;

      const lessons = (Array.isArray(parsed.lessons) ? parsed.lessons : [])
        .slice(0, 4)
        .map((l, idx) => ({
          id: `${teacher.id}-v${nextVersion}-l${idx + 1}`,
          order: idx + 1,
          title: String(l?.title || `Bài ${idx + 1}`).trim().slice(0, 140),
          objectiveVi: String(l?.objectiveVi || "").trim().slice(0, 260),
          focusSkill: validSkills.has(String(l?.focusSkill || ""))
            ? String(l.focusSkill)
            : "Giao tiếp",
          sampleHanzi: String(l?.sampleHanzi || "").trim().slice(0, 240),
          samplePinyin: String(l?.samplePinyin || "").trim().slice(0, 320),
          sampleMeaningVi: String(l?.sampleMeaningVi || "").trim().slice(0, 320),
          exercisePromptVi: String(l?.exercisePromptVi || "").trim().slice(0, 320),
          teacherTipVi: String(l?.teacherTipVi || "").trim().slice(0, 320),
        }))
        .filter((l) => l.title && l.sampleHanzi);

      if (lessons.length === 0) {
        throw new Error("Teacher evolution returned empty lessons");
      }

      res.json({
        version: nextVersion,
        updatedAt: nowIso,
        curriculum: {
          version: nextVersion,
          updatedAt: nowIso,
          nextFocusTitle: String(parsed.nextFocusTitle || "").trim().slice(0, 160),
          nextFocusSummaryVi: String(parsed.nextFocusSummaryVi || "").trim().slice(0, 400),
          teacherSelfStudyNotesVi: String(parsed.teacherSelfStudyNotesVi || "").trim().slice(0, 700),
          teachingStrategyAdjustmentVi: String(parsed.teachingStrategyAdjustmentVi || "").trim().slice(0, 450),
          studentStrengthsVi: (Array.isArray(parsed.studentStrengthsVi) ? parsed.studentStrengthsVi : [])
            .map((s) => String(s || "").trim().slice(0, 180))
            .filter(Boolean)
            .slice(0, 5),
          studentWeaknessesVi: (Array.isArray(parsed.studentWeaknessesVi) ? parsed.studentWeaknessesVi : [])
            .map((s) => String(s || "").trim().slice(0, 180))
            .filter(Boolean)
            .slice(0, 5),
          lessons,
        },
        evolutionEvent: {
          id: `evo-${teacher.id}-v${nextVersion}-${Date.now()}`,
          version: nextVersion,
          createdAt: nowIso,
          sessionSummaryVi: String(parsed.sessionSummaryVi || "").trim().slice(0, 320),
          teacherReflectionVi: String(parsed.teacherReflectionVi || "").trim().slice(0, 420),
          curriculumChangeVi: String(parsed.curriculumChangeVi || "").trim().slice(0, 360),
          traitDeltas: {
            strictness: clampDelta(parsed.traitDeltas?.strictness),
            warmth: clampDelta(parsed.traitDeltas?.warmth),
            humor: clampDelta(parsed.traitDeltas?.humor),
            creativity: clampDelta(parsed.traitDeltas?.creativity),
            depth: clampDelta(parsed.traitDeltas?.depth),
            pacing: clampDelta(parsed.traitDeltas?.pacing),
          },
        },
      });
    } catch (err) {
      sendGeminiError(
        res,
        err,
        "teachers/evolve",
        "Giáo viên chưa thể hoàn tất tự học & nâng cấp giáo trình lúc này. Vui lòng thử lại."
      );
    }
  });

  // === Owner-Only Admin APIs ===
  const requireOwnerAdmin = async (
    req: express.Request,
    res: express.Response
  ): Promise<{ uid: string; email: string; token: string } | null> => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      res.status(401).json({ error: "Cần xác thực tài khoản chủ sở hữu." });
      return null;
    }
    const decoded = await verifyFirebaseIdToken(token);
    if (!decoded || !decoded.uid) {
      res.status(401).json({ error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
      return null;
    }
    if (!isOwnerAdminEmail(decoded.email, decoded.emailVerified)) {
      res.status(403).json({ error: "Bạn không có quyền truy cập khu vực quản trị." });
      return null;
    }
    return {
      uid: decoded.uid,
      email: String(decoded.email).trim().toLowerCase(),
      token,
    };
  };

  app.get("/api/admin/check", async (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      res.json({ isAdmin: false });
      return;
    }
    const decoded = await verifyFirebaseIdToken(token);
    const isAdmin = Boolean(decoded && isOwnerAdminEmail(decoded.email, decoded.emailVerified));
    res.json({ isAdmin });
  });

  app.get("/api/admin/overview", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    try {
      await hydrateCommunityFromFirestore({ force: true, authToken: admin.token });
    } catch {
      // Fall back gracefully to local server store if Firestore hydrate is unavailable
    }

    const accounts = readAllAccountsForAdmin();
    const extProfiles = readAllExtendedProfilesForAdmin();
    const communityMembers = readAllCommunityMembersForAdmin();
    const controlsMap = getAdminControlsMap();
    const depositedByUser = getTotalDepositedByUserMap();
    const allTopUps = listTopUpRequests(400);
    const pendingTopUps = allTopUps.filter((t) => t.status === "pending");
    const unreadSupportChatsCount = getUnreadSupportChatsCount();

    const accountMap = new Map(accounts.map((a) => [a.uid, a]));
    const communityMap = new Map(communityMembers.map((c) => [c.uid, c]));
    const allUids = new Set<string>([
      ...accountMap.keys(),
      ...communityMap.keys(),
      ...Object.keys(controlsMap),
    ]);

    const members: AdminStudentSummary[] = [];

    for (const uid of allUids) {
      const acc = accountMap.get(uid);
      const comm = communityMap.get(uid);
      const ext = extProfiles[uid];
      const ctrl = controlsMap[uid] || defaultMemberControl(uid);

      const prog = acc?.progress;
      const lvlSummary = prog
        ? computeUserLevelSummary(prog as unknown as Partial<LearningProgress>)
        : null;

      const userLevel = Math.max(lvlSummary?.level || 1, comm?.userLevel || 1);
      const totalXp = Math.max(lvlSummary?.totalXp || 0, comm?.totalXp || 0);
      const studyMinutes = Math.max(lvlSummary?.studyMinutes || 0, comm?.studyMinutes || 0);
      const exercisesCount = Math.max(lvlSummary?.exercisesCount || 0, comm?.exercisesCount || 0);
      const examsCount = Math.max(lvlSummary?.examsCount || 0, comm?.examsCount || 0);

      const authSource: AdminStudentSummary["authSource"] = acc
        ? acc.isGoogleLinked
          ? "google"
          : acc.isQuickGuest
            ? "guest"
            : "password"
        : "community";

      const email = acc?.email || ext?.contactEmail || "";
      const phone = acc?.phone || ext?.phone;
      const displayName = resolveClearStudentName({
        uid,
        displayName: acc?.displayName || comm?.displayName || "",
        email,
        phone,
        isQuickGuest: acc?.isQuickGuest,
        authSource,
      });
      const birthDate = acc?.birthDate || ext?.birthDate;
      const address = acc?.address || ext?.address;
      const photoURL = acc?.photoURL || comm?.photoURL || "";
      const lastActiveAt =
        comm?.lastActiveAt || comm?.updatedAt || acc?.updatedAt || ext?.updatedAt || "";
      const createdAt = acc?.createdAt || comm?.updatedAt || ext?.updatedAt || "";
      const updatedAt = [acc?.updatedAt || "", comm?.updatedAt || "", ctrl.updatedAt || ""]
        .filter(Boolean)
        .sort()
        .pop() || "";

      members.push({
        uid,
        displayName,
        email,
        ...(phone ? { phone } : {}),
        ...(birthDate ? { birthDate } : {}),
        ...(address ? { address } : {}),
        ...(photoURL ? { photoURL } : {}),
        preferredLevel: Math.max(1, Math.min(9, acc?.preferredLevel || comm?.preferredLevel || 1)),
        userLevel,
        levelTitle: getLevelTitle(userLevel),
        totalXp,
        studyMinutes,
        exercisesCount,
        examsCount,
        masteredWordsCount: Array.isArray(prog?.masteredWordIds) ? prog.masteredWordIds.length : 0,
        writtenCharsCount: Array.isArray(prog?.writtenChars) ? prog.writtenChars.length : 0,
        spokenCount: Array.isArray(prog?.spokenItemIds) ? prog.spokenItemIds.length : 0,
        listenedCount: Array.isArray(prog?.listenedTrackIds) ? prog.listenedTrackIds.length : 0,
        dialoguesCount: Array.isArray(prog?.dialogueCompletedIds)
          ? prog.dialogueCompletedIds.length
          : 0,
        customWordsCount: acc?.customWordsCount || 0,
        drillCorrect: Math.max(0, Number(prog?.drillCorrect || 0)),
        drillTotal: Math.max(0, Number(prog?.drillTotal || 0)),
        authSource,
        hasLocalPassword: Boolean(acc?.hasLocalPassword),
        isGoogleLinked: Boolean(acc?.isGoogleLinked),
        isOnline: Boolean(comm?.computedOnline),
        lastActiveAt,
        createdAt,
        updatedAt,
        role: ctrl.role,
        vipTier: ctrl.vipTier,
        ...(ctrl.vipExpiresAt ? { vipExpiresAt: ctrl.vipExpiresAt } : {}),
        balanceVnd: Math.max(0, Math.floor(Number(ctrl.balanceVnd || 0))),
        totalDepositedVnd: Math.max(0, Math.floor(Number(depositedByUser[uid] || ctrl.totalDepositedVnd || 0))),
        isSuspended: Boolean(ctrl.isSuspended),
        canUseAi: ctrl.canUseAi !== false,
        canChatTeachers: ctrl.canChatTeachers !== false,
        ...(ctrl.adminNote ? { adminNote: ctrl.adminNote } : {}),
      });
    }

    members.sort((a, b) => {
      if (b.lastActiveAt !== a.lastActiveAt) {
        return (b.lastActiveAt || "").localeCompare(a.lastActiveAt || "");
      }
      return b.totalXp - a.totalXp;
    });

    const stats = members.reduce(
      (acc, m) => {
        acc.totalStudents += 1;
        if (m.isOnline) acc.onlineCount += 1;
        const vipRank = getVipAccessRank(m.vipTier, m.vipExpiresAt, false);
        if (vipRank >= 1 || m.role === "vip") acc.vipCount += 1;
        if (m.vipTier === "vip1") acc.vip1Count += 1;
        else if (m.vipTier === "vip2") acc.vip2Count += 1;
        else if (m.vipTier === "vip3" || m.vipTier === "vip_lifetime") acc.vip3Count += 1;
        if (m.isSuspended) acc.suspendedCount += 1;
        if (m.authSource === "google" || m.isGoogleLinked) acc.googleCount += 1;
        else if (m.authSource === "password") acc.passwordCount += 1;
        else if (m.authSource === "guest") acc.guestCount += 1;
        acc.totalBalanceVnd += m.balanceVnd;
        acc.totalDepositedVnd += m.totalDepositedVnd;
        acc.totalStudyMinutes += m.studyMinutes;
        acc.totalExercises += m.exercisesCount;
        acc.totalExams += m.examsCount;
        return acc;
      },
      {
        totalStudents: 0,
        onlineCount: 0,
        vipCount: 0,
        vip1Count: 0,
        vip2Count: 0,
        vip3Count: 0,
        suspendedCount: 0,
        googleCount: 0,
        passwordCount: 0,
        guestCount: 0,
        totalBalanceVnd: 0,
        totalDepositedVnd: 0,
        pendingTopUpsCount: pendingTopUps.length,
        pendingTopUpsAmountVnd: pendingTopUps.reduce((s, r) => s + r.amountVnd, 0),
        unreadSupportChatsCount,
        totalStudyMinutes: 0,
        totalExercises: 0,
        totalExams: 0,
      }
    );

    safeSyncUsersDatabaseSnapshot();
    res.json({
      stats,
      members,
      auditLogs: getAuditLogs(150),
      bankConfig: getBankConfig(),
      syncedAt: new Date().toISOString(),
    });
  });

  app.get("/api/admin/members/:uid/history", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const uid = String(req.params.uid || "").trim();
    if (!uid || uid.length > 128) {
      res.status(400).json({ error: "Mã học viên không hợp lệ." });
      return;
    }

    const acc = getAccountForAdmin(uid);
    const comm = readAllCommunityMembersForAdmin().find((c) => c.uid === uid);
    if (!acc && !comm) {
      res.status(404).json({ error: "Không tìm thấy học viên này." });
      return;
    }

    const prog = acc?.progress;
    const lvlSummary = prog
      ? computeUserLevelSummary(prog as unknown as Partial<LearningProgress>)
      : null;

    res.json({
      uid,
      displayName: acc?.displayName || comm?.displayName || `Học viên ${uid.slice(0, 6)}`,
      dailyActivity: (prog?.dailyActivity && typeof prog.dailyActivity === "object"
        ? prog.dailyActivity
        : {}) as Record<string, { minutes: number; exercises: number; exams: number }>,
      examAttempts: (prog?.examAttempts && typeof prog.examAttempts === "object"
        ? prog.examAttempts
        : {}) as Record<string, unknown>,
      drillCorrect: Math.max(0, Number(prog?.drillCorrect || 0)),
      drillTotal: Math.max(0, Number(prog?.drillTotal || 0)),
      masteredWordsCount: Array.isArray(prog?.masteredWordIds) ? prog.masteredWordIds.length : 0,
      writtenCharsCount: Array.isArray(prog?.writtenChars) ? prog.writtenChars.length : 0,
      spokenCount: Array.isArray(prog?.spokenItemIds) ? prog.spokenItemIds.length : 0,
      listenedCount: Array.isArray(prog?.listenedTrackIds) ? prog.listenedTrackIds.length : 0,
      dialoguesCount: Array.isArray(prog?.dialogueCompletedIds)
        ? prog.dialogueCompletedIds.length
        : 0,
      customWordsCount: acc?.customWordsCount || 0,
      studyMinutes: Math.max(lvlSummary?.studyMinutes || 0, comm?.studyMinutes || 0),
      exercisesCount: Math.max(lvlSummary?.exercisesCount || 0, comm?.exercisesCount || 0),
      examsCount: Math.max(lvlSummary?.examsCount || 0, comm?.examsCount || 0),
      auditLogs: getAuditLogsForMember(uid, 80),
    });
  });

  app.patch("/api/admin/members/:uid/controls", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const uid = String(req.params.uid || "").trim();
    if (!uid || uid.length > 128) {
      res.status(400).json({ error: "Mã học viên không hợp lệ." });
      return;
    }

    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const acc = getAccountForAdmin(uid);
    const comm = readAllCommunityMembersForAdmin().find((c) => c.uid === uid);
    const targetName =
      (typeof body.displayName === "string" && body.displayName.trim()) ||
      acc?.displayName ||
      comm?.displayName ||
      `Học viên ${uid.slice(0, 6)}`;

    let profileChanged = false;
    const profileNotes: string[] = [];
    if (body.displayName !== undefined || body.preferredLevel !== undefined) {
      const basicPatch: { displayName?: string; preferredLevel?: number } = {};
      if (typeof body.displayName === "string") {
        basicPatch.displayName = body.displayName;
      }
      if (body.preferredLevel !== undefined) {
        const lvl = Number(body.preferredLevel);
        if (!Number.isFinite(lvl) || lvl < 1 || lvl > 9) {
          res.status(400).json({ error: "Cấp độ HSK phải từ 1 đến 9." });
          return;
        }
        basicPatch.preferredLevel = Math.floor(lvl);
      }

      const accRes = adminUpdateAccountBasic(uid, basicPatch);
      const commChanged = adminUpdateCommunityMemberBasic(uid, basicPatch);
      if (accRes.updated || commChanged) {
        profileChanged = true;
        if (basicPatch.displayName) profileNotes.push(`Tên: ${basicPatch.displayName.trim()}`);
        if (basicPatch.preferredLevel) profileNotes.push(`HSK ${basicPatch.preferredLevel}`);
      }
    }

    const ctrlRes = updateMemberControl(
      uid,
      {
        role: body.role,
        vipTier: body.vipTier,
        vipExpiresAt: body.vipExpiresAt,
        balanceVnd: body.balanceVnd,
        balanceDelta: body.balanceDelta,
        isSuspended: body.isSuspended,
        canUseAi: body.canUseAi,
        canChatTeachers: body.canChatTeachers,
        adminNote: body.adminNote,
      },
      admin.email,
      targetName
    );

    if ("error" in ctrlRes) {
      res.status(ctrlRes.status).json({ error: ctrlRes.error });
      return;
    }

    let profileAudit = null;
    if (profileChanged && profileNotes.length > 0) {
      profileAudit = appendAuditLog({
        targetUid: uid,
        targetName,
        action: "update_profile",
        summaryVi: `Cập nhật hồ sơ: ${profileNotes.join(" · ")}`,
        actorEmail: admin.email,
      });
    }

    safeSyncUsersDatabaseSnapshot();
    res.json({
      ok: true,
      control: ctrlRes.control,
      auditLog: ctrlRes.auditLog || profileAudit,
      changedFields: ctrlRes.changedFields,
    });
  });

  app.post("/api/admin/members/:uid/password", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const uid = String(req.params.uid || "").trim();
    if (!uid || uid.length > 128) {
      res.status(400).json({ error: "Mã học viên không hợp lệ." });
      return;
    }

    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    const fallbackEmail = typeof req.body?.email === "string" ? req.body.email : undefined;
    const fallbackName = typeof req.body?.displayName === "string" ? req.body.displayName : undefined;
    const acc = getAccountForAdmin(uid);
    const comm = readAllCommunityMembersForAdmin().find((c) => c.uid === uid);

    const pwRes = adminSetAccountPassword(uid, newPassword, {
      displayName: acc?.displayName || comm?.displayName || fallbackName,
      email: acc?.email || fallbackEmail,
      photoURL: acc?.photoURL || comm?.photoURL,
    });

    if ("error" in pwRes) {
      res.status(pwRes.status).json({ error: pwRes.error });
      return;
    }

    const targetName =
      acc?.displayName || comm?.displayName || fallbackName || `Học viên ${uid.slice(0, 6)}`;
    // Never log or store plaintext password in audit logs
    const auditLog = appendAuditLog({
      targetUid: uid,
      targetName,
      action: "reset_password",
      summaryVi: pwRes.createdLocalMirror
        ? "Tạo và đặt mật khẩu đăng nhập nội bộ mới cho học viên"
        : "Đặt lại mật khẩu mới (đã thu hồi phiên thiết bị cũ)",
      actorEmail: admin.email,
      after: { passwordUpdatedAt: pwRes.passwordUpdatedAt },
    });

    safeSyncUsersDatabaseSnapshot();
    res.json({
      ok: true,
      passwordUpdatedAt: pwRes.passwordUpdatedAt,
      createdLocalMirror: pwRes.createdLocalMirror,
      auditLog,
    });
  });

  // ==================== UNIFIED USERS DATABASE (.data/users_database.json) ====================
  app.get("/api/admin/users-db", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;
    try {
      await hydrateCommunityFromFirestore({ force: true, authToken: admin.token });
    } catch {
      // Fall back gracefully to local server stores
    }
    try {
      const snapshot = syncUsersDatabaseSnapshot();
      res.json(snapshot);
    } catch (err) {
      console.error("Users DB read error:", err);
      res.status(500).json({ error: "Không thể đọc tệp cơ sở dữ liệu người dùng." });
    }
  });

  app.post("/api/admin/users-db/sync", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;
    try {
      await hydrateCommunityFromFirestore({ force: true, authToken: admin.token });
    } catch {
      // ignore hydrate error and rebuild from local files
    }
    try {
      const snapshot = syncUsersDatabaseSnapshot();
      res.json(snapshot);
    } catch (err) {
      console.error("Users DB sync error:", err);
      res.status(500).json({ error: "Không thể đồng bộ tệp cơ sở dữ liệu người dùng." });
    }
  });

  app.post("/api/admin/users-db/users", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const created = adminCreateUserAccount({
      uid: typeof body.uid === "string" ? body.uid : undefined,
      displayName: typeof body.displayName === "string" ? body.displayName : "",
      email: typeof body.email === "string" ? body.email : "",
      phone: typeof body.phone === "string" ? body.phone : undefined,
      birthDate: typeof body.birthDate === "string" ? body.birthDate : undefined,
      address: typeof body.address === "string" ? body.address : undefined,
      preferredLevel:
        body.preferredLevel !== undefined ? Number(body.preferredLevel) : undefined,
      password: typeof body.password === "string" && body.password ? body.password : undefined,
      isGoogleLinked: Boolean(body.isGoogleLinked),
      isQuickGuest: Boolean(body.isQuickGuest),
    });

    if ("error" in created) {
      res.status(created.status).json({ error: created.error });
      return;
    }

    const ctrlRes = updateMemberControl(
      created.account.uid,
      {
        role: body.role,
        vipTier: body.vipTier,
        vipExpiresAt: body.vipExpiresAt,
        trialExpiresAt: body.trialExpiresAt,
        balanceVnd: body.balanceVnd,
        isSuspended: body.isSuspended,
        canUseAi: body.canUseAi,
        canChatTeachers: body.canChatTeachers,
        adminNote: body.adminNote,
      },
      admin.email,
      created.account.displayName
    );

    if ("error" in ctrlRes) {
      adminDeleteAccountRecord(created.account.uid);
      res.status(ctrlRes.status).json({ error: ctrlRes.error });
      return;
    }

    const auditLog = appendAuditLog({
      targetUid: created.account.uid,
      targetName: created.account.displayName,
      action: "create_user",
      summaryVi: `Thêm user mới vào cơ sở dữ liệu (${created.account.email})`,
      actorEmail: admin.email,
      after: {
        uid: created.account.uid,
        displayName: created.account.displayName,
        email: created.account.email,
        vipTier: ctrlRes.control.vipTier,
        balanceVnd: ctrlRes.control.balanceVnd,
      },
    });

    const snapshot = syncUsersDatabaseSnapshot();
    const record = snapshot.users.find((u) => u.uid === created.account.uid) || null;
    res.status(201).json({
      ok: true,
      user: record,
      snapshotMeta: {
        filePath: snapshot.filePath,
        updatedAt: snapshot.updatedAt,
        totalUsers: snapshot.totalUsers,
      },
      auditLog,
    });
  });

  app.patch("/api/admin/users-db/users/:uid", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const uid = String(req.params.uid || "").trim();
    if (!/^[A-Za-z0-9_:-]{1,128}$/.test(uid)) {
      res.status(400).json({ error: "Mã định danh user không hợp lệ." });
      return;
    }

    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const existingAcc = getAccountForAdmin(uid);
    const existingComm = readAllCommunityMembersForAdmin().find((c) => c.uid === uid);
    const targetEmail = (existingAcc?.email || "").trim().toLowerCase();

    if (targetEmail === OWNER_ADMIN_EMAIL && body.isSuspended === true) {
      res.status(400).json({ error: "Không thể tạm khóa tài khoản Chủ sở hữu hệ thống." });
      return;
    }

    const profileRes = adminUpsertFullProfile(uid, {
      displayName: typeof body.displayName === "string" ? body.displayName : undefined,
      email: typeof body.email === "string" ? body.email : undefined,
      phone: typeof body.phone === "string" ? body.phone : undefined,
      birthDate: typeof body.birthDate === "string" ? body.birthDate : undefined,
      address: typeof body.address === "string" ? body.address : undefined,
      photoURL: typeof body.photoURL === "string" ? body.photoURL : undefined,
      preferredLevel:
        body.preferredLevel !== undefined ? Number(body.preferredLevel) : undefined,
    });

    if ("error" in profileRes) {
      res.status(profileRes.status).json({ error: profileRes.error });
      return;
    }

    if (body.displayName !== undefined || body.preferredLevel !== undefined) {
      adminUpdateCommunityMemberBasic(uid, {
        displayName: typeof body.displayName === "string" ? body.displayName : undefined,
        preferredLevel:
          body.preferredLevel !== undefined ? Math.floor(Number(body.preferredLevel)) : undefined,
      });
    }

    const targetName =
      (typeof body.displayName === "string" && body.displayName.trim()) ||
      existingAcc?.displayName ||
      existingComm?.displayName ||
      `Học viên ${uid.slice(0, 6)}`;

    const ctrlRes = updateMemberControl(
      uid,
      {
        role: body.role,
        vipTier: body.vipTier,
        vipExpiresAt: body.vipExpiresAt,
        trialExpiresAt: body.trialExpiresAt,
        balanceVnd: body.balanceVnd,
        balanceDelta: body.balanceDelta,
        isSuspended: body.isSuspended,
        canUseAi: body.canUseAi,
        canChatTeachers: body.canChatTeachers,
        adminNote: body.adminNote,
      },
      admin.email,
      targetName
    );

    if ("error" in ctrlRes) {
      res.status(ctrlRes.status).json({ error: ctrlRes.error });
      return;
    }

    let passwordUpdated = false;
    if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
      const pwRes = adminSetAccountPassword(uid, body.newPassword, {
        displayName: targetName,
        email:
          (typeof body.email === "string" && body.email.trim()) ||
          existingAcc?.email ||
          undefined,
      });
      if ("error" in pwRes) {
        res.status(pwRes.status).json({ error: pwRes.error });
        return;
      }
      passwordUpdated = true;
      appendAuditLog({
        targetUid: uid,
        targetName,
        action: "reset_password",
        summaryVi: "Đặt lại mật khẩu từ trình quản lý Cơ sở dữ liệu Users",
        actorEmail: admin.email,
        after: { passwordUpdatedAt: pwRes.passwordUpdatedAt },
      });
    }

    let profileAudit = null;
    if (profileRes.changedFields.length > 0) {
      profileAudit = appendAuditLog({
        targetUid: uid,
        targetName,
        action: "update_profile",
        summaryVi: `Cập nhật DB hồ sơ: ${profileRes.changedFields.join(", ")}`,
        actorEmail: admin.email,
      });
    }

    const snapshot = syncUsersDatabaseSnapshot();
    const record = snapshot.users.find((u) => u.uid === uid) || null;
    res.json({
      ok: true,
      user: record,
      changedFields: Array.from(
        new Set([
          ...profileRes.changedFields,
          ...ctrlRes.changedFields,
          ...(passwordUpdated ? ["password"] : []),
        ])
      ),
      snapshotMeta: {
        filePath: snapshot.filePath,
        updatedAt: snapshot.updatedAt,
        totalUsers: snapshot.totalUsers,
      },
      auditLog: ctrlRes.auditLog || profileAudit,
    });
  });

  app.delete("/api/admin/users-db/users/:uid", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const uid = String(req.params.uid || "").trim();
    if (!/^[A-Za-z0-9_:-]{1,128}$/.test(uid)) {
      res.status(400).json({ error: "Mã định danh user không hợp lệ." });
      return;
    }

    if (uid === admin.uid) {
      res.status(400).json({ error: "Không thể tự xóa tài khoản quản trị đang đăng nhập." });
      return;
    }

    const acc = getAccountForAdmin(uid);
    const comm = readAllCommunityMembersForAdmin().find((c) => c.uid === uid);
    if ((acc?.email || "").trim().toLowerCase() === OWNER_ADMIN_EMAIL) {
      res.status(400).json({ error: "Không thể xóa tài khoản Chủ sở hữu hệ thống." });
      return;
    }

    const targetName = acc?.displayName || comm?.displayName || `Học viên ${uid.slice(0, 6)}`;
    const accDeleted = adminDeleteAccountRecord(uid);
    const commDeleted = adminDeleteCommunityMember(uid);
    const ctrlDeleted = deleteMemberControl(uid);

    if (!accDeleted.deletedAccount && !accDeleted.deletedExtended && !commDeleted && !ctrlDeleted) {
      res.status(404).json({ error: "Không tìm thấy user này trong cơ sở dữ liệu." });
      return;
    }

    const auditLog = appendAuditLog({
      targetUid: uid,
      targetName,
      action: "delete_user",
      summaryVi: `Xóa bản ghi user khỏi cơ sở dữ liệu (${acc?.email || uid})`,
      actorEmail: admin.email,
      before: { uid, displayName: targetName, email: acc?.email || "" },
    });

    const snapshot = syncUsersDatabaseSnapshot();
    res.json({
      ok: true,
      deletedUid: uid,
      snapshotMeta: {
        filePath: snapshot.filePath,
        updatedAt: snapshot.updatedAt,
        totalUsers: snapshot.totalUsers,
      },
      auditLog,
    });
  });

  app.get("/api/admin/users-db/export", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const format = String(req.query.format || "json").trim().toLowerCase();
    const snapshot = syncUsersDatabaseSnapshot();
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      const csv = serializeUsersDbToCsv(snapshot.users);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="users_database_${dateStamp}.csv"`
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(csv);
      return;
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="users_database_${dateStamp}.json"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(JSON.stringify(snapshot, null, 2));
  });

  app.post("/api/admin/users-db/import", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const validated = parseAndValidateUsersDbImport(req.body);
    if ("error" in validated) {
      res.status(validated.status).json({ error: validated.error });
      return;
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of validated.items) {
      const existingAcc = getAccountForAdmin(item.uid);
      const isOwnerTarget = (existingAcc?.email || "").trim().toLowerCase() === OWNER_ADMIN_EMAIL;

      if (!existingAcc && item.email && item.displayName) {
        const created = adminCreateUserAccount({
          uid: item.uid,
          displayName: item.displayName,
          email: item.email,
          phone: item.phone,
          birthDate: item.birthDate,
          address: item.address,
          preferredLevel: item.preferredLevel,
        });
        if ("ok" in created && created.ok) {
          createdCount += 1;
        } else {
          // If email belongs to another UID, update safe controls/profile only
          const prof = adminUpsertFullProfile(item.uid, {
            displayName: item.displayName,
            phone: item.phone,
            birthDate: item.birthDate,
            address: item.address,
            photoURL: item.photoURL,
            preferredLevel: item.preferredLevel,
          });
          if ("ok" in prof && prof.changedFields.length > 0) updatedCount += 1;
          else skippedCount += 1;
        }
      } else {
        const prof = adminUpsertFullProfile(item.uid, {
          displayName: item.displayName,
          email: item.email,
          phone: item.phone,
          birthDate: item.birthDate,
          address: item.address,
          photoURL: item.photoURL,
          preferredLevel: item.preferredLevel,
        });
        if (item.displayName !== undefined || item.preferredLevel !== undefined) {
          adminUpdateCommunityMemberBasic(item.uid, {
            displayName: item.displayName,
            preferredLevel: item.preferredLevel,
          });
        }
        if ("ok" in prof && prof.changedFields.length > 0) updatedCount += 1;
      }

      const ctrlRes = updateMemberControl(
        item.uid,
        {
          role: item.role,
          vipTier: item.vipTier,
          vipExpiresAt: item.vipExpiresAt,
          trialExpiresAt: item.trialExpiresAt,
          balanceVnd: item.balanceVnd,
          isSuspended: isOwnerTarget ? false : item.isSuspended,
          canUseAi: item.canUseAi,
          canChatTeachers: item.canChatTeachers,
          adminNote: item.adminNote,
        },
        admin.email,
        item.displayName || existingAcc?.displayName || `Học viên ${item.uid.slice(0, 6)}`
      );
      if ("control" in ctrlRes && ctrlRes.changedFields.length > 0) {
        updatedCount += 1;
      }
    }

    const auditLog = appendAuditLog({
      targetUid: "users_database",
      targetName: "Cơ sở dữ liệu Users",
      action: "import_users_db",
      summaryVi: `Nhập JSON: tạo mới ${createdCount}, cập nhật ${updatedCount}, bỏ qua ${skippedCount} bản ghi`,
      actorEmail: admin.email,
    });

    const snapshot = syncUsersDatabaseSnapshot();
    res.json({
      ok: true,
      createdCount,
      updatedCount,
      skippedCount,
      snapshot,
      auditLog,
    });
  });

  // === Student VIP, Top-up Requests & Server-Authoritative Purchase APIs ===
  type ResolvedIdentity = {
    uid: string;
    isAdmin: boolean;
    email?: string;
    displayName: string;
    photoURL?: string;
  };

  const resolveTokenIdentity = async (token: string): Promise<ResolvedIdentity | null> => {
    const clean = String(token || "").trim();
    if (!clean) return null;

    const fbDecoded = await verifyFirebaseIdToken(clean).catch(() => null);
    if (fbDecoded && fbDecoded.uid) {
      const acc = getAccountData(fbDecoded.uid);
      return {
        uid: fbDecoded.uid,
        isAdmin: isOwnerAdminEmail(fbDecoded.email, fbDecoded.emailVerified),
        email: fbDecoded.email,
        displayName:
          acc?.displayName ||
          fbDecoded.name ||
          (fbDecoded.email ? fbDecoded.email.split("@")[0] : `Học viên ${fbDecoded.uid.slice(0, 6)}`),
        photoURL: acc?.photoURL || fbDecoded.picture,
      };
    }

    const customUid = verifySessionToken(clean);
    if (customUid) {
      const acc = getAccountData(customUid);
      if (acc) {
        return {
          uid: customUid,
          isAdmin: false,
          email: acc.email,
          displayName: acc.displayName || `Học viên ${customUid.slice(0, 6)}`,
          photoURL: acc.photoURL,
        };
      }
    }
    return null;
  };

  const resolveCallerAdminFlag = async (req: express.Request): Promise<ResolvedIdentity | null> => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    return resolveTokenIdentity(token);
  };

  // === Real-Time Online Support Chat Hub (WebSocket on /ws/support-chat) ===
  const adminSockets = new Set<WebSocket>();
  const studentSockets = new Map<string, Set<WebSocket>>();

  const safeWsSend = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // ignore transient socket send errors
      }
    }
  };

  const getPresenceSnapshot = () => ({
    adminOnline: adminSockets.size > 0,
    onlineStudentUids: Array.from(studentSockets.keys()).filter(
      (uid) => (studentSockets.get(uid)?.size || 0) > 0
    ),
  });

  const broadcastPresence = () => {
    const snap = getPresenceSnapshot();
    const adminMsg = { type: "presence", ...snap };
    for (const ws of adminSockets) safeWsSend(ws, adminMsg);
    const studentMsg = { type: "presence", adminOnline: snap.adminOnline };
    for (const set of studentSockets.values()) {
      for (const ws of set) safeWsSend(ws, studentMsg);
    }
  };

  const broadcastToParticipant = (targetStudentUid: string, payload: unknown) => {
    for (const ws of adminSockets) safeWsSend(ws, payload);
    const sSet = studentSockets.get(targetStudentUid);
    if (sSet) {
      for (const ws of sSet) safeWsSend(ws, payload);
    }
  };

  app.get("/api/vip/status", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập để xem thông tin VIP và số dư." });
      return;
    }

    const acc = getAccountData(caller.uid);
    const ctrl = caller.isAdmin
      ? getMemberControl(caller.uid)
      : ensureMemberTrial(caller.uid, acc?.createdAt);
    const depositedByUser = getTotalDepositedByUserMap();
    const vipTier = caller.isAdmin ? "vip3" : ctrl.vipTier;
    const paidRank = getVipAccessRank(vipTier, ctrl.vipExpiresAt, caller.isAdmin);
    const trialActive = !caller.isAdmin && isTrialCurrentlyActive(ctrl.trialExpiresAt, vipTier, ctrl.vipExpiresAt, false);
    const trialExpMs = ctrl.trialExpiresAt ? Date.parse(ctrl.trialExpiresAt) : NaN;
    const trialExpired =
      !caller.isAdmin &&
      paidRank === 0 &&
      Number.isFinite(trialExpMs) &&
      trialExpMs <= Date.now();
    const todayUtc = getTodayUtcDateKey();
    const teacherTurnsUsedToday =
      ctrl.teacherTrialDate === todayUtc ? Math.max(0, Math.floor(ctrl.teacherTrialCount || 0)) : 0;
    const topUpRequests = listTopUpRequestsForUser(caller.uid, 30);

    res.json({
      uid: caller.uid,
      role: caller.isAdmin ? "admin" : ctrl.role,
      vipTier,
      ...(ctrl.vipExpiresAt && !caller.isAdmin ? { vipExpiresAt: ctrl.vipExpiresAt } : {}),
      ...(ctrl.trialStartedAt && !caller.isAdmin ? { trialStartedAt: ctrl.trialStartedAt } : {}),
      ...(ctrl.trialExpiresAt && !caller.isAdmin ? { trialExpiresAt: ctrl.trialExpiresAt } : {}),
      trialActive,
      trialExpired,
      trialLimits: {
        percentCap: TRIAL_LIMITS.percentCap,
        allowedMaxHskLevel: TRIAL_LIMITS.allowedMaxHskLevel,
        lessonsPerLevel: TRIAL_LIMITS.lessonsPerLevel,
        listeningsPerLevel: TRIAL_LIMITS.listeningsPerLevel,
        examsPerLevel: TRIAL_LIMITS.examsPerLevel,
        teacherTurnsPerDay: TRIAL_LIMITS.teacherTurnsPerDay,
        teacherTurnsUsedToday,
      },
      balanceVnd: Math.max(0, Math.floor(Number(ctrl.balanceVnd || 0))),
      totalDepositedVnd: Math.max(
        0,
        Math.floor(Number(depositedByUser[caller.uid] || ctrl.totalDepositedVnd || 0))
      ),
      isSuspended: Boolean(ctrl.isSuspended) && !caller.isAdmin,
      canUseAi: caller.isAdmin ? true : ctrl.canUseAi !== false,
      canChatTeachers: caller.isAdmin ? true : ctrl.canChatTeachers !== false,
      bankConfig: getBankConfig(),
      topUpRequests,
    });
  });

  app.post("/api/vip/topup-request", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập để gửi yêu cầu nạp tiền." });
      return;
    }

    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const created = createTopUpRequest({
      uid: caller.uid,
      displayName: caller.displayName,
      email: caller.email || "",
      amountVnd: Number(body.amountVnd),
      targetVipTier: typeof body.targetVipTier === "string" ? body.targetVipTier : undefined,
      durationDays: body.durationDays,
      note: typeof body.note === "string" ? body.note : undefined,
      transferCode: typeof body.transferCode === "string" ? body.transferCode : undefined,
      billImageDataUrl: body.billImageDataUrl,
      billFileName: body.billFileName,
    });

    if ("error" in created) {
      res.status(created.status).json({ error: created.error });
      return;
    }

    broadcastToParticipant(caller.uid, { type: "topup_updated", request: created.request });

    res.status(201).json({
      ok: true,
      request: created.request,
      bankConfig: getBankConfig(),
    });
  });

  app.post("/api/vip/topup-request/:id/bill", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập để tải ảnh bill." });
      return;
    }

    const requestId = String(req.params.id || "").trim();
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const updated = attachTopUpBillImage({
      requestId,
      callerUid: caller.uid,
      billImageDataUrl: body.billImageDataUrl,
      billFileName: body.billFileName,
    });

    if ("error" in updated) {
      res.status(updated.status).json({ error: updated.error });
      return;
    }

    broadcastToParticipant(caller.uid, { type: "topup_updated", request: updated.request });

    res.json({
      ok: true,
      request: updated.request,
    });
  });

  app.post("/api/vip/purchase", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập để nâng cấp VIP." });
      return;
    }

    const planId = String(req.body?.planId || "").trim();
    const durationDays = req.body?.durationDays ?? 30;
    const result = purchaseVipWithBalance(caller.uid, planId, caller.displayName, durationDays);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      ok: true,
      control: result.control,
      durationDays: result.durationDays,
      priceVnd: result.priceVnd,
      entitlements: getVipEntitlements(
        result.control.vipTier,
        result.control.vipExpiresAt,
        caller.isAdmin,
        result.control.trialExpiresAt
      ),
      plan: VIP_PLANS.find((p) => p.id === result.control.vipTier),
      auditLog: result.auditLog,
    });
  });

  // === Owner-Admin Top-up Approval & Bank Config APIs ===
  app.get("/api/admin/topups", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const rawRequests = listTopUpRequests(300);
    const extProfilesMap = readAllExtendedProfilesForAdmin();
    const commMap = new Map(readAllCommunityMembersForAdmin().map((c) => [c.uid, c]));
    const requests = rawRequests.map((r) => {
      const acc = getAccountForAdmin(r.uid);
      const ext = extProfilesMap[r.uid];
      const comm = commMap.get(r.uid);
      const email = r.email || acc?.email || ext?.contactEmail || "";
      const phone = acc?.phone || ext?.phone || "";
      return {
        ...r,
        email,
        displayName: resolveClearStudentName({
          uid: r.uid,
          displayName: acc?.displayName || comm?.displayName || r.displayName,
          email,
          phone,
          isQuickGuest: acc?.isQuickGuest,
        }),
      };
    });
    const totalApprovedVnd = requests
      .filter((r) => r.status === "approved")
      .reduce((sum, r) => sum + r.amountVnd, 0);
    const pendingCount = requests.filter((r) => r.status === "pending").length;
    const pendingAmountVnd = requests
      .filter((r) => r.status === "pending")
      .reduce((sum, r) => sum + r.amountVnd, 0);

    res.json({
      requests,
      totalApprovedVnd,
      pendingCount,
      pendingAmountVnd,
      bankConfig: getBankConfig(),
    });
  });

  app.post("/api/admin/topups/:id/approve", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const requestId = String(req.params.id || "").trim();
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const autoActivateTargetVip = Boolean(body.autoActivateTargetVip);
    const confirmPackageDirectly = Boolean(body.confirmPackageDirectly);
    const overrideTierRaw = String(body.overrideVipTier || "").trim();
    const overrideVipTier =
      overrideTierRaw === "vip1" ||
      overrideTierRaw === "vip2" ||
      overrideTierRaw === "vip3" ||
      overrideTierRaw === "vip_lifetime"
        ? overrideTierRaw
        : undefined;
    const overrideDurationDays =
      body.overrideDurationDays !== undefined ? Number(body.overrideDurationDays) : undefined;
    const adminNote = typeof body.adminNote === "string" ? body.adminNote : undefined;

    const result = approveTopUpRequest(requestId, admin.email, {
      autoActivateTargetVip,
      confirmPackageDirectly,
      overrideVipTier,
      overrideDurationDays,
      adminNote,
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    broadcastToParticipant(result.request.uid, { type: "topup_updated", request: result.request });
    safeSyncUsersDatabaseSnapshot();

    res.json({
      ok: true,
      request: result.request,
      control: result.control,
      auditLog: result.auditLog,
    });
  });

  app.post("/api/admin/topups/:id/reject", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const requestId = String(req.params.id || "").trim();
    const adminNote = typeof req.body?.adminNote === "string" ? req.body.adminNote : undefined;

    const result = rejectTopUpRequest(requestId, admin.email, adminNote);
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    broadcastToParticipant(result.request.uid, { type: "topup_updated", request: result.request });

    res.json({
      ok: true,
      request: result.request,
      auditLog: result.auditLog,
    });
  });

  const handleUpdateBankConfig = async (req: express.Request, res: express.Response) => {
    try {
      const admin = await requireOwnerAdmin(req, res);
      if (!admin) return;

      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
      const result = updateBankConfig({
        bankName: typeof body.bankName === "string" ? body.bankName : undefined,
        bankBin: typeof body.bankBin === "string" ? body.bankBin : undefined,
        accountNumber: typeof body.accountNumber === "string" ? body.accountNumber : undefined,
        accountHolder: typeof body.accountHolder === "string" ? body.accountHolder : undefined,
        branch: typeof body.branch === "string" ? body.branch : undefined,
        transferNotePrefix:
          typeof body.transferNotePrefix === "string" ? body.transferNotePrefix : undefined,
        supportNote: typeof body.supportNote === "string" ? body.supportNote : undefined,
      });

      if ("error" in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({ ok: true, bankConfig: result.bankConfig });
    } catch (err) {
      console.error("[bank-config] Unexpected update error:", err);
      res.status(500).json({ error: "Không thể lưu thông tin ngân hàng lúc này. Vui lòng thử lại." });
    }
  };

  app.post("/api/admin/bank-config", handleUpdateBankConfig);
  app.put("/api/admin/bank-config", handleUpdateBankConfig);
  app.patch("/api/admin/bank-config", handleUpdateBankConfig);

  // === Support Chat APIs (Student <-> Owner Admin) ===
  app.get("/api/support-chat/threads", async (req, res) => {
    const admin = await requireOwnerAdmin(req, res);
    if (!admin) return;

    const extProfilesMap = readAllExtendedProfilesForAdmin();
    const commMap = new Map(readAllCommunityMembersForAdmin().map((c) => [c.uid, c]));
    const threads = listSupportThreads().map((t) => {
      const acc = getAccountForAdmin(t.studentUid);
      const ext = extProfilesMap[t.studentUid];
      const comm = commMap.get(t.studentUid);
      const studentEmail = t.studentEmail || acc?.email || ext?.contactEmail || "";
      const studentPhone = acc?.phone || ext?.phone || "";
      return {
        ...t,
        studentEmail,
        studentName: resolveClearStudentName({
          uid: t.studentUid,
          displayName: acc?.displayName || comm?.displayName || t.studentName,
          email: studentEmail,
          phone: studentPhone,
          isQuickGuest: acc?.isQuickGuest,
        }),
      };
    });
    const unreadTotal = threads.reduce((s, t) => s + t.unreadForAdmin, 0);
    res.json({ threads, unreadTotal, ...getPresenceSnapshot() });
  });

  app.get("/api/support-chat/thread", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập để mở hỗ trợ trực tuyến." });
      return;
    }

    const requestedStudentUid = String(req.query.studentUid || "").trim();
    const targetStudentUid = caller.isAdmin && requestedStudentUid ? requestedStudentUid : caller.uid;

    if (!caller.isAdmin && targetStudentUid !== caller.uid) {
      res.status(403).json({ error: "Bạn không có quyền xem cuộc trò chuyện này." });
      return;
    }

    const data = getSupportThreadWithMessages(targetStudentUid);
    const acc = getAccountForAdmin(targetStudentUid);
    const ext = readAllExtendedProfilesForAdmin()[targetStudentUid];
    const enrichedThread = data.thread
      ? (() => {
          const studentEmail = data.thread.studentEmail || acc?.email || ext?.contactEmail || "";
          return {
            ...data.thread,
            studentEmail,
            studentName: resolveClearStudentName({
              uid: targetStudentUid,
              displayName: acc?.displayName || data.thread.studentName,
              email: studentEmail,
              phone: acc?.phone || ext?.phone || "",
              isQuickGuest: acc?.isQuickGuest,
            }),
          };
        })()
      : null;
    const unreadCount = caller.isAdmin
      ? enrichedThread?.unreadForAdmin || 0
      : enrichedThread?.unreadForStudent || 0;

    res.json({
      studentUid: targetStudentUid,
      thread: enrichedThread,
      messages: data.messages,
      unreadCount,
      adminOnline: adminSockets.size > 0,
      studentOnline: (studentSockets.get(targetStudentUid)?.size || 0) > 0,
    });
  });

  app.post("/api/support-chat/messages", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập để gửi tin nhắn." });
      return;
    }

    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const text = typeof body.text === "string" ? body.text : "";
    const requestedStudentUid = typeof body.studentUid === "string" ? body.studentUid.trim() : "";

    const isAdminReply = caller.isAdmin && requestedStudentUid && requestedStudentUid !== caller.uid;
    const targetStudentUid = isAdminReply ? requestedStudentUid : caller.uid;

    if (!caller.isAdmin && requestedStudentUid && requestedStudentUid !== caller.uid) {
      res.status(403).json({ error: "Bạn chỉ có thể gửi tin nhắn trong cuộc trò chuyện của mình." });
      return;
    }

    const targetAcc = getAccountData(targetStudentUid);
    const result = sendSupportMessage({
      studentUid: targetStudentUid,
      studentName: isAdminReply
        ? targetAcc?.displayName || `Học viên ${targetStudentUid.slice(0, 6)}`
        : caller.displayName,
      studentEmail: isAdminReply ? targetAcc?.email : caller.email,
      studentPhotoURL: isAdminReply ? targetAcc?.photoURL : caller.photoURL,
      senderName: caller.isAdmin ? "Quản trị viên" : caller.displayName,
      senderRole: caller.isAdmin ? "admin" : "student",
      text,
    });

    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    broadcastToParticipant(targetStudentUid, {
      type: "support_message",
      thread: result.thread,
      message: result.message,
    });

    res.status(201).json({
      ok: true,
      thread: result.thread,
      message: result.message,
    });
  });

  app.post("/api/support-chat/mark-read", async (req, res) => {
    const caller = await resolveCallerAdminFlag(req);
    if (!caller) {
      res.status(401).json({ error: "Vui lòng đăng nhập." });
      return;
    }

    const requestedStudentUid = String(req.body?.studentUid || "").trim();
    const targetStudentUid = caller.isAdmin && requestedStudentUid ? requestedStudentUid : caller.uid;

    if (!caller.isAdmin && targetStudentUid !== caller.uid) {
      res.status(403).json({ error: "Không có quyền." });
      return;
    }

    markSupportThreadRead(targetStudentUid, caller.isAdmin ? "admin" : "student");
    broadcastToParticipant(targetStudentUid, {
      type: "support_read",
      studentUid: targetStudentUid,
      role: caller.isAdmin ? "admin" : "student",
    });
    res.json({ ok: true });
  });

  app.use("/api/*", (_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  app.use(
    "/assets/music",
    express.static(path.resolve(__dirname, "server", "media", "music"), {
      maxAge: "7d",
    })
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(distDir, "index.html"));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

  httpServer.on("upgrade", (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || "/", "http://localhost");
      if (reqUrl.pathname === "/ws/support-chat") {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit("connection", ws, req);
        });
        return;
      }
    } catch {
      // ignore invalid upgrade URL
    }
    // Let other upgrade handlers (if any) handle or leave untouched
  });

  wss.on("connection", (ws) => {
    let identity: ResolvedIdentity | null = null;
    const authTimer = setTimeout(() => {
      if (!identity) {
        try {
          ws.close(4001, "Auth timeout");
        } catch {
          // ignore
        }
      }
    }, 8000);

    const cleanup = () => {
      clearTimeout(authTimer);
      if (!identity) return;
      if (identity.isAdmin) {
        adminSockets.delete(ws);
      } else {
        const set = studentSockets.get(identity.uid);
        if (set) {
          set.delete(ws);
          if (set.size === 0) studentSockets.delete(identity.uid);
        }
      }
      broadcastPresence();
    };

    ws.on("close", cleanup);
    ws.on("error", cleanup);

    ws.on("message", async (rawData) => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(String(rawData || "{}")) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(parsed.type || "");
      if (type === "ping") {
        safeWsSend(ws, { type: "pong" });
        return;
      }

      if (!identity) {
        if (type !== "auth" || typeof parsed.token !== "string") {
          ws.close(4001, "Authentication required");
          return;
        }
        const verified = await resolveTokenIdentity(parsed.token);
        if (!verified) {
          safeWsSend(ws, { type: "auth_error", error: "Phiên đăng nhập không hợp lệ." });
          ws.close(4003, "Invalid token");
          return;
        }
        clearTimeout(authTimer);
        identity = verified;
        if (identity.isAdmin) {
          adminSockets.add(ws);
        } else {
          let set = studentSockets.get(identity.uid);
          if (!set) {
            set = new Set<WebSocket>();
            studentSockets.set(identity.uid, set);
          }
          set.add(ws);
        }
        const snap = getPresenceSnapshot();
        safeWsSend(ws, {
          type: "ready",
          uid: identity.uid,
          isAdmin: identity.isAdmin,
          adminOnline: snap.adminOnline,
          ...(identity.isAdmin ? { onlineStudentUids: snap.onlineStudentUids } : {}),
        });
        broadcastPresence();
        return;
      }

      if (type === "send_message") {
        const text = typeof parsed.text === "string" ? parsed.text : "";
        const reqStudentUid = typeof parsed.studentUid === "string" ? parsed.studentUid.trim() : "";
        const isAdminReply =
          identity.isAdmin && reqStudentUid.length > 0 && reqStudentUid !== identity.uid;
        const targetStudentUid = isAdminReply ? reqStudentUid : identity.uid;

        if (!identity.isAdmin && reqStudentUid && reqStudentUid !== identity.uid) {
          safeWsSend(ws, { type: "error", error: "Không có quyền gửi vào phòng này." });
          return;
        }

        const targetAcc = getAccountData(targetStudentUid);
        const result = sendSupportMessage({
          studentUid: targetStudentUid,
          studentName: isAdminReply
            ? targetAcc?.displayName || `Học viên ${targetStudentUid.slice(0, 6)}`
            : identity.displayName,
          studentEmail: isAdminReply ? targetAcc?.email : identity.email,
          studentPhotoURL: isAdminReply ? targetAcc?.photoURL : identity.photoURL,
          senderName: identity.isAdmin ? "Quản trị viên" : identity.displayName,
          senderRole: identity.isAdmin ? "admin" : "student",
          text,
        });
        if ("error" in result) {
          safeWsSend(ws, { type: "error", error: result.error });
          return;
        }
        broadcastToParticipant(targetStudentUid, {
          type: "support_message",
          thread: result.thread,
          message: result.message,
        });
        return;
      }

      if (type === "mark_read") {
        const reqStudentUid = typeof parsed.studentUid === "string" ? parsed.studentUid.trim() : "";
        const targetStudentUid =
          identity.isAdmin && reqStudentUid ? reqStudentUid : identity.uid;
        if (!identity.isAdmin && targetStudentUid !== identity.uid) return;
        markSupportThreadRead(targetStudentUid, identity.isAdmin ? "admin" : "student");
        broadcastToParticipant(targetStudentUid, {
          type: "support_read",
          studentUid: targetStudentUid,
          role: identity.isAdmin ? "admin" : "student",
        });
      }
    });
  });

  safeSyncUsersDatabaseSnapshot();

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Hán Ngữ HSK 3.0 server running at http://localhost:${PORT}`);
  });
}

startServer();
