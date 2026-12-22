import { useEffect, useState } from "react";

export type MusicCategory = "vocal";

export interface GuzhengTrack {
  id: string;
  number: number;
  titleVi: string;
  titleHanzi: string;
  category: MusicCategory;
  mood: string;
  durationSec: number;
  audioUrl: string;
  audioStartSec?: number;
  audioEndSec?: number;
}

interface Mp3SegmentInput {
  id: string;
  titleVi: string;
  titleHanzi: string;
  mood: string;
  audioUrl: string;
  audioStartSec: number;
  audioEndSec: number;
}

const RAW_MP3_TRACKS: Mp3SegmentInput[] = [
  {
    id: "mp3-ai-qing-zhe-chang-ku-xi",
    titleVi: "Chuyện Tình Khổ Hí",
    titleHanzi: "爱情这场苦戏",
    mood: "Nhạc Hát MP3 · Nam hát sâu lắng",
    audioUrl: "/assets/music/kkbox_01.mp3",
    audioStartSec: 0,
    audioEndSec: 227,
  },
  {
    id: "mp3-tiao-lou-ji",
    titleVi: "Khiêu Lâu Cơ (Khả Tiếu Ma)",
    titleHanzi: "跳楼机 · 可笑吗",
    mood: "Nhạc Hát MP3 · Bảng xếp hạng KKBOX Hot",
    audioUrl: "/assets/music/kkbox_02.mp3",
    audioStartSec: 0,
    audioEndSec: 203,
  },
  {
    id: "mp3-bie-rang-ai-diao-luo",
    titleVi: "My Love (Đừng Để Yêu Thương Rơi Rụng)",
    titleHanzi: "别让爱掉落",
    mood: "Nhạc Hát MP3 · Nữ hát nhẹ nhàng da diết",
    audioUrl: "/assets/music/kkbox_03.mp3",
    audioStartSec: 0,
    audioEndSec: 149,
  },
  {
    id: "mp3-dang-li-bie-kai-chu-hua",
    titleVi: "Khi Ly Biệt Nở Hoa",
    titleHanzi: "当离别开出花",
    mood: "Nhạc Hát MP3 · Nữ hát truyền cảm",
    audioUrl: "/assets/music/kkbox_04.mp3",
    audioStartSec: 0,
    audioEndSec: 228,
  },
  {
    id: "mp3-wo-de-yi-lai",
    titleVi: "Nỗi Lệ Thuộc",
    titleHanzi: "我的依赖",
    mood: "Nhạc Hát MP3 · Ballad nữ nhẹ nhàng",
    audioUrl: "/assets/music/kkbox_05.mp3",
    audioStartSec: 0,
    audioEndSec: 255,
  },
  {
    id: "mp3-hong-se-gao-gen-xie",
    titleVi: "Giày Cao Gót Đỏ",
    titleHanzi: "红色高跟鞋",
    mood: "Nhạc Hát MP3 · Kinh điển thư giãn",
    audioUrl: "/assets/music/kkbox_06.mp3",
    audioStartSec: 0,
    audioEndSec: 208,
  },
  {
    id: "mp3-duan-song-qing-chun",
    titleVi: "Trao Nhầm Thanh Xuân Yêu Nhầm Người",
    titleHanzi: "断送青春爱错人",
    mood: "Nhạc Hát MP3 · KKBOX Hot tự sự",
    audioUrl: "/assets/music/kkbox_07.mp3",
    audioStartSec: 0,
    audioEndSec: 218,
  },
  {
    id: "mp3-zui-hou-yi-ye",
    titleVi: "Trang Cuối Cùng",
    titleHanzi: "最后一页",
    mood: "Nhạc Hát MP3 · Ballad sâu lắng",
    audioUrl: "/assets/music/kkbox_08.mp3",
    audioStartSec: 0,
    audioEndSec: 213,
  },
  {
    id: "mp3-wo-qi-dai-de-bu-shi-xue",
    titleVi: "Điều Em Đợi Không Phải Tuyết Rơi",
    titleHanzi: "我期待的不是雪",
    mood: "Nhạc Hát MP3 · Hit được yêu thích",
    audioUrl: "/assets/music/kkbox_09.mp3",
    audioStartSec: 0,
    audioEndSec: 159,
  },
  {
    id: "mp3-feng-tai-da",
    titleVi: "Có Lẽ Gió Quá Lớn",
    titleHanzi: "大概 · 风太大",
    mood: "Nhạc Hát MP3 · Nam hát mộc mạc",
    audioUrl: "/assets/music/kkbox_10.mp3",
    audioStartSec: 0,
    audioEndSec: 202,
  },
  {
    id: "mp3-bu-tao-lun-de-guan-xi",
    titleVi: "Mối Quan Hệ Không Gọi Tên",
    titleHanzi: "不讨论的关系",
    mood: "Nhạc Hát MP3 · Nam hát êm dịu",
    audioUrl: "/assets/music/kkbox_11.mp3",
    audioStartSec: 0,
    audioEndSec: 243,
  },
  {
    id: "mp3-zi-zi-ju-ju",
    titleVi: "Từng Chữ Từng Câu",
    titleHanzi: "字字句句",
    mood: "Nhạc Hát MP3 · Nữ hát lắng đọng",
    audioUrl: "/assets/music/kkbox_12.mp3",
    audioStartSec: 0,
    audioEndSec: 233,
  },
  {
    id: "mp3-shi-jie-zhe-me-da-vocal",
    titleVi: "Thế Giới Lớn Vậy Vẫn Gặp Nhau (Vocal)",
    titleHanzi: "世界这么大还是遇见你",
    mood: "Nhạc Hát MP3 · Ấm áp tươi sáng",
    audioUrl: "/assets/music/kkbox_13.mp3",
    audioStartSec: 0,
    audioEndSec: 227,
  },
  {
    id: "mp3-ke-bu-ke-yi-vocal",
    titleVi: "Có Thể Hay Không (Vocal)",
    titleHanzi: "可不可以",
    mood: "Nhạc Hát MP3 · Nam hát ngọt ngào",
    audioUrl: "/assets/music/kkbox_14.mp3",
    audioStartSec: 0,
    audioEndSec: 239,
  },
  {
    id: "mp3-ru-guo-yun-ceng-shi-xin",
    titleVi: "Nếu Tầng Mây Là Bức Thư Của Bầu Trời",
    titleHanzi: "如果云层是天空的一封信",
    mood: "Nhạc Hát MP3 · Nữ hát trong trẻo",
    audioUrl: "/assets/music/kkbox_15.mp3",
    audioStartSec: 0,
    audioEndSec: 282,
  },
  {
    id: "mp3-xin-ying-bu-li",
    titleVi: "Hình Bóng Không Rời",
    titleHanzi: "心影不离",
    mood: "Nhạc Hát MP3 · Song ca da diết",
    audioUrl: "/assets/music/kkbox_16.mp3",
    audioStartSec: 0,
    audioEndSec: 254,
  },
  {
    id: "mp3-shi-ni",
    titleVi: "Chính Là Bạn",
    titleHanzi: "是你",
    mood: "Nhạc Hát MP3 · Thanh xuân tươi đẹp",
    audioUrl: "/assets/music/kkbox_17.mp3",
    audioStartSec: 0,
    audioEndSec: 217,
  },
];

export const GUZHENG_TRACKS: GuzhengTrack[] = RAW_MP3_TRACKS.map((spec, idx) => {
  const start = spec.audioStartSec ?? 0;
  const end = spec.audioEndSec ?? start + 60;
  return {
    id: spec.id,
    number: idx + 1,
    titleVi: spec.titleVi,
    titleHanzi: spec.titleHanzi,
    category: "vocal",
    mood: spec.mood,
    durationSec: Math.max(1, Math.round(end - start)),
    audioUrl: spec.audioUrl,
    audioStartSec: spec.audioStartSec,
    audioEndSec: spec.audioEndSec,
  };
});

export function formatTrackDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const LEGACY_PREF_STORAGE_KEY = "hanngu_hsk30_guzheng_pref_v2";
const PREF_STORAGE_KEY = "hanngu_hsk30_guzheng_pref_v3";

interface StoredGuzhengPref {
  trackIndex: number;
  volume: number;
  autoAdvance: boolean;
}

function loadStoredPref(): StoredGuzhengPref {
  if (typeof window === "undefined") {
    return { trackIndex: 0, volume: 0.35, autoAdvance: true };
  }
  try {
    const rawV3 = window.localStorage.getItem(PREF_STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<StoredGuzhengPref>;
      const trackIndex =
        typeof parsed.trackIndex === "number" &&
        parsed.trackIndex >= 0 &&
        parsed.trackIndex < GUZHENG_TRACKS.length
          ? Math.floor(parsed.trackIndex)
          : 0;
      const volume =
        typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0, parsed.volume))
          : 0.35;
      const autoAdvance =
        typeof parsed.autoAdvance === "boolean" ? parsed.autoAdvance : true;
      return { trackIndex, volume, autoAdvance };
    }

    const rawV2 = window.localStorage.getItem(LEGACY_PREF_STORAGE_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as Partial<StoredGuzhengPref>;
      const volume =
        typeof parsedV2.volume === "number" && Number.isFinite(parsedV2.volume)
          ? Math.min(1, Math.max(0, parsedV2.volume))
          : 0.35;
      const autoAdvance =
        typeof parsedV2.autoAdvance === "boolean" ? parsedV2.autoAdvance : true;
      return { trackIndex: 0, volume, autoAdvance };
    }
    return { trackIndex: 0, volume: 0.35, autoAdvance: true };
  } catch {
    return { trackIndex: 0, volume: 0.35, autoAdvance: true };
  }
}

function saveStoredPref(pref: StoredGuzhengPref): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // ignore storage errors
  }
}

export interface GuzhengPlayerState {
  isPlaying: boolean;
  trackIndex: number;
  currentTrack: GuzhengTrack;
  volume: number;
  autoAdvance: boolean;
  elapsedSec: number;
  durationSec: number;
  supported: boolean;
  audioError: string | null;
}

class GuzhengAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private audioSourceUrl: string | null = null;
  private audioPollId: ReturnType<typeof setInterval> | null = null;
  private audioPendingSeekSec: number | null = null;
  private lastEmittedElapsedSec = -1;
  private audioError: string | null = null;
  private userInitiatedPause = false;
  private autoStartAttempted = false;
  private pendingGestureAutoPlay = false;
  private gestureListenersAttached = false;

  private isPlaying = false;
  private trackIndex = 0;
  private volume = 0.35;
  private autoAdvance = true;
  private trackElapsedSec = 0;

  private listeners = new Set<(state: GuzhengPlayerState) => void>();

  constructor() {
    const pref = loadStoredPref();
    this.trackIndex = pref.trackIndex;
    this.volume = pref.volume;
    this.autoAdvance = pref.autoAdvance;
  }

  public getState(): GuzhengPlayerState {
    const supported =
      typeof window !== "undefined" && typeof Audio !== "undefined";
    const currentTrack =
      GUZHENG_TRACKS[this.trackIndex] || GUZHENG_TRACKS[0];
    return {
      isPlaying: this.isPlaying,
      trackIndex: this.trackIndex,
      currentTrack,
      volume: this.volume,
      autoAdvance: this.autoAdvance,
      elapsedSec: Math.min(
        currentTrack.durationSec,
        Math.max(0, Math.floor(this.trackElapsedSec))
      ),
      durationSec: currentTrack.durationSec,
      supported,
      audioError: this.audioError,
    };
  }

  public subscribe(listener: (state: GuzhengPlayerState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.getState();
    this.listeners.forEach((cb) => cb(snapshot));
  }

  private persistPref(): void {
    saveStoredPref({
      trackIndex: this.trackIndex,
      volume: this.volume,
      autoAdvance: this.autoAdvance,
    });
  }

  private ensureAudioElement(src: string): HTMLAudioElement | null {
    if (typeof Audio === "undefined") return null;
    if (!this.audioEl) {
      const audio = new Audio();
      audio.preload = "auto";
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      audio.addEventListener("loadedmetadata", () => {
        if (this.audioPendingSeekSec !== null) {
          const target = this.audioPendingSeekSec;
          this.audioPendingSeekSec = null;
          try {
            audio.currentTime = target;
          } catch {
            // ignore out-of-range seek error
          }
        }
      });
      audio.addEventListener("pause", () => {
        const track = GUZHENG_TRACKS[this.trackIndex];
        if (
          this.isPlaying &&
          !this.userInitiatedPause &&
          track?.audioUrl &&
          this.audioSourceUrl === track.audioUrl &&
          !audio.ended &&
          !this.audioError
        ) {
          this.isPlaying = false;
          this.stopAudioPoll();
          this.emit();
        }
      });
      audio.addEventListener("ended", () => {
        const track = GUZHENG_TRACKS[this.trackIndex];
        if (this.isPlaying && track?.audioUrl) {
          this.handleAudioSegmentComplete();
        }
      });
      audio.addEventListener("error", () => {
        const track = GUZHENG_TRACKS[this.trackIndex];
        if (track?.audioUrl && this.audioSourceUrl === track.audioUrl) {
          const code = audio.error?.code;
          this.audioError =
            code === 2
              ? "Không tải được tệp âm thanh (lỗi mạng). Vui lòng bấm phát lại."
              : code === 3 || code === 4
                ? "Trình duyệt không giải mã được tệp nhạc MP3 này."
                : "Không thể phát tệp nhạc MP3. Vui lòng thử lại.";
          this.isPlaying = false;
          this.stopAudioPoll();
          this.emit();
        }
      });
      this.audioEl = audio;
    }

    if (this.audioSourceUrl !== src) {
      this.audioSourceUrl = src;
      this.audioPendingSeekSec = null;
      this.audioEl.src = src;
    }
    return this.audioEl;
  }

  private stopAudioPoll(): void {
    if (this.audioPollId !== null) {
      clearInterval(this.audioPollId);
      this.audioPollId = null;
    }
  }

  private handleAudioSegmentComplete(): void {
    const current = GUZHENG_TRACKS[this.trackIndex];
    if (!current || !current.audioUrl) return;
    if (this.autoAdvance) {
      const nextIdx = (this.trackIndex + 1) % GUZHENG_TRACKS.length;
      this.selectTrack(nextIdx, true);
      return;
    }
    this.trackElapsedSec = 0;
    this.lastEmittedElapsedSec = 0;
    const startSec = current.audioStartSec ?? 0;
    if (this.audioEl) {
      if (this.audioEl.readyState >= 1) {
        this.audioEl.currentTime = startSec;
      } else if (startSec > 0) {
        this.audioPendingSeekSec = startSec;
      }
      if (this.audioEl.paused && this.isPlaying) {
        void this.audioEl.play().catch(() => undefined);
      }
    }
    this.emit();
  }

  private startAudioPoll(): void {
    this.stopAudioPoll();
    this.audioPollId = setInterval(() => {
      if (!this.isPlaying || !this.audioEl) return;
      const track = GUZHENG_TRACKS[this.trackIndex];
      if (!track?.audioUrl) {
        this.stopAudioPoll();
        return;
      }
      if (this.audioPendingSeekSec !== null || this.audioEl.seeking) {
        return;
      }
      const startSec = track.audioStartSec ?? 0;
      const cur = this.audioEl.currentTime;
      const relSec = Math.max(0, cur - startSec);
      this.trackElapsedSec = Math.min(track.durationSec, relSec);

      const wholeSec = Math.floor(this.trackElapsedSec);
      if (wholeSec !== this.lastEmittedElapsedSec) {
        this.lastEmittedElapsedSec = wholeSec;
        this.emit();
      }

      if (
        typeof track.audioEndSec === "number" &&
        track.audioStartSec !== undefined &&
        track.audioStartSec > 0 &&
        cur >= track.audioEndSec - 0.15
      ) {
        this.handleAudioSegmentComplete();
      }
    }, 250);
  }

  private handleFirstGestureAutoPlay = (ev?: Event): void => {
    this.detachFirstGestureAutoPlay();
    const target = ev?.target;
    if (
      typeof Element !== "undefined" &&
      target instanceof Element &&
      target.closest("[data-music-control]")
    ) {
      this.pendingGestureAutoPlay = false;
      return;
    }
    if (
      !this.pendingGestureAutoPlay ||
      this.userInitiatedPause ||
      this.isPlaying
    ) {
      this.pendingGestureAutoPlay = false;
      return;
    }
    this.pendingGestureAutoPlay = false;
    this.play();
  };

  private attachFirstGestureAutoPlay(): void {
    if (this.gestureListenersAttached || typeof window === "undefined") return;
    this.gestureListenersAttached = true;
    window.addEventListener("pointerdown", this.handleFirstGestureAutoPlay, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchstart", this.handleFirstGestureAutoPlay, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", this.handleFirstGestureAutoPlay, {
      capture: true,
      passive: true,
    });
  }

  private detachFirstGestureAutoPlay(): void {
    if (!this.gestureListenersAttached || typeof window === "undefined") return;
    this.gestureListenersAttached = false;
    window.removeEventListener("pointerdown", this.handleFirstGestureAutoPlay, {
      capture: true,
    });
    window.removeEventListener("touchstart", this.handleFirstGestureAutoPlay, {
      capture: true,
    });
    window.removeEventListener("keydown", this.handleFirstGestureAutoPlay, {
      capture: true,
    });
  }

  private playAudioTrack(track: GuzhengTrack, isAutoPlay = false): void {
    if (!track.audioUrl) return;
    this.audioError = null;
    this.userInitiatedPause = false;
    this.pendingGestureAutoPlay = false;
    this.detachFirstGestureAutoPlay();

    const isSwitchingUrl = this.audioSourceUrl !== track.audioUrl;
    const audio = this.ensureAudioElement(track.audioUrl);
    if (!audio) {
      this.audioError = "Trình duyệt hiện tại không hỗ trợ phát nhạc MP3.";
      this.isPlaying = false;
      this.emit();
      return;
    }

    const startSec = track.audioStartSec ?? 0;
    const clampedOffset = Math.min(
      Math.max(0, this.trackElapsedSec),
      Math.max(0, track.durationSec - 0.5)
    );
    const targetSec = startSec + clampedOffset;

    if (isSwitchingUrl) {
      this.audioPendingSeekSec = targetSec > 0.45 ? targetSec : null;
    } else if (audio.readyState >= 1) {
      this.audioPendingSeekSec = null;
      if (Math.abs(audio.currentTime - targetSec) > 0.45) {
        try {
          audio.currentTime = targetSec;
        } catch {
          this.audioPendingSeekSec = targetSec;
        }
      }
    } else {
      this.audioPendingSeekSec = targetSec > 0.45 ? targetSec : null;
    }

    audio.volume = this.volume;
    this.isPlaying = true;
    this.lastEmittedElapsedSec = Math.floor(this.trackElapsedSec);
    this.startAudioPoll();

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((err: unknown) => {
        const errObj = err as { name?: string; message?: string } | null;
        const name = errObj?.name || "";
        if (name === "AbortError") return;
        const latest = GUZHENG_TRACKS[this.trackIndex];
        if (latest?.id === track.id && this.isPlaying) {
          if (isAutoPlay && name === "NotAllowedError") {
            this.isPlaying = false;
            this.stopAudioPoll();
            this.pendingGestureAutoPlay = false;
            this.emit();
            return;
          }
          this.audioError =
            name === "NotAllowedError"
              ? "Trình duyệt đang chặn tự phát. Hãy bấm nút Phát nhạc."
              : "Không thể phát bài hát này. Vui lòng bấm thử lại.";
          this.isPlaying = false;
          this.stopAudioPoll();
          this.emit();
        }
      });
    }
    this.emit();
  }

  public autoPlayOnEnter(): void {
    // Disabled by user preference: music only plays when manually turned on.
    this.autoStartAttempted = true;
    this.pendingGestureAutoPlay = false;
    this.detachFirstGestureAutoPlay();
  }

  public play(): void {
    this.audioError = null;
    this.userInitiatedPause = false;
    this.pendingGestureAutoPlay = false;
    this.detachFirstGestureAutoPlay();
    const currentTrack =
      GUZHENG_TRACKS[this.trackIndex] || GUZHENG_TRACKS[0];
    if (currentTrack?.audioUrl) {
      this.playAudioTrack(currentTrack, false);
    }
  }

  public pause(): void {
    this.isPlaying = false;
    this.userInitiatedPause = true;
    this.pendingGestureAutoPlay = false;
    this.detachFirstGestureAutoPlay();
    this.audioError = null;
    this.stopAudioPoll();
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.emit();
  }

  public toggle(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public seekTo(seconds: number): void {
    const track = GUZHENG_TRACKS[this.trackIndex] || GUZHENG_TRACKS[0];
    if (!track?.audioUrl) return;
    const clamped = Math.min(
      Math.max(0, seconds),
      Math.max(0, track.durationSec - 0.5)
    );
    this.trackElapsedSec = clamped;
    this.lastEmittedElapsedSec = Math.floor(clamped);
    const targetSec = (track.audioStartSec ?? 0) + clamped;
    const audio = this.ensureAudioElement(track.audioUrl);
    if (audio) {
      if (audio.readyState >= 1) {
        this.audioPendingSeekSec = null;
        try {
          audio.currentTime = targetSec;
        } catch {
          this.audioPendingSeekSec = targetSec;
        }
      } else {
        this.audioPendingSeekSec = targetSec;
      }
    }
    this.emit();
  }

  public selectTrack(index: number, autoStart = true): void {
    const normalized =
      ((index % GUZHENG_TRACKS.length) + GUZHENG_TRACKS.length) %
      GUZHENG_TRACKS.length;
    this.trackIndex = normalized;
    this.trackElapsedSec = 0;
    this.lastEmittedElapsedSec = 0;
    this.audioPendingSeekSec = null;
    this.audioError = null;
    this.persistPref();
    if (autoStart || this.isPlaying) {
      this.play();
    } else {
      this.emit();
    }
  }

  public nextTrack(): void {
    this.selectTrack(this.trackIndex + 1, true);
  }

  public prevTrack(): void {
    this.selectTrack(this.trackIndex - 1, true);
  }

  public setVolume(nextVol: number): void {
    const clamped = Math.min(1, Math.max(0, nextVol));
    this.volume = clamped;
    this.persistPref();
    if (this.audioEl) {
      this.audioEl.volume = clamped;
    }
    this.emit();
  }

  public setAutoAdvance(enabled: boolean): void {
    this.autoAdvance = enabled;
    this.persistPref();
    this.emit();
  }
}

export const guzhengPlayer = new GuzhengAudioEngine();

export function useGuzhengPlayer(): GuzhengPlayerState {
  const [state, setState] = useState<GuzhengPlayerState>(() =>
    guzhengPlayer.getState()
  );

  useEffect(() => {
    return guzhengPlayer.subscribe(setState);
  }, []);

  return state;
}
