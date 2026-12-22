import { getShortStudentCode } from "./studentDisplay.ts";

export const OWNER_DEFAULT_VIETQR_IMAGE =
  "/assets/aistudio/IPAY_1797981545643_share_bc53a923.jpg";

export const DEFAULT_OWNER_BANK_CONFIG = {
  bankName: "VietinBank",
  bankBin: "970415",
  accountNumber: "109889139861",
  accountHolder: "PHAM VAN CHUNG",
  branch: "CN KCN TIEN SON - PGD KCN VSIP BAC NINH",
  transferNotePrefix: "HSK",
  supportNote:
    "Quét mã VietQR để tự động điền đúng số tài khoản, số tiền và nội dung có kèm mã hội viên của bạn. Chuyển khoản xong vui lòng gửi ảnh bill để quản trị viên xác nhận kích hoạt gói.",
} as const;

interface BankBinEntry {
  bin: string;
  aliases: string[];
}

const VIETNAM_BANK_BINS: BankBinEntry[] = [
  { bin: "970436", aliases: ["vietcombank", "vcb", "ngan hang ngoai thuong"] },
  { bin: "970415", aliases: ["vietinbank", "vietin", "icb", "ctg", "cong thuong"] },
  { bin: "970418", aliases: ["bidv", "dau tu va phat trien"] },
  { bin: "970405", aliases: ["agribank", "vba", "nong nghiep"] },
  { bin: "970422", aliases: ["mbbank", "mb bank", "mb", "quan doi"] },
  { bin: "970407", aliases: ["techcombank", "tcb", "ky thuong"] },
  { bin: "970416", aliases: ["acb", "a chau"] },
  { bin: "970432", aliases: ["vpbank", "vpb", "viet nam thinh vuong"] },
  { bin: "970423", aliases: ["tpbank", "tpb", "tien phong"] },
  { bin: "970403", aliases: ["sacombank", "stb", "sai gon thuong tin"] },
  { bin: "970437", aliases: ["hdbank", "hdb"] },
  { bin: "970443", aliases: ["shb", "sai gon ha noi"] },
  { bin: "970441", aliases: ["vib", "quoc te"] },
  { bin: "970426", aliases: ["msb", "maritime", "hang hai"] },
  { bin: "970448", aliases: ["ocb", "phuong dong"] },
  { bin: "970440", aliases: ["seabank", "dong nam a"] },
  { bin: "970431", aliases: ["eximbank", "eib", "xuat nhap khau"] },
  { bin: "970449", aliases: ["lpbank", "lienvietpostbank", "lpb", "loc phat"] },
  { bin: "970428", aliases: ["namabank", "nam a"] },
  { bin: "970425", aliases: ["abbank", "an binh"] },
  { bin: "970414", aliases: ["oceanbank", "ojb"] },
  { bin: "970406", aliases: ["dongabank", "dab", "dong a"] },
  { bin: "970438", aliases: ["baovietbank", "bvb", "bao viet"] },
  { bin: "970454", aliases: ["bvbank", "vietcapitalbank", "ban viet"] },
  { bin: "970412", aliases: ["pvcombank", "pvcb"] },
  { bin: "970424", aliases: ["shinhanbank", "shinhan"] },
  { bin: "970429", aliases: ["scb", "sai gon"] },
  { bin: "546034", aliases: ["cake"] },
  { bin: "963388", aliases: ["timo"] },
];

function stripDiacritics(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function resolveBankBin(bankName?: string | null, explicitBin?: string | null): string {
  const cleanExplicit = String(explicitBin || "").replace(/\D/g, "");
  if (/^\d{6}$/.test(cleanExplicit)) {
    return cleanExplicit;
  }
  const normalized = stripDiacritics(String(bankName || ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!normalized) return "";

  for (const entry of VIETNAM_BANK_BINS) {
    for (const alias of entry.aliases) {
      if (normalized === alias || normalized.includes(alias)) {
        return entry.bin;
      }
    }
  }
  return "";
}

export function isOwnerDefaultVietcombank(
  bankName?: string | null,
  accountNumber?: string | null
): boolean {
  const cleanAcct = String(accountNumber || "").replace(/\s+/g, "");
  if (cleanAcct !== DEFAULT_OWNER_BANK_CONFIG.accountNumber) return false;
  const bin = resolveBankBin(bankName);
  return !bin || bin === DEFAULT_OWNER_BANK_CONFIG.bankBin;
}

export function sanitizeTransferText(value: string, maxLen = 25): string {
  return stripDiacritics(value)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen)
    .trim();
}

const RANDOM_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function generateRandomToken(length = 4): string {
  let out = "";
  const cryptoObj = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    const bytes = new Uint8Array(length);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      out += RANDOM_ALPHABET[bytes[i] % RANDOM_ALPHABET.length];
    }
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out += RANDOM_ALPHABET[Math.floor(Math.random() * RANDOM_ALPHABET.length)];
  }
  return out;
}

/**
 * Generates an automatic uppercase ASCII transfer note containing:
 * <PREFIX> <MEMBER_SHORT_ID> <RANDOM4>
 * Example: "HSK D58A 7K4P"
 */
export function generateMemberTransferCode(uid?: string | null, prefix = "HSK"): string {
  const cleanPrefix =
    sanitizeTransferText(prefix || "HSK", 10).replace(/\s+/g, "") || "HSK";
  const shortId = getShortStudentCode(uid);
  const rand = generateRandomToken(4);
  return `${cleanPrefix} ${shortId} ${rand}`.slice(0, 25).trim();
}

/**
 * Validates that a transfer code is clean ASCII and strictly includes the caller's
 * own short member ID token so no one can submit another student's ID.
 */
export function isValidMemberTransferCode(code: unknown, uid?: string | null): boolean {
  if (typeof code !== "string") return false;
  const cleaned = code.trim().toUpperCase();
  if (cleaned.length < 8 || cleaned.length > 25) return false;
  if (!/^[A-Z0-9]+(?: [A-Z0-9]+){1,3}$/.test(cleaned)) return false;
  const shortId = getShortStudentCode(uid);
  const tokens = cleaned.split(" ");
  return tokens.includes(shortId);
}

function formatTlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface BuildVietQrInput {
  bankName?: string | null;
  bankBin?: string | null;
  accountNumber: string;
  amountVnd?: number | null;
  transferContent?: string | null;
}

/**
 * Builds a spec-compliant EMVCo / NAPAS 247 VietQR dynamic payload
 * scannable natively by all Vietnamese banking & e-wallet apps.
 */
export function buildVietQrPayload(input: BuildVietQrInput): string | null {
  const bin = resolveBankBin(input.bankName, input.bankBin);
  const account = String(input.accountNumber || "").replace(/[^A-Za-z0-9]/g, "").trim();
  if (!/^\d{6}$/.test(bin) || account.length < 4 || account.length > 34) {
    return null;
  }

  const amountNum =
    typeof input.amountVnd === "number" && Number.isFinite(input.amountVnd)
      ? Math.floor(input.amountVnd)
      : 0;
  const hasAmount = amountNum >= 1000;
  const note = sanitizeTransferText(input.transferContent || "", 25);

  const consumerAccountInfo =
    formatTlv("00", bin) +
    formatTlv("01", account);

  const merchantAccountInfo =
    formatTlv("00", "A000000727") +
    formatTlv("01", consumerAccountInfo) +
    formatTlv("02", "QRIBFTTA");

  let body = "";
  body += formatTlv("00", "01"); // Payload Format Indicator
  body += formatTlv("01", hasAmount || note ? "12" : "11"); // 12 = Dynamic QR
  body += formatTlv("38", merchantAccountInfo); // NAPAS 247 Beneficiary
  body += formatTlv("53", "704"); // Currency: VND
  if (hasAmount) {
    body += formatTlv("54", String(amountNum));
  }
  body += formatTlv("58", "VN"); // Country Code
  if (note) {
    const additionalData = formatTlv("08", note);
    body += formatTlv("62", additionalData);
  }
  body += "6304";
  const crc = computeCrc16Ccitt(body);
  return `${body}${crc}`;
}
