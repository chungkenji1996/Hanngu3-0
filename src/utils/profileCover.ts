import heroBannerImg from "../assets/images/auth_hero_banner_1795416898868.jpg";
import foundationArtImg from "../assets/images/hsk_foundation_art_1795416898088.jpg";
import cultureSceneImg from "../assets/images/listening_scene_culture_1795420662192.jpg";
import parkPhotoImg from "../assets/images/listening_photo_park_1795423634597.jpg";
import teahousePhotoImg from "../assets/images/listening_photo_teahouse_1795423635068.jpg";
import { getUserStorageItem, setUserStorageItem } from "./userStorage";

const STORAGE_PROFILE_COVER_KEY = "hanngu_hsk30_profile_cover_v1";

export interface CoverPreset {
  id: string;
  key:
    | "preset:jade"
    | "preset:mint"
    | "preset:banner"
    | "preset:culture"
    | "preset:park"
    | "preset:teahouse"
    | "preset:foundation";
  label: string;
  src?: string;
  gradientClass?: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: "jade",
    key: "preset:jade",
    label: "Ngọc bích",
    gradientClass:
      "bg-gradient-to-br from-[#163026] via-[#1f4638] to-[#0f251e]",
  },
  {
    id: "mint",
    key: "preset:mint",
    label: "Sương mai",
    gradientClass:
      "bg-gradient-to-br from-[#cdecd9] via-[#e2f5eb] to-[#c7e6ef] dark:from-[#163329] dark:via-[#1a3e33] dark:to-[#162f3b]",
  },
  {
    id: "banner",
    key: "preset:banner",
    label: "Thư phòng",
    src: heroBannerImg,
  },
  {
    id: "culture",
    key: "preset:culture",
    label: "Sơn thủy",
    src: cultureSceneImg,
  },
  {
    id: "park",
    key: "preset:park",
    label: "Công viên",
    src: parkPhotoImg,
  },
  {
    id: "teahouse",
    key: "preset:teahouse",
    label: "Trà quán",
    src: teahousePhotoImg,
  },
  {
    id: "foundation",
    key: "preset:foundation",
    label: "Học tập",
    src: foundationArtImg,
  },
];

const COVER_MAP: Record<string, CoverPreset> = Object.fromEntries(
  COVER_PRESETS.map((p) => [p.key, p])
);

export const MAX_COVER_DATA_URL_LENGTH = 180_000;

export function resolveProfileCover(raw?: string | null): {
  src: string | null;
  gradientClass: string;
  isLightGradient: boolean;
} {
  const val = (raw || "").trim();
  if (val && val in COVER_MAP) {
    const preset = COVER_MAP[val];
    return {
      src: preset.src || null,
      gradientClass: preset.gradientClass || COVER_PRESETS[0].gradientClass!,
      isLightGradient: preset.key === "preset:mint",
    };
  }
  if (
    val &&
    val.length <= MAX_COVER_DATA_URL_LENGTH &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val)
  ) {
    return {
      src: val,
      gradientClass: COVER_PRESETS[0].gradientClass!,
      isLightGradient: false,
    };
  }
  if (val && val.length <= 1024 && /^https:\/\/[^\s]+$/i.test(val)) {
    return {
      src: val,
      gradientClass: COVER_PRESETS[0].gradientClass!,
      isLightGradient: false,
    };
  }
  return {
    src: null,
    gradientClass: COVER_PRESETS[0].gradientClass!,
    isLightGradient: false,
  };
}

export function loadProfileCover(uid: string): string {
  return getUserStorageItem(STORAGE_PROFILE_COVER_KEY, uid) || "preset:jade";
}

export function saveProfileCover(uid: string, value: string): void {
  setUserStorageItem(STORAGE_PROFILE_COVER_KEY, value.trim() || "preset:jade", uid);
}

export async function compressCoverFile(file: File): Promise<string> {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type)) {
    throw new Error("Vui lòng chọn ảnh nền định dạng JPG, PNG hoặc WebP.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Dung lượng ảnh gốc tối đa 10 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể đọc tệp ảnh nền này."));
      el.src = objectUrl;
    });

    const targetW = 960;
    const targetH = 340;
    const targetRatio = targetW / targetH;
    const srcRatio = img.width / img.height;

    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;

    if (srcRatio > targetRatio) {
      sw = Math.round(img.height * targetRatio);
      sx = Math.round((img.width - sw) / 2);
    } else {
      sh = Math.round(img.width / targetRatio);
      sy = Math.round((img.height - sh) / 2);
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    if (dataUrl.length > 140_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.62);
    }
    if (dataUrl.length > MAX_COVER_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.45);
    }
    if (dataUrl.length > MAX_COVER_DATA_URL_LENGTH) {
      throw new Error("Ảnh nền sau khi nén vẫn quá lớn, vui lòng chọn ảnh khác.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
