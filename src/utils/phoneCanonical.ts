export function canonicalizePhoneKey(rawPhone: string): string {
  let cleaned = String(rawPhone || "")
    .trim()
    .replace(/[\s\-().]/g, "");
  if (!cleaned) return "";

  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (cleaned.startsWith("+")) {
    let digits = cleaned.slice(1).replace(/\D/g, "");
    if (!digits) return "";
    // Normalize +840xxxxxxxxx -> +84xxxxxxxxx (common local prefix typo with country code)
    if (digits.startsWith("840") && digits.length >= 11 && digits.length <= 13) {
      digits = `84${digits.slice(3)}`;
    }
    return `+${digits}`;
  }

  const digits = cleaned.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length >= 9 && digits.length <= 11) {
    return `+84${digits.slice(1)}`;
  }
  if (digits.startsWith("84") && digits.length >= 10 && digits.length <= 12) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

export function isValidCanonicalPhone(phoneE164: string): boolean {
  return /^\+[1-9]\d{8,14}$/.test(phoneE164);
}

export async function computePhoneHashHex(phoneRaw: string): Promise<string> {
  const canonical = canonicalizePhoneKey(phoneRaw);
  const input = `hsk30:phone:${canonical}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");
  }
  throw new Error("Web Crypto API is unavailable for hashing phone number.");
}
