import { useCallback, useEffect, useRef, useState } from "react";
import { stopChineseSpeech } from "../utils/chineseHelpers";
import {
  getSelectedMicDeviceId,
  hasCachedBluetoothMic,
  isBluetoothOrWirelessLabel,
  notifyMicDevicesUpdated,
  resolvePreferredAudioDevice,
} from "../utils/audioDevices";
import {
  isGeminiQuotaExhausted,
  isQuotaExhaustedHttpResponse,
  markGeminiQuotaExhausted,
} from "../utils/geminiQuotaState";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return true;
  }
  if (navigator.maxTouchPoints && navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua)) {
    return true;
  }
  return false;
}

function isAppleMobileOrSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua)) ||
    (/Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua))
  );
}

function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|FB_IAB|Messenger|Zalo|Line\/|Instagram|TikTok|BytedanceWebview|MicroMessenger|WeChat/i.test(
    ua
  );
}

function isInsideIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isMicSupported(): boolean {
  return typeof window !== "undefined";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Không thể đọc dữ liệu âm thanh."));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = isAppleMobileOrSafari()
    ? [
        "audio/mp4",
        "audio/mp4;codecs=mp4a.40.2",
        "audio/aac",
        "audio/webm;codecs=opus",
        "audio/webm",
      ]
    : [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ];

  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    } catch {
      // ignore
    }
  }
  return "";
}

function normalizeAudioMimeType(rawMime: string): string {
  const base = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (!base || base === "application/octet-stream") {
    return isAppleMobileOrSafari() ? "audio/mp4" : "audio/webm";
  }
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
}

function encodePcmToWavBlob(chunks: Float32Array[], sourceSampleRate: number): Blob {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  // Remove DC offset / sub-bass thump common on Android phone mics
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < totalLen; i++) {
    const x = merged[i];
    const y = x - prevX + 0.995 * prevY;
    prevX = x;
    prevY = y;
    merged[i] = y;
  }

  const targetRate = 16000;
  let samples: Float32Array;
  if (sourceSampleRate > targetRate && totalLen > 0) {
    const ratio = sourceSampleRate / targetRate;
    const newLen = Math.max(1, Math.floor(totalLen / ratio));
    samples = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(totalLen, Math.floor((i + 1) * ratio));
      let acc = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        acc += merged[j];
        count++;
      }
      samples[i] = count > 0 ? acc / count : merged[Math.min(totalLen - 1, start)];
    }
  } else {
    samples = merged;
  }

  const sampleRate = sourceSampleRate > targetRate ? targetRate : sourceSampleRate;
  const maxSamples = sampleRate * 60;
  if (samples.length > maxSamples) {
    samples = samples.subarray(samples.length - maxSamples);
  }

  // Preserve full audio on short utterances (<= 0.9s) while trimming dead mic silence
  // on longer captures using generous 250ms/280ms padding so soft consonants and tone-3 tails stay intact.
  let peak = 0;
  const transientSkip = samples.length > sampleRate * 0.25 ? Math.floor(sampleRate * 0.035) : 0;
  let speechPeak = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
    if (i >= transientSkip && abs > speechPeak) speechPeak = abs;
  }
  const effectivePeak = speechPeak > 0.00005 ? speechPeak : peak;

  let trimmed = samples;
  if (effectivePeak > 0.00008 && samples.length > sampleRate * 0.9) {
    const activeThresh = Math.min(effectivePeak * 0.012, 0.006);
    let firstActive = 0;
    while (firstActive < samples.length && Math.abs(samples[firstActive]) < activeThresh) {
      firstActive++;
    }
    let lastActive = samples.length - 1;
    while (lastActive > firstActive && Math.abs(samples[lastActive]) < activeThresh) {
      lastActive--;
    }
    if (firstActive < lastActive) {
      const padPre = Math.floor(sampleRate * 0.25);
      const padPost = Math.floor(sampleRate * 0.28);
      const startIdx = Math.max(0, firstActive - padPre);
      const endIdx = Math.min(samples.length, lastActive + padPost);
      if (endIdx - startIdx >= Math.floor(sampleRate * 0.35)) {
        trimmed = samples.subarray(startIdx, endIdx);
      }
    }
  }

  // Auto-gain normalize quiet mobile/Bluetooth mic captures so speech is clear (-2.2 dBFS)
  const gain =
    effectivePeak > 0.00005 && effectivePeak < 0.78
      ? Math.min(45, 0.78 / effectivePeak)
      : 1;

  const dataLength = trimmed.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);

  let writePos = 44;
  for (let i = 0; i < trimmed.length; i++) {
    const scaled = trimmed[i] * gain;
    const clamped = Math.max(-1, Math.min(1, scaled));
    view.setInt16(writePos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    writePos += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

const GEMINI_FAST_COMPRESSED_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/aac",
]);

async function decodeWithFastAudioContext(arrayBuffer: ArrayBuffer): Promise<AudioBuffer | null> {
  if (typeof window === "undefined") return null;

  // OfflineAudioContext decodes in memory with zero hardware audio-session overhead
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (OfflineCtx) {
    try {
      const offline = new OfflineCtx(1, 1, 16000);
      return await offline.decodeAudioData(arrayBuffer.slice(0));
    } catch {
      // Fall back to regular AudioContext if browser quirk rejects OfflineAudioContext.decodeAudioData
    }
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    return await ctx.decodeAudioData(arrayBuffer);
  } catch {
    return null;
  } finally {
    if (ctx) {
      ctx.close().catch(() => undefined);
    }
  }
}

async function analyzeAndOptimizeAudioBlob(
  blob: Blob,
  cleanMime: string
): Promise<{
  finalBlob: Blob;
  finalMime: string;
  durationSec: number;
  hasSignal: boolean;
} | null> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await decodeWithFastAudioContext(arrayBuffer);
    if (!decoded) return null;

    const durationSec = decoded.duration || 0;
    const len = decoded.length || 0;
    if (len === 0) {
      return { finalBlob: blob, finalMime: cleanMime, durationSec: 0, hasSignal: false };
    }

    const numChannels = decoded.numberOfChannels || 1;
    // Fast peak scan (stride 2 on >2s clips for instant check)
    const ch0 = decoded.getChannelData(0);
    const step = len > 48000 ? 2 : 1;
    let maxAbs = 0;
    for (let i = 0; i < len; i += step) {
      const a = Math.abs(ch0[i]);
      if (a > maxAbs) maxAbs = a;
    }

    const hasSignal = maxAbs > 0.00004;
    if (!hasSignal || durationSec < 0.04) {
      return { finalBlob: blob, finalMime: cleanMime, durationSec, hasSignal };
    }

    // Keep small compressed opus/aac/mp4 recordings as-is when voice amplitude is already loud and clear:
    // ~8x-12x smaller upload than PCM WAV -> dramatically faster on mobile 4G networks.
    if (
      GEMINI_FAST_COMPRESSED_MIMES.has(cleanMime) &&
      maxAbs >= 0.1 &&
      blob.size <= 110 * 1024
    ) {
      return {
        finalBlob: blob,
        finalMime: cleanMime,
        durationSec,
        hasSignal: true,
      };
    }

    // Otherwise (quiet Bluetooth/far mic needing gain boost or oversized audio), normalize to 16kHz WAV
    const mono = new Float32Array(len);
    for (let ch = 0; ch < numChannels; ch++) {
      const chData = decoded.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        mono[i] += chData[i] / numChannels;
      }
    }
    const wavBlob = encodePcmToWavBlob([mono], decoded.sampleRate || 44100);
    return {
      finalBlob: wavBlob,
      finalMime: "audio/wav",
      durationSec,
      hasSignal: true,
    };
  } catch {
    return null;
  }
}

async function acquireMicrophoneStream(): Promise<{
  stream: MediaStream;
  isBluetooth: boolean;
}> {
  const md = navigator.mediaDevices;
  const preferred = await resolvePreferredAudioDevice();
  const preferredId =
    preferred.deviceId && preferred.deviceId !== "default"
      ? preferred.deviceId
      : null;

  const finalize = (stream: MediaStream) => {
    notifyMicDevicesUpdated();
    const trackLabel = stream.getAudioTracks()[0]?.label || preferred.label || "";
    return {
      stream,
      isBluetooth: preferred.isBluetooth || isBluetoothOrWirelessLabel(trackLabel),
    };
  };

  if (isMobileDevice()) {
    try {
      const mobileAudioConstraint: MediaTrackConstraints = {
        ...(preferredId ? { deviceId: { ideal: preferredId } } : {}),
        echoCancellation: { ideal: true },
        noiseSuppression: { ideal: true },
        autoGainControl: { ideal: true },
      };
      return finalize(await md.getUserMedia({ audio: mobileAudioConstraint }));
    } catch (mobileErr) {
      const mobileName = mobileErr instanceof Error ? mobileErr.name : "";
      if (
        mobileName === "NotAllowedError" ||
        mobileName === "PermissionDeniedError" ||
        mobileName === "SecurityError"
      ) {
        throw mobileErr;
      }
      if (preferredId) {
        try {
          return finalize(await md.getUserMedia({ audio: true }));
        } catch {
          // continue to enumerate fallback below
        }
      }
      if (
        mobileName === "NotFoundError" &&
        typeof md.enumerateDevices === "function"
      ) {
        try {
          const devices = await md.enumerateDevices();
          const audioInputs = devices.filter((d) => d.kind === "audioinput");
          for (const dev of audioInputs) {
            if (!dev.deviceId) continue;
            try {
              return finalize(
                await md.getUserMedia({
                  audio: { deviceId: { ideal: dev.deviceId } },
                })
              );
            } catch {
              // try next audioinput
            }
          }
        } catch {
          // ignore enumerateDevices failure
        }
      }
      throw mobileErr;
    }
  }

  try {
    return finalize(
      await md.getUserMedia({
        audio: {
          ...(preferredId ? { deviceId: { ideal: preferredId } } : {}),
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true },
        },
      })
    );
  } catch (primaryErr) {
    const primaryName = primaryErr instanceof Error ? primaryErr.name : "";
    if (
      primaryName === "NotAllowedError" ||
      primaryName === "PermissionDeniedError" ||
      primaryName === "SecurityError"
    ) {
      throw primaryErr;
    }

    try {
      return finalize(await md.getUserMedia({ audio: true }));
    } catch (fallbackErr) {
      const fallbackName = fallbackErr instanceof Error ? fallbackErr.name : "";
      if (
        fallbackName === "NotFoundError" &&
        typeof md.enumerateDevices === "function"
      ) {
        try {
          const devices = await md.enumerateDevices();
          const audioInputs = devices.filter((d) => d.kind === "audioinput");
          for (const dev of audioInputs) {
            if (!dev.deviceId) continue;
            try {
              return finalize(
                await md.getUserMedia({
                  audio: { deviceId: { ideal: dev.deviceId } },
                })
              );
            } catch {
              // try next audioinput
            }
          }
        } catch {
          // ignore enumerateDevices failure
        }
      }
      throw fallbackErr;
    }
  }
}

export interface SpeechInputResult {
  transcript: string;
  audioBase64?: string;
  mimeType?: string;
  source: "speech_api" | "ai_recorder";
}

export type SpeechInputLang = "zh-CN" | "vi-VN" | "pinyin" | "auto";
export type MicErrorCode =
  | "not_found"
  | "not_allowed"
  | "not_readable"
  | "no_speech"
  | "other"
  | null;

export interface UseChineseSpeechInputOptions {
  lang?: SpeechInputLang;
  preferRecorder?: boolean;
  contextHint?: string;
  autoTranscribeOnStop?: boolean;
  autoStopOnSilence?: boolean;
  silenceStopMs?: number;
  maxUtteranceMs?: number;
  onTranscript?: (result: SpeechInputResult) => void;
  onInterim?: (text: string) => void;
  onEmptyOrError?: (code?: MicErrorCode) => void;
}

export function useChineseSpeechInput(options: UseChineseSpeechInputOptions = {}) {
  const {
    lang = "zh-CN",
    preferRecorder = false,
    contextHint = "",
    autoTranscribeOnStop = true,
    autoStopOnSilence = false,
    silenceStopMs,
    maxUtteranceMs,
    onTranscript,
    onInterim,
    onEmptyOrError,
  } = options;

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<MicErrorCode>(null);
  const [activeMode, setActiveMode] = useState<"speech_api" | "ai_recorder">(
    preferRecorder || isMobileDevice() || isInsideIframe() || isInAppBrowser()
      ? "ai_recorder"
      : "speech_api"
  );

  const onTranscriptRef = useRef(onTranscript);
  const onInterimRef = useRef(onInterim);
  const onEmptyOrErrorRef = useRef(onEmptyOrError);
  const contextHintRef = useRef(contextHint);
  const langRef = useRef<SpeechInputLang>(lang);
  const preferRecorderRef = useRef(preferRecorder);
  const autoTranscribeOnStopRef = useRef(autoTranscribeOnStop);
  const sessionAutoTranscribeRef = useRef(autoTranscribeOnStop);
  const autoStopOnSilenceRef = useRef(autoStopOnSilence);
  const silenceStopMsRef = useRef(silenceStopMs);
  const maxUtteranceMsRef = useRef(maxUtteranceMs);
  const stopRef = useRef<() => void>(() => {});
  onTranscriptRef.current = onTranscript;
  onInterimRef.current = onInterim;
  onEmptyOrErrorRef.current = onEmptyOrError;
  contextHintRef.current = contextHint;
  langRef.current = lang;
  preferRecorderRef.current = preferRecorder;
  autoTranscribeOnStopRef.current = autoTranscribeOnStop;
  autoStopOnSilenceRef.current = autoStopOnSilence;
  silenceStopMsRef.current = silenceStopMs;
  maxUtteranceMsRef.current = maxUtteranceMs;

  // Monotonic session ID to guarantee stale callbacks from prior sessions never clobber new ones
  const sessionIdRef = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const prewarmedAudioCtxRef = useRef<AudioContext | null>(null);
  const wavProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const wavSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const wavChunksRef = useRef<Float32Array[]>([]);
  const wavSampleRateRef = useRef<number>(44100);
  const wavPeakAmplitudeRef = useRef<number>(0);
  const isWavRecordingRef = useRef(false);
  const activeIsBluetoothRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceMaxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceVadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isListeningRef = useRef(false);
  const isTranscribingRef = useRef(false);
  const errorCodeRef = useRef<MicErrorCode>(null);
  const chunksRef = useRef<Blob[]>([]);
  const committedSpeechTextRef = useRef("");
  const sessionFinalTextRef = useRef("");
  const sessionInterimTextRef = useRef("");
  const interimTextRef = useRef("");
  const isSpeechApiLoopActiveRef = useRef(false);
  const speechRestartCountRef = useRef(0);
  const hadSpeechResultRef = useRef(false);
  const userStoppedRef = useRef(false);
  const forceRecorderFallbackRef = useRef(false);
  const forceWavRecorderRef = useRef(false);
  const preferMediaRecorderFallbackRef = useRef(false);
  const sidecarRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const sidecarTranscriptRef = useRef("");
  const cancelledRef = useRef(false);
  const autoSilentTimeoutRef = useRef(false);

  isListeningRef.current = isListening;
  isTranscribingRef.current = isTranscribing;
  errorCodeRef.current = errorCode;

  const clearTimers = useCallback(() => {
    if (startWatchdogRef.current !== null) {
      clearTimeout(startWatchdogRef.current);
      startWatchdogRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (speechRestartTimerRef.current !== null) {
      clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = null;
    }
    if (pulseTimerRef.current !== null) {
      clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    if (silenceMaxTimerRef.current !== null) {
      clearTimeout(silenceMaxTimerRef.current);
      silenceMaxTimerRef.current = null;
    }
    if (silenceVadTimerRef.current !== null) {
      clearInterval(silenceVadTimerRef.current);
      silenceVadTimerRef.current = null;
    }
  }, []);

  const cleanupAudioGraph = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pulseTimerRef.current !== null) {
      clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    if (wavProcessorRef.current) {
      try {
        wavProcessorRef.current.onaudioprocess = null;
        wavProcessorRef.current.disconnect();
      } catch {
        // ignore
      }
      wavProcessorRef.current = null;
    }
    if (wavSourceRef.current) {
      try {
        wavSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      wavSourceRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (prewarmedAudioCtxRef.current) {
      prewarmedAudioCtxRef.current.close().catch(() => undefined);
      prewarmedAudioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    isWavRecordingRef.current = false;
    setAudioLevel(0);
  }, []);

  const teardownActiveEngines = useCallback(() => {
    clearTimers();
    isSpeechApiLoopActiveRef.current = false;
    if (recognitionRef.current) {
      const oldRec = recognitionRef.current;
      recognitionRef.current = null;
      oldRec.onstart = null;
      oldRec.onresult = null;
      oldRec.onerror = null;
      oldRec.onend = null;
      try {
        oldRec.abort();
      } catch {
        // ignore
      }
    }
    if (sidecarRecognitionRef.current) {
      const oldSidecar = sidecarRecognitionRef.current;
      sidecarRecognitionRef.current = null;
      oldSidecar.onstart = null;
      oldSidecar.onresult = null;
      oldSidecar.onerror = null;
      oldSidecar.onend = null;
      try {
        oldSidecar.abort();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current) {
      const oldRecorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      oldRecorder.ondataavailable = null;
      oldRecorder.onstop = null;
      oldRecorder.onerror = null;
      if (oldRecorder.state !== "inactive") {
        try {
          oldRecorder.stop();
        } catch {
          // ignore
        }
      }
    }
    cleanupAudioGraph();
  }, [clearTimers, cleanupAudioGraph]);

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      cancelledRef.current = true;
      teardownActiveEngines();
    };
  }, [teardownActiveEngines]);

  const processRecordedBlob = useCallback(
    async (blob: Blob, rawMime: string, mySessionId: number) => {
      if (blob.size < 100) {
        if (autoStopOnSilenceRef.current) {
          setErrorCode("no_speech");
          onEmptyOrErrorRef.current?.("no_speech");
          return;
        }
        setError("Âm thanh thu được quá ngắn. Hãy bấm Micro, nói rõ rồi bấm Dừng.");
        setErrorCode("other");
        onEmptyOrErrorRef.current?.("other");
        return;
      }

      let finalBlob = blob;
      let cleanMime = normalizeAudioMimeType(rawMime);

      try {
        // Fast path for single-hop direct voice conversation (autoTranscribeOnStop=false):
        // skip OfflineAudioContext decode/re-encode for compact compressed audio so the turn sends instantaneously.
        if (
          !sessionAutoTranscribeRef.current &&
          GEMINI_FAST_COMPRESSED_MIMES.has(cleanMime) &&
          blob.size >= 400 &&
          blob.size <= 260 * 1024
        ) {
          const fastBase64 = await blobToBase64(blob);
          if (sessionIdRef.current !== mySessionId || cancelledRef.current) {
            return;
          }
          const sidecarText = sidecarTranscriptRef.current.trim();
          sidecarTranscriptRef.current = "";
          onTranscriptRef.current?.({
            transcript: sidecarText,
            audioBase64: fastBase64,
            mimeType: cleanMime,
            source: "ai_recorder",
          });
          return;
        }

        setIsTranscribing(true);
        isTranscribingRef.current = true;

        const skipHeavyDecode =
          sessionAutoTranscribeRef.current &&
          finalBlob.size >= 800 &&
          finalBlob.size <= 350_000;
        if (cleanMime !== "audio/wav" && !skipHeavyDecode) {
          const analyzed = await analyzeAndOptimizeAudioBlob(blob, cleanMime);
          if (sessionIdRef.current !== mySessionId || cancelledRef.current) {
            return;
          }
          if (analyzed) {
            if (analyzed.durationSec < 0.04) {
              if (autoStopOnSilenceRef.current) {
                setErrorCode("no_speech");
                onEmptyOrErrorRef.current?.("no_speech");
                return;
              }
              setError(
                "Đoạn ghi âm quá ngắn. Hãy giữ 1 giây khi nói rồi mới bấm Dừng."
              );
              setErrorCode("other");
              onEmptyOrErrorRef.current?.("other");
              return;
            }
            if (!analyzed.hasSignal) {
              if (autoStopOnSilenceRef.current) {
                setErrorCode("no_speech");
                onEmptyOrErrorRef.current?.("no_speech");
                return;
              }
              setError(
                activeIsBluetoothRef.current
                  ? "Tai nghe/Micro chưa truyền tín hiệu giọng nói. Hãy nói gần mic hơn hoặc chuyển sang Micro điện thoại ở mục Âm thanh."
                  : "Micro chưa thu được tín hiệu tiếng nói. Hãy kiểm tra quyền Micro hoặc nói gần hơn rồi bấm Thử lại."
              );
              setErrorCode("other");
              onEmptyOrErrorRef.current?.("other");
              return;
            }
            finalBlob = analyzed.finalBlob;
            cleanMime = analyzed.finalMime;
          } else if (blob.size < 350) {
            if (autoStopOnSilenceRef.current) {
              setErrorCode("no_speech");
              onEmptyOrErrorRef.current?.("no_speech");
              return;
            }
            setError(
              "Chưa thu được tín hiệu âm thanh từ Micro. Hãy bấm Thử lại và nói rõ 1–2 giây rồi bấm Dừng."
            );
            setErrorCode("other");
            onEmptyOrErrorRef.current?.("other");
            return;
          }
          // If decodeAudioData returned null (mobile container quirk) but blob.size >= 350,
          // pass the original compressed audio blob directly to Gemini.
        }

        const audioBase64 = await blobToBase64(finalBlob);
        if (sessionIdRef.current !== mySessionId || cancelledRef.current) {
          return;
        }

        const sidecarText = sidecarTranscriptRef.current.trim();
        sidecarTranscriptRef.current = "";

        if (!sessionAutoTranscribeRef.current) {
          onTranscriptRef.current?.({
            transcript: sidecarText,
            audioBase64,
            mimeType: cleanMime,
            source: "ai_recorder",
          });
          return;
        }

        if (isGeminiQuotaExhausted()) {
          if (sidecarText) {
            onTranscriptRef.current?.({
              transcript: sidecarText,
              audioBase64,
              mimeType: cleanMime,
              source: "speech_api",
            });
            return;
          }
          const hasBrowserRec = Boolean(getSpeechRecognitionCtor());
          setError(
            hasBrowserRec && !isInAppBrowser()
              ? "Hạn mức giọng nói AI tạm hết — đã chuyển sang nhận diện trình duyệt. Hãy bấm Micro lại để nói."
              : "Hạn mức nhận diện giọng nói AI tạm hết và khung trình duyệt này chưa hỗ trợ đọc trực tiếp. Bạn có thể gõ chữ trực tiếp hoặc mở trang ở tab Chrome/Safari mới."
          );
          setErrorCode("other");
          onEmptyOrErrorRef.current?.();
          return;
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7500);
        let res: Response;
        try {
          res = await fetch("/api/speech/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: cleanMime,
              contextHint: contextHintRef.current,
              lang: langRef.current,
            }),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }
        const rawText = await res.text();
        let data: { error?: string; transcript?: string; code?: string; retryAfterSeconds?: number } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = {};
        }
        if (sessionIdRef.current !== mySessionId || cancelledRef.current) {
          return;
        }
        if (!res.ok) {
          if (isQuotaExhaustedHttpResponse(res.status, data)) {
            markGeminiQuotaExhausted(
              Number(data.retryAfterSeconds || res.headers.get("Retry-After") || 300)
            );
            if (sidecarText) {
              onTranscriptRef.current?.({
                transcript: sidecarText,
                audioBase64,
                mimeType: cleanMime,
                source: "speech_api",
              });
              return;
            }
            if (getSpeechRecognitionCtor()) {
              forceRecorderFallbackRef.current = false;
              throw new Error(
                "Hạn mức AI tạm hết — đã tự chuyển sang nhận diện trình duyệt miễn phí. Vui lòng bấm Micro lại để nói."
              );
            }
          }
          throw new Error(data.error || "Không thể nhận diện giọng nói lúc này. Vui lòng thử lại.");
        }

        const transcript = String(data.transcript || sidecarText || "").trim();
        if (!transcript) {
          if (autoStopOnSilenceRef.current) {
            setErrorCode("no_speech");
            onEmptyOrErrorRef.current?.("no_speech");
            return;
          }
          setError("Chưa nghe rõ giọng nói. Bạn hãy bấm micro và nói to rõ hơn nhé.");
          setErrorCode("other");
          onEmptyOrErrorRef.current?.("other");
          return;
        }

        onTranscriptRef.current?.({
          transcript,
          audioBase64,
          mimeType: cleanMime,
          source: "ai_recorder",
        });
      } catch (err) {
        if (sessionIdRef.current === mySessionId) {
          setError(
            err instanceof Error ? err.message : "Không thể xử lý âm thanh từ micro."
          );
          setErrorCode("other");
          onEmptyOrErrorRef.current?.("other");
        }
      } finally {
        if (sessionIdRef.current === mySessionId) {
          setIsTranscribing(false);
          isTranscribingRef.current = false;
        }
      }
    },
    []
  );

  const startWavFallbackRecorder = useCallback(
    async (stream: MediaStream, mySessionId: number): Promise<boolean> => {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      try {
        const ctx = prewarmedAudioCtxRef.current || new AudioCtx();
        prewarmedAudioCtxRef.current = null;
        if (ctx.state === "suspended") {
          await Promise.race([
            ctx.resume().catch(() => undefined),
            new Promise((resolve) => setTimeout(resolve, 450)),
          ]);
        }
        if (sessionIdRef.current !== mySessionId || cancelledRef.current) {
          ctx.close().catch(() => undefined);
          return false;
        }
        if (ctx.state !== "running") {
          ctx.close().catch(() => undefined);
          return false;
        }
        audioCtxRef.current = ctx;
        wavSampleRateRef.current = ctx.sampleRate || 44100;
        wavChunksRef.current = [];
        wavPeakAmplitudeRef.current = 0;

        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(2048, 1, 1);
        wavSourceRef.current = source;
        wavProcessorRef.current = processor;
        isWavRecordingRef.current = true;
        const recordingStartedAt = Date.now();
        let speechDetected = false;
        let speechFrames = 0;
        let lastSpeechAt = recordingStartedAt;
        let noiseFloor = 0.01;
        let autoStopTriggered = false;

        processor.onaudioprocess = (ev) => {
          const out = ev.outputBuffer?.getChannelData(0);
          if (out) out.fill(0);
          if (sessionIdRef.current !== mySessionId || cancelledRef.current || !isWavRecordingRef.current) {
            return;
          }
          const input = ev.inputBuffer.getChannelData(0);
          wavChunksRef.current.push(new Float32Array(input));
          let sumSq = 0;
          let count = 0;
          let blockPeak = 0;
          for (let i = 0; i < input.length; i += 2) {
            const s = input[i];
            const abs = Math.abs(s);
            sumSq += s * s;
            count += 1;
            if (abs > blockPeak) blockPeak = abs;
          }
          if (blockPeak > wavPeakAmplitudeRef.current) {
            wavPeakAmplitudeRef.current = blockPeak;
          }
          const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
          const level = Math.min(1, rms * 10);
          setAudioLevel(level);

          if (autoStopOnSilenceRef.current && !autoStopTriggered) {
            const now = Date.now();
            const elapsed = now - recordingStartedAt;
            if (elapsed >= 220) {
              const speechThreshold = Math.max(0.025, noiseFloor * 2.2);
              if (level >= speechThreshold) {
                speechFrames += 1;
                if (speechFrames >= 2) {
                  speechDetected = true;
                }
                lastSpeechAt = now;
              } else {
                noiseFloor = noiseFloor * 0.96 + level * 0.04;
                if (speechDetected && now - lastSpeechAt >= (silenceStopMsRef.current ?? 700)) {
                  autoStopTriggered = true;
                  setTimeout(() => stopRef.current(), 0);
                  return;
                }
              }
            }
          }
        };

        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(ctx.destination);

        setActiveMode("ai_recorder");
        setIsListening(true);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const startRecorder = useCallback(
    async (prewarmedCtx?: AudioContext | null) => {
      const mobile = isMobileDevice();
      const inIframe = isInsideIframe();
      const inApp = isInAppBrowser();

      if (typeof window !== "undefined" && window.isSecureContext === false) {
        if (prewarmedCtx) prewarmedCtx.close().catch(() => undefined);
        setError(
          "Micro trên điện thoại yêu cầu trang web chạy qua HTTPS. Vui lòng mở ứng dụng bằng liên kết HTTPS trên Safari (iPhone) hoặc Chrome (Android)."
        );
        setErrorCode("not_allowed");
        onEmptyOrErrorRef.current?.();
        return;
      }

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        if (prewarmedCtx) prewarmedCtx.close().catch(() => undefined);
        setErrorCode("not_found");
        if (inApp || (mobile && inIframe)) {
          setError(
            "Trình duyệt trong ứng dụng hoặc khung xem trước trên điện thoại không hỗ trợ mở Micro. Hãy bấm mở trang bằng Safari (iPhone) hoặc Chrome (Android) ở tab mới."
          );
        } else {
          setError(
            "Trình duyệt hiện tại không hỗ trợ truy cập Micro. Hãy dùng Safari (iPhone) hoặc Chrome (Android) phiên bản mới."
          );
        }
        onEmptyOrErrorRef.current?.();
        return;
      }

      teardownActiveEngines();
      const mySessionId = ++sessionIdRef.current;
      prewarmedAudioCtxRef.current = prewarmedCtx || null;

      setError(null);
      setErrorCode(null);
      setInterimText("");
      interimTextRef.current = "";
      cancelledRef.current = false;
      userStoppedRef.current = false;

      try {
        const { stream, isBluetooth } = await acquireMicrophoneStream();
        if (sessionIdRef.current !== mySessionId || cancelledRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          if (prewarmedAudioCtxRef.current) {
            prewarmedAudioCtxRef.current.close().catch(() => undefined);
            prewarmedAudioCtxRef.current = null;
          }
          return;
        }

        if (stream.getAudioTracks().length === 0) {
          stream.getTracks().forEach((t) => t.stop());
          if (prewarmedAudioCtxRef.current) {
            prewarmedAudioCtxRef.current.close().catch(() => undefined);
            prewarmedAudioCtxRef.current = null;
          }
          setError("Không phát hiện kênh thu âm từ Micro.");
          setErrorCode("not_found");
          onEmptyOrErrorRef.current?.();
          return;
        }

        activeIsBluetoothRef.current = isBluetooth;
        mediaStreamRef.current = stream;

        // Guard against Bluetooth headset disconnecting mid-recording
        const primaryTrack = stream.getAudioTracks()[0];
        if (primaryTrack) {
          primaryTrack.onended = () => {
            if (sessionIdRef.current !== mySessionId || cancelledRef.current) return;
            if (isWavRecordingRef.current || mediaRecorderRef.current) {
              cleanupAudioGraph();
              mediaRecorderRef.current = null;
              setIsListening(false);
              setError(
                "Thiết bị micro / tai nghe không dây vừa ngắt kết nối. Vui lòng kết nối lại hoặc chọn Micro khác."
              );
              setErrorCode("not_found");
              onEmptyOrErrorRef.current?.();
            }
          };
        }

        // Primary path: native MediaRecorder (works reliably across Android Chrome, iOS Safari,
        // Bluetooth headsets, and iframe contexts without Web Audio gesture/sample-rate locks).
        autoSilentTimeoutRef.current = false;
        let startedMediaRecorder = false;
        let vadSpeechDetected = false;
        let vadSpeechChunks = 0;
        let vadLastSpeechAt = Date.now();
        let vadBaselineBytes = 0;
        let vadBaselineSamples = 0;
        let vadAutoStopped = false;
        let vadWebAudioActive = false;

        if (typeof MediaRecorder !== "undefined" && !forceWavRecorderRef.current) {
          const chosenMime = pickSupportedRecorderMimeType();
          const attempts: Array<MediaRecorderOptions | undefined> = chosenMime
            ? [{ mimeType: chosenMime }, undefined]
            : [undefined];

          for (const opts of attempts) {
            let candidate: MediaRecorder | null = null;
            try {
              candidate = opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);
              chunksRef.current = [];
              let lastChunkBytes = 0;
              const recStartedAt = Date.now();

              candidate.ondataavailable = (ev) => {
                if (sessionIdRef.current !== mySessionId) return;
                if (ev.data && ev.data.size > 0) {
                  chunksRef.current.push(ev.data);
                  lastChunkBytes = ev.data.size;
                  if (mobile && !vadWebAudioActive) {
                    const byteFactor = Math.min(0.95, 0.24 + lastChunkBytes / 4500);
                    setAudioLevel(byteFactor);
                  }
                  // Zero-AudioContext chunk-byte VAD fallback (runs safely on iOS Safari & Android BT too)
                  if (autoStopOnSilenceRef.current && !vadWebAudioActive && !vadAutoStopped) {
                    const now = Date.now();
                    const elapsed = now - recStartedAt;
                    if (elapsed <= 220 && vadBaselineSamples < 2) {
                      vadBaselineBytes = Math.min(
                        1100,
                        (vadBaselineBytes * vadBaselineSamples + lastChunkBytes) /
                          (vadBaselineSamples + 1)
                      );
                      vadBaselineSamples += 1;
                    } else if (elapsed > 140) {
                      const effectiveBaseline = vadBaselineSamples > 0 ? Math.min(vadBaselineBytes, 1100) : 500;
                      const threshold = Math.max(580, effectiveBaseline * 1.24);
                      if (lastChunkBytes >= threshold) {
                        vadSpeechChunks += 1;
                        if (vadSpeechChunks >= 1) {
                          vadSpeechDetected = true;
                        }
                        vadLastSpeechAt = now;
                      } else {
                        vadBaselineBytes = Math.min(
                          1100,
                          effectiveBaseline * 0.92 + lastChunkBytes * 0.08
                        );
                        if (
                          vadSpeechDetected &&
                          now - vadLastSpeechAt >= (silenceStopMsRef.current ? Math.max(700, silenceStopMsRef.current) : 850)
                        ) {
                          vadAutoStopped = true;
                          setTimeout(() => stopRef.current(), 0);
                        }
                      }
                    }
                  }
                }
              };

              candidate.onerror = () => {
                if (sessionIdRef.current !== mySessionId) return;
                cleanupAudioGraph();
                mediaRecorderRef.current = null;
                setIsListening(false);
                isListeningRef.current = false;
                setError("Thiết bị thu âm gặp sự cố. Vui lòng thử bấm Nói lại.");
                setErrorCode("other");
                onEmptyOrErrorRef.current?.("other");
              };

              candidate.onstop = async () => {
                if (sessionIdRef.current !== mySessionId) return;
                const firstChunkType = chunksRef.current[0]?.type || "";
                const recordedMime = normalizeAudioMimeType(
                  candidate?.mimeType ||
                    firstChunkType ||
                    chosenMime ||
                    (isAppleMobileOrSafari() ? "audio/mp4" : "audio/webm")
                );
                const blob = new Blob(chunksRef.current, { type: recordedMime });
                const wasSilentTimeout = autoSilentTimeoutRef.current;
                autoSilentTimeoutRef.current = false;
                cleanupAudioGraph();
                mediaRecorderRef.current = null;
                setIsListening(false);
                isListeningRef.current = false;

                if (cancelledRef.current) {
                  return;
                }
                if (wasSilentTimeout && !vadSpeechDetected) {
                  setErrorCode("no_speech");
                  onEmptyOrErrorRef.current?.("no_speech");
                  return;
                }

                await processRecordedBlob(blob, recordedMime, mySessionId);
              };

              // On non-Apple (Android/Desktop Chrome), pass 160ms timeslice so quick utterances
              // flush chunks rapidly AND enable responsive chunk-byte silence detection.
              if (isAppleMobileOrSafari() && !autoStopOnSilenceRef.current) {
                candidate.start();
              } else {
                candidate.start(160);
              }
              mediaRecorderRef.current = candidate;
              startedMediaRecorder = true;
              break;
            } catch {
              if (candidate) {
                candidate.ondataavailable = null;
                candidate.onstop = null;
                candidate.onerror = null;
              }
            }
          }
        }

        if (startedMediaRecorder) {
          if (prewarmedAudioCtxRef.current) {
            prewarmedAudioCtxRef.current.close().catch(() => undefined);
            prewarmedAudioCtxRef.current = null;
          }

          // Use silent read-only AnalyserNode (NEVER connected to destination) on desktop
          // and non-BT Android Chrome for crisp RMS level + automatic silence stop.
          // On iOS Safari & Bluetooth headsets, keep AudioContext untouched and use chunk-byte VAD.
          const canUseSafeAnalyser =
            (!mobile && !isAppleMobileOrSafari()) ||
            (mobile && !isAppleMobileOrSafari() && !isBluetooth && autoStopOnSilenceRef.current);

          if (!canUseSafeAnalyser) {
            if (mobile) {
              pulseTimerRef.current = setInterval(() => {
                if (sessionIdRef.current !== mySessionId) return;
                setAudioLevel((prev) => (prev < 0.04 ? 0 : prev * 0.72));
              }, 140);
            }
          } else {
            try {
              const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext })
                  .webkitAudioContext;
              if (AudioCtx) {
                const ctx = new AudioCtx();
                if (ctx.state === "suspended") {
                  void ctx.resume().catch(() => undefined);
                }
                audioCtxRef.current = ctx;
                const src = ctx.createMediaStreamSource(stream);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                src.connect(analyser);
                const dataArray = new Uint8Array(analyser.frequencyBinCount);
                const vadStartedAt = Date.now();
                let rmsNoiseFloor = 0.012;
                let rmsSpeechFrames = 0;

                const sampleLevel = () => {
                  if (sessionIdRef.current !== mySessionId || cancelledRef.current) return;
                  if (ctx.state !== "running") return;
                  vadWebAudioActive = true;
                  analyser.getByteFrequencyData(dataArray);
                  // Measure only the human speech band (~250Hz - 4kHz) instead of diluting across silent high bins
                  const startBin = 2;
                  const endBin = Math.min(dataArray.length, 44);
                  let sum = 0;
                  let count = 0;
                  for (let i = startBin; i < endBin; i++) {
                    sum += dataArray[i];
                    count += 1;
                  }
                  const avg = count > 0 ? sum / count / 95 : 0;
                  const level = Math.min(1, avg);
                  setAudioLevel(level);

                  if (autoStopOnSilenceRef.current && !vadAutoStopped) {
                    const now = Date.now();
                    const elapsed = now - vadStartedAt;
                    if (elapsed >= 120) {
                      const cappedFloor = Math.min(rmsNoiseFloor, 0.08);
                      const threshold = Math.max(0.032, cappedFloor * 1.55);
                      if (level >= threshold) {
                        rmsSpeechFrames += 1;
                        if (rmsSpeechFrames >= 2) {
                          vadSpeechDetected = true;
                        }
                        vadLastSpeechAt = now;
                      } else {
                        rmsNoiseFloor = Math.min(0.08, cappedFloor * 0.94 + level * 0.06);
                        if (vadSpeechDetected && now - vadLastSpeechAt >= (silenceStopMsRef.current ?? 750)) {
                          vadAutoStopped = true;
                          setTimeout(() => stopRef.current(), 0);
                        }
                      }
                    }
                  }
                };

                if (mobile) {
                  silenceVadTimerRef.current = setInterval(sampleLevel, 50);
                } else {
                  const tick = () => {
                    if (sessionIdRef.current !== mySessionId) return;
                    sampleLevel();
                    rafRef.current = requestAnimationFrame(tick);
                  };
                  tick();
                }
              }
            } catch {
              // Ignore visualizer/VAD failure; chunk-byte VAD + max timer still protect hands-free
            }
          }

          // Hard max-utterance cap for hands-free mode so Android/iOS never records forever
          if (autoStopOnSilenceRef.current) {
            if (silenceMaxTimerRef.current !== null) {
              clearTimeout(silenceMaxTimerRef.current);
            }
            const recCapStart = Date.now();
            const capMs = maxUtteranceMsRef.current ?? 13000;
            silenceMaxTimerRef.current = setTimeout(() => {
              if (sessionIdRef.current !== mySessionId || cancelledRef.current || vadAutoStopped) {
                return;
              }
              vadAutoStopped = true;
              if (!vadSpeechDetected && Date.now() - recCapStart >= Math.max(6000, capMs - 2500)) {
                autoSilentTimeoutRef.current = true;
              }
              stopRef.current();
            }, capMs);
          }

          setActiveMode("ai_recorder");
          setIsListening(true);
          isListeningRef.current = true;

          // On desktop browsers outside iframes, attach silent browser SpeechRecognition sidecar
          // so even if Gemini AI quota is exhausted, exact Chinese Hanzi transcription is captured alongside audio.
          sidecarTranscriptRef.current = "";
          const SidecarCtor =
            !mobile && !inIframe && !inApp ? getSpeechRecognitionCtor() : null;
          if (SidecarCtor && langRef.current !== "pinyin") {
            try {
              const sRec = new SidecarCtor();
              sRec.lang = langRef.current === "vi-VN" ? "vi-VN" : "zh-CN";
              sRec.continuous = true;
              sRec.interimResults = true;
              sRec.maxAlternatives = 1;
              sRec.onresult = (ev) => {
                if (sessionIdRef.current !== mySessionId) return;
                let acc = "";
                for (let i = 0; i < ev.results.length; i++) {
                  const t = ev.results[i]?.[0]?.transcript || "";
                  if (t) acc += t;
                }
                if (acc.trim()) {
                  sidecarTranscriptRef.current = acc.trim();
                }
              };
              sRec.onerror = () => {
                // Silent sidecar: never fail MediaRecorder if Web Speech is unavailable
              };
              sidecarRecognitionRef.current = sRec;
              sRec.start();
            } catch {
              sidecarRecognitionRef.current = null;
            }
          }
          return;
        }

        // Fallback to Web Audio PCM WAV recorder only if MediaRecorder is unavailable or failed
        const startedWav = await startWavFallbackRecorder(stream, mySessionId);
        if (!startedWav) {
          cleanupAudioGraph();
          setIsListening(false);
          setError("Trình duyệt này chưa hỗ trợ ghi âm. Vui lòng mở bằng Safari hoặc Chrome mới nhất.");
          setErrorCode("other");
          onEmptyOrErrorRef.current?.();
        }
      } catch (err) {
        if (sessionIdRef.current !== mySessionId) return;
        cleanupAudioGraph();
        mediaRecorderRef.current = null;
        setIsListening(false);
        forceRecorderFallbackRef.current = false;

        const name = err instanceof Error ? err.name : "";

        if (
          name === "NotAllowedError" ||
          name === "PermissionDeniedError" ||
          name === "SecurityError"
        ) {
          setErrorCode("not_allowed");
          if (inIframe || inApp) {
            setError(
              "Khung xem trước hoặc trình duyệt trong ứng dụng đang chặn quyền Micro. Hãy bấm mở trang web trực tiếp ở tab mới bằng Safari (iPhone) hoặc Chrome (Android)."
            );
          } else if (mobile) {
            setError(
              "Chưa cấp quyền Micro cho trình duyệt. Trên iPhone hãy bấm aA/ổ khóa > Cài đặt trang web > Micro: Cho phép (hoặc Cài đặt > Safari > Micro). Trên Android hãy bấm biểu tượng ổ khóa > Quyền > Cho phép Micro."
            );
          } else {
            setError(
              "Trình duyệt chưa cấp quyền Micro. Vui lòng bấm cho phép Micro trên thanh địa chỉ."
            );
          }
        } else if (name === "NotReadableError" || name === "TrackStartError") {
          setErrorCode("not_readable");
          setError(
            "Micro đang được ứng dụng hoặc tab khác sử dụng. Hãy đóng ứng dụng kia rồi bấm Thử lại."
          );
        } else if (name === "NotFoundError") {
          setErrorCode("not_found");
          setError(
            inIframe || inApp
              ? "Không tìm thấy thiết bị Micro hoặc khung xem trước trên điện thoại chưa cho phép Micro. Hãy mở trực tiếp trang web ở tab mới bằng Safari/Chrome."
              : "Không tìm thấy thiết bị Micro trên điện thoại hoặc máy tính. Hãy kiểm tra lại micro và quyền truy cập."
          );
        } else {
          setErrorCode("other");
          setError(
            mobile
              ? "Không thể khởi động Micro trên điện thoại. Hãy kiểm tra quyền Micro trong Safari/Chrome và mở trực tiếp ngoài khung xem trước nếu cần."
              : "Không thể khởi động Micro. Vui lòng kiểm tra quyền truy cập và thử lại."
          );
        }
        onEmptyOrErrorRef.current?.(
          name === "NotAllowedError" ||
            name === "PermissionDeniedError" ||
            name === "SecurityError"
            ? "not_allowed"
            : name === "NotFoundError"
              ? "not_found"
              : name === "NotReadableError" || name === "TrackStartError"
                ? "not_readable"
                : "other"
        );
      }
    },
    [cleanupAudioGraph, processRecordedBlob, startWavFallbackRecorder, teardownActiveEngines]
  );

  const scheduleRecorderFallback = useCallback(
    (persistFallback: boolean) => {
      if (persistFallback) {
        forceRecorderFallbackRef.current = true;
      }
      fallbackTimerRef.current = setTimeout(() => {
        fallbackTimerRef.current = null;
        if (cancelledRef.current) return;
        void startRecorder();
      }, 25);
    },
    [startRecorder]
  );

  const startSpeechApi = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startRecorder();
      return;
    }

    teardownActiveEngines();
    const mySessionId = ++sessionIdRef.current;

    setError(null);
    setErrorCode(null);
    setInterimText("");
    interimTextRef.current = "";
    cancelledRef.current = false;
    userStoppedRef.current = false;
    committedSpeechTextRef.current = "";
    sessionFinalTextRef.current = "";
    sessionInterimTextRef.current = "";
    hadSpeechResultRef.current = false;
    speechRestartCountRef.current = 0;
    isSpeechApiLoopActiveRef.current = true;

    const joinSegments = (base: string, next: string) => {
      const a = base.trim();
      const b = next.trim();
      if (!a) return b;
      if (!b) return a;
      const sep = langRef.current === "vi-VN" ? " " : "";
      return `${a}${sep}${b}`;
    };

    const launchRecognitionInstance = () => {
      if (
        sessionIdRef.current !== mySessionId ||
        cancelledRef.current ||
        userStoppedRef.current
      ) {
        return;
      }

      const recognition = new Ctor();
      recognition.lang = langRef.current === "vi-VN" ? "vi-VN" : "zh-CN";
      recognition.continuous = !autoStopOnSilenceRef.current;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      let startedAt = Date.now();
      let didStart = false;
      let noSpeechOccurred = false;

      if (speechRestartCountRef.current === 0) {
        startWatchdogRef.current = setTimeout(() => {
          if (sessionIdRef.current !== mySessionId || didStart || cancelledRef.current) return;
          teardownActiveEngines();
          scheduleRecorderFallback(true);
        }, 1100);
      }

      recognition.onstart = () => {
        if (sessionIdRef.current !== mySessionId) return;
        didStart = true;
        startedAt = Date.now();
        if (startWatchdogRef.current !== null) {
          clearTimeout(startWatchdogRef.current);
          startWatchdogRef.current = null;
        }
        setActiveMode("speech_api");
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        if (sessionIdRef.current !== mySessionId) return;
        hadSpeechResultRef.current = true;
        let finalChunk = "";
        let interimChunk = "";

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || "";
          if (res.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        sessionFinalTextRef.current = finalChunk;
        sessionInterimTextRef.current = interimChunk;
        const currentChunk = (finalChunk || interimChunk).trim();
        const preview = joinSegments(committedSpeechTextRef.current, currentChunk);
        interimTextRef.current = preview;
        setInterimText(preview);
        onInterimRef.current?.(preview);
      };

      recognition.onerror = (ev) => {
        if (sessionIdRef.current !== mySessionId) return;
        if (startWatchdogRef.current !== null) {
          clearTimeout(startWatchdogRef.current);
          startWatchdogRef.current = null;
        }
        const code = ev.error;

        if (code === "not-allowed" || code === "permission-denied") {
          isSpeechApiLoopActiveRef.current = false;
          // On Apple/Safari where Siri Dictation may be off, fall back to MediaRecorder if available
          if (
            isAppleMobileOrSafari() &&
            typeof navigator?.mediaDevices?.getUserMedia === "function"
          ) {
            teardownActiveEngines();
            scheduleRecorderFallback(true);
            return;
          }
          setIsListening(false);
          recognitionRef.current = null;
          setErrorCode("not_allowed");
          setError(
            "Trình duyệt chưa cấp quyền Micro. Vui lòng cho phép quyền Micro để nói."
          );
          onEmptyOrErrorRef.current?.();
          return;
        }

        const permanentEngineError =
          code === "service-not-allowed" ||
          code === "language-not-supported" ||
          code === "network";

        if (
          (permanentEngineError ||
            code === "audio-capture" ||
            (code === "aborted" && !cancelledRef.current && !userStoppedRef.current)) &&
          !hadSpeechResultRef.current
        ) {
          isSpeechApiLoopActiveRef.current = false;
          teardownActiveEngines();
          scheduleRecorderFallback(permanentEngineError || code === "audio-capture");
          return;
        }

        // If no-speech occurs without any prior recognition result, fallback to AI recorder
        // after initial empty cycle so broken Web Speech implementations never loop silently
        if (
          code === "no-speech" &&
          !autoStopOnSilenceRef.current &&
          !userStoppedRef.current &&
          !cancelledRef.current
        ) {
          noSpeechOccurred = true;
          if (!hadSpeechResultRef.current && speechRestartCountRef.current >= 1) {
            isSpeechApiLoopActiveRef.current = false;
            teardownActiveEngines();
            scheduleRecorderFallback(true);
          }
          return;
        }

        if (code === "aborted" && userStoppedRef.current) {
          return;
        }

        isSpeechApiLoopActiveRef.current = false;
        setIsListening(false);
        recognitionRef.current = null;
        if (code === "no-speech") {
          forceRecorderFallbackRef.current = true;
          setErrorCode("other");
          setError(
            "Chưa nhận diện được giọng nói trực tiếp — đã chuyển sang Ghi âm AI dự phòng. Hãy bấm micro và nói lại nhé."
          );
        } else if (code !== "aborted") {
          setErrorCode("other");
          setError("Không thể nhận diện giọng nói. Vui lòng thử bấm Nói lại.");
        }
        onEmptyOrErrorRef.current?.();
      };

      recognition.onend = () => {
        if (sessionIdRef.current !== mySessionId) return;
        if (startWatchdogRef.current !== null) {
          clearTimeout(startWatchdogRef.current);
          startWatchdogRef.current = null;
        }
        recognitionRef.current = null;

        if (cancelledRef.current) {
          isSpeechApiLoopActiveRef.current = false;
          setIsListening(false);
          return;
        }

        const segmentText =
          sessionFinalTextRef.current.trim() || sessionInterimTextRef.current.trim();
        if (segmentText) {
          committedSpeechTextRef.current = joinSegments(
            committedSpeechTextRef.current,
            segmentText
          );
        }
        sessionFinalTextRef.current = "";
        sessionInterimTextRef.current = "";

        const elapsed = Date.now() - startedAt;
        if (
          ((!didStart && elapsed < 1200) || (noSpeechOccurred && speechRestartCountRef.current >= 1)) &&
          !userStoppedRef.current &&
          !hadSpeechResultRef.current
        ) {
          isSpeechApiLoopActiveRef.current = false;
          scheduleRecorderFallback(true);
          return;
        }

        // Keep listening continuously until the user explicitly stops
        if (!autoStopOnSilenceRef.current && !userStoppedRef.current && !cancelledRef.current) {
          speechRestartCountRef.current += 1;
          setIsListening(true);
          speechRestartTimerRef.current = setTimeout(() => {
            speechRestartTimerRef.current = null;
            launchRecognitionInstance();
          }, 60);
          return;
        }

        isSpeechApiLoopActiveRef.current = false;
        const text = committedSpeechTextRef.current.trim() || interimTextRef.current.trim();
        interimTextRef.current = "";
        setInterimText("");

        if (text) {
          setIsListening(false);
          onTranscriptRef.current?.({
            transcript: text,
            source: "speech_api",
          });
          return;
        }

        forceRecorderFallbackRef.current = true;
        setIsListening(false);
        setErrorCode("other");
        setError(
          "Nhận diện giọng trực tiếp chưa thu được câu tiếng Trung — đã chuyển sang Ghi âm AI. Hãy bấm Micro nói lại rồi bấm Dừng nhé."
        );
        onEmptyOrErrorRef.current?.();
      };

      try {
        recognition.start();
      } catch {
        clearTimers();
        if (speechRestartCountRef.current > 0 && committedSpeechTextRef.current.trim()) {
          isSpeechApiLoopActiveRef.current = false;
          const text = committedSpeechTextRef.current.trim();
          interimTextRef.current = "";
          setInterimText("");
          setIsListening(false);
          onTranscriptRef.current?.({
            transcript: text,
            source: "speech_api",
          });
          return;
        }
        isSpeechApiLoopActiveRef.current = false;
        teardownActiveEngines();
        scheduleRecorderFallback(false);
      }
    };

    launchRecognitionInstance();
  }, [clearTimers, scheduleRecorderFallback, startRecorder, teardownActiveEngines]);

  const start = useCallback(
    (
      langOverride?: SpeechInputLang,
      optsOverride?: { preferRecorder?: boolean; autoTranscribeOnStop?: boolean }
    ) => {
      if (isListeningRef.current || isTranscribingRef.current) return;
      if (langOverride) {
        langRef.current = langOverride;
      }
      sessionAutoTranscribeRef.current =
        optsOverride?.autoTranscribeOnStop !== undefined
          ? optsOverride.autoTranscribeOnStop
          : autoTranscribeOnStopRef.current;
      // Stop active lesson TTS before opening mic; background music runs independently
      stopChineseSpeech();
      const quotaExhausted = isGeminiQuotaExhausted();
      const canUseSpeechApi =
        Boolean(getSpeechRecognitionCtor()) &&
        langRef.current !== "pinyin" &&
        !isInAppBrowser();
      // When Gemini quota is exhausted and this is a dictation/search mic (autoTranscribeOnStop=true),
      // prefer browser Web Speech API directly (even on mobile outside iframe) so voice input keeps working free!
      const preferFreeBrowserStt =
        quotaExhausted &&
        sessionAutoTranscribeRef.current &&
        canUseSpeechApi &&
        !(isMobileDevice() && isInsideIframe());

      const forceAiForLang = langRef.current === "auto" || langRef.current === "pinyin";
      const customMicSelected = getSelectedMicDeviceId() !== "auto";
      const useDirectRecorder =
        !preferFreeBrowserStt &&
        (Boolean(optsOverride?.preferRecorder) ||
          preferRecorderRef.current ||
          forceAiForLang ||
          forceRecorderFallbackRef.current ||
          customMicSelected ||
          hasCachedBluetoothMic() ||
          isMobileDevice() ||
          isInsideIframe() ||
          isInAppBrowser() ||
          !getSpeechRecognitionCtor());

      if (useDirectRecorder) {
        // Only pre-warm AudioContext when MediaRecorder is unavailable and Web Audio WAV fallback will run.
        // Avoiding an extra AudioContext on mobile tap prevents iOS/Android HAL route conflicts with MediaRecorder.
        let prewarmedCtx: AudioContext | null = null;
        const needsWavFallback =
          typeof MediaRecorder === "undefined" || forceWavRecorderRef.current;
        if (
          needsWavFallback &&
          (!hasCachedBluetoothMic() || isAppleMobileOrSafari()) &&
          typeof window !== "undefined"
        ) {
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
            if (AudioCtx) {
              prewarmedCtx = new AudioCtx();
              if (prewarmedCtx.state === "suspended") {
                void prewarmedCtx.resume().catch(() => undefined);
              }
            }
          } catch {
            prewarmedCtx = null;
          }
        }
        void startRecorder(prewarmedCtx);
      } else {
        startSpeechApi();
      }
    },
    [isListening, isTranscribing, startRecorder, startSpeechApi]
  );

  const stop = useCallback(() => {
    userStoppedRef.current = true;
    clearTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    } else if (isSpeechApiLoopActiveRef.current) {
      // User clicked Stop during the brief gap between SpeechRecognition restarts
      isSpeechApiLoopActiveRef.current = false;
      const text = committedSpeechTextRef.current.trim() || interimTextRef.current.trim();
      interimTextRef.current = "";
      setInterimText("");
      setIsListening(false);
      if (!cancelledRef.current) {
        if (text) {
          onTranscriptRef.current?.({
            transcript: text,
            source: "speech_api",
          });
        } else {
          setErrorCode("other");
          setError("Chưa nghe thấy câu tiếng Trung nào. Hãy bấm Micro và nói rõ hơn nhé.");
          onEmptyOrErrorRef.current?.();
        }
      }
      return;
    }
    if (sidecarRecognitionRef.current) {
      const sRec = sidecarRecognitionRef.current;
      sidecarRecognitionRef.current = null;
      try {
        sRec.stop();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        // Calling stop() directly flushes buffered audio cleanly (requestData() before stop() breaks iOS Safari)
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (isWavRecordingRef.current) {
      const mySessionId = sessionIdRef.current;
      const chunks = wavChunksRef.current;
      const sampleRate = wavSampleRateRef.current;
      const peakAmp = wavPeakAmplitudeRef.current;
      const usedBt = activeIsBluetoothRef.current;
      isWavRecordingRef.current = false;
      wavChunksRef.current = [];
      cleanupAudioGraph();
      setIsListening(false);
      if (!cancelledRef.current) {
        const totalSamples = chunks.reduce((acc, c) => acc + c.length, 0);
        if (totalSamples < Math.max(120, Math.floor(sampleRate * 0.03))) {
          setError(
            usedBt
              ? "Chưa thu được âm thanh qua tai nghe Bluetooth/không dây. Hãy bấm Thử lại, đợi nửa giây rồi nói rõ trước khi bấm Dừng (hoặc đổi Micro ở thanh trên)."
              : "Đoạn ghi âm quá ngắn. Hãy bấm Thử lại và nói rõ rồi bấm Dừng."
          );
          setErrorCode("other");
          onEmptyOrErrorRef.current?.();
          return;
        }
        if (peakAmp < 0.00003) {
          setError(
            usedBt
              ? "Tai nghe Bluetooth/không dây chưa truyền tín hiệu giọng nói. Hãy kiểm tra mic tai nghe hoặc chuyển sang Micro thiết bị ở thanh cài đặt phía trên rồi thử lại."
              : "Chưa nghe thấy tín hiệu âm thanh từ micro. Hãy kiểm tra quyền Micro hoặc nói gần micro hơn rồi thử lại."
          );
          setErrorCode("other");
          onEmptyOrErrorRef.current?.();
          return;
        }
        const wavBlob = encodePcmToWavBlob(chunks, sampleRate);
        void processRecordedBlob(wavBlob, "audio/wav", mySessionId);
      }
    }
  }, [cleanupAudioGraph, clearTimers, processRecordedBlob]);

  stopRef.current = stop;

  const cancel = useCallback(() => {
    sessionIdRef.current += 1;
    cancelledRef.current = true;
    setInterimText("");
    interimTextRef.current = "";
    teardownActiveEngines();
    setIsListening(false);
    setIsTranscribing(false);
  }, [teardownActiveEngines]);

  return {
    isListening,
    isTranscribing,
    interimText,
    audioLevel,
    error,
    errorCode,
    clearError: () => {
      setError(null);
      setErrorCode(null);
    },
    activeMode,
    supported: isMicSupported(),
    start,
    stop,
    cancel,
  };
}
