import {
  TeacherGender,
  TeacherVoiceConfig,
  VoiceProfile,
  VoiceProfileId,
} from "../types/hsk";
import { clearGeminiQuotaExhausted } from "./geminiQuotaState";

// Realistic Mandarin Chinese speech playback using Gemini TTS
// with selectable voice profiles, client cache, and browser SpeechSynthesis fallback
export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: "girl_cute",
    label: "Bé gái dễ thương",
    description: "Giọng trong trẻo, ấm áp, ngữ điệu tự nhiên chuẩn phổ thông",
    prebuiltVoiceName: "Zephyr",
    stylePrompt:
      "Sweet, bright, genuinely warm young native Mandarin Chinese speaker with a soft smiling voice, natural tone sandhi, melodic rising-falling intonation, calm breath pauses at punctuation, and crystal-clear standard Putonghua.",
    fallbackPitch: 1.12,
  },
  {
    id: "female_gentle",
    label: "Nữ giáo viên dịu dàng",
    description: "Giọng nữ chuẩn Bắc Kinh ấm áp, giàu ngữ điệu, ngắt nghỉ tự nhiên",
    prebuiltVoiceName: "Kore",
    stylePrompt:
      "Warm, velvety, soothing young female native Beijing Mandarin teacher speaking with rich melodic intonation, authentic tone sandhi, gentle encouraging warmth, calm breath pauses, and silky four-tone clarity.",
    fallbackPitch: 1.02,
  },
  {
    id: "male_warm",
    label: "Nam phát thanh trầm ấm",
    description: "Giọng nam trưởng thành, trầm ấm, thư thái như phát thanh viên",
    prebuiltVoiceName: "Charon",
    stylePrompt:
      "Warm, empathetic, resonant adult male native Mandarin Chinese narrator with smooth baritone timbre, poised storytelling cadence, natural emotional stress, calm breath pauses, and refined Putonghua intonation.",
    fallbackPitch: 0.90,
  },
  {
    id: "male_youth",
    label: "Nam thanh niên năng động",
    description: "Giọng nam trẻ trung, thân thiện, nhịp nói mượt mà tự nhiên",
    prebuiltVoiceName: "Puck",
    stylePrompt:
      "Friendly, lively, relaxed young native Chinese man speaking authentic conversational standard Mandarin with gentle smiling inflection, smooth rhythmic flow, and crisp natural tones.",
    fallbackPitch: 0.96,
  },
  {
    id: "male_deep",
    label: "Nam trung niên điềm đạm",
    description: "Giọng nam điềm tĩnh, chậm rãi, ấm áp khi luyện nghe thi",
    prebuiltVoiceName: "Fenrir",
    stylePrompt:
      "Steady, serene, richly expressive mature male native Mandarin Chinese storyteller speaking unhurried standard Putonghua with warm chest resonance, generous graceful pauses, and noble clarity.",
    fallbackPitch: 0.85,
  },
];

const STORAGE_VOICE_KEY = "hanngu_hsk30_voice_v1";
const VOICE_CHANGE_EVENT = "hanngu-voice-change";

export function getSelectedVoiceId(): VoiceProfileId {
  if (typeof window === "undefined") return "girl_cute";
  try {
    const saved = localStorage.getItem(STORAGE_VOICE_KEY) as VoiceProfileId | null;
    if (saved && VOICE_PROFILES.some((v) => v.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage read error
  }
  return "girl_cute";
}

export function setSelectedVoiceId(voiceId: VoiceProfileId): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_VOICE_KEY, voiceId);
  } catch {
    // Ignore storage write error
  }
  window.dispatchEvent(new CustomEvent(VOICE_CHANGE_EVENT, { detail: voiceId }));
}

export function subscribeVoiceChange(
  callback: (voiceId: VoiceProfileId) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<VoiceProfileId>;
    callback(custom.detail || getSelectedVoiceId());
  };
  window.addEventListener(VOICE_CHANGE_EVENT, handler);
  return () => window.removeEventListener(VOICE_CHANGE_EVENT, handler);
}

export function getVoiceProfile(voiceId?: VoiceProfileId): VoiceProfile {
  const id = voiceId || getSelectedVoiceId();
  return VOICE_PROFILES.find((v) => v.id === id) || VOICE_PROFILES[0];
}

interface CachedTtsAudio {
  base64: string;
  mimeType: string;
}

const ttsClientCache = new Map<string, CachedTtsAudio>();
const ttsInFlightClient = new Map<string, Promise<CachedTtsAudio | null>>();
let activeAudioElement: HTMLAudioElement | null = null;
let sharedAudioElement: HTMLAudioElement | null = null;
let sharedAudioUnlocked = false;
let sharedPlaybackCtx: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeObjectUrl: string | null = null;
let activeTtsAbort: AbortController | null = null;
const activeSpeechUtterances = new Set<SpeechSynthesisUtterance>();
let lastSpeechCancelAt = 0;
let aiTtsCooldownUntil = 0;
let ttsNoticeMessage: string | null = null;
const TTS_NOTICE_EVENT = "hanngu-tts-notice-change";
const SILENT_WAV_DATA_URL =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

function hasChineseBrowserVoice(): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    const voices = window.speechSynthesis.getVoices();
    return voices.some((v) => v.lang.toLowerCase().startsWith("zh"));
  } catch {
    return false;
  }
}

function getOrCreateSharedAudioElement(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio();
    sharedAudioElement.setAttribute("playsinline", "true");
    sharedAudioElement.preload = "auto";
  }
  return sharedAudioElement;
}

function getOrCreatePlaybackAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedPlaybackCtx || sharedPlaybackCtx.state === "closed") {
    try {
      sharedPlaybackCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedPlaybackCtx;
}

async function ensureRunningPlaybackContext(): Promise<AudioContext | null> {
  if (typeof window === "undefined") return null;
  let ctx = getOrCreatePlaybackAudioContext();
  if (!ctx) return null;

  if (ctx.state === "running") {
    return ctx;
  }

  try {
    await Promise.race([
      ctx.resume().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 350)),
    ]);
  } catch {
    // ignore resume failure
  }

  if ((ctx.state as string) === "running") {
    return ctx;
  }

  // Recreate stuck/interrupted AudioContext (common after OS mic or phone call interruption)
  try {
    await ctx.close().catch(() => undefined);
  } catch {
    // ignore
  }
  if (sharedPlaybackCtx === ctx) {
    sharedPlaybackCtx = null;
  }
  ctx = getOrCreatePlaybackAudioContext();
  if (!ctx) return null;

  if (ctx.state !== "running") {
    try {
      await Promise.race([
        ctx.resume().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } catch {
      // ignore
    }
  }

  return ctx.state === "running" ? ctx : null;
}

export function unlockChineseAudio(): void {
  if (typeof window === "undefined") return;
  let ctx = getOrCreatePlaybackAudioContext();
  if (ctx && (ctx.state as string) === "interrupted") {
    try {
      void ctx.close().catch(() => undefined);
    } catch {
      // ignore
    }
    sharedPlaybackCtx = null;
    ctx = getOrCreatePlaybackAudioContext();
  }
  if (ctx) {
    if (ctx.state === "suspended" || (ctx.state as string) === "interrupted") {
      void ctx.resume().catch(() => undefined);
    }
    try {
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore silent buffer unlock failure
    }
  }

  // Gesture-unlock shared HTMLAudioElement once so async TTS/recorded playback stays permitted
  if (!sharedAudioUnlocked && !activeAudioElement) {
    const audio = getOrCreateSharedAudioElement();
    if (audio && audio.paused) {
      try {
        audio.muted = false;
        audio.volume = 0.001;
        audio.src = SILENT_WAV_DATA_URL;
        const p = audio.play();
        if (p && typeof p.then === "function") {
          void p
            .then(() => {
              if (!activeAudioElement) {
                audio.pause();
                audio.currentTime = 0;
              }
              sharedAudioUnlocked = true;
            })
            .catch(() => undefined);
        }
      } catch {
        // Ignore HTMLAudio unlock failure
      }
    }
  }
}

function revokeActiveObjectUrl(): void {
  if (activeObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // ignore
    }
  }
  activeObjectUrl = null;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/i, "").replace(/\s+/g, "");
  const binStr = atob(clean);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function createAudioPlaybackUrl(base64: string, mimeType: string): { url: string; isObjectUrl: boolean } {
  const cleanMime = String(mimeType || "audio/wav").split(";")[0].trim() || "audio/wav";
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    try {
      const bytes = base64ToUint8Array(base64);
      const bufferCopy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(bufferCopy).set(bytes);
      const blob = new Blob([bufferCopy], { type: cleanMime });
      const objUrl = URL.createObjectURL(blob);
      return { url: objUrl, isObjectUrl: true };
    } catch {
      // Fall back to data URI below
    }
  }
  return { url: `data:${cleanMime};base64,${base64}`, isObjectUrl: false };
}

export function getTtsNotice(): string | null {
  return ttsNoticeMessage;
}

export function subscribeTtsNotice(
  callback: (notice: string | null) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<string | null>;
    callback(custom.detail ?? ttsNoticeMessage);
  };
  window.addEventListener(TTS_NOTICE_EVENT, handler);
  return () => window.removeEventListener(TTS_NOTICE_EVENT, handler);
}

function setTtsNotice(notice: string | null): void {
  if (ttsNoticeMessage === notice) return;
  ttsNoticeMessage = notice;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TTS_NOTICE_EVENT, { detail: notice }));
  }
}

export function dismissTtsNotice(): void {
  setTtsNotice(null);
}

export function resetAiTtsCooldown(): void {
  aiTtsCooldownUntil = 0;
  ttsClientCache.clear();
  clearGeminiQuotaExhausted();
  setTtsNotice(null);
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined";
}

export function isAiTtsAvailable(): boolean {
  return Date.now() >= aiTtsCooldownUntil;
}

function handleTtsErrorResponse(
  resStatus: number,
  errorData: { error?: string; code?: string; retryAfterSeconds?: number }
): void {
  const fallbackNote = hasChineseBrowserVoice()
    ? "Hệ thống đã tạm chuyển sang giọng đọc trình duyệt."
    : "Thiết bị hiện chưa có giọng đọc tiếng Trung ngoại tuyến dự phòng.";

  if (resStatus === 429 || errorData.code === "QUOTA_EXHAUSTED") {
    const retrySec = Math.min(
      Math.max(Number(errorData.retryAfterSeconds || 300), 30),
      3600
    );
    aiTtsCooldownUntil = Date.now() + retrySec * 1000;
    setTtsNotice(
      errorData.error ||
        `Hạn mức giọng đọc Gemini AI (Free Tier) tạm thời đã hết. ${fallbackNote}`
    );
  } else if (resStatus === 403 || errorData.code === "API_KEY_ERROR") {
    aiTtsCooldownUntil = Date.now() + 90 * 1000;
    setTtsNotice(
      errorData.error ||
        `Không thể kết nối giọng đọc AI do cấu hình API Key. ${fallbackNote}`
    );
  } else if (resStatus === 502 || resStatus === 503 || resStatus === 504) {
    // Brief cooldown on transient gateway hiccup so voice recovers quickly on next turn
    aiTtsCooldownUntil = Date.now() + 12 * 1000;
    setTtsNotice(
      errorData.error ||
        `Giọng đọc AI đang phản hồi chậm tạm thời (HTTP ${resStatus}). ${fallbackNote}`
    );
  } else if (resStatus >= 400) {
    setTtsNotice(
      errorData.error ||
        `Giọng đọc AI đang gặp sự cố tạm thời (HTTP ${resStatus}). ${fallbackNote}`
    );
  }
}

export type TtsSynthesisMode = "zh" | "bilingual";

function getTtsCacheKey(voiceId: string, text: string, mode: TtsSynthesisMode = "zh"): string {
  return `v6::${mode}::${voiceId}::${text.trim()}`;
}

export function prepareTeacherSpokenScript(meaningVi: string, hanzi: string): string {
  let spoken = String(meaningVi || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:。！？，；：]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(
      /([\u4e00-\u9fff]+[？?！!。，,]*)\s+[A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+(?:\s+[A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+){0,10}[?？!！.,。]?/g,
      (match, zhPart: string) => {
        const rest = match.slice(zhPart.length);
        if (/[āǎēěīǐōǒūǔǖǘǚǜ]/.test(rest)) {
          return zhPart;
        }
        return match;
      }
    )
    .replace(/\([^)]*[āǎēěīǐōǒūǔǖǘǚǜ][^)]*\)/g, "")
    .replace(/\(([^()]{1,60})\)/g, ", $1,")
    .replace(/\s*,\s*,/g, ",")
    .replace(/\s+([,.;:!?，。；：！？])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  const norm = (s: string) => s.replace(/[\s，。！？、；：“”‘’（）().,!?;:'"…-]/g, "");
  const zhClean = String(hanzi || "")
    .replace(/\*\*/g, "")
    .trim();
  if (zhClean && norm(zhClean) && !norm(spoken).includes(norm(zhClean)) && !/[…\.]{2,}/.test(zhClean)) {
    spoken = spoken ? `${spoken} ${zhClean}` : zhClean;
  }
  return spoken.slice(0, 900);
}

async function fetchChineseTtsAudio(
  text: string,
  voiceOverride?: VoiceProfileId | string,
  signal?: AbortSignal,
  strictVoice = false,
  mode: TtsSynthesisMode = "zh"
): Promise<CachedTtsAudio | null> {
  const cleanText = text.trim();
  if (typeof window === "undefined" || !cleanText) return null;

  const voiceId = voiceOverride || getSelectedVoiceId();
  const cacheKey = getTtsCacheKey(voiceId, cleanText, mode);

  if (ttsClientCache.has(cacheKey)) {
    return ttsClientCache.get(cacheKey)!;
  }

  if (Date.now() < aiTtsCooldownUntil) {
    return null;
  }

  const runFetch = async (): Promise<CachedTtsAudio | null> => {
    try {
      const res = await fetch("/api/speech/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, voiceId, strictVoice, mode }),
        signal,
      });

      if (!res.ok) {
        let errorData: {
          error?: string;
          code?: string;
          retryAfterSeconds?: number;
        } = {};
        try {
          errorData = (await res.json()) as typeof errorData;
        } catch {
          // ignore non-json error body
        }
        handleTtsErrorResponse(res.status, errorData);
        return null;
      }

      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) {
        return null;
      }

      if (ttsNoticeMessage) {
        setTtsNotice(null);
      }

      const entry: CachedTtsAudio = {
        base64: data.audioBase64,
        mimeType: String(data.mimeType || "audio/wav"),
      };
      if (ttsClientCache.size >= 300) {
        const firstKey = ttsClientCache.keys().next().value;
        if (firstKey) ttsClientCache.delete(firstKey);
      }
      ttsClientCache.set(cacheKey, entry);
      return entry;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return null;
      }
      setTtsNotice(
        hasChineseBrowserVoice()
          ? "Mất kết nối tới giọng đọc AI. Đang tạm dùng giọng đọc trình duyệt."
          : "Không thể kết nối tới máy chủ tạo giọng đọc bài học. Vui lòng kiểm tra mạng và bấm Thử lại AI."
      );
      return null;
    }
  };

  if (signal) {
    return runFetch();
  }

  const existing = ttsInFlightClient.get(cacheKey);
  if (existing) {
    return existing;
  }
  const promise = runFetch().finally(() => {
    ttsInFlightClient.delete(cacheKey);
  });
  ttsInFlightClient.set(cacheKey, promise);
  return promise;
}

export async function fetchChineseTtsBase64(
  text: string,
  voiceOverride?: VoiceProfileId,
  signal?: AbortSignal
): Promise<string | null> {
  const entry = await fetchChineseTtsAudio(text, voiceOverride, signal);
  return entry ? entry.base64 : null;
}

export function prefetchChineseTts(
  texts: string[],
  voiceOverride?: VoiceProfileId
): void {
  if (typeof window === "undefined" || Date.now() < aiTtsCooldownUntil) return;
  const voiceId = voiceOverride || getSelectedVoiceId();
  const unique = Array.from(
    new Set(texts.map((t) => t.trim()).filter((t) => t.length > 0 && t.length <= 120))
  ).slice(0, 4);

  for (const cleanText of unique) {
    const cacheKey = getTtsCacheKey(voiceId, cleanText, "zh");
    if (!ttsClientCache.has(cacheKey) && !ttsInFlightClient.has(cacheKey)) {
      void fetchChineseTtsAudio(cleanText, voiceId, undefined, false, "zh");
    }
  }
}

export interface SentencePlaybackResult {
  played: boolean;
  source: "ai" | "browser_tts" | "silent";
  reason?: string;
}

export interface SentencePlaybackController {
  finished: Promise<void>;
  stop: () => void;
}

export function playChineseSentenceAsync(options: {
  text: string;
  rate?: number;
  voiceId?: VoiceProfileId;
  onDuration?: (durationSec: number) => void;
  onTimeUpdate?: (currentSec: number, durationSec: number) => void;
  onPlaybackResult?: (result: SentencePlaybackResult) => void;
}): SentencePlaybackController {
  const cleanText = options.text.trim();
  const rate = options.rate ?? 0.84;
  const voiceId = options.voiceId || getSelectedVoiceId();

  stopChineseSpeech();
  unlockChineseAudio();

  const abortController = new AbortController();
  activeTtsAbort = abortController;

  let cancelled = false;
  let currentAudio: HTMLAudioElement | null = null;
  let currentSource: AudioBufferSourceNode | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let startVerifyTimer: ReturnType<typeof setTimeout> | null = null;
  let speakDelayTimer: ReturnType<typeof setTimeout> | null = null;
  let progressInterval: ReturnType<typeof setInterval> | null = null;
  let resolveDone: (() => void) | null = null;
  let resultReported = false;

  const reportResult = (result: SentencePlaybackResult) => {
    if (resultReported) return;
    resultReported = true;
    options.onPlaybackResult?.(result);
  };

  const cleanup = () => {
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (startVerifyTimer) {
      clearTimeout(startVerifyTimer);
      startVerifyTimer = null;
    }
    if (speakDelayTimer) {
      clearTimeout(speakDelayTimer);
      speakDelayTimer = null;
    }
    if (progressInterval) {
      clearInterval(progressInterval);
      progressInterval = null;
    }
    if (currentSource) {
      try {
        currentSource.onended = null;
        currentSource.stop();
        currentSource.disconnect();
      } catch {
        // ignore
      }
      if (activeBufferSource === currentSource) {
        activeBufferSource = null;
      }
      currentSource = null;
    }
    if (currentAudio) {
      try {
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio.ontimeupdate = null;
        currentAudio.onloadedmetadata = null;
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      if (activeAudioElement === currentAudio) {
        activeAudioElement = null;
      }
      currentAudio = null;
    }
    revokeActiveObjectUrl();
    if (activeTtsAbort === abortController) {
      activeTtsAbort = null;
    }
  };

  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    abortController.abort();
    cleanup();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          lastSpeechCancelAt = Date.now();
        }
      } catch {
        // ignore
      }
      activeSpeechUtterances.clear();
    }
    if (resolveDone) {
      const r = resolveDone;
      resolveDone = null;
      r();
    }
  };

  const playWithSpeechSynthesis = (finish: () => void) => {
    if (
      cancelled ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      !cleanText
    ) {
      reportResult({ played: false, source: "silent", reason: "unsupported" });
      finish();
      return;
    }

    const hanziCount = extractHanziChars(cleanText).length || cleanText.length;
    const estimatedSec = Math.max(1.6, (hanziCount / 3.5) / Math.max(0.65, rate));
    options.onDuration?.(estimatedSec);

    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
        lastSpeechCancelAt = Date.now();
      }
      if (synth.paused) {
        synth.resume();
      }

      const profile = getVoiceProfile(voiceId);
      const isMale = profile.id.startsWith("male_");
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = "zh-CN";
      utterance.volume = 1.0;
      utterance.rate = Math.min(1.06, Math.max(0.66, rate * 0.88));
      utterance.pitch = Math.min(1.18, Math.max(0.82, profile.fallbackPitch));

      const voices = synth.getVoices();
      const zhCandidates = voices.filter((v) =>
        v.lang.toLowerCase().replace("_", "-").startsWith("zh")
      );
      const rankVoice = (v: SpeechSynthesisVoice): number => {
        let score = 0;
        const lang = v.lang.toLowerCase().replace("_", "-");
        if (lang === "zh-cn") score += 40;
        if (/natural|neural|online|premium|enhanced|siri/i.test(v.name)) score += 35;
        if (
          isMale
            ? /kangkang|yunxi|yunjian|yunyang|yunze|male|man/i.test(v.name)
            : /xiaoxiao|xiaoyi|xiaochen|xiaomeng|ting-?ting|yaoyao|huihui|female|girl/i.test(v.name)
        ) {
          score += 25;
        }
        return score;
      };
      const zhVoice = zhCandidates.sort((a, b) => rankVoice(b) - rankVoice(a))[0];
      if (zhVoice) {
        utterance.voice = zhVoice;
      }

      activeSpeechUtterances.add(utterance);

      let startedAt = Date.now();
      let speechConfirmed = false;
      let completed = false;

      const doneOnce = (played: boolean, reason?: string) => {
        if (completed) return;
        completed = true;
        activeSpeechUtterances.delete(utterance);
        utterance.onstart = null;
        utterance.onboundary = null;
        utterance.onend = null;
        utterance.onerror = null;
        if (startVerifyTimer) {
          clearTimeout(startVerifyTimer);
          startVerifyTimer = null;
        }
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (progressInterval) {
          clearInterval(progressInterval);
          progressInterval = null;
        }
        if (played) {
          reportResult({ played: true, source: "browser_tts" });
        } else {
          reportResult({ played: false, source: "silent", reason: reason || "browser_tts_unavailable" });
        }
        finish();
      };

      utterance.onstart = () => {
        speechConfirmed = true;
        startedAt = Date.now();
        reportResult({ played: true, source: "browser_tts" });
      };

      utterance.onboundary = () => {
        if (!speechConfirmed) {
          speechConfirmed = true;
          startedAt = Date.now();
          reportResult({ played: true, source: "browser_tts" });
        }
      };

      utterance.onend = () => {
        const actuallySpoke = speechConfirmed || Date.now() - startedAt > 250;
        doneOnce(actuallySpoke, actuallySpoke ? undefined : "empty_utterance");
      };

      utterance.onerror = (ev) => {
        const errName = (ev as SpeechSynthesisErrorEvent)?.error || "error";
        if (errName === "interrupted" || errName === "canceled") {
          doneOnce(speechConfirmed, errName);
        } else {
          doneOnce(false, `speech_error:${errName}`);
        }
      };

      progressInterval = setInterval(() => {
        if (cancelled || completed) return;
        if (!speechConfirmed && synth.speaking) {
          speechConfirmed = true;
          reportResult({ played: true, source: "browser_tts" });
        }
        if (speechConfirmed) {
          const elapsed = (Date.now() - startedAt) / 1000;
          options.onTimeUpdate?.(Math.min(elapsed, estimatedSec), estimatedSec);
        }
      }, 180);

      // Verify within 1150ms that the browser actually started speaking instead of silently dropping
      startVerifyTimer = setTimeout(() => {
        if (cancelled || completed) return;
        if (speechConfirmed || synth.speaking || synth.pending) {
          speechConfirmed = true;
          reportResult({ played: true, source: "browser_tts" });
          return;
        }
        doneOnce(false, "no_speech_engine");
      }, 1150);

      // Safety cap so browser SpeechSynthesis quirks never hang the listening queue
      fallbackTimer = setTimeout(
        () => doneOnce(speechConfirmed, speechConfirmed ? undefined : "speech_timeout"),
        Math.round((estimatedSec + 4.5) * 1000)
      );

      const triggerSpeak = () => {
        if (cancelled || completed) return;
        startedAt = Date.now();
        synth.speak(utterance);
      };

      // Android Chrome silently drops speak() if called in the same tick as cancel()
      const sinceCancel = Date.now() - lastSpeechCancelAt;
      if (sinceCancel < 55) {
        speakDelayTimer = setTimeout(() => {
          speakDelayTimer = null;
          triggerSpeak();
        }, 60 - sinceCancel);
      } else {
        triggerSpeak();
      }
    } catch {
      reportResult({ played: false, source: "silent", reason: "speech_exception" });
      finish();
    }
  };

  const tryPlayViaAudioContext = async (
    base64: string,
    playbackRate: number,
    finish: () => void
  ): Promise<boolean> => {
    const ctx = await ensureRunningPlaybackContext();
    if (!ctx || cancelled) return false;
    try {
      const bytes = base64ToUint8Array(base64);
      const bufCopy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(bufCopy).set(bytes);
      const decoded = await ctx.decodeAudioData(bufCopy);
      if (cancelled) return true;

      const effectiveRate = Math.min(1.3, Math.max(0.65, playbackRate));
      const totalDur = decoded.duration / effectiveRate;
      options.onDuration?.(totalDur);

      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = effectiveRate;
      source.connect(ctx.destination);
      currentSource = source;
      activeBufferSource = source;
      reportResult({ played: true, source: "ai" });

      const startedAt = ctx.currentTime;
      progressInterval = setInterval(() => {
        if (cancelled) return;
        const elapsed = Math.max(0, ctx.currentTime - startedAt);
        options.onTimeUpdate?.(Math.min(elapsed, totalDur), totalDur);
      }, 150);

      source.onended = () => {
        if (!cancelled) finish();
      };
      source.start(0);
      return true;
    } catch {
      return false;
    }
  };

  const finished = new Promise<void>((resolve) => {
    resolveDone = resolve;
    const finish = () => {
      cleanup();
      if (resolveDone) {
        const r = resolveDone;
        resolveDone = null;
        r();
      }
    };

    if (!cleanText) {
      finish();
      return;
    }

    void (async () => {
      const entry = await fetchChineseTtsAudio(
        cleanText,
        voiceId,
        abortController.signal
      );
      if (cancelled) {
        finish();
        return;
      }

      if (!entry) {
        playWithSpeechSynthesis(finish);
        return;
      }

      // Only use Web Audio BufferSource when playbackRate is ~1.0x (it shifts pitch when slowed!);
      // for gentle slowed rates (< 0.98x), prefer HTMLAudioElement with preservesPitch=true so voices stay velvety & natural.
      const effectiveTargetRate = Math.min(1.12, Math.max(0.68, rate <= 0.72 ? 0.72 : rate * 0.88));
      if (Math.abs(effectiveTargetRate - 1.0) <= 0.03) {
        const playedViaCtx = await tryPlayViaAudioContext(
          entry.base64,
          1.0,
          finish
        );
        if (playedViaCtx || cancelled) {
          if (cancelled) finish();
          return;
        }
      }

      // Pitch-preserving HTMLAudioElement path keeps natural formant warmth even when slowed down
      const audio = getOrCreateSharedAudioElement() || new Audio();
      const { url, isObjectUrl } = createAudioPlaybackUrl(entry.base64, entry.mimeType);
      revokeActiveObjectUrl();
      if (isObjectUrl) {
        activeObjectUrl = url;
      }

      try {
        audio.onended = null;
        audio.onerror = null;
        audio.ontimeupdate = null;
        audio.onloadedmetadata = null;
        audio.pause();
        audio.src = url;
        audio.volume = 1.0;
        const extAudio = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        extAudio.preservesPitch = true;
        extAudio.mozPreservesPitch = true;
        extAudio.webkitPreservesPitch = true;
        audio.playbackRate = effectiveTargetRate;
        currentAudio = audio;
        activeAudioElement = audio;

        let handledFailure = false;
        const fallbackOnAudioFail = () => {
          if (handledFailure || cancelled) return;
          handledFailure = true;
          if (currentAudio === audio) {
            currentAudio = null;
          }
          if (activeAudioElement === audio) {
            activeAudioElement = null;
          }
          playWithSpeechSynthesis(finish);
        };

        audio.onloadedmetadata = () => {
          if (!cancelled && Number.isFinite(audio.duration) && audio.duration > 0) {
            options.onDuration?.(audio.duration / audio.playbackRate);
          }
        };

        audio.ontimeupdate = () => {
          if (!cancelled && Number.isFinite(audio.duration) && audio.duration > 0) {
            options.onTimeUpdate?.(
              audio.currentTime / audio.playbackRate,
              audio.duration / audio.playbackRate
            );
          }
        };

        audio.onended = () => {
          reportResult({ played: true, source: "ai" });
          finish();
        };

        audio.onerror = () => {
          fallbackOnAudioFail();
        };

        await audio.play();
        reportResult({ played: true, source: "ai" });
      } catch {
        if (cancelled) {
          finish();
          return;
        }
        playWithSpeechSynthesis(finish);
      }
    })();
  });

  return { finished, stop };
}

async function tryPlayEntryViaAudioContext(
  entry: CachedTtsAudio,
  playbackRate: number
): Promise<boolean> {
  const ctx = await ensureRunningPlaybackContext();
  if (!ctx) return false;
  try {
    const bytes = base64ToUint8Array(entry.base64);
    const bufCopy = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(bufCopy).set(bytes);
    const decoded = await ctx.decodeAudioData(bufCopy);

    return await new Promise<boolean>((resolve) => {
      try {
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.playbackRate.value = playbackRate;
        source.connect(ctx.destination);
        activeBufferSource = source;
        source.onended = () => {
          if (activeBufferSource === source) activeBufferSource = null;
          resolve(true);
        };
        source.start(0);
      } catch {
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

async function playAudioEntry(
  entry: CachedTtsAudio,
  playbackRate: number
): Promise<void> {
  // Web Audio BufferSource shifts pitch when playbackRate != 1.0 (causes dull/slurred voice).
  // Use it only at 1.0x; use HTMLAudioElement with preservesPitch=true for gentle slowed playback.
  if (Math.abs(playbackRate - 1.0) <= 0.03) {
    const playedViaCtx = await tryPlayEntryViaAudioContext(entry, 1.0);
    if (playedViaCtx) {
      return;
    }
  }

    const playOnElement = (useFreshElement: boolean): Promise<void> =>
      new Promise((resolve, reject) => {
        const audio =
          (!useFreshElement && getOrCreateSharedAudioElement()) || new Audio();
        const { url, isObjectUrl } = createAudioPlaybackUrl(
          entry.base64,
          entry.mimeType
        );
        revokeActiveObjectUrl();
        if (isObjectUrl) {
          activeObjectUrl = url;
        }

        try {
          audio.onended = null;
          audio.onerror = null;
          audio.ontimeupdate = null;
          audio.onloadedmetadata = null;
          audio.pause();
          audio.muted = false;
          audio.volume = 1.0;
          audio.src = url;
          audio.load();
          activeAudioElement = audio;

          let settled = false;
          audio.onended = () => {
            if (settled) return;
            settled = true;
            if (activeAudioElement === audio) {
              activeAudioElement = null;
            }
            revokeActiveObjectUrl();
            resolve();
          };
          audio.onerror = () => {
            if (settled) return;
            settled = true;
            if (activeAudioElement === audio) {
              activeAudioElement = null;
            }
            revokeActiveObjectUrl();
            reject(new Error("Audio element error"));
          };
          void audio
            .play()
            .then(() => {
              try {
                const extAudio = audio as HTMLAudioElement & {
                  preservesPitch?: boolean;
                  mozPreservesPitch?: boolean;
                  webkitPreservesPitch?: boolean;
                };
                extAudio.preservesPitch = true;
                extAudio.mozPreservesPitch = true;
                extAudio.webkitPreservesPitch = true;
                audio.playbackRate = playbackRate;
              } catch {
                // ignore playbackRate restriction
              }
            })
            .catch((playErr) => {
              if (settled) return;
              settled = true;
              if (activeAudioElement === audio) {
                activeAudioElement = null;
              }
              revokeActiveObjectUrl();
              reject(
                playErr instanceof Error ? playErr : new Error("Audio playback failed")
              );
            });
        } catch (err) {
          revokeActiveObjectUrl();
          reject(err instanceof Error ? err : new Error("Audio playback failed"));
        }
      });

  try {
    await playOnElement(false);
  } catch {
    await playOnElement(true);
  }
}

function speakChineseBrowserFallback(
  text: string,
  rate = 0.78,
  voiceId?: VoiceProfileId
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
    return;
  }
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
      lastSpeechCancelAt = Date.now();
    }
    if (synth.paused) {
      synth.resume();
    }
    const profile = getVoiceProfile(voiceId);
    const isMale = profile.id.startsWith("male_");
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.volume = 1.0;
    utterance.rate = Math.min(0.98, Math.max(0.62, rate * 0.82));
    utterance.pitch = Math.min(1.18, Math.max(0.82, profile.fallbackPitch));
    const voices = synth.getVoices();
    const zhCandidates = voices.filter((v) =>
      v.lang.toLowerCase().replace("_", "-").startsWith("zh")
    );
    const rankVoice = (v: SpeechSynthesisVoice): number => {
      let score = 0;
      const lang = v.lang.toLowerCase().replace("_", "-");
      if (lang === "zh-cn") score += 45;
      else if (lang === "zh-tw" || lang === "zh-hk") score += 15;
      if (/natural|neural|online|premium|enhanced|siri|google 普通话/i.test(v.name)) score += 45;
      if (/xiaoxiao|yunxi|yunyang|xiaoyi/i.test(v.name)) score += 25;
      if (
        isMale
          ? /kangkang|yunxi|yunjian|yunyang|yunze|male|man/i.test(v.name)
          : /xiaoxiao|xiaoyi|xiaochen|xiaomeng|ting-?ting|meijia|yaoyao|huihui|female|girl/i.test(v.name)
      ) {
        score += 25;
      }
      return score;
    };
    const zhVoice = zhCandidates.sort((a, b) => rankVoice(b) - rankVoice(a))[0];
    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    activeSpeechUtterances.add(utterance);
    utterance.onend = () => activeSpeechUtterances.delete(utterance);
    utterance.onerror = () => activeSpeechUtterances.delete(utterance);

    const sinceCancel = Date.now() - lastSpeechCancelAt;
    if (sinceCancel < 55) {
      setTimeout(() => {
        try {
          synth.speak(utterance);
        } catch {
          activeSpeechUtterances.delete(utterance);
        }
      }, 60 - sinceCancel);
    } else {
      synth.speak(utterance);
    }
  } catch {
    // Graceful silent fallback if browser blocks synthesis
  }
}

let activeRecordedAudioCleanup: (() => void) | null = null;

export function buildAudioDataUrl(
  audioBase64?: string,
  mimeType?: string
): string | undefined {
  const raw = String(audioBase64 || "").trim();
  if (!raw) return undefined;
  if (raw.startsWith("data:")) return raw;
  const cleanMime = String(mimeType || "audio/wav").split(";")[0].trim() || "audio/wav";
  return `data:${cleanMime};base64,${raw}`;
}

let bilingualSeqId = 0;

export function stopChineseSpeech(): void {
  bilingualSeqId += 1;
  if (activeRecordedAudioCleanup) {
    const fn = activeRecordedAudioCleanup;
    activeRecordedAudioCleanup = null;
    fn();
  }
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // ignore
    }
    activeBufferSource = null;
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.onended = null;
      activeAudioElement.onerror = null;
      activeAudioElement.ontimeupdate = null;
      activeAudioElement.onloadedmetadata = null;
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioElement = null;
  }
  revokeActiveObjectUrl();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        lastSpeechCancelAt = Date.now();
      }
    } catch {
      // ignore
    }
    activeSpeechUtterances.clear();
  }
}

export function playRecordedAudio(
  dataUrl: string,
  rate = 1.0,
  onStateChange?: (playing: boolean) => void,
  onError?: (message: string) => void
): () => void {
  if (typeof window === "undefined" || !dataUrl) {
    onStateChange?.(false);
    return () => {};
  }

  stopChineseSpeech();
  unlockChineseAudio();

  const safeRate = Math.min(1.5, Math.max(0.5, rate));
  let stopped = false;
  let localSource: AudioBufferSourceNode | null = null;
  let localGain: GainNode | null = null;
  let localCompressor: DynamicsCompressorNode | null = null;
  let localAudio: HTMLAudioElement | null = null;
  let localObjectUrl: string | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  const finalize = () => {
    if (stopped) return;
    stopped = true;
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    if (localSource) {
      try {
        localSource.onended = null;
        localSource.stop();
        localSource.disconnect();
      } catch {
        // ignore
      }
      if (activeBufferSource === localSource) {
        activeBufferSource = null;
      }
      localSource = null;
    }
    if (localGain) {
      try {
        localGain.disconnect();
      } catch {
        // ignore
      }
      localGain = null;
    }
    if (localCompressor) {
      try {
        localCompressor.disconnect();
      } catch {
        // ignore
      }
      localCompressor = null;
    }
    if (localAudio) {
      try {
        localAudio.onended = null;
        localAudio.onerror = null;
        localAudio.pause();
        localAudio.currentTime = 0;
      } catch {
        // ignore
      }
      if (activeAudioElement === localAudio) {
        activeAudioElement = null;
      }
      localAudio = null;
    }
    if (localObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(localObjectUrl);
      } catch {
        // ignore
      }
      localObjectUrl = null;
    }
    if (activeRecordedAudioCleanup === finalize) {
      activeRecordedAudioCleanup = null;
    }
    onStateChange?.(false);
  };

  activeRecordedAudioCleanup = finalize;
  onStateChange?.(true);

  const parseDataUrl = (input: string): { mimeType: string; base64: string } | null => {
    const match = input.match(/^data:([^;]+);base64,(.+)$/i);
    if (!match) return null;
    return { mimeType: match[1].trim(), base64: match[2].trim() };
  };

  const playWithHtmlAudioFallback = async (useFreshElement = false): Promise<boolean> => {
    if (stopped) return true;
    const parsed = parseDataUrl(dataUrl);
    let playbackUrl = dataUrl;
    if (parsed) {
      const created = createAudioPlaybackUrl(parsed.base64, parsed.mimeType);
      playbackUrl = created.url;
      if (localObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        try {
          URL.revokeObjectURL(localObjectUrl);
        } catch {
          // ignore
        }
      }
      if (created.isObjectUrl) {
        localObjectUrl = created.url;
      }
    }

    const audio =
      (!useFreshElement && getOrCreateSharedAudioElement()) || new Audio();
    localAudio = audio;
    activeAudioElement = audio;

    return new Promise<boolean>((resolve) => {
      if (stopped) {
        resolve(true);
        return;
      }
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      try {
        audio.onended = null;
        audio.onerror = null;
        audio.ontimeupdate = null;
        audio.onloadedmetadata = null;
        audio.pause();
        audio.muted = false;
        audio.volume = 1.0;
        audio.src = playbackUrl;
        audio.load();

        audio.onended = () => {
          done(true);
          finalize();
        };
        audio.onerror = () => {
          done(false);
        };

        void audio
          .play()
          .then(() => {
            if (stopped) {
              try {
                audio.pause();
              } catch {
                // ignore
              }
              done(true);
              return;
            }
            try {
              audio.playbackRate = safeRate;
            } catch {
              // ignore playbackRate error
            }
            const estMs =
              Number.isFinite(audio.duration) && audio.duration > 0
                ? Math.ceil((audio.duration / safeRate) * 1000) + 1500
                : 15000;
            safetyTimer = setTimeout(() => {
              if (!stopped) finalize();
            }, estMs);
          })
          .catch(() => {
            done(false);
          });
      } catch {
        done(false);
      }
    });
  };

  const playWithWebAudio = async (): Promise<boolean> => {
    const ctx = await ensureRunningPlaybackContext();
    if (!ctx || stopped) return false;
    try {
      let arrayBuffer: ArrayBuffer;
      const parsed = parseDataUrl(dataUrl);
      if (parsed) {
        const bytes = base64ToUint8Array(parsed.base64);
        arrayBuffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(arrayBuffer).set(bytes);
      } else {
        const res = await fetch(dataUrl);
        arrayBuffer = await res.arrayBuffer();
      }
      if (stopped) return true;

      const decoded = await ctx.decodeAudioData(arrayBuffer);
      if (stopped || !decoded || decoded.length === 0) return stopped;

      // Scan peak across all channels so quiet phone/laptop mic recordings get cleanly amplified
      let peak = 0;
      const channels = decoded.numberOfChannels || 1;
      for (let ch = 0; ch < channels; ch++) {
        const data = decoded.getChannelData(ch);
        const step = data.length > 48000 ? 2 : 1;
        for (let i = 0; i < data.length; i += step) {
          const abs = Math.abs(data[i]);
          if (abs > peak) peak = abs;
        }
      }

      const targetPeak = 0.85;
      const boost = peak > 0.0001 && peak < targetPeak ? Math.min(28, targetPeak / peak) : 1;

      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = safeRate;

      const gainNode = ctx.createGain();
      gainNode.gain.value = boost;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 12;
      compressor.ratio.value = 10;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;

      source.connect(gainNode);
      gainNode.connect(compressor);
      compressor.connect(ctx.destination);

      localSource = source;
      localGain = gainNode;
      localCompressor = compressor;
      activeBufferSource = source;

      source.onended = () => {
        finalize();
      };

      const expectedMs = Math.ceil((decoded.duration / safeRate) * 1000) + 1200;
      safetyTimer = setTimeout(() => {
        if (!stopped) finalize();
      }, Math.max(1500, expectedMs));

      source.start(0);
      return true;
    } catch {
      return false;
    }
  };

  void (async () => {
    const okWebAudio = await playWithWebAudio();
    if (okWebAudio || stopped) return;

    const okSharedHtml = await playWithHtmlAudioFallback(false);
    if (okSharedHtml || stopped) return;

    const okFreshHtml = await playWithHtmlAudioFallback(true);
    if (!okFreshHtml && !stopped) {
      finalize();
      onError?.("Không thể phát lại đoạn ghi âm trên trình duyệt này. Hãy thử bấm Nói lại.");
    }
  })();

  return finalize;
}

export function speakChinese(
  text: string,
  rate = 0.84,
  voiceOverride?: VoiceProfileId
): void {
  const cleanText = text.trim();
  if (typeof window === "undefined" || !cleanText) return;

  stopChineseSpeech();
  // Synchronously unlock audio element & AudioContext within user tap gesture
  unlockChineseAudio();

  const voiceId = voiceOverride || getSelectedVoiceId();
  const cacheKey = getTtsCacheKey(voiceId, cleanText, "zh");
  // Gentle, unhurried pitch-preserved playback across the entire app
  const playbackRate = rate <= 0.68 ? 0.78 : rate <= 0.86 ? 0.90 : rate <= 0.95 ? 0.92 : 0.94;

  if (ttsClientCache.has(cacheKey)) {
    const cached = ttsClientCache.get(cacheKey)!;
    void playAudioEntry(cached, playbackRate).catch(() => {
      speakChineseBrowserFallback(cleanText, rate, voiceId);
    });
    return;
  }

  if (Date.now() < aiTtsCooldownUntil) {
    speakChineseBrowserFallback(cleanText, rate, voiceId);
    return;
  }

  const controller = new AbortController();
  activeTtsAbort = controller;

  const fetchPromise = fetchChineseTtsAudio(cleanText, voiceId, controller.signal);

  void (async () => {
    let fallbackTimeout: ReturnType<typeof setTimeout> | null = null;
    let usedTimeoutFallback = false;

    try {
      const entry = await Promise.race([
        fetchPromise,
        new Promise<null>((resolve) => {
          fallbackTimeout = setTimeout(() => {
            if (!controller.signal.aborted && hasChineseBrowserVoice()) {
              usedTimeoutFallback = true;
              speakChineseBrowserFallback(cleanText, rate, voiceId);
            }
            resolve(null);
          }, 6500);
        }),
      ]);

      if (fallbackTimeout) {
        clearTimeout(fallbackTimeout);
        fallbackTimeout = null;
      }

      if (usedTimeoutFallback || controller.signal.aborted) {
        return;
      }

      if (!entry) {
        speakChineseBrowserFallback(cleanText, rate, voiceId);
        return;
      }

      await playAudioEntry(entry, playbackRate);
    } catch {
      if (fallbackTimeout) {
        clearTimeout(fallbackTimeout);
        fallbackTimeout = null;
      }
      if (!usedTimeoutFallback && !controller.signal.aborted) {
        speakChineseBrowserFallback(cleanText, rate, voiceId);
      }
    } finally {
      if (activeTtsAbort === controller) {
        activeTtsAbort = null;
      }
    }
  })();
}

const pinnedTeacherBrowserVoiceURI = new Map<string, string>();

function pickConsistentTeacherBrowserVoice(
  voices: SpeechSynthesisVoice[],
  voiceKey: string,
  gender: TeacherGender
): SpeechSynthesisVoice | undefined {
  if (voices.length === 0) return undefined;
  const cachedUri = pinnedTeacherBrowserVoiceURI.get(voiceKey);
  if (cachedUri) {
    const found = voices.find((v) => v.voiceURI === cachedUri);
    if (found) return found;
  }
  const isMale = gender === "male";
  const zhCandidates = voices.filter((v) =>
    v.lang.toLowerCase().replace("_", "-").startsWith("zh")
  );
  const rankVoice = (v: SpeechSynthesisVoice): number => {
    let score = 0;
    const lang = v.lang.toLowerCase().replace("_", "-");
    if (lang === "zh-cn") score += 40;
    if (/natural|neural|online|premium|enhanced|siri/i.test(v.name)) score += 35;
    if (
      isMale
        ? /kangkang|yunxi|yunjian|yunyang|yunze|male|man|danny|li-?mu/i.test(v.name)
        : /xiaoxiao|xiaoyi|xiaochen|xiaomeng|ting-?ting|yaoyao|huihui|female|girl|meijia/i.test(v.name)
    ) {
      score += 25;
    }
    return score;
  };
  const picked = zhCandidates.sort((a, b) => rankVoice(b) - rankVoice(a))[0];
  if (picked) {
    pinnedTeacherBrowserVoiceURI.set(voiceKey, picked.voiceURI);
  }
  return picked;
}

function speakTeacherBrowserFallback(
  text: string,
  voice: TeacherVoiceConfig,
  gender: TeacherGender,
  rateMultiplier = 1.0,
  onDone?: () => void
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
    onDone?.();
    return;
  }
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
      lastSpeechCancelAt = Date.now();
    }
    if (synth.paused) {
      synth.resume();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.volume = 1.0;
    utterance.rate = Math.min(1.35, Math.max(0.85, Math.max(0.98, voice.speechRate) * rateMultiplier));
    utterance.pitch = Math.min(1.18, Math.max(0.82, voice.fallbackPitch));

    const voices = synth.getVoices();
    const zhVoice = pickConsistentTeacherBrowserVoice(voices, voice.voiceKey, gender);
    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    activeSpeechUtterances.add(utterance);
    const finish = () => {
      activeSpeechUtterances.delete(utterance);
      onDone?.();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    const sinceCancel = Date.now() - lastSpeechCancelAt;
    if (sinceCancel < 55) {
      setTimeout(() => {
        try {
          synth.speak(utterance);
        } catch {
          finish();
        }
      }, 60 - sinceCancel);
    } else {
      synth.speak(utterance);
    }
  } catch {
    onDone?.();
  }
}

export function speakTeacherVoice(
  text: string,
  voice: TeacherVoiceConfig,
  gender: TeacherGender,
  options?: {
    rateMultiplier?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onSource?: (source: "ai" | "browser") => void;
  }
): void {
  const cleanText = text.trim();
  if (typeof window === "undefined" || !cleanText) {
    options?.onEnd?.();
    return;
  }

  stopChineseSpeech();
  unlockChineseAudio();

  const rateMultiplier = options?.rateMultiplier ?? 1.0;
  const cacheKey = getTtsCacheKey(voice.voiceKey, cleanText, "zh");
  const playbackRate = Math.min(1.35, Math.max(0.8, rateMultiplier));

  options?.onStart?.();

  if (ttsClientCache.has(cacheKey)) {
    const cached = ttsClientCache.get(cacheKey)!;
    options?.onSource?.("ai");
    void playAudioEntry(cached, playbackRate)
      .then(() => {
        options?.onEnd?.();
      })
      .catch(() => {
        options?.onSource?.("browser");
        speakTeacherBrowserFallback(cleanText, voice, gender, rateMultiplier, options?.onEnd);
      });
    return;
  }

  if (Date.now() < aiTtsCooldownUntil) {
    options?.onSource?.("browser");
    speakTeacherBrowserFallback(cleanText, voice, gender, rateMultiplier, options?.onEnd);
    return;
  }

  const controller = new AbortController();
  activeTtsAbort = controller;

  const fetchPromise = fetchChineseTtsAudio(cleanText, voice.voiceKey, controller.signal, true, "zh");

  void (async () => {
    let fallbackTimeout: ReturnType<typeof setTimeout> | null = null;
    let usedTimeoutFallback = false;

    try {
      const entry = await Promise.race([
        fetchPromise,
        new Promise<null>((resolve) => {
          fallbackTimeout = setTimeout(() => {
            if (!controller.signal.aborted && hasChineseBrowserVoice()) {
              usedTimeoutFallback = true;
              options?.onSource?.("browser");
              speakTeacherBrowserFallback(
                cleanText,
                voice,
                gender,
                rateMultiplier,
                options?.onEnd
              );
            }
            resolve(null);
          }, 12000);
        }),
      ]);

      if (fallbackTimeout) {
        clearTimeout(fallbackTimeout);
        fallbackTimeout = null;
      }

      if (usedTimeoutFallback || controller.signal.aborted) {
        if (controller.signal.aborted && !usedTimeoutFallback) {
          options?.onEnd?.();
        }
        return;
      }

      if (!entry) {
        options?.onSource?.("browser");
        speakTeacherBrowserFallback(cleanText, voice, gender, rateMultiplier, options?.onEnd);
        return;
      }

      options?.onSource?.("ai");
      await playAudioEntry(entry, playbackRate);
      options?.onEnd?.();
    } catch {
      if (fallbackTimeout) {
        clearTimeout(fallbackTimeout);
        fallbackTimeout = null;
      }
      if (!usedTimeoutFallback && !controller.signal.aborted) {
        options?.onSource?.("browser");
        speakTeacherBrowserFallback(cleanText, voice, gender, rateMultiplier, options?.onEnd);
      } else {
        options?.onEnd?.();
      }
    } finally {
      if (activeTtsAbort === controller) {
        activeTtsAbort = null;
      }
    }
  })();
}

function pickVietnameseBrowserVoice(
  voices: SpeechSynthesisVoice[],
  gender: TeacherGender
): SpeechSynthesisVoice | undefined {
  if (voices.length === 0) return undefined;
  const viVoices = voices.filter((v) =>
    v.lang.toLowerCase().replace("_", "-").startsWith("vi")
  );
  if (viVoices.length === 0) return undefined;
  const genderPattern =
    gender === "male"
      ? /nam|male|man|minh|an\b|hoang/i
      : /linh|mai|my|lan|huong|female|woman|nu|hoai/i;
  return viVoices.find((v) => genderPattern.test(v.name)) || viVoices[0];
}

function speakVietnameseBrowserUtterance(
  text: string,
  gender: TeacherGender,
  rateMultiplier: number,
  pitch: number,
  onDone: () => void
): void {
  const clean = text.trim();
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    !clean
  ) {
    onDone();
    return;
  }
  try {
    const synth = window.speechSynthesis;
    const viVoice = pickVietnameseBrowserVoice(synth.getVoices(), gender);
    // If browser has no Vietnamese voice installed at all, skip speaking garbled Vietnamese with an English/Chinese voice
    if (!viVoice) {
      onDone();
      return;
    }
    if (synth.speaking || synth.pending) {
      synth.cancel();
      lastSpeechCancelAt = Date.now();
    }
    if (synth.paused) {
      synth.resume();
    }
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = viVoice.lang || "vi-VN";
    utterance.voice = viVoice;
    utterance.volume = 1.0;
    utterance.rate = Math.min(1.35, Math.max(0.85, rateMultiplier));
    utterance.pitch = Math.min(1.16, Math.max(0.82, pitch));

    let finished = false;
    activeSpeechUtterances.add(utterance);
    const finish = () => {
      if (finished) return;
      finished = true;
      activeSpeechUtterances.delete(utterance);
      onDone();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    const sinceCancel = Date.now() - lastSpeechCancelAt;
    if (sinceCancel < 55) {
      setTimeout(() => {
        try {
          synth.speak(utterance);
        } catch {
          finish();
        }
      }, 60 - sinceCancel);
    } else {
      synth.speak(utterance);
    }
  } catch {
    onDone();
  }
}

export function speakTeacherBilingual(
  vietnameseExplanation: string,
  chineseTarget: string,
  voice: TeacherVoiceConfig,
  gender: TeacherGender,
  options?: {
    rateMultiplier?: number;
    spokenScript?: string;
    onStart?: () => void;
    onEnd?: () => void;
    onSource?: (source: "ai" | "browser") => void;
  }
): void {
  const viClean = vietnameseExplanation.trim();
  const zhClean = chineseTarget.trim();
  if (!viClean && !zhClean) {
    options?.onEnd?.();
    return;
  }
  if (!viClean) {
    speakTeacherVoice(zhClean, voice, gender, options);
    return;
  }

  stopChineseSpeech();
  unlockChineseAudio();
  const mySeq = bilingualSeqId;
  const rateMultiplier = options?.rateMultiplier ?? 1.0;
  // Natural, lively conversational teaching pace with preservesPitch=true so tones stay crisp
  const playbackRate = Math.min(1.35, Math.max(0.8, rateMultiplier));
  const unifiedScript = (
    options?.spokenScript?.trim() || prepareTeacherSpokenScript(viClean, zhClean)
  ).trim();
  const unifiedCacheKey = getTtsCacheKey(voice.voiceKey, unifiedScript, "bilingual");

  options?.onStart?.();

  // Seamless fallback: prefetch Chinese AI clip WHILE Vietnamese browser voice speaks so there is ZERO wait gap
  const runPrefetchedFallback = () => {
    if (bilingualSeqId !== mySeq) return;
    const zhFallbackPromise =
      zhClean && Date.now() >= aiTtsCooldownUntil
        ? fetchChineseTtsAudio(zhClean, voice.voiceKey, undefined, true, "zh")
        : Promise.resolve(null);

    options?.onSource?.("browser");
    speakVietnameseBrowserUtterance(
      unifiedScript,
      gender,
      rateMultiplier,
      voice.fallbackPitch,
      () => {
        if (bilingualSeqId !== mySeq) return;
        if (!zhClean) {
          options?.onEnd?.();
          return;
        }
        // If unified script already contained the Chinese text, check if browser already read it cleanly
        void zhFallbackPromise
          .then(async (zhEntry) => {
            if (bilingualSeqId !== mySeq) return;
            if (zhEntry) {
              options?.onSource?.("ai");
              await playAudioEntry(zhEntry, playbackRate);
              if (bilingualSeqId === mySeq) options?.onEnd?.();
            } else {
              speakTeacherBrowserFallback(zhClean, voice, gender, rateMultiplier, () => {
                if (bilingualSeqId === mySeq) options?.onEnd?.();
              });
            }
          })
          .catch(() => {
            if (bilingualSeqId !== mySeq) return;
            options?.onEnd?.();
          });
      }
    );
  };

  // Instant 0ms playback from cache
  if (ttsClientCache.has(unifiedCacheKey)) {
    const cached = ttsClientCache.get(unifiedCacheKey)!;
    options?.onSource?.("ai");
    void playAudioEntry(cached, playbackRate)
      .then(() => {
        if (bilingualSeqId === mySeq) options?.onEnd?.();
      })
      .catch(() => {
        if (bilingualSeqId === mySeq) runPrefetchedFallback();
      });
    return;
  }

  if (Date.now() < aiTtsCooldownUntil) {
    runPrefetchedFallback();
    return;
  }

  // Primary seamless path: ONE unified Gemini 3.8 bilingual WAV clip — same warm voice, zero interruption!
  const controller = new AbortController();
  activeTtsAbort = controller;
  const unifiedFetch = fetchChineseTtsAudio(
    unifiedScript,
    voice.voiceKey,
    controller.signal,
    true,
    "bilingual"
  );

  void (async () => {
    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const entry = await Promise.race([
        unifiedFetch,
        new Promise<null>((resolve) => {
          waitTimer = setTimeout(() => resolve(null), 11500);
        }),
      ]);
      if (waitTimer) {
        clearTimeout(waitTimer);
        waitTimer = null;
      }
      if (bilingualSeqId !== mySeq || controller.signal.aborted) {
        return;
      }
      if (!entry) {
        runPrefetchedFallback();
        return;
      }
      options?.onSource?.("ai");
      await playAudioEntry(entry, playbackRate);
      if (bilingualSeqId === mySeq) {
        options?.onEnd?.();
      }
    } catch {
      if (waitTimer) {
        clearTimeout(waitTimer);
        waitTimer = null;
      }
      if (bilingualSeqId === mySeq && !controller.signal.aborted) {
        runPrefetchedFallback();
      }
    } finally {
      if (activeTtsAbort === controller) {
        activeTtsAbort = null;
      }
    }
  })();
}

// Extract individual Chinese characters (Hanzi) from a string
export function extractHanziChars(text: string): string[] {
  return Array.from(text).filter((ch) => /[\u4e00-\u9fff\u3400-\u4dbf]/.test(ch));
}

// Normalize Hanzi input (strip whitespace & Chinese/English punctuation for comparison)
export function normalizeHanzi(text: string): string {
  return text
    .trim()
    .replace(/[\s，。！？、；：“”‘’（）().,!?;:'"-]/g, "");
}

const TONE_CHAR_MAP: Record<string, { base: string; tone: number }> = {
  ā: { base: "a", tone: 1 },
  á: { base: "a", tone: 2 },
  ǎ: { base: "a", tone: 3 },
  à: { base: "a", tone: 4 },
  ē: { base: "e", tone: 1 },
  é: { base: "e", tone: 2 },
  ě: { base: "e", tone: 3 },
  è: { base: "e", tone: 4 },
  ī: { base: "i", tone: 1 },
  í: { base: "i", tone: 2 },
  ǐ: { base: "i", tone: 3 },
  ì: { base: "i", tone: 4 },
  ō: { base: "o", tone: 1 },
  ó: { base: "o", tone: 2 },
  ǒ: { base: "o", tone: 3 },
  ò: { base: "o", tone: 4 },
  ū: { base: "u", tone: 1 },
  ú: { base: "u", tone: 2 },
  ǔ: { base: "u", tone: 3 },
  ù: { base: "u", tone: 4 },
  ǖ: { base: "v", tone: 1 },
  ǘ: { base: "v", tone: 2 },
  ǚ: { base: "v", tone: 3 },
  ǜ: { base: "v", tone: 4 },
  ü: { base: "v", tone: 0 },
};

// Convert accented Pinyin syllable (e.g. "nǐ") OR numeric Pinyin (e.g. "ni3") into canonical form "ni3"
export function canonicalizePinyin(input: string): {
  withTones: string;
  toneLess: string;
} {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/u:/g, "v")
    .replace(/['’\-]/g, " ")
    .replace(/[，。！？,.!?]/g, "");

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const tonedTokens: string[] = [];
  const plainTokens: string[] = [];

  for (const token of tokens) {
    // Check if numeric tone at end e.g. ni3 or hao3
    const numMatch = token.match(/^([a-zv]+)([1-5])$/);
    if (numMatch) {
      const base = numMatch[1].replace(/ü/g, "v");
      const tone = numMatch[2] === "5" ? "" : numMatch[2];
      tonedTokens.push(`${base}${tone}`);
      plainTokens.push(base);
      continue;
    }

    let tone = 0;
    let base = "";
    for (const ch of token) {
      if (TONE_CHAR_MAP[ch]) {
        base += TONE_CHAR_MAP[ch].base;
        if (TONE_CHAR_MAP[ch].tone > 0) {
          tone = TONE_CHAR_MAP[ch].tone;
        }
      } else {
        base += ch;
      }
    }
    tonedTokens.push(`${base}${tone > 0 ? tone : ""}`);
    plainTokens.push(base);
  }

  return {
    withTones: tonedTokens.join(""),
    toneLess: plainTokens.join(""),
  };
}

export function checkPinyinMatch(
  userInput: string,
  expectedPinyin: string
): "exact" | "tone_mismatch" | "wrong" {
  const u = canonicalizePinyin(userInput);
  const e = canonicalizePinyin(expectedPinyin);
  if (!u.toneLess) return "wrong";
  if (u.withTones === e.withTones) return "exact";
  if (u.toneLess === e.toneLess) return "tone_mismatch";
  return "wrong";
}

// Normalize Vietnamese meaning for local fuzzy matching
export function normalizeVietnamese(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[().,;!?/]/g, " ")
    .replace(/\s+/g, " ");
}

export function checkLocalMeaningMatch(userInput: string, expectedMeaning: string): boolean {
  const u = normalizeVietnamese(userInput);
  if (!u || u.length < 2) return false;
  const variants = expectedMeaning
    .split(/[,;/]/)
    .map((v) => normalizeVietnamese(v))
    .filter(Boolean);

  for (const variant of variants) {
    if (u === variant) return true;
    if (variant.includes(u) && u.length >= Math.max(3, Math.floor(variant.length * 0.55))) {
      return true;
    }
    if (u.includes(variant) && variant.length >= 3) {
      return true;
    }
  }
  return false;
}

export const PINYIN_TONE_BAR = [
  "ā", "á", "ǎ", "à",
  "ē", "é", "ě", "è",
  "ī", "í", "ǐ", "ì",
  "ō", "ó", "ǒ", "ò",
  "ū", "ú", "ǔ", "ù",
  "ǖ", "ǘ", "ǚ", "ǜ",
];

export const STROKE_RULES_VI = [
  {
    name: "Ngang trước, sổ sau (先横后竖)",
    desc: "Nét ngang viết trước, nét sổ thẳng viết sau. Ví dụ: 十, 干, 王.",
  },
  {
    name: "Phẩy trước, mác sau (先撇后捺)",
    desc: "Nét phẩy chéo sang trái viết trước, nét mác sang phải viết sau. Ví dụ: 人, 八, 大.",
  },
  {
    name: "Trên trước, dưới sau (从上到下)",
    desc: "Phần phía trên viết xong mới viết phần phía dưới. Ví dụ: 三, 早, 学.",
  },
  {
    name: "Trái trước, phải sau (从左到右)",
    desc: "Bộ phận bên trái viết trước, bên phải viết sau. Ví dụ: 你, 好, 明.",
  },
  {
    name: "Ngoài trước, trong sau (先外后内)",
    desc: "Khung bao ngoài viết trước rồi mới viết nét bên trong. Ví dụ: 月, 问, 同.",
  },
  {
    name: "Vào trước, đóng sau (先里头后封口)",
    desc: "Viết khung trái-trên-phải, viết xong phần ruột rồi mới đóng nét đáy. Ví dụ: 国, 回, 日.",
  },
];
