/**
 * Shared helpers to ensure every student has a clear, distinguishable display name
 * across the Owner Admin dashboard, top-up approvals, support chat inbox, and users database.
 */

const GENERIC_NAMES = new Set([
  "",
  "học viên",
  "hoc vien",
  "học viên hsk",
  "hoc vien hsk",
  "học viên mới",
  "khách",
  "khach",
  "khách nhanh",
  "user",
  "student",
  "anonymous",
]);

export function getShortStudentCode(uid?: string | null): string {
  const clean = String(uid || "")
    .replace(/^acc_/, "")
    .replace(/^usr_/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (!clean) return "0000";
  return clean.slice(0, 4).padEnd(4, "0");
}

export function isGenericStudentName(name?: string | null): boolean {
  const normalized = String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!normalized) return true;
  if (GENERIC_NAMES.has(normalized)) return true;
  if (/^học viên\s+[a-z0-9]{4,8}$/i.test(normalized)) return true;
  return false;
}

export function resolveClearStudentName(input: {
  uid?: string | null;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  isQuickGuest?: boolean;
  authSource?: string | null;
}): string {
  const rawName = String(input.displayName || "").replace(/\s+/g, " ").trim();
  const code = getShortStudentCode(input.uid);

  if (!isGenericStudentName(rawName)) {
    return rawName;
  }

  const email = String(input.email || "").trim();
  if (email && email.includes("@")) {
    const localPart = email.split("@")[0].trim();
    if (localPart) return localPart;
  }

  const phone = String(input.phone || "").replace(/\s+/g, "").trim();
  if (phone && phone.length >= 4) {
    return `Học viên •••${phone.slice(-4)}`;
  }

  if (input.isQuickGuest || input.authSource === "guest" || String(input.uid || "").startsWith("acc_")) {
    return `Khách #${code}`;
  }

  return `Học viên #${code}`;
}

export function formatStudentIdentityMeta(input: {
  uid?: string | null;
  email?: string | null;
  phone?: string | null;
  isQuickGuest?: boolean;
  authSource?: string | null;
}): string {
  const parts: string[] = [];
  const email = String(input.email || "").trim();
  const phone = String(input.phone || "").trim();
  const code = getShortStudentCode(input.uid);

  if (email) {
    parts.push(email);
  }
  if (phone) {
    parts.push(phone);
  }
  if (!email && !phone) {
    if (input.isQuickGuest || input.authSource === "guest" || String(input.uid || "").startsWith("acc_")) {
      parts.push("Tài khoản khách (chưa gắn email/SĐT)");
    } else {
      parts.push("Chưa gắn email/SĐT");
    }
  }
  parts.push(`Mã #${code}`);
  return parts.join(" · ");
}
