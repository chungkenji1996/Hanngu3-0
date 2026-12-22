import { ListeningPassage, ListeningSentence } from "../../types/hsk";
import { LISTENING_HSK1_MP3_PASSAGES } from "./hsk1_mp3_mike";
import { LISTENING_HSK1_ANKHAHY_MP3_PASSAGES } from "./hsk1_mp3_ankhahy";
import { LISTENING_HSK2_MP3_PASSAGES } from "./hsk2_mp3_hasu";
import { LISTENING_HSK_1_3 } from "./hsk1_3";
import { LISTENING_HSK_1_EXTRA } from "./hsk1_extra";
import { LISTENING_HSK_2_EXTRA } from "./hsk2_extra";
import { LISTENING_HSK_3_EXTRA } from "./hsk3_extra";
import { LISTENING_HSK3_MP3_PASSAGES } from "./hsk3_mp3_friends";
import { LISTENING_HSK3_SUNNY_MP3_PASSAGES } from "./hsk3_mp3_sunny";
import { LISTENING_HSK_4_6 } from "./hsk4_6";
import { LISTENING_HSK_7_9 } from "./hsk7_9";

export const LISTENING_PASSAGES: ListeningPassage[] = [
  ...LISTENING_HSK1_MP3_PASSAGES,
  ...LISTENING_HSK1_ANKHAHY_MP3_PASSAGES,
  ...LISTENING_HSK2_MP3_PASSAGES,
  ...LISTENING_HSK3_MP3_PASSAGES,
  ...LISTENING_HSK3_SUNNY_MP3_PASSAGES,
  ...LISTENING_HSK_1_3,
  ...LISTENING_HSK_1_EXTRA,
  ...LISTENING_HSK_2_EXTRA,
  ...LISTENING_HSK_3_EXTRA,
  ...LISTENING_HSK_4_6,
  ...LISTENING_HSK_7_9,
].sort((a, b) => {
  if (a.level !== b.level) return a.level - b.level;
  const aNative = a.audioUrl ? 0 : 1;
  const bNative = b.audioUrl ? 0 : 1;
  if (aNative !== bNative) return aNative - bNative;
  if (a.audioUrl && b.audioUrl) {
    return (a.audioStartSec ?? 0) - (b.audioStartSec ?? 0);
  }
  return 0;
});

// Average natural instructional Mandarin speech rate (~3.6 Hanzi/sec) plus inter-sentence pause
const DEFAULT_CHARS_PER_SEC = 3.6;
export const INTER_SENTENCE_PAUSE_MS = 650;
export const DIALOGUE_TURN_PAUSE_MS = 800;

export function countHanziInText(text: string): number {
  let count = 0;
  for (const ch of text) {
    if (/[\u4e00-\u9fff\u3400-\u4dbf]/.test(ch)) {
      count++;
    }
  }
  return count;
}

export function estimateSentenceDurationSec(
  sentence: ListeningSentence,
  rate = 1.0,
  isDialogue = false
): number {
  const hanziCount = countHanziInText(sentence.hanzi) || sentence.hanzi.length;
  const pauseSec =
    (isDialogue ? DIALOGUE_TURN_PAUSE_MS : INTER_SENTENCE_PAUSE_MS) / 1000;
  const speechSec = hanziCount / (DEFAULT_CHARS_PER_SEC * Math.max(0.6, rate));
  return Math.max(2.0, speechSec + pauseSec);
}

export function estimatePassageDurationSec(
  passage: ListeningPassage,
  rate = 1.0,
  measuredDurations?: Record<string, number>
): number {
  if (
    passage.audioEndSec !== undefined &&
    passage.audioEndSec > (passage.audioStartSec ?? 0)
  ) {
    return Math.round(
      (passage.audioEndSec - (passage.audioStartSec ?? 0)) / Math.max(0.5, rate)
    );
  }
  if (passage.audioDurationSec && passage.audioDurationSec > 0) {
    return Math.round(passage.audioDurationSec / Math.max(0.5, rate));
  }
  const isDialogue = passage.format === "dialogue";
  const pauseSec =
    (isDialogue ? DIALOGUE_TURN_PAUSE_MS : INTER_SENTENCE_PAUSE_MS) / 1000;
  let total = 0;
  for (let i = 0; i < passage.sentences.length; i++) {
    const s = passage.sentences[i];
    const measured = measuredDurations?.[s.id];
    if (measured && Number.isFinite(measured) && measured > 0) {
      total += measured + (i < passage.sentences.length - 1 ? pauseSec : 0);
    } else {
      total += estimateSentenceDurationSec(s, rate, isDialogue);
    }
  }
  return Math.round(total);
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
