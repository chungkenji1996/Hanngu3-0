export function canonicalizeEmailKey(rawEmail: string): string {
  const clean = String(rawEmail || "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
  const atIdx = clean.lastIndexOf("@");
  if (atIdx <= 0) return clean;

  let local = clean.slice(0, atIdx);
  let domain = clean.slice(atIdx + 1);

  if (domain === "gmail.com" || domain === "googlemail.com") {
    const plusIdx = local.indexOf("+");
    if (plusIdx >= 0) {
      local = local.slice(0, plusIdx);
    }
    local = local.replace(/\./g, "");
    domain = "gmail.com";
  }

  return `${local}@${domain}`;
}

export async function computeEmailHashHex(emailRaw: string): Promise<string> {
  const canonical = canonicalizeEmailKey(emailRaw);
  const input = `hsk30:email:${canonical}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");
  }
  throw new Error("Web Crypto API is unavailable for hashing email.");
}
