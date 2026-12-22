import avatarScholarImg from "../assets/images/avatar_scholar_ink_1795419097152.jpg";
import avatarTeaImg from "../assets/images/avatar_celadon_tea_1795419097403.jpg";
import avatarLanternImg from "../assets/images/avatar_red_lantern_1795419099609.jpg";
import avatarPlumImg from "../assets/images/avatar_plum_blossom_1795419098612.jpg";

export interface AvatarPreset {
  id: string;
  key: "preset:scholar" | "preset:tea" | "preset:lantern" | "preset:plum";
  label: string;
  src: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: "scholar",
    key: "preset:scholar",
    label: "Ấn triện Thư pháp",
    src: avatarScholarImg,
  },
  {
    id: "tea",
    key: "preset:tea",
    label: "Trà đạo Thanh từ",
    src: avatarTeaImg,
  },
  {
    id: "lantern",
    key: "preset:lantern",
    label: "Đèn lồng Đêm thu",
    src: avatarLanternImg,
  },
  {
    id: "plum",
    key: "preset:plum",
    label: "Nhành Mai mùa đông",
    src: avatarPlumImg,
  },
];

const PRESET_MAP: Record<string, string> = Object.fromEntries(
  AVATAR_PRESETS.map((p) => [p.key, p.src])
);

export const MAX_AVATAR_URL_LENGTH = 65536;

export function isValidAvatarValue(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (val.length > MAX_AVATAR_URL_LENGTH) return false;
  if (val in PRESET_MAP) return true;
  if (val.length <= 1024 && /^https:\/\/[^\s]+$/i.test(val)) return true;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) {
    return true;
  }
  return false;
}

export function resolveAvatarUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed in PRESET_MAP) {
    return PRESET_MAP[trimmed];
  }
  if (trimmed.length <= 1024 && /^https:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (
    trimmed.length <= MAX_AVATAR_URL_LENGTH &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

export async function compressAvatarFile(file: File): Promise<string> {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type)) {
    throw new Error("Vui lòng chọn ảnh định dạng JPG, PNG hoặc WebP.");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Dung lượng ảnh gốc tối đa 8 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể đọc tệp ảnh này."));
      el.src = objectUrl;
    });

    const targetSize = 192;
    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
    }

    const minSide = Math.min(img.width, img.height);
    const sx = Math.max(0, (img.width - minSide) / 2);
    const sy = Math.max(0, (img.height - minSide) / 2);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (dataUrl.length > 50000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    }
    if (dataUrl.length > MAX_AVATAR_URL_LENGTH) {
      throw new Error("Ảnh sau khi nén vẫn vượt quá kích thước cho phép.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
